// Water with fish in it, and the few things of a garden that stand by it. A
// pool is painted the way the scroll paints everything, looked down on from the
// path: clear over dark slabs at your feet, broken up into paper-white ripples
// farther out. The fish are boneless (no outline, colour laid straight down),
// all of them one draw, and every bend of them is made in the vertex shader.

import * as THREE from 'three';
import type { Run } from '../run/Run';
import { INK_GLSL, INK_U } from './wash';
import { bx, sheet } from './scroll';
import { KoiBody } from './koiBody';
import { Brush, S, type Strokes } from './strokes';

/** what the one batch of them draws */
/** (also for moon.ts, the garden behind the wall) */
export const FISH = { RED: 0, KOI: 1, DARK: 2, SHADOW: 3, PAD: 4, TRAIL: 5, FLOWER: 6 } as const;
const MOST = 110, COLS = 22, FLAT = 0.66;
export const SLOPE = FLAT;

const FISH_VERT = /* glsl */ `
attribute vec4 aAt;    // x, y, z, how long
attribute vec4 aWay;   // which way, how bent, where its tail is, kind
attribute vec4 aHow;   // seed, alpha, how much it is looked down on (1: in the water, 0: from its side, 2: lying on real water, 3: the same fish once more, flat across its first picture), -1: its back is to the right of its way (and a tenth of how far it is turned, out of the picture, on top)
varying vec2 vP; varying vec4 vI; varying float vSide;
void main() {
  float s = position.x, r = position.y, kind = aWay.w, k = aWay.y, u = s - 0.45;
  // along an arc, with the swimming on top of it: nothing at the head, most at the tail
  vec2 c = abs(k) < 0.01 ? vec2(-u, 0.0) : vec2(-sin(k * u) / k, (1.0 - cos(k * u)) / k);
  float an = k * u, wave = kind < 3.5 ? smoothstep(0.1, 1.1, s) * 0.11 * sin(s * 5.2 - aWay.z) : 0.0;
  vec2 n = vec2(sin(an), cos(an));
  c += n * (r + wave);
  float ca = cos(aWay.x), sa = sin(aWay.x), tu = (abs(aHow.w) - 1.0) * 10.0, ct = cos(tu), st = sin(tu);
  c = vec2(c.x * ca - c.y * sa, c.x * sa + c.y * ca) * aAt.w;
  if (aHow.z < 1.5) c.y *= mix(1.0, ${FLAT}, aHow.z);
  vec3 w = vec3(aAt.x + c.x * ct, aAt.y + c.y, aAt.z + c.x * st); if (aHow.z > 1.5) w = vec3(aAt.x + c.x, aAt.y, aAt.z - c.y);
  if (aHow.z > 2.5) { // (so that it is there from in front and from below too)
    vec2 m = abs(k) < 0.01 ? vec2(-u, 0.0) : vec2(-sin(k * u) / k, (1.0 - cos(k * u)) / k); m = vec2(m.x * ca - m.y * sa, m.x * sa + m.y * ca) * aAt.w;
    float q = (r + wave) * aAt.w; w = vec3(aAt.x + m.x * ct - q * st, aAt.y + m.y, aAt.z + m.x * st + q * ct);
  }
  vP = vec2(s, r * sign(aHow.w)); vI = vec4(aHow.x, aHow.y, kind, aAt.w); vSide = aHow.z > 2.5 ? 0.0 : max(0.0, 1.0 - aHow.z);
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`;
const FISH_FRAG = /* glsl */ `
varying vec2 vP; varying vec4 vI; varying float vSide;
${INK_GLSL}
const vec3 RED = vec3(0.74, 0.060, 0.022), MILK = vec3(0.93, 0.90, 0.83);
float crisp = 0.0; // 1: laid on with a loaded brush (edges that stand), 0: bled into wet paper
float blob(vec2 p, vec2 c, vec2 r, float n) { return 1.0 - smoothstep(mix(0.82, 0.965, crisp), mix(1.06, 1.0, crisp), length((p - c) / r) + n); }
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
    crisp = vSide; float side = vSide, y = mix(r, r * 0.92 + 0.008, side);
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
      } else { c = mix(RED * 1.2, RED * 0.72, smoothstep(0.25, 0.95, back + 0.12 * g)); c = mix(c, MILK * 0.97, side * (1.0 - smoothstep(0.22, 0.34, back + 0.16 * g))); }
      // a breath of scales, the line of the gills, fins that the light goes through
      float scale = smoothstep(0.55, 0.95, sin(s * 120.0) * sin(r * 150.0 + step(0.0, sin(s * 120.0)) * 3.14159)); c *= 1.0 - 0.10 * scale * body * smoothstep(0.16, 0.24, s);
      c *= 1.0 - 0.35 * body * (1.0 - smoothstep(0.0, 0.012, abs(s - 0.175 - 0.9 * r * r * 4.0)));
      vec3 silk = kind > 1.5 ? vec3(0.16, 0.15, 0.14) : kind > 0.5 ? MILK * 0.97 : RED * 1.35;
      c = mix(c, silk * (0.74 + 0.26 * fr), (1.0 - body) * 0.95); c = mix(c, silk * (0.72 + 0.28 * ray), (1.0 - body) * step(0.0, ts));
      if (kind > 0.5 && kind < 1.5) c = mix(c, SOOT * 2.0, (1.0 - body) * step(s, 0.84) * blob(vec2(s, abs(r)), vec2(0.30, 0.15), vec2(0.03, 0.015), 0.1 * g) * 0.8);
      if (side > 0.5) {
        // drawn: a line that swells and runs dry round it, hairs of the brush along the back, scales as little hooks
        float q = s * 31.0 + seed, run = 0.55 + 0.45 * sin(s * 9.0 + seed * 2.0 + (r > 0.0 ? 0.0 : 2.1)), edge = w - abs(y), th = 0.004 + 0.010 * run;
        float hair = 0.5 + 0.5 * sin(edge * 900.0 + sin(q) * 2.0), cont = (1.0 - smoothstep(th * 0.7, th, edge)) * (1.0 - 0.75 * hair * smoothstep(0.35, 0.0, run));
        float comb = smoothstep(0.35, 0.95, sin(r * 330.0 + sin(s * 16.0 + seed) * 1.7)) * smoothstep(0.25, 0.9, back) * smoothstep(0.2, 0.9, 0.5 + 0.5 * sin(s * 13.0 + seed + r * 20.0));
        vec2 h = vec2(s * 30.0, r * 42.0); h.x += 0.5 * mod(floor(h.y), 2.0); vec2 f = fract(h) - 0.5; float hook = (1.0 - smoothstep(0.05, 0.11, abs(length(f) - 0.42))) * step(f.x, 0.05) * smoothstep(0.2, 0.28, s) * (1.0 - smoothstep(0.72, 0.84, s));
        c = mix(c, mix(SOOT * 1.5, RED * 0.35, step(0.45, c.r - c.g)), body * clamp(hook * 0.34 + comb * 0.42, 0.0, 0.8)); c = mix(c, SOOT, body * cont * 0.92);
        // the fins: a few wet strokes from the root outward
        float out_ = (1.0 - body); c = mix(c, SOOT * 1.8, out_ * smoothstep(0.55, 0.95, max(fr * step(s, 0.84), ray * 1.6 - 0.62)) * 0.55);
      }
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

export const POOL_VERT = /* glsl */ `varying vec2 vQ; varying vec2 vW; void main() { vQ = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xy; gl_Position = projectionMatrix * viewMatrix * w; }`;
export const POOL_FRAG = /* glsl */ `
varying vec2 vQ; varying vec2 vW;
uniform vec4 uBox; // left, far edge, how wide, how deep
#ifdef SHORE
uniform float uSee;
float shore(vec2 w);
#endif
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
#ifdef SHORE
  float sh = shore(vW); if (sh > 0.4) discard;
  c = mix(c, vec3(0.05, 0.065, 0.07), smoothstep(-0.16, 0.0, sh) * 0.6);
  // (past the edge you look at the bank itself, in the stones' shadow)
  c = mix(c, mix(vec3(0.085, 0.095, 0.10), vec3(0.20, 0.21, 0.205), smoothstep(0.02, 0.22, sh + 0.02 * g)), smoothstep(0.0, 0.015, sh));
  gl_FragColor = vec4(c, uSee);
  #include <colorspace_fragment>
  return;
