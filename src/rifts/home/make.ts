// What the lands of the beaten rifts are put together from: ground noise, trees,
// small houses, stairs, lights. Worker-safe: blocks only, no page, no three.

import { B } from '../../engine/Blocks';
import type { RiftMap } from '../build';

/** Stable noise 0..1 for a cell. */
export function rnd(x: number, z: number, s = 0): number {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(z | 0, 668265263) ^ Math.imul((s | 0) + 11, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
/** Smooth noise 0..1 over cells `size` wide. */
export function hills(x: number, z: number, size: number, s = 0): number {
  const X = x / size, Z = z / size, i = Math.floor(X), j = Math.floor(Z), f = X - i, g = Z - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
  const a = rnd(i, j, s), b = rnd(i + 1, j, s), c = rnd(i, j + 1, s), d = rnd(i + 1, j + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export const soft = (a: number, b: number, v: number): number => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

/** 0 = -z, 1 = -x, 2 = +z, 3 = +x: the way a stair rises, a bed's head points */
export type Side = 0 | 1 | 2 | 3;
export const DX = [0, -1, 0, 1], DZ = [-1, 0, 1, 0];

export interface HouseLook { wall: number; post: number; base: number; floor: number; roof: number; stairs: number; light: number; window?: number; beam?: number; /** the steps inside */ step?: number }

/** A house on the ground at `y` (the first row over the floor): walls from
 *  (x0,z0) to (x1,z1), `h` high, a door in side `door`, a roof with its ridge
 *  along the longer way. Inside: a light, and what `fit` asks for. */
export function house(m: RiftMap, x0: number, z0: number, x1: number, z1: number, y: number, h: number, door: Side, k: HouseLook, fit: { bed?: boolean; chest?: string; shelf?: boolean; loft?: boolean } = {}): void {
  const cx = Math.floor((x0 + x1) / 2), cz = Math.floor((z0 + z1) / 2), along = x1 - x0 >= z1 - z0; // (ridge along x)
  for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
    const ex = x === x0 || x === x1, ez = z === z0 || z === z1, corner = ex && ez;
    for (let d = 1; d <= 3; d++) if (d === 1 || ex || ez) m.put(x, y - d, z, d === 1 && !(ex || ez) ? k.floor : k.base);
    for (let j = 0; j < h; j++) m.put(x, y + j, z, !(ex || ez) ? 0 : corner ? k.post : j === 0 ? k.base : j === h - 1 && k.beam ? k.beam : k.wall);
  }
  // windows, and the way in
  const hole = (x: number, z: number, a: number, b: number, id = 0): void => { for (let j = a; j <= b; j++) m.put(x, y + j, z, id); };
  for (let s = 0; s < 4; s++) {
    const long = s % 2 === 0 ? x1 - x0 : z1 - z0, wx = DX[s] < 0 ? x0 : DX[s] > 0 ? x1 : -1, wz = DZ[s] < 0 ? z0 : DZ[s] > 0 ? z1 : -1;
    if (s === door) { const x = wx < 0 && s % 2 === 0 ? cx : wx, z = s % 2 ? cz : wz; hole(x, z, 0, 1); m.put(x, y - 1, z, k.floor); if (h > 3) m.put(x, y + 2, z, k.beam ?? k.post); continue; }
    if (long < 4) continue;
    for (const q of long > 7 ? [Math.round(long * 0.3), Math.round(long * 0.7)] : [Math.round(long / 2)]) { const x = s % 2 === 0 ? x0 + q : wx, z = s % 2 ? z0 + q : wz; hole(x, z, 1, Math.min(2, h - 2), k.window ?? B.GLASS_PANE); }
  }
  // a second floor (for walls of seven and more), and steps up to it along the back
  if (fit.loft && h >= 7) {
    const side = door % 2 === 0, bx = side ? x0 + 1 : door === 1 ? x1 - 1 : x0 + 1, bz = side ? (door === 0 ? z1 - 1 : z0 + 1) : z0 + 1, dx = side ? 1 : 0, dz = side ? 0 : 1;
    for (let z = z0 + 1; z < z1; z++) for (let x = x0 + 1; x < x1; x++) m.put(x, y + 3, z, k.floor);
    for (let i = 0; i < 4; i++) { const x = bx + dx * i, z = bz + dz * i; for (let j = i; j < 6; j++) m.put(x, y + j, z, j === i ? k.step ?? k.stairs : 0, j === i ? (side ? 3 : 2) : undefined); }
    for (let q = side ? x0 + 2 : z0 + 2; q < (side ? x1 : z1) - 1; q += 3) for (const s of side ? [z0, z1] : [x0, x1]) hole(side ? q : s, side ? s : q, 4, 5, k.window ?? B.GLASS_PANE);
    m.put(cx, y + 2, cz, k.light);
  }
  // the roof: eaves one block out, up to the ridge
  const a0 = along ? z0 : x0, a1 = along ? z1 : x1, b0 = (along ? x0 : z0) - 1, b1 = (along ? x1 : z1) + 1, at = (a: number, b: number, j: number, id: number, meta?: number): void => { if (along) m.put(b, y + j, a, id, meta); else m.put(a, y + j, b, id, meta); };
  for (let i = -1; ; i++) {
    const lo = a0 + i, hi = a1 - i, j = h + i;
    if (lo > hi) break;
    for (let b = b0; b <= b1; b++) {
      const end = b === b0 || b === b1;
      if (lo === hi) { at(lo, b, j, k.roof); continue; }
      at(lo, b, j, k.stairs, along ? 2 : 3); at(hi, b, j, k.stairs, along ? 0 : 1);
      if (!end && (b === b0 + 1 || b === b1 - 1)) for (let a = lo + 1; a < hi; a++) if (i >= 0) at(a, b, j, k.wall); // (the gable)
    }
    if (lo + 1 === hi) { for (let b = b0; b <= b1; b++) { at(lo, b, j + 1, k.roof); at(hi, b, j + 1, k.roof); } break; }
  }
  m.put(cx, y + h - 1, cz, k.light);
  const back = ((door + 2) % 4) as Side, up = fit.loft && h >= 7 ? 4 : 0, sx = s2(DX[back], x0, x1, cx), sz = s2(DZ[back], z0, z1, cz);
  if (fit.bed) { // along the wall opposite the door
    const side = door % 2 === 0; const fx = side ? x0 + 1 : sx, fz = side ? sz : z0 + 1, hx = fx + (side ? 1 : 0), hz = fz + (side ? 0 : 1);
    bed(m, hx, y + up, up ? (side ? (door === 0 ? z0 + 1 : z1 - 1) : hz) : hz, side ? 1 : 0);
  }
  if (fit.chest) { const side = door % 2 === 0, x = side ? x1 - 1 : sx, z = side ? sz : z1 - 1; m.put(x, y, z, B.CHEST); if (fit.chest !== '-') m.mark(`chest:${fit.chest}`, x, y, z); }
  if (fit.shelf) { const side = door % 2 === 0, x = side ? x1 - 1 : (door === 1 ? x0 + 1 : x1 - 1), z = side ? (door === 0 ? z0 + 1 : z1 - 1) : z0 + 1; for (let j = 0; j < Math.min(3, h - 1); j++) m.put(x, y + j, z, B.BOOKSHELF); }
}
const s2 = (d: number, a: number, b: number, mid: number): number => (d < 0 ? a + 1 : d > 0 ? b - 1 : mid);

/** A bed: its foot at (x, y, z), the head one block on toward `side`. */
export function bed(m: RiftMap, x: number, y: number, z: number, side: Side): void {
  m.put(x, y, z, B.BED, side); m.put(x + DX[side], y, z + DZ[side], B.BED_HEAD, side);
}

/** Steps `wide` blocks across, from (x, y, z) up toward `side`, n of them, with room over them. */
export function steps(m: RiftMap, x: number, y: number, z: number, side: Side, n: number, wide: number, id: number, under: number): void {
  const ax = DZ[side] ? 1 : 0, az = DX[side] ? 1 : 0;
  for (let i = 0; i < n; i++) for (let w = 0; w < wide; w++) {
    const X = x + DX[side] * i + ax * w, Z = z + DZ[side] * i + az * w;
    m.put(X, y + i, Z, id, side); m.put(X, y + i - 1, Z, under);
    for (let j = 1; j <= 3; j++) m.put(X, y + i + j, Z, 0);
  }
}

/** Where every hidden corner is written down for the story (see map marks `shard:n`). */
export const shard = (m: RiftMap, n: number, x: number, y: number, z: number): void => { m.mark(`shard:${n}`, x, y, z); };
