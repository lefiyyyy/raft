// Procedural models for every item, tool, station and raft piece.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MAT } from '../core/assets.js';
import { mulberry32 } from '../core/util.js';

// ---------- geometry helpers ----------
// World-scaled box UVs so textures keep a constant texel density.
export function boxGeo(w, h, d, uvs = 0.6, rnd = null) {
  const g = new THREE.BoxGeometry(w, h, d);
  const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
  const ox = rnd ? rnd() * 3 : 0, oy = rnd ? rnd() * 3 : 0;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i));
    let u, v;
    if (ax > 0.5) { u = z; v = y; } else if (ay > 0.5) { u = x; v = z; } else { u = x; v = y; }
    // long axis along u for plank-like boxes
    if (w < d && ay > 0.5) { const t = u; u = v; v = t; }
    uv.setXY(i, u * uvs + ox, v * uvs + oy);
  }
  return g;
}
function cylGeo(rt, rb, h, seg = 12, uvs = 1) {
  const g = new THREE.CylinderGeometry(rt, rb, h, seg, 1);
  const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2 * Math.PI * Math.max(rt, rb) * uvs, uv.getY(i) * h * uvs);
  return g;
}
const tf = (g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) => {
  if (g.isObject3D) { g.position.set(x, y, z); g.rotation.set(rx, ry, rz); g.scale.setScalar(s); return g; }
  const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(s, s, s));
  return g.applyMatrix4(m);
};
const mesh = (g, m, cast = true) => { const o = new THREE.Mesh(g, m); o.castShadow = cast; o.receiveShadow = true; return o; };
function group(...ch) { const g = new THREE.Group(); for (const c of ch) if (c) g.add(c); return g; }
function merge(list) { return mergeGeometries(list.map((g) => (g.index ? g.toNonIndexed() : g)).map(clean), false); }
function clean(g) { for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); return g; }
function rockGeo(r, seed, detail = 1, squash = 0.7) {
  const g = new THREE.IcosahedronGeometry(r, detail);
  const rnd = mulberry32(seed); const p = g.attributes.position;
  const offs = [];
  for (let k = 0; k < 6; k++) offs.push(new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize());
  for (let i = 0; i < p.count; i++) {
    const v = new THREE.Vector3(p.getX(i), p.getY(i), p.getZ(i)); const dir = v.clone().normalize();
    let f = 1; for (const o of offs) f += Math.max(0, dir.dot(o)) * 0.22 * (rnd() * 0.3 + 0.85);
    v.multiplyScalar(f); v.y *= squash; p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) * 1.5 + p.getZ(i) * 0.3, p.getY(i) * 1.5);
  return g;
}
function lathe(pts, seg = 16) { return new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(p[0], p[1])), seg); }

