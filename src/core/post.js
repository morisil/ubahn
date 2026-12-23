import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { N8AOPass } from 'n8ao';

const Grade = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uLid: { value: 0 }, uFade: { value: 0 }, uFadeColor: { value: new THREE.Color(0, 0, 0) }, uAspect: { value: 1.7 }, uGrain: { value: 0.022 }, uCool: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
  fragmentShader: `varying vec2 vUv; uniform sampler2D tDiffuse; uniform float uTime, uLid, uFade, uAspect, uGrain, uCool; uniform vec3 uFadeColor;
    float h( vec2 p ){ vec3 q = fract( vec3( p.xyx ) * .1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
    void main(){
      vec2 c = vUv - .5; float r = dot( c, c ); vec2 o = c * r * .0045; vec3 col = vec3( texture2D( tDiffuse, vUv - o ).r, texture2D( tDiffuse, vUv ).g, texture2D( tDiffuse, vUv + o ).b );
      if ( uLid > .01 ) { vec3 b = vec3( 0. ); float s = uLid * .012; for ( int i = 0; i < 12; i++ ) { float a = float( i ) * 2.4, q = sqrt( float( i ) + .5 ) / 3.5; b += texture2D( tDiffuse, vUv + vec2( cos( a ), sin( a ) * uAspect ) * q * s ).rgb; } col = mix( col, b / 12., smoothstep( 0., .35, uLid ) ); }
      float l = dot( col, vec3( .299, .587, .114 ) ); col = mix( col, col * mix( vec3( .95, .98, 1.07 ), vec3( 1.035, 1.0, .955 ), smoothstep( .08, .7, l ) ), .8 ); col = mix( vec3( l ), col, 1.08 ); col = mix( col, col * col * ( 3. - 2. * col ), .22 );
      col *= 1. - smoothstep( .16, .62, r * ( .8 + .2 * uAspect ) ) * .5; col += ( h( vUv * 1400. + fract( uTime * 7. ) * 91. ) - .5 ) * uGrain * ( 1.15 - l );
      float open = 1. - uLid, y = abs( c.y ) + .42 * c.x * c.x, lid = smoothstep( open * .78 + .02, open * .78 - .16 * ( .4 + open ), y ); col *= mix( 1., lid, step( .004, uLid ) );
      gl_FragColor = vec4( mix( col, uFadeColor, uFade ), 1. );
    }`,
};
export class Post {
  constructor(renderer, scene, camera) {
    const s = renderer.getSize(new THREE.Vector2()); this.renderer = renderer;
    this.composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(s.x, s.y, { type: THREE.HalfFloatType }));
    this.ao = new N8AOPass(scene, camera, s.x, s.y); Object.assign(this.ao.configuration, { aoRadius: 0.55, distanceFalloff: 0.6, intensity: 2.6, aoSamples: 12, denoiseSamples: 6, denoiseRadius: 8, gammaCorrection: false, halfRes: true, transparencyAware: false }); this.ao.autoDetectTransparency = false; this.ao.configuration.color.set(0x080306);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(s.x / 2, s.y / 2), 0.32, 0.72, 1.0); this.grade = new ShaderPass(Grade);
    this.composer.addPass(this.ao); this.composer.addPass(this.bloom); this.composer.addPass(new OutputPass()); this.composer.addPass(new SMAAPass()); this.composer.addPass(this.grade); this.u = this.grade.uniforms;
  }
  setSize(w, h, pr) { this.composer.setPixelRatio(pr); this.composer.setSize(w, h); this.u.uAspect.value = w / h; }
  render(time) { this.u.uTime.value = time; this.composer.render(); }
}
