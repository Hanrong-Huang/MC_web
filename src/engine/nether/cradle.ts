// The Seedbed (苗床): where the land grows what is to come. Under the glowmoss, a
// ribbed hollow with one side open; in its middle, on an island, a great egg hangs
// from the roof by a cord, and four more cords run out to it from the four other
// places of the land. Ill, all of it has dried: the moss is split, the egg has
// shrunk, and nothing stirs in it. What feeds it are the others: a cord is alive when
// its place is well, and then a seed hangs at its end.

import { B } from '../Blocks';
import { type Chunk, CX, CZ } from '../Chunk';
import { hash2, hash3, smoothstep } from '../Noise';
import { clear, put } from './grow';
import { N } from './ids';
import type { LandGen } from './LandGen';

const { abs, atan2, cos, floor, hypot, max, min, PI, round, sin, sqrt } = Math;
/** where one stands in it; how far the hollow reaches, and the whole of its ground */
export const STAND = 45, HOLLOW = 40, GROUND = 62;
export const CRADLES = 230; // (LandGen's own)
/** the island; the ditch about it that the high tide fills; the first terrace */
export const ISLE = 13, DITCH = 18, SHORE = 27;
/** how far out what is sown stands, and the seeds at the ends of their cords */
export const SOWN = 10.9, POD = 12.2;
/** how the hollow is cut open, along the way one comes */
const MOUTH = 23;
/** the egg by stage, shrunken to whole: how wide, how tall */
export const EGG = [[5.4, 3.9], [6.3, 5.4], [7.2, 6.9], [8.1, 8.2], [9, 9.4]] as const;

/** where one is, and the side it is open to */
export interface Hollow { x: number; z: number; dx: number; dz: number }
type Cell = [number, number, number, number];

export const seat = (g: LandGen, x: number, z: number, reach: number): Hollow[] => {
  const out: Hollow[] = [];
  for (let gz = floor((z - reach) / CRADLES); gz <= floor((z + reach) / CRADLES); gz++) for (let gx = floor((x - reach) / CRADLES); gx <= floor((x + reach) / CRADLES); gx++) { const f = g.hollowIn(gx, gz); if (f && hypot(f.x - x, f.z - z) < reach) out.push(f); }
  return out;
};
export const hollowRoom = (g: LandGen, x: number, z: number, pad = 0): boolean => seat(g, x, z, HOLLOW + 6 + pad).length > 0;
/** How much the ground is levelled for one, 0 to 1. */
export const cradled = (f: Hollow, x: number, z: number): number => 1 - smoothstep(46, GROUND, hypot(x - f.x, z - f.z));
/** Along the way one comes (toward the open side) and across it. */
const turned = (f: Hollow, x: number, z: number): [number, number] => { const X = x - f.x, Z = z - f.z; return [X * f.dx + Z * f.dz, -X * f.dz + Z * f.dx]; };
export const back = (f: Hollow, w: number, u: number): [number, number] => [f.x + f.dx * w - f.dz * u, f.z + f.dz * w + f.dx * u];

/** The four cords: which way they leave (from the open side), and whose they are. */
export const CORDS = [{ a: 0.9, of: 'hearth' }, { a: -0.9, of: 'upflow' }, { a: 2.3, of: 'glass' }, { a: -2.3, of: 'bone' }] as const;
export const cordAlive = (g: LandGen, i: number): boolean => ![g.ill, g.cold, g.deaf, g.slipped][i];
/** The end of a cord, where its seed hangs; and where the four are to be sown. */
export const pod = (f: Hollow, i: number): [number, number] => { const [x, z] = back(f, cos(CORDS[i].a) * POD, sin(CORDS[i].a) * POD); return [round(x), round(z)]; };
export const bed = (f: Hollow, i: number): [number, number] => { const a = [0.16, -PI / 2, PI / 2, PI - 0.16][i], [x, z] = back(f, cos(a) * SOWN, sin(a) * SOWN); return [round(x), round(z)]; };

/** Top block of the ground at a distance from the middle: island, ditch, terraces. */
export function groundOf(r: number): number {
  if (r < ISLE) return STAND - 1;
  if (r < DITCH) return STAND - 2 - floor((r - ISLE) / 1.25);
  if (r < 21.5) return 39;
  if (r < SHORE) return min(STAND - 1, 40 + floor((r - 21.5) / 1.15));
  return STAND - 1 + floor((r - SHORE) / 4.2);
}
/** Is this block of a cord (seen from above), and how near its middle? */
function onCord(w: number, u: number, r: number): number {
  let best = -1;
  if (r < POD - 1 || r > HOLLOW + 1) return -1;
  const a = atan2(u, w);
  for (let i = 0; i < 4; i++) { const d = atan2(sin(a - CORDS[i].a), cos(a - CORDS[i].a)) * r + sin(r * 0.3 + i) * 1.1 * min(1, (r - POD) / 8); if (abs(d) < 1.75) best = i; }
  return best;
}

