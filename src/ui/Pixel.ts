// Procedural pixel-art helpers for the DOM UI: a hand-drawn bitmap font (screen
// titles, stack counts), crisp 9x9 HUD icons and small GUI
// glyphs. Everything is painted at 1 art-pixel = 1 canvas pixel and scaled up in
// CSS with image-rendering: pixelated, so it stays razor sharp at any size.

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
// HUD status icons (9x9, vanilla proportions)
// ---------------------------------------------------------------------------

// cut by hand: one side bigger than the other
const HEART = [
  '..OO...O.', '.OrROOORO', 'OrRRRRRRO', 'ORRRRRRdO', 'ORRRRRRdO', '.ORRRRdO.', '..ORRRdO.', '...ORdO..', '....OO...',
];
// a sweet potato out of the embers, split open
const SHANK = [
  '......OO.', '....OOBbO', '..OOBWWbO', '.OBBWWWbO', 'OBBWWWbO.', 'OBWWWbbO.', 'OBWWbbO..', '.OBbbO...', '..OOO....',
];
const ARMOR = [
  'OO.OOO.OO',
  'OMOMMMOMO',
  'OMMMMMMmO',
  '.OMMMMmO.',
  '.OMMMMmO.',
  '.OMMMMmO.',
  '.OMMMMmO.',
  '..OMMmO..',
  '...OOO...',
];
const BUBBLE = [
  '..OOOO...',
  '.OLLBBO..',
  'OLBBBBBO.',
  'OBBBBBBO.',
  'OBBBBBdO.',
  'OBBBBBdO.',
  '.OBBddO..',
  '..OOOO...',
  '.........',
];

export type Fill = 'full' | 'half' | 'empty';
const iconCache = new Map<string, HTMLCanvasElement>();

/** A 9x9 HUD icon; `half` keeps the filled half on `halfSide`. `flash` draws the
 *  white damage-blink outline vanilla uses when you get hurt. */
function statIcon(key: string, map: string[], full: Pal, empty: Pal, fill: Fill, halfSide: 'left' | 'right', flash: boolean): HTMLCanvasElement {
  const ck = `${key}:${fill}:${halfSide}:${flash}`;
  let src = iconCache.get(ck);
  if (!src) {
    const o: Pal = flash ? { O: '#ffffff' } : {};
    src = pixelCanvas(map, { ...(fill === 'empty' ? empty : full), ...o });
    if (fill === 'half') {
      const e = pixelCanvas(map, { ...empty, ...o });
      const ctx = src.getContext('2d')!;
      const x = halfSide === 'left' ? 5 : 0, w = halfSide === 'left' ? 4 : 5;
      ctx.clearRect(x, 0, w, 9);
      ctx.drawImage(e, x, 0, w, 9, x, 0, w, 9);
    }
    iconCache.set(ck, src);
  }
  const c = document.createElement('canvas');
  c.width = 9; c.height = 9;
  c.className = 'stat-icon';
  c.getContext('2d')!.drawImage(src, 0, 0);
  return c;
}