// ---------- item models ----------
function plankModel(rnd = Math.random) {
  return mesh(boxGeo(1.1, 0.05, 0.2, 0.55, rnd), MAT.planks);
}
function plasticModel(seed = 1) {
  const rnd = mulberry32(seed * 977 + 3);
  const mats = [MAT.plasticWhite, MAT.plasticBlue, MAT.plasticOrange, MAT.plasticYellow, MAT.plasticRed, MAT.plasticGreen];
  const g = lathe([[0, 0], [0.11, 0], [0.13, 0.05], [0.13, 0.22], [0.08, 0.3], [0.045, 0.33], [0.045, 0.38], [0, 0.38]], 10);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const s = 0.75 + rnd() * 0.45; p.setX(i, p.getX(i) * s); p.setZ(i, p.getZ(i) * (0.6 + rnd() * 0.5)); }
  g.computeVertexNormals();
  const m = mesh(g, mats[Math.floor(rnd() * mats.length)]);
  m.rotation.z = Math.PI / 2;
  const cap = mesh(cylGeo(0.05, 0.05, 0.04, 8), MAT.plasticDark); cap.position.y = 0.39; m.add(cap);
  return group(m);
}
function leafModel() {
  const g = new THREE.PlaneGeometry(0.42, 1.25, 1, 8);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setZ(i, -0.12 * Math.pow((y + 0.62) / 1.25, 2) * 1.6 + Math.abs(p.getX(i)) * 0.25); }
  g.computeVertexNormals();
  const m = mesh(g, MAT.leaf); m.rotation.x = -Math.PI / 2;
  return group(m);
}
function scrapModel(seed = 2) {
  const rnd = mulberry32(seed * 31);
  const g = new THREE.PlaneGeometry(0.5, 0.36, 6, 4);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 6 + rnd()) * 0.04 + (rnd() - 0.5) * 0.03);
  g.computeVertexNormals();
  const m = mesh(g, rnd() < 0.5 ? MAT.rust : MAT.metal); m.material = m.material.clone(); m.material.side = THREE.DoubleSide;
  m.rotation.x = -Math.PI / 2 + 0.2;
  const bar = mesh(cylGeo(0.018, 0.018, 0.5, 6), MAT.rust); bar.rotation.z = Math.PI / 2; bar.position.set(0, 0.04, 0.1);
  return group(m, bar);
}
function ropeModel() {
  const g = group();
  for (let i = 0; i < 3; i++) { const t = mesh(new THREE.TorusGeometry(0.13 - i * 0.012, 0.022, 6, 18), MAT.rope); t.rotation.x = Math.PI / 2; t.position.y = i * 0.035; g.add(t); }
  return g;
}
function rockItem(seed, mat = MAT.rock, r = 0.15) { return group(mesh(rockGeo(r, seed, 1, 0.75), mat)); }
function oreModel() {
  const g = rockItem(5, MAT.rock, 0.16);
  for (let i = 0; i < 5; i++) { const b = mesh(rockGeo(0.04, 30 + i, 0, 1), MAT.rust); b.position.set(Math.cos(i * 1.3) * 0.12, 0.03 + (i % 2) * 0.05, Math.sin(i * 1.3) * 0.12); g.add(b); }
  return g;
}
function ingotModel() {
  const g = new THREE.CylinderGeometry(0.07, 0.1, 0.07, 4, 1); g.rotateY(Math.PI / 4); g.scale(2.2, 1, 1); g.computeVertexNormals();
  return group(mesh(g, MAT.iron));
}
function fishModel(mat, scale = 1) {
  const g = lathe([[0, -0.2], [0.03, -0.17], [0.065, -0.08], [0.07, 0.02], [0.055, 0.1], [0.025, 0.16], [0.012, 0.19], [0, 0.2]], 12);
  g.scale(0.55, 1, 1); g.rotateX(Math.PI / 2);
  const uv = g.attributes.uv; const p = g.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (p.getZ(i) + 0.2) / 0.4, (Math.atan2(p.getY(i), p.getX(i)) / Math.PI) * 0.5 + 0.5);
  const body = mesh(g, mat);
  const tail = new THREE.Shape(); tail.moveTo(0, 0); tail.lineTo(-0.07, -0.09); tail.lineTo(0, -0.05); tail.lineTo(0.07, -0.09); tail.closePath();
  const tg = new THREE.ShapeGeometry(tail); tg.rotateX(-Math.PI / 2); tg.rotateY(Math.PI / 2); tg.rotateZ(Math.PI / 2);
  const tm = mesh(tg, mat); tm.material = mat; tm.position.z = 0.18; tm.rotation.set(0, 0, 0);
  const tail2 = mesh(new THREE.ConeGeometry(0.06, 0.1, 3), mat); tail2.scale.set(0.15, 1, 1); tail2.rotation.x = -Math.PI / 2; tail2.position.z = 0.22;
  const eye = mesh(new THREE.SphereGeometry(0.012, 6, 6), MAT.black); eye.position.set(0.03, 0.02, -0.13);
  const eye2 = eye.clone(); eye2.position.x = -0.03;
  const gg = group(body, tail2, eye, eye2); gg.scale.setScalar(scale);
  return gg;
}
function meatModel(mat) { const g = boxGeo(0.26, 0.07, 0.16, 1); const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) * (1 - Math.abs(p.getX(i)) * 1.2)); g.computeVertexNormals(); return group(mesh(g, mat)); }
function cupModel(water) {
  const g = group(mesh(lathe([[0, 0], [0.06, 0], [0.065, 0.01], [0.08, 0.14], [0.075, 0.14], [0.058, 0.012], [0, 0.012]], 14), MAT.plasticWhite));
  if (water) {
    const w = mesh(new THREE.CircleGeometry(0.074, 14), water === 'salt' ? new THREE.MeshStandardMaterial({ color: 0x3a8f8a, roughness: 0.05 }) : new THREE.MeshStandardMaterial({ color: 0x8fd0ff, roughness: 0.02 }));
    w.rotation.x = -Math.PI / 2; w.position.y = 0.11; g.add(w);
  }
  return g;
}
function stick(len, r, mat = MAT.wood) { return mesh(cylGeo(r, r * 1.1, len, 7, 1), mat); }
function hookModel(scrap) {
  // wooden grip, wrapped rope coil and a three-pronged grappling head
  const h = stick(0.5, 0.02); h.rotation.x = Math.PI / 2; h.position.z = 0.08;
  const grip = mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.16, 8), MAT.rope); grip.rotation.x = Math.PI / 2; grip.position.z = 0.22;
  const coil = mesh(new THREE.TorusGeometry(0.055, 0.018, 6, 16), MAT.rope); coil.position.set(0.0, -0.01, 0.02); coil.rotation.y = Math.PI / 2;
  const head = hookHeadModel(scrap); head.scale.setScalar(0.85); head.rotation.x = -Math.PI / 2; head.position.z = -0.27;
  return group(h, grip, coil, head);
}
export function hookHeadModel(scrap) {
  const headMat = scrap ? MAT.iron : MAT.hookHead;
  const g = group();
  for (let i = 0; i < 3; i++) { const a = mesh(new THREE.TorusGeometry(0.09, 0.016, 6, 12, Math.PI), headMat); a.rotation.y = (i * Math.PI * 2) / 3; a.position.y = 0.0; g.add(a); }
  const s = mesh(cylGeo(0.016, 0.016, 0.22, 6), headMat); s.position.y = 0.1; g.add(s);
  return g;
}
function spearModel(kind) {
  const s = stick(1.7, 0.022); s.rotation.x = Math.PI / 2;
  const g = group(s);
  if (kind === 'wood') { const t = mesh(new THREE.ConeGeometry(0.028, 0.22, 7), MAT.woodDark); t.rotation.x = -Math.PI / 2; t.position.z = -0.95; g.add(t); }
  else if (kind === 'tooth') { for (let i = 0; i < 3; i++) { const t = mesh(new THREE.ConeGeometry(0.03, 0.12, 4), MAT.toothWhite); t.rotation.x = -Math.PI / 2; t.position.set((i - 1) * 0.03, 0, -0.88 - (i === 1 ? 0.06 : 0)); g.add(t); } }
  else { const t = mesh(new THREE.ConeGeometry(0.045, 0.3, 4), MAT.iron); t.scale.set(1, 1, 0.3); t.rotation.x = -Math.PI / 2; t.position.z = -0.98; g.add(t); }
  const w = mesh(new THREE.TorusGeometry(0.03, 0.012, 5, 10), MAT.rope); w.position.z = -0.78; g.add(w);
  return g;
}
function hammerModel() {
  const h = stick(0.45, 0.02); h.position.y = 0.0;
  const head = mesh(boxGeo(0.2, 0.08, 0.08, 2), MAT.iron); head.position.y = 0.24;
  const wrap = mesh(new THREE.TorusGeometry(0.026, 0.01, 5, 10), MAT.rope); wrap.rotation.x = Math.PI / 2; wrap.position.y = -0.12;
  return group(h, head, wrap);
}
function axeModel() {
  const h = stick(0.6, 0.02);
  const bladeShape = new THREE.Shape(); bladeShape.moveTo(0, -0.05); bladeShape.lineTo(0.16, -0.1); bladeShape.quadraticCurveTo(0.2, 0, 0.16, 0.1); bladeShape.lineTo(0, 0.05); bladeShape.closePath();
  const bg = new THREE.ExtrudeGeometry(bladeShape, { depth: 0.02, bevelEnabled: false }); bg.translate(0, 0, -0.01);
  const b = mesh(bg, MAT.metal); b.position.y = 0.25;
  return group(h, b);
}
function rodModel() {
  const r = mesh(cylGeo(0.006, 0.018, 1.6, 6), MAT.wood); r.rotation.x = Math.PI / 2 - 0.0; r.position.z = -0.6;
  const reel = mesh(cylGeo(0.04, 0.04, 0.03, 10), MAT.iron); reel.rotation.z = Math.PI / 2; reel.position.set(0, -0.04, 0.05);
  return group(r, reel);
}
function bottleModel() {
  const b = mesh(lathe([[0, 0], [0.05, 0], [0.055, 0.02], [0.055, 0.16], [0.02, 0.22], [0.016, 0.28], [0, 0.28]], 12), MAT.glass);
  const p = mesh(cylGeo(0.02, 0.02, 0.12, 8), MAT.paper); p.position.y = 0.08;
  const c = mesh(cylGeo(0.017, 0.015, 0.03, 8), MAT.wood); c.position.y = 0.29;
  return group(b, p, c);
}
function chestSmall(mat = MAT.planks, w = 0.9, h = 0.5, d = 0.55) {
  const body = mesh(boxGeo(w, h, d, 0.6), mat); body.position.y = h / 2;
  const g = group(body);
  for (const x of [-w / 2 + 0.03, w / 2 - 0.03]) { const f = mesh(boxGeo(0.06, h + 0.02, d + 0.02, 1), MAT.woodDark); f.position.set(x, h / 2, 0); g.add(f); }
  const lid = mesh(boxGeo(w + 0.04, 0.06, d + 0.04, 0.6), MAT.woodDark); lid.position.y = h + 0.03; g.add(lid); g.userData.lid = lid;
  const lock = mesh(boxGeo(0.08, 0.1, 0.03, 1), MAT.brass); lock.position.set(0, h - 0.05, d / 2 + 0.02); g.add(lock);
  return g;
}

