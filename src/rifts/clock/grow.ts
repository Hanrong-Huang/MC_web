// What grows, opens and burns with the hour: the tree of the glasshouse, the
// flowers that each have an hour of their own, the candles, and the wheels in
// the floor of the gear well that take hold of whatever comes between them.

import { clamp01, easeOut, smooth } from '../../engine/ease';
import { T, type Draw } from './draw';
import { HOUR, R, rnd } from './plan';
import type { Dial, Time } from './time';
import { move, type Top, type Work } from './works';

const top = (s: number, y: number, w: number): Top => ({ s, y, w, on: false, ds: 0, dy: 0 });

/** A seed, a shoot, a tree: branches with pads of leaves, one a hop over the other. */
export class Tree implements Work {
  readonly s0: number; readonly s1: number; readonly y0: number; readonly y1: number;
  readonly tops: Top[] = [];
  private pads: { s: number; y: number; at: number; w: number; k: number }[] = [];
  private k = 0;
  /** planted at (s, y); pads up to y + h; full grown between hours b and c */
  constructor(readonly s: number, readonly y: number, readonly h: number, readonly dial: Dial, private a: number, private b: number) {
    this.s0 = s - 9; this.s1 = s + 9; this.y0 = y - 2; this.y1 = y + h + 5;
    // up through the middle, off to the right at the top; and two more to the left, for whoever looks round
    const x = [-2.7, 1, 3.5, 0.6, -2.8, 0, 2.9, -0.4, 2.4, 6.2, -0.9, -4.3], up = [...x.keys()].map((i) => (i < 10 ? (i + 1) / 10 * h : h + (i - 10) * 1.05));
    for (let i = 0; i < x.length; i++) {
      const q = { s: s + x[i], y: y + up[i], at: 0.24 + 0.6 * Math.min(1, i / 11), w: i === 9 ? 2.1 : 1.45, k: 0 };
      this.pads.push(q); this.tops.push(top(q.s, q.y, q.w));
    }
  }
  set(): void {
    this.k = this.dial.k(this.a, this.b);
    for (let i = 0; i < this.pads.length; i++) { const q = this.pads[i], t = this.tops[i]; q.k = smooth((this.k - q.at) / 0.16); t.on = q.k > 0.75; move(t, q.s, q.y - (1 - q.k) * 1.2); }
  }
  /** middle of the trunk at a height */
  private bend(h: number): number { return this.s + Math.sin(h * 0.33 + 0.4) * 0.8 - 0.3; }
  draw(d: Draw): void {
    const k = this.k, H = this.h * smooth(k * 1.02) + 0.5, n = Math.ceil(H / 0.95), y = this.y;
    // the seed's own light while there is nothing else
    if (k < 0.1) d.glowAt(this.s, y + 0.5, R + 1.2, 1.3, 0.5, 0.9, 0.35, 2);
    for (let i = 0; i < n; i++) { const h = Math.min(H, i * 0.95 + 0.4), th = (0.35 + 1.25 * k) * (1 - h / (this.h * 1.25)) + 0.16; d.box(T.bark, this.bend(h), y + h, R + 1.3, th, 1.12, th, Math.cos(h * 0.33 + 0.4) * -0.26); }
    for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.4; d.box(T.bark, this.s + Math.cos(a) * 0.9 * k, y + 0.12, R + 1.3 + Math.sin(a) * 0.8 * k, 1.1 * k, 0.34 * k, 0.34 * k, Math.cos(a) * -0.35); }
    for (let i = 0; i < this.pads.length; i++) {
      const q = this.pads[i], g = q.k; if (g <= 0.01) continue;
      const py = q.y - (1 - g) * 1.2, b = this.bend(q.y - y - 0.6), len = Math.abs(q.s - b) * g;
      d.box(T.bark, b + (q.s - b) * 0.5 * g, py - 0.62, R + 0.8, len + 0.3, 0.3, 0.3, Math.sign(q.s - b) * 0.24);
      const w = q.w * 2 * g;
      d.box(T.leaf, q.s, py - 0.15, R, w, 0.3, 2.9 * g); d.tint(0.82, 0.9, 0.8); d.box(T.leaf, q.s + 0.2, py - 0.42, R + 0.3, w * 0.8, 0.3, 2.3 * g); d.plain();
      for (const u of [-1, 1]) d.box(T.leaf, q.s + u * w * 0.5, py - 0.1, R + 0.2, 0.7 * g, 0.24, 2.2 * g, u * -0.5);
      if (k > 0.97) for (let j = 0; j < 2; j++) d.box(T.petal, q.s + (rnd(i, j) - 0.5) * w, py + 0.1, R - 0.7 + rnd(i, j, 2) * 1.6, 0.3, 0.22, 0.3, rnd(i, j, 3));
    }
    // the crown
    const c = smooth((k - 0.86) / 0.14);
    if (c > 0.02) for (let i = 0; i < 9; i++) { const a = i * 2.4, u = 1.1 + (i % 3) * 0.9; d.box(i % 4 === 3 ? T.petal : T.leaf, this.bend(this.h) + Math.cos(a) * u * c, y + this.h + 1.6 + Math.sin(a) * 0.9 * c + (i % 3) * 0.3, R + 1.9, 1.7 * c, 1.3 * c, 1.5 * c, rnd(i, 4) - 0.5); }
  }
  reset(): void { this.dial.reset(); this.set(); }
}

