// Held-item behaviours: hook, fishing rod, spears, axe, hammer/building,
// placing stations, cups, food, bait, spyglass + the first-person view model.
import * as THREE from 'three';
import { G, C } from '../core/ctx.js';
import { input } from '../core/input.js';
import { inv } from './inventory.js';
import { ITEMS, PIECES } from './items.js';
import { itemModel, hookHeadModel, stationModel, foundationParts, floorParts, wallParts, railingParts, pillarGeo, stairsGeo, windowParts, doorParts, roofGeo, mesh, group } from './models.js';
import { raft, edgeKey, SIDES, ck, lk, lvlY, MAX_LVL } from './raft.js';
import { ocean } from '../world/ocean.js';
import { particles } from '../world/particles.js';
import { audio } from '../core/audio.js';
import { shark } from './shark.js';
import { env } from '../world/env.js';
import { clamp, rand, chance, weightedPick, damp } from '../core/util.js';

const _v = new THREE.Vector3(), _d = new THREE.Vector3(), _o = new THREE.Vector3(), _w = new THREE.Vector3();
const T = C.TILE;

// ---------- view model ----------
const view = {
  init() {
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(60, 1, 0.01, 20);
    this.root = new THREE.Group(); this.scene.add(this.root);
    this.holder = new THREE.Group(); this.root.add(this.holder);
    this.light = new THREE.DirectionalLight(0xffffff, 2); this.light.position.set(1, 2, 1); this.scene.add(this.light);
    this.hemi = new THREE.HemisphereLight(0xbfd8ff, 0x203038, 0.6); this.scene.add(this.hemi);
    // forearm sleeve
    const arm = mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.42, 10), new THREE.MeshStandardMaterial({ color: 0x9a8466, roughness: 0.95 }), false);
    arm.rotation.x = Math.PI / 2 - 0.25; arm.position.set(0.02, -0.07, 0.24);
    const hand = mesh(new THREE.SphereGeometry(0.05, 10, 8), new THREE.MeshStandardMaterial({ color: 0xc89878, roughness: 0.7 }), false);
    hand.scale.set(1, 0.8, 1.25); hand.position.set(0, -0.02, 0.02);
    this.arm = group(arm, hand); this.root.add(this.arm);
    this.cache = {}; this.cur = null; this.swing = 0; this.charge = 0; this.sway = new THREE.Vector2();
    G.viewScene = this.scene; G.viewCam = this.cam;
  },
  set(id) {
    if (this.cur === id) return;
    this.cur = id;
    while (this.holder.children.length) this.holder.remove(this.holder.children[0]);
    if (!id) { this.arm.visible = true; return; }
    let m = this.cache[id];
    if (!m) {
      m = itemModel(id);
      const d = ITEMS[id];
      const box = new THREE.Box3().setFromObject(m); const sz = box.getSize(new THREE.Vector3()); const mx = Math.max(sz.x, sz.y, sz.z);
      const holdScale = d && d.tool ? (d.tool === 'spear' || d.tool === 'rod' ? 1 : d.tool === 'cup' ? 1 : 0.72) : clamp(0.19 / mx, 0.2, 1.2);
      m.scale.multiplyScalar(holdScale);
      if (d && d.cat === 'place') m.scale.setScalar(clamp(0.45 / mx, 0.05, 0.6));
      m.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.frustumCulled = false; } });
      this.cache[id] = m;
    }
    const d = ITEMS[id];
    m.position.set(0, 0, 0); m.rotation.set(0, 0, 0);
    if (d.tool === 'spear') { m.rotation.set(0.05, 0.04, 0); m.position.set(0, 0, -0.35); }
    else if (d.tool === 'hammer' || d.tool === 'axe') { m.rotation.set(-0.35, 0.25, 0.25); m.position.set(0, 0.05, -0.05); }
    else if (d.tool === 'hook') { m.rotation.set(0.15, 0.1, 0); m.position.set(0, 0, -0.1); }
    else if (d.tool === 'rod') { m.rotation.set(0.35, 0.08, 0); m.position.set(0, 0, 0); }
    else { m.rotation.set(0.2, 0.6, 0); m.position.set(-0.02, 0.04, -0.06); }
    this.holder.add(m);
    this.arm.visible = true;
    this.swing = 0;
  },
  update(dt, cam, moving) {
    this.cam.fov = cam.fov; this.cam.aspect = cam.aspect; this.cam.updateProjectionMatrix();
    const t = G.t;
    const p = G.player;
    const bobA = moving ? 1 : 0.25;
    const sx = Math.sin(p.stepPhase || t) * 0.012 * bobA, sy = Math.abs(Math.cos(p.stepPhase || t)) * 0.012 * bobA;
    const ld = input.lookDelta();
    this.sway.x += (-ld.x * 0.6 - this.sway.x) * damp(8, dt); this.sway.y += (ld.y * 0.6 - this.sway.y) * damp(8, dt);
    this.swing = Math.max(0, this.swing - dt * 3.2);
    const sw = Math.sin(Math.min(1, 1 - this.swing) * Math.PI) * (this.swing > 0 ? 1 : 0);
    const under = p.mode === 'swim' ? 0.06 : 0;
    this.root.position.set(0.27 + sx + this.sway.x * 0.05, -0.27 - sy - under + this.sway.y * 0.05 - this.hide * 0.4, -0.46);
    this.root.rotation.set(this.sway.y * 0.2 - this.charge * 0.5 + sw * -0.9, this.sway.x * 0.2 + sw * 0.25, sw * 0.2);
    this.root.position.z += this.charge * 0.12 - sw * 0.12;
    this.light.position.copy(G.env.lightDir); this.light.intensity = G.env.light.intensity * 0.8 + 0.3; this.light.color.copy(G.env.light.color);
    this.scene.environment = G.scene.environment; this.scene.environmentIntensity = G.scene.environmentIntensity;
  },
  hide: 0
};

