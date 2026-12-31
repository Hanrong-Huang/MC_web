// What the echoes hand out. Small lists, better than an ordinary chest, never
// so good that the rest of the game stops mattering.

import { B, I } from '../engine/Blocks';
import type { SlotData } from '../engine/Persistence';
import { RIFT_SHARD } from '../engine/pets/items';

type Row = [id: number, min: number, max: number, weight: number];
/** always there, then so many picked from the list (never one twice) */
interface List { sure: Row[]; some: Row[]; n: number }
const EGG_FOOD: Row = [I.GOLDEN_CARROT, 2, 4, 3];

export const GIFTS = {
  /** the chest in the big house of an upside-down island */
  isle: { sure: [[RIFT_SHARD, 1, 2, 1], [I.DIAMOND, 1, 3, 1]], some: [[I.EMERALD, 2, 5, 3], [I.GOLD_INGOT, 3, 8, 3], [I.GOLDEN_APPLE, 1, 1, 2], [I.WARP_PEARL, 1, 3, 2], [I.EXPERIENCE_BOTTLE, 3, 7, 3], [B.ROOF_TILES, 16, 32, 2], [B.PAPER_LANTERN, 4, 8, 2], EGG_FOOD, [I.GLIDER, 1, 1, 1]], n: 4 },
  /** a crane's pool of ink, painted over */
  ink: { sure: [[RIFT_SHARD, 1, 1, 1], [I.BLACK_DYE, 3, 6, 1]], some: [[I.DIAMOND, 1, 2, 2], [I.EMERALD, 1, 3, 3], [I.LAPIS, 4, 10, 3], [I.RED_DYE, 3, 6, 2], [I.CYAN_DYE, 3, 6, 2], [I.EXPERIENCE_BOTTLE, 2, 5, 3], [I.PAPER_FAN, 1, 1, 1], [B.CHERRY_SAPLING, 1, 2, 1], [I.GOLDEN_APPLE, 1, 1, 1]], n: 2 },
  /** what lies on the table of the bell house, once a night */
  bell: { sure: [[RIFT_SHARD, 1, 2, 1], [I.GOLD_INGOT, 3, 6, 1]], some: [[I.DIAMOND, 1, 3, 3], [I.GOLDEN_APPLE, 1, 1, 2], [I.WARP_PEARL, 1, 3, 2], [I.EXPERIENCE_BOTTLE, 4, 8, 3], [I.SPYGLASS, 1, 1, 1], [I.EMERALD, 2, 4, 2]], n: 2 },
  /** from the family under the teacup, once a day */
  cup: { sure: [], some: [[I.COOKIE, 3, 6, 4], [I.STRING, 3, 6, 2], [I.GOLDEN_CARROT, 1, 2, 2], [I.MELON_SEEDS, 2, 5, 1], [I.APPLE, 2, 4, 2], [B.LANTERN, 1, 2, 2]], n: 2 },
  /** and for a coat button */
  button: { sure: [[RIFT_SHARD, 1, 1, 1]], some: [[I.EMERALD, 1, 2, 3], [I.GOLD_INGOT, 1, 3, 3], [I.EXPERIENCE_BOTTLE, 2, 4, 2], [I.DIAMOND, 1, 1, 1]], n: 1 },
} satisfies Record<string, List>;

export function gift(what: keyof typeof GIFTS, rnd: () => number = Math.random): SlotData[] {
  const l: List = GIFTS[what], left = l.some.slice(), out: SlotData[] = [];
  const put = ([id, a, b]: Row): void => { out.push({ id, count: a + Math.floor(rnd() * (b - a + 1)) }); };
  l.sure.forEach(put);
  for (let i = 0; i < l.n && left.length; i++) {
    let r = rnd() * left.reduce((s, e) => s + e[3], 0), k = 0;
    while (k < left.length - 1 && (r -= left[k][3]) > 0) k++;
    put(left.splice(k, 1)[0]);
  }
  return out;
}

/** what the player is told when the first change has come */
export const NEWS: Record<'city' | 'ink' | 'clock' | 'giant', string> = {
  city: 'An island is hanging upside down in the sky. Stand under it and use Flip to get up there.',
  ink: 'Now ink cranes fly over when it rains. Follow one and see where it lands.',
  clock: 'The clock face is whole again. At midnight, listen for a bell in the Overworld.',
  giant: 'A giant came past here and left a teacup. There\'s a door in the bottom for small visitors.',
};
