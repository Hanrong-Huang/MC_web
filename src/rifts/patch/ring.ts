// The turning street, unrolled: `s` is how far you have come round the tower (as
// in clock/plan.ts, whose measures this uses), two lanes one over the other, each
// with a street below and a street above. No page, no three: the workers build
// the land from it, street.ts plays in it.

import type { RiftMap } from '../build';
import { HOUR, px, pz, R, ROUND } from '../clock/plan';
import { PB } from './ids';

/** soles on the lower and the upper street of each lane */
export const LANES: [number, number][] = [[40, 50], [64, 74]];
/** hour of the day where you begin */
export const FIRST = 3;
/** Ground: from, to, lane, face (1 the street, -1 the one over it). At the end of
 *  the first lane nothing is overhead: from there you fall up into the next. */
export const GROUND: [number, number, number, 1 | -1][] = [
  [-6, 47, 0, 1], [35, 72, 0, -1], [88, 134, 0, -1], [96, 134, 0, 1], [150, 157, 0, 1],
  [148, 193, 1, -1], [157, 206, 1, 1], [208.5, 226, 1, 1], [217, 232, 1, -1], [234.5, 297, 1, -1], [246, 297, 1, 1],
];
/** What hangs down from the upper street and shuts it: s, lane, how far down. */
export const WALLS: [number, number, number][] = [[104.8, 0, 5]];
/** Houses that are the way over a gap: middle, lane, face; the hours of the day they lie flat (from, to). */
export interface Turner { s: number; lane: number; face: 1 | -1; a: number; b: number }
export const TURNERS: Turner[] = [
  { s: 74.7, lane: 0, face: -1, a: 7.9, b: 11.9 }, { s: 80, lane: 0, face: -1, a: 8.35, b: 11.9 }, { s: 85.3, lane: 0, face: -1, a: 8.75, b: 11.9 },
  // (these want four in the afternoon)
  { s: 136.7, lane: 0, face: 1, a: 3.6, b: 5.1 }, { s: 142, lane: 0, face: 1, a: 3.9, b: 5.5 }, { s: 147.3, lane: 0, face: 1, a: 4.3, b: 5.9 },
];
/** Bells to strike: s, lane, hours they are worth (6: the great one, that turns the whole street). */
export const BELLS: [number, number, number][] = [[100.5, 0, 1], [117, 0, 6], [128.5, 0, -1], [132.6, 0, 1], [153.5, 0, 6], [160, 1, 6], [176, 1, 6], [190.6, 1, 6], [269, 1, 6], [287, 1, 6]];
/** Past here (lane 2) the hours run three times as fast, till there. */
export const RUSH: [number, number] = [196, 254];
export const FIGHTS = [[49, 71, 0], [107, 126, 0], [165, 188, 1], [259, 283, 1]] as const;
export const EXIT = 291;
export const TREAT: [number, number, 1 | -1][] = [[-3.5, 50, -1], [219, 74, -1]] /* over your head, before the line */;

/** Is there ground at s on this face? */
export function groundAt(s: number, lane: number, face: 1 | -1): boolean { return GROUND.some((g) => g[2] === lane && g[3] === face && s >= g[0] && s < g[1]); }

export function street(m: RiftMap): void {
  const E = 31;
  for (let x = -E; x < E; x++) for (let z = -E; z < E; z++) {
    const X = x + 0.5, Z = z + 0.5, r = Math.hypot(X, Z);
    if (r < R - 1.75 || r > R + 4.2) continue;
    const a = Math.atan2(X, -Z) * R;
    for (let k = -1; k < 3; k++) {
      const s = a + k * ROUND;
      for (let lane = 0; lane < 2; lane++) for (const face of [1, -1] as const) {
        const y = LANES[lane][face > 0 ? 0 : 1], at = (n: number, id: number): void => { m.put(x, face > 0 ? y - n : y + n - 1, z, id); };
        if (!groundAt(s, lane, face)) continue;
        const n = Math.floor(s / (HOUR / 2)), edge = !groundAt(s - 1, lane, face) || !groundAt(s + 1, lane, face), kerb = r > R + 2.2;
        // laid in lengths, some of them painted already
        at(1, kerb ? PB.PENCIL : r < R - 0.9 ? PB.BLANK : edge ? PB.BLANK : (((n % 5) + 5) % 5 === 2 ? (face > 0 ? PB.YELLOW : PB.BLUE) : PB.BLANK));
        if (r > R - 1) at(2, ((n % 3) + 3) % 3 === 0 ? (face > 0 ? PB.RED : PB.PLUM) : PB.BLANK);
        // a lamp on the kerb
        const u = ((s % 7) + 7) % 7;
        if (r > R + 2.4 && r < R + 3.5 && u < 1.05 && !edge) { at(0, PB.PENCIL); at(-1, PB.PENCIL); at(-2, PB.WINDOW); }
      }
      for (const [w, lane, h] of WALLS) if (Math.abs(s - w) < 0.9 && r < R + 3) for (let q = 0; q < h; q++) m.put(x, LANES[lane][1] - 1 - q, z, q % 2 ? PB.RED : PB.YELLOW);
    }
  }
  m.mark('camp:street', px(2), LANES[0][0], pz(2), -2 / R);
  m.mark('exit:1', px(EXIT), LANES[1][0], pz(EXIT));
}
