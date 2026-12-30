// The ground, rock, wood and leaf materials, painted as shapes rather than
// noise: clods, pebbles, slabs, plates, blades and leaves, each lit from the top
// left and shaded to the lower right in a short colour ramp with cool shadows
// and warm lights. Darker always means deeper, because the relief of the
// material shading is read off these pixels.

import { mulberry32 } from './Noise';
import { Px, clampI, hex, mixC, pal, tileNoise, type RGB } from './TexturesKit';

/** 16x16 wrapping map of ramp steps; painters work in steps and pick colours last. */
export class Steps {
  v = new Float32Array(256);
  constructor(fill = 0) { this.v.fill(fill); }
  at(x: number, y: number): number { return this.v[((y & 15) << 4) | (x & 15)]; }
  set(x: number, y: number, s: number): void { this.v[((y & 15) << 4) | (x & 15)] = s; }
  add(x: number, y: number, s: number): void { this.v[((y & 15) << 4) | (x & 15)] += s; }
  each(fn: (x: number, y: number, s: number) => number): this {
    for (let i = 0; i < 256; i++) this.v[i] = fn(i & 15, i >> 4, this.v[i]);
    return this;
  }
  /** Whole steps only, and no lone pixels: each joins the closest neighbour's step. */
  clean(): this {
    const v = this.v, o = new Float32Array(256);
    for (let i = 0; i < 256; i++) o[i] = v[i] = Math.round(v[i]);
    for (let i = 0; i < 256; i++) {
      const x = i & 15, y = i >> 4, s = v[i];
      let best = 99, to = s;
      for (let k = 0; k < 4; k++) {
        const n = this.at(x + (k === 0 ? 1 : k === 1 ? -1 : 0), y + (k === 2 ? 1 : k === 3 ? -1 : 0));
        const d = Math.abs(n - s);
        if (d < best) { best = d; to = n; }
      }
      o[i] = to;
    }
    this.v = o;
    return this;
  }
  px(ramp: RGB[]): Px { return new Px().fill((x, y) => ramp[clampI(this.at(x, y) + 0.5, ramp.length)]); }
}

/** Evenly spread wrapping cells: which cell each pixel is in, its offset from the
 *  cell's middle and how far it is from the border. kx / ky stretch the cells. */
export interface Cells { n: number; id: Uint8Array; dx: Float32Array; dy: Float32Array; edge: Float32Array; r: number }
export function cells(seed: number, n: number, kx = 1, ky = 1, grid = 0): Cells {
  const r = mulberry32(seed);
  const px: number[] = [], py: number[] = [];
  const near = (x: number, y: number, i: number): number => {
    let dx = Math.abs(x - px[i]), dy = Math.abs(y - py[i]);
    if (dx > 8) dx = 16 - dx; if (dy > 8) dy = 16 - dy;
    return (dx * kx) ** 2 + (dy * ky) ** 2;
  };
  for (let i = 0; i < n; i++) {
    // best of a few tries, so no two middles crowd each other
    let bx = 0, by = 0, bd = -1;
    for (let t = 0; t < 8 - grid; t++) {
      const x = r() * 16, y = r() * 16;
      let d = 1e9;
      for (let j = 0; j < i; j++) d = Math.min(d, near(x, y, j));
      if (d > bd) { bd = d; bx = x; by = y; }
    }
    px.push(bx); py.push(by);
  }
  const c: Cells = { n, id: new Uint8Array(256), dx: new Float32Array(256), dy: new Float32Array(256), edge: new Float32Array(256), r: Math.sqrt((256 * kx * ky) / n / Math.PI) };
  for (let k = 0; k < 256; k++) {
    const x = (k & 15) + 0.5, y = (k >> 4) + 0.5;
    let d1 = 1e9, d2 = 1e9, b = 0;
    for (let i = 0; i < n; i++) { const d = near(x, y, i); if (d < d1) { d2 = d1; d1 = d; b = i; } else if (d < d2) d2 = d; }
    let dx = x - px[b], dy = y - py[b];
    if (dx > 8) dx -= 16; else if (dx < -8) dx += 16;
    if (dy > 8) dy -= 16; else if (dy < -8) dy += 16;
    c.id[k] = b; c.dx[k] = dx * kx; c.dy[k] = dy * ky; c.edge[k] = Math.sqrt(d2) - Math.sqrt(d1);
  }
  return c;
}

