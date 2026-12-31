// What the smallest block does. It is a step for you: up against a wall too
// high to jump it slips under your feet, once a leap. As three it goes before
// you over a gap, a bridge three blocks long. Grown, it carries you and leaps
// three blocks high. Nothing is built or changed in the world for any of it.

import { isLiquid, isSolid } from '../Blocks';
import type { Entity } from '../EntityManager';
import { damp } from '../ease';
import { P, particles } from '../gfx/Particles';
import type { PetHost, Pets } from './Pets';

const { hypot, sin, cos, floor } = Math;
/** beside you means this close */
const NEAR = 14;
/** how far a bridge reaches, how long it holds, and how deep it has to be below */
const LONG = 3.7, HOLD = 9, DEEP = 3;

export class Block {
  /** the bridge you are on: its height, where it began, seconds so far */
  private on: { y: number; x: number; z: number; t: number } | null = null;
  /** the last ground under you */
  private ground = { x: 0, y: -99, z: 0 };
  private used = false; private mine = false;
  /** seconds it stays under you as a step */
  private step = 0; private stepY = 0;
  private yaw = 0;
  constructor(private h: PetHost, private pets: Pets) {}

  private near(form: number): Entity | null {
    const p = this.h.player, e = this.pets.along('blocklet', 1, form);
    return p && e && !e.ridden && hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z) < NEAR && Math.abs(e.pos.y - p.pos.y) < 24 ? e : null;
  }

  /** The player is in the air: does it hold them? (Asked by Player every such frame.) */
  bears(y0: number): boolean {
    const p = this.h.player!, w = this.h.world, q = p.pos;
    if (p.sneaking || p.flying || p.gliding || p.riding) { this.on = null; return false; }
    const b = this.on;
    if (b) {
      if (p.vel.y > 0.01 || b.t > HOLD || hypot(q.x - b.x, q.z - b.z) > LONG || q.y < b.y - 0.8) { this.on = null; return false; }
      q.y = b.y; p.vel.y = 0; p.clearFall(); this.mine = true;
      return true;
    }
    const g = this.ground, X = floor(q.x), Z = floor(q.z), v = hypot(p.vel.x, p.vel.z);
    // over an edge, and nothing for some way down
    if (!this.used && p.vel.y <= 0.01 && y0 > g.y - 0.3 && q.y < g.y + 0.05 && q.y > g.y - 0.7 && v > 0.8 && hypot(q.x - g.x, q.z - g.z) < 1.6 && this.near(1)) {
      for (let d = 0; d <= DEEP; d++) { const id = w.getBlock(X, floor(g.y - 0.5) - d, Z); if (isSolid(id) || isLiquid(id)) return false; }
      this.used = true; this.yaw = Math.atan2(-p.vel.x, -p.vel.z);
      this.on = { y: g.y, x: g.x, z: g.z, t: 0 };
      q.y = g.y; p.vel.y = 0; p.clearFall(); this.mine = true;
      this.h.audio.play('pop', 0.6);
      return true;
    }
    // up against a wall that a jump doesn't clear, and the next one would
    if (!this.used && p.vel.y < 1.2 && p.vel.y > -2.5 && q.y > g.y + 0.7) {
      const x = floor(q.x - sin(p.yaw) * 0.62), z = floor(q.z - cos(p.yaw) * 0.62), y = floor(q.y + 0.05);
      if ((x !== X || z !== Z) && isSolid(w.getBlock(x, y, z)) && !isSolid(w.getBlock(x, y + 1, z)) && !isSolid(w.getBlock(x, y + 2, z)) && !isSolid(w.getBlock(X, y + 2, Z)) && this.near(0)) {
        this.used = true; this.step = 0.42; this.stepY = q.y;
        p.vel.y = 8.4; p.clearFall();
        this.h.audio.play('pop', 0.8);
        for (let i = 0; i < 8; i++) particles.add({ kind: P.PUFF, x: q.x, y: q.y, z: q.z, vx: cos(i) * 1.6, vy: -0.2, vz: sin(i) * 1.6, life: 0.4, size: 0.12, grow: 0.3, r: 0.9, g: 0.8, b: 0.6, a: 0.5, drag: 3, outT: 0.3 });
      }
    }
    return false;
  }

  update(dt: number): void {
    const p = this.h.player;
    this.step = Math.max(0, this.step - dt);
    if (this.on) this.on.t += dt;
    if (p && p.onGround && !this.mine) { this.ground.x = p.pos.x; this.ground.y = p.pos.y; this.ground.z = p.pos.z; this.used = false; this.on = null; }
    this.mine = false;
  }

  drive(e: Entity, dt: number): void {
    const h = this.h, p = h.player!, b = this.on, held = b !== null || this.step > 0;
    if (!held || this.pets.along('blocklet') !== e) { if (e.mx.act === 'step' || e.mx.act === 'bridge') e.mx.act = ''; this.pets.move.walk(e, dt); return; }
    // under your feet: as three it lies from the edge outward
    e.mx.act = b && e.variant === 1 ? 'bridge' : 'step';
    const reach = b && e.variant === 1 ? 2.05 : 0;
    e.pos.x = b && reach ? b.x - sin(this.yaw) * reach : p.pos.x; e.pos.z = b && reach ? b.z - cos(this.yaw) * reach : p.pos.z; e.pos.y = (b ? b.y : this.stepY) - 1;
    e.vel.x = e.vel.y = e.vel.z = 0; e.yaw = e.visYaw = b ? this.yaw : p.yaw; e.onGround = true; e.target = null; e.limbAmt = 0;
    h.tintMob(e); h.animateMob(e, dt, p); h.placeMob(e, dt);
  }

  /** It trots along, and leaps three blocks high. */
  ride(e: Entity, dt: number, fwd: number, strafe: number, yaw: number, jump: boolean): void {
    const h = this.h, s = sin(yaw), c = cos(yaw);
    let x = -s * fwd + c * strafe, z = -c * fwd - s * strafe;
    const l = hypot(x, z);
    if (l > 1) { x /= l; z /= l; }
    e.yaw = yaw;
    const r = h.applyGroundMove(e, dt, x, z, fwd > 0 ? 8.2 : 4.6);
    if (jump && e.onGround) { e.vel.y = 14.9; h.audio.play('jump', 0.6); } else if ((r.hitX || r.hitZ) && e.onGround && l > 0) e.vel.y = 8.9;
    e.mx.pitch = damp(e.mx.pitch, 0, 5, dt);
    h.tintMob(e); h.animateMob(e, dt, h.player!);
    e.visYaw = yaw;
    h.placeMob(e, dt);
    if (e.onGround && hypot(e.vel.x, e.vel.z) > 2 && (e.restT -= dt) <= 0) { e.restT = 0.3; h.audio.play('hoof', 0.45); }
  }
}
