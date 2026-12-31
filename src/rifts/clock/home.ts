// The tower once its clocks go again. The way up is whole: every gap of the run
// has a bridge or a stair, a lift goes up the middle, a garden hangs in the
// glasshouse, there is water where the lava was, and a door leads out to the
// old town round the foot of the tower. Worker-safe, like map.ts.

import { B } from '../../engine/Blocks';
import type { RiftMap } from '../build';
import { RIM } from '../giant/blocks';
import { bed, hills, house, rnd, shard, soft, steps, type HouseLook, type Side } from '../home/make';
import { CT } from './ids';
import { FLOORS, HOUR, OUT, px, pz, R, ROUND, TOP, WALL } from './plan';

/** the last storey under the face */
const HIGH = 89;
/** where the lift stops: height, and how far round the bridge to it leaves the ring */
export const STOPS: [number, number][] = [[14, 0], [30, ROUND], [41, 1.25 * ROUND], [50, 2 * ROUND], [56, 2.5 * ROUND], [70, 508], [84, 3.49 * ROUND], [HIGH, 4 * ROUND], [TOP, 0]];
/** the garden in the middle of the glasshouse: its box, and its soil */
export const GARDEN = { x0: 6, x1: 20, z0: -13, z1: 13, y: 41 };
export const TANK = { y0: 4, y1: 11, r: 23.4 };
/** the ways out into the town: bays of the hall */
const DOORS = [HOUR * 0.5 + 1.1, HOUR * 3.5 + 1.1];
const SQUARE = { y: 14, edge: 74 };

const TOWN: HouseLook = { wall: CT.BRICK, post: CT.CASE, base: CT.BRICK_OLD, floor: B.PLANKS, roof: B.ROOF_TILES, stairs: B.ROOF_TILE_STAIRS, light: CT.LAMP, window: CT.FACE_GLASS, beam: CT.BRASS_OLD };

/** every cell of the ring between two places on the way: calls f(x, z, s, r) */
function along(s0: number, s1: number, r0: number, r1: number, f: (x: number, z: number, s: number, r: number) => void): void {
  const E = Math.ceil(r1) + 1;
  for (let x = -E; x < E; x++) for (let z = -E; z < E; z++) {
    const X = x + 0.5, Z = z + 0.5, r = Math.hypot(X, Z);
    if (r < r0 || r > r1) continue;
    const a = Math.atan2(X, -Z) * R, k = Math.ceil((s0 - a) / ROUND), s = a + k * ROUND;
    if (s < s1) f(x, z, s, r);
  }
}
/** half past twelve */
const EXTRA = Math.PI / 12;
const IN = R - 1.75, MIDDLE = R + 1.3, WIDE = R + 3;

/** a stretch of level floor where the run had a gap */
function flat(m: RiftMap, s0: number, s1: number, y: number, id: number = CT.FLOOR): void {
  along(s0, s1, IN, WIDE, (x, z, s, r) => {
    if (!m.get(x, y - 1, z)) m.put(x, y - 1, z, r < IN + 0.9 ? CT.BRASS : id);
    if (!m.get(x, y - 2, z)) m.put(x, y - 2, z, CT.IRON);
    if (r < WALL - 1.6) for (let k = 0; k < 4; k++) if (m.get(x, y + k, z)) m.put(x, y + k, z, 0);
    void s;
  });
}
/** a stair on the inner half of the ring, by half steps */
function climb(m: RiftMap, s0: number, s1: number, y0: number, y1: number, r1 = MIDDLE): void {
  along(s0, s1, IN - 0.4, r1, (x, z, s) => {
    const h = y0 + Math.min(y1 - y0, Math.ceil((s - s0) / (s1 - s0) * (y1 - y0) * 2) / 2), w = Math.floor(h);
    for (let k = 0; k < 4; k++) m.put(x, w + k, z, 0);
    m.put(x, w - 1, z, CT.FLOOR); m.put(x, w - 2, z, CT.BRASS_OLD);
    if (h > w) m.put(x, w, z, B.STONE_BRICK_SLAB, 0);
  });
}

