// What grows and stands in the five places: glass pillars, chimney trees,
// crusted pools and giant caps, skeletons, falls that run upwards. Things wider
// than a chunk are worked out from their own square of land and drawn piece by
// piece, so neighbouring chunks agree.

import { Chunk, CX, CY, CZ } from '../Chunk';
import { B } from '../Blocks';
import { hash2, hash3, mulberry32 } from '../Noise';
import { DRY_Y, HIGH_Y, LOW_Y, N } from './ids';
import { BONE, GLASS, HEARTH, MOSS, UPFLOW, type LandGen } from './LandGen';

/** cells a thing may grow into */
const SOFT = new Set<number>([B.AIR, N.TIDE, N.EMBERGRASS, N.GLOWCAP]);

/** Write one block of a thing, if it falls in this chunk: into open cells only,
 *  or through anything but bedrock with `force`. */
export function put(c: Chunk, wx: number, y: number, wz: number, id: number, force = false): void {
  const x = wx - c.cx * CX, z = wz - c.cz * CZ;
  if (x < 0 || x >= CX || z < 0 || z >= CZ || y < 1 || y >= CY - 1) return;
  const i = x | (z << 4) | (y << 8), cur = c.data[i];
  if (force ? cur === B.BEDROCK : !SOFT.has(cur)) return;
  c.data[i] = id;
}
/** Open a cell: air, or the sea's own below the high-water line. */
export function clear(c: Chunk, wx: number, y: number, wz: number, dry = false): void {
  put(c, wx, y, wz, y <= HIGH_Y && !dry ? N.TIDE : B.AIR, true);
}

/** Every square of `C` blocks whose thing may reach into the chunk: a seeded
 *  spot in it, for `share` of them. */
export function squares(g: LandGen, c: Chunk, salt: number, C: number, reach: number, share: number, fn: (x: number, z: number, r: () => number) => void, edge = 1): void {
  const bx = c.cx * CX, bz = c.cz * CZ;
  for (let gz = Math.floor((bz - reach) / C); gz <= Math.floor((bz + CZ + reach) / C); gz++) for (let gx = Math.floor((bx - reach) / C); gx <= Math.floor((bx + CX + reach) / C); gx++) {
    if (hash2(g.seed ^ salt, gx, gz) > share) continue;
    const x = gx * C + edge + Math.floor(hash2(g.seed ^ (salt + 1), gx, gz) * (C - 2 * edge)), z = gz * C + edge + Math.floor(hash2(g.seed ^ (salt + 2), gx, gz) * (C - 2 * edge));
    if (x < bx - reach || x >= bx + CX + reach || z < bz - reach || z >= bz + CZ + reach || g.nearClock(x, z) || g.nearRoad(x, z, Math.min(reach, 9))) continue;
    fn(x, z, mulberry32((hash2(g.seed ^ (salt + 3), gx, gz) * 4294967296) | 0));
  }
}

const TONES = [N.GLASS_0, N.GLASS_1, N.GLASS_2, N.GLASS_3, N.GLASS_4];

export function growPlaces(g: LandGen, c: Chunk, floors: number[], ceils: number[], rand: () => number): void {
  floorBits(g, c, floors);
  ceilBits(g, c, ceils);
  const seen = new Uint8Array(5);
  for (let i = 0; i < 256; i += 5) seen[g.colPlace[i]] = 1;
  const near = (b: number, r: number): boolean => { // (is this place anywhere the thing could stand?)
    if (seen[b]) return true;
    const x = c.cx * CX + 8, z = c.cz * CZ + 8;
    for (const [dx, dz] of AROUND) if (g.indexAt(x + dx * r, z + dz * r) === b) return true;
    return false;
  };
  if (near(GLASS, 14)) glassPillars(g, c);
  if (near(HEARTH, 14)) chimneyTrees(g, c);
  if (near(MOSS, 14)) giantCaps(g, c);
  if (near(BONE, 34)) skeletons(g, c);
  if (near(UPFLOW, 20)) falls(g, c);
  glowstone(c, rand, 2);
}
const AROUND = [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]];