#endif
  // and it runs out into bare paper below and at the far side, in the ragged edge of a wash
  float e = min(vQ.x * uBox.z, (1.0 - vQ.x) * uBox.z), a = smoothstep(0.02, 0.30, vQ.y - 0.07 * g - 0.05 * wash) * smoothstep(0.0, 2.2, e + 0.9 * g - 0.4);
  if (a < 0.01) discard;
  gl_FragColor = vec4(c, a);
  #include <colorspace_fragment>
}`;
/** the shadow of bamboo that stands somewhere behind you: sprays of narrow leaves, moving a little */
export const LEAVES = /* glsl */ `
float spray(vec2 p, float s) {
  p += 0.07 * sin(uInk.y * 0.8 + p.yx * 0.6 + s); vec2 i = floor(p), f = fract(p) - 0.5; float r = fract(sin(dot(i, vec2(127.1, 311.7)) + s) * 43758.5), o = 0.0; if (r < 0.34) return 0.0;
  f -= vec2(r - 0.67, fract(r * 17.0) - 0.5) * 0.35;
  for (int k = 0; k < 4; k++) { float a = -1.5 + (float(k) - 1.5) * 0.52 + (r - 0.67) * 1.2, c = cos(a), n = sin(a); vec2 q = vec2(f.x * c + f.y * n, f.y * c - f.x * n); float t = q.x / (0.36 + 0.1 * r); o = max(o, smoothstep(0.03, -0.022, abs(q.y) - 0.058 * (1.0 - t) * smoothstep(0.0, 0.25, t)) * step(0.0, t) * step(t, 1.0)); }
  return o;
}
float leaves(vec2 p) { return max(spray(p * 0.85, 1.0), max(spray(p * 1.05 + 4.3, 5.0), 0.6 * spray(p * 0.6 + 9.1, 9.0))); }`;
export const WALL_FRAG = /* glsl */ `
varying vec2 vQ; varying vec2 vW;
uniform vec4 uBox;  // left, foot, how wide, how high
uniform vec3 uMoon; // the round gate: where, how high, how wide
uniform float uSee;
uniform vec3 uPane; // a window: where, how high, half its width (0: none)
${INK_GLSL}
${LEAVES}
float line(float d, float w) { return 1.0 - smoothstep(w * 0.5, w, abs(d)); }
void main() {
  vec2 p = vW - uBox.xy; float g = inkGrain(p * vec2(0.9, 0.7)), top = uBox.w - 0.95, dip = 0.05 * sin(p.x * 0.7);
  vec3 c = PAPER * (1.05 - 0.05 * smoothstep(0.2, 1.0, g)); float a = 1.0, e = min(p.x, uBox.z - p.x);
  // damp from below, and a wash where the tiles drip
  c = mix(c, vec3(0.34, 0.37, 0.37), 0.34 * (1.0 - smoothstep(0.0, 1.5, p.y + 0.55 * g)) + 0.16 * smoothstep(top - 0.9, top, p.y + 0.3 * g));
  c = mix(c, vec3(0.30, 0.34, 0.35), 0.5 * leaves(p * 1.15) * smoothstep(-0.25, 0.5, sin(p.x * 0.42 + 0.9) + 0.25 * g));
  float m = length(p - uMoon.xy) - uMoon.z;
  if (m < 0.0 && p.y > 0.12) discard;
  c = mix(c, vec3(0.16, 0.175, 0.18), (1.0 - smoothstep(0.16, 0.24, m)) * 0.72); c = mix(c, SOOT, max(line(m - 0.02, 0.05), line(m - 0.24, 0.035)) * 0.85);
  if (uPane.z > 0.0) {
    vec2 q = p - uPane.xy; if (uPane.x < 0.0) q.x = (fract(p.x / -uPane.x) - 0.5) * -uPane.x; float s = uPane.z, f = max(abs(q.x), abs(q.y)) - s;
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
  a = smoothstep(0.0, 0.1, p.y + 0.04 * g) * uSee; if (a < 0.01) discard;
  gl_FragColor = vec4(c, a);
  #include <colorspace_fragment>
}`;
/** The Dragon Gate: three bays of vermilion posts, roofs over roofs with their corners up, a board with its
 *  name in the old writing, and the river coming down through it. Its top is lost in the spray. */
const GATE_FRAG = /* glsl */ `
varying vec2 vQ; varying vec2 vW;
uniform vec4 uBox;
uniform float uTurn; // 1: it stands across the road, and the road goes through it
uniform vec4 uFish; // the shadow of what flies over it: where, which way, how long (+1, and how dark)
${INK_GLSL}
const vec3 LACQ = vec3(0.56, 0.060, 0.028), TILE = vec3(0.055, 0.078, 0.088);
float seg(vec2 p, vec2 a, vec2 b) { vec2 q = p - a, d = b - a; return length(q - d * clamp(dot(q, d) / dot(d, d), 0.0, 1.0)); }
float box(vec2 p, vec2 c, vec2 h) { vec2 d = abs(p - c) - h; return max(d.x, d.y); }
vec4 over(vec4 a, vec3 c, float k) { k = clamp(k, 0.0, 1.0); return vec4(mix(a.rgb, c, k), a.a + (1.0 - a.a) * k); }
/** one roof: eaves at y, half as wide as w, h high */
vec4 roof(vec4 o, vec2 p, vec2 at, float w, float h, float g) {
  vec2 q = p - at; float ax = abs(q.x), lift = 1.15 * pow(ax / w, 3.2), y = q.y - lift, t = clamp(y / h, 0.0, 1.0), ww = mix(w, w * 0.62, pow(t, 0.55)) + 0.05 * g;
  if (q.y < -1.3 || ax > w + 0.6) return o;
  // brackets under it, in two rows
  float br = step(abs(q.y + 0.48), 0.46) * step(ax, w * 0.74), k = abs(fract(q.x * 0.95 + 0.5) - 0.5), step_ = 0.18 + 0.30 * smoothstep(-0.95, -0.05, q.y);
  o = over(o, mix(LACQ * 0.8, TILE, 0.35), br * (1.0 - smoothstep(step_ - 0.05, step_, k * 0.95)) * 0.9); o = over(o, SOOT, br * (1.0 - smoothstep(0.03, 0.06, abs(k * 0.95 - step_))) * 0.8);
  float in_ = smoothstep(0.0, 0.05, y) * (1.0 - smoothstep(h - 0.04, h, y)) * (1.0 - smoothstep(ww - 0.06, ww, ax));
  float row = abs(fract(q.x / ww * w * 0.95) - 0.5) * 2.0, wash = 0.5 + 0.5 * g;
  vec3 c = mix(TILE * 1.15, PAPER * 0.42, smoothstep(0.35, 1.0, t) * 0.28 + 0.22 * wash * smoothstep(0.55, 0.1, row)); c = mix(c, SOOT, smoothstep(0.62, 0.95, row) * 0.75);
  o = over(o, c, in_ * 0.97);
  // the line of the eaves swells at its corners, round tile ends hang from it
  o = over(o, SOOT, (1.0 - smoothstep(0.05 + 0.05 * ax / w, 0.10 + 0.07 * ax / w, abs(y + 0.02))) * step(ax, w + 0.45 - 0.2 * g));
  o = over(o, PAPER * 0.6, in_ * (1.0 - smoothstep(0.07, 0.12, length(vec2((fract(q.x * 0.95) - 0.5) / 0.95, y - 0.16)))) * 0.7);
  // ridge, and two small beasts that hold it in their mouths
  float rw = w * 0.62; o = over(o, SOOT * 1.1, (1.0 - smoothstep(0.13, 0.19, abs(q.y - at.y * 0.0 - h - 0.35))) * step(ax, rw + 0.1));
  vec2 b = vec2(ax - rw, q.y - h - 0.35); float curl = abs(length(b - vec2(0.0, 0.34)) - 0.34); o = over(o, SOOT, (1.0 - smoothstep(0.08, 0.14, curl)) * step(-0.2, b.x + b.y * 0.4));
  return o;
}
/** the name, from right to left, as it was written on bronze */
float name(vec2 p) {
  float d = 9.0; vec2 a = vec2(abs(p.x + 1.02), p.y); // men: two leaves of a door
  d = min(d, min(seg(a, vec2(0.66, 0.66), vec2(0.66, -0.66)), seg(a, vec2(0.16, 0.66), vec2(0.16, 0.0)))); d = min(d, min(seg(a, vec2(0.16, 0.66), vec2(0.66, 0.66)), min(seg(a, vec2(0.16, 0.34), vec2(0.66, 0.34)), seg(a, vec2(0.16, 0.0), vec2(0.66, 0.0)))));
  vec2 q = p - vec2(1.02, 0.0); // long: its crown and body to the left, the dragon itself to the right
  d = min(d, min(seg(q, vec2(-0.40, 0.74), vec2(-0.40, 0.58)), seg(q, vec2(-0.70, 0.54), vec2(-0.10, 0.54)))); d = min(d, min(seg(q, vec2(-0.56, 0.48), vec2(-0.50, 0.26)), seg(q, vec2(-0.24, 0.48), vec2(-0.30, 0.26)))); d = min(d, seg(q, vec2(-0.72, 0.20), vec2(-0.08, 0.20)));
  d = min(d, min(seg(q, vec2(-0.62, 0.06), vec2(-0.66, -0.70)), seg(q, vec2(-0.16, 0.06), vec2(-0.16, -0.70)))); d = min(d, min(seg(q, vec2(-0.62, 0.06), vec2(-0.16, 0.06)), min(seg(q, vec2(-0.60, -0.18), vec2(-0.16, -0.18)), seg(q, vec2(-0.62, -0.42), vec2(-0.16, -0.42)))));
  d = min(d, abs(length((q - vec2(0.34, 0.44)) * vec2(1.0, 1.1)) - 0.24) + step(q.x, 0.14) * 0.3); d = min(d, seg(q, vec2(0.14, 0.72), vec2(0.62, 0.72)));
  d = min(d, max(abs(length(q - vec2(0.34, -0.20)) - 0.42), -(q.x - 0.10) * 0.8)); d = min(d, seg(q, vec2(0.10, 0.20), vec2(0.10, -0.56))); d = min(d, min(seg(q, vec2(0.24, 0.02), vec2(0.60, 0.02)), min(seg(q, vec2(0.24, -0.20), vec2(0.62, -0.20)), seg(q, vec2(0.24, -0.42), vec2(0.56, -0.42)))));
  return d;
}
void main() {
  float t = uInk.y; vec2 p = vec2((vQ.x - 0.5) * uBox.z, vQ.y * uBox.w); float g = inkGrain(p * vec2(0.8, 0.45)), ax = abs(p.x);
  vec4 o = vec4(PAPER, 0.0);
  // the river: it comes over from behind the roofs and falls between the posts, long threads on bare paper
  float fall = (1.0 - smoothstep(7.6, 9.6, ax + 0.5 * g)) * smoothstep(0.0, 1.2, p.y) * mix(1.0, smoothstep(3.0, 4.2, ax) + smoothstep(7.5, 9.5, p.y), uTurn), th = p.x * 2.3 + 0.35 * sin(p.y * 0.35 + p.x), v = p.y * 0.34 + t * 1.25;
  float thr = smoothstep(0.52, 0.97, sin(th * 2.6 + sin(floor(th * 0.83) * 7.3 + v * 0.35) * 0.7) * 0.5 + 0.5) * smoothstep(0.15, 0.8, 0.5 + 0.5 * sin(v * 2.1 + floor(th * 0.83) * 11.7));
  o = over(o, PAPER * 1.05, fall * 0.80); o = over(o, vec3(0.20, 0.27, 0.31), fall * (thr * 0.62 + 0.07)); o = over(o, vec3(0.16, 0.30, 0.38), fall * 0.20 * smoothstep(7.5, 2.0, p.y) * (0.6 + 0.4 * g));
  // posts: vermilion, wet on one side, standing in drums of stone
  for (int i = 0; i < 2; i++) {
    float f = float(i), x = f < 0.5 ? 3.9 : 9.2, top = f < 0.5 ? 15.6 : 10.4, d = ax - x, w = 0.36 - 0.03 * f, side = p.x > 0.0 ? d : -d;
    float in_ = (1.0 - smoothstep(w - 0.04, w, abs(d + 0.02 * g))) * step(p.y, top) * step(0.0, p.y);
    o = over(o, mix(LACQ * 1.25, LACQ * 0.42, smoothstep(-0.6, 1.0, side / w + 0.35 * g)), in_ * 0.98); o = over(o, SOOT, in_ * smoothstep(0.55, 0.9, sin(side * 60.0 + sin(p.y * 0.9) * 2.0)) * smoothstep(0.0, 0.3, side) * 0.35);
    o = over(o, SOOT, (1.0 - smoothstep(0.04, 0.075, abs(abs(d) - w))) * step(p.y, top) * (0.55 + 0.45 * sin(p.y * 0.7 + x + p.x)));
    float st = box(vec2(d, p.y), vec2(0.0, 0.45), vec2(0.62, 0.5)); o = over(o, mix(vec3(0.20, 0.215, 0.22), PAPER * 0.7, smoothstep(0.4, -0.5, side + 0.3 * g)), 1.0 - smoothstep(-0.04, 0.0, st)); o = over(o, SOOT, (1.0 - smoothstep(0.03, 0.07, abs(st))) * 0.85);
  }
  // beams across, with a painted band between
  float mid = step(ax, 3.9), wing = step(3.9, ax) * step(ax, 9.5);
  for (int i = 0; i < 4; i++) {
    float f = float(i), y = f < 0.5 ? 9.3 : f < 1.5 ? 12.4 : f < 2.5 ? 7.1 : 9.4, on = f < 1.5 ? mid : wing, d = abs(p.y - y - 0.03 * sin(p.x * 0.8)) - 0.27;
    o = over(o, mix(LACQ * 1.1, LACQ * 0.5, 0.5 + 0.5 * g), on * (1.0 - smoothstep(-0.03, 0.0, d))); o = over(o, SOOT, on * (1.0 - smoothstep(0.03, 0.07, abs(d))) * 0.85);
    float e = smoothstep(0.1, 0.16, abs(abs(fract(p.x * 0.42) - 0.5) - 0.2)); o = over(o, vec3(0.10, 0.27, 0.30), on * (1.0 - smoothstep(-0.14, -0.10, d)) * (1.0 - e) * 0.9);
  }
  float lat = wing * step(7.4, p.y) * step(p.y, 9.1); o = over(o, LACQ * 0.55, lat * (1.0 - smoothstep(0.05, 0.09, min(abs(fract(p.x * 1.3) - 0.5) / 1.3, abs(fract(p.y * 1.3) - 0.5) / 1.3))) * 0.8);
  o = roof(o, p, vec2(-8.0, 10.9), 4.2, 1.9, g); o = roof(o, p, vec2(8.0, 10.9), 4.2, 1.9, g);
  o = roof(o, p, vec2(0.0, 13.6), 5.6, 1.7, g); o = roof(o, p, vec2(0.0, 17.0), 6.6, 2.4, g);
  // the board
  float bd = box(p, vec2(0.0, 10.85), vec2(2.15, 1.02)); o = over(o, vec3(0.030, 0.050, 0.085), 1.0 - smoothstep(-0.03, 0.0, bd)); o = over(o, LACQ * 1.1, 1.0 - smoothstep(0.05, 0.09, abs(bd + 0.02))); o = over(o, SOOT, (1.0 - smoothstep(0.02, 0.05, abs(bd - 0.1))) * 0.9);
  o = over(o, vec3(0.78, 0.56, 0.20) * (0.85 + 0.25 * g), (1.0 - smoothstep(0.050, 0.075, name(p - vec2(0.0, 10.85)) + 0.012 * g)) * 0.97);
  if (uFish.w > 0.01) {
    float cw = cos(uFish.z), sw = sin(uFish.z); vec2 q = p - uFish.xy; q = vec2(q.x * cw + q.y * sw, q.y * cw - q.x * sw) / 13.0; float s = 0.45 - q.x, w = 0.11 * pow(max(sin(3.14159 * pow(clamp(s / 0.96, 0.0, 1.0), 0.62)), 0.0), 0.7) + 0.13 * smoothstep(0.86, 1.25, s);
    o.rgb = mix(o.rgb, SOOT * 0.7, (1.0 - smoothstep(0.35, 1.25, abs(q.y) / max(w, 0.02) + 0.12 * g)) * step(0.0, s) * (1.0 - smoothstep(1.1, 1.3, s)) * min(1.0, uFish.w / 11.0) * 0.72);
  }
  // spray: bare paper over the top of it, and where the water comes down
  float mist = smoothstep(16.6, 20.4, p.y + 1.3 * inkGrain(p * vec2(0.28, 0.5) + vec2(t * 0.06, 0.0)) + 0.5 * g) + 0.75 * (1.0 - smoothstep(0.0, 2.2, p.y + 0.9 * inkGrain(p * vec2(0.5, 0.7) - vec2(0.0, t * 0.25)))) * (1.0 - smoothstep(6.5, 9.0, ax)) * (1.0 - 0.8 * uTurn);
  o.rgb = mix(o.rgb, PAPER * 1.04, clamp(mist, 0.0, 1.0) * 0.94); o.a *= 1.0 - smoothstep(18.6, 21.6, p.y + 1.2 * g);
  if (o.a < 0.01) discard;
  gl_FragColor = o;
  #include <colorspace_fragment>
}`;
export const ROCK_FRAG = /* glsl */ `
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

interface Fish { fear: number; from: number; x: number; d: number; way: number; v: number; len: number; kind: number; seed: number; t: number; bend: number; pool: Pool }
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
  leap: { x: number; y: number; z: number; len: number; way: number; bend: number; a: number; turn: number; roll: number } | null = null;

  /** those that leap in the rapids (carps.ts says where) */
  /** the garden is open: the pool under the road is not looked at meanwhile */
  shut = false;
  /** lying on the water in there: x, y, z, len, way, bend, t, kind, seed, alpha */
  readonly laid: number[][] = [];
  /** the walls with a gate in them: where it is, and the wall's own alpha */
  readonly gates: { x: number; y: number; see: THREE.IUniform }[] = [];
  private flats: THREE.Mesh[] = [];
  /** the Dragon Gate, which turns with the picture */
  arch: { m: THREE.Mesh; turn: THREE.IUniform; fish: THREE.IUniform; x: number; y: number; z: number; u: number } | null = null;
  /** the world after the run has the real things in their place */
  off = false;
  rest(): void { this.off = true; this.root.visible = false; }
  /** the great one is somewhere else just now (it is leaping) */
  away = false;
  turnArch(yaw: number): void { const a = this.arch; if (!a) return; const k = Math.min(1, Math.abs(Math.sin(yaw))); a.m.rotation.y = yaw; a.m.position.z = a.z + (8.5 - a.z) * k; a.turn.value = k; }
  readonly leapers: { x: number; y: number; len: number; way: number; bend: number; t: number }[] = [];

  private body = new KoiBody(3);
  constructor(private run: Run) {
    const p: number[] = [], idx: number[] = [];
    for (let i = 0; i < COLS; i++) { const s = -0.05 + 1.27 * i / (COLS - 1); p.push(s, -0.3, 0, s, 0.3, 0); }
    for (let i = 0; i < COLS - 1; i++) idx.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
    const g = this.geo = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(idx);
    this.a = ['aAt', 'aWay', 'aHow'].map((n) => { const q = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4); q.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, q); return q; });
    const m = new THREE.Mesh(g, this.mat(FISH_VERT, FISH_FRAG, {})); m.frustumCulled = false; m.renderOrder = 2; this.root.add(m, this.body.root);
    const b = new Brush(31);
    for (const [u0, u1, y, deep] of sheet().spots.clear ?? []) this.pool(bx(u1) - 1, bx(u0) + 2, y, deep);
    for (const [u0, u1, y] of sheet().spots.pond ?? []) { this.bridge(b, u0, u1, y); this.pool(bx(u1) - 2.5, bx(u0) + 3, y - 0.7, 7.6); }
    this.lines = b.make(true); this.root.add(this.lines.root);
    for (const q of sheet().yard) {
      const x = bx(q.u) + 0.5;
      if (q.kind === 'wall') { const see = { value: 1 }; this.gates.push({ x: x - q.w / 2 + q.moon, y: q.y, see }); this.sheet(x - q.w / 2, q.y, q.w, q.h, 3.4, WALL_FRAG, { uSee: see, uMoon: { value: new THREE.Vector3(q.moon, 2.05, 1.95) }, uPane: { value: new THREE.Vector3(q.pane, 2.35, q.pane ? 0.85 : 0) } }); }
      else if (q.kind === 'gate') { const turn = { value: 0 }, fish = { value: new THREE.Vector4(0, -99, 0, 0) }; this.arch = { m: this.sheet(x - q.w / 2, q.y, q.w, q.h, q.z, GATE_FRAG, { uTurn: turn, uFish: fish }), turn, fish, x, y: q.y, z: q.z, u: q.u }; }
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
    this.flats.push(this.sheet(l, top - deep, r - l, deep, Z - 0.1, POOL_FRAG, {}, true));
    const w = r - l, rnd = (a: number, b: number): number => a + Math.random() * (b - a), put = (x: number, d: number, way: number, len: number, kind: number): void => { this.fish.push({ fear: 0, from: 1, x, d, way, v: 0.5, len, kind, seed: rnd(0, 9), t: rnd(0, 6), bend: 0, pool: o }); };
    put(l + w * 0.46, 3.7, 0.25, 3.5, FISH.KOI);
    for (let n = 1; n < Math.round(w / 24); n++) for (let i = 0; i < 6; i++) put(l + rnd(2, w - 2), rnd(1.8, deep - 2.6), rnd(0, 6), rnd(1, 1.7), i === 5 ? FISH.DARK : FISH.RED);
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
  private still = 0;
  private fell = 0;
  /** Something hits the water or the planks over it: whoever is near darts off. */
  startle(x: number, y: number, r = 4.5): void { for (const f of this.fish) if (Math.abs(f.x - x) < r && y < f.pool.top + 5 && y > f.pool.top - 9) { f.fear = 1; f.from = Math.sign(f.x - x) || 1; } }
  private n = 0;
  private put(x: number, y: number, z: number, len: number, way: number, bend: number, t: number, kind: number, seed: number, a: number, down = 1, back = 1): void {
    if (this.n >= MOST) return;
    const i = this.n++ * 4, [p, w, h] = this.a; p.array.set([x, y, z, len], i); w.array.set([way, bend, t, kind], i); h.array.set([seed, a, down, back], i);
  }

  update(dt: number): void {
    const p = this.run.player; this.n = 0;
    this.still = Math.abs(p.vel.x) < 0.4 ? this.still + dt : 0;
    // you came down hard, just over them
    if (p.onGround && this.fell < -9) this.startle(p.pos.x, p.pos.y); this.fell = p.onGround ? 0 : p.vel.y;
    for (const m of this.flats) m.visible = !this.shut;
    this.body.begin();
    for (const q of this.laid) {
      if (q[7] >= FISH.SHADOW) { this.put(q[0], q[1], q[2], q[3], q[4], q[5], q[6], q[7], q[8], q[9], 2); continue; }
      // (its back is just out of the water)
      this.body.put({ x: q[0], y: q[1] - 0.05 - q[3] * 0.105, z: q[2], len: q[3], h: [Math.cos(q[4]), 0, -Math.sin(q[4])], u: [0, 1, 0], left: q[5], t: q[6], kind: q[7], seed: q[8], a: q[9], water: q[1] });
    }
    if (!this.shut) for (const f of this.fish) {
      if (Math.abs(f.x - p.pos.x) > 40) continue;
      f.t += dt * (3 + f.v * 3.4); f.fear = Math.max(0, f.fear - dt * 0.8);
      // idle ways: a slow turn now and then, back from the edge, nearer to whoever stands still
      const o = f.pool, ex = f.x < o.l + 2.4 ? 1 : f.x > o.r - 2.4 ? -1 : 0, ey = f.d < 1.7 ? -1 : f.d > o.deep - 2.4 ? 1 : 0;
      let turn = Math.sin(f.t * 0.11 + f.seed * 5) * 0.35;
      if (ex || ey) { const to = Math.atan2(ey || Math.sin(f.way) * 0.2, ex || Math.cos(f.way)); turn = Math.sin(to - f.way) * 1.4 || 0.8; }
      let want = f.kind === FISH.KOI ? 0.55 : 0.7; const to = (a: number, k: number): void => { turn = Math.sin(a - f.way) * k || k * 0.5; }, dx = p.pos.x - f.x;
      const by = p.pos.x > o.l - 3 && p.pos.x < o.r + 3 && p.pos.y > o.top - 2 && p.pos.y < o.top + 9;
      if (f.fear > 0 && !ex && !ey) { to(Math.atan2(f.d < 3.6 ? 0.4 : -0.4, f.from), 5); want = 0.6 + 3.4 * f.fear; } else if (by && f.kind === FISH.KOI) {
        // it keeps pace with you, a little ahead, and nobody says why
        const lead = Math.sign(p.vel.x) * Math.min(3, Math.abs(p.vel.x)), gx = Math.max(o.l + 2.6, Math.min(o.r - 2.6, p.pos.x + lead)) - f.x, gy = f.d - Math.min(3.4, o.deep * 0.41), l = Math.hypot(gx, gy);
        if (l > 1.6) { to(Math.atan2(gy, gx), 2.6); want = Math.min(5.2, 0.5 + l * 0.8); }
      } else if (by && this.still > 1.6 && Math.abs(dx) < 7 && Math.abs(dx) > 1.2) { to(Math.atan2(f.d - 3, dx), 1.1); want = 0.95; }
      for (const q of this.fish) { if (q === f || q.pool !== o) continue; const ax = f.x - q.x, ay = q.d - f.d, l = Math.hypot(ax, ay), near = (q.len + f.len) * 0.42; if (l < near && q.len >= f.len) { const t2 = Math.atan2(ay, ax); turn += Math.sin(t2 - f.way) * 1.6 * (1 - l / near); f.v += dt * 1.2; } }
      f.bend += (turn * 0.7 - f.bend) * Math.min(1, dt * 2); f.way += turn * dt; f.v += (want - f.v) * Math.min(1, dt * (f.fear > 0 ? 7 : 1.8));
      f.x += Math.cos(f.way) * f.v * dt; f.d -= Math.sin(f.way) * f.v * dt * FLAT;
    }
    if (!this.shut) for (const f of this.fish) if (Math.abs(f.x - p.pos.x) < 30 && !(this.away && f.kind === FISH.KOI)) this.put(f.x - 0.34, f.pool.top - f.d - 0.42, Z - 0.02, f.len, f.way, f.bend, f.t, FISH.SHADOW, f.seed, 1);
    if (!this.shut) for (const f of this.fish) if (Math.abs(f.x - p.pos.x) < 30 && !(this.away && f.kind === FISH.KOI)) {
      if (f.kind !== FISH.KOI) this.put(f.x, f.pool.top - f.d, Z, f.len, f.way, f.bend, f.t, f.kind, f.seed, 0.95);
      else this.body.put({ x: f.x, y: f.pool.top - f.d, z: Z + 0.3, len: f.len, h: [Math.cos(f.way), Math.sin(f.way), 0], u: [0, 0, 1], left: f.bend, t: f.t, kind: f.kind, seed: f.seed, a: 1, flat: FLAT });
    }
    if (!this.shut) for (const [x, y, s, k] of this.pads) if (Math.abs(x - p.pos.x) < 30) { const q = Math.sin(this.run.t * 0.5 + x) * 0.03; if (k === FISH.PAD) this.put(x - 0.2, y - 0.25, Z + 0.01, s * 2, 0, 0, 0, FISH.SHADOW, 0, 0.5); this.put(x + q, y, Z + (k === FISH.PAD ? 0.02 : 0.03), s * 2, x % 6, 0, 0, k, x % 3, 1); }
    const fly = (x: number, y: number, z: number, len: number, way: number, turn: number, bend: number, t: number, kind: number, seed: number, a: number, roll = 0): void => {
      const c = Math.cos(way), q = Math.sin(way), up = c < 0 ? -1 : 1, ct = Math.cos(turn), st = Math.sin(turn);
      this.body.put({ x, y, z, len, h: [c * ct, q, c * st], u: [-q * ct * up, c * up, -q * st * up], up: bend * up, t, kind, seed, a, roll });
    };
    for (const q of this.leapers) fly(q.x, q.y, 8.2, q.len, q.way, 0, q.bend, q.t, FISH.RED, q.x % 7, 1 - 0.75 * this.run.view.swing.k);
    const l = this.leap, arch = this.arch;
    if (l) fly(l.x, l.y, l.z, l.len, l.way, l.turn, l.bend, this.run.t * 9, FISH.KOI, 2, l.a, l.roll);
    if (arch) { // its shadow goes over the roofs, below and behind it
      const v = arch.fish.value as THREE.Vector4, w = arch.m.rotation.y, ax = Math.cos(w), az = -Math.sin(w);
      if (!l) v.set(0, -99, 1, 0); else { const c = Math.cos(l.way), hx = c * (Math.cos(l.turn) * ax + Math.sin(l.turn) * az), hy = Math.sin(l.way), near = Math.abs((l.x - arch.m.position.x) * az - (l.z - arch.m.position.z) * ax); v.set((l.x - arch.m.position.x) * ax + (l.z - arch.m.position.z) * az, l.y - arch.y - 3.1 - near * 0.1, Math.atan2(hy, hx), l.a * Math.max(0, 1 - near / 15) * (1 + l.len)); }
    }
    this.body.end();
    this.geo.instanceCount = this.n; for (const q of this.a) q.needsUpdate = true;
  }
  /** where it went, as one dry stroke */
  trail(x: number, y: number, z: number, len: number, way: number, bend: number, a: number): void { this.put(x, y, z, len, way, bend, 0, FISH.TRAIL, 1, a, 0); this.geo.instanceCount = this.n; }
  dispose(): void { this.body.dispose(); this.root.removeFromParent(); this.root.traverse((m) => (m as THREE.Mesh).geometry?.dispose()); for (const m of this.mats) m.dispose(); }
}
