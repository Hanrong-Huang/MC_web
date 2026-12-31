// The giant's room on the morning after: the door stands open, the boxes are
// gone from under the bed, the window is up and three flowerpots stand on the
// ledge outside. Up on the shelf, under the ceiling, somebody kept a village of
// boxes; and a mouse lived in the wall. Worker-safe, like map.ts. What the
// furniture is made of cannot be dug; the toys that lie about can.

import { B } from '../../engine/Blocks';
import type { RiftMap } from '../build';
import { bed, rnd as noise, shard } from '../home/make';
import { WINDOW } from './light';
import { C } from './mapFloor';
import { FLOOR as F, M, newRoom, rnd, roomOf, T, type Room, type Shape } from './room';
import { TOY } from './toys';
import { riftMapOf } from './base';

const HUES = [TOY.RED, TOY.GOLD, TOY.SAGE, TOY.BLUE, TOY.PLUM, TOY.CREAM];
const hue = (k: number): number => HUES[Math.floor(rnd(k, 5) * 6)];
/** the wall the mouse lives behind (west), and the ledge before the window */
export const DEN = { x0: -20, x1: -1, z0: 54, z1: 74 };
export const LEDGE = { x0: 129, x1: 156, z0: 30, z1: 98, y: 62 };
/** the pots: middle, half width, rim */
export const POTS: [number, number, number, number][] = [[143, 42, 7.5, F + 33], [145, 64, 8.5, F + 35], [142, 86, 7.5, F + 32]];
const TOP = F + 58;
/** where the run's walls are open now (x0, z0, x1, z1) */
const OPEN: [number, number, number, number][] = [[68, 75, 78, 81], [70, 49, 79, 55], [57, 44.1, 61, 51], [84, 87, 90, 92], [41, 25, 47, 31], [66, 25, 74, 31]];

export function homeGiant(m: RiftMap): void {
  const old = roomOf(riftMapOf()), r = newRoom(m);
  // everything that stood in there, but for the door, what was stacked under the bed, and the west wall (it gets a hole)
  const gone = (s: Shape): boolean => {
    if (s.x0 > 200) return true; // (nobody gets into the cat again)
    const cx = (s.x0 + s.x1) / 2, cy = (s.y0 + s.y1) / 2, cz = (s.z0 + s.z1) / 2;
    if (s.x0 >= 56 && s.x1 <= 84.1 && cz > 102 && cz < 111 && s.y0 > F && s.y1 < F + 51) return true; // the door
    if (cx > 85 && cx < 94 && cz > 129 && cz < 143) return true; // a boot behind it
    if (s.t === T.CARD && cx < 36 && cz > 48 && cz < 80 && cy < F + 7) return true; // boxes under the bed
    if (s.x1 <= 1 && s.z1 - s.z0 > 90 && s.y0 === F) return true; // the wall and its skirting
    return s.x0 > 124.9 && s.x1 < 129 && s.y0 > F + 19.9 && s.y1 < F + 32 && s.z0 > 43 && s.z1 < 93 && s.t !== T.GRAIN; // the schoolbooks before the window
  };
  // and the walls of bricks have openings a grown one walks through: whatever stood there is dropped and its place cleared
  const holes: Shape[] = [];
  const opened = (s: Shape): boolean => s.y1 < F + 20 && s.y0 >= F && s.y1 > F + 0.5 && OPEN.some(([x0, z0, x1, z1]) => (s.x0 + s.x1) / 2 > x0 && (s.x0 + s.x1) / 2 < x1 && (s.z0 + s.z1) / 2 > z0 && (s.z0 + s.z1) / 2 < z1);
  for (const s of old.shapes) if (!gone(s)) { if (opened(s)) holes.push(s); else r.shapes.push(s); }
  for (const s of holes) r.hole(s.x0, F, s.z0, s.x1, s.y1, s.z1);
  r.winds.push(...old.winds.filter((w) => w.id !== 'grille' && !w.id.startsWith('steam')));
  // nothing is shut any more, and no tower waits to be pushed
  for (const s of old.shutters) r.hole(s.x0, s.y0, s.z0, s.x1, s.y1, s.z1);
  for (const t of old.towers) r.hole(t.x0, t.y0, t.z0, t.x1, t.y1, t.z1);
  r.hole(56, F + 1, 104, 84, F + 50, 107).hole(86, F, 130, 93, F + 23, 142);
  r.box(84.2, F + 1, 108, 86.6, F + 49.6, 135.6, T.GRAIN, { c: 0x9a6a44, up: true });
  for (const [z0, z1] of [[111, 120], [123, 132]]) for (const [y0, y1] of [[5, 22], [27, 46]]) r.box(83.9, F + y0, z0, 84.2, F + y1, z1, T.GRAIN, { c: 0x86583a, up: true, air: true });
  r.ball(82.4, F + 25, 131.4, 1.8, T.TIN, { c: C.GOLD, air: true });
  // the tall book over the hole in the shelf lies there for good
  r.box(86, F + 29, 4, 96, F + 30, 11, T.CLOTH, { c: C.GOLD, print: M.PRINT, sign: 0 });
  for (const k of [...m.chunks.keys()]) if (parseInt(k) > 11) m.chunks.delete(k);
  under(r); den(r); window_(r); attic(r); toys(r);
  m.marks.delete('gate'); // (the light at home draws itself)
  m.mark('again', 60.5, F, 141.5);
}

