// The folding engine. A sheet is a stack of flat convex faces. Each face keeps its
// shape in original paper coordinates and a rigid transform to the table.
// Folds split faces along a line and rotate one side 180 degrees about that line.
import { Matrix4, Vector3 } from 'three';
import { area, centroid, splitBy, overlap, insideConvex, segShare, clipLine } from './geom.js';
import { collapseStep } from './collapse.js';

export const LAYER = 0.0011; // gap between stacked layers, in sheet widths

const tmp = new Vector3();

function rotAbout(p, d, angle, z = 0) {
  // rotation by angle about the axis through point p (x,y,z) with direction d (x,y,0)
  const m = new Matrix4().makeTranslation(-p[0], -p[1], -z);
  const r = new Matrix4().makeRotationAxis(new Vector3(d[0], d[1], d[2] || 0).normalize(), angle);
  const b = new Matrix4().makeTranslation(p[0], p[1], z);
  return b.multiply(r).multiply(m);
}

function zOf(m) { return m.elements[14]; }

// Corner lists of each sheet of a multi-sheet paper, in table coordinates.
export function sheetPolys(def) {
  return def.sheets.map((sh) => {
    const w = sh.w ?? 1, h = sh.h ?? 1, r = ((sh.rot || 0) * Math.PI) / 180, c = Math.cos(r), sn = Math.sin(r);
    return [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([x, y]) => [sh.c[0] + x * c - y * sn, sh.c[1] + x * sn + y * c]);
  });
}
// Size of the box around all sheets, centred on 0,0 (texture coordinates assume that).
export function paperSize(paper) {
  if (!paper?.sheets) return [paper?.w ?? 1, paper?.h ?? 1];
  let mx = 0, my = 0;
  for (const poly of sheetPolys(paper)) for (const [x, y] of poly) { mx = Math.max(mx, Math.abs(x)); my = Math.max(my, Math.abs(y)); }
  return [2 * mx, 2 * my];
}

export class Sheet {
  constructor(def) {
    if (!def) return; // for clone
    const [w, h] = paperSize(def);
    this.w = w; this.h = h;
    this.nextId = 1;
    if (def.sheets) {
      // several separate sheets laid out side by side (models made from more than one piece of paper).
      // Each poly sits at its place on the table, so faces can be picked by sheet later.
      this.faces = sheetPolys(def).map((poly, i) => {
        const sh = def.sheets[i];
        const M = new Matrix4();
        if ((sh.start || def.start) === 'back') M.makeTranslation(sh.c[0], 0, 0).multiply(new Matrix4().makeRotationY(Math.PI)).multiply(new Matrix4().makeTranslation(-sh.c[0], 0, 0));
        return { id: i, poly, M, W: M.clone() };
      });
      this.nextId = def.sheets.length;
      this.polys = sheetPolys(def);
      this.flatNow = true;
      this.stackZ();
      return;
    }
    const M = new Matrix4();
    if (def.rot) M.makeRotationZ((def.rot * Math.PI) / 180);
    if (def.start === 'back') M.premultiply(new Matrix4().makeRotationY(Math.PI));
    this.faces = [{ id: 0, poly: [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]], M, W: M.clone() }];
    this.flatNow = true;
    this.stackZ();
  }

  clone() {
    const s = new Sheet();
    s.w = this.w; s.h = this.h; s.nextId = this.nextId; s.flatNow = this.flatNow; s.polys = this.polys;
    s.faces = this.faces.map((f) => ({ id: f.id, poly: f.poly, M: f.M.clone(), W: f.W.clone(), flat: f.flat }));
    return s;
  }

  isFlat(f) {
    const e = f.M.elements;
    return Math.abs(Math.abs(e[10]) - 1) < 1e-6 && Math.abs(e[14]) < 1e-6;
  }

  world2(f, p) {
    tmp.set(p[0], p[1], 0).applyMatrix4(f.M);
    return [tmp.x, tmp.y];
  }

  wpoly(f) { return f.poly.map((p) => this.world2(f, p)); }

  // Faces under a point, top first.
  layersAt(x, y) {
    const out = [];
    for (let i = this.faces.length - 1; i >= 0; i--) {
      const f = this.faces[i];
      if (f.flat === false) continue;
      if (insideConvex(this.wpoly(f), x, y, 1e-6)) out.push(f);
    }
    return out;
  }

  // Front side (printed colour) facing up?
  faceUp(f) { return f.M.elements[10] > 0; }

  // Recompute z for flat faces: each sits one layer above the highest face below it that it overlaps.
  stackZ() {
    const polys = this.faces.map((f) => (f.flat === false ? null : this.wpoly(f)));
    const z = new Array(this.faces.length).fill(0);
    for (let i = 0; i < this.faces.length; i++) {
      const f = this.faces[i];
      if (f.flat === false) continue;
      let zi = 0;
      for (let j = 0; j < i; j++) {
        if (!polys[j] || z[j] + LAYER <= zi) continue;
        if (overlap(polys[i], polys[j])) zi = z[j] + LAYER;
      }
      z[i] = zi;
      f.W = new Matrix4().makeTranslation(0, 0, z[i]).multiply(f.M);
    }
  }

  bounds() {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const f of this.faces) for (const p of f.poly) {
      tmp.set(p[0], p[1], 0).applyMatrix4(f.W);
      x0 = Math.min(x0, tmp.x); x1 = Math.max(x1, tmp.x); y0 = Math.min(y0, tmp.y); y1 = Math.max(y1, tmp.y);
    }
    return { x0, y0, x1, y1, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
  }

  // Points worth snapping to: corners, edge midpoints, centre.
  snapPoints() {
    const pts = [];
    const add = (p, kind) => {
      for (const q of pts) if (Math.hypot(q.p[0] - p[0], q.p[1] - p[1]) < 1e-4) { if (kind === 'corner') q.kind = 'corner'; return; }
      pts.push({ p, kind });
    };
    for (const f of this.faces) {
      if (f.flat === false) continue;
      const wp = this.wpoly(f);
      wp.forEach((p, i) => {
        add(p, 'corner');
        const q = wp[(i + 1) % wp.length];
        add([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], 'mid');
      });
    }
    return pts;
  }

  adjacent(a, b) {
    for (let i = 0; i < a.poly.length; i++) {
      const p = a.poly[i], q = a.poly[(i + 1) % a.poly.length];
      for (let j = 0; j < b.poly.length; j++) {
        if (segShare(p, q, b.poly[j], b.poly[(j + 1) % b.poly.length])) return true;
      }
    }
    return false;
  }
}

