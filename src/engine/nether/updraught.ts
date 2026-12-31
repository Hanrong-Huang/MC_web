// The Updraught (回火崖): the land's blood vessels. Fire that has sunk into the sea
// is carried back up here: it comes in from the lava along a stone gutter and climbs
// the black cliffs, forking finer and finer, a beat at a time. Ill, the gutter has
// fallen in: the fire beats against the break and the vessels above it are cold.
// Any stone laid across the break at low tide joins it again (cliffs.ts).

import { type Chunk, CX, CY, CZ } from '../Chunk';
import { hash2, mulberry32 } from '../Noise';

import { cityNear } from './cities';
import { clear, put } from './grow';
import { N } from './ids';
import { UPFLOW, type LandGen } from './LandGen';

const { abs, ceil, cos, floor, hypot, max, min, round, sin } = Math;

/** at most one cliff with vessels to a square of this size, and how far it reaches from its root */
const CELL = 72, REACH = 30, EDGE = 18;
/** the break in the gutter: from so far out from the wall, so many blocks */
export const BREAK = 5, GAP = 5;
const OUT = 19;

export interface Cliff {
  key: string;
  /** where the gutter meets the wall; `d` points into the rock, `s` along the wall */
  x: number; y: number; z: number; dx: number; dz: number; sx: number; sz: number;
  top: number;
  /** everything of it, by chunk: x | z << 4 | y << 8 and what it is */
  parts: Map<string, [number, Part][]>;
}
/** warm: always alight; vessel: cold while it is ill; rock; open: cut free; dry: open, but never of the sea */
const enum Part { WARM, VESSEL, ROCK, OPEN }

const kept = new WeakMap<LandGen, Map<string, Cliff | null>>();
export function cliffIn(g: LandGen, gx: number, gz: number): Cliff | null {
  let m = kept.get(g);
  if (!m || m.size > 1500) kept.set(g, m = new Map());
  const key = `${gx},${gz}`;
  let c = m.get(key);
  if (c === undefined) m.set(key, c = find(g, gx, gz, key));
  return c;
}
export function cliffsNear(g: LandGen, x: number, z: number, reach: number): Cliff[] {
  const out: Cliff[] = [];
  for (let gz = floor((z - reach) / CELL); gz <= floor((z + reach) / CELL); gz++) for (let gx = floor((x - reach) / CELL); gx <= floor((x + reach) / CELL); gx++) {
    const c = cliffIn(g, gx, gz);
    if (c && hypot(c.x - x, c.z - z) < reach) out.push(c);
  }
  return out;
}
/** Are the vessels of this cliff still cold? */
export const cliffCold = (g: LandGen, c: Cliff): boolean => g.cold && !g.joined.has(c.key);

const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];
/** A tall wall with flats at its foot that the low tide leaves dry. */
function find(g: LandGen, gx: number, gz: number, key: string): Cliff | null {
  const r = mulberry32((hash2(g.seed ^ 0x7510, gx, gz) * 4294967296) | 0);
  let best: { x: number; z: number; dx: number; dz: number; f: number; k: number; top: number } | null = null, most = 0;
  for (let t = 0; t < 70; t++) { // (well inside its square: two cliffs side by side would run into each other)
    const x = gx * CELL + EDGE + floor(r() * (CELL - 2 * EDGE)), z = gz * CELL + EDGE + floor(r() * (CELL - 2 * EDGE));
    if (g.indexAt(x, z) !== UPFLOW) continue;
    const f = g.standAt(x, z, 29, 37);
    if (f < 30 || f > 36 || g.nearClock(x, z, 26) || g.nearRoad(x, z, 22)) continue;
    for (const [dx, dz] of SIDES) {
      const wall = (u: number, y: number): number => face(g, x, z, dx, dz, u, y), k0 = wall(0, f + 4);
      if (k0 < 0 || k0 > 9) continue;
      let hit = 0, top = f;
      for (const u of [-14, -7, 0, 7, 14]) for (const y of [f + 5, f + 11, f + 17, f + 23, f + 29]) if (wall(u, y) < 15) hit++;
      while (top < 116 && wall(0, top) < 15) top++;
      // open ground before it, for the gutter
      let open = 0;
      for (let k = 1; k < OUT; k += 2) { const X = x + dx * (k0 - k), Z = z + dz * (k0 - k); if (g.densityAt(X, f + 3, Z) <= 0 && g.densityAt(X, f + 5, Z) <= 0) open++; }
      const s = hit * 2 + min(44, top - f) + open * 3;
      if (hit > 17 && top - f > 22 && open > 7 && s > most) { most = s; best = { x, z, dx, dz, f, k: k0, top }; }
    }
  }
  if (!best || cityNear(g, best.x, best.z, 26)) return null;
  return build(g, best, key, r);
}
/** How far in the wall's face is, `u` along it at a height; 99: none. */
function face(g: LandGen, x: number, z: number, dx: number, dz: number, u: number, y: number): number {
  let open = false;
  for (let k = -7; k < 16; k++) { const solid = g.densityAt(x + dx * k - dz * u, y, z + dz * k + dx * u) > 0; if (solid && open) return k; if (!solid) open = true; }
  return 99;
}

