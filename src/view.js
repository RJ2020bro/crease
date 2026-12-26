// Three.js view of the sheet: paper material, soft light, guides, camera.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { bendPoint } from './bend.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { paperTextures, drawCreases, woodTexture, matTexture, paperDetailMaps, woodDetailMaps, matNormalMap } from './look.js';
import { LEVELS, TIER_LEVEL, Governor, detectTier, readSignals, forcedTier, savedLevel, saveValue, SAVED_KEY } from './quality.js';
import { Post, canPost, probeHDRBeforeRenderer } from './post.js';
import { PlanarMirror } from './mirror.js';
import { makeOffcuts, Motes } from './props.js';

const UP = new THREE.Vector3(0, 0, 1);
const LIFT = 0.0012;
const THICK = 0.001; // paper thickness, a little under the gap between layers
// the post chain's buffers stay under this many pixels (very large desktop screens get a lower pixel ratio)
const MAX_POST_PIXELS = 6.0e6;
function polyArea(p) { let a = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; a += p[i][0] * q[1] - q[0] * p[i][1]; } return a / 2; }

export class View {
  constructor(canvas, opts = {}) {
    this.canvas = canvas;
    this.phone = matchMedia('(pointer: coarse)').matches || Math.min(screen.width, screen.height) < 700;
    // quality: start tier from the device (or ?quality=), or a lower level the governor chose in the last day
    const sig = (this.signals = readSignals(window));
    const forced = forcedTier(location.search);
    const detected = TIER_LEVEL[forced || detectTier(sig)];
    let start = detected;
    if (!forced) { try { start = savedLevel(localStorage.getItem(SAVED_KEY), Date.now(), detected); } catch {} }
    // The post chain draws into its own multisampled target, so a canvas with its own antialiasing
    // would only waste memory and bandwidth there. The canvas keeps antialiasing when the game starts
    // on the plain renderer (as before) or when half-float targets may not work; if the level later
    // drops to the plain renderer on a canvas without it, the plain path goes through the multisampled
    // target too (Post's plain mode), so edges stay smooth.
    const hdrLikely = LEVELS[start].post ? probeHDRBeforeRenderer(document) : null;
    this.canvasAA = !(hdrLikely === true);
    const r = new THREE.WebGLRenderer({ canvas, antialias: this.canvasAA, alpha: true, powerPreference: 'high-performance', preserveDrawingBuffer: !!opts.preserve });
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    // the original neutral look; the plain renderer (low tier, thumbnails) uses it directly and the post
    // chain's grade pass starts from the same curve and exposure
    r.toneMapping = THREE.NeutralToneMapping;
    r.toneMappingExposure = 1.12;
    r.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer = r;

    const scene = (this.scene = new THREE.Scene());
    const cam = (this.camera = new THREE.PerspectiveCamera(32, 1, 0.02, 60));
    cam.up.copy(UP);
    cam.position.set(0, -1.6, 2.6);

    this.hemi = new THREE.HemisphereLight(0xfffbf4, 0xe6d8c4, 1.9);
    scene.add(this.hemi);
    const key = (this.key = new THREE.DirectionalLight(0xfff3e2, 2.1));
    key.position.set(-1.4, -1.0, 3.2);
    key.castShadow = true;
    const sm = this.phone ? 1024 : 2048;
    key.shadow.mapSize.set(sm, sm);
    const sc = key.shadow.camera;
    sc.left = sc.bottom = -1.3; sc.right = sc.top = 1.3; sc.near = 0.5; sc.far = 8;
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.004;
    key.shadow.radius = 3;
    scene.add(key, key.target);
    const rim = new THREE.DirectionalLight(0xdfe8ff, 0.45);
    rim.position.set(2, 2.5, 1.5);
    scene.add(rim);

    const ground = (this.ground = new THREE.Mesh(new THREE.PlaneGeometry(12, 12), new THREE.ShadowMaterial({ color: 0x5a3c22, opacity: 0.2 })));
    ground.receiveShadow = true;
    ground.visible = false; // only for thumbnails; the desk below takes the shadows
    scene.add(ground);
    // the craft desk: wooden table and a green cutting mat
    this.desk = new THREE.Group();
    const wt = woodTexture(this.phone ? 512 : 1024); wt.repeat.set(9, 9);
    const wood = new THREE.Mesh(new THREE.PlaneGeometry(36, 36), new THREE.MeshStandardMaterial({ map: wt, roughness: 0.62, metalness: 0 }));
    wood.position.z = -0.006; wood.receiveShadow = true;
    const mat = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.9), new THREE.MeshStandardMaterial({ map: matTexture(this.phone ? 512 : 1024, 22), roughness: 0.8 }));
    mat.position.z = -0.003; mat.receiveShadow = true;
    this.desk.add(wood, mat, makeOffcuts());
    this.wood = wood;
    this.cutMat = mat;
    scene.add(this.desk);
    // the cutting mat's vinyl has a faint sheen: on medium and high it adds a soft, low-resolution
    // reflection of the paper (PlanarMirror), stronger at grazing angles
    this.mirror = new PlanarMirror();
    this.mirrorUniforms = { tMirror: { value: null }, mirrorMatrix: { value: this.mirror.matrix }, uMirror: { value: 0.35 } };
    mat.material.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.mirrorUniforms);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\n#ifdef USE_MIRROR\nuniform mat4 mirrorMatrix;\nvarying vec4 vMirrorCoord;\n#endif')
        .replace('#include <project_vertex>', '#include <project_vertex>\n#ifdef USE_MIRROR\nvMirrorCoord = mirrorMatrix * modelMatrix * vec4( transformed, 1.0 );\n#endif');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\n#ifdef USE_MIRROR\nuniform sampler2D tMirror;\nuniform float uMirror;\nvarying vec4 vMirrorCoord;\n#endif')
        .replace('#include <opaque_fragment>', `#ifdef USE_MIRROR
  {
    vec4 mc = vMirrorCoord;
    mc.xy += ( normal.xy - nonPerturbedNormal.xy ) * 0.25 * mc.w; // the vinyl grain ripples it a little
    vec3 refl = texture2DProj( tMirror, mc ).rgb;
    float ndv = saturate( dot( normal, normalize( vViewPosition ) ) );
    outgoingLight += refl * uMirror * ( 0.35 + 0.65 * pow( 1.0 - ndv, 4.0 ) );
  }
#endif
#include <opaque_fragment>`);
    };
    // dust in the lamp light (instanced; medium and high only)
    this.motes = new Motes(LEVELS[0].motes);
    scene.add(this.motes.mesh);

    this.root = new THREE.Group();
    scene.add(this.root);

    // paper
    this.geo = new THREE.BufferGeometry();
    this.cap = 0;
    this.mat = new THREE.MeshStandardMaterial({ roughness: 0.86, metalness: 0, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
    this.uniforms = { backMap: { value: null }, uHi: { value: 0 }, uGlow: { value: 0 } };
    this.mat.normalScale.set(0.3, 0.3);
    this.mat.onBeforeCompile = (sh) => {
      sh.uniforms.backMap = this.uniforms.backMap;
      sh.uniforms.uHi = this.uniforms.uHi;
      sh.uniforms.uGlow = this.uniforms.uGlow;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aHi;\nvarying float vHi;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHi = aHi;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D backMap;\nuniform float uHi;\nuniform float uGlow;\nvarying float vHi;')
        // a finished model glows warmly for a moment, in its own colours (bloom picks it up)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += ( diffuseColor.rgb * 0.85 + vec3( 0.3, 0.24, 0.16 ) ) * uGlow;')
        .replace('#include <map_fragment>', `
#ifdef USE_MAP
  vec4 sampledDiffuseColor = gl_FrontFacing ? texture2D( map, vMapUv ) : texture2D( backMap, vMapUv );
  diffuseColor *= sampledDiffuseColor;
#endif
  diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 1.0, 0.93, 0.72 ), vHi * uHi * 0.45 );`);
    };
    this.mesh = new THREE.Mesh(this.geo, this.mat);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.root.add(this.mesh);

    this.lineGeo = new THREE.BufferGeometry();
    this.lines = new THREE.LineSegments(this.lineGeo, new THREE.LineBasicMaterial({ color: 0x3a2c22, transparent: true, opacity: 0.2 }));
    this.lines.frustumCulled = false;
    this.root.add(this.lines);

    this.guides = new THREE.Group();
    this.scene.add(this.guides);
    this.makeGuides();

    this.decals = new THREE.Group();
    this.root.add(this.decals);

    this.controls = new OrbitControls(cam, canvas);
    const c = this.controls;
    c.enableDamping = true;
    c.dampingFactor = 0.09;
    c.enablePan = false;
    c.rotateSpeed = 0.7;
    c.minPolarAngle = 0;
    c.maxPolarAngle = Math.PI * 0.47;
    c.minDistance = 0.6;
    c.maxDistance = 30;
    c.addEventListener('change', () => this.dirty());

    this.inset = { bottom: 0, left: 0, top: 0 };
    this.fit = { target: new THREE.Vector3(), dist: 2.8, t: 1, from: null };
    this.raycaster = new THREE.Raycaster();
    this.faces = [];
    this.time = 0;
    this.needs = true;
    this.onFrame = null;
    this.paused = false;
    this.glowT = 1;

    // quality: a governor that steps down when the GPU can't keep up (and back up when it can)
    this.motes.still = sig.reducedMotion;
    // half-float render targets (post chain, reflection, PMREM) only where they really work
    this.hdr = (() => { try { return canPost(r); } catch { return { hdr: false, msaa: false }; } })();
    this.postOK = this.hdr.hdr;
    const floor = this.postOK ? 0 : TIER_LEVEL.low;
    this.detected = Math.max(detected, floor);
    this.governor = new Governor({
      start: Math.max(start, floor), ceiling: this.detected, forced: !!forced,
      same: (a, b) => this.sameLevel(a, b),
      onChange: (lv) => {
        this.applyLevel(lv);
        // remember a lower level for a day; back at the start tier, forget it
        try { if (lv > this.detected) localStorage.setItem(SAVED_KEY, saveValue(lv, Date.now())); else localStorage.removeItem(SAVED_KEY); } catch {}
      },
    });
    this.applyLevel(this.governor.level); // also sizes everything (resize)
    window.addEventListener('resize', () => this.resize());
    let drewLast = false, lastT = 0;
    const loop = (t) => {
      requestAnimationFrame(loop);
      if (this.paused) { drewLast = false; lastT = 0; return; }
      const dt = Math.min(0.05, (t - (this.last || t)) / 1000);
      this.last = t;
      this.time += dt;
      let busy = false;
      if (this.onFrame) busy = this.onFrame(dt) || busy;
      busy = this.stepFit(dt) || busy;
      busy = this.stepSweep(dt) || busy;
      busy = this.stepGlow(dt) || busy;
      if (this.controls.enabled) this.controls.update(); // fires change when moving
      if (this.uniforms.uHi.value > 0) { busy = true; }
      if (busy) this.needs = true;
      const drew = this.needs;
      if (drew) { this.needs = false; this.render(dt); }
      // every frame tells the governor the display's pace; only back-to-back drawn frames say how heavy
      // a frame is, and frames with nothing drawn around them tick at the display's own rate
      if (lastT) this.governor.frame(t - lastT, drew && drewLast, !drew && !drewLast);
      lastT = t; drewLast = drew;
    };
    requestAnimationFrame(loop);
  }

  dirty() { this.needs = true; }

  // ---------- quality ----------
  applyLevel(level) {
    const L = (this.L = LEVELS[level]);
    this.level = level;
    const r = this.renderer;
    // graded post chain on medium and high; on low, the plain path, through the multisampled target only
    // when the canvas has no antialiasing of its own
    const graded = L.post && this.postOK;
    const plainPost = !L.post && !this.canvasAA && this.postOK;
    if ((graded || plainPost) && !this.post) {
      try { this.post = new Post(r, this.scene, this.camera, { msaa: this.hdr.msaa ? 4 : 0, plain: plainPost }); } catch (e) { console.warn('post-processing off', e); this.postOK = false; this.post = null; }
    }
    if (this.post && !(graded || plainPost)) { this.post.dispose(); this.post = null; }
    if (this.post) { this.post.setMode(!graded); if (graded) this.post.bloom.enabled = L.bloom; }
    this.graded = !!(this.post && graded);
    // PMREM room light for the PBR materials (half-float targets), with the hemisphere light turned down to match
    if (L.env && this.postOK && !this.envTex) {
      try {
        const pm = new THREE.PMREMGenerator(r), room = new RoomEnvironment();
        this.envTex = pm.fromScene(room, 0.04).texture;
        room.dispose(); pm.dispose();
      } catch (e) { console.warn('room light off', e); this.envTex = null; }
    }
    const env = !!(L.env && this.envTex);
    this.scene.environment = env ? this.envTex : null;
    this.scene.environmentIntensity = 0.22;
    this.scene.environmentRotation.set(Math.PI / 2, 0, 0); // the room is y-up, the desk is z-up
    this.hemi.intensity = env ? 1.2 : 1.9;
    // shadow map size (the old map is dropped so the light makes a new one)
    const sh = this.key.shadow;
    if (sh.mapSize.x !== L.shadow) { sh.mapSize.set(L.shadow, L.shadow); if (sh.map) { sh.map.dispose(); sh.map = null; } }
    // procedural normal and roughness maps
    if (L.detail && !this.detail) {
      const n = this.phone ? 512 : 1024;
      const wd = woodDetailMaps(n);
      wd.normal.repeat.set(9, 9); wd.rough.repeat.set(9, 9);
      const mn = matNormalMap(128); mn.repeat.set(28, 24);
      this.detail = { paper: paperDetailMaps(256), wood: wd, mat: mn };
    }
    const d = L.detail ? this.detail : null;
    const setMaps = (m, normal, rough, roughness, plain) => {
      m.normalMap = normal; m.roughnessMap = rough; m.roughness = d ? roughness : plain; m.needsUpdate = true;
    };
    setMaps(this.mat, d && d.paper.normal, d && d.paper.rough, 1, 0.86);
    setMaps(this.wood.material, d && d.wood.normal, d && d.wood.rough, 1, 0.62);
    this.wood.material.normalScale.set(0.35, 0.35);
    setMaps(this.cutMat.material, d && d.mat, null, 0.74, 0.8);
    this.cutMat.material.normalScale.set(0.5, 0.5);
    this.motes.setCount(L.motes);
    // the crease light is bright enough to bloom when bloom is on
    this.sweepMat.color.setScalar(this.graded && L.bloom ? 1.7 : 1);
    this.resize();
  }

  // pixel ratio for a level at a canvas size: the level's cap, and on the post chain a pixel budget
  pixelRatio(L, w = this.w || 1, h = this.h || 1) {
    let pr = Math.min(window.devicePixelRatio || 1, L.pr);
    if (L.post && this.postOK) pr = Math.min(pr, Math.max(1, Math.sqrt(MAX_POST_PIXELS / Math.max(1, w * h))));
    return pr;
  }

  // do two levels draw the same on this device? (the governor skips steps that would change nothing,
  // e.g. a pixel-ratio cut on a screen that is already at 1)
  sameLevel(a, b) {
    const key = (i) => {
      const L = LEVELS[i], post = !!(L.post && this.postOK);
      return [this.pixelRatio(L).toFixed(3), post, post && L.bloom, post ? L.mirror : 0, !!(L.env && post), L.detail, L.motes, L.shadow].join();
    };
    return key(a) === key(b);
  }

  // the reflection is on when the post chain is on and the level asks for one
  syncMirror() {
    const pr = this.renderer.getPixelRatio();
    const scale = this.graded && this.L && this.L.mirror ? this.L.mirror : 0;
    this.mirror.setSize(this.w * pr, this.h * pr, scale);
    this.mirrorUniforms.tMirror.value = this.mirror.texture;
    const m = this.cutMat.material, on = !!this.mirror.texture;
    if (on !== ('USE_MIRROR' in m.defines)) {
      if (on) m.defines.USE_MIRROR = ''; else delete m.defines.USE_MIRROR;
      m.needsUpdate = true;
    }
  }

  render(dt = 0) {
    const r = this.renderer;
    if (this.motes.mesh.visible) this.motes.update(dt);
    if (!this.post) { r.render(this.scene, this.camera); return; }
    if (!this.graded) { this.post.render(dt); return; }
    // the reflection pass draws the shadow map too, so the main pass can reuse it
    const reflected = !!this.mirror.texture && this.mirror.render(r, this.scene, this.camera, this.cutMat, [this.desk, this.motes.mesh]);
    if (reflected) r.shadowMap.autoUpdate = false;
    try { this.post.render(dt); } finally { r.shadowMap.autoUpdate = true; }
  }

  // ---------- finish glow ----------
  glow() { this.glowT = 0; this.dirty(); }

  stepGlow(dt) {
    if (this.glowT >= 1) return false;
    this.glowT = Math.min(1, this.glowT + dt / 1.6);
    const t = this.glowT, peak = this.graded && this.L.bloom ? 0.9 : 0.35;
    this.uniforms.uGlow.value = peak * (t < 0.12 ? t / 0.12 : Math.pow(1 - (t - 0.12) / 0.88, 2));
    if (t >= 1) this.uniforms.uGlow.value = 0;
    return true;
  }

  setPaper(model) {
    const t = paperTextures(model);
    if (this.mat.map) { this.mat.map.dispose(); this.uniforms.backMap.value.dispose(); }
    this.mat.map = t.front;
    this.uniforms.backMap.value = t.back;
    this.mat.needsUpdate = true;
    // a new model: new textures to upload and maybe programs to compile, so give the governor time
    this.governor?.grace();
    this.dirty();
  }

  // creases: every face edge that is not on the sheet's outer border
  setCreases(faces) {
    if (!this.mat.map || !this.mat.map.userData) return;
    const w = this.sheetW || 1, h = this.sheetH || 1;
    const seen = new Set();
    const segs = [];
    const onBorder = (p) => Math.abs(Math.abs(p[0]) - w / 2) < 1e-6 || Math.abs(Math.abs(p[1]) - h / 2) < 1e-6;
    const kq = (p) => `${p[0].toFixed(4)},${p[1].toFixed(4)}`;
    for (const f of faces) {
      for (let k = 0; k < f.poly.length; k++) {
        const a = f.poly[k], b = f.poly[(k + 1) % f.poly.length];
        if (onBorder(a) && onBorder(b) && (Math.abs(a[0] - b[0]) < 1e-6 || Math.abs(a[1] - b[1]) < 1e-6)) continue;
        const key = [kq(a), kq(b)].sort().join('|');
        if (seen.has(key)) continue;
        seen.add(key); segs.push([a, b]);
      }
    }
    drawCreases(this.mat.map, segs, w, h);
    drawCreases(this.uniforms.backMap.value, segs, w, h);
    this.dirty();
  }

  resize() {
    const w = this.canvas.clientWidth || window.innerWidth, h = this.canvas.clientHeight || window.innerHeight;
    this.w = w; this.h = h;
    if (this.L) this.renderer.setPixelRatio(this.pixelRatio(this.L, w, h));
    this.renderer.setSize(w, h, false);
    if (this.post) this.post.setSize(w, h, this.renderer.getPixelRatio());
    this.syncMirror();
    this.applyInset();
    this.dirty();
  }

  setInset(inset, smooth) { Object.assign(this.inset, inset); this.applyInset(); this.refit(!smooth); }

  applyInset() {
    const { w, h } = this;
    const L = this.inset.left || 0, B = this.inset.bottom || 0, T = this.inset.top || 0;
    const fw = w + L, fh = h + B + T;
    this.camera.aspect = fw / fh;
    // extra frame on the left/top/bottom moves the optical centre into the visible area
    this.camera.setViewOffset(fw, fh, 0, B, w, h);
    this.camera.updateProjectionMatrix();
    this.dirty();
  }

  // ---------- geometry ----------
  // faces: [{id, poly}], mats: Map id -> Matrix4, opts: {pose: Matrix4, hi: Set}
  draw(faces, mats, opts = {}) {
    const P = opts.pose || null;
    const hi = opts.hi;
    let tris = 0, segs = 0;
    const B = opts.bend;
    // subdivision of bending faces: finer when few faces bend, coarser for thick stacks (keeps phones fast)
    let fanTris = 0;
    if (B) for (const f of faces) if (B.sign.has(f.id)) fanTris += f.poly.length - 2;
    const budget = this.phone ? 1000 : 3000, maxN = this.phone ? 8 : 12;
    const BN = B ? Math.max(2, Math.min(maxN, Math.floor(Math.sqrt(budget / Math.max(1, fanTris))))) : 1;
    for (const f of faces) {
      if (B && B.sign.has(f.id)) { tris += (f.poly.length - 2) * BN * BN + 2 * f.poly.length * BN; segs += f.poly.length * BN; }
      else { tris += f.poly.length - 2 + 2 * f.poly.length; segs += f.poly.length; }
    }
    if (tris * 3 > this.cap) {
      this.cap = Math.ceil(tris * 3 * 1.5) + 64;
      this.pos = new Float32Array(this.cap * 3);
      this.nor = new Float32Array(this.cap * 3);
      this.uv = new Float32Array(this.cap * 2);
      this.hiA = new Float32Array(this.cap);
      this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
      this.geo.setAttribute('normal', new THREE.BufferAttribute(this.nor, 3).setUsage(THREE.DynamicDrawUsage));
      this.geo.setAttribute('uv', new THREE.BufferAttribute(this.uv, 2).setUsage(THREE.DynamicDrawUsage));
      this.geo.setAttribute('aHi', new THREE.BufferAttribute(this.hiA, 1).setUsage(THREE.DynamicDrawUsage));
      this.lcap = this.cap * 2;
      this.lpos = new Float32Array(this.lcap * 3);
      this.lineGeo.setAttribute('position', new THREE.BufferAttribute(this.lpos, 3).setUsage(THREE.DynamicDrawUsage));
    }
    const w = this.sheetW, h = this.sheetH;
    const m = new THREE.Matrix4(), v = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3();
    const pts = [];
    let minZ = Infinity;
    // first pass: transform
    const all = [];
    for (const f of faces) {
      m.copy(mats.get(f.id));
      if (P) m.premultiply(P);
      nm.setFromMatrix4(m);
      n.set(0, 0, 1).applyMatrix3(nm).normalize();
      const wp = f.poly.map((p) => { v.set(p[0], p[1], 0).applyMatrix4(m); if (v.z < minZ) minZ = v.z; return [v.x, v.y, v.z]; });
      const bend = B && B.sign.has(f.id) ? { e: mats.get(f.id).elements, sg: B.sign.get(f.id) } : null;
      all.push({ f, wp, n: n.clone(), bend });
    }
    const lift = LIFT - (isFinite(minZ) ? minZ : 0);
    this.lift = lift;
    let i3 = 0, i2 = 0, i1 = 0, l3 = 0;
    // a flap in mid-move bends like paper (bend.js); the pose turns the result for display
    const bo = new Float64Array(6);
    const PN = P ? new THREE.Matrix3().setFromMatrix4(P) : null, pe = P ? P.elements : null, pne = PN ? PN.elements : null;
    const bendXY = (bd, x, y, dst, di) => {
      bendPoint(B, bd.e, bd.sg, x, y, bo);
      let X = bo[0], Y = bo[1], Z = bo[2], NX = bo[3], NY = bo[4], NZ = bo[5];
      if (P) {
        const x2 = pe[0] * X + pe[4] * Y + pe[8] * Z + pe[12], y2 = pe[1] * X + pe[5] * Y + pe[9] * Z + pe[13], z2 = pe[2] * X + pe[6] * Y + pe[10] * Z + pe[14];
        X = x2; Y = y2; Z = z2;
        const a2 = pne[0] * NX + pne[3] * NY + pne[6] * NZ, b2 = pne[1] * NX + pne[4] * NY + pne[7] * NZ, c2 = pne[2] * NX + pne[5] * NY + pne[8] * NZ;
        NX = a2; NY = b2; NZ = c2;
      }
      dst[di] = X; dst[di + 1] = Y; dst[di + 2] = Z; dst[di + 3] = NX; dst[di + 4] = NY; dst[di + 5] = NZ;
    };
    let grid = new Float64Array(6 * 64);
    for (const { f, wp, n: nn, bend } of all) {
      const isHi = hi && hi.has(f.id) ? 1 : 0;
      if (bend) {
        const pp = f.poly;
        const nv = ((BN + 1) * (BN + 2)) / 2;
        if (grid.length < nv * 6) grid = new Float64Array(nv * 6);
        const gi = (i, j) => (i * (2 * BN + 3 - i)) / 2 + j; // index of grid point (i, j), i + j <= BN
        const emit = (k, A, Bq, C, i, j) => {
          const o = gi(i, j) * 6;
          // keep the same facing as the flat face (front/back texture choice depends on winding)
          const fl = grid[o + 3] * nn.x + grid[o + 4] * nn.y + grid[o + 5] * nn.z < 0 ? -1 : 1;
          this.pos[i3] = grid[o]; this.pos[i3 + 1] = grid[o + 1]; this.pos[i3 + 2] = grid[o + 2] + lift;
          this.nor[i3] = grid[o + 3] * fl; this.nor[i3 + 1] = grid[o + 4] * fl; this.nor[i3 + 2] = grid[o + 5] * fl;
          const u = i / BN, vv = j / BN;
          const sx = A[0] + (Bq[0] - A[0]) * u + (C[0] - A[0]) * vv, sy = A[1] + (Bq[1] - A[1]) * u + (C[1] - A[1]) * vv;
          this.uv[i2] = (sx + w / 2) / w; this.uv[i2 + 1] = (sy + h / 2) / h;
          this.hiA[i1] = isHi;
          i3 += 3; i2 += 2; i1 += 1;
          void k;
        };
        for (let k = 1; k < pp.length - 1; k++) {
          const A = pp[0], Bq = pp[k], C = pp[k + 1];
          // split the fan triangle into BN x BN small ones, bending each grid point once
          for (let i = 0; i <= BN; i++) for (let j = 0; j <= BN - i; j++) {
            const u = i / BN, vv = j / BN;
            bendXY(bend, A[0] + (Bq[0] - A[0]) * u + (C[0] - A[0]) * vv, A[1] + (Bq[1] - A[1]) * u + (C[1] - A[1]) * vv, grid, gi(i, j) * 6);
          }
          for (let i = 0; i < BN; i++) for (let j = 0; j < BN - i; j++) {
            emit(0, A, Bq, C, i, j); emit(1, A, Bq, C, i + 1, j); emit(2, A, Bq, C, i, j + 1);
            if (i + j < BN - 1) { emit(0, A, Bq, C, i + 1, j); emit(1, A, Bq, C, i + 1, j + 1); emit(2, A, Bq, C, i, j + 1); }
          }
        }
        // outline along the bent edges
        const ea = new Float64Array(6), eb = new Float64Array(6);
        for (let k = 0; k < pp.length; k++) {
          const a = pp[k], b = pp[(k + 1) % pp.length];
          bendXY(bend, a[0], a[1], ea, 0);
          for (let j = 1; j <= BN; j++) {
            const t = j / BN;
            bendXY(bend, a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, eb, 0);
            const o = 0.0003, fl = ea[3] * nn.x + ea[4] * nn.y + ea[5] * nn.z < 0 ? -o : o;
            this.lpos[l3++] = ea[0] + ea[3] * fl; this.lpos[l3++] = ea[1] + ea[4] * fl; this.lpos[l3++] = ea[2] + lift + ea[5] * fl;
            this.lpos[l3++] = eb[0] + eb[3] * fl; this.lpos[l3++] = eb[1] + eb[4] * fl; this.lpos[l3++] = eb[2] + lift + eb[5] * fl;
            ea.set(eb);
          }
        }
        continue;
      }
      const put = (k) => {
        const q = wp[k], p = f.poly[k];
        this.pos[i3] = q[0]; this.pos[i3 + 1] = q[1]; this.pos[i3 + 2] = q[2] + lift;
        this.nor[i3] = nn.x; this.nor[i3 + 1] = nn.y; this.nor[i3 + 2] = nn.z;
        this.uv[i2] = (p[0] + w / 2) / w; this.uv[i2 + 1] = (p[1] + h / 2) / h;
        this.hiA[i1] = isHi;
        i3 += 3; i2 += 2; i1 += 1;
      };
      for (let k = 1; k < wp.length - 1; k++) { put(0); put(k); put(k + 1); }
      // paper thickness: a thin wall along every edge, so stacks read as layers of real paper
      const sgn = Math.sign(polyArea(f.poly)) || 1;
      for (let k = 0; k < wp.length; k++) {
        const a = wp[k], b = wp[(k + 1) % wp.length];
        const ex = b[0] - a[0], ey = b[1] - a[1], ez = b[2] - a[2];
        // outward = edge x normal (for counter-clockwise polygons)
        let ox = (ey * nn.z - ez * nn.y) * sgn, oy = (ez * nn.x - ex * nn.z) * sgn, oz = (ex * nn.y - ey * nn.x) * sgn;
        const ol = Math.hypot(ox, oy, oz) || 1; ox /= ol; oy /= ol; oz /= ol;
        const pa = f.poly[k], pb = f.poly[(k + 1) % wp.length];
        const T = THICK;
        const q = [[a, pa, 0], [b, pb, 0], [b, pb, 1], [a, pa, 0], [b, pb, 1], [a, pa, 1]];
        for (const [pt, pp, d] of q) {
          this.pos[i3] = pt[0] - nn.x * T * d; this.pos[i3 + 1] = pt[1] - nn.y * T * d; this.pos[i3 + 2] = pt[2] + lift - nn.z * T * d;
          this.nor[i3] = ox; this.nor[i3 + 1] = oy; this.nor[i3 + 2] = oz;
          this.uv[i2] = (pp[0] + w / 2) / w; this.uv[i2 + 1] = (pp[1] + h / 2) / h;
          this.hiA[i1] = isHi;
          i3 += 3; i2 += 2; i1 += 1;
        }
      }
      for (let k = 0; k < wp.length; k++) {
        const a = wp[k], b = wp[(k + 1) % wp.length];
        const o = 0.0003;
        this.lpos[l3++] = a[0] + nn.x * o; this.lpos[l3++] = a[1] + nn.y * o; this.lpos[l3++] = a[2] + lift + nn.z * o;
        this.lpos[l3++] = b[0] + nn.x * o; this.lpos[l3++] = b[1] + nn.y * o; this.lpos[l3++] = b[2] + lift + nn.z * o;
      }
    }
    for (const k of ['position', 'normal', 'uv', 'aHi']) this.geo.attributes[k].needsUpdate = true;
    this.geo.setDrawRange(0, i1);
    this.geo.computeBoundingSphere();
    this.lineGeo.attributes.position.needsUpdate = true;
    this.lineGeo.setDrawRange(0, l3 / 3);
    this.lastDrawn = all;
    this.dirty();
    return all;
  }

  setSheetSize(w, h) {
    this.sheetW = w; this.sheetH = h;
    // wide multi-sheet layouts get a bigger cutting mat (scaled evenly, so the grid stays square)
    if (this.cutMat) this.cutMat.scale.setScalar(Math.max(1, (w + 0.6) / 2.2, (h + 0.5) / 1.9));
  }

  // bounds of what was last drawn (world, includes lift)
  drawnBounds() {
    const b = new THREE.Box3();
    if (!this.lastDrawn) return b;
    for (const d of this.lastDrawn) for (const q of d.wp) b.expandByPoint(new THREE.Vector3(q[0], q[1], q[2] + this.lift));
    return b;
  }

  // ---------- camera framing ----------
  frameTo(box, { instant = false, tilt = 0.72, azimuth = null } = {}) {
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const r = Math.max(0.18, 0.5 * Math.hypot(size.x, size.y, size.z));
    const { w, h } = this;
    const L = this.inset.left || 0, B = this.inset.bottom || 0, T = this.inset.top || 0;
    const fh = h + B + T, fw = w + L;
    const vfov = (this.camera.fov * Math.PI) / 180;
    const visH = Math.max(120, h - B - T), visW = Math.max(120, w - L);
    const tanV = Math.tan(vfov / 2) * (visH / fh);
    const tanH = Math.tan(vfov / 2) * (fw / fh) * (visW / fw);
    this.fit.from = { target: this.controls.target.clone(), pos: this.camera.position.clone() };
    const dir = this.camera.position.clone().sub(this.controls.target).normalize();
    if (azimuth !== null || !isFinite(dir.x) || this.fit.reset) {
      const az = azimuth ?? -Math.PI / 2;
      dir.set(Math.cos(az) * Math.sin(tilt), Math.sin(az) * Math.sin(tilt), Math.cos(tilt));
      this.fit.reset = false;
    }
    // fit the box's corners (not its bounding sphere) inside the visible window
    const right = new THREE.Vector3().crossVectors(this.camera.up, dir);
    if (right.lengthSq() < 1e-6) right.set(1, 0, 0);
    right.normalize();
    const vup = new THREE.Vector3().crossVectors(dir, right).normalize();
    const pad = 1.12;
    let dist = 0;
    const c = new THREE.Vector3();
    for (let k = 0; k < 8; k++) {
      c.set(k & 1 ? box.max.x : box.min.x, k & 2 ? box.max.y : box.min.y, k & 4 ? box.max.z : box.min.z).sub(center);
      const x = Math.abs(c.dot(right)) * pad, y = Math.abs(c.dot(vup)) * pad, z = c.dot(dir);
      dist = Math.max(dist, z + x / tanH, z + y / tanV);
    }
    dist = Math.max(dist, r * 1.05 + 0.05);
    this.fit.to = { target: center, pos: center.clone().add(dir.multiplyScalar(dist)) };
    this.fit.t = instant ? 1 : 0;
    if (instant) { this.controls.target.copy(center); this.camera.position.copy(this.fit.to.pos); this.controls.update(); }
    this.lastBox = box.clone();
    this.dirty();
  }

  refit(instant = true) { if (this.lastBox) this.frameTo(this.lastBox, { instant }); }

  resetView() { this.fit.reset = true; }

  stepFit(dt) {
    if (this.fit.t >= 1 || !this.fit.to) return false;
    this.fit.t = Math.min(1, this.fit.t + dt / 0.7);
    const e = 1 - Math.pow(1 - this.fit.t, 3);
    this.controls.target.lerpVectors(this.fit.from.target, this.fit.to.target, e);
    this.camera.position.lerpVectors(this.fit.from.pos, this.fit.to.pos, e);
    return true;
  }

  // ---------- picking ----------
  ndc(x, y) {
    const r = this.canvas.getBoundingClientRect();
    return new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
  }

  hitPaper(x, y) {
    this.raycaster.setFromCamera(this.ndc(x, y), this.camera);
    const hits = this.raycaster.intersectObject(this.mesh, false);
    return hits[0] || null;
  }

  // point on the table plane (z = height)
  tablePoint(x, y, z = 0) {
    this.raycaster.setFromCamera(this.ndc(x, y), this.camera);
    const plane = new THREE.Plane(UP, -z);
    const p = new THREE.Vector3();
    return this.raycaster.ray.intersectPlane(plane, p) ? p : null;
  }

  toScreen(v) {
    const p = v.clone().project(this.camera);
    const r = this.canvas.getBoundingClientRect();
    return { x: r.left + ((p.x + 1) / 2) * r.width, y: r.top + ((1 - p.y) / 2) * r.height };
  }

  // ---------- guides ----------
  makeGuides() {
    const c = document.createElement('canvas');
    c.width = 64; c.height = 8;
    const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, 36, 8);
    this.dashTex = new THREE.CanvasTexture(c);
    this.dashTex.wrapS = THREE.RepeatWrapping;
    const c2 = document.createElement('canvas');
    c2.width = 128; c2.height = 8;
    const g2 = c2.getContext('2d');
    g2.fillStyle = '#fff'; g2.fillRect(0, 0, 60, 8); g2.fillRect(80, 0, 14, 8);
    this.dashDotTex = new THREE.CanvasTexture(c2);
    this.dashDotTex.wrapS = THREE.RepeatWrapping;
    this.lineMat = new THREE.MeshBasicMaterial({ color: 0xd2492a, map: this.dashTex, transparent: true, depthWrite: false, alphaTest: 0.5, side: THREE.DoubleSide });
    this.lineMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.lineMat);
    this.lineMesh.renderOrder = 3;
    this.arrowMat = new THREE.MeshBasicMaterial({ color: 0x2b2522, transparent: true, opacity: 0.85, depthWrite: false });
    this.arrow = new THREE.Group();
    this.guides.add(this.lineMesh, this.arrow);
    this.guides.visible = false;
    // a soft light that runs along a fresh crease, like a fingernail pressing it flat
    const c3 = document.createElement('canvas');
    c3.width = 128; c3.height = 32;
    const g3 = c3.getContext('2d');
    const grd = g3.createRadialGradient(64, 16, 0, 64, 16, 64);
    grd.addColorStop(0, 'rgba(255,250,235,0.95)'); grd.addColorStop(0.35, 'rgba(255,245,225,0.35)'); grd.addColorStop(1, 'rgba(255,245,225,0)');
    g3.setTransform(1, 0, 0, 0.25, 0, 12); g3.fillStyle = grd; g3.fillRect(0, -48, 128, 128);
    this.sweepMat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c3), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 });
    this.sweepMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.sweepMat);
    this.sweepMesh.renderOrder = 5; this.sweepMesh.visible = false;
    this.scene.add(this.sweepMesh);
    this.sweepT = 1;
  }

  sweep(seg, z) {
    if (!seg) return;
    const [p, q] = seg;
    this.sweepSeg = { p, q, z: z + 0.004, ang: Math.atan2(q[1] - p[1], q[0] - p[0]), len: Math.hypot(q[0] - p[0], q[1] - p[1]) };
    this.sweepT = 0;
    this.sweepMesh.visible = true;
    this.dirty();
  }

  stepSweep(dt) {
    if (this.sweepT >= 1) return false;
    this.sweepT = Math.min(1, this.sweepT + dt / 0.6);
    const t = this.sweepT, S = this.sweepSeg;
    const k = t * t * (3 - 2 * t);
    const x = S.p[0] + (S.q[0] - S.p[0]) * k, y = S.p[1] + (S.q[1] - S.p[1]) * k;
    this.sweepMesh.position.set(x, y, S.z);
    this.sweepMesh.rotation.set(0, 0, S.ang);
    const w = Math.max(0.12, S.len * 0.35);
    this.sweepMesh.scale.set(w, w * 0.25, 1);
    this.sweepMat.opacity = Math.sin(t * Math.PI) * 0.9;
    if (t >= 1) this.sweepMesh.visible = false;
    return true;
  }

  // seg: [[x,y],[x,y]] fold line; a, b: Vector3 start/end of the arrow; kind valley|mountain
  showGuides(g) {
    if (!g) { this.guides.visible = false; this.dirty(); return; }
    this.guides.visible = true;
    const z = g.z ?? 0.01;
    if (g.seg) {
      const [p, q] = g.seg;
      const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
      const ext = 0.04;
      const L = len + ext * 2;
      this.lineMesh.visible = true;
      this.lineMesh.scale.set(L, 0.012, 1);
      this.lineMesh.position.set((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, z + 0.002);
      this.lineMesh.rotation.set(0, 0, Math.atan2(q[1] - p[1], q[0] - p[0]));
      const tex = g.kind === 'mountain' ? this.dashDotTex : this.dashTex;
      this.lineMat.map = tex;
      this.lineMat.color.set(g.kind === 'mountain' ? 0x3c63b0 : 0xd2492a);
      tex.repeat.set(L / (g.kind === 'mountain' ? 0.09 : 0.05), 1);
      this.lineMat.needsUpdate = true;
    } else this.lineMesh.visible = false;
    // arrow
    this.arrow.clear();
    if (g.a && g.b) {
      const a = g.a, b = g.b;
      const mid = a.clone().add(b).multiplyScalar(0.5);
      const d = a.distanceTo(b);
      const lift = g.kind === 'turn' ? 0 : Math.max(0.08, d * 0.45);
      mid.z += lift;
      if (g.kind === 'mountain') mid.z = Math.max(a.z, b.z) + lift * 0.6;
      const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
      const tube = new THREE.TubeGeometry(curve, 24, 0.006, 6, false);
      this.arrow.add(new THREE.Mesh(tube, this.arrowMat));
      const tip = curve.getPoint(1), pre = curve.getPoint(0.9);
      const head = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.06, 10), this.arrowMat);
      head.position.copy(tip);
      head.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tip.clone().sub(pre).normalize());
      this.arrow.add(head);
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.014, 12, 8), this.arrowMat);
      dot.position.copy(a);
      this.arrow.add(dot);
    }
    this.arrow.renderOrder = 4;
    this.dirty();
  }

  guideOpacity(o) {
    this.lineMat.opacity = o; this.arrowMat.opacity = 0.85 * o;
    this.lineMat.alphaTest = o < 0.99 ? 0 : 0.5;
    this.lineMat.needsUpdate = true;
    this.guides.visible = o > 0.01 && this.guides.visible;
    this.dirty();
  }

  // ---------- decals (eyes etc.) ----------
  clearDecals() { this.decals.clear(); this.dirty(); }

  addFace(spec) {
    this.clearDecals();
    if (!spec || !this.lastDrawn) return;
    const ink = new THREE.MeshBasicMaterial({ color: 0x1f1a17 });
    const shine = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const topZ = (x, y) => {
      this.raycaster.set(new THREE.Vector3(x, y, 5), new THREE.Vector3(0, 0, -1));
      const h = this.raycaster.intersectObject(this.mesh, false)[0];
      return h ? h.point.z : null;
    };
    const put = (p, r, eye) => {
      const z = topZ(p[0], p[1]);
      if (z === null) return;
      const m = new THREE.Mesh(new THREE.CircleGeometry(r, 24), ink);
      m.position.set(p[0], p[1], z + 0.0015);
      m.scale.setScalar(0.001);
      m.userData.target = 1;
      this.decals.add(m);
      if (eye) {
        const s = new THREE.Mesh(new THREE.CircleGeometry(r * 0.32, 12), shine);
        s.position.set(p[0] + r * 0.3, p[1] + r * 0.32, z + 0.0022);
        s.scale.setScalar(0.001);
        s.userData.target = 1;
        this.decals.add(s);
      }
    };
    for (const e of spec.eyes || []) put(e, 0.028, true);
    if (spec.nose) put(spec.nose, 0.034, false);
    this.decalT = 0;
  }

  stepDecals(dt) {
    if (!this.decals.children.length || this.decalT >= 1) return false;
    this.decalT = Math.min(1, this.decalT + dt / 0.45);
    const t = this.decalT;
    const s = 1 + 0.25 * Math.sin(t * Math.PI) ; // little pop
    for (const m of this.decals.children) m.scale.setScalar(Math.max(0.001, t * s));
    return true;
  }

  // ---------- thumbnails ----------
  // the plain renderer onto the canvas; a canvas without its own antialiasing goes through a small
  // multisampled target first (renderer.toneMapping is neutral, so OutputPass matches a direct draw)
  renderPlain(size) {
    const r = this.renderer;
    if (this.canvasAA || !this.postOK) { r.setRenderTarget(null); r.render(this.scene, this.camera); return; }
    if (!this.thumbRT) {
      this.thumbRT = new THREE.WebGLRenderTarget(size, size, { type: THREE.HalfFloatType, samples: this.hdr.msaa ? Math.min(4, r.capabilities.maxSamples || 0) : 0 });
      this.thumbOut = new OutputPass();
      this.thumbOut.renderToScreen = true;
    }
    if (this.thumbRT.width !== size || this.thumbRT.height !== size) this.thumbRT.setSize(size, size);
    r.setRenderTarget(this.thumbRT);
    r.render(this.scene, this.camera);
    this.thumbOut.render(r, null, this.thumbRT);
  }

  thumbnail(size = 256) {
    const old = { w: this.w, h: this.h, inset: { ...this.inset }, pos: this.camera.position.clone(), tgt: this.controls.target.clone() };
    const r = this.renderer;
    const prevPR = r.getPixelRatio();
    r.setPixelRatio(1);
    r.setSize(size, size, false);
    this.w = size; this.h = size; this.inset = { left: 0, bottom: 0, top: 0 };
    this.applyInset();
    const b = this.drawnBounds();
    const fitBack = this.fit;
    this.fit = { target: new THREE.Vector3(), dist: 1, t: 1 };
    this.frameTo(b, { instant: true, tilt: 0.62, azimuth: -Math.PI / 2 - 0.35 });
    this.guides.visible = false;
    this.desk.visible = false; this.ground.visible = true;
    // thumbnails always come from the plain renderer, in the original neutral look: no grade, bloom,
    // reflection, room light, detail maps, glow or dust (the shadow map keeps the tier's size)
    const m = this.mat;
    const keep = { glow: this.uniforms.uGlow.value, motes: this.motes.mesh.visible, sweep: this.sweepMesh.visible, env: this.scene.environment, hemi: this.hemi.intensity, nm: m.normalMap, rm: m.roughnessMap, ro: m.roughness };
    this.uniforms.uGlow.value = 0; this.motes.mesh.visible = false; this.sweepMesh.visible = false;
    this.scene.environment = null; this.hemi.intensity = 1.9;
    if (m.normalMap || m.roughnessMap) { m.normalMap = null; m.roughnessMap = null; m.roughness = 0.86; m.needsUpdate = true; }
    this.renderPlain(size);
    this.uniforms.uGlow.value = keep.glow; this.motes.mesh.visible = keep.motes; this.sweepMesh.visible = keep.sweep;
    this.scene.environment = keep.env; this.hemi.intensity = keep.hemi;
    if (keep.nm || keep.rm) { m.normalMap = keep.nm; m.roughnessMap = keep.rm; m.roughness = keep.ro; m.needsUpdate = true; }
    this.desk.visible = true; this.ground.visible = false;
    const url = (() => { const w = this.canvas.toDataURL('image/webp', 0.86); return w.startsWith('data:image/webp') ? w : this.canvas.toDataURL('image/png'); })();
    this.fit = fitBack;
    r.setPixelRatio(prevPR);
    this.inset = old.inset;
    this.resize();
    this.camera.position.copy(old.pos); this.controls.target.copy(old.tgt);
    this.controls.update();
    return url;
  }
}
