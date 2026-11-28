// Gerstner-wave ocean with PBR-ish shading, subsurface glow, whitecaps,
// a dynamic foam/wake simulation, raft-edge foam, shallow lagoons and an
// underwater view (Snell's window).
import * as THREE from 'three';
import { G, C } from '../core/ctx.js';
import { U, MAX_WAVES } from '../core/shared.js';
import { TEX } from '../core/assets.js';
import { env } from './env.js';
import { particles } from './particles.js';
import { audio } from '../core/audio.js';
import { clamp, rand } from '../core/util.js';

// [wavelength, amplitude, angle offset (rad), steepness, stormGain]
const BASE = [
  [61, 0.42, 0.0, 0.55, 2.1], [36, 0.25, 0.42, 0.6, 1.8], [22, 0.14, -0.63, 0.6, 1.6], [13.5, 0.07, 0.95, 0.62, 1.5],
  [7.8, 0.04, -1.25, 0.6, 1.3], [4.7, 0.022, 0.3, 0.55, 1.2], [95, 0.18, 0.18, 0.4, 3.4], [2.9, 0.012, 1.7, 0.5, 1.1]
];

const VS = /* glsl */`
uniform vec4 uWaveA[${MAX_WAVES}]; uniform vec4 uWaveB[${MAX_WAVES}]; uniform int uWaveCount;
uniform vec2 uGridOffset;
varying vec3 vWP; varying vec2 vXZ; varying float vFade; varying float vH;
void main(){
  vec2 xz = position.xz + uGridOffset;
  float dist = length(position.xz);
  float fade = 1.0 - smoothstep(220.0, 1400.0, dist);
  vec3 disp = vec3(0.0);
  for(int i=0;i<${MAX_WAVES};i++){
    if(i>=uWaveCount) break;
    vec4 a = uWaveA[i]; vec4 b = uWaveB[i];
    float th = a.z*dot(a.xy, xz) + b.y;
    float c = cos(th), s = sin(th);
    disp.x += b.x*a.w*a.x*c; disp.z += b.x*a.w*a.y*c; disp.y += a.w*s;
  }
  disp *= fade;
  vec3 wp = vec3(xz.x + disp.x, disp.y, xz.y + disp.z);
  vWP = wp; vXZ = xz; vFade = fade; vH = disp.y;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`;

