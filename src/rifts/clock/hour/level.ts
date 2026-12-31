// The thirteenth hour, the other side of the clocktower: down through the tower
// from under its face. Nothing here is broken and nobody fights. Time goes by
// your steps instead: to the right it runs on, to the left it runs back, and it
// stands while you stand, and while you are in the air. So walking one way and
// hopping the other moves the hour and not you; that is all there is to know.
// At the foot of the tower one hour more than twelve keeps just ahead of you.

import { m, type Msg } from '../../../i18n';
import { clamp01, damp, smooth } from '../../../engine/ease';
import { P, LIT, particles } from '../../../engine/gfx/Particles';
import type { Spot } from '../../build';
import type { Cast } from '../../folk/cast';
import { THIRTEENTH } from '../../folk/items';
import { GateFX, K as G } from '../../gate/GateFX';
import { OUT } from '../../run/Guide';
import { Level, type Air, type Cue, type Flight, type Goal, type Part } from '../../run/Level';
import { Chips } from '../../run/Manner';
import type { Run } from '../../run/Run';
import type { Shot } from '../../run/View';
import '../clock.css';
import { Draw, lamps, T } from '../draw';
import { bayAt } from '../map';
import { HOUR, lookAt, px, pz, R, ROUND, sOf, WALL } from '../plan';
import { airAt, newAir, Scene } from '../scene';
import { Time } from '../time';
import { Gate, type Top } from '../works';
import { hourCast } from './folk';
import { CAMPS, GROUND, groundAt, ROOMS, STOREYS, type Room } from './plan';
import { Belt, Bob, Door, Ferry, Hoist, Span, Wax, type Piece } from './works';

/** a run, blocks a second: time at its usual pace */
const PACE = 4.3;
/** it is this near when you have caught up with it */
const CATCH = 1.25;
/** the last hour's two tries: how fast it goes by your steps, and how far ahead it starts */
const CHASE: [gear: number, ahead: number][] = [[1, HOUR], [2.2, HOUR * 1.12]];
/** how much it shows of the tower's own lamps */
const FAR = 21;

export class Hour extends Level {
  readonly manner = new Chips(this.run, { cut: 0xe9e2d0, charged: 0xd9a441, counter: 0x86b7c4, bits: [0xb98a3e, 0x8a6430, 0x5b5148], dust: 0xcfc6b4, sparks: true });
  override readonly made = 'metal';
  /** (no button does it here) */
  override readonly glyph = '';
  override readonly par: [number, number] = [420, 6];
  override readonly prize = { item: THIRTEENTH, note: m('It counts your blows. The thirteenth rings out, and everybody near stands still for a moment'), clue: 'clue:thirteen' };
  readonly parts: Part[] = [
    { name: m('Under the Great Face'), camp: 'start' }, { name: m('The Way Back'), camp: 'camp:back' }, { name: m('Early\'s Hour'), camp: 'camp:early' }, { name: m('The Long Way Down'), camp: 'camp:long' }, { name: m('One Hour More'), camp: 'camp:hour' },
  ];
  readonly air: Air = newAir();
  /** (the light on the wall shows it) */
  readonly time = new Time();
  readonly draw = new Draw(this.run.scene);
  readonly place = new Scene(this.run);
  readonly pieces: Piece[] = [];
  /** the two doors Early opens */
  readonly doors = [new Gate(21, 68), new Gate(44, 68)];
  /** Early on the third storey: where she is, the clocks she goes by, what she has done */
  readonly girl = { s: 17.6, child: 12, grown: 0, through: false, turned: false, held: 0, up: false };
  /** how old she is: 0 a child .. 3 old (folk.ts) */
  years = 2.6;
  /** how far round, and on which storey */
  s = 2; n = 0;
  on: Top | null = null;
  /** blocks walked either way, and in the air (tests, hints) */
  readonly did = { on: 0, back: 0, air: 0, falls: 0 };
  room: Room = ROOMS[0];
  /** seconds in each room so far */
  readonly spent: Record<string, number> = {};
  /** the last hour: where it is, and which try it is (2: caught) */
  readonly last = { s: HOUR, k: 0, slide: 0, from: 0, to: 0, shown: 0, struck: 0, next: 0 };
  private fx: GateFX | null = null;
  private feet = true;
  private tick = 0;
  private told = 0;
  private flow = 0;
  private shot: Shot;
  private wide = false;
  private going = false;
  private lost_ = false;

