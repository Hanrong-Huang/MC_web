// The tower in its thirteenth hour: the same walls (../map.ts), but the storeys
// lie one under the other, and the way goes to and fro between them.

import { B } from '../../../engine/Blocks';
import type { RiftMap } from '../../build';
import { CT } from '../ids';
import { DRESS, fire, lid, wall } from '../map';
import { OUT, px, pz, R, ROUND, TOP, WALL } from '../plan';
import { CAMPS, GROUND, STEPS, STOREYS } from './plan';

export function buildHour(m: RiftMap): void {
  m.tint = [0.5, 0.72, 0.95];
  const E = Math.ceil(OUT);
  for (let x = -E; x < E; x++) for (let z = -E; z < E; z++) {
    const X = x + 0.5, Z = z + 0.5, r = Math.hypot(X, Z);
    if (r > OUT) continue;
    if (r > 23) column(m, x, z, r, Math.atan2(X, -Z) * R);
    lid(m, x, z, r, false);
  }
  for (const [name, s, y] of CAMPS) { m.mark(name, px(s), y, pz(s), -s / R); fire(m, s + (name === 'start' ? -5 : name === 'camp:hour' ? -4 : STOREYS.find((q) => q.y === y)!.dir * -4), y); }
  m.mark('end', px(0), 36, pz(0));
}

function column(m: RiftMap, x: number, z: number, r: number, a: number): void {
  const s = a < -30 ? a + ROUND : a;
  if (r >= WALL - 1.4) STOREYS.forEach(({ y: base, look }, n) => {
    const y0 = n === STOREYS.length - 1 ? 2 : base - 4, y1 = n ? STOREYS[n - 1].y - 4 : TOP - 2;
    for (let y = y0; y < y1; y++) { const h = y - base, id = wall(s, r, h > 11 ? (h - 12) % 13 : h, x, y, z, look); if (id) m.put(x, y, z, id); }
  });
  if (r < R - 1.75) return;
  for (const [c, d, y0, y1] of STEPS) if (s >= c && s < d) for (let y = y0; y < y1; y++) m.put(x, y, z, (y - y0) % 4 === 3 ? CT.BRASS_OLD : CT.CASE);
  for (const [n, s0, s1, y] of GROUND) for (const q of [s, s - ROUND]) {
    if (q < s0 || q >= s1) continue;
    const d = DRESS[STOREYS[n].look], end = n === 4 ? 9 : Math.min(q - s0, s1 - q);
    // a slab with a brass lip, thicker by the wall, on brackets
    m.put(x, y - 1, z, end < 1.1 && r < R + 2 ? CT.BRASS : d.floor);
    const deep = r > R + 1.6 ? 4 : r > R - 0.4 ? 2 : 1;
    for (let k = 2; k <= deep + 1; k++) if (!m.get(x, y - k, z)) m.put(x, y - k, z, k === 2 ? (end < 1.1 ? CT.BRASS_OLD : CT.IRON) : d.wall);
    // (the last floor is a dial: its hours lie across the way)
    if (n === 4) { const u = ((q / ROUND * 12 % 1) + 1) % 1; if (u < 0.055 || u > 0.945) m.put(x, y - 1, z, Math.round(q / ROUND * 12) % 3 === 0 ? CT.DIAL : CT.BRASS); else if (r < R - 0.7) m.put(x, y - 1, z, CT.BRASS_OLD); }
    break;
  }
  void B;
}
