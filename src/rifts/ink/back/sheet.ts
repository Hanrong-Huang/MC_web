// The back of the painting, laid out flat like the front (../scroll.ts), but
// read from left to right. Here the drawings are what is solid: chalk on blue
// silk. Ink eats them for a few seconds; then they come back, and lift whoever
// stands in their place. Where ink was spilled long ago a drawing is missing
// until the brush draws the ink out.
//
//   chalk   a drawing: solid, whole (ink on any part of it takes all of it)
//   spilt   the same, but its place is full of ink to begin with
//   group   creatures; their places are counted along the way

import { K } from '../ids';
import { Sheet, wx, type FoeId, type Piece } from '../scroll';

/** cell u of the sheet for `s` blocks along the way is FLIP - s */
export const FLIP = 420;
/** the middle of a place along the way, in the world, and back */
export const sx = (s: number): number => wx(FLIP - s);
export const sOf = (x: number): number => x - wx(FLIP);

/** where the last fight is: its two ends (cell middles along the way), the height of its floor, and how deep its pits are */
export const HEAP = { s0: 0, s1: 0, y: 0, deep: 4 };

let made: Sheet | null = null;
export function backSheet(): Sheet {
  if (made) return made;
  const s = made = new Sheet(FLIP);
  s.next(0, 14);
  hem(s); pillars(s); floors(s); heap(s);
  if (s.end > FLIP - 6) throw new Error(`the back is ${s.end} long`);
  return s;
}

const chalk = (s: Sheet, u0: number, u1: number, y0: number, y1: number, name = ''): Piece => {
  const cells: number[] = [];
  for (let y = y0; y <= y1; y++) for (let u = u0; u <= u1; u++) cells.push(u, y, K.CHALK);
  const p = s.step(u0, u1, y1 + 1, K.CHALK, { cells, name });
  p.y0 -= y1 - y0;
  return p;
};
/** a floor or a bridge, one block thick, soles at y */
const line = (s: Sheet, u0: number, u1: number, y: number, name = ''): Piece => chalk(s, u0, u1, y - 1, y - 1, name);
const row = (k: FoeId, n: number, u: number, y: number, t = 0, step = 1.3): [FoeId, number, number, number][] => Array.from({ length: n }, (_, i) => [k, u + i * step, y, t + i * 0.2]);

// --- 1 the hem: ink opens, then it drops, then it is in the way -------------------------------------------------

function hem(s: Sheet): void {
  s.ground(0, 23, 0, 11);
  s.mark('start', 5, 0);
  s.grow('willow', 2, 0, 5.4, 1.1); s.grow('rock', 9, 0, 5.8, 1); s.grow('grass', 7, 0, 9.6); s.grow('arrow', 11, 3, 6.4, -0.9);
  // a wall that is only a drawing
  s.rock(16, 20, 6, 13, K.EARTH); chalk(s, 17, 19, 0, 5, 'wall'); s.grow('pine', 18, 14, 7.4, 0.8);
  // solid rock ahead: the way is under your feet
  s.ground(24, 31, 0, 6); s.rock(28, 31, -9, -1);
  line(s, 32, 37, 0, 'lid');
  s.rock(38, 42, -1, 12, K.EARTH); s.grow('pine', 40, 13, 7.2, 1);
  s.ground(29, 56, -7, 10);
  s.grow('reed', 35, -7, 5.6, 0.8); s.grow('grass', 47, -7, 9.6);
  s.next(56, -7);
  // a crowd on a bridge that is only a drawing
  s.ground(1, 9, 0);
  s.grow('plum', 4, 0, 5.6, 1);
  line(s, 10, 23, 0, 'bridge'); s.spot('water', 10, 23, -8);
  s.grow('arch', 23, 0, 9.9, 14);
  s.ground(24, 39, 0);
  s.group('crowd', 5, 1, 39, 0, row('man', 6, 13, 0, 0, 1.4), [...row('man', 3, 31, 0), ['imp', 36, 0, 0.6]]);
  // somebody spilled ink here: the bridge is under it
  line(s, 40, 49, 0, 'spilt'); s.spot('water', 40, 49, -8);
  s.ground(50, 62, 0, 11);
  s.grow('pavilion', 57, 0, 3, 0.9);
  s.next(50, 0);
}

// --- 2 the pillars: stand where one was, and it carries you up ---------------------------------------------------------

