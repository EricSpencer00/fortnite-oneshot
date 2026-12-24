# Oneshot Royale

A free battle royale that runs in your browser: you and 29 bots drop onto an island, loot, build and fight until one is left.

**Play:** [https://ericspencer.us/fortnite-oneshot/](https://ericspencer.us/fortnite-oneshot/)

It's a static site. There's nothing to install and no server, and it loads nothing from third parties. The first load is about 1.2 MB, compared with about 40 MB for the old Godot export.

## Features
- **Battle bus → skydive → glider:** jump whenever you like, and look down to dive faster. The glider opens on its own close to the ground.
- **Island:** procedural terrain with hills, a road network and seven named towns, each with its own landmark (clock tower, lighthouse, water tower and so on). Houses can be entered, have doors and windows, and some have two floors with stairs. There are also forests, rocks, cars and breakable crates for cover.
- **Weapons:** AR, pump shotgun, SMG, bolt sniper (with a scope) and pistol, each in five rarities. Shots are hitscan and land on the crosshair. There are headshots, damage falloff, bloom, recoil, ADS and reloads.
- **Building:** walls, floors and ramps on a 4 m grid, in wood, stone or metal. Pieces gain HP while they build up, and you can ramp-rush.
- **Harvesting:** hit trees, rocks, crates and cars with the pickaxe to collect materials.
- **Loot:** floor loot, chests, ammo types, and heals (bandages, med kits, shield potions). Eliminated players drop everything they had.
- **Storm:** six phases that shrink, with damage that ramps up.
- **Bots:** they drop near the bus route, loot and upgrade their guns, open chests, and set off early enough to beat the storm. In a fight they pick the gun that suits the range, strafe, and wall up to heal when they're low. They react to gunfire and hunt for the last place they saw you rather than tracking you through walls. There are three difficulty levels.
- **Characters:** animated robots ("RobotExpressive" by Tomás Laulhé / Quaternius, CC0) with run, jump and death animations. They aim their guns with procedural arm IK, and you can dance with **B**. Bots dance after they get an elimination.
- **Fun stuff:** three loot llamas hidden on the island, supply drops that fall with a blue beam after storm phases 1 and 3, XP popups (eliminations, headshots, streaks, chests, survival), "DOUBLE ELIM!" banners, shield-break and elimination effects, and a victory dance with confetti and an orbiting camera.
- **World:** grass that sways in the wind around you, swaying trees, water that's turquoise in the shallows and deep blue further out with lapping shoreline foam, and dirt plazas in the towns.
- **Magic Mouse and trackpads:** one swipe moves one slot (or one build piece in build mode). Ctrl+click aims if right click is off, there's an optional toggle-to-aim mode, raw unaccelerated pointer-lock input, and an invert-scroll option.
- **HUD:** compass with safe-zone and supply-drop markers, minimap, full map (M), kill feed, damage numbers, hit markers, damage-direction arcs, a storm timer, and a hotbar using generated icons.

## Controls
| Key | Action |
| --- | --- |
| WASD / Mouse | Move / aim |
| Left / right click | Fire or use / aim down sights |
| Space / Shift | Jump or deploy / sprint |
| E / R | Pick up or open chest / reload |
| 1 / 2–6 / wheel | Pickaxe / inventory slots / cycle |
| Q / X / C | Build wall / floor / ramp (click to place) |
| G / M / Esc | Change material / map / pause |
| B | Emote (dance) |
| Ctrl + click | Aim, for a Magic Mouse without right click |

## Tech
- [three.js](https://threejs.org) r170, vendored in `vendor/` and loaded through an import map. Everything else is plain ES modules in `js/`.
- Rendering is kept cheap so it stays fast:
  - Trees, rocks, bushes, cars and crates are drawn with instancing.
  - Each weapon is one baked mesh, and loot and chests are culled by distance.
  - Each town's houses are merged into one draw per material.
  - Tracers and particles each use a single pooled draw call.
  - Pixel ratio is capped, and in "Auto" graphics mode resolution and shadows scale down if FPS drops.
- There's no physics engine. Collision uses a spatial hash of AABBs and ramps, raycasts step through the grid with DDA, and the terrain is a height grid that physics and the mesh share, so you stand on exactly the ground you see.
- The audio is all synthesized with WebAudio, so there are no sound files.
- The textures, sky, title art and item icons were made with ChatGPT image generation. They were then made seamless and compressed to WebP (`assets/`).

| File | Purpose |
| --- | --- |
| `js/main.js` | renderer, input, player controller, camera, match flow |
| `js/bot.js` | bot AI |
| `js/combat.js` | hitscan shooting and harvesting |
| `js/build.js` | building |
| `js/world.js` / `js/terrain.js` | island generation |
| `js/physics.js` | collision and raycasts |
| `js/loot.js`, `js/storm.js`, `js/hud.js`, `js/fx.js`, `js/audio.js`, `js/character.js` | loot, storm, HUD, effects, sound and character models |

## Run locally
```bash
python3 -m http.server 8000
```
Then open http://localhost:8000. ES modules need a server, so opening the file directly won't work.

To test from the dev console: `__osr.startMatch()` starts a match, and `__osr.sim(60)` fast-forwards the simulation by 60 s.

## Tests and deploy
```bash
npm ci                # esbuild and Playwright, for tests and the production build only
npm test              # gameplay checks, then simulated full matches
npm run test:dist     # build dist/ and smoke-test it
```
- `tests/qa.js` holds the gameplay checks: the drop, looting, shooting, heals, building, harvesting, storm, input, bot behaviour, every staircase, menus and full matches.
- `tests/soak.js` plays whole matches and checks every tick for characters inside walls or under the ground, stuck bots, misplaced loot, and matches that never finish.
- `tests/run.mjs` runs both headlessly in Chromium. You can also run them from the browser console: `await import('./tests/qa.js')`, then read `window.__qa`.

`npm run build` bundles everything into `dist/` with hashed file names. GitHub Actions runs the tests on every pull request, and deploys `dist/` to Pages from `main` only if they pass.

The earlier Rust/macroquad and Godot builds are still in git history.
