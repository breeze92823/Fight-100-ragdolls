# Fight 100 Ragdolls: CLIENT

First-person browser brawler: clear a restaurant of 100 ragdolls with fists and anything you can pick up. Vanilla Three.js + Rapier + Vite, no React.
The server is `../Fight-100-ragdolls-backend` (Colyseus + MongoDB, its own git repo). Plans: `../BUILD_PROMPT.md`, hub: `../HUB_PROMPT.md`; spec: `../GAME_SPEC.md`; state of the work: `../PROGRESS.md`; object checks: `OBJECTS.md`.

## Commands
- `npm run dev:offline` (no SDK, rules run in the browser) · `npm run dev:online` (talks to `ws://localhost:2567`) · `npm run build` · `npm test`.
- `npm run sync:shared`: **after every edit in `src/shared/`**. Copies the rules to the server repo and updates `HASH`; tests fail otherwise.
- `covers/` holds the two publishing covers; `APPROVALS.md` the approved ribbons and video items (keys and ids are permanent, a server test guards them).
- `npm run sim:run -- average 1`: the automatic player clears the stage at speed and prints times (balance target: 60 to 75 minutes for a person).
- In dev, `window.__g` (`src/dev.js`): `tp(x,z,angle)`, `left(n)`, `give(id)`, `spawn(role,dist)`, `hit(id,part)`, `god()`, `cash(n)`, `run(seconds)`, `stats()`, `go(level)` and `home()` (between hub and fight; await them), `place`. `?gym` opens a plain practice room.

## How it fits together
- `src/shared/`: every rule, identical on the server; no DOM, no Three.js, no Rapier. `balance.js` (numbers), `objects.js` (object registry), `layout.js` (rooms, walls, furniture, places, stations), `nav.js`, `combat.js` (`resolveHit`, used by both sides), `stage.js` (the simulation), `ai.js`, `bosses.js`, `economy.js` (profile, shop, goals, dailies), `speech.js`, `classes.js` (classes, crate, XP), `offers.js` (packs, events).
- Places: `venue.js` (shared) holds the hub (`hub.js`), its garage doors (free, setup, open, doors) and any number of fights (`stage.js`, at most `ROOM.fight` players each) and moves players between them (`bay`, `start`, `now`, `quit`, `go`, `home`); both extend `place.js`. The profile belongs to the seat, never to a place. `maps.js` lists the maps; `LEVELS` in `balance.js` the difficulty; one 100 per fight: `Stage.team` owns the count (change it only with `setCount`), `profile.run` holds one player's part and a copy of the count. Runs are never continued: START is always a new 100. `hubLayout.js` is the floor plan (tested for 3 m wide ways). On the client `main.js` has `enterPlace` (scene, colliders, camera, controls, HUD, platform signals) and `travel` (the door); `view.addPlace` builds a place in slices, both stay in memory; `Game.clearPlace` must reset everything new that a fight leaves behind. `game.peace` = in the hub.
- Traps: `shared/trapdata.js` (doors, machines, combos, upgrades, twists: data only) and `shared/traps.js` (`Stage.traps`, the rules; one per fight). One message in, `operate {id, do}`; every event out carries `by`, so teammates see who did it. Doors change the fight's own `Nav` (`setCells`); a ragdoll whose way is shut goes to state `bang`. New enemy states: `trap`, `bang`, `errand`, `dodge`; snapshots have a second flag byte (`g`). Client: `game/traps.js` (drawing in two batches, prompts, sounds; `see()` thins out far effects), `game/lessons.js` (first lesson, a tested pure function). A new kind of machine needs an outline size there (tested).
- Ragdoll movement: `dolls/motion.js` (planted steps, two-handed carrying); poses only shape the rest.
- Players: only the nearest `AVATARS` get their full avatar, the others are `game/figures.js` (one draw call).
- `game/session.js` sends the same messages to the server (`net.js`) or to a local `Venue`. `game/game.js` turns events (`e_*`) into the world, sound and HUD. `fight/combat.js` = input to moves to hits; a hit is shown at once with `resolveHit`, the stage's answer corrects it (`doll.mineN`).
- `fight/things.js` objects (one BatchedMesh, Rapier bodies asleep until touched, thrown things followed per tick), `fight/hands.js` first-person arms and held object (own scene and camera), `fight/fx.js` pooled effects.
- `dolls/`: `crowd.js` draws all ragdolls instanced (6 body draw calls + hats), `doll.js` one ragdoll (interpolation, animation, springs, face, damage), `ragdoll.js` physics body, `faces.js` face atlas and shader, `poses.js`, `outfits.js`. At most 16 vertex attributes: heads skip skin and cloth.
- `world/`: `kit.js` (vertex-coloured shapes, one shared material: `surf.x` gloss, `surf.y` glow), `models.js` (every object, origin = bottom centre = grip), `restaurant.js` (rooms as merged meshes; shells never cast shadows), `hub.js` (the warehouse; light is baked into vertex colours, one shadow map drawn once), `hubStands.js` (stand models and figures), `hubSigns.js` (all texts on one canvas, leaderboards on another).
- `audio/synth.js` renders all sounds and music in a worker; `audio.js` plays them (voice limit, limiter, band layers).
- `ui/`: `hud.js` (fight), `hubhud.js` (hub menu; `showKeys` / `showLevel` wait for phase H5), `nextstep.js` (the one hint and the badges, a tested pure function: only name what works), `startwin.js` + `mapart.js` (map, players, difficulty), `windows.js`, `style.css` (positions per device under "Hub"). `game/guide.js`: floor arrows. `reserve()` in `main.js` sets `--win-*` so that windows stay clear of Bloxity's toolbar and chat. `bloxity.js` is the only file that touches the SDK and never throws; `env.js` is the only source of Bloxity URLs.

## Rules
- Nothing is ever sold for Gems, Robux or real money. Cash only.
- Never build what Bloxity draws (menu, chat box, emote wheel, friends, avatar editor, leaderboard, sign-in). Never bind P, Enter or Ctrl. The HUD reads `onReservedAreas`.
- Keep the middle of the screen clear during play; pop-ups go beside the crosshair.
- Cartoon damage only: goo, stars, teeth, doll parts. Original faces, signs and icons.
- A new object = one line in `objects.js` + a model in `models.js` + a place in `layout.js`.
- Budgets: phone < 120 draw calls and < 150k triangles, laptop < 250 and < 500k; no allocations per frame during fights; pools for everything short-lived. When a device is slow, lower pixels, particles and shadows, never hit feedback.
- Every UI change: 360x640, 375x812, 812x375, 768x1024, 1366x768, 1920x1080; touch targets at least 44 px.
- A change of a message or rule that old clients cannot handle: raise `RULES_VERSION`.
- Pushing to `main` or `dev` deploys. Ask first. Record external assets in `CREDITS.md`.
