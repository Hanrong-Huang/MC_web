// A rift's land as the player leaves it, folded up for the save and opened
// again. Only what differs from the rift's map is kept: the chunks that were
// changed with everything standing in them, and what was turned, opened or
// filled elsewhere. No page, no three.js: the logic tests use it as it is.

import { CX, CZ, CHUNK_VOLUME } from '../../engine/Chunk';
import { ChestState, FurnaceState } from '../../engine/Inventory';
import { rleEncode, type BlockEntitySave, type ChestSave, type FurnaceSave, type GroundDropSave, type LandSave } from '../../engine/Persistence';
import { emptyDim, type DimData, type RedstoneState } from '../../engine/World';
import type { RiftMap } from '../build';
import { LOOT } from './loot';

/** What a land holds besides its blocks. */
export interface LandExtras {
  drops: GroundDropSave[];
  carts: NonNullable<LandSave['carts']>;
  boats: NonNullable<LandSave['boats']>;
  campfires: NonNullable<LandSave['campfires']>;
  bed?: LandSave['bed'];
}
export const noExtras = (): LandExtras => ({ drops: [], carts: [], boats: [], campfires: [] });

const chunkOf = (k: string): string => {
  const a = k.indexOf(','), b = k.lastIndexOf(',');
  return `${Math.floor(+k.slice(0, a) / CX)},${Math.floor(+k.slice(b + 1) / CZ)}`;
};

/** Fold up the land in `d` (its chunks snapshotted before: World.stashModified). */
export function packLand(d: DimData, map: RiftMap, x: LandExtras): LandSave {
  const world: LandSave['world'] = {};
  for (const [k, v] of d.savedChunks) world[k] = v;
  /** a changed chunk keeps all its entries, any other only those that differ from the map */
  const keep = <V, S>(m: Map<string, V>, was: Map<string, V> | null, out: (v: V) => S, same: (a: V, b: V) => boolean): Record<string, S> => {
    const r: Record<string, S> = {};
    for (const [k, v] of m) {
      const w = was?.get(k);
      if (w !== undefined && same(v, w) && !d.savedChunks.has(chunkOf(k))) continue;
      r[k] = out(v);
    }
    return r;
  };
  const num = (m: Map<string, number>, was: Map<string, number> | null = null): Record<string, number> => keep(m, was, (v) => v, (a, b) => a === b);
  const blockEntities: Record<string, BlockEntitySave> = {};
  for (const [k, v] of d.blockEntities) if (!v.isEmpty()) blockEntities[k] = v.serialize();
  return {
    v: 1, n: d.savedChunks.size, world, blockEntities,
    doors: keep(d.doorStates, map.doors, (v) => ({ facing: v.facing, open: v.open, hingeRight: !!v.hingeRight, top: !!v.top }), (a, b) => a.open === b.open && a.facing === b.facing),
    torches: num(d.torchFacings, map.torches), beds: num(d.bedFacings, map.meta),
    water: num(d.waterLevels), lava: num(d.lavaLevels),
    redstonePower: num(d.redstonePower), redstoneStates: keep(d.redstoneStates, null, (v) => ({ ...v }), () => false),
    pistonFacings: num(d.pistonFacings),
    ...(x.drops.length ? { drops: x.drops } : {}), ...(x.carts.length ? { carts: x.carts } : {}), ...(x.boats.length ? { boats: x.boats } : {}),
    ...(x.campfires.length ? { campfires: x.campfires } : {}), ...(x.bed ? { bed: { ...x.bed } } : {}),
  };
}

/** Lay a folded land out again. */
export function openLand(s: LandSave): DimData {
  const d = emptyDim();
  const all = <V>(r: Record<string, V> | undefined, m: { set(k: string, v: V): unknown }): void => { for (const k in r) m.set(k, r[k]); };
  all(s.world, d.savedChunks);
  for (const k in s.blockEntities) {
    const v = s.blockEntities[k];
    d.blockEntities.set(k, v.type === 'chest' ? ChestState.from(v as ChestSave) : FurnaceState.from(v as FurnaceSave));
  }
  for (const k in s.doors) { const v = s.doors[k]; d.doorStates.set(k, { facing: (v.facing & 3) as 0 | 1 | 2 | 3, open: v.open, hingeRight: v.hingeRight, swing: v.open ? 1 : 0, top: !!v.top }); }
  all(s.torches, d.torchFacings); all(s.beds, d.bedFacings); all(s.water, d.waterLevels); all(s.lava, d.lavaLevels);
  all(s.redstonePower, d.redstonePower); all(s.redstoneStates as Record<string, RedstoneState>, d.redstoneStates); all(s.pistonFacings, d.pistonFacings);
  return d;
}

/** Do two foldings of the same land hold the same? (Chunks that didn't change are the very same blobs.) */
export function sameLand(a: LandSave, b: LandSave): boolean {
  if (a.n !== b.n) return false;
  for (const k in a.world) if (a.world[k] !== b.world[k]) return false;
  const { world: _a, ...x } = a, { world: _b, ...y } = b;
  return JSON.stringify(x) === JSON.stringify(y);
}

/** Blocks put down at the camps of a run, and what is in them (RiftSave.camp). */
export interface CampSave { cells: [x: number, y: number, z: number, id: number, meta?: number, torch?: number][]; be: Record<string, BlockEntitySave> }

/** The land a cleared rift begins with: its map, and what stood at the camps. */
export function firstLand(map: RiftMap, camp?: CampSave): LandSave {
  const d = emptyDim(), put = new Map<string, Uint16Array>();
  for (const [x, y, z, id, meta, torch] of camp?.cells ?? []) {
    const k = `${Math.floor(x / CX)},${Math.floor(z / CZ)}`, at = `${x},${y},${z}`;
    let c = put.get(k);
    if (!c) put.set(k, c = map.chunks.get(k)?.slice() ?? new Uint16Array(CHUNK_VOLUME));
    c[(x & 15) | ((z & 15) << 4) | (y << 8)] = id;
    if (meta !== undefined) d.bedFacings.set(at, meta); else d.bedFacings.delete(at);
    if (torch !== undefined) d.torchFacings.set(at, torch);
    const be = camp!.be[at];
    if (be) d.blockEntities.set(at, be.type === 'chest' ? ChestState.from(be as ChestSave) : FurnaceState.from(be as FurnaceSave));
  }
  if (put.size) {
    const fill = <V>(from: Map<string, V>, to: Map<string, V>): void => { for (const [k, v] of from) if (put.has(chunkOf(k)) && !to.has(k)) to.set(k, v); };
    const own = new Set((camp?.cells ?? []).map((c) => `${c[0]},${c[1]},${c[2]}`));
    fill(new Map([...map.meta].filter(([k]) => !own.has(k))), d.bedFacings);
    fill(new Map([...map.torches].filter(([k]) => !own.has(k))), d.torchFacings);
    fill(map.doors, d.doorStates);
  }
  for (const [k, c] of put) d.savedChunks.set(k, rleEncode(c));
  // what lies in its chests, and the boats on its water
  const x = noExtras();
  for (const [name, at] of map.marks) if (name.startsWith('chest:')) {
    const lot = LOOT[name.slice(6)], c = new ChestState();
    lot?.forEach(([id, count], i) => { c.slots[(i * 5 + 2) % c.slots.length] = { id, count }; });
    if (lot) d.blockEntities.set(`${at[0].x},${at[0].y},${at[0].z}`, c);
  }
  for (const b of map.all('boat')) x.boats.push({ x: b.x, y: b.y, z: b.z, yaw: b.yaw ?? 0 });
  return packLand(d, map, x);
}
