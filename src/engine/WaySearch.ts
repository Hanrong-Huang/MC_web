// The way on foot from here to a place: over ground one can walk on, up one
// block and down three, round cliffs, deep water and lava. It is looked for a
// little in each frame, and only as far as the land is loaded: beyond that it
// ends at the spot from where it is likely to go on.

import { B, DOOR_IDS, def, hasDef, ID_LIMIT, isLiquid, isSolid } from './Blocks';

export interface Land { getBlock(x: number, y: number, z: number): number; loaded(x: number, z: number): boolean }
export interface Spot { x: number; y: number; z: number }
export interface Goal { x: number; z: number; /** only known for some places */ y?: number }

/** what a cell is to someone walking: 0 free, 1 ground, 2 in the way but no ground, 3 water, 4 hurts */
const FREE = 0, GROUND = 1, FENCE = 2, WET = 3, HURTS = 4;
const KIND = new Int8Array(ID_LIMIT).fill(-1);
function kindOf(id: number): number {
  let k = KIND[id];
  if (k >= 0) return k;
  const n = hasDef(id) ? def(id).name : '';
  if (id === B.AIR || DOOR_IDS.has(id)) k = FREE;
  else if (id === B.LAVA || id === B.MAGMA || id === B.CACTUS || /(^|_)(fire|campfire)$/.test(n)) k = HURTS;
  else if (isLiquid(id)) k = WET;
  else if (!isSolid(id)) k = FREE;
  else k = /_fence|_wall$|_pane$|_bars$/.test(n) ? FENCE : GROUND;
  return KIND[id] = k;
}

/** how far it looks, in blocks, and in how many places at most */
const REACH = 44, MOST = 6000;
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const;

export class WaySearch {
  /** the way, from here on, once it is found */
  path: Spot[] = [];
  /** it goes all the way */
  whole = false;
  done = false;
  private xs: number[] = []; private ys: number[] = []; private zs: number[] = [];
  private g: number[] = []; private f: number[] = []; private from: number[] = []; private shut: boolean[] = []; private rim: boolean[] = [];
  private at = new Map<number, number>();
  private heap: number[] = [];
  private best = 0; private bestS = Infinity;
  private n = 0;
  private x0: number; private z0: number;

  constructor(private land: Land, me: Spot, private to: Goal, private boat = false) {
    const x = Math.floor(me.x), z = Math.floor(me.z), y = this.foot(x, Math.floor(me.y + 0.01), z);
    this.x0 = x; this.z0 = z;
    this.reach(x, y, z, 0, -1);
  }

  private kind(x: number, y: number, z: number): number { return y < 0 ? HURTS : kindOf(this.land.getBlock(x, y, z)); }
  private room(x: number, y: number, z: number): boolean { return this.kind(x, y, z) === FREE; }

  /** Where the feet are, coming in at height `y`: on the ground below, or at the top of the water. */
  private foot(x: number, y: number, z: number): number {
    for (let k = 0; k < 24 && this.kind(x, y, z) === WET; k++) y++;
    if (this.kind(x, y - 1, z) === WET) return y - 1;
    for (let k = 0; k < 40 && y > 1 && this.kind(x, y, z) !== GROUND; k++) { const b = this.kind(x, y - 1, z); if (b !== FREE) return b === WET ? y - 1 : y; y--; }
    return y;
  }

  /** What is left to go, never more than it is. */
  private left(x: number, y: number, z: number): number {
    const a = Math.abs(x + 0.5 - this.to.x), b = Math.abs(z + 0.5 - this.to.z);
    return Math.max(a, b) + 0.4 * Math.min(a, b) + (this.to.y === undefined ? 0 : Math.abs(y - this.to.y) * 0.5);
  }

  private reach(x: number, y: number, z: number, g: number, from: number): void {
    const key = ((x - this.x0 + 512) * 1024 + (z - this.z0 + 512)) * 512 + y;
    let i = this.at.get(key);
    if (i === undefined) {
      i = this.xs.length; this.at.set(key, i);
      this.xs.push(x); this.ys.push(y); this.zs.push(z); this.g.push(g); this.from.push(from); this.shut.push(false); this.rim.push(false);
      this.f.push(g + this.left(x, y, z));
    } else {
      if (this.shut[i] || g >= this.g[i]) return;
      this.f[i] += g - this.g[i]; this.g[i] = g; this.from[i] = from;
    }
    // (one that got cheaper is in there twice; the second time it is shut)
    const h = this.heap, f = this.f;
    let c = h.length; h.push(i);
    while (c > 0) { const p = (c - 1) >> 1; if (f[h[p]] <= f[i]) break; h[c] = h[p]; c = p; }
    h[c] = i;
  }
  private next(): number {
    const h = this.heap, f = this.f, top = h[0], last = h.pop()!;
    if (h.length) {
      let c = 0;
      for (;;) { let k = c * 2 + 1; if (k >= h.length) break; if (k + 1 < h.length && f[h[k + 1]] < f[h[k]]) k++; if (f[h[k]] >= f[last]) break; h[c] = h[k]; c = k; }
      h[c] = last;
    }
    return top;
  }

