// Sky, sun/moon, clouds, stars, day-night cycle, weather (storms, rain,
// lightning), fog and image based lighting.
import * as THREE from 'three';
import { Lensflare, LensflareElement } from 'three/examples/jsm/objects/Lensflare.js';
import { G, C } from '../core/ctx.js';
import { U } from '../core/shared.js';
import { TEX, MAT } from '../core/assets.js';
import { clamp, lerp, smoothstep, rand, chance } from '../core/util.js';
import { audio } from '../core/audio.js';

const SKY_VS = /* glsl */`
varying vec3 vDir;
void main(){
  vDir = position;
  vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0);
  gl_Position = p.xyww;
}`;

const SKY_FS = /* glsl */`
uniform vec3 uSunDir; uniform vec3 uMoonDir;
uniform vec3 uZenith; uniform vec3 uHorizon; uniform vec3 uGround; uniform vec3 uSunCol; uniform vec3 uGlow;
uniform vec3 uCloudLit; uniform vec3 uCloudDark;
uniform float uTime; uniform float uCover; uniform float uStorm; uniform float uStars; uniform float uMoon; uniform float uFlash;
uniform vec2 uCloudOff; uniform sampler2D uNoise; uniform float uSunDisc;
varying vec3 vDir;
float hash13(vec3 p){ p = fract(p*0.1031); p += dot(p, p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float fbm(vec2 p){
  float f = texture2D(uNoise, p).r*0.5;
  f += texture2D(uNoise, p*2.03+0.17).g*0.25;
  f += texture2D(uNoise, p*4.07+0.41).b*0.125;
  f += texture2D(uNoise, p*8.13+0.73).r*0.0625;
  return f/0.9375;
}
void main(){
  vec3 d = normalize(vDir);
  float y = d.y; float yh = max(y, 0.0);
  vec3 col = mix(uHorizon, uZenith, pow(yh, 0.42));
  col = mix(col, uHorizon*1.06, exp(-yh*22.0)*0.55);
  float sd = max(dot(d, uSunDir), 0.0);
  col += uGlow * (pow(sd, 5.0)*0.28 + pow(sd, 40.0)*0.55 + pow(sd, 400.0)*1.5);
  col += uSunCol * smoothstep(0.99950, 0.99972, sd) * 40.0 * uSunDisc;
  if (y < 0.0) col = mix(uHorizon*0.95, uGround, smoothstep(0.0, -0.2, y));
  // stars + faint galactic band
  if (uStars > 0.001 && y > 0.0) {
    vec3 sp = d * 260.0; vec3 cell = floor(sp); float h = hash13(cell);
    vec3 f = fract(sp) - 0.5;
    float star = step(0.9962, h) * smoothstep(0.16, 0.0, length(f)) * (0.55 + 0.45*sin(uTime*2.5 + h*90.0));
    float band = pow(max(0.0, 1.0 - abs(dot(d, normalize(vec3(0.3, 0.55, 0.78))))*2.2), 2.0) * fbm(d.xz*1.6+0.3);
    col += (vec3(star)*1.6 + vec3(0.35,0.4,0.6)*band*0.12) * uStars * smoothstep(0.0, 0.12, y) * (1.0 - uCover*0.85);
  }
  float md = dot(d, uMoonDir);
  float disc = smoothstep(0.99935, 0.99955, md);
  col += vec3(0.85,0.9,1.0) * disc * 2.2 * uMoon * (1.0 - uCover*0.7);
  col += vec3(0.25,0.35,0.55) * pow(max(md,0.0), 48.0) * 0.35 * uMoon;
  // clouds
  if (y > -0.02) {
    vec2 uv = d.xz / (max(y,0.0) + 0.09) * 0.11 + uCloudOff;
    float n = fbm(uv);
    float thr = mix(0.66, 0.26, uCover);
    float dens = smoothstep(thr, thr + mix(0.22, 0.32, uStorm), n);
    float n2 = fbm(uv + uSunDir.xz * 0.018);
    float shade = clamp((n - n2) * 5.0 + 0.55, 0.0, 1.0);
    vec3 cc = mix(uCloudDark, uCloudLit, shade);
    cc += uGlow * pow(sd, 7.0) * 0.9 * (1.0 - dens*0.6);
    float fade = smoothstep(-0.02, 0.16, y);
    col = mix(col, cc, clamp(dens * fade, 0.0, 1.0) * 0.97);
  }
  col += uFlash * vec3(0.75, 0.8, 1.0) * (0.6 + 0.4*yh);
  gl_FragColor = vec4(col, 1.0);
}`;

