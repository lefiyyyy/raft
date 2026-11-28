// Trailer v3 director: fishing → shark into the lens → gigantic ship base,
// then a fast dopamine montage. Runs inside the game page (?debug). Beat = 14 frames.
(() => {
  const d = window.__dw, T = d.THREE, G = d.G, s = d.shark, R = d.raft;
  const V = (x, y, z) => new T.Vector3(x, y, z);
  const lerp = (a, b, t) => a + (b - a) * t;
  const cl = (t) => Math.max(0, Math.min(1, t));
  const eio = (t) => { t = cl(t); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
  const eo = (t) => 1 - Math.pow(1 - cl(t), 3);
  const PORT = window.__PORTRAIT;
  const TT = 1.5, LV = (l) => 0.32 + l * 2.45;
  const mark = (n) => window.__mark && window.__mark(n);
  const lk = (l, x, z) => l + ':' + x + ',' + z;
  let shake = 0;
  const RCv = () => V(R.center.x, 0, R.center.y);
  const cam = (pos, look, fov = 60, roll = 0, view = false) => {
    const f = PORT ? Math.min(100, fov * 1.42) : fov;
    if (shake > 0) { pos = pos.clone().add(V((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake)); roll += (Math.random() - 0.5) * shake * 0.1; }
    G.cineCam = { pos, look, fov: f, roll, view };
  };
  const fp = () => { G.cineCam = null; };
  const hud = (mode, banner = false) => { const b = document.body.classList; b.remove('v-cine', 'v-game', 'v-banner'); b.add('v-' + mode); if (banner) b.add('v-banner'); };
  const tod = (t) => { d.env.timeOfDay = t; };
  const noIsle = () => d.islands.clear();
  const clearWake = () => { const r = d.renderer, o = d.ocean; const prev = r.getRenderTarget(); for (const rt of [o.wakeA, o.wakeB]) { r.setRenderTarget(rt); r.clear(); } r.setRenderTarget(prev); o.rings.length = 0; o.splats.length = 0; };
  const clearJuice = () => document.querySelectorAll('.juice > *, .lootwrap > *').forEach((e) => e.remove());
  const hideShark = () => { s.alive = false; s.obj.visible = false; s.state = 'none'; s.respawnT = 1e9; };
  const showShark = (tier, boss) => { s.spawn(tier, boss); s.state = 'show'; s.respawnT = 1e9; s.flinch = 0; s.hp = s.maxHp = 99999; s.roll = 0; };
  const pose = (pos, yaw, pitch = 0, mouth = 0, speed = 3, roll = 0) => { s.pos.copy(pos); s.yaw = yaw; s.pitch = pitch; s.mouth = mouth; s.speed = speed; s.roll = roll; };
  const look = (yaw, pitch) => { d.player.yaw = yaw; d.player.pitch = pitch; };
  const lookAtW = (p) => { const e = d.camera.position; const dx = p.x - e.x, dz = p.z - e.z; d.player.yaw = Math.atan2(-dx, -dz); d.player.pitch = Math.atan2(p.y - e.y, Math.hypot(dx, dz)); };
  const standAt = (x, z, lvl = 0) => { d.player.platform = 'raft'; d.player.mode = 'walk'; d.player.pos.set(x, LV(lvl), z); d.player.vel.set(0, 0, 0); };
  const holdSlot = (id) => { const i = d.inv.slots.findIndex((q) => q && q.id === id); if (i >= 0 && d.inv.sel !== i) { d.inv.sel = i; G.bus.emit('inv'); } };
  const U = d.input.touch;
  const press = (a) => { U.pressed[a] = true; U.held[a] = true; };
  const hold = (a, v) => { if (!v && U.held[a]) U.released[a] = true; U.held[a] = v; };
  const clearDebris = () => { for (const it of [...d.debris.list]) d.debris.remove(it); };
  const cosm = (id) => d.cosmetics.applyItem(d.byId(id));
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

  // ---------- the gigantic ship base ----------
  const X0 = -8, X1 = 9, Z0 = -5, Z1 = 4;
  const STOREY = [null, [-8, 5, -5, 4], [-8, 3, -5, 4], [-8, 1, -4, 3], [-7, -1, -3, 2]];
  const STAIR_Z = [-3, 2];
  const SIDES = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  const inRect = (r, x, z) => r && x >= r[0] && x <= r[1] && z >= r[2] && z <= r[3];
  function place(id, lvl, x, z, rot = 0) { const sx = x * 3, sz = z * 3; if (R.canPlaceStation(id, lvl, sx, sz, rot)) { const st = R.addStation(id, lvl, sx, sz, rot, null, true); if (id === 'sail') { st.data.open = true; st.data.heading = 0; } return st; } return null; }
  function buildShip(opts = {}) {
    R.reset();
    const ek = d.edgeKey;
    for (let x = X0; x <= X1; x++) for (let z = Z0; z <= Z1; z++) R.addCell(x, z, true);
    // floors of each storey + pillars underneath
    for (let l = 1; l <= 4; l++) {
      const r = STOREY[l];
      for (let x = r[0]; x <= r[1]; x++) for (let z = r[2]; z <= r[3]; z++) R.floors.set(lk(l, x, z), { x, z, lvl: l });
      for (let i = r[0]; i <= r[1] + 1; i += 2) for (let j = r[2]; j <= r[3] + 1; j += 2) R.pillars.set(lk(l - 1, i, j), { i, j, lvl: l - 1 });
    }
    // walls (mostly windows) around the footprint of the storey above, on every level
    for (let l = 0; l <= 4; l++) {
      const r = l < 4 ? STOREY[l + 1] : STOREY[4];
      let k = 0;
      const W = (x, z, sd) => { const key = ek(l, x, z, sd); if (opts.skipWall && opts.skipWall(l, x, z, sd)) return; R.edges.set(key, { type: (k++ % 3 === 1) ? 'wall' : 'window' }); };
      for (let x = r[0]; x <= r[1]; x++) { W(x, r[2], 3); W(x, r[3], 1); }
      for (let z = r[2]; z <= r[3]; z++) { W(r[0], z, 2); W(r[1], z, 0); }
    }
    // doorways where the facade stairs arrive
    for (const z of STAIR_Z) { R.edges.set(ek(1, 3, z, 0), { type: 'door' }); R.edges.set(ek(2, 1, z, 0), { type: 'door' }); R.edges.set(ek(3, -1, z, 0), { type: 'door' }); R.edges.set(ek(0, 5, z, 0), { type: 'door' }); }
    // terraces: railings on every exposed floor edge
    for (let l = 0; l <= 4; l++) {
      const has = (x, z) => R.hasFloor(l, x, z);
      for (const key of (l === 0 ? [...R.cells.keys()] : [...R.floors.keys()].filter((q) => q.startsWith(l + ':')).map((q) => q.split(':')[1]))) {
        const [x, z] = key.split(',').map(Number);
        for (let sd = 0; sd < 4; sd++) {
          const [dx, dz] = SIDES[sd]; if (has(x + dx, z + dz)) continue;
          const ekk = ek(l, x, z, sd); if (R.edges.has(ekk)) continue;
          R.edges.set(ekk, { type: 'railing' });
        }
      }
    }
    // cascading facade stairs: bow deck → 2nd → 3rd → 4th → bridge
    for (const z of STAIR_Z) {
      for (const [l, x] of [[0, 6], [1, 4], [2, 2], [3, 0]]) {
        R.stairs.set(lk(l, x, z), { x, z, rot: 3, lvl: l });
        R.edges.delete(ek(l, x, z, 0)); R.edges.delete(ek(l + 1, x - 1, z, 0)); R.edges.delete(ek(l, x, z, 2));
      }
    }
    // roofs over the bridge and a canopy over the top terrace
    for (let x = STOREY[4][0]; x <= STOREY[4][1]; x++) for (let z = STOREY[4][2]; z <= STOREY[4][3]; z++) R.roofs.set(lk(5, x, z), { x, z, lvl: 5 });
    for (const z of [-4, 3]) for (const x of [-8, -6, -4, -2, 0]) R.pillars.set(lk(3, x, z), { i: x, j: z, lvl: 3 });
    // stations: sails on the bow and terraces, antennas, lanterns, flags, crops, chests
    for (const [id, l, x, z] of [['sail', 0, 7, -3], ['sail', 0, 7, 2], ['anchor', 0, 9, 3], ['helm', 0, 6, -1], ['crop', 0, 6, 4], ['crop', 0, 6, -5], ['chest', 0, 9, -5],
      ['sail', 1, 5, -1], ['lantern', 1, 5, -5], ['lantern', 1, 5, 4], ['flag', 1, 5, 1], ['crop', 1, 4, 4], ['chest', 1, 4, -5],
      ['sail', 2, 3, -1], ['lantern', 2, 3, -5], ['lantern', 2, 3, 4], ['flag', 2, 2, 4], ['rain_catcher', 2, 2, -5],
      ['antenna', 3, 1, -1], ['receiver', 3, 0, 1], ['lantern', 3, 1, -4], ['lantern', 3, 1, 3], ['flag', 3, -8, -4], ['flag', 3, -8, 3],
      ['antenna', 4, -4, 0], ['lantern', 4, -1, -3], ['lantern', 4, -1, 2], ['smelter', 0, 9, 2], ['purifier', 0, 8, -4], ['grill', 0, 8, 3]]) place(id, l, x, z);
    R.rebuild();
  }

  function setupWorld() {
    for (const [k, n] of [['plank', 60], ['plastic', 40], ['rope', 10], ['spear_tooth', 1], ['hammer', 1], ['rod', 1], ['raw_mackerel', 3]]) d.inv.add(k, n, true);
    d.inv.changed();
    for (const id of ['sail_crimson', 'flag_fin', 'deck_teak', 'hook_gold', 'float_sunset']) cosm(id);
    G.settings.difficulty = 'peaceful'; G.settings.headBob = false;
    d.player.hp = 100; d.player.food = 92; d.player.water = 88;
    d.G.state.level = 48; d.G.state.xp = 10; d.G.state.baseTier = 8;
    hideShark();
    buildShip();
  }

  const BOW = (X1 + 0.5) * TT;              // 14.25: front edge of the bow deck
  const ZC = -0.75;                          // middle of the hull
  const SH = [];
  const shot = (o) => SH.push(o);

  // 1 ── fishing on the bow, the shark comes for the bait and into the lens ──
  shot({
    name: 'fishing_hook', n: 42, dom: true, pre: 24,
    setup() {
      hud('cine'); noIsle(); tod(0.73); d.env.setWeather('clear'); d.env.storm = 0; d.env.cover = 0.15; clearDebris(); noFlow(); clearWake(); fp();
      R.edges.forEach((e, k) => { if (k.startsWith('0:9,') && k.endsWith(':0')) R.edges.delete(k); }); R.rebuild();
      standAt(BOW - 1.0, ZC); holdSlot('rod'); G.settings.fov = 70;
      look(-Math.PI / 2 + 0.06, -0.36);
      const F = d.tools.fish; F.state = 'wait'; F.t = 99; F.pos.set(BOW + 4.6, 0, ZC + 0.4);
      showShark(3); pose(V(BOW + 4.9, -1.55, ZC + 0.4), -Math.PI / 2, 0.15, 0.25, 1.2);
      G.timeScale = 1;
    },
    prestep() { noFlow(); look(-Math.PI / 2 + 0.06, -0.36); const F = d.tools.fish; F.state = 'wait'; F.t = 99; F.pos.x = BOW + 4.6; F.pos.z = ZC + 0.4; pose(V(BOW + 4.9, -1.55, ZC + 0.4), -Math.PI / 2, 0.15, 0.25, 1.2); },
    frame(f) {
      tod(0.73); noFlow();
      const F = d.tools.fish;
      if (f < 10) {
        F.pos.x = BOW + 4.6; F.pos.z = ZC + 0.4;
        pose(V(BOW + 4.9 - f * 0.02, -1.55 + f * 0.04, ZC + 0.4), -Math.PI / 2, 0.15 + f * 0.02, 0.25 + f * 0.03, 1.2);
        logo(true, f >= 4 ? (f - 4) / 5 : 0);
        if (f === 4) { F.state = 'bite'; F.t = 9; }
        look(-Math.PI / 2 + 0.06, -0.36 + (f >= 4 ? Math.sin(f * 2.1) * 0.01 : 0));
      } else {
        logo(false);
        if (f === 10) { s.state = 'breach'; s.pos.set(BOW + 5.3, -2.7, ZC + 0.4); s.bv = V(-6.4, 11.8, 0); s.breachExit = false; s.roll = 0; mark('breach'); }
        if (f === 13) F.state = 'idle';
        // follow the jaws up as they come at us
        const head = s.headPos(V(0, 0, 0));
        lookAtW(head.lerp(V(BOW + 4, 0.2, ZC), f < 16 ? 0.5 : 0.1));
      }
      G.timeScale = f >= 14 && f < 33 ? 0.34 : 1;
      shake = 0; G.camShake = f >= 11 ? (f < 20 ? 0.6 : 0.35) : 0;
    },
    end() { G.timeScale = 1; logo(false); G.settings.fov = 75; }
  });

  // 2 ── pull back from the hull: the gigantic base ──────────────────
  shot({
    name: 'giant_reveal', n: 28, dom: false, pre: 0,
    setup() { hud('cine'); noIsle(); tod(0.72); showShark(3); clearDebris(); clearJuice(); clearWake(); buildShip(); },
    frame(f) {
      tod(0.72); noFlow();
      const rc = RCv(); const t = eo(f / 28);
      const sa = 2.6 + f * 0.05, sr = R.radius + 6;
      pose(rc.clone().add(V(Math.cos(sa) * sr, s.surfaceDepth(), Math.sin(sa) * sr)), -sa, 0, 0.25, 6);
      const a = 0.55 + t * 0.5, r = lerp(9, 38, t);
      cam(rc.clone().add(V(Math.cos(a) * r, lerp(3.5, 13, t), Math.sin(a) * r)), rc.clone().setY(lerp(6, 4, t)), lerp(70, 52, t));
    }
  });

  // 3 ── low angle from the water, the base towers over a passing fin ──
  shot({
    name: 'giant_tower', n: 28, dom: false, pre: 0,
    setup() { hud('cine'); noIsle(); tod(0.72); showShark(3); },
    frame(f) {
      tod(0.72); noFlow();
      const rc = RCv(); const a = 0.35 + f * 0.004;
      const camP = rc.clone().add(V(Math.cos(a) * 31, 1.1, Math.sin(a) * 31));
      const tow = rc.clone().sub(camP).setY(0).normalize(); const side = V(-tow.z, 0, tow.x);
      const sp = camP.clone().addScaledVector(tow, 7.5).addScaledVector(side, lerp(6, -7, f / 28)); sp.y = s.surfaceDepth();
      pose(sp, Math.atan2(-side.x, -side.z), 0, 0.3, 7);
      cam(camP, rc.clone().setY(5.5), 50);
    }
  });

  // 4 ── build montage on the 3rd storey: walls pop in, base rating climbs ──
  let buildList = [];
  shot({
    name: 'build_rush', n: 56, dom: true, pre: 2,
    setup() {
      hud('game'); noIsle(); tod(0.7); hideShark(); clearJuice(); fp(); noFlow();
      // the wall row of storey 3 facing the bow is left out, then built piece by piece
      buildShip({ skipWall: (l, x, z, sd) => l === 2 && x === 1 && sd === 0 });
      buildList = []; for (let z = STOREY[3][3]; z >= STOREY[3][2]; z--) buildList.push(z);
      standAt(3.6, 2.2, 2); holdSlot('hammer'); d.G.state.buildPiece = 'window'; G.settings.fov = 72;
      this.k = 0;
    },
    frame(f) {
      noFlow();
      // sweep the view along the wall line while placing
      const zLook = lerp(4.6, -5.8, eio(f / 46));
      lookAtW(V(2.25, LV(2) + 1.0, zLook));
      if (f % 5 === 1 && this.k < buildList.length) {
        const z = buildList[this.k++]; const type = this.k % 3 === 2 ? 'wall' : 'window';
        R.edges.set(d.edgeKey(2, 1, z, 0), { type }); R.rebuild();
        const gp = V(2.25, LV(2), z * TT), gq = new T.Quaternion().setFromAxisAngle(V(0, 1, 0), Math.PI / 2);
        d.tools.pop(type, gp, gq); d.toolView.swing = 1; G.camShake = 0.12;
        const wp = gp.clone(); R.toWorld(wp); wp.y += 1.2;
        d.particles.splinters(wp, 8, [0.6, 0.5, 0.38]);
        G.bus.emit('buildscore', type === 'window' ? 9 + 8 : 6 + 8, wp); mark('build');
      }
      if (f === 26) { G.bus.emit('base:tier', 7, 'Leviathan Keep', 105); }
      if (f === 46) { G.bus.emit('base:tier', 8, 'Legend of the Deep', 120); }
    }
  });

  // 5 ── perfect throw from the bow ──────────────────────────────────
  shot({
    name: 'perfect_throw', n: 28, dom: true, pre: 23,
    setup() {
      hud('game'); noIsle(); tod(0.46); hideShark(); clearDebris(); clearJuice(); fp(); noFlow(); clearWake();
      buildShip(); R.edges.forEach((e, k) => { if (k.startsWith('0:9,') && k.endsWith(':0')) R.edges.delete(k); }); R.rebuild();
      standAt(BOW - 0.9, ZC); look(-Math.PI / 2 + 0.05, -0.1); holdSlot('hook_plastic'); G.settings.fov = 75;
      d.tools.hook.state = 'idle'; d.tools.hook.charge = 0;
      for (let k = 0; k < 8; k++) d.debris.spawn(['plank', 'plastic', 'leaf', 'barrel', 'plank', 'scrap', 'leaf', 'plastic'][k], BOW + 7 + k * 2.6, ZC + (k % 2 ? 3 : -3) * Math.random());
      this.spawned = false;
    },
    prestep(i) { if (i === 0) press('use'); else hold('use', true); },
    frame(f) {
      noFlow();
      look(-Math.PI / 2 + 0.05 + f * 0.0006, -0.1 + f * 0.001);
      if (f < 6) hold('use', true); else if (f === 6) { hold('use', false); d.camera.fov = 52; }
      const H = d.tools.hook;
      if (!this.spawned && H.state === 'float') {
        this.spawned = true;
        for (const [k, ox, oz] of [['plank', 0.5, 0.2], ['scrap', -0.6, 0.5], ['plastic', 0.1, -0.7], ['plank', -0.4, -0.4], ['leaf', 0.6, -0.3]]) d.debris.spawn(k, H.pos.x + ox, H.pos.z + oz);
      }
    }
  });

  // 6 ── monster haul ─────────────────────────────────────────────────
  shot({
    name: 'monster_haul', n: 28, dom: true, pre: 2,
    setup() {
      hud('game'); clearJuice();
      const H = d.tools.hook;
      const e = d.camera.position; const fw = V(-Math.sin(d.player.yaw), 0, -Math.cos(d.player.yaw));
      H.state = 'float'; H.pos.set(e.x + fw.x * 5.2, 0, e.z + fw.z * 5.2 + 0.5);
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

  // 7 ── legendary loot off the side of the bow ───────────────────────
  shot({
    name: 'legendary_loot', n: 28, dom: true, pre: 2,
    setup() {
      hud('game'); tod(0.47); clearDebris(); clearJuice(); noFlow();
      R.edges.forEach((e, k) => { if (/^0:(6|7|8|9),-6:1$/.test(k)) R.edges.delete(k); }); R.rebuild();
      standAt(10.5, Z0 * TT + 0.9); look(0.1, -0.42);
      const fw = V(-Math.sin(d.player.yaw), 0, -Math.cos(d.player.yaw));
      this.it = d.debris.spawn('lucky', d.player.pos.x + fw.x * 3.2, d.player.pos.z + fw.z * 3.2);
    },
    frame(f) {
      noFlow(); look(0.1, -0.42 + f * 0.004);
      if (f === 4) { if (this.it) d.debris.remove(this.it); G.bus.emit('loot', 'Lucky Flotsam', { trophy: 1, treasure: 1, circuit: 2, ingot: 3, glass: 2, pearls: 250 }); }
      if (f === 9) d.profile.addPearls(250, 'Lucky');
    }
  });

  // 8 ── style swaps on the giant base ────────────────────────────────
  const SWAP = [['sail_aurora', 'flag_star', 'deck_gold', 'float_chrome'], ['sail_stripes', 'flag_check', 'deck_bleached', 'float_lemon'], ['sail_dusk', 'flag_tide', 'deck_ebony', 'float_kelp'], ['sail_tide', 'flag_ember', 'deck_seaglass', 'float_blue'], ['sail_aurora', 'flag_fin', 'deck_gold', 'float_chrome'], ['sail_crimson', 'flag_fin', 'deck_teak', 'float_sunset']];
  shot({
    name: 'style_swaps', n: 42, dom: false, pre: 0,
    setup() { hud('cine'); noIsle(); tod(0.715); hideShark(); clearDebris(); clearJuice(); buildShip(); },
    frame(f) {
      tod(0.715); noFlow();
      if (f % 7 === 0) { for (const id of SWAP[Math.floor(f / 7) % SWAP.length]) cosm(id); if (f) mark('swap'); }
      const rc = RCv(); const a = -0.15 + eio(f / 42) * 0.55, r = 27 - f * 0.08;
      cam(rc.clone().add(V(Math.cos(a) * r, 4 + f * 0.03, Math.sin(a) * r)), rc.clone().add(V(4, 4.2, 0)), 54);
    }
  });

  // 9 ── the shark bites the bow: crit spam ──────────────────────────
  shot({
    name: 'shark_crits', n: 56, dom: true, pre: 4,
    setup() {
      hud('game'); tod(0.5); clearDebris(); clearJuice(); fp(); noFlow(); clearWake();
      for (const id of ['sail_crimson', 'flag_fin', 'deck_teak', 'float_sunset']) cosm(id);
      R.edges.forEach((e, k) => { if (k.startsWith('0:9,') && k.endsWith(':0')) R.edges.delete(k); }); R.rebuild();
      showShark(3); standAt(BOW - 0.75, ZC); holdSlot('spear_tooth'); G.settings.fov = 62;
      this.base = V(BOW + 3.3, 0, ZC);
    },
    frame(f) {
      noFlow();
      const bite = Math.sin(f * 0.6);
      const p = this.base.clone(); p.y = -0.5 + Math.max(0, bite) * 0.32; p.z += Math.sin(f * 0.3) * 0.2;
      pose(p, -Math.PI / 2 + Math.sin(f * 0.4) * 0.15, 0.5 + Math.max(0, bite) * 0.14, 0.55 + Math.max(0, bite) * 0.45, 1.4, Math.sin(f * 0.5) * 0.25);
      if (s.flinch > 0) s.pos.y -= 0.14;
      lookAtW(V(BOW + 2.6, 0.15, ZC));
      d.player.yaw += Math.sin(f * 0.21) * 0.02;
      const hits = { 7: 48, 14: 63, 21: 77, 28: 91, 35: 99, 42: 124, 49: 160 };
      if (hits[f]) { d.toolView.swing = 1; crit(hits[f]); G.camShake = 0.5; }
    },
    end() { G.settings.fov = 75; }
  });

  // 10 ── the Elder breaches beside the giant base ───────────────────
  shot({
    name: 'elder_breach', n: 28, dom: false, pre: 0,
    setup() {
      hud('cine'); tod(0.5); showShark(4, true); clearJuice(); noFlow(); clearWake();
      this.corner = V(BOW + 3.5, 0, Z0 * TT - 3);
      s.state = 'breach'; s.pos.copy(this.corner).setY(-4.5); s.bv = V(-0.8, 14.5, 1.2); s.breachExit = false; s.roll = 0;
      this.cp = this.corner.clone().add(V(4.2, 0.6, -4.2));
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

  // 11 ── the kill (slow motion) ──────────────────────────────────────
  shot({
    name: 'kill', n: 42, dom: true, pre: 0,
    setup() {
      hud('cine', true); clearJuice(); showShark(4, true); noFlow();
      this.p0 = V(BOW + 3.0, s.surfaceDepth(), Z0 * TT - 1.5);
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

  // 12 ── underwater: the Elder under the giant hull ─────────────────
  shot({
    name: 'underwater', n: 28, dom: false, pre: 0,
    setup() { hud('cine'); tod(0.47); showShark(4, true); clearDebris(); clearJuice(); },
    frame(f) {
      noFlow();
      const rc = RCv(); const t = f / 28;
      const c = rc.clone().add(V(0, -5.5, (Z1 + 0.5) * TT + 3.5));
      const p = rc.clone().add(V(lerp(16, -10, t), -4.2 + Math.sin(t * 3) * 0.3, (Z1 + 0.5) * TT));
      pose(p, -Math.PI / 2 + t * 0.6, 0.05, 0.2 + eio((t - 0.4) / 0.4) * 0.7, 4.5);
      cam(c, rc.clone().add(V(lerp(6, -2, t), -0.5, 0)), 68);
    }
  });

  // 13 ── storm + lightning on the base ──────────────────────────────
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
      cam(rc.clone().add(V(Math.cos(a) * (R.radius + 11), 2.6, Math.sin(a) * (R.radius + 11))), rc.clone().setY(4.5), 58, Math.sin(f * 0.15) * 0.06);
    },
    end() { d.env.setWeather('clear'); d.env.storm = 0; d.env.cover = 0.15; d.env.stormTarget = 0; d.env.coverTarget = 0.15; }
  });

  // 14 ── finale: skim past the base at water level, shark racing beside us, breach ──
  shot({
    name: 'finale', n: 56, dom: false, pre: 0,
    setup() { hud('cine'); noIsle(); tod(0.752); showShark(3); clearJuice(); clearWake(); this.br = false; noFlow(); },
    frame(f) {
      tod(0.752); noFlow();
      const zc = (Z0 - 2.2) * TT;
      const cx = lerp(X1 * TT + 12, X0 * TT - 4, eio(f / 56));
      const camP = V(cx, 1.2, zc - 6);
      if (f < 30) pose(V(cx - 4.5 - f * 0.02, s.surfaceDepth(), zc - 2.8), -Math.PI / 2, 0, 0.35, 9);
      else if (!this.br) { this.br = true; s.state = 'breach'; s.pos.set(cx - 4, -2.8, zc - 2.6); s.bv = V(-2.0, 13.5, -1.2); s.breachExit = false; s.roll = 0; }
      G.timeScale = f >= 33 && f < 52 ? 0.3 : 1;
      shake = f >= 32 ? 0.12 : 0.03;
      const lk2 = f < 30 ? V(cx - 6, 3.5, zc + 6) : s.pos.clone().lerp(V(cx - 6, 2, zc), 0.4);
      cam(camP, lk2, 62);
    },
    end() { G.timeScale = 1; shake = 0; }
  });

  // 15 ── island fly-over ────────────────────────────────────────────
  shot({
    name: 'island', n: 28, dom: false, pre: 60,
    setup() {
      hud('cine'); tod(0.31); hideShark(); d.env.setWeather('clear'); d.env.storm = 0; d.env.cover = 0.12; d.env.stormTarget = 0; d.env.coverTarget = 0.12;
      const rc = RCv();
      if (!this.isle) this.isle = d.islands.spawn(V(rc.x + 70, 0, rc.z - 20), 'atoll', 4242);
      noFlow();
    },
    prestep() { tod(0.31); noFlow(); },
    frame(f) {
      tod(0.31); noFlow();
      const rc = RCv(); const t = eio(f / 28);
      cam(V(rc.x + lerp(-26, 4, t), lerp(7, 20, t), rc.z + lerp(16, 4, t)), V(lerp(rc.x, rc.x + 55, t), lerp(4, 0, t), lerp(rc.z, rc.z - 16, t)), 58);
    }
  });

  // 16 ── hero shot of the giant base with the logo (loops back to the fishing cover) ──
  shot({
    name: 'end', n: 48, dom: true, pre: 6,
    setup() { hud('cine'); noIsle(); tod(0.74); showShark(3); clearDebris(); clearJuice(); clearWake(); noFlow(); for (const id of ['sail_crimson', 'flag_fin', 'deck_teak', 'float_sunset']) cosm(id); buildShip(); },
    frame(f) {
      tod(0.74); noFlow();
      const rc = RCv(); const a = 0.42 + f * 0.0015;
      const camP = rc.clone().add(V(Math.cos(a) * 34, 1.3, Math.sin(a) * 34));
      const tow = rc.clone().sub(camP).setY(0).normalize(); const side = V(-tow.z, 0, tow.x);
      const sp = camP.clone().addScaledVector(tow, 9).addScaledVector(side, 3.5 - f * 0.12); sp.y = s.surfaceDepth() + 0.05;
      pose(sp, Math.atan2(-side.x, -side.z), 0, 0.2, 3.5);
      const k = eo(f / 8);
      logo(true, (1 - k) * 0.5);
      document.getElementById('vlogo').style.opacity = String(cl(f / 3));
      cam(camP.lerp(rc, 0.06 * (1 - eo(f / 48))), rc.clone().setY(6.5), 50);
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
