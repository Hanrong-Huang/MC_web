// What the interface is made of. Every panel, key and slot is painted at its own
// size, two screen pixels to one drawn pixel, so no two are quite alike and
// nothing is stretched. The stuff says what a thing is:
//
//   board   menus: worn planks held at the corners by rusty iron
//   cloth   the bag: waxed canvas, stitched, patched, hemmed with leather
//   paper   hints, lessons, recipes: pages torn from an explorer's notebook
//   key     something to press: one plank, two nails
//
// Moss-green paint marks the one key that goes on, copper what is chosen.
// Layout stays in the style sheets; skin.css only takes the old frames off.

export type C = [number, number, number];
export const hex = (s: string): C => { const n = parseInt(s.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
export const hash = (x: number, y: number, s: number): number => { let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 2147483629); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
/** smooth noise, 0..1 */
function soft(x: number, y: number, s: number): number {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hash(xi, yi, s), b = hash(xi + 1, yi, s), c = hash(xi, yi + 1, s), d = hash(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

export class Sheet {
  readonly d: Uint8ClampedArray;
  constructor(readonly w: number, readonly h: number) { this.d = new Uint8ClampedArray(w * h * 4); }
  on(x: number, y: number): boolean { return x >= 0 && y >= 0 && x < this.w && y < this.h && this.d[(y * this.w + x) * 4 + 3] > 0; }
  set(x: number, y: number, c: C, k = 1, a = 255): void {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (y * this.w + x) * 4, d = this.d;
    d[i] = c[0] * k; d[i + 1] = c[1] * k; d[i + 2] = c[2] * k; d[i + 3] = a;
  }
  mul(x: number, y: number, k: number): void { if (!this.on(x, y)) return; const i = (y * this.w + x) * 4, d = this.d; d[i] *= k; d[i + 1] *= k; d[i + 2] *= k; }
  /** lay a colour over what is there */
  over(x: number, y: number, c: C, a: number): void { if (!this.on(x, y)) return; const i = (y * this.w + x) * 4, d = this.d; d[i] += (c[0] - d[i]) * a; d[i + 1] += (c[1] - d[i + 1]) * a; d[i + 2] += (c[2] - d[i + 2]) * a; }
  cut(x: number, y: number): void { if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.d[(y * this.w + x) * 4 + 3] = 0; }
  /** the outermost pixels, in ink */
  outline(c: C): void {
    const edge: number[] = [];
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) if (this.on(x, y) && !(this.on(x - 1, y) && this.on(x + 1, y) && this.on(x, y - 1) && this.on(x, y + 1))) edge.push(x, y);
    for (let i = 0; i < edge.length; i += 2) this.set(edge[i], edge[i + 1], c);
  }
  url(big = 1): string {
    const c = document.createElement('canvas'); c.width = this.w; c.height = this.h;
    const x = c.getContext('2d')!, im = x.createImageData(this.w, this.h); im.data.set(this.d); x.putImageData(im, 0, 0);
    if (big > 1) {
      const b = document.createElement('canvas'), y = b.getContext('2d')!; b.width = this.w * big; b.height = this.h * big; y.imageSmoothingEnabled = false;
      y.drawImage(c, 0, 0, b.width, b.height); return `url(${b.toDataURL()})`;
    }
    return `url(${c.toDataURL()})`;
  }
}

const INK = hex('#15100c'), RUST: C[] = [hex('#7a4126'), hex('#6e3a24'), hex('#4b3329'), hex('#8c4f2c')], IRON = hex('#4a4540');

/** light falls from the upper left: what faces it is this much brighter, what turns away this much darker */
const LIT = 1.26, SHADE = 0.68;

/** one plank: long calm grain, a lit upper edge, a dark lower one, now and then a knot */
function plank(s: Sheet, x0: number, y0: number, w: number, h: number, base: C, seed: number, wear = 1): void {
  const tone = 0.95 + hash(seed, 1, 3) * 0.1;
  for (let y = 0; y < h; y++) {
    const line = 0.95 + hash(y, seed, 4) * 0.1; // a year of the tree
    for (let x = 0; x < w; x++) {
      const g = soft((x + seed * 31) / 26, (y + seed * 7) * 0.7, seed), f = hash((x + (y & 1) * 3) >> 3, y, seed);
      let k = tone * line * (0.9 + g * 0.18) * (f > 0.95 ? 0.9 : 1) * (1.05 - 0.1 * y / h);
      if (y === 0) k *= 1.2; else if (y === h - 1) k *= 0.6; else if (y === h - 2) k *= 0.88;
      if (wear && soft((x + seed * 5) / 14, y / 5, seed + 50) > 0.86) k *= 1.07;
      s.set(x0 + x, y0 + y, base, k);
    }
  }
  if (w > 60 && h > 9 && hash(seed, 2, 9) > 0.62) { // a knot: two rings and a dark heart
    const kx = x0 + 10 + Math.floor(hash(seed, 3, 9) * (w - 20)), ky = y0 + (h >> 1);
    for (let y = -2; y <= 2; y++) for (let x = -5; x <= 5; x++) { const d = Math.hypot(x / 2.2, y); if (d < 2.3) s.mul(kx + x, ky + y, d < 0.7 ? 0.62 : d < 1.4 ? 1.06 : 0.86); }
  }
}
function nail(s: Sheet, x: number, y: number): void { s.set(x, y, hex('#b29a7c')); s.set(x + 1, y, hex('#75624f')); s.set(x, y + 1, hex('#75624f')); s.set(x + 1, y + 1, hex('#2a1f17')); }

/** the frame round a panel: a raised strip, lit on two sides, with a fine groove inside it */
function strip(s: Sheet, c: C, n: number, seed: number): void {
  const { w, h } = s;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const e = Math.min(x, y, w - 1 - x, h - 1 - y); if (e > n + 1) continue;
    if (e > n) { s.mul(x, y, x - n - 1 === e - n - 1 + 0 || y === e ? 0.72 : 0.84); continue; } // its shadow on what it frames
    const up = y === e && x >= e && x <= w - 1 - e, left = x === e && y >= e && y <= h - 1 - e, along = up || y === h - 1 - e ? x : y;
    const k = (0.95 + soft(along / 24, e, seed) * 0.12) * (e === 1 ? (up || left ? LIT : 0.86) : e === n ? (up || left ? 0.74 : 1.14) : 1);
    s.set(x, y, c, k);
  }
}

/** worn boards in a frame, held at the corners by iron */
function board(w: number, h: number, seed: number, base = hex('#4b3a2b')): Sheet {
  const s = new Sheet(w, h), n = Math.max(1, Math.round(h / 15)), ph = h / n;
  for (let i = 0; i < n; i++) { const y = Math.round(i * ph); plank(s, 0, y, w, Math.round((i + 1) * ph) - y, base, seed * 13 + i); }
  // the light lies over the whole of it, brighter above and to the left
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) s.mul(x, y, 1.05 - 0.13 * (x / w * 0.4 + y / h * 0.6));
  if (w > 40 && h > 24) strip(s, hex('#5d4733'), 3, seed);
  for (const [x, y] of [[0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1]]) s.cut(x, y);
  s.outline(INK);
  if (w > 60 && h > 34) for (const [cx, cy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) corner(s, cx, cy, seed + cx * 3 + cy * 7);
  return s;
}
/** an iron corner: two arms of one length, a rivet in each, rust where the rain sat */
function corner(s: Sheet, cx: number, cy: number, seed: number): void {
  const L = 11, T = 5, put = (x: number, y: number, c: C, k: number): void => s.set(cx ? s.w - 1 - x : x, cy ? s.h - 1 - y : y, c, k);
  for (let y = 0; y < L; y++) for (let x = 0; x < L; x++) {
    if (x >= T && y >= T) continue;
    if ((x === L - 1 && (y === 0 || y === T - 1)) || (y === L - 1 && (x === 0 || x === T - 1)) || (x === 0 && y === 0)) continue; // clipped tips
    const ink = x === 0 || y === 0 || x === L - 1 || y === L - 1 || (x >= T && y === T - 1) || (y >= T && x === T - 1);
    const r = soft(x / 4 + seed, y / 4, seed), c = r > 0.56 ? RUST[3] : r > 0.34 ? RUST[0] : IRON;
    const up = (cy ? y === T - 2 : y === 1) || (cx ? x === T - 2 && y > 1 : x === 1);
    put(x, y, ink ? INK : c, ink ? 1 : up ? LIT : 0.96);
  }
  for (const [x, y] of [[L - 4, 2], [2, L - 4]]) put(x, y, hex('#d09a68'), 1);
}

/** waxed canvas: a fine weave, one soft fold, a hem of leather with even stitches */
function cloth(w: number, h: number, seed: number): Sheet {
  const s = new Sheet(w, h), base = hex('#4d4b38'), leather = hex('#5f4029'), thread = hex('#c0ab7a'), T = 5;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const e = Math.min(x, y, w - 1 - x, h - 1 - y), lit = y === e || x === e;
    if (e < T) { s.set(x, y, leather, (0.94 + soft((x + y) / 14, e, seed + 9) * 0.14) * (e === 1 ? (lit ? LIT : 0.84) : e === T - 1 ? 0.66 : 1)); continue; }
    const weave = (x + y) & 1 ? 1.025 : 0.975, fold = 0.9 + soft(x / 46 + 3, y / 34, seed + 2) * 0.16;
    s.set(x, y, base, weave * fold * (1.05 - 0.14 * (x / w * 0.4 + y / h * 0.6)) * (e === T ? 0.74 : e === T + 1 ? 0.88 : 1));
  }
  for (const [x, y] of [[0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1]]) s.cut(x, y);
  s.outline(INK);
  const dash = (x: number, y: number, n: number): void => { const k = n % 5; if (k < 3) s.over(x, y, thread, 0.72); };
  for (let x = 6; x < w - 6; x++) { dash(x, 2, x - 6); dash(x, h - 3, x - 6); }
  for (let y = 6; y < h - 6; y++) { dash(2, y, y - 6); dash(w - 3, y, y - 6); }
  return s;
}

/** a page out of a notebook: browned edges, one torn side, and the holes where it was bound */
function paper(w: number, h: number, seed: number, pin = false): Sheet {
  const s = new Sheet(w, h), base = hex('#d3c298');
  const tear = (q: number, k: number, d: number): number => Math.floor(soft(q / 7, k, seed) * d);
  const L = (y: number): number => tear(y, 1, 4), D = (x: number): number => tear(x, 4, 2.4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const l = x - L(y), d = h - 1 - D(x) - y, e = Math.min(l, w - 1 - x, y, d);
    if (e < 0) continue;
    let k = 0.96 + soft(x / 30, y / 22, seed + 3) * 0.07 + (hash(x, y, seed) - 0.5) * 0.022;
    if (e < 7) k *= 0.86 + 0.14 * Math.min(1, (e + soft(x / 9, y / 9, seed + 8) * 3) / 7); // years of thumbs
    s.set(x, y, e === 0 ? hex('#ecdfba') : base, e === 0 ? 0.97 : k);
  }
  for (const [x, y] of [[w - 1, 0], [w - 1, h - 1 - D(w - 1)]]) s.cut(x, y);
  const edge: number[] = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (!s.on(x, y) && (s.on(x, y - 1) || s.on(x - 1, y))) edge.push(x, y);
  for (let i = 0; i < edge.length; i += 2) s.set(edge[i], edge[i + 1], INK, 1, 130); // its thin shadow
  const holes = Math.max(1, Math.floor((h - 8) / 14)), gap = h / holes;
  for (let i = 0; i < holes; i++) { const y = Math.round(gap * (i + 0.5)) - 1; for (const [x, q, c] of [[6, y, '#33261a'], [7, y, '#4a3826'], [6, y + 1, '#4a3826'], [7, y + 1, '#8f7a54']] as [number, number, string][]) s.set(x, q, hex(c)); }
  if (pin) { const x = w >> 1; for (const [a, b, c] of [[0, 1, '#dc9a5a'], [1, 1, '#b0622f'], [0, 2, '#b0622f'], [1, 2, '#7a3d1c'], [-1, 2, '#7a3d1c'], [2, 2, '#4a2712'], [0, 3, '#4a2712'], [1, 3, '#4a2712']] as [number, number, string][]) s.set(x + a, b, hex(c)); }
  return s;
}

const TONES: Record<string, C> = { wood: hex('#6b523a'), moss: hex('#6b523a'), copper: hex('#84502d'), rust: hex('#733627'), off: hex('#3f362d'), sign: hex('#6b523a') };
/** something to press: a single plank on a dark lip, a nail at each end. 'moss' is the same wood under green paint. */
function key(w: number, h: number, seed: number, tone: string): Sheet {
  const s = new Sheet(w, h), lip = tone === 'off' ? 1 : 2, base = tone === 'sign-on' ? TONES.copper : TONES[tone] ?? TONES.wood, point = tone === 'sign' || tone === 'sign-on', body = h - lip;
  plank(s, 0, 0, w, body, base, seed, 1);
  for (let x = 0; x < w; x++) for (let y = body; y < h; y++) s.set(x, y, base, 0.44);
  if (tone === 'moss') for (let y = 0; y < body; y++) for (let x = 0; x < w; x++) {
    const e = Math.min(x, y, w - 1 - x, body - 1 - y), bare = soft((x + seed * 9) / 7, y / 2.4, seed + 1) > (e < 2 ? 0.62 : 0.84);
    if (!bare) s.set(x, y, hex('#5d6833'), (0.94 + soft(x / 22, y * 0.7, seed) * 0.12) * (1.06 - 0.12 * y / body));
  }
  // a bevel: light above and to the left, shade below and to the right
  for (let x = 1; x < w - 1; x++) { s.mul(x, 1, LIT); s.mul(x, body - 1, SHADE + 0.1); }
  for (let y = 2; y < body - 1; y++) { s.mul(1, y, 1.14); s.mul(w - 2, y, 0.8); }
  for (const [x, y] of [[0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1]]) s.cut(x, y);
  if (point) { const m = (h - 1) / 2, n = Math.min(9, h / 2.4); for (let y = 0; y < h; y++) { const c = Math.round(Math.abs(y - m) / m * n); for (let i = 0; i < c; i++) s.cut(w - 1 - i, y); } }
  s.outline(INK);
  if (w > 34 && h > 14 && tone !== 'off') { const y = (body >> 1) - 1; nail(s, 4, y); if (!point) nail(s, w - 6, y); }
  return s;
}

/** a pocket sewn into the canvas, seen from in front */
function pocket(n: number, seed: number, h = n, ready = false, sewn = false): Sheet {
  const s = new Sheet(n, h), base = hex(ready ? '#3f4d28' : '#2b281e'), thread = hex(ready ? '#b4c272' : '#94835c');
  for (let y = 0; y < h; y++) for (let x = 0; x < n; x++) {
    const e = Math.min(x, y, n - 1 - x, h - 1 - y);
    s.set(x, y, e === 0 ? hex('#16130d') : base, e === 0 ? 1 : ((x + y) & 1 ? 1.03 : 0.97) * (0.94 + soft(x / 9, y / 9, seed) * 0.1) * (y === 1 ? 0.62 : y === 2 || x === 1 ? 0.8 : y === h - 2 || x === n - 2 ? 1.34 : 1));
  }
  for (const [x, y] of [[0, 0], [n - 1, 0], [0, h - 1], [n - 1, h - 1]]) s.cut(x, y);
  if (sewn) for (let i = 3; i < s.d.length; i += 4) if (s.d[i]) s.d[i] = 168; // (the cloth it is sewn to shows through)
  for (let x = 3; x < n - 3; x += 3) s.over(x, h - 2, thread, 0.6);
  return s;
}
/** a square well in a wooden tray */
function well(n: number): Sheet {
  const s = new Sheet(n, n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const e = Math.min(x, y, n - 1 - x, n - 1 - y), up = y === e || x === e; s.set(x, y, e === 0 ? hex('#5f4028') : hex('#33241a'), e === 0 ? (up ? 0.72 : 1.3) : (0.94 + hash(x >> 2, y, 8) * 0.14) * (y === 1 ? 0.5 : y === 2 || x === 1 ? 0.76 : 1)); }
  return s;
}
/** a belt for what is at hand: smooth leather in three lengths, a brass buckle between them */
function belt(w: number, h: number, seed: number): Sheet {
  const s = new Sheet(w, h), base = hex('#51371f'), thread = hex('#b89a68');
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) s.set(x, y, base, (0.93 + soft(x / 20, y / 7, seed) * 0.16) * (1.07 - 0.16 * y / h) * (y === 1 ? LIT : y === h - 2 ? SHADE : 1));
  for (const [x, y] of [[0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1]]) s.cut(x, y);
  s.outline(INK);
  if (h > 16) for (let x = 4; x < w - 4; x++) if (x % 4 < 2) { s.over(x, 2, thread, 0.42); s.over(x, h - 3, thread, 0.3); }
  if (w > 120 && h > 16) for (const q of [1, 2]) {
    const cx = Math.round(w * q / 3) - 2, cy = h >> 1, brass = hex('#c79a4c');
    for (let y = 1; y < h - 1; y++) { s.set(cx - 1, y, INK, 1); s.set(cx + 4, y, INK, 1); for (let x = 0; x < 4; x++) s.set(cx + x, y, hex('#7a5430'), x === 0 ? LIT : x === 3 ? SHADE : 1); }
    for (let y = -5; y <= 5; y++) for (let x = -1; x <= 4; x++) { const e = y === -5 || y === 5 || x === -1 || x === 4; if (e || Math.abs(y) === 4 || (x === 0 && y < 5)) s.set(cx + x, cy + y, e ? INK : brass, e ? 1 : y < 0 ? LIT : 0.9); }
    for (let x = 0; x < 4; x++) s.set(cx + x, cy, brass, 0.82);
  }
  return s;
}