/** What lies curled up in it, as one sees it through the shell: 1 body, 2 its eye. */
function curled(p: number, q: number): number {
  if (hypot(p + 0.47, q - 0.4) < 0.105) return 2;
  if (hypot(p + 0.36, q - 0.36) < 0.33 || hypot((p + 0.62) / 1.25, q - 0.2) < 0.2) return 1; // head and snout
  const x = p - 0.08, y = q + 0.04, t = (1.95 - atan2(y, x) + PI * 2) % (PI * 2) / 5.1; // the back, down to the tail
  if (t < 1 && abs(hypot(x, y) - 0.66 + t * 0.12) < 0.23 * (1 - t) ** 0.8 * (0.7 + 0.3 * min(1, t * 4)) + 0.045) return 1;
  return hypot(p + 0.12, (q + 0.16) / 1.5) < 0.1 || hypot(p + 0.2, (q + 0.3) / 0.8) < 0.1 ? 1 : 0; // a paw
}
/** Every block of the egg at a stage, and air wherever it might be bigger. `over`: what lies
 *  in it has turned to its other side. */
export function eggCells(f: Hollow, stage: number, alive: boolean, over: boolean): Cell[] {
  const out: Cell[] = [], [R, H] = EGG[stage], mid = STAND + H - 0.6;
  for (let z = -10; z <= 10; z++) for (let x = -10; x <= 10; x++) {
    const r = hypot(x, z);
    if (r > 9.6) continue;
    const [w, u] = turned(f, f.x + x, f.z + z);
    for (let y = STAND; y < STAND + 21; y++) {
      const v = (y - mid) / H, k = hypot(r / R, v), dent = alive ? 0 : 0.07 * sin(atan2(u, w) * 5 + y * 0.9);
      let id = B.AIR as number;
      if (k + dent < 1) {
        const shell = hypot(r / (R - 1.35), (y - mid) / (H - 1.35)) >= 1;
        if (!shell) id = alive ? N.EGG : N.EGG_DULL;
        else { const c = stage > 0 && alive ? curled((over ? -u : u) / R * 1.05 / (0.55 + stage * 0.1125), v * 1.02 / (0.55 + stage * 0.1125)) : 0; id = c === 1 ? N.UNBORN : c === 2 ? N.EGG : alive ? N.EGG : (hash3(7, x, y, z) < 0.12 ? N.MOSS_SPLIT : N.EGG_DULL); }
      } else if (y > mid && hypot(x - sin(y * 0.24) * 2.6 * smoothstep(STAND + 10, STAND + 20, y), z) < 1.6) id = alive ? N.CORD : N.CORD_DULL;
      out.push([f.x + x, y, f.z + z, id]);
    }
  }
  return out;
}

/** (it lies over four chunks as a rule, and is the same for all of them) */
let eggOf = '', eggIs: Cell[] = [];
function whole(f: Hollow, ill: boolean): Cell[] {
  const key = `${f.x},${f.z},${f.dx},${ill}`;
  if (key !== eggOf) { eggOf = key; eggIs = eggCells(f, ill ? 0 : 4, !ill, !ill); }
  return eggIs;
}

