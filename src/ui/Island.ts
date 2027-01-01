// The little island of the loading screen: the real ground around the place
// where the player will stand, cut out of the world and hung in the evening
// sky. Drawn block by block into a small picture of the same coarse pixels as
// the sky behind it, by a camera that is the game's own, so that flying down
// to it ends in the world itself.

import type { Atlas } from '../engine/Textures';
import type { Pose } from '../engine/arrival';
import { B, LEAF_BLOCKS, TINTED_TILES, def, hasDef } from '../engine/Blocks';
import { isLog } from '../engine/Canopy';

/** The world as the island reads it. */
export interface Land {
  ready(x: number, z: number): boolean;
  /** y of the highest block that counts */
  top(x: number, z: number): number;
  id(x: number, y: number, z: number): number;
  tint(x: number, z: number): [number, number, number];
}

const R = 16, S = R * 2 + 3, DEEP = 13;
const hash = (x: number, y: number): number => { let h = Math.imul(x + 31, 374761393) ^ Math.imul(y + 7, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
// -x +x -y +y -z +z: the normal, then the four corners, the texture's top left first
const DIRS: [number, number, number, number[]][] = [
  [-1, 0, 0, [0, 1, 0, 0, 1, 1, 0, 0, 1, 0, 0, 0]], [1, 0, 0, [1, 1, 1, 1, 1, 0, 1, 0, 0, 1, 0, 1]],
  [0, -1, 0, [0, 0, 1, 1, 0, 1, 1, 0, 0, 0, 0, 0]], [0, 1, 0, [0, 1, 0, 1, 1, 0, 1, 1, 1, 0, 1, 1]],
  [0, 0, -1, [1, 1, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0]], [0, 0, 1, [0, 1, 1, 1, 1, 1, 1, 0, 1, 0, 0, 1]],
];
const DAY = [0.6, 0.6, 0.45, 0.86, 0.72, 0.72];
type Tile = { full: Uint32Array; quarter: Uint32Array; one: number };

interface Face { x: number; y: number; z: number; d: number; tile: Tile; lit: number; shade: number; piece: number; to: number; ground: number }

interface Col { low: number; top: number; g: number; ids: Uint16Array; tint: [number, number, number] }
const NONE: Col = { low: 0, top: 0, g: 0, ids: new Uint16Array(0), tint: [1, 1, 1] };

export class Island {
  private cols: (Col | null)[] = [];
  private faces: Face[] = [];
  private tiles = new Map<string, Tile>();
  private have = new Set<number>();
  private land: Land | null = null;
  private ox = 0; private oz = 0; private y0 = 0;
  private builtAt = 0;
  /** how high it stands over the place where you start */
  high = 0;
  /** for each piece of ground: when it set out (ms), and how late it comes (0..1) */
  private born = new Float64Array(512);
  private order = new Float32Array(256);
  private buf = new Uint32Array(0);
  private depth = new Float32Array(0);
  private im: ImageData | null = null;
  /** the evening sun, over the left shoulder of the first view */
  private sun = [-0.8, 0.34, 0.5];

  constructor(private atlas: Atlas) {
    for (let i = 0; i < 256; i++) { const x = (i & 15) - 4.5, z = (i >> 4) - 4.5; this.order[i] = Math.min(1, Math.hypot(x, z) / 5.4 * 0.72 + hash(i, 5) * 0.28); }
  }

  get any(): boolean { return this.faces.length > 0; }

  reset(): void { this.faces = []; this.cols = []; this.have.clear(); this.land = null; this.born.fill(0); this.builtAt = 0; }

  setLand(x: number, y: number, z: number, yaw: number, land: Land): void {
    this.ox = Math.floor(x) - R - 1; this.oz = Math.floor(z) - R - 1; this.y0 = Math.floor(y); this.land = land;
    const a = yaw + 0.9 + 1.9; // (the light comes in from the left)
    this.sun = [Math.sin(a) * 0.93, 0.36, Math.cos(a) * 0.93];
  }

  /** Take in what has been made of the world since the last look. */
  poll(now: number, hurry = false): void {
    const l = this.land;
    if (!l || (!hurry && now - this.builtAt < 220)) return;
    let fresh = false;
    for (let cz = this.oz >> 4; cz <= (this.oz + S - 1) >> 4; cz++) for (let cx = this.ox >> 4; cx <= (this.ox + S - 1) >> 4; cx++) {
      const key = cx * 4096 + cz;
      if (!this.have.has(key) && l.ready(cx * 16, cz * 16)) { this.have.add(key); fresh = true; }
    }
    if (fresh) { this.builtAt = now; this.build(l); }
  }

  /** One column of it, read once: null while its chunk is missing. */
  private column(l: Land, x: number, z: number): Col | null {
    const wx = this.ox + x, wz = this.oz + z, r = Math.hypot(x - R - 1, z - R - 1) + Math.sin(Math.atan2(z - R - 1, x - R - 1) * 5 + 1) * 0.9 + hash(wx, wz) * 1.1;
    if (r > R - 0.6) return NONE;
    if (!l.ready(wx, wz)) return null;
    const top = Math.min(l.top(wx, wz), this.y0 + 22);
    let y = top;
    for (; y > this.y0 - 30; y--) { const id = l.id(wx, y, wz); if (id !== B.AIR && !LEAF_BLOCKS.has(id) && !isLog(id) && hasDef(id) && (def(id).solid || def(id).liquid)) break; }
    const low = Math.round(Math.min(this.y0, y) - 1 - DEEP * (1 - (r / R) ** 2) ** 0.8 - hash(wx >> 1, wz >> 1) * 2.5);
    if (y <= low) return NONE;
    const ids = new Uint16Array(top - low + 1);
    for (let q = low; q <= top; q++) { const id = l.id(wx, q, wz); if (id !== B.AIR && hasDef(id) && (def(id).solid || def(id).liquid) && def(id).faces) ids[q - low] = id; }
    return { low, top, g: y, ids, tint: l.tint(wx, wz) };
  }

  private build(l: Land): void {
    let min = 1e9, max = -1e9;
    for (let z = 0; z < S; z++) for (let x = 0; x < S; x++) {
      const i = z * S + x, c = this.cols[i] ??= this.column(l, x, z);
      if (c && c !== NONE) { min = Math.min(min, c.low); max = Math.max(max, c.top); }
    }
    this.faces = [];
    if (max < min) return;
    this.high = max - this.y0;
    const H = max - min + 1, grid = new Uint16Array(S * S * H), at = (x: number, y: number, z: number): number => (x < 0 || z < 0 || x >= S || z >= S || y < min || y > max ? 0 : grid[((y - min) * S + z) * S + x]);
    // (a crown whose trunk stands outside the cut would hang in the air)
    const trunk = this.cols.map((c) => !!c && c.ids.some((id) => isLog(id)));
    const held = (i: number): boolean => { for (let z = -4; z <= 4; z++) for (let x = -4; x <= 4; x++) if (Math.abs(x) + Math.abs(z) < 7 && trunk[i + z * S + x] && (i % S) + x >= 0 && (i % S) + x < S) return true; return false; };
    for (let i = 0; i < S * S; i++) {
      const c = this.cols[i]; if (!c || c === NONE) continue;
      const h = held(i);
      for (let q = 0; q < c.ids.length; q++) if (h || !LEAF_BLOCKS.has(c.ids[q])) grid[(c.low + q - min) * S * S + i] = c.ids[q];
    }
    const plant = (id: number): boolean => LEAF_BLOCKS.has(id) || isLog(id), [sx, sy, sz] = this.sun;
    const pieceOf = (x: number, z: number, id: number): number => (((z + Math.floor(hash(x >> 2, 3) * 3)) >> 2) * 16 + ((x + Math.floor(hash(z >> 2, 9) * 3)) >> 2)) + (plant(id) ? 256 : 0);
    for (let z = 0; z < S; z++) for (let x = 0; x < S; x++) {
      const col = this.cols[z * S + x]; if (!col || col === NONE) continue;
      const tint = col.tint;
      for (let y = col.low; y <= col.top; y++) {
        const id = at(x, y, z); if (!id) continue;
        const f = def(id).faces!, piece = pieceOf(x, z, id), liquid = def(id).liquid;
        for (let d = 0; d < 6; d++) {
          const [nx, ny, nz] = DIRS[d], n = at(x + nx, y + ny, z + nz), other = n ? pieceOf(x + nx, z + nz, n) : piece;
          if (n && (other === piece || liquid)) continue;
          // does the low sun reach it?
          let lit = Math.max(0, nx * sx + ny * sy + nz * sz);
          for (let q = 1; lit && q < 20; q++) if (at(Math.floor(x + 0.5 + nx * 0.6 + sx * q), Math.floor(y + 0.5 + ny * 0.6 + sy * q), Math.floor(z + 0.5 + nz * 0.6 + sz * q))) lit = 0;
          // corners and the shade under trees
          const up = d === 2 ? 0 : (at(x + nx, y + ny + 1, z + nz) ? 0.2 : 0) + (at(x + nx, y + ny + 3, z + nz) ? 0.12 : 0);
          const deep = Math.min(0.45, Math.max(0, col.g - y) * 0.035);
          this.faces.push({ x: this.ox + x, y, z: this.oz + z, d, tile: this.tile(d === 3 ? f.top : d === 2 ? f.bottom : f.sides, tint), lit, shade: (1 - up) * (1 - deep) * (0.93 + hash(x * 7 + d, y * 13 + z) * 0.14), piece, to: n ? other : -1, ground: col.g + 1 });
        }
      }
    }
  }

  private tile(name: string, tint: [number, number, number]): Tile {
    const tinted = TINTED_TILES.has(name), key = tinted ? `${name}|${tint.map((v) => Math.round(v * 12)).join()}` : name, old = this.tiles.get(key);
    if (old) return old;
    const full = new Uint32Array(256).fill(0xff777777), [tr, tg, tb] = tinted ? tint : [1, 1, 1], under = [tr * 62, tg * 74, tb * 46];
    try {
      const d = this.atlas.tileCanvas(name).getContext('2d')!.getImageData(0, 0, 16, 16).data;
      for (let i = 0; i < 256; i++) { const a = d[i * 4 + 3] / 255, c = (q: number, t: number): number => Math.min(255, d[i * 4 + q] * t * a + under[q] * (1 - a)); full[i] = (255 << 24) | (c(2, tb) << 16) | (c(1, tg) << 8) | c(0, tr); }
    } catch { /* plain grey */ }
    const mean = (x0: number, y0: number, n: number): number => { let r = 0, g = 0, b = 0; for (let y = y0; y < y0 + n; y++) for (let x = x0; x < x0 + n; x++) { const c = full[y * 16 + x]; r += c & 255; g += (c >> 8) & 255; b += (c >> 16) & 255; } const k = n * n; return (255 << 24) | ((b / k) << 16) | ((g / k) << 8) | (r / k); };
    const quarter = new Uint32Array(16); for (let i = 0; i < 16; i++) quarter[i] = mean((i & 3) * 4, (i >> 2) * 4, 4);
    const t = { full, quarter, one: mean(0, 0, 16) };
    this.tiles.set(key, t);
    return t;
  }

  /** `grown`: how much of it may be there (0..1); `day`: 0 in the evening light, 1 in the world's own. */
  draw(cv: HTMLCanvasElement, cam: Pose, fov: number, drop: number, grown: number, day: number, now: number, still: boolean): void {
    const W = cv.width, H = cv.height, n = W * H, g = cv.getContext('2d')!;
    if (this.buf.length !== n || !this.im) { this.im = g.createImageData(W, H); this.buf = new Uint32Array(this.im.data.buffer); this.depth = new Float32Array(n); }
    this.buf.fill(0); this.depth.fill(0);
    const B32 = this.buf, Z = this.depth, f = H / 2 / Math.tan(fov * Math.PI / 360), sy = Math.sin(cam.yaw), cy = Math.cos(cam.yaw), sp = Math.sin(cam.pitch), cp = Math.cos(cam.pitch), mx = W / 2, my = H / 2 - drop * H;
    // which pieces are on their way, and how far
    const going = new Float32Array(512), dy = new Float32Array(512);
    for (let p = 0; p < 512; p++) {
      const o = this.order[p & 255] * 0.8 + (p > 255 ? 0.18 : 0);
      if (grown < o && !this.born[p]) { going[p] = 0; continue; }
      this.born[p] ||= now;
      const t = Math.min(1, (now - this.born[p]) / (p > 255 ? 420 : 760));
      going[p] = t; const e = 1 - (1 - t) ** 3;
      dy[p] = p > 255 ? e + Math.sin(t * Math.PI) * 0.12 : still ? 0 : (e - 1) * 15 + Math.sin(t * Math.PI * 2) * (1 - t) * 1.6;
    }
    const px = new Float32Array(4), py = new Float32Array(4), pw = new Float32Array(4);
    for (const q of this.faces) {
      const t = going[q.piece]; if (t <= 0) continue;
      if (q.to >= 0 && t >= 1 && going[q.to] >= 1) continue;
      const root = q.piece & 255, groundT = q.piece > 255 ? going[root] : t; if (groundT <= 0) continue;
      const base = q.piece > 255 ? dy[root] : dy[q.piece], grow = q.piece > 255 ? dy[q.piece] : 1, D = DIRS[q.d], c = D[3];
      const Y = (y: number): number => (grow === 1 ? y : q.ground + (y - q.ground) * grow) + base;
      // turned away?
      const ax = q.x + c[0] - cam.x, ay = Y(q.y + c[1]) - cam.y, az = q.z + c[2] - cam.z;
      if (ax * D[0] + ay * D[1] + az * D[2] >= 0) continue;
      let out = false;
      for (let i = 0; i < 4; i++) {
        const x = q.x + c[i * 3] - cam.x, y = Y(q.y + c[i * 3 + 1]) - cam.y, z = q.z + c[i * 3 + 2] - cam.z;
        const a = x * cy - z * sy, b = -x * sy - z * cy, fwd = b * cp + y * sp, up = y * cp - b * sp;
        if (fwd < 0.3) { out = true; break; }
        pw[i] = 1 / fwd; px[i] = mx + a * f * pw[i]; py[i] = my - up * f * pw[i];
      }
      if (out) continue;
      const size = f * pw[0], k = q.shade, L = q.lit * 1.3, top = q.d === 3 ? 1 : q.d === 2 ? 0.45 : 0.72, e = 1 - day, dl = DAY[q.d] * day;
      const lr = ((0.43 * top + L) * e + dl) * k * 256 | 0, lg = ((0.4 * top + L * 0.7) * e + dl) * k * 256 | 0, lb = ((0.54 * top + L * 0.46) * e + dl) * k * 256 | 0;
      const T = q.tile, tex = size >= 11 ? T.full : size >= 4.5 ? T.quarter : null, N = size >= 11 ? 16 : 4, thin = t < 0.5 && q.piece < 256 ? t * 32 : 16;
      for (let h = 0; h < 2; h++) {
        const i = h ? 2 : 1, j = h ? 3 : 2, x0 = px[0], y0 = py[0], x1 = px[i], y1 = py[i], x2 = px[j], y2 = py[j], area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
        if (area === 0) continue;
        const xa = Math.max(0, Math.ceil(Math.min(x0, x1, x2) - 0.5)), xb = Math.min(W - 1, Math.floor(Math.max(x0, x1, x2) - 0.5)), ya = Math.max(0, Math.ceil(Math.min(y0, y1, y2) - 0.5)), yb = Math.min(H - 1, Math.floor(Math.max(y0, y1, y2) - 0.5));
        const inv = 1 / area, u1 = h ? 1 : 1, v1 = h ? 1 : 0, u2 = h ? 0 : 1, v2 = 1;
        for (let y = ya; y <= yb; y++) for (let x = xa; x <= xb; x++) {
          const X = x + 0.5 - x0, Yy = y + 0.5 - y0, b1 = (X * (y2 - y0) - Yy * (x2 - x0)) * inv, b2 = (Yy * (x1 - x0) - X * (y1 - y0)) * inv;
          if (b1 < -0.001 || b2 < -0.001 || b1 + b2 > 1.001) continue;
          const w = pw[0] + b1 * (pw[i] - pw[0]) + b2 * (pw[j] - pw[0]), o = y * W + x;
          if (w <= Z[o]) continue;
          const by = BAYER[(y & 3) * 4 + (x & 3)]; if (by >= thin) continue;
          Z[o] = w;
          let s = T.one;
          // (the texture follows the perspective, close to the ground it shows)
          if (tex) { const u = (b1 * u1 * pw[i] + b2 * u2 * pw[j]) / w, v = (b1 * v1 * pw[i] + b2 * v2 * pw[j]) / w; s = tex[Math.min(N - 1, Math.max(0, v * N | 0)) * N + Math.min(N - 1, Math.max(0, u * N | 0))]; }
          // few tones, and the step between two of them broken up
          const j4 = by, r = Math.min(255, ((s & 255) * lr >> 8) + j4) & 0xf0, gg = Math.min(255, (((s >> 8) & 255) * lg >> 8) + j4) & 0xf0, b = Math.min(255, (((s >> 16) & 255) * lb >> 8) + j4) & 0xf0;
          B32[o] = (255 << 24) | (b << 16) | (gg << 8) | r;
        }
      }
    }
    g.putImageData(this.im, 0, 0);
  }
}

// --- taking a picture away in the same coarse dots -----------------------------

const HOLES: (CanvasPattern | null)[] = [];
/** Take `q` (0..1) of a small canvas away, dot by dot. */
export function dissolve(cv: HTMLCanvasElement, q: number): void {
  const g = cv.getContext('2d')!, n = Math.round(Math.min(1, Math.max(0, q)) * 16);
  if (!n) return;
  if (n > 15) { g.clearRect(0, 0, cv.width, cv.height); return; }
  if (!HOLES[n]) {
    const c = document.createElement('canvas'); c.width = c.height = 4; const p = c.getContext('2d')!;
    for (let i = 0; i < 16; i++) if (BAYER[i] < n) p.fillRect(i & 3, i >> 2, 1, 1);
    HOLES[n] = p.createPattern(c, 'repeat');
  }
  g.save(); g.globalCompositeOperation = 'destination-out'; g.fillStyle = HOLES[n]!; g.fillRect(0, 0, cv.width, cv.height); g.restore();
}
