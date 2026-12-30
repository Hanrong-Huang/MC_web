// The rays among the pets: how they float along, spread themselves over a
// falling player, glide, and (grown up) carry one.

import { isLiquid, isSolid } from '../Blocks';
import { moveEntity } from '../Physics';
import type { Entity } from '../EntityManager';
import { m } from '../../i18n';
import { damp } from '../ease';
import { petHit, RAY_BODY, RIDE_AIR } from './data';
import type { PetHost, Pets } from './Pets';

const { sin, cos, min, max, hypot, atan2 } = Math;
/** how fast you sink under one, blocks a second */
export const SINK = 3.2;
/** top speed when ridden, and climbing straight up */
const RIDE = 11, CLIMB = 5;

export class Ray {
  /** seconds of flight left under the rider */
  air = RIDE_AIR;
  private tired = false;
  /** it is holding you: seconds since you last needed it, counted down */
  private carry = 0;
  private grown: { e: Entity; t: number } | null = null;
  private wasYaw = 0;

  constructor(private h: PetHost, private pets: Pets) {}

  update(dt: number): void {
    this.carry = max(0, this.carry - dt);
    if (!this.h.player?.riding?.pet) this.air = RIDE_AIR;
    const g = this.grown;
    if (g) {
      g.t += dt;
      const k = min(1, g.t / 0.6);
      if (g.e.dead) { this.grown = null; return; }
      g.e.mesh.scale.setScalar(k >= 1 ? 1 : 0.55 + 0.45 * k + 0.22 * sin(k * Math.PI));
      if (k >= 1) this.grown = null;
    }
  }

  /** The moment after a change of form: it swells into its new size. */
  grow(e: Entity): void { this.grown = { e, t: 0 }; }

  /** Open air beside the player's head, for something that floats. */
  room(): { x: number; y: number; z: number } | null {
    const p = this.h.player, w = this.h.world;
    if (!p) return null;
    for (let i = 0; i < 9; i++) {
      const a = p.yaw + 0.8 + i * 0.7, r = i < 8 ? 1.7 : 0, y = p.pos.y + (i < 8 ? 1.2 : 2);
      const x = p.pos.x - sin(a) * r, z = p.pos.z - cos(a) * r;
      if (!isSolid(w.getBlock(Math.floor(x), Math.floor(y), Math.floor(z)))) return { x, y, z };
    }
    return null;
  }

  private near(form: number): Entity | null {
    const p = this.h.player, e = this.pets.along('eaves_ray', 1, form);
    return p && e && !e.ridden && hypot(e.pos.x - p.pos.x, e.pos.y - p.pos.y, e.pos.z - p.pos.z) < 40 ? e : null;
  }
  /** A long fall: does one take you down slowly? */
  sinks(): boolean {
    if (!this.near(0)) return false;
    this.carry = 0.3;
    return true;
  }
  /** Can you glide without wings? */
  glides(): boolean {
    if (!this.near(1)) return false;
    if (this.h.player!.gliding) this.carry = 0.3;
    return true;
  }

