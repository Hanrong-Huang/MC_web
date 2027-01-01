// Terrain version 2 (new single-player worlds; see GEN_VERSION).
//
// Version 1 picked a biome per column from two noise fields, which gave small,
// patchwork-like biomes. Here the land is divided into large irregular regions
// (a jittered grid seen through a domain warp); each region takes one biome from
// the climate at its centre, so biomes are hundreds of blocks across, sit beside
// sensible neighbours and have ragged natural borders. Relief stays continuous:
// every region only bends the shared height field, fading in from its border.
//
// WorldGenerator owns the column cache, the shared passes (caves, villages,
// older structures) and calls in here wherever the two versions differ.

import { AQUATIC, B, CORALS, GROUND_COVER, ID_LIMIT, isSolid } from './Blocks';
import { Chunk, CX, CZ, CY } from './Chunk';
import { Simplex2, hash2, hash3, mulberry32, smoothstep, spline } from './Noise';
import type { WorldGenerator } from './WorldGenerator';
import { cherryTree, mapleTree, mapleLeaves, ledgeTree } from './Trees';
import type { TreeSink } from './Trees';

const SEA = 64;
// biome families (WorldGenerator.BIOMES order)
const PLAINS = 0, FOREST = 1, DESERT = 2, SNOW = 3, TAIGA = 4, SWAMP = 5, MOUNTAINS = 6, JUNGLE = 7;
// variants: 0-9 are version 1's, the rest are new
const V_NONE = 0, V_SAVANNA = 1, V_MEADOW = 2, V_BIRCH = 3, V_FLOWER = 4, V_DARK = 5, V_BADLANDS = 6, V_ICE_SPIKES = 7, V_SNOWY_TAIGA = 8, V_OLD_TAIGA = 9;
export const V_CHERRY = 10, V_AUTUMN = 11, V_BAMBOO = 12, V_KARST = 13, V_REEF = 14, V_KELP = 15, V_MUSHROOM = 16, V_LAVENDER = 17, V_HOT = 18, V_LOTUS = 19;
/** biomeLabel() names of the new variants, continuing WorldGenerator's list. */
export const V2_LABELS = ['cherry_grove', 'autumn_forest', 'bamboo_grove', 'karst', 'coral_reef', 'kelp_forest', 'mushroom_island',
  'lavender_fields', 'hot_springs', 'lotus_marsh'];

interface Kind { fam: number; v: number; /** hill height factor */ hill: number; /** how much of a mountain range may rise here */ mount: number }
const K = {
  plains: { fam: PLAINS, v: V_NONE, hill: 0.8, mount: 0.8 }, meadow: { fam: PLAINS, v: V_MEADOW, hill: 1, mount: 1 },
  lavender: { fam: PLAINS, v: V_LAVENDER, hill: 0.75, mount: 0.1 }, savanna: { fam: PLAINS, v: V_SAVANNA, hill: 0.9, mount: 0.7 },
  forest: { fam: FOREST, v: V_NONE, hill: 1, mount: 1 }, birch: { fam: FOREST, v: V_BIRCH, hill: 1, mount: 0.9 },
  flower: { fam: FOREST, v: V_FLOWER, hill: 0.9, mount: 0.6 }, dark: { fam: FOREST, v: V_DARK, hill: 0.8, mount: 0.7 },
  cherry: { fam: FOREST, v: V_CHERRY, hill: 1.15, mount: 0.45 }, autumn: { fam: FOREST, v: V_AUTUMN, hill: 1.1, mount: 0.8 },
  bamboo: { fam: JUNGLE, v: V_BAMBOO, hill: 0.9, mount: 0.3 }, karst: { fam: JUNGLE, v: V_KARST, hill: 0.6, mount: 0 },
  jungle: { fam: JUNGLE, v: V_NONE, hill: 1, mount: 0.6 }, swamp: { fam: SWAMP, v: V_NONE, hill: 0.4, mount: 0 },
  lotus: { fam: SWAMP, v: V_LOTUS, hill: 0.4, mount: 0 }, desert: { fam: DESERT, v: V_NONE, hill: 0.5, mount: 0.25 },
  badlands: { fam: DESERT, v: V_BADLANDS, hill: 0.6, mount: 0 }, taiga: { fam: TAIGA, v: V_NONE, hill: 1.1, mount: 1 },
  oldTaiga: { fam: TAIGA, v: V_OLD_TAIGA, hill: 1, mount: 0.8 }, snowyTaiga: { fam: TAIGA, v: V_SNOWY_TAIGA, hill: 1.1, mount: 1 },
  snow: { fam: SNOW, v: V_NONE, hill: 0.8, mount: 1 }, ice: { fam: SNOW, v: V_ICE_SPIKES, hill: 0.5, mount: 0.2 },
  hot: { fam: TAIGA, v: V_HOT, hill: 0.8, mount: 0.35 },
} satisfies Record<string, Kind>;
type KindName = keyof typeof K;
/** Biome odds by climate: rows cold -> hot, each [max moisture, [kind, weight]...]. */
const CLIMATE: [number, [number, [KindName, number][]][]][] = [
  [0.27, [[2, [['snow', 38], ['snowyTaiga', 30], ['ice', 20], ['hot', 12]]]]],
  [0.42, [
    [0.45, [['taiga', 26], ['meadow', 20], ['hot', 20], ['snowyTaiga', 14], ['plains', 10], ['autumn', 10]]],
    [2, [['taiga', 28], ['oldTaiga', 24], ['autumn', 26], ['hot', 12], ['snowyTaiga', 10]]],
  ]],
  [0.6, [
    [0.42, [['plains', 32], ['lavender', 24], ['meadow', 18], ['birch', 12], ['savanna', 14]]],
    [0.58, [['forest', 24], ['cherry', 22], ['autumn', 18], ['birch', 12], ['flower', 12], ['plains', 18]]],
    [2, [['forest', 18], ['dark', 22], ['cherry', 14], ['bamboo', 18], ['lotus', 16], ['swamp', 8], ['karst', 10]]],
  ]],
  [2, [
    [0.42, [['desert', 40], ['badlands', 38], ['savanna', 22]]],
    [0.58, [['savanna', 32], ['karst', 22], ['bamboo', 14], ['lavender', 12], ['plains', 12], ['flower', 8]]],
    [2, [['jungle', 34], ['karst', 24], ['bamboo', 18], ['lotus', 16], ['swamp', 8]]],
  ]],
];

/** continentalness -> land height: a deep basin, a broad shelf, beaches, inland rise */
const CONT: ReadonlyArray<readonly [number, number]> = [
  [-1, SEA - 34], [-0.6, SEA - 27], [-0.42, SEA - 17], [-0.33, SEA - 10], [-0.22, SEA - 5.5], [-0.16, SEA - 1],
  [-0.12, SEA + 1.6], [-0.02, SEA + 4], [0.18, SEA + 8], [0.45, SEA + 13], [1, SEA + 20],
];

/** Plants that need the block under them (1) or over them (2). */
const ROOTED = new Uint8Array(ID_LIMIT);
/** … and may stand on themselves. */
const STACKS = new Set<number>([B.BAMBOO, B.SUGAR_CANE, B.KELP, B.STALAGMITE]);
for (const id of [...STACKS, ...GROUND_COVER, B.FERN, B.LARGE_GRASS, B.TALL_GRASS, B.LAVENDER, B.RED_TULIP, B.PINK_TULIP, B.YELLOW_TULIP, B.WHITE_TULIP, B.WILD_RICE,
  B.BERRY_BUSH, B.BAMBOO_SHOOT, B.AMETHYST_CLUSTER, B.SEAGRASS]) ROOTED[id] = 1;
for (const id of [B.STALACTITE, B.GLOW_BERRY_VINES]) ROOTED[id] = 2;

interface Region { x: number; z: number; k: Kind; t: number; m: number; h: number }
interface Pillar { x: number; z: number; r: number; h: number; a: number }
interface Mound { x: number; z: number; r: number; n: number; g: number; step: number; a: number }
interface Isle { x: number; z: number; r: number }

const REGION = 460, PILLAR = 21, MOUND = 38, ISLE = 900;

export class TerrainV2 {
  private readonly warpX: Simplex2;
  private readonly warpZ: Simplex2;
  private readonly regions = new Map<number, Region>();
  private readonly pillars = new Map<number, Pillar | null>();
  private readonly mounds = new Map<number, Mound | null>();
  private readonly isles = new Map<number, Isle | null>();
  private readonly S: number;

  // scratch outputs of raw(), read by classify() right after
  private reg!: Region;
  private seaK = 0;
  private isle = 0;
  private pool = 0;

  constructor(private readonly g: WorldGenerator) {
    this.S = g.seed;
    this.warpX = new Simplex2(g.seed ^ 0x3b11);
    this.warpZ = new Simplex2(g.seed ^ 0x72c5);
  }

  // --- climate + regions --------------------------------------------------------

  temperature(x: number, z: number): number {
    const n = this.g.temp.fbm(x * 0.00044, z * 0.00044, 2) * 0.8 + this.g.temp.noise(x * 0.0016 + 170.3, z * 0.0016 - 88.1) * 0.26;
    return Math.max(0, Math.min(1, n * 0.72 + 0.49));
  }

  humidity(x: number, z: number): number {
    const n = this.g.humid.fbm(x * 0.0005, z * 0.0005, 2) * 0.8 + this.g.humid.noise(x * 0.0018 - 61.7, z * 0.0018 + 23.9) * 0.28;
    return Math.max(0, Math.min(1, n * 0.72 + 0.5));
  }

