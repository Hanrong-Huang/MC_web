// The floor of the room: the hall outside the door, the yard of toy bricks just
// inside it, the rug with the cat on it, and everything that stands around.

import { WINDOW } from './light';
import { FLOOR as F, M, rnd, T, type Room } from './room';

/** the child's colours */
export const C = { RED: 0xb9503c, GOLD: 0xc99a3c, SAGE: 0x5f9272, BLUE: 0x416f9a, PLUM: 0x7f5475, CREAM: 0xdccba4, PINE: 0xb98a5a, OAK: 0x8a5a36, DARK: 0x4c3122, WHITE: 0xd8d6cf } as const;
const HUES = [C.RED, C.GOLD, C.SAGE, C.BLUE, C.PLUM, C.CREAM];
const hue = (k: number): number => HUES[Math.floor(rnd(k, 3) * HUES.length)];

/** A row of bricks from (x0, z0) to (x1, z1), `s` wide and `high` of them up. */
function wall(r: Room, x0: number, z0: number, x1: number, z1: number, s: number, high: number, seed: number): void {
  let k = seed;
  for (let j = 0; j < high; j++) for (let z = z0; z + s <= z1; z += s) for (let x = x0; x + s <= x1; x += s) {
    k++;
    const w = Math.floor(rnd(k, 9) * 36);
    r.brick(x, F + j * s, z, s, hue(k), w > 25 ? w - 26 + 32 : w, s, { yaw: (rnd(k, 5) - 0.5) * 0.05 });
  }
}
/** A book lying on four little blocks: one block of room under it. */
function hut(r: Room, x0: number, z0: number, x1: number, z1: number, c: number, sign: number): void {
  for (const x of [x0, x1 - 1]) for (const z of [z0, z1 - 1]) r.brick(x, F, z, 1, hue(x * 3 + z));
  r.flat(x0, F + 1, z0, x1, 2, z1, c, sign);
  r.m.mark('hide', (x0 + x1) / 2, F, (z0 + z1) / 2);
}

