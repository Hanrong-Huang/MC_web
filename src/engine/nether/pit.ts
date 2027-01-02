// The cold fire pit on the open ground where you come out, the stone beside it with what
// is left of a name, and the lowest place of the old road, where the last of the fire lies
// once the sea has drawn back. Shapes only; what happens there is home.ts.

import type { Chunk } from '../Chunk';
import { clear, put } from './grow';
import { N } from './ids';
import type { LandGen } from './LandGen';

/** You stand this high there. */
export const PIT_Y = 45;
/** half the width of the stone, and its height */
export const STONE_W = 3, STONE_H = 5;

export interface Pit {
  /** the middle of the pit */
  x: number; z: number;
  /** from the open ground to the pit and on to the stone */
  ax: number; az: number;
  /** the middle of the stone's foot */
  sx: number; sz: number;
}

/** The way that lies most across the road, on the side it doesn't lean to: the pit, the stone and the cliff stand there. */
export function asideOf(o: { ux: number; uz: number }): [number, number] { return Math.abs(o.ux) < Math.abs(o.uz) ? [o.ux > 0 ? -1 : 1, 0] : [0, o.uz > 0 ? -1 : 1]; }

/** Beside the road's beginning, well off the road itself; null in a land without a road. */
export function pitOf(g: LandGen): Pit | null {
  const o = g.start;
  if (!o) return null;
  const [ax, az] = asideOf(o);
  return { x: Math.round(o.x) + ax * 9, z: Math.round(o.z) + az * 9, ax, az, sx: Math.round(o.x) + ax * 13, sz: Math.round(o.z) + az * 13 };
}
/** The heap of ash beside it. */
export function heap(p: Pit): [number, number, number][] {
  const u = p.az !== 0 ? 1 : 0, v = 1 - u; // across
  return [[p.x + u * 4, PIT_Y, p.z + v * 4], [p.x + u * 4 - p.ax, PIT_Y, p.z + v * 4 - p.az], [p.x + u * 5, PIT_Y, p.z + v * 5], [p.x + u * 4, PIT_Y + 1, p.z + v * 4]];
}

export function drawPit(g: LandGen, c: Chunk): void {
  const p = pitOf(g);
  if (!p || Math.abs(c.cx * 16 + 8 - p.x) > 26 || Math.abs(c.cz * 16 + 8 - p.z) > 26) return;
  // level ground under all of it
  for (let dz = -7; dz <= 7; dz++) for (let dx = -7; dx <= 7; dx++) {
    const d = Math.hypot(dx, dz), x = p.x + dx, z = p.z + dz;
    if (d > 7) continue;
    for (let y = PIT_Y; y < PIT_Y + 9; y++) clear(c, x, y, z);
    for (let y = PIT_Y - 1; y > PIT_Y - 6; y--) put(c, x, y, z, y === PIT_Y - 1 && d < 5.4 ? ((dx * 7 + dz * 3) % 5 === 0 ? N.CINDERSTONE : N.FORGE_BRICK) : N.CINDERSTONE, y === PIT_Y - 1);
    if (d < 1.6) { put(c, x, PIT_Y - 1, z, N.ASH_SOIL, true); continue; }
    if (d < 2.9) put(c, x, PIT_Y, z, Math.abs(dx) === Math.abs(dz) ? N.CINDERSTONE : N.FORGE_BRICK); // its rim, one step high ...
  }
  clear(c, p.x - p.ax * 2, PIT_Y, p.z - p.az * 2); // ... and open toward you
  for (const [x, y, z] of heap(p)) put(c, x, y, z, N.ASH_SOIL);
  const u = p.az !== 0 ? 1 : 0, v = 1 - u;
  for (let a = -STONE_W - 1; a <= STONE_W; a++) {
    const x = p.sx + u * a, z = p.sz + v * a, edge = a === -STONE_W - 1 || a === STONE_W;
    for (let y = PIT_Y - 1; y > PIT_Y - 8; y--) put(c, x, y, z, N.CINDERSTONE, y === PIT_Y - 1);
    for (let y = PIT_Y; y < PIT_Y + STONE_H + 2; y++) clear(c, x, y, z);
    for (let k = 0; k < STONE_H - (edge ? 1 : 0); k++) put(c, x, PIT_Y + k, z, k === 0 ? N.FORGE_BRICK : N.COLUMN_ROCK);
  }
}

/** The nearest place for the fire to lie: on the ground, on a level with (x,y,z) before it
 *  is up on something. `rock` says what carries, `open` what is air. */
export function restAt(rock: (x: number, y: number, z: number) => boolean, open: (x: number, y: number, z: number) => boolean, x: number, y: number, z: number): { x: number; y: number; z: number } | null {
  for (const tall of [2, 7]) for (let r = 0; r < 12; r++) for (let k = 0; k < Math.max(1, r * 6); k++) {
    const a = k / Math.max(1, r * 6) * Math.PI * 2, X = x + Math.round(Math.cos(a) * r), Z = z + Math.round(Math.sin(a) * r);
    for (let d = 0; d <= tall * 2; d++) { const Y = y + (d & 1 ? (d + 1) >> 1 : -(d >> 1)); if (Y > 29 && open(X, Y, Z) && open(X, Y + 1, Z) && rock(X, Y - 1, Z)) return { x: X, y: Y, z: Z }; }
  }
  return null;
}

/** Where the old road runs lowest, not too far down it: the stretch to carry the fire. */
export function lowOf(g: LandGen): { x: number; z: number; h: number; t: number } | null {
  const o = g.start;
  if (!o) return null;
  let best: { x: number; z: number; h: number; t: number } | null = null, least = 1e9;
  for (let t = 60; t < Math.min(o.len - 34, 150); t += 4) { const q = g.roadAt(t)!, s = q.h + t * 0.012; if (s < least) { least = s; best = { x: Math.round(q.x), z: Math.round(q.z), h: q.h, t }; } }
  return best;
}
