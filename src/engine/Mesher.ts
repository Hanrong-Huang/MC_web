// Face-culled chunk meshing with Minecraft-style per-face shading, per-vertex
// ambient occlusion, flood-filled skylight (15 levels, spilling under overhangs
// and into cave mouths) and BFS flood-fill torch light.
// Each vertex carries a 2-channel "alight" attribute: x = sky-lit component
// (scaled by the day/night uniform in the shader), y = torch-lit component.
// The torch channel also smuggles a small per-vertex flag (+2 = sway in the
// wind, +4 = self-lit animated lava, soul share, which way the face points, a
// glow bit) that the vertex shader strips off, so the light model stays
// 2-channel without another attribute. Full cubes keep their sky light and the
// face shade x corner occlusion apart: x = 2 * round(31 * k) + sky.

import { CX, CZ, CY, isGlower } from './Chunk';
import { VARIETY, altName, placeHash } from './TileVariety';
import { BED_BOXES } from './pets/bed';
import { PET_BED } from './pets/items';
import { B, def, hasDef, ID_LIMIT, OPAQUE_LUT, OCCLUDE_LUT, CROSS_BLOCKS, CROPS, TINTED_TILES, SHAPED, SLAB_IDS, STAIR_IDS, FENCE_IDS, GATE_IDS, DOOR_IDS, DOOR_LOWERS, REDSTONE_ONLY_DOORS, TRAPDOOR_IDS, connectsTo, crossTile, SOUL_LIGHTS, emitLevel, doorFootprints, DOOR_THICK, trapdoorBox, dustShape, H4, RAIL_IDS, WET_LUT, PLANT_MODELS } from './Blocks';
import { emitPlantModel, wideParts } from './MesherPlants';
import { skyLight, beginLight, seedLight, floodLight, regionIdx, RX0, RX1, RW, SKYR, TORCHR, SOULR, TORCH_LEVEL, LAVA_LEVEL, openLava } from './MesherLight';
import { SECTIONS, sectionGraph } from './Sections';
import { N } from './nether/ids';
import { echoParts } from '../echoes/shapes';
import { RIM, UNSEEN } from '../rifts/giant/blocks';
import type { Box } from './Blocks';
import type { UVRect } from './Textures';

// Minimal structural views of world/chunk/atlas so the mesher is pure logic and
// can run either on the main thread (real World/Chunk/Atlas) or in a Web Worker
// (lightweight shims rebuilt from a serialized snapshot). No THREE here, so the
// worker bundle stays small.
interface ReadMap<T> { get(key: string): T | undefined; }
export interface MeshChunk {
  cx: number; cz: number;
  ready: boolean;
  data: Uint16Array;
  heightmap: ArrayLike<number>;
  skyLight(lx: number, y: number, lz: number): number;
  torches: Set<number>;
  glowers: Set<number>;
  /** counts up with every change, where `data` stays the same array */
  version?: number;
}
export interface MeshDoor { facing: number; hingeRight?: boolean; swing?: number; open?: boolean; top?: boolean; }
export interface MeshRedstone { active?: boolean; facing?: number; delay?: number; level?: number; sub?: boolean; }
export interface MeshWorld {
  getChunk(cx: number, cz: number): MeshChunk | undefined;
  getBlockForMesh(wx: number, wy: number, wz: number): number;
  lavaLevel(wx: number, wy: number, wz: number): number;
  waterLevel(wx: number, wy: number, wz: number): number;
  /** from this height up things fall up (World.split) */
  split?: number | null;
  doorStateAt(wx: number, wy: number, wz: number): MeshDoor | undefined;
  doorStates: ReadMap<MeshDoor>;
  torchFacings: ReadMap<number>;
  bedFacings: ReadMap<number>;
  redstoneStates: ReadMap<MeshRedstone>;
  redstonePower: ReadMap<number>;
  generator: { grassTint(wx: number, wz: number, out: { r: number; g: number; b: number }): void };
}
export interface MeshAtlas { rect(name: string): UVRect; opaque?: TileOpacity }
/** Which atlas tiles have no see-through texel (1), by grid cell. */
export interface TileOpacity { cols: number; rows: number; tiles: Uint8Array }

/** Raw geometry arrays (solid or water) — transferable to/from a worker. */
export interface GeoArrays {
  positions: Float32Array; lights: Float32Array; tints: Float32Array;
  uvs: Float32Array; indices: Uint32Array | Uint16Array;
  /** vertical extent of the vertices, for a tight culling volume */
  minY?: number; maxY?: number;
  /** index offset where each 16-high section starts (+ the end), see ChunkCuller.
   *  Solid geometry holds its opaque quads first, then those with holes, each
   *  from the top down, so there the offsets fall. */
  starts?: Uint32Array;
  /** the same for the quads with holes in them (only solid geometry has these) */
  cutStarts?: Uint32Array;
}
export interface ChunkMeshData {
  solid: GeoArrays | null; water: GeoArrays | null;
  /** how light and sight pass through each section (Sections.ts) */
  graph?: Uint8Array;
}

/** Vertex flags packed into the torch channel (see header). */
export const FLAG_SWAY = 2;
export const FLAG_LAVA = 4;
/** Soul-light share of the block light, 0..7 steps of this: the shader shifts
 *  the torch colour toward soul-fire cyan by that much. */
export const FLAG_SOUL = 8;
/** Which way the quad faces (1..6 = +x -x +y -y +z -z, 0 = thin plants and
 *  anything slanted), written by GeoBuilder.build() for every quad. */
export const FLAG_FACE = 64;
/** Put in for a facing: an upright quad that is lit like the thin plants all the
 *  same (the rows of a crop); markFaces takes it out again. */
export const FLAG_THIN = 7 * FLAG_FACE;
/** The block gives off light: its bright texels shine by themselves. */
export const FLAG_EMIT = 512;
/** Part of a sac of the Bellows Wood: it swells and sinks with the breath. */
export const FLAG_BREATH = 1024;
/** A vessel with fire in it: a beat runs up it. */
export const FLAG_BEAT = 2048;
/** Listening glass: rings run over its top. */
export const FLAG_RINGS = 4096;

// face order: +x, -x, +y, -y, +z, -z
const FACE_NORMALS = [
  [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1],
] as const;

// per-face shading: top 100%, bottom 50%, z (north/south) 80%, x (east/west) 60%.
// Only a gentle version is baked (linear light): the shader's sun, sky and
// ground bounce do the real shaping.
const FACE_SHADE = [0.78, 0.78, 1.0, 0.62, 0.88, 0.88];
// vanilla fluid surface: amount / 9 (a source sits at 8/9, the last flowing
// cell at 1/9); a cell under more of the same fluid is full
const LIQUID_SOURCE_HEIGHT = 8 / 9;

// origin + tangent axes with u x v = normal (CCW winding seen from outside)
const FACE_GEO: { o: number[]; u: number[]; v: number[] }[] = [
  { o: [1, 0, 1], u: [0, 0, -1], v: [0, 1, 0] }, // +x
  { o: [0, 0, 0], u: [0, 0, 1], v: [0, 1, 0] },  // -x
  { o: [0, 1, 1], u: [1, 0, 0], v: [0, 0, -1] }, // +y
  { o: [0, 0, 0], u: [1, 0, 0], v: [0, 0, 1] },  // -y
  { o: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0] },  // +z
  { o: [1, 0, 0], u: [-1, 0, 0], v: [0, 1, 0] }, // -z
];

const AO_SHADE = [0.46, 0.65, 0.84, 1.0];

/** Light level (0..15) -> brightness, a softened version of Minecraft's
 *  l / (3(1-l) + 1) table so light fades quickly away from torches and into
 *  shade instead of staying flat. */
const LIGHT_CURVE = new Float32Array(16);
for (let i = 0; i < 16; i++) { const l = i / 15; LIGHT_CURVE[i] = l / ((1 - l) * 2.2 + 1); }

// reusable 3x3 per-face light/occlusion sample grids (index (i+1)*3+(j+1)),
// so each face samples the front layer once instead of re-sampling per corner
const SKY9 = new Float32Array(9);
const TORCH9 = new Float32Array(9);
const SOUL9 = new Float32Array(9);
const WARM9 = new Float32Array(9);
const OCC9 = new Uint8Array(9);
const SOLID9 = new Uint8Array(9);

/** AO level (0..3) for a face corner, read from the shared 3x3 OCC9 grid. */
function aoCorner(a: number, b: number, isLiquid: boolean): number {
  if (isLiquid) return 3;
  const si = a ? 1 : -1, sj = b ? 1 : -1;
  const s1 = OCC9[(si + 1) * 3 + 1];        // along u
  const s2 = OCC9[3 + (sj + 1)];            // along v
  const sc = OCC9[(si + 1) * 3 + (sj + 1)]; // diagonal
  return s1 && s2 ? 0 : 3 - (s1 + s2 + sc);
}

/** Smooth light for one face corner: average the brightness of the non-opaque
 *  cells among the 4 touching it (MC smooth lighting — walls don't count as
 *  dark samples, AO handles the corner darkening). */
function cornerLight(grid: Float32Array, a: number, b: number): number {
  const si = a ? 1 : -1, sj = b ? 1 : -1;
  const iu = (si + 1) * 3 + 1, iv = 3 + (sj + 1), ic = (si + 1) * 3 + (sj + 1);
  let sum = grid[4], n = 1;
  if (!SOLID9[iu]) { sum += grid[iu]; n++; }
  if (!SOLID9[iv]) { sum += grid[iv]; n++; }
  if (!SOLID9[ic] && !(SOLID9[iu] && SOLID9[iv])) { sum += grid[ic]; n++; }
  return sum / n;
}

/** Set per chunk: does any soul flame light this chunk's region (SOULR valid)? */
let soulOn = false;
/** Full soul share: FLAG_SOUL eighths for light that is entirely soul fire. */
const SOUL_FULL = 7 * 8;
/** Soul share of a warm + soul light pair as 0..7 eighths: each source tints
 *  in proportion to how much light it actually delivers, so a torch beside a
 *  distant soul lantern stays warm and equal sources blend half and half. */
export function soulEighths(warm: number, soul: number): number {
  if (soul <= 0.02) return 0;
  return Math.round((soul / (warm + soul)) * 7);
}
/** Soul-fire share of the block light in local cell (x,y,z), as FLAG_SOUL
 *  eighths ready to add to a vertex's torch channel — the special emitters
 *  (torches, plants, doors, shaped blocks...) sample their own cell the way
 *  cube faces sample the cells in front of them. */
function soulFlagAt(x: number, y: number, z: number): number {
  if (!soulOn || y < 0 || y >= CY || x < RX0 || x > RX1 || z < RX0 || z > RX1) return 0;
  const ri = regionIdx(x, z, y);
  return soulEighths(LIGHT_CURVE[TORCHR[ri]], LIGHT_CURVE[SOULR[ri]]) * FLAG_SOUL;
}

// Padded block copy of the chunk + a 1-block rim (18x18 columns, y from -1 to
// CY), so the hot face/AO loop is plain array reads instead of closure calls.
const PW = 18;
const PH = CY + 2;
const PAD = new Uint16Array(PW * PW * PH);
function padIdx(x: number, y: number, z: number): number {
  return ((z + 1) * PW + (x + 1)) * PH + (y + 1);
}

/** Leaf blocks sway gently in the wind. */
const LEAF_LUT = new Uint8Array(ID_LIMIT);
for (let id = 1; id < ID_LIMIT; id++) if (hasDef(id) && def(id).name.endsWith('leaves')) LEAF_LUT[id] = 1;

function faceTile(f: NonNullable<ReturnType<typeof def>['faces']>, face: number): string {
  if (face === 2) return f.top;
  if (face === 3) return f.bottom;
  if ((face === 4 || face === 5) && f.front) return f.front;
  return f.sides;
}

// Two reusable growable typed-array pools (solid + water). Meshing is
// synchronous and single-threaded, so the builders keep their grown capacity
// between chunks (no per-chunk number[] churn, no GC spikes) and only the
// final exact-size slices are allocated (and transferred by the worker).
interface Pool { pos: Float32Array; lit: Float32Array; tint: Float32Array; uv: Float32Array; idx: Uint32Array; }
const GEO_POOLS: Pool[] = [0, 1].map(() => ({
  pos: new Float32Array(3 * 8192), lit: new Float32Array(2 * 8192), tint: new Float32Array(3 * 8192),
  uv: new Float32Array(2 * 8192), idx: new Uint32Array(12288),
}));

// buildSolid's notes per quad: is it opaque, and its new place
let QUAD_OPAQUE = new Uint8Array(4096);
let QUAD_TO = new Uint32Array(4096);
const NONE = 0xffffffff;

export class GeoBuilder {
  private p: Pool;
  vertCount = 0;
  idxCount = 0;
  private layers = new Uint32Array(CY + 1);
  private layer = 0;

  /** The cells from here on lie at height `y` (they come in order of height). */
  startLayer(y: number): void {
    while (this.layer < y) this.layers[++this.layer] = this.idxCount;
  }

  constructor(poolIdx: number) {
    this.p = GEO_POOLS[poolIdx];
  }

  private growVerts(): void {
    const p = this.p;
    const grow = <T extends Float32Array>(a: T, k: number): T => {
      const n = new Float32Array(a.length * 2) as T;
      n.set(a.subarray(0, this.vertCount * k));
      return n;
    };
    p.pos = grow(p.pos, 3); p.lit = grow(p.lit, 2); p.tint = grow(p.tint, 3); p.uv = grow(p.uv, 2);
  }

  /** Append one vertex: position, sky/torch light, rgb tint, uv. */
  v(px: number, py: number, pz: number, sky: number, torch: number,
    r: number, g: number, b: number, u: number, vv: number): void {
    const p = this.p;
    const n = this.vertCount;
    if ((n + 1) * 3 > p.pos.length) this.growVerts();
    const P = this.p;
    P.pos[n * 3] = px; P.pos[n * 3 + 1] = py; P.pos[n * 3 + 2] = pz;
    P.lit[n * 2] = sky; P.lit[n * 2 + 1] = torch;
    P.tint[n * 3] = r; P.tint[n * 3 + 1] = g; P.tint[n * 3 + 2] = b;
    P.uv[n * 2] = u; P.uv[n * 2 + 1] = vv;
    this.vertCount = n + 1;
  }