/** Under the bed: room to walk about, and everything that ever rolled there. */
function under(r: Room): void {
  const m = r.m;
  r.hole(1, F, 50, 31, F + 6, 78).hole(5, F, 47, 34, F + 6, 50);
  r.box(1, F, 48, 5, F + 26, 51, T.GRAIN, { c: C.PINE, up: true });
  // a marble, a pencil stub, a comb, a thimble, a lost sock, a card house
  r.ball(24, F + 2, 58, 2, T.PLAIN, { c: 0x4f8fb0, print: M.PRINT, sign: 4 }).ball(20.6, F + 1.2, 60.4, 1.2, T.PLAIN, { c: 0xc05a3c });
  r.rod('x', 9, F, 72.6, 19, F + 2, 74.6, T.PLAIN, { c: C.SAGE }).drum(28, 73, 1.8, F, F + 3, T.TIN, { c: 0xb4b9be }, 12, 0.8);
  r.box(6, F, 52, 15, F + 3, 57, T.KNIT, { c: 0x5a7d8c, yaw: 0.15 }).box(12, F, 56, 16, F + 2, 60, T.KNIT, { c: 0x5a7d8c });
  for (let i = 0; i < 9; i++) r.box(17 + i * 0.9, F, 66, 17.5 + i * 0.9, F + 2, 69, T.TIN, { c: 0x8a5a78 }); r.box(16.8, F, 65, 25.4, F + 2, 66.2, T.TIN, { c: 0x8a5a78 });
  r.drum(9, 64, 1.9, F, F + 0.4, T.TIN, { c: C.GOLD, air: true, print: M.PRINT, sign: 4 }).drum(26, 53, 1.5, F, F + 0.4, T.PLAIN, { c: C.RED, air: true, print: M.PRINT, sign: 5 }, 10);
  for (let i = 0; i < 7; i++) { const x = 3 + rnd(i, 1) * 26, z = 51 + rnd(i, 2) * 25; r.ball(x, F + 0.7, z, 0.8 + rnd(i, 3) * 0.5, T.KNIT, { c: 0x6a6670, air: true }); }
  for (const [x, z] of [[12, 62.5], [27, 63], [22, 74.5], [5, 69], [16, 51.5]]) m.mark('foe', x, F, z);
  shard(m, 3, 29.5, F, 70.5);
  m.mark('deep', 8, F, 61); // where the one box stood that stayed (night/)
  m.put(3, F, 75, B.CHEST); m.mark('chest:giant:bed', 3, F, 75);
}

