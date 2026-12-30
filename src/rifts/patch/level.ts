// The Unfinished World: what the child was building when it left. All four rules
// are here and none is finished. Six parts, each a place of its own far from the
// others (stage.ts); this strings them together: the light at the end of one is
// the way to the next.

import { m } from '../../i18n';
import type { Spot } from '../build';
import { shimmer } from '../city/foeLights';
import { GateFX, K } from '../gate/GateFX';
import { LIGHT } from '../gate/signs';
import type { Actor } from '../run/Actors';
import type { RiftBoss } from '../run/Boss';
import { Level, type Air, type Part } from '../run/Level';
import type { Mood } from '../audio';
import type { Run } from '../run/Run';
import { Drawing } from './drawing';
import { Clearing } from './elites';
import { ClockFace } from './face';
import { Homeland } from './homeland';
import { Last } from './last';
import { Sheet } from './sheet';
import type { Stage } from './stage';
import { Street } from './street';
import './patch.css';

const MAKE: ((run: Run) => Stage)[] = [(r) => new Drawing(r), (r) => new Street(r), (r) => new ClockFace(r), (r) => new Sheet(r), (r) => new Clearing(r), (r) => new Last(r)];

export class Patch extends Level {
  readonly parts: Part[] = [
    { name: m('The Upside-Down Drawing'), camp: 'start' },
    { name: m('The Turning Street'), camp: 'camp:street' },
    { name: m('The Clock on the Table'), camp: 'camp:table' },
    { name: m('A Blank Sheet'), camp: 'camp:sheet' },
    { name: m('The Clearing'), camp: 'camp:clearing' },
    { name: m('The Last Block'), camp: 'camp:last' },
  ].slice(0, MAKE.length);
  /** the part that is there */
  stage: Stage;
  private at = -1;
  private exit: GateFX;
  private lit = -1;
  private passing = -1;
  private stood = 0;
  private leaving = 0;
  private time = 0;

  constructor(run: Run) {
    super(run);
    this.exit = new GateFX(run.scene);
    this.stage = run.home ? new Homeland(run) : this.build(Math.min(run.part, MAKE.length - 1));
    this.cues = this.stage.cues;
  }

  private build(i: number): Stage {
    this.at = i;
    const s = MAKE[i](this.run);
    this.cues = s.cues;
    return s;
  }

  begin(i: number): void {
    if (i !== this.at) { this.stage.dispose(); this.run.actors.clear(); this.stage = this.build(i); }
    const run = this.run, yaw = run.player.yaw;
    this.stage.begin();
    if (!run.view.away) run.player.yaw = yaw; // (coming out of a side view it would look along that)
    this.passing = -1; this.stood = 0;
    this.sign(-1);
  }

  /** Yours: nothing of the parts, only the page to build on and the tiles that set its rules. */
  override home(): void { this.stage.begin(); }
  override dwell(dt: number): void { this.stage.update(dt, dt); }

  // --- from one to the next ------------------------------------------------------------------------

  /** Light the way out of part i (-1: none). */
  private sign(i: number): void {
    if (i === this.lit) return;
    this.lit = i;
    const e = i < 0 ? null : this.run.map.all(`exit:${i}`)[0], fx = this.exit, c = LIGHT.patch;
    fx.begin();
    if (e) {
      fx.add(K.FLOOR, e.x, e.y + 0.03, e.z, 6, 0, 0, c, 0.6);
      fx.add(K.HALO, e.x, e.y - 0.7, e.z, 5, 5, 0, c, 0.6);
      fx.add(K.SEAM, e.x, e.y - 0.05, e.z, 3.4, 3.6, 0, c, 1);
    } else fx.hide();
    fx.done();
    if (e) this.run.sfx('title', { x: e.x, y: e.y, z: e.z, vol: 0.5 });
  }
  /** Through the light: a pale moment, and you stand at the next camp. */
  private pass(i: number): void {
    const run = this.run, h = run.host, p = run.player;
    if (this.passing >= 0) return;
    this.passing = i;
    p.untouchable = true;
    run.sfx('flip', { pitch: 7 });
    void h.cover(0.35).then(() => {
      if (run.level === this && this.passing === i) {
        run.stand(run.map.at(this.parts[i].camp), 1);
        run.reach(i);
        h.arrive();
      }
      p.untouchable = false;
      return h.lift(0.6);
    });
  }
  private way(real: number): void {
    const run = this.run, p = run.player, i = this.at, s = this.stage;
    const last = i >= this.parts.length - 1;
    this.sign(s.done ? i : -1);
    this.exit.frame(this.time, run.host.renderer.camera, run.host.renderer.canvas.clientHeight);
    if (this.leaving > 0) { if ((this.leaving -= real) <= 0) run.finish(); return; }
    if (!s.done || p.dead) return;
    const e = run.map.at(`exit:${i}`), d = Math.hypot(p.pos.x - e.x, p.pos.z - e.z);
    if (d < 34) shimmer(e.x, e.y, e.z, 1.3, real, 20);
    this.stood = d < 1.15 && Math.abs(p.pos.y - e.y) < 2.6 ? this.stood + real : 0;
    if (this.stood > 0.12) { if (last) this.out(); else this.pass(i + 1); }
  }
  /** Into the light at the end of it all. */
  private out(): void {
    const run = this.run, s = Math.round(run.save.time);
    this.leaving = 3.4;
    run.sfx('title');
    run.ui.title(m('The world is finished'), m('{time}, longest combo {n}', { time: `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`, n: run.combat.tally.best }));
  }
  /** (tests) */
  skip(i: number): void { this.pass(i); }

  // --- each frame -------------------------------------------------------------------------------------

  update(dt: number, real: number): void {
    this.time += real;
    const s = this.stage, g = s.glyph;
    s.update(dt, real);
    if (this.glyph !== g) (this as { glyph: string }).glyph = g;
    const b = s.boss, f = s.foe;
    this.run.ui.foe(b && b.phase > 0 && b.hp > 0 ? b.name : f?.name ?? null, b && b.phase > 0 ? b.hp / b.maxHp : f?.k ?? 0);
    this.way(real);
  }

  get air(): Air { return this.stage.air; }
  override readonly glyph: string = 'flip';
  override readonly par: [number, number] = [2700, 5];
  override ability(): boolean | null { return this.passing >= 0 ? false : this.stage.ability(); }
  override get charged(): boolean { return this.stage.charged; }
  override pace(): number { return this.stage.pace(); }
  override mood(): ReturnType<Level['mood']> { return Object.assign(this.heard, this.stage.mood(), { tune: this.stage.tune }); }
  private heard: Partial<Mood> = {};
  override get boss(): RiftBoss | null { return this.stage.boss; }
  override bounds(): [number, number] { return this.stage.bounds(); }
  override rescue(): (Spot & { up?: 1 | -1 }) | null { return this.stage.rescue(); }
  override ready(i: number): boolean { return this.passing === i; }
  override beaten(a: Actor): void { this.stage.beaten(a); }
  override slammed(n: number): void { this.stage.slammed(n); }

  dispose(): void {
    this.passing = -1;
    this.stage.dispose();
    this.exit.dispose();
  }
}
