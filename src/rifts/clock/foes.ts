// What the creatures of the tower do. They live on the ring, so there are only
// two ways to go. Each kind has an answer in the rule of the place:
//   guard    armoured in front. Taken back, it stands where it was, dizzy, with
//            its back to you if you have gone past it
//   bowman   keeps away. Its arrow goes back through everybody to the bow
//   beetle   rolls past. Taken back, it rolls through its friends and ends up on
//            its back
//   cuckoo   throws a cracker. Taken back, it goes off in its own beak
//   bell     its ring of sound runs back into it
// What anyone does is announced, never more than two attack at once, and the
// blows you landed land again on whoever is taken back past them (past.ts).

import { clamp01, easeOut, share } from '../../engine/ease';
import { m } from '../../i18n';
import { LIT, P, particles } from '../../engine/gfx/Particles';
import { PX, type Joint } from '../../engine/mobs/rig';
import type { Actor, Hit, Kind } from '../run/Actors';
import type { Run } from '../run/Run';
import { RiftUI } from '../run/UI';
import { T, type Draw } from './draw';
import { beetleModel, bellModel, bowModel, cuckooModel, guardModel } from './models';
import { Past } from './past';
import { px, pz, R, sOf } from './plan';
import type { Time } from './time';

interface Arrow { s: number; y: number; dir: 1 | -1; from: Actor | null; age: number; hot: number; gone: number; hit: Set<Actor> }
interface Wave { on: boolean; s: number; y: number; dir: 1 | -1; r: number; max: number; dmg: number; hit: boolean; from: Actor | null }
/** `t` along its way: in the air, then on the floor, then off at BOOM (and a while remembered) */
interface Bomb { s0: number; y0: number; s1: number; y1: number; t: number; from: Actor; hit: boolean }
const FLY = 0.75, BOOM = 1.65, KEPT = 2.6, BLAST = 2.5;
/** a creature taken back for less than this hardly notices */
const NOTICE = 0.3;
/** the key pressed this short before a blow lands: on the dot */
export const DOT = 0.24;

/** All of them together: who may strike, what is in the air. */
export class Pack {
  /** where they may be */
  a = -1e9; b = 1e9;
  gap = 0;
  arrows: Arrow[] = [];
  waves: Wave[] = [];
  bombs: Bomb[] = [];
  readonly past = new Past();
  /** for tests and hints */
  seen = { warned: 0, hits: 0, home: 0, shot: 0, echoes: 0, back: 0, bowled: 0, dots: 0, turned: 0 };
  /** the player's place, set by the level */
  s = 0; y = 0;
  /** an arrow that flew back past everything: did it strike something there? */
  target: ((s: number, y: number) => boolean) | null = null;
  constructor(readonly run: Run, readonly time: Time) {
    for (let i = 0; i < 6; i++) this.waves.push({ on: false, s: 0, y: 0, dir: 1, r: 0, max: 0, dmg: 0, hit: false, from: null });
  }
  of(a: Actor): number { return sOf(a.pos.x, a.pos.z, this.s); }
  busy(): number { let n = 0; for (const a of this.run.actors.list) if (!a.dead && a.n.tok > 0) n++; return n; }
  ask(a: Actor, most = 2): boolean {
    if (a.rest > 0 || this.gap > 0 || this.run.player.dead || this.busy() >= most || this.run.view.moving) return false;
    a.n.tok = 1; this.gap = 0.3;
    return true;
  }
  free(a: Actor, rest: number): void { a.n.tok = 0; a.n.due = 99; a.rest = Math.max(a.rest, rest); }
  /** It is about to strike, in `secs`. */
  warn(a: Actor, id: string, secs: number, pitch = 0): void { this.seen.warned++; a.n.due = secs; this.run.blows.warn(id, { from: a, secs, hint: HINTS[id]?.() }); this.run.sfx('warn', { x: a.pos.x, y: a.my, z: a.pos.z, pitch }); }
  strike(dmg: number, x: number, z: number, push: number, id = ''): boolean { const h = this.run.strike(dmg, x, z, push, 'Out of time in the clocktower', id); if (h) this.seen.hits++; return h; }
  /** is the player within r of (s, y), no higher than `high` over it? */
  caught(s: number, y: number, r: number, high = 1.8): boolean { return Math.abs(this.s - s) < r && this.y - y < high && this.y - y > -1.7; }

  shoot(a: Actor, dir: 1 | -1): void {
    this.seen.shot++;
    this.fly(this.of(a) + dir * 0.7, a.pos.y + 0.98, dir, a);
  }
  /** (from nobody: a crossbow in the wall) */
  fly(s: number, y: number, dir: 1 | -1, from: Actor | null): void {
    this.arrows.push({ s, y, dir, from, age: 0, hot: 0, gone: 0, hit: new Set() });
    this.run.sfx('swish', { x: px(s), y, z: pz(s), pitch: 6 });
  }
  lob(a: Actor, to: number): void { this.bombs.push({ s0: this.of(a), y0: a.pos.y + 1.5, s1: to, y1: a.floor + 0.3, t: 0, from: a, hit: false }); this.run.sfx('swish', { x: a.pos.x, y: a.my, z: a.pos.z, pitch: 2 }); }
  wave(s: number, y: number, max: number, dmg: number, from: Actor | null = null): void { for (const dir of [1, -1] as const) { const w = this.waves.find((o) => !o.on); if (w) Object.assign(w, { on: true, s, y, dir, r: 1, max, dmg, hit: false, from }); } }

  /** Hurt by its own doing, or by a friend's. */
  private own(a: Actor, dmg: number, s: number, dir: number, stop = 0.08): void {
    this.run.actors.hit(a, { dmg, x: px(s - dir), z: pz(s - dir), push: 7, lift: 5, heavy: true, breaks: true, stop, from: 'world' });
    this.run.sfx('hitHeavy', { x: a.pos.x, y: a.my, z: a.pos.z, pitch: 3 });
    this.count();
  }
  /** it counts for the run of hits */
  private count(): void { const c = this.run.combat; c.combo++; c['comboT'] = 2.4; c.tally.hits++; c.tally.best = Math.max(c.tally.best, c.combo); }

