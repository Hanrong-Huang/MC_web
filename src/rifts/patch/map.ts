// The land of the unfinished world (see build.ts): six places far apart, so that
// only the one you are in is ever loaded.
//   start, camp:...   where each part begins     exit:n   the light at its end

import type { RiftMap } from '../build';
import { BACK, bx, FRONT, LEN, LOW, TALL, WALK, wx } from '../ink/scroll';
import { blank } from './blank';
import { clearing } from './clearing';
import { page } from './page';
import { street } from './ring';
import { table } from './table';
import { yards } from './yard';

export function buildPatch(m: RiftMap): void {
  drawing(m);
  street(m);
  table(m);
  blank(m);
  clearing(m);
  yards(m);
  m.tint = [0.75, 0.95, 0.6];
}

/** 1: the sheet, three blocks deep. What is only drawn isn't in it. */
function drawing(m: RiftMap): void {
  const s = page();
  for (let y = LOW; y < LOW + TALL; y++) for (let u = 0; u < LEN; u++) {
    const id = s.at(u, y);
    if (id) for (let z = BACK; z <= FRONT; z++) m.put(bx(u), y, z, id);
  }
  for (const p of s.pieces) if (p.kind === 'paper') for (let i = 0; i < p.cells.length; i += 3) for (let z = BACK; z <= FRONT; z++) m.put(bx(p.cells[i]), p.cells[i + 1], z, p.cells[i + 2]);
  for (const [name, u, y] of s.marks) m.mark(name, wx(u), y, WALK, Math.PI / 2);
}
