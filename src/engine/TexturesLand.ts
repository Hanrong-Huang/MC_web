// The land's own materials, in the title's hand: large calm shapes in a few flat
// tones, the dither showing where one tone goes over into the next, shadows that
// lean to plum and slate, lights that lean to cream. Every painter works on a
// smooth field of ramp steps and only then lays it down in whole tones.

import { mulberry32 } from './Noise';
import { Px, clampI, hex, mixC, pal, tileNoise, type RGB } from './TexturesKit';
import { Steps, bladeSteps, cells, lumps, type Cells } from './TexturesNature';
import { ORE_NAMES, orePx } from './TexturesBuilt';

type Make = (n: number) => Px;
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
/** Lay a field down in whole tones; only the middle of a step is dithered, so the
 *  tones stay flat and their borders are a stitch or two wide. */
function lay(s: Steps, ramp: RGB[], soft = 0.5): Px {
  return new Px().fill((x, y) => {
    const v = s.at(x, y), i = Math.floor(v), f = (v - i - 0.5) / soft + 0.5;
    return ramp[clampI(i + (f > (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16 ? 1 : 0), ramp.length)];
  });
}
const wander = (seed: number, c: number, r = c): ((x: number, y: number) => number) => tileNoise(seed, c, r);

// --- turf -------------------------------------------------------------------------------
// (shown under each biome's tint, which takes some blue and adds some red)
export const TURF_R = pal(['#35593a', '#46713f', '#568546', '#699b4e', '#7fab59', '#9fc070']);
/** tufts: short strokes that fan out of one root */
const TUFT = [['.4..4.', '.34.3.', '..343.', '..23..', '..11..'], ['4...', '34.4', '.343', '.23.', '.11.'], ['..4.', '4.3.', '343.', '.32.', '.1..'], ['4.4', '343', '121']];
function tufts(s: Steps, seed: number, n: number, up = 0): void {
  const r = mulberry32(seed), at: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    let x = 0, y = 0;
    for (let t = 0; t < 12; t++) { x = (r() * 16) | 0; y = (r() * 16) | 0; if (at.every(([a, b]) => { let dx = Math.abs(a - x), dy = Math.abs(b - y); dx = Math.min(dx, 16 - dx); dy = Math.min(dy, 16 - dy); return dx + dy > 6; })) break; }
    at.push([x, y]);
    TUFT[(r() * TUFT.length) | 0].forEach((row, j) => { for (let i2 = 0; i2 < row.length; i2++) if (row[i2] !== '.') s.set(x + i2, y + j, row.charCodeAt(i2) - 48 + up + 0.5); });
  }
}
export function turfPx(n = 0, ramp = TURF_R): Px {
  // blades seen from above, every one drawn, over soft patches of deeper and lighter green
  const s = bladeSteps(1501 + n * 47, 6, 6, 2, 5), a = wander(4101 + n * 31, 2), b = wander(4107 + n * 31, 7), t = new Steps(-9);
  s.each((x, y, v) => Math.max(0.6, v + (a(x, y) - 0.5) * 1.15 + (b(x, y) - 0.5) * 0.75));
  tufts(t, 4111 + n * 17, n === 3 ? 1 : 2);
  const p = lay(s, ramp, 0.8);
  for (let i = 0; i < 256; i++) { const v = t.v[i]; if (v > -5) p.set(i & 15, i >> 4, ramp[clampI(v, ramp.length)]); }
  return p;
}

/** A stand of grass: separate blades that arch outward, dark at the root, pale at the tip. */
const BLADES = [
  '................', '................', '..........5.....', '...5.....54.....', '...45....4......', '....4....4...5..', '.5..43..53..54..', '.45.33.543..4...',
  '..4..3.43..43.5.', '..43.3343.433.45', '5..3.323.43..34.', '45.3.2323322.33.', '.43.2223.222.3..', '..32.222.21.32..', '..22.12.121.22..', '...2.11..1..1...',
];
const bladesPx = (): Px => { const p = new Px(); BLADES.forEach((row, y) => { for (let x = 0; x < 16; x++) if (row[x] !== '.') p.set(x, y, TURF_R[clampI(row.charCodeAt(x) - 48, 6)]); }); return p; };