/** three pouches side by side, each of its own cloth, with a flap folded back and a horn button */
const POUCH: C[] = [hex('#585a3e'), hex('#6b4630'), hex('#47534e')];
function pouches(w: number, h: number, seed: number): Sheet {
  const s = new Sheet(w, h), pw = (w - 4) / 3, thread = hex('#c4b184');
  for (let i = 0; i < 3; i++) {
    const x0 = Math.round(i * (pw + 2)), n = Math.round(pw), c = POUCH[i];
    for (let y = 0; y < h; y++) for (let x = 0; x < n; x++) {
      const sag = y > h - 3 && (x < 3 || x > n - 4) ? h - y + Math.min(x, n - 1 - x) < 3 : false, top = y < 2 && Math.min(x, n - 1 - x) < 2 - y; if (sag || top) continue;
      const weave = (x + y) & 1 ? 1.03 : 0.97, e = Math.min(x, n - 1 - x, h - 1 - y);
      let k = weave * (0.9 + soft(x / 18 + i * 9, y / 14, seed) * 0.2) * (1.05 - 0.16 * y / h);
      if (y < 4) k *= y === 1 ? LIT * 1.1 : y === 3 ? 0.6 : 1.16; else if (e === 1) k *= x === 1 ? 1.14 : 0.8;
      s.set(x0 + x, y, c, k);
      if (y > 4 && e === 2 && (x + y) % 4 < 2) s.over(x0 + x, y, thread, 0.4);
    }
    const m = x0 + (n >> 1); for (const [x, y, q] of [[0, 1, 1.2], [1, 1, 1], [0, 2, 0.9], [1, 2, 0.66]]) s.set(m + x, y, hex('#dcc79a'), q);
  }
  s.outline(INK);
  return s;
}
/** a trunk, seen from above with its lid back: three trays in a box of boards, iron round the rim */
function trunk(w: number, h: number, seed: number): Sheet {
  const s = new Sheet(w, h), n = Math.max(2, Math.round(h / 13));
  for (let i = 0; i < n; i++) { const y = Math.round(i * h / n); plank(s, 0, y, w, Math.round((i + 1) * h / n) - y, hex('#7a5534'), seed * 11 + i, 1); }
  for (const q of [0, 1, 2, 3]) { const cx = Math.min(w - 4, Math.max(0, Math.round(w * q / 3) - 2)); for (let y = 0; y < h; y++) for (let x = 0; x < 4; x++) s.set(cx + x, y, soft(y / 6, q, seed) > 0.7 ? RUST[2] : IRON, x === 0 ? LIT : x === 3 ? SHADE : 1); for (const y of [4, h - 5]) s.set(cx + 1, y, hex('#d8a878')); }
  for (let x = 0; x < w; x++) { s.mul(x, 1, LIT); s.mul(x, h - 2, SHADE); }
  for (const [x, y] of [[0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1]]) s.cut(x, y);
  s.outline(INK);
  const m = w >> 1; for (let y = 0; y < 5; y++) for (let x = -4; x < 4; x++) s.set(m + x, y, y === 0 || y === 4 || x === -4 || x === 3 ? INK : hex('#c79a4c'), y === 1 ? LIT : 1); // the clasp
  return s;
}
/** a tanned hide laid out to work on, its edge as the beast had it */
function hide(w: number, h: number, seed: number): Sheet {
  const s = new Sheet(w, h), base = hex('#9a6a40');
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const u = Math.abs(x / w - 0.5) * 2, v = Math.abs(y / h - 0.5) * 2, in_ = 3.4 * (1 - Math.max(u, v) ** 9 * u * v) * (0.3 + soft((x + y) / 9, (x - y) / 9, seed)) + (Math.sin(x / 11) + Math.sin(y / 7 + 2)) * 0.7;
    if (Math.min(x, y, w - 1 - x, h - 1 - y) < in_ - 0.4) continue;
    s.set(x, y, base, (0.9 + soft(x / 16, y / 12, seed + 4) * 0.22) * (0.985 + hash(x, y, seed) * 0.03) * (1.06 - 0.16 * y / h) * (soft(x / 6, y / 5, seed + 7) > 0.84 ? 0.88 : 1));
  }
  s.outline(hex('#4a2d18'));
  return s;
}
/** the top of a bench: thick boards, old cuts across them, a dark front edge */
function bench(w: number, h: number, seed: number): Sheet {
  const s = new Sheet(w, h), n = Math.max(3, Math.round(h / 16)), body = h - 4;
  for (let i = 0; i < n; i++) { const y = Math.round(i * body / n); plank(s, 0, y, w, Math.round((i + 1) * body / n) - y, hex('#86613c'), seed * 7 + i, 1); }
  for (let i = 0; i < w * h / 420; i++) { const x = hash(i, 1, seed) * w, y = hash(i, 2, seed) * body, l = 4 + hash(i, 3, seed) * 9, t = hash(i, 4, seed) - 0.5; for (let q = 0; q < l; q++) { s.mul(Math.round(x + q), Math.round(y + q * t), 0.74); s.mul(Math.round(x + q), Math.round(y + q * t) + 1, 1.1); } }
  for (let y = body; y < h; y++) for (let x = 0; x < w; x++) s.set(x, y, hex('#4e3520'), y === body ? 0.6 : 0.95 - 0.1 * (y - body));
  for (const [x, y] of [[0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1]]) s.cut(x, y);
  s.outline(INK);
  return s;
}
/** a clay kiln by a wall: the mouth for the fire on the left, the chamber in the dome, a chimney, a shelf on the right */
function kiln(w: number, h: number, seed: number): Sheet {
  const s = new Sheet(w, h), g = h - 5, clay = hex('#9a6242'), cx = w * 0.4, rx = w * 0.37, ry = h - 11;
  const brick = (x: number, y: number, k: number): void => {
    const d = Math.hypot((x - cx) / rx, (g - y) / ry), a = Math.atan2(g - y, (x - cx) * ry / rx), ring = Math.floor(d * 9), turn = Math.floor(a * (ring * 2.2 + 3) + (ring & 1) * 0.5);
    const gap = d * 9 - ring < 0.16 || a * (ring * 2.2 + 3) + (ring & 1) * 0.5 - turn < 0.1;
    s.set(x, y, clay, k * (gap ? 0.66 : 0.9 + hash(ring, turn, seed) * 0.24) * (1.1 - 0.34 * (x - cx + rx) / rx / 2));
  };
  const px = Math.round(w * 0.56);
  for (let y = 1; y < h * 0.5; y++) for (let x = 0; x < 15; x++) s.set(px + x, y, clay, (x < 2 ? 1.2 : x > 12 ? 0.6 : 0.92) * ((y % 5 === 0 || (x + (Math.floor(y / 5) & 1) * 4) % 8 === 0) ? 0.72 : 1) * (y < 3 ? 1.14 : 1));
  for (let x = -1; x < 16; x++) for (let y = 1; y < 4; y++) s.set(px + x, y, clay, y === 1 ? 1.3 : 0.84);
  for (let y = 0; y < g; y++) for (let x = 0; x < w; x++) if (Math.hypot((x - cx) / rx, (g - y) / ry) <= 1) brick(x, y, 1);
  // the shelf: one board on a post
  const sx = Math.round(w * 0.76), sy = Math.round(h * 0.72); plank(s, sx, sy, w - sx - 2, 5, hex('#7a5534'), seed + 3, 0); for (let y = sy + 5; y < g; y++) for (const x of [sx + 4, w - 9]) { s.set(x, y, hex('#5a3c24'), 1.1); s.set(x + 1, y, hex('#5a3c24'), 0.8); s.set(x + 2, y, hex('#5a3c24'), 0.6); }
  for (let y = g; y < h; y++) for (let x = 1; x < w - 1; x++) s.set(x, y, hex('#4a4232'), 1 - 0.13 * (y - g) + (hash(x, y, seed) - 0.5) * 0.14);
  s.outline(INK);
  /** a dark opening with a lit lower lip: a half round over a square */
  const hole = (x0: number, y0: number, n: number, m: number): void => { for (let y = 0; y < m; y++) for (let x = 0; x < n; x++) { const r = n / 2, t = y < r ? Math.hypot(x + 0.5 - r, r - y) / r : 0; if (t > 1) continue; s.set(x0 + x, y0 + y, hex('#1a110c'), t > 0.86 || x === 0 || x === n - 1 ? 2.1 : 1); } };
  hole(Math.round(w * 0.1), Math.round(h * 0.36), Math.round(w * 0.2), g - Math.round(h * 0.36));
  hole(Math.round(w * 0.36), Math.round(h * 0.2), Math.round(w * 0.2), Math.round(h * 0.5));
  return s;
}
/** a place to lay something on hide or bench: a hollow worn round, a charcoal line about it. 'dish' is the wooden plate for what comes out. */
function hollow(n: number, kind: 'hide' | 'bench' | 'dish' | 'done'): Sheet {
  const s = new Sheet(n, n), c = (n - 1) / 2, dish = kind === 'dish' || kind === 'done', base = hex(kind === 'hide' ? '#5c3b22' : kind === 'bench' ? '#48301c' : kind === 'done' ? '#5d6833' : '#6b4a2c');
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const r = Math.hypot(x - c, y - c), a = (c - x + c - y) / n, j = (hash(x >> 1, y >> 1, 5) - 0.5) * 0.7; if (r > c + 0.2) continue;
    if (dish) s.set(x, y, r > c - 1 ? INK : base, r > c - 1 ? 1 : r > c - 3 ? (a > 0 ? 1.5 : 0.86) : r > c - 4 ? (a > 0 ? 0.62 : 1.14) : 0.9 + hash(x >> 2, y, 3) * 0.14);
    else if (r < c - 1.2) s.set(x, y, base, (0.92 + hash(x, y, 3) * 0.1) * (r > c - 3 ? (a > 0 ? 0.68 : 1.24) : 1)); else if (r + j < c) s.set(x, y, hex('#22160e'), 1, 210);
  }
  return s;
}