/** The hollows, as far as they reach into the chunk. */
export function drawCradles(g: LandGen, c: Chunk): void {
  const bx = c.cx * CX, bz = c.cz * CZ;
  for (const f of seat(g, bx + 8, bz + 8, GROUND + 14)) {
    const ill = g.barren;
    for (let z = bz; z < bz + CZ; z++) for (let x = bx; x < bx + CX; x++) {
      const [w, u] = turned(f, x, z), r = hypot(w, u);
      if (r > HOLLOW + 7) continue;
      const wob = r + sin(atan2(u, w) * 5) * 0.5 * smoothstep(ISLE, SHORE, r), top = r < HOLLOW + 1 ? min(groundOf(wob), r > SHORE ? STAND - 1 + floor(max(0, groundOf(wob) - STAND + 1) * (1 - smoothstep(4, 20, w)) + 0.4) : 99) : -1, h = hash2(g.seed ^ 0x7901, x, z);
      const cord = onCord(w, u, r), live = cord >= 0 && cordAlive(g, cord);
      if (top > 0) {
        for (let y = min(top, 38) - 1; y <= top; y++) {
          const crack = ill && y === top && abs(sin(x * 0.31 + sin(z * 0.23) * 2) + sin(z * 0.37 + sin(x * 0.19) * 2)) < 0.13;
          put(c, x, y, z, y < top ? (y > top - 2 ? N.HEARTH_SOIL : N.CINDERSTONE) : r > ISLE + 0.6 && r < SHORE - 1.6 ? (y <= 40 ? N.SHORE_STONE : ill ? N.DRY_SOIL : N.HEARTH_SOIL) : crack ? N.MOSS_SPLIT : ill ? N.MOSS_DRY : N.GLOWMOSS, true);
        }
        // (over the ditch the cords are the bridges)
        const way = cord >= 0 ? max(STAND - 1, top) : -1;
        for (let y = top + 1; y < STAND + 1 || (r < HOLLOW - 2 && y < STAND + HOLLOW + 2); y++) {
          if (y <= way && y >= way - 1) put(c, x, y, z, live ? N.CORD : N.CORD_DULL, true); else clear(c, x, y, z);
        }
        if (way === top) put(c, x, top, z, live ? N.CORD : N.CORD_DULL, true);
        else if (!ill && cord < 0 && (r < ISLE - 1 ? r > 9.8 : r > SHORE) && h < 0.13) put(c, x, top + 1, z, N.GLOWCAP);
      }
      if (w > MOUTH) continue;
      // the wall: ribs one behind the other, as one looks in
      const rib = (floor(w + 200) >> 2) & 1, R = HOLLOW - (rib ? 1.4 : 0);
      if (r > HOLLOW + 1.6) continue;
      const hi = sqrt(max(0, (HOLLOW + 1.4) ** 2 - r * r)), lo = r < R - 0.2 ? sqrt(R * R - r * r) : 0;
      for (let y = floor(STAND - 1 + lo * 0.97); y <= STAND - 1 + hi * 0.97; y++) if (y > top) put(c, x, y, z, rib ? (ill ? N.WOMB_RIB_DULL : N.WOMB_RIB) : ill ? N.WOMB_DULL : N.WOMB, true);
      for (let y = floor(STAND + hi * 0.97); y < min(118, STAND + hi + 5); y++) if (r < HOLLOW - 6) put(c, x, y, z, N.CINDERSTONE);
      // the cord of the egg goes on to the roof
    }
    if (hypot(max(bx - f.x, 0, f.x - bx - 15), max(bz - f.z, 0, f.z - bz - 15)) < 10) for (const [x, y, z, id] of whole(f, ill)) if (x >> 4 === c.cx && z >> 4 === c.cz) put(c, x, y, z, id, true);
    for (let y = STAND + (ill ? 8 : 18); y < STAND + HOLLOW; y++) for (let a = -2; a <= 5; a++) for (let b = -2; b <= 2; b++) {
      const k = hypot(a - sin(y * 0.24) * 2.6 * smoothstep(STAND + 10, STAND + 20, y), b);
      if (k < 1.6 && (y >= STAND + 21 || y > STAND + (ill ? 8 : 18))) put(c, f.x + a, y, f.z + b, ill ? N.CORD_DULL : N.CORD);
    }
    for (let i = 0; i < 4; i++) {
      const [px, pz] = pod(f, i), [sx, sz] = bed(f, i);
      put(c, px, STAND, pz, !ill ? N.GLOWCAP : cordAlive(g, i) ? N.POD : N.POD_DRY, true);
      if (ill) { for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) put(c, sx + a, STAND - 1, sz + b, a || b ? N.MOSS_SPLIT : N.FURROW, true); clear(c, sx, STAND, sz); }
      else put(c, sx, STAND, sz, N.SPROUT_3, true);
    }
    // ferns on the terraces, curled at the top about a lamp; dry, only their stumps
    for (let i = 0; i < 11; i++) {
      const a = hash2(g.seed ^ 0x7902, f.x + i, f.z) * PI * 2, q = 29.5 + hash2(g.seed ^ 0x7903, f.x, f.z + i) * 6, w = cos(a) * q, u = sin(a) * q;
      if (w > MOUTH - 4 || onCord(w, u, q) >= 0) continue;
      const [x, z] = back(f, w, u), X = round(x), Z = round(z), foot = STAND + floor(max(0, groundOf(q) - STAND + 1) * (1 - smoothstep(4, 20, w)) + 0.4), H = 5 + floor(hash2(g.seed ^ 0x7904, X, Z) * 6), s = u > 0 ? -1 : 1, id = ill ? N.MOSS_DRY : N.FERN;
      const at = (n: number, y: number): [number, number] => { const [A, C] = back(f, 0, n * s); return [X + round(A - f.x), Z + round(C - f.z)]; };
      if (ill) { for (let k = 0; k < min(3, H - 3); k++) put(c, X, foot + k, Z, id); continue; }
      for (let k = 0; k < H; k++) put(c, X, foot + k, Z, id);
      for (const [n, k] of [[0, 0], [1, 1], [2, 1], [3, 0], [3, -1], [2, -2], [1, -2]]) { const [A, C] = at(n, 0); put(c, A, foot + H + k, C, id); }
      { const [A, C] = at(2, 0); put(c, A, foot + H - 1, C, N.GLASS_4); const [D, F] = at(1, 0); put(c, D, foot + H, F, N.GLASS_4); }
    }
  }
}
/** The best spot to see it all from: before its open side. */
export const cradleView = (f: Hollow): { x: number; y: number; z: number } => { const [x, z] = back(f, 46, 3); return { x: round(x), y: STAND, z: round(z) }; };
