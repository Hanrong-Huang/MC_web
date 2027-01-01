// Landmarks of the version-2 biomes: a torii shrine in the cherry groves, tea
// houses under the maples and bamboo, a bath house on the hot springs, a
// pavilion over the lotus water and a drowned temple on the reef. Planned by
// Landmarks.planLandmark (which only ever sees these biome names in version-2
// worlds) and drawn through the same clipped Frame helpers.

import { B, CORALS } from './Blocks';
import type { Chunk } from './Chunk';
import { hash3 } from './Noise';
import type { WorldGenerator } from './WorldGenerator';
import { frameOf, type Frame, type Landmark } from './Landmarks';

const SEA = 64;
type Side = 'f' | 'b' | 'l' | 'r';

/** Write a shaped block and the state it needs (stair facing, slab half, …). */
function shaped(f: Frame, u: number, y: number, v: number, id: number, meta: number): void {
  f.set(u, y, v, id); f.g.putMeta(f.c, f.x(u, v), y, f.z(u, v), meta);
}
/** Stairs whose tall side points toward `l`. */
const stairs = (f: Frame, u: number, y: number, v: number, l: Side, id: number, flip = false): void => shaped(f, u, y, v, id, f.wd(l) + (flip ? 4 : 0));
const slab = (f: Frame, u: number, y: number, v: number, id: number, upper = false): void => shaped(f, u, y, v, id, upper ? 1 : 0);

/** Level a pad at height y: fill dips, clear the air above. */
function pad(f: Frame, u0: number, v0: number, u1: number, v1: number, y: number, id: number, head: number): void {
  for (let u = u0; u <= u1; u++) for (let v = v0; v <= v1; v++) { f.pin(u, v, y - 1, B.DIRT); f.set(u, y, v, id); f.clear(u, v, y + 1, y + head); }
}

/** Sweeping hipped roof: a slab eave with upturned corners, then rings of tiles. */
function hipRoof(f: Frame, u0: number, v0: number, u1: number, v1: number, y: number, under: number): number {
  for (let u = u0; u <= u1; u++) for (let v = v0; v <= v1; v++) {
    const e = u === u0 || u === u1 || v === v0 || v === v1;
    if (e) slab(f, u, y, v, B.ROOF_TILE_SLAB, (u === u0 || u === u1) && (v === v0 || v === v1));
    else f.set(u, y, v, u === u0 + 1 || u === u1 - 1 || v === v0 + 1 || v === v1 - 1 ? B.ROOF_TILES : under);
  }
  let a = u0 + 1, b = u1 - 1, c = v0 + 1, d = v1 - 1, k = 0;
  for (; a <= b && c <= d; a++, b--, c++, d--, k++) {
    if (a === b || c === d) { // the ridge
      for (let u = a; u <= b; u++) for (let v = c; v <= d; v++) f.set(u, y + 1 + k, v, B.ROOF_TILES);
      for (let u = a; u <= b; u++) for (let v = c; v <= d; v++) if (u === a || u === b || v === c || v === d) slab(f, u, y + 2 + k, v, B.ROOF_TILE_SLAB);
      return y + 2 + k;
    }
    for (let u = a; u <= b; u++) for (let v = c; v <= d; v++) {
      const s: Side | null = v === c ? 'b' : v === d ? 'f' : u === a ? 'r' : u === b ? 'l' : null;
      if (!s) { if (k > 0) f.set(u, y + 1 + k, v, under); else f.set(u, y + 1 + k, v, B.AIR); continue; }
      if ((u === a || u === b) && (v === c || v === d)) f.set(u, y + 1 + k, v, B.ROOF_TILES);
      else stairs(f, u, y + 1 + k, v, s, B.ROOF_TILE_STAIRS);
    }
  }
  return y + k;
}

const stoneLamp = (f: Frame, u: number, y: number, v: number): void => { f.pin(u, v, y, B.ANDESITE); f.clear(u, v, y + 1, y + 3); f.set(u, y + 1, v, B.STONE_LANTERN); };

// --- shrine ----------------------------------------------------------------------

