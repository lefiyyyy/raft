// Orchestrates every system: navigation & world flow, saving, sleeping,
// death/respawn, story beats, ambience and music.
import * as THREE from 'three';
import { G, C } from '../core/ctx.js';
import { input } from '../core/input.js';
import { audio } from '../core/audio.js';
import { sdk } from '../core/sdk.js';
import { U } from '../core/shared.js';
import { env } from '../world/env.js';
import { ocean } from '../world/ocean.js';
import { particles } from '../world/particles.js';
import { debris } from '../world/debris.js';
import { islands } from '../world/islands.js';
import { fauna } from '../world/fauna.js';
import { raft } from './raft.js';
import { player } from './player.js';
import { inv } from './inventory.js';
import { tools } from './tools.js';
import { shark } from './shark.js';
import { stationsTick, navState, setItemModelFn, STATIONS } from './stations.js';
import { interact } from './interact.js';
import { progress } from './progress.js';
import { itemModel } from './models.js';
import { ITEMS } from './items.js';
import { ui } from '../ui/ui.js';
import { profile } from './profile.js';
import { tutorial } from './tutorial.js';
import { pets } from './pets.js';
import { byId } from './shopdata.js';
import { clamp, rand, damp } from '../core/util.js';

const SAVE_KEY = 'driftwake_save_v1'; // legacy single save (migrated into a world)
const WKEY = (id) => 'driftwake_world_' + id;
const SET_KEY = 'driftwake_settings_v1';

function freshState() {
  const cur = rand(0, Math.PI * 2);
  const destAng = cur + (Math.random() < 0.5 ? 1 : -1) * rand(1.0, 1.6);
  return {
    v: 1, discovered: {}, blueprints: {}, knownRecipes: {}, seenRecipes: {}, stats: {}, ach: {}, perks: {}, perkHP: 0,
    xp: 0, level: 1, quest: 0, bounties: [], notes: [], streak: 0, lastDaily: null,
    travel: 0, raftWorld: { x: 0, z: 0 }, currentDir: cur, dest: { x: Math.cos(destAng) * C.DEST_DIST, z: Math.sin(destAng) * C.DEST_DIST },
    signal: false, reachedVesper: false, elderDead: false, beaconLit: false, islandsSeen: 0, buildPiece: 'foundation', pinned: null, sharkKills: 0, boostT: {}
  };
}

