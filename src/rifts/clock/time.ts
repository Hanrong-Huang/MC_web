// Time in the tower runs on by itself, and everything in it with it. Hold the
// ability key and it runs back: bridges mend, what fell rises, blows are taken
// back. Only you are not in it: you walk, jump and strike as you like, and what
// you did stays done. It costs sand, which comes back by itself, and faster for
// whoever fights.
//
// `Time` is that one stream; a `Dial` is the small clock of one contraption,
// with a first and a last moment; `past.ts` remembers the creatures.

import { clamp01, damp } from '../../engine/ease';

/** how fast it runs back */
export const RATE = 1.7;
/** seconds of sand to begin with, and what one grain more is worth */
export const SAND = 4, GRAIN = 1 / 3, MOST = 7;
/** sand that comes back in a second: at rest, and in a fight */
const REST = 2.4, FIGHT = 0.32;

export class Time {
  /** the tower's hour, for its dials (never wraps) */
  h = 3;
  /** how time runs just now: 1 on .. -RATE back */
  flow = 1;
  /** which way, for the music and the light */
  way: -1 | 0 | 1 = 1;
  /** seconds that went by in the tower this frame (< 0: back), and all of them so far */
  step = 0;
  w = 0;
  /** hours gone by this frame */
  dh = 0;
  /** seconds of sand in hand, and how many there can be */
  sand = SAND;
  max = SAND;
  /** the key is down and it runs back; seconds since it began to, or ended */
  back = false;
  since = 9;
  /** seconds it has run back in one go, just now or last */
  far = 0;
  /** how often it was used, and for how long (tests, hints) */
  uses = 0; spent = 0;
  private dry = false;
  private wait = 0;

  /** `want`: the key is down. `slow`: everybody but you takes their time just now.
   *  True on the frame it takes hold. */
  run(dt: number, want: boolean, fight: boolean, slow = 1): boolean {
    const now = this.sift(dt, want, fight);
    // it takes hold at once and lets go softly: a breath of slow time to get your bearings
    const to = this.back ? -RATE : 1;
    this.flow = damp(this.flow, to, this.back ? 26 : 7, dt);
    if (Math.abs(this.flow - to) < 0.01) this.flow = to;
    this.step = this.flow * dt * (this.flow > 0 ? slow : 1); this.w += this.step;
    if (this.step < 0) this.far -= this.step;
    this.dh = this.step * 0.22; this.h += this.dh;
    this.way = this.flow < -0.1 ? -1 : 1;
    return now;
  }
  /** The sand, and whether the key has hold of it. True on the frame it takes hold. */
  protected sift(dt: number, want: boolean, fight: boolean): boolean {
    const was = this.back;
    if (!want) this.dry = false;
    this.since += dt;
    this.back = want && !this.dry && this.sand > 0;
    if (this.back) {
      if (!was) { this.since = 0; this.far = 0; this.uses++; }
      this.sand -= dt; this.spent += dt; this.wait = fight ? 0.5 : 0.25;
      if (this.sand <= 0) { this.sand = 0; this.dry = true; this.back = false; }
    } else if ((this.wait -= dt) <= 0) this.sand = Math.min(this.max, this.sand + dt * (fight ? FIGHT : REST));
    if (was && !this.back) this.since = 0;
    return this.back && !was;
  }
  /** Sand for a blow, a beaten foe, a turn on the dot. */
  give(s: number): void { this.sand = Math.min(this.max, this.sand + s); }
  /** One grain more, for good. False when the glass is as full as it gets. */
  grain(): boolean { if (this.max >= MOST - 0.01) return false; this.max = Math.min(MOST, this.max + GRAIN); this.sand = this.max; return true; }
  stop(): void { this.back = false; this.flow = 1; this.step = 0; this.since = 9; this.sand = this.max; this.dry = false; }
  /** 0..1: how much of the picture is running back */
  get cold(): number { return clamp01(-this.flow / RATE); }
}

/** The clock of one contraption: from `lo` to `hi`, where it stays until time is
 *  run back. Asleep it stands at `start` until something wakes it. */
export class Dial {
  t: number;
  awake: boolean;
  /** `loop`: past the end it begins again */
  constructor(readonly lo: number, readonly hi: number, readonly start: number, readonly wakes = false, readonly loop = false) { this.t = start; this.awake = !wakes; }
  run(step: number): void {
    if (!this.awake) return;
    this.t += step;
    if (this.loop) { const n = this.hi - this.lo; while (this.t >= this.hi) this.t -= n; while (this.t < this.lo) this.t += n; } else this.t = Math.max(this.lo, Math.min(this.hi, this.t));
  }
  /** From the beginning (a gong was struck). */
  go(): void { this.t = this.lo; this.awake = true; }
  /** 0..1 on the way from one moment to another (either order) */
  k(from: number, to: number): number { return clamp01((this.t - from) / (to - from)); }
  reset(): void { this.t = this.start; this.awake = !this.wakes; }
}
