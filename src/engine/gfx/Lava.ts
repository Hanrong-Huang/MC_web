// What makes lava move: a current that carries plates of crust along, plates
// that part and close, and a long slow heave of the surface. The Nether's sea
// (nether/SeaMesh.ts) and ordinary lava blocks (gfx/TerrainShader.ts) draw it
// from here. Everything that sets its mood is a number or a colour in `lava`.

import * as THREE from 'three';
import { reducedMotion } from '../ease';

/** blocks from one change of the drawn phase to the next (two take turns, so no plate is stretched far) */
const RUN = 13;
/** the picture of the plates: this many dots square, over this many blocks */
const DOTS = 256, WIDE = 32;

export const lava = {
  /** 0 the slack of the tide .. 1 the tide on the move: faster, and hotter in the cracks */
  stir: 0,
  /** how evenly it breathes: 1 everywhere at once, like someone asleep; 0 ragged, each part by itself */
  even: 0.65,
  /** blocks per second at slack, and what the moving tide adds */
  pace: 0.55, more: 0.8,
  /** blocks from the lowest to the highest the heave goes */
  deep: 0.34,
  /** how fast it breathes: radians per second at slack */
  breath: 0.62,
};

/** a phone reads what is molten once, not once for each of the two pictures (it only shows in the cracks) */
export const LAVA_LITE = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

const U = {
  uLavaRaft: { value: null as THREE.Texture | null },
  /** how far it has run (in RUNs), its clock, evenness, depth of the heave */
  uLavaRun: { value: new THREE.Vector4(0, 0, 0.65, 0) },
  /** colours: over the molten part, of the crust, added all over it, light in the cracks (w: how much) */
  uLavaHot: { value: new THREE.Vector4(1, 1, 1, 0) },
  uLavaCrust: { value: new THREE.Vector3(0.2, 0.05, 0.022) },
  uLavaDark: { value: new THREE.Vector3(0.03, 0.012, 0.014) },
  uLavaCrack: { value: new THREE.Vector4(1, 0.5, 0.12, 0.3) },
};
export const LAVA_UNIFORMS = U;

let run = 0, clock = 0, speed = 0.55;
/** One frame of the game (it stands still with it). */
export function flowLava(dt: number): void {
  if (!U.uLavaRaft.value) U.uLavaRaft.value = plates();
  const calm = reducedMotion();
  speed += ((lava.pace + lava.more * lava.stir) * (calm ? 0.35 : 1) - speed) * Math.min(1, dt * 0.5);
  run = (run + dt * speed / RUN) % 4096;
  clock = (clock + dt * lava.breath * (1 + 0.5 * lava.stir)) % 6283.185307;
  U.uLavaRun.value.set(run, clock, lava.even, calm ? 0 : lava.deep);
  U.uLavaHot.value.w = lava.stir;
}

/** How far the surface stands above or below its level at a spot: what the shader
 *  draws, for whoever has feet on it. Never more than a finger over the level. */
export function heave(x: number, z: number): number {
  const { y: t, z: even, w: deep } = U.uLavaRun.value;
  return deep ? shape(x, z, t, even) * deep : 0;
}
function shape(x: number, z: number, t: number, even: number): number {
  const s = Math.sin, together = s(t + x * 0.02 + z * 0.014);
  const apart = s(t * 1.7 + x * 0.11 - z * 0.07 + 2 * s(z * 0.05 + t * 0.31)) * (0.5 + 0.5 * s(t * 0.37 + x * 0.03 - z * 0.04));
  const roll = s(t * 1.15 - x * 0.1 + z * 0.065);
  return ((apart + (together - apart) * even) * 0.68 + roll * 0.32) * 0.42 - 0.42;
}

/** The same in a vertex shader: heave(x, z). */
export const HEAVE_GLSL = /* glsl */ `
uniform vec4 uLavaRun;
float heave(vec2 p) {
  float t = uLavaRun.y;
  float together = sin(t + p.x * 0.02 + p.y * 0.014);
  float apart = sin(t * 1.7 + p.x * 0.11 - p.y * 0.07 + 2.0 * sin(p.y * 0.05 + t * 0.31)) * (0.5 + 0.5 * sin(t * 0.37 + p.x * 0.03 - p.y * 0.04));
  float roll = sin(t * 1.15 - p.x * 0.1 + p.y * 0.065);
  return (mix(apart, together, uLavaRun.z) * 0.68 + roll * 0.32) * 0.42 - 0.42;
}`;

/** lavaSkin(p, v, own, cool, hot0, hot1): the surface at p (blocks), carried along v
 *  (length 0..1); `own` puts neighbouring parts out of step, `cool` 0..1 is how much of it has
 *  a crust. The molten colour is read by the caller, at the two places lavaAt() gives. */
