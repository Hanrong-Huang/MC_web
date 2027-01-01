// The desk, seen from above: where the warm air sets you down, a corner with
// pencils to get under, the field of the toys with a keyboard let into it, and
// the paper plane on its pile of books.

import { LAMP } from './light';
import { C } from './mapFloor';
import { FLOOR as F, M, rnd, T, type Room } from './room';

/** the desk's top */
export const DESK = F + 20;
/** the keyboard: a key is KEY blocks wide; its corner, columns (along x, away from you) and rows (along z) */
export const KEYS = { x: 105, z: 43, cols: 4, rows: 8, size: 3 } as const;
/** where the plane waits, and where it lands */
export const PLANE = { x: 103.5, y: DESK + 2, z: 38.5 }, LANDING = { x: 41, y: F + 30, z: 9.5 };

export function desk(r: Room): void {
  const D = DESK, oak = { c: 0x96623c };
  // the top, round the keyboard (which is let into it)
  const kx1 = KEYS.x + KEYS.cols * KEYS.size, kz1 = KEYS.z + KEYS.rows * KEYS.size;
  r.fill(96, D - 2, 36, 127, D, 92);
  const top = (x0: number, z0: number, x1: number, z1: number): void => { r.box(x0, D - 2, z0, x1, D, z1, T.GRAIN, { ...oak, air: true, up: true }); };
  top(96, 36, 127, KEYS.z - 1); top(96, kz1 + 1, 127, 92); top(96, KEYS.z - 1, KEYS.x - 1, kz1 + 1); top(kx1 + 1, KEYS.z - 1, 127, kz1 + 1);
  r.box(KEYS.x - 1, D - 2, KEYS.z - 1, kx1 + 1, D - 0.5, kz1 + 1, T.PLAIN, { c: 0x3b3f4a, air: true });
  // the chest of drawers it stands on; one drawer is open
  r.box(98, F, 62, 126, D - 2, 92, T.GRAIN, { c: C.OAK });
  for (const [y0, y1, z0, z1, out] of [[1, 6, 63.5, 76, 0.4], [1, 6, 78, 91, 0.4], [7.5, 12.5, 63.5, 76, 0.4], [13.5, 17.5, 63.5, 76, 0.4], [13.5, 17.5, 78, 91, 0.4]]) { r.box(98 - out, F + y0, z0, 98.2, F + y1, z1, T.GRAIN, { c: 0xa87048, air: true }); r.ball(97.2, F + (y0 + y1) / 2, (z0 + z1) / 2, 0.9, T.TIN, { c: C.GOLD, air: true }); }
  r.box(90, F + 7, 77, 98, F + 8, 90, T.GRAIN, { c: 0xa87048 }).box(89.4, F + 7, 77, 90, F + 12, 90, T.GRAIN, { c: 0xa87048, air: true }).fill(90, F + 8, 77, 91, F + 11, 90).box(90, F + 8, 77, 98, F + 11, 77.6, T.GRAIN, { c: 0xa87048, air: true }).box(90, F + 8, 89.4, 98, F + 11, 90, T.GRAIN, { c: 0xa87048, air: true }).fill(90, F + 8, 89, 98, F + 11, 90);
  r.drum(94, 83, 1.5, F + 8, F + 8.4, T.PLAIN, { c: C.RED, air: true, print: M.PRINT, sign: 5 }, 10).brick(95, F + 8, 87, 2, C.SAGE, 33).brick(94, F + 8, 88, 1, C.GOLD, 5); // (steps: who fell in gets out again)
  r.m.mark('treasure', 95.5, F + 8, 81.5);
  // the far edge: the sill, a row of schoolbooks
  let z = 36; for (let k = 0; z < 92; k++) { const w = 2 + Math.floor(rnd(k, 81) * 2.4), e = Math.min(92, z + w), h = 7 + Math.floor(rnd(k, 82) * 4), c = [C.RED, C.BLUE, C.SAGE, C.PLUM, C.GOLD][k % 5]; if (z < 44) { z = 44; continue; } r.fill(124, D, z, 127, D + h, e, 862).box(124, D, z, 124.35, D + h, e, T.CLOTH, { c, air: true, print: M.SPINE, sign: k % 8 }).box(124.35, D, z, 127, D + h, z + 0.35, T.CLOTH, { c, air: true }).box(124.35, D, e - 0.35, 127, D + h, e, T.CLOTH, { c, air: true }).box(124.35, D, z + 0.35, 127, D + h - 0.3, e - 0.35, T.PAGES, { c: 0xe9dcc0, air: true }); z = e; }
  // the near edge: a ruler set up on its side, open where the warm air comes
  r.box(96, D, 36, 97, D + 2, 68, T.GRAIN, { c: C.GOLD }).box(96, D, 76, 97, D + 2, 92, T.GRAIN, { c: C.GOLD });
  for (let i = 0; i < 56; i++) if (i < 32 || i > 39) r.box(95.95, D + (i % 5 ? 1.4 : 0.9), 36.4 + i, 97.05, D + 2.03, 36.6 + i, T.PLAIN, { c: C.DARK, air: true });
  // both ends
  r.box(96, D, 91, 127, D + 3, 93, T.GRAIN, { c: C.PINE }).box(107, D, 35, 127, D + 3, 37, T.GRAIN, { c: C.PINE });
  r.m.mark('camp:desk', 101.5, D, 72.5, -Math.PI / 2);

  // the corner to the south: pencils lie across it, with a crack to get under
  const pencil = (x0: number, x1: number, z0: number, c: number): void => { r.rod('x', x0, D, z0, x1, D + 2, z0 + 2, T.PLAIN, { c }); };
  pencil(97, 107, 78, C.RED); pencil(110, 124, 78, C.BLUE);
  r.box(107, D + 1, 77.5, 110, D + 3, 80.5, T.PLAIN, { c: 0xd8a0a0, print: M.PRINT, sign: 10 }); // an eraser over the crack
  r.box(99, D, 82, 112, D + 0.12, 90.5, T.PAPER, { c: 0xe6e0d0, air: true, print: M.PRINT, sign: 8, yaw: 0.06 });
  r.drum(120, 86, 2.6, D, D + 4, T.TIN, { c: 0x2b3a52 }, 10).drum(120, 86, 1.6, D + 4, D + 5.4, T.TIN, { c: C.DARK }, 10);
  r.brick(98, D, 89, 2, C.SAGE, 11).brick(115, D, 82, 2, C.PLUM, 34);
  // a stiff button: it wants a fall. And a cup of tea, steaming, to get up there with
  r.pad('desk', 104, D, 84.5, 107.4, 88, C.PLUM, true);
  r.drum(100.5, 86, 1.7, D, D + 1, T.PLAIN, { c: C.CREAM, print: M.PRINT, sign: 10 }, 14).drum(100.5, 86, 1.4, D + 1, D + 1.06, T.PLAIN, { c: 0x7a4a28, glow: 0.12, air: true }, 14);
  r.wind('tea', 98.6, D + 0.4, 84, 103, D + 8.5, 88, [1.1, 6.5, 0]);
  for (const [x, zz] of [[100, 82.5], [112, 89], [117.5, 81.5], [122, 90], [113, 83]]) r.m.mark('foe:3', x, D, zz);
  r.m.mark('arena:3', 109, D, 85);
  // the wall before the field: books lying down, a gate in the middle
  r.flat(97, D, 67, 108, 3, 70, C.BLUE, 1).flat(112, D, 67, 124, 3, 70, C.RED, 0).box(107.6, D + 3, 66.6, 112.4, D + 4, 70.4, T.GRAIN, { c: C.PINE });
  r.shutter('desk', 108, D, 68, 112, D + 3, 69, [0, -3.2, 0], () => { r.box(108, D, 68.1, 112, D + 3, 68.9, T.TIN, { c: 0x9aa0a6, air: true, print: M.PRINT, sign: 10 }); });

  // the field
  for (const [x, zz] of [[99, 44.5], [122, 46], [99, 64.5], [122, 64.5], [111, 43.5], [111, 65], [99, 55], [123, 55]]) r.m.mark('foe:4', x, D, zz);
  r.m.mark('arena:4', 110.5, D, 55);
  r.brick(97, D, 42, 2, C.RED, 5).brick(121.5, D, 60, 2, C.GOLD, 39).drum(99.5, 60, 1, D, D + 2, T.PLAIN, { c: C.SAGE }, 10);
  // its north wall, and the gate to the plane
  r.flat(107, D, 39, 124, 3, 42, C.PLUM, 9).box(97, D, 41, 101, D + 3, 42, T.GRAIN, { c: C.PINE }).box(106, D, 39, 107, D + 3, 42, T.GRAIN, { c: C.PINE });
  r.shutter('plane', 101, D, 41, 106, D + 3, 42, [0, -3.2, 0], () => { r.box(101, D, 41.1, 106, D + 3, 41.9, T.TIN, { c: 0x9aa0a6, air: true, print: M.PRINT, sign: 10 }); });
  // the pile the plane stands on
  r.box(101, D, 37, 106, D + 1, 41, T.CLOTH, { c: C.SAGE }).flat(102, D + 1, 37, 106, 1, 40, C.RED, 2);
  // the lamp: a foot, an arm; its shade is in scene.ts
  r.drum(LAMP[0] + 4, LAMP[2] - 2, 3, D, D + 1, T.TIN, { c: 0x5f6b66 }, 14).box(LAMP[0] + 3.5, D + 1, LAMP[2] - 2.5, LAMP[0] + 4.5, LAMP[1] + 6, LAMP[2] - 1.5, T.TIN, { c: 0x5f6b66 }).box(LAMP[0] - 0.4, LAMP[1] + 5, LAMP[2] - 2.4, LAMP[0] + 4.5, LAMP[1] + 5.8, LAMP[2] + 0.4, T.TIN, { c: 0x5f6b66, air: true });
}
