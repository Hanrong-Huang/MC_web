// The Inverted City once it is the player's own: what the run kept shut stands
// open, and three quarters more can be walked to from the first square: Willow
// Ward to the east (a house, fields, a tiler's yard), the gardens that hang over
// it, the temple on its terraces to the west, and the isles that drift in the air
// to the north, with land on both their sides. And it has snowed: drifts fill the
// gaps of the lower street, and beyond the first square they go down like stairs
// to the floor of everything. (Worker-safe, like map.ts.)

import { B, SLAB_IDS, STAIR_IDS } from '../../engine/Blocks';
import type { RiftMap } from '../build';
import { hills, house, shard, steps, type HouseLook, type Side } from '../home/make';
import { Face, HIGH, hush, LOW, rnd, type Style } from './kit';
import { LOWER, UPPER } from './streets';
import { DRIFT } from './tiles';

const LOOK: HouseLook = { wall: B.CALCITE, post: B.SPRUCE_LOG, base: B.STONE_BRICKS, floor: B.PLANKS, roof: B.ROOF_TILES, stairs: B.ROOF_TILE_STAIRS, light: B.LANTERN, beam: B.SPRUCE_LOG, step: B.OAK_STAIRS };
const OVER: HouseLook = { wall: B.YELLOW_TERRACOTTA, post: B.CHERRY_LOG, base: B.LIMESTONE, floor: B.CHERRY_PLANKS, roof: B.PRISMARINE_BRICKS, stairs: B.WARPED_STAIRS, light: B.LANTERN, beam: B.CHERRY_LOG, step: B.CHERRY_STAIRS };

/** A street of its own at another height: `at` is where the soles are. */
class Deck extends Face {
  constructor(m: RiftMap, up: 1 | -1, s: Style, private at: number) { super(m, up, s); }
  override y(h: number): number { return this.up > 0 ? this.at + h : this.at - 1 - h; }
  override soles(h: number): number { return this.up > 0 ? this.at + h : this.at - h; }
}
/** The same map upside down, so that a house written for the ground hangs from it: row 0 is the first one under `at`. */
function hung(m: RiftMap, at: number): RiftMap {
  const y = (h: number): number => at - 1 - h;
  return {
    put(x: number, h: number, z: number, id: number, meta?: number): void {
      if (STAIR_IDS.has(id)) meta = (meta ?? 0) ^ 4; else if (SLAB_IDS.has(id) || id === B.LANTERN) meta = meta === 1 ? 0 : 1;
      m.put(x, y(h), z, id, meta);
    },
    get: (x: number, h: number, z: number): number => m.get(x, y(h), z),
    mark: (name: string, x: number, h: number, z: number, yaw?: number): void => m.mark(name, x, y(h), z, yaw),
  } as unknown as RiftMap;
}

/** the middle of the floor under both cities, where the key sticks */
export const BASE = { x: 48, y: 20, z: 356, r: 15 };

/** A drift over a gap: from one edge to the other, a little lower in the middle, ragged at its sides. */
function drift(m: RiftMap, x0: number, x1: number, z0: number, z1: number): void {
  const mid = (z0 + z1) / 2, half = (z1 - z0) / 2 + 1;
  for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
    const side = Math.min(x - x0, x1 - x), sag = Math.round((1 - ((z - mid) / half) ** 2) * 1.4), y = 47 - sag;
    if (side === 0 && rnd(x, z, 71) < 0.5) continue;
    for (let k = 0; k <= 1 + Math.min(3, side) + (rnd(x >> 1, z >> 1, 72) < 0.5 ? 1 : 0); k++) if (!m.get(x, y - k, z)) m.put(x, y - k, z, B.SNOW_BLOCK);
  }
}
/** The great doors of a house across the street, open; snow has blown in. */
function doors(m: RiftMap, z0: number, z1: number): void {
  for (let z = z0 - 1; z <= z1 + 1; z++) for (let x = 47; x <= 49; x++) { for (let y = 48; y <= 50; y++) m.put(x, y, z, 0); m.put(x, 47, z, B.SNOW_BLOCK); }
  m.put(48, 50, (z0 + z1) >> 1, B.PAPER_LANTERN);
}