// Palette keyframes by sun elevation (sin of elevation)
const KEYS = [
  { e: -0.45, zen: 0x040b1c, hor: 0x0f2034, glow: 0x000000, sun: 0x000000, cl: 0x17243a, cd: 0x070c16, amb: 0.22, uw: 0x041620 },
  { e: -0.14, zen: 0x0c1a38, hor: 0x2a3858, glow: 0x2a1d36, sun: 0x000000, cl: 0x2e3a58, cd: 0x10182a, amb: 0.28, uw: 0x08202c },
  { e: -0.02, zen: 0x1a2c58, hor: 0xc0623e, glow: 0xff6a2a, sun: 0xff5a1a, cl: 0xd08060, cd: 0x3a3048, amb: 0.35, uw: 0x0a2a36 },
  { e: 0.07, zen: 0x2b508c, hor: 0xeea468, glow: 0xffa860, sun: 0xffa45a, cl: 0xffd0a0, cd: 0x6a6070, amb: 0.6, uw: 0x0c3a48 },
  { e: 0.22, zen: 0x3a74bc, hor: 0xb6d0e4, glow: 0xffe2b8, sun: 0xffe6c4, cl: 0xffffff, cd: 0x9aa6b4, amb: 0.85, uw: 0x0d4a5a },
  { e: 0.6, zen: 0x2462b8, hor: 0xbcd8ee, glow: 0xfff2dc, sun: 0xfff6ea, cl: 0xffffff, cd: 0xa8b4c2, amb: 1.0, uw: 0x0e5262 }
];
const _ca = new THREE.Color(), _cb = new THREE.Color();
function samplePal(e, key, out) {
  let i = 0;
  while (i < KEYS.length - 2 && e > KEYS[i + 1].e) i++;
  const a = KEYS[i], b = KEYS[i + 1];
  const t = clamp((e - a.e) / (b.e - a.e), 0, 1);
  if (typeof a[key] === 'number' && key === 'amb') return lerp(a.amb, b.amb, t);
  _ca.setHex(a[key]); _cb.setHex(b[key]);
  return out.copy(_ca).lerp(_cb, t);
}

