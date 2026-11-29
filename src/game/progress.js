// Story quests, rotating bounties, XP & perks, achievements, lore bottles,
// random sea events and the daily Tide Chest.
import * as THREE from 'three';
import { G, C } from '../core/ctx.js';
import { inv } from './inventory.js';
import { ITEMS, loot, BLUEPRINTS, RECIPES, PIECES } from './items.js';
import { raft } from './raft.js';
import { shark } from './shark.js';
import { debris } from '../world/debris.js';
import { fauna } from '../world/fauna.js';
import { env } from '../world/env.js';
import { audio } from '../core/audio.js';
import { sdk } from '../core/sdk.js';
import { rand, randInt, pick, chance, todayKey, daysBetween } from '../core/util.js';
import { profile } from './profile.js';

const st = () => G.state.stats;
const n = (k) => st()[k] || 0;

export const QUESTS = [
  { id: 'look', title: 'Get your bearings', desc: 'Look around with the mouse. Move with {forward}{left}{back}{right}.', check: () => [Math.min(n('walked'), 4), 4], xp: 10 },
  { id: 'hook', title: 'Salvage the sea', desc: 'Select the Plastic Hook [1]. Hold {use} to throw it at floating debris, hold {use} again to reel it in. Collect 6 Plank, 6 Plastic and 4 Palm Leaf.', check: () => [Math.min(n('got_plank'), 6) + Math.min(n('got_plastic'), 6) + Math.min(n('got_leaf'), 4), 16], xp: 25, reward: { rope: 2 } },
  { id: 'rope', title: 'Twist some rope', desc: 'Open your inventory with {inventory} and craft Rope from palm leaves.', check: () => [Math.min(n('craft_rope'), 1), 1], xp: 15 },
  { id: 'spear', title: 'Something is circling', desc: 'Craft a Wooden Spear. When the shark bites your raft, stab it until it flees.', check: () => [Math.min(n('craft_spear_wood') + n('craft_spear_tooth') + n('craft_spear_metal'), 1), 1], xp: 20 },
  { id: 'expand', title: 'Room to breathe', desc: 'Craft a Building Hammer. Add 2 Foundations to your raft ({alt} with the hammer chooses the piece).', check: () => [Math.min(n('built_foundation'), 2), 2], xp: 30, reward: { plastic: 3 } },
  { id: 'water', title: 'Fresh water', desc: 'Craft an Empty Cup and a Simple Purifier. Scoop seawater ({use} at the raft edge), boil it, then drink.', check: () => [Math.min(n('purified'), 1), 1], xp: 30 },
  { id: 'food', title: 'A warm meal', desc: 'Craft a Fishing Rod and a Simple Grill. Catch a fish and cook it.', check: () => [Math.min(n('cooked'), 1), 1], xp: 30 },
  { id: 'land', title: 'Land ho!', desc: 'An island is on the horizon. Craft a Driftwood Anchor, drop it near the island and swim ashore.', check: () => [Math.min(n('landed'), 1), 1], xp: 50 },
  { id: 'gather', title: 'Island bounty', desc: 'Gather Stone, Sand, Clay and Metal Ore (hold {interact}). Open the island cache.', check: () => [['stone', 'sand', 'clay', 'ore'].filter((k) => G.state.discovered[k]).length + Math.min(n('caches'), 1), 5], xp: 50 },
  { id: 'smelt', title: 'Fire and metal', desc: 'Build a Clay Smelter and smelt a Metal Ingot.', check: () => [Math.min(n('smelted'), 1), 1], xp: 50 },
  { id: 'sail', title: 'Catch the wind', desc: 'Build a Sail (its blueprint is in island caches) and raise it toward where you want to go.', check: () => [raft.stations.some((s) => s.id === 'sail' && s.data.open) ? 1 : 0, 1], xp: 60 },
  { id: 'radio', title: 'A voice in the static', desc: 'Circuit boards hide in crates and supply drops. Build a Radio Receiver and an Antenna, then tune in.', check: () => [G.state.signal ? 1 : 0, 1], xp: 80 },
  { id: 'voyage', title: 'Follow the signal', desc: 'Steer toward the signal marker on your compass. Vesper Station is waiting.', check: () => [G.state.reachedVesper ? 1 : 0, 1], xp: 100 },
  { id: 'elder', title: 'The Elder wakes', desc: 'Something ancient guards Vesper Station. Defeat Gnash the Elder.', check: () => [G.state.elderDead ? 1 : 0, 1], xp: 150 },
  { id: 'beacon', title: 'Light the beacon', desc: 'Go ashore at Vesper Station and light the beacon for every lost raft at sea.', check: () => [G.state.beaconLit ? 1 : 0, 1], xp: 200 }
];

