// The contraptions of the tower. Each is a function of a clock (time.ts), gives
// the player tops to stand on (`Top`), and draws itself. You ride along with a
// top that moves. On a tread your steps turn the wheel under you instead of
// taking you anywhere; when it can go no further it locks, and you walk off.

import { clamp01, easeOut, smooth } from '../../engine/ease';
import { T, type Draw } from './draw';
import { HOUR, R, rnd, ROUND, WHEEL_W } from './plan';
import type { Dial, Time } from './time';

/** Something to stand on: its middle, its top, half its width. */
export interface Top {
  s: number; y: number; w: number; on: boolean;
  /** how far it went this frame */
  ds: number; dy: number;
  /** steps on it turn it: false when it won't go that way any further */
  tread?: (ds: number) => boolean;
  /** hours a block of running is worth on it, over walking */
  gear?: number;
  /** its treads bring you to the middle (so that nothing beside the way up is in yours) */
  mid?: boolean;
}
const top = (s: number, y: number, w: number): Top => ({ s, y, w, on: true, ds: 0, dy: 0 });
export const move = (t: Top, s: number, y: number): void => { t.ds = s - t.s; t.dy = y - t.y; t.s = s; t.y = y; };

export interface Work {
  /** where it is (for drawing, and to look up who stands on what) */
  s0: number; s1: number; y0: number; y1: number;
  tops: Top[];
  dial?: Dial;
  /** the frame's steps are known: put everything where it belongs. `ride`: the top the player is on */
  set(time: Time, ride: Top | null, y: number, dt: number): void;
  draw(d: Draw, time: Time): void;
  reset(): void;
}

/** A tread wheel in the floor, with the clock it winds on a post behind it. */
export class Wheel implements Work {
  readonly s0: number; readonly s1: number; readonly y0: number; readonly y1: number;
  readonly tops: Top[];
  private turn = 0; private was: number; private lock = 0; private caught = false;
  /** wound as far as it helps, just now (the level sounds it) */
  onDone: (() => void) | null = null;
  /** `a`..`b` the hours it winds between; `good` the ones that help, `way` which way to run */
  constructor(readonly s: number, readonly y: number, readonly dial: Dial, readonly a: number, readonly b: number, readonly good: [number, number], readonly way: 1 | -1, readonly gear = 4.4) {
    this.s0 = s - 4; this.s1 = s + 4; this.y0 = y - 4; this.y1 = y + 5; this.was = dial.t;
    const t = top(s, y + 0.1, WHEEL_W);
    t.gear = gear;
    // (wound to where it helps, it stays there until you have been away: you can run off it either way)
    t.tread = (ds) => { const ok = !this.caught && (ds > 0 ? dial.t < b - 1e-3 : dial.t > a + 1e-3); if (!ok && this.lock <= 0) this.lock = 1; return ok; };
    this.tops = [t];
  }
  /** the player is well off it (set by the level) */
  away = false;
  /** it has wound as far as it helps */
  get done(): boolean { return this.dial.t >= this.good[0] - 1e-3 && this.dial.t <= this.good[1] + 1e-3; }
  set(_t: Time, ride: Top | null, _y: number, dt: number): void {
    if (this.away) this.caught = false; else if (ride === this.tops[0] && this.done && !this.caught) { this.caught = true; this.onDone?.(); }
    this.turn += (this.dial.t - this.was) * HOUR / this.gear / 1.75; this.was = this.dial.t;
    if (ride !== this.tops[0]) this.lock = 0; else if (this.lock > 0) this.lock = Math.max(0.001, this.lock - dt * 3);
  }
  draw(d: Draw): void {
    const { s, y } = this, q = this.turn, rad = 1.72, cy = y + 0.1 - rad;
    // the drum: slats round two wheels
    for (let i = 0; i < 12; i++) { const a = i / 12 * 6.2832 + q; if (Math.sin(a) < -0.55) continue; d.box(i % 3 ? T.case : T.brass, s + Math.cos(a) * (rad - 0.1), cy + Math.sin(a) * (rad - 0.1), R + 0.2, 0.2, 0.86, 3.3, a); }
    d.gear(T.brass, s, cy, R - 1.62, rad * 0.93, 0.3, -q);
    // the clock on its post
    this.post(d, s + 1.1, y);
    void d;
  }
  private post(d: Draw, s: number, y: number): void {
    const r = R + 2.3, cy = y + 4.3, D = this.dial, ok = this.done, h = (t: number): number => t / 12 * 6.2832;
    d.box(T.brass_old, s, y + 1.4, r, 0.34, 2.8, 0.34); d.box(T.brass, s, y + 0.15, r, 0.9, 0.3, 0.9);
    d.gear(T.brass, s, cy, r - 0.1, 1.42, 0.3, 0);
    d.glowing = 0.35; d.box(T.dial, s, cy, r - 0.14, 1.7, 1.7, 0.2); d.box(T.dial, s, cy, r - 0.13, 1.7, 1.7, 0.2, 0.785);
    d.glowing = 1;
    for (let i = 0; i < 12; i++) {
      const g = this.in(i), a = h(i);
      if (g) d.tint(1, ok ? 0.95 : 0.7, ok ? 0.5 : 0.22); else d.tint(0.2, 0.19, 0.22);
      d.box(T.glow, s + Math.sin(a) * 0.86, cy + Math.cos(a) * 0.86, r - 0.3, g ? 0.24 : 0.12, g ? 0.3 : 0.22, 0.1, -a);
    }
    d.tint(0.09, 0.08, 0.12);
    const a = h(D.t);
    d.box(T.glow, s + Math.sin(a) * 0.32, cy + Math.cos(a) * 0.32, r - 0.34, 0.15, 0.95, 0.1, -a); d.box(T.glow, s, cy, r - 0.36, 0.26, 0.26, 0.12);
    d.plain();
    if (this.lock > 0) d.glowAt(s, cy, r - 0.6, 1.5 + this.lock, 1.2 * this.lock, 0.8 * this.lock, 0.35 * this.lock, 2);
    // which way to run, while it is of use
    { const way = ok ? 1 : this.way; const k = (d as unknown as { time: { value: number } }).time.value * 1.6 % 1; for (let i = 0; i < 3; i++) { const on = Math.max(0, 1 - Math.abs(k * 3.6 - i - 0.4)); d.glowing = 1; if (ok) d.tint(0.2 + 0.5 * on, 0.4 + 0.8 * on, 0.2 + 0.4 * on); else d.tint(0.35 + on, 0.25 + 0.55 * on, 0.1 + 0.15 * on); for (const u of [-1, 1]) d.box(T.glow, this.s + way * (i * 0.62 - 0.62) + (ok ? 1.6 : 0), y + 1.75 + u * 0.13, R - 1.3, 0.36, 0.13, 0.08, -u * way * 0.75); } d.plain(); }
  }
  /** is hour mark i among the good ones */
  private in(i: number): boolean { for (let k = -2; k < 5; k++) if (i + 12 * k >= this.good[0] - 0.01 && i + 12 * k <= this.good[1] + 0.01) return true; return false; }
  reset(): void { this.dial.reset(); this.was = this.dial.t; this.caught = false; }
}

