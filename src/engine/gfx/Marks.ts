// What a blow leaves in the air for a moment: a cut, a splash, a wash, a ring, a
// seal. One small pool and one instanced draw, in the main
// world and in every rift. In the scroll they
// are ink (soft hairs, bleeding rims); elsewhere the same shapes are laid on the
// grid of the blocks' own pixels, in the colours of the place. No light is added
// to the picture: a mark is paint, never a glare.

import * as THREE from 'three';

/** (the clocktower's own: a clock's hand on its way, the twelve marks, a wheel, a single mark; and for the places that are
 *  made of things: one piece of it in the air, a bow of them one after the other, a place where something breaks) */
export const M = { CUT: 0, SPLAT: 1, WASH: 2, RING: 3, SEAL: 4, HAND: 5, DIAL: 6, GEAR: 7, TICK: 8, PIECE: 9, BOW: 10, BREAK: 11 } as const;
/** what a PIECE, a BOW and a BREAK is made of (goes into `dry`) */
export const OF = { TILE: 0, CHAIN: 1, STITCH: 2, SPRING: 3, BLOCK: 4, BUTTON: 5, TUFT: 6, MATCH: 7 } as const;
export interface Mark {
  kind: number;
  x: number; y: number; z: number;
  /** which way it runs (the world's own directions; it is drawn square to the eye) */
  dx?: number; dy?: number; dz?: number;
  /** length and height, in blocks */
  w: number; h: number;
  /** a cut: how far its middle bulges to the left of its way (-1..1); a hand: how far it goes round (radians, its way in
   *  the middle); a wheel: how fast it turns */
  bend?: number;
  /** seconds until it is gone, seconds before it begins */
  life: number; wait?: number;
  /** size at the end (default 1) */
  grow?: number;
  /** colour (sRGB) and how much of it covers */
  color: number; a?: number;
  /** pixels to a block (0: no grid, as a brush leaves it) */
  grid?: number;
  /** 0 full and wet, 1 hardly any paint in the brush; a hand: seconds it is caught for half way; a dial: how many of the twelve (0..1) */
  dry?: number;
  /** lies on the ground */
  flat?: boolean;
  /** goes along with somebody */
  on?: { x: number; y: number; z: number };
}