export function shell(r: Room): void {
  const Y = F + 64;
  // bare boards, and the ground that carries them
  r.box(0, F - 1, 0, 128, F, 104, T.BOARDS, { c: 0x8a6040, skip: 'nsewb' });
  r.fill(0, F - 1, 0, 128, F, 104);
  // walls: north, west, south beside the door, east round the window; a broad white skirting
  const P = 0x44607a, wallp = { c: P, print: M.STARS }, sk = { c: C.WHITE };
  r.box(-1, F, -1, 129, Y, 0, T.WALL, { ...wallp, skip: 'newtb' }).box(-1, F, 0, 0, Y, 104, T.WALL, { ...wallp, skip: 'nswtb' });
  r.box(0, F, 104, 54, Y, 108, T.WALL, { ...wallp, skip: 'sewtb' }).box(86, F, 104, 128, Y, 108, T.WALL, { ...wallp, skip: 'sewtb' }).box(54, F + 52, 104, 86, Y, 108, T.WALL, { ...wallp, skip: 'sewt' });
  const W = WINDOW;
  r.box(128, F, 0, 130, W.y0, 104, T.WALL, { ...wallp, skip: 'nsetb' }).box(128, W.y1, 0, 130, Y, 104, T.WALL, { ...wallp, skip: 'nsetb' });
  r.box(128, W.y0, 0, 130, W.y1, W.z0, T.WALL, { ...wallp, skip: 'nsetb' }).box(128, W.y0, W.z1, 130, W.y1, 104, T.WALL, { ...wallp, skip: 'nsetb' });
  r.box(0, F, 0, 128, F + 4, 1, T.PLAIN, sk).box(0, F, 0, 1, F + 4, 104, T.PLAIN, sk).box(127, F, 0, 128, F + 4, 104, T.PLAIN, sk);
  r.box(0, F, 103, 52, F + 4, 104, T.PLAIN, sk).box(88, F, 103, 128, F + 4, 104, T.PLAIN, sk);
  // ceiling with two beams
  r.box(0, Y, 0, 128, Y + 1, 104, T.PLAIN, { c: 0x9a9184, skip: 'nsewt', air: true });
  for (const x of [38, 86]) r.box(x, Y - 4, 0, x + 5, Y, 104, T.GRAIN, { c: C.OAK, air: true, skip: 'nst' });
  // the window: frame, a cross in it, a sill, curtains
  for (const z of [W.z0 - 1.5, (W.z0 + W.z1) / 2 - 0.9, W.z1 - 0.3]) r.box(126.8, W.y0 - 1, z, 128.6, W.y1 + 1, z + 1.8, T.PLAIN, { ...sk, air: true });
  for (const y of [W.y0 - 1.5, (W.y0 + W.y1) / 2 - 0.9, W.y1 - 0.3]) r.box(126.8, y, W.z0 - 1, 128.6, y + 1.8, W.z1 + 1, T.PLAIN, { ...sk, air: true });
  r.box(124, W.y0 - 3, W.z0 - 4, 128, W.y0 - 1.5, W.z1 + 4, T.PLAIN, { ...sk, air: true });
  r.rod('z', 123.5, W.y1 + 3, W.z0 - 12, 125, W.y1 + 4.5, W.z1 + 12, T.GRAIN, { c: C.OAK, air: true }, 8);
  for (const [a, b] of [[W.z0 - 11, W.z0 - 1], [W.z1 + 1, W.z1 + 11]]) for (let z = a, k = 0; z < b; z += 2, k++) r.box(124.4 + (k & 1) * 0.9, F + 20, z, 125.9 + (k & 1) * 0.9, W.y1 + 3.6, z + 2.1, T.KNIT, { c: k & 1 ? 0x7a4038 : 0x8c4a40, air: true, up: true });
  bed(r);
  // the south wall: a poster, hooks; the corner by the desk: a plant in its pot
  r.box(94, F + 26, 103.4, 118, F + 56, 104, T.PAPER, { c: 0x33506a, print: M.PRINT, sign: 9, air: true });
  r.drum(112, 98, 5, F, F + 11, T.PLAIN, { c: 0xa65a3c }, 12, 1.2);
  r.drum(112, 98, 5.4, F + 11, F + 11.2, T.CLOTH, { c: 0x3a2a20, air: true });
  for (let i = 0; i < 9; i++) { const u = i * 2.4, l = 9 + rnd(i, 7) * 8; r.box(112 + Math.cos(u) * 3.4 - 1.6, F + 12, 98 + Math.sin(u) * 3 - 0.25, 112 + Math.cos(u) * 3.4 + 1.6, F + 12 + l, 98 + Math.sin(u) * 3 + 0.25, T.CLOTH, { c: i & 1 ? 0x3f6b4a : 0x528a5c, air: true, yaw: -u + 1.57, rx: 0, rz: Math.cos(u) * -0.3 }); }
}

