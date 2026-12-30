// The Stopped Clocktower. You walk round a hollow tower and the hour walks with
// you (time.ts). Hall, glasshouse, candle gallery, gear well, and at the top the
// great face with its keeper. plan.ts says where the ground is, works.ts what
// the contraptions do; here they are put in their places, with the fights and
// the hints, and the player is carried by whatever moves under the feet.

import { m, type Msg } from '../../i18n';
import type { Spot } from '../build';
import type { Actor } from '../run/Actors';
import { Level, type Air, type Cue, type Part } from '../run/Level';
import type { Run } from '../run/Run';
import type { Shot } from '../run/View';
import './clock.css';
import { Draw, lamps } from './draw';
import { damp } from '../../engine/ease';
import { baseAt, CAMPS, floorAt, HOUR, px, pz, R, sOf } from './plan';
import { Fight, type FightPlan } from './fight';
import { Pack, setPack } from './foes';
import { Candles, Flowers, Grinder, Tree } from './grow';
import { airAt, newAir, Scene } from './scene';
import { Dial, Time } from './time';
import { Gate, Lift, Plates, round, Stones, straight, Wheel, type Top, type Work } from './works';
import { LIT, P, particles } from '../../engine/gfx/Particles';

const FIGHTS: FightPlan[] = [
  // the hall: guards, and nothing else to mind
  { s0: 75, s1: 103.5, y: 20, waves: [{ guard: 2 }, { guard: 3 }] },
  // the glasshouse: beetles that roll the whole length
  { s0: 193.5, s1: 222, y: 41, waves: [{ beetle: 1, guard: 1 }, { beetle: 2, guard: 1 }, { guard: 3, beetle: 1 }] },
  { s0: 264.5, s1: 289.5, y: 41, waves: [{ beetle: 3 }, { guard: 3, beetle: 1 }] },
  // the gallery: one bowman to learn on, then more of them
  { s0: 312, s1: 336, y: 50, waves: [{ bow: 1 }, { bow: 2 }] },
  { s0: 377, s1: 409, y: 56, waves: [{ bow: 2, guard: 1 }, { bow: 2, beetle: 1 }, { bow: 3, guard: 2 }] },
  { s0: 430.5, s1: 440, y: 56, waves: [{ bow: 2 }], open: true },
  // the gear well
  { s0: 500, s1: 539.5, y: 70, waves: [{ guard: 4, beetle: 1 }, { bow: 2, guard: 3, beetle: 1 }, { beetle: 3, guard: 3, bow: 1 }, { bell: 1, guard: 2 }] },
];

export class Clock extends Level {
  readonly parts: Part[] = [
    { name: m('The Hall'), camp: 'start' }, { name: m('The Glasshouse'), camp: 'camp:glass' }, { name: m('The Candle Gallery'), camp: 'camp:candle' }, { name: m('The Gear Well'), camp: 'camp:gear' },
  ];
  readonly air: Air = newAir();
  readonly time = new Time();
  readonly draw: Draw;
  readonly place: Scene;
  readonly works: Work[] = [];
  readonly gates: Gate[] = [];
  readonly fights: Fight[] = [];
  readonly pack: Pack;
  private grinders = [new Grinder(511, 70), new Grinder(528.5, 70)];
  private ground = 0;
  /** the creatures' share of time */
  private pace_ = 0.05;
  private dials: Dial[] = [];
  /** how far round the player has come */
  s = 2;
  /** what the player stands on, if it is one of ours */
  on: Top | null = null;
  private safe = { s: 2, y: 14 };
  private shot: Shot;
  private wide = false;
  private told = 0;

