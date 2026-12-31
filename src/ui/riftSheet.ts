// A rift on paper: the lie of its land flattened into one sheet and drawn the way
// that place would draw itself. The scroll is a scroll, seen from the side; the
// two cities are a sheet folded open along the edge between them; the tower is
// cut in half; the giant's room is a plan in pencil. What has not been walked yet
// stays blank. (Nothing in here knows about the page or the game: canvases only.)

import { LIGHT_COLOR } from '../engine/Blocks';
import { riftMap, homeOf, type RiftMap } from '../rifts/build';
import type { GateId } from '../rifts/places';
import type { Paint } from './mapData';

type Ctx = CanvasRenderingContext2D;
type RGB = [number, number, number];
export interface Camp { mark: string; name: string }
interface Kind {
  /** the sheet in blocks, and pixels to a block */
  U: number; V: number; K: number;
  /** a cell on the sheet, and how near to the viewer it is; null = not on it. `up` = -1: standing on the ceiling */
  flat(x: number, y: number, z: number, up?: number): [number, number, number] | null;
  /** where someone who stands there shows (by itself, where the land would) */
  stand?(x: number, y: number, z: number, up?: number): [number, number, number] | null;
  /** the other side of the same place, seen at the same time */
  twin?(v: number): number;
  /** how far around you the sheet fills in, in blocks */
  sight: number;
  /** colour behind it, and of the writing on it */
  back: string; ink: string;
  camps: Camp[];
  draw(c: Ctx, g: Grid, k: Kind): void;
  ground(c: Ctx, w: number, h: number): void;
}
/** What lies nearest in every cell of the sheet. */
interface Grid { U: number; V: number; id: Uint16Array; near: Int16Array; paint: Paint }

const dice = (s: number): (() => number) => () => { s = (Math.imul(s, 1103515245) + 12345) >>> 0; return (s >>> 8) / 0xffffff; };
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
/** Colour the sheet cell by cell; `f` gives colour and cover, or null. */
function cells(c: Ctx, g: Grid, K: number, f: (u: number, v: number, id: number, i: number) => [RGB, number] | null, deckle = 0): void {
  const im = c.createImageData(g.U * K, g.V * K), d = im.data, r = dice(77);
  for (let v = 0; v < g.V; v++) for (let u = 0; u < g.U; u++) {
    const i = v * g.U + u, p = f(u, v, g.id[i], i);
    if (!p) continue;
    const [q, a] = p;
    for (let y = 0; y < K; y++) for (let x = 0; x < K; x++) { const o = ((v * K + y) * g.U * K + u * K + x) * 4, n = 1 + (r() - 0.5) * deckle; d[o] = q[0] * n; d[o + 1] = q[1] * n; d[o + 2] = q[2] * n; d[o + 3] = a * 255; }
  }
  const t = document.createElement('canvas'); t.width = g.U * K; t.height = g.V * K;
  t.getContext('2d')!.putImageData(im, 0, 0);
  c.drawImage(t, 0, 0);
}
const at = (g: Grid, u: number, v: number): number => (u < 0 || v < 0 || u >= g.U || v >= g.V ? 0 : g.id[v * g.U + u]);
/** a line along every edge between something and nothing, or a drop of more than `step` */
function rims(c: Ctx, g: Grid, K: number, col: string, step: number, w = 1): void {
  c.fillStyle = col;
  for (let v = 0; v < g.V; v++) for (let u = 0; u < g.U; u++) {
    const i = v * g.U + u;
    if (!g.id[i]) continue;
    const lower = (a: number, b: number): boolean => !at(g, a, b) || g.near[i] - g.near[b * g.U + a] > step;
    if (lower(u, v - 1)) c.fillRect(u * K, v * K, K, w); if (lower(u, v + 1)) c.fillRect(u * K, (v + 1) * K - w, K, w);
    if (lower(u - 1, v)) c.fillRect(u * K, v * K, w, K); if (lower(u + 1, v)) c.fillRect((u + 1) * K - w, v * K, w, K);
  }
}
/** a soft light on every lamp */
function lamps(c: Ctx, g: Grid, K: number, r: number, a: number): void {
  c.save(); c.globalCompositeOperation = 'lighter';
  for (let v = 0; v < g.V; v++) for (let u = 0; u < g.U; u++) {
    const l = LIGHT_COLOR.get(g.id[v * g.U + u]);
    if (!l || (u * 7 + v * 13) % 3) continue; // (rows of them: some speak for all)
    const x = (u + 0.5) * K, y = (v + 0.5) * K, m = Math.max(...l) || 1, q = l.map((n) => Math.round(n / m * 255)).join(), s = c.createRadialGradient(x, y, 0, x, y, r * K);
    s.addColorStop(0, `rgba(${q},${a})`); s.addColorStop(1, `rgba(${q},0)`); c.fillStyle = s; c.fillRect(x - r * K, y - r * K, r * 2 * K, r * 2 * K);
  }
  c.restore();
}

