// Floating flotsam that drifts toward and past the raft: planks, plastic,
// palm leaves, scrap, barrels, crates, bottles and the golden tide chests.
import * as THREE from 'three';
import { G, C } from '../core/ctx.js';
import { ocean } from './ocean.js';
import { particles } from './particles.js';
import { itemModel, barrelModel, crateModel } from '../game/models.js';
import { raft, SIDES } from '../game/raft.js';
import { inv } from '../game/inventory.js';
import { loot } from '../game/items.js';
import { audio } from '../core/audio.js';
import { rand, weightedPick, chance } from '../core/util.js';

const KINDS = [['plank', 30], ['plastic', 28], ['leaf', 22], ['scrap', 7], ['barrel', 6.5], ['crate', 1.3], ['bottle', 1.1], ['lucky', 0.55]];
const KINDS_LUCKY = [['plank', 26], ['plastic', 24], ['leaf', 18], ['scrap', 9], ['barrel', 13], ['crate', 3.5], ['bottle', 1.5], ['lucky', 2.6]];
const RADIUS = { plank: 0.55, plastic: 0.3, leaf: 0.55, scrap: 0.35, barrel: 0.45, crate: 0.5, bottle: 0.2, tide: 0.55, supply: 0.6, lucky: 0.5 };
const NAMES = { barrel: 'Barrel', crate: 'Crate', bottle: 'Message in a Bottle', tide: 'Tide Chest', supply: 'Supply Crate', lucky: 'Lucky Flotsam' };
let goldMat = null;
const _v = new THREE.Vector3(), _s = new THREE.Vector2();

