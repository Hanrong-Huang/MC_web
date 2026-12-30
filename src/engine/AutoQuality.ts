// Picture settings that find their own level. On the first run they start from
// what the browser says about the device; then the game watches itself for a
// while and takes a step down where frames keep coming late, or one up where
// there is clearly room. It is slow on purpose: a level that didn't hold is
// never tried again, so the picture doesn't go back and forth.
//
// The first setting the player changes ends it for good.

import { deviceHints, type DeviceHints } from './Device';

/** The settings it looks after (they live with the rest of the UI settings). */
export interface Quality { view: number; shadows: 0 | 1 | 2; post: boolean; particles: 0 | 1 | 2; fancy: boolean; scale: number }

export const LEVELS: readonly Quality[] = [
  { view: 6, shadows: 0, post: false, particles: 0, fancy: false, scale: 0 },
  { view: 6, shadows: 0, post: false, particles: 1, fancy: true, scale: 0 },
  { view: 8, shadows: 1, post: false, particles: 1, fancy: true, scale: 0 },
  { view: 8, shadows: 2, post: true, particles: 2, fancy: true, scale: 0 },
  { view: 10, shadows: 2, post: true, particles: 2, fancy: true, scale: 0 },
];

/** Where to start on a device nobody has measured yet. */
export function startLevel(d: DeviceHints): number {
  if (d.coarse) return d.memory <= 2 || d.cores <= 2 ? 0 : d.cores >= 8 && d.memory >= 6 ? 2 : 1;
  return d.cores <= 2 || d.memory <= 2 ? 1 : d.cores <= 3 || d.memory <= 4 ? 2 : 3;
}
/** ... and how far it may climb: long views cost memory phones don't have. */
export function topLevel(d: DeviceHints): number {
  return d.coarse ? (d.memory >= 6 ? 3 : 2) : d.cores >= 8 && d.memory >= 8 ? 4 : 3;
}

interface Kept { level: number; ceiling: number; mine: boolean }

const WINDOW = 3;        // seconds a verdict is based on
const PATIENCE_UP = 6;   // good verdicts in a row before a step up
const PATIENCE_DOWN = 2; // bad ones before a step down
const REST = 20;         // seconds between steps

export class AutoQuality {
  level: number;
  /** still in charge (the player hasn't chosen for themselves) */
  active: boolean;
  private ceiling: number;
  private t = 0; private frames = 0; private late = 0;
  private good = 0; private bad = 0;
  private rest = 6; // (the first seconds in a world are busy ones)
  private climbed = false;

  constructor(private settings: Quality, private store: { get(): string | null; set(v: string): void },
    firstRun: boolean, hints: DeviceHints = deviceHints()) {
    this.level = startLevel(hints);
    this.ceiling = topLevel(hints);
    this.active = firstRun;
    const raw = store.get();
    if (raw) {
      try {
        const k = JSON.parse(raw) as Kept;
        this.active = !!k.mine;
        this.level = Math.max(0, Math.min(LEVELS.length - 1, k.level | 0));
        this.ceiling = Math.max(0, Math.min(this.ceiling, k.ceiling | 0));
      } catch { /* start over */ }
    } else if (firstRun) {
      Object.assign(settings, LEVELS[this.level]);
      this.keep();
    }
  }

  /** The player picked something else than we did: theirs from now on. */
  private overruled(): boolean {
    const want = LEVELS[this.level], s = this.settings;
    for (const k in want) if (s[k as keyof Quality] !== want[k as keyof Quality]) { this.active = false; this.keep(); return true; }
    return false;
  }

  private keep(): void { this.store.set(JSON.stringify({ level: this.level, ceiling: this.ceiling, mine: this.active } satisfies Kept)); }

  /**
   * Feed a frame while the game is simply being played (not while the world
   * streams in after a jump). `frame` = its length, `refresh` = the screen's
   * interval, `busy` = script time, all in ms; `scale` = the render scale in
   * use. Returns true when it changed the settings.
   */
  tick(frame: number, refresh: number, busy: number, scale: number): boolean {
    if (!this.active || frame > 250) return false;
    const dt = frame / 1000;
    if (this.rest > 0) { this.rest -= dt; return false; }
    const target = Math.max(refresh, 1000 / 60); // sixty is enough to be happy with
    this.t += dt; this.frames++;
    if (frame > target * 1.35) this.late++;
    if (this.t < WINDOW) return false;
    const late = this.late / this.frames;
    this.t = this.frames = this.late = 0;
    if (this.overruled()) return false;
    // the render scale adapts first, and faster; this is for what it can't fix
    const spent = scale < 0.75 || busy > target * 0.7;
    if (late > 0.35 && spent) { this.good = 0; this.bad++; } else if (late < 0.04 && scale >= 0.99 && busy < target * 0.45) { this.good++; this.bad = 0; } else this.good = this.bad = 0;
    if (this.bad >= PATIENCE_DOWN && this.level > 0) {
      this.ceiling = this.level - 1; // it didn't hold: not again
      return this.go(this.level - 1);
    }
    if (this.good >= PATIENCE_UP && this.level < this.ceiling && !this.climbed) {
      this.climbed = true; // one step a session
      return this.go(this.level + 1);
    }
    return false;
  }

  private go(level: number): boolean {
    this.level = level;
    this.good = this.bad = 0;
    this.rest = REST;
    Object.assign(this.settings, LEVELS[level]);
    this.keep();
    return true;
  }
}