// --- earth -------------------------------------------------------------------------------
export const EARTH_R = pal(['#33252a', '#46332f', '#5a4236', '#6f533f', '#85674b', '#9d7f5c']);
/** Packed earth in thin leaning beds, with stones and old roots in it. */
export function earthPx(n = 0): Px {
  const a = wander(4201 + n * 37, 3, 5), b = wander(4203 + n * 37, 6, 8), c = cells(4207 + n * 37, 15, 0.8, 1.35), l = lumps(c, 4209 + n, { tone: 2.6, vary: 0.7, light: 0.95 });
  const s = new Steps().each((x, y) => l.at(x, y) + (a(x, y) - 0.5) * 1.1 + (b(x, y) - 0.5) * 0.7);
  const p = lay(s, EARTH_R, 0.5), r = mulberry32(4211 + n);
  const stone = (x: number, y: number, w: number): void => {
    for (let i = 0; i < w; i++) { p.set(x + i, y, i ? '#9b8f80' : '#857a70'); p.set(x + i, y + 1, i < w - 1 ? '#7a6f68' : '#5e5552'); p.set(x + i, y + 2, EARTH_R[0]); }
    p.set(x + w, y + 1, EARTH_R[0]);
  };
  const root = (x: number, y: number, len: number, d: number): void => { for (let i = 0; i < len; i++) { const yy = y + Math.round(Math.sin(i * 0.7 + d) * 0.9) + (i >> 2); p.set(x + i, yy, i % 5 === 4 ? '#8a6e50' : '#a78a63'); p.set(x + i, yy + 1, EARTH_R[1]); } };
  if (n === 0) stone(10, 4, 3); else if (n === 1) { stone(3, 9, 3); stone(11, 2, 2); } else if (n === 2) root(4, 5, 7, r() * 3); else { stone(6, 11, 2); root(9, 3, 5, 1); }
  return p;
}
/** Turf hanging over the edge of a bank. */
const HANG = [[4, 5, 5, 4, 3, 3, 5, 7, 6, 4, 4, 3, 5, 6, 5, 4], [4, 3, 4, 6, 7, 5, 4, 3, 3, 5, 6, 4, 4, 5, 4, 3]];
const LIP: RGB[] = TURF_R.map((g): RGB => [g[0] * 0.98, g[1], g[2] * 0.86]);
function hang(under: Px, over: Steps, ramp: RGB[], depth: number[], rim: number): Px {
  for (let x = 0; x < 16; x++) {
    const d = depth[x], side = Math.min(depth[(x + 15) & 15], depth[(x + 1) & 15]);
    for (let y = 0; y < d; y++) {
      let v = over.at(x, y) - (y / d) * 1.1;
      if (y === 0) v = rim; else if (y === d - 1) v = 0.4; else if (y >= side) v = Math.max(v, 2.5);
      under.set(x, y, ramp[clampI(v + ((BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16 - 0.5) * 0.7, ramp.length)]);
    }
    under.mul(x, d, 0.62); if (side < d) under.mul(x, d + 1, 0.82);
  }
  return under;
}
const bankPx = (n = 0): Px => { const a = wander(4301 + n, 4, 3); return hang(earthPx(n), new Steps().each((x, y) => 2.4 + a(x, y) * 1.6), LIP, HANG[n & 1], 4.6); };
/** One step of a green slope: a bright lip along the edge, long grass hanging from it in
 *  strands, and under that the shaded earth of the step, so each one reads as a step. */
const STRANDS = [[9, 12, 8, 7, 10, 13, 9, 7, 8, 11, 12, 8, 6, 9, 11, 7], [8, 7, 11, 13, 9, 8, 6, 10, 12, 9, 7, 8, 12, 10, 7, 9]];
export function risePx(n = 0, ramp = TURF_R, under = earthPx(n), rim = 5): Px {
  const len = STRANDS[n & 1], r = mulberry32(4401 + n * 13), p = under, W = ramp.length;
  p.fill((x, y) => mixC(under.get(x, y), EARTH_R[0], 0.1 + 0.38 * Math.max(0, 1 - (y - len[x]) / 4) + (y === 15 ? 0.25 : 0)));
  for (let x = 0; x < 16; x++) {
    const d = len[x], prev = len[(x + 15) & 15], next = len[(x + 1) & 15], own = r() * 0.9 - 0.3;
    for (let y = 0; y < d; y++) {
      // lit at the edge, a shadow right under the lip, then each strand on its own, darker as it goes
      let v = y === 0 ? rim : y === 1 ? rim - 0.9 - (r() < 0.35 ? 1 : 0) : 3.5 + own - (y / d) * 2.5;
      if (y === 2) v -= 0.55;
      if (y > 2 && y < d - 1) { if (d > prev && y >= prev - 2) v += 0.9; else if (next > d) v -= 0.5; }
      if (y === d - 1) v = d > prev && d > next ? 2.1 : 0.6;
      p.set(x, y, ramp[clampI(v + ((BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16 - 0.5) * 0.5 + 0.5, W)]);
    }
  }
  return p;
}

// --- rock -------------------------------------------------------------------------------
export const CRAG_R = pal(['#3c3a45', '#4f4c56', '#625f66', '#767274', '#8b8682', '#a19b90', '#bab3a1']);
/** Weathered rock: broad faces that lean their own way, broken edges lit from above,
 *  cracks that go deep. `beds` > 0 lays it in courses. */
export function cragPx(seed: number, o: { n?: number; kx?: number; ky?: number; tone?: number; crack?: string[] } = {}, ramp = CRAG_R): Px {
  const c: Cells = cells(seed, o.n ?? 4, o.kx ?? 0.8, o.ky ?? 1.2), r = mulberry32(seed + 1), g = wander(seed + 3, 4, 6), fine = wander(seed + 9, 11, 14), t: number[] = [], gx: number[] = [], gy: number[] = [];
  for (let i = 0; i < c.n; i++) { const a = r() * 6.28; gx.push(Math.cos(a) * 0.7); gy.push(0.5 + Math.sin(a) * 0.5); t.push((o.tone ?? 3.1) + (r() - 0.5) * 1.0); }
  const s = new Steps(), id = (x: number, y: number): number => c.id[((y & 15) << 4) | (x & 15)];
  for (let k = 0; k < 256; k++) {
    const i = c.id[k], x = k & 15, y = k >> 4;
    let v = t[i] - ((c.dx[k] * gx[i] + c.dy[k] * gy[i]) / c.r) * 0.95 + (g(x, y) - 0.5) * 1.1 + (fine(x, y) - 0.5) * 1.15;
    if (id(x, y - 1) !== i) v += 0.7; else if (id(x - 1, y) !== i) v += 0.25;
    if (id(x, y + 1) !== i) v -= 0.8; else if (id(x + 1, y) !== i) v -= 0.4;
    s.v[k] = v;
  }
  for (const q of o.crack ?? []) { let [x, y] = q.split(',').map(Number); for (const ch of q.split(',')[2]) { s.set(x, y, 1.1); s.set(x, y + 1, Math.max(s.at(x, y + 1), 3.9)); if (ch === 'r') x++; else if (ch === 'd') y++; else if (ch === 'e') { x++; y++; } else if (ch === 'u') { x++; y--; } else if (ch === 'w') { x--; y++; } } }
  return lay(s, ramp, 0.42);
}
const CRACKS = [[], ['9,3,rrrdw'], ['5,10,rurr'], []];
export const rockPx = (n = 0): Px => cragPx(4501 + n * 41, { crack: CRACKS[n & 3] });
export const rockRamp = (c: string[], seed: number, o: Parameters<typeof cragPx>[1] = {}): Make => (n) => cragPx(seed + n * 29, o, pal(c));
/** Field stones in dark earth. */
export const FIELD_R = pal(['#413d45', '#524e55', '#656166', '#77726f', '#8f8a82', '#a69f92', '#c0b8a5']);
const fieldPx = (n = 0): Px => {
  const c = cells(4601 + n * 31, 9, 1, 1.15), g = wander(4603 + n, 6), l = lumps(c, 4605 + n, { tone: 3.5, vary: 0.75, light: 1.45, gap: 1.0 });
  return lay(l.each((x, y, v) => (v > 0 ? Math.max(1.2, v + (g(x, y) - 0.5) * 0.9) : 0.2)), FIELD_R, 0.45);
};
const SHINGLE_R = pal(['#332e33', '#4d474a', '#686163', '#827a77', '#9c938b', '#b8ad9e']);
const shinglePx = (n = 0): Px => {
  const c = cells(4701 + n * 31, 17, 0.85, 1.2), r = mulberry32(4703 + n), s = lumps(c, 4705 + n, { tone: 2.9, vary: 0.8, light: 1.25, gap: 0.7 });
  const hue = Array.from({ length: c.n }, () => r()), p = lay(s.each((_x, _y, v) => (v > 0 ? Math.max(1, v) : 0)), SHINGLE_R, 0.4), blue = hex('#6a7886'), rust = hex('#a2704c');
  return p.fill((x, y) => { const h = hue[c.id[(y << 4) | x]], col = p.get(x, y); return s.at(x, y) > 0.9 && h < 0.34 ? mixC(col, h < 0.18 ? blue : rust, 0.3) : col; });
};

// --- sand, snow, clay ----------------------------------------------------------------------
export const DUNE_R = pal(['#bd9f70', '#cdb282', '#dac493', '#e5d2a3', '#eedfb3', '#f8ecc8']);
/** Wind ripples: long low waves, a lit crest over a shaded lee. */
export function dunePx(n = 0, ramp = DUNE_R): Px {
  const a = wander(4801 + n * 23, 2, 3), b = wander(4803 + n * 23, 7, 6), s = new Steps();
  s.each((x, y) => { const w = (y + Math.sin((x / 16) * Math.PI * 2 + n * 2) * 1.5 + a(x, y) * 2.2) * (Math.PI * 2) / 5.3333; return 2.9 + Math.sin(w) * 0.6 * (0.35 + a(x + 5, y) * 0.9) + (b(x, y) - 0.5) * 0.9; });
  const p = lay(s, ramp, 0.9), r = mulberry32(4805 + n);
  for (let i = 0; i < 4; i++) { const x = (r() * 16) | 0, y = (r() * 16) | 0; p.set(x, y, ramp[5]); p.set(x + 1, y + 1, ramp[0]); }
  return p;
}
export const DRIFT_R = pal(['#8fa3bd', '#afc0d1', '#cad6de', '#dfe6e6', '#eeefe8', '#faf7ec']);
export function driftPx(n = 0): Px {
  const c = cells(4901 + n * 53, 4, 0.5, 1.3), a = wander(4903 + n, 3, 4), l = lumps(c, 4905 + n, { tone: 3.55, vary: 0.25, light: 0.7 });
  const p = lay(l.each((x, y, v) => v + (a(x, y) - 0.5) * 0.8), DRIFT_R, 0.6), r = mulberry32(4907 + n);
  for (let i = 0; i < 2; i++) { const x = (r() * 16) | 0, y = (r() * 16) | 0; p.set(x, y, '#fffdf4'); p.set(x + 1, y + 1, DRIFT_R[1]); }
  return p;
}
const SNOWY = [[5, 5, 4, 4, 5, 6, 6, 5, 4, 3, 4, 5, 7, 6, 5, 5], [4, 5, 6, 5, 4, 4, 5, 6, 7, 6, 5, 4, 3, 4, 5, 4]];
const snowBankPx = (n = 0): Px => { const a = wander(4911 + n, 3); return hang(earthPx(n), new Steps().each((x, y) => 3.7 + a(x, y) * 1.1), DRIFT_R, SNOWY[n & 1], 5); };
/** A snowy step: the white edge, blue shade under it, drifts below. */
const snowRisePx = (n = 0): Px => {
  const a = wander(4921 + n, 4, 3), b = wander(4923 + n, 7, 2), lip = SNOWY[(n + 1) & 1];
  const s = new Steps().each((x, y) => (y < 2 ? 5 : y < lip[x] ? 4.3 - y * 0.12 : y === lip[x] ? 1.1 : 2.55 - (y - lip[x]) * 0.07 + (a(x, y) - 0.5) * 1.5 + (b(x, y) - 0.5) * 0.8));
  for (let x = 0; x < 16; x++) s.set(x, 15, 1);
  return lay(s, DRIFT_R, 0.7);
};

// --- wood ------------------------------------------------------------------------------------
/** Old boards, like the ones the menus are nailed from: four to a tile, worn light
 *  along their upper edge, long grain, nails that have rusted. */
export function boardsPx(ramp: RGB[], seam: RGB, seed: number, n = 0): Px {
  const r = mulberry32(seed + n * 71), p = new Px(), W = ramp.length, g = wander(seed + 5 + n, 2, 16), f = wander(seed + 9 + n, 4, 16);
  ([[0, 5], [5, 3], [8, 4], [12, 4]] as const).forEach(([y0, h], b) => {
    const tone = W / 2 - 0.35 + [0.35, -0.55, 0.1, -0.35][(b + n * 2) & 3], j = (n ? [12, 4, 7, 1] : [3, 9, 14, 6])[b];
    for (let y = 0; y < h; y++) for (let x = 0; x < 16; x++) {
      const gr = g(x, y0 + y) - 0.5, v = y === h - 1 ? -1 : tone + gr * 1.0 + (f(x, y0 + y) - 0.5) * 0.9 + (r() < 0.12 ? -0.8 : 0) + (y === 0 ? 0.8 : 0);
      p.set(x, y0 + y, v < -0.5 ? seam : ramp[clampI(v + ((BAYER[((y0 + y) & 3) * 4 + (x & 3)] + 0.5) / 16 - 0.5) * 0.6 + 0.5, W)]);
    }
    for (let y = 0; y < h - 1; y++) { p.set(j, y0 + y, seam); p.set(j + 1, y0 + y, ramp[clampI(tone + 1.4, W)]); }
    const ny = y0 + (h > 3 ? 1 : 0); if (b % 2 === n) { p.set(j + 2, ny, mixC(ramp[0], seam, 0.4)); p.set(j + 2, ny + 1, mixC(ramp[2], hex('#9a5836'), 0.5)); }
  });
  const kx = 3 + ((r() * 9) | 0), ky = n ? 9 : 2;
  p.set(kx, ky, ramp[0]); p.set(kx + 1, ky, mixC(ramp[0], seam, 0.5)); for (const [a, b] of [[-1, 0], [2, 0], [0, -1], [1, -1]]) p.set(kx + a, ky + b, ramp[1]);
  return p;
}
/** Bark in long plates, deep furrows, light only on the upper left of each. */
export function huskPx(ramp: RGB[], seed: number, o: { n?: number; ky?: number; gap?: number } = {}): Px {
  const c = cells(seed, o.n ?? 7, 1, o.ky ?? 0.22), g = wander(seed + 2, 8, 3), m = (ramp.length - 1) / 2, l = lumps(c, seed + 1, { tone: m + 0.2, vary: 0.5, light: 1.15, gap: o.gap ?? 0.55, gapStep: 0.2 });
  return lay(l.each((x, y, v) => (v > 0.3 ? Math.max(0.9, v + (g(x, y) - 0.5) * 1.1) : 0.2)), ramp, 0.45);
}

// --- leaves ------------------------------------------------------------------------------------
/** A crown seen from outside: a few boughs, each a soft lump of leaves lit from the
 *  upper left, leaf-shaped nicks along its edge, and real gaps only in the deep shade. */
export function crownPx(ramp: RGB[], seed: number, o: { boughs?: number; kx?: number; ky?: number; leaf?: string[][]; n?: number; holes?: number } = {}): Px {
  const r = mulberry32(seed), c = cells(seed + 3, o.boughs ?? 5, o.kx ?? 0.95, o.ky ?? 1.05), W = ramp.length, a = wander(seed + 5, 5);
  const body = lumps(c, seed + 7, { tone: 2.35, vary: 0.3, light: 1.15 }).each((x, y, v) => Math.max(0.3, v + (a(x, y) - 0.5) * 0.9));
  const s = new Steps(); s.v.set(body.v);
  const leaf = o.leaf ?? [['.1.', '121', '.0.'], ['12', '01'], ['.1', '12', '0.']];
  for (let i = 0; i < (o.n ?? 15); i++) {
    const x = (r() * 16) | 0, y = (r() * 16) | 0, sh = leaf[(r() * leaf.length) | 0], flip = r() < 0.5, v = body.at(x + 1, y + 1);
    sh.forEach((row, j) => { for (let q = 0; q < row.length; q++) { const ch = row[flip ? row.length - 1 - q : q]; if (ch !== '.') s.set(x + q, y + j, Math.max(0.4, v + (ch.charCodeAt(0) - 48) * 0.85 - 0.45)); } });
  }
  const p = lay(s, ramp, 0.5), hole = o.holes ?? 0.75;
  for (let k = 0; k < 256; k++) if (c.edge[k] < hole && c.dx[k] + c.dy[k] > 0.4 && s.v[k] < 1.15 && body.v[k] < 1.5) p.clear(k & 15, k >> 4);
  void W;
  return p;
}
const crown = (cols: string[], seed: number, o: Parameters<typeof crownPx>[2] = {}): Make => (n) => crownPx(pal(cols), seed + n * 19, o);

// --- one ground meets the next ---------------------------------------------------------------------
/** A ragged lip along the upper edge of the tile, clear below: laid over a neighbour's
 *  top so that turf, snow and sand run out into each other instead of ending in a line. */
export function lipPx(src: Px, seed: number, deep: number, shadow: number): Px {
  const a = wander(seed, 4, 1), b = wander(seed + 1, 8, 1), p = new Px();
  for (let x = 0; x < 16; x++) {
    const d = Math.max(1, Math.round(1 + (a(x, 0) * 0.65 + b(x, 0) * 0.35) * deep));
    for (let y = 0; y < d; y++) p.set(x, y, src.get(x, y));
    if (shadow > 0) { p.set(x, d - 1, mixC(src.get(x, d - 1), [24, 26, 34], shadow)); }
  }
  return p;
}

export const BOARD_R = pal(['#5a4231', '#6d5139', '#816346', '#957652', '#a98a62', '#bfa076']), BOARD_SEAM = hex('#43302a');
const ores: Record<string, Make> = {};
for (const o of ORE_NAMES) if (!o.startsWith('nether')) ores[o] = () => orePx(o, rockPx(0));
const LIMB = ['#33261f', '#473529', '#5b4534', '#705641', '#88694e', '#a2815f'];

export const LAND_TILES: Record<string, Make> = {
  grass_top: (n) => turfPx(n), grass_side: bankPx, grass_rise: (n) => risePx(n), dirt: earthPx,
  tall_grass: () => bladesPx(),
  snow_top: driftPx, snow_side: snowBankPx, snow_rise: snowRisePx, sand: (n) => dunePx(n), gravel: shinglePx,
  red_sand: (n) => dunePx(n + 3, pal(['#7c3d28', '#924c30', '#a65c3a', '#b86f47', '#c98558', '#db9f70'])),
  grass_lip: (n) => lipPx(turfPx(n), 5001 + n * 7, 6, 0.35), snow_lip: (n) => lipPx(driftPx(n), 5003 + n * 7, 6, 0.22), sand_lip: (n) => lipPx(dunePx(n), 5005 + n * 7, 6, 0.12),
  // the light of a room seen through its window: every other texel, brightest low in the middle
  window_glow: () => { const p = new Px(); for (let y = 1; y < 15; y++) for (let x = 1; x < 15; x++) if ((x + y) & 1) { const d = Math.hypot(x - 7.5, (y - 9.5) * 0.9); p.set(x, y, d < 3.6 ? '#ffe2a0' : d < 6.2 ? '#f4b95e' : '#d98b3c'); } return p; },
  stone: rockPx, cobble: fieldPx, ...ores,
  andesite: rockRamp(['#3b3e49', '#4f535c', '#64686e', '#7b7e80', '#939490', '#aba9a0'], 4521, { n: 9, kx: 1, ky: 1.1, tone: 2.7 }),
  tuff: rockRamp(['#2f3236', '#43463f', '#585b50', '#6d7062', '#858775', '#9d9e89'], 4541, { n: 8, kx: 0.9, ky: 1.2, tone: 2.5 }),
  calcite: rockRamp(['#8f8a90', '#aba59f', '#c3bcb0', '#d6cfbf', '#e6dfcd', '#f4eedd'], 4551, { n: 6, tone: 3 }),
  limestone: rockRamp(['#6c6459', '#867c6c', '#9f9480', '#b6aa93', '#cabfa6', '#ddd3bb'], 4561, { n: 7, kx: 0.5, ky: 1.9, tone: 2.9 }),
  planks: (n) => boardsPx(BOARD_R, BOARD_SEAM, 5101, n),
  log_side: () => huskPx(pal(LIMB), 5201), spruce_log_side: () => huskPx(pal(['#291e1c', '#3a2b26', '#4d3a30', '#614a3b', '#785d48']), 5203, { n: 11, ky: 0.5 }),
  leaves: crown(['#22382f', '#2f4d37', '#40643f', '#557c49', '#719656', '#93b06a'], 5301),
  birch_leaves: crown(['#3b5536', '#4f6c3e', '#668347', '#809a54', '#9db166', '#bac77f'], 5311, { boughs: 6, n: 18 }),
  spruce_leaves: crown(['#14262a', '#1d3532', '#29473b', '#385b46', '#4d7153', '#688a66'], 5321, { boughs: 6, ky: 1.5, leaf: [['1..', '.21', '..0'], ['21', '.0'], ['1.', '21', '.0']], n: 17 }),
  jungle_leaves: crown(['#1c3528', '#28492f', '#396136', '#4f7a40', '#6d954e', '#92b064'], 5331, { boughs: 4, leaf: [['.12.', '1221', '.10.'], ['121', '011']], n: 12 }),
  cherry_leaves: crown(['#8a4f6c', '#a8677f', '#c28494', '#d7a2aa', '#e8c0c0', '#f6ddd6'], 5341, { boughs: 5, n: 16 }),
  maple_leaves: crown(['#4c1f22', '#6b2a26', '#8a382b', '#a84b33', '#c36541', '#dc8758'], 5351, { boughs: 5 }),
  orange_maple_leaves: crown(['#64331f', '#824624', '#a05c2c', '#bb7638', '#d29349', '#e7b364'], 5361, { boughs: 5 }),
  golden_maple_leaves: crown(['#664c20', '#846528', '#a28032', '#bd9b40', '#d5b656', '#ead076'], 5371, { boughs: 5 }),
};
