// Procedural islands: terrain with sand / grass / rock splatting, wet shore
// foam, palm trees, fruit bushes, grass, boulders & ore, seabed resources,
// coral, wrecks, loot caches – and the final destination, Vesper Station.
import * as THREE from 'three';
import { G, C } from '../core/ctx.js';
import { TEX, MAT, plain } from '../core/assets.js';
import { U, WAVE_GLSL } from '../core/shared.js';
import { ocean } from './ocean.js';
import { particles } from './particles.js';
import { audio } from '../core/audio.js';
import { rockGeo, cylGeo, mesh, group, tf, merge, crateModel, stick, lathe } from '../game/models.js';
import { clamp, lerp, smoothstep, fbm2, mulberry32, rand } from '../core/util.js';

const _v = new THREE.Vector3();

// ---------- shared resources ----------
let terrainMat = null, grassMat = null, palmVariants = null, coralMats = null, bushGeo = null;

function makeTerrainMat() {
  const m = new THREE.MeshStandardMaterial({ map: TEX.sand_c, normalMap: TEX.sand_n, roughnessMap: TEX.sand_orm, roughness: 1, vertexColors: false });
  const rockMap = TEX.rock_c;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uRock: { value: rockMap }, uTime: U.uTime, uWaveA: U.uWaveA, uWaveB: U.uWaveB, uWaveCount: U.uWaveCount, uUWColor: U.uUWColor, uUWDensity: U.uUWDensity, uCamUnder: U.uCamUnder, uSunI: U.uSunI, uNoise: U.uNoise, uFoam: { value: TEX.foam } });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aSplat; varying vec3 vSplat; varying vec3 vTW; varying float vWY;\n' + WAVE_GLSL)
      .replace('#include <project_vertex>', '#include <project_vertex>\n vSplat = aSplat; vec4 tw = modelMatrix * vec4(transformed,1.0); vTW = tw.xyz; vWY = waveHeight(tw.xz);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vSplat; varying vec3 vTW; varying float vWY; uniform sampler2D uRock; uniform sampler2D uNoise; uniform sampler2D uFoam;
        uniform float uTime; uniform vec3 uUWColor; uniform float uUWDensity; uniform float uCamUnder; uniform float uSunI;`)
      .replace('#include <map_fragment>', `
        vec2 tuv = vTW.xz * 0.16;
        vec3 sandC = texture2D(map, tuv).rgb * vec3(1.08, 1.02, 0.92);
        vec3 rockC = texture2D(uRock, vTW.xz * 0.12 + vTW.y * 0.05).rgb;
        float n = texture2D(uNoise, vTW.xz * 0.02).r;
        vec3 grassC = mix(vec3(0.16, 0.26, 0.07), vec3(0.32, 0.38, 0.12), n) * (0.75 + 0.5*texture2D(uNoise, vTW.xz*0.15).g);
        vec3 col = sandC * vSplat.x + grassC * vSplat.y + rockC * vSplat.z;
        // wet sand band near the water line and darker seabed
        float above = vTW.y - vWY;
        col *= mix(0.62, 1.0, smoothstep(-0.1, 0.55, above));
        diffuseColor.rgb *= col;`)
      .replace('#include <fog_fragment>', `
        {
          float above = vTW.y - vWY;
          // shore foam lines
          float band = smoothstep(0.35, 0.0, abs(above + 0.05)) ;
          float f = texture2D(uFoam, vTW.xz*0.25 + vec2(uTime*0.02, 0.0)).r;
          float lines = smoothstep(0.55, 0.95, sin(above*14.0 - uTime*1.6)*0.5+0.5) * smoothstep(0.6, 0.0, abs(above));
          gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.92,0.95,0.96)*(0.3+0.7*uSunI), clamp((band*0.6 + lines*0.5)*f*1.6, 0.0, 0.85));
          float d = vWY - vTW.y;
          if (d > 0.0) {
            float ca = texture2D(uNoise, vTW.xz*0.11 + vec2(uTime*0.021, uTime*0.013)).r;
            float cb = texture2D(uNoise, vTW.xz*0.143 - vec2(uTime*0.017, -uTime*0.024)).g;
            float caus = pow(clamp(1.0 - abs(ca-cb)*3.2, 0.0, 1.0), 7.0);
            gl_FragColor.rgb += gl_FragColor.rgb * caus * 2.4 * uSunI * exp(-d*0.12);
            if (uCamUnder < 0.5) gl_FragColor.rgb = mix(gl_FragColor.rgb, uUWColor * mix(1.0, 0.3, smoothstep(3.0, 28.0, d)), 1.0 - exp(-d*0.32));
          }
        }
        #include <fog_fragment>`);
  };
  m.customProgramCacheKey = () => 'terrain';
  return m;
}

