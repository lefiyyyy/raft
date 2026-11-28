// Look-at interaction: stations, floating debris, island resources, the shark
// carcass. Tap or hold the interact key.
import * as THREE from 'three';
import { G } from '../core/ctx.js';
import { input } from '../core/input.js';
import { raft } from './raft.js';
import { STATIONS } from './stations.js';
import { ITEMS } from './items.js';
import { inv } from './inventory.js';
import { shark } from './shark.js';
import { debris } from '../world/debris.js';
import { islands, KIND_YIELD } from '../world/islands.js';
import { particles } from '../world/particles.js';
import { audio } from '../core/audio.js';
import { randInt } from '../core/util.js';
import { pets } from './pets.js';

const _c = new THREE.Vector3(), _o = new THREE.Vector3(), _d = new THREE.Vector3();
const NAMES = { plank: 'Plank', plastic: 'Plastic', leaf: 'Palm Leaf', scrap: 'Scrap', barrel: 'Barrel', crate: 'Crate', bottle: 'Bottle', tide: 'Tide Chest', supply: 'Supply Crate', lucky: 'Lucky Flotsam' };

function raySphere(o, d, c, r, max) {
  _c.copy(c).sub(o); const t = _c.dot(d);
  if (t < 0 || t > max) return -1;
  const d2 = _c.lengthSq() - t * t;
  return d2 < r * r ? t : -1;
}

export const interact = {
  holdT: 0, target: null,
  update(dt, cam) {
    if (G.menuOpen || G.player.dead || G.sleeping) { this.target = null; G.interactTarget = null; this.holdT = 0; return; }
    cam.getWorldDirection(_d); _o.copy(cam.position);
    const reach = 3.3;
    let best = null, bt = Infinity;
    const consider = (t, obj) => { if (t >= 0 && t < bt) { bt = t; best = obj; } };
    for (const s of raft.stations) {
      raft.stationWorldPos(s, _c); _c.y += s.id === 'sail' ? 1.2 : s.id === 'antenna' ? 1 : 0.45;
      consider(raySphere(_o, _d, _c, s.id === 'sail' ? 0.9 : 0.65, reach), { kind: 'station', ref: s });
    }
    for (const it of debris.list) { if (it.hooked) continue; consider(raySphere(_o, _d, it.pos, it.radius + 0.25, reach + 0.5), { kind: 'debris', ref: it }); }
    for (const is of islands.list) {
      if (Math.hypot(is.pos.x - _o.x, is.pos.z - _o.z) > is.S + 5) continue;
      for (const nd of is.nodes) { if (nd.uses <= 0) continue; _c.copy(nd.pos).add(is.pos); _c.y += 0.3; consider(raySphere(_o, _d, _c, nd.r, reach + 0.3), { kind: 'node', ref: nd }); }
    }
    { const tp = pets.rayHit(_o, _d, reach); if (tp >= 0) consider(tp, { kind: 'pet' }); }
    if (shark.alive && shark.state === 'dead' && !shark.harvested) { const t = shark.rayHit(_o, _d, reach + 1.5); if (t >= 0) consider(t, { kind: 'shark' }); }
    this.target = best; G.interactTarget = best;
    G.prompt = null; G.altPrompt = null; G.holdProgress = 0;
    if (!best) { this.holdT = 0; return; }

    if (best.kind === 'station') {
      const h = STATIONS[best.ref.id];
      const p = h ? h.prompt(best.ref) : { text: ITEMS[best.ref.id].name, act: false };
      G.prompt = { key: p.act === false ? null : 'interact', text: p.text, title: ITEMS[best.ref.id].name };
      if (p.alt) G.altPrompt = { key: 'rotate', text: p.alt };
      if (p.act !== false && input.hit('interact') && h && h.use) { h.use(best.ref); }
      if (p.alt && input.hit('rotate') && h && h.alt) h.alt(best.ref);
    } else if (best.kind === 'debris') {
      G.prompt = { key: 'interact', text: 'Pick up ' + NAMES[best.ref.kind] };
      if (input.hit('interact')) { debris.collect(best.ref); audio.play('pickup', { vol: 0.6 }); }
    } else if (best.kind === 'node') {
      const nd = best.ref; const y = KIND_YIELD[nd.kind];
      if (nd.kind === 'beacon' && !G.state.elderDead) { G.prompt = { key: null, text: 'The beacon is dead. Something guards these waters…' }; return; }
      if (nd.kind === 'beacon' && G.state.beaconLit) { G.prompt = { key: null, text: 'The beacon burns bright.' }; return; }
      const held = inv.heldDef();
      const speed = held && (held.tool === 'hook' || held.tool === 'axe') ? 1.8 : 1;
      G.prompt = { key: 'interact', text: (y.hold > 0.5 ? 'Hold ' : '') + '' + y.label, hold: true };
      if (input.down('interact')) {
        this.holdT += dt * speed;
        G.holdProgress = Math.min(1, this.holdT / y.hold);
        if (Math.random() < dt * 6) { _c.copy(nd.pos).add(nd.isle.pos); if (['rock', 'ore'].includes(nd.kind)) particles.splinters(_c, 2, [0.5, 0.5, 0.5]); else if (G.player.underwater) particles.bubbles(_c, 2); }
        if (this.holdT >= y.hold) { this.holdT = 0; this.harvestNode(nd); }
      } else this.holdT = 0;
    } else if (best.kind === 'pet') {
      G.prompt = { key: 'interact', text: 'Pet ' + pets.pet.name };
      if (input.hit('interact')) pets.petIt();
    } else if (best.kind === 'shark') {
      G.prompt = { key: 'interact', text: 'Hold to harvest the shark', hold: true };
      if (input.down('interact')) {
        this.holdT += dt; G.holdProgress = Math.min(1, this.holdT / 1.8);
        if (this.holdT >= 1.8) { this.holdT = 0; const l = shark.harvest(); if (l) { G.bus.emit('give', l, shark.def.name); audio.play('cloth', { vol: 0.8 }); } }
      } else this.holdT = 0;
    }
  },
  harvestNode(nd) {
    const y = KIND_YIELD[nd.kind];
    _c.copy(nd.pos).add(nd.isle.pos);
    if (nd.kind === 'chest') {
      nd.uses = 0; if (nd.obj) nd.isle.group.remove(nd.obj);
      G.bus.emit('openloot', 'island', 'Island Cache');
      audio.play('wood_break', { pos: _c, vol: 0.8 });
      return;
    }
    if (nd.kind === 'beacon') { nd.uses = 0; G.bus.emit('beacon:lit', nd.isle); return; }
    nd.uses--;
    const k = randInt(y.n[0], y.n[1]);
    const left = inv.add(y.item, k);
    if (nd.kind === 'ore' && Math.random() < 0.5) inv.add('stone', 1);
    if (left) G.bus.emit('toast', 'Inventory full');
    G.bus.emit('stat', 'gathered');
    audio.play(nd.kind === 'rock' || nd.kind === 'ore' ? 'stone' : nd.kind === 'scrap' ? 'woodhit2' : 'cloth', { pos: _c, vol: 0.8 });
    if (nd.uses <= 0 && nd.obj) {
      if (nd.kind === 'bush') { nd.obj.children.slice(1).forEach((c) => nd.obj.remove(c)); }
      else nd.isle.group.remove(nd.obj);
    } else if (nd.obj) nd.obj.scale.multiplyScalar(0.85);
  }
};