  /** Move one that nobody rides. */
  drive(e: Entity, dt: number): void {
    const h = this.h, p = h.player!, x = e.mx, body = RAY_BODY[e.variant] ?? RAY_BODY[0];
    h.tintMob(e);
    const step = min(dt, 0.1);
    if (this.carry > 0 && !e.sitting && this.pets.along('eaves_ray') === e) {
      // spread over your head, a little ahead so that you see it
      const gx = p.pos.x - sin(p.yaw) * 0.6, gy = p.pos.y + 2.05, gz = p.pos.z - cos(p.yaw) * 0.6;
      const far = hypot(gx - e.pos.x, gy - e.pos.y, gz - e.pos.z);
      e.pos.x = far > 8 ? gx : damp(e.pos.x, gx, 16, step) + p.vel.x * step * 0.5;
      e.pos.y = far > 8 ? gy + 1 : damp(e.pos.y, gy, 16, step) + p.vel.y * step * 0.5;
      e.pos.z = far > 8 ? gz : damp(e.pos.z, gz, 16, step) + p.vel.z * step * 0.5;
      e.vel.x = p.vel.x; e.vel.y = p.vel.y; e.vel.z = p.vel.z;
      e.yaw = p.yaw;
      e.onGround = false;
      e.target = null;
      this.lean(e, step, p.gliding ? -p.pitch * 0.5 : 0);
      x.fly = damp(x.fly, 1, 8, step);
      h.animateMob(e, dt, p);
      h.placeMob(e, dt);
      return;
    }
    x.fly = damp(x.fly, 0, 3, step);
    h.retargetPet(e);
    const t = e.sitting ? null : e.target;
    let gx = e.pos.x, gy = e.pos.y, gz = e.pos.z, top = 5;
    if (e.sitting) {
      // floats a hand's breadth off the ground
      let y = Math.floor(e.pos.y);
      for (let i = 0; i < 12 && !isSolid(h.world.getBlock(Math.floor(gx), y - 1, Math.floor(gz))) && !isLiquid(h.world.getBlock(Math.floor(gx), y - 1, Math.floor(gz))); i++) y--;
      gy = y + 0.35 + sin(e.age * 1.4) * 0.06;
      top = 2;
    } else if (t) {
      gx = t.pos.x; gy = t.pos.y + t.box.h * 0.5; gz = t.pos.z;
      top = 9;
      const d = hypot(gx - e.pos.x, gz - e.pos.z), reach = 0.9 + body.w / 2 + t.box.w / 2;
      if (e.attackCooldown <= 0 && d < reach && Math.abs(gy - e.pos.y) < 1.6) {
        e.attackCooldown = 1;
        e.swingT = 0.3;
        h.hurt(t, petHit(e.pet?.lvl ?? 1), gx - e.pos.x, gz - e.pos.z, e);
        e.vel.y = 5; // and up again for the next pass
      }
      if (e.attackCooldown > 0.35) { gy += 2.2; gx += sin(e.age * 2) * 2; gz += cos(e.age * 2) * 2; }
    } else {
      // at your shoulder, drifting about its place
      const side = p.yaw + 2.2, out = 1.3 + body.w * 0.7;
      gx = p.pos.x - sin(side) * out + sin(e.age * 0.7) * 0.3;
      gz = p.pos.z - cos(side) * out + cos(e.age * 0.9) * 0.3;
      gy = p.pos.y + 1.45 + sin(e.age * 1.3) * 0.16;
    }
    const dx = gx - e.pos.x, dy = gy - e.pos.y, dz = gz - e.pos.z, d = hypot(dx, dy, dz) || 1;
    if (!e.sitting && !t && d > 16) {
      const at = this.room();
      if (at) { e.pos.x = at.x; e.pos.y = at.y; e.pos.z = at.z; e.vel.x = e.vel.y = e.vel.z = 0; }
    } else {
      const v = min(d > 6 ? 12 : top, d * 2.6);
      e.vel.x = damp(e.vel.x, dx / d * v, 4.5, step);
      e.vel.y = damp(e.vel.y, dy / d * v, 4.5, step);
      e.vel.z = damp(e.vel.z, dz / d * v, 4.5, step);
      const r = moveEntity(h.world, e.pos, e.vel, step, e.box);
      if ((r.hitX || r.hitZ) && !e.sitting) e.vel.y = max(e.vel.y, 3); // over the wall in its way
      e.onGround = false;
    }
    const hs = hypot(e.vel.x, e.vel.z);
    if (hs > 0.7) e.yaw = atan2(-e.vel.x, -e.vel.z);
    else if (!e.sitting) e.yaw = t ? atan2(-dx, -dz) : p.yaw;
    this.lean(e, step, max(-0.5, min(0.5, e.vel.y * 0.08)) * min(1, hs));
    h.animateMob(e, dt, p);
    h.placeMob(e, dt);
  }

