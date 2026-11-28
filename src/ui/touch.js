// On-screen controls for phones / tablets (enabled from CrazyGames system info).
// Left side: floating thumb-stick. Right side: drag to look. Action buttons
// are contextual - they only appear when they do something, and the main
// button is labelled with what the held item will do.
import { G } from '../core/ctx.js';
import { input } from '../core/input.js';
import { inv } from '../game/inventory.js';
import { ICON } from './icons.js';

const ICO = {
  pause: '<svg viewBox="0 0 24 24"><rect x="6" y="5" width="4" height="14" rx="1.2" fill="currentColor"/><rect x="14" y="5" width="4" height="14" rx="1.2" fill="currentColor"/></svg>',
  bag: '<svg viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" d="M5 8h14l-1.2 12H6.2zM9 8V6a3 3 0 016 0v2"/></svg>',
  log: '<svg viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" d="M6 3h10l3 3v15H6zM9 9h7M9 13h7M9 17h4"/></svg>',
  hand: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M8 12V5.5a1.5 1.5 0 013 0V11h.5V3.5a1.5 1.5 0 013 0V11h.5V5a1.5 1.5 0 013 0v7.5c0 4.5-2.7 8.5-7 8.5-2.6 0-4.3-1.3-5.6-3.4L3.3 14a1.4 1.4 0 012.3-1.6z"/></svg>',
  jump: '<svg viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" d="M6 14l6-6 6 6M6 19l6-6 6 6"/></svg>',
  dive: '<svg viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" d="M6 5l6 6 6-6M6 10l6 6 6-6"/><path fill="none" stroke="currentColor" stroke-width="1.6" d="M3 20c2-1.4 4-1.4 6 0s4 1.4 6 0 4-1.4 6 0"/></svg>',
  rot: '<svg viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" d="M19 12a7 7 0 11-2.1-5"/><path fill="currentColor" d="M20 3v6h-6z"/></svg>',
  alt: '<svg viewBox="0 0 24 24"><g fill="currentColor"><rect x="3" y="3" width="8" height="8" rx="1.5"/><rect x="13" y="3" width="8" height="8" rx="1.5"/><rect x="3" y="13" width="8" height="8" rx="1.5"/><rect x="13" y="13" width="8" height="8" rx="1.5" opacity=".5"/></g></svg>',
  zoom: '<svg viewBox="0 0 24 24"><circle cx="10" cy="10" r="6" fill="none" stroke="currentColor" stroke-width="2.2"/><path stroke="currentColor" stroke-width="2.6" stroke-linecap="round" d="M15 15l5 5"/></svg>'
};

function useLabel() {
  const d = inv.heldDef();
  if (!d) return 'USE';
  const T = G.tools;
  const k = d.tool || d.cat;
  if (k === 'hook') return T && T.hook.state !== 'idle' ? 'REEL' : (G.hookCharge > 0 ? 'RELEASE' : 'THROW');
  if (k === 'rod') return T && T.fish.state === 'fight' ? 'REEL' : T && T.fish.state !== 'idle' ? 'PULL' : 'CAST';
  if (k === 'spear') return 'STRIKE';
  if (k === 'axe') return 'CHOP';
  if (k === 'hammer') return 'BUILD';
  if (k === 'cup') return 'SCOOP';
  if (k === 'bait') return 'TOSS';
  if (k === 'spyglass') return 'LOOK';
  if (d.cat === 'place') return 'PLACE';
  if (d.cat === 'food') return d.drink ? 'DRINK' : d.heal ? 'APPLY' : 'EAT';
  if (d.cat === 'equip') return 'WEAR';
  if (d.id === 'bottle' || d.id === 'treasure') return 'OPEN';
  return 'USE';
}