const N = 72;
const VERT = /* glsl */ `
attribute vec4 iPos;   // middle, seed
attribute vec4 iDir;   // way, kind (+ 16: lies on the ground)
attribute vec4 iSize;  // half length, half height, bend, cover
attribute vec4 iCol;   // colour, share of its life
attribute vec3 iEx;    // pixels to a block, dryness, seconds since it began
varying vec2 vP;
flat varying vec4 vS;
flat varying vec4 vC;
flat varying vec4 vE;
flat varying vec2 vH;
void main() {
  bool lies = iDir.w > 15.5;
  vec3 right = lies ? vec3(1.0, 0.0, 0.0) : vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 up = lies ? vec3(0.0, 0.0, -1.0) : vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec2 d = vec2(dot(right, iDir.xyz), dot(up, iDir.xyz));
  float l = length(d);
  d = l > 0.05 ? d / l : vec2(1.0, 0.0);
  vP = position.xy * 2.0;
  vec2 q = vP * iSize.xy;
  // (on a grid the picture stays upright: only the way is turned, in the other shader)
  q = vec2(d.x * q.x - d.y * q.y, d.y * q.x + d.x * q.y);
  vS = vec4(iPos.w, mod(iDir.w, 16.0), iSize.z, iSize.w);
  vC = iCol; vE = vec4(iEx, d.x < 0.0 ? -1.0 : 1.0); vH = iSize.xy;
  vec4 p = viewMatrix * vec4(iPos.xyz + right * q.x + up * q.y, 1.0);
  gl_Position = projectionMatrix * p;
}`;
const FRAG = /* glsl */ `
varying vec2 vP;
flat varying vec4 vS;
flat varying vec4 vC;
flat varying vec4 vE;
flat varying vec2 vH;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float soft(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
vec2 turn(vec2 p, float w) { float c = cos(w), s = sin(w); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }
// one thing, 'u' blocks wide, in the middle of q; what it covers, and its light and dark sides
float thing(vec2 q, float of, float u, float px, inout vec3 col) {
  vec2 b = abs(q); float h = u * 0.5, a = 0.0;
  if (of < 0.5) { // a roof tile: straight above, round below
    a = step(b.x, h * 0.88) * step(q.y, h) * step(length(vec2(q.x, min(q.y + h * 0.1, 0.0))), h * 0.9);
    col *= q.y > h - px * 1.3 ? 1.45 : length(vec2(q.x, min(q.y + h * 0.1, 0.0))) > h * 0.9 - px * 1.2 ? 0.5 : 1.0;
  } else if (of > 3.5 && of < 4.5) { // a block: lit above and to one side
    a = step(max(b.x, b.y), h * 0.92); col *= q.y > h * 0.92 - px * 1.2 || q.x < -h * 0.92 + px * 1.2 ? 1.4 : q.y < -h * 0.92 + px * 1.2 || q.x > h * 0.92 - px * 1.2 ? 0.5 : 1.0;
  } else if (of > 4.5 && of < 5.5) { // a button, two holes in it
    float r = length(q); a = step(r, h * 0.95) * step(px * 0.8, length(vec2(b.x - h * 0.3, q.y))); col *= r > h * 0.95 - px * 1.2 ? 0.55 : r > h * 0.62 && r < h * 0.62 + px ? 1.3 : 1.0;
  } else if (of > 5.5 && of < 6.5) { // a tuft of cotton wool
    float r = length(q) / h, n = soft(q / u * 5.0 + vS.x * 9.0); a = step(r, 0.62 + 0.36 * n); col *= 0.8 + 0.3 * smoothstep(-0.6, 0.7, q.y / h);
  } else { // a match: a stick and its head
    a = max(step(b.y, px * 0.7) * step(b.x, h), step(length(vec2((q.x - h * 0.8) * 0.8, q.y)), px * 1.5)); if (q.x > h * 0.55) col = vec3(0.42, 0.06, 0.03);
  }
  return a;
}
float piece(vec2 q, float of, float px, inout vec3 col) {
  float k = vC.a; q = turn(q, vS.z * vE.z + vS.x * 6.283);
  return thing(q, of, min(vH.x, vH.y) * 1.3, px, col) * step(hash(floor(q / px) + vS.x), 1.3 - smoothstep(0.6, 1.0, k) * 1.3);
}
// a bow of things: they come one after the other, and go the same way, off to above
float bow(vec2 q, float of, float px, inout vec3 col) {
  float L = vH.x * 0.94, k = vC.a, secs = vE.z, up = vE.w, a = 0.0; vec3 base = col;
  if (of > 2.5 && of < 3.5) { // a spring, let go
    float t = q.x / L, run_ = min(1.0, secs * 11.0), w = (t + 1.0) * 0.5 / max(run_, 0.05), A = vH.y * 0.42 * (1.0 - 0.45 * w), ph = w * 9.0, tri = abs(fract(ph) - 0.5) * 4.0 - 1.0;
    float y = vS.z * vH.y * (0.5 - t * t) + tri * A; a = step(w, 1.0) * step(0.0, w) * step(abs(q.y - y), px * 0.8 + A * 9.0 / L * px * 1.1);
    if (fract(ph) > 0.5) col *= 0.5;
    return a * step(hash(floor(q / px) + vS.x), 1.25 - smoothstep(0.5, 1.0, k) * 1.25);
  }
  float u = of < 0.5 ? 0.27 : of < 1.5 ? 0.24 : of < 2.5 ? 0.25 : 0.3, n = max(2.0, floor(2.0 * L / u)), i0 = floor((q.x + L) / (2.0 * L) * n); u = 2.0 * L / n;
  for (float j = -1.0; j < 1.5; j += 1.0) {
    float i = i0 + j; if (i < 0.0 || i > n - 0.5) continue;
    float f = (i + 0.5) / n, x = (f * 2.0 - 1.0) * L, on = secs - f * 0.085, off = max(0.0, k - 0.34 - 0.3 * f); if (on < 0.0) continue;
    float y = vS.z * vH.y * (0.5 - x * x / (L * L)), sl = atan(-2.0 * vS.z * vH.y * x / (L * L)), h = hash(vec2(i, vS.x));
    vec2 o = turn(q - vec2(x, y), -sl * 0.85); vec3 c = base; float s = 0.0;
    if (of > 1.5 && of < 2.5) { s = step(abs(o.x), u * 0.34) * step(abs(o.y), px * 0.8); if (i > n - 1.5) { s = max(s, step(abs(o.x), u * 0.7) * step(abs(o.y), px * 0.6)); c *= 1.25; } s *= step(off, 0.02 + 0.3 * h); }
    else if (of > 0.5 && of < 1.5) { // links, flat and on edge by turns
      if (mod(i, 2.0) < 0.5) { vec2 b = vec2(o.x / (u * 0.82), o.y / (u * 0.46)); float r = length(b); s = step(r, 1.0) * step(1.0 - px * 1.9 / (u * 0.6), r); c *= o.y > 0.0 ? 1.25 : 0.7; }
      else { s = step(abs(o.x), u * 0.72) * step(abs(o.y), px * 0.85); c *= 0.62; }
      s *= step(off, 0.02 + 0.3 * h);
    } else {
      o.y -= up * (off * off * 5.0 * (0.6 + h) + (of > 3.5 ? (mod(i, 2.0) - 0.5) * u * 0.5 * up : 0.0)); o = turn(o, off * (h - 0.5) * 9.0);
      s = thing(up < 0.0 ? -o : o, of, u * 1.06, px, c);
      // (a block is an outline first)
      if (of > 3.5 && on < 0.05) { s *= step(u * 0.36, max(abs(o.x), abs(o.y))); c = vec3(0.93, 0.9, 0.82); }
      s *= step(hash(floor(o / px) + i), 1.2 - off * 3.2);
    }
    if (s > a) { a = s; col = c; }
  }
  return a;
}
// it meets something and that gives way: cracks first, then the pieces part and fall up (that is: along the mark's own way)
float broken(vec2 q, float of, float px, inout vec3 col) {
  float R = vH.x, k = vC.a, s = smoothstep(0.06, 1.0, k), a = 0.0; vec3 base = col;
  if (of < 0.5) {
    for (float i = 0.0; i < 6.5; i += 1.0) {
      float w0 = (i + 0.35 * hash(vec2(i, vS.x))) * 0.8976, w1 = (i + 1.0 + 0.35 * hash(vec2(mod(i + 1.0, 7.0), vS.x))) * 0.8976, m = (w0 + w1) * 0.5, h = hash(vec2(i + 9.0, vS.x));
      vec2 e = vec2(cos(m), sin(m)), o = turn(q - e * R * 0.3 * s - vec2(1.0, 0.0) * R * s * s * (0.35 + 0.5 * h), 0.0);
      float side0 = o.y * cos(w0) - o.x * sin(w0), side1 = o.x * sin(w1) - o.y * cos(w1), far_ = dot(o, e), rim = R * (0.2 + 0.2 * h);
      if (side0 > 0.0 && side1 > 0.0 && far_ < rim) { a = 1.0; float ed = min(min(side0, side1), rim - far_); col = base * (ed < px * 1.1 ? (rim - far_ < px * 1.1 ? 1.3 : 0.45) : 0.85 + 0.3 * h); }
      // a crack that runs on, for a moment
      float l = dot(q, vec2(cos(w0), sin(w0))), b = abs(q.y * cos(w0) - q.x * sin(w0) + (hash(vec2(floor(l / px / 3.0), i)) - 0.5) * px * 2.4);
      if (a < 0.5 && k < 0.4 && l > 0.0 && l < R * (0.6 + 0.38 * h) * min(1.0, vE.z * 22.0) && b < px * 0.6) { a = 0.85; col = base * 0.3; }
    }
  } else if (of < 3.5) { // what it meets is soft: strokes go out too far, and come back
    float w = (floor(atan(q.y, q.x) / 0.7854 + vS.x) - vS.x + 0.5) * 0.7854; vec2 e = vec2(cos(w), sin(w));
    float on = dot(q, e), off = abs(q.x * e.y - q.y * e.x), out_ = R * (0.3 + 0.38 * (1.0 - exp(-7.0 * k) * cos(15.0 * k))), len = R * 0.17 * (1.0 + 1.1 * exp(-9.0 * k));
    a = step(out_ - len, on) * step(on, out_ + len * 0.6) * step(off, px * (1.1 - 0.5 * smoothstep(0.4, 1.0, k)));
    if (off > px * 0.6) col *= 0.7;
  } else {
    float u = R * 0.34;
    for (float i = 0.0; i < 8.5; i += 1.0) {
      vec2 g = vec2(mod(i, 3.0) - 1.0, floor(i / 3.0) - 1.0); float h = hash(vec2(i, vS.x)); if (h < 0.22 && i != 4.0) continue;
      vec2 o = q - g * u * (1.0 + 1.1 * s) + vec2(1.0, 0.0) * R * s * s * (0.3 + 0.5 * h); vec3 c = h > 0.6 ? mix(base, vec3(0.78, 0.7, 0.54), 0.6) : base * (0.85 + 0.3 * h);
      o = turn(o, 1.5708); float t = thing(turn(o, s * (h - 0.5) * 2.0), 4.0, u, px, c);
      if (k < 0.16) { t *= step(u * 0.5 - px * 1.6, max(abs(o.x), abs(o.y))); c = vec3(0.93, 0.9, 0.82); }
      if (t > a) { a = t; col = c; }
    }
  }
  return a * step(hash(floor(q / px) + vS.x), 1.25 - smoothstep(0.62, 1.0, k) * 1.25);
}
void main() {
  float seed = vS.x, kind = vS.y, k = vC.a, secs = vE.z, dry = vE.y, a = 0.0;
  vec2 p = vP;
  float grid = vE.x;
  if (grid > 0.0) p = (floor(p * vH * grid) + 0.5) / (vH * grid);
  vec3 col = vC.rgb;
  float edge = grid > 0.0 ? 0.001 : 0.10;
  if (kind < 0.5) {
    // a cut: a point, a belly early on, and a long end where the hairs part
    float t = p.x * 0.5 + 0.5, bow = vS.z * (0.5 - p.x * p.x), w = 0.44 * pow(max(t, 0.0), 0.22) * pow(max(1.0 - t, 0.0), 0.62) * (1.0 + 0.16 * sin(t * 9.0 + seed * 6.0));
    float v = (p.y - bow * 0.9) / max(w, 0.001);
    a = 1.0 - smoothstep(1.0 - edge * 2.0, 1.0, abs(v));
    // on its way: the brush gets there first, the paint is behind it
    float head = min(1.0, secs * 15.0);
    a *= 1.0 - smoothstep(head - 0.02, head + 0.02, t);
    float hair = soft(vec2(v * 5.5 + seed * 7.0, t * vH.x * 1.7 + seed)) * 0.72 + soft(vec2(v * 13.0 + seed, t * vH.x * 3.0)) * 0.28;
    float gone = dry * (0.18 + 0.62 * t) + smoothstep(0.3, 1.0, k) * 1.05;
    a *= smoothstep(gone - (grid > 0.0 ? 0.001 : 0.16), gone + (grid > 0.0 ? 0.0 : 0.05), hair + 0.06);
    if (grid <= 0.0) col = mix(col, col + 0.10, smoothstep(0.35, 0.9, hair) * 0.35);
  } else if (kind < 1.5) {
    // a splash: an uneven blot, a few streaks thrown out of it and drops beyond them; it dries from the middle
    float r = length(p), s = seed * 40.0;
    vec2 e = p / max(r, 0.001);
    float rim = 0.30 + 0.26 * soft(e * 1.6 + s) + 0.10 * soft(e * 5.0 + s * 1.7);
    float body = 1.0 - smoothstep(rim - edge * 0.45, rim, r);
    a = body * mix(1.0, 0.5 + 0.5 * smoothstep(0.5, 0.95, r / rim), smoothstep(0.08, 0.6, k));
    for (int i = 0; i < 6; i++) {
      float f = float(i), h = hash(vec2(seed * 7.0, f)), b = seed * 6.283 + f * 1.05 + h * 0.9, far = 0.55 + 0.38 * hash(vec2(f, seed * 3.0));
      vec2 d = vec2(cos(b), sin(b)); float on = dot(p, d), off = abs(p.x * d.y - p.y * d.x), z = 0.022 + 0.05 * hash(vec2(seed + 3.0, f));
      a = max(a, (1.0 - smoothstep(z - edge * 0.25, z, length(p - d * far))));
      if (h > 0.45) a = max(a, step(rim * 0.8, r) * step(0.0, on) * (1.0 - smoothstep(0.7, 1.0, off / max((far * 0.9 - on) * 0.13, 0.0001))) * step(on, far * 0.9));
    }
    a *= 1.0 - smoothstep(0.3, 1.0, k + 0.22 * soft(p * 3.0 + s) - 0.08);
  } else if (kind < 2.5) {
    // a wash: pale, spreading, darkest where its edge came to rest
    float n = soft(p * 2.1 + seed * 11.0) * 0.6 + soft(p * 5.0 + seed * 5.0) * 0.4, r = length(p) + (n - 0.5) * 0.55, out_ = 0.72;
    float body = 1.0 - smoothstep(out_ - (grid > 0.0 ? 0.001 : 0.06), out_, r);
    a = body * (0.45 + 0.35 * n + (grid > 0.0 ? 0.0 : 0.5) * smoothstep(out_ - 0.24, out_ - 0.03, r));
    a *= smoothstep(k * 1.25 - 0.45, k * 1.25 - 0.1, n * 0.75 + 0.1);
  } else if (kind < 3.5) {
    // a ring drawn in one go
    float r = length(p), an = fract((atan(p.y, p.x) + seed * 6.283) / 6.283), w = 0.13 * (0.35 + 0.65 * (1.0 - an)) * (1.0 - 0.55 * k), v = (r - 0.82 + 0.02 * sin(an * 9.0)) / max(w, 0.001);
    a = 1.0 - smoothstep(1.0 - edge * 3.0, 1.0, abs(v));
    float hair = soft(vec2(v * 4.5 + seed * 3.0, an * 14.0)), gone = dry * (0.1 + 0.6 * an) + smoothstep(0.35, 1.0, k) * 1.05;
    a *= smoothstep(gone - (grid > 0.0 ? 0.001 : 0.15), gone + 0.04, hair + 0.06) * step(an, min(0.94, secs * 7.0));
  } else if (kind > 8.5) {
    float px = grid > 0.0 ? 1.0 / grid : 0.02, of = vE.y; vec2 Q = p * vH;
    a = kind < 9.5 ? piece(Q, of, px, col) : kind < 10.5 ? bow(Q, of, px, col) : broken(Q, of, px, col);
  } else if (kind > 4.5) {
    float r = length(p), px = grid > 0.0 ? 1.0 / (vH.x * grid) : 0.02;
    if (kind < 5.5) {
      // the hand of a clock: it goes in ticks, and the marks it has passed stay for a moment
      const float T = 0.14;
      float sw = vS.z, q = secs < T * 0.5 ? secs / T : clamp((secs - dry) / T, 0.5, 1.0), n = max(2.0, floor(abs(sw) / 0.5 + 0.5));
      float f = q * n, cur = min(n, floor(f) + smoothstep(0.0, 0.55, fract(f))) / n, th = (cur - 0.5) * sw, an = atan(p.y, p.x);
      vec2 h = vec2(cos(th), sin(th)); float on = dot(p, h), off = abs(p.x * h.y - p.y * h.x);
      if (abs(sw) > 0.2) {
        float s = an / sw + 0.5, i = floor(an * 3.8197 + 0.5), m = abs(an * 3.8197 - i) * 0.2618 * r, big = step(abs(mod(i, 2.0)), 0.5);
        float was = step(0.0, s) * step(s, cur) * (0.3 + 0.7 * smoothstep(-0.75, 0.0, s - cur));
        a = was * 0.9 * (1.0 - smoothstep(0.35, 1.0, k)) * max(step(m, px * (0.5 + 0.35 * big)) * step(0.83 - 0.11 * big, r) * step(r, 0.95), step(abs(r - 0.97), px * 0.55) * 0.65);
      }
      float w = max(px * 0.55, mix(0.06, 0.028, on)), tip = max(px * 0.55, (0.95 - on) * 0.42), ring = length(vec2(on - 0.6, off));
      float body = step(0.2, on) * step(on, 0.8) * step(off, w) * step(0.065, ring) + step(0.8, on) * step(on, 0.95) * step(off, tip) + step(ring, 0.07 + px * 1.1) * step(0.065, ring);
      float rim = step(0.2 - px, on) * step(on, 0.8) * step(off, w + px) + step(0.78, on) * step(on, 0.96) * step(off, tip + px) + step(ring, 0.07 + px * 2.1) * step(0.065 - px, ring);
      float left = 1.0 - smoothstep(0.5, 0.85, k);
      if (body > 0.5) a = max(a, left); else if (rim > 0.5 && left * 0.8 > a) { a = left * 0.8; col *= 0.16; }
    } else if (kind < 6.5) {
      // the twelve marks of a dial, one after the other
      float an = atan(p.x, p.y) / 6.2832; an = fract(an + 1.0 / 24.0) * 12.0;
      float i = floor(an), m = abs(an - i - 0.5) * 0.5236 * r, big = step(mod(i, 3.0), 0.5), u = (i + 0.5) / 12.0;
      a = step(m, px * (0.6 + 0.6 * big)) * step(0.76 - 0.14 * big, r) * step(r, 0.97) * step(u, dry) * step(u, secs * 9.0) * step(k * 1.5 - 0.5, u);
    } else if (kind < 7.5) {
      // a wheel, turning in jerks
      float t = secs * 7.0, an = atan(p.y, p.x) + vS.z * (floor(t) + smoothstep(0.0, 0.4, fract(t))) * 0.3927, tooth = step(0.5, fract(an * 1.2732)), sp = abs(fract(an * 0.6366 + 0.25) - 0.5) * 1.5708 * r;
      a = max(step(r, 0.74 + 0.22 * tooth) * step(0.5, r), max(step(r, 0.24) * step(0.1, r), step(sp, px * 0.9) * step(r, 0.55) * step(0.1, r)));
      if (r > 0.64 + 0.22 * tooth || r < 0.5 + px) col *= 0.45;
      a *= step(hash(floor(p / px) + seed), 1.3 - smoothstep(0.55, 1.0, k) * 1.3);
    } else a = step(k, 0.35 + 0.65 * hash(vec2(floor(p.x * 3.0), seed))) * (1.0 - 0.6 * k);
  } else {
    // a seal: a stamped square, a few strokes left bare in it
    vec2 q = abs(p); float n = soft(p * 9.0 + seed * 20.0);
    a = (1.0 - smoothstep(0.84, 0.92, max(q.x, q.y) + (n - 0.5) * 0.10));
    float bare = max(max(step(abs(p.x + 0.38), 0.075) * step(abs(p.y), 0.56), step(abs(p.x - 0.3), 0.075) * step(abs(p.y + 0.06), 0.5)), max(step(abs(p.y - 0.5), 0.075) * step(abs(p.x - 0.1), 0.5), step(abs(p.y + 0.12), 0.07) * step(abs(p.x), 0.4)));
    a *= (1.0 - bare) * smoothstep(0.12, 0.3, n + 0.12) * (1.0 - smoothstep(0.65, 1.0, k));
  }
  a *= vS.w;
  if (a < 0.01) discard;
  gl_FragColor = vec4(col, a);
  #include <colorspace_fragment>
}`;

