// The other half of the brush: hold the key and ink comes back to it. Whatever
// has been inked in front of you goes back to lines: people burst, all of them
// at once, bridges are gone from under those who stand on them, thick ink opens,
// blots turn round in the air. Every one of them is a drop in the brush.

import { LIT, P, particles } from '../../engine/gfx/Particles';
import type { Actor } from '../run/Actors';
import { strip } from './foes';
import type { Ink } from './level';
import { Pieces, type Live } from './pieces';
import { uOf, wx } from './scroll';

/** held this long before it begins; how far it reaches; how wide (cosine) */
const HOLD = 0.2, REACH = 8.5, WIDE = 0.25;
/** seconds to empty a person, a drawing, an umbrella */
const FOE = 0.3, THING = 0.28, SHADE = 0.3;
/** what bursting does, and how much more for each blow it took while it was held */
const BURST = 9, MARK = 6;

export class Drink {
  /** seconds the key has been down (-1: not) */
  private down = -1;
  private armed = false;
  /** drawing now, and for how long */
  on = false;
  t = 0;
  /** drops that came back this time, and people who burst */
  got = 0;
  burst = 0;
  /** for the hints and the tests */
  readonly log = { times: 0, burst: 0, best: 0, things: 0, blots: 0, thick: 0, shades: 0 };
  private hum = 0;
  constructor(private lv: Ink) {}

  /** The key went down (a throw goes out with it, if there is anything to throw). */
  press(): void { this.down = 0; this.armed = true; }

  update(dt: number): void {
    const lv = this.lv, run = lv.host, p = run.player;
    const held = run.host.input.held('ability') || run.ui.holding;
    if (!held || p.dead || run.view.moving || !run.view.away || !run.host.playing()) { this.stop(); return; }
    if (!this.armed) return;
    this.down += dt;
    if (this.down < HOLD) return;
    if (!this.on) { this.on = true; this.t = 0; this.got = this.burst = 0; this.hum = 0; this.log.times++; }
    this.t += dt;
    this.draw(dt);
  }
  stop(): void {
    this.armed = false; this.down = -1;
    if (!this.on) return;
    this.on = false;
    this.log.best = Math.max(this.log.best, this.burst);
  }

  /** Is this place in front of the brush? */
  reaches(u: number, y: number, slack = 0): boolean {
    const p = this.lv.host.player, d = this.dir(), du = u - this.lv.u, dy = y - p.pos.y - 1, l = Math.hypot(du, dy);
    return l < REACH + slack && (l < 1.6 || (du * d.u + dy * d.y) / l > WIDE);
  }
  private dir(): { u: number; y: number } { const r = this.lv.host, s = r.view.pointing; return s ? { u: -s.x, y: s.y } : { u: Math.sin(r.player.yaw) >= 0 ? 1 : -1, y: 0 }; }

  /** One more drop; with a full brush the next throw is a big one. */
  gain(n = 1): void {
    const lv = this.lv;
    this.got += n;
    for (let i = 0; i < n; i++) if (lv.ink < lv.full) lv.ink++; else lv.rich = 1;
  }

