// Building stuff of the giant's room (880-899): the child's own bricks, cloth
// off the quilt, and buttons. Real blocks, unlike the furniture: they can be
// dug, carried and built with. Data first, then how they are registered (Blocks.ts)
// and painted (Textures.ts).

import type { Def } from '../../engine/Blocks';
import type { BlockReg } from '../../engine/nether/blocks';
import { mulberry32 } from '../../engine/Noise';
import type { TexKit } from '../../engine/Textures';

export const TOY = { RED: 880, GOLD: 881, SAGE: 882, BLUE: 883, PLUM: 884, CREAM: 885, QUILT: 886, KNIT: 887, FELT: 888, BUTTON_RED: 889, BUTTON_BLUE: 890, BUTTON_CREAM: 891, NIGHT: 892 } as const;
/** id, picture, name, two colours */
const BRICKS: [number, string, string, string, string][] = [
  [TOY.RED, 'red', 'Red Toy Block', '#b9503c', '#e58a6a'], [TOY.GOLD, 'gold', 'Yellow Toy Block', '#c99a3c', '#f0cf7c'], [TOY.SAGE, 'sage', 'Green Toy Block', '#5f9272', '#9cc7a4'],
  [TOY.BLUE, 'blue', 'Blue Toy Block', '#416f9a', '#83aed0'], [TOY.PLUM, 'plum', 'Plum Toy Block', '#7f5475', '#b98dae'], [TOY.CREAM, 'cream', 'Cream Toy Block', '#d2bf96', '#f2e6c8'],
];
const SOFT: [number, string, string][] = [[TOY.QUILT, 'quilt', 'Patchwork Cloth'], [TOY.KNIT, 'knit', 'Knitted Cloth'], [TOY.FELT, 'felt', 'Blue Felt']];
const BUTTONS: [number, string, string, string][] = [[TOY.BUTTON_RED, 'button_red', 'Red Button Block', '#b9503c'], [TOY.BUTTON_BLUE, 'button_blue', 'Blue Button Block', '#416f9a'], [TOY.BUTTON_CREAM, 'button_cream', 'Cream Button Block', '#d8c9a2']];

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

/** a letter, a star, a boat...: what is cut into the sides of the bricks */
const SIGNS = [['..##..', '.#..#.', '#....#', '######', '#....#', '#....#'], ['..##..', '..##..', '######', '.####.', '.#..#.', '#....#'], ['...#..', '..##..', '.###..', '...#..', '######', '.####.'], ['.#..#.', '######', '######', '.####.', '..##..', '......'], ['..##..', '.####.', '######', '#.##.#', '..##..', '..##..'], ['.####.', '#....#', '#.##.#', '#.##.#', '#....#', '.####.']];

type Ctx = CanvasRenderingContext2D;
export function registerToyTextures(k: TexKit, tiles: Record<string, (c: Ctx, x: number, y: number) => void>): void {
  const { Px, mixC, hex } = k;
  type P = InstanceType<typeof Px>;
  const tile = (name: string, make: () => P): void => { tiles[name] = (c, x, y) => { c.clearRect(x, y, 16, 16); make().put(c, x, y); }; };
  BRICKS.forEach(([, t, , a, b], n) => {
    const face = (sign: boolean) => (): P => {
      const r = mulberry32(8600 + n * 3 + (sign ? 1 : 0)), p = new Px().fill((x, y) => { const e = Math.min(x, y, 15 - x, 15 - y); return mixC(hex(a), hex(b), e === 0 ? 0.55 : e === 1 ? 0.1 : 0.16 + (r() - 0.5) * 0.12); });
      // worn at the corners, darker below
      for (let i = 0; i < 16; i++) { p.mul(i, 15, 0.72); p.mul(15, i, 0.84); if (r() < 0.12) p.set(i, 0, b); if (r() < 0.1) p.set(0, i, b); }
      if (sign) SIGNS[n].forEach((row, y) => { for (let x = 0; x < 6; x++) if (row[x] === '#') { p.set(5 + x, 5 + y, mixC(hex(b), [255, 250, 236], 0.45)); p.mul(5 + x, 6 + y, 1); } });
      else { for (const [x, y] of [[4, 4], [11, 4], [4, 11], [11, 11]]) { p.mul(x, y, 0.8); } }
      return p;
    };
    tile(`toy_${t}`, face(false)); tile(`toy_${t}_side`, face(true));
  });
  const patch = ['#b9503c', '#dccba4', '#416f9a', '#c99a3c', '#5f9272', '#7f5475'];
  tile('toy_quilt', () => { const r = mulberry32(8640), p = new Px().fill((x, y) => { const c = patch[((x >> 3) + (y >> 3) * 2 + (x > 7 && y > 7 ? 1 : 0)) % 6], q = (x & 7) === (y & 7) || (x & 7) + (y & 7) === 7; return mixC(hex(c), [255, 244, 224], (q ? 0.18 : 0.04) + r() * 0.05); }); for (let i = 0; i < 16; i++) { p.mul(i, 0, 0.8); p.mul(0, i, 0.8); p.mul(i, 8, 0.8); p.mul(8, i, 0.8); if (i % 2) { p.set(i, 1, '#f4ead4'); p.set(1, i, '#f4ead4'); } } return p; });
  tile('toy_knit', () => new Px().fill((x, y) => { const u = x % 4, v = (y + (u < 2 ? u : 3 - u)) % 4; return ['#d9826a', '#c46a54', '#a94f3f', '#8e3f34'][v]; }));
  tile('toy_felt', () => { const r = mulberry32(8642); return new Px().fill((x, y) => mixC(hex('#46698c'), hex('#6d92b4'), 0.2 + r() * 0.35 + ((x + y) % 8 === 0 ? 0.1 : 0))); });
  for (const [, t, , c] of BUTTONS) tile(`toy_${t}`, () => new Px().fill((x, y) => {
    const X = x - 7.5, Y = y - 7.5, d = Math.hypot(X, Y), hole = Math.min(...[[-2, -2], [2, -2], [-2, 2], [2, 2]].map(([a, b]) => Math.hypot(X - a, Y - b)));
    if (d > 7.6) return (x + y) % 2 ? '#8d6a48' : '#99754f';
    if (hole < 1.1) return '#2c211d';
    return mixC(hex(c), [255, 246, 226], d > 6.4 ? 0.12 : d > 5.2 ? (Y < 0 ? 0.42 : 0.02) : 0.2 + (X + Y) * -0.012);
  }));
  tile('toy_night', () => new Px().fill((x, y) => { const d = Math.hypot(x - 7.5, y - 7.5); return d > 9.4 ? '#8a5a36' : mixC(hex('#ffb566'), hex('#fff3cf'), Math.max(0, 1 - d / 7)); }));
}
