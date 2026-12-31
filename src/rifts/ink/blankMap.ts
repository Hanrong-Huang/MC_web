// Beyond the left end of the scroll the paper goes on, and nobody has drawn on
// it: a wide sheet after the clear, where land grows as you walk (blank.ts).
// What will grow is worked out here, a column at a time. (Worker-safe.)

import type { RiftMap } from '../build';
import { K } from './ids';
import { BACK, bx, FRONT, front, WALK, wx, type Piece } from './scroll';

/** water, poppy, dandelion, cornflower, grass (engine/Blocks.ts; this file has no imports from there) */
const WATER = 10, POPPY = 35, DANDELION = 36, GRASS = 37, CORNFLOWER = 211;
/** the sheet: from x = X1 down to X0, its top layer at TOP */
export const X0 = -84, X1 = 44, TOP = 136, Z0 = -48, Z1 = 65;
const MID = 8.5;
/** where a corner of the sheet has come loose */
const DEEP_Z = 16;

const hash = (x: number, z: number, s: number): number => { let h = Math.imul(x, 374761393) ^ Math.imul(z, 668265263) ^ Math.imul(s, 2147483629); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function soft(x: number, z: number, s: number): number {
  const i = Math.floor(x), j = Math.floor(z), f = x - i, g = z - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
  return (hash(i, j, s) * (1 - u) + hash(i + 1, j, s) * u) * (1 - v) + (hash(i, j + 1, s) * (1 - u) + hash(i + 1, j + 1, s) * u) * v;
}
/** how far inside the sheet (blocks, about; below 0 there is no paper): a torn edge */
export function inside(x: number, z: number): number {
  const t = Math.min(1, (X1 - x) / 34), half = 5 + (52 - 5) * t * t * (3 - 2 * t), rag = soft(x / 5, z / 5, 3) * 4 + soft(x / 2, z / 2, 4) * 2;
  return Math.min(half - Math.abs(z - MID), x - X0 + 1, x > X1 ? -1 : 99) - rag * Math.min(1, t * 3);
}
/** the way through the middle, to the drawing at the end */
const way = (x: number): number => MID + Math.sin((X1 - x) / 17) * 7 * Math.min(1, (X1 - x) / 30) * Math.min(1, Math.max(0, (x - X0 - 14) / 26));
const POND: [number, number, number] = [-22, 27, 11];

export type Column = [y: number, id: number][];
/** Height the land will have over the paper. */
function rise(x: number, z: number): number {
  const d = Math.abs(z - way(x)), e = inside(x, z), far = Math.min(1, Math.max(0, (d - 4) / 16));
  const n = soft(x / 13, z / 13, 7) * 0.65 + soft(x / 6, z / 6, 8) * 0.35;
  return Math.floor(far * far * Math.pow(n, 1.7) * 26 * Math.min(1, e / 7) + (d < 3 ? 0 : 0.35 * n));
}
export function pond(x: number, z: number): boolean { const r = Math.hypot(x - POND[0], (z - POND[1]) * 1.25); return r < POND[2] - soft(x / 4, z / 4, 9) * 3; }
/** What stands in this column once there is something. */
export function grown(x: number, z: number): Column {
  const wet = pond(x, z), d = Math.abs(z - way(x)), h = wet ? 0 : Math.min(rise(x, z), Math.max(0, Math.floor((Math.hypot(x - POND[0], z - POND[1]) - POND[2]) / 1.2) + 1)), c: Column = [], r = hash(x, z, 1);
  if (wet) return [[TOP, WATER]];
  for (let y = 0; y < h; y++) c.push([TOP + y, K.ROCK]);
  c.push([TOP + h, d < 1.6 && h === 0 ? K.STONE : h > 9 ? K.ROCK : K.EARTH]);
  if (d < 2.4) return c;
  const top = TOP + h + 1;
  if (r < 0.2) c.push([top, GRASS]); else if (r < 0.235) c.push([top, POPPY]); else if (r < 0.26) c.push([top, DANDELION]); else if (r < 0.285) c.push([top, CORNFLOWER]);
  return c;
}
/** A tree may stand in this column: which kind. */
export function tree(x: number, z: number): 'plum' | 'pine' | 'bamboo' | null {
  if (inside(x, z) < 5 || pond(x, z) || pond(x + 1, z + 1) || Math.abs(z - way(x)) < 6 || x < X0 + 16) return null;
  const grove = soft(x / 15, z / 15, 21) > 0.62;
  if (grove && hash(x, z, 5) < 0.16) return 'bamboo';
  if (hash(x, z, 6) > 0.011) return null;
  return soft(x / 20, z / 20, 22) > 0.5 ? 'plum' : 'pine';
}
/** The parts of a tree with its foot at 0, 0, 0. */
export function treeAt(kind: 'plum' | 'pine' | 'bamboo', x: number, z: number): [number, number, number, number][] {
  const l: [number, number, number, number][] = [], r = hash(x, z, 11);
  if (kind === 'bamboo') { const n = 5 + Math.floor(r * 6); for (let y = 0; y < n; y++) l.push([0, y, 0, K.BAMBOO]); if (r > 0.4) l.push([r > 0.7 ? 1 : -1, n - 1, 0, K.PINE]); l.push([0, n, 0, K.PINE]); return l; }
  if (kind === 'pine') {
    const n = 7 + Math.floor(r * 3);
    for (let y = 0; y < n; y++) l.push([0, y, 0, K.POST]);
    // flat clouds of needles, as they are painted
    for (const [y, w, ox] of [[n, 2, 0], [n - 2, 3, r > 0.5 ? 1 : -1], [n - 3.5 | 0, 2, r > 0.5 ? -2 : 2]] as const) for (let a = -w; a <= w; a++) for (let b = -w; b <= w; b++) if (a * a + b * b < w * w + 1 && (a || b || y >= n)) l.push([a + ox, y, b, K.PINE]);
    return l;
  }
  const n = 4 + Math.floor(r * 2);
  for (let y = 0; y < n; y++) l.push([0, y, 0, K.POST]);
  l.push([1, n - 1, 0, K.POST], [-1, n - 2, 0, K.POST]);
  for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) for (let y = n - 1; y <= n + 2; y++) { const q = Math.hypot(a, (y - n) * 1.4, b); if (q < 3.2 && hash(x + a * 7, z + b * 7 + y, 12) > 0.22 && !(a === 0 && b === 0 && y < n)) l.push([a, y, b, K.BLOSSOM]); }
  return l;
}

