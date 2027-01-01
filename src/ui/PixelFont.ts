// The interface font, built in code: the bitmap glyphs in Pixel.ts are turned
// into a real TrueType font (one small rectangle per run of pixels) and handed
// to the browser through the FontFace API. Every label in the game is then
// ordinary, selectable, accessible DOM text that still looks hand-pixelled.
//
// One font pixel is 1/8 em, so 16px text is drawn with crisp 2px pixels (and
// 24px with 3px ones). Characters the font lacks (world names in Chinese, say)
// fall through to the system font behind it in the CSS stack.

import { GLYPHS } from './Pixel';

export const PIXEL_FONT = 'Voxel';

const U = 128;            // font units per pixel
const EM = 8 * U;         // 8 pixels to the em
const CAP = 7;            // rows above the baseline
const DESC = 2;           // rows below it
const ASC = CAP + DESC;   // symmetric about the capitals, so labels sit centred

class Bytes {
  private a: number[] = [];
  get length(): number { return this.a.length; }
  u8(v: number): this { this.a.push(v & 255); return this; }
  u16(v: number): this { return this.u8(v >> 8).u8(v); }
  u32(v: number): this { return this.u16(v >>> 16).u16(v & 0xffff); }
  str(s: string): this { for (const c of s) this.u8(c.charCodeAt(0)); return this; }
  pad4(): this { while (this.a.length & 3) this.u8(0); return this; }
  add(b: Bytes): this { for (const v of b.a) this.a.push(v); return this; }
  put32(at: number, v: number): void { for (let i = 0; i < 4; i++) this.a[at + i] = (v >>> (24 - i * 8)) & 255; }
  bytes(): number[] { return this.a; }
}

function checksum(b: Bytes): number {
  const a = b.bytes();
  let s = 0;
  for (let i = 0; i < a.length; i += 4) {
    s = (s + (((a[i] << 24) | ((a[i + 1] ?? 0) << 16) | ((a[i + 2] ?? 0) << 8) | (a[i + 3] ?? 0)) >>> 0)) >>> 0;
  }
  return s;
}

/** One glyph outline: a rectangle per horizontal run of set pixels. */
function outline(rows: string[]): { data: Bytes; points: number; contours: number; xMax: number; yMin: number; yMax: number } {
  const rects: [number, number, number, number][] = [];
  rows.forEach((row, r) => {
    for (let x = 0; x < row.length; x++) {
      if (row[x] !== '#') continue;
      let e = x;
      while (row[e + 1] === '#') e++;
      rects.push([x * U, (CAP - 1 - r) * U, (e + 1) * U, (CAP - r) * U]);
      x = e;
    }
  });
  const d = new Bytes();
  if (!rects.length) return { data: d, points: 0, contours: 0, xMax: 0, yMin: 0, yMax: 0 };
  const xMin = Math.min(...rects.map((q) => q[0])), xMax = Math.max(...rects.map((q) => q[2]));
  const yMin = Math.min(...rects.map((q) => q[1])), yMax = Math.max(...rects.map((q) => q[3]));
  d.u16(rects.length).u16(xMin).u16(yMin).u16(xMax).u16(yMax);
  rects.forEach((_q, i) => d.u16(i * 4 + 3));
  d.u16(0); // no hinting
  for (let i = 0; i < rects.length * 4; i++) d.u8(1); // every point on the curve
  const pts = rects.flatMap(([x0, y0, x1, y1]) => [[x0, y0], [x0, y1], [x1, y1], [x1, y0]]);
  let p = 0;
  for (const [x] of pts) { d.u16(x - p); p = x; }
  p = 0;
  for (const [, y] of pts) { d.u16(y - p); p = y; }
  d.pad4();
  return { data: d, points: pts.length, contours: rects.length, xMax, yMin, yMax };
}

