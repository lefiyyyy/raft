// Boot: SDK, renderer, asset loading, systems, main loop.
import * as THREE from 'three';
import { G } from './core/ctx.js';
import { sdk } from './core/sdk.js';
import { input } from './core/input.js';
import { audio } from './core/audio.js';
import { loadTextures } from './core/assets.js';
import { env } from './world/env.js';
import { ocean } from './world/ocean.js';
import { particles } from './world/particles.js';
import { post } from './world/post.js';
import { game } from './game/game.js';
import { buildIcons } from './ui/icons.js';
import { ui } from './ui/ui.js';
import { juice } from './ui/juice.js';
import { profile } from './game/profile.js';
import { cosmetics } from './game/cosmetics.js';
import { touch } from './ui/touch.js';
import { player } from './game/player.js';
import { U } from './core/shared.js';
import { shark } from './game/shark.js';
import { islands } from './world/islands.js';
import { raft, edgeKey } from './game/raft.js';
import { pets } from './game/pets.js';
import { tutorial } from './game/tutorial.js';
import { fauna } from './world/fauna.js';
import { byId } from './game/shopdata.js';
import { inv } from './game/inventory.js';
import { debris } from './world/debris.js';
import { tools, view as toolView } from './game/tools.js';
import { progress } from './game/progress.js';
import { STATIONS } from './game/stations.js';

const TIPS = [
  'Hold the mouse button to charge your hook, release to throw.',
  'Barrels hide rare loot — circuit boards, blueprints, seeds.',
  'Boil seawater in a purifier. Never drink it straight.',
  'Strike the shark when it bites your raft and it will flee.',
  'Drop anchor beside an island before you swim ashore.',
  'At night, glimmerfish rise. They heal more than any meal.',
  'Gnash comes back after every defeat — bigger each time.'
];

function setLoading(p, text) {
  const bar = document.querySelector('#loading .bar i'); if (bar) bar.style.width = Math.round(p * 100) + '%';
  if (text) { const t = document.querySelector('#loading .tip'); if (t) t.textContent = text; }
}

function pickQuality() {
  const q = G.settings.quality;
  if (q && q !== 'auto') return q;
  const mem = navigator.deviceMemory || 8; const cores = navigator.hardwareConcurrency || 8;
  if (G.isTouch) return mem <= 3 || cores <= 4 ? 'low' : 'medium'; // dynamic resolution trims the rest
  if (mem <= 4 || cores <= 4) return 'medium';
  return 'high';
}

