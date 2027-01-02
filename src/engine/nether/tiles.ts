// Pictures of the tide lands' blocks and items, painted with the helpers of
// Textures.ts (handed over as a kit, like TexturesWorld.ts).

import { mulberry32 } from '../Noise';
import type { TexKit } from '../Textures';
import { cellAt, voronoi } from '../TexturesKit';
import { barkPx, LEAF, leavesPx, ringsPx } from '../TexturesNature';
import { BRICK_BOND, coursesPx } from '../TexturesBuilt';

type Ctx = CanvasRenderingContext2D;
type Tiles = Record<string, (c: Ctx, x: number, y: number) => void>;
type Items = Record<string, (c: Ctx) => void>;

export function registerNetherTextures(k: TexKit, tiles: Tiles, items: Items): void {
  const { Px, pal, hex, mixC, clampI, fbm, tileNoise, rampFill, spritePx, outlinePx } = k;
  type P = InstanceType<typeof Px>;
  const tile = (name: string, make: () => P): void => { tiles[name] = (c, x, y) => { c.clearRect(x, y, 16, 16); make().put(c, x, y); }; };
  const sprite = (name: string, rows: string[], cols: Record<string, string>, dark = 0.34): void => { items[name] = (c) => outlinePx(spritePx(rows, cols), dark).put(c, 0, 0); };
  const rnd = (r: () => number, n: number): number => (r() * n) | 0;

  // charcoal rock with plum shadows and a few cooled sparks
  const CINDER = pal(['#2b2127', '#33272d', '#3c2e33', '#46363a', '#514043', '#5d4b4c']);
  const cinder = (seed: number): P => {
    const p = rampFill(new Px(), CINDER, fbm(seed, [[4, 0.3], [8, 0.4], [16, 0.3]], 1.7), seed + 1, 0.22);
    const r = mulberry32(seed + 2);
    // short cracks, dark with a lit lower lip
    for (let i = 0; i < 4; i++) { let x = rnd(r, 16), y = rnd(r, 16); for (let j = 0; j < 4; j++) { p.set(x, y, '#1e161b'); p.mul(x, y + 1, 1.16); x++; if (r() < 0.5) y += r() < 0.5 ? 1 : -1; } }
    return p;
  };
  tile('cinderstone', () => { const p = cinder(7001), r = mulberry32(7004); for (let i = 0; i < 3; i++) p.set(rnd(r, 16), rnd(r, 16), '#8a4a34'); return p; });

  // --- shore stone: a pale band of dried salt, and a carved wave
  tile('shore_stone', () => {
    const p = cinder(7011);
    for (let x = 0; x < 16; x++) {
      const w = Math.round(1.4 * Math.sin((x / 16) * Math.PI * 4));
      p.set(x, 4 + w, '#d9c3a4'); p.set(x, 5 + w, '#a68a70'); p.mul(x, 3 + w, 0.7);
      p.set(x, 10, '#6d5550'); p.mul(x, 11, 0.72);
    }
    return p;
  });
  tile('shore_stone_top', () => {
    const p = cinder(7013);
    for (let i = 0; i < 16; i++) for (const [x, y] of [[i, 0], [i, 15], [0, i], [15, i]]) p.set(x, y, mixC(p.get(x, y), hex('#a68a70'), 0.45));
    return p;
  });

  // --- glass waste
  tile('glass_sand', () => {
    const p = rampFill(new Px(), pal(['#756a80', '#83778c', '#918598', '#9f93a4', '#ada2b0', '#bdb3bf']), fbm(7021, [[8, 0.4, 4], [16, 0.6]], 1.4), 7022, 0.4);
    const r = mulberry32(7023);
    for (let i = 0; i < 7; i++) p.set(rnd(r, 16), rnd(r, 16), ['#ffe0b0', '#e8d4ff', '#bfeaf4'][i % 3]);
    return p;
  });
  // tall facets, bright at the core of each, so a pillar looks lit from inside
  const GLASS: [string, string[]][] = [
    ['singing_glass_0', ['#8a3d10', '#b85a18', '#e08226', '#f7ad48', '#ffd587', '#fff0c8']],
    ['singing_glass_1', ['#7a1f3c', '#a53354', '#d0506f', '#ec7c92', '#fbacb5', '#ffe0e0']],
    ['singing_glass_2', ['#472880', '#6440a8', '#855fcc', '#a986e6', '#cdb2f7', '#efe2ff']],
    ['singing_glass_3', ['#17487e', '#2669a6', '#3f90cb', '#6cb6e4', '#a3d7f5', '#e0f4ff']],
    ['singing_glass_4', ['#12604f', '#1d8469', '#35a985', '#62cba4', '#9be6c6', '#dbfbec']],
  ];
  GLASS.forEach(([name, cols], n) => {
    const g = pal(cols).map((q) => mixC(q, hex('#a99fc4'), 0.3)); // (a little of the flats' own colour in each)
    tile(name, () => {
      // three broad faces, each a soft slope of light; one thin bright edge
      const f = fbm(7041 + n, [[4, 0.7, 1], [8, 0.3, 4]], 1.5);
      const p = new Px().fill((x, y) => {
        const u = x < 6 ? x / 6 : x < 11 ? (x - 6) / 5 : (x - 11) / 5, base = x < 6 ? 2.7 : x < 11 ? 2.0 : 1.3;
        return mixC(g[clampI(base + 0.9 * (1 - u) + (f(x, y) - 0.5) * 1.3, 6)], g[2], 0.45);
      });
      for (let y = 0; y < 16; y++) { p.set(6, y, mixC(p.get(6, y), g[4], 0.7)); p.mul(5, y, 0.86); p.mul(15, y, 0.8); }
      const r = mulberry32(7031 + n);
      for (let i = 0; i < 2; i++) { const x = 1 + rnd(r, 13), y = rnd(r, 11); for (let j = 0; j < 4; j++) p.set(x, y + j, mixC(p.get(x, y + j), g[5], 0.3 - j * 0.06)); }
      return p;
    });
    tile(`${name}_top`, () => {
      const v = voronoi(7051 + n, 6, 1);
      return new Px().fill((x, y) => { const c = cellAt(v, x, y), e = cellAt(v, (x + 1) & 15, y) !== c || cellAt(v, x, (y + 1) & 15) !== c; const d = Math.hypot(x - 7.5, y - 7.5); return mixC(g[clampI(3.4 - d * 0.14 + (c % 3) * 0.5, 6)], g[2], e ? 0 : 0.35); });
    });
  });
  tile('cracked_glass', () => {
    const p = rampFill(new Px(), pal(['#4b3f5c', '#5f5272', '#776a8b', '#9085a3']), fbm(7061, [[8, 1]], 1.4), 7062, 0.2), v = voronoi(7063, 8, 1);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (cellAt(v, x, y) !== cellAt(v, (x + 1) & 15, y) || cellAt(v, x, y) !== cellAt(v, x, (y + 1) & 15)) p.set(x, y, '#e8f6ff');
    for (const [x, y] of [[5, 6], [6, 6], [6, 7], [10, 9], [11, 9], [10, 10]]) p.set(x, y, '#7ff0e6');
    return p;
  });
  tile('tide_glass_ore', () => {
    const p = cinder(7071);
    // slivers of sea-green glass, a bright spine in each
    for (const [x, y, n] of [[3, 2, 4], [10, 1, 5], [6, 8, 5], [12, 9, 4], [2, 11, 3]]) for (let j = 0; j < n; j++) {
      const X = x + (j >> 1), Y = y + j; p.set(X, Y, '#d6fff6'); p.set(X + 1, Y, '#4fd8c4'); p.set(X + 2, Y, '#1f8f88'); p.set(X - 1, Y, '#17403f');
    }
    return p;
  });
  for (const [name, seed, cols] of [['cinder_quartz_ore', 7072, ['#fdf3ea', '#e4d2c8', '#a08a88']], ['cinder_gold_ore', 7073, ['#fff0a0', '#f2bc3a', '#a8701c']]] as const) tile(name, () => {
    const p = cinder(7071), r = mulberry32(seed);
    for (let i = 0; i < 6; i++) { const x = 1 + rnd(r, 12), y = 1 + rnd(r, 12); p.set(x, y, cols[0]); p.set(x + 1, y, cols[1]); p.set(x, y + 1, cols[1]); p.set(x + 1, y + 1, cols[2]); if (r() < 0.6) p.set(x + 2, y, cols[2]); }
    return p;
  });
  tile('tide_glass_block', () => {
    const g = pal(['#1b7f7c', '#2ba39a', '#45c4b6', '#76dccd', '#abf0e4', '#e6fffa']), f = fbm(7075, [[4, 0.7, 2], [8, 0.3]], 1.7);
    return new Px().fill((x, y) => (x === 0 || y === 0 ? g[4] : x === 15 || y === 15 ? g[0] : g[clampI(f(x + y * 0.5, y) * 5 + ((x + y) % 9 === 0 ? 1.4 : 0), 6)]));
  });

  // --- hearthwood
  tile('hearth_soil_top', () => {
    const p = rampFill(new Px(), pal(['#4a2418', '#5a2e1c', '#6d3a22', '#824729', '#985632', '#b0693f']), fbm(7081, [[8, 0.5], [16, 0.5]], 1.6), 7082, 0.45), r = mulberry32(7083);
    // fallen leaves
    for (let i = 0; i < 9; i++) { const x = rnd(r, 16), y = rnd(r, 16), c = ['#d98a3c', '#c2602a', '#e9ab58'][i % 3]; p.set(x, y, c); p.set(x + 1, y, c); p.mul(x, y + 1, 0.7); }
    return p;
  });
  tile('hearth_soil', () => {
    const p = cinder(7085), r = mulberry32(7086), g = pal(['#5a2e1c', '#824729', '#b0693f']);
    for (let x = 0; x < 16; x++) { const n = 3 + rnd(r, 3); for (let y = 0; y < n; y++) p.set(x, y, g[y === 0 ? 2 : y === n - 1 ? 0 : 1]); }
    return p;
  });
  tile('hearthwood', () => {
    const p = barkPx(pal(['#1d1615', '#261d1b', '#312523', '#3d2f2b', '#4a3a34', '#594840']), 7091), r = mulberry32(7092);
    // heat showing between the plates of bark
    for (const x0 of [3, 9, 13]) { let x = x0; for (let y = rnd(r, 5); y < 16; y++) { if (r() < 0.24) x += r() < 0.5 ? 1 : -1; if (r() < 0.78) { p.set(x, y, r() < 0.45 ? '#ffb54a' : '#ee6a1e'); p.set(x + 1, y, '#7e2c12'); } } }
    return p;
  });
  tile('hearthwood_top', () => ringsPx(pal(['#1d1615', '#312523', '#4a3a34', '#594840']), pal(['#6a2a12', '#a8461a', '#dc6e24', '#f59a3c']), 7093));
  tile('hearth_vent', () => {
    const p = ringsPx(pal(['#62301f', '#8a5236', '#a0643f', '#b67a4e']), pal(['#3a1a10', '#6a2a12', '#8a3a18', '#a8461a']), 7094);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const d = Math.hypot(x - 7.5, y - 7.5); if (d < 5.6) p.set(x, y, d < 2.4 ? '#fff3c4' : d < 3.8 ? '#ffce62' : d < 4.9 ? '#ff8f2c' : '#c4441a'); }
    return p;
  });
  tile('hearth_crown', () => {
    const p = leavesPx(pal(['#3a1410', '#521c12', '#6e2814', '#8c3818', '#a84c1e', '#c4662a']), 7101, LEAF.star, 6, 6, 0.9, 5), r = mulberry32(7102);
    for (let i = 0; i < 5; i++) { const x = rnd(r, 16), y = rnd(r, 16); p.set(x, y, '#ffb648'); p.set(x + 1, y, '#e0702a'); }
    return p;
  });
  tile('embergrass', () => spritePx([
    '................', '................', '................', '................', '.......y........', '..y....o....y...', '..o....o...yo...', '...o...r...o....',
    '...o..or..o.....', '.y.r..o...o..y..', '.o..r.o..r..yo..', '..o.r.r..r..o...', '..r.r.r.r..o....', '...rrddrr.or....', '...drddrd.r.....', '....ddddddd.....',
  ], { y: '#ffd873', o: '#f08c34', r: '#b34a1e', d: '#5c2414' }));

  // --- the Bellows Wood: a skin with light behind it, stretched over clay ribs;
  // wood ringed like a windpipe
  const sac = (cols: string[], vein: string, k: number): P => {
    // (little that repeats: hundreds of these side by side must read as one skin)
    const g = pal(cols), f = fbm(7301, [[8, 0.45], [16, 0.55]], 1.1), r = mulberry32(7302), vc = hex(vein);
    const p = new Px().fill((x, y) => mixC(g[1], f(x, y) < 0.5 ? g[0] : g[2], Math.min(1, Math.abs(f(x, y) - 0.5) * 1.5)));
    // a few short veins that end inside the tile
    for (let i = 0; i < 4; i++) { let x = rnd(r, 16), y = rnd(r, 16); for (let j = 0, n = 4 + rnd(r, 4); j < n; j++) { p.set(x & 15, y & 15, mixC(p.get(x & 15, y & 15), vc, k * (1 - j / n * 0.6))); y++; if (r() < 0.4) x += r() < 0.5 ? 1 : -1; } }
    return p;
  };
  tile('breath_sac', () => sac(['#d96c22', '#ea8a32', '#f6a648'], '#b04a14', 0.42));
  tile('dry_sac', () => {
    const p = sac(['#b88d5c', '#ca9f6b', '#d9b17e'], '#80583a', 0.6), r = mulberry32(7303);
    // creases where it has folded on itself
    for (let i = 0; i < 2; i++) { let x = rnd(r, 16); const y0 = rnd(r, 8); for (let j = 0; j < 6; j++) { p.mul(x & 15, y0 + j, 0.84); p.mul((x + 1) & 15, y0 + j, 1.08); if (r() < 0.3) x += r() < 0.5 ? 1 : -1; } }
    return p;
  });
  const CLAY = ['#8f5538', '#ab6b45', '#c28356', '#d59c6c', '#e4b487', '#f1cca2'];
  tile('sac_rib', () => {
    const f = fbm(7311, [[4, 0.4, 3], [16, 0.6]], 1.4), g = pal(CLAY);
    return new Px().fill((x, y) => { const u = Math.abs(x - 6.5) / 8; return g[clampI(4 - u * u * 3.4 + (f(x, y) - 0.5) * 1.4, 6)]; });
  });
  // rings of pale clay with dark skin between them; dry, the rings have split
  const pipe = (seed: number, ring: string[], skin: string[], dry: boolean): P => {
    const a = pal(ring), b = pal(skin), f = fbm(seed, [[8, 0.5, 1], [16, 0.5]], 1.5), r = mulberry32(seed + 1), p = new Px();
    p.fill((x, y) => { const q = y % 8, k = (f(x, y) - 0.5) * 2; return q < 5 ? a[clampI([4.4, 3.8, 3, 2.2, 1][q] + k, 6)] : b[clampI([0, 1.4, 1.2][q - 5] + k, 3)]; });
    if (dry) for (let i = 0; i < 5; i++) { let x = rnd(r, 16); const y0 = (i & 1) * 8; for (let j = 0; j < 5; j++) { p.set(x, y0 + j, '#3a2820'); p.mul(x + 1, y0 + j, 1.12); if (r() < 0.4) x += r() < 0.5 ? 1 : -1; } }
    return p;
  };
  tile('breathwood', () => pipe(7321, CLAY, ['#4c241a', '#62301f', '#7c3f26'], false));
  tile('dry_breathwood', () => pipe(7321, ['#6d5341', '#7c614b', '#8b7058', '#9a8067', '#a99178', '#b8a28a'], ['#352722', '#43312a', '#523d33'], true));
  tile('breathwood_top', () => ringsPx(pal(['#62301f', '#a0643f', '#b67a4e', '#ca9262']), pal(['#7c3f26', '#a5552e', '#d07a3c', '#eba055']), 7324));
  tile('dry_breathwood_top', () => ringsPx(pal(['#43312a', '#7c614b', '#8b7058', '#9a8067']), pal(['#3a2820', '#5a4234', '#735746', '#8b6c57']), 7324));
  tile('dry_hearth_soil_top', () => {
    const v = voronoi(7331, 6, 1), g = pal(['#6a4630', '#77513a', '#855d43', '#946b4e', '#a3795a']), f = fbm(7332, [[8, 0.5], [16, 0.5]], 1.5), p = new Px();
    p.fill((x, y) => g[clampI(1 + (cellAt(v, x, y) % 3) * 0.6 + f(x, y) * 2.2, 5)]);
    // it has dried into plates: dark cracks, a lit edge below each
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (cellAt(v, x, y) !== cellAt(v, (x + 1) & 15, y) || cellAt(v, x, y) !== cellAt(v, x, (y + 1) & 15)) { p.set(x, y, '#2e1c15'); }
    return p;
  });
  tile('dry_hearth_soil', () => {
    const p = cinder(7085), r = mulberry32(7086), g = pal(['#5c3e2c', '#7b553d', '#977052']);
    for (let x = 0; x < 16; x++) { const n = 3 + rnd(r, 3); for (let y = 0; y < n; y++) p.set(x, y, g[y === 0 ? 2 : y === n - 1 ? 0 : 1]); if (r() < 0.2) for (let y = 0; y < n + 3; y++) p.set(x, y, '#2e1c15'); }
    return p;
  });
  tile('soot', () => {
    const p = rampFill(new Px(), pal(['#19140f', '#221b16', '#2b231d', '#352b24', '#41362e']), fbm(7341, [[4, 0.3], [8, 0.3], [16, 0.4]], 1.6), 7342, 0.4), r = mulberry32(7343);
    for (let i = 0; i < 3; i++) p.set(rnd(r, 16), rnd(r, 16), '#8a3f1c');
    return p;
  });
  tile('dry_embergrass', () => spritePx([
    '................', '................', '................', '................', '................', '................', '.....y..........', '...yo......yy...',
    '..o.......o..y..', '.....r...o......', '.y...r..o...y...', '.o..r...r..o....', '..r.r.r.r.o.....', '...rrddrr.r.....', '...drddrd.r.....', '....ddddddd.....',
  ], { y: '#c9a878', o: '#a5805a', r: '#7c5a40', d: '#4a3226' }));

  // --- the Updraught: fire under a skin that is cooler at the edges, and the same gone cold
  tile('fire_vein', () => {
    const f = fbm(7401, [[8, 0.6, 1], [16, 0.4]], 1.3), g = pal(['#cf480c', '#e86a14', '#f78e24', '#ffb444', '#ffdc88']);
    return new Px().fill((x, y) => { const q = Math.max(0, Math.min(3.99, f(x, y) * 4.4 - 0.3)), i = Math.floor(q); return mixC(g[i], g[i + 1], q - i); });
  });
  tile('cold_vein', () => {
    const p = rampFill(new Px(), pal(['#4a261c', '#5b2f22', '#6d3a29', '#804832']), fbm(7411, [[8, 0.5], [16, 0.5]], 1.4), 7412, 0.3), r = mulberry32(7413);
    // cracks in the crust, one or two with a last red in them
    for (let i = 0; i < 4; i++) { let x = rnd(r, 16), y = rnd(r, 16); for (let j = 0; j < 5; j++) { p.set(x & 15, y & 15, i === 0 && j < 3 ? '#b8431e' : '#2c1510'); y++; if (r() < 0.5) x += r() < 0.5 ? 1 : -1; } }
    return p;
  });

  // --- the Listening Flats: broad plates of dark glass with a cool sheen, and the same dull and cracked
  const plates = (cols: string[], seam: string, lit: string): P => {
    const g = pal(cols), f = fbm(7501, [[4, 0.55], [8, 0.3], [16, 0.15]], 1.2), sc = hex(seam), lc = hex(lit), p = new Px();
    p.fill((x, y) => { const q = Math.max(0, Math.min(2.99, f(x, y) * 3.2 - 0.1)), i = Math.floor(q); return mixC(g[i], g[Math.min(i + 1, g.length - 1)], q - i); });
    // (one seam a block, not all the way round: whole panes, not squares)
    for (let i = 0; i < 16; i++) { p.set(i, 15, mixC(p.get(i, 15), sc, 0.55)); if (i > 2 && i < 13) p.set(i, 0, mixC(p.get(i, 0), lc, 0.22)); p.set(15, i, mixC(p.get(15, i), sc, 0.38)); }
    return p;
  };
  tile('listening_glass', () => plates(['#3a2b60', '#45346f', '#503e7e', '#5c498d'], '#251a42', '#a08cd6'));
  tile('dull_listening_glass', () => plates(['#4a4155', '#544a5f', '#5e5469', '#695f74'], '#332c3c', '#8b8096'));
  tile('split_listening_glass', () => {
    const p = plates(['#453c50', '#4f4659', '#594f64', '#645a6f'], '#2c2534', '#7d7288'), v = voronoi(7508, 5, 1);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (cellAt(v, x, y) !== cellAt(v, (x + 1) & 15, y) || cellAt(v, x, y) !== cellAt(v, x, (y + 1) & 15)) { p.set(x, y, '#1d1724'); p.mul((x + 1) & 15, (y + 1) & 15, 1.2); }
    return p;
  });
  const lip = (cols: string[], edge: string): P => { const p = cinder(7505), g = pal(cols), r = mulberry32(7506); for (let x = 0; x < 16; x++) { const n = 5 + rnd(r, 3); for (let y = 0; y < n; y++) p.set(x, y, y === 0 ? edge : g[y === n - 1 ? 0 : 1 + (x >> 2) % 2]); } return p; };
  tile('listening_glass_side', () => lip(['#251a42', '#3a2b60', '#503e7e'], '#9d88d8'));
  tile('dull_listening_glass_side', () => lip(['#332c3c', '#4a4155', '#5e5469'], '#7d7288'));
  // the shell: laid down in thin layers, each a little paler at its rim
  const layers = (cols: string[], seed: number): P => { const g = pal(cols), f = fbm(seed, [[4, 0.4, 1], [16, 0.6, 3]], 1.4); return new Px().fill((x, y) => g[clampI([1.2, 0.6, 1.4, 2.3][y & 3] + (f(x, y) - 0.5) * 1.8, cols.length)]); };
  tile('ear_shell', () => layers(['#2a2048', '#352956', '#413466', '#4f4177'], 7511));
  tile('ear_shell_rib', () => layers(['#7a68a8', '#8d7cba', '#a294cb', '#b9addc'], 7512));
  tile('dull_ear_shell', () => layers(['#443c4d', '#4f4659', '#5a5165', '#665d71'], 7511));
  // the Keepsake Beds: fine silt, laid down a line at a time; dull, it has dried and split
  const silt = (cols: string[], seed: number, dry = false): P => {
    const g = pal(cols), f = fbm(seed, [[4, 0.35, 3], [8, 0.35, 1], [16, 0.3]], 1.3), r = mulberry32(seed + 1);
    const p = new Px().fill((x, y) => { const w = Math.sin((x / 16) * Math.PI * 2 + (y >> 2)) * 0.5; return g[clampI([1.6, 1.1, 0.7, 1.9][(y + Math.round(w)) & 3] + (f(x, y) - 0.5) * 2.4, g.length)]; });
    if (dry) for (let i = 0; i < 3; i++) { let x = rnd(r, 16); const y0 = rnd(r, 12); for (let j = 0; j < 5; j++) { p.mul(x & 15, (y0 + j) & 15, 0.66); p.mul((x + 1) & 15, (y0 + j) & 15, 1.1); if (r() < 0.45) x += r() < 0.5 ? 1 : -1; } }
    else for (let i = 0; i < 3; i++) p.set(rnd(r, 16), rnd(r, 16), g[g.length - 1]);
    return p;
  };
  tile('umber_bed', () => silt(['#6e361d', '#7c4024', '#8a4b2b', '#985733'], 7601));
  tile('amber_bed', () => silt(['#b87a34', '#c68940', '#d3984d', '#dfa85e'], 7602));
  tile('pale_bed', () => silt(['#d8b27a', '#e2bf8a', '#ebcc9b', '#f3d9ae'], 7603));
  tile('dull_umber_bed', () => silt(['#4a3a31', '#554338', '#604d40', '#6b574a'], 7601, true));
  tile('dull_amber_bed', () => silt(['#786450', '#836e59', '#8e7963', '#99846e'], 7602, true));
  tile('dull_pale_bed', () => silt(['#94836e', '#9f8e78', '#aa9983', '#b5a48e'], 7603, true));
  tile('lit_print', () => { const g = pal(['#c08a4a', '#c99654', '#d2a260', '#dbaf6e']), f = fbm(7611, [[8, 0.6], [16, 0.4]], 1.2); return new Px().fill((x, y) => { const q = Math.max(0, Math.min(2.99, f(x, y) * 3)), i = Math.floor(q); return mixC(g[i], g[i + 1], q - i); }); });
  tile('dull_print', () => rampFill(new Px(), pal(['#241a15', '#2d211b', '#372922']), fbm(7611, [[8, 0.6], [16, 0.4]], 1.3), 7612, 0.3));
  // (a slab that has come loose is paler than its wall, and split all over)
  tile('loose_slab', () => {
    const p = silt(['#a08a6c', '#ae9878', '#bca685', '#cab493'], 7613, true), v = voronoi(7614, 4, 1);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (cellAt(v, x, y) !== cellAt(v, (x + 1) & 15, y) || cellAt(v, x, y) !== cellAt(v, x, (y + 1) & 15)) p.mul(x, y, 0.62);
    return p;
  });
  tile('ear_line', () => { const g = pal(['#dcc4ae', '#e2ccb7', '#e8d4c0', '#eedccb']), f = fbm(7521, [[8, 0.6], [16, 0.4]], 1.2); return new Px().fill((x, y) => g[clampI(0.8 + f(x, y) * 2.6, 4)]); });
  tile('dull_ear_line', () => rampFill(new Px(), pal(['#312a38', '#3a3242', '#433b4c']), fbm(7521, [[8, 0.6], [16, 0.4]], 1.3), 7522, 0.3));
  // glass that has gone dumb: the same facets with the light gone out of them
  const dumb = (spark: boolean): P => {
    const g = pal(['#4d4558', '#5b5267', '#6a6176', '#7a7186', '#8c8498']), f = fbm(7531, [[4, 0.7, 1], [8, 0.3, 4]], 1.5), r = mulberry32(7532);
    const p = new Px().fill((x, y) => { const u = x < 6 ? x / 6 : x < 11 ? (x - 6) / 5 : (x - 11) / 5; return g[clampI((x < 6 ? 2.6 : x < 11 ? 1.9 : 1.2) + 0.8 * (1 - u) + (f(x, y) - 0.5) * 1.2, 5)]; });
    for (let y = 0; y < 16; y++) p.mul(15, y, 0.82);
    for (let c = 0; c < 2; c++) { let x = 2 + rnd(r, 11), y = rnd(r, 6); for (let j = 0; j < 7; j++) { p.set(x & 15, y, '#393242'); y++; if (r() < 0.5) x++; } }
    if (spark) for (const [x, y] of [[4, 6], [4, 7], [5, 8], [9, 4], [9, 5], [8, 10], [8, 11]]) p.set(x, y, '#d8ccf0');
    return p;
  };
  tile('dumb_glass', () => dumb(false));
  tile('hushed_glass', () => dumb(true));
  tile('dumb_glass_top', () => { const g = pal(['#4d4558', '#6a6176', '#7a7186']), v = voronoi(7535, 6, 1); return new Px().fill((x, y) => { const c = cellAt(v, x, y); return cellAt(v, (x + 1) & 15, y) !== c || cellAt(v, x, (y + 1) & 15) !== c ? g[0] : g[1 + c % 2]; }); });

  // --- the Seedbed
  const dryMoss = (split: boolean): P => {
    const g = pal(['#5b5a53', '#67665f', '#74726a', '#817f76', '#8d8b81']), f = fbm(7651, [[4, 0.3], [8, 0.3], [16, 0.4]], 1.6), r = mulberry32(7652);
    const p = new Px().fill((x, y) => g[clampI(f(x, y) * 5, 5)]);
    // (blades that have lain down and dried)
    for (let i = 0; i < 16; i++) { const x = rnd(r, 16), y = rnd(r, 16), d = r() < 0.5 ? 1 : -1, k = r() < 0.5 ? 1.16 : 0.84; for (let j = 0; j < 3; j++) p.mul((x + j * d) & 15, (y + (j >> 1)) & 15, k); }
    if (split) for (let c = 0; c < 2; c++) { let x = rnd(r, 16), y = 0; const go = c ? 1 : 0; for (let j = 0; j < 16; j++) { const X = go ? j : x & 15, Y = go ? x & 15 : y & 15; p.set(X, Y, '#1d1a18'); p.mul(go ? X : (X + 1) & 15, go ? (Y + 1) & 15 : Y, 0.55); y++; if (r() < 0.55) x += r() < 0.5 ? 1 : -1; } }
    return p;
  };
  tile('dry_glowmoss', () => dryMoss(false));
  tile('split_glowmoss', () => dryMoss(true));
  const womb = (cols: string[]): P => { const g = pal(cols), f = fbm(7661, [[4, 0.35, 4], [8, 0.4, 2], [16, 0.25]], 1.4); return new Px().fill((x, y) => g[clampI([1.7, 1.2, 0.5, 1.3][y & 3] + (f(x, y) - 0.5) * 2.2, g.length)]); };
  tile('womb_wall', () => womb(['#5a2a1c', '#6a3322', '#7b3e2a', '#8d4b33']));
  tile('dull_womb_wall', () => womb(['#4a4541', '#544f4a', '#5f5953', '#6a645d']));
  tile('womb_rib', () => womb(['#8a4a32', '#9c593e', '#ae694b', '#c07b5b']));
  tile('dull_womb_rib', () => womb(['#726a62', '#7d756c', '#898077', '#958c82']));
  // (a shell of scales laid over each other, warm from inside)
  // (a skin of plates grown over each other, warm from inside)
  const scales = (cols: string[], seed: number): P => { const g = pal(cols), f = fbm(seed, [[4, 0.45], [8, 0.35], [16, 0.2]], 1.4), v = voronoi(seed + 1, 3, 1); return new Px().fill((x, y) => { const c = cellAt(v, x, y), e = cellAt(v, (x + 1) & 15, y) !== c || cellAt(v, x, (y + 1) & 15) !== c; return g[clampI((e ? 0.2 : 1.7) + (f(x, y) - 0.5) * 2.2, g.length)]; }); };
  tile('egg_shell', () => scales(['#a9723e', '#b8834c', '#c5935b', '#d0a36c'], 7671));
  tile('dull_egg_shell', () => scales(['#69635b', '#756e66', '#817a71', '#8d867c'], 7671));
  tile('unborn', () => rampFill(new Px(), pal(['#4a1a12', '#581f15', '#672719', '#77301f']), fbm(7672, [[4, 0.4], [8, 0.4], [16, 0.2]], 1.4), 7673, 0.3));
  const strand = (cols: string[]): P => { const g = pal(cols), f = fbm(7681, [[4, 0.3], [16, 0.4, 2]], 1.3); return new Px().fill((x, y) => g[clampI([0.6, 1.5, 2.6, 1.6][(x + y) & 3] + (f(x, y) - 0.5) * 1.6, g.length)]); };
  tile('cord', () => strand(['#8a4630', '#a65a3c', '#c4744c', '#e0986a']));
  tile('dull_cord', () => strand(['#4a4340', '#56504c', '#635c57', '#706862']));
  tile('furrow', () => { const p = dryMoss(true); for (let y = 3; y < 13; y++) for (let x = 3; x < 13; x++) { const d = Math.hypot(x - 7.5, y - 7.5); if (d < 5) p.set(x, y, d < 2 ? '#3a1c10' : d < 3.6 ? '#7a3c1c' : '#d08a3e'); } return p; });
  tile('fern_stem', () => { const p = rampFill(new Px(), pal(['#15544f', '#1c6a62', '#268076', '#35988b']), fbm(7691, [[4, 0.4, 1], [16, 0.6, 4]], 1.4), 7692, 0.2); for (let y = 0; y < 16; y += 4) for (let x = 0; x < 16; x++) p.mul(x, y, 0.8); return p; });
  tile('seed_pod', () => spritePx([
    '......s.........', '......ss........', '.......s........', '......bbb.......', '....bbhhhbb.....', '...bhhwwwhhb....', '...bhwwwwwhb....', '..bhhwwLwwhhb...',
    '..bhhwLLLwhhb...', '..bhhwwLwwhhb...', '...bhhwwwhhb....', '...bbhhhhhbb....', '....bbhhhbb.....', '......bbb.......', '.....b.b.b......', '................',
  ], { s: '#a65a3c', b: '#8a4630', h: '#d08a4a', w: '#f3cf92', L: '#fff3d2' }));
  tile('dry_pod', () => spritePx([
    '................', '................', '................', '......s.........', '......ss........', '.......s........', '......bbb.......', '.....b...b......',
    '....b.....b.....', '....b.d...b.....', '....b..d..b.....', '....bb...bb.....', '.....bb.bb......', '....b.b.b.b.....', '................', '................',
  ], { s: '#5a534e', b: '#6a625c', d: '#403b37' }));
  tile('land_seed', () => spritePx([
    '................', '................', '................', '................', '................', '.......s........', '......bhb.......', '.....bhwhb......',
    '.....bwLwb......', '....bhwLwhb.....', '....bhwLwhb.....', '.....bwwwb......', '.....bbhbb......', '......bbb.......', '................', '................',
  ], { s: '#6fdcc4', b: '#8a4630', h: '#d08a4a', w: '#f3cf92', L: '#fff3d2' }));
  tile('sprout_1', () => spritePx([
    '................', '................', '................', '................', '................', '................', '................', '................',
    '......hh........', '.....h..h.......', '.....hL.h.......', '........m.......', '.......mm.......', '..mm...m..mm....', '...mmm.m.mm.....', '.....mmmmm......',
  ], { h: '#6fdcc4', m: '#22968a', L: '#fff3d2' }));
  tile('sprout_2', () => spritePx([
    '................', '................', '....hhhh........', '...hh..hh.......', '...h.LL.h.......', '...h.Lh.hh......', '...hh.h..m......', '....hhh..m......',
    '.........m......', '..hh....mm......', '.h..h...m..hh...', '.hL.m...m.h..h..', '....mm..m.m.Lh..', '.....mm.mmm.....', '......mmmm......', '.......mm.......',
  ], { h: '#6fdcc4', m: '#22968a', L: '#fff3d2' }));
  tile('sprout_3', () => spritePx([
    '..hhhhhh........', '.hhh..hhh.......', '.hh.LL..hh......', 'hh.LLLL..hh.....', 'hh.LLhh..hh.....', '.hh..hh..mh.....', '..hhhh...mm.....', '.........mm..hh.',
    '.hhh.....mm.h..h', 'h..hh....m..hL.h', 'h.L.mm...m.....m', 'hhL..m..mm....mm', '.....mm.mm..mmm.', '......mmmmmmm...', '.......mmm......', '......mmmm......',
  ], { h: '#6fdcc4', m: '#22968a', L: '#fff3d2' }));

  // --- glowmoss sea
  const MOSS = pal(['#0c4a4c', '#11605f', '#187a74', '#22968a', '#3ab8a4', '#6fdcc4']);
  tile('glowmoss_top', () => {
    const p = rampFill(new Px(), MOSS, fbm(7111, [[4, 0.25], [8, 0.45], [16, 0.3]], 1.9), 7112, 0.3), r = mulberry32(7113);
    for (let i = 0; i < 10; i++) p.set(rnd(r, 16), rnd(r, 16), i % 3 ? '#8ff0da' : '#dcfff4');
    return p;
  });
  tile('glowmoss', () => {
    const p = cinder(7115), r = mulberry32(7116);
    for (let x = 0; x < 16; x++) { const n = 3 + rnd(r, 4) + (x % 5 === 2 ? 4 : 0); for (let y = 0; y < n; y++) p.set(x, y, MOSS[y === 0 ? 4 : y === n - 1 ? 5 : 2 + rnd(r, 2)]); }
    return p;
  });
  tile('glowcap', () => spritePx([
    '................', '................', '................', '................', '................', '.....hhh........', '....hwLLh.......', '...hLLLLLm......',
    '...mmsssmm..hh..', '......s....hwLh.', '......s....mLLm.', '..hh..s.....s...', '.hwLm.s.....s...', '..sm..s....s....', '..s...ss...s....', '..s...ss..ss....',
  ], { h: '#c8fff0', w: '#ffffff', L: '#5fe6d0', m: '#1f9c94', s: '#7fb8ae' }));
  tile('lava_crust', () => {
    // broad plates of cooling rock, the lava showing in a few of the gaps
    const v = voronoi(7121, 4, 1), f = fbm(7122, [[4, 0.4], [8, 0.6]], 1.7);
    return new Px().fill((x, y) => {
      const c = cellAt(v, x, y), e1 = cellAt(v, (x + 1) & 15, y) !== c || cellAt(v, x, (y + 1) & 15) !== c, e2 = cellAt(v, (x + 15) & 15, y) !== c || cellAt(v, x, (y + 15) & 15) !== c, n = f(x, y);
      return hex(e1 ? (n > 0.5 ? '#f08a2c' : '#a84418') : e2 ? '#5c2a1e' : n < 0.35 ? '#2c2327' : n < 0.65 ? '#392d30' : '#473a3b');
    });
  });

  // --- bone valley
  const BONE = pal(['#9c8b72', '#b3a288', '#c8b89c', '#d9cbb0', '#e8dcc4', '#f5edda']);
  tile('giant_bone', () => {
    const p = rampFill(new Px(), BONE, fbm(7131, [[8, 0.6, 1], [16, 0.4, 4]], 1.7), 7132, 0.2), r = mulberry32(7133);
    for (let i = 0; i < 3; i++) { let x = rnd(r, 16); const y0 = rnd(r, 16); for (let j = 0; j < 6; j++) { p.set(x, y0 + j, '#85745c'); if (r() < 0.3) x++; } }
    return p;
  });
  tile('giant_bone_top', () => new Px().fill((x, y) => {
    const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5));
    return d > 6.6 ? BONE[4] : d > 5 ? BONE[2] : hex(((x * 7 + y * 5) % 11) < 4 ? '#6e5a48' : '#a08a70');
  }));
  tile('ash_soil', () => {
    const p = rampFill(new Px(), pal(['#6a5650', '#78625a', '#867066', '#947d72', '#a28b7e', '#b29b8d']), fbm(7141, [[4, 0.3, 8], [8, 0.3], [16, 0.4]], 1.5), 7142, 0.4), r = mulberry32(7143);
    for (let i = 0; i < 5; i++) { const x = rnd(r, 16), y = rnd(r, 16); p.set(x, y, '#e2d4bc'); p.mul(x, y + 1, 0.8); }
    return p;
  });

  // --- upflow cliffs: six-sided columns seen from the side and from above
  tile('column_rock', () => {
    const f = fbm(7151, [[8, 0.5, 1], [16, 0.5, 3]], 1.6), p = new Px();
    const g = pal(['#26242e', '#33313c', '#413e4b', '#504d5b', '#615d6d', '#757082']);
    p.fill((x, y) => { const u = x % 8; return u === 7 ? hex('#191720') : g[clampI(1 + (u < 2 ? 2.4 : u < 5 ? 1 : 0) + (f(x, y) - 0.5) * 2.4, 6)]; });
    for (const [x, y] of [[0, 5], [8, 12]]) for (let i = 0; i < 7; i++) { p.set(x + i, y, '#141318'); p.mul(x + i, y + 1, 1.22); }
    return p;
  });
  tile('column_rock_top', () => {
    const p = new Px().fill(() => '#1a1821'), g = pal(['#393643', '#46434f', '#54505e', '#625e6e']);
    for (const [cx, cy, n] of [[4, 4, 1], [12, 4, 3], [0, 12, 2], [8, 12, 0], [16, 12, 2]]) for (let y = -4; y < 4; y++) for (let x = -4; x < 4; x++) {
      if (Math.abs(x + 0.5) + Math.abs(y + 0.5) * 0.5 > 4.1 || cx + x < 0 || cx + x > 15) continue;
      p.set(cx + x, cy + y, g[(n + (y < -2 ? 1 : 0)) & 3]);
    }
    return p;
  });
  tile('forge_brick', () => {
    const p = coursesPx(pal(['#3d3436', '#483d3e', '#544746', '#60524f', '#6d5d58']), hex('#201a1d'), BRICK_BOND, 7161), r = mulberry32(7162);
    for (let i = 0; i < 5; i++) { const x = rnd(r, 16), y = [3, 7, 11, 15][rnd(r, 4)]; p.set(x, y, '#e8702a'); p.set(x + 1, y, '#8a3416'); }
    return p;
  });

  sprite('tide_glass', [
    '................', '..........hh....', '.........hwL....', '........hwLL....', '.......hwLLm....', '......hwLLMm....', '.....hwLLMMm....', '.....hLLLMm.....',
    '..h..LLLMMm.....', '.hwL.LLMMm......', '.hLLmLMMm.......', '.LLMmMMm........', '..LMMMm.........', '...mmm..........', '................', '................',
  ], { h: '#eafffa', w: '#ffffff', L: '#7fe8d8', M: '#37b8ac', m: '#1b7a7a' });
  tile('last_fire', () => spritePx([
    '................', '.......y........', '.......y........', '......yYy.......', '......yYy..y....', '...y..YOYy.y....', '...y.yYOOYyY....', '...YyYOROYYY....',
    '..yYYOORROYOy...', '..yYOORrROOYy...', '..yOORrrrROOy...', '..YOORrrrROOY...', '..rOROrrrORRr...', '.kkrkrRkRrkrkk..', '..kkckkkkckkk...', '................',
  ], { y: '#fff0b0', Y: '#ffc850', O: '#ff8a26', R: '#e2511a', r: '#a02c12', k: '#241815', c: '#4a322a' }));
  tile('banked_fire', () => new Px().fill((x, y) => {
    const n = tileNoise(8821, 4)(x, y), d = Math.hypot(x - 7.5, y - 7.5), crack = Math.abs(Math.sin(x * 0.7 + n * 5) + Math.cos(y * 0.6 - n * 4)) < 0.16 + Math.max(0, 5 - d) * 0.05;
    return crack && d < 7.4 ? (d < 3.4 ? '#ffc258' : d < 5.6 ? '#f2701e' : '#9a3212') : pal(['#5c534f', '#6d635e', '#7f746d', '#92867d'])[clampI((n * 0.5 + 0.5) * 4, 4)];
  }));
  tile('banked_fire_side', () => new Px().fill((x, y) => {
    const n = tileNoise(8822, 4)(x, y), crack = Math.abs(Math.sin(x * 0.8 + n * 5 + y * 0.3)) < 0.13 && y > 3;
    return crack ? (y > 10 ? '#f2701e' : '#b83c14') : pal(['#544b47', '#665c57', '#786d67', '#8a7e76'])[clampI((n * 0.5 + 0.5) * 4, 4)];
  }));
  // four coals about a flint, bound with a twist of straw, one corner alight
  sprite('kindling', [
    '................', '..........y.....', '.........yY.....', '........yYOy....', '.......kOYOk....', '.....kkcCOCkk...', '....kcCCffCCck..', '....kCCfFFfCCk..',
    '...sssssFFsssss.', '....SsSsSsSsSs..', '....kCCffffCCk..', '....kccCCCCcck..', '.....kkccccCk...', '.......kkkk.....', '................', '................',
  ], { k: '#1a1412', c: '#2c2522', C: '#443a36', f: '#7c7570', F: '#b0a89e', s: '#c69a4c', S: '#8a6428', y: '#ffe08a', Y: '#ffb038', O: '#ee6a1c' });
  sprite('molten_scale', [
    '................', '................', '......hhh.......', '....hhLLLLm.....', '...hLLOOLLLm....', '..hLLOYYOLLm....', '..hLOYYYYOLLm...', '..LLOYYYYOLLm...',
    '..LLLOYYOLLLm...', '..mLLLOOLLLmm...', '...mLLLLLLmm....', '....mmLLmmm.....', '......mmm.......', '................', '................', '................',
  ], { h: '#8a6a68', L: '#4e3a3e', m: '#2a1e24', O: '#e8641e', Y: '#ffc04a' });
  // the bow is the common one, cast in glass
  const GLASSY: Record<string, string> = { '36,27,16': '#0f3a3e', '138,98,50': '#2fa79d', '168,124,70': '#a8f6e8' };
  for (const f of ['', '_pulling_0', '_pulling_1', '_pulling_2']) items[`glass_bow${f}`] = (c) => {
    items[`bow${f}`](c);
    const p = c.getImageData(0, 0, 16, 16);
    for (let i = 0; i < p.data.length; i += 4) { const to = GLASSY[`${p.data[i]},${p.data[i + 1]},${p.data[i + 2]}`]; if (to) { const [r, g, b] = hex(to); p.data[i] = r; p.data[i + 1] = g; p.data[i + 2] = b; } }
    c.putImageData(p, 0, 0);
  };
  sprite('tide_clock', [
    '................', '.....gGGg.......', '....gGYYGg......', '......dd........', '....tTTTTt......', '...tTwLLLTt.....', '..tTwLLLLLTt....', '..tTLLLLLLTt....',
    '..tTRRLLRRTt....', '..tTOORROOTt....', '..tTOYOOYOTt....', '...tTOOOOTt.....', '....tTTTTt......', '...gGGGGGGg.....', '................', '................',
  ], { g: '#a87a26', G: '#e0ae42', Y: '#fff0a0', d: '#7a5418', t: '#1f7f7a', T: '#6fdccc', w: '#ffffff', L: '#1b2a34', R: '#ffb040', O: '#f0641c' });
  sprite('molten_cloak', [
    '................', '....gg...gg.....', '...gSSggSSSg....', '...SSsSSSsSS....', '..SSOSSSSOSSS...', '..SsSSsOSsSSs...', '..SSSOSSSOSSS...', '..SOsSSsSSsOS...',
    '..SSSSOSSOSSS...', '.SSsOSSsSSOsSS..', '.SOSSSSOSSSSOS..', '.SSSsOSSSOsSSS..', '.YOSSSSOSSSSOY..', '..YOOSSOSSOOY...', '....YYOOOYY.....', '................',
  ], { g: '#e0ae42', S: '#57404a', s: '#35262e', O: '#e8641e', Y: '#ffc04a' });
}