  constructor(run: Run) {
    super(run);
    this.draw = new Draw(run.scene);
    this.place = new Scene(run);
    this.shot = this.frame();
    this.pack = new Pack(run); setPack(run, this.pack);
    this.hall(); this.glass(); this.candle(); this.gear();
    for (const f of FIGHTS) {
      const g: [Gate, Gate] | null = f.open ? null : [new Gate(f.s0, f.y), new Gate(f.s1, f.y)];
      if (g) this.gates.push(...g);
      this.fights.push(new Fight(f, run, this.pack, g, () => this.won(f)));
    }
    this.cues = this.hints();
  }

  /** The lens for this screen: held upright, a wider one from nearer by (the tower is only so wide). */
  private frame(): Shot {
    this.wide = this.run.host.renderer.camera.aspect < 1;
    return this.wide ? { kind: 'tower', x: 0, z: 0, r: R, dist: 21, lift: 2.6, rise: 2.6, fov: 64, wide: 12.5 } : { kind: 'tower', x: 0, z: 0, r: R, dist: 19.5, lift: 2.2, rise: 2.3, fov: 41, wide: 17 };
  }

  // --- what stands where ------------------------------------------------------------------

  private dial(...a: ConstructorParameters<typeof Dial>): Dial { const d = new Dial(...a); this.dials.push(d); return d; }

  private hall(): void {
    // the bridge: broken at three, whole at nine
    const a = this.dial(3, 11.5, 3, 12, 46, 8, 22);
    this.works.push(new Wheel(23.5, 14, a, 3, 9, [9, 11.5], 1), new Stones(29, 41, 6, 14, 14, a, 4, 8.7));
    // the stair: fell at six; run it back to before
    const b = this.dial(1, 7, 6.5, 43, 76, 8, 28);
    this.works.push(new Wheel(48, 14, b, 1, 6.5, [1, 1.7], -1), new Stones(60, 72, 12, 14, 20, b, 5.8, 3.6));
    this.works.push(new Plates(105, 119, 20, 0));
    this.works.push(new Lift(straight(138, 20, 30), 13, 1, 'cage', 2.4));
    // the door on the left at the start: an hour ago it stood open
    this.gates.push(new Gate(-8, 14, 6, new Dial(1, 3, 3, -40, 12, 8, 24), 2.95, 2.45));
  }

  private glass(): void {
    const a = this.dial(0, 9, 0.2, 150, 206, 24, 56);
    this.works.push(new Wheel(166.5, 30, a, 0, 6, [6, 9], 1), new Tree(181.5, 30, 11, 9, a, 0.4, 5.8));
    // each flower opens as you would come to it, if you leave the wheel at six
    const b = this.dial(0, 12, 1.5, 216, 266, 30, 52), at = [0, 1, 2, 3, 4, 5].map((i) => ({ s: 234.6 + i * 4.9, y: 41 + [0, 0.7, 0.2, 1, 0.5, 0][i], hour: 6 + (234.6 + i * 4.9 - 226) / HOUR }));
    this.works.push(new Wheel(226, 41, b, 1, 9, [5.6, 6.4], 1, 2.7, false), new Flowers(at, b, 0.75));
    this.works.push(new Lift(straight(294, 41, 50), 12, 1, 'bean', 2.3));
  }

  private candle(): void {
    // they burn while you walk to them, so each stands a hop higher than you need it now
    const a = this.dial(0, 8, 7.6, 328, 380, 38, 66), at = [0, 1, 2, 3, 4, 5].map((i) => ({ s: 348.4 + i * 4.2, y: 51 + i, hour: 0.55 + (348.4 + i * 4.2 - 340) / HOUR }));
    this.works.push(new Wheel(340, 50, a, 0, 8, [0, 0.55], -1), new Candles(at, a, 1.25, 43));
    this.works.push(new Lift(straight(373.7, 56.25, 65), 10, -1, 'candle', 1.35));
    this.works.push(new Plates(411, 430, 56, 0, -0.35, 4.7));
  }

  private gear(): void {
    this.works.push(new Lift(round(488, 66, 9, 3.602, 0.4606), 17, 1, 'great', 1.7));
    this.works.push(new Lift(straight(544, 70, 84), 15, 1, 'cage', 2.4));
  }

