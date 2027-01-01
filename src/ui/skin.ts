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

/** one plank: long grain, a lit upper edge, a dark lower one, now and then a knot or a crack */
function plank(s: Sheet, x0: number, y0: number, w: number, h: number, base: C, seed: number, wear = 1): void {
  const tone = 0.9 + hash(seed, 1, 3) * 0.2;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const g = soft((x + seed * 31) / 17, (y + seed * 7) * 0.9, seed), f = hash((x + (y & 1) * 2) >> 2, y, seed);
    let k = tone * (0.8 + g * 0.36) * (f > 0.86 ? 0.86 : f < 0.07 ? 1.13 : 1);
    if (y === 0) k *= 1.22; else if (y === h - 1) k *= 0.62; else if (y === h - 2) k *= 0.86;
    if (wear && soft((x + seed * 5) / 9, y / 4, seed + 50) > 0.8) k *= 1.12;
    s.set(x0 + x, y0 + y, base, k);
  }
  if (w > 26 && hash(seed, 2, 9) > 0.45) { // a knot
    const kx = x0 + 8 + Math.floor(hash(seed, 3, 9) * (w - 16)), ky = y0 + (h >> 1);
    for (let y = -2; y <= 2; y++) for (let x = -4; x <= 4; x++) { const d = Math.hypot(x / 2, y); if (d < 2.2 && y0 + y + (h >> 1) > y0 && y + (h >> 1) < h - 1) s.mul(kx + x, ky + y, d < 0.8 ? 0.55 : d < 1.5 ? 1.12 : 0.82); }
  }
  if (w > 30 && hash(seed, 4, 9) > 0.5) { // a crack running in from one end
    const left = hash(seed, 5, 9) > 0.5, n = 6 + Math.floor(hash(seed, 6, 9) * 14); let y = y0 + 2 + Math.floor(hash(seed, 7, 9) * Math.max(1, h - 5));
    for (let i = 0; i < n; i++) { if (hash(i, seed, 8) > 0.8) y += hash(i, seed, 2) > 0.5 ? 1 : -1; const x = left ? x0 + i : x0 + w - 1 - i; s.mul(x, y, 0.45); s.mul(x, y + 1, 1.15); }
  }
}
function nail(s: Sheet, x: number, y: number): void { s.set(x, y, hex('#a08c74')); s.set(x + 1, y, hex('#5d5046')); s.set(x, y + 1, hex('#5d5046')); s.set(x + 1, y + 1, INK); s.over(x, y + 2, RUST[1], 0.55); s.over(x + 1, y + 2, RUST[1], 0.35); }

