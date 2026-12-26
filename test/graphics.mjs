// Checks the graphics helpers without a browser: quality tiers and the frame-time governor, the planar
// reflection's camera maths, the procedural PBR maps and the instanced desk props.
// Run: node test/graphics.mjs
import * as THREE from 'three';
import { LEVELS, TIER_LEVEL, Governor, detectTier, forcedTier, savedLevel, saveValue, SAVED_FOR } from '../src/quality.js';
import { PlanarMirror } from '../src/mirror.js';
import { paperDetailMaps, matNormalMap } from '../src/look.js';
import { makeOffcuts, Motes } from '../src/props.js';
import { GradeShader, Post, probeHDR } from '../src/post.js';
import { PAPERS } from '../src/papers.js';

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
check(LEVELS[TIER_LEVEL.medium].tier === 'medium' && LEVELS[TIER_LEVEL.medium].mirror > 0 && LEVELS[TIER_LEVEL.medium].bloom, 'medium starts with reflection and bloom');
// what each step down turns off or makes smaller
const stepName = (P, L) => {
  const ch = [];
  if (P.post && !L.post) return ['plain'];        // the plain renderer: post chain, room light, maps, dust go together
  if (P.pr !== L.pr) ch.push('resolution');
  if (P.mirror && !L.mirror) ch.push('mirror'); else if (P.mirror !== L.mirror) ch.push('mirror size');
  if (P.bloom !== L.bloom) ch.push('bloom');
  if (P.shadow !== L.shadow) ch.push('shadow');
  for (const k of ['env', 'detail', 'motes', 'msaa', 'post']) if (P[k] !== L[k]) ch.push(k);
  return ch;
};
const allSteps = LEVELS.slice(1).map((L, i) => stepName(LEVELS[i], L));
check(allSteps.every((c) => c.length === 1), `every step changes one thing: ${allSteps.map((c) => c.join('+')).join(', ')}`);
const M = TIER_LEVEL.medium;
const steps = allSteps.slice(M).map((c) => c[0]);
check(steps.join(',') === 'mirror,bloom,resolution,plain', `steps down from medium: ${steps.join(', ')}`);
check(LEVELS.slice(1).every((L, i) => L.pr <= LEVELS[i].pr && L.mirror <= LEVELS[i].mirror && L.shadow <= LEVELS[i].shadow && !(L.post && !LEVELS[i].post) && !(L.bloom && !LEVELS[i].bloom)), 'levels only ever get cheaper');

// saved level: a day at most, never above the start tier, older formats ignored
{
  const now = 1e12, M3 = TIER_LEVEL.medium;
  check(savedLevel(saveValue(6, now - 3600e3), now, M3) === 6, 'a level saved an hour ago is used');
  check(savedLevel(saveValue(6, now - SAVED_FOR - 1), now, M3) === M3, 'a saved level expires after a day');
  check(savedLevel(saveValue(1, now), now, M3) === M3, 'a saved level never starts above the tier');
  check(savedLevel('5', now, M3) === M3 && savedLevel('nonsense', now, M3) === M3 && savedLevel(null, now, M3) === M3, 'old or broken values are ignored');
  check(savedLevel(saveValue(6, now + 60e3), now, M3) === M3, 'a saved time in the future is ignored');
}

