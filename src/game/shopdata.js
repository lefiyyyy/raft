// Shop catalogue: cosmetics (deck finish, floats, sails, hook heads, flags,
// pets), consumable boosts, bundles and the rotating daily deal.
import { mulberry32, todayKey } from '../core/util.js';

export const RARITY = {
  common: { name: 'Common', col: '#b9c3c2' },
  rare: { name: 'Rare', col: '#5cc4ff' },
  epic: { name: 'Epic', col: '#c58cff' },
  legendary: { name: 'Legendary', col: '#ffc24d' }
};

const C = [];
const add = (o) => C.push(Object.assign({ rarity: 'common', price: 0 }, o));
// deck finish (tints every plank on the raft)
add({ id: 'deck_driftwood', slot: 'deck', cat: 'Raft', name: 'Driftwood Deck', desc: 'Weathered planks, exactly as the sea gave them.', color: 0xffffff });
add({ id: 'deck_bleached', slot: 'deck', cat: 'Raft', name: 'Sun-Bleached Deck', desc: 'Pale, salt-dried boards that glow at noon.', color: 0xf6ecd8, rough: 1, price: 180 });
add({ id: 'deck_teak', slot: 'deck', cat: 'Raft', name: 'Island Teak Deck', desc: 'Warm honey-coloured hardwood. Smells like summer.', color: 0xe0955a, price: 260, rarity: 'rare' });
add({ id: 'deck_seaglass', slot: 'deck', cat: 'Raft', name: 'Sea-Glass Paint', desc: 'Hand-painted turquoise, chipped by a hundred storms.', color: 0x86d6c8, price: 340, rarity: 'rare' });
add({ id: 'deck_ebony', slot: 'deck', cat: 'Raft', name: 'Charred Ebony Deck', desc: 'Fire-hardened black planks. Sharks hate it. Probably.', color: 0x6a5852, price: 420, rarity: 'epic' });
add({ id: 'deck_gold', slot: 'deck', cat: 'Raft', name: 'Gilded Deck', desc: 'Every plank leafed in gold. Utterly impractical. Perfect.', color: 0xffd27a, metal: 0.55, price: 900, rarity: 'legendary' });
// floats
add({ id: 'float_blue', slot: 'float', cat: 'Raft', name: 'Blue Barrels', desc: 'Classic salvage floats.', color: 0x1f5fa6 });
add({ id: 'float_sunset', slot: 'float', cat: 'Raft', name: 'Sunset Floats', desc: 'Bright orange buoys you can see from a mile away.', color: 0xe8682a, price: 150 });
add({ id: 'float_lemon', slot: 'float', cat: 'Raft', name: 'Lemon Floats', desc: 'Sunny yellow drums.', color: 0xf0c430, price: 150 });
add({ id: 'float_kelp', slot: 'float', cat: 'Raft', name: 'Kelp Green Floats', desc: 'Camouflaged among the seaweed.', color: 0x3f7a46, price: 220, rarity: 'rare' });
add({ id: 'float_chrome', slot: 'float', cat: 'Raft', name: 'Chrome Floats', desc: 'Polished steel drums that mirror the sky.', color: 0xcfd6dc, metal: 1, price: 520, rarity: 'epic' });
// sails
add({ id: 'sail_canvas', slot: 'sail', cat: 'Sails', name: 'Plain Canvas', desc: 'Patched, faithful, beige.', pattern: 'plain', c1: '#efe5cb' });
add({ id: 'sail_crimson', slot: 'sail', cat: 'Sails', name: 'Crimson Sail', desc: 'Deep red cloth that burns in the sunset.', pattern: 'plain', c1: '#b8322a', price: 220 });
add({ id: 'sail_stripes', slot: 'sail', cat: 'Sails', name: 'Harbour Stripes', desc: 'Bold red and cream stripes.', pattern: 'stripes', c1: '#f4efe4', c2: '#c8462c', price: 320, rarity: 'rare' });
add({ id: 'sail_tide', slot: 'sail', cat: 'Sails', name: 'Tide Emblem', desc: 'Midnight blue with a sea-glass wave crest.', pattern: 'emblem', c1: '#123a4a', c2: '#7fe0c8', price: 480, rarity: 'epic' });
add({ id: 'sail_dusk', slot: 'sail', cat: 'Sails', name: 'Dusk Gradient', desc: 'Dyed from tangerine to violet.', pattern: 'gradient', c1: '#ff9a4a', c2: '#5a2a6a', price: 560, rarity: 'epic' });
add({ id: 'sail_aurora', slot: 'sail', cat: 'Sails', name: 'Aurora Sail', desc: 'Shimmers green and violet like polar light.', pattern: 'aurora', c1: '#0b1a2c', c2: '#59ffc8', price: 950, rarity: 'legendary' });
// hook heads
add({ id: 'hook_orange', slot: 'hook', cat: 'Hooks', name: 'Classic Hook', desc: 'Orange plastic. It works.', color: 0xe0662a });
add({ id: 'hook_neon', slot: 'hook', cat: 'Hooks', name: 'Neon Hook', desc: 'Glows green so you never lose it in the waves.', color: 0x4dff9a, glow: 0.9, price: 200, rarity: 'rare' });
add({ id: 'hook_bone', slot: 'hook', cat: 'Hooks', name: 'Bone Hook', desc: 'Carved from whale bone by a patient sailor.', color: 0xf0e8d4, price: 260, rarity: 'rare' });
add({ id: 'hook_obsidian', slot: 'hook', cat: 'Hooks', name: 'Obsidian Hook', desc: 'Black volcanic glass, razor clean.', color: 0x1c1c26, metal: 0.6, price: 340, rarity: 'epic' });
add({ id: 'hook_gold', slot: 'hook', cat: 'Hooks', name: 'Golden Hook', desc: 'Solid gold prongs. Flotsam practically jumps on.', color: 0xffc94a, metal: 1, price: 800, rarity: 'legendary' });
// flags
add({ id: 'flag_ember', slot: 'flag', cat: 'Flags', name: 'Ember Pennant', desc: 'A plain red pennant.', pattern: 'plain', c1: '#c8462c' });
add({ id: 'flag_tide', slot: 'flag', cat: 'Flags', name: 'Tide Pennant', desc: 'Sea-glass waves on deep blue.', pattern: 'waves', c1: '#123a4a', c2: '#7fe0c8', price: 160 });
add({ id: 'flag_check', slot: 'flag', cat: 'Flags', name: 'Regatta Check', desc: 'Black and white racing checks.', pattern: 'check', c1: '#f2f2f2', c2: '#161616', price: 200, rarity: 'rare' });
add({ id: 'flag_fin', slot: 'flag', cat: 'Flags', name: 'Fin Hunter', desc: 'A white shark fin on blood orange. Earned it.', pattern: 'fin', c1: '#d9531e', c2: '#fff6e8', price: 360, rarity: 'epic' });
add({ id: 'flag_star', slot: 'flag', cat: 'Flags', name: 'North Star', desc: 'Gold star on navy. Points the way home.', pattern: 'star', c1: '#13234a', c2: '#ffd36a', price: 420, rarity: 'epic' });
// pets
add({ id: 'pet_crab', slot: 'pet', cat: 'Pets', name: 'Pinch the Crab', desc: 'A hermit crab who patrols your deck and loves head scratches.', price: 600, rarity: 'epic' });
add({ id: 'pet_gull', slot: 'pet', cat: 'Pets', name: 'Skipper the Gull', desc: 'A loyal seagull that perches on your raft and squawks at sharks.', price: 750, rarity: 'legendary' });
// boosts (consumable, used from the pause menu)
add({ id: 'boost_lucky', type: 'boost', cat: 'Boosts', name: 'Lucky Hook', desc: '10 minutes: 50% more flotsam, more barrels and lucky golden debris.', price: 90, rarity: 'rare', dur: 600 });
add({ id: 'boost_repel', type: 'boost', cat: 'Boosts', name: 'Shark Repellent', desc: '5 minutes: the shark keeps its distance from you and your raft.', price: 120, rarity: 'rare', dur: 300 });
add({ id: 'boost_xp', type: 'boost', cat: 'Boosts', name: "Sailor's Charm", desc: '15 minutes: +50% XP from everything.', price: 80, rarity: 'common', dur: 900 });
add({ id: 'boost_flare', type: 'boost', cat: 'Boosts', name: 'Supply Flare', desc: 'Fire it and a supply crate full of rare parts drifts to your raft.', price: 150, rarity: 'epic' });
add({ id: 'boost_kit', type: 'boost', cat: 'Boosts', name: 'Salvage Kit', desc: '12 Plank, 12 Plastic, 8 Palm Leaf, 4 Rope and 4 Scrap, instantly.', price: 110, rarity: 'common' });

