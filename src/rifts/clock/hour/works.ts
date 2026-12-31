// What goes by your steps here. Every piece has a clock of its own, counted in
// blocks walked: to the right it runs on, to the left it runs back, and in the
// air it stands. Some hear you wherever you are in their room, some only while
// you stand on them. (Drawn with the tower's own boxes and wheels.)

import { clamp01, smooth } from '../../../engine/ease';
import { T, type Draw } from '../draw';
import { R, rnd } from '../plan';
import { chain, Gate, move, top, type Top } from '../works';

export abstract class Piece {
  abstract readonly s0: number; abstract readonly s1: number; abstract readonly y0: number; abstract readonly y1: number;
  tops: Top[] = [];
  gate: Gate | null = null;
  /** only steps taken on its own boards count */
  own = false;
  /** you walk on it without getting anywhere */
  tread = false;
  /** its room, where steps count (own = false) */
  z0 = 0; z1 = 0; n = 0;
  heard: 'crack' | 'gate' | '' = '';
  constructor(readonly lo: number, readonly hi: number, readonly start: number) { this.t = start; }
  t: number;
  /** `ds` blocks were walked. Returns how much of it went into this. */
  feel(ds: number, s: number, n: number, on: Top | null): number {
    if (this.own ? !on || !this.tops.includes(on) : n !== this.n || s < this.z0 || s > this.z1) return 0;
    const was = this.t;
    this.t = Math.max(this.lo, Math.min(this.hi, this.t + ds));
    return this.t - was;
  }
  abstract set(): void;
  abstract draw(d: Draw, t: number): void;
  reset(): void { this.t = this.start; this.set(); for (const q of this.tops) q.ds = q.dy = 0; this.heard = ''; }
}

/** A door on its own clock: how far it is up at a moment of it. The line on the floor is where its room begins. */
export class Door extends Piece {
  readonly s0: number; readonly s1: number; readonly y0: number; readonly y1: number;
  constructor(readonly s: number, readonly y: number, n: number, zone: [number, number], span: [number, number, number], readonly at: (t: number) => number) {
    super(...span);
    this.n = n; [this.z0, this.z1] = zone;
    this.s0 = s - 2; this.s1 = s + 2; this.y0 = y - 2; this.y1 = y + 8;
    this.gate = new Gate(s, y); this.gate.k = at(this.t);
  }
  set(): void { const g = this.gate!, was = g.k; g.k = this.at(this.t); this.heard = (was >= 0.32) !== (g.k >= 0.32) ? 'gate' : ''; }
  draw(d: Draw): void {
    this.gate!.draw(d);
    // a small dial over it: how much is left of its hour
    const k = this.gate!.k, y = this.y + 7.3;
    d.gear(T.brass_old, this.s, y, R - 0.6, 0.9, 0.24, this.t * 0.4); d.glowing = 0.5; for (const q of [0, 0.785]) d.box(T.dial, this.s, y, R - 0.75, 0.9, 0.9, 0.1, q); d.plain();
    d.box(T.iron, this.s + Math.sin(k * 6.28) * 0.18, y + Math.cos(k * 6.28) * 0.18, R - 0.85, 0.1, 0.5, 0.06, -k * 6.28);
    d.glowAt(this.s, y, R - 1, 0.8, k > 0.32 ? 0.3 : 0.5, k > 0.32 ? 0.42 : 0.2, k > 0.32 ? 0.6 : 0.08);
  }
}

/** A boat on a rail over a gap. It goes while you walk on it, much faster than you. */
export class Ferry extends Piece {
  readonly s0: number; readonly s1: number; readonly y0: number; readonly y1: number;
  override own = true;
  constructor(readonly s: number, readonly e: number, readonly y: number, readonly half: number, private gear: number) {
    super(0, (e - s - half * 2) / gear, 0);
    this.s0 = s - 3; this.s1 = e + 3; this.y0 = y - 4; this.y1 = y + 4;
    this.tops = [top(s + half, y, half)];
  }
  set(): void { move(this.tops[0], this.s + this.half + this.t * this.gear, this.y); }
  draw(d: Draw): void {
    const t = this.tops[0], w = this.half * 2, q = this.t * this.gear;
    d.box(T.brass_old, (this.s + this.e) / 2, this.y - 1.5, R + 1.3, this.e - this.s, 0.24, 0.3);
    d.box(T.brass, t.s, t.y - 0.13, R, w, 0.26, 3.1); d.box(T.case, t.s, t.y - 0.5, R, w - 0.3, 0.5, 2.8);
    for (const u of [-1, 1]) { d.gear(T.brass, t.s + u * (this.half - 0.7), t.y - 0.95, R + 1.25, 0.62, 0.3, -q / 0.62); d.box(T.brass_old, t.s + u * (this.half - 0.12), t.y + 0.4, R + 1.3, 0.16, 0.9, 0.16); }
    d.box(T.brass, t.s, t.y + 0.85, R + 1.3, w, 0.14, 0.14);
    d.glowAt(t.s, t.y + 0.3, R - 1.5, 1.4, 0.2, 0.28, 0.46);
  }
}

