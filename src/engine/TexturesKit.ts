// Pixel toolkit of the texture painters: colours, tileable noise, a 16x16 RGBA
// scratch buffer and a few shading helpers (bevels, ore clusters).

import { mulberry32 } from './Noise';

export const TILE = 16;
export type Ctx = CanvasRenderingContext2D;
export type RGB = [number, number, number];

export function hex(c: string): RGB {
  const n = parseInt(c.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export const shade = (c: RGB, f: number): RGB => [c[0] * f, c[1] * f, c[2] * f];
export const mixC = (a: RGB, b: RGB, t: number): RGB =>
  [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const pal = (cols: string[]): RGB[] => cols.map(hex);
export const clampI = (v: number, n: number): number => (v < 0 ? 0 : v >= n ? n - 1 : v | 0);

/** 16x16 RGBA scratch buffer; coordinates wrap so every stamp stays tileable. */
export class Px {
  d = new Uint8ClampedArray(TILE * TILE * 4);
  private o(x: number, y: number): number { return (((y & 15) * TILE) + (x & 15)) * 4; }
  set(x: number, y: number, c: RGB | string, a = 255): void {
    const col = typeof c === 'string' ? hex(c) : c;
    const o = this.o(x, y);
    this.d[o] = col[0]; this.d[o + 1] = col[1]; this.d[o + 2] = col[2]; this.d[o + 3] = a;
  }
  get(x: number, y: number): RGB { const o = this.o(x, y); return [this.d[o], this.d[o + 1], this.d[o + 2]]; }
  a(x: number, y: number): number { return this.d[this.o(x, y) + 3]; }
  mul(x: number, y: number, f: number): void {
    const o = this.o(x, y);
    this.d[o] *= f; this.d[o + 1] *= f; this.d[o + 2] *= f;
  }
  clear(x: number, y: number): void { this.d[this.o(x, y) + 3] = 0; }
  fill(fn: (x: number, y: number) => RGB | string): this {
    for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) this.set(x, y, fn(x, y));
    return this;
  }
  copy(): Px { const p = new Px(); p.d.set(this.d); return p; }
  put(ctx: Ctx, x0: number, y0: number): void {
    const img = ctx.createImageData(TILE, TILE);
    img.data.set(this.d);
    ctx.putImageData(img, x0, y0);
  }
}

/** Smooth value noise that tiles over 16px, with `cx` x `cy` lattice cells. */
export function tileNoise(seed: number, cx: number, cy = cx): (x: number, y: number) => number {
  const r = mulberry32(seed);
  const g = new Float32Array(cx * cy);
  for (let i = 0; i < g.length; i++) g[i] = r();
  const sx = TILE / cx, sy = TILE / cy;
  const at = (i: number, j: number): number => g[(((j % cy) + cy) % cy) * cx + (((i % cx) + cx) % cx)];
  return (x, y) => {
    const fx = (x + 0.5) / sx, fy = (y + 0.5) / sy;
    const ix = Math.floor(fx), iy = Math.floor(fy);
    let tx = fx - ix, ty = fy - iy;
    tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
    const a = at(ix, iy), b = at(ix + 1, iy), c = at(ix, iy + 1), d = at(ix + 1, iy + 1);
    return a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
  };
}

/** Weighted octave sum of tileNoise, stretched back out to roughly 0..1. */
export function fbm(seed: number, octaves: [number, number, number?][], contrast = 1.8): (x: number, y: number) => number {
  const ns = octaves.map(([cx, , cy], i) => tileNoise(seed + i * 131, cx, cy ?? cx));
  const tw = octaves.reduce((s, o) => s + o[1], 0);
  return (x, y) => {
    let v = 0;
    for (let i = 0; i < ns.length; i++) v += ns[i](x, y) * octaves[i][1];
    return 0.5 + (v / tw - 0.5) * contrast;
  };
}

/** Fill `p` from a dark->light ramp indexed by f(x,y) plus per-pixel grain. */
export function rampFill(p: Px, ramp: RGB[], f: (x: number, y: number) => number, seed: number, grain = 0.12): Px {
  const r = mulberry32(seed);
  return p.fill((x, y) => ramp[clampI((f(x, y) + (r() - 0.5) * grain) * ramp.length, ramp.length)]);
}

/** Tileable Voronoi: nearest-seed index for every pixel (wrap-aware). */
export function voronoi(seed: number, n: number, jitter = 1): Int16Array {
  const r = mulberry32(seed);
  const pts: [number, number, number][] = [];
  for (let i = 0; i < n; i++) pts.push([r() * 16, r() * 16, 1 + (r() - 0.5) * jitter * 0.6]);
  const out = new Int16Array(TILE * TILE);
  for (let y = 0; y < TILE; y++) {
    for (let x = 0; x < TILE; x++) {
      let best = 0, bd = 1e9;
      for (let i = 0; i < n; i++) {
        let dx = Math.abs(x + 0.5 - pts[i][0]); if (dx > 8) dx = 16 - dx;
        let dy = Math.abs(y + 0.5 - pts[i][1]); if (dy > 8) dy = 16 - dy;
        const d = (dx * dx + dy * dy) * pts[i][2];
        if (d < bd) { bd = d; best = i; }
      }
      out[y * TILE + x] = best;
    }
  }
  return out;
}
export const cellAt = (v: Int16Array, x: number, y: number): number => v[((y & 15) * TILE) + (x & 15)];

/**
 * Bevel a region map: pixels on a region's top/left rim get `hi`, the
 * bottom/right rim gets `lo`, and the seam (right/bottom neighbour differs)
 * becomes `gap` — the chiselled look of cobble, bricks and gravel.
 */
export function bevelRegions(p: Px, v: Int16Array, hi: number, lo: number, gap: RGB | null, wide = true): void {
  const src = p.copy();
  for (let y = 0; y < TILE; y++) {
    for (let x = 0; x < TILE; x++) {
      const me = cellAt(v, x, y);
      const edgeR = cellAt(v, x + 1, y) !== me, edgeD = cellAt(v, x, y + 1) !== me;
      const edgeL = cellAt(v, x - 1, y) !== me, edgeU = cellAt(v, x, y - 1) !== me;
      if (gap && (edgeR || edgeD)) { p.set(x, y, gap); continue; }
      if (edgeU || edgeL) p.set(x, y, shade(src.get(x, y), hi));
      else if (cellAt(v, x + 1, y + 1) !== me || (wide && (cellAt(v, x + 2, y) !== me || cellAt(v, x, y + 2) !== me))) {
        p.set(x, y, shade(src.get(x, y), lo));
      }
    }
  }
}

/** One ore cluster: lit top-left, shaded bottom-right, darkened stone rim. */
export function oreBlob(p: Px, bx: number, by: number, shape: string[], hi: RGB, mid: RGB, lo: RGB, rim = 0.72): void {
  const on = (x: number, y: number): boolean => y >= 0 && y < shape.length && x >= 0 && x < shape[y].length && shape[y][x] !== '.';
  // darken the stone just below/right of the ore so it sits *in* the rock
  for (let y = 0; y <= shape.length; y++) {
    for (let x = 0; x <= shape[0].length; x++) {
      if (!on(x, y) && (on(x - 1, y) || on(x, y - 1) || on(x - 1, y - 1))) p.mul(bx + x, by + y, rim);
    }
  }
  for (let y = 0; y < shape.length; y++) {
    for (let x = 0; x < shape[y].length; x++) {
      if (!on(x, y)) continue;
      const ch = shape[y][x];
      let col = mid;
      if (ch === 'h' || (!on(x - 1, y) && !on(x, y - 1))) col = hi;
      else if (ch === 'l' || (!on(x + 1, y) && !on(x, y + 1)) || (!on(x, y + 1) && !on(x + 1, y + 1))) col = lo;
      p.set(bx + x, by + y, col);
    }
  }
}
