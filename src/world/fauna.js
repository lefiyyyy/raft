// Ambient wildlife: seagulls (that can raid crops), fish schools near islands,
// passing whales and a bioluminescent jellyfish bloom at night.
import * as THREE from 'three';
import { G } from '../core/ctx.js';
import { plain } from '../core/assets.js';
import { ocean } from './ocean.js';
import { particles } from './particles.js';
import { raft } from '../game/raft.js';
import { audio } from '../core/audio.js';
import { islands } from './islands.js';
import { rand, chance, clamp } from '../core/util.js';
import { mesh, group, lathe } from '../game/models.js';

const _v = new THREE.Vector3();

function gullModel() {
  const white = plain(0xf2f2ee, { roughness: 0.6, key: 'gull' }), grey = plain(0x8a9096, { roughness: 0.6, key: 'gullg' }), beak = plain(0xe8b030, { key: 'beak' });
  const body = mesh(new THREE.SphereGeometry(0.12, 10, 8), white); body.scale.set(0.8, 0.75, 2.1);
  const head = mesh(new THREE.SphereGeometry(0.08, 8, 6), white); head.position.set(0, 0.06, 0.24);
  const bk = mesh(new THREE.ConeGeometry(0.02, 0.09, 5), beak); bk.rotation.x = Math.PI / 2; bk.position.set(0, 0.05, 0.34);
  const wings = [];
  for (const s of [-1, 1]) {
    const w = new THREE.Group();
    const wg = new THREE.PlaneGeometry(0.55, 0.2); wg.translate(0.27 * s, 0, 0);
    const wm = mesh(wg, grey); wm.material = grey.clone(); wm.material.side = THREE.DoubleSide; wm.rotation.x = -Math.PI / 2;
    w.add(wm); w.position.set(0.05 * s, 0.04, 0.02); wings.push(w);
  }
  const tail = mesh(new THREE.PlaneGeometry(0.14, 0.14), white); tail.rotation.x = -Math.PI / 2; tail.position.z = -0.28;
  const g = group(body, head, bk, tail, ...wings);
  g.userData.wings = wings;
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}

function whaleModel() {
  const skin = plain(0x3d4d5c, { roughness: 0.55, key: 'whale' }), belly = plain(0xb9c3c8, { roughness: 0.6, key: 'whaleb' });
  const body = mesh(lathe([[0, -7], [0.6, -6.6], [1.4, -5], [1.9, -2.5], [1.95, 0], [1.7, 2.5], [1.0, 4.6], [0.45, 6.2], [0.25, 7]], 20), skin);
  body.rotation.x = Math.PI / 2; body.scale.set(1, 1, 0.82);
  const b2 = mesh(new THREE.SphereGeometry(1.7, 16, 10, 0, Math.PI * 2, Math.PI * 0.55, Math.PI * 0.45), belly); b2.scale.set(1, 0.9, 3.6); b2.position.z = -0.5;
  const fl = new THREE.Shape(); fl.moveTo(0, 0); fl.quadraticCurveTo(1.8, 0.6, 2.4, -0.3); fl.quadraticCurveTo(1.2, -0.2, 0, -0.5); fl.quadraticCurveTo(-1.2, -0.2, -2.4, -0.3); fl.quadraticCurveTo(-1.8, 0.6, 0, 0);
  const fluke = mesh(new THREE.ShapeGeometry(fl), skin); fluke.material = skin.clone(); fluke.material.side = THREE.DoubleSide; fluke.rotation.x = -Math.PI / 2; fluke.position.z = -7;
  const fin1 = mesh(new THREE.BoxGeometry(2.6, 0.12, 0.8), skin); fin1.position.set(1.8, -0.8, 3); fin1.rotation.set(0, -0.6, -0.4);
  const fin2 = fin1.clone(); fin2.position.x = -1.8; fin2.rotation.set(0, 0.6, 0.4);
  const tailRoot = group(fluke);
  const g = group(body, b2, tailRoot, fin1, fin2);
  g.userData.tail = tailRoot;
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}