/** worn boards with rusty corners */
function board(w: number, h: number, seed: number, base = hex('#4a3829')): Sheet {
  const s = new Sheet(w, h);
  let y = 0, i = 0;
  while (y < h) {
    let ph = 11 + Math.floor(hash(i, seed, 1) * 6); if (h - y - ph < 8) ph = h - y;
    const l = Math.floor(hash(i, seed, 2) * 2.6), r = Math.floor(hash(i, seed, 3) * 2.6);
    plank(s, l, y, w - l - r, ph, base, seed * 13 + i);
    y += ph; i++;
  }
  // ends of the boards are chipped
  for (let q = 0; q < h; q++) { if (hash(q, seed, 20) > 0.82) s.cut(Math.floor(hash(q, seed, 21) * 2), q); if (hash(q, seed, 22) > 0.82) s.cut(w - 1 - Math.floor(hash(q, seed, 23) * 2), q); }
  s.outline(INK);
  // a worn frame of darker air just inside, so what is on it sits calmly
  for (let x = 0; x < w; x++) for (let q = 1; q < 4; q++) { s.mul(x, q, 0.9); s.mul(x, h - 1 - q, 0.82); }
  if (w > 60 && h > 34) for (const [cx, cy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) corner(s, cx, cy, seed + cx * 3 + cy * 7);
  return s;
}
/** an iron corner: two arms, a rivet in each, more rust than iron */
function corner(s: Sheet, cx: number, cy: number, seed: number): void {
  const L = 11 + Math.floor(hash(seed, 1, 60) * 4), M = 9 + Math.floor(hash(seed, 2, 60) * 3), T = 5;
  const put = (x: number, y: number, c: C, k: number): void => s.set(cx ? s.w - 1 - x : x, cy ? s.h - 1 - y : y, c, k);
  for (let y = 0; y < M; y++) for (let x = 0; x < L; x++) {
    if (x >= T && y >= T) continue;
    const end = x === L - 1 || y === M - 1 || (x >= T && y === T - 1) || (y >= T && x === T - 1);
    if ((x === L - 1 && (y === 0 || y === T - 1)) || (y === M - 1 && (x === 0 || x === T - 1))) continue; // clipped tips
    const r = soft(x / 3 + seed, y / 3, seed), c = r > 0.62 ? RUST[3] : r > 0.42 ? RUST[0] : r > 0.28 ? RUST[1] : IRON;
    const lit = (cy ? y === T - 2 : y === 1) || (cx ? false : x === 1);
    put(x, y, x === 0 || y === 0 || end ? INK : c, x === 0 || y === 0 || end ? 1 : (lit ? 1.25 : 0.95) * (hash(x, y, seed) > 0.85 ? 0.8 : 1));
  }
  for (const [x, y] of [[L - 4, 2], [2, M - 4], [2, 2]]) { put(x, y, hex('#c08a5c'), 1); put(x + 1, y, INK, 1); put(x, y + 1, INK, 1); }
}

/** waxed canvas: a visible weave, folds, stitches, a patch, and leather round the edge */
function cloth(w: number, h: number, seed: number): Sheet {
  const s = new Sheet(w, h), base = hex('#4c4a37'), leather = hex('#5b3c26'), thread = hex('#b9a576'), T = 5;
  const wob = (q: number, k: number): number => (soft(q / 7, k, seed) > 0.62 ? 1 : 0);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (x < wob(y, 1) || x >= w - wob(y, 2) || y < wob(x, 3) || y >= h - wob(x, 4)) continue;
    const e = Math.min(x, y, w - 1 - x, h - 1 - y);
    if (e < T) { // the hem
      const g = soft(x / 5, y / 5, seed + 9);
      s.set(x, y, leather, (0.8 + g * 0.4) * (e === 1 ? 1.25 : e === T - 1 ? 0.62 : 1) * (hash(x, y, seed) > 0.93 ? 0.78 : 1));
      continue;
    }
    const weave = (x + y) & 1 ? 1.05 : 0.95, warp = hash(x, 0, seed) > 0.8 ? 1.08 : 1, weft = hash(0, y, seed) > 0.8 ? 0.91 : 1;
    const fold = 0.8 + soft(x / 34 + 3, y / 26, seed + 2) * 0.36, stain = soft(x / 13, y / 11, seed + 5) > 0.74 ? 0.9 : 1;
    s.set(x, y, base, weave * warp * weft * fold * stain * (e < T + 2 ? 0.78 : 1));
  }
  s.outline(INK);
  const dash = (x: number, y: number, v: boolean, n: number): void => { if (n % 5 < 3) { s.over(x, y, thread, n % 5 === 2 ? 0.55 : 0.85); s.mul(v ? x + 1 : x, v ? y : y + 1, 0.7); } };
  for (let x = 4; x < w - 4; x++) { dash(x, 2, false, x + seed); dash(x, h - 3, false, x + seed * 3); }
  for (let y = 4; y < h - 4; y++) { dash(2, y, true, y + seed); dash(w - 3, y, true, y + seed * 2); }
  if (w > 90 && h > 60) { // somebody mended it once
    const pw = 22, ph = 17, px = Math.round(w * 0.36), py = 7;
    for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) { if ((x === 0 || x === pw - 1) && (y === 0 || y === ph - 1)) continue; const b = x === 0 || y === 0 || x === pw - 1 || y === ph - 1; s.set(px + x, py + y, hex('#5a573f'), (b ? 0.62 : (x + y) & 1 ? 1.03 : 0.93) * (0.88 + soft(x / 6, y / 5, seed) * 0.24)); }
    for (let x = 2; x < pw - 2; x += 4) { s.set(px + x, py - 1, thread); s.set(px + x, py + 1, thread, 0.8); s.set(px + x + 1, py + ph, thread); s.set(px + x + 1, py + ph - 2, thread, 0.8); }
    for (let y = 3; y < ph - 2; y += 4) { s.set(px - 1, py + y, thread); s.set(px + 1, py + y, thread, 0.8); s.set(px + pw, py + y, thread); s.set(px + pw - 2, py + y, thread, 0.8); }
  }
  return s;
}

