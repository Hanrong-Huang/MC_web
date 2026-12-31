// The Unfinished World once it is the player's own: south of the finished yard a
// wide blank page with another one over it, face to face, to build on as they
// like, and a row of tiles that set the rules (homeland.ts). Worker-safe.

import type { RiftMap } from '../build';
import { PB } from './ids';
import { DONE, G, X, Z } from './yard';

/** middle of the page (blocks), half its width, the underside of the one above */
export const PX = 500, PZ = 522, HALF = 52, TOP = G + 30;
/** the row of tiles: z of their middle, x of each */
export const ROW = PZ - 34, TILES = [PX - 6, PX - 2, PX + 2, PX + 6] as const;
const COL = [PB.PLUM, PB.BLUE, PB.YELLOW, PB.GREEN];

export function homePatch(m: RiftMap): void {
  for (let x = -HALF; x <= HALF; x++) for (let z = -HALF; z <= HALF; z++) {
    // (torn, not cut, at its edges)
    const d = Math.max(Math.abs(x), Math.abs(z)) + Math.sin(x * 0.7 + z * 1.3) * 0.8 + Math.sin(x * 0.23 - z * 0.31) * 0.9;
    if (d > HALF - 1) continue;
    for (let k = 0; k < 3; k++) { m.put(PX + x, G - 1 - k, PZ + z, k ? PB.BLANK : PB.PAPER); m.put(PX + x, TOP + k, PZ + z, k ? PB.BLANK : PB.PAPER); }
  }
  // from the yard's south gate to it
  const from = Math.floor(Z) + DONE + 40;
  for (let z = from; z < PZ - HALF + 6; z++) for (let x = -2; x < 2; x++) for (const k of [1, 2]) m.put(PX + x, G - k, z, k === 1 ? PB.PAPER : PB.BLANK);
  // the tiles, on both pages
  TILES.forEach((tx, i) => { for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const id = a || b ? PB.BLANK : COL[i]; m.put(tx + a, G - 1, ROW + b, id); m.put(tx + a, TOP, ROW + b, id); } });
  m.marks.set('start', [{ x: X, y: G, z: ROW + 11.5, yaw: 0 }]);
}
