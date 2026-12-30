// Pictures of the clocktower's blocks. The same painters fill the small sheet
// the moving pieces wear (draw.ts), so a plate on a wall and one on a wheel match.

import { mulberry32 } from '../../engine/Noise';
import { clampI, fbm, hex, mixC, pal, Px, rampFill, type RGB } from '../../engine/TexturesKit';

const SOOT = pal(['#33282a', '#45383a', '#554645', '#64544f', '#746259', '#877365']);
const BRASS = pal(['#5c3f17', '#7c5720', '#9d722b', '#bd8f3a', '#d8ad55', '#f0d083']);
const VERD = pal(['#2c4a44', '#3a6158', '#4c786b', '#62907d', '#82a78e', '#a8bf9f']);
const IRON = pal(['#1f2126', '#2a2d33', '#363a41', '#444950', '#555b62', '#6b7278']);
const SLATE = pal(['#30343a', '#40454b', '#51575c', '#62686b', '#757a7a', '#8d918d']);
const WAX = pal(['#a88d63', '#c2a677', '#d6bd8e', '#e6d2a6', '#f2e4c1', '#fbf3dc']);
const PALE = pal(['#8f8b80', '#a7a295', '#bcb7a8', '#cdc8b9', '#dcd8ca', '#ebe8dd']);
const WOOD = pal(['#2e170e', '#412115', '#55301d', '#6a3f27', '#7f5033', '#966444']);

const each = (f: (x: number, y: number) => void): void => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) f(x, y); };
/** a plate: worn metal, lit from above, a dark seam round it, rivets in its corners */
function plate(R: RGB[], seed: number, rivets = true): Px {
  const n = fbm(seed, [[4, 0.4, 2], [8, 0.35], [16, 0.25]], 1.3), p = new Px().fill((x, y) => R[clampI(1.6 + n(x, y) * 2.6 + (15 - y) * 0.03, 6)]);
  for (let i = 0; i < 16; i++) { p.set(i, 0, mixC(R[4], R[5], 0.5)); p.set(0, i, R[4]); p.set(i, 15, R[0]); p.set(15, i, R[0]); }
  if (rivets) for (const [x, y] of [[2, 2], [12, 2], [2, 12], [12, 12]]) { p.set(x, y, R[5]); p.set(x + 1, y, R[4]); p.set(x, y + 1, R[3]); p.set(x + 1, y + 1, R[0]); }
  return p;
}
function brick(seed: number, old: boolean): Px {
  const n = fbm(seed, [[4, 0.5], [16, 0.5]], 1.6), r = mulberry32(seed), tone = Array.from({ length: 12 }, () => r());
  const p = new Px().fill((x, y) => {
    const row = y >> 2, X = (x + (row & 1) * 4) & 15, b = tone[(row * 2 + (X >> 3)) % 12];
    if ((y & 3) === 3 || (X & 7) === 7) return SOOT[0];
    return mixC(SOOT[clampI(1.5 + b * 2 + (n(x, y) - 0.5) * 2 + ((y & 3) === 0 ? 0.9 : 0), 6)], hex('#6b4030'), b > 0.72 ? 0.35 : 0);
  });
  if (old) {
    for (let i = 0; i < 5; i++) { let x = (r() * 16) | 0; const y0 = (r() * 10) | 0; for (let j = 0; j < 6; j++) { p.set(x, y0 + j, mixC(p.get(x, y0 + j), VERD[3], 0.5 - j * 0.07)); if (r() < 0.2) x++; } } // what runs down from the brass
    for (let i = 0; i < 3; i++) { let x = (r() * 16) | 0, y = (r() * 16) | 0; for (let j = 0; j < 5; j++) { p.set(x, y, '#171214'); if (r() < 0.6) x++; else y++; } }
  }
  return p;
}