export function homeCity(m: RiftMap): void {
  // the portcullis of the gatehouse is up for good
  const [a, b] = m.all('port');
  if (a && b) m.box(a.x, a.y, a.z, b.x, b.y, b.z, 0);
  snow(m); ward(m); gardens(m); temple(m); hush(m); isles(m); between(m);
}

/** Ground with a ragged rim: grass, with the city's paving where `road` says so. */
function ground(f: Face, x0: number, z0: number, x1: number, z1: number, seed: number, road: (x: number, z: number) => boolean, grass: number = B.GRASS): void {
  const on = (x: number, z: number): boolean => { const e = Math.min(x - x0, x1 - x, z - z0, z1 - z); return e >= 0 && (e > 2 || road(x, z) || hills(x, z, 5, seed) * 3.4 < e + 0.6); };
  for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) if (on(x, z)) {
    const r = road(x, z);
    f.pave(x, z, x, z, r ? undefined : grass);
    if (!r && grass === B.GRASS) { f.put(x, -2, z, B.DIRT); const q = rnd(x, z, seed); if (q < 0.1) f.put(x, 0, z, q < 0.06 ? B.TALL_GRASS : q < 0.075 ? B.FERN : q < 0.088 ? B.OXEYE_DAISY : B.CORNFLOWER); }
  }
}
/** What `on` answered stands clear of plants. */
const clear = (f: Face, x0: number, z0: number, x1: number, z1: number, h = 6): void => f.box(x0, 0, z0, x1, h, z1, 0);
/** A plank bridge along x (or z) with rails, from soles y0 to y1. */
function bridge(m: RiftMap, along: 'x' | 'z', from: number, to: number, mid: number, y0: number, y1: number): void {
  const n = Math.abs(to - from), d = Math.sign(to - from);
  for (let i = 0; i <= n; i++) {
    const y = Math.round(y0 + ((y1 - y0) * i) / n), prev = i ? Math.round(y0 + ((y1 - y0) * (i - 1)) / n) : y;
    for (let w = -2; w <= 2; w++) {
      const x = along === 'x' ? from + d * i : mid + w, z = along === 'x' ? mid + w : from + d * i, side = Math.abs(w) === 2;
      m.put(x, y - 1, z, side ? B.SPRUCE_LOG : B.PLANKS);
      if (y !== prev && !side) { m.put(x, y - 1, z, B.OAK_STAIRS, along === 'x' ? (y > prev) === (d > 0) ? 3 : 1 : (y > prev) === (d > 0) ? 2 : 0); }
      for (let h = 0; h < 3; h++) m.put(x, y + h, z, 0);
      if (side) { m.put(x, y, z, i % 6 === 0 ? B.STONE_LANTERN : B.CRIMSON_FENCE); }
    }
  }
}

