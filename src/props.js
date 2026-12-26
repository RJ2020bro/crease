// Desk details drawn with instancing: paper offcuts lying on the wood around the cutting mat, and dust
// motes drifting in the lamp light. Both are decoration only; picking never looks at them.
import * as THREE from 'three';

function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

// colours from the game's paper swatches
const OFFCUT_COLOURS = ['#d9553a', '#e0773a', '#e8b443', '#7fa36d', '#2f8f83', '#3f6fb5', '#6b5aa8', '#c4587d', '#f2ede4', '#f2ede4'];

// Offcuts: small triangles and strips, two instanced draws for the lot. Placed outside the mat so they
// never sit under the paper; a bigger mat (wide multi-sheet models) simply covers some of them.
export function makeOffcuts(seed = 5) {
  const r = rng(seed);
  const group = new THREE.Group();
  group.name = 'offcuts';
  const tri = new THREE.BufferGeometry();
  tri.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.4, 0, 0.5, -0.4, 0, -0.1, 0.5, 0], 3));
  tri.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
  tri.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0.4, 1], 2));
  const strip = new THREE.PlaneGeometry(1, 1);
  // Overlapping offcuts lie closer together than the depth buffer can tell apart, so they don't write
  // depth at all: they are drawn after the desk (renderOrder) in instance order, each over the ones
  // before it, and a polygon offset keeps them clear of the wood. The paper above still hides them.
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.88, metalness: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  const place = (geo, count, sizeFn) => {
    const m = new THREE.InstancedMesh(geo, mat, count);
    const o = new THREE.Object3D(), col = new THREE.Color();
    for (let i = 0; i < count; i++) {
      let x, y;
      do { x = (r() * 2 - 1) * 2.6; y = -1.2 + r() * 3.0; } while (Math.abs(x) < 1.28 && Math.abs(y) < 1.1);
      const [sx, sy] = sizeFn();
      o.position.set(x, y, -0.0056 + i * 0.0001); // under the mat (z -0.003), so a bigger mat covers them
      o.rotation.set(0, 0, r() * Math.PI * 2);
      o.scale.set(sx, sy, 1);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
      m.setColorAt(i, col.set(OFFCUT_COLOURS[Math.floor(r() * OFFCUT_COLOURS.length)]));
    }
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
    m.receiveShadow = true; // the paper's shadow falls on them as on the wood around them
    m.renderOrder = 1;
    return m;
  };
  group.add(place(tri, 14, () => { const s = 0.05 + r() * 0.08; return [s, s * (0.7 + r() * 0.6)]; }));
  group.add(place(strip, 9, () => [0.12 + r() * 0.22, 0.012 + r() * 0.02]));
  return group;
}

// Dust motes: tiny bright specks (bright enough for the bloom pass to catch). They drift only on frames
// that are drawn anyway, so they never keep the renderer awake.
export class Motes {
  constructor(max = 90, seed = 3) {
    const r = rng(seed);
    this.max = max;
    this.seeds = new Float32Array(max * 8);
    for (let i = 0; i < max; i++) {
      const o = i * 8;
      this.seeds[o] = (r() * 2 - 1) * 1.3;      // x
      this.seeds[o + 1] = (r() * 2 - 1) * 1.1;  // y
      this.seeds[o + 2] = r();                  // height phase
      this.seeds[o + 3] = r() * Math.PI * 2;    // drift phase
      this.seeds[o + 4] = 0.15 + r() * 0.35;    // drift speed
      this.seeds[o + 5] = 0.0022 + r() * 0.003; // size
      this.seeds[o + 6] = 0.6 + r() * 1.6;      // twinkle speed
      this.seeds[o + 7] = r() * Math.PI * 2;    // twinkle phase
    }
    this.material = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.9, 0.74).multiplyScalar(2.6), transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false });
    this.mesh = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1, 0), this.material, max);
    this.mesh.name = 'motes';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.t = 0;
    this.still = false;
    this.setCount(max);
  }

  setCount(n) {
    this.mesh.count = Math.max(0, Math.min(this.max, n | 0));
    this.mesh.visible = this.mesh.count > 0;
    this.update(0);
  }

  update(dt) {
    const n = this.mesh.count;
    if (!n) return;
    if (!this.still) this.t += dt;
    const t = this.t, a = this.mesh.instanceMatrix.array, s = this.seeds;
    for (let i = 0; i < n; i++) {
      const o = i * 8, sp = s[o + 4], ph = s[o + 3];
      const x = s[o] + Math.sin(t * sp * 0.7 + ph) * 0.06;
      const y = s[o + 1] + Math.cos(t * sp * 0.5 + ph * 1.3) * 0.05;
      const hz = (s[o + 2] + t * sp * 0.018) % 1, z = 0.04 + hz * 0.9;
      // fade in at the bottom and out at the top, so the wrap-around never pops
      const k = s[o + 5] * (0.65 + 0.35 * Math.sin(t * s[o + 6] + s[o + 7])) * Math.min(1, hz * 8, (1 - hz) * 8);
      const e = i * 16;
      a[e] = k; a[e + 1] = 0; a[e + 2] = 0; a[e + 3] = 0;
      a[e + 4] = 0; a[e + 5] = k; a[e + 6] = 0; a[e + 7] = 0;
      a[e + 8] = 0; a[e + 9] = 0; a[e + 10] = k; a[e + 11] = 0;
      a[e + 12] = x; a[e + 13] = y; a[e + 14] = z; a[e + 15] = 1;
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
