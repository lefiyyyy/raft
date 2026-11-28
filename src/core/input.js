// Keyboard / mouse / pointer-lock input. Uses physical key codes (event.code) so
// AZERTY & other layouts get the same physical layout; labels are localized via
// the Keyboard Map API when available.
import { G } from './ctx.js';

const GAME_KEYS = new Set(['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyE', 'KeyQ', 'KeyR', 'KeyX', 'KeyC', 'KeyF', 'KeyI', 'KeyJ', 'KeyP', 'KeyM', 'ShiftLeft', 'ShiftRight', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0', 'Backquote']);

export const ACTIONS = {
  forward: ['KeyW', 'ArrowUp'],
  back: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  jump: ['Space'],
  sprint: ['ShiftLeft', 'ShiftRight'],
  dive: ['KeyC'],
  interact: ['KeyE'],
  inventory: ['Tab', 'KeyI'],
  journal: ['KeyJ'],
  rotate: ['KeyR'],
  remove: ['KeyX'],
  drop: ['KeyQ'],
  pause: ['KeyP'],
  eat: ['KeyF']
};

const labels = {};

export const input = {
  keys: new Set(),
  pressed: new Set(),
  released: new Set(),
  btn: [false, false, false],
  btnPressed: [false, false, false],
  btnReleased: [false, false, false],
  dx: 0, dy: 0, wheel: 0,
  locked: false,
  wantLock: false,
  canvas: null,
  // Touch layer writes here (see ui/touch.js)
  touch: { mx: 0, my: 0, lookX: 0, lookY: 0, held: {}, pressed: {}, released: {} },

  init(canvas) {
    this.canvas = canvas;
    window.addEventListener('keydown', (e) => {
      if (GAME_KEYS.has(e.code) && !(e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT'))) e.preventDefault();
      if (e.repeat) return;
      if (!this.keys.has(e.code)) this.pressed.add(e.code);
      this.keys.add(e.code);
    }, { passive: false });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      this.released.add(e.code);
    });
    window.addEventListener('blur', () => { this.keys.clear(); this.btn = [false, false, false]; });
    canvas.addEventListener('mousedown', (e) => {
      if (this.wantLock && !this.locked && !this.noLock && !G.isTouch) { this.lock(); return; } // this click only captures the mouse
      if (e.button < 3) { this.btn[e.button] = true; this.btnPressed[e.button] = true; }
    });
    window.addEventListener('mouseup', (e) => {
      if (e.button < 3) { if (this.btn[e.button]) this.btnReleased[e.button] = true; this.btn[e.button] = false; }
    });
    window.addEventListener('mousemove', (e) => {
      if (this.locked || (this.noLock && this.wantLock && !G.menuOpen)) { this.dx += e.movementX || 0; this.dy += e.movementY || 0; }
      const r = canvas.getBoundingClientRect();
      this.mx = (e.clientX - r.left) / r.width; this.my = (e.clientY - r.top) / r.height; this.inside = true;
    });
    document.addEventListener('mouseleave', () => { this.inside = false; });
    canvas.addEventListener('wheel', (e) => { this.wheel += Math.sign(e.deltaY); e.preventDefault(); }, { passive: false });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('contextmenu', (e) => { if (G.started) e.preventDefault(); });
    document.addEventListener('pointerlockchange', () => {
      const was = this.locked;
      this.locked = document.pointerLockElement === canvas;
      if (this.locked) { this.noLock = false; this.lockFails = 0; }
      if (was && !this.locked) { this.btn = [false, false, false]; G.bus.emit('lock:lost'); }
      if (this.locked) G.bus.emit('lock:gained');
    });
    document.addEventListener('pointerlockerror', () => {
      // Some frames refuse mouse capture. Retry on the next clicks; after
      // repeated refusals fall back to free mouse-look (+ arrow keys to turn).
      if (this.locked) return;
      this.lockFails = (this.lockFails || 0) + 1;
      if (this.lockFails >= 3 && !this.noLock) { this.noLock = true; G.bus.emit('lock:error'); }
    });
    if (!canvas.requestPointerLock) { this.noLock = true; }
    this.loadLabels();
  },

  lock() {
    if (G.isTouch || this.locked || this.noLock) return;
    const plain = () => { try { const p = this.canvas.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* ignore */ } };
    if (this.noUnadjusted) { plain(); return; }
    try {
      const p = this.canvas.requestPointerLock({ unadjustedMovement: true });
      if (p && p.catch) p.catch(() => { this.noUnadjusted = true; this.lockFails = Math.max(0, (this.lockFails || 0) - 1); plain(); });
    } catch (e) { this.noUnadjusted = true; plain(); }
  },
  unlock() { if (document.pointerLockElement) document.exitPointerLock(); },

  down(action) {
    const codes = ACTIONS[action];
    if (codes) for (const c of codes) if (this.keys.has(c)) return true;
    return !!this.touch.held[action];
  },
  hit(action) {
    const codes = ACTIONS[action];
    if (codes) for (const c of codes) if (this.pressed.has(c)) return true;
    return !!this.touch.pressed[action];
  },
  up(action) {
    const codes = ACTIONS[action];
    if (codes) for (const c of codes) if (this.released.has(c)) return true;
    return !!this.touch.released[action];
  },
  // Primary (use) and secondary (alt) buttons merge mouse + touch.
  useDown() { return this.btn[0] || !!this.touch.held.use; },
  useHit() { return this.btnPressed[0] || !!this.touch.pressed.use; },
  useUp() { return this.btnReleased[0] || !!this.touch.released.use; },
  altDown() { return this.btn[2] || !!this.touch.held.alt; },
  altHit() { return this.btnPressed[2] || !!this.touch.pressed.alt; },
  altUp() { return this.btnReleased[2] || !!this.touch.released.alt; },

  moveAxis() {
    let x = 0, y = 0;
    if (this.down('forward')) y += 1;
    if (this.down('back')) y -= 1;
    if (this.noLock) { if (this.keys.has('KeyD')) x += 1; if (this.keys.has('KeyA')) x -= 1; }
    else { if (this.down('right')) x += 1; if (this.down('left')) x -= 1; }
    x += this.touch.mx; y += this.touch.my;
    const l = Math.hypot(x, y);
    if (l > 1) { x /= l; y /= l; }
    return { x, y };
  },

  lookDelta() {
    const s = G.settings.sensitivity;
    const out = { x: this.dx * 0.0021 * s + this.touch.lookX * s, y: this.dy * 0.0021 * s * (G.settings.invertY ? -1 : 1) + this.touch.lookY * s * (G.settings.invertY ? -1 : 1) };
    if (this.noLock && !G.menuOpen) { // fallback turning with arrow keys
      const dt = Math.min(0.05, G.dt || 0.016);
      if (this.keys.has('ArrowLeft')) out.x -= 2.4 * dt; if (this.keys.has('ArrowRight')) out.x += 2.4 * dt;
    }
    return out;
  },

  digitPressed() {
    for (let i = 1; i <= 9; i++) if (this.pressed.has('Digit' + i)) return i - 1;
    if (this.pressed.has('Digit0')) return 9;
    return -1;
  },

  endFrame() {
    this.pressed.clear(); this.released.clear();
    this.btnPressed = [false, false, false]; this.btnReleased = [false, false, false];
    this.dx = 0; this.dy = 0; this.wheel = 0;
    this.touch.lookX = 0; this.touch.lookY = 0;
    this.touch.pressed = {}; this.touch.released = {};
  },

  async loadLabels() {
    try {
      if (navigator.keyboard && navigator.keyboard.getLayoutMap) {
        const map = await navigator.keyboard.getLayoutMap();
        map.forEach((v, k) => { labels[k] = v.toUpperCase(); });
        G.bus.emit('labels');
      }
    } catch (e) { /* not supported (Safari/Firefox) */ }
  },

  keyLabel(action) {
    if (action === 'use') return G.isTouch ? 'USE' : 'LMB';
    if (action === 'alt') return G.isTouch ? 'ALT' : 'RMB';
    if (G.isTouch) { const t = { interact: '✋', jump: 'JUMP', dive: 'DIVE', inventory: 'BAG', rotate: 'ROTATE', journal: 'LOG', pause: 'II', sprint: 'PUSH STICK' }; if (t[action]) return t[action]; }
    const code = (ACTIONS[action] || [action])[0];
    if (labels[code]) return labels[code];
    if (code.startsWith('Key')) return code.slice(3);
    if (code.startsWith('Digit')) return code.slice(5);
    if (code.startsWith('Shift')) return 'SHIFT';
    if (code === 'Space') return 'SPACE';
    return code.toUpperCase();
  }
};