export const fauna = {
  gulls: [], whales: [], fishes: [],
  init(scene) {
    this.scene = scene;
    for (let i = 0; i < 6; i++) {
      const g = gullModel(); g.visible = false; scene.add(g);
      this.gulls.push({ obj: g, active: false, a: rand(0, 6), r: rand(8, 20), h: rand(6, 14), sp: rand(0.25, 0.45), center: new THREE.Vector3(), mode: 'circle', hp: 1, flap: rand(0, 6) });
    }
    // fish school (instanced)
    const fg = lathe([[0, -0.12], [0.03, -0.08], [0.035, 0.02], [0.02, 0.09], [0, 0.12]], 6); fg.rotateX(Math.PI / 2); fg.scale(0.5, 1, 1);
    this.fishMesh = new THREE.InstancedMesh(fg, plain(0x8fb4c4, { roughness: 0.3, metalness: 0.4, key: 'school' }), 120);
    this.fishMesh.count = 0; this.fishMesh.frustumCulled = false; scene.add(this.fishMesh);
    for (let i = 0; i < 120; i++) this.fishes.push({ o: new THREE.Vector3(rand(-4, 4), rand(-1, 1), rand(-4, 4)), ph: rand(0, 6), sp: rand(0.8, 1.2) });
    // jellyfish bloom
    const jg = new THREE.SphereGeometry(0.22, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2);
    this.jellyMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.4, 1.4, 1.6), transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending });
    this.jelly = new THREE.InstancedMesh(jg, this.jellyMat, 60); this.jelly.count = 0; this.jelly.frustumCulled = false; scene.add(this.jelly);
    this.jellies = []; for (let i = 0; i < 60; i++) this.jellies.push({ p: new THREE.Vector3(rand(-40, 40), rand(-4, -0.6), rand(-40, 40)), ph: rand(0, 6), s: rand(0.6, 1.4) });
    G.fauna = this;
  },
  spawnWhale() {
    const obj = whaleModel(); this.scene.add(obj);
    const side = chance(0.5) ? 1 : -1;
    const a = rand(0, Math.PI * 2);
    const w = { obj, pos: new THREE.Vector3(Math.cos(a) * 140, -3, Math.sin(a) * 140), dir: new THREE.Vector3(-Math.cos(a + side * 0.35), 0, -Math.sin(a + side * 0.35)), t: 0, nextBlow: 4, nextBreach: rand(10, 20), vy: 0, breach: false };
    this.whales.push(w);
    audio.play('whale', { pos: w.pos, vol: 1, ref: 30 });
    return w;
  },
  hitRay(o, d, reach) {
    for (const g of this.gulls) {
      if (!g.active) continue;
      const c = g.obj.position; const t = c.clone().sub(o).dot(d);
      if (t > 0 && t < reach && o.clone().addScaledVector(d, t).distanceTo(c) < 0.5) {
        g.mode = 'flee'; g.fleeT = 6; audio.play(['gull1', 'gull2'], { pos: c, vol: 0.8 }); particles.splinters(c, 6, [0.95, 0.95, 0.95]); G.bus.emit('stat', 'gullscare');
        return true;
      }
    }
    return false;
  },
  update(dt, flow, cam) {
    // gulls: circle islands, or raft crops; some dive for crops
    const near = islands.nearest();
    const crops = raft.stations.filter((s) => s.id === 'crop' && s.data.plants && s.data.plants.some((p) => p && p.t > 0.35));
    const want = (near && near.dist < 220 ? 4 : 0) + (crops.length ? 2 : 0) + (env_day() ? 1 : 0);
    let i = 0;
    for (const g of this.gulls) {
      const should = i++ < want;
      if (should && !g.active) { g.active = true; g.obj.visible = true; g.mode = 'circle'; g.obj.position.set(rand(-60, 60), 30, rand(-60, 60)); g.raidT = rand(30, 80); }
      if (!should && g.active && g.mode !== 'flee') { g.mode = 'leave'; }
      if (!g.active) continue;
      g.flap += dt * (g.mode === 'raid' ? 14 : 8);
      const w = g.obj.userData.wings; const fl = Math.sin(g.flap) * 0.6 * (g.mode === 'glide' ? 0.2 : 1);
      w[0].rotation.z = fl; w[1].rotation.z = -fl;
      let target;
      if (g.mode === 'circle') {
        const c = near && near.dist < 220 ? near.isle.pos : _v.set(raft.center.x, 0, raft.center.y);
        g.a += dt * g.sp;
        target = new THREE.Vector3(c.x + Math.cos(g.a) * g.r * (near && near.dist < 220 ? 2.4 : 1), g.h, c.z + Math.sin(g.a) * g.r * (near && near.dist < 220 ? 2.4 : 1));
        if (crops.length && G.settings.difficulty !== 'peaceful') { g.raidT -= dt; if (g.raidT <= 0) { g.mode = 'raid'; g.crop = crops[Math.floor(Math.random() * crops.length)]; audio.play('gull2', { pos: g.obj.position, vol: 0.8 }); G.bus.emit('gull:raid'); } }
        if (Math.random() < dt * 0.05) audio.play(['gull1', 'gull2'], { pos: g.obj.position, vol: 0.5, ref: 10 });
      } else if (g.mode === 'raid') {
        if (!g.crop || !raft.stations.includes(g.crop)) { g.mode = 'circle'; g.raidT = 40; }
        else {
          target = raft.stationWorldPos(g.crop, new THREE.Vector3()).add(new THREE.Vector3(0, 0.6, 0));
          if (g.obj.position.distanceTo(target) < 0.8) {
            g.eatT = (g.eatT || 0) + dt;
            if (g.eatT > 6) { const pl = g.crop.data.plants; const k = pl.findIndex((p) => p && p.t > 0.35); if (k >= 0) { pl[k] = null; G.bus.emit('gull:ate'); } g.eatT = 0; g.mode = 'flee'; g.fleeT = 8; }
          }
        }
      } else if (g.mode === 'flee' || g.mode === 'leave') {
        target = g.obj.position.clone().add(new THREE.Vector3(g.obj.position.x * 0.5 + 10, 6, g.obj.position.z * 0.5 + 10));
        g.fleeT = (g.fleeT || 5) - dt;
        if (g.mode === 'flee' && g.fleeT <= 0) { g.mode = 'circle'; g.raidT = rand(40, 90); }
        if (g.obj.position.length() > 150) { g.active = false; g.obj.visible = false; }
      }
      if (target) {
        const dir = target.clone().sub(g.obj.position); const dist = dir.length();
        const sp = g.mode === 'raid' ? 9 : 7;
        if (dist > 0.01) { dir.multiplyScalar(Math.min(sp * dt, dist) / dist); g.obj.position.add(dir); g.obj.lookAt(target); }
      }
      g.obj.position.x += flow.x * dt * 0.0; g.obj.position.z += flow.y * dt * 0.0;
    }
    // fish schools near islands (underwater), visible when diving
    const m = new THREE.Matrix4(); let n = 0;
    if (near && near.dist < 60) {
      const c = near.isle.pos;
      const center = _v.set(c.x + Math.cos(G.t * 0.1) * (near.isle.R * 1.25), -3.5, c.z + Math.sin(G.t * 0.1) * (near.isle.R * 1.25));
      for (const f of this.fishes) {
        const t = G.t * f.sp + f.ph;
        const p = new THREE.Vector3(center.x + f.o.x + Math.sin(t) * 1.5, center.y + f.o.y + Math.sin(t * 1.3) * 0.3, center.z + f.o.z + Math.cos(t) * 1.5);
        const dir = new THREE.Vector3(Math.cos(t), 0, -Math.sin(t));
        m.lookAt(new THREE.Vector3(), dir, new THREE.Vector3(0, 1, 0)); m.setPosition(p);
        this.fishMesh.setMatrixAt(n++, m);
      }
    }
    this.fishMesh.count = n; this.fishMesh.instanceMatrix.needsUpdate = true;
    // whales
    for (const w of this.whales.slice()) {
      w.t += dt;
      w.pos.addScaledVector(w.dir, 3.2 * dt);
      w.pos.x += flow.x * dt; w.pos.z += flow.y * dt;
      w.nextBreach -= dt; w.nextBlow -= dt;
      const surf = ocean.heightAt(w.pos.x, w.pos.z);
      if (!w.breach) {
        w.pos.y += ((surf - 1.6 + Math.sin(w.t * 0.4) * 0.8) - w.pos.y) * dt;
        if (w.nextBreach <= 0 && w.pos.length() < 90) { w.breach = true; w.vy = 9; ocean.splash(_v.copy(w.pos).setY(surf), 3); audio.play('whale', { pos: w.pos, vol: 1, ref: 30, rate: 0.9 }); G.bus.emit('whale:breach'); }
      } else {
        w.vy -= 9.8 * dt; w.pos.y += w.vy * dt;
        if (w.pos.y < surf - 1.5 && w.vy < 0) { w.breach = false; w.nextBreach = rand(18, 30); ocean.splash(_v.copy(w.pos).setY(surf), 4); audio.play('splash_big', { pos: w.pos, vol: 1, rate: 0.6 }); }
      }
      if (w.nextBlow <= 0) { w.nextBlow = rand(6, 10); for (let k = 0; k < 18; k++) particles.normal.emit(w.pos.x + w.dir.x * 4, surf + 0.5, w.pos.z + w.dir.z * 4, rand(-0.4, 0.4), rand(5, 8), rand(-0.4, 0.4), 0.95, 0.97, 1, 0.5, rand(0.3, 0.6), rand(1, 1.8), 6, 0.6, 3); }
      ocean.addFoam(w.pos.x, w.pos.z, 3, 0.08);
      w.obj.position.copy(w.pos);
      w.obj.rotation.set(w.breach ? -clamp(w.vy * 0.08, -0.8, 0.8) : Math.sin(w.t * 0.4) * 0.06, Math.atan2(w.dir.x, w.dir.z), w.breach ? 0.4 : 0);
      w.obj.userData.tail.rotation.x = Math.sin(w.t * 1.4) * 0.3;
      if (w.pos.length() > 260 && w.t > 20) { this.scene.remove(w.obj); this.whales.splice(this.whales.indexOf(w), 1); }
    }
    // jellyfish at night near the raft
    const env = G.env; const show = env && env.night > 0.6 && G.state.jellyBloom;
    let jc = 0;
    if (show) {
      for (const j of this.jellies) {
        j.p.x += flow.x * dt; j.p.z += flow.y * dt;
        if (Math.hypot(j.p.x, j.p.z) > 50) { const a = rand(0, 6); j.p.x = -flow.x * 10 + Math.cos(a) * rand(10, 45); j.p.z = -flow.y * 10 + Math.sin(a) * rand(10, 45); }
        const pulse = 1 + Math.sin(G.t * 2 + j.ph) * 0.15;
        m.makeScale(j.s * pulse, j.s / pulse, j.s * pulse); m.setPosition(j.p.x, j.p.y + Math.sin(G.t * 0.5 + j.ph) * 0.3, j.p.z);
        this.jelly.setMatrixAt(jc++, m);
        if (G.player.mode === 'swim' && G.player.world.distanceTo(j.p) < 1.0) { G.player.damage(dt * 6, 'jelly'); }
      }
    }
    this.jelly.count = jc; this.jelly.instanceMatrix.needsUpdate = true;
    this.jellyMat.opacity = 0.35 + 0.2 * Math.sin(G.t * 1.5);
  }
};
function env_day() { return G.env && G.env.night < 0.5; }