  private hints(): Cue[] {
    const t = this.time, w = (i: number): Wheel => this.works[i] as Wheel, at = (a: number, b: number): boolean => this.s > a && this.s < b;
    return [
      { id: 'walk', when: () => this.run.part === 0 && this.run.t > 1.2 && at(-20, 21), done: () => t.on > 14 && t.back > 3, text: () => m('Walk right and time runs on. Walk left and it runs back') },
      { id: 'wheel', when: () => at(18, 30) && !w(0).done, done: () => w(0).done, text: () => m('The bridge stands at nine. Keep running on the wheel') },
      { id: 'back', when: () => at(43, 61) && !w(2).done, done: () => w(2).done, text: () => m('What fell gets up again: run left on this wheel') },
      { id: 'lift', when: () => at(133, 142) && this.run.player.pos.y < 24, done: () => this.run.player.pos.y > 27, text: () => m('Run right on the lift and it climbs') },
    ];
  }

  // --- setting up ------------------------------------------------------------------------------

  begin(i: number): void {
    const [, s, y] = CAMPS[i];
    this.pack.clear();
    this.fights.forEach((f) => { if (f.state === 'on' || f.plan.s0 > s) f.reset(f.plan.s0 < s); else f.reset(true); });
    this.s = s; this.on = null; this.safe = { s, y };
    this.time.h = (this.run.save.bag ??= {})[`h${i}`] ?? 3; this.time.flow = 0;
    for (const w of this.works) w.reset();
    for (const g of this.gates) g.dial?.reset();
    this.run.view.set(this.shot);
    this.settle(0);
  }
  /** (tests put the player somewhere) */
  jumpTo(s: number): void { this.s = s; this.on = null; }

  // --- each frame --------------------------------------------------------------------------------

  private settle(dt: number): void { const y = this.run.player.pos.y; for (const w of this.works) w.set(this.time, this.on, y, dt); }

  /** The player's steps, what they turn, and what carries the player. */
  private walk(dt: number): void {
    const p = this.run.player, now = sOf(p.pos.x, p.pos.z, this.s);
    let ds = now - this.s;
    if (Math.abs(ds) > 2.5 || p.dead) { this.s = now; this.on = null; ds = 0; }
    const on = this.on, turns = !!on?.tread && ds !== 0 && on.tread(ds);
    this.time.walk(ds, dt, turns ? on!.gear ?? 1 : 1);
    if (!turns) this.s = now;
    const y0 = p.pos.y;
    for (const w of this.works) { if (w instanceof Wheel) w.away = Math.abs(this.s - w.s) > 4 || Math.abs(y0 - w.y) > 5; }
    for (const c of this.dials) if (c.near(this.s, y0)) c.add(this.time.dh);
    for (const g of this.gates) if (g.dial?.near(this.s, p.pos.y)) g.dial.add(this.time.dh);
    this.settle(dt);
    let y = p.pos.y;
    if (on) { this.s += on.ds; y += on.dy; }
    // doors
    for (const g of this.gates) if (g.shut() && Math.abs(this.s - g.s) < 0.62 && y < g.y + g.h && y > g.y - 2) this.s = g.s + (this.s < g.s ? -0.62 : 0.62);
    // land on whatever is there
    this.on = null;
    if (p.vel.y <= 0.02 && !p.flying) {
      const drop = Math.max(0.56, -p.vel.y * dt * 1.6 + 0.15);
      let best: Top | null = null;
      for (const w of this.works) {
        if (this.s < w.s0 || this.s > w.s1 || y < w.y0 || y > w.y1 + 3) continue;
        for (const t of w.tops) if (t.on && Math.abs(this.s - t.s) < t.w + 0.26 && y <= t.y + 0.07 && y >= t.y - drop && (!best || t.y > best.y)) best = t;
      }
      if (best) {
        if (!p.onGround && p.vel.y < -7) this.run.sfx('flipDud', { x: p.pos.x, y: best.y, z: p.pos.z, vol: 0.35 });
        y = best.y; p.vel.y = 0; p.onGround = true; p.clearFall(); this.on = best;
      }
    }
    if (this.s !== now || y !== p.pos.y) { p.pos.x = px(this.s); p.pos.z = pz(this.s); p.pos.y = y; }
    if (p.onGround) { const f = floorAt(this.s, y); if (Math.abs(f - y) < 0.7) { this.safe.s = this.s; this.safe.y = f; } }
  }

