// Main menu: world slots (with thumbnails), the Shop (live 3D previews,
// bundles, daily deal, countdowns) and navigation to settings / controls.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { G } from '../core/ctx.js';
import { audio } from '../core/audio.js';
import { profile } from '../game/profile.js';
import { CATALOG, BUNDLES, CATS, RARITY, byId, bundleValue, dailyDeal, msToMidnight, msToWeekEnd, fmtCountdown } from '../game/shopdata.js';
import { cosmetics } from '../game/cosmetics.js';
import { foundationParts, sailModel, hookModel, flagModel, crateModel, mesh, group, cylGeo, hookHeadModel } from '../game/models.js';
import { crabModel, perchedGullModel } from '../game/pets.js';
import { MAT } from '../core/assets.js';
import { PEARL_SVG } from './juice.js';
import { fmtDist } from '../core/util.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const DIFF = { peaceful: 'Calm', easy: 'Easy', normal: 'Normal', hard: 'Hard' };
const ago = (t) => { const s = (Date.now() - t) / 1000; if (s < 60) return 'just now'; if (s < 3600) return Math.floor(s / 60) + ' min ago'; if (s < 86400) return Math.floor(s / 3600) + ' h ago'; return Math.floor(s / 86400) + ' d ago'; };
const P = (n) => `<span class="pp">${PEARL_SVG}${Number(n).toLocaleString('en-US')}</span>`;