/** Willow Ward: the lane, your house, fields under the open sky, a pond, the tiler's yard. */
function ward(m: RiftMap): void {
  const L = new Face(m, 1, LOWER);
  // out of the first square by its east side
  for (let z = 363; z <= 365; z++) L.box(60, 0, z, 60, 2, z, 0);
  bridge(m, 'x', 61, 73, 364, LOW, LOW);
  const lane = (x: number, z: number): boolean => (Math.abs(z - 364) <= 1 && x <= 112) || (Math.abs(x - 93) <= 1 && z >= 317 && z <= 374) || (z === 337 && x >= 88 && x < 98) || (z === 323 && x > 82 && x < 100);
  ground(L, 74, 312, 114, 374, 3, lane);
  // your house: two floors, a bed, room for more
  clear(L, 76, 349, 88, 361);
  house(m, 77, 351, 86, 358, LOW, 7, 2, LOOK, { bed: true, chest: '-', shelf: true, loft: true });
  for (const z of [359, 360, 361, 362]) L.put(81, -1, z, B.SMOOTH_STONE);
  L.put(79, 0, 360, B.STONE_LANTERN); L.put(84, 0, 360, B.STONE_LANTERN); L.put(88, 0, 353, B.TABLE); L.crates(89, 356, 5, 3);
  // fields: two beds of dark earth each side of a runnel
  for (let z = 350; z <= 359; z++) for (let x = 98; x <= 111; x++) {
    L.put(x, 0, z, 0);
    const water = x === 104 || x === 105;
    L.put(x, -1, z, water ? B.WATER : z === 350 || z === 359 || x === 98 || x === 111 ? B.GRASS : B.FARMLAND); L.put(x, -2, z, B.DIRT);
    if (water && (z === 350 || z === 359)) L.put(x, -1, z, B.SMOOTH_STONE);
    else if (!water && x > 98 && x < 111 && z > 350 && z < 359) { const r = rnd(x, z, 77); L.put(x, 0, z, x < 104 ? (r < 0.3 ? B.WHEAT_1 : B.WHEAT_2) : r < 0.4 ? B.WHEAT_0 : B.WHEAT_1); }
  }
  for (const x of [98, 111]) { L.lamp(x, 354); }
  for (const [x, z, s] of [[80, 370, 0], [100, 370, 1], [108, 370, 2], [89, 346, 1]]) { clear(L, x - 1, z - 1, x + 1, z + 1, 0); L.tree(x, z, s, false); }
  // the pond, a pavilion at its end
  for (let z = 326; z <= 341; z++) for (let x = 76; x <= 90; x++) if (Math.hypot((x - 83) / 6.4, (z - 333) / 6.6) + hills(x, z, 4, 9) * 0.24 < 1.05) { L.put(x, -1, z, B.WATER); L.put(x, -2, z, B.WATER); L.put(x, -3, z, B.CLAY); L.put(x, 0, z, 0); }
  L.box(80, -1, 331, 85, -1, 336, B.PLANKS); L.box(80, -2, 331, 85, -2, 336, B.SPRUCE_LOG); L.box(86, -1, 333, 91, -1, 334, B.PLANKS); clear(L, 80, 331, 91, 336);
  for (const [x, z] of [[80, 331], [85, 331], [80, 336], [85, 336]]) L.box(x, 0, z, x, 2, z, B.SPRUCE_LOG);
  L.box(80, 3, 331, 85, 3, 336, B.ROOF_TILES); for (let k = 79; k <= 86; k++) { L.put(k, 3, 330, B.ROOF_TILE_STAIRS, 2); L.put(k, 3, 337, B.ROOF_TILE_STAIRS, 0); } for (let k = 331; k <= 336; k++) { L.put(79, 3, k, B.ROOF_TILE_STAIRS, 3); L.put(86, 3, k, B.ROOF_TILE_STAIRS, 1); }
  L.box(81, 4, 332, 84, 4, 335, B.ROOF_TILES); L.box(82, 5, 333, 83, 5, 334, B.ROOF_TILE_SLAB); L.put(82, 2, 333, B.LANTERN, 1); L.box(81, 0, 332, 81, 0, 335, B.OAK_STAIRS, 1);
  m.mark('boat', 88.5, LOW - 0.1, 330.5);
  // a neighbour's house, empty
  clear(L, 97, 332, 108, 343);
  house(m, 99, 334, 106, 341, LOW, 4, 1, LOOK, { chest: 'city:isle', shelf: true }); L.put(98, -1, 337, B.SMOOTH_STONE); L.put(98, -1, 338, B.SMOOTH_STONE); L.put(97, 0, 335, B.STONE_LANTERN);
  // the tiler's yard: drift tiles in heaps, some still on their way down onto a roof that was never finished
  clear(L, 97, 316, 111, 329);
  L.box(99, -1, 318, 110, -1, 328, B.SMOOTH_STONE);
  for (const [x, z] of [[101, 319], [109, 319], [101, 324], [109, 324]]) L.box(x, 0, z, x, 3, z, B.SPRUCE_LOG);
  L.box(100, 4, 318, 110, 4, 321, DRIFT.SLATE); L.box(103, 5, 319, 107, 5, 320, DRIFT.GREEN);
  L.box(100, 3, 318, 110, 3, 325, B.SPRUCE_LOG); L.box(102, 3, 320, 108, 3, 323, 0); L.box(102, 4, 320, 108, 5, 320, 0); L.box(102, 4, 321, 108, 4, 321, 0); L.box(102, 5, 319, 108, 5, 319, 0);
  for (const [x, z, h, id] of [[99, 327, 2, DRIFT.SLATE], [100, 327, 3, DRIFT.SLATE], [101, 327, 1, DRIFT.SLATE], [100, 328, 2, DRIFT.SLATE], [104, 327, 2, DRIFT.GREEN], [105, 327, 3, DRIFT.GREEN], [105, 328, 1, DRIFT.GREEN], [108, 327, 1, DRIFT.LAMP], [109, 327, 2, DRIFT.LAMP]] as const) L.box(x, 0, z, x, h, z, id);
  L.put(105, 0, 319, B.FURNACE); L.put(106, 0, 319, B.TABLE); L.lamp(97, 326, true);
  // the storehouse without a door; only a gap where two tiles lie loose (for whoever is small and soft)
  clear(L, 76, 314, 86, 323);
  L.box(77, 0, 315, 84, 3, 322, B.STONE_BRICKS); L.box(78, 0, 316, 83, 3, 321, 0); L.box(76, 4, 314, 85, 4, 323, B.ROOF_TILES); L.box(77, 5, 315, 84, 5, 322, B.ROOF_TILES); L.box(79, 6, 317, 82, 6, 320, B.ROOF_TILE_SLAB);
  L.box(78, -1, 316, 83, -1, 321, B.PLANKS); L.put(80, 3, 318, B.LANTERN, 1); L.put(78, 0, 318, B.CHEST); m.mark('chest:city:vault', 78, LOW, 318); L.put(78, 0, 316, DRIFT.LAMP); L.put(78, 0, 321, DRIFT.LAMP);
  for (const h of [0, 1]) for (const z of [318, 319]) { L.put(84, h, z, B.ROOF_TILES); m.mark('paw', 84, LOW + h, z); }
  L.lamp(87, 321); L.lamp(91, 330); L.lamp(95, 345, true); L.lamp(91, 361); L.lamp(96, 361); L.lamp(108, 362); L.crook(91, 317, 3);
  L.foundations(5);
}

