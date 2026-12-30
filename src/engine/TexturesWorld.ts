// Tiles and item sprites of the "wide world" pass (blocks 400-499, items
// 500-599): cherry / maple / bamboo, flowers, corals, rock and ores, lanterns,
// copper gear and food. Painted in code like everything in Textures.ts, whose
// drawing helpers arrive as `kit` (so this file never imports it at run time).

import { mulberry32 } from './Noise';
import type { TexKit } from './Textures';

type RGB = [number, number, number];
type Ctx = CanvasRenderingContext2D;
type Tiles = Record<string, (c: Ctx, x: number, y: number) => void>;
type Items = Record<string, (c: Ctx) => void>;

export function registerWorldTextures(k: TexKit, tiles: Tiles, items: Items): void {
  const { Px, pal, hex, shade, mixC, clampI, fbm, tileNoise, voronoi, cellAt, bevelRegions, rampFill, spritePx, outlinePx, oreBlob, stonePx } = k;
  type P = InstanceType<typeof Px>;
  const tile = (name: string, make: () => P): void => { tiles[name] = (c, x, y) => { c.clearRect(x, y, 16, 16); make().put(c, x, y); }; };
  const item = (name: string, make: () => P): void => { items[name] = (c) => make().put(c, 0, 0); };
  /** A plant drawn as rows of letters. */
  const plant = (name: string, rows: string[], cols: Record<string, string>): void => tile(name, () => spritePx(rows, cols));
  const sprite = (name: string, rows: string[], cols: Record<string, string>, dark = 0.34): void => item(name, () => outlinePx(spritePx(rows, cols), dark));

  // --- woods --------------------------------------------------------------------
  const CHERRY = pal(['#c08f8a', '#cc9f98', '#d8aea6', '#e0bab1', '#e8c7bd', '#f0d4ca']), CHERRY_SEAM = hex('#9c6a68');
  const MAPLE = pal(['#a56a3c', '#b27748', '#be8453', '#c9915f', '#d39e6c', '#dcab7b']), MAPLE_SEAM = hex('#7f4d2a');
  const BAMBOO_R = pal(['#b39a46', '#bfa750', '#cbb45c', '#d6c069', '#dfcb77', '#e8d68a']), BAMBOO_SEAM = hex('#8a7432');
  tile('cherry_log_side', () => {
    const p = k.barkPx(pal(['#2f2023', '#3b292c', '#483236', '#553c40', '#62474b', '#735559']), 4001);
    // cherry bark: pale horizontal lenticels
    const r = mulberry32(4002);
    for (let i = 0; i < 9; i++) { const x = (r() * 16) | 0, y = (r() * 16) | 0, n = 2 + ((r() * 3) | 0); for (let j = 0; j < n; j++) p.set(x + j, y, j === 0 ? '#8d6d6c' : '#a18180'); }
    return p;
  });
  tile('cherry_log_top', () => k.ringsPx(pal(['#2f2023', '#483236', '#62474b', '#735559']), pal(['#b57f7d', '#cf9f99', '#e3beb4', '#efd2c8']), 4003));
  tile('cherry_planks', () => k.planksPx(CHERRY, CHERRY_SEAM, 4004));
  tile('cherry_leaves', () => {
    const p = k.leavesPx(pal(['#b8688a', '#cf7fa0', '#e195b4', '#ecabc5', '#f5c2d6', '#fcdbe7']), 4005, 54, 0.42);
    const r = mulberry32(4006);
    // open blossoms: white petals round a rosy heart, and the odd young leaf
    for (let i = 0; i < 6; i++) { const x = (r() * 16) | 0, y = (r() * 16) | 0; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) p.set(x + a, y + b, '#fdeaf1'); p.set(x, y, '#d9507f'); }
    for (let i = 0; i < 3; i++) p.set((r() * 16) | 0, (r() * 16) | 0, '#9aa860');
    return p;
  });
  tile('maple_log_side', () => k.barkPx(pal(['#4b3f38', '#574a42', '#63554c', '#705f55', '#7d6b60', '#8c7a6e']), 4011));
  tile('maple_log_top', () => k.ringsPx(pal(['#4b3f38', '#63554c', '#7d6b60', '#8c7a6e']), pal(['#a56a3c', '#be8453', '#d39e6c', '#e2b68a']), 4012));
  tile('maple_planks', () => k.planksPx(MAPLE, MAPLE_SEAM, 4013));
  const mapleTile = (name: string, cols: string[], seed: number, spark: string): void => tile(name, () => {
    const p = k.leavesPx(pal(cols), seed, 50, 0.48);
    const r = mulberry32(seed + 1);
    // pointed three-lobed leaves catching the light
    for (let i = 0; i < 6; i++) { const x = (r() * 16) | 0, y = (r() * 16) | 0; p.set(x, y, spark); p.set(x - 1, y + 1, spark); p.set(x + 1, y + 1, spark); p.set(x, y + 1, cols[4]); }
    return p;
  });
  mapleTile('maple_leaves', ['#5e1712', '#7c211a', '#9a2d20', '#b53c26', '#c94e2e', '#dc673a'], 4014, '#ea8050');
  mapleTile('orange_maple_leaves', ['#7a3c10', '#985015', '#b5651b', '#cc7a23', '#dd902f', '#eca640'], 4016, '#f5bb58');
  mapleTile('golden_maple_leaves', ['#7d5f12', '#9c791a', '#b99224', '#d0a930', '#e1be42', '#efd15b'], 4018, '#f8e07a');
  tile('bamboo_block_side', () => {
    const p = new Px();
    const r = mulberry32(4021);
    const g = pal(['#5c7a2c', '#6f9036', '#82a541', '#95b850', '#aac964']);
    for (let c = 0; c < 4; c++) {
      const joint = [4, 11, 7, 14][c], tone = r() * 0.6;
      for (let y = 0; y < 16; y++) for (let i = 0; i < 4; i++) {
        let v = [1, 3.6, 2.7, 0.4][i] + tone;
        if (y === joint) v = 0; else if (y === joint + 1) v += 0.9;
        p.set(c * 4 + i, y, g[clampI(v + (r() - 0.5) * 0.5, 5)]);
      }
    }
    return p;
  });
  tile('bamboo_block_top', () => {
    const p = new Px().fill(() => '#6b7f34');
    for (let cy = 0; cy < 4; cy++) for (let cx = 0; cx < 4; cx++) {
      const x = cx * 4, y = cy * 4;
      for (const [a, b, c] of [[1, 0, '#a9c25e'], [2, 0, '#a9c25e'], [0, 1, '#9db754'], [0, 2, '#9db754'], [3, 1, '#839c43'], [3, 2, '#839c43'], [1, 3, '#7b933e'], [2, 3, '#7b933e'],
        [1, 1, '#d8cf8c'], [2, 1, '#e6dfa4'], [1, 2, '#c7bd78'], [2, 2, '#4c5a26']] as [number, number, string][]) p.set(x + a, y + b, c);
    }
    return p;
  });
  tile('bamboo_planks', () => {
    const p = new Px();
    const r = mulberry32(4023), f = fbm(4024, [[8, 0.6, 2], [16, 0.4, 4]], 1.4);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const strip = x & 3, joint = [3, 11, 6, 14][x >> 2];
      p.set(x, y, strip === 3 || y === joint ? BAMBOO_SEAM : BAMBOO_R[clampI((strip === 0 ? 4.2 : 2.6) + (f(x, y) - 0.5) * 2.6 + (r() - 0.5) * 0.6, 6)]);
    }
    return p;
  });
  tile('bamboo_stalk', () => {
    const p = new Px();
    const g = pal(['#466622', '#5c7f2c', '#739838', '#8cb04a', '#a8c866']);
    // the stalk fills columns 6-9 (the mesher crops to them); the rest stays clear
    for (let y = 0; y < 16; y++) for (let i = 0; i < 4; i++) {
      let v = [1, 3, 2, 0.6][i];
      if (y === 15) v = 0; else if (y === 0) v = Math.min(4, v + 1.4); else if (y === 1) v += 0.6;
      p.set(6 + i, y, g[clampI(v, 5)]);
    }
    return p;
  });
  plant('bamboo_sprig', [
    '...l............', '....L.......l...', '..l.LL.....LL...', '...LLgL...LLg...',
    '.l..LLLg.LLg..l.', '..LL.LLgLLg.LL..', '...LLgLLLg.LLg..', '.....LLgLLLLg...',
    '..lLL..gLg......', '....LLgLLgL.....', '..LLLg.gg.LLL...', '.LLg...gL...LLl.',
    '.......g.LL.....', '......Lg...L....', '.....LL.........', '....l...........',
  ], { l: '#b6d070', L: '#7fa444', g: '#557a2c' });
  tile('bamboo_leaves', () => k.leavesPx(pal(['#3b5a1f', '#4b6f28', '#5e8533', '#739b40', '#8ab151', '#a4c768']), 4026, 52, 0.55, true));
  plant('bamboo_shoot', [
    '................', '................', '................', '................',
    '.......l........', '......lL........', '......LLd.......', '.....lLbd.......',
    '.....LbLbd......', '.....bLbLd......', '....lLbLbd......', '....LbLbLbd.....',
    '....bLbLbLd.....', '....LbLbLbd.....', '................', '................',
  ], { l: '#cfe08a', L: '#98b554', b: '#8a6a3a', d: '#5c4424' });
  const sapling = (name: string, L: string, l: string, D: string): void => plant(name, [
    '................', '......l.l.......', '....lLLlLl......', '...LLlLLLDl.....',
    '..lLDLLlLLLL....', '...LLLDLLLD.....', '..DLLLLLDLL.....', '....DLTLLD......',
    '......TTD.......', '.......T........', '.......Tt.......', '......tT........',
    '.......Tt.......', '.......T........', '................', '................',
  ], { L, l, D, T: '#5a3f38', t: '#3f2b28' });
  sapling('cherry_sapling', '#e79ab8', '#f9d0df', '#c26f92');
  sapling('maple_sapling', '#c9562c', '#e8903f', '#93351f');
  const DOORS: [string, RGB[], RGB, string, string, string, number, 'panes' | 'holes' | 'cross'][] = [
    ['cherry', CHERRY, CHERRY_SEAM, '#7e5052', '#f3dbd2', '#a87875', 4031, 'cross'],
    ['maple', MAPLE, MAPLE_SEAM, '#5c3519', '#e2b589', '#7f4d2a', 4033, 'panes'],
    ['bamboo', BAMBOO_R, BAMBOO_SEAM, '#6b5822', '#efe0a0', '#8a7432', 4035, 'holes'],
  ];
  for (const [stem, ramp, seam, edge, lit, dark, seed, win] of DOORS) {
    const wood = { ramp, seam, edge, lit, dark, seed, window: win, hinge: '#38383c' };
    tile(`${stem}_door_lower`, () => k.woodDoorPx(wood, false));
    tile(`${stem}_door_upper`, () => k.woodDoorPx(wood, true));
    tile(`${stem}_trapdoor`, () => {
      const p = k.planksPx(ramp, seam, seed + 9);
      for (let i = 0; i < 16; i++) { p.set(i, 0, dark); p.set(0, i, dark); p.set(i, 15, edge); p.set(15, i, edge); }
      const hole = (x0: number, y0: number, w: number, h: number): void => {
        for (let j = -1; j <= h; j++) for (let i = -1; i <= w; i++) {
          const rim = i < 0 || j < 0 || i === w || j === h;
          if (rim) p.set(x0 + i, y0 + j, i < 0 || j < 0 ? edge : lit); else p.clear(x0 + i, y0 + j);
        }
      };
      if (stem === 'cherry') { hole(3, 3, 4, 4); hole(9, 3, 4, 4); hole(3, 9, 4, 4); hole(9, 9, 4, 4); }
      else if (stem === 'maple') { hole(3, 4, 10, 2); hole(3, 10, 10, 2); }
      else for (const x of [3, 7, 11]) hole(x, 3, 2, 10);
      return p;
    });
    const m = (i: number): string => `#${ramp[i].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
    const face = win === 'cross' ? ['PkkFkkP', 'PkkFkkP', 'PFFFFFP', 'PkkFkkP', 'PkkFkkP'] : win === 'panes' ? ['PkkkkkP', 'PkkkkkP', 'PFFFFFP', 'PPPPPPP', 'PPPPPPP'] : ['PkPkPkP', 'PkPkPkP', 'PkPkPkP', 'PkPkPkP', 'PPPPPPP'];
    sprite(`${stem}_door`, ['...........', 'FFFFFFFFF', ...face.map((r) => `F${r}F`), 'FFFFFFFFF', 'FPPPPPPPF', 'FPPPPPPPF', 'FPPPPPHPF', 'FPPPPPPPF', 'FPPPPPPPF', 'FFFFFFFFF'].map((r) => `...${r.slice(0, 9)}`),
      { F: m(0), P: m(4), k: '#2c2a30', H: '#d8d8dc' });
  }

  // --- ground cover + flowers -------------------------------------------------------
  tile('pink_petals', () => {
    const p = new Px(), r = mulberry32(4101);
    const c = pal(['#e58fb0', '#f0abc5', '#f7c4d6', '#fddfe9']);
    for (let i = 0; i < 26; i++) {
      const x = (r() * 16) | 0, y = (r() * 16) | 0, t = c[(r() * 4) | 0];
      p.set(x, y, t); if (r() < 0.75) p.set(x + 1, y, shade(t, 0.94)); if (r() < 0.45) p.set(x, y + 1, shade(t, 0.88));
    }
    for (let i = 0; i < 3; i++) { const x = (r() * 16) | 0, y = (r() * 16) | 0; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) p.set(x + a, y + b, '#fdeaf1'); p.set(x, y, '#d9507f'); }
    return p;
  });
  tile('leaf_litter', () => {
    const p = new Px(), r = mulberry32(4102);
    const c = pal(['#a8371f', '#c9562c', '#d9822e', '#e2ae3e', '#8a4a24']);
    for (let i = 0; i < 17; i++) {
      const x = (r() * 16) | 0, y = (r() * 16) | 0, t = c[(r() * 5) | 0], d = r() < 0.5 ? 1 : -1;
      p.set(x, y, shade(t, 1.12)); p.set(x + d, y, t); p.set(x, y + 1, t); p.set(x - d, y + 1, shade(t, 0.8)); p.set(x + d, y - 1, shade(t, 0.9));
    }
    return p;
  });
  tile('moss_block', () => {
    const p = rampFill(new Px(), pal(['#465a24', '#50672a', '#5b7430', '#678137', '#738e3f', '#829c4b']), fbm(4103, [[4, 0.35], [8, 0.35], [16, 0.3]], 1.8), 4104, 0.35);
    const r = mulberry32(4105);
    for (let i = 0; i < 14; i++) { const x = (r() * 16) | 0, y = (r() * 16) | 0; p.set(x, y, '#93ac58'); p.set(x, y + 1, '#4d632a'); }
    return p;
  });
  tile('fern', () => {
    const p = new Px();
    const g = pal(['#3d5c2a', '#4e7236', '#608844', '#759e55', '#8db56b']);
    // five arching fronds with paired leaflets
    for (const [dx, h] of [[-6, 9], [-3, 13], [0, 14], [3, 12], [6, 8]] as [number, number][]) for (let i = 0; i < h; i++) {
      const t = i / h, x = Math.round(7.5 + dx * t * (0.6 + t * 0.4)), y = Math.round(15 - i + t * t * Math.abs(dx) * 0.4);
      if (y < 0) continue;
      p.set(x, y, g[1 + ((t * 2.4) | 0)]);
      const w = i % 2 === 0 ? Math.max(0, Math.round((1 - t) * 2.4)) : 0;
      for (let j = 1; j <= w; j++) { if (x - j >= 0) p.set(x - j, y, g[clampI(2 + t * 3, 5)]); if (x + j < 16) p.set(x + j, y, g[clampI(1 + t * 3, 5)]); }
    }
    return p;
  });
  const blades = (name: string, top: boolean, seed: number): void => tile(name, () => {
    const p = new Px(), r = mulberry32(seed);
    const g = pal(['#3e5e2a', '#4d7134', '#5d8440', '#6f984d', '#84ac5d', '#a0c276']);
    for (let i = 0; i < (top ? 9 : 8); i++) {
      const x0 = top ? 1 + ((r() * 14) | 0) : 1 + i * 2 - (i > 4 ? 1 : 0) + ((r() * 1.6) | 0), lean = r() < 0.5 ? -1 : 1, h = top ? 7 + ((r() * 9) | 0) : 16;
      for (let j = 0; j < h; j++) {
        const t = j / h, x = x0 + (top ? Math.round(lean * t * t * 3) : 0);
        if (x < 0 || x > 15) continue;
        p.set(x, 15 - j, g[clampI(top ? 2 + t * 4 : (j / 16) * 3 + (i & 1), 6)]);
      }
      if (top && r() < 0.6) { const y = 15 - h, x = Math.max(0, Math.min(15, x0 + lean * 3)); p.set(x, Math.max(0, y), '#c9bb7a'); p.set(x, Math.max(0, y + 1), '#b3a462'); }
    }
    return p;
  });
  blades('large_grass', false, 4106); blades('large_grass_top', true, 4107);
  tile('lavender', () => {
    const p = new Px();
    const v = pal(['#6a4a9c', '#8463b8', '#9e80d0', '#bba2e4', '#d6c6f4']);
    for (const [x, top, len] of [[2, 5, 6], [5, 2, 7], [8, 0, 8], [11, 3, 7], [14, 6, 5], [7, 5, 5], [10, 7, 4]] as [number, number, number][]) {
      for (let y = top + len; y < 16; y++) p.set(x, y, y > 12 ? '#4f6a3a' : '#6d8a4c');
      for (let j = 0; j < len; j++) {
        p.set(x, top + j, v[clampI(4 - j * 0.6, 5)]);
        if (j > 0 && j < len - 1 && j % 2 === 1) { p.set(x - 1, top + j, v[2]); if (x < 15) p.set(x + 1, top + j, v[1]); }
      }
    }
    for (const [x, y] of [[4, 13], [6, 12], [9, 13], [12, 12], [3, 14], [13, 14]]) p.set(x, y, '#7f9c5a');
    return p;
  });
  const tulip = (name: string, h: string, m: string, d: string): void => plant(name, [
    '................', '................', '.....h..h.......', '.....hhhm.......',
    '....hhmhmd......', '....hhmmmd......', '....hmmmmd......', '.....mmmd.......',
    '......dd........', '.......G........', '....l..G........', '....Gl.G..l.....',
    '.....G.G.Gl.....', '.....GgGgG......', '......GGg.......', '.......g........',
  ], { h, m, d, G: '#5c8a3e', g: '#3f6a2a', l: '#86ae5a' });
  tulip('red_tulip', '#ee5a45', '#cf3527', '#97211c'); tulip('pink_tulip', '#f8bcd0', '#e893b2', '#bf6789');
  tulip('yellow_tulip', '#fbe27a', '#f0c23c', '#c08c22'); tulip('white_tulip', '#ffffff', '#ece9e2', '#b9b8b4');
  tile('wild_rice', () => {
    const p = new Px(), r = mulberry32(4110);
    for (let i = 0; i < 8; i++) {
      const x0 = 2 + ((r() * 12) | 0), h = 10 + ((r() * 6) | 0), lean = r() < 0.5 ? -1 : 1;
      for (let j = 0; j < h; j++) { const t = j / h; const x = Math.max(0, Math.min(15, x0 + Math.round(lean * t * t * 2.4))); p.set(x, 15 - j, t < 0.35 ? '#5b7a34' : t < 0.7 ? '#7c9a48' : '#9db45e'); }
      const x = Math.max(1, Math.min(14, x0 + lean * 2)), y = 15 - h;
      for (let j = 0; j < 4; j++) if (y + j >= 0) p.set(Math.max(0, Math.min(15, x + (j > 1 ? lean : 0))), y + j, j % 2 ? '#c9a650' : '#e2c572');
    }
    return p;
  });
  const bush = (name: string, ripe: boolean): void => tile(name, () => {
    const p = new Px(), r = mulberry32(4111);
    const g = pal(['#2f4a22', '#3c5d2c', '#4b7238', '#5d8746', '#749d58']);
    for (let y = 3; y < 16; y++) for (let x = 0; x < 16; x++) {
      const d = Math.hypot((x - 7.5) / 7.6, (y - 10) / 6.6);
      if (d > 1 || (d > 0.72 && r() < 0.45) || r() < 0.06) continue;
      p.set(x, y, g[clampI(3.6 - (y - 3) * 0.2 + (r() - 0.5) * 2.4, 5)]);
    }
    if (ripe) for (const [x, y] of [[4, 7], [9, 5], [12, 9], [6, 11], [10, 12], [3, 12], [8, 8]]) { p.set(x, y, '#e2473d'); p.set(x + 1, y, '#b32a2a'); p.set(x, y + 1, '#94201f'); p.set(x, y - 1, '#ff9a86'); }
    return p;
  });
  bush('berry_bush', true); bush('berry_bush_bare', false);
  tile('vines', () => {
    const p = new Px(), r = mulberry32(4112);
    const g = pal(['#34501f', '#43652a', '#547a36', '#678f45', '#7fa559']);
    for (const x0 of [1, 4, 7, 10, 13]) {
      let x = x0;
      for (let y = 0; y < 16; y++) {
        p.set(x, y, g[1]);
        if (r() < 0.6) { const s = r() < 0.5 ? 1 : -1; p.set(x + s, y, g[2 + ((r() * 3) | 0)]); if (r() < 0.5) p.set(x + s, y + 1, g[1 + ((r() * 2) | 0)]); if (r() < 0.35) p.set(x + 2 * s, y, g[3]); }
        if (r() < 0.2 && y > 1 && y < 14) x += r() < 0.5 ? 1 : -1;
      }
    }
    return p;
  });
  tile('glow_lichen', () => {
    const p = new Px(), f = fbm(4113, [[4, 0.6], [8, 0.4]], 2.2), r = mulberry32(4114);
    const g = pal(['#3f6a60', '#558a78', '#75ab90', '#9bcbaa', '#c6e6c4']);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const v = f(x, y) - Math.hypot(x - 7.5, y - 7.5) * 0.035; if (v > 0.4) p.set(x, y, g[clampI((v - 0.4) * 9 + (r() - 0.5) * 1.6, 5)]); }
    return p;
  });
  const berryVine = (name: string, tip: boolean): void => tile(name, () => {
    const p = new Px(), r = mulberry32(tip ? 4115 : 4116);
    const g = pal(['#3b5526', '#4c6b30', '#61823e', '#7a9a50']);
    let x = 7;
    for (let y = 0; y < (tip ? 12 : 16); y++) {
      p.set(x, y, g[0]); p.set(x + 1, y, g[1]);
      if (r() < 0.7) { const s = r() < 0.5 ? -1 : 2; p.set(x + s, y, g[2]); p.set(x + s + Math.sign(s - 0.5), y + 1, g[3]); p.set(x + s, y + 1, g[1]); }
      if (y > 0 && y < 13 && r() < 0.25) x += r() < 0.5 ? 1 : -1;
    }
    for (const [bx, by] of tip ? [[4, 4], [9, 7], [6, 11]] : [[10, 3], [4, 10]]) {
      p.set(bx, by, '#fff0a0'); p.set(bx + 1, by, '#fbc04a'); p.set(bx, by + 1, '#f7ae38'); p.set(bx + 1, by + 1, '#d97f22'); p.set(bx, by + 2, '#e08a28'); p.set(bx + 1, by - 1, '#5c7a38');
    }
    return p;
  });
  berryVine('glow_berry_vines', true); berryVine('glow_berry_vines_body', false);
  tile('lotus_pad', () => {
    const p = new Px();
    const g = pal(['#2e5a34', '#386a3c', '#437a45', '#528a50', '#659b5e', '#7dae70']);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const dx = x - 7.5, dy = y - 7.5, d = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
      if (d > 7.6 || (Math.abs(a - 0.9) < 0.2 && d > 1.2)) continue; // round leaf with a notch
      const vein = Math.abs(((a / (Math.PI / 5)) % 1 + 1) % 1 - 0.5) > 0.42 && d > 1.4;
      p.set(x, y, g[clampI(d > 6.7 ? 1 : vein ? 5 : 3.6 - d * 0.18 + ((x * 7 + y * 5) % 3) * 0.35, 6)]);
    }
    return p;
  });
  plant('lotus_bloom', [
    '................', '................', '.......h........', '......hhw.......',
    '...h..hww..h....', '...hh.hwm.hh....', '....hhhwmhhw....', '..h.hhwwmhww..h.',
    '..hhhhwymhwwhhw.', '...hwwwyymwwwm..', '....wwmyymwmm...', '.....mmmmmmm....',
    '.......gg.......', '.......g........', '.......g........', '.......g........',
  ], { h: '#fdeef4', w: '#f6c3d7', m: '#e28fb2', y: '#f5cf5a', g: '#5b8a4c' });

  // --- water plants + corals -----------------------------------------------------------
  const kelp = (name: string, tip: boolean): void => tile(name, () => {
    const p = new Px(), r = mulberry32(tip ? 4121 : 4122);
    const g = pal(['#3c4f1e', '#4d6426', '#617b30', '#78923d', '#92aa50']);
    for (let y = tip ? 2 : 0; y < 16; y++) { p.set(7, y, g[1]); p.set(8, y, g[2]); }
    for (let y = tip ? 3 : 1; y < 15; y += 4) for (const s of [-1, 1]) {
      const len = 4 + ((r() * 3) | 0), yy = y + (s > 0 ? 2 : 0);
      for (let i = 1; i <= len; i++) { const x = (s < 0 ? 7 : 8) + s * i, w = i === len ? 1 : 2; for (let j = 0; j < w; j++) { const Y = yy - Math.round(i * 0.35) + j; if (Y >= 0 && Y < 16) p.set(x, Y, g[clampI(4 - j - i * 0.25, 5)]); } }
    }
    if (tip) for (const [x, y] of [[7, 1], [8, 0], [9, 1], [6, 2]]) p.set(x, y, g[4]);
    return p;
  });
  kelp('kelp', true); kelp('kelp_body', false);
  tile('seagrass', () => {
    const p = new Px(), r = mulberry32(4123);
    const g = pal(['#24563a', '#2f6d45', '#3e8552', '#539c62', '#70b478']);
    for (let i = 0; i < 9; i++) { const x0 = 1 + ((r() * 14) | 0), h = 6 + ((r() * 9) | 0), ph = r() * 6; for (let j = 0; j < h; j++) { const x = x0 + Math.round(Math.sin(j * 0.55 + ph) * 0.9); if (x >= 0 && x < 16) p.set(x, 15 - j, g[clampI(j / h * 4.5 + (i & 1) * 0.6, 5)]); } }
    return p;
  });
  const CORAL: Record<string, string[]> = {
    pink: ['#8e3a66', '#b14f80', '#cf6a9a', '#e48bb3', '#f4b2cd'], orange: ['#9c4426', '#c25c31', '#e07a42', '#f29a5e', '#fcbf8a'],
    yellow: ['#94772a', '#b99734', '#d9b745', '#efd25f', '#fbe98c'], purple: ['#56357f', '#7049a0', '#8d63bd', '#aa84d4', '#cbade8'],
    blue: ['#274b8c', '#3464ad', '#4a81ca', '#6da1df', '#9cc4f0'],
  };
  Object.entries(CORAL).forEach(([stem, cols], n) => {
    const g = pal(cols);
    tile(`${stem}_coral_block`, () => {
      const p = new Px(), v = voronoi(4130 + n, 14, 1), f = fbm(4140 + n, [[8, 0.5], [16, 0.5]], 1.6), r = mulberry32(4150 + n);
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
        const me = cellAt(v, x, y), edge = cellAt(v, x + 1, y) !== me || cellAt(v, x, y + 1) !== me;
        // folded ridges with a pale crest, pocked with polyps
        p.set(x, y, edge ? g[0] : g[clampI(1.4 + f(x, y) * 2.8, 5)]);
      }
      for (let i = 0; i < 9; i++) { const x = (r() * 16) | 0, y = (r() * 16) | 0; p.set(x, y, g[4]); p.set(x + 1, y + 1, g[1]); }
      return p;
    });
    tile(`${stem}_coral_fan`, () => {
      const p = new Px(), r = mulberry32(4160 + n);
      // branching lattice fanned out from a single foot
      const grow = (x: number, y: number, a: number, len: number, d: number): void => {
        for (let i = 0; i < len; i++) {
          x += Math.cos(a) * 0.9; y += Math.sin(a) * 0.9; a += (r() - 0.5) * 0.25;
          const X = Math.round(x), Y = Math.round(y);
          if (X < 0 || X > 15 || Y < 0 || Y > 15) return;
          p.set(X, Y, g[clampI(1 + d * 0.8 + i / len, 5)]);
          if (d < 3 && i > 1 && r() < 0.42) grow(x, y, a + (r() < 0.5 ? 0.75 : -0.75), len - i, d + 1);
        }
        p.set(clampI(Math.round(x), 16), clampI(Math.round(y), 16), g[4]);
      };
      for (const a of [-2.45, -2.0, -1.57, -1.15, -0.7]) grow(7.5, 15, a, 13, 0);
      p.set(7, 15, g[0]); p.set(8, 15, g[0]);
      return p;
    });
  });
  plant('sea_pickle', [
    '................', '................', '................', '................',
    '................', '................', '..........yy....', '....yy...yhhy...',
    '...yhhy..GGGg...', '...GGGg..GGGg...', '...GLGg..GLGg...', '...GGGg.yGGGg...',
    '...GLGgyhhGGg...', '...GGGgGGgGLg...', '...GLGgGLgGGg...', '...GGGgGGgGGg...',
  ], { y: '#d9e88a', h: '#fbffd0', G: '#6f8a3c', L: '#93ab54', g: '#4d6428' });

  // --- rock, soil, ores ------------------------------------------------------------------
  const rock = (name: string, cols: string[], seed: number, oct: [number, number, number?][] = [[4, 0.2], [8, 0.42], [16, 0.38]], grain = 0.28): P => {
    void name; return rampFill(new Px(), pal(cols), fbm(seed, oct, 1.6), seed + 1, grain);
  };
  tile('calcite', () => rock('calcite', ['#c5c6c0', '#d2d3cd', '#dcddd8', '#e5e6e1', '#eeeeea', '#f6f6f3'], 4201));
  tile('tuff', () => {
    const p = rock('tuff', ['#4f534b', '#5a5e55', '#656960', '#70746a', '#7c8075', '#898c82'], 4203);
    const r = mulberry32(4204);
    for (let i = 0; i < 12; i++) p.set((r() * 16) | 0, (r() * 16) | 0, r() < 0.5 ? '#9a9c90' : '#434740');
    return p;
  });
  tile('andesite', () => {
    const p = rock('andesite', ['#74777a', '#808386', '#8b8e90', '#96999a', '#a1a4a4', '#aeb0af'], 4205, [[8, 0.5], [16, 0.5]], 0.45);
    const r = mulberry32(4206);
    for (let i = 0; i < 16; i++) { const x = (r() * 16) | 0, y = (r() * 16) | 0; p.set(x, y, '#c3c5c3'); if (r() < 0.5) p.set(x + 1, y, '#b6b8b6'); }
    return p;
  });
  tile('limestone', () => {
    // warm grey, laid down in soft uneven beds
    const f = fbm(4207, [[4, 0.35, 8], [8, 0.35], [16, 0.3]], 1.6);
    const p = rampFill(new Px(), pal(['#8f8c80', '#9c998c', '#a8a598', '#b3b0a3', '#bebbae', '#cac7ba']), f, 4208, 0.25);
    const r = mulberry32(4209);
    for (let i = 0; i < 5; i++) { const y = (r() * 16) | 0; let x = (r() * 16) | 0; const n = 4 + ((r() * 6) | 0); for (let j = 0; j < n; j++) { p.mul(x + j, y, 0.84); p.mul(x + j, y - 1, 1.05); } x++; }
    return p;
  });
  tile('dripstone_block', () => {
    const f = fbm(4210, [[8, 0.5, 2], [16, 0.5, 6]], 1.8);
    const p = rampFill(new Px(), pal(['#6a5044', '#785c4e', '#866959', '#947665', '#a28372', '#b19382']), f, 4211, 0.25);
    const r = mulberry32(4212);
    for (let i = 0; i < 5; i++) { const x = (r() * 16) | 0, y0 = (r() * 16) | 0; for (let j = 0; j < 6; j++) p.mul(x, y0 + j, 0.82); }
    return p;
  });
  const spike = (name: string, w0: number, w1: number, flip: boolean): void => tile(name, () => {
    const p = new Px(), g = pal(['#6a5044', '#866959', '#a28372', '#bb9d8b']);
    for (let i = 0; i < 16; i++) {
      const w = w0 + (w1 - w0) * (i / 15), y = flip ? 15 - i : i;
      for (let x = 0; x < 16; x++) { const d = x - 7.5; if (Math.abs(d) > w) continue; p.set(x, y, g[d < -w * 0.45 ? 3 : d < w * 0.25 ? 2 : d < w * 0.7 ? 1 : 0]); }
      if (i % 5 === 2) for (let x = 0; x < 16; x++) if (Math.abs(x - 7.5) <= w) p.mul(x, y, 0.9);
    }
    return p;
  });
  // stalactites hang (wide at the top), stalagmites stand (wide at the foot)
  spike('stalactite_base', 5, 3.2, false); spike('stalactite_tip', 3.2, 0.4, false);
  spike('stalagmite_base', 5, 3.2, true); spike('stalagmite_tip', 4, 0.4, true);
  tile('amethyst_block', () => {
    // broad crystal facets: each a flat tone with one lit and one shaded edge
    const g = pal(['#6a4aa6', '#7c5bb8', '#8f6eca', '#a384da', '#ba9de8', '#d9c6f8']);
    const N = 7, v = voronoi(4215, N, 1), r = mulberry32(4216), tone = Array.from({ length: N }, (_, i) => 1 + ((i * 5) % N) / N * 2.6);
    return new Px().fill((x, y) => {
      const c = cellAt(v, x, y), at = (dx: number, dy: number): number => cellAt(v, (x + dx + 16) & 15, (y + dy + 16) & 15);
      const lit = at(-1, 0) !== c || at(0, -1) !== c, dark = at(1, 0) !== c || at(0, 1) !== c;
      return g[clampI(tone[c] + (lit ? 1.5 : dark ? -1 : 0) + ((x + y) % 7 === 0 ? 0.5 : 0) + (r() - 0.5) * 0.5, 6)];
    });
  });
  plant('amethyst_cluster', [
    '................', '.......h........', '......hhm.......', '......hLm.......',
    '..h...hLm...h...', '..hm..hLm..hhm..', '..hLm.hLm..hLm..', '..hLm.hLMm.hLm..',
    '...hLmhLMm.hLm..', '...hLmhLMmhLMm..', '....hLhLMmhLm...', 'h...hLhLMhLMm..h',
    'hm...hLLMhLm..hm', '.hLm.hLLMLMm.hm.', '..hLmhLLMMmhLm..', '...mLLLMMMLMm...',
  ], { h: '#f0e2ff', L: '#c49df0', M: '#9a6fd2', m: '#6f48a8' });
  const RED_SAND_R = pal(['#a5542a', '#b05e30', '#ba6837', '#c3723e', '#cb7c47', '#d48852']);
  tile('red_sand', () => k.sandPx(4220, RED_SAND_R));
  tile('red_sandstone_top', () => k.sandPx(4221, pal(['#a8582c', '#b26132', '#bb6a38', '#c3733f', '#ca7c47'])));
  tile('red_sandstone_side', () => {
    const p = k.sandPx(4222, RED_SAND_R);
    for (let i = 0; i < 16; i++) {
      for (const [y, s] of [[0, 1.12], [1, 1.06], [3, 0.82], [7, 0.93], [8, 1.05], [11, 0.86], [12, 1.04], [15, 0.8]] as [number, number][]) p.mul(i, y, s);
    }
    return p;
  });
  const terra = (name: string, cols: string[], seed: number): void => tile(name, () => rampFill(new Px(), pal(cols), fbm(seed, [[4, 0.35, 8], [8, 0.35], [16, 0.3]], 1.4), seed + 1, 0.22));
  terra('red_terracotta', ['#7e3124', '#89382a', '#933f2f', '#9d4735', '#a7503c'], 4224);
  terra('yellow_terracotta', ['#a87624', '#b3802a', '#bd8a31', '#c69439', '#cf9e43'], 4226);
  tile('mud', () => {
    const p = rock('mud', ['#33302f', '#3c3836', '#45403d', '#4e4845', '#58514d', '#635b56'], 4228);
    const r = mulberry32(4229);
    for (let i = 0; i < 6; i++) { const x = (r() * 16) | 0, y = (r() * 16) | 0; p.set(x, y, '#7a736c'); p.set(x + 1, y, '#6b645e'); }
    return p;
  });
  const MYC = pal(['#6a5a68', '#786777', '#867586', '#948394', '#a493a3', '#b8a8b6']);
  tile('mycelium_top', () => {
    const p = rampFill(new Px(), MYC, fbm(4230, [[8, 0.5], [16, 0.5]], 1.7), 4231, 0.5);
    const r = mulberry32(4232); for (let i = 0; i < 9; i++) p.set((r() * 16) | 0, (r() * 16) | 0, '#d2c6cf');
    return p;
  });
  tile('mycelium_side', () => k.lipSidePx(4233, MYC, hex('#5c4d5a'), 3));
  tile('steam_vent_top', () => {
    const p = rock('vent', ['#bfb9a6', '#ccc6b4', '#d7d2c1', '#e1dccd', '#eae6d9', '#f2efe5'], 4235);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const d = Math.hypot(x - 7.5, y - 7.5);
      if (d < 2.4) p.set(x, y, d < 1.5 ? '#16323a' : '#235a62');
      else if (d < 3.5) p.set(x, y, '#3f9aa0');
      else if (d < 4.6) p.set(x, y, '#d9a24a');
      else if (d < 5.6) p.set(x, y, '#c27a38');
    }
    return p;
  });
  tile('steam_vent_side', () => {
    const p = rock('vent', ['#bfb9a6', '#ccc6b4', '#d7d2c1', '#e1dccd', '#eae6d9', '#f2efe5'], 4236, [[4, 0.4, 8], [16, 0.6]]);
    for (let x = 0; x < 16; x++) { p.set(x, 0, x % 3 ? '#d9a24a' : '#c27a38'); if (x % 5 < 2) p.set(x, 1, '#cfa65c'); }
    return p;
  });
  const ore = (name: string, seed: number, cols: string[], shapes: string[][]): void => tile(name, () => {
    const p = stonePx(101), [hi, mid, lo] = pal(cols), r = mulberry32(seed);
    for (const [x, y] of [[2, 1], [9, 2], [5, 7], [12, 8], [1, 11], [8, 12]]) { if (r() < 0.1) continue; oreBlob(p, x + ((r() * 2) | 0), y + ((r() * 2) | 0), shapes[(r() * shapes.length) | 0], hi, mid, lo); }
    return p;
  });
  tile('copper_ore', () => {
    const p = stonePx(101), r = mulberry32(4241);
    const a = pal(['#f2a37c', '#d07149', '#93452a']), b = pal(['#8fd0b4', '#5aa58a', '#37735f']);
    // native copper with patches gone green
    [[1, 2], [9, 1], [5, 6], [12, 7], [2, 11], [8, 11]].forEach(([x, y], i) => { const c = i % 3 === 1 ? b : a; oreBlob(p, x + ((r() * 2) | 0), y, i % 2 ? ['.##', '###', '##.'] : ['##.', '####', '.##.'], c[0], c[1], c[2]); });
    return p;
  });
  ore('lapis_ore', 4242, ['#7ba0f2', '#3a5fc8', '#22397f'], [['##', '##'], ['.#.', '###', '.#.'], ['#.', '##'], ['##.', '.##']]);
  ore('emerald_ore', 4243, ['#b2ffcf', '#2fc56c', '#137a3e'], [['.#.', '###', '###', '.#.'], ['.#', '##', '#.']]);
  tile('copper_block', () => k.metalPx(pal(['#8a3f28', '#a85437', '#bd6547', '#cb7455', '#d88566', '#e79b7c', '#f7bda0']), 4245));
  tile('lapis_block', () => {
    const p = k.metalPx(pal(['#16286a', '#1e3683', '#27449c', '#3153b2', '#3d63c4', '#5a80da', '#86a6f0']), 4247);
    const r = mulberry32(4248); for (let i = 0; i < 9; i++) p.set(2 + ((r() * 12) | 0), 2 + ((r() * 12) | 0), r() < 0.5 ? '#e0c25a' : '#6f93e6');
    return p;
  });
  const cap = (name: string, cols: string[], seed: number, dots: string | null): void => tile(name, () => {
    const p = rampFill(new Px(), pal(cols), fbm(seed, [[4, 0.4], [8, 0.35], [16, 0.25]], 1.5), seed + 1, 0.22);
    if (dots) for (const [x, y, d] of [[3, 3, 2], [11, 2, 1], [8, 8, 2], [2, 11, 1], [13, 12, 2]]) for (let j = -d; j <= d; j++) for (let i = -d; i <= d; i++) if (Math.hypot(i, j) <= d + 0.2) p.set(x + i, y + j, i + j > d ? '#d8cfc6' : dots);
    return p;
  });
  cap('red_mushroom_block', ['#a01f1c', '#b12723', '#c0302a', '#cc3a32', '#d8483d'], 4251, '#f4eee6');
  cap('brown_mushroom_block', ['#7a593f', '#866449', '#926f53', '#9d7a5d', '#a98668'], 4253, null);
  tile('mushroom_stem', () => rampFill(new Px(), pal(['#c2bcae', '#cdc8bb', '#d8d3c7', '#e2ded3', '#ebe8de']), fbm(4255, [[8, 0.6, 1], [16, 0.4, 4]], 1.7), 4256, 0.2));

  // --- building ------------------------------------------------------------------------------
  tile('sea_lantern', () => {
    const p = new Px();
    const g = pal(['#8fc4bd', '#aad6cf', '#c4e6df', '#dcf3ee', '#f2fffb']);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5)), diag = (x + y) % 5 === 0 || (x - y + 15) % 5 === 0;
      p.set(x, y, d > 7 ? '#4f8f8a' : d > 6 ? '#7fb8b0' : g[clampI(4.4 - d * 0.42 - (diag ? 1 : 0), 5)]);
    }
    return p;
  });
  tile('prismarine_bricks', () => k.bricksPx(pal(['#4a8478', '#559384', '#61a190', '#6fae9c', '#7fbbaa', '#92c8b8']), hex('#33625a'), 8, 8, 4262));
  tile('celadon_tiles', () => {
    const p = new Px(), f = fbm(4263, [[8, 0.5], [16, 0.5]], 1.2);
    const g = pal(['#7fae98', '#8dbaa4', '#9bc6b0', '#abd2bd', '#bddfcb']);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const u = x & 7, v = y & 7;
      if (u === 7 || v === 7) { p.set(x, y, '#5f8674'); continue; }
      const d = Math.abs(u - 3) + Math.abs(v - 3);
      p.set(x, y, d === 3 ? '#e6efd9' : d === 0 ? '#d7a64c' : u === 0 || v === 0 ? g[4] : g[clampI(1 + f(x, y) * 3, 5)]);
    }
    return p;
  });
  tile('roof_tiles', () => {
    // rows of half-round clay tiles, each course overlapping the one below
    const p = new Px(), f = fbm(4264, [[8, 0.5], [16, 0.5]], 1.2);
    const g = pal(['#23282f', '#2e343d', '#3b434d', '#4a545f', '#5d6873', '#75818c']);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const u = x & 3, v = (y + ((x >> 2) & 1) * 0) & 3;
      p.set(x, y, v === 3 ? g[0] : g[clampI([1.4, 4.2, 3.2, 0.8][u] + (v === 0 ? 0.9 : 0) + (f(x, y) - 0.5) * 1.4, 6)]);
    }
    return p;
  });
  const lantern = (name: string, cols: string[], rib: string): void => tile(name, () => {
    const p = new Px(), g = pal(cols), r = mulberry32(4266);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const d = Math.hypot((x - 7.5) / 7, (y - 7.5) / 7.5);
      p.set(x, y, y % 3 === 0 ? rib : g[clampI(4.8 - d * 3.4 + (r() - 0.5) * 0.4, 5)]);
    }
    return p;
  });
  lantern('paper_lantern', ['#b8261a', '#d63a22', '#ee5a2c', '#fb8a3e', '#ffc866'], '#a3281c');
  lantern('blue_paper_lantern', ['#2c5f9c', '#3f80bd', '#5ca3d6', '#8fcbea', '#d6f3ff'], '#2b588f');
  tile('paper_lantern_cap', () => rampFill(new Px(), pal(['#3a2618', '#4a3220', '#5b3f2a', '#6d4d34']), fbm(4268, [[8, 0.5], [16, 0.5]], 1.4), 4269, 0.2));
  tile('stone_lantern_light', () => {
    const p = rock('andesite', ['#74777a', '#808386', '#8b8e90', '#96999a', '#a1a4a4', '#aeb0af'], 4270, [[8, 0.5], [16, 0.5]], 0.4);
    for (let y = 4; y < 9; y++) for (let x = 5; x < 11; x++) p.set(x, y, y === 4 || x === 5 ? '#5a5347' : x === 7 || x === 8 ? '#fff3b8' : '#ffd36e');
    return p;
  });

  // --- items ------------------------------------------------------------------------------------
  const COPPER = { L: '#ffcfae', M: '#e0855c', m: '#b9603c', d: '#874028', ...k.HANDLE };
  item('copper_pickaxe', () => k.pickaxePx(COPPER)); item('copper_axe', () => k.axePx(COPPER));
  item('copper_shovel', () => k.shovelPx(COPPER)); item('copper_sword', () => k.swordPx(COPPER));
  const COPPERAC = { O: '#4d2114', L: '#ffc7a4', M: '#dd8059', m: '#ab5535' };
  items.copper_helmet = (c) => k.pixmap(c, 0, 0, k.HELMET_MAP, COPPERAC); items.copper_chest = (c) => k.pixmap(c, 0, 0, k.CHEST_MAP, COPPERAC);
  items.copper_legs = (c) => k.pixmap(c, 0, 0, k.LEGS_MAP, COPPERAC); items.copper_boots = (c) => k.pixmap(c, 0, 0, k.BOOTS_MAP, COPPERAC);
  items.turtle_helmet = (c) => k.pixmap(c, 0, 0, k.HELMET_MAP, { O: '#1f3a1c', L: '#9ccf6a', M: '#5f9c48', m: '#3f7234' });
  items.copper_ingot = (c) => k.pixmap(c, 0, 0, [
    '................', '................', '................', '................',
    '................', '....OOOOOOO.....', '...OLLLLLLMO....', '..OLLMMMMMMMO...',
    '..OLMMMMMMMmO...', '.OMMMMMMMmmO....', '.OMmmmmmmmmO....', '..OOOOOOOOO.....',
    '................', '................', '................', '................',
  ], { O: '#4d2114', M: '#dd8059', m: '#a9532f', L: '#ffc9a8' });
  sprite('lapis', [
    '................', '................', '................', '......hh........',
    '....hhLLL..h....', '...hLLLMMMhLh...', '...LLMMMMMLMMm..', '...LMMgMMMMMMm..',
    '....MMMMmMMmm...', '...hhMMMMmMmm...', '..hLLMMgMMmm....', '..LLMMMMmm......',
    '...mMMmm........', '................', '................', '................',
  ], { h: '#a5c0fa', L: '#6a90ea', M: '#3a5fc8', m: '#243e8e', g: '#e8cc66' });
  item('bamboo', () => {
    const p = new Px(), g = ['#a8c866', '#8cb04a', '#6d9236', '#4f7226'];
    for (let i = 0; i < 14; i++) { const x = 2 + i * 0.75, y = 14 - i; for (let j = 0; j < 3; j++) p.set(Math.round(x) + j, y, i % 5 === 4 ? g[3] : g[j === 0 ? 0 : j]); }
    for (const [x, y] of [[10, 4], [11, 3], [12, 4], [13, 5], [5, 8], [4, 7], [3, 6], [11, 9], [12, 10], [9, 9]]) p.set(x, y, '#86ab49');
    return outlinePx(p, 0.35);
  });
  item('lotus_pad', () => {
    const p = new Px(), g = pal(['#386a3c', '#437a45', '#528a50', '#659b5e', '#8abb7c']);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const dx = (x - 7.5) / 6.6, dy = (y - 8) / 4.4, d = Math.hypot(dx, dy); if (d < 1 && !(dx > 0.1 && Math.abs(dy - dx * 0.4) < 0.12)) p.set(x, y, g[clampI(4.4 - d * 3 + ((x + y * 3) % 4 === 0 ? 1 : 0), 5)]); }
    return outlinePx(p, 0.35);
  });
  sprite('lotus_flower', [
    '................', '.......h........', '......hhw.......', '..h...hww...h...',
    '..hh.hhwwm.hh...', '...hhhhwwmhhw...', '.h.hhhwwwmhww.h.', '.hhhhhwyymhwwhw.',
    '..hwwwwyyymwwwm.', '...wwwmyyymwmm..', '..GGmmmmmmmmGG..', '.GGGGGmmmmGGGGg.',
    '..GGGGGGGGGGgg..', '....ggggggg.....', '................', '................',
  ], { h: '#fdeef4', w: '#f6c3d7', m: '#e28fb2', y: '#f5cf5a', G: '#528a50', g: '#386a3c' });
  // garden produce
  sprite('sweet_berries', [
    '................', '................', '.........gG.....', '......gGGG......',
    '.....G..G.G.....', '....hR...G.hR...', '...hRRr...hRRr..', '...RRRr...RRRr..',
    '....Rr..hR.Rr...', '.......hRRr.....', '...hR..RRRr.....', '..hRRr..Rr......',
    '..RRRr..........', '...rr...........', '................', '................',
  ], { h: '#ff9a86', R: '#e2473d', r: '#a5262a', G: '#5d8746', g: '#86ae5a' });
  sprite('glow_berries', [
    '................', '.......G........', '......gG........', '...gG..G..Gg....',
    '....GG.G.GG.....', '......GGG.......', '....h..G..h.....', '...hYy.G.hYy....',
    '...YYo.G.YYo....', '...Yoo.h.Yoo....', '....o.hYy.o.....', '......YYo.......',
    '......Yoo.......', '.......o........', '................', '................',
  ], { h: '#fffbd0', Y: '#ffd35c', y: '#f7b43c', o: '#d97f22', G: '#5c7a38', g: '#86a456' });
  sprite('cherries', [
    '................', '..........lL....', '.........lLLg...', '........GLLg....',
    '.......G.G......', '......G...G.....', '.....G.....G....', '....G......G....',
    '...hRr....hRr...', '..hRRRr..hRRRr..', '..RRRRr..RRRRr..', '..RRRrr..RRRrr..',
    '...rrr....rrr...', '................', '................', '................',
  ], { h: '#ff9aa0', R: '#c9243c', r: '#861428', G: '#6d8a3c', l: '#a8c870', L: '#7fa650', g: '#557a34' });
  const nut = (name: string, open: boolean): void => sprite(name, [
    '................', '................', '......t.........', '.....hLm........',
    '...hhLLMMm......', '..hLLLLMMMm.....', open ? '.hLLyLLyMMMm....' : '.hLLLLLMMMMm....', open ? '.LLLYyyYMMMm.t..' : '.LLLLLMMMMMm.t..',
    open ? '.LLLLYYMMMMmhLm.' : '.LLLLMMMMMMmhLm.', '.tTTTTTTTTthLLMm', '..tTTTTTTthLLMMm', '....tttt..LLMMMm',
    '..........tTTTt.', '...........ttt..', '................', '................',
  ], { h: '#c98a5a', L: '#9a5a32', M: '#743d20', m: '#4e2612', t: '#b98f62', T: '#dcbb90', y: '#f0d28a', Y: '#fbe9b4' });
  nut('chestnut', false); nut('roasted_chestnut', true);
  sprite('rice', [
    '................', '..........yY....', '.........yYy....', '........yYyY....',
    '....yY.yYyY.....', '...yYyYyYg......', '..yYyYg.g..yY...', '...yYyg.g.yYyY..',
    '.....g.gggYyY...', '......ggg.gy....', '.......gg.g.....', '.......gGg......',
    '.......GG.......', '......GG........', '......G.........', '................',
  ], { y: '#f3e2a4', Y: '#d8b75e', g: '#a8a850', G: '#7c8a3c' });
  sprite('lotus_root', [
    '................', '................', '.........hhh....', '.......hhLLLh...',
    '......hLLkLLLm..', '.....hLLLLLkLm..', '....hLkLLkLLLm..', '....hLLLkLLLmm..',
    '...hLLkLLLkLm...', '..hLLLLLkLLm....', '..hLkLLLLLm.....', '..hLLLkLLm......',
    '...LLLLmm.......', '....mmm.........', '................', '................',
  ], { h: '#fbf0e0', L: '#e8d2b4', m: '#bf9f7c', k: '#8a6a4c' });
  sprite('dried_kelp', [
    '................', '...hLLLLLLLLh...', '...LLMLLMLLLm...', '...LMLLLLLMLm...',
    '...LLLMLLLLLm...', '...LLLLLMLLMm...', '...LMLLLLLLLm...', '...LLLLMLLLLm...',
    '...LLMLLLLMLm...', '...LLLLLMLLLm...', '...LMLLLLLLLm...', '...LLLMLLMLLm...',
    '...LLLLLLLLLm...', '...hmmmmmmmmm...', '................', '................',
  ], { h: '#4a5e34', L: '#2f4126', M: '#41552e', m: '#1e2c18' }, 0.5);
  item('maple_syrup', () => k.bottlePx('#b5601c')); item('honey_bottle', () => k.bottlePx('#f0a52a')); item('flower_tea', () => k.bottlePx('#c98bc4', true));
  // dishes
  const bowl = (name: string, rows: string[], cols: Record<string, string>): void => sprite(name, [
    ...rows, '..BBBBBBBBBBBB..', '..bBBBBBBBBBBd..', '...bBBBBBBBBd...', '....bBBBBBBd....', '.....dddddd.....', '................', '................',
  ], { B: '#8a5a34', b: '#a87248', d: '#5c3820', ...cols });
  bowl('hot_pot', ['................', '.....w...w......', '......w...w.....', '.....w...w......', '................', '....RRggRRmR....', '...RnRRwwRRgRR..', '..RRwRmmRgRnRRR.', '..rRRgRRRRwwRRr.'],
    { w: '#f6efe2', R: '#d8452c', r: '#9e2c1e', g: '#6d9c46', m: '#9a6a48', n: '#f0c04a' });
  bowl('lotus_soup', ['................', '................', '......w..w......', '.....w..w.......', '................', '....SShhSSSS....', '...ShkkhSgShhS..', '..SShkkhSShkkhS.', '..sSShhSSrShhSs.'],
    { w: '#f6efe2', S: '#e6c78e', s: '#c09a5c', h: '#fbf0e0', k: '#8a6a4c', g: '#6d9c46', r: '#d2503a' });
  sprite('rice_ball', [
    '................', '................', '.......ww.......', '......wWWw......',
    '.....wWWWWw.....', '.....WWwWWWs....', '....wWWWWWWs....', '...wWWWWwWWWs...',
    '...WWWKKKKWWs...', '..wWWWKkkKWWWs..', '..WWWWKkkKWWWs..', '..sWWWKkkKWWss..',
    '...sssKKKKsss...', '................', '................', '................',
  ], { w: '#ffffff', W: '#f0eee6', s: '#c9c6ba', K: '#2f4126', k: '#41552e' });
  sprite('sushi_roll', [
    '................', '................', '................', '....KKKKK.......',
    '...KwwwwwK......', '..KwwRRgwwK.....', '..KwRRRgwwK.....', '..KwwRogwwKKK...',
    '...KwwwwwKwwwK..', '....KKKKKwRRwwK.', '.......KwRRogwK.', '.......KwwRgwwK.',
    '........KwwwwK..', '.........KKKK...', '................', '................',
  ], { K: '#2b3a24', w: '#f6f4ec', R: '#f08660', o: '#f8c25a', g: '#86b256' }, 0.45);
  sprite('bamboo_rice', [
    '................', '................', '...........gg...', '.....wWwm.gGd...',
    '...wWWmWWwWGGd..', '..gWwWWWmWwWGd..', '.gGWWmWWWWWmGd..', '.GGdwWWwWWwGGd..',
    '.GGGGGGGGGGGGd..', '.dGGGGdGGGGGdd..', '..dddddddddd....', '................',
    '................', '................', '................', '................',
  ], { w: '#ffffff', W: '#efeade', m: '#9a6a48', g: '#b2cc74', G: '#86a84a', d: '#56762c' });
  sprite('berry_pie', [
    '................', '................', '................', '.....hhhhhh.....',
    '...hhCRRCRRCh...', '..hRRCCRRCCRRh..', '..hCCRRCCRRCCc..', '..CRRCCRRCCRRc..',
    '..CCCRRCCRRCCc..', '..tcccccccccct..', '...tTtTtTtTt....', '....tttttttt....',
    '................', '................', '................', '................',
  ], { h: '#f4cf90', C: '#dfa95e', c: '#b57c3a', R: '#b0243c', t: '#8f5c2a', T: '#c98f4a' });
  sprite('mooncake', [
    '................', '................', '................', '....hhLLLLhh....',
    '...hLLMLLMLLm...', '..hLMLLyyLLMLm..', '..LLLLyLLyLLLm..', '..LMLyLyyLyLMm..',
    '..LLLLyLLyLLLm..', '..LLMLLyyLLMLm..', '..dMLLMLLMLLmd..', '..dMdMmMmMdMmd..',
    '...dmdmdmdmdd...', '....dddddddd....', '................', '................',
  ], { h: '#f6cc7e', L: '#dc9a46', M: '#b87430', m: '#965824', d: '#74401a', y: '#f9dc9c' });
  sprite('pancakes', [
    '................', '................', '................', '.......yY.......',
    '....hhhyYhhh....', '..hLLSSSSSSLLh..', '..LLSSLLLSSLLm..', '..mLLLLLSLLLmm..',
    '..hmmmmmSmmmmh..', '..LLLLLLSLLLLm..', '..mmLLLLLLLmmm..', '..hhmmmmmmmhhh..',
    '..LLLLLLLLLLLm..', '...mmmmmmmmmm...', '................', '................',
  ], { h: '#f8d898', L: '#e4ae5c', m: '#b57a36', S: '#a8581c', y: '#fff6b8', Y: '#f4dc74' });
  sprite('sakura_mochi', [
    '................', '................', '................', '......hhhh......',
    '....hhPPPPh.....', '...hPPPPPPPp....', '..hPPPhPPPPPp...', '..PPPPPPPPPPp...',
    '..PPPPPPPhPPp...', '..GPPPPPPPPpG...', '.gGGGPPPPpGGGd..', '.GGGgGGGGGGgGd..',
    '..dGGGGgGGGGd...', '....dddddddd....', '................', '................',
  ], { h: '#fff0f5', P: '#f3b3c9', p: '#cf7f9c', G: '#5f8a48', g: '#8bb36a', d: '#3f6430' });
  // toys
  sprite('firecracker', [
    '................', '...........yY...', '..........ty....', '.........t......',
    '....hR..t.hR....', '....RRr.t.RRr...', '....RRrt..RRr...', '....RRrthRRRr...',
    '....yYyRRryYy...', '....RRrRRrRRr...', '....RRrRRrRRr...', '....RRrRRrRRr...',
    '....yYyyYyyYy...', '.......RRr......', '.......yYy......', '................',
  ], { h: '#ff8c78', R: '#d6301f', r: '#951a12', y: '#f2c24a', Y: '#fff0a0', t: '#c9b48a' });
  item('paper_fan', () => {
    const p = new Px();
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const dx = x - 7.5, dy = 14.5 - y, d = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
      if (dy < 0 || d > 12.6 || a < 0.45 || a > Math.PI - 0.45) continue;
      const rib = Math.floor(a / 0.2) % 2 === 0;
      if (d < 5) p.set(x, y, rib ? '#a87a44' : '#7c5630');
      else p.set(x, y, d > 11.6 ? '#c9433a' : rib ? '#fbf4e6' : '#e8dcc6');
    }
    for (const [x, y] of [[5, 6], [6, 5], [7, 6], [6, 7], [9, 5], [10, 6], [9, 7], [8, 6]]) p.set(x, y, '#ee9cb8');
    p.set(6, 6, '#d9507f'); p.set(9, 6, '#d9507f');
    return outlinePx(p, 0.4);
  });
  // what the animals leave
  const recolor = (from: string, name: string, map: (r: number, g: number, b: number) => RGB): void => {
    items[name] = (c) => {
      items[from](c);
      const im = c.getImageData(0, 0, 16, 16), d = im.data;
      for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 8) continue; const n = map(d[i], d[i + 1], d[i + 2]); d[i] = n[0]; d[i + 1] = n[1]; d[i + 2] = n[2]; }
      c.putImageData(im, 0, 0);
    };
  };
  const lum = (r: number, g: number, b: number): number => (r * 0.3 + g * 0.59 + b * 0.11) / 255;
  const along = (cols: string[]) => (r: number, g: number, b: number): RGB => { const s = pal(cols), t = lum(r, g, b) * (s.length - 1), i = Math.min(s.length - 2, t | 0); return mixC(s[i], s[i + 1], t - i); };
  const fish = (name: string, back: string, side: string, belly: string, fin: string, stripe?: string): void => sprite(name, [
    '................', '................', '................', '................',
    '......ff........', '.....bbbb....f..', '...bbbbbbbb.ff..', '..bkssssssbbff..',
    '..ssstsstssssf..', '..ssstsstsssff..', '...yyyyyyyy.ff..', '.....yyyy....f..',
    '......ff........', '................', '................', '................',
  ], { b: back, s: side, y: belly, f: fin, k: '#16161a', t: stripe ?? side });
  fish('raw_salmon', '#7d8a92', '#d98a72', '#f3bfa8', '#a9584a', '#c9705c'); fish('cooked_salmon', '#9a5a34', '#c97a48', '#e8ac74', '#7c4426', '#a85e34');
  fish('tropical_fish', '#e2762a', '#f59a3c', '#fbd06a', '#f2f2ee', '#f8f8f4');
  recolor('beef', 'venison', along(['#2a0e10', '#7a2028', '#b43a42', '#e2a09c'])); recolor('cooked_beef', 'cooked_venison', along(['#20100a', '#56301c', '#8a5430', '#c98f5c']));
  recolor('chicken', 'raw_duck', along(['#3a201c', '#a86a58', '#dba58c', '#f6dcc6'])); recolor('cooked_chicken', 'cooked_duck', along(['#2c1006', '#8a3c14', '#c96a24', '#f4b45a']));
  const sac = (name: string, h: string, M: string, m: string, d: string): void => sprite(name, [
    '................', '................', '.......dd.......', '......dMMd......',
    '.......dd.......', '......hMMm......', '....hhMMMMmm....', '...hhMMMMMMmm...',
    '...hMMMMMMMMm...', '...MMMMMMMMmm...', '...MMMMMMMmmd...', '...mMMMMMmmdd...',
    '....mmmmmmdd....', '.....dddddd.....', '................', '................',
  ], { h, M, m, d });
  sac('ink_sac', '#6a6a80', '#3a3a4a', '#262632', '#15151e'); sac('glow_ink_sac', '#d2fff2', '#5fe0c4', '#2fa593', '#1c6a66');
  item('honeycomb', () => {
    const p = new Px();
    for (let y = 1; y < 15; y++) for (let x = 1; x < 15; x++) {
      const row = Math.floor(y / 4), u = (x + (row & 1) * 2) % 5, v = y % 4;
      if (Math.abs(x - 7.5) + Math.abs(y - 7.5) * 0.6 > 9) continue;
      p.set(x, y, u === 0 || v === 0 ? '#f8cf62' : v === 1 || u === 1 ? '#b9691a' : '#e2932a');
    }
    return outlinePx(p, 0.35);
  });
  sprite('slime_ball', [
    '................', '................', '................', '.....hhhhh......',
    '....hwwGGGG.....', '...hwwGGGGGg....', '...hwGGGGGGg....', '..hGGGGGGGGGg...',
    '..hGGGGGgGGGg...', '..GGGGGGGGGgg...', '...GGGGgGGGg....', '...gGGGGGggg....',
    '....ggggggg.....', '................', '................', '................',
  ], { h: '#c6f0a0', w: '#f2ffe6', G: '#7fc95a', g: '#4f9638' });
  sprite('turtle_scute', [
    '................', '................', '......hhhh......', '....hhLLLLm.....',
    '...hLLLLLLLm....', '..hLLLMMMLLLm...', '..hLLMMMMMLLm...', '..LLLMMMMMLLm...',
    '..LLMMMMMMMLm...', '..LLLMMMMMLLm...', '...LLLMMMLLm....', '....LLLLLLm.....',
    '.....mmmmm......', '................', '................', '................',
  ], { h: '#c4e88e', L: '#86bd58', M: '#5a9242', m: '#3d6b30' });
  sprite('goat_horn', [
    '................', '................', '..............h.', '............hhL.',
    '...hh......hLL..', '..hLLL...hhLLm..', '..LkkLhhhLLLm...', '..LkkLLLLMLm....',
    '..LLLLMLLLmm....', '...mLLLLMmm.....', '....mmmmmm......', '................',
    '................', '................', '................', '................',
  ], { h: '#f4ead2', L: '#d8c49c', M: '#b89a6a', m: '#8f7448', k: '#3a2c1c' });
  void tileNoise; void shade;
}

/** Texture-pack file for each new tile / sprite whose name differs from ours or needs a tint. */
export const WORLD_PACK: [string, string, 'tile' | 'item', string?][] = [
  ...['cherry', 'maple'].flatMap((w): [string, string, 'tile'][] => [[`${w}_log_side`, `block/${w}_log`, 'tile'], [`${w}_log_top`, `block/${w}_log_top`, 'tile'],
    [`${w}_planks`, `block/${w}_planks`, 'tile'], [`${w}_leaves`, `block/${w}_leaves`, 'tile'], [`${w}_sapling`, `block/${w}_sapling`, 'tile']]),
  ['bamboo_block_side', 'block/bamboo_block', 'tile'], ['bamboo_block_top', 'block/bamboo_block_top', 'tile'], ['bamboo_planks', 'block/bamboo_planks', 'tile'],
  ['moss_block', 'block/moss_block', 'tile'], ['fern', 'block/fern', 'tile', '#8fb26a'], ['vines', 'block/vine', 'tile', '#8fb26a'], ['kelp', 'block/kelp', 'tile'], ['kelp_body', 'block/kelp_plant', 'tile'],
  ...['red', 'pink', 'white'].map((t): [string, string, 'tile'] => [`${t}_tulip`, `block/${t}_tulip`, 'tile']),
  ...['calcite', 'tuff', 'andesite', 'dripstone_block', 'amethyst_block', 'amethyst_cluster', 'red_sand', 'red_terracotta', 'yellow_terracotta', 'mud', 'sea_lantern',
    'prismarine_bricks', 'copper_ore', 'lapis_ore', 'emerald_ore', 'copper_block', 'lapis_block', 'mycelium_top', 'mycelium_side', 'mushroom_stem', 'red_mushroom_block', 'brown_mushroom_block',
  ].map((t): [string, string, 'tile'] => [t, `block/${t}`, 'tile']),
  ['red_sandstone_side', 'block/red_sandstone', 'tile'], ['red_sandstone_top', 'block/red_sandstone_top', 'tile'], ['glow_lichen', 'block/glow_lichen', 'tile'],
  ['copper_ingot', 'item/copper_ingot', 'item'], ['lapis', 'item/lapis_lazuli', 'item'], ['sweet_berries', 'item/sweet_berries', 'item'], ['glow_berries', 'item/glow_berries', 'item'],
  ['dried_kelp', 'item/dried_kelp', 'item'], ['honey_bottle', 'item/honey_bottle', 'item'], ['honeycomb', 'item/honeycomb', 'item'], ['slime_ball', 'item/slime_ball', 'item'],
  ['ink_sac', 'item/ink_sac', 'item'], ['glow_ink_sac', 'item/glow_ink_sac', 'item'], ['raw_salmon', 'item/salmon', 'item'], ['cooked_salmon', 'item/cooked_salmon', 'item'],
  ['tropical_fish', 'item/tropical_fish', 'item'], ['turtle_helmet', 'item/turtle_helmet', 'item'], ['goat_horn', 'item/goat_horn', 'item'],
];
