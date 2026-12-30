// The ink carp among the pets: air under water, a floor on top of it, and the
// dragon's ride along it. It leaves a little ink wherever it goes.

import { isSolid, isWet } from '../Blocks';
import type { Entity } from '../EntityManager';
import { LIT, P, particles } from '../gfx/Particles';
import { waterFX } from '../WaterFX';
import type { PetHost, Pets } from './Pets';
import { Skimmer, type Skim } from './ride';

const { random, hypot, sin, cos, floor } = Math;
/** beside you means this close */
const NEAR = 14;
const SKIM: Skim = { liquid: isWet, fast: 12.5, slide: 9, crawl: 2.2, land: 5 };

/** One bead of ink that swells, thins and is gone. */
function bead(x: number, y: number, z: number, size: number): void {
  particles.add({ kind: P.PUFF, x, y, z, vx: (random() - 0.5) * 0.3, vy: (random() - 0.6) * 0.25, vz: (random() - 0.5) * 0.3,
    life: 0.7 + random() * 0.8, size: size * 0.5, grow: size * 2.2, r: 0.02, g: 0.022, b: 0.032, a: 0.62, lit: LIT.WORLD, drag: 1.4, swirl: 0.5, inT: 0.04, outT: 0.7 });
}

export class Carp {
  readonly skim: Skimmer;
  private t = 0;
  private stepT = 0;
  /** stood on water a moment ago */
  private walked = 0;
  constructor(private h: PetHost, private pets: Pets) { this.skim = new Skimmer(h); }

  private near(form: number): Entity | null {
    const p = this.h.player, e = this.pets.along('ink_carp', 1, form);
    return p && e && !e.ridden && hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z) < NEAR && Math.abs(e.pos.y - p.pos.y) < 40 ? e : null;
  }
  /** Do you breathe under water? */
  breathes(): boolean { return this.h.player?.riding?.pet?.sp === 'ink_carp' || this.near(0) !== null; }

  /** The player has just moved from `y0`: is the water under them a floor?
   *  Then they are set on it. (Only from above; swimming up, you leap out onto it.) */
  bears(y0: number): boolean {
    const p = this.h.player!, w = this.h.world, y = p.pos.y;
    if (p.sneaking || p.flying) return false;
    const X = floor(p.pos.x), Z = floor(p.pos.z), Y = floor(y);
    if (p.vel.y > 0.01) {
      // swimming up: a leap out of it, and you stand on it
      if (p.vel.y > 2 && y - Y > 0.3 && isWet(w.getBlock(X, Y, Z)) && !isWet(w.getBlock(X, Y + 1, Z)) && !isSolid(w.getBlock(X, Y + 1, Z)) && this.near(1)) p.vel.y = Math.max(p.vel.y, 6.5);
      return false;
    }
    if (!isWet(w.getBlock(X, Y, Z)) || isWet(w.getBlock(X, Y + 1, Z)) || y0 < Y + 0.7 || isSolid(w.getBlock(X, Y + 2, Z)) || !this.near(1)) {
      // just above it, on the way down by less than a hair
      if (!(y - Y < 0.02 && isWet(w.getBlock(X, Y - 1, Z)) && !isWet(w.getBlock(X, Y, Z)) && p.vel.y <= 0 && this.near(1))) return false;
      p.pos.y = Y + 0.001;
    } else p.pos.y = Y + 1.001;
    p.vel.y = 0;
    p.clearFall();
    this.walked = 0.2;
    return true;
  }

  update(dt: number): void {
    const p = this.h.player;
    this.walked = Math.max(0, this.walked - dt);
    if (!p || this.walked <= 0) return;
    // rings and a drop of ink under every step
    const sp = hypot(p.vel.x, p.vel.z);
    if ((this.stepT -= dt * (sp > 0.6 ? 1 : 0.25)) > 0) return;
    this.stepT = 0.34;
    waterFX.ripple(p.pos.x, p.pos.y - 0.3, p.pos.z, 0.45);
    bead(p.pos.x, p.pos.y + 0.02, p.pos.z, 0.16);
  }

  drive(e: Entity, dt: number): void {
    this.pets.move.fly(e, dt, null, 1.2, 2.1);
    const sp = hypot(e.vel.x, e.vel.y, e.vel.z);
    if ((this.t += dt) < (e.variant === 2 ? 0.07 : 0.13) || sp < 0.8) return;
    this.t = 0;
    const back = e.box.w * (e.variant === 2 ? 1.9 : 0.9);
    bead(e.pos.x + sin(e.visYaw) * back, e.pos.y + e.box.h * 0.5, e.pos.z + cos(e.visYaw) * back, 0.12 + e.variant * 0.08);
  }

  ride(e: Entity, dt: number, fwd: number, strafe: number, yaw: number, jump: boolean): void {
    this.skim.ride(e, dt, fwd, strafe, yaw, jump, SKIM);
    const sp = hypot(e.vel.x, e.vel.z);
    if (sp < 2 || (this.t += dt) < 0.05) return;
    this.t = 0;
    const s = (random() < 0.5 ? -1 : 1) * 0.6, x = e.pos.x + sin(yaw) * 1.6 + cos(yaw) * s, z = e.pos.z + cos(yaw) * 1.6 - sin(yaw) * s;
    bead(x, e.pos.y + 0.15, z, 0.3);
    if (this.skim.over) { waterFX.ripple(x, e.pos.y, z, 0.7); if (random() < 0.4) waterFX.drips(x, e.pos.y + 0.2, z, 0.5, 2); }
  }
}