/** The gardens over the ward: turn over anywhere in its northern half and you stand in them. */
function gardens(m: RiftMap): void {
  const U = new Face(m, -1, UPPER), up = hung(m, HIGH);
  // through the row of houses up there, from its street
  U.box(58, 0, 340, 65, 2, 342, 0); U.put(61, 2, 341, B.LANTERN, 0);
  for (let x = 66; x <= 74; x++) { U.pave(x, 340, x, 342); U.put(x, 0, 339, x % 4 ? B.CHERRY_FENCE : B.LIMESTONE); U.put(x, 0, 343, x % 4 ? B.CHERRY_FENCE : B.LIMESTONE); U.put(x, -1, 339, B.LIMESTONE); U.put(x, -1, 343, B.LIMESTONE); }
  const walk = (x: number, z: number): boolean => (Math.abs(z - 341) <= 1 && x <= 100) || (Math.abs(x - 94) <= 1 && z >= 292 && z <= 342) || Math.abs(Math.hypot(x - 94, z - 318) - 6) < 1;
  ground(U, 75, 286, 113, 346, 21, walk, B.MOSS_BLOCK);
  for (const [x, z] of [[82, 334], [84, 322], [105, 332], [107, 316], [80, 310]]) U.tree(x, z, 0);
  // in the middle of the ring a lamp taller than the others
  U.box(93, 0, 317, 95, 0, 319, B.LIMESTONE); U.lamp(94, 318, false, 5);
  for (const [x, z] of [[78, 339], [90, 344], [98, 339], [91, 306], [97, 298]]) U.lamp(x, z, z < 310);
  // two houses at the far end; the way up in one of them
  clear(U, 77, 292, 90, 304, 9); clear(U, 98, 292, 110, 304, 9);
  house(up, 79, 294, 88, 301, 0, 7, 3, OVER, { chest: 'city:loft', shelf: true, loft: true });
  house(up, 100, 294, 107, 301, 0, 4, 1, OVER, { shelf: true });
  for (let x = 89; x <= 99; x++) U.put(x, -1, x < 93 ? 298 : 298, B.SANDSTONE);
  U.stall(102, 324, 1, 5, 2); U.crates(98, 308, 4, 4); U.box(110, 0, 288, 110, 0, 290, B.CHERRY_LOG);
  U.railing(76, 290, 76, 336); U.railing(112, 290, 112, 340);
  // behind the last house, where the garden ends
  shard(m, 5, 109.5, HIGH, 291.5);
  U.foundations(5);
}

