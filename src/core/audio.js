// Web Audio engine: buses, 3D one-shots, ambience loops, underwater filtering
// and a generative ambient score that reacts to time of day / danger / storms.
import { G } from './ctx.js';
import { sdk } from './sdk.js';
import { clamp, rand, pick } from './util.js';

const SFX = ['splash_big', 'splash_jump', 'splash_small', 'dive', 'swim1', 'swim2', 'hammer1', 'hammer2', 'hammer3', 'wood_break',
  'step1', 'step2', 'step3', 'step4', 'throw', 'throw2', 'bite', 'gull1', 'gull2', 'whale', 'eat', 'drink', 'bubbles', 'pop', 'click',
  'pickup', 'chop', 'stone', 'chime', 'discover', 'unlock', 'growl1', 'growl2', 'ratchet', 'hurt', 'gasp', 'thud', 'woodhit1', 'woodhit2',
  'cloth', 'thunder', 'heartbeat', 'pearl', 'combo', 'perfect', 'reveal', 'reveal_epic', 'reveal_legend', 'levelup2', 'buy', 'equip', 'hit'];
const LOOPS = ['amb_lap', 'amb_swell', 'amb_underwater', 'amb_wind', 'amb_storm', 'amb_rain', 'amb_fire', 'amb_creak', 'amb_boil', 'amb_tension', 'amb_sail', 'amb_reel'];

const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

