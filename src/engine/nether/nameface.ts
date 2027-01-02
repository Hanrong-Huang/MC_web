// The cliff with the name in it. It stands across from the open ground where you come out,
// behind the cold pit and its stone: weathered earth in layers, cracked, with ledges and
// fallen stones at its foot, and cut into it, fifty blocks high, the two signs. In the deep
// of the strokes lie embers; they are dark but for a breath when you come in and a glimmer
// with the tide (nameglow.ts and the land's shader say how bright). Shapes only, for the workers too.

import { Chunk, CX, CZ } from '../Chunk';
import { B } from '../Blocks';
import { hash2, hash3, Simplex2, smoothstep } from '../Noise';
import { HIGH_Y, N } from './ids';
import type { LandGen } from './LandGen';
import { cells, RANG, XI } from './sign';

/** from the middle of the open ground to the rock, and the height of the lowest stroke */
export const AWAY = 47, FOOT = 56;
const GAP = -2, WIDE = XI.w + GAP + RANG.w, HIGH = XI.h;
/** half the width of what is written, and of all the rock that is laid bare for it */
export const TOP = FOOT + HIGH;
export const HALF = WIDE / 2, REACH = HALF + 22;

export interface NameFace {
  /** the middle of the face, and the way it looks */
  x: number; z: number; nx: number; nz: number;
}
/** Where it stands in this land; null while it has no road yet. */
export function faceOf(g: LandGen): NameFace | null {
  const o = g.start;
  if (!o) return null;
  // (on the side of the pit: the way that lies most across the road)
  const [ax, az] = Math.abs(o.ux) < Math.abs(o.uz) ? [o.uz > 0 ? 1 : -1, 0] : [0, o.ux > 0 ? -1 : 1];
  return { x: Math.round(o.x) + ax * AWAY, z: Math.round(o.z) + az * AWAY, nx: -ax, nz: -az };
}
/** Along the face (to the right as you look at it), and out from it. */
export function across(f: NameFace, x: number, z: number): [number, number] {
  const dx = x - f.x, dz = z - f.z;
  return [dx * f.nz - dz * f.nx, dx * f.nx + dz * f.nz];
}
/** Is this its rock, or the room before it? Nothing else is put there. */
export function faceRoom(f: NameFace | null, x: number, z: number, pad = 0): boolean {
  if (!f) return false;
  const [u, q] = across(f, x, z);
  return Math.abs(u) < REACH + pad && q > -24 - pad && q < AWAY - 12 + pad;
}
/** How much the land gives way for it at a spot: the room before it, and the rock behind it. */
export function faceShape(f: NameFace, x: number, z: number): [room: number, rock: number] {
  const [u, q] = across(f, x, z), a = Math.abs(u);
  if (a > REACH + 14 || q < -34 || q > AWAY + 4) return [0, 0];
  const side = 1 - smoothstep(REACH - 16, REACH + 12, a);
  return [side * smoothstep(-6, 0, q) * (1 - smoothstep(AWAY - 10, AWAY + 4, q) * smoothstep(20, 34, a)), side * smoothstep(-34, -18, q) * (1 - smoothstep(-8, -2, q))];
}

let ink: Uint8Array | null = null;
/** 0 stone, 1 edge, 2 deep: at so far along, so far up. */
function cut(u: number, v: number): number {
  if (!ink) {
    const a = cells(XI), b = cells(RANG);
    ink = new Uint8Array(WIDE * HIGH);
    for (let y = 0; y < HIGH; y++) { for (let x = 0; x < XI.w; x++) ink[x + y * WIDE] = a[x + y * XI.w]; for (let x = 0; x < RANG.w; x++) { const i = x + XI.w + GAP + y * WIDE; ink[i] = Math.max(ink[i], b[x + y * RANG.w]); } }
  }
  const x = u + HALF, y = HIGH - 1 - v;
  return x < 0 || y < 0 || x >= WIDE || y >= HIGH ? 0 : ink[x + y * WIDE];
}

