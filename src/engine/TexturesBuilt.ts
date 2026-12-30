// Masonry, ores, metal and gem blocks, Nether rock and the crafting blocks, in the
// same hand as TexturesNature: every tile is a readable object (courses, plates,
// facets, crystals), lit from the top left, dark where it is deep.

import { mulberry32 } from './Noise';
import { Px, clampI, hex, mixC, pal, shade, tileNoise, type RGB } from './TexturesKit';
import { Steps, cells, cobbleSteps, crack, lumps, planksPx, slabs, stamp } from './TexturesNature';

// --- masonry ----------------------------------------------------------------------

export type Rect = [number, number, number, number];
/** Cut blocks laid to `rects` (x, y, w, h; the last row and column of each are the
 *  joint): own tone each, lit top and left edges, shaded lower right, chipped corners. */
export function coursesPx(ramp: RGB[], joint: RGB, rects: Rect[], seed: number, o: { hi?: number; lo?: number; vary?: number; chip?: number; mark?: number } = {}): Px {
  const r = mulberry32(seed), p = new Px(), W = ramp.length, hi = o.hi ?? 1.2, lo = o.lo ?? 1;
  const nz = tileNoise(seed + 1, 5), put = (x: number, y: number, s: number): void => p.set(x, y, ramp[clampI(s + 0.5, W)]);
  for (const [x0, y0, w, h] of rects) {
    const tone = (W - 1) / 2 + (r() - 0.5) * 2 * (o.vary ?? 0.7);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (x === w - 1 || y === h - 1) { p.set(x0 + x, y0 + y, joint); continue; }
      let s = tone + (nz(x0 + x, y0 + y) > 0.68 ? 0.6 : nz(x0 + x, y0 + y) < 0.26 ? -0.6 : 0);
      if (y === 0 || x === 0) s = tone + hi; else if (y === h - 2 || x === w - 2) s = tone - lo;
      put(x0 + x, y0 + y, s);
    }
    if (r() < (o.chip ?? 0.5)) { const c = r() < 0.5; p.set(x0 + (c ? 0 : w - 2), y0 + (c ? 0 : h - 2), mixC(joint, ramp[0], 0.4)); }
    if (h > 5 && r() < (o.mark ?? 0)) { const mx = x0 + 2 + ((r() * Math.max(1, w - 6)) | 0), my = y0 + 2 + ((r() * (h - 5)) | 0); put(mx, my, tone - 1.3); put(mx + 1, my, tone - 1.3); put(mx + 1, my + 1, tone + 1); put(mx + 2, my + 1, tone + 0.8); }
  }
  return p;
}
/** Long brick, short brick; each short one sits over the middle of a long one. */
export const BRICK_BOND: Rect[] = [[0, 0, 10, 4], [10, 0, 6, 4], [2, 4, 6, 4], [8, 4, 10, 4], [0, 8, 10, 4], [10, 8, 6, 4], [2, 12, 6, 4], [8, 12, 10, 4]];
export const ASHLAR: Rect[] = [[0, 0, 9, 8], [9, 0, 7, 8], [5, 8, 9, 8], [14, 8, 7, 8]];
export const LONG_SHORT: Rect[] = [[0, 0, 8, 5], [8, 0, 8, 5], [4, 5, 16, 3], [4, 8, 8, 5], [12, 8, 8, 5], [0, 13, 16, 3]];
export const BASKET: Rect[] = [[0, 0, 8, 4], [0, 4, 8, 4], [8, 0, 4, 8], [12, 0, 4, 8], [0, 8, 4, 8], [4, 8, 4, 8], [8, 8, 8, 4], [8, 12, 8, 4]];
const ASHLAR_R = pal(['#5c5f67', '#6b6d73', '#797b7e', '#878787', '#969591', '#a6a49c']), JOINT = hex('#44464e');
export const stoneBricksPx = (): Px => coursesPx(ASHLAR_R, JOINT, ASHLAR, 2003, { chip: 0.6, mark: 0.7, vary: 0.5 });

/** Moss creeping up from the joints and hanging over the edges, in soft pads. */
export function mossOver(p: Px, seed: number, amount: number): Px {
  const c = cells(seed, 9, 0.9, 1.2), r = mulberry32(seed + 1), on = Array.from({ length: 9 }, () => r() < amount);
  const m = pal(['#33491f', '#456028', '#577834', '#6c9042', '#86a856']), s = lumps(c, seed + 2, { tone: 2.2, vary: 0.4, light: 1.3 });
  for (let k = 0; k < 256; k++) {
    if (!on[c.id[k]] || c.edge[k] < 0.7) continue;
    p.set(k & 15, k >> 4, m[clampI(s.v[k] + 0.5 + (((k * 7 + (k >> 4) * 5) % 9) < 2 ? 0.8 : 0), 5)]);
    if (!on[c.id[(k + 16) & 255]] || c.edge[(k + 16) & 255] < 0.7) p.mul(k & 15, (k >> 4) + 1, 0.7);
  }
  return p;
}

// --- ores: crystals in the rock, each with a shape of its own ------------------------

/** Lay a drawing over the rock: letters pick colours, and the rock right below and
 *  right of the crystal darkens, so it sits in a socket. */
