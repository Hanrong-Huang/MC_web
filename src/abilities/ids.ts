// The four abilities a player brings home from the rifts: which rift teaches
// which, what they are called, how long they last and rest; the moves two of them
// make together; and what stands where on the wheel.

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

/** What the wheel offers: two abilities that make one move, always in the same order, or one by itself. */
export interface Move { /** its place on the wheel, sixths of a turn clockwise from the top */ at: number; ids: readonly AbilityId[]; name: Msg; line: Msg }
/** Each has a place for good: the hand learns where it is. The places left free are for those still to come. */
export const MOVES: readonly Move[] = [
  { at: 0, ids: ['flip', 'rewind'], name: m('Falling Bell'), line: m('Slam down from above. Time pulls you back up, three times, harder each time.') },
  { at: 1, ids: ['brush', 'rewind'], name: m('Ink Blade'), line: m('The path you just walked turns into a blade. Walk in a circle to cut everyone inside.') },
  { at: 2, ids: ['brush', 'flip'], name: m('Rising Ink'), line: m('Your brushstroke turns gravity over. Monsters on it fall up, then come down hard. You can ride it too.') },
  { at: 3, ids: ['brush', 'shrink'], name: m('Shrinking Ink'), line: m('Monsters that touch your brushstroke turn tiny for 8 seconds. Kick them, or jump on them.') },
  { at: 4, ids: ['shrink', 'flip'], name: m('Gecko'), line: m('Small, and up any wall or ceiling. Nobody sees you. Jump to let go and land on somebody\'s head.') },
  { at: 5, ids: ['rewind', 'shrink'], name: m('Double'), line: m('You go back in time. The one you were stays and fights on, and nobody looks for you.') },
];
export const PLACES = 6;
/** where each stands by itself, until a move that begins with it takes the place */
const ALONE: Record<AbilityId, number> = { flip: 0, brush: 1, shrink: 4, rewind: 5 };

export const idOf = (q: Move): string => q.ids.join('+');
const EVERY = new Set(MOVES.map(idOf));
/** each ability by itself */
export const alone = (a: AbilityId): Move => ({ at: ALONE[a], ids: [a], name: ABILITIES[a].name, line: ABILITIES[a].line });

/** What is at each place, for somebody who has learnt these: the moves they know, and each ability by itself where its place is free. */
export function places(learnt: readonly AbilityId[], known: ReadonlySet<string> = EVERY): (Move | null)[] {
  const out: (Move | null)[] = Array.from({ length: PLACES }, () => null), has = MOVES.filter((q) => known.has(idOf(q)) && q.ids.every((a) => learnt.includes(a)));
  for (const q of has) out[q.at] = q;
  for (const a of learnt) if (!out[ALONE[a]]) out[ALONE[a]] = alone(a);
  return out;
}
/** The one that is meant by these two, in whichever order (older saves hold two that make no move). */
export function fit(learnt: readonly AbilityId[], a: AbilityId | null | undefined, b?: AbilityId | null, known: ReadonlySet<string> = EVERY): Move | null {
  const all = places(learnt, known).filter((q) => !!q);
  return (b && all.find((q) => q.ids.length > 1 && q.ids.includes(a!) && q.ids.includes(b))) || all.find((q) => q.at === ALONE[a!]) || all[0] || null;
}
/** Do these two do something together? */
export const pairs = (a: AbilityId, b: AbilityId): boolean => a !== b && MOVES.some((q) => q.ids.includes(a) && q.ids.includes(b));

/** at an edge the hand may tremble; one by itself is a smaller aim than a move */
const STICKY = 11, SMALL = 8;
/** Which place a direction means (degrees clockwise from the top): the nearest one
 *  that holds something, however far off. `was` is what it meant a moment ago; `turn`
 *  how strongly the hand is going round (in degrees, clockwise): near an edge the place it
 *  goes toward wins. What still rests has a little less room than what is ready. */
export function placeAt(deg: number, was: number | null, all: readonly (Move | null)[], turn = 0, rests?: (i: number) => boolean, sticky = STICKY): number | null {
  const off = (i: number): number => {
    const d = ((i * 360 / PLACES - deg) % 360 + 540) % 360 - 180;
    return Math.abs(d) + (all[i]!.ids.length > 1 ? 0 : SMALL) + (rests?.(i) ? 4 : 0) - Math.max(0, Math.sign(d) * turn);
  };
  let best = -1;
  for (let i = 0; i < all.length; i++) if (all[i] && (best < 0 || off(i) < off(best))) best = i;
  return best < 0 ? null : was !== null && all[was] && off(was) < off(best) + sticky ? was : best;
}
