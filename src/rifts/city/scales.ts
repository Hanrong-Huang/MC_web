// Where the scales stand in the streets, and the loads that belong to them.

/** a place on a street: x, z, and which of the two */
export type At = [number, number, 1 | -1];
export interface RiddlePlan { id: string; /** the curtain */ z: number; x: number; w: number; /** you are in it from here */ from: number; scales: At[]; loads: At[]; /** loads it takes on one scale */ need?: number; /** not before this fight is won */ after?: number }

/** between the fights */
export const RIDDLES: RiddlePlan[] = [
  // a load up there, a scale right under it
  { id: 'under', z: 151.5, x: 48.5, w: 27, from: 166, scales: [[48.5, 158.5, 1]], loads: [[48.5, 158.5, -1]] },
  // a load down here, the scale up there, but not over it
  { id: 'shove', z: 114.5, x: 52.5, w: 27, from: 125.6, scales: [[54.5, 118.5, -1]], loads: [[50.5, 122.5, 1]] },
  // one for each street, and each on the wrong one
  { id: 'both', z: 17.6, x: 48.5, w: 39, from: 38, scales: [[45.5, 24.5, -1], [51.5, 24.5, 1]], loads: [[43.5, 31.5, 1], [53.5, 31.5, -1]] },
  // it takes two at once
  { id: 'pair', z: -132.4, x: 48.5, w: 40, from: -109, after: 4, need: 2, scales: [[48.5, -124.5, 1]], loads: [[44.5, -119.5, 1], [51.5, -119.5, -1]] },
];
/** loads that lie about: by the first gap, to be come upon, and in the squares, to be used */
export const STRAY: At[] = [[45.6, 341.8, 1], [51.4, 341.8, 1], [46.5, 293.6, 1], [42.5, 143.5, 1], [55.5, 135.5, -1], [51.5, 106.5, 1], [62.5, 98.5, -1], [42.5, 58.5, 1], [54.5, 65.5, -1], [43.5, 67.5, -1], [43.5, -205.5, 1], [53.5, -214.5, -1]];
