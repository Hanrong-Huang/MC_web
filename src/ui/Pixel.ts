// Procedural pixel-art helpers for the DOM UI: a hand-drawn bitmap font (screen
// titles, stack counts), crisp 9x9 HUD icons and small GUI
// glyphs. Everything is painted at 1 art-pixel = 1 canvas pixel and scaled up in
// CSS with image-rendering: pixelated, so it stays razor sharp at any size.

import { ropeAt, weaveAt } from '../engine/Straw';

type Pal = Record<string, string>;

/** Paint a char-grid ('.' = transparent) into a fresh canvas. */
export function pixelCanvas(rows: string[], pal: Pal, cls = 'pix'): HTMLCanvasElement {
  const w = Math.max(...rows.map((r) => r.length));
  const c = document.createElement('canvas');
  c.width = w; c.height = rows.length;
  c.className = cls;
  const ctx = c.getContext('2d')!;
  for (let y = 0; y < rows.length; y++) {
    for (let x = 0; x < rows[y].length; x++) {
      const col = pal[rows[y][x]];
      if (!col) continue;
      ctx.fillStyle = col;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  return c;
}

/** Show a pixel canvas at an integer scale. */
export function scaled<T extends HTMLCanvasElement>(c: T, s: number): T {
  c.style.width = `${c.width * s}px`;
  c.style.height = `${c.height * s}px`;
  return c;
}

// ---------------------------------------------------------------------------
// Bitmap font: 7-row cap height, 2-row descenders, proportional widths
// ---------------------------------------------------------------------------

export const GLYPHS: Record<string, string[]> = {
  A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  B: ['####.', '#...#', '#...#', '####.', '#...#', '#...#', '####.'],
  C: ['.###.', '#...#', '#....', '#....', '#....', '#...#', '.###.'],
  D: ['####.', '#...#', '#...#', '#...#', '#...#', '#...#', '####.'],
  E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
  F: ['#####', '#....', '#....', '####.', '#....', '#....', '#....'],
  G: ['.####', '#....', '#....', '#..##', '#...#', '#...#', '.####'],
  H: ['#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  I: ['###', '.#.', '.#.', '.#.', '.#.', '.#.', '###'],
  J: ['....#', '....#', '....#', '....#', '#...#', '#...#', '.###.'],
  K: ['#...#', '#..#.', '#.#..', '##...', '#.#..', '#..#.', '#...#'],
  L: ['#....', '#....', '#....', '#....', '#....', '#....', '#####'],
  M: ['#...#', '##.##', '#.#.#', '#...#', '#...#', '#...#', '#...#'],
  N: ['#...#', '##..#', '#.#.#', '#..##', '#...#', '#...#', '#...#'],
  O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  P: ['####.', '#...#', '#...#', '####.', '#....', '#....', '#....'],
  Q: ['.###.', '#...#', '#...#', '#...#', '#...#', '#..#.', '.##.#'],
  R: ['####.', '#...#', '#...#', '####.', '#..#.', '#...#', '#...#'],
  S: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
  U: ['#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  V: ['#...#', '#...#', '#...#', '#...#', '.#.#.', '.#.#.', '..#..'],
  W: ['#...#', '#...#', '#...#', '#...#', '#.#.#', '##.##', '#...#'],
  X: ['#...#', '#...#', '.#.#.', '..#..', '.#.#.', '#...#', '#...#'],
  Y: ['#...#', '#...#', '.#.#.', '..#..', '..#..', '..#..', '..#..'],
  Z: ['#####', '....#', '...#.', '..#..', '.#...', '#....', '#####'],
  a: ['.....', '.....', '.###.', '....#', '.####', '#...#', '.####'],
  b: ['#....', '#....', '#.##.', '##..#', '#...#', '#...#', '####.'],
  c: ['.....', '.....', '.###.', '#...#', '#....', '#...#', '.###.'],
  d: ['....#', '....#', '.##.#', '#..##', '#...#', '#...#', '.####'],
  e: ['.....', '.....', '.###.', '#...#', '#####', '#....', '.####'],
  f: ['..##', '.#..', '####', '.#..', '.#..', '.#..', '.#..'],
  g: ['.....', '.....', '.####', '#...#', '#...#', '.####', '....#', '####.'],
  h: ['#....', '#....', '#.##.', '##..#', '#...#', '#...#', '#...#'],
  i: ['#', '.', '#', '#', '#', '#', '#'],
  j: ['...#', '....', '...#', '...#', '...#', '...#', '#..#', '.##.'],
  k: ['#...', '#...', '#..#', '#.#.', '##..', '#.#.', '#..#'],
  l: ['#.', '#.', '#.', '#.', '#.', '#.', '.#'],
  m: ['.....', '.....', '##.#.', '#.#.#', '#.#.#', '#...#', '#...#'],
  n: ['.....', '.....', '####.', '#...#', '#...#', '#...#', '#...#'],
  o: ['.....', '.....', '.###.', '#...#', '#...#', '#...#', '.###.'],
  p: ['.....', '.....', '#.##.', '##..#', '#...#', '####.', '#....', '#....'],
  q: ['.....', '.....', '.##.#', '#..##', '#...#', '.####', '....#', '....#'],
  r: ['.....', '.....', '#.##.', '##..#', '#....', '#....', '#....'],
  s: ['.....', '.....', '.####', '#....', '.###.', '....#', '####.'],
  t: ['.#.', '.#.', '###', '.#.', '.#.', '.#.', '..#'],
  u: ['.....', '.....', '#...#', '#...#', '#...#', '#...#', '.####'],
  v: ['.....', '.....', '#...#', '#...#', '#...#', '.#.#.', '..#..'],
  w: ['.....', '.....', '#...#', '#...#', '#.#.#', '#.#.#', '.####'],
  x: ['.....', '.....', '#...#', '.#.#.', '..#..', '.#.#.', '#...#'],
  y: ['.....', '.....', '#...#', '#...#', '#...#', '.####', '....#', '####.'],
  z: ['.....', '.....', '#####', '...#.', '..#..', '.#...', '#####'],
  0: ['.###.', '#...#', '#..##', '#.#.#', '##..#', '#...#', '.###.'],
  1: ['..#..', '.##..', '..#..', '..#..', '..#..', '..#..', '#####'],
  2: ['.###.', '#...#', '....#', '..##.', '.#...', '#....', '#####'],
  3: ['.###.', '#...#', '....#', '..##.', '....#', '#...#', '.###.'],
  4: ['...##', '..#.#', '.#..#', '#...#', '#####', '....#', '....#'],
  5: ['#####', '#....', '####.', '....#', '....#', '#...#', '.###.'],
  6: ['..##.', '.#...', '#....', '####.', '#...#', '#...#', '.###.'],
  7: ['#####', '#...#', '....#', '...#.', '..#..', '..#..', '..#..'],
  8: ['.###.', '#...#', '#...#', '.###.', '#...#', '#...#', '.###.'],
  9: ['.###.', '#...#', '#...#', '.####', '....#', '...#.', '.##..'],
  '!': ['#', '#', '#', '#', '#', '.', '#'],
  '?': ['.###.', '#...#', '....#', '...#.', '..#..', '.....', '..#..'],
  '.': ['.', '.', '.', '.', '.', '.', '#'],
  ',': ['.', '.', '.', '.', '.', '#', '#', '#'],
  ':': ['.', '#', '.', '.', '.', '#', '.'],
  "'": ['#', '#', '.', '.', '.', '.', '.'],
  '-': ['.....', '.....', '.....', '#####', '.....', '.....', '.....'],
  '+': ['.....', '..#..', '..#..', '#####', '..#..', '..#..', '.....'],
  '/': ['....#', '...#.', '...#.', '..#..', '.#...', '.#...', '#....'],
  '%': ['#...#', '#..#.', '...#.', '..#..', '.#...', '.#..#', '#...#'],
  '(': ['..#', '.#.', '#..', '#..', '#..', '.#.', '..#'],
  ')': ['#..', '.#.', '..#', '..#', '..#', '.#.', '#..'],
  ';': ['.', '#', '.', '.', '.', '#', '#', '#'],
  '"': ['#.#', '#.#', '...', '...', '...', '...', '...'],
  '&': ['.##..', '#..#.', '#.#..', '.#...', '#.#.#', '#..#.', '.##.#'],
  '=': ['.....', '.....', '#####', '.....', '#####', '.....', '.....'],
  '<': ['...#', '..#.', '.#..', '#...', '.#..', '..#.', '...#'],
  '>': ['#...', '.#..', '..#.', '...#', '..#.', '.#..', '#...'],
  '*': ['.....', '..#..', '#.#.#', '.###.', '#.#.#', '..#..', '.....'],
  '#': ['.#.#.', '.#.#.', '#####', '.#.#.', '#####', '.#.#.', '.#.#.'],
  '@': ['.####.', '#....#', '#.##.#', '#.##.#', '#.####', '#.....', '.####.'],
  '$': ['..#..', '.####', '#....', '.###.', '....#', '####.', '..#..'],
  '[': ['###', '#..', '#..', '#..', '#..', '#..', '###'],
  ']': ['###', '..#', '..#', '..#', '..#', '..#', '###'],
  '_': ['.....', '.....', '.....', '.....', '.....', '.....', '.....', '#####'],
  '~': ['.....', '.....', '.#..#', '#.#.#', '#..#.', '.....', '.....'],
  '\u2019': ['#', '#', '.', '.', '.', '.', '.'],
  '\u2018': ['#', '#', '.', '.', '.', '.', '.'],
  '\u201c': ['#.#', '#.#', '...', '...', '...', '...', '...'],
  '\u201d': ['#.#', '#.#', '...', '...', '...', '...', '...'],
  '\u2013': ['.....', '.....', '.....', '#####', '.....', '.....', '.....'],
  '\u2014': ['.......', '.......', '.......', '#######', '.......', '.......', '.......'],
  '\u2026': ['.....', '.....', '.....', '.....', '.....', '.....', '#.#.#'],
  '\u00d7': ['.....', '#...#', '.#.#.', '..#..', '.#.#.', '#...#', '.....'],
  '\u2715': ['#...#', '##.##', '.###.', '..#..', '.###.', '##.##', '#...#'],
  '\u2713': ['......', '.....#', '....##', '#..##.', '####..', '.##...', '......'],
  '\u2192': ['......', '...#..', '...##.', '######', '...##.', '...#..', '......'],
  '\u25b2': ['.......', '...#...', '..###..', '.#####.', '#######', '.......', '.......'],
  '\u25bc': ['.......', '.......', '#######', '.#####.', '..###..', '...#...', '.......'],
  '\u25b6': ['#....', '##...', '###..', '####.', '###..', '##...', '#....'],
  '\u25c0': ['....#', '...##', '..###', '.####', '..###', '...##', '....#'],
  ' ': ['...', '...', '...', '...', '...', '...', '...'],
};

const GLYPH_H = 9; // 7 cap rows + 2 descender rows

function glyph(ch: string): string[] {
  return GLYPHS[ch] ?? GLYPHS[ch.toUpperCase()] ?? GLYPHS['?'];
}

/** Width in art pixels of a string (1px tracking, no trailing gap). */
export function textWidth(text: string): number {
  let w = 0;
  for (const ch of text) w += glyph(ch)[0].length + 1;
  return Math.max(0, w - 1);
}

function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.round(((n >> 16) & 255) * k), g = Math.round(((n >> 8) & 255) * k), b = Math.round((n & 255) * k);
  return `rgb(${r},${g},${b})`;
}

/** Render text in the bitmap font with the classic 1px drop shadow (at 25%
 *  brightness, like vanilla). Returns a 1x canvas; scale it with `scaled()`. */
export function pixelText(text: string, color = '#ffffff', shadow = true): HTMLCanvasElement {
  const w = textWidth(text) + (shadow ? 1 : 0);
  const c = document.createElement('canvas');
  c.width = Math.max(1, w); c.height = GLYPH_H + (shadow ? 1 : 0);
  c.className = 'pix ptext';
  const ctx = c.getContext('2d')!;
  const paint = (ox: number, oy: number, col: string): void => {
    ctx.fillStyle = col;
    let x = ox;
    for (const ch of text) {
      const g = glyph(ch);
      for (let y = 0; y < g.length; y++) {
        for (let gx = 0; gx < g[y].length; gx++) if (g[y][gx] === '#') ctx.fillRect(x + gx, oy + y, 1, 1);
      }
      x += g[0].length + 1;
    }
  };
  if (shadow) paint(1, 1, color.startsWith('#') ? shade(color, 0.25) : 'rgba(0,0,0,0.6)');
  paint(0, 0, color);
  c.setAttribute('role', 'img');
  c.setAttribute('aria-label', text);
  return c;
}

const countCache = new Map<number, HTMLCanvasElement>();
/** Stack-count numeral (white, shadowed) shown bottom-right of a slot. */
export function countCanvas(n: number): HTMLCanvasElement {
  let base = countCache.get(n);
  if (!base) { base = pixelText(String(n), '#ffffff'); countCache.set(n, base); }
  const c = document.createElement('canvas');
  c.width = base.width; c.height = base.height;
  c.className = 'pix ptext';
  c.getContext('2d')!.drawImage(base, 0, 0);
  return scaled(c, 2);
}


// ---------------------------------------------------------------------------
// Small GUI glyphs
// ---------------------------------------------------------------------------

const FLAME = [
  '......F.......',
  '.....FF.......',
  '.....FFF..F...',
  '....FFYF..FF..',
  '...FFYYFF.FF..',
  '...FYYYFFFFF..',
  '..FFYWYYFYFF..',
  '..FYYWWYYYYF..',
  '.FFYWWWWYYYFF.',
  '.FYYWWWWWYYYF.',
  '.FYWWWWWWWYYF.',
  '.FFYWWWWWYYFF.',
  '..FFYYYYYYFF..',
  '...FFFFFFFF...',
];

export const GUI_ICONS = {
  flameLit: (): HTMLCanvasElement => pixelCanvas(FLAME, { F: '#d8471a', Y: '#ffab2a', W: '#fff27a' }),
  flameOut: (): HTMLCanvasElement => pixelCanvas(FLAME, { F: '#6c6c6c', Y: '#747474', W: '#7a7a7a' }),
  book: (): HTMLCanvasElement => pixelCanvas([
    '..KKKKKKKKK.',
    '.KGGGGGGGGgK',
    '.KGgGGGGGGgK',
    'KGGGGGGGGgK.',
    'KGGYYYYGGgK.',
    'KGGGGGGGgK..',
    'KGGGGGGGgK..',
    'KWWWWWWWK...',
    '.KKKKKKKK...',
  ], { K: '#1c2a12', G: '#4f8a2a', g: '#2f5a18', Y: '#e7c64a', W: '#f0ead6' }),
  trash: (): HTMLCanvasElement => pixelCanvas([
    '....OOOO....',
    'OOOOOOOOOOOO',
    'OLLLLLLLLLLO',
    '.OLLDLLDLLO.',
    '.OLLDLLDLLO.',
    '.OLLDLLDLLO.',
    '.OLLDLLDLLO.',
    '.OLLDLLDLLO.',
    '..OOOOOOOO..',
  ], { O: '#2a2a2a', L: '#bdbdbd', D: '#7a7a7a' }),
  lock: (): HTMLCanvasElement => pixelCanvas([
    '..OOO..',
    '.O...O.',
    '.O...O.',
    'OOOOOOO',
    'OYYYYYO',
    'OYYOYYO',
    'OYYYYYO',
    'OOOOOOO',
  ], { O: '#2a2208', Y: '#e0b43a' }),
  table: (): HTMLCanvasElement => pixelCanvas([
    'OOOOOOOOO',
    'OBbBbBbBO',
    'OOOOOOOOO',
    'OP.O.O.PO',
    'OP.OOO.PO',
    'OPPPPPPPO',
    'OOOOOOOOO',
  ], { O: '#3a2410', B: '#b08050', b: '#8a6038', P: '#9a6c3c' }),
};

// ---------------------------------------------------------------------------
// Player preview figure (inventory screen)
// ---------------------------------------------------------------------------

/** light, body, shade and lacing of what can be worn */
const WORN: Record<string, [string, string, string, string]> = {
  leather: ['#b87e4c', '#8e5a34', '#653c22', '#d2bd8e'], iron: ['#d2d4cf', '#a3a7a4', '#767b7a', '#b0462c'], gold: ['#f8dc78', '#dcae3c', '#a87a22', '#c8452a'],
  diamond: ['#a6efe2', '#55c4b8', '#2f8f8a', '#e0cf9a'], netherite: ['#82757a', '#574d55', '#3c343c', '#d8743a'], copper: ['#f0a87c', '#c8764a', '#965030', '#6fb09a'], turtle: ['#a8cc74', '#6c9c4c', '#456e36', '#d2bd8e'],
};

/** The traveller (20 x 32 drawn pixels): a scarf, an open coat, bound shins, and
 *  whatever plates are worn, laced in rows. Names per slot: head, chest, legs, feet. */
export function drawPlayerFigure(armorNames: (string | null)[], blink = false): HTMLCanvasElement {
  const rows = [
    '......HHHHHHH.......', '.....HHHhHHHHH......', '....HHhHHHHHHHH.....', '....HHHHSHHSHHH.....', '....HHSSSSSSSHH.....', '....HSWESSWESSH.....', '....HSSSSnSSSSH.....',
    '.....SSSMMSSSH......', '......SSSSSSS.......', '....RRRRRRRRRRR.....', '...RRrRRRRrRRRRR....', '..TTTRRrRRRRTTTTT...', '.TTTTTTCcTTBTTTTTT..', '.TtTTTTCcTBTTTTTtT..',
    '.TtTTTTCcBTTTTTTtT..', '.TtTTTTCBTTTTTTTtT..', '.TtTTTTBcTTTTTTTtT..', '.TtLLLBLLLLYLLLLtT..', '.CCTTTTCcTTTTLLLCC..', '.SSTTTTCcTTTTLYLSS..', '.SSTTTTCcTTTTLLLSS..',
    '...TTTTCcTTTTTT.....', '...CCCCCcCCCCCC.....', '....PPPPP.PPPPP.....', '....PPPPP.PPPPP.....', '....PPPPp.PPPPp.....', '....GbGbG.GbGbG.....', '....bGbGb.bGbGb.....',
    '....BBBBB.BBBBB.....', '....BBBBB.BBBBB.....', '....BBBBB.BBBBBB....', '....LLLLL.LLLLLL....',
  ];
  const pal: Pal = {
    H: '#4a3020', h: '#6a4830', S: '#d3a07a', W: '#fbf7ef', E: blink ? '#b88866' : '#33261c', n: '#b58462', M: '#96503f', R: '#b0402a', r: '#7c2a1a',
    T: '#6a6f4a', t: '#50543a', C: '#d8c8a0', c: '#3c3a26', L: '#4a3322', Y: '#d9b24a', P: '#5a4a3c', p: '#43362c', G: '#c2ad80', b: '#96825a', B: '#5d4129',
  };
  const c = pixelCanvas(rows, pal, 'pix player-fig'), g = c.getContext('2d')!;
  const of = (name: string | null): [string, string, string, string] | null => (name ? WORN[Object.keys(WORN).find((k) => name.includes(k)) ?? 'iron'] : null);
  const dot = (x: number, y: number, col: string): void => { g.fillStyle = col; g.fillRect(x, y, 1, 1); };
  /** rows of small plates, each row a half plate along, the right side in shade */
  const plates = (m: [string, string, string, string], x0: number, y0: number, w: number, h: number): void => {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) dot(x0 + x, y0 + y, x === w - 1 ? m[2] : (x + y) & 1 ? m[1] : m[0]);
  };
  const line = (col: string, x0: number, y: number, w: number): void => { g.fillStyle = col; g.fillRect(x0, y, w, 1); };
  // rattan is woven, tied off with a rope at the lower edge, and its cap is wide
  const woven = (i: number, rects: [number, number, number, number][]): boolean => {
    if (!armorNames[i]?.startsWith('rattan_')) return false;
    for (const [x, y, w, h] of rects) for (let b = y; b < y + h; b++) for (let a = x; a < x + w; a++) dot(a, b, b === y + h - 1 ? ropeAt(a, b) : weaveAt(a, b));
    return true;
  };
  const [head, chest, legs, feet] = armorNames.map(of);
  if (legs && !woven(2, [[3, 18, 12, 2], [3, 20, 5, 4], [9, 20, 6, 4]])) { plates(legs, 3, 18, 5, 5); plates(legs, 9, 18, 6, 5); line(legs[3], 3, 17, 12); line(legs[3], 3, 23, 5); line(legs[3], 9, 23, 6); }
  if (chest && !woven(1, [[3, 12, 12, 6], [1, 11, 2, 5], [15, 11, 3, 5]])) {
    plates(chest, 3, 12, 12, 5); plates(chest, 1, 11, 2, 4); plates(chest, 15, 11, 3, 4); line(chest[3], 1, 15, 2); line(chest[3], 15, 15, 3); line(chest[3], 3, 17, 12);
    for (const [x, y, k] of [[8, 12, 0], [9, 12, 0], [7, 13, 0], [8, 13, 0], [9, 13, 1], [10, 13, 1], [7, 14, 0], [8, 14, 1], [9, 14, 1], [10, 14, 2], [8, 15, 2], [9, 15, 2]]) dot(x, y, chest[k]);
  }
  if (feet && !woven(3, [[4, 27, 5, 4], [10, 27, 5, 4]])) for (const [x, w] of [[4, 5], [10, 5]]) { for (let y = 27; y < 31; y++) for (let q = 0; q < w; q++) dot(x + q, y, q === 0 ? feet[0] : q === w - 1 ? feet[2] : feet[1]); line(feet[3], x, 28, w); }
  if (head && !woven(0, [[7, 0, 5, 1], [5, 1, 9, 2], [2, 3, 15, 2]])) {
    for (let y = 0; y < 4; y++) for (let x = 0; x < 11; x++) { const e = y === 0 ? 3 : y === 1 ? 1 : 0; if (x >= e && x < 11 - e) dot(4 + x, y, x < 3 + e ? head[0] : x > 7 ? head[2] : head[1]); }
    line(head[3], 4, 4, 11); plates(head, 4, 5, 1, 4); plates(head, 14, 5, 1, 4);
  }
  return c;
}
