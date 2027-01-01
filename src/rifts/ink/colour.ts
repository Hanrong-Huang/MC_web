// How far colour has come on the scroll: one byte a block, painted by throws of
// ink, washed away by rain and by the dragon. The shaders read it (wash.ts).

import * as THREE from 'three';
import { INK_U, NO_MAP } from './wash';
import { LEN, LOW, sheet, TALL, uOf, X0 } from './scroll';

const W = LEN, H = TALL;
/** texel column of u: the map runs left to right, the scroll right to left */
const col = (u: number): number => W - 1 - u;
interface Blob { u: number; y: number; rx: number; ry: number; t: number; secs: number; on: boolean; seed: number }

export class Colour {
  private data = new Uint8Array(W * H * 2);
  private tex: THREE.DataTexture;
  private blobs: Blob[] = Array.from({ length: 10 }, () => ({ u: 0, y: 0, rx: 0, ry: 0, t: 0, secs: 0.3, on: false, seed: 0 }));
  private dirty = true;
  private idle = 0;

  constructor() {
    const s = sheet(), d = this.data;
    // ink stands thick at the edge of the rock and thins out inside it
    const far = new Uint8Array(W * H).fill(255), queue = new Int32Array(W * H);
    let n = 0, i = 0;
    for (let y = 0; y < H; y++) for (let u = 0; u < W; u++) {
      const q = u + y * W;
      if (!s.at(u, y + LOW)) { d[(col(u) + y * W) * 2 + 1] = 255; continue; }
      if (!s.at(u, y + LOW + 1) || (u > 0 && !s.at(u - 1, y + LOW)) || (u < W - 1 && !s.at(u + 1, y + LOW))) { far[q] = 0; queue[n++] = q; }
    }
    while (i < n) {
      const q = queue[i++], u = q % W, y = (q / W) | 0, f = far[q];
      d[(col(u) + y * W) * 2 + 1] = Math.max(0, Math.min(255 - s.thin[q], 272 - f * 50));
      for (const [du, dy] of [[1, 0], [-1, 0], [0, -1], [0, 1]]) {
        const a = u + du, b = y + dy, r = a + b * W;
        if (a < 0 || a >= W || b < 0 || b >= H || far[r] !== 255 || !s.at(a, b + LOW)) continue;
        far[r] = f + 1; queue[n++] = r;
      }
    }
    // the air beside ground that has run out is bare as well, or its edge would show as a rim
    const held = new Set<number>();
    for (const p of s.pieces) for (let k = 0; k < p.cells.length; k += 3) held.add(p.cells[k] + (p.cells[k + 1] - LOW) * W);
    for (let y = 0; y < H; y++) for (let u = 0; u < W; u++) {
      if (s.at(u, y + LOW) || held.has(u + y * W)) continue;
      let t = 0;
      for (let b = Math.max(0, y - 1); b <= Math.min(H - 1, y + 1); b++) for (let a = Math.max(0, u - 1); a <= Math.min(W - 1, u + 1); a++) t = Math.max(t, s.thin[a + b * W]);
      d[(col(u) + y * W) * 2 + 1] = 255 - t;
    }
    this.tex = new THREE.DataTexture(d, W, H, THREE.RGFormat, THREE.UnsignedByteType);
    this.tex.magFilter = this.tex.minFilter = THREE.LinearFilter;
    this.tex.unpackAlignment = 1;
    const t = this.tex; (t as unknown as { clone: () => unknown }).clone = () => t;
    INK_U.uInkMap.value = t;
    // (texel k covers the block x = X0 + 1 - W + k)
    INK_U.uInkBox.value.set(X0 + 1 - W, LOW, 1 / W, 1 / H);
    INK_U.uInk.value.set(1, 0, 0, 0);
  }

  /** Everything has its colour, and nothing runs out into bare paper any more. */
  full(): void { this.data.fill(255); this.dirty = true; this.idle = 1; }

  at(x: number, y: number): number {
    const u = Math.floor(uOf(x) + 0.5), v = Math.floor(y) - LOW;
    return u < 0 || u >= W || v < 0 || v >= H ? 0 : this.data[(col(u) + v * W) * 2] / 255;
  }