/** The bed along the west wall: a dark place under it, a quilt hanging over the side. */
function bed(r: Room): void {
  const z0 = 48, z1 = 104, X = 38;
  r.box(1, F, z0, 5, F + 26, z0 + 3, T.GRAIN, { c: C.PINE, up: true }).box(X - 4, F, z0, X, F + 16, z0 + 4, T.GRAIN, { c: C.PINE, up: true });
  r.box(5, F + 8, z0, X - 4, F + 18, z0 + 2, T.GRAIN, { c: C.PINE }).box(5, F + 6, z0 + 2, X - 1, F + 9, z1, T.GRAIN, { c: C.PINE });
  r.box(2, F + 9, z0 + 2, X - 1, F + 14, z1, T.CLOTH, { c: 0xcfc8bb }); // mattress
  r.box(1.6, F + 13.6, z0 + 16, X + 0.6, F + 15.4, z1, T.KNIT, { c: 0xffffff, print: M.QUILT, air: true }).fill(1, F + 14, z0 + 16, X, F + 15, z1, 861);
  r.box(X - 0.4, F + 7.5, z0 + 16, X + 0.6, F + 15.4, z1, T.KNIT, { c: 0xffffff, print: M.QUILT, air: true });
  r.box(5, F + 14, z0 + 4, 30, F + 18, z0 + 14, T.CLOTH, { c: 0xe4ddcf, yaw: 0.04 }); // pillow
  // drawers under the southern half: no way through there
  r.box(X - 7, F, 78, X - 0.5, F + 6, z1, T.GRAIN, { c: 0x9c7148 });
  for (const z of [82, 94]) r.drum(X - 0.2, z, 0, F + 3, F + 3, T.PLAIN, { c: C.GOLD, air: true }).ball(X - 0.1, F + 3.4, z + 2, 0.8, T.TIN, { c: C.GOLD, air: true });
  // under the northern half: boxes at the back, dust, a lost sock
  r.box(1, F, z0 + 2, 12, F + 6, 78, T.CARD, { c: 0x8c6e4a });
  r.box(12, F, z0 + 3, 20, F + 5, z0 + 12, T.CARD, { c: 0xa07c50, print: M.PRINT, sign: 3 });
  r.box(24, F, 68, 31, F + 1, 74, T.KNIT, { c: 0x5a7d8c, yaw: 0.3, air: true });
  r.box(X - 7, F, 76, X, F + 6, 78, T.GRAIN, { c: 0x9c7148 });
  r.m.mark('treasure', 16.5, F, 70.5);
}

/** Out in the hall, where it begins, and the door. */
export function hall(r: Room): void {
  const Y = F + 64, w = { c: 0x8a6f58, skip: 'tb' };
  r.box(44, F - 1, 104, 96, F, 152, T.BOARDS, { c: 0x7a5236, skip: 'nsewb' }).fill(44, F - 1, 104, 96, F, 152);
  r.box(43, F, 108, 44, Y, 152, T.WALL, { ...w, skip: 'nswtb' }).box(96, F, 108, 97, Y, 152, T.WALL, { ...w, skip: 'nsetb' }).box(44, F, 152, 96, Y, 153, T.WALL, { ...w, skip: 'sewtb' });
  r.box(44, F, 107.9, 54, Y, 108.1, T.WALL, { c: 0x8a6f58, air: true, skip: 'newtb' }).box(86, F, 107.9, 96, Y, 108.1, T.WALL, { c: 0x8a6f58, air: true, skip: 'newtb' }).box(54, F + 52, 107.9, 86, Y, 108.1, T.WALL, { c: 0x8a6f58, air: true, skip: 'newtb' });
  r.box(44, Y, 104, 96, Y + 1, 152, T.PLAIN, { c: 0x6e6256, air: true, skip: 'nsewt' });
  r.box(44, F, 150.8, 96, F + 4, 152, T.PLAIN, { c: C.WHITE }).box(44, F, 108, 45, F + 4, 152, T.PLAIN, { c: C.WHITE }).box(95, F, 108, 96, F + 4, 152, T.PLAIN, { c: C.WHITE });
  // the door: a block of light under it
  r.box(52, F, 103.4, 56, F + 54, 108.6, T.PLAIN, { c: C.WHITE, up: true }).box(84, F, 103.4, 88, F + 54, 108.6, T.PLAIN, { c: C.WHITE, up: true }).box(52, F + 50, 103.4, 88, F + 54, 108.6, T.PLAIN, { c: C.WHITE });
  r.box(56, F + 1, 104, 84, F + 50, 107, T.GRAIN, { c: 0x9a6a44, up: true });
  for (const [z0, z1] of [[107, 107.6], [103.5, 104]]) for (const [x0, x1] of [[59, 68.5], [71.5, 81]]) for (const [y0, y1] of [[5, 22], [27, 46]]) r.box(x0, F + y0, z0, x1, F + y1, z1, T.GRAIN, { c: 0x86583a, up: true, air: true });
  r.ball(80, F + 25, 109, 1.8, T.TIN, { c: C.GOLD, air: true }).ball(80, F + 25, 102.2, 1.8, T.TIN, { c: C.GOLD, air: true });
  // the mat, and what stands on it
  r.box(54, F, 110, 86, F + 0.25, 126, T.WEAVE, { c: 0x7c5f3e, print: M.PRINT, sign: 6, air: true });
  // slippers
  for (const [x, z, yaw] of [[49, 128, 0.06], [58, 131, -0.12]]) {
    r.box(x, F, z, x + 7, F + 1, z + 17, T.CLOTH, { c: 0x5a4634, yaw }).box(x + 0.3, F + 1, z, x + 6.7, F + 5, z + 7, T.KNIT, { c: 0x7c4a52, yaw }).box(x + 1, F + 1, z + 7, x + 6, F + 1.4, z + 16.6, T.WEAVE, { c: 0xc9b190, yaw, air: true });
    r.box(x + 0.3, F + 1, z + 15.5, x + 6.7, F + 3, z + 17, T.KNIT, { c: 0x7c4a52, yaw });
  }
  // a rubber boot, a walking stick, a dropped coin, a button
  r.box(86, F, 130, 93, F + 5, 142, T.PLAIN, { c: 0x3e6a78 }).drum(89.5, 138.5, 3.6, F + 5, F + 22, T.PLAIN, { c: 0x3e6a78 }).drum(89.5, 138.5, 3.9, F + 21, F + 23, T.PLAIN, { c: 0x2c4c58 }).box(85.6, F, 129.6, 93.4, F + 1, 142.4, T.PLAIN, { c: 0x2a2a30 });
  r.drum(79, 134, 2.2, F, F + 0.35, T.TIN, { c: C.GOLD, air: true, print: M.PRINT, sign: 4 }).drum(66, 119, 1.6, F, F + 0.45, T.PLAIN, { c: C.BLUE, air: true, print: M.PRINT, sign: 5 }, 10);
  r.drum(47, 114, 0.8, F, F + 30, T.GRAIN, { c: C.DARK }, 6);
  r.m.mark('start', 71.5, F, 145.5, 0);
  r.m.mark('gate', 71.5, F, 149.5);
}

