// In-game guided tutorial for a player's first voyage: short, action-first.
// Within the first minute the player hauls a triple catch, sees the shark
// breach, fends off its first bite, hooks a golden Lucky Flotsam and places a
// foundation (first base rating fanfare). Every step watches a real action,
// highlights the relevant HUD element and can be skipped.
import * as THREE from 'three';
import { G, C } from '../core/ctx.js';
import { input } from '../core/input.js';
import { profile } from './profile.js';
import { debris } from '../world/debris.js';
import { audio } from '../core/audio.js';
import { shark } from './shark.js';
import { raft } from './raft.js';
import { inv } from './inventory.js';
import { progress } from './progress.js';

const kb = (a) => '<span class="kbd">' + input.keyLabel(a) + '</span>';
const MOUSE = '<svg class="tut-mouse" viewBox="0 0 24 36"><rect x="2" y="2" width="20" height="32" rx="10" fill="none" stroke="currentColor" stroke-width="2"/><line x1="12" y1="2" x2="12" y2="14" stroke="currentColor" stroke-width="2"/><rect class="lmb" x="3" y="3" width="8.5" height="10.5" rx="4" fill="#e1b35c"/></svg>';
const _v = new THREE.Vector3(), _f = new THREE.Vector3();
const slotOf = (id) => inv.slots.findIndex((s) => s && s.id === id);
const keyOf = (id) => { const i = slotOf(id); return i >= 0 && i < 10 ? '<span class="kbd">' + ((i + 1) % 10) + '</span>' : ''; };

function steps() {
  const t = G.isTouch;
  const hold = t ? 'Hold <b>THROW</b>' : 'Hold ' + MOUSE;
  return [
    { id: 'welcome', title: 'Adrift', text: 'Four planks, one hook and a hungry shark. Salvage, build, survive.', auto: 2.5 },
    { id: 'look', title: 'Look around', text: t ? 'Drag on the right side of the screen.' : MOUSE + ' Move the mouse to look around.', check: (s) => s.look > 1.6 },
    { id: 'move', title: 'Walk', text: t ? 'Slide your left thumb to walk.' : kb('forward') + kb('left') + kb('back') + kb('right') + ' Walk around your raft.', check: (s) => s.walk > 0.9 },
    { id: 'throw', title: 'Throw your hook', text: hold + ' to charge, release to throw at the flotsam. Let go in the <b class="gold">gold zone</b> for a perfect throw.', hl: t ? '.touch .tb.use' : '.hotbar .slot:first-child', spawn: true, check: () => G.tools && G.tools.hook.state !== 'idle' },
    { id: 'reel', title: 'Reel it in', text: (t ? 'Hold <b>REEL</b>' : 'Hold ' + MOUSE) + ' to pull it back. Several pieces at once = <b class="gold">HAUL</b> bonus!', check: (s) => (G.state.stats.debris || 0) > s.debris0 },
    { id: 'shark', title: 'SHARK!', text: () => 'It smelled you. Take this spear ' + keyOf('spear_wood') + ' — when it bites your raft, strike it!', enter: 'sharkIntro', hl: '.hunt', check: (s) => s.t > 3.5 && (shark.state === 'biteRaft' || s.t > 9) },
    { id: 'defend', title: 'Defend your raft', text: () => 'Select the spear ' + keyOf('spear_wood') + ' and hit the shark with ' + (t ? '<b>STRIKE</b>' : kb('use')) + ' until it flees!', check: (s) => (G.state.stats.repel || 0) > s.repel0 || !shark.alive || shark.state === 'retreat' || shark.state === 'dead' || s.t > 24 },
    { id: 'lucky', title: 'Something golden…', text: () => 'A <b class="gold">Lucky Flotsam</b> drifts by. Switch to the hook ' + keyOf('hook_plastic') + ' and grab it before it sinks!', enter: 'luckySpawn', check: (s) => s.luckyGot || s.t > 26 },
    { id: 'build', title: 'Build!', text: () => 'Here is a hammer ' + keyOf('hammer') + '. ' + (t ? 'Hold <b>BUILD</b>' : 'Hold ' + MOUSE) + ' to place a Foundation next to your raft. Building raises your <b class="gold">Base rating</b>.', enter: 'giveHammer', check: () => (G.state.stats.built_foundation || 0) >= 1 },
    { id: 'craft', title: 'Your bag', text: (t ? 'Tap the bag button' : 'Press ' + kb('inventory')) + ' to open your bag — craft rope, tools, a purifier and more.', hl: t ? '.touch .m-bag' : '.hotbar', check: () => G.ui && (G.ui.screen === 'inv' || G.ui.screen === 'chest') },
    { id: 'goals', title: 'Your voyage', text: 'Keep health, food and water up. Objectives lead to Vesper Station; Pearls buy gear in the Shop.', hl: '.tracker', auto: 3 }
  ];
}