const FS = /* glsl */`
uniform vec4 uWaveA[${MAX_WAVES}]; uniform vec4 uWaveB[${MAX_WAVES}]; uniform int uWaveCount;
uniform samplerCube uEnv; uniform sampler2D uNorm; uniform sampler2D uFoam; uniform sampler2D uWake; uniform sampler2D uFoot;
uniform vec3 uSunDir; uniform vec3 uSunCol; uniform float uSunI; uniform vec3 uDeep; uniform vec3 uScatter; uniform vec3 uHorizon; uniform vec3 uUW;
uniform float uTime; uniform float uStorm; uniform float uCamUnder; uniform float uWakeSize; uniform float uFootSize; uniform vec2 uDetailOff;
uniform vec4 uIsles[4]; uniform int uIsleCount; uniform float uFogD; uniform float uNight; uniform float uFlash; uniform float uRain;
uniform float uFootOn;
varying vec3 vWP; varying vec2 vXZ; varying float vFade; varying float vH;

void main(){
  vec2 xz = vXZ;
  vec3 n = vec3(0.0, 1.0, 0.0); float jac = 1.0;
  for(int i=0;i<${MAX_WAVES};i++){
    if(i>=uWaveCount) break;
    vec4 a = uWaveA[i]; vec4 b = uWaveB[i];
    float th = a.z*dot(a.xy, xz) + b.y;
    float c = cos(th), s = sin(th); float wa = a.z*a.w;
    n.x -= a.x*wa*c; n.z -= a.y*wa*c; n.y -= b.x*wa*s; jac -= b.x*wa*s;
  }
  n.xz *= vFade; n = normalize(n);
  vec3 toCam = cameraPosition - vWP; float dist = length(toCam); vec3 V = toCam / dist;

  // raft footprint (hard mask in R, soft halo in G)
  vec2 fuv = vec2(vWP.x, -vWP.z) / uFootSize + 0.5;
  vec2 foot = vec2(0.0);
  if (uFootOn > 0.5 && fuv.x > 0.0 && fuv.x < 1.0 && fuv.y > 0.0 && fuv.y < 1.0) foot = texture2D(uFoot, fuv).rg;
  if (foot.r > 0.55 && uCamUnder < 0.5) discard;

  // detail normals
  vec2 duv = xz + uDetailOff;
  vec3 d1 = texture2D(uNorm, duv*0.05 + uTime*vec2(0.012, 0.007)).xyz*2.0-1.0;
  vec3 d2 = texture2D(uNorm, duv*0.125 + uTime*vec2(-0.009, 0.015)).xyz*2.0-1.0;
  vec3 d3 = texture2D(uNorm, duv*0.02 + uTime*vec2(0.004, -0.003)).xyz*2.0-1.0;
  vec2 dn = d1.xy*0.5 + d2.xy*0.35 + d3.xy*0.6;
  float detail = mix(0.42, 0.035, smoothstep(6.0, 150.0, dist)) * (1.0 + uStorm*0.7 + uRain*0.4);

  // wake / foam sim
  vec2 wuv = vec2(vWP.x, -vWP.z) / uWakeSize + 0.5;
  float wake = 0.0; vec2 wg = vec2(0.0);
  if (wuv.x > 0.01 && wuv.x < 0.99 && wuv.y > 0.01 && wuv.y < 0.99) {
    wake = texture2D(uWake, wuv).r;
    float e = 1.5/256.0;
    wg = vec2(texture2D(uWake, wuv+vec2(e,0.0)).r - texture2D(uWake, wuv-vec2(e,0.0)).r, texture2D(uWake, wuv+vec2(0.0,e)).r - texture2D(uWake, wuv-vec2(0.0,e)).r);
  }
  n = normalize(n + vec3(dn.x, 0.0, dn.y)*detail - vec3(wg.x, 0.0, -wg.y)*0.6);

  // shallow lagoons around islands
  float shallow = 0.0;
  for (int i=0;i<4;i++){ if(i>=uIsleCount) break; vec4 is = uIsles[i]; float r = length(vWP.xz - is.xy); shallow = max(shallow, 1.0 - smoothstep(is.z, is.w, r)); }

  if (uCamUnder < 0.5) { // from below every fragment is the underside (folded wave faces near the horizon used to flash white)
    // ---------- seen from above ----------
    float NdV = max(dot(n, V), 0.0);
    float F = 0.02 + 0.98*pow(1.0 - NdV, 5.0);
    F = mix(F, 1.0, smoothstep(300.0, 1600.0, dist)*0.6);
    vec3 R = reflect(-V, n); R.y = abs(R.y) + 0.02; R = normalize(R);
    vec3 refl = textureLod(uEnv, R, mix(0.0, 3.5, smoothstep(15.0, 400.0, dist))).rgb;
    // sun specular: tight highlight + broad sheen + glitter
    vec3 H = normalize(V + uSunDir);
    float NdH = max(dot(n, H), 0.0);
    float spec = pow(NdH, 1400.0)*15.0 + pow(NdH, 160.0)*0.45;
    float glitter = step(0.985, fract(sin(dot(floor(vWP.xz*6.0), vec2(12.9898,78.233)))*43758.5453)) * pow(NdH, 70.0) * 3.0 * (1.0 - smoothstep(20.0, 120.0, dist));
    vec3 sun = uSunCol * uSunI * (spec + glitter) * (1.0 - uStorm*0.8);
    // body colour + subsurface scattering on wave backs facing the sun
    float sssMask = pow(max(dot(V, -uSunDir) + 0.25, 0.0), 3.0) * clamp(vH*1.4 + 0.45, 0.0, 1.6);
    float up = clamp(n.y, 0.0, 1.0);
    vec3 body = uDeep * (0.6 + 0.4*up) + uScatter * (0.18 + sssMask*1.1);
    vec3 shallowCol = vec3(0.05, 0.55, 0.52) * (0.25 + 0.75*uSunI) + uScatter*0.4;
    body = mix(body, shallowCol, shallow*0.85);
    float bodyOp = mix(0.5, 0.28, shallow);
    bodyOp = mix(bodyOp * mix(0.75, 1.0, smoothstep(4.0, 30.0, dist)), 1.0, smoothstep(30.0, 380.0, dist));
    // foam: whitecaps from wave folding + wake sim + raft edge
    float fTex = texture2D(uFoam, duv*0.22 + vec2(uTime*0.01, 0.0)).r;
    float fTex2 = texture2D(uFoam, duv*0.09 - vec2(0.0, uTime*0.008)).r;
    float caps = smoothstep(0.62 - uStorm*0.22, 0.28 - uStorm*0.16, jac) * (0.5 + uStorm*0.6);
    float fTex3 = texture2D(uFoam, duv*0.55 + vec2(uTime*0.03, -uTime*0.02)).r * texture2D(uFoam, duv*0.17 - vec2(uTime*0.012, 0.0)).r;
    float edge = foot.g * (1.0 - foot.r) * smoothstep(0.15, 0.75, foot.g);
    float foamAmt = clamp(caps*fTex*1.6 + wake*(0.35 + fTex*1.3) + edge*(0.12 + fTex3*1.6), 0.0, 1.0);
    foamAmt *= 1.0 - smoothstep(150.0, 500.0, dist);
    vec3 foamCol = vec3(0.92, 0.96, 0.98) * (0.05 + 0.95*uSunI) + uHorizon*0.35 + uDeep*0.4;
    vec3 col = refl*F + body*(1.0-F)*bodyOp + sun;
    float alpha = F + (1.0-F)*bodyOp;
    col = mix(col, foamCol, foamAmt*0.92);
    alpha = mix(alpha, 1.0, foamAmt);
    // aerial perspective to the horizon
    float fog = 1.0 - exp(-dist*uFogD);
    vec3 hz = textureCube(uEnv, normalize(vec3(-V.x, 0.015, -V.z))).rgb;
    col = mix(col, hz, fog); alpha = mix(alpha, 1.0, fog);
    col += uFlash * vec3(0.5,0.55,0.7) * F;
    gl_FragColor = vec4(col, alpha);
  } else {
    // ---------- seen from below (Snell's window) ----------
    vec3 nb = -n;
    float cosT = dot(V, nb);
    float window = smoothstep(0.6, 0.8, normalize(-toCam).y);
    vec3 Rf = refract(normalize(-toCam), nb, 1.33);
    vec3 skyC = textureCube(uEnv, normalize(vec3(Rf.x, abs(Rf.y)+0.05, Rf.z))).rgb * 1.3;
    vec3 tir = uUW * 1.08 + uScatter*0.12;
    vec3 col = mix(tir, skyC, window);
    col += uSunCol * uSunI * pow(max(dot(normalize(-toCam), uSunDir), 0.0), 60.0) * 2.0 * window;
    float fogU = 1.0 - exp(-dist*0.085);
    col = mix(col, uUW, fogU);
    gl_FragColor = vec4(col, mix(0.97, 0.55, window*(1.0-fogU)));
  }
}`;