/** Rounded lumps in cells: each its own tone, lit on the upper left and shaded on
 *  the lower right, with a dark gap where `gap` > 0. */
export function lumps(c: Cells, seed: number, o: { tone: number; vary: number; light: number; gap?: number; gapStep?: number }): Steps {
  const r = mulberry32(seed), t = Array.from({ length: c.n }, () => o.tone + (r() - 0.5) * 2 * o.vary);
  const s = new Steps();
  for (let k = 0; k < 256; k++) {
    s.v[k] = o.gap && c.edge[k] < o.gap ? o.gapStep ?? 0 : t[c.id[k]] - ((c.dx[k] * 0.6 + c.dy[k] * 1.25) / c.r) * o.light;
  }
  return s;
}

/** A crack: a dark line walking across the tile with a lit lip under it. */
export function crack(s: Steps, x: number, y: number, path: string, dark: number, lip: number): void {
  for (const ch of path) {
    s.set(x, y, dark);
    if (s.at(x, y + 1) > dark) s.set(x, y + 1, Math.max(s.at(x, y + 1), lip));
    if (ch === 'r') x++; else if (ch === 'l') x--; else if (ch === 'd') y++; else if (ch === 'e') { x++; y++; } else if (ch === 'w') { x--; y++; } else if (ch === 'u') { x++; y--; }
  }
}

/** Stamp rows of digits as ramp steps ('.' leaves the pixel, '+'/'-' nudge it). */
export function stamp(s: Steps, x: number, y: number, rows: string[], flip = false): void {
  rows.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) {
      const ch = row[flip ? row.length - 1 - i : i];
      if (ch === '.') continue;
      if (ch === '+') s.add(x + i, y + j, 1); else if (ch === '-') s.add(x + i, y + j, -1);
      else s.set(x + i, y + j, ch.charCodeAt(0) - 48);
    }
  });
}

/** `n` points spread over the tile on a jittered grid, top row first. */
function scatter(seed: number, cols: number, rows: number): [number, number, number][] {
  const r = mulberry32(seed), out: [number, number, number][] = [];
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    out.push([Math.floor(((i + (j & 1) * 0.5 + r() * 0.9) * 16) / cols), Math.floor(((j + r() * 0.8) * 16) / rows), r()]);
  }
  return out;
}

// --- rock -----------------------------------------------------------------------

export const STONE_R = pal(['#52555d', '#62656c', '#707278', '#7c7d80', '#888888', '#959490', '#a4a29b']);

/** Broad flat slabs of rock, each tilted its own way, with a few open cracks. */
export function slabs(seed: number, o: { n: number; tone: number; tilt: number; vary?: number; kx?: number; ky?: number; rim?: number; cracks?: [number, number, string][]; dark?: number; lip?: number }): Steps {
  const c = cells(seed, o.n, o.kx ?? 0.8, o.ky ?? 1.35), r = mulberry32(seed + 1);
  const gx: number[] = [], gy: number[] = [], t: number[] = [];
  for (let i = 0; i < o.n; i++) { const a = r() * 6.28; gx.push(Math.cos(a)); gy.push(Math.sin(a)); t.push(o.tone + (r() - 0.5) * 2 * (o.vary ?? 0.6)); }
  const s = new Steps(), rim = o.rim ?? 1;
  for (let k = 0; k < 256; k++) {
    const i = c.id[k], x = k & 15, y = k >> 4;
    let v = t[i] - ((c.dx[k] * gx[i] + c.dy[k] * gy[i]) / c.r) * o.tilt;
    // the upper left rim of a slab catches light, the lower right one falls away
    const up = c.id[(((y - 1) & 15) << 4) | x], left = c.id[(y << 4) | ((x - 1) & 15)];
    const down = c.id[(((y + 1) & 15) << 4) | x], right = c.id[(y << 4) | ((x + 1) & 15)];
    if (up !== i && t[up] < t[i] + 0.5) v += rim; else if (left !== i && t[left] < t[i]) v += rim * 0.6;
    if (down !== i && t[down] < t[i] + 0.5) v -= rim; else if (right !== i && t[right] < t[i]) v -= rim * 0.6;
    s.v[k] = v;
  }
  s.clean();
  for (const [x, y, p] of o.cracks ?? []) crack(s, x, y, p, o.dark ?? 0, o.lip ?? o.tone + 1);
  return s;
}

