// Deterministic trailer capture: node render.cjs <tag L|P> <W> <H> <outDir> [quality] [sample] [shots]
const { chromium } = require('playwright');
const fs = require('fs'); const path = require('path');
(async () => {
  const [tag, W, H, out] = [process.argv[2], +process.argv[3], +process.argv[4], process.argv[5]];
  const Q = process.argv[6] || 'high', SAMPLE = +(process.argv[7] || 1), ONLY = process.argv[8] ? process.argv[8].split(',').map(Number) : null;
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'] });
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  page.setDefaultTimeout(600000);
  const logs = [];
  page.on('console', (m) => { if (m.type() === 'error') { logs.push('ERR ' + m.text().slice(0, 200)); if (m.text().includes('CONTEXT LOST')) console.log('CONTEXT LOST'); } });
  page.on('pageerror', (e) => logs.push('PAGEERROR ' + e.message + ' ' + (e.stack || '').slice(0, 400)));
  await page.addInitScript({ path: path.join(__dirname, 'vclock.js') });
  await page.addInitScript(([q, port]) => { window.__PORTRAIT = port; localStorage.setItem('driftwake_settings_v1', JSON.stringify({ quality: q, master: 0, music: 0, sfx: 0, ambience: 0, hints: true, headBob: false })); }, [Q, H > W]);
  await page.goto('http://localhost:4173/?debug', { waitUntil: 'load' });
  for (let i = 0; i < 120; i++) { await page.waitForTimeout(1000); if (await page.evaluate(() => !document.getElementById('loading') && !!window.__dw)) break; }
  await page.evaluate(() => { const d = window.__dw; d.profile.d.tutorialDone = true; d.profile.d.welcome = false; });
  await page.evaluate(() => document.querySelector('[data-act="quick"]').click());
  await page.waitForTimeout(4000);
  const rem = Math.round(H > W ? 22 * W / 1080 : 24 * W / 1920);
  await page.addStyleTag({ content: `
    * { backdrop-filter: none !important; -webkit-backdrop-filter: none !important; cursor: none !important; }
    html { font-size: ${rem}px !important; }
    body.v-cine #hud > *:not(.juice):not(.lootwrap):not(.banner) { visibility: hidden !important; }
    body:not(.v-banner) #hud .banner { visibility: hidden !important; }
    body.v-game #hud .tracker, body.v-game #hud .clock, body.v-game #hud .feed, body.v-game #hud .toastwrap, body.v-game #hud .boostchips, body.v-game #hud .fps, body.v-game #hud .achwrap, body.v-game #hud .heldname, body.v-game #hud #prompt, body.v-game #hud .hunt, body.v-game #hud #buildPrompt { visibility: hidden !important; }
    #hud .ft { font-size: 2.3rem !important; } #hud .ft.crit { font-size: 3.6rem !important; } #hud .ft.screen.pearl { font-size: 2.6rem !important; }
    #hud .combo span { font-size: 2.2rem !important; } #hud .combo b { font-size: 6rem !important; }
    #hud .perfect { font-size: 2.8rem !important; } #hud .lvburst .lvn { font-size: 5rem !important; } #hud .lvburst .lvp { font-size: 2rem !important; }
    #hud .banner .t1 { font-size: 2.6rem !important; } #hud .reveal .lt { font-size: 1.6rem !important; }
    #vlogo { position: fixed; left: 50%; top: ${H > W ? 13 : 8}vh; z-index: 30; text-align: center; transform-origin: 50% 40%; pointer-events: none; width: 100vw; }
    #vlogo .w { font-family: 'Barlow Condensed'; font-weight: 700; font-size: ${H > W ? '16vw' : 'min(13vw, 21vh)'}; letter-spacing: .16em; padding-left: .16em; line-height: .95;
      background: linear-gradient(180deg, #fffaf0 8%, #f3dca6 50%, #b98a3c 100%); -webkit-background-clip: text; background-clip: text; -webkit-text-fill-color: transparent;
      filter: drop-shadow(0 .06em .12em rgba(0,0,0,.55)) drop-shadow(0 0 .3em rgba(0,20,30,.35)); }
    #vlogo svg { width: ${H > W ? '70vw' : '38vw'}; height: ${H > W ? '5vw' : '2.6vw'}; margin-top: .3em; }
    #vlogo .tag { font-family: 'Barlow Condensed'; font-weight: 700; letter-spacing: .55em; padding-left: .55em; text-transform: uppercase; font-size: ${H > W ? '3.6vw' : '1.7vw'}; color: #eafff8; text-shadow: 0 2px 14px rgba(0,30,40,.95), 0 0 3px rgba(0,0,0,.8); margin-top: .5em; }
  ` });
  await page.addScriptTag({ path: path.join(__dirname, process.env.DIRECTOR || 'director.page.js') });
  await page.evaluate(() => { window.__dw.renderer.domElement.addEventListener('webglcontextlost', () => console.error('CONTEXT LOST')); });
  page.on('crash', () => console.log('PAGE CRASHED'));
  await page.evaluate(() => window.__DIR.build());
  await page.waitForTimeout(1500);
  await page.evaluate(() => { const c = window.__dw.post.composer; for (const rt of [c.renderTarget1, c.renderTarget2]) { rt.samples = 0; rt.dispose(); } });
  await page.evaluate(() => {
    const B = window.__dw.G.bus; window.__events = []; window.__gframe = 0;
    window.__mark = (n, x) => window.__events.push({ n, g: window.__gframe, x });
    B.on('shark:breach', () => window.__mark('breach'));
    B.on('perfect', () => window.__mark('perfect'));
    B.on('haul', (k) => window.__mark('haul', k));
    B.on('shark:dmg', (dm, p, c) => window.__mark(c ? 'crit' : 'hit'));
    B.on('shark:killed', () => window.__mark('kill'));
    B.on('levelup', () => window.__mark('levelup'));
    B.on('loot', () => window.__mark('loot'));
    B.on('base:tier', () => window.__mark('levelup'));
  });
  await page.evaluate(() => window.__vclock.start());
  for (let k = 0; k < 20; k++) { await page.evaluate(() => window.__vclock.step(1000 / 30)); await page.evaluate(() => window.__vclock.realFrame()); }
  const shots = await page.evaluate(() => window.__DIR.shots);
  let g = 0; const t0 = Date.now(); const meta = [];
  for (let i = 0; i < shots.length; i++) {
    const S = shots[i];
    if (ONLY && !ONLY.includes(i) && i > Math.max(...ONLY)) break;
    await page.evaluate((i) => window.__DIR.setup(i), i);
    for (let k = 0; k < S.pre; k++) { await page.evaluate(([i, k]) => { window.__dw.G.skipRender = true; window.__DIR.pre(i, k); }, [i, k]); }
    meta.push({ name: S.name, start: g, n: S.n });
    for (let f = 0; f < S.n; f++, g++) {
      const exists = fs.existsSync(path.join(out, String(g).padStart(4, '0') + '.jpg'));
      const want = (!ONLY || ONLY.includes(i)) && (g % SAMPLE === 0) && !exists;
      const data = await page.evaluate(([i, f, grab, g, want]) => { window.__gframe = g; window.__dw.G.skipRender = !want; return window.__DIR.frame(i, f, grab); }, [i, f, want && !S.dom, g, want]);
      if (!want) continue;
      if (!S.dom) await page.evaluate(() => window.__vclock.realFrame());
      const file = path.join(out, String(g).padStart(4, '0') + '.jpg');
      if (S.dom) {
        let ok = false;
        for (let a = 0; a < 6 && !ok; a++) {
          try { await page.screenshot({ path: file, type: 'jpeg', quality: 93, timeout: 120000 }); ok = true; }
          catch (e) { console.log('shot retry ' + g + ' ' + e.message.slice(0, 80)); await new Promise((r) => setTimeout(r, 1500)); }
        }
        if (!ok) { const d2 = await page.evaluate(() => window.__dw.renderer.domElement.toDataURL('image/jpeg', 0.93)); fs.writeFileSync(file, Buffer.from(d2.split(',')[1], 'base64')); logs.push('fallback canvas ' + g); }
      }
      else if (data) fs.writeFileSync(file, Buffer.from(data.split(',')[1], 'base64'));
    }
    await page.evaluate((i) => window.__DIR.end(i), i);
    console.log(`shot ${i} ${S.name} done @${g} (${((Date.now() - t0) / 1000).toFixed(0)}s)`);
  }
  const events = await page.evaluate(() => window.__events);
  fs.writeFileSync(path.join(out, 'meta.json'), JSON.stringify({ shots: meta, events, W, H }));
  console.log(logs.slice(0, 30).join('\n'));
  await browser.close();
})();
