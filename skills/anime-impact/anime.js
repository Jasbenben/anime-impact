// anime-impact for three.js: your game looks and hits like an anime fight scene.
//
// The look: the game's own materials are cel shaded (hard 2 or 3 band light ramp, shadows tinted a
// cool blue-violet, a crisp rim light, a glossy "hair shine" band on round shapes) with inverted-hull
// outlines that stay about the same width on screen. Grey placeholder materials are recoloured with
// a saturated anime palette by name. The sky becomes a saturated gradient with big flat cel clouds,
// and a shadow-casting key light gives hard shadows.
//
// The hits: hit() runs a hit-stop (update() returns the slowed game dt) and a short run of impact
// frames: a black-and-white ink frame, the same inverted with chromatic split and focus lines bursting
// from the hit point, a colour-fringe frame, then camera shake. Plus speed lines on dashes, a one-frame
// smear on fast limbs, dust trails behind launched targets and a crack where they land.
// Flash safety: at most 3 flashes in any one second by default, and a reducedFlashes mode.
//
//   import { AnimeImpact } from './anime.js';
//   const anime = new AnimeImpact(renderer, scene, camera, { characters: [hero.root, boss.root] });
//   anime.enable();
//   anime.bindKey('KeyI');
//   // in the loop:  const gameDt = anime.update(dt);  ...game uses gameDt...  anime.render();
//   // in the hit handler:  anime.hit({ point, strength: 'heavy', object, direction });
//
// Only depends on three (r155+, WebGLRenderer). No image files: everything is drawn in shaders.
// No Math.random, Date or performance.now: pass `clock: () => seconds` for frame-exact video renders.

import * as THREE from 'three';

// ---------------------------------------------------------------------------
// Palette (sRGB hex): saturated, clean anime colours
// ---------------------------------------------------------------------------

export const ANIME = {
  honey: 0xe6ba6d,
  white: 0xfbfaff,
  ink: 0x221d33,
  mouth: 0x8a2d3b,
  hat: 0x8c4a2b,
  red: 0xe8483f,
  boot: 0x6b3f2e,
  steel: 0xdce6f2,
  gold: 0xffc23d,
  wood: 0x8a5634,
  ivory: 0xfff1cf,
  belly: 0xffd99a,
  wing: 0xb8303d,
  crimson: 0xe2453c,
  crimsonDeep: 0xc23a36,
  leaf: 0x48b94b,
  leafDeep: 0x2f9e4a,
  leafLight: 0x74cc43,
  grassBlade: 0x4fb043,
  bark: 0x8b5633,
  plank: 0xcf9356,
  terracotta: 0xd9653b,
  roofRed: 0xc94f3d,
  roofOrange: 0xe58a45,
  roofBlue: 0x4b6fc0,
  door: 0x7b4a33,
  glass: 0x8fdcff,
  brick: 0xb9553d,
  bulb: 0xffe680,
  iron: 0x39416a,
  wallCream: 0xfff0d4,
  wallPeach: 0xffd5b5,
  wallSky: 0xd2e6ff,
  wallMint: 0xd3f0d8,
  marble: 0xe2dcd2,
  stoneDark: 0x8c93ad,
  stone: 0xa9b0c7,
  stoneWarm: 0xb9b1bf,
  sand: 0xf2d899,
  water: 0x3ca9f0,
  grass: 0x7bcc52,
  cream: 0xfff6e6,
  fire: 0xff8a3a,
  flash: 0xfff3b0,
};

/**
 * A name as lower-case words: separators, digits and camelCase split it, so 'explosion-flash',
 * 'explosionFlash' and 'Explosion_Flash.001' all read 'explosion flash'. Name rules match these words.
 */
export function nameWords(name = '') {
  return String(name)
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .replace(/[^A-Za-z]+/g, ' ')
    .trim()
    .toLowerCase();
}
// whole words, with an optional plural: W('hat') matches 'hat' and 'hats' but not 'that' or 'chat'
const W = (alts) => new RegExp(`\\b(?:${alts})(?:e?s)?\\b`, 'i');

// Name hints for grey placeholders: [regex, palette names, extras], matched against nameWords() of the
// mesh's name, then its parents' names (nearest first). The first rule that matches wins.
const CREATURE = 'dragon|boss|monster|enemy|beast|creature|demon|golem|wolf';
export const DEFAULT_NAME_COLOURS = [
  [W('pupil|iris'), ['ink']],
  [W('nostril|brow|eyebrow|lash|eyelash'), ['ink']],
  [W('eye|eyeball'), ['white'], { gloss: 1 }],
  [W('mouth|lip|tongue|throat'), ['mouth']],
  [W('hat|cap|helmet|hood'), ['hat']],
  [W('handle|hilt|grip'), ['wood']],
  [W('guard'), ['gold']],
  [W('mitten|glove|hand|fist'), ['red']],
  [new RegExp(`\\b(?:${CREATURE})s? (?:[a-z]+ )*?(?:foot|feet|leg|paw|arm)s?\\b`, 'i'), ['crimsonDeep']],
  [W('foot|feet|shoe|boot'), ['boot']],
  [W('blade|sword|knife|axe|spear'), ['steel']],
  [W('horn|tooth|teeth|claw|spike|fang|bone'), ['ivory']],
  [W('belly'), ['belly']],
  [W('wing'), ['wing']],
  [W(CREATURE), ['crimson']],
  [W('hero|player|bean|character|npc'), ['honey']],
  [W('leaf|leaves|bush|foliage|canopy|hedge'), ['leaf', 'leafDeep', 'leafLight']],
  [W('grass|weed'), ['grassBlade']],
  [W('trunk|log|branch|wood|crate|barrel'), ['bark']],
  [W('fence|plank|post|rail|bench'), ['plank']],
  [W('roof|tile'), ['terracotta', 'roofRed', 'roofBlue', 'roofOrange']],
  [W('door'), ['door']],
  [W('window|glass'), ['glass']],
  [W('chimney|brick'), ['brick']],
  [W('bulb|lightbulb|lantern|light'), ['bulb'], { glow: 0.85 }],
  [W('lamp|pole|metal|iron|steel|pipe'), ['iron']],
  [W('wall|house|home|building|hut|shop|tower|cottage'), ['wallCream', 'wallPeach', 'wallSky', 'wallMint']],
  [W('rock|boulder|stone|cliff|pebble'), ['stone', 'stoneWarm'], { tone: true }],
  [W('pedestal|plinth|column|statue|pillar'), ['marble'], { tone: true }],
  [W('rim|edge|curb|kerb'), ['stoneDark']],
  [W('path|road|street|sand|dirt|trail'), ['sand']],
  [W('water|sea|lake|river|ocean|pond'), ['water']],
  [W('ground|floor|terrain|land|field'), ['grass']],
  [W('fire|flame|blaze|burn|breath|ember'), ['fire']],
  [W('flash|spark|glint|glow'), ['flash']],
  [W('smoke|dust|cloud|steam|puff'), ['cream']],
  [W('debris|rubble|chunk'), ['stone']],
];
const FALLBACK = [0xff7a8a, 0x5aa9ff, 0xffc94a, 0x45c4a0, 0xb48cff, 0xff9a4d];

const CHARACTER_RE = W(`hero|player|character|npc|${CREATURE}`);
const GLOSS_NAME_RE = W('hair|head|helmet|visor|orb|gem|eye|eyeball|ball');
const NO_GLOSS_RE = W('leaf|leaves|bush|foliage|tree|cloud|smoke|dust|rock|boulder|stone');
const GROUND_RE = W('ground|floor|terrain|land|grass');

// ---------------------------------------------------------------------------
// Pure helpers (seeded hashes: no Math.random anywhere)
// ---------------------------------------------------------------------------

function hashString(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
function hashU(a) {
  a = (a ^ 61) ^ (a >>> 16);
  a = Math.imul(a, 9);
  a ^= a >>> 4;
  a = Math.imul(a, 0x27d4eb2d);
  a ^= a >>> 15;
  return a >>> 0;
}
/** Deterministic number in [0, 1) from a seed and an index. */
function rnd(seed, i = 0) {
  return hashU((Math.imul(seed | 0, 374761393) + Math.imul(i | 0, 668265263) + 0x9e3779b9) | 0) / 4294967296;
}
/** Smooth 1D value noise in [-1, 1]. */
function noise1(x, seed) {
  const i = Math.floor(x);
  const f = x - i;
  const s = f * f * (3 - 2 * f);
  return (rnd(seed, i) * (1 - s) + rnd(seed, i + 1) * s) * 2 - 1;
}
const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function pathKey(o) {
  const parts = [];
  for (let n = o; n; n = n.parent) {
    const same = n.parent ? n.parent.children.filter((c) => c.name === n.name) : [n];
    parts.push(`${n.name}#${same.indexOf(n)}`);
  }
  return parts.join('/');
}

// Index of the nearest parent group among its same-named siblings (each house, each tree), or 0.
function groupIndexOf(o) {
  for (let n = o.parent; n; n = n.parent) {
    if (!n.name || !n.parent) continue;
    const sibs = n.parent.children.filter((c) => c.name === n.name);
    if (sibs.length > 1) return sibs.indexOf(n);
  }
  if (o.parent) {
    const sibs = o.parent.children.filter((c) => c.name === o.name);
    return Math.max(0, sibs.indexOf(o));
  }
  return 0;
}

function isAncestor(a, o) {
  for (let n = o.parent; n; n = n.parent) if (n === a) return true;
  return false;
}

function srgbHSL(color) {
  return color.clone().convertLinearToSRGB().getHSL({});
}

/** True for an untextured, (near) grey material: a placeholder waiting for real colours. */
export function isGreyPlaceholder(material) {
  if (!material || material.map || !material.color) return false;
  return srgbHSL(material.color).s < 0.1;
}

/**
 * The colour anime-impact picks for a mesh: its own colour (a touch more saturated) when it has one,
 * a palette colour by name when it is a grey placeholder. Returns { hex, gloss, glow }.
 */
export function guessAnimeColour(mesh, material, rules = DEFAULT_NAME_COLOURS, fallback = true) {
  const greyL = material?.color ? srgbHSL(material.color).l : 0.6;
  for (let n = mesh; n; n = n.parent) {
    if (!n.name) continue;
    const words = nameWords(n.name);
    for (const [re, names, extra = {}] of rules) {
      if (!re.test(words)) continue;
      let idx = 0;
      if (names.length > 1) {
        idx = groupIndexOf(mesh);
        if (/leaf|leaves|bush|foliage/.test(re.source)) idx += hashString(pathKey(mesh)) % 7;
      }
      const v = names[idx % names.length];
      let hex = typeof v === 'number' ? v : ANIME[v] ?? 0xff00ff;
      if (extra.tone && greyL < 0.32) hex = new THREE.Color(hex).multiplyScalar(0.62).getHex();
      else if (extra.tone && greyL > 0.75) hex = new THREE.Color(hex).lerp(new THREE.Color(1, 1, 1), 0.25).getHex();
      return { hex, gloss: extra.gloss, glow: extra.glow };
    }
  }
  return fallback ? { hex: FALLBACK[hashString(pathKey(mesh)) % FALLBACK.length] } : null;
}

// Averaged normals per position, so the inverted-hull outline has no gaps at hard corners.
function smoothNormals(geo) {
  if (geo.attributes.animeSmoothNormal) return geo.attributes.animeSmoothNormal;
  const pos = geo.attributes.position;
  let nrm = geo.attributes.normal;
  if (!nrm) {
    geo.computeVertexNormals();
    nrm = geo.attributes.normal;
  }
  const map = new Map();
  const keys = new Array(pos.count);
  const q = 1e4;
  for (let i = 0; i < pos.count; i++) {
    const k = `${Math.round(pos.getX(i) * q)},${Math.round(pos.getY(i) * q)},${Math.round(pos.getZ(i) * q)}`;
    keys[i] = k;
    let acc = map.get(k);
    if (!acc) map.set(k, (acc = []));
    const nx = nrm.getX(i), ny = nrm.getY(i), nz = nrm.getZ(i);
    if (!acc.some((a) => a[0] * nx + a[1] * ny + a[2] * nz > 0.999)) acc.push([nx, ny, nz]);
  }
  const out = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const acc = map.get(keys[i]);
    let x = 0, y = 0, z = 0;
    for (const a of acc) {
      x += a[0];
      y += a[1];
      z += a[2];
    }
    const l = Math.hypot(x, y, z) || 1;
    out[i * 3] = x / l;
    out[i * 3 + 1] = y / l;
    out[i * 3 + 2] = z / l;
  }
  const attr = new THREE.BufferAttribute(out, 3);
  geo.setAttribute('animeSmoothNormal', attr);
  geo.userData.animeAddedNormal = true;
  return attr;
}

// ---------------------------------------------------------------------------
// Cel shading: onBeforeCompile patch for MeshStandardMaterial (one shared program key)
// ---------------------------------------------------------------------------

const CEL_VERT_HEAD = /* glsl */ `
attribute vec3 animeSmoothNormal;
varying vec3 vAnimeWorld;
uniform float uAnimeSmearOn;
uniform float uAnimeSmearK;
uniform mat4 uAnimePrevModel;
`;

// One-frame smear: vertices on the trailing side are pulled back toward where the mesh was.
const CEL_VERT_SMEAR = /* glsl */ `
#ifdef USE_INSTANCING
vAnimeWorld = ( modelMatrix * instanceMatrix * vec4( transformed, 1.0 ) ).xyz;
#else
vAnimeWorld = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;
#endif
#ifndef USE_INSTANCING
if ( uAnimeSmearOn > 0.5 ) {
  vec3 aSN = length( animeSmoothNormal ) > 0.01 ? animeSmoothNormal : objectNormal;
  vec4 aNow = modelMatrix * vec4( transformed, 1.0 );
  vec4 aPrev = uAnimePrevModel * vec4( transformed, 1.0 );
  vec3 aMot = aNow.xyz - aPrev.xyz;
  float aLen = length( aMot );
  if ( aLen > 1e-5 ) {
    vec3 aNw = normalize( mat3( modelMatrix ) * aSN );
    float aTrail = smoothstep( -0.15, 0.85, - dot( aNw, aMot / aLen ) );
    aNow.xyz -= aMot * uAnimeSmearK * aTrail;
    mvPosition = viewMatrix * aNow;
    gl_Position = projectionMatrix * mvPosition;
  }
}
#endif
`;

