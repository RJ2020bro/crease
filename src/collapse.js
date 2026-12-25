// Crease-pattern moves: square base collapse, squash and petal folds.
// A step lists creases in paper coordinates. Every crease it names becomes folded (or flat);
// every other crease keeps its state. Face positions follow from the creases by walking the
// paper from one fixed face. Layer order comes from a small solver that obeys how paper can
// stack (no layer passes through a fold, folds don't interleave), preferring the previous order.
import { Matrix4, Vector3 } from 'three';
import { area, centroid, splitBy, overlap, insideConvex, clipLine } from './geom.js';

const v3 = new Vector3();
const TOL = 1e-6;

function rotAboutPaper(p, d, angle) {
  const m = new Matrix4().makeTranslation(-p[0], -p[1], 0);
  const r = new Matrix4().makeRotationAxis(new Vector3(d[0], d[1], 0).normalize(), angle);
  return new Matrix4().makeTranslation(p[0], p[1], 0).multiply(r).multiply(m);
}

const up = (f) => f.M.elements[10] > 0;
function w2(M, p) { v3.set(p[0], p[1], 0).applyMatrix4(M); return [v3.x, v3.y]; }

// Shared paper edges between faces: [{ i, j, a, b }] with a,b the overlap in paper coords.
function sharedEdges(faces) {
  const out = [];
  for (let i = 0; i < faces.length; i++) for (let j = i + 1; j < faces.length; j++) {
    const A = faces[i].poly, B = faces[j].poly;
    for (let k = 0; k < A.length; k++) {
      const p = A[k], q = A[(k + 1) % A.length];
      const ex = q[0] - p[0], ey = q[1] - p[1], len = Math.hypot(ex, ey);
      if (len < 1e-9) continue;
      const ux = ex / len, uy = ey / len;
      let hit = null;
      for (let l = 0; l < B.length; l++) {
        const c = B[l], d = B[(l + 1) % B.length];
        const dc = (c[0] - p[0]) * uy - (c[1] - p[1]) * ux, dd = (d[0] - p[0]) * uy - (d[1] - p[1]) * ux;
        if (Math.abs(dc) > TOL || Math.abs(dd) > TOL) continue;
        const tc = (c[0] - p[0]) * ux + (c[1] - p[1]) * uy, td = (d[0] - p[0]) * ux + (d[1] - p[1]) * uy;
        const lo = Math.max(0, Math.min(tc, td)), hi = Math.min(len, Math.max(tc, td));
        if (hi - lo > 1e-5) { hit = [[p[0] + ux * lo, p[1] + uy * lo], [p[0] + ux * hi, p[1] + uy * hi]]; break; }
      }
      if (hit) { out.push({ i, j, a: hit[0], b: hit[1] }); break; }
    }
  }
  return out;
}

// State of every crease in a sheet: 'F' flat, 'M' or 'V' (seen from the paper's front).
export function creaseStates(sheet) {
  const F = sheet.faces;
  const idx = new Map(F.map((f, i) => [f.id, i]));
  return sharedEdges(F).map((e) => {
    const A = F[e.i], B = F[e.j];
    let s = 'F';
    if (up(A) !== up(B)) {
      const bAbove = idx.get(B.id) > idx.get(A.id);
      // front of A faces B -> valley
      s = bAbove === up(A) ? 'V' : 'M';
    }
    return { a: e.a, b: e.b, s };
  });
}

function onSeg(a, b, p, q) {
  // segment p-q lies on the line a-b and inside it
  const ex = b[0] - a[0], ey = b[1] - a[1], len = Math.hypot(ex, ey);
  const ux = ex / len, uy = ey / len;
  for (const x of [p, q]) {
    const d = (x[0] - a[0]) * uy - (x[1] - a[1]) * ux;
    if (Math.abs(d) > 1e-5) return false;
    const t = (x[0] - a[0]) * ux + (x[1] - a[1]) * uy;
    if (t < -1e-5 || t > len + 1e-5) return false;
  }
  return true;
}

