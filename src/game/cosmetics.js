// Applies equipped cosmetics to the shared materials and draws sail / flag
// pattern textures. Also used by the shop preview (apply -> render -> restore).
import * as THREE from 'three';
import { MAT } from '../core/assets.js';
import { byId } from './shopdata.js';
import { profile } from './profile.js';

const texCache = {};

function patternTex(kind, c1, c2, w = 256, h = 256) {
  const key = kind + c1 + c2 + w;
  if (texCache[key]) return texCache[key];
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d');
  g.fillStyle = c1; g.fillRect(0, 0, w, h);
  if (kind === 'stripes') { g.fillStyle = c2; for (let i = 0; i < 6; i++) if (i % 2) g.fillRect(0, (i * h) / 6, w, h / 6); }
  else if (kind === 'gradient') { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, c1); gr.addColorStop(1, c2); g.fillStyle = gr; g.fillRect(0, 0, w, h); }
  else if (kind === 'emblem' || kind === 'waves') {
    g.strokeStyle = c2; g.lineWidth = w * 0.035; g.lineCap = 'round';
    const rows = kind === 'waves' ? 3 : 2;
    for (let r = 0; r < rows; r++) {
      const y = h * (kind === 'waves' ? 0.3 + r * 0.2 : 0.42 + r * 0.14);
      g.beginPath();
      for (let x = 0; x <= w; x += 4) { const yy = y + Math.sin((x / w) * Math.PI * 4) * h * 0.04; if (x === 0) g.moveTo(x, yy); else g.lineTo(x, yy); }
      g.stroke();
    }
    if (kind === 'emblem') { g.beginPath(); g.arc(w / 2, h * 0.26, w * 0.1, 0, Math.PI * 2); g.lineWidth = w * 0.025; g.stroke(); }
  } else if (kind === 'aurora') {
    for (let i = 0; i < 5; i++) {
      const gr = g.createLinearGradient(0, 0, w, h);
      gr.addColorStop(0, 'rgba(89,255,200,0)'); gr.addColorStop(0.5, i % 2 ? 'rgba(160,110,255,0.55)' : 'rgba(89,255,200,0.55)'); gr.addColorStop(1, 'rgba(89,255,200,0)');
      g.fillStyle = gr; g.beginPath();
      g.moveTo(0, h * (0.15 + i * 0.16));
      for (let x = 0; x <= w; x += 8) g.lineTo(x, h * (0.15 + i * 0.16) + Math.sin(x * 0.04 + i) * h * 0.06);
      g.lineTo(w, h * (0.25 + i * 0.16)); g.lineTo(0, h * (0.25 + i * 0.16)); g.fill();
    }
    g.fillStyle = 'rgba(255,255,255,0.8)'; for (let i = 0; i < 40; i++) g.fillRect(Math.random() * w, Math.random() * h, 1.5, 1.5);
  } else if (kind === 'check') { g.fillStyle = c2; const n = 6; for (let x = 0; x < n; x++) for (let y = 0; y < n; y++) if ((x + y) % 2) g.fillRect((x * w) / n, (y * h) / n, w / n, h / n); }
  else if (kind === 'fin') { g.fillStyle = c2; g.beginPath(); g.moveTo(w * 0.22, h * 0.78); g.quadraticCurveTo(w * 0.5, h * 0.5, w * 0.62, h * 0.18); g.quadraticCurveTo(w * 0.62, h * 0.55, w * 0.8, h * 0.78); g.closePath(); g.fill(); }
  else if (kind === 'star') {
    g.fillStyle = c2; g.beginPath();
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? w * 0.12 : w * 0.3; g.lineTo(w / 2 + Math.cos(a) * r, h / 2 + Math.sin(a) * r); }
    g.closePath(); g.fill();
  }
  // subtle weave & wear
  g.globalAlpha = 0.07; g.fillStyle = '#000';
  for (let y = 0; y < h; y += 3) g.fillRect(0, y, w, 1);
  g.globalAlpha = 1;
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  texCache[key] = t;
  return t;
}

const BASE = {};
function snapshot() {
  if (BASE.done) return;
  BASE.done = true;
  BASE.planks = { color: MAT.planks.color.clone(), metal: MAT.planks.metalness, rough: MAT.planks.roughness };
  BASE.canvasMap = MAT.canvas.map;
}

export const cosmetics = {
  applyItem(it) {
    snapshot();
    if (!it) return;
    if (it.slot === 'deck') {
      MAT.planks.color.setHex(it.color); MAT.planks.metalness = it.metal || 0; MAT.planks.roughness = it.rough || 1;
    } else if (it.slot === 'float') {
      MAT.barrelBlue.color.setHex(it.color); MAT.barrelBlue.metalness = it.metal || 0; MAT.barrelBlue.roughness = it.metal ? 0.22 : 0.35;
    } else if (it.slot === 'sail') {
      if (it.pattern === 'plain' && it.id === 'sail_canvas') { MAT.canvas.map = BASE.canvasMap; MAT.canvas.color.set(it.c1); }
      else { MAT.canvas.map = patternTex(it.pattern, it.c1, it.c2 || it.c1); MAT.canvas.color.set(0xffffff); }
      MAT.canvas.emissive.set(it.pattern === 'aurora' ? 0x0a3a30 : 0x000000);
    } else if (it.slot === 'hook') {
      MAT.hookHead.color.setHex(it.color); MAT.hookHead.metalness = it.metal || 0; MAT.hookHead.roughness = it.metal ? 0.25 : 0.4;
      MAT.hookHead.emissive.setHex(it.glow ? it.color : 0x000000); MAT.hookHead.emissiveIntensity = it.glow || 0;
    } else if (it.slot === 'flag') {
      MAT.flag.map = patternTex(it.pattern, it.c1, it.c2 || it.c1, 256, 128); MAT.flag.color.set(0xffffff); MAT.flag.needsUpdate = true;
    }
  },
  applyEquipped() {
    for (const slot of ['deck', 'float', 'sail', 'hook', 'flag']) this.applyItem(byId(profile.equipped(slot)));
    MAT.flag.needsUpdate = true; MAT.canvas.needsUpdate = true;
  },
  patternTex
};