const CEL_FRAG_HEAD = /* glsl */ `
uniform float uAnimeInk;
uniform vec3 uAnimeShadow;
uniform float uAnimeShadowEdge;
uniform float uAnimeHighEdge;
uniform float uAnimeHighMul;
uniform float uAnimeBands3;
uniform float uAnimeRim;
uniform float uAnimeRimEdge;
uniform vec3 uAnimeLightView;
uniform float uAnimeKeyNorm;
uniform vec3 uAnimeHazeColor;
uniform vec3 uAnimeHaze;
uniform float uAnimeGloss;
uniform float uAnimeRimMul;
uniform float uAnimeInkMask;
uniform float uAnimePatches;
varying vec3 vAnimeWorld;
float animeKey = 0.0;
float animeLitF = 0.0;
float aVN( vec2 p ) {
  vec2 i = floor( p ); vec2 f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
  float a = fract( sin( dot( i, vec2( 127.1, 311.7 ) ) ) * 43758.5453 );
  float b = fract( sin( dot( i + vec2( 1.0, 0.0 ), vec2( 127.1, 311.7 ) ) ) * 43758.5453 );
  float c = fract( sin( dot( i + vec2( 0.0, 1.0 ), vec2( 127.1, 311.7 ) ) ) * 43758.5453 );
  float d = fract( sin( dot( i + vec2( 1.0, 1.0 ), vec2( 127.1, 311.7 ) ) ) * 43758.5453 );
  return mix( mix( a, b, f.x ), mix( c, d, f.x ), f.y );
}
`;

// Replaces the direct-light BRDF: we only need how much key light (with its shadow) reaches the pixel.
const CEL_FRAG_DIRECT = /* glsl */ `
void animeDirect( const in IncidentLight dl, const in vec3 n ) {
  float ndl = saturate( dot( n, dl.direction ) );
  float l = dot( dl.color, vec3( 0.2126, 0.7152, 0.0722 ) );
  // the cast shadow only counts where the surface faces the light: near the terminator N.L draws the
  // edge on its own, so shadow-map acne at grazing angles can't break it into dots
  float g = smoothstep( 0.06, 0.3, ndl );
  animeKey += ndl * mix( max( l, uAnimeKeyNorm ), l, g );
  animeLitF = max( animeLitF, uAnimeKeyNorm > 1e-4 ? saturate( l / uAnimeKeyNorm ) : 1.0 );
}
#undef RE_Direct
#define RE_Direct( dl, gp, gn, gv, gc, mt, rl ) animeDirect( dl, gn )
`;

const CEL_FRAG_MAIN = /* glsl */ `
{
  vec3 aAlb = diffuseColor.rgb;
  if ( uAnimePatches > 0.0 ) {
    // floors: big two-tone painted patches, like an anime background
    vec2 aP = vAnimeWorld.xz * uAnimePatches;
    float aN = aVN( aP ) * 0.6 + aVN( aP * 2.3 + 7.1 ) * 0.3 + aVN( aP * 5.1 + 3.3 ) * 0.1;
    float aNW = max( fwidth( aN ), 1e-4 );
    float aPatch = smoothstep( 0.56 - aNW, 0.56 + aNW, aN );
    aAlb = mix( aAlb, aAlb * vec3( 1.1, 1.12, 0.82 ), aPatch );
  }
  float aLum = dot( aAlb, vec3( 0.2126, 0.7152, 0.0722 ) );
  float aT = uAnimeKeyNorm > 1e-4 ? animeKey / uAnimeKeyNorm : saturate( dot( normal, uAnimeLightView ) );
  float aAA = clamp( fwidth( aT ) * 0.75, 1e-3, 0.08 );
  float aLit = smoothstep( uAnimeShadowEdge - aAA, uAnimeShadowEdge + aAA, aT );
  float aHi = uAnimeBands3 * smoothstep( uAnimeHighEdge - aAA, uAnimeHighEdge + aAA, aT );
  vec3 aCol = mix( aAlb * uAnimeShadow, aAlb, aLit );
  aCol = mix( aCol, aAlb * uAnimeHighMul, aHi );
  // crisp rim on the lit edge
  vec3 aV = normalize( vViewPosition );
  float aNdv = 1.0 - saturate( dot( normal, aV ) );
  float aRAA = clamp( fwidth( aNdv ), 1e-3, 0.1 );
  float aRim = smoothstep( uAnimeRimEdge - aRAA, uAnimeRimEdge + aRAA, aNdv );
  float aSide = dot( normalize( normal.xy + vec2( 1e-5 ) ), normalize( uAnimeLightView.xy + vec2( 1e-5 ) ) );
  // only on curved surfaces: flat faces at grazing angles would light up whole
  float aCurv = length( fwidth( normal ) );
  aRim *= smoothstep( 0.0, 0.3, aSide ) * smoothstep( 0.0015, 0.005, aCurv ) * uAnimeRim * uAnimeRimMul;
  aCol = mix( aCol, mix( aAlb, vec3( 1.0 ), 0.6 ) * 1.12, aRim );
  // glossy band like an anime hair shine: a crisp arc around the highlight, with a toothed edge
  if ( uAnimeGloss > 0.0 ) {
    vec3 aH = normalize( uAnimeLightView + aV );
    vec3 aG = normalize( aH + vec3( 0.0, 0.35, 0.0 ) );
    float aD = dot( normal, aG );
    float aGW = clamp( fwidth( aD ), 1e-3, 0.05 );
    vec3 aTan = normal - aG * aD;
    float aTl = max( length( aTan ), 1e-4 );
    float aAng = atan( aTan.x / aTl, aTan.y / aTl );
    float aJag = 0.035 * abs( fract( aAng * 2.4 ) - 0.5 );
    float aLo = 0.84 - aJag;
    float aUp = 0.93;
    float aBand = smoothstep( aLo - aGW, aLo + aGW, aD ) * ( 1.0 - smoothstep( aUp - aGW, aUp + aGW, aD ) );
    aBand *= smoothstep( -0.55, -0.2, aTan.y / aTl );
    aCol = mix( aCol, mix( aAlb, vec3( 1.0 ), 0.82 ), aBand * uAnimeGloss * aLit );
  }
  aCol += totalEmissiveRadiance;
  // aerial haze toward the sky's horizon colour
  float aDist = length( vViewPosition );
  aCol = mix( aCol, uAnimeHazeColor, uAnimeHaze.x * smoothstep( uAnimeHaze.y, uAnimeHaze.z, aDist ) );
  if ( uAnimeInk > 0.5 ) {
    // impact frame: tones from the light alone, not from colours: 0.25 shadow (dark screentone),
    // 0.625 turned away (light screentone), 1 lit (paper). Only very dark materials are solid black.
    float aTone = 0.25 + 0.375 * aLit + 0.375 * smoothstep( 0.42 - aAA, 0.42 + aAA, aT );
    if ( aLum < 0.045 ) aTone = 0.0;
    if ( uAnimeInkMask < 0.3 ) aTone = animeLitF > 0.5 ? 1.0 : 0.25;
    if ( dot( totalEmissiveRadiance, vec3( 0.333 ) ) > 0.25 ) aTone = 1.0;
    aCol = vec3( aTone );
  }
  outgoingLight = aCol;
}
`;

const CEL_KEY = 'anime-cel-v1';

function patchCel(mat, uniforms) {
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\n' + CEL_VERT_HEAD)
      .replace('#include <project_vertex>', '#include <project_vertex>\n' + CEL_VERT_SMEAR);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n' + CEL_FRAG_HEAD)
      .replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + CEL_FRAG_DIRECT)
      .replace('#include <opaque_fragment>', CEL_FRAG_MAIN + '\n#include <opaque_fragment>\nif ( uAnimeInk > 0.5 ) gl_FragColor.a = uAnimeInkMask;');
  };
  mat.customProgramCacheKey = () => CEL_KEY;
  mat.userData.animeUniforms = uniforms;
}

// ---------------------------------------------------------------------------
// Outlines: inverted hull, width in screen pixels with a world-space min and max
// ---------------------------------------------------------------------------

const OUTLINE_VERT = /* glsl */ `
#include <common>
#include <batching_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
attribute vec3 animeSmoothNormal;
uniform float uOutlineFrac;
uniform float uOutlineMin;
uniform float uOutlineMax;
uniform float uAnimeInk;
uniform float uInkWiden;
uniform float uAnimeSmearOn;
uniform float uAnimeSmearK;
uniform mat4 uAnimePrevModel;
varying float vDist;
void main() {
  #include <morphinstance_vertex>
  #include <batching_vertex>
  #include <beginnormal_vertex>
  if ( length( animeSmoothNormal ) > 0.01 ) objectNormal = animeSmoothNormal;
  #include <morphnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <begin_vertex>
  #include <morphtarget_vertex>
  #include <skinning_vertex>
  vec4 aP = vec4( transformed, 1.0 );
  vec3 aN = objectNormal;
  #ifdef USE_BATCHING
    aP = batchingMatrix * aP;
    aN = mat3( batchingMatrix ) * aN;
  #endif
  #ifdef USE_INSTANCING
    aP = instanceMatrix * aP;
    aN = mat3( instanceMatrix ) * aN;
  #endif
  vec4 aW = modelMatrix * aP;
  #ifndef USE_INSTANCING
  if ( uAnimeSmearOn > 0.5 ) {
    vec4 aPrev = uAnimePrevModel * aP;
    vec3 aMot = aW.xyz - aPrev.xyz;
    float aLen = length( aMot );
    if ( aLen > 1e-5 ) {
      vec3 aNw = normalize( mat3( modelMatrix ) * aN );
      aW.xyz -= aMot * uAnimeSmearK * smoothstep( -0.15, 0.85, - dot( aNw, aMot / aLen ) );
    }
  }
  #endif
  vec4 mvPosition = viewMatrix * aW;
  vec3 aNv = normalize( mat3( viewMatrix ) * normalize( mat3( modelMatrix ) * aN ) );
  float aDist = max( - mvPosition.z, 1e-3 );
  float aPerPx = projectionMatrix[ 3 ][ 3 ] > 0.5 ? 2.0 / projectionMatrix[ 1 ][ 1 ] : 2.0 * aDist / projectionMatrix[ 1 ][ 1 ];
  float aWidth = clamp( uOutlineFrac * aPerPx * mix( 1.0, uInkWiden, uAnimeInk ), uOutlineMin, uOutlineMax * mix( 1.0, uInkWiden, uAnimeInk ) );
  mvPosition.xyz += aNv * aWidth;
  vDist = length( mvPosition.xyz );
  gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
  #include <clipping_planes_vertex>
}
`;

const OUTLINE_FRAG = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
uniform vec3 uOutlineColor;
uniform float uAnimeInk;
uniform vec3 uAnimeHazeColor;
uniform vec3 uAnimeHaze;
varying float vDist;
void main() {
  #include <clipping_planes_fragment>
  #include <logdepthbuf_fragment>
  // lines keep more contrast than surfaces through the haze, so far objects stay readable
  vec3 c = mix( uOutlineColor, uAnimeHazeColor, 0.45 * uAnimeHaze.x * smoothstep( uAnimeHaze.y, uAnimeHaze.z, vDist ) );
  if ( uAnimeInk > 0.5 ) c = vec3( 0.0 );
  gl_FragColor = vec4( c, 1.0 );
  #include <colorspace_fragment>
}
`;

// ---------------------------------------------------------------------------
// Sky: saturated gradient with big flat cel-shaded clouds (bright tops, lavender undersides)
// ---------------------------------------------------------------------------

const SKY_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
}
`;

const SKY_FRAG = /* glsl */ `
varying vec3 vDir;
uniform vec3 uZenith;
uniform vec3 uMid;
uniform vec3 uHorizon;
uniform vec3 uCloudLit;
uniform vec3 uCloudMid;
uniform vec3 uCloudShade;
uniform vec3 uCloudDeep;
uniform float uTime;
uniform float uClouds;
uniform float uSunSide;
uniform float uAnimeInk;
uniform float uSkySeed;

float sHash( float n ) { return fract( sin( n * 78.233 + uSkySeed * 13.17 ) * 43758.5453 ); }

void cloudLayer( vec2 p, float count, float elBase, float elJit, float width, float seed, float drift, inout vec3 col ) {
  float slot = 6.2831853 / count;
  float px = p.x + uTime * drift;
  float k0 = floor( ( px + 3.14159265 ) / slot );
  for ( int dk = -1; dk <= 1; dk ++ ) {
    float k = k0 + float( dk );
    float km = mod( k, count );
    float h0 = sHash( km * 3.1 + seed );
    float h1 = sHash( km * 5.7 + seed + 1.3 );
    float h2 = sHash( km * 9.2 + seed + 2.9 );
    if ( h2 < 0.12 ) continue;
    float cx = ( k + 0.5 + ( h0 - 0.5 ) * 0.4 ) * slot - 3.14159265;
    float w = width * ( 0.7 + 0.6 * h1 );
    float base = elBase + elJit * h2;
    vec2 q = vec2( px - cx, p.y - base );
    if ( abs( q.x ) > w * 1.05 || q.y < - 0.02 || q.y > w * 1.2 ) continue;
    float best = 1e3;
    vec2 bestC = vec2( 0.0 );
    float bestR = 1.0;
    for ( int j = 0; j < 7; j ++ ) {
      float fj = float( j );
      float u = fj / 6.0 - 0.5;
      float hj = sHash( km * 13.7 + fj * 7.1 + seed );
      float r = w * ( 0.13 + 0.2 * ( 1.0 - abs( u ) * 1.7 ) + 0.07 * hj );
      vec2 c = vec2( u * w * 1.45, r * ( 0.25 + 0.45 * hj ) + w * 0.16 * ( 1.0 - abs( u ) * 2.0 ) );
      float d = length( q - c ) - r;
      if ( d < best ) { best = d; bestC = c; bestR = r; }
    }
    float aa = max( fwidth( p.y ), 1e-5 ) * 1.2;
    float inside = ( 1.0 - smoothstep( - aa, aa, best ) ) * smoothstep( - aa, aa, q.y );
    if ( inside <= 0.0 ) continue;
    vec2 n2 = ( q - bestC ) / bestR;
    vec3 n3 = vec3( n2, sqrt( max( 0.0, 1.0 - dot( n2, n2 ) ) ) );
    float lit = dot( n3, normalize( vec3( uSunSide * 0.55, 0.85, 0.5 ) ) );
    float hgt = q.y / ( w * 0.55 );
    float aaL = max( fwidth( lit ), 1e-3 );
    vec3 cc = mix( uCloudMid, uCloudLit, smoothstep( 0.5 - aaL, 0.5 + aaL, lit ) );
    float sh = lit + hgt * 0.55 - 0.3;
    float aaS = max( fwidth( sh ), 1e-3 );
    cc = mix( uCloudShade, cc, smoothstep( 0.0 - aaS, 0.0 + aaS, sh ) );
    float aaH = max( fwidth( hgt ), 1e-3 );
    cc = mix( uCloudDeep, cc, smoothstep( 0.1 - aaH, 0.1 + aaH, hgt ) );
    col = mix( col, cc, inside );
  }
}

void main() {
  vec3 d = normalize( vDir );
  float g = clamp( d.y, 0.0, 1.0 );
  vec3 col = mix( uHorizon, uMid, smoothstep( 0.0, 0.28, g ) );
  col = mix( col, uZenith, smoothstep( 0.25, 0.9, g ) );
  if ( uClouds > 0.5 && d.y > - 0.02 ) {
    vec2 p = vec2( atan( d.x, d.z ), asin( clamp( d.y, - 1.0, 1.0 ) ) );
    cloudLayer( p, 13.0, 0.17, 0.14, 0.11, 7.0, 0.004, col );
    cloudLayer( p, 8.0, 0.0, 0.07, 0.36, 1.0, 0.002, col );
  }
  if ( uAnimeInk > 0.5 ) { gl_FragColor = vec4( 1.0, 1.0, 1.0, 0.0 ); return; }
  gl_FragColor = vec4( col, 1.0 );
  #include <colorspace_fragment>
}
`;

