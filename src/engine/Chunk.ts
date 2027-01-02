// Chunk: 16x16x160 column of block ids packed in a flat Uint16Array,
// plus a heightmap used for the cheap skylight model.

import { B, CROSS_BLOCKS, SKY_THIN, WIDE_LIGHTS, WET_LUT } from './Blocks';

/** Blocks that don't attenuate skylight (ignored by the heightmap). */
function lightTransparent(id: number): boolean {
  return id === B.AIR || id === B.TORCH || id === B.SOUL_TORCH || id === B.REDSTONE_TORCH || id === B.REDSTONE_TORCH_OFF ||
    id === B.GLASS || SKY_THIN.has(id) || (CROSS_BLOCKS.has(id) && !WET_LUT[id]);
}

/** Full-block light emitters that feed the block-light flood-fill (alongside torches). */
export function isGlower(id: number): boolean {
  return id === B.GLOWSTONE || id === B.REDSTONE_LAMP_LIT || id === B.MAGMA || id === B.FIRE ||
    id === B.LANTERN || id === B.JACK_O_LANTERN || id === B.CAMPFIRE || id === B.SHROOMLIGHT ||
    id === B.SOUL_TORCH || id === B.SOUL_LANTERN || id === B.RESPAWN_ANCHOR || id === B.PORTAL ||
    id === B.REDSTONE_TORCH || WIDE_LIGHTS.has(id);
}

export const CX = 16;
export const CZ = 16;
export const CY = 160;
export const CHUNK_VOLUME = CX * CZ * CY; // 40960 cells (80 KB of u16 block ids)

/** Per-chunk block-id storage: u16, so block ids may run past 255 (see Blocks.ID_LIMIT). */
export type BlockData = Uint16Array<ArrayBuffer>;

export function chunkKey(cx: number, cz: number): string {
  return `${cx},${cz}`;
}

export function blockIndex(x: number, y: number, z: number): number {
  return x | (z << 4) | (y << 8);
}

let chunkSeq = 0;
/** A fresh, never-reused content version (see Chunk.version). */
export function nextChunkVersion(): number { return ++chunkSeq; }

export class Chunk {
  readonly cx: number;
  readonly cz: number;
  /** "cx,cz", as the world's maps spell it */
  readonly key: string;
  data: BlockData;
  /** bumped on every write (globally unique, so a reloaded chunk never
   *  matches an old number): the mesh worker caches block data by it */
  version = nextChunkVersion();
  /** heightmap[z*16+x] = y of first free block above the highest non-air block */
  heightmap = new Uint8Array(CX * CZ);
  /** columns under a floating island that lets daylight through: from this height
   *  up nothing counts as a roof (0 = as ever). See src/echoes/plan.ts */
  lid: Uint8Array | null = null;
  /** packed local indices of torch blocks (light sources) */
  torches = new Set<number>();
  /** packed local indices of full-block light emitters (glowstone, lit lamp) */
  glowers = new Set<number>();
  /** needs remesh */
  dirty = true;
  /** when it became dirty (ms), and whether someone is waiting to see it (an
   *  edit, not a trickle of water far below) */
  dirtyAt = 0;
  urgent = false;
  /** the 16-high sections a trickle of water or lava changed since (bits) */
  trickled = 0;
  /** has a mesh on screen (or an empty one) */
  meshed = false;
  /** the `version` the world's saved snapshot was taken at (0 = none) */
  stashed = 0;
  /** edited since generation (must be persisted) */
  modified = false;
  /** changed only by fluid finding its way (made again from the seed) */
  flowed = false;
  /** generation finished */
  ready = false;
  /** cached biome grass/foliage tint per column (256 x rgb), filled lazily */
  tint: Float32Array | null = null;

  constructor(cx: number, cz: number, data: BlockData = new Uint16Array(CHUNK_VOLUME)) {
    this.cx = cx;
    this.cz = cz;
    this.key = chunkKey(cx, cz);
    this.data = data;
  }

  get(x: number, y: number, z: number): number {
    if (y < 0) return B.BEDROCK;
    if (y >= CY) return B.AIR;
    return this.data[x | (z << 4) | (y << 8)];
  }

  set(x: number, y: number, z: number, id: number): void {
    if (y < 0 || y >= CY) return;
    const idx = x | (z << 4) | (y << 8);
    const old = this.data[idx];
    if (old === B.TORCH) this.torches.delete(idx);
    if (id === B.TORCH) this.torches.add(idx);
    if (isGlower(old)) this.glowers.delete(idx);
    if (isGlower(id)) this.glowers.add(idx);
    this.data[idx] = id;
    this.version = ++chunkSeq;
    this.updateColumnHeight(x, z);
  }

  /** Raw write during generation (no heightmap upkeep; call computeHeightmap after). */
  setRaw(x: number, y: number, z: number, id: number): void {
    if (y < 0 || y >= CY) return;
    this.data[x | (z << 4) | (y << 8)] = id;
    this.version = ++chunkSeq;
  }

  updateColumnHeight(x: number, z: number): void {
    const colBase = x | (z << 4), lid = this.lid ? this.lid[colBase] : 0;
    let y = lid ? lid - 1 : CY - 1;
    while (y >= 0 && lightTransparent(this.data[colBase | (y << 8)])) y--;
    this.heightmap[z * CX + x] = y + 1;
  }

  computeHeightmap(): void {
    for (let z = 0; z < CZ; z++) {
      for (let x = 0; x < CX; x++) this.updateColumnHeight(x, z);
    }
  }

  /** Rebuild the torch + glower indices after bulk data writes (generation / save load). */
  scanTorches(): void {
    this.torches.clear();
    this.glowers.clear();
    for (let i = 0; i < this.data.length; i++) {
      const id = this.data[i];
      if (id === B.TORCH) this.torches.add(i);
      else if (isGlower(id)) this.glowers.add(i);
    }
  }

  /** Sky exposure factor in [0.25, 1] for the cheap smooth-lighting model. */
  skyLight(x: number, y: number, z: number): number {
    const h = this.heightmap[z * CX + x];
    if (y >= h) return 1;
    const depth = h - y;
    return Math.max(0.25, 1 - 0.1 * depth);
  }
}
