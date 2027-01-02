// Their definitions. Blocks.ts calls this once at its end (as it does for the rifts).

import type { Def } from '../engine/Blocks';
import type { BlockReg } from '../engine/nether/blocks';
import { E, isTrophy } from './ids';

export function defineEchoes(r: BlockReg & { shaped: Set<number>[] }): void {
  const add = (id: number, name: string, label: string, hardness: number, sound: Def['sound'], tile: string, extra: Partial<Def> = {}, shaped = true, light = 0): void => {
    r.block({ id, name, label, hardness, sound, faces: { top: tile, bottom: tile, sides: tile }, ...(shaped ? { opaque: false, occludes: false } : {}), ...extra });
    r.opaque[id] = shaped ? 0 : 1; r.occlude[id] = shaped ? 0 : 1;
    if (shaped) for (const s of r.shaped) s.add(id);
    if (light) r.lights.set(id, light);
    // (a trophy is won, not built with: it is on the creative list all the same)
    if (!isTrophy(id)) r.placeable.push(id);
    r.creative.push(id);
  };
  // (they go back into the bag by themselves when they are taken down: Trophies.ts)
  const won = { stack: 1, drop: null } as const;
  add(E.TILE_LANTERN, 'upturned_lantern', 'Upturned Lantern', 0.4, 'wood', 'tr_bronze', won, true, 13);
  add(E.LIVING_PICTURE, 'living_picture', 'Living Picture', 0.4, 'wood', 'tr_bronze', won);
  add(E.HOUSE_CLOCK, 'longcase_clock', 'Longcase Clock', 0.6, 'wood', 'tr_bronze', won);
  add(E.TIN_CAT, 'purring_cat', 'Purring Tin Cat', 0.4, 'stone', 'tr_bronze', won);
  add(E.BLANK_BLOCK, 'unpainted_block', 'Unpainted Block', 0.4, 'wood', 'tr_bronze', won);
  add(E.CHINA, 'china', 'China', 0.8, 'glass', 'cup_china', {}, false);
  add(E.CHINA_BLUE, 'blue_china', 'Blue China', 0.8, 'glass', 'cup_china_blue', { faces: { top: 'cup_china', bottom: 'cup_china', sides: 'cup_china_blue' } }, false);
  add(E.TEA, 'cold_tea', 'Cold Tea', 0.3, 'sand', 'cup_tea', {}, false);
  add(E.CUP_DOOR, 'tiny_door', 'Tiny Door', 0.8, 'glass', 'cup_china');
  add(E.THIMBLE, 'thimble', 'Thimble', 0.6, 'stone', 'thimble');
  add(E.BUTTON_RED, 'red_button', 'Red Coat Button', 0.3, 'wood', 'button_red');
  add(E.BUTTON_BLUE, 'blue_button', 'Blue Coat Button', 0.3, 'wood', 'button_blue');
  add(E.BUTTON_GOLD, 'gold_button', 'Golden Coat Button', 0.3, 'stone', 'button_gold');
  add(E.TINY_TABLE, 'tiny_table', 'Tiny Table', 0.3, 'wood', 'planks');
  add(E.TINY_BEDS, 'tiny_beds', 'Tiny Beds', 0.3, 'wood', 'planks');
  add(E.TINY_STOVE, 'tiny_stove', 'Tiny Stove', 0.6, 'stone', 'bricks', {}, true, 11);

  const wear = (id: number, name: string, label: string, durability: number, more: Partial<Def>): void => { r.item({ id, name, label, sprite: name, stack: 1, durability, ...more }); r.creative.push(id); };
  wear(E.TILE_BOOTS, 'tile_boots', 'Tile-Soled Boots', 420, { armor: { slot: 3, points: 2 } });
  wear(E.STRAW_CLOAK, 'straw_cloak', 'Straw Cloak', 380, { armor: { slot: 1, points: 6 } });
  wear(E.POCKET_WATCH, 'pocket_watch', 'Pocket Watch', 90, {});
  wear(E.PIN_LANCE, 'pin_lance', 'Pin Lance', 640, { toolInfo: { kind: 'sword', tier: 6, damage: 6 } });
}
