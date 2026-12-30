import { B } from '../../engine/Blocks';
import type { RiftMap } from '../build';
export function buildCity(m: RiftMap): void {
  m.box(0, 39, 0, 63, 40, 63, B.STONE_BRICKS);
  m.box(0, 60, 0, 63, 61, 63, B.STONE_BRICKS);
  for (let x = 4; x < 64; x += 8) for (let z = 4; z < 64; z += 8) { m.put(x, 41, z, B.LANTERN); m.put(x, 59, z, B.LANTERN, 1); }
  m.box(20, 41, 20, 22, 43, 22, B.PLANKS); m.box(28, 57, 20, 30, 59, 22, B.PLANKS);
  m.mark('start', 32.5, 41, 40.5, 0);
}
