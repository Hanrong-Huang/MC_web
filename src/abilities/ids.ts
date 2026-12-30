// The four abilities a player brings home from the rifts: which rift teaches
// which, what they are called, how long they last and how long they rest.

import { m, type Msg } from '../i18n';
import type { RiftId } from '../rifts/ids';

export type AbilityId = 'flip' | 'brush' | 'rewind' | 'shrink';
export const ABILITY_IDS: readonly AbilityId[] = ['flip', 'brush', 'rewind', 'shrink'];
export const ABILITY_OF: Partial<Record<RiftId, AbilityId>> = { city: 'flip', ink: 'brush', clock: 'rewind', giant: 'shrink' };

export interface AbilityInfo { name: Msg; /** what it does, in one line */ line: Msg; /** seconds it lasts, seconds it rests */ secs: number; rest: number }
export const ABILITIES: Record<AbilityId, AbilityInfo> = {
  flip: { name: m('Flip'), line: m('Walk on the ceiling for 6 seconds. It has to be within 24 blocks.'), secs: 6, rest: 20 },
  brush: { name: m('Brushstroke'), line: m('Paint a bridge 8 blocks long. It lasts 10 seconds.'), secs: 10, rest: 25 },
  rewind: { name: m('Rewind'), line: m('Back to where you were 4 seconds ago, with the health you had.'), secs: 0, rest: 60 },
  shrink: { name: m('Shrink'), line: m('Small enough for a gap one block high, for 30 seconds.'), secs: 30, rest: 20 },
};
/** both rest this long after they were used together */
export const PAIR_REST = 40;