/** gaps of the run that are floor now */
const LEVEL: [number, number, number, number?][] = [[29, 41, 14], [57, 61, 14], [105, 119, 20], [137, 142, 20], [230, 263, 41, CT.MOSAIC], [291, 297, 41, CT.MOSAIC], [345, 361, 50], [411, 430, 56], [479, 482, 62], [635, 647, HIGH]];
/** and stairs up to every next storey: from s to s, from y to y, out to */
const STAIRS: [number, number, number, number, number?][] = [
  [46, 60.6, 14, 20, WIDE - 0.4], [119, 141, 20, 30], [167, 190, 30, 41], [277, 296.2, 41, 50], [358, 372, 50, 56, WIDE - 0.4], [480, 497, 62, 70, WIDE - 0.4], [531.5, 560, 70, 84, WIDE - 0.4], [602, 622, 88, HIGH, WIDE - 0.4], [639, 689.5, HIGH, TOP],
];

export function homeClock(m: RiftMap): void {
  // treadwheels, pits and gaps: floor
  for (const f of FLOORS) if (!f.rise) along(f.s0, f.s1, IN, WIDE, (x, z) => { if (!m.get(x, f.y - 1, z) || m.get(x, f.y - 1, z) === B.STONE_BRICK_SLAB) { m.put(x, f.y - 1, z, CT.FLOOR); if (!m.get(x, f.y - 2, z)) m.put(x, f.y - 2, z, CT.IRON); } });
  for (const [s0, s1, y, id] of LEVEL) flat(m, s0, s1, y, id);
  for (const [s0, s1, y0, y1, r] of STAIRS) climb(m, s0, s1, y0, y1, r);
  // (a rail along the open side)
  along(678, 690, MIDDLE, MIDDLE + 1, (x, z) => { m.put(x, TOP, z, CT.BRASS_OLD); });
  // one mark too many on the great face, between the twelve and the one: the way into the hour behind them
  for (let x = -20; x < 20; x++) for (let z = -20; z < 0; z++) { const r = Math.hypot(x + 0.5, z + 0.5), a = Math.atan2(x + 0.5, -(z + 0.5)) - EXTRA; if (r > 13.6 && r < 17.4 && Math.abs(a) * r < 1) m.put(x, TOP - 1, z, CT.FACE_GLASS); }
  m.mark('deep', Math.sin(EXTRA) * 15.5, TOP, -Math.cos(EXTRA) * 15.5, 0);
  shaft(m); garden(m); tank(m); rooms(m); town(m); cellar(m);
  m.tint = [0.72, 0.74, 0.34];
  // (you see both: the lift, and who is waiting along the ring)
  m.marks.set('start', [{ x: 0, y: 14, z: -25.4, yaw: -2.3 }]);
  // (left along the ring: one way out, and past it the way in again)
  m.mark('out', px(-7), 14, pz(-7)); m.mark('again', px(-15), 14, pz(-15));
}

