// "Gnash" – a procedurally modelled, vertex-animated great shark with a full
// behaviour set: circling with its fin above the water, stalking swimmers,
// biting the raft, breaching, retreating, dying, and coming back bigger.
import * as THREE from 'three';
import { G, C } from '../core/ctx.js';
import { MAT } from '../core/assets.js';
import { U, WAVE_GLSL } from '../core/shared.js';
import { raft } from './raft.js';
import { ocean } from '../world/ocean.js';
import { particles } from '../world/particles.js';
import { env } from '../world/env.js';
import { audio } from '../core/audio.js';
import { clamp, lerp, rand, chance, wrapAngle, angleDiff, smoothstep } from '../core/util.js';

// ---------- body profile (fractions of length) ----------
const PROF = [ // s, halfWidth, halfHeight, yCenter
  [0.0, 0.0, 0.0, -0.01], [0.02, 0.025, 0.022, -0.008], [0.06, 0.05, 0.05, -0.004], [0.12, 0.074, 0.075, 0.0], [0.2, 0.088, 0.095, 0.004],
  [0.3, 0.096, 0.105, 0.006], [0.42, 0.092, 0.1, 0.006], [0.55, 0.076, 0.082, 0.004], [0.68, 0.053, 0.058, 0.002], [0.8, 0.032, 0.036, 0.0],
  [0.9, 0.02, 0.026, 0.0], [1.0, 0.012, 0.022, 0.002]
];
function prof(s) {
  for (let i = 0; i < PROF.length - 1; i++) {
    const a = PROF[i], b = PROF[i + 1];
    if (s <= b[0]) { const t = (s - a[0]) / (b[0] - a[0]); const k = t * t * (3 - 2 * t); return [lerp(a[1], b[1], k), lerp(a[2], b[2], k), lerp(a[3], b[3], k)]; }
  }
  const l = PROF[PROF.length - 1]; return [l[1], l[2], l[3]];
}

function bodyGeo() {
  const NS = 48, NA = 24;
  const pos = [], uv = [], aS = [], aJ = [], idx = [];
  for (let i = 0; i <= NS; i++) {
    const s = Math.pow(i / NS, 1.15);
    const [w, h, yc] = prof(s);
    for (let j = 0; j <= NA; j++) {
      const a = (j / NA) * Math.PI * 2;
      const c = Math.cos(a), sn = Math.sin(a);
      const hh = c > 0 ? h : h * 0.82;
      // snout: slightly flattened, sharper top ridge
      const x = w * sn * (c < 0 ? 1.04 : 1), y = yc + hh * c;
      pos.push(x, y, 0.5 - s);
      uv.push(s, j / NA);
      aS.push(s);
      aJ.push(s < 0.15 && c < -0.25 ? 1 : 0);
    }
  }
  for (let i = 0; i < NS; i++) for (let j = 0; j < NA; j++) {
    const a = i * (NA + 1) + j, b = a + NA + 1;
    idx.push(a, b, a + 1, a + 1, b, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aS', new THREE.Float32BufferAttribute(aS, 1));
  g.setAttribute('aJaw', new THREE.Float32BufferAttribute(aJ, 1));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

function finGeo(pts, thick) {
  const sh = new THREE.Shape(); sh.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) sh.lineTo(pts[i][0], pts[i][1]);
  const g = new THREE.ExtrudeGeometry(sh, { depth: thick, bevelEnabled: true, bevelThickness: thick * 0.4, bevelSize: thick * 0.5, bevelSegments: 1, curveSegments: 4, steps: 1 });
  g.translate(0, 0, -thick / 2);
  return g;
}
function withS(g, jaw = 0) {
  const p = g.attributes.position; const s = new Float32Array(p.count), j = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) { s[i] = clamp(0.5 - p.getZ(i), -0.1, 1.3); j[i] = jaw; }
  g.setAttribute('aS', new THREE.BufferAttribute(s, 1)); g.setAttribute('aJaw', new THREE.BufferAttribute(j, 1));
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(p.count * 2), 2));
  return g;
}

