// The city turns, and you don't: whatever isn't tied down falls from the floor to
// the ceiling, and back again when it turns back. Those with a shield hold on
// where they stand, unless they are off their feet; and what falls, falls on them.

import { damp } from '../../../engine/ease';
import type { Actor } from '../../run/Actors';
import type { Run } from '../../run/Run';
import type { Pack } from '../foePack';
import { HIGH, LOW } from '../kit';
import { heap, load, loose, Pull } from '../pull';
import type { Rings } from './works';

/** seconds before it turns again */
export const AGAIN = 0.85;
/** how near you it hurts when something heavy comes down */
const NEAR = 1.5;

export class Turning extends Pull {
  /** which way everything falls: 1 down to your floor, -1 up to the ceiling */
  w: 1 | -1 = -1;
  cool = 0;
  since = 9;
  /** where the far city stands (radians), and how far this turn has got */
  angle = Math.PI;
  readonly did = { turns: 0, sent: 0, brought: 0, held: 0, struck: 0 };
  /** those who go their own way (the last one) */
  own: ((a: Actor) => boolean) | null = null;
  constructor(run: Run, pack: Pack) {
    super(run, pack);
    this.bump = 6;
    this.landed = (a) => this.down(a);
  }
  // (nothing goes by where you stand here)
  override get reach(): number { return -99; }

  /** Does it hold on to the floor? */
  holds(a: Actor): boolean {
    if (a.up !== 1) return false;
    const id = a.kind.id;
    if (id === 'guard') return a.onGround && a.stun <= 0.05 && a.reeling <= 0 && a.state !== 'open';
    return id === 'house' && a.state !== 'kneel';
  }
  turn(): boolean {
    const run = this.run, p = run.player;
    if (this.cool > 0 || p.dead) return false;
    const w = this.w = -this.w as 1 | -1;
    this.cool = AGAIN; this.since = 0; this.did.turns++;
    run.flip.since = 0; // (nobody strikes in the same breath)
    for (const a of run.actors.list) {
      if (a.dead || a.up === w && !a.n.over || this.own?.(a)) continue;
      if (this.holds(a)) { if (w < 0) { this.did.held++; a.n.clang = 1; run.sfx('block', { x: a.pos.x, y: a.my, z: a.pos.z, vol: 0.4, pitch: -5 }); } continue; }
      this.take(a); if (!loose(a)) { if (w < 0) this.did.sent++; else this.did.brought++; }
    }
    this.pack.turned(p.pos.x, p.pos.y + 0.9, p.pos.z, 6);
    run.punch(0.07 * w, 5); run.shake(0.3, 0.07);
    return true;
  }
  /** As it was at a camp. */
  set(w: 1 | -1): void { this.w = w; this.angle = w > 0 ? 0 : Math.PI; this.cool = 0; this.since = 9; }

  override update(dt: number): void {
    super.update(dt);
    this.cool = Math.max(0, this.cool - dt); this.since += dt;
    const to = this.w > 0 ? Math.ceil((this.angle - 0.01) / (Math.PI * 2)) * Math.PI * 2 : Math.ceil((this.angle - Math.PI - 0.01) / (Math.PI * 2)) * Math.PI * 2 + Math.PI; // (always on the same way round)
    this.angle = damp(this.angle, to, 3.6, dt);
    if (Math.abs(this.angle - to) < 0.002) this.angle = to % (Math.PI * 2);
  }
  /** Heavy things don't look who is standing there. */
  private down(a: Actor): void {
    const p = this.run.player;
    if (!loose(a) || a.up !== 1 || p.dead || Math.hypot(p.pos.x - a.pos.x, p.pos.z - a.pos.z) > NEAR || Math.abs(p.pos.y - a.soles) > 1.6) return;
    this.did.struck++;
    this.run.strike(5, a.pos.x, a.pos.z, 8, undefined, 'stone');
  }
  /** Rings under everything that hangs over your head. */
  rings(r: Rings): void {
    const p = this.run.player.pos;
    for (const a of this.run.actors.list) {
      if (a.dead || !loose(a) || a.up > 0 && !a.n.over || a.up < 0 && a.n.over) continue;
      const d = Math.hypot(a.pos.x - p.x, a.pos.z - p.z);
      if (d > 26) continue;
      r.add(a.pos.x, this.under(a.pos.x, a.pos.z, a.pos.y), a.pos.z, a.n.over ? 1.25 : 1, a.n.over ? 1 : 0, (a.n.over ? 1.1 : 0.5) * Math.min(1, (26 - d) / 6));
    }
  }
  private under(x: number, z: number, y: number): number {
    const w = this.run.world, X = Math.floor(x), Z = Math.floor(z);
    for (let h = Math.min(HIGH - 1, Math.floor(y)); h > LOW - 9; h--) if (w.isSolidAt(X, h, Z)) return h + 1;
    return LOW;
  }
}
export { heap, load, loose };
