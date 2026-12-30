// Time in the tower is walked: to the right it runs on, to the left it runs
// back, and where nobody walks it stands. This keeps the one hour the whole
// tower shows, and the small clocks of its contraptions, each with a first and a
// last hour of its own. All of it follows from steps, never from seconds, so the
// same steps back leave everything as it was.

import { clamp01, damp } from '../../engine/ease';
import { HOUR } from './plan';

/** full speed of a run, blocks a second */
const RUN = 5.6;

export class Time {
  /** the tower's hour (3 = three o'clock; never wraps) */
  h = 3;
  /** how time runs right now: 1 a run to the right, -1 to the left, 0 not at all */
  flow = 0;
  /** -1, 0, 1 for the music and the light: changes only when you mean it */
  way: -1 | 0 | 1 = 0;
  private held = 0;
  /** hours gone by this frame */
  dh = 0;
  /** where the player is (s), for whatever wants to know which side of it you are on */
  at = 0;
  /** steps taken either way since you arrived (for the hints) */
  on = 0; back = 0;

  /** `ds` blocks were walked (right > 0), on the ground or on a wheel, which turns `gear` times as fast. */
  walk(ds: number, dt: number, gear = 1): void {
    this.dh = ds / HOUR * gear;
    this.h += this.dh;
    if (ds > 0) this.on += ds; else this.back -= ds;
    if (dt <= 0) return;
    const v = Math.max(-1.25, Math.min(1.25, ds / dt / RUN));
    this.flow = damp(this.flow, v, 16, dt);
    if (Math.abs(this.flow) < 0.02) this.flow = 0;
    const w = this.flow > 0.2 ? 1 : this.flow < -0.2 ? -1 : 0;
    if (w === this.way) this.held = 0;
    else if ((this.held += dt) > (w === 0 ? 0.16 : 0.05)) { this.way = w; this.held = 0; }
  }
}

/** The clock of one contraption: runs with your steps while you are within
 *  s0..s1 of it, between its first and its last hour. */
export class Dial {
  t: number;
  /** `steps` false: only its wheel turns it, so what you wound stays as you left it */
  constructor(readonly lo: number, readonly hi: number, readonly start: number, readonly s0: number, readonly s1: number, readonly y0: number, readonly y1: number, readonly steps = true) { this.t = this.raw = start; }
  near(s: number, y: number): boolean { return s > this.s0 && s < this.s1 && y > this.y0 && y < this.y1; }
  /** Your steps from a to b, as far as they fall within its ground. They are
   *  added up beyond the ends too, so that walking back undoes them exactly. */
  walk(a: number, b: number): void { if (!this.steps) return; const c = (s: number): number => Math.max(this.s0, Math.min(this.s1, s)); this.raw += (c(b) - c(a)) / HOUR; this.t = Math.max(this.lo, Math.min(this.hi, this.raw)); }
  /** A wheel turns it, from wherever it stands. */
  wind(dh: number): void { this.t = this.raw = Math.max(this.lo, Math.min(this.hi, this.t + dh)); }
  private raw: number;
  /** 0..1 on the way from one hour to another (either order) */
  k(from: number, to: number): number { return clamp01((this.t - from) / (to - from)); }
  reset(): void { this.t = this.raw = this.start; }
}
