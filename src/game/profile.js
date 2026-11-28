// Player profile shared by every world: Pearls (soft currency earned by
// playing), owned & equipped cosmetics, boosts, world list and tutorial flag.
import { G } from '../core/ctx.js';
import { sdk } from '../core/sdk.js';

const KEY = 'driftwake_profile_v1';
const DEFAULT_EQUIP = { deck: 'deck_driftwood', float: 'float_blue', sail: 'sail_canvas', hook: 'hook_orange', flag: 'flag_ember', pet: null };

export const profile = {
  d: null, _t: null,

  load() {
    let d = null;
    try { d = JSON.parse(sdk.dataGet(KEY) || 'null'); } catch (e) { d = null; }
    if (!d || d.v !== 1) {
      d = { v: 1, pearls: 250, total: 250, owned: {}, equip: {}, boosts: {}, worlds: [], tutorialDone: false, bought: {}, seen: {}, nextWorld: 1, welcome: true };
    }
    d.owned = d.owned || {}; d.equip = Object.assign({}, DEFAULT_EQUIP, d.equip || {}); d.boosts = d.boosts || {}; d.worlds = d.worlds || []; d.bought = d.bought || {}; d.seen = d.seen || {};
    for (const k in DEFAULT_EQUIP) if (DEFAULT_EQUIP[k]) d.owned[DEFAULT_EQUIP[k]] = 1;
    this.d = d;
    return d;
  },
  save() { clearTimeout(this._t); this._t = null; try { sdk.dataSet(KEY, JSON.stringify(this.d)); } catch (e) { /* ignore */ } },
  saveSoon() { if (!this._t) this._t = setTimeout(() => this.save(), 1500); },

  get pearls() { return this.d.pearls; },
  addPearls(n, why = '') {
    n = Math.round(n); if (!n) return;
    this.d.pearls += n; if (n > 0) this.d.total += n;
    G.bus.emit('pearls', n, why);
    this.saveSoon();
  },
  spend(n) { if (this.d.pearls < n) return false; this.d.pearls -= n; G.bus.emit('pearls', -n, 'spend'); this.save(); return true; },

  owns(id) { return !!this.d.owned[id]; },
  grant(id) { this.d.owned[id] = 1; },
  equip(slot, id) { this.d.equip[slot] = id; this.save(); G.bus.emit('cosmetics'); },
  equipped(slot) { return this.d.equip[slot]; },

  boostCount(id) { return this.d.boosts[id] || 0; },
  addBoost(id, n = 1) { this.d.boosts[id] = (this.d.boosts[id] || 0) + n; },
  takeBoost(id) { if (!this.d.boosts[id]) return false; this.d.boosts[id]--; this.save(); return true; },

  // ---- worlds ----
  worlds() { return this.d.worlds.slice().sort((a, b) => (b.last || 0) - (a.last || 0)); },
  world(id) { return this.d.worlds.find((w) => w.id === id) || null; },
  newWorld(name, difficulty) {
    const id = 'w' + Date.now().toString(36);
    const w = { id, name: name || ('Voyage ' + this.d.nextWorld), difficulty: difficulty || 'normal', created: Date.now(), last: Date.now(), day: 1, cells: 4, travel: 0, thumb: null, rank: 1 };
    this.d.nextWorld++;
    this.d.worlds.push(w); this.save();
    return w;
  },
  updateWorld(id, patch) { const w = this.world(id); if (w) Object.assign(w, patch); this.saveSoon(); },
  deleteWorld(id) {
    this.d.worlds = this.d.worlds.filter((w) => w.id !== id);
    sdk.dataRemove('driftwake_world_' + id);
    this.save();
  }
};