/** Torii, a lantern-lined path and a small raised hall. */
function shrine(f: Frame, lm: Landmark): void {
  const y = lm.y, W = lm.w, D = lm.d, m = W >> 1, S = f.g.seed ^ 0x7031;
  for (let u = 0; u < W; u++) for (let v = 0; v < D; v++) {
    const path = Math.abs(u - m) <= 1, r = hash3(S, lm.ox + u, v, lm.oz);
    pad(f, u, v, u, v, y, path ? (r < 0.2 ? B.GRAVEL : r < 0.35 ? B.MOSSY_COBBLE : B.ANDESITE) : B.GRASS, 12);
    if (!path) { if (r < 0.34) f.set(u, y + 1, v, B.PINK_PETALS); else if (r < 0.4) f.set(u, y + 1, v, B.FERN); }
  }
  // the gate: two red posts, a tie beam and a long dark lintel turned up at the ends
  for (const s of [-3, 3]) {
    f.set(m + s, y + 1, 1, B.SMOOTH_STONE);
    for (let k = 2; k <= 6; k++) f.set(m + s, y + k, 1, B.RED_TERRACOTTA);
  }
  for (let u = m - 4; u <= m + 4; u++) f.set(u, y + 5, 1, B.RED_TERRACOTTA);
  f.set(m, y + 6, 1, B.RED_TERRACOTTA);
  for (let u = m - 4; u <= m + 4; u++) f.set(u, y + 7, 1, B.RED_TERRACOTTA);
  for (let u = m - 5; u <= m + 5; u++) slab(f, u, y + (Math.abs(u - m) === 5 ? 7 : 8), 1, B.ROOF_TILE_SLAB, Math.abs(u - m) === 5);
  for (const v of [4, 7]) for (const s of [-3, 3]) f.set(m + s, y + 1, v, B.STONE_LANTERN);
  // the hall, on a stone base with steps up the front
  const a = m - 3, b = m + 3, c = 10, d = 15, h = y + 1;
  f.box(a, h, c, b, h, d, B.STONE_BRICKS);
  for (let u = m - 1; u <= m + 1; u++) stairs(f, u, h, c - 1, 'b', B.STONE_BRICK_STAIRS);
  for (let u = a; u <= b; u++) for (let v = c; v <= d; v++) f.set(u, h, v, u === a || u === b || v === c || v === d ? B.STONE_BRICKS : B.CHERRY_PLANKS);
  for (const [u, v] of [[a, c], [b, c], [a, d], [b, d], [m - 1, c + 2], [m + 1, c + 2]]) for (let k = 1; k <= 3; k++) f.set(u, h + k, v, B.RED_TERRACOTTA);
  for (let k = 1; k <= 3; k++) {
    for (let v = c + 2; v <= d; v++) { if (v === d) continue; f.set(a, h + k, v, k === 2 && v === c + 3 ? B.PAPER_LANTERN : B.CHERRY_PLANKS); f.set(b, h + k, v, k === 2 && v === c + 3 ? B.PAPER_LANTERN : B.CHERRY_PLANKS); }
    for (let u = a + 1; u < b; u++) f.set(u, h + k, d, B.CHERRY_PLANKS);
    f.set(a + 1, h + k, c + 2, B.CHERRY_PLANKS); f.set(b - 1, h + k, c + 2, B.CHERRY_PLANKS);
  }
  f.set(m, h + 3, c + 2, B.CHERRY_PLANKS);
  f.set(m, h + 1, d - 1, B.CHEST_LOOT);
  f.set(m - 1, h + 1, d - 1, B.BLUE_PAPER_LANTERN); f.set(m + 1, h + 1, d - 1, B.BLUE_PAPER_LANTERN);
  hipRoof(f, a - 1, c - 1, b + 1, d + 1, h + 4, B.CHERRY_PLANKS);
  f.set(m - 2, h + 3, c, B.PAPER_LANTERN); f.set(m + 2, h + 3, c, B.PAPER_LANTERN);
}

// --- tea house ---------------------------------------------------------------------

