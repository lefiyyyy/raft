// "Juice": floating numbers, haul combos, perfect throws, pearl showers,
// rarity loot reveals, hit markers and the level-up burst.
import * as THREE from 'three';
import { G } from '../core/ctx.js';
import { audio } from '../core/audio.js';
import { ITEMS } from '../game/items.js';
import { ICON } from './icons.js';
import { profile } from '../game/profile.js';

export const PEARL_SVG = '<svg viewBox="0 0 24 24" class="pearl"><defs><radialGradient id="pg" cx="38%" cy="32%" r="70%"><stop offset="0" stop-color="#ffffff"/><stop offset="0.45" stop-color="#f4e7f2"/><stop offset="1" stop-color="#b9a3c4"/></radialGradient></defs><circle cx="12" cy="12" r="9.5" fill="url(#pg)"/><ellipse cx="9" cy="8.5" rx="3" ry="2" fill="#fff" opacity=".85"/></svg>';

const RAR = { common: 0, uncommon: 1, rare: 2, epic: 3, legendary: 4 };
const RAR_NAME = ['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary'];
const RAR_SND = ['pickup', 'pickup', 'reveal', 'reveal_epic', 'reveal_legend'];
export function rarityOf(id) {
  if (id === 'pearls') return 4;
  const r = { rope: 1, nail: 1, cloth: 1, mango: 1, cup_empty: 1, ore: 1, tooth: 1, coconut: 1, potato: 1, raw_mackerel: 1, bait: 1,
    ingot: 2, glass: 2, bolt: 2, hinge: 2, poultice: 2, bottle: 2, raw_tuna: 2, cooked_tuna: 2, shark_steak: 2, wrap: 2,
    circuit: 3, glimmer: 3, cooked_glimmer: 3, trophy: 4, treasure: 4 };
  return r[id] || 0;
}