/** Faint mountains along the scroll, further off the higher they stand. */
function hills(c: Ctx, w: number, h: number): void {
  const r = dice(19);
  for (const [base, tall, a, col] of [[0.62, 0.34, 0.2, '96,120,126'], [0.86, 0.32, 0.22, '58,82,88']] as const) {
    const ph = [r() * 9, r() * 9, r() * 9];
    for (let x = 0; x < w; x += 2) {
      const t = x / h, y = h * (base - tall * Math.max(0, 0.3 + 0.36 * Math.sin(t * 1.9 + ph[0]) + 0.24 * Math.abs(Math.sin(t * 4.3 + ph[1])) + 0.05 * Math.sin(t * 17 + ph[2]))), g = c.createLinearGradient(0, y, 0, y + h * tall);
      g.addColorStop(0, `rgba(${col},${a})`); g.addColorStop(0.25, `rgba(${col},${a * 0.45})`); g.addColorStop(1, `rgba(${col},0)`); c.fillStyle = g; c.fillRect(x, y, 2, h * tall);
    }
  }
}
function grain(c: Ctx, w: number, h: number, n: number, light: string, dark: string): void { const r = dice(5); for (let i = 0; i < n; i++) { c.fillStyle = r() < 0.5 ? light : dark; c.fillRect(r() * w, r() * h, 3 + r() * 26, 1); } }
function grid(c: Ctx, w: number, h: number, step: number, col: string, bold: string): void { for (let i = 0, k = 0; i < Math.max(w, h); i += step, k++) { c.fillStyle = k % 5 ? col : bold; if (i < w) c.fillRect(i, 0, 1, h); if (i < h) c.fillRect(0, i, w, 1); } }