function clipConvex(subject, clip) {
  let out = subject;
  const s = Math.sign(area(clip)) || 1;
  for (let i = 0; i < clip.length && out.length; i++) {
    const a = clip[i], b = clip[(i + 1) % clip.length];
    const inp = out; out = [];
    const side = (p) => s * ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]));
    for (let k = 0; k < inp.length; k++) {
      const P = inp[k], Q = inp[(k + 1) % inp.length];
      const sp = side(P), sq = side(Q);
      if (sp >= 0) out.push(P);
      if ((sp >= 0) !== (sq >= 0)) { const t = sp / (sp - sq); out.push([P[0] + (Q[0] - P[0]) * t, P[1] + (Q[1] - P[1]) * t]); }
    }
  }
  return out;
}

// ---------- layer order solver ----------
// rel(i,j) true when face i is above face j. Variables are overlapping pairs.
function solveOrder(n, polys, folds, hint) {
  const key = (i, j) => (i < j ? i * n + j : j * n + i);
  const val = new Map(); // key -> +1 (lower index above) / -1
  const pairs = [];
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (overlap(polys[i], polys[j], 1e-6)) { pairs.push([i, j]); val.set(i * n + j, 0); }
  const has = (i, j) => val.has(key(i, j));
  const cons = []; // { vars:[keys], ok(get) }
  const get = (i, j) => { const v = val.get(key(i, j)); if (!v) return null; return i < j ? v > 0 : v < 0; };
  const fixed = [];
  for (const f of folds) {
    if (!has(f.i, f.j)) continue;
    if (f.above != null) fixed.push([f.above, f.above === f.i ? f.j : f.i]);
  }
  // taco-tortilla
  for (const f of folds) {
    if (!has(f.i, f.j)) continue;
    const d = [f.wb[0] - f.wa[0], f.wb[1] - f.wa[1]];
    const L = Math.hypot(d[0], d[1]);
    for (let c = 0; c < n; c++) {
      if (c === f.i || c === f.j || !has(c, f.i) || !has(c, f.j)) continue;
      const r = clipLine(polys[c], f.wa, [d[0] / L, d[1] / L]);
      if (!r) continue;
      const t0 = Math.max(r[0], 0), t1 = Math.min(r[1], L);
      if (t1 - t0 < 1e-5) continue;
      const tm = (t0 + t1) / 2;
      const m = [f.wa[0] + d[0] / L * tm, f.wa[1] + d[1] / L * tm];
      if (!insideConvex(polys[c], m[0], m[1], 1e-6)) continue;
      const { i, j } = f;
      cons.push({ vars: [key(c, i), key(c, j)], ok: () => { const x = get(c, i), y = get(c, j); return x == null || y == null || x === y; } });
    }
  }
  // taco-taco
  for (let p = 0; p < folds.length; p++) for (let q = p + 1; q < folds.length; q++) {
    const f = folds[p], g = folds[q];
    if (!has(f.i, f.j) || !has(g.i, g.j)) continue;
    const ids = [f.i, f.j, g.i, g.j];
    if (new Set(ids).size < 4) continue;
    if (!ids.every((x, k) => ids.every((y, l) => k >= l || has(x, y)))) continue;
    if (!collinearOverlap(f.wa, f.wb, g.wa, g.wb)) continue;
    const [A, B, C, D] = ids;
    const vars = [key(A, C), key(A, D), key(B, C), key(B, D)];
    cons.push({ vars, ok: () => {
      const ac = get(A, C), bc = get(B, C), ad = get(A, D), bd = get(B, D);
      if (ac == null || bc == null || ad == null || bd == null) return true;
      const cBetween = ac !== bc, dBetween = ad !== bd;
      return cBetween === dBetween;
    } });
  }
  // transitivity over triples that share a region
  const inter = new Map();
  for (const [i, j] of pairs) inter.set(i * n + j, clipConvex(polys[i], polys[j]));
  for (const [i, j] of pairs) {
    const I = inter.get(i * n + j);
    if (I.length < 3) continue;
    for (let k = j + 1; k < n; k++) {
      if (!has(i, k) || !has(j, k)) continue;
      const T = clipConvex(I, polys[k]);
      if (T.length < 3 || Math.abs(area(T)) < 1e-7) continue;
      cons.push({ vars: [key(i, j), key(j, k), key(i, k)], ok: () => {
        const a = get(i, j), b = get(j, k), c = get(i, k);
        if (a == null || b == null || c == null) return true;
        return !(a === b && c !== a);
      } });
    }
  }
  const byVar = new Map();
  cons.forEach((c, ci) => c.vars.forEach((k) => { if (!byVar.has(k)) byVar.set(k, []); byVar.get(k).push(ci); }));

  const trail = [];
  const set = (k, v) => { val.set(k, v); trail.push(k); };
  function propagate(start) {
    const queue = [...start];
    while (queue.length) {
      const k = queue.pop();
      for (const ci of byVar.get(k) || []) {
        const c = cons[ci];
        if (!c.ok()) return false;
        const open = c.vars.filter((x) => val.get(x) === 0);
        if (open.length !== 1) continue;
        const x = open[0];
        val.set(x, 1); const okP = c.ok();
        val.set(x, -1); const okN = c.ok();
        val.set(x, 0);
        if (!okP && !okN) return false;
        if (okP !== okN) { set(x, okP ? 1 : -1); queue.push(x); }
      }
    }
    return true;
  }
  const undo = (to) => { while (trail.length > to) val.set(trail.pop(), 0); };
  for (const [a, b] of fixed) {
    const k = key(a, b), v = a < b ? 1 : -1;
    if (val.get(k) === -v) return null;
    if (val.get(k) === 0) { set(k, v); if (!propagate([k])) return null; }
  }
  const order = pairs.map(([i, j]) => i * n + j);
  let steps = 0;
  function dfs(pos) {
    while (pos < order.length && val.get(order[pos]) !== 0) pos++;
    if (pos >= order.length) return true;
    if (++steps > 200000) return false;
    const k = order[pos];
    const i = Math.floor(k / n), j = k % n;
    const pref = hint(i, j) ? 1 : -1;
    for (const v of [pref, -pref]) {
      const mark = trail.length;
      set(k, v);
      if (propagate([k]) && dfs(pos + 1)) return true;
      undo(mark);
    }
    return false;
  }
  if (!dfs(0)) return null;
  // global order: topological sort, lowest hint rank first
  const below = Array.from({ length: n }, () => []);
  const indeg = new Array(n).fill(0);
  for (const [i, j] of pairs) {
    const iAbove = val.get(i * n + j) > 0;
    const lo = iAbove ? j : i, hi = iAbove ? i : j;
    below[lo].push(hi); indeg[hi]++;
  }
  const rank = hint.rank;
  const out = [];
  const ready = [];
  for (let i = 0; i < n; i++) if (!indeg[i]) ready.push(i);
  while (out.length < n) {
    if (!ready.length) { // cycle among non-overlapping chains: break at lowest rank
      let best = -1;
      for (let i = 0; i < n; i++) if (indeg[i] > 0 && !out.includes(i) && (best < 0 || rank[i] < rank[best])) best = i;
      indeg[best] = 0; ready.push(best);
    }
    ready.sort((a, b) => rank[b] - rank[a]);
    const x = ready.pop();
    out.push(x);
    for (const y of below[x]) if (--indeg[y] === 0) ready.push(y);
  }
  return out;
}

