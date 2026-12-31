// World: chunk map + streaming, block get/set with dirty propagation,
// DDA voxel raycasting, skylight lookups, and furnace block-entities.

import { Chunk, chunkKey, CX, CZ, CY, isGlower, nextChunkVersion } from './Chunk';
import { WorldGenerator } from './WorldGenerator';
import { RIFT } from '../rifts/ids';
import { B, isSolid, def, hasDef, DOOR_IDS, DOOR_LOWERS, DOOR_UPPERS, TRAPDOOR_IDS, doorBox, trapdoorBox, REDSTONE_IDS, PLATE_IDS, POLL_IDS, RAIL_IDS } from './Blocks';
import { CROSS_BLOCKS, CLIMBABLE, AQUATIC, GROUND_COVER, isWet, emitLevel } from './Blocks';
import type { Box } from './Blocks';
import { BlockEntity } from './Inventory';
import { rleDecode, rleEncode, rleIsLegacy } from './Persistence';
import type { GenResult } from './gen-worker';
import type { BlockData } from './Chunk';
import { CellMap, CellSet } from './CellMap';
import { REDSTONE_LUT, redstoneCells } from './RedstoneCells';
import { N, HIGH_Y } from './nether/ids';
import { LandGen } from './nether/LandGen';
import { Tide } from './nether/tide';
import { lidsOf, type EchoPlan } from '../echoes/plan';
import type { Lent } from '../echoes/midnight';

const TIDE = N.TIDE;

/** Old (u8-id) saves predate the vine blocks: hanging crimson roots were drawn
 *  as weeping vines and stacked warped roots as twisting vines. Turn those into
 *  the real (climbable) vines; floor tufts stay roots. */
export function migrateLegacyChunk(data: BlockData): void {
  const at = (i: number): number => (i >= 0 && i < data.length ? data[i] : B.AIR);
  const weep: number[] = [], twist: number[] = [];
  for (let i = 0; i < data.length; i++) {
    const id = data[i];
    if (id === B.CRIMSON_ROOTS && !isSolid(at(i - 256))) weep.push(i);
    else if (id === B.WARPED_ROOTS && (at(i + 256) === B.WARPED_ROOTS || at(i - 256) === B.WARPED_ROOTS)) twist.push(i);
  }
  for (const i of weep) data[i] = B.WEEPING_VINES;
  for (const i of twist) data[i] = B.TWISTING_VINES;
}

/** Decode a saved chunk blob (either RLE version), upgrading legacy content. */
function decodeSaved(saved: Uint8Array, len: number): BlockData {
  const data = rleDecode(saved, len);
  if (rleIsLegacy(saved)) migrateLegacyChunk(data);
  return data;
}

/** Cardinal facing for a placed door/trapdoor, in 90-degree steps.
 *  For doors this is the direction the player was looking when placed; for a
 *  trapdoor it points away from the edge it hinges on (vanilla FACING). */
export type DoorFacing = 0 | 1 | 2 | 3; // 0=-z, 1=-x, 2=+z, 3=+x
/** Persistent state for a door (lower-half keyed). open bit + facing. */
export interface DoorState {
  facing: DoorFacing;
  open: boolean;
  /** hinge on the player's right when the door was placed */
  hingeRight?: boolean;
  /** 0 = fully closed, 1 = fully open (animated swing) */
  swing?: number;
  /** last redstone power state seen — lets a manual open survive unrelated
   *  redstone updates (only a real powered↔unpowered transition moves the door) */
  poweredBy?: boolean;
  /** trapdoors: closed hatch sits in the top half of the cell */
  top?: boolean;
}

export interface RedstoneState {
  active: boolean;
  ticksLeft?: number;
  facing?: number;
  /** pressure plates: ticks remaining before releasing after the last step-off */
  releaseT?: number;
  /** repeaters: delay in redstone ticks (1..4) */
  delay?: number;
  /** note blocks: pitch step 0..24 */
  pitch?: number;
  /** comparators: subtract mode */
  sub?: boolean;
  /** comparators / daylight detectors: output level 0..15 */
  level?: number;
}

/** Slab test of a ray (origin relative to the box's block) against a
 *  block-local box: entry distance and the entered face's normal, or null. */
function rayBox(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, b: Box): { t: number; nx: number; ny: number; nz: number } | null {
  let tMin = 0, tMax = Infinity, axis = -1, sign = 0;
  const o = [ox, oy, oz], d = [dx, dy, dz];
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-9) {
      if (o[i] < b[i] || o[i] > b[i + 3]) return null;
      continue;
    }
    let t0 = (b[i] - o[i]) / d[i], t1 = (b[i + 3] - o[i]) / d[i];
    let s = -1;
    if (t0 > t1) { const tt = t0; t0 = t1; t1 = tt; s = 1; }
    if (t0 > tMin) { tMin = t0; axis = i; sign = s; }
    if (t1 < tMax) tMax = t1;
    if (tMin > tMax) return null;
  }
  // origin inside the box: report the face the ray is heading out of
  if (axis < 0) { axis = 1; sign = dy > 0 ? -1 : 1; }
  return { t: tMin, nx: axis === 0 ? sign : 0, ny: axis === 1 ? sign : 0, nz: axis === 2 ? sign : 0 };
}

/** Block light an id gives off, at most (0 = none). */
function lightOf(id: number): number {
  return id === B.TORCH ? 14 : isGlower(id) ? (id === B.RESPAWN_ANCHOR ? 15 : emitLevel(id)) : 0;
}

export interface RayHit {
  x: number; y: number; z: number;     // block coords
  nx: number; ny: number; nz: number;  // face normal
  id: number;
  dist: number;
}

/** Blocks flowing fluid washes away (vanilla canHoldFluid: no collision, not
 *  a door/sign/ladder/sugar cane/portal): plants, crops, torches, dust, fire. */
const FLUID_WASHABLE = new Set<number>([
  ...[...CROSS_BLOCKS].filter((id) => id !== B.SUGAR_CANE && !CLIMBABLE.has(id) && !AQUATIC.has(id)),
  ...GROUND_COVER, B.LARGE_GRASS, B.GLOW_LICHEN,
  B.TORCH, B.SOUL_TORCH, B.REDSTONE_TORCH, B.REDSTONE_TORCH_OFF, B.REDSTONE_WIRE,
]);

const SIDES = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] as const;
const WILD_LIGHTS = new Set<number>([B.LAVA, B.FIRE, B.MAGMA, B.PORTAL, B.GLOW_LICHEN, B.GLOW_BERRY_VINES, B.AMETHYST_CLUSTER, B.SEA_PICKLE,
  N.UPFLOW, N.CRUST, N.TIDE_GLASS_ORE, N.GLASS_CRACKED, N.GLOWCAP, N.HEARTH_VENT, N.HEARTH_CROWN, N.SAC, N.GLASS_0, N.GLASS_1, N.GLASS_2, N.GLASS_3, N.GLASS_4]);
export type Dimension = 'overworld' | 'nether';
/** Everything a dimension keeps while you are in the other one. */
export interface DimData {
  savedChunks: Map<string, Uint8Array>;
  blockEntities: Map<string, BlockEntity>;
  doorStates: CellMap<DoorState>;
  torchFacings: CellMap<number>;
  bedFacings: CellMap<number>;
  waterLevels: CellMap<number>;
  lavaLevels: CellMap<number>;
  redstonePower: CellMap<number>;
  redstoneStates: CellMap<RedstoneState>;
  pistonFacings: Map<string, number>;
  redstoneBlocks: CellSet;
}

export function emptyDim(): DimData {
  return {
    savedChunks: new Map(), blockEntities: new Map(), doorStates: new CellMap(), torchFacings: new CellMap(), bedFacings: new CellMap(),
    waterLevels: new CellMap(), lavaLevels: new CellMap(), redstonePower: new CellMap(), redstoneStates: new CellMap(),
    pistonFacings: new Map(), redstoneBlocks: new CellSet(),
  };
}

/** loaded chunks are looked up in a grid this wide (a power of two well past
 *  the largest view), which spares building a string key for every read */
const GRID = 64;

/** 1 below the split, -1 over it. A world without one is 1 all over. */
export function sideOf(split: number | null | undefined, y: number): 1 | -1 { return split != null && y >= split ? -1 : 1; }

export class World {
  readonly generator: WorldGenerator;
  readonly seed: number;
  chunks = new Map<string, Chunk>();
  viewDist = 8;
  /** chunk keys needing remesh */
  dirtySet = new Set<string>();
  /** RLE snapshots of edited chunks (from a save file and/or unloaded edits) */
  savedChunks = new Map<string, Uint8Array>();
  /** furnace/chest states keyed by "x,y,z" */
  blockEntities = new Map<string, BlockEntity>();
  /** door states keyed by the lower-half "x,y,z" */
  doorStates = new CellMap<DoorState>();
  /** wall-torch facings keyed by "x,y,z": 0=+x,1=-x,2=+z,3=-z. Floor torches
   *  are absent from this map. */
  torchFacings = new CellMap<number>();
  /** 2-block bed facing keyed by "x,y,z" (both halves): 0=-z,1=-x,2=+z,3=+x,
   *  the direction from the foot half toward the head half */
  bedFacings = new CellMap<number>();

  redstonePower = new CellMap<number>();
  redstoneStates = new CellMap<RedstoneState>();
  pistonFacings = new Map<string, number>();
  redstoneBlocks = new CellSet();
  /** loaded pressure plates (the per-tick "is anyone standing on it" scan) */
  plateBlocks = new Set<string>();
  /** loaded comparators + daylight detectors (re-read on a timer) */
  pollBlocks = new Set<string>();
  onChunkRemoved: (key: string) => void = () => {};
  /** a chunk was generated / reloaded and is ready (multiplayer replays its edits) */
  onChunkInstalled: (cx: number, cz: number) => void = () => {};
  /** fired after every successful setBlock (gravity blocks, torch supports, ...) */
  onBlockChanged: (x: number, y: number, z: number, oldId: number, newId: number) => void = () => {};

