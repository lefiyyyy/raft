(() => {
  const P = performance;
  const R = { now: P.now.bind(P), dnow: Date.now, st: window.setTimeout.bind(window), ct: window.clearTimeout.bind(window), si: window.setInterval.bind(window), ci: window.clearInterval.bind(window), raf: window.requestAnimationFrame.bind(window), caf: window.cancelAnimationFrame.bind(window) };
  let virt = false, vnow = 0, dbase = 0, nextId = 1e7; const timers = new Map(); let rafQ = [];
  P.now = () => (virt ? vnow : R.now());
  Date.now = () => (virt ? dbase + vnow : R.dnow());
  window.setTimeout = (fn, ms = 0, ...a) => { if (!virt) return R.st(fn, ms, ...a); const id = nextId++; timers.set(id, { t: vnow + Math.max(0, +ms || 0), fn, a }); return id; };
  window.clearTimeout = (id) => { if (timers.has(id)) timers.delete(id); else R.ct(id); };
  window.setInterval = (fn, ms = 0, ...a) => { if (!virt) return R.si(fn, ms, ...a); const id = nextId++; timers.set(id, { t: vnow + Math.max(1, +ms || 1), fn, a, iv: Math.max(1, +ms || 1) }); return id; };
  window.clearInterval = (id) => { if (timers.has(id)) timers.delete(id); else R.ci(id); };
  window.requestAnimationFrame = (fn) => { if (!virt) return R.raf(fn); const id = nextId++; rafQ.push({ id, fn }); return id; };
  window.cancelAnimationFrame = (id) => { rafQ = rafQ.filter((r) => r.id !== id); R.caf(id); };
  const anims = new WeakMap();
  window.__vclock = {
    get virt() { return virt; },
    get now() { return vnow; },
    start() { vnow = R.now(); dbase = R.dnow() - vnow; virt = true; },
    realFrame() { return new Promise((r) => R.raf(() => r())); },
    syncAnims() {
      for (const a of document.getAnimations()) {
        let st = anims.get(a);
        if (st === undefined) { st = vnow - (a.currentTime || 0); anims.set(a, st); }
        try { a.pause(); a.currentTime = Math.max(0, vnow - st); } catch (e) { /* ignore */ }
      }
    },
    step(dtMs) {
      const target = vnow + dtMs;
      for (let guard = 0; guard < 500; guard++) {
        let best = null;
        for (const [id, t] of timers) if (t.t <= target && (!best || t.t < best[1].t)) best = [id, t];
        if (!best) break;
        const [id, t] = best; vnow = Math.max(vnow, t.t);
        if (t.iv) t.t += t.iv; else timers.delete(id);
        try { t.fn(...t.a); } catch (e) { console.error('timer', e); }
      }
      vnow = target;
      const q = rafQ; rafQ = [];
      for (const r of q) { try { r.fn(vnow); } catch (e) { console.error('raf', e && e.stack || e); } }
      this.syncAnims();
    }
  };
})();