const noises = new WeakMap<LandGen, Simplex2>();
const LAYERS = [N.BED_PALE_DULL, N.BED_AMBER_DULL, N.BED_PALE_DULL, N.BED_UMBER_DULL, N.BED_PALE_DULL, N.BED_AMBER_DULL, N.CINDERSTONE];
/** signs nobody reads any more, in rows under the two that are left */
const LOST = ['..#..|.#.#.|#...#|#.#.#|#...#|.#.#.|.#.#.', '#...#|#...#|.#.#.|..#..|.###.|#.#.#|..#..', '.###.|#...#|#.#.#|#...#|.###.|..#..|.#.#.', '..#..|.###.|#.#.#|..#..|..#..|.#.#.|#...#', '#.#.#|#.#.#|.###.|..#..|.#.#.|#...#|.###.', '..#..|..#..|#.#.#|.###.|#...#|#.#.#|#...#'].map((s) => s.split('|'));

export function drawFace(g: LandGen, c: Chunk): void {
  const f = faceOf(g);
  if (!f) return;
  const bx = c.cx * CX, bz = c.cz * CZ, [mu, mq] = across(f, bx + 8, bz + 8);
  if (Math.abs(mu) > REACH + 30 || mq < -40 || mq > AWAY + 12) return;
  let n = noises.get(g);
  if (!n) noises.set(g, n = new Simplex2(g.seed ^ 0x7f31));
  const s2 = (a: number, b: number): number => n!.noise(a, b), h = (a: number, b: number, k: number): number => hash3(g.seed ^ 0x7f32, a, b, k);
  const d = c.data;
  /** which bed of earth runs here; they lie a little askew */
  const bed = (u: number, y: number): number => Math.floor((y + u * 0.07 + s2(u * 0.021, y * 0.03) * 4 + 200) / 4.6);
  /** it has come apart along its joints into slabs as big as a room, and no two stand quite level */
  const slab = (u: number, y: number, on: number): number => {
    const U = u + s2(u * 0.09, y * 0.09) * 2.5, Y = y + s2(u * 0.08 + 30, y * 0.1) * 2 + 300, j = Math.floor(Y / 8.4), i = Math.floor((U + 400) / 11 + hash2(g.seed ^ 0x7f34, j, 9)), k = h(i, j, 12);
    return on ? Math.floor(k * 3) - 1 : k > 0.72 ? 1 : k < 0.14 ? -1 : 0;
  };
  /** where the rock begins, out from the middle plane (+) or back from it */
  const skin = (u: number, y: number): number => {
    const a = Math.abs(u), v = y - FOOT, out = Math.max(0, a - HALF + 2), on = out > 0 || v > HIGH + 1 || v < -2 ? 1 : 0, L = bed(u, y);
    // ledges: some beds are harder than others and stand out, all the more where nobody smoothed them
    let r = on ? Math.floor(hash2(g.seed ^ 0x7f33, L, 3) * 3.4) + Math.round(s2(u * 0.06, L * 3.1) * 1.3) : hash2(g.seed ^ 0x7f33, L, 3) > 0.62 && s2(u * 0.045, L * 2.3) > -0.1 ? 1 : 0;
    r += slab(u, y, on);
    r -= Math.round(out * 0.16 + Math.max(0, s2(u * 0.05 + 9, y * 0.012)) * Math.min(5, out * 0.5)); // the ends fall back in buttresses
    if (v > HIGH + 2) r += Math.min(4, Math.round((v - HIGH - 2) * 0.5 + s2(u * 0.05, 7) * 1.5)); // it leans out over the signs
    if (v < -3) r += Math.round((-3 - v) * 0.35 + Math.max(0, s2(u * 0.09, 3)) * 2); // and is banked up at the foot
    return r;
  };
  /** how deep a crack runs here */
  const crack = (u: number, y: number): number => {
    let k = 0;
    for (const [at, w, lo, hi] of [[-HALF - 7, 2, -20, 90], [-12, 1, 14, 90], [5, 1, -20, 30], [HALF + 9, 2, -20, 90], [-34, 1, -20, 16], [31, 1, 34, 90]]) {
      const v = y - FOOT, x = at + s2(y * 0.045, at) * 4 + s2(y * 0.17, at + 5) * 1.3;
      if (v > lo && v < hi && Math.abs(u - x) < w * 0.6) k = Math.max(k, 2 + w);
    }
    return k;
  };
  for (let z = 0; z < CZ; z++) for (let x = 0; x < CX; x++) {
    const [u, q] = across(f, bx + x, bz + z), a = Math.abs(u), i = x | (z << 4);
    if (a > REACH || q < -12 || q > 12) continue;
    const top = 108 + Math.round(s2(u * 0.03, 11) * 5 - Math.max(0, a - HALF - 6) * 1.6);
    for (let y = HIGH_Y - 12; y < 122; y++) {
      const at = i | (y << 8), cur = d[at];
      if (cur === B.BEDROCK) continue;
      const open = cur === B.AIR || cur === N.TIDE;
      if (y > top) { continue; }
      const v = y - FOOT, r = skin(u, y), ck = crack(u, y), lit = v >= 0 && v < HIGH ? cut(u, v) : 0;
      // the foot of it has gone to pieces, and ash and roots lie in the lowest strokes
      const gone = lit && s2(u * 0.11, y * 0.11) * 0.5 + Math.max(0, 9 - v) * 0.07 > 0.62;
      let deep = ck;
      if (lit && !gone) deep = Math.max(deep, lit === 2 && v > 0 && cut(u, v - 1) ? 2 : 1);
      else if (!deep && v > -2 && a < HALF + 3 && s2(u * 0.13, y * 0.2 + 40) > 0.66) deep = 1; // (a piece has come off)
      let lost = false;
      if (!deep && v < -2 && v > -12 && a < HALF + 4) { const U = Math.floor((u + 400) / 8), e = (u + 400) % 8, b = v + 11; lost = e < 5 && b >= 0 && b < 7 && h(U, 1, 5) > 0.2 && LOST[Math.floor(h(U, 2, 5) * LOST.length)][6 - b][e] === '#' && h(u, y, 8) > 0.15; if (lost) deep = 1; }
      const face = r - deep;
      if (q > face) { // before it
        if (!open && q <= r + 3 && y > HIGH_Y + 3 && v > -4) d[at] = B.AIR;
        if (lit && !gone && q === face + 1 && v < 12 && deep > 1 && s2(u * 0.2, y * 0.2 + 70) > 0.45) d[at] = N.SOOT;
        continue;
      }
      if (q === face) {
        if (lit && !gone) d[at] = lit === 2 && h(u, y, 40) > 0.06 && s2(u * 0.16, y * 0.16 + 30) < 0.5 + v * 0.008 ? N.VEIN : N.VEIN_COLD;
        else if (ck || lost) d[at] = h(u, y, 42) < 0.3 ? N.CINDERSTONE : N.COLUMN_ROCK;
        else d[at] = LAYERS[((bed(u, y) % 7) + 7) % 7] === N.CINDERSTONE && v >= -1 && v < HIGH + 2 && a < HALF + 2 ? N.BED_PALE_DULL : h(u, y, 43) < 0.03 ? N.BED_AMBER_DULL : tone(bed(u, y), v, a);
      } else if (q > face - 6 || open) d[at] = tone(bed(u, y), v, a);
    }
  }
  // what has come down lies before it
  for (let k = -8; k <= 8; k++) for (let m = 0; m < 2; m++) {
    const u = k * 8 + Math.floor(h(k, m, 60) * 6), q = 5 + Math.floor(h(k, m, 61) ** 1.5 * 15), r = 1.1 + h(k, m, 62) * 2.5 - q * 0.05, X = f.x + f.nx * q + f.nz * u, Z = f.z + f.nz * q - f.nx * u;
    if (X < bx - 5 || X > bx + CX + 5 || Z < bz - 5 || Z > bz + CZ + 5 || g.nearRoad(X, Z, 8)) continue;
    const y = Math.max(g.standAt(X, Z, 30, 62), 30), id = LAYERS[Math.floor(h(k, m, 63) * 6)];
    for (let dz = -4; dz <= 4; dz++) for (let dx = -4; dx <= 4; dx++) for (let dy = -2; dy <= 4; dy++) {
      const x = X + dx - bx, z = Z + dz - bz;
      if (x < 0 || z < 0 || x >= CX || z >= CZ || Math.abs(dx) * 0.8 + Math.abs(dz) * 0.7 + Math.abs(dy) * 0.9 + h(X + dx, y + dy, Z + dz) * 0.5 > r * 1.5) continue;
      const at = x | (z << 4) | ((y + dy) << 8);
      if (d[at] === B.AIR || d[at] === N.TIDE || d[at] === N.GLOWCAP || d[at] === N.EMBERGRASS) d[at] = id;
    }
  }
}
/** Weathered pale where it was smoothed, in its own colours elsewhere. */
function tone(L: number, v: number, a: number): number {
  const id = LAYERS[((L % 7) + 7) % 7];
  return v >= -1 && v < HIGH + 2 && a < HALF + 2 ? (id === N.BED_UMBER_DULL ? N.BED_AMBER_DULL : N.BED_PALE_DULL) : id;
}
