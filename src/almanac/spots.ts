// Where the pieces of the story lie. A rift's map says so itself with marks
// `shard:1` .. `shard:5` (1 and 2 on the way everybody takes, the others off it
// or in what opens later); where it has none, a safe spot is found near its
// camps. In the Nether each of the five places has one, found from the land.

import { isLiquid, isSolid } from '../engine/Blocks';
import { hash2, mulberry32 } from '../engine/Noise';
import { choirNear } from '../engine/nether/built';
import { skeletonIn } from '../engine/nether/grow';
import { DRY_Y, N, PLACES } from '../engine/nether/ids';
import type { LandGen } from '../engine/nether/LandGen';
import type { RiftMap, Spot } from '../rifts/build';
import type { RiftId } from '../rifts/ids';

export interface PieceSpot { piece: string; x: number; y: number; z: number; up: 1 | -1 }

/** Seen from the side or round a tower you only move along a line: the cells of it. */
const LINE: Partial<Record<RiftId, (c: Spot, x: number, z: number) => boolean>> = {
  ink: (c, _x, z) => z === Math.floor(c.z),
  clock: (c, x, z) => Math.abs(Math.hypot(x + 0.5, z + 0.5) - Math.hypot(c.x, c.z)) < 0.75,
  giant: (c, _x, z) => z === Math.floor(c.z),
  // (nobody knows yet how it is seen where: right at its camps)
  patch: () => false,
};

/** A spot you can walk to from `c`: three steps away, or as far off as `far` goes. */
export function near(m: RiftMap, id: RiftId, c: Spot, up: 1 | -1, far = 0, free = false): PieceSpot | null {
  const floor = (x: number, y: number, z: number): boolean => isSolid(m.get(x, up > 0 ? y - 1 : y, z)), open = (x: number, y: number, z: number, k: number): boolean => { const b = m.get(x, up > 0 ? y + k : y - 1 - k, z); return !isSolid(b) && !isLiquid(b); };
  const stand = (x: number, y: number, z: number): boolean => floor(x, y, z) && open(x, y, z, 0) && open(x, y, z, 1);
  const x0 = Math.floor(c.x), y0 = Math.round(c.y), z0 = Math.floor(c.z), line = free ? undefined : LINE[id];
  if (!stand(x0, y0, z0)) return null;
  const seen = new Set([`${x0},${y0},${z0}`]);
  let row: [number, number, number][] = [[x0, y0, z0]], best = row[0];
  for (let n = 1; n <= (far || 3) && row.length; n++) {
    const next: typeof row = [];
    for (const [x, y, z] of row) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (const d of [0, up, -up, -2 * up]) {
      const X = x + dx, Y = y + d, Z = z + dz, k = `${X},${Y},${Z}`;
      if (!stand(X, Y, Z) || (d === up && !open(x, y, z, 2)) || (line && !line(c, X, Z))) continue;
      if (!seen.has(k)) { seen.add(k); next.push([X, Y, Z]); }
      break;
    }
    if (next.length) best = next[Math.floor(hash2(x0 * 31 + z0, n, far) * next.length)];
    row = next;
  }
  return { piece: '', x: best[0] + 0.5, y: best[1], z: best[2] + 0.5, up };
}

/** Does what lies there lie on a ceiling? (There is something over it and nothing under it.) */
function hangs(m: RiftMap, s: Spot): boolean {
  if (m.split === null) return false;
  const x = Math.floor(s.x), y = Math.round(s.y), z = Math.floor(s.z), under = isSolid(m.get(x, y - 1, z)), over = isSolid(m.get(x, y, z));
  return under === over ? s.y > m.split : over;
}

/** The pieces that lie in a rift: during a run only those it marks and the two on the way. */
export function riftSpots(m: RiftMap, id: RiftId, camps: readonly { camp: string; up?: 1 | -1 }[], home: boolean): PieceSpot[] {
  const out: PieceSpot[] = [], last = camps.length - 1;
  for (let n = 1; n <= 5; n++) {
    const mark = m.all(`shard:${n}`)[0];
    if (mark) { out.push({ piece: `${id}:${n}`, x: mark.x, y: mark.y, z: mark.z, up: hangs(m, mark) ? -1 : 1 }); continue; }
    if (n > 2 && !home) continue;
    const part = camps[Math.min(last, [1, 3, 0, 2, last][n - 1])], c = part && m.all(part.camp)[0];
    if (!c) continue;
    const s = near(m, id, c, part.up ?? 1, n > 2 ? 9 + n : 0, home) ?? { piece: '', x: c.x, y: c.y, z: c.z, up: part.up ?? 1 };
    if (out.some((o) => Math.hypot(o.x - s.x, o.y - s.y, o.z - s.z) < 2)) continue;
    out.push({ ...s, piece: `${id}:${n}` });
  }
  return out;
}

