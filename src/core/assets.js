// Texture loading + PBR material library + procedural canvas textures.
import * as THREE from 'three';
import { patchUnderwater, U } from './shared.js';
import { mulberry32 } from './util.js';

const PBR = ['planks', 'wood', 'bark', 'thatch', 'rope', 'metal', 'rust', 'sand', 'rock', 'fabric'];
export const TEX = {};
export const MAT = {};
let maxAniso = 8;

export async function loadTextures(renderer, onProgress) {
  maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const loader = new THREE.TextureLoader();
  const list = [];
  for (const n of PBR) for (const s of ['c', 'n', 'orm']) list.push([n + '_' + s, 'tex/' + n + '_' + s + '.jpg']);
  list.push(['water_n', 'tex/water_n.jpg'], ['foam', 'tex/foam.jpg'], ['noise', 'tex/noise.png']);
  let done = 0;
  await Promise.all(list.map(([key, url]) => new Promise((resolve) => {
    loader.load(url, (t) => {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = maxAniso;
      if (key.endsWith('_c')) t.colorSpace = THREE.SRGBColorSpace;
      TEX[key] = t; done++; onProgress && onProgress(done / list.length); resolve();
    }, undefined, () => { console.warn('tex fail', url); done++; resolve(); });
  })));
  U.uNoise.value = TEX.noise;
  buildMaterials();
}

function rep(t, r) {
  if (!t) return null;
  if (!r) return t;
  const c = t.clone(); c.repeat.set(r[0], r[1]); c.needsUpdate = true; return c;
}

export function pbr(name, o = {}) {
  const r = o.repeat;
  const m = new THREE.MeshStandardMaterial({
    map: rep(TEX[name + '_c'], r),
    normalMap: rep(TEX[name + '_n'], r),
    roughnessMap: rep(TEX[name + '_orm'], r),
    metalnessMap: o.metal ? rep(TEX[name + '_orm'], r) : null,
    aoMap: o.ao === false ? null : rep(TEX[name + '_orm'], r),
    color: o.color !== undefined ? new THREE.Color(o.color) : new THREE.Color(1, 1, 1),
    roughness: o.roughness !== undefined ? o.roughness : 1,
    metalness: o.metal ? (o.metalness !== undefined ? o.metalness : 1) : 0,
    side: o.side || THREE.FrontSide
  });
  if (m.normalMap) m.normalScale.set(o.normalScale || 1, o.normalScale || 1);
  m.aoMapIntensity = 0.8;
  if (o.emissive) { m.emissive = new THREE.Color(o.emissive); m.emissiveIntensity = o.emissiveIntensity || 1; }
  return patchUnderwater(m, { key: name + (o.key || '') });
}

export function plain(color, o = {}) {
  const m = new THREE.MeshStandardMaterial({
    color: new THREE.Color(color), roughness: o.roughness !== undefined ? o.roughness : 0.6, metalness: o.metalness || 0,
    side: o.side || THREE.FrontSide, transparent: !!o.transparent, opacity: o.opacity !== undefined ? o.opacity : 1,
    map: o.map || null, alphaTest: o.alphaTest || 0, emissive: new THREE.Color(o.emissive || 0), emissiveIntensity: o.emissiveIntensity || 1,
    emissiveMap: o.emissiveMap || null, vertexColors: !!o.vertexColors, flatShading: !!o.flat
  });
  if (o.depthWrite === false) m.depthWrite = false;
  return patchUnderwater(m, { key: 'p' + (o.key || ''), caustics: o.caustics });
}

function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = maxAniso;
  return t;
}

