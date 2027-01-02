// The city's own power let off all at once: everybody who is after you falls
// into the sky, the whole crowd together, hits the other street, hangs there for
// a breath, and comes down again where they stood. You stay where you are.

import { easeOut, clamp01 } from '../../engine/ease';
import { P, particles } from '../../engine/gfx/Particles';
import { m } from '../../i18n';
import type { Actor } from '../run/Actors';
import type { Feat } from '../run/Great';
import type { Run } from '../run/Run';
import type { Pack } from './foePack';
import { dust } from './foes';
import { HIGH, LOW } from './kit';

/** how far round you it reaches */
const REACH = 26;
/** the ground trembles, they are off, they hang there */
const TREMBLE = 0.42, HANG = 0.3, LONGEST = 1.5;
/** what the way up costs them, and the way down (the big ones more) */
const UP = 7, DOWN = 24, BIG = 46;
const TINT: [number, number, number] = [0.62, 0.95, 1.7];

type Leg = 'stand' | 'up' | 'hang' | 'down' | 'lie';
interface One { a: Actor; leg: Leg; t: number; late: number; up: 1 | -1; x: number; z: number }

export class Heave implements Feat {
  readonly what = m('everyone falls into the sky and back down');
  readonly glyph = 'great-city';
  private all: One[] = [];
  private t = 0;
  private leg: 'tremble' | 'up' | 'down' = 'tremble';
  private since = 0;
  private downs = 0;
  constructor(private run: Run, private pack: Pack, private takes: (a: Actor) => boolean, /** the ground, and the one overhead */ private streets: [number, number] = [LOW, HIGH]) {}

  /** they stand still while the ground trembles */
  get pace(): number { return this.leg === 'tremble' ? 0.25 : 1; }
  get left(): number { return clamp01(1 - this.t / 3.4); }

  start(): void {
    const run = this.run, p = run.player;
    this.all.length = 0; this.t = this.since = this.downs = 0; this.leg = 'tremble';
    for (const a of run.actors.list) if (!a.dead && this.takes(a) && Math.hypot(a.pos.x - p.pos.x, a.pos.z - p.pos.z) < REACH && (run.party?.claim(a, !a.n.hurl) ?? true)) this.all.push({ a, leg: 'stand', t: 0, late: Math.random() * 0.16, up: a.up, x: a.pos.x, z: a.pos.z });
    run.host.renderer.triggerSwing(); run.host.renderer.hand.sweep(-1, 2);
    run.sfx('flip', { pitch: -9 }); run.sfx('warnTiles', { pitch: -5, vol: 0.7 });
    run.shake(0.5, 0.1); run.level.manner.quake(p.pos.x, p.up > 0 ? p.pos.y : p.pos.y + p.box.h, p.pos.z, p.up, 5);
  }

  private go(leg: 'up' | 'down'): void {
    const run = this.run;
    this.leg = leg; this.since = 0;
    for (const o of this.all) { o.leg = leg === 'up' ? 'up' : 'hang'; o.t = -o.late; }
    run.sfx(leg === 'up' ? 'flip' : 'flipBack', { pitch: leg === 'up' ? -5 : -7 }); run.sfx('sweep', { pitch: -8, vol: 0.9 });
    run.punch(0, leg === 'up' ? 6 : -5);
  }

  /** The weight of this one turns round. */
  private turn(o: One): void {
    const a = o.a;
    if (a.n.tok) this.pack.free(a, 1);
    a.enter(a.kind.id === 'doors' ? 'dizzy' : 'idle'); a.heat = 0;
    this.run.level.manner.quake(a.pos.x, a.soles, a.pos.z, a.up, 1.1);
    a.turn(); a.vel.x = a.vel.z = 0; a.vel.y = 3 * -a.up; (a as { floor: number }).floor = a.up > 0 ? this.streets[0] : this.streets[1];
    a.n.hurl = 1; a.dye = TINT;
    for (let i = 0, n = particles.amount(6); i < n; i++) { const u = i / n * 6.28; particles.add({ kind: P.PIXEL, x: a.pos.x + Math.cos(u) * 0.6, y: a.soles, z: a.pos.z + Math.sin(u) * 0.6, vx: 0, vy: -a.up * (3 + Math.random() * 5), vz: 0, life: 0.6, size: 0.1, grow: 0.03, r: 0.32, g: 0.3, b: 0.3, drag: 0.6 }); }
  }