const BOUNTIES = [
  { k: 'fish', t: (q) => 'Catch ' + q + ' fish', r: [3, 6] },
  { k: 'barrel', t: (q) => 'Hook ' + q + ' barrels', r: [2, 4] },
  { k: 'repel', t: (q) => 'Drive the shark away ' + q + ' time' + (q > 1 ? 's' : ''), r: [1, 2] },
  { k: 'built_foundation', t: (q) => 'Build ' + q + ' foundations', r: [3, 6] },
  { k: 'cooked', t: (q) => 'Cook ' + q + ' meals', r: [3, 5] },
  { k: 'purified', t: (q) => 'Purify ' + q + ' cups of water', r: [2, 4] },
  { k: 'trees', t: (q) => 'Fell ' + q + ' palm trees', r: [2, 4] },
  { k: 'got_plank', t: (q) => 'Collect ' + q + ' planks', r: [15, 30] },
  { k: 'debris', t: (q) => 'Salvage ' + q + ' pieces of flotsam', r: [20, 40] },
  { k: 'gathered', t: (q) => 'Gather ' + q + ' island resources', r: [6, 12] }
];
const BOUNTY_REWARDS = [{ nail: 6 }, { rope: 4 }, { cup_fresh: 1, cooked_mackerel: 1 }, { ingot: 2 }, { cloth: 2 }, { scrap: 4 }, { glass: 1, bolt: 2 }, { poultice: 1 }, { circuit: 1 }];

export const ACHIEVEMENTS = [
  { id: 'first_plank', name: 'Flotsam & Jetsam', desc: 'Salvage your first debris', check: () => n('debris') >= 1 },
  { id: 'barrels', name: 'Barrel Diver', desc: 'Crack open 10 barrels', check: () => n('barrel') >= 10 },
  { id: 'shipwright', name: 'Shipwright', desc: 'Grow your raft to 12 foundations', check: () => raft.cells.size >= 12 },
  { id: 'flotilla', name: 'A Floating Town', desc: 'Grow your raft to 36 foundations', check: () => raft.cells.size >= 36 },
  { id: 'two_story', name: 'Room With a View', desc: 'Build an upper floor', check: () => raft.floors.size >= 1 },
  { id: 'tower', name: 'Crow\'s Nest', desc: 'Build a third storey', check: () => raft.topLevel() >= 2 },
  { id: 'skyline', name: 'Skyline', desc: 'Build all the way to the fifth storey', check: () => raft.topLevel() >= 4 },
  { id: 'fort', name: 'Stilt Fort', desc: 'Reach the Stilt Fort base rating', check: () => (G.state.baseTier || 0) >= 4 },
  { id: 'citadel', name: 'Sea Citadel', desc: 'Reach the Sea Citadel base rating', check: () => (G.state.baseTier || 0) >= 6 },
  { id: 'angler', name: 'Angler', desc: 'Catch 10 fish', check: () => n('fish') >= 10 },
  { id: 'glimmer', name: 'Glimmer in the Dark', desc: 'Catch a Glimmerfish', check: () => n('caught_glimmer') >= 1 },
  { id: 'chef', name: 'Galley Chef', desc: 'Cook 15 meals', check: () => n('cooked') >= 15 },
  { id: 'hydrated', name: 'Desalinator', desc: 'Purify 15 cups of water', check: () => n('purified') >= 15 },
  { id: 'repel', name: 'Not Today', desc: 'Drive the shark away from your raft', check: () => n('repel') >= 1 },
  { id: 'kill1', name: 'Toothless', desc: 'Defeat a shark', check: () => n('sharkKills') >= 1 },
  { id: 'gnash', name: 'Gnash Bested', desc: 'Defeat Gnash (tier III)', check: () => n('maxTierKilled') >= 2 },
  { id: 'landfall', name: 'Landfall', desc: 'Set foot on an island', check: () => n('landed') >= 1 },
  { id: 'hopper', name: 'Island Hopper', desc: 'Visit 5 islands', check: () => n('landed') >= 5 },
  { id: 'lumberjack', name: 'Palm Feller', desc: 'Fell 10 palm trees', check: () => n('trees') >= 10 },
  { id: 'storm', name: 'Storm Chaser', desc: 'Survive a storm', check: () => n('storms') >= 1 },
  { id: 'nights', name: 'Night Watch', desc: 'Survive 5 nights', check: () => n('nights') >= 5 },
  { id: 'deep', name: 'Deep Diver', desc: 'Dive 10 m below the surface', check: () => n('maxDepth') >= 10 },
  { id: 'whale', name: 'Leviathan', desc: 'Watch a whale breach', check: () => n('whales') >= 1 },
  { id: 'supply', name: 'Special Delivery', desc: 'Open a supply crate', check: () => n('supply') >= 1 },
  { id: 'streak', name: 'Tide Keeper', desc: 'Claim the Tide Chest 3 days in a row', check: () => (G.state.streak || 0) >= 3 },
  { id: 'distance', name: 'Long Haul', desc: 'Travel 10 km', check: () => (G.state.travel || 0) >= 10000 },
  { id: 'signal', name: 'Signal Found', desc: 'Lock on to the Vesper signal', check: () => !!G.state.signal },
  { id: 'vesper', name: 'Keeper of the Light', desc: 'Light the Vesper beacon', check: () => !!G.state.beaconLit }
];