const LIN = new Map<number, THREE.Color>();
const lin = (h: number): THREE.Color => { let c = LIN.get(h); if (!c) LIN.set(h, c = new THREE.Color(h)); return c; };
export interface Live extends Mark { t: number; seed: number }

export class Marks {
  private list: Live[] = [];
  private mesh: THREE.Mesh;
  private geo = new THREE.InstancedBufferGeometry();
  private A = [4, 4, 4, 4, 3].map((n) => new Float32Array(N * n));
  private attrs: THREE.InstancedBufferAttribute[];
  constructor(scene: THREE.Scene) {
    this.geo.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
    this.geo.setIndex([0, 1, 2, 0, 2, 3]);
    this.attrs = ['iPos', 'iDir', 'iSize', 'iCol', 'iEx'].map((name, i) => { const at = new THREE.InstancedBufferAttribute(this.A[i], i < 4 ? 4 : 3); at.setUsage(THREE.DynamicDrawUsage); this.geo.setAttribute(name, at); return at; });
    this.geo.instanceCount = 0;
    this.mesh = new THREE.Mesh(this.geo, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 7; this.mesh.visible = false;
    scene.add(this.mesh);
  }
  get count(): number { return this.list.length; }
  /** (what comes back may be changed while it lasts) */
  add(m: Mark): Live {
    if (this.list.length >= N) this.list.shift();
    const l: Live = { ...m, x: m.x - (m.on?.x ?? 0), y: m.y - (m.on?.y ?? 0), z: m.z - (m.on?.z ?? 0), t: -(m.wait ?? 0), seed: Math.random() };
    this.list.push(l);
    return l;
  }
  /** `light`: how bright the place is (paint does not shine at night) */
  update(dt: number, light = 1): void {
    const l = this.list;
    for (let i = l.length - 1; i >= 0; i--) if ((l[i].t += dt) >= l[i].life) l.splice(i, 1);
    const [pos, dir, size, col, ex] = this.A;
    let n = 0;
    for (const m of l) {
      if (m.t < 0) continue;
      const o = n * 4, k = m.t / m.life, c = lin(m.color), pop = m.kind === M.CUT || m.kind >= M.HAND ? 1 : m.kind === M.SEAL ? 1 + 0.35 * Math.max(0, 1 - m.t / 0.06) : 0.55 + 0.45 * (1 - (1 - Math.min(1, m.t / 0.09)) ** 3), g = pop * (1 + ((m.grow ?? 1) - 1) * (1 - (1 - k) ** 2)) / 2;
      pos[o] = m.x + (m.on?.x ?? 0); pos[o + 1] = m.y + (m.on?.y ?? 0); pos[o + 2] = m.z + (m.on?.z ?? 0); pos[o + 3] = m.seed;
      dir[o] = m.dx ?? 0; dir[o + 1] = m.dy ?? 0; dir[o + 2] = m.dz ?? 0; dir[o + 3] = m.kind + (m.flat ? 16 : 0);
      size[o] = m.w * g; size[o + 1] = m.h * g; size[o + 2] = m.bend ?? 0; size[o + 3] = m.a ?? 1;
      col[o] = c.r * light; col[o + 1] = c.g * light; col[o + 2] = c.b * light; col[o + 3] = k;
      ex[n * 3] = m.grid ?? 0; ex[n * 3 + 1] = m.dry ?? 0.4; ex[n * 3 + 2] = m.t;
      n++;
    }
    this.geo.instanceCount = n; this.mesh.visible = n > 0;
    if (n) this.attrs.forEach((a) => { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; });
  }
  clear(): void { this.list.length = 0; }
  dispose(): void { this.mesh.removeFromParent(); this.geo.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}
