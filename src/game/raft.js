// Raft structure: foundations, floors, walls, railings, pillars, stairs and
// placed stations. Handles buoyancy, collision queries and serialization.
import * as THREE from 'three';
import { G, C } from '../core/ctx.js';
import { ocean } from '../world/ocean.js';
import { particles } from '../world/particles.js';
import { audio } from '../core/audio.js';
import { MAT } from '../core/assets.js';
import { foundationParts, floorParts, wallParts, railingParts, pillarGeo, stairsGeo, stationModel } from './models.js';
import { ITEMS } from './items.js';
import { clamp, rand } from '../core/util.js';

const T = C.TILE;
const MAXI = 600;
const ck = (x, z) => x + ',' + z;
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
  cells: new Map(), floors: new Map(), edges: new Map(), pillars: new Map(), stairs: new Map(),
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
    for (const k in this.inst) {
      this.group.add(this.inst[k]);
      if (k.startsWith('deck')) { this.inst[k].instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAXI * 3).fill(1), 3); }
    }
  },

  reset() {
    for (const s of this.stations) this.group.remove(s.obj);
    this.cells.clear(); this.floors.clear(); this.edges.clear(); this.pillars.clear(); this.stairs.clear();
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
    for (const f of this.floors.values()) { p.set(f.x * T, C.DECK + C.FLOOR_H, f.z * T); q.identity(); m.compose(p, q, s); put('floorDeck', m); put('floorBeam', m); }
    for (const [k, e] of this.edges) {
      if (e.type === 'net') continue;
      const ed = parseEdge(k);
      const y = ed.lvl === 0 ? C.DECK : C.DECK + C.FLOOR_H;
      if (ed.side === 0) { p.set((ed.x + 0.5) * T, y, ed.z * T); q.setFromAxisAngle(up, Math.PI / 2); }
      else { p.set(ed.x * T, y, (ed.z + 0.5) * T); q.identity(); }
      m.compose(p, q, s);
      if (e.type === 'wall') { put('wallPlank', m); put('wallFrame', m); } else { put('railWood', m); put('railRope', m); }
    }
    for (const pl of this.pillars.values()) { p.set((pl.i - 0.5) * T, C.DECK, (pl.j - 0.5) * T); q.identity(); m.compose(p, q, s); put('pillar', m); }
    for (const st of this.stairs.values()) { p.set(st.x * T, C.DECK, st.z * T); q.setFromAxisAngle(up, -st.rot * Math.PI / 2); m.compose(p, q, s); put('stairs', m); }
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
    const st = this.stairs.get(ck(cx, cz));
    if (st) {
      const d = SIDES[(st.rot + 3) % 4]; // ascend direction (towards -z at rot 0)
      const t = clamp(0.5 + (fx * d[0] + fz * d[1]), 0, 1);
      const h = C.DECK + t * C.FLOOR_H;
      if (feetY > h - 0.55) best = Math.max(best, h);
    }
    const f = this.floors.get(ck(cx, cz));
    const fy = C.DECK + C.FLOOR_H;
    if (f && feetY > fy - 0.4) best = Math.max(best, fy);
    if (!f && feetY > fy - 0.4) {
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx + dx, nz = cz + dz;
        if (this.floors.has(ck(nx, nz)) && Math.abs(lx - nx * T) < T / 2 + radius * 0.6 && Math.abs(lz - nz * T) < T / 2 + radius * 0.6) best = Math.max(best, fy);
      }
    }
    return best === -Infinity ? null : best;
  },
  // ceiling above level 0 (underside of floors)
  ceilingAt(lx, lz, feetY) {
    const f = this.floors.get(ck(Math.round(lx / T), Math.round(lz / T)));
    if (f && feetY < C.DECK + C.FLOOR_H - 1) return C.DECK + C.FLOOR_H - 0.2;
    return Infinity;
  },

  // resolve a player circle against walls, railings and stations (local space)
  collide(pos, r, feetY, height = 1.75) {
    const near = (x, z) => Math.abs(pos.x - x) < T * 1.5 && Math.abs(pos.z - z) < T * 1.5;
    for (const [k, e] of this.edges) {
      if (e.type === 'net') continue;
      const ed = parseEdge(k);
      const y0 = ed.lvl === 0 ? C.DECK : C.DECK + C.FLOOR_H; const y1 = y0 + (e.type === 'wall' ? 2.35 : 1.0);
      if (feetY > y1 - 0.05 || feetY + height < y0) continue;
      let ax, az, bx, bz;
      if (ed.side === 0) { ax = bx = (ed.x + 0.5) * T; az = (ed.z - 0.5) * T; bz = (ed.z + 0.5) * T; }
      else { az = bz = (ed.z + 0.5) * T; ax = (ed.x - 0.5) * T; bx = (ed.x + 0.5) * T; }
      if (!near((ax + bx) / 2, (az + bz) / 2)) continue;
      // closest point on segment
      const sx = bx - ax, sz = bz - az; const L2 = sx * sx + sz * sz;
      const t = clamp(((pos.x - ax) * sx + (pos.z - az) * sz) / L2, 0, 1);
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
      if (feetY > C.DECK + C.FLOOR_H - 0.3) continue;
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
    this.stairs.delete(key);
    // edges without support
    for (const k of [...this.edges.keys()]) { const e = parseEdge(k); if (e.lvl === 0 && !this.edgeSupported(e)) this.edges.delete(k); }
    for (const [k, pl] of [...this.pillars]) if (!this.cornerHasCell(pl.i, pl.j)) this.pillars.delete(k);
    for (const [k, f] of [...this.floors]) if (!this.floorSupported(f.x, f.z)) this.floors.delete(k);
    G.bus.emit('cell:destroyed', c, wp);
    this.rebuild();
  },
  edgeSupported(e) {
    const a = [e.x, e.z], b = e.side === 0 ? [e.x + 1, e.z] : [e.x, e.z + 1];
    const has = e.lvl === 0 ? (x, z) => this.cells.has(ck(x, z)) : (x, z) => this.floors.has(ck(x, z));
    return has(a[0], a[1]) || has(b[0], b[1]);
  },
  cornerHasCell(i, j) { return this.cells.has(ck(i, j)) || this.cells.has(ck(i - 1, j)) || this.cells.has(ck(i, j - 1)) || this.cells.has(ck(i - 1, j - 1)); },
  cellHasPillarCorner(x, z) { for (const [i, j] of [[x, z], [x + 1, z], [x, z + 1], [x + 1, z + 1]]) if (this.pillars.has(i + ',' + j)) return true; return false; },
  floorSupported(x, z) {
    if (this.cellHasPillarCorner(x, z)) return true;
    for (const [dx, dz] of SIDES) if (this.floors.has(ck(x + dx, z + dz)) && this.cellHasPillarCorner(x + dx, z + dz)) return true;
    return false;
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
    const key = ck(Math.round(sx / 3), Math.round(sz / 3));
    if (lvl === 0) return this.cells.has(key) && !this.stairs.has(key);
    return this.floors.has(key);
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
    const y = lvl === 0 ? C.DECK : C.DECK + C.FLOOR_H;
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
  stationWorldPos(s, out = new THREE.Vector3()) { return this.toWorld(out.copy(s.obj.position)); },

  serialize() {
    return {
      c: [...this.cells.values()].map((c) => [c.x, c.z, Math.round(c.hp), c.v]),
      f: [...this.floors.values()].map((f) => [f.x, f.z]),
      e: [...this.edges].filter(([, e]) => e.type !== 'net').map(([k, e]) => [k, e.type]),
      p: [...this.pillars.values()].map((p) => [p.i, p.j]),
      s: [...this.stairs.values()].map((s) => [s.x, s.z, s.rot]),
      st: this.stations.map((s) => s.edge ? { id: 'net', e: [s.edge.x, s.edge.z, s.edge.side], d: s.data } : { id: s.id, l: s.lvl, x: s.sx, z: s.sz, r: s.rot, d: s.data })
    };
  },
  load(d) {
    this.reset();
    for (const [x, z, hp, v] of d.c) this.cells.set(ck(x, z), { x, z, hp, v: v || 0 });
    for (const [x, z] of d.f || []) this.floors.set(ck(x, z), { x, z });
    for (const [k, type] of d.e || []) this.edges.set(k, { type });
    for (const [i, j] of d.p || []) this.pillars.set(i + ',' + j, { i, j });
    for (const [x, z, rot] of d.s || []) this.stairs.set(ck(x, z), { x, z, rot });
    for (const s of d.st || []) {
      if (!ITEMS[s.id]) continue;
      if (s.id === 'net' && s.e) this.addNet(s.e[0], s.e[1], s.e[2], s.d);
      else this.addStation(s.id, s.l, s.x, s.z, s.r, s.d, true);
    }
    if (!this.cells.size) this.newRaft(); else this.rebuild();
  }
};

export const U_RAFT = { value: 0 };
export { ck, T as TILE_SIZE };