  constructor(run: Run) {
    super(run);
    this.shot = this.frame();
    const step = (a: number, b: number) => (t: number): number => smooth(clamp01((t - a) / (b - a)));
    // under the face: a door that comes up as you come, a boat, a door that goes down as you come, stones that won't wait
    this.pieces.push(
      new Door(17, 100, 0, [-20, 18], [0, 9, 0], step(0, 9)),
      new Ferry(22, 38, 100, 2.3, 3.5),
      new Door(60, 100, 0, [45, 61], [0, 11, 0], (t) => 1 - step(4.5, 9)(t)),
      new Span(66, 80, 6, 100, 0, [62.8, 81.4], [0, 16, 0], (t, i) => 1 - (t - 3.4 - 1.45 * i) / 3.4),
    );
    // back: a bridge that mends, a lift with a roller, and a door that wants it later than the bridge does
    this.pieces.push(
      new Span(60, 74, 6, 84, 1, [59, 84.5], [-10, 0, 0], (t, i) => (-t - 0.4 - (5 - i) * 0.9) / 3.6),
      new Hoist(48.3, 2.1, 84, 89, 8),
      new Span(28, 38, 4, 89, 1, [16.4, 44.6], [-13, 0, 0], (t, i) => (-t - 0.2 - (3 - i) * 0.6) / 2.4),
      new Door(17, 89, 1, [16.4, 44.6], [-13, 0, 0], (t) => step(-7.5, -3.5)(t)),
    );
    // Early's storey, and the pendulum
    this.pieces.push(new Bob(59, 77.1, 12, 0.7, 2.2, 2, [45.5, 72], 0.1));
    // the long way: wax to stand on, and a floor that runs against you
    this.pieces.push(new Wax(68, 1.75, 52, 52.5, 58, 9), new Belt(32, 44, 58));
    this.cues = this.hints();
  }

  private frame(): Shot {
    this.wide = this.run.host.renderer.camera.aspect < 1;
    return this.wide ? { kind: 'tower', x: 0, z: 0, r: R, dist: 21, lift: 2.6, rise: 2.6, fov: 64, wide: 12.5 } : { kind: 'tower', x: 0, z: 0, r: R, dist: 19.5, lift: 2.2, rise: 2.3, fov: 41, wide: 17 };
  }

  // --- what to do, and what helps ----------------------------------------------------------------------

  override goal(): Goal | null {
    const at = (s: number, y: number): { x: number; y: number; z: number } => ({ x: px(s), y, z: pz(s) });
    if (this.last.k >= 2) return { id: 'out', text: OUT, at: at(this.last.s, 36) };
    if (this.n === 4) return { id: 'hour', text: m('Catch up with the thirteenth hour'), at: at(this.s + Math.min(11, this.last.s - this.s), 36), left: Math.max(0, this.last.s - this.s) };
    const q = STOREYS[this.n], end = (q.out![0] + q.out![1]) / 2, left = Math.abs(end - this.s), s = this.s + q.dir * Math.min(10, left);
    return { id: `down${this.n}`, text: q.dir > 0 ? m('To the right, and down') : m('To the left, and down'), at: at(s, this.run.player.pos.y), left };
  }