const STONE_CRACKS: [number, number, string][][] = [
  [[2, 5, 'rrerr'], [10, 12, 'rrurr']],
  [[9, 3, 'rrrdr'], [1, 11, 'reerr']],
  [[4, 8, 'rrurrr']],
  [[12, 6, 'wdlwl'], [3, 14, 'rrr']],
];
export function stonePx(n = 0): Px {
  return slabs(1103 + n * 37, { n: 7, tone: 3.1, tilt: 0.9, vary: 0.75, cracks: STONE_CRACKS[n & 3], dark: 1, lip: 4 }).px(STONE_R);
}

export const COBBLE_R = pal(['#43454d', '#5a5d65', '#6d7076', '#7f8185', '#8f8f8f', '#a09f9a', '#b3b1a8']);
export const cobbleSteps = (seed = 1201): Steps => {
  // round field stones bedded in dark earth
  const c = cells(seed, 10, 1, 1.12);
  return lumps(c, seed + 1, { tone: 3.6, vary: 0.8, light: 1.35, gap: 1.05 });
};

const GRAVEL_R = pal(['#4b4745', '#625d5a', '#777270', '#8a8582', '#9c9792', '#b0aaa2']);
export function gravelPx(n = 0): Px {
  const seed = 1301 + n * 41, c = cells(seed, 21), r = mulberry32(seed + 5);
  const s = lumps(c, seed + 1, { tone: 2.9, vary: 0.7, light: 1.2, gap: 0.62 });
  // some pebbles are flint blue, some rusty
  const hue = Array.from({ length: c.n }, () => { const v = r(); return v < 0.2 ? 1 : v < 0.36 ? 2 : 0; });
  const p = s.px(GRAVEL_R), blue = hex('#6d7a8c'), rust = hex('#a06a45');
  return p.fill((x, y) => {
    const h = hue[c.id[(y << 4) | x]], col = p.get(x, y);
    return h && s.at(x, y) > 0.5 ? mixC(col, h === 1 ? blue : rust, 0.32) : col;
  });
}

// --- soil and ground cover ---------------------------------------------------------

export const DIRT_R = pal(['#4a3228', '#5d3f2e', '#704d36', '#815b3f', '#91694a', '#a37a57']);
export function dirtPx(n = 0): Px {
  const seed = 1401 + n * 43, c = cells(seed, 17, 0.9, 1.15), r = mulberry32(seed + 7);
  const s = lumps(c, seed + 1, { tone: 2.6, vary: 0.65, light: 1.0 }).clean();
  // dark hollows between a few clods
  for (let k = 0; k < 256; k++) if (c.edge[k] < 0.55 && c.dx[k] + c.dy[k] > 0 && c.id[k] % 3 !== 0) s.v[k] = Math.min(s.v[k], 1);
  const p = s.px(DIRT_R);
  // here and there a buried stone or a bit of root
  const x = 3 + ((r() * 10) | 0), y = 3 + ((r() * 10) | 0);
  if (n === 1) { p.set(x, y, '#94867a'); p.set(x + 1, y, '#84776b'); p.set(x, y + 1, '#85776a'); p.set(x + 1, y + 1, '#6a5d53'); p.set(x + 2, y + 1, '#4a3228'); p.set(x + 1, y + 2, '#4a3228'); }
  else if (n === 2) { for (let i = 0; i < 4; i++) { p.set(x + i, y + (i >> 1), '#a07c56'); p.set(x + i, y + 1 + (i >> 1), '#523628'); } }
  return p;
}

