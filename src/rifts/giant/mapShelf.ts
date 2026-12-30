// The shelf, seen from the side: the plane sets you down at its west end; along
// the upper board to the east, down through a hole, and back along the lower
// one. The books behind are only to look at (duller), those in front are the
// way. Everything lies along z = LINE.

import { C } from './mapFloor';
import { FLOOR as F, M, rnd, T, type Room } from './room';

export const LINE = 9.5, UPPER = F + 30, LOWER = F + 16;
const B0 = 4, B1 = 11;
const DULL = [0x4d3a3a, 0x3b4654, 0x3f4f46, 0x4a3f52, 0x57493a, 0x46423c];

export function shelf(r: Room): void {
  const wood = { c: 0x8f6440 };
  // sides, back, boards (the two played ones have holes)
  r.box(34, F, 0, 36, F + 58, 12, T.GRAIN, { ...wood, up: true, air: true }).fill(34, F, 0, 36, F + 58, 12);
  r.box(124, F, 0, 126, F + 58, 12, T.GRAIN, { ...wood, up: true });
  r.box(36, F + 1, 0, 124, F + 58, 0.6, T.GRAIN, { c: 0x5d4230, air: true, skip: 'newtb' });
  const board = (y: number, x0: number, x1: number): void => { r.box(x0, y - 1, 0, x1, y, 12, T.GRAIN, wood); };
  board(F + 2, 36, 124); r.box(36, F, 11, 124, F + 1, 11.6, T.GRAIN, wood); board(F + 44, 36, 124); board(F + 58, 34, 126);
  board(UPPER, 36, 87); board(UPPER, 95, 119); board(UPPER, 122, 124);
  board(LOWER, 36, 94); board(LOWER, 106, 124);
  // splinters where a piece has broken out
  for (const [x, y, s] of [[87, UPPER, 1], [95, UPPER, -1], [94, LOWER, 1], [106, LOWER, -1]]) for (let i = 0; i < 5; i++) r.box(x + (s > 0 ? 0 : -0.5 - rnd(i, x) * 0.8), y - 0.8, 1 + i * 2.2, x + (s > 0 ? 0.5 + rnd(i, x) * 0.8 : 0), y - 0.2, 2.4 + i * 2.2, T.GRAIN, { c: 0xb98a5a, air: true });
  // the row behind, on every board
  for (const [y, room, a] of [[F + 2, 12, 0], [LOWER, 12, 1], [UPPER, 12, 2], [F + 44, 12, 3]]) {
    let x = 36.2;
    for (let k = a * 40; x < 123.5; k++) {
      const w = 1.4 + rnd(k, 90) * 1.9, h = room * (0.62 + rnd(k, 91) * 0.28), e = Math.min(123.8, x + w), hole = (y === UPPER && ((x > 86 && x < 95) || x > 117.6)) || (y === LOWER && x > 93 && x < 106);
      const front = a === 0 || a === 3, c = DULL[Math.floor(rnd(k, 92) * DULL.length)];
      if (rnd(k, 93) > 0.13 && !(hole && !front)) r.box(x, y, 0.6, e - 0.08, y + h, front ? 8 : 3.4, T.CLOTH, { c, air: true, print: M.SPINE, sign: k % 8, skip: 'nb' });
      x = e;
    }
  }
  upper(r); lower(r);
  // what stands on top of it all: a globe, a box, a model boat's hull
  r.ball(56, F + 65, 6, 5, T.PLAIN, { c: C.BLUE, air: true, print: M.PRINT, sign: 7 }).drum(56, 6, 3, F + 58, F + 60, T.GRAIN, { c: C.OAK, air: true }).box(74, F + 58, 2, 92, F + 66, 11, T.CARD, { c: 0xa07c50, air: true, print: M.PRINT, sign: 3 }).box(100, F + 58, 2, 114, F + 61, 9, T.GRAIN, { c: C.RED, air: true });
}

/** A book in the way, its top at `h`. */
const book = (r: Room, y: number, x0: number, x1: number, h: number, c: number, sign: number): void => { r.book(x0, y, B0, x1, h, B1, c, sign); };
/** A book lying down. */
const lie = (r: Room, y: number, x0: number, x1: number, h: number, c: number): void => { r.flat(x0, y, B0, x1, h, B1, c, 1); };