  private hints(): Cue[] {
    const inn = (id: string, secs: number) => (): boolean => this.room.id === id && (this.spent[id] ?? 0) > secs, out = (id: string) => (): boolean => ROOMS.indexOf(this.room) > ROOMS.findIndex((r) => r.id === id);
    const cue = (id: string, room: string, secs: number, text: Msg): Cue => ({ id, when: inn(room, secs), done: out(room), text: () => text });
    return [
      { id: 'walk', when: () => this.room.id === 'door' && this.run.t > 1.5, done: out('door'), text: () => m('Time goes by your steps here. To the right it runs on, to the left it runs back. Stand still, and so does time') },
      cue('ferry', 'ferry', 7, m('It goes when you walk on it, and much faster than you')),
      cue('shut', 'shut', 9, m('Only steps count. In the air no time goes by')),
      cue('fall', 'fall', 12, m('They fall as you walk. Jump from one to the next')),
      cue('mend', 'mend', 6, m('To the left time runs back. What fell is up there again')),
      cue('hoist', 'hoist', 8, m('Step onto the rollers and walk on the spot')),
      cue('pump', 'pump', 16, m('The bridge wants it earlier, the door wants it later. In here you can make it later again')),
      cue('pump2', 'pump', 40, m('Walk to the right and hop to the left: the hour moves on, and you stay where you are')),
      cue('child', 'child', 10, m('Early could get through the hole if she were smaller. She is as old as the hour')),
      cue('beam', 'beam', 12, m('The bar is too heavy for a child, and for an old woman. What is there in between?')),
      cue('beam2', 'beam', 30, m('While she holds the bar, don\'t change the hour: come to the door in jumps')),
      cue('swing', 'swing', 9, m('Your steps swing it. Take a few to and fro until it hangs beside you')),
      cue('wax', 'wax', 10, m('To the left it grows. When you come to its edge, hop back to the right')),
      cue('belt', 'belt', 7, m('The floor runs just as fast as you walk. It can\'t do that while you are in the air')),
      { id: 'hour1', when: () => this.n === 4 && this.last.k === 0 && (this.spent.hour ?? 0) > 14, done: () => this.last.k > 0, text: () => m('It walks when you walk. It can\'t jump') },
      { id: 'hour2', when: () => this.n === 4 && this.last.k === 1 && this.last.next > 12, done: () => this.last.k > 1, text: () => m('Now it goes faster than you. In both directions') },
    ];
  }

  // --- setting up -------------------------------------------------------------------------------------------

  begin(i: number): void {
    const [, s, y] = CAMPS[i];
    this.s = s; this.n = i; this.on = null; this.feet = true; this.flow = 0; this.lost_ = false;
    this.time.h = 12 + s / HOUR; this.time.flow = 0;
    for (const q of this.pieces) q.reset();
    if (i <= 2) this.away(false); else this.away(true);
    this.room = this.find(s, y); this.tick = 0;
    if (i < 4 || this.last.k < 2) { Object.assign(this.last, { s: HOUR, k: 0, slide: 0, shown: 0, struck: 0, next: 0 }); this.place.alive = 0; }
    if (this.run.save.bag?.paid) { this.last.k = 2; this.last.struck = 13; this.place.alive = 999; }
    this.going = false;
    this.run.view.set(this.shot = this.frame());
  }
  override pass(): void { /* everything goes on as it is */ }
  /** Early's doors: as they were, or behind you for good. */
  private away(done: boolean): void {
    Object.assign(this.girl, { s: done ? 41.4 : 17.6, child: 12, grown: 0, through: done, turned: done, held: 0, up: done });
    for (const g of this.doors) { g.want = done ? 1 : 0; g.k = g.want; }
  }
  /** (tests put the player somewhere) */
  jumpTo(s: number, n = this.n): void { this.s = s; this.n = n; this.on = null; this.feet = false; }

  private find(s: number, y: number): Room { return ROOMS.find((r) => r.n === this.n && s >= r.s0 && s < r.s1) ?? this.room ?? ROOMS[0]; void y; }

  // --- each frame ------------------------------------------------------------------------------------------------

  update(dt: number, real: number): void {
    const run = this.run, p = run.player;
    if ((run.host.renderer.camera.aspect < 1) !== this.wide) { this.shot = this.frame(); run.view.set(this.shot, 0.4); }
    this.walk(real);
    this.early(real);
    if (this.n === 4) this.chase(real);
    this.room = this.find(this.s, p.pos.y);
    if (run.host.playing() && !p.dead) this.spent[this.room.id] = (this.spent[this.room.id] ?? 0) + real;
    airAt(p.pos.y, this.air);
    this.tint(real);
    this.place.low = 0.16 + 0.2 * Math.min(1, Math.abs(this.time.flow));
    this.place.update(real, this.time, this.s, p.pos.y, run.view.shot?.kind === 'tower');
    this.leave(real);
    this.paint(real);
    void dt;
  }

