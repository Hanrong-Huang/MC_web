// The blank paper after the clear: land grows where you walk, and in a whole
// patch where you throw ink. A column that is still paper on top has yet to
// grow, so the save needs nothing of its own: it is all in the blocks.

import { LIT, P, particles } from '../../engine/gfx/Particles';
import type { Run } from '../run/Run';
import { grown, inside, TOP, tree, treeAt, X0, X1, Z0, Z1 } from './blankMap';
import { K } from './ids';
import { Pencil } from './pencil';

/** land comes up under your feet at once and, more slowly, all round */
const NEAR = 8, WIDE = 26, STEP = 0.12, MANY = 26;
type Cell = { x: number; z: number; at: number };

export class Blank {
  private done = new Uint8Array((X1 - X0 + 1) * (Z1 - Z0 + 1));
  private queue: Cell[] = [];
  private t = 0;
  private clock = 0;
  private look = 0;
  private beat = 0;
  private pencil: Pencil;
  constructor(private run: Run) { const p = run.map.at('pencil'); this.pencil = new Pencil(run.scene, p.x, p.y, p.z); }

  /** Is this over the blank part? */
  over(x: number): boolean { return x < X1 + 12; }
  /** A throw of ink came down here. */
  splash(x: number, z: number, r = 7): void { this.want(x, z, r, 0.025); }

  private want(x: number, z: number, r: number, pace: number): void {
    const w = this.run.world;
    for (let a = Math.max(X0, Math.floor(x - r)); a <= Math.min(X1, Math.ceil(x + r)); a++) for (let b = Math.max(Z0, Math.floor(z - r)); b <= Math.min(Z1, Math.ceil(z + r)); b++) {
      const i = (a - X0) * (Z1 - Z0 + 1) + b - Z0;
      if (this.done[i]) continue;
      const d = Math.hypot(a + 0.5 - x, b + 0.5 - z);
      if (d > r - ((a * 7 + b * 13) & 3) * 0.35) continue;
      this.done[i] = 1;
      if (inside(a, b) > 0 && w.getBlock(a, TOP, b) === K.SHEET) this.queue.push({ x: a, z: b, at: this.clock + d * pace });
    }
  }

  private grow(c: Cell): void {
    const { run } = this, w = run.world, p = run.player, col = grown(c.x, c.z);
    if (w.getBlock(c.x, TOP, c.z) !== K.SHEET || w.getBlock(c.x, TOP + 1, c.z)) return; // (somebody has built here)
    let top = TOP;
    for (const [y, id] of col) { w.setBlock(c.x, y, c.z, id); if (id >= 700) top = y; }
    const h = tree(c.x, c.z);
    if (h) for (const [dx, dy, dz, id] of treeAt(h, c.x, c.z)) { const y = top + 1 + dy, q = w.getBlock(c.x + dx, y, c.z + dz); if (!q || (!dx && !dz && q < 700)) w.setBlock(c.x + dx, y, c.z + dz, id); }
    // it lifts whoever stands on it
    if (Math.abs(p.pos.x - c.x - 0.5) < 0.82 && Math.abs(p.pos.z - c.z - 0.5) < 0.82 && p.pos.y < top + 1 && p.pos.y > TOP - 1) { p.pos.y = top + 1; p.vel.y = Math.max(0, p.vel.y); }
    if (Math.random() < 0.4) particles.add({ kind: P.INK, x: c.x + Math.random(), y: top + 1.1, z: c.z + Math.random(), vx: 0, vy: 1.4 + Math.random() * 1.6, vz: 0, life: 0.5, size: 0.099, grow: 0.031, r: 0.05, g: 0.07, b: 0.08, a: 0.8, grav: 6, lit: LIT.SELF, outT: 0.3 });
  }

  update(dt: number): void {
    const p = this.run.player;
    if (!this.over(p.pos.x)) return;
    this.clock += dt;
    if ((this.look -= dt) < 0) { this.look = 0.12; if (p.pos.y > TOP - 2 && p.pos.y < TOP + 24) { this.want(p.pos.x, p.pos.z, NEAR, 0.045); if (++this.beat % 5 === 0) this.want(p.pos.x, p.pos.z, WIDE, 0.17); } }
    if ((this.t -= dt) <= 0 && this.queue.length) {
      this.t = STEP;
      let n = 0;
      // (what lies round your feet comes first)
      for (const far of [NEAR + 2, 999]) for (let i = 0; i < this.queue.length && n < MANY; i++) { const c = this.queue[i]; if (c.at <= this.clock && Math.hypot(c.x - p.pos.x, c.z - p.pos.z) < far) { this.grow(c); this.queue[i--] = this.queue[this.queue.length - 1]; this.queue.pop(); n++; } }
      if (n > 2 && Math.random() < 0.3) this.run.sfx('dot', { vol: 0.14, pitch: Math.floor(Math.random() * 8) });
    }
    const at = this.run.map.at('pencil'), d = Math.hypot(p.pos.x - at.x, p.pos.z - at.z);
    this.pencil.update(dt, d);
    if (d < 18 && !this.run.crew.has('clue:room')) this.run.crew.set('clue:room');
  }
  dispose(): void { this.pencil.dispose(); }
}
