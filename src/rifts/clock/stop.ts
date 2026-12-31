// The clocktower's power let off all at once: time stands still, for three
// seconds, and only you are not in it. Wheels, arrows, weights and people stay
// where they are. What you strike meanwhile feels it when time goes on, all of
// it in one moment.

import { clamp01, easeOut } from '../../engine/ease';
import { P, particles } from '../../engine/gfx/Particles';
import { m } from '../../i18n';
import type { Actor } from '../run/Actors';
import type { Feat } from '../run/Great';
import type { Run } from '../run/Run';
import { T, type Draw } from './draw';
import { TOP } from './plan';

/** seconds it lasts, and how it goes on again */
export const STILL = 3, GOES = 0.3;
/** of what a blow took, this much more comes when time goes on */
const LATE = 0.6;

export class Stop implements Feat {
  readonly what = m('time stands still for three seconds, and only you move');
  readonly glyph = 'great-clock';
  private t = 0;
  private ticks = 0;
  private owed = new Map<Actor, number>();
  /** 0 .. 1: how still it is (the light, the sound) */
  k = 0;
  constructor(private run: Run) {}
  get pace(): number { return this.t < STILL ? 0 : 1; }
  get left(): number { return clamp01(1 - this.t / STILL); }

  start(): void {
    this.t = this.ticks = 0; this.owed.clear();
    const run = this.run, p = run.player;
    run.sfx('hour', { pitch: -9 }); run.sfx('gate', { pitch: -7, vol: 0.8 });
    run.shake(0.25, 0.12); run.punch(0, -7);
    // the dust in the air stops with it
    for (let i = 0, n = particles.amount(30); i < n; i++) { const u = Math.random() * 6.28, r = 1.5 + Math.random() * 6; particles.add({ kind: P.PIXEL, x: p.pos.x + Math.cos(u) * r, y: p.pos.y + Math.random() * 4, z: p.pos.z + Math.sin(u) * r, vx: 0, vy: 0, vz: 0, life: STILL + Math.random() * 0.3, size: 0.06, r: 0.75, g: 0.6, b: 0.35, a: 0.8, inT: 0.1, outT: 0.2 }); }
  }
  /** A blow landed on somebody who stands still. */
  landed(a: Actor, dmg: number): void { if (this.t < STILL) this.owed.set(a, (this.owed.get(a) ?? 0) + dmg); }

  update(dt: number): boolean {
    const was = this.t; this.t += dt;
    this.k = this.t < STILL ? easeOut(clamp01(this.t / 0.18)) : 1 - clamp01((this.t - STILL) / GOES);
    if (this.t < STILL && Math.floor(this.t) > this.ticks) { this.ticks++; this.run.sfx('count', { pitch: this.ticks, vol: 0.8 }); }
    if (was < STILL && this.t >= STILL) this.goes();
    return this.t < STILL + GOES;
  }
  private goes(): void {
    const run = this.run, p = run.player;
    run.sfx('turnOn'); run.sfx('hour', { pitch: -2 });
    let n = 0;
    for (const [a, dmg] of this.owed) {
      if (a.dead) { n++; continue; }
      const v = Math.hypot(a.vel.x, a.vel.z), k = v > 13 ? 13 / v : 1; a.vel.x *= k; a.vel.z *= k; a.vel.y = Math.min(a.vel.y, 9);
      if (run.actors.hit(a, { dmg: Math.max(3, dmg * LATE), x: p.pos.x, z: p.pos.z, push: 6, lift: 5, heavy: true, breaks: true, from: 'world' })) { n++; run.combat.chain(); }
    }
    if (n) { run.sfx('slam', { pitch: -3 }); run.shake(0.45, 0.16 + Math.min(4, n) * 0.04); run.punch(0, 7); }
    this.owed.clear();
  }
  stop(): void { this.k = 0; this.t = STILL + GOES; this.owed.clear(); }

  /** Twelve marks round you, and a hand that puts them out. */
  draw(d: Draw, s: number, r: number, high: boolean, floor = TOP): void {
    if (this.k < 0.02) return;
    const p = this.run.player.pos, on = this.left, k = this.k;
    d.plain(); d.glowing = 0.9;
    for (let i = 0; i < 12; i++) {
      const u = (i + 0.5) / 12 * 6.2832, lit = (i + 0.5) / 12 > 1 - on, q = 2.3 * (1.25 - 0.25 * k), sn = Math.sin(u), cs = Math.cos(u), w = (i % 3 === 0 ? 0.2 : 0.13) * k, l = (i % 3 === 0 ? 0.46 : 0.3) * k;
      if (lit) d.tint(1.15, 0.82, 0.38); else d.tint(0.26, 0.2, 0.15);
      if (high) d.at(T.glow, p.x + sn * q * 1.25, floor + 0.08, p.z - cs * q * 1.25, cs, sn, w, 0.05, l); else d.box(T.glow, s + sn * q, p.y + 0.95 + cs * q, r + 0.75, w, l, 0.06, -u);
    }
    const u = (1 - on) * 6.2832, sn = Math.sin(u), cs = Math.cos(u);
    d.tint(1.1, 0.95, 0.75);
    if (high) d.at(T.glow, p.x + sn * 1.05, floor + 0.07, p.z - cs * 1.05, cs, sn, 0.09 * k, 0.05, 1.5 * k); else d.box(T.glow, s + sn * 0.95, p.y + 0.95 + cs * 0.95, r + 0.8, 0.09 * k, 1.6 * k, 0.05, -u);
    d.plain();
  }
}