/** A piece is in its place, and bears, from this much of its way on. */
const SEAT = 0.7;
/** Stones that lie below and, at the right hour, are a bridge or a stair. What
 *  looks in its place is: a loose one hangs well below, askew, and glows. */
export class Stones implements Work {
  readonly s0: number; readonly s1: number; readonly y0: number; readonly y1: number;
  readonly tops: Top[] = [];
  private k: number[] = [];
  /** n pieces from s to e, climbing from y0 to y1; whole at hour `whole`, all down at `down` */
  constructor(readonly s: number, readonly e: number, readonly n: number, y: number, y1: number, readonly dial: Dial, readonly down: number, readonly whole: number) {
    this.s0 = s - 2; this.s1 = e + 2; this.y0 = y - 9; this.y1 = y1 + 4;
    const w = (e - s) / n;
    for (let i = 0; i < n; i++) { this.tops.push(top(s + (i + 0.5) * w, y + (y1 - y) * (i + 1) / n * (y1 > y ? 1 : 0) + (y1 > y ? 0 : 0), w / 2 + 0.02)); this.k.push(0); }
  }
  /** every piece is in its place */
  get whole_(): boolean { return this.k.every((k) => k >= SEAT); }
  set(): void {
    const n = this.n, all = this.dial.k(this.down, this.whole);
    for (let i = 0; i < n; i++) { const k = clamp01(all * (n * 0.55 + 1) - i * 0.55); this.k[i] = k; this.tops[i].on = k >= SEAT; }
  }
  draw(d: Draw): void {
    const w = (this.e - this.s) / this.n, stair = this.y1 - 4 > this.tops[0].y + 1;
    for (let i = 0; i < this.n; i++) {
      const t = this.tops[i], k = Math.min(1, this.k[i] / SEAT), e = k * k * (3 - 2 * k), u = k >= 1 ? 0 : 0.14 + 0.86 * (1 - e), a = rnd(i, 3), b = rnd(i, 7), c = rnd(i, 11);
      const s = t.s + (a - 0.5) * 7 * u, y = t.y - 0.46 - u * (5.2 + b * 3) + Math.sin(k * 3.14) * (1.6 + c * 2), tilt = (a - 0.5) * 5 * u, r = R + 0.2 - (c - 0.5) * 3 * u;
      d.box(T.floor_side, s, y, r, w - 0.04, 0.92, 3.5, tilt);
      if (stair) d.box(T.brick, s, y - 0.8, r + 0.3, w - 0.1, 0.7, 2.6, tilt); else if (i % 2) d.box(T.iron, s, y - 0.72, r, w * 0.7, 0.55, 2.4, tilt);
      if (k > 0.02 && k < 1) d.glowAt(s, y + 0.6, r - 1.8, 1.1, 0.9, 0.5, 0.16);
      else if (k >= 1 && this.k[i] < 1) { const q = 1 - (this.k[i] - SEAT) / (1 - SEAT); d.glowAt(s, y + 0.55, r - 1.7, 1.3, 0.9 * q, 0.8 * q, 0.5 * q); } // (a flash as it sits)
    }
  }
  reset(): void { this.set(); for (const t of this.tops) t.ds = t.dy = 0; }
}

