// The thirteenth hour, unrolled like the tower itself (../plan.ts): five storeys
// from under the great face down to its foot, walked by turns to the right and
// to the left. `s` is how far round, `y` where the soles go. No page, no three.

import { ROUND, type Look } from '../plan';

export interface Storey { y: number; look: Look; /** 1: it goes on to the right */ dir: 1 | -1; /** the hole you go down by */ out: [number, number] | null }
export const STOREYS: Storey[] = [
  { y: 100, look: 'face', dir: 1, out: [88, 99] },
  { y: 84, look: 'glass', dir: -1, out: [-6, 6] },
  { y: 68, look: 'candle', dir: 1, out: [84, 95] },
  { y: 52, look: 'gear', dir: -1, out: [-9, 3] },
  { y: 36, look: 'hall', dir: 1, out: null },
];
/** Ground: of which storey, from, to, how high. */
export const GROUND: [n: number, s0: number, s1: number, y: number][] = [
  [0, -12, 22, 100], [0, 38, 66, 100], [0, 80, 88, 100],
  [1, 74, 102, 84], [1, 50.4, 60, 84], [1, 38, 46.2, 89], [1, 6, 28, 89],
  [2, -8, 50, 68], [2, 68, 84, 68],
  [3, 66, 98, 52], [3, 44, 66, 58], [3, 3, 32, 58],
  [4, -ROUND / 2, ROUND / 2, 36],
];
/** where a face of stone goes up to a higher floor: from s, to s, from y, to y */
export const STEPS: [number, number, number, number][] = [
  [44.6, 46.2, 80, 88], [64.4, 66, 48, 57],
  // (and the ends of the storeys, with the holes you go down by)
  [-13.6, -12, 96, 108], [102, 103.6, 80, 108], [-9.6, -8, 64, 97], [98, 99.6, 48, 76], [-10.6, -9, 40, 64],
];
export const CAMPS: [string, number, number][] = [['start', 2, 100], ['camp:back', 90, 84], ['camp:early', 0, 68], ['camp:long', 86, 52], ['camp:hour', 0, 36]];

/** Height of the ground at s on storey n, or NaN over a gap. */
export function groundAt(n: number, s: number, near = NaN): number {
  if (n === 4) return STOREYS[4].y;
  let best = NaN;
  for (const [k, a, b, y] of GROUND) if (k === n && s >= a && s < b && (Number.isNaN(best) || Math.abs(y - near) < Math.abs(best - near))) best = y;
  return best;
}
/** Which storey a height belongs to. */
export const storeyOf = (y: number): number => { for (let n = 0; n < STOREYS.length; n++) if (y > STOREYS[n].y - 5) return n; return STOREYS.length - 1; };

/** One puzzle after another: where on the way, and where you stand again after a fall. */
export interface Room { id: string; n: number; s0: number; s1: number; back: [number, number] }
export const ROOMS: Room[] = [
  { id: 'door', n: 0, s0: -20, s1: 18, back: [2, 100] },
  { id: 'ferry', n: 0, s0: 18, s1: 40, back: [19, 100] },
  { id: 'shut', n: 0, s0: 40, s1: 61, back: [42, 100] },
  { id: 'fall', n: 0, s0: 61, s1: 81, back: [62.6, 100] },
  { id: 'down0', n: 0, s0: 81, s1: 200, back: [84, 100] },
  { id: 'mend', n: 1, s0: 60, s1: 200, back: [90, 84] },
  { id: 'hoist', n: 1, s0: 45.5, s1: 60, back: [57, 84] },
  { id: 'pump', n: 1, s0: 16, s1: 45.5, back: [43, 89] },
  { id: 'down1', n: 1, s0: -60, s1: 16, back: [11, 89] },
  { id: 'child', n: 2, s0: -60, s1: 21.6, back: [0, 68] },
  { id: 'beam', n: 2, s0: 21.6, s1: 44.6, back: [25, 68] },
  { id: 'swing', n: 2, s0: 44.6, s1: 69, back: [45.8, 68] },
  { id: 'down2', n: 2, s0: 69, s1: 200, back: [76, 68] },
  { id: 'wax', n: 3, s0: 65.5, s1: 200, back: [84, 52] },
  { id: 'belt', n: 3, s0: 31, s1: 65.5, back: [48, 58] },
  { id: 'down3', n: 3, s0: -60, s1: 31, back: [24, 58] },
  { id: 'hour', n: 4, s0: -1e9, s1: 1e9, back: [0, 36] },
];
