// Item database, recipes and loot tables.
import { weightedPick, randInt, chance } from '../core/util.js';

const I = {};
const def = (id, name, cat, o = {}) => { I[id] = Object.assign({ id, name, cat, stack: 20, desc: '' }, o); };

// ---- materials ----
def('plank', 'Plank', 'material', { desc: 'Driftwood plank. The backbone of every raft.', fuel: 1 });
def('plastic', 'Plastic', 'material', { desc: 'Sun-bleached plastic scraps. Light, buoyant, endless.' });
def('leaf', 'Palm Leaf', 'material', { desc: 'A dried frond. Twist it into rope or burn it as fuel.', fuel: 0.5 });
def('scrap', 'Scrap', 'material', { desc: 'Twisted metal salvage from the old world.' });
def('rope', 'Rope', 'material', { desc: 'Braided palm fibre. Holds everything together.' });
def('nail', 'Nail', 'material', { stack: 40, desc: 'Hammered from scrap.' });
def('stone', 'Stone', 'material', { desc: 'Smooth island stone.' });
def('sand', 'Sand', 'material', { desc: 'Fine white sand. Smelts into glass.' });
def('clay', 'Clay', 'material', { desc: 'Sticky seabed clay. Bakes hard in fire.' });
def('seaweed', 'Seaweed', 'material', { desc: 'Slippery kelp from the shallows.' });
def('ore', 'Metal Ore', 'material', { desc: 'Rust-veined rock. Smelt it into ingots.' });
def('ingot', 'Metal Ingot', 'material', { desc: 'A bar of smelted metal.' });
def('glass', 'Glass', 'material', { desc: 'Clear glass, smelted from sand.' });
def('bolt', 'Bolt', 'material', { desc: 'Threaded metal fastener.' });
def('hinge', 'Hinge', 'material', { desc: 'A small metal hinge.' });
def('cloth', 'Woven Cloth', 'material', { desc: 'Palm fibre woven into a tough cloth.' });
def('circuit', 'Circuit Board', 'material', { stack: 10, desc: 'Salvaged electronics. Rare and precious.', rare: true });
def('tooth', 'Shark Tooth', 'material', { desc: 'Serrated and razor sharp.' });

// ---- food & drink ----
const food = (id, name, f, w, hp, o = {}) => def(id, name, 'food', Object.assign({ stack: 10, food: f, water: w, hp }, o));
food('raw_pomfret', 'Raw Pomfret', 8, -2, -2, { raw: true, cooks: 'cooked_pomfret', cookTime: 14, fish: true, desc: 'A small silver fish. Better cooked.' });
food('cooked_pomfret', 'Cooked Pomfret', 28, 0, 2, { desc: 'Flaky and warm.' });
food('raw_mackerel', 'Raw Mackerel', 10, -2, -2, { raw: true, cooks: 'cooked_mackerel', cookTime: 16, fish: true, desc: 'Striped and oily.' });
food('cooked_mackerel', 'Cooked Mackerel', 38, 0, 3, { desc: 'Smoky, rich, filling.' });
food('raw_tuna', 'Raw Tuna', 14, -2, -2, { raw: true, cooks: 'cooked_tuna', cookTime: 20, fish: true, desc: 'A heavy catch.' });
food('cooked_tuna', 'Seared Tuna', 55, 0, 6, { desc: 'A feast at sea.' });
food('glimmer', 'Glimmerfish', 18, 4, 15, { raw: true, cooks: 'cooked_glimmer', cookTime: 18, fish: true, rare: true, desc: 'It glows. Locals say it heals.' });
food('cooked_glimmer', 'Glowing Fillet', 50, 6, 35, { rare: true, desc: 'Restores a great deal of health.' });
food('shark_meat', 'Raw Shark Meat', 10, -3, -3, { raw: true, cooks: 'shark_steak', cookTime: 22, desc: 'Tough. Cook it.' });
food('shark_steak', 'Shark Steak', 52, 0, 6, { desc: 'Revenge, served hot.' });
food('coconut', 'Coconut', 8, 20, 0, { desc: 'Sweet water and soft flesh.' });
food('mango', 'Wild Mango', 16, 8, 2, { plant: 'mango', desc: 'Juicy. Plant it to grow more.' });
food('potato', 'Sea Potato', 6, 0, 0, { raw: true, cooks: 'baked_potato', cookTime: 16, plant: 'potato', desc: 'Plant it, or bake it.' });
food('baked_potato', 'Baked Potato', 30, 0, 2, { desc: 'Simple. Perfect.' });
food('wrap', 'Seaweed Wrap', 62, 10, 8, { desc: 'Fish rolled in kelp. Sailor\'s favourite.' });
food('cup_salt', 'Cup of Seawater', 0, -14, -4, { stack: 1, drink: true, empty: 'cup_empty', desc: 'Undrinkable. Boil it in a purifier.' });
food('cup_fresh', 'Fresh Water', 0, 40, 0, { stack: 1, drink: true, empty: 'cup_empty', desc: 'Clean, life-giving water.' });
food('poultice', 'Seaweed Poultice', 0, 0, 40, { stack: 10, heal: true, desc: 'Wrap a wound. Restores health over a few seconds.' });

