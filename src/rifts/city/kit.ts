// What the two cities are made of: one set of builders that works on either
// face. A `Face` counts heights away from its own street (0 = the first free
// cell over the paving) and turns stairs, slabs and lanterns over by itself, so
// a house is written once and stands in one city or hangs in the other.

import { B, SLAB_IDS, STAIR_IDS } from '../../engine/Blocks';
import type { RiftMap } from '../build';
import { RIM } from '../giant/blocks';

/** The lower street's soles, and the upper street's (upside down). */
export const LOW = 48, HIGH = 66;

/** Stable noise 0..1 for a cell. */
export function rnd(x: number, z: number, s = 0): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(z, 668265263) ^ Math.imul(s + 11, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** The look of one city. */
export interface Style {
  walls: number[]; post: number; beam: number; base: number;
  roof: number; stairs: number; slab: number;
  trim: number; fence: number; plank: number;
  cloth: number[]; leaves: number[]; log: number; path: number;
  pave: (x: number, z: number) => number;
  body: (x: number, z: number, h: number) => number;
}

/** 0 = -z, 1 = -x, 2 = +z, 3 = +x (the way stairs face) */
export type Side = 0 | 1 | 2 | 3;
const DX = [0, -1, 0, 1], DZ = [-1, 0, 1, 0];

export class Face {
  private ground = new Map<string, number>();
  constructor(readonly m: RiftMap, readonly up: 1 | -1, readonly s: Style) {}

  /** World row of height h. */
  y(h: number): number { return this.up > 0 ? LOW + h : HIGH - 1 - h; }
  /** World height of soles standing at height h. */
  soles(h: number): number { return this.up > 0 ? LOW + h : HIGH - h; }

  put(x: number, h: number, z: number, id: number, meta?: number): void {
    if (this.up < 0) {
      if (STAIR_IDS.has(id)) meta = (meta ?? 0) ^ 4;
      else if (SLAB_IDS.has(id) || id === B.LANTERN) meta = meta === 1 ? 0 : 1;
    }
    this.m.put(x, this.y(h), z, id, meta);
  }
  get(x: number, h: number, z: number): number { return this.m.get(x, this.y(h), z); }
  box(x0: number, h0: number, z0: number, x1: number, h1: number, z1: number, id: number, meta?: number): void {
    for (let h = h0; h <= h1; h++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) this.put(x, h, z, id, meta);
  }
  mark(name: string, x: number, h: number, z: number, yaw?: number): void { this.m.mark(name, x, this.soles(h), z, yaw); }

  // --- ground ----------------------------------------------------------------------------

  /** Paved ground; `id` for something other than the city's own paving. */
  pave(x0: number, z0: number, x1: number, z1: number, id?: number | ((x: number, z: number) => number)): void {
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
      const b = typeof id === 'function' ? id(x, z) : id ?? this.s.pave(x, z);
      this.put(x, -1, z, b);
      this.ground.set(`${x},${z}`, 1);
    }
  }
  /** Dug out by hand: the foundations leave this cell alone. */
  dug(x: number, z: number): void { this.ground.delete(`${x},${z}`); }
  hole(x: number, z: number): void { this.put(x, -1, z, B.AIR); this.ground.delete(`${x},${z}`); }

  /** The way through: a paler strip from one point to the next, with lights let
   *  into the paving on both sides of it. Only where there is paving already. */
  way(...p: [number, number][]): void {
    const on = (x: number, z: number, id: number): void => { if (this.get(x, -1, z) && !this.get(x, 0, z)) this.put(x, -1, z, id); };
    let n = 0;
    for (let i = 0; i + 1 < p.length; i++) {
      const [x0, z0] = p[i], [x1, z1] = p[i + 1], len = Math.abs(z1 - z0);
      for (let k = 0; k < len; k++, n++) {
        const z = z0 + Math.sign(z1 - z0) * k, x = Math.round(x0 + ((x1 - x0) * k) / len);
        for (let d = -1; d <= 1; d++) on(x + d, z, this.s.path);
        if (n % 6 === 3) { on(x - 3, z, B.REDSTONE_LAMP_LIT); on(x + 3, z, B.REDSTONE_LAMP_LIT); }
      }
    }
  }

  /** The rock and masonry the streets stand on: thick in the middle of a
   *  block, thin and ragged at its rim. Call once everything is paved. */
  foundations(max: number): void {
    const g = this.ground;
    let rim: [number, number][] = [];
    for (const k of g.keys()) {
      const i = k.indexOf(','), x = +k.slice(0, i), z = +k.slice(i + 1);
      let edge = false;
      for (let d = 0; d < 4; d++) if (!g.has(`${x + DX[d]},${z + DZ[d]}`)) edge = true;
      if (edge) { g.set(k, 2); rim.push([x, z]); }
    }
    for (let n = 3; rim.length; n++) {
      const next: [number, number][] = [];
      for (const [x, z] of rim) for (let d = 0; d < 4; d++) {
        const k = `${x + DX[d]},${z + DZ[d]}`;
        if (g.get(k) === 1) { g.set(k, n); next.push([x + DX[d], z + DZ[d]]); }
      }
      rim = next;
    }
    for (const [k, n] of g) {
      const i = k.indexOf(','), x = +k.slice(0, i), z = +k.slice(i + 1);
      // (steps of two: fewer, larger faces than a smooth cone)
      const deep = Math.min(max, 2 + 2 * Math.floor((n - 2) * 0.35 + rnd(x >> 3, z >> 3, 5) * 0.9));
      for (let h = -2; h >= -deep; h--) if (!this.get(x, h, z)) this.put(x, h, z, this.s.body(x, z, h));
    }
  }

  // --- edges -----------------------------------------------------------------------------

  /** A parapet too tall to hop over by accident: masonry with a tiled coping. */
  parapet(x0: number, z0: number, x1: number, z1: number): void {
    for (let z = Math.min(z0, z1); z <= Math.max(z0, z1); z++) for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) {
      const post = (x + z) % 5 === 0;
      this.put(x, 0, z, post ? this.s.trim : this.s.base);
      this.put(x, 1, z, post ? this.s.trim : this.s.slab);
      if (post) this.put(x, 2, z, this.s.slab);
    }
  }
  /** A lacquered railing between stone posts. */
  railing(x0: number, z0: number, x1: number, z1: number, every = 5): void {
    let n = 0;
    for (let z = Math.min(z0, z1); z <= Math.max(z0, z1); z++) for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++, n++) {
      if (n % every === 0) { this.put(x, 0, z, this.s.trim); this.put(x, 1, z, this.s.slab); }
      else this.put(x, 0, z, this.s.fence);
    }
  }

  // --- light -----------------------------------------------------------------------------

  /** A lamp on a post, tall enough to walk under. `cool` = turn over here. */
  lamp(x: number, z: number, cool = false, tall = 3): void {
    this.put(x, 0, z, this.s.trim);
    for (let h = 1; h < tall; h++) this.put(x, h, z, this.s.fence);
    this.put(x, tall, z, cool ? B.BLUE_PAPER_LANTERN : B.PAPER_LANTERN);
    this.put(x, tall + 1, z, this.s.slab);
  }
  /** A post with an arm and a lantern hanging from it. */
  crook(x: number, z: number, side: Side, cool = false): void {
    this.put(x, 0, z, this.s.trim);
    for (let h = 1; h <= 3; h++) this.put(x, h, z, this.s.fence);
    this.put(x, 4, z, this.s.beam);
    this.put(x + DX[side], 4, z + DZ[side], this.s.fence);
    this.put(x + DX[side], 3, z + DZ[side], cool ? B.BLUE_PAPER_LANTERN : B.PAPER_LANTERN);
  }

  // --- houses ----------------------------------------------------------------------------

  /** A house along the street. It fills x0..x1, z0..z1 with its front to
   *  `side` (1 = -x, 3 = +x), `floors` 1 or 2, roof ridge along the street. */
  house(x0: number, x1: number, z0: number, z1: number, side: 1 | 3, floors: 1 | 2, seed: number, o: { flat?: boolean; plain?: boolean } = {}): void {
    const s = this.s, wall = s.walls[Math.floor(rnd(seed, 1) * s.walls.length)];
    const front = side === 3 ? x1 : x0, dir = side === 3 ? 1 : -1, back = side === 3 ? x0 : x1;
    const top = floors === 2 ? 5 : 3; // first row of the roof
    const w = z1 - z0 + 1;
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) for (let h = 0; h < top; h++) {
      const edge = x === front || x === back || z === z0 || z === z1;
      if (!edge) { this.put(x, h, z, s.base); continue; }
      const corner = (x === front || x === back) && (z === z0 || z === z1);
      this.put(x, h, z, corner ? s.post : h === 0 ? s.base : h === 3 && floors === 2 ? s.beam : wall);
    }
    // the front, bay by bay
    const bays = Math.max(1, Math.round((w - 1) / 4));
    for (let b = 0; b < bays; b++) {
      const a = z0 + Math.round((b * (w - 1)) / bays), e = z0 + Math.round(((b + 1) * (w - 1)) / bays);
      for (let h = 0; h < top; h++) { this.put(front, h, a, s.post); this.put(front, h, e, s.post); }
      const n = e - a - 1, r = rnd(seed, b, 3), mid = (a + e) >> 1;
      if (o.plain) { if (r < 0.7) this.put(front, 1, mid, B.REDSTONE_LAMP_LIT); } else if (r < 0.42) this.shop(front, dir, a + 1, e - 1, seed + b);
      else if (r < 0.72) { // a door between two windows
        this.put(front, 0, mid, s.plank); this.put(front, 1, mid, s.plank);
        this.put(front + dir, 2, mid, s.slab);
        if (n > 2) { this.put(front, 1, a + 1, B.REDSTONE_LAMP_LIT); this.put(front, 1, e - 1, B.REDSTONE_LAMP_LIT); }
      } else for (let z = a + 1; z < e; z++) this.put(front, 1, z, r < 0.86 || z === mid ? B.REDSTONE_LAMP_LIT : s.plank);
      if (floors === 2) {
        const lit = rnd(seed, b, 4);
        for (let z = a + 1; z < e; z++) this.put(front, 4, z, lit < 0.62 ? B.REDSTONE_LAMP_LIT : lit < 0.8 && z === mid ? B.REDSTONE_LAMP_LIT : wall);
        if (lit > 0.8) this.put(front + dir, 4, mid, s.cloth[seed % s.cloth.length]);
      }
      // a sign or a lantern out over the street
      const q = rnd(seed, b, 6);
      if (q < 0.3) for (let h = 2; h < (floors === 2 ? 5 : 3); h++) this.put(front + dir, h, a, s.cloth[(seed + b) % s.cloth.length]);
      else if (q < 0.62 && floors === 2) this.put(front + dir, 4, a, B.PAPER_LANTERN);
    }
    if (o.flat) return;
    // the roof: eaves out over the street, up to the ridge and down behind
    const depth = x1 - x0 + 1, half = Math.ceil(depth / 2);
    for (let z = z0; z <= z1; z++) {
      this.put(front + dir, top, z, s.slab, 1);
      for (let i = 0; i < depth; i++) {
        const x = front - dir * i, up = Math.min(i, depth - 1 - i), rise = Math.min(up, half - 1);
        const h = top + Math.min(2, rise >> (floors === 2 ? 1 : 0));
        for (let k = top; k < h; k++) this.put(x, k, z, z === z0 || z === z1 ? wall : s.roof);
        // (cut stone only along the eaves: whole tiles higher up cost a tenth)
        if (i === 0) this.put(x, h, z, s.stairs, side === 3 ? 1 : 3);
        else this.put(x, h, z, s.roof);
      }
    }
    const rx = front - dir * (half - 1), ridge = top + Math.min(2, (half - 1) >> (floors === 2 ? 1 : 0)) + 1;
    if (rnd(seed, 2) < 0.6) { this.put(rx, ridge, z0, s.slab); this.put(rx, ridge, z1, s.slab); }
    // the ends, where a neighbour is lower or missing
    for (const z of [z0, z1]) for (const dx of [2, depth - 3]) { this.put(x0 + dx, 1, z, B.REDSTONE_LAMP_LIT); if (floors === 2) this.put(x0 + dx, 4, z, B.REDSTONE_LAMP_LIT); }
  }

  /** A shop open to the street: goods and a light inside, a short curtain over it. */
  private shop(front: number, dir: number, a: number, e: number, seed: number): void {
    const s = this.s;
    for (let z = a; z <= e; z++) {
      this.put(front, 0, z, rnd(seed, z, 7) < 0.55 ? B.BARREL : s.plank);
      this.put(front, 1, z, B.AIR);
      this.put(front - dir, 1, z, rnd(seed, z, 8) < 0.5 ? B.BOOKSHELF : B.BARREL);
      this.put(front, 2, z, s.cloth[(seed + (z & 1)) % s.cloth.length]);
    }
    const mid = (a + e) >> 1;
    this.put(front - dir, 1, mid, B.REDSTONE_LAMP_LIT);
  }

  // --- the street's furniture ----------------------------------------------------------------

  /** A market stall: counter, two posts, a striped awning, a light under it.
   *  Its back is at (x, z), it opens to `side` and is `w` wide along the other axis. */
  stall(x: number, z: number, side: Side, w: number, seed: number): void {
    const s = this.s, ax = DX[side], az = DZ[side], bx = az ? 1 : 0, bz = ax ? 1 : 0;
    const c1 = s.cloth[seed % s.cloth.length], c2 = B.WOOL;
    for (let i = 0; i < w; i++) {
      const px = x + bx * i, pz = z + bz * i, end = i === 0 || i === w - 1;
      this.put(px, 0, pz, end ? s.plank : [B.BARREL, B.HAY_BALE, B.BARREL, B.PUMPKIN, B.MELON][Math.floor(rnd(px, pz, seed) * 5)]);
      if (end) for (let h = 1; h <= 2; h++) this.put(px, h, pz, s.fence);
      this.put(px, 3, pz, (i & 1) ? c2 : c1);
      this.put(px + ax, 0, pz + az, s.slab === B.ROOF_TILE_SLAB ? B.OAK_SLAB : B.CHERRY_SLAB, 1);
      this.put(px + ax, 3, pz + az, (i & 1) ? c2 : c1);
    }
    this.put(x + bx * (w >> 1), 2, z + bz * (w >> 1), B.LANTERN, 1);
  }

  /** Crates and casks, one or two high. */
  crates(x: number, z: number, seed: number, n = 5): void {
    const spots = [[0, 0], [1, 0], [0, 1], [1, 1], [-1, 0], [0, -1]];
    for (let i = 0; i < Math.min(n, 6); i++) {
      const [dx, dz] = spots[i];
      this.put(x + dx, 0, z + dz, rnd(seed, i) < 0.6 ? B.BARREL : this.s.plank);
      if (i < 2 || rnd(seed, i, 2) < 0.25) this.put(x + dx, 1, z + dz, rnd(seed, i, 3) < 0.6 ? B.BARREL : B.HAY_BALE);
    }
  }

  /** A tree in a walled bed. */
  tree(x: number, z: number, seed: number, bed = true): void {
    const s = this.s, leaf = s.leaves[seed % s.leaves.length];
    if (bed) for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) this.put(x + dx, 0, z + dz, dx || dz ? s.trim : B.MOSS_BLOCK);
    for (let h = bed ? 1 : 0; h <= 5; h++) this.put(x, h, z, s.log);
    for (let h = 4; h <= 7; h++) {
      const r = [2.6, 3.1, 2.5, 1.5][h - 4];
      for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) {
        if (Math.hypot(dx, dz) + rnd(x + dx, z + dz, h) * 0.9 > r + 0.3) continue;
        if (!this.get(x + dx, h, z + dz)) this.put(x + dx, h, z + dz, leaf);
      }
    }
    this.m.mark('leaves', x + 0.5, this.y(5) + 0.5, z + 0.5, this.up > 0 ? 0 : 1);
  }

  /** A street arch: two posts, a double beam and a little roof (across x). */
  arch(x0: number, x1: number, z: number, h = 5): void {
    const s = this.s;
    for (const x of [x0, x1]) { this.put(x, 0, z, s.trim); for (let k = 1; k <= h; k++) this.put(x, k, z, B.RED_TERRACOTTA); }
    for (let x = x0 - 1; x <= x1 + 1; x++) { this.put(x, h + 1, z, s.beam); if (x > x0 && x < x1) this.put(x, h - 1, z, s.beam); }
    for (let x = x0 - 2; x <= x1 + 2; x++) { this.put(x, h + 2, z, s.roof); this.put(x, h + 2, z - 1, s.stairs, 2); this.put(x, h + 2, z + 1, s.stairs, 0); }
    for (let x = x0 + 2; x < x1; x += 3) { this.put(x, h - 2, z, B.PAPER_LANTERN); }
  }

  /** Rope between two points, hung with lanterns (drawn by CityScene; nothing to bump into). */
  rope(x0: number, h0: number, z0: number, x1: number, h1: number, z1: number): void {
    this.m.mark('rope', x0, this.soles(h0), z0, this.up);
    this.m.mark('rope', x1, this.soles(h1), z1, this.up);
  }

  /** A many-roofed tower off the street, for the skyline and to steer by. */
  tower(x: number, z: number, r: number, tiers: number): void {
    const s = this.s;
    let h = 0;
    for (let t = 0; t < tiers; t++) {
      const q = r - t;
      if (q < 1) break;
      for (let k = 0; k < 3; k++, h++) for (let dz = -q; dz <= q; dz++) for (let dx = -q; dx <= q; dx++) {
        const ex = Math.abs(dx) === q, ez = Math.abs(dz) === q;
        if (!ex && !ez) { if (k === 2) this.put(x + dx, h, z + dz, s.base); continue; }
        this.put(x + dx, h, z + dz, ex && ez ? s.post : k === 1 && ((dx + dz) & 1) === 0 ? B.REDSTONE_LAMP_LIT : s.walls[0]);
      }
      for (let dz = -q - 1; dz <= q + 1; dz++) for (let dx = -q - 1; dx <= q + 1; dx++) {
        const ex = Math.abs(dx) === q + 1, ez = Math.abs(dz) === q + 1;
        if (ex || ez) this.put(x + dx, h, z + dz, ex && ez ? s.slab : s.stairs, ex && ez ? 0 : ez ? (dz < 0 ? 2 : 0) : dx < 0 ? 3 : 1);
        else this.put(x + dx, h, z + dz, s.roof);
      }
      h++;
    }
    this.put(x, h, z, s.trim); this.put(x, h + 1, z, B.LANTERN);
  }
}

/** Nobody ever sees the lower city from below, nor the upper one from above: an
 *  undrawn cell under each column (over it, up there) spares those faces, about
 *  a sixth of all there are. */
export function hush(m: RiftMap): void {
  for (const [k, c] of m.chunks) {
    const i = k.indexOf(','), x0 = +k.slice(0, i) * 16, z0 = +k.slice(i + 1) * 16;
    for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
      let lo = 1, hi = 158;
      while (lo < LOW && !c[x + z * 16 + lo * 256]) lo++;
      while (hi >= HIGH && !c[x + z * 16 + hi * 256]) hi--;
      if (lo < LOW - 1 && c[x + z * 16 + lo * 256] !== RIM) m.put(x0 + x, lo - 1, z0 + z, RIM);
      if (hi > HIGH && c[x + z * 16 + hi * 256] !== RIM) m.put(x0 + x, hi + 1, z0 + z, RIM);
    }
  }
}
