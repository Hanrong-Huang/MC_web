// A felled tree's crown: leaves that no trunk holds up any more wither away
// over a few seconds instead of hanging in the air.

import { B, I, LEAF_BLOCKS, def, hasDef } from './Blocks';
import { wideDrops } from './WideWorld';

/** how many leaves away from a log a leaf can live */
const REACH = 5;
const logs = new Map<number, boolean>();
export function isLog(id: number): boolean {
  let l = logs.get(id);
  if (l === undefined) logs.set(id, l = hasDef(id) && /_log$/.test(def(id).name) && def(id).solid);
  return l;
}

/** Leaves that only the log just removed at x,y,z was keeping up. Leaves that
 *  already lived without a log (a hedge someone planted) are left alone unless
 *  they were within its reach. `get` reads a block id. */
export function orphanLeaves(get: (x: number, y: number, z: number) => number, x: number, y: number, z: number): [number, number, number][] {
  const R = REACH * 2 + 1, S = R * 2 + 1;
  const at = (a: number, b: number, c: number): number => (b + R) * S * S + (c + R) * S + a + R;
  // spread through leaves from the gap where the log was
  const spread = (seeds: number[][], dist: Int8Array): number[][] => {
    const out: number[][] = [];
    let ring = seeds;
    for (const [a, b, c] of seeds) dist[at(a, b, c)] = 0;
    for (let d = 1; d <= REACH && ring.length; d++) {
      const next: number[][] = [];
      for (const [a, b, c] of ring) for (let i = 0; i < 27; i++) {
        const p = a + i % 3 - 1, q = b + ((i / 3) | 0) % 3 - 1, r = c + ((i / 9) | 0) - 1;
        if (Math.abs(p) > R || Math.abs(q) > R || Math.abs(r) > R) continue;
        const k = at(p, q, r);
        if (dist[k] >= 0 || !LEAF_BLOCKS.has(get(x + p, y + q, z + r))) continue;
        dist[k] = d;
        next.push([p, q, r]);
      }
      out.push(...next);
      ring = next;
    }
    return out;
  };
  const mine = spread([[0, 0, 0]], new Int8Array(S * S * S).fill(-1));
  if (!mine.length) return [];
  const others: number[][] = [];
  for (let b = -R; b <= R; b++) for (let c = -R; c <= R; c++) for (let a = -R; a <= R; a++) {
    if ((a || b || c) && isLog(get(x + a, y + b, z + c))) others.push([a, b, c]);
  }
  const held = new Int8Array(S * S * S).fill(-1);
  if (others.length) spread(others, held);
  return mine.filter(([a, b, c]) => held[at(a, b, c)] < 0).map(([a, b, c]) => [x + a, y + b, z + c]);
}

/** What a leaf block gives when it is broken by hand or withers. */
export function leafDrops(id: number, rnd: () => number = Math.random): [number, number][] {
  const wide = wideDrops(id, false, rnd);
  if (wide) return wide;
  const r = rnd();
  return r < 0.06 ? [[B.SAPLING, 1]] : id === B.LEAVES && r < 0.1 ? [[I.APPLE, 1]] : [];
}

/** The leaves waiting to wither, each with its own few seconds left. */
export class Canopy {
  private queue = new Map<string, { x: number; y: number; z: number; t: number }>();
  private left = 0;

  add(cells: [number, number, number][]): void {
    for (const [x, y, z] of cells) {
      const k = `${x},${y},${z}`;
      if (!this.queue.has(k)) this.queue.set(k, { x, y, z, t: 1 + Math.random() * 7 });
    }
  }

  clear(): void { this.queue.clear(); }

  /** Calls `wither` for each leaf whose time has come, a handful per step so a
   *  big crown never costs a frame. */
  update(dt: number, wither: (x: number, y: number, z: number) => void): void {
    if (!this.queue.size) return;
    this.left -= dt;
    if (this.left > 0) return;
    const step = 0.2 - this.left;
    this.left = 0.2;
    let n = 0;
    for (const [k, c] of this.queue) {
      c.t -= step;
      if (c.t > 0 || n >= 8) continue;
      n++;
      this.queue.delete(k);
      wither(c.x, c.y, c.z);
    }
  }
}