  // --- time takes hold, and lets go ------------------------------------------------------------

  /** The key went down. Whoever was just about to strike is caught out by it. */
  turned(): void {
    this.past.begin(); this.seen.turned++;
    let dot: Actor | null = null;
    for (const a of this.run.actors.list) if (!a.dead && a.n.due < DOT && a.n.due > -0.12 && Math.abs(this.of(a) - this.s) < 5 && Math.abs(a.pos.y - this.y) < 2.5) { dot = a; break; }
    let near = false; for (const q of this.arrows) if ((this.s - q.s) * q.dir > 0 && Math.abs(q.s - this.s) < 2.6 && Math.abs(q.y - this.y - 1) < 1.2) near = true;
    if (dot || near) this.dot(dot);
  }
  /** On the dot: the sand comes back, the one who struck reels, the next blow is a counter. */
  dot(a: Actor | null): void {
    const run = this.run, p = run.player;
    this.seen.dots++; this.time.give(1.4); run.combat.dodge.counter = 1.8;
    if (a) { a.n.dot = 1; }
    run.ui.flash(); run.sfx('hour', { pitch: 7, vol: 0.6 }); run.punch(0, -6);
    for (let i = 0; i < 12; i++) { const u = i / 12 * 6.283; particles.add({ kind: P.SPARK, x: p.pos.x + Math.cos(u) * 0.6 * Math.cos(this.s / R), y: p.pos.y + 1 + Math.sin(u) * 0.6, z: p.pos.z + Math.cos(u) * 0.6 * Math.sin(this.s / R), vx: Math.cos(u) * 5 * Math.cos(this.s / R), vy: Math.sin(u) * 5, vz: Math.cos(u) * 5 * Math.sin(this.s / R), life: 0.4, size: 0.14, grow: 0, r: 0.7, g: 0.88, b: 1, add: true, lit: LIT.SELF, drag: 4, outT: 0.2 }); }
  }

  /** The key was let go: they come to, dizzy, each in its own way. */
  released(): void {
    for (const a of this.run.actors.list) {
      if (a.dead || a.kind.id === 'keeper') continue; // (he was never taken back)
      const { far, from } = this.past.gone(a);
      this.free(a, 0.5); a.heat = 0; a.n.lane = a.n.spot = 0; a.n.due = 99; a.n.hit = 0; a.n.ran = 0;
      if (far < NOTICE && !a.n.dot) { if (a.state !== 'idle' && a.state !== 'back' && a.state !== 'dazed') a.enter('idle'); continue; }
      this.seen.back++;
      const k = a.kind.id, long = Math.min(1.7, 0.75 + far * 0.45) + (a.n.dot ? 0.8 : 0);
      if (k === 'beetle' && (from === 'roll' || from === 'back' || a.n.dot)) { a.enter('back'); a.vel.y = 4; }
      else if (k === 'bell') { if (a.n.dot || a.state === 'dazed') a.enter('dazed'); else { a.enter('idle'); a.rest = 1; } }
      else { a.enter('idle'); a.reeling = a.stun = long; a.face = a.yaw; }
      a.n.dot = 0;
    }
  }

  /** Everybody back to where they were; what you did to them on the way lands again. */
  private rewind(dt: number): void {
    const run = this.run;
    this.past.back(run.actors.list, this.time.w, dt, (a, dmg, heavy) => {
      this.seen.echoes++; this.count();
      const s = this.of(a), y = a.my, c = Math.cos(s / R), n = Math.sin(s / R);
      run.actors.hit(a, { dmg, x: a.pos.x, z: a.pos.z, push: 0, lift: 0, heavy: false, breaks: true, from: 'world' });
      a.held = 0;
      run.sfx(heavy ? 'hitHeavy' : 'hit', { x: a.pos.x, y, z: a.pos.z, pitch: Math.min(14, 4 + run.combat.combo) });
      // the blow, drawn the other way round and cold
      for (let i = 0, m = particles.amount(heavy ? 16 : 10); i < m; i++) { const u = (i / (m - 1) - 0.5) * 2.4 + 0.6; particles.add({ kind: P.DOT, x: a.pos.x + c * Math.cos(u) * 1.3 + n * -0.9, y: y + Math.sin(u) * 1.3, z: a.pos.z + n * Math.cos(u) * 1.3 + c * 0.9, vx: 0, vy: 0, vz: 0, life: 0.2 + i * 0.008, size: heavy ? 0.32 : 0.24, grow: 0.02, r: 0.5, g: 0.8, b: 1.2, a: 0.7, add: true, lit: LIT.SELF, inT: 0.01, outT: 0.14 }); }
      run.shake(0.1, heavy ? 0.09 : 0.05);
    });
    for (const a of run.actors.list) if (!a.dead && a.kind.id !== 'keeper') a.sync(dt);
    // a beetle rolling back goes through its friends
    for (const a of run.actors.list) if (!a.dead && a.kind.id === 'beetle' && a.state === 'roll') {
      const s = this.of(a);
      for (const b of run.actors.list) if (b !== a && !b.dead && b.n.bowl !== this.time.uses && Math.abs(this.of(b) - s) < 0.9 + b.kind.box.w / 2 && Math.abs(b.pos.y - a.pos.y) < 1.4) { b.n.bowl = this.time.uses; this.seen.bowled++; this.own(b, 13, s, -a.n.dir); }
    }
  }

  // --- each frame -------------------------------------------------------------------------------

