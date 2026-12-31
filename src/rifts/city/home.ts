// The Inverted City once it is the player's own: what the run kept shut stands
// open, and it has snowed. The drifts fill the gaps of the lower street, so that
// one can walk it, and beyond the first square they go down like stairs to the
// floor of everything. (Worker-safe, like map.ts.)

import { B } from '../../engine/Blocks';
import type { RiftMap } from '../build';
import { rnd } from './kit';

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
  for (const [dx, dz] of [[6, 6], [-6, 6], [6, -6], [-6, -6]]) { m.put(BASE.x + dx, BASE.y, BASE.z + dz, B.CHISELED_STONE_BRICKS); m.put(BASE.x + dx, BASE.y + 1, BASE.z + dz, B.PAPER_LANTERN); }
}
