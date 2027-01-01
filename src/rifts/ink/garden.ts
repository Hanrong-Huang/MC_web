// Water with fish in it, and the few things of a garden that stand by it. A
// pool is painted the way the scroll paints everything, looked down on from the
// path: clear over dark slabs at your feet, broken up into paper-white ripples
// farther out. The fish are boneless (no outline, colour laid straight down),
// all of them one draw, and every bend of them is made in the vertex shader.

import * as THREE from 'three';
import type { Run } from '../run/Run';
import { INK_GLSL, INK_U } from './wash';
import { bx, sheet } from './scroll';
import { Brush, S, type Strokes } from './strokes';

/** what the one batch of them draws */
export const FISH = { RED: 0, KOI: 1, DARK: 2, SHADOW: 3, PAD: 4, TRAIL: 5, FLOWER: 6 } as const;
const MOST = 72, COLS = 22, FLAT = 0.66;

const FISH_VERT = /* glsl */ `
attribute vec4 aAt;    // x, y, z, how long
attribute vec4 aWay;   // which way, how bent, where its tail is, kind
attribute vec4 aHow;   // seed, alpha, how much it is looked down on (1: in the water, 0: from its side), -1: its back is to the right of its way
varying vec2 vP; varying vec4 vI; varying float vSide;
void main() {
  float s = position.x, r = position.y, kind = aWay.w, k = aWay.y, u = s - 0.45;
  // along an arc, with the swimming on top of it: nothing at the head, most at the tail
  vec2 c = abs(k) < 0.01 ? vec2(-u, 0.0) : vec2(-sin(k * u) / k, (1.0 - cos(k * u)) / k);
  float an = k * u, wave = kind < 3.5 ? smoothstep(0.1, 1.1, s) * 0.11 * sin(s * 5.2 - aWay.z) : 0.0;
  vec2 n = vec2(sin(an), cos(an));
  c += n * (r + wave);
  float ca = cos(aWay.x), sa = sin(aWay.x);
  c = vec2(c.x * ca - c.y * sa, c.x * sa + c.y * ca) * aAt.w;
  c.y *= mix(1.0, ${FLAT}, aHow.z);
  vP = vec2(s, r * aHow.w); vI = vec4(aHow.x, aHow.y, kind, aAt.w); vSide = 1.0 - aHow.z;
  gl_Position = projectionMatrix * viewMatrix * vec4(aAt.x + c.x, aAt.y + c.y, aAt.z, 1.0);
}`;
const FISH_FRAG = /* glsl */ `
varying vec2 vP; varying vec4 vI; varying float vSide;
${INK_GLSL}
const vec3 RED = vec3(0.74, 0.060, 0.022), MILK = vec3(0.93, 0.90, 0.83);
float blob(vec2 p, vec2 c, vec2 r, float n) { return 1.0 - smoothstep(0.82, 1.06, length((p - c) / r) + n); }
void main() {
  vec2 p = vP; float s = p.x, r = p.y, seed = vI.x, kind = vI.z, a = 0.0; vec3 c = MILK;
  float g = inkGrain(vec2(s * 7.0 + seed * 3.1, r * 15.0 + seed));
  if (kind > 5.5) {
    // a lotus flower, seen from above: two rings of pointed petals
    vec2 q = vec2(s - 0.45, r) * 2.2; float l = length(q), w = atan(q.y, q.x);
    float o = 0.42 + 0.13 * abs(cos(w * 4.0 + seed)), i = 0.24 + 0.1 * abs(cos(w * 3.5 + 1.0));
    a = (1.0 - smoothstep(o - 0.03, o, l)) * 0.95;
    c = mix(MILK, vec3(0.86, 0.33, 0.36), smoothstep(0.16, 0.5, l) * 0.8) * (0.86 + 0.14 * smoothstep(0.0, 0.03, abs(l - i)));
    c = mix(c, vec3(0.72, 0.5, 0.12), 1.0 - smoothstep(0.06, 0.1, l));
  } else if (kind > 4.5) {
    // where it went: one stroke of a brush that runs dry
    float h = 0.5 + 0.5 * sin(r * 420.0 + sin(s * 7.0 + seed) * 1.6), w = 0.042 * smoothstep(-0.06, 0.45, s) * (1.0 + 0.5 * s), dry = smoothstep(0.1, 1.08, s);
    a = (1.0 - smoothstep(w * 0.7, w, abs(r + 0.007 * g))) * (1.0 - dry) * (1.0 - h * smoothstep(0.05, 0.6, s)) * 0.72 * smoothstep(-0.05, 0.12, s); c = SOOT * 1.6;
  } else if (kind > 3.5) {
    // a lily pad: a wash of green ink, its notch and its veins
    vec2 q = vec2(s - 0.45, r) * 2.0; float l = length(q), w = atan(q.y, q.x) + seed, R = 0.47 + 0.02 * sin(w * 5.0 + seed) + 0.012 * g;
    a = (1.0 - smoothstep(R - 0.03, R, l)) * smoothstep(0.02, 0.05, abs(abs(w - seed) - 0.0) * l + 0.02 * step(0.3, l - q.x));
    float vein = (1.0 - smoothstep(0.0, 0.16, abs(fract(w * 1.75) - 0.5) * 2.0 * (0.4 + l))) * smoothstep(0.05, 0.12, l);
    c = mix(vec3(0.20, 0.27, 0.19), vec3(0.075, 0.125, 0.10), smoothstep(-0.3, 0.45, q.y + 0.3 * g));
    c = mix(c, vec3(0.03, 0.05, 0.045), vein * 0.6 + smoothstep(R - 0.07, R - 0.01, l) * 0.55); a *= 0.9;
  } else {
    // the body: blunt head, widest behind the gills, a wrist, and the tail
    float w = 0.118 * pow(max(sin(3.14159 * pow(clamp(s / 0.96, 0.0, 1.0), 0.66)), 0.0), 0.72); w = max(w, 0.032 * step(0.1, s) * (1.0 - step(0.9, s)));
    float side = vSide, y = mix(r, r * 0.92 + 0.008, side);
    float body = (1.0 - smoothstep(w - 0.012, w + 0.004, abs(y))) * step(0.0, s) * step(s, 0.92);
    // tail: forked, thin as silk
    float ts = (s - 0.84) / 0.34, tw = mix(0.028, 0.155, ts), fork = 1.0 - 0.42 * (1.0 - smoothstep(0.0, 0.8, abs(r) / max(tw, 0.01)));
    float ray = 0.62 + 0.38 * sin(atan(r, s - 0.72) * 46.0 + g);
    float tail = step(0.0, ts) * (1.0 - smoothstep(fork - 0.05, fork, ts)) * (1.0 - smoothstep(tw * 0.9, tw, abs(r))) * (0.95 - 0.5 * ts * ray);
    // fins: a pair behind the head, a smaller pair; seen from its side, the back fin and those below
    float fin = 0.0, fr = 0.0;
    for (int i = 0; i < 2; i++) {
      float b = float(i); vec2 o = vec2(0.25 + 0.27 * b, 0.085 - 0.02 * b), q = vec2(s, mix(abs(r), -r, side)) - o;
      float an = 0.62 + 0.10 * sin(seed + s), l = (0.19 - 0.07 * b); q = vec2(q.x * cos(an) + q.y * sin(an), -q.x * sin(an) + q.y * cos(an)) / l;
      float f = (1.0 - smoothstep(0.9, 1.0, length(vec2(q.x - 0.5, q.y * 2.1) * 2.0))); fin = max(fin, f * (0.78 - 0.3 * q.x)); fr = max(fr, f * (0.5 + 0.5 * sin(atan(q.y, q.x + 0.12) * 30.0)));
    }
    if (side > 0.5) { float q = (s - 0.3) / 0.34, h = 0.075 * sin(3.14159 * pow(clamp(q, 0.0, 1.0), 0.45)); float f = step(0.0, q) * step(q, 1.0) * step(0.0, r) * (1.0 - smoothstep(w + h - 0.01, w + h, r)); fin = max(fin, f * 0.85); fr = max(fr, f * (0.5 + 0.5 * sin((s + r * 0.7) * 190.0))); }
    a = max(body, max(tail, fin * (1.0 - body)) * (kind < 0.5 ? 0.85 : 0.92));
    if (kind > 2.5) { // its shadow on the bottom
      a = (1.0 - smoothstep(w * 0.55, w + 0.035, abs(r))) * smoothstep(-0.04, 0.06, s) * (1.0 - smoothstep(0.8, 1.05, s)) * 0.55; c = vec3(0.022, 0.028, 0.05);
    } else {
      float back = mix(1.0 - abs(y) / max(w, 0.01), 0.5 + 0.5 * y / max(w, 0.01), side); // 1: along the spine
      if (kind > 1.5) c = mix(vec3(0.30, 0.24, 0.19), SOOT * 1.4, smoothstep(0.15, 0.7, back + 0.1 * g));
      else if (kind > 0.5) {
        // the one the child painted. These marks are its name: a cap to one side, two saddles, five drops of ink
        vec2 m = vec2(s, mix(r, r * 0.9 - 0.02, side)); float n = 0.10 * g;
        float red = max(blob(m, vec2(0.075, 0.040), vec2(0.085, 0.060), n), max(blob(m, vec2(0.315, 0.022), vec2(0.135, 0.108), n), blob(m, vec2(0.60, 0.026), vec2(0.150, 0.080), n)));
        red = max(red, max(blob(m, vec2(0.185, 0.085), vec2(0.07, 0.05), n), blob(m, vec2(0.80, -0.004), vec2(0.045, 0.040), n)));
        float wet = red * (1.0 - red) * 4.0;
        c = mix(MILK * (0.80 + 0.2 * smoothstep(0.0, 0.5, back)), mix(RED * 1.25, RED * 0.82, smoothstep(0.3, 0.9, back)), red); c = mix(c, RED * 0.6, wet * 0.35);
        float ink = max(blob(m, vec2(0.455, -0.045), vec2(0.034, 0.026), n * 2.0), max(blob(m, vec2(0.50, -0.020), vec2(0.018, 0.018), n * 2.0), blob(m, vec2(0.685, 0.004), vec2(0.030, 0.026), n * 2.0)));
        ink = max(ink, max(blob(m, vec2(0.765, 0.020), vec2(0.026, 0.020), n * 2.0), blob(m, vec2(0.865, 0.0), vec2(0.030, 0.022), n * 2.0)));
        c = mix(c, SOOT * 1.2, ink * 0.93);
      } else c = mix(RED * 1.2, RED * 0.72, smoothstep(0.25, 0.95, back + 0.12 * g));
      // a breath of scales, the line of the gills, fins that the light goes through
      float scale = smoothstep(0.55, 0.95, sin(s * 120.0) * sin(r * 150.0 + step(0.0, sin(s * 120.0)) * 3.14159)); c *= 1.0 - 0.10 * scale * body * smoothstep(0.16, 0.24, s);
      c *= 1.0 - 0.35 * body * (1.0 - smoothstep(0.0, 0.012, abs(s - 0.175 - 0.9 * r * r * 4.0)));
      vec3 silk = kind > 1.5 ? vec3(0.16, 0.15, 0.14) : kind > 0.5 ? MILK * 0.97 : RED * 1.35;
      c = mix(c, silk * (0.74 + 0.26 * fr), (1.0 - body) * 0.95); c = mix(c, silk * (0.72 + 0.28 * ray), (1.0 - body) * step(0.0, ts));
      if (kind > 0.5 && kind < 1.5) c = mix(c, SOOT * 2.0, (1.0 - body) * step(s, 0.84) * blob(vec2(s, abs(r)), vec2(0.30, 0.15), vec2(0.03, 0.015), 0.1 * g) * 0.8);
      // eyes: two from above, one from the side
      float eye = 1.0 - smoothstep(0.008, 0.012, length(vec2(s - 0.075, mix(abs(r) - 0.052, r - 0.012, side)))); c = mix(c, SOOT * 0.6, eye);
      if (side > 0.5) c = mix(c, MILK * 1.02, (1.0 - smoothstep(0.016, 0.02, length(vec2(s - 0.075, r - 0.012)))) * (1.0 - eye));
      if (side > 0.5) c = mix(c, SOOT * 2.0, body * (1.0 - smoothstep(0.002, 0.006, abs(r + 0.022 + (s - 0.0) * 0.35))) * step(s, 0.042) * 0.8);
      c *= mix(1.0, 0.80 + 0.2 * smoothstep(0.0, 0.35, 1.0 - abs(y) / max(w, 0.01)), body);
    }
  }
  a *= vI.y; if (a < 0.01) discard;
  gl_FragColor = vec4(c, a);
  #include <colorspace_fragment>
}`;