/** Stones over a gap; which of them are in their place goes by the hour. */
export class Span extends Piece {
  readonly s0: number; readonly s1: number; readonly y0: number; readonly y1: number;
  private k: number[] = [];
  constructor(readonly s: number, readonly e: number, readonly m: number, readonly y: number, n: number, zone: [number, number], span: [number, number, number], private at: (t: number, i: number) => number) {
    super(...span);
    this.n = n; [this.z0, this.z1] = zone;
    this.s0 = s - 2; this.s1 = e + 2; this.y0 = y - 9; this.y1 = y + 4;
    const w = (e - s) / m;
    for (let i = 0; i < m; i++) { this.tops.push(top(s + (i + 0.5) * w, y, w / 2 + 0.02)); this.k.push(1); }
    this.set(); this.heard = '';
  }
  get whole(): boolean { return this.tops.every((q) => q.on); }
  set(): void {
    let fell = false;
    this.tops.forEach((q, i) => { const k = clamp01(this.at(this.t, i)), was = q.on; this.k[i] = k; q.on = k > 0.55; if (was && !q.on) fell = true; });
    this.heard = fell ? 'crack' : '';
  }
  draw(d: Draw): void {
    const w = (this.e - this.s) / this.m;
    this.tops.forEach((q, i) => {
      const k = smooth(clamp01(this.k[i] / 0.55)), u = this.k[i] >= 0.55 ? 0 : 0.12 + 0.88 * (1 - k), a = rnd(i, 3, 5), b = rnd(i, 7, 5), c = rnd(i, 11, 5);
      const s = q.s + (a - 0.5) * 5 * u, y = q.y - 0.46 - u * (3.4 + b * 1.8), tilt = (a - 0.5) * 5 * u, r = R + 0.2 - (c - 0.5) * 3 * u;
      d.box(T.floor_side, s, y, r, w - 0.05, 0.92, 3.4, tilt); if (i % 2) d.box(T.iron, s, y - 0.7, r, w * 0.7, 0.5, 2.4, tilt);
      if (u) d.glowAt(s, y + 0.6, r - 1.8, 1, 0.3, 0.42, 0.75);
      else { const near = clamp01((this.k[i] - 0.55) / 0.45); if (near < 1) d.glowAt(s, y + 0.5, r - 1.7, 1.1, 0.5 * (1 - near), 0.34 * (1 - near), 0.14 * (1 - near)); } // (it will not hold for long)
    });
  }
}

/** A lift with a roller for a floor: to the left up, to the right down. */
export class Hoist extends Piece {
  readonly s0: number; readonly s1: number; readonly y0: number; readonly y1: number;
  override own = true; override tread = true;
  constructor(readonly s: number, readonly half: number, readonly bottom: number, readonly high: number, steps: number) {
    super(0, steps, steps);
    this.s0 = s - half - 3; this.s1 = s + half + 3; this.y0 = bottom - 5; this.y1 = high + 6;
    this.tops = [top(s, bottom, half)];
  }
  set(): void { move(this.tops[0], this.s, this.bottom + (this.high - this.bottom) * (1 - this.t / this.hi)); }
  draw(d: Draw): void {
    const { y } = this.tops[0], s = this.s, w = this.half * 2;
    roller(d, s, y, this.half, this.t);
    d.box(T.iron, s, y - 1.25, R, w + 0.1, 0.3, 3); for (const u of [-1, 1]) d.box(T.brass_old, s + u * (this.half + 0.02), y + 1.6, R + 1.4, 0.16, 5.4, 0.16);
    d.box(T.brass, s, y + 4.3, R + 1.4, w + 0.2, 0.22, 0.3); chain(d, s, y + 4.5, R + 1.4, 14);
  }
}
/** Rollers side by side, turned under your feet. */
function roller(d: Draw, s: number, y: number, half: number, t: number): void {
  const n = Math.round(half * 2 / 0.7), w = half * 2 / n;
  for (let i = 0; i < n; i++) { const q = s - half + (i + 0.5) * w; d.box(T.brass, q, y - 0.32, R, 0.44, 0.44, 2.9, t / 0.3); d.box(T.brass_old, q, y - 0.32, R, 0.44, 0.44, 2.8, t / 0.3 + 0.785); }
  for (const r of [R - 1.55, R + 1.55]) d.box(T.iron, s, y - 0.42, r, half * 2 + 0.1, 0.5, 0.16);
  d.glowAt(s, y + 0.2, R - 1.7, 1.2, 0.2, 0.28, 0.46);
}

