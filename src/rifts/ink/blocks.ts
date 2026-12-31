// The blocks of the painted scroll. Blocks.ts calls this once at its end (as
// it does for the tide lands).

import type { Def } from '../../engine/Blocks';
import type { BlockReg } from '../../engine/nether/blocks';
import { K, washed } from './ids';

export function defineInk(r: BlockReg & { climb: Set<number> }): void {
  const add = (id: number, name: string, label: string, hardness: number, sound: Def['sound'], extra: Partial<Def> = {}, caps?: string): void => {
    const t = `ink_${name}`, c = caps ? `ink_${caps}` : t;
    r.block({ id, name: t, label, hardness, sound, faces: { top: c, bottom: c, sides: t }, ...extra });
    r.opaque[id] = extra.opaque ?? true ? 1 : 0; r.occlude[id] = extra.occludes ?? true ? 1 : 0;
    r.placeable.push(id); r.creative.push(id);
  };
  const pick = { tool: 'pickaxe' } as const, axe = { tool: 'axe' } as const;
  add(K.ROCK, 'rock', 'Azurite Rock', 1.4, 'stone', { ...pick, faces: { top: 'ink_rock_top', bottom: 'ink_rock', sides: 'ink_rock' } });
  add(K.EARTH, 'earth', 'Scroll Earth', 0.6, 'grass', { tool: 'shovel', faces: { top: 'ink_earth_top', bottom: 'ink_rock', sides: 'ink_earth' } });
  add(K.STONE, 'stone', 'Scroll Stone', 1.4, 'stone', pick);
  add(K.SLATE, 'slate', 'Ink Stone', 1.8, 'stone', pick);
  add(K.PLANK, 'plank', 'Scroll Planks', 1.2, 'wood', axe);
  add(K.POST, 'post', 'Scroll Timber', 1.2, 'wood', axe, 'post_top');
  add(K.LACQUER, 'lacquer', 'Cinnabar Lacquer', 1.2, 'wood', axe, 'post_top');
  add(K.TILE, 'tile', 'Malachite Tiles', 1.4, 'stone', pick);
  add(K.JADE, 'jade', 'Dragon Gate Stone', 1.8, 'stone', pick);
  add(K.PAPER, 'paper', 'Rice Paper', 0.2, 'grass', {});
  add(K.SHEET, 'sheet', 'Blank Paper', 0.3, 'grass', {});
  add(K.CHALK, 'chalk', 'Chalk Drawing', 0.4, 'stone', {});
  add(K.INK, 'thick', 'Thick Ink', 0.6, 'stone', {});
  add(K.LANTERN, 'lantern', 'Scroll Lantern', 0.3, 'wood', {}, 'lantern_top');
  add(K.CLOUD, 'cloud', 'Painted Cloud', 0.4, 'sand', {});
  add(K.VINE, 'vine', 'Brush Vine', 0, 'grass', { solid: false, opaque: false, occludes: false });
  add(K.BAMBOO, 'bamboo', 'Scroll Bamboo', 0.8, 'wood', axe, 'bamboo_top');
  add(K.PINE, 'pine', 'Painted Pine', 0.3, 'grass', { opaque: false });
  add(K.BLOSSOM, 'blossom', 'Painted Blossom', 0.3, 'grass', { opaque: false });
  add(K.PLASTER, 'plaster', 'Scroll Plaster', 0.8, 'stone', pick);
  // painted (tiles.ts lays the colours over the plain pictures)
  const names = [['Azurite Plaster', 'Azurite Stone', 'Azurite Timber', 'Azurite Tiles', 'Azurite Earth'], ['Malachite Plaster', 'Malachite Stone', 'Malachite Timber', 'Malachite Roof Tiles', 'Malachite Earth'], ['Ochre Plaster', 'Ochre Stone', 'Ochre Timber', 'Ochre Tiles', 'Ochre Earth'], ['Cinnabar Plaster', 'Cinnabar Stone', 'Cinnabar Timber', 'Cinnabar Tiles', 'Cinnabar Earth'], ['Gamboge Plaster', 'Gamboge Stone', 'Gamboge Timber', 'Gamboge Tiles', 'Gamboge Earth']];
  names.forEach((l, c) => l.forEach((label, s) => add(washed(s, c), `wash_${s}_${c}`, label, [0.8, 1.4, 1.2, 1.4, 0.6][s], (['stone', 'stone', 'wood', 'stone', 'grass'] as const)[s], s === 2 ? axe : s === 4 ? { tool: 'shovel', faces: { top: `ink_wash_4_${c}`, bottom: 'ink_rock', sides: `ink_wash_5_${c}` } } : pick)));
  r.cross.add(K.VINE); r.climb.add(K.VINE);
  r.lights.set(K.LANTERN, 14);
}