  /** Where the player's steps lead, and what they set going. */
  private walk(dt: number): void {
    const p = this.run.player, was = this.s, now = sOf(p.pos.x, p.pos.z, was), far = Math.abs(now - was) > 2.5;
    let y = p.pos.y, on = far || p.dead ? null : this.on;
    this.s = now;
    // steps: on your feet before, and not off them by a jump
    const ds = far || p.dead ? 0 : now - was, step = this.feet && p.vel.y < 0.4 && !p.flying ? ds : 0;
    if (!step && ds) this.did.air += Math.abs(ds); else if (ds > 0) this.did.on += ds; else this.did.back -= ds;
    for (const q of this.pieces) {
      const used = step ? q.feel(step, was, this.n, on) : 0;
      q.set();
      if (used && q.tread && on && q.tops.includes(on)) this.s -= used;
      if (q.heard && Math.abs((q.s0 + q.s1) / 2 - this.s) < 26 && q.n === this.n) this.run.sfx(q.heard === 'gate' ? 'cog' : 'crack', { x: px((q.s0 + q.s1) / 2), y, z: pz((q.s0 + q.s1) / 2), vol: q.heard === 'gate' ? 0.5 : 0.3 });
    }
    if (step && this.n === 2) { const g = this.girl; if (was < 21) g.child = Math.max(0, Math.min(12, g.child + step)); else if (was < 45) g.grown = Math.max(0, Math.min(16, g.grown + step)); }
    if (step && this.n === 4 && this.last.k < 2 && !this.last.slide) this.last.s += step * CHASE[this.last.k][0];
    this.hour(step, dt);
    if (on) { this.s += on.ds; y += on.dy; }
    // doors (nobody gets past one between two frames either)
    for (const g of [...this.doors, ...this.pieces.map((q) => q.gate)]) if (g && g.shut() && y < g.y + g.h && y > g.y - 2 && (Math.abs(this.s - g.s) < 0.62 || (was - g.s) * (this.s - g.s) < 0)) this.s = g.s + (was < g.s ? -0.62 : 0.62);
    // land on whatever is there
    this.on = null;
    if (p.vel.y <= 0.02 && !p.flying) {
      const drop = Math.max(0.56, -p.vel.y * dt * 1.6 + 0.15);
      let best: Top | null = null;
      for (const q of this.pieces) {
        if (this.s < q.s0 || this.s > q.s1 || y < q.y0 || y > q.y1 + 3) continue;
        for (const t of q.tops) if (t.on && Math.abs(this.s - t.s) < t.w + 0.3 && y <= t.y + 0.07 && y >= t.y - drop && (!best || t.y > best.y)) best = t;
      }
      if (best) {
        if (!p.onGround && p.vel.y < -7) this.run.sfx('flipDud', { x: p.pos.x, y: best.y, z: p.pos.z, vol: 0.35 });
        y = best.y; p.vel.y = 0; p.onGround = true; p.clearFall(); this.on = best;
      }
    }
    if (this.s !== now || y !== p.pos.y) { p.pos.x = px(this.s); p.pos.z = pz(this.s); p.pos.y = y; }
    if (p.vel.y < -4) p.clearFall();
    this.feet = p.onGround;
    // down to the next storey by its hole; anywhere else it is a fall, and costs nothing
    const q = STOREYS[this.n];
    if (this.lost_ || p.dead || y > q.y - 4.6) return;
    if (q.out && this.s > q.out[0] - 1.5 && this.s < q.out[1] + 1.5) { this.n++; this.on = null; return; }
    if (this.n < 4 && y < q.y - 7) this.fell();
  }

  /** Back to where the room begins, with its hour as it was. */
  private fell(): void {
    this.lost_ = true; this.did.falls++;
    const r = this.room, [s, y] = r.back;
    void this.run.back({ x: px(s), y, z: pz(s), yaw: -s / R, up: 1 }, 0);
    setTimeout(() => { this.lost_ = false; }, 260);
    for (const q of this.pieces) if (q.n === this.n || q.own) q.reset();
    if (this.n === 2 && r.id !== 'swing') return;
  }

  /** The hour the tower shows, the tick of your steps, and which way it goes. */
  private hour(step: number, dt: number): void {
    const t = this.time;
    t.h += step / HOUR; t.dh = step / HOUR; t.w += step / PACE;
    this.flow = damp(this.flow, dt > 0 ? Math.max(-1.3, Math.min(1.3, step / dt / PACE)) : 0, 14, dt);
    t.flow = Math.abs(this.flow) < 0.02 ? 0 : this.flow;
    const way = t.flow > 0.35 ? 1 : t.flow < -0.35 ? -1 : 0;
    t.way = way as -1 | 0 | 1;
    if (way && way !== this.told) { this.run.sfx(way > 0 ? 'turnOn' : 'turnBack', { vol: 0.16 }); this.told = way; }
    if ((this.tick += Math.abs(step)) > 1.7) { this.tick -= 1.7; this.run.sfx('dot', { vol: 0.16, pitch: step > 0 ? 7 : 0 }); }
  }