const DEFORM = /* glsl */`
  float sS = aS;
  float ampS = uAmp * (0.12 + 0.88 * clamp(sS, 0.0, 1.25) * clamp(sS, 0.0, 1.25));
  float lat = sin(uSwimT - sS * 5.2) * ampS + uBend * (sS - 0.25) * (sS - 0.25) * 1.4 * step(0.0, sS);
  if (aJaw > 0.5) {
    vec3 hp = vec3(0.0, uHinge.x, uHinge.y);
    vec3 q = transformed - hp;
    float ca = cos(uMouth), sa = sin(uMouth);
    q = vec3(q.x, q.y*ca - q.z*sa, q.y*sa + q.z*ca);
    transformed = q + hp;
  }
  transformed.x += lat;
`;

function sharkMaterial(base, uni) {
  const m = base;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uni, { uWaveA: U.uWaveA, uWaveB: U.uWaveB, uWaveCount: U.uWaveCount, uUWColor: U.uUWColor, uUWDensity: U.uUWDensity, uCamUnder: U.uCamUnder });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aS; attribute float aJaw; uniform float uSwimT; uniform float uAmp; uniform float uBend; uniform float uMouth; uniform vec2 uHinge;\n' + WAVE_GLSL + '\nvarying vec3 vUWPos; varying float vUWWaterY;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + DEFORM)
      .replace('#include <project_vertex>', '#include <project_vertex>\n vec4 uwWP = modelMatrix * vec4(transformed,1.0); vUWPos = uwWP.xyz; vUWWaterY = waveHeight(uwWP.xz);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vUWPos; varying float vUWWaterY; uniform vec3 uUWColor; uniform float uUWDensity; uniform float uCamUnder;')
      .replace('#include <fog_fragment>', `{ float d = vUWWaterY - vUWPos.y; if (d > 0.0 && uCamUnder < 0.5) gl_FragColor.rgb = mix(gl_FragColor.rgb, uUWColor, 1.0 - exp(-d*0.3)); }\n#include <fog_fragment>`);
  };
  m.customProgramCacheKey = () => 'shark' + (m.map ? 1 : 0) + m.color.getHex();
  return m;
}
function depthMaterial(uni) {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uni);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aS; attribute float aJaw; uniform float uSwimT; uniform float uAmp; uniform float uBend; uniform float uMouth; uniform vec2 uHinge;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + DEFORM);
  };
  return m;
}