// --- putting it on -----------------------------------------------------------------

type Stuff = (w: number, h: number, seed: number) => Sheet;
const HAS = (e: Element, c: string): boolean => e.classList.contains(c);
/** what an element is made of, or '' to leave it alone */
function stuffOf(e: Element): string {
  if (e.id === 'hotbar') return 'belt';
  if (HAS(e, 'hot-section')) return 'belt';
  if (HAS(e, 'inv-section')) return 'pouches';
  if (HAS(e, 'chest-section')) return 'trunk';
  if (HAS(e, 'furnace-area')) return 'kiln';
  if (HAS(e, 'craft-main')) return e.closest('.kind-table') ? 'bench' : 'hide';
  if (HAS(e, 'mc-panel')) {
    if (HAS(e, 'hint-card') || HAS(e, 'touch-guide')) return 'note';
    if (HAS(e, 'book-panel')) return 'paper';
    return HAS(e, 'main-panel') ? 'cloth' : 'board';
  }
  if (HAS(e, 'tb') || HAS(e, 'map-btn')) return HAS(e, 'on') ? 'copper' : HAS(e, 'tb-jump') ? 'moss' : HAS(e, 'tb-attack') ? 'rust' : 'wood'; // (jump is green and attack is red: told apart at a glance)
  if (HAS(e, 'world-info') || HAS(e, 'minimap')) return 'off';
  if (HAS(e, 'opt-tab')) return HAS(e, 'on') ? 'copper' : '';
  if (HAS(e, 'seg-btn')) return HAS(e, 'on') ? 'moss' : '';
  if (HAS(e, 'sw-knob') || HAS(e, 'hotbar-more')) return 'wood';
  if (HAS(e, 'title-note')) return 'note';
  if (HAS(e, 'continue-card')) return 'moss';
  if (HAS(e, 'world-row') || HAS(e, 'mode-card')) return HAS(e, 'on') ? 'copper' : 'off';
  if (HAS(e, 'nav-btn') && e.parentElement?.classList.contains('menu-nav')) return HAS(e, 'on') ? 'sign-on' : 'sign';
  if (HAS(e, 'mc-btn') || HAS(e, 'ctr-close') || HAS(e, 'ctr-tool')) {
    if ((e as HTMLButtonElement).disabled) return 'off';
    return HAS(e, 'go') ? 'moss' : HAS(e, 'danger') && e.closest('.confirm-panel') ? 'rust' : HAS(e, 'on') ? 'copper' : 'wood';
  }
  return '';
}
const STUFF: Record<string, Stuff> = {
  board: (w, h, s) => board(w, h, s), cloth, belt, pouches, trunk, hide, bench, kiln, paper: (w, h, s) => paper(w, h, s), note: (w, h, s) => paper(w, h, s, true),
};
const SEL = '#hotbar, .hotbar-more, .opt-tab, .seg-btn, .sw-knob, .tb, .map-btn, .world-info, .minimap, .hot-section, .inv-section, .chest-section, .furnace-area, .craft-main, .mc-panel, .title-note, .continue-card, .world-row, .mode-card, .mc-btn, .ctr-close, .ctr-tool';

