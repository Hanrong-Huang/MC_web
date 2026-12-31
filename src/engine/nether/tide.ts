// The lava tide: eight minutes a round. Three low, one rising, three high, one
// falling. Pure numbers, saved with the world; the sea's cells (N.TIDE) turn to
// lava or air in World.getBlock by `top`.

import { HIGH_LEVEL, LOW_LEVEL } from './ids';

export const TIDE_LOW = 180, TIDE_MOVE = 60, TIDE_HIGH = 180;
export const TIDE_ROUND = TIDE_LOW + TIDE_MOVE + TIDE_HIGH + TIDE_MOVE;
/** seconds of warning before the lava starts to climb */
export const TIDE_WARN = 30;

export type TidePhase = 'low' | 'rising' | 'high' | 'falling';

const ease = (k: number): number => k * k * (3 - 2 * k);
/** Height of the surface `t` seconds into the round. */
export function levelAt(t: number): number {
  const a = t - TIDE_LOW, b = a - TIDE_MOVE - TIDE_HIGH;
  const k = a <= 0 ? 0 : a < TIDE_MOVE ? ease(a / TIDE_MOVE) : b <= 0 ? 1 : 1 - ease(Math.min(1, b / TIDE_MOVE));
  return LOW_LEVEL + (HIGH_LEVEL - LOW_LEVEL) * k;
}

export class Tide {
  /** seconds into the round */
  t = 0;
  /** rounds gone by */
  round = 0;
  /** the surface, and the highest cell that is lava now */
  level = LOW_LEVEL;
  top = Math.floor(LOW_LEVEL - 0.5);
  /** how far the drawn surface stands off its level at a spot (gfx/Lava.ts; nothing without a picture) */
  heave: (x: number, z: number) => number = () => 0;
  surface(x: number, z: number): number { return this.level + this.heave(x, z); }

  /** Let `dt` seconds pass. */
  advance(dt: number): void {
    this.t += dt;
    while (this.t >= TIDE_ROUND) { this.t -= TIDE_ROUND; this.round++; }
    this.apply();
  }
  set(t: number): void {
    this.t = Number.isFinite(t) ? ((t % TIDE_ROUND) + TIDE_ROUND) % TIDE_ROUND : 0;
    this.apply();
  }
  private apply(): void {
    this.level = levelAt(this.t);
    this.top = Math.floor(this.level - 0.5);
  }

  get phase(): TidePhase {
    const t = this.t;
    return t < TIDE_LOW ? 'low' : t < TIDE_LOW + TIDE_MOVE ? 'rising' : t < TIDE_LOW + TIDE_MOVE + TIDE_HIGH ? 'high' : 'falling';
  }
  /** Seconds until this phase ends. */
  get left(): number {
    const t = this.t;
    return (t < TIDE_LOW ? TIDE_LOW : t < TIDE_LOW + TIDE_MOVE ? TIDE_LOW + TIDE_MOVE : t < TIDE_ROUND - TIDE_MOVE ? TIDE_ROUND - TIDE_MOVE : TIDE_ROUND) - t;
  }
  /** Seconds until the lava next starts to climb. */
  get untilRise(): number { const s = TIDE_LOW - this.t; return s > 0 ? s : s + TIDE_ROUND; }
  /** 0..1 through the warning before it climbs (0 = no warning). */
  get warning(): number { const s = TIDE_LOW - this.t; return s > 0 && s <= TIDE_WARN ? 1 - s / TIDE_WARN : 0; }
  /** 0 while it stands, up to 1 in the middle of a rise or a fall. */
  get moving(): number {
    const k = this.phase === 'rising' ? (this.t - TIDE_LOW) / TIDE_MOVE : this.phase === 'falling' ? (this.t - TIDE_LOW - TIDE_MOVE - TIDE_HIGH) / TIDE_MOVE : 0;
    return k > 0 && k < 1 ? Math.min(1, 4 * k * (1 - k) * 1.25) : 0;
  }
  /** 0 at low tide, 1 at high. */
  get height(): number { return (this.level - LOW_LEVEL) / (HIGH_LEVEL - LOW_LEVEL); }
}
