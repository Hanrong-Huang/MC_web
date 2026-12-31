// What the full-screen map knows. Two things: which chunks the player has been
// near, with the colours of their real surface as it was last seen; and the lie
// of the land everywhere else, worked out from the seed in small pieces (tiles)
// whenever there is time. Ground that was never seen stays grey.

import { WorldGenerator } from '../engine/WorldGenerator';
import { LAVA_SEA } from '../engine/NetherGen';
import { LandGen } from '../engine/nether/LandGen';
import { HIGH_Y, LOW_Y } from '../engine/nether/ids';
import { B, isSolid } from '../engine/Blocks';
import type { World } from '../engine/World';

export type MapDim = 'overworld' | 'nether';
/** what a save keeps: for each square of 16 by 16 chunks, which were seen (base64) */
export interface SeenSave { o?: Record<string, string>; n?: Record<string, string>; /** the rifts' sheets (riftSheet.ts) and the flag (MapFlag.ts) */ r?: Record<string, string>; f?: [number, number, MapDim, number?] }

const SEA = 64;
/** chunks count as seen within this many of the player */
const SIGHT = 6;
/** colours are kept for one column in four: 8 by 8 to a chunk */
const SHOT = 8, KEEP = 12000;

type RGB = [number, number, number];
export interface Paint { colorOf(id: number): RGB; tintedTop(id: number): boolean }

/** The ground the player has been over. */
export class Seen {
  private bits: Record<MapDim, Map<string, Uint8Array>> = { overworld: new Map(), nether: new Map() };
  private shots = new Map<number, { px: Uint8Array; v: number }>();
  /** grows with every change, so tiles know when to look again */
  version = 1;
  private t = 0;
  private i = 0;
  private ring: [number, number][] = [];

  constructor(private world: World, private paint: Paint) {
    for (let z = -SIGHT; z <= SIGHT; z++) for (let x = -SIGHT; x <= SIGHT; x++) if (x * x + z * z <= SIGHT * SIGHT + 1) this.ring.push([x, z]);
    this.ring.sort((a, b) => a[0] ** 2 + a[1] ** 2 - b[0] ** 2 - b[1] ** 2);
  }

  has(dim: MapDim, cx: number, cz: number): boolean {
    const b = this.bits[dim].get(`${cx >> 4},${cz >> 4}`);
    if (!b) return false;
    const k = (cx & 15) | ((cz & 15) << 4);
    return (b[k >> 3] & (1 << (k & 7))) !== 0;
  }
  private mark(dim: MapDim, cx: number, cz: number): void {
    const key = `${cx >> 4},${cz >> 4}`, m = this.bits[dim];
    let b = m.get(key);
    if (!b) m.set(key, b = new Uint8Array(32));
    const k = (cx & 15) | ((cz & 15) << 4);
    if (b[k >> 3] & (1 << (k & 7))) return;
    b[k >> 3] |= 1 << (k & 7);
    this.version++;
  }

  /** The real colours of a chunk, if they were seen since the game was opened. */
  shot(cx: number, cz: number): Uint8Array | null { return this.shots.get(cx * 67108864 + cz)?.px ?? null; }

  /** While playing: look at one chunk around the player now and then. */
  tick(dt: number, x: number, z: number): void {
    const dim = this.world.dimension;
    if (dim !== 'overworld' && dim !== 'nether') return;
    this.t -= dt;
    if (this.t > 0) return;
    this.t = 0.08;
    const px = Math.floor(x / 16), pz = Math.floor(z / 16);
    for (let k = 0; k < 24; k++) {
      const [dx, dz] = this.ring[this.i = (this.i + 1) % this.ring.length];
      if (this.look(dim, px + dx, pz + dz)) return;
    }
  }
  /** All of them at once (the map is being opened). */
  around(x: number, z: number): void {
    const dim = this.world.dimension;
    if (dim !== 'overworld' && dim !== 'nether') return;
    const px = Math.floor(x / 16), pz = Math.floor(z / 16);
    for (const [dx, dz] of this.ring) this.look(dim, px + dx, pz + dz);
  }

