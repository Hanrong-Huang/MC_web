// The clocktower's power let off all at once: time stands still, for three
// seconds, and only you are not in it. Wheels, arrows, weights and people stay
// where they are. What you strike meanwhile feels it when time goes on, all of
// it in one moment.
//
// It has a beginning and an end to it. Air is drawn in, a blow, and a wave runs
// out from you that bends every sound down until nothing is left (Desk.wind).
// At the end a crack runs through the silence, and the clock goes like glass.

import { Vector2 } from 'three';
import { clamp01, easeOut } from '../../engine/ease';
import { P, particles } from '../../engine/gfx/Particles';
import { m } from '../../i18n';
import type { Actor } from '../run/Actors';
import type { Feat } from '../run/Great';
import type { Run } from '../run/Run';
import { BREAK } from '../audio/fx';
import { T, type Draw } from './draw';
import { Pane } from './pane';
import { TOP } from './plan';

/** seconds it lasts, and how it goes on again */
export const STILL = 3, GOES = 0.75;
/** seconds from the key to the blow, and until the last of the sound has gone down */
const BLOW = 0.24, DOWN = 1.15, WAVE = 0.8;
/** what is heard in the silence: when, and is it a tick or your heart */
const QUIET: [number, 'still' | 'heart'][] = [[1.7, 'heart'], [1.95, 'still'], [2.35, 'heart'], [2.6, 'still']];
/** of what a blow took, this much more comes when time goes on */
const LATE = 0.6;

export class Stop implements Feat {
  readonly what = m('time stops for three seconds for everyone but you');
  readonly glyph = 'great-clock';
  private t = 0;
  private heard = 0;
  private did = 0;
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
    this.t = this.heard = this.did = 0; this.owed.clear();
    const run = this.run, p = run.player;
    run.sfx('freeze'); run.punch(0, 5); // (the picture draws in with the air)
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
    this.k = t < STILL ? easeOut(clamp01((t - BLOW * 0.8) / 0.4)) : 1 - clamp01((t - STILL) / 0.3);
    if (this.did < 1 && t >= BLOW) { this.did = 1; run.shake(0.55, 0.2); run.punch(0, -9); }
    if (this.did < 2 && t >= BLOW + 0.08) { this.did = 2; run.audio.wind('halt', DOWN); }
    while (this.heard < QUIET.length && t >= QUIET[this.heard][0]) { const w = QUIET[this.heard++][1]; run.sfx(w, w === 'heart' ? { pitch: 210, vol: 2 } : { pitch: this.heard >> 1, vol: 0.8 }); }
    if (this.did < 3 && t >= STILL - BREAK) { this.did = 3; run.sfx('shatter'); }
    const cam = run.host.renderer.camera, p = run.player.pos, at = this.mid; at.x = p.x; at.y = p.y + 0.95; at.z = p.z;
    this.pane?.grey(cam, run.host.renderer.three.getDrawingBufferSize(this.size), t < STILL ? at : null, clamp01((t - BLOW) / WAVE));
    this.pane?.set(run.host.renderer.camera, t < BLOW + WAVE ? this.from : null, clamp01((t - BLOW) / WAVE), clamp01((t - STILL + BREAK) / BREAK), clamp01((t - STILL) / GOES));
    if (was < STILL && this.t >= STILL) this.goes();
    return this.t < STILL + GOES;
  }
  private goes(): void {
    const run = this.run, p = run.player;
    run.audio.wind('go');
    let n = 0;
    for (const [a, dmg] of this.owed) {
      if (a.dead) { n++; continue; }
      const v = Math.hypot(a.vel.x, a.vel.z), k = v > 13 ? 13 / v : 1; a.vel.x *= k; a.vel.z *= k; a.vel.y = Math.min(a.vel.y, 9);
      if (run.actors.hit(a, { dmg: Math.max(3, dmg * LATE), x: p.pos.x, z: p.pos.z, push: 6, lift: 5, heavy: true, breaks: true, from: 'world' })) { n++; run.combat.chain(); }
    }
    if (n) run.sfx('slam', { pitch: -3 });
    run.shake(0.5, 0.16 + Math.min(4, n) * 0.04); run.punch(0, 7);
    this.owed.clear();
  }
  stop(): void { this.k = 0; if (this.t < STILL && this.did) this.run.audio.wind('go'); this.t = STILL + GOES; this.did = 3; this.owed.clear(); this.pane?.show(false); }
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