function floorBits(g: LandGen, c: Chunk, floors: number[]): void {
  const d = c.data, bx = c.cx * CX, bz = c.cz * CZ;
  for (const p of floors) {
    const i = p & 255, y = p >> 8, up = p + 256;
    if (y < DRY_Y || y > CY - 12 || d[up] !== B.AIR) continue; // (the tide keeps the flats bare)
    const wx = bx + (i & 15), wz = bz + (i >> 4), h = hash3(g.seed ^ 0x7f10, wx, y, wz);
    switch (g.colPlace[i]) {
      case GLASS:
        if (h < 0.012) { const id = TONES[(h * 5e4 | 0) % 5]; for (let k = 0; k < 1 + (h * 1e4 | 0) % 3; k++) put(c, wx, y + 1 + k, wz, id); }
        break;
      case HEARTH:
        if (h < 0.13) d[up] = N.EMBERGRASS;
        break;
      case MOSS: {
        const n = g.poolNoise(wx, wz);
        if (n > 0.2 && y < DRY_Y + 8 && !g.nearClock(wx, wz) && g.held(wx, y, wz)) {
          // a pool of lava under a skin of rock, open in its middle
          d[p] = n > 0.86 ? B.LAVA : N.CRUST;
          if (g.held(wx, y - 1, wz)) { d[p - 256] = B.LAVA; if (n > 0.4 && g.held(wx, y - 2, wz)) d[p - 512] = B.LAVA; }
        } else if (h < 0.05) d[up] = N.GLOWCAP;
        break;
      }
      case BONE:
        if (h < 0.007) for (let k = 0; k < 1 + (h * 1e4 | 0) % 2; k++) put(c, wx, y + 1 + k, wz, N.GIANT_BONE);
        break;
      default: {
        // broken columns, in stands
        const n = g.patchNoise(wx * 0.23 + 300, wz * 0.23 - 80);
        let k = Math.floor((n - 0.18) * 7);
        if (h < 0.01) k = 4 + ((h * 1e4) | 0) % 7;
        for (let q = 1; q <= k; q++) put(c, wx, y + q, wz, N.COLUMN_ROCK);
      }
    }
  }
}

function ceilBits(g: LandGen, c: Chunk, ceils: number[]): void {
  const bx = c.cx * CX, bz = c.cz * CZ;
  for (const p of ceils) {
    const i = p & 255, y = p >> 8;
    if (y < DRY_Y + 14) continue;
    const wx = bx + (i & 15), wz = bz + (i >> 4), h = hash3(g.seed ^ 0x7c10, wx, y, wz), b = g.colPlace[i];
    if (h > 0.045) continue;
    const q = (h * 1e5) | 0;
    let id: number = N.CINDERSTONE, len = 0, tip = 0;
    if (b === GLASS && h < 0.024) { id = TONES[Math.floor((g.patchNoise(wx * 0.05, wz * 0.05) + 1) * 2.49)]; len = 2 + q % 9; }
    else if (b === HEARTH && h < 0.016) { id = N.HEARTHWOOD; len = 3 + q % 10; tip = N.HEARTH_CROWN; }
    else if (b === MOSS) { id = N.GLOWMOSS; len = 1 + q % 6; tip = q % 5 === 0 ? N.GLASS_4 : 0; }
    else if (b === BONE && h < 0.014) { id = N.GIANT_BONE; len = 3 + q % 8; }
    else if (b === UPFLOW && h < 0.03) { id = N.COLUMN_ROCK; len = 3 + q % 12; }
    for (let k = 1; k <= len; k++) put(c, wx, y - k, wz, k === len && tip ? tip : id);
  }
}

