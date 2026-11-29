# anime-impact in other engines

The effect has six parts. All of them port.

1. **Cel shading.** A hard 2–3 band ramp on N·L × shadow, shadows multiplied by a blue-violet tint, a rim light on curved silhouettes, and a gloss band on round shapes.
2. **Outlines.** An inverted hull, pushed along averaged normals by a width in pixels, clamped in metres.
3. **Sky.** A gradient with flat cel clouds, plus haze toward the horizon colour.
4. **Impact frames.** On heavy hits:
   - a hit-stop (game time frozen 0.10–0.15 s);
   - 1/24 s frames: ink, then invert with chromatic split, then colour fringe;
   - then screen shake.
   The ink frame thresholds the *light* (not the colours) into black, screentone and white. It adds depth and crease edges, drops the background to paper and draws focus lines from the hit point.
5. **Motion.** Screen-space speed lines while something moves fast, and a one-frame smear (vertices on the trailing side pulled back toward last frame's position).
6. **Knockback.** Cel-shaded, outlined dust puffs behind a launched target, and a radial crack decal where it lands.

The GLSL in anime.js ports almost line for line:

| What | Where in anime.js |
|---|---|
| ramp and gloss | `CEL_FRAG_MAIN` |
| outline | `OUTLINE_VERT` |
| ink, invert and fringe frames | `IMPACT_FRAG` (`aInk`, `aEdge`, `aFocus`, `aStar`) |
| crack | `CRACK_FRAG` |
| clouds | `SKY_FRAG` |

Keep the flash rules in every engine: never more than 3 flash frames (ink or inverted) in any one second, and a "Reduce flashing" setting that swaps them for a mild desaturate plus speed lines.

## Unity (URP)

- **Cel shading.** A Shader Graph or HLSL lit shader:
  - get the main light with `GetMainLight(shadowCoord)` and compute `t = saturate(dot(N, L)) * shadowAttenuation`;
  - `lit = smoothstep(edge - fwidth(t), edge + fwidth(t), t)`;
  - colour is `lerp(albedo * shadowTint, albedo, lit)`, plus a highlight band at `t > 0.8`;
  - the rim is `smoothstep` on `1 - N·V`, masked to the light side and to curved areas (`length(fwidth(N))`);
  - the gloss band is a thresholded ring of `dot(N, normalize(H + up * 0.35))`.
  Unity Toon Shader (UTS) also covers most of this out of the box.
- **Outlines.** A second pass with `Cull Front` that offsets vertices along a smoothed normal stored in a UV channel (bake it with an editor script). Use a width in clip space times `w`, clamped. Or use the outline in UTS.
- **Impact frames.** A Renderer Feature (Full Screen Pass) after opaque and transparent:
  - sample `_CameraOpaqueTexture` and `_CameraDepthTexture`, and port `aInk`;
  - for the light-only threshold, render the frame with a global keyword (`ANIME_INK`) that makes your cel shader output 0 / 0.5 / 1 tones.
  - **Hit-stop:** set `Time.timeScale = 0` for 0.12 s, counting with `Time.unscaledDeltaTime`. Drive the impact frames by unscaled time.
  - **Shake:** Cinemachine Impulse.
- **Speed lines.** A full-screen pass with the `aFocus` and parallel-streak code. Drive its strength from the player's velocity.
- **Smear.** A vertex shader with `_PrevObjectToWorld` set from C# each frame (`renderer.SetPropertyBlock`). Pull trailing vertices back by `motion * k`.
- **Knockback.** A `ParticleSystem` with an icosphere mesh, the cel material and the outline pass for the dust. A URP Decal Projector with the crack shader on landing.

## Unreal

- **Cel shading.** A post-process material that reads SceneTexture: DiffuseColor and Lighting, or a custom lighting model through a Custom node. Threshold N·L × shadow into bands and tint the shadow side.
- **Outlines.** An inverted-hull material on a second mesh component (Two Sided off, reversed normals), with World Position Offset along a baked smooth normal. Or a post-process Sobel on SceneDepth and CustomDepth.
- **Impact frames.**
  - A post-process material, blended in for 1/24 s steps by a Timeline;
  - port `aInk` with SceneDepth for the edges;
  - **hit-stop:** `UGameplayStatics::SetGlobalTimeDilation(0.0001)` for 0.12 s (use real time for the timer);
  - **shake:** Camera Shake.
- **Speed lines.** The same post-process, or a Niagara screen-aligned ribbon system.
- **Smear.** World Position Offset driven by a "previous position" Material Parameter set from Blueprint each tick.
- **Knockback.** A Niagara mesh emitter of cel puffs for the dust, and a Decal Actor with the crack material for the crack.

## Godot 4

- **Cel shading.**
  - In `light()`, accumulate `smoothstep(edge - w, edge + w, dot(NORMAL, LIGHT) * ATTENUATION)` into `DIFFUSE_LIGHT`;
  - set the ambient so the dark side is albedo × the shadow tint;
  - rim: `RIM` and `RIM_TINT`, or compute it in `fragment()`.
- **Outlines.** A `next_pass` material with `cull_front` and `VERTEX += NORMAL * width`. Bake smoothed normals into `CUSTOM0`.
- **Impact frames.**
  - A full-screen `ColorRect` in a `CanvasLayer` with a `canvas_item` shader sampling `hint_screen_texture` and `hint_depth_texture`. Port `aInk`.
  - **Hit-stop:** `Engine.time_scale = 0.0` for 0.12 s, timed with `Time.get_ticks_msec()`.
  - **Shake:** offset `Camera3D.h_offset` and `v_offset`.
- **Speed lines.** The same `ColorRect` approach.
- **Smear.** A `vertex()` uniform for the previous model matrix, set from GDScript each frame.
- **Knockback.** `GPUParticles3D` with sphere meshes for the dust, and a `Decal` node with the crack texture drawn into a `SubViewport` once.

## Babylon.js

- **Cel shading.** A `ShaderMaterial` or `NodeMaterial`, or the `CellMaterial` from the materials library (add the tint and rim yourself).
- **Outlines.** `mesh.renderOutline = true` (outline width in world units; scale it with the distance each frame), or an inverted hull.
- **Impact frames.** A `PostProcess` with the ink shader. `scene.enableDepthRenderer()` gives the depth. Pause your game logic for the hit-stop and keep rendering.
- **Speed lines.** The same `PostProcess` approach.
- **Smear.** A vertex shader on a `ShaderMaterial` with the previous world matrix as a uniform.
- **Knockback.** `SolidParticleSystem` for the dust, and a `MeshBuilder.CreateDecal` with the crack material.

## PlayCanvas

- **Cel shading.** Override the `lightDiffuseLambertPS` chunk with a banded ramp, and `combinePS` for the tint and rim.
- **Outlines.** A second mesh instance with front-face culling and a vertex offset chunk.
- **Impact frames.** A post effect (`pc.PostEffect`) with the ink shader, reading the depth map through `camera.requestSceneDepthMap(true)`. For the hit-stop, set `app.timeScale = 0` for 0.12 s.
- **Speed lines.** A post effect.

## 2D engines (Phaser, PixiJS, Godot 2D, Unity 2D)

- **Cel look.** Draw or paint sprites with hard 2–3 tone shading and blue-violet shadows. A filter can posterise the light from a normal map (`floor(NdotL * 3) / 3`) and tint the darkest band. Use a 2–3 px dark outline filter (Pixi `OutlineFilter`, Phaser `postFX.addGlow` with a dark colour and zero blur).
- **Impact frames.**
  - On a heavy hit, freeze the game for 0.12 s and hold each frame for 1/24 s:
    1. a filter that thresholds luminance to black and white (`step(0.5, luma)`) and draws radial focus lines around the hit;
    2. the same inverted with an RGB split;
    3. back to colour with camera shake.
  - The flash budget and the reduced-flashes setting apply the same way.
- **Speed lines.** A full-screen filter or pooled line sprites streaming opposite to the player's velocity.
- **Smear.** For one frame, scale the sprite along its velocity (about 1.6×) and squash it across (about 0.8×), anchored at its leading edge.
- **Knockback.** Puff sprites (circles with a darker underside and an outline) dropped behind the target, and a crack sprite stamped where it lands, faded out over 4 s.
