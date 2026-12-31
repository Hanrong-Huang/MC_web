// Drift tiles (893-895): roof tiles as light as paper. Nothing holds them, but
// they come down slowly, each to the city it is nearer to, and lie where they
// land. Data and registering (Blocks.ts); tilePaint.ts has the pictures.

import type { Def } from '../../engine/Blocks';
import type { BlockReg } from '../../engine/nether/blocks';

export const DRIFT = { SLATE: 893, GREEN: 894, LAMP: 895 } as const;
export const KINDS: [number, string, string, string, string, string][] = [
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
