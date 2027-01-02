// The brush for places that aren't a drawing: a throw of ink that holds whoever
// it meets (rifts/ink), at the mouse, or at the nearest one.

import { LIT, P, particles } from '../../engine/gfx/Particles';
import { hold, splash } from '../ink/foes';
import { FULL, Pot } from '../ink/hud';
import type { Actor } from '../run/Actors';
import type { Run } from '../run/Run';

const RX = 3.6, RY = 3.4, FAR = 8, DRIP = 1.6;

export class Brush {
  ink = FULL;
  /** something other than the creatures was hit here */
  landed: ((x: number, y: number) => void) | null = null;
  /** what else is worth aiming at */
  target: { x: number; y: number } | null = null;
  private pot: Pot;
  private drip = 0;
  private wait = 0;
  private fly = { on: false, x: 0, y: 0, t: 0 };
  constructor(private run: Run) { this.pot = new Pot(run); }

  use(): boolean {
    const run = this.run, p = run.player;
    if (this.wait > 0 || run.view.moving) return false;
    if (this.ink <= 0) { run.sfx('flipDud'); return false; }
    this.ink--; this.wait = 0.26;
    if (this.ink === 0) this.drip = 0;
    const x0 = p.pos.x, y0 = p.pos.y + 0.9, seen = run.view.pointing;
    let x: number, y: number;
    if (seen) { x = x0 + seen.x * FAR * 0.8; y = y0 + seen.y * FAR * 0.8; } else {
      const t = this.target;
      let best: Actor | null = null, d = FAR;
      if (t) { x = t.x; y = t.y; } else {
        for (const a of run.actors.list) { if (a.dead || a.stun > 0.4 || a.n.ink > 0) continue; const e = Math.hypot(a.pos.x - x0, a.my - y0); if (e < d) { d = e; best = a; } }
        x = best ? best.pos.x : x0 + (Math.sin(p.yaw) >= 0 ? -5 : 5); y = best ? best.my : y0;
      }
      const l = Math.hypot(x - x0, y - y0); if (l > FAR) { x = x0 + (x - x0) * FAR / l; y = y0 + (y - y0) * FAR / l; }
    }
    this.fly.on = true; this.fly.x = x; this.fly.y = y; this.fly.t = 0;
    run.host.renderer.triggerSwing(); run.sfx('splash');
    for (let i = 0, c = particles.amount(30); i < c; i++) {
      const a = Math.random() * 6.28, q = Math.sqrt(Math.random()), s = 0.18 + Math.random() * 0.2, ex = x + Math.cos(a) * q * RX * 0.8, ey = y + Math.sin(a) * q * RY * 0.8;
      particles.add({ kind: P.INK, x: x0, y: y0, z: p.pos.z + Math.random() * 1.4 - 0.3, vx: (ex - x0) / s, vy: (ey - y0) / s, vz: 0, life: s, size: 0.186, grow: (0.14 + Math.random() * 0.25) * 0.62, r: 0.02, g: 0.022, b: 0.03, a: 0.92, lit: LIT.SELF, inT: 0, outT: 0.05 });
    }
    return true;
  }
  private land(x: number, y: number): void {
    const run = this.run;
    let n = 0;
    for (const a of run.actors.list) { if (a.dead) continue; const ex = (a.pos.x - x) / (RX + a.kind.box.w / 2), ey = (a.my - y) / (RY + a.kind.box.h / 2); if (ex * ex + ey * ey < 1) { hold(a, run); n++; } }
    if (n > 1) run.shake(0.12, 0.05);
    splash(x, y - 0.6, 12);
    this.landed?.(x, y);
  }
  refill(n: number): void { this.ink = Math.min(FULL, this.ink + n); }
  /** Full again, and nothing on its way. */
  off(): void { this.ink = FULL; this.drip = 0; this.fly.on = false; }
  update(real: number, on: boolean): void {
    this.wait = Math.max(0, this.wait - real);
    const f = this.fly;
    if (f.on && (f.t += real) > 0.13) { f.on = false; this.land(f.x, f.y); }
    if (this.ink < FULL && (this.drip += real / DRIP) >= 1) { this.ink++; this.drip = 0; }
    this.pot.update(real, this.ink, this.drip, on && this.run.host.playing() && this.run.view.away && !this.run.player.dead);
  }
  dispose(): void { this.pot.dispose(); }
}
