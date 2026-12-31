// The Listening Flats (听原): the land's ear. A wide floor of dark glass, so level
// that a footstep runs out over it in rings; and behind each circle of singing glass
// a great coiled shell that everything the floor hears winds into. Ill, the floor is
// dull and cracked, the shell full of holes, and notes are missing from the circle:
// what is left of them stands about on the flats, hushed, till somebody knocks.

import { type Chunk, CX, CZ } from '../Chunk';
import { hash2, hash3, mulberry32 } from '../Noise';
import { type Choir, CHOIR, choirIn } from './built';
import { cityNear } from './cities';
import { put } from './grow';
import { DRY_Y, N } from './ids';
import type { LandGen } from './LandGen';

const { abs, atan2, cos, exp, floor, hypot, PI, round, sin, sqrt } = Math;
/** how far behind its circle the shell stands, how big it is, and how far off the gateway */
const BACK = 21, R = 20, GATE = 16;
/** a well ear mends the floor this far about it */
export const HEARD = 52;
/** each turn of the coil is so much smaller than the last (per radian), and how thick it is to its size */
const SHRINK = 0.135, FAT = 0.395, TURNS = 2.85;
const OUTER = R / (1 + FAT);

/** What is left of a note: a hushed block in a broken pillar. */
export interface Piece { x: number; y: number; z: number; note: number }
export interface Ear {
  key: string; choir: Choir;
  /** from the circle toward the shell */
  dx: number; dz: number;
  /** the middle of the coil */
  x: number; y: number; z: number;
  /** the notes that are gone from the circle while it is ill, and where they stand */
  pieces: Piece[];
  /** the coil's own line of light, from the mouth inward: x, y, z and how far along (0..1) */
  line: [number, number, number, number][];
}

const kept = new WeakMap<LandGen, Map<string, Ear | null>>();
export function earIn(g: LandGen, gx: number, gz: number): Ear | null {
  let m = kept.get(g);
  if (!m || m.size > 300) kept.set(g, m = new Map());
  const key = `${gx},${gz}`;
  let e = m.get(key);
  if (e === undefined) m.set(key, e = find(g, gx, gz, key));
  return e;
}
export function earsNear(g: LandGen, x: number, z: number, reach: number): Ear[] {
  const out: Ear[] = [];
  for (let gz = floor((z - reach) / CHOIR); gz <= floor((z + reach) / CHOIR); gz++) for (let gx = floor((x - reach) / CHOIR); gx <= floor((x + reach) / CHOIR); gx++) {
    const e = earIn(g, gx, gz);
    if (e && hypot(e.choir.x - x, e.choir.z - z) < reach) out.push(e);
  }
  return out;
}
export const earDeaf = (g: LandGen, e: Ear): boolean => g.deaf && !g.heard.has(e.key);
/** Is the floor dull here? */
export function groundDeaf(g: LandGen, x: number, z: number): boolean {
  if (!g.deaf) return false;
  for (const k of g.heard) { const [a, b] = k.split(','), e = earIn(g, +a, +b); if (e && hypot(e.choir.x - x, e.choir.z - z) < HEARD) return false; }
  return true;
}

