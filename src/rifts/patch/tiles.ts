// What toy blocks look like: planed wood with a bevel, thinly painted; squared
// paper; ink; felt. Pictures only, so that better ones can take their place.

import { mulberry32 } from '../../engine/Noise';
import type { TexKit } from '../../engine/Textures';

type Ctx = CanvasRenderingContext2D;

export function registerPatchTextures(k: TexKit, tiles: Record<string, (c: Ctx, x: number, y: number) => void>): void {
  const { Px, pal, mixC, hex, clampI, fbm } = k;
  type P = InstanceType<typeof Px>;
  const tile = (name: string, make: () => P): void => { tiles[`toy_${name}`] = (c, x, y) => { c.clearRect(x, y, 16, 16); make().put(c, x, y); }; };
  const wash = (cols: string[], seed: number, oct: [number, number, number?][], contrast = 1.3): P => {
    const g = pal(cols), f = fbm(seed, oct, contrast), r = mulberry32(seed + 9);
    return new Px().fill((x, y) => { const v = f(x, y) * g.length + (r() - 0.5) * 0.2, i = clampI(v, g.length), j = clampI(v + 1, g.length); return mixC(g[i], g[j], Math.max(0, Math.min(1, v - i)) * 0.7); });
  };
  /** the edge of a block: light above and to the left, dark below */
  const bevel = (p: P, k = 1): P => {
    for (let i = 0; i < 16; i++) { p.mul(i, 0, 1 + 0.16 * k); p.mul(0, i, 1 + 0.08 * k); p.mul(i, 15, 1 - 0.34 * k); p.mul(15, i, 1 - 0.24 * k); }
    for (let i = 1; i < 15; i++) { p.mul(i, 1, 1 + 0.06 * k); p.mul(i, 14, 1 - 0.1 * k); }
    return p;
  };
  const paint = (name: string, cols: string[], seed: number): void => tile(name, () => {
    const p = wash(cols, seed, [[2, 0.7, 8], [8, 0.3]], 1.2), r = mulberry32(seed + 1);
    // the wood shows where hands have been
    for (let i = 0; i < 3; i++) { const x = 2 + ((r() * 12) | 0), y = 2 + ((r() * 12) | 0); p.set(x, y, mixC(p.get(x, y), hex('#e8c896'), 0.5)); if (r() < 0.6) p.set(x + 1, y, mixC(p.get(x + 1, y), hex('#e8c896'), 0.3)); }
    return bevel(p);
  });
  paint('red', ['#b93a2c', '#c6452f', '#cf4f36', '#d65a3e'], 9101);
  paint('blue', ['#2f6fa8', '#377cb6', '#4287c0', '#4f93c9'], 9111);
  paint('yellow', ['#d9a02c', '#e2ac38', '#ebb946', '#f1c454'], 9121);
  paint('green', ['#4c8f4a', '#579b52', '#64a75c', '#72b368'], 9131);
  paint('plum', ['#7a4a7e', '#86558a', '#926096', '#9e6ca1'], 9141);
  tile('blank', () => {
    const p = bevel(wash(['#d9cbb0', '#e0d3ba', '#e7dbc4', '#ece2cd'], 9151, [[2, 0.7, 8], [8, 0.3]], 1.2), 0.6);
    // the pencil it was marked with
    for (let i = 0; i < 16; i++) { p.set(i, 15, mixC(p.get(i, 15), hex('#7d756c'), 0.55)); p.set(15, i, mixC(p.get(15, i), hex('#7d756c'), 0.4)); }
    return p;
  });
  tile('paper', () => {
    const p = wash(['#f1ecdf', '#f4f0e4', '#f7f3e9', '#f9f6ee'], 9161, [[8, 0.5], [16, 0.5]], 1);
    for (let i = 0; i < 16; i++) for (const q of [0, 8]) { p.set(i, q, mixC(p.get(i, q), hex('#8fb6cf'), q ? 0.36 : 0.62)); p.set(q, i, mixC(p.get(q, i), hex('#8fb6cf'), q ? 0.36 : 0.62)); }
    return p;
  });
  tile('road', () => {
    const p = wash(['#191a20', '#20222a', '#282b35', '#313542'], 9171, [[2, 0.7, 8], [8, 0.3]], 1.4), r = mulberry32(9172);
    for (let i = 0; i < 5; i++) { const y = (r() * 16) | 0, x = (r() * 10) | 0; for (let j = 0; j < 4 + r() * 5; j++) p.set((x + j) & 15, y, '#474d5e'); }
    return p;
  });
  tile('table', () => {
    const p = wash(['#6f4426', '#7b4d2c', '#875733', '#94623c'], 9181, [[16, 0.6, 2], [8, 0.4, 2]], 1.4);
    for (let i = 0; i < 16; i++) { p.mul(i, 0, 0.78); p.mul(i, 8, 0.9); }
    return p;
  });
  tile('roof', () => new Px().fill((x, y) => { const v = y % 5, u = (x + (((y / 5) | 0) % 2) * 3) % 6; return v === 4 ? '#8c2f28' : u === 0 ? '#9c3a30' : v === 0 ? '#d8675a' : '#c04c40'; }));
  tile('window', () => new Px().fill((x, y) => (x < 2 || x > 13 || y < 2 || y > 13 ? (x === 15 || y === 15 ? '#a9997c' : '#e4d7be') : x === 7 || x === 8 || y === 7 || y === 8 ? '#c9b893' : mixC(hex('#ffcf6e'), hex('#fff0bd'), Math.max(0, 1 - Math.hypot(x - 7.5, y - 9) / 8)))));
  tile('lines', () => {
    const p = new Px(), r = mulberry32(9191);
    for (let i = 0; i < 16; i++) for (const [x, y] of [[i, 0], [i, 15], [0, i], [15, i]]) if (r() < 0.93) p.set(x, y, r() < 0.4 ? '#6d6a68' : '#85817c');
    for (let i = 2; i < 14; i++) if (r() < 0.5) p.set(i, i, '#a9a49c');
    return p;
  });
  tile('pencil', () => { const p = wash(['#e0a52e', '#e8b038', '#efbb44', '#f3c653'], 9201, [[16, 0.6, 1], [8, 0.4, 2]], 1.1); for (let i = 0; i < 16; i++) { p.mul(i, 5, 0.78); p.mul(i, 10, 0.82); p.mul(i, 6, 1.08); } return p; });
  tile('rubber', () => { const p = wash(['#d98f92', '#e19da0', '#e8abad', '#eebabb'], 9211, [[4, 0.6], [8, 0.4]], 1.2); return bevel(p, 0.4); });
  tile('felt', () => wash(['#5f9a52', '#6aa65b', '#76b266', '#84bd72'], 9221, [[8, 0.4], [16, 0.6]], 1.3));
  tile('felt_side', () => { const p = wash(['#d9cbb0', '#e0d3ba', '#e7dbc4', '#ece2cd'], 9151, [[2, 0.7, 8], [8, 0.3]], 1.2); for (let x = 0; x < 16; x++) { const d = 3 + ((x * 7) % 3); for (let y = 0; y < d; y++) p.set(x, y, y === d - 1 ? '#4f8a45' : '#6aa65b'); p.mul(x, 15, 0.7); } return p; });
  tile('last', () => { const p = bevel(wash(['#ffd77a', '#ffe08e', '#ffe9a6', '#fff2c2'], 9231, [[4, 0.6], [8, 0.4]], 1.2), 0.5); for (let i = 4; i < 12; i++) for (const [x, y] of [[i, 4], [i, 11], [4, i], [11, i]]) p.set(x, y, '#c98a2c'); return p; });
}
