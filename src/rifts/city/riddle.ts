// The scales in the streets between two fights: a curtain of light hangs across
// both cities until something heavy lies on every scale. You are too light, and
// the loads stand where they are no use. (What to do with them: pull.ts.)

import { B } from '../../engine/Blocks';
import { LIT, P, particles } from '../../engine/gfx/Particles';
import type { Actor } from '../run/Actors';
import type { Run } from '../run/Run';
import { Curtain } from './foeLights';
import { HIGH, LOW } from './kit';
import { dust } from './foes';
import { load, loose } from './pull';

/** a place on a street: x, z, and which of the two */
export type At = [number, number, 1 | -1];
export interface RiddlePlan { id: string; /** the curtain */ z: number; x: number; w: number; /** you are in it from here */ from: number; scales: At[]; loads: At[]; /** loads it takes on one scale */ need?: number; /** not before this fight is won */ after?: number }

/** half a scale, for one load and for two */
const half = (need?: number): number => ((need ?? 1) > 1 ? 2 : 1);

export class Riddle {
  done = false;
  /** seconds somebody has been looking at it */
  t = 0;
  private wall: Curtain;
  private lit: boolean[];
  private own: Actor[] = [];
  constructor(readonly plan: RiddlePlan, private run: Run) {
    this.wall = new Curtain(run.scene, plan.x, (LOW + HIGH) / 2, plan.z, plan.w, HIGH - LOW);
    this.lit = plan.scales.map(() => false);
  }
  private floor(up: number): number { return up > 0 ? LOW - 1 : HIGH; }
  /** Set up: the loads where they belong, the scales dark. */
  begin(done: boolean): void {
    if (this.set && done === this.done) return; // (a part begins, or you came back: what you moved stays moved)
    for (const a of this.own) { a.dead = true; a.gone = 1; }
    this.own.length = 0; this.done = done; this.t = 0; this.wall.shut = !done;
    this.set = false; this.lit.fill(done);
  }
  private set = false;
  /** (only once its streets are there: far away there is nothing to lie on yet) */
  private lay(): void {
    const done = this.done, w = this.run.world;
    if (this.set || Math.abs(this.run.player.pos.z - this.plan.z) > 70) return;
    if (![...this.plan.scales, ...this.plan.loads].every(([x, z, up]) => w.isSolidAt(Math.floor(x), this.floor(up), Math.floor(z)))) return;
    this.set = true;
    const H = half(this.plan.need);
    this.plan.scales.forEach(([x, z, up]) => { for (let dx = -H; dx <= H; dx++) for (let dz = -H; dz <= H; dz++) this.run.world.setBlock(Math.floor(x) + dx, this.floor(up), Math.floor(z) + dz, dx || dz ? B.GOLD_BLOCK : done ? B.REDSTONE_LAMP_LIT : B.REDSTONE_LAMP); });
    if (!done) for (const q of this.plan.loads) this.own.push(this.bring(q));
  }
  private bring([x, z, up]: At): Actor { return (this.run.actors.add(load, x, up > 0 ? LOW : HIGH, z, up, (x + z) % 0.7)); }
  get near(): boolean { const z = this.run.player.pos.z; return !this.done && z < this.plan.from && z > this.plan.z - 2; }
  /** how many scales hold what they need */
  get held(): number { return this.lit.filter(Boolean).length; }

  update(dt: number, open: boolean): void {
    const run = this.run, p = run.player, q = this.plan;
    this.lay();
    this.wall.update(dt, p.pos.x, p.pos.y, p.pos.z);
    if (this.done) return;
    if (p.pos.z < q.z + 0.45 && p.pos.z > q.z - 3) { p.pos.z = q.z + 0.45; p.vel.z = Math.max(0, p.vel.z); }
    if (!this.near) return;
    if (open) this.t += dt;
    // (one that went over the edge, or lies on a roof, or has lain about in some corner for long, is back where it was)
    this.own.forEach((a, i) => {
      const [x, z, up] = q.loads[i];
      if (a.pos.z < q.z + 1.1 && !a.dead) { a.pos.z = q.z + 1.1; a.vel.z = Math.max(0, a.vel.z); }
      const n = a.n, moved = Math.hypot(a.pos.x - (n.lx ?? x), a.pos.z - (n.lz ?? z)) + (a.up === (n.lu ?? up) ? 0 : 9);
      if (moved > 0.4) { n.lx = a.pos.x; n.lz = a.pos.z; n.lu = a.up; n.idle = 0; } else n.idle = (n.idle ?? 0) + dt;
      const off = a.onGround && Math.abs(a.soles - (a.up > 0 ? LOW : HIGH)) > 1.3, away = Math.hypot(a.pos.x - x, a.pos.z - z) > 2 || a.up !== up, on = q.scales.some((s) => s[2] === a.up && Math.abs(s[0] - a.pos.x) < half(q.need) + 0.6 && Math.abs(s[1] - a.pos.z) < half(q.need) + 0.6);
      if ((a.dead && a.gone > 0.8) || !run.actors.list.includes(a) || (away && !on && n.idle > (off ? 4 : 40))) { if (!a.dead) { a.dead = true; dust(a.pos.x, a.soles, a.pos.z, a.up, 10, 4); } this.own[i] = this.bring(q.loads[i]); dust(x, up > 0 ? LOW : HIGH, z, up, 12, 4); }
    });
    const HOLD = half(q.need) + 0.5;
    q.scales.forEach(([x, z, up], i) => {
      let n = 0;
      for (const a of run.actors.list) if (!a.dead && loose(a) && a.up === up && a.onGround && !a.n.over && Math.abs(a.pos.x - x) < HOLD && Math.abs(a.pos.z - z) < HOLD) n++;
      const on = n >= (q.need ?? 1);
      if (on === this.lit[i]) return;
      this.lit[i] = on;
      run.world.setBlock(Math.floor(x), this.floor(up), Math.floor(z), on ? B.REDSTONE_LAMP_LIT : B.REDSTONE_LAMP);
      run.sfx(on ? 'camp' : 'flipDud', { x, y: this.floor(up), z, vol: on ? 0.6 : 1 });
      if (on) for (let k = 0, c = particles.amount(18); k < c; k++) { const u = k / c * 6.28; particles.add({ kind: P.DOT, x: x + Math.cos(u) * 1.5, y: (up > 0 ? LOW : HIGH) + 0.1 * up, z: z + Math.sin(u) * 1.5, vx: 0, vy: 3 * up, vz: 0, life: 0.6, size: 0.26, grow: 0.02, r: 1, g: 0.72, b: 0.3, add: true, lit: LIT.SELF, outT: 0.4 }); }
    });
    if (open && this.lit.every(Boolean)) { this.done = true; this.wall.shut = false; run.sfx('gate'); run.sfx('title', { vol: 0.5 }); run.shake(0.25, 0.1); }
  }
  dispose(): void { this.wall.dispose(this.run.scene); }
}