  /** multiplayer: true keeps fluid from flowing sideways across this border (claimed land) */
  fluidWall: ((x: number, z: number, nx: number, nz: number) => boolean) | null = null;

  /** missing chunks in reach, the most wanted one last */
  private genQueue: { cx: number; cz: number; d: number }[] = [];
  private queued = new Set<string>();
  // Terrain generation runs in Web Workers when available (the sync path
  // below stays as the fallback for node tests / no-Worker environments).
  private genWorkers: Worker[] | null = null;
  private genWorkersTried = false;
  private genInFlight = new Map<string, number>(); // key -> job id
  private genJobId = 0;
  private genRR = 0;
  private lastPcx = NaN;
  private lastPcz = NaN;
  /** EMA of worker generation time per chunk (ms), for the debug overlay */
  genMs = 0;

  /** in a rift with two cities face to face: from this height up everything falls up */
  split: number | null = null;
  /** 1 where things fall down, -1 where they fall up */
  side(y: number): 1 | -1 { return sideOf(this.split, y); }

  dimension: Dimension = 'overworld';
  dimData: Record<Dimension, DimData>;
  /** the lava tide of the Nether, in worlds that have one */
  readonly tide: Tide | null;

  constructor(seed: number, genV = 1) {
    this.seed = seed | 0;
    this.generator = new WorldGenerator(this.seed, genV);
    this.tide = genV >= 3 ? new Tide() : null;
    this.dimData = {
      overworld: {
        savedChunks: this.savedChunks,
        blockEntities: this.blockEntities,
        doorStates: this.doorStates,
        torchFacings: this.torchFacings,
        bedFacings: this.bedFacings,
        waterLevels: this.waterLevels,
        lavaLevels: this.lavaLevels,
        redstonePower: this.redstonePower,
        redstoneStates: this.redstoneStates,
        pistonFacings: this.pistonFacings,
        redstoneBlocks: this.redstoneBlocks,
      },
      nether: {
        savedChunks: new Map(),
        blockEntities: new Map(),
        doorStates: new CellMap(),
        torchFacings: new CellMap(),
        bedFacings: new CellMap(),
        waterLevels: new CellMap(),
        lavaLevels: new CellMap(),
        redstonePower: new CellMap(),
        redstoneStates: new CellMap(),
        pistonFacings: new Map(),
        redstoneBlocks: new CellSet(),
      },
      ...{ [RIFT]: emptyDim() },
    };
  }

  // block reads cluster (physics boxes, fluid and light scans, raycasts), so
  // the last chunk is remembered; other lookups go through the grid
  private cacheCx = NaN;
  private cacheCz = NaN;
  private cacheChunk: Chunk | undefined;
  private grid: (Chunk | undefined)[] = new Array(GRID * GRID).fill(undefined);

  /** two loaded chunks shared a slot (only for a moment, after a long jump) */
  private gridClash = false;

  private putChunk(c: Chunk): void {
    this.chunks.set(c.key, c);
    const i = (c.cx & (GRID - 1)) + (c.cz & (GRID - 1)) * GRID;
    if (this.grid[i] && this.grid[i] !== c) this.gridClash = true;
    this.grid[i] = c;
    this.cacheCx = NaN; this.cacheChunk = undefined;
  }
  private dropChunk(c: Chunk): void {
    this.chunks.delete(c.key);
    this.grid[(c.cx & (GRID - 1)) + (c.cz & (GRID - 1)) * GRID] = undefined;
    this.cacheCx = NaN; this.cacheChunk = undefined;
    if (!this.gridClash) return;
    this.gridClash = false;
    this.grid.fill(undefined);
    for (const o of this.chunks.values()) {
      const i = (o.cx & (GRID - 1)) + (o.cz & (GRID - 1)) * GRID;
      if (this.grid[i]) this.gridClash = true;
      this.grid[i] = o;
    }
  }

  getChunk(cx: number, cz: number): Chunk | undefined {
    if (cx === this.cacheCx && cz === this.cacheCz) return this.cacheChunk;
    let c = this.grid[(cx & (GRID - 1)) + (cz & (GRID - 1)) * GRID];
    if (c && (c.cx !== cx || c.cz !== cz)) c = this.chunks.get(chunkKey(cx, cz));
    this.cacheCx = cx; this.cacheCz = cz; this.cacheChunk = c;
    return c;
  }

  /** Force a chunk into existence synchronously. The async streamer normally
   *  generates chunks over several frames, but teleporting needs the
   *  destination ready *now* so we can build a landing platform and place the
   *  player on solid ground (otherwise setBlock no-ops and the player falls). */
  ensureChunk(cx: number, cz: number): Chunk {
    const existing = this.getChunk(cx, cz);
    if (existing) return existing;
    const key = chunkKey(cx, cz);
    this.queued.delete(key);
    this.genInFlight.delete(key); // a pending worker result for it is now stale
    const chunk = this.takeSpare(cx, cz) ?? this.makeChunk(cx, cz, key);
    this.markDirty(cx - 1, cz); this.markDirty(cx + 1, cz);
    this.markDirty(cx, cz - 1); this.markDirty(cx, cz + 1);
    return chunk;
  }

  /** Decode a saved chunk or generate a fresh one, here and now. */
  private makeChunk(cx: number, cz: number, key: string): Chunk {
    const chunk = new Chunk(cx, cz);
    const saved = this.savedChunks.get(key);
    if (saved) {
      chunk.data = decodeSaved(saved, chunk.data.length);
      chunk.version = nextChunkVersion();
      if (!rleIsLegacy(saved)) chunk.stashed = chunk.version; // (an old blob is written anew)
      chunk.lid = lidsOf(this.generator, cx, cz);
      chunk.computeHeightmap();
      chunk.scanTorches();
      chunk.ready = true;
      chunk.modified = true;
    } else {
      this.generator.generate(chunk);
      this.generator.drainStates(this);
    }
    this.installChunk(chunk, this.generator.takeSprings());
    return chunk;
  }

  getBlock(wx: number, wy: number, wz: number): number {
    if (wy < 0) return B.BEDROCK;
    if (wy >= CY) return B.AIR;
    const c = this.getChunk(Math.floor(wx / CX), Math.floor(wz / CZ));
    if (!c || !c.ready) return B.AIR;
    const id = c.data[(wx & 15) | ((wz & 15) << 4) | (wy << 8)];
    return id === TIDE ? this.tideAt(wy) : id;
  }

  /** What a cell of the tide's sea is right now. */
  private tideAt(wy: number): number { return this.tide && wy <= this.tide.top ? B.LAVA : B.AIR; }

  /** Is this one of the sea's own cells, wet or dry? */
  isTide(wx: number, wy: number, wz: number): boolean {
    if (!this.tide || wy < 0 || wy > HIGH_Y) return false;
    const c = this.getChunk(Math.floor(wx / CX), Math.floor(wz / CZ));
    return !!c && c.data[(wx & 15) | ((wz & 15) << 4) | (wy << 8)] === TIDE;
  }

  /** The sea finds its way into a cell opened beside it, and on into whatever
   *  was hollow behind that. */
  private seep(wx: number, wy: number, wz: number): void {
    const open: number[] = [wx, wy, wz];
    for (let i = 0; i < open.length && open.length < 12000; i += 3) {
      const x = open[i], y = open[i + 1], z = open[i + 2];
      for (const [dx, dy, dz] of SIDES) {
        const nx = x + dx, ny = y + dy, nz = z + dz;
        if (ny < 1 || ny > HIGH_Y) continue;
        const c = this.getChunk(Math.floor(nx / CX), Math.floor(nz / CZ));
        if (!c || !c.ready || c.data[(nx & 15) | ((nz & 15) << 4) | (ny << 8)] !== B.AIR) continue;
        c.set(nx & 15, ny, nz & 15, TIDE);
        c.modified = true;
        open.push(nx, ny, nz);
      }
    }
  }

  /** For meshing at the frontier: unloaded chunks read as opaque to cull walls. */
  getBlockForMesh(wx: number, wy: number, wz: number): number {
    if (wy < 0) return B.BEDROCK;
    if (wy >= CY) return B.AIR;
    const c = this.getChunk(Math.floor(wx / CX), Math.floor(wz / CZ));
    if (!c || !c.ready) return B.STONE;
    return c.data[(wx & 15) | ((wz & 15) << 4) | (wy << 8)];
  }

  /** The block at a cell as the fluids see it: a water plant is water. */
  fluidAt(wx: number, wy: number, wz: number): number {
    const id = this.getBlock(wx, wy, wz);
    return isWet(id) ? B.WATER : id;
  }

  isSolidAt(wx: number, wy: number, wz: number): boolean {
    return isSolid(this.getBlock(wx, wy, wz));
  }

  /** Has anyone changed the land within `r` (up to 16) blocks of here? */
  touched(wx: number, wz: number, r: number): boolean {
    for (const dx of [-r, r]) for (const dz of [-r, r]) {
      if (this.getChunk(Math.floor((wx + dx) / CX), Math.floor((wz + dz) / CZ))?.modified) return true;
    }
    return false;
  }

  skyLight(wx: number, wy: number, wz: number): number {
    if (wy >= CY) return 1;
    const c = this.getChunk(Math.floor(wx / CX), Math.floor(wz / CZ));
    if (!c || !c.ready) return 1;
    return c.skyLight(wx & 15, Math.max(0, wy), wz & 15);
  }