/** The lift's cage up the middle, and a bridge to it on every storey. */
function shaft(m: RiftMap): void {
  for (const x of [-4, 3]) for (const z of [-4, 3]) for (let y = 11; y < TOP + 5; y++) m.put(x, y, z, y % 7 === 0 ? CT.BRASS : CT.BRASS_OLD);
  for (let x = -3; x <= 2; x++) for (let z = -3; z <= 2; z++) for (const y of [TOP - 2, TOP - 1]) m.put(x, y, z, 0);
  for (const [y, s] of STOPS) {
    for (let i = -3; i <= 2; i++) for (const q of [-4, 3]) { m.put(i, y + 4, q, CT.BRASS); m.put(q, y + 4, i, CT.BRASS); }
    m.put(-4, y + 3, -4, CT.LAMP); m.put(3, y + 3, 3, CT.LAMP);
    if (y === TOP) { for (let i = -3; i <= 2; i++) for (const q of [-4, 3]) if (Math.abs(i + 0.5) > 1.6) { m.put(q, y, i, CT.BRASS_OLD); } for (let i = -3; i <= 2; i++) m.put(i, y, 3, CT.BRASS_OLD); continue; }
    const a = s / R, ux = Math.sin(a), uz = -Math.cos(a);
    for (let x = -26; x < 26; x++) for (let z = -26; z < 26; z++) {
      const X = x + 0.5, Z = z + 0.5, t = X * ux + Z * uz, w = X * uz - Z * ux, r = Math.hypot(X, Z), hole = x >= -3 && x <= 2 && z >= -3 && z <= 2;
      if (t < 2 || r > 24.6 || hole) continue;
      const d = Math.abs(w);
      if (d > 2.7) continue;
      if (d > 1.75) { if (t > 4 && r < 23.6 && !m.get(x, y, z)) { m.put(x, y - 1, z, CT.BRASS_OLD); m.put(x, y, z, Math.floor(t) % 6 === 0 ? CT.LAMP : CT.PIPES); } continue; }
      m.put(x, y - 1, z, d < 0.8 ? CT.FLOOR : CT.IRON);
      if (Math.floor(t) % 5 === 0) m.put(x, y - 2, z, CT.BRASS_OLD);
      for (let k = 0; k < 3; k++) if (m.get(x, y + k, z)) m.put(x, y + k, z, 0);
    }
    // a landing round the cage, with a rail but for the way in
    for (let x = -6; x <= 5; x++) for (let z = -6; z <= 5; z++) {
      const X = x + 0.5, Z = z + 0.5, hole = x >= -3 && x <= 2 && z >= -3 && z <= 2, r = Math.hypot(X, Z);
      if (hole || r > 6.4 || ((x === -4 || x === 3) && (z === -4 || z === 3))) continue;
      if (!m.get(x, y - 1, z)) m.put(x, y - 1, z, CT.IRON);
      const front = X * ux + Z * uz > 2.2 && Math.abs(X * uz - Z * ux) < 1.9;
      if ((r > 5.5 || Math.max(Math.abs(X), Math.abs(Z)) < 3.6) && !front) m.put(x, y, z, CT.PIPES); else m.put(x, y, z, 0);
    }
  }
}

/** Beds of earth on a deck in the middle of the glasshouse, with water between them. */
function garden(m: RiftMap): void {
  const { x0, x1, z0, z1, y } = GARDEN;
  for (let x = x0 - 1; x <= x1 + 1; x++) for (let z = z0 - 1; z <= z1 + 1; z++) {
    const r = Math.hypot(x + 0.5, z + 0.5), rim = x < x0 || x > x1 || z < z0 || z > z1 || r > 22.2;
    if (r > 23.4) continue;
    const way = Math.abs(z + 0.5) < 2, row = Math.abs(z) % 5;
    m.put(x, y - 2, z, CT.IRON);
    if (way && !rim) { m.put(x, y - 1, z, CT.MOSAIC); continue; }
    if (way) continue;
    if (rim) { m.put(x, y - 1, z, CT.BRASS_OLD); m.put(x, y, z, (x + z) % 7 === 0 ? CT.LAMP : CT.PLANTER); continue; }
    if (row === 4) m.put(x, y - 1, z, B.WATER);
    else { m.put(x, y - 1, z, B.FARMLAND); if (rnd(x, z, 3) < 0.8) m.put(x, y, z, [B.WHEAT_0, B.CARROT_0, B.POTATO_0, B.BEETROOT_0][Math.floor(Math.abs(z) / 5 + (z < 0 ? 2 : 0)) % 4] + Math.floor(rnd(x, z, 4) * 2)); }
  }
  // leaves and flowers where the glasshouse's gap was
  along(231, 262, IN - 0.4, IN + 0.8, (x, z, s) => { if (Math.floor(s) % 4 < 2) { m.put(x, 40, z, CT.PLANTER); m.put(x, 41, z, [B.LAVENDER, B.PINK_TULIP, B.FERN, B.OXEYE_DAISY][Math.floor(s) % 4]); } });
}