  /** On the third storey Early does what her age lets her. */
  private early(dt: number): void {
    const g = this.girl, [low, bar] = this.doors, h = this.run.player.pos.y;
    if (this.n === 2 && Math.abs(h - 68) < 9) {
      const go = (to: number, v: number): boolean => { const d = to - g.s; g.s += Math.sign(d) * Math.min(Math.abs(d), v * dt); return Math.abs(d) < 0.05; };
      const age = this.s < 21 || !g.turned ? (g.child < 3.2 ? 0.5 : g.child < 7 ? 1.5 : 2.6) : g.grown < 5.5 ? 0.5 : g.grown < 10.5 ? 1.5 : 2.6;
      this.years = age;
      if (!g.through) { if (age < 1) { if (go(23.6, 5)) { g.through = true; } } else if (g.s < 20.4) go(17.6, 3); else go(23.6, 5); }
      else if (!g.turned) { g.held += dt; if (g.held > 0.5) { g.turned = true; g.held = 0; low.want = 1; this.run.sfx('gate', { x: px(21), y: 70, z: pz(21) }); } }
      else if (this.s > 20.6 || g.s > 24) go(41.4, age < 1 ? 5.5 : age < 2 ? 4.4 : 2.6);
      // the bar: she lifts it while she can
      const can = g.turned && g.s > 41 && age > 1 && age < 2;
      if (can !== g.up && !(this.s > 44)) { g.up = can; bar.want = can ? 1 : 0; this.run.sfx(can ? 'gate' : 'cog', { x: px(44), y: 70, z: pz(44), vol: 0.7 }); }
    } else this.years = this.n === 4 ? (this.last.k >= 2 ? 0.5 : 1.5) : this.time.flow < -0.3 ? Math.max(0.5, this.years - dt * 0.7) : this.time.flow > 0.3 ? Math.min(2.6, this.years + dt * 0.7) : this.years;
    for (const q of this.doors) q.update(dt);
  }

  // --- the hour after the twelfth ---------------------------------------------------------------------------------

  private chase(dt: number): void {
    const l = this.last, p = this.run.player;
    l.shown = Math.min(1, l.shown + dt * 0.8);
    l.next += dt;
    if (l.slide > 0) { l.slide = Math.max(0, l.slide - dt / 0.9); const k = 1 - l.slide; l.s = l.from + (l.to - l.from) * k * k * (3 - 2 * k); return; }
    if (l.k < 2) l.s = Math.max(this.s - 17, Math.min(this.s + 17, l.s)); // (it never leaves the picture)
    if (l.k < 2 && !p.dead && Math.abs(p.pos.y - 36) < 6 && Math.abs(l.s - this.s) < CATCH) {
      l.k++; l.next = 0;
      this.run.sfx('hour', { x: px(l.s), y: 38, z: pz(l.s), pitch: l.k * 3 });
      this.puff(l.s, 30);
      if (l.k < 2) { l.slide = 1; l.from = l.s; l.to = this.s + CHASE[1][1]; this.run.ui.say(m('It slips away. Once more'), 2.4); } else this.strike13();
    }
  }
  private strike13(): void {
    const l = this.last;
    l.s = this.s + 5; l.from = this.s; l.to = l.s; l.slide = 1; l.next = 0; l.struck = 0;
    this.run.shake(0.5, 0.14); this.run.sfx('seal');
    this.run.cleared();
  }
  private leave(dt: number): void {
    const l = this.last, p = this.run.player;
    if (l.k < 2) return;
    // it strikes thirteen, and at every stroke another of the dead clocks goes again
    if (l.struck < 13 && l.next > 0.5 + l.struck * 0.52) { l.struck++; this.run.sfx('hour', { pitch: l.struck === 13 ? -5 : 0, vol: l.struck === 13 ? 1 : 0.55 }); if (l.struck > 3) this.place.alive = 999; if (l.struck === 13) this.run.shake(0.4, 0.1); }
    void dt;
    if (!this.going && !l.slide && !p.dead && this.n === 4 && Math.abs(p.pos.y - 36) < 2 && Math.abs(this.s - l.s) < 0.9) { this.going = true; this.run.finish(); }
  }
  private puff(s: number, n: number): void { for (let i = 0, c = particles.amount(n); i < c; i++) { const u = Math.random() * 6.28, v = 1 + Math.random() * 3; particles.add({ kind: P.PIXEL, x: px(s), y: 37.4, z: pz(s), vx: Math.cos(u) * v, vy: Math.random() * 3, vz: Math.sin(u) * v, life: 0.8, size: 0.09, grow: 0.02, r: 0.45, g: 0.62, b: 1, lit: LIT.SELF, drag: 2, outT: 0.4 }); } }