const NOTES = [
  'Day 12. The water hasn\'t stopped rising. Old Tamsin says the beacons along the shelf went dark one by one — all except Vesper. If anyone is left, they\'ll be there. — R.',
  'To whoever finds this: the big grey one follows the rafts. The fishermen called him Gnash. Strike him when he bites and he backs off. He always comes back. Always bigger.',
  'Vesper Station ran on its own power, they said. A lighthouse with a radio heart. You\'ll need a receiver to hear it calling. Circuit boards wash up in the crates sometimes.',
  'We found an island with metal in its rocks and clay at the bottom of the lagoon. Built a smelter out of mud and stubbornness. — the Okafor family',
  'Storm season. Lash everything down. Keep a spear by the edge. The shark loves thunder.',
  'If you are reading this, you are not alone. There were forty of us on the flotilla. The sea split us up. Head for the light. — Mara',
  'The Elder. That\'s what the radio operator called the oldest one — scarred, glowing at night like the sea itself is angry. It circles Vesper. It never sleeps.',
  'Light the beacon and every raft for a hundred miles will see it. That was the plan. That was always the plan.'
];

// Base rating: every piece adds to it, height counts extra. Tiers pay out once.
export const BASE_TIERS = [[0, 'Driftwood Raft'], [50, 'Raft Camp'], [200, 'Floating Hut'], [500, 'Sea House'], [1000, 'Stilt Fort'], [1800, 'Floating Town'], [3000, 'Sea Citadel'], [4600, 'Leviathan Keep'], [7000, 'Legend of the Deep']];
export function baseScore() {
  let sc = raft.cells.size * PIECES.foundation.score + raft.floors.size * PIECES.floor.score + raft.pillars.size * PIECES.pillar.score + raft.stairs.size * PIECES.stairs.score + raft.roofs.size * PIECES.roof.score;
  for (const e of raft.edges.values()) sc += e.type === 'net' ? 6 : (PIECES[e.type] ? PIECES[e.type].score : 0);
  sc += raft.stations.length * 20;
  const top = raft.topLevel(); sc += top * 140 + (top >= 3 ? 200 : 0);
  return sc;
}
export function baseTier(sc) { let t = 0; for (let i = 0; i < BASE_TIERS.length; i++) if (sc >= BASE_TIERS[i][0]) t = i; return t; }

const PERKS = { 2: ['hp', 'Hardy', '+10 max health'], 3: ['arm', 'Strong Arm', 'Throw your hook 15% farther'], 4: ['reel', 'Quick Reel', 'Reel in 25% faster'], 5: ['lungs', 'Deep Lungs', '+25% breath underwater'], 6: ['gut', 'Iron Gut', 'Hunger and thirst drain 15% slower'], 7: ['spear', 'Harpooner', '+20% spear damage'], 8: ['swim', 'Strong Stroke', 'Swim 15% faster'], 9: ['hp', 'Weathered', '+10 max health'], 10: ['tough', 'Scarred Hide', 'Shark bites hurt 15% less'] };

