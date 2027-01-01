// Which tiles come in several versions, and how a face may be turned, so that big
// natural surfaces don't show their tiling. The choice hashes the block's place in
// the world: the same on every remesh and for every player.

/** Turning a tile: 1 = mirrored left-right, 2 = also upside down, 4 = also on its side;
 *  8 = one choice for the whole column of blocks (bark and pillars run on upward). */
export interface Variety { alts: number; top: number; side: number }
const v = (alts: number, top: number, side: number): Variety => ({ alts, top, side });
/** alts = versions beyond the plain one (their tiles are `<name>~1`, `<name>~2` ...). */
export const VARIETY: Record<string, Variety> = {
  stone: v(3, 7, 1), dirt: v(3, 7, 1), grass_top: v(3, 7, 0), grass_side: v(1, 0, 1), sand: v(2, 3, 1), red_sand: v(2, 3, 1),
  gravel: v(2, 7, 1), snow_top: v(2, 7, 1), snow_side: v(1, 0, 1), cobble: v(1, 7, 1), mossy_cobble: v(0, 7, 1),
  netherrack: v(3, 3, 1), blackstone: v(1, 3, 1), soul_sand: v(1, 7, 1), soul_soil: v(1, 7, 1), bedrock: v(1, 7, 1), obsidian: v(1, 7, 1),
  andesite: v(1, 7, 1), tuff: v(1, 7, 1), calcite: v(1, 7, 1), limestone: v(1, 3, 1), mud: v(1, 7, 1), clay: v(0, 7, 1), ice: v(1, 7, 1), packed_ice: v(1, 7, 1),
  moss_block: v(1, 7, 1), mycelium_top: v(1, 7, 0), mycelium_side: v(0, 0, 1), crimson_nylium_top: v(1, 7, 0), warped_nylium_top: v(1, 7, 0),
  crimson_nylium_side: v(0, 0, 1), warped_nylium_side: v(0, 0, 1), nether_wart_block: v(1, 7, 1), warped_wart_block: v(1, 7, 1), magma: v(1, 7, 1),
  leaves: v(1, 7, 1), birch_leaves: v(1, 7, 1), spruce_leaves: v(1, 7, 1), jungle_leaves: v(1, 7, 1), cherry_leaves: v(1, 7, 1), maple_leaves: v(1, 7, 1),
  orange_maple_leaves: v(1, 7, 1), golden_maple_leaves: v(1, 7, 1), bamboo_leaves: v(1, 7, 1),
  planks: v(1, 0, 0), birch_planks: v(1, 0, 0), spruce_planks: v(1, 0, 0), cherry_planks: v(1, 0, 0), maple_planks: v(1, 0, 0), crimson_planks: v(1, 0, 0), warped_planks: v(1, 0, 0),
  coal_ore: v(0, 7, 1), iron_ore: v(0, 3, 1), gold_ore: v(0, 7, 1), diamond_ore: v(0, 1, 1), amethyst_ore: v(0, 1, 1), copper_ore: v(0, 7, 1), lapis_ore: v(0, 7, 1),
  emerald_ore: v(0, 7, 1), nether_quartz_ore: v(0, 7, 1), nether_gold_ore: v(0, 7, 1), glowstone: v(0, 7, 1), shroomlight: v(0, 7, 1),
  terracotta: v(0, 7, 1), red_terracotta: v(0, 3, 1), yellow_terracotta: v(0, 3, 1), sandstone_top: v(0, 3, 0), red_sandstone_top: v(0, 3, 0), sandstone_side: v(0, 0, 1),
  red_sandstone_side: v(0, 0, 1), dripstone_block: v(0, 1, 9), hay_top: v(0, 7, 1), basalt_side: v(0, 1, 9), blackstone_top: v(0, 7, 1),
  log_side: v(0, 1, 9), birch_log_side: v(0, 1, 9), spruce_log_side: v(0, 1, 9), jungle_log_side: v(0, 1, 9), cherry_log_side: v(0, 1, 9), maple_log_side: v(0, 1, 9),
  log_top: v(0, 7, 0), birch_log_top: v(0, 7, 0), spruce_log_top: v(0, 7, 0), jungle_log_top: v(0, 7, 0), cherry_log_top: v(0, 7, 0), maple_log_top: v(0, 7, 0),
  crimson_stem_side: v(0, 1, 9), warped_stem_side: v(0, 1, 9), crimson_stem_top: v(0, 7, 0), warped_stem_top: v(0, 7, 0), basalt_top: v(0, 7, 0),
  brown_mushroom_block: v(0, 7, 1), red_mushroom_block: v(0, 7, 1),
  grass_rise: v(1, 0, 1), snow_rise: v(1, 0, 1), grass_lip: v(1, 0, 1), snow_lip: v(1, 0, 1), sand_lip: v(1, 0, 1),
};
for (const c of ['pink', 'orange', 'yellow', 'purple', 'blue']) VARIETY[`${c}_coral_block`] = v(0, 7, 1);

export const altName = (tile: string, n: number): string => (n ? `${tile}~${n}` : tile);

/** 32 well-mixed bits from a block's place and the face. */
export function placeHash(x: number, y: number, z: number, face: number): number {
  let h = Math.imul(x, 0x9e3779b1) ^ Math.imul(y, 0x85ebca6b) ^ Math.imul(z, 0xc2b2ae35) ^ Math.imul(face + 1, 0x27d4eb2f);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return (h ^ (h >>> 15)) >>> 0;
}
