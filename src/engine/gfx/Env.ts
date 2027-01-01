// The light and air every shader in the world shares: sun / moon key light, sky
// fill, torch colours, sky gradient, fog and mist, sun shadows and the little
// light volume around the player. The uniform objects are singletons (one world
// is rendered at a time): Renderer writes them once a frame and the terrain,
// water, sky, particle and (patched) Lambert shaders all read the same ones.

import * as THREE from 'three';
import { BEAT, PODS, RINGS } from '../nether/breath';
import { PET_GLOW } from '../pets/glow';
import { INK_U } from '../../rifts/ink/wash';

type U<T> = { value: T };

/** Make a uniform value survive THREE's per-material uniform cloning by
 *  reference, so built-in materials see the shared value. */
function share<T extends object>(v: T): T {
  (v as unknown as { clone: () => T }).clone = () => v;
  return v;
}
const col = (r = 0, g = 0, b = 0): U<THREE.Color> => ({ value: share(new THREE.Color(r, g, b)) });
const v3 = (x = 0, y = 0, z = 0): U<THREE.Vector3> => ({ value: share(new THREE.Vector3(x, y, z)) });
const v4 = (x = 0, y = 0, z = 0, w = 0): U<THREE.Vector4> => ({ value: share(new THREE.Vector4(x, y, z, w)) });

/** 1x1 white "always lit" depth map, bound while shadows are off. */
function emptyShadow(): THREE.DepthTexture {
  const t = new THREE.DepthTexture(1, 1);
  t.compareFunction = THREE.LessEqualCompare;
  return t;
}
function emptyVolume(): THREE.Data3DTexture {
  const t = new THREE.Data3DTexture(new Uint8Array([255, 0, 0, 255]), 1, 1, 1);
  t.needsUpdate = true;
  return t;
}

export const ENV = {
  // --- sky -------------------------------------------------------------------
  uZenith: col(), uHorizon: col(),
  /** the sky's tones, overhead to horizon (gfx/Palette) */
  uRamp: { value: share(Array.from({ length: 8 }, () => new THREE.Color())) } as U<THREE.Color[]>,
  /** tones the far side lags, tones gained round the sun, land haze warmed by the sun, glow in the air */
  uRampP: v4(0, 0, 0, 0),
  uFarLand: col(0.5, 0.6, 0.6), uFarSea: col(0.5, 0.6, 0.6),
  uSunDir: v3(1, 0, 0),
  uGlow: col(1, 0.4, 0.15),   // near the low sun
  uMistCol: col(0.7, 0.75, 0.8),
  uFlatCol: col(), uFlatTop: col(), uFlatLow: col(), // under water / Nether: middle, up, down
  /** sun glow, flat (1 = no sky), mist on the horizon, dusk band */
  uSkyP: v4(),
  // --- fog -------------------------------------------------------------------
  /** near, far, vertical weight, haze (how much the middle distance pales) */
  uFogP: v4(66, 120, 0.4, 0.3),
  /** ground mist: density, base height, falloff height; and how deep in a cave the eye is */
  uMist: v4(0, 64, 8, 0),
  // --- light -----------------------------------------------------------------
  uKeyDir: v3(0, 1, 0),       // toward the sun or the moon, whichever lights the world
  uKeyCol: col(1, 1, 1),
  uFillHigh: col(0.4, 0.45, 0.6), // sky light on faces turned up / down
  uFillLow: col(0.3, 0.3, 0.3),
  uSkyLight: col(1, 1, 1),    // all of the sky's light together (water, sprites)
  uTorchCol: col(1, 0.78, 0.5),
  uSoulCol: col(0.42, 0.86, 1),
  uAmbient: col(0.03, 0.03, 0.04),
  uPetGlow: PET_GLOW as U<THREE.Vector4>, // (pets/glow.ts)
  uPods: PODS as unknown as U<THREE.Vector4[]>, // (nether/breath.ts)
  uBeat: BEAT,
  uRings: RINGS as unknown as U<THREE.Vector4[]>,
  uNetherGlow: v4(),
  /** daylight 0..1, wetness, emissive boost, translucency */
  uLightP: v4(1, 0, 0.3, 0.5),
  // --- sun shadows -----------------------------------------------------------
  uShMap: { value: share(emptyShadow()) } as U<THREE.Texture>,
  uShMat: { value: share(new THREE.Matrix4()) } as U<THREE.Matrix4>,
  uShEnt: { value: share(emptyShadow()) } as U<THREE.Texture>,
  uShEntMat: { value: share(new THREE.Matrix4()) } as U<THREE.Matrix4>,
  /** strength, terrain radius, creature radius, normal offset */
  uShP: v4(0, 64, 24, 0.08),
  /** 1 / map size: terrain, creatures */
  uShT: v4(1 / 2048, 1 / 1024, 0, 0),
  // --- light volume (sky, block light, soul share around the camera) ----------
  uVol: { value: share(emptyVolume()) } as U<THREE.Texture>,
  /** colour of the block light, cell for cell (uVolDim.w = 1 when kept) */
  uVolCol: { value: share(emptyVolume()) } as U<THREE.Texture>,
  uVolOrg: v4(0, 0, 0, 0),    // corner of the volume in world space, w = 1 when filled
  uVolDim: v4(1, 1, 1, 0),
  /** the cast over everything while the eye is in a liquid */
  uTintMul: col(1, 1, 1),
  /** where on the screen colour is gone: the middle (pixels from below), as far as, and but for so much in the middle; z = 0: nowhere */
  uStill: v4(),
  ...INK_U, // the painted scroll (rifts/ink)
};

