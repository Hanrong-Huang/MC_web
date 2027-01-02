// What the brush draws: the edges of the land, the line drawings that wait for
// colour, and everything that is only painted (bamboo, pines, reeds, falls).

import { G } from '../giant/blocks';
import { K } from './ids';
import { bx, LEN, LOW, sheet, TALL, wx, type Grow, type Piece } from './scroll';
import { Brush, ON, S } from './strokes';

const GREEN = 0x4f8f48, LEAF = 0x6da653, DEEP = 0x2f6f4e, RED = 0xb63320, PINK = 0xe77f9c, BROWN = 0x7a4d2c, BLUE = 0x3b7d9c, WATER = 0x3f8fb0, GOLD = 0xc9973f;
type Occ = (u: number, y: number) => boolean;

/** Strokes round a shape made of cells: long ones, a little past their ends. */
function outline(b: Brush, occ: Occ, u0: number, u1: number, y0: number, y1: number, w: number, under: boolean, z = 10.02, skip?: Occ): void {
  const r = b.rnd, wob = (k: number): number => (r() - 0.5) * k;
  const runs = (n0: number, n1: number, edge: (i: number) => boolean, draw: (a: number, c: number) => void): void => {
    for (let i = n0; i <= n1; i++) {
      if (!edge(i)) continue;
      let j = i; const most = 4 + (r() * 6 | 0);
      while (j < n1 && j - i < most && edge(j + 1)) j++;
      draw(i, j); i = j;
    }
  };
  for (let y = y0; y <= y1; y++) {
    runs(u0, u1, (u) => occ(u, y) && !occ(u, y + 1), (a, c) => b.line(bx(a) + 1.12, y + 0.98 + wob(0.1), bx(c) - 0.12, y + 0.98 + wob(0.1), w * (0.8 + r() * 0.6), { bend: wob(0.1), z }));
    if (under) runs(u0, u1, (u) => occ(u, y) && !occ(u, y - 1), (a, c) => b.line(bx(a) + 1.1, y + 0.04 + wob(0.06), bx(c) - 0.1, y + 0.04 + wob(0.06), w * 0.8, { bend: wob(0.08), z }));
  }
  for (let u = u0; u <= u1; u++) for (const s of [-1, 1]) {
    const x = s < 0 ? bx(u) + 1 : bx(u);
    runs(y0, y1, (y) => occ(u, y) && !occ(u + s, y) && !skip?.(u, y), (a, c) => b.line(x + wob(0.08), c + 1.05, x + wob(0.12), a - 0.05, w * (0.6 + r() * 0.5), { bend: wob(0.14), z }));
  }
}

/** The land: its edge, and the dry strokes that model the rock. */
export function drawLand(b: Brush): void {
  const s = sheet(), r = b.rnd, occ: Occ = (u, y) => s.at(u, y) !== 0 && s.at(u, y) !== G.PAPER;
  const thin = (u: number, y: number): number => s.thin[u + (y - LOW) * LEN];
  outline(b, occ, 0, LEN - 1, LOW, LOW + TALL - 1, 0.17, false, 10.02, (u, y) => thin(u, y) > 100);
  for (let y = LOW + 1; y < LOW + TALL - 1; y++) for (let u = 1; u < LEN - 1; u++) {
    if (s.at(u, y) !== K.ROCK || !occ(u, y + 1) || r() > 0.3 || thin(u, y) > 130) continue;
    const x = bx(u) + r(), l = 0.6 + r() * 1.5, lean = 0.25 + r() * 0.5;
    b.line(x, y + r(), x - lean * l, y + r() - l, 0.07 + r() * 0.1, { bend: 0.12 + r() * 0.12, dark: 0.34 + r() * 0.3 });
  }
  // a few blades of grass along the edge of the earth
  for (let u = 0; u < LEN; u++) for (let y = LOW; y < LOW + TALL - 1; y++) if (s.at(u, y) === K.EARTH && !occ(u, y + 1) && r() < 0.34) {
    const x = bx(u) + r(), n = 2 + (r() * 3 | 0);
    for (let i = 0; i < n; i++) { const h = 0.22 + r() * 0.34, d = (r() - 0.5) * 0.5; b.line(x + i * 0.09, y + 0.95, x + i * 0.09 + d, y + 1 + h, 0.055, { kind: S.LEAF, pigment: GREEN, bend: d * 0.2 }); }
  }
}

