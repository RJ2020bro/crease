// Post-processing for the medium and high tiers: scene -> bloom (half resolution, only bright parts)
// -> filmic tone mapping and colour grading -> output (sRGB). The low tier skips all of this.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

// Linear HDR in, linear display colour out (OutputPass does the sRGB step).
// ACES first, then the grade in display space, where lift/gamma/gain behave as colourists expect.
// The numbers were fitted so the paper colours land close to the old neutral look, with a little more
// contrast, cooler shadows, warmer highlights and a soft vignette.
export const GradeShader = {
  name: 'CreaseGrade',
  uniforms: {
    tDiffuse: { value: null },
    toneMappingExposure: { value: 0.8 },
    uLift: { value: new THREE.Vector3(0.012, 0.01, 0.018) },
    uGamma: { value: new THREE.Vector3(1.0, 1.0, 0.99) },
    uGain: { value: new THREE.Vector3(1.075, 1.06, 1.04) },
    uContrast: { value: 1.04 },
    uSat: { value: 1.11 },
    uShadowTint: { value: new THREE.Vector3(-0.006, 0.0, 0.012) },
    uHighTint: { value: new THREE.Vector3(0.012, 0.004, -0.01) },
    uVignette: { value: 0.22 },
    uAspect: { value: 1 },
  },
  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }`,
  fragmentShader: /* glsl */`
    #include <common>
    #include <tonemapping_pars_fragment>
    uniform sampler2D tDiffuse;
    uniform vec3 uLift, uGamma, uGain, uShadowTint, uHighTint;
    uniform float uContrast, uSat, uVignette, uAspect;
    varying vec2 vUv;
    vec3 toDisplay( vec3 c ) { return mix( c * 12.92, 1.055 * pow( c, vec3( 0.41666 ) ) - 0.055, step( 0.0031308, c ) ); }
    vec3 toLinear( vec3 c ) { return mix( c / 12.92, pow( ( c + 0.055 ) / 1.055, vec3( 2.4 ) ), step( 0.04045, c ) ); }
    void main() {
      vec4 tex = texture2D( tDiffuse, vUv );
      vec3 g = toDisplay( ACESFilmicToneMapping( max( tex.rgb, 0.0 ) ) );
      g = pow( max( uGain * ( g + uLift * ( 1.0 - g ) ), 0.0 ), 1.0 / uGamma );
      g = ( g - 0.5 ) * uContrast + 0.5;
      float l = dot( g, vec3( 0.2126, 0.7152, 0.0722 ) );
      g += uShadowTint * ( 1.0 - smoothstep( 0.0, 0.5, l ) ) + uHighTint * smoothstep( 0.5, 1.0, l );
      l = dot( g, vec3( 0.2126, 0.7152, 0.0722 ) );
      g = mix( vec3( l ), g, uSat );
      vec2 d = ( vUv - 0.5 ) * vec2( uAspect, 1.0 );
      g *= 1.0 - uVignette * smoothstep( 0.3, 1.0, length( d ) * 1.25 );
      gl_FragColor = vec4( toLinear( clamp( g, 0.0, 1.0 ) ), tex.a );
    }`,
};

export function canPost(renderer) {
  const e = renderer.extensions;
  return renderer.capabilities.isWebGL2 && (e.has('EXT_color_buffer_float') || e.has('EXT_color_buffer_half_float'));
}

export class Post {
  constructor(renderer, scene, camera, { msaa = 4 } = {}) {
    this.renderer = renderer;
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    // the scene is drawn into a multisampled target (the canvas's own antialiasing is bypassed here);
    // the passes after it ping-pong through a plain one
    this.msaa = Math.min(msaa, renderer.capabilities.maxSamples || 0);
    this.msaaRT = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: this.msaa });
    this.msaaRT.texture.name = 'Crease.scene';
    this.plainRT = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, depthBuffer: false });
    this.plainRT.texture.name = 'Crease.post';
    this.composer = new EffectComposer(renderer, this.plainRT);
    this.composer.renderTarget2.dispose();
    this.composer.renderTarget2 = this.msaaRT;
    this.composer.addPass(new RenderPass(scene, camera));
    // UnrealBloomPass works at half the size it is given (and smaller for its blur mips)
    this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x, size.y), 0.32, 0.45, 1.5);
    this.bloom.highPassUniforms.smoothWidth.value = 0.35;
    this.composer.addPass(this.bloom);
    this.grade = new ShaderPass(GradeShader);
    this.composer.addPass(this.grade);
    this.composer.addPass(new OutputPass());
  }

  setSize(w, h, pr) {
    // big screens at pixel ratio 2 get 2x multisampling, so the scene target stays a sensible size
    const samples = w * h * pr * pr > 3.5e6 ? Math.min(2, this.msaa) : this.msaa;
    if (this.msaaRT.samples !== samples) { this.msaaRT.samples = samples; this.msaaRT.dispose(); }
    this.composer.setPixelRatio(pr);
    this.composer.setSize(w, h);
    this.grade.uniforms.uAspect.value = w / Math.max(1, h);
  }

  render(dt) {
    // start every frame from the same buffers: scene into the multisampled target
    this.composer.readBuffer = this.msaaRT;
    this.composer.writeBuffer = this.plainRT;
    this.composer.render(dt);
  }

  dispose() {
    for (const p of this.composer.passes) p.dispose && p.dispose();
    this.composer.dispose();
  }
}