/** Point a shared texture uniform somewhere else (keeps the by-reference trick). */
export function bindShared(u: U<THREE.Texture>, t: THREE.Texture): void { u.value = share(t); }

/** Sky colour in a direction. The dome, the fog on everything and the water's
 *  mirror all call it, so far terrain dissolves into exactly the sky behind it. */
export const SKY_GLSL = /* glsl */ `
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uRamp[8];
uniform vec4 uRampP;
uniform vec3 uSunDir;
uniform vec3 uGlow;
uniform vec3 uMistCol;
uniform vec3 uFlatCol;
uniform vec3 uFlatTop;
uniform vec3 uFlatLow;
uniform vec4 uSkyP;
// which of the eight tones (0 overhead .. 7 on the horizon) a direction has
float skyTone(vec3 d) {
  float q = 1.0 - clamp(d.y * 1.18, 0.0, 1.0);
  float side = 0.5 + 0.5 * dot(d.xz, uSunDir.xz) * inversesqrt(max(dot(d.xz, d.xz) * dot(uSunDir.xz, uSunDir.xz), 1e-6));
  float s = max(dot(d, uSunDir), 0.0), s2 = s * s, s8 = s2 * s2 * s2 * s2;
  return clamp(7.0 * q * sqrt(q) - uRampP.x * (1.0 - side) + uRampP.y * s8 * s8, 0.0, 7.0);
}
// the light the air throws about round the sun: wide and faint, then closer and brighter,
// spread out along the horizon where there is more air to look through
vec3 sunGlow(vec3 c, vec3 d) {
  float s = max(dot(d, uSunDir), 0.0), s2 = s * s, s4 = s2 * s2, s8 = s4 * s4, s32 = s8 * s8 * s8 * s8;
  return mix(c, uGlow, min(uRampP.w * (s2 * 0.1 + s4 * 0.16 + s8 * 0.34 + s32 * 0.4) * (1.0 - 0.6 * clamp(d.y * 1.4, 0.0, 1.0)), 0.9));
}
vec3 skyColor(vec3 d) {
  if (uSkyP.y > 0.999) return mix(uFlatCol, d.y > 0.0 ? uFlatTop : uFlatLow, smoothstep(0.0, 0.95, abs(d.y)));
  float t = skyTone(d), k = min(floor(t), 6.0);
  vec3 c = sunGlow(mix(uRamp[int(k)], uRamp[int(k) + 1], t - k), d);
  c = mix(c, uMistCol, uSkyP.z * (1.0 - smoothstep(0.0, 0.32, d.y)));
  if (uSkyP.y > 0.0) c = mix(c, mix(uFlatCol, d.y > 0.0 ? uFlatTop : uFlatLow, smoothstep(0.0, 0.95, abs(d.y))), uSkyP.y);
  return c;
}
// what the land (or the sea) turns into with distance: pale air along the horizon,
// clearing upward into the tone of the far hills, lit through from the sun's side
vec3 farColor(vec3 d, vec3 tone) {
  if (uSkyP.y > 0.0) return skyColor(d);
  float k = d.y > 0.0 ? min(d.y * 2.8, 1.0) : min(-d.y * 2.2, 1.0);
  vec3 c = mix(mix(tone, uRamp[6], 0.32), tone, k * (2.0 - k));
  float s = max(dot(d, uSunDir), 0.0), s2 = s * s;
  c = mix(c, uRamp[6], uRampP.z * s2 * s2 * (1.0 - 0.5 * k));
  return mix(mix(c, sunGlow(c, d), 0.6), uMistCol, uSkyP.z * 0.8);
}
`;