export const SHEETS: Record<GateId, Kind> = {
  // right to left, as a scroll is read
  ink: {
    U: 1440, V: 124, K: 2, sight: 30, back: '#ece2ca', ink: '#3a2f26',
    flat: (x, y, z) => { const v = 160 - y; return v < 0 || v >= 124 ? null : [x + 96, v, 64 - Math.abs(z - 8)]; },
    camps: [{ mark: 'start', name: 'The Ferry' }, { mark: 'camp:bamboo', name: 'The Bamboo' }, { mark: 'camp:falls', name: 'The Falls' }, { mark: 'camp:cloud', name: 'The Sea of Cloud' }, { mark: 'camp:gate', name: 'The Dragon Gate' }, { mark: 'camp:dragon', name: 'The Ink Dragon' }],
    ground(c, w, h) {
      const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#e6dabc'); g.addColorStop(0.5, '#f3ebd6'); g.addColorStop(1, '#ddd0b0'); c.fillStyle = g; c.fillRect(0, 0, w, h);
      grain(c, w, h, w / 3, 'rgba(255,252,240,0.16)', 'rgba(120,96,60,0.07)');
    },
    draw(c, g, k) {
      hills(c, g.U * k.K, g.V * k.K);
      // land as a wet brush leaves it: dark along the top, colour under it, gone at the foot
      const deep = new Int16Array(g.U);
      cells(c, g, k.K, (u, v, id) => {
        if (!id) { deep[u] = 0; return null; }
        if (deep[u] > 2 && at(g, u - 1, v) && at(g, u + 1, v) && !(at(g, u - 1, v - 1) && at(g, u + 1, v - 1))) deep[u] = 1; // (a trunk goes into the ground: the ground begins here)
        const thin = !(at(g, u - 3, v) && at(g, u - 2, v)) && !(at(g, u + 3, v) && at(g, u + 2, v)) && !(at(g, u - 2, v) && at(g, u + 2, v));
        if (thin && deep[u] > 7) deep[u] = 7; // (trunks and posts keep their ink to the foot)
        const t = deep[u]++, col = g.paint.colorOf(id), grey = (col[0] + col[1] + col[2]) / 3, body = mix([grey * 0.72, grey * 0.76, grey * 0.8], [col[0] * 0.86, col[1] * 0.92, col[2] * 0.9], 0.72);
        const side = !at(g, u - 1, v) || !at(g, u + 1, v);
        if (t === 0 || (side && t < 9)) return [[34, 38, 44], 0.88 - t * 0.06];
        return t > 17 ? null : [body, 0.86 * (1 - t / 18)];
      }, 0.16);
    },
  },
  // two streets that face each other, folded open along the edge they share
  city: {
    U: 704, V: 136, K: 4, sight: 22, back: '#14162a', twin: (v) => 135 - v, ink: '#f3dcae',
    flat: (x, y, z, up) => { const w = x - 16; if (w < 0 || w > 63) return null; const hi = up ? up < 0 : y >= 57; return hi ? [383 - z, 63 - w, 200 - y] : [383 - z, 72 + w, y]; },
    camps: [{ mark: 'start', name: 'The Broken Bridge' }, { mark: 'camp:market', name: 'The Night Market' }, { mark: 'camp:gate', name: 'The Market Gate' }, { mark: 'camp:water', name: 'The Waterway' }, { mark: 'camp:fort', name: 'The Gatehouse' }, { mark: 'camp:court', name: 'The Courtyard' }],
    ground(c, w, h) {
      const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#1a1c38'); g.addColorStop(0.5, '#3a2440'); g.addColorStop(1, '#141830'); c.fillStyle = g; c.fillRect(0, 0, w, h);
      const r = dice(3); for (let i = 0; i < w * h / 5200; i++) { c.fillStyle = `rgba(255,230,190,${0.12 + r() * 0.4})`; c.fillRect(r() * w | 0, r() * h | 0, 2, 2); }
    },
    draw(c, g, k) {
      cells(c, g, k.K, (u, v, id, i) => {
        if (!id) return null;
        const col = g.paint.colorOf(id), h = v < 68 ? g.near[i] - 84 : g.near[i] - 38; // how high it stands over its street
        return [mix([26, 26, 52], [col[0] * 0.95, col[1] * 0.86, col[2] * 0.82], Math.max(0.34, Math.min(0.92, 0.46 + h * 0.035))), 1];
      }, 0.1);
      rims(c, g, k.K, 'rgba(12,10,26,0.62)', 2); rims(c, g, k.K, '#d6a24c', 60);
      lamps(c, g, k.K, 5, 0.26);
    },
  },
  // the tower cut down the middle
  clock: {
    U: 96, V: 132, K: 7, sight: 24, back: '#142430', ink: '#f0d9a4',
    flat: (x, y, z) => (z > 1 || y > 131 ? null : [x + 48, 131 - y, z + 60]),
    stand: (x, y) => (y > 131 ? null : [x + 48, 131 - y, 0]), // (whoever is in the half that was cut away shows all the same)
    camps: [{ mark: 'start', name: 'The Hall' }, { mark: 'camp:glass', name: 'The Glasshouse' }, { mark: 'camp:candle', name: 'The Candle Gallery' }, { mark: 'camp:gear', name: 'The Gear Well' }, { mark: 'camp:face', name: 'The Great Face' }],
    ground(c, w, h) {
      c.fillStyle = '#142430'; c.fillRect(0, 0, w, h); grid(c, w, h, 14, 'rgba(140,190,210,0.05)', 'rgba(140,190,210,0.12)');
      c.strokeStyle = 'rgba(212,166,84,0.12)'; c.lineWidth = 3; // wheels on the drawing board
      for (const [x, y, r] of [[0.12, 0.2, 0.17], [0.9, 0.62, 0.24], [0.16, 0.86, 0.13]]) { const R = r * w; c.beginPath(); c.arc(x * w, y * h, R, 0, 7); c.stroke(); c.beginPath(); c.arc(x * w, y * h, R * 0.3, 0, 7); c.stroke(); for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; c.beginPath(); c.moveTo(x * w + Math.cos(a) * R, y * h + Math.sin(a) * R); c.lineTo(x * w + Math.cos(a) * R * 1.1, y * h + Math.sin(a) * R * 1.1); c.stroke(); } }
    },
    draw(c, g, k) {
      cells(c, g, k.K, (_u, _v, id, i) => {
        if (!id) return null;
        const col = g.paint.colorOf(id), near = g.near[i];
        if (near > 59) return [mix([206, 158, 76], col as RGB, 0.32), 1]; // where the cut goes through
        return [mix([20, 38, 50], [col[0] * 1.05, col[1], col[2]], Math.max(0.2, 0.86 - (59 - near) * 0.017)), 1];
      }, 0.06);
      rims(c, g, k.K, 'rgba(8,16,22,0.7)', 3); rims(c, g, k.K, 'rgba(255,226,160,0.5)', 200);
      lamps(c, g, k.K, 5, 0.3);
    },
  },
  // the floor of the room, in pencil and a little wash
  giant: {
    U: 168, V: 176, K: 5, sight: 27, back: '#e9e3d2', ink: '#3d3a4a',
    flat: (x, y, z) => (x > 151 || y > 112 ? null : [x + 16, z + 16, y]),
    camps: [{ mark: 'start', name: 'The Gap Under the Door' }, { mark: 'camp:rug', name: 'The Rug' }, { mark: 'camp:desk', name: 'The Desk' }, { mark: 'camp:shelf', name: 'The Shelf' }, { mark: 'camp:nest', name: "The Cat's Corner" }],
    ground(c, w, h) { c.fillStyle = '#ece6d6'; c.fillRect(0, 0, w, h); grid(c, w, h, 20, 'rgba(70,96,150,0.12)', 'rgba(70,96,150,0.24)'); grain(c, w, h, 260, 'rgba(255,255,255,0.3)', 'rgba(110,96,70,0.07)'); },
    draw(c, g, k) {
      cells(c, g, k.K, (u, v, id, i) => {
        if (!id) return null;
        const col = g.paint.colorOf(id), y = g.near[i], hatch = y > 46 && (u * k.K + v * k.K) % 15 < 5 ? 0.9 : 1, t = Math.min(1, Math.max(0, (y - 36) / 40));
        return [mix([250, 243, 226], [col[0] * hatch, col[1] * hatch, col[2] * hatch], 0.34 + t * 0.34), 0.94];
      }, 0.07);
      rims(c, g, k.K, 'rgba(52,48,66,0.42)', 0); rims(c, g, k.K, '#38344a', 6, 2);
    },
  },
};