export const GRASS_R = pal(['#4a7440', '#568546', '#61934b', '#6da152', '#7bae5b', '#8dbd69']);
/** Blades seen from above: curved strokes, dark at the root, light at the tip. */
export function bladeSteps(seed: number, cols: number, rows: number, base: number, tip: number): Steps {
  const r = mulberry32(seed + 3), sw = tileNoise(seed + 7, 3);
  // tufts stand a little higher in soft patches
  const s = new Steps().each((x, y) => (sw(x, y) > 0.55 ? base + 1 : base));
  for (const [x, y, v] of scatter(seed, cols, rows)) {
    const lean = v < 0.4 ? -1 : v < 0.8 ? 1 : 0, t = tip - (r() < 0.6 ? 1 : 0), len = 2 + ((r() * 2.6) | 0);
    for (let k = 0; k < len; k++) s.set(x + (k === 0 ? lean : 0), y + k, Math.max(base, t - (k > 1 ? 1 : 0)));
    s.set(x, y + len, base - 1); s.set(x + (lean || 1), y + len, base - 1);
  }
  return s;
}
export function grassTopPx(n = 0): Px {
  return bladeSteps(1501 + n * 47, 5, 5, 2, 5).px(GRASS_R);
}

/** Dirt under a fringe of `lip` colours that hangs down in tufts; both ends sit at
 *  the same depth, so neighbours always meet. `strands` lengthens some tufts. */
export function fringe(under: Px, seed: number, lip: RGB[], depths: number[], tuft = true): Px {
  const r = mulberry32(seed), p = under;
  const cover = tuft ? bladeSteps(seed + 1, 7, 7, 2, lip.length - 1) : new Steps(3).each((x, y) => 3 + (tileNoise(seed + 1, 4)(x, y) > 0.5 ? 1 : 0));
  for (let x = 0; x < 16; x++) {
    const d = depths[x], next = depths[(x + 1) & 15], prev = depths[(x + 15) & 15];
    for (let y = 0; y < d; y++) {
      let i = cover.at(x, y);
      if (y === 0) i = Math.max(i, lip.length - 2);
      if (y >= d - 1) i = 0; else if (y === d - 2 && r() < 0.6) i = Math.min(i, 1);
      if (y >= Math.min(prev, next) && y < d - 1) i = prev < d ? lip.length - 2 : 2; // hanging tufts stand proud
      p.set(x, y, lip[clampI(i, lip.length)]);
    }
    p.mul(x, d, 0.72);
    if (next < d || prev < d) p.mul(x, d + 1, 0.9);
  }
  return p;
}
const GRASS_FRINGE = [[3, 4, 4, 3, 5, 5, 3, 3, 4, 6, 4, 3, 3, 5, 4, 3], [3, 3, 5, 4, 3, 4, 4, 6, 5, 3, 3, 4, 3, 3, 5, 3]];
const SNOW_FRINGE = [[4, 4, 5, 5, 4, 3, 3, 4, 5, 6, 5, 4, 4, 3, 4, 4], [4, 3, 3, 4, 5, 5, 4, 4, 3, 4, 6, 6, 5, 4, 4, 4]];
export const grassSidePx = (n = 0, lip: RGB[]): Px => fringe(dirtPx(n), 1601 + n * 13, lip, GRASS_FRINGE[n & 1]);

export const SNOW_R = pal(['#bfd2e6', '#d3e1ee', '#e3edf4', '#f0f5f8', '#fafbfa', '#ffffff']);
export function snowPx(n = 0): Px {
  // wind-packed drifts: long low swells, blue on the far side, the odd glint
  const seed = 1701 + n * 53, c = cells(seed, 6, 0.55, 1.3), r = mulberry32(seed + 3);
  const s = lumps(c, seed + 1, { tone: 3.3, vary: 0.3, light: 0.75 }).clean();
  for (let i = 0; i < 4; i++) { const x = (r() * 16) | 0, y = (r() * 16) | 0; s.set(x, y, 5); s.set(x + 1, y, 5); s.set(x + 1, y + 1, 2); }
  return s.px(SNOW_R);
}
export const snowSidePx = (n = 0): Px => fringe(dirtPx(n), 1751 + n, SNOW_R, SNOW_FRINGE[n & 1], false);

