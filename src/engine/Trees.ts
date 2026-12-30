// Shapes of the newer trees, written through a tiny sink so the terrain
// generator (clipped, deterministic) and a growing sapling (live block writes)
// draw exactly the same species.

import { B } from './Blocks';
import { hash3 } from './Noise';

export interface TreeSink {
  /** wood: replaces whatever is there */
  put(x: number, y: number, z: number, id: number): void;
  /** foliage: only fills air (and other leaves) */
  leaf(x: number, y: number, z: number, id: number): void;
}

/** Flattened leaf ellipsoid with a nibbled rim. */
function crown(s: TreeSink, seed: number, cx: number, cy: number, cz: number, rh: number, rv: number, leaves: number, ragged = 0.35): void {
  const R = Math.ceil(rh), V = Math.ceil(rv);
  for (let dy = -V; dy <= V; dy++) {
    for (let dx = -R; dx <= R; dx++) {
      for (let dz = -R; dz <= R; dz++) {
        const d = (dx * dx + dz * dz) / (rh * rh) + (dy * dy) / (rv * rv);
        if (d > 1 || (d > 0.7 && hash3(seed ^ 0x51ea, cx + dx, cy + dy, cz + dz) < ragged)) continue;
        s.leaf(cx + dx, cy + dy, cz + dz, leaves);
      }
    }
  }
}

/** Cherry: a short trunk forking into two or three rising boughs, each under a
 *  wide, low cloud of blossom with strands drooping off its rim. */
export function cherryTree(s: TreeSink, seed: number, x: number, y: number, z: number, v: number): void {
  const H = 4 + Math.floor(v * 3.4);
  const boughs = v < 0.35 ? 2 : 3;
  const a0 = v * 6.283;
  for (let k = 0; k < boughs; k++) {
    const a = a0 + (k / boughs) * Math.PI * 2 + (hash3(seed ^ 0xce1, x, k, z) - 0.5) * 0.7;
    const len = 2 + Math.floor(hash3(seed ^ 0xce2, x, k, z) * 2.2);
    const from = y + H - 2 - (k === 0 ? 1 : 0);
    let ex = x, ey = from, ez = z;
    for (let i = 1; i <= len; i++) {
      ex = x + Math.round(Math.cos(a) * i); ez = z + Math.round(Math.sin(a) * i); ey = from + i;
      s.put(ex, ey, ez, B.CHERRY_LOG);
      s.put(ex, ey - 1, ez, B.CHERRY_LOG);
    }
    const r = 2.9 + hash3(seed ^ 0xce3, x, k, z) * 0.9;
    crown(s, seed, ex, ey + 1, ez, r, 2.25, B.CHERRY_LEAVES, 0.4);
    // weeping strands under the rim
    const R = Math.ceil(r);
    for (let dx = -R; dx <= R; dx++) {
      for (let dz = -R; dz <= R; dz++) {
        const d = Math.hypot(dx, dz);
        if (d < r - 1.3 || d > r) continue;
        const h = hash3(seed ^ 0xce4, ex + dx, ey, ez + dz);
        if (h < 0.42) { s.leaf(ex + dx, ey, ez + dz, B.CHERRY_LEAVES); s.leaf(ex + dx, ey - 1, ez + dz, B.CHERRY_LEAVES); }
        if (h < 0.16) s.leaf(ex + dx, ey - 2, ez + dz, B.CHERRY_LEAVES);
      }
    }
  }
  crown(s, seed, x, y + H + 1, z, 2.8, 2.6, B.CHERRY_LEAVES, 0.4);
  for (let i = 0; i < H; i++) s.put(x, y + i, z, B.CHERRY_LOG);
}

/** Maple: a straight trunk under a tall rounded crown, broadest below its middle. */
export function mapleTree(s: TreeSink, seed: number, x: number, y: number, z: number, v: number, leaves: number): void {
  const H = 5 + Math.floor(v * 4);
  const r = 2.6 + v * 0.9;
  crown(s, seed, x, y + H - 1, z, r, 1.9, leaves, 0.4);
  crown(s, seed, x, y + H + 1, z, r * 0.82, 2.2, leaves, 0.35);
  s.leaf(x, y + H + 3, z, leaves); s.leaf(x, y + H + 4, z, leaves);
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (hash3(seed ^ 0x3a9, x + dx, y, z + dz) < 0.5) s.put(x + dx, y + H - 1, z + dz, B.MAPLE_LOG);
  for (let i = 0; i <= H; i++) s.put(x, y + i, z, B.MAPLE_LOG);
}

/** The leaf colour of a maple standing here: drifts of red, orange and gold. */
export function mapleLeaves(drift: number, v: number): number {
  const k = drift * 0.75 + (v - 0.5) * 0.9;
  return k > 0.2 ? B.MAPLE_LEAVES : k > -0.18 ? B.ORANGE_MAPLE_LEAVES : B.GOLDEN_MAPLE_LEAVES;
}

/** Slim jungle-ish tree for ledges and pinnacles: a bent trunk with a flat cap. */
export function ledgeTree(s: TreeSink, seed: number, x: number, y: number, z: number, v: number): void {
  const H = 3 + Math.floor(v * 3), a = v * 25;
  let px = x, pz = z;
  for (let i = 0; i < H; i++) {
    if (i === H - 2) { px += Math.round(Math.cos(a)); pz += Math.round(Math.sin(a)); s.put(px, y + i - 1, pz, B.LOG); }
    s.put(px, y + i, pz, B.LOG);
  }
  crown(s, seed, px, y + H, pz, 2.7, 1.25, B.LEAVES, 0.3);
}
