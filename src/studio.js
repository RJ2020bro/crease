// Make your own: drag any corner or edge point onto another point to fold there.
import * as THREE from 'three';
import { Sheet, applyStep, poseAt, guideSegment } from './paper.js';
import { sfx } from './sound.js';

const SNAP_PX = 34;

export class Studio {
  constructor(view, ui) {
    this.view = view;
    this.ui = ui; // onChange(def), onHint(text)
    this.active = false;
    this.opts = { fold: 'valley', layers: 'all', unfold: false };
    this.snapGroup = new THREE.Group();
    view.scene.add(this.snapGroup);
    this.dotGeo = new THREE.CircleGeometry(0.011, 16);
    this.dotMat = new THREE.MeshBasicMaterial({ color: 0x2b2522, transparent: true, opacity: 0.55, depthTest: false });
    this.hotMat = new THREE.MeshBasicMaterial({ color: 0xd2492a, depthTest: false });
    this.bind();
  }

  load(def) {
    this.def = def;
    this.view.setSheetSize(def.paper.w, def.paper.h);
    this.view.setPaper(def);
    this.view.clearDecals();
    this.view.controls.autoRotate = false;
    this.rebuild();
    this.active = true;
    this.view.resetView();
    this.view.frameTo(this.box(), { instant: true, tilt: 0.12, azimuth: -Math.PI / 2 });
    this.ui.onChange(def);
  }

  stop() { this.active = false; this.snapGroup.clear(); this.view.showGuides(null); this.view.onFrame = null; this.view.uniforms.uHi.value = 0; }

  rebuild() {
    let s = new Sheet(this.def.paper);
    const good = [];
    for (const st of this.def.steps) {
      try { s = applyStep(s, st).post; good.push(st); } catch { break; }
    }
    this.def.steps = good;
    this.sheet = s;
    this.drawSheet();
  }

  drawSheet(hi) {
    if (this._creaseFor !== this.sheet) { this._creaseFor = this.sheet; this.view.setCreases(this.sheet.faces); }
    this.view.draw(this.sheet.faces, new Map(this.sheet.faces.map((f) => [f.id, f.W])), { hi });
    this.drawSnaps();
  }

  box() {
    const b = new THREE.Box3();
    const s = this.sheet.bounds();
    b.expandByPoint(new THREE.Vector3(s.x0, s.y0, 0));
    b.expandByPoint(new THREE.Vector3(s.x1, s.y1, 0.02));
    // leave room to fold things outward
    b.expandByScalar(0.12);
    return b;
  }

  topZ() { return Math.max(...this.sheet.faces.map((f) => f.W.elements[14])) + (this.view.lift || 0) + 0.004; }

  drawSnaps(hot) {
    this.snapGroup.clear();
    if (!this.sheet.flatNow) return;
    this.snaps = this.sheet.snapPoints();
    const z = this.topZ();
    for (const s of this.snaps) {
      const m = new THREE.Mesh(this.dotGeo, hot && hot.includes(s) ? this.hotMat : this.dotMat);
      m.position.set(s.p[0], s.p[1], z + 0.002);
      m.scale.setScalar(s.kind === 'corner' ? 1 : 0.7);
      m.renderOrder = 5;
      this.snapGroup.add(m);
    }
    this.view.dirty();
  }

  nearestSnap(x, y) {
    let best = null, bd = SNAP_PX;
    const z = this.topZ();
    for (const s of this.snaps || []) {
      const sc = this.view.toScreen(new THREE.Vector3(s.p[0], s.p[1], z));
      const d = Math.hypot(sc.x - x, sc.y - y);
      if (d < bd) { bd = d; best = s; }
    }
    return best;
  }

  candidate(from, to) {
    const step = { fold: this.opts.fold, from, to };
    if (this.opts.layers === 'top') step.sel = { top: 1, at: from };
    if (this.opts.unfold) step.unfold = true;
    step.text = this.describe(from, to);
    try {
      const m = applyStep(this.sheet, step);
      return { step, m };
    } catch { return null; }
  }

  describe(from, to) {
    const b = this.sheet.bounds();
    const kindAt = (p) => {
      const s = (this.snaps || []).find((q) => Math.hypot(q.p[0] - p[0], q.p[1] - p[1]) < 1e-4);
      if (Math.hypot(p[0] - b.cx, p[1] - b.cy) < 1e-3) return 'the center';
      if (!s) return 'that spot';
      return s.kind === 'corner' ? 'the corner' : 'the middle of the edge';
    };
    const a = kindAt(from), c = kindAt(to);
    const verb = this.opts.fold === 'mountain' ? 'Fold back' : 'Fold';
    const tail = this.opts.unfold ? ', then open it again.' : '.';
    if (a === 'the corner' && c === 'the corner') return `${verb} corner to corner${tail}`;
    return `${verb} ${a === 'that spot' ? 'this point' : a} to ${c}${tail}`;
  }

