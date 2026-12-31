// The contraptions of the tower. Each has a small clock of its own (time.ts) that
// runs on with the tower's time and back with it, and gives the player tops to
// stand on (`Top`). You ride along with a top that moves. All of them are broken,
// spent or on their way down: what they once did for you is in their past.

import { clamp01, easeOut, smooth } from '../../engine/ease';
import { T, type Draw } from './draw';
import { R, rnd } from './plan';
import { Dial, type Time } from './time';

/** Something to stand on: its middle, its top, half its width. */
export interface Top {
  s: number; y: number; w: number; on: boolean;
  /** how far it went this frame */
  ds: number; dy: number;
}
export const top = (s: number, y: number, w: number, on = true): Top => ({ s, y, w, on, ds: 0, dy: 0 });
export const move = (t: Top, s: number, y: number): void => { t.ds = s - t.s; t.dy = y - t.y; t.s = s; t.y = y; };

export interface Work {
  /** where it is (for drawing, and to look up who stands on what) */
  s0: number; s1: number; y0: number; y1: number;
  tops: Top[];
  dial?: Dial;
  /** how readily it runs back (1 = as time does) */
  heavy?: number;
  /** asleep until the player is past this, on this storey */
  wake?: number;
  /** the time is known: put everything where it belongs. `ride`: the top the player is on */
  set(time: Time, ride: Top | null, dt: number): void;
  draw(d: Draw, time: Time): void;
  reset(): void;
  /** something to hear: it came down, it broke (the level plays it) */
  heard?: 'slam' | 'crack' | '';
}

/** A piece is in its place, and bears, from this much of its way on. */
const SEAT = 0.7;
/** Stones that were a bridge or a stair, and fall. What looks in its place is:
 *  a loose one hangs well below, askew, and glows. */
export class Stones implements Work {
  readonly s0: number; readonly s1: number; readonly y0: number; readonly y1: number;
  readonly tops: Top[] = [];
  heard: 'slam' | 'crack' | '' = '';
  private k: number[] = [];
  private y: number;
  readonly dial: Dial;
  /** n pieces from s to e, climbing from y to y1; they fall within `secs`, the far ones first, once somebody is past `wake` */
  constructor(readonly s: number, readonly e: number, readonly n: number, y: number, y1: number, readonly secs: number, readonly wake: number) {
    this.s0 = s - 2; this.s1 = e + 2; this.y0 = y - 9; this.y1 = y1 + 4; this.y = y;
    this.dial = new Dial(0, secs, 0, true);
    const w = (e - s) / n;
    for (let i = 0; i < n; i++) { this.tops.push(top(s + (i + 0.5) * w, y + (y1 - y) * (i + 1) / n, w / 2 + 0.02)); this.k.push(1); }
  }
  /** every piece is in its place */
  get whole(): boolean { return this.k.every((k) => k >= SEAT); }
  set(): void {
    const n = this.n, all = this.dial.k(this.secs, 0.25), step = Math.min(0.55, 7 / n);
    let fell = false;
    for (let i = 0; i < n; i++) { const k = clamp01(all * (n * step + 1) - i * step), was = this.tops[i].on; this.k[i] = k; this.tops[i].on = k >= SEAT; if (was && !this.tops[i].on) fell = true; }
    this.heard = fell ? 'crack' : '';
  }
  draw(d: Draw): void {
    const w = (this.e - this.s) / this.n, stair = this.y1 - 4 > this.y + 1;
    for (let i = 0; i < this.n; i++) {
      const t = this.tops[i], k = Math.min(1, this.k[i] / SEAT), e = k * k * (3 - 2 * k), u = k >= 1 ? 0 : 0.14 + 0.86 * (1 - e), a = rnd(i, 3), b = rnd(i, 7), c = rnd(i, 11);
      const s = t.s + (a - 0.5) * 7 * u, y = t.y - 0.46 - u * (3.1 + b * 1.6 + (t.y - this.y) * 0.8) + Math.sin(k * 3.14) * (1.6 + c * 2), tilt = (a - 0.5) * 5 * u, r = R + 0.2 - (c - 0.5) * 3 * u;
      d.box(T.floor_side, s, y, r, w - 0.04, 0.92, 3.5, tilt);
      if (stair) d.box(T.brick, s, y - 0.8, r + 0.3, w - 0.1, 0.7, 2.6, tilt); else if (i % 2) d.box(T.iron, s, y - 0.72, r, w * 0.7, 0.55, 2.4, tilt);
      if (k > 0.02 && k < 1) d.glowAt(s, y + 0.6, r - 1.8, 1.1, 0.5, 0.6, 1);
      else if (k >= 1 && this.k[i] < 1) { const q = 1 - (this.k[i] - SEAT) / (1 - SEAT); d.glowAt(s, y + 0.55, r - 1.7, 1.3, 0.7 * q, 0.8 * q, q); } // (a flash as it sits)
    }
    // where it goes: the marks its pieces left on either side
    if (!this.whole) for (const [q, y] of [[this.s - 0.15, this.y], [this.e + 0.15, this.y1 - 4]] as const) d.glowAt(q, y + 0.1, R - 1.2, 0.8, 0.3, 0.42, 0.75);
  }
  reset(): void { this.dial.reset(); this.set(); this.heard = ''; for (const t of this.tops) t.ds = t.dy = 0; }
}