const made = new Map<string, string>(), worn = new WeakMap<Element, string>(), count = new Map<string, number>();
let sizes: ResizeObserver | null = null;

function dress(e: HTMLElement): void {
  const st = stuffOf(e), w = Math.round(e.offsetWidth / 2), h = Math.round(e.offsetHeight / 2);
  if (!st && e.classList.contains('skin')) { e.classList.remove('skin'); delete e.dataset.stuff; worn.delete(e); }
  if (!st || w < 6 || h < 6 || w > 900 || h > 700) return;
  // the same few sheets are used again; big ones are always their own
  let seed = Number(e.dataset.sheet);
  if (!e.dataset.sheet) { const n = (count.get(st) ?? 0) + 1; count.set(st, n); seed = 1 + (n % 5); e.dataset.sheet = String(seed); }
  const id = `${st}|${w}|${h}|${seed}`;
  if (worn.get(e) === id) return;
  let url = made.get(id);
  if (!url) { url = (STUFF[st] ?? ((a, b, s) => key(a, b, s, st)))(w, h, seed * 17 + w % 7).url(); if (made.size > 220) made.clear(); made.set(id, url); }
  worn.set(e, id);
  e.classList.add('skin'); e.dataset.stuff = st;
  e.style.setProperty('--sheet', url);
}