// ---------------------------------------------------------------------------
// Effects (fire, explosion flashes, smoke): solid cel blobs with hard bands. The game keeps animating
// the material's opacity; here it drives a ragged, rim-first dissolve instead of see-through fading.
// ---------------------------------------------------------------------------

const FX_VERT = /* glsl */ `
varying vec3 vN;
varying vec3 vV;
varying vec3 vObj;
void main() {
  vec4 p = vec4( position, 1.0 );
  vec3 n = normal;
  #ifdef USE_INSTANCING
    p = instanceMatrix * p;
    n = mat3( instanceMatrix ) * n;
  #endif
  vec4 mv = modelViewMatrix * p;
  vN = normalize( normalMatrix * n );
  vV = - mv.xyz;
  vObj = position;
  gl_Position = projectionMatrix * mv;
}
`;

const FX_FRAG = /* glsl */ `
varying vec3 vN;
varying vec3 vV;
varying vec3 vObj;
uniform float uKind;
uniform float uOpacity;
uniform float uOpacity0;
uniform float uSeed;
uniform float uTime;
uniform float uAnimeInk;
uniform vec3 uAnimeLightView;
uniform vec3 uC0;
uniform vec3 uC1;
uniform vec3 uC2;
uniform vec3 uC3;
float fH( vec3 p ) { return fract( sin( dot( p, vec3( 127.1, 311.7, 74.7 ) ) + uSeed ) * 43758.5453 ); }
float fN( vec3 p ) {
  vec3 i = floor( p ); vec3 f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( mix( fH( i ), fH( i + vec3( 1, 0, 0 ) ), f.x ), mix( fH( i + vec3( 0, 1, 0 ) ), fH( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
              mix( mix( fH( i + vec3( 0, 0, 1 ) ), fH( i + vec3( 1, 0, 1 ) ), f.x ), mix( fH( i + vec3( 0, 1, 1 ) ), fH( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z );
}
float band( float x, float e ) { float w = max( fwidth( x ), 1e-3 ); return smoothstep( e - w, e + w, x ); }
void main() {
  vec3 n = normalize( vN );
  vec3 v = normalize( vV );
  float ndv = clamp( dot( n, v ), 0.0, 1.0 );
  float life = clamp( uOpacity / max( uOpacity0, 1e-3 ), 0.0, 1.0 );
  float nz = fN( normalize( vObj ) * 2.6 + vec3( 0.0, uTime * 1.7, 0.0 ) );
  // fade = eat the blob from its rim inward, with a ragged edge (no see-through circles)
  if ( ndv + ( nz - 0.5 ) * 0.45 < 1.05 - life * 1.25 ) discard;
  vec3 col;
  float tone;
  if ( uKind < 1.5 ) {
    // fire and blasts: white-hot core, yellow, orange, red rim; cooler as they fade
    float heat = ndv * mix( 0.62, 1.0, life ) + ( nz - 0.5 ) * 0.34 + ( uKind > 0.5 ? 0.12 : 0.0 );
    col = mix( uC3, uC2, band( heat, 0.32 ) );
    col = mix( col, uC1, band( heat, 0.56 ) );
    col = mix( col, uC0, band( heat, 0.8 ) );
    tone = heat > 0.56 ? 1.0 : 0.25;
  } else {
    // smoke and dust: lit top, mid, dark underside
    float l = dot( n, uAnimeLightView ) + ( nz - 0.5 ) * 0.5;
    col = mix( uC2, uC1, band( l, -0.25 ) );
    col = mix( col, uC0, band( l, 0.22 ) );
    tone = l > -0.25 ? 1.0 : 0.25;
  }
  if ( uAnimeInk > 0.5 ) col = vec3( tone );
  gl_FragColor = vec4( col, 1.0 );
  #include <colorspace_fragment>
}
`;

// [kind, words]; checked in this order on the effect mesh's name words, then its parents'
const FX_KINDS = [
  [2, W('smoke|dust|steam|cloud|vapor|vapour|fog')],
  [0, W('fire|flame|blaze|burn|breath|ember|torch')],
  [1, W('explosion|blast|boom|burst|flash|spark|glow|muzzle')],
  [2, W('puff')],
];
const FX_COLOURS = {
  0: [0xfff7cf, 0xffd23a, 0xff8a1e, 0xe0352a], // fire
  1: [0xffffff, 0xfff0a0, 0xffa63a, 0xff5a26], // explosion flash
  2: [0xfbf7f1, 0xd8cddf, 0xa797bd, 0xa797bd], // smoke
};

// ---------------------------------------------------------------------------
// Impact frame post pass: one pass over the scene render target
// ---------------------------------------------------------------------------

const FULL_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4( position.xy, 0.0, 1.0 );
}
`;

const LINES_GLSL = /* glsl */ `
float aHash( float n, float s ) { return fract( sin( n * 91.3458 + s * 47.853 ) * 43758.5453 ); }
// Manga focus lines: tapered wedges converging on c, leaving a clear middle. Returns coverage 0..1.
float aFocus( vec2 uv, vec2 c, vec2 res, float inner, float density, float seed ) {
  vec2 p = ( uv - c ) * vec2( res.x / res.y, 1.0 );
  float r = length( p );
  float a = atan( p.y, p.x ) * 0.15915494 + 0.5;
  float s = a * density;
  float id = floor( s );
  float f = abs( fract( s ) - 0.5 );
  float hA = aHash( id, seed );
  float hB = aHash( id * 1.37 + 4.1, seed );
  float hC = aHash( id * 2.11 + 9.7, seed );
  float r0 = inner * ( 0.7 + 1.2 * hB );
  float w = ( 0.18 + 0.5 * hC ) * smoothstep( r0, r0 + 0.55, r );
  float aa = density / ( 6.2831853 * max( r, 1e-3 ) * res.y ) * 1.2;
  float line = 1.0 - smoothstep( w * 0.5 - aa, w * 0.5 + aa, f );
  return line * step( 0.3, hA ) * step( r0, r );
}
`;

const IMPACT_FRAG = /* glsl */ `
#include <packing>
uniform sampler2D tColor;
uniform sampler2D tDepth;
uniform vec2 uRes;
uniform float uScale;
uniform float uPhase;
uniform vec2 uHit;
uniform float uHitDepth;
uniform float uNear;
uniform float uFar;
uniform float uOrtho;
uniform float uSeed;
uniform float uHeavy;
uniform float uLineWidth;
uniform float uTone;
uniform float uDark;
varying vec2 vUv;
${LINES_GLSL}

float aViewZ( vec2 uv ) {
  float d = texture2D( tDepth, uv ).x;
  float z = uOrtho > 0.5 ? orthographicDepthToViewZ( d, uNear, uFar ) : perspectiveDepthToViewZ( d, uNear, uFar );
  return max( - z, 1e-3 );
}

float aHalftone( vec2 px, float tone ) {
  float cell = 6.5 * uScale;
  vec2 q = mat2( 0.7071, 0.7071, - 0.7071, 0.7071 ) * px / cell;
  float d = length( fract( q ) - 0.5 );
  float rad = sqrt( tone ) * 0.6;
  float aa = 1.2 / cell;
  return 1.0 - smoothstep( rad - aa, rad + aa, d );
}

// Spiky impact star behind the fist; border = its black rim.
float aStar( vec2 uv, out float border ) {
  vec2 p = ( uv - uHit ) * vec2( uRes.x / uRes.y, 1.0 );
  float r = length( p );
  float a = atan( p.y, p.x ) * 0.15915494 + 0.5;
  float K = 11.0 + 5.0 * uHeavy;
  float s = a * K;
  float id = floor( s );
  float spike = 1.0 - abs( fract( s ) - 0.5 ) * 2.0;
  float R = mix( 0.09, 0.15, uHeavy );
  float len = 0.6 + 0.6 * aHash( id + 31.0, uSeed );
  float edge = R * mix( 0.4, len, pow( spike, 2.4 ) );
  float aa = 1.5 / uRes.y;
  float inside = 1.0 - smoothstep( edge - aa, edge + aa, r );
  float bw = 5.0 * uScale / uRes.y;
  border = inside * smoothstep( edge - bw - aa, edge - bw + aa, r );
  return inside;
}

// inverse depth of a neighbour; ground cover (grass) counts as see-through so it draws no lines
float aW( vec2 uv, float w0 ) {
  float m = texture2D( tColor, uv ).a;
  return ( m > 0.08 && m < 0.42 ) ? w0 : 1.0 / aViewZ( uv );
}

// x: black line (this pixel is in front of a neighbour, or on a crease)
// y: white gap (a nearer surface is just next to this pixel), which keeps overlapping parts apart
vec2 aEdge( vec2 uv, float z ) {
  vec2 o = uLineWidth * uScale / uRes;
  float w0 = 1.0 / z;
  float wl = aW( uv - vec2( o.x, 0.0 ), w0 );
  float wr = aW( uv + vec2( o.x, 0.0 ), w0 );
  float wd = aW( uv - vec2( 0.0, o.y ), w0 );
  float wu = aW( uv + vec2( 0.0, o.y ), w0 );
  float front = ( w0 - min( min( wl, wr ), min( wd, wu ) ) ) / w0;
  float crease = max( abs( wl + wr - 2.0 * w0 ), abs( wd + wu - 2.0 * w0 ) ) / w0;
  float line = max( smoothstep( 0.035, 0.07, front ), smoothstep( 0.01, 0.02, crease ) );
  vec2 o2 = o * 1.8;
  float nearest = max( max( aW( uv - vec2( o2.x, 0.0 ), w0 ), aW( uv + vec2( o2.x, 0.0 ), w0 ) ), max( aW( uv - vec2( 0.0, o2.y ), w0 ), aW( uv + vec2( 0.0, o2.y ), w0 ) ) );
  float gap = smoothstep( 0.05, 0.1, ( max( nearest, max( max( wl, wr ), max( wd, wu ) ) ) - w0 ) / w0 );
  return vec2( line, gap );
}

// 1 = paper white, 0 = black ink
float aInk( vec2 uv ) {
  vec4 c = texture2D( tColor, uv );
  float z = aViewZ( uv );
  float m = c.a;
  // mask in alpha: sky 0, ground cover (grass) 0.15, floors 0.5, objects 1. Far objects were not drawn.
  float sky = 1.0 - step( 0.08, m );
  float cover = step( 0.08, m ) * ( 1.0 - step( 0.42, m ) );
  float ground = step( 0.42, m ) * ( 1.0 - step( 0.75, m ) );
  float v = 1.0;
  float lv = c.r;
  vec2 px = uv * uRes;
  if ( sky < 0.5 ) {
    if ( cover > 0.5 ) v = lv < 0.6 ? 1.0 - aHalftone( px, uDark ) : 1.0;   // grass: no lines
    else {
      // black only for dark materials; shadows are a dark screentone, turned-away sides a light one
      v = lv < 0.12 ? 0.0 : lv < 0.45 ? 1.0 - aHalftone( px, uDark ) : lv < 0.82 ? 1.0 - aHalftone( px, uTone ) : 1.0;
      vec2 e = aEdge( uv, z );
      if ( lv >= 0.12 ) v = max( v, e.y );   // the gap never eats outlines or black parts
      // lines only on objects: an object pixel next to the floor draws the silhouette, and the
      // floor itself never outlines the horizon
      if ( ground < 0.5 ) v = min( v, 1.0 - e.x );
    }
  }
  float paper = max( sky, ( ground + cover ) * step( 0.82, lv ) );
  if ( paper > 0.5 ) {
    float border;
    float star = aStar( uv, border );
    float lines = aFocus( uv, uHit, uRes, mix( 0.2, 0.25, uHeavy ), 150.0, uSeed );
    v = min( v, 1.0 - max( lines, star ) );
  }
  return v;
}

