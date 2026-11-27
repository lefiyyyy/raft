// Lightweight CPU particle systems rendered as soft point sprites.
import * as THREE from 'three';
import { G } from '../core/ctx.js';
import { rand } from '../core/util.js';

class PointSystem {
  constructor(scene, max, additive) {
    this.max = max; this.count = 0;
    this.pos = new Float32Array(max * 3); this.vel = new Float32Array(max * 3);
    this.col = new Float32Array(max * 4); this.size = new Float32Array(max); this.life = new Float32Array(max); this.maxLife = new Float32Array(max);
    this.drag = new Float32Array(max); this.grav = new Float32Array(max); this.kind = new Uint8Array(max);
    this.geo = new THREE.BufferGeometry();
    this.aPos = new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage);
    this.aCol = new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage);
    this.aSize = new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage);
    this.geo.setAttribute('position', this.aPos); this.geo.setAttribute('aCol', this.aCol); this.geo.setAttribute('aSize', this.aSize);
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { uScale: { value: 400 }, uFogCol: { value: new THREE.Color() }, uFogD: { value: 0.001 } },
      vertexShader: `attribute vec4 aCol; attribute float aSize; uniform float uScale; varying vec4 vCol; varying float vFog;
        void main(){ vCol = aCol; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = aSize * uScale / max(0.1, -mv.z);
        vFog = 1.0 - exp(-pow(-mv.z*0.0015, 2.0)); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying vec4 vCol; varying float vFog; uniform vec3 uFogCol;
        void main(){ vec2 c = gl_PointCoord - 0.5; float d = length(c); if (d > 0.5) discard;
        float a = smoothstep(0.5, 0.15, d) * vCol.a; gl_FragColor = vec4(mix(vCol.rgb, uFogCol, vFog), a); }`
    });
    this.points = new THREE.Points(this.geo, this.mat);
    this.points.frustumCulled = false; this.points.renderOrder = 6;
    scene.add(this.points);
  }
  emit(x, y, z, vx, vy, vz, r, g, b, a, size, life, grav = 9.8, drag = 0.4, kind = 0) {
    let i = this.count;
    if (i >= this.max) { i = Math.floor(Math.random() * this.max); } else this.count++;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    this.col[i * 4] = r; this.col[i * 4 + 1] = g; this.col[i * 4 + 2] = b; this.col[i * 4 + 3] = a;
    this.size[i] = size; this.life[i] = life; this.maxLife[i] = life; this.grav[i] = grav; this.drag[i] = drag; this.kind[i] = kind;
  }
  update(dt, flow, waterH) {
    let n = this.count;
    for (let i = 0; i < n; i++) {
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        n--;
        if (i !== n) { // swap with last
          for (let k = 0; k < 3; k++) { this.pos[i * 3 + k] = this.pos[n * 3 + k]; this.vel[i * 3 + k] = this.vel[n * 3 + k]; }
          for (let k = 0; k < 4; k++) this.col[i * 4 + k] = this.col[n * 4 + k];
          this.size[i] = this.size[n]; this.life[i] = this.life[n]; this.maxLife[i] = this.maxLife[n]; this.grav[i] = this.grav[n]; this.drag[i] = this.drag[n]; this.kind[i] = this.kind[n];
        }
        i--; continue;
      }
      const d = Math.exp(-this.drag[i] * dt);
      this.vel[i * 3] *= d; this.vel[i * 3 + 2] *= d; this.vel[i * 3 + 1] = this.vel[i * 3 + 1] * d - this.grav[i] * dt;
      this.pos[i * 3] += (this.vel[i * 3] + flow.x) * dt; this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt; this.pos[i * 3 + 2] += (this.vel[i * 3 + 2] + flow.y) * dt;
      const k = this.kind[i];
      if (k === 1 && waterH) { // droplets die when they hit water
        if (this.pos[i * 3 + 1] < waterH(this.pos[i * 3], this.pos[i * 3 + 2]) - 0.05 && this.vel[i * 3 + 1] < 0) this.life[i] = Math.min(this.life[i], 0.02);
      }
      if (k === 2 && waterH) { // bubbles die at surface
        if (this.pos[i * 3 + 1] > waterH(this.pos[i * 3], this.pos[i * 3 + 2])) this.life[i] = 0.001;
      }
      const t = this.life[i] / this.maxLife[i];
      if (k === 3) this.size[i] += dt * 0.32; // mist grows (linear)
      this.col[i * 4 + 3] = Math.min(this.col[i * 4 + 3], t < 0.4 ? t / 0.4 * (k === 3 ? 0.35 : 1) : (k === 3 ? 0.35 : 1));
    }
    this.count = n;
    this.geo.setDrawRange(0, n);
    this.aPos.needsUpdate = true; this.aCol.needsUpdate = true; this.aSize.needsUpdate = true;
  }
}