/** Glowstone pockets in the roof (lamps and anchors are made of it). */
function glowstone(c: Chunk, rand: () => number, n: number): void {
  for (let i = 0; i < n; i++) {
    const x = 2 + ((rand() * 12) | 0), z = 2 + ((rand() * 12) | 0), skip = rand() < 0.45;
    let y = CY - 6;
    while (y > 70 && c.data[x | (z << 4) | (y << 8)] !== B.AIR) y--;
    if (y <= 70 || skip) continue;
    for (let k = 0; k < 9; k++) {
      const a = x + ((rand() * 3) | 0) - 1, b = z + ((rand() * 3) | 0) - 1, yy = y + 1 + ((rand() * 2) | 0), j = a | (b << 4) | (yy << 8);
      if (c.data[j] !== B.AIR && c.data[j] !== B.BEDROCK) c.data[j] = B.GLOWSTONE;
    }
  }
}

/** Clusters of six-sided glass, one note each, slanted at the top. */
function glassPillars(g: LandGen, c: Chunk): void {
  squares(g, c, 0x7100, 11, 7, 0.5, (x, z, r) => {
    if (g.indexAt(x, z) !== GLASS) return;
    const foot = g.standAt(x, z, LOW_Y + 1, 70);
    if (foot < 0 || (foot <= HIGH_Y && r() < 0.5)) return;
    const tone = TONES[(r() * 5) | 0], big = r(), R = big < 0.25 ? 2 : 1, H = 5 + Math.floor(r() * r() * 22) + R * 4;
    hex(c, x, foot, z, R, H, r, tone);
    for (let k = 0; k < 2; k++) {
      const a = r() * 6.283, q = R + 1.6 + r(), sx = Math.round(x + Math.cos(a) * q), sz = Math.round(z + Math.sin(a) * q), sr = r(), sh = 2 + ((r() * H * 0.45) | 0), sf = g.standAt(sx, sz, LOW_Y + 1, 70);
      if (sf > 0 && Math.abs(sf - foot) < 4) hex(c, sx, sf, sz, sr < 0.3 ? 1 : 0, sh, r, tone);
    }
  });
}
function hex(c: Chunk, x: number, foot: number, z: number, R: number, H: number, r: () => number, id: number): void {
  const tx = (r() - 0.5) * 2.4, tz = (r() - 0.5) * 2.4;
  for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
    if (Math.abs(dx + dz) > R) continue;
    const h = Math.max(1, Math.round(H + dx * tx + dz * tz));
    for (let y = foot - 3; y < foot + h; y++) put(c, x + dx, y, z + dz, id, y < foot);
  }
}

/** Trees like chimneys: a mouth of fire at the top, another in the ground
 *  beside them; both breathe (game side: Places.ts). */
