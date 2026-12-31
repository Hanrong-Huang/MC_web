// The clocktower after the clear: it goes again, and whoever lives in it wants to
// get up and down. Where a contraption was, there is stone now: bridges over the
// gaps, stairs up to the next storey, a ladder through the hatch. (build.ts, HOMES)

import { B } from '../../engine/Blocks';
import type { RiftMap } from '../build';
import { CT } from './ids';
import { END, LAST, lookAt, OUT, px, pz, R, ROUND, TOP } from './plan';

/** From s0 to s1, y0 up to y1 (what you stand on). */
export const WAYS: [number, number, number, number][] = [
  [29, 41, 14, 14], [46, 60.6, 14, 20], [105, 119, 20, 20], [119, 141, 20, 30], [167, 190, 30, 41], [231, 262, 41, 41], [277, 296.2, 41, 50],
  [345, 372, 50, 56], [411, 430, 56, 56], [479, 497, 62, 70], [531.5, 560, 70, 84], [602, 622, 88, 89], [635, 647, 89, 89],
];
/** the height there, in half steps */
export const wayAt = ([s0, s1, y0, y1]: [number, number, number, number], s: number): number => y0 + Math.min(y1 - y0, Math.ceil((s - s0) / (s1 - s0) * (y1 - y0) * 2) / 2);

export function homeClock(m: RiftMap): void {
  const E = Math.ceil(OUT);
  for (let x = -E; x < E; x++) for (let z = -E; z < E; z++) {
    const X = x + 0.5, Z = z + 0.5, r = Math.hypot(X, Z);
    if (r < R - 1.75 || r > R + 3) continue;
    const a = Math.atan2(X, -Z) * R;
    for (const w of WAYS) for (let k = -1; k < 5; k++) {
      const s = a + k * ROUND;
      if (s < w[0] || s >= w[1] || s > END) continue;
      const y = wayAt(w, s), n = Math.floor(y), floor = lookAt(s) === 'glass' ? CT.MOSAIC : CT.FLOOR;
      // room over the head, a step, and what carries it
      if (r < R + 2.2) for (let q = 0; q < 4; q++) m.put(x, n + q, z, 0);
      m.put(x, n - 1, z, r < R - 0.75 ? CT.BRASS_OLD : floor);
      if (y > n) m.put(x, n, z, B.STONE_BRICK_SLAB, 0);
      if (!m.get(x, n - 2, z)) m.put(x, n - 2, z, CT.IRON);
    }
  }
  // the hatch: a column of iron with a ladder on it
  const s = LAST - 6, lx = Math.floor(px(s, R + 1.5)), lz = Math.floor(pz(s, R + 1.5)), dx = Math.abs(px(s)) > Math.abs(pz(s)) ? -Math.sign(px(s)) : 0, dz = dx ? 0 : -Math.sign(pz(s));
  for (let y = 89; y < TOP; y++) { m.put(lx, y, lz, CT.IRON); m.put(lx + dx, y, lz + dz, B.LADDER); }
  // (one way leads out, the other in again; with your back to the first you stand in the hall)
  const at = (q: number): [number, number, number] => [px(q), 14, pz(q)];
  // (you look along the ring, to whoever is there)
  m.marks.set('start', [{ ...m.at('start'), yaw: -Math.PI / 2 }]);
  m.mark('out', ...at(-6)); m.mark('again', ...at(-15));
}