  /** `step`: seconds that went by in the tower (< 0: back), `dt`: on the player's clock */
  update(step: number, dt: number): void {
    const run = this.run, on = step > 0;
    this.gap = Math.max(0, this.gap - Math.max(0, step));
    if (on) { this.past.note(run.actors.list, this.time.w); for (const a of run.actors.list) if (a.n.due < 90) a.n.due -= step; } else if (step < 0) this.rewind(dt);
    for (let i = this.arrows.length - 1; i >= 0; i--) {
      const q = this.arrows[i], v = 13 * step;
      q.hot = on ? Math.max(0, q.hot - dt * 3) : Math.min(1, q.hot + dt * 8);
      if (q.gone > 0) { if ((q.gone -= dt) <= 0) this.arrows.splice(i, 1); continue; }
      q.s += q.dir * v; q.age += v;
      if (on && this.caught(q.s, q.y - 0.95, 0.42 + Math.abs(v) / 2, 0.95)) { this.strike(3, px(q.s - q.dir), pz(q.s - q.dir), q.from ? 5 : 1.5, 'arrow'); this.burst(q); this.arrows.splice(i, 1); continue; }
      if (!on && step < 0) {
        // on its way home, through whoever it meets
        for (const a of run.actors.list) if (!a.dead && !q.hit.has(a) && Math.abs(this.of(a) - q.s) < a.kind.box.w / 2 + 0.25 + Math.abs(v) / 2 && q.y > a.pos.y - 0.2 && q.y < a.pos.y + a.kind.box.h + 0.3) { q.hit.add(a); this.seen.home++; this.own(a, 18, q.s, -q.dir); this.burst(q); }
        if (this.target?.(q.s, q.y)) { this.burst(q); this.arrows.splice(i, 1); continue; }
        if (q.age < (q.from ? -5 : -8)) { this.burst(q); this.arrows.splice(i, 1); continue; }
      }
      if (q.age > 32 || (q.from && (q.s < this.a - 0.5 || q.s > this.b + 0.5))) { this.burst(q); this.arrows.splice(i, 1); }
    }
    for (const w of this.waves) {
      if (!w.on) continue;
      w.r += step * 8.5;
      if (on && !w.hit && this.caught(w.s + w.dir * w.r, w.y, 0.6, 0.6)) { w.hit = true; this.strike(w.dmg, px(w.s), pz(w.s), 6, 'ring'); }
      if (w.r > w.max) w.on = false;
      if (w.r < 0.6) { // home again, all of it at once
        w.on = false; const a = w.from;
        if (a && !a.dead && a.n.rung !== this.time.uses) { a.n.rung = this.time.uses; this.own(a, 14, w.s, w.dir, 0.12); a.enter('dazed'); a.n.long = 3.4; run.sfx('hour', { x: a.pos.x, y: a.my, z: a.pos.z, pitch: -2 }); run.shake(0.3, 0.2); }
      }
    }
    for (let i = this.bombs.length - 1; i >= 0; i--) {
      const q = this.bombs[i], was = q.t; q.t += step;
      if (was < BOOM && q.t >= BOOM) { this.boom(q.s1, q.y1, false); if (!q.hit && this.caught(q.s1, q.y1 - 0.3, BLAST, 2.4)) { q.hit = true; this.strike(4, px(q.s1), pz(q.s1), 8, 'cracker'); } }
      if (was >= BOOM && q.t < BOOM) this.boom(q.s1, q.y1, true);
      if (q.t > KEPT) { this.bombs.splice(i, 1); continue; }
      if (q.t <= 0) { // in its own beak
        this.bombs.splice(i, 1);
        const s = q.from.dead ? q.s0 : this.of(q.from);
        this.boom(s, q.y0, false); this.seen.home++;
        for (const a of run.actors.list) if (!a.dead && Math.abs(this.of(a) - s) < BLAST + 0.6 && Math.abs(a.pos.y - q.y0) < 3) this.own(a, a === q.from ? 26 : 16, s, Math.sign(this.of(a) - s) || 1);
      }
    }
  }
  /** Where a cracker is just now. */
  private spot(q: Bomb, o: { s: number; y: number }): void { const k = clamp01(q.t / FLY); o.s = q.s0 + (q.s1 - q.s0) * k; o.y = q.y0 + (q.y1 - q.y0) * k + Math.sin(k * Math.PI) * 2.6; }
  private o = { s: 0, y: 0 };
  private boom(s: number, y: number, back: boolean): void {
    const run = this.run, x = px(s), z = pz(s);
    run.sfx(back ? 'turnBack' : 'impact', { x, y, z, vol: back ? 0.5 : 0.8, pitch: 4 }); if (!back) run.shake(0.22, 0.14);
    for (let i = 0, n = particles.amount(26); i < n; i++) { const u = Math.random() * 6.28, v = 2 + Math.random() * 6, c = Math.cos(s / R) * Math.cos(u), e = Math.sin(s / R) * Math.cos(u), d = back ? 1.4 : 0; particles.add({ kind: i % 3 ? P.PUFF : P.SPARK, x: x + c * d, y: y + Math.sin(u) * d, z: z + e * d, vx: c * v * (back ? -0.6 : 1), vy: Math.sin(u) * v * (back ? -0.6 : 1), vz: e * v * (back ? -0.6 : 1), life: 0.4, size: i % 3 ? 0.5 : 0.12, grow: back ? -0.6 : i % 3 ? 1.1 : 0.01, r: 1, g: back ? 0.85 : 0.6, b: back ? 1 : 0.25, a: 0.55, drag: 3, add: true, lit: LIT.SELF, outT: 0.28 }); }
  }
  private burst(q: Arrow): void { for (let i = 0, n = particles.amount(6); i < n; i++) particles.add({ kind: P.SPARK, x: px(q.s), y: q.y, z: pz(q.s), vx: (Math.random() - 0.5) * 5, vy: Math.random() * 4, vz: (Math.random() - 0.5) * 5, life: 0.3, size: 0.07, grow: 0.01, r: 1, g: 0.75, b: 0.35, add: true, lit: LIT.SELF, grav: 9, outT: 0.15 }); }