/** Where a place in the rift is on its sheet, in cells. */
export function onSheet(id: GateId, at: { x: number; y: number; z: number; up?: number }): [number, number, number] | null {
  const k = SHEETS[id];
  return (k.stand ?? k.flat)(Math.floor(at.x), Math.floor(at.y), Math.floor(at.z), at.up ?? 1);
}

/** Every solid thing of the map onto the sheet, the nearest on top. */
function flatten(m: RiftMap, k: Kind, paint: Paint): Grid {
  const { U, V } = k, id = new Uint16Array(U * V), near = new Int16Array(U * V).fill(-1);
  for (const [key, c] of m.chunks) {
    const j = key.indexOf(','), X = +key.slice(0, j) * 16, Z = +key.slice(j + 1) * 16;
    for (let i = 0; i < c.length; i++) {
      const b = c[i];
      if (!b) continue;
      const p = k.flat(X + (i & 15), i >> 8, Z + ((i >> 4) & 15));
      if (!p || p[0] < 0 || p[0] >= U || p[1] < 0 || p[1] >= V) continue;
      const o = p[1] * U + p[0];
      if (p[2] > near[o]) { near[o] = p[2]; id[o] = b; }
    }
  }
  return { U, V, id, near, paint };
}

const CELL = 4;
/** Which part of each sheet has been walked: a bit for every 4 by 4 blocks. */
export class Walked {
  private bits = new Map<GateId, Uint8Array>();
  version = 1;
  private t = 0;
  private of(id: GateId): Uint8Array { let b = this.bits.get(id); if (!b) { const k = SHEETS[id]; this.bits.set(id, b = new Uint8Array(Math.ceil(Math.ceil(k.U / CELL) * Math.ceil(k.V / CELL) / 8))); } return b; }
  /** You are here: fill in what is round about. */
  see(id: GateId, x: number, y: number, z: number, up = 1): void {
    const p = onSheet(id, { x, y, z, up });
    if (p) this.both(id, p[0], p[1]);
  }
  private both(id: GateId, u: number, v: number): void { const t = SHEETS[id].twin; this.round(id, u, v); if (t) this.round(id, u, t(v)); }
  private round(id: GateId, u: number, v: number): void {
    const k = SHEETS[id], b = this.of(id), W = Math.ceil(k.U / CELL), H = Math.ceil(k.V / CELL), R = k.sight / CELL, cu = u / CELL, cv = v / CELL;
    for (let j = Math.max(0, Math.floor(cv - R)); j <= Math.min(H - 1, cv + R); j++) for (let i = Math.max(0, Math.floor(cu - R)); i <= Math.min(W - 1, cu + R); i++) {
      if ((i + 0.5 - cu) ** 2 + (j + 0.5 - cv) ** 2 > R * R) continue;
      const n = j * W + i;
      if (!(b[n >> 3] & (1 << (n & 7)))) { b[n >> 3] |= 1 << (n & 7); this.version++; }
    }
  }
  /** While inside, a few times a second. */
  tick(dt: number, id: GateId, x: number, y: number, z: number, up: number): void { if ((this.t -= dt) > 0) return; this.t = 0.3; this.see(id, x, y, z, up); }
  /** A run from before there was a sheet: the way between the camps that were reached. */
  way(id: GateId, camps: number): void {
    const k = SHEETS[id], m = riftMap(id);
    let was: [number, number, number] | null = null;
    for (const c of k.camps.slice(0, camps + 1)) {
      const s = m.all(c.mark)[0], p = s && onSheet(id, s);
      if (!p) continue;
      const n = was ? Math.ceil(Math.hypot(p[0] - was[0], p[1] - was[1]) / 6) : 0;
      for (let i = 0; i <= n; i++) { const t = n ? i / n : 1, q = was ?? p; this.both(id, q[0] + (p[0] - q[0]) * t, q[1] + (p[1] - q[1]) * t); }
      was = p;
    }
  }
  has(id: GateId): boolean { return this.bits.has(id); }
  /** The sheet's cover: opaque where you have been, soft at the edges. */
  cover(id: GateId): HTMLCanvasElement {
    const k = SHEETS[id], b = this.of(id), W = Math.ceil(k.U / CELL), H = Math.ceil(k.V / CELL), c = document.createElement('canvas'), x = c.getContext('2d')!;
    c.width = W; c.height = H;
    const im = x.createImageData(W, H), on = (i: number, j: number): number => { if (i < 0 || j < 0 || i >= W || j >= H) return 0; const n = j * W + i; return (b[n >> 3] >> (n & 7)) & 1; };
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { let s = 0; for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) s += on(i + p, j + q); im.data[(j * W + i) * 4 + 3] = on(i, j) ? 90 + s * 18.3 : 0; }
    x.putImageData(im, 0, 0);
    return c;
  }
  save(): Partial<Record<GateId, string>> | undefined { return this.bits.size ? Object.fromEntries([...this.bits].map(([k, b]) => [k, btoa(String.fromCharCode(...b))])) : undefined; }
  load(s: unknown): void {
    if (!s || typeof s !== 'object') return;
    for (const [k, v] of Object.entries(s)) {
      if (!(k in SHEETS) || typeof v !== 'string') continue;
      try { const b = atob(v), to = this.of(k as GateId); if (b.length === to.length) to.set(Uint8Array.from(b, (c) => c.charCodeAt(0))); } catch { /* damaged: filled in again on the way */ }
    }
    this.version++;
  }
}

