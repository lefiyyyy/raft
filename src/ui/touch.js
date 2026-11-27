// On-screen controls for phones / tablets (enabled from CrazyGames system info).
import { G } from '../core/ctx.js';
import { input } from '../core/input.js';

export const touch = {
  init(root, ui) {
    const T = input.touch;
    const wrap = document.createElement('div'); wrap.className = 'touch'; root.insertBefore(wrap, ui.overlay);
    this.wrap = wrap;
    const zoneL = document.createElement('div'); zoneL.className = 'zone'; Object.assign(zoneL.style, { left: 0, top: '20%', width: '40%', bottom: 0 });
    const zoneR = document.createElement('div'); zoneR.className = 'zone'; Object.assign(zoneR.style, { left: '40%', top: 0, right: 0, bottom: 0 });
    wrap.appendChild(zoneL); wrap.appendChild(zoneR);
    const stick = document.createElement('div'); stick.className = 'stick hidden'; const knob = document.createElement('div'); knob.className = 'knob'; stick.appendChild(knob); wrap.appendChild(stick);
    let sid = null, sx = 0, sy = 0;
    zoneL.addEventListener('pointerdown', (e) => { if (G.menuOpen) return; sid = e.pointerId; sx = e.clientX; sy = e.clientY; stick.classList.remove('hidden'); stick.style.left = (sx - stick.offsetWidth / 2) + 'px'; stick.style.top = (sy - stick.offsetHeight / 2) + 'px'; zoneL.setPointerCapture(e.pointerId); });
    zoneL.addEventListener('pointermove', (e) => {
      if (e.pointerId !== sid) return;
      const R = stick.offsetWidth / 2; let dx = e.clientX - sx, dy = e.clientY - sy; const l = Math.hypot(dx, dy);
      if (l > R) { dx *= R / l; dy *= R / l; }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      T.mx = dx / R; T.my = -dy / R;
      T.held.sprint = l > R * 1.25;
    });
    const endStick = (e) => { if (e.pointerId !== sid) return; sid = null; T.mx = 0; T.my = 0; T.held.sprint = false; stick.classList.add('hidden'); knob.style.transform = ''; };
    zoneL.addEventListener('pointerup', endStick); zoneL.addEventListener('pointercancel', endStick);
    const looks = new Map();
    zoneR.addEventListener('pointerdown', (e) => { looks.set(e.pointerId, [e.clientX, e.clientY]); zoneR.setPointerCapture(e.pointerId); });
    zoneR.addEventListener('pointermove', (e) => {
      const p = looks.get(e.pointerId); if (!p) return;
      T.lookX += (e.clientX - p[0]) * 0.0055; T.lookY += (e.clientY - p[1]) * 0.0055;
      p[0] = e.clientX; p[1] = e.clientY;
    });
    const endLook = (e) => looks.delete(e.pointerId);
    zoneR.addEventListener('pointerup', endLook); zoneR.addEventListener('pointercancel', endLook);
    const btn = (label, action, style, big = false, toggle = null) => {
      const b = document.createElement('div'); b.className = 'tb' + (big ? ' big' : ''); b.textContent = label;
      Object.assign(b.style, style); wrap.appendChild(b);
      b.addEventListener('pointerdown', (e) => { e.stopPropagation(); if (toggle) { toggle(); return; } T.held[action] = true; T.pressed[action] = true; b.classList.add('on'); b.setPointerCapture(e.pointerId); });
      const up = () => { if (toggle) return; if (T.held[action]) T.released[action] = true; T.held[action] = false; b.classList.remove('on'); };
      b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up);
      return b;
    };
    btn('USE', 'use', { right: '2.2rem', bottom: '9.5rem' }, true);
    btn('JUMP', 'jump', { right: '9.4rem', bottom: '6.5rem' });
    btn('E', 'interact', { right: '9.8rem', bottom: '12.4rem' });
    btn('ALT', 'alt', { right: '3rem', bottom: '17.2rem' });
    btn('DIVE', 'dive', { right: '15.2rem', bottom: '4.6rem' });
    btn('R', 'rotate', { right: '15.6rem', bottom: '10.4rem' });
    btn('BAG', null, { left: '1.2rem', top: '1rem' }, false, () => ui.toggleInv());
    btn('II', null, { left: '6.4rem', top: '1rem' }, false, () => { if (!ui.screen) ui.open('pause'); });
    btn('LOG', null, { left: '11.6rem', top: '1rem' }, false, () => { if (!ui.screen) ui.open('journal'); });
  },
  setVisible(v) { if (this.wrap) this.wrap.style.display = v ? '' : 'none'; }
};