/** Inside the door: a yard of bricks, a floor grille, and the wall to be flown over. */
export function yard(r: Room): void {
  wall(r, 53, 91, 56, 103, 3, 2, 10);
  wall(r, 86, 91, 89, 103, 3, 2, 40);
  wall(r, 53, 88, 71, 91, 3, 2, 60); wall(r, 74, 88, 89, 91, 3, 2, 80);
  r.box(70.6, F + 4, 87.6, 74.4, F + 6, 91.4, T.PLAIN, { c: C.BLUE, print: M.PRINT, sign: 10 }); // over the gate
  r.shutter('yard', 71, F, 89, 74, F + 4, 90, [0, 4, 0], () => { for (let i = 0; i < 4; i++) r.box(71, F + i, 89.2, 74, F + i + 0.94, 89.8, T.TIN, { c: 0x9aa0a6, air: true }); });
  r.pad('yard', 62, F, 95, 65, 98);
  // bits lying about
  r.drum(81, 96, 1.6, F, F + 1, T.PLAIN, { c: C.PLUM, print: M.PRINT, sign: 5 }, 10).brick(58, F, 101, 2, C.SAGE, 34, 2, { yaw: 0.3 }).brick(83, F, 100, 2, C.GOLD, 32);
  for (const [x, z] of [[60, 93.5], [82, 93.5], [78, 99], [67, 93]]) r.m.mark('foe:1', x, F, z);
  r.m.mark('arena:1', 71, F, 97);
  // the strip behind: a grille in the floor blows warm air, but something stands on it
  wall(r, 41, 88, 53, 91, 3, 2, 90); wall(r, 89, 88, 98, 91, 3, 2, 95);
  r.box(69, F - 0.02, 81, 76, F + 0.06, 87, T.TIN, { c: 0x3a3c44, air: true, print: M.PRINT, sign: 10, skip: 'b' });
  r.tower('grille', 70, F, 82, 75, F + 7, 86, ['w', 'e'], () => { r.box(70, F, 82, 75, F + 7, 86, T.PLAIN, { c: C.GOLD, print: M.SIGNS, sign: 6, air: true }); });
  r.wind('grille', 69.5, F, 81.5, 75.5, F + 12, 86.5, [0, 6.5, -0.4]);
  // the wall across the room
  wall(r, 38, 76, 98, 80, 4, 2, 120);
  for (const [x, s] of [[42, 4], [58, 4], [66, 3], [82, 4]]) r.brick(x, F + 8, 76.5, s, hue(x), 32 + (x % 12), s === 3 ? 3 : 4, { yaw: 0.1 });
  r.m.mark('treasure', 52.5, F + 8, 78.5);
  r.box(94, F + 8, 76, 98, F + 13, 80, T.CARD, { c: 0x9c7a50 }).box(38, F + 8, 76, 42, F + 11, 80, T.CARD, { c: 0x9c7a50 });
}