/** Distance haze + the far wall + ground mist: rgb = sky behind, a = amount. */
export const FOG_GLSL = /* glsl */ `
uniform vec4 uFogP;
uniform vec4 uMist;
uniform vec3 uFarLand;
uniform vec3 uFarSea;
vec4 fogOf(vec3 wp, vec3 tone) {
  vec3 toV = wp - cameraPosition;
  // cylindrical (chunks stream in a circle); height counts a little in air so
  // the ground stays in view from high up
  float dist = max(length(toV.xz), abs(toV.y) * uFogP.z);
  float t = min(dist / uFogP.y, 1.0);
  float a = mix(uFogP.w * t * t, 1.0, smoothstep(uFogP.x, uFogP.y, dist));
  if (uMist.x > 0.0) {
    float m = uMist.x * exp(-max(wp.y - uMist.y, 0.0) / uMist.z) * (1.0 - exp(-dist * 0.028));
    a = 1.0 - (1.0 - a) * (1.0 - m);
  }
  if (a <= 0.002) return vec4(0.0);
  if (uSkyP.y <= 0.0) a *= 0.9; // (in the open even the furthest keeps a little of its own light and shade)
  vec3 c = farColor(toV / max(length(toV), 0.001), tone);
  return vec4(mix(c, vec3(0.012, 0.011, 0.014), uMist.w), a); // deep in a cave the distance is dark
}
vec4 envFog(vec3 wp) { return fogOf(wp, uFarLand); }
`;

/** Soft shoulder for the direct (no post) path: identity up to 0.7, then rolls
 *  off instead of clipping. The post chain applies the same curve at the end. */
/** Where time stands still there is no colour, but right round whoever stopped it. */
export const STILL_GLSL = /* glsl */ `
uniform vec4 uStill;
vec3 still(vec3 c) {
  if (uStill.z <= 0.0) return c;
  float d = distance(gl_FragCoord.xy, uStill.xy), g = dot(c, vec3(0.3, 0.59, 0.11));
  return mix(c, vec3(0.9, 0.97, 1.06) * g, 0.92 * step(d, uStill.z) * step(uStill.w, d));
}
`;
export const TONE_GLSL = /* glsl */ `
${STILL_GLSL}
vec3 shoulder(vec3 c) {
  c = still(c);
#ifndef POST
  c *= 0.98;
#endif
  vec3 x = max(c - 0.7, 0.0);
  return min(c, 0.7) + x / (1.0 + x * 3.3333);
}
`;