const _v = new THREE.Vector3();
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export const juice = {
  floats: [],
  init(hud) {
    this.hud = hud;
    this.layer = document.createElement('div'); this.layer.className = 'juice'; hud.appendChild(this.layer);
    const b = G.bus;
    b.on('floattext', (t, cls) => this.screenText(t, cls));
    b.on('pearls', (n) => { if (n > 0) this.pearlFly(n); this.updatePearls(); });
    b.on('haul', (n) => this.haul(n));
    b.on('perfect', () => this.perfect());
    b.on('shark:dmg', (dmg, pos, crit) => { this.worldText((crit ? 'CRIT ' : '') + Math.round(dmg), pos, crit ? 'dmg crit' : 'dmg'); this.hitmarker(); });
    b.on('levelup', (lv, perk) => this.levelBurst(lv, perk));
    b.on('buildscore', (n, pos) => this.worldText('+' + n, pos, 'build'));
    b.on('base:tier', (t, name, reward) => this.baseBurst(t, name, reward));
    b.on('xpgain', (x, pos) => { if (x >= 5 && pos) this.worldText('+' + Math.round(x) + ' XP', pos, 'xp'); });
  },
  updatePearls(bump = true) {
    const el = document.querySelector('.pearlbox b'); if (!el) return;
    el.textContent = profile.pearls.toLocaleString('en-US');
    if (bump) { const box = el.parentElement; box.classList.remove('bump'); void box.offsetWidth; box.classList.add('bump'); }
  },
  worldText(text, pos, cls = '') {
    const e = document.createElement('div'); e.className = 'ft ' + cls; e.textContent = text;
    this.layer.appendChild(e);
    this.floats.push({ e, pos: pos.clone(), t: 0, life: 1.1, rise: 0.9 });
  },
  screenText(text, cls = '') {
    const e = document.createElement('div'); e.className = 'ft screen ' + cls; e.textContent = text;
    e.style.left = '50%'; e.style.top = 'calc(50% + 3.5rem)';
    this.layer.appendChild(e);
    setTimeout(() => e.remove(), 1400);
  },
  update(dt, cam) {
    const W = window.innerWidth, H = window.innerHeight;
    for (let i = this.floats.length - 1; i >= 0; i--) {
      const f = this.floats[i]; f.t += dt;
      if (f.t > f.life) { f.e.remove(); this.floats.splice(i, 1); continue; }
      _v.copy(f.pos); _v.y += f.rise * (f.t / f.life);
      _v.project(cam);
      if (_v.z > 1) { f.e.style.display = 'none'; continue; }
      f.e.style.display = '';
      const k = f.t / f.life;
      f.e.style.transform = `translate(-50%,-50%) translate(${(_v.x * 0.5 + 0.5) * W}px, ${(-_v.y * 0.5 + 0.5) * H}px) scale(${k < 0.12 ? 0.6 + k * 4 : 1.08 - k * 0.15})`;
      f.e.style.opacity = k > 0.7 ? (1 - k) / 0.3 : 1;
    }
  },
  haul(n) {
    const names = { 2: 'DOUBLE HAUL', 3: 'TRIPLE HAUL', 4: 'MEGA HAUL', 5: 'MONSTER HAUL' };
    const e = document.createElement('div'); e.className = 'combo c' + Math.min(5, n);
    e.innerHTML = `<span>${names[Math.min(5, n)] || 'MONSTER HAUL'}</span><b>×${n}</b>`;
    this.layer.appendChild(e); setTimeout(() => e.remove(), 1700);
    audio.ui('combo', 0.75, 0.85 + Math.min(5, n) * 0.08);
  },
  perfect() {
    const e = document.createElement('div'); e.className = 'perfect'; e.textContent = 'PERFECT THROW';
    this.layer.appendChild(e); setTimeout(() => e.remove(), 1200);
    audio.ui('perfect', 0.7);
  },
  hitmarker() {
    const ch = document.querySelector('.crosshair'); if (!ch) return;
    ch.classList.remove('hit'); void ch.offsetWidth; ch.classList.add('hit');
    audio.ui('hit', 0.45);
  },
  pearlFly(n) {
    const target = document.querySelector('.pearlbox'); if (!target || !G.started) return;
    const r = target.getBoundingClientRect();
    const count = Math.min(10, 2 + Math.floor(n / 4));
    for (let i = 0; i < count; i++) {
      const e = document.createElement('div'); e.className = 'flypearl'; e.innerHTML = PEARL_SVG;
      const sx = window.innerWidth / 2 + (Math.random() - 0.5) * 120, sy = window.innerHeight / 2 + (Math.random() - 0.5) * 80;
      e.style.left = sx + 'px'; e.style.top = sy + 'px';
      this.layer.appendChild(e);
      const dx = r.left + r.width * 0.25 - sx, dy = r.top + r.height / 2 - sy;
      setTimeout(() => { e.style.transform = `translate(${dx}px, ${dy}px) scale(0.6)`; e.style.opacity = '0.2'; }, 30 + i * 55);
      setTimeout(() => e.remove(), 900 + i * 55);
    }
    setTimeout(() => audio.ui('pearl', 0.55), 350);
    const t = document.createElement('div'); t.className = 'ft screen pearl'; t.innerHTML = '+' + n + ' ' + PEARL_SVG;
    t.style.left = '50%'; t.style.top = 'calc(50% - 4rem)'; this.layer.appendChild(t); setTimeout(() => t.remove(), 1400);
  },
  lootReveal(title, items, extra) {
    const w = document.querySelector('.lootwrap'); if (!w) return;
    const list = Object.keys(items).filter((k) => items[k] > 0).map((k) => ({ id: k, n: items[k], r: rarityOf(k) })).sort((a, b) => a.r - b.r);
    if (extra && extra.blueprints) for (const b of extra.blueprints) list.push({ id: b, n: 1, r: 3, bp: true });
    const best = list.reduce((m, x) => Math.max(m, x.r), 0);
    let cards = '';
    list.forEach((it, i) => {
      const icon = it.id === 'pearls' ? PEARL_SVG : `<img src="${ICON[it.id] || ''}" alt="">`;
      const name = it.id === 'pearls' ? 'Pearls' : (it.bp ? 'Blueprint: ' : '') + (ITEMS[it.id] ? ITEMS[it.id].name : it.id);
      cards += `<div class="lc r${it.r}" style="animation-delay:${0.08 + i * 0.12}s"><div class="li">${icon}</div><div class="ln">${esc(name)}</div><div class="lq">×${it.n}</div><div class="lr">${RAR_NAME[it.r]}</div></div>`;
    });
    w.innerHTML = `<div class="reveal r${best}"><div class="lt">${esc(title)}</div><div class="lcs">${cards}</div></div>`;
    list.forEach((it, i) => setTimeout(() => audio.ui(RAR_SND[it.r], it.r >= 3 ? 0.8 : 0.45, 1 + i * 0.05), 80 + i * 120));
    if (best >= 4) { const f = document.createElement('div'); f.className = 'goldflash'; this.layer.appendChild(f); setTimeout(() => f.remove(), 1200); }
    clearTimeout(this._lt); this._lt = setTimeout(() => { w.innerHTML = ''; }, 3200 + list.length * 140);
  },
  baseBurst(t, name, reward) {
    this.layer.querySelectorAll('.lvburst').forEach((x) => x.remove());
    const e = document.createElement('div'); e.className = 'lvburst base';
    e.innerHTML = `<div class="rays"></div><div class="lvp">BASE UPGRADED</div><div class="lvn">${esc(name)}</div><div class="lvd">+${reward} Pearls · rating ${'★'.repeat(Math.min(8, t))}</div>`;
    this.layer.appendChild(e); setTimeout(() => e.remove(), 3000);
    audio.ui('levelup2', 0.8, 0.9);
  },
  levelBurst(lv, perk) {
    this.layer.querySelectorAll('.lvburst').forEach((x) => x.remove());
    const e = document.createElement('div'); e.className = 'lvburst';
    e.innerHTML = `<div class="rays"></div><div class="lvn">RANK ${lv}</div><div class="lvp">${esc(perk.name)}</div><div class="lvd">${esc(perk.desc)}</div>`;
    this.layer.appendChild(e); setTimeout(() => e.remove(), 2800);
    audio.ui('levelup2', 0.8);
  }
};
