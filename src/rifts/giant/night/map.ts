// The giant's room on the last night: shelves empty, everything in cartons, and
// one small moon of paper for a light. Worker-safe, like map.ts. (Where things
// stand: plan.ts.)

import type { RiftMap } from '../../build';
import { WINDOW } from '../light';
import { C, hut, shell } from '../mapFloor';
import { FLOOR as F, M, newRoom, rnd, T, type Room } from '../room';
import { BOX, BUTTON, CAMPS, CARTONS, END, FOES, GATE, HUTS, type Rect } from './plan';

/** A moving carton with tape over it. */
export function carton(r: Room, [x0, z0, x1, z1]: Rect, h: number, c: number, sign: number, o: { air?: boolean } = {}): void {
  const X = x1 - x0 > z1 - z0, y = F + h;
  r.box(x0, F, z0, x1, y, z1, T.CARD, { c, print: M.PRINT, sign, ...o });
  // the tape: along the top and a hand down each end
  if (X) { const m = (z0 + z1) / 2; r.box(x0 - 0.04, y - 1.2, m - 0.4, x1 + 0.04, y + 0.04, m + 0.4, T.PAPER, { c: 0xd8c08a, air: true, skip: 'b' }); } else { const m = (x0 + x1) / 2; r.box(m - 0.4, y - 1.2, z0 - 0.04, m + 0.4, y + 0.04, z1 + 0.04, T.PAPER, { c: 0xd8c08a, air: true, skip: 'b' }); }
}

export function buildNight(m: RiftMap): void {
  const r = newRoom(m);
  shell(r);
  cupboard(r); table(r);
  for (const [x0, z0, x1, z1, h, c, sign] of CARTONS) carton(r, [x0, z0, x1, z1], h, c, sign);
  for (const [x0, z0, x1, z1, c, sign] of HUTS) hut(r, x0, z0, x1, z1, c, sign);
  own(r); bits(r);
  // (the way between hall and room is shut for the night: nobody ever gets there)
  r.shutter('gate', GATE.x0, F, GATE.z0, GATE.x1, F + GATE.h, GATE.z1, [0, -GATE.h - 0.2, 0], () => { r.box(GATE.x0, F, GATE.z0 + 0.1, GATE.x1, F + GATE.h, GATE.z1 - 0.1, T.TIN, { c: 0x9aa0a6, air: true, print: M.PRINT, sign: 10 }); });
  r.box(GATE.x0, F + GATE.h, GATE.z0 - 1.5, GATE.x1, F + 8, GATE.z1 + 1.5, T.CARD, { c: 0x94703f });
  r.pad(BUTTON.id, BUTTON.x0, F, BUTTON.z0, BUTTON.x1, BUTTON.z1, C.PLUM, true);
  m.marks.clear();
  for (const [name, x, y, z, yaw] of CAMPS) m.mark(name, x, y, z, yaw);
  for (const [x, z] of FOES) m.mark('foe:1', x, F, z);
  for (const [x0, z0, x1, z1] of HUTS) m.mark('hide', (x0 + x1) / 2, F, (z0 + z1) / 2);
  m.mark('end', END.x, F, END.z);
}

