---
name: anime-impact
description: Makes a three.js game look and hit like an anime fight scene. Cel shading on the game's own materials (hard light bands, blue-violet shadows, crisp rim light, a glossy hair-shine band on round shapes), outlines that keep their width on screen, a saturated sky with big flat cel clouds, and anime colours for grey placeholder art. Big hits get hit-stop and impact frames (a black-and-white manga ink frame, the same inverted with focus lines and colour fringing, then screen shake); dashes get speed lines and a one-frame smear; launched targets leave a dust trail and crack the ground where they land. Flash-safe by default (at most 3 flashes a second, plus a reduced-flashes mode). Keeps 60 fps and adds a toggle key. Use when the user types /anime-impact or asks for anime, manga or cel-shaded combat, impact frames, hit-stop, speed lines or "make my hits feel like an anime". For other engines (Unity, Unreal, Godot, Babylon, PlayCanvas, 2D) it explains how to get the same effect.
argument-hint: "[toggle key, default I]"
---

# anime-impact

Make the user's game look like an anime fight scene and make its big hits land like one, while it stays fully playable at 60 fps.
Only the look and feel change: never touch game rules, damage, physics, collisions or input. The only timing change is the hit-stop, which the game opts into by using the delta time `anime.update(dt)` returns.

The engine is [anime.js](anime.js) next to this file (three.js r155 or newer, `WebGLRenderer`; it imports only `three`). What it does:

- **Cel shading on the game's own materials.** Each material is cloned and patched with `onBeforeCompile` (all clones share one program cache key, so there are only a few shader programs):
  - a 2 or 3 band light ramp with a hard shadow edge;
  - shadows tinted a cool blue-violet instead of grey;
  - a crisp rim light on curved silhouettes;
  - a glossy band on round character parts, like an anime hair shine (a crisp toothed arc, not a soft blob);
  - aerial haze toward the horizon colour.
  Textures and real colours are kept. Untextured grey placeholders get a saturated anime palette by name (hero honey, dragon crimson with a lighter belly, green leaves, terracotta roofs, grass-green ground, sand paths, blue water…).
- **Outlines.** An inverted hull on every mesh, about 2.6 px wide at 1080p at any distance, clamped to a min and max in metres and to the mesh's own size. Normals are averaged first, so boxes have no gaps at their corners. Skinned, instanced and morphed meshes work.
- **Sky and light.** A saturated gradient sky with big hard-edged cel clouds (white tops, lavender undersides) replaces the background. A shadow-casting key light along the game's own sun direction replaces its directional lights, and floors get big two-tone painted patches.
- **Impact frames.** `anime.hit({ point, strength, object, direction })`:
  - heavy hits get a hit-stop (0.12 s) and three impact frames of 1/24 s each: ink, invert, fringe;
  - the **ink** frame is a manga panel:
    - the light (not the colours) becomes paper white, a light screentone and a near-black screentone;
    - thick silhouette and crease lines, with a white gap behind overlapping parts so they stay apart;
    - far objects dropped to paper;
    - black focus lines bursting from the hit point and a black impact burst behind the subjects;
  - the **invert** frame is the same inverted, with chromatic split;
  - the **fringe** frame is the colour scene with chromatic split and white focus lines;
  - then the game snaps back with screen shake and a short burst of speed lines;
  - light hits get one ink frame and a short hit-stop.
  It all costs one scene render into a render target plus one full-screen pass, and only on those frames.
- **Speed lines and smears.** `anime.track(object)` adds screen-space streaks while the object moves fast, plus a one-frame smear on its fast parts (the mesh stretched back toward where it was). `anime.speedLines(strength)` is the manual version.
- **Knockback.** `anime.launch(object)` gives a launched target a trail of cel-shaded, outlined dust puffs. `anime.landed(object, position, speed)` adds a dust ring, a procedural ground crack (dark radial cracks with lighter chipped edges, fading after 4 s) and a small shake.
- **Effects.** Fire, explosion flashes and smoke (found by name) become solid cel blobs with hard bands instead of see-through spheres:
  - fire and blasts go white-hot core, yellow, orange, then red rim;
  - smoke has a light top and a lavender underside;
  - they fade by a ragged dissolve driven by the opacity the game already animates.