  bind() {
    const el = this.view.canvas;
    el.addEventListener('pointerdown', (e) => {
      if (!this.active || this.anim || !this.sheet.flatNow) return;
      const s = this.nearestSnap(e.clientX, e.clientY);
      if (!s) return;
      e.stopImmediatePropagation();
      el.setPointerCapture(e.pointerId);
      this.view.controls.enabled = false;
      this.drag = { id: e.pointerId, from: s, cand: null };
      this.drawSnaps([s]);
      sfx.tap();
    }, { capture: true });
    el.addEventListener('pointermove', (e) => {
      const d = this.drag;
      if (!d || d.id !== e.pointerId) return;
      const near = this.nearestSnap(e.clientX, e.clientY);
      let to;
      if (near && near !== d.from) to = near.p;
      else {
        const p = this.view.tablePoint(e.clientX, e.clientY, this.topZ());
        if (!p) return;
        to = [p.x, p.y];
      }
      if (Math.hypot(to[0] - d.from.p[0], to[1] - d.from.p[1]) < 0.01) { d.cand = null; this.view.showGuides(null); this.drawSheet(); return; }
      d.cand = this.candidate(d.from.p, to);
      d.snapped = !!(near && near !== d.from);
      if (!d.cand) { this.view.showGuides(null); this.drawSheet(); return; }
      const z = this.topZ();
      const pre = d.cand.m.pre.faces;
      this.view.draw(pre, new Map(pre.map((f) => [f.id, f.W])), { hi: d.cand.m.moving });
      this.view.uniforms.uHi.value = 1;
      this.view.showGuides({ seg: guideSegment(d.cand.m), a: new THREE.Vector3(d.from.p[0], d.from.p[1], z), b: new THREE.Vector3(to[0], to[1], z), kind: this.opts.fold, z });
      this.drawSnaps(near ? [d.from, near] : [d.from]);
    });
    const end = (e) => {
      const d = this.drag;
      if (!d || d.id !== e.pointerId) return;
      this.drag = null;
      this.view.controls.enabled = true;
      this.view.showGuides(null);
      this.view.uniforms.uHi.value = 0;
      if (d.cand) this.commit(d.cand);
      else this.drawSheet();
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
  }

  commit({ step, m }) {
    this.snapGroup.clear();
    sfx.swish();
    this.anim = { e: 0, dur: m.unfold ? 1.1 : 0.6 };
    this.view.onFrame = (dt) => {
      if (!this.anim) return false;
      this.anim.e = Math.min(this.anim.dur, this.anim.e + dt);
      const k = this.anim.e / this.anim.dur;
      const t = 1 - Math.pow(1 - k, 2.2);
      this.view.draw(m.pre.faces, poseAt(m, t), {});
      if (k >= 1) {
        this.anim = null;
        sfx.crease();
        this.def.steps.push(step);
        this.sheet = m.post;
        this.drawSheet();
        this.ui.onChange(this.def, step);
      }
      return true;
    };
  }

  turn() { this.push({ turn: true, text: 'Turn it over.' }); }
  rotate() { this.push({ rotate: 45, text: 'Turn the paper a little.' }); }

  push(step) {
    if (this.anim) return;
    let m;
    try { m = applyStep(this.sheet, step); } catch { return; }
    this.commit({ step, m });
  }

  undo() {
    if (this.anim || !this.def.steps.length) return;
    this.def.steps.pop();
    this.rebuild();
    this.ui.onChange(this.def);
  }

  clear() {
    this.def.steps = [];
    this.rebuild();
    this.view.frameTo(this.box(), { tilt: 0.12, azimuth: -Math.PI / 2 });
    this.ui.onChange(this.def);
  }

  setPaper(changes) {
    Object.assign(this.def, changes.look || {});
    if (changes.paper) { this.def.paper = { ...this.def.paper, ...changes.paper }; this.def.steps = []; }
    this.view.setSheetSize(this.def.paper.w, this.def.paper.h);
    this.view.setPaper(this.def);
    this.rebuild();
    this.view.frameTo(this.box(), { tilt: 0.12, azimuth: -Math.PI / 2 });
    this.ui.onChange(this.def);
  }
}