  // --- the picture -----------------------------------------------------------------------------------------------------

  private k4 = 0;
  /** It is another hour in here: bluer, the lower you come. And when time runs back, colder. */
  private tint(dt: number): void {
    const a = this.air, k = this.k4 = damp(this.k4, clamp01((104 - this.run.player.pos.y) / 68), 2, dt), c = this.time.cold * 0.35;
    const to = (q: { r: number; g: number; b: number }, r: number, g: number, b: number, w: number): void => { q.r += (r - q.r) * w; q.g += (g - q.g) * w; q.b += (b - q.b) * w; };
    to(a.fog, 0.05, 0.085, 0.17, 0.35 + 0.5 * k); to(a.top, 0.025, 0.045, 0.11, 0.3 + 0.6 * k); to(a.low, 0.1, 0.14, 0.32, 0.3 + 0.6 * k);
    to(a.ambient, 0.17, 0.215, 0.33, 0.3 + 0.5 * k); to(a.sky, 0.55, 0.68, 1, 0.3 + 0.5 * k);
    if (c > 0.01) { a.ambient.r *= 1 - c; a.sky.r *= 1 - c; a.sky.b *= 1 + c * 0.6; }
  }

  private paint(real: number): void {
    const d = this.draw, s = this.s, y = this.run.player.pos.y;
    d.begin(real);
    this.props(s, y);
    const near = (a: number, b: number, l: number, h: number): boolean => b > s - 22 && a < s + 22 && h > y - 15 && l < y + 16;
    for (const q of this.pieces) if (near(q.s0, q.s1, q.y0, q.y1)) { d.plain(); d.light = q.gate ? 0.7 : lamps((q.s0 + q.s1) / 2); q.draw(d, this.run.t); }
    for (const g of this.doors) if (near(g.s, g.s, g.y, g.y + 6)) { d.plain(); d.light = 0.7; g.draw(d); }
    if (near(20, 45, 66, 76)) this.house(d);
    if (this.n === 4 || y < 50) this.light(d);
    d.plain(); d.glowAt(s, y + 1.25, R + 1.6, 1.2, 0.13, 0.12, 0.09);
    d.end();
  }
  /** The hole beside the first door, the crank behind it, and the bar of the second. */
  private house(d: Draw): void {
    const y = 68, g = this.girl, r = R + 1.9;
    d.plain(); d.light = 0.75;
    d.tint(0.05, 0.06, 0.1); d.box(T.dial_dark, 21, y + 0.75, r, 1.4, 1.5, 0.3); d.plain();
    for (const u of [-0.8, 0.8]) d.box(T.brass, 21 + u, y + 0.75, r, 0.22, 1.6, 0.5); d.box(T.brass, 21, y + 1.6, r, 1.8, 0.22, 0.5);
    d.gear(T.brass_old, 24.6, y + 1.5, r + 0.4, 0.8, 0.3, g.turned ? this.doors[0].k * 4 : g.held * 3); d.box(T.iron, 24.6, y + 0.6, r + 0.4, 0.2, 1.2, 0.2);
    const k = this.doors[1].k; d.box(T.iron, 42.9, y + 1.1 + k * 0.9, r - 0.4, 2.4, 0.26, 0.26, 0.1 - k * 0.5); d.gear(T.brass, 44, y + 1.1, r - 0.2, 0.6, 0.3, k * 2);
  }
  /** The thirteenth hour: a light of its own, with a numeral over it. */
  private light(d: Draw): void {
    const l = this.last, r = this.run.host.renderer, g = this.fx ??= new GateFX(this.run.scene), c = 0x9fc0ff, x = px(l.s), z = pz(l.s), on = l.shown;
    g.begin();
    g.add(G.FLOOR, x, 36.03, z, 6, 0, 0, c, 0.5 * on); g.add(G.HALO, x, 35.4, z, 5, 5, 0, c, 0.5 * on);
    const seam = g.add(G.SEAM, x, 35.95, z, 3.6, 3.9, 0, c, on, 1, 'clock');
    g.done();
    g.frame(this.run.save.time, r.camera, r.canvas.clientHeight);
    g.open(seam, (l.k >= 2 ? 1.2 : 0.9) + 0.12 * Math.sin(this.run.save.time * 2));
    // XIII
    d.plain(); d.glowing = 1; d.tint(0.75 * on, 0.9 * on, 1.3 * on);
    const y = 41, q = R + 0.4;
    for (const t of [-0.62, 0.62]) d.box(T.glow, l.s - 0.75, y, q, 0.13, 1.05, 0.08, t);
    for (const u of [0.1, 0.5, 0.9]) d.box(T.glow, l.s + u, y, q, 0.13, 0.9, 0.08);
    d.plain();
  }
  /** Lamps, wheels and dead clocks along the storeys near you. */
  private props(s: number, y: number): void {
    const d = this.draw, n0 = Math.floor((s - FAR) / HOUR), n1 = Math.floor((s + FAR) / HOUR);
    for (let k = 0; k < STOREYS.length; k++) {
      const { y: base, look } = STOREYS[k];
      if (Math.abs(base + 4 - y) > 15) continue;
      const warm = look === 'face' || k === 4 ? 0.3 : 1;
      for (let i = n0; i <= n1; i++) {
        const S = i * HOUR, w = S < -30 ? i + 12 : S > ROUND - 30 ? i - 12 : i, mid = S + HOUR / 2 + 1.1, bay = bayAt(w, look);
        d.plain(); d.light = 0.75;
        d.glowAt(S + 1.1, base + 5.5, WALL - 2.1, 2.5, 0.42 * (0.35 + 0.65 * warm), 0.26 * (0.7 + 0.3 * warm), 0.1 + 0.24 * (1 - warm));
        if (look === 'candle') d.glowAt(S + 1.1, base + 6.6, WALL - 1.1, 0.6, 1.5, 0.8, 0.28, 1);
        if (bay === 'wheels') this.place.wheels(d, w, mid, base, this.time.h * 5);
        else if (bay === 'clock') this.place.clock(d, w, mid, base, this.time);
        else if (bay === 'pipes') { const q = this.time.h * 6; d.gear(T.brass, mid - 1.5, base + 5.4, WALL + 0.4, 1.7, 0.6, q); d.gear(T.brass_old, mid + 1.42, base + 4.2, WALL + 0.4, 1.4, 0.5, -q * 1.7 / 1.4 + 0.2); }
      }
    }
  }

