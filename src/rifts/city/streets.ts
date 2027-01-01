// What both halves of the city's map are built with: the two styles, rows of
// houses, houses across the way, gates, torn edges, squares and lanes.

import { B } from '../../engine/Blocks';
import { rnd, type Face, type Style } from './kit';

/** Grey stone, white plaster, slate roofs, red lacquer. */
export const LOWER: Style = {
  walls: [B.CALCITE, B.QUARTZ_BLOCK, B.LIMESTONE, B.CALCITE], post: B.SPRUCE_LOG, beam: B.SPRUCE_LOG, base: B.STONE_BRICKS,
  roof: B.ROOF_TILES, stairs: B.ROOF_TILE_STAIRS, slab: B.ROOF_TILE_SLAB, trim: B.CHISELED_STONE_BRICKS, fence: B.CRIMSON_FENCE, plank: B.PLANKS,
  cloth: [B.RED_WOOL, B.ORANGE_WOOL, B.RED_WOOL, B.CYAN_WOOL], leaves: [B.ORANGE_MAPLE_LEAVES, B.GOLDEN_MAPLE_LEAVES, B.MAPLE_LEAVES], log: B.MAPLE_LOG, path: B.SMOOTH_STONE,
  pave: (x, z) => { const r = rnd(x, z, 1); return z % 8 === 0 ? B.SMOOTH_STONE : r < 0.74 ? B.STONE_BRICKS : r < 0.92 ? B.ANDESITE : r < 0.97 ? B.CRACKED_STONE_BRICKS : B.MOSSY_STONE_BRICKS; },
  body: (x, z, h) => { const r = rnd(x + h * 7, z, 2); return h > -4 ? B.STONE_BRICKS : r < 0.5 ? B.STONE : r < 0.8 ? B.ANDESITE : B.COBBLE; },
};
/** Warm clay underfoot, ochre walls, green glazed roofs: the other city. */
export const UPPER: Style = {
  walls: [B.YELLOW_TERRACOTTA, B.SANDSTONE, B.TERRACOTTA, B.YELLOW_TERRACOTTA], post: B.CHERRY_LOG, beam: B.CHERRY_LOG, base: B.LIMESTONE,
  roof: B.PRISMARINE_BRICKS, stairs: B.WARPED_STAIRS, slab: B.WARPED_SLAB, trim: B.LIMESTONE, fence: B.CHERRY_FENCE, plank: B.CHERRY_PLANKS,
  cloth: [B.PURPLE_WOOL, B.YELLOW_WOOL, B.BLUE_WOOL, B.YELLOW_WOOL], leaves: [B.CHERRY_LEAVES], log: B.CHERRY_LOG, path: B.SANDSTONE,
  pave: (x, z) => (z % 8 === 0 ? B.SANDSTONE : (x + z) & 1 || rnd(x, z, 3) < 0.2 ? B.RED_SANDSTONE : B.TERRACOTTA),
  body: (x, z, h) => { const r = rnd(x + h * 5, z, 4); return h > -4 ? B.SANDSTONE : r < 0.6 ? B.TUFF : B.LIMESTONE; },
};

/** Houses in a row along one side of the street, from z0 to z1. */
export function row(f: Face, x0: number, x1: number, z0: number, z1: number, side: 1 | 3, seed: number): void {
  f.pave(x0, z0, x1, z1, f.s.base);
  let z = z0, n = 0;
  while (z <= z1) {
    let w = 6 + Math.floor(rnd(seed, n) * 4);
    if (z1 - z + 1 - w < 5) w = z1 - z + 1;
    f.house(x0, x1, z, z + w - 1, side, w > 6 && rnd(seed, n, 1) < 0.72 ? 2 : 1, seed * 7 + n);
    z += w; n++;
  }
}

/** A house right across the street, too high to climb: the way on is the other face. */
export function across(f: Face, x0: number, x1: number, z0: number, z1: number): void {
  const s = f.s, mid = (x0 + x1) >> 1;
  f.pave(x0, z0, x1, z1, s.base);
  f.box(x0, 0, z0, x1, 6, z1, s.base);
  for (const z of [z0, z1]) {
    const out = z === z0 ? -1 : 1;
    for (let x = x0; x <= x1; x++) for (let h = 0; h <= 6; h++) {
      const post = (x - mid) % 4 === 2 || (x - mid) % 4 === -2 || x === x0 || x === x1;
      f.put(x, h, z, post ? s.post : h === 0 ? s.base : h === 3 || h === 6 ? s.beam : (h === 1 || h === 4 || h === 5) && (h !== 5 || (x & 1)) ? B.REDSTONE_LAMP_LIT : s.walls[0]);
    }
    // great doors, shut
    f.box(mid - 1, 0, z, mid + 1, 2, z, s.plank);
    for (let x = mid - 3; x <= mid + 3; x++) f.put(x, 3, z + out, s.stairs, z === z0 ? 2 : 0);
    f.put(mid - 3, 2, z + out, B.PAPER_LANTERN); f.put(mid + 3, 2, z + out, B.PAPER_LANTERN);
    for (let x = x0; x <= x1; x++) f.put(x, 7, z + out, s.slab);
  }
  for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
    const e = Math.min(z - z0, z1 - z);
    if (e === 0) f.put(x, 7, z, s.stairs, z === z0 ? 2 : 0); else f.put(x, 7, z, s.roof);
    if (e >= 2) f.put(x, 8, z, s.slab);
  }
}