const POOL_VERT = /* glsl */ `varying vec2 vQ; varying vec2 vW; void main() { vQ = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xy; gl_Position = projectionMatrix * viewMatrix * w; }`;
const POOL_FRAG = /* glsl */ `
varying vec2 vQ; varying vec2 vW;
uniform vec4 uBox; // left, far edge, how wide, how deep
${INK_GLSL}
void main() {
  float t = uInk.y, d = 1.0 - vQ.y; vec2 q = vec2(vW.x, (uBox.y - vW.y) / ${FLAT});
  float g = inkGrain(q * vec2(0.55, 0.8)), wash = inkGrain(q * vec2(0.13, 0.35) + 3.0);
  // out there it is all light: rings and long threads that open and close
  vec2 r = vec2(q.x * 0.95, q.y * 3.9 + 0.5 * sin(q.x * 0.5 + t * 0.35) + 0.25 * sin(q.x * 1.3 - t * 0.5));
  float n = sin(r.x * 1.25 + sin(r.y * 0.95 + t * 0.55) * 1.7 + t * 0.25) + sin(r.y * 1.2 + sin(r.x * 0.9 - t * 0.45) * 2.1 - t * 0.5) + 0.35 * sin(r.x * 2.7 - r.y * 1.9 + t * 0.7);
  float ring = abs(fract(n * 0.9) - 0.5) * 2.0, light = smoothstep(0.16, 0.66, ring) * (0.72 + 0.28 * smoothstep(-0.6, 0.5, wash));
  float far = 1.0 - smoothstep(0.06, 0.58, d + 0.12 * wash - 0.05 * g);
  // near by you look through it: big slabs, pale seams, a little moss
  vec2 wob = vec2(sin(q.y * 2.2 + t * 0.9) + sin(q.x * 1.7 - t * 0.6), sin(q.x * 1.9 + t * 0.8)) * 0.035;
  vec2 b = q + wob; b.x += b.y * 0.42; float col = floor(b.x / 4.6), sx = abs(fract(b.x / 4.6) - 0.5) * 4.6, sy = abs(fract(b.y / 3.4 + col * 0.37) - 0.5) * 3.4;
  float seam = max(1.0 - smoothstep(0.02, 0.07, 2.3 - sx), (1.0 - smoothstep(0.03, 0.09, 1.7 - sy + 0.04 * g)));
  vec3 slab = mix(vec3(0.082, 0.098, 0.112), vec3(0.046, 0.060, 0.074), 0.5 + 0.5 * sin(col * 2.4 + floor(b.y / 3.4 + col * 0.37) * 4.1)) * (1.0 + 0.16 * g);
  slab = mix(slab, vec3(0.36, 0.30, 0.20), seam * 0.55); slab = mix(slab, vec3(0.10, 0.145, 0.10), smoothstep(0.2, 0.9, wash) * 0.45);
  slab = mix(slab, PAPER, 0.07 + 0.10 * light * (1.0 - d));
  vec3 sky = mix(vec3(0.43, 0.455, 0.44), PAPER * 1.05, light);
  vec3 c = mix(slab, sky, far * 0.94);
  c = mix(c, PAPER, (1.0 - smoothstep(0.0, 0.05, abs(ring - 0.95))) * 0.20 * (1.0 - far));
  // and it runs out into bare paper below and at the far side, in the ragged edge of a wash
  float e = min(vQ.x * uBox.z, (1.0 - vQ.x) * uBox.z), a = smoothstep(0.02, 0.30, vQ.y - 0.07 * g - 0.05 * wash) * smoothstep(0.0, 2.2, e + 0.9 * g - 0.4);
  if (a < 0.01) discard;
  gl_FragColor = vec4(c, a);
  #include <colorspace_fragment>
}`;
const WALL_FRAG = /* glsl */ `
varying vec2 vQ; varying vec2 vW;
uniform vec4 uBox;  // left, foot, how wide, how high
uniform vec3 uMoon; // the round gate: where, how high, how wide
uniform vec3 uPane; // a window: where, how high, half its width (0: none)
${INK_GLSL}
float line(float d, float w) { return 1.0 - smoothstep(w * 0.5, w, abs(d)); }
void main() {
  vec2 p = vW - uBox.xy; float g = inkGrain(p * vec2(0.9, 0.7)), top = uBox.w - 0.95, dip = 0.05 * sin(p.x * 0.7);
  vec3 c = PAPER * (1.05 - 0.05 * smoothstep(0.2, 1.0, g)); float a = 1.0, e = min(p.x, uBox.z - p.x);
  // damp from below, and a wash where the tiles drip
  c = mix(c, vec3(0.34, 0.37, 0.37), 0.34 * (1.0 - smoothstep(0.0, 1.5, p.y + 0.55 * g)) + 0.16 * smoothstep(top - 0.9, top, p.y + 0.3 * g));
  float m = length(p - uMoon.xy) - uMoon.z;
  if (m < 0.0 && p.y > 0.12) discard;
  c = mix(c, vec3(0.16, 0.175, 0.18), (1.0 - smoothstep(0.16, 0.24, m)) * 0.72); c = mix(c, SOOT, max(line(m - 0.02, 0.05), line(m - 0.24, 0.035)) * 0.85);
  if (uPane.z > 0.0) {
    vec2 q = p - uPane.xy; float s = uPane.z, f = max(abs(q.x), abs(q.y)) - s;
    if (f < 0.0) { // ice that cracked: the far hills move behind it
      vec2 h = q / s; float bar = min(min(abs(h.x * 0.8 + h.y * 0.6 - 0.25), abs(h.x * 0.6 - h.y * 0.8 + 0.2)), min(abs(h.x + h.y * 0.25 + 0.45), min(abs(h.y - h.x * 0.3 + 0.5), abs(h.y + h.x * 0.15 - 0.55))));
      if (bar > 0.05) discard; c = vec3(0.07, 0.08, 0.085);
    } else c = mix(c, SOOT, max(1.0 - smoothstep(0.05, 0.09, f), line(f - 0.16, 0.03)) * 0.85);
  }
  // the cap of tiles: dark, a row of round ends, its corners up
  float up = 0.28 * pow(smoothstep(1.6, 0.0, e), 2.0), y = p.y - top - up - dip;
  if (y > 0.0) {
    float k = fract(p.x * 2.1) - 0.5, ridge = smoothstep(0.0, 0.10, y - 0.62);
    c = mix(vec3(0.105, 0.115, 0.125), SOOT, 0.35 + 0.4 * abs(k) * 2.0 + 0.2 * g); c = mix(c, PAPER * 0.55, (1.0 - smoothstep(0.10, 0.15, length(vec2(k, (y - 0.12) * 2.1)))) * 0.45);
    c = mix(c, SOOT * 0.8, ridge); if (y > 0.78 + 0.03 * g) discard;
  } else if (e < 0.35) discard;
  else c = mix(c, SOOT, line(y + 0.02, 0.05) * 0.7 + line(e - 0.37, 0.04) * 0.6);
  a = smoothstep(0.0, 0.1, p.y + 0.04 * g);
  gl_FragColor = vec4(c, a);
  #include <colorspace_fragment>
}`;
const ROCK_FRAG = /* glsl */ `
varying vec2 vQ; varying vec2 vW;
uniform vec4 uBox;
${INK_GLSL}
void main() {
  // a stone the lake has eaten through: thin at the foot, full of holes, top heavy
  vec2 p = vQ * 2.0 - 1.0; float sd = uBox.x; vec2 q = vec2(p.x * uBox.z * 0.5, vQ.y * uBox.w);
  float g = inkGrain(q * 0.9 + sd), h = inkGrain(q * 2.3 + sd * 2.0), t = vQ.y;
  // three swellings on top of one another, each leaning its own way
  float w = 0.24 + 0.20 * smoothstep(0.12, 0.0, t) + 0.44 * exp(-pow((t - 0.68) / 0.19, 2.0)) + 0.22 * exp(-pow((t - 0.36) / 0.09, 2.0));
  float d = abs(p.x + 0.20 * sin(t * 5.6 + sd * 1.7)) - w * sqrt(max(0.0, 1.0 - pow(max(0.0, t - 0.55) / 0.42, 4.0))) - 0.07 * g - 0.03 * h;
  float hole = 0.0; for (int i = 0; i < 4; i++) { float f = float(i); vec2 o = vec2(sin(sd + f * 2.4) * 0.34 - 0.20 * sin((0.34 + 0.15 * f) * 5.6 + sd * 1.7), 0.34 + 0.15 * f); hole = max(hole, 1.0 - smoothstep(0.75, 1.0, length((vec2(p.x, t) - o) / vec2(0.15 - 0.02 * f, 0.055 + 0.012 * sin(f * 3.0 + sd))) + 0.25 * h)); }
  if (d > 0.0 || hole > 0.6) discard;
  float lit = clamp(0.5 - p.x * 0.5 + 0.5 * h + 0.3 * (vQ.y - 0.5), 0.0, 1.0);
  vec3 c = mix(vec3(0.085, 0.095, 0.105), PAPER * 0.80, smoothstep(0.25, 0.95, lit)); c = mix(c, SOOT, max(smoothstep(-0.10, -0.02, d), hole * 1.4) * 0.8);
  c = mix(c, SOOT * 1.5, smoothstep(0.55, 0.9, abs(sin(q.x * 5.0 + q.y * 2.2 + g * 3.0))) * 0.22);
  gl_FragColor = vec4(c, smoothstep(0.0, 0.06, vQ.y));
  #include <colorspace_fragment>
}`;