export const particles = {
  init(scene) {
    this.normal = new PointSystem(scene, G.quality === 'low' ? 900 : 2400, false);
    this.glow = new PointSystem(scene, 600, true);
  },
  setScale(h, fogCol, fogD) {
    for (const s of [this.normal, this.glow]) { s.mat.uniforms.uScale.value = h * 0.6; s.mat.uniforms.uFogCol.value.copy(fogCol); }
  },
  update(dt, flow, waterH) { this.normal.update(dt, flow, waterH); this.glow.update(dt, flow, waterH); },

  spray(p, power = 1, col) {
    const n = Math.floor(18 * power + 6);
    const c = col || [0.92, 0.96, 1.0];
    for (let i = 0; i < n; i++) {
      const a = rand(0, Math.PI * 2), s = rand(0.6, 2.8) * power;
      this.normal.emit(p.x + rand(-0.2, 0.2) * power, p.y + 0.05, p.z + rand(-0.2, 0.2) * power, Math.cos(a) * s, rand(2, 5.5) * Math.sqrt(power), Math.sin(a) * s,
        c[0], c[1], c[2], 0.85, rand(0.05, 0.13) * (0.7 + power * 0.4), rand(0.6, 1.3), 9.8, 0.3, 1);
    }
    const m = Math.floor(5 * power + 2);
    for (let i = 0; i < m; i++) {
      this.normal.emit(p.x + rand(-0.5, 0.5) * power, p.y + rand(0, 0.4), p.z + rand(-0.5, 0.5) * power, rand(-0.4, 0.4), rand(0.3, 1.2), rand(-0.4, 0.4),
        0.95, 0.97, 1, 0.35, rand(0.5, 1.1) * power, rand(0.9, 1.7), -0.2, 1.2, 3);
    }
  },
  splinters(p, n = 14, col = [0.45, 0.32, 0.2]) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, Math.PI * 2), s = rand(1, 4);
      this.normal.emit(p.x, p.y, p.z, Math.cos(a) * s, rand(2, 5), Math.sin(a) * s, col[0] * rand(0.8, 1.2), col[1] * rand(0.8, 1.2), col[2], 1, rand(0.04, 0.09), rand(0.6, 1.2), 12, 0.2, 1);
    }
  },
  bubbles(p, n = 8) {
    for (let i = 0; i < n; i++) this.normal.emit(p.x + rand(-0.15, 0.15), p.y, p.z + rand(-0.15, 0.15), rand(-0.2, 0.2), rand(0.6, 1.6), rand(-0.2, 0.2), 0.8, 0.95, 1, 0.55, rand(0.03, 0.07), rand(1.5, 3), -1.2, 1.5, 2);
  },
  sparks(p, n = 6) {
    for (let i = 0; i < n; i++) this.glow.emit(p.x + rand(-0.1, 0.1), p.y, p.z + rand(-0.1, 0.1), rand(-0.3, 0.3), rand(0.8, 2), rand(-0.3, 0.3), 1.0, 0.55, 0.18, 1, rand(0.03, 0.06), rand(0.5, 1.2), -0.5, 0.8, 0);
  },
  smoke(p, col = [0.55, 0.55, 0.55], a = 0.3) {
    this.normal.emit(p.x + rand(-0.1, 0.1), p.y, p.z + rand(-0.1, 0.1), rand(-0.2, 0.2), rand(0.6, 1.2), rand(-0.2, 0.2), col[0], col[1], col[2], a, rand(0.25, 0.45), rand(2, 3.5), -0.15, 0.4, 3);
  },
  glowDot(p, col, size, life, vy = 0.2) {
    this.glow.emit(p.x, p.y, p.z, rand(-0.1, 0.1), vy, rand(-0.1, 0.1), col[0], col[1], col[2], 1, size, life, 0, 0.5, 0);
  }
};