/** A low house on a deck with paper walls, a hearth and a gravel garden. */
function teaHouse(f: Frame, lm: Landmark, bamboo: boolean): void {
  const y = lm.y, W = lm.w, D = lm.d, S = f.g.seed ^ 0x7ea0;
  const PL = bamboo ? B.BAMBOO_PLANKS : B.MAPLE_PLANKS, LOG = bamboo ? B.BAMBOO_BLOCK : B.MAPLE_LOG, SL = bamboo ? B.BAMBOO_SLAB : B.MAPLE_SLAB, FE = bamboo ? B.BAMBOO_FENCE : B.MAPLE_FENCE;
  for (let u = 0; u < W; u++) for (let v = 0; v < D; v++) {
    const r = hash3(S, lm.ox + u, v, lm.oz);
    pad(f, u, v, u, v, y, v < 5 ? (r < 0.12 ? B.MOSS_BLOCK : B.GRAVEL) : B.GRASS, 9);
  }
  // garden: stepping stones, a pond with a lotus, a lantern, a clipped bush
  for (const [u, v] of [[6, 0], [6, 2], [7, 3]]) f.set(u, y, v, B.SMOOTH_STONE);
  for (let u = 1; u <= 3; u++) for (let v = 1; v <= 3; v++) { if ((u === 1 || u === 3) && (v === 1 || v === 3)) { f.set(u, y, v, B.MOSS_BLOCK); continue; } f.set(u, y - 1, v, B.CLAY); f.set(u, y, v, B.WATER); }
  f.set(2, y + 1, 2, B.LOTUS_FLOWER); f.set(3, y + 1, 1, B.STONE_LANTERN); f.set(1, y + 1, 3, B.FERN);
  f.set(W - 2, y, 2, B.MOSS_BLOCK); f.set(W - 2, y + 1, 2, bamboo ? B.BAMBOO_LEAVES : B.ORANGE_MAPLE_LEAVES); f.set(W - 3, y + 1, 1, B.STONE_LANTERN);
  // deck and house
  const a = 1, b = W - 2, c = 5, d = D - 2, h = y + 1;
  for (let u = a; u <= b; u++) for (let v = c; v <= d; v++) f.set(u, h, v, PL);
  for (let u = 6; u <= 7; u++) slab(f, u, h, c - 1, SL);
  const p = a + 1, q = b - 1, r0 = c + 2, r1 = d - 1;
  for (let u = p; u <= q; u++) for (let v = r0; v <= r1; v++) {
    const eu = u === p || u === q, ev = v === r0 || v === r1;
    if (!eu && !ev) continue;
    const post = (eu && ev) || ((u - p) % 3 === 0 && ev) || (eu && (v - r0) % 3 === 0);
    for (let k = 1; k <= 3; k++) f.set(u, h + k, v, post ? LOG : k === 1 ? PL : k === 2 ? B.WOOL : B.WOOL);
  }
  f.clear(6, r0, h + 1, h + 2); f.clear(7, r0, h + 1, h + 2);
  f.set(6, h + 3, r0, PL); f.set(7, h + 3, r0, PL);
  for (const u of [a, b]) for (let k = 1; k <= 3; k++) f.set(u, h + k, c, k === 3 ? LOG : FE);
  for (const u of [a, b]) for (let v = c + 1; v < r0; v++) f.set(u, h + 1, v, FE);
  f.set(a + 2, h + 3, c, B.PAPER_LANTERN); f.set(b - 2, h + 3, c, B.PAPER_LANTERN);
  // inside: a sunken hearth, low table, cushions, a chest and a shelf
  const mu = (p + q) >> 1, mv = (r0 + r1) >> 1;
  f.set(mu, h, mv, B.STONE_BRICKS); f.set(mu, h + 1, mv, B.CAMPFIRE);
  slab(f, mu + 2, h + 1, mv, SL); f.set(mu + 2, h + 2, mv, B.FLOWER_POT);
  for (const [du, dv] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) if (mv + dv > r0 && mv + dv < r1) f.set(mu + du, h + 1, mv + dv, bamboo ? B.MOSS_CARPET : B.LEAF_LITTER);
  f.set(p + 1, h + 1, r1 - 1, B.CHEST_LOOT); f.set(q - 1, h + 1, r1 - 1, B.BOOKSHELF); f.set(p + 1, h + 3, mv, B.PAPER_LANTERN); f.set(q - 1, h + 3, mv, B.PAPER_LANTERN);
  hipRoof(f, a - 1, c - 1, b + 1, d + 1, h + 4, PL);
}

// --- bath house ------------------------------------------------------------------------