/** Flowers over a gap. Each is open for a while round its own hour. */
export class Flowers implements Work {
  readonly s0: number; readonly s1: number; readonly y0: number; readonly y1: number;
  readonly tops: Top[] = [];
  private open: number[] = [];
  constructor(private at: { s: number; y: number; hour: number }[], readonly dial: Dial, private half: number) {
    const ys = at.map((q) => q.y); this.s0 = at[0].s - 3; this.s1 = at[at.length - 1].s + 3; this.y0 = Math.min(...ys) - 9; this.y1 = Math.max(...ys) + 4;
    for (const q of at) { this.tops.push(top(q.s, q.y, 1.5)); this.open.push(0); }
  }
  set(): void { this.at.forEach((q, i) => { const k = smooth((this.half + 0.16 - Math.abs(this.dial.t - q.hour)) / 0.16); this.open[i] = k; this.tops[i].on = k > 0.6; }); }
  draw(d: Draw): void {
    this.at.forEach((q, i) => {
      const k = this.open[i], y = q.y - 0.12, a0 = 1.32 * (1 - k);
      for (let h = q.y - 8.5, n = 0; h < y - 0.3; h += 0.8, n++) d.box(T.leaf, q.s + Math.sin(h * 0.8 + i) * 0.16, h, R + 0.2, 0.3, 0.86, 0.3);
      d.box(T.brass, q.s, y - 0.12, R, 0.9, 0.3, 0.9);
      if (k > 0.5) { d.glowing = 0.18; d.box(T.petal, q.s, y - 0.02, R, 2.5 * k, 0.2, 2.5 * k); d.glowing = 0; }
      for (const u of [-1, 1]) for (let j = -1; j <= 1; j++) d.box(T.petal, q.s + u * (0.45 + Math.cos(a0) * 0.72), y + 0.05 + Math.sin(a0) * 0.75, R + j * 0.82 * (0.45 + 0.55 * k), 1.45, 0.17, 0.86, u * a0);
      d.glowAt(q.s, y + 0.5, R - 0.3, 0.6 + 0.9 * k, 0.6 * k + 0.12, 0.42 * k + 0.05, 0.2 * k + 0.1);
    });
  }
  reset(): void { this.dial.reset(); this.set(); }
}

/** Candles that burn down as time runs on, and grow again as it runs back. */
export class Candles implements Work {
  readonly s0: number; readonly s1: number; readonly y0: number; readonly y1: number;
  readonly tops: Top[] = [];
  constructor(private at: { s: number; y: number; hour: number }[], readonly dial: Dial, private rate: number, private lo: number) {
    this.s0 = at[0].s - 3; this.s1 = at[at.length - 1].s + 3; this.y0 = lo - 4; this.y1 = Math.max(...at.map((q) => q.y)) + 5;
    for (const q of at) this.tops.push(top(q.s, q.y, 1.28));
  }
  set(): void { this.at.forEach((q, i) => { const t = this.tops[i]; t.on = true; move(t, q.s, Math.max(this.lo + 0.5 + i * 0.1, q.y + (q.hour - this.dial.t) * this.rate)); }); }
  draw(d: Draw): void {
    this.at.forEach((q, i) => {
      const y = this.tops[i].y, lo = this.lo - 2.5;
      d.light = 0.9; d.box(T.wax, q.s, (y + lo) / 2, R, 2.36, y - lo, 2.5); d.box(T.wax_top, q.s, y - 0.09, R, 2.56, 0.2, 2.7);
      for (let j = 0; j < 4; j++) { const l = 0.5 + rnd(i, j, 5) * 1.5; d.box(T.wax, q.s + (j / 3 - 0.5) * 2.2, y - l / 2, R - 1.3, 0.36, l, 0.2); }
      d.box(T.brass, q.s, lo, R, 3.2, 0.5, 3.3); d.box(T.brass_old, q.s, lo - 1, R, 0.8, 1.8, 0.8);
      d.box(T.iron, q.s, y + 0.18, R + 1, 0.1, 0.5, 0.1); d.glowAt(q.s, y + 0.86, R + 1, 0.5, 1.6, 0.85, 0.3, 1); d.glowAt(q.s, y + 0.8, R + 0.9, 1.9, 0.34, 0.18, 0.06);
    });
  }
  reset(): void { this.dial.reset(); this.set(); for (const t of this.tops) t.ds = t.dy = 0; }
}

/** Two wheels in the floor that bite into one another while time runs. */
export class Grinder {
  private turn = 0;
  constructor(readonly s: number, readonly y: number) {}
  /** how hard they bite just now, 0..1 */
  bite = 0;
  update(time: Time): void { this.turn += time.dh * HOUR / 1.55; this.bite = clamp01((Math.abs(time.flow) - 0.15) * 2); }
  draw(d: Draw, time: Time): void {
    const { s, y, turn: q } = this, c = y - 1.36;
    d.box(T.dial_dark, s, y - 1.7, R - 0.72, 5.7, 2.3, 0.3); // (what the front pair is seen against)
    d.gear(T.brass, s - 1.36, c, R - 1.35, 1.5, 0.8, q); d.gear(T.brass_old, s + 1.36, c, R - 1.35, 1.5, 0.8, -q + 0.26);
    for (const z of [0.1, 1.5]) { d.gear(T.iron, s - 1.36, c, R + z, 1.5, 0.9, q); d.gear(T.brass, s + 1.36, c, R + z, 1.5, 0.9, -q + 0.26); }
    if (this.bite > 0.05) { d.glowAt(s, y + 0.25, R - 1, 1 + this.bite * 0.7, 0.9 * this.bite, 0.32 * this.bite, 0.07 * this.bite); }
    d.box(T.brass, s - 3.05, y + 0.02, R, 0.3, 0.14, 3.6); d.box(T.brass, s + 3.05, y + 0.02, R, 0.3, 0.14, 3.6); void time;
  }
}
export { easeOut };