function grassTex() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  for (let i = 0; i < 70; i++) {
    const x = 6 + Math.random() * 116, h = 40 + Math.random() * 80, lean = (Math.random() - 0.5) * 50;
    g.strokeStyle = `hsl(${62 + Math.random() * 34}, ${35 + Math.random() * 25}%, ${24 + Math.random() * 24}%)`;
    g.lineWidth = 0.8 + Math.random() * 1.6; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x, 128); g.quadraticCurveTo(x + lean * 0.3, 128 - h * 0.5, x + lean, 128 - h); g.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function palmVariant(seed) {
  const rnd = mulberry32(seed);
  const H = 5.5 + rnd() * 3.5, lean = 0.8 + rnd() * 1.6;
  const pts = [];
  for (let i = 0; i <= 8; i++) { const t = i / 8; pts.push(new THREE.Vector3(lean * t * t, H * t, 0)); }
  const curve = new THREE.CatmullRomCurve3(pts);
  const tube = new THREE.TubeGeometry(curve, 24, 0.17, 9, false);
  // taper + ring bumps
  const p = tube.attributes.position, uv = tube.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const t = uv.getX(i);
    const c = curve.getPoint(t);
    const v = new THREE.Vector3(p.getX(i), p.getY(i), p.getZ(i)).sub(c);
    const s = lerp(1.25, 0.65, t) * (1 + 0.06 * Math.sin(t * 90));
    v.multiplyScalar(s); p.setXYZ(i, c.x + v.x, c.y + v.y, c.z + v.z);
    uv.setXY(i, uv.getY(i) * 2, t * H * 0.8);
  }
  tube.computeVertexNormals();
  const top = curve.getPoint(1);
  const fronds = [];
  const n = 9 + Math.floor(rnd() * 4);
  for (let i = 0; i < n; i++) {
    const g = new THREE.PlaneGeometry(0.9, 3.2, 1, 8);
    const pa = g.attributes.position;
    const droop = 0.9 + rnd() * 0.9;
    for (let k = 0; k < pa.count; k++) {
      const y = pa.getY(k) + 1.6; // 0..3.2 along frond
      const t = y / 3.2;
      pa.setXYZ(k, pa.getX(k) * (1 - t * 0.5), y, -droop * t * t * 2.2 + Math.abs(pa.getX(k)) * 0.35);
    }
    g.rotateX(-Math.PI / 2 + 0.35 + rnd() * 0.3);
    g.rotateY((i / n) * Math.PI * 2 + rnd() * 0.3);
    g.translate(top.x, top.y - 0.1, top.z);
    fronds.push(g);
  }
  const fr = merge(fronds); fr.computeVertexNormals();
  const coco = [];
  for (let i = 0; i < 4; i++) { const s = new THREE.SphereGeometry(0.13, 8, 6); s.translate(top.x + Math.cos(i * 1.7) * 0.22, top.y - 0.3, top.z + Math.sin(i * 1.7) * 0.22); coco.push(s); }
  return { trunk: tube, fronds: fr, coco: merge(coco), top, H };
}

function initShared() {
  if (terrainMat) return;
  terrainMat = makeTerrainMat();
  grassMat = plain(0xd8e0c0, { map: grassTex(), alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.95, key: 'grass' });
  palmVariants = [11, 23, 37, 51].map(palmVariant);
  coralMats = [0xe2725b, 0xf2b84b, 0xb35ea8, 0x5ec2b7, 0xe6e2d3].map((c) => plain(c, { roughness: 0.8, key: 'coral' + c }));
  const bg = [];
  for (let i = 0; i < 9; i++) {
    const g = new THREE.PlaneGeometry(0.5, 1.6, 1, 4);
    const pa = g.attributes.position; for (let k = 0; k < pa.count; k++) { const t = (pa.getY(k) + 0.8) / 1.6; pa.setZ(k, -t * t * 0.6); }
    g.translate(0, 0.8, 0); g.rotateX(-0.6); g.rotateY((i / 9) * Math.PI * 2); bg.push(g);
  }
  bushGeo = merge(bg);
}

