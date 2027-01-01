// Which cells of a chunk hold redstone parts (the world keeps a list of them).

import { ID_LIMIT, REDSTONE_IDS, PLATE_IDS, POLL_IDS } from './Blocks';

/** per id: 1 = redstone part, 2 = pressure plate, 4 = re-read on a timer */
export const REDSTONE_LUT = new Uint8Array(ID_LIMIT);
for (const id of REDSTONE_IDS) REDSTONE_LUT[id] = 1 | (PLATE_IDS.has(id) ? 2 : 0) | (POLL_IDS.has(id) ? 4 : 0);

/** Packed indices of a chunk's redstone parts. */
export function redstoneCells(data: Uint16Array): number[] {
  const out: number[] = [];
  for (let i = 0; i < data.length; i++) if (REDSTONE_LUT[data[i]]) out.push(i);
  return out;
}
