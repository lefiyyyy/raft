// Player inventory: 10 hotbar + 20 backpack slots + 3 equipment slots.
import { G } from '../core/ctx.js';
import { ITEMS, RECIPES } from './items.js';

export const HOTBAR = 10, BAG = 20, TOTAL = HOTBAR + BAG;

export function newSlot(id, n = 1) {
  const d = ITEMS[id];
  const s = { id, n };
  if (d && d.dur) s.dur = d.dur;
  return s;
}

export const inv = {
  slots: new Array(TOTAL).fill(null),
  equip: { head: null, body: null, feet: null },
  sel: 0,

  reset() { this.slots = new Array(TOTAL).fill(null); this.equip = { head: null, body: null, feet: null }; this.sel = 0; },
  changed() { G.bus.emit('inv'); },

  held() { return this.slots[this.sel]; },
  heldDef() { const s = this.slots[this.sel]; return s ? ITEMS[s.id] : null; },

  count(id) { let n = 0; for (const s of this.slots) if (s && s.id === id) n += s.n; return n; },
  has(cost) { for (const k in cost) if (this.count(k) < cost[k]) return false; return true; },
  space(id) {
    const d = ITEMS[id]; let sp = 0;
    for (const s of this.slots) { if (!s) sp += d.stack; else if (s.id === id && d.stack > 1) sp += d.stack - s.n; }
    return sp;
  },

  // returns number that did NOT fit
  add(id, n = 1, quiet = false, slotData = null) {
    const d = ITEMS[id]; if (!d) return n;
    if (!G.state.discovered[id]) { G.state.discovered[id] = 1; G.bus.emit('discover', id); }
    let left = n;
    if (d.stack > 1) {
      for (const s of this.slots) {
        if (left <= 0) break;
        if (s && s.id === id && s.n < d.stack) { const k = Math.min(left, d.stack - s.n); s.n += k; left -= k; }
      }
    }
    // prefer hotbar for tools/placeables, bag for materials
    const order = [];
    const preferHot = d.cat !== 'material';
    if (preferHot) { for (let i = 0; i < TOTAL; i++) order.push(i); } else { for (let i = HOTBAR; i < TOTAL; i++) order.push(i); for (let i = 0; i < HOTBAR; i++) order.push(i); }
    for (const i of order) {
      if (left <= 0) break;
      if (!this.slots[i]) {
        const k = Math.min(left, d.stack);
        this.slots[i] = slotData && k === 1 ? Object.assign({}, slotData) : newSlot(id, k);
        this.slots[i].n = k; left -= k;
      }
    }
    if (n - left > 0) { this.changed(); if (!quiet) G.bus.emit('pickup', id, n - left); }
    return left;
  },

  remove(id, n = 1) {
    let left = n;
    // take from bag first so hotbar items stay
    for (let pass = 0; pass < 2; pass++) {
      for (let i = TOTAL - 1; i >= 0 && left > 0; i--) {
        const s = this.slots[i];
        if (!s || s.id !== id) continue;
        if (pass === 0 && i === this.sel) continue;
        const k = Math.min(left, s.n); s.n -= k; left -= k;
        if (s.n <= 0) this.slots[i] = null;
      }
    }
    this.changed();
    return n - left;
  },
  consume(cost) { if (!this.has(cost)) return false; for (const k in cost) this.remove(k, cost[k]); return true; },

  // decrement held stack by 1
  useHeld() {
    const s = this.slots[this.sel]; if (!s) return;
    s.n--; if (s.n <= 0) this.slots[this.sel] = null; this.changed();
  },
  replaceHeld(id) {
    const s = this.slots[this.sel];
    if (s && s.n > 1) { s.n--; if (this.add(id, 1, true) > 0) G.bus.emit('dropped', id); }
    else this.slots[this.sel] = newSlot(id, 1);
    this.changed();
  },
  // wear tool durability; returns true if it broke
  wear(amount = 1) {
    const s = this.slots[this.sel]; if (!s || s.dur === undefined) return false;
    s.dur -= amount;
    if (s.dur <= 0) { const id = s.id; this.slots[this.sel] = null; this.changed(); G.bus.emit('broke', id); return true; }
    G.bus.emit('invdur');
    return false;
  },
  // first slot index containing item matching predicate
  find(pred) { for (let i = 0; i < TOTAL; i++) { const s = this.slots[i]; if (s && pred(ITEMS[s.id], s)) return i; } return -1; },
  takeAt(i, n = 1) {
    const s = this.slots[i]; if (!s) return null;
    s.n -= n; const id = s.id; if (s.n <= 0) this.slots[i] = null; this.changed(); return id;
  },

  equipFrom(i) {
    const s = this.slots[i]; if (!s) return;
    const d = ITEMS[s.id]; if (!d || !d.slot) return;
    const prev = this.equip[d.slot];
    this.equip[d.slot] = { id: s.id };
    this.slots[i] = prev ? newSlot(prev.id, 1) : null;
    this.changed(); G.bus.emit('equip', d.slot);
  },
  unequip(slot) {
    const e = this.equip[slot]; if (!e) return;
    if (this.add(e.id, 1, true) === 0) { this.equip[slot] = null; this.changed(); }
  },
  equipped(id) { return Object.values(this.equip).some((e) => e && e.id === id); },

  swap(a, b) { const t = this.slots[a]; this.slots[a] = this.slots[b]; this.slots[b] = t; this.changed(); },

  serialize() { return { s: this.slots.map((s) => (s ? [s.id, s.n, s.dur === undefined ? -1 : Math.round(s.dur)] : 0)), e: this.equip, sel: this.sel }; },
  load(d) {
    this.reset();
    if (!d) return;
    d.s.forEach((v, i) => { if (v && ITEMS[v[0]] && i < TOTAL) { this.slots[i] = { id: v[0], n: v[1] }; if (v[2] >= 0) this.slots[i].dur = v[2]; } });
    if (d.e) for (const k of ['head', 'body', 'feet']) this.equip[k] = d.e[k] && ITEMS[d.e[k].id] ? { id: d.e[k].id } : null;
    this.sel = d.sel || 0;
  }
};

export function recipeUnlocked(r) {
  if (r.unlock === 'start') return true;
  if (r.unlock === 'bp') return !!G.state.blueprints[r.id];
  for (const k in r.cost) if (!G.state.discovered[k]) return false;
  return true;
}
export function availableRecipes() { return RECIPES.filter(recipeUnlocked); }