  /** Bank into turns, tip with the climb. */
  private lean(e: Entity, dt: number, pitch: number): void {
    let d = e.yaw - e.visYaw;
    d = atan2(sin(d), cos(d));
    e.mx.roll = damp(e.mx.roll, max(-0.5, min(0.5, d * 0.7)), 5, dt);
    e.mx.pitch = damp(e.mx.pitch, pitch, 5, dt);
  }

  /** Carry its rider: forward is where they look, up and down included. */
  ride(e: Entity, dt: number, fwd: number, strafe: number, yaw: number, jump: boolean): boolean {
    const h = this.h, p = h.player!, step = min(dt, 0.1), w = h.world;
    const under = w.getBlock(Math.floor(e.pos.x), Math.floor(e.pos.y - 0.12), Math.floor(e.pos.z));
    const afloat = isLiquid(under) || isLiquid(w.getBlock(Math.floor(e.pos.x), Math.floor(e.pos.y + 0.1), Math.floor(e.pos.z)));
    const down = e.onGround || afloat;
    if (down) {
      if (this.air < RIDE_AIR - 1) { h.audio.play('orbRelease', 0.35); h.orbBurst(e.pos.x, e.pos.y + 0.3, e.pos.z, 0xffc76a, 8); }
      this.air = RIDE_AIR;
      this.tired = false;
    } else this.air = max(0, this.air - step);
    const spent = this.air <= 0;
    if (spent && !this.tired) { this.tired = true; h.onToast?.(m('It is out of breath and comes down to land.')); }

    const cp = cos(p.pitch), sp = down ? RIDE * 0.7 : spent ? RIDE * 0.5 : RIDE;
    const s = sin(yaw), c = cos(yaw);
    let vx = (-s * fwd * (down ? 1 : cp) + c * strafe * 0.6) * sp, vz = (-c * fwd * (down ? 1 : cp) - s * strafe * 0.6) * sp;
    const l = hypot(vx, vz);
    if (l > sp) { vx *= sp / l; vz *= sp / l; }
    let vy = fwd * sin(p.pitch) * sp;
    if (down) vy = max(vy > 1.5 ? vy : -0.5, afloat ? 0.4 : -0.5); // skims along until you look up or press jump
    else if (!fwd && !strafe) vy = -0.35;
    if (jump) vy = CLIMB;
    if (spent) vy = -3;
    if (e.pos.y > 156) vy = min(vy, 0);
    const g = down ? 6 : 2.8;
    e.vel.x = damp(e.vel.x, vx, g, step);
    e.vel.z = damp(e.vel.z, vz, g, step);
    e.vel.y = damp(e.vel.y, vy, jump && down ? 9 : 3.4, step);
    const r = moveEntity(w, e.pos, e.vel, step, e.box);
    e.onGround = r.onGround;
    if ((r.hitX || r.hitZ) && down && !spent) e.vel.y = max(e.vel.y, 6); // up a step
    e.yaw = yaw;
    let turn = yaw - this.wasYaw;
    turn = atan2(sin(turn), cos(turn));
    this.wasYaw = yaw;
    e.mx.roll = damp(e.mx.roll, max(-0.45, min(0.45, turn / max(step, 0.004) * 0.16 - strafe * 0.18)), 5, step);
    e.mx.pitch = damp(e.mx.pitch, down ? 0 : max(-0.5, min(0.5, e.vel.y * 0.05)), 4, step);
    e.mx.fly = damp(e.mx.fly, min(1, hypot(e.vel.x, e.vel.z) / 6), 4, step);
    h.tintMob(e);
    h.animateMob(e, dt, p);
    e.visYaw = yaw; // the rider's view steers: no lag
    h.placeMob(e, dt);
    e.mesh.position.x -= s * 0.55; // drawn a little ahead, so that the rider sees its head and wings
    e.mesh.position.z -= c * 0.55;
    return false;
  }
}