export const SAND_R = pal(['#cbb581', '#d6c18c', '#dfcc97', '#e6d5a2', '#eddeae', '#f6eabf']);
/** Wind ripples: short crescents, lit along the crest and shaded in the lee. */
export function sandPx(n = 0, ramp = SAND_R): Px {
  const seed = 1801 + n * 59, r = mulberry32(seed), s = new Steps(3);
  const sw = tileNoise(seed + 9, 2, 3);
  s.each((x, y) => 2.6 + sw(x, y) * 1.1).clean();
  for (const [x, y, v] of scatter(seed + 1, 3, 4)) {
    const len = 4 + ((v * 5) | 0), bow = r() < 0.5 ? 0 : 1;
    for (let i = 0; i < len; i++) {
      const yy = y + (bow ? (i > 0 && i < len - 1 ? 0 : 1) : (i > len / 2 ? 1 : 0));
      if (i > 0 && i < len - 1) s.set(x + i, yy, 4);
      s.set(x + i, yy + 1, i === 0 || i === len - 1 ? 2 : 1);
    }
  }
  return s.px(ramp);
}

// --- wood ---------------------------------------------------------------------------

/** Bark in standing plates split by furrows. `ky` near 0.2 = long strips, 0.6 = scales. */
export function barkPx(ramp: RGB[], seed: number, o: { n?: number; ky?: number; gap?: number; light?: number; vary?: number } = {}): Px {
  const c = cells(seed, o.n ?? 9, 1, o.ky ?? 0.3), m = (ramp.length - 1) / 2;
  const s = lumps(c, seed + 1, { tone: m + 0.35, vary: o.vary ?? 0.6, light: o.light ?? 1.15, gap: o.gap ?? 0.5, gapStep: 0.6 });
  // the grain runs down each plate
  const g = tileNoise(seed + 2, 16, 3);
  return s.each((x, y, v) => (v > 0 ? v + (g(x, y) > 0.72 ? -0.8 : 0) : 0)).clean().px(ramp);
}

/** Sawn end: a ring of bark, round growth rings and a drying crack from the heart. */
export function ringsPx(bark: RGB[], wood: RGB[], seed: number): Px {
  const n = tileNoise(seed, 5), r = mulberry32(seed + 1), p = new Px();
  const cx = 7.1 + r() * 0.8, cy = 7.2 + r() * 0.8, B = bark.length, W = wood.length;
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const ox = Math.abs(x - 7.5), oy = Math.abs(y - 7.5), out = Math.max(ox, oy), round = Math.hypot(ox, oy);
    if (out > 7 || round > 8.9) { p.set(x, y, bark[clampI((x + y < 15 ? B - 2 : 1) + (n(y, x) > 0.6 ? 1 : 0), B)]); continue; }
    if ((out > 6 && round > 7.6) || round > 8) { p.set(x, y, bark[1]); continue; }
    const d = Math.hypot(x - cx, y - cy) + (n(x, y) - 0.5) * 0.9;
    const ring = d % 2.3;
    p.set(x, y, ring < 0.85 && d > 1 ? wood[0] : d < 1 ? wood[0] : wood[clampI(ring < 1.6 ? W - 1 : W - 2, W)]);
  }
  // the crack, dark and running out to the lower right
  const a = seed % 2 ? 1 : 0;
  for (let i = 1; i < 5; i++) p.set(8 + i, 8 + ((i * (a ? 0.4 : 0.8)) | 0), mixC(wood[0], [0, 0, 0], 0.3));
  return p;
}

/** Four boards a tile, of uneven widths but with a seam at half height (slabs and
 *  stairs cut there): long grain lines and one knot. */