/** Plates on a chain over a gap from s to e. The chain runs the wrong way. */
export class Plates implements Work {
  readonly s0: number; readonly s1: number; readonly y0: number; readonly y1: number;
  readonly tops: Top[] = [];
  private span: number; private n: number; private first = true; private q = 0;
  constructor(readonly s: number, readonly e: number, readonly y: number, private speed = -3, private gap = 4.4) {
    this.s0 = s - 3; this.s1 = e + 3; this.y0 = y - 7; this.y1 = y + 4;
    this.n = Math.ceil((e - s + 3) / gap); this.span = this.n * gap;
    for (let i = 0; i < this.n; i++) this.tops.push(top(s, y, 1.45));
  }
  set(time: Time): void {
    this.q = time.w * this.speed;
    for (let i = 0; i < this.n; i++) {
      const t = this.tops[i], q = ((i * this.gap + this.q) % this.span + this.span) % this.span, x = this.s - 1.5 + q, far = Math.abs(x - t.s) > this.gap;
      move(t, x, this.y + Math.sin(q * 0.9) * 0.2);
      if (far || this.first) t.ds = t.dy = 0;
      t.on = x > this.s - 0.4 && x < this.e + 0.4;
    }
    this.first = false;
  }
  draw(d: Draw): void {
    const turn = this.q / 1.5, L = this.e - this.s;
    for (const t of this.tops) {
      const k = Math.min(1, clamp01((t.s - this.s + 1.5) / 1.4), clamp01((this.e + 1.4 - t.s) / 1.4));
      if (k <= 0.02) continue;
      d.box(T.brass, t.s, t.y - 0.18, R, 2.9 * k, 0.36, 3 * k); d.box(T.iron, t.s, t.y - 0.52, R, 2.1 * k, 0.4, 1.6 * k);
      for (const u of [-1.1, 1.1]) d.box(T.iron, t.s + u * k, t.y - 1.1, R + 1.2, 0.14, 1.1, 0.14);
    }
    // the chain under them, and the wheels it runs over
    for (let i = 0, m = Math.floor(L / 0.8); i < m; i++) { const q = ((i * 0.8 + this.q) % L + L) % L; d.box(i % 2 ? T.iron : T.brass_old, this.s + q, this.y - 1.65, R + 1.2, 0.62, i % 2 ? 0.2 : 0.34, 0.24); }
    d.gear(T.brass_old, this.s + 0.4, this.y - 3.1, R + 1.2, 1.55, 0.5, turn); d.gear(T.brass_old, this.e - 0.4, this.y - 3.1, R + 1.2, 1.55, 0.5, turn);
  }
  reset(): void { this.first = true; }
}

/** a chain from y up out of the picture */
export function chain(d: Draw, s: number, y: number, r: number, n = 24): void { for (let h = y + 0.7 - y % 0.7, i = 0; i < n; h += 0.7, i++) d.box(i % 2 ? T.iron : T.brass_old, s, h, r, i % 2 ? 0.14 : 0.3, 0.52, 0.16); }