function chimneyTrees(g: LandGen, c: Chunk): void {
  squares(g, c, 0x7200, 13, 8, 0.7, (x, z, r) => {
    if (g.indexAt(x, z) !== HEARTH) return;
    const f = g.floorAt(x, z, 80);
    if (f < 0) return;
    let gap = 0;
    while (gap < 34 && g.densityAt(x, f + gap, z) <= 0) gap++;
    const H = Math.min(10 + ((r() * 8) | 0), gap - 9);
    if (H < 8) return;
    for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {
      const m = Math.max(Math.abs(dx), Math.abs(dz)), s = Math.abs(dx) + Math.abs(dz);
      // roots, a thick trunk, a lip round the mouth
      const top = m <= 1 ? (m === 0 ? H - 1 : s === 2 ? H - 1 : H) : s <= 3 ? 1 + ((hash3(g.seed ^ 0x7203, x + dx, 1, z + dz) * 3) | 0) : 0;
      for (let y = f - 3; y < f + top; y++) put(c, x + dx, y, z + dz, N.HEARTHWOOD, y < f || m <= 1);
    }
    put(c, x, f + H - 1, z, N.HEARTH_VENT, true);
    // the crown: a ragged ring to stand on, thinner above, tufts hanging below
    const R = 3 + (r() < 0.5 ? 1 : 0);
    for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
      const q = Math.hypot(dx, dz), h = hash3(g.seed ^ 0x7204, x + dx, f, z + dz);
      if (q < 1.5 || q > R + 0.3) continue;
      put(c, x + dx, f + H - 3, z + dz, N.HEARTH_CROWN);
      if (q < R - 0.4 || h < 0.3) put(c, x + dx, f + H - 2, z + dz, N.HEARTH_CROWN);
      if (h > 0.62) for (let k = 0; k < 1 + ((h * 40) | 0) % 3; k++) put(c, x + dx, f + H - 4 - k, z + dz, N.HEARTH_CROWN);
    }
    // the mouth in the ground, clear of the crown
    const a = ((r() * 8) | 0) * 0.785, vx = Math.round(x + Math.cos(a) * (R + 2)), vz = Math.round(z + Math.sin(a) * (R + 2)), vf = g.floorAt(vx, vz, 80);
    if (vf > 0 && Math.abs(vf - f) < 5) { put(c, vx, vf - 1, vz, N.HEARTH_VENT, true); for (const [dx, dz] of SIDES) if (hash3(g.seed ^ 0x7205, vx + dx, 1, vz + dz) < 0.7) put(c, vx + dx, vf - 1, vz + dz, N.HEARTHWOOD, true); }
  });
}
const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/** Moss-capped stems, green light under their gills. */
function giantCaps(g: LandGen, c: Chunk): void {
  squares(g, c, 0x7300, 15, 6, 0.55, (x, z, r) => {
    if (g.indexAt(x, z) !== MOSS || g.poolNoise(x, z) > 0.15) return;
    const f = g.floorAt(x, z, 70);
    if (f < 0 || g.densityAt(x, f + 15, z) > 0) return;
    const H = 4 + ((r() * 8) | 0), R = 2 + (H > 7 ? 2 : r() < 0.5 ? 1 : 0), lean = r() < 0.5 ? 1 : -1;
    for (let k = -2; k < H; k++) put(c, x + (k > H * 0.6 ? lean : 0), f + k, z, B.MUSHROOM_STEM, k < 0);
    const cx = x + lean;
    for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
      const q = Math.hypot(dx, dz);
      if (q > R + 0.35) continue;
      put(c, cx + dx, f + H, z + dz, N.GLOWMOSS);
      if (q < R - 0.9) put(c, cx + dx, f + H + 1, z + dz, N.GLOWMOSS);
      if (q > R - 0.6) put(c, cx + dx, f + H - 1, z + dz, N.GLOWMOSS);
      else if (q > 0.5 && hash3(g.seed ^ 0x7304, cx + dx, 1, z + dz) < 0.3) put(c, cx + dx, f + H - 1, z + dz, N.GLASS_4);
    }
  });
}