  private tint = { r: 1, g: 1, b: 1 };
  private look(dim: MapDim, cx: number, cz: number): boolean {
    const c = this.world.getChunk(cx, cz);
    if (!c || !c.ready) return false;
    this.mark(dim, cx, cz);
    if (dim === 'nether') return false; // (its roof hides everything: the biome's colours do)
    const key = cx * 67108864 + cz, had = this.shots.get(key);
    if (had && had.v === c.version) return false;
    const px = had?.px ?? new Uint8Array(SHOT * SHOT * 3);
    let north = -1;
    this.world.generator.grassTint(cx * 16 + 8, cz * 16 + 8, this.tint);
    for (let i = 0; i < SHOT; i++) {
      for (let j = 0; j < SHOT; j++) {
        const lx = i * 2, lz = j * 2, h = c.heightmap[lz * 16 + lx];
        const id = h > 0 ? c.data[lx | (lz << 4) | ((h - 1) << 8)] : B.BEDROCK, col = this.paint.colorOf(id), g = this.paint.tintedTop(id);
        if (id === B.WATER) { // the deeper the darker
          let deep = 1;
          while (deep < 14 && c.data[lx | (lz << 4) | ((h - 1 - deep) << 8)] === B.WATER) deep++;
          const o = (j * SHOT + i) * 3, f = 1.1 - deep * 0.034;
          px[o] = 72 * f; px[o + 1] = 124 * f; px[o + 2] = 184 * f; north = h;
          continue;
        }
        const k = j === 0 ? 1 : h > north ? 1.12 : h < north ? 0.86 : 1, o = (j * SHOT + i) * 3;
        north = h;
        px[o] = Math.min(255, col[0] * (g ? this.tint.r : 1) * k); px[o + 1] = Math.min(255, col[1] * (g ? this.tint.g : 1) * k); px[o + 2] = Math.min(255, col[2] * (g ? this.tint.b : 1) * k);
      }
    }
    if (this.shots.size > KEEP) this.shots.delete(this.shots.keys().next().value!);
    this.shots.set(key, { px, v: c.version });
    this.version++;
    return true;
  }

  save(): SeenSave | undefined {
    const pack = (m: Map<string, Uint8Array>): Record<string, string> => Object.fromEntries([...m].map(([k, b]) => [k, btoa(String.fromCharCode(...b))]));
    const { overworld: o, nether: n } = this.bits;
    return o.size + n.size ? { o: pack(o), n: pack(n) } : undefined;
  }
  load(s: unknown): void {
    if (!s || typeof s !== 'object') return;
    for (const [dim, part] of [['overworld', (s as SeenSave).o], ['nether', (s as SeenSave).n]] as const) {
      if (!part || typeof part !== 'object') continue;
      for (const [k, v] of Object.entries(part)) {
        if (!/^-?\d+,-?\d+$/.test(k) || typeof v !== 'string') continue;
        try { const b = atob(v); if (b.length === 32) this.bits[dim].set(k, Uint8Array.from(b, (c) => c.charCodeAt(0))); } catch { /* damaged: seen again on the next visit */ }
      }
    }
    this.version++;
  }
}

export const TILE = 64;
/** A piece of the map: TILE by TILE dots, each `1 << lod` blocks wide. */
export interface Tile {
  dim: MapDim; lod: number; x: number; z: number;
  canvas: HTMLCanvasElement;
  /** rows done, and the state of `Seen` they were done for */
  row: number; seen: number;
  /** ever finished: older colours stay up while it is gone over again */
  whole: boolean;
  h: Int16Array; kind: Uint8Array; img: ImageData; used: number;
}

// kinds of ground for the grey land
const K_LAND = 1, K_WOOD = 2, K_SAND = 3, K_SNOW = 4, K_ROCK = 5, K_WET = 6, K_LAVA = 7, K_NETHER = 10;
const GREY: Record<number, RGB> = { [K_LAND]: [168, 163, 150], [K_WOOD]: [151, 149, 138], [K_SAND]: [184, 176, 157], [K_SNOW]: [198, 198, 196], [K_ROCK]: [157, 154, 150], [K_WET]: [112, 119, 126], [K_LAVA]: [128, 112, 100] };
const kindOf = (biome: string): number => (biome === 'desert' ? K_SAND : biome === 'snow' ? K_SNOW : biome === 'mountains' ? K_ROCK : biome === 'plains' ? K_LAND : K_WOOD);
const NETHER: Record<string, RGB> = { wastes: [122, 52, 48], crimson: [146, 34, 42], warped: [30, 118, 108], soul_valley: [104, 82, 66], basalt: [88, 86, 98] };
const NB = Object.keys(NETHER);
/** the same five places in the tide lands (the flats between are one brown) */
const TIDE_MAP: Record<string, RGB> = { wastes: [142, 116, 170], crimson: [176, 92, 40], warped: [34, 140, 130], soul_valley: [196, 176, 144], basalt: [92, 88, 106] };

