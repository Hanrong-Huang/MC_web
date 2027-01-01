// The Keepsake Beds (忆层): what the land remembers. Earth laid down in layers and
// wound into folds, a hill of them with lanes between; and in the walls the prints of
// all that ever went by. Ill, the layers have slipped: every print is torn in two,
// and half of it sits on a slab that has come loose. Pushed back to where its print
// goes on, the slab sinks in and the fold about it is whole again.

import { type Chunk, CX, CZ } from '../Chunk';
import { hash2, hash3, mulberry32, smoothstep } from '../Noise';
import { clear, put } from './grow';
import { N } from './ids';
import type { LandGen } from './LandGen';

const { abs, atan2, cos, floor, hypot, max, min, PI, round, sin, sqrt, tanh } = Math;
/** how big a hill of folds is, and where you stand at its foot */
export const HILL = 36, FOOT = 45;
const BEDS = 150; // (LandGen's own)
/** the hill's own grid, from its middle */
const E = 44, W = 2 * E + 1;
/** height of the hill, and of the rise you see it from; how far off that stands */
const HIGH = 15, RISE = 21;
export const OFF = 58;
/** a print: so wide and so high, torn down its middle; the slab carries one half */
export const WIDE = 8, TALL = 6, HALF = 4, DEEP = 3;
/** how far from its place a slab may be */
const FREE = 2;
/** how far before the middle the hill has broken off, and where its two great prints are, to the side */
const CUT = 24, GREAT = [[-17, 0], [17, 1]] as const;

/** Pressed into the walls: a paw, a fish, a leaf, a hand, a boot. */
const PRINTS = [
  ['.##..##.', '.##..##.', '#..##..#', '#.####.#', '..####..', '...##...'],
  ['..###...', '.#####.#', '#.######', '########', '.#####.#', '..###...'],
  ['...##...', '..####..', '.##.###.', '.###.##.', '..####..', '...#....'],
  ['..#.#...', '..#.#.#.', '#.#.#.#.', '#.#####.', '.######.', '..####..'],
  ['.####...', '.#####..', '.#####..', '..###...', '........', '..###...'],
];
const inked = (print: number, a: number, h: number): boolean => PRINTS[print][TALL - 1 - h]?.[a] === '#';

/** A loose slab. Along the wall runs `a`, out of it into the lane `n`; the print starts at
 *  a = 0, its torn-off half belongs at a = HALF and has slid `off` further. */
export interface Slab {
  i: number; key: string; print: number; off: number;
  /** the wall's own corner: a = 0, n = 0 (the face), at the foot */
  x: number; z: number; ax: number; az: number; nx: number; nz: number;
}
/** where a hill is, and the side its rise stands on; `p`: which of two gives way */
export interface Hill { x: number; z: number; dx: number; dz: number; p: number }
export interface Bed {
  key: string; x: number; z: number;
  /** from the middle toward the rise it is seen from */
  dx: number; dz: number;
  slabs: Slab[];
  /** how high it stands over the foot, by column; 0 = a lane one walks in */
  h: Uint8Array;
  /** how the layers run (their level, times 8), and whose slab the column belongs to */
  bend: Int16Array; whose: Uint8Array;
  /** the bottom of a groove between two folds */
  deep: Uint8Array;
}
/** Where a cell of a slab's wall is. */
export const cell = (s: Slab, a: number, n: number): [number, number] => [s.x + s.ax * a + s.nx * n, s.z + s.az * a + s.nz * n];

const kept = new WeakMap<LandGen, Map<string, Bed | null>>();
export function bedIn(g: LandGen, gx: number, gz: number): Bed | null {
  let m = kept.get(g);
  if (!m || m.size > 60) kept.set(g, m = new Map());
  const key = `${gx},${gz}`;
  let b = m.get(key);
  if (b === undefined) m.set(key, b = fold(g, gx, gz, key));
  return b;
}
export function bedsNear(g: LandGen, x: number, z: number, reach: number): Bed[] {
  const out: Bed[] = [];
  for (let gz = floor((z - reach) / BEDS); gz <= floor((z + reach) / BEDS); gz++) for (let gx = floor((x - reach) / BEDS); gx <= floor((x + reach) / BEDS); gx++) {
    const f = g.hillIn(gx, gz);
    if (f && hypot(f.x - x, f.z - z) < reach) { const b = bedIn(g, gx, gz); if (b) out.push(b); }
  }
  return out;
}
export const slabLoose = (g: LandGen, s: Slab): boolean => g.slipped && !g.mended.has(s.key);
/** Has the land slipped here? (On the open ground between: until every slab is in its place.) */
export function groundSlipped(g: LandGen, x: number, z: number): boolean {
  if (!g.slipped) return false;
  for (const b of bedsNear(g, x, z, HILL + 6)) return slabLoose(g, b.slabs[b.whose[at(x - b.x, z - b.z)]]);
  return true;
}
const at = (x: number, z: number): number => (max(-E, min(E, z)) + E) * W + max(-E, min(E, x)) + E;

