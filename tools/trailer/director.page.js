// Page-side trailer director: builds the set, then each shot positions the
// camera / actors per frame. Runs inside the game page (?debug).
(() => {
  const d = window.__dw, T = d.THREE, G = d.G, s = d.shark;
  const V = (x, y, z) => new T.Vector3(x, y, z);
  const lerp = (a, b, t) => a + (b - a) * t;
  const cl = (t) => Math.max(0, Math.min(1, t));
  const eio = (t) => { t = cl(t); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
  const eo = (t) => 1 - Math.pow(1 - cl(t), 3);
  const PORT = window.__PORTRAIT;
  const RC = V(1.5, 0, 1.5); // raft centre (cells -1..3)
  let shake = 0;
  const cam = (pos, look, fov = 60, roll = 0) => {
    const f = PORT ? Math.min(98, fov * 1.42) : fov;
    if (shake > 0) { pos = pos.clone().add(V((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake)); roll += (Math.random() - 0.5) * shake * 0.08; }
    G.cineCam = { pos, look, fov: f, roll, view: false };
  };
  const fp = () => { G.cineCam = null; };
  const hud = (mode, banner = false) => { const b = document.body.classList; b.remove('v-cine', 'v-game', 'v-none', 'v-banner'); b.add('v-' + mode); if (banner) b.add('v-banner'); };
  const tod = (t) => { d.env.timeOfDay = t; };
  const hideShark = () => { s.alive = false; s.obj.visible = false; s.state = 'none'; s.respawnT = 1e9; };
  const showShark = (tier, boss) => { s.spawn(tier, boss); s.state = 'show'; s.respawnT = 1e9; s.flinch = 0; };
  const pose = (pos, yaw, pitch = 0, mouth = 0, speed = 3, roll = 0) => { s.pos.copy(pos); s.yaw = yaw; s.pitch = pitch; s.mouth = mouth; s.speed = speed; s.roll = roll; };
  const look = (yaw, pitch) => { d.player.yaw = yaw; d.player.pitch = pitch; };
  const lookAtW = (p) => { const w = d.player.world; const e = d.camera.position; const dx = p.x - e.x, dz = p.z - e.z; d.player.yaw = Math.atan2(-dx, -dz); d.player.pitch = Math.atan2(p.y - e.y, Math.hypot(dx, dz)); void w; };
  const standAt = (x, z) => { d.player.platform = 'raft'; d.player.mode = 'walk'; d.player.pos.set(x, 0.32, z); d.player.vel.set(0, 0, 0); };
  const holdSlot = (id) => { const i = d.inv.slots.findIndex((q) => q && q.id === id); if (i >= 0 && d.inv.sel !== i) { d.inv.sel = i; G.bus.emit('inv'); } };
  const U = d.input.touch;
  const press = (a) => { U.pressed[a] = true; U.held[a] = true; };
  const hold = (a, v) => { if (!v && U.held[a]) U.released[a] = true; U.held[a] = v; };
  const clearDebris = () => { for (const it of [...d.debris.list]) { try { it.obj && it.obj.parent && it.obj.parent.remove(it.obj); } catch (e) { /* */ } } d.debris.list.length = 0; };
  const cosm = (id) => d.cosmetics.applyItem(d.byId(id));
  const sunXZ = () => { const v = d.env.sunDir.clone(); v.y = 0; return v.normalize(); };
  const crit = (dmg) => { const r = Math.random; Math.random = () => 0.01; s.hit(dmg, d.camera.position.clone()); Math.random = r; };
  const logo = (on, k = 0) => {
    let e = document.getElementById('vlogo');
    if (!e) {
      e = document.createElement('div'); e.id = 'vlogo';
      e.innerHTML = '<div class="w">DRIFTWAKE</div><svg viewBox="0 0 400 30"><path d="M0 15 Q25 0 50 15 T100 15 T150 15 T200 15 T250 15 T300 15 T350 15 T400 15" fill="none" stroke="#e1b35c" stroke-width="2.4" opacity=".9"/><path d="M0 22 Q25 7 50 22 T100 22 T150 22 T200 22 T250 22 T300 22 T350 22 T400 22" fill="none" stroke="#7fe0c8" stroke-width="1.8" opacity=".6"/></svg><div class="tag">Survive the open sea</div>';
      document.body.appendChild(e);
    }
    e.style.display = on ? '' : 'none';
    e.style.transform = `translate(-50%, 0) scale(${1 + k * 0.6})`; e.style.opacity = String(1 - k);
    e.style.filter = k > 0 ? `blur(${k * 6}px)` : '';
  };

  // ---------- the set ----------
  function buildSet() {
    const R = d.raft;
    for (let x = -1; x <= 3; x++) for (let z = -1; z <= 3; z++) R.addCell(x, z, true);
    const tp = (id, lvl, sx, sz, rot) => { if (R.canPlaceStation(id, lvl, sx, sz, rot)) R.addStation(id, lvl, sx, sz, rot); };
    tp('sail', 0, 6, 3, 0); tp('purifier', 0, 0, 0, 0); tp('grill', 0, 3, 0, 0); tp('crop', 0, 9, 9, 0); tp('chest', 0, -3, 9, 0);
    tp('flag', 0, 9, -3, 0); tp('lantern', 0, -3, -3, 0); tp('antenna', 0, 9, 3, 0); tp('rain_catcher', 0, 0, 9, 0); tp('hammock', 0, 3, 9, 0);
    tp('smelter', 0, -3, 3, 0);
    const ek = d.edgeKey;
    for (let x = -1; x <= 3; x++) { R.edges.set(ek(0, x, 3, 1), { type: 'railing' }); }
    for (let z = -1; z <= 3; z++) { R.edges.set(ek(0, -1, z, 2), { type: 'railing' }); }
    for (let z = -1; z <= 2; z++) R.edges.set(ek(0, 3, z, 0), { type: 'railing' });
    R.addNet(-1, 0, 3);
    R.rebuild();
    for (const [k, n] of [['plank', 40], ['plastic', 30], ['rope', 10], ['spear_tooth', 1], ['hammer', 1], ['raw_mackerel', 3]]) d.inv.add(k, n, true);
    d.inv.changed();
    d.profile.d.owned = Object.assign(d.profile.d.owned || {}, { pet_crab: 1 });
    d.profile.d.equipped = Object.assign(d.profile.d.equipped || {}, { pet: 'pet_crab' });
    cosm('sail_crimson'); cosm('flag_fin'); cosm('deck_teak'); cosm('hook_gold'); cosm('float_sunset');
    G.settings.difficulty = 'peaceful'; G.settings.headBob = false;
    d.player.hp = 100; d.player.food = 90; d.player.water = 86;
    hideShark();
    d.G.state.level = 7; d.G.state.xp = 10;
  }

  const SH = [];
  const shot = (o) => SH.push(o);

  // 1 ── cover → breach ─────────────────────────────────────────────
  let base1;
  shot({
    name: 'cover_breach', n: 48, dom: true, pre: 30,
    setup() {
      hud('cine'); tod(0.742); d.env.setWeather('clear'); d.env.storm = 0; d.env.cover = 0.15; clearDebris();
      showShark(2); s.speed = 3;
      const sx = sunXZ(); base1 = { sx, side: V(-sx.z, 0, sx.x) };
      G.timeScale = 1;
    },
    frame(f) {
      tod(0.742);
      const { sx, side } = base1;
      const camP = RC.clone().addScaledVector(sx, -14.5).addScaledVector(side, 1.2).setY(1.05 - f * 0.004);
      const lookP = RC.clone().setY(1.6);
      // shark: fin glides across the foreground, then explodes out of the water
      const mid = RC.clone().addScaledVector(sx, -7.6).addScaledVector(side, -1.2);
      if (f < 9) {
        const p = mid.clone().addScaledVector(side, 3.2 - f * 0.22); p.y = s.surfaceDepth() + 0.05;
        pose(p, Math.atan2(-side.x, -side.z), 0, 0.15, 3);
        logo(true, 0);
      } else if (f === 9) {
        logo(true, 0.2);
        s.state = 'breach'; s.pos.copy(mid).addScaledVector(side, 1.0).setY(-2.2);
        s.bv = sx.clone().multiplyScalar(-2.6).addScaledVector(side, -1.2); s.bv.y = 12.6; s.breachExit = false; s.roll = 0;
      } else logo(f < 14, (f - 9) / 5);
      G.timeScale = f >= 15 && f < 40 ? 0.28 : 1;
      shake = f >= 11 && f < 44 ? (f < 20 ? 0.18 : 0.08) : 0;
      const push = eo(f / 48);
      const p2 = camP.clone().lerp(lookP, push * 0.12);
      cam(p2, lookP.clone().lerp(s.pos, f >= 10 ? cl((f - 10) / 14) * 0.55 : 0), 50 - push * 6);
    },
    end() { G.timeScale = 1; shake = 0; logo(false); }
  });

  // 2 ── perfect throw ──────────────────────────────────────────────
  shot({
    name: 'perfect_throw', n: 42, dom: true, pre: 15,
    setup() {
      hud('game'); tod(0.43); hideShark(); clearDebris(); fp();
      standAt(1.5, -1.2); look(0.05, -0.1); holdSlot('hook_plastic');
      d.tools.hook.state = 'idle'; d.tools.hook.charge = 0;
      // scattered flotsam ahead for richness
      const f = V(-Math.sin(0.05), 0, -Math.cos(0.05));
      for (let k = 0; k < 7; k++) d.debris.spawn(['plank', 'plastic', 'leaf', 'barrel', 'plank', 'scrap', 'leaf'][k], 1.5 + f.x * (8 + k * 2.4) + (k % 2 ? 3 : -3) * Math.random(), -1.2 + f.z * (8 + k * 2.4));
      this.t = 0; this.spawned = false;
    },
    prestep(i) { if (i === 0) press('use'); else hold('use', true); },
    frame(f) {
      look(0.05 + f * 0.0006, -0.1 + f * 0.001);
      if (f < 14) hold('use', true);
      else if (f === 14) { hold('use', false); d.camera.fov = 54; }
      const H = d.tools.hook;
      if (!this.spawned && H.state === 'float') {
        this.spawned = true;
        for (const [k, ox, oz] of [['plank', 0.5, 0.2], ['scrap', -0.6, 0.5], ['plastic', 0.1, -0.7]]) d.debris.spawn(k, H.pos.x + ox, H.pos.z + oz);
      }
    }
  });

  // 3 ── triple haul ────────────────────────────────────────────────
  shot({
    name: 'triple_haul', n: 42, dom: true, pre: 0,
    setup() {
      hud('game');
      const H = d.tools.hook;
      // jump-cut: the catch is already on its way back
      const e = d.camera.position; const fw = V(-Math.sin(d.player.yaw), 0, -Math.cos(d.player.yaw));
      H.state = 'float'; H.pos.set(e.x + fw.x * 6.2 + 0.6, 0, e.z + fw.z * 6.2);
      for (const it of H.items) { it.pos.x = H.pos.x + (Math.random() - 0.5) * 0.6; it.pos.z = H.pos.z + (Math.random() - 0.5) * 0.6; }
      for (const it of d.debris.list) if (!it.hooked && Math.hypot(it.pos.x - e.x, it.pos.z - e.z) < 30 && H.items.length < 3) { it.hooked = true; H.items.push(it); it.pos.x = H.pos.x + 0.4; it.pos.z = H.pos.z - 0.3; }
      look(d.player.yaw, -0.42);
    },
    prestep() { hold('use', true); },
    pre: 2,
    frame(f) {
      const H = d.tools.hook;
      hold('use', true);
      if (H.state !== 'idle') { const t = H.pos; const e = d.camera.position; const dx = t.x - e.x, dz = t.z - e.z; const yaw = Math.atan2(-dx, -dz), pit = Math.atan2(t.y - e.y, Math.hypot(dx, dz)); d.player.yaw += (yaw - d.player.yaw) * 0.25; d.player.pitch += (Math.max(-0.7, pit) - d.player.pitch) * 0.25; }
    }
  });

  // 4 ── lucky flotsam loot reveal ──────────────────────────────────
  shot({
    name: 'loot', n: 42, dom: true, pre: 2,
    setup() {
      hud('game'); tod(0.46); clearDebris();
      document.querySelectorAll('.juice .combo, .juice .ft, .juice .flypearl, .juice .perfect').forEach((e) => e.remove());
      standAt(4.4, 1.5); look(-Math.PI / 2 + 0.1, -0.45);
      const fwd = V(-Math.sin(d.player.yaw), 0, -Math.cos(d.player.yaw));
      this.it = d.debris.spawn('lucky', 4.4 + fwd.x * 3.4, 1.5 + fwd.z * 3.4);
    },
    frame(f) {
      look(-Math.PI / 2 + 0.1, -0.45 + f * 0.004);
      if (f === 6) {
        const it = this.it; if (it) { const i = d.debris.list.indexOf(it); if (i >= 0) { d.debris.list.splice(i, 1); it.obj && it.obj.parent && it.obj.parent.remove(it.obj); } }
        d.particles.splinters && d.particles.splinters(d.camera.position.clone().add(V(-2.5, -1.2, 0)), 10, [1, 0.8, 0.3]);
        G.bus.emit('loot', 'Lucky Flotsam', { treasure: 1, circuit: 1, ingot: 2, glass: 1, pearls: 60 });
        d.audio.ui && 0;
      }
      if (f === 14) d.profile.addPearls(60, 'Lucky');
    }
  });

  // 5 ── shark bites the raft, crits ────────────────────────────────
  shot({
    name: 'shark_crits', n: 70, dom: true, pre: 4,
    setup() {
      hud('game'); tod(0.5); clearDebris(); fp();
      document.querySelector('.lootwrap').innerHTML = '';
      document.querySelectorAll('.juice > *').forEach((e) => e.remove());
      showShark(2); standAt(1.5, -0.2); holdSlot('spear_tooth'); G.settings.fov = 60;
      this.base = V(1.5, 0, -5.25);
    },
    frame(f) {
      const bite = Math.sin(f * 0.55);
      const p = this.base.clone(); p.y = -0.62 + Math.max(0, bite) * 0.22; p.x += Math.sin(f * 0.3) * 0.18;
      pose(p, Math.sin(f * 0.4) * 0.14, 0.36 + Math.max(0, bite) * 0.08, 0.45 + Math.max(0, bite) * 0.5, 1.4, Math.sin(f * 0.5) * 0.22);
      if (s.flinch > 0) s.pos.y -= 0.12;
      const head = s.headPos(V(0, 0, 0));
      lookAtW(V(1.5, 0.15, -3.4));
      d.player.yaw += Math.sin(f * 0.21) * 0.02;
      void head;
      for (const [hf, dm] of [[14, 34], [28, 41], [42, 38], [56, 44]]) if (f === hf) { d.toolView.swing = 1; crit(dm); G.camShake = 0.45; }
      if (f === 21 || f === 49) { d.toolView.swing = 0.5; }
    }
  });

  // 6 ── the kill (slow motion) ─────────────────────────────────────
  shot({
    name: 'kill', n: 42, dom: true, pre: 0,
    setup() { hud('cine', true); this.p0 = s.pos.clone(); G.settings.fov = 75; },
    frame(f) {
      if (f === 1) { s.hp = 1; d.toolView.swing = 1; crit(60); }
      const c = this.p0.clone().add(V(5.6 - f * 0.035, 1.25, -1.8 + f * 0.01));
      shake = f < 10 ? 0.12 : 0.03;
      cam(c, s.pos.clone().add(V(0, 0.3, 0)), 46 - f * 0.12);
    },
    end() { shake = 0; }
  });

  // 7 ── rank up ────────────────────────────────────────────────────
  shot({
    name: 'rankup', n: 42, dom: true, pre: 0,
    setup() { hud('cine', false); tod(0.735); hideShark(); this.a = 0; },
    frame(f) {
      if (f === 1) { const st = d.G.state; d.progress.addXP(d.progress.need(st.level) - st.xp + 1); }
      const a = 0.6 + f * 0.012, r = 8.2;
      cam(RC.clone().add(V(Math.cos(a) * r, 2.6 + f * 0.02, Math.sin(a) * r)), RC.clone().setY(1.6), 54);
    }
  });

  // 8 ── raft orbit + style swaps ───────────────────────────────────
  const SWAP = [['sail_aurora', 'flag_star', 'deck_seaglass', 'float_chrome'], ['sail_stripes', 'flag_check', 'deck_bleached', 'float_lemon'], ['sail_dusk', 'flag_tide', 'deck_ebony', 'float_kelp'], ['sail_tide', 'flag_ember', 'deck_gold', 'float_blue'], ['sail_crimson', 'flag_fin', 'deck_teak', 'float_sunset'], ['sail_aurora', 'flag_star', 'deck_gold', 'float_chrome']];
  shot({
    name: 'style_orbit', n: 84, dom: false, pre: 0,
    setup() {
      hud('cine'); tod(0.715); hideShark(); clearDebris();
      const sail = d.raft.stations.find((x) => x.id === 'sail'); if (sail && !(sail.data && sail.data.up)) { try { d.STATIONS.sail.use(sail); } catch (e) { /* */ } }
      standAt(0.2, 0.6);
    },
    frame(f) {
      tod(0.715);
      if (f % 14 === 0) { for (const id of SWAP[Math.floor(f / 14) % SWAP.length]) cosm(id); if (f) window.__mark && window.__mark('swap'); }
      const a = -0.4 + eio(f / 84) * 1.5, r = 8.4 - f * 0.012;
      cam(RC.clone().add(V(Math.cos(a) * r, 3.3 - f * 0.008, Math.sin(a) * r)), RC.clone().setY(1.9), 52);
    }
  });

  // 9 ── underwater pass ────────────────────────────────────────────
  shot({
    name: 'underwater', n: 42, dom: false, pre: 0,
    setup() { hud('cine'); tod(0.47); showShark(3, true); clearDebris(); },
    frame(f) {
      const c = V(1.5, -3.6, 9.5);
      const t = f / 42;
      const p = V(lerp(12, -3, t), -3.2 + Math.sin(t * 3) * 0.3, lerp(5.2, 6.6, t));
      pose(p, -Math.PI / 2 + t * 0.7, 0.04, 0.15 + eio((t - 0.55) / 0.4) * 0.7, 4.5);
      cam(c, V(lerp(5, 0.5, t), -0.9 + t * 0.4, 1.5), 64);
    }
  });

  // 10 ── storm + lightning ─────────────────────────────────────────
  shot({
    name: 'storm', n: 42, dom: false, pre: 40,
    setup() {
      hud('cine'); tod(0.81); d.env.setWeather('storm'); d.env.storm = 1; d.env.cover = 0.96; d.env.stormTarget = 1; d.env.nextBolt = 99;
      showShark(2); clearDebris();
    },
    frame(f) {
      tod(0.81); d.env.nextBolt = 99;
      if (f === 13 || f === 27) { d.env.strike(d.camera.position); window.__mark && window.__mark('bolt'); }
      const a = 2.3 + f * 0.006;
      pose(RC.clone().add(V(Math.cos(1.2 + f * 0.03) * 8, s.surfaceDepth(), Math.sin(1.2 + f * 0.03) * 8)), 1.2 + f * 0.03 + Math.PI, 0, 0.2, 4);
      cam(RC.clone().add(V(Math.cos(a) * 8.5, 1.7, Math.sin(a) * 8.5)), RC.clone().setY(1.3), 58, Math.sin(f * 0.12) * 0.06);
    },
    end() { d.env.setWeather('clear'); d.env.storm = 0; d.env.cover = 0.2; d.env.stormTarget = 0; }
  });

  // 11 ── island fly-over ───────────────────────────────────────────
  shot({
    name: 'island', n: 42, dom: false, pre: 60,
    setup() {
      hud('cine'); tod(0.31); hideShark(); d.env.setWeather('clear'); d.env.storm = 0; d.env.cover = 0.15; d.env.stormTarget = 0; d.env.coverTarget = 0.15;
      if (!this.isle) this.isle = d.islands.spawn(V(1.5, 0, -62), 'atoll', 4242);
      G.flow.set(0, 0);
    },
    frame(f) {
      tod(0.31); G.flow.set(0, 0);
      const t = eio(f / 42);
      cam(V(1.5 + lerp(-6, 2, t), lerp(4.2, 9.5, t), lerp(14, 2, t)), V(1.5, lerp(1, 0, t), lerp(-10, -50, t)), 55);
    }
  });

  // 12 ── circling → lunge ──────────────────────────────────────────
  shot({
    name: 'lunge', n: 28, dom: false, pre: 0,
    setup() { hud('cine'); tod(0.44); showShark(3); clearDebris(); if (this.isleGone !== true) { /* keep island */ } },
    frame(f) {
      if (f < 14) {
        const a = f * 0.07;
        pose(RC.clone().add(V(Math.cos(a) * 7.5, s.surfaceDepth(), Math.sin(a) * 7.5)), a + Math.PI, 0, 0.1, 5);
        cam(RC.clone().add(V(Math.cos(a + 0.6) * 4, 17 - f * 0.15, Math.sin(a + 0.6) * 4)), RC.clone(), 55, 0);
      } else {
        if (f === 14) { window.__mark && window.__mark('lunge'); s.state = 'breach'; s.pos.set(1.5, -2.4, -6.2); s.bv = V(0, 12.4, 3.4); s.breachExit = false; s.roll = 0; }
        shake = 0.12;
        cam(V(1.5, 1.95, -0.8), V(1.5, 1.6, -6), 58);
      }
    },
    end() { shake = 0; }
  });

  // 13 ── back to the cover ─────────────────────────────────────────
  shot({
    name: 'end', n: 28, dom: true, pre: 6,
    setup() {
      hud('cine'); tod(0.742); showShark(2); clearDebris();
      const sail = d.raft.stations.find((x) => x.id === 'sail'); void sail;
      for (const id of ['sail_crimson', 'flag_fin', 'deck_teak', 'float_sunset']) cosm(id);
    },
    frame(f) {
      tod(0.742);
      const { sx, side } = base1;
      const camP = RC.clone().addScaledVector(sx, -14.5).addScaledVector(side, 1.2).setY(1.05);
      const lookP = RC.clone().setY(1.6);
      const mid = RC.clone().addScaledVector(sx, -7.6).addScaledVector(side, -1.2);
      const p = mid.clone().addScaledVector(side, 3.2 - (f + 4) * 0.22 * 0.5); p.y = s.surfaceDepth() + 0.05;
      pose(p, Math.atan2(-side.x, -side.z), 0, 0.15, 3);
      const k = eo(f / 8);
      logo(true, Math.max(0, 1 - k) * -0.35);
      document.getElementById('vlogo').style.opacity = String(cl(f / 4));
      cam(camP.clone().lerp(lookP, 0.12 * (1 - eo(f / 28)) + 0.02), lookP, 50 - 6 * (1 - eo(f / 28)));
    }
  });

  window.__DIR = {
    shots: SH.map((x) => ({ name: x.name, n: x.n, dom: x.dom, pre: x.pre || 0 })),
    build: buildSet,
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