export const tutorial = {
  active: false, i: 0, t: 0, s: null,
  start() {
    if (profile.d.tutorialDone) return;
    this.active = true; this.i = 0; this.t = 0; this.list = steps();
    this.s = { look: 0, walk: 0, debris0: G.state.stats.debris || 0, repel0: 0, t: 0 };
    this.el = document.createElement('div'); this.el.className = 'tut';
    document.getElementById('hud').appendChild(this.el);
    document.body.classList.add('tut-on');
    this.onLoot = (table) => { if (table === 'lucky' && this.s) this.s.luckyGot = true; };
    G.bus.on('openloot', this.onLoot);
    this.render();
  },
  render() {
    const st = this.list[this.i]; if (!st || !this.el) return;
    const dots = this.list.map((_, k) => `<i class="${k < this.i ? 'done' : k === this.i ? 'on' : ''}"></i>`).join('');
    if (st.enter && !st.entered && this[st.enter]) { st.entered = true; this[st.enter](); } // may hand out items the text refers to
    const text = typeof st.text === 'function' ? st.text() : st.text;
    this.el.innerHTML = `<div class="tut-card${st.id === 'shark' || st.id === 'defend' ? ' danger' : ''}"><div class="tut-step">TUTORIAL · ${this.i + 1}/${this.list.length}</div><div class="tut-title">${st.title}</div><div class="tut-text">${text}</div><div class="tut-foot"><div class="tut-dots">${dots}</div><div class="tut-skip">${G.isTouch ? '<span class="kbd interactive" data-skip>SKIP</span>' : '<span class="kbd">H</span>'} skip tutorial</div></div>${st.auto ? '<div class="tut-bar"><i style="animation-duration:' + st.auto + 's"></i></div>' : ''}</div>`;
    const sk = this.el.querySelector('[data-skip]'); if (sk) sk.onpointerdown = (e) => { e.stopPropagation(); this.finish(true); };
    document.querySelectorAll('.tut-hl').forEach((e) => e.classList.remove('tut-hl'));
    if (st.hl) { const h = document.querySelector(st.hl); if (h) h.classList.add('tut-hl'); }
    if (st.spawn) this.spawnDebris();
    this.el.classList.remove('pop'); void this.el.offsetWidth; this.el.classList.add('pop');
  },
  camAhead(dist, side = 0) {
    const cam = G.camera; cam.getWorldDirection(_f); _f.y = 0; _f.normalize();
    return new THREE.Vector3(cam.position.x + _f.x * dist - _f.z * side, 0, cam.position.z + _f.z * dist + _f.x * side);
  },
  spawnDebris() {
    // a tight cluster right in front of the player so the first throw always pays off
    this.cluster = [];
    for (let k = 0; k < 4; k++) { const p = this.camAhead(9.5 + k * 0.5, (k - 1.5) * 0.6); this.cluster.push(debris.spawn(['plank', 'plastic', 'plank', 'leaf'][k], p.x, p.z)); }
  },
  // beginner's luck: the cluster gathers around wherever the first hook lands
  luckyFirstCast() {
    const H = G.tools && G.tools.hook;
    if (this.seeded || !H || H.state !== 'float' || !this.cluster) return;
    this.seeded = true;
    let k = 0;
    for (const it of this.cluster) {
      if (!it || it.hooked || debris.list.indexOf(it) < 0) continue;
      it.pos.x = H.pos.x + Math.cos(k * 2.1) * 0.35; it.pos.z = H.pos.z + Math.sin(k * 2.1) * 0.35; k++;
    }
  },
  sharkIntro() {
    if (!inv.count('spear_wood')) inv.add('spear_wood', 1, true);
    this.s.repel0 = G.state.stats.repel || 0;
    // the first shark breaches right in front of the player, then goes for the raft
    shark.spawn(0);
    const p = this.camAhead(10, -3);
    shark.pos.set(p.x, -3.2, p.z);
    const to = G.camera.position.clone().sub(shark.pos).setY(0).normalize();
    shark.state = 'breach'; shark.bv = to.multiplyScalar(2.2); shark.bv.y = 12.5; shark.breachExit = false; shark.roll = 0;
    shark.respawnT = 120; this.s.introAt = G.t;
    G.camShake = Math.max(G.camShake || 0, 0.4);
    audio.play('growl2', { vol: 1, rate: 0.95 });
  },
  luckySpawn() {
    const p = this.camAhead(8, 2.5);
    this.lucky = debris.spawn('lucky', p.x, p.z);
    audio.ui('discover', 0.6);
  },
  giveHammer() {
    if (!inv.count('hammer')) inv.add('hammer', 1, true);
    // a starter kit so the first foundation is always affordable
    if (inv.count('plank') < 2) inv.add('plank', 2 - inv.count('plank'), true);
    if (inv.count('plastic') < 2) inv.add('plastic', 2 - inv.count('plastic'), true);
    G.state.buildPiece = 'foundation';
    inv.changed();
  },
  next() {
    this.i++; this.t = 0; this.s.t = 0;
    audio.ui('chime', 0.4, 1.3);
    if (this.i >= this.list.length) { this.finish(false); return; }
    if (this.list[this.i].id === 'reel') this.s.debris0 = G.state.stats.debris || 0;
    progress.addXP(14); // a rank-up lands around the one-minute mark
    this.render();
  },
  finish(skipped) {
    this.active = false;
    document.querySelectorAll('.tut-hl').forEach((e) => e.classList.remove('tut-hl'));
    if (this.el) { this.el.remove(); this.el = null; }
    document.body.classList.remove('tut-on');
    if (this.onLoot) { G.bus.off('openloot', this.onLoot); this.onLoot = null; }
    profile.d.tutorialDone = true; profile.save();
    if (!skipped) { profile.addPearls(50, 'Tutorial complete'); G.bus.emit('event', 'Tutorial complete! Here are 50 Pearls for the Shop.'); }
    G.bus.emit('tutorial:done');
  },
  update(dt) {
    if (!this.active) return;
    if (input.hit('skipTut') || input.pressed.has('KeyH')) { this.finish(true); return; }
    const st = this.list[this.i];
    if (G.menuOpen && st.id !== 'craft') return;
    const rdt = Math.min(0.1, G.dt || dt); // real time, independent of game speed
    this.t += rdt; this.s.t += rdt;
    const ld = input.lookDelta(); this.s.look += Math.abs(ld.x) + Math.abs(ld.y);
    const p = G.player; if (p && Math.hypot(p.vel.x, p.vel.z) > 0.5) this.s.walk += dt;
    if (st.id === 'reel' || st.id === 'throw') this.luckyFirstCast();
    // after the breach the shark heads straight for the raft (not in Calm mode)
    if (st.id === 'shark' && shark.alive && shark.state === 'retreat' && this.s.t > 2.2 && G.settings.difficulty !== 'peaceful' && raft.cells.size) {
      const pp = G.player.pos; let best = null, bd = Infinity;
      for (const c of raft.outerCells()) { const d = Math.hypot(c.x * C.TILE - pp.x, c.z * C.TILE - pp.z); if (d < bd) { bd = d; best = c; } }
      if (best) { shark.state = 'approach'; shark.target = best; shark.timer = 25; }
    }
    if (st.id === 'defend' && (G.settings.difficulty === 'peaceful')) { this.next(); return; }
    if (st.auto ? this.t >= st.auto : st.check(this.s)) {
      if (st.id === 'defend' && (G.state.stats.repel || 0) > this.s.repel0) { profile.addPearls(25, 'Shark repelled'); G.bus.emit('floattext', 'Shark repelled!', 'gold'); }
      this.next();
    }
  }
};