/** Under the hall: clear water where the fire was, a floor to it, and a shut door far down. */
function tank(m: RiftMap): void {
  const { y0, y1, r } = TANK;
  for (let x = -26; x < 26; x++) for (let z = -26; z < 26; z++) {
    const X = x + 0.5, Z = z + 0.5, d = Math.hypot(X, Z);
    if (d > r + 1.2) continue;
    m.put(x, y0 - 2, z, RIM);
    m.put(x, y0 - 1, z, rnd(x, z, 5) < 0.2 ? CT.MOSAIC : CT.BRICK_OLD);
    if (d > r) { for (let y = y0; y < 13; y++) if (!m.get(x, y, z)) m.put(x, y, z, y === y1 ? CT.BRASS_OLD : CT.BRICK_OLD); continue; }
    for (let y = y0; y < y1; y++) if (!m.get(x, y, z)) m.put(x, y, z, B.WATER);
    if (d > 5 && rnd(x, z, 6) < 0.05) m.put(x, y0, z, rnd(x, z, 7) < 0.5 ? B.SEAGRASS : B.SEA_PICKLE);
    if (d > 9 && x % 9 === 0 && z % 9 === 0) m.put(x, y0 - 1, z, B.SEA_LANTERN);
  }
  // steps out of the water, up to the hall
  along(-13, -5, 21.2, IN + 0.2, (x, z, s) => { const h = 10 + Math.min(4, Math.max(0, Math.ceil((s + 12) / 1.7))); for (let y = y0; y < h; y++) m.put(x, y, z, CT.BRICK_OLD); for (let y = h; y < h + 3; y++) if (y >= y1) m.put(x, y, z, 0); });
  for (let x = -5; x <= 4; x++) for (let z = 23; z <= 29; z++) for (let y = 3; y <= 10; y++) {
    const edge = x === -5 || x === 4 || z === 29 || y === 3 || y === 10, front = z === 23 || z === 24;
    if (front && !edge && Math.abs(x + 0.5) < 2.5 && y < 9) { m.put(x, y, z, z === 23 ? (Math.abs(x + 0.5) < 1 && y < 6 ? B.WATER : CT.BRASS) : CT.IRON); continue; }
    if (z < 25) continue;
    m.put(x, y, z, edge ? CT.IRON : y < 7 ? B.WATER : 0);
  }
  for (const x of [-1, 0]) for (const y of [4, 5]) { m.put(x, y, 24, CT.PIPES); m.mark('paw', x, y, 24); }
  for (let x = -4; x <= 3; x++) { for (let y = 4; y < 7; y++) m.put(x, y, 28, CT.BRASS_OLD); }
  m.put(-2, 7, 28, B.CHEST); m.mark('chest:clock:vault', -2, 7, 28); m.put(2, 7, 28, CT.LAMP); m.put(-4, 8, 28, CT.LAMP);
}