const KIND_YIELD = {
  rock: { item: 'stone', n: [1, 2], uses: 3, hold: 1.2, label: 'Gather Stone' },
  ore: { item: 'ore', n: [1, 2], uses: 3, hold: 1.6, label: 'Mine Metal Ore' },
  clay: { item: 'clay', n: [1, 2], uses: 3, hold: 1.1, label: 'Dig Clay' },
  sand: { item: 'sand', n: [1, 2], uses: 3, hold: 1.0, label: 'Scoop Sand' },
  seaweed: { item: 'seaweed', n: [1, 2], uses: 2, hold: 0.8, label: 'Pick Seaweed' },
  scrap: { item: 'scrap', n: [1, 2], uses: 1, hold: 1.0, label: 'Salvage Scrap' },
  bush: { item: 'mango', n: [1, 2], uses: 1, hold: 0.6, label: 'Pick Wild Mango' },
  coconut: { item: 'coconut', n: [1, 1], uses: 1, hold: 0.4, label: 'Take Coconut' },
  chest: { item: null, uses: 1, hold: 0.8, label: 'Open Cache' },
  beacon: { item: null, uses: 1, hold: 2.0, label: 'Light the Beacon' }
};

class Island {
  constructor(pos, seed, type, size) {
    initShared();
    this.pos = pos.clone(); this.seed = seed; this.type = type;
    const rnd = this.rnd = mulberry32(seed);
    this.R = size || (type === 'vesper' ? 46 : 34 + rnd() * 22);
    this.peak = type === 'rocky' ? 9 + rnd() * 7 : type === 'vesper' ? 14 : 3 + rnd() * 4;
    this.group = new THREE.Group(); this.group.position.copy(this.pos);
    this.nodes = []; this.trees = []; this.colliders = [];
    this.buildTerrain();
    this.populate();
  }
  coastR(a) { return this.R * (1 + 0.16 * (fbm2(Math.cos(a) * 1.3 + 7, Math.sin(a) * 1.3 + this.seed % 97, 3) - 0.5) * 2 + 0.06 * Math.sin(a * 3 + this.seed)); }
  heightFn(x, z) {
    const r = Math.hypot(x, z), a = Math.atan2(z, x);
    const cr = this.coastR(a);
    const t = r / cr;
    let h;
    const hn = fbm2(x * 0.045 + this.seed, z * 0.045, 4);
    if (t < 1) {
      const beach = clamp((1 - t) / 0.22, 0, 1) * 1.1;
      const hill = this.peak * Math.pow(smoothstep(0.82, 0.0, t), 1.4) * (0.55 + 0.9 * hn);
      h = beach + hill;
      if (this.type === 'rocky') h += Math.pow(smoothstep(0.75, 0.2, t), 2) * fbm2(x * 0.12, z * 0.12, 3, 3) * 4;
    } else {
      const k = t - 1;
      h = -k * cr * 0.16 - Math.pow(Math.max(0, k - 0.55), 2) * cr * 0.9;
      h += (fbm2(x * 0.1, z * 0.1 + this.seed, 3) - 0.5) * 1.2 * Math.min(1, k * 4);
    }
    return Math.max(h, -45);
  }
  buildTerrain() {
    const S = this.R * 2.5, N = G.quality === 'low' ? 72 : 110;
    this.S = S; this.N = N;
    const geo = new THREE.PlaneGeometry(S * 2, S * 2, N, N); geo.rotateX(-Math.PI / 2);
    const p = geo.attributes.position;
    const splat = new Float32Array(p.count * 3);
    this.hf = new Float32Array(p.count);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i);
      const h = this.heightFn(x, z);
      p.setY(i, h); this.hf[i] = h;
    }
    geo.computeVertexNormals();
    const nrm = geo.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      const h = p.getY(i), slope = 1 - nrm.getY(i);
      const x = p.getX(i), z = p.getZ(i);
      let rock = smoothstep(0.25, 0.5, slope) + (this.type === 'rocky' ? smoothstep(3, 8, h) * 0.6 : 0);
      let grass = smoothstep(1.3, 2.4, h) * (1 - rock) * (0.6 + 0.4 * fbm2(x * 0.08, z * 0.08, 2));
      rock = clamp(rock, 0, 1); grass = clamp(grass, 0, 1 - rock);
      splat[i * 3] = clamp(1 - rock - grass, 0, 1); splat[i * 3 + 1] = grass; splat[i * 3 + 2] = rock;
    }
    geo.setAttribute('aSplat', new THREE.BufferAttribute(splat, 3));
    const m = new THREE.Mesh(geo, terrainMat);
    m.receiveShadow = true; m.castShadow = true;
    this.group.add(m); this.terrain = m;
  }
  // bilinear height lookup matching the rendered mesh (local coords)
  groundLocal(x, z) {
    const S = this.S, N = this.N;
    const fx = (x + S) / (2 * S) * N, fz = (z + S) / (2 * S) * N;
    if (fx < 0 || fz < 0 || fx >= N || fz >= N) return null;
    const ix = Math.floor(fx), iz = Math.floor(fz), tx = fx - ix, tz = fz - iz;
    const W = N + 1;
    const a = this.hf[iz * W + ix], b = this.hf[iz * W + ix + 1], c = this.hf[(iz + 1) * W + ix], d = this.hf[(iz + 1) * W + ix + 1];
    return lerp(lerp(a, b, tx), lerp(c, d, tx), tz);
  }
  randLand(minH, maxH, tries = 40) {
    const rnd = this.rnd;
    for (let i = 0; i < tries; i++) {
      const a = rnd() * Math.PI * 2, r = rnd() * this.R * 1.5;
      const x = Math.cos(a) * r, z = Math.sin(a) * r; const h = this.groundLocal(x, z);
      if (h !== null && h >= minH && h <= maxH) return new THREE.Vector3(x, h, z);
    }
    return null;
  }
  addNode(kind, p, obj, r = 0.8) {
    const y = KIND_YIELD[kind];
    const n = { kind, pos: p.clone(), r, uses: y.uses, obj, isle: this };
    this.nodes.push(n);
    if (obj) { obj.position.copy(p); this.group.add(obj); obj.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); }
    return n;
  }
  populate() {
    const rnd = this.rnd;
    // palms
    const nPalm = this.type === 'rocky' ? 5 : Math.floor(this.R / 3.2);
    for (let i = 0; i < nPalm; i++) {
      const p = this.randLand(0.7, this.type === 'rocky' ? 6 : 99); if (!p) continue;
      const v = palmVariants[Math.floor(rnd() * palmVariants.length)];
      const tree = new THREE.Group();
      const trunk = mesh(v.trunk, MAT.bark); const fr = mesh(v.fronds, MAT.leaf); const co = mesh(v.coco, MAT.coconut);
      fr.castShadow = true; tree.add(trunk, fr, co);
      tree.position.copy(p).add(new THREE.Vector3(0, -0.2, 0));
      tree.rotation.y = Math.atan2(p.x, p.z) - Math.PI / 2 + (rnd() - 0.5) * 0.8;
      this.group.add(tree);
      const t = { obj: tree, fronds: fr, pos: p.clone(), hp: 3, phase: rnd() * 10, top: v.top.clone(), falling: 0, isle: this };
      this.trees.push(t);
      this.colliders.push({ x: p.x, z: p.z, r: 0.35, tree: t });
      // fallen coconuts
      if (rnd() < 0.5) { const cp = p.clone().add(new THREE.Vector3(rnd() * 2 - 1, 0, rnd() * 2 - 1)); cp.y = this.groundLocal(cp.x, cp.z) + 0.08; this.addNode('coconut', cp, mesh(new THREE.SphereGeometry(0.12, 8, 6), MAT.coconut), 0.5); }
    }
    // fruit bushes
    for (let i = 0; i < 3 + Math.floor(rnd() * 4); i++) {
      const p = this.randLand(1.2, 99); if (!p) continue;
      const b = group(mesh(bushGeo, MAT.leaf));
      for (let k = 0; k < 4; k++) { const m = mesh(new THREE.SphereGeometry(0.07, 8, 6), MAT.mango); m.scale.y = 1.3; m.position.set(Math.cos(k * 1.6) * 0.4, 0.55 + (k % 2) * 0.2, Math.sin(k * 1.6) * 0.4); b.add(m); }
      b.scale.setScalar(0.9 + rnd() * 0.5);
      this.addNode('bush', p, b, 1.0);
    }
    // grass (instanced crossed quads)
    const nG = G.quality === 'low' ? 120 : 360;
    const gq = merge([new THREE.PlaneGeometry(0.7, 0.42).translate(0, 0.2, 0), new THREE.PlaneGeometry(0.7, 0.42).translate(0, 0.2, 0).rotateY(Math.PI / 3), new THREE.PlaneGeometry(0.7, 0.42).translate(0, 0.2, 0).rotateY(-Math.PI / 3)]);
    const gi = new THREE.InstancedMesh(gq, grassMat, nG); let gc = 0;
    const mtx = new THREE.Matrix4();
    for (let i = 0; i < nG * 2 && gc < nG; i++) {
      const p = this.randLand(1.0, 99, 6); if (!p) continue;
      const s = 0.7 + rnd() * 0.8; mtx.compose(p, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * 6), new THREE.Vector3(s, s, s));
      gi.setMatrixAt(gc++, mtx);
    }
    gi.count = gc; gi.receiveShadow = true; this.group.add(gi);
    // boulders & ore
    const nRock = this.type === 'rocky' ? 12 : 6;
    for (let i = 0; i < nRock; i++) {
      const p = this.randLand(0.2, 99); if (!p) continue;
      const ore = rnd() < (this.type === 'rocky' ? 0.5 : 0.35);
      const r = 0.45 + rnd() * 0.5;
      const g = group(mesh(rockGeo(r, Math.floor(rnd() * 1000), 1, 0.7), MAT.rock));
      if (ore) for (let k = 0; k < 6; k++) { const b = mesh(rockGeo(r * 0.18, k + 5, 0, 1), MAT.rust); b.position.set(Math.cos(k * 1.1) * r * 0.75, r * 0.25 + (k % 3) * 0.1, Math.sin(k * 1.1) * r * 0.75); g.add(b); }
      p.y -= r * 0.25;
      this.addNode(ore ? 'ore' : 'rock', p, g, r + 0.4);
      this.colliders.push({ x: p.x, z: p.z, r: r * 0.9 });
    }
    // seabed: sand, clay, seaweed, scrap, coral
    for (let i = 0; i < 7; i++) { const p = this.randLand(-9, -1.2); if (!p) continue; const m = mesh(new THREE.SphereGeometry(0.7, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), MAT.sand); m.scale.y = 0.4; this.addNode('sand', p, group(m), 1.0); }
    for (let i = 0; i < 6; i++) { const p = this.randLand(-10, -1.5); if (!p) continue; const m = mesh(rockGeo(0.55, i + 70, 1, 0.45), MAT.clay); this.addNode('clay', p, group(m), 1.0); }
    for (let i = 0; i < 8; i++) {
      const p = this.randLand(-9, -1.6); if (!p) continue;
      const g = group(); const nb = 5 + Math.floor(rnd() * 5);
      for (let k = 0; k < nb; k++) { const h = 1.2 + rnd() * 2.2; const r = mesh(new THREE.PlaneGeometry(0.12, h, 1, 6), MAT.seaweed); r.position.set(rnd() - 0.5, h / 2, rnd() - 0.5); r.rotation.y = rnd() * 3; g.add(r); }
      g.userData.sway = true; this.addNode('seaweed', p, g, 0.9);
    }
    for (let i = 0; i < 4; i++) { const p = this.randLand(-12, -2); if (!p) continue; const g = group(); for (let k = 0; k < 3; k++) { const s = mesh(new THREE.PlaneGeometry(0.6, 0.4, 3, 2), MAT.rust); s.rotation.set(-Math.PI / 2 + rnd(), rnd() * 3, rnd()); s.material = MAT.rust; s.position.set(rnd() - 0.5, 0.1, rnd() - 0.5); g.add(s); } this.addNode('scrap', p, g, 0.9); }
    for (let i = 0; i < 16; i++) {
      const p = this.randLand(-11, -1.4); if (!p) continue;
      const g = group(); const mat = coralMats[Math.floor(rnd() * coralMats.length)];
      if (rnd() < 0.5) { for (let k = 0; k < 6; k++) { const b = mesh(cylGeo(0.03, 0.06, 0.6 + rnd() * 0.6, 5), mat); b.position.set((rnd() - 0.5) * 0.4, 0.3, (rnd() - 0.5) * 0.4); b.rotation.set((rnd() - 0.5) * 1.2, 0, (rnd() - 0.5) * 1.2); g.add(b); } }
      else { const b = mesh(new THREE.SphereGeometry(0.4 + rnd() * 0.3, 10, 8), mat); b.scale.y = 0.6; g.add(b); }
      g.position.copy(p); this.group.add(g);
    }
    // loot cache on the beach
    const cp = this.randLand(0.8, 2.5) || this.randLand(0.5, 99);
    if (cp && this.type !== 'vesper') {
      const c = crateModel(false); c.position.y = 0.27;
      const gg = group(c); gg.rotation.y = rnd() * 6;
      this.addNode('chest', cp, gg, 1.0);
      this.colliders.push({ x: cp.x, z: cp.z, r: 0.5 });
    }
    if (this.type === 'wreck') this.buildWreck();
    if (this.type === 'vesper') this.buildVesper();
  }
  buildWreck() {
    const rnd = this.rnd;
    const p = this.randLand(0.3, 1.5) || new THREE.Vector3(this.R * 0.8, 0.5, 0);
    const hull = new THREE.Group();
    const L = 9;
    for (let i = 0; i < 9; i++) {
      const a = -Math.PI * 0.1 + (i / 8) * Math.PI * 0.9;
      const g = new THREE.CylinderGeometry(2.2, 2.2, L, 18, 1, true, a, 0.22);
      const m = mesh(g, MAT.woodDark); m.material = MAT.woodDark; m.rotation.z = Math.PI / 2; hull.add(m);
    }
    for (let i = 0; i < 5; i++) { const r = mesh(new THREE.TorusGeometry(2.2, 0.08, 5, 20, Math.PI), MAT.wood); r.rotation.y = Math.PI / 2; r.position.x = -L / 2 + 1 + i * 1.8; r.rotation.z = Math.PI; hull.add(r); }
    hull.position.copy(p).add(new THREE.Vector3(0, 0.3, 0)); hull.rotation.set(0.25, rnd() * 6, 0.6);
    hull.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    this.group.add(hull);
    for (let i = 0; i < 2; i++) { const c = crateModel(false); c.position.y = 0.27; const cp = p.clone().add(new THREE.Vector3(rnd() * 4 - 2, 0, rnd() * 4 - 2)); cp.y = this.groundLocal(cp.x, cp.z) || 0.5; this.addNode('chest', cp, group(c), 1.0); }
  }
  buildVesper() {
    // a tall abandoned signal tower on a rocky outcrop
    const g = new THREE.Group();
    const base = this.groundLocal(0, 0) || 10;
    const H = 26;
    const legMat = MAT.rust;
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; const leg = mesh(cylGeo(0.25, 0.35, H, 8), legMat); leg.position.set(Math.cos(a) * 2.2, H / 2, Math.sin(a) * 2.2); leg.rotation.set(Math.sin(a) * -0.07, 0, Math.cos(a) * 0.07); g.add(leg); }
    for (let k = 1; k < 6; k++) { const ring = mesh(new THREE.TorusGeometry(2.4 - k * 0.22, 0.09, 5, 4), legMat); ring.rotation.x = Math.PI / 2; ring.rotation.z = Math.PI / 4; ring.position.y = k * 4.2; g.add(ring); }
    const deck = mesh(cylGeo(3, 3, 0.4, 16), MAT.darkIron); deck.position.y = H; g.add(deck);
    const lamp = mesh(lathe([[0, 0], [1.2, 0], [1.2, 1.8], [0.9, 2.3], [0, 2.4]], 16), MAT.glass); lamp.position.y = H + 0.2; g.add(lamp);
    this.beaconLight = mesh(new THREE.SphereGeometry(0.7, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.4, 0.4, 0.4) })); this.beaconLight.position.y = H + 1.2; g.add(this.beaconLight);
    this.beaconPoint = new THREE.PointLight(0xffc070, 0, 120, 1.6); this.beaconPoint.position.y = H + 1.2; g.add(this.beaconPoint);
    g.position.set(0, base - 0.5, 0);
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    this.group.add(g); this.tower = g;
    // console at the base
    const con = group(mesh(new THREE.BoxGeometry(1, 1.1, 0.6), MAT.darkIron), tf(mesh(new THREE.PlaneGeometry(0.5, 0.3), new THREE.MeshBasicMaterial({ color: new THREE.Color(2, 0.4, 0.2) })), 0, 0.3, 0.31));
    const cpos = new THREE.Vector3(3.6, base, 0.5); cpos.y = this.groundLocal(cpos.x, cpos.z) + 0.55;
    this.addNode('beacon', cpos, con, 1.4);
    this.colliders.push({ x: 0, z: 0, r: 3.0 });
  }
  setBeacon(on) { this.lit = on; }
  update(dt) {
    const wind = G.env ? G.env.wind : 0.4;
    for (const t of this.trees) {
      if (t.falling > 0) {
        t.falling += dt;
        const k = Math.min(1, t.falling / 1.6);
        t.obj.rotation.z = -k * k * 1.45;
        if (k >= 1 && !t.landed) { t.landed = true; audio.play('thud', { pos: _v.copy(t.pos).add(this.pos), vol: 1, rate: 0.6 }); particles.splinters(_v, 20, [0.4, 0.5, 0.25]); }
        if (t.falling > 3.5) { this.group.remove(t.obj); t.gone = true; }
        continue;
      }
      t.fronds.rotation.z = Math.sin(G.t * 1.2 + t.phase) * 0.015 * (1 + wind);
      t.fronds.rotation.x = Math.sin(G.t * 0.9 + t.phase * 2) * 0.01 * (1 + wind);
    }
    this.trees = this.trees.filter((t) => !t.gone);
    for (const n of this.nodes) if (n.obj && n.obj.userData.sway) n.obj.children.forEach((c, i) => { c.rotation.z = Math.sin(G.t * 1.3 + i) * 0.2; });
    if (this.type === 'vesper' && this.beaconLight) {
      const on = this.lit;
      const pulse = on ? 4 + Math.sin(G.t * 3) * 2 : 0.3 + Math.max(0, Math.sin(G.t * 1.5)) * 0.8;
      this.beaconLight.material.color.setRGB(pulse * 1.0, pulse * 0.6, pulse * 0.25);
      this.beaconPoint.intensity = on ? 60 : 0;
    }
  }
  collide(pos, r) {
    for (const c of this.colliders) {
      if (c.tree && c.tree.falling) continue;
      const dx = pos.x - c.x, dz = pos.z - c.z, d = Math.hypot(dx, dz), rr = r + c.r;
      if (d < rr && d > 1e-4) { pos.x = c.x + (dx / d) * rr; pos.z = c.z + (dz / d) * rr; }
    }
  }
}