export function inlay(p: Px, rows: string[], cols: Record<string, RGB>, socket = 0.66): Px {
  const on = (x: number, y: number): boolean => rows[y & 15][x & 15] !== '.';
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    if (on(x, y)) p.set(x, y, cols[rows[y][x]]);
    else if (on(x, y - 1) || on(x - 1, y)) p.mul(x, y, socket);
    else if (on(x + 1, y) || on(x, y + 1)) p.mul(x, y, 0.86);
  }
  return p;
}
const keys = (k: string, cols: string[]): Record<string, RGB> => Object.fromEntries([...k].map((c, i) => [c, hex(cols[i])]));
const ORES: Record<string, [string[], Record<string, RGB>]> = {
  // broken lumps in a slanting seam, a cold glint on each upper face
  coal_ore: [[
    '................', '...hbb..........', '..hbbbd....hb...', '..bbbdd...hbbd..',
    '...bdd....bbdd..', '...........dd...', '................', '.....hhb........',
    '....hbbbd....hb.', '....bbhbdd..hbbd', '.hb..bbddd..bbdd', 'hbbd..ddd....dd.',
    'bbdd............', '.dd....hbb......', '......hbbbd.....', '.......bdd......',
  ], keys('hbd', ['#5b6474', '#2b2d35', '#15161b'])],
  // rusty bands lying one over the other
  iron_ore: [[
    '................', '..........hhhb..', '..hhb...hhbbbbd.', '.hbbbbd..bddd...',
    '..rddd..........', '................', '......hhhhb.....', '...hhhbbbbbbd...',
    '....rbbbrdd...hb', 'hb....rdd...hhbb', 'bbd.........rbbd', 'dd...........dd.',
    '....hhhb........', '..hhbbbbbd..hhb.', '...rbbrdd..hbbd.', '............rd..',
  ], keys('hbrd', ['#f3d3b4', '#d29f78', '#a8603c', '#7c452e'])],
  // a branching vein with nuggets where it forks
  gold_ore: [[
    '................', '..hh........h...', '.hbbb......hb...', '.hbbbd....hbd...',
    '..bbd.hbhhbd....', '...d.hbdbbd.....', '.....bd..d......', '....hbd......h..',
    '...hb.......hbb.', '...bbh.....hbbbd', '....dbb..hbbbbd.', '......bhbd.bdd..',
    '.hb....bd...b...', '.bbd.......hb...', '..d........bd...', '............d...',
  ], keys('hbd', ['#fff2a0', '#f2c030', '#b47a16'])],
  // eight-sided stones, split by a bright ridge
  diamond_ore: [[
    '................', '...h........h...', '..hwb......hwb..', '.hhwbb....hhwbb.',
    '.bbwdd.....bwd..', '..bwd.......d...', '...d............', '........h.......',
    '.......hwb......', '......hhwbb.....', '..h...bbwdd...h.', '.hwb...bwd...hwb',
    '..bd....d.....bd', '................', '......h.........', '.....hwb........',
  ], keys('whbd', ['#e9fffb', '#8ff3e6', '#3ccdc2', '#1b867f'])],
  // spiky fans of shards
  amethyst_ore: [[
    '................', '...h......h.....', '...hm..h..hm....', '.h.hm.hm.hm..h..',
    '.hmhmdhd..hm.hm.', '..mhmdm...hmhmd.', '...mmd.....mmd..', '....d.......d...',
    '................', '......h.........', '...h..hm.h......', '...hm.hmhm...h..',
    '....mhhmmd..hm..', '.....mmmd.h.hmd.', '......dd..mhmd..', '...........dd...',
  ], keys('hmd', ['#e6d0ff', '#a676e2', '#5c3a94'])],
  // round native copper, some of it gone green
  copper_ore: [[
    '................', '..hhb.......HB..', '.hbbbd.....HBBD.', '.bbbbd......BD..',
    '..bdd...hb......', '.......hbbd.....', 'B.......bd....HH', 'BD...........HBB',
    'D...HHB....hb..B', '...HBBBD..hbbb..', '...BBBBD..bbbbd.', '....BDD....bdd..',
    '..............hb', 'hb...hhb.....hbb', 'bbd.hbbbd.....bd', '.d...bdd........',
  ], keys('hbdHBD', ['#f7b08a', '#cf6f45', '#8a4128', '#9adfc2', '#55a487', '#2f6a58'])],
  // cobbled blue grains with flecks of fool's gold
  lapis_ore: [[
    '................', '..hb........hb..', '.hbbg.hb...hbbd.', '.bbhb.bd....gbd.',
    '..bbbd.......d..', '...dd...........', '......hb.hb.....', '.....hbbbbbd..hb',
    'b.....bghbbd..bb', 'd....hbbbdd....d', '.....bdhb....hb.', '.hb....bd...hbbd',
    'hbbd.........bgd', '.bghb...hb....d.', '..bbbd.hbbd.....', '...dd...bd......',
  ], keys('hbdg', ['#8fb0f7', '#3f63cf', '#223a8c', '#ecc95e'])],
  // long six-sided prisms lying across the rock
  emerald_ore: [[
    '................', '..hh........h...', '..hbb......hgb..', '...bbb.....hgbd.',
    '....bbd....hgbd.', '.....dd.....bd..', '................', '......h.........',
    '.....hgb........', '.....hgbd...hh..', '.....hgbd...hbb.', '.h...hgbd....bbd',
    'hgb...bd......dd', 'hgbd............', '.bd.......hhb...', '..........bbbd..',
  ], keys('ghbd', ['#c4ffd6', '#66ea96', '#24b658', '#0f7038'])],
  // white needles crossing in the red rock
  nether_quartz_ore: [[
    '................', '.hh.........h...', '.hbb.......hb...', '..hbb.....hbd...',
    '...hbd...hbd..h.', '....bd..hbd..hb.', '........bd..hbd.', '..h.........bd..',
    '..hb............', '..hbd....hh.....', '..hbd....hbb....', '...bd..h..hbb..h',
    'b......hb..hbd.h', 'bd....hbd...bd.h', 'd....hbd......hb', '.....bd.......bd',
  ], keys('hbd', ['#fffaf2', '#ddd2c8', '#a08f88'])],
  // flakes and threads of gold
  nether_gold_ore: [[
    '......h.........', '..hh..hb....hh..', '.hbbd..bd..hbd..', '..bd........d...',
    '......h.........', 'h....hbb.....h..', 'bd....bbd...hbd.', '.......d.....bbd',
    '...h..........d.', '..hbd...hh......', '.hbd...hbbd.....', '..d.....bbbd..h.',
    '..........d..hb.', '....hh........bd', '...hbbd..h......', '....bd..hbd.....',
  ], keys('hbd', ['#fff2a0', '#f2c030', '#a86a14'])],
};
export const orePx = (name: string, rock: Px): Px => inlay(rock, ORES[name][0], ORES[name][1]);
export const ORE_NAMES = Object.keys(ORES);

// --- metal and gems ---------------------------------------------------------------