/** A weight that came down off its chain. Stand on it, and go back up with it. */
export class Weight implements Work {
  readonly s0: number; readonly s1: number; readonly y0: number; readonly y1: number;
  readonly tops: Top[];
  heard: 'slam' | 'crack' | '' = '';
  readonly dial: Dial;
  private k = 0; private dust = 0;
  constructor(readonly s: number, readonly half: number, readonly lo: number, readonly hi: number, readonly secs: number, readonly wake: number) {
    this.s0 = s - half - 4; this.s1 = s + half + 4; this.y0 = lo - 5; this.y1 = hi + 9;
    this.dial = new Dial(0, secs, 0, true);
    this.tops = [top(s, hi, half)];
  }
  /** it is on its way (nobody should be under it) */
  get falling(): boolean { return this.k > 0.02 && this.k < 1; }
  set(_t: Time, _r: Top | null, dt: number): void {
    const was = this.k, q = clamp01((this.dial.t - 0.3) / (this.secs - 0.3));
    this.k = q ** 1.7;
    this.heard = was < 1 && this.k >= 1 ? 'slam' : '';
    if (this.heard) this.dust = 1;
    this.dust = Math.max(0, this.dust - dt * 2);
    const t = this.dial.t, tremble = t > 0 && t < 0.3 ? Math.sin(t * 90) * 0.05 : 0;
    move(this.tops[0], this.s, this.hi - (this.hi - this.lo) * this.k + tremble);
  }
  draw(d: Draw): void {
    const { s, y } = this.tops[0], w = this.half * 2;
    d.box(T.brass, s, y - 0.12, R, w, 0.24, 3.2); d.box(T.iron, s, y - 0.7, R, w - 0.2, 0.94, 3); d.box(T.brass_old, s, y - 1.28, R, w + 0.1, 0.24, 3.2);
    d.gear(T.brass, s, y - 0.72, R - 1.56, 0.42, 0.2, 0.3);
    for (const u of [-1, 1]) d.box(T.brass_old, s + u * (this.half - 0.25), y + 1.5, R + 1.35, 0.16, 3, 0.16);
    d.box(T.brass, s, y + 3, R + 1.35, w, 0.2, 0.3);
    if (this.k < 0.02) chain(d, s, y + 3, R + 1.35);
    else { chain(d, s, y + 3.1, R + 1.35, 3); chain(d, s, this.hi + 4.6, R + 1.35, 18); } // (snapped)
    if (this.k >= 1) d.glowAt(s, y + 0.3, R - 1.5, 1.6, 0.16, 0.24, 0.46);
    if (this.dust > 0) for (const u of [-1, 1]) d.glowAt(s + u * (this.half + (1 - this.dust) * 2), y - 0.8, R - 1, 1.2, 0.4 * this.dust, 0.3 * this.dust, 0.2 * this.dust);
  }
  reset(): void { this.dial.reset(); this.k = 0; this.dust = 0; const t = this.tops[0]; t.s = this.s; t.y = this.hi; t.ds = t.dy = 0; }
}

/** Seats on an endless chain between two storeys, all of them going down. */
export class Bucket implements Work {
  readonly s0: number; readonly s1: number; readonly y0: number; readonly y1: number;
  readonly tops: Top[] = [];
  private span: number; private n: number; private first = true; private q = 0;
  constructor(readonly s: number, readonly half: number, readonly lo: number, readonly hi: number, private speed = 2.2, private gap = 4.2) {
    this.s0 = s - half - 4; this.s1 = s + half + 4; this.y0 = lo - 5; this.y1 = hi + 7;
    this.n = Math.ceil((hi - lo + 5) / gap); this.span = this.n * gap;
    for (let i = 0; i < this.n; i++) this.tops.push(top(s, lo, half));
  }
  set(time: Time): void {
    this.q = time.w * this.speed;
    this.tops.forEach((t, i) => {
      const y = this.lo - 2.5 + ((i * this.gap - this.q) % this.span + this.span) % this.span, far = Math.abs(y - t.y) > this.gap;
      move(t, this.s, y);
      if (far || this.first) t.ds = t.dy = 0;
      t.on = y > this.lo - 1.6 && y < this.hi + 1.7;
    });
    this.first = false;
  }
  draw(d: Draw): void {
    const w = this.half * 2;
    for (const t of this.tops) {
      const k = Math.min(1, clamp01((t.y - this.lo + 2.4) / 0.9), clamp01((this.hi + 2.4 - t.y) / 0.9));
      if (k < 0.02) continue;
      d.box(T.case, t.s, t.y - 0.12, R, w * k, 0.24, 3 * k); d.box(T.brass, t.s, t.y - 0.36, R, (w + 0.1) * k, 0.26, 3.1 * k); d.box(T.iron, t.s, t.y + 0.5, R + 1.4, w * 0.8 * k, 1.2 * k, 0.16);
    }
    for (const u of [-1, 1]) for (let i = 0, L = this.hi - this.lo + 4, m = Math.floor(L / 0.7); i < m; i++) { const y = this.lo - 2 + ((i * 0.7 - this.q) % L + L) % L; d.box(i % 2 ? T.iron : T.brass_old, this.s + u * this.half * 0.8, y, R + 1.55, i % 2 ? 0.14 : 0.3, 0.54, 0.16); }
    for (const [y, k] of [[this.lo - 2.4, 1], [this.hi + 2.6, 1]] as const) d.gear(T.brass_old, this.s, y, R + 1.6, 1.5 * k, 0.5, -this.q / 1.5);
  }
  reset(): void { this.first = true; }
}

