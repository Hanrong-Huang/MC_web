// The way back: where you were and how you felt over the last few seconds, noted
// ten times a second into a ring that never grows. Only the body goes back;
// blocks, things and experience stay.

import type { Vec3 } from '../engine/Physics';

const EVERY = 0.1, BACK = 4, SIZE = Math.round(BACK / EVERY) + 1;
/** less than this and there is nothing to go back to */
const LEAST = 1;

export interface Moment { x: number; y: number; z: number; yaw: number; hp: number; fire: number; air: number }

export class Trail {
  private ring: Moment[] = Array.from({ length: SIZE }, () => ({ x: 0, y: 0, z: 0, yaw: 0, hp: 0, fire: 0, air: 0 }));
  private head = 0;
  private n = 0;
  private t = 0;

  /** Forget it all (a portal, a teleport, a saddle). */
  clear(): void { this.n = 0; this.t = 0; }
  get ready(): boolean { return (this.n - 1) * EVERY >= LEAST; }

  note(dt: number, pos: Vec3, yaw: number, hp: number, fire: number, air: number): void {
    // (carried further than anyone can go in a frame: somewhere else altogether)
    const l = this.n ? this.back(0) : null;
    if (l && Math.abs(l.x - pos.x) + Math.abs(l.y - pos.y) + Math.abs(l.z - pos.z) > 16) this.clear();
    if ((this.t -= dt) > 0) return;
    this.t += EVERY; if (this.t < 0) this.t = EVERY;
    this.head = (this.head + 1) % SIZE;
    const m = this.ring[this.head];
    m.x = pos.x; m.y = pos.y; m.z = pos.z; m.yaw = yaw; m.hp = hp; m.fire = fire; m.air = air;
    this.n = Math.min(SIZE, this.n + 1);
  }
  /** `i` tenths of a second ago (0 = the last note), as far as they go. */
  back(i: number): Moment { return this.ring[(this.head - Math.min(i, this.n - 1) + SIZE * 2) % SIZE]; }
  get length(): number { return this.n; }

  /** A place on the way back, `k` tenths of a second ago of `from`: the hops and turns of the way
   *  rounded off, since it goes by eight times as fast; exact at both ends. */
  along(k: number, from: number): Vec3 {
    const wide = Math.min(3.5, k, from - k), o = this.at;
    let sum = 0;
    o.x = o.y = o.z = 0;
    for (let i = -4; i <= 4; i++) {
      const s = k + i * wide / 4, w = 1.1 - Math.abs(i) / 4, j = Math.max(0, Math.floor(s)), f = Math.max(0, s - j), a = this.back(j), b = this.back(Math.min(from, j + 1));
      o.x += (a.x + (b.x - a.x) * f) * w; o.y += (a.y + (b.y - a.y) * f) * w; o.z += (a.z + (b.z - a.z) * f) * w;
      sum += w;
    }
    o.x /= sum; o.y /= sum; o.z /= sum;
    return o;
  }
  private at: Vec3 = { x: 0, y: 0, z: 0 };

  /** The oldest of them where a body still fits, or null. */
  target(free: (m: Moment) => boolean): number | null {
    for (let i = this.n - 1; i >= Math.min(3, this.n - 1); i--) if (free(this.back(i))) return i;
    return null;
  }
}