  /** Colour spreads from here (u and y as on the sheet, in blocks). */
  splash(u: number, y: number, rx: number, ry = rx, secs = 0.32): void {
    const b = this.blobs.find((o) => !o.on) ?? this.blobs[0];
    b.u = u; b.y = y; b.rx = rx; b.ry = ry; b.t = 0; b.secs = secs; b.on = true; b.seed = Math.random() * 100;
  }

  private spread(b: Blob, dt: number): void {
    b.t += dt;
    const k = Math.min(1, b.t / b.secs), e = 1 - (1 - k) * (1 - k), rx = b.rx * e, ry = b.ry * e, d = this.data;
    const u0 = Math.max(0, Math.floor(b.u - rx - 2)), u1 = Math.min(W - 1, Math.ceil(b.u + rx + 2)), y0 = Math.max(0, Math.floor(b.y - ry - 2 - LOW)), y1 = Math.min(H - 1, Math.ceil(b.y + ry + 2 - LOW));
    for (let y = y0; y <= y1; y++) for (let u = u0; u <= u1; u++) {
      const dx = (u - b.u) / Math.max(0.5, rx), dy = (y + LOW + 0.5 - b.y) / Math.max(0.5, ry), l = Math.sqrt(dx * dx + dy * dy);
      // an uneven rim, with a few runners
      const a = Math.atan2(dy, dx), rim = 1 + 0.1 * Math.sin(a * 5 + b.seed) + 0.07 * Math.sin(a * 11 + b.seed * 3), v = (rim - l) * Math.max(rx, ry) * 0.6 + 0.5;
      if (v <= 0) continue;
      const i = (col(u) + y * W) * 2, c = v >= 1 ? 255 : v * 255;
      if (c > d[i]) d[i] = c;
    }
    if (k >= 1) b.on = false;
    this.dirty = true;
  }

  /** Set a box to `v` (0..1) at once, growing out half a block. */
  fill(u0: number, u1: number, y0: number, y1: number, v: number): void {
    const d = this.data;
    for (let y = Math.max(0, y0 - LOW); y <= Math.min(H - 1, y1 - LOW); y++) for (let u = Math.max(0, u0); u <= Math.min(W - 1, u1); u++) { const i = (col(u) + y * W) * 2; d[i] = v > 0 ? Math.max(d[i], v * 255) : 0; }
    this.dirty = true;
  }

  /** Colour runs off, `by` of it (0..1), within a box. */
  wash(u0: number, u1: number, y0: number, y1: number, by: number): void {
    const d = this.data, m = by * 255;
    let any = false;
    for (let y = Math.max(0, Math.floor(y0 - LOW)); y <= Math.min(H - 1, y1 - LOW); y++) for (let u = Math.max(0, Math.floor(u0)); u <= Math.min(W - 1, u1); u++) {
      const i = (col(u) + y * W) * 2;
      if (d[i] > 0) { d[i] = Math.max(0, d[i] - m); any = true; }
    }
    if (any) this.dirty = true;
  }

  /** How much of what is around has its colour (every few cells are looked at). */
  share(u: number, y: number): number {
    const d = this.data;
    let n = 0, c = 0;
    for (let v = Math.max(0, Math.floor(y) - LOW - 5); v < Math.min(H, y - LOW + 6); v += 2) for (let a = Math.max(0, Math.floor(u) - 10); a < Math.min(W, u + 12); a += 2) { n++; c += d[(col(a) + v * W) * 2]; }
    return n ? c / n / 255 : 0;
  }

  update(dt: number): void {
    for (let i = 0; i < this.blobs.length; i++) if (this.blobs[i].on) this.spread(this.blobs[i], dt);
    // (the whole sheet is 160 kB: sent on at most thirty times a second)
    this.idle += dt;
    if (this.dirty && this.idle > 0.03) { this.dirty = false; this.idle = 0; this.tex.needsUpdate = true; }
  }

  dispose(): void { INK_U.uInk.value.set(0, 0, 0, 0); INK_U.uInkMap.value = NO_MAP; this.tex.dispose(); }
}