export const game = {
  saveT: 0, tickT: 0, V: new THREE.Vector2(),

  init(scene, camera) {
    this.scene = scene; this.camera = camera;
    G.flow = new THREE.Vector2();
    G.state = freshState();
    setItemModelFn(itemModel);
    raft.init(scene); player.init(camera); tools.init(scene); shark.init(scene);
    debris.init(scene); islands.init(scene); fauna.init(scene);
    progress.init();
    this.loadSettings();
    const b = G.bus;
    b.on('world:play', (id) => this.startWorld(id));
    b.on('world:new', (o) => { const w = profile.newWorld(o.name, o.difficulty); this.startWorld(w.id, true); });
    b.on('world:deleted', (id) => { if (id === G.worldId) { G.worldId = null; } });
    b.on('tomenu', () => this.toMenu());
    b.on('useboost', (id) => this.useBoost(id));
    b.on('tutorial:done', () => { if (!shark.alive && shark.respawnT > 60) shark.respawnT = 30; });
    // the first shark of a session makes an entrance: it dives beside the raft and bursts out of the water
    b.on('shark:spawn', (tier) => {
      if (this._sharkIntro || tier >= 4 || !G.started || player.platform !== 'raft' || G.settings.difficulty === 'peaceful') return;
      this._sharkIntro = true;
      const a = rand(0, Math.PI * 2); shark.pos.set(player.world.x + Math.cos(a) * 26, -6, player.world.z + Math.sin(a) * 26);
      shark.state = 'breachPrep'; shark.timer = 7;
    });
    b.on('respawn', () => { player.respawn(); audio.play('gasp', { vol: 0.8 }); this.save(); });
    b.on('sleep', () => this.sleep());
    b.on('beacon:lit', (isle) => this.lightBeacon(isle));
    b.on('settings', () => { audio.applyVolumes(); if (G.worldId) profile.updateWorld(G.worldId, { difficulty: G.settings.difficulty }); });
    b.on('settings:save', () => this.saveSettings());
    b.on('death', () => { sdk.gameplayStop(); });
    b.on('shark:killed', () => this.save());
    b.on('quest:done', () => this.save());
    // world setup behind the title screen
    this.peekSave();
    raft.newRaft();
    shark.spawn(0);
  },

  // ---------- settings ----------
  loadSettings() {
    try { const s = JSON.parse(sdk.dataGet(SET_KEY) || 'null'); if (s) Object.assign(G.settings, s); } catch (e) { /* ignore */ }
  },
  saveSettings() { try { sdk.dataSet(SET_KEY, JSON.stringify(G.settings)); } catch (e) { /* ignore */ } },

  // ---------- saving ----------
  peekSave() {
    // migrate the old single save into the first world slot
    try {
      const raw = sdk.dataGet(SAVE_KEY);
      if (raw && !profile.d.migrated) {
        const d = JSON.parse(raw);
        if (d && d.v === 1) {
          const w = profile.newWorld('Voyage 1', G.settings.difficulty || 'normal');
          w.day = d.env ? d.env.day : 1; w.cells = d.raft && d.raft.c ? d.raft.c.length : 4; w.travel = d.state ? d.state.travel : 0;
          sdk.dataSet(WKEY(w.id), raw); sdk.dataRemove(SAVE_KEY);
        }
      }
      profile.d.migrated = true; profile.save();
    } catch (e) { console.warn('save migration failed', e); }
  },
  save() {
    if (!G.started || player.dead) return;
    const s = Object.assign({}, G.state); delete s.supplyMarker;
    if (!G.worldId) return;
    const d = { v: 1, state: s, inv: inv.serialize(), raft: raft.serialize(), player: player.serialize(), env: { t: env.timeOfDay, day: env.day }, shark: shark.serialize(), t: Date.now() };
    try { sdk.dataSet(WKEY(G.worldId), JSON.stringify(d)); } catch (e) { console.warn('save failed', e); }
    profile.updateWorld(G.worldId, { last: Date.now(), day: env.day, cells: raft.cells.size, travel: Math.round(G.state.travel || 0), rank: G.state.level, difficulty: G.settings.difficulty });
    if (!this.thumbT || performance.now() - this.thumbT > 45000) { this.thumbT = performance.now(); G.wantThumb = G.worldId; }
  },
  load(d) {
    G.state = Object.assign(freshState(), d.state);
    for (const k of ['discovered', 'blueprints', 'knownRecipes', 'seenRecipes', 'stats', 'ach', 'perks']) G.state[k] = G.state[k] || {};
    G.state.bounties = G.state.bounties || []; G.state.notes = G.state.notes || []; G.state.boostT = G.state.boostT || {};
    inv.load(d.inv); raft.load(d.raft); player.load(d.player);
    env.timeOfDay = d.env ? d.env.t : 0.3; env.day = d.env ? d.env.day : 1;
    shark.load(d.shark || {});
    islands.clear(); debris.clear();
    islands.nextAt = G.state.travel + 260;
    ocean.raftWorld.set(G.state.raftWorld.x, G.state.raftWorld.z);
    if (G.state.beaconLit) G.state.quest = Math.max(G.state.quest, 15);
  },

  resetTransient() {
    islands.clear(); debris.clear();
    tools.hook.state = 'idle'; tools.hook.items = []; tools.fish.state = 'idle'; G.bait.active = false;
    for (const w of fauna.whales.slice()) { this.scene.remove(w.obj); } fauna.whales.length = 0;
    shark.alive = false; shark.obj.visible = false; shark.state = 'none'; shark.boss = false;
    G.hurtFlash = 0; G.camShake = 0; G.sleeping = false; this.elderT = 0; this.V.set(0, 0);
    progress.eventT = 150;
  },
  startWorld(id, fresh = false) {
    audio.init();
    if (G.started && G.worldId && G.worldId !== id) this.save();
    if (G.started && G.worldId === id && !fresh) { ui.close(); return; } // resume current
    const w = profile.world(id); if (!w) return;
    let data = null;
    if (!fresh) { try { data = JSON.parse(sdk.dataGet(WKEY(id)) || 'null'); } catch (e) { data = null; } }
    this.resetTransient();
    G.worldId = id;
    G.settings.difficulty = w.difficulty || 'normal';
    if (!data) {
      G.state = freshState();
      inv.reset(); raft.newRaft(); player.reset(); player.pos.set(0.75, C.DECK, 0.75); player.hp = 100; player.food = 82; player.water = 78; player.o2 = 30; player.yaw = Math.atan2(-Math.cos(G.state.currentDir), -Math.sin(G.state.currentDir)); player.pitch = -0.12;
      islands.nextAt = 150;
      env.timeOfDay = 0.29; env.day = 1; env.setWeather('clear');
      shark.tier = 0; shark.respawnT = profile.d.tutorialDone ? 20 : 9999; // the tutorial brings the shark in itself
      inv.add('hook_plastic', 1, true);
      for (let i = 0; i < 9; i++) { const k = ['plank', 'plastic', 'leaf'][i % 3]; const a = rand(-0.8, 0.8); debris.spawn(k, Math.cos(G.state.currentDir + Math.PI + a) * rand(-14, -40) + rand(-6, 6), Math.sin(G.state.currentDir + Math.PI + a) * rand(-14, -40) + rand(-6, 6)); }
    } else this.load(data);
    G.started = true; G.paused = false;
    progress._baseSeen = false; progress.checkBase(); // remember the current base rating without a fanfare
    this._sharkIntro = false;
    ui.close();
    sdk.gameplayStart();
    progress.daily();
    this.save();
    if (shark.alive) shark.timer = 30;
    if (!data && !profile.d.tutorialDone) setTimeout(() => tutorial.start(), 600);
    if (profile.d.welcome) {
      const show = () => { if (!profile.d.welcome) return; profile.d.welcome = false; profile.save(); ui.banner('Welcome gift', 'You have ' + profile.pearls + ' Pearls to spend. Open the Shop from the pause menu (' + G.keyLabel('pause') + ').', 'gold'); };
      if (profile.d.tutorialDone) setTimeout(show, 6000); else G.bus.on('tutorial:done', () => setTimeout(show, 4500));
    }
  },
  toMenu() {
    this.save();
    G.wantThumb = G.worldId;
    tutorial.active && tutorial.finish(true);
    G.started = false; G.paused = false;
    sdk.gameplayStop();
    ui.open('title');
  },
  useBoost(id) {
    const it = byId(id); if (!it || !profile.takeBoost(id)) return;
    const s = G.state; s.boostT = s.boostT || {};
    if (id === 'boost_lucky') s.boostT.lucky = (s.boostT.lucky || 0) + it.dur;
    if (id === 'boost_repel') { s.boostT.repel = (s.boostT.repel || 0) + it.dur; if (shark.alive && shark.state !== 'dead') shark.flee(); }
    if (id === 'boost_xp') s.boostT.xp = (s.boostT.xp || 0) + it.dur;
    if (id === 'boost_flare') { const c = debris.rare('supply'); G.state.supplyMarker = c; }
    if (id === 'boost_kit') progress.give({ plank: 12, plastic: 12, leaf: 8, rope: 4, scrap: 4 }, 'Salvage Kit');
    audio.ui('perfect', 0.7);
    ui.banner('Boost activated', it.name, 'gold');
  },

  sleep() {
    if (G.sleeping) return;
    G.sleeping = true; ui.sleep(true);
    setTimeout(() => {
      env.timeOfDay = 0.27; if (env.timeOfDay < 0.5) env.day++;
      player.food = Math.max(5, player.food - 12); player.water = Math.max(5, player.water - 15); player.hp = Math.min(player.maxHp, player.hp + 25);
      G.state.stats.nights = (G.state.stats.nights || 0) + 1;
      env.update(0, true);
      setTimeout(() => { ui.sleep(false); G.sleeping = false; this.save(); }, 900);
    }, 1400);
  },

  lightBeacon(isle) {
    G.state.beaconLit = true;
    isle.setBeacon(true);
    audio.ui('discover', 1); audio.ui('chime', 0.8);
    sdk.happytime();
    ui.banner('Vesper Station', 'The beacon is lit!', 'gold');
    this.wonderT = 60;
    this.save();
  },

  // ---------- navigation / world flow ----------
  navigate(dt) {
    const nav = navState();
    const s = G.state;
    let vx = 0, vz = 0;
    if (!nav.anchor) {
      vx = Math.cos(s.currentDir) * C.DRIFT_SPEED; vz = Math.sin(s.currentDir) * C.DRIFT_SPEED;
      if (nav.sail) { const h = nav.sail.data.heading || 0; const f = 1 + env.storm * 0.3; vx += -Math.sin(h) * C.SAIL_SPEED * f; vz += -Math.cos(h) * C.SAIL_SPEED * f; vx -= Math.cos(s.currentDir) * C.DRIFT_SPEED * 0.6; vz -= Math.sin(s.currentDir) * C.DRIFT_SPEED * 0.6; }
      if (nav.engine) { const h = nav.engine.data.heading || 0; vx += -Math.sin(h) * C.ENGINE_SPEED; vz += -Math.cos(h) * C.ENGINE_SPEED; }
    }
    // the ocean current slowly meanders
    s.currentDir += Math.sin(G.t * 0.004) * dt * 0.002;
    this.V.x += (vx - this.V.x) * damp(nav.anchor ? 1.5 : 0.4, dt);
    this.V.y += (vz - this.V.y) * damp(nav.anchor ? 1.5 : 0.4, dt);
    G.flow.set(-this.V.x, -this.V.y);
    // islands block the raft
    if (islands.raftBlock(raft.radius || 2)) { this.V.multiplyScalar(0.5); }
    // Vesper Station is fixed in the world: don't let the raft sail through it
    {
      const vx2 = s.dest.x - (s.raftWorld.x + this.V.x * dt), vz2 = s.dest.z - (s.raftWorld.z + this.V.y * dt);
      const minD = 46 * 1.12 + (raft.radius || 2);
      if (Math.hypot(vx2, vz2) < minD && Math.hypot(vx2, vz2) < Math.hypot(s.dest.x - s.raftWorld.x, s.dest.z - s.raftWorld.z)) { this.V.set(0, 0); G.flow.set(0, 0); }
    }
    s.raftWorld.x += this.V.x * dt; s.raftWorld.z += this.V.y * dt;
    s.travel += Math.hypot(this.V.x, this.V.y) * dt;
    ocean.raftWorld.set(s.raftWorld.x, s.raftWorld.z);
    ocean.flow.copy(G.flow);
    // Vesper Station: a fixed point in the world
    const dx = s.dest.x - s.raftWorld.x, dz = s.dest.z - s.raftWorld.z; const dd = Math.hypot(dx, dz);
    let ves = islands.list.find((i) => i.type === 'vesper');
    if (!ves && dd < 2600) ves = islands.spawn(new THREE.Vector3(dx, 0, dz), 'vesper', 777);
    if (ves) {
      ves.pos.set(dx, 0, dz);
      if (dd > 3200) islands.remove(ves);
      if (G.state.beaconLit) ves.setBeacon(true);
    }
    if (dd < 330 && !s.reachedVesper) { s.reachedVesper = true; ui.banner('Vesper Station', 'The tower looms above you. The water churns…', 'warn'); }
    if (s.reachedVesper && !s.elderDead && !(shark.boss && shark.alive)) {
      if (!this.elderT) this.elderT = 6;
      this.elderT -= dt;
      if (this.elderT <= 0) { this.elderT = 0; shark.spawn(4, true); shark.pos.set(dx + 20, -4, dz); ui.banner('Gnash the Elder', 'The oldest hunter in these waters rises.', 'warn'); audio.play('growl2', { vol: 1, rate: 0.7 }); }
    }
  },

  update(dt) {
    U.uTime.value = G.t;
    const cam = this.camera;
    if (!G.started) { this.titleUpdate(dt); return; }
    // hotkeys
    if (!player.dead) {
      if (input.hit('inventory') && (!ui.screen || ui.screen === 'inv' || ui.screen === 'chest')) ui.toggleInv();
      if (input.hit('journal')) { if (ui.screen === 'journal') ui.close(); else if (!ui.screen) ui.open('journal'); }
      if (input.hit('pause') && !ui.screen) ui.open('pause');
      if (!G.menuOpen) {
        const dg = input.digitPressed(); if (dg >= 0 && dg !== inv.sel) { inv.sel = dg; inv.changed(); audio.ui('click', 0.25); }
        if (input.wheel) { inv.sel = (inv.sel + (input.wheel > 0 ? 1 : 9)) % 10; inv.changed(); }
        if (input.hit('drop') && inv.held()) { const id = inv.held().id; inv.useHeld(); if (['plank', 'plastic', 'leaf', 'scrap'].includes(id)) { cam.getWorldDirection(this._d || (this._d = new THREE.Vector3())); debris.spawn(id, cam.position.x + this._d.x * 1.5, cam.position.z + this._d.z * 1.5); } ui.toast('Dropped ' + ITEMS[id].name); }
        if (input.hit('eat')) { const i = inv.find((d) => d && d.cat === 'food' && (d.food > 0 || d.water > 0) && !d.raw); if (i >= 0) { const prev = inv.sel; inv.sel = i; tools.consume(ITEMS[inv.slots[i].id]); inv.sel = prev; inv.changed(); } }
      }
    }
    if (G.paused) { player.updateCamera(dt); return; }
    G.t += dt;
    env.update(dt);
    for (const k in G.state.boostT || {}) if (G.state.boostT[k] > 0) G.state.boostT[k] = Math.max(0, G.state.boostT[k] - dt);
    this.navigate(dt);
    raft.update(dt);
    // physics substeps keep movement identical at 60/144/240 Hz
    const steps = Math.max(1, Math.ceil(dt / (1 / 60)));
    for (let i = 0; i < steps; i++) player.update(dt / steps, islands);
    if (player.mode === 'walk' && Math.hypot(player.vel.x, player.vel.z) > 0.5) G.state.stats.walked = (G.state.stats.walked || 0) + dt;
    else if (Math.abs(input.lookDelta().x) > 0) G.state.stats.walked = (G.state.stats.walked || 0) + dt * 0.25;
    player.updateCamera(dt);
    interact.update(dt, cam);
    tools.update(dt, cam, islands, debris);
    debris.update(dt, G.flow);
    islands.update(dt, G.flow);
    fauna.update(dt, G.flow, cam);
    shark.update(dt);
    stationsTick(dt);
    pets.update(dt);
    tutorial.update(dt);
    ocean.update(dt, cam);
    particles.update(dt, G.flow, (x, z) => ocean.heightAt(x, z));
    this.tickT += dt;
    if (this.tickT > 0.5) { this.tickT = 0; progress.tick(0.5); }
    progress.events(dt);
    this.saveT += dt;
    if (this.saveT > 30) { this.saveT = 0; this.save(); }
    if (this.wonderT > 0) this.wonderT -= dt;
    this.audioMix(dt);
  },

  titleUpdate(dt) {
    G.t += dt;
    env.update(dt * 0.5);
    G.flow.set(-Math.cos(G.state.currentDir) * 1.2, -Math.sin(G.state.currentDir) * 1.2);
    ocean.raftWorld.x -= G.flow.x * dt; ocean.raftWorld.y -= G.flow.y * dt;
    ocean.flow.copy(G.flow);
    raft.update(dt);
    if (!shark.alive) shark.spawn(0);
    shark.timer = 999; if (shark.state !== 'roam' && shark.state !== 'breach' && shark.state !== 'breachPrep') shark.state = 'roam';
    shark.update(dt);
    debris.update(dt, G.flow);
    stationsTick(dt);
    pets.update(dt);
    // slow cinematic orbit around the raft
    const a = G.t * 0.05;
    const cam = this.camera;
    cam.position.set(raft.center.x + Math.cos(a) * 11, 3.2 + Math.sin(G.t * 0.3) * 0.3, raft.center.y + Math.sin(a) * 11);
    cam.lookAt(raft.center.x, 0.8, raft.center.y);
    U.uCamUnder.value = 0;
    ocean.update(dt, cam);
    particles.update(dt, G.flow, (x, z) => ocean.heightAt(x, z));
    G.player.world.copy(cam.position);
    this.audioMix(dt);
  },

  audioMix(dt) {
    const p = player; const under = G.started && p.underwater;
    const onRaft = G.started && p.platform === 'raft';
    const st = env.storm;
    audio.setLoop('amb_lap', under ? 0 : (onRaft ? 0.55 : 0.4));
    audio.setLoop('amb_swell', under ? 0 : 0.35 + st * 0.3);
    audio.setLoop('amb_wind', under ? 0 : 0.12 + env.wind * 0.12);
    audio.setLoop('amb_storm', under ? 0 : st * 0.65);
    audio.setLoop('amb_rain', under ? 0 : (env.rainAmt || 0) * 0.75);
    audio.setLoop('amb_underwater', under ? 0.85 : 0, 'deep');
    audio.setLoop('amb_creak', onRaft ? 0.12 + Math.min(0.3, Math.abs(raft.pitchV) * 2 + Math.abs(raft.rollV) * 2) : 0.02);
    if (!G.state.stats || Math.random() < dt * 0.01 * (islands.nearest() && islands.nearest().dist < 200 ? 4 : 0.5)) audio.play(['gull1', 'gull2'], { vol: 0.3 });
    let mood = env.night > 0.55 ? 'night' : 'day';
    if (st > 0.6) mood = 'storm';
    const ni = islands.nearest();
    if ((ni && ni.dist < 120) || this.wonderT > 0) mood = 'wonder';
    const danger = shark.alive && shark.state !== 'dead' ? clamp((shark.threat - 0.45) * 1.8, 0, 1) * (G.player.world.distanceTo(shark.pos) < 50 ? 1 : 0.3) : 0;
    audio.update(dt, this.camera, under, mood, G.started ? danger : 0);
  }
};
export { SAVE_KEY };
void STATIONS;
