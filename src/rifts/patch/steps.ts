// Time in the turning street is walked: to the right it runs on, to the left the
// hour goes back, and where nobody walks it all but stands. Only the sand is the
// tower's (rifts/clock/time.ts): hold the button and the last seconds are taken
// back, the hours with them, and with the hours the way things fall.

import { damp } from '../../engine/ease';
import { HOUR } from '../clock/plan';
import { RATE, Time } from '../clock/time';

/** full speed of a run, blocks a second; seconds of hours remembered */
const RUN = 5.6, LONG = 8;

export class Steps extends Time {
  private was: { w: number; h: number }[] = [];

  /** `ds` blocks were walked (right > 0), each worth `gear` hours of a block; `more`
   *  hours come on top. `pace`: how fast the others live meanwhile. True on the frame
   *  the button takes hold. */
  walk(dt: number, ds: number, gear: number, more: number, pace: number, want: boolean, fight: boolean): boolean {
    const now = this.sift(dt, want, fight);
    if (this.back) {
      this.flow = damp(this.flow, -RATE, 26, dt);
      this.step = -RATE * dt; this.w += this.step; this.far -= this.step;
      const l = this.was, to = this.h;
      while (l.length > 1 && l[l.length - 1].w > this.w) l.pop();
      if (l.length) { const m = l[l.length - 1]; if (l.length === 1 && this.w < m.w) m.w = this.w; this.h = m.h; }
      this.dh = this.h - to; this.way = -1;
      return now;
    }
    const v = dt > 0 ? Math.max(-1.25, Math.min(1.25, ds / dt / RUN)) : 0;
    this.flow = damp(this.flow, v, 16, dt);
    if (Math.abs(this.flow) < 0.02) this.flow = 0;
    this.dh = ds / HOUR * gear + more; this.h += this.dh;
    if (more) this.flow = Math.sign(more) * Math.max(Math.abs(this.flow), 0.6);
    this.step = pace * dt; this.w += this.step;
    this.way = this.flow > 0.2 ? 1 : this.flow < -0.2 ? -1 : 0;
    this.was.push({ w: this.w, h: this.h });
    while (this.was.length > 2 && this.was[1].w < this.w - LONG) this.was.shift();
    return now;
  }
  /** Put to another hour, and nothing before it counts. */
  set(h: number): void { this.h = h; this.was.length = 0; }
}