  draw(d: Draw): void {
    d.plain(); d.light = 1;
    for (const q of this.arrows) {
      const c = q.hot;
      d.glowing = 0.35; d.box(T.brass, q.s, q.y, R, 1.15, 0.09, 0.09); d.glowing = 0.2; d.box(T.iron, q.s + q.dir * 0.62, q.y, R, 0.2, 0.2, 0.2, 0.785); d.box(T.cloth, q.s - q.dir * 0.5, q.y, R, 0.26, 0.26, 0.05);
      d.glowAt(q.s + q.dir * 0.4, q.y, R - 0.2, 0.75 + 0.4 * c, 0.7 * (1 - c) + 0.2, 0.4 + 0.2 * c, 0.14 + 0.9 * c);
      for (let i = 1; i < 5; i++) d.glowAt(q.s - q.dir * i * 0.4 * (c > 0.5 ? -1 : 1), q.y, R, 0.24, (0.5 * (1 - c) + 0.12) / i, (0.28 + 0.2 * c) / i, (0.1 + 0.6 * c) / i);
    }
    for (const q of this.bombs) {
      if (q.t >= BOOM) continue;
      this.spot(q, this.o); const { s, y } = this.o, k = clamp01((q.t - FLY) / (BOOM - FLY)), b = Math.sin(q.t * (14 + 30 * k)) * 0.5 + 0.5;
      d.glowing = 0.1 + 0.4 * k * b; d.box(T.iron, s, y, R, 0.52, 0.52, 0.52, q.t * 6 * (q.t < FLY ? 1 : 0)); d.box(T.brass, s, y, R, 0.58, 0.16, 0.58, q.t * 6 * (q.t < FLY ? 1 : 0)); d.glowing = 0;
      d.glowAt(s, y + 0.42, R - 0.2, 0.35 + 0.25 * b, 1.4, 0.8, 0.25, 1);
      if (q.t > FLY * 0.4) { const f = clamp01((q.t - FLY * 0.4) / 0.3); d.glowing = 1; d.tint(1.1 * f, 0.3 * f, 0.07 * f); d.box(T.glow, q.s1, q.y1 - 0.25, R, BLAST * 2 * (0.3 + 0.7 * k), 0.05, 2.4); d.tint(1.2 * f, 0.5 * f, 0.12 * f); for (const u of [-BLAST, BLAST]) d.box(T.glow, q.s1 + u, q.y1 - 0.12, R, 0.1, 0.3, 2.5); d.plain(); }
    }
    for (const w of this.waves) if (w.on) {
      const s = w.s + w.dir * w.r, k = clamp01((w.max - w.r) / 2), c = this.time.cold;
      d.glowing = 1; d.tint(1.2 - 0.8 * c, 0.55 + 0.2 * c, 0.16 + c); for (let i = 0; i < 4; i++) d.box(T.glow, s - w.dir * i * 0.24, w.y + (0.32 - i * 0.07) * k, R, 0.16, (0.64 - i * 0.14) * k, 2.6 - i * 0.3); d.plain();
      d.glowAt(s, w.y + 0.3, R - 1, 1.3, (0.6 - 0.4 * c) * k, 0.25 * k, (0.06 + 0.5 * c) * k);
    }
    // where a beetle will roll, where a hammer comes down
    for (const a of this.run.actors.list) if (!a.dead && a.n.lane > 0) { const s = this.of(a), k = a.n.lane, w = a.n.dir > 0 ? 1 : -1; for (let i = 0; i < 7; i++) { const on = (a.t * 2.4 - i * 0.16) % 1; d.glowing = 1; d.tint(1.1 * k, 0.34 * k, 0.08 * k); d.box(T.glow, s + w * (1.1 + i * 1.05), a.floor + 0.05, R, 0.5, 0.05, 1.7 * (0.5 + 0.5 * Math.abs(Math.sin(on * 3.14)))); } d.plain(); }
    for (const a of this.run.actors.list) if (!a.dead && a.n.spot > 0) { const k = a.n.spot; d.glowing = 1; d.tint(1.2 * k, 0.32 * k, 0.07 * k); const s = this.of(a) + a.n.dir * a.n.reach; d.box(T.glow, s, a.floor + 0.05, R, 3.4 * k, 0.05, 2.8); d.tint(1.2, 0.5, 0.12); for (const u of [-1.75, 1.75]) d.box(T.glow, s + u, a.floor + 0.2, R, 0.1, 0.36, 2.9); d.plain(); }
    // your blows, where they still hang: what there is to take back
    if (this.time.sand > 0.4) for (const a of this.run.actors.list) if (!a.dead) { const n = Math.min(6, this.past.hanging(a, this.time.w, 2.6)), s = this.of(a); for (let i = 0; i < n; i++) d.glowAt(s + (i - (n - 1) / 2) * 0.32, a.pos.y + a.kind.box.h + 0.75, R - 0.6, 0.2, 0.4, 0.7, 1.2); }
  }
  clear(): void { this.arrows.length = this.bombs.length = 0; for (const w of this.waves) w.on = false; this.gap = 0; this.past.clear(); }
}

/** what helps, for whoever was caught twice */
const HINTS: Record<string, () => ReturnType<typeof m>> = {
  stab: () => m('It pulls back before it stabs. That is when to step aside, or hold {key}', { key: RiftUI.press(m('the clock button')) }), arrow: () => m('Jump over the arrow, or hold {key} and it flies back', { key: RiftUI.press(m('the clock button')) }), roll: () => m('Jump over it as it rolls at you. Once it is past, hold {key} and it rolls back', { key: RiftUI.press(m('the clock button')) }),
  cracker: () => m('The cracker is about to go off. Get away, or hold {key} and it flies back', { key: RiftUI.press(m('the clock button')) }), hammer: () => m('It strikes where the light lies on the floor. Step out of it'), ring: () => m('A ring is running at you. Jump over it, or hold {key} and it runs back', { key: RiftUI.press(m('the clock button')) }),
};

const packs = new WeakMap<Run, Pack>();
export const setPack = (r: Run, p: Pack): void => { packs.set(r, p); };
const pack = (r: Run): Pack => packs.get(r)!;
/** A blow of yours, as strong as it would be without any armour: that is what lands again. */
function mark(a: Actor, dmg: number, h: Hit): void { if (h.from !== 'world') { const k = owner.get(a); if (k) k.past.blow(a, k.time.w, dmg, h.heavy); } }
const owner = new WeakMap<Actor, Pack>();

// --- helpers --------------------------------------------------------------------------------

