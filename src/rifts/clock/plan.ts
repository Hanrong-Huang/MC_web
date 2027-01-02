// The clocktower unrolled. Everything in it is laid out along one line: `s` is
// how far you have walked round the tower (blocks, clockwise, to the right), y
// the height. Once round is `ROUND`, and by then the way is one storey higher.
// The map (worker) and the level both read this. No page, no three.

/** the ring you walk on, and once round it */
export const R = 26, ROUND = 2 * Math.PI * R;
/** the tower stands about the origin; the wall's inner face, and its outer */
export const WALL = 29.2, OUT = 33.4;
/** the flat top: height of the dial, and how much of it is the arena */
export const TOP = 114, ARENA = 19;
/** where the last lift goes up, and past which there is no more tower */
export const LAST = 693, END = 704;
/** how wide an hour is on the wall */
export const HOUR = ROUND / 12;

export type Look = 'hall' | 'glass' | 'candle' | 'gear' | 'face';
/** Ground from s0 to s1; `rise` > 0: up a stair by that much on the way. */
export interface Floor { s0: number; s1: number; y: number; rise?: number; look: Look }

export const FLOORS: Floor[] = [
  // the hall
  { s0: -26, s1: 29, y: 14, look: 'hall' },
  { s0: 41, s1: 57, y: 14, look: 'hall' },
  { s0: 60.6, s1: 105, y: 20, look: 'hall' },
  { s0: 119, s1: 137, y: 20, look: 'hall' },
  { s0: 141, s1: 190, y: 30, look: 'glass' },
  // the glasshouse
  { s0: 164, s1: 174, y: 43, look: 'glass' }, // (a ledge over it, for whoever climbs on)
  { s0: 190, s1: 231, y: 41, look: 'glass' },
  { s0: 262, s1: 291.6, y: 41, look: 'glass' },
  { s0: 296.2, s1: 345, y: 50, look: 'candle' },
  // the candle gallery
  { s0: 372, s1: 411, y: 56, look: 'candle' },
  { s0: 362, s1: 371, y: 63, look: 'candle' }, // (and one over that)
  { s0: 430, s1: 440, y: 56, look: 'candle' },
  { s0: 440, s1: 452, y: 56, rise: 6, look: 'gear' },
  // the gear well
  { s0: 452, s1: 479, y: 62, look: 'gear' },
  { s0: 469, s1: 476.9, y: 71, look: 'gear' }, // (from the top of the great wheel to the seat behind, and left)
  { s0: 497, s1: 541, y: 70, look: 'gear' },
  { s0: 558, s1: 572, y: 84, look: 'face' },
  // up to the face
  { s0: 572, s1: 580, y: 84, rise: 4, look: 'face' },
  { s0: 580, s1: 602, y: 88, look: 'face' },
  { s0: 622, s1: 635, y: 89, look: 'face' }, // (where the pendulum brings you)
  { s0: 647, s1: 690, y: 89, look: 'face' },
];

export const CAMPS: [string, number, number][] = [['start', 2, 14], ['camp:glass', 149, 30], ['camp:candle', 304, 50], ['camp:gear', 458, 62], ['camp:face', 565, 84]];

/** where a sheer wall stands at the end of a storey: s, from, up to */
export const CLIFFS: [number, number, number][] = [[60.6, 11, 19], [141, 17, 29], [190, 27, 40], [296.2, 38, 49]];

/** Height of the ground at s, or NaN over a gap. `near`: which storey, when two lie over one another. */
export function floorAt(s: number, near = NaN): number {
  let best = NaN, d = 1e9;
  for (const f of FLOORS) {
    if (s < f.s0 || s >= f.s1) continue;
    const y = f.rise ? f.y + Math.min(f.rise, Math.ceil((s - f.s0) / (f.s1 - f.s0) * f.rise * 2) / 2) : f.y, e = Number.isNaN(near) ? y : Math.abs(y - near);
    if (e < d) { d = e; best = y; }
  }
  return best;
}

/** The way's own height everywhere (the wall and its windows go by it). */
const BASE: [number, number][] = [[-60, 14], [58, 14], [60, 20], [137, 20], [140, 30], [188, 30], [190, 41], [292, 41], [294, 50], [358, 50], [360, 56], [438, 56], [440, 62], [484, 62], [488, 70], [546, 70], [550, 84], [576, 84], [578, 88], [610, 89]];
export function baseAt(s: number): number { let y = 14; for (const [a, b] of BASE) { if (s < a) break; y = b; } return y; }
export function lookAt(s: number): Look { return s < 138 ? 'hall' : s < 294 ? 'glass' : s < 440 ? 'candle' : s < 544 ? 'gear' : 'face'; }

/** Round the tower to world and back. Straight ahead (-z) is s = 0. */
export const px = (s: number, r = R): number => Math.sin(s / R) * r;
export const pz = (s: number, r = R): number => -Math.cos(s / R) * r;
/** s of a place, on the turn nearest to `about` */
export function sOf(x: number, z: number, about: number): number {
  const a = Math.atan2(x, -z) * R;
  return a + Math.round((about - a) / ROUND) * ROUND;
}

/** Stable noise 0..1. */
export function rnd(a: number, b: number, c = 0): number {
  let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul((c | 0) + 11, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
