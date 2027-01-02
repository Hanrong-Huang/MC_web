// The blank sheets: squared paper floating high over somebody's desk, with
// pencils and books standing about below. Worker-safe.

import type { RiftMap } from '../build';
import { PB } from './ids';

export const BX = -400, BZ = 0;
/** x0, x1, z0, z1 (from BX, BZ), height of its face */
export interface Leaf { x0: number; x1: number; z0: number; z1: number; y: number }
export const LEAVES: Leaf[] = [
  { x0: -13, x1: 13, z0: -26, z1: 4, y: 60 },
  { x0: -13, x1: 13, z0: -62, z1: -37, y: 60 },
  { x0: -13, x1: 13, z0: -106, z1: -84, y: 65 },
  { x0: 14, x1: 21, z0: -125, z1: -118, y: 70 },
  { x0: -8, x1: -1, z0: -144, z1: -137, y: 75 },
  { x0: -16, x1: 16, z0: -190, z1: -156, y: 75 },
  { x0: -36, x1: -29, z0: -76, z1: -69, y: 57 }, // (off the way: yellow hearts)
];
/** the great rubber goes to and fro across the second gap */
export const RUBBER = { z: -73, reach: 10, y: 63 };
/** fights: leaf, places */
export const ARENAS = [1, 2, 5];

/** Is this cell of sheet `n` folded away or torn off? (its corners) */
export function torn(n: number, x: number, z: number): boolean { const l = LEAVES[n]; return Math.min(x - l.x0, l.x1 - x) + Math.min(z - l.z0, l.z1 - z) < (n === 1 || n === 5 ? 3 : 1); }

export function blank(m: RiftMap): void {
  LEAVES.forEach((l, n) => {
    for (let x = l.x0; x <= l.x1; x++) for (let z = l.z0; z <= l.z1; z++) {
      // a corner that has been folded, an edge that is torn
      if (torn(n, x, z)) continue;
      m.put(BX + x, l.y - 1, BZ + z, PB.PAPER);
    }
  });
  const box = (x: number, z: number, w: number, d: number, y0: number, y1: number, id: number): void => m.box(BX + x, y0, BZ + z, BX + x + w - 1, y1, BZ + z + d - 1, id);
  /** a pencil standing on its end, point up */
  const pencil = (x: number, z: number, top: number, id: number = PB.PENCIL): void => { box(x, z, 3, 3, 24, top, id); box(x, z, 3, 3, top + 1, top + 1, PB.BLANK); box(x + 1, z + 1, 1, 1, top + 2, top + 3, PB.BLANK); box(x + 1, z + 1, 1, 1, top + 4, top + 4, PB.ROAD); };
  const books = (x: number, z: number, w: number, d: number, top: number): void => { const C = [PB.RED, PB.BLUE, PB.GREEN, PB.PLUM, PB.YELLOW]; let y = 22, k = Math.abs(x + z) % 5; while (y < top) { const h = 4 + (k * 3) % 3, s = k % 2; box(x + s, z - s, w, d, y, y, C[k % 5]); box(x + s + 1, z - s + 1, w - 2, d - 2, y + 1, y + h - 2, PB.PAPER); box(x + s, z - s, 1, d, y, y + h - 1, C[k % 5]); box(x + s, z - s, w, d, y + h - 1, y + h - 1, C[k % 5]); y += h; k++; } };
  pencil(-22, -30, 66); pencil(24, -52, 72, PB.RED); pencil(5, -131, 84, PB.BLUE); pencil(-24, -118, 80); pencil(27, -150, 86, PB.GREEN); pencil(-30, -168, 88, PB.PLUM); pencil(20, -78, 62);
  books(-48, -20, 16, 20, 52); books(28, -28, 14, 18, 56); books(34, -110, 18, 14, 60); books(-46, -140, 16, 18, 66); books(-10, -118, 12, 9, 50); books(26, -186, 16, 20, 68);
  // what the papers lie over: a drawn town nobody has built yet
  for (const [x, z, w, h] of [[-26, -92, 6, 9], [30, -66, 7, 7], [-30, -52, 6, 6], [18, -168, 6, 8]]) for (let i = 0; i < w; i++) for (let k = 0; k < w; k++) for (let y = 0; y < h; y++) if (+(i === 0 || i === w - 1) + +(k === 0 || k === w - 1) + +(y === 0 || y === h - 1) >= 2) m.put(BX + x + i, 50 + y, BZ + z + k, PB.LINES);
  m.mark('camp:sheet', BX + 0.5, 60, BZ - 1.5, 0);
  m.mark('exit:3', BX + 0.5, 75, BZ - 185.5);
  m.mark('treasure:4', BX - 32, 57, BZ - 72);
  ARENAS.forEach((n, i) => { const l = LEAVES[n]; for (const [u, v] of [[0.15, 0.2], [0.5, 0.12], [0.85, 0.2], [0.12, 0.5], [0.88, 0.5], [0.18, 0.8], [0.82, 0.8], [0.35, 0.35], [0.65, 0.35], [0.5, 0.6]]) m.mark(`foe:s${i}`, BX + l.x0 + (l.x1 - l.x0 + 1) * u, l.y, BZ + l.z0 + (l.z1 - l.z0 + 1) * v); });
}
