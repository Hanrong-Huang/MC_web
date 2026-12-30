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
import { baseAt, CAMPS, floorAt, HOUR, px, pz, R, sOf } from './plan';
import { airAt, newAir, Scene } from './scene';
import { Dial, Time } from './time';
import { Gate, Lift, Plates, Stones, straight, Wheel, type Top, type Work } from './works';

export class Clock extends Level {
  readonly parts: Part[] = [
    { name: m('The Hall'), camp: 'start' },
  ];
  readonly air: Air = newAir();
  readonly time = new Time();
  readonly draw: Draw;
  readonly place: Scene;
  readonly works: Work[] = [];
  readonly gates: Gate[] = [];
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
    this.hall();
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
    airAt(p.pos.y, this.air);
    this.place.update(real, this.time, this.s, p.pos.y, run.view.shot?.kind === 'tower');
    this.paint(real);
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
    d.glowAt(s, y + 1, R + 1.3, 2.3, 0.2, 0.15, 0.08); // (so that you stand out from the wall)
    d.end();
  }

  // --- what Run asks ------------------------------------------------------------------------------

  override ability(): boolean { this.place.ask = 2.2; this.run.sfx('hour', { vol: 0.5 }); const h = ((Math.floor(this.time.h) % 12) + 12) % 12 || 12; this.run.host.toast(m('{h} o\'clock in the tower', { h })); return true; }
  override get charged(): boolean { return true; }
  override readonly glyph = 'clock';
  override pace(): number { return 1; }
  override mood(): { time: number } { this.heard.time = this.time.way; return this.heard; }
  private heard = { time: 0 };
  override bounds(): [number, number] { return [this.safe.y - 9, 166]; }
  override rescue(): Spot { const { s, y } = this.safe; return { x: px(s), y, z: pz(s), yaw: -s / R }; }
  beaten(_a: Actor): void { /* (fights) */ }
  dispose(): void { this.draw.dispose(); this.place.dispose(); }
}
void baseAt; void HOUR; export type { Msg };