/** Dress everything there is, and whatever comes later. */
export function installSkin(): void {
  if (sizes || typeof ResizeObserver === 'undefined') return;
  const root = document.documentElement;
  for (let i = 0; i < 6; i++) { root.style.setProperty(`--pocket-${i}`, pocket(20, i + 3).url()); root.style.setProperty(`--sewn-${i}`, pocket(20, i + 3, 20, false, true).url()); }
  root.style.setProperty('--well', well(20).url());
  root.style.setProperty('--pocket-ready', pocket(20, 4, 20, true).url());
  for (const k of ['hide', 'bench', 'dish', 'done'] as const) root.style.setProperty(`--spot-${k}`, hollow(k === 'hide' || k === 'bench' ? 20 : 25, k).url());
  sizes = new ResizeObserver((es) => { for (const x of es) dress(x.target as HTMLElement); });
  const seen = new WeakSet<Element>();
  const meet = (e: Element): void => { if (!seen.has(e)) { seen.add(e); sizes!.observe(e); dress(e as HTMLElement); } };
  const scan = (n: Node): void => { if (!(n instanceof HTMLElement)) return; if (n.matches(SEL)) meet(n); for (const e of n.querySelectorAll(SEL)) meet(e); };
  new MutationObserver((ms) => {
    for (const m of ms) if (m.type === 'childList') m.addedNodes.forEach(scan); else if (seen.has(m.target as Element)) dress(m.target as HTMLElement);
  }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'disabled'] });
  scan(document.body);
}

