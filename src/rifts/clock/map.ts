// The Stopped Clocktower's blocks: a hollow tower seen from its middle. The
// outer wall is the picture, so it has depth: a pier every hour, and between
// two piers a bay with a window on the fire outside, a case of dead clocks, a
// recess for wheels. What moves is not made of blocks (works.ts).
//
// Built column by column: each column of the ring knows how far round it is, and
// on every storey that passes there it asks plan.ts what belongs at that place.

import { B } from '../../engine/Blocks';
import type { RiftMap } from '../build';
import { CT } from './ids';
import { ARENA, baseAt, CAMPS, END, FLOORS, floorAt, HOUR, LAST, lookAt, OUT, px, pz, R, rnd, ROUND, TOP, WALL, WHEELS, WHEEL_W, type Look } from './plan';

/** bays are an hour wide; the pier takes the first of it */
const PIER = 2.2;
interface Dress { wall: number; old: number; pier: number; band: number; floor: number; lamp: number }
const DRESS: Record<Look, Dress> = {
  hall: { wall: CT.BRICK, old: CT.BRICK_OLD, pier: CT.CASE, band: CT.BRASS, floor: CT.FLOOR, lamp: CT.LAMP },
  glass: { wall: CT.BRICK_OLD, old: B.MOSSY_STONE_BRICKS, pier: CT.BRASS_OLD, band: CT.BRASS_OLD, floor: CT.MOSAIC, lamp: CT.LAMP },
  candle: { wall: CT.BRICK, old: CT.CASE, pier: CT.CASE, band: CT.BRASS, floor: CT.FLOOR, lamp: CT.CANDLE },
  gear: { wall: CT.IRON, old: CT.BRICK, pier: CT.IRON, band: CT.PIPES, floor: CT.FLOOR, lamp: CT.LAMP },
  face: { wall: CT.BRICK, old: CT.DIAL_DARK, pier: CT.DIAL_DARK, band: CT.BRASS, floor: CT.FLOOR, lamp: CT.FACE_GLASS },
};

/** the pits with wheels in them, in the floor of the gear well */
const GRIND = [511, 528.5];

/** s, from, up to */
const CLIFFS: [number, number, number][] = [[190, 27, 40]];

/** what a bay holds */
export type Bay = 'window' | 'clock' | 'wheels' | 'shelves' | 'tall' | 'beds' | 'pipes';
export function bayAt(n: number): Bay {
  const s = n * HOUR + HOUR / 2, look = lookAt(s), k = ((n % 3) + 3) % 3;
  if (look === 'hall') return (['window', 'wheels', 'clock'] as Bay[])[k];
  if (look === 'glass') return (['tall', 'beds', 'tall'] as Bay[])[k];
  if (look === 'candle') return (['shelves', 'window', 'clock'] as Bay[])[k];
  if (look === 'gear') return (['wheels', 'pipes', 'window'] as Bay[])[k];
  return (['clock', 'tall', 'clock'] as Bay[])[k];
}

export function buildClock(m: RiftMap): void {
  m.tint = [0.62, 0.9, 0.5];
  const E = Math.ceil(OUT);
  for (let x = -E; x < E; x++) for (let z = -E; z < E; z++) {
    const X = x + 0.5, Z = z + 0.5, r = Math.hypot(X, Z);
    if (r > OUT) continue;
    if (r > 23) wallColumn(m, x, z, r, Math.atan2(X, -Z) * R);
    lid(m, x, z, r);
  }
  for (const [name, s, y] of CAMPS) { m.mark(name, px(s), y, pz(s), -s / R); fire(m, s + (name === 'start' ? -5 : -3), y); }
  // two pieces of the story lie on the way
  m.mark('shard:1', px(90), 20, pz(90)); m.mark('shard:2', px(390), 56, pz(390));
  m.mark('camp:dial', 0, TOP, 15, 0);
  m.mark('dial', 0, TOP, 0);
}