// --- the drawings that wait -----------------------------------------------------------------------

export function drawPieces(b: Brush): void {
  for (const p of sheet().pieces) {
    if (p.kind === 'raft') continue; // (it moves: see scene.ts)
    b.group = p.id; b.on = p.kind === 'paper' || p.kind === 'ink' ? ON.YES : ON.LINE;
    drawPiece(b, p);
  }
  b.group = -1; b.on = ON.YES;
}

function drawPiece(b: Brush, p: Piece): void {
  const r = b.rnd, cells = new Set<number>(), xr = bx(p.u0) + 1, xl = bx(p.u1);
  for (let i = 0; i < p.cells.length; i += 3) cells.add(p.cells[i] * 1000 + p.cells[i + 1]);
  const occ: Occ = (u, y) => cells.has(u * 1000 + y), mid = p.cells[2];
  switch (p.kind) {
    case 'solid': {
      outline(b, occ, p.u0 - 1, p.u1 + 1, p.y0 - 1, p.y1 + 1, 0.17, true);
      for (let i = 0; i < p.cells.length; i += 3) {
        const x = bx(p.cells[i]), y = p.cells[i + 1];
        b.line(x + 1.05, y + 0.55, x - 0.05, y + 0.45, 0.95, { kind: S.WET, dark: 0.16, z: 9.98 });
        if (mid === K.PLANK) { b.line(x + 0.5, y + 0.9, x + 0.45, y + 0.1, 0.06, { dark: 0.6 }); b.line(x + 1, y + 0.5, x, y + 0.45, 0.05, { dark: 0.45 }); } else if (mid === K.BAMBOO) { b.line(x + 0.08, y + 0.92, x + 0.08, y + 0.08, 0.1, { dark: 0.7 }); b.line(x + 1, y + 0.62, x + 0.1, y + 0.62, 0.05, { dark: 0.45 }); } else if (r() < 0.7) b.line(x + r(), y + 0.8, x + r() * 0.6, y + 0.2, 0.08, { dark: 0.45, bend: 0.1 });
      }
      if (p.name === 'bridge') for (let u = p.u0; u <= p.u1; u += 2) { b.line(bx(u) + 0.5, p.y1 + 1, bx(u) + 0.5, p.y1 + 2, 0.12, { pigment: RED, z: 7.2 }); if (u + 2 <= p.u1) b.line(bx(u) + 0.6, p.y1 + 1.9, bx(u) - 1.6, p.y1 + 1.9, 0.1, { pigment: RED, z: 7.2, bend: 0.1 }); }
      if (mid === K.BAMBOO) for (const s of [0.2, 0.8]) { const x = xr + (xl - xr) * s; b.line(x, p.y0, x + 0.3, p.y0 - 7, 0.24, { bend: 0.3, pigment: GREEN, dark: 0.75, z: 8.4 }); for (let k = 0; k < 3; k++) b.line(x + 0.1, p.y0 - 1 - k * 1.7, x + (r() - 0.5) * 2.6, p.y0 - 2 - k * 1.7, 0.2, { kind: S.LEAF, pigment: LEAF, z: 8.5 }); }
      break;
    }
    case 'cloud': {
      // scallops along the top and bottom, and curls inside
      const y1 = p.y1 + 1, y0 = p.y0, n = Math.max(2, Math.round((xr - xl) / 1.5)), w = (xr - xl) / n;
      for (let i = 0; i < n; i++) { const a = xr - i * w; b.line(a + 0.1, y1 - 0.12, a - w - 0.1, y1 - 0.12, 0.15, { bend: 0.24 }); }
      for (let i = 0; i < n - 1; i++) { const a = xr - (i + 0.5) * w; b.line(a, y0 + 0.2, a - w, y0 + 0.2, 0.13, { bend: -0.34 }); }
      b.line(xr, y1 - 0.1, xr - 0.6, y0 + 0.4, 0.13, { bend: -0.35 }); b.line(xl, y1 - 0.1, xl + 0.6, y0 + 0.4, 0.13, { bend: 0.35 });
      for (let i = 0; i < n; i += 1) { const x = xr - (i + 0.5) * w, y = y1 - 0.75 - r() * 0.4; curl(b, x, y, 0.36 + r() * 0.12, r() < 0.5 ? 1 : -1, 10.03, 0.6); }
      break;
    }
    case 'vine': {
      for (let y = p.y0; y <= p.y1; y += 2) { const s = (y >> 1) % 2 ? 0.4 : -0.4, x = xl + 0.5; b.line(x, y, x, Math.min(p.y1 + 1, y + 2.05), 0.13, { bend: s, pigment: DEEP, z: 9.4 }); for (const q of [-1, 1]) b.line(x + s * 0.4, y + 1 + q * 0.4, x + q * 0.75, y + 0.7 + q * 0.3, 0.26, { kind: S.LEAF, pigment: LEAF, z: 9.4 }); }
      break;
    }
    case 'flow': {
      for (let i = 0; i < 6; i++) { const x = xl + 0.1 + (xr - xl - 0.2) * (i / 5); for (let y = p.y0; y < p.y1; y += 4) b.line(x, y, x + (r() - 0.5) * 0.2, Math.min(p.y1 + 0.2, y + 4.3), i === 0 || i === 5 ? 0.16 : 0.11, { bend: (r() - 0.5) * 0.5, kind: i === 0 || i === 5 ? S.LINE : S.RUN, pigment: WATER, z: 9.6 }); }
      for (const q of [0, 1]) curl(b, xl + (xr - xl) * (q ? 0.95 : 0.05), p.y1 + 0.1, 0.5, q ? 1 : -1, 9.7, 0.9, WATER);
      for (let i = 0; i < 3; i++) b.line(xr + 0.6, p.y0 + 0.1 + i * 0.12, xl - 0.6, p.y0 + 0.1 + i * 0.12, 0.09, { bend: 0.14, pigment: WATER, z: 9.8 });
      break;
    }
    case 'ink': {
      outline(b, occ, p.u0 - 1, p.u1 + 1, p.y0 - 1, p.y1 + 1, 0.2, true);
      // runs of it down the front
      for (let u = p.u0; u <= p.u1; u++) for (let y = p.y1 + 1; y > p.y0; y -= 2.4) { const x = bx(u) + 0.2 + r() * 0.6; b.line(x, y, x + (r() - 0.5) * 0.2, Math.max(p.y0, y - 1.2 - r() * 1.4), 0.13, { dark: 0.7, bend: (r() - 0.5) * 0.2 }); }
      break;
    }
    case 'paper': {
      const x = xl + 0.5;
      b.line(xr, p.y1 + 1, xr, p.y0, 0.14, { pigment: BROWN }); b.line(xl, p.y1 + 1, xl, p.y0, 0.14, { pigment: BROWN }); b.line(x, p.y1 + 1, x, p.y0, 0.07, { pigment: BROWN });
      for (let y = p.y0; y <= p.y1 + 1; y++) b.line(xr, y, xl, y, 0.07, { pigment: BROWN });
      break;
    }
    case 'lamp': {
      const x = xl + 0.5, y = p.y0, z = 8.08;
      b.line(x, y + 3.4, x, y + 1, 0.06, { dark: 0.8, z });
      b.line(x + 0.3, y + 1, x + 0.3, y, 0.14, { bend: -0.26, pigment: RED, z }); b.line(x - 0.3, y + 1, x - 0.3, y, 0.14, { bend: 0.26, pigment: RED, z });
      for (const k of [0, 1]) b.line(x + 0.36, y + k, x - 0.36, y + k, 0.12, { pigment: BROWN, z }); b.line(x, y, x, y - 0.7, 0.09, { pigment: RED, z });
      break;
    }
    case 'spring': {
      const y = p.y1 + 1, x = (xl + xr) / 2;
      // a stalk bent right over, its tip under your feet
      b.line(xr + 1.4, y - 5, xl - 0.2, y - 0.06, 0.28, { bend: 0.9, pigment: GREEN, z: 9.9 }); b.line(xr + 0.2, y - 0.02, xl - 0.3, y - 0.12, 0.22, { bend: 0.08, pigment: GREEN });
      for (let k = 0; k < 4; k++) b.line(x + 0.6 - k * 0.5, y - 0.1, x - 0.1 - k * 0.55, y - 0.95 - (k % 2) * 0.3, 0.24, { kind: S.LEAF, pigment: LEAF });
      for (const q of [0.35, 0.8, 1.25]) b.line(x + 0.55, y + q + 0.1, x, y + q + 0.45, 0.09, { dark: 0.55 }).line(x, y + q + 0.45, x - 0.55, y + q + 0.1, 0.09, { dark: 0.55 }); // which way it throws
      break;
    }
    case 'peach': {
      const x = bx(p.u0 + 1) + 0.5, y = p.y0, z = 7.6;
      b.line(x, y, x - 0.3, y + 2.3, 0.34, { bend: 0.25, pigment: BROWN, z }); b.line(x - 0.3, y + 2, x + 1.3, y + 3.5, 0.2, { bend: -0.2, pigment: BROWN, z }); b.line(x - 0.3, y + 2.2, x - 1.5, y + 3.7, 0.2, { bend: 0.25, pigment: BROWN, z }); b.line(x - 0.3, y + 2.2, x, y + 4.3, 0.16, { bend: 0.1, pigment: BROWN, z });
      for (let i = 0; i < 26; i++) { const a = r() * 6.28, q = Math.sqrt(r()) * 1.9, cx = x - 0.1 + Math.cos(a) * q, cy = y + 3.6 + Math.sin(a) * q * 0.62; blossom(b, cx, cy, z + 0.1 + r() * 0.3, 0.2 + r() * 0.12); }
      break;
    }
  }
}

