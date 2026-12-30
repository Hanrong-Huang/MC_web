// After the Stopped Clocktower: what is left of old bell houses. One plan of
// the building serves twice: the land gets the few stones still standing, and
// for a minute at midnight the whole of it stands there (midnight.ts).

import { B } from '../engine/Blocks';
import { CX, CZ, type Chunk } from '../engine/Chunk';
import { hash3 } from '../engine/Noise';
import type { WorldGenerator } from '../engine/WorldGenerator';
import { CT } from '../rifts/clock/ids';

/** its middle, the height you stand at, the way its door looks, and a number for its looks */
export interface RuinSpot { x: number; y: number; z: number; dir: number; v: number }
export const RUIN_R = 9;
/** half its width, how far it goes to the front and to the back */
const A = 5, F = 7, T = 2;
type Put = (u: number, y: number, v: number, id: number, meta?: number) => void;

/** From its own frame (u across, v to the front) to the world. */
export const ruinXZ = (s: RuinSpot, u: number, v: number): [number, number] => {
  switch (s.dir) { case 0: return [s.x - u, s.z - v]; case 1: return [s.x - v, s.z + u]; case 2: return [s.x + u, s.z + v]; default: return [s.x + v, s.z - u]; }
};
/** a stair whose high side is to the front, the back, the left (-u) or the right */
const stair = (s: RuinSpot, way: 'f' | 'b' | 'l' | 'r'): number => (s.dir + { f: 0, b: 2, l: 3, r: 1 }[way]) & 3;

/** The house as it was: a hall with a steep roof, a tower over its back with four
 *  dials and a bell in it. `y` counts from the floor. */