// ---------- 3D preview ----------
const prev = {
  init() {
    if (this.r) return;
    this.canvas = document.createElement('canvas');
    try { this.r = new THREE.WebGLRenderer({ canvas: this.canvas, alpha: true, antialias: true, preserveDrawingBuffer: true }); } catch (e) { this.r = null; return; }
    this.r.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.r.outputColorSpace = THREE.SRGBColorSpace; this.r.toneMapping = THREE.ACESFilmicToneMapping; this.r.toneMappingExposure = 1.05;
    this.scene = new THREE.Scene();
    const pm = new THREE.PMREMGenerator(this.r); this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; this.scene.environmentIntensity = 0.7;
    const key = new THREE.DirectionalLight(0xfff0dd, 2.4); key.position.set(3, 5, 4); this.scene.add(key);
    const rim = new THREE.DirectionalLight(0x8fe8ff, 1.6); rim.position.set(-4, 2, -3); this.scene.add(rim);
    this.cam = new THREE.PerspectiveCamera(30, 1, 0.01, 100);
    this.holder = new THREE.Group(); this.scene.add(this.holder);
    this.thumbs = {};
  },
  model(it) {
    const g = new THREE.Group();
    const raftTile = (n = 2) => {
      const t = new THREE.Group();
      for (let x = 0; x < n; x++) for (let z = 0; z < n; z++) {
        const p = foundationParts((x + z) % 3);
        const tile = group(new THREE.Mesh(p.deck, MAT.planks), new THREE.Mesh(p.beams, MAT.wood), new THREE.Mesh(p.floats, (x + z) % 3 === 0 ? MAT.barrelBlue : (x + z) % 3 === 1 ? MAT.plasticWhite : MAT.log), new THREE.Mesh(p.ropes, MAT.rope));
        tile.position.set((x - (n - 1) / 2) * 1.5, 0, (z - (n - 1) / 2) * 1.5); t.add(tile);
      }
      const water = new THREE.Mesh(new THREE.CircleGeometry(2.6, 40), new THREE.MeshStandardMaterial({ color: 0x0d4a5a, roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.85 }));
      water.rotation.x = -Math.PI / 2; water.position.y = 0.02; t.add(water);
      return t;
    };
    if (it.bundle) {
      const ids = it.items.filter((v, i, a) => a.indexOf(v) === i).slice(0, 4);
      ids.forEach((id, i) => { const m = this.model(byId(id)); const b = new THREE.Box3().setFromObject(m); const s = 1.25 / Math.max(0.01, b.getSize(new THREE.Vector3()).length()); m.scale.multiplyScalar(s); const c = b.getCenter(new THREE.Vector3()).multiplyScalar(s); const col = ids.length > 2 ? i % 2 : i, row = ids.length > 2 ? Math.floor(i / 2) : 0; m.position.set((col - (ids.length > 2 ? 0.5 : (ids.length - 1) / 2)) * 1.15 - c.x, -c.y, (row - (ids.length > 2 ? 0.5 : 0)) * 1.15 - c.z); g.add(m); });
      return g;
    }
    if (it.slot === 'deck' || it.slot === 'float') { const t = raftTile(it.slot === 'float' ? 1 : 2); if (it.slot === 'float') t.scale.setScalar(1.4); g.add(t); }
    else if (it.slot === 'sail') { const t = raftTile(1); const s = sailModel(); t.add(s); g.add(t); }
    else if (it.slot === 'hook') { const h = hookModel(false); h.rotation.set(0.5, 0.6, 0.2); g.add(h); }
    else if (it.slot === 'flag') { const f = flagModel(); g.add(f); }
    else if (it.id === 'pet_crab') { const c = crabModel(); c.scale.setScalar(2.5); g.add(c); }
    else if (it.id === 'pet_gull') { const c = perchedGullModel(); c.scale.setScalar(2.2); g.add(c); }
    else if (it.id === 'boost_lucky') { const h = hookHeadModel(false); h.traverse((o) => { if (o.isMesh) o.material = new THREE.MeshStandardMaterial({ color: 0xffd04a, metalness: 1, roughness: 0.25, emissive: 0x6a4a00, emissiveIntensity: 0.4 }); }); h.scale.setScalar(3); g.add(h); }
    else if (it.id === 'boost_repel') { const c = mesh(cylGeo(0.12, 0.12, 0.42, 20), new THREE.MeshStandardMaterial({ color: 0xd8382a, roughness: 0.35 })); const cap = mesh(cylGeo(0.07, 0.09, 0.1, 16), new THREE.MeshStandardMaterial({ color: 0xeeeeee, metalness: 0.6, roughness: 0.3 })); cap.position.y = 0.26; const band = mesh(cylGeo(0.123, 0.123, 0.1, 20), new THREE.MeshStandardMaterial({ color: 0xf6f0e0 })); g.add(c, cap, band); }
    else if (it.id === 'boost_xp') { const s = mesh(new THREE.SphereGeometry(0.16, 24, 16), new THREE.MeshStandardMaterial({ color: 0xbff5ff, emissive: 0x2ab8c8, emissiveIntensity: 0.7, roughness: 0.1 })); const ring = mesh(new THREE.TorusGeometry(0.24, 0.025, 10, 40), new THREE.MeshStandardMaterial({ color: 0xe1b35c, metalness: 1, roughness: 0.25 })); ring.rotation.x = 1.2; g.add(s, ring); }
    else if (it.id === 'boost_flare') { const c = crateModel(true); g.add(c); }
    else if (it.id === 'boost_kit') { const c = crateModel(false); g.add(c); }
    return g;
  },
  // render model into this.canvas at w×h
  render(it, w, h, rot) {
    if (!this.r) return;
    this.r.setSize(w, h, false);
    while (this.holder.children.length) this.holder.remove(this.holder.children[0]);
    const m = this.model(it); this.holder.add(m);
    this.holder.rotation.y = rot;
    const box = new THREE.Box3().setFromObject(this.holder); const c = box.getCenter(new THREE.Vector3()); const sz = box.getSize(new THREE.Vector3());
    const r = sz.length() * 0.5 + 0.01; const dist = r / Math.tan((this.cam.fov * Math.PI) / 360) * 1.02;
    this.cam.aspect = w / h; this.cam.updateProjectionMatrix();
    this.cam.position.set(c.x + dist * 0.62, c.y + dist * 0.45, c.z + dist * 0.64); this.cam.lookAt(c);
    // apply the item's skin just for this render
    if (it.bundle) it.items.forEach((id) => cosmetics.applyItem(byId(id))); else cosmetics.applyItem(it);
    this.r.render(this.scene, this.cam);
    cosmetics.applyEquipped();
  },
  thumb(it) {
    if (this.thumbs[it.id]) return this.thumbs[it.id];
    if (!this.r) return '';
    this.render(it, 192, 192, 0.6);
    this.thumbs[it.id] = this.canvas.toDataURL('image/png');
    return this.thumbs[it.id];
  }
};