/** A frame for a light gate; the curtain in it is CityScene's. */
export function gate(f: Face, x: number, z: number, name: string): void {
  for (const dx of [-2, 2]) { f.box(x + dx, 0, z, x + dx, 4, z, B.AMETHYST_BLOCK); f.put(x + dx * 1.5, 0, z, f.s.trim); f.put(x + dx * 1.5, 1, z, f.s.slab); }
  for (let dx = -3; dx <= 3; dx++) f.put(x + dx, 5, z, Math.abs(dx) < 3 ? B.AMETHYST_BLOCK : f.s.slab, 1);
  f.put(x, 6, z, f.s.trim); f.put(x - 1, 6, z, f.s.slab); f.put(x + 1, 6, z, f.s.slab);
  f.pave(x - 3, z - 1, x + 3, z + 1, B.SMOOTH_STONE);
  f.mark(name, x + 0.5, 0, z + 0.5);
}

/** Broken ends: single stones left out along a torn edge, row by row. */
export function torn(f: Face, x0: number, x1: number, z: number, dir: 1 | -1, seed: number): void {
  for (let x = x0; x <= x1; x++) { const r = rnd(x, seed, 9); if (r < 0.45) f.hole(x, z); if (r < 0.18) f.hole(x, z + dir); }
}

/** A square with houses around it, the same outline on both faces. */
export function square(L: Face, U: Face, x0: number, x1: number, z0: number, z1: number, seed: number): void {
  for (const f of [L, U]) {
    f.pave(x0, z0, x1, z1);
    const k = f.up > 0 ? 0 : 50, cx = (x0 + x1) >> 1, cz = (z0 + z1) >> 1;
    row(f, x0 - 8, x0 - 1, z0, z1, 3, seed + k); row(f, x1 + 1, x1 + 8, z0, z1, 1, seed + k + 1);
    // a ring in the paving
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
      const d = Math.hypot(x - cx, z - cz);
      if (d > 7.4 && d < 8.6) f.put(x, -1, z, f.up > 0 ? B.SMOOTH_STONE : B.SANDSTONE);
    }
  }
}

/** Walls closing a square's end on both sides of the way through. */
export function ends(L: Face, U: Face, x0: number, x1: number, z: number, a: number, b: number, seed: number): void {
  for (const f of [L, U]) {
    for (const [p, q] of [[x0, a - 1], [b + 1, x1]]) {
      if (q < p) continue;
      f.box(p, 0, z, q, 2, z, f.s.walls[0]);
      for (let x = p; x <= q; x++) { f.put(x, 0, z, f.s.base); f.put(x, 3, z, f.s.stairs, 2); if ((x + seed) % 4 === 0) f.put(x, 1, z, B.REDSTONE_LAMP_LIT); if (x === p || x === q) for (let h = 0; h < 3; h++) f.put(x, h, z, f.s.post); }
    }
  }
}

export function foes(L: Face, U: Face, n: number, cx: number, cz: number, low: [number, number][], high: [number, number][]): void {
  L.mark(`arena:${n}`, cx + 0.5, 0, cz + 0.5);
  for (const [x, z] of low) L.mark(`foe:${n}+`, cx + x + 0.5, 0, cz + z + 0.5);
  for (const [x, z] of high) U.mark(`foe:${n}-`, cx + x + 0.5, 0, cz + z + 0.5);
}

/** A narrower street with houses on both sides. `open`: none on the upper left. */
export function lane(L: Face, U: Face, x0: number, x1: number, z0: number, z1: number, seed: number, open = false): void {
  for (const f of [L, U]) {
    f.pave(x0, z0, x1, z1);
    const k = f.up > 0 ? 0 : 50;
    if (!open || f === L) row(f, x0 - 8, x0 - 1, z0, z1, 3, seed + k);
    row(f, x1 + 1, x1 + 8, z0, z1, 1, seed + k + 1);
  }
}

/** A fire with stones round it, and its sparks (CityScene). */
export function campfire(f: Face, x: number, z: number): void {
  f.put(x, 0, z, B.CAMPFIRE);
  for (const [dx, dz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) f.put(x + dx, 0, z + dz, B.COBBLE_SLAB);
  f.m.mark('fire', x + 0.5, f.soles(0), z + 0.5);
}