/** The temple to the west: three terraces, a bell of gold, and what is under it. */
function temple(m: RiftMap): void {
  const L = new Face(m, 1, LOWER), T1 = new Deck(m, 1, LOWER, LOW + 4), T2 = new Deck(m, 1, LOWER, LOW + 8);
  L.box(37, 0, 361, 43, 8, 367, 0); // (a tree stood in the way there)
  for (const z of [361, 362, 366, 367]) { L.put(37, 0, z, B.STONE_BRICKS); L.put(37, 1, z, z === 362 || z === 366 ? B.STONE_LANTERN : B.ROOF_TILE_SLAB); }
  bridge(m, 'x', 36, 25, 364, LOW, LOW);
  ground(L, 6, 346, 25, 382, 31, (_x, z) => Math.abs(z - 364) <= 2, B.MOSS_BLOCK);
  const wall = (x0: number, z0: number, x1: number, z1: number, y0: number, y1: number): void => { for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) m.put(x, y, z, y === y1 ? ((x * 3 + z) % 7 ? B.STONE_BRICKS : B.MOSSY_STONE_BRICKS) : rnd(x, z, y) < 0.7 ? B.STONE_BRICKS : B.ANDESITE); };
  wall(-8, 344, 7, 384, LOW - 3, LOW + 3); wall(-26, 344, -9, 384, LOW - 3, LOW + 7);
  for (let z = 345; z <= 383; z++) for (let x = -7; x <= 6; x++) if (Math.abs(z - 364) > 2) m.put(x, LOW + 3, z, B.GRASS);
  // the stairs, a lantern at every step's end
  steps(m, 11, LOW, 362, 1, 4, 5, B.STONE_BRICK_STAIRS, B.STONE_BRICKS); steps(m, -5, LOW + 4, 362, 1, 4, 5, B.STONE_BRICK_STAIRS, B.STONE_BRICKS);
  for (const z of [361, 367]) { L.put(13, 0, z, B.STONE_LANTERN); L.put(20, 0, z, B.STONE_LANTERN); T1.put(5, 0, z, B.STONE_LANTERN); T1.put(-3, 0, z, B.STONE_LANTERN); T2.put(-10, 0, z, B.STONE_LANTERN); }
  L.arch(17, 17, 364, 1); clear(L, 14, 362, 20, 366, 9);
  // (the arch stands across the way: posts to both sides of it)
  for (const z of [361, 367]) for (let h = 0; h <= 5; h++) L.put(17, h, z, h ? B.RED_TERRACOTTA : B.CHISELED_STONE_BRICKS);
  for (let z = 359; z <= 369; z++) { L.put(17, 6, z, B.ROOF_TILES); L.put(16, 6, z, B.ROOF_TILE_STAIRS, 3); L.put(18, 6, z, B.ROOF_TILE_STAIRS, 1); if (z > 361 && z < 367) L.put(17, 4, z, B.SPRUCE_LOG); }
  L.put(17, 3, 364, B.PAPER_LANTERN);
  for (const [x, z, s] of [[21, 372, 0], [10, 354, 1], [12, 375, 2]]) L.tree(x, z, s, false);
  for (const [x, z, s] of [[-1, 353, 2], [2, 374, 0]]) T1.tree(x, z, s, false);
  // the hall: posts, an open front, two roofs
  const x0 = -24, x1 = -12, z0 = 356, z1 = 372;
  T2.box(x0, 0, z0, x1, 5, z1, 0); T2.box(x0, 0, z0, x0, 5, z1, B.CALCITE); T2.box(x0, 0, z0, x1 - 4, 5, z0, B.CALCITE); T2.box(x0, 0, z1, x1 - 4, 5, z1, B.CALCITE);
  for (let z = z0; z <= z1; z += 4) for (const x of [x0, x0 + 4, x1 - 4, x1]) if (x === x1 || x === x0 || z === z0 || z === z1) T2.box(x, 0, z, x, 5, z, B.RED_TERRACOTTA);
  for (let z = z0 + 2; z < z1; z += 4) T2.put(x0, 2, z, B.REDSTONE_LAMP_LIT);
  const roof = (h: number, g: number): void => {
    for (let k = 0; k < 2; k++) {
      const a = x0 - 2 + g + k, b = x1 + 2 - g - k, c = z0 - 2 + g + k, d = z1 + 2 - g - k;
      T2.box(a + 1, h + k, c + 1, b - 1, h + k, d - 1, B.ROOF_TILES);
      for (let x = a; x <= b; x++) { T2.put(x, h + k, c, B.ROOF_TILE_STAIRS, 2); T2.put(x, h + k, d, B.ROOF_TILE_STAIRS, 0); }
      for (let z = c + 1; z < d; z++) { T2.put(a, h + k, z, B.ROOF_TILE_STAIRS, 3); T2.put(b, h + k, z, B.ROOF_TILE_STAIRS, 1); }
    }
  };
  roof(6, 0); T2.box(x0 + 3, 8, z0 + 3, x1 - 3, 9, z1 - 3, B.CALCITE); for (let z = z0 + 4; z < z1 - 3; z += 3) { T2.put(x0 + 3, 8, z, B.REDSTONE_LAMP_LIT); T2.put(x1 - 3, 8, z, B.REDSTONE_LAMP_LIT); } roof(10, 3); T2.box(x0 + 6, 12, z0 + 6, x1 - 6, 12, z1 - 6, B.ROOF_TILE_SLAB);
  for (const z of [360, 368]) T2.put(-16, 5, z, B.LANTERN, 1);
  // what they rang here: a bell of gold on a stone, lamps before it
  T2.box(-21, 0, 363, -19, 0, 365, B.CHISELED_STONE_BRICKS); T2.box(-20, 1, 364, -20, 2, 364, B.GOLD_BLOCK); for (const [x, z] of [[-21, 364], [-19, 364], [-20, 363], [-20, 365]]) T2.put(x, 1, z, B.STONE_BRICK_SLAB); T2.put(-18, 0, 362, B.STONE_LANTERN); T2.put(-18, 0, 366, B.STONE_LANTERN);
  T2.put(-22, 0, 370, B.CHEST); m.mark('chest:city:temple', -22, LOW + 8, 370);
  // under it: down behind the hall into the dark, where old water stood
  m.box(-24, LOW, 351, -11, LOW + 4, 381, 0); m.box(-24, LOW - 1, 351, -11, LOW - 1, 381, B.MOSSY_COBBLE ?? B.MOSSY_STONE_BRICKS);
  for (const z of [355, 361, 367, 373]) for (const x of [-21, -15]) m.box(x, LOW, z, x + 1, LOW + 4, z + 1, B.STONE_BRICKS);
  for (let i = 0; i < 8; i++) for (const x of [-18, -17]) { m.box(x, LOW + i, 374 + i, x, LOW + 7, 374 + i, 0); m.put(x, LOW + i, 374 + i, B.STONE_BRICK_STAIRS, 2); for (let y = LOW; y < LOW + i; y++) m.put(x, y, 374 + i, B.STONE_BRICKS); }
  T2.railing(-19, 374, -19, 381, 4); T2.railing(-16, 374, -16, 381, 4); T2.railing(-18, 373, -17, 373, 9);
  for (const [x, z] of [[-13, 353], [-23, 358], [-12.5, 364], [-23, 370], [-13, 372]]) m.mark('foe', x, LOW, z);
  // the last corner of the terrace, behind the hall
  shard(m, 3, -24.5, LOW + 8, 352.5);
  T2.parapet(-26, 344, -26, 384); T2.parapet(-25, 344, -9, 344); T2.parapet(-25, 384, -9, 384); T1.parapet(-8, 344, 7, 344); T1.parapet(-8, 384, 7, 384); T1.parapet(7, 345, 7, 360); T1.parapet(7, 368, 7, 383); T2.parapet(-9, 345, -9, 360); T2.parapet(-9, 368, -9, 383);
  L.foundations(5);
}