/** a spiral of three arcs */
function curl(b: Brush, x: number, y: number, s: number, d: number, z: number, dark: number, pigment?: number): void {
  const o = { z, dark, pigment };
  b.line(x + d * s, y - s * 0.3, x - d * s * 0.6, y + s * 0.5, s * 0.3, { ...o, bend: d * s * 0.55 }).line(x - d * s * 0.6, y + s * 0.5, x + d * s * 0.2, y - s * 0.5, s * 0.26, { ...o, bend: d * s * 0.5 }).line(x + d * s * 0.2, y - s * 0.5, x + d * s * 0.1, y + s * 0.1, s * 0.2, { ...o, bend: d * s * 0.3 });
}
function blossom(b: Brush, x: number, y: number, z: number, s: number): void {
  const a = b.rnd() * 6.28;
  for (let i = 0; i < 3; i++) { const t = a + i * 2.09; b.line(x, y, x + Math.cos(t) * s, y + Math.sin(t) * s, s * 0.85, { kind: S.LEAF, pigment: PINK, z, dark: 0.55 }); }
}

// --- what is only painted ------------------------------------------------------------------------------

/** one of them alone, where somebody wants it (x and y in that picture's own measure) */
export const drawOne = (b: Brush, kind: Grow['kind'], x: number, y: number, z: number, s: number): void => GROW[kind](b, x, y, z, s, { kind, u: 0, y, z, s, n: 7 });
export function drawGrows(b: Brush): void { for (const g of sheet().grows) GROW[g.kind](b, wx(g.u), g.y - (g.z < 6.9 && !AIRY.has(g.kind) ? 0.1 + (6.9 - g.z) * 0.15 : 0), g.z, g.s, g); }