/** A room behind the great windows near the top, a balcony before it, small corners on the way. */
function rooms(m: RiftMap): void {
  // the balcony, half way round
  for (let x = -40; x < 40; x++) for (let z = -40; z < 40; z++) {
    const X = x + 0.5, Z = z + 0.5, r = Math.hypot(X, Z), a = Math.atan2(X, -Z);
    if (r < OUT - 0.4 || r > 38.6 || Math.abs(a - 0.3) > 1.15) continue;
    if (!m.get(x, HIGH - 1, z)) m.put(x, HIGH - 1, z, r > 37.6 ? CT.BRASS : CT.FLOOR);
    if (!m.get(x, HIGH - 2, z)) m.put(x, HIGH - 2, z, r < 36 ? CT.BRASS_OLD : CT.IRON);
    if (r < 35.2) m.put(x, HIGH - 3, z, CT.BRASS_OLD);
    if (r > 37.6 || Math.abs(a - 0.3) > 1.12) m.put(x, HIGH, z, Math.floor(a * 24) % 6 === 0 ? CT.LAMP : CT.PIPES);
  }
  door(m, 4 * ROUND + HOUR * 0.5 + 1.1, HIGH, 5);
  // where you might live: under the face, by the windows
  const at = (s: number, r: number): [number, number] => [Math.floor(px(s, r)), Math.floor(pz(s, r))];
  const [bx, bz] = at(659, 27.4); for (let k = 0; k < 3; k++) for (const d of [0, -1]) m.put(bx, HIGH + k, bz + d, 0); bed(m, bx, HIGH, bz, 0);
  for (const [s, id] of [[632.5, B.BOOKSHELF], [633.6, B.BOOKSHELF], [635, B.TABLE], [637.6, CT.CASE], [649.4, B.BARREL]] as [number, number][]) { const [x, z] = at(s, 28.6); m.put(x, HIGH, z, id); if (id === B.BOOKSHELF) m.put(x, HIGH + 1, z, id); if (id === CT.CASE) m.put(x, HIGH + 1, z, CT.LAMP); }
  // pieces of the story: on the ledge over the tree, and in the candle gallery's high corner
  climb(m, 156, 164, 39, 43, IN + 1.2);
  shard(m, 3, px(169), 43, pz(169));
}
/** A way through the wall. */
function door(m: RiftMap, s0: number, y: number, h: number): void {
  along(s0 - 3, s0 + 3, R + 1, OUT + 1.6, (x, z, s, r) => { const e = Math.abs(s - s0); if (e < 1.9) { for (let k = 0; k < h; k++) m.put(x, y + k, z, 0); m.put(x, y - 1, z, CT.FLOOR); if (!m.get(x, y - 2, z)) m.put(x, y - 2, z, CT.IRON); } else if (r > WALL - 0.6) for (let k = 0; k <= h; k++) m.put(x, y + k, z, k === h ? CT.BRASS : CT.CASE); if (e < 1.9 && r > WALL - 0.6) m.put(x, y + h, z, CT.BRASS); });
}

// --- the old town ------------------------------------------------------------------------------------