/** What was the shelf: doors below, bare boards above. */
function cupboard(r: Room): void {
  const wood = { c: 0x8f6440 };
  r.box(34, F, 0, 126, F + 16, 12, T.GRAIN, { c: 0x7c5636 });
  for (let i = 0; i < 6; i++) { const x = 35.5 + i * 15; r.box(x, F + 1.5, 11.9, x + 14, F + 14.5, 12.25, T.GRAIN, { c: 0x8a6040, up: true, air: true }).ball(x + (i & 1 ? 1.6 : 12.4), F + 8, 12.6, 0.7, T.TIN, { c: C.GOLD, air: true }); }
  for (const x of [34, 124]) r.box(x, F + 16, 0, x + 2, F + 58, 12, T.GRAIN, { ...wood, up: true, air: true });
  r.box(36, F + 16, 0, 124, F + 58, 0.6, T.GRAIN, { c: 0x5d4230, air: true, skip: 'newtb' });
  for (const y of [30, 44, 58]) r.box(36, F + y - 1, 0, 124, F + y, 12, T.GRAIN, { ...wood, air: true });
  // one book that was forgotten, leaning
  r.box(88, F + 30, 3, 90.2, F + 40, 9, T.CLOTH, { c: C.PLUM, print: M.SPINE, sign: 4, air: true, rz: 0.22 }).box(52, F + 44, 3, 55, F + 45.2, 10, T.CLOTH, { c: C.SAGE, air: true });
  // marks in the dust where the others stood
  for (let i = 0; i < 16; i++) { const x = 38 + i * 5.2; r.box(x, F + 16, 2, x + 2 + rnd(i, 3) * 2, F + 16.03, 9, T.PLAIN, { c: 0x6d4a30, air: true, skip: 'nsewb' }); }
}
/** The desk, its lamp packed away. */
function table(r: Room): void {
  const D = F + 20, oak = { c: 0x96623c };
  r.box(96, D - 2, 36, 127, D, 92, T.GRAIN, { ...oak, up: true }).box(98, F, 62, 126, D - 2, 92, T.GRAIN, { c: C.OAK });
  for (const [y0, y1, z0, z1] of [[1, 6, 63.5, 76], [1, 6, 78, 91], [7.5, 12.5, 63.5, 76], [7.5, 12.5, 78, 91], [13.5, 17.5, 63.5, 76], [13.5, 17.5, 78, 91]]) r.box(97.6, F + y0, z0, 98.2, F + y1, z1, T.GRAIN, { c: 0xa87048, air: true }).ball(97.4, F + (y0 + y1) / 2, (z0 + z1) / 2, 0.8, T.TIN, { c: C.GOLD, air: true });
  r.box(120, F, 36, 126, D - 2, 40, T.GRAIN, { c: C.OAK, up: true });
  r.box(105, D, 60, 119, D + 8, 72, T.CARD, { c: 0xa8804e, print: M.PRINT, sign: 3, air: true });
  // things that were too long for a carton: a rolled-up rug, a broom
  r.rod('z', 112, F, 42, 118, F + 5, 61, T.WEAVE, { c: 0x9a5a48, print: M.PRINT, sign: 2 }, 12);
}
/** The cat's own box: open at the top, holes in it to breathe by. */
function own(r: Room): void {
  const { x0, z0, x1, z1, h } = BOX, Y = F + h, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, k = { c: 0xb48c58 }, p = { ...k, print: M.PRINT, sign: 3 };
  const side = (a: number, b: number, c: number, d: number, long: 'x' | 'z'): void => {
    if (long === 'x') r.box(a, F, b, mx - 1, Y, d, T.CARD, p).box(mx + 1, F, b, c, Y, d, T.CARD, p).box(mx - 1, F + 1, b, mx + 1, Y, d, T.CARD, k);
    else r.box(a, F, b, c, Y, mz - 1, T.CARD, p).box(a, F, mz + 1, c, Y, d, T.CARD, p).box(a, F + 1, mz - 1, c, Y, mz + 1, T.CARD, k);
  };
  side(x0, z0, x1, z0 + 1, 'x'); side(x0, z1 - 1, x1, z1, 'x'); side(x0, z0 + 1, x0 + 1, z1 - 1, 'z'); side(x1 - 1, z0 + 1, x1, z1 - 1, 'z');
  // its blanket at the bottom, a bowl beside it
  r.box(x0 + 2, F, z0 + 2, x1 - 2, F + 0.14, z1 - 2, T.KNIT, { c: 0xffffff, print: M.QUILT, air: true });
  for (const [x, y, z, s] of [[x0 + 3.5, 3, z1, 's'], [x1 - 3.5, 3, z1, 's'], [x1, 3, z0 + 3.5, 'e'], [x1, 3, z1 - 3.5, 'e'], [x0 + 3.5, 3, z0, 'n'], [x1 - 3.5, 3, z0, 'n']] as const) { const e = s === 'e'; r.box(x - (e ? 0.02 : 0.5), F + y, z - (e ? 0.5 : 0.02), x + (e ? 0.03 : 0.5), F + y + 0.9, z + (e ? 0.5 : 0.03), T.PLAIN, { c: 0x1a120c, air: true }); } // holes to breathe by
}
/** What lies about on such a night. */
function bits(r: Room): void {
  r.drum(5, 5, 3, F, F + 5, T.GRAIN, { c: C.PINE }, 12).drum(5, 5, 3.6, F + 5, F + 6, T.GRAIN, { c: C.PINE, air: true }, 14); // the stool the paper moon stands on
  r.drum(20, 41.5, 2.4, F, F + 2, T.PLAIN, { c: C.BLUE, print: M.PRINT, sign: 10 }, 14).ball(44, F + 2, 27, 2, T.KNIT, { c: C.RED });
  r.brick(88, F, 34, 2, C.SAGE, 11).brick(68, F, 28, 2, C.GOLD, 5).brick(66, F, 60, 3, C.CREAM, 37).brick(92, F, 96, 2, C.RED, 8).brick(46, F, 58, 2, C.PLUM, 34);
  r.drum(82, 97, 1.7, F, F + 3, T.PAPER, { c: 0xd8c08a }, 14).drum(82, 97, 0.9, F + 3, F + 3.03, T.PLAIN, { c: 0x4a3522, air: true }, 12); // a roll of tape
  r.rod('x', 72, F, 93, 73, F + 1, 94, T.PLAIN, { c: C.RED, air: true });
  // a list, things crossed out
  r.box(60, F, 47, 60.02, F + 0.02, 47.02, T.PAPER, { c: 0xe6e0d0, air: true });
  // the curtains are down: rain on the bare window
  void WINDOW;
}