export const islands = {
  list: [], nextAt: 520, count: 0,
  init(scene) { this.scene = scene; },
  spawn(pos, type, seed) {
    const is = new Island(pos, seed || Math.floor(Math.random() * 1e6), type);
    this.scene.add(is.group);
    this.list.push(is); this.count++;
    return is;
  },
  remove(is) { this.scene.remove(is.group); this.list.splice(this.list.indexOf(is), 1); },
  clear() { for (const is of this.list.slice()) this.remove(is); },

  update(dt, flow) {
    const fl = Math.hypot(flow.x, flow.y);
    for (const is of this.list) {
      if (is.type !== 'vesper') { is.pos.x += flow.x * dt; is.pos.z += flow.y * dt; }
      is.group.position.copy(is.pos);
      const d = Math.hypot(is.pos.x, is.pos.z);
      is.visibleDist = d;
      if (d < 900) is.update(dt);
      is.group.visible = d < 2600;
    }
    // despawn islands left far behind
    for (const is of this.list.slice()) if (is.type !== 'vesper' && Math.hypot(is.pos.x, is.pos.z) > 950 && (is.pos.x * flow.x + is.pos.z * flow.y) > 0) this.remove(is);
    // spawn new ones upstream
    if (fl > 0.5 && G.state.travel > this.nextAt && this.list.filter((i) => i.type !== 'vesper').length < 2) {
      const ux = -flow.x / fl, uz = -flow.y / fl;
      const side = Math.random() < 0.5 ? -1 : 1;
      const lat = side * rand(55, 85);
      const pos = new THREE.Vector3(ux * 760 - uz * lat, 0, uz * 760 + ux * lat);
      const n = G.state.islandsSeen || 0;
      const type = n === 0 ? 'atoll' : (n % 3 === 1 ? 'rocky' : n % 3 === 2 ? 'wreck' : 'atoll');
      this.spawn(pos, type);
      G.state.islandsSeen = n + 1;
      this.nextAt = G.state.travel + rand(950, 1350);
      G.bus.emit('island:spawned');
    }
    ocean.setIsles(this.list.filter((i) => Math.hypot(i.pos.x, i.pos.z) < 700).map((i) => ({ pos: i.pos, shoreR: i.R * 1.05, shelfR: i.R * 1.75 })));
  },

  groundAt(wx, wz) {
    for (const is of this.list) {
      const lx = wx - is.pos.x, lz = wz - is.pos.z;
      if (Math.abs(lx) > is.S || Math.abs(lz) > is.S) continue;
      const h = is.groundLocal(lx, lz);
      if (h !== null && h > -40) return { h, isle: is };
    }
    return null;
  },
  nearest() {
    let best = null, bd = Infinity;
    for (const is of this.list) { const d = Math.hypot(is.pos.x, is.pos.z) - is.R; if (d < bd) { bd = d; best = is; } }
    return best ? { isle: best, dist: bd } : null;
  },
  // raft cannot sail through land: returns overlap push vector for flow correction
  raftBlock(raftR) {
    for (const is of this.list) {
      const d = Math.hypot(is.pos.x, is.pos.z);
      const minD = is.R * 1.12 + raftR;
      if (d < minD) {
        const nx = is.pos.x / d, nz = is.pos.z / d;
        is.pos.x = nx * minD; is.pos.z = nz * minD;
        return true;
      }
    }
    return false;
  },
  rayTree(o, d, max) {
    let best = null, bt = max;
    for (const is of this.list) for (const t of is.trees) {
      if (t.falling) continue;
      const base = _v.copy(t.pos).add(is.pos);
      for (let h = 0.4; h < 2.4; h += 0.4) {
        const c = base.clone(); c.y += h;
        const tt = c.clone().sub(o).dot(d); if (tt < 0 || tt > bt) continue;
        const q = o.clone().addScaledVector(d, tt);
        if (q.distanceTo(c) < 0.5) { best = t; bt = tt; }
      }
    }
    return best;
  },
  chop(t, dmg) {
    const wp = _v.copy(t.pos).add(t.isle.pos); wp.y += 1.3;
    audio.play('chop', { pos: wp, vol: 0.9 }); particles.splinters(wp, 8, [0.5, 0.42, 0.3]);
    t.hp -= 1;
    t.obj.rotation.z = -0.03;
    setTimeout(() => { if (!t.falling) t.obj.rotation.z = 0; }, 90);
    if (t.hp <= 0 && !t.falling) {
      t.falling = 0.001;
      audio.play('wood_break', { pos: wp, vol: 0.8, rate: 0.7 });
      G.bus.emit('treefell');
      const give = { plank: 3 + Math.floor(Math.random() * 2), leaf: 3 + Math.floor(Math.random() * 3), coconut: Math.floor(Math.random() * 3) };
      G.bus.emit('give', give, 'Palm tree');
    }
  }
};
export { KIND_YIELD };
