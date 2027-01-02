// The land of the painted scroll (see build.ts): the sheet of scroll.ts, three
// blocks deep. Drawings are not in it; the level puts them in as they take colour.

import type { RiftMap } from '../build';
import { K } from './ids';
import { G } from '../giant/blocks';
import { GARDENS, onBridge, pool } from './yard';
import { BACK, bx, FRONT, LEN, LOW, front, TALL, WALK, wx } from './scroll';

export function buildInk(m: RiftMap): void {
  const s = front();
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
  // the gardens behind the moon gates: unseen ground (moon.ts draws it, when you go in)
  s.yard.filter((q) => q.kind === 'wall').forEach((q, n) => {
    const YARD = GARDENS[n], P = YARD.pavilion;
    const gx = Math.floor(wx(q.u) - q.w / 2 + q.moon), fill = (x: number, z: number, y0: number, y1: number, id: number): void => { for (let y = y0; y <= y1; y++) m.put(gx + x, q.y + y, 3 - z, id); };
    for (let z = -3; z <= YARD.back; z++) for (let x = YARD.left - 1; x <= YARD.right + 1; x++) {
      if (z < 0) { if (Math.abs(x) < 2) fill(x, z, -1, -1, G.PAPER); else if (Math.abs(x) === 2) fill(x, z, -1, 3, G.PAPER); continue; }
      const edge = x < YARD.left || x > YARD.right || z === YARD.back || (z === 0 && Math.abs(x) > 1);
      if (edge) { fill(x, z, -1, 4, G.PAPER); continue; }
      const px = x, pz = z - 0.1, wet = pool(px, pz, YARD) < 0 && !onBridge(px, pz, YARD, 0.2);
      fill(x, z, wet ? -2 : -1, wet ? -2 : -1, onBridge(px, pz, YARD, 0.2) ? G.WOOD : G.PAPER);
      if (YARD.things.some(([a, b, w]) => Math.abs(a - px) < w * 0.5 + 0.2 && Math.abs(b - pz) < 0.6)) fill(x, z, 0, 2, G.PAPER);
      if (P) for (const sx of [-1, 1]) for (const sz of [-1, 1]) if (Math.abs(P.x + sx * 1.6 - px) < 0.5 && Math.abs(P.z + sz * 1.6 - pz) < 0.5) fill(x, z, 0, 3, G.WOOD);
    }
  });
  for (const [name, u, y] of s.marks) m.mark(name, wx(u), y, WALK, Math.PI / 2);
  // two pieces of the story lie on the way
  m.mark('shard:1', wx(60), 51, WALK); m.mark('shard:2', wx(894), 123, WALK);
  m.tint = [0.75, 0.95, 0.6];
}
