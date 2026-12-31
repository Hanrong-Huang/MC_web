// What makes a blow feel like one, around Player.onLeftClick: a click made a
// little early comes as soon as the arm is ready (instead of a weak tap that
// starts the wait over), a button held on a creature goes on hitting, a near
// miss at something hostile still counts, what is hit stands still for a blink,
// and the view gives a little.

import { E } from '../echoes/ids';
import { LANCE } from '../gear/data';
import { attackCooldown, def, hasDef } from './Blocks';
import type { Entity, EntityManager } from './EntityManager';
import type { Vec3 } from './Physics';
import type { ViewEvents } from './CameraRig';
import { effects } from './gfx/Effects';

/** the wait left after a swing that met nobody, unless more was left before it */
const READY = 0.28;
/** a new weapon is raised this fast, unless the last blow asks for longer */
export const RAISE = 0.45;
const REACH = 3.5;

interface Fighter {
  pos: Vec3; view: ViewEvents; attackTimer: number;
  heldId(): number; attackCharge(): number; eyeHeight(): number; aimDir(): Vec3; onLeftClick(): void;
  riding: Entity | null; sprinting: boolean;
  target: { dist: number } | null;
  /** Is there a block that way, nearer than `dist`? */
  walled(d: Vec3, dist: number): boolean;
}

export class Strike {
  /** seconds a kept click is still good for */
  private kept = 0;
  /** whom it was meant for */
  private mark: Entity | null = null;
  /** the button went down on a creature and hasn't been let go */
  private on = false;
  /** it went down to dig, and hasn't been let go */
  private dig = false;
  /** the wait that was left when the last press came */
  private left = 0;
  /** true while it is a kept or a held blow that is being made, not a new press */
  private own = false;
  constructor(private p: Fighter, private ent: EntityManager) {}

  /** (a lance gets further) */
  private get reach(): number { return REACH + (this.p.heldId() === E.PIN_LANCE ? LANCE.more : 0); }

  /** The creature the blow would meet: the one under the crosshair, or something
   *  hostile just beside it. */
  aim(d: Vec3): { entity: Entity; dist: number } | null {
    const { p, ent } = this, y = p.pos.y + p.eyeHeight(), m = this.mark;
    // (a kept blow finds the one it was meant for, though a finger that tapped
    //  it has left the glass)
    if (this.kept > 0 && m && !m.dead) {
      const x = m.pos.x - p.pos.x, u = m.pos.y + m.box.h * 0.6 - y, z = m.pos.z - p.pos.z, l = Math.hypot(x, u, z), near = Math.max(0, l - m.box.w / 2);
      if (near <= this.reach && (x * d.x + u * d.y + z * d.z) / (l || 1) > 0.4 && !p.walled({ x: x / (l || 1), y: u / (l || 1), z: z / (l || 1) }, near)) return { entity: m, dist: near };
    }
    const hit = ent.raycastMobs(p.pos.x, y, p.pos.z, d.x, d.y, d.z, this.reach);
    return hit ?? ent.raycastMobs(p.pos.x, y, p.pos.z, d.x, d.y, d.z, this.reach, 0.28, (e) => ent.isFoe(e));
  }

  /** A press while the arm still swings: kept for the moment it is ready. */
  early(): boolean {
    if (!this.own) { this.on = this.dig = false; this.drop(); }
    const left = this.left = Math.max(0, attackCooldown(this.p.heldId()) - this.p.attackTimer);
    if (left <= 0.02) return false;
    const hit = this.aim(this.p.aimDir());
    // (nor for one behind a block: the press is for the block)
    if (!hit || hit.entity === this.p.riding || this.p.walled(this.p.aimDir(), hit.dist)) return false;
    this.on = true;
    this.kept = left + 0.1; this.mark = hit.entity;
    return true;
  }

  /** A swing that met nobody costs less of a wait (but never takes any off the last blow's). */
  missed(): void { this.p.attackTimer = attackCooldown(this.p.heldId()) - Math.max(READY, this.left); }

  /** Another weapon in the hand: `left` seconds of the last one's wait still count. */
  changed(left: number): void { this.drop(); this.p.attackTimer = attackCooldown(this.p.heldId()) - Math.max(RAISE, left); }

  /** The press was for a creature. */
  met(): void { this.on = true; }

  /** The blow has met `e` and done something to it. */
  landed(e: Entity, charge: number, crit: boolean, d: Vec3, dash = this.p.sprinting): void {
    const full = charge > 0.9, id = this.p.heldId(), arm = id && hasDef(id) ? def(id).toolInfo?.kind : undefined;
    e.stopT = crit ? 0.085 : full && arm ? 0.055 : 0.03;
    this.p.view.hit = crit ? 1 : full && arm ? 0.6 : 0.3;
    // (a sword's full blow on firm ground sweeps, and draws its own arc)
    if (full && (arm === 'axe' || (arm === 'sword' && (crit || dash)))) effects.cut(this.p.pos.x, this.p.pos.y + this.p.eyeHeight() - 0.5 + d.y * 1.9, this.p.pos.z, d.x, d.z, 0.85);
  }

  /** `free`: nothing else has the hands (a menu, a raised shield, a drawn bow);
   *  `digging`: the held button is at work on a block. */
  update(dt: number, down: boolean, free: boolean, digging = false): void {
    if (!down) this.on = this.dig = false; else if (digging && !this.on) this.dig = true;
    if (!free) { this.drop(); return; }
    this.kept = Math.max(0, this.kept - dt);
    // (whom it was meant for is gone: nobody else gets it)
    if (this.kept > 0 && this.mark?.dead) this.drop();
    if (!(this.kept > 0 || (down && !this.dig)) || this.p.attackCharge() < 1) return;
    const hit = this.aim(this.p.aimDir());
    if (!hit || hit.dist > (this.p.target?.dist ?? 9)) return;
    // (held down it goes on at what fights you, not at your cow)
    if (this.kept > 0 ? hit.entity !== this.mark : !this.ent.isFoe(hit.entity)) return;
    this.own = true;
    this.p.onLeftClick();
    this.own = false; this.drop();
  }

  /** Forget the click that waits. */
  drop(): void { this.kept = 0; this.mark = null; }

  /** Is the button held for a fight? Then it doesn't dig when the way is clear. */
  get fighting(): boolean { return this.on; }
  /** Is it held to dig? Then whoever walks through the view is left alone. */
  get digging(): boolean { return this.dig; }
}
