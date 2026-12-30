// Makes any saved world safe to open. Saves come from older versions, from
// files players edited or cut short, and from phones that died mid-write, so
// nothing in one is trusted: bad numbers, unknown blocks and items, and
// missing parts are dropped or replaced, and only a save without a seed is
// given up on (then the backup copy is the way out).

import { hasDef } from './Blocks';
import type { BlockEntitySave, ChestSave, FurnaceSave, LandSave, MaybeSlot, PlayerSave, SaveState, SlotData } from './Persistence';

export class DamagedSave extends Error {}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const or = (v: unknown, d: number): number => (num(v) ? v : d);
const POS = /^-?\d+,-?\d+,-?\d+$/;
const CHUNK = /^-?\d+,-?\d+$/;
const FAR = 3e7;
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const spot = (v: unknown): v is { x: number; y: number; z: number } =>
  isObj(v) && num(v.x) && num(v.y) && num(v.z) && Math.abs(v.x) < FAR && Math.abs(v.z) < FAR && Math.abs(v.y) < 1e4;

/** Good enough to be kept as the backup copy? */
export function looksWhole(s: unknown): boolean {
  return isObj(s) && num(s.seed) && isObj(s.world) && spot(s.player) && isObj(s.inventory);
}

/** Is a rift's stored land all there? */
export function landWhole(v: unknown): v is LandSave {
  return isObj(v) && v.v === 1 && isObj(v.world) && Object.keys(v.world).length === v.n && Object.values(v.world).every((c) => c instanceof Uint8Array && c.length >= 3);
}

function slot(v: unknown): MaybeSlot {
  if (!isObj(v) || !num(v.id) || !hasDef(v.id) || !num(v.count) || v.count <= 0) return null;
  const out: SlotData = { id: v.id, count: Math.min(9999, Math.floor(v.count) || 1) };
  if (num(v.dur)) out.dur = v.dur;
  if (typeof v.mob === 'string') out.mob = v.mob;
  if (isObj(v.ench)) {
    const e = Object.entries(v.ench).filter((x): x is [string, number] => num(x[1]));
    if (e.length) out.ench = Object.fromEntries(e);
  }
  return out;
}

/** Keep the entries of a "x,y,z" record that pass; {} for anything else. */
function record<T>(v: unknown, ok: (e: unknown) => T | undefined, key = POS): Record<string, T> {
  const out: Record<string, T> = {};
  if (!isObj(v)) return out;
  for (const k of Object.keys(v)) {
    if (!key.test(k)) continue;
    const e = ok(v[k]);
    if (e !== undefined) out[k] = e;
  }
  return out;
}
const number = (v: unknown): number | undefined => (num(v) ? v : undefined);

function container(v: unknown): BlockEntitySave | undefined {
  if (!isObj(v)) return undefined;
  if (v.type === 'chest') return { type: 'chest', slots: list(v.slots).map(slot) } satisfies ChestSave;
  return {
    ...(v.type === 'furnace' ? { type: 'furnace' as const } : {}),
    input: slot(v.input), fuel: slot(v.fuel), output: slot(v.output),
    burn: or(v.burn, 0), burnTotal: or(v.burnTotal, 0), cook: or(v.cook, 0),
    ...(num(v.pendingXp) ? { pendingXp: v.pendingXp } : {}), ...(v.pendingIron === true ? { pendingIron: true } : {}),
  } satisfies FurnaceSave;
}
const door = (v: unknown): { facing: number; open: boolean; hingeRight: boolean; top?: boolean } | undefined =>
  (isObj(v) ? { facing: or(v.facing, 0) & 3, open: !!v.open, hingeRight: !!v.hingeRight, ...(typeof v.top === 'boolean' ? { top: v.top } : {}) } : undefined);

/** A stored chunk: runs of [count, block id] (see the RLE codec in
 *  Persistence.ts). Blocks this version doesn't know become air, because an
 *  unknown id would stop the mesher. Untouched blobs are passed through. */
function chunk(v: unknown): Uint8Array | undefined {
  // a blob that went through JSON by hand arrives as { "0": 1, … }: no use
  if (!(v instanceof Uint8Array) || v.length < 3) return undefined;
  const v2 = v[0] === 0 && v[1] === 0 && v[2] === 2;
  let out = v;
  for (let i = v2 ? 3 : 0, step = v2 ? 4 : 3; i + step <= v.length; i += step) {
    const id = v2 ? v[i + 2] | (v[i + 3] << 8) : v[i + 2];
    if (id === 0 || hasDef(id)) continue;
    if (out === v) out = v.slice();
    out[i + 2] = 0;
    if (v2) out[i + 3] = 0;
  }
  return out;
}

/** A rift's land made safe to open, or null when nothing can be made of it. */
export function checkLand(v: unknown): LandSave | null {
  if (!isObj(v) || !isObj(v.world)) return null;
  const world = record(v.world, chunk, CHUNK);
  return {
    v: 1, n: Object.keys(world).length, world,
    blockEntities: record(v.blockEntities, container), doors: record(v.doors, door),
    torches: record(v.torches, number), beds: record(v.beds, number), water: record(v.water, number), lava: record(v.lava, number),
    redstonePower: record(v.redstonePower, number), redstoneStates: record(v.redstoneStates, (e) => (isObj(e) ? e as { active: boolean } : undefined)),
    pistonFacings: record(v.pistonFacings, number),
    drops: (list(v.drops) as NonNullable<LandSave['drops']>).filter((e) => spot(e) && slot(e)),
    carts: (list(v.carts) as NonNullable<LandSave['carts']>).filter(spot), boats: (list(v.boats) as NonNullable<LandSave['boats']>).filter(spot),
    campfires: (list(v.campfires) as NonNullable<LandSave['campfires']>).filter((e) => isObj(e) && typeof e.k === 'string' && Array.isArray(e.items)),
    ...(spot(v.bed) ? { bed: { x: v.bed.x, y: v.bed.y, z: v.bed.z } } : {}),
  };
}

