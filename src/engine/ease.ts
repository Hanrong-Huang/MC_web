// Easing shared by the camera, the HUD and the transitions. Everything takes
// the time that passed, so a motion looks the same at 30, 60 and 144 frames a
// second, and can change its target at any moment.

export const clamp01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);

/** Glide toward a target: `rate` per second (12 = most of the way in 0.15 s). */
export function damp(from: number, to: number, rate: number, dt: number): number {
  return to + (from - to) * Math.exp(-rate * dt);
}

/** The share of the way `damp` covers in dt: for blending several values. */
export const share = (rate: number, dt: number): number => 1 - Math.exp(-rate * dt);

/** The same, for motion tuned as `x += (to - x) * k * dt` at 60 frames a
 *  second: identical there, and no longer different at any other rate. */
export const share60 = (k: number, dt: number): number => (k >= 60 ? 1 : 1 - (1 - k / 60) ** (dt * 60));

/** Walk toward a target at a steady speed (units per second). */
export function approach(from: number, to: number, speed: number, dt: number): number {
  const d = to - from, m = speed * dt;
  return Math.abs(d) <= m ? to : from + Math.sign(d) * m;
}

/** Slow start, slow end. */
export const smooth = (x: number): number => { const t = clamp01(x); return t * t * (3 - 2 * t); };
/** ... with no jerk at either end: for moves of a second or more. */
export const smoother = (x: number): number => { const t = clamp01(x); return t * t * t * (t * (t * 6 - 15) + 10); };
/** Quick start, soft landing. */
export const easeOut = (x: number): number => 1 - (1 - clamp01(x)) ** 3;

/** The short way round from one angle to another. */
export function turnTo(from: number, to: number): number {
  const d = (to - from) % (Math.PI * 2);
  return d > Math.PI ? d - Math.PI * 2 : d < -Math.PI ? d + Math.PI * 2 : d;
}

let query: MediaQueryList | null | undefined;
/** Did the player ask the system for less motion? */
export function reducedMotion(): boolean {
  if (query === undefined) {
    try { query = matchMedia('(prefers-reduced-motion: reduce)'); } catch { query = null; }
  }
  return !!query?.matches;
}
