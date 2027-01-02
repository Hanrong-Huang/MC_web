// Rattan armour: woven from vines. A little better than leather, light in the
// water, and an arrow sticks in the weave; but it burns, and whoever wears it
// burns with it. Every number of it is here, for one piece of the four. No page
// in here, so that it can be tested on its own.

import { I } from './Blocks';
import type { SlotData } from './Persistence';

export const CANE = {
  /** how much less a shot does */ shot: 1 / 12,
  /** how much more fire does */ fire: 1 / 8,
  /** how much longer you burn (both together: about twice the harm of catching fire, unless you find water) */ long: 1 / 16,
  /** faster swimming, slower sinking */ swim: 0.03, sink: 0.07,
};
/** by slot: head, chest, legs, feet */
export const RATTAN = [I.RATTAN_HELMET, I.RATTAN_CHEST, I.RATTAN_LEGS, I.RATTAN_BOOTS];

/** How many pieces of it are worn, 0 to 4. */
export function canes(armor: readonly (SlotData | null)[]): number { let n = 0; for (let i = 0; i < 4; i++) if (armor[i]?.id === RATTAN[i]) n++; return n; }

const HOT = /^(Went up in flames|Went for a dip in the lava|Burn|Stood on hot coals|Walked into a campfire|Fireballed)/;
/** They are made of fire, and so is their touch. */
const FIERY = new Set(['blaze', 'magma_cube', 'cinderling', 'lampwick', 'hornstove', 'shellcrab']);
/** Is this harm done by fire? (`cause`: its English text; `kind`: whoever did it) */
export const isFire = (cause?: string, kind?: string): boolean => (!!cause && HOT.test(cause)) || (!!kind && FIERY.has(kind) && !/^Shot/.test(cause ?? ''));
export const isShot = (cause?: string): boolean => !!cause && /^Shot by/.test(cause);

/** What others see of it: a bit for each piece worn, and 16 while it smoulders. */
export function wornBits(armor: readonly (SlotData | null)[], burning: boolean): number {
  let n = 0;
  for (let i = 0; i < 4; i++) if (armor[i]?.id === RATTAN[i]) n |= 1 << i;
  return n && burning ? n | 16 : n;
}