export const CATALOG = C;
export const byId = (id) => C.find((c) => c.id === id) || BUNDLES.find((b) => b.id === id);
export const CATS = ['Featured', 'Raft', 'Sails', 'Hooks', 'Flags', 'Pets', 'Boosts'];

export const BUNDLES = [
  { id: 'bundle_starter', bundle: true, name: 'Castaway Starter Pack', tag: 'BEST VALUE', once: true, items: ['hook_neon', 'boost_kit', 'boost_kit', 'boost_lucky', 'boost_xp'], price: 240, rarity: 'rare', desc: 'Everything a new castaway needs: a glowing hook, two salvage kits and a luck boost.' },
  { id: 'bundle_captain', bundle: true, name: "Captain's Bundle", tag: 'LIMITED', weekly: true, items: ['sail_stripes', 'flag_check', 'deck_teak', 'float_sunset'], price: 640, rarity: 'epic', desc: 'Dress your raft like a harbour champion: striped sail, regatta flag, teak deck and orange floats.' },
  { id: 'bundle_survivor', bundle: true, name: 'Survivor Supplies', tag: 'HOT', items: ['boost_repel', 'boost_repel', 'boost_flare', 'boost_lucky', 'boost_xp'], price: 380, rarity: 'rare', desc: 'Two shark repellents, a supply flare, luck and XP boosts.' },
  { id: 'bundle_legend', bundle: true, name: 'Legend of the Deep', tag: 'LEGENDARY', items: ['deck_gold', 'hook_gold', 'sail_aurora', 'pet_gull'], price: 2390, rarity: 'legendary', desc: 'The rarest finish for the bravest raft: gilded deck, golden hook, aurora sail and Skipper the Gull.' }
];
export function bundleValue(b) { return b.items.reduce((s, id) => s + (byId(id).price || 0), 0); }

// one discounted cosmetic per day, the same for everyone that day
export function dailyDeal(ownedFn) {
  const key = todayKey();
  let seed = 0; for (const ch of key) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  const rnd = mulberry32(seed);
  const pool = C.filter((c) => c.price > 0 && c.type !== 'boost');
  const pick = pool[Math.floor(rnd() * pool.length)];
  const off = [0.3, 0.4, 0.5][Math.floor(rnd() * 3)];
  return { item: pick, off, price: Math.round(pick.price * (1 - off) / 5) * 5, owned: ownedFn(pick.id) };
}
export function msToMidnight() { const n = new Date(); const m = new Date(n); m.setHours(24, 0, 0, 0); return m - n; }
export function msToWeekEnd() { const n = new Date(); const m = new Date(n); const d = (7 - n.getDay()) % 7; m.setDate(n.getDate() + d); m.setHours(24, 0, 0, 0); return m - n; }
export function fmtCountdown(ms) {
  const s = Math.max(0, Math.floor(ms / 1000)); const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
  const p = (v) => String(v).padStart(2, '0');
  return (d ? d + 'd ' : '') + p(h) + ':' + p(m) + ':' + p(x);
}