  setBlock(wx: number, wy: number, wz: number, id: number): boolean {
    if (wy < 0 || wy >= CY) return false;
    const cx = Math.floor(wx / CX), cz = Math.floor(wz / CZ);
    const c = this.getChunk(cx, cz);
    if (!c || !c.ready) return false;
    const lx = wx & 15, lz = wz & 15;
    let oldId = c.get(lx, wy, lz);
    // a water plant grew in its own water: removing it leaves the water
    if (id === B.AIR && AQUATIC.has(oldId)) id = B.WATER;
    // a cell opened to the tide's sea is part of it from then on
    let sea = false;
    if (this.tide && wy <= HIGH_Y && this.dimension === 'nether') {
      if (id === B.AIR) sea = oldId === TIDE || SIDES.some(([dx, dy, dz]) => this.isTide(wx + dx, wy + dy, wz + dz));
      if (oldId === TIDE) oldId = this.tideAt(wy);
    }
    c.set(lx, wy, lz, sea ? TIDE : id);
    if (sea) { this.seep(wx, wy, wz); id = this.tideAt(wy); }
    // springs running by themselves are no one's work: a chunk only they
    // changed is made again from the seed, and they run again
    if (this.flowing) c.flowed = true; else c.modified = true;

    this.softNear(wy);
    this.markDirty(cx, cz);
    if (lx === 0) this.markDirty(cx - 1, cz);
    if (lx === 15) this.markDirty(cx + 1, cz);
    if (lz === 0) this.markDirty(cx, cz - 1);
    if (lz === 15) this.markDirty(cx, cz + 1);
    // block light spans chunks: the neighbours it can change need a remesh too
    this.relight(cx, cz, wx, wy, wz, Math.max(lightOf(id), lightOf(oldId)));
    const posKey = `${wx},${wy},${wz}`;
    if (REDSTONE_IDS.has(oldId)) {
      this.redstoneBlocks.delete(posKey);
      this.redstonePower.delete(posKey);
      this.redstoneStates.delete(posKey);
      this.pistonFacings.delete(posKey);
    }
    if (REDSTONE_IDS.has(id)) {
      this.redstoneBlocks.add(posKey);
    }
    if (PLATE_IDS.has(oldId)) this.plateBlocks.delete(posKey);
    if (PLATE_IDS.has(id)) this.plateBlocks.add(posKey);
    if (POLL_IDS.has(oldId)) this.pollBlocks.delete(posKey);
    if (POLL_IDS.has(id)) this.pollBlocks.add(posKey);

    if (oldId === B.WATER && id !== B.WATER) this.waterLevels.delete(posKey);
    if (oldId === B.LAVA && id !== B.LAVA) this.lavaLevels.delete(posKey);
    this.onBlockChanged(wx, wy, wz, oldId, id);
    // fluids around the edit re-check themselves (breaking a block beside or
    // under fluid starts a flow; placing one in it makes the flow recede)
    this.fluidNeighbourChanged(wx, wy, wz);
    return true;
  }

