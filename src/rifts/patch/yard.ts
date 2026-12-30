// The yard where the child stopped: a round of boards with a town about it that
// is only begun, and further off the same yard finished, for the end. And the
// inside of the Patchwork's chest. Worker-safe.

import type { RiftMap } from '../build';
import { toyHouse } from './clearing';
import { PB } from './ids';

/** middle of the yard (its x and z), its ground, the lid over it in the first
 *  stage, how far you may go; and how much further south the finished one lies */
export const X = 500.5, Z = 8.5, G = 64, LID = 79, WIDE = 20, DONE = 400;
/** the gap the last block goes into (block), and where you stand for it */
export const GAP = { x: 500, y: G + 1, z: -15 };
/** the two ways through its chest: x and z of the entrance, how long they are */
export const HALLS = [{ x: 500, z: -300, long: 30 }, { x: 560, z: -300, long: 46 }] as const;
/** half the width of a hall, its height */
export const HALF = 5, TALL = 7;

const rnd = (x: number, z: number): number => { const v = Math.sin(x * 91.7 + z * 233.3) * 43758.5453; return v - Math.floor(v); };
const PAINT = [PB.RED, PB.BLUE, PB.YELLOW, PB.GREEN, PB.PLUM];

function yard(m: RiftMap, dz: number, done: boolean): void {
  const cx = 500, cz = 8 + dz, R = 62;
  for (let x = -R; x <= R; x++) for (let z = -R; z <= R; z++) {
    const r = Math.hypot(x + 0.5, z + 0.5), edge = R - 5 + Math.sin(Math.atan2(z, x) * 7) * 3;
    if (r > edge) continue;
    const boards = r < WIDE + 2.5, path = !boards && (Math.abs(x) < 2 || Math.abs(z) < 2);
    // of the ground outside only pieces are there so far
    if (!done && !boards && !path && rnd(Math.floor(x / 3), Math.floor(z / 3)) < 0.2) continue;
    m.put(cx + x, G - 1, cz + z, boards ? ((Math.floor(x / 4) + Math.floor(z / 4)) % 2 ? PB.BLANK : PB.TABLE) : path ? PB.PAPER : done ? (rnd(x, z) < 0.04 ? PB.YELLOW : PB.FELT) : PB.FELT);
    if (boards) m.put(cx + x, G - 2, cz + z, PB.BLANK);
    if (r > WIDE + 1.2 && r < WIDE + 2.5 && !path && Math.abs(x) > 2 && Math.abs(z) > 2 && (done || rnd(x, z + 40) < 0.75)) m.put(cx + x, G, cz + z, rnd(x + 7, z) < 0.5 ? PB.BLANK : PAINT[Math.floor(rnd(z, x) * 5)]);
  }
  // the town; to the south there is only room for whoever looks on
  let n = 0;
  for (const [r, c] of [[32, 13], [46, 17]]) for (let i = 0; i < c; i++) {
    const a = i / c * 6.2832 + r, x = Math.cos(a) * r, z = Math.sin(a) * r, w = 5 + Math.floor(rnd(i, r) * 3), h = 4 + Math.floor(rnd(i, r + 1) * (r > 40 ? 8 : 5));
    n++;
    if ((z > 14 && Math.abs(x) < 24) || Math.abs(x) < 6 || Math.abs(z) < 5) continue;
    toyHouse(m, Math.round(cx + x - w / 2), G, Math.round(cz + z - w / 2), w, w, h, n, done ? 1 : [0.1, 0.45, 0.25, 0.7][n % 4]);
  }
  // trees like lollipops, a pond, lamps: when it is done
  for (let i = 0; i < 40; i++) {
    const a = i * 2.4, r = 25 + rnd(i, 9) * 30, x = Math.round(Math.cos(a) * r), z = Math.round(Math.sin(a) * r);
    if (Math.abs(x) < 4 || Math.abs(z) < 4 || m.get(cx + x, G, cz + z) || m.get(cx + x + 1, G + 2, cz + z) || m.get(cx + x - 1, G + 2, cz + z) || (z > 16 && Math.abs(x) < 15)) continue;
    const h = 3 + Math.floor(rnd(i, 3) * 3);
    for (let k = 0; k < h; k++) m.put(cx + x, G + k, cz + z, done || rnd(i, k) < 0.5 ? PB.PENCIL : PB.LINES);
    for (let q = -1; q <= 1; q++) for (let k = -1; k <= 1; k++) for (let j = 0; j < 3; j++) if (Math.abs(q) + Math.abs(k) + Math.abs(j - 1) < 3) { const X0 = cx + x + q, Z0 = cz + z + k; if (!m.get(X0, G + h + j, Z0)) m.put(X0, G + h + j, Z0, done ? (i % 3 ? PB.GREEN : PB.PLUM) : PB.LINES); }
  }
  // the arch to the north, with one block missing
  const ax = GAP.x, az = GAP.z + dz;
  for (let k = 0; k < 5; k++) for (const s of [-3, -2, 2, 3]) m.put(ax + s, G + k, az, k % 2 ? PB.RED : PB.BLANK);
  for (let s = -3; s <= 3; s++) { m.put(ax + s, G + 5, az, s % 2 ? PB.BLUE : PB.YELLOW); if (Math.abs(s) < 3) m.put(ax + s, G + 6, az, PB.ROOF); if (Math.abs(s) < 2) m.put(ax + s, G + 7, az, PB.ROOF); }
  for (const s of [-1, 0, 1]) for (let k = 0; k < 2; k++) if (s || k !== 1) m.put(ax + s, G + k, az, s ? PB.GREEN : PB.PLUM);
  if (done) m.put(ax, GAP.y, az, PB.LAST);
}