function to(j: Joint | undefined, k: number, rx: number, ry = 0, rz = 0): void { if (!j) return; j.rotation.x += (j.r0.x + rx - j.rotation.x) * k; j.rotation.y += (j.r0.y + ry - j.rotation.y) * k; j.rotation.z += (j.r0.z + rz - j.rotation.z) * k; }
function lift(j: Joint, k: number, y: number, z = 0): void { j.position.y += (j.p0.y + y * PX - j.position.y) * k; j.position.z += (j.p0.z + z * PX - j.position.z) * k; }
/** which way the player is, and how far */
const way = (a: Actor, k: Pack): 1 | -1 => (k.s >= k.of(a) ? 1 : -1);
const far = (a: Actor, k: Pack): number => Math.abs(k.s - k.of(a));
const level = (a: Actor, k: Pack): boolean => Math.abs(k.y - a.pos.y) < 2.6;
/** run along the ring; false at the end of where it may be */
function go(a: Actor, k: Pack, dir: number, v: number): boolean {
  const s = k.of(a), w = a.kind.box.w / 2 + 0.3;
  if ((dir > 0 && s > k.b - w) || (dir < 0 && s < k.a + w)) return false;
  const q = s / R; a.go.x = Math.cos(q) * dir * v; a.go.z = Math.sin(q) * dir * v;
  return true;
}
function look(a: Actor, k: Pack, dir: number): void { const q = k.of(a) / R; a.face = Math.atan2(-Math.cos(q) * dir, -Math.sin(q) * dir); }
const first = (a: Actor, run: Run): void => { owner.set(a, pack(run)); a.awake = true; a.n.due = 99; a.n.tok = 0; a.n.dir = -1; a.n.seed = Math.random() * 6; a.rest = 0.15 + Math.random() * 0.4; };
const wound = (a: Actor, dt: number, v: number): void => { if (a.joints.key) { a.n.key = (a.n.key ?? 0) + dt * v; } };

/** a blow that glances off */
function clang(a: Actor, h: Hit): void {
  if (a.n.clang === h.dmg + a.age) return;
  a.n.clang = h.dmg + a.age;
  const l = Math.hypot(h.x - a.pos.x, h.z - a.pos.z) || 1, w = a.kind.box.w / 2, x = a.pos.x + (h.x - a.pos.x) / l * w, z = a.pos.z + (h.z - a.pos.z) / l * w;
  for (let i = 0, n = particles.amount(5); i < n; i++) particles.add({ kind: P.SPARK, x, y: a.my + 0.2, z, vx: (Math.random() - 0.5) * 6, vy: 1 + Math.random() * 4, vz: (Math.random() - 0.5) * 6, life: 0.3, size: 0.08, grow: 0.01, r: 0.8, g: 0.9, b: 1, add: true, lit: LIT.SELF, grav: 9, outT: 0.15 });
  owner.get(a)?.run.sfx('block', { x, y: a.my, z, vol: 0.45, pitch: 5 });
}

// --- the guard --------------------------------------------------------------------------------------

const PIKE = 0.55;
const guard: Kind = {
  id: 'guard', hp: 27, box: { w: 0.8, h: 1.9 }, weight: 0.25, speed: 3.2, model: guardModel, burst: 0xb98a38, scale: 1.02,
  start: first,
  think(a, run, dt) {
    const k = pack(run), d = far(a, k), w = way(a, k);
    if (a.state === 'idle' || a.state === 'close') { a.n.dir = w; look(a, k, w); }
    switch (a.state) {
      case 'idle':
        if (level(a, k) && d < 6 && k.ask(a)) a.enter('close');
        else if (d > 3.6 + (a.n.seed % 1) * 1.6) go(a, k, w, d > 8 ? 3.6 : 2.5);
        else if (d < 2.4) go(a, k, -w, 1.6);
        break;
      case 'close':
        if (a.t > 2.6 || !level(a, k)) { k.free(a, 0.7); a.enter('idle'); break; }
        go(a, k, w, 3.8);
        if (d < 2.6) { a.enter('wind'); k.warn(a, 'stab', PIKE + 0.06, -1); }
        break;
      case 'wind':
        look(a, k, a.n.dir); a.heat = Math.max(a.heat, clamp01(a.t / PIKE)); wound(a, dt, 26);
        if (a.t >= PIKE) { a.n.hit = 0; a.enter('stab'); run.sfx('sweep', { x: a.pos.x, y: a.my, z: a.pos.z, pitch: 2 }); }
        break;
      case 'stab': {
        look(a, k, a.n.dir); go(a, k, a.n.dir, a.t < 0.16 ? 8 : 0);
        const ahead = (k.s - k.of(a)) * a.n.dir;
        if (!a.n.hit && a.t < 0.24 && ahead > -0.5 && ahead < 2.2 && k.caught(k.s, a.pos.y, 9, 1.5)) { a.n.hit = 1; k.strike(3, a.pos.x, a.pos.z, 6, 'stab'); }
        if (a.t > 1.05) { k.free(a, 0.3 + Math.random() * 0.6); a.enter('idle'); }
        break;
      }
    }
  },
  // (a barrel of brass: from the front a light blow glances off, unless it is spent after a stab, or dizzy)
  guard(a, dmg, h) {
    mark(a, dmg, h);
    if (h.from === 'world' || h.breaks || a.reeling > 0) return dmg;
    const dx = h.x - a.pos.x, dz = h.z - a.pos.z, behind = dx * -Math.sin(a.yaw) + dz * -Math.cos(a.yaw) < 0;
    if (behind) return dmg * 1.5;
    if (a.state === 'stab' && a.t > 0.2) return dmg;
    clang(a, h); return dmg * 0.3;
  },
  reels: (a, run) => { pack(run).free(a, 0.6); a.enter('idle'); },
  hurt(a, run) { if (a.stun > 0.3 && a.state !== 'idle') { pack(run).free(a, 0.6); a.enter('idle'); } },
  pose(a, dt) {
    const j = a.joints, k = share(15, dt), w = a.walked * 4.4, s = a.onGround ? Math.min(1, Math.hypot(a.vel.x, a.vel.z) / 2) * Math.sin(w) : 0, st = a.state;
    to(j.legL, k, s * 0.8); to(j.legR, k, -s * 0.8); lift(j.body, k, Math.abs(Math.cos(w)) * Math.abs(s) * 1.2 - (st === 'wind' ? 1.6 : 0));
    j.key.rotation.z = (a.n.key = (a.n.key ?? 0) + dt * (st === 'wind' ? 24 : -1.4));
    if (a.stun > 0.2 && !a.onGround) { to(j.body, k, 0, 0, Math.sin(a.age * 14) * 0.5); return; }
    to(j.head, k, 0, Math.sin(a.age * 1.7 + a.n.seed) * 0.25);
    if (st === 'wind') { to(j.body, k, 0.12, -0.5); to(j.armR, k, -0.9, 0.2); to(j.pike, k, 0.9); lift(j.pike, k, 0, 5); to(j.armL, k, -0.5); } else if (st === 'stab') { const e = share(40, dt); to(j.body, e, -0.28, 0.35); to(j.armR, e, 1.35 - clamp01(a.t - 0.4) * 1.2); to(j.pike, e, -1.35 + clamp01(a.t - 0.4) * 1.2); lift(j.pike, e, 0, -4 + clamp01((a.t - 0.35) * 2) * 4); to(j.armL, k, -0.7); } else { to(j.body, k, -Math.abs(s) * 0.1); to(j.armR, k, -s * 0.4 + 0.3); to(j.pike, k, -0.3 + 0.9); lift(j.pike, k, 0); to(j.armL, k, s * 0.7); }
  },
};

