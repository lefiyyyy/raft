// First-person survivor: walking on the raft / islands, swimming and diving,
// vitals (health, hunger, thirst, breath) and the camera rig.
import * as THREE from 'three';
import { G, C } from '../core/ctx.js';
import { input } from '../core/input.js';
import { raft } from './raft.js';
import { ocean } from '../world/ocean.js';
import { particles } from '../world/particles.js';
import { audio } from '../core/audio.js';
import { inv } from './inventory.js';
import { clamp, damp, rand } from '../core/util.js';
import { U } from '../core/shared.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ');
const RADIUS = 0.3, HEIGHT = 1.75;

export const player = {
  pos: new THREE.Vector3(0.75, C.DECK, 0.75), // platform space (feet)
  vel: new THREE.Vector3(),
  world: new THREE.Vector3(),
  yaw: 0, pitch: -0.05,
  platform: 'raft', isle: null,
  mode: 'walk', onGround: true,
  hp: 100, maxHp: 100, food: 82, water: 78, o2: 1, maxO2: 30,
  underwater: false, inWater: false, depth: 0, bob: 0, stepPhase: 0, landT: 0,
  hurtT: 0, regenT: 0, healPool: 0, swimSnd: 0, sprinting: false, fovKick: 0,
  canClimb: false, dead: false,

  init(camera) { this.cam = camera; G.player = this; },

  reset() {
    this.platform = 'raft'; this.isle = null; this.mode = 'walk';
    const c = raft.nearestCell(0, 0) || { x: 0, z: 0 };
    this.pos.set(c.x * C.TILE, C.DECK, c.z * C.TILE); this.vel.set(0, 0, 0);
    this.dead = false;
  },

  perks() { return G.state.perks || {}; },
  hungerRate() { return (G.settings.difficulty === 'easy' ? 0.6 : G.settings.difficulty === 'hard' ? 1.25 : 1) * (this.perks().gut ? 0.85 : 1); },

  respawn(full = false) {
    this.reset();
    const bed = raft.stations.find((s) => s.id === 'hammock');
    if (bed) this.pos.set(bed.obj.position.x + 0.8, bed.obj.position.y, bed.obj.position.z);
    this.hp = full ? this.maxHp : Math.round(this.maxHp * 0.6); this.food = Math.max(this.food, 45); this.water = Math.max(this.water, 45); this.o2 = this.maxO2;
  },

  // convert platform-space pos -> world
  toWorld(p, out) {
    out.copy(p);
    if (this.platform === 'raft') raft.toWorld(out);
    else if (this.platform === 'isle' && this.isle) out.add(this.isle.pos);
    return out;
  },
  setPlatform(kind, isle, worldPos) {
    this.platform = kind; this.isle = isle || null;
    if (kind === 'raft') { this.pos.copy(worldPos); raft.toLocal(this.pos); }
    else if (kind === 'isle') this.pos.copy(worldPos).sub(isle.pos);
    else this.pos.copy(worldPos);
  },

  look(dt) {
    if (G.menuOpen) return;
    const d = input.lookDelta();
    this.yaw -= d.x; this.pitch = clamp(this.pitch - d.y, -1.52, 1.52);
  },

  update(dt, islands) {
    if (this.dead) return;
    this.look(dt);
    const mv = G.menuOpen ? { x: 0, y: 0 } : input.moveAxis();
    const sprint = !G.menuOpen && input.down('sprint');
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    const rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
    const hasFlip = inv.equipped('flippers');

    if (this.mode === 'walk') {
      const speed = (sprint ? 5.6 : 3.5) * (this.wading ? 0.6 : 1);
      this.sprinting = sprint && (mv.x || mv.y);
      let tx = (fx * mv.y + rx * mv.x) * speed, tz = (fz * mv.y + rz * mv.x) * speed;
      if (this.platform === 'raft') { // movement is in raft-local space (raft has no yaw)
      }
      const acc = this.onGround ? 14 : 3;
      this.vel.x += (tx - this.vel.x) * damp(acc, dt);
      this.vel.z += (tz - this.vel.z) * damp(acc, dt);
      this.vel.y -= 18 * dt;
      if (this.onGround && !G.menuOpen && input.hit('jump')) { this.vel.y = 5.3; this.onGround = false; }
      this.pos.x += this.vel.x * dt; this.pos.z += this.vel.z * dt; this.pos.y += this.vel.y * dt;
      let ground = null;
      if (this.platform === 'raft') {
        raft.collide(this.pos, RADIUS, this.pos.y, HEIGHT);
        const ceil = raft.ceilingAt(this.pos.x, this.pos.z, this.pos.y);
        if (this.pos.y + HEIGHT > ceil && this.vel.y > 0) { this.vel.y = 0; this.pos.y = ceil - HEIGHT; }
        ground = raft.groundAt(this.pos.x, this.pos.z, this.pos.y + 0.45, RADIUS);
        if (ground === null) {
          // stepping onto an island?
          this.toWorld(this.pos, _w);
          const ig = islands.groundAt(_w.x, _w.z);
          if (ig && ig.h > _w.y - 0.6 && ig.h < _w.y + 0.6) { this.setPlatform('isle', ig.isle, _w); return; }
        }
      } else if (this.platform === 'isle') {
        const ig = this.isle.groundLocal(this.pos.x, this.pos.z);
        this.isle.collide(this.pos, RADIUS);
        ground = ig;
        // step onto raft from island
        this.toWorld(this.pos, _w);
        _v.copy(_w); raft.toLocal(_v);
        const rg = raft.groundAt(_v.x, _v.z, _v.y + 0.5, RADIUS);
        if (rg !== null && Math.abs(rg - _v.y) < 0.7) { this.setPlatform('raft', null, _w); return; }
        const wy = ocean.heightAt(_w.x, _w.z);
        this.wading = ig !== null && ig < wy - 0.35;
        if (ig === null || ig < wy - 1.25) { this.mode = 'swim'; this.setPlatform(null, null, _w); return; }
      }
      if (ground !== null && this.pos.y <= ground + 0.02 && this.vel.y <= 0.01) {
        if (!this.onGround && this.vel.y < -6) { audio.play(['step1', 'step3'], { vol: 0.6, rate: 0.8 }); this.landT = 0.25; }
        this.pos.y = ground; this.vel.y = 0; this.onGround = true;
      } else if (ground !== null && this.pos.y < ground && this.pos.y > ground - 0.5) {
        this.pos.y = ground; this.vel.y = Math.max(0, this.vel.y); this.onGround = true;
      } else this.onGround = false;
      // head bob & footsteps
      const hs = Math.hypot(this.vel.x, this.vel.z);
      if (this.onGround && hs > 0.5) {
        const prev = this.stepPhase; this.stepPhase += dt * hs * 2.1;
        if (Math.floor(prev / Math.PI) !== Math.floor(this.stepPhase / Math.PI)) {
          if (this.platform === 'raft') audio.play(['step1', 'step2', 'step3', 'step4'], { vol: 0.32 + (sprint ? 0.1 : 0), rate: rand(0.9, 1.1) });
          else audio.play(this.wading ? ['swim1', 'swim2'] : ['step2', 'step4'], { vol: this.wading ? 0.15 : 0.12, rate: this.wading ? 1.4 : 0.7 });
        }
      }
      this.bob += ((this.onGround ? Math.sin(this.stepPhase) * Math.min(1, hs / 4) : 0) - this.bob) * damp(10, dt);
      // fell into water?
      this.toWorld(this.pos, this.world);
      const wy = ocean.heightAt(this.world.x, this.world.z);
      if (this.platform === 'raft' && ground === null && this.world.y < wy - 0.3) {
        this.mode = 'swim'; const wv = this.vel.clone(); this.setPlatform(null, null, this.world); this.vel.copy(wv); this.vel.y = Math.min(this.vel.y, -2);
        ocean.splash(_w.copy(this.world).setY(wy), 1.1); audio.play('dive', { vol: 0.6 });
      }
      if (this.platform === 'raft' && this.world.y < wy - 3) { this.mode = 'swim'; this.setPlatform(null, null, this.world); }
    } else if (this.mode === 'swim') {
      this.swim(dt, mv, fx, fz, rx, rz, hasFlip, islands, sprint);
    }
    this.toWorld(this.pos, this.world);
    this.vitals(dt);
  },

  swim(dt, mv, fx, fz, rx, rz, hasFlip, islands, sprint) {
    const p = this.pos; // world frame
    const surf = ocean.heightAt(p.x, p.z);
    const eyeY = p.y + C.EYE;
    const under = eyeY < surf - 0.1;
    const speed = (under ? 2.5 : 2.7) * (hasFlip ? 1.45 : 1) * (sprint ? 1.25 : 1) * (this.perks().swim ? 1.15 : 1);
    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    let tx, ty, tz;
    if (under) { tx = (fx * cp * mv.y + rx * mv.x) * speed; tz = (fz * cp * mv.y + rz * mv.x) * speed; ty = sp * mv.y * speed; }
    else { tx = (fx * mv.y + rx * mv.x) * speed; tz = (fz * mv.y + rz * mv.x) * speed; ty = this.pitch < -0.6 && mv.y > 0 ? sp * mv.y * speed : 0; }
    if (!G.menuOpen && input.down('jump')) ty = 2.6;
    if (!G.menuOpen && input.down('dive')) ty = -2.6;
    // buoyancy: float with eyes just above the surface when idle
    const floatY = surf - C.EYE + 0.12;
    if (ty === 0 && p.y > floatY - 1.2) ty = (floatY - p.y) * 3;
    else if (ty === 0) ty = 0.25;
    this.vel.x += (tx - this.vel.x) * damp(4, dt); this.vel.z += (tz - this.vel.z) * damp(4, dt); this.vel.y += (ty - this.vel.y) * damp(3.5, dt);
    // current: drifting swimmers fall slightly behind a moving raft
    p.x += (this.vel.x + G.flow.x * 0.25) * dt; p.y += this.vel.y * dt; p.z += (this.vel.z + G.flow.y * 0.25) * dt;
    if (p.y + C.EYE > surf + 0.25) p.y = surf + 0.25 - C.EYE;
    if (p.y < -55) p.y = -55;
    // raft hull collision
    _v.copy(p); raft.toLocal(_v);
    const hd = raft.hullDistance(_v.x, _v.z);
    if (hd < RADIUS && _v.y + HEIGHT > -0.5 && _v.y < C.DECK) {
      const c = raft.nearestCell(_v.x, _v.z);
      if (c) {
        if (_v.y + HEIGHT * 0.5 > -0.4) {
          // push out horizontally
          const dx = _v.x - c.x * C.TILE, dz = _v.z - c.z * C.TILE;
          if (Math.abs(dx) > Math.abs(dz)) _v.x = c.x * C.TILE + Math.sign(dx) * (C.TILE / 2 + RADIUS);
          else _v.z = c.z * C.TILE + Math.sign(dz) * (C.TILE / 2 + RADIUS);
        } else _v.y = Math.min(_v.y, -0.5 - HEIGHT);
        raft.toWorld(_v); p.copy(_v);
      }
    }
    this.canClimb = hd < 0.85 && !under && raft.cells.size > 0;
    if (this.canClimb && !G.menuOpen && (input.hit('jump') || input.hit('interact'))) {
      _v.copy(p); raft.toLocal(_v);
      const c = raft.nearestCell(_v.x, _v.z);
      const tx2 = clamp(_v.x, c.x * C.TILE - 0.5, c.x * C.TILE + 0.5), tz2 = clamp(_v.z, c.z * C.TILE - 0.5, c.z * C.TILE + 0.5);
      this.mode = 'walk'; this.platform = 'raft'; this.pos.set(tx2, C.DECK, tz2); this.vel.set(0, 0, 0); this.onGround = true;
      audio.play('splash_small', { vol: 0.5, rate: 0.8 }); audio.play(['step1', 'step2'], { vol: 0.5 });
      this.landT = 0.3; G.bus.emit('climbed');
      return;
    }
    // island terrain
    const ig = islands.groundAt(p.x, p.z);
    if (ig) {
      if (p.y < ig.h) p.y = ig.h;
      if (ig.h > surf - 1.15 && ig.h > p.y - 0.3) { this.mode = 'walk'; this.setPlatform('isle', ig.isle, p.set(p.x, ig.h, p.z)); this.onGround = true; return; }
    }
    // strokes + bubbles
    const sp2 = Math.hypot(this.vel.x, this.vel.z);
    this.swimSnd -= dt * (0.4 + sp2 * 0.35);
    if (this.swimSnd <= 0 && sp2 > 0.6) { this.swimSnd = 1; if (!under) { audio.play(['swim1', 'swim2'], { vol: 0.35 }); ocean.addFoam(p.x, p.z, 1.2, 0.25); } }
    if (under && Math.random() < dt * 2) particles.bubbles(_w.set(p.x, p.y + C.EYE - 0.1, p.z), 2);
    if (!under && sp2 > 0.5 && Math.random() < dt * 8) ocean.addFoam(p.x, p.z, 0.8, 0.06);
  },

  vitals(dt) {
    const hr = this.hungerRate();
    const camY = this.world.y + C.EYE;
    const surf = ocean.heightAt(this.world.x, this.world.z);
    const wasUnder = this.underwater;
    this.underwater = camY < surf - 0.05;
    this.inWater = this.mode === 'swim';
    this.depth = Math.max(0, surf - camY);
    if (this.underwater !== wasUnder) {
      if (this.underwater) { audio.play('dive', { vol: 0.35, rate: 1.2 }); }
      else { if (this.o2 < this.maxO2 * 0.6) audio.play('gasp', { vol: 0.8 }); audio.play('splash_small', { vol: 0.3, rate: 1.2 }); }
    }
    this.maxO2 = 30 * (inv.equipped('mask') ? 1.7 : 1) * (this.perks().lungs ? 1.25 : 1);
    if (this.underwater) { this.o2 -= dt; if (this.o2 <= 0) { this.o2 = 0; this.damage(dt * 12, 'drown'); } }
    else this.o2 = Math.min(this.maxO2, this.o2 + dt * 8);
    this.food = Math.max(0, this.food - dt * 0.118 * hr * (this.sprinting ? 1.4 : 1));
    this.water = Math.max(0, this.water - dt * 0.158 * hr * (this.sprinting ? 1.3 : 1));
    if (this.food <= 0) this.damage(dt * 0.9, 'starve');
    if (this.water <= 0) this.damage(dt * 1.2, 'thirst');
    if (this.healPool > 0) { const h = Math.min(this.healPool, dt * 12); this.healPool -= h; this.hp = Math.min(this.maxHp, this.hp + h); }
    this.regenT += dt;
    if (this.food > 55 && this.water > 55 && this.hp < this.maxHp && this.hurtT <= 0) this.hp = Math.min(this.maxHp, this.hp + dt * 0.45);
    if (this.hurtT > 0) this.hurtT -= dt;
    this.maxHp = 100 + (G.state.perkHP || 0);
  },

  damage(n, cause) {
    if (this.dead || G.state.god) return;
    if (cause === 'shark' && inv.equipped('vest')) n *= 0.65;
    if (cause === 'shark' && this.perks().tough) n *= 0.85;
    this.hp -= n; this.hurtT = 4;
    if (cause !== 'drown' && cause !== 'starve' && cause !== 'thirst') { G.hurtFlash = 1; G.camShake = Math.max(G.camShake || 0, n / 25); }
    if (this.hp <= 0) { this.hp = 0; this.dead = true; G.bus.emit('death', cause); }
  },

  eat(def) {
    this.food = clamp(this.food + (def.food || 0), 0, 100);
    this.water = clamp(this.water + (def.water || 0), 0, 100);
    if (def.heal) this.healPool += def.hp; else if (def.hp > 0) this.healPool += def.hp; else if (def.hp < 0) this.damage(-def.hp, 'food');
  },

  updateCamera(dt) {
    const cam = this.cam;
    this.toWorld(_v.copy(this.pos), _w);
    const eye = this.mode === 'swim' ? C.EYE : C.EYE - 0.05 + this.bob * (G.settings.headBob ? 0.045 : 0) - (this.landT > 0 ? Math.sin((0.3 - this.landT) / 0.3 * Math.PI) * 0.08 : 0);
    if (this.landT > 0) this.landT -= dt;
    if (this.platform === 'raft') {
      _v.set(this.pos.x, this.pos.y + eye, this.pos.z); raft.toWorld(_v);
      cam.position.copy(_v);
    } else cam.position.set(_w.x, _w.y + eye, _w.z);
    // rotation: yaw/pitch plus some of the raft's sway
    _e.set(this.pitch, this.yaw, 0);
    if (this.platform === 'raft' && this.mode === 'walk') { _e.x += raft.group.rotation.x * 0.35; _e.z = raft.group.rotation.z * 0.5; }
    if (this.mode === 'swim' && !this.underwater) { const s = ocean.slopeAt(_w.x, _w.z, this._sl || (this._sl = new THREE.Vector2())); _e.z = s.x * 0.25; }
    if (G.camShake > 0) { _e.x += (Math.random() - 0.5) * G.camShake * 0.03; _e.y += (Math.random() - 0.5) * G.camShake * 0.03; G.camShake = Math.max(0, G.camShake - dt * 3); }
    cam.quaternion.setFromEuler(_e);
    // FOV: sprint kick + spyglass zoom
    const base = cam.aspect >= 1 ? G.settings.fov : Math.min(100, G.settings.fov + (1 - cam.aspect) * 34);
    const target = (G.zoom ? 22 : base) + (this.sprinting ? 6 : 0);
    if (Math.abs(cam.fov - target) > 0.05) { cam.fov += (target - cam.fov) * damp(8, dt); cam.updateProjectionMatrix(); }
    U.uCamUnder.value = this.underwater ? 1 : 0;
  },

  serialize() {
    this.toWorld(this.pos, _w);
    return { p: [this.pos.x, this.pos.y, this.pos.z], pl: this.platform === 'raft' ? 'raft' : 'water', w: [_w.x, _w.y, _w.z], yaw: this.yaw, hp: this.hp, f: this.food, w2: this.water };
  },
  load(d) {
    this.hp = d.hp; this.food = d.f; this.water = d.w2; this.yaw = d.yaw || 0; this.pitch = 0;
    this.dead = false; this.mode = 'walk'; this.platform = 'raft'; this.isle = null;
    if (d.pl === 'raft' && raft.groundAt(d.p[0], d.p[2], d.p[1] + 0.5) !== null) this.pos.set(d.p[0], d.p[1], d.p[2]);
    else this.reset();
    if (this.hp <= 0) this.hp = 50;
  }
};
