// Dynamic resolution: keeps the frame rate by drawing fewer pixels before
// anything is switched off. It works on late frames, not on the average: a
// screen shows a frame for one, two or three refreshes and nothing between, so
// drawing a fifth less can change nothing on the clock until it changes
// everything. So it goes down quickly and in steps as big as the frames are
// late, asks whether it helped only once it can go no lower, and climbs back
// slowly. A resolution that didn't hold is left alone for a while, each time
// longer: that also keeps a phone from heating itself up again and again.
//
// It doesn't ask whether script held the frame up: a browser that is waiting for
// the GPU may let the script wait inside a drawing command (Safari does), so a
// busy script can mean just that. Going down and looking is the only sure test;
// where it brings nothing the sharpness comes back within seconds.

const WINDOW = 0.4;      // seconds a look at the frames takes
const LATE = 1.35;       // a frame this many times too long was dropped
const STEP = 0.05;
const FIRST_REST = 20, LONGEST_REST = 300; // seconds before a failed resolution is tried again

export class Governor {
  scale: number;
  /** drawing less doesn't help here: something else holds the frames up */
  stuck = false;
  private t = 0; private n = 0; private late = 0; private sum = 0;
  private skip = 0;
  private clean = 0;
  /** where the present way down began */
  private from: { scale: number; ms: number } | null = null;
  private atFloor = 0;
  private lid: number; private lidT = 0; private rest = FIRST_REST;
  private climbedT = 99;
  private stuckT = 0; private stuckRest = 60;

  constructor(start: number, private readonly floor: number, private readonly top = 1) {
    this.scale = start; this.lid = top;
  }

  /** As low as it goes, and still not enough. */
  get spent(): boolean { return this.stuck || this.scale <= this.floor + 0.001; }

  /** A frame of the game took `ms`, `target` is the time it should take. Returns
   *  true when the scale has changed. */
  feed(ms: number, target: number): boolean {
    if (ms <= 0 || ms > 400) return false;
    const dt = ms / 1000;
    this.climbedT += dt;
    if (this.stuck && (this.stuckT -= dt) <= 0) { this.stuck = false; this.from = null; }
    if (this.lidT > 0 && (this.lidT -= dt) <= 0) this.lid = Math.min(this.top, this.lid + STEP);
    // (a new size costs a frame or two of its own)
    if (this.skip > 0) { this.skip -= dt; return false; }
    this.t += dt; this.n++; this.sum += ms;
    if (ms > target * LATE) this.late++;
    if (this.t < WINDOW || this.n < 5) return false;
    const share = this.late / this.n, mean = this.sum / this.n, t = this.t;
    this.t = this.n = this.late = this.sum = 0;

    if (share > 0.2) {
      this.clean = 0;
      if (this.stuck) return false;
      this.from ??= { scale: this.scale, ms: mean };
      if (this.scale > this.floor) {
        // a climb that didn't hold: back down, and stay there for longer
        if (this.climbedT < 6) this.rest = Math.min(LONGEST_REST, this.rest * 2);
        const k = 1 / Math.sqrt(Math.max(1.08, Math.min(1.7, mean / target)));
        this.lid = Math.max(this.floor, this.scale - STEP); this.lidT = this.rest;
        return this.go(Math.min(this.scale - STEP, this.scale * k));
      }
      this.atFloor += t;
      if (this.atFloor > 1.2) {
        this.atFloor = 0;
        if (mean > this.from.ms * 0.88) {
          // nothing gained by any of it: give the sharpness back
          this.stuck = true; this.stuckT = this.stuckRest; this.stuckRest = Math.min(LONGEST_REST, this.stuckRest * 2);
          return this.go(this.from.scale);
        }
      }
      return false;
    }
    this.atFloor = 0;
    if (share < 0.05) {
      this.clean += t;
      if (this.clean > 2) this.from = null;
      if (this.clean > 3 && this.scale < this.lid - 0.001) {
        this.clean = 0; this.climbedT = 0;
        return this.go(Math.min(this.lid, this.scale + STEP));
      }
    } else this.clean = 0;
    return false;
  }

  private go(s: number): boolean {
    const was = this.scale;
    this.scale = Math.max(this.floor, Math.min(this.top, Math.round(s / STEP) * STEP));
    this.skip = 0.2;
    return this.scale !== was;
  }
}
