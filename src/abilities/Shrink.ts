// Shrink, as far as the main world goes: its time, its rest and when it may end.
// The body itself (collision, reach, how hard you hit) belongs to the engine
// (Player.resize) and changes at once; the eyes follow it smoothly, both ways.

import { reducedMotion, smoother } from '../engine/ease';
import type { Player } from '../engine/Player';
import type { World } from '../engine/World';
import { BEAN, roomToGrow } from '../rifts/giant/size';

const EASE = 0.42;

export const body: {
  /** Make the player small or full size again. False = no room to grow here (it is asked again a little later). */
  set: ((p: Player, small: boolean, w: World) => boolean) | null;
} = {
  set: (p, small, w) => {
    if (small) { p.resize(BEAN); return true; }
    if (p.size === 1) return true;
    const to = p.dead ? p.pos : roomToGrow(w, p.pos);
    if (!to) return false;
    p.pos.x = to.x; p.pos.y = to.y; p.pos.z = to.z;
    p.resize(1);
    return true;
  },
};

/** The eyes on their way to the new height. */
export class Eyes {
  private t = 1;
  private from = 0;
  private to = 0;
  shift = 0;
  get busy(): boolean { return this.t < 1; }
  /** The body has just changed: `was` is how high over the feet the eyes were. */
  go(p: Player, was: number, full: number): void {
    if (reducedMotion()) { this.t = 1; this.shift = 0; return; }
    this.from = was; this.to = full * p.size; this.t = 0;
    this.shift = this.from - p.eyeHeight();
  }
  update(dt: number, p: Player): void {
    if (this.t >= 1) { this.shift = 0; return; }
    this.t = Math.min(1, this.t + dt / EASE);
    this.shift = this.from + (this.to - this.from) * smoother(this.t) - p.eyeHeight();
    // (whatever the body does with its eyes meanwhile, they meet at the end)
    if (this.t > 0.85) this.shift *= (1 - this.t) / 0.15;
  }
}