// ---- tools ----
const tool = (id, name, kind, dur, o = {}) => def(id, name, 'tool', Object.assign({ stack: 1, tool: kind, dur }, o));
tool('hook_plastic', 'Plastic Hook', 'hook', 70, { reel: 1, radius: 0.8, desc: 'Hold to charge, release to throw. Hold again to reel in debris.' });
tool('hook_scrap', 'Salvage Hook', 'hook', 180, { reel: 1.6, radius: 1.25, desc: 'Heavier, faster, wider catch.' });
tool('spear_wood', 'Wooden Spear', 'spear', 60, { dmg: 20, desc: 'Keeps the shark honest.' });
tool('spear_tooth', 'Tooth Spear', 'spear', 110, { dmg: 32, desc: 'Barbed with shark teeth.' });
tool('spear_metal', 'Metal Spear', 'spear', 180, { dmg: 46, desc: 'A real weapon.' });
tool('hammer', 'Building Hammer', 'hammer', 0, { desc: 'Build and repair your raft. Right-click to choose a piece.' });
tool('axe', 'Driftwood Axe', 'axe', 70, { dmg: 12, desc: 'Fell palm trees for planks, leaves and coconuts.' });
tool('rod', 'Fishing Rod', 'rod', 50, { desc: 'Cast, wait for the bite, then reel.' });
tool('bait', 'Shark Bait', 'bait', 0, { stack: 5, desc: 'Throw it in the water to distract the shark.' });
tool('spyglass', 'Spyglass', 'spyglass', 0, { desc: 'Hold right mouse to zoom.' });
tool('cup_empty', 'Empty Cup', 'cup', 0, { stack: 5, desc: 'Scoop seawater from the edge of the raft.' });
def('flippers', 'Flippers', 'equip', { stack: 1, slot: 'feet', desc: 'Swim 45% faster. Equip from inventory.' });
def('mask', 'Diving Mask', 'equip', { stack: 1, slot: 'head', desc: '+70% breath underwater.' });
def('vest', 'Shark-Plate Vest', 'equip', { stack: 1, slot: 'body', desc: 'Takes 35% less damage from bites.' });