function buildSharkMesh() {
  const uni = { uSwimT: { value: 0 }, uAmp: { value: 0.05 }, uBend: { value: 0 }, uMouth: { value: 0 }, uHinge: { value: new THREE.Vector2(-0.02, 0.36) } };
  const skin = sharkMaterial(MAT.shark.clone(), uni);
  skin.map = MAT.sharkTex; skin.emissiveMap = MAT.sharkEmissive;
  const finMat = sharkMaterial(new THREE.MeshStandardMaterial({ color: 0x4a565e, roughness: 0.6 }), uni);
  const toothMat = sharkMaterial(new THREE.MeshStandardMaterial({ color: 0xf1ece0, roughness: 0.3 }), uni);
  const mouthMat = sharkMaterial(new THREE.MeshStandardMaterial({ color: 0x3a1418, roughness: 0.8 }), uni);
  const eyeMat = sharkMaterial(new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 0.05, emissive: new THREE.Color(0, 0, 0) }), uni);
  const depth = depthMaterial(uni);
  const root = new THREE.Group();
  const add = (g, m, shadow = true) => { const o = new THREE.Mesh(g, m); o.castShadow = shadow; o.receiveShadow = true; o.customDepthMaterial = depth; o.frustumCulled = false; root.add(o); return o; };
  add(withS(bodyGeo()), skin);
  // dorsal fin (s .3 -> .46)
  const dor = finGeo([[0, 0], [0.04, 0.09], [0.1, 0.165], [0.125, 0.17], [0.12, 0.13], [0.135, 0.06], [0.17, 0.0]], 0.012);
  dor.scale(1.12, 1.22, 1); dor.rotateY(Math.PI / 2); dor.translate(0, 0.095, 0.5 - 0.29); add(withS(dor), finMat);
  // second dorsal + anal
  const d2 = finGeo([[0, 0], [0.02, 0.03], [0.035, 0.035], [0.04, 0.0]], 0.006); d2.rotateY(Math.PI / 2); d2.translate(0, 0.05, 0.5 - 0.74); add(withS(d2), finMat);
  const an = finGeo([[0, 0], [0.02, -0.028], [0.035, -0.03], [0.04, 0.0]], 0.006); an.rotateY(Math.PI / 2); an.translate(0, -0.04, 0.5 - 0.75); add(withS(an), finMat);
  // pectorals
  for (const side of [-1, 1]) {
    const p = finGeo([[0, 0], [0.13, -0.035], [0.2, -0.06], [0.19, -0.04], [0.09, 0.02], [0.05, 0.03]], 0.01);
    p.rotateX(Math.PI / 2); p.rotateY(side > 0 ? -Math.PI / 2 - 0.55 : Math.PI / 2 + 0.55 - Math.PI);
    p.rotateZ(side * -0.45);
    p.translate(side * 0.07, -0.06, 0.5 - 0.27); add(withS(p), finMat);
    const pv = finGeo([[0, 0], [0.04, -0.02], [0.06, -0.02], [0.04, 0.01]], 0.006); pv.rotateX(Math.PI / 2); pv.rotateY(side > 0 ? -Math.PI / 2 - 0.6 : Math.PI / 2 + 0.6 - Math.PI); pv.rotateZ(side * -0.5);
    pv.translate(side * 0.035, -0.035, 0.5 - 0.66); add(withS(pv), finMat);
  }
  // caudal fin (heterocercal crescent)
  const cf = finGeo([[0, 0.01], [0.05, 0.08], [0.14, 0.21], [0.16, 0.22], [0.11, 0.1], [0.08, 0.02], [0.1, -0.06], [0.13, -0.13], [0.115, -0.135], [0.05, -0.05], [0, -0.01]], 0.01);
  cf.rotateY(Math.PI / 2); cf.translate(0, 0.0, 0.5 - 0.97); add(withS(cf), finMat);
  // eyes
  for (const side of [-1, 1]) { const e = new THREE.SphereGeometry(0.0085, 8, 6); e.scale(0.6, 1, 1.15); e.translate(side * 0.064, 0.006, 0.5 - 0.1); add(withS(e), eyeMat, false); }
  // mouth interior and teeth
  const mi = new THREE.SphereGeometry(0.05, 12, 8, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5); mi.scale(1.1, 0.6, 1.6); mi.translate(0, -0.02, 0.5 - 0.09);
  add(withS(mi), mouthMat, false);
  const tu = [], tl = [];
  for (let i = 0; i < 13; i++) {
    const t = (i / 12) * 2 - 1; const ang = t * 1.25;
    const x = Math.sin(ang) * 0.05, z = 0.5 - 0.035 - (1 - Math.cos(ang)) * 0.05;
    const up = new THREE.ConeGeometry(0.0055, 0.018, 3); up.rotateX(Math.PI); up.translate(x, -0.03, z); tu.push(up);
    const lo = new THREE.ConeGeometry(0.0045, 0.014, 3); lo.translate(x * 0.92, -0.045, z - 0.005); tl.push(lo);
  }
  const teeth = [];
  for (const g of tu) teeth.push(add(withS(g), toothMat, false));
  for (const g of tl) teeth.push(add(withS(g, 1), toothMat, false));
  teeth.push(root.children[root.children.length - tu.length - tl.length - 1]);
  return { root, uni, skin, eyeMat, teeth };
}

const TIERS = [
  { name: 'Reef Shark', len: 4.0, hp: 110, dmg: 16, bite: 9, speed: 1.0 },
  { name: 'Grey Hunter', len: 4.9, hp: 170, dmg: 22, bite: 12, speed: 1.08 },
  { name: 'Gnash', len: 5.9, hp: 260, dmg: 28, bite: 15, speed: 1.15, glow: true },
  { name: 'Gnash, Unbroken', len: 6.6, hp: 340, dmg: 32, bite: 18, speed: 1.2, glow: true },
  { name: 'Gnash the Elder', len: 8.2, hp: 620, dmg: 38, bite: 22, speed: 1.22, glow: true, boss: true }
];

const _v = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion();

