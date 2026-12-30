// Building stuff of the giant's room (880-899): the child's own bricks, cloth
// off the quilt, and buttons. Real blocks, unlike the furniture: they can be
// dug, carried and built with. Data first, then how they are registered (Blocks.ts);
// toyTiles.ts paints them.

import type { Def } from '../../engine/Blocks';
import type { BlockReg } from '../../engine/nether/blocks';

export const TOY = { RED: 880, GOLD: 881, SAGE: 882, BLUE: 883, PLUM: 884, CREAM: 885, QUILT: 886, KNIT: 887, FELT: 888, BUTTON_RED: 889, BUTTON_BLUE: 890, BUTTON_CREAM: 891, NIGHT: 892 } as const;
/** id, picture, name, two colours */
export const BRICKS: [number, string, string, string, string][] = [
  [TOY.RED, 'red', 'Red Toy Block', '#b9503c', '#e58a6a'], [TOY.GOLD, 'gold', 'Yellow Toy Block', '#c99a3c', '#f0cf7c'], [TOY.SAGE, 'sage', 'Green Toy Block', '#5f9272', '#9cc7a4'],
  [TOY.BLUE, 'blue', 'Blue Toy Block', '#416f9a', '#83aed0'], [TOY.PLUM, 'plum', 'Plum Toy Block', '#7f5475', '#b98dae'], [TOY.CREAM, 'cream', 'Cream Toy Block', '#d2bf96', '#f2e6c8'],
];
const SOFT: [number, string, string][] = [[TOY.QUILT, 'quilt', 'Patchwork Cloth'], [TOY.KNIT, 'knit', 'Knitted Cloth'], [TOY.FELT, 'felt', 'Blue Felt']];
export const BUTTONS: [number, string, string, string][] = [[TOY.BUTTON_RED, 'button_red', 'Red Button Block', '#b9503c'], [TOY.BUTTON_BLUE, 'button_blue', 'Blue Button Block', '#416f9a'], [TOY.BUTTON_CREAM, 'button_cream', 'Cream Button Block', '#d8c9a2']];

export function defineToys(r: BlockReg): void {
  const add = (id: number, name: string, label: string, hardness: number, sound: Def['sound'], faces: Def['faces'], light = 0): void => {
    r.block({ id, name, label, hardness, sound, faces });
    r.opaque[id] = 1; r.occlude[id] = 1; if (light) r.lights.set(id, light);
    r.placeable.push(id); r.creative.push(id);
  };
  const all = (t: string): Def['faces'] => ({ top: t, bottom: t, sides: t });
  for (const [id, t, label] of BRICKS) add(id, `toy_block_${t}`, label, 0.7, 'wood', { top: `toy_${t}`, bottom: `toy_${t}`, sides: `toy_${t}_side` });
  for (const [id, t, label] of SOFT) add(id, `toy_${t}`, label, 0.5, 'grass', all(`toy_${t}`));
  for (const [id, t, label] of BUTTONS) add(id, `toy_${t}`, label, 0.7, 'wood', all(`toy_${t}`));
  add(TOY.NIGHT, 'toy_night_light', 'Little Night Light', 0.4, 'glass', all('toy_night'), 14);
}