// ---------- procedural textures ----------
function palmLeafTex() {
  return canvasTex(256, 512, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    const rnd = mulberry32(42);
    const cx = w / 2;
    for (let y = 18; y < h - 10; y += 7) {
      const t = y / h;
      const len = (w * 0.47) * Math.sin(Math.min(1, t * 1.15) * Math.PI) * (0.85 + rnd() * 0.25);
      for (const side of [-1, 1]) {
        const ang = side * (0.95 + rnd() * 0.25);
        const ex = cx + Math.sin(ang) * len, ey = y + Math.cos(ang) * len * 0.5 + 14 * t;
        const grad = g.createLinearGradient(cx, y, ex, ey);
        const base = `hsl(${88 + rnd() * 18}, ${45 + rnd() * 15}%, ${24 + rnd() * 8}%)`;
        const tip = `hsl(${62 + rnd() * 14}, ${45 + rnd() * 15}%, ${36 + rnd() * 12}%)`;
        grad.addColorStop(0, base); grad.addColorStop(1, tip);
        g.strokeStyle = grad; g.lineCap = 'round';
        g.lineWidth = 6.5 - 3 * t + rnd() * 1.5;
        g.beginPath(); g.moveTo(cx, y);
        g.quadraticCurveTo(cx + Math.sin(ang) * len * 0.55, y + 4, ex, ey); g.stroke();
        // midrib highlight
        g.strokeStyle = 'rgba(220,235,160,0.25)'; g.lineWidth = 1;
        g.beginPath(); g.moveTo(cx, y); g.quadraticCurveTo(cx + Math.sin(ang) * len * 0.55, y + 4, ex, ey); g.stroke();
      }
    }
    g.strokeStyle = '#a99a55'; g.lineWidth = 7; g.beginPath(); g.moveTo(cx, 0); g.lineTo(cx, h); g.stroke();
    g.strokeStyle = '#d8cf8a'; g.lineWidth = 2; g.beginPath(); g.moveTo(cx - 1, 0); g.lineTo(cx - 1, h); g.stroke();
  });
}

function netTex() {
  return canvasTex(256, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.strokeStyle = '#d9cfae'; g.lineWidth = 4;
    const n = 6;
    for (let i = 0; i <= n; i++) {
      g.beginPath(); g.moveTo(0, i * h / n); g.lineTo(w, i * h / n + h / n / 2); g.stroke();
      g.beginPath(); g.moveTo(i * w / n, 0); g.lineTo(i * w / n - w / n / 2, h); g.stroke();
    }
  });
}

// Shark skin: u = along body (0 snout -> 1 tail), v = around (0 top -> .5 belly -> 1 top)
function sharkTex(emissive) {
  return canvasTex(1024, 512, (g, w, h) => {
    const rnd = mulberry32(emissive ? 99 : 7);
    if (!emissive) {
      // countershading with irregular boundary
      for (let x = 0; x < w; x++) {
        const u = x / w;
        const bound = 0.3 + 0.03 * Math.sin(u * 40) + 0.02 * Math.sin(u * 97 + 1) + (u < 0.12 ? 0.06 : 0);
        const grad = g.createLinearGradient(0, 0, 0, h);
        grad.addColorStop(0, '#3e4a52');
        grad.addColorStop(Math.max(0.01, bound - 0.06), '#55626a');
        grad.addColorStop(bound, '#8b969b');
        grad.addColorStop(bound + 0.025, '#e9e7e1');
        grad.addColorStop(1 - bound - 0.025, '#e9e7e1');
        grad.addColorStop(1 - bound, '#8b969b');
        grad.addColorStop(Math.min(0.99, 1 - bound + 0.06), '#55626a');
        grad.addColorStop(1, '#3e4a52');
        g.fillStyle = grad; g.fillRect(x, 0, 1, h);
      }
      // mottling
      for (let i = 0; i < 2600; i++) {
        const x = rnd() * w, y = rnd() * h;
        g.fillStyle = `rgba(${rnd() < 0.5 ? '20,28,34' : '120,130,136'},${0.05 + rnd() * 0.08})`;
        g.beginPath(); g.ellipse(x, y, 2 + rnd() * 8, 1 + rnd() * 3, 0, 0, 6.283); g.fill();
      }
      // gill slits (both sides at v ~ .25 and .75)
      g.strokeStyle = 'rgba(25,30,34,0.85)'; g.lineWidth = 3;
      for (const vy of [0.31, 0.69]) for (let i = 0; i < 5; i++) {
        const x = w * (0.2 + i * 0.022);
        g.beginPath(); g.moveTo(x, h * (vy - 0.07)); g.quadraticCurveTo(x - 6, h * vy, x, h * (vy + 0.07)); g.stroke();
      }
      // mouth line
      g.strokeStyle = 'rgba(30,20,22,0.9)'; g.lineWidth = 4;
      for (const vy of [0.43, 0.57]) { g.beginPath(); g.moveTo(w * 0.015, h * 0.5); g.quadraticCurveTo(w * 0.07, h * vy, w * 0.13, h * (vy + (vy < 0.5 ? -0.05 : 0.05))); g.stroke(); }
      // old scars
      for (let i = 0; i < 14; i++) {
        const x = w * (0.15 + rnd() * 0.6), y = h * (0.05 + rnd() * 0.25) + (rnd() < 0.5 ? h * 0.65 : 0);
        g.strokeStyle = `rgba(200,205,200,${0.35 + rnd() * 0.3})`; g.lineWidth = 1.5 + rnd() * 2;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + 30 + rnd() * 60, y + (rnd() - 0.5) * 30); g.stroke();
      }
    } else {
      g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
      // bioluminescent scar lines + spots along flanks
      g.shadowBlur = 12; g.shadowColor = '#3ff';
      for (let i = 0; i < 22; i++) {
        const x = w * (0.12 + rnd() * 0.7), y = h * (0.08 + rnd() * 0.22) + (rnd() < 0.5 ? h * 0.62 : 0);
        g.strokeStyle = `rgba(80,255,230,${0.5 + rnd() * 0.5})`; g.lineWidth = 2 + rnd() * 3;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + 25 + rnd() * 70, y + (rnd() - 0.5) * 34); g.stroke();
      }
      for (let i = 0; i < 90; i++) {
        const x = w * (0.1 + rnd() * 0.8), y = h * (0.2 + rnd() * 0.12) + (rnd() < 0.5 ? h * 0.48 : 0);
        g.fillStyle = `rgba(90,255,220,${0.4 + rnd() * 0.6})`;
        g.beginPath(); g.arc(x, y, 1.5 + rnd() * 2.5, 0, 6.283); g.fill();
      }
    }
  });
}