  update(dt: number, real: number): void {
    const run = this.run, p = run.player;
    if ((run.host.renderer.camera.aspect < 1) !== this.wide) { this.shot = this.frame(); run.view.set(this.shot, 0.4); }
    this.walk(real);
    for (const g of this.gates) g.update(dt);
    this.voice(real);
    this.pack.s = this.s; this.pack.y = p.pos.y;
    this.breath(dt);
    this.pack.update(dt, this.time.flow, this.pace_);
    for (const f of this.fights) f.update(dt, this.s, p.pos.y);
    this.grind(dt);
    let big = null; for (const a of run.actors.list) if (a.kind.id === 'bell' && !a.dead) big = a;
    run.ui.foe(big ? m('The Quarter Bell') : null, big ? big.hp / big.maxHp : 0);
    airAt(p.pos.y, this.air);
    this.place.update(real, this.time, this.s, p.pos.y, run.view.shot?.kind === 'tower');
    this.paint(real);
  }

  /** The creatures' time: yours, while it runs on. A swing or a leap of yours gives them a little. */
  private breath(dt: number): void {
    const p = this.run.player, swing = this.run.host.renderer.swingAge() < 0.42 ? 0.8 : 0, up = !p.onGround && this.on === null ? 0.35 : 0;
    this.pace_ = damp(this.pace_, Math.max(0.04, this.time.flow, swing, this.time.flow < -0.1 ? 0 : up), 14, dt);
    // (what is beaten falls apart in its own time, and the bell has a clock of its own)
    for (const a of this.run.actors.list) { if (a.dead) a.update(this.run, dt * (1 - Math.min(1, this.pace_))); else if (a.kind.id === 'bell' && this.pace_ < 0.45 && this.time.flow >= 0) a.update(this.run, dt * (0.45 - this.pace_)); }
  }

  /** Whatever stands between the wheels while time runs. */
  private grind(dt: number): void {
    this.ground = Math.max(0, this.ground - dt);
    const run = this.run, p = run.player;
    for (const g of this.grinders) {
      g.update(this.time);
      if (Math.abs(g.s - this.s) > 40 || g.bite <= 0 || Math.abs(p.pos.y - g.y) > 9) continue;
      const pull = this.time.flow > 0 ? 1 : -1; // forwards they draw in, backwards they throw out
      for (const a of run.actors.list) {
        if (a.dead) continue;
        const s = this.pack.of(a), d = g.s - s;
        if (Math.abs(d) > 2.9 || a.pos.y > g.y + 0.5) continue;
        const q = s / R, v = Math.sign(d) * pull * g.bite * 16 * dt * (1.1 - a.kind.weight);
        a.vel.x += Math.cos(q) * v; a.vel.z += Math.sin(q) * v;
        a.n.mill = Math.max(0, (a.n.mill ?? 0) - dt);
        if (Math.abs(d) < 1 && a.n.mill <= 0 && pull > 0) { a.n.mill = 0.6; run.sfx('cog', { x: a.pos.x, y: a.my, z: a.pos.z }); run.actors.hit(a, { dmg: a.kind.id === 'bell' ? 9 : 10, x: px(g.s), z: pz(g.s), push: 3, lift: 8, heavy: true, from: 'world' }); }
      }
      if (this.ground <= 0 && pull > 0 && Math.abs(g.s - this.s) < 0.95 && p.pos.y < g.y + 0.4) { this.ground = 1; if (run.strike(2, px(g.s), pz(g.s), 4, 'Ground between two wheels')) run.sfx('cog'); p.vel.y = 7; }
    }
  }

