# anime-impact

**A Claude Code skill that makes your three.js game look and hit like an anime fight scene, with one command.**

![Before: a plain grey three.js punch. After: cel-shaded anime, with impact frames, speed lines, a dust trail and a ground crack](examples/before-after.gif)

> **Photosensitivity warning.** Impact frames are full-screen black-and-white flashes and inversions, and they can trigger seizures in people with photosensitive epilepsy. anime-impact never shows more than 3 flash frames in any one second; hits past that budget get a non-flashing colour frame instead. It also has a `reducedFlashes` mode that replaces every flash with a mild desaturate plus speed lines. Claude wires that mode to a "Reduce flashing" setting in your game. Keep the budget at 3 or lower, and keep that setting in anything you ship.

## Install

```bash
npx skills add Jasbenben/anime-impact
```

## Use

In your game's folder, start Claude Code and type:

```
/anime-impact
```

Claude reads your game, finds its hits, knockbacks and dashes, and drops in [`anime.js`](skills/anime-impact/anime.js). It wires them up like this:

```js
const gameDt = anime.update(dt);   // 0 during hit-stop
anime.hit({ point, strength: 'heavy', object: dragon, direction });
anime.render(scene, camera);
```

That gives you:

- **Cel shading on your own materials:**
  - hard light bands, with shadows tinted a cool blue-violet;
  - a crisp rim light and a glossy "hair shine" band on round characters;
  - outlines that stay the same width on screen.
  Grey placeholder art gets a saturated anime palette by name. Real colours and textures are kept.
- **A saturated sky with big flat cel clouds,** a shadow-casting key light with hard shadows, and haze toward the horizon.
- **Impact frames on big hits:**
  1. a hit-stop;
  2. a black-and-white manga ink frame with thick lines, screentone shading and focus lines bursting from the fist;
  3. the same frame inverted, with colour fringing;
  4. a snap back to colour with screen shake.
  Light hits get a single ink frame.
- **Speed lines on dashes,** radial when you dash toward or away from the camera, and a one-frame smear on fast limbs.
- **Cel effects:** fire, explosions and smoke become solid cel blobs with a white-hot core and hard orange and red bands.
- **Knockback juice:** launched enemies trail cel-shaded dust puffs and crack the ground where they land.
- **Flash safety built in:** a 3-flashes-a-second budget and a reduced-flashes mode.
- **Ready for video:** every effect is a pure function of a clock you can pass in, so Remotion renders are frame-exact.

Claude records a before and an after clip of the same punch, looks at both, including a still on the ink frame, and shows you. Press **I** (or the key you chose) to toggle anime on and off; everything is restored exactly.

In the test game at 1080p on an Apple M4, anime-impact measured 145 to 235 fps across our runs (p95 under 9 ms a frame), against 325 to 400 fps for the plain grey game. The impact frames cost one extra full-screen pass, and only while they show.

Not using three.js? Claude explains how to get the same effect in Unity, Unreal, Godot, Babylon.js, PlayCanvas or a 2D engine instead ([engines.md](skills/anime-impact/engines.md)).

| Before | After |
|---|---|
| ![before](examples/before.png) | ![after](examples/after.png) |
| | ![the ink impact frame](examples/after-ink.png) |

More from the same series:

- [clay-mode](https://github.com/Jasbenben/clay-mode): stop-motion clay
- [crayon-mode](https://github.com/Jasbenben/crayon-mode): drawn by a five-year-old
- [cake-mode](https://github.com/Jasbenben/cake-mode): everything is secretly cake
- [knit-mode](https://github.com/Jasbenben/knit-mode): knitted wool
- [pixel-mode](https://github.com/Jasbenben/pixel-mode)
- [mutate-anything](https://github.com/Jasbenben/mutate-anything)
