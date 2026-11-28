// All DOM UI: HUD, inventory/crafting, chests, build wheel, journal, menus,
// notifications, death & ending screens.
import { G, C } from '../core/ctx.js';
import { input } from '../core/input.js';
import { sdk } from '../core/sdk.js';
import { audio } from '../core/audio.js';
import { inv, HOTBAR, TOTAL, newSlot, recipeUnlocked } from '../game/inventory.js';
import { ITEMS, RECIPES, TABS, PIECES, PIECE_ORDER } from '../game/items.js';
import { ICON } from './icons.js';
import { QUESTS, ACHIEVEMENTS, progress, BASE_TIERS, baseScore, baseTier } from '../game/progress.js';
import { env } from '../world/env.js';
import { shark } from '../game/shark.js';
import { islands } from '../world/islands.js';
import { raft } from '../game/raft.js';
import { clamp, fmtDist, fmtTime } from '../core/util.js';
import { menu } from './menu.js';
import { juice, PEARL_SVG } from './juice.js';
import { profile } from '../game/profile.js';
import { CATALOG } from '../game/shopdata.js';

const $ = (s, r = document) => r.querySelector(s);
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const icon = (id) => ICON[id] || '';
const kb = (a) => '<span class="kbd">' + esc(input.keyLabel(a)) + '</span>';

const SVG = {
  heart: '<svg viewBox="0 0 24 24"><path fill="#ff7b6b" d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 3 4.5 6.8 4.5c2.1 0 3.6 1.1 4.2 2.4.6-1.3 2.1-2.4 4.2-2.4 3.8 0 5.9 3.9 4.4 7.3C19.5 16.4 12 21 12 21z"/></svg>',
  food: '<svg viewBox="0 0 24 24"><path fill="#ffb547" d="M3 12c3-5 9-6 13-3l3-2-1 4 1 4-3-2c-4 3-10 2-13-3zm4-.5a1 1 0 100-2 1 1 0 000 2z"/></svg>',
  water: '<svg viewBox="0 0 24 24"><path fill="#5cc4ff" d="M12 2.5S5 10.2 5 14.5a7 7 0 0014 0C19 10.2 12 2.5 12 2.5z"/></svg>',
  o2: '<svg viewBox="0 0 24 24"><g fill="none" stroke="#bff" stroke-width="2"><circle cx="8" cy="15" r="4"/><circle cx="15" cy="8" r="3"/><circle cx="17" cy="16" r="2"/></g></svg>',
  palm: '<svg viewBox="0 0 24 24"><path fill="#7fe0c8" d="M12 22c0-5 .5-9 1.5-12-2-1-5-1-8 1 1.5-3 5-4.5 8-3-1-2-4-3-6-3 3-1 6 0 7.5 2 1-2.5 4-3.5 6.5-3-2 .5-4 2-5 4 3-.5 6 1 7 4-3-2-5-2-7-1 .5 3 .5 7-.5 11z"/></svg>',
  beacon: '<svg viewBox="0 0 24 24"><path fill="#ffcf6b" d="M10 22l1-11h2l1 11zM8 9h8l-1-3H9zm4-7l2 3h-4z"/><path fill="none" stroke="#ffcf6b" stroke-width="1.5" d="M3 6c1.5-2 3-3 5-3M21 6c-1.5-2-3-3-5-3"/></svg>',
  raft: '<svg viewBox="0 0 24 24"><path fill="#e1b35c" d="M3 14h18l-2 4H5zM6 12V5l8 7z"/></svg>',
  smoke: '<svg viewBox="0 0 24 24"><path fill="#ff6b57" d="M7 20h10l-1-5H8zM9 13c-2-2 1-3 0-5s2-3 3-1c1-2 4-1 3 1 2 0 2 3 0 5z"/></svg>',
  shark: '<svg viewBox="0 0 24 24"><path fill="#ff4a3d" d="M2 17c4-1 7-5 9-12 2 4 3 8 3 11 3 0 6 .5 8 1-7 .5-14 .5-20 0z"/></svg>'
};

const DEATH = { shark: 'Taken by the shark.', drown: 'You ran out of air.', starve: 'Hunger took you.', thirst: 'Dehydration took you.', jelly: 'Stung by the bloom.', food: 'Something you ate didn\'t agree with you.' };