export function heartIcon(fill: Fill, flash = false, withered = false): HTMLCanvasElement {
  // withered: vanilla's black hearts (charcoal body, ashen glint)
  return withered
    ? statIcon('heart_wither', HEART,
      { O: '#050505', R: '#2b2629', r: '#57505a', W: '#a39ca6', d: '#161315' },
      { O: '#050505', R: '#3a1616', r: '#3a1616', W: '#4a2222', d: '#2c1010' }, fill, 'left', flash)
    : statIcon('heart', HEART,
      { O: '#170a07', R: '#b83c28', r: '#dd7450', W: '#e9a07a', d: '#7d2417' },
      { O: '#170a07', R: '#33201a', r: '#3d2820', W: '#47302a', d: '#271611' }, fill, 'left', flash);
}
export function shankIcon(fill: Fill, flash = false): HTMLCanvasElement {
  return statIcon('shank', SHANK,
    { O: '#1a0e0a', B: '#8a5040', b: '#5e3329', W: '#eaa448' },
    { O: '#1a0e0a', B: '#33231c', b: '#291b16', W: '#43301f' }, fill, 'right', flash);
}
export function armorIcon(fill: Fill): HTMLCanvasElement {
  return statIcon('armor', ARMOR,
    { O: '#0c0c14', M: '#d8d8e6', m: '#8e8ea8' },
    { O: '#0c0c14', M: '#26262f', m: '#1c1c24' }, fill, 'left', false);
}
/** How a strip on the belt is made: the lit stuff, its shade and thread, and what shows where it is used up. */
interface Strip { base: string; hi: string; lo: string; bare: string; dot: string; how: 'cloth' | 'braid' | 'scale' }
const STRIPS: Record<'health' | 'ash' | 'food' | 'armor', Strip> = {
  health: { base: '#b23a28', hi: '#d5654a', lo: '#7f2618', bare: '#2a1b15', dot: '#4a3024', how: 'cloth' },
  ash: { base: '#3a3438', hi: '#5c5359', lo: '#211d20', bare: '#17110f', dot: '#33272a', how: 'cloth' },
  food: { base: '#c98f3c', hi: '#ecc173', lo: '#8a5a22', bare: '#2a1f13', dot: '#4a3820', how: 'braid' },
  armor: { base: '#8d9696', hi: '#c5cdcb', lo: '#565f61', bare: '#1f2122', dot: '#383d3e', how: 'scale' },
};
/** One hand's breadth (two points) of a strip sewn along the belt: red wool for health, plaited straw for
 *  food, scales for armour. `end` frays it where it stops; `back` runs it from the right. */
