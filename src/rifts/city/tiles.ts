// Drift tiles (893-895): roof tiles as light as paper. Nothing holds them, but
// they come down slowly, each to the city it is nearer to, and lie where they
// land. Data and registering (Blocks.ts) first, then the pictures (Textures.ts).

import type { Def } from '../../engine/Blocks';
import type { BlockReg } from '../../engine/nether/blocks';
import { mulberry32 } from '../../engine/Noise';
import type { TexKit } from '../../engine/Textures';

export const DRIFT = { SLATE: 893, GREEN: 894, LAMP: 895 } as const;
const KINDS: [number, string, string, string, string, string][] = [
  [DRIFT.SLATE, 'slate', 'Slate Drift Tiles', '#3f4a5c', '#6f7f96', '#a9b9cc'],
  [DRIFT.GREEN, 'green', 'Green Drift Tiles', '#2f6a5f', '#58a08c', '#a4dcc0'],
];
/** how fast they come down (blocks a second) */
export const DRIFT_FALL = 1.5;
export const drifts = (id: number): boolean => id >= DRIFT.SLATE && id <= DRIFT.LAMP;

export function defineDrift(r: BlockReg, loose: Set<number>): void {
  const add = (id: number, name: string, label: string, sound: Def['sound'], t: string, light = 0): void => {
    r.block({ id, name, label, hardness: 0.4, sound, faces: { top: t, bottom: t, sides: `${t}_side` } });
    r.opaque[id] = 1; r.occlude[id] = 1; if (light) r.lights.set(id, light);
    r.placeable.push(id); r.creative.push(id); loose.add(id);
  };
  for (const [id, t, label] of KINDS) add(id, `drift_tiles_${t}`, label, 'stone', `drift_${t}`);
  add(DRIFT.LAMP, 'drift_lantern', 'Drift Lantern', 'wood', 'drift_lamp', 14);
}

type Ctx = CanvasRenderingContext2D;
export function registerDriftTextures(k: TexKit, tiles: Record<string, (c: Ctx, x: number, y: number) => void>): void {
  const { Px, mixC, hex } = k;
  type P = InstanceType<typeof Px>;
  const tile = (name: string, make: () => P): void => { tiles[name] = (c, x, y) => { c.clearRect(x, y, 16, 16); make().put(c, x, y); }; };
  KINDS.forEach(([, t, , dark, mid, pale], n) => {
    // rows of round tiles, each row over the next; pale rims, a feather's vein in each
    const scales = (rows: number) => (): P => {
      const r = mulberry32(8700 + n * 7 + rows), H = 16 / rows;
      return new Px().fill((x, y) => {
        const row = Math.floor(y / H), u = ((x + (row & 1 ? 4 : 0)) % 8) - 3.5, v = (y % H) / H, arc = 1 - (u * u) / 22;
        if (v > arc) return mixC(hex(dark), [0, 0, 0], 0.25);
        if (v > arc - 0.24) return mixC(hex(pale), hex(mid), r() * 0.3);
        return mixC(hex(mid), hex(dark), Math.abs(u) < 0.6 ? 0 : 0.35 + (r() - 0.5) * 0.2);
      });
    };
    tile(`drift_${t}`, scales(2)); tile(`drift_${t}_side`, scales(3));
  });
  const paper = (side: boolean) => (): P => new Px().fill((x, y) => {
    if (side && (y < 2 || y > 13)) return y === 0 || y === 15 ? '#2c3a48' : '#4d6076';
    if (!side && (x < 2 || y < 2 || x > 13 || y > 13)) return '#4d6076';
    const d = Math.hypot(x - 7.5, (y - 7.5) * (side ? 0.8 : 1));
    return mixC(hex('#9fd8e8'), hex('#f2fcff'), Math.max(0, 1 - d / 8.5) * (side && x % 4 === 0 ? 0.7 : 1));
  });
  tile('drift_lamp', paper(false)); tile('drift_lamp_side', paper(true));
}