// ---- placeables ----
const place = (id, name, o = {}) => def(id, name, 'place', Object.assign({ stack: 5 }, o));
place('purifier', 'Simple Purifier', { size: [1, 1], desc: 'Boils seawater into fresh water. Needs fuel.' });
place('grill', 'Simple Grill', { size: [2, 1], desc: 'Cooks raw food. Needs fuel.' });
place('chest', 'Storage Crate', { size: [2, 1], slots: 15, desc: 'Stores 15 stacks.' });
place('chest_large', 'Salvage Locker', { size: [2, 1], slots: 30, desc: 'Stores 30 stacks.' });
place('net', 'Collection Net', { edge: true, desc: 'Place on a raft edge. Catches debris drifting through it.' });
place('crop', 'Crop Plot', { size: [3, 1], desc: 'Plant potatoes or mangoes. Rain keeps them watered.' });
place('hammock', 'Hammock', { size: [3, 1], desc: 'Sleep through the night. Sets your respawn point.' });
place('anchor', 'Driftwood Anchor', { size: [1, 1], desc: 'Drop it to stop drifting – perfect beside an island.' });
place('sail', 'Sail', { size: [1, 1], desc: 'Raise it and set a heading. Moves your raft with the wind.' });
place('smelter', 'Clay Smelter', { size: [1, 1], desc: 'Smelts ore into ingots and sand into glass.' });
place('lantern', 'Lantern', { size: [1, 1], desc: 'A warm light for long nights.' });
place('rain_catcher', 'Rain Catcher', { size: [1, 1], desc: 'Collects fresh water from rain and morning dew.' });
place('helm', 'Helm', { size: [1, 1], desc: 'Steer your raft from anywhere on deck.' });
place('engine', 'Driftmotor', { size: [2, 1], desc: 'A salvaged motor. Burns planks for steady thrust.' });
place('receiver', 'Radio Receiver', { size: [2, 1], desc: 'Tunes in to distant signals. Needs an antenna.' });
place('antenna', 'Antenna', { size: [1, 1], desc: 'Boosts the receiver\'s range.' });
place('flag', 'Pennant', { size: [1, 1], desc: 'Fly your colours.' });
place('trophy', 'Jaw Trophy', { size: [1, 1], rare: true, desc: 'The jaws of the beast that hunted you.' });

def('bottle', 'Message in a Bottle', 'misc', { stack: 5, desc: 'Use it to read the message inside.' });
def('treasure', 'Sealed Cache', 'misc', { stack: 5, rare: true, desc: 'Use it to break it open.' });

export const ITEMS = I;
export const item = (id) => I[id];

// ---- build pieces (placed with the hammer, cost is taken directly) ----
export const PIECES = {
  foundation: { name: 'Foundation', cost: { plank: 2, plastic: 2 }, desc: 'Expands your raft.', score: 10 },
  floor: { name: 'Floor', cost: { plank: 2 }, desc: 'Look up to build the storey above, look down to extend yours. Rests on pillars or walls.', score: 14 },
  wall: { name: 'Wall', cost: { plank: 2 }, desc: 'Shelter from wind and spray. Holds up the floor above.', score: 6 },
  window: { name: 'Window', cost: { plank: 2, glass: 1 }, desc: 'A wall with a glazed window. Holds up the floor above.', score: 9 },
  door: { name: 'Doorway', cost: { plank: 3 }, desc: 'A wall you can walk through.', score: 8 },
  railing: { name: 'Railing', cost: { plank: 1, rope: 1 }, desc: 'Keeps you from slipping overboard.', score: 3 },
  pillar: { name: 'Pillar', cost: { plank: 2 }, desc: 'Holds up the floor above. Works on every storey.', score: 5 },
  stairs: { name: 'Stairs', cost: { plank: 5 }, desc: 'Climb to the next storey.', score: 18 },
  roof: { name: 'Roof', cost: { leaf: 3, plank: 1 }, desc: 'A thatch roof over walls or pillars.', score: 10 },
  remove: { name: 'Dismantle', cost: {}, desc: 'Remove a piece and recover half its cost.', score: 0 }
};
export const PIECE_ORDER = ['foundation', 'floor', 'wall', 'window', 'door', 'railing', 'pillar', 'stairs', 'roof', 'remove'];