/** All the drawings are there, and the paper and the walls of ink are gone. */
function finished(m: RiftMap): void {
  const all = front().pieces, put = (p: Piece, on: boolean): void => {
    const c = p.cells, vine = p.kind === 'vine';
    for (let i = 0; i < c.length; i += 3) for (let z = vine ? 8 : BACK; z <= (vine ? 8 : p.kind === 'lamp' ? BACK : FRONT); z++) m.put(bx(c[i]), c[i + 1], z, on ? c[i + 2] : 0);
  };
  for (const p of all) if (p.kind === 'paper') put(p, false); else if (p.kind !== 'ink') put(p, true);
  for (const p of all) if (p.kind === 'ink') put(p, false);
  bankInk(m.put.bind(m));
}
/** The near bank has depth once the picture is done. */
export function bankInk(put: (x: number, y: number, z: number, id: number) => void): void {
  for (let z = 10; z <= 17; z++) for (let u = 0; u <= 14; u++) for (let k = 0; k < Math.min(5, 18 - z); k++) put(bx(u), 47 - k, z, k ? K.ROCK : K.EARTH);
}


export function homeBlank(m: RiftMap): void {
  finished(m);
  for (let x = X0; x <= X1; x++) for (let z = Z0; z <= Z1; z++) if (inside(x, z) > 0) { m.put(x, TOP, z, K.SHEET); m.put(x, TOP - 1, z, K.SHEET); }
  // the last ground of the scroll runs on to it
  for (let x = X1; x <= X1 + 6; x++) for (let z = 7; z <= 9; z++) if (!m.get(x, TOP, z)) m.put(x, TOP, z, K.SHEET);
  // the sheet somebody pinned up at the end
  for (let z = -4; z <= 21; z++) for (let y = 0; y < 16; y++) m.put(X0 + 6, TOP + 1 + y, z, K.SHEET);
  for (const z of [-5, 22]) for (let y = 0; y < 17; y++) m.put(X0 + 6, TOP + 1 + y, z, K.POST);
  for (let z = -6; z <= 23; z++) m.put(X0 + 6, TOP + 17, z, K.LACQUER);
  // one corner of it has come loose: it curls up, and behind it is the other side
  for (const [dz, y0, y1] of [[4, 0, 1], [5, 1, 3], [6, 3, 4], [7, 4, 4]]) for (let x = X0 + 9; x <= X0 + 15; x++) for (let y = y0; y <= y1; y++) if (x + dz > X0 + 14 - y) m.put(x, TOP + 1 + y, DEEP_Z + dz - 1, K.SHEET);
  m.mark('deep', X0 + 13.5, TOP + 1, DEEP_Z + 0.5, 0);
  m.mark('blank', X1 + 0.5, TOP + 1, WALK, Math.PI / 2);
  m.mark('pencil', X0 + 7.02, TOP + 1, 9, 0);
}
export const BLANK_FROM = wx(1288);