export const touch = {
  init(root, ui) {
    const T = input.touch;
    this.ui = ui;
    // The layer sits *below* the HUD so hotbar slots and other interactive HUD
    // bits stay tappable; everything else on the HUD ignores pointers.
    const wrap = document.createElement('div'); wrap.className = 'touch'; root.insertBefore(wrap, root.firstChild);
    this.wrap = wrap;
    const zone = document.createElement('div'); zone.className = 'zone'; wrap.appendChild(zone);
    const stick = document.createElement('div'); stick.className = 'stick rest'; const knob = document.createElement('div'); knob.className = 'knob'; stick.appendChild(knob); wrap.appendChild(stick);
    this.stick = stick;
    const looks = new Map();
    let sid = null, sx = 0, sy = 0;
    const isStickSide = (e) => e.clientX < window.innerWidth * (window.innerHeight > window.innerWidth ? 0.5 : 0.42);
    zone.addEventListener('pointerdown', (e) => {
      if (G.menuOpen) return;
      e.preventDefault();
      try { zone.setPointerCapture(e.pointerId); } catch (er) { /* ignore */ }
      if (sid === null && isStickSide(e)) {
        sid = e.pointerId; sx = e.clientX; sy = e.clientY;
        stick.classList.remove('rest'); stick.classList.add('live');
        stick.style.left = sx + 'px'; stick.style.top = sy + 'px'; stick.style.bottom = 'auto';
      } else looks.set(e.pointerId, [e.clientX, e.clientY]);
    });
    zone.addEventListener('pointermove', (e) => {
      if (e.pointerId === sid) {
        const R = stick.offsetWidth / 2; let dx = e.clientX - sx, dy = e.clientY - sy; const l = Math.hypot(dx, dy);
        if (l > R) { dx *= R / l; dy *= R / l; }
        knob.style.transform = `translate(${dx}px, ${dy}px)`;
        T.mx = dx / R; T.my = -dy / R;
        T.held.sprint = l > R * 1.3 && dy < 0;
        stick.classList.toggle('sprint', T.held.sprint);
        return;
      }
      const p = looks.get(e.pointerId); if (!p) return;
      this.look(e.clientX - p[0], e.clientY - p[1]);
      p[0] = e.clientX; p[1] = e.clientY;
    });
    const end = (e) => {
      if (e.pointerId === sid) {
        sid = null; T.mx = 0; T.my = 0; T.held.sprint = false;
        stick.classList.add('rest'); stick.classList.remove('live', 'sprint'); stick.style.left = ''; stick.style.top = ''; stick.style.bottom = ''; knob.style.transform = '';
      }
      looks.delete(e.pointerId);
    };
    zone.addEventListener('pointerup', end); zone.addEventListener('pointercancel', end); zone.addEventListener('lostpointercapture', end);

    // ----- buttons -----
    const btns = {};
    const btn = (cls, html, action, opts = {}) => {
      const b = document.createElement('div'); b.className = 'tb ' + cls; b.innerHTML = html;
      wrap.appendChild(b);
      let lp = null;
      b.addEventListener('pointerdown', (e) => {
        e.stopPropagation(); e.preventDefault();
        try { b.setPointerCapture(e.pointerId); } catch (er) { /* ignore */ }
        b.classList.add('on');
        if (navigator.vibrate && opts.buzz) try { navigator.vibrate(8); } catch (er) { /* ignore */ }
        if (opts.tap) { opts.tap(); return; }
        T.held[action] = true; T.pressed[action] = true;
        if (opts.look) lp = [e.clientX, e.clientY];
      });
      b.addEventListener('pointermove', (e) => {
        if (!lp) return; // main button doubles as a look pad while held
        this.look(e.clientX - lp[0], e.clientY - lp[1]); lp[0] = e.clientX; lp[1] = e.clientY;
      });
      const up = () => { b.classList.remove('on'); lp = null; if (opts.tap) return; if (T.held[action]) T.released[action] = true; T.held[action] = false; };
      b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('lostpointercapture', up);
      return b;
    };
    btns.use = btn('use', '<img alt=""><span>USE</span>', 'use', { look: true, buzz: true });
    btns.jump = btn('jump', ICO.jump + '<span>JUMP</span>', 'jump');
    btns.dive = btn('dive', ICO.dive + '<span>DIVE</span>', 'dive');
    btns.rot = btn('rot', ICO.rot + '<span>ROTATE</span>', 'rotate');
    btns.alt = btn('alt', ICO.alt + '<span>PIECES</span>', 'alt');
    btns.act = btn('act', ICO.hand + '<span>Interact</span>', 'interact', { buzz: true });
    const menuBtn = (cls, ico, fn) => btn('mb ' + cls, ico, null, { tap: fn });
    btns.pause = menuBtn('m-pause', ICO.pause, () => { if (!ui.screen) ui.open('pause'); });
    btns.bag = menuBtn('m-bag', ICO.bag, () => ui.toggleInv());
    btns.log = menuBtn('m-log', ICO.log, () => { if (!ui.screen) ui.open('journal'); });
    this.btns = btns;
    this.cache = {};
  },
  look(dx, dy) {
    const T = input.touch;
    // scale by screen size so a thumb swipe turns the same amount on any phone
    const k = 0.0062 * Math.min(1.35, Math.max(0.8, 700 / Math.max(320, Math.min(window.innerWidth, window.innerHeight * 2))));
    T.lookX += dx * k; T.lookY += dy * k;
  },
  set(key, show, label, icon) {
    const b = this.btns[key]; const c = this.cache[key] || (this.cache[key] = {});
    if (c.show !== show) { b.classList.toggle('off', !show); c.show = show; }
    if (label !== undefined && c.label !== label) { b.querySelector('span').textContent = label; c.label = label; }
    if (icon !== undefined && c.icon !== icon) { const im = b.querySelector('img'); if (im) { im.src = icon || ''; im.style.display = icon ? '' : 'none'; } c.icon = icon; }
  },
  update() {
    if (!this.wrap || this.wrap.style.display === 'none') return;
    const p = G.player; if (!p) return;
    const d = inv.heldDef();
    const kind = d ? d.tool || d.cat : null;
    const swim = p.mode === 'swim';
    this.set('use', true, useLabel(), d ? ICON[d.id] : '');
    this.set('jump', true, p.canClimb && swim ? 'CLIMB' : swim ? 'UP' : 'JUMP');
    this.set('dive', swim);
    const hasAlt = G.altPrompt && G.altPrompt.key === 'rotate';
    const rot = kind === 'hammer' || (d && d.cat === 'place') || hasAlt;
    this.set('rot', !!rot, hasAlt && kind !== 'hammer' && !(d && d.cat === 'place') ? G.altPrompt.text : 'ROTATE');
    this.set('alt', kind === 'hammer' || kind === 'spyglass', kind === 'spyglass' ? 'ZOOM' : 'PIECES');
    const pr = G.prompt && G.prompt.key === 'interact' ? G.prompt.text : null;
    this.set('act', !!pr, pr || '');
    this.btns.act.classList.toggle('hold', !!(G.prompt && G.prompt.hold));
    this.btns.use.classList.toggle('charging', G.hookCharge > 0);
  },
  setVisible(v) { if (this.wrap) this.wrap.style.display = v ? '' : 'none'; }
};
