// The four abilities a player brings home from the rifts: which rift teaches
// which, what they are called, how long they last and rest; the six ways two of
// them go together, each at its own place on the wheel; and which two the key
// holds at the moment.

import { m, type Msg } from '../i18n';
import type { RiftId } from '../rifts/ids';

export type AbilityId = 'flip' | 'brush' | 'rewind' | 'shrink';
export const ABILITY_IDS: readonly AbilityId[] = ['flip', 'brush', 'rewind', 'shrink'];
export const ABILITY_OF: Partial<Record<RiftId, AbilityId>> = { city: 'flip', ink: 'brush', clock: 'rewind', giant: 'shrink' };

export interface AbilityInfo { name: Msg; /** what it does, in one line */ line: Msg; /** seconds it lasts, seconds it rests */ secs: number; rest: number }
export const ABILITIES: Record<AbilityId, AbilityInfo> = {
  flip: { name: m('Flip'), line: m('Walk on the ceiling for 6 seconds. Under open sky, you and nearby monsters fall up and then drop. You don\'t get hurt.'), secs: 6, rest: 16 },
  brush: { name: m('Brushstroke'), line: m('Paint a bridge 8 blocks long that lasts 10 seconds. Monsters slow down when they touch the ink.'), secs: 10, rest: 20 },
  rewind: { name: m('Rewind'), line: m('Go back to where you were 4 seconds ago, with the health you had then.'), secs: 1.4, rest: 32 },
  shrink: { name: m('Shrink'), line: m('Small for 30 seconds. You fit through gaps one block high, and monsters can\'t see you unless you hit something.'), secs: 30, rest: 20 },
};
/** both rest this long after they were used together */
export const PAIR_REST = 40;

/** `own`: together they do something of their own; `old`: what they did before still holds;
 *  `not`: not put together yet, the second simply follows the first */
export interface PairInfo { ids: readonly [AbilityId, AbilityId]; kind: 'own' | 'old' | 'not'; name: Msg; line: Msg }
/** Clockwise from the top. Opposite each other lie two pairs that share nothing. */
export const PAIRS: readonly PairInfo[] = [
  { ids: ['flip', 'rewind'], kind: 'own', name: m('Falling Bell'), line: m('Slam down from above. Time pulls you back up, three times, harder each time.') },
  { ids: ['rewind', 'brush'], kind: 'own', name: m('Ink Blade'), line: m('The path you just walked turns into a blade. Walk in a circle to cut everyone inside.') },
  { ids: ['brush', 'flip'], kind: 'old', name: m('Flip and Brushstroke'), line: m('A bridge over your head, and you walk on the bottom of it.') },
  { ids: ['brush', 'shrink'], kind: 'not', name: m('Brushstroke and Shrink'), line: m('These two don\'t combine yet. You get one after the other.') },
  { ids: ['shrink', 'flip'], kind: 'not', name: m('Flip and Shrink'), line: m('These two don\'t combine yet. You get one after the other.') },
  { ids: ['rewind', 'shrink'], kind: 'not', name: m('Shrink and Rewind'), line: m('These two don\'t combine yet. You get one after the other.') },
];
export const pairOf = (a: AbilityId, b: AbilityId): PairInfo => PAIRS.find((p) => p.ids.includes(a) && p.ids.includes(b) && a !== b)!;
/** Do these two do something together? */
export const pairs = (a: AbilityId, b: AbilityId): boolean => a !== b && pairOf(a, b).kind !== 'not';

const TURN = 360 / PAIRS.length, STICKY = 7, STICKY_HALF = 4;
/** Which place, and which half of it, a direction means (degrees clockwise from the
 *  top); `was` is what it meant a moment ago, and holds on a little at an edge. */
export function placeAt(deg: number, was: { i: number; half: number } | null, may: (i: number) => boolean): { i: number; half: number } | null {
  const off = (i: number): number => ((deg - i * TURN) % 360 + 540) % 360 - 180;
  if (was && may(was.i) && Math.abs(off(was.i)) < TURN / 2 + STICKY) {
    const o = off(was.i);
    return { i: was.i, half: was.half ? (o > -STICKY_HALF ? 1 : 0) : o < STICKY_HALF ? 0 : 1 };
  }
  // (a dark place gives way to a lit one right beside it)
  let best = -1, d = TURN * 0.85;
  for (let i = 0; i < PAIRS.length; i++) if (may(i) && Math.abs(off(i)) < d) { d = Math.abs(off(i)); best = i; }
  return best < 0 ? null : { i: best, half: off(best) < 0 ? 0 : 1 };
}

/** What the key holds: the pair that was chosen, or, while its first one rests, the
 *  other two; with nothing else ready, the second alone. */
export function inHand(learnt: readonly AbilityId[], first: AbilityId | null, second: AbilityId | null, rest: Record<AbilityId, number>): { first: AbilityId | null; second: AbilityId | null } {
  if (!first || rest[first] <= 0) return { first, second };
  const o = learnt.filter((a) => a !== first && a !== second).sort((a, b) => rest[a] - rest[b]);
  if (o.length && rest[o[0]] <= 0) return { first: o[0], second: o[1] ?? null };
  if (second && rest[second] <= 0) return { first: second, second: first };
  return { first, second };
}