export const env = {
  timeOfDay: 0.3, day: 1, sunDir: new THREE.Vector3(), moonDir: new THREE.Vector3(), lightDir: new THREE.Vector3(),
  sunElev: 0, night: 0, storm: 0, stormTarget: 0, cover: 0.35, coverTarget: 0.35, windDir: new THREE.Vector2(1, 0.3).normalize(), wind: 0.4,
  weather: 'clear', weatherTimer: 600, stormWarned: false, flash: 0, nextBolt: 5,
  horizon: new THREE.Color(), zenith: new THREE.Color(), sunColor: new THREE.Color(), ambient: 1,
  uwColor: new THREE.Color(), deepColor: new THREE.Color(), scatterColor: new THREE.Color(), fogColor: new THREE.Color(),
  envTimer: 0, pmremTimer: 0, cloudOff: new THREE.Vector2(),

  init(scene, renderer) {
    this.scene = scene; this.renderer = renderer;
    this.skyMat = new THREE.ShaderMaterial({
      vertexShader: SKY_VS, fragmentShader: SKY_FS, side: THREE.BackSide, depthWrite: false, depthTest: true,
      uniforms: {
        uSunDir: { value: new THREE.Vector3() }, uMoonDir: { value: new THREE.Vector3() },
        uZenith: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() }, uGround: { value: new THREE.Color(0x0a2430) },
        uSunCol: { value: new THREE.Color() }, uGlow: { value: new THREE.Color() }, uCloudLit: { value: new THREE.Color() }, uCloudDark: { value: new THREE.Color() },
        uTime: U.uTime, uCover: { value: 0.3 }, uStorm: { value: 0 }, uStars: { value: 0 }, uMoon: { value: 0 }, uFlash: { value: 0 },
        uCloudOff: { value: this.cloudOff }, uNoise: { value: TEX.noise }, uSunDisc: { value: 1 }
      }
    });
    const geo = new THREE.SphereGeometry(10, 48, 24);
    this.sky = new THREE.Mesh(geo, this.skyMat);
    this.sky.frustumCulled = false; this.sky.renderOrder = -10;
    scene.add(this.sky);
    // environment scene for reflections / IBL
    this.envScene = new THREE.Scene();
    const envSky = new THREE.Mesh(geo, this.skyMat); envSky.frustumCulled = false;
    this.envScene.add(envSky);
    this.cubeRT = new THREE.WebGLCubeRenderTarget(G.quality === 'low' ? 64 : 128, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    this.cubeCam = new THREE.CubeCamera(0.1, 100, this.cubeRT);
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.envCube = this.cubeRT.texture;

    // Lights
    this.light = new THREE.DirectionalLight(0xffffff, 3);
    this.light.castShadow = G.quality !== 'low';
    const sm = G.quality === 'ultra' ? 4096 : G.quality === 'high' ? 2048 : 1024;
    this.light.shadow.mapSize.set(sm, sm);
    const sc = this.light.shadow.camera; sc.left = -22; sc.right = 22; sc.top = 22; sc.bottom = -22; sc.near = 1; sc.far = 200;
    this.light.shadow.bias = -0.0004; this.light.shadow.normalBias = 0.03;
    scene.add(this.light); scene.add(this.light.target);
    this.hemi = new THREE.HemisphereLight(0x9fc4e8, 0x0a2a34, 0.25);
    scene.add(this.hemi);
    scene.fog = new THREE.FogExp2(0x9fb8cc, 0.0009);

    // Lens flare on the sun
    if (false) {
      const lf = new Lensflare();
      lf.addElement(new LensflareElement(MAT.flare[0], 420, 0, new THREE.Color(1, 0.95, 0.85)));
      lf.addElement(new LensflareElement(MAT.flare[1], 140, 0.45));
      lf.addElement(new LensflareElement(MAT.flare[2], 70, 0.7));
      lf.addElement(new LensflareElement(MAT.flare[1], 220, 1.0));
      lf.addElement(new LensflareElement(MAT.flare[2], 40, 1.2));
      this.flareHolder = new THREE.PointLight(0xffffff, 0, 1);
      this.flareHolder.add(lf); this.lensflare = lf;
      scene.add(this.flareHolder);
    }
    this.initRain(scene);
    this.initBolt(scene);
    this.update(0, true);
  },

  initRain(scene) {
    const N = G.quality === 'low' ? 1500 : 4500;
    const pos = new Float32Array(N * 2 * 3), end = new Float32Array(N * 2);
    for (let i = 0; i < N; i++) {
      const x = rand(-30, 30), y = rand(0, 30), z = rand(-30, 30);
      for (let k = 0; k < 2; k++) { pos[(i * 2 + k) * 3] = x; pos[(i * 2 + k) * 3 + 1] = y; pos[(i * 2 + k) * 3 + 2] = z; end[i * 2 + k] = k; }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aEnd', new THREE.BufferAttribute(end, 1));
    this.rainMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uTime: U.uTime, uCam: { value: new THREE.Vector3() }, uWind: { value: new THREE.Vector2() }, uAlpha: { value: 0 }, uCol: { value: new THREE.Color() } },
      vertexShader: `attribute float aEnd; uniform float uTime; uniform vec3 uCam; uniform vec2 uWind; varying float vA;
        void main(){
          vec3 p = position;
          float sp = 22.0;
          p.y = mod(p.y - uTime*sp, 30.0) - 12.0;
          p.xz += uWind * (p.y) * 0.08;
          p.xz = mod(p.xz - uCam.xz + 30.0, 60.0) - 30.0;
          vec3 w = vec3(p.x + uCam.x, p.y + uCam.y, p.z + uCam.z);
          w += aEnd * vec3(uWind.x*0.05, 0.7, uWind.y*0.05);
          vA = 1.0 - aEnd*0.7;
          gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
        }`,
      fragmentShader: `uniform float uAlpha; uniform vec3 uCol; varying float vA; void main(){ gl_FragColor = vec4(uCol, uAlpha*vA); }`
    });
    this.rain = new THREE.LineSegments(g, this.rainMat);
    this.rain.frustumCulled = false; this.rain.visible = false; this.rain.renderOrder = 5;
    scene.add(this.rain);
  },

  initBolt(scene) {
    this.boltMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 6.5, 9), transparent: true, opacity: 0, depthWrite: false, fog: false });
    this.bolt = new THREE.Mesh(new THREE.BufferGeometry(), this.boltMat);
    this.bolt.frustumCulled = false; this.bolt.visible = false;
    scene.add(this.bolt);
  },

  strike(camPos) {
    const ang = rand(0, Math.PI * 2), dist = rand(260, 900);
    const x = camPos.x + Math.cos(ang) * dist, z = camPos.z + Math.sin(ang) * dist;
    const pts = []; let px = x, pz = z;
    for (let y = 420; y > -2; y -= rand(18, 40)) { pts.push(new THREE.Vector3(px, y, pz)); px += rand(-22, 22); pz += rand(-22, 22); }
    pts.push(new THREE.Vector3(px, 0, pz));
    const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.1);
    this.bolt.geometry.dispose();
    this.bolt.geometry = new THREE.TubeGeometry(curve, pts.length * 4, 1.6, 4, false);
    this.bolt.visible = true; this.boltLife = 0.28;
    this.flash = 1.0;
    audio.play('thunder', { vol: clamp(1.6 - dist / 900, 0.35, 1), delay: Math.min(2.6, dist / 343), rate: rand(0.85, 1.05) });
  },

  setWeather(kind) {
    this.weather = kind;
    if (kind === 'storm') { this.stormTarget = 1; this.coverTarget = 0.95; this.weatherTimer = rand(120, 190); G.bus.emit('weather', 'storm'); }
    else if (kind === 'cloudy') { this.stormTarget = 0.15; this.coverTarget = 0.7; this.weatherTimer = rand(180, 300); }
    else { this.stormTarget = 0; this.coverTarget = rand(0.2, 0.45); this.weatherTimer = rand(420, 720); G.bus.emit('weather', 'clear'); }
  },

  update(dt, force = false) {
    // time flows faster at night so most play happens in daylight
    const nightBoost = this.night > 0.5 ? 1.9 : 1.0;
    if (!force) {
      this.timeOfDay += dt * nightBoost / C.DAY_LENGTH;
      if (this.timeOfDay >= 1) { this.timeOfDay -= 1; this.day++; G.bus.emit('newday', this.day); }
    }
    const phi = (this.timeOfDay - 0.25) * Math.PI * 2;
    this.sunDir.set(Math.cos(phi), Math.sin(phi) * 0.86 + 0.16, 0.42).normalize();
    this.moonDir.set(-Math.cos(phi) * 0.9, -Math.sin(phi) * 0.8 + 0.3, -0.35).normalize();
    const e = this.sunDir.y; this.sunElev = e;
    this.night = 1 - smoothstep(-0.12, 0.04, e);

    // weather state machine
    if (!force) {
      this.weatherTimer -= dt;
      if (this.weather !== 'storm' && this.weatherTimer < 45 && !this.stormWarned && this.nextIsStorm) { this.stormWarned = true; G.bus.emit('storm:warning'); }
      if (this.weatherTimer <= 0) {
        if (this.weather === 'storm') this.setWeather(chance(0.5) ? 'cloudy' : 'clear');
        else if (this.nextIsStorm) { this.nextIsStorm = false; this.stormWarned = false; this.setWeather('storm'); }
        else { this.setWeather(chance(0.5) ? 'cloudy' : 'clear'); this.nextIsStorm = G.t > 300 && chance(0.55); }
      }
      this.storm += (this.stormTarget - this.storm) * Math.min(1, dt * 0.05);
      this.cover += (this.coverTarget - this.cover) * Math.min(1, dt * 0.04);
      this.wind = 0.35 + this.storm * 1.2;
      this.cloudOff.x += dt * 0.0016 * (1 + this.storm * 3) * this.windDir.x;
      this.cloudOff.y += dt * 0.0016 * (1 + this.storm * 3) * this.windDir.y;
    }

    // palette
    const st = this.storm;
    samplePal(e, 'zen', this.zenith); samplePal(e, 'hor', this.horizon);
    const glow = samplePal(e, 'glow', new THREE.Color()); const sunC = samplePal(e, 'sun', this.sunColor);
    const cl = samplePal(e, 'cl', new THREE.Color()), cd = samplePal(e, 'cd', new THREE.Color());
    const amb = samplePal(e, 'amb');
    const grey = new THREE.Color(0x4a535c).multiplyScalar(0.25 + 0.75 * (1 - this.night));
    this.zenith.lerp(grey, st * 0.85); this.horizon.lerp(grey.clone().multiplyScalar(1.25), st * 0.8);
    cl.lerp(new THREE.Color(0x6b737c).multiplyScalar(1 - this.night * 0.8), st * 0.85); cd.lerp(new THREE.Color(0x22272c).multiplyScalar(1 - this.night * 0.7), st * 0.9);
    glow.multiplyScalar(1 - st * 0.85);
    const u = this.skyMat.uniforms;
    u.uSunDir.value.copy(this.sunDir); u.uMoonDir.value.copy(this.moonDir);
    u.uZenith.value.copy(this.zenith); u.uHorizon.value.copy(this.horizon); u.uSunCol.value.copy(sunC).multiplyScalar(1.2);
    u.uGlow.value.copy(glow); u.uCloudLit.value.copy(cl); u.uCloudDark.value.copy(cd);
    u.uCover.value = this.cover; u.uStorm.value = st; u.uStars.value = this.night; u.uMoon.value = smoothstep(-0.1, 0.2, this.moonDir.y);
    u.uSunDisc.value = (1 - st) * smoothstep(-0.03, 0.01, e);
    u.uGround.value.copy(this.horizon).multiplyScalar(0.22);

    // lighting
    const sunUp = smoothstep(-0.04, 0.12, e);
    const dayI = sunUp * (3.1 - st * 2.3) * (1 - this.cover * 0.25);
    const moonI = (1 - sunUp) * (0.35 + 0.6 * smoothstep(-0.05, 0.2, this.moonDir.y)) * (1 - st * 0.5);
    if (sunUp > 0.02 || this.moonDir.y < 0.05) { this.lightDir.copy(this.sunDir); this.light.color.copy(sunC).lerp(new THREE.Color(1, 1, 1), 0.15); this.light.intensity = dayI; }
    else { this.lightDir.copy(this.moonDir); this.light.color.setRGB(0.62, 0.72, 0.95); this.light.intensity = moonI; }
    this.light.intensity += this.flash * 4;
    this.ambient = Math.max(0.12, amb * (1 - st * 0.45));
    this.scene.environmentIntensity = 0.35 + this.ambient * 0.75 + this.flash * 1.5;
    this.hemi.intensity = 0.15 + 0.55 * this.night + this.flash;
    this.hemi.color.copy(this.zenith).lerp(new THREE.Color(0.6, 0.7, 0.9), 0.4);
    U.uSunI.value = dayI / 3.1;

    // water / fog colors
    this.uwColor.setHex(KEYS[0].uw); samplePal(e, 'uw', this.uwColor);
    this.uwColor.multiplyScalar(1 - st * 0.4 + this.flash * 0.6);
    this.deepColor.copy(this.uwColor).multiplyScalar(0.55);
    this.scatterColor.setRGB(0.05, 0.42, 0.40).multiplyScalar(0.25 + 0.75 * sunUp).multiplyScalar(1 - st * 0.5);
    U.uUWColor.value.copy(this.uwColor);
    this.fogColor.copy(this.horizon);
    if (!U.uCamUnder.value) {
      this.scene.fog.color.copy(this.horizon);
      this.scene.fog.density = 0.00075 + st * 0.0042;
    }

    // rain
    const rainAmt = smoothstep(0.45, 0.85, st);
    this.rain.visible = rainAmt > 0.01;
    this.rainMat.uniforms.uAlpha.value = rainAmt * 0.32;
    this.rainMat.uniforms.uCol.value.copy(this.horizon).lerp(new THREE.Color(1, 1, 1), 0.4);
    this.rainMat.uniforms.uWind.value.set(this.windDir.x * 6, this.windDir.y * 6);
    this.rainAmt = rainAmt;

    // lightning
    if (!force) {
      if (st > 0.7) {
        this.nextBolt -= dt;
        if (this.nextBolt <= 0) { this.nextBolt = rand(3.5, 11); if (G.camera) this.strike(G.camera.position); }
      }
      if (this.flash > 0) this.flash = Math.max(0, this.flash - dt * 3.2);
      if (this.boltLife > 0) { this.boltLife -= dt; this.boltMat.opacity = Math.max(0, this.boltLife / 0.28) * (0.6 + 0.4 * Math.random()); if (this.boltLife <= 0) this.bolt.visible = false; }
    }
    u.uFlash.value = this.flash * 0.7;
  },

  // per-frame things that depend on the camera
  follow(camera, focus, dt) {
    this.sky.position.copy(camera.position);
    if (this.rain.visible) this.rainMat.uniforms.uCam.value.copy(camera.position);
    // shadow camera centred on focus, snapped to texels to avoid shimmering
    const L = this.light;
    const ts = 44 / L.shadow.mapSize.x;
    const fx = Math.round(focus.x / ts) * ts, fz = Math.round(focus.z / ts) * ts;
    L.target.position.set(fx, focus.y, fz);
    L.position.set(fx, focus.y, fz).addScaledVector(this.lightDir, 90);
    if (this.flareHolder) {
      this.flareHolder.position.copy(camera.position).addScaledVector(this.sunDir, 2000);
      this.flareHolder.visible = this.sunElev > -0.02 && this.storm < 0.6 && U.uCamUnder.value < 0.5;
    }
    // env map refresh
    this.envTimer -= dt; this.pmremTimer -= dt;
    if (this.envTimer <= 0) {
      this.envTimer = 1.2;
      this.cubeCam.position.set(0, 0, 0);
      this.cubeCam.update(this.renderer, this.envScene);
    }
    if (this.pmremTimer <= 0) {
      this.pmremTimer = 3.0;
      const rt = this.pmrem.fromCubemap(this.cubeRT.texture, this._pmremRT);
      this._pmremRT = rt;
      this.scene.environment = rt.texture;
    }
  }
};