export const debris = {
  list: [], spawnAcc: 0, boost: 0,

  init(scene) { this.scene = scene; },

  makeObj(kind) {
    let o;
    if (kind === 'barrel') { o = barrelModel(); o.rotation.z = Math.PI / 2; }
    else if (kind === 'lucky') { o = barrelModel(); o.rotation.z = Math.PI / 2; goldMat = goldMat || new THREE.MeshStandardMaterial({ color: 0xffc94a, metalness: 1, roughness: 0.22, emissive: 0x6a4200, emissiveIntensity: 0.6 }); o.traverse((m) => { if (m.isMesh) m.material = goldMat; }); }
    else if (kind === 'crate') o = crateModel(false);
    else if (kind === 'tide' || kind === 'supply') o = crateModel(true);
    else if (kind === 'leaf') { o = itemModel('leaf'); o.scale.setScalar(1.25); }
    else if (kind === 'plank') {
      o = new THREE.Group();
      const n = chance(0.35) ? 2 : 1;
      for (let i = 0; i < n; i++) { const p = itemModel('plank'); p.position.set(0, i * 0.05, (i - (n - 1) / 2) * 0.22); p.rotation.y = rand(-0.2, 0.2); o.add(p); }
    } else { o = itemModel(kind); o.scale.setScalar(kind === 'bottle' ? 1.4 : 1.3); }
    const wrap = new THREE.Group(); wrap.add(o);
    wrap.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = false; } });
    return wrap;
  },

  spawn(kind, x, z) {
    const obj = this.makeObj(kind);
    this.scene.add(obj);
    const it = { kind, obj, pos: new THREE.Vector3(x, 0, z), radius: RADIUS[kind] || 0.4, yaw: rand(0, Math.PI * 2), spin: rand(-0.15, 0.15), phase: rand(0, 10), drift: new THREE.Vector2(rand(-0.15, 0.15), rand(-0.15, 0.15)), hooked: false, sink: { barrel: 0.18, crate: 0.15, tide: 0.12, supply: 0.1 }[kind] || 0.02, age: 0 };
    if (kind === 'supply') it.smoke = true;
    this.list.push(it);
    return it;
  },

  remove(it) {
    const i = this.list.indexOf(it); if (i >= 0) this.list.splice(i, 1);
    this.scene.remove(it.obj);
  },

  // grant the contents of a piece of debris
  collect(it, quiet = false) {
    this.remove(it);
    const k = it.kind;
    if (['plank', 'plastic', 'leaf', 'scrap'].includes(k)) {
      const n = k === 'plank' && it.obj.children[0] && it.obj.children[0].children.length > 1 ? 2 : 1;
      const left = inv.add(k, n);
      if (left) G.bus.emit('toast', 'Inventory full');
      G.bus.emit('stat', 'debris');
      return;
    }
    if (k === 'bottle') { inv.add('bottle', 1); G.bus.emit('stat', 'debris'); return; }
    const table = k === 'tide' ? 'tide' : k === 'supply' ? 'supply' : k === 'crate' ? 'crate' : k === 'lucky' ? 'lucky' : 'barrel';
    G.bus.emit('openloot', table, NAMES[k]);
    G.bus.emit('stat', k === 'barrel' ? 'barrel' : 'debris');
    audio.play('wood_break', { vol: 0.6, rate: 1.2 });
  },

  update(dt, flow) {
    // spawning upstream of the raft
    const fl = Math.hypot(flow.x, flow.y);
    if (fl > 0.4 && G.started) {
      const lucky = G.state.boostT && G.state.boostT.lucky > 0;
      const target = 24 + this.boost * 18 + (lucky ? 12 : 0);
      const rate = (fl / 2.1) * (this.list.length < target ? 1.25 : 0.2) * (1 + this.boost * 2.5) * (lucky ? 1.5 : 1);
      this.spawnAcc += dt * rate;
      while (this.spawnAcc > 1) {
        this.spawnAcc -= 1;
        const ux = -flow.x / fl, uz = -flow.y / fl; // upstream direction
        const px = -uz, pz = ux;
        const d = rand(70, 115), lat = rand(-38, 38) * (chance(0.35) ? 0.35 : 1);
        const cx = raft.center.x + ux * d + px * lat, cz = raft.center.y + uz * d + pz * lat;
        if (chance(0.12 + this.boost * 0.3)) {
          // flotsam cluster
          const n = Math.floor(rand(3, 7));
          for (let i = 0; i < n; i++) this.spawn(weightedPick(KINDS.slice(0, 4)), cx + rand(-2.5, 2.5), cz + rand(-2.5, 2.5));
        } else this.spawn(weightedPick(lucky ? KINDS_LUCKY : KINDS), cx, cz);
      }
    }
    if (this.boost > 0) this.boost = Math.max(0, this.boost - dt / 70);
    const nets = raft.stations.filter((s) => s.id === 'net');
    const netPts = nets.map((s) => {
      const d = SIDES[s.edge.side];
      _v.set(s.edge.x * C.TILE + d[0] * (C.TILE * 0.5 + 0.62), 0, s.edge.z * C.TILE + d[1] * (C.TILE * 0.5 + 0.62)); raft.toWorld(_v);
      return { s, x: _v.x, z: _v.z, ax: Math.abs(d[1]) * 0.75 + 0.35, az: Math.abs(d[0]) * 0.75 + 0.35 };
    });
    for (let i = this.list.length - 1; i >= 0; i--) {
      const it = this.list[i];
      it.age += dt;
      if (!it.hooked) {
        it.pos.x += (flow.x + it.drift.x) * dt; it.pos.z += (flow.y + it.drift.y) * dt;
        // push away from the raft hull so items slide along it
        _v.copy(it.pos); raft.toLocal(_v);
        const hd = raft.hullDistance(_v.x, _v.z);
        if (hd < 0.2) {
          const c = raft.nearestCell(_v.x, _v.z);
          if (c) { const dx = _v.x - c.x * C.TILE, dz = _v.z - c.z * C.TILE; const l = Math.hypot(dx, dz) || 1; it.pos.x += (dx / l) * dt * 2.5; it.pos.z += (dz / l) * dt * 2.5; }
        }
        // nets
        for (const n of netPts) {
          if (Math.abs(it.pos.x - n.x) < n.ax + it.radius * 0.5 && Math.abs(it.pos.z - n.z) < n.az + it.radius * 0.5) {
            const items = n.s.data.items || (n.s.data.items = {});
            const total = Object.values(items).reduce((a, b) => a + b, 0);
            if (total < 16 && ['plank', 'plastic', 'leaf', 'scrap', 'bottle'].includes(it.kind)) {
              items[it.kind] = (items[it.kind] || 0) + 1; this.remove(it); G.bus.emit('stat', 'netted');
              audio.play('pop', { pos: _v.set(n.x, 0, n.z), vol: 0.3 });
              break;
            }
          }
        }
        if (!this.list.includes(it)) continue;
      }
      const wy = ocean.heightAt(it.pos.x, it.pos.z);
      it.pos.y = wy - it.sink + Math.sin(G.t * 1.7 + it.phase) * 0.02;
      ocean.slopeAt(it.pos.x, it.pos.z, _s);
      it.yaw += it.spin * dt;
      it.obj.position.copy(it.pos);
      it.obj.rotation.set(_s.y * 0.8 + Math.sin(G.t + it.phase) * 0.05, it.yaw, -_s.x * 0.8);
      if (it.kind === 'supply' && Math.random() < dt * 10) particles.smoke(_v.copy(it.pos).add(new THREE.Vector3(0, 0.6, 0)), [0.95, 0.35, 0.25], 0.5);
      if (it.kind === 'lucky' && Math.random() < dt * 6) particles.glowDot(_v.copy(it.pos).add(new THREE.Vector3(rand(-0.4, 0.4), 0.4, rand(-0.4, 0.4))), [1, 0.82, 0.3], 0.08, 1.4, 0.5);
      if ((it.kind === 'tide' || it.kind === 'bottle') && Math.random() < dt * 3) particles.glowDot(_v.copy(it.pos).add(new THREE.Vector3(rand(-0.3, 0.3), 0.3, rand(-0.3, 0.3))), it.kind === 'tide' ? [1, 0.8, 0.3] : [0.6, 0.9, 1], 0.06, 1.2);
      if (Math.random() < dt * 0.6) ocean.addFoam(it.pos.x, it.pos.z, it.radius * 1.6, 0.05);
      // despawn far downstream
      const dx = it.pos.x - raft.center.x, dz = it.pos.z - raft.center.y;
      const dd = Math.hypot(dx, dz);
      const down = fl > 0.1 ? (dx * flow.x + dz * flow.y) / fl : 0;
      if ((down > 45 && dd > 50) || dd > 180) this.remove(it);
    }
  },

  clear() { for (const it of this.list.slice()) this.remove(it); },
  near(p, r) { return this.list.filter((it) => !it.hooked && it.pos.distanceTo(p) < r); },
  rare(kind) { // spawn a special item a little upstream
    const fl = Math.hypot(G.flow.x, G.flow.y) || 1;
    const ux = fl > 0.3 ? -G.flow.x / fl : 1, uz = fl > 0.3 ? -G.flow.y / fl : 0;
    const d = fl > 0.3 ? 38 : 9;
    return this.spawn(kind, raft.center.x + ux * d + rand(-4, 4), raft.center.y + uz * d + rand(-4, 4));
  }
};