/** Check a save read from storage or a file. Throws DamagedSave when nothing
 *  can be made of it. A player whose position is lost gets NaN coordinates:
 *  the game puts them at the world's spawn. */
export function checkSave(raw: unknown): SaveState {
  if (!isObj(raw)) throw new DamagedSave('empty');
  if (!num(raw.seed)) throw new DamagedSave('no seed');
  const p = isObj(raw.player) ? raw.player : {};
  const placed = spot(p);
  const inv = isObj(raw.inventory) ? raw.inventory : {};
  const player: PlayerSave = {
    ...(p as unknown as PlayerSave),
    x: placed ? p.x as number : NaN, y: placed ? p.y as number : NaN, z: placed ? p.z as number : NaN,
    pitch: or(p.pitch, 0), yaw: or(p.yaw, 0),
    health: Math.max(0, or(p.health, 20)), hunger: Math.max(0, Math.min(20, or(p.hunger, 20))),
    flying: !!p.flying,
    effects: list(p.effects).filter((e): e is { id: string; amp: number; t: number; total: number } => isObj(e) && typeof e.id === 'string' && num(e.t)),
  };
  for (const k of ['saturation', 'absorb', 'xpLevel', 'xpProgress'] as const) if (!num(p[k])) delete player[k];
  if (!spot(p.lastDeath)) delete player.lastDeath;

  const s = raw as unknown as SaveState;
  const nether = isObj(raw.nether) ? raw.nether : {};
  const portals = isObj(nether.portals) ? nether.portals : null;
  const out: SaveState = {
    ...s,
    version: or(raw.version, 1),
    gameMode: raw.gameMode === 'creative' ? 'creative' : 'survival',
    player,
    inventory: {
      slots: list(inv.slots).map(slot), selected: Math.max(0, Math.min(8, or(inv.selected, 0) | 0)),
      ...(Array.isArray(inv.armor) ? { armor: inv.armor.map(slot) } : {}),
    },
    dimension: placed && raw.dimension === 'nether' ? 'nether' : 'overworld',
    environment: { dayTime: ((or(isObj(raw.environment) ? raw.environment.dayTime : 0.1, 0.1) % 1) + 1) % 1 },
    lastPlayed: or(raw.lastPlayed, 0),
    advancements: list(raw.advancements).filter((a): a is string => typeof a === 'string'),
    villageSpawns: list(raw.villageSpawns).filter(spot),
    pets: (list(raw.pets) as NonNullable<SaveState['pets']>).filter((e) => spot(e) && typeof e.kind === 'string').map((e) => ({ ...e, hp: or(e.hp, 1) })),
    carts: (list(raw.carts) as NonNullable<SaveState['carts']>).filter(spot),
    boats: (list(raw.boats) as NonNullable<SaveState['boats']>).filter(spot),
    drops: (list(raw.drops) as NonNullable<SaveState['drops']>).filter((e) => spot(e) && slot(e)),
    fires: (list(raw.fires) as NonNullable<SaveState['fires']>).filter(isObj),
    campfires: (list(raw.campfires) as NonNullable<SaveState['campfires']>).filter(isObj)
      .map((e) => ({ ...e, items: list(e.items).map((i) => (num(i) && hasDef(i) ? i : 0)) })),
    nether: {
      ...(portals ? { portals: { overworld: list(portals.overworld).filter(isObj), nether: list(portals.nether).filter(isObj) } as never } : {}),
      ...(spot(nether.anchor) ? { anchor: { ...nether.anchor } } : {}),
      ...(isObj(nether.owEntry) && num(nether.owEntry.x) && num(nether.owEntry.z) ? { owEntry: { x: nether.owEntry.x, z: nether.owEntry.z } } : {}),
    },
  };
  const pending = list(raw.pendingItems).map(slot).filter((e): e is SlotData => !!e);
  if (pending.length) out.pendingItems = pending; else delete out.pendingItems;
  delete out.lands;
  if (isObj(raw.lands)) {
    const l = Object.entries(raw.lands).map(([id, v]) => [id, checkLand(v)] as const).filter((e) => e[1]);
    if (l.length) out.lands = Object.fromEntries(l) as Record<string, LandSave>;
  }
  if (!spot(raw.spawn)) delete out.spawn;
  if (!spot(raw.home)) delete out.home;
  if (!num(raw.genV)) delete out.genV;

  const state = (v: unknown): { active: boolean } | undefined => (isObj(v) ? v as { active: boolean } : undefined);
  for (const d of ['', 'Nether'] as const) {
    const at = (k: string): unknown => raw[k + d];
    Object.assign(out, {
      [`world${d}`]: record(at('world'), chunk, CHUNK), [`blockEntities${d}`]: record(at('blockEntities'), container), [`doors${d}`]: record(at('doors'), door),
      [`torches${d}`]: record(at('torches'), number), [`beds${d}`]: record(at('beds'), number),
      [`water${d}`]: record(at('water'), number), [`lava${d}`]: record(at('lava'), number),
      [`redstonePower${d}`]: record(at('redstonePower'), number), [`redstoneStates${d}`]: record(at('redstoneStates'), state),
      [`pistonFacings${d}`]: record(at('pistonFacings'), number),
    });
  }
  return out;
}