// ---------- station models ----------
function purifierModel() {
  const g = group();
  const base = mesh(boxGeo(0.6, 0.06, 0.6, 0.6), MAT.planks); base.position.y = 0.03; g.add(base);
  const tray = mesh(cylGeo(0.2, 0.17, 0.08, 12), MAT.rust); tray.position.y = 0.1; g.add(tray);
  const ember = mesh(cylGeo(0.16, 0.16, 0.02, 10), MAT.ember); ember.position.y = 0.14; g.add(ember); g.userData.ember = ember;
  for (let i = 0; i < 3; i++) { const l = stick(0.62, 0.018); const a = i * 2.094; l.position.set(Math.cos(a) * 0.22, 0.32, Math.sin(a) * 0.22); l.rotation.set(Math.sin(a) * 0.25, 0, -Math.cos(a) * 0.25); g.add(l); }
  const pot = mesh(lathe([[0, 0], [0.15, 0], [0.17, 0.05], [0.17, 0.2], [0.15, 0.22], [0, 0.22]], 14), MAT.iron); pot.position.y = 0.3; g.add(pot);
  const dome = mesh(new THREE.SphereGeometry(0.17, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), MAT.glass); dome.position.y = 0.52; g.add(dome);
  const spout = mesh(cylGeo(0.015, 0.015, 0.3, 6), MAT.plasticWhite); spout.rotation.z = Math.PI / 2.6; spout.position.set(0.2, 0.55, 0); g.add(spout);
  const cup = cupModel(null); cup.position.set(0.32, 0.06, 0); cup.scale.setScalar(0.9); g.add(cup); g.userData.cup = cup;
  return g;
}
function grillModel() {
  const g = group();
  const w = 1.25, d = 0.55;
  for (const x of [-w / 2 + 0.05, w / 2 - 0.05]) for (const z of [-d / 2 + 0.05, d / 2 - 0.05]) { const l = stick(0.55, 0.03, MAT.wood); l.position.set(x, 0.27, z); g.add(l); }
  const box = mesh(boxGeo(w, 0.18, d, 0.6), MAT.rust); box.position.y = 0.5; g.add(box);
  const ember = mesh(boxGeo(w - 0.1, 0.03, d - 0.1, 1), MAT.ember); ember.position.y = 0.6; g.add(ember); g.userData.ember = ember;
  for (let i = 0; i < 9; i++) { const b = mesh(cylGeo(0.008, 0.008, w - 0.04, 5), MAT.darkIron); b.rotation.z = Math.PI / 2; b.position.set(0, 0.67, -d / 2 + 0.06 + i * ((d - 0.12) / 8)); g.add(b); }
  return g;
}
function netModel() {
  const g = group();
  for (const x of [-0.7, 0.7]) { const p = stick(1.2, 0.04, MAT.log); p.position.set(x, 0.2, 0.62); g.add(p); }
  const n = mesh(new THREE.PlaneGeometry(1.4, 0.9, 6, 4), MAT.net); n.position.set(0, -0.05, 0.62);
  const pa = n.geometry.attributes.position; for (let i = 0; i < pa.count; i++) pa.setZ(i, -Math.cos(pa.getX(i) * 2.2) * 0.12 + 0.12);
  n.geometry.computeVertexNormals(); g.add(n);
  const beam = stick(1.5, 0.03, MAT.wood); beam.rotation.z = Math.PI / 2; beam.position.set(0, 0.42, 0.62); g.add(beam);
  const arm1 = stick(0.7, 0.03, MAT.wood); arm1.rotation.x = Math.PI / 2; arm1.position.set(-0.7, 0.25, 0.3); g.add(arm1);
  const arm2 = arm1.clone(); arm2.position.x = 0.7; g.add(arm2);
  return g;
}
function cropModel() {
  const g = group();
  const w = 1.35, d = 0.45;
  const bx = mesh(boxGeo(w, 0.28, d, 0.6), MAT.planks); bx.position.y = 0.14; g.add(bx);
  const soil = mesh(boxGeo(w - 0.06, 0.02, d - 0.06, 1), new THREE.MeshStandardMaterial({ color: 0x3a2a1c, roughness: 1 })); soil.position.y = 0.285; g.add(soil);
  g.userData.plants = [];
  for (let i = 0; i < 3; i++) { const p = group(); p.position.set((i - 1) * 0.42, 0.29, 0); g.add(p); g.userData.plants.push(p); }
  return g;
}
export function plantModel(type, stage) {
  const g = group();
  const s = 0.2 + stage * 0.8;
  if (type === 'mango') {
    const t = stick(0.5 * s, 0.02 * s + 0.005, MAT.bark); t.position.y = 0.25 * s; g.add(t);
    const c = mesh(new THREE.IcosahedronGeometry(0.22 * s, 0), MAT.grassy); c.position.y = 0.55 * s; g.add(c);
    if (stage >= 1) for (let i = 0; i < 3; i++) { const m = mesh(new THREE.SphereGeometry(0.045, 8, 6), MAT.mango); m.scale.y = 1.3; m.position.set(Math.cos(i * 2) * 0.16, 0.48, Math.sin(i * 2) * 0.16); g.add(m); }
  } else {
    for (let i = 0; i < 5; i++) { const l = mesh(new THREE.ConeGeometry(0.05 * s + 0.01, 0.32 * s + 0.05, 4), MAT.grassy); l.position.set(Math.cos(i * 1.3) * 0.05, 0.15 * s, Math.sin(i * 1.3) * 0.05); l.rotation.set(Math.cos(i) * 0.4, 0, Math.sin(i) * 0.4); g.add(l); }
    if (stage >= 1) for (let i = 0; i < 2; i++) { const p = mesh(rockGeo(0.05, 9 + i, 0, 0.8), MAT.potato); p.position.set((i - 0.5) * 0.12, 0.01, 0.08); g.add(p); }
  }
  return g;
}
function hammockModel() {
  const g = group();
  for (const x of [-0.75, 0.75]) { const p = stick(1.3, 0.05, MAT.log); p.position.set(x, 0.65, 0); g.add(p); }
  const shape = new THREE.PlaneGeometry(1.3, 0.6, 10, 2);
  const pa = shape.attributes.position; for (let i = 0; i < pa.count; i++) { const x = pa.getX(i); pa.setZ(i, -0.35 * (1 - Math.pow(x / 0.65, 2))); }
  shape.rotateX(-Math.PI / 2); shape.computeVertexNormals();
  const c = mesh(shape, MAT.fabric); c.position.y = 0.95; g.add(c);
  for (const x of [-0.7, 0.7]) { const r = mesh(cylGeo(0.012, 0.012, 0.3, 5), MAT.rope); r.position.set(x, 1.05, 0); r.rotation.z = x > 0 ? 0.9 : -0.9; g.add(r); }
  return g;
}
function anchorModel() {
  const g = group();
  const base = mesh(boxGeo(0.7, 0.08, 0.7, 0.6), MAT.planks); base.position.y = 0.04; g.add(base);
  for (const x of [-0.25, 0.25]) { const p = mesh(boxGeo(0.08, 0.6, 0.08, 1), MAT.wood); p.position.set(x, 0.38, 0); g.add(p); }
  const spool = mesh(cylGeo(0.11, 0.11, 0.45, 12), MAT.wood); spool.rotation.z = Math.PI / 2; spool.position.y = 0.55; g.add(spool);
  const rope = mesh(cylGeo(0.13, 0.13, 0.36, 12), MAT.rope); rope.rotation.z = Math.PI / 2; rope.position.y = 0.55; g.add(rope); g.userData.spool = rope;
  const handle = mesh(boxGeo(0.04, 0.25, 0.04, 1), MAT.wood); handle.position.set(0.3, 0.6, 0); g.add(handle);
  const stone = mesh(rockGeo(0.16, 77, 1, 0.9), MAT.rock); stone.position.set(0, 0.25, 0.42); g.add(stone); g.userData.stone = stone;
  return g;
}
function sailModel() {
  const g = group();
  const mast = mesh(cylGeo(0.06, 0.08, 4.2, 10), MAT.log); mast.position.y = 2.1; g.add(mast);
  const yard = mesh(cylGeo(0.04, 0.04, 2.8, 8), MAT.wood); yard.rotation.z = Math.PI / 2; yard.position.y = 3.9; g.add(yard);
  const boom = mesh(cylGeo(0.04, 0.04, 2.6, 8), MAT.wood); boom.rotation.z = Math.PI / 2; boom.position.y = 1.35; g.add(boom);
  const sg = new THREE.PlaneGeometry(2.6, 2.45, 12, 8);
  const sail = mesh(sg, MAT.canvas); sail.position.set(0, 2.62, 0.02); g.add(sail);
  g.userData.sail = sail; g.userData.sailBase = sg.attributes.position.array.slice();
  const rig = group(); g.add(rig); g.userData.rig = rig;
  for (const x of [-1.25, 1.25]) { const r = mesh(cylGeo(0.008, 0.008, 2.6, 4), MAT.rope); r.position.set(x * 0.8, 2.6, -0.4); r.rotation.x = 0.2; g.add(r); }
  return g;
}
function smelterModel() {
  const g = group();
  const dome = mesh(lathe([[0, 0], [0.34, 0], [0.36, 0.1], [0.32, 0.4], [0.2, 0.62], [0.1, 0.7], [0, 0.7]], 16), MAT.clay); g.add(dome);
  const mouth = mesh(new THREE.CircleGeometry(0.12, 12), MAT.ember); mouth.position.set(0, 0.18, 0.33); mouth.rotation.x = -0.15; g.add(mouth); g.userData.ember = mouth;
  const ch = mesh(cylGeo(0.07, 0.09, 0.35, 10), MAT.clay); ch.position.y = 0.85; g.add(ch);
  const tray = mesh(boxGeo(0.22, 0.04, 0.12, 1), MAT.iron); tray.position.set(0, 0.04, 0.42); g.add(tray); g.userData.tray = tray;
  return g;
}
function lanternModel() {
  const g = group();
  const post = stick(1.3, 0.035, MAT.wood); post.position.y = 0.65; g.add(post);
  const arm = mesh(boxGeo(0.35, 0.04, 0.04, 1), MAT.wood); arm.position.set(0.15, 1.28, 0); g.add(arm);
  const cage = mesh(boxGeo(0.16, 0.22, 0.16, 1), MAT.glass); cage.position.set(0.28, 1.08, 0); g.add(cage);
  const top = mesh(new THREE.ConeGeometry(0.13, 0.1, 4), MAT.darkIron); top.rotation.y = Math.PI / 4; top.position.set(0.28, 1.24, 0); g.add(top);
  const flame = mesh(new THREE.SphereGeometry(0.035, 8, 6), MAT.lamp); flame.position.set(0.28, 1.06, 0); g.add(flame); g.userData.flame = flame;
  return g;
}
function rainModel() {
  const g = group();
  const barrel = mesh(cylGeo(0.22, 0.22, 0.6, 14), MAT.barrelBlue); barrel.position.y = 0.3; g.add(barrel);
  const funnel = mesh(new THREE.ConeGeometry(0.5, 0.3, 16, 1, true), MAT.plasticWhite); funnel.rotation.x = Math.PI; funnel.position.y = 0.78; g.add(funnel);
  const water = mesh(new THREE.CircleGeometry(0.2, 12), new THREE.MeshStandardMaterial({ color: 0x8fc9ef, roughness: 0.05 })); water.rotation.x = -Math.PI / 2; water.position.y = 0.6; g.add(water); g.userData.water = water;
  return g;
}
function helmModel() {
  const g = group();
  const stand = mesh(boxGeo(0.16, 1.0, 0.16, 1), MAT.woodDark); stand.position.y = 0.5; g.add(stand);
  const wheel = group(); wheel.position.set(0, 1.05, 0.12);
  const rim = mesh(new THREE.TorusGeometry(0.36, 0.025, 6, 24), MAT.wood); wheel.add(rim);
  for (let i = 0; i < 8; i++) { const s = mesh(cylGeo(0.015, 0.015, 0.9, 5), MAT.wood); s.rotation.z = (i * Math.PI) / 8; wheel.add(s); }
  const hub = mesh(cylGeo(0.06, 0.06, 0.06, 10), MAT.brass); hub.rotation.x = Math.PI / 2; wheel.add(hub);
  g.add(wheel); g.userData.wheel = wheel;
  return g;
}
function engineModel() {
  const g = group();
  const body = mesh(boxGeo(0.8, 0.5, 0.5, 0.8), MAT.rust); body.position.y = 0.3; g.add(body);
  const tank = mesh(cylGeo(0.13, 0.13, 0.5, 12), MAT.plasticRed); tank.rotation.z = Math.PI / 2; tank.position.set(0, 0.68, 0); g.add(tank);
  const ex = mesh(cylGeo(0.04, 0.04, 0.4, 8), MAT.darkIron); ex.position.set(0.3, 0.7, -0.15); g.add(ex); g.userData.exhaust = ex;
  const shaft = mesh(cylGeo(0.03, 0.03, 1.1, 8), MAT.darkIron); shaft.position.set(0, -0.2, 0.55); shaft.rotation.x = 0.5; g.add(shaft);
  const prop = group(); prop.position.set(0, -0.6, 0.8);
  for (let i = 0; i < 3; i++) { const b = mesh(boxGeo(0.04, 0.22, 0.02, 1), MAT.brass); b.position.y = 0.1; const h = group(b); h.rotation.z = (i * Math.PI * 2) / 3; prop.add(h); }
  g.add(prop); g.userData.prop = prop;
  return g;
}
function receiverModel() {
  const g = group();
  const desk = mesh(boxGeo(1.2, 0.7, 0.5, 0.6), MAT.planks); desk.position.y = 0.35; g.add(desk);
  const box = mesh(boxGeo(0.7, 0.32, 0.35, 1), MAT.darkIron); box.position.set(0, 0.86, 0); g.add(box);
  const screen = mesh(new THREE.PlaneGeometry(0.3, 0.16), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.2, 2.2, 1.4) })); screen.position.set(-0.12, 0.88, 0.18); g.add(screen); g.userData.screen = screen;
  for (let i = 0; i < 3; i++) { const k = mesh(cylGeo(0.03, 0.03, 0.03, 10), MAT.brass); k.rotation.x = Math.PI / 2; k.position.set(0.15 + i * 0.07, 0.86, 0.18); g.add(k); }
  return g;
}
function antennaModel() {
  const g = group();
  const m = mesh(cylGeo(0.03, 0.05, 3.6, 8), MAT.iron); m.position.y = 1.8; g.add(m);
  for (let i = 0; i < 4; i++) { const b = mesh(cylGeo(0.012, 0.012, 0.9 - i * 0.15, 5), MAT.iron); b.rotation.z = Math.PI / 2; b.position.y = 2.2 + i * 0.4; g.add(b); }
  const tip = mesh(new THREE.SphereGeometry(0.05, 8, 6), MAT.redGlow); tip.position.y = 3.65; g.add(tip); g.userData.tip = tip;
  return g;
}
function flagModel() {
  const g = group();
  const p = stick(2.4, 0.03, MAT.wood); p.position.y = 1.2; g.add(p);
  const fg = new THREE.PlaneGeometry(0.9, 0.5, 10, 2);
  const f = mesh(fg, MAT.flag); f.position.set(0.47, 2.15, 0); g.add(f);
  g.userData.flag = f; g.userData.flagBase = fg.attributes.position.array.slice();
  return g;
}
function trophyModel() {
  const g = group();
  const board = mesh(boxGeo(0.7, 0.9, 0.06, 0.8), MAT.planks); board.position.y = 0.9; g.add(board);
  const post = stick(0.5, 0.04, MAT.wood); post.position.y = 0.25; g.add(post);
  const jaw = mesh(new THREE.TorusGeometry(0.24, 0.035, 6, 20, Math.PI * 1.7), MAT.white); jaw.position.set(0, 0.95, 0.07); jaw.rotation.z = -Math.PI * 0.35; g.add(jaw);
  for (let i = 0; i < 12; i++) { const a = -Math.PI * 0.35 + (i / 12) * Math.PI * 1.7; const t = mesh(new THREE.ConeGeometry(0.018, 0.07, 4), MAT.toothWhite); t.position.set(Math.cos(a) * 0.21, 0.95 + Math.sin(a) * 0.21, 0.09); t.rotation.z = a + Math.PI / 2; g.add(t); }
  return g;
}

