// How pets get about when nobody rides them: floating at your shoulder or
// trotting at heel, into a fight and back. The lines' own files (ray, carp,
// owl ...) and home.ts say where to; this moves the body.

import { isLiquid, isSolid } from '../Blocks';
import { moveEntity } from '../Physics';
import type { Entity } from '../EntityManager';
import { damp } from '../ease';
import { petHit } from './data';
import type { PetHost, Pets } from './Pets';

const { sin, cos, min, max, hypot, atan2, floor, abs } = Math;

/** Where to, how fast, and how it stands once there. */
export interface Goal { x: number; y: number; z: number; top: number; yaw: number | null; near: number }

export class Mover {
  /** the goal being filled in (one at a time, so one is enough) */
  readonly goal: Goal = { x: 0, y: 0, z: 0, top: 5, yaw: null, near: 0 };
  constructor(private h: PetHost, private pets: Pets) {}

  /** Open air beside the player's head, for something that floats. */
  room(): { x: number; y: number; z: number } | null {
    const p = this.h.player, w = this.h.world;
    if (!p) return null;
    for (let i = 0; i < 9; i++) {
      const a = p.yaw + 0.8 + i * 0.7, r = i < 8 ? 1.7 : 0, y = p.pos.y + (i < 8 ? 1.2 : 2);
      const x = p.pos.x - sin(a) * r, z = p.pos.z - cos(a) * r;
      if (!isSolid(w.getBlock(floor(x), floor(y), floor(z)))) return { x, y, z };
    }
    return null;
  }

  /** Height of the floor (or the water) under a spot. */
  floorAt(x: number, y: number, z: number, deep = 12): number {
    const w = this.h.world;
    let b = floor(y);
    for (let i = 0; i < deep; i++) { const id = w.getBlock(floor(x), b - 1, floor(z)); if (isSolid(id) || isLiquid(id)) break; b--; }
    return b;
  }

  // --- in the air ---------------------------------------------------------------------

  /** Everything a floating pet does by itself. `at` replaces "beside you". */
  fly(e: Entity, dt: number, at: Goal | null = null, up = 1.45, side = 2.2): void {
    const h = this.h, p = h.player!, x = e.mx, step = min(dt, 0.1), g = this.goal;
    h.tintMob(e);
    x.fly = damp(x.fly, 0, 3, step);
    h.retargetPet(e);
    const t = e.sitting || at ? null : e.target;
    if (e.sitting) {
      // floats a hand's breadth off the ground
      g.x = e.pos.x; g.z = e.pos.z; g.y = this.floorAt(e.pos.x, e.pos.y, e.pos.z) + (x.act === 'perch' ? 0.01 : 0.35 + sin(e.age * 1.4) * 0.06);
      g.top = 2; g.yaw = e.yaw;
    } else if (t) {
      g.x = t.pos.x; g.y = t.pos.y + t.box.h * 0.5; g.z = t.pos.z; g.top = 9; g.yaw = null;
      const d = hypot(g.x - e.pos.x, g.z - e.pos.z), reach = 0.9 + e.box.w / 2 + t.box.w / 2;
      if (e.attackCooldown <= 0 && d < reach && abs(g.y - e.pos.y) < 1.6) {
        this.strike(e, t, g.x - e.pos.x, g.z - e.pos.z, 1);
        e.vel.y = 5; // and up again for the next pass
      }
      if (e.attackCooldown > 0.35) { g.y += 2.2; g.x += sin(e.age * 2) * 2; g.z += cos(e.age * 2) * 2; }
    } else if (at) { g.x = at.x; g.y = at.y; g.z = at.z; g.top = at.top; g.yaw = at.yaw; } else {
      // at your shoulder, drifting about its place (a second one takes the other side)
      const a = p.yaw + side, out = 1.3 + e.box.w * 0.7;
      g.x = p.pos.x - sin(a) * out + sin(e.age * 0.7) * 0.3;
      g.z = p.pos.z - cos(a) * out + cos(e.age * 0.9) * 0.3;
      g.y = p.pos.y + up + sin(e.age * 1.3) * 0.16;
      g.top = 5; g.yaw = p.yaw;
    }
    const dx = g.x - e.pos.x, dy = g.y - e.pos.y, dz = g.z - e.pos.z, d = hypot(dx, dy, dz) || 1;
    if (!e.sitting && !t && !at && d > 16) {
      const to = this.room();
      if (to) { e.pos.x = to.x; e.pos.y = to.y; e.pos.z = to.z; e.vel.x = e.vel.y = e.vel.z = 0; }
    } else {
      const v = min(d > 6 && !at ? 12 : g.top, d * 2.6);
      e.vel.x = damp(e.vel.x, dx / d * v, 4.5, step);
      e.vel.y = damp(e.vel.y, dy / d * v, 4.5, step);
      e.vel.z = damp(e.vel.z, dz / d * v, 4.5, step);
      const r = moveEntity(h.world, e.pos, e.vel, step, e.box);
      if ((r.hitX || r.hitZ) && !e.sitting) e.vel.y = max(e.vel.y, 3); // over the wall in its way
      e.onGround = false;
    }
    const hs = hypot(e.vel.x, e.vel.z);
    if (hs > 0.7) e.yaw = atan2(-e.vel.x, -e.vel.z);
    else if (t) e.yaw = atan2(-dx, -dz);
    else if (g.yaw !== null) e.yaw = g.yaw;
    this.lean(e, step, max(-0.5, min(0.5, e.vel.y * 0.08)) * min(1, hs));
    h.animateMob(e, dt, p);
    h.placeMob(e, dt);
  }