const ground = (x: number, z: number): number => { const r = Math.hypot(x, z); return SQUARE.y - Math.round(1.6 * soft(44, 72, r) + 1.2 * hills(x, z, 15, 11) * soft(42, 56, r)); };
/** houses: middle, half widths, height of the walls, door */
const HOUSES: [number, number, number, number, number, Side, Parameters<typeof house>[9]][] = [
  [17, -49, 5, 4, 7, 2, { bed: true, loft: true, shelf: true }], [-14, -48, 5, 4, 4, 2, { chest: 'clock:town', bed: true }], [34, -37, 4, 5, 8, 1, { loft: true, bed: true }], [50, -13, 4, 5, 5, 1, { chest: 'clock:shop', shelf: true }],
  [49, 15, 4, 4, 7, 1, { loft: true, bed: true }], [36, 36, 5, 4, 4, 0, { shelf: true, chest: '-' }], [-38, -34, 5, 4, 7, 2, { loft: true, bed: true, chest: '-' }], [-52, -10, 4, 5, 4, 3, { bed: true }], [-50, 15, 4, 5, 7, 3, { loft: true, shelf: true }], [13, 51, 5, 4, 5, 0, { bed: true }],
  [28, -58, 4, 4, 4, 2, {}], [-30, -53, 4, 4, 5, 2, { shelf: true }],
];
function town(m: RiftMap): void {
  const E = 80;
  for (let x = -E; x < E; x++) for (let z = -E; z < E; z++) {
    const X = x + 0.5, Z = z + 0.5, r = Math.hypot(X, Z), end = SQUARE.edge - 9 * hills(x, z, 13, 12) + 3 * Math.sin(Math.atan2(X, Z) * 5);
    if (r < OUT + 0.2 || r > end) continue;
    const y = ground(X, Z), ring = Math.abs(r - 39) < 2.8, street = ring || (Math.abs(X - (r - 34) * 0.3) < 2.6 && Z < 0) || (Math.abs(Z - 9 - (r - 40) * 0.1) < 2.6 && X > 0) || (Math.abs(X) < 2.6 && Z > 0) || (Math.abs(Z) < 2.6 && X < 0);
    m.put(x, 2, z, RIM);
    for (let k = 3; k < y - 1; k++) m.put(x, k, z, k < 6 ? B.BASALT : r > end - 3 && (x ^ z) % 3 === 0 ? B.BLACKSTONE : CT.BRICK_OLD);
    m.put(x, y - 1, z, r > end - 1.3 ? CT.BRICK_OLD : street ? (rnd(x, z, 13) < 0.12 ? B.CRACKED_STONE_BRICKS : B.STONE_BRICKS) : B.GRASS);
    if (r > end - 1.3) { m.put(x, y, z, (x + z) % 6 === 0 ? CT.BRICK_OLD : CT.PIPES); if ((x + z) % 6 === 0) m.put(x, y + 1, z, (x + z) % 12 === 0 ? CT.LAMP : B.STONE_BRICK_SLAB, 0); } else if (!street) { const q = rnd(x, z, 14); if (q < 0.1) m.put(x, y, z, q < 0.05 ? B.TALL_GRASS : q < 0.07 ? B.LEAF_LITTER : q < 0.085 ? B.YELLOW_TULIP : B.RED_TULIP); }
  }
  // the foot of the tower meets the paving
  for (let x = -36; x < 36; x++) for (let z = -36; z < 36; z++) { const r = Math.hypot(x + 0.5, z + 0.5); if (r > OUT - 1 && r <= OUT + 0.3) for (let y = 3; y < 14; y++) if (!m.get(x, y, z)) m.put(x, y, z, CT.BRICK_OLD); }
  for (const s of DOORS) door(m, s, 14, 5);
  for (const [cx, cz, w, d, h, side, fit] of HOUSES) {
    const y = ground(cx, cz), [x0, x1, z0, z1] = [cx - w, cx + w, cz - d, cz + d];
    for (let z = z0 - 2; z <= z1 + 2; z++) for (let x = x0 - 2; x <= x1 + 2; x++) { for (let k = y; k < y + 14; k++) m.put(x, k, z, 0); for (let k = y - 4; k < y - 1; k++) if (!m.get(x, k, z)) m.put(x, k, z, CT.BRICK_OLD); m.put(x, y - 1, z, m.get(x, y - 1, z) === B.GRASS || !m.get(x, y - 1, z) ? B.GRASS : B.STONE_BRICKS); }
    house(m, x0, z0, x1, z1, y, h, side, { ...TOWN, wall: rnd(cx, cz, 15) < 0.4 ? CT.WAX : TOWN.wall }, fit);
    // a step, a lamp by the door, a chimney
    const DXs = [0, -1, 0, 1][side], DZs = [-1, 0, 1, 0][side], dx = DXs * (w + 1), dz = DZs * (d + 1);
    for (let i = 0; i < 5; i++) for (let q = -1; q <= 1; q++) { const X = cx + dx + DXs * i + (DZs ? q : 0), Z = cz + dz + DZs * i + (DXs ? q : 0); if (m.get(X, y - 1, Z) === B.GRASS) m.put(X, y - 1, Z, B.STONE_BRICKS); }
    m.put(cx + dx + (DZs ? 2 : 0), y, cz + dz + (DXs ? 2 : 0), CT.CASE); m.put(cx + dx + (DZs ? 2 : 0), y + 1, cz + dz + (DXs ? 2 : 0), CT.LAMP);
    for (let k = y + h; k < y + h + Math.min(w, d) + 3; k++) m.put(x1 - 2, k, z1 - 2, CT.BRICK_OLD);
  }
  // golden maples, and street lamps on the ring
  for (const [x, z] of [[-26, -40], [6, -62], [42, -24], [58, 4], [44, 27], [24, 47], [-6, 58], [-42, 6], [-60, 4], [-44, -22], [-3, -58], [58, 24], [-24, 50], [-58, 26]]) maple(m, x, ground(x, z), z);
  for (let i = 0; i < 14; i++) { const a = i / 14 * 6.283 + 0.12, x = Math.floor(Math.sin(a) * 42.6), z = Math.floor(-Math.cos(a) * 42.6), y = ground(x, z); if (m.get(x, y, z) && !/./.test('')) continue; for (let k = 0; k < 3; k++) m.put(x, y + k, z, CT.PIPES); m.put(x, y + 3, z, CT.LAMP); m.put(x, y + 4, z, CT.BRASS); }
  // a bench of a clock in the square, stopped no more: a planter with a dial on it
  for (let a = -2; a <= 2; a++) for (let c = -2; c <= 2; c++) if (Math.abs(a) + Math.abs(c) < 4) { const x = 15 + a, z = -36 + c; if (Math.hypot(x, z) > OUT + 1) m.put(x, ground(x, z), z, Math.abs(a) + Math.abs(c) === 3 ? CT.PLANTER : a || c ? B.WATER : CT.DIAL); }
  shard(m, 4, 0.5, ground(0, 64), 64.5);
}
function maple(m: RiftMap, x: number, y: number, z: number): void {
  if (m.get(x, y, z) && m.get(x, y, z) !== B.TALL_GRASS && m.get(x, y, z) !== B.LEAF_LITTER) return;
  const h = 4 + Math.floor(rnd(x, z, 16) * 3);
  for (let k = 0; k < h; k++) m.put(x, y + k, z, B.MAPLE_LOG);
  for (let j = -1; j <= 2; j++) for (let c = -3; c <= 3; c++) for (let a = -3; a <= 3; a++) if (a * a + c * c + j * j * 2.2 < 8.8 - rnd(x + a, z + c, j) * 4 && !m.get(x + a, y + h + j, z + c)) m.put(x + a, y + h + j, z + c, rnd(x, z, 17) < 0.5 ? B.GOLDEN_MAPLE_LEAVES : B.ORANGE_MAPLE_LEAVES);
}