  private draw(dt: number): void {
    const lv = this.lv, run = lv.host, p = run.player, x = p.pos.x, y = p.pos.y + 1.1;
    let busy = false;
    // people
    for (const a of run.actors.list) {
      if (a.dead || a.n.dragon || !this.reaches(uOf(a.pos.x), a.my, a.kind.box.w / 2)) continue;
      if (a.kind.id === 'brolly' && !a.n.bare) { a.n.pull = (a.n.pull ?? 0) + dt; busy = true; this.stream(a.pos.x, a.my + 0.3, x, y, dt * 40, true); if (a.n.pull > SHADE) { strip(a, run); this.log.shades++; this.lv.did.pulled++; } continue; }
      const inked = a.kind.id === 'seal' ? a.state === 'stuck' : a.n.held > 0 && a.stun > 0;
      if (!inked) continue;
      busy = true;
      a.n.pull = (a.n.pull ?? 0) + dt;
      this.stream(a.pos.x, a.my, x, y, dt * 60);
      if (a.kind.weight < 0.8) a.vel.x += Math.sign(x - a.pos.x) * dt * 14;
      if (a.n.pull > FOE) this.pop(a);
    }
    // things (never what you stand on)
    for (const l of lv.pieces.all) {
      if (!Pieces.loose(l)) continue;
      const q = l.p, u = Math.max(q.u0, Math.min(q.u1, lv.u)), v = Math.max(q.y0, Math.min(q.y1 + 1, y));
      if (!this.reaches(u, v) || this.under(l)) { l.out = Math.max(0, l.out - dt); continue; }
      busy = true;
      l.out += dt / THING;
      this.stream(wx(q.u0 + Math.random() * (q.u1 - q.u0)), q.y0 + Math.random() * (q.y1 - q.y0 + 1), x, y, dt * 60);
      if (l.out < 1) continue;
      lv.pieces.drain(l);
      this.log.things++; if (q.kind === 'ink') { this.log.thick++; lv.did.thick++; }
      this.gain();
      run.sfx('wash', { x: wx((q.u0 + q.u1) / 2), y: q.y1, z: 8.5, vol: 0.5, pitch: 4 });
    }
    const n = lv.blots.drink(x, y, (u, v) => this.reaches(u, v, 2), dt);
    if (n) { this.log.blots += n; this.gain(n); run.sfx('splash', { vol: 0.5, pitch: 6 }); }
    if (lv.dragon.drink(dt, this)) busy = true;
    // a breath in, over and over
    if ((this.hum -= dt) <= 0) { this.hum = 0.3; run.sfx('wash', { vol: busy ? 0.4 : 0.16, pitch: 7 + Math.min(6, this.t * 4) }); }
    if (!busy) { const d = this.dir(), a = (Math.random() - 0.5) * 1.6, c = Math.cos(a), s = Math.sin(a), r = 2 + Math.random() * 3; this.stream(x - (d.u * c - d.y * s) * r, y + (d.u * s + d.y * c) * r, x, y, dt * 34, false, 0.35); }
  }
  /** what is under your feet stays */
  private under(l: Live): boolean {
    const p = this.lv.host.player, u = this.lv.u, q = l.p;
    if (q.kind === 'flow' || q.kind === 'vine') return u > q.u0 - 1 && u < q.u1 + 1 && p.pos.y > q.y0 - 0.5 && p.pos.y < q.y1 + 1.5 && (q.kind === 'flow' || p.onLadder);
    return u > q.u0 - 0.9 && u < q.u1 + 0.9 && p.pos.y > q.y1 + 0.5 && p.pos.y < q.y1 + 2.2;
  }

  /** The ink goes, and takes them along. */
  private pop(a: Actor): void {
    const lv = this.lv, run = lv.host, p = run.player, marks = a.n.marks ?? 0;
    a.n.held = 0; a.n.popped = 1; a.n.pull = 0; a.dye = null; a.stun = 0.25; a.n.ink = 0;
    this.burst++; this.log.burst++;
    this.gain();
    const s = Math.sign(a.pos.x - p.pos.x) || 1;
    for (let i = 0, n = particles.amount(26); i < n; i++) { const u = Math.random() * 6.28, v = 3 + Math.random() * 6; particles.add({ kind: P.INK, x: a.pos.x, y: a.my, z: 9 + Math.random(), vx: Math.cos(u) * v - s * 3, vy: Math.sin(u) * v, life: 0.35 + Math.random() * 0.25, size: 0.186, grow: 0.062, r: i % 3 ? 0.02 : 0.1, g: i % 3 ? 0.022 : 0.35, b: i % 3 ? 0.03 : 0.5, a: 0.95, drag: 2, lit: LIT.SELF, outT: 0.2 }); }
    run.actors.hit(a, { dmg: (a.kind.id === 'seal' ? 26 : BURST) + MARK * marks, x: a.pos.x + s, z: a.pos.z, push: 4, lift: 6, heavy: true, stop: 0.05, from: 'world' });
    run.combat.chain();
    run.sfx('hitHeavy', { x: a.pos.x, y: a.my, z: a.pos.z, pitch: Math.min(12, this.burst * 2), vol: 0.8 });
    run.shake(0.18, 0.05 + 0.03 * Math.min(5, this.burst));
    if (a.kind.id === 'seal' && !a.dead) { a.enter('idle'); a.rest = 1.4; a.n.marks = 0; }
    if (this.burst === 3) run.punch(0, -6);
  }

  private owed = 0;
  /** Ink on its way back to the brush. */
  private stream(x0: number, y0: number, x: number, y: number, n: number, red = false, a = 0.95): void {
    this.owed += n;
    for (; this.owed > 1; this.owed--) {
      const T = 0.16 + Math.random() * 0.16, ax = x0 + (Math.random() - 0.5) * 0.9, ay = y0 + (Math.random() - 0.5) * 0.9, up = 3 + Math.random() * 3;
      particles.add({ kind: P.INK, x: ax, y: ay, z: 9.2 + Math.random() * 0.8, vx: (x - ax) / T, vy: (y - ay) / T + up, vz: 0, life: T, size: 0.149, grow: 0.03, r: red ? 0.4 : 0.02, g: 0.022, b: 0.03, a, grav: up * 2 / T, lit: LIT.SELF, inT: 0.02, outT: 0.03 });
    }
  }
}