async function boot() {
  setLoading(0.02, TIPS[Math.floor(Math.random() * TIPS.length)]);
  await sdk.init();
  sdk.loadingStart();
  profile.load();
  G.isTouch = sdk.deviceType() !== 'desktop' || /[?&]touch\b/.test(location.search);
  // settings saved before quality detection
  try { const s = JSON.parse(sdk.dataGet('driftwake_settings_v1') || 'null'); if (s) Object.assign(G.settings, s); } catch (e) { /* ignore */ }
  G.quality = pickQuality();
  if (G.isTouch) document.documentElement.classList.add('touch-ui');

  const container = document.getElementById('game');
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', stencil: false, alpha: false });
  } catch (e) {
    document.querySelector('#loading .tip').textContent = 'Your browser could not start WebGL. Please enable hardware acceleration or try another browser.';
    return;
  }
  G.renderer = renderer;
  const maxDpr = G.quality === 'ultra' ? 2 : G.quality === 'high' ? 1.5 : G.quality === 'medium' ? (G.isTouch ? 1.5 : 1.25) : (G.isTouch ? 1.35 : 1);
  G.dprMax = Math.min(window.devicePixelRatio || 1, maxDpr); G.dprScale = 1;
  renderer.setPixelRatio(G.dprMax);
  const viewSize = () => { const r = container.getBoundingClientRect(); return [Math.max(1, Math.round(r.width || window.innerWidth)), Math.max(1, Math.round(r.height || window.innerHeight))]; };
  let [vw, vh] = viewSize();
  renderer.setSize(vw, vh);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.9;
  renderer.shadowMap.enabled = G.quality !== 'low';
  renderer.shadowMap.type = THREE.PCFShadowMap;
  container.appendChild(renderer.domElement);
  renderer.domElement.tabIndex = 0;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(G.settings.fov, vw / vh, 0.06, 6000);
  // Portrait screens get a wider vertical field of view so the sides aren't cropped away.
  const fovFor = (aspect) => aspect >= 1 ? G.settings.fov : Math.min(100, G.settings.fov + (1 - aspect) * 34);
  camera.fov = fovFor(vw / vh); camera.updateProjectionMatrix();
  G.applyFov = () => { camera.fov = fovFor(camera.aspect); camera.updateProjectionMatrix(); };
  camera.position.set(0, 2, 6);
  G.scene = scene; G.camera = camera; G.env = env;
  input.init(renderer.domElement);

  // audio decode can run while the context is still suspended
  audio.init();
  const audioP = audio.loadAll();

  await loadTextures(renderer, (p) => setLoading(0.05 + p * 0.55));
  setLoading(0.62, 'Building the sea…');
  await new Promise((r) => setTimeout(r, 0));
  cosmetics.applyEquipped();
  env.init(scene, renderer);
  ocean.init(scene, renderer);
  particles.init(scene);
  game.init(scene, camera);
  setLoading(0.8, 'Carving icons…');
  await new Promise((r) => setTimeout(r, 0));
  buildIcons(renderer);
  ui.init();
  if (G.isTouch) { touch.init(document.getElementById('ui'), ui); ui.touch = touch; touch.setVisible(false); }
  post.init(renderer, scene, camera, G.viewScene, G.viewCam);
  post.setSize(vw, vh);
  setLoading(0.92, 'Warming up shaders…');
  // compile + first frames
  env.follow(camera, new THREE.Vector3(), 1);
  game.update(0.016);
  renderer.compile(scene, camera);
  post.render();
  setLoading(1);

  ui.open('title');
  if (location.search.includes('debug')) window.__dw = { juice, STATIONS, input, G, game, shark, islands, raft, player, env, inv, ui, debris, tools, progress, ocean, camera, THREE, post, U, profile, cosmetics, particles, renderer, audio, sdk, edgeKey, pets, fauna, byId, toolView, tutorial };
  const ld = document.getElementById('loading');
  ld.style.opacity = 0; setTimeout(() => ld.remove(), 700);
  sdk.loadingStop();
  audioP.then(() => {});

  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', () => setTimeout(onResize, 120));
  if (window.visualViewport) window.visualViewport.addEventListener('resize', onResize);
  if (window.ResizeObserver) new ResizeObserver(onResize).observe(container);
  onResize();
  document.addEventListener('visibilitychange', () => { if (document.hidden) game.save(); });
  window.addEventListener('pagehide', () => game.save());
  window.addEventListener('beforeunload', () => game.save());
  G.bus.on('settings', () => G.applyFov());

  let last = performance.now(), fpsAcc = 0, fpsN = 0, adaptT = 0;
  const sunProj = new THREE.Vector3(), camFwd = new THREE.Vector3();
  let thumbCanvas = null;
  G.fps = 60;
  const frame = (now) => {
    requestAnimationFrame(frame);
    let dt = (now - last) / 1000; last = now;
    if (dt > 0.1) dt = 0.1;
    if (dt <= 0) return;
    G.dt = dt; G.realT += dt; G.frame++;
    // fps + dynamic resolution
    fpsAcc += dt; fpsN++;
    if (fpsAcc > 1) { G.fps = fpsN / fpsAcc; fpsAcc = 0; fpsN = 0; }
    adaptT += dt;
    if (adaptT > 2.5 && G.started && G.settings.quality === 'auto') {
      adaptT = 0;
      let s = G.dprScale;
      if (G.fps < 42) s = Math.max(0.55, s - 0.12); else if (G.fps > 57 && s < 1) s = Math.min(1, s + 0.08);
      if (s !== G.dprScale) { G.dprScale = s; renderer.setPixelRatio(G.dprMax * s); post.setSize(vw, vh); }
    }
    if ((G.frame & 15) === 0) { const [w2, h2] = viewSize(); if (w2 !== vw || h2 !== vh) onResize(); }
    if (sdk.adPlaying) { input.endFrame(); return; }
    let sdt = dt * (G.timeScale || 1);
    if (G.hitstop > 0) { G.hitstop -= dt; sdt *= 0.08; }
    if (G.slowmo > 0) { G.slowmo -= dt; sdt *= 0.35; }
    game.update(sdt);
    if (G.cineCam) { // scripted camera (trailer capture via ?debug)
      const c = G.cineCam;
      camera.position.copy(c.pos); camera.up.set(0, 1, 0); camera.lookAt(c.look);
      if (c.roll) camera.rotateZ(c.roll);
      if (c.fov) { camera.fov = c.fov; camera.updateProjectionMatrix(); }
      camera.updateMatrixWorld();
      U.uCamUnder.value = c.pos.y < ocean.heightAt(c.pos.x, c.pos.z) ? 1 : 0;
      const under = U.uCamUnder.value > 0.5;
      ocean.abyss.visible = !under; ocean.abyssDome.visible = under;
      if (under) { ocean.abyssDome.position.copy(camera.position); ocean.abyssDome.material.color.copy(env.uwColor).multiplyScalar(0.6); }
    }
    post.viewPass.enabled = !(G.cineCam && !G.cineCam.view);
    juice.update(dt, camera);
    env.follow(camera, player.world.lengthSq() ? player.world : camera.position, dt);
    // post uniforms
    const gu = post.grade.uniforms;
    gu.uTime.value = G.realT;
    gu.uUnder.value += ((U.uCamUnder.value ? 1 : 0) - gu.uUnder.value) * Math.min(1, dt * 10);
    gu.uUWCol.value.copy(env.uwColor);
    G.hurtFlash = Math.max(0, (G.hurtFlash || 0) - dt * 1.6);
    gu.uDamage.value = G.hurtFlash;
    gu.uLowHP.value = G.started ? Math.max(0, 1 - player.hp / 30) : 0;
    gu.uNight.value = env.night;
    {
      const sp = sunProj.copy(env.sunDir).multiplyScalar(1000).add(camera.position).project(camera);
      camera.getWorldDirection(camFwd);
      let vis = camFwd.dot(env.sunDir) > 0 ? Math.max(0, 1 - Math.max(Math.abs(sp.x), Math.abs(sp.y)) * 0.75) : 0;
      vis *= (1 - env.storm) * Math.max(0, Math.min(1, (env.sunElev + 0.02) * 12)) * (U.uCamUnder.value ? 0 : 1) * (1 - env.cover * 0.5);
      gu.uSunPos.value.set(sp.x * 0.5 + 0.5, sp.y * 0.5 + 0.5); gu.uSunVis.value = vis;
    }
    gu.uSat.value = 1.08 - env.storm * 0.25 - (G.started && player.dead ? 0.8 : 0);
    gu.uFade.value = G.started && player.dead ? Math.min(0.7, (gu.uFade.value || 0) + dt * 0.5) : Math.max(0, gu.uFade.value - dt * 2);
    if (U.uCamUnder.value) { scene.fog.color.copy(env.uwColor); scene.fog.density = 0.055 + env.night * 0.02; }
    particles.setScale(renderer.domElement.height / renderer.getPixelRatio() * renderer.getPixelRatio(), scene.fog.color, scene.fog.density);
    ui.update(dt);
    if (!G.skipRender) post.render();
    if (G.wantThumb) { // capture a small world thumbnail right after rendering
      try {
        const tc = thumbCanvas || (thumbCanvas = Object.assign(document.createElement('canvas'), { width: 320, height: 180 }));
        const src = renderer.domElement; const ar = src.width / src.height; let sw = src.width, sh = src.height, sx = 0, sy = 0;
        if (ar > 16 / 9) { sw = sh * 16 / 9; sx = (src.width - sw) / 2; } else { sh = sw * 9 / 16; sy = (src.height - sh) / 2; }
        tc.getContext('2d').drawImage(src, sx, sy, sw, sh, 0, 0, 320, 180);
        profile.updateWorld(G.wantThumb, { thumb: tc.toDataURL('image/jpeg', 0.62) });
      } catch (e) { /* ignore */ }
      G.wantThumb = null;
    }
    input.endFrame();
  };
  requestAnimationFrame(frame);

  function onResize() {
    const [w, h] = viewSize();
    if (w === vw && h === vh && renderer.domElement.width) { /* still refresh layout classes */ }
    vw = w; vh = h;
    camera.aspect = w / h; G.applyFov();
    renderer.setSize(w, h);
    post.setSize(w, h);
    const root = document.documentElement;
    root.classList.toggle('portrait', h > w);
    root.classList.toggle('short', h < 520);
    G.bus.emit('resize', w, h);
  }
}

boot().catch((e) => {
  console.error(e);
  const t = document.querySelector('#loading .tip');
  if (t) t.textContent = 'Something went wrong while loading. Please refresh the page.';
});
