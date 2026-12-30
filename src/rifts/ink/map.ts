// The land of the painted scroll (see build.ts): the sheet of scroll.ts, three
// blocks deep. Drawings are not in it; the level puts them in as they take colour.

import type { RiftMap } from '../build';
import { K } from './ids';
import { BACK, bx, FRONT, LEN, LOW, sheet, TALL, WALK, wx } from './scroll';

export function buildInk(m: RiftMap): void {
  const s = sheet();
  for (let y = LOW; y < LOW + TALL; y++) for (let u = 0; u < LEN; u++) {
    const id = s.at(u, y);
    if (id) for (let z = BACK; z <= FRONT; z++) m.put(bx(u), y, z, id);
  }
  // paper walls stand from the start
  for (const p of s.pieces) if (p.kind === 'paper') for (let i = 0; i < p.cells.length; i += 3) for (let z = BACK; z <= FRONT; z++) m.put(bx(p.cells[i]), p.cells[i + 1], z, p.cells[i + 2]);
  // the bank you come from is a place of its own: you land there again with the dragon
  for (let z = -4; z <= 9; z++) for (let u = 0; u <= 15; u++) {
    const e = Math.min(z + 5, 9 - Math.max(0, u - 7));
    for (let k = 0; k < Math.min(8, 1 + e); k++) if (!m.get(bx(u), 47 - k, z) && (u < 14 || Math.abs(z - 8) < 2)) m.put(bx(u), 47 - k, z, k ? K.ROCK : K.EARTH);
  }
  for (const [name, u, y] of s.marks) m.mark(name, wx(u), y, WALK, Math.PI / 2);
  // two pieces of the story lie on the way
  m.mark('shard:1', wx(60), 51, WALK); m.mark('shard:2', wx(894), 123, WALK);
  m.tint = [0.75, 0.95, 0.6];
}
