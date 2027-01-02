// The scales in the streets between two fights: a curtain of light hangs across
// both cities until something heavy lies on every scale. You are too light, and
// the loads stand where they are no use. (What to do with them: pull.ts.)

import { B } from '../../engine/Blocks';
import { LIT, P, particles } from '../../engine/gfx/Particles';
import type { Actor } from '../run/Actors';
import { m } from '../../i18n';
import type { Run } from '../run/Run';
import { Curtain } from './foeLights';
import { HIGH, LOW } from './kit';
import { dust } from './foes';
import { load, loose } from './pull';
import type { At, RiddlePlan } from './scales';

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
  private set = false; private drip = 0;
  /** (only once its streets are there: far away there is nothing to lie on yet) */
  private lay(): void {
    const done = this.done, w = this.run.world;
    if (this.set || Math.abs(this.run.player.pos.z - this.plan.z) > 70) return;
    if (![...this.plan.scales, ...this.plan.loads].every(([x, z, up]) => w.isSolidAt(Math.floor(x), this.floor(up), Math.floor(z)))) return;
    this.set = true;
    const H = half(this.plan.need);
    this.plan.scales.forEach(([x, z, up]) => { for (let dx = -H; dx <= H; dx++) for (let dz = -H; dz <= H; dz++) this.run.world.setBlock(Math.floor(x) + dx, this.floor(up), Math.floor(z) + dz, dx || dz ? B.GOLD_BLOCK : done ? B.REDSTONE_LAMP_LIT : B.REDSTONE_LAMP); });
    if (!done) this.own = this.plan.loads.map((q, i) => this.bring(q, i));
  }
  private bring([x, z, up]: At, i: number): Actor {
    const party = this.run.party, id = `r${this.plan.id}${i}g${party?.gen ?? 0}`;
    if (party?.has(id)) return this.run.actors.list.find((a) => a.net?.id === id)!; // (a friend has moved it already)
    const a = this.run.actors.add(load, x, up > 0 ? LOW : HIGH, z, up, (x + z) % 0.7);
    party?.add(a, 0, id);
    return a;
  }
  /** Solved by a friend. */
  solve(): void { if (this.done) return; this.done = true; this.wall.shut = false; this.run.sfx('gate'); }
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
    if (run.party && this.set && this.own.some((a) => a.dead || !run.actors.list.includes(a))) this.own = q.loads.map((l, i) => this.bring(l, i));
    // (one that went over the edge, or lies on a roof, or has lain about in some corner for long, is back where it was)
    this.own.forEach((a, i) => {
      const [x, z, up] = q.loads[i];
      if (run.party) { // (it stays the same one for everybody: back to its place, and only whoever has it sees to that)
        if (a.dead || !run.party.owns(a)) return;
        if (a.pos.z < q.z + 1.1) { a.pos.z = q.z + 1.1; a.vel.z = Math.max(0, a.vel.z); }
        const far = Math.hypot(a.pos.x - x, a.pos.z - z) > 2 || a.up !== up, n = a.n, moved = Math.hypot(a.pos.x - (n.lx ?? x), a.pos.z - (n.lz ?? z)) > 0.4;
        if (moved) { n.lx = a.pos.x; n.lz = a.pos.z; n.idle = 0; } else n.idle = (n.idle ?? 0) + dt;
        const lies = q.scales.some((s) => s[2] === a.up && Math.abs(s[0] - a.pos.x) < half(q.need) + 0.6 && Math.abs(s[1] - a.pos.z) < half(q.need) + 0.6), off = a.onGround && Math.abs(a.soles - (a.up > 0 ? LOW : HIGH)) > 1.3;
        if ((a.floor - a.soles) * a.up > 8 || (far && !lies && n.idle > (off ? 4 : 40))) { dust(a.pos.x, a.soles, a.pos.z, a.up, 10, 4); a.up = up; (a as { floor: number }).floor = up > 0 ? LOW : HIGH; a.blink(x, up > 0 ? LOW : HIGH - a.kind.box.h, z); n.idle = n.over = 0; n.lx = x; n.lz = z; }
        return;
      }
      if (a.pos.z < q.z + 1.1 && !a.dead) { a.pos.z = q.z + 1.1; a.vel.z = Math.max(0, a.vel.z); }
      const n = a.n, moved = Math.hypot(a.pos.x - (n.lx ?? x), a.pos.z - (n.lz ?? z)) + (a.up === (n.lu ?? up) ? 0 : 9);
      if (moved > 0.4) { n.lx = a.pos.x; n.lz = a.pos.z; n.lu = a.up; n.idle = 0; } else n.idle = (n.idle ?? 0) + dt;
      const off = a.onGround && Math.abs(a.soles - (a.up > 0 ? LOW : HIGH)) > 1.3, away = Math.hypot(a.pos.x - x, a.pos.z - z) > 2 || a.up !== up, on = q.scales.some((s) => s[2] === a.up && Math.abs(s[0] - a.pos.x) < half(q.need) + 0.6 && Math.abs(s[1] - a.pos.z) < half(q.need) + 0.6);
      if ((a.dead && a.gone > 0.8) || !run.actors.list.includes(a) || (away && !on && n.idle > (off ? 4 : 40))) { if (!a.dead) { a.dead = true; dust(a.pos.x, a.soles, a.pos.z, a.up, 10, 4); } this.own[i] = this.bring(q.loads[i], i); if (open && n.lx !== undefined && Math.hypot(a.pos.x - p.pos.x, a.pos.z - p.pos.z) < 22) run.ui.say(m('The stone\'s gone back to where it was'), 2.6); dust(x, up > 0 ? LOW : HIGH, z, up, 12, 4); }
    });
    const HOLD = half(q.need) + 0.5;
    // light trickles from a dark scale to the street over against it: from there it falls right
    if (open && (this.drip -= dt) <= 0) {
      this.drip = 0.09;
      q.scales.forEach(([x, z, up], i) => {
        if (this.lit[i] || !particles.room(0.7)) return;
        const W = half(q.need) + 0.5, gold = { kind: P.PIXEL, r: 0.95, g: 0.58, b: 0.18, lit: LIT.SELF, vx: 0, vz: 0 };
        for (let k = 0; k < 2; k++) particles.add({ ...gold, x: x + (Math.random() * 2 - 1) * W, y: up > 0 ? LOW + 0.3 : HIGH - 0.3, z: z + (Math.random() * 2 - 1) * W, vy: (HIGH - LOW - 0.6) / 1.9 * up, life: 1.9, size: 0.09, grow: 0.03, a: 0.9, inT: 0.1, outT: 0.15 });
        // (and there it draws the scale's outline on the ground)
        for (let k = 0; k < 7; k++) { const u = (Math.random() * 2 - 1) * W, s = Math.random() < 0.5 ? -W : W, t = Math.random() < 0.5; particles.add({ ...gold, x: x + (t ? u : s), y: up > 0 ? HIGH - 0.08 : LOW + 0.08, z: z + (t ? s : u), vy: 0.25 * -up, life: 0.8, size: 0.1, grow: 0.03, a: 1, inT: 0.1, outT: 0.4 }); }
      });
    }
    q.scales.forEach(([x, z, up], i) => {
      let n = 0;
      for (const a of run.actors.list) if (!a.dead && loose(a) && a.up === up && a.onGround && !a.n.over && Math.abs(a.pos.x - x) < HOLD && Math.abs(a.pos.z - z) < HOLD) n++;
      const on = n >= (q.need ?? 1);
      if (on === this.lit[i]) return;
      this.lit[i] = on;
      run.world.setBlock(Math.floor(x), this.floor(up), Math.floor(z), on ? B.REDSTONE_LAMP_LIT : B.REDSTONE_LAMP);
      run.sfx(on ? 'camp' : 'flipDud', { x, y: this.floor(up), z, vol: on ? 0.6 : 1 });
      if (on) for (let k = 0, c = particles.amount(18); k < c; k++) { const u = k / c * 6.28; particles.add({ kind: P.PIXEL, x: x + Math.cos(u) * 1.5, y: (up > 0 ? LOW : HIGH) + 0.1 * up, z: z + Math.sin(u) * 1.5, vx: 0, vy: 3 * up, vz: 0, life: 0.6, size: 0.104, grow: 0.02, r: 0.9, g: 0.648, b: 0.24, lit: LIT.SELF, outT: 0.4 }); }
    });
    if (open && this.lit.every(Boolean)) { run.party?.level('rid', q.id); this.done = true; this.wall.shut = false; run.sfx('gate'); run.sfx('title', { vol: 0.5 }); run.shake(0.25, 0.1); }
  }
  dispose(): void { this.wall.dispose(this.run.scene); }
}