const SIDES = [[1, 0], [0, 1], [-1, 0], [0, -1]];
function find(g: LandGen, gx: number, gz: number, key: string): Ear | null {
  const c = choirIn(g, gx, gz);
  if (!c || !g.floorIn(gx, gz)) return null;
  const r = mulberry32((hash2(g.seed ^ 0x7710, gx, gz) * 4294967296) | 0), first = floor(r() * 4);
  let best: number[] | null = null, least = 9;
  for (let i = 0; i < 4; i++) {
    const [dx, dz] = SIDES[(first + i) % 4], X = c.x + dx * BACK, Z = c.z + dz * BACK;
    if (g.nearClock(X, Z, 14) || g.nearRoad(X, Z, 20) || cityNear(g, X, Z, 16)) continue;
    let bad = 0;
    for (const u of [-13, -6, 0, 6, 13]) {
      const x = X - dz * u, z = Z + dx * u, f = g.standAt(x, z, c.y - 8, c.y + 8);
      if (f < 0 || abs(f - c.y) > 3) bad++;
      for (const h of [6, 16, 26, 34]) if (g.densityAt(x, c.y + h, z) > 0) bad += 2;
    }
    if (bad < least) { least = bad; best = [dx, dz]; }
  }
  if (!best || least > 3) return null;
  const [dx, dz] = best;
  // three notes of the five, those the tune needs first, each some way off to its own side
  const want = [...new Set(c.tune)], notes = [...want, ...[0, 1, 2, 3, 4].filter((n) => !want.includes(n))].slice(0, 3);
  const pieces: Piece[] = [], front = atan2(-dz, -dx);
  notes.forEach((note, i) => {
    const mid = front + [-1.15, 0.25, 1.35][i] + (r() - 0.5) * 0.4;
    for (let t = 0; t < 40; t++) {
      const a = mid + (r() - 0.5) * (0.3 + t * 0.03), d = 24 + r() * 13 - t * 0.25, x = round(c.x + cos(a) * d), z = round(c.z + sin(a) * d), y = g.standAt(x, z, DRY_Y, c.y + 9);
      if (y < DRY_Y || abs(y - c.y) > 5 || g.nearRoad(x, z, 4) || g.nearClock(x, z) || cityNear(g, x, z, 5) || g.densityAt(x, y + 7, z) > 0) continue;
      pieces.push({ x, y: y + 1, z, note });
      return;
    }
  });
  if (!pieces.length) return null;
  const e: Ear = { key, choir: c, dx, dz, x: c.x + dx * BACK, y: c.y + R - 3, z: c.z + dz * BACK, pieces, line: [] };
  return e;
}

/** Where a spot of the coil's plane belongs: how thick the coil is there (0: outside it),
 *  how far along (radians from the mouth), and how far from the coil's middle line. */
function coil(u: number, h: number): [number, number, number] {
  const q = hypot(u, h);
  if (q > R + 1) return [0, 0, 0];
  // (the mouth lies low at the front corner, open toward the ground)
  const a = (atan2(h, u) + PI * 2.72) % (PI * 2);
  let best = 99, at: [number, number, number] = [0, 0, 0];
  for (let n = 0; n <= TURNS + 1; n++) {
    const t = a + n * PI * 2;
    if (t > TURNS * PI * 2) break;
    const mid = OUTER * exp(-SHRINK * t), d = abs(q - mid) / (mid * FAT);
    if (d < best) { best = d; at = [mid * FAT, t, q - mid]; }
  }
  if (q < 1.3) return [1.4, TURNS * PI * 2, 0];
  return best < 1.06 ? at : [0, 0, 0];
}

const enum Kind { SHELL, RIB, LINE }
/** Everything of a shell and its gateway, by chunk. */
const parts = new WeakMap<Ear, Map<string, [number, number, number, Kind][]>>();
function partsOf(g: LandGen, e: Ear): Map<string, [number, number, number, Kind][]> {
  let m = parts.get(e);
  if (m) return m;
  parts.set(e, m = new Map());
  const add = (k: number, u: number, y: number, kind: Kind): void => {
    const x = e.x + e.dx * k - e.dz * u, z = e.z + e.dz * k + e.dx * u, key = `${floor(x / CX)},${floor(z / CZ)}`;
    let l = m.get(key);
    if (!l) m.set(key, l = []);
    l.push([x, y, z, kind]);
  };
  for (let h = -R - 1; h <= R + 1; h++) for (let u = -R - 1; u <= R + 1; u++) {
    const [fat, t, off] = coil(u, h);
    if (!fat) continue;
    const w = sqrt(Math.max(0, 1 - (off / fat) ** 2)) * fat * 0.92, W = round(w), rib = sin(t * 9) > 0.86;
    const line = abs(off) < Math.max(0.6, fat * 0.17) && hypot(u, h) > 1.3;
    for (let k = -W; k <= W; k++) {
      const face = abs(k) === W;
      add(k, u, e.y + h, face && line ? Kind.LINE : rib && abs(k) > W - 2 ? Kind.RIB : Kind.SHELL);
      if (face && line) e.line.push([e.x + e.dx * k - e.dz * u, e.y + h, e.z + e.dz * k + e.dx * u, t / (TURNS * PI * 2)]);
    }
  }
  // the gateway: a low round vault one walks in under, a line of light at either end
  for (let k = -3; k <= 3; k++) for (let h = -1; h <= 9; h++) for (let u = -9; u <= 9; u++) {
    const q = hypot(u, h + 0.5), o = 7 - abs(k) * 0.3, i = 4.7 + abs(k) * 0.12;
    if (q > o || q < i) continue;
    add(-BACK - GATE + k, u, e.choir.y + h, abs(k) === 3 && q < i + 0.8 ? Kind.LINE : (u + 40) % 5 === 0 ? Kind.RIB : Kind.SHELL);
  }
  return m;
}