/** Shadow lookups. SHADOWS = 1: four taps (3x3 texels), 2: nine taps (5x5 tent). */
export const SHADOW_GLSL = /* glsl */ `
uniform vec4 uShP;
#ifdef SHADOWS
uniform highp sampler2DShadow uShMap;
uniform highp sampler2DShadow uShEnt;
uniform vec4 uShT;
float shTap(sampler2DShadow m, vec2 uv, float z) { return textureLod(m, vec3(uv, z), 0.0); } // (read inside branches: no derivatives)
#ifdef LITE
// phones: one lookup, which the GPU blends over four texels by itself
float shSoft4(sampler2DShadow m, vec3 p, float t) { return textureLod(m, p, 0.0); }
#else
float shSoft4(sampler2DShadow m, vec3 p, float t) {
  vec2 q = p.xy / t + 0.5, f = fract(q), b = (floor(q) - 0.5) * t;
  vec2 w0 = 3.0 - 2.0 * f, w1 = 1.0 + 2.0 * f; // 3x3 tent as four bilinear taps
  vec2 o0 = ((2.0 - f) / w0 - 1.0) * t, o1 = (f / w1 + 1.0) * t;
  return (w0.x * w0.y * shTap(m, b + o0, p.z) + w1.x * w0.y * shTap(m, b + vec2(o1.x, o0.y), p.z)
    + w0.x * w1.y * shTap(m, b + vec2(o0.x, o1.y), p.z) + w1.x * w1.y * shTap(m, b + o1, p.z)) / 16.0;
}
#endif
#if SHADOWS > 1 && !defined(LITE)
float shSoft9(sampler2DShadow m, vec3 p, float t) {
  vec2 q = p.xy / t + 0.5, f = fract(q), b = (floor(q) - 0.5) * t;
  vec3 wu = vec3(4.0 - 3.0 * f.x, 7.0, 1.0 + 3.0 * f.x), wv = vec3(4.0 - 3.0 * f.y, 7.0, 1.0 + 3.0 * f.y);
  vec3 u = vec3((3.0 - 2.0 * f.x) / wu.x - 2.0, (3.0 + f.x) / 7.0, f.x / wu.z + 2.0) * t;
  vec3 v = vec3((3.0 - 2.0 * f.y) / wv.x - 2.0, (3.0 + f.y) / 7.0, f.y / wv.z + 2.0) * t;
  float s = wu.x * wv.x * shTap(m, b + vec2(u.x, v.x), p.z) + wu.y * wv.x * shTap(m, b + vec2(u.y, v.x), p.z)
    + wu.z * wv.x * shTap(m, b + vec2(u.z, v.x), p.z);
  s += wu.x * wv.y * shTap(m, b + vec2(u.x, v.y), p.z) + wu.y * wv.y * shTap(m, b + vec2(u.y, v.y), p.z)
    + wu.z * wv.y * shTap(m, b + vec2(u.z, v.y), p.z);
  s += wu.x * wv.z * shTap(m, b + vec2(u.x, v.z), p.z) + wu.y * wv.z * shTap(m, b + vec2(u.y, v.z), p.z)
    + wu.z * wv.z * shTap(m, b + vec2(u.z, v.z), p.z);
  return s / 144.0;
}
#define SH_SOFT shSoft9
#else
#define SH_SOFT shSoft4
#endif
/** 1 inside the shadowed circle, easing to 0 at its rim */
float shRange(float d) { return uShP.x * (1.0 - smoothstep(uShP.y * 0.72, uShP.y * 0.92, d)); }
#endif
`;

/** Read the light volume at a world position: sky, block light, soul share. */
export const VOLUME_GLSL = /* glsl */ `
uniform highp sampler3D uVol;
uniform vec4 uVolOrg;
uniform vec4 uVolDim;
vec3 volLight(vec3 wp) {
  if (uVolOrg.w < 0.5) return vec3(1.0, 0.0, 0.0);
  vec3 q = (wp - uVolOrg.xyz) / uVolDim.xyz;
  vec3 e = abs(q - 0.5) * 2.0;
  float out0 = smoothstep(0.9, 1.0, max(e.x, max(e.y, e.z)));
  return mix(textureLod(uVol, clamp(q.yxz, 0.0, 1.0), 0.0).rgb, vec3(1.0, 0.0, 0.0), out0);
}
`;

/** What colour the block light has at a place: `warm` (by torch and soul share)
 *  unless the volume knows better. Needs VOLUME_GLSL before it. */
export const TINT_GLSL = /* glsl */ `
uniform highp sampler3D uVolCol;
vec3 blockColor(vec3 wp, vec3 warm) {
  if (uVolDim.w < 0.5 || uVolOrg.w < 0.5) return warm;
  vec3 q = (wp - uVolOrg.xyz) / uVolDim.xyz;
  vec3 e = abs(q - 0.5) * 2.0;
  float inside = 1.0 - smoothstep(0.8, 0.98, max(e.x, max(e.y, e.z)));
  if (inside <= 0.0) return warm;
  vec3 c = textureLod(uVolCol, q.yxz, 0.0).rgb;
  return mix(warm, c * max(uTorchCol.r, uSoulCol.b) , inside);
}
`;

export const LIGHT_UNIFORMS_GLSL = /* glsl */ `
uniform vec3 uKeyDir;
uniform vec3 uKeyCol;
uniform vec3 uFillHigh;
uniform vec3 uFillLow;
uniform vec3 uTorchCol;
uniform vec3 uSoulCol;
uniform vec3 uAmbient;
uniform vec4 uNetherGlow;
uniform vec4 uLightP;
`;