const drawn = new Map<string, HTMLCanvasElement>();
/** The whole land, drawn once. `home`: as it is after the clear. */
function land(id: GateId, home: boolean, paint: Paint): HTMLCanvasElement {
  const key = `${id}${home ? '+' : ''}`, had = drawn.get(key);
  if (had) return had;
  const k = SHEETS[id], c = document.createElement('canvas');
  c.width = k.U * k.K; c.height = k.V * k.K;
  k.draw(c.getContext('2d')!, flatten(riftMap(home ? homeOf(id) : id), k, paint), k);
  if (drawn.size > 1) drawn.delete(drawn.keys().next().value!); // (two are plenty: they are large)
  drawn.set(key, c);
  return c;
}
/** The sheet as you know it. */
export function sheet(id: GateId, home: boolean, walked: Walked, paint: Paint): HTMLCanvasElement {
  const k = SHEETS[id], art = land(id, home, paint), c = document.createElement('canvas'), x = c.getContext('2d')!;
  c.width = art.width; c.height = art.height;
  x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
  x.drawImage(walked.cover(id), 0, 0, c.width, c.height);
  x.globalCompositeOperation = 'source-in';
  x.drawImage(art, 0, 0);
  x.globalCompositeOperation = 'destination-over';
  k.ground(x, c.width, c.height);
  return c;
}
export const forget = (): void => drawn.clear();