void main() {
  vec2 uv = vUv;
  vec2 d = uv - uHit;
  float r = length( d * vec2( uRes.x / uRes.y, 1.0 ) );
  vec2 dir = normalize( d + vec2( 1e-5 ) );
  vec3 col;
  if ( uPhase < 1.5 ) {
    col = vec3( aInk( uv ) );
  } else if ( uPhase < 2.5 ) {
    // colour fringes on silhouettes and lines over the background, never inside objects (thin faces)
    float inside = step( 0.75, texture2D( tColor, uv ).a );
    vec2 off = dir * ( 0.004 + 0.005 * uHeavy ) * smoothstep( 0.0, 0.6, r ) * ( 1.0 - inside );
    col = 1.0 - vec3( aInk( uv + off ), aInk( uv ), aInk( uv - off ) );
  } else if ( uPhase < 3.5 ) {
    vec2 off = dir * ( 0.005 + 0.007 * uHeavy ) * smoothstep( 0.0, 0.7, r );
    col = vec3( texture2D( tColor, uv + off ).r, texture2D( tColor, uv ).g, texture2D( tColor, uv - off ).b );
    col = mix( col, vec3( 1.0 ), aFocus( uv, uHit, uRes, 0.3, 110.0, uSeed + 7.0 ) * 0.8 );
  } else {
    vec3 c = texture2D( tColor, uv ).rgb;
    float l = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
    col = mix( c, vec3( l ), 0.6 ) * 0.88;
    col = mix( col, vec3( 1.0 ), aFocus( uv, uHit, uRes, 0.32, 100.0, uSeed + 3.0 ) * 0.55 );
  }
  gl_FragColor = vec4( col, 1.0 );
  #include <colorspace_fragment>
}
`;

// Speed lines drawn over a normal frame: parallel streaks (dash) or radial focus lines.
const LINES_FRAG = /* glsl */ `
uniform vec2 uRes;
uniform float uStrength;
uniform float uMode;
uniform vec2 uDir;
uniform vec2 uCenter;
uniform float uTime;
uniform float uSeed;
uniform float uClear;
varying vec2 vUv;
${LINES_GLSL}
void main() {
  vec2 asp = vec2( uRes.x / uRes.y, 1.0 );
  vec2 p = ( vUv - uCenter ) * asp;
  float a = 0.0;
  float tq = floor( uTime * 24.0 );
  if ( uMode < 0.5 ) {
    vec2 dd = normalize( uDir * asp + vec2( 1e-5 ) );
    vec2 n = vec2( - dd.y, dd.x );
    float along = dot( p, dd );
    float across = dot( p, n ) + 0.5;
    float rows = 36.0;
    float s = across * rows;
    float id = floor( s );
    float f = abs( fract( s ) - 0.5 );
    float hA = aHash( id, uSeed );
    float hB = aHash( id * 1.7 + 3.0, uSeed );
    float hC = aHash( id * 2.3 + 8.0, uSeed );
    float thick = 0.14 + 0.4 * hB;
    float x = along * ( 0.9 + 0.8 * hC ) + tq * ( 0.11 + 0.12 * hB ) + hA * 7.0;
    float seg = fract( x );
    float segLen = 0.35 + 0.4 * hC;
    float inSeg = smoothstep( 0.0, 0.04, seg ) * ( 1.0 - smoothstep( segLen - 0.2, segLen, seg ) );
    float t = thick * mix( 0.35, 1.0, smoothstep( 0.0, segLen * 0.6, seg ) );
    float aa = rows / uRes.y * 1.2;
    a = ( 1.0 - smoothstep( t * 0.5 - aa, t * 0.5 + aa, f ) ) * inSeg * step( 0.5, hA );
    a *= smoothstep( uClear, uClear + 0.35, length( p * vec2( 0.8, 1.0 ) ) );
  } else {
    a = aFocus( vUv, uCenter, uRes, max( uClear, 0.18 ), 120.0, uSeed + tq * 0.37 );
  }
  gl_FragColor = vec4( 1.0, 1.0, 1.0, a * uStrength );
}
`;

// ---------------------------------------------------------------------------
// Ground crack decal: radial cracks with dark lines and lighter chipped edges
// ---------------------------------------------------------------------------

const CRACK_VERT = /* glsl */ `
varying vec2 vP;
void main() {
  vP = position.xz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
}
`;

const CRACK_FRAG = /* glsl */ `
varying vec2 vP;
uniform float uAge;
uniform float uLife;
uniform float uSeed;
uniform float uAnimeInk;
uniform vec3 uLine;
uniform vec3 uChip;
uniform vec3 uDent;
float cH( float n ) { return fract( sin( n * 12.9898 + uSeed * 78.233 ) * 43758.5453 ); }
float cN( float x ) { float i = floor( x ); float f = fract( x ); f = f * f * ( 3.0 - 2.0 * f ); return mix( cH( i ), cH( i + 1.0 ), f ); }
float angDiff( float a, float b ) { return mod( a - b + 3.14159265, 6.2831853 ) - 3.14159265; }
void main() {
  vec2 p = vP;
  float r = length( p );
  if ( r > 1.0 ) discard;
  float a = atan( p.y, p.x );
  float grow = smoothstep( 0.0, 0.14, uAge ) * 1.05;
  float fade = 1.0 - smoothstep( uLife - 1.1, uLife, uAge );
  float line = 0.0;
  float chip = 0.0;
  for ( int k = 0; k < 10; k ++ ) {
    float fk = float( k );
    float ak = ( fk + 0.6 * cH( fk ) ) * 0.6283185;
    float len = 0.5 + 0.48 * cH( fk + 20.0 );
    float wob = ( cN( r * 7.0 + fk * 3.7 ) - 0.5 ) * 0.5 + ( cN( r * 21.0 + fk * 1.3 ) - 0.5 ) * 0.16;
    float ang = ak + wob * 0.55;
    float sd = angDiff( a, ang ) * r;
    float d = abs( sd );
    float aa = fwidth( d ) + 1e-4;
    if ( r < len * grow ) {
      float w = 0.042 * pow( max( 1.0 - r / len, 0.0 ), 0.8 ) * smoothstep( 0.0, 0.06, len * grow - r + 0.02 );
      line = max( line, ( 1.0 - smoothstep( w - aa, w + aa, d ) ) * smoothstep( 0.0, 0.004, w ) );
      // chipped edge: broken light flakes along one side of the crack
      float cw = w + ( 0.01 + 0.03 * cN( r * 17.0 + fk * 5.1 ) ) * max( 1.0 - r / len, 0.0 );
      float side = sd * ( cH( fk + 60.0 ) > 0.5 ? 1.0 : - 1.0 );
      chip = max( chip, ( 1.0 - smoothstep( cw - aa, cw + aa, d ) ) * step( 0.0, side ) * step( 0.5, cN( r * 15.0 + fk * 2.0 ) ) * smoothstep( 0.0, 0.004, w ) );
    }
    float rb = len * ( 0.35 + 0.3 * cH( fk + 40.0 ) );
    float lb = rb + 0.32 * len;
    if ( r > rb && r < lb * grow ) {
      float sgn = cH( fk + 50.0 ) > 0.5 ? 1.0 : - 1.0;
      float ab = ang + sgn * ( r - rb ) * 1.3 / max( r, 0.1 );
      float db = abs( angDiff( a, ab ) ) * r;
      float wb = 0.022 * pow( max( 1.0 - ( r - rb ) / ( lb - rb ), 0.0 ), 0.8 );
      float aab = fwidth( db ) + 1e-4;
      line = max( line, ( 1.0 - smoothstep( wb - aab, wb + aab, db ) ) * smoothstep( 0.0, 0.003, wb ) );
    }
  }
  float cr = r + ( cN( a * 4.0 + 2.0 ) - 0.5 ) * 0.06;
  float crater = 1.0 - smoothstep( 0.17, 0.185, cr );
  vec3 col = uDent;
  float alpha = crater * 0.55 * grow;
  col = mix( col, uChip, chip );
  alpha = max( alpha, chip * 0.95 );
  col = mix( col, uLine, line );
  alpha = max( alpha, line );
  float dis = cN( p.x * 9.0 + 3.0 ) * 0.5 + cN( p.y * 11.0 + 7.0 ) * 0.5;
  alpha *= step( 1.0 - fade, dis ) * ( 1.0 - smoothstep( 0.85, 1.0, r ) );
  if ( alpha < 0.01 ) discard;
  if ( uAnimeInk > 0.5 ) col = vec3( line > 0.5 ? 0.0 : 1.0 );
  gl_FragColor = vec4( col, alpha );
  #include <colorspace_fragment>
}
`;

// ---------------------------------------------------------------------------
// Options
// ---------------------------------------------------------------------------

const DEFAULTS = {
  clock: null, // () => seconds. Every animation then uses that clock (frame-exact video renders).
  // look
  recolor: 'grey', // 'grey': recolour untextured grey placeholders by name; 'all': recolour everything; false: keep colours
  colorFor: null, // (mesh, originalMaterial) => hex | null (null = the default guess)
  nameColours: DEFAULT_NAME_COLOURS,
  saturation: 1.12, // boost for the game's own colours
  bands: 3, // 2 or 3
  shadowEdge: 0.14, // where the hard shadow edge sits on the light ramp
  highlightEdge: 0.8,
  highlight: 1.08,
  shadowColor: 0xa192e0, // multiplies the colour in shadow: a cool blue-violet
  rim: 0.6,
  rimWidth: 0.24,
  gloss: 'auto', // 'auto' (round character parts), true (every round mesh), false, or (mesh) => 0..1
  outline: true,
  outlineWidth: 2.6, // pixels at 1080p (scales with resolution)
  outlineMin: 0.005, // metres
  outlineMax: 0.12, // metres
  outlineColor: null, // null: a dark tint of each mesh's colour
  outlineInstanced: false, // outline big InstancedMeshes (grass, foliage)
  characters: null, // character roots (default: found by name)
  ground: null, // (mesh) => true for floor meshes
  skip: null, // (obj) => true to leave an object alone
  lights: true, // a shadow-casting key light replaces the game's directional lights while on
  sunDirection: null, // [x, y, z] toward the sun (default: the game's own main light)
  sunColor: 0xfff4e6,
  sunIntensity: 2.2,
  shadows: true,
  shadowMapSize: 2048,
  shadowExtent: null, // half-size of the shadow box (default: fitted to the scene)
  shadowCenter: null, // [x, y, z]
  sky: true,
  clouds: true,
  skyColors: { zenith: 0x2a6ce6, mid: 0x4fb0ff, horizon: 0xc6efff },
  groundPatches: true, // big two-tone painted patches on floors
  effects: true, // fire, explosions, flashes and smoke (found by name) become solid cel blobs
  haze: 0.5,
  hazeNear: 45, // metres
  hazeFar: 180,
  // hits
  hitStop: 0.12, // seconds of frozen game time on a heavy hit (0.10-0.15 reads best)
  lightHitStop: 0.05,
  impactFrame: 1 / 24, // how long each impact frame stays up (seconds, so it reads at any frame rate)
  heavyFrames: 3, // 2: ink + invert, 3: + colour fringe, 4: ink, invert, ink, fringe
  shake: 1,
  dropDistance: 6, // ink frames drop whole objects farther than this from the hit to paper white (0 = keep all)
  inkUnitSize: 20, // metres: the biggest group that counts as one object for that drop
  inkLineWidth: 4, // depth-edge line width in pixels at 1080p
  reducedFlashes: false, // no inversion or full-screen ink: a milder desaturate plus speed lines
  maxFlashesPerSecond: 3,
  speedLines: true,
  smear: true,
  smearTime: 1 / 45, // a smear stretches back over this much of the motion
  smearHold: 1 / 24, // and shows for this long once a limb gets fast
  dust: true,
  cracks: true,
  crackLife: 4,
  maxPuffs: 220,
  groundY: 0,
  groundAt: null, // (x, z) => y
  worldScale: 1, // metres per world unit
  quality: 'high', // 'high' | 'medium' (1024 shadows) | 'low' (no shadows, no outlines on small things)
};

const PHASE_ID = { ink: 1, invert: 2, fringe: 3, calm: 4 };

function hexOf(v) {
  return typeof v === 'string' ? ANIME[v] ?? new THREE.Color(v).getHex() : v;
}

function defaultSkip(o) {
  const mats = Array.isArray(o.material) ? o.material : [o.material];
  return mats.some(
    (m) =>
      !m ||
      m.isShaderMaterial ||
      m.isRawShaderMaterial ||
      m.isMeshBasicMaterial ||
      m.isMeshNormalMaterial ||
      m.isMeshDepthMaterial ||
      m.isMeshMatcapMaterial ||
      m.isPointsMaterial ||
      m.isLineBasicMaterial ||
      m.isSpriteMaterial ||
      m.blending === THREE.AdditiveBlending ||
      m.transparent ||
      m.opacity < 0.999
  );
}

const _v = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _m = new THREE.Matrix4();
const _box = new THREE.Box3();

// ---------------------------------------------------------------------------
// Dust puffs (instanced, cel shaded, outlined; each puff is a pure function of its age)
// ---------------------------------------------------------------------------

class DustPuffs {
  constructor(anime, cap) {
    this.anime = anime;
    this.cap = cap;
    this.list = [];
    const geo = new THREE.IcosahedronGeometry(1, 2);
    smoothNormals(geo);
    const mat = new THREE.MeshStandardMaterial({ color: new THREE.Color(0xf6e6c8), roughness: 1, metalness: 0 });
    patchCel(mat, anime._ownUniforms({ rimMul: 0.8 }));
    mat.name = 'anime-dust';
    this.mesh = new THREE.InstancedMesh(geo, mat, cap);
    this.mesh.name = 'anime-dust';
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.userData.animeInternal = true;
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = true;
    this.mesh.raycast = () => {};
    const om = anime._outlineMaterial(new THREE.Color(0x6a4f5e), 0.06);
    this.outline = new THREE.InstancedMesh(geo, om, cap);
    this.outline.instanceMatrix = this.mesh.instanceMatrix;
    this.outline.frustumCulled = false;
    this.outline.count = 0;
    this.outline.userData.animeInternal = true;
    this.outline.raycast = () => {};
    this.mesh.add(this.outline);
    this._o = new THREE.Object3D();
  }

  spawn(p) {
    if (this.list.length >= this.cap * 2) this.list.shift();
    this.list.push(p);
  }

  rewind(now) {
    this.list = this.list.filter((p) => p.scheduled || p.t0 <= now);
  }

  clear() {
    this.list.length = 0;
    this.mesh.count = this.outline.count = 0;
  }

  update(now) {
    const o = this._o;
    let n = 0;
    const live = [];
    for (const p of this.list) {
      const age = now - p.t0;
      if (age < 0) continue;
      if (age > p.life) {
        if (!p.scheduled) continue;
        live.push(p);
        continue;
      }
      live.push(p);
      if (n >= this.cap) continue;
      const k = age / p.life;
      const dec = (1 - Math.exp(-p.drag * age)) / p.drag;
      o.position.copy(p.p0).addScaledVector(p.v, dec);
      o.position.y += p.rise * age;
      if (p.floor !== null) o.position.y = Math.max(o.position.y, p.floor + p.size * 0.35);
      const grow = k < 0.18 ? 1 - Math.pow(1 - k / 0.18, 3) : 1;
      const shrink = k < 0.45 ? 1 : 1 - Math.pow((k - 0.45) / 0.55, 1.6);
      const s = p.size * (0.35 + 0.65 * grow) * Math.max(0, shrink);
      o.scale.set(s, s * 0.88, s);
      o.rotation.set(p.seed * 2.1, p.seed * 5.3 + age * p.spin, 0);
      o.updateMatrix();
      this.mesh.setMatrixAt(n++, o.matrix);
    }
    this.list = live;
    this.mesh.count = this.outline.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.outline.material.dispose();
    this.mesh.removeFromParent();
  }
}

// ---------------------------------------------------------------------------
// AnimeImpact
// ---------------------------------------------------------------------------

export class AnimeImpact {
  constructor(renderer, scene, camera, options = {}) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.opts = { ...DEFAULTS, ...options, skyColors: { ...DEFAULTS.skyColors, ...(options.skyColors || {}) } };
    this.enabled = false;
    this.time = 0;
    this._gdt = 0;
    this._hits = []; // sorted by time
    this._plannedTo = -Infinity;
    this._prunedFrozen = 0;
    this._lastPrune = -Infinity;
    this._shakes = [];
    this._lineEvents = [];
    this._launches = [];
    this._decals = [];
    this._tracks = new Map();
    this._meshes = new Map(); // mesh -> record
    this._matCache = new Map();
    this._fxTime = { value: 0 };
    this._tinted = new Map(); // effect material -> its original colour
    this._tintChecked = new WeakSet();
    this._outlineCache = new Map();
    this._added = new Set();
    this._savedLights = [];
    this._key = null;
    this._frame = 0;
    const o = this.opts;
    const ws = o.worldScale;
    const sky = o.skyColors;
    this.shared = {
      uAnimeInk: { value: 0 },
      uAnimeShadow: { value: new THREE.Color(o.shadowColor) },
      uAnimeShadowEdge: { value: o.shadowEdge },
      uAnimeHighEdge: { value: o.highlightEdge },
      uAnimeHighMul: { value: o.highlight },
      uAnimeBands3: { value: o.bands >= 3 ? 1 : 0 },
      uAnimeRim: { value: o.rim },
      uAnimeRimEdge: { value: 1 - o.rimWidth },
      uAnimeLightView: { value: new THREE.Vector3(0.4, 0.8, 0.4).normalize() },
      uAnimeKeyNorm: { value: 1 },
      uAnimeHazeColor: { value: new THREE.Color(sky.horizon) },
      uAnimeHaze: { value: new THREE.Vector3(o.sky ? o.haze : 0, o.hazeNear / ws, o.hazeFar / ws) },
    };
    this._outlineShared = {
      uOutlineFrac: { value: o.outlineWidth / 1080 },
      uOutlineMin: { value: o.outlineMin / ws },
      uInkWiden: { value: 1.7 },
    };
  }

  get now() {
    return this.opts.clock ? this.opts.clock() : this.time;
  }

  // ---- switching ----------------------------------------------------------

  enable() {
    if (this.enabled) return this;
    this.enabled = true;
    const r = this.renderer;
    this._savedRenderer = { shadowEnabled: r.shadowMap.enabled, shadowType: r.shadowMap.type, autoClear: r.autoClear };
    this._savedBackground = this.scene.background;
    this._lastNow = this.now;
    this._setupLights();
    if (this.opts.sky) this._addSky();
    if (this.opts.dust) {
      this.puffs = new DustPuffs(this, this.opts.maxPuffs);
      this.scene.add(this.puffs.mesh);
      this._added.add(this.puffs.mesh);
    }
    this._setupPost();
    this._convertAll();
    try {
      r.compile(this.scene, this.camera);
      r.compile(this._postScene, this._postCam);
    } catch (e) {
      /* compile is only a warm-up */
    }
    return this;
  }

  disable() {
    if (!this.enabled) return this;
    this.enabled = false;
    const geos = new Set();
    for (const [mesh, rec] of this._meshes) {
      this._restoreMesh(mesh, rec);
      if (mesh.geometry) geos.add(mesh.geometry);
    }
    this._meshes.clear();
    for (const g of geos) {
      if (!g.userData.animeAddedNormal) continue;
      g.deleteAttribute('animeSmoothNormal');
      delete g.userData.animeAddedNormal;
    }
    for (const m of this._matCache.values()) m.dispose();
    this._matCache.clear();
    for (const [m, hex] of this._tinted) m.color.setHex(hex);
    this._tinted.clear();
    this._tintChecked = new WeakSet();
    for (const m of this._outlineCache.values()) m.dispose();
    this._outlineCache.clear();
    for (const o of this._added) o.removeFromParent();
    this._added.clear();
    this.puffs?.dispose();
    this.puffs = null;
    for (const d of this._decals) {
      d.mesh.material.dispose();
      d.mesh.removeFromParent();
    }
    this._decals = [];
    this._sky?.geometry.dispose();
    this._sky?.material.dispose();
    this._sky = null;
    this._teardownLights();
    const r = this.renderer;
    r.shadowMap.enabled = this._savedRenderer.shadowEnabled;
    r.shadowMap.type = this._savedRenderer.shadowType;
    r.autoClear = this._savedRenderer.autoClear;
    this.scene.background = this._savedBackground;
    this._rt?.dispose();
    this._rt?.depthTexture?.dispose();
    this._rt = null;
    for (const t of this._tracks.values()) t.prev.clear();
    this._hits = [];
    this._plannedTo = -Infinity;
    this._prunedFrozen = 0;
    this._shakes = [];
    this._lineEvents = [];
    this._launches = [];
    this._gdt = 0;
    return this;
  }

  toggle(on = !this.enabled) {
    return on ? this.enable() : this.disable();
  }

  bindKey(code = 'KeyI') {
    if (this._key) removeEventListener('keydown', this._key);
    this._key = (e) => {
      if (e.code === code && !e.repeat) this.toggle();
    };
    addEventListener('keydown', this._key);
    return this;
  }

  dispose() {
    this.disable();
    if (this._key) removeEventListener('keydown', this._key);
    this._postScene?.traverse((o) => o.material?.dispose());
  }

  /** The cel material anime-impact put on a mesh (to change its colour at runtime), or null. */
  materialOf(mesh) {
    return this._meshes.get(mesh)?.cel || null;
  }

  // ---- time ---------------------------------------------------------------

  /**
   * Call once per frame with the game's real delta time, before the game updates.
   * Returns the delta time the game should use: 0 during hit-stop.
   */
  update(dt = 1 / 60) {
    if (!this.opts.clock) this.time += dt;
    this._tick = (this._tick || 0) + 1;
    if (!this.enabled) return dt;
    const now = this.now;
    const prev = this._lastNow ?? now;
    if (now < prev - 1e-6) this._rewind(now);
    this._lastNow = now;
    if (!(now - this._lastPrune < 1)) this._prune(now);
    let g = 0;
    if (now >= prev) {
      const frozen = this._frozenBetween(prev, now);
      // no hit-stop in this frame: hand back the game's own dt untouched (bit for bit)
      g = frozen > 0 ? Math.max(0, now - prev - frozen) : this.opts.clock ? now - prev : dt;
    }
    this._gdt = g;
    return g;
  }

  /** Game time at library time t: t minus every hit-stop before it (a pure function of the hits). */
  gameTime(t) {
    this._ensurePlanned(t);
    const H = this._hits;
    let frozen = 0;
    let end = -Infinity;
    for (let i = 0, n = this._after(t); i < n; i++) {
      const a = Math.max(H[i].at, end);
      const b = Math.min(t, H[i].at + H[i].stop);
      if (b > a) frozen += b - a;
      end = Math.max(end, H[i].at + H[i].stop);
    }
    return t - frozen - this._prunedFrozen;
  }

  /** 0 while the game is frozen by a hit-stop at time t, else 1. */
  timeScaleAt(t = this.now) {
    this._ensurePlanned(t);
    const H = this._hits;
    for (let i = this._after(t) - 1; i >= 0 && H[i].at > t - this._maxStop(); i--) if (t < H[i].at + H[i].stop) return 0;
    return 1;
  }

  // ---- hits ---------------------------------------------------------------

  /**
   * A hit landed. strength 'heavy' gets hit-stop and the full impact sequence, 'light' one impact frame.
   * Pass `at` (seconds on the anime clock) to schedule it, e.g. for a video render.
   * Returns the planned hit: { at, phases, stop, flashes } (or null while disabled).
   */
  hit({ point = null, strength = 'heavy', object = null, direction = null, at = undefined } = {}) {
    if (!this.enabled) return null;
    const heavy = strength !== 'light';
    const t = at ?? this.now;
    const p = point ? point.clone() : object ? _box.setFromObject(object).getCenter(new THREE.Vector3()) : null;
    const H = this._hits;
    // the same event sent twice (a replayed timeline) replaces the first
    for (let i = this._after(t + 1e-4) - 1; i >= 0 && H[i].at >= t - 1e-4; i--) if (H[i].heavy === heavy) H.splice(i, 1);
    const h = {
      at: t,
      heavy,
      strength: heavy ? 'heavy' : 'light',
      point: p,
      object,
      direction: direction ? direction.clone() : null,
      scheduled: at !== undefined,
      seed: hashU(Math.floor(t * 1000) + (heavy ? 7 : 3)) % 997,
    };
    H.splice(this._after(t), 0, h);
    // plans after this moment may change (flash budget); they are redone lazily when asked for
    this._plannedTo = Math.min(this._plannedTo, t - 1e-9);
    this._ensurePlanned(t);
    return { at: h.at, phases: h.phases.slice(), stop: h.stop, flashes: h.flashes };
  }

  /** The most recent hit so far: { at, strength, phases, stop } (anime clock seconds), or null. */
  get lastHit() {
    const i = this._after(this.now) - 1;
    if (i < 0) return null;
    this._ensurePlanned(this._hits[i].at);
    const h = this._hits[i];
    return { at: h.at, strength: h.strength, phases: h.phases.slice(), stop: h.stop };
  }

  /** Switch the reduced-flashes mode (no inversion or full-screen ink) live, e.g. from a settings menu. */
  setReducedFlashes(on = true) {
    this.opts.reducedFlashes = !!on;
    this._plannedTo = -Infinity;
    return this;
  }

  /** Forget every hit, shake, speed-line, dust and crack event (e.g. before scheduling a new video timeline). */
  clearEvents() {
    this._hits = [];
    this._plannedTo = -Infinity;
    this._prunedFrozen = 0;
    this._shakes = [];
    this._lineEvents = [];
    this._launches = [];
    this.puffs?.clear();
    for (const d of this._decals) {
      d.mesh.material.dispose();
      d.mesh.removeFromParent();
    }
    this._decals = [];
    return this;
  }

  /** Which impact frame shows at time t: { phase, point, strength, hit } or null. Pure. */
  impactAt(t = this.now) {
    this._ensurePlanned(t);
    const i = this._after(t) - 1;
    if (i < 0) return null;
    const h = this._hits[i];
    const k = Math.floor((t - h.at) / this.opts.impactFrame + 1e-6);
    return k < h.phases.length ? { phase: h.phases[k], point: h.point, strength: h.strength, hit: h, frame: k } : null;
  }

  /** Camera shake at time t as small rotations in radians: { yaw, pitch, roll }. Pure. */
  shakeAt(t = this.now) {
    this._ensurePlanned(t);
    let yaw = 0;
    let pitch = 0;
    let roll = 0;
    const amp = this.opts.shake;
    const add = (s) => {
      const k = t - s.start;
      if (k < 0 || k > s.dur) return;
      const env = s.amp * amp * Math.pow(1 - k / s.dur, 2);
      yaw += env * 0.022 * noise1(k * 30, s.seed);
      pitch += env * 0.018 * noise1(k * 30, s.seed + 7);
      roll += env * 0.012 * noise1(k * 22, s.seed + 13);
    };
    const H = this._hits;
    for (let i = this._after(t) - 1; i >= 0 && H[i].at > t - 1.5; i--) add(H[i].shake);
    for (const s of this._shakes) add(s);
    return { yaw, pitch, roll };
  }

  /** Manual speed lines: strength 0..1 for `duration` seconds, radial or along a screen direction. */
  speedLines(strength = 1, { duration = 0.35, mode = 'radial', direction = null, point = null, at = undefined } = {}) {
    if (!this.enabled) return;
    this._lineEvents.push({
      at: at ?? this.now,
      strength,
      duration,
      mode,
      direction: direction ? direction.clone() : null,
      point: point ? point.clone() : null,
      scheduled: at !== undefined,
    });
  }

  /** Follow an object's speed: speed lines while it moves fast, and a one-frame smear on its fast parts. */
  track(object, { velocity = null, lines = true, smear = true, minSpeed = 11, maxSpeed = 22, smearSpeed = 7 } = {}) {
    const t = { object, velocity, lines, smear, minSpeed, maxSpeed, smearSpeed, prev: new Map(), pos: null, vel: new THREE.Vector3(), speed: 0 };
    this._tracks.set(object, t);
    // tracked meshes need their own materials for the smear uniforms
    if (this.enabled && smear) object.traverse((m) => this._meshes.has(m) && this._reconvert(m));
    return { untrack: () => this._tracks.delete(object) };
  }

  /** A target was launched (knockback): it gets a dust trail until it lands. */
  launch(object, { at = undefined, lines = true } = {}) {
    if (!this.enabled || !this.opts.dust) return;
    const t0 = at ?? this.now;
    this._launches = this._launches.filter((l) => l.object !== object);
    _box.setFromObject(object);
    const size = _box.getSize(new THREE.Vector3());
    // the dust streams off the lower body, not the bounding box's middle (necks, wings and heads)
    const c = _box.getCenter(new THREE.Vector3()).setY(_box.min.y + size.y * 0.3);
    const pos = object.getWorldPosition(new THREE.Vector3());
    this._launches.push({
      object,
      t0,
      phase: 'air',
      lines,
      offset: c.sub(pos),
      size,
      radius: [size.x, size.y, size.z].sort((a, b) => a - b)[1] * 0.5,
      last: null,
      acc: 0,
      n: 0,
      seed: hashU(Math.floor(t0 * 1000) + 11) % 991,
    });
  }

  /** A launched target touched down: dust ring, ground crack, a little shake; its trail turns into a skid. */
  landed(object, position, speed = 12, { at = undefined } = {}) {
    if (!this.enabled) return;
    const t0 = at ?? this.now;
    const ws = this.opts.worldScale;
    const L = this._launches.find((l) => l.object === object);
    if (L) {
      L.phase = 'skid';
      L.landAt = t0;
      L.acc = 0;
    }
    if (!L && object) _box.setFromObject(object);
    const radius = L ? L.radius : object ? _box.getSize(_v).toArray().sort((a, b) => a - b)[1] * 0.5 : 2 / ws;
    const p = position.clone();
    p.y = this._groundAt(p.x, p.z);
    const k = Math.min(1.4, Math.max(0.5, (speed * ws) / 14));
    const seed = hashU(Math.floor(t0 * 1000) + 23) % 977;
    if (this.puffs) {
      const n = 26;
      for (let i = 0; i < n; i++) {
        const outer = i % 2;
        const a = ((i + rnd(seed, i) * 0.8) / n) * Math.PI * 2;
        const dir = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
        const sp = (outer ? 5 + 4 * rnd(seed, i + 40) : 2 + 2 * rnd(seed, i + 40)) * k / ws;
        this.puffs.spawn({
          t0: t0 + rnd(seed, i + 80) * 0.05,
          life: 0.7 + 0.45 * rnd(seed, i + 120),
          p0: p.clone().addScaledVector(dir, radius * (outer ? 0.5 : 0.35)),
          v: dir.multiplyScalar(sp).setY((outer ? 0.4 : 1.2) / ws),
          drag: 4.5,
          rise: (outer ? 0.3 : 0.8) / ws,
          size: radius * (outer ? 0.09 + 0.06 * rnd(seed, i + 160) : 0.11 + 0.06 * rnd(seed, i + 160)) * k,
          seed: rnd(seed, i + 200) * 10,
          spin: 1,
          floor: p.y,
          scheduled: at !== undefined,
        });
      }
    }
    if (this.opts.cracks) this._addCrack(p, Math.min(6 / ws, Math.max(1.2 / ws, radius * 1.35 * k)), t0, seed, at !== undefined);
    this._shakes.push({ start: t0, dur: 0.35, amp: 0.55 * k, seed: seed + 5, scheduled: at !== undefined });
  }

  // ---- rendering ----------------------------------------------------------

  /**
   * Replace renderer.render(scene, camera) with this. opts.impact forces an impact frame
   * ({ phase: 'ink' | 'invert' | 'fringe' | 'calm' | null, point, strength }), opts.shake forces
   * ({ yaw, pitch, roll } or false) and opts.time draws the effects at that time.
   */
  render(scene = this.scene, camera = this.camera, opts = {}) {
    const r = this.renderer;
    if (!this.enabled) {
      r.render(scene, camera);
      return;
    }
    const now = opts.time ?? this.now;
    if ((this._frame = this._frame + 1) % 30 === 0) this._collect();
    this._convertAll();
    const fresh = this._tick !== this._renderedTick;
    this._renderedTick = this._tick;
    if (fresh) {
      this._trackFrame(now);
      this._launchFrame(now);
    }
    this.puffs?.update(now);
    this._decalFrame(now);
    let imp = opts.impact !== undefined ? opts.impact : this.impactAt(now);
    if (imp && !imp.phase) imp = null;
    const sh = opts.shake === false ? null : opts.shake || this.shakeAt(now);
    // shake the camera for this render only
    const savedQ = camera.quaternion.clone();
    if (sh && (sh.yaw || sh.pitch || sh.roll)) {
      camera.quaternion.multiply(_q.setFromEuler(_e.set(sh.pitch, sh.yaw, sh.roll)));
    }
    camera.updateMatrixWorld();
    this._prepareFrame(camera, now);
    if (imp) this._renderImpact(scene, camera, imp, now);
    else {
      r.render(scene, camera);
      this._renderLines(camera, now);
    }
    camera.quaternion.copy(savedQ);
    camera.updateMatrixWorld();
  }

  // ---- internals: hit planning -------------------------------------------

  // index of the first hit after time t (hits are kept sorted by time)
  _after(t) {
    const H = this._hits;
    let lo = 0;
    let hi = H.length;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (H[m].at <= t) lo = m + 1;
      else hi = m;
    }
    return lo;
  }

  _maxStop() {
    const o = this.opts;
    return Math.max(o.hitStop, o.lightHitStop, 4 * o.impactFrame) + 1e-3;
  }

  // Plans are made lazily and incrementally: a hit's plan only depends on the hits in the second
  // before it, so adding a hit at the end plans just that hit, however long the timeline is.
  _ensurePlanned(t) {
    if (t <= this._plannedTo) return;
    const H = this._hits;
    for (let i = this._after(this._plannedTo); i < H.length && H[i].at <= t; i++) this._planOne(i);
    this._plannedTo = t;
  }

  _planOne(i) {
    const o = this.opts;
    const F = o.impactFrame;
    const H = this._hits;
    const h = H[i];
    let phases;
    if (o.reducedFlashes) phases = h.heavy ? ['calm', 'calm'] : ['calm'];
    else if (h.heavy) phases = [['ink', 'invert'], ['ink', 'invert', 'fringe'], ['ink', 'invert', 'ink', 'fringe']][Math.min(2, Math.max(0, o.heavyFrames - 2))];
    else phases = ['ink'];
    const flashStarts = (ph) => ph.map((p, k) => (p === 'ink' || p === 'invert' ? h.at + k * F : null)).filter((x) => x !== null);
    const mine = flashStarts(phases);
    if (mine.length) {
      // Flash budget over every rolling one-second window. A flash frame lasts F, so two flash frames
      // can share a window when their starts are less than 1 s + F apart. Check each window that ends
      // on one of this hit's frames; earlier windows were already checked when their hits were planned.
      const span = 1 + F;
      const all = [];
      for (let j = i - 1; j >= 0 && H[j].at > h.at - span - 4 * F; j--) if (H[j].flashStarts) all.push(...H[j].flashStarts);
      all.push(...mine);
      for (const m of mine) {
        let n = 0;
        for (const f of all) if (f > m - span + 1e-9 && f <= m + 1e-9) n++;
        if (n > o.maxFlashesPerSecond) {
          // over budget: no flash frames. A heavy hit still gets a colour-fringe frame and speed lines,
          // which are not flashes; a light one gets hit-stop and shake only.
          phases = h.heavy ? ['fringe'] : [];
          break;
        }
      }
    }
    h.phases = phases;
    h.flashStarts = flashStarts(phases);
    h.flashes = h.flashStarts.length;
    h.stop = Math.max(h.heavy ? o.hitStop : o.lightHitStop, phases.length * F);
    const end = h.at + phases.length * F;
    h.shake = { start: end, dur: h.heavy ? 0.42 : 0.2, amp: h.heavy ? 1 : 0.35, seed: h.seed };
    h.lines = h.heavy && phases.length && o.speedLines ? { at: end, strength: 0.9, duration: 0.22, mode: 'radial', point: h.point } : null;
  }

  _frozenBetween(a, b) {
    this._ensurePlanned(b);
    const H = this._hits;
    let frozen = 0;
    let end = -Infinity;
    for (let i = this._after(a - this._maxStop()); i < H.length && H[i].at < b; i++) {
      const s0 = Math.max(a, H[i].at, end);
      const s1 = Math.min(b, H[i].at + H[i].stop);
      if (s1 > s0) frozen += s1 - s0;
      end = Math.max(end, Math.min(b, H[i].at + H[i].stop));
    }
    return frozen;
  }

  // Live play: forget hits and events more than 5 s old (scheduled ones stay for video timelines),
  // keeping their total hit-stop so gameTime() stays continuous.
  _prune(now) {
    this._lastPrune = now;
    const cut = now - 5;
    const H = this._hits;
    if (H.length && H[0].at < cut && H.some((h) => !h.scheduled && h.at < cut)) {
      const gone = H.filter((h) => !h.scheduled && h.at < cut);
      let end = -Infinity;
      for (const h of gone) {
        const a = Math.max(h.at, end);
        const b = h.at + h.stop;
        if (b > a) this._prunedFrozen += b - a;
        end = Math.max(end, b);
      }
      this._hits = H.filter((h) => h.scheduled || h.at >= cut);
    }
    this._shakes = this._shakes.filter((e) => e.scheduled || e.start + e.dur >= cut);
    this._lineEvents = this._lineEvents.filter((e) => e.scheduled || e.at + e.duration >= cut);
  }

  _rewind(now) {
    // events that came from live play are re-sent when the game replays; scheduled ones stay
    this._hits = this._hits.filter((h) => h.scheduled || h.at <= now);
    this._plannedTo = Math.min(this._plannedTo, now);
    this._shakes = this._shakes.filter((s) => s.scheduled || s.start <= now);
    this._lineEvents = this._lineEvents.filter((e) => e.scheduled || e.at <= now);
    this._launches = this._launches.filter((l) => l.t0 <= now);
    this.puffs?.rewind(now);
    for (const d of this._decals.filter((d) => !d.scheduled && d.t0 > now)) d.mesh.removeFromParent();
    this._decals = this._decals.filter((d) => d.scheduled || d.t0 <= now);
    for (const t of this._tracks.values()) t.prev.clear();
  }

  // ---- internals: per-frame -----------------------------------------------

  _prepareFrame(camera, now) {
    const key = this._keyLight;
    if (key) {
      _v.copy(key.position).sub(key.target.position).normalize();
      this.shared.uAnimeLightView.value.copy(_v).transformDirection(camera.matrixWorldInverse);
    }
    if (this._sky) {
      this._sky.position.copy(camera.getWorldPosition(_v));
      this._sky.material.uniforms.uTime.value = now;
      const s = 0.9 * (camera.far || 500);
      this._sky.scale.setScalar(s);
    }
    this.shared.uAnimeKeyNorm.value = this._keyNorm();
    this._fxTime.value = now;
  }

  _keyNorm() {
    let sum = 0;
    const lum = (c) => c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722;
    if (this._keyLight) sum += lum(this._keyLight.color) * this._keyLight.intensity;
    else for (const l of this._dirLights || []) if (l.visible) sum += lum(l.color) * l.intensity;
    return sum;
  }

  _trackFrame(now) {
    const gdt = this._gdt;
    const o = this.opts;
    this._trackLine = null;
    for (const t of this._tracks.values()) {
      const obj = t.object;
      if (!obj.parent && obj !== this.scene) continue;
      obj.updateWorldMatrix(true, true);
      const pos = obj.getWorldPosition(new THREE.Vector3());
      if (t.velocity) t.vel.copy(t.velocity());
      else if (t.pos && gdt > 0) t.vel.copy(pos).sub(t.pos).divideScalar(gdt);
      else if (gdt > 0) t.vel.set(0, 0, 0);
      t.pos = pos;
      t.speed = t.vel.length() * o.worldScale;
      if (t.lines && o.speedLines) {
        const s = smooth(t.minSpeed, t.maxSpeed, t.speed);
        if (s > 0.01 && (!this._trackLine || s > this._trackLine.strength)) this._trackLine = { strength: s, pos: pos.clone(), vel: t.vel.clone() };
      }
      if (!(t.smear && o.smear)) continue;
      obj.traverse((m) => {
        if (!m.isMesh || m.userData.animeInternal) return;
        const rec = this._meshes.get(m);
        if (!rec) return;
        let st = t.prev.get(m);
        const u = rec.cel?.userData.animeUniforms;
        const ou = rec.outline?.material.uniforms;
        if (!st) {
          t.prev.set(m, (st = { matrix: m.matrixWorld.clone(), fastAt: -1, fast: false }));
          return;
        }
        let on = false;
        let k = 0;
        if (gdt > 0) {
          const sp = _v.setFromMatrixPosition(m.matrixWorld).distanceTo(_v2.setFromMatrixPosition(st.matrix)) / gdt;
          const fast = sp * o.worldScale > t.smearSpeed;
          if (fast && !st.fast) st.fastAt = now;
          st.fast = fast;
          on = fast && now - st.fastAt < o.smearHold + 1e-6;
          k = Math.min(4, o.smearTime / gdt);
        }
        for (const uu of [u, ou]) {
          if (!uu) continue;
          uu.uAnimeSmearOn.value = on ? 1 : 0;
          uu.uAnimeSmearK.value = k;
          uu.uAnimePrevModel.value.copy(st.matrix);
        }
        if (gdt > 0) st.matrix.copy(m.matrixWorld);
      });
    }
  }

  _launchFrame(now) {
    if (!this.puffs) return;
    const ws = this.opts.worldScale;
    for (const L of this._launches) {
      if (now < L.t0 || L.phase === 'done') continue;
      if (!L.object.parent) {
        L.phase = 'done';
        continue;
      }
      const c = L.object.getWorldPosition(new THREE.Vector3()).add(L.offset);
      if (!L.last) L.last = c.clone();
      const skid = L.phase === 'skid';
      const spacing = (skid ? 0.34 : 0.55) / ws;
      const step = c.distanceTo(L.last);
      const dir = c.clone().sub(L.last);
      if (step > 1e-6) {
        const fwd = dir.clone().normalize();
        L.acc += step;
        while (L.acc >= spacing) {
          L.acc -= spacing;
          const i = L.n++;
          // the trailing edge of the body, where the dust streams off
          const back = c.clone().addScaledVector(dir, -L.acc / step).addScaledVector(fwd, -L.radius * (skid ? 0.3 : 0.5));
          for (let q = 0; q < (skid ? 2 : 1); q++) {
            const s = i * 2 + q;
            const j = new THREE.Vector3(rnd(L.seed, s * 3) - 0.5, rnd(L.seed, s * 3 + 1) - 0.5, rnd(L.seed, s * 3 + 2) - 0.5);
            j.addScaledVector(fwd, -j.dot(fwd));
            const p0 = back.clone().addScaledVector(j, L.radius * (skid ? 0.9 : 0.35));
            const gy = this._groundAt(p0.x, p0.z);
            if (skid) p0.y = gy;
            else p0.y = Math.max(gy + L.radius * 0.1, p0.y - L.size.y * 0.12);
            this.puffs.spawn({
              t0: now,
              life: (skid ? 0.5 : 0.5) + 0.2 * rnd(L.seed, s * 7 + 4),
              p0,
              v: j.clone().multiplyScalar(1.6 / ws).addScaledVector(fwd, -0.8 / ws).setY(skid ? 0.9 / ws : 0.35 / ws),
              drag: 3,
              rise: (skid ? 0.55 : 0.3) / ws,
              size: L.radius * (skid ? 0.09 : 0.1) * (0.6 + 0.8 * rnd(L.seed, s * 7 + 5)),
              seed: rnd(L.seed, s * 7 + 6) * 10,
              spin: 0.8,
              floor: gy,
            });
          }
        }
      }
      L.last.copy(c);
      if (L.phase === 'air' && L.lines && this.opts.speedLines && this._gdt > 0) {
        const v = dir.divideScalar(this._gdt);
        const s = smooth(9, 18, v.length() * ws) * 0.8;
        if (s > 0.01 && (!this._trackLine || s > this._trackLine.strength)) this._trackLine = { strength: s, pos: c.clone(), vel: v };
      }
      if (L.phase === 'air' && now - L.t0 > 3) L.phase = 'done';
      if (skid && now - L.landAt > 0.75) L.phase = 'done';
    }
    this._launches = this._launches.filter((l) => l.phase !== 'done' || now < l.t0);
  }

  _addCrack(p, radius, t0, seed, scheduled) {
    if (!this._crackGeo) {
      this._crackGeo = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    }
    const mat = new THREE.ShaderMaterial({
      vertexShader: CRACK_VERT,
      fragmentShader: CRACK_FRAG,
      uniforms: {
        uAge: { value: 0 },
        uLife: { value: this.opts.crackLife },
        uSeed: { value: (seed % 97) + 0.5 },
        uAnimeInk: this.shared.uAnimeInk,
        uLine: { value: new THREE.Color(0x2a2038) },
        uChip: { value: new THREE.Color(0xfff2d6) },
        uDent: { value: new THREE.Color(0x3b2f4f) },
      },
      transparent: true,
      depthWrite: false,
    });
    // keep the render target's alpha (the ink frame's ground mask) untouched
    mat.blending = THREE.CustomBlending;
    mat.blendSrc = THREE.SrcAlphaFactor;
    mat.blendDst = THREE.OneMinusSrcAlphaFactor;
    mat.blendSrcAlpha = THREE.ZeroFactor;
    mat.blendDstAlpha = THREE.OneFactor;
    const mesh = new THREE.Mesh(this._crackGeo, mat);
    mesh.name = 'anime-crack';
    mesh.position.copy(p);
    // 2 cm up: clear of the floor without a polygon offset, which at grazing angles pulls a decal in
    // front of water and props. Anything standing on the floor (ponds, rims, grass, feet) stays on top.
    mesh.position.y += 0.02 / this.opts.worldScale;
    mesh.scale.setScalar(radius);
    mesh.rotation.y = rnd(seed, 3) * Math.PI * 2;
    mesh.renderOrder = 2;
    mesh.userData.animeInternal = true;
    mesh.raycast = () => {};
    mesh.visible = false;
    this.scene.add(mesh);
    this._added.add(mesh);
    this._decals.push({ mesh, t0, scheduled });
    while (this._decals.length > 6) {
      const d = this._decals.shift();
      d.mesh.material.dispose();
      d.mesh.removeFromParent();
    }
  }

  _decalFrame(now) {
    for (const d of this._decals) {
      const age = now - d.t0;
      d.mesh.visible = age >= 0 && age < this.opts.crackLife;
      d.mesh.material.uniforms.uAge.value = age;
    }
  }

  _groundAt(x, z) {
    return this.opts.groundAt ? this.opts.groundAt(x, z) : this.opts.groundY;
  }

  _renderLines(camera, now) {
    if (!this.opts.speedLines) return;
    let best = null;
    if (this._trackLine) {
      const tl = this._trackLine;
      // Radial or directional is decided in 3D: motion mostly along the view direction (toward or away
      // from the camera, e.g. dashing forward under a follow camera that looks down) bursts radially from
      // the mover; only clearly sideways motion gets streaks along its on-screen direction.
      const fwd = camera.getWorldDirection(_v2);
      const sp = tl.vel.length();
      const along = sp > 1e-6 ? Math.abs(tl.vel.dot(fwd)) / sp : 1;
      const a = tl.pos.clone().project(camera);
      // the sideways part of the motion, projected: its on-screen direction
      const side = tl.vel.clone().addScaledVector(fwd, -tl.vel.dot(fwd));
      const b = tl.pos.clone().addScaledVector(side, 0.05).project(camera);
      const d = new THREE.Vector2(b.x - a.x, b.y - a.y);
      const radial = along > 0.7 || d.lengthSq() < 1e-8;
      best = { strength: tl.strength, mode: radial ? 1 : 0, dir: radial ? new THREE.Vector2(1, 0) : d.normalize(), center: new THREE.Vector2(a.x * 0.5 + 0.5, a.y * 0.5 + 0.5), clear: radial ? 0.24 : 0.2 };
    }
    const H = this._hits;
    const hitLines = [];
    for (let i = this._after(now) - 1; i >= 0 && H[i].at > now - 1.5; i--) if (H[i].lines) hitLines.push(H[i].lines);
    for (const e of [...this._lineEvents, ...hitLines]) {
      const k = now - e.at;
      if (k < 0 || k > e.duration) continue;
      const s = e.strength * (1 - smooth(0.5, 1, k / e.duration));
      if (best && best.strength >= s) continue;
      let center = new THREE.Vector2(0.5, 0.5);
      if (e.point) {
        _v.copy(e.point).project(camera);
        if (_v.z < 1) center.set(_v.x * 0.5 + 0.5, _v.y * 0.5 + 0.5);
      }
      let dir = new THREE.Vector2(1, 0);
      if (e.direction) {
        const a = (e.point || _v2.set(0, 0, 0)).clone().project(camera);
        const b = (e.point || _v2.set(0, 0, 0)).clone().add(e.direction).project(camera);
        dir.set(b.x - a.x, b.y - a.y);
        if (dir.lengthSq() < 1e-10) dir.set(1, 0);
        dir.normalize();
      }
      best = { strength: s, mode: e.mode === 'radial' ? 1 : 0, dir, center, clear: 0.24 };
    }
    if (!best || best.strength < 0.01) return;
    const u = this._linesMat.uniforms;
    this.renderer.getDrawingBufferSize(u.uRes.value);
    u.uStrength.value = Math.min(1, best.strength);
    u.uMode.value = best.mode;
    u.uDir.value.copy(best.dir);
    u.uCenter.value.copy(best.center);
    u.uTime.value = now;
    u.uClear.value = best.clear;
    const r = this.renderer;
    const ac = r.autoClear;
    r.autoClear = false;
    this._linesQuad.visible = true;
    this._impactQuad.visible = false;
    r.render(this._postScene, this._postCam);
    r.autoClear = ac;
  }

  _renderImpact(scene, camera, imp, now) {
    const r = this.renderer;
    const size = r.getDrawingBufferSize(new THREE.Vector2());
    if (!this._rt || this._rt.width !== size.x || this._rt.height !== size.y) {
      this._rt?.dispose();
      this._rt?.depthTexture?.dispose();
      const dt = new THREE.DepthTexture(size.x, size.y);
      dt.type = THREE.UnsignedIntType;
      this._rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: this.opts.quality === 'low' ? 0 : 4, depthTexture: dt });
    }
    const phase = typeof imp.phase === 'number' ? imp.phase : PHASE_ID[imp.phase] || 1;
    const ink = phase === 1 || phase === 2;
    const prevRT = r.getRenderTarget();
    this.shared.uAnimeInk.value = ink ? 1 : 0;
    // ink frames keep whole objects near the hit and drop the rest to paper (never half an object)
    const hidden = ink && imp.point && this.opts.dropDistance > 0 ? this._inkDrop(imp.point) : [];
    r.setRenderTarget(this._rt);
    r.clear();
    r.render(scene, camera);
    for (const o of hidden) o.visible = true;
    this.shared.uAnimeInk.value = 0;
    r.setRenderTarget(prevRT);
    const u = this._impactMat.uniforms;
    u.tColor.value = this._rt.texture;
    u.tDepth.value = this._rt.depthTexture;
    u.uRes.value.copy(size);
    u.uScale.value = size.y / 1080;
    u.uPhase.value = phase;
    const heavy = imp.strength !== 'light';
    u.uHeavy.value = heavy ? 1 : 0;
    u.uNear.value = camera.near;
    u.uFar.value = camera.far;
    u.uOrtho.value = camera.isOrthographicCamera ? 1 : 0;
    u.uSeed.value = ((imp.hit?.seed ?? 5) % 50) + (imp.frame ?? 0) * 3.7;
    if (imp.point) {
      _v.copy(imp.point).project(camera);
      u.uHit.value.set(_v.x * 0.5 + 0.5, _v.y * 0.5 + 0.5);
      _v.copy(imp.point).applyMatrix4(camera.matrixWorldInverse);
      u.uHitDepth.value = Math.max(0.1, -_v.z);
    } else {
      u.uHit.value.set(0.5, 0.5);
      u.uHitDepth.value = 10 / this.opts.worldScale;
    }
    this._linesQuad.visible = false;
    this._impactQuad.visible = true;
    r.render(this._postScene, this._postCam);
  }

  // Objects (whole characters, houses, trees…) farther than dropDistance from the hit are hidden for
  // the ink render. A unit is a character root, else the biggest group around the mesh that is still
  // smaller than inkUnitSize, so a kept object is never cut in half.
  _inkDrop(point) {
    const o = this.opts;
    const maxSize = o.inkUnitSize / o.worldScale;
    const drop = o.dropDistance / o.worldScale;
    const chars = this._characters();
    const boxes = new Map();
    const boxOf = (n) => {
      let b = boxes.get(n);
      if (!b) boxes.set(n, (b = new THREE.Box3().setFromObject(n)));
      return b;
    };
    const units = new Set();
    this.scene.traverseVisible((m) => {
      if (!m.isMesh || m.userData.animeInternal) return;
      const rec = this._meshes.get(m);
      if (rec ? rec.ground : this._isGround(m)) return;
      let unit = null;
      for (let n = m; n && n !== this.scene; n = n.parent) if (chars.includes(n)) unit = n;
      if (!unit) {
        unit = m;
        for (let n = m.parent; n && n !== this.scene; n = n.parent) {
          const b = boxOf(n);
          if (b.isEmpty() || b.getSize(_v).length() > maxSize) break;
          unit = n;
        }
      }
      units.add(unit);
    });
    const hidden = [];
    for (const u of units) {
      const b = boxOf(u);
      if (!b.isEmpty() && b.distanceToPoint(point) > drop && u.visible) {
        u.visible = false;
        hidden.push(u);
      }
    }
    return hidden;
  }

  // ---- internals: setup ---------------------------------------------------

  _setupPost() {
    if (this._postScene) return;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    this._impactMat = new THREE.ShaderMaterial({
      vertexShader: FULL_VERT,
      fragmentShader: IMPACT_FRAG,
      uniforms: {
        tColor: { value: null },
        tDepth: { value: null },
        uRes: { value: new THREE.Vector2(1, 1) },
        uScale: { value: 1 },
        uPhase: { value: 1 },
        uHit: { value: new THREE.Vector2(0.5, 0.5) },
        uHitDepth: { value: 10 },
        uNear: { value: 0.1 },
        uFar: { value: 500 },
        uOrtho: { value: 0 },
        uSeed: { value: 0 },
        uHeavy: { value: 1 },
        uLineWidth: { value: this.opts.inkLineWidth },
        uTone: { value: 0.3 },
        uDark: { value: 0.88 },
      },
      depthTest: false,
      depthWrite: false,
    });
    this._linesMat = new THREE.ShaderMaterial({
      vertexShader: FULL_VERT,
      fragmentShader: LINES_FRAG,
      uniforms: {
        uRes: { value: new THREE.Vector2(1, 1) },
        uStrength: { value: 0 },
        uMode: { value: 0 },
        uDir: { value: new THREE.Vector2(1, 0) },
        uCenter: { value: new THREE.Vector2(0.5, 0.5) },
        uTime: { value: 0 },
        uSeed: { value: 3 },
        uClear: { value: 0.2 },
      },
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    this._impactQuad = new THREE.Mesh(geo, this._impactMat);
    this._linesQuad = new THREE.Mesh(geo, this._linesMat);
    for (const q of [this._impactQuad, this._linesQuad]) q.frustumCulled = false;
    this._postScene = new THREE.Scene();
    this._postScene.add(this._impactQuad, this._linesQuad);
    this._postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  }

  _setupLights() {
    const o = this.opts;
    this._dirLights = [];
    this.scene.traverse((l) => {
      if ((l.isDirectionalLight || l.isSunLight) && !l.userData.animeInternal) this._dirLights.push(l);
    });
    this._keyLight = null;
    if (!o.lights) return;
    const main = this._dirLights.filter((l) => l.visible).sort((a, b) => b.intensity - a.intensity)[0];
    const dir = new THREE.Vector3();
    if (o.sunDirection) dir.fromArray(o.sunDirection);
    else if (main) {
      main.updateWorldMatrix(true, false);
      main.target.updateWorldMatrix(true, false);
      dir.setFromMatrixPosition(main.matrixWorld).sub(_v.setFromMatrixPosition(main.target.matrixWorld));
    } else dir.set(0.5, 1, 0.35);
    dir.normalize();
    for (const l of this._dirLights) {
      this._savedLights.push([l, l.visible]);
      l.visible = false;
    }
    // fit the shadow box to the scene (without huge floors)
    let center = o.shadowCenter ? new THREE.Vector3().fromArray(o.shadowCenter) : null;
    let extent = o.shadowExtent;
    if (!center || !extent) {
      const b = new THREE.Box3();
      this.scene.traverse((m) => {
        if (!m.isMesh || m.userData.animeInternal || this._isGround(m)) return;
        _box.setFromObject(m);
        if (!_box.isEmpty() && _box.getSize(_v).length() < 80 / o.worldScale) b.union(_box);
      });
      if (b.isEmpty()) b.set(new THREE.Vector3(-10, 0, -10), new THREE.Vector3(10, 4, 10));
      center = center || b.getCenter(new THREE.Vector3()).setY(0);
      const s = b.getSize(new THREE.Vector3());
      extent = extent || Math.min(45 / o.worldScale, Math.max(8 / o.worldScale, Math.max(s.x, s.z) * 0.55 + 2 / o.worldScale));
    }
    const key = new THREE.DirectionalLight(o.sunColor, o.sunIntensity);
    key.name = 'anime-key-light';
    key.userData.animeInternal = true;
    key.position.copy(center).addScaledVector(dir, extent * 2.5);
    key.target.position.copy(center);
    const shadows = o.shadows && o.quality !== 'low';
    key.castShadow = shadows;
    if (shadows) {
      const size = o.quality === 'medium' ? Math.min(1024, o.shadowMapSize) : o.shadowMapSize;
      key.shadow.mapSize.set(size, size);
      const c = key.shadow.camera;
      c.left = -extent;
      c.right = extent;
      c.top = extent;
      c.bottom = -extent;
      c.near = 0.5;
      c.far = extent * 6;
      c.updateProjectionMatrix();
      // a soft kernel, cut by the cel threshold, gives smooth hard-edged shadows instead of texel stairs
      key.shadow.bias = -0.0008;
      key.shadow.normalBias = 0.045 / o.worldScale;
      key.shadow.radius = 0;
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFShadowMap;
    }
    this.scene.add(key, key.target);
    key.target.userData.animeInternal = true;
    this._added.add(key);
    this._added.add(key.target);
    this._keyLight = key;
  }

  _teardownLights() {
    for (const [l, vis] of this._savedLights) l.visible = vis;
    this._savedLights = [];
    this._keyLight = null;
  }

  _addSky() {
    const c = this.opts.skyColors;
    const mat = new THREE.ShaderMaterial({
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      uniforms: {
        uZenith: { value: new THREE.Color(c.zenith) },
        uMid: { value: new THREE.Color(c.mid) },
        uHorizon: { value: new THREE.Color(c.horizon) },
        uCloudLit: { value: new THREE.Color(0xffffff) },
        uCloudMid: { value: new THREE.Color(0xf1ecfd) },
        uCloudShade: { value: new THREE.Color(0xc9bdf0) },
        uCloudDeep: { value: new THREE.Color(0xa595dc) },
        uTime: { value: 0 },
        uClouds: { value: this.opts.clouds ? 1 : 0 },
        uSunSide: { value: 1 },
        uSkySeed: { value: 1 },
        uAnimeInk: this.shared.uAnimeInk,
      },
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: false,
    });
    const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), mat);
    sky.name = 'anime-sky';
    sky.renderOrder = -1e6;
    sky.frustumCulled = false;
    sky.userData.animeInternal = true;
    sky.raycast = () => {};
    this.scene.add(sky);
    this._added.add(sky);
    this._sky = sky;
    this.scene.background = null;
  }

  // ---- internals: materials -----------------------------------------------

  _ownUniforms({ gloss = 0, rimMul = 1, inkMask = 1, patches = 0 } = {}) {
    return {
      ...this.shared,
      uAnimeGloss: { value: gloss },
      uAnimeRimMul: { value: rimMul },
      uAnimeInkMask: { value: inkMask },
      uAnimePatches: { value: patches },
      uAnimeSmearOn: { value: 0 },
      uAnimeSmearK: { value: 0 },
      uAnimePrevModel: { value: new THREE.Matrix4() },
    };
  }

  _outlineMaterial(color, maxW, unique = null) {
    const key = `${color.getHexString()}|${maxW.toFixed(4)}|${unique || ''}`;
    let m = this._outlineCache.get(key);
    if (m) return m;
    m = new THREE.ShaderMaterial({
      vertexShader: OUTLINE_VERT,
      fragmentShader: OUTLINE_FRAG,
      uniforms: {
        ...this._outlineShared,
        uOutlineMax: { value: maxW },
        uOutlineColor: { value: color.clone() },
        uAnimeInk: this.shared.uAnimeInk,
        uAnimeHazeColor: this.shared.uAnimeHazeColor,
        uAnimeHaze: this.shared.uAnimeHaze,
        uAnimeSmearOn: { value: 0 },
        uAnimeSmearK: { value: 0 },
        uAnimePrevModel: { value: new THREE.Matrix4() },
      },
      side: THREE.BackSide,
      clipping: true,
    });
    m.name = 'anime-outline';
    this._outlineCache.set(key, m);
    return m;
  }

  _characters() {
    if (this.opts.characters) return this.opts.characters;
    if (this._charCache && this._frame - this._charFrame < 60) return this._charCache;
    const found = [];
    this.scene.traverse((o) => {
      if (!o.name || o.userData.animeInternal || !CHARACTER_RE.test(nameWords(o.name))) return;
      for (let n = o.parent; n; n = n.parent) if (found.includes(n)) return;
      found.push(o);
    });
    this._charCache = found;
    this._charFrame = this._frame;
    return found;
  }

  _isGround(mesh) {
    if (this.opts.ground) return this.opts.ground(mesh);
    if (GROUND_RE.test(nameWords(mesh.name))) return true;
    const g = mesh.geometry;
    if (!g || mesh.isInstancedMesh || mesh.isSkinnedMesh) return false;
    // big flat horizontal pieces near the floor (paths, roads, tiles) count as ground too
    _box.setFromObject(mesh);
    const s = _box.getSize(_v);
    const ws = this.opts.worldScale;
    return s.y < 0.05 * Math.max(s.x, s.z) && s.x * s.z > 25 / ws ** 2 && _box.min.y < this._groundAt(_box.getCenter(_v2).x, _v2.z) + 0.3 / ws;
  }

  _skip(o) {
    if (o.userData.animeInternal || o.userData.animeSkip) return true;
    if (this.opts.skip && this.opts.skip(o)) return true;
    return defaultSkip(o);
  }

  _convertAll() {
    const todo = [];
    this.scene.traverse((o) => {
      if (!o.isMesh || o.userData.animeInternal) return;
      const rec = this._meshes.get(o);
      if (rec) {
        // the game swapped the material: convert the new one
        if (o.material !== rec.celApplied) {
          this._restoreMesh(o, rec, false);
          this._meshes.delete(o);
          if (!this._skip(o)) todo.push(o);
        }
        return;
      }
      if (this._skip(o)) {
        if (!this._effectify(o)) this._tintEffect(o);
        return;
      }
      todo.push(o);
    });
    for (const o of todo) this._convertMesh(o);
  }

  // Effect meshes found by name (fire, explosions, flashes, smoke) that use see-through or unlit
  // materials get a solid cel effect material. The game keeps writing opacity (and colour) to
  // mesh.material, which is now ours: opacity drives the dissolve. The original comes back on disable.
  _effectify(o) {
    const opts = this.opts;
    if (!opts.effects || o.userData.animeInternal || o.userData.animeSkip || (opts.skip && opts.skip(o))) return false;
    const m = o.material;
    if (!m || Array.isArray(m) || m.isShaderMaterial || m.isRawShaderMaterial || m.isPointsMaterial || m.isSpriteMaterial || m.isLineBasicMaterial) return false;
    if (!(m.isMeshBasicMaterial || m.transparent || m.opacity < 0.999)) return false;
    let kind = -1;
    for (let n = o; n && kind < 0; n = n.parent) {
      if (!n.name) continue;
      const words = nameWords(n.name);
      for (const [k, re] of FX_KINDS) if (re.test(words)) {
        kind = k;
        break;
      }
    }
    if (kind < 0) return false;
    const c = FX_COLOURS[kind];
    const fx = new THREE.ShaderMaterial({
      vertexShader: FX_VERT,
      fragmentShader: FX_FRAG,
      uniforms: {
        uKind: { value: kind },
        uOpacity0: { value: Math.max(0.05, m.opacity) },
        uSeed: { value: (hashString(o.uuid) % 1000) * 0.013 },
        uTime: this._fxTime,
        uAnimeInk: this.shared.uAnimeInk,
        uAnimeLightView: this.shared.uAnimeLightView,
        uC0: { value: new THREE.Color(c[0]) },
        uC1: { value: new THREE.Color(c[1]) },
        uC2: { value: new THREE.Color(c[2]) },
        uC3: { value: new THREE.Color(c[3]) },
      },
      side: m.side,
    });
    // the game animates fx.opacity; the shader reads it live
    fx.uniforms.uOpacity = { get value() { return fx.opacity; }, set value(v) {} };
    fx.opacity = m.opacity;
    if (m.color) fx.color = m.color.clone();
    fx.name = 'anime-fx';
    const rec = { material: m, castShadow: o.castShadow, receiveShadow: o.receiveShadow, cel: fx, celKey: null, unique: true, outline: null, ground: false, effect: true };
    o.material = fx;
    rec.celApplied = fx;
    this._meshes.set(o, rec);
    return true;
  }

  // See-through and unlit effects (smoke, fire, flashes) keep their own materials, because the game
  // animates them, but grey placeholders get an anime colour by name, in place (restored on disable).
  _tintEffect(o) {
    const rc = this.opts.recolor;
    if (!rc || o.userData.animeInternal || o.userData.animeSkip || (this.opts.skip && this.opts.skip(o))) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      if (!m || !m.color || this._tinted.has(m) || this._tintChecked.has(m)) continue;
      this._tintChecked.add(m);
      if (m.isShaderMaterial || (rc === 'grey' && !isGreyPlaceholder(m))) continue;
      const g = guessAnimeColour(o, m, this.opts.nameColours, false);
      if (!g) continue;
      this._tinted.set(m, m.color.getHex());
      m.color.setHex(hexOf(g.hex));
    }
  }

  _reconvert(mesh) {
    const rec = this._meshes.get(mesh);
    if (!rec) return;
    this._restoreMesh(mesh, rec);
    this._meshes.delete(mesh);
    this._convertMesh(mesh);
  }

  _collect() {
    if (this._tinted.size > 400) {
      const live = new Set();
      this.scene.traverse((o) => o.material && (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => live.add(m)));
      for (const m of this._tinted.keys()) if (!live.has(m)) this._tinted.delete(m);
    }
    for (const [mesh, rec] of this._meshes) {
      let n = mesh;
      while (n.parent) n = n.parent;
      if (n !== this.scene) {
        this._restoreMesh(mesh, rec);
        this._meshes.delete(mesh);
      }
    }
  }

  _restoreMesh(mesh, rec, restoreMaterial = true) {
    if (restoreMaterial) mesh.material = rec.material;
    mesh.castShadow = rec.castShadow;
    mesh.receiveShadow = rec.receiveShadow;
    if (rec.outline) {
      rec.outline.removeFromParent();
      this._added.delete(rec.outline);
    }
    if (rec.effect) {
      rec.cel?.dispose();
      return;
    }
    if (rec.unique) {
      rec.cel?.dispose();
      rec.outline?.material.dispose();
      this._matCache.delete(rec.celKey);
      this._outlineCache.delete(rec.outlineKey);
    }
  }

  _trackedRoot(mesh) {
    for (const t of this._tracks.values()) if ((t.object === mesh || isAncestor(t.object, mesh)) && t.smear) return t.object;
    return null;
  }

  _glossFor(mesh, character, hint) {
    const g = this.opts.gloss;
    if (typeof g === 'function') return Number(g(mesh)) || 0;
    if (g === false) return 0;
    if (hint !== undefined) return hint;
    const type = mesh.geometry?.type || '';
    const words = nameWords(mesh.name);
    const round = /Sphere|Capsule|Lathe|Torus/.test(type) || GLOSS_NAME_RE.test(words);
    if (!round || NO_GLOSS_RE.test(words)) return 0;
    if (g === true) return 0.85;
    return character ? 0.85 : 0;
  }

  _convertMesh(mesh) {
    const o = this.opts;
    const orig = mesh.material;
    const origMat = Array.isArray(orig) ? orig[0] : orig;
    const ground = this._isGround(mesh);
    const chars = this._characters();
    const character = chars.some((c) => c === mesh || isAncestor(c, mesh));
    // colour
    let hex = o.colorFor ? o.colorFor(mesh, origMat) : null;
    let hint = {};
    if (hex === null || hex === undefined) {
      if (o.recolor === 'all' || (o.recolor === 'grey' && isGreyPlaceholder(origMat))) {
        hint = guessAnimeColour(mesh, origMat, o.nameColours);
        hex = hint.hex;
      }
    }
    let color;
    if (hex !== null && hex !== undefined) color = new THREE.Color(hexOf(hex));
    else {
      color = origMat.color ? origMat.color.clone() : new THREE.Color(1, 1, 1);
      if (o.saturation !== 1 && !origMat.map) {
        const hsl = srgbHSL(color);
        color.setHSL(hsl.h, Math.min(1, hsl.s * o.saturation), hsl.l, THREE.SRGBColorSpace);
      }
    }
    const gloss = ground ? 0 : this._glossFor(mesh, character, hint.gloss);
    const tracked = this._trackedRoot(mesh);
    const unique = !!(tracked && o.smear && !mesh.isInstancedMesh);
    // ink frames: objects 1, floors 0.5 (keep their cast shadows), ground cover like grass 0.15 (paper), sky 0
    const inkMask = ground ? (mesh.isInstancedMesh ? 0.15 : 0.5) : 1;
    const sig = [
      origMat.type,
      color.getHexString(),
      origMat.map?.uuid,
      origMat.normalMap?.uuid,
      origMat.emissive?.getHexString(),
      origMat.emissiveMap?.uuid,
      origMat.side,
      origMat.vertexColors,
      origMat.flatShading,
      origMat.alphaTest,
      gloss,
      hint.glow || 0,
      inkMask,
      character ? 1 : 0,
      unique ? mesh.uuid : '',
    ].join('|');
    let cel = this._matCache.get(sig);
    if (!cel) {
      cel = new THREE.MeshStandardMaterial({
        color,
        map: origMat.map || null,
        alphaMap: origMat.alphaMap || null,
        alphaTest: origMat.alphaTest || 0,
        normalMap: origMat.normalMap || null,
        side: origMat.side ?? THREE.FrontSide,
        vertexColors: !!origMat.vertexColors,
        flatShading: !!origMat.flatShading,
        emissive: origMat.emissive ? origMat.emissive.clone() : new THREE.Color(0),
        emissiveMap: origMat.emissiveMap || null,
        emissiveIntensity: origMat.emissiveIntensity ?? 1,
        roughness: 1,
        metalness: 0,
        fog: origMat.fog ?? true,
      });
      if (origMat.normalScale && cel.normalScale) cel.normalScale.copy(origMat.normalScale);
      if (hint.glow) cel.emissive.copy(color).multiplyScalar(hint.glow);
      cel.name = 'anime-cel';
      const patches = ground && !mesh.isInstancedMesh && o.groundPatches ? 0.11 * o.worldScale : 0;
      patchCel(cel, this._ownUniforms({ gloss, rimMul: character ? 1.25 : 1, inkMask, patches }));
      this._matCache.set(sig, cel);
    }
    const rec = { material: orig, castShadow: mesh.castShadow, receiveShadow: mesh.receiveShadow, cel, celKey: sig, unique, outline: null, ground };
    const applied = Array.isArray(orig) ? orig.map(() => cel) : cel;
    mesh.material = applied;
    rec.celApplied = applied;
    if (this._keyLight?.castShadow) {
      mesh.castShadow = !ground && !(mesh.isInstancedMesh && mesh.count > 64);
      mesh.receiveShadow = true;
    }
    // outline
    const bigInstanced = mesh.isInstancedMesh && mesh.count > 64;
    const g = mesh.geometry;
    if (!g.boundingSphere) g.computeBoundingSphere();
    const flat = (() => {
      if (!g.boundingBox) g.computeBoundingBox();
      const s = g.boundingBox.getSize(_v);
      return Math.min(s.x, s.y, s.z) < 1e-4 * Math.max(s.x, s.y, s.z, 1e-6);
    })();
    const smallLow = o.quality === 'low' && g.boundingSphere.radius * mesh.getWorldScale(_v2).x * o.worldScale < 0.3;
    if (o.outline && !ground && !flat && !smallLow && (!bigInstanced || o.outlineInstanced) && g.attributes.position) {
      smoothNormals(g);
      const ws = mesh.getWorldScale(_v2);
      const r = g.boundingSphere.radius * Math.max(ws.x, ws.y, ws.z);
      const maxW = Math.min(o.outlineMax / o.worldScale, Math.max(o.outlineMin / o.worldScale, r * 0.11)) * (character ? 1.15 : 1);
      // a dark tint of the colour, pulled toward a neutral ink violet the more saturated the colour is,
      // so a red dragon gets near-black lines instead of dark red ones that vanish on its body
      const lc = color.clone().convertLinearToSRGB();
      const sat = lc.getHSL({}).s;
      const tint = new THREE.Color(lc.r * 0.24 + 0.05, lc.g * 0.2 + 0.03, lc.b * 0.26 + 0.08);
      const ink = new THREE.Color(0.11, 0.08, 0.16);
      const oc = o.outlineColor !== null ? new THREE.Color(hexOf(o.outlineColor)) : new THREE.Color().setRGB(...tint.lerp(ink, 0.35 + 0.5 * sat).toArray(), THREE.SRGBColorSpace);
      const okey = unique ? mesh.uuid : null;
      const om = this._outlineMaterial(oc, maxW, okey);
      let line;
      if (mesh.isSkinnedMesh) {
        line = new THREE.SkinnedMesh(g, om);
        line.bind(mesh.skeleton, mesh.bindMatrix);
        line.bindMode = mesh.bindMode;
      } else if (mesh.isInstancedMesh) {
        line = new THREE.InstancedMesh(g, om, mesh.count);
        line.instanceMatrix = mesh.instanceMatrix;
        line.onBeforeRender = () => (line.count = mesh.count);
      } else line = new THREE.Mesh(g, om);
      if (mesh.morphTargetInfluences) {
        line.morphTargetInfluences = mesh.morphTargetInfluences;
        line.morphTargetDictionary = mesh.morphTargetDictionary;
      }
      line.name = 'anime-outline';
      line.userData.animeInternal = true;
      line.castShadow = false;
      line.receiveShadow = false;
      line.frustumCulled = mesh.frustumCulled;
      line.raycast = () => {};
      mesh.add(line);
      this._added.add(line);
      rec.outline = line;
      rec.outlineKey = `${oc.getHexString()}|${maxW.toFixed(4)}|${okey || ''}`;
    }
    if (unique) smoothNormals(g);
    this._meshes.set(mesh, rec);
    return cel;
  }
}

export default AnimeImpact;
