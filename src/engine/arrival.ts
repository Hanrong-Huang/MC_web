// The way into a world: one movement that begins high over the little island
// of the loading screen and ends in the player's eyes. The loading screen draws
// the first part of it, the game's own camera takes over on the way; both read
// the same path off the same clock, so nobody sees where one becomes the other.

import { smooth, smoother } from './ease';

/** seconds from "the world is ready" to the player's eyes */
export const ARRIVE = 2.4;
/** blocks behind and above the eyes for each unit of `k` */
const BACK = 8, UP = 7;

export interface Pose { x: number; y: number; z: number; yaw: number; pitch: number; k: number }

export class Arrival {
  /** how far round the view starts, and how far out (in `k`) */
  side = 0.9;
  far = 3.9;
  /** how far round it comes in over the last stretch */
  in = 0.9;
  private t = 0;
  private last = 0;
  /** extra height that keeps the way out of hillsides */
  rise = 0;
  /** how far out (in `k`) the last stretch is free: under a closed wood the world is entered from there */
  reach = Infinity;

  constructor(readonly eye: { x: number; y: number; z: number }, readonly yaw: number, readonly pitch: number, readonly fov: number) {}

  /** Seconds on the way. A hitch holds the movement up instead of skipping a part of it. */
  now(ms = performance.now()): number {
    if (!this.last) this.last = ms;
    this.t += Math.min(0.05, Math.max(0, (ms - this.last) / 1000)); this.last = Math.max(this.last, ms);
    return this.t;
  }

  k(t: number): number {
    // (from further out, on a tall screen, the first part goes faster and the last one just the same)
    return this.far * (1 - smoother(t / ARRIVE)) ** Math.max(1, Math.log(this.far / 2) / 0.63);
  }

  /** Where the game's own camera is while the island is seen from `k`. */
  inner(k: number): number { return this.reach > 2.6 ? k : this.reach * smooth(k / 2); }

  at(k: number, o: Pose, eye = this.eye, yaw = this.yaw, pitch = this.pitch): Pose {
    const q = yaw + this.in * Math.min(1, k * (1.6 - 0.6 * Math.min(1, k))) + (this.side - this.in) * smooth((k - 1) / (this.far - 1)), near = Math.min(1, k);
    o.x = eye.x + Math.sin(q) * BACK * k; o.y = eye.y + UP * k + this.rise * smooth(k / 0.7); o.z = eye.z + Math.cos(q) * BACK * k;
    o.yaw = q; o.pitch = pitch * (1 - near) - (0.62 + 0.1 * smooth((k - 1) / 2.5)) * near; o.k = k;
    return o;
  }

  private solid: (x: number, y: number, z: number) => boolean = () => false;
  private is(x: number, y: number, z: number): number { return this.solid(Math.floor(x), Math.floor(y), Math.floor(z)) ? 1 : 0; }

  /** Look for a side to come in from, between the trees and the rocks. */
  look(solid: (x: number, y: number, z: number) => boolean): void {
    this.solid = solid;
    const p: Pose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, k: 0 }, e = this.eye;
    let best = 1e9, take = 0.9;
    for (const a of [0.9, -0.9, 0.45, -0.45, 1.4, -1.4, 0, 2, -2]) {
      this.in = a; this.side = a * 1.3;
      let n = Math.abs(a) * 0.5;
      for (let k = 0.2; k < 2.6; k += 0.12) { this.at(k, p); n += this.is(p.x, p.y, p.z) * 6 + this.near(p, 1) * 2 + this.ahead(p); }
      // (what stands between the view and the place it goes to counts too)
      for (const k of [0.8, 1.4, 2.2]) { this.at(k, p); for (let q = 0.1; q < 0.95; q += 0.06) n += this.is(p.x + (e.x - p.x) * q, p.y + (e.y - p.y) * q, p.z + (e.z - p.z) * q); }
      if (n < best) { best = n; take = a; }
    }
    this.in = take; this.side = take * 1.3;
  }

  private near(p: Pose, r: number): number { return this.is(p.x + r, p.y, p.z) + this.is(p.x - r, p.y, p.z) + this.is(p.x, p.y, p.z + r) + this.is(p.x, p.y, p.z - r) + this.is(p.x, p.y - r, p.z) + this.is(p.x, p.y + r, p.z); }

  /** What is close in front of the view from `p`. */
  private ahead(p: Pose): number {
    const c = Math.cos(p.pitch), fx = -Math.sin(p.yaw) * c, fy = Math.sin(p.pitch), fz = -Math.cos(p.yaw) * c, rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw);
    let n = 0;
    for (const d of [1.2, 2.2, 3.4]) for (const s of [-0.7, 0, 0.7]) n += this.is(p.x + fx * d + rx * s * d, p.y + fy * d, p.z + fz * d + rz * s * d);
    return n;
  }

  /** With the start known: over what is still in the way, or, where a wood is closed above, in from under it. */
  settle(): void {
    const p: Pose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, k: 0 };
    const free = (): number => { for (let k = 0.06; k < 2.8; k += 0.04) { this.at(k, p); if (this.is(p.x, p.y, p.z) + this.near(p, 0.6) + this.is(p.x, p.y - 1.4, p.z) + (k > 0.35 ? this.ahead(p) : 0)) return k; } return Infinity; };
    for (this.rise = 0; this.rise < 6 && free() < 3; this.rise++);
    if (this.rise < 6) return;
    this.rise = 0;
    this.reach = Math.max(0.05, Math.min(0.5, free() - 0.1));
  }
}