/** a page out of a notebook: fibres, browned edges, one torn side, and the holes where it was bound */
function paper(w: number, h: number, seed: number, pin = false): Sheet {
  const s = new Sheet(w, h), base = hex('#cdbb8f');
  const tear = (q: number, k: number, d: number): number => Math.floor(soft(q / 5, k, seed) * d * 0.7 + hash(q >> 1, k, seed) * d * 0.5);
  const L = (y: number): number => tear(y, 1, 5), R = (y: number): number => tear(y, 2, 2.4), U = (x: number): number => tear(x, 3, 1.8), D = (x: number): number => tear(x, 4, 3.4);
  const fold = Math.round(w * (0.46 + hash(seed, 1, 1) * 0.12));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const l = x - L(y), r = w - 1 - R(y) - x, u = y - U(x), d = h - 1 - D(x) - y, e = Math.min(l, r, u, d);
    if (e < 0) continue;
    let k = 0.93 + soft(x / 21, y / 16, seed + 3) * 0.11 + (hash(x, y, seed) - 0.5) * 0.05;
    if (hash(x >> 1, y, seed + 6) > 0.975) k *= 0.88;                       // fibres
    if (e < 9) k *= 0.8 + 0.2 * Math.min(1, (e + soft(x / 6, y / 6, seed + 8) * 5) / 9); // years of thumbs
    if (x === fold) k *= 0.92; else if (x === fold + 1) k *= 1.04;
    s.set(x, y, e === 0 ? hex('#e9ddb8') : base, e === 0 ? 0.98 : k);
  }
  if (w > 80 && h > 50) { const cx = w * 0.8, cy = h * 0.74, rr = 11 + hash(seed, 9, 1) * 5; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const q = Math.abs(Math.hypot(x - cx, y - cy) - rr); if (q < 1.1 && soft(x / 5, y / 5, seed) > 0.3) s.mul(x, y, 0.88); } } // where a cup stood
  const edge: number[] = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (!s.on(x, y) && (s.on(x, y - 1) || s.on(x - 1, y))) edge.push(x, y);
  for (let i = 0; i < edge.length; i += 2) s.set(edge[i], edge[i + 1], INK, 1, 150); // its thin shadow
  for (let y = 9; y < h - 6; y += 13) for (const [x, q] of [[6, y], [7, y], [6, y + 1], [7, y + 1]]) s.set(x, q, hex('#3a2c1e'));
  if (pin) { const x = w >> 1; for (const [a, b, c] of [[0, 1, '#d08a4c'], [1, 1, '#a4592c'], [0, 2, '#a4592c'], [1, 2, '#6b3519'], [-1, 2, '#6b3519'], [2, 2, '#3a1f10'], [0, 3, '#3a1f10'], [1, 3, '#3a1f10']] as [number, number, string][]) s.set(x + a, b, hex(c)); }
  return s;
}

const TONES: Record<string, C> = { wood: hex('#6a5038'), moss: hex('#6a5038'), copper: hex('#7e4a2a'), rust: hex('#6b3024'), off: hex('#3f362e'), sign: hex('#6a5038') };
/** something to press: a single plank with a nail at each end. 'moss' is the same wood under flaking green paint. */
function key(w: number, h: number, seed: number, tone: string): Sheet {
  const s = new Sheet(w, h), lip = 2, base = TONES[tone] ?? TONES.wood, point = tone === 'sign' || tone === 'sign-on';
  plank(s, 0, 0, w, h - lip, tone === 'sign-on' ? TONES.copper : base, seed, 1);
  for (let x = 0; x < w; x++) for (let y = h - lip; y < h; y++) s.set(x, y, base, 0.42);
  if (tone === 'moss') for (let y = 0; y < h - lip; y++) for (let x = 0; x < w; x++) {
    const flake = soft((x + seed) / 5, y / 2.6, seed + 1) * 0.7 + hash(x >> 1, y, seed) * 0.3, e = Math.min(x, y, w - 1 - x, h - lip - 1 - y);
    if (flake < 0.72 - (e < 3 ? 0.2 : 0)) s.set(x, y, hex('#58622f'), (0.84 + soft(x / 15, y, seed) * 0.26) * (y === 0 ? 1.2 : y === h - lip - 1 ? 0.7 : 1));
  }
  // corners knocked off, ends a little uneven
  for (const [x, y] of [[0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1]]) s.cut(x, y);
  for (let y = 1; y < h - 1; y++) { if (hash(y >> 1, seed, 31) > 0.7) s.cut(0, y); if (hash(y >> 1, seed, 32) > 0.7) s.cut(w - 1, y); }
  if (point) { const m = (h - 1) / 2, n = Math.min(9, h / 2.4); for (let y = 0; y < h; y++) { const c = Math.round(Math.abs(y - m) / m * n); for (let i = 0; i < c; i++) s.cut(w - 1 - i, y); } }
  s.outline(INK);
  if (w > 34 && h > 14) { const y = (h - lip) / 2 - 1 | 0; nail(s, 3, y + (seed % 3) - 1); if (!point) nail(s, w - 5, y - (seed % 3) + 1); }
  return s;
}