// --- the bowman --------------------------------------------------------------------------------------

const DRAW = 0.8;
const bow: Kind = {
  id: 'bow', hp: 18, box: { w: 0.75, h: 2.1 }, weight: 0.1, speed: 3, model: bowModel, burst: 0x6a3d26,
  start: first,
  think(a, run, dt) {
    const k = pack(run), d = far(a, k), w = way(a, k);
    if (a.state !== 'loose') { a.n.dir = w; look(a, k, w); }
    switch (a.state) {
      case 'idle':
        if (d < 7) go(a, k, -w, 4.6); else if (d > 13) go(a, k, w, 2.6);
        if (Math.abs(k.y - a.pos.y) < 1.6 && d < 17 && d > 2.4 && k.ask(a)) { a.enter('aim'); k.warn(a, 'arrow', DRAW + 0.3, 4); a.n.due = 99; }
        break;
      case 'aim':
        if (d < 4) go(a, k, -w, 1.6);
        a.heat = Math.max(a.heat, clamp01(a.t / DRAW) * 0.8); wound(a, dt, 20);
        if (a.t >= DRAW) { k.shoot(a, w); a.enter('loose'); }
        break;
      case 'loose':
        if (d < 7) go(a, k, -w, 2.4);
        if (a.t > 0.55) { k.free(a, 1.3 + Math.random() * 0.8); a.enter('idle'); }
        break;
    }
  },
  guard(a, dmg, h) { mark(a, dmg, h); return dmg; },
  hurt(a, run) { if (a.state === 'aim') { pack(run).free(a, 0.8); a.enter('idle'); } },
  pose(a, dt) {
    const j = a.joints, k = share(14, dt), w = a.walked * 4, s = Math.sin(w) * Math.min(1, Math.hypot(a.vel.x, a.vel.z)), st = a.state;
    to(j.legL, k, s * 0.7); to(j.legR, k, -s * 0.7); to(j.legB, k, Math.cos(w) * Math.abs(s) * 0.6); lift(j.body, k, Math.abs(s) * 0.8);
    to(j.bob, 1, 0, 0, Math.sin(a.age * 5) * 0.3); j.key.rotation.z += dt * (st === 'aim' ? 20 : -1);
    if (a.stun > 0.2) { to(j.body, k, 0, 0, Math.sin(a.age * 14) * 0.4); return; }
    to(j.body, k, st === 'aim' ? 0.1 : 0); to(j.head, k, 0, 0, Math.sin(a.age * 2 + a.n.seed) * 0.08);
    const up = st === 'aim' || (st === 'loose' && a.t < 0.3), e = st === 'aim' ? easeOut(a.t / DRAW) : 0;
    to(j.armL, k, up ? 1.5 : 0.3, 0, up ? 0.2 : 0); to(j.bow, k, up ? -1.5 : -0.3); to(j.armR, st === 'loose' ? share(40, dt) : k, up ? 1.5 : 0.2, up ? -0.5 + e * 0.1 : 0); lift(j.armR, k, 0, up ? e * 5 : 0);
    to(j.dart, k, up ? -1.5 : 0, up ? 0.5 : 0); j.dart.scale.setScalar(st === 'loose' ? 0.01 : Math.min(1, j.dart.scale.x + dt * 3));
  },
};

// --- the beetle ---------------------------------------------------------------------------------------