const SIDES = [[1, 0], [0, 1], [-1, 0], [0, -1]];
/** Wind a hill of folds. */
function fold(g: LandGen, gx: number, gz: number, key: string): Bed | null {
  const f = g.hillIn(gx, gz);
  if (!f) return null;
  const r = mulberry32((hash2(g.seed ^ 0x7810, gx, gz) * 4294967296) | 0);
  const { dx, dz } = f;
  // folds: noise with only one width of wave left in it, over and over, winds itself up
  let v: Float32Array = new Float32Array(W * W);
  for (let i = 0; i < v.length; i++) v[i] = r() - 0.5;
  for (let n = 0; n < 5; n++) { v = wave(v); if (n < 4) for (let i = 0; i < v.length; i++) v[i] = tanh(v[i] * 1.7); }

  // five slabs about the middle, their walls toward it
  const turn = atan2(dz, dx) + PI * 0.2 + (r() - 0.5) * 0.24, order = [0, 1, 2, 3, 4], slabs: Slab[] = [];
  for (let i = 4; i > 0; i--) { const j = floor(r() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  for (let i = 0; i < 5; i++) {
    const a = turn + i * PI * 0.4, q = i === 0 || i === 4 ? 14 : i === 2 ? 17 : 21, X = round(cos(a) * q), Z = round(sin(a) * q);
    const alongX = abs(cos(a)) < abs(sin(a)), nx = alongX ? 0 : X < 0 ? -1 : 1, nz = alongX ? Z < 0 ? -1 : 1 : 0, m = r() < 0.5 ? 1 : -1, ax = alongX ? m : 0, az = alongX ? 0 : m, off = 3 + floor(r() * 3);
    slabs.push({ i, key: `${key}:${i}`, print: order[i], off, x: f.x + X - ax * 6, z: f.z + Z - az * 6, ax, az, nx, nz });
  }
  // what is a lane (1), what a wall that must stay (2)
  const lane = new Uint8Array(W * W), local = (s: Slab, a: number, n: number): number => { const [x, z] = cell(s, a, n); return at(x - f.x, z - f.z); };
  for (let k = CUT - 4; k <= CUT; k++) for (let u = 7; u < 27; u++) for (const q of [u, -u]) lane[at(dx * k - dz * q, dz * k + dx * q)] = 2;
  for (const s of slabs) for (let a = -2; a <= 14; a++) for (let n = -DEEP; n <= 5; n++) lane[local(s, a, n)] = n > 0 ? 1 : 2;
  // the ways in: from the open side to every slab, by the grooves wherever there are some
  const D = new Float64Array(W * W), from = new Int32Array(W * W);
  const way = (to: number, start = at(round(dx * (HILL + 4) - dz * 5), round(dz * (HILL + 4) + dx * 5))): void => {
    D.fill(1e9); from.fill(-1);
    const heap: [number, number][] = [];
    const add = (d: number, i: number): void => { let k = heap.length; heap.push([d, i]); while (k && heap[(k - 1) >> 1][0] > d) { heap[k] = heap[(k - 1) >> 1]; k = (k - 1) >> 1; } heap[k] = [d, i]; };
    const pop = (): [number, number] => { const o = heap[0], l = heap.pop()!; if (heap.length) { let k = 0; for (;;) { let c = 2 * k + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= l[0]) break; heap[k] = heap[c]; k = c; } heap[k] = l; } return o; };
    D[start] = 0; add(0, start);
    while (heap.length) {
      const [d, i] = pop();
      if (d > D[i]) continue;
      if (i === to) break;
      const x = i % W, z = (i / W) | 0;
      for (const [a, b] of SIDES) {
        const X = x + a, Z = z + b, j = Z * W + X;
        if (X < 2 || Z < 2 || X > W - 3 || Z > W - 3 || near(lane, X, Z, 2)) continue;
        const e = d + (lane[j] === 1 ? 0.6 : v[j] < -0.4 ? 1 : 3 + v[j]);
        if (e < D[j]) { D[j] = e; from[j] = i; add(e, j); }
      }
    }
    for (let i = to; i >= 0; i = from[i]) for (let b = -1; b <= 1; b++) for (let a = -1; a <= 2; a++) { const j = i + a + b * W; if (j >= 0 && j < lane.length && lane[j] !== 2) lane[j] = 1; }
  };
  for (const s of [...slabs].sort((p, q) => q.nx * dx + q.nz * dz - p.nx * dx - p.nz * dz)) way(local(s, 5, 4));
  // (and from each to the next one round, so that nobody has to go all the way back)
  for (let i = 0; i < 5; i++) way(local(slabs[(i + 1) % 5], 5, 4), local(slabs[i], 5, 4));

  const h = new Uint8Array(W * W), bend = new Int16Array(W * W), whose = new Uint8Array(W * W), deep = new Uint8Array(W * W);
  for (let z = -E; z <= E; z++) for (let x = -E; x <= E; x++) {
    const i = at(x, z), d = hypot(x, z) + sin(atan2(z, x) * 3 + turn) * 1.6, k = d / HILL, out = x * dx + z * dz;
    let best = 1e9;
    for (const s of slabs) { const [sx, sz] = cell(s, 4, 1), q = hypot(x - sx + f.x, z - sz + f.z); if (q < best) { best = q; whose[i] = s.i; } }
    const crest = lane[i] === 2 && out < CUT - 4 ? 1 : max(0, min(1, (v[i] + 0.4) / 1.5)), full = sqrt(1 - (1 - crest) ** 2.4), dome = k < 1 ? sqrt(1 - k ** 2.8) : 0;
    bend[i] = round((dome * 5 + full * 2.4 + sin(x * 0.11 + turn) * 0.8 + sin(z * 0.09) * 0.7) * 8);
    if (!dome || lane[i] === 1) continue;
    let y = dome * HIGH * (0.36 + 0.64 * full) + full * 3;
    if (lane[i] === 2) y = max(y, TALL + 3);
    // (toward the open side the ground has broken away: a face of bare layers)
    const side = abs(x * dz - z * dx);
    if (out > CUT) continue;
    if (out > CUT - 4 && side > 6 && side < 27) y = max(y, TALL * 2 + 2 + (side < 25 ? full * 2 : 0));
    h[i] = max(1, round(y));
    deep[i] = crest < 0.12 && lane[i] !== 2 ? 1 : 0;
  }
  return { key, x: f.x, z: f.z, dx, dz, slabs, h, bend, whose, deep };
}
const near = (lane: Uint8Array, x: number, z: number, id: number): boolean => { for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (lane[(z + b) * W + x + a] === id) return true; return false; };
/** Only waves of about ten blocks are left; and all of it as strong as before. */
function wave(u: Float32Array): Float32Array {
  const a = blur(u, 1.75), b = blur(u, 2.9);
  let s = 0;
  for (let i = 0; i < a.length; i++) { a[i] -= b[i]; s += a[i] * a[i]; }
  s = sqrt(s / a.length) || 1;
  for (let i = 0; i < a.length; i++) a[i] /= s;
  return a;
}
function blur(u: Float32Array, s: number): Float32Array {
  const R = Math.ceil(s * 2.6), k: number[] = [], t = new Float32Array(u.length), o = new Float32Array(u.length);
  let sum = 0;
  for (let i = -R; i <= R; i++) { const q = Math.exp(-i * i / (2 * s * s)); k.push(q); sum += q; }
  for (let i = 0; i < k.length; i++) k[i] /= sum;
  for (let z = 0; z < W; z++) for (let x = 0; x < W; x++) { let q = 0; for (let i = -R; i <= R; i++) q += k[i + R] * u[z * W + (x + i + W) % W]; t[z * W + x] = q; }
  for (let z = 0; z < W; z++) for (let x = 0; x < W; x++) { let q = 0; for (let i = -R; i <= R; i++) q += k[i + R] * t[((z + i + W) % W) * W + x]; o[z * W + x] = q; }
  return o;
}

const GOOD = [N.BED_UMBER, N.BED_AMBER, N.BED_PALE, N.BED_AMBER], BAD = [N.BED_UMBER_DULL, N.BED_AMBER_DULL, N.BED_PALE_DULL, N.BED_AMBER_DULL];
/** What the hill is made of at a height. Ill, whole strips of it have slid up or down. */
function layer(g: LandGen, b: Bed, x: number, z: number, y: number, ill: boolean): number {
  const slip = ill ? slid(g, b, x, z) : 0, l = floor((y * 8 - b.bend[at(x - b.x, z - b.z)] - slip * 8 + 800) / 23);
  return (ill ? BAD : GOOD)[l & 3];
}
/** How far the strip of ground here has slid (they run across the way one comes). */
function slid(g: LandGen, b: Bed, x: number, z: number): number {
  const u = (x - b.x) * b.dz - (z - b.z) * b.dx;
  return floor(hash2(g.seed ^ 0x7812, floor((u + 200) / 9), b.x) * 6) - 2;
}

/** The hills, their prints and the rise before them, as far as they reach into the chunk. */
export function drawBeds(g: LandGen, c: Chunk): void {
  const bx = c.cx * CX, bz = c.cz * CZ;
  for (const b of bedsNear(g, bx + 8, bz + 8, OFF + 38)) {
    const vx = b.x + b.dx * OFF, vz = b.z + b.dz * OFF;
    for (let z = bz; z < bz + CZ; z++) for (let x = bx; x < bx + CX; x++) {
      const lx = x - b.x, lz = z - b.z;
      const q = hypot(x - vx, z - vz) + sin(atan2(z - vz, x - vx) * 3) * 0.7;
      if (q < 3 + RISE * 1.1) { // the rise: a step at a time to the top, from every side
        const top = min(RISE, floor((3 + RISE * 1.1 - q) / 1.1) + 1), ill = g.slipped;
        for (let y = FOOT - 1; y < FOOT + top; y++) if (y >= FOOT || hypot(lx, lz) > 0) put(c, x, y, z, y === FOOT + top - 1 ? (ill ? N.BED_PALE_DULL : N.BED_PALE) : (ill ? BAD : GOOD)[((y * 8 + 11) / 23 | 0) & 3], true);
        for (let y = FOOT + top; y < FOOT + 30; y++) clear(c, x, y, z);
        continue;
      }
      if (abs(lx) > E || abs(lz) > E || hypot(lx, lz) > HILL + 5) continue;
      const i = at(lx, lz), h0 = b.h[i], ill = slabLoose(g, b.slabs[b.whose[i]]);
      const h = h0 && ill ? max(h0 > TALL + 2 ? TALL + 3 : 1, h0 + slid(g, b, x, z)) : h0;
      for (let y = FOOT - 2; y < FOOT + h; y++) put(c, x, y, z, y === FOOT - 1 && !h ? (ill ? N.ASH_SOIL : N.HEARTH_SOIL) : b.deep[i] && y >= FOOT + h - 2 ? (ill ? N.BED_UMBER_DULL : N.BED_UMBER) : h > 4 && y >= FOOT + h - 2 ? (ill ? N.BED_PALE_DULL : N.BED_PALE) : layer(g, b, x, z, y, ill), true);
      for (let y = FOOT + h; y < FOOT + 34; y++) clear(c, x, y, z);
      if (!h && !ill && hash3(g.seed ^ 0x7813, x, 1, z) < 0.12) put(c, x, FOOT, z, N.EMBERGRASS);
    }
    for (const s of b.slabs) drawSlab(g, c, b, s);
    drawFace(g, c, b);
  }
}
/** One print in its wall: whole and alight, or torn, with the slab standing out into the lane. */
function drawSlab(g: LandGen, c: Chunk, b: Bed, s: Slab): void {
  const loose = slabLoose(g, s), [mx, mz] = cell(s, 5, 0);
  if (abs(mx - c.cx * CX - 8) > 26 || abs(mz - c.cz * CZ - 8) > 26) return;
  for (let h = 0; h < TALL; h++) for (let a = 0; a < WIDE; a++) if (!loose || a < HALF) { const [x, z] = cell(s, a, 0); if (inked(s.print, a, h)) put(c, x, FOOT + h, z, loose ? N.PRINT_DULL : N.PRINT, true); }
  if (!loose) return;
  // the groove it slides in
  for (let h = 0; h < TALL; h++) for (let a = HALF; a < WIDE + s.off + FREE; a++) for (let n = -DEEP + 1; n <= 0; n++) { const [x, z] = cell(s, a, n); clear(c, x, FOOT + h, z); }
  for (const [x, y, z, id] of slabCells(s, s.off)) put(c, x, y, z, id, true);
}
/** Every block of a slab that has slid so far: it stands two out of the wall. */
export function slabCells(s: Slab, off: number): [number, number, number, number][] {
  const out: [number, number, number, number][] = [];
  for (let h = 0; h < TALL; h++) for (let a = 0; a < HALF; a++) for (let n = 0; n < DEEP; n++) { const [x, z] = cell(s, HALF + a + off, n); out.push([x, FOOT + h, z, n === DEEP - 1 && inked(s.print, HALF + a, h) ? N.PRINT_DULL : N.LOOSE]); }
  return out;
}
/** The whole print, alight in its wall, and the groove behind it closed. */
export function wallCells(g: LandGen, b: Bed, s: Slab): [number, number, number, number][] {
  const out: [number, number, number, number][] = [];
  for (let h = 0; h < TALL; h++) for (let a = 0; a < WIDE + s.off + FREE; a++) for (let n = -DEEP + 1; n <= 0; n++) {
    const print = n === 0 && a < WIDE && inked(s.print, a, h);
    if (a < HALF && !print) continue;
    const [x, z] = cell(s, a, n);
    out.push([x, FOOT + h, z, print ? N.PRINT : layer(g, b, x, z, FOOT + h, false)]);
  }
  return out;
}
/** Two great prints on the broken face, twice the size, to be seen from the rise. */
function drawFace(g: LandGen, c: Chunk, b: Bed): void {
  for (const [mid, print] of GREAT) for (let a = 0; a < WIDE * 2; a++) {
    const u = mid - WIDE + a, x = b.x + b.dx * CUT - b.dz * u, z = b.z + b.dz * CUT + b.dx * u, i = at(x - b.x, z - b.z);
    if (x >> 4 !== c.cx || z >> 4 !== c.cz || !b.h[i]) continue;
    const ill = slabLoose(g, b.slabs[b.whose[i]]);
    for (let h = 0; h < TALL * 2; h++) { const y = h + 1 - (ill && a >= WIDE ? 3 : 0); if (y >= 0 && y < b.h[i] - 1 && inked(print, a >> 1, h >> 1)) put(c, x, FOOT + y, z, ill ? N.PRINT_DULL : N.PRINT, true); }
  }
}
/** The way through the lanes of a hill from one spot to another, a block at a time. */
export function lanePath(b: Bed, from: [number, number], to: [number, number], shut: (x: number, z: number) => boolean): [number, number][] {
  const prev = new Int32Array(W * W).fill(-1), s = at(from[0] - b.x, from[1] - b.z), e = at(to[0] - b.x, to[1] - b.z), q = [s];
  prev[s] = s;
  for (let k = 0; k < q.length && prev[e] < 0; k++) {
    const i = q[k], x = i % W, z = (i / W) | 0;
    for (const [dx, dz] of SIDES) {
      const X = x + dx, Z = z + dz, j = Z * W + X;
      if (X < 1 || Z < 1 || X > W - 2 || Z > W - 2 || prev[j] >= 0 || (j !== e && (b.h[j] || shut(X - E + b.x, Z - E + b.z)))) continue;
      prev[j] = i; q.push(j);
    }
  }
  const out: [number, number][] = [];
  if (prev[e] < 0) return out;
  for (let i = e; ; i = prev[i]) { out.push([i % W - E + b.x + 0.5, ((i / W) | 0) - E + b.z + 0.5]); if (i === s) break; }
  out.reverse();
  // (round the corners off)
  return out.map((_, i) => { let x = 0, z = 0, n = 0; for (let k = max(0, i - 2); k <= min(out.length - 1, i + 2); k++) { x += out[k][0]; z += out[k][1]; n++; } return [x / n, z / n]; });
}
/** Is this spot of a hill, or of the rise before it? (Nothing else grows or is built there.) */
export function bedRoom(g: LandGen, x: number, z: number, pad = 0): boolean {
  for (const b of bedsNear(g, x, z, OFF + 32 + pad)) if (hypot(x - b.x, z - b.z) < HILL + 5 + pad || hypot(x - b.x - b.dx * OFF, z - b.z - b.dz * OFF) < 27 + pad) return true;
  return false;
}
/** The best spot to see it all from: the top of the rise. */
export function bedView(b: Bed): { x: number; y: number; z: number } { return { x: b.x + b.dx * (OFF - 2), y: FOOT + RISE, z: b.z + b.dz * (OFF - 2) }; }
/** How much the ground is levelled for a hill and its rise, 0 to 1. */
export function levelled(f: Hill, x: number, z: number): number { return max(1 - smoothstep(44, 60, hypot(x - f.x, z - f.z)), 1 - smoothstep(28, 46, hypot(x - f.x - f.dx * OFF, z - f.z - f.dz * OFF))); }
/** Would the ground of one run into that of another? */
export function hillsMeet(a: Hill, b: Hill): boolean {
  const X = a.x - b.x, Z = a.z - b.z, ax = a.dx * OFF, az = a.dz * OFF, bx = b.dx * OFF, bz = b.dz * OFF;
  return hypot(X, Z) < 120 || hypot(X + ax, Z + az) < 106 || hypot(X - bx, Z - bz) < 106 || hypot(X + ax - bx, Z + az - bz) < 92;
}
