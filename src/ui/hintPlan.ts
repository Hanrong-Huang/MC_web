// When a hint shows, for how long, and when it comes back. No page in here, so
// it can be tested on its own (tests/logic/hints-test.ts).
//
// A hint for a step stays until the step is done, or for a good while; if you
// still haven't done it, it returns after a minute, then after longer and
// longer. One that only tells something is over once it was up long enough to
// be read: opening a menu over it stops its clock.

export interface Step<V> {
  id: string;
  when: (v: V) => boolean;
  /** the step is done (or the moment has passed) */
  until?: (v: V) => boolean;
  /** seconds needed to read it */
  hold?: number;
  /** only right now: goes as soon as its time is up, and is never shown longer */
  brief?: boolean;
}

const RETURNS = [60, 120, 240]; // seconds until a step that wasn't done is mentioned again

export class HintPlan<V, H extends Step<V>> {
  cur: H | null = null;
  /** the last one that was up */
  last: H | null = null;
  /** the player called this one up: it shows even with hints switched off */
  asked = false;
  private left = 0;
  private rest = 0;
  private clock = 0;
  private waits = new Map<string, { at: number; times: number }>();

  constructor(private readonly all: readonly H[], readonly seen: Set<string>, private readonly keep: () => void = () => {},
    /** may push another one aside */
    private readonly urgent = 'bite') {}

  /** `busy`: something else is being shown. Returns true when another hint (or none) is up now. */
  update(dt: number, on: boolean, busy: boolean, v: V): boolean {
    this.clock += dt;
    const was = this.cur;
    if (!on && !this.asked) { this.cur = null; return was !== null; }
    if (this.cur) {
      this.left -= dt;
      const h = this.cur, done = !!h.until?.(v);
      const first = this.all.find((x) => x.id === this.urgent)!;
      const pushed = h.id !== this.urgent && !!first?.when(v) && !this.seen.has(this.urgent);
      if (this.left > 0 && !pushed && !(done && !this.asked)) return false;
      this.end(h, done, pushed);
      return true;
    }
    this.rest -= dt;
    if (this.rest > 0 || busy || !on) return false;
    const h = this.all.find((x) => !this.seen.has(x.id) && (this.waits.get(x.id)?.at ?? 0) <= this.clock && x.when(v) && !x.until?.(v));
    if (!h) return false;
    this.show(h);
    return true;
  }

  /** The key for hints: puts the one that is up away, or brings back the one
   *  that matters now, else the last one. False when there is none. */
  toggle(v: V | null): boolean {
    if (this.cur) {
      this.end(this.cur, false, false);
      return true;
    }
    const h = (v && this.all.find((x) => x.until && !x.brief && x.when(v) && !x.until(v))) || this.last;
    if (!h) return false;
    this.asked = true;
    this.show(h);
    return true;
  }

  private show(h: H): void {
    const hold = h.hold ?? 8;
    this.cur = this.last = h;
    this.left = h.brief ? hold : h.until ? Math.max(25, hold * 1.7) : Math.max(11, hold * 1.7);
  }

  private end(h: H, done: boolean, pushed: boolean): void {
    this.cur = null;
    this.rest = pushed ? 0 : done ? 0.6 : 3;
    if (this.asked) { this.asked = false; return; } // (calling it up again settles nothing)
    if (pushed) return;
    const w = this.waits.get(h.id) ?? { at: 0, times: 0 };
    if (done || !h.until || w.times >= RETURNS.length) { this.seen.add(h.id); this.keep(); return; }
    this.waits.set(h.id, { at: this.clock + RETURNS[w.times], times: w.times + 1 });
  }

  /** Switched off and on again: from the start. */
  restart(seen: Iterable<string>): void {
    this.seen.clear();
    for (const s of seen) this.seen.add(s);
    this.waits.clear();
  }
}
