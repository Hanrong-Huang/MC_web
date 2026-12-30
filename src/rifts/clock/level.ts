// The Stopped Clocktower. You walk round a hollow tower and the hour walks with
// you (time.ts). Hall, glasshouse, candle gallery, gear well, and at the top the
// great face with its keeper. plan.ts says where the ground is, works.ts what
// the contraptions do; here they are put in their places, with the fights and
// the hints, and the player is carried by whatever moves under the feet.

import { m } from '../../i18n';
import type { Spot } from '../build';
import type { Actor } from '../run/Actors';
import { OUT } from '../run/Guide';
import { Level, type Air, type Cue, type Goal, type Part } from '../run/Level';
import type { RiftBoss } from '../run/Boss';
import type { Run } from '../run/Run';
import { KINDS } from './foes';
import type { Shot } from '../run/View';
import './clock.css';
import { Draw, lamps, T } from './draw';
import { damp } from '../../engine/ease';
import { CAMPS, floorAt, HOUR, px, pz, R, sOf, TOP, LAST } from './plan';
import { Face } from './face';
import { Fight, type FightPlan } from './fight';
import { Pack, setPack } from './foes';
import { Candles, Flowers, Grinder, Tree } from './grow';
import { airAt, newAir, Scene } from './scene';
import { Dial, Time } from './time';
import { Gate, Lift, Plates, round, Stones, straight, Wheel, type Top, type Work } from './works';
import { LIT, P, particles } from '../../engine/gfx/Particles';

/** what is hidden, and where: behind the door that was open an hour ago, over the tree, up the burnt candle, a seat back on the great wheel */
const TREATS: [number, number][] = [[-20, 14], [168, 43], [365.5, 63], [472.5, 71]];

const FIGHTS: FightPlan[] = [
  // the hall: guards, and nothing else to mind
  { s0: 75, s1: 103.5, y: 20, waves: [{ guard: 2 }, { guard: 3 }, { guard: 4 }] },
  // the glasshouse: beetles that roll the whole length
  { s0: 193.5, s1: 222, y: 41, waves: [{ beetle: 2, guard: 1 }, { beetle: 3, guard: 2 }, { guard: 4, beetle: 2 }] },
  { s0: 264.5, s1: 289.5, y: 41, waves: [{ beetle: 3 }, { guard: 3, beetle: 1 }, { guard: 4, beetle: 3 }] },
  // the gallery: one bowman to learn on, then more of them
  { s0: 312, s1: 336, y: 50, waves: [{ bow: 1 }, { bow: 2, guard: 1 }] },
  { s0: 377, s1: 409, y: 56, waves: [{ bow: 2, guard: 2 }, { bow: 2, beetle: 3 }, { bow: 3, guard: 4 }] },
  { s0: 430.5, s1: 440, y: 56, waves: [{ bow: 2 }], open: true },
  // the gear well
  { s0: 500, s1: 539.5, y: 70, waves: [{ guard: 4, beetle: 2 }, { bow: 3, guard: 4 }, { beetle: 4, guard: 3, bow: 2 }, { bell: 1, guard: 3 }] },
  // the last of them, before it goes quiet
  { s0: 654.5, s1: 674, y: 98, waves: [{ guard: 3, bow: 2 }, { beetle: 3, guard: 2, bow: 1 }] },
];

