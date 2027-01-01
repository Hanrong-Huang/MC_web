// Land that gets well where it lies: from the spot it began, the chunks about it are
// brought up to how the ground is now, one a frame, nearest first; and whatever was kept
// from before (somebody had built there) follows as soon as you come by.

import { chunkKey, CX, CZ } from '../Chunk';
import type { World } from '../World';
import { renew } from './flats';
import type { Body, LandGen } from './LandGen';

const { floor, hypot } = Math;

export class Mending {
  private left = new Set<string>();
  private from: [number, number] = [0, 0];
  private front = 1e9;
  private before: Body | null = null;
  private seen = new WeakSet<object>();
  private nextT = 0;

  /** `ids`: the blocks that tell a chunk is still ill. `ill(x, z)`: is this spot still so, and
   *  `worst()`: how the land was before any of it got well. */
  constructor(private w: World, private g: LandGen, private ids: ReadonlySet<number>, private ill: (x: number, z: number) => boolean, private worst: () => Body, private speed: number) {}

  /** It has got well from here on (setBody has been called), as far as `reach`. */
  start(x: number, z: number, reach: number, before: Body): void {
    this.before = before; this.from = [x, z]; this.front = 0;
    const cx = floor(x / CX), cz = floor(z / CZ), R = floor(reach / 16) + 1;
    for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) if (this.w.getChunk(cx + i, cz + j)?.ready) this.left.add(chunkKey(cx + i, cz + j));
  }
  get busy(): boolean { return this.left.size > 0; }

  update(dt: number, at: { x: number; z: number }): void {
    this.front += this.speed * dt;
    if (this.left.size && this.before) {
      let best = '', bd = 1e9;
      for (const k of this.left) { const [cx, cz] = k.split(',').map(Number), d = hypot(cx * CX + 8 - this.from[0], cz * CZ + 8 - this.from[1]); if (d < bd) { bd = d; best = k; } }
      if (bd > this.front + 6) return;
      this.left.delete(best);
      const [cx, cz] = best.split(',').map(Number);
      this.one(cx, cz, this.before);
      return;
    }
    if ((this.nextT -= dt) > 0) return;
    this.nextT = 0.15;
    const cx = floor(at.x / CX), cz = floor(at.z / CZ);
    for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) {
      const c = this.w.getChunk(cx + i, cz + j);
      if (!c?.ready || this.seen.has(c)) continue;
      const x = (cx + i) * CX, z = (cz + j) * CZ;
      if ([[0, 0], [15, 0], [0, 15], [15, 15]].every(([a, b]) => this.ill(x + a, z + b))) continue;
      this.seen.add(c);
      this.one(cx + i, cz + j, this.worst());
      return;
    }
  }
  private one(cx: number, cz: number, before: Body): void {
    const c = this.w.getChunk(cx, cz);
    if (!c?.ready || !c.data.some((v) => this.ids.has(v))) return;
    if (renew(this.g, c, before)) this.w.redraw(cx, cz, () => {});
  }
  clear(): void { this.left.clear(); }
}
