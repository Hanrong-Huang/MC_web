// The floor of the room as the cat knows it, a cell to a block: where it can
// stand, the way down to anywhere, and how far the light of its eyes gets. The
// picture and the cat go by the same table of rays (Beam): what is lit is seen.

import { turnTo } from '../../../engine/ease';
import type { World } from '../../../engine/World';
import { FLOOR as F } from '../room';

const W = 128, D = 104;
/** half its width, for getting past things; how high it is */
const GIRTH = 2.1, TALL = 7;
/** the heights at which something stands in the light: a bean's, yours, the cat's own */
const ROWS = [0, 1, 4];
const AROUND: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

export class Ground {
  /** bit per row: something is there; bit 3: the cat can't be here */
  readonly cells = new Uint8Array(W * D);
  private raw = new Uint8Array(W * D);
  private far = new Int16Array(W * D);
  private list = new Int32Array(W * D);
  readonly goal = { x: 0, z: 0 };
  constructor(private w: Pick<World, 'isSolidAt'>) {}

  private i(x: number, z: number): number { const a = Math.floor(x), b = Math.floor(z); return a < 0 || b < 0 || a >= W || b >= D ? -1 : b * W + a; }
  /** Look at it again: something has moved, here (x0, z0, x1, z1) or who knows where. */
  survey(x0 = 0, z0 = 0, x1 = W, z1 = D): void {
    const c = this.cells, w = this.w, raw = this.raw, r = Math.ceil(GIRTH);
    x0 = Math.max(0, x0); z0 = Math.max(0, z0); x1 = Math.min(W, x1); z1 = Math.min(D, z1);
    for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) {
      let v = 0; for (let k = 0; k < ROWS.length; k++) if (w.isSolidAt(x, F + ROWS[k], z)) v |= 1 << k;
      let s = v ? 1 : 0; for (let y = 0; y < TALL && !s; y++) if (w.isSolidAt(x, F + y, z)) s = 1;
      c[z * W + x] = v | (c[z * W + x] & 8); raw[z * W + x] = s;
    }
    for (let z = Math.max(0, z0 - r); z < Math.min(D, z1 + r); z++) for (let x = Math.max(0, x0 - r); x < Math.min(W, x1 + r); x++) {
      let near = x < 2 || z < 2 || x >= W - 2 || z >= D - 2;
      for (let b = -r; b <= r && !near; b++) for (let a = -r; a <= r; a++) if (a * a + b * b <= GIRTH * GIRTH && x + a >= 0 && z + b >= 0 && x + a < W && z + b < D && raw[(z + b) * W + x + a]) { near = true; break; }
      if (near) c[z * W + x] |= 8; else c[z * W + x] &= 7;
    }
  }
  free(x: number, z: number): boolean { const i = this.i(x, z); return i >= 0 && !(this.cells[i] & 8); }

  /** From where to where, over cells it can stand on? */
  straight(x: number, z: number, X: number, Z: number, row = 2): boolean {
    const l = Math.hypot(X - x, Z - z), n = Math.ceil(l * 2);
    for (let k = 1; k < n; k++) { const i = this.i(x + (X - x) * k / n, z + (Z - z) * k / n); if (i < 0 || this.cells[i] >> row & 1) return false; }
    return true;
  }
  /** Lay out the way to the free cell nearest (x, z) that can be reached from (fx, fz). */
  aim(x: number, z: number, fx: number, fz: number): boolean {
    const f = this.far, q = this.list, c = this.cells;
    // (from the cat outward first: only what it can get to counts)
    const s = this.near(fx, fz); if (s < 0) return false;
    f.fill(-1); let a = 0, b = 0, best = s, d = 1e9;
    f[s] = 0; q[b++] = s;
    while (a < b) {
      const o = q[a++], ox = o % W, oz = (o - ox) / W, l = (ox + 0.5 - x) ** 2 + (oz + 0.5 - z) ** 2;
      if (l < d) { d = l; best = o; }
      for (let k = 0; k < 4; k++) { const n = o + AROUND[k][0] + AROUND[k][1] * W; if (n >= 0 && n < W * D && f[n] < 0 && !(c[n] & 8)) { f[n] = f[o] + 1; q[b++] = n; } }
    }
    this.goal.x = best % W + 0.5; this.goal.z = Math.floor(best / W) + 0.5;
    f.fill(-1); a = b = 0; f[best] = 0; q[b++] = best;
    while (a < b) { const o = q[a++]; if (o === s) break; for (let k = 0; k < 4; k++) { const n = o + AROUND[k][0] + AROUND[k][1] * W; if (n >= 0 && n < W * D && f[n] < 0 && !(c[n] & 8)) { f[n] = f[o] + 1; q[b++] = n; } } }
    return true;
  }
  private near(x: number, z: number): number {
    const i = this.i(x, z); if (i >= 0 && !(this.cells[i] & 8)) return i;
    let best = -1, d = 1e9;
    for (let b = -7; b <= 7; b++) for (let a = -7; a <= 7; a++) { const o = this.i(x + a, z + b), l = a * a + b * b; if (o >= 0 && !(this.cells[o] & 8) && l < d) { d = l; best = o; } }
    return best;
  }
  /** The next place to walk to from here, a few cells down the way. */
  step(x: number, z: number, out: { x: number; z: number }): { x: number; z: number } {
    const s = this.near(x, z); let o = s;
    if (s < 0) { out.x = this.goal.x; out.z = this.goal.z; return out; }
    for (let n = 0; n < 4; n++) {
      let best = o, d = this.far[o] < 0 ? 1e9 : this.far[o];
      for (const [a, b] of AROUND) {
        const q = o + a + b * W;
        if (q < 0 || q >= W * D || this.far[q] < 0 || this.far[q] >= d || (this.cells[q] & 8) || (a && b && ((this.cells[o + a] | this.cells[o + b * W]) & 8))) continue;
        best = q; d = this.far[q];
      }
      if (best === o) break;
      o = best;
    }
    out.x = o % W + 0.5; out.z = Math.floor(o / W) + 0.5;
    return out;
  }
  /** How far a ray gets at that height. */
  ray(x: number, z: number, dx: number, dz: number, max: number, row: number): number {
    const c = this.cells, sx = dx > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1, ax = Math.abs(1 / (dx || 1e-9)), az = Math.abs(1 / (dz || 1e-9));
    let X = Math.floor(x), Z = Math.floor(z), tx = (sx > 0 ? X + 1 - x : x - X) * ax, tz = (sz > 0 ? Z + 1 - z : z - Z) * az, t = 0;
    while (t < max) {
      if (X < 0 || Z < 0 || X >= W || Z >= D) return t;
      if (c[Z * W + X] >> row & 1) return t;
      if (tx < tz) { t = tx; tx += ax; X += sx; } else { t = tz; tz += az; Z += sz; }
    }
    return max;
  }
}

