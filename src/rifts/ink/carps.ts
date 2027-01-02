// The rapids below the Dragon Gate: carp leap out of the water, always at the
// same places and in the same time, and their backs carry you up. Landing on
// one throws you higher and gives a drop of ink back.

import type { Run } from '../run/Run';
import { splash } from './foes';
import type { Garden } from './garden';
import { sheet, uOf, WALK, wx } from './scroll';

const T = 2.3, UP = 1.7, DEEP = 6;
interface Leap { u: number; low: number; top: number; t: number; y: number; was: number; used: number }

export class Carps {
  private list: Leap[] = [];
  private on = false;
  private lastY = 0;
  constructor(private run: Run, private garden: Garden) {}
  private build(): void {
    (sheet().spots.carp ?? []).forEach(([u, , y], i) => {
      this.list.push({ u: u + 0.5, low: y - DEEP, top: y + 0.9, t: i * 0.62, y: 0, was: 0, used: 0 });
    });
  }
  begin(part: number): void { this.on = part >= 3 && part < 5; if (this.on && !this.list.length) this.build(); this.garden.leapers.length = 0; }

  update(dt: number, level: { hopped(): void }): void {
    const p = this.run.player, u = uOf(p.pos.x);
    if (this.run.part >= 2 && !this.list.length) this.build();
    if (!this.list.length || u < this.list[0].u - 24 || u > this.list[this.list.length - 1].u + 24) { this.garden.leapers.length = 0; this.lastY = p.pos.y; return; }
    this.on = true; this.garden.leapers.length = 0;
    for (const c of this.list) {
      const was = c.t; c.t += dt; c.used = Math.max(0, c.used - dt);
      if (c.t > T) c.t -= T;
      const k = c.t / UP, up = k < 1, y = up ? c.low + (c.top - c.low) * 4 * k * (1 - k) : c.low - 3;
      c.was = c.y; c.y = c.used > 0 ? c.y - 9 * dt : y;
      if (up && was > c.t) { splash(wx(c.u), c.low + 1, 10); if (Math.abs(c.u - u) < 9) this.run.sfx('splash', { x: wx(c.u), y: c.low, z: WALK, vol: 0.3, pitch: 3 }); }
      if (!up && c.used <= 0) continue;
      // belly down, back flat: something to land on
      const tip = (k - 0.5) * 0.9 - 0.06;
      this.garden.leapers.push({ x: wx(c.u), y: c.y - 0.34, len: 3.3, way: Math.PI + tip, bend: 0.28 + 0.1 * Math.sin(c.t * 8), t: c.t * 16 });
      if (c.used > 0 || p.dead || p.vel.y > 0.5 || Math.abs(u - c.u) > 1.45) continue;
      if (this.lastY >= c.was - 0.35 && p.pos.y <= c.y + 0.12 && p.pos.y > c.y - 1.4) {
        c.used = 0.5;
        p.pos.y = c.y + 0.05; p.vel.y = 13.2; p.onGround = false;
        this.run.sfx('slam', { vol: 0.45, pitch: 7 }); splash(wx(c.u), c.y, 8);
        level.hopped();
      }
    }
    this.lastY = p.pos.y;
  }
  dispose(): void { this.garden.leapers.length = 0; this.list.length = 0; }
}