class Music {
  constructor(ctx, out) {
    this.ctx = ctx;
    this.out = ctx.createGain(); this.out.gain.value = 1; this.out.connect(out);
    // Reverb
    this.verb = ctx.createConvolver();
    this.verb.buffer = this.makeIR(3.6);
    this.verbGain = ctx.createGain(); this.verbGain.gain.value = 0.55;
    this.verb.connect(this.verbGain).connect(this.out);
    // Echo for plucks
    this.delay = ctx.createDelay(2); this.delay.delayTime.value = 0.56;
    this.fb = ctx.createGain(); this.fb.gain.value = 0.34;
    const dl = ctx.createBiquadFilter(); dl.type = 'lowpass'; dl.frequency.value = 2600;
    this.delay.connect(dl).connect(this.fb).connect(this.delay);
    this.delayOut = ctx.createGain(); this.delayOut.gain.value = 0.35;
    dl.connect(this.delayOut).connect(this.out); this.delayOut.connect(this.verb);
    // Danger layer
    this.danger = 0; this.dangerGain = ctx.createGain(); this.dangerGain.gain.value = 0; this.dangerGain.connect(this.out);
    this.dangerGain.connect(this.verb);
    this.nextChord = 0; this.chordIdx = 0; this.mood = 'day'; this.nextPulse = 0; this.started = false;
    this.progressions = {
      day: [[50, 57, 60, 64, 65], [46, 53, 57, 62, 69], [48, 53, 57, 64, 67], [48, 55, 62, 64, 71]],
      night: [[50, 57, 60, 65], [45, 52, 55, 60], [46, 53, 58, 62], [45, 52, 57, 60]],
      wonder: [[53, 60, 64, 67, 72], [48, 55, 62, 64, 67], [50, 57, 62, 65, 69], [46, 53, 58, 62, 69]],
      storm: [[38, 50, 53, 57], [41, 46, 53, 58], [36, 48, 55, 58], [38, 45, 53, 57]]
    };
    this.scales = { day: [62, 64, 65, 67, 69, 71, 72, 74, 76, 77, 79], night: [62, 65, 67, 69, 72, 74, 77], wonder: [64, 67, 69, 72, 74, 76, 79, 81], storm: [50, 53, 55, 57, 60, 62] };
  }
  makeIR(sec) {
    const sr = this.ctx.sampleRate, len = Math.floor(sr * sec);
    const b = this.ctx.createBuffer(2, len, sr);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c);
      for (let i = 0; i < len; i++) { const t = i / len; d[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 2.6) * (i < sr * 0.02 ? i / (sr * 0.02) : 1); }
    }
    return b;
  }
  pad(notes, t0, dur, bright) {
    const ctx = this.ctx;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 0.6;
    f.frequency.setValueAtTime(bright * 0.6, t0);
    f.frequency.linearRampToValueAtTime(bright, t0 + dur * 0.5);
    f.frequency.linearRampToValueAtTime(bright * 0.55, t0 + dur + 2);
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(1, t0 + 2.8);
    g.gain.setValueAtTime(1, t0 + dur - 1.5);
    g.gain.linearRampToValueAtTime(0, t0 + dur + 2.5);
    f.connect(g); g.connect(this.out); g.connect(this.verb);
    const vol = 0.032 / Math.sqrt(notes.length);
    for (const n of notes) {
      for (const det of [-7, 6]) {
        const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(n); o.detune.value = det + rand(-2, 2);
        const og = ctx.createGain(); og.gain.value = vol;
        o.connect(og).connect(f); o.start(t0); o.stop(t0 + dur + 3);
      }
      const s = ctx.createOscillator(); s.type = 'sine'; s.frequency.value = mtof(n - 12);
      const sg = ctx.createGain(); sg.gain.value = vol * 0.9; s.connect(sg).connect(f); s.start(t0); s.stop(t0 + dur + 3);
    }
  }
  pluck(note, t0, vol = 0.07) {
    const ctx = this.ctx;
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(vol, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0008, t0 + 2.6);
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = mtof(note);
    const o2 = ctx.createOscillator(); o2.type = 'triangle'; o2.frequency.value = mtof(note) * 2.005;
    const g2 = ctx.createGain(); g2.gain.value = 0.25;
    o.connect(g); o2.connect(g2).connect(g);
    g.connect(this.out); g.connect(this.delay); g.connect(this.verb);
    o.start(t0); o2.start(t0); o.stop(t0 + 2.8); o2.stop(t0 + 2.8);
  }
  pulse(t0, strength) {
    // low heartbeat-like thump for danger
    const ctx = this.ctx;
    for (const [dt, a] of [[0, 1], [0.24, 0.6]]) {
      const o = ctx.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(78, t0 + dt); o.frequency.exponentialRampToValueAtTime(38, t0 + dt + 0.25);
      const g = ctx.createGain(); g.gain.setValueAtTime(0, t0 + dt); g.gain.linearRampToValueAtTime(0.5 * a * strength, t0 + dt + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + dt + 0.4);
      o.connect(g).connect(this.dangerGain); o.start(t0 + dt); o.stop(t0 + dt + 0.45);
    }
    // dissonant string-ish swell
    if (Math.random() < 0.35) {
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 420; f.Q.value = 2;
      const g = ctx.createGain(); g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(0.05 * strength, t0 + 0.8); g.gain.linearRampToValueAtTime(0, t0 + 2.4);
      for (const n of [62, 63]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(n); o.connect(f); o.start(t0); o.stop(t0 + 2.5); }
      f.connect(g).connect(this.dangerGain);
    }
  }
  update(mood, danger) {
    const ctx = this.ctx, now = ctx.currentTime;
    if (!this.started) { this.started = true; this.nextChord = now + 0.3; this.nextPulse = now + 1; }
    this.danger += (danger - this.danger) * 0.05;
    this.dangerGain.gain.setTargetAtTime(this.danger, now, 0.5);
    if (mood !== this.mood) { this.mood = mood; }
    if (now + 0.6 > this.nextChord) {
      const prog = this.progressions[this.mood] || this.progressions.day;
      const chord = prog[this.chordIdx % prog.length];
      const dur = this.mood === 'night' ? 11 : this.mood === 'storm' ? 8 : 9.5;
      const bright = this.mood === 'night' ? 900 : this.mood === 'storm' ? 700 : this.mood === 'wonder' ? 2400 : 1600;
      this.pad(chord, this.nextChord, dur, bright);
      const scale = this.scales[this.mood] || this.scales.day;
      const nPl = this.mood === 'night' ? 2 : this.mood === 'storm' ? 1 : this.mood === 'wonder' ? 6 : 4;
      for (let i = 0; i < nPl; i++) {
        if (Math.random() < 0.8) this.pluck(pick(scale), this.nextChord + 0.6 + Math.random() * (dur - 1.5), this.mood === 'night' ? 0.045 : 0.06);
      }
      this.chordIdx++;
      this.nextChord += dur - 1.2;
    }
    if (this.danger > 0.05 && now + 0.3 > this.nextPulse) {
      this.pulse(this.nextPulse, clamp(this.danger, 0, 1));
      this.nextPulse += 60 / (70 + 50 * this.danger);
    } else if (this.danger <= 0.05) this.nextPulse = now + 0.5;
  }
}