export function bellHouse(s: RuinSpot, put: Put): void {
  const old = s.v < 0.5 ? CT.BRICK : B.STONE_BRICKS, roof = B.ROOF_TILES;
  const wall = (u: number, y: number, v: number, id: number = old): void => put(u, y, v, id);
  for (let u = -A; u <= A; u++) for (let v = -F; v <= F; v++) { // floor and hall
    const edge = Math.abs(u) === A || Math.abs(v) === F, post = Math.abs(u) === A && (v + F) % 3 === 0;
    put(u, -1, v, edge ? B.STONE_BRICKS : u === 0 && v > -F + 3 ? B.RED_WOOL : (u + v) & 1 ? CT.FLOOR : B.SMOOTH_STONE);
    for (let y = 0; y < 5; y++) {
      if (!edge) { put(u, y, v, B.AIR); continue; }
      if (v === F && Math.abs(u) <= 1 && y < (u === 0 ? 4 : 3)) { put(u, y, v, B.AIR); continue; } // the way in: an open arch
      const glass = Math.abs(u) === A ? (v + F) % 3 !== 0 && y > 0 && y < 4 : v === -F && Math.abs(u) > 2 && Math.abs(u) < A && y > 0 && y < 4;
      wall(u, y, v, post || (Math.abs(u) === A && Math.abs(v) === F) ? B.CHISELED_STONE_BRICKS : glass ? (y === 3 ? B.SEA_LANTERN : B.GLASS) : old);
    }
  }
  for (let k = 0; k <= A + 1; k++) for (let v = -F - 1; v <= F + 1; v++) for (const m of k === A + 1 ? [0] : [-1, 1]) { // the roof runs front to back
    const u = m * (A + 1 - k), y = 4 + k;
    if (k <= A) { put(u, y, v, B.ROOF_TILE_STAIRS, stair(s, m < 0 ? 'r' : 'l')); if (k > 0 && k < A) put(u, y - 1, v, Math.abs(v) >= F ? (Math.abs(v) === F ? old : B.AIR) : B.PLANKS); } else put(u, y, v, B.ROOF_TILE_SLAB, 0);
    if (Math.abs(v) === F) for (let q = 5; q < y; q++) wall(u, q, v, u === 0 && q === 7 ? CT.LAMP : old);
    if (Math.abs(v) < F && k > 1) for (let q = 5; q < y - 1; q++) put(u, q, v, B.AIR);
  }
  // the tower, over the back of the hall
  const c = -F + 3;
  for (let y = 5; y < 19; y++) for (let u = -T - 1; u <= T + 1; u++) for (let v = c - T - 1; v <= c + T + 1; v++) {
    const a = Math.abs(u), b = Math.abs(v - c), edge = a === T + 1 || b === T + 1, corner = a === T + 1 && b === T + 1;
    if (!edge) { put(u, y, v, y === 13 ? (a === 0 && b === 0 ? B.AIR : B.PLANKS) : B.AIR); continue; }
    if (y < 14) wall(u, y, v, corner ? B.CHISELED_STONE_BRICKS : y === 13 ? CT.BRASS : old);
    else put(u, y, v, corner ? B.CHISELED_STONE_BRICKS : y === 14 ? B.STONE_BRICK_SLAB : y > 16 ? old : B.AIR, corner || y !== 14 ? undefined : 0); // open round the bell
  }
  for (const [du, dv] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) for (let a = -2; a <= 2; a++) for (let y = 8; y <= 12; y++) { // a dial on each side
    const d = Math.hypot(a, y - 10);
    if (d > 2.4) continue;
    const id = d < 0.5 || (a === 0 && y > 10) || (a > 0 && y === 10 && a < 2) ? CT.DIAL_DARK : d > 1.9 ? CT.BRASS : CT.FACE_GLASS;
    put(du * (T + 1) + (du ? 0 : a), y, c + dv * (T + 1) + (dv ? 0 : a), id);
  }
  put(0, 17, c, CT.IRON); put(0, 16, c, CT.BRASS); for (const [u, v] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) put(u, 15, c + v, CT.BRASS);
  for (let k = 0; k <= T + 2; k++) for (let u = -T - 2 + k; u <= T + 2 - k; u++) for (let v = -T - 2 + k; v <= T + 2 - k; v++) { // its hat
    const e = Math.max(Math.abs(u), Math.abs(v)), rim = T + 2 - k, y = 19 + k;
    if (e < rim) { put(u, y, c + v, k === 0 ? B.PLANKS : roof); continue; }
    if (Math.abs(u) === rim && Math.abs(v) === rim) put(u, y, c + v, rim === 0 ? CT.BRASS : B.ROOF_TILE_SLAB, rim === 0 ? undefined : 0);
    else put(u, y, c + v, B.ROOF_TILE_STAIRS, stair(s, Math.abs(v) === rim ? (v < 0 ? 'f' : 'b') : u < 0 ? 'r' : 'l'));
  }
  // inside: benches, books, a table under the tower, lamps
  for (const v of [4, 1]) for (const m of [-1, 1]) for (const u of [2, 3]) put(m * u, 0, v, B.OAK_STAIRS, stair(s, 'f'));
  for (const m of [-1, 1]) { put(m * 4, 0, -F + 1, B.BOOKSHELF); put(m * 4, 1, -F + 1, B.BOOKSHELF); put(m * 3, 0, -F + 1, B.BOOKSHELF); put(m * 4, 0, 5, CT.LAMP); put(m * 3, 0, -1, CT.LAMP); }
  for (const u of [-1, 0, 1]) put(u, 0, -F + 2, u === 0 ? CT.CASE : B.CHISELED_STONE_BRICKS);
  put(-1, 1, -F + 2, B.LANTERN, 0); put(1, 1, -F + 2, B.LANTERN, 0);
}
/** where what is gone by day lies, on the table */
export const RELIC: [number, number, number] = [0, 1.05, -F + 2];

