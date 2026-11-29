# RAFTBITE — Shark Survival

A first-person ocean survival game built for **CrazyGames** with **three.js**. You wake up adrift on four foundations of driftwood.
Hook flotsam, craft tools, expand your raft, keep yourself fed and watered, fight off a shark that keeps coming back bigger,
explore islands, and follow a radio signal to **Vesper Station**.

## Run / build

```bash
npm install
npm run dev        # local dev server (http://localhost:5173)
npm run build      # production build -> dist/
npm run zip        # dist/ -> raftbite-crazygames.zip (upload this to CrazyGames)
```

The build uses only relative paths, ~6.5 MB in total (well under the 20 MB mobile-homepage limit) and fewer than 100 files.

## Features

- **Photoreal ocean:** a Gerstner-wave surface with analytic normals plus detail normal maps. It has Fresnel sky reflections, subsurface glow, sun glitter, whitecaps, a live foam/wake simulation (shark fin trails, splashes, hook ripples) and raft-edge foam. It also has turquoise lagoons around islands, caustics on submerged surfaces, and Snell's window when you dive.
- **Sky & weather:** a procedural sky with clouds, stars, moon and a full day/night cycle. Storms bring big swells, rain and lightning; image-based lighting updates live. Post-processing adds bloom, sun glare, grading, an underwater filter and damage vignettes.
- **The shark, "Gnash":** a procedurally modelled, vertex-animated shark with its fin and tail cutting the surface. It circles the raft, stalks swimmers, bites foundations, and breaches out of the water. Its scars glow at night and its eyes turn red when it hunts. Each defeat brings it back bigger, through five tiers ending in a boss, "Gnash the Elder". A HUD "hunt eye" shows its intent, and a heartbeat plays when it is near a swimmer.
- **Raft building:** foundations, floors on pillars, walls, railings, stairs, repair and dismantle.
- **Stations:** purifier, grill, smelter, crop plot, storage crates, collection nets, rain catcher, hammock (sleep / respawn), anchor, sail, helm, Driftmotor, radio receiver + antenna, lantern, pennant and trophy.
- **Survival:** health, hunger, thirst and breath. You can swim, dive, fish (with a tension mini-game), use a spear, fell trees, gather on islands and loot caches.
- **Progression:**
  - 15-step story quest line and 2 rotating bounties
  - XP ranks with perks, 24 achievements and discovery-based recipe unlocks
  - Blueprints from caches, supply drops and bottles
  - Lore notes in bottles, random sea events (flotsam fields, supply drops, whales, jellyfish blooms)
  - A **daily Tide Chest** with a streak bonus, for day-1 retention
- **Procedural islands:** atolls, rocky islands and wrecks with palms, fruit bushes, ore boulders, reef, seaweed, clay, scrap and loot caches.
- **Audio:** CC0 ambience and SFX with 3D positioning and underwater muffling. A generative ambient score shifts with day, night, storms, islands and danger.

## First minute (new players)

The tutorial is short and action-first (about 5 s of reading in total): look, walk, a guaranteed TRIPLE HAUL on
the first cast, the shark bursts out of the water next to you (~15 s in) and bites the raft — you get a spear and
drive it off (+25 Pearls), a golden Lucky Flotsam drifts by, then you get a hammer and place your first foundation,
which immediately earns the first base rating (Raft Camp) with a fanfare. Every step gives XP, so the first rank-up
lands within the first minute. Returning players meet the first shark of each session ~20 s in with a breach
beside the raft.

## Building

- Five storeys: floors, pillars, walls, stairs and stations work on every level (deck + four upper floors).
- Floors rest on pillars or walls of the storey below and may reach two cells out from a supported floor.
  Remove a support and everything that depended on it comes down.
- Pieces: foundation, floor, wall, window, doorway (walk-through), railing, pillar, stairs, thatch roof, dismantle.
- Look up to build the storey above, look down to extend the floor you stand on. Hold the button and sweep to build fast.
- Base rating: every piece and every storey adds points (shown while holding the hammer). Nine ratings from
  Driftwood Raft to Legend of the Deep; each new rating pays Pearls and XP with a fanfare. Height achievements:
  Crow's Nest, Skyline, Stilt Fort, Sea Citadel.
- Old saves load unchanged (their upper floor becomes storey 2).

## Main menu, worlds and Shop