type Make = () => Px;
export const CLOCK_TILES: Record<string, Make> = {
  ct_brick: () => brick(8201, false),
  ct_brick_old: () => brick(8207, true),
  ct_floor: () => {
    const n = fbm(8211, [[4, 0.4], [8, 0.3], [16, 0.3]], 1.5), p = new Px().fill((x, y) => SLATE[clampI(1.7 + n(x, y) * 2.4 + ((x >> 3) + (y >> 3)) % 2 * 0.5, 6)]);
    for (let i = 0; i < 16; i++) { p.set(i, 0, SLATE[0]); p.set(0, i, SLATE[0]); p.set(i, 1, SLATE[5]); if (i % 8 === 0) for (let j = 0; j < 16; j++) p.mul(i, j, 0.8); }
    for (const [x, y] of [[0, 0], [1, 0], [0, 1], [15, 0], [0, 15]]) p.set(x, y, BRASS[3]);
    return p;
  },
  ct_floor_side: () => {
    const p = plate(SLATE, 8213, false);
    for (let x = 0; x < 16; x++) { p.set(x, 0, SLATE[5]); p.set(x, 1, SLATE[3]); p.set(x, 2, BRASS[5]); p.set(x, 3, BRASS[4]); p.set(x, 4, BRASS[2]); p.set(x, 5, SLATE[0]); if (x % 4 === 1) { p.set(x, 9, BRASS[4]); p.set(x, 10, BRASS[3]); p.set(x + 1, 10, BRASS[2]); } }
    return p;
  },
  ct_brass: () => plate(BRASS, 8221),
  ct_brass_old: () => { const p = plate(BRASS, 8223), v = fbm(8224, [[4, 0.6], [8, 0.4]], 2.2); each((x, y) => { const k = v(x, y); if (k > 0.52) p.set(x, y, mixC(p.get(x, y), VERD[clampI(k * 5, 6)], 0.8)); }); return p; },
  ct_iron: () => {
    const p = plate(IRON, 8231);
    for (let i = 3; i < 13; i++) for (const x of [i, 15 - i]) { p.set(x, i, IRON[4]); p.set(x, i + 1, IRON[0]); }
    return p;
  },
  ct_lamp: () => {
    const p = new Px().fill((x, y) => { const d = Math.hypot(x - 7.5, y - 7.5); return d < 3 ? '#fff6d8' : d < 5 ? '#ffe09a' : d < 6.5 ? '#ffb851' : BRASS[2]; });
    for (let i = 0; i < 16; i++) { for (const q of [5, 10]) { p.set(q, i, mixC(p.get(q, i), BRASS[1], 0.75)); } p.set(i, 0, BRASS[5]); p.set(0, i, BRASS[4]); p.set(i, 15, BRASS[0]); p.set(15, i, BRASS[0]); }
    return p;
  },
  ct_glass: () => {
    const n = fbm(8241, [[4, 0.6], [8, 0.4]], 1.2), p = new Px().fill((x, y) => mixC(hex('#a9c4c6'), hex('#f1f7ea'), n(x, y)));
    for (let i = 0; i < 16; i++) { p.set(i, 0, IRON[2]); p.set(0, i, IRON[2]); p.set(i, 15, IRON[0]); p.set(15, i, IRON[0]); p.set(i, 1, '#ffffff'); }
    return p;
  },
  ct_wax: () => { const n = fbm(8251, [[8, 0.6, 3], [16, 0.4]], 1.4), r = mulberry32(8252), run = Array.from({ length: 16 }, () => 3 + r() * 9); return new Px().fill((x, y) => WAX[clampI(2 + n(x, y) * 1.6 + (y < run[x] ? 0.9 : 0) + (Math.abs(y - run[x]) < 1 ? 1.2 : 0) - (y - run[x] > 0 && y - run[x] < 2 ? 1.6 : 0), 6)]); },
  ct_wax_top: () => rampFill(new Px(), WAX.slice(2), fbm(8255, [[4, 0.6], [8, 0.4]], 1.3), 8256, 0.1),
  ct_candle: () => { const p = CLOCK_TILES.ct_wax(); each((x, y) => { p.set(x, y, mixC(p.get(x, y), hex('#ffd27a'), 0.75 * (1 - y / 16))); }); return p; },
  ct_candle_top: () => new Px().fill((x, y) => { const d = Math.hypot(x - 7.5, y - 7.5); return d < 2 ? '#fffbe6' : d < 4.5 ? '#ffe08a' : d < 6.5 ? '#ffbf5a' : '#e6cf9f'; }),
  ct_mosaic: () => new Px().fill((x, y) => {
    const a = x & 7, b = y & 7, d = Math.abs(a - 3.5) + Math.abs(b - 3.5), n = ((x * 7 + y * 13) % 5) * 0.03;
    const c = d > 6 ? hex('#c9b98a') : d > 4.6 ? hex('#1f4a43') : d < 2 ? hex('#d8ad55') : hex('#4f8f79');
    return mixC(c, hex('#ffffff'), n);
  }),
  ct_mosaic_side: () => { const p = CLOCK_TILES.ct_floor_side(); each((x, y) => { if (y > 5) p.set(x, y, mixC(p.get(x, y), hex('#3f7a68'), 0.6)); }); return p; },
  ct_soil: () => { const p = rampFill(new Px(), pal(['#23170f', '#2f2015', '#3c2a1b', '#4a3522', '#59422b']), fbm(8261, [[8, 0.5], [16, 0.5]], 1.8), 8262, 0.3); for (let i = 0; i < 16; i++) for (const [x, y] of [[i, 0], [i, 15], [0, i], [15, i]]) p.set(x, y, BRASS[3]); return p; },
  ct_planter: () => { const p = plate(VERD, 8265); for (let x = 0; x < 16; x++) { p.set(x, 1, BRASS[4]); p.set(x, 2, BRASS[2]); } for (const [x, y] of [[7, 6], [8, 6], [6, 7], [9, 7], [5, 8], [10, 8], [7, 8], [8, 8], [7, 9], [8, 9], [7, 10], [8, 10]]) p.set(x, y, BRASS[4]); return p; },
  ct_pipes: () => new Px().fill((x, y) => { const k = x % 5, c = pal(['#4a2415', '#7b3f23', '#b56a3c', '#e39a62'])[[1, 2, 3, 1, 0][k]]; return y === 5 || y === 6 ? (k === 4 ? IRON[0] : BRASS[k + 1]) : c; }),
  ct_dial: () => { const p = rampFill(new Px(), PALE, fbm(8271, [[4, 0.5], [16, 0.5]], 1.2), 8272, 0.1); for (let i = 0; i < 16; i++) { p.mul(i, 15, 0.86); p.mul(15, i, 0.86); } return p; },
  ct_dial_dark: () => { const p = rampFill(new Px(), SLATE.map((c) => mixC(c, hex('#1a2436'), 0.45)), fbm(8275, [[4, 0.5], [16, 0.5]], 1.4), 8276, 0.1); for (let i = 0; i < 16; i++) { p.mul(i, 15, 0.8); p.mul(15, i, 0.8); } return p; },
  ct_case: () => {
    const n = fbm(8281, [[16, 0.7, 3], [8, 0.3]], 1.6), p = new Px().fill((x, y) => WOOD[clampI(1.5 + n(x, y) * 3, 6)]);
    for (let i = 0; i < 16; i++) { p.set(i, 0, WOOD[5]); p.set(i, 15, WOOD[0]); p.set(0, i, WOOD[4]); p.set(15, i, WOOD[0]); }
    for (let i = 3; i < 13; i++) { p.set(i, 3, WOOD[0]); p.set(i, 12, WOOD[5]); p.set(3, i, WOOD[0]); p.set(12, i, WOOD[5]); }
    for (const [x, y] of [[7, 5], [8, 5], [6, 7], [9, 7], [7, 9], [8, 9], [7, 7], [8, 8]]) p.set(x, y, BRASS[4]);
    return p;
  },
  ct_case_top: () => { const n = fbm(8285, [[16, 0.7, 3], [8, 0.3]], 1.6); return new Px().fill((x, y) => WOOD[clampI(1 + n(x, y) * 3, 6)]); },
  // --- only on moving pieces
  ct_leaf: () => { const n = fbm(8291, [[4, 0.5], [8, 0.5]], 1.8); return new Px().fill((x, y) => (Math.abs(x - y) < 1 || ((x + y) % 5 === 0 && x > y) || ((x + y) % 5 === 0 && x < y - 1) ? '#8fcf6a' : pal(['#1f4a24', '#2c6330', '#3d7d3b', '#52964a', '#6cad5b'])[clampI(n(x, y) * 5, 5)])); },
  ct_bark: () => { const n = fbm(8295, [[8, 0.7, 2], [16, 0.3]], 1.8); return new Px().fill((x, y) => pal(['#2b1b12', '#3d281a', '#523824', '#684a30', '#7f5e3f'])[clampI(n(x, y) * 5, 5)]); },
  ct_petal: () => new Px().fill((x, y) => mixC(hex('#ffd9e4'), hex('#e2688f'), Math.min(1, Math.hypot(x - 7.5, y - 7.5) / 9))),
  ct_cloth: () => new Px().fill((x, y) => mixC(hex('#7a1f28'), hex('#a5333a'), ((x ^ y) & 3) / 4 + (y < 2 ? 0.4 : 0))),
  ct_glow: () => new Px().fill(() => '#ffffff'),
};
export const CLOCK_LIT = new Set(['ct_glow']);

export function registerClockTextures(tiles: Record<string, (c: CanvasRenderingContext2D, x: number, y: number) => void>): void {
  for (const [n, make] of Object.entries(CLOCK_TILES)) {
    if (['ct_leaf', 'ct_bark', 'ct_petal', 'ct_cloth', 'ct_glow'].includes(n)) continue;
    tiles[n] = (c, x, y) => { c.clearRect(x, y, 16, 16); make().put(c, x, y); };
  }
}