const SPIN = 0.75;
const beetle: Kind = {
  id: 'beetle', hp: 28, box: { w: 0.95, h: 0.95 }, weight: 0.35, speed: 3, model: beetleModel, burst: 0x5f8f80, scale: 1.15,
  start: first,
  think(a, run, dt) {
    const k = pack(run), d = far(a, k), w = way(a, k);
    a.n.lane = 0;
    switch (a.state) {
      case 'idle':
        a.n.dir = w; look(a, k, w);
        if (level(a, k) && d < 11 && d > 2.2 && k.ask(a)) { a.enter('wind'); k.warn(a, 'roll', SPIN + Math.max(0, d - 1.5) / 9.5, 1); } else if (d > 7) go(a, k, w, 3); else if (d < 4) go(a, k, -w, 2);
        break;
      case 'wind':
        look(a, k, a.n.dir); a.n.lane = clamp01(a.t / 0.25); a.heat = Math.max(a.heat, clamp01(a.t / SPIN) * 0.8); wound(a, dt, 30);
        if (a.t >= SPIN) { a.n.hit = 0; a.n.turns = 0; a.enter('roll'); run.sfx('dive', { x: a.pos.x, y: a.my, z: a.pos.z, pitch: 3 }); }
        break;
      case 'roll': {
        look(a, k, a.n.dir); a.stun = 0;
        const ok = go(a, k, a.n.dir, 9.5);
        if (!ok || a.n.wall > 0) { if (a.n.turns++ < 1) { a.n.dir = -a.n.dir; a.vel.x *= -0.6; a.vel.z *= -0.6; a.n.wall = 0; a.n.hit = 0; run.sfx('block', { x: a.pos.x, y: a.my, z: a.pos.z }); } else a.t = 9; }
        if (!a.n.hit && k.caught(k.of(a), a.pos.y, 0.85, 0.95)) { a.n.hit = 1; k.strike(3, a.pos.x, a.pos.z, 8, 'roll'); }
        if (a.t > 1.5) { a.enter('back'); a.vel.y = 4; }
        break;
      }
      case 'back': if (a.t > 2.2) { k.free(a, 1.2 + Math.random()); a.enter('idle'); } break;
    }
  },
  guard(a, dmg, h) { // a shell: soft only underneath
    mark(a, dmg, h);
    if (h.from === 'world' || h.breaks || a.reeling > 0) return a.state === 'back' ? dmg * 1.6 : dmg;
    if (a.state === 'back') return dmg * 1.6;
    if (a.state === 'roll' && !h.heavy) { clang(a, h); return 0; }
    clang(a, h); return dmg * 0.35;
  },
  hurt(a, run) { if (a.state === 'wind' && a.stun > 0.3) { pack(run).free(a, 0.6); a.enter('idle'); } if (a.state === 'roll') { a.enter('back'); a.vel.y = 5; } },
  pose(a, dt) {
    const j = a.joints, k = share(16, dt), w = a.walked * 6, v = Math.min(1, Math.hypot(a.vel.x, a.vel.z)), st = a.state;
    if (st === 'roll') { j.body.rotation.x -= dt * 17; j.body.position.y = j.body.p0.y + 0.12; for (const n of ['aL', 'bL', 'cL', 'aR', 'bR', 'cR']) j[n].scale.setScalar(0.01); j.key.scale.setScalar(0.4); return; }
    if (Math.abs(j.body.rotation.x) > 3.3) j.body.rotation.x %= 6.2832;
    for (const n of ['aL', 'bL', 'cL', 'aR', 'bR', 'cR']) j[n].scale.setScalar(Math.min(1, j[n].scale.x + dt * 6));
    j.key.scale.setScalar(Math.min(1, j.key.scale.x + dt * 6)); j.key.rotation.y += dt * (st === 'wind' ? 26 : -1.5);
    const back = st === 'back' && a.t < 1.85;
    to(j.body, k, st === 'wind' ? -0.25 + Math.sin(a.t * 60) * 0.04 : 0, 0, back ? 3.0 + Math.sin(a.t * 9) * 0.12 : 0); lift(j.body, k, st === 'wind' ? 1.4 : back ? 2 : 0);
    ['aL', 'bL', 'cL', 'aR', 'bR', 'cR'].forEach((n, i) => { const s = Math.sin(w + (i % 2) * 3.14 + (i > 2 ? 3.14 : 0)); to(j[n], k, back ? Math.sin(a.t * 16 + i) * 0.7 : s * 0.5 * v, 0, back ? (i > 2 ? 2.2 : -2.2) : 0); });
    to(j.hornL, k, 0, Math.sin(a.age * 4) * 0.2); to(j.hornR, k, 0, -Math.sin(a.age * 4) * 0.2);
  },
};

// --- the cuckoo --------------------------------------------------------------------------------------------

const PULL = 0.7;
const cuckoo: Kind = {
  id: 'cuckoo', hp: 24, box: { w: 0.95, h: 1.7 }, weight: 0.12, speed: 3, model: cuckooModel, burst: 0x7a4a2c, scale: 1.08,
  start: first,
  think(a, run, dt) {
    const k = pack(run), d = far(a, k), w = way(a, k);
    if (a.state !== 'out') { a.n.dir = w; look(a, k, w); }
    switch (a.state) {
      case 'idle':
        if (d < 6) go(a, k, -w, 4.4); else if (d > 12) go(a, k, w, 2.8);
        if (level(a, k) && d < 14 && d > 2.6 && k.ask(a)) { a.enter('wind'); k.warn(a, 'cracker', PULL + BOOM, 7); a.n.due = 99; }
        break;
      case 'wind': // the little door opens, and it leans back
        a.heat = Math.max(a.heat, clamp01(a.t / PULL) * 0.6); wound(a, dt, 22);
        if (a.t >= PULL) { const to = Math.max(k.a + 1, Math.min(k.b - 1, k.s + (run.view.push * 1.6))); k.lob(a, to); a.enter('out'); }
        break;
      case 'out': if (a.t > 0.6) { k.free(a, 2 + Math.random()); a.enter('idle'); } break;
    }
  },
  guard(a, dmg, h) { mark(a, dmg, h); return dmg; },
  hurt(a, run) { if (a.state === 'wind') { pack(run).free(a, 1); a.enter('idle'); } },
  pose(a, dt) {
    const j = a.joints, k = share(14, dt), v = Math.min(1, Math.hypot(a.vel.x, a.vel.z) / 2), s = Math.sin(a.walked * 4), st = a.state;
    to(j.legL, k, s * 0.7 * v); to(j.legR, k, -s * 0.7 * v); lift(j.body, k, Math.abs(s) * v * 1.6 + Math.sin(a.age * 3) * 0.2);
    if (a.stun > 0.2) { to(j.body, k, 0, 0, Math.sin(a.age * 14) * 0.4); return; }
    const open = st === 'wind' ? easeOut(a.t / 0.3) : st === 'out' && a.t < 0.4 ? 1 : 0;
    to(j.body, k, st === 'wind' ? 0.25 : st === 'out' && a.t < 0.2 ? -0.35 : 0, 0, s * 0.08 * v); to(j.doorL, share(24, dt), 0, open * 2); to(j.doorR, share(24, dt), 0, -open * 2);
    lift(j.bird, share(st === 'out' ? 40 : 16, dt), 0, st === 'out' && a.t < 0.35 ? -8 : st === 'wind' ? -2 * open : 2); to(j.bob, 1, 0, 0, Math.sin(a.age * 5) * 0.35);
  },
};

// --- the quarter bell ----------------------------------------------------------------------------------------