  /** A fight is won: hearts, and a breath. */
  private won(f: FightPlan): void { this.hearts(f.waves.length > 3 ? 12 : 8); this.run.sfx('camp'); this.pack.arrows.length = 0; }
  hearts(hp: number): void {
    const p = this.run.player;
    p.hp = Math.min(20, p.hp + hp); if (p.hunger < 14) p.hunger = 14;
    for (let i = 0, n = particles.amount(10); i < n; i++) { const u = i / n * 6.28; particles.add({ kind: P.HEART, x: p.pos.x + Math.cos(u), y: p.pos.y + 0.6 + Math.random(), z: p.pos.z + Math.sin(u), vx: 0, vy: 0.7, vz: 0, life: 1.2, size: 0.22, r: 1, g: 0.16, b: 0.14, lit: LIT.SELF, outT: 0.5 }); }
  }

  /** Time takes hold, or lets go: you hear it. */
  private voice(dt: number): void {
    const w = this.time.way;
    if (w !== this.told) { if (w > 0 && this.told <= 0) this.run.sfx('turnOn', { vol: 0.5 }); else if (w < 0 && this.told >= 0) this.run.sfx('turnBack', { vol: 0.6 }); this.told = w; }
    void dt;
  }

  private paint(real: number): void {
    const d = this.draw, s = this.s, y = this.run.player.pos.y;
    d.begin(real);
    this.place.props(d, s, y, this.time);
    for (const w of this.works) if (w.s1 > s - 22 && w.s0 < s + 22 && w.y1 > y - 13 && w.y0 < y + 15) { d.plain(); d.light = lamps((w.s0 + w.s1) / 2); w.draw(d, this.time); }
    for (const g of this.gates) if (Math.abs(g.s - s) < 22 && Math.abs(g.y - y) < 15) { d.plain(); d.light = 0.7; g.draw(d); }
    for (const g of this.grinders) if (Math.abs(g.s - s) < 22 && Math.abs(g.y - y) < 14) { d.plain(); d.light = lamps(g.s); g.draw(d, this.time); }
    this.pack.draw(d); d.plain();
    d.glowAt(s, y + 1, R + 1.3, 2.3, 0.2, 0.15, 0.08); // (so that you stand out from the wall)
    d.end();
  }

  // --- what Run asks ------------------------------------------------------------------------------

  override ability(): boolean { this.place.ask = 2.2; this.run.sfx('hour', { vol: 0.5 }); const h = ((Math.floor(this.time.h) % 12) + 12) % 12 || 12; this.run.host.toast(m('{h} o\'clock in the tower', { h })); return true; }
  override get charged(): boolean { return true; }
  override readonly glyph = 'clock';
  override pace(): number { return this.pace_; }
  override mood(): { time: number } { this.heard.time = this.time.way; return this.heard; }
  private heard = { time: 0 };
  override bounds(): [number, number] { return [this.safe.y - 9, 166]; }
  override rescue(): Spot { const { s, y } = this.safe; return { x: px(s), y, z: pz(s), yaw: -s / R }; }
  override ready(i: number): boolean {
    const [, s, y] = CAMPS[i], p = this.run.player;
    return Math.abs(this.s - s) < 6 && Math.abs(p.pos.y - y) < 3 && p.onGround && this.fights.every((f) => f.state !== 'on' && (f.plan.s0 > s || f.state === 'done' || !!f.plan.open));
  }
  beaten(a: Actor): void { a.n.tok = 0; }
  dispose(): void { this.draw.dispose(); this.place.dispose(); }
}
void baseAt; void HOUR; export type { Msg };