/** Behind the skirting: the mouse's home, and beyond it a wall that sounds hollow. */
function den(r: Room): void {
  const m = r.m, { x0, x1, z0, z1 } = DEN, Y = F + 64, hz0 = 62, hz1 = 65, H = F + 4, P = { c: 0x44607a, print: M.STARS, skip: 'nswtb' }, sk = { c: C.WHITE };
  // the wall again, with a hole at its foot
  r.box(-1, F, 0, 0, Y, hz0, T.WALL, P).box(-1, F, hz1, 0, Y, 104, T.WALL, P).box(-1, H, hz0, 0, Y, hz1, T.WALL, P);
  r.box(0, F, 0, 1, F + 4, hz0, T.PLAIN, sk).box(0, F, hz1, 1, F + 4, 104, T.PLAIN, sk);
  r.hole(-1, F, hz0, 1, H, hz1);
  r.box(-1.2, F, hz0 - 0.3, 1.2, H, hz0, T.GRAIN, { c: C.OAK, air: true, up: true }).box(-1.2, F, hz1, 1.2, H, hz1 + 0.3, T.GRAIN, { c: C.OAK, air: true, up: true }).box(-1.2, H, hz0 - 0.3, 1.2, H + 0.4, hz1 + 0.3, T.GRAIN, { c: C.OAK, air: true });
  // floor of matches, walls of card, a page for a ceiling
  r.box(x0, F - 1, z0, x1, F, z1, T.BOARDS, { c: 0xa87a4e, skip: 'nsewb' }).box(x0, F + 9, z0, x1, F + 10, z1, T.PAPER, { c: 0xe2d8c0, skip: 'nsewt' });
  r.box(x0 - 1, F, z0, x0, F + 9, z1, T.CARD, { c: 0xb08a5a, skip: 'nswtb' }).box(x0, F, z0 - 1, x1, F + 9, z0, T.CARD, { c: 0xa87e50, skip: 'newtb' });
  r.box(x0, F, z1, -15, F + 9, z1 + 1, T.CARD, { c: 0xa87e50, skip: 'sewtb' }).box(-11, F, z1, x1, F + 9, z1 + 1, T.CARD, { c: 0xa87e50, skip: 'sewtb' }).box(-15, F + 4, z1, -11, F + 9, z1 + 1, T.CARD, { c: 0xa87e50, skip: 'sewtb' });
  // the wall's other side, inside
  r.box(-2, F, z0, -1, F + 9, hz0, T.CARD, { c: 0xb08a5a, skip: 'nsetb' }).box(-2, F, hz1, -1, F + 9, z1, T.CARD, { c: 0xb08a5a, skip: 'nsetb' }).box(-2, H, hz0, -1, F + 9, hz1, T.CARD, { c: 0xb08a5a, skip: 'nsetb' });
  // a matchbox bed, a spool for a table, a thimble by it, stamps on the wall, a button clock
  r.box(-19.5, F, 55, -13, F + 1, 59.4, T.CARD, { c: 0x416f9a }).box(-19.2, F + 1, 55.4, -13.4, F + 1.5, 59, T.KNIT, { c: 0xffffff, print: M.QUILT, air: true }).box(-19.2, F + 1.4, 55.8, -17.4, F + 2, 58.6, T.CLOTH, { c: 0xe4ddcf, air: true });
  r.drum(-7, 59, 1.7, F, F + 0.5, T.GRAIN, { c: C.PINE }, 14).drum(-7, 59, 1.1, F, F + 1.6, T.KNIT, { c: C.RED, air: true }, 12).drum(-7, 59, 1.9, F + 1.6, F + 2, T.GRAIN, { c: C.PINE, air: true }, 14).fill(-8, F, 58, -6, F + 2, 60);
  r.drum(-11, 57, 0.8, F, F + 1, T.TIN, { c: 0xb4b9be }, 12, 0.9);
  for (const [z, s, c] of [[57, 9, 0xb9503c], [68.5, 3, 0x5f9272]] as const) r.box(x0, F + 3, z, x0 + 0.15, F + 6.4, z + 2.8, T.PAPER, { c, print: M.PRINT, sign: s, air: true });
  r.drum(-10, z0 + 0.2, 0, F + 5, F + 5, T.PLAIN, { c: C.GOLD, air: true }).box(-11.4, F + 4, z0, -8.6, F + 6.8, z0 + 0.2, T.PLAIN, { c: C.GOLD, print: M.PRINT, sign: 5, air: true });
  bed(m, -4, F, 72, 1); m.put(-19, F, 72, B.CHEST); m.put(-19, F, 73, B.CHEST);
  for (const [x, z] of [[-18, 65], [-4, 56]]) { m.put(x, F, z, TOY.CREAM); m.put(x, F + 1, z, TOY.NIGHT); }
  m.put(-10, F + 8, 64, TOY.NIGHT);
  // the hollow behind: its door is the mouse's best plank
  r.box(-21, F - 1, z1, -5, F, 92, T.BOARDS, { c: 0x7a5236, skip: 'nsewb' }).box(-21, F + 7, z1 + 1, -5, F + 8, 92, T.CARD, { c: 0x7c623f, skip: 'nsewt' });
  r.box(-22, F, z1 + 1, -21, F + 7, 92, T.CARD, { c: 0x8c6e4a, skip: 'nswtb' }).box(-5, F, z1 + 1, -4, F + 7, 92, T.CARD, { c: 0x8c6e4a, skip: 'nsetb' }).box(-21, F, 91, -5, F + 7, 92, T.CARD, { c: 0x8c6e4a, skip: 'sewtb' });
  for (let x = -15; x < -11; x++) for (let y = F; y < F + 4; y++) { m.put(x, y, z1, TOY.PLUM); m.mark('paw', x, y, z1); }
  m.put(-13, F, 89, B.CHEST); m.mark('chest:giant:vault', -13, F, 89);
  for (const x of [-19, -8]) { m.put(x, F, 89, TOY.GOLD); m.put(x, F + 1, 89, TOY.NIGHT); }
  for (let i = 0; i < 8; i++) r.drum(-18 + rnd(i, 21) * 11, 79 + rnd(i, 22) * 7, 1.1, F, F + 0.35 + (i % 3) * 0.3, T.TIN, { c: C.GOLD, air: true, print: M.PRINT, sign: 4 }, 12);
}