// Resolve the fold line of a step on the current sheet.
export function foldLine(step) {
  let p, d, side;
  if (step.from && step.to) {
    const [a, b] = [step.from, step.to];
    p = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const vx = b[0] - a[0], vy = b[1] - a[1];
    const len = Math.hypot(vx, vy);
    if (len < 1e-9) throw new Error('from and to are the same point');
    d = [-vy / len, vx / len];
    side = Math.sign(cross(d, p, a));
  } else if (step.line) {
    const [a, b] = step.line;
    p = a;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    d = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
    side = Math.sign(cross(d, p, step.move));
    if (!side) throw new Error('move point lies on the fold line');
  } else throw new Error('fold needs from/to or line/move');
  return { p, d, side };
}

function cross(d, p, x) { return d[0] * (x[1] - p[1]) - d[1] * (x[0] - p[0]); }

// Which faces of the sheet move in this fold (before splitting).
function selectFaces(sheet, step, L) {
  const s = (x) => cross(L.d, L.p, x) * L.side; // >0 = moving side
  const hasMoving = (f) => f.flat !== false && sheet.wpoly(f).some((q) => s(q) > 1e-7);
  const sel = step.sel || 'all';
  if (sel === 'all' || sel.flap) return sheet.faces.filter(hasMoving);
  if (sel.sheet != null) return sheet.faces.filter((f) => hasMoving(f) && sheetOf(sheet, f) === sel.sheet);
  if (sel.region) {
    return sheet.faces.filter((f) => {
      if (!hasMoving(f)) return false;
      const c = centroid(f.poly);
      return insidePoly(sel.region, c[0], c[1]);
    });
  }
  const topMode = sel.top != null;
  const n = topMode ? sel.top : sel.bottom;
  const at = sel.at || step.from || step.move;
  let stack = sheet.layersAt(at[0], at[1]).filter(hasMoving);
  if (!topMode) stack = stack.reverse();
  const seeds = stack.slice(0, n);
  if (!seeds.length) return [];
  const order = new Map(sheet.faces.map((f, i) => [f.id, i]));
  const lim = topMode ? Math.min(...seeds.map((f) => order.get(f.id))) : Math.max(...seeds.map((f) => order.get(f.id)));
  const ok = (f) => hasMoving(f) && (topMode ? order.get(f.id) >= lim : order.get(f.id) <= lim);
  const chosen = new Set(seeds.map((f) => f.id));
  const queue = [...seeds];
  const pool = sheet.faces.filter(ok);
  while (queue.length) {
    const f = queue.pop();
    for (const g of pool) {
      if (chosen.has(g.id)) continue;
      if (sheet.adjacent(f, g)) { chosen.add(g.id); queue.push(g); }
    }
  }
  return sheet.faces.filter((f) => chosen.has(f.id));
}