/** Where a skeleton lies, for its treasure and for the fragments. */
export interface Skeleton { x: number; y: number; z: number; alongX: boolean; len: number; tall: number; head: 1 | -1 }
export function skeletonIn(g: LandGen, x: number, z: number, r: () => number): Skeleton | null {
  if (g.indexAt(x, z) !== BONE) return null;
  const y = g.floorAt(x, z, 70);
  if (y < 0 || y > DRY_Y + 12 || g.densityAt(x, y + 18, z) > 0) return null;
  const len = 34 + ((r() * 12) | 0), tall = 11 + ((r() * 4) | 0), first = r() < 0.5, head = r() < 0.5 ? 1 : -1;
  // it lies where the ground is level enough from tail to skull
  for (const alongX of [first, !first]) {
    let ok = true;
    for (const a of [-(len >> 1) * head, -(len >> 2) * head, (len >> 2) * head, ((len >> 1) + 6) * head]) {
      const px = alongX ? x + a : x, pz = alongX ? z : z + a, f = g.floorAt(px, pz, 70);
      if (f < 0 || Math.abs(f - y) > 3 || g.indexAt(px, pz) !== BONE) { ok = false; break; }
    }
    if (ok) return { x, y, z, alongX, len, tall, head };
  }
  return null;
}
/** A giant's bones: the spine is a bridge, the ribs a hall, the skull a small maze. */
function skeletons(g: LandGen, c: Chunk): void {
  squares(g, c, 0x7400, 48, 34, 1, (x, z, r) => {
    const s = skeletonIn(g, x, z, r);
    if (!s) return;
    const at = (a: number, y: number, p: number, id: number, force = true): void => put(c, s.alongX ? s.x + a : s.x + p, y, s.alongX ? s.z + p : s.z + a, id, force && y >= s.y - 2);
    const half = s.len >> 1, spine = (k: number): number => s.y + Math.round(s.tall * Math.pow(Math.sin(Math.PI * (0.1 + 0.82 * k)), 0.7));
    for (let q = 0; q <= s.len; q++) {
      const k = q / s.len, a = (q - half) * s.head, y = spine(k); // k 0 = tail, 1 = neck
      for (let p = -1; p <= 1; p++) at(a, y, p, N.GIANT_BONE);
      if (q % 3 === 0) { at(a, y + 1, 0, N.GIANT_BONE); at(a, y - 1, 0, N.GIANT_BONE); }
      if (k > 0.14 && k < 0.8 && q % 5 < 2) {
        const w = 4 + 6 * Math.sin((k - 0.1) * Math.PI * 1.25);
        for (let t = 0; t <= Math.PI; t += 0.05) {
          const p = Math.round(Math.cos(t) * w), yy = s.y - 1 + Math.round(Math.sin(t) * (y - s.y + 1));
          at(a, yy, p, N.GIANT_BONE);
          if (q % 5 === 0) at(a, yy, p + (p > 0 ? -1 : 1), N.GIANT_BONE); // thicker toward the inside
        }
      }
    }
    // the heart: a chest hung in the middle of the ribs
    const hq = Math.round(s.len * 0.46), ha = (hq - half) * s.head, hy = s.y + 4;
    for (let y = hy; y < spine(hq / s.len); y++) at(ha, y, 0, y < hy + 3 ? N.GLASS_1 : N.GIANT_BONE);
    for (const [da, dp] of SIDES) { at(ha + da, hy, dp, N.GLASS_1); at(ha + da, hy + 1, dp, N.GLASS_1); }
    at(ha, hy, 0, N.GIANT_BONE); at(ha + s.head, hy + 2, 0, N.GIANT_BONE); at(ha + s.head, hy + 3, 0, B.CHEST_LOOT);
    // the way up to it: broken ribs stacked as steps
    for (let k = 0; k < 6; k++) for (let y = s.y - 1; y < s.y + k; y++) at(ha + s.head * (k < 3 ? 7 - k : 4), y, k < 3 ? 0 : 3 - k + 0, N.GIANT_BONE);
    // the skull: a hollow egg with sockets, a jaw, and walls inside
    const ca = (half + 6) * s.head, cy = s.y + 4;
    for (let dy = -5; dy <= 5; dy++) for (let p = -5; p <= 5; p++) for (let da = -7; da <= 7; da++) {
      const e = (da / 7.2) ** 2 + (dy / 5.4) ** 2 + (p / 5.4) ** 2;
      if (e > 1 || cy + dy < s.y - 1) continue;
      const shell = ((Math.abs(da) + 1) / 7.2) ** 2 + ((Math.abs(dy) + 1) / 5.4) ** 2 + ((Math.abs(p) + 1) / 5.4) ** 2 > 1, front = da * s.head;
      const socket = front > 3 && Math.abs(p) > 1 && Math.abs(p) < 4 && dy > 0 && dy < 4, mouth = front > 2 && dy < -1 && Math.abs(p) < 3, nape = front < -5 && Math.abs(p) < 2 && dy < 0;
      if (socket || mouth || nape) { if (cy + dy >= s.y) at(ca + da, cy + dy, p, B.AIR); }
      else if (shell || cy + dy === s.y - 1) at(ca + da, cy + dy, p, N.GIANT_BONE);
      else at(ca + da, cy + dy, p, dy < 2 && (front === -2 ? p !== 3 : front === 1 && dy < 2 ? p !== -3 : false) ? N.GIANT_BONE : B.AIR);
    }
    for (let p = -2; p <= 2; p += 2) at(ca + 6 * s.head, s.y, p, N.GIANT_BONE); // teeth
    at(ca - s.head, s.y, 0, B.CHEST_LOOT);
    at(ca - s.head, cy + 3, 0, N.GLASS_0);
  });
}

