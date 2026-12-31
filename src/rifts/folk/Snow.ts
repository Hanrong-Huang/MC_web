// What the Snow Bell calls down: a round of snow that stays a while. Whoever is
// in it, on either street, gets cold and slow, and in the end stands still.

import { LIT, P, particles } from '../../engine/gfx/Particles';
import type { Actor } from '../run/Actors';
import type { Run } from '../run/Run';

/** so many seconds of cold and they freeze, for this long */
const TILL = 3, ICE = 1.7;
interface Fall { x: number; z: number; y: number; r: number; t: number }

export class Snow {
  readonly falls: Fall[] = [];
  /** for the tests */
  readonly log = { chilled: 0, frozen: 0 };
  constructor(private run: Run) {}

  /** Colder: slow for so long. */
  chill(a: Actor, secs: number): void {
    if (a.dead) return;
    if (!(a.n.chill > 0)) this.log.chilled++;
    a.n.chill = Math.max(a.n.chill ?? 0, secs);
  }
  /** Snow round here, `r` wide. */
  fall(x: number, y: number, z: number, r: number, secs: number): void { if (this.falls.length > 2) this.falls.shift(); this.falls.push({ x, y, z, r, t: secs }); }

  update(dt: number): void {
    const run = this.run;
    for (const a of run.actors.list) {
      if (a.dead) continue;
      if (!(a.n.chill > 0)) { a.n.cold = Math.max(0, (a.n.cold ?? 0) - dt); continue; }
      if ((a.n.cold = (a.n.cold ?? 0) + dt) < TILL || a.kind.weight >= 1) continue;
      a.n.cold = -2; a.stun = Math.max(a.stun, ICE); a.flash = 1; this.log.frozen++;
      run.sfx('hitTile', { x: a.pos.x, y: a.my, z: a.pos.z, pitch: 9, vol: 0.5 });
      this.flakes(a.pos.x, a.my, a.pos.z, 0.6, 8, 0);
    }
    for (let i = this.falls.length - 1; i >= 0; i--) {
      const f = this.falls[i];
      if ((f.t -= dt) <= 0) { this.falls.splice(i, 1); continue; }
      const twin = run.level.twin;
      for (const a of run.actors.list) if (!a.dead && Math.hypot(a.pos.x - f.x, a.pos.z - f.z) < f.r && (twin || Math.abs(a.my - f.y) < 5)) this.chill(a, 0.8);
      const up = run.player.up;
      if (Math.random() < dt * f.r * 9) { const u = Math.random() * 6.28, q = Math.sqrt(Math.random()) * f.r; this.flakes(f.x + Math.cos(u) * q, f.y + (twin && Math.random() < 0.4 ? 13 : 4.5) * up, f.z + Math.sin(u) * q, 0.2, 2, twin && Math.random() < 0.4 ? -up : up); }
    }
  }
  /** `up`: 0 bursts, else falls to that side's ground. */
  flakes(x: number, y: number, z: number, r: number, n: number, up: number): void {
    const paper = this.run.level.paper;
    for (let i = 0, c = particles.amount(n); i < c; i++) {
      const u = Math.random() * 6.28, v = up ? 0.4 : 2.2;
      particles.add({ kind: paper ? P.INK : P.DOT, x: x + Math.cos(u) * r * Math.random(), y: y + (Math.random() - 0.5) * r, z: z + Math.sin(u) * r * Math.random(), vx: Math.cos(u) * v, vy: up ? -up * 2.6 : (Math.random() - 0.3) * 2, vz: Math.sin(u) * v, life: up ? 1.7 : 0.6, size: 0.05 + Math.random() * 0.04, grow: 0, r: paper ? 0.42 : 0.88, g: paper ? 0.5 : 0.93, b: paper ? 0.58 : 1, a: 0.9, drag: up ? 0 : 2, lit: LIT.SELF, inT: up ? 0.25 : 0.02, outT: 0.4 });
    }
  }
  clear(): void { this.falls.length = 0; }
}