function build(g: LandGen, b: { x: number; z: number; dx: number; dz: number; f: number; k: number; top: number }, key: string, r: () => number): Cliff {
  const { dx, dz } = b, all = new Map<string, Part>(), Y = b.f + 2, faces = new Map<number, number>();
  const over = new Set<number>(); // (where the vessels run: they show on the ledges too)
  const wall = (u: number, y: number): number => { const i = (u + 64) * 256 + y; let k = faces.get(i); if (k === undefined) faces.set(i, k = face(g, b.x, b.z, dx, dz, u, y)); return k; };
  const at = (u: number, k: number, y: number, p: Part): void => {
    const s = `${b.x + dx * k - dz * u},${y},${b.z + dz * k + dx * u}`, was = all.get(s);
    if (was === undefined || p < was) all.set(s, p);
  };
  const c: Cliff = { key, x: b.x + dx * b.k, y: Y, z: b.z + dz * b.k, dx, dz, sx: -dz, sz: dx, top: b.top, parts: new Map() };

  // --- the vessels: a trunk up the face, forking, each fork finer than the last
  const run = (u: number, y: number, lean: number, wide: number, len: number, deep: number): void => {
    let last = 99, lost = 0, next = 3.5 + r() * 3, side = r() < 0.5 ? 1 : -1;
    for (let s = 0; s < len; s += 0.5) {
      const U = round(u), V = round(y), k = wall(U, V);
      if (abs(u) > 22 || V > b.top) return;
      // (a fork keeps clear of the others, or the face would fill up)
      if (deep && s > 2 && [2.2, 3.4].some((q) => [-0.5, 0, 0.5].some((t) => over.has(round(u + sin(lean + t) * (q + wide)) * 256 + round(y + cos(lean + t) * (q + wide)))))) return;
      if (k > 15) { // (nothing to run on: it is looked for a little further on)
        if (++lost > 9) return;
        u += sin(lean) * 0.5; y += cos(lean) * 0.5; last = 99; continue;
      }
      lost = 0;
      const R = ceil(wide);
      for (let a = -R; a <= R; a++) for (let q = -R; q <= R; q++) if (a * a + q * q <= wide * wide) { const w = wall(U + a, V + q); if (w < 16 && abs(w - k) < 4) { at(U + a, w, V + q, Part.VESSEL); over.add((U + a) * 256 + V + q); } }
      if (last < 99 && abs(k - last) > 1) for (let q = min(k, last); q <= max(k, last); q++) for (let a = -floor(wide); a <= wide; a++) at(U + a, q, V, Part.VESSEL); // (over a ledge)
      last = k;
      u += sin(lean) * 0.5; y += cos(lean) * 0.5;
      lean += (r() - 0.5) * 0.24 - lean * (deep ? 0.022 : 0.05);
      if ((next -= 0.5) < 0 && deep < 5) {
        next = (deep ? 3 : 4) + r() * 3; side = -side;
        run(u, y, max(-1.35, min(1.35, lean + side * (0.6 + r() * 0.55))), max(0.6, wide * 0.6), (len - s) * (0.6 + r() * 0.35), deep + 1);
        wide = max(0.6, wide * 0.93);
      }
    }
  };
  run(0, Y - 1, 0, 1.5, b.top - Y + 1, 0);
  // over the edge and away across the ground above, in a few threads
  for (let i = -1; i <= 1; i++) {
    let u = i, k = wall(0, b.top - 1);
    for (let s = 0; s < 11; s++) {
      let y = b.top + 5;
      while (y > b.top - 7 && g.densityAt(b.x + dx * k - dz * round(u), y, b.z + dz * k + dx * round(u)) <= 0) y--;
      if (y > b.top - 7 && y < CY - 20) { at(round(u), k, y, Part.VESSEL); if (s < 4) at(round(u) + 1, k, y, Part.VESSEL); }
      k++; u += i * 0.55 + (r() - 0.5) * 0.9;
    }
  }

  // --- a way up beside them, back and forth across the face
  for (let y = b.f, u = -3, way = -1, n = 0; y < b.top + 1; n++) {
    const k = wall(u, y), low = wall(u, y - 1), w = min(k, low);
    if (w < 16) for (let q = 1; q <= 2; q++) { at(u, w - q, y - 1, over.has(u * 256 + y - 1) ? Part.VESSEL : Part.ROCK); for (let h = 0; h < 3; h++) at(u, w - q, y + h, Part.OPEN); }
    if (n % 2) y++;
    u += way;
    if (abs(u) > 13 || wall(u + way, y) > 15) { way = -way; u += way; y++; }
  }

  // --- the gutter: three wide, in from the sea, with the break in it
  for (let i = 1; i <= OUT; i++) {
    const k = b.k - i, gone = i > BREAK && i <= BREAK + GAP, drop = i > 13 ? (i - 13) * 0.9 : 0, y = Y - floor(drop);
    for (let u = -2; u <= 2; u++) for (let h = 1; h < 5; h++) at(u, k, y + h, Part.OPEN);
    if (gone) { for (let u = -3; u <= 3; u++) for (let h = -2; h < 1; h++) at(u, k, y + h, Part.OPEN); continue; }
    const ragged = i === BREAK || i === BREAK + GAP + 1;
    for (let u = -1; u <= 1; u++) { if (ragged && u === (i & 1 ? 1 : -1)) continue; at(u, k, y, u === 0 ? (i <= BREAK ? Part.VESSEL : Part.WARM) : Part.ROCK); at(u, k, y - 1, Part.ROCK); }
    if (i % 4 === 1 && i < 14) for (let h = 2; h < 9; h++) at(0, k, y - h, Part.ROCK);
  }
  for (let u = -1; u <= 1; u++) for (let k = wall(0, Y) - 1; k <= wall(0, Y); k++) at(u, k, Y, Part.VESSEL);

  for (const [s, p] of all) {
    const [x, y, z] = s.split(',').map(Number), q = `${x >> 4},${z >> 4}`;
    if (y < 6 || y > CY - 6) continue;
    let l = c.parts.get(q);
    if (!l) c.parts.set(q, l = []);
    l.push([(x & 15) | ((z & 15) << 4) | (y << 8), p]);
  }
  return c;
}

