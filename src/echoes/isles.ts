// After the Inverted City: an island that hangs upside down, a few houses
// growing down from it, lamps lit, and one house with something in it. The
// ground looks down: `y` is its row of blocks, the rock goes up from there.

import { B } from '../engine/Blocks';
import { CX, CZ, type Chunk } from '../engine/Chunk';
import { hash2, hash3 } from '../engine/Noise';
import type { WorldGenerator } from '../engine/WorldGenerator';
import { CT } from '../rifts/clock/ids';
import type { Spot } from './plan';

interface House { x: number; z: number; /** half its width and depth */ a: number; b: number; /** the way its door looks */ dir: number; rich: boolean; wall: number }
const DX = [0, -1, 0, 1], DZ = [-1, 0, 1, 0];
const WALLS = [B.CALCITE, B.CHERRY_PLANKS, B.CELADON_TILES] as const;

/** Where the houses of an island stand: the rich one in the middle, others round it. */
function houses(gen: WorldGenerator, s: Spot): House[] {
  const S = gen.seed ^ 0x51e1, r = (k: number): number => hash2(S ^ k, s.x, s.z), turn = Math.floor(r(1) * 4), out: House[] = [];
  out.push({ x: s.x - DX[turn] * 2, z: s.z - DZ[turn] * 2, a: 3, b: 3, dir: turn, rich: true, wall: Math.floor(r(2) * 3) });
  if (s.r >= 10) for (let k = 0, n = s.r >= 12 ? 3 : 2; k < n; k++) {
    const a = Math.atan2(DZ[turn], DX[turn]) + (n === 3 ? [1.25, -1.25, 3.1][k] : [1.35, -1.35][k]), d = s.r - 4.2, x = Math.round(s.x + Math.cos(a) * d), z = Math.round(s.z + Math.sin(a) * d);
    if (Math.max(Math.abs(x - out[0].x) - 3, Math.abs(z - out[0].z) - 3) < 3) continue;
    const dx = s.x - x, dz = s.z - z;
    out.push({ x, z, a: 2, b: 2, dir: Math.abs(dx) > Math.abs(dz) ? (dx < 0 ? 1 : 3) : dz < 0 ? 0 : 2, rich: false, wall: Math.floor(r(9 + k) * 3) });
  }
  return out;
}

/** How far out the island goes that way. */
const rim = (S: number, s: Spot, x: number, z: number): number => { const a = Math.atan2(z, x); return s.r * (0.9 + 0.07 * Math.sin(a * 3 + (S & 7)) + 0.05 * Math.sin(a * 5 + (S >> 3 & 7))); };

export function drawIsle(gen: WorldGenerator, c: Chunk, s: Spot): void {
  const S = gen.seed ^ 0x51e2, y = s.y, x0 = c.cx * CX, z0 = c.cz * CZ;
  const put = (x: number, yy: number, z: number, id: number, meta?: number): void => { gen.put(c, x, yy, z, id); if (meta !== undefined) gen.putMeta(c, x, yy, z, meta); };
  const get = (x: number, yy: number, z: number): number => (gen.inChunk(c, x, z) ? c.get(x - x0, yy, z - z0) : 0);
  const list = houses(gen, s), yard = list[0];
  for (let z = Math.max(z0, s.z - s.r); z <= Math.min(z0 + CZ - 1, s.z + s.r); z++) for (let x = Math.max(x0, s.x - s.r); x <= Math.min(x0 + CX - 1, s.x + s.r); x++) {
    const dx = x - s.x, dz = z - s.z, d = Math.hypot(dx, dz), R = rim(S, s, dx, dz);
    if (d > R) continue;
    const q = hash3(S, x, 1, z), k = 1 - d / R, h = Math.min(10, 1 + Math.round(k ** 0.75 * 8 + hash2(S, x >> 1, z >> 1) * 2.2 * k + (q < 0.12 ? 1 : 0)));
    for (let j = 0; j <= h; j++) {
      const v = hash3(S, x, y + j, z);
      put(x, y + j, z, j === 0 ? B.MOSS_BLOCK : j < 3 && h > 3 ? B.DIRT : v < 0.18 ? B.CALCITE : v < 0.4 ? B.ANDESITE : v < 0.47 ? B.MOSSY_COBBLE : B.STONE);
    }
    if (h > 5 && q > 0.985) put(x, y + h + 1, z, B.AMETHYST_CLUSTER);
    // a path from door to door, laid in the lawn
    const out = Math.hypot(x - (yard.x + DX[yard.dir] * 5), z - (yard.z + DZ[yard.dir] * 5));
    if (out < 2.4 || list.some((o) => { const u = (x - o.x) * DX[o.dir] + (z - o.z) * DZ[o.dir], w = (x - o.x) * DZ[o.dir] - (z - o.z) * DX[o.dir]; return u > 0 && u < o.b + 4 && Math.abs(w) < 1; })) put(x, y, z, q < 0.3 ? B.MOSSY_STONE_BRICKS : q < 0.6 ? B.STONE_BRICKS : B.ANDESITE);
    else if (d > R - 1.6 && q < 0.42) { const n = 1 + Math.floor(q * 9); for (let j = 1; j <= n; j++) put(x, y - j, z, B.GLOW_BERRY_VINES); } // trailing off its edge
    else if (q > 0.86) put(x, y - 1, z, B.GLOW_BERRY_VINES);
  }
  for (const o of list) if (Math.abs(o.x - x0 - 8) < 16 && Math.abs(o.z - z0 - 8) < 16) house(S, s, o, put);
  // a tree hanging its crown down, where there is room
  const ta = Math.atan2(-DZ[yard.dir], -DX[yard.dir]) + 0.75, tx = Math.round(s.x + Math.cos(ta) * (s.r - 4)), tz = Math.round(s.z + Math.sin(ta) * (s.r - 4));
  if (list.every((o) => Math.max(Math.abs(tx - o.x) - o.a, Math.abs(tz - o.z) - o.b) > 2)) {
    for (let j = 1; j <= 5; j++) for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {
      const e = j === 3 || j === 4 ? 2 : j === 5 ? 1 : 0;
      if (e && Math.abs(dx) <= e && Math.abs(dz) <= e && !(Math.abs(dx) === 2 && Math.abs(dz) === 2) && get(tx + dx, y - j, tz + dz) === B.AIR) put(tx + dx, y - j, tz + dz, B.CHERRY_LEAVES);
      if (j < 5 && !dx && !dz) put(tx, y - j, tz, B.CHERRY_LOG);
    }
  }
}

