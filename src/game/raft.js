// Raft structure: foundations, floors, walls, railings, pillars, stairs and
// placed stations. Handles buoyancy, collision queries and serialization.
import * as THREE from 'three';
import { G, C } from '../core/ctx.js';
import { ocean } from '../world/ocean.js';
import { particles } from '../world/particles.js';
import { audio } from '../core/audio.js';
import { MAT } from '../core/assets.js';
import { foundationParts, floorParts, wallParts, railingParts, pillarGeo, stairsGeo, stationModel, windowParts, doorParts, roofGeo } from './models.js';
import { ITEMS } from './items.js';
import { clamp, rand } from '../core/util.js';

const T = C.TILE;
const MAXI = 600;
const ck = (x, z) => x + ',' + z;
// multi-storey: floors / pillars / stairs / roofs are keyed by level as well
export const MAX_LVL = 4;
const lk = (l, x, z) => l + ':' + x + ',' + z;
export const lvlY = (l) => C.DECK + l * C.FLOOR_H;
const SOLID = { wall: 1, window: 1, door: 1 };
export const SIDES = [[1, 0], [0, 1], [-1, 0], [0, -1]]; // 0:+x 1:+z 2:-x 3:-z

// normalise an edge to side 0 or 1
export function edgeKey(lvl, x, z, side) {
  if (side === 2) { x -= 1; side = 0; } else if (side === 3) { z -= 1; side = 1; }
  return lvl + ':' + x + ',' + z + ':' + side;
}
export function parseEdge(k) { const [l, xz, s] = k.split(':'); const [x, z] = xz.split(',').map(Number); return { lvl: +l, x, z, side: +s }; }

function inst(geo, mat, cast = true) {
  const m = new THREE.InstancedMesh(geo, mat, MAXI);
  m.count = 0; m.castShadow = cast; m.receiveShadow = true; m.frustumCulled = false;
  return m;
}

