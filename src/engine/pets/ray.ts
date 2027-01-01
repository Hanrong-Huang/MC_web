// The rays among the pets: how they float along, spread themselves over a
// falling player, glide, and (grown up) carry one.

import { isLiquid } from '../Blocks';
import { moveEntity } from '../Physics';
import type { Entity } from '../EntityManager';
import { m } from '../../i18n';
import { damp } from '../ease';
import { RIDE_AIR } from './data';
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
    const h = this.h, p = h.player!, x = e.mx;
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
      h.tintMob(e);
      this.pets.move.lean(e, step, p.gliding ? -p.pitch * 0.5 : 0);
      x.fly = damp(x.fly, 1, 8, step);
      h.animateMob(e, dt, p);
      h.placeMob(e, dt);
      return;
    }
    this.pets.move.fly(e, dt);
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