/** The shells, the gateways and the hushed pieces, as far as they reach into the chunk. */
export function drawEars(g: LandGen, c: Chunk): void {
  const bx = c.cx * CX, bz = c.cz * CZ;
  for (const e of earsNear(g, bx + 8, bz + 8, 78)) {
    const deaf = earDeaf(g, e), l = partsOf(g, e).get(`${c.cx},${c.cz}`);
    if (l) for (const [x, y, z, kind] of l) {
      // (ill, whole flakes of it are gone)
      if (deaf && y > e.choir.y + 1 && hash3(g.seed ^ 0x7712, x >> 1, (y >> 1) + (x & 2), z >> 1) * 0.35 + hash3(g.seed ^ 0x7713, floor(x / 5), floor(y / 4), floor(z / 5)) * 0.65 > 0.72) continue;
      put(c, x, y, z, kind === Kind.LINE ? deaf ? N.EAR_LINE_DULL : N.EAR_LINE : kind === Kind.RIB ? deaf ? N.SHELL_DULL : N.SHELL_RIB : deaf ? N.SHELL_DULL : N.SHELL);
    }
    for (const p of e.pieces) if (p.x >= bx - 2 && p.x < bx + CX + 2 && p.z >= bz - 2 && p.z < bz + CZ + 2) piece(g, c, p, deaf);
  }
}
const NOTES = [N.GLASS_0, N.GLASS_1, N.GLASS_2, N.GLASS_3, N.GLASS_4];
function piece(g: LandGen, c: Chunk, p: Piece, deaf: boolean): void {
  const f = p.y - 1, id = deaf ? N.GLASS_DUMB : NOTES[p.note];
  for (let y = f - 2; y < f + 5; y++) put(c, p.x, y, p.z, deaf && y === p.y ? N.GLASS_HUSHED : id, y < f || y === p.y);
  SIDES.forEach(([dx, dz], i) => { const h = floor(hash3(g.seed ^ 0x7714, p.x, i, p.z) * 3.4); for (let y = f - 2; y < f + h; y++) if (h) put(c, p.x + dx, y, p.z + dz, id, y < f); });
}
/** Is a pillar in the way here (the shell, the circle and the walk through the gateway want room)? */
export function earRoom(g: LandGen, x: number, z: number): boolean {
  for (const e of earsNear(g, x, z, 62)) {
    const a = (x - e.choir.x) * e.dx + (z - e.choir.z) * e.dz, u = abs(-(x - e.choir.x) * e.dz + (z - e.choir.z) * e.dx);
    if (a > -GATE - 14 && a < BACK + 8 && u < (a > BACK - 10 ? R + 3 : 13)) return true;
    for (const p of e.pieces) if (hypot(p.x - x, p.z - z) < 6) return true;
  }
  return false;
}
/** The best spot to see it all from: out before the gateway. */
export function earView(g: LandGen, e: Ear): { x: number; y: number; z: number } {
  for (const [k, u] of [[52, -13], [48, -13], [52, 13], [46, 10], [42, -8], [38, 8], [34, 0], [28, 0]]) {
    const x = e.choir.x - e.dx * k - e.dz * u, z = e.choir.z - e.dz * k + e.dx * u, y = g.standAt(x, z, DRY_Y, e.choir.y + 8);
    if (y >= DRY_Y && y < e.choir.y + 6 && g.densityAt(x, y + 1, z) <= 0) return { x, y, z };
  }
  return { x: e.choir.x - e.dx * 12, y: e.choir.y, z: e.choir.z - e.dz * 12 };
}