// ---------- debris containers ----------
export function barrelModel() {
  const g = lathe([[0, -0.42], [0.26, -0.42], [0.29, -0.38], [0.3, -0.2], [0.28, -0.15], [0.3, -0.1], [0.3, 0.1], [0.28, 0.15], [0.3, 0.2], [0.29, 0.38], [0.26, 0.42], [0, 0.42]], 16);
  const m = mesh(g, MAT.barrelBlue);
  const cap = mesh(cylGeo(0.05, 0.05, 0.03, 8), MAT.plasticWhite); cap.position.set(0.12, 0.43, 0); m.add(cap);
  return group(m);
}
export function crateModel(golden = false) {
  const g = chestSmall(MAT.planks, 0.75, 0.55, 0.75);
  g.children[0].position.y = 0; g.children.forEach((c) => { c.position.y -= 0.27; });
  if (golden) {
    const band = mesh(boxGeo(0.79, 0.08, 0.79, 1), MAT.brass); band.position.y = 0.0; g.add(band);
    const orb = mesh(new THREE.SphereGeometry(0.06, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 3, 1) })); orb.position.y = 0.42; g.add(orb);
  }
  return g;
}

const ITEM_BUILDERS = {
  plank: () => plankModel(), plastic: () => plasticModel(Math.floor(Math.random() * 1000)), leaf: () => leafModel(), scrap: () => scrapModel(Math.floor(Math.random() * 100)),
  rope: ropeModel, nail: () => group(mesh(cylGeo(0.008, 0.008, 0.16, 5), MAT.iron), tf(mesh(cylGeo(0.022, 0.022, 0.01, 8), MAT.iron), 0, 0.08)),
  stone: () => rockItem(3), sand: () => group(mesh(new THREE.ConeGeometry(0.16, 0.12, 10), MAT.sand)), clay: () => rockItem(8, MAT.clay, 0.13),
  seaweed: () => { const g = group(); for (let i = 0; i < 4; i++) { const r = mesh(new THREE.PlaneGeometry(0.06, 0.45, 1, 4), MAT.seaweed); r.rotation.set(-Math.PI / 2 + 0.3, i * 0.8, 0); g.add(r); } return g; },
  ore: oreModel, ingot: ingotModel, glass: () => group(mesh(boxGeo(0.28, 0.02, 0.2, 1), MAT.glass)),
  bolt: () => group(mesh(cylGeo(0.02, 0.02, 0.14, 6), MAT.iron), tf(mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.03, 6), MAT.iron), 0, 0.07)),
  hinge: () => group(mesh(boxGeo(0.12, 0.01, 0.1, 1), MAT.iron), tf(mesh(boxGeo(0.12, 0.01, 0.1, 1), MAT.iron), 0, 0.02, 0.09, 0.6), tf(mesh(cylGeo(0.012, 0.012, 0.12, 6), MAT.brass), 0, 0.01, 0.05, 0, 0, Math.PI / 2)),
  cloth: () => group(mesh(boxGeo(0.35, 0.06, 0.25, 2), MAT.fabric), tf(mesh(boxGeo(0.33, 0.05, 0.23, 2), MAT.fabric), 0, 0.055, 0, 0, 0.15)),
  circuit: () => { const g = group(mesh(boxGeo(0.26, 0.015, 0.18, 1), MAT.plasticGreen)); for (let i = 0; i < 4; i++) g.add(tf(mesh(boxGeo(0.04, 0.015, 0.04, 1), MAT.plasticDark), -0.08 + i * 0.05, 0.015, (i % 2) * 0.05)); g.add(tf(mesh(new THREE.SphereGeometry(0.008, 6, 4), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 0.3, 0.2) })), 0.1, 0.02, -0.06)); return g; },
  tooth: () => group(tf(mesh(new THREE.ConeGeometry(0.05, 0.14, 4), MAT.toothWhite), 0, 0, 0, 0, 0, -0.3)),
  raw_pomfret: () => fishModel(MAT.fishPomfret, 1), cooked_pomfret: () => fishModel(MAT.fishCooked, 1),
  raw_mackerel: () => fishModel(MAT.fishMackerel, 1.15), cooked_mackerel: () => fishModel(MAT.fishCooked, 1.15),
  raw_tuna: () => fishModel(MAT.fishTuna, 1.5), cooked_tuna: () => meatModel(MAT.meatCooked),
  glimmer: () => fishModel(MAT.fishGlimmer, 1.1), cooked_glimmer: () => fishModel(MAT.fishGlimmer, 1.0),
  shark_meat: () => meatModel(MAT.meatRaw), shark_steak: () => meatModel(MAT.meatCooked),
  coconut: () => group(mesh(new THREE.SphereGeometry(0.11, 12, 10), MAT.coconut)),
  mango: () => { const m = mesh(new THREE.SphereGeometry(0.07, 12, 10), MAT.mango); m.scale.set(1, 1.3, 0.9); return group(m); },
  potato: () => group(mesh(rockGeo(0.07, 12, 1, 0.75), MAT.potato)), baked_potato: () => group(mesh(rockGeo(0.07, 12, 1, 0.75), MAT.meatCooked)),
  wrap: () => group(tf(mesh(cylGeo(0.05, 0.05, 0.22, 10), MAT.seaweed), 0, 0, 0, 0, 0, Math.PI / 2)),
  cup_empty: () => cupModel(null), cup_salt: () => cupModel('salt'), cup_fresh: () => cupModel('fresh'),
  poultice: () => group(mesh(new THREE.SphereGeometry(0.08, 8, 6), MAT.seaweed), tf(mesh(new THREE.TorusGeometry(0.07, 0.012, 5, 10), MAT.rope), 0, 0, 0, Math.PI / 2)),
  hook_plastic: () => hookModel(false), hook_scrap: () => hookModel(true),
  spear_wood: () => spearModel('wood'), spear_tooth: () => spearModel('tooth'), spear_metal: () => spearModel('metal'),
  hammer: hammerModel, axe: axeModel, rod: rodModel,
  bait: () => { const g = fishModel(MAT.fishPomfret, 0.9); g.add(tf(mesh(new THREE.TorusGeometry(0.05, 0.012, 5, 10), MAT.rope), 0, 0, 0, 0, Math.PI / 2)); return g; },
  spyglass: () => group(tf(mesh(cylGeo(0.03, 0.04, 0.4, 10), MAT.brass), 0, 0, 0, Math.PI / 2)),
  flippers: () => { const g = group(); for (const x of [-0.08, 0.08]) { const f = mesh(new THREE.ConeGeometry(0.1, 0.4, 3), MAT.plasticYellow); f.scale.set(1, 1, 0.15); f.rotation.x = -Math.PI / 2; f.position.x = x; g.add(f); } return g; },
  mask: () => group(tf(mesh(new THREE.SphereGeometry(0.1, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), MAT.glass), 0, 0, 0, Math.PI / 2), tf(mesh(new THREE.TorusGeometry(0.1, 0.015, 6, 16), MAT.plasticDark), 0, 0, 0)),
  vest: () => group(mesh(boxGeo(0.4, 0.45, 0.14, 1.5), MAT.fabric), tf(mesh(boxGeo(0.16, 0.18, 0.02, 1), MAT.iron), -0.09, 0.05, 0.08), tf(mesh(boxGeo(0.16, 0.18, 0.02, 1), MAT.iron), 0.09, 0.05, 0.08)),
  bottle: bottleModel, treasure: () => crateModel(true)
};
const STATION_BUILDERS = {
  purifier: purifierModel, grill: grillModel, chest: () => chestSmall(), chest_large: () => chestSmall(MAT.rust, 1.0, 0.9, 0.5), net: netModel,
  crop: cropModel, hammock: hammockModel, anchor: anchorModel, sail: sailModel, smelter: smelterModel, lantern: lanternModel,
  rain_catcher: rainModel, helm: helmModel, engine: engineModel, receiver: receiverModel, antenna: antennaModel, flag: flagModel, trophy: trophyModel
};