/** a pocket sewn into the canvas, seen from in front */
function pocket(n: number, seed: number, h = n, ready = false): Sheet {
  const s = new Sheet(n, h), base = hex(ready ? '#3c4a26' : '#2a271d'), thread = hex(ready ? '#a9b86a' : '#8d7d58');
  for (let y = 0; y < h; y++) for (let x = 0; x < n; x++) {
    const e = Math.min(x, y, n - 1 - x, h - 1 - y);
    if (e === 0 && hash(x + y, seed, 3) > 0.9) continue;
    s.set(x, y, e === 0 ? hex('#16130d') : base, e === 0 ? 1 : ((x + y) & 1 ? 1.06 : 0.94) * (0.86 + soft(x / 6, y / 6, seed) * 0.3) * (y < 3 ? 0.66 : x === 1 ? 0.8 : y === h - 2 || x === n - 2 ? 1.4 : 1));
  }
  for (let x = 2 + (seed % 2); x < n - 2; x += 3) s.over(x, h - 2, thread, hash(x, seed, 1) > 0.15 ? 0.8 : 0.1);
  for (let y = 3 + (seed % 2); y < h - 2; y += 3) { s.over(1, y, thread, 0.42); s.over(n - 2, y, thread, 0.6); }
  return s;
}
/** a belt for what is at hand */
function belt(w: number, h: number, seed: number): Sheet {
  const s = new Sheet(w, h), base = hex('#4b3222');
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if ((y === 0 && soft(x / 6, 1, seed) > 0.75) || (y === h - 1 && soft(x / 6, 2, seed) > 0.75)) continue;
    s.set(x, y, base, (0.82 + soft(x / 9, y / 4, seed) * 0.4) * (y === 1 ? 1.3 : y >= h - 2 ? 0.7 : 1) * (hash(x, y, seed) > 0.94 ? 0.75 : 1));
  }
  s.outline(INK);
  return s;
}

// --- putting it on -----------------------------------------------------------------

type Stuff = (w: number, h: number, seed: number) => Sheet;
const HAS = (e: Element, c: string): boolean => e.classList.contains(c);
/** what an element is made of, or '' to leave it alone */
function stuffOf(e: Element): string {
  if (e.id === 'hotbar') return 'belt';
  if (HAS(e, 'craft-main') || HAS(e, 'hot-section')) return e.closest('.compact') ? '' : HAS(e, 'craft-main') ? 'board' : 'belt';
  if (HAS(e, 'mc-panel')) {
    if (HAS(e, 'hint-card') || HAS(e, 'touch-guide')) return 'note';
    if (HAS(e, 'book-panel')) return 'paper';
    return HAS(e, 'main-panel') ? 'cloth' : 'board';
  }
  if (HAS(e, 'tb') || HAS(e, 'map-btn')) return HAS(e, 'on') ? 'copper' : 'wood';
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
  board: (w, h, s) => board(w, h, s), cloth, belt, paper: (w, h, s) => paper(w, h, s), note: (w, h, s) => paper(w, h, s, true),
};
const SEL = '#hotbar, .hotbar-more, .opt-tab, .seg-btn, .sw-knob, .tb, .map-btn, .world-info, .minimap, .hot-section, .craft-main, .mc-panel, .title-note, .continue-card, .world-row, .mode-card, .mc-btn, .ctr-close, .ctr-tool';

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
  for (let i = 0; i < 6; i++) root.style.setProperty(`--pocket-${i}`, pocket(20, i + 3).url());
  root.style.setProperty('--pocket-ready', pocket(20, 4, 20, true).url());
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
