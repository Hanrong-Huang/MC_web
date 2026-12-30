// What lies in the chests of the tide lands: the tide's own things down on the
// flats, better ones up high, in the skulls, the cities and under the singing glass.

import { B, I, registryId } from '../Blocks';
import type { SlotData } from '../Persistence';
import type { World } from '../World';
import { cityNear } from './cities';
import { HIGH_Y, N } from './ids';
import type { LandGen } from './LandGen';

type Row = [number | string, number, number, number, Record<string, number>?];
const FLATS: Row[] = [
  [N.TIDE_GLASS, 2, 6, 16], [I.GOLD_INGOT, 1, 4, 10], [I.IRON_INGOT, 1, 5, 9], [I.QUARTZ, 2, 8, 8], [I.ARROW, 4, 12, 6], [I.FLINT_AND_STEEL, 1, 1, 4],
  [B.OBSIDIAN, 1, 4, 5], [I.GOLDEN_CARROT, 1, 4, 4], [B.GLOWSTONE, 1, 4, 5], [I.POTION_FIRE_RESISTANCE, 1, 1, 5], [N.MOLTEN_SCALE, 1, 2, 5], [I.DIAMOND, 1, 1, 2],
];
const HIGH: Row[] = [
  [N.TIDE_GLASS, 3, 9, 12], [N.MOLTEN_SCALE, 1, 3, 9], [I.DIAMOND, 1, 4, 8], [I.GOLD_INGOT, 3, 8, 9], ['blaze_rod', 1, 3, 7], ['netherite_scrap', 1, 1, 4],
  [I.GOLDEN_APPLE, 1, 2, 5], [I.POTION_FIRE_RESISTANCE, 1, 2, 6], [I.DIAMOND_SWORD, 1, 1, 2, { sharpness: 2 }], [I.DIAMOND_PICK, 1, 1, 2, { efficiency: 3 }],
  [I.IRON_CHEST, 1, 1, 3, { protection: 2 }], [I.WARP_PEARL, 1, 3, 4], [I.EXPERIENCE_BOTTLE, 2, 5, 5], [I.ENCHANTED_GOLDEN_APPLE, 1, 1, 1],
];

/** Roll a chest's things into its slots, the first time it is opened. */
export function fillTideChest(slots: (SlotData | null)[], w: World, x: number, y: number, z: number): void {
  const rich = !!cityNear(w.generator.nether as LandGen, x, z);
  const pool = (y <= HIGH_Y - 2 && !rich ? FLATS : HIGH).map((r): [number, Row] => [typeof r[0] === 'number' ? r[0] : registryId(r[0], 0), r]).filter(([id]) => id > 0);
  const total = pool.reduce((s, [, r]) => s + r[3], 0), n = (rich ? 6 : 4) + Math.floor(Math.random() * 3);
  for (let i = 0; i < n; i++) {
    let q = Math.random() * total, e = pool[0];
    for (const c of pool) { q -= c[1][3]; if (q <= 0) { e = c; break; } }
    const [, min, max, , ench] = e[1], at = Math.floor(Math.random() * slots.length);
    if (slots[at]) continue;
    slots[at] = { id: e[0], count: min + Math.floor(Math.random() * (max - min + 1)), ...(ench ? { ench: { ...ench } } : {}) };
  }
}