export function planksPx(ramp: RGB[], seam: RGB, seed = 1901, n = 0): Px {
  const r = mulberry32(seed + n * 71), p = new Px(), W = ramp.length;
  const rows = [[0, 5], [5, 3], [8, 4], [12, 4]], joints = n ? [12, 4, 7, 1] : [3, 9, 14, 6];
  rows.forEach(([y0, h], b) => {
    const tone = W / 2 - 0.4 + [0.5, -0.4, 0.1, -0.7][(b + n * 2) & 3];
    for (let y = 0; y < h; y++) for (let x = 0; x < 16; x++) {
      const i = y === h - 1 ? -1 : tone + (y === 0 ? 1.3 : 0);
      p.set(x, y0 + y, i < 0 ? seam : ramp[clampI(i, W)]);
    }
    // grain: a line or two that wander along the board
    let gy = 1 + ((r() * Math.max(1, h - 2)) | 0), x = (r() * 16) | 0;
    for (let k = 0, len = 9 + ((r() * 5) | 0); k < len; k++, x++) {
      if (y0 + gy < y0 + h - 1) p.set(x, y0 + gy, ramp[clampI(tone - 1, W)]);
      if (r() < 0.12) gy = Math.max(1, Math.min(h - 2, gy + (r() < 0.5 ? 1 : -1)));
    }
    if (h > 3) for (let k = 0, x2 = x + 1 + ((r() * 3) | 0), y2 = gy === 1 ? h - 2 : 1; k < 4; k++) p.set(x2 + k, y0 + y2, ramp[clampI(tone + 1, W)]);
    const j = joints[b];
    for (let y = 0; y < h - 1; y++) { p.set(j, y0 + y, seam); p.set(j + 1, y0 + y, ramp[clampI(tone + 1.6, W)]); }
  });
  // a knot in the widest board, the grain bending round it
  const kx = n ? 5 : 10, dark = ramp[0], ring = ramp[clampI(W / 2 - 1.4, W)];
  p.set(kx, 2, dark); p.set(kx + 1, 2, mixC(dark, seam, 0.5));
  for (const [a, b] of [[-1, 2], [2, 2], [0, 1], [1, 1], [0, 3], [1, 3]]) p.set(kx + a, b, ring);
  return p;
}

// --- leaves -------------------------------------------------------------------------

/** One leaf, as ramp steps; drawn mirrored half the time. */
export const LEAF = {
  oak: [['.54.', '5432', '.32.'], ['54.', '432', '.2.'], ['.5', '43', '32']],
  round: [['54', '43'], ['.4', '43', '2.'], ['5.', '43']],
  broad: [['.554.', '54433', '.4332', '..22.'], ['554', '4432', '.332']],
  star: [['.5.', '545', '.43', '4.2'], ['5.4', '.44', '432']],
  needle: [['5...', '.43.', '..32'], ['54..', '..43'], ['5.', '4.', '.3', '.2']],
};

/** A crown of leaves gathered in boughs: each bough is lit on its upper left and falls
 *  into shade on the lower right, where the see-through gaps are (`holes` = how wide). */
export function leavesPx(ramp: RGB[], seed: number, shapes: string[][], cols: number, rows: number, holes: number, boughs = 6): Px {
  const s = new Steps(0), r = mulberry32(seed), c = cells(seed + 3, boughs, 0.9, 1.1), top = ramp.length - 1;
  for (const pass of [0, 1]) for (const [x, y, v] of scatter(seed + 1 + pass, cols + 1 - pass, rows + 1 - pass)) {
    const k = (((y + 1) & 15) << 4) | ((x + 1) & 15), sh = shapes[(v * shapes.length) | 0], flip = r() < 0.5;
    const down = Math.round(0.9 + ((c.dx[k] * 0.7 + c.dy[k] * 1.2) / c.r) * 1.7 + (pass ? -0.2 : 1) + (r() - 0.5) * 0.7);
    if (pass) sh.forEach((row, j) => { for (let i = 0; i < row.length; i++) if (row[i] !== '.') s.add(x + i + 1, y + j + 1, -1); });
    sh.forEach((row, j) => {
      for (let i = 0; i < row.length; i++) {
        const ch = row[flip ? row.length - 1 - i : i];
        if (ch !== '.') s.set(x + i, y + j, Math.max(1, Math.min(top, ch.charCodeAt(0) - 48 - down)));
      }
    });
  }
  const p = s.px(ramp);
  for (let k = 0; k < 256; k++) if (s.v[k] <= 1 && c.edge[k] < holes && c.dx[k] + c.dy[k] > 0) p.clear(k & 15, k >> 4);
  return p;
}
