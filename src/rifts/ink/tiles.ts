// The pigments of the painted scroll: azurite, malachite, ochre, cinnabar and
// gamboge, laid on thin over ink. (Uncoloured, the shader makes ink of them:
// what is dark here is dark there too.)

import { mulberry32 } from '../../engine/Noise';
import type { TexKit } from '../../engine/Textures';

type Ctx = CanvasRenderingContext2D;

export function registerInkTextures(k: TexKit, tiles: Record<string, (c: Ctx, x: number, y: number) => void>): void {
  const { Px, pal, mixC, hex, clampI, fbm } = k;
  type P = InstanceType<typeof Px>;
  const tile = (name: string, make: () => P): void => { tiles[`ink_${name}`] = (c, x, y) => { c.clearRect(x, y, 16, 16); make().put(c, x, y); }; };
  /** a soft wash over a few tones */
  const wash = (cols: string[], seed: number, oct: [number, number, number?][], contrast = 1.5, grain = 0.25): P => {
    const g = pal(cols), f = fbm(seed, oct, contrast), r = mulberry32(seed + 9);
    return new Px().fill((x, y) => { const v = f(x, y) * g.length + (r() - 0.5) * grain, i = clampI(v, g.length), j = clampI(v + 1, g.length); return mixC(g[i], g[j], Math.max(0, Math.min(1, v - i)) * 0.7); });
  };
  /** dabs of a dry brush, leaning */
  const dabs = (p: P, seed: number, n: number, len: number, c: string, a: number, lean = 0.5): P => {
    const r = mulberry32(seed);
    for (let i = 0; i < n; i++) {
      let x = r() * 16; const y = (r() * 16) | 0, l = len * (0.6 + r() * 0.8);
      for (let j = 0; j < l; j++) { const X = Math.floor(x) & 15, Y = (y + j) & 15; p.set(X, Y, mixC(p.get(X, Y), hex(c), a * (1 - j / l * 0.6))); x -= lean * r(); }
    }
    return p;
  };
  tile('chalk', () => {
    const p = wash(['#e9e6dc', '#efece2', '#f4f1e8', '#f8f6ee'], 8091, [[4, 0.5], [16, 0.5]], 1.2), r = mulberry32(8092);
    for (let i = 0; i < 16; i++) { p.mul(i, 0, 0.97); p.mul(i, 15, 0.94); p.mul(0, i, 0.97); p.mul(15, i, 0.95); }
    for (let i = 0; i < 26; i++) p.mul((r() * 16) | 0, (r() * 16) | 0, 0.97);
    return p;
  });
  tile('rock', () => dabs(dabs(wash(['#5a9aa6', '#66a5a8', '#74b0a6', '#86b9a2'], 8101, [[8, 0.5], [16, 0.5]], 1.2), 8102, 8, 5, '#2f5f74', 0.34), 8103, 5, 4, '#d6d2a8', 0.26));
  tile('rock_top', () => dabs(wash(['#3f9d84', '#55ae8e', '#6dbd97', '#8dcaa1'], 8111, [[4, 0.6], [8, 0.4]], 1.4), 8112, 9, 2, '#23705f', 0.35, 0.2));
  tile('earth', () => {
    const p = dabs(wash(['#b98a55', '#c69a63', '#d1a972', '#dcb985'], 8121, [[4, 0.7], [8, 0.3]], 1.4), 8122, 10, 3, '#8a5c34', 0.4), r = mulberry32(8123);
    for (let x = 0; x < 16; x++) { const d = 3 + ((r() * 3) | 0); for (let y = 0; y < d; y++) p.set(x, y, mixC(hex('#7fae5e'), hex(y > 1 ? '#5a8f4d' : '#a2c674'), r() * 0.6)); }
    return p;
  });
  tile('earth_top', () => dabs(wash(['#79a95a', '#8ab865', '#9cc673', '#aed084'], 8131, [[4, 0.6], [8, 0.4]], 1.4), 8132, 12, 2, '#578a48', 0.4, 0));
  tile('stone', () => {
    const p = wash(['#a9a698', '#b7b3a3', '#c4bfae', '#cfcab8'], 8141, [[4, 0.7], [8, 0.3]], 1.2);
    for (let i = 0; i < 16; i++) { p.mul(i, 7, 0.62); p.mul(i, 15, 0.62); p.mul(i, 0, 1.08); p.mul(i, 8, 1.08); }
    for (let i = 0; i < 7; i++) { p.mul(4, i, 0.66); p.mul(12, 8 + i, 0.66); }
    return p;
  });
  tile('slate', () => {
    const p = dabs(wash(['#3a3f52', '#444a60', '#50586e', '#5d667c'], 8151, [[2, 0.6], [8, 0.4]], 1.3), 8152, 6, 5, '#23273a', 0.5), r = mulberry32(8153);
    for (let i = 0; i < 5; i++) p.set((r() * 16) | 0, (r() * 16) | 0, '#c9a85a');
    return p;
  });
  tile('plank', () => {
    const p = dabs(wash(['#c08a4e', '#cc9859', '#d6a566', '#dfb276'], 8161, [[2, 0.6, 8], [16, 0.4, 4]], 1.3), 8162, 8, 2, '#8f5e30', 0.4, 2);
    for (let i = 0; i < 16; i++) for (const y of [3, 7, 11, 15]) p.mul(i, y, 0.6);
    for (const [x, y] of [[2, 1], [10, 5], [5, 9], [13, 13]]) p.set(x, y, '#6d4522');
    return p;
  });
  tile('post', () => { const p = wash(['#8e5e38', '#9b6b42', '#a8784c', '#b58758'], 8171, [[8, 0.7, 2], [16, 0.3, 4]], 1.4); for (let y = 0; y < 16; y++) { p.mul(0, y, 0.66); p.mul(15, y, 0.7); p.mul(5, y, 0.86); } return p; });
  tile('post_top', () => new Px().fill((x, y) => { const d = Math.hypot(x - 7.5, y - 7.5); return d % 3 < 1 ? '#8a5a34' : '#c08f5c'; }));
  tile('lacquer', () => { const p = wash(['#a8291c', '#b93221', '#c83d27', '#d44d33'], 8181, [[8, 0.6, 2], [4, 0.4]], 1.2); for (let y = 0; y < 16; y++) { p.mul(0, y, 0.68); p.mul(15, y, 0.72); p.mul(4, y, 1.1); } return p; });
  tile('tile', () => new Px().fill((x, y) => { const u = x % 4, v = (y + (x >> 2) * 2) % 8, g = ['#1f6f66', '#2f8d7c', '#4aa98f', '#2a7d70'][u]; return v === 7 ? '#154a46' : v === 0 ? mixC(hex(g), hex('#a8dcc0'), 0.45) : g; }));
  tile('jade', () => {
    const p = wash(['#4f9f8e', '#62b19d', '#7ac2ac', '#96d0bb'], 8191, [[2, 0.5], [4, 0.5]], 1.4), g = '#cfa24a';
    // a wave cut into it, gilded
    for (let x = 0; x < 16; x++) { const w = Math.round(2.4 * Math.sin((x / 16) * Math.PI * 4)); p.set(x, 8 + w, g); p.mul(x, 9 + w, 0.62); }
    for (let i = 0; i < 16; i++) { p.mul(i, 0, 1.15); p.mul(i, 15, 0.7); }
    return p;
  });
  tile('thick', () => {
    const p = dabs(wash(['#0b0c12', '#11131b', '#181b26', '#212636'], 8301, [[4, 0.5], [8, 0.5]], 1.5), 8302, 9, 6, '#2f3a55', 0.4, 0.2), r = mulberry32(8303);
    for (let i = 0; i < 5; i++) { const x = (r() * 14) | 0, y = (r() * 15) | 0; p.set(x, y, '#5b6d94'); p.set(x + 1, y, '#3a4766'); }
    return p;
  });
  tile('sheet', () => dabs(dabs(wash(['#ece3cc', '#efe7d2', '#f1ead7'], 8191, [[4, 0.5], [8, 0.5]], 0.8, 0.12), 8192, 3, 3, '#d9ceb2', 0.3, 1.4), 8193, 3, 2, '#fbf6e8', 0.4, -1));
  tile('paper', () => {
    const p = wash(['#e6dabf', '#ebe0c8', '#f0e7d2', '#f4eddb'], 8201, [[8, 0.5], [16, 0.5]], 1.1);
    for (let i = 0; i < 16; i++) { p.set(i, 0, '#8d6239'); p.set(0, i, '#8d6239'); p.set(i, 15, '#75502d'); p.set(15, i, '#75502d'); p.set(i, 8, '#a57a4c'); p.set(8, i, '#a57a4c'); }
    return p;
  });
  tile('lantern', () => new Px().fill((x, y) => { const e = Math.abs(x - 7.5) / 7.5; if (y < 2 || y > 13) return '#7c2415'; return mixC(hex(x % 4 === 0 ? '#e0582c' : '#ff9d45'), hex('#fff0b4'), Math.max(0, 1 - e * 1.3) * (1 - Math.abs(y - 8) / 11)); }));
  tile('lantern_top', () => new Px().fill((x, y) => { const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5)); return d > 6 ? '#8a2c1a' : d > 3 ? '#c9923e' : '#5e1c10'; }));
  tile('cloud', () => {
    const p = wash(['#cfe0e6', '#e0ebee', '#eff3f0', '#fbf8ee'], 8211, [[2, 0.5], [4, 0.5]], 1.5);
    return dabs(p, 8212, 5, 3, '#8fb9c9', 0.3, 2);
  });
  tile('vine', () => {
    const p = new Px(), r = mulberry32(8221);
    for (let y = 0; y < 16; y++) {
      const x = 7 + Math.round(2.2 * Math.sin(y / 16 * Math.PI * 2)); p.set(x, y, '#3f6f38'); p.set(x + 1, y, '#5b8f47');
      if (y % 4 === 1) { const s = y % 8 === 1 ? 1 : -1; for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) if (i + j < 5 && r() < 0.92) p.set((x + s * (i + 1) + 16) & 15, (y + j) & 15, ['#4f9a4e', '#6fb45c', '#93cc72'][(i + j) % 3]); }
    }
    return p;
  });
  tile('bamboo', () => {
    const p = wash(['#5f9f4c', '#74b058', '#8bc168', '#a4cf7c'], 8231, [[8, 0.8, 1], [16, 0.2, 4]], 1.5);
    for (let x = 0; x < 16; x++) { p.mul(x, 15, 0.52); p.set(x, 0, '#d8e4a4'); p.mul(x, 1, 0.8); }
    for (let y = 0; y < 16; y++) for (const x of [0, 5, 10, 15]) p.mul(x, y, 0.72);
    return p;
  });
  tile('bamboo_top', () => new Px().fill((x, y) => { const d = Math.hypot((x % 5) - 2, (y % 5) - 2); return d > 2.4 ? '#4c7f3e' : d > 1.4 ? '#c9d88e' : '#86a65c'; }));
  const leaves = (name: string, cols: string[], seed: number, holes: number): void => tile(name, () => {
    const p = wash(cols, seed, [[4, 0.4], [8, 0.6]], 1.8, 0.8), r = mulberry32(seed + 1);
    for (let i = 0; i < holes; i++) { const x = (r() * 16) | 0, y = (r() * 16) | 0; p.clear(x, y); if (r() < 0.5) p.clear(x + 1, y); }
    return p;
  });
  leaves('pine', ['#1f4f3c', '#2b6549', '#3a7c56', '#54966a'], 8241, 26);
  tile('plaster', () => dabs(wash(['#e9e2d2', '#eee8da', '#f3eee2', '#f7f3e9'], 8261, [[4, 0.5], [8, 0.5]], 1.1), 8262, 3, 5, '#c9bfa8', 0.3));
  // five pigments laid thin over what is there: its own lights and darks stay
  const PIGMENT = ['#2f73ab', '#3f9a72', '#c07a3c', '#c23a26', '#e2ae35'], OVER = ['plaster', 'stone', 'plank', 'tile', 'earth_top', 'earth'];
  OVER.forEach((under, s) => PIGMENT.forEach((c, i) => {
    tiles[`ink_wash_${s}_${i}`] = (ctx, x, y) => {
      tiles[`ink_${under}`](ctx, x, y);
      const d = ctx.getImageData(x, y, 16, 16), q = d.data, p = hex(c) as unknown as number[], r = mulberry32(8300 + s * 9 + i);
      let mid = 0;
      for (let k = 0; k < q.length; k += 4) mid += q[k] * 0.3 + q[k + 1] * 0.59 + q[k + 2] * 0.11;
      mid /= 256;
      for (let k = 0; k < q.length; k += 4) {
        const l = (q[k] * 0.3 + q[k + 1] * 0.59 + q[k + 2] * 0.11) / mid, w = 0.94 + r() * 0.1, dry = r() < 0.07 ? 0.45 : 0.86;
        if (s === 5 && (k >> 6) > 5) continue; // (earth: only its moss takes the colour)
        for (let j = 0; j < 3; j++) q[k + j] = Math.max(0, Math.min(255, (p[j] * Math.pow(l, 0.9) * w) * dry + q[k + j] * (1 - dry)));
      }
      ctx.putImageData(d, x, y);
    };
  }));
  leaves('blossom', ['#d9688a', '#e88aa4', '#f3adc0', '#fbd3dc', '#fff0f2'], 8251, 24);
}
