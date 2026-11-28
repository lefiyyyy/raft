// Raft pets from the shop: Pinch the hermit crab wanders the deck, Skipper
// the gull perches on the raft and squawks a warning when the shark hunts.
import * as THREE from 'three';
import { G, C } from '../core/ctx.js';
import { plain, MAT } from '../core/assets.js';
import { mesh, group } from './models.js';
import { raft } from './raft.js';
import { profile } from './profile.js';
import { particles } from '../world/particles.js';
import { audio } from '../core/audio.js';
import { shark } from './shark.js';
import { rand, pick } from '../core/util.js';

const _v = new THREE.Vector3();

export function crabModel() {
  const shell = plain(0xd8562a, { roughness: 0.45, key: 'crab' }), dark = plain(0x7a2a14, { roughness: 0.6, key: 'crabd' });
  const body = mesh(new THREE.SphereGeometry(0.11, 14, 10), shell); body.scale.set(1.3, 0.55, 1); body.position.y = 0.09;
  const g = group(body);
  const shellMat = plain(0xe8d2a8, { roughness: 0.6, key: 'crabs' }), stripe = plain(0xb07a4a, { roughness: 0.6, key: 'crabst' });
  const sh1 = mesh(new THREE.SphereGeometry(0.1, 14, 10), shellMat); sh1.scale.set(1.2, 0.95, 1); sh1.position.set(-0.05, 0.17, 0); g.add(sh1);
  const sh2 = mesh(new THREE.SphereGeometry(0.06, 12, 8), stripe); sh2.position.set(-0.1, 0.24, 0); g.add(sh2);
  const sh3 = mesh(new THREE.ConeGeometry(0.035, 0.07, 10), shellMat); sh3.position.set(-0.13, 0.29, 0); sh3.rotation.z = 0.5; g.add(sh3);
  const band = mesh(new THREE.TorusGeometry(0.1, 0.012, 6, 20), stripe); band.position.set(-0.05, 0.17, 0); band.rotation.y = Math.PI / 2; g.add(band);
  const legs = [];
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
    const l = mesh(new THREE.CylinderGeometry(0.008, 0.006, 0.12, 5), dark);
    const holder = new THREE.Group(); holder.position.set((i - 1) * 0.07, 0.08, s * 0.1); holder.add(l); l.position.y = -0.04; l.rotation.x = s * 0.9;
    g.add(holder); legs.push({ h: holder, s, i });
  }
  const claws = [];
  for (const s of [-1, 1]) {
    const arm = new THREE.Group(); arm.position.set(0.14, 0.1, s * 0.06);
    const c = mesh(new THREE.SphereGeometry(0.045, 10, 8), shell); c.scale.set(1.4, 0.8, 0.9); c.position.x = 0.05; arm.add(c);
    g.add(arm); claws.push(arm);
  }
  for (const s of [-1, 1]) { const e = mesh(new THREE.SphereGeometry(0.014, 8, 6), MAT.black); e.position.set(0.12, 0.17, s * 0.03); g.add(e); const st = mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.06, 4), dark); st.position.set(0.12, 0.14, s * 0.03); g.add(st); }
  g.userData = { legs, claws };
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}

export function perchedGullModel() {
  const white = plain(0xf2f2ee, { roughness: 0.6, key: 'pgull' }), grey = plain(0x8a9096, { roughness: 0.6, key: 'pgullg' }), beak = plain(0xe8b030, { key: 'pbeak' }), leg = plain(0xe0a040, { key: 'pleg' });
  const body = mesh(new THREE.SphereGeometry(0.13, 12, 10), white); body.scale.set(0.85, 0.9, 1.7); body.position.y = 0.2;
  const head = mesh(new THREE.SphereGeometry(0.075, 10, 8), white); head.position.set(0, 0.34, 0.15);
  const bk = mesh(new THREE.ConeGeometry(0.018, 0.09, 6), beak); bk.rotation.x = Math.PI / 2; bk.position.set(0, 0.33, 0.25);
  const wingL = mesh(new THREE.SphereGeometry(0.1, 10, 6), grey); wingL.scale.set(0.3, 0.5, 1.4); wingL.position.set(0.1, 0.23, -0.02);
  const wingR = wingL.clone(); wingR.position.x = -0.1;
  const tail = mesh(new THREE.ConeGeometry(0.05, 0.16, 5), grey); tail.rotation.x = -Math.PI / 2 - 0.3; tail.position.set(0, 0.2, -0.24);
  const g = group(body, head, bk, wingL, wingR, tail);
  for (const s of [-1, 1]) { const l = mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.12, 4), leg); l.position.set(s * 0.04, 0.06, 0.02); g.add(l); }
  for (const s of [-1, 1]) { const e = mesh(new THREE.SphereGeometry(0.011, 6, 5), MAT.black); e.position.set(s * 0.045, 0.36, 0.2); g.add(e); }
  g.userData = { head, wingL, wingR };
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}

