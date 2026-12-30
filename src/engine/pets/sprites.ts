// Item pictures of the orbs and the rift shard, and the faces of the rays as
// they show through an orb's glass (the pet page and the strip use those).

type Ctx = CanvasRenderingContext2D;
type RGB = [number, number, number];
const hex = (h: string): RGB => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const css = (c: RGB): string => `rgb(${c[0]},${c[1]},${c[2]})`;

interface Skin {
  /** base from light to dark, and its reflected rim */
  base: string[]; rim: string;
  /** the band's lit and shaded row */
  band: [string, string];
  /** glass from light to dark, and its thick edge */
  glass: string[]; edge: string;
  glow: string; out: string;
}
const GOLD: Skin = {
  base: ['#fff0a0', '#f3c844', '#d1952a', '#95601c'], rim: '#e0ac3c', band: ['#7d5fb0', '#46306e'],
  glass: ['#fffaf0', '#f3e4c4', '#dcc194'], edge: '#b99860', glow: '#fff1b0', out: '#33200c',
};
const HEART: Skin = {
  base: ['#ffb8d8', '#ec5c98', '#b52f74', '#6e1a50'], rim: '#d04a8c', band: ['#f3c844', '#a06a20'],
  glass: ['#effcff', '#c2eef6', '#8fcfe4'], edge: '#5f9fc0', glow: '#a8fbff', out: '#2a0a22',
};

/** An orb seen a little from above: a glass dome over a band and a polished base. */
function orb(c: Ctx, k: Skin, trim: (put: (x: number, y: number, col: string) => void) => void): void {
  const R = 7, lx = -0.5, ly = -0.62, lz = 0.6, ll = Math.hypot(lx, ly, lz);
  const inside = (x: number, y: number): boolean => Math.hypot(x - 7.5, y - 7.5) <= R;
  const put = (x: number, y: number, col: string): void => { c.fillStyle = col; c.fillRect(x, y, 1, 1); };
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      if (!inside(x, y)) continue;
      if (!inside(x + 1, y) || !inside(x - 1, y) || !inside(x, y + 1) || !inside(x, y - 1)) { put(x, y, k.out); continue; }
      const nx = (x - 7.5) / R, ny = (y - 7.5) / R, nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
      const lit = Math.max(0, (nx * lx + ny * ly + nz * lz) / ll);
      const top = Math.round(6 + 3 * Math.sqrt(Math.max(0, 1 - nx * nx))); // the band sags toward you
      if (y < top) put(x, y, 1 - nz > 0.55 ? k.edge : k.glass[lit > 0.78 ? 0 : lit > 0.5 ? 1 : 2]);
      else if (y < top + 2) put(x, y, k.band[y - top]);
      else put(x, y, 1 - nz > 0.6 && nx + ny > 0.7 ? k.rim : k.base[lit > 0.72 ? 0 : lit > 0.5 ? 1 : lit > 0.28 ? 2 : 3]);
    }
  }
  trim(put);
  for (const [x, y] of [[4, 3], [3, 4], [3, 5], [5, 2], [11, 4]]) put(x, y, '#ffffff');
  for (const y of [9, 10]) { put(6, y, k.out); put(9, y, k.out); }
  for (const x of [7, 8]) { put(x, 8, k.out); put(x, 11, k.out); }
  const g = hex(k.glow), to = (t: number, a: RGB): string => css([0, 1, 2].map((i) => Math.round(g[i] + (a[i] - g[i]) * t)) as RGB);
  put(7, 9, to(0.75, [255, 255, 255])); put(8, 9, to(0.35, [255, 255, 255])); put(7, 10, k.glow); put(8, 10, to(0.28, [0, 0, 0]));
}

function paint(c: Ctx, rows: string[], pal: Record<string, string>): void {
  rows.forEach((r, y) => { for (let x = 0; x < r.length; x++) { const col = pal[r[x]]; if (col) { c.fillStyle = col; c.fillRect(x, y, 1, 1); } } });
}

export const PET_ITEM_PAINTERS: Record<string, (c: Ctx) => void> = {
  golden_rift_orb: (c) => orb(c, GOLD, (put) => { put(3, 11, '#fffbe0'); put(4, 12, '#fff0a0'); put(12, 10, '#ffe27a'); }),
  // a crack of light runs through the base of the best one, and a spark hangs in the glass
  riftheart_orb: (c) => orb(c, HEART, (put) => {
    for (const [x, y] of [[4, 11], [5, 12], [5, 13], [10, 12], [11, 11], [11, 10]]) put(x, y, '#a8fbff');
    put(8, 4, '#ff8ac0'); put(7, 5, '#ff8ac0'); put(8, 5, '#ffffff'); put(9, 5, '#ff8ac0'); put(8, 6, '#ff8ac0');
  }),
  // a splinter of the light a rift lets through, split down the middle
  rift_shard: (c) => paint(c, [
    '................', '..........oo....', '.........oWco...', '........oWcCo...',
    '.......oWccCo...', '......oWcwCPo...', '.....oWccwCPo...', '.....oWcwCPPo...',
    '....oWccwCPpo...', '....oWcwCPPpo...', '...oWccwCPpo....', '...oWcwCPPpo....',
    '...occwCPpo.....', '....oCCPpo......', '.....oooo.......', '................',
  ], { o: '#1b1740', W: '#ffffff', c: '#a8f4ff', w: '#fff3c4', C: '#62b8f2', P: '#7f6ce0', p: '#5140a4' }),
};

/** 6-10 wide faces in the shape Textures.ts paints inside a filled orb. */
export const PET_OCCUPANTS: Record<string, { rows: string[]; pal: Record<string, string>; haze: string }> = {
  // tile-blue wings with turned-up tips, round eyes, a cream smile
  eaves_ray: {
    rows: ['b........b', 'BB.bBBb.BB', '.BBeBBeBB.', '.bBBBBBBb.', '..yCmmCy..', '....CC....'],
    pal: { B: '#6f8ea6', b: '#4a657c', e: '#14181f', C: '#f3dfc0', m: '#a8705a', y: '#ffd070' }, haze: '#ffc76a',
  },
  soaring_ray: {
    rows: ['b...tt...b', 'BBbtBBtbBB', 'bBBeBBeBBb', '.bBBBBBBb.', '.y.CmmC.y.', '....CC....'],
    pal: { B: '#5d8398', b: '#3d596d', t: '#8fb0bf', e: '#14181f', C: '#f3dfc0', m: '#a8705a', y: '#ffd070' }, haze: '#ffc76a',
  },
  roofback_ray: {
    rows: ['b..rRRr..b', 'BrRrRRrRrB', 'BBrRrrRrBB', 'yBBeBBeBBy', '.bBBBBBBb.', '..yCmmCy..'],
    pal: { B: '#4f7286', b: '#33495a', r: '#2f4552', R: '#86a4ae', e: '#ffe6a0', C: '#efd6b0', m: '#a8705a', y: '#ffc040' }, haze: '#ffb84a',
  },
};