  private crash(o: One, last: boolean): void {
    const a = o.a, run = this.run, big = a.kind.box.w > 1.6, x = a.pos.x, z = a.pos.z;
    a.vel.x = a.vel.z = 0; a.stun = 1;
    if (last) { a.n.hurl = 0; a.dye = null; this.downs++; }
    if (last || big) run.level.manner.quake(x, a.soles, z, a.up, (last ? 5 : 3) * 0.55); dust(x, a.soles, z, a.up, big ? 18 : last ? 11 : 6, last ? 5 : 3);
    // (what they knock loose over there comes down on your street before they do)
    if (!last) for (let i = 0, n = particles.amount(big ? 34 : 20); i < n; i++) { const u = Math.random() * 6.28, r = 0.4 + Math.sqrt(Math.random()) * 3.4, c = 0.2 + Math.random() * 0.2; particles.add({ kind: P.PIXEL, x: x + Math.cos(u) * r, y: a.soles + a.up * 0.3, z: z + Math.sin(u) * r, vx: 0, vy: a.up * (13 + Math.random() * 9), vz: 0, life: 1.1 + Math.random() * 0.5, size: 0.07 + Math.random() * 0.14, grow: 0, r: c * 1.05, g: c, b: c, drag: 0 }); }
    // (one after another they come down: the first ones are heard, the rest is weight)
    if (!last || this.downs < 5) run.sfx(last ? 'slam' : 'impact', { x, y: a.soles, z, pitch: last ? -4 - this.downs : 2, vol: last ? 1 : 0.4 });
    run.shake(last ? 0.4 : 0.2, last ? 0.26 : 0.07);
    run.actors.hit(a, { dmg: last ? (big ? BIG : DOWN) : UP, x: x + 0.1, z, push: 0, lift: last ? 5 : 0, heavy: true, breaks: true, from: 'world' });
    run.combat.chain();
    if (!a.dead) a.stun = last ? 1.4 : 9;
  }

  update(dt: number): boolean {
    this.t += dt; this.since += dt;
    const run = this.run, p = run.player;
    if (this.leg === 'tremble') {
      const k = easeOut(clamp01(this.t / TREMBLE));
      for (const o of this.all) if (!o.a.dead) { o.a.stun = Math.max(o.a.stun, 0.2); o.a.dye = [1 + (TINT[0] - 1) * k, 1 + (TINT[1] - 1) * k, 1 + (TINT[2] - 1) * k]; }
      // what lies on the street begins to rise
      for (let i = 0; i < 2; i++) if (particles.room(0.6)) { const u = Math.random() * 6.28, r = 2 + Math.random() * 9; particles.add({ kind: P.PIXEL, x: p.pos.x + Math.cos(u) * r, y: (p.up > 0 ? this.streets[0] : this.streets[1]) + 0.1 * p.up, z: p.pos.z + Math.sin(u) * r, vx: 0, vy: p.up * (1 + Math.random() * 3), vz: 0, life: 0.9, size: 0.09, grow: 0.02, r: 0.3, g: 0.28, b: 0.28, drag: 0.2 }); }
      if (this.t < TREMBLE) return true;
      run.level.boss?.jar?.(0.22);
      this.go('up');
    }
    let open = 0;
    for (const o of this.all) {
      const a = o.a, was = o.t;
      if (a.dead) continue;
      o.t += dt; if (o.leg !== 'lie') a.stun = Math.max(a.stun, 0.3);
      if (o.leg === 'up' || o.leg === 'down') {
        if (was <= 0 && o.t > 0) this.turn(o);
        else if (o.t > 0.2 && (a.onGround || o.t > LONGEST)) { this.crash(o, o.leg === 'down'); o.leg = o.leg === 'up' ? 'hang' : 'lie'; o.t = 0; }
        if (o.leg !== 'lie') open++;
      } else if (o.leg === 'hang') { if (this.leg === 'down') { o.leg = 'down'; o.t = -o.late; } open++; }
    }
    if (this.leg === 'up' && (this.all.every((o) => o.a.dead || o.leg === 'hang') ? this.since > HANG + 0.9 : this.since > LONGEST + HANG)) this.go('down');
    return open > 0 || this.t < 0.9;
  }

  /** Whoever is still up there is let down gently. */
  stop(): void { for (const o of this.all) { const a = o.a; if (a.dead) continue; if (a.n.hurl) { a.n.hurl = 0; if (a.up !== o.up) { a.turn(); (a as { floor: number }).floor = a.up > 0 ? this.streets[0] : this.streets[1]; } } a.dye = null; a.stun = Math.min(a.stun, 1.4); } this.all.length = 0; }
}