function sheetOf(sheet, f) {
  if (!sheet.polys) return 0;
  const c = centroid(f.poly);
  return sheet.polys.findIndex((p) => insidePoly(p, c[0], c[1]));
}

function insidePoly(poly, x, y) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a[1] > y) !== (b[1] > y) && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
}

// Apply one step. Returns a motion record: the sheet before (split), after, and how to move between.
export function applyStep(sheet, step) {
  if (step.turn) return turnOver(sheet);
  if (step.rotate) return rotateSheet(sheet, step.rotate);
  if (step.pose) return { kind: 'pose', pre: sheet.clone(), post: sheet.clone(), pose: step.pose, moving: new Set() };
  if (step.multi) return multiStep(sheet, step);
  if (step.creases) return collapseStep(sheet, step);
  if (step.place != null) return placeStep(sheet, step);
  if (!step.fold && !step.reverse) throw new Error('unknown step');

  const L = foldLine(step);
  const s = (x) => cross(L.d, L.p, x) * L.side;
  const chosen = selectFaces(sheet, step, L);
  if (!chosen.length) throw new Error('nothing to fold');
  const ids = new Set(chosen.map((f) => f.id));

  const pre = sheet.clone();
  const out = [];
  const moving = new Set();
  for (const f of pre.faces) {
    if (!ids.has(f.id)) { out.push(f); continue; }
    const wp = pre.wpoly(f);
    const sv = wp.map(s);
    const [pos, neg] = splitBy(f.poly, sv);
    const aPos = pos.length >= 3 ? Math.abs(area(pos)) : 0;
    const aNeg = neg.length >= 3 ? Math.abs(area(neg)) : 0;
    if (aNeg < 1e-7) { out.push(f); moving.add(f.id); continue; }
    if (aPos < 1e-7) { out.push(f); continue; }
    const keep = { id: f.id, poly: neg, M: f.M.clone(), W: f.W.clone() };
    const mov = { id: pre.nextId++, poly: pos, M: f.M.clone(), W: f.W.clone() };
    out.push(keep, mov);
    moving.add(mov.id);
  }
  pre.faces = out;

  // sel.flap: only the piece of paper on the moving side that is joined to the point, so a flap
  // that lies on top of other paper (a swan's neck on its body) moves alone
  if (step.sel && step.sel.flap) {
    const at = step.sel.flap;
    const mv = pre.faces.filter((f) => moving.has(f.id));
    const seed = mv.filter((f) => insideConvex(pre.wpoly(f), at[0], at[1], 1e-7)).pop();
    if (!seed) throw new Error('no flap under that point');
    const keep = new Set([seed.id]);
    const q = [seed];
    while (q.length) {
      const f = q.pop();
      for (const g of mv) if (!keep.has(g.id) && pre.adjacent(f, g)) { keep.add(g.id); q.push(g); }
    }
    for (const id of [...moving]) if (!keep.has(id)) moving.delete(id);
  }

  const full = (step.angle ?? 180) >= 179.999;
  const ang = ((step.angle ?? 180) * Math.PI) / 180;
  // +angle about d lifts the left side (cross > 0) toward +z.
  const valleySign = L.side > 0 ? 1 : -1;
  const sign = step.fold === 'mountain' ? -valleySign : valleySign;
  const angle = sign * ang;
  const R = rotAbout(L.p, L.d, angle);

  // part folds hinge about the middle of the moving stack, so thick flaps don't fan out at the crease
  let axisZ = 0;
  if (!full) { const zs = pre.faces.filter((f) => moving.has(f.id)).map((f) => zOf(f.W)); axisZ = zs.reduce((a, b) => a + b, 0) / zs.length; }
  const RW = rotAbout(L.p, L.d, angle, axisZ);
  const post = pre.clone();
  for (const f of post.faces) {
    if (!moving.has(f.id)) continue;
    if (full) f.M = R.clone().multiply(f.M);
    else { f.W = RW.clone().multiply(f.W); f.flat = false; f.M = R.clone().multiply(f.M); }
  }
  if (step.reverse) {
    // Reverse fold: the flap's moving part flips over the line, and its two halves (split by height)
    // go inside the flap (inside reverse) or wrap around its outside (outside reverse).
    // halves by count: a flap's two sides mirror each other, so they hold the same number of pieces
    const movers = pre.faces.filter((f) => moving.has(f.id));
    const sorted = [...movers].sort((a, b) => zOf(a.W) - zOf(b.W));
    const loIds = new Set(sorted.slice(0, Math.floor(sorted.length / 2)).map((f) => f.id));
    const lo = [], up = [];
    pre.faces.forEach((f) => { if (moving.has(f.id)) (loIds.has(f.id) ? lo : up).push(f.id); });
    if (!lo.length || !up.length) throw new Error('reverse fold needs a flap with layers on both sides');
    const loSet = new Set(lo);
    const byId = new Map(post.faces.map((f) => [f.id, f]));
    const lastLo = Math.max(...post.faces.map((f, i) => (loSet.has(f.id) ? i : -1)));
    const rest = [];
    let cut = 0;
    post.faces.forEach((f, i) => { if (!moving.has(f.id)) { rest.push(f); if (i < lastLo) cut = rest.length; } });
    const loF = lo.map((id) => byId.get(id)).reverse(), upF = up.map((id) => byId.get(id)).reverse();
    post.faces = step.reverse === 'outside' ? [...loF, ...rest, ...upF] : [...rest.slice(0, cut), ...loF, ...upF, ...rest.slice(cut)];
    post.stackZ();
    // animate the two halves spreading apart, the way the layers open as the tip turns
    const angleOf = new Map();
    const base = Math.abs(angle);
    const upSign = L.side > 0 ? 1 : -1;
    for (const id of lo) angleOf.set(id, -upSign * base);
    for (const id of up) angleOf.set(id, upSign * base);
    return { kind: 'fold', pre, post, moving, axisP: L.p, axisD: [L.d[0], L.d[1], 0], angle: upSign * base, angleOf, full: true, line: L, reverse: step.reverse };
  }
  if (full) {
    const stay = post.faces.filter((f) => !moving.has(f.id));
    const mov = post.faces.filter((f) => moving.has(f.id)).reverse();
    post.faces = step.fold === 'mountain' ? [...mov, ...stay] : [...stay, ...mov];
    post.stackZ();
  } else post.flatNow = false;

  if (step.unfold) {
    const back = pre.clone();
    return { kind: 'fold', pre, post: back, folded: post, moving, axisP: L.p, axisD: [L.d[0], L.d[1], 0], angle, full, unfold: true, line: L };
  }
  return { kind: 'fold', pre, post, moving, axisP: L.p, axisD: [L.d[0], L.d[1], 0], axisZ, angle, full, line: L };
}

