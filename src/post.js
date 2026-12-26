// Post-processing for the medium and high tiers: the scene is drawn into a multisampled half-float
// target, bloom is made from it (half resolution, only bright parts), and one final pass adds the bloom,
// tone-maps (the same Khronos PBR Neutral curve the plain renderer uses), grades and writes sRGB to the
// screen. Nothing is ever drawn into the multisampled target after three has resolved it (on tile GPUs
// such as the iPhone's its multisampled buffer is invalidated after the resolve, so blending onto it
// again loses the scene).
// The same class also has a plain mode (scene -> sRGB with the neutral tone mapping, nothing else) for
// the low tier when the canvas was made without its own antialiasing.
import * as THREE from 'three';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

// Linear HDR (+ bloom) in, display sRGB out. Neutral tone mapping first, at the plain renderer's exposure,
// so paper colours stay where the low tier and the thumbnails show them; then a gentle grade in display
// space: a little lift, an S-curve that keeps black and white where they are, cool shadows, warm
// highlights, a touch of saturation, a soft shoulder so nothing clips hard, and a soft vignette.
// test/graphics.mjs runs the same maths on the paper palette: it must stay within a few levels.
export const GradeShader = {
  name: 'CreaseGrade',
  uniforms: {
    tDiffuse: { value: null },
    tBloom: { value: null },
    uBloom: { value: 0 },
    toneMappingExposure: { value: 1.12 },
    uLift: { value: new THREE.Vector3(0.008, 0.006, 0.014) },
    uContrast: { value: 0.1 },
    uSat: { value: 1.03 },
    uShadowTint: { value: new THREE.Vector3(-0.004, 0.0, 0.008) },
    uHighTint: { value: new THREE.Vector3(0.006, 0.002, -0.006) },
    uShoulder: { value: 0.94 },
    uVignette: { value: 0.2 },
    uAspect: { value: 1 },
  },
  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }`,
  fragmentShader: /* glsl */`
    #include <common>
    #include <tonemapping_pars_fragment>
    uniform sampler2D tDiffuse;
    uniform sampler2D tBloom;
    uniform float uBloom;
    uniform vec3 uLift, uShadowTint, uHighTint;
    uniform float uContrast, uSat, uShoulder, uVignette, uAspect;
    varying vec2 vUv;
    float luma( vec3 c ) { return dot( c, vec3( 0.2126729, 0.7151522, 0.0721750 ) ); }
    vec3 toDisplay( vec3 c ) { return mix( c * 12.92, 1.055 * pow( c, vec3( 0.41666 ) ) - 0.055, step( 0.0031308, c ) ); }
    vec3 shoulder( vec3 c ) {
      float s = uShoulder;
      return mix( c, s + ( 1.0 - s ) * ( 1.0 - exp( -max( c - s, 0.0 ) / ( 1.0 - s ) ) ), step( s, c ) );
    }
    void main() {
      vec4 tex = texture2D( tDiffuse, vUv );
      vec3 hdr = max( tex.rgb, 0.0 );
      if ( uBloom > 0.0 ) hdr += uBloom * texture2D( tBloom, vUv ).rgb;
      vec3 g = toDisplay( max( NeutralToneMapping( hdr ), 0.0 ) );
      g += uLift * ( 1.0 - g );
      g += uContrast * g * ( 1.0 - g ) * ( 2.0 * g - 1.0 );
      float l = luma( g );
      g += uShadowTint * ( 1.0 - smoothstep( 0.0, 0.5, l ) ) + uHighTint * smoothstep( 0.5, 1.0, l );
      l = luma( g );
      g = shoulder( mix( vec3( l ), g, uSat ) );
      vec2 d = ( vUv - 0.5 ) * vec2( uAspect, 1.0 );
      g *= 1.0 - uVignette * smoothstep( 0.3, 1.0, length( d ) * 1.25 );
      gl_FragColor = vec4( clamp( g, 0.0, 1.0 ), tex.a );
    }`,
};

// Can this WebGL2 context render into half-float targets (and multisampled ones)? Uses its own texture,
// renderbuffer and framebuffer and deletes them again; with a three.js renderer's context call
// renderer.resetState() afterwards (canPost does).
export function probeHDR(gl) {
  const out = { hdr: false, msaa: false };
  try {
    if (!gl || typeof gl.texStorage2D !== 'function' || gl.isContextLost()) return out;
    if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) return out;
    const fb = gl.createFramebuffer(), tex = gl.createTexture(), rb = gl.createRenderbuffer();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, 4, 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    out.hdr = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    const samples = Math.min(4, gl.getParameter(gl.MAX_SAMPLES) || 0);
    if (out.hdr && samples > 0) {
      gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.RGBA16F, 4, 4);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, rb);
      out.msaa = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindRenderbuffer(gl.RENDERBUFFER, null);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.deleteFramebuffer(fb); gl.deleteTexture(tex); gl.deleteRenderbuffer(rb);
    while (gl.getError() !== gl.NO_ERROR) { /* drain */ }
  } catch { return { hdr: false, msaa: false }; }
  return out;
}

// Before the renderer exists: true / false, or null when a test context couldn't be made.
export function probeHDRBeforeRenderer(doc = globalThis.document) {
  try {
    const c = doc.createElement('canvas');
    const gl = c.getContext('webgl2', { antialias: false, depth: false });
    if (!gl) return null;
    const r = probeHDR(gl).hdr;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return r;
  } catch { return null; }
}

export function canPost(renderer) {
  if (!renderer.capabilities.isWebGL2) return { hdr: false, msaa: false };
  const r = probeHDR(renderer.getContext());
  renderer.resetState();
  return r;
}

// UnrealBloomPass without its last step: it leaves the bloom in its own target (texture) for the grade
// pass to add, instead of blending it back onto the scene target.
class BloomOnlyPass extends UnrealBloomPass {
  get texture() { return this.renderTargetsHorizontal[0].texture; }
  render(renderer, writeBuffer, readBuffer) {
    renderer.getClearColor(this._oldClearColor);
    this._oldClearAlpha = renderer.getClearAlpha();
    const oldAutoClear = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setClearColor(this.clearColor, 0);
    const q = this._fsQuad;
    // bright parts
    this.highPassUniforms.tDiffuse.value = readBuffer.texture;
    this.highPassUniforms.luminosityThreshold.value = this.threshold;
    q.material = this.materialHighPassFilter;
    renderer.setRenderTarget(this.renderTargetBright); renderer.clear(); q.render(renderer);
    // blur every mip
    let input = this.renderTargetBright;
    for (let i = 0; i < this.nMips; i++) {
      const m = this.separableBlurMaterials[i];
      q.material = m;
      m.uniforms.colorTexture.value = input.texture;
      m.uniforms.direction.value = UnrealBloomPass.BlurDirectionX;
      renderer.setRenderTarget(this.renderTargetsHorizontal[i]); renderer.clear(); q.render(renderer);
      m.uniforms.colorTexture.value = this.renderTargetsHorizontal[i].texture;
      m.uniforms.direction.value = UnrealBloomPass.BlurDirectionY;
      renderer.setRenderTarget(this.renderTargetsVertical[i]); renderer.clear(); q.render(renderer);
      input = this.renderTargetsVertical[i];
    }
    // all mips into one texture
    q.material = this.compositeMaterial;
    this.compositeMaterial.uniforms.bloomStrength.value = this.strength;
    this.compositeMaterial.uniforms.bloomRadius.value = this.radius;
    this.compositeMaterial.uniforms.bloomTintColors.value = this.bloomTintColors;
    renderer.setRenderTarget(this.renderTargetsHorizontal[0]); renderer.clear(); q.render(renderer);
    renderer.setClearColor(this._oldClearColor, this._oldClearAlpha);
    renderer.autoClear = oldAutoClear;
  }
}

export class Post {
  constructor(renderer, scene, camera, { msaa = 4, plain = false } = {}) {
    this.renderer = renderer; this.scene = scene; this.camera = camera;
    this.maxSamples = Math.max(0, Math.min(msaa, renderer.capabilities.maxSamples || 0));
    this.rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: this.maxSamples });
    this.rt.texture.name = 'Crease.scene';
    this.size = null;
    this.setMode(plain);
  }

  setMode(plain) {
    this.plain = !!plain;
    // free what the other mode used (the plain mode is for devices that had to shed everything)
    if (this.plain && this.grade) { this.bloom.dispose(); this.grade.dispose(); this.bloom = this.grade = null; }
    if (!this.plain && this.output) { this.output.dispose(); this.output = null; }
    if (this.plain && !this.output) {
      this.output = new OutputPass(); // renderer.toneMapping (neutral) + sRGB, like drawing straight to the canvas
      this.output.renderToScreen = true;
    }
    if (!this.plain && !this.grade) {
      // UnrealBloomPass works at half the size it is given (and smaller for its blur mips)
      this.bloom = new BloomOnlyPass(new THREE.Vector2(256, 256), 0.32, 0.45, 1.5);
      this.bloom.highPassUniforms.smoothWidth.value = 0.35;
      this.grade = new ShaderPass(GradeShader);
      this.grade.material.toneMapped = false; // it tone-maps itself; three must not add its own
      this.grade.renderToScreen = true;
      this.grade.uniforms.tBloom.value = this.bloom.texture;
      if (this.size) this.bloom.setSize(this.size.x, this.size.y);
    }
  }

  setSize(w, h, pr) {
    const W = Math.max(1, Math.round(w * pr)), H = Math.max(1, Math.round(h * pr));
    // big buffers get 2x multisampling, so the scene target stays a sensible size
    const samples = W * H > 3.5e6 ? Math.min(2, this.maxSamples) : this.maxSamples;
    if (this.rt.samples !== samples) { this.rt.samples = samples; this.rt.dispose(); }
    this.rt.setSize(W, H);
    this.size = { x: W, y: H };
    if (this.bloom) this.bloom.setSize(W, H);
    if (this.grade) this.grade.uniforms.uAspect.value = w / Math.max(1, h);
  }

  render(dt) {
    const r = this.renderer;
    r.setRenderTarget(this.rt);
    r.render(this.scene, this.camera); // autoClear clears it
    if (this.plain) { this.output.render(r, null, this.rt); return; }
    const bloom = !!this.bloom.enabled;
    if (bloom) this.bloom.render(r, null, this.rt, dt, false);
    this.grade.uniforms.uBloom.value = bloom ? 1 : 0;
    this.grade.uniforms.toneMappingExposure.value = r.toneMappingExposure;
    this.grade.render(r, null, this.rt);
  }

  dispose() {
    this.rt.dispose();
    for (const p of [this.bloom, this.grade, this.output]) p && p.dispose();
  }
}