/** Plates riveted one under the other, brushed along their length. */
export function platesPx(ramp: RGB[], seed: number, rivets = true): Px {
  const W = ramp.length, p = new Px(), br = tileNoise(seed, 3, 16);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const v = y & 7;
    let s = W - 3.1 + (br(x, y) - 0.5) * 1.4 - (v > 4 ? 0.5 : 0);
    if (v === 0) s = W - 1; else if (v === 6) s = 1.4; else if (v === 7) s = 0;
    if (x === 0 && v < 6) s = Math.max(s, W - 2); else if (x === 15 && v < 7) s = Math.min(s, 1.6);
    p.set(x, y, ramp[clampI(s + 0.5, W)]);
  }
  if (rivets) for (const y of [2, 10]) for (const x of [2, 12]) { p.set(x, y, ramp[W - 1]); p.set(x + 1, y, ramp[2]); p.set(x, y + 1, ramp[2]); p.set(x + 1, y + 1, ramp[0]); }
  return p;
}
/** Stacked ingots. */
export function ingotsPx(ramp: RGB[], seed: number): Px {
  const W = ramp.length, p = new Px(), r = mulberry32(seed);
  for (const [x0, y0, w, h] of [[0, 0, 8, 5], [8, 0, 8, 5], [4, 5, 8, 5], [12, 5, 8, 5], [0, 10, 8, 6], [8, 10, 8, 6]]) {
    const t = r() * 0.8 - 0.4;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const s = x === w - 1 || y === h - 1 ? 0 : y === 0 ? W - 2 : x === 0 ? W - 2 : y === h - 2 || x === w - 2 ? 1.6 : W - 3 + t + (x + y < 5 ? 0.6 : -0.3);
      p.set(x0 + x, y0 + y, ramp[clampI(s + 0.5, W)]);
    }
    p.set(x0 + 1, y0 + 1, ramp[W - 1]); p.set(x0 + 2, y0 + 1, ramp[W - 1]);
  }
  return p;
}
/** Four cut stones a tile, each with a flat table and eight facets round it. */
export function cutGemsPx(ramp: RGB[]): Px {
  const W = ramp.length;
  return new Px().fill((x, y) => {
    const u = (x & 7) - 3.5, v = (y & 7) - 3.5, d = Math.max(Math.abs(u), Math.abs(v), (Math.abs(u) + Math.abs(v)) * 0.72);
    if (Math.abs(u) + Math.abs(v) > 6) return ramp[0];
    if (d < 1.7) return ramp[u + v < 0 ? W - 1 : W - 3];
    // each facet has one tone, by which way it faces
    const a = Math.floor(((Math.atan2(v, u) + Math.PI) / Math.PI) * 4) & 7;
    return ramp[clampI([W - 3, W - 2, W - 2, W - 4, 2, 1, 1, W - 4][a], W)];
  });
}
/** One big step-cut stone: frames inside frames, lit on two sides, dark on two. */
export function stepCutPx(ramp: RGB[]): Px {
  const W = ramp.length;
  return new Px().fill((x, y) => {
    const dx = Math.abs(x - 7.5), dy = Math.abs(y - 7.5), d = Math.max(dx, dy, (dx + dy) * 0.68);
    if (dx > 7 || dy > 7) return ramp[x + y < 15 ? 1 : 0];
    if (d < 2.6) return ramp[clampI(W - 2 + (x + y < 14 ? 1 : 0) + (x - y === 1 || x - y === 2 ? 1 : 0), W)];
    const ring = Math.floor((d - 0.6) / 2), corner = Math.abs(dx - dy) < 1.6 && d > 5;
    const side = dx > dy ? (x < 8 ? 0.8 : -1.6) : y < 8 ? 1.6 : -1;
    return ramp[clampI(W / 2 + side + (ring & 1 ? 0.9 : -0.2) + (corner ? 0.5 : 0), W)];
  });
}
/** Overlapping rounded shingles of beaten metal. */
export function shinglesPx(ramp: RGB[], seed: number): Px {
  const W = ramp.length, r = mulberry32(seed), t = Array.from({ length: 8 }, () => (r() - 0.5) * 1.4);
  return new Px().fill((x, y) => {
    const row = y >> 2, u = (x + (row & 1) * 4) & 15, i = u >> 3, a = u & 7, v = y & 3;
    if (a === 7 || v === 3) return ramp[v === 3 && (a === 0 || a === 6) ? 1 : 0];
    if (v === 2 && (a === 0 || a === 6)) return ramp[0];
    return ramp[clampI(W / 2 - 0.4 + t[row * 2 + i] + (v === 0 ? -1 : v === 2 ? 1.5 : 0.4) + (a < 2 ? 0.6 : a > 4 ? -0.8 : 0) + 0.5, W)];
  });
}
/** Broken crystal: flat facets, each with a bright edge. */
export function facetsPx(ramp: RGB[], seed: number, n = 8, tilt = 1.4, rim = 1.6, vary = 1): Px {
  return slabs(seed, { n, tone: (ramp.length - 1) / 2, tilt, vary, kx: 1, ky: 1, rim }).px(ramp);
}
/** A cast block: wide sunk panel in a heavy frame, bolts in the corners. */
export function castPx(ramp: RGB[], seed: number, bolt: RGB): Px {
  const W = ramp.length, p = new Px(), g = tileNoise(seed, 4, 6);
  p.fill((x, y) => {
    const d = Math.min(x, y, 15 - x, 15 - y), tl = x < y ? x < 15 - y : y < 15 - x;
    const s = d === 0 ? (tl ? W - 1 : 0) : d === 1 || d === 2 ? W / 2 - 0.5 + (g(x, y) > 0.6 ? 0.6 : 0) : d === 3 ? (tl ? 0 : W - 2) : W / 2 - 1 + (g(x, y) - 0.5) * 2;
    return ramp[clampI(s + 0.5, W)];
  });
  for (const x of [1, 13]) for (const y of [1, 13]) { p.set(x, y, bolt); p.set(x + 1, y + 1, ramp[0]); }
  return p;
}

// --- wool -------------------------------------------------------------------------
/** Knitted stitches, one V under the other. */
const KNIT = ['50014003', '45034302', '14503430', '01445300'];
export const knitPx = (ramp: RGB[]): Px => new Px().fill((x, y) => ramp[clampI(KNIT[y & 3].charCodeAt(x & 7) - 48, ramp.length)]);

// --- more rock ---------------------------------------------------------------------

export function andesitePx(n = 0): Px {
  const p = slabs(2101 + n * 7, { n: 6, tone: 2.4, tilt: 0.5, vary: 0.4, rim: 0.7 }).px(pal(['#676c72', '#767a80', '#84888c', '#929597', '#a0a2a1', '#b0b0ac']));
  // pale crystals, in small angular pairs
  const r = mulberry32(2102 + n);
  for (let i = 0; i < 7; i++) { const x = (r() * 16) | 0, y = (r() * 16) | 0, t = r() < 0.7; p.set(x, y, t ? '#cfd0cb' : '#5a6068'); p.set(x + 1, y, t ? '#bcbeba' : '#646a72'); if (r() < 0.5) p.set(x + (r() < 0.5 ? 0 : 1), y + 1, t ? '#b0b2af' : '#565b63'); }
  return p;
}
export function tuffPx(n = 0): Px {
  const s = slabs(2111 + n * 7, { n: 11, tone: 2.6, tilt: 0.7, vary: 0.7, kx: 1, ky: 1.5, rim: 0.9 }), r = mulberry32(2112 + n);
  // gas holes, lit on their lower lip
  for (let i = 0; i < 4; i++) { const x = (r() * 16) | 0, y = (r() * 16) | 0; s.set(x, y, 0); s.set(x + 1, y, 0); s.set(x, y + 1, 5); s.set(x + 1, y + 1, 4); }
  return s.px(pal(['#41463f', '#535850', '#62675d', '#71756a', '#828578', '#95978a']));
}
export const calcitePx = (n = 0): Px => {
  const s = slabs(2121 + n * 7, { n: 6, tone: 3, tilt: 0.7, vary: 0.4, kx: 1, ky: 1, rim: 0.8 });
  if (n) crack(s, 9, 5, 'wwlwwl', 1, 4); else { crack(s, 2, 3, 'eerree', 1, 4); crack(s, 11, 9, 'eeruee', 1, 4); }
  return s.px(pal(['#b0b6b8', '#c5cacb', '#d6d9d7', '#e4e5e1', '#efefeb', '#f9f8f4']));
};
/** Uneven beds: `beds` = [first row, thickness]. Each lit along its top and undercut below. */
export function strataPx(ramp: RGB[], seed: number, beds: [number, number, number][], wob = 1.6): Px {
  const w = tileNoise(seed, 3, 1), g = tileNoise(seed + 1, 4, 8), W = ramp.length;
  return new Steps().each((x, y) => {
    const yy = (y + Math.round((w(x, 0) - 0.5) * wob) + 16) & 15;
    for (const [y0, h, t] of beds) {
      const v = (yy - y0 + 16) & 15;
      if (v >= h) continue;
      return t + (W - 1) / 2 + (v === 0 ? 1.3 : v === h - 1 ? -1.6 : g(x, y) > 0.64 ? 0.7 : g(x, y) < 0.3 ? -0.7 : 0);
    }
    return 0;
  }).px(ramp);
}
export function limestonePx(n = 0): Px {
  const beds: [number, number, number][] = n ? [[0, 4, 0.2], [4, 6, -0.1], [10, 6, 0.1]] : [[0, 7, 0], [7, 4, -0.4], [11, 5, 0.2]];
  const p = strataPx(pal(['#8d887b', '#9b968a', '#a8a396', '#b2ada0', '#bcb7aa', '#c8c3b6']), 2131 + n * 9, beds, 3);
  // here and there a small coiled fossil
  if (n) for (const [x, y, c] of [[10, 9, '#8d887b'], [11, 9, '#8d887b'], [9, 10, '#8d887b'], [10, 10, '#d3cec1'], [11, 10, '#a8a396'], [12, 10, '#8d887b'], [10, 11, '#8d887b'], [11, 11, '#d3cec1']] as [number, number, string][]) p.set(x, y, c);
  return p;
}
/** Standing columns, `w` = their widths; each lit left and dark at its right edge. */
export function columnsPx(ramp: RGB[], seed: number, w: number[], joints = 0.8): Px {
  const W = ramp.length, r = mulberry32(seed), p = new Px();
  let x0 = 0;
  for (const cw of w) {
    const t = W / 2 - 0.6 + (r() - 0.5) * 1.3, j = (r() * 16) | 0, has = r() < joints;
    for (let y = 0; y < 16; y++) for (let i = 0; i < cw; i++) {
      let s = i === cw - 1 ? 0 : i === 0 ? t + 1.6 : i === cw - 2 ? t - 0.9 : t;
      if (has && i < cw - 1) { const v = (y - j + 16) & 15; if (v === 0) s = Math.min(s, 0.6); else if (v === 1) s += 0.6; }
      p.set(x0 + i, y, ramp[clampI(s + 0.5, W)]);
    }
    x0 += cw;
  }
  return p;
}
export function obsidianPx(n = 0): Px {
  // glass broken in shells: dark faces, violet edges, one hard glint
  const p = facetsPx(pal(['#07050c', '#0f0b18', '#181226', '#231a37', '#33264e', '#4a3870']), 2141 + n * 9, 7, 1.0, 1.5, 0.7);
  for (const [x, y] of n ? [[8, 6]] : [[3, 4], [11, 10]]) { p.set(x, y, '#8f7cc4'); p.set(x + 1, y, '#6a55a0'); p.set(x, y + 1, '#594689'); }
  return p;
}
export const bedrockPx = (n = 0): Px => slabs(2151 + n * 7, { n: 13, tone: 2.4, tilt: 1.4, vary: 2, kx: 1, ky: 1.2, rim: 1.2 }).px(pal(['#17181c', '#2a2c32', '#41434a', '#55575d', '#6d6d6e', '#86857f']));

