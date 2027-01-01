// The night before they moved (level.ts), as numbers: where the cartons stand,
// what only a heavy cat can shift, and how it goes its rounds. x runs east, z
// south, all of it on the floor of the room.

import { FLOOR as F } from '../room';

export type Rect = [x0: number, z0: number, x1: number, z1: number];
/** a carton that stays: its ground, how high, colour, what is printed on it */
export type Carton = [...Rect, h: number, c: number, sign: number];
const A = 0xa8804e, B = 0xb48c58, D = 0x94703f;

export const CAMPS: [mark: string, x: number, y: number, z: number, yaw: number][] = [
  ['start', 17.5, F, 71.5, -1.35], ['camp:room', 42.5, F, 64.5, -1.7], ['camp:watch', 86.5, F, 48.5, 0.25], ['camp:box', 61, F + 8, 30, 1.571],
];

export const CARTONS: Carton[] = [
  // round the bed
  [5, 47, 34, 50, 6, A, 3], [34, 52, 38, 62, 5, B, 3], [34, 67, 38, 76, 5, A, 3],
  // the packed room: its wall to the north, a gate in it; east beside the drawers
  [38, 52, 60, 56, 8, A, 3], [60, 52, 72, 56, 9, B, 7], [72, 52, 84, 56, 8, D, 3], [88, 52, 96, 56, 8, A, 7],
  [95, 56, 98, 62, 8, B, 3], [94, 92, 98, 103, 8, A, 3],
  // rows in it
  [52, 58, 58, 65, 7, B, 3], [52, 65, 58, 72, 6, A, 7], [64, 70, 70, 82, 7, D, 3], [64, 82, 70, 96, 8, A, 3], [76, 85, 90, 91, 7, B, 7],
  // the corner nobody has to go to
  [40, 90, 53, 93, 7, A, 3], [50, 98, 53, 103, 7, B, 3],
  // the night watch: a wall before it, the high wall to the west you go over, the corner by the desk
  [64, 42, 80, 45, 6, A, 3], [92, 42, 96, 45, 6, B, 3], [58, 12, 64, 26, 8, B, 7], [58, 26, 64, 40, 8, A, 3], [58, 40, 64, 52, 8, D, 3],
  [98, 12, 112, 36, 9, A, 3], [112, 12, 128, 36, 10, B, 7],
  // before its own box
  [38, 48, 58, 52, 6, B, 3],
];
/** books on four blocks: one block of room under each */
export const HUTS: [...Rect, c: number, sign: number][] = [
  [43, 72, 50, 77, 0x5f9272, 2], [77, 73, 84, 78, 0x416f9a, 0], [57, 80, 62, 86, 0x7f5475, 9], [84, 60, 90, 64, 0xb9503c, 1],
  [70, 32, 76, 37, 0xc99a3c, 0], [88, 24, 94, 28, 0x416f9a, 1], [46, 41, 53, 46, 0xb9503c, 1], [9, 38, 15, 43, 0x5f9272, 2],
];

/** Cartons the cat can break: where they stand, how high, how near a noise must be to be meant for it, where the cat comes down. */
export interface Weak { id: string; part: number; at: Rect; h: number; ear: number; land: [number, number] }
export const WEAK: Weak[] = [
  { id: 'bed', part: 0, at: [33, 62, 38, 67], h: 5, ear: 9, land: [41, 64.5] },
  { id: 'corner', part: 1, at: [50, 93, 53, 98], h: 5, ear: 6, land: [55.5, 95.5] },
];
/** the stiff button and the gate it opens */
export const BUTTON = { id: 'gate', x0: 77.5, z0: 65, x1: 81.5, z1: 69 };
export const GATE = { x0: 84, x1: 88, z0: 53.5, z1: 54.5, h: 6 };
/** A ruler over an eraser with a hole in it, just your size when you are small: its high end wants the cat, its low end throws whoever is light. */
export const RULER = { x: 72, z: 16.5, half: 5.5, high: 1, up: 1.66 };
/** The cat's own box: outside, wall height; a hand hole in the middle of each side, a flap hanging down outside. */
export const BOX = { x0: 26, z0: 24, x1: 40, z1: 38, h: 5, flap: 3.6 };
export const SIDES: { id: 'n' | 'e' | 's' | 'w'; dx: number; dz: number }[] = [{ id: 'n', dx: 0, dz: -1 }, { id: 'e', dx: 1, dz: 0 }, { id: 's', dx: 0, dz: 1 }, { id: 'w', dx: -1, dz: 0 }];

/** Where the cat goes round, part by part; and where it comes down when it changes over. */
export const ROUNDS: { from: [number, number, number]; way: [number, number][] }[] = [
  { from: [52, 77, 0], way: [[46, 81], [47, 62], [47, 68]] },
  { from: [74, 60, 1.6], way: [[74, 80], [74, 98], [58, 99], [46, 84], [61, 74], [61, 62], [74, 60], [92, 70], [92, 81]] },
  { from: [92, 34, 1.2], way: [[86, 30], [81, 20], [68, 24], [82, 38]] },
  { from: [33, 44, 0], way: [[33, 44], [47, 36], [48, 20], [33, 17], [18, 20], [18, 36]] },
];
/** the watch: their ground */
export const PEN = { x0: 65, z0: 20, x1: 97, z1: 42 };
export const FOES: [number, number][] = [[70, 24], [79, 26], [86, 22], [93, 34], [82, 32], [69, 40], [78, 39], [94, 39]];
export const END = { x: 12, z: 17 };
/** where the noise of growing carries (blocks), and that of a step */
export const EAR = { grow: 60, step: 10 };
