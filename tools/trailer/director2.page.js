// Trailer v2 director: gigantic base, shark everywhere, fast beat-cut edit.
// Runs inside the game page (?debug). 30 fps, beat = 14 frames.
(() => {
  const d = window.__dw, T = d.THREE, G = d.G, s = d.shark, R = d.raft;
  const V = (x, y, z) => new T.Vector3(x, y, z);
  const lerp = (a, b, t) => a + (b - a) * t;
  const cl = (t) => Math.max(0, Math.min(1, t));
  const eio = (t) => { t = cl(t); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
  const eo = (t) => 1 - Math.pow(1 - cl(t), 3);
  const PORT = window.__PORTRAIT;
  const TT = 1.5;
  const mark = (n) => window.__mark && window.__mark(n);
  let shake = 0;
  const RCv = () => V(R.center.x, 0, R.center.y);
  const cam = (pos, look, fov = 60, roll = 0) => {
    const f = PORT ? Math.min(100, fov * 1.42) : fov;
    if (shake > 0) { pos = pos.clone().add(V((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake)); roll += (Math.random() - 0.5) * shake * 0.1; }
    G.cineCam = { pos, look, fov: f, roll, view: false };
  };
  const fp = () => { G.cineCam = null; };
  const hud = (mode, banner = false) => { const b = document.body.classList; b.remove('v-cine', 'v-game', 'v-banner'); b.add('v-' + mode); if (banner) b.add('v-banner'); };
  const tod = (t) => { d.env.timeOfDay = t; };
  const noIsle = () => d.islands.clear();
  const clearWake = () => { const r = d.renderer, o = d.ocean; const prev = r.getRenderTarget(); for (const rt of [o.wakeA, o.wakeB]) { r.setRenderTarget(rt); r.clear(); } r.setRenderTarget(prev); };
  const openEdge = (side, from, to) => { // remove railings along one side of the big base so first-person shots see the water
    const ek = d.edgeKey; const [x0, x1, z0, z1] = RECTS[4];
    for (let k = from; k <= to; k++) {
      if (side === 'front') R.edges.delete(ek(0, k, z0, 3));
      if (side === 'right') R.edges.delete(ek(0, x1, k, 0));
    }
    R.rebuild();
  };
  const clearJuice = () => document.querySelectorAll('.juice > *, .lootwrap > *').forEach((e) => e.remove());
  const hideShark = () => { s.alive = false; s.obj.visible = false; s.state = 'none'; s.respawnT = 1e9; };
  const showShark = (tier, boss) => { s.spawn(tier, boss); s.state = 'show'; s.respawnT = 1e9; s.flinch = 0; s.hp = s.maxHp = 99999; s.roll = 0; };
  const pose = (pos, yaw, pitch = 0, mouth = 0, speed = 3, roll = 0) => { s.pos.copy(pos); s.yaw = yaw; s.pitch = pitch; s.mouth = mouth; s.speed = speed; s.roll = roll; };
  const look = (yaw, pitch) => { d.player.yaw = yaw; d.player.pitch = pitch; };
  const lookAtW = (p) => { const e = d.camera.position; const dx = p.x - e.x, dz = p.z - e.z; d.player.yaw = Math.atan2(-dx, -dz); d.player.pitch = Math.atan2(p.y - e.y, Math.hypot(dx, dz)); };
  const standAt = (x, z, lvl = 0) => { d.player.platform = 'raft'; d.player.mode = 'walk'; d.player.pos.set(x, lvl ? 0.32 + 2.45 : 0.32, z); d.player.vel.set(0, 0, 0); };
  const holdSlot = (id) => { const i = d.inv.slots.findIndex((q) => q && q.id === id); if (i >= 0 && d.inv.sel !== i) { d.inv.sel = i; G.bus.emit('inv'); } };
  const U = d.input.touch;
  const press = (a) => { U.pressed[a] = true; U.held[a] = true; };
  const hold = (a, v) => { if (!v && U.held[a]) U.released[a] = true; U.held[a] = v; };
  const clearDebris = () => { for (const it of [...d.debris.list]) d.debris.remove(it); };
  const cosm = (id) => d.cosmetics.applyItem(d.byId(id));
  const sunXZ = () => { const v = d.env.sunDir.clone(); v.y = 0; return v.normalize(); };
  const crit = (dmg) => { const r = Math.random; Math.random = () => 0.01; s.hit(dmg, d.camera.position.clone()); Math.random = r; };
  const rank = (lv, name, desc) => G.bus.emit('levelup', lv, { name, desc });
  const noFlow = () => { if (d.game.V) d.game.V.set(0, 0); G.flow.set(0, 0); };
  const logo = (on, k = 0) => {
    let e = document.getElementById('vlogo');
    if (!e) {
      e = document.createElement('div'); e.id = 'vlogo';
      e.innerHTML = '<div class="w">RAFTBITE</div><svg viewBox="0 0 400 30"><path d="M0 15 Q25 0 50 15 T100 15 T150 15 T200 15 T250 15 T300 15 T350 15 T400 15" fill="none" stroke="#e1b35c" stroke-width="2.4" opacity=".9"/><path d="M0 22 Q25 7 50 22 T100 22 T150 22 T200 22 T250 22 T300 22 T350 22 T400 22" fill="none" stroke="#7fe0c8" stroke-width="1.8" opacity=".6"/></svg><div class="tag">Shark survival</div>';
      document.body.appendChild(e);
    }
    e.style.display = on ? '' : 'none';
    e.style.transform = `translate(-50%, 0) scale(${1 + k * 0.6})`; e.style.opacity = String(Math.max(0, 1 - Math.abs(k)));
    e.style.filter = k > 0 ? `blur(${k * 8}px)` : '';
  };

  // ---------- the base, five growth stages ----------
  const RECTS = [[0, 1, 0, 1], [-1, 2, -1, 2], [-3, 3, -2, 3], [-5, 5, -4, 4], [-6, 7, -5, 6]];
  const STATIONS0X = 0;
  const STATIONS0 = [
    [],
    ['sail', 'purifier', 'grill', 'crop'],
    ['sail', 'sail', 'purifier', 'grill', 'chest', 'smelter', 'crop', 'crop', 'lantern', 'lantern', 'flag', 'rain_catcher'],
    ['sail', 'sail', 'sail', 'antenna', 'receiver', 'engine', 'purifier', 'purifier', 'grill', 'grill', 'chest', 'chest', 'smelter', 'crop', 'crop', 'crop', 'hammock', 'lantern', 'lantern', 'lantern', 'lantern', 'flag', 'flag', 'rain_catcher', 'anchor'],
    ['sail', 'sail', 'sail', 'sail', 'sail', 'sail', 'antenna', 'receiver', 'helm', 'engine', 'engine', 'anchor', 'smelter', 'smelter', 'purifier', 'purifier', 'purifier', 'grill', 'grill', 'grill', 'crop', 'crop', 'crop', 'crop', 'crop', 'crop', 'chest', 'chest', 'chest', 'chest', 'rain_catcher', 'rain_catcher', 'hammock', 'hammock', 'hammock', 'lantern', 'lantern', 'lantern', 'lantern', 'lantern', 'lantern', 'lantern', 'lantern', 'flag', 'flag', 'flag', 'flag']
  ];
  const UPPER = [null, null, null, [0, 1, 0, 1], [-1, 2, -1, 2]];
  const SIDES = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  function place(list, lvl, x0, x1, z0, z1) {
    let k = 0;
    const cand = [];
    for (let sz = z0 * 3 - 1; sz <= z1 * 3 + 1; sz += 3) for (let sx = x0 * 3 - 1; sx <= x1 * 3 + 1; sx += 4) cand.push([sx, sz]);
    // spread out: interleave rows
    cand.sort((a, b) => ((a[0] * 7 + a[1] * 13) % 5) - ((b[0] * 7 + b[1] * 13) % 5));
    for (const id of list) {
      for (let c = 0; c < cand.length; c++) {
        const [sx, sz] = cand[(c + k * 7) % cand.length];
        if (R.canPlaceStation(id, lvl, sx, sz, 0)) { const st = R.addStation(id, lvl, sx, sz, 0, null, true); if (id === 'sail') { st.data.open = true; st.data.heading = 0; } break; }
      }
      k++;
    }
  }
  function buildBase(stage) {
    R.reset();
    const [x0, x1, z0, z1] = RECTS[stage];
    for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) R.addCell(x, z, true);
    const ek = d.edgeKey; let ne = 0;
    if (stage >= 1) {
      for (const c of R.cells.values()) for (let sd = 0; sd < 4; sd++) {
        const [dx, dz] = SIDES[sd]; if (R.hasCell(c.x + dx, c.z + dz)) continue;
        ne++;
        if (stage >= 2 && ne % 6 === 0) R.addNet(c.x, c.z, sd); else R.edges.set(ek(0, c.x, c.z, sd), { type: 'railing' });
      }
    }
    const up = UPPER[stage];
    if (up) {
      const [ux0, ux1, uz0, uz1] = up;
      for (let x = ux0; x <= ux1; x++) for (let z = uz0; z <= uz1; z++) R.floors.set(x + ',' + z, { x, z });
      for (let i = ux0; i <= ux1 + 1; i += 2) for (let j = uz0; j <= uz1 + 1; j += 2) R.pillars.set(i + ',' + j, { i, j });
      for (let x = ux0; x <= ux1; x++) { R.edges.set(ek(1, x, uz0, 3), { type: 'railing' }); R.edges.set(ek(1, x, uz1, 1), { type: 'railing' }); }
      for (let z = uz0; z <= uz1; z++) { R.edges.set(ek(1, ux0, z, 2), { type: 'railing' }); R.edges.set(ek(1, ux1, z, 0), { type: 'railing' }); }
      R.stairs.set((ux1 + 1) + ',' + uz0, { x: ux1 + 1, z: uz0, rot: 1 });
    }
    // ground-floor stations avoid the area under the upper deck
    const list = STATIONS0[stage];
    place(list, 0, x0, x1, z0, z1);
    if (up) place(stage === 4 ? ['sail', 'flag', 'lantern', 'lantern', 'antenna', 'chest'] : ['flag', 'lantern'], 1, up[0], up[1], up[2], up[3]);
    R.rebuild();
  }

  function setupWorld() {
    for (const [k, n] of [['plank', 60], ['plastic', 40], ['rope', 10], ['spear_tooth', 1], ['hammer', 1], ['raw_mackerel', 3]]) d.inv.add(k, n, true);
    d.inv.changed();
    d.profile.d.owned = Object.assign(d.profile.d.owned || {}, { pet_crab: 1 });
    d.profile.d.equipped = Object.assign(d.profile.d.equipped || {}, { pet: 'pet_crab' });
    for (const id of ['sail_crimson', 'flag_fin', 'deck_bleached', 'hook_gold', 'float_sunset']) cosm(id);
    G.settings.difficulty = 'peaceful'; G.settings.headBob = false;
    d.player.hp = 100; d.player.food = 92; d.player.water = 88;
    d.G.state.level = 48; d.G.state.xp = 10;
    hideShark();
    buildBase(4);
  }

  const SH = [];
  const shot = (o) => SH.push(o);
  let cover;
  const coverCam = (k) => {
    const { sx, side, rc } = cover;
    const camP = rc.clone().addScaledVector(sx, -27).addScaledVector(side, 2.5).setY(1.2);
    const lookP = rc.clone().setY(2.6);
    return [camP.lerp(lookP, k * 0.1), lookP];
  };

  // 1 ── cover → breach (the shark explodes out in front of the base) ────
  shot({
    name: 'cover_breach', n: 42, dom: true, pre: 30,
    setup() {
      hud('cine'); noIsle(); tod(0.742); d.env.setWeather('clear'); d.env.storm = 0; d.env.cover = 0.12; clearDebris(); noFlow();
      showShark(3); const sx = sunXZ(); cover = { sx, side: V(-sx.z, 0, sx.x), rc: RCv() };
      G.timeScale = 1;
    },
    frame(f) {
      tod(0.742); noFlow();
      const { sx, side, rc } = cover;
      const mid = rc.clone().addScaledVector(sx, -16.5).addScaledVector(side, -1.0);
      if (f < 6) {
        const p = mid.clone().addScaledVector(side, 4.4 - f * 0.25); p.y = s.surfaceDepth() + 0.05;
        pose(p, Math.atan2(-side.x, -side.z), 0, 0.2, 3.5);
        logo(true, 0);
      } else if (f === 6) {
        logo(true, 0.25);
        s.state = 'breach'; s.pos.copy(mid).addScaledVector(side, 1.2).setY(-2.6);
        s.bv = sx.clone().multiplyScalar(-4.4).addScaledVector(side, -1.0); s.bv.y = 13.4; s.breachExit = false; s.roll = 0;
      } else logo(f < 11, (f - 6) / 5);
      G.timeScale = f >= 10 && f < 32 ? 0.26 : 1;
      shake = f >= 8 && f < 40 ? (f < 16 ? 0.22 : 0.1) : 0;
      const [cp, lp] = coverCam(eo(f / 42));
      cam(cp, lp.clone().lerp(s.pos, f >= 7 ? cl((f - 7) / 12) * 0.6 : 0), 46 - eo(f / 42) * 8);
    },
    end() { G.timeScale = 1; shake = 0; logo(false); }
  });

  // 2 ── reveal: drone rises over the gigantic base, fin circling ──────
  shot({
    name: 'mega_reveal', n: 28, dom: false, pre: 0,
    setup() { hud('cine'); noIsle(); tod(0.735); showShark(3); clearDebris(); },
    frame(f) {
      tod(0.735); noFlow();
      const rc = RCv(); const t = eo(f / 28);
      const a = 2.2 + f * 0.035;
      const sa = 0.8 + f * 0.09; const sr = R.radius + 5;
      pose(rc.clone().add(V(Math.cos(sa) * sr, s.surfaceDepth(), Math.sin(sa) * sr)), -sa, 0, 0.2, 6);
      const r = lerp(R.radius + 2, R.radius + 12, t);
      cam(rc.clone().add(V(Math.cos(a) * r, lerp(1.6, 9, t), Math.sin(a) * r)), rc.clone().setY(lerp(4, 1.2, t)), 58);
    }
  });

  // 3 ── glow-up: tiny raft → gigantic base on every half beat ─────────
  const RANKS = [[3, 'Castaway', 'Your first planks'], [9, 'Shipwright', 'A real raft now'], [18, 'Floating Town', '+2 sails'], [32, 'Sea Fortress', 'Upper deck unlocked'], [50, 'Legend of the Deep', 'The sea is yours']];
  shot({
    name: 'glowup', n: 42, dom: true, pre: 0,
    setup() { hud('cine'); noIsle(); tod(0.72); hideShark(); clearDebris(); clearJuice(); clearWake(); this.stage = -1; },
    frame(f) {
      tod(0.72); noFlow();
      const st = Math.min(4, Math.floor(f / 7));
      if (st !== this.stage) { this.stage = st; buildBase(st); rank(...RANKS[st]); if (st) mark('swap'); }
      const rc = RCv(); const sc = [2.2, 4.2, 7.5, 12, 15.5][st];
      const a = 0.75 + f * 0.004;
      cam(rc.clone().add(V(Math.cos(a) * sc * 1.55, sc * 0.95 + 1.5, Math.sin(a) * sc * 1.55)), rc.clone().setY(0.8), 52);
    }
  });

  // 4 ── perfect throw from the base edge ──────────────────────────────
  let edgeZ;
  shot({
    name: 'perfect_throw', n: 28, dom: true, pre: 23,
    setup() {
      hud('game'); tod(0.46); hideShark(); clearDebris(); clearJuice(); fp(); noFlow();
      edgeZ = RECTS[4][2] * TT; // front edge (min z)
      openEdge('front', -2, 5); clearWake();
      standAt(1.5, edgeZ + 0.9); look(0.05, -0.1); holdSlot('hook_plastic');
      d.tools.hook.state = 'idle'; d.tools.hook.charge = 0; G.settings.fov = 75;
      for (let k = 0; k < 8; k++) d.debris.spawn(['plank', 'plastic', 'leaf', 'barrel', 'plank', 'scrap', 'leaf', 'plastic'][k], 1.5 + (k % 2 ? 3 : -3) * Math.random(), edgeZ - 7 - k * 2.6);
      this.spawned = false;
    },
    prestep(i) { if (i === 0) press('use'); else hold('use', true); },
    frame(f) {
      noFlow();
      look(0.05 + f * 0.0006, -0.1 + f * 0.001);
      if (f < 6) hold('use', true); else if (f === 6) { hold('use', false); d.camera.fov = 52; }
      const H = d.tools.hook;
      if (!this.spawned && H.state === 'float') {
        this.spawned = true;
        for (const [k, ox, oz] of [['plank', 0.5, 0.2], ['scrap', -0.6, 0.5], ['plastic', 0.1, -0.7], ['plank', -0.4, -0.4], ['leaf', 0.6, -0.3]]) d.debris.spawn(k, H.pos.x + ox, H.pos.z + oz);
      }
    }
  });

  // 5 ── monster haul ─────────────────────────────────────────────────
  shot({
    name: 'monster_haul', n: 28, dom: true, pre: 2,
    setup() {
      hud('game'); clearJuice();
      const H = d.tools.hook;
      const e = d.camera.position; const fw = V(-Math.sin(d.player.yaw), 0, -Math.cos(d.player.yaw));
      H.state = 'float'; H.pos.set(e.x + fw.x * 5.2 + 0.5, 0, e.z + fw.z * 5.2);
      for (const it of d.debris.list) if (!it.hooked && H.items.length < 5) { it.hooked = true; H.items.push(it); }
      for (const it of H.items) { it.pos.x = H.pos.x + (Math.random() - 0.5) * 0.7; it.pos.z = H.pos.z + (Math.random() - 0.5) * 0.7; }
      look(d.player.yaw, -0.42);
      this.done = false;
    },
    prestep() { hold('use', true); },
    frame(f) {
      noFlow(); hold('use', true);
      const H = d.tools.hook;
      if (H.state !== 'idle') { const t = H.pos; const e = d.camera.position; const dx = t.x - e.x, dz = t.z - e.z; const yaw = Math.atan2(-dx, -dz), pit = Math.atan2(t.y - e.y, Math.hypot(dx, dz)); d.player.yaw += (yaw - d.player.yaw) * 0.25; d.player.pitch += (Math.max(-0.7, pit) - d.player.pitch) * 0.25; }
      else if (!this.done) { this.done = true; d.profile.addPearls(150, 'Haul'); }
    }
  });

  // 6 ── legendary loot ───────────────────────────────────────────────
  shot({
    name: 'legendary_loot', n: 28, dom: true, pre: 2,
    setup() {
      hud('game'); tod(0.47); clearDebris(); clearJuice(); noFlow();
      openEdge('right', -2, 4); standAt(RECTS[4][1] * TT - 0.9, 1.5); look(-Math.PI / 2 + 0.1, -0.42);
      const fw = V(-Math.sin(d.player.yaw), 0, -Math.cos(d.player.yaw));
      this.it = d.debris.spawn('lucky', d.player.pos.x + fw.x * 3.2, 1.5 + fw.z * 3.2);
    },
    frame(f) {
      noFlow(); look(-Math.PI / 2 + 0.1, -0.42 + f * 0.004);
      if (f === 4) {
        if (this.it) d.debris.remove(this.it);
        G.bus.emit('loot', 'Lucky Flotsam', { trophy: 1, treasure: 1, circuit: 2, ingot: 3, glass: 2, pearls: 250 });
      }
      if (f === 9) d.profile.addPearls(250, 'Lucky');
    }
  });

  // 7 ── style swaps on the giant base ────────────────────────────────
  const SWAP = [['sail_aurora', 'flag_star', 'deck_gold', 'float_chrome'], ['sail_stripes', 'flag_check', 'deck_bleached', 'float_lemon'], ['sail_dusk', 'flag_tide', 'deck_ebony', 'float_kelp'], ['sail_tide', 'flag_ember', 'deck_seaglass', 'float_blue'], ['sail_aurora', 'flag_fin', 'deck_gold', 'float_chrome'], ['sail_crimson', 'flag_fin', 'deck_teak', 'float_sunset']];
  shot({
    name: 'style_swaps', n: 42, dom: false, pre: 0,
    setup() { hud('cine'); tod(0.715); hideShark(); clearDebris(); clearJuice(); },
    frame(f) {
      tod(0.715); noFlow();
      if (f % 7 === 0) { for (const id of SWAP[Math.floor(f / 7) % SWAP.length]) cosm(id); if (f) mark('swap'); }
      const rc = RCv(); const a = 1.9 + eio(f / 42) * 0.7, r = R.radius + 7 - f * 0.04;
      cam(rc.clone().add(V(Math.cos(a) * r, 2.6 + f * 0.015, Math.sin(a) * r)), rc.clone().setY(3.6), 54);
    }
  });

  // 8 ── the shark bites the base: crit spam ─────────────────────────
  shot({
    name: 'shark_crits', n: 56, dom: true, pre: 4,
    setup() {
      hud('game'); tod(0.5); clearDebris(); clearJuice(); fp(); noFlow();
      for (const id of ['sail_crimson', 'flag_fin', 'deck_bleached', 'float_sunset']) cosm(id);
      showShark(3); standAt(1.5, edgeZ + 0.75); holdSlot('spear_tooth'); G.settings.fov = 62;
      this.base = V(1.5, 0, edgeZ - 3.3);
    },
    frame(f) {
      noFlow();
      const bite = Math.sin(f * 0.6);
      const p = this.base.clone(); p.y = -0.5 + Math.max(0, bite) * 0.32; p.x += Math.sin(f * 0.3) * 0.2;
      pose(p, Math.sin(f * 0.4) * 0.15, 0.5 + Math.max(0, bite) * 0.14, 0.55 + Math.max(0, bite) * 0.45, 1.4, Math.sin(f * 0.5) * 0.25);
      if (s.flinch > 0) s.pos.y -= 0.14;
      lookAtW(V(1.5, 0.15, edgeZ - 2.6));
      d.player.yaw += Math.sin(f * 0.21) * 0.02;
      const hits = { 7: 48, 14: 63, 21: 77, 28: 91, 35: 99, 42: 124, 49: 160 };
      if (hits[f]) { d.toolView.swing = 1; crit(hits[f]); G.camShake = 0.5; }
    }
  });

  // 9 ── the Elder breaches beside the base ──────────────────────────
  shot({
    name: 'elder_breach', n: 28, dom: false, pre: 0,
    setup() {
      hud('cine'); tod(0.5); G.settings.fov = 75; showShark(4, true); clearJuice(); noFlow();
      const rc = RCv(); this.corner = V(RECTS[4][1] * TT + 4.5, 0, RECTS[4][2] * TT - 3);
      s.state = 'breach'; s.pos.copy(this.corner).setY(-4.5); s.bv = V(-0.8, 14.5, 1.2); s.breachExit = false; s.roll = 0;
      this.cp = this.corner.clone().add(V(4.2, 0.6, -4.2)); void rc; clearWake();
    },
    frame(f) {
      noFlow();
      G.timeScale = f >= 7 && f < 24 ? 0.3 : 1;
      shake = f >= 6 ? 0.16 : 0;
      const tgt = this.corner.clone().setY(1.2).lerp(s.pos, f >= 4 ? 0.75 : 0.3);
      cam(this.cp.clone().add(V(-f * 0.03, f * 0.01, f * 0.03)), tgt, 64);
    },
    end() { G.timeScale = 1; shake = 0; }
  });

  // 10 ── the kill (slow motion) ──────────────────────────────────────
  shot({
    name: 'kill', n: 42, dom: true, pre: 0,
    setup() {
      hud('cine', true); clearJuice(); showShark(4, true); noFlow();
      this.p0 = V(RECTS[4][1] * TT + 3.2, s.surfaceDepth(), RECTS[4][2] * TT - 1.5);
      pose(this.p0, -2.3, 0.1, 0.6, 1);
    },
    frame(f) {
      noFlow();
      if (f === 1) { s.hp = 1; d.toolView.swing = 1; crit(999); }
      if (f === 22) rank(51, 'Elder Slayer', '+500 Pearls');
      const c = this.p0.clone().add(V(7 - f * 0.04, 1.5, -5.5 + f * 0.02));
      shake = f < 10 ? 0.14 : 0.03;
      cam(c, s.pos.clone().add(V(0, 0.4, 0)), 48 - f * 0.12);
    },
    end() { shake = 0; }
  });

  // 11 ── underwater: the Elder under the giant hull ─────────────────
  shot({
    name: 'underwater', n: 28, dom: false, pre: 0,
    setup() { hud('cine'); tod(0.47); showShark(4, true); clearDebris(); clearJuice(); },
    frame(f) {
      noFlow();
      const rc = RCv(); const t = f / 28;
      const c = rc.clone().add(V(0, -5.0, R.radius + 3));
      const p = rc.clone().add(V(lerp(16, -8, t), -4.0 + Math.sin(t * 3) * 0.3, R.radius - 1));
      pose(p, -Math.PI / 2 + t * 0.6, 0.05, 0.2 + eio((t - 0.4) / 0.4) * 0.7, 4.5);
      cam(c, rc.clone().add(V(lerp(6, -2, t), -0.5, 0)), 66);
    }
  });

  // 12 ── storm + lightning on the base ──────────────────────────────
  shot({
    name: 'storm', n: 28, dom: false, pre: 40,
    setup() {
      hud('cine'); tod(0.81); d.env.setWeather('storm'); d.env.storm = 1; d.env.cover = 0.96; d.env.stormTarget = 1; d.env.nextBolt = 99;
      showShark(3); clearDebris();
    },
    frame(f) {
      tod(0.81); d.env.nextBolt = 99; noFlow();
      if (f === 6 || f === 20) { d.env.strike(d.camera.position); mark('bolt'); }
      const rc = RCv(); const a = 2.3 + f * 0.012;
      const sa = 1.2 + f * 0.05, sr = R.radius + 3;
      pose(rc.clone().add(V(Math.cos(sa) * sr, s.surfaceDepth(), Math.sin(sa) * sr)), -sa, 0, 0.2, 5);
      cam(rc.clone().add(V(Math.cos(a) * (R.radius + 9), 2.4, Math.sin(a) * (R.radius + 9))), rc.clone().setY(2.2), 58, Math.sin(f * 0.15) * 0.06);
    },
    end() { d.env.setWeather('clear'); d.env.storm = 0; d.env.cover = 0.15; d.env.stormTarget = 0; d.env.coverTarget = 0.15; }
  });

  // 13 ── island fly-over ────────────────────────────────────────────
  shot({
    name: 'island', n: 28, dom: false, pre: 60,
    setup() {
      hud('cine'); tod(0.31); hideShark(); d.env.setWeather('clear'); d.env.storm = 0; d.env.cover = 0.12; d.env.stormTarget = 0; d.env.coverTarget = 0.12;
      const rc = RCv();
      if (!this.isle) this.isle = d.islands.spawn(V(rc.x, 0, rc.z - 75), 'atoll', 4242);
      noFlow();
    },
    prestep() { tod(0.31); noFlow(); },
    frame(f) {
      tod(0.31); noFlow();
      const rc = RCv(); const t = eio(f / 28);
      cam(V(rc.x + lerp(-9, 3, t), lerp(6, 15, t), rc.z + lerp(R.radius + 10, 0, t)), V(rc.x, lerp(2, 0, t), lerp(rc.z - 8, rc.z - 60, t)), 58);
    }
  });

  // 14 ── finale: skim past the base at water level, shark racing beside us, breach ──
  shot({
    name: 'finale', n: 56, dom: false, pre: 0,
    setup() { hud('cine'); noIsle(); tod(0.752); showShark(3); clearJuice(); clearWake(); this.br = false; noFlow(); },
    frame(f) {
      tod(0.752); noFlow();
      const [x0, x1, z0, z1] = RECTS[4];
      const zc = (z0 - 1.6) * TT;          // a lane just off the front edge
      const cx = lerp(x1 * TT + 10, x0 * TT - 4, eio(f / 56));
      const camP = V(cx, 1.1, zc - 5.5);
      if (f < 30) pose(V(cx - 4.5 - f * 0.02, s.surfaceDepth(), zc - 2.6), -Math.PI / 2, 0, 0.35, 9);
      else if (!this.br) { this.br = true; s.state = 'breach'; s.pos.set(cx - 4, -2.8, zc - 2.4); s.bv = V(-2.0, 13.5, -1.2); s.breachExit = false; s.roll = 0; }
      G.timeScale = f >= 33 && f < 52 ? 0.3 : 1;
      shake = f >= 32 ? 0.12 : 0.03;
      const lk = f < 30 ? V(cx - 6, 1.6, zc + 4) : s.pos.clone().lerp(V(cx - 6, 2, zc), 0.4);
      cam(camP, lk, 62);
    },
    end() { G.timeScale = 1; shake = 0; }
  });

  // 15 ── it comes for you: lunge at the camera ──────────────────────
  shot({
    name: 'lunge', n: 42, dom: false, pre: 0,
    setup() { hud('cine'); noIsle(); tod(0.745); showShark(3); clearJuice(); clearWake(); noFlow(); this.ez = RECTS[4][2] * TT; },
    frame(f) {
      tod(0.745); noFlow();
      const eye = V(1.5, 2.05, this.ez + 0.6);
      if (f < 24) {
        const p = V(1.5 + Math.sin(f * 0.3) * 1.4, s.surfaceDepth(), this.ez - 13 + f * 0.33);
        pose(p, 0 + Math.sin(f * 0.25) * 0.3, 0, 0.3, 8);
      } else if (f === 24) { mark('lunge'); s.state = 'breach'; s.pos.set(1.5, -2.4, this.ez - 5.0); s.bv = V(0, 12.0, 5.2); s.breachExit = false; s.roll = 0; }
      shake = f >= 26 ? 0.18 : f > 10 ? 0.04 : 0;
      cam(eye, V(1.5, f < 24 ? 0.4 : 1.4 + (f - 24) * 0.05, this.ez - 8), 60 - Math.max(0, f - 24) * 0.5);
    },
    end() { shake = 0; }
  });

  // 16 ── back to the cover (loops into frame 0) ─────────────────────
  shot({
    name: 'end', n: 48, dom: true, pre: 6,
    setup() { hud('cine'); noIsle(); tod(0.742); showShark(3); clearDebris(); clearJuice(); clearWake(); noFlow(); buildBase(4); for (const id of ['sail_crimson', 'flag_fin', 'deck_bleached', 'float_sunset']) cosm(id); },
    frame(f) {
      tod(0.742); noFlow();
      const { sx, side, rc } = cover;
      const mid = rc.clone().addScaledVector(sx, -16.5).addScaledVector(side, -1.0);
      const p = mid.clone().addScaledVector(side, 4.4 + 6 - f * 0.125); p.y = s.surfaceDepth() + 0.05;
      pose(p, Math.atan2(-side.x, -side.z), 0, 0.2, 3.5);
      const k = eo(f / 8);
      logo(true, (1 - k) * 0.5);
      document.getElementById('vlogo').style.opacity = String(cl(f / 3));
      const [cp, lp] = coverCam(0.1 * (1 - eo(f / 48)));
      cam(cp, lp, 46 - 2 * (1 - eo(f / 48)));
    }
  });

  window.__DIR = {
    shots: SH.map((x) => ({ name: x.name, n: x.n, dom: x.dom, pre: x.pre || 0 })),
    build: setupWorld,
    setup(i) { const S = SH[i]; G.cineCam = null; if (S.setup) S.setup(); },
    pre(i, k) { const S = SH[i]; if (S.prestep) S.prestep(k); window.__vclock.step(1000 / 30); },
    frame(i, f, grab) {
      const S = SH[i]; S.frame(f);
      window.__vclock.step(1000 / 30);
      if (grab) { try { return d.renderer.domElement.toDataURL('image/jpeg', 0.93); } catch (e) { return null; } }
      return null;
    },
    end(i) { const S = SH[i]; if (S.end) S.end(); }
  };
})();