/** An isle: a flat top at `y` (soles) with a rim that thins out; under it either stone teeth, or another garden. */
function isle(m: RiftMap, cx: number, cz: number, r: number, y: number, both: boolean, seed: number): void {
  const R = r + 2;
  for (let z = Math.floor(cz - R); z <= cz + R; z++) for (let x = Math.floor(cx - R); x <= cx + R; x++) {
    const d = Math.hypot(x + 0.5 - cx, z + 0.5 - cz) / r + (hills(x, z, 5, seed) - 0.5) * 0.35;
    if (d > 1) continue;
    const deep = both ? (d > 0.86 ? 2 : 4) : 2 + Math.round((1 - d) * r * 0.55 + rnd(x >> 1, z >> 1, seed) * 1.6);
    for (let k = 1; k <= deep; k++) m.put(x, y - k, z, k === 1 ? B.GRASS : both && k === deep ? B.MOSS_BLOCK : k === 2 ? B.DIRT : rnd(x, z, k) < 0.7 ? B.STONE : B.ANDESITE);
    const q = rnd(x, z, seed + 3);
    if (q < 0.14) m.put(x, y, z, q < 0.08 ? B.TALL_GRASS : q < 0.1 ? B.FERN : q < 0.12 ? B.PINK_TULIP : B.CORNFLOWER);
  }
}