// Pick one finished piece up and set it on (or under) another: a rigid slide and turn.
function placeStep(sheet, step) {
  const pre = sheet.clone();
  const ids = new Set(pre.faces.filter((f) => sheetOf(pre, f) === step.place).map((f) => f.id));
  if (!ids.size) throw new Error('no such sheet');
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const f of pre.faces) if (ids.has(f.id)) for (const q of pre.wpoly(f)) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); }
  const center = [(x0 + x1) / 2, (y0 + y1) / 2];
  // to: slide by this much; at: slide so the piece's centre lands here
  const d = step.at ? [step.at[0] - center[0], step.at[1] - center[1]] : step.to || [0, 0], ang = ((step.rot || 0) * Math.PI) / 180;
  const T = (e) => new Matrix4().makeTranslation(center[0] + d[0] * e, center[1] + d[1] * e, 0).multiply(new Matrix4().makeRotationZ(ang * e)).multiply(new Matrix4().makeTranslation(-center[0], -center[1], 0));
  const post = pre.clone();
  for (const f of post.faces) if (ids.has(f.id)) { f.M = T(1).multiply(f.M); f.W = T(1).multiply(f.W); }
  const mov = post.faces.filter((f) => ids.has(f.id)), stay = post.faces.filter((f) => !ids.has(f.id));
  post.faces = step.under ? [...mov, ...stay] : [...stay, ...mov];
  post.stackZ();
  const postW = new Map(post.faces.map((f) => [f.id, f.W]));
  const poseFn = (t) => {
    const e = ease(Math.max(0, Math.min(1, t)));
    const lift = Math.sin(Math.PI * Math.min(1, t)) * 0.12;
    const out = new Map();
    for (const f of pre.faces) {
      if (ids.has(f.id)) {
        const W = T(e).multiply(f.W.clone());
        const z0 = zOf(f.W), z1 = zOf(postW.get(f.id));
        W.elements[14] = z0 + (z1 - z0) * e + lift;
        out.set(f.id, W);
      } else {
        const z0 = zOf(f.W), z1 = zOf(postW.get(f.id));
        out.set(f.id, new Matrix4().makeTranslation(0, 0, (z1 - z0) * e).multiply(f.W));
      }
    }
    return out;
  };
  return { kind: 'place', pre, post, moving: ids, poseFn, center, to: d, full: true };
}