/** A fenced hot pool with a half-open pavilion beside it. */
function bathHouse(f: Frame, lm: Landmark): void {
  const y = lm.y, W = lm.w, D = lm.d;
  pad(f, 0, 0, W - 1, D - 1, y, B.CALCITE, 9);
  for (let u = 0; u < W; u++) for (let v = 0; v < D; v++) {
    const e = u === 0 || u === W - 1 || v === 0 || v === D - 1;
    if (e && !(v === 0 && Math.abs(u - (W >> 1)) <= 1)) { f.set(u, y + 1, v, B.BAMBOO_FENCE); if ((u + v) % 4 === 0) { f.set(u, y + 1, v, B.BAMBOO_BLOCK); f.set(u, y + 2, v, B.BAMBOO_BLOCK); } }
  }
  // the pool: rounded, two deep, vents bubbling below, big stones round the rim
  const pu = W >> 1, pv = 5;
  for (let u = 2; u < W - 2; u++) for (let v = 2; v <= 8; v++) {
    const q = Math.hypot((u - pu) / 5.2, (v - pv) / 3.3);
    if (q < 1) { f.set(u, y - 2, v, (u * 3 + v * 5) % 7 === 0 ? B.STEAM_VENT : B.CALCITE); f.set(u, y - 1, v, q > 0.72 ? B.CALCITE : B.WATER); f.set(u, y, v, B.WATER); }
    else if (q < 1.28) { const r = hash3(f.g.seed ^ 0xba7, lm.ox + u, v, lm.oz); f.set(u, y, v, r < 0.5 ? B.ANDESITE : B.TUFF); if (r < 0.2) f.set(u, y + 1, v, B.ANDESITE); else if (r > 0.86) f.set(u, y + 1, v, B.FERN); }
  }
  f.set(1, y + 1, 1, B.STONE_LANTERN); f.set(W - 2, y + 1, 1, B.STONE_LANTERN);
  // pavilion over the back edge
  const a = 2, b = W - 3, c = 9, d = D - 2, h = y + 1;
  for (let u = a; u <= b; u++) for (let v = c; v <= d; v++) f.set(u, h, v, B.BAMBOO_PLANKS);
  for (let u = pu - 1; u <= pu + 1; u++) slab(f, u, h, c - 1, B.BAMBOO_SLAB);
  for (const u of [a, (a + pu) >> 1, (b + pu + 1) >> 1, b]) for (const v of [c, d]) for (let k = 1; k <= 3; k++) f.set(u, h + k, v, B.BAMBOO_BLOCK);
  for (let u = a + 1; u < b; u++) for (let k = 1; k <= 3; k++) if (u !== ((a + pu) >> 1) && u !== ((b + pu + 1) >> 1)) f.set(u, h + k, d, k === 2 ? B.WOOL : B.BAMBOO_PLANKS);
  f.set(a + 1, h + 1, d - 1, B.CHEST_LOOT); f.bed(b - 1, h + 1, d - 1, 'l');
  f.set(a + 1, h + 3, c, B.BLUE_PAPER_LANTERN); f.set(b - 1, h + 3, c, B.BLUE_PAPER_LANTERN); f.set(pu, h + 3, d - 1, B.PAPER_LANTERN);
  hipRoof(f, a - 1, c - 1, b + 1, d + 1, h + 4, B.BAMBOO_PLANKS);
}

// --- lotus pavilion -----------------------------------------------------------------------

/** An open tiled pavilion on stilts with a crooked boardwalk to it. */
function lotusPavilion(f: Frame, lm: Landmark): void {
  const y = SEA + 1, W = lm.w, m = W >> 1;
  const deck = (u: number, v: number, rail = false): void => { f.clear(u, v, y, y + 9); f.set(u, y, v, B.CHERRY_PLANKS); if (rail) f.set(u, y + 1, v, B.CHERRY_FENCE); };
  const pile = (u: number, v: number): void => { for (let k = f.ground(u, v); k < y; k++) f.set(u, k, v, B.CHERRY_LOG); };
  // nine-turn boardwalk: evil spirits, it is said, only walk straight
  const run: [number, number][] = [];
  let u = m - 3;
  for (let v = 0; v < 9; v++) { run.push([u, v]); if (v % 4 === 2) for (let k = 0; k < 3; k++) run.push([++u, v]); }
  for (const [a, v] of run) for (let du = 0; du < 2; du++) deck(a + du, v);
  for (const [a, v] of run) if (v % 2 === 0) pile(a, v);
  const v0 = 8, v1 = 16, a = m - 4, b = m + 4;
  for (let uu = a; uu <= b; uu++) for (let v = v0; v <= v1; v++) {
    const e = uu === a || uu === b || v === v0 || v === v1, gate = v === v0 && uu >= m - 1 && uu <= m + 4 && uu < b;
    deck(uu, v, e && !gate);
  }
  for (const uu of [a, b]) for (const v of [v0, v1]) { pile(uu, v); for (let k = 1; k <= 4; k++) f.set(uu, y + k, v, B.RED_TERRACOTTA); }
  for (const uu of [m - 1, m + 1]) for (const v of [v0 + 3, v0 + 5]) pile(uu, v);
  for (let uu = a + 1; uu < b; uu++) { slab(f, uu, y + 4, v0, B.CHERRY_SLAB, true); slab(f, uu, y + 4, v1, B.CHERRY_SLAB, true); }
  for (let v = v0 + 1; v < v1; v++) { slab(f, a, y + 4, v, B.CHERRY_SLAB, true); slab(f, b, y + 4, v, B.CHERRY_SLAB, true); }
  for (const uu of [a + 1, b - 1]) for (const v of [v0 + 1, v1 - 1]) f.set(uu, y + 4, v, B.PAPER_LANTERN);
  slab(f, m, y + 1, v0 + 4, B.STONE_BRICK_SLAB); f.set(m, y + 2, v0 + 4, B.FLOWER_POT);
  for (const s of [-2, 2]) stairs(f, m + s, y + 1, v0 + 4, s < 0 ? 'l' : 'r', B.CHERRY_STAIRS);
  f.set(m, y + 1, v1 - 1, B.CHEST_LOOT);
  const top = hipRoof(f, a - 1, v0 - 1, b + 1, v1 + 1, y + 5, B.CELADON_TILES);
  f.set(m, top, v0 + 4, B.STONE_LANTERN);
}

