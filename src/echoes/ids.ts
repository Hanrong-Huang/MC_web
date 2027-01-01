// Ids of what beaten rifts bring into the main world: 900-919 blocks, 920-939
// items. No imports: the workers and the server read this through Blocks.ts.

export const E = {
  // one from each boss (src/trophies)
  TILE_LANTERN: 900, LIVING_PICTURE: 901, HOUSE_CLOCK: 902, TIN_CAT: 903, BLANK_BLOCK: 904,
  // what a giant left in the grass
  CHINA: 905, CHINA_BLUE: 906, TEA: 907, CUP_DOOR: 908, THIMBLE: 909,
  BUTTON_RED: 910, BUTTON_BLUE: 911, BUTTON_GOLD: 912,
  TINY_TABLE: 913, TINY_BEDS: 914, TINY_STOVE: 915,
  // to wear and to hold (src/gear)
  TILE_BOOTS: 920, STRAW_CLOAK: 921, POCKET_WATCH: 922, PIN_LANCE: 923,
} as const;

export const TROPHIES: readonly number[] = [E.TILE_LANTERN, E.LIVING_PICTURE, E.HOUSE_CLOCK, E.TIN_CAT, E.BLANK_BLOCK];
export const isTrophy = (id: number): boolean => id >= E.TILE_LANTERN && id <= E.BLANK_BLOCK;
export const BUTTONS: readonly number[] = [E.BUTTON_RED, E.BUTTON_BLUE, E.BUTTON_GOLD];