export const audio = {
  ctx: null, ready: false, buffers: {}, loops: {}, master: null, buses: {},
  uwAmount: 0, adMuted: false, loadedCount: 0, total: SFX.length + LOOPS.length,
  music: null,

  init() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC({ latencyHint: 'interactive' });
    const ctx = this.ctx;
    this.comp = ctx.createDynamicsCompressor();
    this.comp.threshold.value = -14; this.comp.knee.value = 12; this.comp.ratio.value = 3.5; this.comp.attack.value = 0.005; this.comp.release.value = 0.2;
    this.master = ctx.createGain(); this.master.gain.value = 0;
    this.master.connect(this.comp).connect(ctx.destination);
    this.uw = ctx.createBiquadFilter(); this.uw.type = 'lowpass'; this.uw.frequency.value = 20000; this.uw.Q.value = 0.8;
    this.uw.connect(this.master);
    for (const b of ['music', 'sfx', 'amb', 'ui', 'deep']) { this.buses[b] = ctx.createGain(); }
    this.buses.sfx.connect(this.uw); this.buses.amb.connect(this.uw);
    this.buses.music.connect(this.master); this.buses.ui.connect(this.master); this.buses.deep.connect(this.master);
    this.music = new Music(ctx, this.buses.music);
    this.applyVolumes();
    // Resume on any gesture (required on iOS where the context can be "interrupted").
    const resume = () => { if (this.ctx && this.ctx.state !== 'running' && !document.hidden) this.ctx.resume().catch(() => {}); };
    for (const ev of ['pointerdown', 'touchend', 'click', 'keydown']) window.addEventListener(ev, resume, { passive: true });
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      if (document.hidden) this.ctx.suspend().catch(() => {}); else if (G.started) this.ctx.resume().catch(() => {});
    });
    G.bus.on('ad:start', () => { this.adMuted = true; this.applyVolumes(); });
    G.bus.on('ad:end', () => { this.adMuted = false; this.applyVolumes(); });
    sdk.onSettings(() => this.applyVolumes());
  },

  applyVolumes() {
    if (!this.ctx) return;
    const s = G.settings, now = this.ctx.currentTime;
    const muted = sdk.muteAudio || this.adMuted;
    this.master.gain.setTargetAtTime(muted ? 0 : s.master, now, 0.05);
    this.buses.music.gain.setTargetAtTime(s.music * 0.8, now, 0.1);
    this.buses.sfx.gain.setTargetAtTime(s.sfx, now, 0.05);
    this.buses.ui.gain.setTargetAtTime(s.sfx * 0.7, now, 0.05);
    this.buses.amb.gain.setTargetAtTime(s.ambience, now, 0.1);
    this.buses.deep.gain.setTargetAtTime(s.ambience, now, 0.1);
  },

  async loadAll(onProgress) {
    if (!this.ctx) this.init();
    if (!this.ctx) return;
    const names = [...LOOPS.slice(0, 3), ...SFX, ...LOOPS.slice(3)];
    const loadOne = async (n) => {
      try {
        const res = await fetch('audio/' + n + '.mp3');
        const arr = await res.arrayBuffer();
        this.buffers[n] = await new Promise((ok, err) => this.ctx.decodeAudioData(arr, ok, err));
      } catch (e) { console.warn('audio load failed', n); }
      this.loadedCount++;
      if (onProgress) onProgress(this.loadedCount / this.total);
      const pend = this.loops[n];
      if (pend && pend.pending) this.startLoop(n);
    };
    // limited parallelism
    const queue = names.slice();
    const workers = [];
    for (let i = 0; i < 6; i++) workers.push((async () => { while (queue.length) await loadOne(queue.shift()); })());
    await Promise.all(workers);
    this.ready = true;
  },

  // One-shot. name may be an array of variants. opts: vol, rate, pos (Vector3), bus, delay
  play(name, opts = {}) {
    if (!this.ctx || this.ctx.state !== 'running') return null;
    if (Array.isArray(name)) name = pick(name);
    const buf = this.buffers[name];
    if (!buf) return null;
    const ctx = this.ctx;
    const src = ctx.createBufferSource(); src.buffer = buf;
    src.playbackRate.value = (opts.rate || 1) * (opts.vary === false ? 1 : rand(0.94, 1.06));
    const g = ctx.createGain(); g.gain.value = opts.vol === undefined ? 1 : opts.vol;
    let node = src.connect(g);
    if (opts.pos) {
      const p = ctx.createPanner();
      p.panningModel = 'equalpower'; p.distanceModel = 'inverse';
      p.refDistance = opts.ref || 4; p.maxDistance = 400; p.rolloffFactor = opts.rolloff || 1.1;
      if (p.positionX) { p.positionX.value = opts.pos.x; p.positionY.value = opts.pos.y; p.positionZ.value = opts.pos.z; }
      else p.setPosition(opts.pos.x, opts.pos.y, opts.pos.z);
      node = node.connect(p);
    }
    node.connect(this.buses[opts.bus || 'sfx']);
    src.start(ctx.currentTime + (opts.delay || 0));
    return { src, gain: g };
  },
  ui(name, vol = 0.5, rate = 1) { return this.play(name, { vol, bus: 'ui', rate, vary: rate === 1 }); },

  // Persistent loop with smoothed volume. Creates it on first call.
  setLoop(name, vol, bus = 'amb', rate = 1) {
    if (!this.ctx) return;
    let L = this.loops[name];
    if (!L) {
      L = this.loops[name] = { vol: 0, target: vol, bus, rate, pending: true, gain: null, src: null };
      if (this.buffers[name]) this.startLoop(name);
    }
    L.target = vol;
    if (L.src && rate !== L.rate) { L.rate = rate; L.src.playbackRate.setTargetAtTime(rate, this.ctx.currentTime, 0.1); }
  },
  startLoop(name) {
    const L = this.loops[name]; const ctx = this.ctx;
    if (!L || !this.buffers[name] || L.src) return;
    L.pending = false;
    L.gain = ctx.createGain(); L.gain.gain.value = 0;
    L.src = ctx.createBufferSource(); L.src.buffer = this.buffers[name]; L.src.loop = true; L.src.playbackRate.value = L.rate;
    L.src.connect(L.gain).connect(this.buses[L.bus]);
    L.src.start(ctx.currentTime, Math.random() * this.buffers[name].duration);
  },

  update(dt, camera, underwater, musicMood, danger) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    // listener
    const l = this.ctx.listener;
    const p = camera.position; const fw = camera.getWorldDirection(this._v || (this._v = camera.position.clone()));
    if (l.positionX) {
      l.positionX.setTargetAtTime(p.x, now, 0.02); l.positionY.setTargetAtTime(p.y, now, 0.02); l.positionZ.setTargetAtTime(p.z, now, 0.02);
      l.forwardX.setTargetAtTime(fw.x, now, 0.02); l.forwardY.setTargetAtTime(fw.y, now, 0.02); l.forwardZ.setTargetAtTime(fw.z, now, 0.02);
      l.upX.value = 0; l.upY.value = 1; l.upZ.value = 0;
    } else { l.setPosition(p.x, p.y, p.z); l.setOrientation(fw.x, fw.y, fw.z, 0, 1, 0); }
    // underwater muffling
    this.uwAmount += ((underwater ? 1 : 0) - this.uwAmount) * Math.min(1, dt * 6);
    this.uw.frequency.setTargetAtTime(20000 * Math.pow(0.03, this.uwAmount), now, 0.05);
    for (const n in this.loops) {
      const L = this.loops[n];
      if (L.gain) L.gain.gain.setTargetAtTime(L.target, now, 0.35);
    }
    if (this.music && G.started) this.music.update(musicMood, danger);
  }
};
