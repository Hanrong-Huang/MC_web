// Under both cities: where the weights hang. One way from south to north, a floor
// and a ceiling over it, and between them everything that isn't tied down. Here
// is where it all stands. No page, no three. (Rows of blocks; soles at LOW.)

import { LOW } from '../kit';

/** the middle of the way */
export const MX = 48.5;
/** Ground: from z to z (south to north), half width, and how high its soles are over the street. */
export const GROUND: [z0: number, z1: number, half: number, h: number][] = [
  [3, -15, 7, 0], [-24, -53, 9, 0], [-51, -58, 6, 7], [-67, -85, 6, 7], [-92, -137, 9, 0], [-142, -179, 9, 0], [-185, -190, 5, 5], [-197, -199, 5, 5], [-205, -270, 9, 0],
];
/** stairs down: the first step at z, from so high */
export const STAIRS: [z: number, h: number][] = [[-86, 7], [-200, 5]];

/** Something large that goes up when the city turns, and comes down when it turns back. */
export interface Weigh { id: string; x0: number; x1: number; z0: number; z1: number; /** rows tall */ tall: number; /** its lowest row when it is down, and when it is up */ lo: number; hi: number; gate?: boolean }
const plate = (id: string, z0: number, z1: number, lo: number, hi: number, half = 2): Weigh => ({ id, x0: 48 - half, x1: 48 + half, z0: Math.min(z0, z1), z1: Math.max(z0, z1), tall: 1, lo: LOW + lo, hi: LOW + hi });
const gate = (id: string, z: number, lo: number, hi: number): Weigh => ({ id, x0: 46, x1: 50, z0: z, z1: z, tall: 5, lo: LOW + lo, hi: LOW + hi, gate: true });
export const WEIGHTS: Weigh[] = [
  // the first gap; a lift; a gap up there; a door that rises
  plate('b1', -16, -19, -1, 9), plate('b2', -20, -23, -1, 11), plate('lift', -46, -50, -1, 6), plate('t1', -59, -62, 6, 13), plate('t2', -63, -66, 6, 14), gate('g0', -75, 7, 12),
  // over the ditch
  plate('ditch', -138, -141, -1, 10, 3),
  // the shutters: up, down, a floor that takes you to the third, and a bridge that is only there above
  gate('g1', -170, 0, 5), gate('g2', -177, -5, 0), plate('floor', -180, -184, -1, 4), gate('g3', -186, 5, 10), plate('over', -191, -196, -3, 4), gate('g4', -198, 0, 5),
];
/** the shut walls the gates are let into: where, from what height the opening goes, how wide the wall */
export const WALLS: [z: number, h: number, half: number][] = [[-75, 7, 6], [-170, 0, 9], [-177, 0, 9], [-186, 5, 5], [-198, 5, 5]];

/** what lies about, heavy and loose: x, z, and the height it lies at */
export const STONES: [x: number, z: number, h?: number][] = [
  [44.5, -9.5], [53, -7.5], [44.5, -34.5], [52.5, -41.5],
  [45, -103.5], [52, -106.5], [44.5, -115.5], [52, -118.5],
  [44.5, -131.5], [52.5, -130.5],
  [44.5, -213.5], [52.5, -217.5], [48.5, -225.5], [44.5, -232.5], [52.5, -236.5],
];
/** the scales on the ceiling, and the curtain they hold shut */
export const SCALES: [x: number, z: number][] = [[45.5, -147.5], [51.5, -147.5]];
export const SCALE_WALL = -157;

export type Who = 'imp' | 'bearer' | 'guard' | 'house';
export interface Bout { part: number; z0: number; z1: number; waves: [Who, number][][] }
export const BOUTS: Bout[] = [
  { part: 0, z0: -52, z1: -25, waves: [[['imp', 4]], [['imp', 4], ['bearer', 1]]] },
  { part: 1, z0: -126, z1: -95, waves: [[['guard', 1]], [['guard', 2], ['imp', 3]]] },
  { part: 2, z0: -243, z1: -207, waves: [[['guard', 1], ['bearer', 2], ['imp', 2]], [['house', 1], ['imp', 2]]] },
];
export const CAMPS: [name: string, z: number, h: number][] = [['start', -2.5, 0], ['camp:stones', -93.5, 0], ['camp:shutters', -163.5, 0], ['camp:court', -250.5, 0]];
/** the last place: round, open all about */
export const COURT = { x: MX, z: -284.5, r: 15 };