const SLAM = 0.95;
const bell: Kind = {
  id: 'bell', hp: 150, box: { w: 2, h: 2.5 }, weight: 0.93, speed: 2, model: bellModel, burst: 0xa9793a, scale: 1.12,
  start(a, run) { first(a, run); a.rest = 1.4; a.n.reach = 2.2; a.n.n = 0; },
  think(a, run, dt) {
    const k = pack(run), d = far(a, k), w = way(a, k), angry = a.hp < a.maxHp / 2;
    a.n.spot = 0;
    if (a.state === 'idle') { a.n.dir = w; look(a, k, w); }
    switch (a.state) {
      case 'idle':
        if (d > 2.8) go(a, k, w, angry ? 3.2 : 2.3);
        if (a.rest <= 0 && !run.player.dead && k.busy() < 2) {
          if (d < 4.6 && level(a, k)) { a.n.tok = 1; a.n.n++; const ring = a.n.n % 2 === 0; a.enter(ring ? 'ringUp' : 'raise'); if (ring) { run.sfx('warnWind', { x: a.pos.x, y: a.my, z: a.pos.z }); run.blows.warn('ring', { from: a, secs: 1.1, hint: HINTS.ring(), trick: true }); } else k.warn(a, 'hammer', SLAM * (angry ? 0.8 : 1), -5); } else if (d > 9) { a.n.tok = 1; a.enter('ringUp'); run.blows.warn('ring', { from: a, secs: 1.1, hint: HINTS.ring(), trick: true }); run.sfx('warnWind', { x: a.pos.x, y: a.my, z: a.pos.z }); }
        }
        break;
      case 'raise': { // a hammer goes up over a marked place
        look(a, k, a.n.dir); a.n.spot = clamp01(a.t / (SLAM * 0.8)); a.heat = Math.max(a.heat, clamp01(a.t / SLAM) * 0.5); wound(a, dt, 16);
        if (a.t >= SLAM * (angry ? 0.8 : 1)) {
          a.enter('down');
          const s = k.of(a) + a.n.dir * a.n.reach;
          if (k.caught(s, a.pos.y, 2, 1.7)) k.strike(5, a.pos.x, a.pos.z, 9, 'hammer');
          k.wave(s, a.pos.y, angry ? 11 : 7, 3, a); run.sfx('slam', { x: a.pos.x, y: a.pos.y, z: a.pos.z }); run.shake(0.3, 0.2);
        }
        break;
      }
      case 'down': if (a.t > (angry ? 1.1 : 1.5)) { a.n.tok = 0; a.rest = 0.7; a.enter('idle'); } break;
      case 'ringUp': // both hammers against itself: a ring of sound both ways, then it is dazed
        a.heat = Math.max(a.heat, clamp01(a.t / 1) * 0.7); wound(a, dt, 22);
        if (a.t >= 0.95) { a.enter('spent'); k.wave(k.of(a), a.pos.y, 16, 4, a); run.sfx('hour', { x: a.pos.x, y: a.my, z: a.pos.z, pitch: -5 }); run.sfx('impact', { x: a.pos.x, y: a.my, z: a.pos.z, vol: 0.7 }); run.shake(0.5, 0.2); }
        break;
      case 'spent': if (a.t > 1.1) { a.n.tok = 0; a.rest = 0.8; a.enter('idle'); } break;
      case 'dazed': if (a.t > (a.n.long || 2.6)) { a.n.tok = 0; a.n.long = 0; a.rest = 0.7; a.enter('idle'); } break;
    }
  },
  guard(a, dmg, h) { mark(a, dmg, h); if (h.from === 'world') return dmg; if (a.state === 'dazed') return dmg * 1.6; if (h.breaks) return dmg; clang(a, h); return dmg * 0.4; }, // (bronze all round, until it rings with its own sound)
  pose(a, dt) {
    const j = a.joints, k = share(12, dt), w = a.walked * 2.6, v = Math.min(1, Math.hypot(a.vel.x, a.vel.z)), s = Math.sin(w) * v, st = a.state;
    to(j.legL, k, s * 0.6); to(j.legR, k, -s * 0.6); lift(j.body, k, Math.abs(Math.cos(w)) * v * 1.4); j.key.rotation.z += dt * (st === 'raise' || st === 'ringUp' ? 14 : -0.8);
    to(j.clap, k, 0, 0, Math.sin(a.age * 3 + s) * (st === 'dazed' || st === 'spent' ? 0.6 : 0.15));
    if (st === 'raise') { const e = easeOut(a.t / 0.6); to(j.body, k, 0.2 * e, 0.2); to(j.armR, k, 2.7 * e, 0, -0.1); to(j.armL, k, -0.3); } else if (st === 'down') { const e = share(46, dt), b = clamp01((a.t - 0.6) * 1.6); to(j.body, e, -0.3 * (1 - b), -0.15 * (1 - b)); to(j.armR, e, 0.9 * (1 - b)); to(j.armL, k, -0.4 * (1 - b)); } else if (st === 'ringUp') { const e = easeOut(a.t / 0.6); to(j.body, k, 0.1); to(j.armL, k, 0.7 * e, 0, -1.2 * e); to(j.armR, k, 0.7 * e, 0, 1.2 * e); } else if (st === 'dazed' || st === 'spent') { const q = Math.max(0, 1 - a.t / (st === 'dazed' ? 3 : 1.2)); to(j.body, share(30, dt), 0, 0, Math.sin(a.t * 22) * 0.09 * q); to(j.armL, k, 0.5, 0, 0.25); to(j.armR, k, 0.5, 0, -0.25); } else { to(j.body, k, 0, 0, s * 0.06); to(j.armL, k, s * 0.4); to(j.armR, k, -s * 0.4); }
  },
  beaten(a, run) { run.shake(0.7, 0.3); run.sfx('slam', { x: a.pos.x, y: a.my, z: a.pos.z, pitch: -6 }); run.sfx('hour', { x: a.pos.x, y: a.my, z: a.pos.z, pitch: -7 }); },
};

export const KINDS = { guard, bow, beetle, cuckoo, bell };
export type FoeId = keyof typeof KINDS;
