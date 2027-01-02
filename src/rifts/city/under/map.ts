// The land under both cities (plan.ts), built with the city's own hands (../kit.ts):
// a floor and a ceiling of the same stone, posts between them, and no walls.

import { B } from '../../../engine/Blocks';
import type { RiftMap } from '../../build';
import { Face, hush, LOW, rnd, type Style } from '../kit';
import { LOWER, UPPER } from '../streets';
import { CAMPS, COURT, GROUND, SCALES, STAIRS, WALLS, WEIGHTS } from './plan';

const FLOOR: Style = { ...LOWER, pave: (x, z) => { const r = rnd(x, z, 81); return z % 6 === 0 ? B.SPRUCE_LOG : r < 0.7 ? B.STONE_BRICKS : r < 0.9 ? B.ANDESITE : B.CRACKED_STONE_BRICKS; } };
const ROOF: Style = { ...UPPER, pave: (x, z) => (z % 6 === 0 ? B.SPRUCE_LOG : rnd(x, z, 82) < 0.75 ? B.SANDSTONE : B.TUFF) };

export function buildUnder(m: RiftMap): void {
  const L = new Face(m, 1, FLOOR), U = new Face(m, -1, ROOF);
  m.tint = [0.7, 0.85, 0.9];
  for (const [z0, z1, half, h] of GROUND) {
    const a = Math.min(z0, z1), b = Math.max(z0, z1), x0 = 48 - half, x1 = 48 + half;
    L.pave(x0, a, x1, b); U.pave(x0 - 1, a - 2, x1 + 1, b + 2);
    // higher ground: a block of masonry with its own coping
    for (let y = 0; y < h; y++) L.box(x0, y, a, x1, y, b, y === h - 1 ? B.STONE_BRICKS : y % 3 === 1 ? B.SPRUCE_LOG : B.STONE_BRICKS);
    if (h) for (let z = a; z <= b; z++) for (let x = x0; x <= x1; x++) L.put(x, h - 1, z, FLOOR.pave(x, z));
    // a rail along both sides, and posts from floor to ceiling
    for (const x of [x0, x1]) for (let z = a; z <= b; z++) { L.put(x, h, z, z % 6 === 0 ? FLOOR.trim : FLOOR.base); L.put(x, h + 1, z, FLOOR.slab); if (!h) { U.put(x, 0, z, z % 6 === 0 ? ROOF.trim : ROOF.base); U.put(x, 1, z, ROOF.slab); } }
    if (half > 5) for (let z = Math.ceil((a + 2) / 12) * 12; z < b; z += 12) for (const x of [x0, x1]) { for (let y = h; y < 18; y++) L.put(x, y, z, y % 6 === 5 ? B.STONE_BRICKS : B.SPRUCE_LOG); L.put(x + (x === x0 ? 1 : -1), h + 5, z, B.PAPER_LANTERN); L.put(x + (x === x0 ? 1 : -1), h + 6, z, B.CRIMSON_FENCE); }
  }
  // the whole width of a front that nobody can climb: where a higher floor begins
  for (const [z, h] of STAIRS) for (let i = 0; i < h; i++) for (let x = 45; x <= 51; x++) {
    L.put(x, -1, z - i, FLOOR.base); for (let y = 0; y < h - 1 - i; y++) L.put(x, y, z - i, FLOOR.base);
    L.put(x, h - 1 - i, z - i, B.STONE_BRICK_STAIRS, 0);
    if (x === 45 || x === 51) { L.put(x, h - 1 - i, z - i, FLOOR.base); L.put(x, h - i, z - i, FLOOR.slab); }
  }
  for (const [z, h] of STAIRS) U.pave(41, z - h - 1, 55, z + 1);
  U.pave(42, -66, 54, -59);
  for (const [z, h, half] of WALLS) wall(L, z, h, half);
  // the scales, set into the ceiling
  for (const [x, z] of SCALES) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) U.put(Math.floor(x) + a, -1, Math.floor(z) + b, a || b ? B.GOLD_BLOCK : B.REDSTONE_LAMP);
  // the court: a disc below and a disc above
  for (let z = -16; z <= 16; z++) for (let x = -16; x <= 16; x++) {
    const d = Math.hypot(x, z), X = 48 + x, Z = -285 + z;
    if (d > COURT.r + 1.4) continue;
    const id = d > COURT.r ? B.STONE_BRICKS : Math.abs(d - 9) < 0.55 ? B.SMOOTH_STONE : Math.abs(d - 4) < 0.55 ? B.SPRUCE_LOG : FLOOR.pave(X + 1, Z * 5 + 1);
    L.pave(X, Z, X, Z, id); U.pave(X, Z, X, Z, d > COURT.r ? B.LIMESTONE : Math.abs(d - 9) < 0.55 ? B.LIMESTONE : ROOF.pave(X + 1, Z * 5 + 1));
    if (d > COURT.r && Z < -270) { L.put(X, 0, Z, FLOOR.base); L.put(X, 1, Z, FLOOR.slab); U.put(X, 0, Z, ROOF.base); U.put(X, 1, Z, ROOF.slab); }
  }
  for (let i = 0; i < 8; i++) { const u = (i + 0.5) / 8 * Math.PI * 2, x = Math.round(48 + Math.sin(u) * 15.6), z = Math.round(-285 + Math.cos(u) * 15.6); for (let y = 0; y < 18; y++) L.put(x, y, z, y % 6 === 5 ? B.STONE_BRICKS : B.SPRUCE_LOG); for (const q of [6, 13]) L.put(Math.round(48 + Math.sin(u) * 14.4), q, Math.round(-285 + Math.cos(u) * 14.4), B.PAPER_LANTERN); }
  L.foundations(4); U.foundations(4);
  // room for what goes up and down
  for (const w of WEIGHTS) for (let x = w.x0; x <= w.x1; x++) for (let z = w.z0; z <= w.z1; z++) {
    for (let y = Math.min(w.lo, w.hi); y < Math.max(w.lo, w.hi) + w.tall; y++) m.put(x, y, z, 0);
    if (w.id === 'lift' || w.gate) { const y = w.lo - 1; if (!m.get(x, y, z) && y < LOW) m.put(x, y, z, FLOOR.base); }
  }
  // camps: a fire, and a beam for whoever likes to hang
  for (const [name, z, h] of CAMPS) {
    const Z = Math.floor(z), side = name === 'start' ? 1 : -1;
    L.mark(name, 48.5, h, z, 0);
    L.put(48 + side * 4, h, Z, B.CAMPFIRE); m.mark('fire', 48.5 + side * 4, L.y(h) + 0.3, Z + 0.5);
    for (const x of [-6, -2]) for (let y = h; y < h + 4; y++) L.put(48 + side * x, y, Z - 1, B.CRIMSON_FENCE);
    for (let x = -6; x <= -2; x++) L.put(48 + side * x, h + 4, Z - 1, B.SPRUCE_LOG);
    m.mark('hang', 48.5 - side * 4, L.y(h) + 4, Z - 0.5);
  }
  m.mark('end', COURT.x, LOW, COURT.z);
  hush(m);
}

/** A wall across, right up to the ceiling, with an opening five wide and five high in it. */
function wall(L: Face, z: number, h: number, half: number): void {
  for (let x = 48 - half; x <= 48 + half; x++) for (let y = 0; y < 18; y++) {
    const inn = x >= 46 && x <= 50, frame = (x === 45 || x === 51) && y >= h && y <= h + 5 || inn && y === h + 5;
    if (inn && y >= h && y < h + 5) { L.put(x, y, z, 0); continue; }
    if (y < h && L.get(x, y, z)) continue;
    L.put(x, y, z, frame ? B.CHISELED_STONE_BRICKS : y % 6 === 5 ? B.SPRUCE_LOG : B.STONE_BRICKS);
  }
  for (const x of [44, 52]) if (Math.abs(x - 48) < half) { L.put(x, h + 3, z + 1, B.PAPER_LANTERN); L.put(x, h + 4, z + 1, B.CRIMSON_FENCE); }
}