// ---------- rope ribbon ----------
class Rope {
  constructor(scene, color = 0xcbbf98, width = 0.018) {
    this.n = 24; this.w = width;
    this.geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(this.n * 2 * 3);
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    const idx = []; for (let i = 0; i < this.n - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    this.geo.setIndex(idx);
    this.mesh = new THREE.Mesh(this.geo, new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, fog: true }));
    this.mesh.frustumCulled = false; this.mesh.visible = false; scene.add(this.mesh);
  }
  set(a, b, sag, cam) {
    const n = this.n; const side = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      _v.lerpVectors(a, b, t); _v.y -= Math.sin(t * Math.PI) * sag;
      _d.copy(cam.position).sub(_v);
      const dir = _o.copy(b).sub(a).normalize();
      const dl = _d.length(); side.crossVectors(dir, _d).normalize().multiplyScalar(this.w * Math.min(1, 0.2 + dl * 0.35) * (1 + dl * 0.03));
      this.pos[i * 6] = _v.x - side.x; this.pos[i * 6 + 1] = _v.y - side.y; this.pos[i * 6 + 2] = _v.z - side.z;
      this.pos[i * 6 + 3] = _v.x + side.x; this.pos[i * 6 + 4] = _v.y + side.y; this.pos[i * 6 + 5] = _v.z + side.z;
    }
    this.geo.attributes.position.needsUpdate = true; this.mesh.visible = true;
  }
}

// ---------- ghost (build preview) ----------
const ghostMatOK = new THREE.MeshBasicMaterial({ color: 0x5dffb0, transparent: true, opacity: 0.35, depthWrite: false });
const ghostMatBad = new THREE.MeshBasicMaterial({ color: 0xff5a4a, transparent: true, opacity: 0.35, depthWrite: false });

