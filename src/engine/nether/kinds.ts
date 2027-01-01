// The creatures of the tide lands, as data (no imports: mobs/kinds.ts folds
// these into its own tables, and the server reads those).

export const TIDE_KINDS = ['lampwick', 'shellcrab', 'hornstove', 'charcoal_trader', 'wavestrider', 'ash_fox', 'bone_whale', 'forge_guard'] as const;
export type TideKind = typeof TIDE_KINDS[number];

export const TIDE_LABELS: Record<TideKind, string> = {
  lampwick: 'Lampwick', shellcrab: 'Shellcrab', hornstove: 'Hornstove', charcoal_trader: 'Charcoal Trader',
  wavestrider: 'Wavestrider', ash_fox: 'Ash Fox', bone_whale: 'Bone Whale', forge_guard: 'Forge Guard',
};
export const TIDE_STATS: Record<TideKind, { box: { w: number; h: number }; hp: number; speed: number; hostile: boolean }> = {
  lampwick: { box: { w: 0.7, h: 1.1 }, hp: 14, speed: 3.2, hostile: true },
  shellcrab: { box: { w: 1.1, h: 0.8 }, hp: 18, speed: 2.4, hostile: true },
  hornstove: { box: { w: 1.4, h: 1.5 }, hp: 36, speed: 2, hostile: true },
  charcoal_trader: { box: { w: 0.7, h: 1.9 }, hp: 24, speed: 1.1, hostile: false },
  wavestrider: { box: { w: 1.1, h: 1.4 }, hp: 24, speed: 2.1, hostile: false },
  ash_fox: { box: { w: 0.6, h: 0.7 }, hp: 10, speed: 2.6, hostile: false },
  bone_whale: { box: { w: 3.6, h: 2.5 }, hp: 60, speed: 2.4, hostile: false },
  forge_guard: { box: { w: 0.9, h: 2.2 }, hp: 34, speed: 1.7, hostile: true },
};
/** [registry name, fallback, min, max, chance?] */
export const TIDE_LOOT: Partial<Record<TideKind, [string, string | null, number, number, number?][]>> = {
  lampwick: [['blaze_rod', null, 0, 1], ['string', null, 0, 1]],
  shellcrab: [['magma_cream', null, 0, 1], ['molten_scale', null, 0, 1, 0.6]],
  hornstove: [['coal', null, 1, 3], ['iron_ingot', null, 0, 2], ['leather', null, 0, 1]],
  charcoal_trader: [['coal', null, 1, 3]], wavestrider: [['molten_scale', null, 0, 1]], ash_fox: [['string', null, 0, 1]],
  bone_whale: [['bone', null, 4, 9], ['molten_scale', null, 1, 3]],
  forge_guard: [['iron_ingot', null, 1, 3], ['molten_scale', null, 0, 1, 0.5]],
};
/** Shrug off fire and lava (all of them do). */
export const TIDE_GLOW: Record<TideKind, number> = {
  lampwick: 0xffc060, shellcrab: 0xff7a30, hornstove: 0xff5a20, charcoal_trader: 0x7ff0e0, wavestrider: 0x50d0c0, ash_fox: 0xffa050, bone_whale: 0xf0e4c8, forge_guard: 0xffb040,
};