export function itemModel(id) {
  const b = ITEM_BUILDERS[id];
  if (b) return b();
  const s = STATION_BUILDERS[id];
  if (s) return s();
  return group(mesh(new THREE.BoxGeometry(0.2, 0.2, 0.2), MAT.white));
}
export function stationModel(id) { const s = STATION_BUILDERS[id]; return s ? s() : itemModel(id); }

// ---------- raft piece geometry (merged, used by instanced meshes) ----------
export function foundationParts(variant) {
  const rnd = mulberry32(100 + variant * 17);
  const T = 1.5, D = 0.32;
  const deck = [], beams = [], floats = [], ropes = [];
  const n = 5, pw = (T - 0.02) / n;
  for (let i = 0; i < n; i++) {
    const g = boxGeo(T - 0.02 - rnd() * 0.05, 0.06, pw - 0.018, 0.55, rnd);
    tf(g, (rnd() - 0.5) * 0.03, D - 0.03 + (rnd() - 0.5) * 0.012, -T / 2 + 0.01 + pw * (i + 0.5), (rnd() - 0.5) * 0.02, (rnd() - 0.5) * 0.025, (rnd() - 0.5) * 0.02);
    deck.push(g);
  }
  for (const x of [-0.5, 0.5]) beams.push(tf(boxGeo(0.12, 0.1, T - 0.04, 0.8, rnd), x, D - 0.11, 0));
  if (variant === 0) {
    for (const z of [-0.36, 0.36]) floats.push(tf(lathe([[0, -0.6], [0.2, -0.6], [0.24, -0.55], [0.25, -0.3], [0.23, -0.25], [0.25, -0.2], [0.25, 0.2], [0.23, 0.25], [0.25, 0.3], [0.24, 0.55], [0.2, 0.6], [0, 0.6]], 14), 0, 0.02, z, 0, 0, Math.PI / 2));
  } else if (variant === 1) {
    floats.push(tf(lathe([[0, -0.6], [0.2, -0.6], [0.25, -0.5], [0.25, 0.5], [0.2, 0.6], [0, 0.6]], 14), 0, 0.02, -0.36, 0, 0, Math.PI / 2));
    for (let k = 0; k < 3; k++) floats.push(tf(lathe([[0, -0.2], [0.15, -0.2], [0.17, -0.1], [0.17, 0.1], [0.1, 0.18], [0.05, 0.22], [0, 0.22]], 10), -0.45 + k * 0.45, 0.04, 0.36, 0, 0, Math.PI / 2 + (rnd() - 0.5) * 0.3));
  } else {
    for (const z of [-0.5, -0.17, 0.17, 0.5]) floats.push(tf(cylGeo(0.15, 0.16, T - 0.1, 10, 1), 0, 0.06, z, 0, 0, Math.PI / 2));
  }
  for (const x of [-0.5, 0.5]) for (const z of [-0.36, 0.36]) ropes.push(tf(new THREE.TorusGeometry(0.2, 0.018, 5, 14), x, 0.08, z, 0, Math.PI / 2, 0));
  return { deck: merge(deck), beams: merge(beams), floats: merge(floats), ropes: merge(ropes) };
}
export function floorParts() {
  const rnd = mulberry32(555);
  const T = 1.5, deck = [], beams = [];
  for (let i = 0; i < 5; i++) deck.push(tf(boxGeo(T - 0.02, 0.06, 0.28, 0.55, rnd), 0, -0.03, -0.6 + i * 0.3));
  for (const x of [-0.6, 0.6]) beams.push(tf(boxGeo(0.12, 0.12, T, 0.8, rnd), x, -0.12, 0));
  return { deck: merge(deck), beams: merge(beams) };
}
export function wallParts() {
  const rnd = mulberry32(777); const T = 1.5, H = 2.35;
  const planks = [], frame = [];
  for (let i = 0; i < 5; i++) planks.push(tf(boxGeo(0.28, H - 0.1, 0.05, 0.55, rnd), -0.6 + i * 0.3, H / 2, 0, 0, 0, (rnd() - 0.5) * 0.01));
  frame.push(tf(boxGeo(T, 0.1, 0.09, 0.8, rnd), 0, 0.45, 0.04), tf(boxGeo(T, 0.1, 0.09, 0.8, rnd), 0, H - 0.3, 0.04));
  return { planks: merge(planks), frame: merge(frame) };
}
export function railingParts() {
  const rnd = mulberry32(31); const T = 1.5;
  const wood = [tf(boxGeo(0.08, 1.0, 0.08, 1, rnd), -0.7, 0.5, 0), tf(boxGeo(0.08, 1.0, 0.08, 1, rnd), 0.7, 0.5, 0), tf(boxGeo(T, 0.07, 0.07, 0.8, rnd), 0, 0.95, 0), tf(boxGeo(0.06, 0.8, 0.06, 1, rnd), 0, 0.45, 0)];
  const rope = [tf(cylGeo(0.015, 0.015, T, 5), 0, 0.55, 0, 0, 0, Math.PI / 2), tf(cylGeo(0.015, 0.015, T, 5), 0, 0.3, 0, 0, 0, Math.PI / 2)];
  return { wood: merge(wood), rope: merge(rope) };
}
export function windowParts() {
  const rnd = mulberry32(778); const T = 1.5, H = 2.35;
  const planks = [], frame = [], glass = [];
  for (let i = 0; i < 5; i++) {
    const x = -0.6 + i * 0.3;
    if (i === 0 || i === 4) planks.push(tf(boxGeo(0.28, H - 0.1, 0.05, 0.55, rnd), x, H / 2, 0));
    else { planks.push(tf(boxGeo(0.28, 0.85, 0.05, 0.55, rnd), x, 0.47, 0)); planks.push(tf(boxGeo(0.28, 0.5, 0.05, 0.55, rnd), x, H - 0.3, 0)); }
  }
  frame.push(tf(boxGeo(1.0, 0.09, 0.12, 0.8, rnd), 0, 0.92, 0.02), tf(boxGeo(1.0, 0.09, 0.12, 0.8, rnd), 0, 1.82, 0.02));
  frame.push(tf(boxGeo(0.08, 0.95, 0.12, 0.8, rnd), -0.46, 1.37, 0.02), tf(boxGeo(0.08, 0.95, 0.12, 0.8, rnd), 0.46, 1.37, 0.02));
  frame.push(tf(boxGeo(0.05, 0.9, 0.06, 0.8, rnd), 0, 1.37, 0.02), tf(boxGeo(0.9, 0.05, 0.06, 0.8, rnd), 0, 1.37, 0.02));
  glass.push(tf(new THREE.PlaneGeometry(0.86, 0.86), 0, 1.37, 0));
  return { planks: merge(planks), frame: merge(frame), glass: merge(glass) };
}
export function doorParts() {
  const rnd = mulberry32(779); const T = 1.5, H = 2.35;
  const planks = [], frame = [];
  for (const x of [-0.6, -0.42, 0.42, 0.6]) planks.push(tf(boxGeo(0.19, H - 0.1, 0.05, 0.55, rnd), x, H / 2, 0));
  planks.push(tf(boxGeo(0.66, 0.36, 0.05, 0.55, rnd), 0, H - 0.2, 0));
  frame.push(tf(boxGeo(0.1, 2.0, 0.12, 0.8, rnd), -0.34, 1.0, 0.02), tf(boxGeo(0.1, 2.0, 0.12, 0.8, rnd), 0.34, 1.0, 0.02), tf(boxGeo(0.8, 0.12, 0.12, 0.8, rnd), 0, 2.02, 0.02));
  frame.push(tf(boxGeo(T, 0.1, 0.09, 0.8, rnd), 0, H - 0.3, -0.04));
  return { planks: merge(planks), frame: merge(frame) };
}
export function roofGeo() {
  // four-sided thatch cap with a little overhang; sits on top of walls
  const T = 1.5, o = 0.14, h = 0.85, a = T / 2 + o;
  const g = new THREE.BufferGeometry();
  const P = [[-a, 0, -a], [a, 0, -a], [a, 0, a], [-a, 0, a]], top = [0, h, 0];
  const pos = [], uv = [];
  for (let i = 0; i < 4; i++) {
    const p0 = P[i], p1 = P[(i + 1) % 4];
    pos.push(...p0, ...top, ...p1); uv.push(0, 0, 0.5, 1, 1, 0);
    pos.push(...p0, ...p1, p1[0], -0.06, p1[2], ...p0, p1[0], -0.06, p1[2], p0[0], -0.06, p0[2]); uv.push(0, 1, 1, 1, 1, 0.9, 0, 1, 1, 0.9, 0, 0.9);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  const ridge = tf(cylGeo(0.05, 0.05, 0.25, 6, 1), 0, h + 0.05, 0);
  return { thatch: g, cap: merge([ridge]) };
}
export function pillarGeo() { return merge([tf(cylGeo(0.09, 0.1, 2.45, 10, 1), 0, 1.225, 0)]); }
export function stairsGeo() {
  const rnd = mulberry32(9); const parts = []; const T = 1.5, H = 2.45, n = 8;
  for (let i = 0; i < n; i++) parts.push(tf(boxGeo(T - 0.3, 0.06, T / n + 0.02, 0.55, rnd), 0, (i + 1) * (H / n) - 0.03, T / 2 - (i + 0.5) * (T / n)));
  for (const x of [-0.6, 0.6]) { const g = boxGeo(0.08, 0.22, Math.hypot(T, H), 0.8, rnd); tf(g, x, H / 2, 0, Math.atan2(H, T), 0, 0); parts.push(g); }
  return merge(parts);
}
export { rockGeo, cylGeo, lathe, mesh, group, tf, merge, stick, sailModel, hookModel, flagModel };