  /** Append two triangles (6 indices) over the four vertices of one quad: quads never
   *  share vertices, and each has exactly four (buildSolid counts on it). */
  tri2(a: number, b: number, c: number, d: number, e: number, f: number): void {
    const p = this.p;
    if (this.idxCount + 6 > p.idx.length) {
      const n = new Uint32Array(p.idx.length * 2);
      n.set(p.idx.subarray(0, this.idxCount));
      p.idx = n;
    }
    const i = this.idxCount, I = p.idx;
    I[i] = a; I[i + 1] = b; I[i + 2] = c; I[i + 3] = d; I[i + 4] = e; I[i + 5] = f;
    this.idxCount = i + 6;
  }

  /** Mark every vertex from `from` on as belonging to a glowing block. */
  markEmit(from: number): void {
    const L = this.p.lit;
    for (let i = from; i < this.vertCount; i++) L[i * 2 + 1] += FLAG_EMIT;
  }

  /** Mark every vertex from `from` on as part of something that breathes, or beats. */
  markBreath(from: number, flag = FLAG_BREATH): void {
    const L = this.p.lit;
    for (let i = from; i < this.vertCount; i++) L[i * 2 + 1] += flag;
  }

  /** Write each axis-aligned quad's facing into its vertices' flag bits. */
  private markFaces(): void {
    const { pos, lit, idx } = this.p;
    for (let i = 0; i < this.idxCount; i += 6) {
      const a = idx[i], b = idx[i + 1], c = idx[i + 2], d = idx[i + 4] === a || idx[i + 4] === b || idx[i + 4] === c ? idx[i + 5] : idx[i + 4];
      const had = lit[a * 2 + 1] % FLAG_EMIT;
      if (had >= FLAG_THIN) { for (const v of [a, b, c, d]) lit[v * 2 + 1] -= FLAG_THIN; continue; }
      if (had >= FLAG_FACE) continue; // (second winding of a two-sided quad)
      const ux = pos[b * 3] - pos[a * 3], uy = pos[b * 3 + 1] - pos[a * 3 + 1], uz = pos[b * 3 + 2] - pos[a * 3 + 2];
      const vx = pos[c * 3] - pos[a * 3], vy = pos[c * 3 + 1] - pos[a * 3 + 1], vz = pos[c * 3 + 2] - pos[a * 3 + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const m = 0.9 * Math.hypot(nx, ny, nz);
      const face = nx > m ? 1 : -nx > m ? 2 : ny > m ? 3 : -ny > m ? 4 : nz > m ? 5 : -nz > m ? 6 : 0;
      if (!face) continue;
      const f = face * FLAG_FACE;
      lit[a * 2 + 1] += f; lit[b * 2 + 1] += f; lit[c * 2 + 1] += f; lit[d * 2 + 1] += f;
    }
  }

  /** The solid geometry, its opaque quads apart from those with holes. */
  buildSolid(opaque?: TileOpacity): GeoArrays | null {
    if (this.vertCount === 0) return null;
    this.markFaces();
    this.startLayer(CY);
    const { pos, lit, tint, uv, idx } = this.p, n = this.vertCount, ni = this.idxCount;
    // every quad has four vertices of its own, one after the other: its tile
    // (looked up at its middle) says whether it can have holes
    const quads = n >> 2;
    if (QUAD_TO.length < quads) { QUAD_TO = new Uint32Array(quads * 2); QUAD_OPAQUE = new Uint8Array(quads * 2); }
    if (opaque) {
      const { cols, rows, tiles } = opaque, ku = cols / 2, kv = rows / 2;
      for (let q = 0, i = 0; q < quads; q++, i += 8) {
        QUAD_OPAQUE[q] = tiles[((uv[i + 1] + uv[i + 5]) * kv | 0) * cols + ((uv[i] + uv[i + 4]) * ku | 0)];
      }
    } else QUAD_OPAQUE.fill(0, 0, quads);
    let io = 0;
    for (let i = 0; i < ni; i += 6) io += QUAD_OPAQUE[idx[i] >> 2];
    io *= 6;
    // 16-bit indices whenever they fit: half the index upload for most chunks
    const indices = n <= 65535 ? new Uint16Array(ni) : new Uint32Array(ni);
    const starts = new Uint32Array(SECTIONS + 1), cutStarts = new Uint32Array(SECTIONS + 1);
    QUAD_TO.fill(NONE, 0, quads);
    starts[SECTIONS] = 0; cutStarts[SECTIONS] = io;
    // From the top down, so from above ground the surface goes before the caves
    // it hides: the opaque quads layer by layer, those with holes by section
    // (trees are mostly seen from below)
    let k = 0, next = 0;
    for (let part = 1; part >= 0; part--) {
      const step = part ? 1 : 16, at = part ? starts : cutStarts;
      for (let y = CY - step; y >= 0; y -= step) {
        for (let i = this.layers[y], end = this.layers[y + step]; i < end; i += 6) {
          const q = idx[i] >> 2;
          if (QUAD_OPAQUE[q] !== part) continue;
          if (QUAD_TO[q] === NONE) QUAD_TO[q] = next++;
          const d = (QUAD_TO[q] - q) * 4;
          for (let e = i + 6, f = i; f < e; f++) indices[k++] = idx[f] + d;
        }
        if ((y & 15) === 0) at[y >> 4] = k;
      }
    }
    const positions = new Float32Array(n * 3), lights = new Float32Array(n * 2), tints = new Float32Array(n * 3), uvs = new Float32Array(n * 2);
    let minY = Infinity, maxY = -Infinity;
    for (let q = 0; q < quads; q++) {
      const to = QUAD_TO[q];
      let f = q * 12, t = to * 12;
      for (let i = 0; i < 12; i++) { positions[t + i] = pos[f + i]; tints[t + i] = tint[f + i]; }
      for (let i = 1; i < 12; i += 3) { const y = pos[f + i]; if (y < minY) minY = y; if (y > maxY) maxY = y; }
      f = q * 8; t = to * 8;
      for (let i = 0; i < 8; i++) { lights[t + i] = lit[f + i]; uvs[t + i] = uv[f + i]; }
    }
    return { minY, maxY, starts, cutStarts, positions, lights, tints, uvs, indices };
  }

  build(): GeoArrays | null {
    if (this.vertCount === 0) return null;
    const p = this.p, n = this.vertCount;
    // 16-bit indices whenever they fit: half the index upload for most chunks
    const indices = n <= 65535 ? new Uint16Array(p.idx.subarray(0, this.idxCount)) : p.idx.slice(0, this.idxCount);
    let minY = Infinity, maxY = -Infinity;
    for (let i = 1; i < n * 3; i += 3) { const y = p.pos[i]; if (y < minY) minY = y; if (y > maxY) maxY = y; }
    this.startLayer(CY);
    return {
      minY, maxY,
      starts: Uint32Array.from({ length: SECTIONS + 1 }, (_, s) => this.layers[s * 16]),
      positions: p.pos.slice(0, n * 3),
      lights: p.lit.slice(0, n * 2),
      tints: p.tint.slice(0, n * 3),
      uvs: p.uv.slice(0, n * 2),
      indices,
    };
  }
}

// blocks that give off light (lava has its own look), per id: 1 yes, 2 no, 0 not asked yet
const GLOW_LUT = new Uint8Array(ID_LIMIT);
function glows(id: number): boolean {
  if (!GLOW_LUT[id]) GLOW_LUT[id] = id !== B.LAVA && id !== B.PORTAL && (isGlower(id) || id === B.TORCH) ? 1 : 2;
  return GLOW_LUT[id] === 1;
}

/** Crossed plants that are really stone: no swaying in the wind. */
const NO_SWAY = new Set<number>([B.STALACTITE, B.STALAGMITE, B.AMETHYST_CLUSTER, B.SEA_PICKLE]);

// Per-id block kind: 0 = air, 1 = plain cube (opaque / cutout / liquid), 2 =
// special model (torch, door, bed, plants, ...) handled by its own emitter.
const KIND = new Int8Array(ID_LIMIT).fill(-1);
function kindOf(id: number): number {
  let k = KIND[id];
  if (k < 0) {
    k = id === B.AIR ? 0
      : (id === B.TORCH || id === B.SOUL_TORCH || id === B.PORTAL || DOOR_IDS.has(id) || id === B.LADDER ||
        id === B.BED || id === B.BED_HEAD || TRAPDOOR_IDS.has(id) || id === B.PRESSURE_PLATE ||
        id === B.LEVER || id === B.WOODEN_BUTTON || id === B.STONE_BUTTON ||
        id === B.REDSTONE_TORCH || id === B.REDSTONE_TORCH_OFF || id === B.REPEATER || id === B.STONE_PRESSURE_PLATE ||
        id === B.COMPARATOR || id === B.OBSERVER || RAIL_IDS.has(id) ||
        id === B.REDSTONE_WIRE || CROSS_BLOCKS.has(id) || SHAPED.has(id)) ? 2 : 1;
    KIND[id] = k;
  }
  return k;
}

// per (block, face) atlas rect + biome-tint flag, rebuilt if the atlas changes
let rectAtlas: MeshAtlas | null = null;
const FACE_RECT: (UVRect | undefined)[] = new Array(ID_LIMIT * 6);
const FACE_TINTED = new Uint8Array(ID_LIMIT * 6);
// tiles with several versions, and how the face may be turned (TileVariety)
const FACE_ALTS: (UVRect[] | null)[] = new Array(ID_LIMIT * 6).fill(null);
const FACE_TURN = new Uint8Array(ID_LIMIT * 6);
function faceRect(atlas: MeshAtlas, id: number, face: number): UVRect {
  if (atlas !== rectAtlas) { rectAtlas = atlas; FACE_RECT.fill(undefined); }
  const k = id * 6 + face;
  let r = FACE_RECT[k];
  if (!r) {
    const tile = faceTile(def(id).faces!, face);
    r = atlas.rect(tile);
    FACE_RECT[k] = r;
    FACE_TINTED[k] = TINTED_TILES.has(tile) ? 1 : 0;
    const vary = VARIETY[tile], turn = vary ? (face === 2 || face === 3 ? vary.top : vary.side) : 0;
    FACE_TURN[k] = turn || (vary?.alts ? 16 : 0); // 16: other versions, never turned
    FACE_ALTS[k] = null;
    if (FACE_TURN[k]) { FACE_ALTS[k] = [r]; for (let n = 1; n <= vary!.alts; n++) FACE_ALTS[k]!.push(atlas.rect(altName(tile, n))); }
  }
  return r;
}

// pad-array offsets for the six face neighbours (+x, -x, +y, -y, +z, -z)
const PAD_STEP = [PH, -PH, 1, -1, PW * PH, -PW * PH];

// per-chunk column tint cache (biome grass/foliage color)
const TINT_CACHE = new Float32Array(256 * 3);
const TINT_SET = new Uint8Array(256);
const tintScratch = { r: 1, g: 1, b: 1 };
const WHITE = new Float32Array([1, 1, 1]);
/** The grass-side tile is painted for an average climate (Textures.SIDE_TINT);
 *  lean it toward this column's own tint so its lip follows the turf on top. */
const SIDE_SCRATCH = new Float32Array(3);
function grassSideTint(t: Float32Array): Float32Array {
  SIDE_SCRATCH[0] = Math.max(0.78, Math.min(1.25, t[0] / 0.98));
  SIDE_SCRATCH[1] = Math.max(0.78, Math.min(1.12, t[1]));
  SIDE_SCRATCH[2] = Math.max(0.7, Math.min(1.2, t[2] / 0.86));
  return SIDE_SCRATCH;
}

// The ground's finer points: one step of a green or snowy slope is turf all the way
// down instead of a cut bank, and turf, snow and sand run out a little way over the
// neighbour's top in a ragged lip.
let groundAtlas: MeshAtlas | null = null;
const GROUND_RECTS: Record<string, UVRect[]> = {};
function groundRect(atlas: MeshAtlas, tile: string, n: number): UVRect {
  if (atlas !== groundAtlas) { groundAtlas = atlas; for (const t of ['grass_rise', 'snow_rise', 'grass_lip', 'snow_lip', 'sand_lip']) GROUND_RECTS[t] = [atlas.rect(t), atlas.rect(altName(t, 1))]; }
  return GROUND_RECTS[tile][n & 1];
}
const LIP_RANK = new Uint8Array(ID_LIMIT);
for (const id of [B.DIRT, B.GRAVEL, B.STONE, B.ANDESITE, B.TUFF, B.CALCITE, B.LIMESTONE, B.CLAY, B.MUD]) LIP_RANK[id] = 1;
LIP_RANK[B.SAND] = 2; LIP_RANK[B.GRASS] = 3; LIP_RANK[B.SNOW_GRASS] = LIP_RANK[B.SNOW_BLOCK] = 4;
const LIP_TILE = ['', '', 'sand_lip', 'grass_lip', 'snow_lip'];
const LIP_DEEP = 0.44;
/** sky and block light of the top face just built, by corner (x + 2z) */
const TOP_SKY = new Float32Array(4), TOP_LIT = new Float32Array(4);

export function buildChunkGeometry(world: MeshWorld, chunk: MeshChunk, atlas: MeshAtlas): ChunkMeshData {
  const solid = new GeoBuilder(0);
  const water = new GeoBuilder(1);
  const bx = chunk.cx * CX, bz = chunk.cz * CZ;
  // top of the tallest non-air block: the heightmap ignores light-transparent
  // blocks (glass, torches, plants), so it can't bound the mesh on its own
  let maxY = 1;
  for (let y = CY - 1; y > 0; y--) {
    const row = y << 8;
    let any = false;
    for (let i = 0; i < 256; i++) if (chunk.data[row | i] !== B.AIR) { any = true; break; }
    if (any) { maxY = y + 1; break; }
  }
  maxY = Math.min(CY, maxY + 1);

  // cache the 3x3 chunk neighborhood for fast lookups
  const refs: (MeshChunk | undefined)[] = [];
  for (let cz = -1; cz <= 1; cz++) {
    for (let cx = -1; cx <= 1; cx++) {
      const c = world.getChunk(chunk.cx + cx, chunk.cz + cz);
      refs.push(c && c.ready ? c : undefined);
    }
  }
  const chunkAt = (rx: number, rz: number): MeshChunk | undefined =>
    refs[(rx >> 4) + 1 + ((rz >> 4) + 1) * 3];

  // --- padded block copy (chunk + 1-block rim) --------------------------------
  const padTop = Math.min(CY, maxY + 1);
  for (let z = -1; z <= 16; z++) {
    for (let x = -1; x <= 16; x++) {
      const c = chunkAt(x, z);
      const base = padIdx(x, 0, z);
      PAD[base - 1] = B.BEDROCK; // y = -1
      if (!c) { PAD.fill(B.STONE, base, base + padTop); } // unloaded frontier reads as opaque
      else {
        const col = (x & 15) | ((z & 15) << 4);
        const d = c.data;
        for (let y = 0; y < padTop; y++) { const id = d[col | (y << 8)]; PAD[base + y] = id === N.TIDE || id === N.UPFLOW || (id >= UNSEEN[0] && id <= UNSEEN[1]) ? B.AIR : id; } // (drawn by nether/SeaMesh.ts, rifts/giant/set.ts)
      }
      PAD.fill(B.AIR, base + padTop, base + CY + 1);
    }
  }
  const get = (x: number, y: number, z: number): number => {
    if (x >= -1 && x <= 16 && z >= -1 && z <= 16) {
      if (y < -1) return B.BEDROCK;
      if (y > CY) return B.AIR;
      return PAD[padIdx(x, y, z)];
    }
    if (y < 0) return B.BEDROCK;
    if (y >= CY) return B.AIR;
    return world.getBlockForMesh(bx + x, y, bz + z);
  };
  /** Like get, but a cell holding a water plant reads as the water it stands in. */
  const getF = (x: number, y: number, z: number): number => {
    const c = get(x, y, z);
    return WET_LUT[c] ? B.WATER : c;
  };
  /** 1 where liquids lie on the ground, -1 where they hang under a street overhead */
  const split = world.split ?? Infinity;
  const sideAt = (y: number): number => (y >= split ? -1 : 1);
  /** Vanilla LiquidBlockRenderer.getHeight: 1 under more of the fluid, the
   *  surface height for the fluid itself, 0 for an open cell, -1 for a solid one. */
  const liquidCellHeight = (id: number, x: number, y: number, z: number): number => {
    const c = getF(x, y, z);
    if (c !== id) return c === B.AIR || !(OPAQUE_LUT[c] || (hasDef(c) && def(c).solid)) ? 0 : -1;
    if (getF(x, y + sideAt(y), z) === id) return 1;
    const wx = bx + x, wz = bz + z;
    const level = id === B.LAVA ? world.lavaLevel(wx, y, wz) : world.waterLevel(wx, y, wz);
    if (level <= 0 || level >= 8) return LIQUID_SOURCE_HEIGHT;
    return (8 - level) / 9;
  };
  /** Vanilla calculateAverageHeight for one top corner: the cell, its two
   *  side neighbours toward the corner and (when either holds fluid) the
   *  diagonal; tall cells weigh 10x, solid ones don't count, open ones pull
   *  the corner down to the floor. */
  const liquidCornerHeight = (id: number, x: number, y: number, z: number, px: number, pz: number): number => {
    const sx = px < 0.5 ? -1 : 1;
    const sz = pz < 0.5 ? -1 : 1;
    const h1 = liquidCellHeight(id, x + sx, y, z), h2 = liquidCellHeight(id, x, y, z + sz);
    if (h1 >= 1 || h2 >= 1) return 1;
    let sum = 0, w = 0;
    const add = (h: number): void => {
      if (h >= 0.8) { sum += h * 10; w += 10; } else if (h >= 0) { sum += h; w += 1; }
    };
    if (h1 > 0 || h2 > 0) {
      const hd = liquidCellHeight(id, x + sx, y, z + sz);
      if (hd >= 1) return 1;
      add(hd);
    }
    add(liquidCellHeight(id, x, y, z)); add(h1); add(h2);
    return w > 0 ? sum / w : LIQUID_SOURCE_HEIGHT;
  };
  /** Water column depth from this cell down (cells of water, capped). */
  const waterDepth = (x: number, y: number, z: number): number => {
    let d = 0;
    const dn = -sideAt(y);
    while (d < 12 && WET_LUT[get(x, y + dn * d, z)]) d++;
    return d;
  };

  // biome tint per column, computed lazily
  TINT_SET.fill(0);
  const tintAt = (x: number, z: number): Float32Array => {
    const ci = (x & 15) | ((z & 15) << 4);
    if (!TINT_SET[ci]) {
      TINT_SET[ci] = 1;
      world.generator.grassTint(bx + x, bz + z, tintScratch);
      TINT_CACHE[ci * 3] = tintScratch.r;
      TINT_CACHE[ci * 3 + 1] = tintScratch.g;
      TINT_CACHE[ci * 3 + 2] = tintScratch.b;
    }
    return TINT_CACHE.subarray(ci * 3, ci * 3 + 3);
  };

  // sky light and block light, flooded over the region around the chunk
  skyLight(refs);

  // --- block-light flood fill (torches + glowstone/lit lamps) ----------------
  let hasLights = false;
  for (const c of refs) if (c && (c.torches.size > 0 || c.glowers.size > 0 || openLava(c.data, c.version ?? 0, B.LAVA).length > 0)) { hasLights = true; break; }
  let hasSoul = false;
  if (hasLights) {
    beginLight(TORCHR, refs);
    const seed = (c: MeshChunk, packed: number, level: number, arr = TORCHR): void =>
      seedLight(arr, c.cx * CX - bx + (packed & 15), c.cz * CZ - bz + ((packed >> 4) & 15), packed >> 8, level);
    /** soul flames: soul torches/lanterns, and fire burning on soul sand/soil */
    const soulSource = (c: MeshChunk, t: number): boolean => {
      const id = c.data[t];
      if (SOUL_LIGHTS.has(id)) return true;
      if (id !== B.FIRE || t < 256) return false;
      const below = c.data[t - 256];
      return below === B.SOUL_SAND || below === B.SOUL_SOIL;
    };
    /** per-emitter level: soul fire and portals burn dimmer, anchors by charge */
    const glowLevel = (c: MeshChunk, t: number): number => {
      const id = c.data[t];
      if (id === B.RESPAWN_ANCHOR) {
        const meta = world.bedFacings.get(`${c.cx * CX + (t & 15)},${t >> 8},${c.cz * CZ + ((t >> 4) & 15)}`) ?? 0;
        return emitLevel(id, meta);
      }
      return emitLevel(id);
    };
    for (const c of refs) {
      if (!c) continue;
      for (const t of openLava(c.data, c.version ?? 0, B.LAVA)) seed(c, t, LAVA_LEVEL);
      for (const t of c.torches) seed(c, t, TORCH_LEVEL);
      for (const t of c.glowers) {
        if (soulSource(c, t)) { hasSoul = true; continue; } // flooded separately below
        seed(c, t, glowLevel(c, t));
      }
    }
    floodLight(TORCHR);
    if (hasSoul) {
      // the soul flames get their own fill (see TORCHR)
      beginLight(SOULR, refs);
      for (const c of refs) {
        if (!c || c.glowers.size === 0) continue;
        for (const t of c.glowers) if (soulSource(c, t)) seed(c, t, c.data[t] === B.FIRE ? 10 : emitLevel(c.data[t]), SOULR);
      }
      floodLight(SOULR);
    }
  }

  soulOn = hasSoul;

  const skyAt = (x: number, y: number, z: number): number => {
    if (y >= CY) return 1;
    if (y < 0 || x < RX0 || x > RX1 || z < RX0 || z > RX1) return 0;
    return LIGHT_CURVE[SKYR[regionIdx(x, z, y)]];
  };
  const torchAt = (x: number, y: number, z: number): number => {
    if (!hasLights || y < 0 || y >= CY || x < RX0 || x > RX1 || z < RX0 || z > RX1) return 0;
    const ri = regionIdx(x, z, y);
    return LIGHT_CURVE[hasSoul ? Math.max(TORCHR[ri], SOULR[ri]) : TORCHR[ri]];
  };

  // --- geometry --------------------------------------------------------------
  let emitFrom = -1, breathFrom = -1, beatFrom = -1, ringFrom = -1; // first vertex of the glowing / breathing / beating block just drawn, if any
  for (let y = 0; y < maxY; y++) {
    solid.startLayer(y); water.startLayer(y);
    for (let z = 0; z < CZ; z++) {
      for (let x = 0; x < CX; x++) {
        const pi = padIdx(x, y, z);
        let id = PAD[pi];
        if (emitFrom >= 0) { solid.markEmit(emitFrom); emitFrom = -1; }
        if (breathFrom >= 0) { solid.markBreath(breathFrom); breathFrom = -1; }
        if (beatFrom >= 0) { solid.markBreath(beatFrom, FLAG_BEAT); beatFrom = -1; }
        if (ringFrom >= 0) { solid.markBreath(ringFrom, FLAG_RINGS); ringFrom = -1; }
        if (id === N.VEIN) beatFrom = solid.vertCount;
        if (id === N.EAR || id === N.EAR_DULL || id === N.EAR_CRACKED) ringFrom = solid.vertCount;
        if (id === B.AIR || id === RIM) continue; // (RIM: the outside of a rift's land)
        if (glows(id)) emitFrom = solid.vertCount;
        if (id === N.SAC || id === N.SAC_RIB || id === N.SAC_DRY || id === N.SOOT) breathFrom = solid.vertCount;
        const kind = kindOf(id);
        // buried opaque cube: nothing to draw (the common case, so bail early)
        if (kind === 1 && OPAQUE_LUT[id] &&
          OPAQUE_LUT[PAD[pi + 1]] && OPAQUE_LUT[PAD[pi - 1]] &&
          OPAQUE_LUT[PAD[pi + PH]] && OPAQUE_LUT[PAD[pi - PH]] &&
          OPAQUE_LUT[PAD[pi + PW * PH]] && OPAQUE_LUT[PAD[pi - PW * PH]]) continue;

        if (kind === 2) {

        if (id === B.TORCH || id === B.SOUL_TORCH || id === B.REDSTONE_TORCH || id === B.REDSTONE_TORCH_OFF) {
          const facing = world.torchFacings.get(`${bx + x},${y},${bz + z}`);
          emitTorch(solid, atlas, x, y, z, skyAt(x, y, z), torchAt(x, y, z), facing, def(id).faces!.sides);
          continue;
        }
        if (id === B.PORTAL) continue; // drawn as an animated sheet by PortalFX
        if (DOOR_IDS.has(id)) {
          const st = world.doorStateAt(bx + x, y, bz + z);
          const facing = st?.facing ?? 0;
          const hingeRight = !!st?.hingeRight;
          const swing = st?.swing ?? (st?.open ? 1 : 0);
          emitDoor(solid, atlas, id, x, y, z, facing, hingeRight, swing, skyAt(x, y, z), torchAt(x, y, z));
          continue;
        }
        if (id === B.LADDER) {
          emitLadder(solid, atlas, x, y, z, skyAt(x, y, z), torchAt(x, y, z));
          continue;
        }
        if (id === B.BED || id === B.BED_HEAD) {
          const facing = world.bedFacings.get(`${bx + x},${y},${bz + z}`) ?? 0;
          emitBed(solid, atlas, x, y, z, id === B.BED_HEAD, facing, skyAt(x, y, z), torchAt(x, y, z));
          continue;
        }
        if (TRAPDOOR_IDS.has(id)) {
          const st = world.doorStates.get(`${bx + x},${y},${bz + z}`);
          emitTrapdoor(solid, atlas, id, x, y, z, st?.facing ?? 0, !!st?.open, !!st?.top, skyAt(x, y, z), torchAt(x, y, z));
          continue;
        }
        if (id === B.PRESSURE_PLATE || id === B.STONE_PRESSURE_PLATE) {
          const state = world.redstoneStates.get(`${bx + x},${y},${bz + z}`);
          const active = !!state?.active;
          emitPressurePlate(solid, atlas, x, y, z, skyAt(x, y, z), torchAt(x, y, z), active, id === B.STONE_PRESSURE_PLATE ? 'stone' : 'planks');
          continue;
        }
        if (RAIL_IDS.has(id)) {
          const k = `${bx + x},${y},${bz + z}`;
          emitRail(solid, atlas, x, y, z, skyAt(x, y, z), torchAt(x, y, z), id, world.bedFacings.get(k) ?? 0, !!world.redstoneStates.get(k)?.active);
          continue;
        }
        if (id === B.COMPARATOR) {
          const st = world.redstoneStates.get(`${bx + x},${y},${bz + z}`);
          emitComparator(solid, atlas, x, y, z, skyAt(x, y, z), torchAt(x, y, z), st?.facing ?? 0, st?.level ?? 0, !!st?.sub);
          continue;
        }
        if (id === B.OBSERVER) {
          const st = world.redstoneStates.get(`${bx + x},${y},${bz + z}`);
          // lit like a full block from its most open side
          const l = Math.max(skyAt(x, y + 1, z), skyAt(x + 1, y, z), skyAt(x - 1, y, z), skyAt(x, y, z + 1), skyAt(x, y, z - 1));
          const t = Math.max(torchAt(x, y + 1, z), torchAt(x + 1, y, z), torchAt(x - 1, y, z), torchAt(x, y, z + 1), torchAt(x, y, z - 1));
          emitObserver(solid, atlas, x, y, z, l, t, st?.facing ?? 0, !!st?.active);
          continue;
        }
        if (id === B.REPEATER) {
          const st = world.redstoneStates.get(`${bx + x},${y},${bz + z}`);
          emitRepeater(solid, atlas, x, y, z, skyAt(x, y, z), torchAt(x, y, z), st?.facing ?? 0, st?.delay ?? 1, !!st?.active);
          continue;
        }
        if (id === B.LEVER) {
          const state = world.redstoneStates.get(`${bx + x},${y},${bz + z}`);
          const active = !!state?.active;
          const facing = state?.facing ?? 1;
          emitLever(solid, atlas, x, y, z, skyAt(x, y, z), torchAt(x, y, z), active, facing);
          continue;
        }
        if (id === B.WOODEN_BUTTON || id === B.STONE_BUTTON) {
          const state = world.redstoneStates.get(`${bx + x},${y},${bz + z}`);
          const active = !!state?.active;
          const facing = state?.facing ?? 1;
          emitButton(solid, atlas, id, x, y, z, skyAt(x, y, z), torchAt(x, y, z), active, facing);
          continue;
        }
        if (id === B.REDSTONE_WIRE) {
          const power = world.redstonePower.get(`${bx + x},${y},${bz + z}`) ?? 0;
          const shape = dustShape(get, (a, b, c) => world.redstoneStates.get(`${bx + a},${b},${bz + c}`)?.facing, x, y, z);
          emitRedstoneWire(solid, atlas, x, y, z, skyAt(x, y, z), torchAt(x, y, z), power, shape.mask, shape.up);
          continue;
        }
        if (PLANT_MODELS.has(id)) {
          emitPlantModel(solid, atlas, id, x, y, z, bx + x, bz + z, skyAt(x, y, z), torchAt(x, y, z) + soulFlagAt(x, y, z), get, tintAt(x, z));
          continue;
        }
        if (SHAPED.has(id)) {
          const wx = bx + x, wz = bz + z, key = `${wx},${y},${wz}`;
          const gate = GATE_IDS.has(id) ? world.doorStates.get(key) : undefined;
          const meta = gate ? gate.facing : world.bedFacings.get(key) ?? 0;
          let conn = 0;
          if (FENCE_IDS.has(id) || id === B.GLASS_PANE) {
            if (connectsTo(id, get(x, y, z - 1))) conn |= 1;
            if (connectsTo(id, get(x, y, z + 1))) conn |= 2;
            if (connectsTo(id, get(x - 1, y, z))) conn |= 4;
            if (connectsTo(id, get(x + 1, y, z))) conn |= 8;
          }
          emitShaped(solid, atlas, id, x, y, z, meta, conn, !!gate?.open, get, skyAt, torchAt);
          continue;
        }
        if (CROSS_BLOCKS.has(id)) {
          // neighbour-dependent variants: soul fire, weeping/twisting vines
          let tileName = crossTile(id, get(x, y - 1, z), get(x, y + 1, z));
          if (id === B.BERRY_BUSH && world.bedFacings.get(`${bx + x},${y},${bz + z}`) === 1) tileName = 'berry_bush_bare';
          const tint = TINTED_TILES.has(tileName) ? tintAt(x, z) : null;
          if (CROPS.has(id)) emitCrop(solid, atlas, tileName, x, y, z, skyAt(x, y, z), torchAt(x, y, z) + soulFlagAt(x, y, z));
          else emitCross(solid, atlas, tileName, x, y, z, skyAt(x, y, z), torchAt(x, y, z), tint, !NO_SWAY.has(id) && !tileName.includes('vines'));
          // a water plant stands in its own water: go on and draw that too
          if (!WET_LUT[id]) continue;
          id = B.WATER;
        }
        }

        const opaque = OPAQUE_LUT[id] === 1;
        const isWater = id === B.WATER;
        const isLava = id === B.LAVA;
        const isLiquid = isWater || isLava;
        const isLeaf = LEAF_LUT[id] === 1;
        // lava is opaque-looking and self-lit, so it rides the solid pass; only
        // water goes to the translucent pass
        const target = isWater ? water : solid;
        const up = isLiquid ? sideAt(y) : 1; // (-1: this liquid is drawn as in a mirror)
        const waterTopOpen = isLiquid && getF(x, y + up, z) !== id;
        // flag bits packed onto the torch channel (stripped in the shader)
        const flag = isLava ? FLAG_LAVA : isLeaf ? FLAG_SWAY : 0;
        // water carries its own vertex data (see WATER VERTEX below): surface
        // flow / fall speed in atint, depth + shoreline in uv
        let flowX = 0, flowZ = 0, fall = 0, selfDepth = 0, waterTint = 0;
        if (isWater) {
          // the column's biome tint rides along (packed 4 bits a channel) so
          // the shader can colour the water by climate, like vanilla's swamp
          // / warm / cold waters
          const tc = tintAt(x, z);
          const q = (v: number, lo: number, hi: number): number => Math.max(0, Math.min(15, Math.round((v - lo) / (hi - lo) * 15)));
          waterTint = q(tc[0], 0.6, 1.25) + 16 * q(tc[1], 0.75, 1.05) + 256 * q(tc[2], 0.3, 1.05);
        }
        if (isLiquid) {
          if (isWater) selfDepth = waterDepth(x, y, z);
          fall = getF(x, y + up, z) === id || get(x, y - up, z) === B.AIR ? 1 : 0;
          if (waterTopOpen) {
            // downhill gradient of the surface: toward lower neighbours and
            // (strongly) toward open drops
            const hs = liquidCellHeight(id, x, y, z);
            for (let d = 0; d < 4; d++) {
              const dx = d === 0 ? 1 : d === 1 ? -1 : 0, dz = d === 2 ? 1 : d === 3 ? -1 : 0;
              const nb = getF(x + dx, y, z + dz);
              let diff: number;
              if (nb === id) diff = hs - Math.max(0, liquidCellHeight(id, x + dx, y, z + dz));
              else if (nb === B.AIR) {
                const under = getF(x + dx, y - up, z + dz);
                diff = under === B.AIR || under === id ? hs * 2 : hs * 0.5;
              } else continue;
              flowX += dx * diff; flowZ += dz * diff;
            }
            const fl = Math.hypot(flowX, flowZ);
            if (fl > 1e-4) { const k = Math.min(1, fl * 16) / fl; flowX *= k; flowZ *= k; } else { flowX = 0; flowZ = 0; }
          }
        }

        for (let face = 0; face < 6; face++) {
          const n = FACE_NORMALS[face];
          let nb = PAD[pi + PAD_STEP[up < 0 && (face === 2 || face === 3) ? 5 - face : face]];

          // culling rules
          if (isLiquid) {
            if (WET_LUT[nb]) nb = B.WATER;
            if (nb === id) continue;
            if (OPAQUE_LUT[nb]) continue;
            if (nb !== B.AIR && !LEAF_LUT[nb] && nb !== B.TORCH && nb !== B.GLASS && face !== 2) continue;
          } else if (opaque) {
            if (OPAQUE_LUT[nb]) continue;
          } else {
            // cutout blocks (leaves, glass): cull against opaque and same type.
            // (Fancy leaf-to-leaf faces were tried: +37% vertices in forests
            // and heavy overdraw for little gain with these dense leaf tiles.)
            if (OPAQUE_LUT[nb] || nb === id) continue;
          }

          const geo = FACE_GEO[face];
          let rect = faceRect(atlas, id, face), turn = 0;
          const vary = FACE_TURN[id * 6 + face];
          if (vary) {
            const alts = FACE_ALTS[id * 6 + face]!, h = placeHash(bx + x, vary & 8 ? 0 : y, bz + z, face);
            rect = alts[(h & 255) % alts.length];
            turn = (h >>> 8) & vary & 7;
          }
          let rise = false;
          if ((id === B.GRASS || id === B.SNOW_GRASS) && face !== 2 && face !== 3) {
            const foot = PAD[pi + PAD_STEP[face] - 1]; // what stands in front, one lower
            if (foot === B.GRASS || foot === B.SNOW_GRASS || foot === B.SNOW_BLOCK) {
              const h = placeHash(bx + x, y, bz + z, face);
              rect = groundRect(atlas, id === B.GRASS ? 'grass_rise' : 'snow_rise', h); turn = (h >>> 8) & 1; rise = true;
            }
          }
          const shade = FACE_SHADE[face];
          const base = target.vertCount;
          const tint = FACE_TINTED[id * 6 + face] || (rise && id === B.GRASS) ? tintAt(x, z) : id === B.GRASS && face !== 3 ? grassSideTint(tintAt(x, z)) : WHITE;

          // (no two blocks of the ground are quite the same shade)
          const own = vary || rise ? 1 + ((placeHash(bx + x, vary & 8 ? 0 : y, bz + z, 11) & 255) / 255 - 0.5) * (id === B.GRASS && face === 2 ? 0.07 : 0.13) : 1;

          // Sample the 3x3 grid of cells in the layer in front of this face ONCE,
          // then each corner reads from it (the 4 corners share these samples).
          const cx0 = x + n[0], cy0 = y + n[1] * up, cz0 = z + n[2];
          const ux = geo.u[0], uy = geo.u[1], uz = geo.u[2];
          const vx = geo.v[0], vy = geo.v[1], vz = geo.v[2];
          for (let i = -1; i <= 1; i++) {
            for (let j = -1; j <= 1; j++) {
              const gx = cx0 + i * ux + j * vx;
              const gy = cy0 + (i * uy + j * vy) * up;
              const gz = cz0 + i * uz + j * vz;
              const gi = (i + 1) * 3 + (j + 1);
              const gid = PAD[padIdx(gx, gy, gz)];
              OCC9[gi] = OCCLUDE_LUT[gid];
              SOLID9[gi] = OPAQUE_LUT[gid];
              // inline skyAt/torchAt: gx/gz are always inside the light region
              if (gy >= CY) { SKY9[gi] = 1; TORCH9[gi] = 0; SOUL9[gi] = 0; WARM9[gi] = 0; }
              else if (gy < 0) { SKY9[gi] = 0; TORCH9[gi] = 0; SOUL9[gi] = 0; WARM9[gi] = 0; }
              else {
                const ri = ((gz - RX0) * RW + (gx - RX0)) * CY + gy;
                SKY9[gi] = LIGHT_CURVE[SKYR[ri]];
                if (hasSoul) {
                  const w = TORCHR[ri], sl = SOULR[ri];
                  WARM9[gi] = LIGHT_CURVE[w];
                  SOUL9[gi] = LIGHT_CURVE[sl];
                  TORCH9[gi] = LIGHT_CURVE[w > sl ? w : sl];
                } else TORCH9[gi] = hasLights ? LIGHT_CURVE[TORCHR[ri]] : 0;
              }
            }
          }

          const ao0 = aoCorner(0, 0, isLiquid), ao1 = aoCorner(1, 0, isLiquid);
          const ao2 = aoCorner(1, 1, isLiquid), ao3 = aoCorner(0, 1, isLiquid);

          for (let step = 0; step < 4; step++) {
            const corner = up > 0 ? step : 3 - step; // (a mirror turns the winding round)
            const a = corner === 1 || corner === 2 ? 1 : 0; // u coefficient
            const b = corner >= 2 ? 1 : 0;                  // v coefficient
            const px = geo.o[0] + a * ux + b * vx;
            let py = geo.o[1] + a * uy + b * vy;
            const pz = geo.o[2] + a * uz + b * vz;
            if (waterTopOpen && py === 1) py = liquidCornerHeight(id, x, y, z, px, pz);
            if (up < 0) py = 1 - py;

            const sky = cornerLight(SKY9, a, b);
            let torch = cornerLight(TORCH9, a, b);
            const aoc = corner === 0 ? ao0 : corner === 1 ? ao1 : corner === 2 ? ao2 : ao3;
            const k = shade * AO_SHADE[aoc];
            if (isLava) torch = 1 / k; // self-lit: full brightness after shading
            // sky light and its shade x occlusion stay apart (see the header)
            const skyK = 2 * Math.round(k * 31) + sky;
            if (isWater) {
              // WATER VERTEX: atint = (flow x, flow z | fall speed, face kind
              // 0 top / 1 side / 2 underside + 4 x packed biome tint),
              // uv = (depth below, shoreline)
              let wr = flowX, wg = flowZ, wu = selfDepth, wv = 0;
              const kindF = face === 2 ? 0 : face === 3 ? 2 : 1;
              if (face === 2) {
                // corner depth/shore: average the 4 columns sharing the corner;
                // solid ones count as zero depth and mark a shoreline
                let sum = 0, cnt = 0, shore = 0;
                for (let q = 0; q < 4; q++) {
                  const qx = x + px - 1 + (q & 1), qz = z + pz - 1 + (q >> 1);
                  const qid = getF(qx, y, qz);
                  if (qid === id) {
                    sum += waterDepth(qx, y, qz); cnt++;
                    if (getF(qx, y + up, qz) === id) shore = 1; // whitewater where a fall plunges in
                  } else if (qid === B.ICE || qid === B.PACKED_ICE) cnt++; // ice sits flush: no surf against it
                  else if (qid !== B.AIR) { cnt++; shore = 1; }
                }
                wu = cnt ? sum / cnt : selfDepth; wv = shore;
              } else if (kindF === 1) {
                wr = 0; wg = fall ? 1 : Math.hypot(flowX, flowZ) * 0.5;
              }
              target.v(x + px, y + py, z + pz, k * sky, k * torch, wr, wg, kindF + 4 * waterTint, wu, wv);
              continue;
            }
            // soul-fire share of this corner's block light, in eighths (0..7)
            let soul = 0;
            if (hasSoul && !isLava && torch > 0.02) soul = soulEighths(cornerLight(WARM9, a, b), cornerLight(SOUL9, a, b));
            if (isLava) {
              // LAVA VERTEX: atint = (flow x, flow z | fall speed, face kind)
              const kindF = face === 2 ? 0 : face === 3 ? 2 : 1;
              const lr = kindF === 1 ? 0 : flowX, lg = kindF === 1 ? (fall ? 1 : Math.hypot(flowX, flowZ) * 0.5) : flowZ;
              target.v(x + px, y + py, z + pz, skyK, k * torch + flag, lr, lg, kindF,
                a ? rect.u1 : rect.u0, b ? rect.v0 : rect.v1);
              continue;
            }
            if (face === 2) { TOP_SKY[px + pz * 2] = skyK; TOP_LIT[px + pz * 2] = k * torch + flag + soul * FLAG_SOUL; }
            target.v(x + px, y + py, z + pz, skyK, k * torch + flag + soul * FLAG_SOUL,
              tint[0] * own, tint[1] * own, tint[2] * own,
              (turn & 4 ? b : a) ^ (turn & 1) ? rect.u1 : rect.u0,
              (turn & 4 ? a : b) ^ ((turn >> 1) & 1) ? rect.v0 : rect.v1); // b=1 is the face top -> image top (flipY=false)
          }

          // flip the quad diagonal when AO is anisotropic
          if (ao0 + ao2 >= ao1 + ao3) target.tri2(base, base + 1, base + 2, base, base + 2, base + 3);
          else target.tri2(base + 1, base + 2, base + 3, base + 1, base + 3, base);

          // a lit room shows in its windows from outside
          if (id === B.GLASS && n[1] === 0 && torchAt(x - n[0], y, z - n[2]) > 0.3 && skyAt(x - n[0], y, z - n[2]) < skyAt(x + n[0], y, z + n[2]) - 0.03) {
            const r = atlas.rect('window_glow'), b0 = target.vertCount, lit = torchAt(x - n[0], y, z - n[2]);
            for (let q = 0; q < 4; q++) {
              const a = q === 1 || q === 2 ? 1 : 0, b = q >> 1;
              target.v(x + geo.o[0] + a * ux + b * vx - n[0] * 0.06, y + geo.o[1] + a * uy + b * vy, z + geo.o[2] + a * uz + b * vz - n[2] * 0.06, 2 * 31 + skyAt(x + n[0], y, z + n[2]), lit + flag + FLAG_EMIT, 1, 1, 1, a ? r.u1 : r.u0, b ? r.v0 : r.v1);
            }
            target.tri2(b0, b0 + 1, b0 + 2, b0, b0 + 2, b0 + 3);
          }

          const rank = face === 2 ? LIP_RANK[id] : 0;
          if (rank) for (let d = 0; d < 4; d++) {
            const dx = d === 0 ? 1 : d === 1 ? -1 : 0, dz = d === 2 ? 1 : d === 3 ? -1 : 0, step = d < 2 ? PAD_STEP[d] : PAD_STEP[d + 2];
            const over = LIP_RANK[PAD[pi + step]];
            if (over <= rank || over < 2 || OPAQUE_LUT[PAD[pi + step + 1]]) continue;
            const inside = x + dx >= 0 && x + dx < CX && z + dz >= 0 && z + dz < CZ;
            const t = over === 3 ? tintAt(inside ? x + dx : x, inside ? z + dz : z) : WHITE;
            const h = placeHash(bx + x, y, bz + z, d + 7), r = groundRect(atlas, LIP_TILE[over], h), flip = (h >>> 9) & 1;
            // the edge shared with that neighbour, then the same edge a little way in
            const ex = dx > 0 ? 1 : 0, ez = dz > 0 ? 1 : 0, b0 = target.vertCount, vIn = r.v0 + (r.v1 - r.v0) * LIP_DEEP;
            for (let q = 0; q < 4; q++) {
              const along = q === 1 || q === 2 ? 1 : 0, far = q >= 2 ? 1 : 0;
              const near = (dx ? ex : along) + (dx ? along : ez) * 2;
              const lx = dx ? ex - dx * far * LIP_DEEP : along, lz = dx ? along : ez - dz * far * LIP_DEEP;
              // (flag bits ride above the light, so a corner's own is taken, never a mean)
              target.v(x + lx, y + 1.006, z + lz, TOP_SKY[near], TOP_LIT[near], t[0], t[1], t[2], along ^ flip ? r.u1 : r.u0, far ? vIn : r.v0);
            }
            if (d === 1 || d === 2) target.tri2(b0, b0 + 1, b0 + 2, b0, b0 + 2, b0 + 3); else target.tri2(b0, b0 + 2, b0 + 1, b0, b0 + 3, b0 + 2);
          }
        }
      }
    }
  }

  if (emitFrom >= 0) solid.markEmit(emitFrom);
  if (breathFrom >= 0) solid.markBreath(breathFrom);
  if (beatFrom >= 0) solid.markBreath(beatFrom, FLAG_BEAT);
  if (ringFrom >= 0) solid.markBreath(ringFrom, FLAG_RINGS);
  return { solid: solid.buildSolid(atlas.opaque), water: water.build(), graph: sectionGraph(chunk.data) };
}

/** Crossed billboards for plants (flowers, grass, sugar cane). Both windings
 *  are emitted so the front-face-culled chunk material shows them from any side. */
function emitCross(g: GeoBuilder, atlas: MeshAtlas, tile: string, x: number, y: number, z: number, sky: number, torch: number, tint: Float32Array | null, sway = true): void {
  const rect = atlas.rect(tile);
  const a = 0.146, b = 0.854; // ~ MC's sqrt(2)/2-inset diagonal
  const tr = tint ? tint[0] : 1, tg = tint ? tint[1] : 1, tb = tint ? tint[2] : 1;
  // a flame is lit by itself: soul fire burns fully cold, plain fire warm
  const soul = tile === 'soul_fire' ? SOUL_FULL : tile === 'fire' ? 0 : soulFlagAt(x, y, z);
  const planes: [number, number, number, number][] = [
    [a, a, b, b],
    [a, b, b, a],
  ];
  for (const [x0, z0, x1, z1] of planes) {
    for (const flip of [false, true]) {
      const base = g.vertCount;
      const corners = flip
        ? [[x1, 0, z1], [x0, 0, z0], [x0, 1, z0], [x1, 1, z1]]
        : [[x0, 0, z0], [x1, 0, z1], [x1, 1, z1], [x0, 1, z0]];
      const us = [rect.u0, rect.u1, rect.u1, rect.u0];
      const vs = [rect.v1, rect.v1, rect.v0, rect.v0];
      for (let i = 0; i < 4; i++) {
        // the top edge sways in the wind (flag stripped by the vertex shader)
        const flag = sway && corners[i][1] > 0 ? FLAG_SWAY : 0;
        g.v(x + corners[i][0], y + corners[i][1], z + corners[i][2], sky, torch + flag + soul,
          tr, tg, tb, us[i], vs[i]);
      }
      g.tri2(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }
}

/** Four upright planes in a #, a pixel deep in the soil: rows that run on through
 *  a whole field. Each is seen from one side only, the one towards the middle, so
 *  a plant shows two of them from outside and all four from above, for the eight
 *  triangles of a cross. */
function emitCrop(g: GeoBuilder, atlas: MeshAtlas, tile: string, x: number, y: number, z: number, sky: number, torch: number): void {
  const r = atlas.rect(tile), y0 = y - 1 / 16, y1 = y + 15 / 16, flags = torch + FLAG_THIN;
  for (let side = 0; side < 4; side++) {
    // from the plane's left end to its right end, looking at it
    const far = (side & 1) === 1, alongZ = side < 2, at = far ? 12 / 16 : 4 / 16;
    const l = alongZ === far ? 0 : 1, e = 1 - l;
    const ax = x + (alongZ ? at : l), az = z + (alongZ ? l : at), bx = x + (alongZ ? at : e), bz = z + (alongZ ? e : at);
    const base = g.vertCount;
    g.v(ax, y0, az, sky, flags, 1, 1, 1, r.u0, r.v1);
    g.v(bx, y0, bz, sky, flags, 1, 1, 1, r.u1, r.v1);
    g.v(bx, y1, bz, sky, flags + FLAG_SWAY, 1, 1, 1, r.u1, r.v0);
    g.v(ax, y1, az, sky, flags + FLAG_SWAY, 1, 1, 1, r.u0, r.v0);
    g.tri2(base, base + 1, base + 2, base, base + 2, base + 3);
  }
}

/** Small torch model: a 2/16-wide column, 10/16 tall. With `facing` (0=+x,
 *  1=-x, 2=+z, 3=-z) it becomes a wall torch — raised, leaned away from the
 *  wall, and offset so its base sits against that wall face. */
function emitTorch(
  g: GeoBuilder, atlas: MeshAtlas, x: number, y: number, z: number,
  sky: number, torch: number, facing?: number, tile = 'torch',
): void {
  const rect = atlas.rect(tile);
  const du = rect.u1 - rect.u0, dv = rect.v1 - rect.v0;
  const lo = 7 / 16, hi = 9 / 16, top = 10 / 16;
  const u0 = rect.u0 + 7 / 16 * du, u1 = rect.u0 + 9 / 16 * du;
  const vTop = rect.v0 + 6 / 16 * dv, vBottom = rect.v1;

  // wall mounting: lean angle + anchor against the wall opposite `facing`
  let wallX = 0, wallZ = 0, ax = 0.5, ay = 0, az = 0.5, sinL = 0, cosL = 1;
  if (facing !== undefined) {
    wallX = facing === 0 ? 1 : facing === 1 ? -1 : 0;
    wallZ = facing === 2 ? 1 : facing === 3 ? -1 : 0;
    const lean = 0.42; // radians the top tilts out into the room
    sinL = Math.sin(lean); cosL = Math.cos(lean);
    ax = 0.5 - wallX * 0.42; // base near the wall face
    az = 0.5 - wallZ * 0.42;
    ay = 0.22;               // raised up the wall
  }
  // transform a local column point (centered on x/z, height py) by the lean
  const tx = (px: number, py: number): number => ax + (px - 0.5) + wallX * py * sinL;
  const ty = (py: number): number => ay + py * cosL;
  const tz = (pz: number, py: number): number => az + (pz - 0.5) + wallZ * py * sinL;

  // a torch always glows itself, in its own flame's colour (a spent redstone torch doesn't)
  const lit = (tile === 'redstone_torch_off' ? torch : Math.max(torch, tile === 'redstone_torch' ? 0.75 : 0.9)) +
    (tile === 'soul_torch' ? SOUL_FULL : 0);
  const push = (px: number, py: number, pz: number, u: number, v: number): void => {
    g.v(x + tx(px, py), y + ty(py), z + tz(pz, py), sky, lit, 1, 1, 1, u, v);
  };
  const quads: number[][][] = [
    [[hi, 0, hi], [hi, 0, lo], [hi, top, lo], [hi, top, hi]],   // +x
    [[lo, 0, lo], [lo, 0, hi], [lo, top, hi], [lo, top, lo]],   // -x
    [[lo, 0, hi], [hi, 0, hi], [hi, top, hi], [lo, top, hi]],   // +z
    [[hi, 0, lo], [lo, 0, lo], [lo, top, lo], [hi, top, lo]],   // -z
  ];
  for (const q of quads) {
    const base = g.vertCount;
    push(q[0][0], q[0][1], q[0][2], u0, vBottom);
    push(q[1][0], q[1][1], q[1][2], u1, vBottom);
    push(q[2][0], q[2][1], q[2][2], u1, vTop);
    push(q[3][0], q[3][1], q[3][2], u0, vTop);
    g.tri2(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  // tip (flame top)
  const base = g.vertCount;
  const tu0 = rect.u0 + 7 / 16 * du, tu1 = rect.u0 + 9 / 16 * du;
  const tv0 = rect.v0 + 6 / 16 * dv, tv1 = rect.v0 + 8 / 16 * dv;
  push(lo, top, hi, tu0, tv1);
  push(hi, top, hi, tu1, tv1);
  push(hi, top, lo, tu1, tv0);
  push(lo, top, lo, tu0, tv0);
  g.tri2(base, base + 1, base + 2, base, base + 2, base + 3);
}

/** Interpolate the leaf between closed and open. Corner-lerp with smoothstep:
 *  the outer hinge corner is fixed and the thin slab stays inside the cell at
 *  every angle, so it never clips neighbouring blocks. */
function doorSwingFootprint(
  facing: number, hingeRight: boolean, swing: number, t: number,
): [number, number][] {
  const { closed, open } = doorFootprints(facing, hingeRight, t);
  if (swing <= 0) return closed;
  if (swing >= 1) return open;
  const s = swing * swing * (3 - 2 * swing);
  return closed.map(([cx, cz], i) => {
    const [ox, oz] = open[i];
    return [cx + (ox - cx) * s, cz + (oz - cz) * s];
  });
}

/** Door leaf hinged on a vertical edge; swing 0..1 rotates it 90deg inward.
 *  Geometry stays inside the block cell so it never clips neighbours. */
function emitDoor(
  g: GeoBuilder, atlas: MeshAtlas, id: number, x: number, y: number, z: number,
  facing: number, hingeRight: boolean, swing: number, sky: number, torch: number,
): void {
  const rect = atlas.rect(def(id).faces!.sides); // door_lower / door_upper per wood
  const foot = doorSwingFootprint(facing, hingeRight, swing, DOOR_THICK);
  emitDoorPanel(g, x, y, z, foot, rect, sky, torch);
  // wooden doors get a little iron pull handle on both faces, over the lock
  // plate painted at the top of the lower half (iron doors are redstone-only)
  if (DOOR_LOWERS.has(id) && !REDSTONE_ONLY_DOORS.has(id)) {
    emitDoorHandle(g, x, y, z, foot, rect, sky, torch);
  }
}

type V3 = [number, number, number];

/** One quad, wound to face away from `centre` whatever order the corners
 *  arrive in (door footprints mirror with the hinge, which flips winding). */
function outQuad(
  g: GeoBuilder, bx: number, by: number, bz: number, c: V3[], uv: [number, number][], centre: V3,
  sky: number, lit: number, tint = 1,
): void {
  const e1 = [c[1][0] - c[0][0], c[1][1] - c[0][1], c[1][2] - c[0][2]];
  const e2 = [c[2][0] - c[0][0], c[2][1] - c[0][1], c[2][2] - c[0][2]];
  const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
  const m = [0, 1, 2].map((k) => (c[0][k] + c[1][k] + c[2][k] + c[3][k]) / 4 - centre[k]);
  const flip = n[0] * m[0] + n[1] * m[1] + n[2] * m[2] < 0;
  const base = g.vertCount;
  for (let i = 0; i < 4; i++) {
    const k = flip ? 3 - i : i;
    g.v(bx + c[k][0], by + c[k][1], bz + c[k][2], sky, lit, tint, tint, tint, uv[k][0], uv[k][1]);
  }
  g.tri2(base, base + 1, base + 2, base, base + 2, base + 3);
}

/** Textured door slab from four bottom xz corners (y spans 0..1 in the cell):
 *  [0] hinge/outer, [1] free/outer, [2] free/inner, [3] hinge/inner. Both
 *  broad faces map u=0 to the hinge edge, so the leaf reads the same from
 *  either side (handle and hinges where they physically are); the thin edges
 *  take the matching 3px strip of the tile, like vanilla's door model. */
function emitDoorPanel(
  g: GeoBuilder, bx: number, by: number, bz: number,
  foot: [number, number][],
  rect: { u0: number; u1: number; v0: number; v1: number },
  sky: number, torch: number,
): void {
  const { u0, u1, v0, v1 } = rect;
  const lit = torch + soulFlagAt(bx, by, bz);
  const bot = foot.map(([px, pz]): V3 => [px, 0, pz]);
  const top = foot.map(([px, pz]): V3 => [px, 1, pz]);
  const centre: V3 = [(foot[0][0] + foot[2][0]) / 2, 0.5, (foot[0][1] + foot[2][1]) / 2];
  const t = DOOR_THICK;
  const su = (u1 - u0) * t, sv = (v1 - v0) * t;
  const q = (c: V3[], uv: [number, number][]): void => outQuad(g, bx, by, bz, c, uv, centre, sky, lit);
  const face: [number, number][] = [[u0, v1], [u1, v1], [u1, v0], [u0, v0]]; // hinge-bottom, free-bottom, free-top, hinge-top
  q([bot[0], bot[1], top[1], top[0]], face);                       // outer face
  q([bot[3], bot[2], top[2], top[3]], face);                       // inner face
  q([bot[0], bot[3], top[3], top[0]], [[u0, v1], [u0 + su, v1], [u0 + su, v0], [u0, v0]]); // hinge edge
  q([bot[1], bot[2], top[2], top[1]], [[u1, v1], [u1 - su, v1], [u1 - su, v0], [u1, v0]]); // free edge
  q([top[0], top[1], top[2], top[3]], [[u0, v0], [u1, v0], [u1, v0 + sv], [u0, v0 + sv]]); // top cap
  q([bot[0], bot[1], bot[2], bot[3]], [[u0, v1], [u1, v1], [u1, v1 - sv], [u0, v1 - sv]]); // bottom cap
}

/** Pull handle on both faces of a lower door leaf: a 1x3px grip standing
 *  proud on two stems, near the free edge at the top of the half. It samples
 *  the door tile's own lock-plate texels, so each wood's iron matches. */
function emitDoorHandle(
  g: GeoBuilder, bx: number, by: number, bz: number, foot: [number, number][],
  rect: UVRect, sky: number, torch: number,
): void {
  const lit = torch + soulFlagAt(bx, by, bz);
  const [h0, f0, , h1] = foot;
  // leaf frame: `al` hinge -> free, `nx` inner -> outer (both unit, in xz)
  const al = [f0[0] - h0[0], f0[1] - h0[1]];
  const alen = Math.hypot(al[0], al[1]) || 1;
  al[0] /= alen; al[1] /= alen;
  const nx = [h0[0] - h1[0], h0[1] - h1[1]];
  const nlen = Math.hypot(nx[0], nx[1]) || 1;
  nx[0] /= nlen; nx[1] /= nlen;
  const P = 1 / 16;
  const mid = [(h0[0] + h1[0]) / 2, (h0[1] + h1[1]) / 2]; // hinge line, mid-thickness
  const half = DOOR_THICK / 2;
  const box = (a0: number, a1: number, y0: number, y1: number, o0: number, o1: number, side: number, texel: [number, number]): void => {
    const pt = (a: number, yy: number, o: number): V3 => {
      const d = side * (half + o);
      return [mid[0] + al[0] * a + nx[0] * d, yy, mid[1] + al[1] * a + nx[1] * d];
    };
    const c = [
      pt(a0, y0, o0), pt(a1, y0, o0), pt(a1, y0, o1), pt(a0, y0, o1),
      pt(a0, y1, o0), pt(a1, y1, o0), pt(a1, y1, o1), pt(a0, y1, o1),
    ];
    const centre: V3 = [(c[0][0] + c[6][0]) / 2, (y0 + y1) / 2, (c[0][2] + c[6][2]) / 2];
    // sample inside one texel of the painted lock plate (dark iron)
    const du = (rect.u1 - rect.u0) / 16, dv = (rect.v1 - rect.v0) / 16;
    const u0 = rect.u0 + texel[0] * du, v0 = rect.v0 + texel[1] * dv;
    const uv: [number, number][] = [[u0 + 0.3 * du, v0 + 0.7 * dv], [u0 + 0.7 * du, v0 + 0.7 * dv], [u0 + 0.7 * du, v0 + 0.3 * dv], [u0 + 0.3 * du, v0 + 0.3 * dv]];
    const q = (k: number[]): void => outQuad(g, bx, by, bz, k.map((i) => c[i]), uv, centre, sky, lit);
    q([0, 1, 5, 4]); q([1, 2, 6, 5]); q([2, 3, 7, 6]); q([3, 0, 4, 7]); q([4, 5, 6, 7]); q([0, 1, 2, 3]);
  };
  const a = 13 * P; // along the leaf, over the painted lock plate
  for (const side of [1, -1]) {
    box(a - 0.5 * P, a + 0.5 * P, 11.5 * P, 15 * P, 1.2 * P, 2.2 * P, side, [13, 2]); // grip
    box(a - 0.4 * P, a + 0.4 * P, 12 * P, 13 * P, 0, 1.2 * P, side, [12, 1]); // lower stem
    box(a - 0.4 * P, a + 0.4 * P, 13.5 * P, 14.5 * P, 0, 1.2 * P, side, [12, 1]); // upper stem
  }
}

/** Ladder: a flat panel against the back of the cell, 1/16 off the wall. */
function emitLadder(g: GeoBuilder, atlas: MeshAtlas, x: number, y: number, z: number, sky: number, torch: number): void {
  const rect = atlas.rect('ladder');
  const off = 2 / 16;
  const lit = torch + soulFlagAt(x, y, z);
  // emit against all four walls cheaply — the cull rules above already filter,
  // and double-sided chunk material shows it from any side
  const faces: number[][][] = [
    // +z wall (ladder facing -z, climber between)
    [[x + off, y, z + 1], [x + 1 - off, y, z + 1], [x + 1 - off, y + 1, z + 1], [x + off, y + 1, z + 1]],
    // -z wall
    [[x + 1 - off, y, z], [x + off, y, z], [x + off, y + 1, z], [x + 1 - off, y + 1, z]],
    // +x wall
    [[x + 1, y, z + 1 - off], [x + 1, y, z + off], [x + 1, y + 1, z + off], [x + 1, y + 1, z + 1 - off]],
    // -x wall
    [[x, y, z + off], [x, y, z + 1 - off], [x, y + 1, z + 1 - off], [x, y + 1, z + off]],
  ];
  for (const q of faces) {
    const base = g.vertCount;
    for (let i = 0; i < 4; i++) {
      g.v(q[i][0], q[i][1], q[i][2], sky, lit, 1, 1, 1,
        i === 0 || i === 3 ? rect.u0 : rect.u1, i < 2 ? rect.v1 : rect.v0);
    }
    g.tri2(base, base + 1, base + 2, base, base + 2, base + 3);
  }
}

/** Trapdoor: a 3/16-thick hatch on the bottom or top half of the cell when
 *  closed, stood up against the edge of the block it hangs on when open
 *  (`trapdoorBox`, shared with collision). It is a real six-sided slab (the
 *  solid pass culls back faces, so a single quad vanished from one side): the
 *  broad faces carry the whole tile (its holes alpha-test through), the thin
 *  edges a 3px strip of the frame. */
function emitTrapdoor(
  g: GeoBuilder, atlas: MeshAtlas, id: number, x: number, y: number, z: number,
  facing: number, open: boolean, top: boolean, sky: number, torch: number,
): void {
  const rect = atlas.rect(def(id).faces!.top); // oak 'trapdoor' / '<wood>_trapdoor' / iron
  const t = 3 / 16;
  const lit = torch + soulFlagAt(x, y, z);
  const hStrip: UVRect = { ...rect, v1: rect.v0 + (rect.v1 - rect.v0) * t };
  const vStrip: UVRect = { ...rect, u1: rect.u0 + (rect.u1 - rect.u0) * t };
  const [x0, y0, z0, x1, y1, z1] = trapdoorBox(facing, open, top);
  const alongX = open && (facing & 1) === 1; // open against an x edge: thin in x
  // corners counter-clockwise seen from outside: bottom-left, bottom-right, top-right, top-left
  const face = (c: number[][], r: UVRect): void => {
    const b = g.vertCount;
    const uv = [[r.u0, r.v1], [r.u1, r.v1], [r.u1, r.v0], [r.u0, r.v0]];
    for (let i = 0; i < 4; i++) g.v(x + c[i][0], y + c[i][1], z + c[i][2], sky, lit, 1, 1, 1, uv[i][0], uv[i][1]);
    g.tri2(b, b + 1, b + 2, b, b + 2, b + 3);
  };
  const flatY = alongX ? vStrip : open ? hStrip : rect;
  const flatZ = alongX ? vStrip : open ? rect : hStrip;
  const sideX = alongX ? rect : open ? vStrip : hStrip;
  face([[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], flatY); // +y
  face([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], flatY); // -y
  face([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], flatZ); // +z
  face([[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], flatZ); // -z
  face([[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], sideX); // +x
  face([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], sideX); // -x
}

function emitBox(
  g: GeoBuilder, rect: UVRect, x: number, y: number, z: number,
  x0: number, x1: number, y0: number, y1: number, z0: number, z1: number,
  sky: number, torch: number, tint = [1, 1, 1], topRect: UVRect = rect, topRot = 0,
  faces?: (UVRect | undefined)[],
): void {
  const lit = torch + soulFlagAt(x, y, z);
  if (faces?.[2]) topRect = faces[2];
  const push = (px: number, py: number, pz: number, u: number, v: number): void => {
    g.v(x + px, y + py, z + pz, sky, lit, tint[0], tint[1], tint[2], u, v);
  };
  // Each face pushes its 4 corners in clockwise order as seen from outside the
  // box, so the triangles are wound 0,2,1 / 0,3,2 to face outward. (Winding them
  // the other way renders every partial block inside-out: the top face gets
  // culled and you see the bottom plate through it, which reads as a hollow
  // trough — that was the long-standing look of the bed and pressure plate.)
  const quad = (b: number): void => {
    g.tri2(b, b + 2, b + 1, b, b + 3, b + 2);
  };

  // +y top (may use a distinct texture, e.g. a bed's blanket, rotated 90*topRot
  // so an oriented texture like a pillow points the right way)
  let base = g.vertCount;
  const tc: [number, number][] = [
    [topRect.u0, topRect.v0], [topRect.u1, topRect.v0],
    [topRect.u1, topRect.v1], [topRect.u0, topRect.v1],
  ];
  const tr = (i: number): [number, number] => tc[(i + topRot) & 3];
  push(x0, y1, z0, ...tr(0));
  push(x1, y1, z0, ...tr(1));
  push(x1, y1, z1, ...tr(2));
  push(x0, y1, z1, ...tr(3));
  quad(base);

  // -y bottom
  base = g.vertCount;
  let r = faces?.[3] ?? rect;
  push(x0, y0, z0, r.u0, r.v0);
  push(x0, y0, z1, r.u0, r.v1);
  push(x1, y0, z1, r.u1, r.v1);
  push(x1, y0, z0, r.u1, r.v0);
  quad(base);

  // +x side
  base = g.vertCount;
  r = faces?.[0] ?? rect;
  push(x1, y0, z0, r.u0, r.v1);
  push(x1, y0, z1, r.u1, r.v1);
  push(x1, y1, z1, r.u1, r.v0);
  push(x1, y1, z0, r.u0, r.v0);
  quad(base);

  // -x side
  base = g.vertCount;
  r = faces?.[1] ?? rect;
  push(x0, y0, z1, r.u0, r.v1);
  push(x0, y0, z0, r.u1, r.v1);
  push(x0, y1, z0, r.u1, r.v0);
  push(x0, y1, z1, r.u0, r.v0);
  quad(base);

  // +z side
  base = g.vertCount;
  r = faces?.[4] ?? rect;
  push(x0, y0, z1, r.u0, r.v1);
  push(x0, y1, z1, r.u0, r.v0);
  push(x1, y1, z1, r.u1, r.v0);
  push(x1, y0, z1, r.u1, r.v1);
  quad(base);

  // -z side
  base = g.vertCount;
  r = faces?.[5] ?? rect;
  push(x1, y0, z0, r.u0, r.v1);
  push(x1, y1, z0, r.u0, r.v0);
  push(x0, y1, z0, r.u1, r.v0);
  push(x0, y0, z0, r.u1, r.v1);
  quad(base);
}

/** Rail: one textured quad 1/16 above the floor (sloped for ascending
 *  shapes), its tile turned to the shape: straight tracks run along the
 *  texture's v axis, the corner tile joins its bottom (+z) and right (+x)
 *  edges. Powered/detector/activator rails switch to an "_on" tile. */
function emitRail(
  g: GeoBuilder, atlas: MeshAtlas, x: number, y: number, z: number,
  sky: number, torch: number, id: number, shape: number, active: boolean,
): void {
  const base = def(id).faces!.top;
  const curve = shape >= 6 && shape <= 9;
  const rect = atlas.rect(curve ? 'rail_corner' : id !== B.RAIL && active ? `${base}_on` : base);
  // texture turns (quarter turns, see emitBox's topRot): N-S/slopes N,S 0, E-W 1; corners SE 0, NE 1, NW 2, SW 3
  const rot = [0, 1, 1, 1, 0, 0, 0, 3, 2, 1][shape] ?? 0;
  const h = 1 / 16;
  // corner heights (x0z0, x1z0, x1z1, x0z1): slopes rise toward their high side
  const hy = [h, h, h, h];
  if (shape === 2) { hy[1] += 1; hy[2] += 1; }      // up east (+x)
  else if (shape === 3) { hy[0] += 1; hy[3] += 1; } // up west
  else if (shape === 4) { hy[0] += 1; hy[1] += 1; } // up north (-z)
  else if (shape === 5) { hy[2] += 1; hy[3] += 1; } // up south
  const tc: [number, number][] = [[rect.u0, rect.v0], [rect.u1, rect.v0], [rect.u1, rect.v1], [rect.u0, rect.v1]];
  const cx = [0, 1, 1, 0], cz = [0, 0, 1, 1];
  const lit = torch + soulFlagAt(x, y, z);
  const b0 = g.vertCount;
  // counter-clockwise seen from above: corners 0, 3, 2, 1
  for (const i of [0, 3, 2, 1]) {
    const [u, v] = tc[(i + rot) & 3];
    g.v(x + cx[i], y + hy[i], z + cz[i], sky, lit, 1, 1, 1, u, v);
  }
  g.tri2(b0, b0 + 1, b0 + 2, b0, b0 + 2, b0 + 3);
  // and from below (a slope seen from its underside, a rail over a drop)
  g.tri2(b0, b0 + 2, b0 + 1, b0, b0 + 3, b0 + 2);
}

/** Comparator: the repeater's slab with two rear torches (lit while it
 *  outputs) and a front torch that lights in subtract mode. */
function emitComparator(
  g: GeoBuilder, atlas: MeshAtlas, x: number, y: number, z: number,
  sky: number, torch: number, facing: number, level: number, sub: boolean,
): void {
  const side = atlas.rect('smooth_stone_slab_side');
  emitBox(g, side, x, y, z, 0, 1, 0, 2 / 16, 0, 1, sky, torch, [1, 1, 1], atlas.rect(level > 0 ? 'comparator_on' : 'comparator'), facing & 3);
  const head = (lit: boolean): UVRect => {
    const t = atlas.rect(lit ? 'redstone_torch' : 'redstone_torch_off');
    const du = t.u1 - t.u0, dv = t.v1 - t.v0;
    return { u0: t.u0 + du * 7 / 16, u1: t.u0 + du * 9 / 16, v0: t.v0 + dv * 6 / 16, v1: t.v0 + dv * 12 / 16 };
  };
  const place = (lx0: number, lz0: number, lx1: number, lz1: number): number[] => {
    const pts = [[lx0, lz0], [lx1, lz1]].map(([lx, lz]) => {
      switch (facing & 3) {
        case 0: return [lx, lz];
        case 2: return [1 - lx, 1 - lz];
        case 1: return [lz, 1 - lx];
        default: return [1 - lz, lx];
      }
    });
    return [Math.min(pts[0][0], pts[1][0]), Math.max(pts[0][0], pts[1][0]), Math.min(pts[0][1], pts[1][1]), Math.max(pts[0][1], pts[1][1])];
  };
  // front (output) torch is shorter, as in vanilla; two rear torches at the corners
  const parts: [number, number, number, number, number, boolean][] = [
    [7 / 16, 2 / 16, 9 / 16, 4 / 16, 5 / 16, sub],
    [3 / 16, 11 / 16, 5 / 16, 13 / 16, 7 / 16, level > 0],
    [11 / 16, 11 / 16, 13 / 16, 13 / 16, 7 / 16, level > 0],
  ];
  for (const [lx0, lz0, lx1, lz1, h, lit] of parts) {
    const [bx0, bx1, bz0, bz1] = place(lx0, lz0, lx1, lz1);
    emitBox(g, head(lit), x, y, z, bx0, bx1, 2 / 16, h, bz0, bz1, sky, lit ? Math.max(torch, 0.75) : torch);
  }
}

/** Observer: a full block with a face (the side it watches), a back with the
 *  output dot (lit while pulsing), arrowed top/bottom and plain sides. */
function emitObserver(
  g: GeoBuilder, atlas: MeshAtlas, x: number, y: number, z: number,
  sky: number, torch: number, facing: number, active: boolean,
): void {
  const front = atlas.rect('observer_front'), back = atlas.rect(active ? 'observer_back_on' : 'observer_back');
  const top = atlas.rect('observer_top'), side = atlas.rect('observer_side');
  const f = ((facing % 6) + 6) % 6, b = f ^ 1;
  const faces: UVRect[] = [];
  for (let i = 0; i < 6; i++) {
    if (i === f) faces[i] = front;
    else if (i === b) faces[i] = back;
    else if (f >= 2 && f <= 3) faces[i] = i <= 1 ? side : top; // looking up/down: arrows on the z sides
    else faces[i] = i === 2 || i === 3 ? top : side;
  }
  emitBox(g, side, x, y, z, 0, 1, 0, 1, 0, 1, sky, active ? Math.max(torch, 0.2) : torch, [1, 1, 1], top, 0, faces);
}

function emitPressurePlate(g: GeoBuilder, atlas: MeshAtlas, x: number, y: number, z: number, sky: number, torch: number, active: boolean, tile = 'planks'): void {
  const rect = atlas.rect(tile);
  const h = active ? 0.03 : 0.08;
  emitBox(g, rect, x, y, z, 0.0625, 0.9375, 0, h, 0.0625, 0.9375, sky, torch);
}

/** One half of a 2-block bed (Minecraft-style): a wooden base, a red mattress on
 *  top, and — on the head half — a white pillow that the topRot rotation keeps
 *  pointing away from the foot. `facing` is the foot->head direction
 *  (0=-z,1=-x,2=+z,3=+x). */
function emitBed(g: GeoBuilder, atlas: MeshAtlas, x: number, y: number, z: number, isHead: boolean, facing: number, sky: number, torch: number): void {
  const red = atlas.rect('bed_side');        // red blanket on the mattress sides
  const footTop = atlas.rect('bed_foot_top'); // quilted blanket (foot half)
  const headTop = atlas.rect('bed_head_top'); // blanket + painted pillow (head half)
  const wood = atlas.rect('bed_leg');        // wooden corner legs
  const white = atlas.rect('pillow');        // white pillow on the head end
  const L = 0.1875;                          // 3/16 legs (height + thickness)
  const mattTop = 0.5625;                    // 9/16 mattress top (vanilla height)
  const axisIsZ = facing === 0 || facing === 2;
  // does this half's outer end sit at coordinate 1 (vs 0) along the bed axis?
  const high = (facing === 0 || facing === 1) ? !isHead : isHead;
  // flat red mattress slab floating above the legs (open underside = MC look).
  // topRot = facing keeps the painted pillow pointing at the head end for all
  // four orientations (see the tile comment in Textures.ts).
  emitBox(g, red, x, y, z, 0, 1, L, mattTop, 0, 1, sky, torch, [1, 1, 1],
    isHead ? headTop : footTop, isHead ? facing : 0);
  // two wooden legs at this half's outer end, so the whole bed has 4 corner legs
  const la0 = high ? 1 - L : 0, la1 = high ? 1 : L;
  const leg = (cMin: number): void => {
    if (axisIsZ) emitBox(g, wood, x, y, z, cMin, cMin + L, 0, L, la0, la1, sky, torch);
    else emitBox(g, wood, x, y, z, la0, la1, 0, L, cMin, cMin + L, sky, torch);
  };
  leg(0); leg(1 - L);
  // head half: the pillow puffs 1.5/16 above the blanket over the outer 11/16 of
  // the half, full bed width — the same area bed_head_top paints white, so the
  // raised box and the texture read as one cushion
  if (isHead) {
    const pa0 = high ? 0.3125 : 0, pa1 = high ? 1 : 0.6875; // along bed axis
    const py0 = mattTop, py1 = mattTop + 0.09375;           // +1.5/16
    if (axisIsZ) emitBox(g, white, x, y, z, 0, 1, py0, py1, pa0, pa1, sky, torch);
    else emitBox(g, white, x, y, z, pa0, pa1, py0, py1, 0, 1, sky, torch);
  }
}

function emitLever(g: GeoBuilder, atlas: MeshAtlas, x: number, y: number, z: number, sky: number, torch: number, active: boolean, facing: number): void {
  const stoneRect = atlas.rect('cobble');
  let bx0 = 0.25, bx1 = 0.75, by0 = 0, by1 = 0.18, bz0 = 0.25, bz1 = 0.75;
  if (facing === 0) {
    by0 = 0.82; by1 = 1.0;
  } else if (facing === 2) {
    bz0 = 0.82; bz1 = 1.0; bx0 = 0.25; bx1 = 0.75; by0 = 0.25; by1 = 0.75;
  } else if (facing === 3) {
    bz0 = 0; bz1 = 0.18; bx0 = 0.25; bx1 = 0.75; by0 = 0.25; by1 = 0.75;
  } else if (facing === 4) {
    bx0 = 0.82; bx1 = 1.0; bz0 = 0.25; bz1 = 0.75; by0 = 0.25; by1 = 0.75;
  } else if (facing === 5) {
    bx0 = 0; bx1 = 0.18; bz0 = 0.25; bz1 = 0.75; by0 = 0.25; by1 = 0.75;
  }
  emitBox(g, stoneRect, x, y, z, bx0, bx1, by0, by1, bz0, bz1, sky, torch);

  const woodRect = atlas.rect('planks');
  let sx0 = 0.44, sx1 = 0.56, sy0 = 0.18, sy1 = 0.7, sz0 = active ? 0.52 : 0.32, sz1 = active ? 0.68 : 0.48;
  if (facing === 0) {
    sy0 = 0.3; sy1 = 0.82;
  } else if (facing === 2) {
    sz0 = 0.3; sz1 = 0.82; sy0 = active ? 0.52 : 0.32; sy1 = active ? 0.68 : 0.48;
  } else if (facing === 3) {
    sz0 = 0.18; sz1 = 0.7; sy0 = active ? 0.52 : 0.32; sy1 = active ? 0.68 : 0.48;
  } else if (facing === 4) {
    sx0 = 0.3; sx1 = 0.82; sy0 = active ? 0.52 : 0.32; sy1 = active ? 0.68 : 0.48;
  } else if (facing === 5) {
    sx0 = 0.18; sx1 = 0.7; sy0 = active ? 0.52 : 0.32; sy1 = active ? 0.68 : 0.48;
  }
  emitBox(g, woodRect, x, y, z, sx0, sx1, sy0, sy1, sz0, sz1, sky, torch);
}

function emitButton(g: GeoBuilder, atlas: MeshAtlas, id: number, x: number, y: number, z: number, sky: number, torch: number, active: boolean, facing: number): void {
  const tileName = id === B.WOODEN_BUTTON ? 'planks' : 'stone';
  const rect = atlas.rect(tileName);
  const depth = active ? 0.08 : 0.16;
  let x0 = 0.375, x1 = 0.625, y0 = 0.375, y1 = 0.625, z0 = 0.375, z1 = 0.625;
  if (facing === 0) {
    y0 = 1 - depth; y1 = 1;
  } else if (facing === 1) {
    y0 = 0; y1 = depth;
  } else if (facing === 2) {
    z0 = 1 - depth; z1 = 1;
  } else if (facing === 3) {
    z0 = 0; z1 = depth;
  } else if (facing === 4) {
    x0 = 1 - depth; x1 = 1;
  } else if (facing === 5) {
    x0 = 0; x1 = depth;
  }
  emitBox(g, rect, x, y, z, x0, x1, y0, y1, z0, z1, sky, torch);
}

/** Redstone dust: a centre dot plus an arm toward each connection (a lone
 *  arm runs straight across, like vanilla), and a strip up the side of any
 *  block it climbs. Tinted by power through the red channel; UVs crop the
 *  cross-shaped dust tile to the same spans. */
function emitRedstoneWire(
  g: GeoBuilder, atlas: MeshAtlas, x: number, y: number, z: number,
  sky: number, torch: number, power: number, mask: number, up: number,
): void {
  const rect = atlas.rect('redstone_dust');
  const du = rect.u1 - rect.u0, dv = rect.v1 - rect.v0;
  const U = (a: number): number => rect.u0 + du * a, V = (b: number): number => rect.v0 + dv * b;
  const r = 0.3 + 0.7 * (power / 15);
  const lit = torch >= power / 15 ? torch + soulFlagAt(x, y, z) : power / 15;
  const push = (px: number, py: number, pz: number, u: number, v: number): void => {
    g.v(x + px, y + py, z + pz, sky, lit, r, 0, 0, u, v);
  };
  const flat = (a0: number, b0: number, a1: number, b1: number): void => {
    const base = g.vertCount;
    // counter-clockwise seen from above (the old single quad faced down and
    // the solid pass culled it: dust never showed from above)
    push(a0, 0.01, b0, U(a0), V(b0));
    push(a0, 0.01, b1, U(a0), V(b1));
    push(a1, 0.01, b1, U(a1), V(b1));
    push(a1, 0.01, b0, U(a1), V(b0));
    g.tri2(base, base + 1, base + 2, base, base + 2, base + 3);
  };
  const w0 = 5 / 16, w1 = 11 / 16;
  let m = mask;
  if (m && (m & (m - 1)) === 0) m |= 1 << ((Math.log2(m) + 2) % 4); // a lone arm runs straight through
  flat(w0, w0, w1, w1);
  if (m & 1) flat(w0, 0, w1, w0); // -z
  if (m & 4) flat(w0, w1, w1, 1); // +z
  if (m & 2) flat(0, w0, w0, w1); // -x
  if (m & 8) flat(w1, w0, 1, w1); // +x
  // climbing the side of a block: a strip on its face, seen from both sides
  for (let i = 0; i < 4; i++) {
    if (!(up & (1 << i))) continue;
    const [hx, hz] = H4[i];
    const e = 0.99;
    const c: number[][] = hx !== 0
      ? [[hx > 0 ? e : 1 - e, 0, w0], [hx > 0 ? e : 1 - e, 0, w1], [hx > 0 ? e : 1 - e, 1, w1], [hx > 0 ? e : 1 - e, 1, w0]]
      : [[w0, 0, hz > 0 ? e : 1 - e], [w1, 0, hz > 0 ? e : 1 - e], [w1, 1, hz > 0 ? e : 1 - e], [w0, 1, hz > 0 ? e : 1 - e]];
    const uv = [[U(w0), rect.v1], [U(w1), rect.v1], [U(w1), rect.v0], [U(w0), rect.v0]];
    const base = g.vertCount;
    for (let k = 0; k < 4; k++) push(c[k][0], c[k][1], c[k][2], uv[k][0], uv[k][1]);
    g.tri2(base, base + 1, base + 2, base, base + 2, base + 3);
    g.tri2(base, base + 2, base + 1, base, base + 3, base + 2);
  }
}

/** Repeater: a 2/16 stone slab with the arrow on top (turned to face its
 *  output), a fixed front torch and a rear torch that slides back one step per
 *  tick of delay. The torches glow while it is powered. */
function emitRepeater(
  g: GeoBuilder, atlas: MeshAtlas, x: number, y: number, z: number,
  sky: number, torch: number, facing: number, delay: number, active: boolean,
): void {
  const side = atlas.rect('smooth_stone_slab_side');
  const top = atlas.rect(active ? 'repeater_on' : 'repeater');
  emitBox(g, side, x, y, z, 0, 1, 0, 2 / 16, 0, 1, sky, torch, [1, 1, 1], top, facing & 3);
  const t = atlas.rect(active ? 'redstone_torch' : 'redstone_torch_off');
  const du = t.u1 - t.u0, dv = t.v1 - t.v0;
  const head: UVRect = { u0: t.u0 + du * 7 / 16, u1: t.u0 + du * 9 / 16, v0: t.v0 + dv * 6 / 16, v1: t.v0 + dv * 12 / 16 };
  const glow = active ? Math.max(torch, 0.75) : torch;
  // local frame: the output edge at lz = 0, x across
  const place = (lx0: number, lz0: number, lx1: number, lz1: number): number[] => {
    const pts = [[lx0, lz0], [lx1, lz1]].map(([lx, lz]) => {
      switch (facing & 3) {
        case 0: return [lx, lz];         // output -z
        case 2: return [1 - lx, 1 - lz]; // output +z
        case 1: return [lz, 1 - lx];     // output -x
        default: return [1 - lz, lx];    // output +x
      }
    });
    return [Math.min(pts[0][0], pts[1][0]), Math.max(pts[0][0], pts[1][0]), Math.min(pts[0][1], pts[1][1]), Math.max(pts[0][1], pts[1][1])];
  };
  const d = Math.max(1, Math.min(4, delay));
  for (const [z0, z1] of [[2 / 16, 4 / 16], [(4 + 2 * d) / 16, (6 + 2 * d) / 16]]) {
    const [bx0, bx1, bz0, bz1] = place(7 / 16, z0, 9 / 16, z1);
    emitBox(g, head, x, y, z, bx0, bx1, 2 / 16, 7 / 16, bz0, bz1, sky, glow);
  }
}

// =============================================================================
// Shaped blocks (slabs, stairs, fences, gates, panes, lanterns, anvil,
// enchanting table, campfire, cake, flower pot, composter, jack o'lantern).
// Each model is a list of boxes in 1/16 units whose UVs are cropped from the
// tile by the box's own extent (Minecraft's default model UVs), shaded per face
// like full blocks. Faces flush with the cell edge are culled against opaque
// neighbours and lit from the neighbouring cell; inner faces use the block's
// own light. Quads are wound counter-clockwise from outside (like FACE_GEO);
// they do not go through emitBox.
// =============================================================================

interface Part {
  b: Box;
  /** tiles per face (+x, -x, +y, -y, +z, -z) */
  t: string[];
  /** UV shift in block units (lets a hanging lantern reuse the standing UVs) */
  vOff?: number;
  /** self-lit (lantern glass, embers) */
  glow?: boolean;
}
interface Cross { tile: string; x0: number; x1: number; y0: number; y1: number; glow: boolean }

const S16 = 1 / 16;
const bx16 = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): Box =>
  [x0 * S16, y0 * S16, z0 * S16, x1 * S16, y1 * S16, z1 * S16];
/** Swap x and z of a box (rotates an x-aligned model onto the z axis). */
const swapXZ = (b: Box): Box => [b[2], b[1], b[0], b[5], b[4], b[3]];
const tiles6 = (side: string, top: string, bottom: string): string[] => [side, side, top, bottom, side, side];

function shapedParts(id: number, meta: number, conn: number, open: boolean): { parts: Part[]; crosses: Cross[] } {
  const d = def(id);
  const f = d.faces!;
  const std = tiles6(f.sides, f.top, f.bottom);
  const parts: Part[] = [];
  const crosses: Cross[] = [];
  if (SLAB_IDS.has(id)) {
    parts.push({ b: meta === 1 ? [0, 0.5, 0, 1, 1, 1] : [0, 0, 0, 1, 0.5, 1], t: std });
  } else if (STAIR_IDS.has(id)) {
    const fc = meta & 3, flip = (meta & 4) !== 0;
    const y0 = flip ? 0 : 0.5, y1 = flip ? 0.5 : 1;
    parts.push({ b: flip ? [0, 0.5, 0, 1, 1, 1] : [0, 0, 0, 1, 0.5, 1], t: std });
    parts.push({
      b: fc === 0 ? [0, y0, 0, 1, y1, 0.5] : fc === 1 ? [0, y0, 0, 0.5, y1, 1] : fc === 2 ? [0, y0, 0.5, 1, y1, 1] : [0.5, y0, 0, 1, y1, 1],
      t: std,
    });
  } else if (wideParts(id)) {
    parts.push(...wideParts(id)!);
  } else if (echoParts(id, meta)) {
    parts.push(...echoParts(id, meta)!);
  } else switch (FENCE_IDS.has(id) ? B.OAK_FENCE : GATE_IDS.has(id) ? B.FENCE_GATE : id) {
    case B.OAK_FENCE: {
      parts.push({ b: bx16(6, 0, 6, 10, 16, 10), t: std });
      for (const [bit, a0, a1, alongX] of [[1, 0, 6, false], [2, 10, 16, false], [4, 0, 6, true], [8, 10, 16, true]] as [number, number, number, boolean][]) {
        if (!(conn & bit)) continue;
        for (const [r0, r1] of [[6, 9], [12, 15]]) {
          parts.push({ b: alongX ? bx16(a0, r0, 7, a1, r1, 9) : bx16(7, r0, a0, 9, r1, a1), t: std });
        }
      }
      break;
    }
    case B.GLASS_PANE: {
      const pane = tiles6('glass', 'glass_pane_top', 'glass_pane_top');
      let c = conn;
      if (c === 0) c = meta === 1 ? 1 | 2 : 4 | 8; // a lone pane stands as a flat sheet
      parts.push({ b: bx16(7, 0, 7, 9, 16, 9), t: pane });
      if (c & 1) parts.push({ b: bx16(7, 0, 0, 9, 16, 7), t: pane });
      if (c & 2) parts.push({ b: bx16(7, 0, 9, 9, 16, 16), t: pane });
      if (c & 4) parts.push({ b: bx16(0, 0, 7, 7, 16, 9), t: pane });
      if (c & 8) parts.push({ b: bx16(9, 0, 7, 16, 16, 9), t: pane });
      break;
    }
    case B.FENCE_GATE: {
      // modelled spanning x (facing 0/2); facing 1/3 turns it onto z
      const bs: Box[] = [bx16(0, 5, 7, 2, 16, 9), bx16(14, 5, 7, 16, 16, 9)];
      if (!open) {
        bs.push(bx16(2, 6, 7, 14, 9, 9), bx16(2, 12, 7, 14, 15, 9), bx16(6, 9, 7, 8, 12, 9), bx16(8, 9, 7, 10, 12, 9));
      } else {
        // both leaves swung back against their posts, pointing into the yard
        for (const [x0, x1] of [[0, 2], [14, 16]]) {
          bs.push(bx16(x0, 6, 9, x1, 9, 16), bx16(x0, 12, 9, x1, 15, 16), bx16(x0, 9, 13, x1, 12, 15));
        }
      }
      for (const b of bs) parts.push({ b: (meta & 1) ? swapXZ(b) : b, t: std });
      break;
    }
    case B.RESPAWN_ANCHOR: {
      // crying-obsidian block; the side meter and the top's portal pool light up by charge
      const c = Math.max(0, Math.min(4, meta));
      const t = tiles6(`respawn_anchor_side_${c}`, c > 0 ? 'respawn_anchor_top_on' : 'respawn_anchor_top', 'respawn_anchor_bottom');
      parts.push({ b: [0, 0, 0, 1, 1, 1], t });
      break;
    }
    case B.LANTERN: case B.SOUL_LANTERN: {
      const lt = id === B.SOUL_LANTERN
        ? tiles6('soul_lantern_model', 'soul_lantern_model_top', 'soul_lantern_model_top')
        : tiles6('lantern_model', 'lantern_model_top', 'lantern_model_top');
      const hang = meta === 1;
      const o = hang ? 1 : 0;
      parts.push({ b: bx16(5, o, 5, 11, 7 + o, 11), t: lt, vOff: o * S16, glow: true });
      parts.push({ b: bx16(6, 7 + o, 6, 10, 9 + o, 10), t: lt, vOff: o * S16 });
      if (hang) parts.push({ b: bx16(7.5, 10, 7.5, 8.5, 16, 8.5), t: lt });
      else parts.push({ b: bx16(7.5, 9, 7.5, 8.5, 11, 8.5), t: lt, vOff: -4 * S16 });
      break;
    }
    case B.ANVIL: {
      const side = tiles6('anvil', 'anvil', 'anvil');
      const top = tiles6('anvil', 'anvil_top', 'anvil');
      const bs: [Box, string[]][] = [
        [bx16(2, 0, 2, 14, 4, 14), side], [bx16(4, 4, 3, 12, 5, 13), side],
        [bx16(6, 5, 4, 10, 10, 12), side], [bx16(0, 10, 3, 16, 16, 13), top],
      ];
      for (const [b, t] of bs) parts.push({ b: (meta & 1) ? swapXZ(b) : b, t });
      break;
    }
    case B.ENCHANTING_TABLE:
      parts.push({ b: [0, 0, 0, 1, 0.75, 1], t: std });
      parts.push({ b: bx16(4, 13, 5, 12, 14, 11), t: tiles6('ench_book', 'ench_book', 'ench_book'), glow: true });
      break;
    case B.CAMPFIRE: {
      const along = (end: 'x' | 'z'): string[] => end === 'x'
        ? ['campfire_log_end', 'campfire_log_end', 'campfire_log', 'campfire_log', 'campfire_log', 'campfire_log']
        : ['campfire_log', 'campfire_log', 'campfire_log', 'campfire_log', 'campfire_log_end', 'campfire_log_end'];
      const xl: Box[] = [bx16(0, 0, 1, 16, 4, 5), bx16(0, 0, 11, 16, 4, 15)];
      const zl: Box[] = [bx16(1, 3, 0, 5, 7, 16), bx16(11, 3, 0, 15, 7, 16)];
      const rot = (meta & 1) === 1;
      for (const b of xl) parts.push({ b: rot ? swapXZ(b) : b, t: along(rot ? 'z' : 'x') });
      for (const b of zl) parts.push({ b: rot ? swapXZ(b) : b, t: along(rot ? 'x' : 'z') });
      parts.push({ b: bx16(5, 0, 5, 11, 1, 11), t: tiles6('campfire_ash', 'campfire_ash', 'campfire_ash'), glow: true });
      crosses.push({ tile: 'fire', x0: 0.1, x1: 0.9, y0: S16, y1: 1, glow: true });
      break;
    }
    case PET_BED: for (const b of BED_BOXES) parts.push({ b, t: std }); break;
    case B.CAKE: {
      const bites = Math.min(6, meta);
      const t = tiles6('cake_side', 'cake_top', 'cake_bottom');
      if (bites > 0) t[1] = 'cake_inner';
      parts.push({ b: bx16(1 + bites * 2, 0, 1, 15, 8, 15), t });
      break;
    }
    case B.DAYLIGHT_DETECTOR:
      parts.push({ b: bx16(0, 0, 0, 16, 6, 16), t: tiles6('daylight_detector_side', meta === 1 ? 'daylight_detector_inverted_top' : 'daylight_detector_top', 'planks') });
      break;
    case B.FLOWER_POT: {
      parts.push({ b: bx16(5, 0, 5, 11, 6, 11), t: tiles6('flower_pot', 'flower_pot_top', 'flower_pot') });
      if (meta && hasDef(meta) && def(meta).faces) {
        crosses.push({ tile: def(meta).faces!.sides, x0: 0.22, x1: 0.78, y0: 4 * S16, y1: 4 * S16 + 0.72, glow: false });
      }
      break;
    }
    case B.COMPOSTER: {
      const t = tiles6('composter_side', 'composter_top', 'composter_bottom');
      parts.push({ b: bx16(0, 0, 0, 16, 2, 16), t });
      parts.push({ b: bx16(0, 2, 0, 2, 16, 16), t }, { b: bx16(14, 2, 0, 16, 16, 16), t });
      parts.push({ b: bx16(2, 2, 0, 14, 16, 2), t }, { b: bx16(2, 2, 14, 14, 16, 16), t });
      if (meta > 0) {
        const fill = meta >= 8 ? 'compost_ready' : 'compost';
        parts.push({ b: bx16(2, 2, 2, 14, Math.min(15, 2 + meta * 1.65), 14), t: tiles6('composter_side', fill, fill) });
      }
      break;
    }
    case B.JACK_O_LANTERN: {
      const t = tiles6('pumpkin_side', 'pumpkin_top', 'pumpkin_top');
      const face = meta === 1 || meta === 4 || meta === 5 ? meta : 0;
      t[face] = 'jack_o_lantern';
      parts.push({ b: [0, 0, 0, 1, 1, 1], t });
      break;
    }
  }
  return { parts, crosses };
}

// face corner lists (counter-clockwise from outside) per box face, and the
// neighbour offset each face looks toward
const SH_NB: [number, number, number][] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];

function emitShaped(
  g: GeoBuilder, atlas: MeshAtlas, id: number, x: number, y: number, z: number,
  meta: number, conn: number, open: boolean,
  get: (x: number, y: number, z: number) => number,
  skyAt: (x: number, y: number, z: number) => number,
  torchAt: (x: number, y: number, z: number) => number,
): void {
  const { parts, crosses } = shapedParts(id, meta, conn, open);
  const ownSky = skyAt(x, y, z), ownTorch = torchAt(x, y, z), ownSoul = soulFlagAt(x, y, z);
  // self-lit parts (lantern glass, embers) glow in the block's own flame colour
  const glowSoul = SOUL_LIGHTS.has(id) ? SOUL_FULL : 0;
  for (const part of parts) {
    const [x0, y0, z0, x1, y1, z1] = part.b;
    const vo = part.vOff ?? 0;
    for (let f = 0; f < 6; f++) {
      const onEdge = f === 0 ? x1 >= 1 : f === 1 ? x0 <= 0 : f === 2 ? y1 >= 1 : f === 3 ? y0 <= 0 : f === 4 ? z1 >= 1 : z0 <= 0;
      const [nx, ny, nz] = SH_NB[f];
      let sky = ownSky, torch = ownTorch, soul = ownSoul;
      if (onEdge) {
        if (OPAQUE_LUT[get(x + nx, y + ny, z + nz)]) continue;
        sky = Math.max(sky, skyAt(x + nx, y + ny, z + nz));
        const nt = torchAt(x + nx, y + ny, z + nz);
        if (nt > torch) { torch = nt; soul = soulFlagAt(x + nx, y + ny, z + nz); }
      } else if (OPAQUE_LUT[id]) {
        continue; // an opaque shaped block is a full cube: nothing inside
      }
      if (part.glow && torch < 0.85) { torch = 0.85; soul = glowSoul; }
      const k = FACE_SHADE[f];
      const r = atlas.rect(part.t[f]);
      const du = r.u1 - r.u0, dv = r.v1 - r.v0;
      let c: number[][];
      switch (f) {
        case 0: c = [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]]; break;
        case 1: c = [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]]; break;
        case 2: c = [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]]; break;
        case 3: c = [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]]; break;
        case 4: c = [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]]; break;
        default: c = [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]]; break;
      }
      const base = g.vertCount;
      for (const [px, py, pz] of c) {
        // Minecraft's default model UVs: sides map (horizontal, 1 - y), tops map (x, z)
        const u = f === 0 ? 1 - pz : f === 1 ? pz : f === 4 ? px : f === 5 ? 1 - px : px;
        const v = f === 2 || f === 3 ? pz : 1 - (py - vo);
        g.v(x + px, y + py, z + pz, k * sky, k * torch + soul, 1, 1, 1,
          r.u0 + Math.max(0, Math.min(1, u)) * du, r.v0 + Math.max(0, Math.min(1, v)) * dv);
      }
      g.tri2(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }
  for (const cr of crosses) {
    const r = atlas.rect(cr.tile);
    const torch = cr.glow ? 1 + glowSoul : ownTorch + ownSoul;
    const a = cr.x0, b = cr.x1;
    for (const [px0, pz0, px1, pz1] of [[a, a, b, b], [a, b, b, a]]) {
      for (const flip of [false, true]) {
        const base = g.vertCount;
        const pts = flip
          ? [[px1, cr.y0, pz1], [px0, cr.y0, pz0], [px0, cr.y1, pz0], [px1, cr.y1, pz1]]
          : [[px0, cr.y0, pz0], [px1, cr.y0, pz1], [px1, cr.y1, pz1], [px0, cr.y1, pz0]];
        const us = [r.u0, r.u1, r.u1, r.u0], vs = [r.v1, r.v1, r.v0, r.v0];
        for (let i = 0; i < 4; i++) g.v(x + pts[i][0], y + pts[i][1], z + pts[i][2], ownSky, torch, 1, 1, 1, us[i], vs[i]);
        g.tri2(base, base + 1, base + 2, base, base + 2, base + 3);
      }
    }
  }
}
