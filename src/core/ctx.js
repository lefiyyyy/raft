// Global game context: every system registers itself here so modules can talk
// to each other without a tangle of imports.
import { Emitter } from './util.js';

export const G = {
  bus: new Emitter(),
  t: 0,            // total simulated time (s)
  dt: 0,           // last frame delta (s)
  realT: 0,
  frame: 0,
  paused: true,
  started: false,
  menuOpen: false, // any blocking UI (inventory / pause / dialogs)
  quality: 'high',
  isTouch: false,
  settings: {
    master: 0.9, music: 0.55, sfx: 0.9, ambience: 0.85,
    sensitivity: 1.0, invertY: false, fov: 75, quality: 'auto', hints: true,
    difficulty: 'normal', showFps: false, headBob: true
  }
};

// Tunables shared across systems.
export const C = {
  TILE: 1.5,            // raft foundation size (m)
  DECK: 0.32,           // deck top height above raft origin
  FLOOR_H: 2.45,        // upper floor height above deck
  EYE: 1.62,
  DRIFT_SPEED: 2.1,     // natural ocean current (m/s)
  SAIL_SPEED: 2.6,
  ENGINE_SPEED: 3.6,
  REACH: 3.0,
  DAY_LENGTH: 1260,     // seconds for full day/night cycle (21 min)
  WAKE_SIZE: 112,       // meters covered by the wake/foam texture
  DEST_DIST: 5200       // distance to Vesper Station from the start point
};