function pillars(s: Sheet): void {
  s.camp('camp:pillars', 6, 0);
  s.ground(12, 27, 0, 11);
  s.grow('reed', 15, 0, 5.6, 1);
  chalk(s, 20, 23, 0, 7, 'pillar'); s.rock(24, 41, -7, 7, K.EARTH);
  s.grow('grass', 27, 8, 9.6); s.grow('plum', 31, 8, 5.4, 0.9);
  s.group('ledge', 23, 21, 41, 8, [['brolly', 33, 8], ...row('man', 2, 35, 8, 0.3)], [['lancer', 35, 8], ['crane', 30, 14, 0.4]]);
  // the next one is manned: they fall when it goes, and it throws them up again
  chalk(s, 38, 41, 8, 14, 'pillar'); s.rock(42, 54, -7, 14, K.EARTH);
  s.group('tower', 33, 24, 54, 11, [...row('man', 3, 38.5, 15, 0, 1), ['crane', 47, 21, 0.4]]);
  s.grow('pine', 48, 15, 5.4, 1.2); s.grow('grass', 45, 15, 9.6);
  // a pit, and in it the stain of a third
  s.rock(55, 66, -7, 5, K.EARTH);
  chalk(s, 63, 66, 6, 17, 'spilt'); s.rock(67, 80, -7, 17, K.EARTH);
  s.group('pit', 55.5, 55, 66, 6, [...row('man', 3, 59, 6, 0.2), ['faint', 57, 6, 0.8]]);
  s.grow('bamboo', 72, 18, 4.6, 0.9); s.grow('grass', 70, 18, 9.6);
  s.next(81, 18);
}

// --- 3 the floors: whoever is above you comes down ------------------------------------------------------------------------

function floors(s: Sheet): void {
  s.ground(0, 14, 0, 14);
  s.camp('camp:floors', 5, 0);
  s.grow('pavilion', 9, 0, 3, 0.8);
  // three storeys of drawn floors between posts that stay
  s.rock(12, 14, -22, -1);
  for (const y of [0, -7]) { s.box(24, 25, y - 1, y - 1, K.TILE); line(s, 15, 23, y, 'floor'); line(s, 26, 34, y, 'floor'); }
  for (const y of [-7, -14]) for (const u of [24, 25]) s.grow('post', u, y, 6.4, 5.8);
  s.rock(35, 38, -8, 8, K.EARTH); s.grow('pine', 37, 9, 7.2, 0.9);
  s.ground(13, 46, -14, 9);
  s.group('top', 13, 12, 34, 0, [...row('man', 4, 20, 0), ['brolly', 32, 0, 0.6]]);
  s.group('middle', 13, 14, 35, -7, [...row('man', 3, 27, -7), ['lancer', 18, -7, 0.3], ['faint', 32, -7, 0.6]]);
  s.group('bottom', 14, 14, 46, -14, [['lancer', 30, -14], ...row('man', 3, 18, -14, 0.3), ['imp', 33, -14, 0.8]]);
  s.next(47, -14);
  // the walking seal on a bridge of chalk
  s.ground(0, 8, 0, 11); s.grow('grass', 5, 0, 9.6);
  line(s, 9, 26, 0, 'bridge'); s.spot('water', 9, 26, -9); s.grow('arch', 26, 0, 9.9, 18);
  s.ground(27, 44, 0, 11);
  s.group('stamp', 6, 1, 44, 0, [['seal', 20, 0], ...row('man', 2, 23, 0, 0.6)], [['imp', 34, 0], ...row('man', 3, 31, 0, 0.3)]);
  s.grow('plum', 32, 0, 5.4, 1.1); s.grow('reed', 41, 0, 5.8, 1.1);
  s.next(45, 0);
}

// --- 4 the scrap heap ----------------------------------------------------------------------------------------------------------

/** crumpled paper, thrown on a heap */
function scraps(s: Sheet, u: number, y: number, w: number, h: number): void {
  for (let i = 0; i < w; i++) { const k = Math.max(1, Math.round(h * Math.sin((i + 0.7) / (w + 0.4) * Math.PI) - ((i * 7 + u) % 3) * 0.5)); s.box(u + i, u + i, y, y + k - 1, K.SHEET); }
}
function heap(s: Sheet): void {
  s.ground(0, 13, 0, 12);
  s.camp('camp:heap', 5, 0);
  scraps(s, 9, 0, 3, 2); s.grow('grass', 9, 0, 9.6);
  // the floor of the last fight: rock, and three pieces of it only drawn
  const a = 14, n = 44, D = HEAP.deep;
  s.rock(a, a + n - 1, -13, -D - 1);
  let u = a;
  for (const [w, solid] of [[6, 1], [7, 0], [6, 1], [6, 0], [6, 1], [7, 0], [6, 1]]) { if (solid) s.rock(u, u + w - 1, -D, -1, K.EARTH); else chalk(s, u, u + w - 1, -D, -1, 'slab'); u += w; }
  const at = s.c(a + 0.5);
  HEAP.s0 = FLIP - at; HEAP.s1 = HEAP.s0 + n - 2; HEAP.y = s.marks[s.marks.length - 1][2];
  s.ground(a + n, a + n + 14, 0, 12);
  scraps(s, a + n + 9, 0, 6, 7);
  s.mark('note', a + n + 6, 0); s.mark('end', a + n + 4, 0);
  s.next(a + n + 15, 0);
}