export function stripPiece(kind: keyof typeof STRIPS, fill: Fill, i: number, end: boolean, back = false, flash = false): HTMLCanvasElement {
  const ck = `strip:${kind}:${fill}:${i % 3}:${end}:${back}:${flash}`;
  let src = iconCache.get(ck);
  if (!src) {
    const s = STRIPS[kind], W = 8, H = 9;
    src = document.createElement('canvas'); src.width = W; src.height = H;
    const x = src.getContext('2d')!, at = (px: number, py: number, c: string): void => { x.fillStyle = c; x.fillRect(back ? W - 1 - px : px, py, 1, 1); };
    const upto = fill === 'full' ? W : fill === 'half' ? 4 : 0, ink = flash ? '#fff4e0' : '#140f0c';
    for (let px = 0; px < W; px++) {
      at(px, 1, ink); at(px, 8, ink);
      for (let py = 2; py < 8; py++) {
        // loose threads: every other row runs on a little past the end
        const loose = end ? (py % 2 ? 1 : py === 4 ? -1 : 0) + (fill === 'empty' ? 0 : 0) : 0, on = px < upto + loose && (upto > 0 || (loose > 0 && px < loose));
        if (!on) { at(px, py, (px + i) % 4 === 0 && (py === 2 || py === 7) ? s.dot : s.bare); continue; }
        let c = s.base;
        if (s.how === 'cloth') c = py === 2 ? s.hi : py === 7 ? s.lo : (px + py * 2 + i) % 5 === 0 ? s.lo : (px * 2 + py + i) % 7 === 0 ? s.hi : s.base;
        else if (s.how === 'braid') { const k = (px + (py < 5 ? py : 9 - py)) % 4; c = k === 0 ? s.lo : k === 1 ? s.hi : s.base; }
        else { const k = (px + (py > 4 ? 2 : 0)) % 4; c = k === 0 ? s.lo : py === 2 || py === 5 ? s.hi : s.base; }
        at(px, py, c);
      }
      if (px === W - 1) { at(px, 2, s.dot); at(px, 7, s.dot); } // a stitch marks every two points
    }
    iconCache.set(ck, src);
  }
  const c = document.createElement('canvas');
  c.width = 8; c.height = 9; c.className = 'stat-icon strip';
  c.getContext('2d')!.drawImage(src, 0, 0);
  return c;
}
export function bubbleIcon(popping = false): HTMLCanvasElement {
  return statIcon('bubble', BUBBLE,
    { O: '#1d3a63', B: '#3f8ee0', L: '#cfe8ff', d: '#2a64b0' },
    { O: '#1d3a63', B: 'rgba(63,142,224,0.3)', L: 'rgba(207,232,255,0.4)', d: 'rgba(42,100,176,0.3)' },
    popping ? 'empty' : 'full', 'left', false);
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

const ARMOR_TINT: Record<string, [string, string]> = {
  leather: ['#8a5530', '#6a3f22'],
  iron: ['#d4d4dc', '#9c9ca8'],
  gold: ['#f2d54a', '#c9a526'],
  diamond: ['#5fe3d6', '#2fa9a0'],
  chain: ['#9aa0a8', '#6a7078'],
};

/** A front-facing blocky adventurer (16x32 art px) wearing whatever armor is
 *  equipped; `armorNames` holds item names per slot (head, chest, legs, feet). */
export function drawPlayerFigure(armorNames: (string | null)[], blink = false): HTMLCanvasElement {
  // the traveller of mobs/modelsFolk.ts: open coat with a pale trim, satchel, boots
  const rows = [
    '...hHHHHHHHH....',
    '...HHHHHHHHHH...',
    '...HHHhHHHHSH...',
    '....HHSSHSSS....',
    '....SWESSEWS....',
    '....SSSnSSSS....',
    '....SSSMMMSS....',
    '....CCCCCCCC....',
    'TTTTBTTCcTTTTTTT',
    'TTTTTBTCcTTTTTTT',
    'TTTTTTBCcTTTTTTT',
    'TTTTTTTBcTTTTTTT',
    'tTTTTTTCBTTTTTTt',
    'tTTTTTTCcBTTTTTt',
    'tTTTTTTCcTBTTTTt',
    'CCCCLLLYLLLLCCCC',
    'SSSSTTTCcTLLLLSS',
    'SSSSTTTCcTLYLLSS',
    'SSSSTTTCcTLLLLSS',
    '....CCCCcCCC....',
    '....PPPPpPPP....',
    '....PPPPpPPP....',
    '....PPPPpPPP....',
    '....PPPPpPPP....',
    '....PPPPpPPP....',
    '....PPPPpPPP....',
    '....GGGG.GGG....',
    '....BBBB.BBB....',
    '....BBBB.BBB....',
    '....BBBB.BBB....',
    '...BBBBB.BBBB...',
    '...LLLLL.LLLL...',
  ];
  const pal: Pal = {
    H: '#6a4426', h: '#825634', S: '#d3a07a', W: '#fbf7ef', E: blink ? '#b88866' : '#4f7a4a', n: '#b58462', M: '#96503f',
    T: '#b5562f', t: '#9a4726', C: '#ecd9ac', c: '#7d3a20', L: '#4a3322', Y: '#d9b24a', P: '#46546a', p: '#36414f', G: '#8a6a44', B: '#5d4129',
  };
  const c = pixelCanvas(rows, pal, 'pix player-fig');
  const ctx = c.getContext('2d')!;
  const tintOf = (name: string | null): [string, string] | null => {
    if (!name) return null;
    for (const k of Object.keys(ARMOR_TINT)) if (name.includes(k)) return ARMOR_TINT[k];
    return ARMOR_TINT.iron;
  };
  const paint = (t: [string, string] | null, rects: [number, number, number, number][]): void => {
    if (!t) return;
    for (const [x, y, w, h] of rects) {
      ctx.fillStyle = t[0]; ctx.fillRect(x, y, w, h);
      ctx.fillStyle = t[1]; ctx.fillRect(x, y + h - 1, w, 1); ctx.fillRect(x + w - 1, y, 1, h);
    }
  };
  // helmet: cap + cheek guards, chest: torso + shoulders, legs: pants, feet: boots
  paint(tintOf(armorNames[0]), [[4, 0, 8, 2], [4, 2, 1, 4], [11, 2, 1, 4]]);
  paint(tintOf(armorNames[1]), [[4, 8, 8, 12], [0, 8, 4, 4], [12, 8, 4, 4]]);
  paint(tintOf(armorNames[2]), [[4, 20, 8, 2], [4, 22, 4, 6], [8, 22, 4, 6]]);
  paint(tintOf(armorNames[3]), [[4, 28, 4, 4], [8, 28, 4, 4]]);
  return c;
}