- **Worlds:** up to four save slots, each with a live thumbnail, day, raft size, distance, rank and its own difficulty. Saves live under `driftwake_world_<id>`; the profile (Pearls, cosmetics, boosts, world list) under `driftwake_profile_v1`.
- **Pearls:** a soft currency earned only by playing. Sources are objectives, bounties, achievements, rank-ups, shark kills, landfalls, haul combos, barrels and crates, Lucky Flotsam and the daily Tide Chest streak. New players start with 250.
- **Shop:**
  - Live rotating 3D previews.
  - Raft deck finishes, float colours, sails, hook skins and pennants.
  - Two pets (Pinch the hermit crab, Skipper the gull).
  - Consumable boosts: Lucky Hook, Shark Repellent, Sailor's Charm, Supply Flare and Salvage Kit.
  - Discounted bundles with countdowns, plus a daily deal that rotates at midnight.
  - No real-money purchases; that would come later through CrazyGames' own payment integration, if at all.
- **Tutorial:** nine guided in-game steps (look, move, throw, reel, vitals, crafting, the shark, goals). It highlights the HUD element it talks about, can be skipped with H, and rewards 50 Pearls.
- **Reward feedback:** perfect-throw zone on the hook charge ring, haul combos, rarity-coloured loot reveals, floating damage numbers with crits and hit-stop, Pearl showers, the rank-up burst, and slow motion on a shark kill.

## CrazyGames SDK (v3)

`src/core/sdk.js` wraps the SDK. It is safe on any host: when the SDK is missing or the environment is `disabled`, every call is a no-op.

| Requirement | Where |
|---|---|
| `SDK.init()` on the loading screen | `main.js` → `sdk.init()` (4 s timeout so loading never blocks) |
| `loadingStart` / `loadingStop` | `main.js` around asset loading |
| `gameplayStart` when the player gets control, `gameplayStop` on pause / menus / death | `game.start`, `ui.open` / `ui.close` |
| `happytime()` used sparingly | first shark kill, the Elder boss, lighting the beacon |
| Data module for progress save (falls back to `localStorage`) | `sdk.dataGet` / `dataSet` (autosave every 30 s + on hide) |
| Respect `settings.muteAudio` + listener | `audio.applyVolumes()` |
| Ads: mute/pause on `adStarted`, resume on `adFinished`/`adError` | `sdk.requestAd()`; one midgame request at the respawn break. Ads are disabled in Basic Launch and the game continues immediately. |
| Device detection via `user.systemInfo` | `sdk.deviceType()` → touch controls |

When submitting, enable **Progress Save → "Yes, using the Data Module"** so saves sync for logged-in players.

## Quality checklist (CrazyGames requirements)

- Relative paths only; ~6.5 MB build. Initial download is far below 20 MB.
- One click from the title screen into gameplay; the click also captures the mouse.
- No custom fullscreen button, no external links, English UI, PEGI-12-friendly (no gore).
- Escape is never bound. Losing pointer lock opens the pause menu.
- Keys use physical codes (AZERTY-safe), and labels are localised with the Keyboard Map API.
- `user-select: none`; the AudioContext is resumed on every gesture (iOS).
- Fixed-step physics, so movement is identical at 60, 144 and 240 Hz.
- Automatic quality tiers plus dynamic resolution keep low-end devices (4 GB Chromebooks) smooth.
- Responsive HUD tested at 800×450, 821×462, 1280×720 and 1920×1080. Touch controls appear on mobile and tablet.
- Phones: dedicated touch layout for landscape and portrait (safe-area aware), tested at 740×320, 780×340 and 390×760.
  The canvas re-measures its container every few frames, so iframe resizes and rotations never leave a half-drawn screen.

## Controls

WASD move · Mouse look · Space jump/swim up/climb · C dive · Shift sprint · E interact (hold to gather) · LMB use (hold to charge) ·
RMB build menu / zoom · R rotate / secondary · Tab inventory & crafting · J journal · F quick-eat · Q drop · P pause · 1–0 / wheel hotbar.

**Touch:** a floating thumb-stick on the left (push it all the way up to sprint), drag anywhere on the right to look.
The big action button is labelled with what the held item does (THROW / REEL / STRIKE / BUILD / EAT…) and you can
drag on it to aim while holding. JUMP is always there; DIVE, ROTATE, PIECES/ZOOM and the gold interact pill
("Pick up Plank", "Pet Pinch"…) only appear when they do something. Tap hotbar slots to select. In the bag, tap an item
for Use / Equip / Move / Split, or tap another slot to move it. Tap the objective card to expand it.

## Project layout

```
src/core   ctx, sdk, input, audio (+ generative music), assets, shared shader uniforms
src/world  env (sky/weather), ocean, post, particles, debris, islands, fauna
src/game   items, inventory, models, raft, stations, player, tools, shark, interact, progress, game
src/ui     ui (HUD + screens), icons (3D-rendered item icons), touch
public/    textures, audio, fonts, style.css
```

See `CREDITS.md` for third-party assets (all CC0 / OFL).
