// The clearing: a round of ground sewn together out of four rifts, with a second
// one hanging face down above it. It lies about the origin, so that the ring you
// walk on in the clocktower (radius 26) and the plane of the scroll (z 8.5) both
// run across it. Worker-safe.

import type { RiftMap } from '../build';
import { PB } from './ids';

/** the ground, the underside of the sky, and how wide each is */
export const GY = 112, SKY = 126, WIDE = 30.5, OVER = 23;
/** where the four stand asleep: ink, clock, city, giant */
export const ASLEEP: [number, number][] = [[-10, -15], [10, -15], [-18, -4], [18, -4]];

const rnd = (x: number, z: number): number => { const v = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return v - Math.floor(v); };
const PAINT = [PB.RED, PB.BLUE, PB.YELLOW, PB.GREEN, PB.PLUM];

/** What lies on the ground here: a quarter for each, bare wood between them. */
function patch(x: number, z: number): number {
  const seam = 1.4 + Math.sin(x * 0.7) * 0.6 + Math.sin(z * 0.9) * 0.6, r = Math.hypot(x, z);
  if (Math.abs(x) < seam || Math.abs(z) < seam || r < 4.5) return PB.BLANK;
  if (x < 0 && z < 0) return Math.abs(((x + z * 2) % 11 + 11) % 11) < 1 && rnd(x, z) < 0.75 ? PB.ROAD : PB.PAPER;
  if (x > 0 && z < 0) { const u = Math.atan2(z, x) / 6.2832 * 60; return r > 23 && r < 28 && Math.abs(u - Math.round(u)) < 0.13 && Math.round(u) % 5 === 0 ? PB.YELLOW : r > 14 && r < 15.2 ? PB.YELLOW : PB.TABLE; }
  if (x < 0) return (Math.floor(x / 2) + Math.floor(z / 2)) % 5 === 0 ? PB.PLUM : PB.ROOF;
  return PB.FELT;
}

/** A toy house, half of them stopped where the child was called away. */
export function toyHouse(m: RiftMap, x: number, y: number, z: number, w: number, d: number, h: number, n: number, built = 1, up = 1): void {
  const col = PAINT[n % 5], Y = (k: number): number => y + (up > 0 ? k : -1 - k), roof = Math.ceil(Math.min(w, d) / 2) + 1;
  for (let i = 0; i < w; i++) for (let j = 0; j < d; j++) for (let k = 0; k < h; k++) {
    const ex = i === 0 || i === w - 1, ez = j === 0 || j === d - 1;
    if (!ex && !ez && k < h - 1) continue;
    const done = (k + 0.5) / (h + roof) < built, corner = ex && ez;
    if (!done) { if (corner || (k === h - 1 && (ex || ez))) m.put(x + i, Y(k), z + j, PB.LINES); continue; }
    const mid = ex ? j : i, win = !corner && k % 3 === 1 && mid % 2 === 1 && k < h - 1;
    m.put(x + i, Y(k), z + j, win ? PB.WINDOW : corner ? PB.BLANK : col);
  }
  for (let k = 0; k < roof; k++) for (let i = k - 1; i <= w - k; i++) for (let j = k - 1; j <= d - k; j++) {
    const rim = i === k - 1 || i === w - k || j === k - 1 || j === d - k;
    if (!rim) continue;
    const done = (h + k + 0.5) / (h + roof) < built;
    if (done) m.put(x + i, Y(h + k), z + j, PB.ROOF); else if ((i === k - 1 || i === w - k) && (j === k - 1 || j === d - k)) m.put(x + i, Y(h + k), z + j, PB.LINES);
  }
}

export function clearing(m: RiftMap): void {
  const R = Math.ceil(WIDE + 2);
  for (let x = -R; x <= R; x++) for (let z = -R; z <= R; z++) {
    const r = Math.hypot(x + 0.5, z + 0.5);
    if (r > WIDE + 2) continue;
    m.put(x, GY - 1, z, patch(x, z)); if (r < WIDE) m.put(x, GY - 2, z, PB.BLANK);
    // a low rim of blocks set down one by one, with gaps left
    if (r > WIDE) for (let k = 0, h = 1 + Math.floor(rnd(x, z) * 2.4); k < h; k++) if (rnd(x + 9, z + k) > 0.12) m.put(x, GY + k, z, rnd(x, z + 5) < 0.45 ? PB.BLANK : PAINT[Math.floor(rnd(x + 3, z) * 5)]);
  }
  // the other ground, face down
  for (let x = -OVER; x <= OVER; x++) for (let z = -OVER; z <= OVER; z++) {
    const r = Math.hypot(x + 0.5, z + 0.5);
    if (r > OVER) continue;
    m.put(x, SKY, z, r > OVER - 1.2 ? PAINT[Math.floor(rnd(z, x) * 5)] : (Math.floor(x / 3) + Math.floor(z / 3)) % 2 ? PB.BLANK : PB.ROOF);
    if (r > OVER - 1.2 && rnd(x, z) < 0.6) m.put(x, SKY - 1, z, PB.BLANK);
  }
  // houses round about, on shelves of their own, some of them only begun
  for (let i = 0; i < 16; i++) {
    const a = i / 16 * 6.2832 + 0.2, r = 40 + rnd(i, 1) * 5, w = 5 + Math.floor(rnd(i, 2) * 3), h = 4 + Math.floor(rnd(i, 3) * 6), x = Math.round(Math.cos(a) * r - w / 2), z = Math.round(Math.sin(a) * r - w / 2), y = GY - 3 + Math.floor(rnd(i, 4) * 4);
    for (let k = -2; k <= w + 1; k++) for (let j = -2; j <= w + 1; j++) if (rnd(x + k, z + j) > ((k < 0 || j < 0 || k >= w || j >= w) ? 0.3 : 0)) m.put(x + k, y - 1, z + j, PB.FELT);
    toyHouse(m, x, y, z, w, w, h, i, [1, 0.55, 1, 0.75, 0.3][i % 5]);
  }
  m.mark('camp:clearing', 0.5, GY, 22.5, 0);
  m.mark('exit:4', 0.5, GY, 0.5);
}