/** A way through the chest: walls with a hole for somebody small, and at the end a wheel. */
function hall(m: RiftMap, h: { x: number; z: number; long: number }): void {
  const { x, z, long } = h, wall = (a: number, y: number, b: number): number => (rnd(a * 3 + y, b) < 0.06 ? PB.WINDOW : [PB.RED, PB.PLUM, PB.TABLE, PB.BLUE][(Math.floor((y + 40) / 3) + Math.floor(b / 4) + (a > x ? 1 : 0)) & 3]);
  for (let b = 3; b >= -long - 3; b--) for (let a = -HALF - 1; a <= HALF + 1; a++) for (let y = -1; y <= TALL; y++) {
    const side = Math.abs(a) === HALF + 1, lid = y === TALL || y === -1, end = b === 3 || b === -long - 3;
    if (side || lid || end) m.put(x + a, G + y, z + b, lid ? (y < 0 ? PB.TABLE : PB.PLUM) : wall(x + a, y, z + b));
  }
  // cross walls, each with one low hole, now left, now right
  let k = 0;
  for (let b = -8; b > -long + 8; b -= 11, k++) for (let a = -HALF; a <= HALF; a++) for (let y = 0; y < TALL; y++) {
    const hole = (k % 2 ? -3 : 3);
    if (y === 0 && Math.abs(a - hole) < 1) continue;
    m.put(x + a, G + y, z + b, y === 1 && Math.abs(a - hole) < 1 ? PB.YELLOW : (y + a) % 5 === 0 ? PB.BLANK : PB.TABLE);
  }
  m.box(x - 1, G, z - long - 1, x + 1, G, z - long + 1, PB.YELLOW);
  m.mark('heart:in', x + 0.5, G, z + 1.5, 0);
  m.mark('heart:cog', x + 0.5, G + 1, z - long + 0.5);
}

export function yards(m: RiftMap): void {
  yard(m, 0, false);
  yard(m, DONE, true);
  for (const h of HALLS) hall(m, h);
  m.mark('camp:last', X, G, Z + 15, 0);
  m.mark('exit:5', X, G, Z + DONE + 9);
}
