// The great one: what a rift's own power is when it is let off all at once. It
// fills while you fight, and only then; one key lets it go. What it does is the
// rift's own (a Feat); here is what they share: how it fills, when it may be
// used, and that nothing gets at you while it lasts. It is for fights: with
// nobody about it stays in the hand, and it moves nothing a puzzle is made of.
// A boss feels it (RiftBoss.jar), but it ends no stage and opens nobody up.

import { m, type Msg } from '../../i18n';
import type { Actor, Hit } from './Actors';
import type { Run } from './Run';

export interface Feat {
  /** what it does, in a few words (said when it is full for the first time) */
  readonly what: Msg;
  /** its sign (a class of its own in the rift's css) */
  readonly glyph: string;
  /** how fast time goes for everybody else just now */
  readonly pace: number;
  /** 1 .. 0: how much of it is still to come */
  readonly left: number;
  /** Why it can't be done here just now, or null. */
  may?(): Msg | null;
  start(): void;
  /** A frame of it, on the player's clock. False: it is over. */
  update(dt: number): boolean;
  /** A blow of the player's landed while it lasts. */
  landed?(a: Actor, dmg: number): void;
  /** Put everything back at once (also in the middle of it). */
  stop(): void;
  /** Lie in front of the lens for a few frames, behind the curtain. */
  show?(on: boolean): void;
  dispose?(): void;
}

/** points until it is full; what a blow, a beaten foe and a dodge at the last moment give */
const FULL = 110, LIGHT = 1, HEAVY = 2.2, BREAKS = 3, TRICK = 1.6, BEATEN = 3, CLOSE = 6;
/** somebody has to be this near */
const NEAR = 26;

export class Great {
  /** 0 .. 1 */
  k = 0;
  on = false;
  /** times used, times it was full (tests, hints) */
  uses = 0; filled = 0;
  /** seconds it has been full */
  since = 0;
  private shown = 0;
  private close = 0;
  constructor(private run: Run) {}

  private get feat(): Feat | null { return this.run.level.feat; }
  get ready(): boolean { return this.k >= 1 && !this.on && !!this.feat; }
  get pace(): number { return this.on ? this.feat!.pace : 1; }
  /** 0 .. 1 for the ring round its sign */
  get level(): number { return this.on ? this.feat!.left : this.k; }

  begin(): void { this.seen?.show?.(false); this.seen = this.feat; if (this.seen?.show) { this.seen.show(true); this.shown = 5; } }
  /** the one shown for a few frames, to be ready (a level may change to another meanwhile) */
  private seen: Feat | null = null;

  private gain(points: number): void {
    if (this.on || this.k >= 1 || !this.feat || this.run.home) return;
    this.k = Math.min(1, this.k + points / FULL);
    if (this.k >= 1) { this.filled++; this.since = 0; this.run.sfx('camp', { vol: 0.35, pitch: 7 }); this.run.ui.full(); }
  }
  /** A blow landed. */
  struck(a: Actor, h: Hit, dmg: number): void {
    if (this.on) this.feat!.landed?.(a, dmg);
    if (!this.run.level.fills(a)) return;
    this.gain((h.breaks ? BREAKS : h.heavy ? HEAVY : LIGHT) * (h.from === 'world' ? TRICK : 1) + (a.hp <= 0 ? BEATEN * (a.maxHp > 60 ? 2 : 1) : 0));
  }

  /** Is there anybody to use it on? */
  private get foes(): boolean {
    const p = this.run.player.pos, b = this.run.level.boss;
    if (b && b.phase > 0 && !b.spent && b.hp > 0) return true;
    return this.run.actors.list.some((a) => !a.dead && a.awake && this.run.level.counts(a) && Math.hypot(a.pos.x - p.x, a.pos.z - p.z) < NEAR);
  }
  /** Could it go off right now? */
  get fits(): boolean { return this.ready && this.foes; }

  /** Its key, or its button. */
  press(): void {
    const run = this.run, p = run.player, f = this.feat;
    if (!f || this.on || run.home || p.dead || !run.host.playing()) return;
    const no = (why: Msg | null): void => { run.sfx('flipDud'); run.ui.refused(); if (why) run.ui.say(why, 1.8); };
    if (this.k < 1) { no(null); return; }
    if (run.show.on || run.view.moving || run.seal.state !== 'none') { no(null); return; }
    if (!this.foes) { no(m('Keep it for a fight')); return; }
    const why = f.may?.();
    if (why) { no(why); return; }
    run.crew.end(); run.combat.free();
    this.on = true; this.k = 0; this.uses++;
    run.ui.gone();
    f.start();
  }

  update(dt: number): void {
    const c = this.run.combat.dodge.close;
    if (c > this.close) this.gain(CLOSE);
    this.close = c;
    if (this.shown > 0 && --this.shown === 0) this.seen?.show?.(false);
    if (this.k >= 1) this.since += dt;
    if (this.on && dt > 0 && (this.run.player.dead || !this.feat!.update(dt))) this.stop();
  }
  /** Cut short. What has filled stays. */
  stop(): void { if (!this.on) return; this.on = false; this.feat?.stop(); }

  keep(bag: Record<string, number>): void { if (this.k > 0) bag.great = Math.round(this.k * 100) / 100; else delete bag.great; }
  recall(bag: Record<string, number>): void { this.k = Math.min(1, bag.great ?? 0); this.close = this.run.combat.dodge.close; }
}