// --- pencil pictures ------------------------------------------------------------------

/** l = pencil line, h = hatching in a box, r = red crayon, f = a filled patch */
type Mark = ['l' | 'r' | 'g', ...number[]] | ['h', number, number, number, number, number?] | ['f', string, number, number, number, number];
const SKETCH: Record<string, Mark[]> = {
  tree: [['l', 11, 27, 12, 17, 11, 13], ['l', 16, 27, 15, 18, 17, 13], ['l', 5, 13, 3, 9, 6, 5, 10, 5, 13, 2, 18, 3, 20, 6, 24, 7, 25, 11, 21, 14, 5, 13], ['h', 6, 8, 17, 5, 3], ['l', 8, 27, 20, 27], ['r', 16, 20, 25, 23], ['r', 23, 20, 26, 23, 22, 25]],
  planks: [['l', 3, 20, 20, 13, 25, 16, 8, 23, 3, 20], ['l', 3, 20, 3, 23, 8, 26, 25, 19, 25, 16], ['l', 8, 23, 8, 26], ['l', 4, 13, 20, 6, 25, 9, 9, 16, 4, 13], ['l', 4, 13, 4, 16, 9, 19, 25, 12, 25, 9], ['h', 9, 9, 12, 5, 4], ['r', 13, 4, 13, 0], ['r', 11, 2, 13, 4, 15, 2]],
  table: [['l', 3, 10, 14, 5, 25, 10, 14, 15, 3, 10], ['l', 3, 10, 3, 20, 14, 26, 25, 20, 25, 10], ['l', 14, 15, 14, 26], ['l', 8, 8, 19, 13], ['l', 19, 7, 8, 13], ['h', 4, 13, 9, 8, 3], ['r', 17, 18, 22, 16]],
  pick: [['l', 7, 26, 18, 9], ['l', 9, 27, 20, 10], ['l', 10, 6, 17, 6, 24, 11, 26, 18], ['l', 10, 6, 16, 9, 21, 13, 26, 18], ['h', 16, 7, 7, 6, 3], ['r', 16, 11, 20, 8], ['r', 17, 13, 21, 10], ['l', 2, 27, 12, 27]],
  dusk: [['l', 2, 22, 7, 18, 12, 21, 18, 16, 26, 21], ['l', 19, 3, 16, 6, 17, 10, 21, 12, 25, 10], ['l', 19, 3, 20, 7, 25, 10], ['h', 2, 22, 24, 5, 3], ['l', 9, 27, 10, 20], ['r', 10, 19, 8, 16, 10, 12, 12, 16, 10, 19], ['l', 5, 6, 5, 8], ['l', 4, 7, 6, 7], ['l', 11, 3, 11, 4]],
  eat: [['l', 8, 24, 5, 20, 6, 13, 12, 9, 18, 9, 22, 14, 21, 20, 17, 24, 8, 24], ['l', 14, 9, 15, 5, 19, 3], ['h', 14, 14, 7, 8, 3], ['r', 15, 6, 11, 4, 9, 6], ['l', 9, 27, 18, 27]],
  fire: [['l', 5, 26, 22, 21], ['l', 5, 21, 22, 26], ['r', 13, 21, 8, 16, 11, 11, 13, 14, 15, 5, 18, 12, 20, 16, 14, 21], ['l', 13, 20, 13, 17], ['h', 3, 25, 21, 3, 4]],
  foe: [['l', 4, 26, 5, 14, 9, 8, 14, 6, 20, 9, 23, 15, 24, 26], ['h', 6, 15, 16, 11, 3], ['r', 9, 14, 12, 15], ['r', 19, 14, 16, 15], ['l', 10, 20, 12, 18, 14, 20, 16, 18, 18, 20]],
  note: [['l', 6, 25, 6, 4, 19, 4, 23, 8, 23, 25, 6, 25], ['l', 19, 4, 19, 8, 23, 8], ['l', 9, 11, 19, 11], ['l', 9, 15, 20, 15], ['l', 9, 19, 15, 19], ['r', 17, 22, 24, 15], ['r', 24, 15, 26, 17, 19, 23]],
  bag: [['l', 5, 25, 4, 13, 8, 9, 20, 9, 24, 13, 23, 25, 5, 25], ['l', 10, 9, 10, 5, 18, 5, 18, 9], ['l', 4, 14, 14, 18, 24, 14], ['r', 13, 17, 15, 17, 15, 20, 13, 20, 13, 17], ['h', 6, 19, 16, 5, 4]],
  walk: [['l', 9, 4, 19, 4, 25, 10, 25, 19, 19, 25, 9, 25, 3, 19, 3, 10, 9, 4], ['l', 11, 5, 17, 5, 20, 8, 20, 12, 17, 15, 11, 15, 8, 12, 8, 8, 11, 5], ['h', 10, 7, 9, 7, 3], ['r', 14, 9, 14, 0], ['r', 11, 3, 14, 0, 17, 3], ['l', 7, 13, 6, 16], ['l', 21, 13, 22, 16]],
  look: [['l', 3, 14, 8, 9, 14, 7, 20, 9, 25, 14, 20, 19, 14, 21, 8, 19, 3, 14], ['l', 11, 14, 14, 11, 17, 14, 14, 17, 11, 14], ['h', 12, 12, 4, 4, 2], ['r', 3, 25, 25, 25], ['r', 5, 23, 3, 25, 5, 27], ['r', 23, 23, 25, 25, 23, 27]],
  hold: [['l', 8, 27, 9, 19, 9, 13, 11, 10, 14, 9, 17, 10, 19, 13, 19, 19, 21, 27], ['l', 11, 15, 12, 12, 14, 11, 16, 12, 17, 15], ['l', 11, 21, 16, 21], ['r', 6, 14, 8, 9, 14, 6, 20, 9, 22, 14], ['r', 2, 14, 5, 6, 14, 2, 23, 6, 26, 14]],
  tap: [['l', 8, 27, 9, 19, 9, 13, 11, 10, 14, 9, 17, 10, 19, 13, 19, 19, 21, 27], ['l', 11, 15, 12, 12, 14, 11, 16, 12, 17, 15], ['l', 11, 21, 16, 21], ['r', 14, 6, 14, 2], ['r', 7, 8, 4, 5], ['r', 21, 8, 24, 5]],
};
const FOR: Record<string, string> = { wood: 'tree', planks: 'planks', table: 'table', stone: 'pick', 'wrong-tool': 'pick', dusk: 'dusk', eat: 'eat', starving: 'eat', furnace: 'fire', fight: 'foe', catcher: 'foe', way: 'dusk', move: 'walk', look: 'look', hold: 'hold', tap: 'tap', bag: 'bag', caught: 'bag' };

