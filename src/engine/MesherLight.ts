// The mesher's light: two flood fills over the chunk plus a 15-block margin
// (light travels 15 steps, so nothing further out can matter). Sky light starts
// in every column's open sky and spills under overhangs and into caves; block
// light starts at the torches and glowing blocks, soul flames apart from the
// warm ones. Pure typed-array work: per-column tables stand in for the chunk
// lookups, and a cell is only read from its chunk once the light really gets
// further there.

import { CX, CY } from './Chunk';
import { ID_LIMIT, OPAQUE_LUT } from './Blocks';

export const SKY_LEVEL = 15;
export const TORCH_LEVEL = 14;

// The region, laid out column-major (y innermost) so a column's open sky is
// one fill() call.
export const RX0 = -15, RX1 = 30;
export const RW = RX1 - RX0 + 1; // 46
/** Warm block light, sky light, soul-fire light (0..15 per cell). The light a
 *  cell gets is the brighter of warm and soul; its colour is the mix. */
export const TORCHR = new Uint8Array(RW * RW * CY);
export const SKYR = new Uint8Array(RW * RW * CY);
export const SOULR = new Uint8Array(RW * RW * CY);

export function regionIdx(rx: number, rz: number, y: number): number {
  return ((rz - RX0) * RW + (rx - RX0)) * CY + y;
}

const QLEN = 1 << 17;
const QMASK = QLEN - 1;
const QUEUE = new Int32Array(QLEN);
let qTail = 0;

export interface LightChunk { data: Uint16Array; heightmap: ArrayLike<number> }

// Per column: which of the nine chunks it is in, its index bits there, how far
// it lies outside the box the mesh samples (chunk + 1 rim), and which sides
// have a neighbour inside the region.
const COLS = RW * RW;
const COL_REF = new Uint8Array(COLS);
const COL_BASE = new Uint8Array(COLS);
const COL_OUT = new Uint8Array(COLS);
const COL_SIDES = new Uint8Array(COLS);
for (let c = 0; c < COLS; c++) {
  const rx = (c % RW) + RX0, rz = ((c / RW) | 0) + RX0;
  COL_REF[c] = (rx >> 4) + 1 + ((rz >> 4) + 1) * 3;
  COL_BASE[c] = (rx & 15) | ((rz & 15) << 4);
  COL_OUT[c] = (rx < -1 ? -1 - rx : rx > 16 ? rx - 16 : 0) + (rz < -1 ? -1 - rz : rz > 16 ? rz - 16 : 0);
  COL_SIDES[c] = (rx < RX1 ? 1 : 0) | (rx > RX0 ? 2 : 0) | (rz < RX1 ? 4 : 0) | (rz > RX0 ? 8 : 0);
}
/** what light passes: 0 = opaque, 1 = clear */
const CLEAR = new Uint8Array(ID_LIMIT);
let clearReady = false;

let D: (Uint16Array | null)[] = [];

/** Point the tables at a chunk's 3x3 neighbourhood. */
function useRefs(refs: readonly (LightChunk | undefined)[]): void {
  if (!clearReady) { for (let i = 0; i < ID_LIMIT; i++) CLEAR[i] = OPAQUE_LUT[i] ? 0 : 1; clearReady = true; }
  D = refs.map((c) => (c ? c.data : null));
}

/** Seed one source (ignored outside the region, or where it is brighter already). */
export function seedLight(arr: Uint8Array, rx: number, rz: number, y: number, level: number): void {
  if (rx < RX0 || rx > RX1 || rz < RX0 || rz > RX1) return;
  const ri = regionIdx(rx, rz, y);
  if (arr[ri] < level) { arr[ri] = level; if (qTail < QLEN - 1) QUEUE[qTail++] = ri; }
}

export const LAVA_LEVEL = 14;
const LAVA = new WeakMap<Uint16Array, { ver: number; at: number[] }>();
/** The cells of a chunk where lava meets the open (that is where it gives light):
 *  looked up once for each version of the chunk. */
