// After the Giant's Room: a teacup somebody huge put down in the grass, a
// little door in its foot, a room inside; and a few things out of their sewing
// box lying about.

import { B } from '../engine/Blocks';
import { CX, CZ, type Chunk } from '../engine/Chunk';
import { hash2 } from '../engine/Noise';
import type { WorldGenerator } from '../engine/WorldGenerator';
import { DX, DZ } from '../rifts/places';
import { BUTTONS, E } from './ids';
import type { Spot } from './plan';

/** the way the little door looks */
export const cupDir = (gen: WorldGenerator, s: { x: number; z: number }): number => Math.floor(hash2(gen.seed ^ 0x51e3, s.x, s.z) * 4);

export function drawCup(gen: WorldGenerator, c: Chunk, s: Spot): void {
  const y = s.y, dir = cupDir(gen, s), grip = (dir + 1) & 3;
  const put = (x: number, yy: number, z: number, id: number, meta?: number): void => { gen.put(c, x, yy, z, id); if (meta !== undefined) gen.putMeta(c, x, yy, z, meta); };
  const x0 = c.cx * CX, z0 = c.cz * CZ, R = 7;
  for (let z = Math.max(z0, s.z - R); z <= Math.min(z0 + CZ - 1, s.z + R); z++) for (let x = Math.max(x0, s.x - R); x <= Math.min(x0 + CX - 1, s.x + R); x++) {
    const dx = x - s.x, dz = z - s.z, d = Math.hypot(dx, dz), out = dx * DX[dir] + dz * DZ[dir], off = Math.abs(dx * DZ[dir] - dz * DX[dir]);
    if (d > 6.4) continue;
    if (d <= 5.4) { // the saucer, let into the grass, its lip a step up
      gen.underpin(c, x, z, y - 2, B.DIRT);
      put(x, y - 1, z, d > 4.4 ? E.CHINA_BLUE : E.CHINA);
      gen.clearCol(c, x, z, y, y + 8);
      if (d > 4.4 && !(out > 0 && off < 1)) put(x, y, z, E.CHINA);
    }
    // the foot, hollow
    if (d <= 2.3) for (let j = 0; j < 2; j++) put(x, y + j, z, Math.max(Math.abs(dx), Math.abs(dz)) <= 1 ? B.AIR : E.CHINA);
    if (Math.max(Math.abs(dx), Math.abs(dz)) <= 1) put(x, y - 1, z, B.CHERRY_PLANKS);
    // the bowl opens towards its rim
    for (const [j, r] of [[2, 2.7], [3, 3.3], [4, 3.7], [5, 3.9], [6, 4.05]] as const) {
      if (d > r) continue;
      const wall = j === 2 || d > r - 1.15;
      put(x, y + j, z, wall ? (j === 5 || j === 3 ? E.CHINA_BLUE : E.CHINA) : j <= 5 ? E.TEA : B.AIR);
    }
  }
  // its handle
  for (const [u, j] of [[4, 5], [5, 5], [6, 4], [6, 3], [5, 2], [4, 2]]) { const x = s.x + DX[grip] * u, z = s.z + DZ[grip] * u; put(x, y + j, z, E.CHINA); }
  const at = (u: number, v: number): [number, number] => [s.x + DX[dir] * v + DZ[dir] * u, s.z + DZ[dir] * v - DX[dir] * u];
  const face = [2, 3, 0, 1][dir]; // (a shape's front looks to +z when its number is 0)
  const [ex, ez] = at(0, 2); put(ex, y, ez, E.CUP_DOOR, face);
  // the room: beds at the back, a stove, a table laid for two
  const [bx, bz] = at(0, -1); put(bx, y, bz, E.TINY_BEDS, face);
  const [sx, sz] = at(-1, -1); put(sx, y, sz, E.TINY_STOVE, face);
  const [tx, tz] = at(1, 0); put(tx, y, tz, E.TINY_TABLE, 0);
  const [lx, lz] = at(1, -1); put(lx, y, lz, B.LANTERN, 0);
}

/** Buttons and thimbles in the grass round a cup. */
export function drawSewing(gen: WorldGenerator, c: Chunk, s: Spot): void {
  const S = gen.seed ^ 0x51e4;
  for (let k = 0; k < 11; k++) {
    const a = hash2(S ^ k, s.x, s.z) * 6.283, d = 10 + hash2(S ^ (k + 40), s.x, s.z) * 32, x = Math.round(s.x + Math.cos(a) * d), z = Math.round(s.z + Math.sin(a) * d);
    if (!gen.inChunk(c, x, z)) continue;
    const lx = x - c.cx * CX, lz = z - c.cz * CZ, h = gen.heightAt(x, z), on = c.get(lx, h, lz), over = c.get(lx, h + 1, lz);
    if ((on !== B.GRASS && on !== B.SNOW_GRASS) || (over !== B.AIR && over !== B.TALL_GRASS && over !== B.POPPY && over !== B.DANDELION)) continue;
    gen.put(c, x, h + 1, z, k % 4 === 3 ? E.THIMBLE : BUTTONS[k % 3]);
    gen.putMeta(c, x, h + 1, z, k & 3);
  }
}