/** One of six seats on a great wheel that has run down: its past is up and over. */
export class Great implements Work {
  readonly s0: number; readonly s1: number; readonly y0: number; readonly y1: number;
  readonly tops: Top[] = [];
  readonly dial: Dial;
  /** round (s, y), radius r, from angle a (where it came to rest) to b, in `secs` */
  constructor(readonly s: number, readonly y: number, readonly r: number, private a: number, private b: number, private secs: number) {
    this.s0 = s - r - 5; this.s1 = s + r + 5; this.y0 = y - r - 3; this.y1 = y + r + 8;
    this.dial = new Dial(0, secs, secs);
    for (let i = 0; i < 6; i++) this.tops.push(top(s, y, i ? 1.5 : 1.7));
    this.set();
  }
  /** 0 at rest .. 1 all the way back */
  get u(): number { return 1 - this.dial.t / this.secs; }
  set(): void { const q = this.a + (this.b - this.a) * smooth(this.u); this.tops.forEach((t, i) => move(t, this.s + Math.cos(q + i * 1.0472) * this.r, this.y + Math.sin(q + i * 1.0472) * this.r)); }
  draw(d: Draw): void {
    const { s: hs, y: hy, r } = this, a = this.a + (this.b - this.a) * smooth(this.u);
    d.gear(T.brass_old, hs, hy, R + 2.3, r + 0.3, 0.7, -a); d.gear(T.brass, hs, hy, R + 1.6, 2.6, 0.9, -a);
    this.tops.forEach((t, i) => {
      const b = a + i * 1.0472;
      d.box(T.iron, hs + Math.cos(b) * r * 0.5, hy + Math.sin(b) * r * 0.5, R + 1.5, r, 0.3, 0.3, b);
      d.box(i ? T.case : T.brass, t.s, t.y - 0.12, R + 0.1, t.w * 2, 0.24, 2.9); d.box(T.iron, t.s, t.y - 0.42, R + 0.3, t.w * 1.6, 0.34, 2);
    });
  }
  reset(): void { this.dial.reset(); this.set(); for (const t of this.tops) t.ds = t.dy = 0; }
}

/** A pendulum that has all but stopped. Hours ago it swung from ledge to ledge. */
export class Pendulum implements Work {
  readonly s0: number; readonly s1: number; readonly y0: number; readonly y1: number;
  readonly tops: Top[];
  readonly dial: Dial;
  private a = 0;
  constructor(readonly s: number, readonly y: number, readonly len: number, private wide: number, private secs = 6, private beat = 2.5) {
    this.s0 = s - len; this.s1 = s + len; this.y0 = y - len - 6; this.y1 = y + 3;
    this.dial = new Dial(0, secs, secs);
    this.tops = [top(s, y - len, 1.75)];
    this.set(); this.tops[0].ds = this.tops[0].dy = 0;
  }
  set(): void { const t = this.dial.t; this.a = this.wide * Math.exp(-t / (this.secs * 0.42)) * Math.cos(t / this.beat * 6.2832); move(this.tops[0], this.s + Math.sin(this.a) * this.len, this.y - Math.cos(this.a) * this.len); }
  draw(d: Draw): void {
    const { s, y } = this.tops[0], a = this.a;
    d.box(T.brass, this.s + Math.sin(a) * this.len * 0.5, this.y - Math.cos(a) * this.len * 0.5, R + 1.5, 0.3, this.len, 0.3, a);
    d.gear(T.brass, this.s, this.y, R + 1.5, 1.3, 0.6, a); d.box(T.iron, this.s, this.y + 1.2, R + 2, 5, 0.6, 0.8);
    d.gear(T.brass_old, s, y - 1.5, R + 0.9, 2.1, 0.7, -a); d.box(T.brass, s, y - 0.12, R, 3.5, 0.24, 3); d.box(T.brass_old, s, y - 0.4, R, 3.1, 0.34, 2.6);
    d.glowAt(s, y + 0.25, R - 1.4, 1.2, 0.2, 0.28, 0.5);
  }
  reset(): void { this.dial.reset(); this.set(); this.tops[0].ds = this.tops[0].dy = 0; }
}

