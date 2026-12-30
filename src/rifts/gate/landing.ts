// Where to put someone down who travels to a camp in a rift that is their own
// now: the camp itself, or, with a wall built on it or the ground dug away, the
// nearest place with room to stand and something underfoot.

import type { World } from '../../engine/World';
import { B } from '../../engine/Blocks';
import { overlapsAny } from '../../engine/Physics';
import type { Spot } from '../build';

const BODY = { w: 0.6, h: 1.8 }, WIDE = 10, HIGH = 12;
/** nobody is put down in or on these */
const BAD = new Set<number>([B.WATER, B.LAVA, B.FIRE, B.CACTUS, B.MAGMA, B.CAMPFIRE]);

/** A body stands here: nothing in its way, ground under the middle of it. */
export function standsAt(w: World, x: number, y: number, z: number): boolean {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
  for (let h = -1; h < 2; h++) if (BAD.has(w.getBlock(X, Y + h, Z))) return false;
  return !overlapsAny(w, { x, y: y + 0.01, z }, BODY) && overlapsAny(w, { x, y: y - 0.1, z }, { w: 0.2, h: 0.08 });
}

/** The spot itself if there is still room on it, else the nearest that has; null when there is none near. */
export function landing(w: World, at: Spot): Spot | null {
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) w.ensureChunk(Math.floor(at.x / 16) + dx, Math.floor(at.z / 16) + dz);
  if (standsAt(w, at.x, at.y, at.z)) return at;
  const cx = Math.floor(at.x), cz = Math.floor(at.z), cy = Math.floor(at.y + 0.01);
  let best: Spot | null = null, least = Infinity;
  for (let dz = -WIDE; dz <= WIDE; dz++) for (let dx = -WIDE; dx <= WIDE; dx++) {
    const flat = Math.hypot(dx, dz);
    if (flat > WIDE || flat >= least) continue;
    for (let i = 0; i <= HIGH * 4; i++) {
      // (level first, then a half step at a time up and down; a floor above counts a little further than one beside)
      const dy = (i % 2 ? -1 : 1) * Math.ceil(i / 2) * 0.5, far = Math.hypot(flat, dy * 1.4);
      if (far >= least) { if (dy < 0) break; continue; }
      if (standsAt(w, cx + dx + 0.5, cy + dy, cz + dz + 0.5)) { best = { x: cx + dx + 0.5, y: cy + dy, z: cz + dz + 0.5, yaw: at.yaw }; least = far; }
    }
  }
  return best;
}