/** Lava running up a cliff, and an old platform hanging above where it ends. */
export interface Fall { x: number; z: number; y0: number; y1: number; dx: number; dz: number }
export function fallIn(g: LandGen, x: number, z: number): Fall | null {
  if (g.indexAt(x, z) !== UPFLOW) return null;
  const foot = g.standAt(x, z, LOW_Y - 6, 62);
  if (foot < 0) return null;
  for (const [dx, dz] of SIDES) {
    // the wall must be near and tall, the shaft in front of it open
    let k = 0;
    while (k < 7 && g.densityAt(x + dx * (k + 1), foot + 11, z + dz * (k + 1)) <= 0) k++;
    if (k >= 7 || k < 1) continue;
    const fx = x + dx * k, fz = z + dz * k, y0 = g.standAt(fx, fz, foot - 1, foot + 11);
    if (y0 < 0) continue;
    let y1 = y0;
    while (y1 < 104 && g.densityAt(fx, y1, fz) <= 0 && (y1 < y0 + 10 || g.densityAt(fx + dx * 2, y1 - 3, fz + dz * 2) > 0)) y1++;
    if (y1 - y0 < 12 || g.densityAt(fx, y1 + 7, fz) > 0) continue;
    return { x: fx, z: fz, y0, y1, dx, dz };
  }
  return null;
}
function falls(g: LandGen, c: Chunk): void {
  squares(g, c, 0x7500, 14, 18, 0.95, (x, z, r) => {
    const f = fallIn(g, x, z);
    if (!f) return;
    const wide = 1 + ((r() * 3) | 0);
    for (let p = -1; p <= wide; p++) {
      const X = f.x + f.dz * p, Z = f.z + f.dx * p;
      for (let y = f.y0 - 1; y < f.y1; y++) {
        if (y < f.y0) put(c, X, y, Z, y > HIGH_Y ? B.LAVA : N.TIDE, true);
        else put(c, X, y, Z, N.UPFLOW);
      }
      // room to fly out of the top
      for (let q = 0; q < 7; q++) for (let y = Math.max(DRY_Y, f.y1 - (q ? 1 : 0)); y < f.y1 + 9; y++) put(c, X - f.dx * q, y, Z - f.dz * q, B.AIR, true);
    }
    // the platform: off to the open side, a jump from the top of the flow
    const px = f.x - f.dx * 7, pz = f.z - f.dz * 7, py = f.y1 - 1;
    for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) {
      const q = Math.hypot(dx, dz), h = hash3(g.seed ^ 0x7504, px + dx, py, pz + dz);
      if (q > 3.4 || (q > 2.4 && h < 0.3)) continue;
      put(c, px + dx, py, pz + dz, h < 0.6 ? N.FORGE_BRICK : N.COLUMN_ROCK);
      if (q < 2.2) for (let k = 1; k < 2 + h * 4; k++) put(c, px + dx, py - k, pz + dz, N.COLUMN_ROCK);
    }
    for (const [dx, dz] of [[-2, -2], [2, 2], [2, -2]]) for (let k = 1; k < 2 + hash3(g.seed ^ 0x7505, px + dx, 1, pz + dz) * 4; k++) put(c, px + dx, py + k, pz + dz, N.FORGE_BRICK);
    put(c, px, py + 1, pz, B.CHEST_LOOT);
  });
}