/** The window is up: over the sill and out, to three pots and the morning. */
function window_(r: Room): void {
  const m = r.m, W = WINDOW, { x0, x1, z0, z1, y } = LEDGE, D = F + 20;
  r.hole(124, D, 44, 127, D + 12, 92);
  r.fill(124, D, W.z0 - 4, 128, D + 1, W.z1 + 4).box(121, D, 40, 124, D + 1, 44, T.CLOTH, { c: C.BLUE }); // a book for a step, then the sill
  // up over the frame's foot in steps, and one down outside
  for (const [x, h, w] of [[126, 2, 1], [127, 3, 1], [130, 3, 1]]) r.box(x, D + 1, W.z0, x + w, D + h, W.z1, T.PLAIN, { c: C.WHITE });
  // out there: a broad ledge of boards on brackets, a rail of twigs, the wall of the house
  r.box(x0 + 1, y - 2, z0, x1, y, z1, T.GRAIN, { c: 0xa98a68 });
  for (const z of [36, 64, 92]) r.box(131, y - 14, z - 1, 134, y - 2, z + 1, T.GRAIN, { c: C.OAK }).box(131, y - 5, z - 1, x1 - 3, y - 2, z + 1, T.GRAIN, { c: C.OAK });
  for (let z = z0; z < z1; z += 6) r.box(x1 - 1, y, z, x1, y + 3, z + 1, T.GRAIN, { c: 0x8f6440, up: true });
  r.box(x1 - 1, y + 2, z0, x1, y + 3, z1, T.GRAIN, { c: 0x8f6440 });
  r.box(130, 0, -60, 131, y - 2, 170, T.BOARDS, { c: 0xb7a58c, skip: 'wt' }).box(130, W.y1, -60, 131, 150, 170, T.BOARDS, { c: 0xb7a58c, skip: 'wt' }).box(130, y - 2, -60, 131, W.y1, W.z0, T.BOARDS, { c: 0xb7a58c, skip: 'wt' }).box(130, y - 2, W.z1, 131, W.y1, 170, T.BOARDS, { c: 0xb7a58c, skip: 'wt' });
  for (const [a, b, o] of [[W.z0 - 18, W.z0 - 1, 0], [W.z1 + 1, W.z1 + 18, 1]]) { r.box(131, W.y0 - 2, a, 132.4, W.y1 + 2, b, T.GRAIN, { c: 0x4f7a5e, up: true }); for (let i = 0; i < 9; i++) r.box(132.3, W.y0 + i * 3.8, a + 2, 132.9, W.y0 + 2.4 + i * 3.8, b - 2, T.GRAIN, { c: 0x5f8c6e, air: true }); void o; }
  // the pots: clay round real earth, so things can be planted and built in them
  POTS.forEach(([x, z, w, rim], n) => {
    r.shapes.push({ form: 'drum', x0: x - w * 0.8, y0: y, z0: z - w * 0.8, x1: x + w * 0.8, y1: rim - 2.05, z1: z + w * 0.8, t: T.PLAIN, o: { c: [0xb4643f, 0xa85a3a, 0xbd7048][n], air: true }, n: 18, taper: 1.22 });
for (let i = 0; i < 20; i++) { const u = (i + 0.5) / 20 * Math.PI * 2, l = (w + 0.7) * 0.164; r.box(x + Math.cos(u) * (w + 0.1) - 0.7, rim - 2.9, z + Math.sin(u) * (w + 0.1) - l, x + Math.cos(u) * (w + 0.1) + 0.7, rim - 0.55, z + Math.sin(u) * (w + 0.1) + l, T.PLAIN, { c: [0xc37048, 0xb86643, 0xc97c52][n], air: true, yaw: -u }); } // (its lip)
    for (let j = Math.floor(z - w); j < z + w; j++) for (let i = Math.floor(x - w); i < x + w; i++) {
      const d = Math.hypot(i + 0.5 - x, j + 0.5 - z);
      if (d >= w) continue;
      const top = rim - 1;
      for (let k = y; k < top - 2; k++) if (d < w * (0.8 + 0.2 * (k - y) / (top - y)) - 0.4) m.put(i, k, j, 863);
      m.put(i, top - 2, j, d < w - 0.8 ? B.DIRT : 863);
      if (d < w - 0.8) { m.put(i, top - 1, j, B.GRASS); const q = noise(i, j, 41 + n); if (q < 0.16) m.put(i, top, j, q < 0.07 ? B.TALL_GRASS : q < 0.1 ? B.FERN : [B.OXEYE_DAISY, B.CORNFLOWER, B.PINK_TULIP][n]); } else m.put(i, top - 1, j, 863);
    }
    // the flowers that were planted there tower over you
    for (let i = 0; i < 2 + (n === 1 ? 1 : 0); i++) {
      const a = i * 2.3 + n * 1.7, fx = x + Math.cos(a) * w * 0.42, fz = z + Math.sin(a) * w * 0.42, h = 15 + rnd(i, n + 31) * 9, c = [0xd9604a, 0xe8b04a, 0xb76fa8][(n + i) % 3];
      r.drum(fx, fz, 0.7, rim - 1, rim - 1 + h, T.PLAIN, { c: 0x4f8a4a }, 7);
      for (const s of [-1, 1]) r.box(fx + s * 0.6 - (s < 0 ? 5 : 0), rim + h * 0.3 + s * 1.5, fz - 1, fx + s * 0.6 + (s > 0 ? 5 : 0), rim + h * 0.3 + s * 1.5 + 0.4, fz + 1, T.CLOTH, { c: 0x5f9a54, air: true, rz: s * 0.5 });
      const top = rim - 1 + h; r.ball(fx, top + 0.8, fz, 1.6, T.CLOTH, { c: 0xe2b23f, air: true });
      for (let p = 0; p < 8; p++) { const u = p / 8 * 6.283; r.box(fx + Math.cos(u) * 3 - 1.8, top + 0.3, fz + Math.sin(u) * 3 - 1, fx + Math.cos(u) * 3 + 1.8, top + 0.8, fz + Math.sin(u) * 3 + 1, T.CLOTH, { c, air: true, yaw: -u, rz: 0.35 }); }
    }
    // steps of toy bricks up its side
    let k = 0;
    for (let q = y; q < rim - 1; q++, k++) { const Z = Math.floor(z + w * 0.5) - k % 14 - 1, X = Math.floor(x - w) - 2; for (let e = y; e <= q; e++) for (let o = 0; o < 2; o++) if (!m.get(X + o, e, Z)) m.put(X + o, e, Z, e === q ? hue(q + n * 7) : e > q - 2 ? hue(e + n) : 0); }
  });
  // a watering can, a snail's shell
  r.drum(136, 53, 3, y, y + 6, T.TIN, { c: 0x6f8f9a }, 14).box(138, y + 3, 52.4, 143, y + 4, 53.6, T.TIN, { c: 0x6f8f9a, air: true, rz: 0.6 }).drum(136, 53, 2.4, y + 6, y + 8, T.TIN, { c: 0x7d9ca6, air: true }, 12, 0.7);
  r.ball(150, y + 1.4, 75, 1.8, T.PLAIN, { c: 0xc58f62, print: M.PRINT, sign: 4 }).ball(151.6, y + 0.6, 76, 0.8, T.PLAIN, { c: 0xd8c0a0, air: true });
  m.put(133, y, 33, B.CHEST); m.mark('chest:giant:sill', 133, y, 33);
  shard(m, 5, 151.5, y, 93.5);
  // below and beyond: a garden, roofs, the tops of trees
  for (let i = 0; i < 16; i++) { const z = -70 + i * 17 + rnd(i, 51) * 9, x = 172 + rnd(i, 52) * 26, s = 9 + rnd(i, 53) * 8, y = 26 + rnd(i, 54) * 22; r.shapes.push({ form: 'ball', x0: x - s, y0: y, z0: z - s, x1: x + s, y1: y + s * 2, z1: z + s, t: T.KNIT, o: { c: [0x6f9a5a, 0x88ab5c, 0xb9a24e, 0x5f8f62][i % 4], air: true }, n: 10, taper: 1 }); }
  for (const [z, w, h, c, roof] of [[-34, 46, 62, 0xd9c7a6, 0xa25a48], [40, 38, 50, 0xc99f80, 0x6f7f8c], [102, 50, 66, 0xcfc8b6, 0x9a5a48]]) {
    r.box(202, -6, z, 219, h, z + w, T.PLAIN, { c, air: true, skip: 'eb' });
    for (let i = 0; i < 7; i++) r.box(200 + i * 2.6, h + i * 3, z - 2 + i, 219, h + 3 + i * 3, z + w + 2 - i, T.WICKER, { c: roof, air: true, skip: 'eb' });
    r.box(208, h + 12, z + 8, 212, h + 28, z + 12, T.PLAIN, { c: 0xa8705a, air: true });
    for (const y of [h - 14, h - 28]) for (let i = 0; i < 4; i++) r.box(201.7, y, z + 5 + i * (w - 14) / 3, 202, y + 8, z + 9.5 + i * (w - 14) / 3, T.PLAIN, { c: 0x5f7a90, air: true });
  }
}