const AIRY = new Set(['curl', 'arrow', 'fall', 'boat', 'lotus']);
type Paint = (b: Brush, x: number, y: number, z: number, s: number, g: Grow) => void;
const GROW: Record<Grow['kind'], Paint> = {
  bamboo(b, x, y, z, s) {
    const r = b.rnd;
    for (let k = 0; k < 3; k++) {
      const X = x + (k - 1) * 1.5 * s + (r() - 0.5), Z = z - k * 0.35, h = (9 + r() * 7) * s, seg = 1.5 * s, lean = (r() - 0.5) * 0.14, dark = 0.86 - k * 0.12;
      for (let q = 0; q * seg < h; q++) { const a = q * seg, c = a + seg - 0.12; b.line(X + lean * a, y + a, X + lean * c, y + c, 0.27 * s * (1 - 0.35 * a / h), { z: Z, dark, pigment: GREEN, bend: (r() - 0.5) * 0.05 }); }
      for (let q = 0; q < 8; q++) {
        const a = h * (0.42 + 0.58 * r()), d = r() < 0.5 ? -1 : 1, ex = X + lean * a + d * (0.5 + r()) * s, ey = y + a + 0.3;
        b.line(X + lean * a, y + a, ex, ey, 0.06, { z: Z, dark: dark * 0.8, bend: 0.1 * d });
        for (let i = 0; i < 3; i++) { const t = -0.6 - r() * 1.1, l = (0.8 + r() * 0.8) * s; b.line(ex, ey, ex + d * Math.cos(t) * l, ey + Math.sin(t) * l, 0.21 * s, { kind: S.LEAF, z: Z + 0.05, dark, pigment: LEAF, bend: 0.08 * d }); }
      }
    }
  },
  pine(b, x, y, z, s) {
    const r = b.rnd, d = r() < 0.5 ? -1 : 1, top = [x + d * 1.5 * s, y + 5.4 * s];
    b.line(x, y - 0.1, x - d * 0.4 * s, y + 2.6 * s, 0.5 * s, { z, bend: 0.3 * d, pigment: BROWN }); b.line(x - d * 0.4 * s, y + 2.4 * s, top[0], top[1], 0.34 * s, { z, bend: 0.5 * d, pigment: BROWN });
    for (const [dx, dy, l] of [[-0.4, 2.6, -2.4], [0.2, 3.5, 2.6], [0.7, 4.3, -1.8], [1.4, 5.3, 1.6], [1.3, 5.5, -1.2]]) {
      const ax = x + d * dx * s, ay = y + dy * s, ex = ax + d * l * s, ey = ay + 0.45 * s;
      b.line(ax, ay, ex, ey, 0.16 * s, { z, bend: 0.2, pigment: BROWN });
      // flat tiers of needles, fans of short strokes
      for (let i = 0; i < 9; i++) { const t = 0.25 + 0.85 * i / 8, cx = ax + (ex - ax) * t, cy = ay + (ey - ay) * t + 0.1; for (let q = -1; q <= 1; q++) b.line(cx, cy, cx + (q * 0.34 + (r() - 0.5) * 0.2) * s, cy + (0.42 + r() * 0.16 - Math.abs(q) * 0.12) * s, 0.13 * s, { kind: S.LEAF, z: z + 0.1, dark: 0.8, pigment: DEEP }); }
    }
  },
  plum(b, x, y, z, s) {
    const r = b.rnd; let ax = x, ay = y, a = 1.9;
    for (let i = 0; i < 5; i++) { const l = 1.5 * s, ex = ax + Math.cos(a) * l, ey = ay + Math.sin(a) * l; b.line(ax, ay, ex, ey, (0.4 - i * 0.06) * s, { z, bend: (r() - 0.5) * 0.4, pigment: BROWN }); if (i > 0) { const t = a + (i % 2 ? -1 : 1) * 0.9, fx = ex + Math.cos(t) * 1.7 * s, fy = ey + Math.sin(t) * 1.7 * s; b.line(ex, ey, fx, fy, 0.13 * s, { z, bend: 0.15, pigment: BROWN }); for (let k = 0; k < 4; k++) blossom(b, ex + (fx - ex) * (0.3 + k * 0.23), ey + (fy - ey) * (0.3 + k * 0.23) + 0.1, z + 0.1, 0.26); } ax = ex; ay = ey; a += (i % 2 ? 0.7 : -0.75); }
  },
  willow(b, x, y, z, s) {
    const r = b.rnd;
    b.line(x, y, x + 0.4 * s, y + 3.4 * s, 0.6 * s, { z, bend: 0.35, pigment: BROWN }); for (const [ex, ey, w, q] of [[-2.2, 5, 0.26, 0.7], [-0.9, 5.9, 0.2, 0.3], [1.4, 5.8, 0.2, -0.3], [2.7, 4.8, 0.24, -0.7]]) b.line(x + 0.35 * s, y + 3.1 * s, x + ex * s, y + ey * s, w * s, { z, bend: q * s, pigment: BROWN });
    for (let i = 0; i < 44; i++) { const X = x + (r() * 6.4 - 3.2) * s, q = (X - x) / s, Y = y + (6.1 - q * q * 0.13 - r() * 0.5) * s, l = (1.2 + r() * 2.8) * s; b.line(X, Y, X + (r() - 0.5) * 0.5, Y - l, 0.09, { z: z + 0.1, bend: 0.12, pigment: LEAF, dark: 0.65 }); for (let k = 1; k < 4; k++) b.line(X, Y - l * k / 4, X + 0.26 * (k % 2 ? 1 : -1), Y - l * k / 4 - 0.4, 0.11, { kind: S.LEAF, z: z + 0.1, pigment: LEAF }); }
  },
  reed(b, x, y, z, s) {
    const r = b.rnd;
    for (let i = 0; i < 9; i++) { const X = x + (r() - 0.5) * 1.8, h = (1.2 + r() * 1.8) * s, d = (r() - 0.4) * 1.2; b.line(X, y - 0.2, X + d, y + h, 0.11, { kind: S.LEAF, z, bend: d * 0.25, pigment: GREEN }); if (i % 3 === 0) b.line(X + d * 0.8, y + h * 0.95, X + d * 1.3, y + h * 1.12, 0.2, { kind: S.LEAF, z, pigment: BROWN }); }
  },
  grass(b, x, y, z, s) { const r = b.rnd; for (let i = 0; i < 6; i++) { const d = (r() - 0.5) * 1.1; b.line(x + d * 0.4, y - 0.1, x + d * 1.3, y + (0.4 + r() * 0.4) * s, 0.09, { kind: S.LEAF, z: z + 0.5, bend: d * 0.15, pigment: GREEN }); } },
  rock(b, x, y, z, s) { b.line(x + 1.6 * s, y, x - 1.4 * s, y, 0.22, { z, bend: 1.7 * s }).line(x + 0.6 * s, y + 1 * s, x - 0.2 * s, y + 0.2, 0.12, { z, bend: 0.2, dark: 0.5 }).line(x + 0.1, y + 1.2 * s, x - 0.7 * s, y + 0.4, 0.1, { z, bend: 0.2, dark: 0.45 }); },
  lotus(b, x, y, z, s) {
    const r = b.rnd;
    for (let i = 0; i < 3; i++) { const X = x + (i - 1) * 1.5 * s, Y = y - 0.2 + r() * 0.4; b.line(X + 0.8 * s, Y, X - 0.8 * s, Y, 0.09, { z, bend: 0.22, pigment: GREEN }).line(X - 0.8 * s, Y, X + 0.8 * s, Y, 0.09, { z, bend: 0.2, pigment: GREEN }).line(X + 0.5 * s, Y, X - 0.5 * s, Y, 0.3 * s, { z, kind: S.WET, pigment: LEAF, dark: 0.35 }); }
    for (const q of [-1, 0, 1]) b.line(x, y + 0.2, x + q * 0.35, y + 0.95 - Math.abs(q) * 0.15, 0.3, { kind: S.LEAF, z: z + 0.1, pigment: PINK, dark: 0.7, bend: q * 0.08 });
  },
  boat(b, x, y, z, s) { b.line(x + 3 * s, y + 0.8 * s, x - 3 * s, y + 0.7 * s, 0.24, { z, bend: -0.8 * s }).line(x + 1.6 * s, y + 0.6, x - 1.6 * s, y + 0.6, 0.14, { z, bend: 1.4 * s }).line(x - 2.2 * s, y + 0.6 * s, x - 2 * s, y + 2.4 * s, 0.2, { z }).line(x - 2.5 * s, y + 2.5 * s, x - 1.5 * s, y + 2.5 * s, 0.16, { z, bend: 0.4 }); },
  arch(b, x, y, z, s, g) { const n = Math.min(24, g.n || s); void n; b.line(x + 1, y - 1.2, x - s + 1, y - 1.2, 0.2, { z, bend: -s * 0.16, dark: 0.7 }); b.line(x + 1, y - 0.6, x - s + 1, y - 0.6, 0.12, { z, bend: -s * 0.16, dark: 0.5 }); },
  pavilion(b, x, y, z, s) {
    const o = { z }, red = { z, pigment: RED }, green = { z, pigment: DEEP };
    for (const q of [-2.6, -0.9, 0.9, 2.6]) b.line(x + q * s, y + 0.4, x + q * s, y + 3.6 * s, 0.26 * s, red);
    b.line(x - 3.4 * s, y + 0.25, x + 3.4 * s, y + 0.25, 0.3, o).line(x - 3 * s, y + 1.1 * s, x + 3 * s, y + 1.1 * s, 0.12, red);
    // two roofs with their corners up
    for (const [w, h, d] of [[4.4, 3.6, 1.3], [2.8, 5.2, 1.2]]) {
      b.line(x - w * s, y + (h + 0.35) * s, x + w * s, y + (h + 0.35) * s, 0.26 * s, { ...green, bend: -0.5 * s });
      b.line(x - w * s, y + (h + 0.4) * s, x - w * 0.32 * s, y + (h + d + 0.2) * s, 0.2 * s, { ...green, bend: -0.35 * s }); b.line(x + w * s, y + (h + 0.4) * s, x + w * 0.32 * s, y + (h + d + 0.2) * s, 0.2 * s, { ...green, bend: 0.35 * s });
      b.line(x - w * 0.34 * s, y + (h + d + 0.2) * s, x + w * 0.34 * s, y + (h + d + 0.2) * s, 0.24 * s, green);
      for (let i = -3; i <= 3; i++) b.line(x + i * w * 0.1 * s, y + (h + d) * s, x + i * w * 0.24 * s, y + (h + 0.05) * s, 0.09, { z, pigment: DEEP, dark: 0.6 });
    }
    b.line(x, y + 6.6 * s, x, y + 7.4 * s, 0.24 * s, { z, pigment: GOLD, kind: S.LEAF });
  },
  fall(b, x, y, z, s) {
    const r = b.rnd, W = 13;
    // three broad washes of water with paper between them, and the threads in them
    for (const [q, w] of [[-3.6, 4.4], [0.4, 3.2], [4.2, 4.6]]) for (let h = 0; h < s; h += 9) b.line(x + q + r() - 0.5, y - h + 2, x + q + r() - 0.5, Math.max(y - s, y - h - 13), w, { z: z - 0.4, kind: S.WET, dark: 0.3, pigment: 0x79b4c8, bend: (r() - 0.5) * 0.6 });
    for (let i = 0; i < 64; i++) { const X = x + (r() - 0.5) * W; for (let h = r() * 6; h < s; h += 6 + r() * 8) { const l = 5 + r() * 8; b.line(X + (r() - 0.5) * 0.5, y - h, X, Math.max(y - s, y - h - l), 0.07 + r() * 0.1, { z: z + r() * 1.5, kind: i % 3 ? S.RUN : S.LINE, dark: i % 3 ? 0.8 : 0.42, pigment: WATER, bend: (r() - 0.5) * 0.4 }); } }
    // where it breaks: foam in curls
    for (let i = 0; i < 9; i++) curl(b, x - W / 2 + i * 1.6, y - s + 0.5 + r() * 0.9, 0.6 + r() * 0.4, r() < 0.5 ? 1 : -1, z + 2.6, 0.6, BLUE);
    for (let i = 0; i < 14; i++) b.line(x + 8 - i, y - s + r() * 0.9, x + 6 - i, y - s + r() * 0.9, 0.14, { z: z + 3, kind: S.WAVE, bend: 0.4, pigment: BLUE });
  },
  post(b, x, y, z, s) { for (const q of [-0.45, 0.45]) b.line(x + q, y, x + q, y + s, 0.24, { z, pigment: RED }); b.line(x - 0.8, y + 0.2, x + 0.8, y + 0.2, 0.3, { z }); },
  curl(b, x, y, z, s) { const r = b.rnd; for (let i = 0; i < 4; i++) { const X = x + (i - 1.5) * 2 * s; b.line(X + 1.2 * s, y, X - 1.2 * s, y, 0.16 * s, { z, bend: 0.7 * s, dark: 0.55, pigment: BLUE }); curl(b, X, y + 0.1 * s, 0.6 * s, r() < 0.5 ? 1 : -1, z, 0.5, BLUE); } b.line(x + 5 * s, y - 0.3 * s, x - 5 * s, y - 0.4 * s, 0.14 * s, { z, dark: 0.4 }); },
  arrow(b, x, y, z, s) {
    // a red seal and a stroke to the left: this way
    b.line(x + 1.4 * s, y, x - 1.4 * s, y, 0.3, { z, pigment: RED, bend: 0.12 }).line(x - 1.4 * s, y, x - 0.5 * s, y + 0.6 * s, 0.22, { z, pigment: RED }).line(x - 1.4 * s, y, x - 0.5 * s, y - 0.6 * s, 0.22, { z, pigment: RED });
  },
};

