// The two built places of the tide lands. The Sunken Forge stands on the sea
// bed: its yard and great hall are open at low tide only, its decks and
// towers always. The Rope Market hangs on chains over the lava, one bridge
// away from the shore. Both are worked out from their square of land, column
// by column, so neighbouring chunks agree.

import { Chunk, CY } from '../Chunk';
import { B } from '../Blocks';
import { hash3 } from '../Noise';
import { DRY_Y, HIGH_Y, LOW_Y, N } from './ids';
import { clear, put } from './grow';
import type { LandGen } from './LandGen';

export type CityKind = 'forge' | 'market';
export interface City {
  kind: CityKind;
  x: number; z: number;
  /** where you stand: the forge's yard, or the market's boards */
  y: number;
  /** the market's bridge runs this way */
  ux: number; uz: number;
}
export const CITY_NAMES: Record<CityKind, string> = { forge: 'Sunken Forge', market: 'Rope Market' };
const CELL = 256, REACH = 34;
/** forge: the yard, and the decks above the high-water line */
const YARD = 31, DECK = 43, EMBER = B.SHROOMLIGHT;
const cities_: WeakMap<LandGen, Map<string, City | null>> = new WeakMap();
const { abs, max, min, floor, round, hypot } = Math;

/** The city in a square of land, if it has one. Forges and markets take turns. */
export function cityIn(g: LandGen, gx: number, gz: number): City | null {
  let m = cities_.get(g);
  if (!m) cities_.set(g, m = new Map());
  const k = `${gx},${gz}`, had = m.get(k);
  if (had !== undefined) return had;
  let v: City | null = null;
  const first: CityKind = (gx + gz) & 1 ? 'market' : 'forge';
  for (const kind of [first, first === 'forge' ? 'market' : 'forge'] as CityKind[]) for (let t = 0; t < 26 && !v; t++) {
    const h = (a: number): number => hash3(g.seed ^ 0x7a10, gx * 57 + t, a + (kind === 'forge' ? 0 : 9), gz), x = gx * CELL + 36 + floor(h(1) * (CELL - 72)), z = gz * CELL + 36 + floor(h(2) * (CELL - 72));
    if (g.nearClock(x, z, 34) || g.nearRoad(x, z, 28) || g.hillNear(x, z, 124, 110) || g.hollowNear(x, z, 126)) continue;
    v = kind === 'forge' ? forgeAt(g, x, z) : marketAt(g, x, z);
  }
  if (m.size > 100) m.clear();
  m.set(k, v);
  return v;
}
/** Flats most of the way round, nothing tall in the way. */
function forgeAt(g: LandGen, x: number, z: number): City | null {
  let flat = 0;
  for (let i = 0; i < 12; i++) {
    const a = i * 0.5236, r = i & 1 ? 23 : 12, f = g.standAt(round(x + Math.cos(a) * r), round(z + Math.sin(a) * r), 8, 60);
    if (f < 0 || f > YARD + 9 || g.densityAt(round(x + Math.cos(a) * r), 62, round(z + Math.sin(a) * r)) > 0) return null;
    if (f >= LOW_Y + 1 && f < YARD + 5) flat++;
  }
  return flat >= 7 ? { kind: 'forge', x, z, y: YARD, ux: 1, uz: 0 } : null;
}
/** A shore to tie the bridge to, and open lava under the rest. */
function marketAt(g: LandGen, x: number, z: number): City | null {
  const low = (X: number, Z: number): boolean => g.densityAt(X, HIGH_Y + 1, Z) <= 0;
  if (!low(x, z)) return null;
  for (const [ux, uz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const y = g.floorAt(x + ux * 29, z + uz * 29, 60);
    if (y < DRY_Y + 3 || y > 56 || abs(g.floorAt(x + ux * 32, z + uz * 32, 60) - y) > 3) continue;
    let ok = true;
    for (let i = 0; i < 12 && ok; i++) { const a = i * 0.5236, r = i & 1 ? 19 : 8, X = round(x + Math.cos(a) * r), Z = round(z + Math.sin(a) * r); ok = g.densityAt(X, y, Z) <= 0 && g.densityAt(X, y + 6, Z) <= 0 && (i % 2 === 1 || low(X, Z)); }
    if (ok) return { kind: 'market', x, z, y, ux, uz };
  }
  return null;
}
/** The city within `pad` of a spot. */
export function cityNear(g: LandGen, x: number, z: number, pad = 0): City | null {
  const r = REACH + pad;
  for (let gz = floor((z - r) / CELL); gz <= floor((z + r) / CELL); gz++) for (let gx = floor((x - r) / CELL); gx <= floor((x + r) / CELL); gx++) {
    const c = cityIn(g, gx, gz);
    if (c && max(abs(c.x - x), abs(c.z - z)) <= (c.kind === 'forge' ? 21 : 24) + pad) return c;
  }
  return null;
}

export function drawCities(g: LandGen, c: Chunk): void {
  const x0 = c.cx * 16, z0 = c.cz * 16;
  for (let gz = floor((z0 - REACH) / CELL); gz <= floor((z0 + 15 + REACH) / CELL); gz++) for (let gx = floor((x0 - REACH) / CELL); gx <= floor((x0 + 15 + REACH) / CELL); gx++) {
    const q = cityIn(g, gx, gz);
    if (!q) continue;
    for (let z = max(z0, q.z - REACH); z <= min(z0 + 15, q.z + REACH); z++) for (let x = max(x0, q.x - REACH); x <= min(x0 + 15, q.x + REACH); x++) (q.kind === 'forge' ? forgeColumn : marketColumn)(g, c, q, x, z);
  }
}

// --- the Sunken Forge ------------------------------------------------------------------

/** Cells of the ring inside a 6 x 6 tower room, in walking order. */
const STEPS = new Map<string, number>();
for (let i = 0, x = -2.5, z = -2.5, dx = 1, dz = 0; i < 20; i++) {
  STEPS.set(`${x},${z}`, i);
  if (abs(x + dx) > 2.5 || abs(z + dz) > 2.5) { const t = dx; dx = -dz; dz = t; }
  x += dx; z += dz;
}

function forgeColumn(g: LandGen, c: Chunk, q: City, x: number, z: number): void {
  const dx = x - q.x, dz = z - q.z, ax = abs(dx), az = abs(dz), m = max(ax, az), n = min(ax, az), h = hash3(g.seed ^ 0x7a21, x, 1, z), BR = N.FORGE_BRICK;
  if (m > 20) return;
  // the ground: paved, on a footing that reaches the sea bed
  for (let y = YARD - 6; y < YARD; y++) put(c, x, y, z, y < YARD - 1 ? BR : n < 2 || h < 0.6 ? BR : h < 0.85 ? B.BASALT : N.CINDERSTONE, true);
  if (m === 20) for (let y = YARD - 7; y > 6; y--) put(c, x, y, z, BR);
  for (let y = YARD; y < 64; y++) clear(c, x, y, z);
  const wall = (y0: number, y1: number, id: number = BR): void => { for (let y = y0; y <= y1; y++) put(c, x, y, z, y === HIGH_Y ? N.SHORE_STONE : id, true); };

  // four towers, two of them broken off, each with a stair round its inside
  if (n >= 13) {
    const u = ax - 16.5, v = az - 16.5, r = max(abs(u), abs(v)), whole = dx * dz > 0, top = whole ? 52 : 46 + floor(h * 3);
    const door = v === -3.5 && abs(u) < 1, up = u === -3.5 && abs(v) < 1;
    if (r === 3.5) {
      if (door || up) { wall(YARD + 3, DECK); wall(DECK + 4, top); }
      else {
        const corner = abs(u) === 3.5 && abs(v) === 3.5;
        wall(YARD, top + (whole && (ax + az) & 1 ? 1 : 0), corner ? N.COLUMN_ROCK : BR);
        if (corner) put(c, x, top + 1, z, N.TIDE_GLASS_BLOCK, true);
        else {
          for (const y of [DECK, 51]) if (y <= top) put(c, x, y, z, B.COPPER_BLOCK, true);
          if (min(abs(u), abs(v)) === 0.5) for (const y of [36, 37, 47, 48]) if (y <= top) put(c, x, y, z, EMBER, true); // windows with the fire still in them
        }
      }
      return;
    }
    const s = STEPS.get(`${u},${v}`), rise = DECK - YARD;
    if (s !== undefined && s <= rise) wall(YARD + s, YARD + s);
    if (s === undefined || s > rise || s < 9) { if (!(s !== undefined && s >= 9 && s <= rise)) put(c, x, DECK, z, BR, true); }
    if (whole) { put(c, x, 52, z, BR, true); const roof = 53 + (2.5 - r) * 2; for (let y = 53; y <= roof + 1; y++) put(c, x, y, z, B.COPPER_BLOCK, true); }
    if (u === 0.5 && v === 0.5) put(c, x, YARD, z, whole ? N.TIDE_GLASS_ORE : B.CHEST_LOOT);
    if (u === -0.5 && v === -0.5 && whole) put(c, x, DECK + 1, z, B.CHEST_LOOT);
    return;
  }
  // the outer wall, worn down, with a gate on every side
  if (m >= 19) {
    if (n <= 2) { wall(YARD + 5, YARD + 6); if (n === 2) wall(YARD, YARD + 4); }
    else wall(YARD, YARD + 6 - (h < 0.5 ? 0 : floor(h * 7)));
  }
  // walks between the towers and across to the hall, and steps up out of the lava
  const walk = (m >= 15 && m <= 17) || (n <= 1 && m >= 10 && m < 15);
  if (walk && !(h < 0.035 && n > 3)) {
    put(c, x, DECK, z, m === 16 && n % 4 === 0 ? N.COLUMN_ROCK : BR, true);
    if (m === 17 && n > 1 && h < 0.8) put(c, x, DECK + 1, z, BR, true);
    if ((m === 15 || m === 17) && (n === 4 || n === 9)) wall(YARD, DECK - 1, N.COLUMN_ROCK);
  }
  if (n <= 1 && m >= 18) { put(c, x, DECK + 17 - m, z, BR, true); if (m === 20) put(c, x, DECK - 4, z, BR, true); }
  if (m > 9) { if (h < 0.012) put(c, x, YARD, z, N.CINDER_GOLD); return; }

  // the great hall, its fire pit, and the forge deck on top
  const open = m <= 2;
  if (m === 9) { if (n <= 1) wall(YARD + 5, DECK); else wall(YARD, DECK, n % 4 === 2 ? N.COLUMN_ROCK : BR); if (n > 1) { if (h < 0.85) put(c, x, DECK + 1, z, BR, true); put(c, x, DECK, z, B.COPPER_BLOCK, true); if (n === 4 || n === 5) for (const y of [36, 37]) put(c, x, y, z, EMBER, true); } return; }
  if (!open) put(c, x, DECK, z, BR, true);
  if (m === 2) wall(YARD, YARD + 1);
  if (open && m < 2) { put(c, x, YARD - 1, z, B.LAVA, true); put(c, x, YARD, z, B.LAVA, true); }
  if (ax === 5 && az === 5) { wall(YARD, DECK - 1, N.COLUMN_ROCK); put(c, x, YARD + 5, z, N.TIDE_GLASS_BLOCK, true); }
  if (ax === 7 && az === 7) put(c, x, YARD, z, dx * dz > 0 ? B.CHEST_LOOT : B.ANVIL);
  // the chimney over the pit
  if (ax === 3 && az === 3) wall(DECK + 1, 51, N.COLUMN_ROCK);
  if (m <= 4 && m > 1) put(c, x, 52, z, BR, true);
  if (m === 3) put(c, x, 53, z, BR, true);
  if (m === 2) for (let y = 53; y < 61 - (h > 0.7 ? 2 : 0); y++) put(c, x, y, z, y % 4 === 1 ? B.COPPER_BLOCK : BR, true);
  if (dx === 7 && dz === 0) put(c, x, DECK + 1, z, B.CHEST_LOOT);
  if (dx === -6 && az === 2) put(c, x, DECK + 1, z, B.ANVIL);
}

// --- the Rope Market --------------------------------------------------------------------

const BOARDS = B.PLANKS;
/** Boards hung round the middle one: along the bridge's line, across it, and how much higher. */
const ROUND: [number, number, number][] = [[-15, 0, 4], [0, 15, 4], [0, -15, 4]];

function marketColumn(g: LandGen, c: Chunk, q: City, x: number, z: number): void {
  const dx = x - q.x, dz = z - q.z, u = dx * q.ux + dz * q.uz, v = -dx * q.uz + dz * q.ux, av = abs(v), y = q.y, d = hypot(u, v);
  const board = (id: number): void => { put(c, x, y - 1, z, id, true); };
  const open = (n: number): void => { for (let k = 0; k < n; k++) put(c, x, y + k, z, B.AIR, true); };
  const chain = (from: number): void => { for (let k = from; k < CY - 4 && g.densityAt(x, k, z) <= 0; k++) put(c, x, k, z, k % 9 === 4 ? N.COLUMN_ROCK : B.OAK_FENCE); };

  // the bridge from the shore, and the short ones between the boards
  if (u >= 7 && u <= 31 && av <= 2) {
    if (av < 2 || u < 30) { open(4); board(av < 2 ? (u % 5 === 0 ? N.HEARTHWOOD : BOARDS) : N.HEARTHWOOD); if (av === 2 && u < 29) put(c, x, y, z, u % 5 === 0 ? N.HEARTHWOOD : B.OAK_FENCE); }
    if (u >= 26) for (let k = y - 2; k > y - 7; k--) put(c, x, k, z, N.CINDERSTONE);
    if (av === 2 && u === 25) { for (let k = 1; k < 4; k++) put(c, x, y + k, z, N.HEARTHWOOD); put(c, x, y + 4, z, N.TIDE_GLASS_BLOCK); }
    return;
  }
  for (const [ru, rv, r] of ROUND) {
    const a = hypot(u - ru, v - rv), along = ru ? av : abs(u), out = ru ? -u : abs(v), side = ru ? u < 0 : v * rv > 0;
    if (a <= r + 0.4) {
      open(4); board(a > r - 0.7 ? N.HEARTHWOOD : BOARDS);
      if (a > r - 0.7 && !(along <= 1 && out < 15)) put(c, x, y, z, B.OAK_FENCE);
      if (abs(u - ru) === 2 && abs(v - rv) === 2) chain(y);
      if (u === ru && v === rv) put(c, x, y, z, ru ? B.CHEST_LOOT : N.HEARTHWOOD), !ru && put(c, x, y + 1, z, N.TIDE_GLASS_BLOCK);
      return;
    }
    if (side && along <= 1 && out >= 7 && out < 15) { open(4); board(BOARDS); return; }
    if (side && along === 2 && out > 7 && out < 11) { open(4); board(N.HEARTHWOOD); put(c, x, y, z, B.OAK_FENCE); return; }
  }
  if (d > 8.4) return;
  // the round of stalls in the middle
  open(7);
  board(d > 7.5 ? N.HEARTHWOOD : d < 2.3 ? N.FORGE_BRICK : BOARDS);
  if (d > 7.5 && !(min(abs(u), av) <= 1)) { put(c, x, y, z, B.OAK_FENCE); return; }
  if (d < 0.5) { put(c, x, y, z, N.FORGE_BRICK); put(c, x, y + 1, z, B.CAMPFIRE); }
  const su = abs(u) - 4, sv = av - 4; // a stall in each quarter: posts, a counter, a two-coloured roof
  if (abs(su) <= 1 && abs(sv) <= 1) {
    const teal = u * v > 0;
    put(c, x, y + 3, z, (u + v) & 1 ? (teal ? B.CYAN_WOOL : B.ORANGE_WOOL) : B.WOOL);
    if (su === 1 && sv === 1) { chain(y); return; }
    if (abs(su) === 1 && abs(sv) === 1) { put(c, x, y, z, N.HEARTHWOOD); put(c, x, y + 1, z, B.OAK_FENCE); put(c, x, y + 2, z, B.OAK_FENCE); }
    else if (su === 0 && sv === 0) put(c, x, y + 2, z, N.TIDE_GLASS_BLOCK);
    else if (su === 1 || sv === 1) put(c, x, y, z, su === 1 ? B.BARREL : B.HAY_BALE);
  }
}