// --- the Nether ----------------------------------------------------------------------

export const NETHERRACK_R = pal(['#360d12', '#4c1518', '#621f1e', '#772b27', '#8d3a32', '#a54e41']);
/** Rock that has flowed: thick folds lying over each other, with pits between. */
export function netherrackPx(n = 0): Px {
  const seed = 2201 + n * 61, w = tileNoise(seed, 3, 2), w2 = tileNoise(seed + 1, 5, 4);
  const s = new Steps().each((x, y) => {
    const f = (((y + w(x, y) * 7 + w2(x, y) * 2) % 4) + 4) % 4; // 0 crest .. 4 underside
    return f < 1 ? 4.2 : f < 2 ? 3.2 : f < 3 ? 2.2 : 1;
  }).clean();
  const r = mulberry32(seed + 2);
  for (let i = 0; i < 4; i++) { const x = (r() * 16) | 0, y = (r() * 16) | 0; stamp(s, x, y, ['00', '01', '45'], r() < 0.5); }
  return s.px(NETHERRACK_R);
}
export function magmaPx(n = 0): Px {
  const c = cells(2211 + n * 7, 8), r = mulberry32(2212), s = lumps(c, 2213, { tone: 2, vary: 0.6, light: 1.2 });
  const ramp = pal(['#220c08', '#32130b', '#45200f', '#5c2f17', '#774426']);
  return new Px().fill((x, y) => {
    const k = (y << 4) | x, e = c.edge[k];
    if (e < 0.75) return e < 0.35 ? '#ffd65a' : r() < 0.35 ? '#ffb234' : '#f58a20';
    return e < 1.5 ? '#8a3a10' : ramp[clampI(s.v[k] + 0.5, 5)];
  });
}
export function glowstonePx(): Px {
  // lumps of lit crystal in a brown crust
  const c = cells(2229, 12, 1, 0.8), s = lumps(c, 2222, { tone: 3, vary: 1.1, light: 1.5, gap: 0.7 });
  const p = s.px(pal(['#5e3a12', '#8f5c22', '#bb8236', '#dda650', '#f3c96f', '#fee39a', '#fff4cc']));
  for (let k = 0; k < 256; k++) if (c.id[k] % 2 && Math.abs(c.dx[k] + c.r * 0.3) < 0.6 && Math.abs(c.dy[k] + c.r * 0.3) < 0.6) p.set(k & 15, k >> 4, '#fffdf0');
  return p;
}
const SOUL_R = pal(['#1a120d', '#2c2018', '#3b2c22', '#4a392c', '#5a4637', '#6e5745']);
export function soulSandPx(n = 0): Px {
  // sand combed into slow waves, with sleeping eyes sunk in it
  const seed = 2235 + n * 9, w = tileNoise(seed, 3, 2), w2 = tileNoise(seed + 1, 4);
  const s = new Steps().each((x, y) => { const f = (((y * 0.75 + w(x, y) * 9) % 4) + 4) % 4; return (f < 1 ? 4 : f < 2.2 ? 3 : f < 3.2 ? 2.4 : 2) - (w2(x, y) > 0.66 ? 0.8 : 0); }).clean();
  for (const [x, y] of n ? [[9, 5]] : [[2, 3], [9, 11]]) stamp(s, x, y, ['.44...44.', '0..0.0..0', '100011000', '.55...55.']);
  return s.px(SOUL_R.slice(1).concat([hex('#836a55')]));
}
export function soulSoilPx(n = 0): Px {
  const c = cells(2231 + n * 7, 15, 0.9, 1.15), s = lumps(c, 2232, { tone: 2.7, vary: 0.9, light: 0.8 }).clean();
  const p = s.px(SOUL_R.slice(1).concat([hex('#7d6652')]));
  // pale ash settled in a few hollows
  for (const [x, y] of n ? [[7, 8]] : []) { p.set(x, y, '#93806c'); p.set(x + 1, y, '#a5927c'); p.set(x + 2, y, '#93806c'); p.set(x + 1, y + 1, '#7a6856'); }
  return p;
}
export const BLACKSTONE_R = pal(['#0f0d13', '#1c1922', '#28242f', '#35303d', '#453f4e', '#5a5363']);
export const blackstonePx = (n = 0): Px => slabs(2241 + n * 7, { n: 9, tone: 2.2, tilt: 1, vary: 0.6, kx: 1, ky: 1.1, rim: 1.3, cracks: n ? [] : [[3, 6, 'rrerrurr']], dark: 0, lip: 4 }).px(BLACKSTONE_R);
export const blackstoneTopPx = (): Px => lumps(cells(2251, 7), 2252, { tone: 2.8, vary: 0.4, light: 1, gap: 0.9 }).clean().px(BLACKSTONE_R);
/** Swollen flesh: round knots with a dimple in each. */
export function wartPx(ramp: RGB[], seed: number): Px {
  const c = cells(seed, 13), W = ramp.length, s = lumps(c, seed + 1, { tone: W / 2, vary: 0.5, light: 1.7, gap: 0.5 });
  const p = s.px(ramp);
  for (let k = 0; k < 256; k++) if (c.id[k] % 3 === 0 && Math.abs(c.dx[k]) < 0.6 && Math.abs(c.dy[k]) < 0.6) p.set(k & 15, k >> 4, ramp[0]);
  return p;
}
export function shroomlightPx(): Px {
  const c = cells(2261, 8), p = new Px(), ramp = pal(['#8a340e', '#c4591c', '#e57f2a', '#f7a540', '#fdc75f', '#ffe48f', '#fff6cf']);
  return p.fill((x, y) => { const k = (y << 4) | x, d = Math.hypot(c.dx[k], c.dy[k]) / c.r; return c.edge[k] < 0.6 ? ramp[0] : ramp[clampI(6.3 - d * 4.2 - (c.dx[k] + c.dy[k] > 1.5 ? 0.8 : 0), 7)]; });
}
export function debrisSidePx(ramp: RGB[]): Px {
  // slag pressed into bent layers, with bright metal showing in the breaks
  const p = strataPx(ramp, 2271, [[0, 3, 0.2], [3, 4, -0.4], [7, 3, 0.4], [10, 2, -0.8], [12, 4, 0]], 4);
  for (const [x, y] of [[3, 5], [10, 1], [12, 9], [6, 13]]) { p.set(x, y, '#c99a80'); p.set(x + 1, y, '#a87a66'); p.set(x, y + 1, '#8a6052'); }
  return p;
}
export function debrisTopPx(ramp: RGB[]): Px {
  // the layers seen from above, rolled into a coil
  return new Px().fill((x, y) => {
    const dx = x - 7.5, dy = y - 7.5, t = (Math.hypot(dx, dy) + (Math.atan2(dy, dx) / 6.283) * 3 + 6) % 3;
    if (Math.max(Math.abs(dx), Math.abs(dy)) > 7) return ramp[x + y < 15 ? 3 : 1];
    return ramp[t < 0.8 ? 0 : t < 1.7 ? (dx + dy < 0 ? 5 : 3) : dx + dy < 0 ? 4 : 2];
  });
}

