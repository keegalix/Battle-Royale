# Battle royale

Offline, low-poly, solo battle royale for Mac: you and 49 CPU players, dropped from an AC-130 onto a 2 km island. Three.js 0.170, TypeScript, esbuild, Electron. Target: 60 fps on an M1 with 8 GB. The user plays with an Xbox Series X controller, so everything must work on it.

## Rules
- `src/sim`, `src/world`, `src/ai`, `src/shared` never import three.js or touch the browser. They must run in plain Node (`node test/x.test.ts`), so: imports end in `.ts`, only erasable TypeScript (no enums, no parameter properties, no namespaces), `import type` for types.
- `src/shared/*`, `src/main.ts`, `src/render/index.ts`, `src/render/stage.ts`, `src/world/index.ts`, `src/world/parts.ts`, `build.mjs`, `dev/run.mjs`, `dev/host.mjs` belong to the orchestrator. If the contract is wrong or missing something, say so in your report; do not edit it.
- Edit only the files you own. Other agents are working in the same folder at the same time. Never run git commands that change anything (no add, commit, stash, checkout, reset).
- Player and bots act only through `Pawn.intent`. Nothing about a match may use `Math.random` or the clock: use `Rng` from a seed.
- Never allocate per frame or per tick in hot paths. Reuse vectors and arrays.
- Balance numbers live in one data file per system, with a comment on what each means.

## Look
Same family as RC Flight Sim (`../rc-flight-sim`, read only): matte two-tone toon shading, flat facets, no textures, warm small palette (`PAL` in `src/render/look/style.js`: cream, mustard, orange, teal, blue, ink, sage, haze). Build geometry with `Kit` / `loft` / `tint` from `src/render/look/kit.js`, colours on vertices, merged, drawn with the shared `PAINT` material. Characterful silhouettes with real detail, not bare boxes. No blood.

## Models must be sound (asked for by the user)
- Closed: every solid has all its faces and end caps; the inside of a surface never shows. `br.holes(object3D)` looks from 26 sides and must report `worst` at most 0.05. Only true sheets (leaves, canopy, flags) may be open, drawn double-sided.
- Joined: neighbouring parts overlap by a few millimetres (centimetres in buildings), nothing floats. `br.loose(object3D)` must return an empty list unless a part is meant to be separate.
- No see-through slits where parts meet, no flickering coplanar faces, no T-gaps between wall, gable, roof and floor.
- Consistent: same bevel sizes, segment counts, panel depth, detail density and colours for the same material across a family of models.
- The checks miss gaps that you can see straight through, so also look at close-ups from front, back, above, below and three-quarter views.

## Motion must be smooth (asked for by the user)
- Nothing snaps: every change of pose, stance, weapon, camera height or door eases from where it is now, also when it is interrupted halfway. No pops at the ends of loops.
- Controls answer at once: the move starts in the same tick as the press, and the easing is in the picture, never a delay in the rules.
- Feet stay where they are planted, hands stay on the weapon, weight leads the movement (anticipation, follow-through, settling).
- Everything is drawn between the last two simulation steps (`Frame.alpha`) and moves by `dt`, never by a fixed amount per frame.
- The camera never shakes enough to hurt aiming. The sights show exactly where shots go.

## Frame budget (whole game)
At most 250 draw calls and 600k triangles, simulation and AI 4 ms. Merge static geometry per 128 m chunk, instance everything repeated, give distant things a simpler version, hide interiors that are far away.

## Axes
Metres. +x east, +y up, -z north. Yaw 0 looks along -z, positive yaw turns left (three.js `rotation.y`). World is -1024..1024 in x and z.

## Running
- `npm run check` type-check. `npm test [part of name]` headless tests, run at the same time.
- `node dev/run.mjs dev/scripts/x.mjs [--out verification/x] [--size WxH] [--uncapped]` runs the real game, driven by a script; see `dev/host.mjs` for the tools (`ev`, `shot`, `record`, `tap`, `key`, `mouse`, `pad`, `press`, `frames`) and `window.br` in `src/main.ts`. It is silent, ignores real controllers and queues if another run is on. Never launch the game any other way.
- `br.look([x,y,z],[tx,ty,tz],fov)` places a free camera, `br.match.hour = 22` sets the time (with `br.match.opts.cycle = false`), `br.speed = 8` runs faster, `br.autopilot()` lets a bot play for you.
- Keep test files and scripts to about a minute each; split longer work into files that can run side by side.
- Look at your screenshots with the Read tool and fix what looks wrong before reporting. This Mac has 8 GB: one game window at a time, no background servers left running.
