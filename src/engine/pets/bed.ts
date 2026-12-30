// The pet bed: a wicker basket with a cushion. Its shape and recipe (picture:
// bedTiles.ts; what happens at it: home.ts). The server loads this too.

import type { Box, Def } from '../Blocks';
import { PET_BED } from './items';

const b = (...v: number[]): Box => v.map((n) => n / 16) as Box;
/** cushion, four sides and the corners between them */
export const BED_BOXES: Box[] = [
  b(2, 0, 2, 14, 4, 14),
  b(3, 0, 0, 13, 6, 2), b(3, 0, 14, 13, 6, 16), b(0, 0, 3, 2, 6, 13), b(14, 0, 3, 16, 6, 13),
  b(1, 0, 1, 3, 7, 3), b(13, 0, 1, 15, 7, 3), b(1, 0, 13, 3, 7, 15), b(13, 0, 13, 15, 7, 15),
];
export const bedShape = (collide: boolean): Box[] => (collide ? [b(0, 0, 0, 16, 4, 16)] : [b(0, 0, 0, 16, 7, 16)]);

export function defineBed(r: { block(d: Partial<Def> & { id: number; name: string; label: string; hardness: number; sound: Def['sound']; faces: Def['faces'] }): void; opaque: Uint8Array; occlude: Uint8Array; shaped: Set<number>[]; placeable: number[]; creative: number[]; after: number }): void {
  r.block({ id: PET_BED, name: 'pet_bed', label: 'Pet Bed', hardness: 0.6, sound: 'wood', tool: 'axe', fuel: 15, opaque: false, occludes: false, faces: { top: 'pet_bed_top', bottom: 'pet_bed_side', sides: 'pet_bed_side' } });
  r.opaque[PET_BED] = 0; r.occlude[PET_BED] = 0;
  for (const s of r.shaped) s.add(PET_BED);
  for (const l of [r.placeable, r.creative]) { const i = l.indexOf(r.after); l.splice(i < 0 ? l.length : i + 1, 0, PET_BED); }
}

/** wool in a frame of sticks */
export const bedRecipes = (wool: number, stick: number): { shape: number[][]; out: number; n: number }[] => [
  { shape: [[stick, wool, stick], [stick, stick, stick]], out: PET_BED, n: 1 },
];