  /** Bank into turns, tip with the climb. */
  lean(e: Entity, dt: number, pitch: number): void {
    let d = e.yaw - e.visYaw;
    d = atan2(sin(d), cos(d));
    e.mx.roll = damp(e.mx.roll, max(-0.5, min(0.5, d * 0.7)), 5, dt);
    e.mx.pitch = damp(e.mx.pitch, pitch, 5, dt);
  }

  private strike(e: Entity, t: Entity, dx: number, dz: number, wait: number): void {
    e.attackCooldown = wait;
    e.swingT = 0.3;
    this.h.hurt(t, petHit(e.pet?.sp ?? '', e.pet?.lvl ?? 1), dx, dz, e);
  }

  // --- on foot -----------------------------------------------------------------------------

  /** The same for one that walks. */
  walk(e: Entity, dt: number, at: Goal | null = null): void {
    const h = this.h, p = h.player!, g = this.goal, slow = e.moveSpeed;
    h.tintMob(e);
    h.retargetPet(e);
    const t = e.sitting || at ? null : e.target;
    let speed = slow;
    if (e.sitting) { g.x = e.pos.x; g.z = e.pos.z; g.near = 1; g.yaw = null; } else if (t) {
      g.x = t.pos.x; g.y = t.pos.y; g.z = t.pos.z;
      const reach = 0.7 + (e.box.w + t.box.w) / 2, dx = g.x - e.pos.x, dz = g.z - e.pos.z;
      g.near = reach * 0.8; g.yaw = atan2(-dx, -dz);
      speed = max(5, slow * 1.8);
      if (e.attackCooldown <= 0 && hypot(dx, dz) < reach && abs(g.y - e.pos.y) < 1.8) { this.strike(e, t, dx, dz, 0.8); if (e.onGround) e.vel.y = 4.5; }
    } else if (at) { g.x = at.x; g.y = at.y; g.z = at.z; g.near = at.near; g.yaw = at.yaw; speed = at.top; } else {
      g.x = p.pos.x; g.y = p.pos.y; g.z = p.pos.z; g.near = 1.5 + e.box.w * 1.6; g.yaw = null;
      const far = hypot(g.x - e.pos.x, g.z - e.pos.z);
      speed = far > 8 ? max(9, slow * 2.4) : far > 4 ? max(5.4, slow * 1.6) : slow;
      if (far > 24 || abs(g.y - e.pos.y) > 14) {
        const to = h.keeper.besidePlayer(e.box.w);
        if (to) { e.pos.x = to.x; e.pos.y = to.y; e.pos.z = to.z; e.vel.x = e.vel.y = e.vel.z = 0; }
      }
    }
    let dx = g.x - e.pos.x, dz = g.z - e.pos.z;
    const d = hypot(dx, dz);
    // (a big one makes room when you come too close)
    const back = !t && !at && !e.sitting && e.box.w > 0.8 && d > 0.05 && d < 0.6 + e.box.w * 1.2;
    if (back) { dx /= -d; dz /= -d; e.yaw = atan2(-dx, -dz); speed = slow; } else if (d > g.near && !e.sitting) { dx /= d; dz /= d; e.yaw = atan2(-dx, -dz); } else { dx = dz = 0; if (g.yaw !== null) e.yaw = g.yaw; }
    const r = h.applyGroundMove(e, dt, dx, dz, speed);
    if ((r.hitX || r.hitZ) && e.onGround && (dx || dz)) e.vel.y = 8.4;
    h.animateMob(e, dt, p);
    h.placeMob(e, dt);
  }
}
