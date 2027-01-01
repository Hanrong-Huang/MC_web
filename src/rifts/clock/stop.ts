// The clocktower's power let off all at once: time stands still, for a few
// seconds, and only you are not in it. Wheels, arrows, weights and people stay
// where they are. What you strike meanwhile feels it when time goes on, all of
// it in one moment.
//
// It has a beginning and an end to it. Nobody moves from the first frame on, and
// every other sound is gone at once (Desk.wind): what is left is the hand of a
// clock that runs down, each stroke later and heavier than the last, and with
// each a dial jumps farther out from you. The last one jams; then nothing; then
// the weight of it lands. At
// the end the glass strains without a sound worth the name, and then all of it
// goes at once: the clock, the blows held back, and the sound of the world.

import { Vector2 } from 'three';
import { clamp01, easeOut } from '../../engine/ease';
import { P, particles } from '../../engine/gfx/Particles';
import { m } from '../../i18n';
import type { Actor } from '../run/Actors';
import type { Feat } from '../run/Great';
import type { Run } from '../run/Run';
import { TICKS, WEIGHT } from '../audio/fx';
import { T, type Draw } from './draw';
import { Pane } from './pane';
import { TOP } from './plan';

/** seconds it lasts, and how it goes on again */
export const STILL = 3.8, GOES = 0.85;
/** seconds: the clock has run down; the glass begins to give, this long before it goes */
const DEAD = WEIGHT, BREAK = 0.3, RUN = [...TICKS, WEIGHT];
/** how far out the dial is at time `t`: a jump to every tick, and hardly a creep between them */
function ran(t: number): number {
  let n = 0; while (n < RUN.length && t >= RUN[n]) n++;
  if (!n) return 0;
  const a = (n - 1) / RUN.length, b = n / RUN.length, k = (t - RUN[n - 1]) / 0.09;
  return Math.min(1, a + (b - a) * (k < 1 ? 0.9 * easeOut(k) : 0.9 + 0.1 * Math.min(1, (k - 1) / 2)));
}
/** what is heard in the silence: when, and is it a tick or your heart */
const QUIET: [number, 'still' | 'heart'][] = [[2.5, 'heart'], [2.75, 'still'], [3.1, 'heart']];
/** of what a blow took, this much more comes when time goes on */
const LATE = 0.6;

export class Stop implements Feat {
  readonly what = m('time stops for everyone but you');
  readonly glyph = 'great-clock';
  private t = 0;
  private heard = 0;
  private did = 0;
  private tick = 0;
  private pane: Pane | null = null;
  private size = new Vector2();
  private mid = { x: 0, y: 0, z: 0 };
  private from = { x: 0, y: 0, z: 0 };
  private owed = new Map<Actor, number>();
  /** 0 .. 1: how still it is (the light, the sound) */
  k = 0;
  constructor(private run: Run) {}
  get pace(): number { return this.t < STILL ? 0 : 1; }
  get left(): number { return clamp01(1 - this.t / STILL); }

  start(): void {
    this.t = this.heard = this.did = this.tick = 0; this.owed.clear();
    const run = this.run, p = run.player;
    run.audio.wind('halt', 0.07, DEAD); run.sfx('freeze', { in: TICKS[0] }); run.punch(0, 5); // (the picture draws in with the air)
    this.from.x = p.pos.x; this.from.y = p.pos.y + p.box.h * 0.55; this.from.z = p.pos.z;
    this.pane ??= new Pane(run.scene);
    // the dust in the air stops with it
    for (let i = 0, n = particles.amount(30); i < n; i++) { const u = Math.random() * 6.28, r = 1.5 + Math.random() * 6; particles.add({ kind: P.PIXEL, x: p.pos.x + Math.cos(u) * r, y: p.pos.y + Math.random() * 4, z: p.pos.z + Math.sin(u) * r, vx: 0, vy: 0, vz: 0, life: STILL + Math.random() * 0.3, size: 0.06, r: 0.75, g: 0.6, b: 0.35, a: 0.8, inT: 0.1, outT: 0.2 }); }
  }
  /** A blow landed on somebody who stands still. */
  landed(a: Actor, dmg: number): void { if (this.t < STILL) this.owed.set(a, (this.owed.get(a) ?? 0) + dmg); }

  update(dt: number): boolean {
    const was = this.t; this.t += dt;
    const run = this.run, t = this.t;
    this.k = t < STILL ? ran(t) : 1 - clamp01((t - STILL) / 0.3);
    while (this.tick < TICKS.length && t >= TICKS[this.tick]) { const i = this.tick++; run.shake(0.12 + 0.02 * i, 0.03 + 0.018 * i); if (!i) run.punch(0, -5); }
    if (this.did < 2 && t >= DEAD) { this.did = 2; run.sfx('stopped'); run.shake(0.6, 0.24); run.punch(0, -7); }
    while (this.heard < QUIET.length && t >= QUIET[this.heard][0]) { const w = QUIET[this.heard++][1]; run.sfx(w, w === 'heart' ? { pitch: 210, vol: 2 } : { pitch: this.heard >> 1, vol: 0.8 }); }
    if (this.did < 3 && t >= STILL - BREAK) { this.did = 3; run.audio.wind('halt', 0.05, BREAK + 0.2); run.sfx('strain', { vol: 0.6 }); } // (even what you do yourself is hushed now)
    const cam = run.host.renderer.camera, p = run.player.pos, at = this.mid; at.x = p.x; at.y = p.y + 0.95; at.z = p.z;
    this.pane?.grey(cam, run.host.renderer.three.getDrawingBufferSize(this.size), t < STILL ? at : null, ran(t));
    this.pane?.set(run.host.renderer.camera, t < DEAD ? this.from : null, ran(t), clamp01((t - STILL + BREAK) / BREAK), clamp01((t - STILL) / GOES), t >= DEAD && t < DEAD + 0.5 ? 1 - (t - DEAD) / 0.5 : 0);
    if (was < STILL && this.t >= STILL) this.goes();
    return this.t < STILL + GOES;
  }
  private goes(): void {
    const run = this.run, p = run.player;
    run.audio.wind('go'); run.sfx('shatter');
    let n = 0;
    for (const [a, dmg] of this.owed) {
      if (a.dead) { n++; continue; }
      const v = Math.hypot(a.vel.x, a.vel.z), k = v > 13 ? 13 / v : 1; a.vel.x *= k; a.vel.z *= k; a.vel.y = Math.min(a.vel.y, 9);
      if (run.actors.hit(a, { dmg: Math.max(3, dmg * LATE), x: p.pos.x, z: p.pos.z, push: 6, lift: 5, heavy: true, breaks: true, from: 'world' })) { n++; run.combat.chain(); }
    }
    run.shake(0.75, 0.3 + Math.min(4, n) * 0.03); run.punch(0, 10);
    this.owed.clear();
  }
  stop(): void { this.k = 0; if (this.t < STILL) this.run.audio.wind('go'); this.t = STILL + GOES; this.did = 3; this.owed.clear(); this.pane?.show(false); }
  show(on: boolean): void { this.pane ??= new Pane(this.run.scene); this.pane.show(on); }
  dispose(): void { this.pane?.dispose(); this.pane = null; }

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