export const ui = {
  screen: null, feedItems: [], bannerQ: [], cursor: null, tab: 'Essentials', selRecipe: null, chest: null,
  _t: 0,

  init() {
    this.root = $('#ui');
    G.keyLabel = (a) => input.keyLabel(a);
    G.ui = this;
    this.buildHUD();
    juice.init(this.hud); juice.updatePearls(false);
    this.overlay = el('div', 'overlay hidden'); this.root.appendChild(this.overlay);
    this.cursorEl = el('div', 'hidden'); this.cursorEl.id = 'cursorItem'; document.body.appendChild(this.cursorEl);
    this.tip = el('div', 'hidden'); this.tip.id = 'tooltip'; document.body.appendChild(this.tip);
    window.addEventListener('mousemove', (e) => { this.mx = e.clientX; this.my = e.clientY; if (!this.cursorEl.classList.contains('hidden')) { this.cursorEl.style.left = e.clientX + 'px'; this.cursorEl.style.top = e.clientY + 'px'; } if (!this.tip.classList.contains('hidden')) this.placeTip(); });
    const b = G.bus;
    b.on('inv', () => { this.renderHotbar(); if (this.screen === 'inv' || this.screen === 'chest') this.renderInvScreen(); });
    b.on('invdur', () => this.renderHotbar());
    b.on('pickup', (id, n) => this.feed(id, n));
    b.on('loot', (title, items, extra) => juice.lootReveal(title, items, extra));
    b.on('menu:resume', () => this.close());
    b.on('menu:screen', (n) => this.open(n, 'title'));
    b.on('toast', (t) => this.toast(t));
    b.on('event', (t) => this.banner('Sea Event', t));
    b.on('broke', (id) => this.toast(ITEMS[id].name + ' broke!'));
    b.on('unlocked', (id) => { this.feedText('New recipe: <b>' + esc(ITEMS[id].name) + '</b>', id); audio.ui('unlock', 0.5); });
    b.on('blueprint', (id) => { this.banner('Blueprint found', ITEMS[id].name, 'gold'); audio.ui('discover', 0.7); });
    b.on('discover', (id) => { if (ITEMS[id] && ITEMS[id].rare) this.feedText('Discovered: <b>' + esc(ITEMS[id].name) + '</b>', id); });
    b.on('achievement', (a) => this.achievement(a));
    b.on('quest:done', (q) => { this.banner('Objective complete', q.title, 'gold'); });
    b.on('bounty:done', (bt) => this.toast('Bounty complete: ' + bt.text));
    b.on('storm:warning', () => this.banner('Storm approaching', 'The sky darkens. Secure your raft.', 'warn'));
    b.on('weather', (w) => { if (w === 'storm') this.banner('Storm', 'Waves are rising!', 'warn'); });
    b.on('shark:incoming', () => this.banner('Something circles back', shark.tier >= 1 ? 'It is bigger this time…' : 'A fin cuts the water…', 'warn'));
    b.on('shark:attackRaft', () => { if (!this._sharkHint) { this._sharkHint = true; this.banner('Shark attack!', 'It\'s biting your raft — hit it with a spear!', 'warn'); } });
    b.on('shark:killed', (tier, boss) => this.banner(boss ? 'The Elder falls' : 'Shark defeated', boss ? 'Vesper\'s waters are calm at last.' : 'Harvest it before it sinks. It will return…', 'gold'));
    b.on('cell:destroyed', () => this.toast('A foundation was destroyed!'));
    b.on('gull:raid', () => this.toast('A seagull is going for your crops!'));
    b.on('landed', () => this.banner('Landfall', 'Explore, gather, and find the island cache.'));
    b.on('island:spawned', () => this.banner('Land ho!', 'An island rises on the horizon.'));
    b.on('signal', () => this.banner('Signal locked', 'Vesper Station — follow the beacon on your compass.', 'gold'));
    b.on('note', (t, i, x) => this.showNote(t, i, x));
    b.on('ui:chest', (s) => this.open('chest', s));
    b.on('ui:buildmenu', () => this.open('build'));
    b.on('death', (cause) => setTimeout(() => this.open('death', cause), 1200));
    b.on('ending', () => setTimeout(() => this.open('ending'), 3500));
    b.on('labels', () => this.renderHotbar());
    b.on('lock:lost', () => { if (G.started && !this.screen && !this.expectUnlock && !G.isTouch) this.open('pause'); this.expectUnlock = false; });
    b.on('lock:gained', () => { if (this.screen === 'resume') this.close(); });
    b.on('lock:error', () => { if (G.started && !G.isTouch) this.banner('Mouse capture unavailable', 'Move the mouse to look. Arrow keys turn too.'); });
    this.renderHotbar();
  },

  // ======================= HUD =======================
  buildHUD() {
    const h = el('div'); h.id = 'hud';
    const ring = (cls, col, svg) => `<div class="gauge ${cls}"><svg viewBox="0 0 60 60"><circle class="bg" cx="30" cy="30" r="26"/><circle class="fg" cx="30" cy="30" r="26" stroke="${col}" stroke-dasharray="163.4" stroke-dashoffset="0"/></svg><div class="ic">${svg}<span>100</span></div></div>`;
    h.innerHTML = `
      <div class="crosshair"></div>
      <svg id="ring" class="hidden"><circle cx="27" cy="27" r="22" stroke="rgba(255,255,255,0.15)"/><circle class="pr" cx="27" cy="27" r="22" stroke="#7fe0c8" stroke-dasharray="138.2" stroke-dashoffset="138.2"/></svg>
      <svg id="charge" class="hidden" viewBox="0 0 76 76"><circle cx="38" cy="38" r="34" fill="none" stroke="rgba(255,255,255,0.12)" stroke-width="4" stroke-dasharray="160 400"/><circle cx="38" cy="38" r="34" fill="none" stroke="rgba(255,214,110,0.55)" stroke-width="7" stroke-dasharray="22.4 400" stroke-dashoffset="-128"/><circle class="cg" cx="38" cy="38" r="34" fill="none" stroke="#7fe0c8" stroke-width="4" stroke-linecap="round" stroke-dasharray="0 400"/></svg>
      <div id="prompt"></div>
      <div class="vitals">${ring('hp', '#ff6b57', SVG.heart)}${ring('food', '#ffb547', SVG.food)}${ring('water', '#5cc4ff', SVG.water)}${ring('o2', '#bff', SVG.o2)}</div>
      <div class="level"><span class="lv">RANK 1</span><div class="bar"><i></i></div></div>
      <div class="heldname"></div>
      <div id="buildPrompt" class="hidden"></div>
      <div class="basechip hidden"><div class="bt"><span class="bn"></span><span class="bs"></span></div><div class="bb"><i></i></div><div class="bx"></div></div>
      <div class="hotbar"></div>
      <div class="compass"><div class="strip"></div><div class="center"></div></div>
      <div class="hunt"><svg viewBox="0 0 52 30"><path class="lid" d="M2 15 Q26 -2 50 15 Q26 32 2 15Z" fill="rgba(4,16,20,0.75)" stroke="rgba(255,255,255,0.35)" stroke-width="1.5"/><ellipse class="iris" cx="26" cy="15" rx="7" ry="7" fill="#9fbab5"/><ellipse class="pupil" cx="26" cy="15" rx="2" ry="6" fill="#071114"/></svg><span class="lbl">CALM</span></div>
      <div class="pearlbox hudp">${PEARL_SVG}<b>0</b></div><div class="boostchips"></div>
      <div class="clock"><svg class="dial" viewBox="0 0 40 40"><circle cx="20" cy="20" r="18" fill="rgba(4,16,20,0.7)" stroke="rgba(255,255,255,0.2)"/><path d="M4 22 A16 16 0 0 1 36 22" fill="none" stroke="rgba(225,179,92,0.4)" stroke-width="1.5"/><circle class="sun" cx="20" cy="6" r="4" fill="#ffd27a"/></svg><div><div class="d">DAY 1</div><div class="w">Clear</div></div></div>
      <div class="tracker"></div>
      <div class="feed"></div>
      <div class="banner"></div>
      <div class="toastwrap"></div>
      <div class="achwrap"></div>
      <div class="fishwrap hidden"><div class="fishmeter"><i></i></div><div class="fishlbl"></div></div>
      <div class="lootwrap"></div>
      <div class="fps hidden"></div>
      <div class="sleepfade"><span>SLEEPING…</span></div>`;
    this.root.appendChild(h);
    this.hud = h;
    this.g = { hp: $('.gauge.hp', h), food: $('.gauge.food', h), water: $('.gauge.water', h), o2: $('.gauge.o2', h) };
    // compass elements
    const strip = $('.compass .strip', h);
    this.compassEls = [];
    const labels = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
    for (let a = 0; a < 360; a += 15) {
      const e = labels[a] !== undefined ? el('div', 'c' + (a === 0 ? ' n' : ''), labels[a]) : el('div', 't');
      strip.appendChild(e); this.compassEls.push({ a, e });
    }
    this.markers = {};
    for (const k of ['isle', 'signal', 'raft', 'supply', 'shark']) {
      const m = el('div', 'mk hidden', SVG[k === 'isle' ? 'palm' : k === 'signal' ? 'beacon' : k] + '<span></span>');
      strip.appendChild(m); this.markers[k] = m;
    }
    this.strip = strip;
    if (G.isTouch) {
      const tr = $('.tracker', h); tr.classList.add('interactive');
      tr.addEventListener('pointerdown', (e) => { e.stopPropagation(); this.trackerOpen = !this.trackerOpen; clearTimeout(this._trT); this._trh = null; this.renderTracker(); audio.ui('click', 0.3); });
      G.bus.on('quest:done', () => this.peekTracker());
    }
  },
  peekTracker() {
    this.trackerOpen = true; this._trh = null;
    clearTimeout(this._trT); this._trT = setTimeout(() => { this.trackerOpen = false; this._trh = null; }, 7000);
  },

  renderHotbar() {
    const hb = $('.hotbar', this.hud);
    if (!hb) return;
    let html = '';
    for (let i = 0; i < HOTBAR; i++) html += this.slotHTML(inv.slots[i], i === inv.sel, (i + 1) % 10);
    hb.innerHTML = html;
    const d = inv.heldDef();
    const hn = $('.heldname', this.hud); hn.textContent = d ? d.name : ''; hn.style.opacity = 1;
    clearTimeout(this._hnT); this._hnT = setTimeout(() => { hn.style.opacity = 0; }, 2200);
    if (G.isTouch) hb.querySelectorAll('.slot').forEach((s, i) => { s.classList.add('interactive'); s.onpointerdown = (e) => { e.stopPropagation(); inv.sel = i; G.bus.emit('inv'); }; });
  },
  slotHTML(s, sel, key, extra = '') {
    if (!s) return `<div class="slot${sel ? ' sel' : ''}" ${extra}>${key !== undefined ? '<span class="k">' + key + '</span>' : ''}</div>`;
    const d = ITEMS[s.id];
    const dur = s.dur !== undefined && d.dur ? `<div class="dur"><i style="width:${clamp(s.dur / d.dur * 100, 0, 100)}%;background:${s.dur / d.dur < 0.25 ? '#ff6b57' : '#7fe0c8'}"></i></div>` : '';
    return `<div class="slot${sel ? ' sel' : ''}${d.rare ? ' rare' : ''}" ${extra}>${key !== undefined ? '<span class="k">' + key + '</span>' : ''}<img src="${icon(s.id)}" alt="">${s.n > 1 ? '<span class="n">' + s.n + '</span>' : ''}${dur}</div>`;
  },

  feed(id, n) {
    const f = $('.feed', this.hud);
    const now = performance.now();
    const ex = this.feedItems.find((x) => x.id === id && now - x.t < 2500);
    if (ex) { ex.n += n; ex.t = now; ex.e.querySelector('b').textContent = '+' + ex.n; return; }
    const e = el('div', 'f', `<img src="${icon(id)}"><b>+${n}</b> ${esc(ITEMS[id].name)}`);
    f.appendChild(e);
    const it = { id, n, t: now, e }; this.feedItems.push(it);
    while (f.children.length > 6) f.removeChild(f.firstChild);
    setTimeout(() => { e.style.opacity = 0; e.style.transform = 'translateX(-20px)'; setTimeout(() => { e.remove(); this.feedItems = this.feedItems.filter((x) => x !== it); }, 500); }, 3200);
  },
  feedText(html, id) {
    const f = $('.feed', this.hud);
    const e = el('div', 'f', (id ? `<img src="${icon(id)}">` : '') + html); f.appendChild(e);
    setTimeout(() => { e.style.opacity = 0; setTimeout(() => e.remove(), 500); }, 4200);
  },
  banner(t1, t2, cls = '') {
    this.bannerQ.push({ t1, t2, cls });
    if (!this._bannerBusy) this.nextBanner();
  },
  nextBanner() {
    const b = $('.banner', this.hud);
    const q = this.bannerQ.shift();
    if (!q) { this._bannerBusy = false; b.innerHTML = ''; return; }
    this._bannerBusy = true;
    b.className = 'banner ' + q.cls;
    b.innerHTML = `<div class="bx"><div class="t1">${esc(q.t1)}</div>${q.t2 ? '<div class="t2">' + esc(q.t2) + '</div>' : ''}</div>`;
    if (q.cls === 'warn') audio.ui('growl1', 0.0);
    setTimeout(() => this.nextBanner(), this.bannerQ.length ? 2600 : 3800);
  },
  toast(t) {
    const w = $('.toastwrap', this.hud);
    w.innerHTML = `<div class="toast">${esc(t)}</div>`;
    clearTimeout(this._toastT); this._toastT = setTimeout(() => { w.innerHTML = ''; }, 2600);
  },
  achievement(a) {
    const w = $('.achwrap', this.hud);
    const e = el('div', 'achv panel', `<div class="ico">★</div><div><div class="a1">ACHIEVEMENT</div><div class="a2">${esc(a.name)}</div><div class="a3">${esc(a.desc)}</div></div>`);
    w.appendChild(e); audio.ui('chime', 0.8);
    setTimeout(() => e.remove(), 4800);
  },
  lootCard(title, items, extra) {
    const w = $('.lootwrap', this.hud);
    let li = '';
    for (const k in items) if (items[k] > 0) li += `<div><img src="${icon(k)}">×${items[k]}</div>`;
    let bp = '';
    if (extra && extra.blueprints) bp = extra.blueprints.map((b) => `<div class="bp">Blueprint: ${esc(ITEMS[b].name)}</div>`).join('');
    w.innerHTML = `<div class="loot panel"><div class="lt">${esc(title)}</div><div class="li">${li}</div>${bp}</div>`;
    audio.ui('pickup', 0.6);
    clearTimeout(this._lootT); this._lootT = setTimeout(() => { w.innerHTML = ''; }, 3600);
  },

  update(dt) {
    this._t += dt;
    const p = G.player;
    if (!p) return;
    // crosshair, prompt and hold progress every frame
    const pr = $('#prompt', this.hud);
    let html = '';
    if (G.prompt && G.isTouch) {
      // on touch the context buttons carry the action; only name the target here
      if (G.prompt.title && G.prompt.title !== G.prompt.text) html += `<div class="title h">${esc(G.prompt.title)}</div>`;
      if (!G.prompt.key) html += `<div class="p info">${esc(G.prompt.text)}</div>`;
    } else if (G.prompt) {
      if (G.prompt.title && G.prompt.title !== G.prompt.text) html += `<div class="title h">${esc(G.prompt.title)}</div>`;
      html += `<div class="p ${G.prompt.key ? '' : 'info'}">${G.prompt.key ? kb(G.prompt.key) : ''}${esc(G.prompt.text)}</div>`;
      if (G.altPrompt) html += `<br><div class="p">${kb(G.altPrompt.key)}${esc(G.altPrompt.text)}</div>`;
    } else if (p.canClimb && p.mode === 'swim') html = G.isTouch ? '' : `<div class="p">${kb('jump')}Climb aboard</div>`;
    else if (G.isTouch) { /* USE button is labelled instead */ }
    else if (G.cupPrompt && inv.heldDef() && inv.heldDef().tool === 'cup') html = `<div class="p">${kb('use')}Scoop seawater</div>`;
    else if (!G.buildPrompt && inv.heldDef() && inv.heldDef().cat === 'food' && !G.menuOpen) { const d = inv.heldDef(); html = `<div class="p info">${kb('use')}${d.drink ? 'Drink' : d.heal ? 'Apply' : 'Eat'}</div>`; }
    if (html !== this._ph) { pr.innerHTML = html; this._ph = html; }
    $('.crosshair', this.hud).classList.toggle('active', !!(G.prompt && G.prompt.key));
    const ring = $('#ring', this.hud);
    ring.classList.toggle('hidden', !(G.holdProgress > 0));
    if (G.holdProgress > 0) $('.pr', ring).setAttribute('stroke-dashoffset', 138.2 * (1 - G.holdProgress));
    const ch = $('#charge', this.hud);
    ch.classList.toggle('hidden', !(G.hookCharge > 0));
    if (G.hookCharge > 0) { const cg = $('.cg', ch); cg.setAttribute('stroke-dasharray', (G.hookCharge * 160) + ' 400'); const inZone = G.hookCharge >= 0.8 && G.hookCharge <= 0.94; cg.setAttribute('stroke', inZone ? '#ffd66e' : G.hookCharge > 0.94 ? '#ff8a6a' : '#7fe0c8'); ch.classList.toggle('zone', inZone); }
    const bp = $('#buildPrompt', this.hud);
    bp.classList.toggle('hidden', !G.buildPrompt);
    if (G.buildPrompt && bp.textContent !== G.buildPrompt) bp.textContent = G.buildPrompt;
    const fw = $('.fishwrap', this.hud);
    fw.classList.toggle('hidden', !G.fishUI);
    if (G.fishUI) { $('.fishmeter i', fw).style.height = clamp(G.fishUI.tension * 100, 0, 100) + '%'; $('.fishlbl', fw).textContent = G.fishUI.tension > 0.75 ? 'EASE OFF!' : 'REEL ' + Math.max(0, G.fishUI.dist - 2).toFixed(1) + ' m'; }
    this.updateCompass();
    this.touchFrame();
    // throttled HUD (10 Hz)
    if (this._t < 0.1) return; this._t = 0;
    this.setGauge('hp', p.hp / p.maxHp, Math.round(p.hp));
    this.setGauge('food', p.food / 100, Math.round(p.food));
    this.setGauge('water', p.water / 100, Math.round(p.water));
    this.setGauge('o2', p.o2 / p.maxO2, Math.round(p.o2 / p.maxO2 * 100));
    this.g.o2.style.opacity = p.o2 < p.maxO2 - 0.1 || p.underwater ? 1 : 0;
    const s = G.state;
    $('.level .lv', this.hud).textContent = 'RANK ' + s.level;
    $('.level .bar i', this.hud).style.width = (s.xp / progress.need(s.level) * 100) + '%';
    // clock
    const t = env.timeOfDay; const hrs = Math.floor(t * 24), mins = Math.floor((t * 24 - hrs) * 60);
    $('.clock .d', this.hud).textContent = 'DAY ' + env.day + '  ' + String(hrs).padStart(2, '0') + ':' + String(mins).padStart(2, '0');
    $('.clock .w', this.hud).textContent = env.storm > 0.6 ? 'Storm' : env.cover > 0.6 ? 'Overcast' : env.night > 0.5 ? 'Night' : 'Clear';
    const a = (t - 0.25) * Math.PI * 2; const sun = $('.clock .sun', this.hud);
    sun.setAttribute('cx', 20 + Math.cos(a) * -14); sun.setAttribute('cy', 22 - Math.sin(a) * 14);
    sun.setAttribute('fill', env.night > 0.5 ? '#cfe0ff' : '#ffd27a');
    // hunt eye
    const hu = $('.hunt', this.hud);
    const th = shark.alive ? shark.threat : 0;
    hu.style.opacity = shark.alive && shark.state !== 'dead' ? 1 : 0.25;
    $('.lid', hu).setAttribute('d', `M2 15 Q26 ${15 - 15 * (0.25 + th * 0.85)} 50 15 Q26 ${15 + 15 * (0.25 + th * 0.85)} 2 15Z`);
    $('.iris', hu).setAttribute('ry', 2 + th * 6); $('.iris', hu).setAttribute('fill', th > 0.7 ? '#ff4a3d' : th > 0.4 ? '#ffb547' : '#9fbab5');
    $('.pupil', hu).setAttribute('ry', 1 + th * 5);
    hu.classList.toggle('hot', th > 0.8);
    $('.lbl', hu).textContent = !shark.alive || shark.state === 'dead' ? 'NO FIN IN SIGHT' : th > 0.8 ? (shark.def.name.toUpperCase() + ' ATTACKS') : th > 0.45 ? 'HUNTING' : shark.def.name.toUpperCase() + ' CIRCLES';
    this.renderTracker();
    const bt = G.state.boostT || {};
    const NAMES = { lucky: 'Lucky Hook', repel: 'Shark Repellent', xp: "Sailor's Charm" };
    const chips = Object.keys(bt).filter((k) => bt[k] > 0).map((k) => `<span class="bchip b-${k}">${NAMES[k]} <b>${fmtTime(bt[k])}</b></span>`).join('');
    const bc = this.hud.querySelector('.boostchips'); if (bc.innerHTML !== chips) bc.innerHTML = chips;
    const bc2 = $('.basechip', this.hud); const hd = inv.heldDef(); const building = !!(hd && hd.tool === 'hammer') && G.started;
    bc2.classList.toggle('hidden', !building);
    if (building) {
      const sc = baseScore(), t = baseTier(sc), nx = BASE_TIERS[t + 1];
      $('.bn', bc2).textContent = BASE_TIERS[t][1];
      $('.bs', bc2).textContent = sc.toLocaleString('en-US') + (nx ? ' / ' + nx[0].toLocaleString('en-US') : '');
      $('.bb i', bc2).style.width = (nx ? clamp((sc - BASE_TIERS[t][0]) / (nx[0] - BASE_TIERS[t][0]), 0, 1) * 100 : 100) + '%';
      $('.bx', bc2).textContent = nx ? 'Next: ' + nx[1] : 'Maximum rating';
    }
    const fps = $('.fps', this.hud); fps.classList.toggle('hidden', !G.settings.showFps); if (G.settings.showFps) fps.textContent = Math.round(G.fps) + ' fps · ' + G.quality;
    this.hud.classList.toggle('off', !G.started || this.screen === 'title' || this.screen === 'ending');
    if (G.isTouch && this.touch) this.touch.setVisible(G.started && !G.menuOpen);
  },
  touchFrame() { if (G.isTouch && this.touch) this.touch.update(); },
  setGauge(k, v, n) {
    const g = this.g[k]; v = clamp(v, 0, 1);
    g.querySelector('.fg').setAttribute('stroke-dashoffset', 163.4 * (1 - v));
    const sp = g.querySelector('.ic span'); if (sp.textContent !== String(n)) sp.textContent = n;
    g.classList.toggle('low', v < 0.2);
  },
  updateCompass() {
    const p = G.player; const W = this.strip.parentElement.clientWidth;
    const bearing = (-p.yaw * 180 / Math.PI);
    const half = 95;
    const place = (e, ang) => {
      let rel = ((ang - bearing) % 360 + 540) % 360 - 180;
      if (Math.abs(rel) > half) { e.style.display = 'none'; return; }
      e.style.display = ''; e.style.left = (W / 2 + rel / half * W / 2) + 'px';
    };
    for (const c of this.compassEls) place(c.e, c.a);
    const mark = (k, show, dx, dz, label) => {
      const m = this.markers[k];
      if (!show) { m.classList.add('hidden'); return; }
      m.classList.remove('hidden');
      place(m, Math.atan2(dx, -dz) * 180 / Math.PI);
      const s = m.querySelector('span'); if (s.textContent !== label) s.textContent = label;
    };
    const w = p.world;
    const ni = islands.list.filter((i) => i.type !== 'vesper').sort((a, b) => Math.hypot(a.pos.x - w.x, a.pos.z - w.z) - Math.hypot(b.pos.x - w.x, b.pos.z - w.z))[0];
    if (ni) { const d = Math.hypot(ni.pos.x - w.x, ni.pos.z - w.z); mark('isle', d < 1500, ni.pos.x - w.x, ni.pos.z - w.z, fmtDist(Math.max(0, d - ni.R))); } else mark('isle', false);
    const s = G.state;
    if (s.signal && s.dest) { const dx = s.dest.x - s.raftWorld.x - w.x, dz = s.dest.z - s.raftWorld.z - w.z; mark('signal', true, dx, dz, fmtDist(Math.hypot(dx, dz))); } else mark('signal', false);
    if (p.platform !== 'raft') { const dx = raft.center.x - w.x, dz = raft.center.y - w.z; mark('raft', Math.hypot(dx, dz) > 6, dx, dz, fmtDist(Math.hypot(dx, dz))); } else mark('raft', false);
    const sm = s.supplyMarker;
    if (sm && sm.obj && sm.obj.parent) { mark('supply', true, sm.pos.x - w.x, sm.pos.z - w.z, fmtDist(Math.hypot(sm.pos.x - w.x, sm.pos.z - w.z))); } else mark('supply', false);
    const showShark = shark.alive && shark.state !== 'dead' && shark.threat > 0.6;
    mark('shark', showShark, shark.pos.x - w.x, shark.pos.z - w.z, '');
  },
  renderTracker() {
    const tr = $('.tracker', this.hud);
    const s = G.state;
    let html = '';
    const q = progress.quest();
    if (G.isTouch && !this.trackerOpen) {
      if (q) { const [c, m] = q.check(); html += `<div class="q mini"><div class="tag">OBJECTIVE ${s.quest + 1}/${QUESTS.length} <span class="more">▾</span></div><div class="tt">${esc(q.title)}</div><div class="pb"><i style="width:${c / m * 100}%"></i></div></div>`; }
      const open = s.bounties.filter((b) => !b.done).length;
      if (open) html += `<div class="b mini"><span>${open} bounties</span><span class="cnt">▾</span></div>`;
      if (html !== this._trh) { tr.innerHTML = html; this._trh = html; }
      return;
    }
    if (q && G.settings.hints) {
      const [c, m] = q.check();
      html += `<div class="q"><div class="tag">OBJECTIVE ${s.quest + 1}/${QUESTS.length}</div><div class="tt">${esc(q.title)}</div><div class="ds">${progress.questDesc(q)}</div><div class="pb"><i style="width:${c / m * 100}%"></i></div></div>`;
    } else if (q) {
      html += `<div class="q"><div class="tt">${esc(q.title)}</div></div>`;
    }
    for (const b of s.bounties) {
      const cur = Math.min(b.q, (s.stats[b.k] || 0) - b.base);
      html += `<div class="b${b.done ? ' done' : ''}"><span>${esc(b.text)}</span><span class="cnt">${b.done ? '✓' : cur + '/' + b.q}</span></div>`;
    }
    if (s.pinned && ITEMS[s.pinned]) {
      const r = RECIPES.find((x) => x.id === s.pinned);
      if (r) {
        html += `<div class="pin"><div class="tag">PINNED · ${esc(ITEMS[r.id].name)}</div><div class="row">` + Object.keys(r.cost).map((k) => { const have = inv.count(k); return `<span class="c" style="color:${have >= r.cost[k] ? '#7fe0c8' : '#ff8a7a'}"><img src="${icon(k)}">${have}/${r.cost[k]}</span>`; }).join('') + '</div></div>';
      }
    }
    if (html !== this._trh) { tr.innerHTML = html; this._trh = html; }
  },

  // ======================= SCREENS =======================
  open(name, arg) {
    if (this.screen === name && name !== 'chest' && name !== 'title') return;
    menu.close();
    this.closeSub();
    this.screen = name;
    G.menuOpen = true;
    this.overlay.classList.remove('hidden');
    this.overlay.className = 'overlay';
    this.overlay.id = name;
    this.overlay.innerHTML = '';
    if (!G.isTouch && input.locked) { this.expectUnlock = true; input.unlock(); }
    input.wantLock = false;
    const pausing = ['pause', 'settings', 'controls', 'journal', 'death', 'ending', 'title', 'note', 'confirm'].includes(name);
    if (pausing && G.started) { G.paused = name !== 'note' || true; sdk.gameplayStop(); }
    switch (name) {
      case 'title': this.overlay.classList.add('mmwrap'); menu.open(this.overlay, arg); break;
      case 'pause': this.pauseScreen(); break;
      case 'settings': this.settingsScreen(arg); break;
      case 'controls': this.controlsScreen(arg); break;
      case 'inv': this.invScreen(); break;
      case 'chest': this.chest = arg; this.invScreen(true); break;
      case 'build': this.buildScreen(); break;
      case 'journal': this.journalScreen(arg || 'quests'); break;
      case 'death': this.deathScreen(arg); break;
      case 'ending': this.endingScreen(); break;
      case 'note': this.noteScreen(arg); break;
      case 'confirm': this.confirmScreen(arg); break;
      case 'resume': this.overlay.innerHTML = '<div class="center-col"><div class="big h" style="font-size:2rem;color:var(--bone)">Click to continue</div></div>'; this.overlay.style.cursor = 'pointer'; this.overlay.onclick = () => { this.overlay.style.cursor = ''; this.close(); }; break;
    }
  },
  closeSub() { this.cursor = null; this.cursorEl.classList.add('hidden'); this.tip.classList.add('hidden'); },
  close(resume = true) {
    // return a held cursor item
    menu.close();
    this.closeSub();
    this.screen = null; this.chest = null;
    this.overlay.classList.add('hidden'); this.overlay.innerHTML = '';
    G.menuOpen = false;
    if (G.started && resume) {
      G.paused = false;
      sdk.gameplayStart();
      input.wantLock = true;
      if (!G.isTouch) input.lock();
    }
  },
  toggleInv() { if (this.screen === 'inv' || this.screen === 'chest') this.close(); else if (!this.screen) this.open('inv'); },

  titleScreen() {
    const o = this.overlay; o.classList.add('dim');
    o.style.background = 'linear-gradient(180deg, rgba(2,10,14,0) 30%, rgba(2,10,14,0.78))';
    const has = G.hasSave;
    o.innerHTML = `
      <div class="logo"><div class="w">RAFTBITE</div>
        <svg viewBox="0 0 400 30"><path d="M0 15 Q25 0 50 15 T100 15 T150 15 T200 15 T250 15 T300 15 T350 15 T400 15" fill="none" stroke="#e1b35c" stroke-width="2" opacity=".8"/><path d="M0 22 Q25 7 50 22 T100 22 T150 22 T200 22 T250 22 T300 22 T350 22 T400 22" fill="none" stroke="#7fe0c8" stroke-width="1.5" opacity=".5"/></svg>
        <div class="tag">Shark survival</div></div>
      <div class="menu">
        <button class="btn primary cta" data-a="play">${has ? 'Continue · Day ' + (G.saveDay || 1) : 'Play'}</button>
        <div class="row">${has ? '<button class="btn small" data-a="new">New Voyage</button>' : ''}<button class="btn small" data-a="settings">Settings</button><button class="btn small" data-a="controls">Controls</button></div>
        <div class="sub">Gather. Build. Survive the shark. Find Vesper Station.</div>
      </div>
      <div class="foot">Mouse + keyboard · ${G.isTouch ? 'Touch controls enabled' : 'Click to capture the mouse'}</div>`;
    o.onclick = (e) => {
      const a = e.target.closest('[data-a]'); if (!a) return;
      audio.init(); audio.ui('click', 0.6);
      const act = a.dataset.a;
      if (act === 'play') G.bus.emit('start', false);
      if (act === 'new') this.open('confirm', { text: 'Start a new voyage? Your current raft and progress will be lost.', yes: () => G.bus.emit('start', true), back: 'title' });
      if (act === 'settings') this.open('settings', 'title');
      if (act === 'controls') this.open('controls', 'title');
    };
  },
  pauseScreen() {
    const o = this.overlay; o.classList.add('dim');
    o.innerHTML = `<div class="panel modal" style="width:min(24rem,90vw)"><h2 style="text-align:center">Paused</h2><div class="menu-col">
      <button class="btn primary" data-a="resume">Resume</button>
      ${this.boostsHTML()}
      <button class="btn" data-a="shop">Shop ${PEARL_SVG.replace('class="pearl"', 'class="pearl inl"')} ${profile.pearls.toLocaleString('en-US')}</button>
      <button class="btn" data-a="journal">Journal</button>
      <button class="btn" data-a="settings">Settings</button>
      <button class="btn" data-a="controls">Controls</button>
      <button class="btn" data-a="menu">Save &amp; main menu</button></div>
      <div class="hint-line" style="text-align:center">Progress is saved automatically.</div></div>`;
    o.onclick = (e) => {
      const a = e.target.closest('[data-a]'); if (!a) return; audio.ui('click', 0.5);
      const act = a.dataset.a;
      if (act === 'resume') this.close();
      if (act === 'journal') this.open('journal');
      if (act === 'settings') this.open('settings', 'pause');
      if (act === 'controls') this.open('controls', 'pause');
      if (act === 'shop') this.open('title', 'shop');
      if (act === 'menu') G.bus.emit('tomenu');
      if (act === 'boost') { G.bus.emit('useboost', a.dataset.id); this.pauseScreen(); }
    };
  },
  boostsHTML() {
    const owned = CATALOG.filter((c) => c.type === 'boost' && profile.boostCount(c.id) > 0);
    if (!owned.length) return '';
    return '<div class="boostrow">' + owned.map((c) => `<button class="btn small boostbtn" data-a="boost" data-id="${c.id}" title="${esc(c.desc)}">Use ${esc(c.name)} <b>×${profile.boostCount(c.id)}</b></button>`).join('') + '</div>';
  },
  confirmScreen(arg) {
    const o = this.overlay; o.classList.add('dim');
    o.innerHTML = `<div class="panel modal" style="width:min(28rem,90vw);text-align:center"><p style="font-size:1.15rem">${esc(arg.text)}</p><div class="actions"><button class="btn danger" data-a="y">Yes</button><button class="btn" data-a="n">No</button></div></div>`;
    o.onclick = (e) => { const a = e.target.closest('[data-a]'); if (!a) return; audio.ui('click', 0.5); if (a.dataset.a === 'y') { this.close(false); arg.yes(); } else this.open(arg.back || 'pause'); };
  },
  settingsScreen(back) {
    const o = this.overlay; o.classList.add('dim');
    const s = G.settings;
    const slider = (k, lbl, min, max, step) => `<label>${lbl}</label><input type="range" data-k="${k}" min="${min}" max="${max}" step="${step}" value="${s[k]}">`;
    const tog = (k, lbl, opts) => `<label>${lbl}</label><div class="tog">${opts.map(([v, t]) => `<button class="btn small${s[k] === v ? ' on' : ''}" data-k="${k}" data-v="${v}">${t}</button>`).join('')}</div>`;
    o.innerHTML = `<div class="panel modal settings"><h2>Settings</h2><div class="grid">
      ${slider('master', 'Master volume', 0, 1, 0.05)}${slider('music', 'Music', 0, 1, 0.05)}${slider('sfx', 'Effects', 0, 1, 0.05)}${slider('ambience', 'Ocean ambience', 0, 1, 0.05)}
      ${slider('sensitivity', 'Mouse sensitivity', 0.2, 3, 0.05)}${slider('fov', 'Field of view', 60, 100, 1)}
      ${tog('quality', 'Graphics quality', [['auto', 'Auto'], ['low', 'Low'], ['medium', 'Med'], ['high', 'High'], ['ultra', 'Ultra']])}
      ${tog('invertY', 'Invert mouse Y', [[false, 'Off'], [true, 'On']])}
      ${tog('headBob', 'Head bob', [[true, 'On'], [false, 'Off']])}
      ${tog('hints', 'Objective hints', [[true, 'On'], [false, 'Off']])}
      ${tog('difficulty', 'Difficulty', [['peaceful', 'Calm'], ['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']])}
      ${tog('showFps', 'Show FPS', [[false, 'Off'], [true, 'On']])}
      </div><div class="hint-line">Quality changes apply after a reload. "Calm" keeps the shark away from your raft.</div>
      <div class="actions"><button class="btn primary" data-a="back">Done</button></div></div>`;
    o.oninput = (e) => { const k = e.target.dataset.k; if (!k) return; s[k] = parseFloat(e.target.value); audio.applyVolumes(); G.bus.emit('settings'); };
    o.onclick = (e) => {
      const b = e.target.closest('button'); if (!b) return; audio.ui('click', 0.5);
      if (b.dataset.a === 'back') { G.bus.emit('settings:save'); this.open(back || 'pause'); return; }
      const k = b.dataset.k; if (!k) return;
      let v = b.dataset.v; if (v === 'true') v = true; else if (v === 'false') v = false;
      s[k] = v; G.bus.emit('settings');
      b.parentElement.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
    };
  },
  controlsScreen(back) {
    const o = this.overlay; o.classList.add('dim');
    const rows = [['forward', 'Move forward'], ['back', 'Move back'], ['left', 'Strafe left'], ['right', 'Strafe right'], ['jump', 'Jump / swim up / climb'], ['dive', 'Dive down'], ['sprint', 'Sprint'], ['interact', 'Interact / hold to gather'], ['use', 'Use item (hold to charge)'], ['alt', 'Build menu (hammer) / zoom'], ['rotate', 'Rotate / secondary action'], ['inventory', 'Inventory & crafting'], ['journal', 'Journal'], ['drop', 'Drop held item'], ['pause', 'Pause']];
    o.innerHTML = `<div class="panel modal"><h2>Controls</h2><div class="controls-grid">${rows.map(([a, t]) => `<div>${kb(a)}${t}</div>`).join('')}<div><span class="kbd">1-0</span>Select hotbar slot</div><div><span class="kbd">WHEEL</span>Cycle hotbar</div></div>
      <div class="hint-line">Building: hold the hammer and pick a piece with ${kb('alt')}. Look up to build the floor or roof of the next storey, look down to extend the one you stand on. Hold ${kb('use')} and sweep to build fast. Floors rest on pillars or walls below; stairs lead to the next storey (up to five).</div>
      <div class="hint-line">Throw the hook at debris, then hold to reel it in. Strike the shark with a spear when it bites your raft. Keep your hunger and thirst up — boil seawater in a purifier.</div>
      <div class="actions"><button class="btn primary" data-a="back">Back</button></div></div>`;
    o.onclick = (e) => { if (e.target.closest('[data-a]')) { audio.ui('click', 0.5); this.open(back || 'pause'); } };
  },

  // ---------- inventory / crafting / chest ----------
  invScreen(chestMode = false) {
    const o = this.overlay; o.classList.add('dim'); o.classList.add('invwrap');
    o.innerHTML = `<div class="panel left interactive"></div><div class="panel right interactive${chestMode ? ' chestp' : ''}"></div>`;
    audio.ui('cloth', 0.5);
    this.renderInvScreen();
    o.onclick = (e) => this.invClick(e);
    o.oncontextmenu = (e) => { e.preventDefault(); this.invRightClick(e); };
    o.onmouseover = (e) => this.invHover(e);
    o.onmouseleave = () => this.tip.classList.add('hidden');
  },
  renderInvScreen() {
    const L = $('.left', this.overlay), R = $('.right', this.overlay);
    if (!L) return;
    const s = G.state, p = G.player;
    let lh = `<div class="sec"><span>Equipment</span><span style="color:var(--muted)">Rank ${s.level}</span></div><div class="equip">`;
    for (const k of ['head', 'body', 'feet']) {
      const e = inv.equip[k];
      lh += this.slotHTML(e ? { id: e.id, n: 1 } : null, false, undefined, `data-t="eq" data-i="${k}"`).replace('</div>', `<span class="lbl">${k.toUpperCase()}</span></div>`);
    }
    lh += `<div class="stats-mini">Health <b>${Math.round(p.hp)}/${p.maxHp}</b><br>Food <b>${Math.round(p.food)}</b> · Water <b>${Math.round(p.water)}</b><br>XP <b>${Math.round(s.xp)}/${progress.need(s.level)}</b></div></div>`;
    lh += `<div class="sec" style="margin-top:1.4rem"><span>Backpack</span><span style="color:var(--muted);font-size:.8rem">${G.isTouch ? 'Tap an item for actions' : 'SHIFT-click to move · right-click to use'}</span></div><div class="grid5">`;
    for (let i = HOTBAR; i < TOTAL; i++) lh += this.slotHTML(inv.slots[i], false, undefined, `data-t="inv" data-i="${i}"`);
    lh += `</div><div class="sec" style="margin-top:.8rem"><span>Hotbar</span></div><div class="grid5">`;
    for (let i = 0; i < HOTBAR; i++) lh += this.slotHTML(inv.slots[i], i === inv.sel, (i + 1) % 10, `data-t="inv" data-i="${i}"`);
    lh += `</div>` + (G.isTouch ? '<button class="btn small invclose" data-a="close">Close</button>' : `<div class="hint-line">${kb('inventory')} close</div>`);
    L.innerHTML = lh;
    if (this.chest) {
      const items = this.chestItems();
      let rh = `<div class="sec"><span>${esc(ITEMS[this.chest.id].name)}</span><span style="color:var(--muted);font-size:.8rem">${G.isTouch ? 'Tap an item, then Transfer' : 'SHIFT-click to transfer'}</span></div><div class="grid5">`;
      for (let i = 0; i < items.length; i++) rh += this.slotHTML(items[i], false, undefined, `data-t="ch" data-i="${i}"`);
      rh += `</div><div class="actions" style="margin-top:1rem"><button class="btn small" data-a="stash">Stash materials</button><button class="btn small" data-a="takeall">Take all</button><button class="btn small" data-a="close">Close</button></div>`;
      R.innerHTML = rh;
    } else this.renderCraft(R);
    this.cursorEl.classList.toggle('hidden', !this.cursor);
    if (this.cursor) { const src = this.overlay.querySelector(`[data-t="${this.cursor.t}"][data-i="${this.cursor.i}"]`); if (src) src.classList.add('cursor-src'); }
    this.renderItemBar();
  },
  // Touch: picking an item up shows what it is and what you can do with it.
  renderItemBar() {
    let bar = this.overlay.querySelector('.itembar');
    const s = this.cursor ? this.refOf(this.cursor.t, this.cursor.i) : null;
    if (!G.isTouch || !s) { if (bar) bar.remove(); return; }
    const d = ITEMS[s.id]; const t = this.cursor.t;
    if (!bar) { bar = el('div', 'itembar panel interactive'); this.overlay.appendChild(bar); }
    let f = '';
    if (d.cat === 'food') f = [d.food ? 'Food ' + (d.food > 0 ? '+' : '') + d.food : '', d.water ? 'Water ' + (d.water > 0 ? '+' : '') + d.water : '', d.hp ? 'Health ' + (d.hp > 0 ? '+' : '') + d.hp : ''].filter(Boolean).join(' · ');
    if (d.dmg) f = 'Damage ' + d.dmg;
    if (s.dur !== undefined && d.dur) f += (f ? ' · ' : '') + 'Durability ' + Math.round(s.dur) + '/' + d.dur;
    const acts = [];
    if (t === 'inv') {
      if (d.slot) acts.push(['use', 'Equip']);
      else if (d.cat === 'food' && (d.food || d.water > 0 || d.heal)) acts.push(['use', d.drink ? 'Drink' : d.heal ? 'Apply' : 'Eat']);
      acts.push(['move', this.chest ? 'Store' : (+this.cursor.i < HOTBAR ? 'To backpack' : 'To hotbar')]);
      if (s.n > 1) acts.push(['split', 'Split']);
    } else if (t === 'ch') acts.push(['move', 'Take']);
    acts.push(['cancel', '✕']);
    bar.innerHTML = `<img src="${icon(s.id)}" alt=""><div class="ib-t"><div class="tn">${esc(d.name)}${s.n > 1 ? ' ×' + s.n : ''}</div><div class="td">${esc(d.desc)}</div>${f ? '<div class="tf">' + f + '</div>' : ''}<div class="ib-h">Tap another slot to move it there</div></div><div class="ib-a">${acts.map(([a, l], k) => `<button class="btn small${k === 0 && a !== 'cancel' ? ' primary' : ''}" data-ia="${a}">${l}</button>`).join('')}</div>`;
  },
  itemAction(a) {
    const src = this.cursor; this.cursor = null; this.cursorEl.classList.add('hidden');
    if (!src) return;
    audio.ui('click', 0.4);
    if (a === 'move') { this.quickMove(src.t, src.i); this.renderInvScreen(); return; }
    if (a === 'use') { this.invRightClick({ target: { closest: () => ({ dataset: { t: src.t, i: src.i } }) } }); this.renderInvScreen(); return; }
    if (a === 'split') {
      const s = inv.slots[+src.i];
      if (s && s.n > 1) { const half = Math.floor(s.n / 2); for (let j = HOTBAR; j < TOTAL; j++) if (!inv.slots[j]) { inv.slots[j] = { id: s.id, n: half }; s.n -= half; inv.changed(); return; } this.toast('No free slot'); }
    }
    this.renderInvScreen();
  },
  chestItems() {
    const d = this.chest.data; const n = ITEMS[this.chest.id].slots || 15;
    if (!d.items || !Array.isArray(d.items)) d.items = [];
    while (d.items.length < n) d.items.push(null);
    return d.items;
  },
  renderCraft(R) {
    const tabs = TABS;
    let h = `<div class="sec"><span>Crafting</span><span style="color:var(--muted);font-size:.8rem">${Object.keys(G.state.knownRecipes).length + RECIPES.filter((r) => r.unlock === 'start').length} recipes known</span></div><div class="tabs">`;
    for (const t of tabs) {
      const hasNew = RECIPES.some((r) => r.tab === t && recipeUnlocked(r) && !G.state.seenRecipes[r.id] && r.unlock !== 'start');
      const can = RECIPES.some((r) => r.tab === t && recipeUnlocked(r) && inv.has(r.cost));
      h += `<button data-tab="${t}" class="${this.tab === t ? 'on' : ''}">${t}${hasNew || can ? '<span class="dot" style="background:' + (hasNew ? '#e1b35c' : '#7fe0c8') + '"></span>' : ''}</button>`;
    }
    h += '</div><div class="recipes">';
    const list = RECIPES.filter((r) => r.tab === this.tab);
    list.sort((a, b) => (recipeUnlocked(b) - recipeUnlocked(a)) || (inv.has(b.cost) - inv.has(a.cost)));
    for (const r of list) {
      const un = recipeUnlocked(r); const can = un && inv.has(r.cost);
      const isNew = un && r.unlock !== 'start' && !G.state.seenRecipes[r.id];
      h += `<div class="rec${this.selRecipe === r.id ? ' on' : ''}${un ? '' : ' locked'}" data-r="${r.id}"><img src="${icon(r.id)}"><span class="nm">${un ? esc(ITEMS[r.id].name) : (r.unlock === 'bp' ? esc(ITEMS[r.id].name) : '???')}</span>${isNew ? '<span class="new">NEW</span>' : ''}${can ? '<span class="ok">READY</span>' : ''}${!un ? '<span class="ok" style="color:var(--muted)">' + (r.unlock === 'bp' ? 'BLUEPRINT' : 'LOCKED') + '</span>' : ''}</div>`;
    }
    h += '</div>';
    const sel = RECIPES.find((r) => r.id === this.selRecipe && r.tab === this.tab) || list.find((r) => recipeUnlocked(r));
    if (sel) {
      this.selRecipe = sel.id;
      const d = ITEMS[sel.id]; const un = recipeUnlocked(sel);
      if (un) G.state.seenRecipes[sel.id] = 1;
      h += `<div class="detail"><div class="top"><img src="${icon(sel.id)}"><div><div class="nm">${un || sel.unlock === 'bp' ? esc(d.name) : 'Unknown recipe'}${sel.n > 1 ? ' ×' + sel.n : ''}</div><div class="ds">${un ? esc(d.desc) : sel.unlock === 'bp' ? 'Find this blueprint in island caches, supply crates or bottles.' : 'Discover: ' + Object.keys(sel.cost).filter((k) => !G.state.discovered[k]).map((k) => ITEMS[k].name).join(', ')}</div></div></div>`;
      if (un) {
        h += '<div class="costs">' + Object.keys(sel.cost).map((k) => { const have = inv.count(k); return `<span class="cost ${have >= sel.cost[k] ? 'have' : 'miss'}"><img src="${icon(k)}">${have}/${sel.cost[k]} ${esc(ITEMS[k].name)}</span>`; }).join('') + '</div>';
        const can = inv.has(sel.cost);
        h += `<div class="row"><button class="btn primary small" data-craft="1" ${can ? '' : 'disabled'}>Craft</button><button class="btn small" data-craft="5" ${can ? '' : 'disabled'}>Craft ×5</button><button class="btn small" data-pin="1">${G.state.pinned === sel.id ? 'Unpin' : 'Pin'}</button></div>`;
      }
      h += '</div>';
    }
    R.innerHTML = h;
  },
  refOf(t, i) {
    if (t === 'inv') return inv.slots[+i];
    if (t === 'ch') return this.chestItems()[+i];
    if (t === 'eq') { const e = inv.equip[i]; return e ? { id: e.id, n: 1 } : null; }
    return null;
  },
  setRef(t, i, v) {
    if (t === 'inv') inv.slots[+i] = v;
    else if (t === 'ch') this.chestItems()[+i] = v;
    else if (t === 'eq') inv.equip[i] = v ? { id: v.id } : null;
  },
  invClick(e) {
    const ia = e.target.closest('[data-ia]');
    if (ia) { this.itemAction(ia.dataset.ia); return; }
    const a = e.target.closest('[data-a]');
    if (a) {
      audio.ui('click', 0.5);
      if (a.dataset.a === 'close') { this.close(); return; }
      if (a.dataset.a === 'takeall') { const it = this.chestItems(); for (let i = 0; i < it.length; i++) if (it[i]) { const left = inv.add(it[i].id, it[i].n, true, it[i]); it[i] = left ? Object.assign(it[i], { n: left }) : null; } inv.changed(); return; }
      if (a.dataset.a === 'stash') { const it = this.chestItems(); for (let i = HOTBAR; i < TOTAL; i++) { const s = inv.slots[i]; if (!s || ITEMS[s.id].cat !== 'material') continue; for (let j = 0; j < it.length && s.n > 0; j++) { if (it[j] && it[j].id === s.id) { const k = Math.min(s.n, ITEMS[s.id].stack - it[j].n); it[j].n += k; s.n -= k; } } for (let j = 0; j < it.length && s.n > 0; j++) if (!it[j]) { it[j] = { id: s.id, n: s.n }; s.n = 0; } if (s.n <= 0) inv.slots[i] = null; } inv.changed(); return; }
    }
    const tab = e.target.closest('[data-tab]');
    if (tab) { this.tab = tab.dataset.tab; this.selRecipe = null; audio.ui('click', 0.4); this.renderInvScreen(); return; }
    const rec = e.target.closest('[data-r]');
    if (rec) { this.selRecipe = rec.dataset.r; audio.ui('click', 0.35); this.renderInvScreen(); return; }
    const cb = e.target.closest('[data-craft]');
    if (cb) { this.craft(this.selRecipe, +cb.dataset.craft); return; }
    if (e.target.closest('[data-pin]')) { G.state.pinned = G.state.pinned === this.selRecipe ? null : this.selRecipe; audio.ui('click', 0.4); this.renderInvScreen(); return; }
    const sl = e.target.closest('[data-t]');
    if (!sl) return;
    const t = sl.dataset.t, i = sl.dataset.i;
    if (e.shiftKey && !this.cursor) { this.quickMove(t, i); return; }
    if (!this.cursor) {
      const s = this.refOf(t, i);
      if (!s) return;
      if (t === 'eq') { inv.unequip(i); return; }
      this.cursor = { t, i };
      this.cursorEl.innerHTML = `<img src="${icon(s.id)}">${s.n > 1 ? '<span>' + s.n + '</span>' : ''}`;
      this.cursorEl.classList.remove('hidden'); this.cursorEl.style.left = e.clientX + 'px'; this.cursorEl.style.top = e.clientY + 'px';
      sl.classList.add('cursor-src'); audio.ui('click', 0.3);
      this.renderItemBar();
      return;
    }
    // drop
    const src = this.cursor; this.cursor = null; this.cursorEl.classList.add('hidden');
    if (src.t === t && src.i === i) { this.renderInvScreen(); return; }
    const a2 = this.refOf(src.t, src.i), b2 = this.refOf(t, i);
    if (t === 'eq') { if (a2 && ITEMS[a2.id].slot === i && src.t === 'inv') inv.equipFrom(+src.i); this.renderInvScreen(); return; }
    if (b2 && a2 && b2.id === a2.id && ITEMS[a2.id].stack > 1) {
      const k = Math.min(a2.n, ITEMS[a2.id].stack - b2.n); b2.n += k; a2.n -= k; if (a2.n <= 0) this.setRef(src.t, src.i, null);
    } else { this.setRef(src.t, src.i, b2); this.setRef(t, i, a2); }
    audio.ui('click', 0.3);
    inv.changed();
  },
  quickMove(t, i) {
    const s = this.refOf(t, i); if (!s) return;
    if (t === 'inv' && this.chest) {
      const it = this.chestItems();
      for (let j = 0; j < it.length && s.n > 0; j++) if (it[j] && it[j].id === s.id && ITEMS[s.id].stack > 1) { const k = Math.min(s.n, ITEMS[s.id].stack - it[j].n); it[j].n += k; s.n -= k; }
      for (let j = 0; j < it.length && s.n > 0; j++) if (!it[j]) { it[j] = Object.assign({}, s); s.n = 0; }
      if (s.n <= 0) inv.slots[+i] = null;
    } else if (t === 'ch') {
      const left = inv.add(s.id, s.n, true, s); if (left) s.n = left; else this.chestItems()[+i] = null;
    } else if (t === 'inv') {
      const idx = +i; const toHot = idx >= HOTBAR;
      const range = toHot ? [0, HOTBAR] : [HOTBAR, TOTAL];
      for (let j = range[0]; j < range[1]; j++) if (!inv.slots[j]) { inv.slots[j] = s; inv.slots[idx] = null; break; }
    }
    audio.ui('click', 0.3); inv.changed();
  },
  invRightClick(e) {
    const sl = e.target.closest('[data-t]'); if (!sl || sl.dataset.t !== 'inv') return;
    const i = +sl.dataset.i; const s = inv.slots[i]; if (!s) return;
    const d = ITEMS[s.id];
    if (d.slot) { inv.equipFrom(i); audio.ui('cloth', 0.6); return; }
    if (d.cat === 'food' && (d.food || d.water > 0 || d.heal)) {
      const prev = inv.sel; inv.sel = i; G.tools.consume(d); inv.sel = prev; inv.changed(); return;
    }
    // split stack
    if (s.n > 1) { const half = Math.floor(s.n / 2); for (let j = HOTBAR; j < TOTAL; j++) if (!inv.slots[j]) { inv.slots[j] = { id: s.id, n: half }; s.n -= half; inv.changed(); return; } }
  },
  invHover(e) {
    const sl = e.target.closest('[data-t]');
    if (!sl) { this.tip.classList.add('hidden'); return; }
    const s = this.refOf(sl.dataset.t, sl.dataset.i);
    if (!s) { this.tip.classList.add('hidden'); return; }
    const d = ITEMS[s.id];
    let f = '';
    if (d.cat === 'food') f = [d.food ? 'Food ' + (d.food > 0 ? '+' : '') + d.food : '', d.water ? 'Water ' + (d.water > 0 ? '+' : '') + d.water : '', d.hp ? 'Health ' + (d.hp > 0 ? '+' : '') + d.hp : ''].filter(Boolean).join(' · ');
    if (d.dmg) f = 'Damage ' + d.dmg;
    if (s.dur !== undefined && d.dur) f += (f ? ' · ' : '') + 'Durability ' + Math.round(s.dur) + '/' + d.dur;
    this.tip.innerHTML = `<div class="tc">${d.cat === 'place' ? 'Placeable' : d.cat}</div><div class="tn">${esc(d.name)}</div><div class="td">${esc(d.desc)}</div>${f ? '<div class="tf">' + f + '</div>' : ''}`;
    this.tip.classList.remove('hidden'); this.placeTip();
  },
  placeTip() { const w = this.tip.offsetWidth, h = this.tip.offsetHeight; this.tip.style.left = Math.min(window.innerWidth - w - 8, this.mx + 16) + 'px'; this.tip.style.top = Math.min(window.innerHeight - h - 8, this.my + 16) + 'px'; },
  craft(id, times = 1) {
    const r = RECIPES.find((x) => x.id === id); if (!r || !recipeUnlocked(r)) return;
    let made = 0;
    for (let k = 0; k < times; k++) {
      if (!inv.has(r.cost)) break;
      if (inv.space(r.id) < r.n) { this.toast('Inventory full'); break; }
      inv.consume(r.cost); inv.add(r.id, r.n, true); made++;
      G.bus.emit('crafted', r.id);
    }
    if (made) { audio.ui(ITEMS[r.id].cat === 'material' ? 'cloth' : 'hammer2', 0.6); this.feed(r.id, r.n * made); }
    this.renderInvScreen();
  },

  buildScreen() {
    const o = this.overlay; o.classList.add('dim'); o.style.background = 'radial-gradient(circle, rgba(2,10,14,0.35), rgba(2,10,14,0.65))';
    const items = PIECE_ORDER;
    const R = 11;
    let h = '<div class="radial interactive">';
    items.forEach((p, i) => {
      const a = (i / items.length) * Math.PI * 2 - Math.PI / 2;
      const c = PIECES[p].cost; const ok = inv.has(c);
      const cost = Object.keys(c).map((k) => c[k] + ' ' + ITEMS[k].name).join(', ') || 'Refund 50%';
      h += `<div class="it${G.state.buildPiece === p ? ' on' : ''}" data-p="${p}" style="left:calc(50% + ${Math.cos(a) * R}em);top:calc(50% + ${Math.sin(a) * R}em);${ok ? '' : 'opacity:.55'}"><img src="${icon('piece_' + p)}"><span>${esc(PIECES[p].name)}</span><small>${esc(cost)}</small></div>`;
    });
    h += `<div class="mid"><div class="nm">Build</div><div class="ds">Floors &amp; roofs: look up to build the storey above. Hold ${G.isTouch ? 'BUILD' : kb('use')}and sweep to build fast.</div></div></div>`;
    o.innerHTML = h;
    o.onclick = (e) => {
      const it = e.target.closest('[data-p]');
      if (it) { G.state.buildPiece = it.dataset.p; audio.ui('click', 0.5); }
      this.close();
    };
  },

  journalScreen(tab) {
    const o = this.overlay; o.classList.add('dim');
    const s = G.state;
    let body = '';
    if (tab === 'quests') {
      QUESTS.forEach((q, i) => { const done = i < s.quest, cur = i === s.quest; if (i > s.quest + 1) return; body += `<div class="jq ${done ? 'done' : cur ? 'cur' : ''}"><div class="tt">${done ? '✓ ' : ''}${esc(q.title)}</div>${cur || done ? '<div class="ds">' + progress.questDesc(q) + '</div>' : '<div class="ds">???</div>'}</div>`; });
      if (s.quest >= QUESTS.length) body += '<div class="jq cur"><div class="tt">Endless voyage</div><div class="ds">The light is lit. Keep exploring, keep building, keep hunting the bounties.</div></div>';
    } else if (tab === 'notes') {
      body = s.notes.length ? s.notes.map((i) => `<div class="note" style="transform:none;width:auto;font-size:1.5rem;margin-bottom:.8rem;padding:1.2rem 1.5rem"><div class="nn">Note ${i + 1}</div>${esc(this.noteText(i))}</div>`).join('') : '<p style="color:var(--muted)">Messages in bottles drift past now and then. Hook them and read them here.</p>';
    } else if (tab === 'ach') {
      body = '<div class="ach-grid">' + ACHIEVEMENTS.map((a) => `<div class="ach ${s.ach[a.id] ? 'on' : ''}"><div class="ico">${s.ach[a.id] ? '★' : '?'}</div><div><div class="n1">${esc(a.name)}</div><div class="n2">${esc(a.desc)}</div></div></div>`).join('') + '</div>';
    } else {
      const st = s.stats;
      const rows = [['Days survived', env.day], ['Distance travelled', fmtDist(s.travel || 0)], ['Raft size', raft.cells.size + ' foundations'], ['Debris salvaged', st.debris || 0], ['Barrels opened', st.barrel || 0], ['Fish caught', st.fish || 0], ['Meals cooked', st.cooked || 0], ['Water purified', st.purified || 0], ['Sharks defeated', st.sharkKills || 0], ['Times repelled the shark', st.repel || 0], ['Islands visited', st.landed || 0], ['Palm trees felled', st.trees || 0], ['Deepest dive', (st.maxDepth || 0) + ' m'], ['Storms survived', st.storms || 0], ['Tide Chest streak', (s.streak || 0) + ' days']];
      body = rows.map(([a, b]) => `<div class="statrow"><span>${a}</span><b>${b}</b></div>`).join('');
    }
    o.innerHTML = `<div class="panel journal"><h2 style="margin:0 0 .6rem;font-family:'Barlow Condensed';letter-spacing:.12em;text-transform:uppercase">Journal</h2><div class="tabs">
      ${[['quests', 'Objectives'], ['notes', 'Notes'], ['ach', 'Achievements'], ['stats', 'Stats']].map(([k, t]) => `<button data-tab="${k}" class="${tab === k ? 'on' : ''}">${t}</button>`).join('')}</div><div class="body">${body}</div>
      <div class="actions"><button class="btn primary small" data-a="close">Close</button></div></div>`;
    o.onclick = (e) => { const t = e.target.closest('[data-tab]'); if (t) { audio.ui('click', 0.4); this.journalScreen(t.dataset.tab); return; } if (e.target.closest('[data-a]')) { audio.ui('click', 0.4); this.close(); } };
  },
  noteText(i) { return G.noteTexts ? G.noteTexts[i] : ''; },
  showNote(text, i, extra) {
    G.noteTexts = G.noteTexts || {}; G.noteTexts[i - 1] = text;
    this.open('note', { text, i, extra });
  },
  noteScreen(arg) {
    const o = this.overlay; o.classList.add('dim');
    let x = '';
    if (arg.extra && arg.extra.bp) x += 'Tucked inside: a blueprint for the ' + ITEMS[arg.extra.bp].name + '. ';
    if (arg.extra && arg.extra.item) x += 'You also find: ' + ITEMS[arg.extra.item].name + '.';
    o.innerHTML = `<div class="interactive" style="display:flex;flex-direction:column;align-items:center;gap:1.2rem"><div class="note"><div class="nn">Message in a bottle · ${arg.i}</div>${esc(arg.text)}${x ? '<div class="xt">' + esc(x) + '</div>' : ''}</div><button class="btn primary" data-a="close">Keep it</button></div>`;
    audio.ui('cloth', 0.6);
    o.onclick = (e) => { if (e.target.closest('[data-a]')) this.close(); };
  },
  deathScreen(cause) {
    const o = this.overlay; o.classList.add('dim');
    o.innerHTML = `<div class="center-col interactive"><div class="big">Lost at sea</div><p>${esc(DEATH[cause] || 'The sea claimed you.')}</p><p style="color:var(--muted)">Day ${env.day} · ${fmtDist(G.state.travel || 0)} travelled</p><button class="btn primary" data-a="respawn">Wake up on your raft</button><p style="color:var(--muted);font-size:.95rem">You keep your items. You wake up hungry and sore.</p></div>`;
    o.onclick = async (e) => {
      const b = e.target.closest('[data-a]'); if (!b) return;
      b.disabled = true; audio.ui('click', 0.5);
      await sdk.requestAd('midgame'); // logical break; resolves immediately when ads are unavailable
      G.bus.emit('respawn');
      this.close();
    };
  },
  endingScreen() {
    const o = this.overlay; o.classList.add('dim');
    o.innerHTML = `<div class="center-col interactive"><div class="big">The light returns</div><p>The Vesper beacon blazes across the night water. One by one, distant lights answer — rafts, boats, survivors turning toward you.</p><p style="color:var(--muted)">You survived ${env.day} days and sailed ${fmtDist(G.state.travel || 0)}. Sharks defeated: ${G.state.stats.sharkKills || 0}.</p><button class="btn primary" data-a="go">Continue the voyage</button><p style="color:var(--muted);font-size:.95rem">Endless mode: new bounties, bigger sharks, more islands.</p></div>`;
    o.onclick = (e) => { if (e.target.closest('[data-a]')) { audio.ui('click', 0.5); this.close(); } };
  },
  sleep(on) { $('.sleepfade', this.hud).classList.toggle('on', on); }
};
