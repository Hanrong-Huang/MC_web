// Where the light of the room gets to. The moon comes in by the window, a lamp
// stands on the desk, a night light in the corner (and another lamp out in the
// hall). For every two blocks of space near a surface it is worked out once
// which of them can be seen from there and how open the place is: everything
// painted reads its shadows from that. Done in slices, like the painting.

import type { RiftMap } from '../build';
import { FLOOR } from './room';

/** the window in the east wall, and the way to the moon */
export const WINDOW = { x: 128, y0: 64, y1: 98, z0: 40, z1: 88 };
export const MOON = [0.8232, 0.5659, -0.0515] as const;
export const LAMP = [117, 80, 42] as const;
/** the corner light, and the one in the hall */
export const NIGHT = [6.5, 49, 7] as const, HALL = [70, 84, 134] as const;

const CELL = 2;
export const ORG = [-2, FLOOR - 4, -4] as const, DIM = [66, 36, 82] as const;
export const shade = new Uint8Array(DIM[0] * DIM[1] * DIM[2] * 4);

export function* lightUp(m: RiftMap): Generator<void> {
  // the blocks of the room in one piece
  const W = DIM[0] * CELL, H = DIM[1] * CELL, D = DIM[2] * CELL, grid = new Uint8Array(W * H * D);
  for (const [k, c] of m.chunks) {
    const i = k.indexOf(','), cx = +k.slice(0, i) * 16 - ORG[0], cz = +k.slice(i + 1) * 16 - ORG[2];
    if (cx + 16 <= 0 || cz + 16 <= 0 || cx >= W || cz >= D) continue;
    for (let y = Math.max(0, ORG[1]); y < ORG[1] + H; y++) for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
      const gx = cx + x, gz = cz + z;
      if (gx >= 0 && gz >= 0 && gx < W && gz < D && c[x | (z << 4) | (y << 8)]) grid[(y - ORG[1]) * W * D + gz * W + gx] = 1;
    }
    yield;
  }
  const solid = (x: number, y: number, z: number): number => (x < 0 || y < 0 || z < 0 || x >= W || y >= H || z >= D ? 1 : grid[(y | 0) * W * D + (z | 0) * W + (x | 0)]);
  /** can this place be seen from there (in cells of the grid)? */
  const sees = (x: number, y: number, z: number, tx: number, ty: number, tz: number, near: number): boolean => {
    const dx = tx - x, dy = ty - y, dz = tz - z, l = Math.hypot(dx, dy, dz), n = Math.floor(l - near);
    for (let i = 1; i < n; i++) { const k = i / l; if (solid(x + dx * k, y + dy * k, z + dz * k)) return false; }
    return true;
  };
  const AROUND = [[1, 0.3, 0], [-1, 0.3, 0], [0, 0.3, 1], [0, 0.3, -1], [0, 1, 0], [0.7, 0.9, 0.7], [-0.7, 0.9, -0.7], [0.7, 0.9, -0.7], [-0.7, 0.9, 0.7]];
  const full = new Uint8Array(DIM[0] * DIM[1] * DIM[2]);
  for (let j = 0; j < DIM[1]; j++) {
    for (let k = 0; k < DIM[2]; k++) for (let i = 0; i < DIM[0]; i++) {
      const o = (j * DIM[2] + k) * DIM[0] + i, x = i * CELL + 1, y = j * CELL + 1, z = k * CELL + 1;
      let n = 0, near = 0;
      for (let q = 0; q < 8; q++) n += solid(x - 0.5 + (q & 1), y - 0.5 + (q >> 1 & 1), z - 0.5 + (q >> 2));
      if (n > 5) { full[o] = 1; continue; }
      if (n) near = 1; else for (const [a, b, c] of [[3, 0, 0], [-3, 0, 0], [0, 3, 0], [0, -3, 0], [0, 0, 3], [0, 0, -3]]) if (solid(x + a, y + b, z + c)) { near = 1; break; }
      let moon = 1, lamp = 1, dim = 1, open = 1;
      if (near) {
        const wx = x + ORG[0], wy = y + ORG[1], wz = z + ORG[2], hall = wz > 106;
        const t = (WINDOW.x - 1 - wx) / MOON[0];
        const hy = wy + MOON[1] * t, hz = wz + MOON[2] * t;
        moon = !hall && t > 0 && hy > WINDOW.y0 - 3 && hy < WINDOW.y1 + 3 && hz > WINDOW.z0 - 3 && hz < WINDOW.z1 + 3 && sees(x, y, z, x + MOON[0] * t, y + MOON[1] * t, z + MOON[2] * t, 1) ? 1 : 0;
        lamp = !hall && sees(x, y, z, LAMP[0] - ORG[0], LAMP[1] - ORG[1] - 3, LAMP[2] - ORG[2], 3) ? 1 : 0;
        const L = hall ? HALL : NIGHT;
        dim = (hall || Math.hypot(wx - L[0], wz - L[2]) < 60) && sees(x, y, z, L[0] - ORG[0], L[1] - ORG[1], L[2] - ORG[2], 4) ? 1 : 0;
        open = 0;
        for (const [a, b, c] of AROUND) { let d = 1; for (; d < 7; d += 1.5) if (solid(x + a * d, y + b * d, z + c * d)) break; open += Math.min(1, d / 7); }
        open /= AROUND.length;
      }
      const p = o * 4;
      shade[p] = moon * 255; shade[p + 1] = lamp * 255; shade[p + 2] = open * 255; shade[p + 3] = dim * 255;
    }
    yield;
  }
  // what is inside something takes after its neighbours, so no dark seeps out of the walls
  for (let pass = 0; pass < 2; pass++) {
    const was = full.slice();
    for (let j = 0; j < DIM[1]; j++) for (let k = 0; k < DIM[2]; k++) for (let i = 0; i < DIM[0]; i++) {
      const o = (j * DIM[2] + k) * DIM[0] + i;
      if (!was[o]) continue;
      let n = 0, a = 0, b = 0, c = 0, d = 0;
      for (let q = 0; q < 6; q++) {
        const ii = i + (q === 0 ? 1 : q === 1 ? -1 : 0), jj = j + (q === 2 ? 1 : q === 3 ? -1 : 0), kk = k + (q === 4 ? 1 : q === 5 ? -1 : 0);
        if (ii < 0 || jj < 0 || kk < 0 || ii >= DIM[0] || jj >= DIM[1] || kk >= DIM[2]) continue;
        const u = (jj * DIM[2] + kk) * DIM[0] + ii;
        if (was[u]) continue;
        n++; a += shade[u * 4]; b += shade[u * 4 + 1]; c += shade[u * 4 + 2]; d += shade[u * 4 + 3];
      }
      if (n) { full[o] = 0; const p = o * 4; shade[p] = a / n; shade[p + 1] = b / n; shade[p + 2] = c / n; shade[p + 3] = d / n; }
    }
    yield;
  }
}
