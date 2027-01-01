// Block definitions of the clocktower. Blocks.ts calls this once at its end.

import type { Def } from '../../engine/Blocks';
import type { BlockReg } from '../../engine/nether/blocks';
import { CT } from './ids';

export function defineClock(r: BlockReg): void {
  const all = (t: string): Def['faces'] => ({ top: t, bottom: t, sides: t });
  const add = (id: number, name: string, label: string, hardness: number, sound: Def['sound'], faces: Def['faces'], light = 0): void => {
    r.block({ id, name, label, hardness, sound, faces, tool: 'pickaxe' });
    r.opaque[id] = 1; r.occlude[id] = 1;
    if (light) r.lights.set(id, light);
    r.placeable.push(id); r.creative.push(id);
  };
  add(CT.BRICK, 'clocktower_bricks', 'Clocktower Bricks', 1.6, 'stone', all('ct_brick'));
  add(CT.BRICK_OLD, 'worn_clocktower_bricks', 'Worn Clocktower Bricks', 1.4, 'stone', all('ct_brick_old'));
  add(CT.FLOOR, 'clocktower_flags', 'Clocktower Flags', 1.6, 'stone', { top: 'ct_floor', bottom: 'ct_floor', sides: 'ct_floor_side' });
  add(CT.BRASS, 'brass_plate', 'Brass Plate', 2, 'stone', all('ct_brass'));
  add(CT.BRASS_OLD, 'tarnished_brass', 'Tarnished Brass', 2, 'stone', all('ct_brass_old'));
  add(CT.IRON, 'riveted_iron', 'Riveted Iron', 2, 'stone', all('ct_iron'));
  add(CT.LAMP, 'brass_lamp', 'Brass Lamp', 0.8, 'glass', { top: 'ct_brass', bottom: 'ct_brass', sides: 'ct_lamp' }, 14);
  add(CT.FACE_GLASS, 'clock_glass', 'Clock Glass', 0.8, 'glass', all('ct_glass'), 10);
  add(CT.WAX, 'candle_wax', 'Candle Wax', 0.5, 'stone', { top: 'ct_wax_top', bottom: 'ct_wax_top', sides: 'ct_wax' });
  add(CT.CANDLE, 'great_candle', 'Great Candle', 0.5, 'stone', { top: 'ct_candle_top', bottom: 'ct_wax_top', sides: 'ct_candle' }, 13);
  add(CT.MOSAIC, 'glasshouse_tiles', 'Glasshouse Tiles', 1.4, 'stone', { top: 'ct_mosaic', bottom: 'ct_mosaic', sides: 'ct_mosaic_side' });
  add(CT.PLANTER, 'brass_planter', 'Brass Planter', 1.4, 'stone', { top: 'ct_soil', bottom: 'ct_brass_old', sides: 'ct_planter' });
  add(CT.PIPES, 'copper_pipes', 'Copper Pipes', 1.6, 'stone', { top: 'ct_iron', bottom: 'ct_iron', sides: 'ct_pipes' });
  add(CT.DIAL, 'dial_stone', 'Dial Stone', 1.6, 'stone', all('ct_dial'));
  add(CT.DIAL_DARK, 'dark_dial_stone', 'Dark Dial Stone', 1.6, 'stone', all('ct_dial_dark'));
  add(CT.CASE, 'clock_case', 'Clock Case', 1.4, 'wood', { top: 'ct_case_top', bottom: 'ct_case_top', sides: 'ct_case' });
}