  // --- what Run asks ---------------------------------------------------------------------------------------------------------

  /** Your feet do it here, not a key. */
  override ability(): boolean { this.run.sfx('flipDud'); return false; }
  override get charged(): boolean { return false; }
  override get soon(): number { return Math.min(4, this.run.part + 1); }
  override footing(x: number, y: number, z: number): boolean { const s = sOf(x, z, this.s); return this.pieces.some((q) => s > q.s0 && s < q.s1 && y > q.y0 && y < q.y1 + 4 && q.tops.some((t) => t.on && Math.abs(s - t.s) < t.w && Math.abs(y - t.y) < 0.8)); }
  override get cast(): Cast { return hourCast; }
  override along(q: Flight): void {
    const s = sOf(q.x, q.z, this.s), w = q.dx * Math.cos(s / R) + q.dz * Math.sin(s / R);
    if (Math.abs(w) < 0.3) return;
    q.x = px(s); q.z = pz(s); const f = Math.sign(w) * Math.hypot(q.dx, q.dz); q.dx = Math.cos(s / R) * f; q.dz = Math.sin(s / R) * f;
  }
  override mood(): { time: number } { this.heard.time = this.time.way; return this.heard; }
  private heard = { time: 0 };
  override bounds(): [number, number] { return [4, 166]; }
  override rescue(): Spot | null { const [s, y] = this.room.back; return { x: px(s), y, z: pz(s), yaw: -s / R }; }
  override ready(i: number): boolean { return this.n === i && this.run.player.onGround && Math.abs(this.s - CAMPS[i][1]) < 5; }
  dispose(): void { this.fx?.dispose(); this.draw.dispose(); this.place.dispose(); }
}
export { GROUND, groundAt, lookAt };