/** A house standing on the underside: floor in the ground, walls down, its roof the lowest. */
function house(S: number, s: Spot, o: House, put: (x: number, y: number, z: number, id: number, meta?: number) => void): void {
  const y = s.y, wall = WALLS[o.wall], tall = o.rich ? 4 : 3;
  const front = (x: number, z: number): number => (x - o.x) * DX[o.dir] + (z - o.z) * DZ[o.dir], across = (x: number, z: number): number => (x - o.x) * DZ[o.dir] - (z - o.z) * DX[o.dir];
  for (let z = o.z - o.b; z <= o.z + o.b; z++) for (let x = o.x - o.a; x <= o.x + o.a; x++) {
    const ex = Math.abs(x - o.x) === o.a, ez = Math.abs(z - o.z) === o.b, f = front(x, z) === o.b, u = across(x, z);
    put(x, y, z, ex && ez ? B.SPRUCE_LOG : B.PLANKS);
    for (let j = 1; j <= tall; j++) {
      let id: number = B.AIR;
      if (ex && ez) id = B.SPRUCE_LOG;
      else if (ex || ez) {
        const mid = Math.abs(u) <= (o.rich ? 1 : 0), door = f && u === 0 && j <= 2;
        id = door ? B.AIR : !f && j === 2 && (ex ? Math.abs(z - o.z) <= (o.rich ? 1 : 0) : mid) ? CT.FACE_GLASS : j === 1 ? B.STONE_BRICKS : wall;
      }
      put(x, y - j, z, id);
    }
  }
  // eaves, and the roof running to a ridge below
  for (let k = 0; k <= Math.max(o.a, o.b) + 1; k++) {
    const a = o.a + 1 - k, b = o.b + 1 - k, yy = y - tall - 1 - k;
    if (a < 0 || b < 0 || yy < y - 9) break;
    for (let z = o.z - b; z <= o.z + b; z++) for (let x = o.x - a; x <= o.x + a; x++) {
      const ex = Math.abs(x - o.x) === a, ez = Math.abs(z - o.z) === b, last = yy === y - 9 || a === 0 || b === 0;
      if (last) put(x, yy, z, B.ROOF_TILE_SLAB, 1);
      else if (!ex && !ez) put(x, yy, z, k === 0 ? B.PLANKS : B.AIR);
      else if (ex && ez) put(x, yy, z, B.ROOF_TILE_SLAB, 1);
      else put(x, yy, z, B.ROOF_TILE_STAIRS, 4 + (ez ? (z < o.z ? 2 : 0) : x < o.x ? 3 : 1)); // (rising towards the ridge, which is down)
    }
  }
  // light in the window, a lamp on either side of the door
  put(o.x, y - tall, o.z, B.GLOWSTONE);
  const fx = o.x + DX[o.dir] * (o.b + 1), fz = o.z + DZ[o.dir] * (o.b + 1);
  for (const w of [-1, 1]) {
    const x = fx + DZ[o.dir] * w * 2, z = fz - DX[o.dir] * w * 2;
    put(x, y - 1, z, B.OAK_FENCE); put(x, y - 2, z, w < 0 && !o.rich ? B.BLUE_PAPER_LANTERN : B.PAPER_LANTERN);
  }
  const back = (u: number, v: number): [number, number] => [o.x - DX[o.dir] * v + DZ[o.dir] * u, o.z - DZ[o.dir] * v - DX[o.dir] * u];
  if (o.rich) {
    const [cx, cz] = back(0, 2); put(cx, y - 1, cz, B.CHEST_LOOT);
    for (const u of [-2, 2]) { const [x, z] = back(u, 2); put(x, y - 1, z, B.BOOKSHELF); put(x, y - 2, z, u < 0 ? B.BOOKSHELF : B.AMETHYST_BLOCK); }
    for (const u of [-2, 2]) { const [x, z] = back(u, 0); put(x, y - 1, z, u < 0 ? B.BARREL : B.ROOF_TILES); }
  } else { const [x, z] = back(1, 1); put(x, y - 1, z, hash2(S, o.x, o.z) < 0.5 ? B.TABLE : B.BARREL); }
}