/** A small pencil drawing for a hint or a lesson, 28 x 28 drawn pixels. */
export function sketch(id: string): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = c.height = 28; c.className = 'pix sketch'; c.setAttribute('aria-hidden', 'true');
  const g = c.getContext('2d')!;
  let n = 7;
  const r = (): number => { n = (n * 16807) % 2147483647; return n / 2147483647; };
  const dot = (x: number, y: number, col: string): void => { g.fillStyle = col; g.fillRect(Math.round(x), Math.round(y), 1, 1); };
  for (const m of SKETCH[FOR[id] ?? 'note']) {
    if (m[0] === 'h') { const [, x, y, w, h, st = 3] = m; for (let i = -h; i < w; i += st) for (let j = 0; j < h; j++) { const X = x + i + j; if (X >= x && X < x + w && r() > 0.16) dot(X, y + h - 1 - j, 'rgba(94,70,44,0.42)'); } continue; }
    if (m[0] === 'f') { g.fillStyle = m[1]; g.fillRect(m[2], m[3], m[4], m[5]); continue; }
    const p = m.slice(1) as number[], col = m[0] === 'r' ? '#a23a1e' : '#35271a';
    for (let i = 0; i + 3 < p.length; i += 2) {
      const [x0, y0, x1, y1] = [p[i], p[i + 1], p[i + 2], p[i + 3]], L = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
      const bx = (r() - 0.5) * 0.9, by = (r() - 0.5) * 0.9; // the hand is not quite steady
      for (let k = 0; k <= L; k++) { const t = k / L, b = Math.sin(t * Math.PI); if (r() < 0.05) continue; dot(x0 + (x1 - x0) * t + bx * b, y0 + (y1 - y0) * t + by * b, r() < 0.14 ? (m[0] === 'r' ? '#c0603a' : '#6b5236') : col); }
    }
  }
  return c;
}