/** On top of the bookcase, close under the ceiling: a street of boxes. */
function attic(r: Room): void {
  const m = r.m;
  // the globe, the crate and the boat's hull are solid now
  r.fill(53, TOP, 3, 59, TOP + 2, 9);
  const house = (x0: number, x1: number, h: number, c: number, sign: number): void => {
    r.box(x0, TOP, 1, x1, TOP + h, 7, T.CARD, { c, print: M.PRINT, sign }).hole(x0 + 1, TOP, 2, x1 - 1, TOP + h - 1, 7);
    r.shapes.pop();
    const Z = 7; // (walls of card, open to the front by a door)
    r.box(x0, TOP, 1, x1, TOP + h, 1.6, T.CARD, { c, air: true }).box(x0, TOP, 1, x0 + 1, TOP + h, Z, T.CARD, { c, air: true }).box(x1 - 1, TOP, 1, x1, TOP + h, Z, T.CARD, { c, air: true }).box(x0 - 0.3, TOP + h - 1, 0.6, x1 + 0.3, TOP + h, Z + 0.5, T.CARD, { c: 0xb98f60 });
    const d = Math.floor((x0 + x1) / 2);
    r.box(x0 + 1, TOP, 6, d - 1, TOP + h - 1, 7, T.CARD, { c, print: M.PRINT, sign }).box(d + 1, TOP, 6, x1 - 1, TOP + h - 1, 7, T.CARD, { c }).box(d - 1, TOP + 2, 6, d + 1, TOP + h - 1, 7, T.CARD, { c });
  };
  house(37, 47, 5, 0xb08a5a, 3); house(62, 72, 4, 0xa87e50, 1); house(94, 99, 4, 0xb98a5a, 2); house(115, 123, 5, 0xa07c50, 3);
  bed(m, 39, TOP, 3, 3); m.put(45, TOP, 2, B.CHEST); m.put(40, TOP + 3, 5, TOY.NIGHT);
  m.put(64, TOP, 2, B.TABLE); m.put(65, TOP, 2, B.BOOKSHELF); m.put(70, TOP, 3, TOY.NIGHT); m.put(117, TOP, 2, B.CHEST); m.mark('chest:giant:attic', 117, TOP, 2); m.put(121, TOP, 4, TOY.NIGHT);
  for (const x of [51, 61, 80, 93, 112]) { m.put(x, TOP, 10, hue(x)); m.put(x, TOP + 1, 10, TOY.NIGHT); }
  shard(m, 4, 97.5, TOP, 3.5);
  // warm air from a grille at the shelf's foot carries the small up past every board
  r.box(37, F - 0.02, 13, 46, F + 0.08, 22, T.TIN, { c: 0x3a3c44, air: true, print: M.PRINT, sign: 10, skip: 'b' });
  r.wind('attic', 37, F, 12.6, 46, TOP + 6, 22, [0, 9, 0]).wind('attic2', 37, TOP + 1.4, 8, 46, TOP + 7, 22, [0, 0, -4]);
  // ... and a stair of toy bricks for everybody else, from the desk's end up to the top
  for (let i = 0; i < 22; i++) for (let y = Math.max(F, F + i - 1); y <= F + i; y++) for (let q = 0; q < 2; q++) m.put(94 + q, y, 58 - i, hue(i + y)); // (and one from the floor to the desk)
  for (let y = F; y < F + 20; y++) for (let q = 0; q < 2; q++) m.put(94 + q, y, 37, hue(y >> 1)); // (its last pillar)
  const step = (x: number, y: number, z: number, k: number): void => { for (let q = 0; q < 2; q++) { m.put(x + q, y, z, hue(k)); m.put(x + q, y - 1, z, hue(k + 3)); } };
  for (let i = 0; i < 16; i++) step(123, F + 20 + i, 38 - i, i);
  for (let i = 0; i < 11; i++) { step(120, F + 36 + i, 23 + i, i + 16); step(117, F + 47 + i, 33 - i, i + 27); }
  for (const [y, z] of [[F + 35, 21], [F + 46, 34]]) for (let a = y > F + 40 ? 0 : 3; a < 8; a++) for (let c = 0; c < 2; c++) if (y < F + 40 || a < 5) m.put(117 + a, y, z + c, TOY.CREAM); // (landings where it turns)
  r.box(117, TOP - 1, 12, 119, TOP, 24, T.GRAIN, { c: 0x8f6440 });
}