// --- the Nether -----------------------------------------------------------------------------------

/** A column where the piece of place `i` (0..4) should lie, nearest first to where
 *  people arrive. The height is only settled once the land is there (`settle`). */
export function netherSpot(g: LandGen, i: number, x0: number, z0: number): { x: number; y: number; z: number } | null {
  const inside = (x: number, z: number, r: number): boolean => g.indexAt(x, z) === i && g.indexAt(x + r, z) === i && g.indexAt(x - r, z) === i && g.indexAt(x, z + r) === i && g.indexAt(x, z - r) === i;
  const turn = hash2(g.seed ^ 0xc0de, i, 1) * 6.283;
  let fall: { x: number; y: number; z: number } | null = null;
  for (let k = 6; k < 900; k++) {
    const r = 9 * Math.sqrt(k) * 1.6, a = turn + k * 2.39996, x = Math.round(x0 + Math.cos(a) * r), z = Math.round(z0 + Math.sin(a) * r);
    if (!inside(x, z, 9) || g.nearClock(x, z, 8) || g.clearing(x, z) || g.city(x, z)) continue;
    const y = g.floorAt(x, z, 74);
    if (y < 0) continue;
    fall ??= { x, y, z };
    if (PLACES[i] === 'glass') { const c = choirNear(g, x, z, 90); if (c) return { x: c.x + 3, y: c.y, z: c.z + 3 }; if (k > 500) return fall; continue; }
    if (PLACES[i] === 'bone') { // under the ribs of whoever lies there
      const b = bones(g, x, z);
      if (b) return b;
      if (k > 500) return fall;
      continue;
    }
    // level ground with some height over it
    if (g.densityAt(x, y + 6, z) <= 0 && Math.abs(g.floorAt(x + 3, z, 74) - y) < 3 && Math.abs(g.floorAt(x - 3, z + 2, 74) - y) < 3) return { x, y, z };
  }
  return fall;
}
/** The skeleton of a square of the valley (as grow.ts lays them out). */
function bones(g: LandGen, X: number, Z: number): { x: number; y: number; z: number } | null {
  const C = 48, gx = Math.floor(X / C), gz = Math.floor(Z / C), h = (a: number): number => hash2(g.seed ^ (0x7400 + a), gx, gz);
  const x = gx * C + 1 + Math.floor(h(1) * (C - 2)), z = gz * C + 1 + Math.floor(h(2) * (C - 2));
  if (g.nearClock(x, z) || g.kept(x, z, 9) || g.clearing(x, z)) return null;
  const s = skeletonIn(g, x, z, mulberry32((h(3) * 4294967296) | 0));
  return s && { x: s.alongX ? s.x - 5 * s.head : s.x + 2, y: s.y, z: s.alongX ? s.z + 2 : s.z - 5 * s.head };
}

/** The nearest place to stand, dry at any tide, now that the blocks are there. */
export function settle(at: (x: number, y: number, z: number) => number, s: { x: number; y: number; z: number }): { x: number; y: number; z: number } | null {
  const free = (id: number): boolean => !isSolid(id) && !isLiquid(id) && id !== N.TIDE && id !== N.UPFLOW;
  for (let r = 0; r < 6; r++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
    for (const dy of [0, 1, -1, 2, -2, 3, -3, 4, -4, 5]) {
      const x = s.x + dx, y = s.y + dy, z = s.z + dz, f = at(x, y - 1, z);
      if (y >= DRY_Y && isSolid(f) && f !== N.CRUST && f !== N.HEARTH_VENT && free(at(x, y, z)) && free(at(x, y + 1, z)) && free(at(x, y + 2, z))) return { x, y, z };
    }
  }
  return null;
}