/** Cellars under the south-west of the town. Nobody has lit them. */
function cellar(m: RiftMap): void {
  const y = 6, room = (x0: number, z0: number, x1: number, z1: number, h: number): void => { for (let x = x0 - 1; x <= x1 + 1; x++) for (let z = z0 - 1; z <= z1 + 1; z++) for (let k = y - 1; k <= y + h; k++) { const wall = x < x0 || x > x1 || z < z0 || z > z1 || k < y || k === y + h; const id = m.get(x, k, z); if (wall) { if (id !== 0 || k < y) m.put(x, k, z, k < y ? CT.FLOOR : CT.BRICK_OLD); } else m.put(x, k, z, 0); } };
  room(-33, 36, -21, 45, 5); room(-50, 30, -39, 41, 4); room(-38, 37, -34, 39, 3); room(-30, 46, -28, 52, 3); room(-34, 53, -23, 58, 4);
  // steps down from the ring street
  const top = ground(-17, 38);
  for (let i = 0; i < top - y; i++) for (let w = 0; w < 2; w++) { const x = -13 - i, z = 39 + w, h = top - 1 - i; for (let k = h; k < h + 4; k++) m.put(x, k, z, 0); m.put(x, h, z, B.STONE_BRICK_STAIRS, 3); m.put(x, h - 1, z, CT.BRICK_OLD); }
  for (const [x, z] of [[-13, 38], [-13, 41]]) { m.put(x, top, z, CT.CASE); m.put(x, top + 1, z, CT.LAMP); }
  for (const [x, z] of [[-27, 40], [-23, 43], [-45, 34], [-42, 39], [-29, 55]]) m.mark('foe', x + 0.5, y, z + 0.5);
  for (const [x, z, id] of [[-32, 37, B.BARREL], [-31, 37, B.BARREL], [-32, 38, CT.CASE], [-49, 31, B.BARREL], [-24, 57, CT.CASE], [-40, 31, CT.PIPES], [-40, 32, CT.PIPES]] as [number, number, number][]) m.put(x, y, z, id);
  m.put(-49, y, 40, B.CHEST); m.mark('chest:clock:cellar', -49, y, 40);
  shard(m, 5, -32.5, y, 56.5);
  void steps;
}