// --- into the chunk ---------------------------------------------------------------------

function each(g: LandGen, c: Chunk, fn: (q: Cliff, parts: [number, Part][]) => void): void {
  const bx = c.cx * CX, bz = c.cz * CZ;
  for (let gz = floor((bz - REACH) / CELL); gz <= floor((bz + CZ + REACH) / CELL); gz++) for (let gx = floor((bx - REACH) / CELL); gx <= floor((bx + CX + REACH) / CELL); gx++) {
    const q = cliffIn(g, gx, gz), l = q?.parts.get(`${c.cx},${c.cz}`);
    if (l) fn(q!, l);
  }
}
export function drawCliffs(g: LandGen, c: Chunk): void {
  const bx = c.cx * CX, bz = c.cz * CZ;
  each(g, c, (q, l) => {
    const vessel = cliffCold(g, q) ? N.VEIN_COLD : N.VEIN;
    for (const [i, p] of l) if (p === Part.OPEN) clear(c, bx + (i & 15), i >> 8, bz + ((i >> 4) & 15));
    for (const [i, p] of l) if (p !== Part.OPEN) put(c, bx + (i & 15), i >> 8, bz + ((i >> 4) & 15), p === Part.WARM ? N.VEIN : p === Part.VESSEL ? vessel : N.COLUMN_ROCK, true);
  });
}
/** Bring a chunk that is there already up to how the cliffs are now. */
export function warm(g: LandGen, c: Chunk): void {
  each(g, c, (q, l) => { if (!cliffCold(g, q)) for (const [i, p] of l) if (p === Part.VESSEL && c.data[i] === N.VEIN_COLD) c.data[i] = N.VEIN; });
}

/** A spot of the gutter: `i` blocks out from the wall, `u` to the side. */
export const gutter = (c: Cliff, i: number, u = 0): [number, number] => [c.x - c.dx * i + c.sx * u, c.z - c.dz * i + c.sz * u];

/** The blocks that lie across the break, outer end first, if they reach. */
export function across(c: Cliff, at: (x: number, y: number, z: number) => number, solid: (id: number) => boolean): [number, number, number][] | null {
  const from = BREAK + GAP + 1, seen = new Map<string, string>(), key = (i: number, u: number, y: number): string => `${i},${u},${y}`, q: [number, number, number][] = [[from, 0, c.y]];
  seen.set(key(from, 0, c.y), '');
  for (let n = 0; n < q.length; n++) {
    const [i, u, y] = q[n];
    if (i <= BREAK) {
      const out: [number, number, number][] = [];
      for (let k = key(i, u, y); k; k = seen.get(k)!) { const [a, b, h] = k.split(',').map(Number); if (a > BREAK && a < from) { const [x, z] = gutter(c, a, b); out.push([x, h, z]); } }
      return out;
    }
    for (const [di, du] of [[-1, 0], [0, 1], [0, -1], [1, 0]]) for (const dy of [0, 1, -1]) {
      const a = i + di, b = u + du, h = y + dy, k = key(a, b, h);
      if (a > from || a < BREAK || abs(b) > 3 || abs(h - c.y) > 1 || seen.has(k)) continue;
      const [x, z] = gutter(c, a, b);
      if (!solid(at(x, h, z))) continue;
      seen.set(k, key(i, u, y)); q.push([a, b, h]);
    }
  }
  return null;
}
