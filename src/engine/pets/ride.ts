// Riding something that belongs on the water or the lava: fast along the
// surface, a while more over land on the way it still has, then at a crawl.
// The old whale also goes under.

import { isSolid } from '../Blocks';
import { moveEntity } from '../Physics';
import type { Entity } from '../EntityManager';
import { damp } from '../ease';
import type { PetHost } from './Pets';

const { sin, cos, min, max, hypot, atan2, floor } = Math;

export interface Skim {
  liquid: (id: number) => boolean;
  /** over its own element, sliding on land, and once that is used up */
  fast: number; slide: number; crawl: number;
  /** seconds it slides */
  land: number;
  /** seconds it can stay under, for one that dives */
  dive?: number;
}

export class Skimmer {
  /** 0..1 of the slide or the dive that is left */
  left = 1;
  /** over its element now, and under it */
  over = false; under = false;
  private wasYaw = 0;
  constructor(private h: PetHost) {}

  /** Top of the liquid about a height, or NaN. */
  surface(s: Skim, x: number, y: number, z: number): number {
    const w = this.h.world, X = floor(x), Z = floor(z);
    for (let q = floor(y + 1.2); q >= floor(y - 1.6); q--) {
      const id = w.getBlock(X, q, Z);
      if (s.liquid(id)) { let k = q; while (k < q + 24 && s.liquid(w.getBlock(X, k + 1, Z))) k++; return k + 0.87; }
      if (isSolid(id)) return NaN;
    }
    return NaN;
  }

  ride(e: Entity, dt: number, fwd: number, strafe: number, yaw: number, jump: boolean, s: Skim): void {
    const h = this.h, w = h.world, p = h.player!, step = min(dt, 0.1), q = e.pos;
    const top = this.surface(s, q.x, q.y, q.z), over = !Number.isNaN(top);
    this.over = over;
    const deep = over && s.dive !== undefined && q.y < top - 0.7;
    this.under = deep;
    const diving = over && s.dive !== undefined && this.left > 0 && (deep || (fwd > 0 && p.pitch < -0.3));
    if (deep) this.left = max(0, this.left - step / s.dive!);
    else if (over) this.left = s.dive !== undefined ? min(1, this.left + step / 4) : 1;
    else if (fwd || strafe) this.left = max(0, this.left - step / s.land);
    const sp = (deep ? s.fast * 0.7 : over ? s.fast : this.left > 0 ? s.slide * (0.35 + 0.65 * min(1, this.left * 3)) : s.crawl) * (fwd < 0 ? 0.5 : 1);
    const n = sin(yaw), c = cos(yaw), cp = diving ? max(0.25, cos(p.pitch)) : 1;
    let vx = (-n * fwd * cp + c * strafe * 0.6) * sp, vz = (-c * fwd * cp - n * strafe * 0.6) * sp, vy: number;
    const l = hypot(vx, vz);
    if (l > sp) { vx *= sp / l; vz *= sp / l; }
    if (diving) {
      vy = jump ? 4.5 : fwd * sin(p.pitch) * sp;
      if (q.y > top - 0.15 && vy > 0) vy = 0;
    } else if (over) vy = max(-6, min(6, (top + 0.12 + sin(e.age * 1.7) * 0.05 - q.y) * 7));
    else {
      // a hand above the ground, up over whatever comes next
      let g = q.y - 6;
      for (const a of [0, e.box.w / 2 + 0.7]) {
        const X = floor(q.x - n * a * Math.sign(fwd || 1)), Z = floor(q.z - c * a * Math.sign(fwd || 1));
        for (let y = floor(q.y + 1.2); y > q.y - 5; y--) if (isSolid(w.getBlock(X, y, Z))) { g = max(g, y + 1); break; }
      }
      vy = max(-7, min(6, (g + 0.3 + sin(e.age * 1.7) * 0.04 - q.y) * 6));
    }
    if (jump && !diving && q.y < (over ? top + 0.5 : Infinity) && e.vel.y < 2 && (over || this.left > 0) && e.mx.cool <= 0) { e.vel.y = 8.5; e.mx.cool = 1.1; }
    e.mx.cool = max(0, e.mx.cool - step);
    const k = over ? 3.4 : this.left > 0 ? 2.2 : 6;
    e.vel.x = damp(e.vel.x, vx, k, step);
    e.vel.z = damp(e.vel.z, vz, k, step);
    e.vel.y = e.mx.cool > 0.5 ? e.vel.y - 17 * step : damp(e.vel.y, vy, 7, step); // (a leap falls like anything else)
    const r = moveEntity(w, q, e.vel, step, e.box);
    if ((r.hitX || r.hitZ) && (fwd || strafe) && !deep) e.vel.y = max(e.vel.y, 6);
    e.onGround = r.onGround || (!over && e.vel.y > -3);
    e.yaw = yaw;
    let turn = yaw - this.wasYaw;
    turn = atan2(sin(turn), cos(turn));
    this.wasYaw = yaw;
    e.mx.roll = damp(e.mx.roll, max(-0.35, min(0.35, turn / max(step, 0.004) * 0.13 - strafe * 0.15)), 5, step);
    e.mx.pitch = damp(e.mx.pitch, max(-0.45, min(0.4, e.vel.y * 0.05)), 5, step);
    e.mx.fly = damp(e.mx.fly, min(1, hypot(e.vel.x, e.vel.z) / 6), 4, step);
    h.tintMob(e);
    h.animateMob(e, dt, p);
    e.visYaw = yaw; // the rider's view steers: no lag
    h.placeMob(e, dt);
  }
}