function wallColumn(m: RiftMap, x: number, z: number, r: number, a: number): void {
  // every storey that passes over this column
  for (let k = -1; k < 5; k++) {
    const s = a + k * ROUND, base = baseAt(s), last = s + ROUND > END, next = last ? TOP + 2 : baseAt(s + ROUND);
    if (s < -80 || s > END) continue;
    const y0 = (k < 0 || s < 0) && baseAt(s) === 14 && s < -26 ? 2 : k <= 0 && s < ROUND - 60 ? 2 : base - 4, y1 = next - 4;
    if (r >= WALL - 1.4) for (let y = y0; y < y1; y++) { const h = y - base, id = wall(s, r, last && h > 11 ? (h - 12) % 13 : h, x, y, z); if (id) m.put(x, y, z, id); }
  }
  // where the way goes on overhead, a face of stone to say so
  for (const [c, y0, y1] of CLIFFS) for (let k = 0; k < 5; k++) { const s = a + k * ROUND; if (s >= c && s < c + 1.7 && r >= R - 1.75) for (let y = y0; y < y1; y++) m.put(x, y, z, (y - y0) % 4 === 3 ? CT.BRASS_OLD : s < c + 0.9 ? CT.PLANTER : CT.BRICK_OLD); }
  // the ground you walk on
  for (const f of FLOORS) for (let k = -1; k < 5; k++) {
    const s = a + k * ROUND;
    if (s < f.s0 || s >= f.s1 || r < R - 1.75 || (r < R + 2.4 && WHEELS.some((w) => w[1] === f.y && Math.abs(s - w[0]) < WHEEL_W))) continue;
    if (f.y === 70 && r < R + 2.6 && GRIND.some((g) => Math.abs(s - g) < 2.9)) { if (r > R - 1.1) { m.put(x, 69, z, B.STONE_BRICK_SLAB, 0); m.put(x, 68, z, CT.IRON); } continue; }
    const y = floorAt(s, f.y + (f.rise ?? 0) / 2), d = DRESS[f.look], end = Math.min(s - f.s0, f.s1 - s), whole = Math.floor(y);
    // a slab with a brass lip, thicker by the wall, on brackets
    m.put(x, whole - 1, z, d.floor);
    if (y > whole) m.put(x, whole, z, B.STONE_BRICK_SLAB, 0);
    const deep = r > R + 1.6 ? 4 : r > R - 0.4 ? 2 : 1;
    for (let q = 2; q <= deep + 1; q++) if (!m.get(x, whole - q, z)) m.put(x, whole - q, z, q === 2 ? CT.IRON : d.wall);
    if (end < 1.1 && r < R + 2) { m.put(x, whole - 1, z, CT.BRASS); m.put(x, whole - 2, z, CT.BRASS_OLD); }
  }
}

/** One block of the outer wall: `h` over the way's own height. 0 = open. */
function wall(s: number, r: number, h: number, x: number, y: number, z: number): number {
  const n = Math.floor(s / HOUR), u = s - n * HOUR, look = lookAt(s), d = DRESS[look], shell = r > WALL + 2.2, worn = rnd(x * 3 + z, y, 3) < 0.16 + 0.1 * rnd(x >> 2, y >> 2, 4);
  const plain = worn ? d.old : d.wall;
  if (h < -1) return h === -2 && r < WALL ? d.band : plain;
  // the pier, with a lamp on it and a head like a clock's hood
  if (u < PIER) {
    if (h > 9 && r < WALL) return h === 10 ? d.band : 0;
    if (r < WALL - 0.4) return h === 0 || h === 9 ? d.band : h === 5 && Math.abs(u - PIER / 2) < 0.62 ? d.lamp : u < 0.5 || u > PIER - 0.5 ? 0 : d.pier;
    return h === 0 || h === 9 || h === 10 ? d.band : d.pier;
  }
  const w = u - PIER, W = HOUR - PIER, mid = Math.abs(w - W / 2), bay = bayAt(n);
  // the arch the bay ends in
  const arch = 9.2 - (mid / (W / 2)) ** 2 * 2.6;
  if (h > arch) { if (r < WALL - 0.4) return 0; return h < arch + 1.1 ? d.band : h === 11 ? d.band : plain; }
  if (!shell) {
    if (h < 0) return plain;
    if (h === 0 && r > WALL + 1.2) return d.band;
    // what stands in the bay
    if (bay === 'shelves' && r > WALL + 1.1) return h % 3 === 0 ? CT.CASE : rnd(x * 5 + z * 3, y, 7) < 0.8 ? B.BOOKSHELF : 0;
    if (bay === 'pipes' && r > WALL + 1.1 && Math.floor(w) % 3 !== 1) return CT.PIPES;
    if (bay === 'beds' && h < 2 && r > WALL + 0.6) return h === 1 ? CT.PLANTER : CT.PLANTER;
    if (bay === 'beds' && h === 2 && r > WALL + 0.6) return [B.TALL_GRASS, B.OXEYE_DAISY, 0, B.ALLIUM, B.TALL_GRASS, 0][Math.floor(rnd(x, z, 9) * 6)];
    return 0;
  }
  // the shell behind it
  if (bay === 'window') {
    const top = 7.6 - (mid / 3.4) ** 2 * 1.7;
    if (mid < 3.4 && h >= 2 && h < top) return Math.abs(mid) < 0.55 || h === 4 ? CT.IRON : 0;
    if (mid < 4.3 && h >= 1 && h < top + 1) return CT.BRASS_OLD;
  }
  if (bay === 'tall') {
    // ribs of iron, milk glass between them, some panes gone
    const rib = Math.floor(w) % 3 === 1 || h % 4 === 0;
    if (mid < W / 2 - 0.6 && h >= 1 && h < arch - 0.8) return rib ? CT.IRON : look === 'face' ? CT.FACE_GLASS : rnd(Math.floor(w / 3) + n * 7, h >> 2, 21) < 0.45 ? 0 : CT.FACE_GLASS;
  }
  if (bay === 'wheels') return mid < W / 2 - 0.8 && h >= 1 && h < arch - 0.7 ? CT.DIAL_DARK : plain;
  return plain;
}