/** A floor of plates that runs against you, exactly as fast as you walk. */
export class Belt extends Piece {
  readonly s0: number; readonly s1: number; readonly y0: number; readonly y1: number;
  override own = true; override tread = true;
  constructor(readonly s: number, readonly e: number, readonly y: number) {
    super(-1e9, 1e9, 0);
    this.s0 = s - 2; this.s1 = e + 2; this.y0 = y - 6; this.y1 = y + 4;
    this.tops = [top((s + e) / 2, y, (e - s) / 2)];
  }
  set(): void { /* it stays where it is; its plates don't */ }
  draw(d: Draw): void {
    const L = this.e - this.s, n = Math.floor(L / 1.5), g = L / n;
    for (let i = 0; i <= n; i++) {
      const q = ((i * g - this.t) % (L + g) + L + g) % (L + g) - g / 2, k = Math.min(1, clamp01((q + g / 2) / g), clamp01((L + g / 2 - q) / g));
      if (k > 0.02) { d.box(i % 2 ? T.brass : T.brass_old, this.s + Math.max(0.1, Math.min(L - 0.1, q)), this.y - 0.14, R, (g - 0.16) * k, 0.28, 3.1); d.box(T.iron, this.s + Math.max(0.1, Math.min(L - 0.1, q)), this.y - 0.46, R, g * 0.6 * k, 0.4, 2.4); }
    }
    for (const u of [this.s + 0.3, this.e - 0.3, (this.s + this.e) / 2]) d.gear(T.brass_old, u, this.y - 1.5, R + 0.4, 1.1, 0.6, this.t / 1.1);
    d.box(T.iron, (this.s + this.e) / 2, this.y - 2.5, R + 1.2, L, 0.3, 0.3);
  }
}

/** A candle: run its hour back and it grows, with you on it. */
export class Wax extends Piece {
  readonly s0: number; readonly s1: number; readonly y0: number; readonly y1: number;
  override own = true;
  constructor(readonly s: number, readonly half: number, readonly base: number, private low: number, readonly high: number, steps: number) {
    super(0, steps, steps);
    this.s0 = s - half - 3; this.s1 = s + half + 3; this.y0 = base - 2; this.y1 = high + 5;
    this.tops = [top(s, low, half)];
  }
  set(): void { move(this.tops[0], this.s, this.low + (this.high - this.low) * (1 - this.t / this.hi)); }
  draw(d: Draw): void {
    const { y } = this.tops[0], w = this.half * 2, H = y - this.base;
    for (let h = 0; h < H - 0.02; h += 1) { const k = Math.min(1, H - h); d.box(T.wax, this.s, this.base + h + k / 2, R + 0.1, w, k, 2.9); }
    d.box(T.wax_top, this.s, y - 0.06, R + 0.1, w + 0.14, 0.12, 3.04); d.box(T.brass, this.s, this.base + 0.12, R + 0.1, w + 0.6, 0.24, 3.4);
    for (const u of [-0.8, 0.3, 0.9]) d.box(T.wax, this.s + u * this.half, y - 0.5 - Math.abs(u) * 0.3, R - 1.4, 0.34, 0.9, 0.2);
    d.box(T.case, this.s, y + 0.22, R + 1.2, 0.1, 0.44, 0.1); d.glowAt(this.s, y + 0.85, R + 1.2, 0.85, 1.5, 0.85, 0.3, 1);
  }
}

/** A pendulum that goes by your steps: two of them take it from one side to the other. */
export class Bob extends Piece {
  readonly s0: number; readonly s1: number; readonly y0: number; readonly y1: number;
  private a = 0;
  constructor(readonly s: number, readonly y: number, readonly len: number, private wide: number, private beat: number, n: number, zone: [number, number], start: number) {
    super(-1e9, 1e9, start);
    this.n = n; [this.z0, this.z1] = zone;
    this.s0 = s - len; this.s1 = s + len; this.y0 = y - len - 4; this.y1 = y + 3;
    this.tops = [top(s, y - len, 1.75)]; this.set();
  }
  set(): void { this.a = -this.wide * Math.cos(this.t / this.beat * Math.PI); move(this.tops[0], this.s + Math.sin(this.a) * this.len, this.y - Math.cos(this.a) * this.len); }
  draw(d: Draw): void {
    const { s, y } = this.tops[0], a = this.a;
    d.box(T.brass, this.s + Math.sin(a) * this.len * 0.5, this.y - Math.cos(a) * this.len * 0.5, R + 1.5, 0.3, this.len, 0.3, a);
    d.gear(T.brass, this.s, this.y, R + 1.5, 1.1, 0.6, a); d.box(T.iron, this.s, this.y + 1, R + 2, 4, 0.5, 0.8);
    d.gear(T.brass_old, s, y - 1.5, R + 0.9, 2.1, 0.7, -a); d.box(T.brass, s, y - 0.12, R, 3.5, 0.24, 3); d.box(T.brass_old, s, y - 0.4, R, 3.1, 0.34, 2.6);
    d.glowAt(s, y + 0.25, R - 1.4, 1.2, 0.2, 0.28, 0.5);
  }
}
