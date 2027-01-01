// The clocktower's own blocks (820-859). No imports: the workers and Blocks.ts
// read this.

export const CT = {
  BRICK: 820, BRICK_OLD: 821,
  /** what you walk on: dark flags with a brass line */
  FLOOR: 822,
  BRASS: 823, BRASS_OLD: 824,
  IRON: 825,
  /** a round lamp behind brass bars */
  LAMP: 826,
  /** milk glass with the light of the great face behind it */
  FACE_GLASS: 827,
  WAX: 828, CANDLE: 829,
  /** the glasshouse */
  MOSAIC: 830, PLANTER: 831,
  PIPES: 832,
  DIAL: 833, DIAL_DARK: 834,
  /** the wood of a clock's case */
  CASE: 835,
} as const;