/** Plates on a chain that runs with the hour, over a gap from s to e. */
export class Plates implements Work {
  readonly s0: number; readonly s1: number; readonly y0: number; readonly y1: number;
  readonly tops: Top[] = [];
  private span: number; private n: number; private first = true;
  constructor(readonly s: number, readonly e: number, readonly y: number, readonly rise: number, private speed = 0.42, private gap = 4.4) {
    this.s0 = s - 3; this.s1 = e + 3; this.y0 = y - 7; this.y1 = y + rise + 4;
    this.n = Math.ceil((e - s + 3) / gap); this.span = this.n * gap;
    for (let i = 0; i < this.n; i++) this.tops.push(top(s, y, 1.45));
  }
  set(time: Time): void {
    for (let i = 0; i < this.n; i++) {
      const t = this.tops[i], q = ((i * this.gap + time.h * HOUR * this.speed) % this.span + this.span) % this.span, x = this.s - 1.5 + q, k = clamp01((x - this.s) / (this.e - this.s));
      const far = Math.abs(x - t.s) > this.gap;
      move(t, x, this.y + this.rise * k + Math.sin(q * 0.9) * 0.35);
      if (far || this.first) t.ds = t.dy = 0;
      t.on = x > this.s - 0.4 && x < this.e + 0.4;
    }
    this.first = false;
  }
  draw(d: Draw, time: Time): void {
    const turn = time.h * HOUR * this.speed / 1.5;
    for (const t of this.tops) {
      const k = Math.min(1, clamp01((t.s - this.s + 1.5) / 1.4), clamp01((this.e + 1.4 - t.s) / 1.4));
      if (k <= 0.02) continue;
      d.box(T.brass, t.s, t.y - 0.18, R, 2.9 * k, 0.36, 3 * k); d.box(T.iron, t.s, t.y - 0.52, R, 2.1 * k, 0.4, 1.6 * k);
      for (const u of [-1.1, 1.1]) d.box(T.iron, t.s + u * k, t.y - 1.1, R + 1.2, 0.14, 1.1, 0.14);
    }
    // the chain under them, and the wheels it runs over
    for (let i = 0, L = this.e - this.s, m = Math.floor(L / 0.8); i < m; i++) { const q = ((i * 0.8 + time.h * HOUR * this.speed) % L + L) % L, k = q / L; d.box(i % 2 ? T.iron : T.brass_old, this.s + q, this.y + this.rise * k - 1.65, R + 1.2, 0.62, i % 2 ? 0.2 : 0.34, 0.24); }
    d.gear(T.brass_old, this.s + 0.4, this.y - 3.1, R + 1.2, 1.55, 0.5, turn); d.gear(T.brass_old, this.e - 0.4, this.y + this.rise - 3.1, R + 1.2, 1.55, 0.5, turn);
  }
  reset(): void { this.first = true; }
}

/** The way a lift goes: u 0..1 to a place. */
export type Path = (u: number, o: { s: number; y: number }) => void;
export const straight = (s: number, y0: number, y1: number, e = s): Path => (u, o) => { o.s = s + (e - s) * u; o.y = y0 + (y1 - y0) * u; };
/** round the middle of a great wheel, from angle a to b (0 = right, up = positive) */
export const round = (s: number, y: number, r: number, a: number, b: number): Path => (u, o) => { const q = a + (b - a) * u; o.s = s + Math.cos(q) * r; o.y = y + Math.sin(q) * r; };