// --- crafting and storage --------------------------------------------------------------

const OAK_R = pal(['#7a5c33', '#8b6c3e', '#9b7c4a', '#aa8a56', '#b99963', '#c9ab75']), OAK_SEAM = hex('#574022');
/** Draw rows of letters over a tile ('.' keeps it). */
export function overlay(p: Px, rows: string[], cols: Record<string, string>, x0 = 0, y0 = 0): Px {
  rows.forEach((row, j) => { for (let i = 0; i < row.length; i++) { const c = cols[row[i]]; if (c) p.set(x0 + i, y0 + j, c); } });
  return p;
}
const TOOLS = { s: '#c9ced2', S: '#8d949b', k: '#4a4f57', w: '#8a5a2c', W: '#5e3b1a', L: '#e0c48c', f: '#5a4124', d: '#432f18', r: '#b8432e', b: '#e9dfc4' };
export function tableTopPx(): Px {
  const p = planksPx(OAK_R, OAK_SEAM, 2301);
  for (let i = 0; i < 16; i++) { p.set(i, 0, TOOLS.L); p.set(0, i, TOOLS.L); p.set(i, 15, TOOLS.d); p.set(15, i, TOOLS.d); }
  // a cutting board scored in nine, a steel rule and a chisel beside it
  return overlay(p, [
    'ddddddddd....', 'dLLbLLbLLd.s.', 'dLLbLLbLLd.S.', 'dbbbbbbbbd.s.', 'dLLbLLbLLd.S.', 'dLLbLLbLLd.s.', 'dbbbbbbbbd.S.', 'dLLbLLbLLd.s.', 'dLLbLLbLLd.S.', '.ddddddddd.s.', '.............', '..wwwWkssss..', '..WWWWkSSSk..',
  ], { ...TOOLS, L: '#b08c56', b: '#6e5230', d: '#3d2b17' }, 2, 2);
}
export function tableSidePx(front: boolean): Px {
  const p = planksPx(OAK_R, OAK_SEAM, front ? 2303 : 2305);
  for (let i = 0; i < 16; i++) { p.set(i, 0, TOOLS.L); p.set(i, 1, '#a07c48'); p.set(i, 2, TOOLS.f); p.mul(i, 3, 0.7); }
  for (let y = 3; y < 16; y++) for (const x of [0, 14]) { p.set(x, y, '#a07c48'); p.set(x + 1, y, TOOLS.f); }
  return front ? overlay(p, [
    // hand saw and mallet on their pegs
    '....k......k....', '...wwW....wwww..', '...w.W....wWWW..', '...wwWs....w....', '....sssS...w....', '....SssSS..w....', '.....SssS..W....', '......SsS..W....', '.......SS..w....', '................',
  ], TOOLS, 0, 5) : overlay(p, [
    // a drawer with a brass knob over an open shelf
    '..dddddddddddd..', '..dLLLLLLLLLLd..', '..dwwwwssswwWd..', '..dwWWWSkSWWWd..', '..dddddddddddd..', '..dddddddddddd..', '..dddrrddbbddd..', '..ddsrrwwbbkdd..', '..LLLLLLLLLLLL..', '..ffffffffffff..',
  ], { ...TOOLS, s: '#f0cc62', S: '#a87a24', L: '#b98f55', w: '#93703f', W: '#7d5c32', d: '#33230f' }, 0, 4);
}
const FURN_R = pal(['#4d5058', '#5f6268', '#707276', '#808184', '#91918f', '#a5a39c']);
const FURN: Rect[] = [[0, 0, 6, 4], [6, 0, 10, 4], [3, 4, 7, 4], [10, 4, 9, 4], [0, 8, 5, 4], [5, 8, 6, 4], [11, 8, 5, 4], [3, 12, 7, 4], [10, 12, 9, 4]];
export function furnacePx(face: 'top' | 'side' | 'front' | 'on'): Px {
  const p = coursesPx(FURN_R, hex('#3d3f46'), FURN, 2311, { vary: 0.8 });
  if (face === 'top') return overlay(p, [
    // an iron hotplate with a round flue
    'kkkkkkkkkk', 'kSssssssSd', 'ksSSSSSSkd', 'ksSkkkkSkd', 'ksSkddkskd', 'ksSkddkskd', 'ksSSsssSkd', 'ksSSSSSSkd', 'kSkkkkkkkd', 'dddddddddd',
  ], { k: '#33363d', S: '#5c616a', s: '#868c95', d: '#1c1e23' }, 3, 3);
  if (face === 'side') return p;
  const lit = face === 'on';
  // an arched mouth with a stone lip, iron bars, and the embers behind them
  return overlay(p, [
    '...aaaaaa...', '..abbbbbbc..', '.abdddddddc.', 'abdddddddddc', 'abdddddddddc', 'abdiddiddidc', 'abeifeifeidc', 'abeiheiheiec', 'abhighighihc', 'AAAAAAAAAAAA',
  ], { a: '#b3b0a7', A: '#a09e97', b: '#5a5d64', c: '#4a4c53', d: lit ? '#3a1408' : '#131316', i: lit ? '#54301c' : '#41454d', e: lit ? '#e0621a' : '#17171b', f: lit ? '#a8390f' : '#17171b', h: lit ? '#ffb63a' : '#26262b', g: lit ? '#ffe98c' : '#2f2c2c' }, 2, 5);
}
export function chestPx(face: 'top' | 'side' | 'front'): Px {
  const R = pal(['#5e3d1c', '#744d25', '#895e30', '#9c6f3b', '#ae8149', '#c1965c']), p = planksPx(R, hex('#442b12'), 2321);
  const I = { a: '#8b929b', b: '#5b626c', c: '#363b43', d: '#23262c' };
  for (let i = 0; i < 16; i++) { p.set(i, 0, face === 'top' ? '#442b12' : R[5]); p.set(i, 15, '#2f1d0b'); p.set(0, i, '#442b12'); p.set(15, i, '#2f1d0b'); }
  // iron straps down both sides
  for (let y = 0; y < 16; y++) for (const x of [2, 12]) { p.set(x, y, y % 5 === 2 ? I.d : I.a); p.set(x + 1, y, y % 5 === 2 ? I.c : I.b); p.mul(x + 2, y, 0.78); }
  if (face !== 'top') for (let x = 0; x < 16; x++) { p.set(x, 5, '#2f1d0b'); if (x > 0 && x < 15 && x !== 2 && x !== 3 && x !== 12 && x !== 13) p.set(x, 6, R[5]); }
  // a round brass lock across the lid
  return face !== 'front' ? p : overlay(p, ['.gGGm.', 'gGHGGm', 'GGkkGm', 'GGkkmm', 'gGkmmd', '.mmmd.'], { g: '#f7e08c', H: '#fff6c6', G: '#e0b445', m: '#a87a24', d: '#6a4a14', k: '#2a1c0a' }, 5, 3);
}
export function bookshelfPx(): Px {
  const p = planksPx(OAK_R, OAK_SEAM, 2331);
  return overlay(p, [
    'LLLLLLLLLLLLLLLL', 'ffffffffffffffff', 'fdrddggddddPddof', 'fRrdGgbbdvdPpOof', 'fRryGgBbVvsPpOof', 'fRrYGgBbVvsPpOof', 'fRryGgBbVvsPpOof', 'LLLLLLLLLLLLLLLL',
    'ffffffffffffffff', 'fddvvdddrrdddddf', 'fbdVvPpdRrgdccdf', 'fBbVvPpoRrGgcCdf', 'fBbyyPpoRrGgqcdf', 'fBbVvPpoRryyqcdf', 'fBbVvPpoRrGgqqdf', 'LLLLLLLLLLLLLLLL',
  ], { L: '#c4a56e', f: '#6b4e2a', d: '#2a1a0c', R: '#c25040', r: '#8a2c24', G: '#5f9a58', g: '#38683a', B: '#5a86c4', b: '#34558c', V: '#9668b8', v: '#613c80', P: '#e0c99a', p: '#ab8f62', O: '#d99a48', o: '#9a6426', y: '#efd27a', Y: '#fff0b0', s: '#5fb8b0', c: '#cfd6d8', C: '#8f9a9e', q: '#7a858a' });
}
/** Straw bale: stalks lying along it, tied with two cords. */
export function hayPx(end: boolean): Px {
  const R = pal(['#7d5c1c', '#9c7726', '#b99332', '#d0ac43', '#e3c45c', '#f2dc84']), s = new Steps(2), r = mulberry32(end ? 2341 : 2343);
  if (end) {
    // cut ends: little rings
    const c = cells(2345, 26);
    for (let k = 0; k < 256; k++) { const d = Math.hypot(c.dx[k], c.dy[k]); s.v[k] = d < 0.7 ? 1 : c.edge[k] < 0.4 ? 0.6 : c.dx[k] + c.dy[k] < 0 ? 4.4 : 3; }
  } else for (let y = 0; y < 16; y++) {
    let x = (r() * 16) | 0;
    for (let left = 16; left > 0;) { const n = Math.min(left, 4 + ((r() * 5) | 0)), t = 1.6 + r() * 2.9; for (let i = 0; i < n; i++) s.set(x + i, y, i === 0 ? t + 1 : i === n - 1 ? 0.8 : t); x += n; left -= n; }
  }
  const p = s.px(R);
  for (const x of end ? [] : [3, 11]) for (let y = 0; y < 16; y++) { p.set(x, y, y & 1 ? '#d08a4e' : '#a8602c'); p.set(x + 1, y, y & 1 ? '#8a4820' : '#6e3616'); p.mul(x + 2, y, 0.74); p.mul(x - 1, y, 1.06); }
  return p;
}
export function tntPx(top: boolean): Px {
  if (top) {
    // the ends of nine sticks and one long fuse
    const p = new Px().fill((x, y) => { const u = x % 5 - 2, v = y % 5 - 2, d = Math.hypot(u, v); return x > 14 || y > 14 || d > 2.5 ? '#4d1410' : d > 1.9 ? (u + v < 0 ? '#e0705e' : '#96281c') : d < 0.6 ? '#7a5a34' : u + v < 0 ? '#ecd6a8' : '#cbb07c'; });
    return overlay(p, ['..kk....', '.k..k...', '....kk..', '.....k..', '...kk...'], { k: '#2e2a28' }, 5, 5);
  }
  const p = new Px().fill((x, y) => { const u = x & 3; return y === 0 ? (u === 3 ? '#4d1410' : '#ecd6a8') : y === 15 ? '#4d1410' : ['#e06a58', '#c8402e', '#a82c1e', '#661a12'][u]; });
  // two ropes and a paper label with a burst on it
  for (const y of [2, 12]) for (let x = 0; x < 16; x++) { p.set(x, y, (x + y) % 3 ? '#d6b87c' : '#a07c44'); p.set(x, y + 1, (x + y) % 3 ? '#8f6a38' : '#6a4c26'); }
  return overlay(p, ['bbbbbbbbbb', 'bbbkbbkbbc', 'bbkbkybkbc', 'bbbyoroybc', 'bkkoroykkc', 'bbbyokobbc', 'bccccccccc'], { b: '#f4e8c4', c: '#c4b080', k: '#3a2a20', y: '#f2b22e', o: '#e8701e', r: '#fff2b0' }, 3, 5);
}
export function enchantTopPx(): Px {
  // a star drawn in gold on night-blue cloth, crystals at the corners
  const p = new Px().fill((x, y) => ((x * 3 + y * 5) % 11 < 2 ? '#3a3272' : '#2e2760'));
  for (let i = 0; i < 16; i++) { p.set(i, 0, '#6f60b8'); p.set(0, i, '#6f60b8'); p.set(i, 15, '#1a1540'); p.set(15, i, '#1a1540'); }
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const u = x - 7.5, v = y - 7.5, d = Math.hypot(u, v), a = Math.abs(Math.abs(u) - Math.abs(v));
    if (d > 5.1 && d < 6.2) p.set(x, y, u + v < 0 ? '#f0cc62' : '#b88a2e');
    else if (d < 5.1 && (a < 0.6 || (Math.abs(u) < 0.6 && d > 2) || (Math.abs(v) < 0.6 && d > 2))) p.set(x, y, u + v < 0 ? '#dcb44e' : '#9c7226');
  }
  for (const x of [1, 12]) for (const y of [1, 12]) overlay(p, ['.h.', 'hmd', '.d.'], { h: '#c8fff4', m: '#58dccb', d: '#218a86' }, x, y);
  return p;
}
export function enchantSidePx(): Px {
  const p = obsidianPx();
  for (let y = 0; y < 8; y++) for (let x = 0; x < 16; x++) {
    const drop = 5 + (x % 8 < 4 ? x % 4 : 3 - (x % 4)) * 0.8; // the cloth hangs in points
    if (y < drop) p.set(x, y, y > drop - 1.6 ? (x & 1 ? '#e2b850' : '#b88a2e') : x % 4 === 0 ? '#4a4090' : x % 4 === 3 ? '#211b4a' : '#332b6a');
    else if (y < drop + 1) p.mul(x, y, 0.5);
  }
  return overlay(p, ['..h...', '.hmd..', '.hmd.h', '..d.hd'], { h: '#c8fff4', m: '#58dccb', d: '#218a86' }, 5, 11);
}
/** Turned stone: a rounded plate with a lit rim. */
export function platePx(ramp: RGB[], seed: number, half = false): Px {
  const g = tileNoise(seed, 3, 5), W = ramp.length;
  return new Px().fill((x, y) => {
    const v = half ? y & 7 : y, H = half ? 7 : 15;
    const s = v === H || (x === 15 && !half) ? 0 : v === 0 || (x === 0 && !half) ? W - 1 : v === H - 1 || x === 14 ? 1.5 : W / 2 + (g(x, y) - 0.5) * 1.3;
    return ramp[clampI(s + 0.5, W)];
  });
}
export function icePx(packed: boolean, n = 0): Px {
  if (packed) return facetsPx(pal(['#6f97da', '#83a9e6', '#96b9ef', '#abc9f6', '#c3dafb', '#dfecff']), 2351 + n * 7, 9, 0.9, 1.2, 0.6);
  const s = slabs(2353 + n * 7, { n: 5, tone: 2.2, tilt: 0.5, vary: 0.3, kx: 1, ky: 1, rim: 0 }), p = s.px(pal(['#86aef2', '#95bbf5', '#a4c7f8', '#b4d3fa', '#c6e0fc', '#d9ecfe']));
  // white fractures running down into it, and a few trapped bubbles
  for (const [x0, y0, path] of (n ? [[4, 10, 'rur']] : [[4, 3, 'eerde'], [11, 9, 'wdw']]) as [number, number, string][]) {
    let x = x0, y = y0;
    for (const ch of path) { p.set(x, y, '#eef8ff'); p.set(x + 1, y, mixC(p.get(x + 1, y), hex('#7ba4ee'), 0.5)); if (ch === 'r' || ch === 'e' || ch === 'u') x++; if (ch === 'l' || ch === 'w') x--; if (ch === 'd' || ch === 'e' || ch === 'w') y++; if (ch === 'u') y--; }
  }
  for (const [x, y] of n ? [[12, 3]] : [[4, 12]]) { p.set(x, y, '#e6f4ff'); p.set(x, y + 1, '#8db3f2'); }
  return p;
}
export function farmlandPx(): Px {
  // ridges with a soft crumbling crest, dark wet furrows between
  const R = pal(['#2a1a10', '#3a2517', '#4b321f', '#5d4029', '#705036', '#856244']), c = cells(2361, 18, 0.8, 1.4), g = tileNoise(2362, 6, 1);
  const s = lumps(c, 2363, { tone: 0, vary: 0.4, light: 0.6 });
  return s.each((x, y, v) => { const f = (y + (g(x, 0) > 0.6 ? 1 : 0)) & 3; return v + [3.6, 4.2, 2.2, 0.2][f]; }).px(R);
}
/** Clay drawn out by hand: long soft strokes. */
export function smearPx(ramp: RGB[], seed: number, long = 1): Px {
  const n = tileNoise(seed, Math.max(2, Math.round(4 / long)), 7), m = tileNoise(seed + 1, 4, 4), W = ramp.length;
  return new Steps().each((x, y) => W / 2 - 0.5 + (n(x, y) - 0.5) * 3 + (m(x, y) - 0.5) * 1.4).clean().px(ramp);
}
export function mudPx(n = 0): Px {
  const c = cells(2371 + n * 7, 7, 0.8, 1.2), p = lumps(c, 2372, { tone: 2.4, vary: 0.3, light: 0.9 }).clean().px(pal(['#2b2828', '#383433', '#46413f', '#544e4a', '#645d57', '#776f67']));
  for (const [x, y] of n ? [[9, 11]] : [[4, 3], [11, 8]]) { p.set(x, y, '#a39a90'); p.set(x + 1, y, '#a39a90'); p.set(x + 2, y, '#8a8178'); } // wet glints
  return p;
}
export const cobblePx = (seed?: number, ramp?: RGB[]): Px => cobbleSteps(seed).px(ramp ?? pal(['#43454d', '#5a5d65', '#6d7076', '#7f8185', '#8f8f8f', '#a09f9a', '#b3b1a8']));

