// Behaviour of placed stations: purifier, grill, crops, smelter, rain catcher,
// sail/anchor/engine navigation, chests, nets, lanterns and decorations.
import * as THREE from 'three';
import { G, C } from '../core/ctx.js';
import { raft } from './raft.js';
import { inv } from './inventory.js';
import { ITEMS, SMELT } from './items.js';
import { plantModel } from './models.js';
import { particles } from '../world/particles.js';
import { env } from '../world/env.js';
import { audio } from '../core/audio.js';
import { rand } from '../core/util.js';

const FUEL = { plank: 45, leaf: 22 };
const _v = new THREE.Vector3();

function fuelSlot() { return inv.find((d) => d && FUEL[d.id]); }
function addFuel(s) {
  const i = fuelSlot(); if (i < 0) return false;
  const id = inv.takeAt(i); s.data.fuel = (s.data.fuel || 0) + FUEL[id];
  audio.play('cloth', { pos: raft.stationWorldPos(s, _v), vol: 0.5 });
  return true;
}
function emberOn(s, on) {
  const e = s.obj.userData.ember; if (!e) return;
  e.material = on ? e.userData.on || (e.userData.on = e.material) : e.userData.off || (e.userData.off = new THREE.MeshStandardMaterial({ color: 0x1a1410, roughness: 1 }));
}

