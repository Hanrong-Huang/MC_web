// The blocks of the unfinished world. Blocks.ts calls this once at its end.

import type { Def } from '../../engine/Blocks';
import type { BlockReg } from '../../engine/nether/blocks';
import { PB } from './ids';

export function definePatch(r: BlockReg & { slabs: Set<number>; shaped: Set<number>[] }): void {
  const add = (id: number, name: string, label: string, sound: Def['sound'], extra: Partial<Def> = {}, top = name, light = 0): void => {
    r.block({ id, name: `toy_${name}`, label, hardness: 0.6, sound, faces: { top: `toy_${top}`, bottom: `toy_${top}`, sides: `toy_${name}` }, ...extra });
    r.opaque[id] = extra.opaque ?? true ? 1 : 0; r.occlude[id] = extra.occludes ?? true ? 1 : 0;
    if (light) r.lights.set(id, light);
    r.placeable.push(id); r.creative.push(id);
  };
  add(PB.BLANK, 'blank', 'Blank Toy Block', 'wood');
  add(PB.RED, 'red', 'Red Toy Block', 'wood');
  add(PB.BLUE, 'blue', 'Blue Toy Block', 'wood');
  add(PB.YELLOW, 'yellow', 'Yellow Toy Block', 'wood');
  add(PB.GREEN, 'green', 'Green Toy Block', 'wood');
  add(PB.PLUM, 'plum', 'Plum Toy Block', 'wood');
  add(PB.PAPER, 'paper', 'Squared Paper', 'grass');
  add(PB.ROAD, 'road', 'Ink Road', 'sand');
  add(PB.TABLE, 'table', 'Table Top', 'wood');
  add(PB.ROOF, 'roof', 'Toy Roof', 'wood');
  add(PB.WINDOW, 'window', 'Toy Window', 'glass', {}, 'blank', 13);
  add(PB.LINES, 'lines', 'Pencil Block', 'grass', { opaque: false, occludes: false });
  add(PB.PENCIL, 'pencil', 'Pencil Wood', 'wood');
  add(PB.RUBBER, 'rubber', 'Rubber', 'grass');
  add(PB.FELT, 'felt', 'Green Felt', 'grass', { faces: { top: 'toy_felt', bottom: 'toy_table', sides: 'toy_felt_side' } });
  add(PB.ROAD_SLAB, 'road_slab', 'Ink Road Slab', 'sand', { opaque: false, occludes: false, faces: { top: 'toy_road', bottom: 'toy_road', sides: 'toy_road' } });
  r.slabs.add(PB.ROAD_SLAB);
  for (const s of r.shaped) s.add(PB.ROAD_SLAB);
  add(PB.LAST, 'last', 'The Last Block', 'wood', {}, 'last', 14);
}