/** The one lift that still goes: up while you stand on it. */
export class Climb implements Work {
  readonly s0: number; readonly s1: number; readonly y0: number; readonly y1: number;
  readonly tops: Top[];
  private u = 0;
  constructor(readonly s: number, readonly lo: number, readonly hi: number, readonly half: number, private speed = 4.6) { this.s0 = s - half - 4; this.s1 = s + half + 4; this.y0 = lo - 6; this.y1 = hi + 6; this.tops = [top(s, lo, half)]; }
  set(time: Time, ride: Top | null): void { const v = this.speed / (this.hi - this.lo) * time.step; this.u = clamp01(this.u + (ride === this.tops[0] ? v : -Math.abs(v))); move(this.tops[0], this.s, this.lo + (this.hi - this.lo) * smooth(this.u)); }
  draw(d: Draw): void {
    const { s, y } = this.tops[0], w = this.half * 2, q = y * 1.2;
    d.box(T.case, s, y - 0.1, R, w, 0.2, 2.9); d.box(T.iron, s, y - 0.42, R, w + 0.2, 0.44, 3.2); d.gear(T.brass, s - this.half * 0.55, y - 0.55, R - 1.72, 0.62, 0.2, q); d.gear(T.brass, s + this.half * 0.55, y - 0.55, R - 1.72, 0.62, 0.2, q);
    for (const u of [-1, 1]) { d.box(T.brass, s + u * this.half, y + 1.7, R + 1.4, 0.2, 3.5, 0.2); d.box(T.brass_old, s + u * this.half, y + 0.55, R + 0.2, 0.16, 0.16, 2.6); }
    d.box(T.brass, s, y + 3.5, R + 1.4, w + 0.2, 0.26, 0.4); d.gear(T.brass_old, s, y + 3.9, R + 1.4, 0.8, 0.3, -q);
    chain(d, s, y + 4.6, R + 1.4); d.glowAt(s, y + 3.1, R + 1.2, 0.7, 0.9, 0.6, 0.25);
  }
  reset(): void { this.u = 0; const t = this.tops[0]; t.y = this.lo; t.ds = t.dy = 0; }
}

/** A door that hangs in the way: k 0 shut .. 1 up. The level says who opens it, or its own clock does. */
export class Gate {
  k = 0; want = 0;
  /** `at`: how far it is up at a moment of its clock */
  constructor(readonly s: number, readonly y: number, readonly h = 6, readonly dial: Dial | null = null, private at: ((t: number) => number) | null = null) { if (at && dial) this.k = at(dial.t); }
  update(dt: number): void {
    if (this.dial && this.at) { this.k = this.at(this.dial.t); return; }
    const v = this.want > this.k ? 1.6 : 3.4, d = this.want - this.k;
    this.k += Math.max(-v * dt, Math.min(v * dt, d));
  }
  /** nobody of this height gets through */
  shut(high = 1.9): boolean { return this.k * this.h < high; }
  draw(d: Draw): void {
    if (this.k > 0.985) return;
    const y = this.y + this.k * this.h, H = this.h, cut = Math.max(0, y + H - (this.y + H + 0.4));
    for (let i = -1; i <= 1; i++) { const h = H - cut; if (h > 0.1) d.box(T.iron, this.s, y + h / 2, R + i * 1.25, 0.34, h, 0.34); }
    for (let i = 0; i < 4; i++) { const h = y + 0.7 + i * 1.5; if (h < this.y + H) d.box(T.brass, this.s, h, R + 0.1, 0.26, 0.26, 3.6); }
    for (let i = -1; i <= 1; i++) if (y < this.y + H) d.box(T.brass, this.s, y + 0.05, R + i * 1.25, 0.2, 0.5, 0.2, 0.785);
    d.gear(T.brass, this.s, this.y + H + 0.6, R - 1.5, 0.95, 0.24, this.k * 5);
  }
}
/** Up for a moment after its gong was struck, and down again. */
export const moment = (open: number, stay: number): ((t: number) => number) => (t) => smooth((t - open) / 0.45) * (1 - smooth((t - open - 0.45 - stay) / 0.55));