// --- garden and utility blocks --------------------------------------------------------

/** Rounded ribs of the given widths, darker toward the top and foot of the block. */
export function ribsPx(ramp: RGB[], w: number[], seed: number, ends = 1): Px {
  const g = tileNoise(seed, 4, 5), W = ramp.length, at: [number, number][] = [];
  for (const cw of w) for (let i = 0; i < cw; i++) at.push([i, cw]);
  return new Px().fill((x, y) => {
    const [i, cw] = at[x], t = i / (cw - 1);
    let s = i === 0 ? 0 : W - 1.6 - Math.abs(t - 0.4) * 5.2 + (g(x, y) - 0.5) * 1.6;
    if (y === 0 || y === 15) s -= 1.4 * ends; else if (y === 1 || y === 14) s -= 0.7 * ends;
    return ramp[clampI(s + 0.5, W)];
  });
}
export function cactusPx(top: boolean): Px {
  const R = pal(['#1a4a2a', '#256238', '#317b45', '#429455', '#5bad68', '#80c784']);
  if (top) return new Px().fill((x, y) => {
    // ribs running in to the crown
    const u = x - 7.5, v = y - 7.5, d = Math.hypot(u, v), a = ((Math.atan2(v, u) / 6.283 + 1) * 8 + 0.25) % 1;
    if (Math.max(Math.abs(u), Math.abs(v)) > 7) return R[0];
    return d < 1.6 ? (d < 1 ? '#f3e6a8' : R[1]) : a < 0.25 && d > 2.4 ? R[0] : R[clampI(4.6 - a * 2.4 - (u + v > 3 ? 1 : 0) + (d < 3.4 ? 0.8 : 0), 6)];
  });
  const p = ribsPx(R, [5, 6, 5], 2501, 0);
  // stars of spines sitting on the ribs
  for (const [x, y] of [[2, 2], [8, 5], [13, 9], [2, 10], [8, 13], [13, 1]]) { p.set(x, y, '#fdf6d8'); p.set(x - 1, y, '#d8cf9c'); p.set(x + 1, y, '#d8cf9c'); p.set(x, y - 1, '#d8cf9c'); p.set(x, y + 1, '#1a4a2a'); }
  return p;
}
const PUMPKIN_R = pal(['#7f3a0c', '#a04d10', '#be6315', '#d67c1f', '#e99734', '#f8b758']);
export const pumpkinSidePx = (): Px => ribsPx(PUMPKIN_R, [4, 5, 4, 3], 8810);
/** Ribs or stripes meeting at a stalk. */
export function crownPx(ramp: RGB[], spokes: number, stem: string[], seed: number): Px {
  const g = tileNoise(seed, 4), W = ramp.length;
  const p = new Px().fill((x, y) => {
    const u = x - 7.5, v = y - 7.5, a = (Math.atan2(v, u) / 6.283 + 1) * spokes, d = Math.hypot(u, v), t = a % 1;
    return ramp[clampI((t < 0.2 && d > 2 ? 0 : W - 1.4 - Math.abs(t - 0.55) * 4 - (u + v) * 0.1) + (g(x, y) - 0.5) * 1.4 - (Math.max(Math.abs(u), Math.abs(v)) > 7 ? 1.4 : 0) + 0.5, W)];
  });
  overlay(p, ['.aab.', 'abbcc', 'abccd', '.ccd.'], { a: stem[0], b: stem[1], c: stem[2], d: stem[3] }, 5, 6);
  return p;
}
export const pumpkinTopPx = (): Px => crownPx(PUMPKIN_R, 8, ['#93a04a', '#74833a', '#56652a', '#3c471d'], 2511);
const MELON_R = pal(['#2c5217', '#3a681d', '#4b7f26', '#619733', '#84b34a', '#b5d272']);
export function melonSidePx(): Px {
  // pale jagged stripes on a dark rind
  const g = tileNoise(2521, 4, 8), w = tileNoise(2522, 3, 6), p = new Px();
  return p.fill((x, y) => {
    const u = (x + Math.round((w(x, y) - 0.5) * 3) + 16) % 8, s = u === 0 ? 4 : u === 1 ? 5 : u === 2 ? 4 : u === 3 ? 2.6 : u < 6 ? 1 : 1.8;
    return MELON_R[clampI(s + (g(x, y) - 0.5) * 1.4 - (y === 0 || y === 15 ? 1.2 : 0) + 0.5, 6)];
  });
}
export const melonTopPx = (): Px => crownPx(MELON_R, 7, ['#b59a5a', '#94783e', '#6f582a', '#4d3c1c'], 2523);