export const menu = {
  tab: 'play', cat: 'Featured', sel: null, timer: null,

  open(root, tab) {
    this.root = root; if (tab) this.tab = tab;
    prev.init();
    this.render();
    clearInterval(this.timer);
    this.timer = setInterval(() => this.tick(), 1000);
    this.spin();
  },
  close() { clearInterval(this.timer); this.timer = null; cancelAnimationFrame(this.raf); this.raf = null; },

  render() {
    const shopBadge = BUNDLES.some((b) => !profile.d.bought[b.id]) ? '<em>SALE</em>' : '';
    const nav = [G.started ? ['resume', 'Resume'] : null, ['play', 'Worlds'], ['shop', 'Shop' + shopBadge], ['settings', 'Settings'], ['controls', 'Controls']].filter(Boolean);
    this.root.innerHTML = `<div class="mm">
      <aside class="mm-side">
        <div class="mm-logo"><div class="w">DRIFTWAKE</div><svg viewBox="0 0 200 14"><path d="M0 7 Q12.5 0 25 7 T50 7 T75 7 T100 7 T125 7 T150 7 T175 7 T200 7" fill="none" stroke="#e1b35c" stroke-width="1.6"/></svg><div class="tag">Survive the open sea</div></div>
        <nav>${nav.map(([k, t]) => `<button class="mm-nav${this.tab === k ? ' on' : ''}" data-nav="${k}">${t}</button>`).join('')}</nav>
        <div class="pearlbox big">${PEARL_SVG}<b>${profile.pearls.toLocaleString('en-US')}</b><span>Pearls</span></div>
        <div class="mm-hint">Earn Pearls from objectives, bounties, achievements, ranks and daily Tide Chests.</div>
      </aside>
      <section class="mm-main">${this.tab === 'shop' ? this.shopHTML() : this.worldsHTML()}</section></div>`;
    this.root.onclick = (e) => this.click(e);
    this.root.oninput = (e) => { if (e.target.id === 'wname') this.newName = e.target.value; };
    this.root.onkeydown = (e) => { if (e.target.id === 'wname') e.stopPropagation(); };
    if (this.tab === 'shop') this.mountPreview();
  },

  // ---------- worlds ----------
  worldsHTML() {
    const ws = profile.worlds();
    const cur = G.worldId;
    if (this.creating) {
      const d = this.newDiff || 'normal';
      return `<h2 class="mm-h">New world</h2><div class="panel newworld">
        <label for="wname">Name</label><input id="wname" maxlength="24" value="${esc(this.newName || ('Voyage ' + profile.d.nextWorld))}">
        <label>Difficulty</label><div class="chips">${Object.keys(DIFF).map((k) => `<button class="chip${k === d ? ' on' : ''}" data-diff="${k}">${DIFF[k]}</button>`).join('')}</div>
        <p class="mm-note">${{ peaceful: 'The shark never attacks your raft. Relaxed survival.', easy: 'Slower hunger and thirst, weaker bites.', normal: 'The intended experience.', hard: 'Faster hunger, angrier sharks, tougher bites.' }[d]}</p>
        <div class="row"><button class="btn primary" data-act="create">Set sail</button><button class="btn" data-act="cancel">Cancel</button></div></div>`;
    }
    if (!ws.length) {
      return `<div class="mm-first"><h2 class="mm-h">Your first voyage</h2><p class="mm-note">Wake up on a tiny raft. Hook flotsam, build, fight the shark and find Vesper Station.</p><button class="btn primary cta" data-act="quick">Play</button><button class="btn small" data-act="new">Custom world…</button></div>`;
    }
    const cards = ws.map((w) => `<div class="wcard${w.id === cur && G.started ? ' cur' : ''}">
        <div class="wthumb" style="${w.thumb ? `background-image:url(${w.thumb})` : ''}">${w.id === cur && G.started ? '<span class="live">PLAYING</span>' : ''}<span class="diff">${DIFF[w.difficulty] || 'Normal'}</span></div>
        <div class="wmeta"><b>${esc(w.name)}</b><span>Day ${w.day || 1} · ${w.cells || 4} foundations · ${fmtDist(w.travel || 0)}</span><small>Rank ${w.rank || 1} · ${ago(w.last || Date.now())}</small></div>
        <div class="wact"><button class="btn primary small" data-play="${w.id}">${w.id === cur && G.started ? 'Resume' : 'Play'}</button>${this.confirmDel === w.id ? `<button class="btn small danger" data-delok="${w.id}">Delete forever?</button>` : `<button class="btn small ghost" data-del="${w.id}" aria-label="Delete world">Delete</button>`}</div></div>`).join('');
    return `<h2 class="mm-h">Worlds</h2><div class="worlds">${cards}${ws.length < 4 ? '<button class="wcard new" data-act="new"><span>+</span>New world</button>' : ''}</div>`;
  },

  // ---------- shop ----------
  shopHTML() {
    const dd = dailyDeal((id) => profile.owns(id));
    const featured = BUNDLES.filter((b) => !(b.once && profile.d.bought[b.id]));
    const tabs = CATS.map((c) => `<button class="${this.cat === c ? 'on' : ''}" data-cat="${c}">${c}</button>`).join('');
    let grid = '';
    if (this.cat === 'Featured') {
      grid += `<div class="deal panel" data-sel="${dd.item.id}" data-dealprice="${dd.price}"><div class="dl"><div class="dtag">DAILY DEAL · −${Math.round(dd.off * 100)}%</div><div class="dn">${esc(dd.item.name)}</div><div class="dp"><s>${P(dd.item.price)}</s> ${P(dd.price)}</div><div class="dc">Ends in <span data-cd="midnight">${fmtCountdown(msToMidnight())}</span></div></div><img class="dimg" src="${prev.thumb(dd.item)}" alt=""></div>`;
      grid += '<div class="bundles">' + featured.map((b) => {
        const val = bundleValue(b); const off = Math.round((1 - b.price / val) * 100);
        return `<div class="bcard r-${b.rarity}${this.sel === b.id ? ' on' : ''}" data-sel="${b.id}"><div class="btag">${b.tag}</div><img src="${prev.thumb(b)}" alt=""><div class="bn">${esc(b.name)}</div><div class="bi">${b.items.length} items${b.weekly ? ' · ends in <span data-cd="week">' + fmtCountdown(msToWeekEnd()) + '</span>' : ''}</div><div class="bp"><s>${P(val)}</s> ${P(b.price)} <em>−${off}%</em></div></div>`;
      }).join('') + '</div>';
    } else {
      const items = CATALOG.filter((c) => c.cat === this.cat);
      grid += '<div class="sgrid">' + items.map((it) => {
        const own = profile.owns(it.id), eq = it.slot && profile.equipped(it.slot) === it.id;
        const cnt = it.type === 'boost' ? profile.boostCount(it.id) : 0;
        return `<div class="scard r-${it.rarity}${this.sel === it.id ? ' on' : ''}" data-sel="${it.id}"><img src="${prev.thumb(it)}" alt=""><div class="sn">${esc(it.name)}</div><div class="sp">${eq ? '<span class="tagq eq">EQUIPPED</span>' : own && it.type !== 'boost' ? '<span class="tagq">OWNED</span>' : (it.price ? P(it.price) : '<span class="tagq">FREE</span>')}${cnt ? `<span class="tagq">×${cnt}</span>` : ''}</div><i class="rb" style="background:${RARITY[it.rarity].col}"></i></div>`;
      }).join('') + '</div>';
    }
    return `<div class="shop"><div class="shop-l"><div class="shop-top"><h2 class="mm-h">Shop</h2><div class="tabs">${tabs}</div></div><div class="shop-grid">${grid}</div></div><div class="shop-r panel">${this.detailHTML()}</div></div>`;
  },
  detailHTML() {
    const dd = dailyDeal((id) => profile.owns(id));
    let it = this.sel ? byId(this.sel) : null;
    if (!it) { it = BUNDLES.find((b) => !(b.once && profile.d.bought[b.id])) || dd.item; this.sel = it.id; }
    const rar = RARITY[it.rarity || 'common'];
    let price = it.price; let was = null;
    if (it.id === dd.item.id && !profile.owns(it.id)) { was = it.price; price = dd.price; }
    if (it.bundle) was = bundleValue(it);
    const owned = !it.bundle && it.type !== 'boost' && profile.owns(it.id);
    const equipped = owned && it.slot && profile.equipped(it.slot) === it.id;
    const soldOut = it.bundle && it.once && profile.d.bought[it.id];
    const can = profile.pearls >= price;
    let action;
    if (soldOut) action = '<button class="btn" disabled>Already claimed</button>';
    else if (equipped && it.slot === 'pet') action = '<button class="btn" data-act="unequip">Send pet home</button>';
    else if (equipped) action = '<button class="btn" disabled>Equipped</button>';
    else if (owned) action = '<button class="btn primary" data-act="equip">Equip</button>';
    else action = `<button class="btn primary buy" data-act="buy" data-price="${price}" ${can ? '' : 'disabled'}>Buy for ${P(price)}</button>${can ? '' : `<div class="need">You need ${P(price - profile.pearls)} more. Play to earn Pearls!</div>`}`;
    const contents = it.bundle ? '<div class="bitems">' + it.items.map((id) => { const c = byId(id); return `<div><img src="${prev.thumb(c)}" alt=""><span>${esc(c.name)}</span></div>`; }).join('') + '</div>' : '';
    const boostInfo = it.type === 'boost' ? `<div class="mm-note">Owned: <b>${profile.boostCount(it.id)}</b>. Use boosts from the pause menu during a voyage.</div>` : '';
    return `<div class="prevwrap"><div class="prevcanvas"></div><span class="rar" style="color:${rar.col}">${rar.name}${it.bundle ? ' bundle' : ''}</span></div>
      <div class="dname">${esc(it.name)}</div><div class="ddesc">${esc(it.desc || '')}</div>${contents}${boostInfo}
      ${was ? `<div class="dwas"><s>${P(was)}</s> <em>−${Math.round((1 - price / was) * 100)}%</em></div>` : ''}
      <div class="dact">${action}</div>`;
  },
  mountPreview() {
    const holder = this.root.querySelector('.prevcanvas');
    if (holder && prev.canvas) { holder.appendChild(prev.canvas); prev.canvas.className = 'pc'; }
  },
  spin() {
    const loop = () => {
      this.raf = requestAnimationFrame(loop);
      if (this.tab !== 'shop' || !this.sel || !prev.r || !this.root || !this.root.querySelector('.prevcanvas canvas')) return;
      const it = byId(this.sel); if (!it) return;
      const el = this.root.querySelector('.prevcanvas'); const w = Math.max(120, el.clientWidth), h = Math.max(120, el.clientHeight);
      prev.render(it, w, h, performance.now() * 0.0005);
    };
    cancelAnimationFrame(this.raf); loop();
  },
  tick() {
    if (!this.root) return;
    this.root.querySelectorAll('[data-cd]').forEach((e) => { e.textContent = fmtCountdown(e.dataset.cd === 'week' ? msToWeekEnd() : msToMidnight()); });
  },

  click(e) {
    const t = e.target.closest('[data-nav],[data-act],[data-play],[data-del],[data-delok],[data-diff],[data-cat],[data-sel]');
    if (!t) return;
    audio.init(); audio.ui('click', 0.5);
    const d = t.dataset;
    if (d.nav) {
      if (d.nav === 'resume') { G.bus.emit('menu:resume'); return; }
      if (d.nav === 'settings' || d.nav === 'controls') { G.bus.emit('menu:screen', d.nav); return; }
      this.tab = d.nav; this.creating = false; this.render(); return;
    }
    if (d.play) { G.bus.emit('world:play', d.play); return; }
    if (d.del) { this.confirmDel = d.del; this.render(); return; }
    if (d.delok) { profile.deleteWorld(d.delok); this.confirmDel = null; G.bus.emit('world:deleted', d.delok); this.render(); return; }
    if (d.diff) { this.newDiff = d.diff; this.render(); return; }
    if (d.cat) { this.cat = d.cat; this.render(); return; }
    if (d.sel) { this.sel = d.sel; this.render(); audio.ui('cloth', 0.3, 1.4); return; }
    if (d.act === 'new') { this.creating = true; this.newName = null; this.newDiff = 'normal'; this.render(); return; }
    if (d.act === 'cancel') { this.creating = false; this.render(); return; }
    if (d.act === 'quick') { G.bus.emit('world:new', { name: 'Voyage ' + profile.d.nextWorld, difficulty: 'normal' }); return; }
    if (d.act === 'create') { this.creating = false; G.bus.emit('world:new', { name: (this.newName || '').trim() || ('Voyage ' + profile.d.nextWorld), difficulty: this.newDiff || 'normal' }); return; }
    if (d.act === 'buy') this.buy(+d.price);
    if (d.act === 'equip') { const it = byId(this.sel); profile.equip(it.slot, it.id); cosmetics.applyEquipped(); audio.ui('equip', 0.7); this.render(); }
    if (d.act === 'unequip') { profile.equip('pet', null); this.render(); }
  },
  buy(price) {
    const it = byId(this.sel); if (!it) return;
    if (!profile.spend(price)) return;
    const grant = (id) => { const c = byId(id); if (c.type === 'boost') profile.addBoost(id, 1); else { profile.grant(id); if (c.slot) profile.equip(c.slot, id); } };
    if (it.bundle) { it.items.forEach(grant); profile.d.bought[it.id] = 1; } else grant(it.id);
    profile.save(); cosmetics.applyEquipped();
    audio.ui('buy', 0.9);
    this.render();
    const fx = document.createElement('div'); fx.className = 'buyfx';
    fx.innerHTML = `<div class="bfx-t">${it.bundle ? 'Bundle unlocked!' : it.type === 'boost' ? 'Boost added!' : 'Unlocked & equipped!'}</div><div class="bfx-n">${esc(it.name)}</div>`;
    for (let i = 0; i < 26; i++) { const c = document.createElement('i'); c.style.setProperty('--a', (i / 26) * 360 + 'deg'); c.style.setProperty('--d', (90 + Math.random() * 120) + 'px'); c.style.background = ['#e1b35c', '#7fe0c8', '#ff6b57', '#5cc4ff', '#fff'][i % 5]; fx.appendChild(c); }
    this.root.appendChild(fx); setTimeout(() => fx.remove(), 1800);
  }
};