function buildGrid(N, a, b) {
  const pos = new Float32Array(N * N * 3);
  const f = (u) => Math.sign(u) * (a * Math.abs(u) + b * Math.pow(Math.abs(u), 4));
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const u = (i / (N - 1)) * 2 - 1, v = (j / (N - 1)) * 2 - 1;
    const k = (j * N + i) * 3; pos[k] = f(u); pos[k + 1] = 0; pos[k + 2] = f(v);
  }
  const idx = [];
  for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) {
    const a0 = j * N + i, b0 = a0 + 1, c0 = a0 + N, d0 = c0 + 1;
    idx.push(a0, c0, b0, b0, c0, d0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
  return g;
}

export const ocean = {
  waves: [], phase0: [], storm: 0, raftWorld: new THREE.Vector2(), flow: new THREE.Vector2(),
  splats: [], rings: [],

  init(scene, renderer) {
    this.renderer = renderer;
    for (let i = 0; i < MAX_WAVES; i++) this.phase0.push(Math.random() * Math.PI * 2);
    this.computeWaves(0);
    const N = G.quality === 'low' ? 120 : G.quality === 'medium' ? 150 : 190;
    this.mat = new THREE.ShaderMaterial({
      vertexShader: VS, fragmentShader: FS, transparent: true, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: {
        uWaveA: U.uWaveA, uWaveB: U.uWaveB, uWaveCount: U.uWaveCount, uTime: U.uTime,
        uGridOffset: { value: new THREE.Vector2() }, uEnv: { value: env.envCube }, uNorm: { value: TEX.water_n }, uFoam: { value: TEX.foam },
        uWake: { value: null }, uFoot: { value: null }, uFootOn: { value: 0 },
        uSunDir: { value: new THREE.Vector3() }, uSunCol: { value: new THREE.Color() }, uSunI: { value: 1 },
        uDeep: { value: new THREE.Color() }, uScatter: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() }, uUW: { value: new THREE.Color() },
        uStorm: { value: 0 }, uCamUnder: U.uCamUnder, uWakeSize: { value: C.WAKE_SIZE }, uFootSize: { value: 64 }, uDetailOff: { value: new THREE.Vector2() },
        uIsles: { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] }, uIsleCount: { value: 0 },
        uFogD: { value: 0.0006 }, uNight: { value: 0 }, uFlash: { value: 0 }, uRain: { value: 0 }
      }
    });
    this.mesh = new THREE.Mesh(buildGrid(N, 34, 2900), this.mat);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 2;
    scene.add(this.mesh);
    // abyss: what you see through the water in deep ocean
    this.abyssMat = new THREE.MeshBasicMaterial({ color: 0x021820, fog: true });
    this.abyss = new THREE.Mesh(new THREE.CircleGeometry(4000, 48), this.abyssMat);
    this.abyss.rotation.x = -Math.PI / 2; this.abyss.position.y = -70; this.abyss.frustumCulled = false;
    scene.add(this.abyss);
    // full dome used while the camera is underwater (no gap at the horizon)
    this.abyssDome = new THREE.Mesh(new THREE.SphereGeometry(1800, 24, 16), this.abyssMat.clone());
    this.abyssDome.material.side = THREE.BackSide; this.abyssDome.frustumCulled = false; this.abyssDome.visible = false;
    scene.add(this.abyssDome);
    this.initWake(renderer);
    this.initFoot();
  },

  computeWaves(t) {
    const st = this.storm;
    const wd = env.windDir || new THREE.Vector2(1, 0);
    const base = Math.atan2(wd.y, wd.x);
    const n = G.quality === 'low' ? 6 : 8;
    U.uWaveCount.value = n;
    for (let i = 0; i < MAX_WAVES; i++) {
      const [L, A0, ang, steep, sg] = BASE[i];
      const A = A0 * (1 + st * (sg - 1)) * (i === 6 ? (0.25 + st * 0.75) : 1);
      const k = (2 * Math.PI) / L, w = Math.sqrt(9.81 * k);
      const dx = Math.cos(base + ang), dz = Math.sin(base + ang);
      const Q = Math.min(1, (steep + st * 0.25)) / (k * A * n + 1e-6);
      const ph = k * (dx * this.raftWorld.x + dz * this.raftWorld.y) - w * t + this.phase0[i];
      const phm = ((ph % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      U.uWaveA.value[i].set(dx, dz, k, A);
      U.uWaveB.value[i].set(Math.min(Q, 2.5), phm, w, 0);
    }
  },

  // ---- CPU wave sampling (same maths as the shader) ----
  dispAt(x, z, out) {
    let ox = 0, oy = 0, oz = 0; const n = U.uWaveCount.value;
    for (let i = 0; i < n; i++) {
      const a = U.uWaveA.value[i], b = U.uWaveB.value[i];
      const th = a.z * (a.x * x + a.y * z) + b.y;
      const c = Math.cos(th), s = Math.sin(th);
      ox += b.x * a.w * a.x * c; oz += b.x * a.w * a.y * c; oy += a.w * s;
    }
    out.x = ox; out.y = oy; out.z = oz; return out;
  },
  heightAt(x, z) {
    const d = this._d || (this._d = { x: 0, y: 0, z: 0 });
    let px = x, pz = z;
    for (let it = 0; it < 3; it++) { this.dispAt(px, pz, d); px = x - d.x; pz = z - d.z; }
    this.dispAt(px, pz, d);
    return d.y;
  },
  slopeAt(x, z, out) {
    const e = 0.8;
    out.x = (this.heightAt(x + e, z) - this.heightAt(x - e, z)) / (2 * e);
    out.y = (this.heightAt(x, z + e) - this.heightAt(x, z - e)) / (2 * e);
    return out;
  },

  // ---- wake / foam simulation ----
  initWake(renderer) {
    const S = G.quality === 'low' ? 128 : 256;
    this.wakeRes = S;
    const opts = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false };
    this.wakeA = new THREE.WebGLRenderTarget(S, S, opts);
    this.wakeB = new THREE.WebGLRenderTarget(S, S, opts);
    this.wakeCam = new THREE.OrthographicCamera(-C.WAKE_SIZE / 2, C.WAKE_SIZE / 2, C.WAKE_SIZE / 2, -C.WAKE_SIZE / 2, -10, 10);
    this.wakeCam.position.set(0, 5, 0); this.wakeCam.up.set(0, 0, -1); this.wakeCam.lookAt(0, 0, 0);
    this.advMat = new THREE.ShaderMaterial({
      uniforms: { uPrev: { value: null }, uShift: { value: new THREE.Vector2() }, uDecay: { value: 0.99 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `uniform sampler2D uPrev; uniform vec2 uShift; uniform float uDecay; varying vec2 vUv;
        void main(){ vec2 uv = vUv - uShift; float v = 0.0; if(uv.x>0.0&&uv.x<1.0&&uv.y>0.0&&uv.y<1.0) v = texture2D(uPrev, uv).r;
        gl_FragColor = vec4(v*uDecay, 0.0, 0.0, 1.0); }`,
      depthTest: false, depthWrite: false
    });
    this.advScene = new THREE.Scene();
    const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.advMat); q.frustumCulled = false; this.advScene.add(q);
    this.advCam = new THREE.Camera();
    // splat points
    const MAXS = 256;
    this.splatGeo = new THREE.BufferGeometry();
    this.splatPos = new Float32Array(MAXS * 3); this.splatData = new Float32Array(MAXS * 2);
    this.splatGeo.setAttribute('position', new THREE.BufferAttribute(this.splatPos, 3).setUsage(THREE.DynamicDrawUsage));
    this.splatGeo.setAttribute('aData', new THREE.BufferAttribute(this.splatData, 2).setUsage(THREE.DynamicDrawUsage));
    this.splatMat = new THREE.ShaderMaterial({
      uniforms: { uPx: { value: S / C.WAKE_SIZE } },
      vertexShader: `attribute vec2 aData; uniform float uPx; varying vec2 vD; void main(){ vD = aData; gl_PointSize = max(2.0, abs(aData.x)*2.0*uPx); gl_Position = projectionMatrix*viewMatrix*vec4(position,1.0); }`,
      fragmentShader: `varying vec2 vD; void main(){ float r = length(gl_PointCoord-0.5)*2.0; if(r>1.0) discard;
        float v = vD.x > 0.0 ? smoothstep(1.0, 0.2, r) : smoothstep(0.25, 0.0, abs(r-0.8)); gl_FragColor = vec4(vD.y*v, 0.0, 0.0, 1.0); }`,
      blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, transparent: true
    });
    this.splatPts = new THREE.Points(this.splatGeo, this.splatMat); this.splatPts.frustumCulled = false;
    this.splatScene = new THREE.Scene(); this.splatScene.add(this.splatPts);
    this.mat.uniforms.uWake.value = this.wakeA.texture;
    const pc = new THREE.Color(); renderer.getClearColor(pc); const pa = renderer.getClearAlpha();
    renderer.setClearColor(0x000000, 1);
    for (const rt of [this.wakeA, this.wakeB]) { renderer.setRenderTarget(rt); renderer.clear(); }
    renderer.setRenderTarget(null); renderer.setClearColor(pc, pa);
  },

  // r>0 blob, r<0 ring. strength ~0..1 per frame-ish
  addFoam(x, z, r, s) { if (this.splats.length < 250) this.splats.push(x, z, r, s); },
  ring(x, z, r1, life = 1.2, s = 0.5) { this.rings.push({ x, z, r0: 0.3, r1, t: 0, life, s }); },

  updateWake(dt) {
    const r = this.renderer;
    // advect with world flow
    this.advMat.uniforms.uPrev.value = this.wakeA.texture;
    this.advMat.uniforms.uShift.value.set(this.flow.x * dt / C.WAKE_SIZE, -this.flow.y * dt / C.WAKE_SIZE);
    this.advMat.uniforms.uDecay.value = Math.exp(-dt * 0.32);
    const prevRT = r.getRenderTarget(); const prevAuto = r.autoClear;
    r.setRenderTarget(this.wakeB); r.render(this.advScene, this.advCam);
    // rings
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const R = this.rings[i]; R.t += dt; R.x += this.flow.x * dt; R.z += this.flow.y * dt;
      const k = R.t / R.life;
      if (k >= 1) { this.rings.splice(i, 1); continue; }
      this.addFoam(R.x, R.z, -(R.r0 + (R.r1 - R.r0) * Math.sqrt(k)), R.s * (1 - k) * dt * 8);
    }
    const n = Math.min(256, this.splats.length / 4);
    if (n > 0) {
      for (let i = 0; i < n; i++) {
        this.splatPos[i * 3] = this.splats[i * 4]; this.splatPos[i * 3 + 1] = 0; this.splatPos[i * 3 + 2] = this.splats[i * 4 + 1];
        this.splatData[i * 2] = this.splats[i * 4 + 2]; this.splatData[i * 2 + 1] = this.splats[i * 4 + 3];
      }
      this.splatGeo.attributes.position.needsUpdate = true; this.splatGeo.attributes.aData.needsUpdate = true;
      this.splatGeo.setDrawRange(0, n);
      r.autoClear = false;
      r.render(this.splatScene, this.wakeCam);
      r.autoClear = prevAuto;
    }
    this.splats.length = 0;
    r.setRenderTarget(prevRT);
    const t = this.wakeA; this.wakeA = this.wakeB; this.wakeB = t;
    this.mat.uniforms.uWake.value = this.wakeA.texture;
  },

  // ---- raft footprint (hard mask + soft halo) ----
  initFoot() {
    this.footRes = 256; this.footSize = 64;
    this.footCanvas = document.createElement('canvas'); this.footCanvas.width = this.footCanvas.height = this.footRes;
    this.footTex = new THREE.CanvasTexture(this.footCanvas);
    this.footTex.minFilter = THREE.LinearFilter; this.footTex.magFilter = THREE.LinearFilter;
    this.mat.uniforms.uFoot.value = this.footTex; this.mat.uniforms.uFootSize.value = this.footSize;
  },
  // cells: array of {x,z} tile coords; tile size C.TILE; raft centred at origin (frame)
  setFootprint(cells) {
    const S = this.footRes, px = S / this.footSize, g = this.footCanvas.getContext('2d');
    const T = C.TILE;
    // soft halo (G channel)
    const halo = document.createElement('canvas'); halo.width = halo.height = S;
    const h = halo.getContext('2d');
    h.fillStyle = '#000'; h.fillRect(0, 0, S, S);
    h.filter = 'blur(' + Math.round(px * 0.9) + 'px)';
    h.fillStyle = '#0f0';
    for (const c of cells) h.fillRect((c.x * T - T / 2 - 0.5) * px + S / 2, (c.z * T - T / 2 - 0.5) * px + S / 2, (T + 1.0) * px, (T + 1.0) * px);
    g.globalCompositeOperation = 'source-over';
    g.drawImage(halo, 0, 0);
    // hard mask (R channel) slightly inset so floats show at the edges
    g.globalCompositeOperation = 'lighter';
    g.fillStyle = '#f00';
    const ins = -0.02;
    for (const c of cells) g.fillRect((c.x * T - T / 2 + ins) * px + S / 2, (c.z * T - T / 2 + ins) * px + S / 2, (T - ins * 2) * px, (T - ins * 2) * px);
    g.globalCompositeOperation = 'source-over';
    this.footTex.needsUpdate = true;
    this.mat.uniforms.uFootOn.value = cells.length ? 1 : 0;
  },

  setIsles(list) {
    const u = this.mat.uniforms;
    let n = 0;
    for (const is of list) { if (n >= 4) break; u.uIsles.value[n].set(is.pos.x, is.pos.z, is.shoreR, is.shelfR); n++; }
    u.uIsleCount.value = n;
  },

  splash(p, power = 1, sound = true) {
    particles.spray(p, power);
    this.addFoam(p.x, p.z, 0.8 + power, 0.7);
    this.ring(p.x, p.z, 2 + power * 2.5, 1.4, 0.4 + power * 0.2);
    if (sound) audio.play(power > 1.2 ? 'splash_big' : power > 0.6 ? 'splash_jump' : 'splash_small', { pos: p, vol: clamp(0.4 + power * 0.4, 0.2, 1), rate: rand(0.9, 1.1) });
  },

  update(dt, camera) {
    this.storm = env.storm;
    this.computeWaves(G.t);
    const u = this.mat.uniforms;
    const snap = 1.8;
    u.uGridOffset.value.set(Math.round(camera.position.x / snap) * snap, Math.round(camera.position.z / snap) * snap);
    this.mesh.position.set(0, 0, 0);
    u.uSunDir.value.copy(env.lightDir);
    u.uSunCol.value.copy(env.light.color);
    u.uSunI.value = env.light.intensity / 3.0;
    u.uDeep.value.copy(env.deepColor); u.uScatter.value.copy(env.scatterColor);
    u.uHorizon.value.copy(env.horizon); u.uUW.value.copy(env.uwColor);
    u.uStorm.value = env.storm; u.uNight.value = env.night; u.uFlash.value = env.flash; u.uRain.value = env.rainAmt || 0;
    u.uFogD.value = 0.00045 + env.storm * 0.0022;
    u.uEnv.value = env.envCube;
    u.uDetailOff.value.set(((this.raftWorld.x % 200) + 200) % 200, ((this.raftWorld.y % 200) + 200) % 200);
    this.abyss.position.x = camera.position.x; this.abyss.position.z = camera.position.z;
    this.abyssMat.color.copy(env.uwColor).multiplyScalar(0.3);
    const under = U.uCamUnder.value > 0.5;
    this.abyss.visible = !under; this.abyssDome.visible = under;
    if (under) { this.abyssDome.position.copy(camera.position); this.abyssDome.material.color.copy(env.uwColor).multiplyScalar(0.6); }
    this.updateWake(dt);
  }
};