// --- coral ruin --------------------------------------------------------------------------------

/** A drowned round temple: broken prismarine columns, sea lanterns, corals. */
function coralRuin(f: Frame, lm: Landmark): void {
  const S = f.g.seed ^ 0xc04a, y = lm.y, m = lm.w >> 1;
  const wet = (u: number, yy: number, v: number, id: number): void => { if (yy < SEA) f.set(u, yy, v, id); };
  for (let u = 0; u < lm.w; u++) for (let v = 0; v < lm.d; v++) {
    const q = Math.hypot(u - m, v - m), r = hash3(S, lm.ox + u, 1, lm.oz + v);
    if (q > 7.6) continue;
    for (let k = y + 1; k <= y + 9; k++) wet(u, k, v, B.WATER);
    for (let k = Math.min(y, f.ground(u, v)); k <= y; k++) f.set(u, k, v, r < 0.12 ? B.SAND : r < 0.25 ? B.MOSSY_STONE_BRICKS : B.PRISMARINE_BRICKS);
    if (q < 3.4 && q > 2.4) wet(u, y + 1, v, r < 0.2 ? CORALS[Math.floor(r * 24.9)][0] : B.PRISMARINE_BRICKS);
    else if (q <= 1) f.set(u, y, v, B.SEA_LANTERN);
    else if (r > 0.78) wet(u, y + 1, v, r > 0.93 ? B.SEA_PICKLE : r > 0.86 ? CORALS[Math.floor((r - 0.86) / 0.0701 * 5)][1] : B.SEAGRASS);
  }
  for (let k = 0; k < 8; k++) {
    const an = k / 8 * Math.PI * 2 + 0.39, u = Math.round(m + Math.cos(an) * 6.2), v = Math.round(m + Math.sin(an) * 6.2), r = hash3(S ^ 1, k, lm.ox, lm.oz);
    const n = r < 0.3 ? 2 : r < 0.5 ? 4 : 6;
    for (let j = 1; j <= n; j++) wet(u, y + j, v, j === n && n === 6 ? B.SEA_LANTERN : B.PRISMARINE_BRICKS);
    const c = CORALS[k % 5];
    wet(u, y + n + 1, v, n === 6 ? B.PRISMARINE_BRICKS : c[1]);
    if (n < 6) wet(u + (u > m ? 1 : -1), y + 1, v, c[0]);
  }
  wet(m, y + 1, m, B.CHEST_LOOT);
}

export function drawWideLandmark(g: WorldGenerator, c: Chunk, lm: Landmark): void {
  const f = frameOf(g, c, lm);
  switch (lm.kind) {
    case 'shrine': return shrine(f, lm);
    case 'tea_house': return teaHouse(f, lm, g.biomeLabel(lm.ox + (lm.w >> 1), lm.oz + (lm.d >> 1)) === 'bamboo_grove');
    case 'bath_house': return bathHouse(f, lm);
    case 'lotus_pavilion': return lotusPavilion(f, lm);
    case 'coral_ruin': return coralRuin(f, lm);
  }
}
