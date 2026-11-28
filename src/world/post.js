// Post-processing: HDR render -> bloom -> cinematic grade (underwater distortion,
// vignette, grain, damage, lightning) -> ACES tone-mapping output.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { G } from '../core/ctx.js';

const GradeShader = {
  uniforms: {
    tDiffuse: { value: null }, uTime: { value: 0 }, uUnder: { value: 0 }, uDamage: { value: 0 }, uLowHP: { value: 0 },
    uVig: { value: 0.32 }, uGrain: { value: 0.035 }, uSat: { value: 1.08 }, uContrast: { value: 1.06 }, uUWCol: { value: new THREE.Color() },
    uNight: { value: 0 }, uFade: { value: 0 }, uSleep: { value: 0 }, uAspect: { value: 1.7 }, uTint: { value: new THREE.Color(1, 1, 1) },
    uSunPos: { value: new THREE.Vector2(0.5, 0.5) }, uSunVis: { value: 0 }
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse; uniform float uTime; uniform float uUnder; uniform float uDamage; uniform float uLowHP;
    uniform float uVig; uniform float uGrain; uniform float uSat; uniform float uContrast; uniform vec3 uUWCol; uniform float uNight;
    uniform float uFade; uniform float uSleep; uniform float uAspect; uniform vec3 uTint; uniform vec2 uSunPos; uniform float uSunVis;
    varying vec2 vUv;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
    void main(){
      vec2 uv = vUv;
      if (uUnder > 0.0) {
        uv += uUnder * 0.0045 * vec2(sin(uv.y*22.0 + uTime*1.7), cos(uv.x*19.0 + uTime*1.3));
      }
      vec3 col;
      float ca = 0.0012 + uDamage*0.006 + uUnder*0.002;
      vec2 dir = (uv - 0.5);
      col.r = texture2D(tDiffuse, uv + dir*ca).r;
      col.g = texture2D(tDiffuse, uv).g;
      col.b = texture2D(tDiffuse, uv - dir*ca).b;
      // underwater: absorb reds, add depth haze & light shafts
      if (uUnder > 0.0) {
        vec3 uw = col * vec3(0.45, 0.85, 0.95);
        float shafts = pow(max(0.0, sin(uv.x*28.0 + uTime*0.4 + sin(uv.x*7.0+uTime*0.3)*2.0)), 6.0) * smoothstep(0.2, 1.0, uv.y) * 0.08;
        uw += uUWCol * 0.25 + shafts * vec3(0.6, 0.9, 1.0);
        col = mix(col, uw, uUnder);
      }
      // grade
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(l), col, uSat);
      col = (col - 0.18) * uContrast + 0.18;
      col = max(col, 0.0) * uTint;
      // sun glare: soft halo, anamorphic streak and faint lens ghosts
      if (uSunVis > 0.001) {
        vec2 sd = (vUv - uSunPos) * vec2(uAspect, 1.0);
        float halo = exp(-length(sd) * 7.0) * 0.28 + exp(-abs(sd.y) * 110.0) * exp(-abs(sd.x) * 2.6) * 0.1;
        col += vec3(1.0, 0.86, 0.66) * halo * uSunVis;
        vec2 ax = vec2(0.5) - uSunPos;
        for (int i = 0; i < 4; i++) {
          float t = 0.45 + float(i) * 0.42;
          vec2 gp = uSunPos + ax * t * 2.0;
          float r = 0.025 + 0.022 * float(i);
          float gh = smoothstep(r, r * 0.55, length((vUv - gp) * vec2(uAspect, 1.0)));
          col += mix(vec3(0.35, 0.6, 1.0), vec3(1.0, 0.7, 0.35), float(i) / 3.0) * gh * 0.045 * uSunVis;
        }
      }
      // vignette
      vec2 vv = (vUv - 0.5) * vec2(uAspect, 1.0);
      float vig = 1.0 - dot(vv, vv) * (uVig + uUnder*0.6 + uLowHP*0.5);
      col *= clamp(vig, 0.0, 1.0);
      // damage / low health: darkened, desaturated pulsing edges (no gore)
      float edge = smoothstep(0.25, 0.9, length(vv));
      float pulse = uLowHP * (0.55 + 0.45*sin(uTime*5.0));
      col = mix(col, col*vec3(0.55, 0.12, 0.1), clamp(edge*(uDamage*0.9 + pulse*0.6), 0.0, 1.0));
      // grain
      col += (hash(vUv*vec2(1920.0,1080.0) + fract(uTime)*37.0) - 0.5) * uGrain * (0.4 + uNight*0.8);
      col *= 1.0 - max(uFade, uSleep);
      gl_FragColor = vec4(col, 1.0);
    }`
};

export const post = {
  init(renderer, scene, camera, viewScene, viewCam) {
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    const rt = new THREE.WebGLRenderTarget(size.x, size.y, {
      type: THREE.HalfFloatType, samples: G.quality === 'low' || G.isTouch ? 0 : (G.quality === 'medium' ? 2 : 4)
    });
    this.composer = new EffectComposer(renderer, rt);
    this.renderPass = new RenderPass(scene, camera);
    this.composer.addPass(this.renderPass);
    this.viewPass = new RenderPass(viewScene, viewCam);
    this.viewPass.clear = false; this.viewPass.clearDepth = true;
    this.composer.addPass(this.viewPass);
    if (G.quality !== 'low') {
      this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), 0.24, 0.5, 1.0);
      this.composer.addPass(this.bloom);
    }
    this.grade = new ShaderPass(GradeShader);
    this.composer.addPass(this.grade);
    this.composer.addPass(new OutputPass());
  },
  setSize(w, h) {
    this.composer.setSize(w, h);
    this.grade.uniforms.uAspect.value = w / h;
  },
  render() { this.composer.render(); }
};