/** Isles in the open air to the north. */
function isles(m: RiftMap): void {
  const L = new Face(m, 1, LOWER);
  L.box(40, 0, 376, 42, 2, 376, 0);
  bridge(m, 'z', 377, 391, 41, LOW, LOW + 5);
  // the maple isle: a cottage, a well of still water
  isle(m, 36, 403, 12, LOW + 5, false, 51);
  const A = new Deck(m, 1, LOWER, LOW + 5), P = new Deck(m, 1, LOWER, LOW + 7), Q = new Deck(m, -1, UPPER, LOW + 3), W = new Deck(m, 1, LOWER, LOW + 3);
  A.box(39, 0, 391, 43, 3, 393, 0); clear(A, 27, 401, 36, 410);
  house(m, 28, 402, 34, 407, LOW + 5, 4, 3, LOOK, { chest: 'city:isle', shelf: true });
  A.tree(41, 402, 0, false); A.tree(36, 411, 1, false); A.tree(31, 396, 2, false); A.put(37, 0, 403, B.STONE_LANTERN); A.put(44, 0, 396, B.STONE_LANTERN);
  // the isle with two sides
  bridge(m, 'x', 46, 56, 405, LOW + 5, LOW + 7);
  isle(m, 66, 405, 11, LOW + 7, true, 52);
  P.box(55, 0, 403, 58, 3, 407, 0); P.tree(69, 401, 0, false); P.tree(63, 410, 1, false); P.lamp(60, 401); P.put(70, 0, 409, B.STONE_LANTERN); P.stall(72, 403, 1, 4, 3);
  Q.tree(63, 401, 0, false); Q.lamp(68, 408); Q.lamp(61, 408, true); Q.box(66, 0, 402, 68, 0, 402, B.CHERRY_LOG); Q.put(70, 0, 405, B.STONE_LANTERN);
  m.mark('shard:4', 66.5, LOW + 3, 411.5);
  // the lighthouse isle, and the way back to the ward
  bridge(m, 'x', 72, 87, 400, LOW + 7, LOW + 3);
  isle(m, 95, 398, 9, LOW + 3, false, 53);
  W.box(86, 0, 398, 88, 3, 402, 0); W.tower(97, 400, 3, 3); W.tree(91, 404, 2, false); W.put(92, 0, 396, B.STONE_LANTERN);
  L.box(91, 0, 372, 95, 2, 375, 0);
  bridge(m, 'z', 375, 390, 93, LOW, LOW + 3);
  // cut stones to hop to, off the maple isle: nothing on them but the view
  for (const [x, z, y] of [[22, 396, 6], [17, 399, 7], [12, 396, 8]]) { m.box(x, LOW + y - 2, z, x + 2, LOW + y - 1, z + 2, B.STONE); m.box(x, LOW + y - 1, z, x + 2, LOW + y - 1, z + 2, B.GRASS); }
  m.put(13, LOW + 8, 397, B.PAPER_LANTERN);
}