export const pets = {
  pet: null, id: null, petT: 0,
  sync() {
    const want = profile.equipped('pet');
    if (want === this.id) return;
    if (this.pet) { raft.group.remove(this.pet.obj); this.pet = null; }
    this.id = want;
    if (!want) return;
    const obj = want === 'pet_crab' ? crabModel() : perchedGullModel();
    raft.group.add(obj);
    this.pet = { obj, kind: want, target: null, wait: 1, t: 0, name: want === 'pet_crab' ? 'Pinch' : 'Skipper', flap: 0 };
    this.place();
  },
  place() {
    const c = pick([...raft.cells.values()]);
    if (!c || !this.pet) return;
    const p = this.pet;
    if (p.kind === 'pet_gull') {
      const outer = raft.outerCells(); const oc = pick(outer.length ? outer : [c]);
      p.obj.position.set(oc.x * C.TILE + rand(-0.6, 0.6), C.DECK, oc.z * C.TILE + rand(-0.6, 0.6));
      p.obj.rotation.y = rand(0, Math.PI * 2);
    } else p.obj.position.set(c.x * C.TILE, C.DECK, c.z * C.TILE);
  },
  update(dt) {
    this.sync();
    const p = this.pet; if (!p) return;
    p.t += dt; this.petT = Math.max(0, this.petT - dt);
    const lp = p.obj.position;
    if (!raft.cellAt(lp.x, lp.z)) this.place();
    if (p.kind === 'pet_crab') {
      const ud = p.obj.userData;
      if (!p.target || p.wait > 0) {
        p.wait -= dt;
        if (p.wait <= 0 || !p.target) {
          const c = pick([...raft.cells.values()]);
          p.target = new THREE.Vector3(c.x * C.TILE + rand(-0.6, 0.6), C.DECK, c.z * C.TILE + rand(-0.6, 0.6)); p.wait = 0;
        }
        ud.claws.forEach((cl, i) => { cl.rotation.z = Math.max(0, Math.sin(p.t * 6 + i)) * 0.5; });
      } else {
        const d = _v.copy(p.target).sub(lp); d.y = 0; const dist = d.length();
        if (dist < 0.05) { p.target = null; p.wait = rand(1.5, 5); }
        else {
          d.multiplyScalar(Math.min(dist, 0.35 * dt) / dist); lp.add(d);
          const yaw = Math.atan2(d.x, d.z) - Math.PI / 2; // crabs walk sideways
          p.obj.rotation.y += ((yaw - p.obj.rotation.y + Math.PI * 3) % (Math.PI * 2) - Math.PI) * Math.min(1, dt * 4);
          ud.legs.forEach((l) => { l.h.rotation.z = Math.sin(p.t * 22 + l.i * 2 + l.s) * 0.4; });
        }
      }
      lp.y = C.DECK;
    } else {
      const ud = p.obj.userData;
      ud.head.rotation.y = Math.sin(p.t * 0.7) * 0.6;
      p.flap = Math.max(0, p.flap - dt);
      const f = p.flap > 0 ? Math.sin(p.t * 30) * 0.9 : 0;
      ud.wingL.rotation.z = f; ud.wingR.rotation.z = -f;
      // alarm when the shark hunts
      if (shark.alive && shark.threat > 0.75 && p.t - (p.alarm || -99) > 8) { p.alarm = p.t; p.flap = 1.2; audio.play('gull2', { vol: 0.8, pos: raft.toWorld(_v.copy(lp)) }); }
      if (Math.random() < dt * 0.04) { p.flap = 0.6; audio.play('gull1', { vol: 0.4, pos: raft.toWorld(_v.copy(lp)) }); }
      // hop away when the player steps too close
      const pl = G.player;
      if (pl && pl.platform === 'raft' && Math.hypot(pl.pos.x - lp.x, pl.pos.z - lp.z) < 0.7 && p.t - (p.hop || -9) > 3) { p.hop = p.t; p.flap = 0.8; this.place(); }
    }
  },
  // returns ray distance for interaction or -1
  rayHit(o, d, reach) {
    if (!this.pet) return -1;
    raft.toWorld(_v.copy(this.pet.obj.position)); _v.y += 0.2;
    const t = _v.clone().sub(o).dot(d);
    if (t < 0 || t > reach) return -1;
    return o.clone().addScaledVector(d, t).distanceTo(_v) < 0.45 ? t : -1;
  },
  petIt() {
    const p = this.pet; if (!p) return;
    raft.toWorld(_v.copy(p.obj.position)); _v.y += 0.35;
    for (let i = 0; i < 6; i++) particles.glowDot(_v.clone().add(new THREE.Vector3(rand(-0.15, 0.15), rand(0, 0.2), rand(-0.15, 0.15))), [1, 0.35, 0.55], 0.07, 1.2, 0.6);
    audio.play(p.kind === 'pet_gull' ? 'gull1' : 'pop', { vol: 0.6, rate: 1.3 });
    if (p.kind === 'pet_gull') p.flap = 0.5;
    if (this.petT <= 0) { this.petT = 120; profile.addPearls(3, p.name + ' loves you'); G.bus.emit('floattext', '+3 ♥', 'pearl'); }
  }
};