/** Assemble the font file. Exported for the logic test. */
export function buildPixelFont(): Uint8Array {
  const chars = Object.keys(GLYPHS).filter((c) => c.length === 1).map((c) => [c.charCodeAt(0), GLYPHS[c]] as const);
  chars.push([0xa0, GLYPHS[' ']]);
  chars.sort((a, b) => a[0] - b[0]);
  const notdef = ['#####', '#...#', '#...#', '#...#', '#...#', '#...#', '#####'];
  const all: readonly (readonly [number, string[]])[] = [[0, notdef], ...chars];

  const glyf = new Bytes(), loca = new Bytes(), hmtx = new Bytes();
  let maxP = 0, maxC = 0, maxW = 0, xMax = 0, yMin = 0, yMax = 0;
  for (const [, rows] of all) {
    loca.u32(glyf.length);
    const o = outline(rows);
    glyf.add(o.data);
    const adv = (Math.max(...rows.map((r) => r.length)) + 1) * U;
    hmtx.u16(adv).u16(0);
    maxP = Math.max(maxP, o.points); maxC = Math.max(maxC, o.contours); maxW = Math.max(maxW, adv);
    xMax = Math.max(xMax, o.xMax); yMin = Math.min(yMin, o.yMin); yMax = Math.max(yMax, o.yMax);
  }
  loca.u32(glyf.length);

  // cmap format 4: runs of consecutive code points, then the 0xffff stop
  const segs: { s: number; e: number; g: number }[] = [];
  chars.forEach(([code], i) => {
    const last = segs[segs.length - 1];
    if (last && last.e === code - 1) last.e = code; else segs.push({ s: code, e: code, g: i + 1 });
  });
  segs.push({ s: 0xffff, e: 0xffff, g: 0 });
  const n = segs.length, pow = 2 ** Math.floor(Math.log2(n));
  const sub = new Bytes();
  sub.u16(4).u16(16 + n * 8).u16(0).u16(n * 2).u16(pow * 2).u16(Math.log2(pow)).u16(n * 2 - pow * 2);
  for (const q of segs) sub.u16(q.e);
  sub.u16(0);
  for (const q of segs) sub.u16(q.s);
  for (const q of segs) sub.u16(q.s === 0xffff ? 1 : q.g - q.s);
  for (let i = 0; i < n; i++) sub.u16(0);
  const cmap = new Bytes().u16(0).u16(1).u16(3).u16(1).u32(12).add(sub);

  const head = new Bytes().u32(0x10000).u32(0x10000).u32(0).u32(0x5f0f3cf5).u16(3).u16(EM)
    .u32(0).u32(0).u32(0).u32(0) // created / modified
    .u16(0).u16(yMin).u16(xMax).u16(yMax).u16(0).u16(8).u16(2).u16(1).u16(0);
  const hhea = new Bytes().u32(0x10000).u16(ASC * U).u16(-DESC * U).u16(0).u16(maxW).u16(0).u16(0).u16(xMax)
    .u16(1).u16(0).u16(0).u16(0).u16(0).u16(0).u16(0).u16(0).u16(all.length);
  const maxp = new Bytes().u32(0x10000).u16(all.length).u16(maxP).u16(maxC).u16(0).u16(0).u16(1)
    .u16(0).u16(0).u16(0).u16(0).u16(0).u16(0).u16(0).u16(0);
  const names: [number, string][] = [[1, PIXEL_FONT], [2, 'Regular'], [3, `${PIXEL_FONT} 1`], [4, PIXEL_FONT], [5, 'Version 1.0'], [6, PIXEL_FONT]];
  const name = new Bytes().u16(0).u16(names.length).u16(6 + names.length * 12);
  const text = new Bytes();
  for (const [id, s] of names) {
    name.u16(3).u16(1).u16(0x409).u16(id).u16(s.length * 2).u16(text.length);
    for (const c of s) text.u16(c.charCodeAt(0));
  }
  name.add(text);
  const os2 = new Bytes().u16(3).u16(6 * U).u16(400).u16(5).u16(0)
    .u16(U * 4).u16(U * 4).u16(0).u16(U).u16(U * 4).u16(U * 4).u16(0).u16(U * 3).u16(U).u16(U * 3).u16(0);
  for (let i = 0; i < 10; i++) os2.u8(0); // panose
  os2.u32(1).u32(0).u32(0).u32(0).str('VOXL').u16(0x40).u16(chars[0][0]).u16(chars[chars.length - 1][0])
    .u16(ASC * U).u16(-DESC * U).u16(0).u16(ASC * U).u16(DESC * U).u32(1).u32(0).u16(5 * U).u16(CAP * U).u16(0).u16(32).u16(1);
  const post = new Bytes().u32(0x30000).u32(0).u16(-U).u16(U).u32(1).u32(0).u32(0).u32(0).u32(0);

  const tables: [string, Bytes][] = [['OS/2', os2], ['cmap', cmap], ['glyf', glyf], ['head', head], ['hhea', hhea],
    ['hmtx', hmtx], ['loca', loca], ['maxp', maxp], ['name', name], ['post', post]];
  const p2 = 2 ** Math.floor(Math.log2(tables.length));
  const file = new Bytes().u32(0x10000).u16(tables.length).u16(p2 * 16).u16(Math.log2(p2)).u16(tables.length * 16 - p2 * 16);
  let off = 12 + tables.length * 16;
  let headAt = 0;
  const body = new Bytes();
  for (const [tag, t] of tables) {
    const len = t.length;
    t.pad4();
    if (tag === 'head') headAt = off;
    file.str(tag).u32(checksum(t)).u32(off).u32(len);
    body.add(t);
    off += t.length;
  }
  file.add(body);
  file.put32(headAt + 8, (0xb1b0afba - checksum(file)) >>> 0);
  return Uint8Array.from(file.bytes());
}

let installed = false;
/** Register the font with the page (once). Harmless where FontFace is missing. */
export function installPixelFont(): void {
  if (installed || typeof FontFace === 'undefined' || !document.fonts) return;
  installed = true;
  try {
    const face = new FontFace(PIXEL_FONT, buildPixelFont().buffer as ArrayBuffer);
    document.fonts.add(face);
    void face.load().catch((err) => console.warn('pixel font', err));
  } catch (err) { console.warn('pixel font', err); }
}