export const raft = {
  cells: new Map(), floors: new Map(), edges: new Map(), pillars: new Map(), stairs: new Map(), roofs: new Map(),
  stations: [], occ: new Map(),
  group: new THREE.Group(),
  vy: 0, pitchV: 0, rollV: 0, center: new THREE.Vector2(),
  shake: 0,

  init(scene) {
    scene.add(this.group);
    this.inst = {};
    this.parts = [0, 1, 2].map((v) => foundationParts(v));
    const floatMats = [MAT.barrelBlue, MAT.plasticWhite, MAT.log];
    for (let v = 0; v < 3; v++) {
      this.inst['deck' + v] = inst(this.parts[v].deck, MAT.planks);
      this.inst['float' + v] = inst(this.parts[v].floats, floatMats[v]);
    }
    this.inst.beams = inst(this.parts[0].beams, MAT.wood);
    this.inst.ropes = inst(this.parts[0].ropes, MAT.rope, false);
    const fp = floorParts();
    this.inst.floorDeck = inst(fp.deck, MAT.planks); this.inst.floorBeam = inst(fp.beams, MAT.wood);
    const wp = wallParts();
    this.inst.wallPlank = inst(wp.planks, MAT.planks); this.inst.wallFrame = inst(wp.frame, MAT.woodDark);
    const rp = railingParts();
    this.inst.railWood = inst(rp.wood, MAT.wood); this.inst.railRope = inst(rp.rope, MAT.rope, false);
    this.inst.pillar = inst(pillarGeo(), MAT.log);
    this.inst.stairs = inst(stairsGeo(), MAT.planks);
    const wn = windowParts(); this.inst.winPlank = inst(wn.planks, MAT.planks); this.inst.winFrame = inst(wn.frame, MAT.woodDark); this.inst.winGlass = inst(wn.glass, MAT.glass, false);
    const dp = doorParts(); this.inst.doorPlank = inst(dp.planks, MAT.planks); this.inst.doorFrame = inst(dp.frame, MAT.woodDark);
    const rf = roofGeo(); this.inst.roof = inst(rf.thatch, MAT.thatch); this.inst.roofCap = inst(rf.cap, MAT.woodDark);
    for (const k in this.inst) {
      this.group.add(this.inst[k]);
      if (k.startsWith('deck')) { this.inst[k].instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAXI * 3).fill(1), 3); }
    }
  },

  reset() {
    for (const s of this.stations) this.group.remove(s.obj);
    this.cells.clear(); this.floors.clear(); this.edges.clear(); this.pillars.clear(); this.stairs.clear(); this.roofs.clear();
    this.stations = []; this.occ.clear();
  },

  newRaft() {
    this.reset();
    for (const [x, z] of [[0, 0], [1, 0], [0, 1], [1, 1]]) this.addCell(x, z, true);
    this.rebuild();
  },

  addCell(x, z, quiet = false) {
    this.cells.set(ck(x, z), { x, z, hp: 100, v: Math.abs((x * 7 + z * 13) % 3) });
    if (!quiet) this.rebuild();
  },
  hasCell(x, z) { return this.cells.has(ck(x, z)); },
  cellAt(lx, lz) { return this.cells.get(ck(Math.round(lx / T), Math.round(lz / T))); },

  // ---------- rebuild render instances + footprint ----------
  rebuild() {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    const cnt = {};
    const put = (key, mat, color) => {
      const im = this.inst[key]; const i = cnt[key] || 0; if (i >= MAXI) return;
      im.setMatrixAt(i, mat); if (color && im.instanceColor) im.setColorAt(i, color); cnt[key] = i + 1;
    };
    const col = new THREE.Color();
    let sx = 0, sz = 0;
    for (const c of this.cells.values()) {
      p.set(c.x * T, 0, c.z * T); q.setFromAxisAngle(up, ((c.x + c.z) % 2) * Math.PI); m.compose(p, q, s);
      const k = c.hp / 100;
      col.setRGB(0.55 + 0.45 * k, 0.45 + 0.55 * k, 0.4 + 0.6 * k);
      put('deck' + c.v, m, col); put('float' + c.v, m); put('beams', m); put('ropes', m);
      sx += c.x; sz += c.z;
    }
    for (const f of this.floors.values()) { p.set(f.x * T, lvlY(f.lvl), f.z * T); q.identity(); m.compose(p, q, s); put('floorDeck', m); put('floorBeam', m); }
    for (const r of this.roofs.values()) { p.set(r.x * T, lvlY(r.lvl), r.z * T); q.identity(); m.compose(p, q, s); put('roof', m); put('roofCap', m); }
    for (const [k, e] of this.edges) {
      if (e.type === 'net') continue;
      const ed = parseEdge(k);
      const y = lvlY(ed.lvl);
      if (ed.side === 0) { p.set((ed.x + 0.5) * T, y, ed.z * T); q.setFromAxisAngle(up, Math.PI / 2); }
      else { p.set(ed.x * T, y, (ed.z + 0.5) * T); q.identity(); }
      m.compose(p, q, s);
      if (e.type === 'wall') { put('wallPlank', m); put('wallFrame', m); }
      else if (e.type === 'window') { put('winPlank', m); put('winFrame', m); put('winGlass', m); }
      else if (e.type === 'door') { put('doorPlank', m); put('doorFrame', m); }
      else { put('railWood', m); put('railRope', m); }
    }
    for (const pl of this.pillars.values()) { p.set((pl.i - 0.5) * T, lvlY(pl.lvl), (pl.j - 0.5) * T); q.identity(); m.compose(p, q, s); put('pillar', m); }
    for (const st of this.stairs.values()) { p.set(st.x * T, lvlY(st.lvl), st.z * T); q.setFromAxisAngle(up, -st.rot * Math.PI / 2); m.compose(p, q, s); put('stairs', m); }
    for (const k in this.inst) {
      const im = this.inst[k]; im.count = cnt[k] || 0; im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.computeBoundingSphere();
    }
    const n = Math.max(1, this.cells.size);
    this.center.set((sx / n) * T, (sz / n) * T);
    let r = 0; for (const c of this.cells.values()) r = Math.max(r, Math.hypot(c.x * T - this.center.x, c.z * T - this.center.y));
    this.radius = r + T * 0.7;
    ocean.setFootprint([...this.cells.values()]);
    G.bus.emit('raft:changed');
  },

  // ---------- buoyancy ----------
  update(dt) {
    const L = Math.max(1.6, Math.min(this.radius || 2, 7) * 0.75);
    const cx = this.center.x, cz = this.center.y;
    const h0 = ocean.heightAt(cx, cz);
    const hf = ocean.heightAt(cx, cz - L), hb = ocean.heightAt(cx, cz + L);
    const hl = ocean.heightAt(cx - L, cz), hr = ocean.heightAt(cx + L, cz);
    const size = this.cells.size;
    const inertia = 1 / (1 + size * 0.035);
    const targetY = (h0 * 0.5 + (hf + hb + hl + hr) * 0.125) * (0.55 + 0.45 * inertia) - 0.02;
    const targetPitch = Math.atan2(hb - hf, 2 * L) * (0.4 + 0.6 * inertia);
    const targetRoll = Math.atan2(hl - hr, 2 * L) * (0.4 + 0.6 * inertia);
    // critically-damped springs
    const k = 22, d = 7.5;
    const n = Math.max(1, Math.ceil(dt / (1 / 120))), h = dt / n;
    for (let i = 0; i < n; i++) {
      this.vy += ((targetY - this.group.position.y) * k - this.vy * d) * h;
      this.group.position.y += this.vy * h;
      this.pitchV += ((targetPitch - this.group.rotation.x) * k - this.pitchV * d) * h;
      this.group.rotation.x += this.pitchV * h;
      this.rollV += ((targetRoll - this.group.rotation.z) * k - this.rollV * d) * h;
      this.group.rotation.z += this.rollV * h;
    }
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt * 2.5);
      this.group.rotation.z += Math.sin(G.t * 40) * 0.012 * this.shake;
      this.group.position.y += Math.sin(G.t * 33) * 0.02 * this.shake;
    }
    this.group.updateMatrixWorld(true);
    U_RAFT.value = this.group.position.y;
  },

  toWorld(v) { return v.applyMatrix4(this.group.matrixWorld); },
  toLocal(v) { return this.group.worldToLocal(v); },

  // ---------- walkable surface query (local space) ----------
  groundAt(lx, lz, feetY, radius = 0.25) {
    let best = -Infinity;
    const cx = Math.round(lx / T), cz = Math.round(lz / T);
    // allow standing near edges (radius tolerance)
    const fx = lx / T - cx, fz = lz / T - cz;
    const over = (x, z) => this.cells.has(ck(x, z));
    let onCell = over(cx, cz);
    if (!onCell) {
      const ex = Math.abs(fx) > 0.5 - radius / T ? Math.sign(fx) : 0;
      // nearest neighbouring cell within tolerance
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx + dx, nz = cz + dz;
        if (over(nx, nz) && Math.abs(lx - nx * T) < T / 2 + radius * 0.6 && Math.abs(lz - nz * T) < T / 2 + radius * 0.6) onCell = true;
      }
      void ex;
    }
    if (onCell && feetY > C.DECK - 0.6) best = C.DECK;
    const near = (has, l) => { for (const [dx, dz] of SIDES) { const nx = cx + dx, nz = cz + dz; if (has(l, nx, nz) && Math.abs(lx - nx * T) < T / 2 + radius * 0.6 && Math.abs(lz - nz * T) < T / 2 + radius * 0.6) return true; } return false; };
    const fl = (l, x, z) => this.floors.has(lk(l, x, z));
    for (let l = 0; l <= MAX_LVL; l++) {
      const st = this.stairs.get(lk(l, cx, cz));
      if (st) {
        const d = SIDES[(st.rot + 3) % 4]; // ascend direction (towards -z at rot 0)
        const t = clamp(0.5 + (fx * d[0] + fz * d[1]), 0, 1);
        const h = lvlY(l) + t * C.FLOOR_H;
        if (feetY > h - 0.55) best = Math.max(best, h);
      }
      if (l === 0) continue;
      const fy = lvlY(l);
      if (feetY > fy - 0.4 && (fl(l, cx, cz) || near(fl, l))) best = Math.max(best, fy);
    }
    return best === -Infinity ? null : best;
  },
  // underside of the nearest floor above the player
  ceilingAt(lx, lz, feetY) {
    const cx = Math.round(lx / T), cz = Math.round(lz / T);
    for (let l = 1; l <= MAX_LVL; l++) {
      if (this.floors.has(lk(l, cx, cz)) && feetY < lvlY(l) - 1) return lvlY(l) - 0.2;
    }
    return Infinity;
  },

  // resolve a player circle against walls, railings and stations (local space)
  collide(pos, r, feetY, height = 1.75) {
    const near = (x, z) => Math.abs(pos.x - x) < T * 1.5 && Math.abs(pos.z - z) < T * 1.5;
    for (const [k, e] of this.edges) {
      if (e.type === 'net') continue;
      const ed = parseEdge(k);
      const y0 = lvlY(ed.lvl); const y1 = y0 + (SOLID[e.type] ? 2.35 : 1.0);
      if (feetY > y1 - 0.05 || feetY + height < y0) continue;
      let ax, az, bx, bz;
      if (ed.side === 0) { ax = bx = (ed.x + 0.5) * T; az = (ed.z - 0.5) * T; bz = (ed.z + 0.5) * T; }
      else { az = bz = (ed.z + 0.5) * T; ax = (ed.x - 0.5) * T; bx = (ed.x + 0.5) * T; }
      if (!near((ax + bx) / 2, (az + bz) / 2)) continue;
      // closest point on segment
      const sx = bx - ax, sz = bz - az; const L2 = sx * sx + sz * sz;
      let t = clamp(((pos.x - ax) * sx + (pos.z - az) * sz) / L2, 0, 1);
      if (e.type === 'door' && t > 0.27 && t < 0.73) { if (feetY + height < y0 + 2.0) continue; } // walk through the doorway
      const qx = ax + sx * t, qz = az + sz * t;
      const dx = pos.x - qx, dz = pos.z - qz; const d = Math.hypot(dx, dz);
      const rr = r + 0.06;
      if (d < rr && d > 1e-5) { pos.x = qx + (dx / d) * rr; pos.z = qz + (dz / d) * rr; }
    }
    for (const s of this.stations) {
      if (!s.box) continue;
      const b = s.box;
      if (feetY > b.y1 - 0.25 || feetY + height < b.y0) continue;
      const qx = clamp(pos.x, b.x0, b.x1), qz = clamp(pos.z, b.z0, b.z1);
      const dx = pos.x - qx, dz = pos.z - qz; const d = Math.hypot(dx, dz);
      if (d < r) {
        if (d > 1e-5) { pos.x = qx + (dx / d) * r; pos.z = qz + (dz / d) * r; }
        else { pos.x += r; }
      }
    }
    // pillars
    for (const pl of this.pillars.values()) {
      if (feetY > lvlY(pl.lvl + 1) - 0.3 || feetY + height < lvlY(pl.lvl)) continue;
      const px = (pl.i - 0.5) * T, pz = (pl.j - 0.5) * T;
      const dx = pos.x - px, dz = pos.z - pz, d = Math.hypot(dx, dz), rr = r + 0.1;
      if (d < rr && d > 1e-5) { pos.x = px + (dx / d) * rr; pos.z = pz + (dz / d) * rr; }
    }
  },

  // distance (local xz) from a point to the raft hull; negative when inside
  hullDistance(lx, lz) {
    let best = Infinity;
    for (const c of this.cells.values()) {
      const dx = Math.abs(lx - c.x * T) - T / 2, dz = Math.abs(lz - c.z * T) - T / 2;
      const out = Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) + Math.min(Math.max(dx, dz), 0);
      if (out < best) best = out;
    }
    return best;
  },
  nearestCell(lx, lz) {
    let best = null, bd = Infinity;
    for (const c of this.cells.values()) { const d = Math.hypot(lx - c.x * T, lz - c.z * T); if (d < bd) { bd = d; best = c; } }
    return best;
  },
  outerCells() {
    const out = [];
    for (const c of this.cells.values()) {
      let free = 0; for (const [dx, dz] of SIDES) if (!this.cells.has(ck(c.x + dx, c.z + dz))) free++;
      if (free > 0) out.push(c);
    }
    return out;
  },

  // ---------- damage ----------
  damageCell(c, amount) {
    c.hp -= amount;
    const wp = this.toWorld(new THREE.Vector3(c.x * T, C.DECK, c.z * T));
    particles.splinters(wp, 10);
    this.shake = Math.min(1.5, this.shake + 0.9);
    if (c.hp <= 0) { this.destroyCell(c); return true; }
    this.rebuild();
    return false;
  },
  destroyCell(c) {
    const key = ck(c.x, c.z);
    const wp = this.toWorld(new THREE.Vector3(c.x * T, C.DECK, c.z * T));
    this.cells.delete(key);
    audio.play('wood_break', { pos: wp, vol: 1 });
    ocean.splash(wp, 1.2, false);
    particles.splinters(wp, 30);
    // remove stations standing on the cell
    for (const s of this.stations.slice()) {
      if (s.lvl === 0 && s.cells.some((cc) => cc === key)) this.removeStation(s, true);
      if (s.edge && ck(s.edge.x, s.edge.z) === key) this.removeStation(s, true);
    }
    this.stairs.delete(lk(0, c.x, c.z));
    this.validate();
    G.bus.emit('cell:destroyed', c, wp);
    this.rebuild();
  },
  // ---------- stations ----------
  // footprint cells in sub-grid units (0.5 m)
  stationCells(id, sx, sz, rot) {
    const d = ITEMS[id]; const size = d.size || [1, 1];
    const w = rot % 2 ? size[1] : size[0], h = rot % 2 ? size[0] : size[1];
    const out = [];
    for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) out.push([sx + i, sz + j]);
    return { out, w, h };
  },
  // sub-cell s (0.5 m) has its centre at s/3 tiles; it belongs to cell round(s/3)
  subCenter(sx, sz, w, h) { return [((sx + (w - 1) / 2) / 3) * T, ((sz + (h - 1) / 2) / 3) * T]; },
  subFloorOK(lvl, sx, sz) {
    const x = Math.round(sx / 3), z = Math.round(sz / 3);
    return this.hasFloor(lvl, x, z) && !this.stairs.has(lk(lvl, x, z));
  },
  canPlaceStation(id, lvl, sx, sz, rot) {
    const { out } = this.stationCells(id, sx, sz, rot);
    for (const [x, z] of out) {
      if (!this.subFloorOK(lvl, x, z)) return false;
      if (this.occ.has(lvl + ':' + x + ',' + z)) return false;
    }
    return true;
  },
  addStation(id, lvl, sx, sz, rot, data = null, quiet = false) {
    const { out, w, h } = this.stationCells(id, sx, sz, rot);
    const obj = stationModel(id);
    const [x, z] = this.subCenter(sx, sz, w, h);
    const y = lvlY(lvl);
    obj.position.set(x, y, z); obj.rotation.y = -rot * Math.PI / 2;
    obj.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    this.group.add(obj);
    const st = { id, lvl, sx, sz, rot, obj, data: data || {}, cells: [] };
    for (const [a, b] of out) { this.occ.set(lvl + ':' + a + ',' + b, st); st.cells.push(ck(Math.round(a / 3), Math.round(b / 3))); }
    const hw = (w / 3) * T / 2, hh = (h / 3) * T / 2;
    const tall = { sail: 0.3, antenna: 0.25, lantern: 0.3, flag: 0.25 };
    if (tall[id]) st.box = { x0: x - tall[id], x1: x + tall[id], z0: z - tall[id], z1: z + tall[id], y0: y, y1: y + 3 };
    else st.box = { x0: x - hw + 0.04, x1: x + hw - 0.04, z0: z - hh + 0.04, z1: z + hh - 0.04, y0: y, y1: y + 0.9 };
    if (id === 'crop' || id === 'rain_catcher') st.box.y1 = y + 0.45;
    st.pos = new THREE.Vector3(x, y, z);
    this.stations.push(st);
    if (!quiet) G.bus.emit('station:added', st);
    return st;
  },
  addNet(x, z, side, data = null) {
    const obj = stationModel('net');
    const d = SIDES[side];
    obj.position.set(x * T + d[0] * T / 2, C.DECK, z * T + d[1] * T / 2);
    obj.rotation.y = Math.atan2(d[0], d[1]);
    obj.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    this.group.add(obj);
    const st = { id: 'net', lvl: 0, edge: { x, z, side }, obj, data: data || { items: {} }, cells: [], pos: obj.position.clone() };
    this.edges.set(edgeKey(0, x, z, side), { type: 'net', st });
    this.stations.push(st);
    return st;
  },
  removeStation(s, destroyed = false) {
    const i = this.stations.indexOf(s); if (i >= 0) this.stations.splice(i, 1);
    this.group.remove(s.obj);
    for (const [k, v] of [...this.occ]) if (v === s) this.occ.delete(k);
    if (s.edge) this.edges.delete(edgeKey(0, s.edge.x, s.edge.z, s.edge.side));
    G.bus.emit('station:removed', s, destroyed);
  },
  edgeSupported(e) {
    const a = [e.x, e.z], b = e.side === 0 ? [e.x + 1, e.z] : [e.x, e.z + 1];
    return this.hasFloor(e.lvl, a[0], a[1]) || this.hasFloor(e.lvl, b[0], b[1]);
  },
  hasFloor(l, x, z) { return l === 0 ? this.cells.has(ck(x, z)) : this.floors.has(lk(l, x, z)); },
  // a pillar on level l may stand on any corner touching that level's floor
  cornerHasCell(i, j, l = 0) { return this.hasFloor(l, i, j) || this.hasFloor(l, i - 1, j) || this.hasFloor(l, i, j - 1) || this.hasFloor(l, i - 1, j - 1); },
  cellHasPillarCorner(x, z, l = 0) { for (const [i, j] of [[x, z], [x + 1, z], [x, z + 1], [x + 1, z + 1]]) if (this.pillars.has(lk(l, i, j))) return true; return false; },
  // a floor on level l rests on pillars or walls of level l-1 (or reaches 2 cells out from such a floor)
  directSupport(l, x, z) {
    if (this.cellHasPillarCorner(x, z, l - 1)) return true;
    for (let sd = 0; sd < 4; sd++) { const e = this.edges.get(edgeKey(l - 1, x, z, sd)); if (e && SOLID[e.type]) return true; }
    return false;
  },
  floorSupported(x, z, l = 1, extra = null) {
    if (l < 1 || l > MAX_LVL) return false;
    if (this.directSupport(l, x, z)) return true;
    const has = (a, b) => this.floors.has(lk(l, a, b)) || (extra && extra === ck(a, b));
    // breadth-first within two cells over existing floors of the same level
    let frontier = [[x, z]]; const seen = new Set([ck(x, z)]);
    for (let step = 0; step < 2; step++) {
      const next = [];
      for (const [a, b] of frontier) for (const [dx, dz] of SIDES) {
        const na = a + dx, nb = b + dz, kk = ck(na, nb);
        if (seen.has(kk) || !has(na, nb)) continue; seen.add(kk);
        if (this.directSupport(l, na, nb)) return true;
        next.push([na, nb]);
      }
      frontier = next;
    }
    return false;
  },
  roofSupported(x, z, l) { return l >= 1 && !this.floors.has(lk(l, x, z)) && (this.directSupport(l, x, z) || this.floorSupported(x, z, l)); },
  // remove anything that lost its support, bottom level first
  validate() {
    let changed = true, guard = 0;
    while (changed && guard++ < 12) {
      changed = false;
      for (const [k, pl] of [...this.pillars]) if (!this.cornerHasCell(pl.i, pl.j, pl.lvl)) { this.pillars.delete(k); changed = true; }
      for (const [k, st] of [...this.stairs]) if (!this.hasFloor(st.lvl, st.x, st.z)) { this.stairs.delete(k); changed = true; }
      for (let l = 1; l <= MAX_LVL; l++) {
        const lvlFloors = [...this.floors.values()].filter((f) => f.lvl === l);
        const ok = new Set(lvlFloors.filter((f) => this.directSupport(l, f.x, f.z)).map((f) => ck(f.x, f.z)));
        let frontier = [...ok].map((q) => q.split(',').map(Number));
        for (let step = 0; step < 2; step++) {
          const next = [];
          for (const [a, b] of frontier) for (const [dx, dz] of SIDES) { const kk = ck(a + dx, b + dz); if (!ok.has(kk) && this.floors.has(lk(l, a + dx, b + dz))) { ok.add(kk); next.push([a + dx, b + dz]); } }
          frontier = next;
        }
        for (const f of lvlFloors) if (!ok.has(ck(f.x, f.z))) { this.floors.delete(lk(l, f.x, f.z)); changed = true; }
      }
      for (const [k, r] of [...this.roofs]) if (!(this.directSupport(r.lvl, r.x, r.z) || this.floorSupported(r.x, r.z, r.lvl))) { this.roofs.delete(k); changed = true; }
      for (const k of [...this.edges.keys()]) { const e = parseEdge(k); const ed = this.edges.get(k); if (ed.type === 'net') continue; if (!this.edgeSupported(e)) { this.edges.delete(k); changed = true; } }
      for (const s of this.stations.slice()) {
        if (s.edge) continue;
        if (s.lvl > 0 && s.cells.some((cc) => { const [a, b] = cc.split(',').map(Number); return !this.floors.has(lk(s.lvl, a, b)); })) { this.removeStation(s, true); changed = true; }
      }
    }
  },
  topLevel() { let m = 0; for (const f of this.floors.values()) m = Math.max(m, f.lvl); return m; },
  stationWorldPos(s, out = new THREE.Vector3()) { return this.toWorld(out.copy(s.obj.position)); },

  serialize() {
    return {
      c: [...this.cells.values()].map((c) => [c.x, c.z, Math.round(c.hp), c.v]),
      f: [...this.floors.values()].map((f) => [f.x, f.z, f.lvl]),
      e: [...this.edges].filter(([, e]) => e.type !== 'net').map(([k, e]) => [k, e.type]),
      p: [...this.pillars.values()].map((p) => [p.i, p.j, p.lvl]),
      s: [...this.stairs.values()].map((s) => [s.x, s.z, s.rot, s.lvl]),
      r: [...this.roofs.values()].map((r) => [r.x, r.z, r.lvl]),
      st: this.stations.map((s) => s.edge ? { id: 'net', e: [s.edge.x, s.edge.z, s.edge.side], d: s.data } : { id: s.id, l: s.lvl, x: s.sx, z: s.sz, r: s.rot, d: s.data })
    };
  },
  load(d) {
    this.reset();
    for (const [x, z, hp, v] of d.c) this.cells.set(ck(x, z), { x, z, hp, v: v || 0 });
    // older saves had a single upper floor (level 1) and level-0 pillars / stairs
    for (const [x, z, l = 1] of d.f || []) this.floors.set(lk(l, x, z), { x, z, lvl: l });
    for (const [k, type] of d.e || []) this.edges.set(k, { type });
    for (const [i, j, l = 0] of d.p || []) this.pillars.set(lk(l, i, j), { i, j, lvl: l });
    for (const [x, z, rot, l = 0] of d.s || []) this.stairs.set(lk(l, x, z), { x, z, rot, lvl: l });
    for (const [x, z, l] of d.r || []) this.roofs.set(lk(l, x, z), { x, z, lvl: l });
    for (const s of d.st || []) {
      if (!ITEMS[s.id]) continue;
      if (s.id === 'net' && s.e) this.addNet(s.e[0], s.e[1], s.e[2], s.d);
      else this.addStation(s.id, s.l, s.x, s.z, s.r, s.d, true);
    }
    if (!this.cells.size) this.newRaft(); else this.rebuild();
  }
};

export const U_RAFT = { value: 0 };
export { ck, lk, T as TILE_SIZE };
