// What comes before a blow, the same for every creature and boss: a sign over
// whoever is about to strike (at the edge of the picture while it is behind
// you), amber for one to dodge or jump, violet for one only the rift's own
// rule gets you out of. Whoever was caught twice running by the same blow sees
// the next one slowly, with a line that says what helps.
//
//   run.blows.warn('sweep', { from: actor, secs: 0.8, hint: m('Jump over it') });
//   ... and when it lands: run.strike(4, x, z, 7, undefined, 'sweep');
//   run.stage(2, { title: m('The second hand'), at: boss.pos, act: () => ... });

import type { Msg } from '../../i18n';
import type { Run } from './Run';

export interface Warning {
  /** who strikes: a creature, or a point (it may move) */
  from: { x: number; y: number; z: number } | { pos: { x: number; y: number; z: number }; my: number; dead?: boolean };
  /** until it lands, on the creatures' clock */
  secs: number;
  /** no step to the side helps: it takes the rule of this rift (true of the blow from now on, however late it lands) */
  trick?: boolean;
  /** seconds it goes on after it first lands (0.9 where nothing is said) */
  lasts?: number;
  /** one of several in a row: getting out of it alone proves nothing (say `got` when all have been) */
  part?: boolean;
  /** what helps, in a few words: said to whoever keeps being caught */
  hint?: Msg;
}
export interface Tell extends Warning { id: string; t: number; slow: boolean; hit: boolean; /** the place shows the answer this time */ shown?: boolean }

/** caught this often running: the next one is shown slowly */
const TWICE = 2;
/** how slowly, and for how much of the warning */
const SLOW = 0.4;

export class Blows {
  readonly now: Tell[] = [];
  private caught = new Map<string, number>();
  private tricks = new Set<string>();
  /** how often each was the end of you, and which have had their answer shown */
  private ends = new Map<string, number>();
  private taught = new Set<string>();
  /** blows shown slowly, and got out of afterwards (tests) */
  shown = 0; learnt = 0;
  constructor(private run: Run) {}

  /** It is about to strike. Says whether it is being shown slowly. */
  warn(id: string, w: Warning): boolean {
    const slow = (this.caught.get(id) ?? 0) >= TWICE || this.stuck(id);
    const old = this.now.findIndex((t) => t.id === id && t.from === w.from);
    if (old >= 0) this.now.splice(old, 1);
    this.now.push({ ...w, id, t: 0, slow, hit: false });
    if (w.trick) this.tricks.add(id); else this.tricks.delete(id);
    if (slow) { this.shown++; if (w.hint) this.run.ui.say(w.hint, Math.max(2.4, w.secs / SLOW)); }
    return slow;
  }
  /** It was stopped before it came to anything (`from`: only this one's, where several of a kind are about). */
  off(id: string, from?: Warning['from']): void { for (let i = this.now.length - 1; i >= 0; i--) if (this.now[i].id === id && (!from || this.now[i].from === from)) this.now.splice(i, 1); }
  /** Is this one that only the rift's own rule gets you out of? */
  trick(id: string): boolean { return this.tricks.has(id); }
  /** It landed on the player. */
  hit(id: string): void { for (const t of this.now) if (t.id === id) t.hit = true; this.caught.set(id, (this.caught.get(id) ?? 0) + 1); }

  /** It was the end of the player. From the second time on its warning is longer, until they get out of it. */
  ended(id: string): void { this.ends.set(id, (this.ends.get(id) ?? 0) + 1); }
  /** Got out of, all of it. */
  got(id: string): void { if (this.now.some((t) => t.id === id && t.shown)) return; this.caught.delete(id); this.ends.delete(id); }
  stuck(id: string): boolean { return (this.ends.get(id) ?? 0) >= TWICE; }
  /** Said once for each blow somebody died of twice, right after its `warn`: now is the time for the place to show what helps. */
  show(id: string): boolean {
    if (!this.stuck(id) || this.taught.has(id) || this.run.player.dead || this.run.player.hp <= 0) return false;
    this.taught.add(id); for (const t of this.now) if (t.id === id) t.shown = true;
    return true;
  }

  /** how fast time goes for everybody else */
  get pace(): number { return this.now.some((t) => t.slow && t.t < t.secs) ? SLOW : 1; }

  /** `dt` on the creatures' clock. A blow counts as got out of when nothing came of it for a while. */
  update(dt: number): void {
    for (let i = this.now.length - 1; i >= 0; i--) {
      const t = this.now[i];
      t.t += dt;
      if ('pos' in t.from && t.from.dead) { this.now.splice(i, 1); continue; } // (nothing comes of it any more)
      if (t.t < t.secs + Math.max(0.9, t.lasts ?? 0)) continue;
      if (!t.hit && !t.shown && !t.part) { if (t.slow) this.learnt++; this.caught.delete(t.id); this.ends.delete(t.id); }
      this.now.splice(i, 1);
    }
  }
  clear(): void { this.now.length = 0; this.tricks.clear(); }
}