export class Tiles {
  private gen: WorldGenerator;
  private all = new Map<string, Tile>();
  private clock = 0;
  private tint = { r: 1, g: 1, b: 1 };
  /** the state of `seen` that tiles are drawn for */
  stamp = 0;

  /** A generator of its own: the game's keeps the columns around the player. */
  constructor(seed: number, genV: number, private seen: Seen, private paint: Paint) { this.gen = new WorldGenerator(seed, genV); }

  get(dim: MapDim, lod: number, x: number, z: number): Tile | undefined {
    const t = this.all.get(`${dim[0]}${lod},${x},${z}`);
    if (t) t.used = ++this.clock;
    return t;
  }
  fresh(t: Tile | undefined): boolean { return !!t && t.row >= TILE && t.seen === this.stamp; }

  /** Work on a tile until `until` (ms, performance.now); true when it is done. */
  work(dim: MapDim, lod: number, x: number, z: number, until: number): boolean {
    const key = `${dim[0]}${lod},${x},${z}`;
    let t = this.all.get(key);
    if (!t) {
      if (this.all.size > 420) this.forget();
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = TILE;
      const img = canvas.getContext('2d')!.createImageData(TILE, TILE);
      t = { dim, lod, x, z, canvas, row: 0, seen: this.stamp, whole: false, h: new Int16Array(TILE * (TILE + 1)).fill(-1), kind: new Uint8Array(TILE * (TILE + 1)), img, used: 0 };
      this.all.set(key, t);
    }
    t.used = ++this.clock;
    if (t.row >= TILE) {
      if (t.seen === this.stamp) return true;
      t.row = 0; t.seen = this.stamp;
    }
    const from = t.row;
    if (from === 0) this.heights(t, 0); // (the row north of it, for the relief)
    while (t.row < TILE) {
      this.heights(t, t.row + 1);
      if (dim === 'nether') this.netherRow(t, t.row); else this.landRow(t, t.row);
      t.row++;
      if (performance.now() > until) break;
    }
    t.canvas.getContext('2d')!.putImageData(t.img, 0, 0, 0, from, TILE, t.row - from);
    if (t.row >= TILE) t.whole = true;
    return t.row >= TILE;
  }

  /** Height and kind of ground along row j - 1 (kept: only the colours change later). */
  private heights(t: Tile, j: number): void {
    const { h, kind, lod } = t, step = 1 << lod, x0 = t.x * TILE * step, wz = (t.z * TILE + j - 1) * step, o = j * TILE, g = this.gen;
    if (kind[o]) return;
    for (let i = 0; i < TILE; i++) {
      const wx = x0 + i * step;
      if (t.dim === 'nether') {
        const sea = g.nether instanceof LandGen ? LOW_Y : LAVA_SEA, lava = g.nether.densityAt(wx, sea, wz) <= 0; // (the tide lands: as they lie at low tide)
        kind[o + i] = lava ? K_LAVA : K_NETHER + Math.max(0, NB.indexOf(g.nether.biomeAt(wx, wz)));
        h[o + i] = lava ? 0 : g.nether.densityAt(wx, sea === LOW_Y ? HIGH_Y : LAVA_SEA + 12, wz) > 0 ? 2 : 1;
        continue;
      }
      const s = g.slot(wx, wz), y = g.cH[s];
      h[o + i] = y;
      kind[o + i] = y < SEA ? K_WET : g.cL[s] > y ? K_LAVA : kindOf(g.biomeAt(wx, wz));
    }
  }

