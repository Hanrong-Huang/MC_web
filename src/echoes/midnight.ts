// Midnight at an old bell house: for one minute it stands as it once did, laid
// over the ruin cell by cell. Nothing about the land counts as changed by it; a
// save made meanwhile has the land as it was, and afterwards every cell is what
// it was before. What somebody dug or built there is left alone; where they
// built more than a little, the house doesn't come.

import { B, GROUND_COVER } from '../engine/Blocks';
import { CX, CZ, Chunk, blockIndex, chunkKey } from '../engine/Chunk';
import type { World } from '../engine/World';
import type { WorldGenerator } from '../engine/WorldGenerator';
import { bellHouse, ruinXZ, type RuinSpot } from './ruins';

/** when it stands: from the stroke of midnight on, a real minute long */
export const FROM = 0.75, UNTIL = 0.8;
export const isMidnight = (t: number): boolean => t >= FROM && t < UNTIL;
/** more changed cells than this and it is somebody's place by now */
const THEIRS = 12;

/** Cells lent out, with what they were. */
export class Lent {
  /** by chunk: cell -> the block it was */
  readonly was = new Map<string, Map<number, number>>();
  /** place -> the facing it had (undefined = none) */
  readonly meta = new Map<string, number | undefined>();

  /** A chunk's blocks as they really are, for a save (null = as they stand). */
  data(c: Chunk): Uint16Array | null {
    const m = this.was.get(c.key);
    if (!m) return null;
    const d = c.data.slice();
    for (const [i, id] of m) d[i] = id;
    return d;
  }
  metas(all: Map<string, number>): Map<string, number> {
    const out = new Map(all);
    for (const [k, v] of this.meta) if (v === undefined) out.delete(k); else out.set(k, v);
    return out;
  }
}

/** ground that greens over, and what grows on it, comes and goes by itself */
const wild = (id: number): boolean => id === B.AIR || id === B.GRASS || id === B.DIRT || id === B.SNOW_GRASS || GROUND_COVER.has(id);

/** The cells of the house: place -> what stands there. */
export function houseCells(s: RuinSpot): Map<string, { x: number; y: number; z: number; id: number; meta?: number }> {
  const out = new Map<string, { x: number; y: number; z: number; id: number; meta?: number }>();
  bellHouse(s, (u, y, v, id, meta) => { const [x, z] = ruinXZ(s, u, v); out.set(`${x},${s.y + y},${z}`, { x, y: s.y + y, z, id, meta }); });
  return out;
}

/** The land of one chunk as it was made, for comparing. */
function fresh(gen: WorldGenerator, cx: number, cz: number): Chunk {
  const c = new Chunk(cx, cz), was = gen.dimension;
  gen.dimension = 'overworld';
  try {
    gen.generate(c);
    gen.drainStates({ doorStates: new Map(), torchFacings: new Map(), bedFacings: new Map() });
    gen.takeSprings();
  } finally { gen.dimension = was; }
  return c;
}

/** The chunks a house stands in. */
export function chunksOf(s: RuinSpot): [number, number][] {
  const seen = new Map<string, [number, number]>();
  for (const c of houseCells(s).values()) { const cx = Math.floor(c.x / CX), cz = Math.floor(c.z / CZ); seen.set(chunkKey(cx, cz), [cx, cz]); }
  return [...seen.values()];
}

/** Which cells of it somebody has changed, or null where it is their place by now. */
export function theirs(world: World, s: RuinSpot, land: (cx: number, cz: number) => Chunk = (cx, cz) => fresh(world.generator, cx, cz)): Set<string> | null {
  const made = new Map<string, Chunk | null>(), out = new Set<string>();
  for (const [k, c] of houseCells(s)) {
    const cx = Math.floor(c.x / CX), cz = Math.floor(c.z / CZ), ck = chunkKey(cx, cz), here = world.getChunk(cx, cz);
    if (!here?.ready) return null;
    if (!here.modified) continue;
    let m = made.get(ck);
    if (!m) made.set(ck, m = land(cx, cz));
    const now = here.get(c.x & 15, c.y, c.z & 15), was = m!.get(c.x & 15, c.y, c.z & 15);
    if (now !== was && !(wild(now) && wild(was))) out.add(k);
  }
  return out.size > THEIRS ? null : out;
}

/** Let it stand. Answers null when it can't. */
export function raise(world: World, s: RuinSpot, keep: ReadonlySet<string>): Lent | null {
  if (world.lent || world.dimension !== 'overworld') return null;
  const lent = new Lent(), byChunk = new Map<string, { x: number; y: number; z: number; id: number; meta?: number }[]>();
  for (const [k, c] of houseCells(s)) {
    if (keep.has(k) || c.y < 1) continue;
    const ck = chunkKey(Math.floor(c.x / CX), Math.floor(c.z / CZ));
    let l = byChunk.get(ck);
    if (!l) byChunk.set(ck, l = []);
    l.push(c);
  }
  for (const k of byChunk.keys()) { const [cx, cz] = k.split(',').map(Number); if (!world.getChunk(cx, cz)?.ready) return null; }
  const facing = world.dimData.overworld.bedFacings;
  world.lent = lent;
  for (const [k, cells] of byChunk) {
    const [cx, cz] = k.split(',').map(Number);
    world.redraw(cx, cz, (c) => {
      const was = new Map<number, number>();
      for (const e of cells) {
        const i = blockIndex(e.x & 15, e.y, e.z & 15), p = `${e.x},${e.y},${e.z}`;
        // (a chest or the like keeps its place, whatever the plan says)
        if (world.dimData.overworld.blockEntities.has(p)) continue;
        if (c.data[i] === e.id && facing.get(p) === e.meta) continue;
        was.set(i, c.data[i]);
        lent.meta.set(p, facing.get(p));
        c.data[i] = e.id;
        if (e.meta === undefined) facing.delete(p); else facing.set(p, e.meta);
      }
      lent.was.set(k, was);
    });
  }
  return lent;
}

/** Everything back as it was. Safe at any time: a chunk that has gone meanwhile
 *  was kept (or will be made) as it really is. */
export function lower(world: World): void {
  const lent = world.lent;
  if (!lent) return;
  world.lent = null;
  const facing = world.dimData.overworld.bedFacings;
  for (const [k, v] of lent.meta) if (v === undefined) facing.delete(k); else facing.set(k, v);
  if (world.dimension !== 'overworld') return;
  for (const [k, was] of lent.was) {
    const [cx, cz] = k.split(',').map(Number);
    world.redraw(cx, cz, (c) => { for (const [i, id] of was) c.data[i] = id; });
  }
}
