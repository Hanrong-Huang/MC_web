// The surfaces of the giant's room, painted by code: twelve materials (grey, to
// be tinted) and six prints (colour, with how much they cover). All of them are
// layers of one texture, so the whole room is one material. It is painted a
// slice at a time while the gate is still ahead (prepare), and finished when
// the player steps in.

import { M, T } from './room';

export const SIZE = 256, LAYERS = 18;
export const pixels = new Uint8Array(SIZE * SIZE * LAYERS * 4);

type RGB = readonly [number, number, number];
const hash = (x: number, y: number, k: number): number => {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(k | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
/** soft noise that closes over the edges; `s` cells across the layer */
const soft = (x: number, y: number, sx: number, sy: number, k: number): number => {
  const u = x / SIZE * sx, v = y / SIZE * sy, i = Math.floor(u), j = Math.floor(v);
  let a = u - i, b = v - j;
  a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b);
  const h = (p: number, q: number): number => hash(((p % sx) + sx) % sx, ((q % sy) + sy) % sy, k);
  return (h(i, j) * (1 - a) + h(i + 1, j) * a) * (1 - b) + (h(i, j + 1) * (1 - a) + h(i + 1, j + 1) * a) * b;
};
const step5 = (v: number, n = 6): number => Math.round(v * n) / n;

/** grey 0..1.27 (1 = the tint itself) */
const GREY: Record<number, (x: number, y: number) => number> = {
  [T.PLAIN]: (x, y) => 0.97 + step5(soft(x, y, 16, 16, 1) - 0.5, 8) * 0.09 + (hash(x, y, 2) > 0.985 ? -0.07 : 0),
  [T.BOARDS]: (x, y) => {
    const row = y >> 6, off = (row * 97) % 256, seam = y % 64, end = (x + off) % 256;
    if (seam < 1) return 0.42;
    if (end < 1) return 0.5;
    const g = soft(x + row * 50, y, 6, 64, 3 + row) * 0.6 + soft(x, y, 12, 128, 9) * 0.4;
    return (0.84 + hash(row, 0, 4) * 0.18) * (0.86 + step5(g, 7) * 0.26) * (seam < 2 ? 1.12 : seam > 62 ? 0.8 : 1);
  },
  [T.GRAIN]: (x, y) => {
    const w = soft(x, y, 4, 8, 5) * 14, l = soft(x, y + w, 5, 56, 6), f = soft(x, y + w, 10, 128, 7);
    const kx = ((x - 70 + 128) & 255) - 128, ky = ((y - 90 + 128) & 255) - 128, r = Math.hypot(kx * 0.4, ky); // a knot
    return 0.82 + step5(l * 0.65 + f * 0.35, 8) * 0.3 - (r < 7 ? 0.2 - r * 0.02 : r < 16 ? 0.06 * ((r | 0) & 1) : 0);
  },
  [T.WEAVE]: (x, y) => { // the loops of a rug, in rows
    const row = y >> 3, u = (x + (row & 1) * 4) & 7, v = y & 7, d = Math.hypot(u - 3.5, v - 3.5);
    return (d > 4.4 ? 0.6 : d > 3.2 ? 0.8 : 1.02 - (v > 4 ? 0.12 : 0)) * (0.9 + hash((x + (row & 1) * 4) >> 3, row, 11) * 0.2);
  },
  [T.KNIT]: (x, y) => { const c = x % 16, v = (y + (c < 8 ? c : 15 - c)) % 8; return (c === 0 ? 0.66 : v < 1 ? 0.72 : v < 5 ? 1.05 : 0.9) * (0.94 + soft(x, y, 8, 8, 13) * 0.1); },
  [T.CLOTH]: (x, y) => 0.92 + ((x & 1) ^ (y & 1) ? 0.05 : -0.05) + step5(soft(x, y, 20, 20, 15) - 0.5, 5) * 0.1 + (hash(x >> 1, y, 16) > 0.97 ? 0.08 : 0),
  [T.CARD]: (x, y) => 0.94 + ((y % 6) < 1 ? -0.09 : (y % 6) < 2 ? 0.05 : 0) + step5(soft(x, y, 14, 10, 17) - 0.5, 5) * 0.09 + (hash(x, y, 18) > 0.98 ? -0.1 : 0),
  [T.PAPER]: (x, y) => 0.99 + (hash(x >> 1, y >> 1, 19) - 0.5) * 0.05 - (y % 32 === 0 ? 0.13 : 0),
  [T.TIN]: (x, y) => 0.94 + step5(soft(x, y, 3, 100, 20) - 0.5, 6) * 0.16 + (hash(x >> 4, y, 21) > 0.985 ? 0.2 : 0) - (hash(x >> 3, y >> 1, 22) > 0.992 ? 0.2 : 0),
  [T.WICKER]: (x, y) => {
    const over = ((x >> 5) + (y >> 4)) & 1, u = x & 31, v = y & 15;
    return over ? (v < 1 || v > 14 ? 0.45 : 0.78 + 0.3 * Math.sin((v / 15) * 3.14) * (0.8 + 0.2 * Math.sin((u / 31) * 3.14))) : (u < 2 || u > 29 ? 0.4 : 0.6 + 0.24 * Math.sin((u / 31) * 3.14) + ((u & 7) === 0 ? -0.08 : 0));
  },
  [T.PAGES]: (x, y) => 0.92 + (hash(0, y, 23) - 0.5) * 0.24 + (hash(x >> 5, y, 24) - 0.5) * 0.08,
  [T.WALL]: (x, y) => 0.98 + step5(soft(x, y, 40, 40, 25) - 0.5, 4) * 0.05 + (hash(x, y, 26) - 0.5) * 0.03,
};

const hex = (h: number): RGB => [h >> 16 & 255, h >> 8 & 255, h & 255];
/** 5 x 7 letters and small pictures (8 x 8) for toy blocks and keys, one string of rows each */
const LETTERS = ('01110100011000111111100011000110001,11110100011000111110100011000111110,01111100001000010000100001000001111,11110100011000110001100011000111110,11111100001000011110100001000011111,'
  + '11111100001000011110100001000010000,01111100001000010011100011000101111,10001100011000111111100011000110001,01110001000010000100001000010001110,00111000100001000010000101001001100,'
  + '10001100101010011000101001001010001,10000100001000010000100001000011111,10001110111010110101100011000110001,10001110011010110011100011000110001,01110100011000110001100011000101110,'
  + '11110100011000111110100001000010000,01110100011000110001101011001001101,11110100011000111110101001001010001,01111100001000001110000010000111110,11111001000010000100001000010000100,'
  + '10001100011000110001100011000101110,10001100011000110001100010101000100,10001100011000110101101011010101010,10001100010101000100010101000110001,10001100010101000100001000010000100,11111000010001000100010001000011111').split(',');
/** star, moon, house, heart, arrow up, dot, cat's face, note, sun, drop, keyhole, wave */
const PICS = ['0001100000011000111111110111111000111100011111100110011001000010', '0011110001110000111000001110000011100000111000000111000000111100', '0001100000111100011111101111111101111110011001100110011001111110',
  '0110011011111111111111111111111101111110001111000001100000000000', '0001100000111100011111101111111100011000000110000001100000011000', '0000000000111100011111100111111001111110011111100011110000000000',
  '1000000111000011111111111011110111111111110110110111111000111100', '0001111100011111000100010001000100010001011101111111111101100110', '1001100101111110011001101100001111000011011001100111111010011001',
  '0001100000011000001111000011110001111110011111100111111000111100', '0011110001100110011001100011110000011000000110000011110000111100', '0000000001100110100110010000000001100110100110010000000000000000'];

/** r, g, b, and how much of it covers what is beneath (0..1) */
type Print = (x: number, y: number) => readonly [number, number, number, number];
const NONE4 = [255, 255, 255, 0] as const;
const over = (c: RGB, a = 1): [number, number, number, number] => [c[0], c[1], c[2], a];
const FIELD = hex(0x27475a), DEEP = hex(0x1c3447), CREAM = hex(0xe0cfa8), CORAL = hex(0xb5563f), GOLD = hex(0xc9983f), SAGE = hex(0x5f8a72);

const PRINTS: Record<number, Print> = {
  // a round night sky, woven: rings of the moon, planets going round, stars, a border of flags
  [M.RUG]: (x, y) => {
    const e = Math.min(x, y, 255 - x, 255 - y), n = hash(x, y, 30) > 0.93 ? 0.9 : 1, q = (c: RGB): [number, number, number, number] => [c[0] * n, c[1] * n, c[2] * n, 1];
    if (e < 3) return q(CREAM);
    if (e < 15) { const u = (x < y === 255 - x < y || Math.min(y, 255 - y) === e ? x : y) % 18, k = e - 3; return q(k > 11 - Math.abs(u - 9) * 1.3 ? DEEP : ((x + y) / 18 | 0) % 3 === 0 ? CORAL : GOLD); }
    if (e < 18) return q(CREAM);
    const dx = x - 127.5, dy = y - 127.5, r = Math.hypot(dx, dy);
    if (r < 19) return q(Math.hypot(dx + 8, dy - 5) < 17 ? CREAM : GOLD);
    for (const [R, u, s, c] of [[42, 0.7, 7, CORAL], [42, 3.6, 4, CREAM], [68, 2.2, 9, SAGE], [68, 5.1, 6, GOLD], [94, 0.2, 6, CREAM], [94, 1.7, 10, GOLD], [94, 3.9, 8, CORAL]] as [number, number, number, RGB][]) {
      const d = Math.hypot(dx - Math.cos(u) * R, dy - Math.sin(u) * R);
      if (d < s) return q(d < s - 2 && ((dy * 0.7 + dx * 0.3) / 3 | 0) % 2 === 0 ? c : [c[0] * 0.82, c[1] * 0.82, c[2] * 0.82]);
      if (d < s + 1.4) return q(DEEP);
    }
    for (const R of [42, 68, 94]) if (Math.abs(r - R) < 1.1) return q(CREAM);
    if (r > 104) { const sx = (x + (y >> 4 & 1) * 11) % 22 - 11, sy = y % 16 - 8, st = Math.abs(sx) + Math.abs(sy); if (st < 3 && hash(x / 22 | 0, y >> 4, 31) > 0.35) return q(CREAM); }
    return q(((r / 13 | 0) & 1) ? FIELD : DEEP);
  },
  // patches, eight by eight, sewn together
  [M.QUILT]: (x, y) => {
    const i = x >> 5, j = y >> 5, u = x & 31, v = y & 31, k = Math.floor(hash(i, j, 40) * 6), a = [hex(0x9c4a44), hex(0x46607c), hex(0xc7a25c), hex(0x5f7d62), hex(0xb9a58c), hex(0x6d5273)][k];
    if (u < 1 || v < 1) return over([40, 34, 44], 0.75);
    if ((u === 3 || v === 3 || u === 28 || v === 28) && ((u + v) & 3) < 2) return over(CREAM, 0.8);
    const p = Math.floor(hash(i, j, 41) * 5);
    const on = p === 0 ? (u >> 2 & 1) === 0 : p === 1 ? ((u >> 2) + (v >> 2) & 1) === 0 : p === 2 ? Math.hypot((u & 7) - 3.5, (v & 7) - 3.5) < 2.4 : p === 3 ? Math.abs(u - 16) + Math.abs(v - 16) < 9 : false;
    return over(on ? [a[0] * 0.72 + 60, a[1] * 0.72 + 58, a[2] * 0.72 + 52] : a);
  },
  // wallpaper: broad stripes, small moons and stars
  [M.STARS]: (x, y) => {
    const s = (x >> 5) & 1, u = x % 64, v = (y + ((x >> 6) & 1) * 32) % 64, base: [number, number, number, number] = [255, 255, 255, s ? 0.05 : 0];
    const a = u - 16, b = v - 20, c = u - 48, d = v - 46;
    if (Math.abs(a) + Math.abs(b) < 5 && (Math.abs(a) < 1 || Math.abs(b) < 1 || Math.abs(a) + Math.abs(b) < 3)) return over(GOLD, 0.6);
    if (Math.hypot(c, d) < 6 && Math.hypot(c + 3, d - 1) > 5) return over(CREAM, 0.55);
    return (x & 31) === 0 ? over([255, 255, 255], 0.12) : base;
  },
  // 8 x 8 signs of 32: letters, then pictures
  [M.SIGNS]: (x, y) => {
    const n = (x >> 5) + (y >> 5) * 8, u = x & 31, v = y & 31;
    if (n < 26) { const a = Math.floor((u - 8.5) / 3), b = Math.floor((v - 5.5) / 3); return a >= 0 && a < 5 && b >= 0 && b < 7 && LETTERS[n][b * 5 + a] === '1' ? over(hex(0xf3e7c8)) : NONE4; }
    const p = PICS[n - 32];
    if (!p) return NONE4;
    const a = Math.floor((u - 4) / 3), b = Math.floor((v - 4) / 3);
    return a >= 0 && a < 8 && b >= 0 && b < 8 && p[b * 8 + a] === '1' ? over(hex(0xf3e7c8)) : NONE4;
  },
  // 8 backs of books, 32 wide, all the way up
  [M.SPINE]: (x, y) => {
    const n = x >> 5, u = x & 31, v = y, g = n & 1 ? GOLD : CREAM;
    if (u < 2 || u > 29) return over([0, 0, 0], 0.22);
    for (const b of [[14, 20], [36, 40], [200, 206], [228, 240]][n % 4 === 3 ? 0 : 1] ? [16, 40, 206, 234] : []) if (Math.abs(v - b) < (b === 40 || b === 206 ? 2 : 4)) return over(g, 0.85);
    if (v > 62 && v < 186 && u > 9 && u < 23) { // a title nobody can read
      const w = (v - 62) >> 3, on = hash(w, n, 50) > 0.22, k = (v - 62) & 7, c = (u - 10) >> 2;
      if (on && k > 1 && k < 7 && hash(c, w * 3 + (k >> 1), 51 + n) > 0.42) return over(g, 0.9);
    }
    if (n % 3 === 0 && Math.abs(u - 16) + Math.abs(v - 220) < 8) return over(g, 0.9);
    return NONE4;
  },
  // 4 x 4 larger prints of 64: covers, labels, a dial, a target, a crossing
  [M.PRINT]: (x, y) => {
    const n = (x >> 6) + (y >> 6) * 4, u = x & 63, v = y & 63, e = Math.min(u, v, 63 - u, 63 - v), dx = u - 31.5, dy = v - 31.5, r = Math.hypot(dx, dy);
    switch (n) {
      case 0: return e > 5 && e < 8 ? over(GOLD, 0.9) : r < 13 && Math.hypot(dx + 5, dy - 3) > 11 ? over(CREAM, 0.95) : e > 12 && hash(u >> 1, v >> 1, 60) > 0.985 ? over(CREAM) : NONE4;
      case 1: return e < 3 ? over(CREAM, 0.7) : v > 18 && v < 46 && Math.abs(dx) < (46 - v) * 0.7 ? over(hex(0x5f8a72), 0.95) : v >= 46 && v < 50 && Math.abs(dx) < 20 ? over(CREAM, 0.9) : NONE4;
      case 2: return e > 4 && e < 7 ? over(CREAM, 0.8) : r < 16 ? over(((Math.atan2(dy, dx) * 4 / Math.PI + 8.5) | 0) & 1 ? CORAL : CREAM, 0.9) : NONE4;
      case 3: { const h = v > 20 && v < 44 && u > 10 && u < 54; return h ? over((v & 7) < 2 && u < 14 + hash(v >> 3, 1, 61) * 38 ? hex(0x4a4238) : CREAM, 0.95) : NONE4; } // a label with writing
      case 4: return r < 30 && r > 26 ? over(GOLD) : r < 26 && r > 23 && ((Math.atan2(dy, dx) * 6 / Math.PI + 12.5) % 1) < 0.2 ? over(CREAM) : r < 4 ? over(GOLD) : NONE4;
      case 5: return r < 28 ? over((r / 7 | 0) & 1 ? CREAM : CORAL, 0.92) : NONE4;
      case 6: return ((u >> 3) + (v >> 3)) & 1 ? over(CREAM, 0.8) : NONE4;
      case 7: return Math.abs(u - v) < 5 || Math.abs(63 - u - v) < 5 ? over(CREAM, 0.8) : NONE4;
      case 8: return v % 8 === 0 ? over(hex(0x6f86a6), 0.6) : u === 10 ? over(CORAL, 0.7) : v > 8 && hash(u >> 1, v >> 3, 62) > 0.45 && (v & 7) > 3 && u > 13 && u < 56 ? over(hex(0x39465e), 0.75) : NONE4; // a page of homework
      case 9: return e > 2 && e < 5 ? over(hex(0x2b3a52), 0.8) : r < 20 ? over([hex(0xb5563f), hex(0xc9983f), hex(0x5f8a72), hex(0x46607c)][(r / 5) | 0], 0.95) : NONE4;
      case 10: return (u & 15) < 8 ? over(CREAM, 0.85) : NONE4;
      case 11: return Math.abs(dy) < 3 || Math.abs(dx) < 3 ? over(GOLD, 0.95) : NONE4; // ribbon
      default: return NONE4;
    }
  },
};

/** Paint a few rows at a time. */
function* work(): Generator<void> {
  for (let l = 0; l < LAYERS; l++) {
    const grey = GREY[l], print = PRINTS[l];
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        const i = ((l * SIZE + y) * SIZE + x) * 4;
        if (grey) { const v = Math.max(0, Math.min(255, grey(x, y) * 200)); pixels[i] = pixels[i + 1] = pixels[i + 2] = v; pixels[i + 3] = 255; } else { const c = print(x, y); pixels[i] = c[0]; pixels[i + 1] = c[1]; pixels[i + 2] = c[2]; pixels[i + 3] = c[3] * 255; }
      }
      if (y % 8 === 7) yield;
    }
  }
}
export const paintAll = work;