function upper(r: Room): void {
  const Y = UPPER;
  r.m.mark('camp:shelf', 44.5, Y, LINE, -Math.PI / 2);
  // steps of lying books, then a pile to the ceiling with a crack through it
  lie(r, Y, 49, 69, 1, C.SAGE); lie(r, Y + 1, 52, 67.5, 1, C.GOLD); lie(r, Y + 2, 55, 66, 1, C.RED);
  for (const [x, h, c, s] of [[56, 9, C.BLUE, 1], [58, 8, C.CREAM, 2], [60, 9, C.PLUM, 4], [62, 8.6, C.SAGE, 5]] as number[][]) r.book(x, Y + 4, B0, x + 2, h - 0.2, B1, c, s);
  r.box(55.6, Y + 3.98, B0 + 0.3, 64.4, Y + 4.3, B1 + 0.25, T.GRAIN, { c: C.OAK, air: true });
  for (const x of [55.6, 63.4]) r.box(x, Y + 3, B0, x + 0.6, Y + 4, B0 + 1.5, T.GRAIN, { c: C.OAK, air: true });
  // open ground: a fight
  for (const x of [71, 74, 82, 78, 84]) r.m.mark('foe:5', x, Y, LINE);
  r.m.mark('arena:5', 77, Y, LINE);
  // a thin tall book at the edge of the hole: push it, and it is a bridge
  r.tower('bridge', 86, Y, B0, 87, Y + 9, B1, ['e'], () => { r.box(86, Y, B0, 87, Y + 9, B1, T.CLOTH, { c: C.GOLD, air: true, print: M.PRINT, sign: 0 }); });
  r.m.mark('safe', 84, Y, LINE); r.m.mark('safe', 97, Y, LINE);
  // a tin that blows (a fan in it), and the wall of books it lifts you over
  r.box(101, Y, B0, 105, Y + 1, B1, T.TIN, { c: 0x7e8a92, print: M.PRINT, sign: 10 }).fill(101, Y, B0, 105, Y + 1, B1);
  r.wind('fan', 101, Y + 1, B0, 105, Y + 11, B1, [0.5, 6.5, 0]);
  book(r, Y, 105, 107, 7, C.RED, 0); book(r, Y, 107, 110, 8, C.BLUE, 3); book(r, Y, 110, 112, 7, C.CREAM, 6); book(r, Y, 112, 115, 4, C.SAGE, 7); book(r, Y, 115, 117, 2, C.PLUM, 1);
  r.m.mark('treasure', 108.5, Y + 8, LINE);
  r.m.mark('drop', 120.5, Y, LINE);
}

function lower(r: Room): void {
  const Y = LOWER;
  r.m.mark('safe', 116, Y, LINE); r.m.mark('safe', 108, Y, LINE);
  lie(r, Y, 111, 114, 1, C.GOLD);
  r.box(118, Y, B0, 123.5, Y + 1, B1, T.KNIT, { c: 0x9c4a44, print: M.QUILT }); // a cushion to drop onto
  // rails up to the break, and beyond it
  for (const [a, b] of [[106, 111], [90, 94]]) { for (const z of [6.5, 8.2]) r.box(a, Y, z, b, Y + 0.18, z + 0.3, T.TIN, { c: 0xaab0b6, air: true }); for (let x = a; x < b; x += 1.4) r.box(x, Y, 6, x + 0.5, Y + 0.1, 9.2, T.GRAIN, { c: C.OAK, air: true }); }
  r.m.mark('safe', 91, Y, LINE);
  // ground for a fight
  for (const x of [88, 84, 80, 75, 77]) r.m.mark('foe:6', x, Y, LINE);
  r.m.mark('arena:6', 82, Y, LINE);
  // here the books behind come down on whoever is slow (shelf.ts)
  r.m.mark('slam', 71, Y, LINE); r.m.mark('slam', 47.5, Y, LINE);
  r.m.mark('safe', 72.5, Y, LINE);
  // the last of it: a wall of books with a crack at the foot, the way out through a keyhole in the side of the shelf
  for (const [x, c, s] of [[38, C.RED, 2], [40, C.BLUE, 5], [42, C.GOLD, 0], [44, C.SAGE, 3]]) r.book(x, Y + 1, B0, x + 2, 10 + (x % 3), B1, c, s);
  r.box(37.4, Y + 0.98, B0 + 0.3, 46.6, Y + 1.3, B1 + 0.25, T.GRAIN, { c: C.OAK, air: true });
  r.hole(34, Y, 9, 36, Y + 1, 10);
  r.box(33.8, Y - 0.6, 8.4, 34.1, Y + 2.2, 10.6, T.TIN, { c: C.GOLD, air: true, print: M.PRINT, sign: 7 }).box(33.7, Y, 9, 34.2, Y + 1, 10, T.PLAIN, { c: 0x120c0a, air: true });
  r.box(36, Y, 9, 36.1, Y + 1, 10, T.PLAIN, { c: 0x120c0a, air: true });
}
