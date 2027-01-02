// What the things in the giant's room are made of, for feet and blades. They
// are solid and can't be seen or dug: the furniture itself is drawn as large
// painted shapes (set.ts), and these blocks fill it. Blocks.ts calls this once.

import type { Def } from '../../engine/Blocks';

export const G = { WOOD: 860, CLOTH: 861, PAPER: 862, TIN: 863 } as const;
/** Where a land ends: nothing is drawn of it, and nothing of what leans against
 *  it on that side either (faces nobody could ever see). */
export const RIM = 879;
/** ids the mesher draws nothing for */
export const UNSEEN = [860, 878] as const;

type Reg = (d: Partial<Def> & { id: number; name: string; label: string; hardness: number; sound: Def['sound']; faces: Def['faces'] }) => void;

export function defineGiant(block: Reg, opaque: Uint8Array, occlude: Uint8Array): void {
  for (const [id, name, label, sound, tile] of [
    [G.WOOD, 'giant_wood', 'Giant Wood', 'wood', 'planks'], [G.CLOTH, 'giant_cloth', 'Giant Cloth', 'grass', 'wool'],
    [G.PAPER, 'giant_paper', 'Giant Paper', 'sand', 'quartz_block'], [G.TIN, 'giant_tin', 'Giant Tin', 'stone', 'iron_block'],
  ] as const) {
    block({ id, name, label, hardness: -1, sound, faces: { top: tile, bottom: tile, sides: tile }, drop: null, opaque: false, occludes: false });
    opaque[id] = 0; occlude[id] = 0;
  }
  block({ id: RIM, name: 'rift_rim', label: 'Rim of the Rift', hardness: -1, sound: 'stone', faces: { top: 'stone', bottom: 'stone', sides: 'stone' }, drop: null });
  opaque[RIM] = 1; occlude[RIM] = 1;
}
