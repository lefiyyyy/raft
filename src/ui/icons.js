// Renders every item / build piece model into a small PNG icon at startup so
// the UI icons always match the 3D world.
import * as THREE from 'three';
import { ITEMS } from '../game/items.js';
import { itemModel, foundationParts, floorParts, wallParts, railingParts, pillarGeo, stairsGeo, windowParts, doorParts, roofGeo } from '../game/models.js';
import { MAT } from '../core/assets.js';
import { U } from '../core/shared.js';

export const ICON = {};

export function buildIcons(renderer) {
  const S = 128;
  const rt = new THREE.WebGLRenderTarget(S, S, { samples: 4 });
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(30, 1, 0.01, 100);
  scene.add(new THREE.HemisphereLight(0xdff2ff, 0x30383a, 1.4));
  const key = new THREE.DirectionalLight(0xfff2dd, 2.6); key.position.set(2, 4, 3); scene.add(key);
  const rim = new THREE.DirectionalLight(0x9fe8ff, 1.4); rim.position.set(-3, 1, -3); scene.add(rim);
  const prevUnder = U.uCamUnder.value; U.uCamUnder.value = 1; // no water tint on icons
  const prevWaves = U.uWaveCount.value; U.uWaveCount.value = 0;
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = S;
  const ctx = canvas.getContext('2d');
  const buf = new Uint8Array(S * S * 4);
  const img = ctx.createImageData(S, S);
  const prevTone = renderer.toneMapping; const prevExp = renderer.toneMappingExposure;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.1;
  const prevClear = new THREE.Color(); renderer.getClearColor(prevClear); const prevA = renderer.getClearAlpha();
  renderer.setClearColor(0x000000, 0);
  const prevRT = renderer.getRenderTarget();

  const shoot = (obj, id, yaw = 0.7, pitch = 0.45) => {
    const holder = new THREE.Group(); holder.add(obj); scene.add(holder);
    obj.rotation.y += yaw;
    const box = new THREE.Box3().setFromObject(holder);
    const c = box.getCenter(new THREE.Vector3()); const sz = box.getSize(new THREE.Vector3());
    const r = Math.max(sz.x, sz.y, sz.z) * 0.62 + 0.001;
    const dist = r / Math.tan((cam.fov * Math.PI) / 360) * 1.05;
    cam.position.set(c.x, c.y + Math.sin(pitch) * dist, c.z + Math.cos(pitch) * dist);
    cam.lookAt(c);
    renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, cam);
    renderer.readRenderTargetPixels(rt, 0, 0, S, S, buf);
    for (let y = 0; y < S; y++) for (let x = 0; x < S * 4; x++) img.data[(S - 1 - y) * S * 4 + x] = buf[y * S * 4 + x];
    ctx.putImageData(img, 0, 0);
    ICON[id] = canvas.toDataURL('image/png');
    scene.remove(holder);
  };
  for (const id in ITEMS) {
    try {
      const m = itemModel(id);
      const d = ITEMS[id];
      let yaw = 0.7, pitch = 0.5;
      if (d.tool === 'spear' || d.tool === 'rod') { m.rotation.set(0, Math.PI / 4, 0); yaw = 0; pitch = 1.2; }
      if (d.tool === 'hook') { yaw = 1.2; pitch = 0.8; }
      shoot(m, id, yaw, pitch);
    } catch (e) { console.warn('icon', id, e); }
  }
  const fp = foundationParts(0), fl = floorParts(), wp = wallParts(), rp = railingParts();
  const mk = (pairs) => { const g = new THREE.Group(); for (const [geo, mat] of pairs) g.add(new THREE.Mesh(geo, mat)); return g; };
  shoot(mk([[fp.deck, MAT.planks], [fp.beams, MAT.wood], [fp.floats, MAT.barrelBlue], [fp.ropes, MAT.rope]]), 'piece_foundation', 0.6, 0.6);
  shoot(mk([[fl.deck, MAT.planks], [fl.beams, MAT.wood]]), 'piece_floor', 0.6, 0.8);
  shoot(mk([[wp.planks, MAT.planks], [wp.frame, MAT.woodDark]]), 'piece_wall', 0.5, 0.3);
  shoot(mk([[rp.wood, MAT.wood], [rp.rope, MAT.rope]]), 'piece_railing', 0.5, 0.35);
  shoot(mk([[pillarGeo(), MAT.log]]), 'piece_pillar', 0.5, 0.3);
  shoot(mk([[stairsGeo(), MAT.planks]]), 'piece_stairs', 0.9, 0.4);
  { const w = windowParts(); shoot(mk([[w.planks, MAT.planks], [w.frame, MAT.woodDark], [w.glass, MAT.glass]]), 'piece_window', 0.5, 0.3); }
  { const w = doorParts(); shoot(mk([[w.planks, MAT.planks], [w.frame, MAT.woodDark]]), 'piece_door', 0.5, 0.3); }
  { const r = roofGeo(); shoot(mk([[r.thatch, MAT.thatch], [r.cap, MAT.woodDark]]), 'piece_roof', 0.6, 0.5); }
  // dismantle icon: a hammer
  shoot(itemModel('hammer'), 'piece_remove', 0.8, 0.5);

  renderer.setRenderTarget(prevRT);
  renderer.toneMapping = prevTone; renderer.toneMappingExposure = prevExp;
  renderer.setClearColor(prevClear, prevA);
  U.uCamUnder.value = prevUnder; U.uWaveCount.value = prevWaves;
  rt.dispose();
}