function fishTex(c1, c2, stripe) {
  return canvasTex(256, 128, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, c1); gr.addColorStop(0.45, c2); gr.addColorStop(0.55, '#e8eef0'); gr.addColorStop(1, c1);
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    if (stripe) {
      g.strokeStyle = stripe; g.lineWidth = 3;
      for (let i = 0; i < 14; i++) { const x = 20 + i * 16; g.beginPath(); g.moveTo(x, 4); g.quadraticCurveTo(x + 8, h * 0.2, x, h * 0.38); g.stroke(); g.beginPath(); g.moveTo(x, h - 4); g.quadraticCurveTo(x + 8, h * 0.8, x, h * 0.62); g.stroke(); }
    }
    g.fillStyle = 'rgba(255,255,255,0.15)';
    for (let i = 0; i < 300; i++) g.fillRect(Math.random() * w, Math.random() * h, 2, 1);
  });
}

function paperTex() {
  return canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#e3d3a8'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(80,60,30,0.5)'; g.lineWidth = 2;
    for (let y = 18; y < h; y += 12) { g.beginPath(); g.moveTo(12, y); g.lineTo(w - 12 - Math.random() * 30, y); g.stroke(); }
  });
}

function flareTex(kind) {
  return canvasTex(128, 128, (g, w, h) => {
    const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    if (kind === 0) { gr.addColorStop(0, 'rgba(255,250,235,1)'); gr.addColorStop(0.12, 'rgba(255,235,200,0.85)'); gr.addColorStop(0.4, 'rgba(255,190,120,0.15)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); }
    else if (kind === 1) { gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.7, 'rgba(120,200,255,0.0)'); gr.addColorStop(0.85, 'rgba(160,220,255,0.35)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); }
    else { gr.addColorStop(0, 'rgba(255,220,180,0.5)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); }
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
}

function buildMaterials() {
  MAT.planks = pbr('planks', { repeat: [1, 1] });
  MAT.plank = pbr('planks', { repeat: [0.5, 0.25] });
  MAT.wood = pbr('wood', { repeat: [1, 1] });
  MAT.woodDark = pbr('wood', { repeat: [1, 1], color: 0x8a7462, key: 'dark' });
  MAT.log = pbr('bark', { repeat: [1, 2] });
  MAT.bark = pbr('bark', { repeat: [1, 3] });
  MAT.thatch = pbr('thatch', { repeat: [1, 1], side: THREE.DoubleSide });
  MAT.rope = pbr('rope', { repeat: [1, 4] });
  MAT.metal = pbr('metal', { metal: true, repeat: [1, 1] });
  MAT.rust = pbr('rust', { repeat: [1, 1] });
  MAT.sand = pbr('sand', { repeat: [8, 8] });
  MAT.rock = pbr('rock', { repeat: [1, 1] });
  MAT.fabric = pbr('fabric', { repeat: [2, 2], color: 0xe8dcc0, side: THREE.DoubleSide });
  MAT.canvas = pbr('fabric', { repeat: [3, 3], color: 0xf0e6cc, side: THREE.DoubleSide, key: 'c' });
  MAT.plasticBlue = plain(0x2f78b8, { roughness: 0.38 });
  MAT.plasticWhite = plain(0xe6e9e6, { roughness: 0.42 });
  MAT.plasticOrange = plain(0xe0662a, { roughness: 0.4 });
  MAT.plasticRed = plain(0xb83228, { roughness: 0.4 });
  MAT.hookHead = plain(0xe0662a, { roughness: 0.4, key: 'hookhead' });
  MAT.flag = new THREE.MeshStandardMaterial({ color: 0xc8462c, side: THREE.DoubleSide, roughness: 0.8 });
  MAT.plasticYellow = plain(0xe2b62e, { roughness: 0.42 });
  MAT.plasticGreen = plain(0x3e8a55, { roughness: 0.45 });
  MAT.plasticDark = plain(0x232629, { roughness: 0.5 });
  MAT.barrelBlue = plain(0x1f5fa6, { roughness: 0.35 });
  MAT.glass = plain(0x9fd6c8, { roughness: 0.05, transparent: true, opacity: 0.45, depthWrite: false, key: 'g' });
  MAT.brass = plain(0xb08a3e, { roughness: 0.35, metalness: 1 });
  MAT.iron = plain(0x6b6f72, { roughness: 0.45, metalness: 1 });
  MAT.darkIron = plain(0x2b2d30, { roughness: 0.55, metalness: 0.9 });
  MAT.paper = plain(0xffffff, { map: paperTex(), roughness: 0.9, key: 'paper' });
  MAT.leaf = plain(0xffffff, { map: palmLeafTex(), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.75, key: 'leaf' });
  MAT.net = plain(0xffffff, { map: netTex(), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.9, key: 'net' });
  MAT.coconut = plain(0x5a3d22, { roughness: 0.95 });
  MAT.coconutGreen = plain(0x5f7a2a, { roughness: 0.7 });
  MAT.grassy = plain(0x55732f, { roughness: 0.9 });
  MAT.clay = plain(0x8a6a55, { roughness: 0.95 });
  MAT.seaweed = plain(0x3b5d22, { roughness: 0.7, side: THREE.DoubleSide });
  MAT.mango = plain(0xe39b2a, { roughness: 0.55 });
  MAT.potato = plain(0xa98457, { roughness: 0.9 });
  MAT.meatRaw = plain(0xc97a72, { roughness: 0.55 });
  MAT.meatCooked = plain(0x7a4325, { roughness: 0.7 });
  MAT.fire = new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
  MAT.ember = plain(0x2a1a10, { emissive: 0xff5a1a, emissiveIntensity: 1.6, roughness: 0.9 });
  MAT.lamp = new THREE.MeshBasicMaterial({ color: new THREE.Color(4.0, 2.6, 1.2) });
  MAT.beacon = new THREE.MeshBasicMaterial({ color: new THREE.Color(8, 1.2, 0.6) });
  MAT.white = plain(0xf2efe6, { roughness: 0.5 });
  MAT.black = plain(0x111111, { roughness: 0.3 });
  MAT.toothWhite = plain(0xf4efe2, { roughness: 0.35 });
  MAT.eye = plain(0x050505, { roughness: 0.05, metalness: 0.2 });
  MAT.redGlow = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 0.4, 0.2) });
  const sk = sharkTex(false), se = sharkTex(true);
  MAT.shark = new THREE.MeshStandardMaterial({ map: sk, roughness: 0.55, metalness: 0.0, emissiveMap: se, emissive: new THREE.Color(0, 0, 0) });
  MAT.sharkTex = sk; MAT.sharkEmissive = se;
  MAT.fishPomfret = plain(0xffffff, { map: fishTex('#7d8f99', '#b9c8cf', null), roughness: 0.35, key: 'f1' });
  MAT.fishMackerel = plain(0xffffff, { map: fishTex('#1f4c5a', '#3f7f86', '#132a30'), roughness: 0.35, key: 'f2' });
  MAT.fishTuna = plain(0xffffff, { map: fishTex('#1c2c4a', '#4a5f7e', null), roughness: 0.3, key: 'f3' });
  MAT.fishGlimmer = plain(0xffffff, { map: fishTex('#2bb7c9', '#a8fff0', '#ffffff'), roughness: 0.2, emissive: 0x1a8f90, emissiveIntensity: 0.9, key: 'f4' });
  MAT.fishCooked = plain(0x8a5a33, { roughness: 0.6 });
  MAT.flare = [flareTex(0), flareTex(1), flareTex(2)];
}
