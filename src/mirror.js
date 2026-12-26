// A low-resolution planar reflection for a flat surface (the cutting mat). Same camera maths as
// three's Reflector (examples/jsm/objects/Reflector.js), but instead of a mirror mesh it hands a texture
// and a texture matrix to an ordinary PBR material, which adds the reflection on top of its own
// shading (see View: the mat material's onBeforeCompile).
import * as THREE from 'three';

export class PlanarMirror {
  constructor() {
    this.camera = new THREE.PerspectiveCamera();
    this.matrix = new THREE.Matrix4();   // world -> reflection texture (projective)
    this.rt = null;
    this.scale = 0;
    this._n = new THREE.Vector3(); this._p = new THREE.Vector3(); this._c = new THREE.Vector3();
    this._view = new THREE.Vector3(); this._look = new THREE.Vector3(); this._target = new THREE.Vector3();
    this._rot = new THREE.Matrix4(); this._plane = new THREE.Plane(); this._clip = new THREE.Vector4(); this._q = new THREE.Vector4();
  }

  get texture() { return this.rt ? this.rt.texture : null; }

  // scale: share of the drawing-buffer size (0 frees the target)
  setSize(w, h, scale) {
    this.scale = scale;
    if (!scale) { if (this.rt) { this.rt.dispose(); this.rt = null; } return; }
    const W = Math.max(16, Math.round(w * scale)), H = Math.max(16, Math.round(h * scale));
    if (!this.rt) {
      this.rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType });
      this.rt.texture.name = 'Crease.mirror';
      this.rt.texture.generateMipmaps = false;
    } else this.rt.setSize(W, H);
  }

  // surface: the mesh whose plane (local z = 0, normal +z) reflects. hide: objects left out of it.
  render(renderer, scene, camera, surface, hide = []) {
    if (!this.rt) return false;
    const n = this._n, p = this._p, c = this._c, rot = this._rot;
    surface.updateMatrixWorld();
    p.setFromMatrixPosition(surface.matrixWorld);
    c.setFromMatrixPosition(camera.matrixWorld);
    rot.extractRotation(surface.matrixWorld);
    n.set(0, 0, 1).applyMatrix4(rot);
    const view = this._view.subVectors(p, c);
    if (view.dot(n) > 0) return false; // looking at it from below
    view.reflect(n).negate().add(p);
    rot.extractRotation(camera.matrixWorld);
    const look = this._look.set(0, 0, -1).applyMatrix4(rot).add(c);
    const target = this._target.subVectors(p, look).reflect(n).negate().add(p);
    const rc = this.camera;
    rc.position.copy(view);
    rc.up.set(0, 1, 0).applyMatrix4(rot).reflect(n);
    rc.lookAt(target);
    rc.far = camera.far;
    rc.updateMatrixWorld();
    rc.projectionMatrix.copy(camera.projectionMatrix);
    // the reflection is mirrored sideways, so the camera's view offset is mirrored as well
    rc.projectionMatrix.elements[8] *= -1;
    rc.projectionMatrix.elements[12] *= -1;
    this.matrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      .multiply(rc.projectionMatrix).multiply(rc.matrixWorldInverse);
    // oblique near plane on the surface, so nothing below it shows in the reflection
    const plane = this._plane.setFromNormalAndCoplanarPoint(n, p).applyMatrix4(rc.matrixWorldInverse);
    const clip = this._clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    const P = rc.projectionMatrix.elements, q = this._q;
    q.x = (Math.sign(clip.x) + P[8]) / P[0];
    q.y = (Math.sign(clip.y) + P[9]) / P[5];
    q.z = -1;
    q.w = (1 + P[10]) / P[14];
    clip.multiplyScalar(2 / clip.dot(q));
    P[2] = clip.x; P[6] = clip.y; P[10] = clip.z + 1; P[14] = clip.w;
    rc.projectionMatrixInverse.copy(rc.projectionMatrix).invert();

    const vis = hide.map((o) => o.visible);
    hide.forEach((o) => (o.visible = false));
    const prevRT = renderer.getRenderTarget();
    renderer.setRenderTarget(this.rt); // autoClear clears it
    renderer.render(scene, rc);
    renderer.setRenderTarget(prevRT);
    hide.forEach((o, i) => (o.visible = vis[i]));
    return true;
  }
}