  /** An edit at this cell changes block light as far as the light passing
   *  through it can still travel: `level` (the light placed or removed there),
   *  or what is left of a nearby source when it gets here. Remesh the
   *  neighbours that lie within that reach (counting the rim they sample). */
  private relight(cx: number, cz: number, wx: number, wy: number, wz: number, level: number): void {
    let reach = level;
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const c = this.getChunk(cx + dx, cz + dz);
        if (!c || (c.torches.size === 0 && c.glowers.size === 0)) continue;
        const ox = c.cx * CX - wx, oz = c.cz * CZ - wz;
        for (let k = 0; k < 2; k++) {
          for (const i of k ? c.glowers : c.torches) {
            const left = 15 - Math.abs(ox + (i & 15)) - Math.abs(oz + ((i >> 4) & 15)) - Math.abs((i >> 8) - wy);
            if (left > reach) reach = left;
          }
        }
      }
    }
    if (reach <= 0) return;
    const lx = wx & 15, lz = wz & 15;
    for (let dz = -1; dz <= 1; dz++) {
      const az = dz < 0 ? lz : dz > 0 ? 15 - lz : 0; // steps to the neighbour's sampled rim
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dz === 0) continue;
        const ax = dx < 0 ? lx : dx > 0 ? 15 - lx : 0;
        if (ax + az <= reach) this.markDirty(cx + dx, cz + dz);
      }
    }
  }

  /** Is any torch or lamp within `r` blocks (monsters don't appear there)? */
  anyTorchNear(wx: number, wy: number, wz: number, r: number): boolean {
    const cx = Math.floor(wx / CX), cz = Math.floor(wz / CZ);
    const r2 = r * r;
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const c = this.getChunk(cx + dx, cz + dz);
        if (!c) continue;
        for (const set of [c.torches, c.glowers]) {
          for (const idx of set) {
            const tx = c.cx * CX + (idx & 15);
            const tz = c.cz * CZ + ((idx >> 4) & 15);
            const ty = idx >> 8;
            const d = (tx - wx) ** 2 + (ty - wy) ** 2 + (tz - wz) ** 2;
            // lamps count like torches; wild light (lava, fire, glowing plants) doesn't
            if (d <= r2 && (set === c.torches || !WILD_LIGHTS.has(c.data[idx]))) return true;
          }
        }
      }
    }
    return false;
  }

  // --- door state -----------------------------------------------------------

  /** Get door state for a block that is part of a door (lower or upper half). */
  doorStateAt(x: number, y: number, z: number): DoorState | undefined {
    const here = this.doorStates.get(`${x},${y},${z}`);
    if (here) return here;
    const id = this.getBlock(x, y, z);
    if (DOOR_UPPERS.has(id)) return this.doorStates.get(`${x},${y - 1},${z}`);
    if (DOOR_LOWERS.has(id)) return this.doorStates.get(`${x},${y + 1},${z}`);
    return undefined;
  }

  /** Toggle a door's or trapdoor's open state. Returns true if it toggled. */
  toggleDoor(x: number, y: number, z: number): boolean {
    let id = this.getBlock(x, y, z);
    // trapdoor: keyed by its own position
    if (TRAPDOOR_IDS.has(id)) {
      const key = `${x},${y},${z}`;
      const st = this.doorStates.get(key) ?? { facing: 0 as DoorFacing, open: false };
      st.open = !st.open;
      this.doorStates.set(key, st);
      this.markDirty(Math.floor(x / CX), Math.floor(z / CZ));
      return true;
    }
    // tall door: lower half holds the state
    let ly = y;
    if (DOOR_UPPERS.has(id)) { ly = y - 1; id = this.getBlock(x, ly, z); }
    if (!DOOR_LOWERS.has(id)) return false;
    const key = `${x},${ly},${z}`;
    const st = this.doorStates.get(key) ?? { facing: 0 as DoorFacing, open: false, swing: 0 };
    st.open = !st.open;
    if (st.swing === undefined) st.swing = st.open ? 0 : 1;
    this.doorStates.set(key, st);
    this.markDirty(Math.floor(x / CX), Math.floor(z / CZ));
    // vanilla: each leaf of a double door opens on its own (the pair only
    // mirrors hinges); redstone between them opens both
    return true;
  }

  /** Redstone input for the door/trapdoor at (x, y, z) (either door half).
   *  Only a real unpowered↔powered transition moves it, so a hand-opened door
   *  isn't slammed by an unrelated redstone update. Returns 'open' / 'close'
   *  when it moved (for the sound), else null. */
  applyDoorPower(x: number, y: number, z: number, powered: boolean): 'open' | 'close' | null {
    const id = this.getBlock(x, y, z);
    const isTrap = TRAPDOOR_IDS.has(id);
    if (!isTrap && !DOOR_IDS.has(id)) return null;
    const ly = DOOR_UPPERS.has(id) ? y - 1 : y;
    const key = `${x},${ly},${z}`;
    const st = this.doorStates.get(key);
    if (!st || powered === !!st.poweredBy) return null;
    st.poweredBy = powered;
    this.doorStates.set(key, st);
    if (st.open === powered) return null;
    st.open = powered;
    if (!isTrap && st.swing === undefined) st.swing = powered ? 0 : 1;
    this.markDirty(Math.floor(x / CX), Math.floor(z / CZ));
    return powered ? 'open' : 'close';
  }

  /** Adjacent door forming a pair: same facing, opposite hinge, along the
   *  door's width axis. Returns its lower-half key/state, or null. */
  doorPartner(lx: number, ly: number, lz: number, st: DoorState): { key: string; x: number; z: number; st: DoorState } | null {
    // width axis is perpendicular to the facing normal
    const along = st.facing % 2 === 0 ? [[1, 0], [-1, 0]] : [[0, 1], [0, -1]];
    for (const [dx, dz] of along) {
      const nx = lx + dx, nz = lz + dz;
      if (!DOOR_LOWERS.has(this.getBlock(nx, ly, nz))) continue;
      const ns = this.doorStates.get(`${nx},${ly},${nz}`);
      if (ns && ns.facing === st.facing && !!ns.hingeRight !== !!st.hingeRight) {
        return { key: `${nx},${ly},${nz}`, x: nx, z: nz, st: ns };
      }
    }
    return null;
  }

  /** Animate door swings toward their open/closed target. Returns true if any moved. */
  updateDoorSwings(dt: number): boolean {
    const rate = 7; // ~0.14s for a full 90deg swing (MC-like snappy motion)
    let changed = false;
    for (const [key, st] of this.doorStates) {
      const target = st.open ? 1 : 0;
      if (st.swing === target) continue; // at rest: nearly all of them, nearly always
      const [wx, wy, wz] = key.split(',').map(Number);
      if (!DOOR_LOWERS.has(this.getBlock(wx, wy, wz))) {
        // trapdoors and gates have no swing; a real door's waits for its chunk
        if (this.getChunk(Math.floor(wx / CX), Math.floor(wz / CZ))) st.swing = target;
        continue;
      }
      const cur = st.swing ?? target;
      if (Math.abs(cur - target) < 0.001) {
        if (st.swing !== target) { st.swing = target; changed = true; }
        continue;
      }
      const step = rate * dt;
      const next = cur < target ? Math.min(target, cur + step) : Math.max(target, cur - step);
      st.swing = Math.abs(next - target) < 0.001 ? target : next;
      changed = true;
      this.markDirty(Math.floor(wx / CX), Math.floor(wz / CZ));
    }
    return changed;
  }

  /** Open state for any door/trapdoor block (false when not a door). */
  isTrapdoorOpen(x: number, y: number, z: number): boolean {
    if (!TRAPDOOR_IDS.has(this.getBlock(x, y, z))) return false;
    return this.doorStates.get(`${x},${y},${z}`)?.open ?? false;
  }

  /** Collision/selection box of a door half or trapdoor (block-local), or
   *  null for any other block. A swinging door counts as open past halfway. */
  doorShape(x: number, y: number, z: number, id = this.getBlock(x, y, z)): Box | null {
    if (TRAPDOOR_IDS.has(id)) {
      const st = this.doorStates.get(`${x},${y},${z}`);
      return trapdoorBox(st?.facing ?? 0, !!st?.open, !!st?.top);
    }
    if (!DOOR_IDS.has(id)) return null;
    const st = this.doorStateAt(x, y, z);
    const swing = st?.swing ?? (st?.open ? 1 : 0);
    return doorBox(st?.facing ?? 0, !!st?.hingeRight, swing >= 0.5);
  }

  /** Aiming box of a rail (a flat strip, half a block for a slope), or null.
   *  Only raycasts use it: rails never collide. */
  railShape(x: number, y: number, z: number, id = this.getBlock(x, y, z)): Box | null {
    if (!RAIL_IDS.has(id)) return null;
    const s = this.bedFacings.get(`${x},${y},${z}`) ?? 0;
    return [0, 0, 0, 1, s >= 2 && s <= 5 ? 0.5 : 0.125, 1];
  }

  /** Is this door block currently closed (i.e. should it block movement)? */
  isDoorClosed(x: number, y: number, z: number): boolean {
    const st = this.doorStateAt(x, y, z);
    if (!st) return false;
    const swing = st.swing ?? (st.open ? 1 : 0);
    return swing < 0.5;
  }

  // --- flowing fluids --------------------------------------------------------
  // A port of vanilla FlowingFluid. Levels (the per-dimension maps): absent =
  // source, 1..7 = flowing (vanilla block level; amount = 8 - level), 8 =
  // falling (fed from the cell above; amount 8). Water drops 1 per block (7
  // out), overworld lava 2 (levels 2/4/6 → 3 out), Nether lava 1 (7 out).
  // A cell re-derives its level from its neighbours when it ticks (vanilla
  // getNewLiquid), then pushes into free cells (spread): straight down first,
  // otherwise sideways toward the nearest drop within 4 blocks (2 for
  // overworld lava), or evenly when there is none. Steps run every 5 game
  // ticks for water, 30 (overworld) / 10 (Nether) for lava; `tickFluids()` is
  // called from the 20 Hz logic tick, `tickWater()`/`tickLava()` run one step.
  waterLevels = new CellMap<number>();
  lavaLevels = new CellMap<number>();
  private waterQueue: string[] = [];
  private waterQueued = new Set<string>();
  private lavaQueue: string[] = [];
  private lavaQueued = new Set<string>();
  private fluidClock = 0;
  /** Fluid washed a block away (water drops it, lava burns it). */
  onFluidWash: (x: number, y: number, z: number, id: number, fluid: number) => void = () => {};
  /** Lava met water and hardened (fizz + smoke). */
  onFluidFizz: (x: number, y: number, z: number) => void = () => {};
  private static readonly DIRS: readonly (readonly [number, number])[] = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  static readonly FALLING = 8;

  /** Queue a cell for a water-flow re-evaluation on the next water step. */
  scheduleWater(x: number, y: number, z: number): void {
    this.scheduleFluid(B.WATER, x, y, z);
  }

  /** Queue a cell for a lava-flow re-evaluation on the next lava step. */
  scheduleLava(x: number, y: number, z: number): void {
    this.scheduleFluid(B.LAVA, x, y, z);
  }

  private scheduleFluid(fluid: number, x: number, y: number, z: number): void {
    if (y < 0 || y >= CY || (fluid === B.LAVA && this.isTide(x, y, z))) return; // (the tide's sea never flows)
    const key = `${x},${y},${z}`;
    const queue = fluid === B.LAVA ? this.lavaQueue : this.waterQueue;
    const queued = fluid === B.LAVA ? this.lavaQueued : this.waterQueued;
    if (queued.has(key)) return;
    queued.add(key);
    queue.push(key);
  }

  /** A block changed: wake the fluid cells around it (vanilla neighborChanged)
   *  and harden any lava that now touches water — that reaction is immediate,
   *  not a scheduled tick. */
  private fluidNeighbourChanged(x: number, y: number, z: number): void {
    for (let i = 0; i < 7; i++) {
      const nx = x + (i === 1 ? 1 : i === 2 ? -1 : 0);
      const ny = y + (i === 3 ? 1 : i === 4 ? -1 : 0);
      const nz = z + (i === 5 ? 1 : i === 6 ? -1 : 0);
      const id = this.fluidAt(nx, ny, nz);
      if (id === B.WATER) this.scheduleFluid(B.WATER, nx, ny, nz);
      else if (id === B.LAVA && !this.hardenLava(nx, ny, nz)) this.scheduleFluid(B.LAVA, nx, ny, nz);
    }
  }

  /** Vanilla LiquidBlock.shouldSpreadLiquid: lava with water beside or above
   *  it turns to obsidian (source) or cobblestone (flowing). */
  private hardenLava(x: number, y: number, z: number): boolean {
    const W = B.WATER;
    if (this.fluidAt(x + 1, y, z) !== W && this.fluidAt(x - 1, y, z) !== W &&
      this.fluidAt(x, y, z + 1) !== W && this.fluidAt(x, y, z - 1) !== W &&
      this.fluidAt(x, y + this.side(y), z) !== W) return false;
    const source = !this.lavaLevels.has(`${x},${y},${z}`);
    if (!this.setBlock(x, y, z, source ? B.OBSIDIAN : B.COBBLE)) return false;
    this.onFluidFizz(x, y, z);
    return true;
  }

  /** Raw level of a fluid cell: 0 source, 1..7 flowing, 8 falling. Assumes
   *  the fluid is present. */
  waterLevel(x: number, y: number, z: number): number {
    return this.waterLevels.get(`${x},${y},${z}`) ?? 0;
  }

  lavaLevel(x: number, y: number, z: number): number {
    return this.lavaLevels.get(`${x},${y},${z}`) ?? 0;
  }

  /** Lava level lost per block: 2 in the Overworld (3 blocks), 1 in the Nether. */
  private dropOff(fluid: number): number {
    return fluid === B.LAVA && this.dimension !== 'nether' ? 2 : 1;
  }

  private slopeFindDistance(fluid: number): number {
    return fluid === B.LAVA && this.dimension !== 'nether' ? 2 : 4;
  }

  /** Steps between fluid updates, in 20 Hz ticks (vanilla tick delays). */
  private fluidDelay(fluid: number): number {
    return fluid === B.WATER ? 5 : this.dimension === 'nether' ? 10 : 30;
  }

  /** Called every 20 Hz logic tick: runs the water/lava steps that are due. */
  tickFluids(): void {
    this.fluidClock++;
    this.stepFluid(B.WATER, 1500);
    this.stepFluid(B.LAVA, 600);
  }

  /** cells of the step under way that are still to do, per fluid */
  private fluidLeft = { water: 0, lava: 0 };
  /** One tick's part of a fluid step. A step starts on the fluid's clock and
   *  takes the cells queued by then; a big one (a flood, springs in every cave
   *  around) is spread over the ticks until the next. */
  private stepFluid(fluid: number, maxOps: number): void {
    const which = fluid === B.LAVA ? 'lava' : 'water';
    const queue = fluid === B.LAVA ? this.lavaQueue : this.waterQueue;
    const delay = this.fluidDelay(fluid);
    if (this.fluidLeft[which] <= 0 && this.fluidClock % delay === 0) this.fluidLeft[which] = Math.min(queue.length, maxOps);
    const left = Math.min(this.fluidLeft[which], queue.length);
    if (left <= 0) { this.fluidLeft[which] = 0; return; }
    const n = Math.min(left, Math.max(60, Math.ceil(left / Math.max(1, delay - (this.fluidClock % delay)))));
    this.fluidLeft[which] = left - n;
    this.tickFluid(fluid, n);
  }

  /** One water step (op budget per step; the rest carries over). */
  tickWater(maxOps = 1500): void {
    this.tickFluid(B.WATER, maxOps);
  }

  /** One lava step. */
  tickLava(maxOps = 600): void {
    this.tickFluid(B.LAVA, maxOps);
  }

  /** Are fluid updates still pending (harnesses wait on this)? */
  fluidsBusy(): boolean {
    return this.waterQueue.length > 0 || this.lavaQueue.length > 0;
  }

  private tickFluid(fluid: number, maxOps: number): void {
    const queue = fluid === B.LAVA ? this.lavaQueue : this.waterQueue;
    const queued = fluid === B.LAVA ? this.lavaQueued : this.waterQueued;
    // walk a snapshot of the queue by index (Array.shift is O(n) per pop);
    // cells scheduled meanwhile append behind it and wait for the next step,
    // so a flood advances one block per step like vanilla's scheduled ticks
    const n = Math.min(queue.length, maxOps);
    this.flowing = true;
    this.unhurried(() => {
      for (let i = 0; i < n; i++) {
        const key = queue[i];
        queued.delete(key);
        const c1 = key.indexOf(','), c2 = key.indexOf(',', c1 + 1);
        this.updateFluidCell(fluid, +key.slice(0, c1), +key.slice(c1 + 1, c2), +key.slice(c2 + 1));
      }
    });
    this.flowing = false;
    queue.splice(0, n);
  }

  /** Forget pending updates (dimension switch: the keys belong to the old one). */
  private clearFluidQueues(): void {
    this.waterQueue.length = 0; this.waterQueued.clear();
    this.lavaQueue.length = 0; this.lavaQueued.clear();
    this.fluidLeft.water = this.fluidLeft.lava = 0;
  }

  private levelsFor(fluid: number): Map<string, number> {
    return fluid === B.LAVA ? this.lavaLevels : this.waterLevels;
  }

  /** Vanilla amount: 8 for a source or a falling cell, 8 - level when
   *  flowing, 0 when the fluid isn't there. */
  private fluidAmount(fluid: number, x: number, y: number, z: number): number {
    if (this.fluidAt(x, y, z) !== fluid) return 0;
    const l = this.levelsFor(fluid).get(`${x},${y},${z}`);
    return l === undefined || l >= World.FALLING ? 8 : 8 - l;
  }

  private isFluidSource(fluid: number, x: number, y: number, z: number): boolean {
    return this.fluidAt(x, y, z) === fluid && !this.levelsFor(fluid).has(`${x},${y},${z}`);
  }

  /** Can fluid flow into a cell holding `id` (air or a block it washes away)? */
  private canHoldFluid(id: number): boolean {
    return id === B.AIR || FLUID_WASHABLE.has(id);
  }

  /**
   * Vanilla getNewLiquid: what this cell's fluid should be from its
   * neighbours. -1 = none, 0 = source (2+ water sources beside it over a
   * solid block or a source: infinite water), 8 = falling, else 1..7.
   */
  private newLiquid(fluid: number, x: number, y: number, z: number): number {
    let maxAmt = 0, sources = 0;
    for (const [dx, dz] of World.DIRS) {
      const a = this.fluidAmount(fluid, x + dx, y, z + dz);
      if (a === 0) continue;
      if (this.isFluidSource(fluid, x + dx, y, z + dz)) sources++;
      if (a > maxAmt) maxAmt = a;
    }
    const up = this.side(y);
    if (fluid === B.WATER && sources >= 2) {
      const below = this.fluidAt(x, y - up, z);
      if (isSolid(below) || this.isFluidSource(B.WATER, x, y - up, z)) return 0;
    }
    if (this.fluidAt(x, y + up, z) === fluid && this.side(y + up) === up) return World.FALLING;
    const k = maxAmt - this.dropOff(fluid);
    return k <= 0 ? -1 : 8 - k;
  }

  /** One scheduled fluid tick at a cell (vanilla FlowingFluid.tick). */
  private updateFluidCell(fluid: number, x: number, y: number, z: number): void {
    if (this.fluidAt(x, y, z) !== fluid) return;
    if (fluid === B.LAVA && this.hardenLava(x, y, z)) return;
    const key = `${x},${y},${z}`;
    const levels = this.levelsFor(fluid);
    let level = levels.get(key) ?? 0;
    if (level !== 0) {
      const nl = this.newLiquid(fluid, x, y, z);
      if (nl < 0) { this.setBlock(x, y, z, B.AIR); return; } // dries up; setBlock wakes the neighbours
      if (nl !== level) {
        if (nl === 0) levels.delete(key); else levels.set(key, nl);
        this.fluidLevelChanged(x, y, z);
        level = nl;
      }
    }
    this.spreadFluid(fluid, x, y, z, level);
  }

  /** A fluid cell's level changed in place: remesh it and wake its neighbours. */
  private fluidLevelChanged(x: number, y: number, z: number): void {
    const cx = Math.floor(x / CX), cz = Math.floor(z / CZ);
    const lx = x - cx * CX, lz = z - cz * CZ;
    this.softNear(y);
    this.markDirty(cx, cz);
    // the surface corners average the neighbouring columns
    if (lx === 0) this.markDirty(cx - 1, cz);
    if (lx === 15) this.markDirty(cx + 1, cz);
    if (lz === 0) this.markDirty(cx, cz - 1);
    if (lz === 15) this.markDirty(cx, cz + 1);
    const id = this.fluidAt(x, y, z);
    this.onBlockChanged(x, y, z, id, id); // multiplayer: the cell's new level goes out
    this.fluidNeighbourChanged(x, y, z);
  }

  /** Vanilla spread: down if it can, else (sources, or anything not resting
   *  on more of itself) sideways toward the nearest drop. */
  private spreadFluid(fluid: number, x: number, y: number, z: number, level: number): void {
    const dn = y - this.side(y);
    if (dn >= CY) return; // (off the top of the world)
    const below = this.fluidAt(x, dn, z);
    if (this.canHoldFluid(below) || (fluid === B.LAVA && below === B.WATER)) {
      this.spreadTo(fluid, x, dn, z, World.FALLING, true);
      // a source with 3+ source neighbours also feeds its sides (lake edges)
      if (this.sourceNeighbours(fluid, x, y, z) >= 3) this.spreadToSides(fluid, x, y, z, level);
    } else if (level === 0 || below !== fluid) {
      this.spreadToSides(fluid, x, y, z, level);
    }
  }

  private sourceNeighbours(fluid: number, x: number, y: number, z: number): number {
    let n = 0;
    for (const [dx, dz] of World.DIRS) if (this.isFluidSource(fluid, x + dx, y, z + dz)) n++;
    return n;
  }

  private spreadToSides(fluid: number, x: number, y: number, z: number, level: number): void {
    const amt = level === 0 || level >= World.FALLING ? 8 : 8 - level;
    const k = level >= World.FALLING ? 7 : amt - this.dropOff(fluid);
    if (k <= 0) return;
    // candidates: every side the fluid can pass into (not a source of its
    // own); keep only those with the shortest path to a drop
    let best = 1000;
    let dirs = 0; // bitmask over DIRS
    for (let d = 0; d < 4; d++) {
      const [dx, dz] = World.DIRS[d];
      const nx = x + dx, nz = z + dz;
      if (!this.canPassThrough(fluid, nx, y, nz)) continue;
      const dist = this.isHole(fluid, nx, y - this.side(y), nz) ? 0 : this.slopeDistance(fluid, nx, y, nz, 1, -dx, -dz);
      if (dist < best) { best = dist; dirs = 0; }
      if (dist <= best) dirs |= 1 << d;
    }
    for (let d = 0; d < 4; d++) {
      if (!(dirs & (1 << d))) continue;
      const nx = x + World.DIRS[d][0], nz = z + World.DIRS[d][1];
      const id = this.fluidAt(nx, y, nz);
      if (id === fluid || !this.canHoldFluid(id)) continue; // existing fluid re-derives itself
      if (this.fluidWall?.(x, z, nx, nz)) continue;
      const nl = this.newLiquid(fluid, nx, y, nz);
      if (nl >= 0) this.spreadTo(fluid, nx, y, nz, nl, false);
    }
  }

  /** Can the fluid pass into this cell at all (free, or flowing — not a
   *  source — of the same fluid)? */
  private canPassThrough(fluid: number, x: number, y: number, z: number): boolean {
    const id = this.fluidAt(x, y, z);
    if (id === fluid) return this.levelsFor(fluid).has(`${x},${y},${z}`);
    return this.canHoldFluid(id);
  }

  /** Would fluid standing above this cell fall into it? */
  private isHole(fluid: number, x: number, y: number, z: number): boolean {
    const id = this.fluidAt(x, y, z);
    return id === fluid || this.canHoldFluid(id);
  }

  /** Vanilla getSlopeDistance: steps to the nearest drop, searching up to the
   *  fluid's slope-find distance (1000 = none in range). */
  private slopeDistance(fluid: number, x: number, y: number, z: number, depth: number, backX: number, backZ: number): number {
    let best = 1000;
    for (const [dx, dz] of World.DIRS) {
      if (dx === backX && dz === backZ) continue;
      const nx = x + dx, nz = z + dz;
      if (!this.canPassThrough(fluid, nx, y, nz)) continue;
      if (this.isHole(fluid, nx, y - this.side(y), nz)) return depth;
      if (depth < this.slopeFindDistance(fluid)) {
        const d = this.slopeDistance(fluid, nx, y, nz, depth + 1, -dx, -dz);
        if (d < best) best = d;
      }
    }
    return best;
  }

  /** Put fluid into a free cell (washing away what's there). Lava pouring
   *  down onto water turns it to stone. */
  private spreadTo(fluid: number, x: number, y: number, z: number, level: number, down: boolean): void {
    const id = this.fluidAt(x, y, z);
    if (fluid === B.LAVA && id === B.WATER) {
      if (down && this.setBlock(x, y, z, B.STONE)) this.onFluidFizz(x, y, z);
      return;
    }
    if (!this.canHoldFluid(id)) return;
    if (id !== B.AIR) this.onFluidWash(x, y, z, id, fluid);
    const levels = this.levelsFor(fluid);
    const key = `${x},${y},${z}`;
    if (level === 0) levels.delete(key); else levels.set(key, level);
    if (!this.setBlock(x, y, z, fluid)) levels.delete(key);
  }

  /** Vanilla FlowingFluid.getFlow: the direction the surface runs at this
   *  fluid cell (unit-ish xz, plus a downward pull in a falling column
   *  pressed against a wall). Zero for still water. */
  fluidFlow(fluid: number, x: number, y: number, z: number, out: { x: number; y: number; z: number }): void {
    out.x = 0; out.y = 0; out.z = 0;
    if (this.fluidAt(x, y, z) !== fluid) return;
    const own = this.fluidHeight(fluid, x, y, z);
    for (const [dx, dz] of World.DIRS) {
      const nx = x + dx, nz = z + dz;
      const nid = this.fluidAt(nx, y, nz);
      let diff = 0;
      if (nid === fluid) diff = own - this.fluidHeight(fluid, nx, y, nz);
      else if (nid === B.AIR || FLUID_WASHABLE.has(nid)) {
        // open neighbour: water runs toward it if it pours off a ledge there
        const dn = y - this.side(y);
        if (this.fluidAt(nx, dn, nz) === fluid) diff = own - (this.fluidHeight(fluid, nx, dn, nz) - 8 / 9);
      }
      out.x += dx * diff; out.z += dz * diff;
    }
    const lvl = this.levelsFor(fluid).get(`${x},${y},${z}`);
    if (lvl !== undefined && lvl >= World.FALLING) {
      for (const [dx, dz] of World.DIRS) {
        if (isSolid(this.fluidAt(x + dx, y, z + dz)) || isSolid(this.fluidAt(x + dx, y + this.side(y), z + dz))) { out.y = -6; break; }
      }
    }
    const len = Math.hypot(out.x, out.y, out.z);
    if (len > 1e-6) { out.x /= len; out.y /= len; out.z /= len; }
  }

  /** Surface height of a fluid cell (vanilla getOwnHeight: amount / 9). */
  private fluidHeight(fluid: number, x: number, y: number, z: number): number {
    return this.fluidAmount(fluid, x, y, z) / 9;
  }

  /** set while the fluids step */
  private flowing = false;
  /** set while the world changes by itself */
  private softEdits = false;
  /** ... the sections the edit under way touches (bits) */
  private softAt = 0;

  /** Changes nobody is waiting for (fluids stepping, grass creeping, ice
   *  forming): their chunks can wait a moment for a remesh, see MeshPipeline. */
  unhurried(fn: () => void): void {
    const was = this.softEdits;
    this.softEdits = true;
    try { fn(); } finally { this.softEdits = was; }
  }
  private softNear(y: number): void {
    this.softAt = (1 << (y >> 4)) | (1 << (Math.max(0, y - 1) >> 4)) | (1 << (Math.min(CY - 1, y + 1) >> 4));
  }

  markDirty(cx: number, cz: number): void {
    const c = this.getChunk(cx, cz);
    if (!c || !c.ready) return;
    if (!c.dirty) { c.dirty = true; c.dirtyAt = this.clock; }
    if (this.softEdits) c.trickled |= this.softAt; else c.urgent = true;
    this.dirtySet.add(c.key);
  }

  /** A chunk is meshable when all 8 neighbours are generated: the mesher
   *  reads the whole 3x3 block (AO at the corners, sky/torch light spilling
   *  diagonally), so meshing earlier would bake wrong corners and need a
   *  remesh when the diagonal arrives. */
  neighborsReady(cx: number, cz: number): boolean {
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dz === 0) continue;
        const c = this.getChunk(cx + dx, cz + dz);
        if (!c || !c.ready) return false;
      }
    }
    return true;
  }

  // --- streaming ---------------------------------------------------------------

  /** unit view heading on the ground: what you look at comes in first */
  lookX = 0;
  lookZ = -1;
  private sortLookX = 0;
  private sortLookZ = 0;
  /** ms clock, set once per update (stamps how long a remesh has waited) */
  private clock = 0;
  private lastR = -1;
  private rescan = true;
  /** finished chunks from the workers, waiting for a frame with room */
  private arrived: GenResult[] = [];

  /** Chunks still to be made or put in. */
  get streaming(): number { return this.genQueue.length + this.genInFlight.size + this.arrived.length; }

  /** How soon a chunk should come in: nearer first, and what is in view well
   *  before what is behind. */
  streamOrder(dx: number, dz: number): number {
    const d = dx * dx + dz * dz;
    if (d <= 2) return d; // the ground under you, whichever way you look
    const front = (dx * this.lookX + dz * this.lookZ) / Math.sqrt(d); // -1..1
    return front > 0.6 ? d * 0.45 : front > 0 ? d * 0.8 : d * 1.25;
  }

  /** Stream chunks around the player; generate up to a small time budget. */
  update(px: number, pz: number, budgetMs: number): void {
    const t0 = this.clock = performance.now();
    const pcx = Math.floor(px / CX), pcz = Math.floor(pz / CZ);
    const R = this.viewDist + 1;
    // the ring only changes when you cross into another chunk
    const moved = this.rescan || pcx !== this.lastPcx || pcz !== this.lastPcz || R !== this.lastR;
    this.lastPcx = pcx; this.lastPcz = pcz; this.lastR = R;
    if (moved) {
      this.rescan = false;
      this.unloadFar(pcx, pcz);
      for (let dz = -R; dz <= R; dz++) {
        for (let dx = -R; dx <= R; dx++) {
          if (dx * dx + dz * dz > R * R + 1) continue;
          const cx = pcx + dx, cz = pcz + dz;
          if (this.getChunk(cx, cz)) continue;
          const key = chunkKey(cx, cz);
          if (this.queued.has(key)) continue;
          this.queued.add(key);
          this.genQueue.push({ cx, cz, d: 0 });
        }
      }
    }
    // chunks the workers finished (at least one a frame, so none can wait forever)
    let n = 0;
    while (n < this.arrived.length && (n === 0 || performance.now() - t0 < budgetMs * 0.6)) this.installResult(this.arrived[n++]);
    if (n > 0) this.arrived.splice(0, n);

    if (this.genQueue.length) {
      if (moved || this.lookX * this.sortLookX + this.lookZ * this.sortLookZ < 0.8) {
        // re-prioritise from here (entries go stale as you move and turn)
        this.sortLookX = this.lookX; this.sortLookZ = this.lookZ;
        for (const j of this.genQueue) j.d = this.streamOrder(j.cx - pcx, j.cz - pcz);
        this.genQueue.sort((a, b) => b.d - a.d); // the next one last: popping is cheap
      }
      const pool = this.ensureGenWorkers();
      const maxInFlight = pool ? pool.length * 2 : 0;
      while (this.genQueue.length && performance.now() - t0 < budgetMs) {
        if (pool && this.genInFlight.size >= maxInFlight) break;
        const { cx, cz } = this.genQueue.pop()!;
        const key = chunkKey(cx, cz);
        const dx = cx - pcx, dz = cz - pcz;
        if (dx * dx + dz * dz > R * R + 1 || this.getChunk(cx, cz)) { this.queued.delete(key); continue; } // player moved away
        if (this.takeSpare(cx, cz)) { this.queued.delete(key); continue; }
        if (pool && !this.savedChunks.has(key)) {
          // off-thread: stays in `queued` until the result is installed
          this.genInFlight.set(key, this.postGen(pool, cx, cz, this.dimension, false));
          continue;
        }
        this.queued.delete(key);
        this.makeChunk(cx, cz, key);
      }
    }
    if (this.spareWant.length) this.pumpSpares();
  }

  /** Drop the chunks well outside the view (edited ones keep a snapshot). */
  private unloadFar(pcx: number, pcz: number): void {
    const U = this.viewDist + 3;
    for (const c of this.chunks.values()) {
      const dx = c.cx - pcx, dz = c.cz - pcz;
      if (dx * dx + dz * dz <= U * U) continue;
      this.stash(c);
      this.forgetFlow(c);
      this.forgetRedstoneInChunk(c.cx, c.cz);
      this.dropChunk(c);
      this.dirtySet.delete(c.key);
      this.onChunkRemoved(c.key);
    }
  }

  /** Register a freshly generated/loaded chunk. Its neighbours need no
   *  remesh: a chunk only meshes once all 8 neighbours exist (see
   *  neighborsReady), so none of them was meshed without this one — they are
   *  either still waiting in dirtySet or were meshed while an identical copy
   *  of it was loaded. */
  private installChunk(chunk: Chunk, springs: number[] = [], red?: ArrayLike<number>): void {
    this.putChunk(chunk);
    chunk.dirty = true;
    chunk.dirtyAt = this.clock;
    this.dirtySet.add(chunk.key);
    this.scanRedstoneInChunk(chunk, red);
    this.wakeFluids(chunk, springs);
    this.onChunkInstalled(chunk.cx, chunk.cz);
  }

  /** A chunk just came in: start its generated springs, and wake the flowing
   *  fluid along every seam it shares with a loaded neighbour (a waterfall that
   *  reached an unloaded chunk stopped at the border; now it can go on). */
  private wakeFluids(chunk: Chunk, springs: number[]): void {
    for (let i = 0; i < springs.length; i += 4) {
      this.scheduleFluid(springs[i + 3] ? B.LAVA : B.WATER, springs[i], springs[i + 1], springs[i + 2]);
    }
    const flowsIn = (c: Chunk): boolean => c.modified || this.waterLevels.hasChunk(c.cx, c.cz) || this.lavaLevels.hasChunk(c.cx, c.cz);
    const here = flowsIn(chunk);
    for (const [dx, dz] of World.DIRS) {
      const nb = this.getChunk(chunk.cx + dx, chunk.cz + dz);
      if (!nb || !nb.ready) continue;
      const there = flowsIn(nb);
      // the seam's two columns: this chunk's edge and the neighbour's edge
      if (here) this.wakeEdge(chunk, dx, dz);
      if (there) this.wakeEdge(nb, -dx, -dz);
    }
  }

  /** Wake the flowing fluid in the edge columns of `c` that face (dx, dz), and
   *  a source there (someone's bucket) with room to run across the seam. */
  private wakeEdge(c: Chunk, dx: number, dz: number): void {
    for (let k = 0; k < 16; k++) {
      const lx = dx > 0 ? 15 : dx < 0 ? 0 : k, lz = dz > 0 ? 15 : dz < 0 ? 0 : k;
      const base = lx | (lz << 4);
      for (let y = 1; y < CY; y++) {
        const id = c.data[base | (y << 8)];
        if (id !== B.WATER && id !== B.LAVA) continue;
        const wx = c.cx * CX + lx, wz = c.cz * CZ + lz;
        if (this.levelsFor(id).has(`${wx},${y},${wz}`) || (c.modified && this.getBlock(wx + dx, y, wz + dz) === B.AIR)) this.scheduleFluid(id, wx, y, wz);
      }
    }
  }

  /** Lazily start the generation workers (null when Workers are unavailable). */
  private ensureGenWorkers(): Worker[] | null {
    if (this.genWorkersTried) return this.genWorkers;
    this.genWorkersTried = true;
    if (typeof Worker === 'undefined' || typeof window === 'undefined') return null;
    try {
      const n = (navigator.hardwareConcurrency ?? 2) >= 6 ? 2 : 1;
      const pool: Worker[] = [];
      for (let i = 0; i < n; i++) {
        const w = new Worker(new URL('./gen-worker.ts', import.meta.url), { type: 'module' });
        w.postMessage({ type: 'init', seed: this.seed, genV: this.generator.genV });
        if (this.generator.echo) w.postMessage({ type: 'echo', plan: this.generator.echo });
        if (this.generator.nether instanceof LandGen && this.generator.nether.ill) w.postMessage(this.woodNote(this.generator.nether));
        w.onmessage = (e: MessageEvent) => { if (e.data?.type === 'done') this.onGenDone(e.data.res as GenResult); };
        w.onerror = () => this.dropGenWorkers();
        pool.push(w);
      }
      this.genWorkers = pool;
    } catch {
      this.genWorkers = null;
    }
    return this.genWorkers;
  }

  private postGen(pool: Worker[], cx: number, cz: number, dim: Dimension, spare: boolean): number {
    const id = ++this.genJobId;
    if (!spare) {
      // already on its way as a spare: that result will do
      const s = this.spareFlight.get(`${dim}|${chunkKey(cx, cz)}`);
      if (s !== undefined) { this.spareFlight.delete(`${dim}|${chunkKey(cx, cz)}`); return s; }
    }
    pool[this.genRR++ % pool.length].postMessage({ type: 'job', job: { id, cx, cz, dim, rift: this.generator.rift } });
    return id;
  }

  /** Worker failure: fall back to synchronous generation and requeue the
   *  in-flight chunks. */
  private dropGenWorkers(): void {
    if (this.genWorkers) for (const w of this.genWorkers) w.terminate();
    this.genWorkers = null;
    for (const key of this.genInFlight.keys()) this.queued.delete(key);
    this.genInFlight.clear();
    this.spareFlight.clear(); this.spareWant.length = 0;
    this.rescan = true;
  }

  /** A worker finished a chunk: keep it until update() has room for it. */
  private onGenDone(res: GenResult): void {
    const key = chunkKey(res.cx, res.cz);
    const sk = `${res.dim}|${key}`;
    if (this.spareFlight.get(sk) === res.id) {
      this.spareFlight.delete(sk);
      this.spares.set(sk, res);
      return;
    }
    if (this.genInFlight.get(key) !== res.id) return; // stale (dimension switch)
    this.genInFlight.delete(key);
    this.genMs = this.genMs * 0.9 + res.ms * 0.1;
    this.arrived.push(res);
  }

  private installResult(res: GenResult): Chunk | null {
    const key = chunkKey(res.cx, res.cz);
    if (res.dim !== this.dimension) return null;
    this.queued.delete(key);
    if (this.getChunk(res.cx, res.cz)) return null; // ensureChunk won the race
    const dx = res.cx - this.lastPcx, dz = res.cz - this.lastPcz;
    const R = this.viewDist + 1;
    if (dx * dx + dz * dz > R * R + 1) { this.rescan = true; return null; }
    return this.installGenerated(res);
  }

  private installGenerated(res: GenResult): Chunk {
    const chunk = new Chunk(res.cx, res.cz, res.data);
    chunk.heightmap = res.heightmap;
    chunk.lid = lidsOf(this.generator, res.cx, res.cz);
    for (const t of res.torches) chunk.torches.add(t);
    for (const t of res.glowers) chunk.glowers.add(t);
    chunk.tint = res.tint;
    chunk.ready = true;
    // the worker generator's door/torch/bed states + new village spots
    for (const [k, v] of res.doors) if (!this.doorStates.has(k)) this.doorStates.set(k, v);
    for (const [k, v] of res.torchFacings) if (!this.torchFacings.has(k)) this.torchFacings.set(k, v);
    for (const [k, v] of res.beds) if (!this.bedFacings.has(k)) this.bedFacings.set(k, v);
    const vs = this.generator.villageSpawns;
    for (const s of res.spawns) {
      if (!vs.some((o) => o.x === s.x && o.y === s.y && o.z === s.z)) vs.push(s);
    }
    this.installChunk(chunk, res.springs ?? [], res.red);
    return chunk;
  }

  // --- chunks made ahead of a jump -----------------------------------------------
  // A portal, a respawn or a /tp lands you somewhere the world hasn't been
  // built yet. The workers can make those chunks beforehand (also in the other
  // dimension); they wait here until the jump and then go in at once.

  private spares = new Map<string, GenResult>();
  private spareFlight = new Map<string, number>();
  private spareWant: { cx: number; cz: number; dim: Dimension }[] = [];

  /** Start making the chunks within `r` of a spot (nearest first). */
  prepare(dim: Dimension, x: number, z: number, r: number): void {
    if (!this.ensureGenWorkers()) return; // no workers: ensureChunk makes them on arrival
    const cx = Math.floor(x / CX), cz = Math.floor(z / CZ);
    const want: { cx: number; cz: number; dim: Dimension; d: number }[] = [];
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dz * dz <= r * r + 1 && !this.prepared(dim, cx + dx, cz + dz)) want.push({ cx: cx + dx, cz: cz + dz, dim, d: dx * dx + dz * dz });
      }
    }
    want.sort((a, b) => a.d - b.d);
    this.spareWant = want;
    this.pumpSpares();
  }

  private prepared(dim: Dimension, cx: number, cz: number): boolean {
    const key = chunkKey(cx, cz);
    return this.spares.has(`${dim}|${key}`) || (dim === this.dimension && !!this.getChunk(cx, cz)) || this.dimData[dim].savedChunks.has(key);
  }

  /** Are the chunks within `r` of a spot there (or quick to put in)? */
  isPrepared(dim: Dimension, x: number, z: number, r: number): boolean {
    if (!this.genWorkers) return true;
    const cx = Math.floor(x / CX), cz = Math.floor(z / CZ);
    for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) if (!this.prepared(dim, cx + dx, cz + dz)) return false;
    return true;
  }

  private pumpSpares(): void {
    const pool = this.genWorkers;
    if (!pool) { this.spareWant.length = 0; return; }
    while (this.spareWant.length && this.spareFlight.size < pool.length * 2) {
      const { cx, cz, dim } = this.spareWant.shift()!;
      const sk = `${dim}|${chunkKey(cx, cz)}`;
      if (this.spareFlight.has(sk) || this.prepared(dim, cx, cz)) continue;
      this.spareFlight.set(sk, this.postGen(pool, cx, cz, dim, true));
    }
  }

  /** What beaten rifts add to the land changed (src/echoes): the workers hear of
   *  it, and what they were still making is made anew. */
  setEcho(plan: EchoPlan | null): void {
    this.generator.echo = plan;
    if (this.genWorkers) for (const w of this.genWorkers) w.postMessage({ type: 'echo', plan });
    this.dropSpares();
    for (const key of this.genInFlight.keys()) this.queued.delete(key);
    for (const r of this.arrived) this.queued.delete(chunkKey(r.cx, r.cz));
    this.genInFlight.clear(); this.arrived.length = 0;
    this.rescan = true;
  }
  /** How the wood of the Nether is now (nether/wood.ts): the workers hear of it.
   *  Land that is there already is mended by the wood itself, or with `anew` made again. */
  setWood(ill: boolean, healed: readonly [string, number][], anew = false): void {
    const land = this.generator.nether;
    if (!(land instanceof LandGen)) return;
    land.ill = ill; land.healed.clear();
    for (const [k, v] of healed) land.healed.set(k, v);
    if (this.genWorkers) for (const w of this.genWorkers) w.postMessage(this.woodNote(land));
    this.dropSpares();
    if (this.dimension !== 'nether') return;
    for (const key of this.genInFlight.keys()) this.queued.delete(key);
    for (const r of this.arrived) this.queued.delete(chunkKey(r.cx, r.cz));
    this.genInFlight.clear(); this.arrived.length = 0;
    this.rescan = true;
    if (!anew) return;
    this.stashModified();
    for (const c of this.chunks.values()) { this.forgetFlow(c); this.onChunkRemoved(c.key); }
    this.chunks.clear();
    this.grid.fill(undefined); this.gridClash = false;
    this.cacheCx = NaN; this.cacheChunk = undefined;
    this.dirtySet.clear(); this.queued.clear(); this.genQueue.length = 0;
    this.clearFluidQueues();
  }
  private woodNote(land: LandGen): object { return { type: 'wood', ill: land.ill, healed: [...land.healed] }; }
  /** Draw into a chunk that is there already, without it counting as changed. */
  redraw(cx: number, cz: number, draw: (c: Chunk) => void): void {
    const c = this.getChunk(cx, cz);
    if (!c?.ready) return;
    draw(c);
    this.generator.drainStates(this);
    c.lid = lidsOf(this.generator, cx, cz);
    c.version = nextChunkVersion();
    c.computeHeightmap(); c.scanTorches();
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) this.markDirty(cx + dx, cz + dz);
  }

  /** Cells of the land that are something else for a while (echoes/midnight.ts):
   *  a save gets them as they were. */
  lent: Lent | null = null;
  /** The facings a save gets. */
  facingsToSave(dim: Dimension): Map<string, number> { return (dim === 'overworld' ? this.lent?.metas(this.dimData.overworld.bedFacings) : null) ?? this.dimData[dim].bedFacings; }

  /** Forget chunks made ahead for a jump that isn't coming. */
  dropSpares(): void { this.spares.clear(); this.spareWant.length = 0; this.spareFlight.clear(); }

  /** Put in a chunk that was made ahead, if there is one. */
  private takeSpare(cx: number, cz: number): Chunk | null {
    if (this.spares.size === 0) return null;
    const key = chunkKey(cx, cz), sk = `${this.dimension}|${key}`;
    const res = this.spares.get(sk);
    if (!res) return null;
    this.spares.delete(sk);
    if (this.savedChunks.has(key)) return null; // the saved copy is the real one
    return this.installGenerated(res);
  }

  /** A fresh copy of a chunk's per-column biome tint (256 x rgb, index
   *  lz*16+lx), cached on the chunk: tints never change, and computing them
   *  on the main thread costs noise evaluations for every column. */
  columnTints(cx: number, cz: number): Float32Array {
    const c = this.getChunk(cx, cz);
    if (c?.tint) return c.tint.slice();
    const tint = new Float32Array(256 * 3);
    const out = { r: 1, g: 1, b: 1 };
    for (let i = 0; i < 256; i++) {
      this.generator.grassTint(cx * CX + (i & 15), cz * CZ + (i >> 4), out);
      tint[i * 3] = out.r; tint[i * 3 + 1] = out.g; tint[i * 3 + 2] = out.b;
    }
    if (c) c.tint = tint.slice();
    return tint;
  }

  /** Stop background workers (world is being discarded). */
  dispose(): void {
    if (this.genWorkers) for (const w of this.genWorkers) w.terminate();
    this.genWorkers = null;
    this.genInFlight.clear();
    this.arrived.length = 0;
    this.dropSpares();
  }

  /** Snapshot all currently-modified chunks into savedChunks (for saving). */
  stashModified(): void {
    for (const c of this.chunks.values()) this.stash(c);
  }

  /** A chunk that isn't kept takes the levels of what flowed there with it. */
  private forgetFlow(c: Chunk): void {
    if (c.modified || !c.flowed) return;
    this.waterLevels.dropChunk(c.cx, c.cz);
    this.lavaLevels.dropChunk(c.cx, c.cz);
  }

  /** The fluid levels that belong in a save: those of the chunks that are kept. */
  savedLevels(dim: Dimension, fluid: 'water' | 'lava'): Record<string, number> {
    const m = this.dimData[dim][fluid === 'water' ? 'waterLevels' : 'lavaLevels'];
    const skip = new Set<string>();
    if (dim === this.dimension) {
      for (const c of this.chunks.values()) if (!c.modified && c.flowed) for (const k of m.keysIn(c.cx, c.cz)) skip.add(k);
    }
    const rec: Record<string, number> = {};
    for (const [k, v] of m) if (!skip.has(k)) rec[k] = v;
    return rec;
  }

  /** Keep a chunk's edits as a compressed snapshot, unless the one there is
   *  still right. */
  private stash(c: Chunk): boolean {
    if (!c.modified || c.stashed === c.version) return false;
    this.savedChunks.set(c.key, rleEncode(this.lent?.data(c) ?? c.data));
    c.stashed = c.version;
    return true;
  }

  /** Snapshot a few edited chunks at a time, so a save right after finds next
   *  to nothing left to do. */
  stashSome(budgetMs: number): void {
    const t0 = performance.now();
    for (const c of this.chunks.values()) {
      if (this.stash(c) && performance.now() - t0 > budgetMs) return;
    }
  }

  /** Amanatides & Woo DDA voxel traversal. Water and air are skipped. */
  raycast(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, maxDist: number): RayHit | null {
    let x = Math.floor(ox), y = Math.floor(oy), z = Math.floor(oz);
    const stepX = dx > 0 ? 1 : -1, stepY = dy > 0 ? 1 : -1, stepZ = dz > 0 ? 1 : -1;
    const tDeltaX = dx !== 0 ? Math.abs(1 / dx) : Infinity;
    const tDeltaY = dy !== 0 ? Math.abs(1 / dy) : Infinity;
    const tDeltaZ = dz !== 0 ? Math.abs(1 / dz) : Infinity;
    let tMaxX = dx !== 0 ? (dx > 0 ? (x + 1 - ox) : (ox - x)) * tDeltaX : Infinity;
    let tMaxY = dy !== 0 ? (dy > 0 ? (y + 1 - oy) : (oy - y)) * tDeltaY : Infinity;
    let tMaxZ = dz !== 0 ? (dz > 0 ? (z + 1 - oz) : (oz - z)) * tDeltaZ : Infinity;
    let nx = 0, ny = 0, nz = 0;
    let t = 0;

    for (let i = 0; i < 256; i++) {
      const id = this.getBlock(x, y, z);
      if (id !== B.AIR && id !== B.WATER && t <= maxDist) { // water plants can be aimed at
        // thin blocks are hit by their shape (aim past an open door, at a cart on a rail)
        const shape = this.doorShape(x, y, z, id) ?? this.railShape(x, y, z, id);
        if (!shape) return { x, y, z, nx, ny, nz, id, dist: t };
        // a door leaf / trapdoor only fills part of the cell: aim past it
        // through the open part (vanilla — reach through an open trapdoor)
        const hit = rayBox(ox - x, oy - y, oz - z, dx, dy, dz, shape);
        if (hit && hit.t <= maxDist) return { x, y, z, nx: hit.nx, ny: hit.ny, nz: hit.nz, id, dist: hit.t };
      }
      if (tMaxX < tMaxY && tMaxX < tMaxZ) {
        x += stepX; t = tMaxX; tMaxX += tDeltaX; nx = -stepX; ny = 0; nz = 0;
      } else if (tMaxY < tMaxZ) {
        y += stepY; t = tMaxY; tMaxY += tDeltaY; nx = 0; ny = -stepY; nz = 0;
      } else {
        z += stepZ; t = tMaxZ; tMaxZ += tDeltaZ; nx = 0; ny = 0; nz = -stepZ;
      }
      if (t > maxDist) return null;
    }
    return null;
  }

  switchDimension(dim: Dimension): void {
    if (this.dimension === dim) return;
    this.stashModified();
    for (const c of this.chunks.values()) {
      this.forgetFlow(c);
      this.onChunkRemoved(c.key);
    }
    this.chunks.clear();
    this.grid.fill(undefined); this.gridClash = false;
    this.cacheCx = NaN; this.cacheChunk = undefined;
    this.dirtySet.clear();
    this.rescan = true;
    this.genQueue.length = 0;
    this.queued.clear();
    this.genInFlight.clear(); // late worker results for the old dimension are dropped
    this.arrived.length = 0;
    this.clearFluidQueues();

    this.dimension = dim;
    this.generator.dimension = dim;
    this.savedChunks = this.dimData[dim].savedChunks;
    this.blockEntities = this.dimData[dim].blockEntities;
    this.doorStates = this.dimData[dim].doorStates;
    this.torchFacings = this.dimData[dim].torchFacings;
    this.bedFacings = this.dimData[dim].bedFacings;
    this.waterLevels = this.dimData[dim].waterLevels;
    this.lavaLevels = this.dimData[dim].lavaLevels;
    this.redstonePower = this.dimData[dim].redstonePower;
    this.redstoneStates = this.dimData[dim].redstoneStates;
    this.pistonFacings = this.dimData[dim].pistonFacings;
    this.redstoneBlocks = this.dimData[dim].redstoneBlocks;
    this.plateBlocks.clear(); // refilled as the new dimension's chunks load
    this.pollBlocks.clear();
  }

  scanRedstoneInChunk(chunk: Chunk, cells: ArrayLike<number> = redstoneCells(chunk.data)): void {
    for (let n = 0; n < cells.length; n++) {
      const i = cells[n], f = REDSTONE_LUT[chunk.data[i]];
      const key = `${chunk.cx * CX + (i & 15)},${i >> 8},${chunk.cz * CZ + ((i >> 4) & 15)}`;
      this.redstoneBlocks.add(key);
      if (f & 2) this.plateBlocks.add(key);
      if (f & 4) this.pollBlocks.add(key);
    }
  }

  forgetRedstoneInChunk(cx: number, cz: number): void {
    for (const key of this.redstoneBlocks.inChunk(cx, cz)) {
      this.redstoneBlocks.delete(key);
      this.plateBlocks.delete(key);
      this.pollBlocks.delete(key);
    }
  }

  countLoaded(): number { return this.chunks.size; }
}