function turnOver(sheet) {
  const pre = sheet.clone();
  const b = pre.bounds();
  const R = rotAbout([b.cx, 0], [0, 1, 0], Math.PI);
  const post = pre.clone();
  for (const f of post.faces) f.M = R.clone().multiply(f.M);
  post.faces.reverse();
  post.stackZ();
  return { kind: 'turn', pre, post, moving: new Set(pre.faces.map((f) => f.id)), axisP: [b.cx, 0], axisD: [0, 1, 0], angle: Math.PI, full: true };
}

function rotateSheet(sheet, deg) {
  const pre = sheet.clone();
  const b = pre.bounds();
  const R = new Matrix4().makeTranslation(b.cx, b.cy, 0)
    .multiply(new Matrix4().makeRotationZ((deg * Math.PI) / 180))
    .multiply(new Matrix4().makeTranslation(-b.cx, -b.cy, 0));
  const post = pre.clone();
  for (const f of post.faces) { f.M = R.clone().multiply(f.M); f.W = R.clone().multiply(f.W); }
  return { kind: 'rotate', pre, post, moving: new Set(pre.faces.map((f) => f.id)), center: [b.cx, b.cy], angle: (deg * Math.PI) / 180 };
}

// Transform of every face at fraction t (0..1) of a motion. Returns Map id -> Matrix4.
export function poseAt(m, t) {
  if (m.subs) { const [k, u] = subAt(m, t); return poseAt(m.subs[k], u); }
  if (m.poseFn) return m.poseFn(t);
  const out = new Map();
  if (m.kind === 'pose') { for (const f of m.post.faces) out.set(f.id, f.W); return out; }
  if (m.kind === 'rotate') {
    const R = new Matrix4().makeTranslation(m.center[0], m.center[1], 0)
      .multiply(new Matrix4().makeRotationZ(m.angle * t))
      .multiply(new Matrix4().makeTranslation(-m.center[0], -m.center[1], 0));
    for (const f of m.pre.faces) out.set(f.id, R.clone().multiply(f.W));
    return out;
  }
  const target = m.unfold ? m.folded : m.post;
  const tt = m.unfold ? (t < 0.5 ? t * 2 : (1 - t) * 2) : t;
  const postZ = new Map(target.faces.map((f) => [f.id, f]));
  for (const f of m.pre.faces) {
    const g = postZ.get(f.id);
    if (m.moving.has(f.id)) {
      const ang = m.angleOf?.get(f.id) ?? m.angle;
      const R = rotAbout(m.axisP, m.axisD, ang * tt, m.full ? 0 : m.axisZ || 0);
      let W = R.multiply(f.W);
      if (m.full) {
        const endZ = zOf(rotAbout(m.axisP, m.axisD, ang).multiply(f.W.clone()));
        const corr = zOf(g.W) - endZ;
        W = new Matrix4().makeTranslation(0, 0, corr * ease(tt)).multiply(W);
      }
      out.set(f.id, W);
    } else {
      const dz = (zOf(g.W) - zOf(f.W)) * tt;
      out.set(f.id, new Matrix4().makeTranslation(0, 0, dz).multiply(f.W));
    }
  }
  return out;
}

