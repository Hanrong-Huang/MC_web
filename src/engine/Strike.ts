// What makes a blow feel like one, around Player.onLeftClick: a click made a
// little early comes as soon as the arm is ready (instead of a weak tap that
// starts the wait over), a button held on a creature goes on hitting, a near
// miss at something hostile still counts, what is hit stands still for a blink,
// and the view gives a little.

import { attackCooldown, def, hasDef } from './Blocks';
import type { Entity, EntityManager } from './EntityManager';
import type { Vec3 } from './Physics';
import type { ViewEvents } from './CameraRig';
import { effects } from './gfx/Effects';

/** how early a click may come and still be kept, seconds */
export const EARLY = 0.45;
/** the wait left after a swing that met nobody, or a change of weapon */
const READY = 0.28;
const REACH = 3.5;

interface Fighter {
  pos: Vec3; view: ViewEvents; attackTimer: number;
  heldId(): number; attackCharge(): number; eyeHeight(): number; aimDir(): Vec3; onLeftClick(): void;
  riding: Entity | null; sprinting: boolean;
  target: { dist: number } | null;
}

export class Strike {
  /** seconds a kept click is still good for */
  private kept = 0;
  /** whom it was meant for */
  private mark: Entity | null = null;
  /** the button went down on a creature and hasn't been let go */
  private on = false;
  /** true while it is a kept or a held blow that is being made, not a new press */
  private own = false;
  constructor(private p: Fighter, private ent: EntityManager) {}

  /** The creature the blow would meet: the one under the crosshair, or something
   *  hostile just beside it. */
  aim(d: Vec3): { entity: Entity; dist: number } | null {
    const { p, ent } = this, y = p.pos.y + p.eyeHeight(), m = this.mark;
    // (a kept blow finds the one it was meant for, though a finger that tapped
    //  it has left the glass)
    if (this.kept > 0 && m && !m.dead) {
      const x = m.pos.x - p.pos.x, u = m.pos.y + m.box.h * 0.6 - y, z = m.pos.z - p.pos.z, l = Math.hypot(x, u, z), near = Math.max(0, l - m.box.w / 2);
      if (near <= REACH && (x * d.x + u * d.y + z * d.z) / (l || 1) > 0.4) return { entity: m, dist: near };
    }
    const hit = ent.raycastMobs(p.pos.x, y, p.pos.z, d.x, d.y, d.z, REACH);
    return hit ?? ent.raycastMobs(p.pos.x, y, p.pos.z, d.x, d.y, d.z, REACH, 0.28, (e) => ent.isFoe(e));
  }

  /** A press while the arm still swings: kept for the moment it is ready. */
  early(): boolean {
    if (!this.own) this.on = false;
    const left = (1 - this.p.attackCharge()) * attackCooldown(this.p.heldId());
    if (left <= 0.02) return false;
    const hit = this.aim(this.p.aimDir());
    if (!hit || hit.entity === this.p.riding) return false;
    this.on = true;
    if (left <= EARLY) { this.kept = left + 0.1; this.mark = hit.entity; }
    return true;
  }

  /** A swing that met nobody costs less of a wait. */
  missed(): void { this.p.attackTimer = Math.max(0, attackCooldown(this.p.heldId()) - READY); }

  /** The blow has met `e` (before it is dealt). */
  landed(e: Entity, charge: number, crit: boolean, d: Vec3): void {
    this.on = true;
    const full = charge > 0.9, id = this.p.heldId(), arm = id && hasDef(id) ? def(id).toolInfo?.kind : undefined;
    e.stopT = crit ? 0.085 : full && arm ? 0.055 : 0.03;
    this.p.view.hit = crit ? 1 : full && arm ? 0.6 : 0.3;
    // (a sword's full blow on firm ground sweeps, and draws its own arc)
    if (full && (arm === 'axe' || (arm === 'sword' && (crit || this.p.sprinting)))) effects.play('sweep', this.p.pos.x, this.p.pos.y + 0.6, this.p.pos.z, { dx: d.x, dz: d.z, size: 0.8 });
  }

  update(dt: number, down: boolean, free: boolean): void {
    if (!down) this.on = false;
    this.kept = Math.max(0, this.kept - dt);
    if (!free || !(this.kept > 0 || down) || this.p.attackCharge() < 1) return;
    const hit = this.aim(this.p.aimDir());
    if (!hit || hit.dist > (this.p.target?.dist ?? 9)) return;
    // (held down it goes on at what fights you, not at your cow)
    if (this.kept <= 0 && !this.ent.isFoe(hit.entity)) return;
    this.own = true;
    this.p.onLeftClick();
    this.own = false; this.kept = 0; this.mark = null;
  }

  /** Is the button held for a fight? Then it doesn't dig when the way is clear. */
  get fighting(): boolean { return this.on; }
}