/** The top: the floor of the great face, its rim and its rail. */
function lid(m: RiftMap, x: number, z: number, r: number): void {
  if (r < 31.4) {
    m.put(x, TOP - 2, z, r < 20.6 ? CT.DIAL_DARK : CT.IRON);
    // (a hatch where the last lift comes up)
    const s = Math.atan2(x + 0.5, -(z + 0.5)) * R, a = ((LAST - s) % ROUND + ROUND) % ROUND, hatch = (a < 3.7 || a > ROUND - 3.7) && Math.abs(r - R) < 2.2;
    if (hatch) m.put(x, TOP - 2, z, B.AIR);
    else m.put(x, TOP - 1, z, face(x + 0.5, z + 0.5, r));
  }
  if (r >= 31.4 && r < 32.6) { m.put(x, TOP - 2, z, CT.BRASS_OLD); m.put(x, TOP - 1, z, CT.BRASS); m.put(x, TOP, z, Math.floor(Math.atan2(x, z) * 12) % 4 === 0 ? CT.LAMP : CT.BRASS_OLD); if (r > 31.9) m.put(x, TOP + 1, z, CT.BRASS_OLD); }
}
function face(x: number, z: number, r: number): number {
  const a = Math.atan2(x, -z) / (Math.PI / 6), off = Math.abs(a - Math.round(a)) * (Math.PI / 6) * r, big = ((Math.round(a) % 3) + 3) % 3 === 0;
  if (r > 20.6) return Math.abs(r - R) < 1.6 ? CT.FLOOR : r > 29.5 ? CT.BRASS_OLD : CT.IRON;
  if (r > ARENA + 0.4) return CT.BRASS;
  if (r > ARENA - 0.7) return CT.CASE;
  if (r > 13.6 && r < 17.4 && off < (big ? 1.25 : 0.6)) return CT.DIAL; // the hours
  if (r > 12.2 && r < 13.1) return CT.BRASS_OLD;
  if (r < 2.6) return CT.BRASS;
  if (r > 5 && r < 5.9) return CT.BRASS_OLD;
  return CT.DIAL_DARK;
}

/** A camp: a brazier made from a wheel, against the wall. */
function fire(m: RiftMap, s: number, y: number): void {
  const x = Math.floor(px(s, R + 2.6)), z = Math.floor(pz(s, R + 2.6));
  m.put(x, y, z, CT.BRASS); m.put(x, y + 1, z, B.CAMPFIRE);
  m.mark('fire', x + 0.5, y + 1.4, z + 0.5);
}
