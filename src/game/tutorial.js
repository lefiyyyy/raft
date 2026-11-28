// In-game guided tutorial for a player's first voyage. Each step watches a
// real action, highlights the relevant HUD element and can be skipped.
import * as THREE from 'three';
import { G, C } from '../core/ctx.js';
import { input } from '../core/input.js';
import { profile } from './profile.js';
import { debris } from '../world/debris.js';
import { audio } from '../core/audio.js';

const kb = (a) => '<span class="kbd">' + input.keyLabel(a) + '</span>';
const MOUSE = '<svg class="tut-mouse" viewBox="0 0 24 36"><rect x="2" y="2" width="20" height="32" rx="10" fill="none" stroke="currentColor" stroke-width="2"/><line x1="12" y1="2" x2="12" y2="14" stroke="currentColor" stroke-width="2"/><rect class="lmb" x="3" y="3" width="8.5" height="10.5" rx="4" fill="#e1b35c"/></svg>';

function steps() {
  const t = G.isTouch;
  return [
    { id: 'welcome', title: 'Welcome aboard', text: 'You are adrift on four planks of driftwood. Salvage what floats by, build your raft and survive the open sea.', auto: 4.5 },
    { id: 'look', title: 'Look around', text: t ? 'Drag your thumb across the right side of the screen to look.' : MOUSE + ' Move the mouse to look around.', check: (s) => s.look > 2.2 },
    { id: 'move', title: 'Walk your raft', text: t ? 'Put your left thumb down anywhere on the left side and slide it to walk. Push it all the way up to sprint.' : kb('forward') + kb('left') + kb('back') + kb('right') + ' Walk around. Careful at the edge!', check: (s) => s.walk > 1.6 },
    { id: 'throw', title: 'Throw your hook', text: (t ? 'Hold the <b>THROW</b> button' : 'Hold ' + MOUSE) + ' to charge, release to throw. Let go inside the <b class="gold">gold zone</b> for a perfect throw.', hl: t ? '.touch .tb.use' : '.hotbar .slot:first-child', spawn: true, check: () => G.tools && G.tools.hook.state !== 'idle' },
    { id: 'reel', title: 'Reel it in', text: (t ? 'Hold <b>REEL</b>' : 'Hold ' + MOUSE) + ' to pull the hook back. Everything it touches is yours. Grab two at once for a <b class="gold">HAUL</b> bonus!', check: (s) => (G.state.stats.debris || 0) > s.debris0 },
    { id: 'vitals', title: 'Stay alive', text: 'Watch your <b style="color:#ff7b6b">health</b>, <b style="color:#ffb547">food</b> and <b style="color:#5cc4ff">water</b>. Boil seawater before you drink it and cook your fish.', hl: '.vitals', auto: 6 },
    { id: 'craft', title: 'Craft from salvage', text: (t ? 'Tap the bag button (top left)' : 'Press ' + kb('inventory')) + ' to open your bag. Craft rope, tools, a purifier and more from what you salvage.', hl: t ? '.touch .m-bag' : '.hotbar', check: () => G.ui && (G.ui.screen === 'inv' || G.ui.screen === 'chest') },
    { id: 'shark', title: 'Something is circling', text: 'This eye shows the shark\'s mood. When it bites your raft, stab it with a spear until it flees.', hl: '.hunt', auto: 6 },
    { id: 'goals', title: 'Your voyage', text: 'Objectives lead you to Vesper Station. Bounties, achievements and ranks earn <b class="gold">Pearls</b> to spend in the Shop.', hl: '.tracker', auto: 6 }
  ];
}

export const tutorial = {
  active: false, i: 0, t: 0, s: null,
  start() {
    if (profile.d.tutorialDone) return;
    this.active = true; this.i = 0; this.t = 0; this.list = steps();
    this.s = { look: 0, walk: 0, debris0: G.state.stats.debris || 0 };
    this.el = document.createElement('div'); this.el.className = 'tut';
    document.getElementById('hud').appendChild(this.el);
    document.body.classList.add('tut-on');
    this.render();
  },
  render() {
    const st = this.list[this.i]; if (!st || !this.el) return;
    const dots = this.list.map((_, k) => `<i class="${k < this.i ? 'done' : k === this.i ? 'on' : ''}"></i>`).join('');
    this.el.innerHTML = `<div class="tut-card"><div class="tut-step">TUTORIAL · ${this.i + 1}/${this.list.length}</div><div class="tut-title">${st.title}</div><div class="tut-text">${st.text}</div><div class="tut-foot"><div class="tut-dots">${dots}</div><div class="tut-skip">${G.isTouch ? '<span class="kbd interactive" data-skip>SKIP</span>' : '<span class="kbd">H</span>'} skip tutorial</div></div>${st.auto ? '<div class="tut-bar"><i style="animation-duration:' + st.auto + 's"></i></div>' : ''}</div>`;
    const sk = this.el.querySelector('[data-skip]'); if (sk) sk.onpointerdown = (e) => { e.stopPropagation(); this.finish(true); };
    document.querySelectorAll('.tut-hl').forEach((e) => e.classList.remove('tut-hl'));
    if (st.hl) { const h = document.querySelector(st.hl); if (h) h.classList.add('tut-hl'); }
    if (st.spawn) this.spawnDebris();
    this.el.classList.remove('pop'); void this.el.offsetWidth; this.el.classList.add('pop');
  },
  spawnDebris() {
    // a guaranteed cluster right in front of the player so the first throw always pays off
    const cam = G.camera; const f = new THREE.Vector3(); cam.getWorldDirection(f); f.y = 0; f.normalize();
    for (let k = 0; k < 4; k++) debris.spawn(['plank', 'plastic', 'leaf', 'plank'][k], cam.position.x + f.x * (9 + k * 0.6) + (k - 1.5) * 0.7, cam.position.z + f.z * (9 + k * 0.6));
  },
  next() {
    this.i++; this.t = 0;
    audio.ui('chime', 0.4, 1.3);
    if (this.i >= this.list.length) { this.finish(false); return; }
    if (this.list[this.i].id === 'reel') this.s.debris0 = G.state.stats.debris || 0;
    this.render();
  },
  finish(skipped) {
    this.active = false;
    document.querySelectorAll('.tut-hl').forEach((e) => e.classList.remove('tut-hl'));
    if (this.el) { this.el.remove(); this.el = null; }
    document.body.classList.remove('tut-on');
    profile.d.tutorialDone = true; profile.save();
    if (!skipped) { profile.addPearls(50, 'Tutorial complete'); G.bus.emit('event', 'Tutorial complete! Here are 50 Pearls for the Shop.'); }
    G.bus.emit('tutorial:done');
  },
  update(dt) {
    if (!this.active) return;
    if (input.hit('skipTut') || input.pressed.has('KeyH')) { this.finish(true); return; }
    if (G.menuOpen && this.list[this.i].id !== 'craft') return;
    const st = this.list[this.i];
    this.t += Math.min(0.1, G.dt || dt); // real time, independent of game speed
    const ld = input.lookDelta(); this.s.look += Math.abs(ld.x) + Math.abs(ld.y);
    const p = G.player; if (p && Math.hypot(p.vel.x, p.vel.z) > 0.5) this.s.walk += dt;
    if (st.auto ? this.t >= st.auto : st.check(this.s)) this.next();
  }
};