interface Fish { x: number; d: number; way: number; v: number; len: number; kind: number; seed: number; t: number; bend: number; pool: Pool }
interface Pool { l: number; r: number; top: number; deep: number }
const Z = 6.1;

export class Garden {
  readonly root = new THREE.Group();
  private pools: Pool[] = [];
  private fish: Fish[] = [];
  private pads: number[][] = [];
  private mats: THREE.Material[] = [];
  private lines!: Strokes;
  private geo: THREE.InstancedBufferGeometry;
  private a: THREE.InstancedBufferAttribute[];
  /** the leap of the one (drawn last, over everything that is painted) */
  leap: { x: number; y: number; z: number; len: number; way: number; bend: number; a: number } | null = null;

  constructor(private run: Run) {
    const p: number[] = [], idx: number[] = [];
    for (let i = 0; i < COLS; i++) { const s = -0.05 + 1.27 * i / (COLS - 1); p.push(s, -0.3, 0, s, 0.3, 0); }
    for (let i = 0; i < COLS - 1; i++) idx.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
    const g = this.geo = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(idx);
    this.a = ['aAt', 'aWay', 'aHow'].map((n) => { const q = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4); q.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, q); return q; });
    const m = new THREE.Mesh(g, this.mat(FISH_VERT, FISH_FRAG, {})); m.frustumCulled = false; m.renderOrder = 2; this.root.add(m);
    const b = new Brush(31);
    for (const [u0, u1, y] of sheet().spots.pond ?? []) { this.bridge(b, u0, u1, y); this.pool(bx(u1) - 2.5, bx(u0) + 3, y - 0.7, 7.6); }
    this.lines = b.make(true); this.root.add(this.lines.root);
    for (const q of sheet().yard) {
      const x = bx(q.u) + 0.5;
      if (q.kind === 'wall') this.sheet(x - q.w / 2, q.y, q.w, q.h, 3.4, WALL_FRAG, { uMoon: { value: new THREE.Vector3(q.moon, 2.05, 1.95) }, uPane: { value: new THREE.Vector3(q.pane, 2.35, q.pane ? 0.85 : 0) } });
      else { const m2 = this.sheet(x - q.w / 2, q.y, q.w, q.h, q.z, ROCK_FRAG, {}); ((m2.material as THREE.ShaderMaterial).uniforms.uBox.value as THREE.Vector4).x = q.u; }
    }
    run.scene.add(this.root);
  }
  private mat(vertexShader: string, fragmentShader: string, own: Record<string, THREE.IUniform>): THREE.ShaderMaterial {
    const m = new THREE.ShaderMaterial({ uniforms: { ...INK_U, ...own }, vertexShader, fragmentShader, transparent: true, depthWrite: false, side: THREE.DoubleSide }); this.mats.push(m); return m;
  }
  private sheet(x: number, y: number, w: number, h: number, z: number, frag: string, own: Record<string, THREE.IUniform>, top = false): THREE.Mesh {
    const g = new THREE.PlaneGeometry(w, h), m = new THREE.Mesh(g, this.mat(POOL_VERT, frag, { uBox: { value: new THREE.Vector4(x, top ? y + h : y, w, h) }, ...own }));
    m.position.set(x + w / 2, y + h / 2, z); m.renderOrder = frag === POOL_FRAG ? 1 : 0; this.root.add(m); return m;
  }
  private pool(l: number, r: number, top: number, deep: number): void {
    const o: Pool = { l, r, top, deep }; this.pools.push(o);
    this.sheet(l, top - deep, r - l, deep, Z - 0.1, POOL_FRAG, {}, true);
    const w = r - l, rnd = (a: number, b: number): number => a + Math.random() * (b - a), put = (x: number, d: number, way: number, len: number, kind: number): void => { this.fish.push({ x, d, way, v: 0.5, len, kind, seed: rnd(0, 9), t: rnd(0, 6), bend: 0, pool: o }); };
    put(l + w * 0.46, 3.7, 0.25, 3.5, FISH.KOI);
    for (const [x, d, way, len, kind] of [[0.34, 4.9, 0.1, 1.9, 0], [0.57, 2.0, 2.6, 1.25, 0], [0.63, 2.9, 2.2, 1.15, 0], [0.25, 2.6, 0.5, 1.3, 0], [0.74, 4.8, 3.3, 1.5, 0], [0.16, 4.2, 5.8, 1.4, 2], [0.69, 1.5, 3.6, 1, 0], [0.86, 3.2, 2.9, 1.3, 0]]) put(l + w * x, d, way, len, kind);
    for (const [x, d, s] of [[0.06, 3.1, 1.5], [0.12, 2.3, 1.1], [0.1, 4.6, 1.8], [0.9, 4.9, 1.7], [0.95, 3.7, 1.3], [0.83, 1.9, 1]]) this.pads.push([l + w * x, top - 0.25 - d, s, FISH.PAD]);
    this.pads.push([l + w * 0.135, top - 0.1 - 3.3, 0.95, FISH.FLOWER], [l + w * 0.915, top - 0.1 - 4.1, 0.8, FISH.FLOWER]);
  }
  /** Slabs of pale stone that step out and back, as such a bridge turns. */
  private bridge(b: Brush, u0: number, u1: number, y: number): void {
    const m = new THREE.MeshBasicMaterial({ vertexColors: true }), g: number[] = [], c: number[] = [], idx: number[] = []; this.mats.push(m);
    const quad = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, k: number): void => { const n = g.length / 3; if (z0 === z1) g.push(x0, y0, z0, x1, y0, z0, x1, y1, z0, x0, y1, z0); else g.push(x0, y0, z1, x1, y0, z1, x1, y0, z0, x0, y0, z0); for (let i = 0; i < 4; i++) { const q = z0 === z1 ? k * (i < 2 ? 0.72 : 1.05) : k * (i < 2 ? 1.06 : 0.74); c.push(q, q * 0.965, q * 0.87); } idx.push(n, n + 1, n + 2, n, n + 2, n + 3); };
    const n = Math.max(3, Math.floor((u1 - u0 + 1) / 12) * 2 + 1), w = (u1 - u0 + 1) / n; // (an odd number: both ends stand back)
    for (let i = 0; i < n; i++) {
      const r = bx(u0) + 1 - i * w, l = r - w, out = i % 2, f = out ? 11.3 : 10.06, h = 0.42;
      quad(l, y + 0.012, 7, r, 0, f, 0.56); quad(l, y - h, f, r, y + 0.012, f, 0.36); quad(l, y - 1.02, 10.03, r, y - h, 10.03, 0.085); // (the last: its own shadow under it)
      if (out) for (const x of [l, r]) { const n = g.length / 3; g.push(x, y - h, 10, x, y - h, f, x, y, f, x, y, 10); for (let q = 0; q < 4; q++) c.push(0.3, 0.29, 0.26); idx.push(n, n + 1, n + 2, n, n + 2, n + 3); }
      // its edge, and the joint between two slabs
      b.line(r + 0.05, y, l - 0.05, y, 0.09, { z: f + 0.02, bend: 0.03 }).line(r, y - h, l, y - h, 0.07, { z: f + 0.02, dark: 0.7 }); b.line((l + r) / 2, y, (l + r) / 2 - 0.1, y - h, 0.05, { z: f + 0.02, dark: 0.6 });
      for (let q = 0; q < 3; q++) b.line(r - b.rnd() * 2, y - 0.1 - b.rnd() * 0.25, l + b.rnd() * 2, y - 0.1 - b.rnd() * 0.25, 0.28, { kind: S.WET, z: f + 0.02, dark: 0.18 });
      // the legs it stands on, and what the water makes of them
      for (const x of out ? [l + 0.4, r - 0.4] : [(l + r) / 2]) { b.line(x, y - h, x, y - 2.1, 0.34, { z: f - 0.3, dark: 0.78 }); for (let q = 0; q < 4; q++) b.line(x - 0.3 + 0.2 * (q % 2), y - 2.15 - q * 0.26, x + 0.35 - 0.15 * (q % 2), y - 2.17 - q * 0.26, 0.11, { z: f - 0.3, dark: 0.5 - q * 0.1 }); }
      // rails at the far side only: nothing stands between you and the picture
      const z = out ? 7.3 : 6.9; for (const x of [l + 0.15, (l + r) / 2]) b.line(x, y + 1.02, x, y - 0.05, 0.15, { z, dark: 0.85 });
      b.line(r, y + 0.86, l, y + 0.86, 0.12, { z, dark: 0.85, bend: 0.02 }).line(r, y + 0.45, l, y + 0.45, 0.07, { z, dark: 0.6 });
    }
    const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(g, 3)); q.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); q.setIndex(idx);
    m.side = THREE.DoubleSide; this.root.add(new THREE.Mesh(q, m));
  }
  private n = 0;
  private put(x: number, y: number, z: number, len: number, way: number, bend: number, t: number, kind: number, seed: number, a: number, down = 1, back = 1): void {
    if (this.n >= MOST) return;
    const i = this.n++ * 4, [p, w, h] = this.a; p.array.set([x, y, z, len], i); w.array.set([way, bend, t, kind], i); h.array.set([seed, a, down, back], i);
  }

  update(dt: number): void {
    const p = this.run.player; this.n = 0;
    for (const f of this.fish) {
      if (Math.abs(f.x - p.pos.x) > 40) continue;
      f.t += dt * (3 + f.v * 3.4); f.seed += 0;
      // idle ways: a slow turn now and then, back from the edge, nearer to whoever stands still
      const o = f.pool, ex = f.x < o.l + 2.4 ? 1 : f.x > o.r - 2.4 ? -1 : 0, ey = f.d < 1.7 ? -1 : f.d > o.deep - 2.4 ? 1 : 0;
      let turn = Math.sin(f.t * 0.11 + f.seed * 5) * 0.35;
      if (ex || ey) { const to = Math.atan2(ey || Math.sin(f.way) * 0.2, ex || Math.cos(f.way)); turn = Math.sin(to - f.way) * 1.4 || 0.8; }
      for (const q of this.fish) { if (q === f || q.pool !== o) continue; const dx = f.x - q.x, dy = q.d - f.d, l = Math.hypot(dx, dy), near = (q.len + f.len) * 0.42; if (l < near && q.len >= f.len) { const to = Math.atan2(dy, dx); turn += Math.sin(to - f.way) * 1.6 * (1 - l / near); f.v += dt * 1.2; } }
      f.bend += (turn * 0.7 - f.bend) * Math.min(1, dt * 2); f.way += turn * dt; f.v += ((f.kind === FISH.KOI ? 0.55 : 0.7) - f.v) * Math.min(1, dt);
      f.x += Math.cos(f.way) * f.v * dt; f.d -= Math.sin(f.way) * f.v * dt * FLAT;
    }
    for (const f of this.fish) if (Math.abs(f.x - p.pos.x) < 30) this.put(f.x - 0.34, f.pool.top - f.d - 0.42, Z - 0.02, f.len, f.way, f.bend, f.t, FISH.SHADOW, f.seed, 1);
    for (const f of this.fish) if (Math.abs(f.x - p.pos.x) < 30) this.put(f.x, f.pool.top - f.d, Z, f.len, f.way, f.bend, f.t, f.kind, f.seed, f.kind === FISH.KOI ? 1 : 0.95);
    for (const [x, y, s, k] of this.pads) if (Math.abs(x - p.pos.x) < 30) { const q = Math.sin(this.run.t * 0.5 + x) * 0.03; if (k === FISH.PAD) this.put(x - 0.2, y - 0.25, Z + 0.01, s * 2, 0, 0, 0, FISH.SHADOW, 0, 0.5); this.put(x + q, y, Z + (k === FISH.PAD ? 0.02 : 0.03), s * 2, x % 6, 0, 0, k, x % 3, 1); }
    const l = this.leap;
    if (l) this.put(l.x, l.y, l.z, l.len, l.way, l.bend, this.run.t * 9, FISH.KOI, 2, l.a, 0, Math.cos(l.way) < 0 ? -1 : 1);
    this.geo.instanceCount = this.n; for (const q of this.a) q.needsUpdate = true;
  }
  /** where it went, as one dry stroke */
  trail(x: number, y: number, z: number, len: number, way: number, bend: number, a: number): void { this.put(x, y, z, len, way, bend, 0, FISH.TRAIL, 1, a, 0); this.geo.instanceCount = this.n; }
  dispose(): void { this.root.removeFromParent(); this.root.traverse((m) => (m as THREE.Mesh).geometry?.dispose()); for (const m of this.mats) m.dispose(); }
}
