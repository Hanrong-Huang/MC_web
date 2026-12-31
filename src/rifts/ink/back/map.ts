// The land of the painting's back (see build.ts): three blocks deep, with its
// drawings in it, for here they are what is solid. (Worker-safe.)

import type { RiftMap } from '../../build';
import { BACK, bx, FRONT, LEN, LOW, TALL, WALK, wx } from '../scroll';
import { backSheet } from './sheet';

export function buildBack(m: RiftMap): void {
  const s = backSheet();
  for (let y = LOW; y < LOW + TALL; y++) for (let u = 0; u < LEN; u++) {
    const id = s.at(u, y);
    if (id) for (let z = BACK; z <= FRONT; z++) m.put(bx(u), y, z, id);
  }
  for (const p of s.pieces) if (p.name !== 'spilt') for (let i = 0; i < p.cells.length; i += 3) for (let z = BACK; z <= FRONT; z++) m.put(bx(p.cells[i]), p.cells[i + 1], z, p.cells[i + 2]);
  for (const [name, u, y] of s.marks) m.mark(name, wx(u), y, WALK, -Math.PI / 2);
  m.tint = [0.6, 0.72, 0.9];
}
