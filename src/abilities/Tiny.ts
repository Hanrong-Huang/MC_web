// Shrinking Ink: whoever against you touches the stroke is a finger high for a
// while. They hit like a gnat, squeak when you kick them, and a jump on top of
// one is the end of it. The great ones only go slower and hit softer. They grow
// again where there is room for them.

import type { Entity, EntityManager } from '../engine/EntityManager';
import { damp } from '../engine/ease';
import { overlapsAny, wayOut } from '../engine/Physics';
import type { Player } from '../engine/Player';
import type { World } from '../engine/World';
import type { AbilitySound } from './sounds';

/** seconds, how small, how much of their strength is left */
export const SECS = 8;
const SMALL = 0.32, WEAK = 0.4, GREAT = 60;

interface One { t: number; k: number; base: number; box: { w: number; h: number }; great: boolean; kick: number }
export interface TinyHost {
  world: World; player: Player; entities: EntityManager;
  foe(e: Entity): boolean;
  say(s: AbilitySound, vol?: number): void;
  /** bits of ink and wool where it changes */
  puff(e: Entity, big: boolean): void;
}

export class Tiny {
  private all = new Map<Entity, One>();
  constructor(private h: TinyHost) {}
  get count(): number { return this.all.size; }

  /** This one, now (again: its time starts anew). */
  take(e: Entity): boolean {
    const a = this.all.get(e), n = this.h.entities;
    if (a) { a.t = SECS; return false; }
    if (!this.h.foe(e) || e.ridden || !n.claim(e)) return false;
    const great = n.fullHp(e) >= GREAT, o: One = { t: SECS, k: 1, base: e.mesh.scale.y, box: e.box, great, kick: 0 };
    this.all.set(e, o);
    if (e.state === 'fuse') e.state = 'chase';
    if (great) e.might = 0.5;
    else { e.might = 0.25; e.box = { w: o.box.w * SMALL, h: o.box.h * SMALL }; e.hp *= WEAK; }
    this.h.puff(e, false);
    return true;
  }

  update(dt: number): void {
    const p = this.h.player;
    for (const [e, o] of this.all) {
      if (e.dead) { this.all.delete(e); continue; }
      o.t -= dt; o.kick -= dt;
      if (o.t <= 0) { if (this.grow(e, o)) continue; }
      if (o.kick > 0 && !e.onGround) e.slow = 0; else e.slow = Math.max(e.slow, 0.25); // (kicked, it flies)
      if (e.state === 'fuse') e.state = 'chase'; // (too small to go off)
      if (o.great) continue;
      e.shootCooldown = Math.max(e.shootCooldown, 0.3);
      // (it shivers a little before it grows)
      o.k = damp(o.k, SMALL * (o.t < 1 ? 1 + 0.12 * Math.sin(o.t * 40) : 1), 14, dt);
      this.size(e, o.k);
      if (o.kick > 0 || p.dead || p.flying || p.isRiding() || p.size < 1) continue;
      const dx = e.pos.x - p.pos.x, dz = e.pos.z - p.pos.z, d = Math.hypot(dx, dz), v = Math.hypot(p.vel.x, p.vel.z);
      if (d > (!p.onGround && p.vel.y < -2.5 ? 0.95 : 0.62) + e.box.w / 2 || p.pos.y > e.pos.y + 0.9 || p.pos.y < e.pos.y - 0.7) continue;
      if (!p.onGround && p.vel.y < -2.5 && p.pos.y > e.pos.y - 0.2) { // on top of it
        o.kick = 0.4; p.vel.y = 6.5; p.clearFall();
        this.h.entities.hurt(e, 12, dx || 0.1, dz, p);
        this.h.say('squeak');
      } else if (v > 1.5 && (p.vel.x * dx + p.vel.z * dz) > 0) { // off it flies
        o.kick = 0.5;
        this.h.entities.hurt(e, 3, p.vel.x, p.vel.z, p);
        if (!e.dead) { e.vel.x = p.vel.x / v * 12; e.vel.z = p.vel.z / v * 12; e.vel.y = 6.5; e.slow = e.still = 0; e.onGround = false; }
        this.h.say('squeak');
      }
    }
  }
  private size(e: Entity, k: number): void { const o = this.all.get(e)!; e.tiny = k; e.mesh.scale.setScalar(o.base * k); }

  /** Back to what it was, where it fits: here, or a step aside; else a little later. */
  private grow(e: Entity, o: One, now = false): boolean {
    if (!o.great) {
      const w = this.h.world, at = overlapsAny(w, e.pos, o.box) ? wayOut(w, e.pos, o.box, 1.4) : e.pos;
      if (!at && !now) { o.t = 0.4; return false; }
      if (at) { e.pos.x = at.x; e.pos.y = at.y; e.pos.z = at.z; }
      e.box = o.box; e.hp /= WEAK; this.size(e, 1); e.tiny = 1;
      this.h.puff(e, true);
    }
    e.might = 1;
    this.all.delete(e);
    return true;
  }
  /** All of them, at once (you leave; a gate, a death). */
  restore(): void { for (const [e, o] of this.all) if (!e.dead) this.grow(e, o, true); this.all.clear(); }
}