export const LAVA_GLSL = /* glsl */ `
#ifndef HEAVE
uniform vec4 uLavaRun;
#endif
uniform sampler2D uLavaRaft;
uniform vec4 uLavaHot;
uniform vec3 uLavaCrust;
uniform vec3 uLavaDark;
uniform vec4 uLavaCrack;
// the two pictures that take turns: where each is read (xy, zw) and how much the second counts
vec4 lavaAt(vec2 p, vec2 v, float own, out float second) {
  float a = uLavaRun.x + own, f0 = fract(a), f1 = fract(a + 0.5);
  second = abs(1.0 - 2.0 * f0);
  vec2 j = vec2(floor(a) * 0.37, floor(a + 0.5) * 0.61);
  return vec4(p - v * (f0 - 0.5) * ${RUN.toFixed(1)} + fract(j.x) * vec2(17.0, 29.0), p - v * (f1 - 0.5) * ${RUN.toFixed(1)} + fract(j.y) * vec2(23.0, 11.0) + 13.0);
}
vec3 lavaSkin(vec4 at, float second, float cool, vec3 hot, vec2 gx, vec2 gy) {
  const float k = ${(1 / WIDE).toFixed(6)};
  vec3 r0 = textureGrad(uLavaRaft, at.xy * k, gx * k, gy * k).rgb, r1 = textureGrad(uLavaRaft, at.zw * k, gx * k, gy * k).rgb;
  // new cracks run through a plate before its old ones heal: nothing fades through, and it is never shut all over
  float d = min(r0.r + 0.7 * smoothstep(0.42, 1.0, second), r1.r + 0.7 * smoothstep(0.42, 1.0, 1.0 - second));
  float tone = mix(r0.g, r1.g, smoothstep(0.3, 0.7, second)), fine = mix(r0.b, r1.b, second);
  float gap = mix(0.62, 0.1, cool) + 0.05 * uLavaHot.w;
  float crust = smoothstep(gap, gap + 0.09, d);
  float rim = crust * (1.0 - smoothstep(gap + 0.09, gap + 0.3, d));
  hot *= uLavaHot.rgb;
  vec3 c = hot * (0.94 + 0.16 * (1.0 - crust) + 0.12 * uLavaHot.w);
  vec3 skin = uLavaCrust * (0.55 + 0.75 * tone) * (0.45 + 1.1 * hot.g) + uLavaDark;
  skin += uLavaCrack.rgb * (0.10 * rim + 0.10 * smoothstep(0.72, 0.95, fine)) * (1.0 + uLavaHot.w);
  c = mix(c, skin, crust);
  // the light that stands in a crack
  float seam = (1.0 - smoothstep(0.0, gap * 0.8 + 0.04, d)) * smoothstep(0.05, 0.5, cool);
  return c + uLavaCrack.rgb * seam * (uLavaCrack.w + 0.3 * uLavaHot.w);
}`;

/** Plates of crust as a picture that repeats: how far from the nearest crack (r),
 *  each plate's own tone (g), fine cracks in it (b). Dots, not smooth: it is
 *  looked at from close by. */
function plates(): THREE.DataTexture {
  const N = DOTS, d = new Uint8Array(N * N * 4), big = cells(9, 11), small = cells(23, 5);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = (y * N + x) * 4, u = x / N, v = y / N, wob = 0.012 * Math.sin((u * 5 + v * 3) * 6.2832) + 0.008 * Math.sin((v * 9 - u * 4) * 6.2832);
    const [a, id] = big(u + wob, v - wob), [b] = small(u, v);
    d[i] = Math.min(255, a * 300); d[i + 1] = id * 255; d[i + 2] = Math.max(0, 255 - b * 900); d[i + 3] = 255;
  }
  const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}
/** n by n uneven cells on a unit square that repeats: distance to the nearest border (in cells), and a number of its own. */
function cells(n: number, seed: number): (u: number, v: number) => [number, number] {
  let s = seed * 7919;
  const rnd = (): number => { s = (Math.imul(s, 48271) >>> 0) % 2147483647; return s / 2147483647; };
  const px: number[] = [], py: number[] = [], id: number[] = [];
  for (let i = 0; i < n * n; i++) { px.push(0.12 + rnd() * 0.76); py.push(0.12 + rnd() * 0.76); id.push(rnd()); }
  return (u, v) => {
    const X = (u - Math.floor(u)) * n, Y = (v - Math.floor(v)) * n, cx = Math.floor(X), cy = Math.floor(Y);
    let a = 9, b = 9, who = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const k = ((cy + j + n) % n) * n + (cx + i + n) % n, d = Math.hypot(cx + i + px[k] - X, cy + j + py[k] - Y);
      if (d < a) { b = a; a = d; who = id[k]; } else if (d < b) b = d;
    }
    return [b - a, who];
  };
}