export function openLava(data: Uint16Array, ver: number, lava: number): readonly number[] {
  const kept = LAVA.get(data);
  if (kept && kept.ver === ver) return kept.at;
  const at: number[] = [], open = (id: number): boolean => id !== lava && !OPAQUE_LUT[id];
  for (let i = data.indexOf(lava); i >= 0; i = data.indexOf(lava, i + 1)) {
    const x = i & 15, z = (i >> 4) & 15;
    if ((i + 256 < data.length && open(data[i + 256])) || x === 0 || x === 15 || z === 0 || z === 15 || // (what lies across the border isn't known here)
      open(data[i - 1]) || open(data[i + 1]) || open(data[i - 16]) || open(data[i + 16])) at.push(i);
  }
  LAVA.set(data, { ver, at });
  return at;
}

/** Clear a block-light array before seeding it. */
export function beginLight(arr: Uint8Array, refs: readonly (LightChunk | undefined)[]): void {
  useRefs(refs);
  arr.fill(0);
  qTail = 0;
}

/** Spread everything seeded in `arr`: one level less per block. */
export function floodLight(arr: Uint8Array): void {
  const q = QUEUE, clear = CLEAR, d = D;
  let head = 0, tail = qTail;
  while (head !== tail) {
    const ri = q[head]; head = (head + 1) & QMASK;
    const nl = arr[ri] - 1;
    if (nl <= 0) continue;
    const col = (ri / CY) | 0, y = ri - col * CY;
    // light that can no longer reach the sampled box by walking there can't
    // change any sampled cell: it stops here
    const out = COL_OUT[col];
    if (nl > out) {
      const data = d[COL_REF[col]]!, base = COL_BASE[col];
      if (y + 1 < CY && arr[ri + 1] < nl && clear[data[base | ((y + 1) << 8)]]) {
        arr[ri + 1] = nl;
        if (((tail + 1) & QMASK) !== head) { q[tail] = ri + 1; tail = (tail + 1) & QMASK; }
      }
      if (y > 0 && arr[ri - 1] < nl && clear[data[base | ((y - 1) << 8)]]) {
        arr[ri - 1] = nl;
        if (((tail + 1) & QMASK) !== head) { q[tail] = ri - 1; tail = (tail + 1) & QMASK; }
      }
    }
    const sides = COL_SIDES[col];
    for (let s = 0; s < 4; s++) {
      if (!(sides & (1 << s))) continue;
      const dc = s === 0 ? 1 : s === 1 ? -1 : s === 2 ? RW : -RW;
      const ni = ri + dc * CY;
      if (arr[ni] >= nl) continue;
      const nc = col + dc;
      if (nl <= COL_OUT[nc]) continue;
      const nd = d[COL_REF[nc]];
      if (nd === null || !clear[nd[COL_BASE[nc] | (y << 8)]]) continue;
      arr[ni] = nl;
      if (((tail + 1) & QMASK) !== head) { q[tail] = ni; tail = (tail + 1) & QMASK; }
    }
  }
  qTail = 0;
}

const COL_H = new Uint8Array(COLS); // CY for a missing chunk

/** Sky light: every cell at or above its column's heightmap sees the sky (15);
 *  from there it spills sideways and down through anything not opaque. */
export function skyLight(refs: readonly (LightChunk | undefined)[]): void {
  useRefs(refs);
  SKYR.fill(0);
  qTail = 0;
  for (let c = 0; c < COLS; c++) {
    const r = refs[COL_REF[c]];
    const b = COL_BASE[c];
    COL_H[c] = r ? r.heightmap[(b >> 4) * CX + (b & 15)] : CY;
  }
  for (let c = 0; c < COLS; c++) {
    const h = COL_H[c];
    if (h >= CY || !refs[COL_REF[c]]) continue;
    const base = c * CY, sides = COL_SIDES[c];
    SKYR.fill(SKY_LEVEL, base + h, base + CY);
    // seed the sky cells that can spill: the lowest one (down into leaves /
    // water) and those beside a taller neighbour column (under its overhang)
    let top = h;
    if (sides & 1 && COL_H[c + 1] > top) top = COL_H[c + 1];
    if (sides & 2 && COL_H[c - 1] > top) top = COL_H[c - 1];
    if (sides & 4 && COL_H[c + RW] > top) top = COL_H[c + RW];
    if (sides & 8 && COL_H[c - RW] > top) top = COL_H[c - RW];
    if (top > CY) top = CY;
    for (let y = h; y < top || y === h; y++) if (qTail < QLEN - 1) QUEUE[qTail++] = base + y;
  }
  floodLight(SKYR);
}