// ---- recipes ----
// unlock: 'start' | 'discover' (all ingredients discovered) | 'bp' (blueprint)
export const RECIPES = [
  { id: 'rope', n: 1, cost: { leaf: 2 }, tab: 'Essentials', unlock: 'start' },
  { id: 'cloth', n: 1, cost: { leaf: 4, rope: 1 }, tab: 'Essentials', unlock: 'start' },
  { id: 'nail', n: 3, cost: { scrap: 1 }, tab: 'Essentials', unlock: 'discover' },
  { id: 'bolt', n: 2, cost: { ingot: 1, scrap: 1 }, tab: 'Essentials', unlock: 'discover' },
  { id: 'hinge', n: 1, cost: { ingot: 1, nail: 2 }, tab: 'Essentials', unlock: 'discover' },
  { id: 'cup_empty', n: 1, cost: { plastic: 4 }, tab: 'Food & Water', unlock: 'start' },
  { id: 'bait', n: 1, cost: { raw_pomfret: 2, rope: 1 }, tab: 'Food & Water', unlock: 'discover' },
  { id: 'wrap', n: 1, cost: { cooked_mackerel: 1, seaweed: 2 }, tab: 'Food & Water', unlock: 'discover' },
  { id: 'poultice', n: 1, cost: { seaweed: 3, cloth: 1 }, tab: 'Food & Water', unlock: 'discover' },
  { id: 'hook_plastic', n: 1, cost: { plank: 2, plastic: 4, rope: 2 }, tab: 'Tools', unlock: 'start' },
  { id: 'hook_scrap', n: 1, cost: { plank: 2, scrap: 2, rope: 3, nail: 2 }, tab: 'Tools', unlock: 'discover' },
  { id: 'spear_wood', n: 1, cost: { plank: 4, rope: 2 }, tab: 'Tools', unlock: 'start' },
  { id: 'spear_tooth', n: 1, cost: { plank: 2, tooth: 3, rope: 2 }, tab: 'Tools', unlock: 'discover' },
  { id: 'spear_metal', n: 1, cost: { plank: 2, ingot: 2, rope: 2, tooth: 1 }, tab: 'Tools', unlock: 'discover' },
  { id: 'hammer', n: 1, cost: { plank: 3, rope: 2 }, tab: 'Tools', unlock: 'start' },
  { id: 'axe', n: 1, cost: { plank: 2, scrap: 2, rope: 2 }, tab: 'Tools', unlock: 'discover' },
  { id: 'rod', n: 1, cost: { plank: 3, rope: 4 }, tab: 'Tools', unlock: 'start' },
  { id: 'spyglass', n: 1, cost: { glass: 1, scrap: 2, plank: 1 }, tab: 'Tools', unlock: 'discover' },
  { id: 'flippers', n: 1, cost: { plastic: 6, rope: 2 }, tab: 'Equipment', unlock: 'start' },
  { id: 'mask', n: 1, cost: { glass: 1, plastic: 4, rope: 2 }, tab: 'Equipment', unlock: 'discover' },
  { id: 'vest', n: 1, cost: { cloth: 4, scrap: 4, tooth: 2 }, tab: 'Equipment', unlock: 'discover' },
  { id: 'purifier', n: 1, cost: { plastic: 6, leaf: 3, plank: 2 }, tab: 'Raft', unlock: 'start' },
  { id: 'grill', n: 1, cost: { plank: 5, leaf: 3, plastic: 2 }, tab: 'Raft', unlock: 'start' },
  { id: 'chest', n: 1, cost: { plank: 6, rope: 2 }, tab: 'Raft', unlock: 'start' },
  { id: 'crop', n: 1, cost: { plank: 4, rope: 2, leaf: 3 }, tab: 'Raft', unlock: 'start' },
  { id: 'hammock', n: 1, cost: { plank: 4, rope: 6, cloth: 2 }, tab: 'Raft', unlock: 'start' },
  { id: 'rain_catcher', n: 1, cost: { plastic: 4, plank: 3, rope: 2 }, tab: 'Raft', unlock: 'start' },
  { id: 'net', n: 1, cost: { plank: 6, rope: 6, nail: 2 }, tab: 'Raft', unlock: 'bp' },
  { id: 'chest_large', n: 1, cost: { plank: 6, hinge: 2, nail: 4 }, tab: 'Raft', unlock: 'discover' },
  { id: 'smelter', n: 1, cost: { clay: 6, stone: 4, plank: 2 }, tab: 'Raft', unlock: 'discover' },
  { id: 'lantern', n: 1, cost: { glass: 1, ingot: 1, rope: 1 }, tab: 'Raft', unlock: 'discover' },
  { id: 'flag', n: 1, cost: { plank: 1, cloth: 1 }, tab: 'Raft', unlock: 'discover' },
  { id: 'anchor', n: 1, cost: { plank: 5, rope: 6, plastic: 2 }, tab: 'Navigation', unlock: 'start' },
  { id: 'sail', n: 1, cost: { plank: 6, cloth: 3, rope: 4 }, tab: 'Navigation', unlock: 'bp' },
  { id: 'helm', n: 1, cost: { plank: 6, bolt: 2, hinge: 1 }, tab: 'Navigation', unlock: 'bp' },
  { id: 'receiver', n: 1, cost: { circuit: 1, ingot: 2, scrap: 4, glass: 1 }, tab: 'Navigation', unlock: 'bp' },
  { id: 'antenna', n: 1, cost: { ingot: 3, bolt: 2, circuit: 1 }, tab: 'Navigation', unlock: 'bp' },
  { id: 'engine', n: 1, cost: { ingot: 4, circuit: 2, bolt: 4, scrap: 4 }, tab: 'Navigation', unlock: 'bp' }
];
export const TABS = ['Essentials', 'Tools', 'Food & Water', 'Raft', 'Navigation', 'Equipment'];

