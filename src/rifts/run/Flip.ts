// Turning gravity over: in the air (or off the ground) the ceiling becomes the
// floor. The body changes sides at once; the picture turns after it in a third
// of a second. One flip is in hand, and it comes back on landing or with a kill.

import type { Player } from '../../engine/Player';
import { reducedMotion, smoother } from '../../engine/ease';

const TURN = 0.35, H = 1.8;
/** after coming down from a turn the horizon keeps still this long: the eyes find their level */
const SETTLE = 0.5;

export class Flip {
  /** head roll (radians) and how far the eyes still are from their new place */
  roll = 0;
  shift = 0;
  ready = true;
  /** seconds since the last turn */
  since = 99;
  /** how much of a shake or a nudge gets through to the head: little from a turn until the feet have settled */
  calm = 1;
  /** turned over, and not down yet */
  private over = false;
  /** down on the other side */
  onDown: (() => void) | null = null;
  private from = 0;
  private to = 0;
  private t = 1;
  private shift0 = 0;

  constructor(private p: Player) {}

  /** Turn over. False when there is no flip left. */
  turn(): boolean {
    if (!this.ready) return false;
    const p = this.p, eye = p.pos.y + p.eyeHeight() + this.shift;
    p.up = p.up > 0 ? -1 : 1;
    // the speed stays what it is in the world, but never throws you far past the turn
    p.vel.y = Math.min(3, -p.vel.y);
    if (p.onGround) p.vel.y = -2;
    p.onGround = false;
    p.softFall();
    this.shift0 = eye - (p.pos.y + p.eyeHeight());
    this.from = this.roll;
    this.to = p.up > 0 ? 0 : Math.PI;
    // (keeps rolling the same way round, so two quick turns make one full roll)
    if (this.to < this.from - 0.01) this.to += Math.PI * 2;
    this.t = 0;
    this.since = 0;
    this.ready = false;
    this.over = true; this.calm = 0;
    if (reducedMotion()) { this.t = 1; this.roll = this.to % (Math.PI * 2); this.shift = 0; }
    return true;
  }

  /** Put the player on a face without a turn (a camp, a retry). */
  set(up: 1 | -1): void {
    this.p.up = up;
    this.roll = up > 0 ? 0 : Math.PI;
    this.shift = 0; this.t = 1; this.ready = true; this.since = 99; this.over = false; this.calm = 1;
  }

  refill(): void { this.ready = true; }

  update(dt: number): void {
    this.since += dt;
    if (this.p.onGround && this.since > 0.12) {
      this.ready = true;
      if (this.over) { this.over = false; this.onDown?.(); this.p.view.land = 0; } // (the knees don't give after a turn)
    }
    if (!this.over && this.calm < 1) this.calm = Math.min(1, this.calm + dt / SETTLE);
    if (this.t >= 1) return;
    this.t = Math.min(1, this.t + dt / TURN);
    const k = smoother(this.t);
    this.roll = this.from + (this.to - this.from) * k;
    this.shift = this.shift0 * (1 - k);
    if (this.t >= 1) { this.roll %= Math.PI * 2; this.shift = 0; }
  }

  /** The middle of the body, whichever way up. */
  static mid(p: Player): number { return p.pos.y + H / 2; }
}
