// Checks the graphics helpers without a browser: quality tiers and the frame-time governor, the planar
// reflection's camera maths, the procedural PBR maps and the instanced desk props.
// Run: node test/graphics.mjs
import * as THREE from 'three';
import { LEVELS, TIER_LEVEL, Governor, detectTier, forcedTier } from '../src/quality.js';
import { PlanarMirror } from '../src/mirror.js';
import { paperDetailMaps, matNormalMap } from '../src/look.js';
import { makeOffcuts, Motes } from '../src/props.js';
import { GradeShader } from '../src/post.js';

let bad = 0;
const check = (ok, msg) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${msg}`); if (!ok) bad++; };

// ---------- tiers ----------
check(detectTier({ touch: true, minScreen: 390, dpr: 3, cores: 6 }) === 'medium', 'phone starts on medium');
check(detectTier({ touch: false, minScreen: 1080, dpr: 2, cores: 10, memory: 8 }) === 'high', 'desktop starts on high');
check(detectTier({ touch: false, minScreen: 900, dpr: 1, cores: 4, memory: 4 }) === 'medium', 'small desktop starts on medium');
check(detectTier({ touch: true, minScreen: 360, dpr: 2, cores: 2, memory: 2 }) === 'low', 'weak phone starts on low');
check(forcedTier('?quality=low') === 'low' && forcedTier('?quality=high&x=1') === 'high' && forcedTier('?quality=ultra') === null && forcedTier('') === null, '?quality= forces a tier');
check(LEVELS[TIER_LEVEL.low].post === false && LEVELS[TIER_LEVEL.low].mirror === 0 && LEVELS[TIER_LEVEL.low].pr === 1, 'low tier is the plain renderer');
check(LEVELS[0].pr === 2 && LEVELS[TIER_LEVEL.medium].pr === 1.5, 'pixel-ratio caps 2 / 1.5 / 1');
// the steps down go: reflections off, then bloom off, then resolution
const M = TIER_LEVEL.medium;
const steps = LEVELS.slice(M + 1).map((L, i) => { const P = LEVELS[M + i]; return P.mirror && !L.mirror ? 'mirror' : P.bloom && !L.bloom ? 'bloom' : P.pr > L.pr ? 'resolution' : '?'; });
check(steps.join(',') === 'mirror,bloom,resolution', `steps down from medium: ${steps.join(', ')}`);

// ---------- governor ----------
{
  const changes = [];
  const g = new Governor({ start: 1, ceiling: 1, onChange: (l) => changes.push(l) });
  for (let i = 0; i < 300; i++) g.sample(16.7);
  check(g.level === 1 && !changes.length, 'steady 60 fps keeps the tier');
  let t = 0;
  while (t < 2600) { g.sample(33.4); t += 33.4; }
  check(g.level === 2, `slow frames for 2 s drop one step (level ${g.level})`);
  t = 0; while (t < 1000) { g.sample(33.4); t += 33.4; }
  check(g.level === 2, 'no second drop while settling');
  t = 0; while (t < 30000) { g.sample(16.7); t += 16.7; }
  check(g.level === 1, `long smooth run climbs back (level ${g.level})`);
  t = 0; while (t < 60000) { g.sample(16.7); t += 16.7; }
  check(g.level === 1, 'never climbs above the start tier');
  t = 0; while (t < 4000) { g.sample(40); t += 40; }
  check(g.level === 2, 'drops again when slow');
  t = 0; while (t < 60000 && g.level !== 1) { g.sample(16.7); t += 16.7; }
  check(g.level === 1, 'climbs again after a long smooth run');
  // slow again right after climbing: that step is now off limits
  t = 0; while (t < 3500) { g.sample(40); t += 40; }
  t = 0; while (t < 120000) { g.sample(16.7); t += 16.7; }
  check(g.level === 2, `a step that failed right after climbing is not retried (level ${g.level})`);
  const s = new Governor({ start: 0 });
  for (let i = 0; i < 40; i++) s.sample(400);
  check(s.level === 0, 'stalls (shader compiles, tab switches) are ignored');
  const f = new Governor({ start: 0, forced: true });
  for (let i = 0; i < 400; i++) f.sample(50);
  check(f.level === 0, 'a forced tier never changes');
  const lo = new Governor({ start: TIER_LEVEL.low });
  for (let i = 0; i < 400; i++) lo.sample(50);
  check(lo.level === TIER_LEVEL.low, 'low is the floor');
  const fast = new Governor({ start: 1, ceiling: 1 });
  for (let i = 0; i < 2000; i++) fast.sample(8.3);
  t = 0; while (t < 2600) { fast.sample(25); t += 25; }
  check(fast.level === 2, '120 Hz display: drops when frames slow down');
}

// ---------- planar reflection ----------
{
  const cam = new THREE.PerspectiveCamera(32, 0.6, 0.02, 60);
  cam.up.set(0, 0, 1);
  cam.position.set(0.3, -1.6, 2.4);
  cam.lookAt(0, 0.1, 0);
  cam.setViewOffset(500, 1000, 0, 120, 420, 840); // like the game's inset framing
  cam.updateMatrixWorld();
  const surface = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.9));
  surface.position.z = -0.003;
  surface.updateMatrixWorld();
  const m = new PlanarMirror();
  m.rt = { texture: {}, dispose() {}, setSize() {} };
  const fake = { getRenderTarget: () => null, setRenderTarget() {}, render() {} };
  const did = m.render(fake, new THREE.Scene(), cam, surface, []);
  check(did, 'reflection renders from above the mat');
  // a point above the mat and the spot on the mat where the main camera sees its mirror image must
  // land on the same reflection texel
  let worst = 0;
  for (const A of [[0.2, 0.3, 0.25], [-0.4, -0.2, 0.1], [0.0, 0.5, 0.6]]) {
    const a = new THREE.Vector3(...A);
    const img = a.clone(); img.z = -0.003 - (a.z + 0.003);
    const dir = img.clone().sub(cam.position);
    const k = (-0.003 - cam.position.z) / dir.z;
    const F = cam.position.clone().add(dir.multiplyScalar(k));
    const pa = new THREE.Vector4(a.x, a.y, a.z, 1).applyMatrix4(m.matrix), pf = new THREE.Vector4(F.x, F.y, F.z, 1).applyMatrix4(m.matrix);
    worst = Math.max(worst, Math.hypot(pa.x / pa.w - pf.x / pf.w, pa.y / pa.w - pf.y / pf.w));
  }
  check(worst < 1e-6, `reflection lines up with the mirror image (error ${worst.toExponential(1)})`);
  // the oblique near plane cuts at the mat: a point just below it is clipped, one just above is kept
  const clipZ = (z) => { const v = new THREE.Vector4(0.1, 0.1, z, 1).applyMatrix4(m.camera.matrixWorldInverse).applyMatrix4(m.camera.projectionMatrix); return v.z / v.w; };
  check(clipZ(-0.05) < -1 && clipZ(0.05) > -1, 'nothing below the mat shows in the reflection');
  cam.position.z = -1; cam.updateMatrixWorld();
  check(!m.render(fake, new THREE.Scene(), cam, surface, []), 'no reflection from below');
}

// ---------- PBR maps ----------
{
  const { normal, rough } = paperDetailMaps(64);
  const d = normal.image.data, r = rough.image.data;
  let maxErr = 0, rmin = 255, rmax = 0, tilted = 0;
  for (let i = 0; i < 64 * 64; i++) {
    const x = d[i * 4] / 127.5 - 1, y = d[i * 4 + 1] / 127.5 - 1, z = d[i * 4 + 2] / 127.5 - 1;
    maxErr = Math.max(maxErr, Math.abs(Math.hypot(x, y, z) - 1));
    if (z < 0.995) tilted++;
    rmin = Math.min(rmin, r[i * 4 + 1]); rmax = Math.max(rmax, r[i * 4 + 1]);
  }
  check(maxErr < 0.03, `paper normal map holds unit normals (error ${maxErr.toFixed(3)})`);
  check(tilted > 64 * 64 * 0.2, 'paper normal map has visible fibre relief');
  check(rmin > 0.6 * 255 && rmax < 255 && rmax - rmin > 8, `paper roughness ${(rmin / 255).toFixed(2)}-${(rmax / 255).toFixed(2)}`);
  check(normal.wrapS === THREE.RepeatWrapping && normal.generateMipmaps, 'paper maps tile and mipmap');
  const mn = matNormalMap(32);
  check(mn.image.width === 32 && mn.image.data.length === 32 * 32 * 4, 'mat normal map');
}

// ---------- instanced props ----------
{
  const g = makeOffcuts();
  const inst = g.children.filter((c) => c.isInstancedMesh);
  check(inst.length === 2, 'offcuts are two instanced draws');
  const mtx = new THREE.Matrix4(), p = new THREE.Vector3();
  let onMat = 0, n = 0;
  for (const im of inst) for (let i = 0; i < im.count; i++) { im.getMatrixAt(i, mtx); p.setFromMatrixPosition(mtx); n++; if (Math.abs(p.x) < 1.28 && Math.abs(p.y) < 1.1) onMat++; if (p.z > -0.003) onMat++; }
  check(n >= 20 && onMat === 0, `${n} offcuts, all on the wood around the mat`);
  const mo = new Motes(40);
  mo.setCount(25);
  check(mo.mesh.isInstancedMesh && mo.mesh.count === 25, 'motes are one instanced draw');
  for (let k = 0; k < 600; k++) mo.update(1 / 60);
  let inside = true;
  for (let i = 0; i < 25; i++) { mo.mesh.getMatrixAt(i, mtx); p.setFromMatrixPosition(mtx); if (Math.abs(p.x) > 1.5 || Math.abs(p.y) > 1.3 || p.z < 0.03 || p.z > 1) inside = false; }
  check(inside, 'motes stay in the light above the desk');
  mo.setCount(0);
  check(!mo.mesh.visible, 'no motes on low');
  const still = new Motes(10); still.still = true; still.update(1); const t0 = still.t; still.update(1);
  check(still.t === t0, 'reduced motion: motes hold still');
}

// ---------- grade shader ----------
check(GradeShader.fragmentShader.includes('ACESFilmicToneMapping') && 'toneMappingExposure' in GradeShader.uniforms, 'grade pass tone-maps with ACES');

if (bad) console.log(`${bad} failed`);
process.exit(bad ? 1 : 0);