// smelter processing
export const SMELT = { ore: 'ingot', sand: 'glass', clay: 'stone' };

// blueprint progression order
export const BLUEPRINTS = ['net', 'sail', 'receiver', 'antenna', 'helm', 'engine'];

const T_BARREL = [['plank', 22], ['plastic', 20], ['leaf', 16], ['scrap', 12], ['rope', 7], ['nail', 4], ['raw_pomfret', 5], ['coconut', 5], ['potato', 4], ['mango', 3], ['cup_empty', 1.5], ['cloth', 2.5], ['circuit', 1.1], ['glass', 1], ['ingot', 1.4], ['bottle', 1.6]];
const T_CRATE = [['plank', 10], ['scrap', 14], ['nail', 10], ['rope', 8], ['ingot', 6], ['bolt', 4], ['hinge', 3], ['circuit', 3.5], ['cloth', 6], ['glass', 3], ['potato', 3], ['mango', 2], ['raw_tuna', 2], ['poultice', 2]];
const T_ISLAND = [['ore', 8], ['clay', 6], ['stone', 6], ['ingot', 4], ['circuit', 3], ['bolt', 3], ['hinge', 2], ['glass', 3], ['mango', 3], ['cloth', 4]];
const STACK_N = { plank: [2, 4], plastic: [2, 4], leaf: [2, 4], scrap: [1, 3], rope: [1, 2], nail: [3, 6], cloth: [1, 2], ingot: [1, 2], ore: [1, 3], clay: [1, 3], stone: [1, 3], bolt: [1, 3] };

function roll(table, n) {
  const out = {};
  for (let i = 0; i < n; i++) {
    const id = weightedPick(table);
    const r = STACK_N[id] || [1, 1];
    out[id] = (out[id] || 0) + randInt(r[0], r[1]);
  }
  return out;
}
export function loot(kind) {
  if (kind === 'barrel') return roll(T_BARREL, randInt(3, 5));
  if (kind === 'crate') return roll(T_CRATE, randInt(4, 6));
  if (kind === 'island') return Object.assign(roll(T_CRATE, randInt(3, 5)), roll(T_ISLAND, randInt(3, 4)));
  if (kind === 'supply') { const o = roll(T_CRATE, randInt(7, 9)); o.circuit = (o.circuit || 0) + 2; return o; }
  if (kind === 'tide') { const o = roll(T_BARREL, randInt(5, 7)); Object.assign(o, roll(T_CRATE, 3)); if (chance(0.5)) o.cooked_glimmer = 1; return o; }
  return {};
}