export const shark = {
  alive: false, state: 'none', tier: 0, hp: 100, pos: new THREE.Vector3(30, -2, 0), yaw: 0, pitch: 0, roll: 0, speed: 3,
  timer: 0, respawnT: 30, threat: 0, swimT: 0, mouth: 0, attackCount: 0, scare: 0, circleDir: 1, finWake: 0,

  init(scene) {
    const m = buildSharkMesh();
    this.obj = m.root; this.uni = m.uni; this.skin = m.skin; this.eyeMat = m.eyeMat; this.teeth = m.teeth;
    this.obj.visible = false;
    scene.add(this.obj);
  },

  get def() { return TIERS[Math.min(this.tier, TIERS.length - 1)]; },
  diffMul() { return G.settings.difficulty === 'easy' ? 0.6 : G.settings.difficulty === 'hard' ? 1.35 : 1; },

  spawn(tier = this.tier, boss = false) {
    this.tier = boss ? 4 : Math.min(tier, 3);
    const d = this.def;
    this.len = d.len; this.obj.scale.setScalar(d.len);
    this.hp = this.maxHp = Math.round(d.hp * (G.settings.difficulty === 'hard' ? 1.2 : 1));
    this.alive = true; this.state = 'roam'; this.timer = rand(25, 40) / this.diffMul();
    const a = rand(0, Math.PI * 2);
    this.pos.set(Math.cos(a) * 40, -3, Math.sin(a) * 40); this.yaw = a + Math.PI;
    this.obj.visible = true; this.circleDir = chance(0.5) ? 1 : -1;
    this.boss = !!boss;
    G.bus.emit('shark:spawn', this.tier);
  },

  // ---------- helpers ----------
  forward(out) { return out.set(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch)); },
  headPos(out) { this.forward(out); return out.multiplyScalar(this.len * 0.42).add(this.pos); },
  steer(tx, ty, tz, dt, turnRate = 1.4) {
    const dx = tx - this.pos.x, dz = tz - this.pos.z;
    const want = Math.atan2(dx, dz);
    const d = angleDiff(this.yaw, want);
    const t = clamp(d, -turnRate * dt, turnRate * dt);
    this.yaw = wrapAngle(this.yaw + t);
    this.bendTarget = clamp(-d * 0.9, -0.5, 0.5);
    const dist = Math.hypot(dx, dz);
    const wantPitch = clamp(Math.atan2(ty - this.pos.y, Math.max(dist, 2)), -0.6, 0.6);
    this.pitch += (wantPitch - this.pitch) * Math.min(1, dt * 1.6);
    return dist;
  },
  move(dt, speed) {
    this.speed += (speed - this.speed) * Math.min(1, dt * 1.5);
    this.forward(_v);
    this.pos.addScaledVector(_v, this.speed * dt);
  },
  surfaceDepth() { return -0.105 * this.len - 0.06; }, // body centre depth that keeps the fin above water
  playerTarget() {
    const p = G.player;
    if (!p || p.mode !== 'swim' || p.dead) return null;
    return _b.set(p.world.x, p.world.y + 1.0, p.world.z);
  },

  // ---------- damage ----------
  hit(dmg, from) {
    if (!this.alive || this.state === 'dead') return false;
    const crit = Math.random() < 0.15;
    if (crit) dmg *= 1.6;
    this.hp -= dmg; this.scare += dmg; this.flinch = 0.5;
    G.hitstop = crit ? 0.09 : 0.05;
    G.bus.emit('shark:dmg', dmg, this.headPos(new THREE.Vector3()).setY(Math.max(this.pos.y + 0.6, 0.4)), crit);
    particles.bubbles(_v.copy(this.pos).setY(Math.min(this.pos.y + 0.5, 0)), 10);
    for (let i = 0; i < 6; i++) particles.normal.emit(this.pos.x + rand(-0.4, 0.4), this.pos.y + 0.3, this.pos.z + rand(-0.4, 0.4), rand(-0.3, 0.3), rand(0, 0.4), rand(-0.3, 0.3), 0.22, 0.1, 0.1, 0.5, rand(0.3, 0.6), rand(1.5, 2.5), 0, 1.2, 3);
    audio.play(['woodhit1', 'thud'], { pos: this.pos, vol: 0.8, rate: 0.7 });
    audio.play(['growl1', 'growl2'], { pos: this.pos, vol: 0.55, rate: 1.15 });
    G.bus.emit('shark:hit', dmg);
    if (this.hp <= 0) { this.die(); return true; }
    if (this.state === 'biteRaft' && this.scare >= 24) this.flee();
    else if (this.state === 'charge' || this.state === 'stalk') { if (this.scare > 30) this.flee(); }
    return false;
  },
  flee() { this.state = 'retreat'; this.timer = rand(14, 22); this.scare = 0; this.mouth = 0; audio.play('splash_jump', { pos: this.pos, vol: 0.6 }); G.bus.emit('shark:flee'); },
  die() {
    G.slowmo = 1.4;
    this.state = 'dead'; this.timer = 120; this.harvested = false; this.mouth = 0.2;
    audio.play('splash_big', { pos: this.pos, vol: 1 });
    G.bus.emit('shark:killed', this.tier, this.boss);
    this.respawnT = (G.settings.difficulty === 'hard' ? 110 : 170) + (this.boss ? 90 : 0);
    if (this.boss) { this.boss = false; this.tier = 3; }
  },
  harvest() {
    if (this.state !== 'dead' || this.harvested) return null;
    this.harvested = true; this.timer = Math.min(this.timer, 6);
    const n = 3 + this.tier;
    const loot = { shark_meat: n, tooth: 2 + this.tier };
    if (this.tier >= 2) loot.trophy = 1;
    if (this.boss) { loot.circuit = 2; loot.trophy = 1; }
    return loot;
  },

  // ---------- AI ----------
  update(dt) {
    if (!this.alive) {
      if (G.settings.difficulty !== 'peaceful' && G.started) {
        this.respawnT -= dt;
        if (this.respawnT <= 0) this.spawn(this.tier + (G.state.sharkKills > 0 ? 1 : 0));
        if (this.respawnT > 0 && this.respawnT < 20 && !this.warned) { this.warned = true; G.bus.emit('shark:incoming'); }
      }
      this.threat = 0; return;
    }
    this.warned = false;
    const def = this.def, mul = this.diffMul();
    const sp = def.speed;
    this.timer -= dt;
    if (this.flinch > 0) this.flinch -= dt;
    const surf = ocean.heightAt(this.pos.x, this.pos.z);
    const rc = raft.center; const raftR = raft.radius || 2;
    let threat = 0.12;
    this.bendTarget = 0;
    const baitT = G.bait && G.bait.active ? G.bait.pos : null;

    switch (this.state) {
      case 'roam': {
        if (baitT) { this.state = 'bait'; break; }
        if (G.state.boostT && G.state.boostT.repel > 0) this.timer = Math.max(this.timer, 4);
        const R = raftR + 9 + Math.sin(G.t * 0.1) * 2;
        const ang = Math.atan2(this.pos.z - rc.y, this.pos.x - rc.x) + this.circleDir * 0.35;
        const tx = rc.x + Math.cos(ang) * R, tz = rc.y + Math.sin(ang) * R;
        this.steer(tx, surf + this.surfaceDepth(), tz, dt, 0.9);
        this.move(dt, 3.4 * sp);
        if (this.timer <= 0) {
          const pt = this.playerTarget();
          if (pt && pt.distanceTo(this.pos) < 60) { this.state = 'stalk'; this.timer = rand(5, 9); audio.play('growl1', { pos: this.pos, vol: 0.7 }); }
          else if (G.settings.difficulty !== 'peaceful' && raft.cells.size > 0 && chance(0.85)) {
            const outer = raft.outerCells();
            this.target = outer[Math.floor(Math.random() * outer.length)];
            this.state = 'approach'; this.timer = 25;
            audio.play(['growl1', 'growl2'], { pos: this.pos, vol: 0.6 });
          } else this.timer = rand(15, 25);
          if (chance(0.22 * mul) && G.player && G.player.world.distanceTo(this.pos) < 40) { this.state = 'breachPrep'; this.timer = 4; }
        }
        // a swimmer nearby always draws attention quickly
        if (this.playerTarget() && this.timer > 6 / mul) this.timer = 6 / mul;
        break;
      }
      case 'stalk': {
        if (G.state.boostT && G.state.boostT.repel > 0) { this.flee(); break; }
        const pt = this.playerTarget(); if (!pt) { this.state = 'roam'; this.timer = rand(10, 18) / mul; break; }
        threat = 0.75;
        const R = 6 + this.timer * 0.6;
        const ang = Math.atan2(this.pos.z - pt.z, this.pos.x - pt.x) + this.circleDir * 0.5;
        this.steer(pt.x + Math.cos(ang) * R, Math.min(pt.y - 0.5, surf + this.surfaceDepth()), pt.z + Math.sin(ang) * R, dt, 1.4);
        this.move(dt, 4.2 * sp);
        if (this.timer <= 0) { this.state = 'charge'; this.timer = 6; audio.play('growl2', { pos: this.pos, vol: 0.9 }); }
        break;
      }
      case 'charge': {
        const pt = this.playerTarget(); if (!pt) { this.state = 'roam'; this.timer = rand(10, 18) / mul; break; }
        threat = 1;
        this.steer(pt.x, pt.y - 0.4, pt.z, dt, 2.6);
        this.move(dt, 8.5 * sp);
        this.mouth = Math.min(0.55, this.mouth + dt * 1.2);
        this.headPos(_a);
        if (_a.distanceTo(pt) < 1.4 + this.len * 0.05) {
          G.player.damage(def.dmg * mul, 'shark');
          audio.play('bite', { pos: _a, vol: 1 });
          G.bus.emit('shark:bitPlayer');
          this.mouth = 0; this.state = 'retreat'; this.timer = rand(6, 10);
          particles.bubbles(_a, 16);
        }
        if (this.timer <= 0) { this.state = 'retreat'; this.timer = 5; }
        break;
      }
      case 'approach': {
        if (G.state.boostT && G.state.boostT.repel > 0) { this.flee(); break; }
        if (!this.target || !raft.cells.has(this.target.x + ',' + this.target.z)) { this.state = 'roam'; this.timer = 5; break; }
        threat = 0.7;
        const c = this.target;
        // outward direction for this cell
        let ox = c.x * C.TILE - rc.x, oz = c.z * C.TILE - rc.y; const ol = Math.hypot(ox, oz) || 1; ox /= ol; oz /= ol;
        const ex = c.x * C.TILE + ox * (C.TILE * 0.5 + this.len * 0.42), ez = c.z * C.TILE + oz * (C.TILE * 0.5 + this.len * 0.42);
        _v.set(ex, 0, ez); raft.toWorld(_v);
        const d = this.steer(_v.x, surf + this.surfaceDepth() * 0.9, _v.z, dt, 1.6);
        this.move(dt, (d > 8 ? 5.5 : 3) * sp);
        if (d < 1.6) { this.state = 'biteRaft'; this.timer = rand(14, 19); this.biteT = 0.8; this.scare = 0; this.attackCount++; G.bus.emit('shark:attackRaft'); }
        if (this.timer <= 0) { this.state = 'roam'; this.timer = 8; }
        break;
      }
      case 'biteRaft': {
        if (!this.target || !raft.cells.has(this.target.x + ',' + this.target.z)) { this.state = 'retreat'; this.timer = 10; break; }
        threat = 1;
        const c = this.target;
        _v.set(c.x * C.TILE, 0, c.z * C.TILE); raft.toWorld(_v);
        let ox = c.x * C.TILE - rc.x, oz = c.z * C.TILE - rc.y; const ol = Math.hypot(ox, oz) || 1; ox /= ol; oz /= ol;
        const hold = C.TILE * 0.5 + this.len * 0.4;
        const tx = _v.x + ox * hold, tz = _v.z + oz * hold;
        this.pos.x += (tx - this.pos.x) * Math.min(1, dt * 3); this.pos.z += (tz - this.pos.z) * Math.min(1, dt * 3);
        this.pos.y += (surf - 0.3 - this.pos.y) * Math.min(1, dt * 2);
        const want = Math.atan2(-ox, -oz);
        this.yaw = wrapAngle(this.yaw + angleDiff(this.yaw, want) * Math.min(1, dt * 4) + Math.sin(G.t * 9) * 0.03);
        this.pitch += (0.12 - this.pitch) * Math.min(1, dt * 3);
        this.biteT -= dt;
        this.mouth = this.biteT > 0.5 ? Math.min(0.65, this.mouth + dt * 2.2) : Math.max(0, this.mouth - dt * 5);
        if (this.biteT <= 0) {
          this.biteT = 2.3 / sp;
          const core = raft.cells.size <= 4;
          if (core && c.hp <= 30) { this.flee(); break; }
          const amount = def.bite * mul * (core ? 0.6 : 1);
          audio.play('bite', { pos: this.pos, vol: 1 }); audio.play(['woodhit1', 'woodhit2'], { pos: this.pos, vol: 0.8, rate: 0.8 });
          ocean.splash(_a.copy(this.pos).setY(surf), 0.9, false);
          raft.damageCell(c, core ? Math.min(amount, c.hp - 25) : amount);
          G.bus.emit('shark:bite');
        }
        this.swimT += dt * 6;
        if (this.timer <= 0) this.flee();
        break;
      }
      case 'retreat': {
        threat = 0.3;
        _v.set(this.pos.x - rc.x, 0, this.pos.z - rc.y).normalize();
        this.steer(this.pos.x + _v.x * 30, surf - 3.5, this.pos.z + _v.z * 30, dt, 1.2);
        this.move(dt, 5 * sp);
        this.mouth = Math.max(0, this.mouth - dt * 2);
        if (this.timer <= 0) { this.state = 'roam'; this.timer = rand(28, 50) / mul; }
        break;
      }
      case 'bait': {
        if (!baitT) { this.state = 'roam'; this.timer = 10; break; }
        threat = 0.2;
        const d = this.steer(baitT.x, baitT.y - 0.3, baitT.z, dt, 2);
        this.move(dt, d > 3 ? 5 : 1.2);
        if (d < 2.5) { this.mouth = 0.3 + Math.sin(G.t * 8) * 0.25; if (Math.random() < dt * 1.5) { audio.play('bite', { pos: this.pos, vol: 0.5 }); particles.bubbles(this.pos, 6); } }
        break;
      }
      case 'breachPrep': {
        // dive deep beside the raft then explode upward
        threat = 0.8;
        const pp = G.player.world;
        const ang = Math.atan2(this.pos.z - pp.z, this.pos.x - pp.x);
        const R = 9;
        const d = this.steer(pp.x + Math.cos(ang) * R, -7, pp.z + Math.sin(ang) * R, dt, 1.8);
        this.move(dt, 5);
        if (this.timer <= 0 || (d < 3 && this.pos.y < -5)) {
          this.state = 'breach'; this.bv = new THREE.Vector3(); this.forward(this.bv);
          this.bv.y = 0; this.bv.normalize().multiplyScalar(4.5); this.bv.y = 12.5;
          this.breachExit = false; audio.play('growl2', { pos: this.pos, vol: 1 });
        }
        break;
      }
      case 'breach': {
        threat = 1;
        this.bv.y -= 16 * dt;
        this.pos.addScaledVector(this.bv, dt);
        this.pitch = Math.atan2(this.bv.y, Math.hypot(this.bv.x, this.bv.z));
        this.yaw = Math.atan2(this.bv.x, this.bv.z);
        this.roll += dt * 2.2;
        this.mouth = 0.5;
        if (!this.breachExit && this.pos.y > surf) { this.breachExit = true; ocean.splash(_a.copy(this.pos).setY(surf), 2.4); G.camShake = Math.max(G.camShake || 0, 0.5); G.bus.emit('shark:breach'); }
        if (this.breachExit && this.pos.y < surf - 0.5 && this.bv.y < 0) {
          ocean.splash(_a.copy(this.pos).setY(surf), 3.0); audio.play('splash_big', { pos: _a, vol: 1, rate: 0.8 });
          // belly-flop hurts swimmers
          if (G.player.mode === 'swim' && G.player.world.distanceTo(this.pos) < 4) G.player.damage(def.dmg * 0.6 * mul, 'shark');
          this.state = 'retreat'; this.timer = rand(8, 12); this.roll = 0;
        }
        break;
      }
      case 'show': { this.swimT += 0; break; }
      case 'dead': {
        threat = 0;
        this.pos.y += (surf - 0.1 - this.pos.y) * Math.min(1, dt * 0.8);
        this.pos.x += G.flow.x * dt * 0.6; this.pos.z += G.flow.y * dt * 0.6;
        this.roll += (Math.PI - this.roll) * Math.min(1, dt * 0.6);
        this.speed = 0;
        if (this.timer <= 0) {
          this.pos.y -= dt * 0.8;
          if (this.timer < -6) { this.alive = false; this.obj.visible = false; this.roll = 0; this.state = 'none'; }
        }
        break;
      }
    }
    // keep out of the raft hull and never leave the water while swimming normally
    if (this.state !== 'breach' && this.state !== 'dead') {
      _v.copy(this.pos); raft.toLocal(_v);
      const hd = raft.hullDistance(_v.x, _v.z);
      const minD = this.state === 'biteRaft' ? this.len * 0.2 : this.len * 0.35;
      if (hd < minD && this.pos.y > -2.5) { this.pos.y -= dt * 3; }
      if (this.pos.y > surf + this.surfaceDepth() + 0.1) this.pos.y = surf + this.surfaceDepth() + 0.1;
      if (this.pos.y < -30) this.pos.y = -30;
      if (this.state !== 'biteRaft') this.roll += (this.bendTarget * 0.35 - this.roll) * Math.min(1, dt * 2);
    }
    this.threat += (threat - this.threat) * Math.min(1, dt * 2);

    // ---------- animation ----------
    const swimRate = this.state === 'dead' ? 0 : 2.2 + this.speed * 0.9;
    this.swimT += dt * swimRate;
    this.uni.uSwimT.value = this.swimT;
    this.uni.uAmp.value = this.state === 'dead' ? 0 : (0.035 + Math.min(this.speed, 9) * 0.006);
    this.uni.uBend.value += ((this.bendTarget || 0) * 0.5 - this.uni.uBend.value) * Math.min(1, dt * 3);
    this.uni.uMouth.value += (this.mouth - this.uni.uMouth.value) * Math.min(1, dt * 10);
    const showTeeth = this.uni.uMouth.value > 0.12;
    if (showTeeth !== this._teethOn) { this._teethOn = showTeeth; for (const t of this.teeth) t.visible = showTeeth; }
    this.obj.position.copy(this.pos);
    this.obj.rotation.set(0, 0, 0);
    this.obj.quaternion.setFromEuler(new THREE.Euler(-this.pitch, this.yaw, this.roll, 'YXZ'));
    // bioluminescence at night + red eyes when hunting
    const glow = this.def.glow ? env.night * 1.4 : 0;
    this.skin.emissive.setRGB(0.25 * glow, 1.0 * glow, 0.85 * glow);
    const eye = this.threat > 0.7 ? 3 : 0;
    this.eyeMat.emissive.setRGB(eye, eye * 0.08, eye * 0.04);
    // fin wake & spray when the dorsal fin cuts the surface
    const finY = this.pos.y + 0.27 * this.len;
    if (this.state !== 'dead' && finY > surf - 0.05 && this.pos.y < surf) {
      this.forward(_a);
      const fx = this.pos.x + _a.x * this.len * 0.12, fz = this.pos.z + _a.z * this.len * 0.12;
      ocean.addFoam(fx, fz, 0.35 + this.speed * 0.05, 0.02 + this.speed * 0.012);
      this.finWake -= dt;
      if (this.finWake <= 0) { this.finWake = 0.22; ocean.ring(fx, fz, 1.2 + this.speed * 0.15, 1.2, 0.1); if (this.speed > 4) particles.spray(_b.set(fx, surf, fz), 0.25); }
    }
    // underwater tension loop
    const dPlayer = G.player ? G.player.world.distanceTo(this.pos) : 100;
    audio.setLoop('amb_tension', clamp((this.threat - 0.3) * 1.2, 0, 0.7) * (dPlayer < 60 ? 1 : 0.4));
    const inWater = G.player && G.player.mode === 'swim';
    audio.setLoop('heartbeat', inWater && dPlayer < 14 ? clamp(1 - dPlayer / 14, 0, 1) * 0.9 : 0, 'sfx');
  },

  // ray vs shark capsule (for spears / hooks). returns distance or -1
  rayHit(origin, dir, maxD) {
    if (!this.alive || this.state === 'none') return -1;
    this.forward(_a);
    const half = this.len * 0.42;
    const p0 = _b.copy(this.pos).addScaledVector(_a, half);
    const segDir = _a.clone().multiplyScalar(-1);
    // closest points between ray and segment (approx by sampling)
    let best = -1; const r = this.len * 0.11 + 0.35;
    for (let i = 0; i <= 8; i++) {
      const c = _v.copy(p0).addScaledVector(segDir, (i / 8) * half * 2);
      const t = clamp(_m.elements[0] * 0 + c.clone().sub(origin).dot(dir), 0, maxD);
      const q = origin.clone().addScaledVector(dir, t);
      if (q.distanceTo(c) < r && (best < 0 || t < best)) best = t;
    }
    return best;
  },

  serialize() { return { t: this.tier, k: G.state.sharkKills, r: Math.round(this.respawnT), a: this.alive && this.state !== 'dead' }; },
  load(d) {
    this.tier = d.t || 0; this.alive = false; this.obj.visible = false; this.state = 'none';
    this.respawnT = d.a ? 25 : Math.max(20, d.r || 60);
  }
};