export const tools = {
  hook: { state: 'idle', pos: new THREE.Vector3(), vel: new THREE.Vector3(), items: [], charge: 0 },
  fish: { state: 'idle', pos: new THREE.Vector3(), vel: new THREE.Vector3(), t: 0, tension: 0, dist: 0 },
  cool: 0, rot: 0, pieceRot: 0, ghostInfo: null,

  init(scene) {
    view.init();
    this.scene = scene;
    this.rope = new Rope(scene);
    this.line = new Rope(scene, 0xe8e8e8, 0.004);
    this.hookObj = hookHeadModel(false); this.hookObj.visible = false; scene.add(this.hookObj);
    this.hookObj2 = hookHeadModel(true); this.hookObj2.visible = false; scene.add(this.hookObj2);
    const bob = group(mesh(new THREE.SphereGeometry(0.06, 10, 8), new THREE.MeshStandardMaterial({ color: 0xd8382a, roughness: 0.4 })), mesh(new THREE.SphereGeometry(0.061, 10, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 })));
    this.bobber = bob; bob.visible = false; scene.add(bob);
    this.baitObj = itemModel('bait'); this.baitObj.visible = false; this.baitObj.scale.setScalar(1.6); scene.add(this.baitObj);
    G.bait = { active: false, pos: new THREE.Vector3(), vel: new THREE.Vector3(), t: 0 };
    // ghosts
    this.ghost = new THREE.Group(); scene.add(this.ghost);
    const fp = foundationParts(0), flp = floorParts(), wp = wallParts(), rp = railingParts();
    const mk = (geos) => { const g = new THREE.Group(); for (const ge of geos) g.add(new THREE.Mesh(ge, ghostMatOK)); return g; };
    this.ghosts = {
      foundation: mk([fp.deck, fp.beams, fp.floats]), floor: mk([flp.deck, flp.beams]), wall: mk([wp.planks, wp.frame]),
      railing: mk([rp.wood, rp.rope]), pillar: mk([pillarGeo()]), stairs: mk([stairsGeo()]),
      window: (() => { const w = windowParts(); return mk([w.planks, w.frame, w.glass]); })(), door: (() => { const w = doorParts(); return mk([w.planks, w.frame]); })(),
      roof: (() => { const r = roofGeo(); return mk([r.thatch, r.cap]); })(),
      remove: mk([new THREE.BoxGeometry(1.55, 0.1, 1.55)])
    };
    for (const k in this.ghosts) { this.ghosts[k].visible = false; this.ghost.add(this.ghosts[k]); }
    this.stationGhosts = {};
    // "pop" flashes on freshly built pieces
    this.popMat = new THREE.MeshBasicMaterial({ color: 0xfff3cf, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending });
    this.pops = [];
    G.tools = this;
  },

  setGhostOK(g, ok) { g.traverse((o) => { if (o.isMesh) o.material = ok ? ghostMatOK : ghostMatBad; }); },
  hideGhosts() { for (const k in this.ghosts) this.ghosts[k].visible = false; for (const k in this.stationGhosts) this.stationGhosts[k].visible = false; this.ghostInfo = null; },

  rayFromCam(cam) { cam.getWorldDirection(_d); _o.copy(cam.position); return { o: _o.clone(), d: _d.clone() }; },
  // ray -> local raft plane y = h
  rayRaftPlane(cam, h) {
    const o = cam.position.clone(); raft.toLocal(o);
    const p2 = cam.position.clone().add(cam.getWorldDirection(new THREE.Vector3())); raft.toLocal(p2);
    const d = p2.sub(o);
    if (Math.abs(d.y) < 1e-4) return null;
    const t = (h - o.y) / d.y; if (t < 0 || t > 9) return null;
    return o.addScaledVector(d, t);
  },
  playerLevel() { const p = G.player; if (p.platform !== 'raft') return 0; return clamp(Math.round((p.pos.y - C.DECK) / C.FLOOR_H), 0, MAX_LVL); },
  pop(piece, gp, gq) {
    const src = this.ghosts[piece]; if (!src) return;
    const g = src.clone(); g.traverse((o) => { if (o.isMesh) o.material = this.popMat.clone(); });
    g.position.copy(gp); g.quaternion.copy(gq); g.updateMatrix(); g.matrix.premultiply(raft.group.matrixWorld); g.matrix.decompose(g.position, g.quaternion, g.scale);
    g.userData.base = g.scale.clone(); this.scene.add(g); this.pops.push({ g, t: 0 });
  },
  updatePops(dt) {
    for (let i = this.pops.length - 1; i >= 0; i--) {
      const p = this.pops[i]; p.t += dt; const k = p.t / 0.32;
      if (k >= 1) { this.scene.remove(p.g); this.pops.splice(i, 1); continue; }
      p.g.scale.copy(p.g.userData.base).multiplyScalar(1 + Math.sin(k * Math.PI) * 0.08);
      p.g.traverse((o) => { if (o.isMesh) o.material.opacity = 0.65 * (1 - k); });
    }
  },

  update(dt, cam, islands, debris) {
    const p = G.player;
    this.updatePops(dt);
    const held = inv.held(); const d = held ? ITEMS[held.id] : null;
    view.set(held ? held.id : null);
    view.hide += ((p.dead || G.sleeping ? 1 : 0) - view.hide) * damp(8, dt);
    view.update(dt, cam, Math.hypot(p.vel.x, p.vel.z) > 0.5);
    if (this.cool > 0) this.cool -= dt;
    G.zoom = false; G.buildPrompt = null; G.cupPrompt = false;
    const blocked = G.menuOpen || p.dead || G.sleeping;
    const kind = d ? d.tool || d.cat : null;
    if (kind !== 'hammer' && d && d.cat !== 'place') this.hideGhosts();
    if (!d) this.hideGhosts();

    // hook keeps updating even when switching items (it reels itself back)
    this.updateHook(dt, cam, debris, !blocked && kind === 'hook', d);
    this.updateFishing(dt, cam, !blocked && kind === 'rod');
    this.updateBait(dt);
    if (blocked) { view.charge += (0 - view.charge) * damp(10, dt); return; }

    if (kind === 'spear' || kind === 'axe') this.melee(dt, cam, d, islands);
    else if (kind === 'hammer') this.hammer(dt, cam);
    else if (d && d.cat === 'place') this.placeStation(dt, cam, held.id);
    else if (kind === 'cup') this.cup(cam);
    else if (kind === 'spyglass') { G.zoom = input.altDown(); }
    else if (kind === 'bait') { if (input.useHit()) this.throwBait(cam); }
    else if (d && (d.cat === 'food')) { if (input.useHit() && this.cool <= 0) this.consume(d); }
    else if (d && d.cat === 'equip') { if (input.useHit()) { inv.equipFrom(inv.sel); audio.ui('cloth', 0.7); G.bus.emit('toast', 'Equipped ' + d.name); } }
    else if (d && d.id === 'bottle') { if (input.useHit()) { inv.useHeld(); G.bus.emit('bottle'); } }
    else if (d && d.id === 'treasure') { if (input.useHit()) { inv.useHeld(); G.bus.emit('openloot', 'supply', 'Sealed Cache'); } }
    if (kind !== 'hook' && kind !== 'rod') view.charge += (0 - view.charge) * damp(10, dt);
  },

  // ---------- hook ----------
  updateHook(dt, cam, debris, active, d) {
    const H = this.hook;
    const p = G.player;
    const scrap = d && d.id === 'hook_scrap';
    const perkReel = G.state.perks && G.state.perks.reel ? 1.25 : 1;
    if (H.state === 'idle') {
      this.hookObj.visible = this.hookObj2.visible = false; this.rope.mesh.visible = false;
      if (!active) { H.charge = 0; H.armed = false; view.charge = 0; return; }
      if (input.useHit()) H.armed = true; // a new click is required after the hook returns
      if (!input.useDown() && H.charge <= 0) H.armed = false;
      if (H.armed && input.useDown()) { H.charge = Math.min(1, H.charge + dt * 0.9); view.charge = H.charge; G.hookCharge = H.charge; }
      else if (H.charge > 0) {
        // throw
        cam.getWorldDirection(_d);
        const pw = (G.state.perks && G.state.perks.arm ? 1.15 : 1);
        const perfect = H.charge >= 0.8 && H.charge <= 0.94;
        if (perfect) G.bus.emit('perfect');
        const sp = (6 + 15 * H.charge) * pw * (perfect ? 1.15 : 1);
        H.vel.copy(_d).multiplyScalar(sp); H.vel.y += 2.5 + H.charge * 2;
        H.pos.copy(cam.position).addScaledVector(_d, 0.6).add(_v.set(0, -0.15, 0));
        H.state = 'fly'; H.items = []; H.scrap = scrap; H.radius = d.radius * (perfect ? 1.6 : 1) * (G.state.boostT && G.state.boostT.lucky > 0 ? 1.25 : 1); H.reel = d.reel * (perfect ? 1.2 : 1);
        H.charge = 0; H.armed = false; view.charge = 0; G.hookCharge = 0; view.swing = 1;
        audio.play(['throw', 'throw2'], { vol: 0.7 });
        inv.wear(1);
      } else G.hookCharge = 0;
      return;
    }
    const obj = H.scrap ? this.hookObj2 : this.hookObj;
    obj.visible = true; (H.scrap ? this.hookObj : this.hookObj2).visible = false;
    if (H.state === 'fly') {
      H.vel.y -= 9.8 * dt; H.pos.addScaledVector(H.vel, dt);
      const wy = ocean.heightAt(H.pos.x, H.pos.z);
      _v.copy(H.pos); raft.toLocal(_v);
      if (raft.hullDistance(_v.x, _v.z) < 0 && _v.y < C.DECK + 0.2 && H.vel.y < 0) { H.state = 'reel'; }
      if (H.pos.y < wy) { H.pos.y = wy; H.state = 'float'; ocean.splash(H.pos, 0.25); }
      // islands / seabed
    } else {
      const wy = ocean.heightAt(H.pos.x, H.pos.z);
      H.pos.x += G.flow.x * dt; H.pos.z += G.flow.y * dt;
      H.pos.y += (wy - 0.05 - H.pos.y) * Math.min(1, dt * 8);
      const reeling = (active && input.useDown()) || H.state === 'reel' || !active;
      p.reeling = reeling && active;
      audio.setLoop('amb_reel', p.reeling ? 0.5 : 0, 'sfx');
      if (reeling) {
        const tgt = _v.copy(cam.position);
        const dx = tgt.x - H.pos.x, dz = tgt.z - H.pos.z; const dist = Math.hypot(dx, dz);
        const sp = 4.2 * H.reel * perkReel * (active ? 1 : 2.5);
        H.pos.x += (dx / dist) * sp * dt; H.pos.z += (dz / dist) * sp * dt;
        if (Math.random() < dt * 14) ocean.addFoam(H.pos.x, H.pos.z, 0.45, 0.25);
        if (Math.random() < dt * 4) particles.spray(H.pos, 0.08);
        _v.copy(H.pos); raft.toLocal(_v);
        const near = dist < 1.8 || (p.platform === 'raft' && raft.hullDistance(_v.x, _v.z) < 0.25);
        if (near) {
          if (H.items.length >= 2) G.bus.emit('haul', H.items.length);
          for (const it of H.items) debris.collect(it, true);
          if (H.items.length) audio.play('pickup', { vol: 0.6 });
          H.items = []; H.state = 'idle'; p.reeling = false; audio.setLoop('amb_reel', 0, 'sfx');
          return;
        }
      }
      // catch debris
      for (const it of debris.list) {
        if (it.hooked || it.netted) continue;
        if (Math.hypot(it.pos.x - H.pos.x, it.pos.z - H.pos.z) < (H.radius || 0.8) + it.radius) {
          it.hooked = true; H.items.push(it); audio.play('pop', { pos: H.pos, vol: 0.5, rate: 1.2 });
        }
      }
      for (const it of H.items) { it.pos.x += (H.pos.x - it.pos.x) * Math.min(1, dt * 6); it.pos.z += (H.pos.z - it.pos.z) * Math.min(1, dt * 6); }
      if (H.pos.distanceTo(cam.position) > 48) H.state = 'reel';
    }
    obj.position.copy(H.pos);
    obj.rotation.y = G.t * (H.state === 'fly' ? 8 : 0.5);
    // rope from hand
    _w.set(0.28, -0.28, -0.6).applyQuaternion(cam.quaternion).add(cam.position);
    this.rope.set(_w, H.pos, H.state === 'fly' ? 0.1 : Math.min(1.2, _w.distanceTo(H.pos) * 0.05), cam);
  },

  // ---------- fishing ----------
  updateFishing(dt, cam, active) {
    const F = this.fish;
    if (F.state === 'idle') {
      this.bobber.visible = false; this.line.mesh.visible = false; G.fishUI = null;
      if (!active) { F.charge = 0; F.armed = false; return; }
      if (input.useHit()) F.armed = true;
      if (!input.useDown() && !(F.charge > 0)) F.armed = false;
      if (F.armed && input.useDown()) { F.charge = Math.min(1, (F.charge || 0) + dt); view.charge = F.charge * 0.7; G.hookCharge = F.charge; }
      else if (F.charge > 0) {
        cam.getWorldDirection(_d);
        F.vel.copy(_d).multiplyScalar(5 + 10 * F.charge); F.vel.y += 3;
        F.pos.copy(cam.position).addScaledVector(_d, 0.8);
        F.state = 'fly'; F.charge = 0; F.armed = false; view.charge = 0; G.hookCharge = 0; view.swing = 0.7;
        audio.play('throw', { vol: 0.5, rate: 1.3 });
      }
      return;
    }
    if (!active && F.state !== 'idle') { F.state = 'idle'; return; }
    this.bobber.visible = true;
    if (F.state === 'fly') {
      F.vel.y -= 9.8 * dt; F.pos.addScaledVector(F.vel, dt);
      const wy = ocean.heightAt(F.pos.x, F.pos.z);
      if (F.pos.y < wy) { F.state = 'wait'; F.t = rand(4, 11) * (env.night > 0.5 ? 0.8 : 1); ocean.splash(F.pos, 0.15); }
      _v.copy(F.pos); raft.toLocal(_v);
      if (raft.hullDistance(_v.x, _v.z) < 0 && _v.y < C.DECK + 0.3) F.state = 'idle';
    } else {
      const wy = ocean.heightAt(F.pos.x, F.pos.z);
      F.pos.x += G.flow.x * dt; F.pos.z += G.flow.y * dt;
      if (F.state === 'wait') {
        F.pos.y = wy; F.t -= dt;
        if (input.useHit()) { F.state = 'idle'; return; }
        if (F.t <= 0) { F.state = 'bite'; F.t = 1.4; audio.play('splash_small', { pos: F.pos, vol: 0.7, rate: 1.3 }); ocean.ring(F.pos.x, F.pos.z, 1.2, 0.8); particles.spray(F.pos, 0.2); }
      } else if (F.state === 'bite') {
        F.pos.y = wy - 0.12 - Math.abs(Math.sin(G.t * 20)) * 0.08; F.t -= dt;
        if (input.useHit()) {
          const night = env.night > 0.5;
          F.catch = weightedPick([['raw_pomfret', 52], ['raw_mackerel', 30], ['raw_tuna', 11], ['glimmer', night ? 18 : 4]]);
          F.str = { raw_pomfret: 0.7, raw_mackerel: 0.95, raw_tuna: 1.35, glimmer: 1.15 }[F.catch];
          F.state = 'fight'; F.tension = 0.2; F.dist = Math.hypot(F.pos.x - cam.position.x, F.pos.z - cam.position.z);
          audio.play('ratchet', { vol: 0.5 });
        }
        if (F.t <= 0) { F.state = 'wait'; F.t = rand(3, 8); }
      } else if (F.state === 'fight') {
        const pull = Math.sin(G.t * (2 + F.str)) * 0.5 + 0.6 + Math.sin(G.t * 7.3) * 0.25;
        if (input.useDown()) { F.dist -= dt * 2.6; F.tension += dt * (0.42 * F.str * (0.6 + pull)); audio.setLoop('amb_reel', 0.45, 'sfx'); }
        else { F.dist += dt * 0.7 * F.str; F.tension -= dt * 0.8; audio.setLoop('amb_reel', 0, 'sfx'); }
        F.tension = clamp(F.tension, 0, 1.2);
        // move bobber toward player along the line
        const dx = cam.position.x - F.pos.x, dz = cam.position.z - F.pos.z, l = Math.hypot(dx, dz);
        const cur = l; const want = F.dist;
        F.pos.x += (dx / l) * (cur - want) * Math.min(1, dt * 4); F.pos.z += (dz / l) * (cur - want) * Math.min(1, dt * 4);
        F.pos.y = wy - 0.05 + Math.sin(G.t * 14) * 0.04;
        if (Math.random() < dt * 10) { ocean.addFoam(F.pos.x, F.pos.z, 0.6, 0.3); particles.spray(F.pos, 0.06); }
        G.fishUI = { tension: F.tension, dist: F.dist };
        if (F.tension >= 1) { F.state = 'idle'; audio.setLoop('amb_reel', 0, 'sfx'); audio.play('cloth', { vol: 0.8, rate: 1.6 }); G.bus.emit('toast', 'The line snapped!'); inv.wear(3); return; }
        if (F.dist < 2.0) {
          F.state = 'idle'; audio.setLoop('amb_reel', 0, 'sfx');
          inv.add(F.catch, 1); inv.wear(1); audio.play('splash_small', { vol: 0.6 }); audio.play('pickup', { vol: 0.6 });
          G.bus.emit('caught', F.catch);
          return;
        }
      }
    }
    this.bobber.position.copy(F.pos);
    _w.set(0.25, -0.1, -1.3).applyQuaternion(cam.quaternion).add(cam.position);
    this.line.set(_w, F.pos, F.state === 'fight' ? 0.05 : 0.4, cam);
  },

  // ---------- bait ----------
  throwBait(cam) {
    const B = G.bait;
    cam.getWorldDirection(_d);
    B.vel.copy(_d).multiplyScalar(9); B.vel.y += 3; B.pos.copy(cam.position).addScaledVector(_d, 0.6);
    B.active = true; B.t = 32; B.fly = true; inv.useHeld(); view.swing = 1;
    audio.play('throw', { vol: 0.6 });
  },
  updateBait(dt) {
    const B = G.bait;
    this.baitObj.visible = B.active;
    if (!B.active) return;
    if (B.fly) { B.vel.y -= 9.8 * dt; B.pos.addScaledVector(B.vel, dt); const wy = ocean.heightAt(B.pos.x, B.pos.z); if (B.pos.y < wy) { B.fly = false; ocean.splash(B.pos, 0.3); } }
    else { B.pos.x += G.flow.x * dt; B.pos.z += G.flow.y * dt; B.pos.y = ocean.heightAt(B.pos.x, B.pos.z) - 0.05; B.t -= dt; if (Math.random() < dt * 3) particles.normal.emit(B.pos.x, B.pos.y - 0.1, B.pos.z, rand(-0.2, 0.2), -0.1, rand(-0.2, 0.2), 0.35, 0.15, 0.12, 0.35, 0.4, 2, 0, 1, 3); }
    if (B.t <= 0) B.active = false;
    this.baitObj.position.copy(B.pos); this.baitObj.rotation.y += dt;
  },

  // ---------- melee (spear / axe) ----------
  melee(dt, cam, d, islands) {
    if (input.useHit() && this.cool <= 0) {
      this.cool = d.tool === 'spear' ? 0.65 : 0.75; view.swing = 1;
      audio.play(['throw', 'throw2'], { vol: 0.45, rate: 1.3 });
      setTimeout(() => this.meleeHit(cam, d, islands), 120);
    }
  },
  meleeHit(cam, d, islands) {
    cam.getWorldDirection(_d);
    const o = cam.position.clone(), dir = _d.clone();
    const reach = d.tool === 'spear' ? 3.4 : 2.6;
    const perk = G.state.perks && G.state.perks.spear ? 1.2 : 1;
    if (d.tool === 'spear') {
      const t = shark.rayHit(o, dir, reach + (shark.len || 4) * 0.2);
      if (t >= 0) { shark.hit(d.dmg * perk, o); inv.wear(1); G.camShake = 0.3; return; }
      if (G.fauna && G.fauna.hitRay(o, dir, reach)) { inv.wear(1); return; }
    }
    if (d.tool === 'axe') {
      const hit = islands.rayTree(o, dir, reach);
      if (hit) { islands.chop(hit, d.dmg); inv.wear(1); return; }
      const t = shark.rayHit(o, dir, reach); if (t >= 0) { shark.hit(d.dmg, o); inv.wear(1); return; }
    }
    // splash if hitting water
    const wy = ocean.heightAt(o.x + dir.x * 2, o.z + dir.z * 2);
    if (o.y + dir.y * reach < wy) { const tt = (wy - o.y) / dir.y; if (tt > 0 && tt < reach) ocean.splash(o.addScaledVector(dir, tt), 0.25); }
  },

  // ---------- cup ----------
  cup(cam) {
    const p = G.player;
    let ok = p.mode === 'swim';
    if (!ok) {
      cam.getWorldDirection(_d);
      for (let t = 0.5; t < 4.5; t += 0.25) {
        _v.copy(cam.position).addScaledVector(_d, t);
        const wy = ocean.heightAt(_v.x, _v.z);
        if (_v.y <= wy + 0.05) { _w.copy(_v); raft.toLocal(_w); if (raft.hullDistance(_w.x, _w.z) > -0.05) ok = true; break; }
      }
    }
    G.cupPrompt = ok;
    if (ok && input.useHit()) { inv.replaceHeld('cup_salt'); audio.play('splash_small', { vol: 0.5, rate: 1.3 }); view.swing = 0.6; G.bus.emit('stat', 'scoop'); }
  },

  consume(d) {
    const p = G.player;
    if (d.food === 0 && !d.drink && !d.heal && d.water <= 0 && d.id !== 'cup_salt') return;
    p.eat(d); this.cool = 0.6; view.swing = 0.5;
    if (d.drink) { audio.play('drink', { vol: 0.7 }); inv.replaceHeld(d.empty); }
    else { audio.play('eat', { vol: 0.8 }); inv.useHeld(); }
    G.bus.emit('ate', d.id);
  },

  // ---------- hammer / building ----------
  hammer(dt, cam) {
    const piece = G.state.buildPiece || 'foundation';
    for (const k in this.stationGhosts) this.stationGhosts[k].visible = false;
    for (const k in this.ghosts) this.ghosts[k].visible = false;
    this.ghostInfo = null;
    if (G.player.platform !== 'raft' && piece !== 'foundation') { G.buildPrompt = 'Stand on your raft to build'; return; }
    if (input.altHit()) { G.bus.emit('ui:buildmenu'); return; }
    if (input.hit('rotate')) { this.pieceRot = (this.pieceRot + 1) % 4; audio.ui('click', 0.4); }
    const lvl = this.playerLevel();
    const deckY = lvlY(lvl);
    const cost = PIECES[piece].cost;
    const afford = inv.has(cost);
    let info = null;
    // floors and roofs: look up to build the storey above, look down to extend the one you stand on
    let tl = lvl;
    let hit = null;
    if (piece === 'floor' || piece === 'roof') {
      const up = lvl < MAX_LVL || piece === 'roof' ? this.rayRaftPlane(cam, lvlY(lvl + 1)) : null; // a roof may cap the top storey
      if (up) { hit = up; tl = lvl + 1; }
      else if (piece === 'floor' && lvl >= 1) { hit = this.rayRaftPlane(cam, deckY); tl = lvl; }
    } else hit = this.rayRaftPlane(cam, deckY);
    if (!hit) { G.buildPrompt = piece === 'floor' || piece === 'roof' ? (lvl >= MAX_LVL ? 'This is the top storey' : 'Look up to build above you') : null; return; }
    const cx = Math.round(hit.x / T), cz = Math.round(hit.z / T);
    const fx = hit.x / T - cx, fz = hit.z / T - cz;
    const g = this.ghosts[piece];
    const gp = new THREE.Vector3(), gq = new THREE.Quaternion();
    const need = Object.keys(cost).map((k) => cost[k] + ' ' + ITEMS[k].name).join(' + ');
    const storey = (l) => l === 0 ? 'deck' : l === 1 ? '2nd floor' : l === 2 ? '3rd floor' : (l + 1) + 'th floor';
    if (piece === 'foundation') {
      const has = raft.hasCell(cx, cz);
      if (lvl > 0) info = { ok: false, text: 'Foundations go on the deck level' };
      else if (has) {
        const c = raft.cells.get(ck(cx, cz));
        if (c.hp < 100) { info = { repair: c, ok: inv.count('plank') > 0, text: 'Repair foundation (' + Math.round(c.hp) + '%) — 1 Plank' }; }
      } else {
        let adj = false; for (const [dx, dz] of SIDES) if (raft.hasCell(cx + dx, cz + dz)) adj = true;
        info = { ok: adj && afford, text: adj ? (afford ? 'Place Foundation' : 'Need ' + need) : 'Must touch the raft', place: () => { raft.addCell(cx, cz); } };
        gp.set(cx * T, 0, cz * T);
      }
    } else if (piece === 'floor' || piece === 'roof') {
      const k = lk(tl, cx, cz);
      const free = !raft.floors.has(k) && !raft.roofs.has(k) && !raft.stairs.has(lk(tl - 1, cx, cz));
      const sup = piece === 'floor' ? raft.floorSupported(cx, cz, tl) : raft.roofSupported(cx, cz, tl);
      const ok = free && sup;
      const name = piece === 'floor' ? 'Floor (' + storey(tl) + ')' : 'Roof';
      info = { ok: ok && afford, text: ok ? (afford ? 'Place ' + name : 'Need ' + need) : free ? 'Needs a pillar or wall below' : 'Something is already there',
        place: () => { if (piece === 'floor') raft.floors.set(k, { x: cx, z: cz, lvl: tl }); else raft.roofs.set(k, { x: cx, z: cz, lvl: tl }); raft.rebuild(); } };
      gp.set(cx * T, lvlY(tl), cz * T);
    } else if (piece === 'wall' || piece === 'railing' || piece === 'window' || piece === 'door') {
      let side;
      if (Math.abs(fx) > Math.abs(fz)) side = fx > 0 ? 0 : 2; else side = fz > 0 ? 1 : 3;
      const k = edgeKey(lvl, cx, cz, side);
      const nk = k.split(':');
      const [ex, ez] = nk[1].split(',').map(Number); const es = +nk[2];
      const ok = !raft.edges.has(k) && raft.edgeSupported({ lvl, x: ex, z: ez, side: es });
      info = { ok: ok && afford, text: ok ? (afford ? 'Place ' + PIECES[piece].name : 'Need ' + need) : raft.edges.has(k) ? 'Already built' : 'No floor here', place: () => { raft.edges.set(k, { type: piece }); raft.rebuild(); } };
      if (es === 0) { gp.set((ex + 0.5) * T, deckY, ez * T); gq.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2); }
      else gp.set(ex * T, deckY, (ez + 0.5) * T);
    } else if (piece === 'pillar') {
      const i = Math.round(hit.x / T + 0.5), j = Math.round(hit.z / T + 0.5);
      const ok = lvl < MAX_LVL && !raft.pillars.has(lk(lvl, i, j)) && raft.cornerHasCell(i, j, lvl);
      info = { ok: ok && afford, text: ok ? (afford ? 'Place Pillar' : 'Need ' + need) : lvl >= MAX_LVL ? 'This is the top storey' : 'Place pillars on floor corners', place: () => { raft.pillars.set(lk(lvl, i, j), { i, j, lvl }); raft.rebuild(); } };
      gp.set((i - 0.5) * T, deckY, (j - 0.5) * T);
    } else if (piece === 'stairs') {
      const yawSnap = Math.round(-G.player.yaw / (Math.PI / 2));
      const rot = ((yawSnap % 4) + 4) % 4;
      const key = ck(cx, cz);
      let occupied = false; for (const [k2, s] of raft.occ) { if (s.lvl === lvl && s.cells.includes(key)) { occupied = true; break; } void k2; }
      const ok = lvl < MAX_LVL && raft.hasFloor(lvl, cx, cz) && !raft.stairs.has(lk(lvl, cx, cz)) && !raft.floors.has(lk(lvl + 1, cx, cz)) && !occupied;
      info = { ok: ok && afford, text: ok ? (afford ? 'Place Stairs to the ' + storey(lvl + 1) : 'Need ' + need) : lvl >= MAX_LVL ? 'This is the top storey' : 'Needs an empty floor with open space above', place: () => { raft.stairs.set(lk(lvl, cx, cz), { x: cx, z: cz, rot, lvl }); raft.rebuild(); } };
      gp.set(cx * T, deckY, cz * T); gq.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -rot * Math.PI / 2);
    } else if (piece === 'remove') {
      info = this.removeTarget(cam, hit, cx, cz, fx, fz, lvl);
      if (info) gp.copy(info.gp || new THREE.Vector3(cx * T, deckY, cz * T));
    }
    this.ghostInfo = info;
    G.buildPrompt = info ? info.text : null;
    if (info && !info.repair && g) {
      g.visible = true; g.position.copy(gp); g.quaternion.copy(gq);
      this.setGhostOK(g, info.ok);
      g.matrixAutoUpdate = true;
      // attach to raft space
      g.updateMatrix(); g.matrix.premultiply(raft.group.matrixWorld); g.matrix.decompose(g.position, g.quaternion, g.scale); g.scale.set(1, 1, 1);
    }
    // hold the button and sweep to keep building (dismantling still needs a click per piece)
    const want = piece === 'remove' || info && info.repair ? input.useHit() : input.useDown();
    if (info && want && this.cool <= 0) {
      this.cool = piece === 'remove' ? 0.25 : 0.17;
      if (info.repair) {
        if (info.ok) { inv.remove('plank', 1); info.repair.hp = Math.min(100, info.repair.hp + 35); raft.rebuild(); audio.play(['hammer1', 'hammer2', 'hammer3'], { vol: 0.8 }); view.swing = 1; G.bus.emit('stat', 'repair'); }
        return;
      }
      if (info.ok) {
        if (piece !== 'remove') inv.consume(cost);
        info.place();
        if (piece === 'remove') raft.validate();
        audio.play(['hammer1', 'hammer2', 'hammer3'], { vol: 0.85, rate: 0.95 + Math.random() * 0.15 }); view.swing = 1;
        _v.copy(gp); raft.toWorld(_v); particles.splinters(_v, piece === 'remove' ? 10 : 8, [0.6, 0.5, 0.38]);
        if (piece !== 'remove') { this.pop(piece, gp, gq); G.camShake = Math.max(G.camShake || 0, 0.08); }
        G.bus.emit('built', piece, _v.clone(), tl);
      } else if (input.useHit()) audio.ui('click', 0.3);
    }
  },
  removeTarget(cam, hit, cx, cz, fx, fz, lvl) {
    // stations first
    const it = G.interactTarget;
    if (it && it.kind === 'station') {
      const s = it.ref;
      return { ok: true, text: 'Pick up ' + ITEMS[s.id].name, gp: s.obj.position.clone(), place: () => { this.pickupStation(s); } };
    }
    const deckY = lvlY(lvl);
    let side; if (Math.abs(fx) > Math.abs(fz)) side = fx > 0 ? 0 : 2; else side = fz > 0 ? 1 : 3;
    if (Math.max(Math.abs(fx), Math.abs(fz)) > 0.33) {
      const k = edgeKey(lvl, cx, cz, side);
      const e = raft.edges.get(k);
      if (e && e.type !== 'net') return { ok: true, text: 'Dismantle ' + PIECES[e.type].name, gp: new THREE.Vector3(cx * T + SIDES[side][0] * T / 2, deckY, cz * T + SIDES[side][1] * T / 2), place: () => { raft.edges.delete(k); this.refund(e.type); raft.rebuild(); } };
    }
    const i = Math.round(hit.x / T + 0.5), j = Math.round(hit.z / T + 0.5);
    if (raft.pillars.has(lk(lvl, i, j)) && Math.hypot(hit.x - (i - 0.5) * T, hit.z - (j - 0.5) * T) < 0.35) {
      return { ok: true, text: 'Dismantle Pillar', gp: new THREE.Vector3((i - 0.5) * T, deckY, (j - 0.5) * T), place: () => { raft.pillars.delete(lk(lvl, i, j)); this.refund('pillar'); raft.rebuild(); } };
    }
    const key = ck(cx, cz);
    if (raft.stairs.has(lk(lvl, cx, cz))) return { ok: true, text: 'Dismantle Stairs', place: () => { raft.stairs.delete(lk(lvl, cx, cz)); this.refund('stairs'); raft.rebuild(); } };
    // the roof or floor right above you, when looking up
    const up = lvl < MAX_LVL ? this.rayRaftPlane(cam, lvlY(lvl + 1)) : null;
    if (up) {
      const ux = Math.round(up.x / T), uz = Math.round(up.z / T); const uk = lk(lvl + 1, ux, uz);
      if (raft.roofs.has(uk)) return { ok: true, text: 'Dismantle Roof', gp: new THREE.Vector3(ux * T, lvlY(lvl + 1), uz * T), place: () => { raft.roofs.delete(uk); this.refund('roof'); raft.rebuild(); } };
      if (raft.floors.has(uk)) return { ok: true, text: 'Dismantle Floor above', gp: new THREE.Vector3(ux * T, lvlY(lvl + 1), uz * T), place: () => { raft.floors.delete(uk); this.refund('floor'); raft.rebuild(); } };
    }
    if (lvl >= 1 && raft.floors.has(lk(lvl, cx, cz))) {
      const pp = G.player.pos; const standing = Math.round(pp.x / T) === cx && Math.round(pp.z / T) === cz;
      return { ok: !standing, text: standing ? 'Step off it first' : 'Dismantle Floor', place: () => { raft.floors.delete(lk(lvl, cx, cz)); this.refund('floor'); raft.rebuild(); } };
    }
    if (lvl === 0 && raft.hasCell(cx, cz)) {
      const busy = [...raft.occ.values()].some((s) => s.lvl === 0 && s.cells.includes(key));
      const pp = G.player.pos; const standing = Math.round(pp.x / T) === cx && Math.round(pp.z / T) === cz;
      const ok = raft.cells.size > 1 && !busy && !standing;
      return { ok, text: ok ? 'Dismantle Foundation' : (busy ? 'Remove stations on it first' : standing ? 'Step off it first' : 'Cannot remove'), place: () => { raft.cells.delete(key); this.refund('foundation'); raft.rebuild(); } };
    }
    return null;
  },
  refund(piece) { const c = PIECES[piece].cost; for (const k in c) { const n = Math.floor(c[k] / 2) || (c[k] > 0 && chance(0.5) ? 1 : 0); if (n) inv.add(k, n, true); } },
  pickupStation(s) {
    // return contents
    const d = s.data || {};
    if (d.items && Array.isArray(d.items)) for (const sl of d.items) if (sl) inv.add(sl.id, sl.n, true);
    if (d.items && !Array.isArray(d.items)) for (const k in d.items) inv.add(k, d.items[k], true);
    if (d.food && d.done) inv.add(d.food, 1, true); else if (d.raw) inv.add(d.raw, 1, true);
    if (d.out) inv.add(d.out, 1, true);
    if (d.input) inv.add(d.input, 1, true);
    raft.removeStation(s);
    inv.add(s.id, 1, true);
    audio.play('woodhit2', { vol: 0.6 });
  },

  // ---------- placing stations ----------
  placeStation(dt, cam, id) {
    for (const k in this.ghosts) this.ghosts[k].visible = false;
    for (const k in this.stationGhosts) if (k !== id) this.stationGhosts[k].visible = false;
    let g = this.stationGhosts[id];
    if (!g) { g = stationModel(id); g.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.material = ghostMatOK; } }); this.stationGhosts[id] = g; this.ghost.add(g); }
    if (input.hit('rotate')) { this.rot = (this.rot + 1) % 4; audio.ui('click', 0.4); }
    if (G.player.platform !== 'raft') { g.visible = false; G.buildPrompt = 'Stand on your raft to place this'; return; }
    const lvl = this.playerLevel();
    const y = lvlY(lvl);
    const hit = this.rayRaftPlane(cam, y);
    if (!hit) { g.visible = false; G.buildPrompt = null; return; }
    let ok, place, pos = new THREE.Vector3(), rotY = 0;
    if (id === 'net') {
      const cx = Math.round(hit.x / T), cz = Math.round(hit.z / T);
      const fx = hit.x / T - cx, fz = hit.z / T - cz;
      let side; if (Math.abs(fx) > Math.abs(fz)) side = fx > 0 ? 0 : 2; else side = fz > 0 ? 1 : 3;
      const d = SIDES[side];
      ok = lvl === 0 && raft.hasCell(cx, cz) && !raft.hasCell(cx + d[0], cz + d[1]) && !raft.edges.has(edgeKey(0, cx, cz, side));
      pos.set(cx * T + d[0] * T / 2, C.DECK, cz * T + d[1] * T / 2); rotY = Math.atan2(d[0], d[1]);
      place = () => raft.addNet(cx, cz, side);
    } else {
      const size = ITEMS[id].size || [1, 1];
      const w = this.rot % 2 ? size[1] : size[0], h = this.rot % 2 ? size[0] : size[1];
      const sx = Math.round(hit.x / T * 3 - (w - 1) / 2), sz = Math.round(hit.z / T * 3 - (h - 1) / 2);
      ok = raft.canPlaceStation(id, lvl, sx, sz, this.rot);
      const [px, pz] = raft.subCenter(sx, sz, w, h);
      pos.set(px, y, pz); rotY = -this.rot * Math.PI / 2;
      place = () => raft.addStation(id, lvl, sx, sz, this.rot);
    }
    g.visible = true;
    g.position.copy(pos); g.rotation.set(0, rotY, 0); g.updateMatrix();
    g.matrix.premultiply(raft.group.matrixWorld); g.matrix.decompose(g.position, g.quaternion, g.scale);
    this.setGhostOK(g, ok);
    G.buildPrompt = ok ? 'Place ' + ITEMS[id].name + (id === 'net' ? '' : '  ·  [' + input.keyLabel('rotate') + '] rotate') : 'Can\'t place here';
    if (ok && input.useHit()) {
      place(); inv.useHeld();
      audio.play(['hammer1', 'hammer2'], { vol: 0.7 });
      _v.copy(pos); raft.toWorld(_v); particles.splinters(_v, 5, [0.6, 0.5, 0.38]);
      G.bus.emit('placed', id);
      g.visible = false;
    }
  },

  serialize() { return {}; }
};
export { view };