/** How high the walls still stand at a place: gone to the front, best at a back corner. */
function left(gen: WorldGenerator, s: RuinSpot, u: number, v: number): number {
  const [x, z] = ruinXZ(s, u, v), lean = s.v * 7 % 1 < 0.5 ? 1 : -1;
  const h = 3.2 + (u * lean) * 0.42 - (v + F) * 0.3 + (hash3(gen.seed ^ 0x51e5, x >> 1, 0, z >> 1) - 0.5) * 3.4;
  return Math.max(0, Math.min(8, Math.round(h * 1.25)));
}

const EARTH = new Set<number>([B.GRASS, B.SAND, B.RED_SAND, B.TERRACOTTA, B.YELLOW_TERRACOTTA, B.RED_TERRACOTTA, B.MUD]);

/** What the land shows of it by day. */
export function drawRuin(gen: WorldGenerator, c: Chunk, s: RuinSpot): void {
  const S = gen.seed ^ 0x51e6, y0 = s.y;
  const at = (u: number, y: number, v: number, id: number, meta?: number): void => { const [x, z] = ruinXZ(s, u, v); gen.put(c, x, y0 + y, z, id); if (meta !== undefined) gen.putMeta(c, x, y0 + y, z, meta); };
  const R = RUIN_R - 1;
  gen.clearTrees(c, s.x - R, s.z - R, s.x + R, s.z + R, y0 - 2);
  const inside = (x: number, z: number): boolean => gen.inChunk(c, x, z);
  for (let u = -A; u <= A; u++) for (let v = -F; v <= F; v++) {
    const [x, z] = ruinXZ(s, u, v);
    if (!inside(x, z)) continue;
    const q = hash3(S, x, 2, z), h = gen.heightAt(x, z), edge = Math.abs(u) === A || Math.abs(v) === F;
    const own = c.get(x - c.cx * CX, h, z - c.cz * CZ), soil = own === B.SNOW_GRASS || own === B.DIRT || !EARTH.has(own) ? B.GRASS : own; // (what the land about it is made of)
    gen.underpin(c, x, z, y0 - 2, B.DIRT);
    gen.clearCol(c, x, z, y0, Math.max(y0 + 6, h + 2));
    gen.put(c, x, y0 - 1, z, edge || q < 0.42 ? (q < 0.2 ? B.MOSSY_STONE_BRICKS : B.CRACKED_STONE_BRICKS) : q < 0.5 ? B.GRAVEL : soil);
    if (!edge && q > 0.8 && soil === B.GRASS) at(u, 0, v, q > 0.96 ? B.OXEYE_DAISY : q > 0.93 ? B.MOSSY_COBBLE : B.TALL_GRASS);
  }
  const worn = (id: number, q: number): number => (id === B.STONE_BRICKS || id === CT.BRICK ? (q < 0.35 ? (id === CT.BRICK ? CT.BRICK_OLD : B.MOSSY_STONE_BRICKS) : q < 0.6 ? B.CRACKED_STONE_BRICKS : id) : id === B.GLASS || id === B.SEA_LANTERN || id === B.PLANKS || id === CT.LAMP ? B.AIR : id);
  bellHouse(s, (u, y, v, id) => {
    if (y < 0 || y > 7 || id === B.AIR || (Math.abs(u) !== A && Math.abs(v) !== F) || Math.abs(u) > A || Math.abs(v) > F) return;
    const [x, z] = ruinXZ(s, u, v);
    if (!inside(x, z) || y >= left(gen, s, u, v) || y > 4) return;
    const w = worn(id, hash3(S, x, y + 9, z));
    if (w !== B.AIR) at(u, y, v, w);
  });
  // the bell, where it came down
  at(1, 0, -2, CT.BRASS_OLD); at(2, 0, -2, B.STONE_BRICK_SLAB, 0); at(-2, 0, 3, B.MOSSY_COBBLE); at(-3, 0, -3, CT.BRICK_OLD); at(-3, 1, -3, B.STONE_BRICK_SLAB, 0); at(3, 0, 1, B.CRACKED_STONE_BRICKS);
}
