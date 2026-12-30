// The cat's corner, between the shelf and the foot of the bed; and, far out to
// the east where nobody comes, what it looks like inside the cat: three short
// ways through the works, each to one wheel.

import { C } from './mapFloor';
import { FLOOR as F, M, rnd, T, type Room } from './room';

/** the middle of the corner and how far it goes */
export const NEST = { x: 21.5, z: 29, r: 14 } as const;
/** where the shoeboxes stand: four places, blocks of 5 x 5 x 5 */
export const BOXES: [number, number][] = [[7, 18], [31, 15], [6, 38], [32, 38]];

export function nest(r: Room): void {
  r.drum(NEST.x, NEST.z, 16.5, F, F + 0.14, T.WEAVE, { c: 0x5a4a6e, air: true, print: M.PRINT, sign: 4 }, 28).drum(NEST.x, NEST.z, 9, F + 0.14, F + 0.2, T.WEAVE, { c: 0x7f5475, air: true, print: M.PRINT, sign: 2 }, 24);
  // its basket in the corner, a cushion in it, a ball of wool, a bowl
  r.box(2, F, 3, 19, F + 1, 13, T.WICKER, { c: 0xb98a4e }).box(3, F + 1, 4, 18, F + 2, 12, T.KNIT, { c: 0x9c4a44, print: M.QUILT });
  r.box(1.4, F, 2.4, 19.6, F + 4, 3.6, T.WICKER, { c: 0xa87a42 }).box(1.4, F, 3, 2.6, F + 4, 13.6, T.WICKER, { c: 0xa87a42 }).box(18.4, F, 3, 19.6, F + 3, 13.6, T.WICKER, { c: 0xa87a42 }).box(1.4, F, 12.4, 19.6, F + 2, 13.6, T.WICKER, { c: 0xa87a42 });
  r.fill(1, F, 2, 20, F + 2, 14);
  r.ball(24.5, F + 2, 5.5, 2.2, T.KNIT, { c: C.RED }).drum(31, 5, 2.6, F, F + 2, T.PLAIN, { c: C.BLUE, print: M.PRINT, sign: 10 }, 14);
  r.m.mark('camp:nest', 28.5, F, 11.5, Math.PI);
  r.m.mark('nest', NEST.x, F, NEST.z);
  // the quilt that slips down over the foot of the bed when the cat is out
  r.shutter('quilt', 5, F, 47, 34, F + 9, 48, [0, 9.4, 0], () => { r.box(4, F, 46.9, 35, F + 9.2, 47.9, T.KNIT, { c: 0xffffff, print: M.QUILT, air: true }); });
  r.box(20, F, 62, 34, F + 6, 66, T.CARD, { c: 0x7c623f }).box(12, F, 60, 20, F + 6, 66, T.CARD, { c: 0x8c6e4a }); // (no way through to the rug)
}

/** where the three ways lie, their floor and the line they are seen along */
export const IN = { x: [300, 360, 420], y: 60, z: 8, long: 38 } as const;

export function inside(r: Room): void {
  const Y = IN.y;
  IN.x.forEach((X, n) => {
    const iron = { c: 0x4a4650 }, brass = { c: 0x9c7434 };
    // ribs and plates behind, floor and ceiling
    r.box(X - 2, Y - 1, 0.5, X + IN.long, Y, 11, T.TIN, brass).box(X - 2, Y + 11, 1, X + IN.long, Y + 13, 11, T.TIN, iron);
    r.box(X - 2, Y, 0, X + IN.long, Y + 11, 1, T.TIN, { c: 0x57434a, air: true, skip: 'newtb' });
    r.box(X - 3, Y, 0.5, X - 2, Y + 11, 11, T.TIN, iron).box(X + IN.long, Y, 0.5, X + IN.long + 1, Y + 11, 11, T.TIN, iron);
    for (const [a, b] of [[X - 14, X - 3], [X + IN.long + 1, X + IN.long + 12]]) r.box(a, Y - 6, 0, b, Y + 13, 9.5, T.TIN, { c: 0x2a2730, air: true });
    r.box(X - 2, Y - 6, 3, X + IN.long, Y - 1, 10.5, T.TIN, { c: 0x33303a, air: true });
    // and on up and down, for an upright screen: plates and pipes in the dark
    r.box(X - 14, Y - 32, 2, X + IN.long + 12, Y - 6, 9.5, T.TIN, { c: 0x2a2730, air: true }).box(X - 14, Y + 13, 0, X + IN.long + 12, Y + 38, 9.5, T.TIN, { c: 0x2a2730, air: true });
    for (let i = 0; i < 6; i++) { const y = i < 3 ? Y - 8 - i * 4 : Y + 5 + i * 5, q = 0.5 + rnd(i, n + 7) * 0.5; r.rod('x', X - 14, y - q, 9.6 - q, X + IN.long + 12, y + q, 9.6 + q, T.TIN, { c: [0x5a3428, 0x5e4826, 0x3e4048][(i + n) % 3], air: true }, 6); }
    for (let i = 0; i < 7; i++) { const x = X + 1 + i * 5.6; r.box(x, Y, 1, x + 0.9, Y + 11, 2, T.TIN, { c: 0x7a5a30, air: true, up: true }); }
    for (let i = 0; i < 5; i++) r.rod('x', X - 2, Y + 8.4 - (i % 2) * 1.3, 1.6 + rnd(i, n) * 0.6, X + IN.long, Y + 9 - (i % 2) * 1.3, 2.2 + rnd(i, n) * 0.6, T.TIN, { c: i & 1 ? 0x8a4a34 : 0x9c7434, air: true }, 6);
    r.m.mark('in', X + 0.5, Y, IN.z);
    r.m.mark('cog', X + IN.long - 4, Y, IN.z);
    // a crack to creep through first: you come in small
    r.box(X + 3, Y + 1, 3, X + 7, Y + 11, 11, T.TIN, iron);
    if (n === 1) { // a wall, and steam to go over it
      r.box(X + 19, Y, 3, X + 22, Y + 6, 11, T.TIN, brass); r.wind('steam1', X + 14.5, Y, 4, X + 18.6, Y + 9, 11, [0.6, 6.5, 0]);
      r.box(X + 14.5, Y - 0.02, 4, X + 18.6, Y + 0.05, 11, T.TIN, { c: 0x2c2a2c, air: true, print: M.PRINT, sign: 10 });
    }
    if (n === 2) { // up, along, down again
      r.box(X + 13, Y, 3, X + 26, Y + 4, 11, T.TIN, brass); r.wind('steam2', X + 9, Y, 4, X + 12.8, Y + 7.5, 11, [0.6, 6.5, 0]);
      r.box(X + 9, Y - 0.02, 4, X + 12.8, Y + 0.05, 11, T.TIN, { c: 0x2c2a2c, air: true, print: M.PRINT, sign: 10 });
      r.box(X + 20, Y + 5, 3, X + 23, Y + 11, 11, T.TIN, iron);
    }
  });
}