  private region(gx: number, gz: number): Region {
    const key = gx * 65536 + gz;
    let r = this.regions.get(key);
    if (r) return r;
    const S = this.S ^ 0x2e61;
    const x = (gx + 0.14 + hash2(S, gx, gz) * 0.72) * REGION, z = (gz + 0.14 + hash2(S ^ 1, gx, gz) * 0.72) * REGION;
    const t = this.temperature(x, z), m = this.humidity(x, z), h = hash2(S ^ 2, gx, gz);
    const row = CLIMATE.find((c) => t < c[0])![1].find((c) => m < c[0])![1];
    let roll = h * row.reduce((s, e) => s + e[1], 0), k: Kind = K[row[0][0]];
    for (const [name, w] of row) { roll -= w; if (roll <= 0) { k = K[name]; break; } }
    r = { x, z, k, t, m, h: hash2(S ^ 3, gx, gz) };
    if (this.regions.size > 4096) this.regions.clear();
    this.regions.set(key, r);
    return r;
  }

  // the 3x3 regions around the last queried cell (columns of a chunk share them)
  private nGx = 0x7fffffff;
  private nGz = 0;
  private near: Region[] = [];
  /** Region at a column and how deep inside it lies (blocks to the border of a different biome). */
  private regionAt(wx: number, wz: number, ragged: number): number {
    const qx = wx + this.warpX.noise(wx * 0.0052, wz * 0.0052) * 52 + ragged * 9;
    const qz = wz + this.warpZ.noise(wx * 0.0052, wz * 0.0052) * 52 - ragged * 9;
    const gx = Math.floor(qx / REGION), gz = Math.floor(qz / REGION);
    if (gx !== this.nGx || gz !== this.nGz) {
      this.nGx = gx; this.nGz = gz; this.near = [];
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) this.near.push(this.region(gx + dx, gz + dz));
    }
    let best = this.near[0], bd = Infinity;
    for (const r of this.near) { const d = (r.x - qx) ** 2 + (r.z - qz) ** 2; if (d < bd) { bd = d; best = r; } }
    let edge = 999;
    for (const r of this.near) {
      if (r.k === best.k) continue;
      const d = (r.x - qx) ** 2 + (r.z - qz) ** 2;
      const e = (d - bd) / (2 * Math.hypot(r.x - best.x, r.z - best.z) + 1);
      if (e < edge) edge = e;
    }
    this.reg = best;
    return edge;
  }

  // --- height ---------------------------------------------------------------------

  /** Base height of a column (WorldGenerator.rawColumn for version 2). Writes the
   *  climate scratch on the generator and this object's own. */
  raw(wx: number, wz: number, mounds = true): number {
    const g = this.g;
    const cont = g.continent.fbm(wx * 0.00085, wz * 0.00085, 3);
    const ero = g.erosion.fbm(wx * 0.0015, wz * 0.0015, 2) * 0.5 + 0.5;
    const hills = g.hills.fbm(wx * 0.0052, wz * 0.0052, 3);
    const detail = g.detail.noise(wx * 0.034, wz * 0.034) * 0.6;
    const t = this.temperature(wx, wz), m = this.humidity(wx, wz);
    const edge = this.regionAt(wx, wz, detail);
    const reg = this.reg, k = reg.k, w = smoothstep(0, 38, edge);
    const inland = smoothstep(-0.17, 0.06, cont);
    const mix = (a: number, b: number, f: number): number => a + (b - a) * f;

    let h = spline(CONT, cont);
    const hk = mix(0.85, k.hill, w);
    h += (hills * (1.6 + (1 - ero) * 8.5 * (0.25 + 0.75 * inland)) + detail * 0.9) * hk;

    // mountain ranges: low-erosion country, with the crest following ridge lines
    const massif = smoothstep(0.5, 0.73, 1 - ero) * inland * mix(0.6, k.mount, w);
    let peak = 0;
    if (massif > 0) {
      const pv = 1 - Math.abs(g.ridge.fbm(wx * 0.0021, wz * 0.0021, 3));
      peak = massif * (0.16 + 0.84 * pv * pv);
      h += Math.pow(peak, 1.35) * 78;
      if (peak > 0.03) {
        // spurs and gullies running off the crest, finer crags near the top
        const spur = 1 - Math.abs(g.hills.noise(wx * 0.0125 + 311.7, wz * 0.0125 - 57.1));
        const pk = smoothstep(0.03, 0.5, peak);
        h += (spur * spur - 0.42) * 17 * pk;
        h += (1 - Math.abs(g.detail.noise(wx * 0.045 - 71.3, wz * 0.045 + 19.4)) * 2) * 2.6 * pk;
        if (h > 116) h = 116 + (h - 116) * 0.66;
      }
    }

    // --- what each region does to the ground ---
    let pool = 0;
    if (w > 0) {
      switch (k.v) {
        case V_NONE:
          if (k.fam === DESERT) {
            // long crescent dunes marching with the wind
            const ph = wx * 0.034 + wz * 0.021 + g.plateau.noise(wx * 0.006, wz * 0.006) * 3.1;
            const s = 1 - Math.abs(Math.sin(ph));
            const dune = SEA + 5 + inland * 5 + hills * 3 + s * s * 7;
            h = mix(h, dune, w * (1 - smoothstep(0.1, 0.35, peak)) * inland);
          } else if (k.fam === SWAMP) h = mix(h, SEA - 0.3 + hills * 2.2 + detail * 1.7, w * inlandK(cont));
          break;
        case V_LOTUS: h = mix(h, SEA - 0.05 + hills * 2.6 + detail * 1.9, w * inlandK(cont)); break;
        case V_SAVANNA: {
          // table lands: a few broad steps
          const s = (h + 3) / 9, f = s - Math.floor(s);
          h = mix(h, (Math.floor(s) + smoothstep(0.45, 0.8, f)) * 9 - 3, w * 0.7 * smoothstep(SEA + 6, SEA + 12, h));
          break;
        }
        case V_BADLANDS: {
          const mn = g.plateau.fbm(wx * 0.0062 + 40.2, wz * 0.0062 - 17.7, 3);
          const lo = smoothstep(-0.02, 0.09, mn), hi = smoothstep(0.26, 0.34, mn);
          let mesa = SEA + 4 + hills * 1.8 + detail * 0.7;
          mesa += lo * (15 + g.plateau.noise(wx * 0.017, wz * 0.017) * 3) + hi * 15;
          const s = mesa / 5, f = s - Math.floor(s);
          mesa = mix(mesa, (Math.floor(s) + smoothstep(0.45, 0.85, f)) * 5, 0.75);
          if (lo < 0.3) mesa += g.hoodoo(wx, wz) * (1 - lo / 0.3);
          h = mix(h, mesa, smoothstep(0.05, 0.85, w) * inland);
          break;
        }
        case V_KARST: {
          const floor = SEA - 1.1 + hills * 2.4 + detail * 1.5;
          h = mix(h, floor, w * inlandK(cont));
          const kk = smoothstep(0.25, 0.8, w) * smoothstep(-0.2, -0.05, cont);
          if (kk > 0) h = Math.max(h, floor + this.pillarAt(wx, wz) * kk);
          break;
        }
        case V_HOT: {
          h = mix(h, SEA + 5 + inland * 5 + hills * 3, w * inland * 0.85);
          if (mounds && w > 0.45 && cont > -0.05) {
            const r = this.moundColumn(wx, wz, h);
            if (r !== null) { h = r; pool = this.mPool; }
          }
          break;
        }
      }
    }

    // lowland lakes
    if (h < SEA + 16 && k.fam !== DESERT && k.v !== V_KARST && k.v !== V_HOT) {
      const lk = smoothstep(0.52, 0.66, g.lake.fbm(wx * 0.0045, wz * 0.0045, 2)) * (1 - smoothstep(0.08, 0.25, peak)) * smoothstep(SEA + 16, SEA + 8, h);
      if (lk > 0) h += (SEA - 2.5 - lk * 5 - h) * lk;
    }

    // rivers: a wide, gently sloped valley, then a broad channel
    const rn = Math.abs(g.river.fbm(wx * 0.00085, wz * 0.00085, 2));
    let rv = 0;
    if (rn < 0.13) {
      const tame = (1 - smoothstep(0.32, 0.6, peak)) * (pool ? 0 : 1);
      const valley = (1 - smoothstep(0.035, 0.13, rn)) * tame;
      if (valley > 0 && h > SEA + 2) h += (SEA + 2 + (h - SEA - 2) * 0.3 - h) * valley * 0.8;
      if (rn < 0.034) {
        const c = 1 - rn / 0.034;
        rv = c * c * (3 - 2 * c) * tame;
        h += (Math.min(h, SEA - 1 - rv * 4.4) - h) * smoothstep(0, 0.55, rv);
        if (rv > 0.2) pool = 0;
      }
    }

    // mushroom island far out at sea
    this.isle = 0;
    if (cont < -0.24) {
      const is = this.isleAt(Math.floor(wx / ISLE), Math.floor(wz / ISLE));
      if (is) {
        const a = Math.atan2(wz - is.z, wx - is.x);
        const d = Math.hypot(wx - is.x, wz - is.z) / (is.r * (1 + 0.16 * Math.sin(a * 3 + is.x) + 0.09 * Math.sin(a * 5 - is.z)));
        if (d < 1.5) {
          const top = SEA + 11 * smoothstep(1.02, 0.35, d) + hills * 4 * smoothstep(1, 0.5, d) + 2 - 16 * smoothstep(0.9, 1.5, d);
          h = Math.max(h, top);
          this.isle = d < 1.12 ? 1 : 0;
        }
      }
    }

    g.rT = t; g.rM = m; g.rPeak = peak; g.rRv = rv; g.rDetail = detail; g.rBad = k.v === V_BADLANDS ? w : 0; g.rVn = 0;
    this.reg = reg; // (landform lookups above may have moved it)
    this.seaK = cont < -0.15 ? 1 : 0;
    this.pool = pool;
    return Math.min(h, CY - 13);
  }

  /** Height a karst tower adds at this column. */
  private pillarAt(wx: number, wz: number): number {
    const gx = Math.floor(wx / PILLAR), gz = Math.floor(wz / PILLAR);
    let best = 0;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const key = (gx + dx) * 65536 + gz + dz;
      let p = this.pillars.get(key);
      if (p === undefined) {
        const S = this.S ^ 0x6a57, cx = gx + dx, cz = gz + dz, u = hash2(S, cx, cz);
        const tall = hash2(S ^ 3, cx, cz);
        p = u > 0.6 ? null : { x: (cx + 0.2 + hash2(S ^ 1, cx, cz) * 0.6) * PILLAR, z: (cz + 0.2 + hash2(S ^ 2, cx, cz) * 0.6) * PILLAR, r: 3.2 + tall * 2.6 + u * 5.2, h: 14 + tall * 24 + tall * tall * 26, a: u * 40 };
        if (this.pillars.size > 8192) this.pillars.clear();
        this.pillars.set(key, p);
      }
      if (!p) continue;
      const ex = wx + 0.5 - p.x, ez = wz + 0.5 - p.z, d = Math.hypot(ex, ez);
      if (d > p.r * 1.75) continue;
      const a = Math.atan2(ez, ex), q = d / (p.r * (1 + 0.2 * Math.sin(a * 2 + p.a) + 0.12 * Math.sin(a * 5 - p.a)));
      // sheer sides, a rounded crown, and a little rubble around the foot
      const v = q < 1 ? p.h * (1 - 0.3 * q * q * q * q) + Math.sin(ex * 0.9 + p.a) * 1.2 : q < 1.35 ? (1.35 - q) * 12 : 0;
      if (v > best) best = v;
    }
    return best;
  }

  private moundAt(gx: number, gz: number): Mound | null {
    const key = gx * 65536 + gz;
    let m = this.mounds.get(key);
    if (m !== undefined) return m;
    m = null;
    const S = this.S ^ 0x407a;
    if (hash2(S, gx, gz) < 0.72) {
      const r = 8.5 + hash2(S ^ 1, gx, gz) * 5.5;
      const x = Math.floor((gx + 0.5) * MOUND + (hash2(S ^ 2, gx, gz) - 0.5) * (MOUND - 2 * r - 6));
      const z = Math.floor((gz + 0.5) * MOUND + (hash2(S ^ 3, gx, gz) - 0.5) * (MOUND - 2 * r - 6));
      const ground = Math.floor(this.raw(x, z, false));
      if (this.reg.k.v === V_HOT && ground > SEA + 1 && ground < SEA + 26 && this.g.rRv === 0 && this.g.rPeak < 0.3) {
        m = { x, z, r, n: 2 + Math.floor(hash2(S ^ 4, gx, gz) * 2), g: ground, step: hash2(S ^ 5, gx, gz) < 0.5 ? 1 : 2, a: hash2(S ^ 6, gx, gz) * 40 };
      }
    }
    if (this.mounds.size > 4096) this.mounds.clear();
    this.mounds.set(key, m);
    return m;
  }

  private mPool = 0;
  private tier(m: Mound, wx: number, wz: number): number {
    const ex = wx - m.x, ez = wz - m.z, a = Math.atan2(ez, ex);
    const q = Math.hypot(ex, ez) / (m.r * (1 + 0.13 * Math.sin(a * 2 + m.a) + 0.07 * Math.sin(a * 5 - m.a)));
    return q < 1 ? Math.min(m.n - 1, Math.floor((1 - q) * m.n)) : -q;
  }
  /** Travertine terraces: stepped basins, each brim-full behind a thin calcite rim. */
  private moundColumn(wx: number, wz: number, h: number): number | null {
    this.mPool = 0;
    const m = this.moundAt(Math.floor(wx / MOUND), Math.floor(wz / MOUND));
    if (!m) return null;
    const k = this.tier(m, wx, wz);
    if (k < 0) {
      const q = -k;
      return q < 1.7 ? m.g + (h - m.g) * smoothstep(1.1, 1.7, q) : null;
    }
    const top = m.g + 1 + k * m.step;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (this.tier(m, wx + dx, wz + dz) < k) return top + 0.01; // the rim
    this.mPool = top;
    return top - (k === m.n - 1 ? 2 : 1) + 0.01;
  }

  private isleAt(gx: number, gz: number): Isle | null {
    const key = gx * 65536 + gz;
    let s = this.isles.get(key);
    if (s !== undefined) return s;
    s = null;
    const S = this.S ^ 0x5307;
    // look for open sea in a few spots of the square, well inside it
    for (let i = 0; i < 6 && !s; i++) {
      const x = Math.floor(gx * ISLE + 130 + hash2(S ^ i, gx, gz) * (ISLE - 260)), z = Math.floor(gz * ISLE + 130 + hash2(S ^ (i + 16), gx, gz) * (ISLE - 260));
      if (this.g.continent.fbm(x * 0.00085, z * 0.00085, 3) < -0.4) s = { x, z, r: 40 + hash2(S ^ 40, gx, gz) * 26 };
    }
    this.isles.set(key, s);
    return s;
  }

  /** Family, variant and pool level of the column whose raw() was just taken. */
  classify(i: number, h: number, landform: boolean): void {
    const g = this.g, reg = this.reg;
    let b = reg.k.fam, v = reg.k.v;
    const peak = g.cP[i];
    if (this.isle && h > SEA - 6) { b = PLAINS; v = V_MUSHROOM; }
    else if (this.seaK && h < SEA) {
      if (b === SWAMP) b = PLAINS;
      const deep = SEA - h;
      v = reg.t > 0.58 && deep >= 3 && deep <= 22 ? V_REEF : reg.t > 0.27 && reg.h < 0.8 && deep >= 4 ? V_KELP : V_NONE;
    } else if ((peak > 0.4 || h > 100) && v !== V_KARST) { b = g.cT[i] < 0.33 || h > 124 ? SNOW : MOUNTAINS; v = V_NONE; }
    if (landform && v >= V_CHERRY && v !== V_MUSHROOM) v = V_NONE;
    g.cB[i] = b; g.cV[i] = v;
    if (this.pool && !landform) g.cL[i] = -this.pool;
  }

  /** Climate names for columns the shared label code would call plain "ocean" etc., or ''. */
  label(i: number): string {
    const v = this.g.cV[i];
    return v >= V_CHERRY && !(this.g.cR[i] > 0.3 && this.g.cH[i] < SEA) ? V2_LABELS[v - V_CHERRY] : '';
  }

  /** Is this column under water (sea, river, lake or terrace pool)? */
  private flooded(i: number): boolean { return this.g.cH[i] < SEA || this.g.cL[i] < 0; }

  /** Highest cave cell of a dry column: karst towers and spring terraces stay whole. */
  caveRoof(wx: number, wz: number, h: number): number {
    const v = this.g.cV[this.g.slot(wx, wz)];
    return v === V_KARST ? SEA - 12 : v === V_HOT && this.moundGround(wx, wz) < 1.7 ? h - 9 : h;
  }

  /** Nobody builds here: terraces, karst towers, the mushroom island. */
  wild(wx: number, wz: number): boolean {
    const v = this.g.cV[this.g.slot(wx, wz)];
    return v === V_HOT || v === V_KARST || v === V_MUSHROOM;
  }

  // --- tint -------------------------------------------------------------------------

  /** Grass/foliage multiplier: a muted palette per biome, softened across borders.
   *  Water columns answer with the value the water shader reads its colour from
   *  (r - b = turquoise, high b = cold blue, low g = murky). */
  tint(wx: number, wz: number, out: { r: number; g: number; b: number }): void {
    const g = this.g;
    const wet = this.flooded(g.slot(wx, wz));
    let r = 0, gg = 0, b = 0, n = 0;
    for (const [dx, dz, w] of TAPS) {
      const i = g.slot(wx + dx, wz + dz);
      if (this.flooded(i) !== wet) continue;
      const c = wet ? this.waterTint(i) : this.landTint(i);
      r += c[0] * w; gg += c[1] * w; b += c[2] * w; n += w;
    }
    // slow drifts so no hillside is one flat green
    const d = wet ? 0 : g.flora.noise(wx * 0.013 + 7.7, wz * 0.013 - 3.1) * 0.06;
    out.r = (r / n) * (1 + d); out.g = (gg / n) * (1 + d * 0.3); out.b = (b / n) * (1 - d);
  }

  private landTint(i: number): readonly [number, number, number] {
    const v = this.g.cV[i];
    return v ? SOFT_V[v] : SOFT_B[this.g.cB[i]];
  }
  private waterTint(i: number): readonly [number, number, number] {
    const v = this.g.cV[i], b = this.g.cB[i], t = this.g.cT[i];
    if (this.g.cL[i] < 0 || v === V_REEF) return [1.15, 1, 0.38];
    if (v === V_LOTUS) return [0.95, 0.925, 0.6];
    if (v === V_KARST) return [1.05, 0.985, 0.46];
    if (b === SWAMP) return [0.86, 0.88, 0.5];
    if (v === V_KELP) return [0.92, 0.985, 0.74];
    if (b === SNOW || t < 0.3) return [0.8, 1, 0.98];
    return t > 0.58 ? [1.08, 1, 0.55] : [0.95, 1, 0.74];
  }

  // --- surface -------------------------------------------------------------------------

  /** Overrides on top of the shared surface rule (which has just run). */
  surface(wx: number, wz: number): void {
    const g = this.g, i = g.slot(wx, wz);
    const h = g.cH[i], b = g.cB[i], v = g.cV[i], t = g.cT[i], peak = g.cP[i];
    g.sStrata = false;
    if (g.cF[i] !== 0 && h >= SEA) return;
    const pat = g.patch.noise(wx * 0.07, wz * 0.07), r = hash2(this.S ^ 0x5e0d, wx, wz);
    const set = (top: number, fill: number, depth = 3, under = B.STONE, underDepth = 0): void => {
      g.sTop = top; g.sFill = fill; g.sDepth = depth; g.sUnder = under; g.sUnderDepth = underDepth; g.sBands = false;
    };
    if (g.cL[i] < 0) { set(r < 0.05 ? B.STEAM_VENT : B.CALCITE, B.CALCITE, 6); return; }

    if (h < SEA) {
      if (v === V_REEF) set(pat > 0.55 ? B.GRAVEL : B.SAND, B.SAND, 3, B.SANDSTONE, 2);
      else if (v === V_KELP) { if (pat > 0.42) set(r < 0.4 ? B.ANDESITE : r < 0.7 ? B.STONE : B.GRAVEL, B.STONE); else if (pat > 0) set(B.GRAVEL, B.GRAVEL, 2); }
      else if (v === V_LOTUS || b === SWAMP) set(pat > 0.45 ? B.CLAY : B.MUD, pat > 0.45 ? B.CLAY : B.MUD, 3);
      else if (v === V_KARST) set(pat > 0.35 ? B.GRAVEL : pat < -0.35 ? B.LIMESTONE : B.SAND, B.LIMESTONE, 8);
      else if (g.cR[i] > 0.05) {
        // river beds: gravel in the current, sand toward the banks, clay in the bends
        const c = g.cR[i];
        if (pat < -0.32) set(B.CLAY, B.CLAY, 2); else if (c > 0.55 + pat * 0.3) set(r < 0.12 ? B.ANDESITE : B.GRAVEL, B.GRAVEL, 2); else set(r < 0.06 ? B.GRAVEL : B.SAND, B.SAND, 2);
      } else if (h < SEA - 16 && pat > 0) set(r < 0.3 ? B.TUFF : B.GRAVEL, B.GRAVEL, 2);
      return;
    }
    const slope = g.slopeAt(wx, wz, h), drop = g.sDrop;
    switch (v) {
      case V_KARST: {
        const wall = slope >= 4, tower = h > SEA + 7;
        const top = wall ? (pat > 0.1 && r < 0.75 ? B.MOSS_BLOCK : B.LIMESTONE) : tower && r < 0.3 ? B.MOSS_BLOCK : h <= SEA + 1 && pat > 0.2 ? B.SAND : B.GRASS;
        set(top, tower ? B.LIMESTONE : B.DIRT, tower ? h - SEA + 7 : 3, B.LIMESTONE, 6);
        return;
      }
      case V_MUSHROOM:
        if (h <= SEA + 1 && pat > -0.2) set(B.SAND, B.SAND); else set(slope >= 4 ? B.STONE : B.MYCELIUM, B.DIRT);
        return;
      case V_LOTUS: set(h <= SEA && pat < 0.25 ? B.MUD : pat > 0.5 ? B.MOSS_BLOCK : B.GRASS, B.MUD); return;
      case V_HOT:
        if (g.sTop === B.GRASS || g.sTop === B.SNOW_GRASS) {
          const q = this.moundGround(wx, wz);
          if (q < 1.12) set(B.CALCITE, B.CALCITE, 5);
          else if (q < 1.42 + pat * 0.22) set(r < 0.035 ? B.STEAM_VENT : pat > 0.25 ? B.TUFF : B.CALCITE, B.CALCITE, 3);
          else if (pat > 0.6) set(r < 0.04 ? B.STEAM_VENT : B.TUFF, B.CALCITE, 3);
          else if (pat < -0.5 && slope <= 1) set(B.MOSS_BLOCK, B.DIRT);
        }
        return;
      case V_BAMBOO: if (g.sTop === B.GRASS && pat > 0.22) g.sTop = pat > 0.5 ? B.MOSS_BLOCK : r < 0.5 ? B.DIRT : B.GRASS; return;
      case V_AUTUMN: if (g.sTop === B.GRASS && pat > 0.5 && slope <= 1) g.sTop = r < 0.6 ? B.DIRT : B.GRASS; return;
      case V_BADLANDS:
        if (h <= SEA + 1) set(B.RED_SAND, B.RED_SAND, 3, B.RED_SANDSTONE, 3);
        else if (g.sTop === B.GRASS && r < 0.4) g.sTop = B.RED_SAND;
        return;
    }
    if (b === DESERT) return;
    // rocky shores in cold country
    if (h <= SEA + 1 && t < 0.36 && (g.sTop === B.SAND || g.sTop === B.GRAVEL)) { set(pat > 0 ? B.GRAVEL : r < 0.3 ? B.ANDESITE : B.GRAVEL, B.GRAVEL); return; }
    if (peak <= 0.22 && h < SEA + 26) return;

    // --- alpine: turf, scree, layered cliffs, snow ---
    const snowLine = 109 + (t - 0.45) * 62 + pat * 5;
    const steep = slope >= 4 || (slope === 3 && h > SEA + 22);
    const settles = drop <= 1 || (drop === 2 && pat > 0);
    g.sStrata = true;
    if (h >= snowLine && settles && !steep) { set(B.SNOW_BLOCK, B.STONE, 2); g.sStrata = true; return; }
    if (steep) { set(this.rockRow(h, wx, wz), B.STONE, 6); g.sStrata = true; return; }
    const rockLine = 92 + (t - 0.5) * 14 + pat * 8;
    if (h >= rockLine || b === SNOW) {
      if (b === SNOW && settles) { set(B.SNOW_BLOCK, B.STONE, 2); g.sStrata = true; return; }
      // scree fans on the easier ground between cliffs
      set(pat > 0.25 ? (r < 0.65 ? B.GRAVEL : B.COBBLE) : pat < -0.45 && h < rockLine + 8 ? B.GRASS : this.rockRow(h, wx, wz), B.STONE, 3);
      g.sStrata = true;
      return;
    }
    if (g.sTop === B.STONE || g.sTop === B.COBBLE) g.sTop = this.rockRow(h, wx, wz);
    else if (g.sTop === B.GRASS && slope >= 2 && pat > 0.45) g.sTop = r < 0.5 ? B.GRAVEL : B.ANDESITE;
    if (g.sFill === B.DIRT && slope >= 2) g.sFill = B.STONE;
  }

  /** How far (in mound radii) the nearest hot-spring mound of this square is. */
  private moundGround(wx: number, wz: number): number {
    const m = this.moundAt(Math.floor(wx / MOUND), Math.floor(wz / MOUND));
    if (!m) return 9;
    const k = this.tier(m, wx, wz);
    return k < 0 ? -k : 0;
  }

  // mountain strata: a seeded stack of beds, gently folded across the range
  private beds: Uint16Array | null = null;
  rockRow(y: number, wx: number, wz: number): number {
    if (!this.beds) {
      const rnd = mulberry32(this.S ^ 0x57a7), tab = new Uint16Array(96);
      let k = 0, last = -1;
      const layers: [number, number, number][] = [[B.STONE, 5, 7], [B.ANDESITE, 3, 5], [B.TUFF, 3, 4], [B.STONE, 4, 6], [B.ANDESITE, 4, 4], [B.LIMESTONE, 2, 2], [B.CALCITE, 1, 1]];
      while (k < 96) {
        let j = Math.floor(rnd() * layers.length);
        if (j === last) j = (j + 1) % layers.length;
        last = j;
        for (let n = layers[j][1] + Math.floor(rnd() * layers[j][2]); n > 0 && k < 96; n--) tab[k++] = layers[j][0];
      }
      this.beds = tab;
    }
    if (wx !== this.foldX || wz !== this.foldZ) {
      this.foldX = wx; this.foldZ = wz;
      this.fold = Math.round(this.g.detail.noise(wx * 0.009, wz * 0.009) * 7 + this.g.detail.noise(wx * 0.05 + 9, wz * 0.05) * 1.8 + wx * 0.06);
    }
    return this.beds[(((y + this.fold) % 96) + 96) % 96];
  }
  private foldX = 0x7fffffff;
  private foldZ = 0;
  private fold = 0;

  // --- underground ------------------------------------------------------------------------

  private kx = 0x7fffffff;
  private ky = 0;
  private kz = 0;
  private kid = 0;
  /** Plain rock of the deep column: tuff low down, andesite and calcite pockets. */
  rock(wx: number, y: number, wz: number): number {
    const cx = wx >> 3, cy = Math.floor(y / 6), cz = wz >> 3;
    if (cx !== this.kx || cy !== this.ky || cz !== this.kz) {
      this.kx = cx; this.ky = cy; this.kz = cz;
      const r = hash3(this.S ^ 0x70cc, cx, cy, cz);
      this.kid = y < 20 && r < 0.3 ? B.TUFF : r < 0.07 ? B.ANDESITE : r > 0.985 ? B.CALCITE : B.STONE;
    }
    if (this.kid === B.STONE) return B.STONE;
    // rounded lump inside its cell, with a crumbly edge
    const dx = (wx & 7) - 3.5, dy = (y - cy * 6 - 2.5) * 1.3, dz = (wz & 7) - 3.5;
    return dx * dx + dy * dy + dz * dz < 13 + hash3(this.S ^ 0x70cd, wx, y, wz) * 7 ? this.kid : B.STONE;
  }

  /** Ore hosted by a 4x4x4 cell (WorldGenerator.pickOre for version 2). */
  ore(cx: number, cy: number, cz: number): number {
    const y = cy * 4 + 2, roll = hash3(this.S ^ 0x0e51, cx, cy, cz);
    let acc = 0;
    if (y <= 30 && roll < (acc += 0.022)) return B.DIAMOND_ORE;
    if (y >= 4 && y <= 56 && roll < (acc += 0.028)) return B.GOLD_ORE;
    if (y >= 6 && y <= 44 && roll < (acc += 0.03)) return B.LAPIS_ORE;
    if (y >= 8 && y <= 64 && roll < (acc += 0.045)) return B.AMETHYST_ORE;
    if (y > 58 && roll < acc + 0.075 && this.g.mountainFactor(cx * 4 + 2, cz * 4 + 2) > 0.28) return B.EMERALD_ORE;
    if (y >= 26 && y <= 104 && roll < (acc += 0.075)) return B.COPPER_ORE;
    if (y >= 6 && y <= 100 && roll < (acc += 0.085)) return B.IRON_ORE;
    if (y >= 20 && y <= 140 && roll < (acc += 0.11)) return B.COAL_ORE;
    return 0;
  }

  /** Dress the caves of one finished column: lush, dripstone or lichen regions. */
  caves(chunk: Chunk, x: number, z: number, wx: number, wz: number, h: number): void {
    const g = this.g;
    const ln = g.lush.noise(wx * 0.0105 + 77.1, wz * 0.0105 - 31.9), ds = g.patch.noise(wx * 0.0082 - 13.7, wz * 0.0082 + 51.3);
    const lush = ln > 0.3 && g.cM[g.slot(wx, wz)] > 0.4, drip = !lush && ds > 0.32, lichen = !lush && ds < -0.3;
    if (!lush && !drip && !lichen) return;
    const S = this.S ^ 0x1c5a, top = Math.min(h - 6, 100);
    const rocky = (id: number): boolean => id === B.STONE || id === B.DIRT || id === B.GRAVEL || id === B.TUFF || id === B.ANDESITE || id === B.CALCITE;
    for (let y = 9; y < top; y++) {
      if (chunk.get(x, y, z) !== B.AIR) continue;
      const below = chunk.get(x, y - 1, z), above = chunk.get(x, y + 1, z);
      const r = rocky(below) || rocky(above) ? hash3(S, wx, y, wz) : 1;
      if (lush) {
        if (rocky(below)) {
          chunk.setRaw(x, y - 1, z, B.MOSS_BLOCK);
          if (r < 0.42 && above === B.AIR) chunk.setRaw(x, y, z, r < 0.16 ? B.MOSS_CARPET : r < 0.28 ? B.TALL_GRASS : r < 0.37 ? B.FERN : B.LARGE_GRASS);
        }
        if (rocky(above)) {
          const q = hash3(S ^ 1, wx, y, wz);
          if (q < 0.26) {
            const id = q < 0.075 ? B.GLOW_BERRY_VINES : B.VINES, len = 1 + Math.floor(hash3(S ^ 2, wx, y, wz) * 5);
            for (let k = 0; k < len && chunk.get(x, y - k, z) === B.AIR; k++) chunk.setRaw(x, y - k, z, id);
          }
        }
      } else if (drip) {
        if (rocky(below)) {
          if (hash3(S ^ 5, wx, y - 1, wz) < 0.75) chunk.setRaw(x, y - 1, z, B.DRIPSTONE_BLOCK);
          if (r < 0.15) for (let k = 0; k < 1 + (r < 0.06 ? 1 : 0) + (r < 0.02 ? 1 : 0) && chunk.get(x, y + k, z) === B.AIR; k++) chunk.setRaw(x, y + k, z, B.STALAGMITE);
        }
        if (rocky(above) || above === B.DRIPSTONE_BLOCK) {
          if (hash3(S ^ 5, wx, y + 1, wz) < 0.75) chunk.setRaw(x, y + 1, z, B.DRIPSTONE_BLOCK);
          const q = hash3(S ^ 3, wx, y, wz);
          if (q < 0.17) for (let k = 0; k < 1 + (q < 0.09 ? 1 : 0) + (q < 0.035 ? 1 : 0) && chunk.get(x, y - k, z) === B.AIR; k++) chunk.setRaw(x, y - k, z, B.STALACTITE);
        }
      } else if (r < 0.085) chunk.setRaw(x, y, z, B.GLOW_LICHEN);
    }
  }

  // --- plants ----------------------------------------------------------------------------------

  /** Sink that clips a tree to the chunk being built. */
  private sink(chunk: Chunk): TreeSink {
    return { put: (x, y, z, id) => this.g.put(chunk, x, y, z, id), leaf: (x, y, z, id) => this.g.putIfAir(chunk, x, y, z, id) };
  }

  /** Trees of the new biomes; false = this column belongs to the shared planter. */
  plant(chunk: Chunk, wx: number, wz: number, r: number): boolean {
    const g = this.g, i = g.slot(wx, wz), v = g.cV[i], h = g.cH[i];
    if (v < V_CHERRY) return g.cB[i] !== SWAMP && h < SEA; // (sea-floor columns grow nothing)
    if (v === V_REEF || v === V_KELP || h < SEA || g.cL[i] < 0 || h > 134) return true;
    const dens = smoothstep(-0.55, 0.55, g.flora.noise(wx * 0.011, wz * 0.011));
    const chance = v === V_CHERRY ? 0.0105 * (0.35 + dens) : v === V_AUTUMN ? 0.03 * (0.3 + dens) : v === V_BAMBOO ? 0.006 : v === V_KARST ? 0.05
      : v === V_MUSHROOM ? 0.011 : v === V_LAVENDER ? 0.0012 : v === V_HOT ? 0.013 * (0.3 + dens) : 0.011;
    if (r >= chance) return true;
    g.surfaceRule(wx, wz);
    const top = g.sTop;
    if (top !== B.GRASS && top !== B.SNOW_GRASS && top !== B.DIRT && top !== B.MOSS_BLOCK && top !== B.MYCELIUM && top !== B.MUD) return true;
    if (g.inVillage(wx, wz, 5) || g.nearLandmark(wx, wz, 6)) return true;
    const q = hash2(this.S ^ 0x8888, wx, wz), q2 = hash2(this.S ^ 0x8889, wx, wz), y = h + 1, s = this.sink(chunk);
    switch (v) {
      case V_CHERRY: if (q < 0.08) g.placeBush(chunk, wx, y, wz, B.CHERRY_LOG, B.CHERRY_LEAVES, q2); else cherryTree(s, this.S, wx, y, wz, q2); break;
      case V_AUTUMN: {
        const leaves = mapleLeaves(g.flora.noise(wx * 0.02 + 400, wz * 0.02 - 400), hash2(this.S ^ 0x888a, wx, wz));
        if (q < 0.1) g.placeBush(chunk, wx, y, wz, B.MAPLE_LOG, leaves, q2);
        else if (q < 0.15) g.placeSpruce(chunk, wx, y, wz, 7 + Math.floor(q2 * 4), false);
        else mapleTree(s, this.S, wx, y, wz, q2, leaves);
        break;
      }
      case V_BAMBOO: if (q < 0.7) g.placeBush(chunk, wx, y, wz, B.JUNGLE_LOG, B.BAMBOO_LEAVES, q2); else g.placeTree(chunk, wx, y, wz, 6 + Math.floor(q2 * 3), B.LOG, B.LEAVES); break;
      case V_KARST:
        if (g.slopeAt(wx, wz, h) > 3) break;
        if (h > SEA + 9) { if (r < 0.03) ledgeTree(s, this.S, wx, y, wz, q2); else g.placeBush(chunk, wx, y, wz, B.LOG, B.LEAVES, q2); }
        else if (r < 0.018) { if (q < 0.5) g.placeTree(chunk, wx, y, wz, 5 + Math.floor(q2 * 3), B.LOG, B.LEAVES); else g.placeBush(chunk, wx, y, wz, B.JUNGLE_LOG, B.JUNGLE_LEAVES, q2); }
        break;
      case V_MUSHROOM: g.placeHugeMushroom(chunk, wx, y, wz, q2); break;
      case V_LAVENDER: if (q < 0.5) g.placeTree(chunk, wx, y, wz, 5 + Math.floor(q2 * 3), B.BIRCH_LOG, B.BIRCH_LEAVES); else g.placeBigOak(chunk, wx, y, wz, q2); break;
      case V_HOT: if (this.moundGround(wx, wz) > 1.6) g.placeSpruce(chunk, wx, y, wz, 7 + Math.floor(q2 * 5), q > 0.6); break;
      case V_LOTUS: g.placeSwampTree(chunk, wx, y, wz, 5 + Math.floor(q2 * 3)); break;
    }
    return true;
  }

  /** Ground cover and water plants of one column of this chunk; false = let the shared rules decorate it. */
  cover(chunk: Chunk, x: number, z: number, wx: number, wz: number): boolean {
    const g = this.g, i = g.slot(wx, wz), h = g.cH[i], v = g.cV[i], b = g.cB[i];
    if (h > CY - 12) return true;
    const r = hash2(this.S ^ 0xf10a, wx, wz), r2 = hash2(this.S ^ 0xf11a, wx, wz);
    const surface = chunk.get(x, h, z), over = chunk.get(x, h + 1, z);
    if (g.cL[i] < 0) return true;
    if (h < SEA) {
      if (over === B.WATER && surface !== B.AIR && surface !== B.WATER) this.underwater(chunk, x, z, wx, wz, h, v, b, i, r, r2);
      return true;
    }
    if (over !== B.AIR) return true;
    const put = (id: number): void => chunk.setRaw(x, h + 1, z, id);
    const grass = surface === B.GRASS, soft = grass || surface === B.MOSS_BLOCK || surface === B.DIRT || surface === B.MUD;
    // the waterline: rice in the marshes, cane elsewhere (shared rule)
    if (h === SEA && soft && r2 < (v === V_LOTUS ? 0.55 : b === SWAMP || v === V_KARST ? 0.28 : 0) && this.byWater(wx, wz)) { put(B.WILD_RICE); return true; }
    switch (v) {
      case V_CHERRY: {
        if (!grass) return false;
        const drift = g.flora.noise(wx * 0.045 + 60, wz * 0.045 - 60);
        if (r < 0.2 + drift * 0.28) put(B.PINK_PETALS);
        else if (r2 < 0.09) put(B.TALL_GRASS); else if (r2 < 0.115) put(B.PINK_TULIP); else if (r2 < 0.13) put(B.WHITE_TULIP); else if (r2 < 0.145) put(B.FERN); else if (r2 < 0.155) put(B.OXEYE_DAISY);
        return true;
      }
      case V_AUTUMN: {
        if (!soft) return false;
        const drift = g.flora.noise(wx * 0.05 - 90, wz * 0.05 + 90);
        if (r < 0.2 + drift * 0.22) put(B.LEAF_LITTER);
        else if (!grass) return true;
        else if (r2 < 0.1) put(B.TALL_GRASS); else if (r2 < 0.15) put(B.FERN); else if (r2 < 0.158) put(B.BERRY_BUSH); else if (r2 < 0.161) put(B.PUMPKIN);
        else if (r2 < 0.169) put(r < 0.6 ? B.BROWN_MUSHROOM : B.RED_MUSHROOM); else if (r2 < 0.185) put(B.LARGE_GRASS);
        return true;
      }
      case V_BAMBOO: {
        if (!soft) return false;
        const den = smoothstep(-0.45, 0.35, g.flora.noise(wx * 0.021 + 33, wz * 0.021 - 71));
        if (r < 0.17 * den && !g.inVillage(wx, wz, 3) && !g.nearLandmark(wx, wz, 2) && this.gentle(wx, wz, h)) {
          const n = 7 + Math.floor(r2 * 5 + den * 4);
          for (let k = 1; k <= n && chunk.get(x, h + k, z) === B.AIR; k++) chunk.setRaw(x, h + k, z, B.BAMBOO);
        } else if (r2 < 0.012) put(B.BAMBOO_SHOOT); else if (r2 < 0.09) put(B.FERN); else if (r2 < 0.14) put(B.LARGE_GRASS); else if (r2 < 0.24) put(B.TALL_GRASS);
        else if (r2 < 0.29) put(B.MOSS_CARPET); else if (r2 < 0.296) put(B.BROWN_MUSHROOM);
        return true;
      }
      case V_KARST:
        this.wallVines(chunk, x, z, h);
        if (!soft || chunk.get(x, h + 1, z) !== B.AIR) return true;
        if (r2 < 0.16) put(B.TALL_GRASS); else if (r2 < 0.27) put(B.FERN); else if (r2 < 0.35) put(B.LARGE_GRASS); else if (r2 < 0.36) put(B.ALLIUM); else if (r2 < 0.4) put(B.MOSS_CARPET);
        return true;
      case V_LAVENDER: {
        if (!grass) return false;
        this.flowerField(wx, wz, r, r2, put);
        return true;
      }
      case V_MUSHROOM:
        if (surface === B.MYCELIUM) { if (r < 0.035) put(B.BROWN_MUSHROOM); else if (r < 0.065) put(B.RED_MUSHROOM); }
        return true;
      case V_HOT:
        if (!soft) return true;
        if (r2 < 0.09) put(B.FERN); else if (r2 < 0.18) put(B.TALL_GRASS); else if (r2 < 0.21) put(B.LARGE_GRASS); else if (r2 < 0.217) put(B.BERRY_BUSH); else if (r2 < 0.25) put(B.MOSS_CARPET);
        return true;
      case V_LOTUS:
        if (!soft) return true;
        if (surface === B.MUD) { if (r2 < 0.12) put(B.FERN); return true; }
        if (r2 < 0.2) put(B.TALL_GRASS); else if (r2 < 0.36) put(B.LARGE_GRASS); else if (r2 < 0.42) put(B.FERN); else if (r2 < 0.435) put(B.ALLIUM); else if (r2 < 0.45) put(B.CORNFLOWER);
        return true;
    }
    if (!grass) return false;
    // a little more in the old biomes: ferns, tall grass, berries, tulips
    if (b === TAIGA) { if (r2 < 0.11) { put(r2 < 0.09 ? B.FERN : r2 < 0.1 ? B.LARGE_GRASS : r2 < 0.107 ? B.BERRY_BUSH : B.FERN); return true; } }
    else if (b === FOREST || b === JUNGLE) { if (r2 < 0.055) { put(r2 < 0.04 ? B.FERN : r2 < 0.051 ? B.LARGE_GRASS : B.BERRY_BUSH); return true; } }
    else if (b === PLAINS || b === MOUNTAINS) {
      const lg = v === V_SAVANNA ? 0.12 : v === V_MEADOW ? 0.05 : 0.03;
      if (r2 < lg) { put(B.LARGE_GRASS); return true; }
      if (r2 > 0.994 && v !== V_SAVANNA) { put(r < 0.3 ? B.RED_TULIP : r < 0.6 ? B.YELLOW_TULIP : r < 0.8 ? B.PINK_TULIP : B.WHITE_TULIP); return true; }
    }
    return false;
  }

  private gentle(wx: number, wz: number, h: number): boolean {
    return Math.abs(this.g.heightAt(wx + 1, wz) - h) < 4 && Math.abs(this.g.heightAt(wx, wz + 1) - h) < 4;
  }
  private byWater(wx: number, wz: number): boolean {
    const g = this.g;
    return g.heightAt(wx + 1, wz) < SEA || g.heightAt(wx - 1, wz) < SEA || g.heightAt(wx, wz + 1) < SEA || g.heightAt(wx, wz - 1) < SEA;
  }

  /** Farmed-looking rows of lavender, with tulip fields in bands of colour. */
  private flowerField(wx: number, wz: number, r: number, r2: number, put: (id: number) => void): void {
    const f = this.g.flora, field = f.noise(wx * 0.0085 + 500, wz * 0.0085 - 500);
    if (field < -0.6) { // the wild edges between fields
      if (r2 < 0.24) put(B.TALL_GRASS); else if (r2 < 0.3) put(B.LARGE_GRASS); else if (r2 < 0.33) put(B.POPPY); else if (r2 < 0.36) put(B.CORNFLOWER); else if (r2 < 0.4) put(B.OXEYE_DAISY);
      return;
    }
    const tulips = f.noise(wx * 0.006 - 210, wz * 0.006 + 90) > 0.2;
    const s = (tulips ? wx * 0.94 + wz * 0.34 : wx * 0.42 + wz * 0.91) + f.noise(wx * 0.016, wz * 0.016) * 5;
    const row = Math.floor(s / (tulips ? 6 : 4)), u = s - row * (tulips ? 6 : 4);
    if (u < 1) { if (r2 < 0.12) put(B.TALL_GRASS); return; } // a walkable furrow
    if (r > 0.93) return;
    put(tulips ? [B.RED_TULIP, B.YELLOW_TULIP, B.PINK_TULIP, B.WHITE_TULIP][((row % 4) + 4) % 4] : B.LAVENDER);
  }

  private underwater(chunk: Chunk, x: number, z: number, wx: number, wz: number, h: number, v: number, b: number, i: number, r: number, r2: number): void {
    const depth = SEA - h, put = (id: number): void => chunk.setRaw(x, h + 1, z, id);
    const thick = this.g.flora.noise(wx * 0.045 - 17, wz * 0.045 + 29);
    const marsh = v === V_LOTUS || b === SWAMP || v === V_KARST;
    if (marsh) {
      const pads = (v === V_LOTUS ? 0.3 : 0.1) + thick * 0.24;
      if (depth <= 5 && r < pads && chunk.get(x, SEA + 1, z) === B.AIR) chunk.setRaw(x, SEA + 1, z, r < pads * 0.26 ? B.LOTUS_FLOWER : B.LOTUS_PAD);
      if (r2 < 0.16) put(B.SEAGRASS);
      return;
    }
    switch (v) {
      case V_REEF: {
        if (r < 0.2 + thick * 0.14) { put(B.SEAGRASS); return; }
        const c = this.g.flora.noise(wx * 0.05 + 230, wz * 0.05 - 230);
        if (r2 < 0.1) put(CORALS[Math.min(4, Math.floor((c + 1) * 2.5))][1]); else if (r2 < 0.125 && depth > 1) put(B.SEA_PICKLE);
        return;
      }
      case V_KELP:
        if (depth >= 5 && thick > -0.3 && r < 0.12 + thick * 0.3) {
          const n = Math.min(depth - 2, 3 + Math.floor(r2 * 16));
          for (let k = 1; k <= n; k++) chunk.setRaw(x, h + k, z, B.KELP);
        } else if (r2 < 0.3) put(B.SEAGRASS);
        return;
      default:
        if (depth < 2 && r2 > 0.06) return;
        if (this.g.cR[i] > 0.05 ? r2 < 0.1 + thick * 0.14 : r2 < 0.1 + thick * 0.16) put(B.SEAGRASS);
        else if (depth >= 7 && depth < 22 && r < 0.012 && this.g.cR[i] < 0.05) for (let k = 1; k <= Math.min(depth - 2, 3 + Math.floor(r2 * 6)); k++) chunk.setRaw(x, h + k, z, B.KELP);
    }
  }

  /** Curtains of vine down the karst towers, only against rock of this very chunk. */
  private wallVines(chunk: Chunk, x: number, z: number, h: number): void {
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, nz = z + dz;
      if (nx < 0 || nx > 15 || nz < 0 || nz > 15) continue;
      const wx = chunk.cx * CX + x, wz = chunk.cz * CZ + z, nh = this.g.heightAt(wx + dx, wz + dz);
      if (nh - h < 6) continue;
      const q = hash3(this.S ^ 0x71e5, wx, dx + dz * 2, wz);
      if (q > 0.34) continue;
      const len = 4 + Math.floor((q / 0.34) * Math.min(26, nh - h - 3));
      const solid = (y: number): boolean => { const id = chunk.get(nx, y, nz); return id === B.LIMESTONE || id === B.MOSS_BLOCK || id === B.GRASS || id === B.DIRT; };
      let y = nh - Math.floor(hash3(this.S ^ 0x71e6, wx, 0, wz) * 5);
      if (!solid(y)) continue;
      for (let k = 0; k < len && y > h + 1 && chunk.get(x, y, z) === B.AIR; k++, y--) chunk.setRaw(x, y, z, B.VINES);
      return;
    }
  }

  // --- features drawn after the columns ----------------------------------------------------------

  /** Corals and crystal caverns. World-keyed cells, so neighbouring chunks agree. */
  decorate(chunk: Chunk, bx: number, bz: number): void {
    this.corals(chunk, bx, bz);
    const CELL = 104;
    for (let gz = Math.floor((bz - 16) / CELL); gz <= Math.floor((bz + 31) / CELL); gz++) {
      for (let gx = Math.floor((bx - 16) / CELL); gx <= Math.floor((bx + 31) / CELL); gx++) this.cavern(chunk, bx, bz, gx, gz, CELL);
    }
  }

  private corals(chunk: Chunk, bx: number, bz: number): void {
    const g = this.g, S = this.S ^ 0xc07a, C = 8;
    let any = false;
    for (const [dx, dz] of [[-4, -4], [20, -4], [-4, 20], [20, 20], [8, 8]]) if (g.cV[g.slot(bx + dx, bz + dz)] === V_REEF) any = true;
    if (!any) return;
    const wet = (x: number, y: number, z: number, id: number): void => {
      const lx = x - bx, lz = z - bz;
      if (lx < 0 || lx > 15 || lz < 0 || lz > 15 || y >= SEA) return;
      if (chunk.get(lx, y, lz) === B.WATER) chunk.setRaw(lx, y, lz, id);
    };
    for (let gz = Math.floor((bz - 5) / C); gz <= Math.floor((bz + 20) / C); gz++) {
      for (let gx = Math.floor((bx - 5) / C); gx <= Math.floor((bx + 20) / C); gx++) {
        const u = hash2(S, gx, gz);
        if (u > 0.72) continue;
        const px = gx * C + 1 + Math.floor(hash2(S ^ 1, gx, gz) * 6), pz = gz * C + 1 + Math.floor(hash2(S ^ 2, gx, gz) * 6);
        if (g.cV[g.slot(px, pz)] !== V_REEF) continue;
        const y0 = g.heightAt(px, pz) + 1, room = SEA - 2 - y0;
        if (room < 1) continue;
        // colours run in drifts, with the odd stranger mixed in
        const c = hash2(S ^ 3, gx, gz) < 0.35 ? hash2(S ^ 4, gx, gz) * 5 : (g.flora.noise(px * 0.03 + 91, pz * 0.03 - 17) + 1) * 2.5;
        const id = CORALS[Math.max(0, Math.min(4, Math.floor(c)))][0], v = hash2(S ^ 5, gx, gz);
        if (u < 0.26) { // brain coral
          const r = 1.3 + v * 1.7, R = Math.ceil(r);
          for (let dy = -1; dy <= Math.min(R, room); dy++) for (let dx = -R; dx <= R; dx++) for (let dz = -R; dz <= R; dz++) if (dx * dx + dy * dy * 1.5 + dz * dz <= r * r) wet(px + dx, y0 + dy, pz + dz, id);
        } else if (u < 0.5) { // branching coral
          const H = Math.min(room, 2 + Math.floor(v * 4));
          for (let k = 0; k <= H; k++) wet(px, y0 + k, pz, id);
          for (let a = 0; a < 4; a++) {
            const q = hash3(S ^ 6, gx, a, gz), [dx, dz] = [[1, 0], [-1, 0], [0, 1], [0, -1]][a];
            const from = Math.floor(q * Math.max(1, H - 1)), n = 1 + Math.floor(q * 2.4);
            for (let k = 1; k <= n; k++) wet(px + dx * k, y0 + from + (k >> 1), pz + dz * k, id);
            for (let k = 1; k <= 1 + (q > 0.5 ? 1 : 0) && from + (n >> 1) + k <= room; k++) wet(px + dx * n, y0 + from + (n >> 1) + k, pz + dz * n, id);
          }
        } else { // table coral
          const H = Math.min(room, 2 + Math.floor(v * 3)), r = 1.8 + v * 1.6, R = Math.ceil(r);
          for (let k = 0; k < H; k++) wet(px, y0 + k, pz, id);
          for (let dx = -R; dx <= R; dx++) for (let dz = -R; dz <= R; dz++) if (Math.hypot(dx, dz) <= r && hash2(S ^ 7, px + dx, pz + dz) < 0.9) wet(px + dx, y0 + H, pz + dz, id);
        }
      }
    }
    // fans, grass and pickles settle on whatever coral ended up in this chunk
    for (let z = 0; z < CZ; z++) for (let x = 0; x < CX; x++) {
      if (g.cV[g.slot(bx + x, bz + z)] !== V_REEF) continue;
      for (let y = g.heightAt(bx + x, bz + z) + 1; y < SEA - 1; y++) {
        const at = chunk.get(x, y, z);
        if (at < B.PINK_CORAL_BLOCK || at > B.BLUE_CORAL_BLOCK || chunk.get(x, y + 1, z) !== B.WATER) continue;
        const q = hash3(S ^ 8, bx + x, y, bz + z);
        if (q < 0.42) chunk.setRaw(x, y + 1, z, q < 0.05 ? B.SEA_PICKLE : q < 0.3 ? at + 5 : CORALS[Math.floor((q - 0.3) / 0.121 * 5)][1]);
      }
    }
  }

  /** A crystal cavern: a hollow lined with amethyst inside calcite and tuff, a
   *  still pool on its floor, great leaning crystals and glittering clusters. */
  private cavern(chunk: Chunk, bx: number, bz: number, gx: number, gz: number, CELL: number): void {
    const S = this.S ^ 0x9e0d, g = this.g;
    if (hash2(S, gx, gz) > 0.55) return;
    const R = 7.5 + hash2(S ^ 1, gx, gz) * 5;
    const cx = Math.floor(gx * CELL + 18 + hash2(S ^ 2, gx, gz) * (CELL - 36)), cz = Math.floor(gz * CELL + 18 + hash2(S ^ 3, gx, gz) * (CELL - 36));
    const n = Math.ceil(R + 3);
    if (cx + n < bx || cx - n > bx + 15 || cz + n < bz || cz - n > bz + 15) return;
    const cy = 20 + Math.floor(hash2(S ^ 4, gx, gz) * 14);
    if (cy + R + 9 > g.heightAt(cx, cz) || g.nearLandmark(cx, cz, 0)) return;
    const wob = (x: number, y: number, z: number): number => g.cave1.noise(x * 0.12, y * 0.12, z * 0.12) * 1.5;
    const floorY = Math.floor(cy - R * 0.5);
    for (let z = Math.max(bz, cz - n); z <= Math.min(bz + 15, cz + n); z++) for (let x = Math.max(bx, cx - n); x <= Math.min(bx + 15, cx + n); x++) {
      for (let y = cy - n; y <= cy + n; y++) {
        const d = Math.hypot(x - cx, (y - cy) * 1.25, z - cz) + wob(x, y, z);
        if (d > R + 2.4) continue;
        const inside = d < R - 0.6;
        const id = inside ? (y < floorY ? (y < floorY - 1 ? B.AMETHYST_BLOCK : B.CALCITE) : B.AIR) : d < R + 0.5 ? (g.detail.noise(x * 0.16 + y * 0.31, z * 0.16 - y * 0.27) > 0.62 ? B.CALCITE : B.AMETHYST_BLOCK) : d < R + 1.5 ? B.CALCITE : B.TUFF;
        chunk.setRaw(x - bx, y, z - bz, id);
      }
    }
    // leaning crystal columns
    for (let k = 0; k < 7; k++) {
      const a = (k + hash3(S ^ 6, gx, k, gz)) / 7 * Math.PI * 2, q = hash3(S ^ 7, gx, k, gz), rr = R * (0.5 + q * 0.25);
      let x = cx + Math.cos(a) * rr, y = floorY, z = cz + Math.sin(a) * rr;
      const len = 3 + Math.floor(q * R * 0.75), lean = 0.28 + q * 0.2;
      for (let s = 0; s < len; s++) {
        const px = Math.round(x), py = Math.round(y), pz = Math.round(z);
        g.put(chunk, px, py, pz, B.AMETHYST_BLOCK);
        if (s < len * 0.6) { g.put(chunk, px + (Math.cos(a) > 0 ? -1 : 1), py, pz, B.AMETHYST_BLOCK); }
        x -= Math.cos(a) * lean; z -= Math.sin(a) * lean; y += 1;
      }
    }
    // clusters on every ledge that stayed in this chunk, and the pool
    for (let z = Math.max(bz, cz - n); z <= Math.min(bz + 15, cz + n); z++) for (let x = Math.max(bx, cx - n); x <= Math.min(bx + 15, cx + n); x++) {
      const lx = x - bx, lz = z - bz, d2 = Math.hypot(x - cx, z - cz);
      if (d2 < R * 0.3 && chunk.get(lx, floorY, lz) === B.AIR && chunk.get(lx, floorY - 1, lz) === B.CALCITE) { chunk.setRaw(lx, floorY - 1, lz, B.WATER); continue; }
      for (let y = floorY; y < cy + R; y++) {
        const below = chunk.get(lx, y - 1, lz);
        if (chunk.get(lx, y, lz) === B.AIR && (below === B.AMETHYST_BLOCK || below === B.CALCITE) && Math.hypot(d2, (y - cy) * 1.25) < R + 1 && hash3(S ^ 8, x, y, z) < 0.26) chunk.setRaw(lx, y, lz, B.AMETHYST_CLUSTER);
      }
    }
  }

  /** Structures and ponds are dug after the plants went in: clear what they left
   *  hanging in the air (standing plants bottom-up, hanging ones top-down). */
  tidy(chunk: Chunk, maxH: number): void {
    const top = Math.min(CY - 2, Math.max(maxH, SEA) + 22);
    const firm = (id: number): boolean => id !== B.AIR && ROOTED[id] === 0 && isSolid(id);
    for (let z = 0; z < CZ; z++) for (let x = 0; x < CX; x++) {
      let below = chunk.get(x, 0, z), hanging = false;
      for (let y = 1; y <= top; y++) {
        const id = chunk.get(x, y, z), k = ROOTED[id];
        if (k === 1 && !(firm(below) || (below === id && STACKS.has(id)))) { chunk.setRaw(x, y, z, AQUATIC.has(id) ? B.WATER : B.AIR); below = B.AIR; continue; }
        if (k === 2) hanging = true;
        below = id;
      }
      if (!hanging) continue;
      let above: number = B.AIR;
      for (let y = top; y > 0; y--) {
        const id = chunk.get(x, y, z);
        if (ROOTED[id] === 2 && !(firm(above) || above === id)) { chunk.setRaw(x, y, z, B.AIR); above = B.AIR; } else above = id;
      }
    }
  }

  // --- spawn ------------------------------------------------------------------------------------

  /** A pleasant, dry, fairly flat place to start, as near the origin as possible. */
  findSpawn(): { x: number; y: number; z: number } {
    const g = this.g;
    const score = (x: number, z: number): number => {
      const i = g.slot(x, z), h = g.cH[i];
      if (h < SEA + 2 || h > SEA + 26 || g.cL[i] !== 0 || g.cF[i] !== 0 || g.inVillage(x, z, 3) || g.nearLandmark(x, z, 3)) return -1;
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const n = g.heightAt(x + dx, z + dz); if (Math.abs(n - h) > 1 || n < SEA + 1) return -1; }
      const v = g.cV[i], b = g.cB[i];
      if (v === V_MUSHROOM) return -1; // not a tree in sight
      if (v === V_CHERRY || v === V_LAVENDER || v === V_MEADOW) return 3;
      if (b === PLAINS && v !== V_SAVANNA || v === V_AUTUMN || v === V_FLOWER || v === V_BIRCH) return 2;
      return b === SNOW || b === SWAMP || b === DESERT || v === V_DARK || v === V_BAMBOO || v === V_KARST ? 0 : 1;
    };
    let best = -1, bx = 0, bz = 0;
    for (let r = 0; r <= 2400; r += 16) {
      const n = Math.max(1, Math.round(r / 5));
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2, x = Math.round(Math.cos(a) * r), z = Math.round(Math.sin(a) * r);
        const s = score(x, z);
        if (s > best) { best = s; bx = x; bz = z; }
        // take what is close; look further only for something nicer
        if (best >= 3 || (best >= 2 && r > 96) || (best >= 1 && r > 320) || (best >= 0 && r > 800)) {
          const [sx, sz] = this.underSky(bx, bz, (px, pz) => score(px, pz) >= 0);
          return { x: sx + 0.5, y: g.heightAt(sx, sz) + 2, z: sz + 0.5 };
        }
      }
    }
    return { x: bx + 0.5, y: Math.max(g.heightAt(bx, bz), SEA) + 2, z: bz + 0.5 };
  }

  /** The nearest spot that isn't in a tree or under one (the trees only show
   *  once the chunk is made, so a few are made here). */
  private underSky(x: number, z: number, ok: (x: number, z: number) => boolean): [number, number] {
    const made = new Map<string, Chunk>();
    const clear = (wx: number, wz: number): boolean => {
      const cx = Math.floor(wx / CX), cz = Math.floor(wz / CZ), k = `${cx},${cz}`;
      let c = made.get(k);
      if (!c) { c = new Chunk(cx, cz); this.g.generate(c); made.set(k, c); }
      const h = this.g.heightAt(wx, wz), lx = wx - cx * CX, lz = wz - cz * CZ;
      if (!isSolid(c.get(lx, h, lz))) return false;
      for (let y = h + 1; y < CY; y++) { const id = c.get(lx, y, lz); if (id !== B.AIR && (y > h + 1 || isSolid(id) || id === B.WATER || id === B.LAVA)) return false; }
      return true;
    };
    for (let r = 0; r <= 14; r++) {
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.abs(dx) !== r && Math.abs(dz) !== r) continue;
          // room to look around in, not a chimney between the leaves
          if (ok(x + dx, z + dz) && clear(x + dx, z + dz) && clear(x + dx + 1, z + dz) && clear(x + dx - 1, z + dz) && clear(x + dx, z + dz + 1) && clear(x + dx, z + dz - 1)) return [x + dx, z + dz];
        }
      }
    }
    return [x, z];
  }
}