/** Heaps of building stuff where the child left them. */
function toys(r: Room): void {
  const m = r.m, heap = (x: number, z: number, w: number, h: number, pick: (k: number) => number): void => { for (let j = 0; j < h; j++) for (let c = -w; c <= w; c++) for (let a = -w; a <= w; a++) if (a * a + c * c < (w - j * w / h + 0.4) ** 2 && !m.get(x + a, F + j, z + c) && (j === 0 || m.get(x + a, F + j - 1, z + c)) && noise(x + a, z + c, 60 + j) < 0.92) m.put(x + a, F + j, z + c, pick(a * 7 + c * 13 + j * 31 + x)); };
  heap(62, 71, 4, 4, (k) => hue(k)); heap(79, 45, 4, 4, (k) => hue(k + 9)); heap(47, 47, 3, 3, (k) => hue(k + 5));
  heap(56, 70, 3, 3, (k) => [TOY.QUILT, TOY.KNIT, TOY.FELT][Math.abs(k) % 3]); heap(66, 124, 3, 3, (k) => [TOY.QUILT, TOY.FELT][Math.abs(k) % 2]);
  heap(79, 60, 3, 3, (k) => [TOY.BUTTON_RED, TOY.BUTTON_BLUE, TOY.BUTTON_CREAM][Math.abs(k) % 3]);
  // a lamp or two for the evening
  for (const [x, z] of [[70, 80], [92, 78], [58, 32], [44, 25]]) if (!m.get(x, F, z)) { m.put(x, F, z, TOY.CREAM); m.put(x, F + 1, z, TOY.NIGHT); }
}
