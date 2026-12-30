// What lies in the chests of a beaten rift (map marks `chest:<name>`), put there
// once, when the land becomes the player's own. Data only.

import { B, I } from '../../engine/Blocks';
import { GOLDEN_ORB, RIFT_ORB, RIFT_SHARD } from '../../engine/pets/items';
import { CT } from '../clock/ids';
import { TOY } from '../giant/toys';
import { K, washed } from '../ink/ids';

type Lot = [id: number, count: number][];
export const LOOT: Record<string, Lot> = {
  'ink:ferry': [[K.PLASTER, 32], [K.TILE, 24], [K.POST, 16], [K.LANTERN, 4], [I.RICE_BALL, 6]],
  'ink:elder': [[washed(0, 0), 24], [washed(0, 3), 24], [B.ROOF_TILE_STAIRS, 24], [I.FLOWER_TEA, 3], [I.MOONCAKE, 4], [I.EMERALD, 3]],
  'ink:cave': [[I.DIAMOND, 3], [K.JADE, 24], [I.INK_SAC, 6], [RIFT_ORB, 2]],
  'ink:isle': [[I.GOLDEN_APPLE, 2], [K.CLOUD, 32], [K.BLOSSOM, 24], [I.EMERALD, 4]],
  'ink:vault': [[RIFT_SHARD, 2], [GOLDEN_ORB, 1], [I.DIAMOND, 4], [K.JADE, 32], [I.EXPERIENCE_BOTTLE, 6]],
  'clock:town': [[CT.BRICK, 32], [CT.BRASS, 16], [CT.LAMP, 6], [I.BREAD, 6], [I.CLOCK, 1]],
  'clock:shop': [[CT.PIPES, 24], [CT.CASE, 24], [I.REDSTONE, 24], [I.GOLD_INGOT, 6]],
  'clock:cellar': [[I.DIAMOND, 3], [CT.FACE_GLASS, 24], [I.EXPERIENCE_BOTTLE, 4], [RIFT_ORB, 2]],
  'clock:vault': [[RIFT_SHARD, 2], [GOLDEN_ORB, 1], [I.DIAMOND, 4], [CT.DIAL, 32], [I.GOLDEN_APPLE, 1]],
  'giant:bed': [[TOY.QUILT, 24], [TOY.BUTTON_RED, 12], [I.COOKIE, 8], [I.GOLD_NUGGET, 24]],
  'giant:attic': [[TOY.NIGHT, 8], [TOY.FELT, 24], [I.DIAMOND, 3], [I.EMERALD, 4], [RIFT_ORB, 2]],
  'giant:sill': [[B.FLOWER_POT, 4], [I.BONE_MEAL, 24], [I.HONEY_BOTTLE, 3]],
  'giant:vault': [[RIFT_SHARD, 2], [GOLDEN_ORB, 1], [I.DIAMOND, 4], [I.EXPERIENCE_BOTTLE, 6]],
  'city:isle': [[B.ROOF_TILES, 32], [B.PAPER_LANTERN, 6], [I.SAKURA_MOCHI, 4]],
  'city:loft': [[B.CELADON_TILES, 32], [I.EMERALD, 4], [I.HOT_POT, 1]],
  'city:temple': [[I.DIAMOND, 3], [I.GOLDEN_APPLE, 1], [RIFT_ORB, 2]],
  'city:vault': [[RIFT_SHARD, 2], [GOLDEN_ORB, 1], [I.DIAMOND, 4], [I.EXPERIENCE_BOTTLE, 6]],
};