/** Loose heap: small lumps, some in another colour. */
export function heapPx(ramp: RGB[], bits: string[], share: number, seed: number): Px {
  const c = cells(seed, 22), r = mulberry32(seed + 5), p = lumps(c, seed + 1, { tone: 2.2, vary: 0.8, light: 1.1, gap: 0.5 }).px(ramp);
  const of = Array.from({ length: c.n }, () => (r() < share ? hex(bits[(r() * bits.length) | 0]) : null));
  return p.fill((x, y) => { const k = (y << 4) | x, b = of[c.id[k]]; return b && c.edge[k] >= 0.5 ? shade(b, c.dx[k] + c.dy[k] < 0 ? 1.12 : 0.84) : p.get(x, y); });
}
/** Embers under ash: grey lumps with a red glow in the gaps. */
export function embersPx(): Px {
  const c = cells(2531, 15), s = lumps(c, 2532, { tone: 2.4, vary: 0.9, light: 1.2 }), R = pal(['#2a2627', '#3b3637', '#524c4b', '#6d6561', '#8d847d']), r = mulberry32(2533);
  return new Px().fill((x, y) => { const k = (y << 4) | x; return c.edge[k] < 0.6 ? (r() < 0.3 ? '#ffb347' : r() < 0.55 ? '#ee6a1c' : '#8f2f10') : R[clampI(s.v[k] + 0.5, 5)]; });
}
/** Forged iron: a hammered face with a bright worn edge. */
export function anvilPx(top: boolean): Px {
  const R = pal(['#1f2228', '#2f333a', '#40454e', '#535a64', '#6b737e', '#8b939d']), p = lumps(cells(2541, 12, 0.8, 1.2), 2542, { tone: 2.2, vary: 0.5, light: 0.7 }).clean().px(R);
  for (let i = 0; i < 16; i++) { p.set(i, 0, R[5]); p.set(i, 1, R[4]); p.set(i, 15, R[0]); }
  if (top) for (let y = 4; y <= 11; y++) for (let x = 2; x <= 13; x++) p.set(x, y, y === 4 || x === 2 ? R[1] : y === 11 || x === 13 ? R[5] : R[clampI(4 - ((x + y * 2) % 7 < 2 ? 1 : 0), 6)]);
  return p;
}
/** Sinter crust round a hot spring's mouth: rings of mineral colour. */
export function ventPx(top: boolean): Px {
  const R = pal(['#a89f8b', '#bfb6a2', '#d1c9b7', '#dfd8c8', '#ebe5d7', '#f6f2e8']), p = slabs(2551, { n: 8, tone: 3, tilt: 0.6, vary: 0.4, rim: 0.9 }).px(R);
  if (!top) { const g = tileNoise(2552, 5, 1); for (let x = 0; x < 16; x++) { const d = 2 + Math.round(g(x, 0) * 2.4); for (let y = 0; y < d; y++) p.set(x, y, y === 0 ? '#eec37a' : y === d - 1 ? '#a8642c' : '#d19a4c'); p.mul(x, d, 0.84); } return p; }
  return p.fill((x, y) => {
    const u = x - 7.5, v = y - 7.5, d = Math.hypot(u, v), lit = u + v < 0;
    return d < 1.6 ? '#0f2830' : d < 2.6 ? '#1b4f58' : d < 3.5 ? (lit ? '#2b7f86' : '#58b9ba') : d < 4.5 ? (lit ? '#b98235' : '#f0c878') : d < 5.5 ? (lit ? '#dba552' : '#b9702f') : d < 6.4 && !lit ? '#8f8674' : p.get(x, y);
  });
}
/** Mushroom cap: soft domed skin, with raised pale warts for the red one. */
export function capPx(red: boolean): Px {
  if (!red) return smearPx(pal(['#6b4c35', '#7c5a40', '#8d694c', '#9e795a', '#b18c6b']), 2561);
  const p = smearPx(pal(['#8a1a1a', '#a32220', '#bb2e28', '#cf4034', '#e25b48']), 2563);
  for (const [x, y, big] of [[3, 3, 1], [11, 2, 0], [8, 8, 1], [1, 11, 0], [12, 12, 1]] as const) overlay(p, big ? ['.hww.', 'hwwwm', 'wwwwm', 'wwwmd', '.mmd.'] : ['.hw.', 'hwwm', '.mmd'], { h: '#ffffff', w: '#f3ebde', m: '#d3c3b4', d: '#8a3a30' }, x - 2, y - 1);
  return p;
}
export const stemPx = (): Px => columnsPx(pal(['#a59d8d', '#bdb5a5', '#cfc8b9', '#ddd7ca', '#e9e4d9', '#f5f2ea']), 2571, [5, 4, 4, 3], 0);
/** Dark stone casing with a chamfered frame, for the redstone machines. */
export function casingPx(light: boolean): Px {
  const R = light ? pal(['#6c6f75', '#898b8f', '#9d9e9f', '#ababa9', '#b9b8b3', '#cbc9c2']) : pal(['#24262b', '#34373d', '#42454c', '#50545b', '#646870', '#7e828a']);
  return platePx(R, light ? 2581 : 2583);
}