/** 1 on land and at the shore, fading out under the open sea (so marshes and karst bays don't fill the ocean). */
function inlandK(cont: number): number { return smoothstep(-0.24, -0.15, cont); }

const TAPS: readonly (readonly [number, number, number])[] = [[0, 0, 2], [6, 0, 1], [-6, 0, 1], [0, 6, 1], [0, -6, 1]];
type Tint = readonly [number, number, number];
// by family: plains, forest, desert, snow, taiga, swamp, mountains, jungle
const TINT_B: readonly Tint[] = [
  [1.02, 1, 0.8], [0.84, 0.94, 0.72], [1.3, 1, 0.62], [0.86, 0.96, 1.02], [0.76, 0.9, 0.84], [0.82, 0.84, 0.55], [0.84, 0.95, 0.88], [0.78, 0.98, 0.56],
];
// by variant (index 0 unused)
const TINT_V: readonly Tint[] = [
  [1, 1, 1], [1.38, 1.03, 0.6], [0.92, 1.02, 0.9], [1, 1, 0.76], [0.94, 1.02, 0.84], [0.64, 0.78, 0.6], [1.36, 0.96, 0.56], [0.86, 0.96, 1.04], [0.78, 0.92, 0.98], [0.72, 0.84, 0.72],
  [0.98, 1.04, 0.86], [1.34, 0.98, 0.58], [0.9, 1.03, 0.56], [0.8, 0.98, 0.7], [1, 1, 0.8], [0.9, 1, 0.8], [0.88, 0.95, 0.9], [0.98, 1.02, 0.78], [0.86, 0.98, 0.74], [0.94, 0.98, 0.6],
];
// the turf's own paint is warmer than it was: the climates lean on it less
const soften = (t: readonly Tint[]): readonly Tint[] => t.map(([r, g, b]) => [0.32 + r * 0.66, 0.12 + g * 0.88, 0.32 + b * 0.62] as const);
const SOFT_B = soften(TINT_B), SOFT_V = soften(TINT_V);