/** The rug. The cat's side to the south, a fort in the west, its other side to the north, a lane down to the heater. */
export function rug(r: Room): void {
  r.box(42, F, 29.5, 97, F + 0.12, 76, T.WEAVE, { c: 0xffffff, print: M.RUG, air: true, skip: 'b' });
  r.m.mark('camp:rug', 72.5, F, 73.5, 0);
  // the south: huts to hide under, towers to push
  hut(r, 67, 63, 75, 70, C.BLUE, 0);
  hut(r, 51, 60, 59, 68, C.RED, 1);
  hut(r, 44, 70, 50, 75, C.SAGE, 2);
  r.brick(79, F, 58, 4, C.PLUM, 35).brick(80, F, 66, 3, C.GOLD, 8).brick(63, F, 56, 3, C.CREAM, 37);
  r.tower('t1', 62, F, 65, 65, F + 9, 68, ['w', 'n', 's'], () => { for (let i = 0; i < 3; i++) r.brick(62, F + i * 3, 65, 3, [C.RED, C.CREAM, C.BLUE][i], [2, 0, 19][i], 3, { air: true, yaw: (i - 1) * 0.06 }); });
  r.tower('t2', 47, F, 57, 50, F + 9, 60, ['s', 'e', 'w'], () => { for (let i = 0; i < 3; i++) r.brick(47, F + i * 3, 57, 3, [C.GOLD, C.SAGE, C.PLUM][i], [32, 33, 34][i], 3, { air: true, yaw: (1 - i) * 0.05 }); });
  // the wall across: a pencil case, a row of bricks; one hole at the foot of the fort
  wall(r, 60, 50, 88, 54, 4, 2, 200);
  // the fort: big soft bricks, four high, crenels on top
  const fort = (x0: number, z0: number, x1: number, z1: number): void => { r.box(x0, F, z0, x1, F + 6, z1, T.CARD, { c: 0xb08a5a, print: M.PRINT, sign: 7 }); for (let x = x0; x < x1 - 1; x += 4) for (let z = z0; z < z1 - 1; z += 4) r.box(x, F + 6, z, x + 2, F + 8, z + 2, T.CARD, { c: 0xb08a5a }); };
  fort(42, 52, 50, 54); r.box(50, F + 1, 52, 51, F + 6, 54, T.CARD, { c: 0xb08a5a }); fort(51, 52, 60, 54); // (a hole at 50)
  r.box(49.8, F + 1, 51.8, 51.2, F + 1.3, 54.2, T.PLAIN, { c: C.RED, air: true });
  fort(58, 36, 60, 43); r.box(58, F + 1, 43, 60, F + 6, 44, T.CARD, { c: 0xb08a5a }); fort(58, 44, 60, 52); // (and one at 43)
  r.box(57.8, F + 1, 42.8, 60.2, F + 1.3, 44.2, T.PLAIN, { c: C.RED, air: true });
  fort(42, 34, 60, 36);
  for (const [x, z] of [[44, 38], [56, 38], [44, 50], [55, 49], [50, 37.5], [44, 44], [56, 46]]) r.m.mark('foe:2', x + 0.5, F, z + 0.5);
  r.m.mark('arena:2', 51, F, 44);
  r.box(47, F, 41, 50, F + 1, 44, T.PLAIN, { c: C.GOLD, print: M.PRINT, sign: 2 }).rod('z', 54, F, 39, 55, F + 1, 47, T.PLAIN, { c: C.BLUE });
  r.m.mark('hide', 50.5, F, 47.5); r.m.mark('hide', 62.5, F, 43.5);
  // the north side
  hut(r, 70, 40, 78, 47, C.PLUM, 9);
  hut(r, 80, 32, 86, 37, C.GOLD, 0);
  r.brick(64, F, 33, 4, C.BLUE, 38).brick(68, F, 33, 3, C.RED, 40);
  r.tower('t3', 64, F, 45, 67, F + 9, 48, ['n', 'e'], () => { for (let i = 0; i < 3; i++) r.brick(64, F + i * 3, 45, 3, [C.CREAM, C.RED, C.GOLD][i], [18, 14, 13][i], 3, { air: true, yaw: (i - 1) * 0.07 }); });
  // a row of books along the shelf's foot: the edge of this place
  let x = 42; for (let k = 0; x < 98; k++) { const w = 2 + Math.floor(rnd(k, 71) * 3); r.book(x, F, 26, Math.min(98, x + w), 8 + Math.floor(rnd(k, 72) * 3), 30, hue(k + 40), k % 8); x += w; }
  // the toy fence before the cat's corner
  for (let z = 12; z < 48; z += 4) r.box(40, F, z, 42, F + 7, z + 3, T.PLAIN, { c: z % 8 ? C.CREAM : C.SAGE, up: true });
  r.box(40.3, F + 2, 12, 41.7, F + 3.2, 48, T.PLAIN, { c: C.WHITE, air: true }).fill(40, F, 12, 42, F + 7, 48);
  r.box(40, F, 0, 42, F + 7, 12, T.CARD, { c: 0x9c7a50 });
  // the lane down the east side, and the tower that shuts it
  wall(r, 85, 54, 88, 76, 3, 2, 300); wall(r, 84, 46, 88, 50, 4, 2, 330);
  r.tower('lane', 90, F, 58, 94, F + 9, 61, ['n'], () => { r.brick(90, F, 58, 4, C.RED, 34, 3, { air: true }); r.shapes[r.shapes.length - 1].z1 = 61; r.brick(90, F + 3, 58, 4, C.CREAM, 35, 3, { air: true }); r.shapes[r.shapes.length - 1].z1 = 61; r.brick(90, F + 6, 58, 4, C.BLUE, 32, 3, { air: true }); r.shapes[r.shapes.length - 1].z1 = 61; });
  r.m.mark('hide', 92.5, F, 44.5);
  r.m.mark('lane', 92.5, F, 65.5);
  // under the desk: boxes, no way through
  r.box(98, F, 30, 126, F + 12, 60, T.CARD, { c: 0x84683f }).box(98, F + 12, 30, 104, F + 17, 44, T.CARD, { c: 0x9c7a50, print: M.PRINT, sign: 3 });
  r.box(98, F, 0, 128, F + 9, 30, T.CARD, { c: 0x9c7a50, print: M.PRINT, sign: 3 });
  // the heater
  r.box(88.6, F, 69, 96, F + 3, 75, T.TIN, { c: 0xa8a49a }).box(89.4, F + 3, 69.8, 95.2, F + 3.1, 74.2, T.TIN, { c: 0x2c2a2c, glow: 0.05, air: true });
  for (let i = 0; i < 6; i++) r.box(89.8 + i, F + 3.05, 70, 90.2 + i, F + 3.3, 74, T.PLAIN, { c: 0xff7a30, glow: 0.8, air: true });
  r.box(88.4, F, 65, 93, F + 1, 69, T.PLAIN, { c: C.GOLD, print: M.PRINT, sign: 6 }).box(88.4, F + 1, 67, 91.5, F + 2, 69, T.PLAIN, { c: C.SAGE, print: M.PRINT, sign: 2 });
  r.wind('heater', 89, F + 3, 69, 96, F + 22, 75, [0, 7, 0]);
}