- **Flash safety.** By default there are never more than 3 flashes in any one second. Further heavy hits get a non-flash colour-fringe frame with speed lines, and further light hits get hit-stop and shake only. `reducedFlashes: true` replaces inversion and full-screen ink with a mild desaturate plus speed lines. See step 7: the game must offer this as a setting.
- **Speed.** Measured at 1080p on an Apple M4 in the test game: with anime on, 145 to 235 fps across our runs (the slowest runs were 145, 177 and 207 fps; p95 under 9 ms a frame). With it off, the game runs at 325 to 400 fps. Numbers vary a lot between runs and machines, so measure your own (step 8). The toggle key switches everything off and restores the original game exactly.

`$ARGUMENTS` may name the toggle key (for example `K` or `F4`). Default: `I`.

## 0. Check the engine

Look at `package.json`, imports and project files.

- **three.js** (including React Three Fiber, Threlte or TresJS on top of three) with `WebGLRenderer`: continue below. With `WebGPURenderer`, tell the user anime.js needs the WebGL renderer, and continue only if they can switch.
- **Anything else** (Unity, Godot, Unreal, Babylon.js, PlayCanvas, Bevy, a 2D engine): do not edit code. Read [engines.md](engines.md) and give the user the recipe for their engine, adapted to what you see in their project. Then stop.

## 1. Read the game first

Find and note:

1. Where `WebGLRenderer`, `Scene` and the main camera are created, the main loop with its delta time, and the render call (`renderer.render(scene, camera)`, an `EffectComposer`, or R3F's automatic render).
2. **Every hit event.** Melee punches and swings, projectiles landing, "takeDamage", "onHit" or "hurt" functions, collision callbacks, attack raycasts. For each one, note:
   - what you can get: the world hit point, the target's root object, the attack direction;
   - whether it is a big hit (heavy attack, finisher, charged shot, critical) or a small one.
3. **Knockback and landing.** Code that launches a target (a "knockback", "launch" or "ragdoll" function, a big upward velocity) and where it touches the ground again. If there is no landing callback, find where the target's `y` is clamped to the floor while it was airborne.
4. **Fast movers.** Dashes, lunges, rolls, sprint boosts, the player's velocity vector, fast enemies.
5. How objects are named or grouped (mesh names, parent groups, GLTF node names), to colour grey placeholders by role. Note which materials are untextured grey.
6. The characters' root objects (player, NPCs, enemies, bosses).
7. Which keys the game uses. The toggle key must be free; if `I` is taken, pick a free one and tell the user.
8. The world scale and floor height. A character should be about 1.5–2 units tall; if not, set `worldScale` (metres per unit). The floor height goes in `groundY`, or `groundAt(x, z)` for uneven terrain.

If the game has **no** hit at all, add the smallest repeatable one: a key that calls the game's own attack, or a click raycast that calls `anime.hit` on what it hits. Tell the user you added it.

## 2. Record the "before"

Use [scripts/shoot.mjs](scripts/shoot.mjs). It opens the game in headless Chrome on a virtual clock. The game advances exactly the time you ask for, and `Math.random` is seeded, so before and after match frame for frame.

```bash
# once, if Playwright is missing (it uses the installed Google Chrome when there is one):
npm i -D playwright            # and, only if Chrome is not installed: npx playwright install chromium
# start the dev server in the background on a free port (e.g. npx vite --port 5400 --strictPort), then:
mkdir -p anime-shots
node "${CLAUDE_SKILL_DIR}/scripts/shoot.mjs" --url "http://localhost:PORT/" --gif anime-shots/before.gif --t 0.1 --seconds 4 --fps 20
node "${CLAUDE_SKILL_DIR}/scripts/shoot.mjs" --url "http://localhost:PORT/" --out anime-shots/before.png --t 1.6
```

**Use the same punch for before and after.** The clip must show a big hit landing, and if the game has them, a dash and a target flying back and landing.
- **Make the hit repeatable.** Use a demo or attract mode or a URL flag if the game has one (in the test game: `?demo=punch&capture`). Otherwise drive it with keys: `--keys "0.2:ShiftLeft,0.7:KeyL"`. If the hit needs aiming, add a URL flag that places the player in front of a target and attacks on a timer, and tell the user.
- **Hits on other targets.** `--eval` can place the player once and `--keys` attacks, with no game changes. Put the player about a metre from the target, facing it, in the game's own follow camera (no camera eval):
  ```bash
  node "${CLAUDE_SKILL_DIR}/scripts/shoot.mjs" --url "http://localhost:PORT/?capture" --out anime-shots/tree-ink.png --t 0.95 --keys "0.6:KeyL" \
    --eval "if(!window.__p){window.__p=1; const p=game.scene.getObjectByName('tree').getWorldPosition(new game.THREE.Vector3()); game.hero.root.position.set(p.x+1.3,0,p.z); game.hero.facing=-Math.PI/2; game.hero.root.rotation.y=-Math.PI/2}"
  ```
  Adapt the names: the target's object name, the player object, and how the game stores facing. Log hits with the probe below to find the ink time. Try a tree, a house, a rock and the boss.
- **The before's hit time, before anime is installed.** The probe below needs anime. In the plain game, watch something the hit changes and log it, such as a knockback flag, a health value, or the attack's "landed" boolean:
  `--eval "const k=game.dragon.knockedBack; if(k&&!window.__k)console.warn('hit at',(performance.now()/1000).toFixed(3)); window.__k=k"`.
  If there is nothing to watch, shoot the before GIF now and the before still later: once anime is in, its probe gives the hit's game time, and `?anime=0` at that `--t` is the before.
- **GIF frame rate.** Use `--fps 20` (or 24) for the GIFs. Impact frames last 1/24 s, and at 15 fps some fall between GIF frames.
- **Find the hit times (after anime is installed).** Log every hit with its strength, and pick the **heavy** one. A demo often lands a jab first.
  ```bash
  node "${CLAUDE_SKILL_DIR}/scripts/shoot.mjs" --url "http://localhost:PORT/" --out anime-shots/probe.png --t 3 \
    --eval "const h=game.anime&&game.anime.lastHit; if(h&&h.at!==window.__h){window.__h=h.at; console.warn(h.strength,'hit at',h.at.toFixed(3),'game time',game.anime.gameTime(h.at).toFixed(3))}"
  ```
  - **Hit-stops shift everything after them.** Each one freezes the game for a moment (0.05 s for a light hit, 0.125 s for a heavy one), so in the after, every later moment comes later than in the before.
    - Pick the after's `--t` values from the log above. Never reuse the before's `--t` for a moment that follows a hit.
    - The same moment in the before is at `--t` = the logged game time.
  - **The stills:**
    - Take the ink-frame still 1–2 frames after the heavy hit (hit time + 0.02 s); the invert is at about +0.06 s and the fringe at about +0.1 s.
    - Take `after.png` about 0.17 s after the heavy hit (speed lines, shake, target launching).
    - Take `before.png` at the moment of contact (the heavy hit's game time).
  - **A hit lands mid-frame.** The game is inside its update when it calls `anime.hit`, so that frame still advances by the full dt; the freeze starts with the next `update()`. The impact frames start at once, on that same frame's `anime.render()`.
- **Camera.** Pick a close, dramatic angle where the fist (or weapon) and the target both show, and use exactly the same camera for before and after:
  `--eval "game.camera.position.set(2.8,2,15); game.camera.lookAt(0,3.75,5.8); game.anime ? game.anime.render() : game.renderer.render(game.scene, game.camera)"`.
  - The eval re-renders after every frame, so it must call `anime.render()` once anime is installed (that is where impact frames and shake are drawn).
  - A camera move written as a function of `performance.now()` (the virtual clock) is fine. For example, hold on the punch, then pan to follow the target to where it lands.
  - This needs the game to expose its objects, for example on `window.game`. Add that one line if it doesn't.
- **Errors.** The script prints page errors, console errors and warnings (WebGL ones included) and failed requests.
- **Look.** Look at the still and the GIF frames yourself. To pull exact frames out of a GIF: `ffmpeg -i x.gif -vsync 0 f%03d.png`.

## 3. Install

Copy `"${CLAUDE_SKILL_DIR}/anime.js"` into the project's source folder, e.g. `src/anime.js`.

## 4. Wire it up

```js
import { AnimeImpact } from './anime.js';

const anime = new AnimeImpact(renderer, scene, camera, {
  characters: [player.root, boss.root],     // gloss bands, stronger rim and outlines (default: found by name)
  reducedFlashes: settings.reducedFlashes,  // step 7
});
if (new URLSearchParams(location.search).get('anime') !== '0') anime.enable();   // ?anime=0 shows the original
anime.bindKey('KeyI');
anime.track(player.root, { velocity: () => player.velocity });   // dash speed lines and limb smears

// main loop: anime.update takes the real dt and returns the game's dt (0 during hit-stop).
// Feed the returned dt to gameplay, animation, particles and the game clock.
const gameDt = anime.update(dt);
// ...the game updates with gameDt...
anime.render(scene, camera);   // instead of renderer.render(scene, camera)

window.game = { ...window.game, anime };   // so shoot.mjs --eval can reach it
```

- **The dt.** Pass `update()` the game's own clamped dt. Use what it returns everywhere the game advances time, including the timer that drives demos and cooldowns. Otherwise the hit-stop has no effect. Outside a hit-stop it returns the exact same number.
- **EffectComposer or bloom.** Impact frames and the sky need `anime.render()`.
  - Call `anime.update(dt)` as above, then `anime.render(scene, camera)` when an impact frame is showing (`anime.impactAt()` is not null), and the composer otherwise.
  - Or put the composer's output through a `RenderPass` that renders with `anime.render`.
  - Keep it simple: if the composer only adds bloom, turn the bloom off while anime is on.
- **React Three Fiber.** Create it in a component with `useThree()`. Call `anime.update(delta)` in `useFrame` (priority 1), and take over rendering with `anime.render(scene, camera)`.
- **Spawned objects.** Meshes added later (enemies, pickups, debris) are converted automatically on the next frame.
- **Leaving things alone.**
  - Effects named like fire, flame, explosion, blast, flash, spark, smoke, dust or steam that use see-through or unlit materials get anime's solid cel effect material.
    - The game keeps animating `mesh.material.opacity`, and that drives the dissolve. Its scale and position animations are untouched.
    - Set `effects: false` to keep them as they are.
  - Other custom `ShaderMaterial`s, `MeshBasicMaterial`s, points, lines, sprites, additive and see-through materials keep their materials. Grey ones among them get an anime colour by name, in place.
  - For anything else, pass `skip: (obj) => …`, or set `obj.userData.animeSkip = true`.
- **Runtime material changes.** If the game changes a material at runtime (a hit flash, a team colour), apply it to `anime.materialOf(mesh)` while anime is on. If the game swaps `mesh.material` for a new one, anime converts the new one by itself.
- **Raycasts.** Outlines are child meshes with raycasting switched off, so the game's hit tests are unchanged.

## 5. Hits, knockback and dashes

For every event from step 1, keep everything the game already does and add one line:

```js
// in the hit handler
anime.hit({ point: hitPoint, strength: isHeavy ? 'heavy' : 'light', object: targetRoot, direction: attackDir });

// where the game launches a target (right after its own knockback call)
anime.launch(target.root);
// where it touches down
target.onLand = (position, speed) => anime.landed(target.root, position, speed);
```

- **Heavy or light.** Heavy is for hits the player should feel: finishers, charged attacks, criticals, knockbacks. Ordinary jabs, arrows and machine-gun bullets are `'light'`; don't call `hit` at all for chip damage that happens many times a second.
- **Point.** `point` is the world contact point, and the focus lines burst from it. The ink frame keeps whole objects near it and drops whole objects farther than `dropDistance` (6 m) to paper. A character, a house or a tree is never cut in half. With no point, the target's centre is used.
- **Landing.** If the game has no landing callback, detect it: `if (wasAirborne && !target.airborne) anime.landed(target.root, target.root.position, speed)`.
- **Dashes.**
  - `anime.track(object, { velocity })`: pass `velocity` when the game keeps one, so speed is exact and scrubbable; otherwise speed comes from position changes. Lines start at `minSpeed` (11 m/s) and are full at `maxSpeed` (22 m/s).
  - Every tracked mesh that moves faster than `smearSpeed` (7 m/s) gets the one-frame smear, so a punching fist smears even when the body stands still.
  - For a one-off burst (a teleport, a super move), call `anime.speedLines(1, { duration: 0.4, mode: 'radial', point })` or `{ mode: 'parallel', direction }`.
- **Keep the old effects.** Hit sparks, sounds, damage numbers and the game's own camera shake all stay.

## 6. Colours

With `recolor: 'grey'` (the default), untextured grey materials get colours by name. Real colours are kept (a little more saturated, `saturation: 1.12`) and textures are never touched.

Names are matched as whole words, on the mesh and then up its parents. Each name is split on separators, digits and camelCase (`nameWords('explosionFlash_01')` is `'explosion flash'`), so a rule for "lash" never fires on "flash", and "rim" never fires on "brim".

| Name contains | Colour |
|---|---|
| hero, player, character, npc | honey `#e6ba6d` (mittens/gloves red, feet brown, hat brown) |
| dragon, boss, monster, enemy, beast | crimson `#e2453c`, belly `#ffd99a`, wings deep red, horns/teeth/spikes ivory |
| eye / pupil / mouth | white with a gloss catchlight / ink / dark red |
| leaves, bush, foliage / grass | three greens / blade green |
| trunk, wood / fence, post, rail | bark / light plank |
| roof / walls, house / door / window / chimney | terracotta, red, blue, orange per house / cream, peach, sky, mint per house / brown / sky blue / brick |
| rock, boulder, stone / pedestal, column | cool lavender greys (darker for dark-grey parts) / light stone |
| ground, floor, terrain / path, road, sand / water, pond | grass green / sand / blue |
| fire, flame / smoke, dust / flash, spark | orange / cream / warm white (in place, on effect materials) |

- **Override any of it.** Pass `colorFor: (mesh, originalMaterial) => hex | null` (null means the default guess), or `nameColours: [[/\bcrates?\b/i, [0xc98d52]], ...DEFAULT_NAME_COLOURS]`. Your rules are tested against the split, lower-case words, so use `\b` word boundaries.
- **Recolour real colours too.** `recolor: 'all'` does that.
- **Vary neighbours.** Several groups with the same name, such as houses or trees, get different entries from the list. Keep characters the brightest, most saturated things on screen.

## 7. Flash safety (do not skip)

Impact frames are full-screen black-and-white flashes and inversions. They can trigger seizures in people with photosensitive epilepsy.

- **The budget is on by default.** anime.js never shows more than `maxFlashesPerSecond` (3) flash frames in any rolling one-second window. Each ink or inverted frame counts as one, wherever it falls inside the window. Never raise this above 3.
  - Heavy hits beyond the budget get a colour-fringe frame and speed lines (no flash).
  - Light hits beyond it get hit-stop and shake only.
- **Add the setting.** Add a "Reduce flashing" option to the game's settings (or at least a URL flag like `?flashes=reduced`, plus `prefers-reduced-motion`) and pass it as `reducedFlashes`. Impact frames then become a mild desaturate with speed lines, with no inversion and no full-screen ink.
  - `anime.setReducedFlashes(v)` changes it live.
- **Tell the user.** Say both things: that the flash budget is on, and where the setting lives.

## 8. Record the "after" and look at it

Run the same commands as step 2 into the same `anime-shots/` folder, with the same `--keys` and `--eval`, writing `anime-shots/after.gif`, `anime-shots/after.png` and an ink-frame still `anime-shots/after-ink.png`.
- The GIF uses the same `--t` and `--seconds` as before.
- The stills use the after's own times from the hit log in step 2, because the hit-stops moved them.

Then look at every one yourself, at phone size (about 480 px wide).

- **The look.** It should read as a still from an anime fight, not a shader demo:
  - saturated colours with hard light bands and blue-violet shadows;
  - dark outlines that are neither hairlines nor blobs;
  - crisp rim light and gloss bands on characters;
  - a saturated sky with big flat clouds.
  - No grey placeholder colours may survive. If one does, its name didn't match: add a `colorFor` rule.
- **The ink frame.** It must look like a manga impact panel:
  - bold black and white with thick lines and some screentone;
  - focus lines bursting from the hit point, and the subjects clear in the middle;
  - not a noisy photocopy.
  - Grass and other instanced ground cover should be white, or black only inside cast shadows.
  - Objects are either whole or gone, never floating parts. Try it with the game's normal follow camera too, not only the close-up.
  - If the background stays busy, lower `dropDistance`. If whole houses vanish that should stay, raise it.
  - If the hit point is wrong, the lines burst from the wrong place: pass a better `point`.
- **The sequence.** In the GIF frames you should see ink, then invert with colour fringing, then the colour frame with shake, then the speed-line burst.
- **The rest of the clip.**
  - Dashes show speed lines and a one-frame smear.
  - A launched target trails dust puffs and leaves a crack where it lands. If the crack hides under the target, the camera can show it from higher up.
  - Fire, explosions and smoke are solid cel blobs with hard bands, with no see-through circles.
- **Follow cameras that look down.** Also shoot with the game's own camera (no camera `--eval`), running and dashing toward and away from the camera and sideways: `--keys "0.1:KeyW:down,0.5:ShiftLeft,1.0:KeyW:up,1.05:KeyD:down,1.25:ShiftLeft"`.
  - Dashing toward or away from the camera must give a radial burst centred on the player, never vertical "rain".
  - Dashing sideways gives streaks along the motion.
  - The ink frame from this camera must keep whole objects, with overlapping parts (a neck over a body) still readable.
  - If outlines get thin from high up, raise `outlineMax`. If the ink frame keeps too much of the town, lower `dropDistance`.
- **Errors.** None in the script's output.
- **Off means off.** Run the before command again with the toggle key pressed early (`--keys "0.3:KeyI"`). It must match the original pixel for pixel, as long as no hit happened while anime was on.
  - One exception: if the game itself uses `Math.random` (random camera shake, particles), the frames can differ slightly. three.js also draws from `Math.random` (object UUIDs) when anime creates its materials, which shifts the game's seeded random sequence. Check a moment when the game isn't using randomness, or compare materials and colours rather than pixels.
- **Speed.** Measure `node "${CLAUDE_SKILL_DIR}/scripts/shoot.mjs" --url "http://localhost:PORT/?anime=0" --perf 6 --size 1920x1080` and the same URL without `anime=0`.
  - Run each measurement twice and use the slower run. Report the numbers you measured to the user, not the ones in this file.
  - If p95 is over 16.7 ms, pass `quality: 'medium'` (1024 shadow map) or `'low'` (no shadows, no outlines on small things), or set `outline: false` on big instanced foliage with `skip`.

If anything is off, fix it and shoot again. Show the user the stills and the GIF, tell them the toggle key, and remind them of the flash setting.

## Options

| Option | Default | What it does |
|---|---|---|
| `recolor` / `colorFor` / `nameColours` / `saturation` | 'grey' / null / built in / 1.12 | colours (step 6) |
| `bands` / `shadowEdge` / `highlightEdge` / `highlight` | 3 / 0.14 / 0.8 / 1.08 | light ramp: 2 or 3 bands, where the hard edges sit, highlight brightness |
| `shadowColor` | 0xa192e0 | multiplies colours in shadow (cool blue-violet) |
| `rim` / `rimWidth` | 0.6 / 0.24 | rim light strength and width |
| `gloss` | 'auto' | hair-shine band: 'auto' (round character parts), true (all round meshes), false, or `(mesh) => 0..1` |
| `outline` / `outlineWidth` / `outlineMin` / `outlineMax` / `outlineColor` / `outlineInstanced` | true / 2.6 px / 0.005 m / 0.12 m / auto / false | outlines (px at 1080p); the auto colour is a dark tint, near-neutral on saturated colours |
| `characters` / `ground` / `skip` | by name / by name and size / null | which objects are characters, floors, or left alone |
| `lights` / `sunDirection` / `sunColor` / `sunIntensity` | true / the game's sun / 0xfff4e6 / 2.2 | key light (replaces the game's directional lights while on) |
| `shadows` / `shadowMapSize` / `shadowExtent` / `shadowCenter` | true / 2048 / fitted / fitted | hard cast shadows |
| `sky` / `clouds` / `skyColors` / `haze` / `hazeNear` / `hazeFar` / `groundPatches` | true / true / blues / 0.5 / 45 m / 180 m / true | sky, clouds, aerial haze (lines keep more contrast than surfaces), painted floor patches |
| `effects` | true | fire, explosions, flashes and smoke become solid cel blobs |
| `hitStop` / `lightHitStop` | 0.12 / 0.05 s | frozen game time (heavy hits always cover their impact frames) |
| `impactFrame` / `heavyFrames` | 1/24 s / 3 | impact frame length; 2 = ink + invert, 3 = + fringe, 4 = ink, invert, ink, fringe |
| `dropDistance` / `inkUnitSize` / `inkLineWidth` | 6 m / 20 m / 4 px | ink frames: whole objects farther than this from the hit go to paper; the biggest group counted as one object; silhouette line width at 1080p |
| `shake` | 1 | camera shake strength |
| `reducedFlashes` / `maxFlashesPerSecond` | false / 3 | flash safety (step 7): counts every flash frame inside any rolling one-second window |
| `speedLines` / `smear` / `smearTime` / `smearHold` | true / true / 1/45 s / 1/24 s | speed lines and smears |
| `dust` / `cracks` / `crackLife` / `maxPuffs` | true / true / 4 s / 220 | knockback juice |
| `groundY` / `groundAt` / `worldScale` | 0 / null / 1 | floor height and units |
| `quality` | 'high' | 'medium' (1024 shadows), 'low' (no shadows, fewer outlines) |
| `clock` | null | `() => seconds`; see below |

## Video renders (Remotion and friends)

Every effect is a pure function of time and the events you give it, so a frame renders the same whether you play forward, jump back or render it cold.

- `clock: () => seconds` makes anime use that time instead of accumulated dt. The library itself never calls `Math.random`, `Date` or `performance.now`.
- **Schedule events with `at`.**
  - `anime.hit({ point, strength: 'heavy', at: 1.0 })` and `anime.landed(obj, pos, speed, { at: 1.6 })`.
  - Scheduled events survive scrubbing backwards and are never pruned, and thousands of them stay cheap: plans are made lazily, a second at a time.
  - Live events (no `at`) are dropped when the clock goes back and re-sent by the game as it replays. They are forgotten after 5 s.
  - `anime.clearEvents()` starts a fresh timeline.
- **Pure queries.**
  - `anime.impactAt(t)` gives `{ phase: 'ink' | 'invert' | 'fringe' | 'calm', point, strength }` or null.
  - `anime.shakeAt(t)` gives `{ yaw, pitch, roll }` in radians.
  - `anime.gameTime(t)` is the game's clock with every hit-stop removed: drive the game's simulation with it.
- **Draw a frame directly.** `anime.render(scene, camera, { time: t })`.
  - To force an impact frame: `anime.render(scene, camera, { impact: { phase: 'ink', point, strength: 'heavy' }, shake: false })`.
- **What is not pure.** Smears, tracked speed lines and dust trails come from motion between `update()` calls. Pass `velocity` to `track`, or render frames in order, if those must match exactly.

## Pitfalls

- **The hit-stop does nothing.** The game ignores the dt `update()` returns. Feed it to the game clock too.
- **No impact frames.** `renderer.render` is still called directly somewhere, or after `anime.render`. Only `anime.render` draws them.
- **Black or flat-white characters in the ink frame.** Their material is skipped (ShaderMaterial or MeshBasic). Convert it to `MeshStandardMaterial`, or accept it.
- **Outlines too thick on tiny props, or missing on far ones.** Tune `outlineMax` / `outlineMin` (metres) and `outlineWidth` (px).
- **Grey survives.** A mesh has no useful name. Add a `colorFor` rule, or name the mesh.
- **The crack floats or sinks.** Set `groundY` or `groundAt`.