/** The boat, round its own middle (it moves). */
export function drawBoat(b: Brush): void {
  b.group = 0; b.on = ON.LINE;
  b.line(3.4, 0.5, -3.4, 0.55, 0.22, { z: 1.4, bend: -0.75 }).line(3.3, 0.5, -3.3, 0.55, 0.14, { z: 1.4, bend: -0.25 }).line(3.4, 0.5, 2.9, -0.5, 0.16, { z: 1.4, bend: -0.1 }).line(-3.4, 0.55, -2.9, -0.5, 0.16, { z: 1.4, bend: 0.1 }).line(2.9, -0.5, -2.9, -0.5, 0.18, { z: 1.4, bend: -0.16 });
  for (const q of [-2, -1, 0, 1, 2]) b.line(q, 0.02, q * 0.95, -0.55, 0.07, { z: 1.4, dark: 0.55 });
  // a mat roof at the stern, a lantern at the bow
  b.line(3, 0.3, 1, 0.3, 0.15, { z: -0.8, bend: -1.5 }).line(2.8, 0.3, 1.2, 0.3, 0.09, { z: -0.8, bend: -1.2, dark: 0.6 });
  b.line(-2.9, 0.4, -3.2, 2.3, 0.1, { z: 0, bend: 0.1 }).line(-3.2, 2.3, -3.8, 2.1, 0.08, { z: 0, bend: 0.1 }).line(-3.8, 2.1, -3.8, 1.5, 0.34, { z: 0, pigment: RED, kind: S.LEAF });
}
/** ... and the cloud that carries you. */
export function drawCloudBoat(b: Brush): void {
  b.group = 0; b.on = ON.LINE;
  for (let i = 0; i < 5; i++) { const x = 3.4 - i * 1.36; b.line(x + 0.08, -0.06, x - 1.44, -0.06, 0.15, { z: 1.4, bend: 0.2 }); if (i < 4) b.line(x - 0.7, -0.95, x - 2.06, -0.95, 0.13, { z: 1.4, bend: -0.42 }); curl(b, x - 0.7, -0.6, 0.36, i % 2 ? 1 : -1, 1.42, 0.6); }
  b.line(3.4, -0.05, 2.7, -0.95, 0.13, { z: 1.4, bend: -0.5 }).line(-3.4, -0.05, -2.7, -0.95, 0.13, { z: 1.4, bend: 0.5 });
  for (const y of [-0.3, -0.7]) b.line(5.6, y, 3.7, y + 0.05, 0.1, { z: 1.2, bend: 0.12, dark: 0.55 });
}
