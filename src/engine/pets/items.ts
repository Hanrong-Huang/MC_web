// The three catching orbs and the shard that comes out of rifts. Pure data with
// no imports: Blocks.ts (and through it the server) registers items from here.
// Ids 650-659 are this module's (blocks from 655).

/** the plain orb, registered by Blocks.ts (I.MOB_CATCHER) */
export const RIFT_ORB = 182;
export const GOLDEN_ORB = 650;
export const HEART_ORB = 651;
export const RIFT_SHARD = 652;
/** the basket pets live at */
export const PET_BED = 655;

const ORBS = new Set<number>([RIFT_ORB, GOLDEN_ORB, HEART_ORB]);
/** An empty orb, ready to throw? */
export const isOrb = (id: number | undefined): boolean => id !== undefined && ORBS.has(id);

export const PET_ITEMS = [
  { id: GOLDEN_ORB, name: 'golden_rift_orb', label: 'Golden Rift Orb', sprite: 'golden_rift_orb', stack: 16 },
  { id: HEART_ORB, name: 'riftheart_orb', label: 'Riftheart Orb', sprite: 'riftheart_orb', stack: 16 },
  { id: RIFT_SHARD, name: 'rift_shard', label: 'Rift Shard', sprite: 'rift_shard', stack: 64 },
];

/** Gold round a plain orb; a diamond and a shard on a golden one. (Shards have no recipe.) */
export const orbRecipes = (gold: number, diamond: number): { shape: number[][]; out: number; n: number }[] => [
  { shape: [[0, gold, 0], [gold, RIFT_ORB, gold], [0, gold, 0]], out: GOLDEN_ORB, n: 1 },
  { shape: [[diamond], [GOLDEN_ORB], [RIFT_SHARD]], out: HEART_ORB, n: 1 },
];