export const progress = {
  init() {
    const b = G.bus;
    b.on('pickup', (id, k) => { st()['got_' + id] = n('got_' + id) + k; });
    b.on('stat', (k) => { st()[k] = n(k) + 1; this.xpFor(k); });
    b.on('crafted', (id) => { st()['craft_' + id] = n('craft_' + id) + 1; this.addXP(ITEMS[id].cat === 'place' ? 6 : 3); });
    b.on('built', (piece, pos, lvl) => {
      st()['built_' + piece] = n('built_' + piece) + 1; st().built = n('built') + 1;
      this.addXP((piece === 'foundation' ? 3 : 2) + (lvl || 0));
      if (pos && PIECES[piece] && PIECES[piece].score) G.bus.emit('buildscore', PIECES[piece].score + (lvl || 0) * 4, pos);
    });
    b.on('raft:changed', () => this.checkBase());
    b.on('placed', () => this.addXP(5));
    b.on('caught', (id) => { st().fish = n('fish') + 1; st()['caught_' + id] = n('caught_' + id) + 1; this.addXP(id === 'glimmer' ? 25 : 6); });
    b.on('shark:killed', (tier, boss) => {
      st().sharkKills = n('sharkKills') + 1; st().maxTierKilled = Math.max(n('maxTierKilled'), tier); G.state.sharkKills = n('sharkKills');
      this.addXP(60 * (tier + 1));
      if (boss) G.state.elderDead = true;
      if (n('sharkKills') === 1 || boss) sdk.happytime();
    });
    b.on('shark:flee', () => { st().repel = n('repel') + 1; this.addXP(15); });
    b.on('shark:hit', () => this.addXP(2));
    b.on('treefell', () => { st().trees = n('trees') + 1; this.addXP(6); });
    b.on('newday', () => { st().nights = n('nights') + 1; G.state.jellyBloom = false; this.addXP(20); });
    b.on('weather', (w) => { if (w === 'clear' && this._inStorm) { st().storms = n('storms') + 1; this.addXP(30); } this._inStorm = w === 'storm'; });
    b.on('whale:breach', () => { st().whales = n('whales') + 1; });
    b.on('discover', (id) => {
      this.addXP(5);
      // newly unlocked recipes
      for (const r of RECIPES) {
        if (r.unlock !== 'discover' || G.state.knownRecipes[r.id]) continue;
        if (Object.keys(r.cost).every((k) => G.state.discovered[k])) { G.state.knownRecipes[r.id] = 1; G.bus.emit('unlocked', r.id); }
      }
    });
    b.on('openloot', (table, title) => this.openLoot(table, title));
    b.on('give', (items, title) => this.give(items, title));
    b.on('bottle', () => this.readBottle());
    b.on('haul', (k) => { this.addXP(k * 3); if (k >= 3) profile.addPearls(k - 1, 'Haul'); });
    b.on('shark:killed', (tier, boss) => profile.addPearls(boss ? 200 : 25 * (tier + 1), 'Shark'));
    this.eventT = 150;
  },

  checkBase() {
    if (!G.state || !G.started) return;
    const sc = baseScore(); const t = baseTier(sc);
    G.state.baseScore = sc;
    const best = G.state.baseTier || 0;
    if (!this._baseSeen) { this._baseSeen = true; if (t > best) G.state.baseTier = t; return; } // loading a world: no fanfare
    if (t > best) {
      G.state.baseTier = t;
      {
        const reward = 15 * t;
        profile.addPearls(reward, 'Base upgrade');
        this.addXP(25 * t);
        G.bus.emit('base:tier', t, BASE_TIERS[t][1], reward);
      }
    }
  },
  xpFor(k) {
    const map = { debris: 1, barrel: 4, purified: 5, cooked: 4, harvest: 4, smelted: 5, gathered: 2, caches: 20, netted: 0.5, repair: 1, supply: 15, gullscare: 3, scoop: 0 };
    if (map[k]) this.addXP(map[k]);
  },
  addXP(x) {
    const s = G.state;
    if (s.boostT && s.boostT.xp > 0) x *= 1.5;
    s.xp = (s.xp || 0) + x;
    while (s.xp >= this.need(s.level)) {
      s.xp -= this.need(s.level); s.level++;
      const perk = PERKS[s.level];
      if (perk) { if (perk[0] === 'hp') s.perkHP = (s.perkHP || 0) + 10; else s.perks[perk[0]] = 1; }
      else s.perkHP = (s.perkHP || 0) + 5;
      G.bus.emit('levelup', s.level, perk ? { name: perk[1], desc: perk[2] } : { name: 'Seasoned', desc: '+5 max health' });
      profile.addPearls(15 + s.level * 5, 'Rank up');
      audio.ui('unlock', 0.8);
    }
    G.bus.emit('xp');
  },
  need(level) { return 70 + level * 45; },

  quest() { return QUESTS[G.state.quest] || null; },
  questDesc(q) {
    if (G.isTouch && q.id === 'look') return 'Drag on the right to look, slide your left thumb to move.';
    const lbl = (a) => G.keyLabel(a);
    return q.desc.replace(/\{(\w+)\}/g, (m, a) => lbl(a));
  },

  give(items, title, extra) {
    const lost = [];
    for (const k in items) { if (!items[k]) continue; if (k === 'pearls') { profile.addPearls(items[k], title); continue; } const left = inv.add(k, items[k], true); if (left) lost.push(k); }
    G.bus.emit('loot', title, items, extra || null);
    if (lost.length) G.bus.emit('toast', 'Inventory full — some items were lost');
  },
  nextBlueprint(count = 1) {
    const out = [];
    for (const id of BLUEPRINTS) { if (out.length >= count) break; if (!G.state.blueprints[id]) { G.state.blueprints[id] = 1; out.push(id); } }
    for (const id of out) G.bus.emit('blueprint', id);
    return out;
  },
  openLoot(table, title) {
    const items = table === 'lucky' ? loot('crate') : loot(table);
    const pr = { barrel: [0.15, 3, 8], crate: [0.5, 6, 15], island: [1, 20, 35], supply: [1, 25, 45], lucky: [1, 15, 40], tide: [1, 40, 40] }[table];
    if (pr && chance(pr[0])) items.pearls = randInt(pr[1], pr[2]) + (table === 'tide' ? 10 * Math.min(7, G.state.streak || 1) : 0);
    if (table === 'lucky') { items[pick(['circuit', 'ingot', 'glass', 'cooked_glimmer'])] = 1; }
    let bps = [];
    if (table === 'barrel' && !G.state.blueprints.net && n('barrel') >= 2 && chance(0.35)) { G.state.blueprints.net = 1; bps.push('net'); G.bus.emit('blueprint', 'net'); }
    if (table === 'island') { bps = bps.concat(this.nextBlueprint(n('caches') === 0 ? 2 : 1)); st().caches = n('caches') + 1; this.addXP(20); }
    if (table === 'supply') { bps = bps.concat(this.nextBlueprint(1)); st().supply = n('supply') + 1; this.addXP(15); }
    if (table === 'tide') { const s = G.state.streak || 1; items.cooked_glimmer = (items.cooked_glimmer || 0) + (s >= 3 ? 1 : 0); items.circuit = (items.circuit || 0) + (s >= 2 && chance(0.6) ? 1 : 0); }
    if (items.bottle) { /* bottles are read from inventory */ }
    this.give(items, title, bps.length ? { blueprints: bps } : null);
  },
  readBottle() {
    const s = G.state; const i = s.notes.length;
    const text = i < NOTES.length ? NOTES[i] : pick(NOTES);
    if (i < NOTES.length) s.notes.push(i);
    const extra = {};
    if (i === 2 && !s.blueprints.receiver) { s.blueprints.receiver = 1; G.bus.emit('blueprint', 'receiver'); extra.bp = 'receiver'; }
    if (chance(0.4)) { const k = pick(['circuit', 'ingot', 'nail', 'cloth']); inv.add(k, 1, true); extra.item = k; }
    G.bus.emit('note', text, i + 1, extra);
    this.addXP(10);
  },

  // ---------- per-second checks ----------
  tick(dt) {
    const s = G.state;
    // quest progress
    const q = this.quest();
    if (q) {
      const [c, m] = q.check();
      if (c >= m) {
        this.addXP(q.xp);
        if (q.reward) for (const k in q.reward) inv.add(k, q.reward[k], true);
        G.bus.emit('quest:done', q);
        profile.addPearls(20 + 4 * s.quest, 'Objective');
        s.quest++;
        audio.ui('chime', 0.7);
        if (q.id === 'beacon') G.bus.emit('ending');
      }
    }
    // bounties
    while (s.bounties.length < 2) s.bounties.push(this.newBounty());
    for (const b of s.bounties) {
      if (b.done) continue;
      const cur = n(b.k) - b.base;
      if (cur >= b.q) { b.done = true; this.addXP(b.xp); for (const k in b.reward) inv.add(k, b.reward[k], true); G.bus.emit('bounty:done', b); audio.ui('chime', 0.6); profile.addPearls(15, 'Bounty'); }
    }
    s.bounties = s.bounties.filter((b) => !b.done || (G.t - (b.doneT || (b.doneT = G.t))) < 4);
    // achievements
    for (const a of ACHIEVEMENTS) if (!s.ach[a.id] && a.check()) { s.ach[a.id] = 1; G.bus.emit('achievement', a); this.addXP(25); profile.addPearls(25, 'Achievement'); }
    // depth stat
    if (G.player && G.player.underwater) st().maxDepth = Math.max(n('maxDepth'), Math.round(G.player.depth));
    if (G.player && G.player.mode === 'walk' && G.player.platform === 'isle' && !G.player.isle.landed) { G.player.isle.landed = true; st().landed = n('landed') + 1; this.addXP(40); profile.addPearls(30, 'Landfall'); G.bus.emit('landed', G.player.isle); }
  },
  newBounty() {
    const used = G.state.bounties.map((b) => b.k);
    const opts = BOUNTIES.filter((b) => !used.includes(b.k) && (b.k !== 'trees' || n('landed') > 0) && (b.k !== 'gathered' || n('landed') > 0));
    const b = pick(opts);
    const q = randInt(b.r[0], b.r[1]);
    return { k: b.k, q, text: b.t(q), base: n(b.k), xp: 25 + q * 4, reward: pick(BOUNTY_REWARDS) };
  },

  // ---------- random events ----------
  events(dt) {
    if (!G.started) return;
    this.eventT -= dt;
    if (this.eventT > 0) return;
    this.eventT = rand(170, 300);
    const night = env.night > 0.6;
    const opts = [['flotsam', 3], ['supply', 1.6], ['whale', 1.4], ['bottle', 1.6], ['frenzy', shark.alive ? 1 : 0]];
    if (night && !G.state.jellyBloom) opts.push(['jelly', 2.5]);
    let tot = 0; for (const o of opts) tot += o[1];
    let r = Math.random() * tot, ev = opts[0][0];
    for (const o of opts) { r -= o[1]; if (r <= 0) { ev = o[0]; break; } }
    if (ev === 'flotsam') { debris.boost = 1; G.bus.emit('event', 'A field of flotsam is drifting your way!'); }
    if (ev === 'supply') { const it = debris.rare('supply'); G.state.supplyMarker = it; G.bus.emit('event', 'A supply crate is drifting nearby — follow the red smoke!'); }
    if (ev === 'whale') { fauna.spawnWhale(); G.bus.emit('event', 'Whale song echoes across the water…'); }
    if (ev === 'bottle') { debris.rare('bottle'); G.bus.emit('event', 'Something glints on the waves.'); }
    if (ev === 'jelly') { G.state.jellyBloom = true; G.bus.emit('event', 'The sea glows — a jellyfish bloom. Careful when swimming.'); }
    if (ev === 'frenzy') { shark.timer = Math.min(shark.timer, 3); G.bus.emit('event', 'The water churns. The shark is restless…'); }
  },

  daily() {
    const s = G.state; const today = todayKey();
    if (s.lastDaily === today) return;
    if (s.lastDaily && daysBetween(s.lastDaily, today) === 1) s.streak = (s.streak || 0) + 1; else s.streak = 1;
    s.lastDaily = today;
    setTimeout(() => { debris.rare('tide'); G.bus.emit('event', 'Daily Tide Chest is floating toward you! Streak: ' + s.streak + (s.streak > 1 ? ' days' : ' day')); }, 25000);
  }
};