function ease(t) { return t * t * (3 - 2 * t); }

// A compound move (squash, petal) is a short chain of folds played as one step.
// sub-steps carry an optional weight w for their share of the time; lead names the one the arrow follows.
function multiStep(sheet, step) {
  const subs = [];
  let cur = sheet;
  for (const sub of step.multi) {
    const m = applyStep(cur, sub);
    m.w = sub.w ?? 1;
    subs.push(m);
    cur = m.post;
  }
  const lead = step.lead ?? subs.length - 1;
  const L = subs[lead];
  const ls = step.multi[lead];
  return {
    kind: 'fold', subs, lead, pre: subs[0].pre, post: cur, moving: L.moving, axisP: L.axisP, axisD: L.axisD,
    angle: L.angle, full: true, line: L.line, anchor: ls.from || ls.move || null,
  };
}

function subAt(m, t) {
  const tot = m.subs.reduce((a, s) => a + s.w, 0);
  let acc = 0;
  for (let k = 0; k < m.subs.length; k++) {
    const w = m.subs[k].w / tot;
    if (t <= acc + w || k === m.subs.length - 1) return [k, Math.max(0, Math.min(1, (t - acc) / w))];
    acc += w;
  }
  return [m.subs.length - 1, 1];
}

// Faces to draw at fraction t (compound moves split faces part way through).
export function facesAt(m, t) {
  if (m.subs) { const [k, u] = subAt(m, t); return facesAt(m.subs[k], u); }
  return m.pre.faces;
}

// Paper must stay in one piece: every pair of faces that share an edge in the paper
// must put that edge in the same place on the table. Returns a list of problems.
export function tears(sheet) {
  const bad = [];
  const v = new Vector3();
  const F = sheet.faces;
  for (let i = 0; i < F.length; i++) for (let j = i + 1; j < F.length; j++) {
    const a = F[i], b = F[j];
    for (let k = 0; k < a.poly.length; k++) {
      const p = a.poly[k], q = a.poly[(k + 1) % a.poly.length];
      for (let l = 0; l < b.poly.length; l++) {
        if (!segShare(p, q, b.poly[l], b.poly[(l + 1) % b.poly.length])) continue;
        for (const x of [p, q]) {
          v.set(x[0], x[1], 0).applyMatrix4(a.M); const ax = v.x, ay = v.y, az = v.z;
          v.set(x[0], x[1], 0).applyMatrix4(b.M);
          if (Math.hypot(ax - v.x, ay - v.y, az - v.z) > 1e-6) bad.push([a.id, b.id]);
        }
      }
    }
  }
  return bad;
}

// Run a whole step list; returns states[i] = sheet before step i, plus motions.
export function build(def) {
  const states = [];
  const motions = [];
  let sheet = new Sheet(def.paper || {});
  for (let i = 0; i < def.steps.length; i++) {
    states.push(sheet);
    const m = applyStep(sheet, def.steps[i]);
    motions.push(m);
    sheet = m.post;
  }
  states.push(sheet);
  return { states, motions };
}

// Segment of the fold line that crosses the moving faces, for drawing the dashed guide.
export function guideSegment(m) {
  if (m.subs) return guideSegment(m.subs[m.lead]);
  if (m.kind !== 'fold' || m.collapse) return null;
  const L = m.line;
  let t0 = Infinity, t1 = -Infinity;
  for (const f of m.pre.faces) {
    if (f.flat === false) continue;
    const r = clipLine(m.pre.wpoly(f), L.p, L.d);
    if (!r) continue;
    // only faces that take part in the fold
    if (!m.moving.has(f.id) && !touchesMoving(m, f)) continue;
    t0 = Math.min(t0, r[0]); t1 = Math.max(t1, r[1]);
  }
  if (!isFinite(t0) || t1 - t0 < 1e-6) return null;
  return [[L.p[0] + L.d[0] * t0, L.p[1] + L.d[1] * t0], [L.p[0] + L.d[0] * t1, L.p[1] + L.d[1] * t1]];
}

function touchesMoving(m, f) {
  for (const g of m.pre.faces) if (m.moving.has(g.id) && m.pre.adjacent(f, g)) return true;
  return false;
}

export { centroid, area };