// Each handler: prompt(s) -> {text, alt?}, use(s), alt?(s), tick(s, dt)
export const STATIONS = {
  purifier: {
    prompt(s) {
      const d = s.data;
      if (d.state === 2) return { text: inv.count('cup_empty') ? 'Collect fresh water' : 'Fresh water ready (need an Empty Cup)' };
      if (d.state === 1) return { text: (d.fuel > 0 ? 'Boiling… ' + Math.round((d.prog || 0) * 100) + '%' : 'Add fuel to boil'), act: d.fuel <= 0 };
      if (!inv.count('cup_salt')) return { text: 'Purifier — fill a cup with seawater first', act: false };
      return { text: 'Pour in seawater' };
    },
    use(s) {
      const d = s.data;
      if (d.state === 2) { const i = inv.find((x) => x && x.id === 'cup_empty'); if (i < 0) return; inv.takeAt(i); inv.add('cup_fresh', 1); d.state = 0; d.prog = 0; audio.play('drink', { pos: raft.stationWorldPos(s, _v), vol: 0.4, rate: 1.4 }); G.bus.emit('stat', 'purified'); return; }
      if (d.state === 1 || !d.state) {
        if (!d.state) { const i = inv.find((x) => x && x.id === 'cup_salt'); if (i >= 0) { inv.takeAt(i); inv.add('cup_empty', 1, true); d.state = 1; d.prog = 0; audio.play('splash_small', { pos: raft.stationWorldPos(s, _v), vol: 0.35, rate: 1.4 }); } }
        if ((d.fuel || 0) <= 0) addFuel(s);
      }
    },
    tick(s, dt) {
      const d = s.data; const on = d.state === 1 && d.fuel > 0;
      emberOn(s, on);
      if (on) {
        d.fuel -= dt; d.prog = (d.prog || 0) + dt / 18;
        if (Math.random() < dt * 6) particles.smoke(raft.stationWorldPos(s, _v).add(new THREE.Vector3(0, 0.75, 0)), [0.9, 0.9, 0.92], 0.18);
        if (d.prog >= 1) { d.state = 2; audio.play('pop', { pos: raft.stationWorldPos(s, _v), vol: 0.4 }); }
      }
      if (s.obj.userData.cup) s.obj.userData.cup.visible = d.state === 2;
      s.loop = on ? 'amb_boil' : null;
    }
  },
  grill: {
    prompt(s) {
      const d = s.data;
      if (d.food && d.done) return { text: 'Take ' + ITEMS[d.food].name };
      if (d.food) return { text: (d.fuel > 0 ? 'Cooking… ' + Math.round((d.prog || 0) * 100) + '%' : 'Add fuel to cook') };
      if (inv.find((x) => x && x.cooks) < 0) return { text: 'Grill — no raw food', act: false };
      return { text: 'Cook raw food' };
    },
    use(s) {
      const d = s.data;
      if (d.food && d.done) { if (inv.add(d.food, 1) === 0) { d.food = null; d.done = false; d.prog = 0; G.bus.emit('stat', 'cooked'); this.setFood(s); } return; }
      if (!d.food) { const i = inv.find((x) => x && x.cooks); if (i >= 0) { const id = inv.takeAt(i); d.food = ITEMS[id].cooks; d.raw = id; d.prog = 0; d.done = false; d.time = ITEMS[id].cookTime || 15; this.setFood(s); } }
      if ((d.fuel || 0) <= 0) addFuel(s);
    },
    setFood(s) {
      const o = s.obj;
      if (o.userData.food) { o.remove(o.userData.food); o.userData.food = null; }
      if (s.data.food) { const m = itemModelCache(s.data.done ? s.data.food : s.data.raw); m.position.set(0, 0.72, 0); m.scale.setScalar(1.6); o.add(m); o.userData.food = m; }
    },
    tick(s, dt) {
      const d = s.data; const on = d.food && !d.done && d.fuel > 0;
      emberOn(s, on);
      if (on) {
        d.fuel -= dt; d.prog = (d.prog || 0) + dt / (d.time || 15);
        if (Math.random() < dt * 8) particles.smoke(raft.stationWorldPos(s, _v).add(new THREE.Vector3(rand(-0.3, 0.3), 0.8, 0)), [0.6, 0.6, 0.6], 0.22);
        if (Math.random() < dt * 4) particles.sparks(raft.stationWorldPos(s, _v).add(new THREE.Vector3(rand(-0.4, 0.4), 0.65, 0)), 1);
        if (d.prog >= 1) { d.done = true; this.setFood(s); audio.play('pop', { pos: raft.stationWorldPos(s, _v), vol: 0.5 }); }
      }
      if (!s.obj.userData.food && d.food) this.setFood(s);
      s.loop = on ? 'amb_fire' : null;
    }
  },
  smelter: {
    prompt(s) {
      const d = s.data;
      if (d.out) return { text: 'Take ' + ITEMS[d.out].name };
      if (d.input) return { text: d.fuel > 0 ? 'Smelting ' + ITEMS[d.input].name + '… ' + Math.round((d.prog || 0) * 100) + '%' : 'Add fuel to smelt' };
      if (inv.find((x) => x && SMELT[x.id]) < 0) return { text: 'Smelter — needs Metal Ore, Sand or Clay', act: false };
      return { text: 'Smelt material' };
    },
    use(s) {
      const d = s.data;
      if (d.out) { if (inv.add(d.out, 1) === 0) { d.out = null; G.bus.emit('stat', 'smelted'); } return; }
      if (!d.input) { const i = inv.find((x) => x && SMELT[x.id]); if (i >= 0) { d.input = inv.takeAt(i); d.prog = 0; } }
      if ((d.fuel || 0) <= 0) addFuel(s);
    },
    tick(s, dt) {
      const d = s.data; const on = d.input && d.fuel > 0;
      emberOn(s, on);
      if (on) {
        d.fuel -= dt; d.prog = (d.prog || 0) + dt / 22;
        if (Math.random() < dt * 5) particles.smoke(raft.stationWorldPos(s, _v).add(new THREE.Vector3(0, 1.05, 0)), [0.35, 0.35, 0.35], 0.3);
        if (d.prog >= 1) { d.out = SMELT[d.input]; d.input = null; d.prog = 0; audio.play('pop', { pos: raft.stationWorldPos(s, _v), vol: 0.5 }); }
      }
      if (s.obj.userData.tray) s.obj.userData.tray.material = d.out ? (ITEMS[d.out] && d.out === 'glass' ? s.obj.userData.tray.material : s.obj.userData.tray.material) : s.obj.userData.tray.material;
      s.loop = on ? 'amb_fire' : null;
    }
  },
  crop: {
    prompt(s) {
      const pl = s.data.plants || (s.data.plants = [null, null, null]);
      if (pl.some((p) => p && p.t >= 1)) return { text: 'Harvest' };
      if (pl.some((p) => !p) && inv.find((x) => x && x.plant) >= 0) return { text: 'Plant ' + ITEMS[inv.slots[inv.find((x) => x && x.plant)].id].name };
      const grow = pl.filter((p) => p).map((p) => Math.round(p.t * 100) + '%');
      return { text: grow.length ? 'Growing ' + grow.join(' / ') : 'Crop Plot — plant potatoes or mangoes', act: false };
    },
    use(s) {
      const pl = s.data.plants;
      const ready = pl.findIndex((p) => p && p.t >= 1);
      if (ready >= 0) {
        for (let i = 0; i < 3; i++) if (pl[i] && pl[i].t >= 1) { const id = pl[i].type; inv.add(id, id === 'potato' ? 3 : 2); pl[i] = null; }
        audio.play('cloth', { pos: raft.stationWorldPos(s, _v), vol: 0.6 }); G.bus.emit('stat', 'harvest'); this.refresh(s); return;
      }
      const free = pl.findIndex((p) => !p);
      const si = inv.find((x) => x && x.plant);
      if (free >= 0 && si >= 0) { const id = inv.takeAt(si); pl[free] = { type: ITEMS[id].plant, t: 0 }; audio.play('cloth', { pos: raft.stationWorldPos(s, _v), vol: 0.5 }); this.refresh(s); }
    },
    refresh(s) {
      const pl = s.data.plants || [];
      const holders = s.obj.userData.plants;
      holders.forEach((h, i) => {
        while (h.children.length) h.remove(h.children[0]);
        const p = pl[i]; if (!p) return;
        const st = p.t >= 1 ? 1 : p.t;
        h.add(plantModel(p.type, st));
        h.userData.stage = Math.floor(st * 4);
      });
    },
    tick(s, dt) {
      const pl = s.data.plants || (s.data.plants = [null, null, null]);
      const rate = (env.rainAmt > 0.2 ? 1.6 : 1) / 210;
      let changed = false;
      pl.forEach((p, i) => {
        if (!p || p.t >= 1) return;
        const before = Math.floor(p.t * 4);
        p.t = Math.min(1, p.t + dt * rate);
        if (Math.floor(p.t * 4) !== before || !s.obj.userData.plants[i].children.length) changed = true;
      });
      if (changed) this.refresh(s);
    }
  },
  chest: {
    prompt() { return { text: 'Open crate' }; },
    use(s) { G.bus.emit('ui:chest', s); audio.play('woodhit2', { pos: raft.stationWorldPos(s, _v), vol: 0.35, rate: 1.3 }); }
  },
  hammock: {
    prompt() { return env.night > 0.5 ? { text: 'Sleep until morning' } : { text: 'Hammock — respawn point set', act: false }; },
    use(s) { if (env.night > 0.5) G.bus.emit('sleep', s); }
  },
  anchor: {
    prompt(s) { return { text: s.data.down ? 'Raise anchor' : 'Drop anchor' }; },
    use(s) {
      s.data.down = !s.data.down;
      audio.play('ratchet', { pos: raft.stationWorldPos(s, _v), vol: 0.7 });
      if (s.data.down) { const wp = raft.stationWorldPos(s, _v).clone(); wp.y = 0; setTimeout(() => audio.play('splash_jump', { pos: wp, vol: 0.6 }), 600); }
      G.bus.emit('nav');
    },
    tick(s) { const st = s.obj.userData.stone; if (st) st.position.y += ((s.data.down ? -0.6 : 0.25) - st.position.y) * 0.05; st && (st.visible = !s.data.down || st.position.y > -0.5); }
  },
  sail: {
    prompt(s) { return { text: s.data.open ? 'Set heading (where you look)' : 'Raise sail toward where you look', alt: s.data.open ? 'Lower sail' : null }; },
    use(s) { s.data.open = true; s.data.heading = G.player.yaw; audio.play('cloth', { pos: raft.stationWorldPos(s, _v), vol: 0.8, rate: 0.8 }); G.bus.emit('nav'); },
    alt(s) { s.data.open = false; audio.play('cloth', { pos: raft.stationWorldPos(s, _v), vol: 0.8, rate: 0.7 }); G.bus.emit('nav'); },
    tick(s, dt) {
      const ud = s.obj.userData; const sail = ud.sail; if (!sail) return;
      const target = s.data.open ? 1 : 0.12;
      s.data._o = (s.data._o === undefined ? target : s.data._o) + (target - (s.data._o === undefined ? target : s.data._o)) * Math.min(1, dt * 1.5);
      const o = s.data._o;
      const p = sail.geometry.attributes.position; const base = ud.sailBase;
      const billow = 0.45 * o * (0.85 + 0.15 * Math.sin(G.t * 1.3)) * (0.6 + env.wind * 0.5);
      for (let i = 0; i < p.count; i++) {
        const bx = base[i * 3], by = base[i * 3 + 1];
        const ny = 1.22 - (1.22 - by) * o; // furl towards the top
        const f = (1 - Math.pow(bx / 1.3, 2)) * (1 - Math.pow((by) / 1.25, 2));
        p.setXYZ(i, bx, ny, -billow * f + Math.sin(G.t * 3 + bx * 2 + by) * 0.02 * o);
      }
      p.needsUpdate = true; sail.geometry.computeVertexNormals();
      // rotate whole rig toward heading (raft is yaw-locked)
      const h = s.data.heading !== undefined ? s.data.heading : 0;
      const targetYaw = h + Math.PI - s.obj.parent.rotation.y;
      s.obj.rotation.y += (targetYaw - s.obj.rotation.y) * Math.min(1, dt * 0.8);
      s.loop = s.data.open ? 'amb_sail' : null;
    }
  },
  helm: {
    prompt() { return { text: 'Steer toward where you look' }; },
    use(s) {
      for (const o of raft.stations) if (o.id === 'sail' || o.id === 'engine') o.data.heading = G.player.yaw;
      G.state.heading = G.player.yaw;
      audio.play('ratchet', { pos: raft.stationWorldPos(s, _v), vol: 0.5, rate: 1.2 }); G.bus.emit('nav');
      s.data.spin = 2;
    },
    tick(s, dt) { if (s.data.spin > 0) { s.data.spin -= dt; s.obj.userData.wheel.rotation.z += dt * 6 * s.data.spin; } }
  },
  engine: {
    prompt(s) { return { text: s.data.on ? 'Stop motor' : ((s.data.fuel || 0) > 0 ? 'Start motor (heads where you look)' : 'Start motor — needs fuel'), alt: 'Add fuel (' + Math.round(s.data.fuel || 0) + 's)' }; },
    use(s) {
      if (!s.data.on && (s.data.fuel || 0) <= 0) addFuel(s);
      if ((s.data.fuel || 0) <= 0) return;
      s.data.on = !s.data.on; if (s.data.on) s.data.heading = G.player.yaw;
      audio.play('ratchet', { pos: raft.stationWorldPos(s, _v), vol: 0.8, rate: 0.7 }); G.bus.emit('nav');
    },
    alt(s) { addFuel(s); addFuel(s); },
    tick(s, dt) {
      if (s.data.on) {
        s.data.fuel = (s.data.fuel || 0) - dt * 0.5;
        if (s.data.fuel <= 0) { s.data.on = false; G.bus.emit('toast', 'Driftmotor ran out of fuel'); G.bus.emit('nav'); }
        s.obj.userData.prop.rotation.z += dt * 30;
        if (Math.random() < dt * 10) particles.smoke(raft.stationWorldPos(s, _v).add(new THREE.Vector3(0, 0.95, 0)), [0.3, 0.3, 0.32], 0.25);
      }
      s.loop = s.data.on ? 'amb_reel' : null;
    }
  },
  rain_catcher: {
    prompt(s) { const w = Math.floor(s.data.water || 0); return w > 0 ? { text: inv.count('cup_empty') ? 'Fill cup with fresh water (' + w + ')' : 'Fresh water (' + w + ') — need an Empty Cup' } : { text: 'Rain Catcher — empty', act: false }; },
    use(s) { if ((s.data.water || 0) >= 1) { const i = inv.find((x) => x && x.id === 'cup_empty'); if (i >= 0) { inv.takeAt(i); inv.add('cup_fresh', 1); s.data.water -= 1; audio.play('drink', { pos: raft.stationWorldPos(s, _v), vol: 0.4, rate: 1.3 }); } } },
    tick(s, dt) {
      s.data.water = Math.min(5, (s.data.water || 0) + dt * (env.rainAmt > 0.1 ? env.rainAmt * 0.08 : (env.timeOfDay > 0.2 && env.timeOfDay < 0.3 ? 0.006 : 0.0015)));
      const w = s.obj.userData.water; if (w) w.position.y = 0.15 + (s.data.water / 5) * 0.45;
    }
  },
  lantern: {
    prompt(s) { return { text: s.data.off ? 'Light lantern' : 'Douse lantern' }; },
    use(s) { s.data.off = !s.data.off; audio.play('click', { pos: raft.stationWorldPos(s, _v), vol: 0.5 }); },
    tick(s) { const f = s.obj.userData.flame; if (f) { f.visible = !s.data.off; f.scale.setScalar(1 + Math.sin(G.t * 13 + s.sx) * 0.12); } }
  },
  receiver: {
    prompt() { const ant = raft.stations.some((o) => o.id === 'antenna'); return { text: ant ? (G.state.signal ? 'Signal locked — follow the compass marker' : 'Tune in') : 'Receiver — build an Antenna to boost range', act: ant }; },
    use() { if (raft.stations.some((o) => o.id === 'antenna')) { if (!G.state.signal) { G.state.signal = true; G.bus.emit('signal'); } audio.play('discover', { vol: 0.6 }); } },
    tick(s) { const sc = s.obj.userData.screen; if (sc) sc.material.color.setRGB(0.2, (G.state.signal ? 2.2 : 0.6) * (0.85 + 0.15 * Math.sin(G.t * 8)), G.state.signal ? 1.4 : 0.4); }
  },
  antenna: { prompt() { return { text: 'Antenna', act: false }; }, tick(s) { const t = s.obj.userData.tip; if (t) t.visible = Math.sin(G.t * 4) > 0; } },
  flag: {
    prompt() { return { text: 'Pennant', act: false }; },
    tick(s) {
      const f = s.obj.userData.flag; const p = f.geometry.attributes.position; const b = s.obj.userData.flagBase;
      for (let i = 0; i < p.count; i++) { const x = b[i * 3] + 0.45; p.setZ(i, Math.sin(G.t * 6 - x * 5) * 0.08 * x); }
      p.needsUpdate = true;
    }
  },
  trophy: { prompt() { return { text: 'Jaw Trophy — a reminder of the hunt', act: false }; } },
  net: {
    prompt(s) { const n = Object.values(s.data.items || {}).reduce((a, b) => a + b, 0); return n ? { text: 'Empty net (' + n + ' items)' } : { text: 'Collection Net — empty', act: false }; },
    use(s) {
      const it = s.data.items || {};
      for (const k of Object.keys(it)) { const left = inv.add(k, it[k]); if (left) it[k] = left; else delete it[k]; }
      audio.play('cloth', { pos: raft.stationWorldPos(s, _v), vol: 0.6 });
    }
  }
};
STATIONS.chest_large = STATIONS.chest;

let modelFn = null;
export function setItemModelFn(fn) { modelFn = fn; }
function itemModelCache(id) { return modelFn(id); }

export function stationsTick(dt) {
  const loops = {};
  for (const s of raft.stations) {
    const h = STATIONS[s.id];
    if (h && h.tick) h.tick(s, dt);
    if (s.loop) { const d = raft.stationWorldPos(s, _v).distanceTo(G.camera.position); loops[s.loop] = Math.max(loops[s.loop] || 0, Math.max(0, 1 - d / 9)); }
  }
  for (const n of ['amb_fire', 'amb_boil', 'amb_sail', 'amb_reel']) {
    const v = (loops[n] || 0) * (n === 'amb_reel' ? 0.5 : 0.7);
    if (n === 'amb_reel' && G.player && G.player.reeling) continue;
    audio.setLoop(n, v);
  }
}

// Navigation summary used to compute raft velocity
export function navState() {
  let anchor = false, sail = null, engine = null;
  for (const s of raft.stations) {
    if (s.id === 'anchor' && s.data.down) anchor = true;
    if (s.id === 'sail' && s.data.open) sail = s;
    if (s.id === 'engine' && s.data.on) engine = s;
  }
  return { anchor, sail, engine };
}
export { C as _C };
