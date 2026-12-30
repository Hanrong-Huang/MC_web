// The pet bed: a wicker basket with a cushion. Its shape, picture and recipe;
// what happens at it is in home.ts. (Blocks.ts, Mesher.ts, Textures.ts and
// Inventory.ts each take their part from here.)

import type { Box, Def } from '../Blocks';
import type { Px } from '../TexturesKit';
import { mulberry32 } from '../Noise';
import type { TexKit } from '../Textures';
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

export function registerBedTextures(k: TexKit, tiles: Record<string, (c: CanvasRenderingContext2D, x: number, y: number) => void>): void {
  const { Px: Pix, pal, mixC, hex } = k;
  const tile = (name: string, make: () => Px): void => { tiles[name] = (c, x, y) => { c.clearRect(x, y, 16, 16); make().put(c, x, y); }; };
  const W = pal(['#6b4423', '#8a5c30', '#a87540', '#c49155', '#dcb074']);
  // canes that go over and under each other
  const weave = (x: number, y: number): ReturnType<typeof hex> => {
    const over = ((x >> 1) + (y >> 1)) % 2 === 0, first = (over ? y : x) % 2 === 0;
    return W[over ? (first ? 4 : 2) : first ? 3 : 1];
  };
  tile('pet_bed_side', () => {
    const p = new Pix().fill(weave), r = mulberry32(6551);
    for (let x = 0; x < 16; x++) { p.set(x, 9, W[4]); p.set(x, 10, W[3]); p.mul(x, 11, 0.72); p.mul(x, 15, 0.7); }
    for (let i = 0; i < 9; i++) p.mul((r() * 16) | 0, 11 + ((r() * 5) | 0), 0.86);
    return p;
  });
  tile('pet_bed_top', () => {
    const p = new Pix().fill(weave), r = mulberry32(6552), C = pal(['#b9524a', '#cf675b', '#e07d6c', '#ec9782']);
    for (let y = 2; y < 14; y++) for (let x = 2; x < 14; x++) {
      const d = Math.hypot(x - 7.5, y - 7.5) / 8;
      p.set(x, y, mixC(C[d < 0.35 ? 3 : d < 0.6 ? 2 : d < 0.85 ? 1 : 0], C[2], r() * 0.35));
    }
    for (let i = 2; i < 14; i++) for (const [x, y] of [[i, 2], [i, 13], [2, i], [13, i]]) p.mul(x, y, 0.72);
    // a paw
    for (const [x, y] of [[5, 6], [5, 5], [7, 4], [7, 5], [8, 4], [8, 5], [10, 5], [10, 6], [6, 8], [7, 7], [8, 7], [9, 8], [7, 8], [8, 8], [6, 9], [7, 9], [8, 9], [9, 9]]) p.set(x, y, '#fbe9d2');
    return p;
  });
}