// ---------- governor ----------
// feed frames: ms each, for dur ms; drawn frames by default
const run = (g, ms, dur, drawn = true) => { let t = 0; while (t < dur) { g.frame(ms, drawn, !drawn); t += ms; } };
{
  const changes = [];
  const g = new Governor({ start: 1, ceiling: 1, onChange: (l) => changes.push(l) });
  for (let i = 0; i < 300; i++) g.sample(16.7);
  check(g.level === 1 && !changes.length, 'steady 60 fps keeps the tier');
  check(Math.abs(g.baseline - 16.7) < 0.1, `display interval measured during warm-up (${g.baseline.toFixed(2)} ms)`);
  run(g, 33.4, 2600);
  check(g.level === 2, `slow frames for 2 s drop one step (level ${g.level})`);
  run(g, 33.4, 1000);
  check(g.level === 2, 'no second drop while settling');
  run(g, 16.7, 30000);
  check(g.level === 1, `long smooth run climbs back (level ${g.level})`);
  run(g, 16.7, 60000);
  check(g.level === 1, 'never climbs above the start tier');
  run(g, 40, 4000);
  check(g.level === 2, 'drops again when slow');
  run(g, 16.7, 120000);
  check(g.level === 2, `a step dropped twice stays off for the session (level ${g.level})`);
  check(changes.join(',') === '2,1,2', `changes ${changes.join(',')}`);
}
{
  // slow again right after climbing back: that step is off limits at once
  const g = new Governor({ start: 1, ceiling: 1 });
  run(g, 16.7, 5000); run(g, 40, 3000); run(g, 16.7, 30000);
  check(g.level === 1, 'climbed back once');
  run(g, 40, 3500); run(g, 16.7, 120000);
  check(g.level === 2, `a step that failed right after climbing is not retried (level ${g.level})`);
}
{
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
  run(fast, 25, 2600);
  check(fast.level === 2, '120 Hz display: drops when frames slow down');
}
// steady caps are normal
{
  const lpm = new Governor({ start: TIER_LEVEL.medium });
  run(lpm, 33.3, 4000, false); run(lpm, 33.3, 120000);
  check(lpm.level === TIER_LEVEL.medium && Math.abs(lpm.baseline - 33.3) < 0.01, `iPhone Low Power Mode (30 fps cap) keeps every effect (level ${lpm.level}, display ${lpm.baseline} ms)`);
  const lpmDrawn = new Governor({ start: TIER_LEVEL.medium });
  run(lpmDrawn, 33.3, 120000);
  check(lpmDrawn.level === TIER_LEVEL.medium, '30 fps cap with every frame drawn: no drop either');
  // heavy drawing from the very first frame (no idle frames to measure the display by) still sheds
  const busy = new Governor({ start: TIER_LEVEL.medium });
  run(busy, 50, 10000);
  check(busy.level > TIER_LEVEL.medium, `GPU-bound from the first frame still drops (level ${busy.level}, display taken as ${busy.baseline.toFixed(1)} ms)`);
  const busy2 = new Governor({ start: TIER_LEVEL.medium });
  run(busy2, 33.3, 6000); run(busy2, 16.7, 1000);
  check(Math.abs(busy2.baseline - 16.7) < 0.01, 'drawn frames that come faster correct the display interval');
  const hz90 = new Governor({ start: 0 });
  run(hz90, 11.1, 3000, false); run(hz90, 11.1, 120000);
  check(hz90.level === 0, '90 Hz screen keeps the tier');
  const hz120 = new Governor({ start: 0 });
  run(hz120, 8.33, 5000, false); run(hz120, 16.7, 120000);
  check(hz120.level === 0, '120 Hz screen drawing at a steady 60 fps keeps the tier');
  const hz144 = new Governor({ start: 0 });
  run(hz144, 6.94, 5000, false); run(hz144, 6.94, 60000);
  check(hz144.level === 0, '144 Hz screen keeps the tier');
  const capped = new Governor({ start: 0, frameCap: 33.3 });
  run(capped, 16.7, 5000, false); run(capped, 33.3, 120000);
  check(capped.level === 0, "the game's own frame cap is not slowness");
  // Low Power Mode switched on mid-session: idle frames move the display interval along
  const later = new Governor({ start: 0 });
  run(later, 16.7, 6000, false);
  run(later, 33.3, 3000, false); run(later, 33.3, 60000);
  check(later.level === 0 && Math.abs(later.baseline - 33.3) < 0.01, 'a 30 fps cap that starts later is followed');
}
// real overload: steps down in order, one at a time, then recovers
{
  const changes = [];
  const g = new Governor({ start: 0, onChange: (l) => changes.push(l) });
  run(g, 16.7, 6000, false);
  // the GPU needs 45 ms a frame on every level but the plain renderer
  let t = 0;
  while (t < 120000 && g.level < TIER_LEVEL.low) { g.frame(45, true); t += 45; }
  check(g.level === TIER_LEVEL.low && changes.every((l, i) => l === i + 1), `overload drops one step at a time down to low (${changes.join(',')}) in ${(t / 1000).toFixed(1)} s`);
  // load goes away (another app closed): it climbs back, one step at a time, to the start tier
  const n = changes.length;
  run(g, 16.7, 400000);
  const up = changes.slice(n);
  check(g.level === 0 && up.every((l, i) => l === TIER_LEVEL.low - 1 - i), `recovers step by step (${up.join(',')})`);
}
// overload that never goes away: one try back up, then it stays on low for the session
{
  const changes = [];
  const g = new Governor({ start: 0, onChange: (l) => changes.push(l) });
  run(g, 16.7, 6000, false);
  let t = 0;
  while (t < 600000) { const ms = g.level < TIER_LEVEL.low ? 45 : 16.7; g.frame(ms, true); t += ms; }
  const tail = changes.slice(TIER_LEVEL.low);
  check(g.level === TIER_LEVEL.low && tail.length <= 2, `persistent overload: at most one try back up, then low stays (${changes.join(',')})`);
}
// no oscillation: level 2 is too heavy, level 3 is fine
{
  const changes = [];
  const g = new Governor({ start: 2, onChange: (l) => changes.push(l) });
  run(g, 16.7, 6000, false);
  let t = 0;
  while (t < 600000) { const ms = g.level <= 2 ? 26 : 16.7; g.frame(ms, true); t += ms; }
  check(g.level === 3 && changes.length <= 3, `settles one step down without see-sawing (${changes.join(',')})`);
}
// single long frames (a texture upload, a GC pause) are not a trend
{
  const g = new Governor({ start: 0 });
  run(g, 16.7, 6000, false);
  let t = 0, i = 0;
  while (t < 120000) { const ms = ++i % 60 === 0 ? 120 : 16.7; g.frame(ms, true); t += ms; }
  check(g.level === 0, 'one long frame every second never drops a step');
}
// grace after a scene change
{
  const g = new Governor({ start: 0 });
  run(g, 16.7, 6000, false);
  g.grace(3000);
  run(g, 40, 2900);
  check(g.level === 0, 'no drop during the grace after a new model');
  run(g, 40, 2000);
  check(g.level === 1, 'drops once the grace is over');
}
// start from a saved lower level: it can climb back to the tier, not past it
{
  const g = new Governor({ start: TIER_LEVEL.low, ceiling: TIER_LEVEL.medium });
  run(g, 16.7, 6000, false);
  run(g, 16.7, 600000);
  check(g.level === TIER_LEVEL.medium, `a saved low level climbs back to the start tier (level ${g.level})`);
}
// steps that change nothing on this device are skipped
{
  const g = new Governor({ start: 1, same: (a, b) => a === 1 && b === 2 });
  run(g, 16.7, 6000, false); run(g, 40, 2500);
  check(g.level === 3, `a no-op step is skipped (level ${g.level})`);
  run(g, 16.7, 60000);
  check(g.level === 1, `and skipped on the way back up (level ${g.level})`);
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
// The same maths as GradeShader's fragment shader (keep the two in step), with its uniforms.
const toLin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toDisp = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
function neutral(c, exp) { // three's NeutralToneMapping
  c = c.map((v) => v * exp);
  const x = Math.min(...c), off = x < 0.08 ? x - 6.25 * x * x : 0.04;
  c = c.map((v) => v - off);
  const peak = Math.max(...c);
  if (peak < 0.76) return c;
  const d = 0.24, np = 1 - (d * d) / (peak + d - 0.76);
  c = c.map((v) => (v * np) / peak);
  const g = 1 - 1 / (0.15 * (peak - np) + 1);
  return c.map((v) => v + (np - v) * g);
}
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const luma = (g) => 0.2126729 * g[0] + 0.7151522 * g[1] + 0.072175 * g[2];
const plainPath = (x) => neutral(x, 1.12).map((v) => toDisp(Math.min(1, Math.max(0, v)))); // OutputPass / direct draw
function gradePath(x) {
  const U = Object.fromEntries(Object.entries(GradeShader.uniforms).map(([k, v]) => [k, v.value && v.value.isVector3 ? v.value.toArray() : v.value]));
  let g = neutral(x, U.toneMappingExposure).map((v) => toDisp(Math.max(0, v)));
  g = g.map((v, i) => v + U.uLift[i] * (1 - v));
  g = g.map((v) => v + U.uContrast * v * (1 - v) * (2 * v - 1));
  let l = luma(g);
  g = g.map((v, i) => v + U.uShadowTint[i] * (1 - ss(0, 0.5, l)) + U.uHighTint[i] * ss(0.5, 1, l));
  l = luma(g);
  const s = U.uShoulder;
  g = g.map((v) => l + (v - l) * U.uSat).map((v) => (v < s ? v : s + (1 - s) * (1 - Math.exp(-(v - s) / (1 - s)))));
  return g.map((v) => Math.min(1, Math.max(0, v)));
}
const to8 = (g) => g.map((v) => Math.round(v * 255));
// the light falling on the paper: the radiance the plain path shows as exactly this colour
function radianceFor(h) {
  const t = hex(h);
  let x = t.map(toLin);
  for (let k = 0; k < 2000; k++) { const p = plainPath(x).map(toLin); x = x.map((v, i) => Math.max(1e-6, v * Math.sqrt((toLin(t[i]) + 1e-5) / (p[i] + 1e-5)))); }
  return x;
}
{
  const fs = GradeShader.fragmentShader;
  check(fs.includes('NeutralToneMapping') && !fs.includes('ACESFilmic'), 'grade pass tone-maps with the same neutral curve as the plain renderer');
  check(GradeShader.uniforms.toneMappingExposure.value === 1.12, 'at the plain renderer\'s exposure');
  check(fs.includes('texture2D( tBloom') && fs.includes('shoulder(') && 'uShoulder' in GradeShader.uniforms, 'grade pass adds the bloom and has a soft shoulder');
  const SWATCHES = ['#d9553a', '#e0773a', '#e8b443', '#7fa36d', '#2f8f83', '#3f6fb5', '#6b5aa8', '#c4587d', '#454b57', '#f2ede4', '#f6f1e7'];
  const palette = [...SWATCHES, ...PAPERS.flatMap((p) => [p.a, p.b]).filter(Boolean)];
  let worst = 0, worstAt = '', clipped = 0;
  for (const h of palette) {
    const x = radianceFor(h);
    for (const k of [0.6, 1, 1.25]) {
      const a = to8(plainPath(x.map((v) => v * k))), b = to8(gradePath(x.map((v) => v * k)));
      const d = Math.max(...a.map((v, i) => Math.abs(v - b[i])));
      if (d > worst) { worst = d; worstAt = `${h} x${k}: ${a} -> ${b}`; }
      if (b.some((v, i) => v >= 254 && a[i] < 250)) clipped++;
    }
  }
  check(worst <= 8, `paper colours stay within 8 levels of the plain look (worst ${worst}, ${worstAt})`);
  check(clipped === 0, 'the grade clips no paper colour the plain look keeps');
  const red = to8(gradePath(radianceFor('#d9553a')));
  check(Math.abs(red[0] - 217) <= 8 && red[0] < 250, `default red paper stays red (#d9553a -> ${red})`);
  // highlights roll off smoothly: brighter in, never darker out, and no hard ceiling below white
  let mono = true, prev = -1;
  for (let k = 0.05; k < 40; k *= 1.08) { const v = luma(gradePath([k, k * 0.9, k * 0.8])); if (v < prev - 1e-9) mono = false; prev = v; }
  check(mono && prev > 0.97, 'highlights roll off monotonically to white');
}

// ---------- post chain draw order (finding: bloom must never draw onto the resolved MSAA target) ----------
{
  const log = [];
  let cur = null;
  const fake = {
    capabilities: { maxSamples: 4, isWebGL2: true }, autoClear: true,
    toneMapping: THREE.NeutralToneMapping, toneMappingExposure: 1.12, outputColorSpace: THREE.SRGBColorSpace,
    getClearColor: (c) => c, getClearAlpha: () => 0, setClearColor() {}, clear() {},
    setRenderTarget(t) { cur = t; }, getRenderTarget: () => cur,
    render(obj) { log.push({ target: cur, scene: obj.isScene === true }); },
  };
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera();
  const post = new Post(fake, scene, cam, { msaa: 4 });
  post.setSize(400, 300, 2);
  check(post.rt.samples === 4 && post.rt.texture.type === THREE.HalfFloatType, 'scene goes into a 4x multisampled half-float target');
  post.render(1 / 60);
  const onScene = log.filter((e) => e.target === post.rt);
  check(onScene.length === 1 && log[0].target === post.rt && log[0].scene, 'the scene is drawn into it once, first');
  check(log.length > 5 && log[log.length - 1].target === null, `bloom passes, then one pass to the screen (${log.length} draws)`);
  check(post.grade.uniforms.uBloom.value === 1 && post.grade.uniforms.tBloom.value === post.bloom.texture, 'the grade pass adds the bloom texture');
  check(post.grade.material.toneMapped === false, 'three adds no tone mapping of its own to the grade pass');
  log.length = 0; post.bloom.enabled = false; post.render(0);
  check(log.length === 2 && log[0].target === post.rt && log[1].target === null && post.grade.uniforms.uBloom.value === 0, 'without bloom: scene, then the screen');
  log.length = 0; post.setMode(true); post.render(0);
  check(log.length === 2 && log[0].target === post.rt && log[1].target === null, 'plain mode: scene, then the screen (neutral + sRGB)');
  check(post.grade === null && post.bloom === null, 'plain mode frees the bloom and grade passes');
  log.length = 0; post.setMode(false); post.setSize(400, 300, 2); post.render(0);
  check(log[0].target === post.rt && log.filter((e) => e.target === post.rt).length === 1 && log[log.length - 1].target === null && log.length > 5, 'back to graded: bloom and grade again, the scene target still drawn once');
  post.setSize(2560, 1440, 2);
  check(post.rt.samples === 2, 'very large buffers drop to 2x multisampling');
  post.dispose();
}

// ---------- half-float probe ----------
{
  const fakeGL = (complete, msaaOK = complete, ext = true) => {
    let attach = 'tex';
    return {
      texStorage2D() {}, isContextLost: () => false, getExtension: () => (ext ? {} : null),
      createFramebuffer: () => ({}), createTexture: () => ({}), createRenderbuffer: () => ({}),
      bindTexture() {}, bindFramebuffer() {}, bindRenderbuffer() {}, deleteFramebuffer() {}, deleteTexture() {}, deleteRenderbuffer() {},
      framebufferTexture2D() { attach = 'tex'; }, framebufferRenderbuffer() { attach = 'rb'; }, renderbufferStorageMultisample() {},
      checkFramebufferStatus: () => ((attach === 'tex' ? complete : msaaOK) ? 1 : 0), getParameter: () => 4, getError: () => 0,
      FRAMEBUFFER_COMPLETE: 1, NO_ERROR: 0,
    };
  };
  const a = probeHDR(fakeGL(true)), b = probeHDR(fakeGL(false)), c = probeHDR(fakeGL(true, false)), d = probeHDR(fakeGL(true, true, false));
  check(a.hdr && a.msaa && !b.hdr && c.hdr && !c.msaa && !d.hdr && !probeHDR(null).hdr && !probeHDR({}).hdr, 'half-float render targets are checked before use (and multisampling separately)');
}

if (bad) console.log(`${bad} failed`);
process.exit(bad ? 1 : 0);