/** A gong. Strike it (or let something else strike it), and something happens. */
export class Gong {
  /** seconds since it was struck */
  age = 9;
  rung = 0;
  constructor(readonly s: number, readonly y: number, private struck: () => void) {}
  strike(): boolean { if (this.age < 0.35) return false; this.age = 0; this.rung++; this.struck(); return true; }
  draw(d: Draw, t: number, call: boolean): void {
    const { s, y } = this, a = Math.sin(this.age * 13) * Math.exp(-this.age * 1.8) * 0.35, r = R + 1.1, lit = Math.exp(-this.age * 2.5);
    for (const u of [-1.25, 1.25]) { d.box(T.brass_old, s + u, y + 1.4, r + 0.3, 0.24, 2.8, 0.24); d.box(T.brass, s + u, y + 0.12, r + 0.3, 0.6, 0.24, 0.8); }
    d.box(T.brass, s, y + 2.85, r + 0.3, 3, 0.26, 0.3);
    d.glowing = 0.12 + lit * 0.7;
    for (const q of [0, 0.785]) d.box(T.dial, s + Math.sin(a) * 1.1, y + 1.55, r + a * 1.2, 1.5, 1.5, 0.2, q); d.glowing = 0;
    d.gear(T.brass, s + Math.sin(a) * 1.1, y + 1.55, r + 0.12 + a * 1.2, 1.12, 0.2, 0);
    if (lit > 0.02) d.glowAt(s, y + 1.55, r - 0.6, 1.5 + (1 - lit) * 3, lit, 0.8 * lit, 0.4 * lit);
    else if (call) { const k = 0.5 + 0.5 * Math.sin(t * 4); d.glowAt(s, y + 1.55, r - 0.5, 1.5 + k * 0.3, 0.45 + 0.3 * k, 0.32 + 0.2 * k, 0.12); }
  }
}

/** A great crossbow behind bars that has been let off every few seconds for a hundred years. */
export class Ballista {
  readonly dial: Dial;
  /** no more */
  jammed = false;
  constructor(readonly s: number, readonly y: number, readonly dir: 1 | -1, period = 2.3) { this.dial = new Dial(0, period, period * 0.6, false, true); }
  /** true when it lets fly */
  run(step: number): boolean { const was = this.dial.t; this.dial.run(this.jammed ? 0 : step); return step > 0 && this.dial.t < was; }
  draw(d: Draw): void {
    const { s, y, dir } = this, k = this.jammed ? 0 : easeOut(clamp01(this.dial.t / this.dial.hi)), h = y + 1;
    d.box(T.iron, s, y + 0.35, R + 0.1, 1.4, 0.7, 1.6); d.box(T.case, s, h - 0.2, R, 2.6, 0.34, 0.6); d.gear(T.brass, s - dir * 0.9, h, R - 0.5, 0.5, 0.24, -k * 9);
    for (const u of [-1, 1]) { d.box(T.brass, s + dir * (0.9 - k * 0.35), h + u * 0.75, R, 0.24, 1.3, 0.24, u * dir * (0.35 + k * 0.4)); }
    if (k > 0.2 && !this.jammed) { d.box(T.brass, s + dir * (0.9 - k * 1.1), h, R, 1.3, 0.1, 0.1); d.glowAt(s + dir * 1.1, h, R - 0.2, 0.4 + k * 0.5, k, 0.45 * k, 0.12 * k); }
    if (this.jammed) d.glowAt(s, h + 0.4, R - 0.6, 0.9, 0.25, 0.2, 0.16);
  }
  reset(): void { this.dial.reset(); this.jammed = false; }
}
export { easeOut };