  private landRow(t: Tile, j: number): void {
    const { h, kind, lod } = t, d = t.img.data, step = 1 << lod, x0 = t.x * TILE * step, wz = (t.z * TILE + j) * step, cz = wz >> 4, o = (j + 1) * TILE, g = this.gen;
    let lcx = NaN, known = false, shot: Uint8Array | null = null;
    for (let i = 0; i < TILE; i++) {
      const wx = x0 + i * step, cx = wx >> 4, p = (j * TILE + i) * 4, y = h[o + i], north = h[o + i - TILE], k = kind[o + i];
      if (cx !== lcx) { lcx = cx; known = this.seen.has('overworld', cx, cz); shot = known ? this.seen.shot(cx, cz) : null; }
      d[p + 3] = 255;
      if (shot) {
        const q = (((wz & 15) >> 1) * SHOT + ((wx & 15) >> 1)) * 3;
        d[p] = shot[q]; d[p + 1] = shot[q + 1]; d[p + 2] = shot[q + 2];
        continue;
      }
      const rise = Math.max(-1, Math.min(1, (y - north) / Math.max(1, step * 0.5)));
      if (!known) {
        // never seen: a grey sketch, the coast drawn a little darker
        const c = GREY[k], shore = k !== K_WET && ((i > 0 && kind[o + i - 1] === K_WET) || north < SEA || (i < TILE - 1 && kind[o + i + 1] === K_WET));
        const f = shore ? 0.62 : k === K_WET ? 1 - Math.min(0.16, (SEA - y) * 0.006) : 1 + rise * 0.09 + Math.max(0, y - 90) * 0.0022;
        d[p] = c[0] * f; d[p + 1] = c[1] * f; d[p + 2] = c[2] * f;
        continue;
      }
      if (k === K_WET) { const f = 1.1 - Math.min(14, SEA - y) * 0.034; d[p] = 72 * f; d[p + 1] = 124 * f; d[p + 2] = 184 * f; continue; }
      if (k === K_LAVA) { d[p] = 226; d[p + 1] = 108; d[p + 2] = 32; continue; }
      const id = this.top(wx, wz), c = this.paint.colorOf(id), f = 1 + rise * 0.13;
      if (this.paint.tintedTop(id)) g.grassTint(wx, wz, this.tint); else this.tint.r = this.tint.g = this.tint.b = 1;
      d[p] = c[0] * this.tint.r * f; d[p + 1] = c[1] * this.tint.g * f; d[p + 2] = c[2] * this.tint.b * f;
    }
  }
  private top(x: number, z: number): number { this.gen.surfaceRule(x, z); return isSolid(this.gen.sTop) ? this.gen.sTop : B.GRASS; }

  private netherRow(t: Tile, j: number): void {
    const { h, kind, lod } = t, d = t.img.data, step = 1 << lod, x0 = t.x * TILE * step, cz = ((t.z * TILE + j) * step) >> 4, o = (j + 1) * TILE;
    for (let i = 0; i < TILE; i++) {
      const p = (j * TILE + i) * 4, k = kind[o + i], known = this.seen.has('nether', (x0 + i * step) >> 4, cz);
      const tide = this.gen.nether instanceof LandGen, dry = !tide || h[o + i] === 2;
      const c = k === K_LAVA ? [214, 98, 30] : !dry ? [104, 74, 62] : (tide ? TIDE_MAP : NETHER)[NB[k - K_NETHER]], f = h[o + i] === 2 ? 1.12 : h[o + i - TILE] === 2 && k !== K_LAVA ? 0.84 : 1;
      d[p + 3] = 255;
      if (known) { d[p] = c[0] * f; d[p + 1] = c[1] * f; d[p + 2] = c[2] * f; } else {
        const v = (c[0] * 0.4 + c[1] * 0.4 + c[2] * 0.2) * 0.5 + 62;
        if (k === K_LAVA) { d[p] = 158; d[p + 1] = 122; d[p + 2] = 98; } else { d[p] = v * f * 1.05; d[p + 1] = v * f * 0.98; d[p + 2] = v * f * 0.96; }
      }
    }
  }

  /** The least used quarter goes. */
  private forget(): void {
    const old = [...this.all].sort((a, b) => a[1].used - b[1].used).slice(0, 105);
    for (const [k, t] of old) { t.canvas.width = t.canvas.height = 0; this.all.delete(k); }
  }
}