function collinearOverlap(a, b, c, d) {
  const ex = b[0] - a[0], ey = b[1] - a[1], len = Math.hypot(ex, ey);
  const ux = ex / len, uy = ey / len;
  for (const p of [c, d]) if (Math.abs((p[0] - a[0]) * uy - (p[1] - a[1]) * ux) > 1e-5) return false;
  const tc = (c[0] - a[0]) * ux + (c[1] - a[1]) * uy, td = (d[0] - a[0]) * ux + (d[1] - a[1]) * uy;
  return Math.min(len, Math.max(tc, td)) - Math.max(0, Math.min(tc, td)) > 1e-5;
}

// ---------- the step ----------
// step.creases: [[x1,y1,x2,y2,'M'|'V'|'F'|'?'], ...] in paper coords ('?' = folded, either way)
// step.fix: paper point inside the face that stays put.
export function collapseStep(sheet, step) {
  const pre = sheet.clone();
  const parent = new Map(pre.faces.map((f, i) => [f.id, i]));
  const prevStates = creaseStates(sheet);
  const creases = step.creases.map((c) => ({ a: [c[0], c[1]], b: [c[2], c[3]], s: c[4] || '?' }));
  // split faces along the new creases
  for (const c of creases) {
    const d = [c.b[0] - c.a[0], c.b[1] - c.a[1]];
    const L = Math.hypot(d[0], d[1]);
    const u = [d[0] / L, d[1] / L];
    const out = [];
    for (const f of pre.faces) {
      const r = clipLine(f.poly, c.a, u);
      if (!r || Math.min(r[1], L) - Math.max(r[0], 0) < 1e-5) { out.push(f); continue; }
      const sv = f.poly.map((p) => u[0] * (p[1] - c.a[1]) - u[1] * (p[0] - c.a[0]));
      const [pos, neg] = splitBy(f.poly, sv);
      if (pos.length < 3 || neg.length < 3 || Math.abs(area(pos)) < 1e-8 || Math.abs(area(neg)) < 1e-8) { out.push(f); continue; }
      const id2 = pre.nextId++;
      parent.set(id2, parent.get(f.id));
      out.push({ id: f.id, poly: pos, M: f.M.clone(), W: f.W.clone() }, { id: id2, poly: neg, M: f.M.clone(), W: f.W.clone() });
    }
    pre.faces = out;
  }
  const F = pre.faces;
  const edges = sharedEdges(F).map((e) => {
    let s = null;
    for (const c of creases) if (onSeg(c.a, c.b, e.a, e.b)) s = c.s;
    if (s == null) { s = 'F'; for (const p of prevStates) if (onSeg(p.a, p.b, e.a, e.b) || onSeg(e.a, e.b, p.a, p.b)) { s = p.s; break; } }
    const old = 'F';
    let oldS = old;
    for (const p of prevStates) if (onSeg(p.a, p.b, e.a, e.b) || onSeg(e.a, e.b, p.a, p.b)) { oldS = p.s; break; }
    return { ...e, s, old: oldS };
  });
  // walk the paper from the fixed face
  const fixI = F.findIndex((f) => insideConvex(f.poly, step.fix[0], step.fix[1], 1e-7));
  if (fixI < 0) throw new Error('fix point is not inside a face');
  const adj = Array.from({ length: F.length }, () => []);
  edges.forEach((e, k) => { adj[e.i].push(k); adj[e.j].push(k); });
  const M = new Array(F.length).fill(null);
  const tree = new Array(F.length).fill(null); // [parentFace, edgeIndex]
  M[fixI] = F[fixI].M.clone();
  const queue = [fixI];
  while (queue.length) {
    const i = queue.shift();
    for (const k of adj[i]) {
      const e = edges[k];
      const j = e.i === i ? e.j : e.i;
      if (M[j]) continue;
      const d = [e.b[0] - e.a[0], e.b[1] - e.a[1]];
      M[j] = e.s === 'F' ? M[i].clone() : M[i].clone().multiply(rotAboutPaper(e.a, d, Math.PI));
      tree[j] = [i, k];
      queue.push(j);
    }
  }
  if (M.some((m) => !m)) throw new Error('paper is in more than one piece');
  const post = pre.clone();
  post.faces.forEach((f, i) => { f.M = M[i]; });
  // check the walk agrees around every crease
  for (const e of edges) {
    for (const p of [e.a, e.b]) {
      const x = w2(M[e.i], p), y = w2(M[e.j], p);
      if (Math.hypot(x[0] - y[0], x[1] - y[1]) > 1e-5) throw new Error('these creases do not fold flat');
    }
  }
  // layer order
  const n = F.length;
  const polys = post.faces.map((f) => f.poly.map((p) => w2(f.M, p)));
  const folds = [];
  for (const e of edges) {
    if (e.s === 'F') continue;
    const A = post.faces[e.i];
    let above = null;
    if (e.s === 'M' || e.s === 'V') above = (e.s === 'V') === up(A) ? e.j : e.i; // B above A when front of A faces B
    folds.push({ i: e.i, j: e.j, above, wa: w2(A.M, e.a), wb: w2(A.M, e.b) });
  }
  // hint: previous order, inverted for faces that flipped
  const rank = post.faces.map((f, i) => parent.get(f.id) * (up(f) === up(pre.faces[i]) ? 1 : -1));
  const flipped = post.faces.map((f, i) => up(f) !== up(pre.faces[i]));
  const hint = (i, j) => {
    const pi = parent.get(post.faces[i].id), pj = parent.get(post.faces[j].id);
    let a = pi > pj || (pi === pj && i > j);
    if (flipped[i] && flipped[j]) a = !a;
    return a;
  };
  hint.rank = rank;
  const ord = solveOrder(n, polys, folds, hint);
  if (!ord) throw new Error('no way to stack these layers');
  post.faces = ord.map((i) => post.faces[i]);
  post.stackZ();
  // motion: crease angles go from old to new along the walk tree
  const sideOf = (e, j) => {
    const c = centroid(F[j].poly);
    const d = [e.b[0] - e.a[0], e.b[1] - e.a[1]];
    return Math.sign(d[0] * (c[1] - e.a[1]) - d[1] * (c[0] - e.a[0])) || 1;
  };
  const angleOf = (s, e, j) => (s === 'F' ? 0 : (s === 'V' ? 1 : s === 'M' ? -1 : 1) * Math.PI * sideOf(e, j));
  const kids = F.map((f, j) => {
    if (!tree[j]) return null;
    const [, k] = tree[j];
    const e = edges[k];
    // final sign from the solved order where the step left it open
    let s = e.s;
    if (s === '?') {
      const pi = ord.indexOf(e.i), pj = ord.indexOf(e.j);
      const A = post.faces[pi];
      const bAbove = pj > pi;
      s = bAbove === up(A) ? 'V' : 'M';
    }
    return { from: tree[j][0], e, a0: angleOf(e.old, e, j), a1: angleOf(s, e, j) };
  });
  const preZ = new Map(pre.faces.map((f) => [f.id, f.W.elements[14]]));
  const postZ = new Map(post.faces.map((f) => [f.id, f.W.elements[14]]));
  const ids = F.map((f) => f.id);
  const base = F[fixI].M.clone();
  const preWfix = F[fixI].W.clone();
  const poseFn = (t) => {
    const E = t * t * (3 - 2 * t);
    const R = new Array(F.length).fill(null);
    R[fixI] = base.clone();
    const order = [];
    const seen = new Set([fixI]);
    const q = [fixI];
    while (q.length) { const i = q.shift(); order.push(i); for (let j = 0; j < F.length; j++) if (kids[j] && kids[j].from === i && !seen.has(j)) { seen.add(j); q.push(j); } }
    for (const j of order) {
      if (j === fixI) continue;
      const k = kids[j];
      const d = [k.e.b[0] - k.e.a[0], k.e.b[1] - k.e.a[1]];
      // relative transform: start from the old relative state, turn to the new one
      const ang = k.a0 + (k.a1 - k.a0) * E;
      R[j] = R[k.from].clone().multiply(rotAboutPaper(k.e.a, d, ang));
    }
    const out = new Map();
    void preWfix;
    F.forEach((f, i) => {
      const z = preZ.get(f.id) + (postZ.get(f.id) - preZ.get(f.id)) * E;
      // spread layers a little mid-move so they don't fight
      const lift = Math.sin(Math.PI * t) * 0.01 * (ord.indexOf(i) / n);
      out.set(ids[i], new Matrix4().makeTranslation(0, 0, z + lift).multiply(R[i]));
    });
    return out;
  };
  return { kind: 'fold', collapse: true, pre, post, moving: new Set(F.filter((f, i) => kids[i] && kids[i].a0 !== kids[i].a1).map((f) => f.id)), poseFn, full: true, axisP: [0, 0], axisD: [1, 0, 0], angle: Math.PI, line: { p: [0, 0], d: [1, 0], side: 1 } };
}