/** Islets in the gaps of the old way, between the two streets: land on either side of them. */
function between(m: RiftMap): void {
  for (const [x, z, r, s] of [[48, 332, 4.5, 61], [47, 237, 0, 62], [48, 205, 4, 63]]) if (r) {
    for (let k = -5; k <= 5; k++) for (let i = -5; i <= 5; i++) { const d = Math.hypot(i, k) + hills(x + i, z + k, 3, s) * 1.2; if (d < r) { m.put(x + i, 57, z + k, B.GRASS); m.put(x + i, 56, z + k, B.MOSS_BLOCK); } }
    m.put(x + 1, 58, z - 1, B.STONE_LANTERN); m.put(x - 1, 55, z + 1, B.STONE_LANTERN); m.put(x - 1, 58, z + 1, B.TALL_GRASS); m.put(x, 58, z - 2, B.CORNFLOWER);
  }
}

/** What the snow has done to the lower street, and its way down. */
function snow(m: RiftMap): void {
  // the lower street from the first square to the fire, on foot
  drift(m, 44, 52, 324, 343); doors(m, 282, 288);
  drift(m, 44, 52, 212, 228); drift(m, 44, 52, 187, 200);
  for (let z = 78; z <= 87; z++) for (let x = 53; x <= 57; x++) if (!m.get(x, 47, z)) m.put(x, 47, z, B.SNOW_BLOCK);
  // snow on what looks up
  for (let z = 312; z <= 376; z++) for (let x = 29; x <= 68; x++) if (rnd(x >> 1, z >> 1, 73) < 0.42) {
    for (let y = 60; y >= 47; y--) { const id = m.get(x, y, z); if (!id) continue; if (y > 48 && (id === B.ROOF_TILES || id === B.STONE_BRICKS) && !m.get(x, y + 1, z)) m.put(x, y, z, B.SNOW_BLOCK); else if (y === 47 && Math.abs(x - 48) > 3) m.put(x, 47, z, B.SNOW_BLOCK); break; }
  }
  // the way down: out through the parapet behind the first square, round, and back in under it
  for (let x = 52; x <= 56; x++) { for (let y = 48; y <= 50; y++) m.put(x, y, 376, 0); m.put(x, 47, 376, B.SNOW_BLOCK); }
  let y = 47;
  const step = (x0: number, x1: number, z0: number, z1: number, h: number): void => { for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) { m.put(x, h, z, B.SNOW_BLOCK); m.put(x, h - 1, z, B.SNOW_BLOCK); if (rnd(x, z, 74) < 0.6) m.put(x, h - 2, z, B.SNOW_BLOCK); } };
  for (let z = 377; z < 390; z++) step(52, 56, z, z, y--); // (south, 13 down; beside the gate, not behind it)
  step(41, 56, 390, 394, y);
  for (let z = 389; z >= BASE.z + BASE.r - 2; z--) step(41, 45, z, z, Math.max(BASE.y - 1, --y));
  // the floor of everything: dark wood, a ring of brass, and light in the grooves
  for (let z = BASE.z - BASE.r; z <= BASE.z + BASE.r; z++) for (let x = BASE.x - BASE.r; x <= BASE.x + BASE.r; x++) {
    const d = Math.hypot(x - BASE.x, z - BASE.z);
    if (d > BASE.r + 0.3) continue;
    m.put(x, BASE.y - 1, z, d > BASE.r - 1.2 ? B.GOLD_BLOCK : Math.abs(d - 9) < 0.6 ? B.REDSTONE_LAMP_LIT : Math.abs(d - 4) < 0.6 ? B.GOLD_BLOCK : B.CRIMSON_PLANKS);
    m.put(x, BASE.y - 2, z, d > BASE.r - 1.2 ? B.GOLD_BLOCK : B.CRIMSON_PLANKS);
  }
  m.put(BASE.x, BASE.y, BASE.z, B.GOLD_BLOCK);
  // (behind the key: the way in, to what it winds)
  m.mark('deep', BASE.x + 0.5, BASE.y, BASE.z - 5.5, 0);
  for (const [dx, dz] of [[6, 6], [-6, 6], [6, -6], [-6, -6]]) { m.put(BASE.x + dx, BASE.y, BASE.z + dz, B.CHISELED_STONE_BRICKS); m.put(BASE.x + dx, BASE.y + 1, BASE.z + dz, B.PAPER_LANTERN); }
}
