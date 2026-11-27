// CrazyGames HTML5 SDK v3 wrapper.
// - Safe on any host: when the SDK is missing or the environment is "disabled",
//   every call becomes a no-op and the game keeps running.
// - Tracks gameplay state so gameplayStart/Stop are never sent twice in a row.
// - Ads: pause + mute only once an ad actually starts, resume on finish/error.
//   (Ads are disabled during Basic Launch; the game never depends on them.)
import { G } from './ctx.js';

const S = {
  sdk: null,
  env: 'disabled',
  ready: false,
  playing: false,
  loading: false,
  muteAudio: false,
  adPlaying: false,
  settingsListeners: []
};

function active() { return S.ready && S.sdk && (S.env === 'crazygames' || S.env === 'local'); }

export const sdk = {
  get env() { return S.env; },
  get active() { return active(); },
  get adPlaying() { return S.adPlaying; },
  get muteAudio() { return S.muteAudio; },

  async init() {
    try {
      const w = window;
      if (!w.CrazyGames || !w.CrazyGames.SDK) { console.info('[sdk] CrazyGames SDK not present – running standalone'); return; }
      S.sdk = w.CrazyGames.SDK;
      // init can hang on some hosts: never block the game for more than 4s.
      await Promise.race([S.sdk.init(), new Promise((r) => setTimeout(r, 4000))]);
      S.env = S.sdk.environment || 'disabled';
      S.ready = true;
      console.info('[sdk] environment:', S.env);
      if (active()) {
        try {
          const st = S.sdk.game.settings;
          S.muteAudio = !!(st && st.muteAudio);
          S.sdk.game.addSettingsChangeListener((ns) => {
            S.muteAudio = !!(ns && ns.muteAudio);
            for (const fn of S.settingsListeners) fn(ns);
          });
        } catch (e) { /* older SDK */ }
      }
    } catch (e) {
      console.warn('[sdk] init failed', e);
      S.env = 'disabled';
    }
  },

  onSettings(fn) { S.settingsListeners.push(fn); },

  systemInfo() {
    try { if (active()) return S.sdk.user.systemInfo || null; } catch (e) { /* ignore */ }
    return null;
  },

  deviceType() {
    const si = this.systemInfo();
    if (si && si.device && si.device.type) return si.device.type; // desktop | tablet | mobile
    // Off-platform fallback (CrazyGames asks to use systemInfo on their site).
    try { if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches && !window.matchMedia('(pointer: fine)').matches) return 'mobile'; } catch (e) { /* ignore */ }
    return 'desktop';
  },

  locale() {
    const si = this.systemInfo();
    return (si && si.locale) || navigator.language || 'en-US';
  },

  loadingStart() {
    if (S.loading) return; S.loading = true;
    try { if (active()) S.sdk.game.loadingStart(); } catch (e) { /* ignore */ }
  },
  loadingStop() {
    if (!S.loading) return; S.loading = false;
    try { if (active()) S.sdk.game.loadingStop(); } catch (e) { /* ignore */ }
  },
  gameplayStart() {
    if (S.playing) return; S.playing = true;
    try { if (active()) S.sdk.game.gameplayStart(); } catch (e) { /* ignore */ }
  },
  gameplayStop() {
    if (!S.playing) return; S.playing = false;
    try { if (active()) S.sdk.game.gameplayStop(); } catch (e) { /* ignore */ }
  },
  happytime() {
    try { if (active()) S.sdk.game.happytime(); } catch (e) { /* ignore */ }
  },

  // type: 'midgame' | 'rewarded'. Resolves to true only if the ad finished.
  requestAd(type = 'midgame') {
    return new Promise((resolve) => {
      if (!active()) { resolve(false); return; }
      let done = false;
      const finish = (ok) => {
        if (done) return; done = true;
        if (S.adPlaying) { S.adPlaying = false; G.bus.emit('ad:end'); }
        resolve(ok);
      };
      try {
        S.sdk.ad.requestAd(type, {
          adStarted: () => { S.adPlaying = true; G.bus.emit('ad:start'); },
          adFinished: () => finish(true),
          adError: () => finish(false)
        });
      } catch (e) { finish(false); }
      // Safety net: never leave the player stuck if callbacks never arrive.
      setTimeout(() => { if (!S.adPlaying) finish(false); }, 6000);
    });
  },

  // ---- Data module (progress save). Falls back to localStorage. ----
  dataGet(key) {
    try { if (active() && S.sdk.data) { const v = S.sdk.data.getItem(key); if (v !== null && v !== undefined) return v; } } catch (e) { /* fall through */ }
    try { return window.localStorage.getItem(key); } catch (e) { return null; }
  },
  dataSet(key, value) {
    let ok = false;
    try { if (active() && S.sdk.data) { S.sdk.data.setItem(key, value); ok = true; } } catch (e) { ok = false; }
    try { window.localStorage.setItem(key, value); ok = true; } catch (e) { /* private mode */ }
    return ok;
  },
  dataRemove(key) {
    try { if (active() && S.sdk.data) S.sdk.data.removeItem(key); } catch (e) { /* ignore */ }
    try { window.localStorage.removeItem(key); } catch (e) { /* ignore */ }
  }
};
