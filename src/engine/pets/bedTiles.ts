// The pictures of the pet bed.

import type { Px } from '../TexturesKit';
import { mulberry32 } from '../Noise';
import type { TexKit } from '../Textures';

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