export class Clock extends Level {
  override readonly kinds = KINDS;
  readonly parts: Part[] = [
    { name: m('The Hall'), camp: 'start' }, { name: m('The Glasshouse'), camp: 'camp:glass' }, { name: m('The Candle Gallery'), camp: 'camp:candle' }, { name: m('The Gear Well'), camp: 'camp:gear' }, { name: m('The Great Face'), camp: 'camp:face' },
  ];
  readonly air: Air = newAir();
  readonly time = new Time();
  readonly draw: Draw;
  readonly place: Scene;
  readonly works: Work[] = [];
  readonly gates: Gate[] = [];
  readonly fights: Fight[] = [];
  readonly pack: Pack;
  readonly face: Face;
  /** up on the great face, seen from above */
  high = false;
  private leaving = 0;
  /** the camp last set up */
  private was = -1;
  private angle = 0;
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
    this.face = new Face(run, this.pack, (n) => this.hearts(n));
    const face = this.face;
    Object.defineProperty(this.parts[4], 'camp', { get: () => face.camp, enumerable: true });
    this.hall(); this.glass(); this.candle(); this.gear();
    for (const f of FIGHTS) {
      const g: [Gate, Gate] | null = f.open ? null : [new Gate(f.s0, f.y), new Gate(f.s1, f.y)];
      if (g) this.gates.push(...g);
      this.fights.push(new Fight(f, run, this.pack, g, () => this.won(f)));
    }
    for (const w of this.works) if (w instanceof Wheel) w.onDone = () => { run.sfx('camp', { vol: 0.7 }); run.ui.used(); };
    this.cues = this.hints();
  }

  /** The lens for this screen: held upright, a wider one from nearer by (the tower is only so wide). */
  private frame(): Shot {
    this.wide = this.run.host.renderer.camera.aspect < 1;
    if (this.high) return this.wide ? { kind: 'top', yaw: 0, dist: 26, pitch: -1.02, fov: 58, wide: 14 } : { kind: 'top', yaw: 0, dist: 21, pitch: -0.93, fov: 41, wide: 19 };
    return this.wide ? { kind: 'tower', x: 0, z: 0, r: R, dist: 21, lift: 2.6, rise: 2.6, fov: 64, wide: 12.5 } : { kind: 'tower', x: 0, z: 0, r: R, dist: 19.5, lift: 2.2, rise: 2.3, fov: 41, wide: 17 };
  }

  // --- what stands where ------------------------------------------------------------------

  private dial(...a: ConstructorParameters<typeof Dial>): Dial { const d = new Dial(...a); this.dials.push(d); return d; }

  private hall(): void {
    // the bridge: broken at three, whole at nine
    const a = this.dial(3, 11.5, 3, 12, 46, 8, 22, false);
    this.works.push(new Wheel(23.5, 14, a, 3, 9, [9, 11.5], 1), new Stones(29, 41, 6, 14, 14, a, 4, 8.7));
    // the stair: fell at six; run it back to before
    const b = this.dial(1, 7, 6.5, 43, 76, 8, 28, false);
    this.works.push(new Wheel(48, 14, b, 1, 6.5, [1, 1.7], -1), new Stones(60, 72, 12, 14, 20, b, 5.8, 3.6));
    this.works.push(new Plates(105, 119, 20, 0));
    this.works.push(new Lift(straight(138, 20, 30), 13, 1, 'cage', 2.8));
    // the door on the left at the start: an hour ago it stood open
    this.gates.push(new Gate(-8, 14, 6, new Dial(1, 3, 3, -40, 12, 8, 24), 2.95, 2.45));
  }

  private glass(): void {
    const a = this.dial(0, 9, 0.2, 150, 206, 24, 56, false);
    this.works.push(new Wheel(166.5, 30, a, 0, 6, [6, 9], 1), new Tree(181.5, 30, 11, a, 0.4, 5.8));
    // each flower opens as you would come to it, once the wheel has reached six
    const b = this.dial(0, 12, 1.5, 216, 266, 30, 52), at = [0, 1, 2, 3, 4, 5].map((i) => ({ s: 234.6 + i * 4.9, y: 41 + [0, 0.7, 0.2, 1, 0.5, 0][i], hour: 6 + (234.6 + i * 4.9 - 226) / HOUR }));
    this.works.push(new Wheel(226, 41, b, 1, 9, [5.8, 6.5], 1), new Flowers(at, b, 0.75));
    this.works.push(new Lift(straight(294, 41, 50), 12, 1, 'bean', 2.9));
  }

  private candle(): void {
    // they burn while you walk to them, so each stands a hop higher than you need it now
    const a = this.dial(0, 8, 7.6, 328, 380, 38, 66), at = [0, 1, 2, 3, 4, 5].map((i) => ({ s: 348.4 + i * 4.2, y: 51 + i, hour: 0.55 + (348.4 + i * 4.2 - 340) / HOUR }));
    this.works.push(new Wheel(340, 50, a, 0, 8, [0, 0.55], -1), new Candles(at, a, 1.25, 43));
    this.works.push(new Lift(straight(373.8, 56.25, 63), 10, -1, 'candle', 1.6));
    this.works.push(new Plates(411, 430, 56, 0, -0.2, 4.4));
  }

  private gear(): void {
    const big = new Lift(round(488, 66, 9, 3.602, 0.4606), 17, 1, 'cage', 1.7);
    big.hang({ s: 488, y: 66, r: 9 });
    this.works.push(big);
    this.works.push(new Lift(straight(544, 70, 84), 15, 1, 'cage', 2.8));
    this.works.push(new Lift(straight(605, 88, 98), 12, 1, 'cage', 2.9));
    // a bridge in two halves: one stood in the morning, the other stands at night
    const a = this.dial(2, 11, 6.5, 607, 656, 90, 108, false);
    this.works.push(new Wheel(613, 98, a, 2, 6.5, [2, 2.6], -1), new Stones(618, 630, 6, 98, 98, a, 5.6, 4.1), new Wheel(635, 98, a, 2, 9, [9, 11], 1), new Stones(640, 652, 6, 98, 98, a, 7, 8.8));
    // the last lift, up through the hatch
    this.works.push(new Lift(straight(LAST, 98, TOP), 16, 1, 'cage', 2.9));
  }

  /** Round the tower the way lies along the wall: a point a little ahead stands for it. */
  override goal(): Goal | null {
    const f = this.face, run = this.run, y = run.player.pos.y;
    if (f.state === 'won') return { id: 'out', text: OUT, at: { x: 0, y: TOP, z: -23 } };
    if (this.high) return f.state === 'wait' ? { id: 'face', text: m('Step onto the clock face'), at: { x: 0, y: TOP, z: 0 } } : null;
    if (this.fights.some((q) => q.state === 'on')) return { id: 'fight', text: m('Beat them all and the way opens') };
    const at = (s: number, h: number): { x: number; y: number; z: number } => ({ x: px(s), y: h, z: pz(s) });
    for (const w of this.works) if (w instanceof Wheel && !w.done && Math.abs(y - w.y) < 5 && this.s > w.s - 14 && this.s < w.s + 13) return { id: `wheel${w.s}`, text: m('Run on the wheel until its clock is green'), at: at(w.s, w.y), straight: true };
    const n = run.part + 1, last = n >= CAMPS.length, end = last ? LAST : CAMPS[n][1], s = Math.min(end, this.s + 11);
    return { id: `camp${n}`, text: last ? m('Up through the hatch, onto the clock face') : m('On to: {name}', { name: this.parts[n].name }), at: at(s, last || s === end ? (last ? y : CAMPS[n][2]) : y), left: Math.max(0, end - this.s), straight: true };
  }

  private hints(): Cue[] {
    const t = this.time, w = (i: number): Wheel => this.works[i] as Wheel, at = (a: number, b: number): boolean => this.s > a && this.s < b;
    return [
      { id: 'walk', when: () => this.run.part === 0 && this.run.t > 1.2 && at(-20, 21), done: () => t.on > 14 && t.back > 3, text: () => m('Walk right and time runs on. Walk left and it runs back') },
      { id: 'wheel', when: () => at(18, 30) && !w(0).done, done: () => w(0).done, text: () => m('The bridge stands at nine. Keep running on the wheel') },
      { id: 'back', when: () => at(43, 61) && !w(2).done, done: () => w(2).done, text: () => m('What fell gets up again: run left on this wheel') },
      { id: 'tree', when: () => this.run.part === 1 && at(160, 178) && this.run.player.pos.y < 34 && !w(6).done, done: () => w(6).done, text: () => m('A seed, and a wheel. Give it time') },
      { id: 'hour', when: () => at(221, 236) && this.run.player.pos.y > 38, done: () => at(244, 300), text: () => m('Each flower has its hour. Wind to six, then run') },
      { id: 'still', when: () => this.fights[0].state === 'on', done: () => this.fights[0].state === 'done', text: () => m('Their time is yours: stand still and they all but stop') },
      { id: 'arrow', when: () => this.pack.arrows.length > 0, done: () => this.pack.seen.home > 1, text: () => m('An arrow: walk left, and it flies back') },
      { id: 'wax', when: () => at(335, 347) && !w(11).done && this.run.player.pos.y < 58, done: () => w(11).done, text: () => m('Burnt down. Run left and they grow again') },
      { id: 'mill', when: () => this.fights[6].state === 'on', done: () => this.fights[6].wave > 1, text: () => m('Walk right and the wheels draw them in. Jump over') },
      { id: 'halves', when: () => at(608, 640) && this.run.player.pos.y > 95 && !w(18).done && !w(20).done, done: () => w(20).done, text: () => m('One half stood in the morning, the other stands at night') },
      { id: 'noon', when: () => !!this.face.keeper && !this.face.keeper.open && this.face.keeper.phase > 0 && (this.face.keeper.glances > 0 || this.face.keeper.t > 2), done: () => (this.face.keeper?.log.opens ?? 0) > 1, text: () => m('Run round the face against the clock, back to before his armour') },
      { id: 'bare', when: () => !!this.face.keeper?.open && this.face.keeper.phase === 1, done: () => (this.face.keeper?.log.hits ?? 0) > 5, text: () => m('Now he can be hurt') },
      { id: 'seal', when: () => this.face.boss.spent, done: () => this.face.state === 'won', text: (touch) => (touch ? m('Tap to throw the orb of light') : m('Attack to throw the orb of light')) },
      { id: 'lift', when: () => at(133, 142) && this.run.player.pos.y < 24, done: () => this.run.player.pos.y > 27, text: () => m('Run right on the lift and it climbs') },
    ];
  }

  // --- setting up ------------------------------------------------------------------------------

  begin(i: number): void {
    const [, s, y] = CAMPS[i];
    this.pack.clear();
    this.fights.forEach((f) => { if (f.state === 'on' || f.plan.s0 > s) f.reset(f.plan.s0 < s); else f.reset(true); });
    // (reached on foot: the hour goes on; it is where another try starts)
    const bag = this.run.save.bag ??= {}, came = this.run.view.shot?.kind === 'tower' && Math.abs(this.s - s) < 7 && Math.abs(this.run.player.pos.y - y) < 3 && i > this.was;
    if (came) bag[`h${i}`] = this.time.h; else { this.time.h = bag[`h${i}`] ?? 3; this.time.flow = 0; this.s = s; }
    this.was = i; this.on = null; this.safe = { s, y };
    for (const w of this.works) w.reset();
    for (const g of this.gates) g.dial?.reset();
    this.face.begin();
    this.high = i === 4 && this.face.camp === 'camp:dial'; this.leaving = 0;
    if (!came) this.run.view.set(this.shot = this.frame());
    this.settle(0);
  }
  /** (tests put the player somewhere) */
  jumpTo(s: number): void { this.s = s; this.on = null; }

  // --- each frame --------------------------------------------------------------------------------

  private settle(dt: number): void { const y = this.run.player.pos.y; for (const w of this.works) w.set(this.time, this.on, y, dt); }

  /** The player's steps, what they turn, and what carries the player. */
  private walk(dt: number): void {
    if (this.high) { this.stroll(dt); return; }
    const p = this.run.player, now = sOf(p.pos.x, p.pos.z, this.s);
    let ds = now - this.s;
    if (Math.abs(ds) > 2.5 || p.dead) {
      // (put back after a fall: the hour goes back with you, as if you had walked)
      for (const c of this.dials) if (p.pos.y > c.y0 && p.pos.y < c.y1) c.walk(this.s, now);
      this.s = now; this.on = null; ds = 0;
    }
    const on = this.on, turns = !!on?.tread && ds !== 0 && on.tread(ds);
    this.time.walk(ds, dt, turns ? on!.gear ?? 1 : 1);
    const was = now - ds;
    if (!turns) this.s = now;
    const y0 = p.pos.y;
    for (const w of this.works) { if (w instanceof Wheel) w.away = Math.abs(this.s - w.s) > 4 || Math.abs(y0 - w.y) > 5; }
    for (const c of this.dials) if (turns) { if (c.near(this.s, y0)) c.wind(this.time.dh); } else if (y0 > c.y0 && y0 < c.y1) c.walk(was, this.s);
    for (const g of this.gates) if (g.dial && y0 > g.dial.y0 && y0 < g.dial.y1) g.dial.walk(was, this.s);
    this.time.at = this.s;
    this.settle(dt);
    let y = p.pos.y;
    if (on) { this.s += on.ds; y += on.dy; if (turns && on.mid) { const off = on.s - this.s, k = Math.abs(ds) * 0.7; this.s += Math.max(-k, Math.min(k, off)); } }
    // doors
    for (const g of this.gates) if (g.shut() && Math.abs(this.s - g.s) < 0.62 && y < g.y + g.h && y > g.y - 2) this.s = g.s + (this.s < g.s ? -0.62 : 0.62);
    // (nothing lies beyond the last cage: its far side is shut)
    if (y > 97 && this.s > LAST + 2.7 && this.s < LAST + 6) this.s = LAST + 2.7;
    // land on whatever is there
    this.on = null;
    if (p.vel.y <= 0.02 && !p.flying) {
      const drop = Math.max(0.56, -p.vel.y * dt * 1.6 + 0.15);
      let best: Top | null = null;
      for (const w of this.works) {
        if (this.s < w.s0 || this.s > w.s1 || y < w.y0 || y > w.y1 + 3) continue;
        for (const t of w.tops) if (t.on && Math.abs(this.s - t.s) < t.w + 0.4 && y <= t.y + 0.07 && y >= t.y - drop && (!best || t.y > best.y)) best = t;
      }
      if (best) {
        if (!p.onGround && p.vel.y < -7) this.run.sfx('flipDud', { x: p.pos.x, y: best.y, z: p.pos.z, vol: 0.35 });
        y = best.y; p.vel.y = 0; p.onGround = true; p.clearFall(); this.on = best;
      }
    }
    if (this.s !== now || y !== p.pos.y) { p.pos.x = px(this.s); p.pos.z = pz(this.s); p.pos.y = y; }
    if (p.vel.y < -4) p.clearFall(); // (a fall costs what `rescue` takes, not bones)
    if (p.onGround) { const f = floorAt(this.s, y); if (Math.abs(f - y) < 0.7) { this.safe.s = this.s; this.safe.y = f; } }
  }

  /** On the great face: free to go anywhere. Round it with the clock is on, against it is back. */
  private stroll(dt: number): void {
    const p = this.run.player, a = Math.atan2(p.pos.x, -p.pos.z), r = Math.hypot(p.pos.x, p.pos.z);
    let d = a - this.angle; if (d > Math.PI) d -= Math.PI * 2; else if (d < -Math.PI) d += Math.PI * 2;
    this.angle = a;
    this.time.walk(Math.abs(d) > 0.6 || p.dead ? 0 : d * R * Math.min(1, r / 9), dt);
    // (the hatch you came up by is shut again)
    if (r > R - 3 && p.pos.y < TOP && p.pos.y > TOP - 2 && p.vel.y <= 0) { p.pos.y = TOP; p.vel.y = 0; p.onGround = true; p.clearFall(); }
    this.safe.s = sOf(0, 1, LAST); this.safe.y = TOP;
  }

  /** Through the hatch: the camera rises over you. */
  private climb(): void {
    this.high = true; this.on = null;
    this.run.view.set(this.shot = this.frame());
    this.run.sfx('hour', { pitch: -7, vol: 0.7 });
  }

  update(dt: number, real: number): void {
    const run = this.run, p = run.player;
    if ((run.host.renderer.camera.aspect < 1) !== this.wide) { this.shot = this.frame(); run.view.set(this.shot, 0.4); }
    this.walk(real);
    if (!this.high && p.pos.y > TOP - 0.08 && !p.dead) this.climb();
    if (this.s > 545 && p.pos.y > 80) { this.face.walk(this.s); if (this.high) this.face.update(dt, real); }
    this.out(real); this.treats(real);
    for (const g of this.gates) g.update(dt);
    if (!this.high) this.voice(real);
    this.pack.s = this.s; this.pack.y = p.pos.y;
    this.breath(dt);
    this.pack.update(dt, this.time.flow, this.pace_);
    for (const f of this.fights) f.update(dt, this.s, p.pos.y);
    this.grind(dt);
    let big = null; for (const a of run.actors.list) if (a.kind.id === 'bell' && !a.dead) big = a;
    const b = this.face.boss, boss = this.face.state === 'fight';
    run.ui.foe(boss ? b.name : big ? m('The Quarter Bell') : null, boss ? b.hp / b.maxHp : big ? big.hp / big.maxHp : 0);
    airAt(p.pos.y, this.air);
    if (this.high) this.face.tint(this.air, real);
    else if (this.face.boss.omen > 0 && p.pos.y > 80) { const k = 1 - this.face.boss.omen * 0.5; this.air.ambient.multiplyScalar(k); this.air.sky.multiplyScalar(k); } // (it gets dark on the way up)
    this.place.update(real, this.time, this.s, p.pos.y, run.view.shot?.kind === 'tower');
    this.paint(real);
  }

  /** The creatures' time: yours, while it runs on. A swing or a leap of yours gives them a little. */
  private breath(dt: number): void {
    if (this.high) { this.pace_ = 1; return; }
    // (in a fight it never quite stands: slow motion you hold, not a halt. A combo
    // carries it along evenly, whatever your feet do between two blows)
    const p = this.run.player, fight = this.fights.some((f) => f.state === 'on'), swing = this.run.combat.age < 0.6 ? 0.62 : 0, up = !p.onGround && this.on === null ? 0.4 : 0;
    const want = Math.max(fight ? 0.22 : 0.04, Math.min(1, Math.abs(this.time.flow) * (this.time.flow < 0 ? 0.35 : 1)), swing, up);
    this.pace_ = damp(this.pace_, want, want > this.pace_ ? 9 : 5, dt);
    // (what comes up or falls apart does so in its own time, and the bell has a clock of its own)
    for (const a of this.run.actors.list) { if (a.dead || a.age < 0.36) a.update(this.run, dt * (1 - Math.min(1, this.pace_)), 0); else if (a.kind.id === 'bell' && this.pace_ < 0.45 && this.time.flow >= 0) a.update(this.run, dt * (0.45 - this.pace_), 0); }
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
    if (this.high) { this.face.draw(d, this.run.t); d.end(); return; }
    this.place.props(d, s, y, this.time);
    for (const w of this.works) if (w.s1 > s - 22 && w.s0 < s + 22 && w.y1 > y - 13 && w.y0 < y + 15) { d.plain(); d.light = lamps((w.s0 + w.s1) / 2); w.draw(d, this.time); }
    for (const g of this.gates) if (Math.abs(g.s - s) < 22 && Math.abs(g.y - y) < 15) { d.plain(); d.light = 0.7; g.draw(d); }
    for (const g of this.grinders) if (Math.abs(g.s - s) < 22 && Math.abs(g.y - y) < 14) { d.plain(); d.light = lamps(g.s); g.draw(d, this.time); }
    const bag = this.run.save.bag, bob = this.run.t * 1.4;
    TREATS.forEach(([q, h], i) => { if (bag?.[`treat${i}`] || Math.abs(q - s) > 22 || Math.abs(h - y) > 14) return; d.plain(); d.light = 1; d.glowing = 0.4; d.gear(T.brass, q, h + 1.1 + Math.sin(bob) * 0.12, R, 0.5, 0.2, bob); d.glowAt(q, h + 1.1, R - 0.3, 1.5, 0.9, 0.62, 0.22, 2); });
    this.pack.draw(d); d.plain();
    d.glowAt(s, y + 1.25, R + 1.6, 1.2, 0.13, 0.1, 0.06); // (so that you stand out from the wall; small enough not to be cut by the floor)
    d.end();
  }

  /** Something hidden: four yellow hearts, each once a run. */
  private treats(dt: number): void {
    const p = this.run.player, bag = this.run.save.bag ??= {};
    TREATS.forEach(([s, y], i) => {
      if (bag[`treat${i}`] || Math.abs(this.s - s) > 1.2 || Math.abs(p.pos.y - y) > 1.6 || p.dead || this.high) return;
      bag[`treat${i}`] = 1;
      p.addEffect('absorption', 240, 1); p.hp = 20;
      this.run.sfx('camp'); this.run.host.toast(m('Four yellow hearts, for looking around'));
      for (let n = 0; n < 24; n++) { const u = Math.random() * 6.28, v = 1 + Math.random() * 3; particles.add({ kind: P.DOT, x: px(s), y: y + 0.8, z: pz(s), vx: Math.cos(u) * v, vy: 1 + Math.random() * 3, vz: Math.sin(u) * v, life: 0.9, size: 0.2, grow: 0.03, r: 1, g: 0.8, b: 0.35, add: true, lit: LIT.SELF, drag: 1.5, outT: 0.5 }); }
    });
    void dt;
  }

  /** Into the light on the ledge, once he is beaten. */
  private out(dt: number): void {
    if (this.leaving > 0) { if ((this.leaving -= dt) <= 0) this.run.finish(); return; }
    if (this.face.stood < 0.35 || this.face.state !== 'won') return;
    this.leaving = 3.2;
    const s = Math.round(this.run.save.time);
    this.run.sfx('title');
    this.run.ui.title(m('The clocks are going again'), m('{time}, longest combo {n}', { time: `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`, n: this.run.combat.tally.best }));
  }

  // --- what Run asks ------------------------------------------------------------------------------

  override ability(): boolean { this.place.ask = 2.2; this.run.sfx('hour', { vol: 0.5 }); const h = ((Math.floor(this.time.h) % 12) + 12) % 12 || 12; this.run.host.toast(m('{h} o\'clock in the tower', { h })); return true; }
  override get charged(): boolean { return true; }
  override readonly glyph = 'clock';
  override readonly par: [number, number] = [1080, 3];
  override pace(): number { return this.pace_; }
  override get boss(): RiftBoss { return this.face.boss; }
  override mood(): { time: number } { const k = this.face.keeper; this.heard.time = k ? k.pull : this.time.way; return this.heard; }
  private heard = { time: 0 };
  override bounds(): [number, number] { return [this.safe.y - 9, 166]; }
  override rescue(): Spot { if (this.high) return { x: 0, y: TOP, z: 15, yaw: 0 }; const { s, y } = this.safe; return { x: px(s), y, z: pz(s), yaw: -s / R }; }
  override ready(i: number): boolean {
    const [, s, y] = CAMPS[i], p = this.run.player;
    return Math.abs(this.s - s) < 6 && Math.abs(p.pos.y - y) < 3 && p.onGround && this.fights.every((f) => f.state !== 'on' && (f.plan.s0 > s || f.state === 'done' || !!f.plan.open));
  }
  beaten(a: Actor): void { a.n.tok = 0; }
  dispose(): void { this.face.dispose(); this.pack.clear(); this.draw.dispose(); this.place.dispose(); }
}
