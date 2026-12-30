// Plays a model one fold at a time. The person drags the paper; the fold follows the finger.
import { bendAmount } from './bend.js';
import * as THREE from 'three';
import { build, poseAt, guideSegment, facesAt, paperSize } from './paper.js';
import { sfx, music } from './sound.js';

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export class Player {
  constructor(view, ui) {
    this.view = view;
    this.ui = ui; // callbacks: onStep(i, n, step), onDone(), onProgress(p)
    this.model = null;
    this.anim = null;
    this.drag = null;
    this.active = false;
    this.bindPointer();
  }

  load(model) {
    this.model = model;
    const { states, motions } = build(model);
    this.states = states;
    this.motions = motions;
    this.view.setSheetSize(...paperSize(model.paper));
    this.view.setPaper(model);
    this.view.controls.autoRotate = false;
    this.view.clearDecals();
    this.view.resetView();
    this.camBox = null;
    this.active = true;
    this.goto(0, true);
  }

  stop() { this.active = false; this.anim = null; this.drag = null; this.view.controls.autoRotate = false; this.view.onFrame = null; this.view.showGuides(null); this.view.uniforms.uHi.value = 0; }

  get n() { return this.motions.length; }

  // pose matrix for step i at t (only pose steps change it)
  poseMatrix(i, t) {
    let P = null;
    for (let k = 0; k < Math.min(i + 1, this.n); k++) {
      const m = this.motions[k];
      if (m.kind !== 'pose') continue;
      const f = k < i ? 1 : t;
      if (f <= 0) continue;
      const b = m.pre.bounds();
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(((m.pose.x || 0) * Math.PI) / 180, ((m.pose.y || 0) * Math.PI) / 180, ((m.pose.z || 0) * Math.PI) / 180, 'ZYX'));
      const qi = new THREE.Quaternion().slerp(q, ease(f));
      const R = new THREE.Matrix4().makeTranslation(b.cx, b.cy, 0).multiply(new THREE.Matrix4().makeRotationFromQuaternion(qi)).multiply(new THREE.Matrix4().makeTranslation(-b.cx, -b.cy, 0));
      P = P ? R.multiply(P) : R;
    }
    return P;
  }

  renderAt(i, t) {
    if (i >= this.n) {
      const s = this.states[this.n];
      this.view.draw(s.faces, new Map(s.faces.map((f) => [f.id, f.W])), { pose: this.poseMatrix(this.n, 1) });
      return;
    }
    const m = this.motions[i];
    const mats = poseAt(m, t);
    const hi = t === 0 && !this.drag ? this.hiSet(m) : null;
    this.view.draw(facesAt(m, t), mats, { pose: this.poseMatrix(i, t), hi, bend: this.bendFor(m, t) });
  }

  // How much the paper bends in mid-move (see bend.js): plain folds, reverse folds and turn-overs.
  bendFor(m, t) {
    const turn = m.kind === 'turn';
    if ((m.kind !== 'fold' && !turn) || m.subs || m.collapse || !m.axisP || this.view.noBend) return null;
    if (m.moving.size > (this.view.phone ? 64 : 128)) return null;
    const tt = m.unfold ? (t < 0.5 ? t * 2 : (1 - t) * 2) : t;
    const d = m.axisD, dl = Math.hypot(d[0], d[1]) || 1, dx = d[0] / dl, dy = d[1] / dl;
    if (m._dmax == null) {
      let dm = 0;
      for (const f of m.pre.faces) if (m.moving.has(f.id)) for (const q of m.pre.wpoly(f)) dm = Math.max(dm, Math.abs((q[0] - m.axisP[0]) * dy - (q[1] - m.axisP[1]) * dx));
      m._dmax = Math.max(dm, 0.05);
    }
    const beta = bendAmount(turn ? 'turn' : 'fold', tt, m._dmax, m.angle * tt);
    if (beta < 0.004) return null;
    const sign = new Map();
    for (const id of m.moving) sign.set(id, Math.sign(m.angleOf?.get(id) ?? m.angle) || 1);
    return { p: m.axisP, d: [dx, dy], z: m.full ? 0 : m.axisZ || 0, S: m._dmax, beta, sign };
  }

  hiSet(m) {
    if (m.kind === 'place') return m.moving;
    if (m.kind !== 'fold') return null;
    if (m.subs) { const s = new Set(); for (const x of m.subs) for (const id of x.moving) s.add(id); return s; }
    return m.moving;
  }

  goto(i, instant = false, celebrate = false) {
    this.i = Math.max(0, Math.min(this.n, i));
    this.t = 0;
    this.anim = null;
    this.view.controls.autoRotate = false;
    this.view.clearDecals();
    this.view.setCreases(this.states[this.i].faces);
    this.renderAt(this.i, 0);
    // keep the camera still from step to step: only reframe when the paper would leave the frame,
    // shrink to a small part of it, or the model is finished
    const fb = this.frameBox(this.i);
    const cb = this.camBox;
    const big = (b) => { const s = b.getSize(new THREE.Vector3()); return Math.max(s.x, s.y); };
    const inside = cb && cb.clone().expandByScalar(0.02).containsBox(fb);
    if (!cb || !inside || big(fb) < big(cb) * 0.55 || this.i >= this.n || instant) {
      this.camBox = fb.clone();
      this.view.frameTo(this.camBox, { instant });
    }
    this.updateGuides();
    if (this.i >= this.n) this.finish(celebrate);
    else this.ui.onStep(this.i, this.n, this.model.steps[this.i], this.motions[this.i]);
    if (this.replaying && this.i < this.n) { const at = this.i; setTimeout(() => { if (this.active && this.replaying && this.i === at && !this.anim) this.play(); }, 140); return; }
    const m = this.motions[this.i];
    if (m && (m.kind === 'pose' || m.kind === 'rotate')) setTimeout(() => { if (this.active && this.i < this.n && this.motions[this.i] === m && !this.anim) this.play(); }, 650);
  }

  // box that holds both the start and end of a step, so the camera does not chase the paper
  frameBox(i) {
    const box = new THREE.Box3();
    const add = (sheet, P) => {
      const v = new THREE.Vector3();
      let minZ = Infinity;
      const pts = [];
      for (const f of sheet.faces) for (const p of f.poly) {
        v.set(p[0], p[1], 0).applyMatrix4(f.W);
        if (P) v.applyMatrix4(P);
        pts.push(v.clone()); minZ = Math.min(minZ, v.z);
      }
      for (const q of pts) { q.z -= minZ; box.expandByPoint(q); }
    };
    if (i >= this.n) add(this.states[this.n], this.poseMatrix(this.n, 1));
    else {
      add(this.states[i], this.poseMatrix(i, 0));
      add(this.motions[i].kind === 'fold' && this.motions[i].unfold ? this.motions[i].folded : this.states[i + 1], this.poseMatrix(i, 1));
    }
    return box;
  }

  updateGuides() {
    const v = this.view;
    if (this.i >= this.n) { v.showGuides(null); v.uniforms.uHi.value = 0; return; }
    const m = this.motions[this.i];
    const step = this.model.steps[this.i];
    const lift = v.lift || 0;
    const topZ = Math.max(...m.pre.faces.map((f) => f.W.elements[14])) + lift + 0.003;
    if (m.kind === 'fold' && m.collapse) {
      const bb = m.pre.bounds();
      const A2 = step.arrow ? step.arrow[0] : [bb.cx, bb.y0 + (bb.y1 - bb.y0) * 0.2];
      const B2 = step.arrow ? step.arrow[1] : [bb.cx, bb.y1 - (bb.y1 - bb.y0) * 0.2];
      const a = new THREE.Vector3(A2[0], A2[1], topZ + 0.01), b = new THREE.Vector3(B2[0], B2[1], topZ + 0.01);
      this.dragA = a; this.dragB = b;
      v.showGuides({ a, b, kind: 'valley', z: topZ });
      v.uniforms.uHi.value = 0;
    } else if (m.kind === 'fold' && m.subs) {
      // compound move: arrow follows the lead fold
      const L = m.subs[m.lead];
      const seg = guideSegment(m);
      const A2 = this.anchor(m, step);
      const a = new THREE.Vector3(A2[0], A2[1], topZ + 0.004);
      const ax = new THREE.Vector3(L.axisD[0], L.axisD[1], 0).normalize();
      const b = a.clone().sub(new THREE.Vector3(L.axisP[0], L.axisP[1], a.z)).applyAxisAngle(ax, L.angle).add(new THREE.Vector3(L.axisP[0], L.axisP[1], a.z));
      b.z = topZ + 0.01;
      this.dragA = a; this.dragB = b;
      v.showGuides({ seg, a, b, kind: 'valley', z: topZ });
      v.uniforms.uHi.value = 1;
    } else if (m.kind === 'fold') {
      const seg = guideSegment(m);
      const A2 = this.anchor(m, step);
      const a = new THREE.Vector3(A2[0], A2[1], topZ + 0.004);
      // where the anchor ends up
      const W = new THREE.Matrix4().makeTranslation(0, 0, 0);
      const ax = new THREE.Vector3(m.axisD[0], m.axisD[1], 0).normalize();
      const b = a.clone().sub(new THREE.Vector3(m.axisP[0], m.axisP[1], a.z)).applyAxisAngle(ax, m.angle).add(new THREE.Vector3(m.axisP[0], m.axisP[1], a.z));
      if (m.full) b.z = topZ + 0.01;
      void W;
      this.dragA = a; this.dragB = b;
      v.showGuides({ seg, a, b, kind: step.fold, z: topZ });
      v.uniforms.uHi.value = 1;
    } else if (m.kind === 'turn') {
      const bb = m.pre.bounds();
      const a = new THREE.Vector3(bb.x1 - 0.02, bb.cy, topZ + 0.01), b = new THREE.Vector3(bb.x0 + 0.02, bb.cy, topZ + 0.01);
      this.dragA = a; this.dragB = b;
      v.showGuides({ a, b, kind: 'valley', z: topZ });
      v.uniforms.uHi.value = 0;
    } else if (m.kind === 'place') {
      const a = new THREE.Vector3(m.center[0], m.center[1], topZ + 0.01), b = new THREE.Vector3(m.center[0] + m.to[0], m.center[1] + m.to[1], topZ + 0.01);
      this.dragA = a; this.dragB = b;
      v.showGuides({ a, b, kind: 'valley', z: topZ });
      v.uniforms.uHi.value = 1;
    } else { v.showGuides(null); v.uniforms.uHi.value = 0; this.dragA = null; }
  }

  anchor(m, step) {
    if (m.anchor) return m.anchor;
    if (step.from) return step.from;
    if (step.move) {
      // pull the move point to the moving faces' far edge so the arrow reads well
      return step.move;
    }
    return m.line.p;
  }

  canDrag() {
    if (!this.active || this.anim || this.i >= this.n) return false;
    const m = this.motions[this.i];
    return m.kind === 'fold' || m.kind === 'turn' || m.kind === 'place';
  }

  bindPointer() {
    const el = this.view.canvas;
    el.addEventListener('pointerdown', (e) => {
      if (!this.canDrag() || this.drag || e.isPrimary === false || e.button > 0) return;
      // while there is a fold to make, one finger anywhere on the table makes it: no aiming at the
      // paper, and the view never spins by accident. Look around once the model is done.
      e.stopImmediatePropagation();
      el.setPointerCapture(e.pointerId);
      const sA = this.view.toScreen(this.dragA), sB = this.view.toScreen(this.dragB);
      let vx = sB.x - sA.x, vy = sB.y - sA.y;
      let len2 = vx * vx + vy * vy;
      // very short arrows on screen (tiny flaps, top-down view) still need a usable drag distance
      const minLen = Math.min(this.view.w, this.view.h) * 0.22;
      if (len2 < minLen * minLen) { const k = minLen / Math.sqrt(Math.max(len2, 1)); vx *= k; vy *= k; len2 = vx * vx + vy * vy; }
      this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, vx, vy, len2, p: 0, turn: this.motions[this.i].kind === 'turn' };
      this.view.controls.enabled = false;
      this.view.uniforms.uHi.value = 0;
      sfx.tap();
    }, { capture: true });
    el.addEventListener('pointermove', (e) => {
      const d = this.drag;
      if (!d || e.pointerId !== d.id) return;
      const dx = e.clientX - d.x, dy = e.clientY - d.y;
      let p = d.turn ? Math.abs(dx) / (this.view.w * 0.45) : (dx * d.vx + dy * d.vy) / d.len2;
      p = Math.max(0, Math.min(1, p));
      if (p > 0.04 && d.p <= 0.04) sfx.swish();
      d.p = p;
      const m = this.motions[this.i];
      this.t = m.unfold ? p * 0.5 : p;
      this.renderAt(this.i, this.t);
      this.view.guideOpacity(Math.max(0, 1 - p * 3));
      this.ui.onProgress && this.ui.onProgress(p);
    });
    const end = (e) => {
      const d = this.drag;
      if (!d || e.pointerId !== d.id) return;
      this.drag = null;
      this.view.controls.enabled = true;
      if (d.p > 0.38) this.play(this.t);
      else this.animate(this.t, 0, 0.3, () => { this.view.guideOpacity(1); this.updateGuides(); });
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
  }

  animate(from, to, dur, done) {
    this.anim = { from, to, dur, e: 0, done };
    this.view.onFrame = (dt) => this.tick(dt);
  }

  tick(dt) {
    let busy = this.view.stepDecals(dt);
    const a = this.anim;
    if (a) {
      a.e = Math.min(a.dur, a.e + dt);
      const k = a.dur ? a.e / a.dur : 1;
      const kk = a.to > a.from ? 1 - Math.pow(1 - k, 2.2) : ease(k);
      this.t = a.from + (a.to - a.from) * kk;
      this.renderAt(this.i, this.t);
      if (a.e >= a.dur) { this.anim = null; a.done && a.done(); }
      busy = true;
    }
    return busy;
  }

  // finish the current step from t
  play(from = 0) {
    if (this.i >= this.n || (this.anim && from === 0)) return;
    const m = this.motions[this.i];
    this.view.guideOpacity(0);
    if (from === 0) sfx.swish();
    const dur = ((m.kind === 'pose' ? 1.3 : m.unfold ? 1.5 : m.subs ? 0.55 * m.subs.length : m.collapse ? 1.4 : 0.75) * (1 - from) + 0.12) / (this.replaying ? this.replaySpeed : 1);
    this.animate(from, 1, dur, () => {
      sfx.crease();
      if (navigator.vibrate) navigator.vibrate(12);
      if (m.kind === 'fold' && !m.unfold && !m.collapse) {
        const seg = guideSegment(m);
        let top = 0;
        const post = m.post;
        if (post && !this.poseMatrix(this.i, 1)) for (const f of post.faces) top = Math.max(top, f.W.elements[14]);
        if (seg && !this.poseMatrix(this.i, 1)) this.view.sweep(seg, top);
      }
      if (m.kind === 'fold' || m.kind === 'turn' || m.kind === 'place') music.duck();
      this.i += 1;
      this.t = 0;
      this.view.guideOpacity(1);
      this.goto(this.i, false, true);
    });
  }

  // Replay: every fold from flat paper to the finished model, hands-free, a bit faster than real time
  replay(speed = 1.6) {
    if (!this.model || this.anim || this.drag) return;
    this.replaying = true; this.replaySpeed = speed; this.view.controls.autoRotate = false;
    this.camBox = null; this.goto(0, true);
  }

  back() {
    if (this.anim || this.drag) return;
    if (this.i > 0) this.goto(this.i - 1);
  }

  finish(withSound = true) {
    this.view.showGuides(null);
    this.view.uniforms.uHi.value = 0;
    if (this.model.face) this.view.addFace(this.model.face);
    if (!this.view.onFrame) this.view.onFrame = (dt) => this.tick(dt);
    setTimeout(() => { if (this.active && this.i >= this.n) { this.view.controls.autoRotate = true; this.view.controls.autoRotateSpeed = 1.6; } }, 900);
    if (withSound) { sfx.done(); this.view.glow(); }
    const wasReplay = !!this.replaying; this.replaying = false;
    this.ui.onDone({ replay: wasReplay });
  }
}