/** A lift with a tread for a floor: run, and it goes. Left to itself it comes
 *  back to the end you are at, as you walk. */
export class Lift implements Work {
  readonly s0: number; readonly s1: number; readonly y0: number; readonly y1: number;
  readonly tops: Top[];
  u = 0;
  /** the middle of the wheel it hangs on, if it does */
  hub: { s: number; y: number; r: number } | null = null;
  private o = { s: 0, y: 0 };
  private rides = false; private turn = 0; private ys: [number, number];
  /** `len` blocks of running from end to end; `way` 1: to the right takes it up */
  constructor(readonly path: Path, readonly len: number, readonly way: 1 | -1, private skin: 'cage' | 'bean' | 'candle', readonly half = 1.9, private from = 0) {
    path(0, this.o); const a = { ...this.o }; path(1, this.o); const b = { ...this.o }; let lo = Math.min(a.y, b.y), hi = Math.max(a.y, b.y), l = Math.min(a.s, b.s), e = Math.max(a.s, b.s);
    for (let i = 1; i < 8; i++) { path(i / 8, this.o); lo = Math.min(lo, this.o.y); hi = Math.max(hi, this.o.y); l = Math.min(l, this.o.s); e = Math.max(e, this.o.s); }
    this.ys = [a.y, b.y]; this.s0 = l - 5; this.s1 = e + 5; this.y0 = lo - 9; this.y1 = hi + 8;
    this.u = from; path(from, this.o);
    const t = top(this.o.s, this.o.y, half);
    t.gear = 1.6; t.mid = true;
    t.tread = (ds) => (ds * way > 0 ? this.u < 1 : this.u > 0);
    this.tops = [t];
  }
  /** It is one of six seats on a great wheel. */
  hang(hub: { s: number; y: number; r: number }): void { this.hub = hub; this.tops[0].mid = false; /* (from its edge you can hop to the seat behind) */ for (let i = 1; i < 6; i++) this.tops.push(top(hub.s, hub.y, 1.5)); this.seats(); }
  private seats(): void {
    const h = this.hub, m = this.tops[0];
    if (h) for (let i = 1; i < this.tops.length; i++) { const b = Math.atan2(m.y - h.y, m.s - h.s) + i * 1.0472; move(this.tops[i], h.s + Math.cos(b) * h.r, h.y + Math.sin(b) * h.r); }
  }
  get up(): boolean { return this.u >= 1; }
  set(time: Time, ride: Top | null, y: number): void {
    const t = this.tops[0], ds = time.dh * HOUR, was = this.u;
    this.rides = ride === t;
    if (ride && ride !== t && this.tops.includes(ride)) { /* on another seat: the wheel stays as it is */ } else if (this.rides) this.u = clamp01(this.u + ds / (t.gear ?? 1) / this.len * this.way);
    else {
      const want = Math.abs(y - this.ys[0]) < Math.abs(y - this.ys[1]) ? 0 : 1, far = Math.abs(ds) * 2.2 / this.len;
      // (a wheel with seats waits for you, unless you are back at one of its ends)
      const end = !this.hub || (time.at < this.hub.s ? Math.abs(y - this.ys[0]) : Math.abs(y - this.ys[1])) < 1;
      // (nor does it go while you hop on it)
      const hop = Math.abs(time.at - t.s) < this.half + 0.6 && y > t.y - 0.1 && y < t.y + 2.4;
      if (end && !hop && y > this.y0 && y < this.y1 + 6) this.u += Math.max(-far, Math.min(far, want - this.u));
    }
    this.turn += (this.u - was) * this.len / 1.1;
    this.path(this.u, this.o);
    move(t, this.o.s, this.o.y); this.seats();
  }
  draw(d: Draw): void {
    const { s, y } = this.tops[0], w = this.half * 2, q = this.turn * this.way;
    if (this.skin === 'bean') { // a pod of the great bean
      d.box(T.leaf, s, y - 0.14, R, w, 0.28, 3.2); d.box(T.leaf, s - w * 0.42, y + 0.12, R, 0.9, 0.24, 2.9, 0.5); d.box(T.leaf, s + w * 0.42, y + 0.12, R, 0.9, 0.24, 2.9, -0.5);
      d.box(T.bark, s, y - 0.55, R + 0.4, 0.8, 0.7, 0.8);
      const lo = this.ys[0] - 5, n = Math.ceil((y - lo) / 1.1);
      for (let i = 0; i < n; i++) { const h = lo + i * 1.1, a = h * 0.9 + q * 0.4; d.box(T.bark, s + Math.sin(a) * 0.5, h, R + 1.1 + Math.cos(a) * 0.3, 0.62, 1.3, 0.62, Math.cos(a) * 0.35); if (i % 2) d.box(T.leaf, s + Math.sin(a) * 0.5 + (i % 4 < 2 ? 0.95 : -0.95), h, R + 0.9, 1.3, 0.16, 1.1, i % 4 < 2 ? 0.35 : -0.35); }
      return;
    }
    if (this.skin === 'candle') {
      const lo = this.ys[0] - 4;
      d.box(T.wax, s, (y + lo) / 2, R, w, y - lo, 3.2);
      d.box(T.wax_top, s, y - 0.1, R, w + 0.16, 0.24, 3.4); d.box(T.brass, s, lo, R, w + 1.2, 0.5, 4.2);
      for (let i = 0; i < 5; i++) { const a = rnd(i, 5, 2), l = 0.8 + a * 1.6; d.box(T.wax, s + (i / 4 - 0.5) * w, y - l / 2, R - 1.66, 0.42, l, 0.26); }
      d.light = 1; d.box(T.iron, s, y + 0.2, R + 1.3, 0.12, 0.6, 0.12); d.glowAt(s, y + 0.95, R + 1.3, 0.55, 1.6, 0.85, 0.3, 1);
      return;
    }
    // a cage on a chain, over a drum that your feet turn
    for (let i = 0; i < 9; i++) d.box(i % 2 ? T.case : T.brass, s + ((i * 0.46 - q * 0.9) % 4.14 + 4.14) % 4.14 / 4.14 * w - this.half, y - 0.1, R, 0.4, 0.2, 2.9);
    d.box(T.iron, s, y - 0.42, R, w + 0.2, 0.44, 3.2); d.gear(T.brass, s - this.half * 0.55, y - 0.55, R - 1.72, 0.62, 0.2, q * 1.6); d.gear(T.brass, s + this.half * 0.55, y - 0.55, R - 1.72, 0.62, 0.2, q * 1.6);
    if (this.hub) { // the great wheel it rides on, with the other seats empty
      const { s: hs, y: hy, r } = this.hub, a = Math.atan2(y - hy, s - hs);
      d.gear(T.brass_old, hs, hy, R + 2.3, r + 0.3, 0.7, -a); d.gear(T.brass, hs, hy, R + 1.6, 2.6, 0.9, -a);
      for (let i = 0; i < 6; i++) {
        const b = a + i * 1.0472, bs = hs + Math.cos(b) * r, by = hy + Math.sin(b) * r;
        d.box(T.iron, hs + Math.cos(b) * r * 0.5, hy + Math.sin(b) * r * 0.5, R + 1.5, r, 0.3, 0.3, b);
        if (i) { d.box(T.case, bs, by - 0.12, R + 0.2, 3, 0.24, 2.7); d.box(T.iron, bs, by - 0.4, R + 0.4, 2.4, 0.3, 1.8); }
      }
      return;
    }
    for (const u of [-1, 1]) { d.box(T.brass, s + u * this.half, y + 1.7, R + 1.4, 0.2, 3.5, 0.2); d.box(T.brass_old, s + u * this.half, y + 0.55, R + 0.2, 0.16, 0.16, 2.6); }
    d.box(T.brass, s, y + 3.5, R + 1.4, w + 0.2, 0.26, 0.4); d.gear(T.brass_old, s, y + 3.9, R + 1.4, 0.8, 0.3, -q);
    for (let h = y + 4.6 - (y * 1) % 0.7, n = 0; n < 26; h += 0.7, n++) d.box(n % 2 ? T.iron : T.brass_old, s, h, R + 1.4, n % 2 ? 0.14 : 0.3, 0.52, 0.16);
    d.glowAt(s, y + 3.1, R + 1.2, 0.7, 0.9, 0.6, 0.25);
  }
  reset(): void { this.u = this.from; this.path(this.u, this.o); const t = this.tops[0]; t.s = this.o.s; t.y = this.o.y; this.seats(); for (const q of this.tops) q.ds = q.dy = 0; }
}

/** A door that hangs in the way: k 0 shut .. 1 up. The level says who opens it. */
export class Gate {
  k = 0; want = 0;
  constructor(readonly s: number, readonly y: number, readonly h = 6, public dial: Dial | null = null, private a = 0, private b = 0) {}
  update(dt: number): void {
    if (this.dial) { this.k = smooth(this.dial.k(this.a, this.b)); return; }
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
export { easeOut, ROUND };