  /** Go on looking until this time (performance.now()). True when it is over. */
  step(until: number): boolean {
    while (!this.done) {
      if (!this.heap.length || this.n >= MOST) { this.end(this.best); break; }
      const i = this.next();
      if (this.shut[i]) continue;
      this.shut[i] = true; this.n++;
      const x = this.xs[i], y = this.ys[i], z = this.zs[i], left = this.left(x, y, z), s = left + this.g[i] * 0.25;
      if (s < this.bestS) { this.bestS = s; this.best = i; }
      if (Math.hypot(x + 0.5 - this.to.x, z + 0.5 - this.to.z) < 2.2 && (this.to.y === undefined || Math.abs(y - this.to.y) < 3)) { this.whole = true; this.end(i); break; }
      const gone = Math.hypot(x - this.x0, z - this.z0);
      if (gone >= REACH) { this.end(i); break; }
      this.around(i, x, y, z);
      if (this.rim[i] && gone > 14) { this.end(i); break; }
      if ((this.n & 15) === 0 && performance.now() > until) return false;
    }
    return true;
  }

  private around(i: number, x: number, y: number, z: number): void {
    const wet = this.kind(x, y, z) === WET;
    let near = 0;
    for (let k = 0; k < 8; k++) {
      const [dx, dz] = DIRS[k], tx = x + dx, tz = z + dz, slant = k > 3;
      if (!this.land.loaded(tx, tz)) { this.rim[i] = true; continue; }
      if (slant && !(this.open(tx, y, z) && this.open(x, y, tz))) continue;
      let ty = y, a = this.kind(tx, y, tz);
      if (a === HURTS) { near = 2.5; continue; }
      if (a === GROUND) { // up a step
        if (slant || !this.room(x, y + 2, z) || !this.room(tx, y + 1, tz) || !this.room(tx, y + 2, tz)) continue;
        ty = y + 1;
      } else if (a === FENCE || !this.room(tx, y + 1, tz)) continue;
      else if (a === FREE) { // level, or down
        let b = this.kind(tx, ty - 1, tz);
        while (b === FREE && ty > y - 3) { ty--; b = this.kind(tx, ty - 1, tz); }
        if (b === HURTS) near = 2.5;
        if (b === WET) { ty--; a = WET; } else if (b !== GROUND) continue;
        if (slant && ty < y - 1) continue;
      }
      let c = slant ? 1.4 : 1;
      if (this.kind(tx, ty, tz) === WET) c *= this.boat ? 1 : this.kind(tx, ty - 1, tz) === WET ? 4 : 1.8; else if (this.boat) c *= 3;
      if (ty > y && !wet) c += 0.5; else if (ty < y - 1) c += (y - ty) * 0.4;
      this.reach(tx, ty, tz, this.g[i] + c + near, i);
    }
  }
  /** Past a corner: nothing there at the height of the body. */
  private open(x: number, y: number, z: number): boolean { const a = this.kind(x, y, z); return (a === FREE || a === WET) && this.room(x, y + 1, z) && this.kind(x, y - 1, z) !== HURTS; }

  private end(i: number): void {
    this.done = true;
    const p: Spot[] = [];
    for (; i >= 0; i = this.from[i]) p.push({ x: this.xs[i] + 0.5, y: this.ys[i] + (this.kind(this.xs[i], this.ys[i], this.zs[i]) === WET ? 0.9 : 0), z: this.zs[i] + 0.5 });
    p.reverse();
    // the squares' corners taken off
    this.path = p.map((q, k) => {
      let x = 0, z = 0, n = 0;
      const w = Math.min(2, k, p.length - 1 - k);
      for (let j = k - w; j <= k + w; j++) { x += p[j].x; z += p[j].z; n++; }
      // (not where that would lead over lava)
      if (this.kind(Math.floor(x / n), Math.floor(q.y) - 1, Math.floor(z / n)) === HURTS) return q;
      return { x: x / n, y: Math.max(q.y, p[Math.min(k + 1, p.length - 1)].y - 0.5), z: z / n };
    });
    this.heap = []; this.at.clear();
  }
}