export const RAYS = 96;
/** What its two eyes light up, and so what it sees. */
export class Beam {
  /** distance for each ray (columns, left to right) and height (rows) */
  readonly far = new Float32Array(RAYS * ROWS.length);
  x = 0; z = 0; yaw = 0;
  /** half its width (radians), how far it goes, how bright (0 = shut) */
  wide = 0.42; reach = 30; lit = 1;
  constructor(private g: Ground) {}
  cast(): void {
    for (let i = 0; i < RAYS; i++) {
      const u = this.yaw + this.wide * (1 - 2 * (i + 0.5) / RAYS), dx = -Math.sin(u), dz = -Math.cos(u);
      for (let k = 0; k < ROWS.length; k++) this.far[k * RAYS + i] = this.g.ray(this.x, this.z, dx, dz, this.reach, k);
    }
  }
  /** Does the light fall on somebody this tall here? */
  on(x: number, y: number, z: number, tall: number): boolean {
    if (this.lit < 0.3) return false;
    const dx = x - this.x, dz = z - this.z, l = Math.hypot(dx, dz), off = turnTo(this.yaw, Math.atan2(-dx, -dz));
    if (l > this.reach || y > F + 3.5 || y < F - 1) return false;
    if (l < 1.5) return true;
    if (Math.abs(off) > this.wide) return false;
    const i = Math.max(0, Math.min(RAYS - 1, Math.floor((1 - off / this.wide) / 2 * RAYS))), h = y - F;
    return this.far[(h < 0.8 && tall < 1 ? 0 : 1) * RAYS + i] > l - 0.3;
  }
}
