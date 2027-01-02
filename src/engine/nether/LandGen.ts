// The land of the tide: a cavern over a lava sea whose floor was made to be
// walked on. The sea's own cells (N.TIDE) fill every hollow up to the high-water
// line and are lava or air by the tide, so at low tide wide flats, old roads and
// causeways lie open that high tide takes back. Five places by climate. Like
// NetherGen.ts (which older worlds keep) all of it follows from seed and place,
// chunk by chunk, so it runs in the workers.

import { Chunk, CX, CY, CZ } from '../Chunk';
import { B } from '../Blocks';
import { Simplex2, Simplex3, hash2, hash3, mulberry32, smoothstep } from '../Noise';
import { DRY_Y, HIGH_Y, LOW_Y, N, PLACES, type Place } from './ids';
import type { NetherBiome } from '../NetherGen';
import { groundIll } from './bellows';
import { groundDeaf } from './listening';
import { CRADLES, cradled, GROUND, type Hollow } from './cradle';
import { groundSlipped, type Hill, hillsMeet, HILL, levelled, OFF } from './keepsake';
import { growPlaces } from './grow';
import { drawBuilt } from './built';
import { cityNear, type City } from './cities';
import { drawFace, faceOf, faceRoom, faceShape, type NameFace } from './nameface';

/** the names the older systems (music, ambience, map) know these places by */
const SLOT: readonly NetherBiome[] = ['wastes', 'crimson', 'warped', 'soul_valley', 'basalt'];
export const GLASS = 0, HEARTH = 1, MOSS = 2, BONE = 3, UPFLOW = 4;
/** where each sits by heat and wet */
const PT_H = [0.02, 0.42, 0.02, -0.02, -0.42], PT_W = [0.02, 0, 0.44, -0.44, 0], PT_BIAS = [-0.055, 0, 0, 0, 0];
const LAND = [44.5, 46.5, 43.5, 44, 44];     // the dry ground
const ROLL = [0.5, 5, 0.5, 1.6, 1.5];        // how much it rolls
const CEIL = [112, 108, 104, 110, 124];
const CRAG = [0.07, 0.65, 0.3, 0.45, 0.95];   // ledges and overhangs above the tide
const ISLES = [0.12, 0.2, 0.15, 0.25, 1];
const LY = (CY >> 2) + 1;
const PILLAR = 60;
/** one wide floor of the flats to a square of this size, and how high it lies */
export const WIDE = 104;
const FLOOR = 44.4;
/** one hill of the Keepsake Beds to a square of this size */
export const BEDS = 150;

type Col = Float32Array;

/** How the parts of the land's body are: what is ill, and what has got well in spite of it. */
export interface Body { ill: boolean; healed: [string, number][]; cold: boolean; joined: string[]; deaf: boolean; heard: string[]; slipped: boolean; mended: string[]; barren: boolean }

/** The clock tower's ground: a round floor bare at low tide, and a shelf over
 *  the high-water line behind it. */
export interface ClockSite {
  /** middle of the tower's foot; `base` is the height you stand at there */
  x: number; z: number; base: number; r: number;
  /** the side the low road comes from (0 = -z, 1 = -x, 2 = +z, 3 = +x); the shelf is opposite */
  dir: number;
  /** where the lower door goes, and the middle of the high shelf */
  door: { x: number; y: number; z: number };
  ledge: { x: number; y: number; z: number };
}
const DX = [0, -1, 0, 1], DZ = [-1, 0, 1, 0];
/** The old road from the arrival ground to the clock tower: a line with a sway,
 *  and its height every four blocks. */
interface OldRoad { x: number; z: number; ux: number; uz: number; len: number; ph: number; h: Float32Array }
/** where you come out, and how low the road may run */
const PAD = DRY_Y + 3.4, ROAD_LOW = 32.4;

export class LandGen {
  readonly seed: number;
  private n: Record<'heat' | 'wet' | 'warp' | 'roll' | 'ceil' | 'sea' | 'road' | 'ridge' | 'patch' | 'pool', Simplex2>;
  private jit: Simplex2;
  private d1: Simplex3;
  private d2: Simplex3;
  private isleN: Simplex3;
  private cols = new Map<number, Col>();
  private ch = 0; private cw = 0;
  private wts = new Float32Array(5);
  readonly colPlace = new Uint8Array(CX * CZ);
  /** Is the wood ill (bellows.ts)? World.setIll changes it, here and in the workers. */
  ill = false;
  /** the trees that have got well meanwhile, by their square: a bit to a bough */
  readonly healed = new Map<string, number>();
  /** Are the vessels of the cliffs cold (updraught.ts), and which are joined again? */
  cold = false;
  readonly joined = new Set<string>();
  /** Is the floor of the flats dull (listening.ts), and which ears hear again? */
  deaf = false;
  readonly heard = new Set<string>();
  /** Have the layers of the Keepsake Beds slipped (keepsake.ts), and which slabs are home again? */
  slipped = false;
  readonly mended = new Set<string>();
  /** Has the Seedbed dried up (cradle.ts)? */
  barren = false;
  /** all of that in one, for the workers */
  get body(): Body { return { ill: this.ill, healed: [...this.healed], cold: this.cold, joined: [...this.joined], deaf: this.deaf, heard: [...this.heard], slipped: this.slipped, mended: [...this.mended], barren: this.barren }; }
  set body(b: Body) {
    this.ill = b.ill; this.healed.clear(); for (const [k, v] of b.healed) this.healed.set(k, v);
    this.cold = b.cold; this.joined.clear(); for (const k of b.joined) this.joined.add(k);
    this.deaf = b.deaf; this.heard.clear(); for (const k of b.heard) this.heard.add(k);
    this.slipped = b.slipped; this.mended.clear(); for (const k of b.mended) this.mended.add(k); this.barren = b.barren;
  }
  /** the clock tower's ground, once the world's gates have been worked out */
  site: ClockSite | null = null;
  /** works them out (WorldGenerator sets it) */
  settle: (() => void) | null = null;
  private settling = false;
  private old: OldRoad | null = null;

  constructor(seed: number) {
    const s = this.seed = seed | 0, k = (a: number): Simplex2 => new Simplex2(s ^ a);
    this.n = { heat: k(0x7e01), wet: k(0x7e02), warp: k(0x7e03), roll: k(0x7e05), ceil: k(0x7e06), sea: k(0x7e07), road: k(0x7e08), ridge: k(0x7e09), patch: k(0x7e0a), pool: k(0x7e0b) };
    this.jit = k(0x7e04);
    this.d1 = new Simplex3(s ^ 0x7e11); this.d2 = new Simplex3(s ^ 0x7e12); this.isleN = new Simplex3(s ^ 0x7e13);
  }

  // --- places -------------------------------------------------------------------

  private climate(x: number, z: number): void {
    this.weather(x, z);
    let h = this.ch, w = this.cw; // (looking for a floor asks for the weather elsewhere)
    // (about the wide floor before an ear it is all glass)
    for (let gz = Math.floor((z - 56) / WIDE); gz <= Math.floor((z + 56) / WIDE); gz++) for (let gx = Math.floor((x - 56) / WIDE); gx <= Math.floor((x + 56) / WIDE); gx++) {
      const f = this.floorIn(gx, gz);
      if (!f) continue;
      const d = Math.hypot(x - f.x, z - f.z);
      if (d < 56) { const k = 1 - smoothstep(40, 56, d); h += (PT_H[GLASS] - h) * k; w += (PT_W[GLASS] - w) * k; }
    }
    // (and about a hill of the Keepsake Beds it is all theirs)
    const f = this.hillNear(x, z, 60, 46);
    if (f) { const k = levelled(f, x, z); h += (PT_H[BONE] - h) * k; w += (PT_W[BONE] - w) * k; }
    // (as about a hollow of the Seedbed)
    const c = this.hollowNear(x, z, GROUND);
    if (c) { const k = cradled(c, x, z); h += (PT_H[MOSS] - h) * k; w += (PT_W[MOSS] - w) * k; }
    this.ch = h; this.cw = w;
  }
  private weather(x: number, z: number): void {
    const n = this.n, wx = x + n.warp.noise(x * 0.011, z * 0.011) * 24, wz = z + n.warp.noise(x * 0.011 + 71.3, z * 0.011 - 13.7) * 24;
    this.ch = n.heat.noise(wx * 0.0046, wz * 0.0046) * 0.88 + n.heat.noise(wx * 0.019 + 40, wz * 0.019) * 0.12;
    this.cw = n.wet.noise(wx * 0.0046, wz * 0.0046) * 0.88 + n.wet.noise(wx * 0.019, wz * 0.019 + 40) * 0.12;
  }

  /** Which place a column belongs to, 0..4. */
  indexAt(x: number, z: number, raw = false): number {
    if (raw) this.weather(x, z); else this.climate(x, z);
    const j = this.jit.noise(x * 0.19, z * 0.19) * 0.025, h = this.ch + j, w = this.cw - j;
    let best = 0, bd = 1e9;
    for (let b = 0; b < 5; b++) {
      const d = (h - PT_H[b]) * (h - PT_H[b]) + (w - PT_W[b]) * (w - PT_W[b]) + PT_BIAS[b];
      if (d < bd) { bd = d; best = b; }
    }
    return best;
  }
  placeAt(wx: number, wz: number): Place { return PLACES[this.indexAt(Math.floor(wx), Math.floor(wz))]; }
  /** The same place under the name the older systems know it by. */
  biomeAt(wx: number, wz: number): NetherBiome { return SLOT[this.indexAt(Math.floor(wx), Math.floor(wz))]; }
  /** The built place about a spot, if any. */
  city(wx: number, wz: number): City | null { return cityNear(this, wx, wz); }
  label(wx: number, wz: number): string { return LABELS[this.indexAt(Math.floor(wx), Math.floor(wz))]; }

  private weights(x: number, z: number): Float32Array {
    this.climate(x, z);
    const w = this.wts;
    let dmin = 1e9, sum = 0;
    for (let b = 0; b < 5; b++) { const d = (this.ch - PT_H[b]) ** 2 + (this.cw - PT_W[b]) ** 2 + PT_BIAS[b]; w[b] = d; if (d < dmin) dmin = d; }
    for (let b = 0; b < 5; b++) { w[b] = Math.exp(-(w[b] - dmin) / 0.014); sum += w[b]; }
    for (let b = 0; b < 5; b++) w[b] /= sum;
    return w;
  }

  // --- the ground ---------------------------------------------------------------

  /** How far from the sea: under -0.28 deep lava, up to 0.12 the flats, over 0.2 dry land. */
  private inland(x: number, z: number): number {
    const n = this.n.sea;
    return n.noise(x * 0.0044, z * 0.0044) * 0.74 + n.noise(x * 0.0135 + 60, z * 0.0135 - 20) * 0.26 + 0.05;
  }

  /** Height of the ground before crags, shaped for the tide. */
  private ground(x: number, z: number, w: Float32Array): number {
    const n = this.n, T = this.inland(x, z) + w[GLASS] * 0.09; // (the flats are wide)
    let land = 0, roll = 0;
    for (let b = 0; b < 5; b++) { land += w[b] * LAND[b]; roll += w[b] * ROLL[b]; }
    const r = n.roll.noise(x * 0.016, z * 0.016) * 0.7 + n.roll.noise(x * 0.05 + 31, z * 0.05 - 17) * 0.3;
    // out to sea, across the flats, up the shore
    let f = 16 + 15.5 * smoothstep(-0.46, -0.26, T);
    f += (3 + r * 1.6) * smoothstep(-0.26, 0.1, T);
    f += (land - 34.5 + r * roll - r * 1.6) * smoothstep(0.1, 0.2, T);
    // the cliffs: a second step, straight up
    if (w[UPFLOW] > 0.02) f += w[UPFLOW] * (27 + 7 * r) * smoothstep(0.13, 0.155, T + r * 0.03);
    // causeways over the deep, bare at low tide only
    const c = Math.abs(n.road.noise(x * 0.0068, z * 0.0068) + 0.12 * n.road.noise(x * 0.03 + 9, z * 0.03));
    if (c < 0.1) f = Math.max(f, 16 + 16.6 * smoothstep(0.1, 0.045, c));
    // and spines of rock that stay dry
    const s = Math.abs(n.ridge.noise(x * 0.0056 + 7, z * 0.0056) + 0.1 * n.ridge.noise(x * 0.034, z * 0.034 + 5));
    if (s < 0.075) f = Math.max(f, 16 + 28.2 * smoothstep(0.075, 0.03, s));
    return f;
  }

  /** Where the old road begins, on the open ground you come out at. */
  get start(): { x: number; z: number; ux: number; uz: number; len: number } | null { if (!this.old) this.col(0, 0); return this.old; }
  /** The middle of the old road `t` blocks along, and how high it runs there. */
  roadAt(t: number): { x: number; z: number; h: number } | null {
    const o = this.old;
    if (!o) return null;
    const w = -this.roadOff(o, 0, 0, t), i = Math.min(o.h.length - 2, Math.floor(t / 4)), f = t / 4 - i;
    return { x: o.x + o.ux * t - o.uz * w, z: o.z + o.uz * t + o.ux * w, h: o.h[i] + (o.h[i + 1] - o.h[i]) * f };
  }
  /** On the old road that runs along the causeways? */
  onRoad(x: number, z: number): boolean {
    const n = this.n.road;
    if (this.old && this.nearRoad(x, z, 2.2)) return true;
    return Math.abs(n.noise(x * 0.0068, z * 0.0068) + 0.12 * n.noise(x * 0.03 + 9, z * 0.03)) < 0.013;
  }

  /** The middle of the wide floor before an ear (listening.ts), one to a square of
   *  land at most: well inside the glass, off the road. Goes by the climate alone. */
  floorIn(gx: number, gz: number): { x: number; z: number } | null {
    if (this.settle && !this.site) return null; // (not before the gates are)
    const key = gx * 65536 + gz;
    let f = this.wide.get(key);
    if (f !== undefined) return f;
    f = null;
    let most = 8;
    for (let t = 0; t < 26; t++) {
      const x = gx * WIDE + 14 + Math.floor(hash2(this.seed ^ 0x7720, gx * 31 + t, gz) * (WIDE - 28)), z = gz * WIDE + 14 + Math.floor(hash2(this.seed ^ 0x7721, gx, gz * 31 + t) * (WIDE - 28));
      if (this.indexAt(x, z, true) !== GLASS || this.nearClock(x, z, 38) || this.kept(x, z, 44)) continue;
      let n = 0;
      for (let a = 0; a < 8; a++) for (const r of [20, 38]) if (this.indexAt(Math.round(x + Math.cos(a * 0.7854) * r), Math.round(z + Math.sin(a * 0.7854) * r), true) === GLASS) n++;
      if (n > most) { most = n; f = { x, z }; }
    }
    if (this.wide.size > 600) this.wide.clear();
    this.wide.set(key, f);
    return f;
  }
  private wide = new Map<number, { x: number; z: number } | null>();

  /** A hill of the Keepsake Beds (keepsake.ts) and the side its rise is on, one to a square
   *  of land at most: where it is theirs all about, off the road, away from the wide floors
   *  and from every other hill. */
  hillIn(gx: number, gz: number): Hill | null {
    if (this.settle && !this.site) return null;
    const key = gx * 65536 + gz;
    let f = this.hills.get(key);
    if (f !== undefined) return f;
    f = this.hillAt(gx, gz);
    // (where two would run into each other, one of them gives way)
    if (f) for (let b = -2; b <= 2 && f; b++) for (let a = -2; a <= 2 && f; a++) {
      if (!a && !b) continue;
      const o = this.hillAt(gx + a, gz + b);
      if (o && (o.p > f.p || (o.p === f.p && (b > 0 || (!b && a > 0)))) && hillsMeet(f, o)) f = null;
    }
    if (this.hills.size > 600) this.hills.clear();
    this.hills.set(key, f);
    return f;
  }
  private hills = new Map<number, Hill | null>();
  private hillAt(gx: number, gz: number): Hill | null {
    const key = gx * 65536 + gz;
    let f = this.hopes.get(key);
    if (f !== undefined) return f;
    f = null;
    let most = 7;
    for (let t = 0; t < 30; t++) {
      const x = gx * BEDS + 20 + Math.floor(hash2(this.seed ^ 0x7820, gx * 31 + t, gz) * (BEDS - 40)), z = gz * BEDS + 20 + Math.floor(hash2(this.seed ^ 0x7821, gx, gz * 31 + t) * (BEDS - 40));
      if (this.indexAt(x, z, true) !== BONE || this.nearClock(x, z, 60) || this.kept(x, z, 74)) continue;
      let n = 0;
      for (let a = 0; a < 8; a++) for (const r of [20, 38]) if (this.indexAt(Math.round(x + Math.cos(a * 0.7854) * r), Math.round(z + Math.sin(a * 0.7854) * r), true) === BONE) n++;
      if (n <= most) continue;
      const near: { x: number; z: number }[] = [];
      for (let b = Math.floor((z - 176) / WIDE); b <= Math.floor((z + 176) / WIDE); b++) for (let a = Math.floor((x - 176) / WIDE); a <= Math.floor((x + 176) / WIDE); a++) { const o = this.floorIn(a, b); if (o) near.push(o); }
      if (near.some((o) => Math.hypot(o.x - x, o.z - z) < 116)) continue;
      // the side one comes from: the one with the most of their own ground, and room for the rise
      let side = -1, best = -1;
      for (let s = 0; s < 4; s++) {
        const dx = DX[s], dz = DZ[s], X = x + dx * OFF, Z = z + dz * OFF;
        if (this.nearClock(X, Z, 48) || this.kept(X, Z, 60) || near.some((o) => Math.hypot(o.x - X, o.z - Z) < 102)) continue;
        let q = hash2(this.seed ^ 0x7811, gx * 4 + s, gz);
        for (const k of [46, OFF, 72]) for (const u of [-16, 0, 16]) if (this.indexAt(x + dx * k - dz * u, z + dz * k + dx * u, true) === BONE) q++;
        if (q > best) { best = q; side = s; }
      }
      if (side < 0) continue;
      most = n; f = { x, z, dx: DX[side], dz: DZ[side], p: hash2(this.seed ^ 0x7822, gx, gz) };
    }
    if (this.hopes.size > 900) this.hopes.clear();
    this.hopes.set(key, f);
    return f;
  }
  private hopes = new Map<number, Hill | null>();
  /** Is a hill nearer than `reach`, or its rise nearer than `rise`? */
  hillNear(x: number, z: number, reach: number, rise = reach): Hill | null {
    const r = Math.max(reach, rise + OFF);
    for (let gz = Math.floor((z - r) / BEDS); gz <= Math.floor((z + r) / BEDS); gz++) for (let gx = Math.floor((x - r) / BEDS); gx <= Math.floor((x + r) / BEDS); gx++) {
      const f = this.hillIn(gx, gz);
      if (f && (Math.hypot(x - f.x, z - f.z) < reach || Math.hypot(x - f.x - f.dx * OFF, z - f.z - f.dz * OFF) < rise)) return f;
    }
    return null;
  }

  /** A hollow of the Seedbed (cradle.ts), one to a square of land at most: in the thick of the
   *  moss, and away from everything else that has its place. */
  hollowIn(gx: number, gz: number): Hollow | null {
    if (this.settle && !this.site) return null;
    const key = gx * 65536 + gz;
    let f = this.hollows.get(key);
    if (f !== undefined) return f;
    f = null;
    let most = 8;
    for (let t = 0; t < 34; t++) {
      const x = gx * CRADLES + 64 + Math.floor(hash2(this.seed ^ 0x7830, gx * 37 + t, gz) * (CRADLES - 128)), z = gz * CRADLES + 64 + Math.floor(hash2(this.seed ^ 0x7831, gx, gz * 37 + t) * (CRADLES - 128));
      if (this.indexAt(x, z, true) !== MOSS || this.nearClock(x, z, 66) || this.kept(x, z, 74)) continue;
      let n = 0;
      for (let a = 0; a < 8; a++) for (const r of [22, 40]) if (this.indexAt(Math.round(x + Math.cos(a * 0.7854) * r), Math.round(z + Math.sin(a * 0.7854) * r), true) === MOSS) n++;
      if (n <= most) continue;
      let free = !this.hillNear(x, z, GROUND + 60, GROUND + 46);
      for (let b = Math.floor((z - 118) / WIDE); b <= Math.floor((z + 118) / WIDE) && free; b++) for (let a = Math.floor((x - 118) / WIDE); a <= Math.floor((x + 118) / WIDE); a++) { const o = this.floorIn(a, b); if (o && Math.hypot(o.x - x, o.z - z) < 118) { free = false; break; } }
      if (!free) continue;
      let side = 0, best = -1;
      for (let s = 0; s < 4; s++) { let q = hash2(this.seed ^ 0x7832, gx * 4 + s, gz); for (const k of [44, 56, 70]) for (const u of [-14, 0, 14]) if (this.indexAt(x + DX[s] * k - DZ[s] * u, z + DZ[s] * k + DX[s] * u, true) === MOSS) q++; if (q > best) { best = q; side = s; } }
      most = n; f = { x, z, dx: DX[side], dz: DZ[side] };
    }
    if (this.hollows.size > 400) this.hollows.clear();
    this.hollows.set(key, f);
    return f;
  }
  private hollows = new Map<number, Hollow | null>();
  hollowNear(x: number, z: number, reach: number): Hollow | null {
    for (let gz = Math.floor((z - reach) / CRADLES); gz <= Math.floor((z + reach) / CRADLES); gz++) for (let gx = Math.floor((x - reach) / CRADLES); gx <= Math.floor((x + reach) / CRADLES); gx++) { const f = this.hollowIn(gx, gz); if (f && Math.hypot(x - f.x, z - f.z) < reach) return f; }
    return null;
  }

  /** How far to the side of the old road's middle. */
  private roadOff(o: OldRoad, rx: number, rz: number, t: number): number {
    return -rx * o.uz + rz * o.ux - 11 * Math.sin(t * 0.045 + o.ph) * Math.min(1, t / 40, (o.len - t) / 40);
  }
  /** The cliff with the name (nameface.ts), once the road is laid. */
  get face(): NameFace | null { return this.face_ ??= this.old && faceOf(this); }
  private face_: NameFace | null = null;
  /** Is this spot kept for the old road, or for the cliff with the name? */
  kept(x: number, z: number, wide: number): boolean { return this.nearRoad(x, z, wide) || faceRoom(this.face, x, z, wide); }
  /** The open ground where you come out, and all that lies between it and the cliff: nothing stands in the way there. */
  clearing(x: number, z: number): boolean { const o = this.old; return !!o && (Math.hypot(x - o.x, z - o.z) < 30 || faceRoom(this.face, x, z)); }
  nearRoad(x: number, z: number, wide: number): boolean {
    const o = this.old;
    if (!o) return false;
    const rx = x - o.x, rz = z - o.z, t = rx * o.ux + rz * o.uz;
    return t > -wide && t < o.len + wide && Math.abs(this.roadOff(o, rx, rz, Math.max(0, Math.min(o.len, t)))) < wide;
  }
  /** Lay the road along the land: never under the low tide, and no steeper than a step in two. */
  private layRoad(ox: number, oz: number, s: ClockSite): void {
    const ex = s.x + DX[s.dir] * 24, ez = s.z + DZ[s.dir] * 24, len = Math.hypot(ex - ox, ez - oz), n = Math.ceil(len / 4) + 2;
    const o: OldRoad = { x: ox, z: oz, ux: (ex - ox) / len, uz: (ez - oz) / len, len, ph: hash2(this.seed ^ 0x51c5, 7, 1) * 6.28, h: new Float32Array(n) };
    for (let i = 0; i < n; i++) {
      const t = Math.min(len, i * 4), w = -this.roadOff(o, 0, 0, t), x = ox + o.ux * t - o.uz * w, z = oz + o.uz * t + o.ux * w;
      o.h[i] = Math.max(ROAD_LOW, Math.min(PAD + 3, this.ground(x, z, this.weights(x, z))));
    }
    for (let i = 0; i < 5; i++) o.h[i] = PAD;
    for (let i = n - 4; i < n; i++) o.h[i] = ROAD_LOW;
    for (let i = 5; i < n; i++) o.h[i] = Math.max(o.h[i - 1] - 1.7, Math.min(o.h[i - 1] + 1.7, o.h[i]));
    for (let i = n - 2; i > 4; i--) o.h[i] = Math.min(o.h[i], o.h[i + 1] + 1.7);
    this.old = o;
  }

  private buildCol(x: number, z: number): Col {
    const w = this.weights(x, z);
    let floor = this.ground(x, z, w), ceil = 0, crag = 0, isles = 0;
    for (let b = 0; b < 5; b++) { ceil += w[b] * CEIL[b]; crag += w[b] * CRAG[b]; isles += w[b] * ISLES[b]; }
    ceil += 9 * this.n.ceil.noise(x * 0.014, z * 0.014);
    let calm = 1;
    // the wide floors of the flats: dead level, with nothing hanging over them
    if (w[GLASS] > 0.05) for (let gz = Math.floor((z - 52) / WIDE); gz <= Math.floor((z + 52) / WIDE); gz++) for (let gx = Math.floor((x - 52) / WIDE); gx <= Math.floor((x + 52) / WIDE); gx++) {
      const f = this.floorIn(gx, gz), d = f ? Math.hypot(x - f.x, z - f.z) : 99;
      if (d > 52) continue;
      const k = (1 - smoothstep(38, 52, d));
      floor += (FLOOR - floor) * k; calm = Math.min(calm, 1 - k); ceil = Math.max(ceil, 60 + 48 * k);
      if (k > 0.1) isles = 0;
    }
    // the ground about a hill of the Keepsake Beds, and room over it
    const hill = this.hillNear(x, z, 60, 46);
    if (hill) {
      const k = levelled(hill, x, z);
      floor += (FLOOR - floor) * k; calm = Math.min(calm, 1 - k); ceil = Math.max(ceil, 60 + 48 * k);
      if (k > 0.1) isles = 0;
    }
    // a hollow of the Seedbed: its ground, and the room over it
    const den = this.hollowNear(x, z, GROUND);
    if (den) {
      const k = cradled(den, x, z);
      floor += (FLOOR - floor) * k; calm = Math.min(calm, 1 - k); ceil = Math.max(ceil, 60 + 52 * k);
      if (k > 0.1) isles = 0;
    }
    // the old road, and the open ground it starts from
    const o = this.old;
    if (o) {
      const rx = x - o.x, rz = z - o.z, t = rx * o.ux + rz * o.uz, off = Math.abs(this.roadOff(o, rx, rz, t)), d = Math.hypot(rx, rz);
      let k = 0, h = PAD;
      if (t > 0 && t < o.len && off < 13) { const q = t / 4, i = Math.floor(q); h = o.h[i] + (o.h[Math.min(o.h.length - 1, i + 1)] - o.h[i]) * (q - i); k = 1 - smoothstep(3.6, 12, off); }
      if (d < 30) { const e = 1 - smoothstep(13, 29, d); if (e > k) { h = d < 16 ? PAD : h; k = e; } }
      if (k > 0) { floor += (h - floor) * k; calm = 1 - k; ceil = Math.max(ceil, h + 22 * k); if (k > 0.2) isles = 0; }
    }
    // the cliff with the name, and the room before it
    if (this.face) {
      const [room, rock] = faceShape(this.face, x, z);
      if (room > 0) { floor += (Math.min(floor, PAD - 0.4) - floor) * room; calm = Math.min(calm, 1 - room); ceil = Math.max(ceil, 62 + 54 * room); if (room > 0.1) isles = 0; }
      if (rock > 0) { floor += (112 - floor) * rock; calm = Math.min(calm, 1 - rock * 0.8); }
    }
    // the clock tower's ground
    const st = this.site;
    if (st) {
      const ax = x - st.x, az = z - st.z, d = Math.hypot(ax, az);
      if (d < 74) {
        const out = ax * DX[st.dir] + az * DZ[st.dir], off = Math.abs(ax * DZ[st.dir] - az * DX[st.dir]);
        const mix = (h: number, k: number): void => { floor += (h - floor) * k; calm = Math.min(calm, 1 - k); };
        // the road down to it, the shelf and the way along it, then the round floor itself
        if (out > 0) mix(32.4, (1 - smoothstep(3.5, 8, off)) * (1 - smoothstep(50, 74, out)) * (floor > 32.4 && floor < 36 ? 0 : 1));
        if (out < -9) mix(DRY_Y + 2.4, (1 - smoothstep(12, 18, off)) * (1 - smoothstep(28, 46, -out)) * smoothstep(9, 13, -out) * (floor > DRY_Y + 2.4 && floor < DRY_Y + 8 && -out > 26 ? 0 : 1));
        if (out > -13) mix(st.base - 0.6, 1 - smoothstep(st.r + 1, st.r + 5, d));
        ceil = Math.max(ceil, 104);
        if (d < 40) isles = 0;
      }
    }
    const isleY = 80 + 12 * this.n.ceil.noise(x * 0.006 + 90, z * 0.006 - 40);
    const [pd, pr] = this.pillar(x, z);
    const mid = (floor + ceil) * 0.5, half = Math.max(8, (ceil - floor) * 0.5), out = new Float32Array(LY);
    for (let j = 0; j < LY; j++) {
      const y = j * 4;
      let d = Math.max((floor - y) / 6, (y - ceil) / 9);
      // rough above the tide, smooth where it runs: the flats are for walking
      const k = crag * calm * (0.22 + 0.78 * smoothstep(HIGH_Y - 1, HIGH_Y + 13, y));
      if (d > -k - 0.1 && d < k + 0.1) d += (this.d1.noise(x * 0.017, y * 0.03, z * 0.017) * 0.7 + this.d2.noise(x * 0.05, y * 0.075, z * 0.05) * 0.3) * k;
      if (isles > 0 && y > isleY - 16 && y < isleY + 10) {
        const t = (y - isleY) / (y < isleY ? 9 : 4.5);
        d = Math.max(d, ((this.isleN.noise(x * 0.021, y * 0.04, z * 0.021) - 0.42) * 5 - t * t) * isles);
      }
      if (pr > 0 && pd < pr * 2 + 6) { const q = (y - mid) / half; d = Math.max(d, (pr * (0.6 + 0.55 * q * q) - pd) / 3); }
      if (y < 5) d = Math.max(d, (5 - y) * 0.6);
      if (y > CY - 7) d = Math.max(d, (y - (CY - 7)) * 0.6);
      out[j] = d;
    }
    return out;
  }

  /** The nearest great pillar: distance and radius (0 = none). */
  private pillar(x: number, z: number): [number, number] {
    const gx = Math.floor(x / PILLAR), gz = Math.floor(z / PILLAR);
    let bd = 1e9, br = 0;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const cx = gx + dx, cz = gz + dz;
      if (hash2(this.seed ^ 0x7911, cx, cz) > 0.28) continue;
      const px = cx * PILLAR + 8 + hash2(this.seed ^ 0x7912, cx, cz) * (PILLAR - 16), pz = cz * PILLAR + 8 + hash2(this.seed ^ 0x7913, cx, cz) * (PILLAR - 16);
      if (this.site && Math.hypot(px - this.site.x, pz - this.site.z) < 40) continue;
      if (this.old && this.kept(px, pz, 16)) continue;
      { const f = this.floorIn(Math.floor(px / WIDE), Math.floor(pz / WIDE)); if (f && Math.hypot(px - f.x, pz - f.z) < 48) continue; }
      if (this.hillNear(px, pz, HILL + 46) || this.hollowNear(px, pz, GROUND + 10)) continue;
      const r = 2.8 + hash2(this.seed ^ 0x7914, cx, cz) * 3.2, d = Math.hypot(x - px, z - pz);
      if (d - r < bd - br) { bd = d; br = r; }
    }
    return [bd, br];
  }

  private col(ix: number, iz: number): Col {
    if (!this.site && this.settle && !this.settling) { this.settling = true; try { this.settle(); } finally { this.settling = false; } }
    const key = ix * 4194304 + iz;
    let c = this.cols.get(key);
    if (!c) {
      if (this.cols.size > 8000) this.cols.clear();
      this.cols.set(key, c = this.buildCol(ix * 4, iz * 4));
    }
    return c;
  }

  /** Rock (>0) or open, before anything was put on it. */
  densityAt(wx: number, y: number, wz: number): number {
    if (y <= 0 || y >= CY - 1) return 1;
    const ix = wx >> 2, iz = wz >> 2;
    return tri(this.col(ix, iz), this.col(ix + 1, iz), this.col(ix, iz + 1), this.col(ix + 1, iz + 1), (wx & 3) * 0.25, (wz & 3) * 0.25, y);
  }

  /** The first place to stand above the high-water line, or -1. */
  floorAt(wx: number, wz: number, maxY = 104): number { return this.standAt(wx, wz, DRY_Y, maxY); }

  /** The lowest open cell on solid ground from `lo` up, or -1. */
  standAt(wx: number, wz: number, lo = 2, maxY = 104): number {
    let below = this.densityAt(wx, lo - 1, wz) > 0;
    for (let y = lo; y < maxY; y++) {
      const solid = this.densityAt(wx, y, wz) > 0;
      if (below && !solid) return y;
      below = solid;
    }
    return -1;
  }

  // --- the clock tower ------------------------------------------------------------

  /** Pick the clock tower's ground for a world whose portals come out near
   *  (ox, oz), and shape the land round it. */
  chooseSite(ox: number, oz: number): ClockSite {
    if (this.site) return this.site;
    const turn = hash2(this.seed ^ 0x51c4, 3, 4) * Math.PI * 2;
    let best = -1e9, bx = ox + 270, bz = oz;
    for (let k = 0; k < 220; k++) {
      const r = 225 + 145 * ((k * 0.618034) % 1), a = turn + k * 2.399963, x = Math.round(ox + Math.cos(a) * r), z = Math.round(oz + Math.sin(a) * r);
      const ux = (ox - x) / r, uz = (oz - z) / r, T = this.inland(x, z);
      // flats underfoot and on the way back, dry land behind it, the deep close by
      let s = -Math.abs(T + 0.08) * 6 - Math.abs(r - 290) / 90;
      s += Math.min(this.inland(x - ux * 38, z - uz * 38), 0.25) * 8;
      for (const q of [25, 55, 90]) { const v = this.inland(x + ux * q, z + uz * q); if (v < -0.28) s -= 1.6; }
      if (this.indexAt(x, z) === UPFLOW) s -= 2;
      if (s > best) { best = s; bx = x; bz = z; }
    }
    const dx = ox - bx, dz = oz - bz, dir = Math.abs(dx) > Math.abs(dz) ? (dx < 0 ? 1 : 3) : dz < 0 ? 0 : 2, base = 31, r = 13;
    this.site = {
      x: bx, z: bz, base, r, dir,
      door: { x: bx + DX[dir] * 9, y: base, z: bz + DZ[dir] * 9 },
      ledge: { x: bx - DX[dir] * 22, y: DRY_Y + 3, z: bz - DZ[dir] * 22 },
    };
    this.layRoad(ox, oz, this.site);
    this.cols.clear(); this.wide.clear(); this.hills.clear(); this.hopes.clear(); this.face_ = null; // (what was asked for while the road was laid knew of no road)
    return this.site;
  }
  /** Is this column part of that ground? Nothing grows or is built there. */
  nearClock(x: number, z: number, pad = 0): boolean {
    const s = this.site;
    return !!s && Math.hypot(x - s.x + DX[s.dir] * 6, z - s.z + DZ[s.dir] * 6) < 32 + pad;
  }

  // --- generation -----------------------------------------------------------------

  generate(chunk: Chunk): void {
    const bx = chunk.cx * CX, bz = chunk.cz * CZ;
    this.col(bx >> 2, bz >> 2); // (settles the clock's ground first)
    this.fill(chunk, bx, bz);
    const rand = mulberry32((hash2(this.seed ^ 0x7e20, chunk.cx, chunk.cz) * 4294967296) | 0);
    this.ores(chunk, rand);
    const floors: number[] = [], ceils: number[] = [];
    this.surface(chunk, bx, bz, floors, ceils);
    this.waterline(chunk, bx, bz);
    growPlaces(this, chunk, floors, ceils, rand);
    drawBuilt(this, chunk);
    drawFace(this, chunk);
  }

  private fill(chunk: Chunk, bx: number, bz: number): void {
    const ix0 = bx >> 2, iz0 = bz >> 2, L: Col[] = [], data = chunk.data;
    for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) L.push(this.col(ix0 + i, iz0 + j));
    for (let z = 0; z < CZ; z++) for (let x = 0; x < CX; x++) {
      const wx = bx + x, wz = bz + z, i = x | (z << 4);
      this.colPlace[i] = this.indexAt(wx, wz);
      const k = (z >> 2) * 5 + (x >> 2), a = L[k], b = L[k + 1], c = L[k + 5], d = L[k + 6], fx = (x & 3) * 0.25, fz = (z & 3) * 0.25;
      let lo = bil(a[0], b[0], c[0], d[0], fx, fz);
      for (let j = 0; j < LY - 1; j++) {
        const hi = bil(a[j + 1], b[j + 1], c[j + 1], d[j + 1], fx, fz), y0 = j * 4;
        for (let q = 0; q < 4; q++) {
          const y = y0 + q;
          data[i | (y << 8)] = lo + (hi - lo) * q * 0.25 > 0 ? N.CINDERSTONE : y <= HIGH_Y ? N.TIDE : B.AIR;
        }
        lo = hi;
      }
      data[i] = data[i | ((CY - 1) << 8)] = B.BEDROCK;
      for (let q = 1; q <= 4; q++) {
        if (hash3(this.seed ^ 0xbed1, wx, q, wz) < 0.85 - q * 0.2) data[i | (q << 8)] = B.BEDROCK;
        if (hash3(this.seed ^ 0xbed2, wx, CY - 1 - q, wz) < 0.85 - q * 0.2) data[i | ((CY - 1 - q) << 8)] = B.BEDROCK;
      }
    }
  }

  private ores(chunk: Chunk, rand: () => number): void {
    const d = chunk.data;
    const vein = (id: number, count: number, size: number, y0: number, y1: number): void => {
      for (let i = 0; i < count; i++) {
        let x = (rand() * 16) | 0, y = y0 + ((rand() * (y1 - y0)) | 0), z = (rand() * 16) | 0;
        for (let s = 0; s < size; s++) {
          if (x >= 0 && x < CX && z >= 0 && z < CZ && y > 0 && y < CY - 1 && d[x | (z << 4) | (y << 8)] === N.CINDERSTONE) d[x | (z << 4) | (y << 8)] = id;
          const r = rand();
          if (r < 0.34) x += r < 0.17 ? 1 : -1; else if (r < 0.67) z += r < 0.5 ? 1 : -1; else y += r < 0.85 ? 1 : -1;
        }
      }
    };
    vein(N.CINDER_QUARTZ, 14, 7, 10, 130);
    vein(N.CINDER_GOLD, 9, 5, 10, 120);
    vein(B.GRAVEL, 2, 12, 5, 45);
    vein(B.BLACKSTONE, 3, 10, 5, 60);
    // ancient debris: deep, rare and never in sight
    for (const [y0, y1, n] of [[8, 22, 1 + ((rand() * 3) | 0)], [8, 100, rand() < 0.4 ? 1 : 0]]) {
      let x = 1 + ((rand() * 14) | 0), z = 1 + ((rand() * 14) | 0);
      const y = y0 + ((rand() * (y1 - y0)) | 0);
      for (let s = 0; s < n; s++) {
        const i = x | (z << 4) | (y << 8), open = (v: number): boolean => v === B.AIR || v === N.TIDE;
        if (x > 0 && x < 15 && z > 0 && z < 15 && d[i] === N.CINDERSTONE && ![1, -1, 16, -16, 256, -256].some((o) => open(d[i + o]))) d[i] = B.ANCIENT_DEBRIS;
        if (rand() < 0.5) x += rand() < 0.5 ? 1 : -1; else z += rand() < 0.5 ? 1 : -1;
      }
    }
  }

  /** Skin every face for its place; collect floors (packed) and ceilings. */
  private surface(chunk: Chunk, bx: number, bz: number, floors: number[], ceils: number[]): void {
    const d = chunk.data;
    for (let z = 0; z < CZ; z++) for (let x = 0; x < CX; x++) {
      const i = x | (z << 4), wx = bx + x, wz = bz + z, b = this.colPlace[i];
      const patch = this.n.patch.noise(wx * 0.06, wz * 0.06), road = this.onRoad(wx, wz);
      let run = 0, open = 0, inSolid = true;
      for (let y = CY - 2; y >= 1; y--) {
        const id = d[i | (y << 8)];
        if (id === B.AIR || id === N.TIDE) {
          if (inSolid && id === B.AIR && y < CY - 7 && d[i | ((y + 1) << 8)] !== B.BEDROCK) {
            ceils.push(i | ((y + 1) << 8));
            if (b === UPFLOW) for (let k = 0; k < 3; k++) if (d[i | ((y + 1 + k) << 8)] === N.CINDERSTONE) d[i | ((y + 1 + k) << 8)] = N.COLUMN_ROCK;
          }
          inSolid = false; open = id === B.AIR || y > LOW_Y ? 1 : 2; run = 0;
          continue;
        }
        if (id === B.BEDROCK) { inSolid = true; open = 0; run = 99; continue; }
        if (!inSolid) { inSolid = true; run = 0; } else run++;
        if (open === 0 || run > 4) continue;
        if (run === 0 && open === 1) floors.push(i | (y << 8));
        if (id !== N.CINDERSTONE && (run !== 0 || id === B.ANCIENT_DEBRIS)) continue;
        const m = this.skin(b, run, open, y, patch, road, wx, wz);
        if (m) d[i | (y << 8)] = m;
      }
    }
  }

  /** The high-water line on banks too steep to walk: shore stones in the rock face. */
  private waterline(chunk: Chunk, bx: number, bz: number): void {
    const d = chunk.data, Y = HIGH_Y << 8, rock = (x: number, z: number): boolean => x >= 0 && z >= 0 && x < CX && z < CZ ? d[x | (z << 4) | Y] !== N.TIDE : this.densityAt(bx + x, HIGH_Y, bz + z) > 0;
    for (let z = 0; z < CZ; z++) for (let x = 0; x < CX; x++) {
      const i = x | (z << 4) | Y, id = d[i];
      if (id === N.TIDE || id === N.SHORE_STONE || (rock(x + 1, z) && rock(x - 1, z) && rock(x, z + 1) && rock(x, z - 1))) continue;
      if (hash3(this.seed ^ 0x7f2, bx + x, 1, bz + z) < 0.8) d[i] = N.SHORE_STONE;
    }
  }

  private skin(b: number, run: number, open: number, y: number, patch: number, road: boolean, wx: number, wz: number): number {
    const h = hash3(this.seed ^ 0x7f1, wx, y, wz);
    if (open === 2) return run === 0 ? (h < 0.35 ? B.MAGMA : B.BASALT) : 0;
    if (y === HIGH_Y && run === 0) return h < 0.9 ? N.SHORE_STONE : N.CINDERSTONE;
    if (y <= HIGH_Y) {
      // the flats: black gravel, glass sand, the old road, and the ore the tide leaves
      if (run > 1) return 0;
      if (run === 0) {
        if (road && h < 0.72) return N.FORGE_BRICK;
        if (y > LOW_Y + 1 && y < HIGH_Y - 3 && h < 0.3 && this.n.pool.noise(wx * 0.11 + 50, wz * 0.11) > 0.62) return N.TIDE_GLASS_ORE;
        if (y <= LOW_Y + 1) return h < 0.5 ? B.MAGMA : B.BASALT;
      }
      if (b === GLASS && run === 0 && patch < 0.42) return this.glassFloor(wx, wz);
      return patch > 0.3 ? N.GLASS_SAND : patch < -0.35 ? B.GRAVEL : patch < -0.1 ? B.BASALT : 0;
    }
    if (road && run === 0 && h < 0.6) return h < 0.42 ? N.FORGE_BRICK : B.BASALT;
    switch (b) {
      case GLASS: return run === 0 && patch + (h - 0.5) * 0.06 < 0.46 ? this.glassFloor(wx, wz) : run <= 2 ? N.GLASS_SAND : 0;
      case HEARTH: return run !== 0 ? 0 : !groundIll(this, wx, wz) ? N.HEARTH_SOIL : patch + (h - 0.5) * 0.3 > 0.52 ? N.SOOT : N.DRY_SOIL;
      case MOSS: return run !== 0 ? 0 : patch + (h - 0.5) * 0.4 < -0.5 ? B.BASALT : !this.barren ? N.GLOWMOSS : Math.abs(this.n.pool.noise(wx * 0.06 + 40, wz * 0.06) + this.n.pool.noise(wx * 0.21, wz * 0.21) * 0.2) < 0.05 ? N.MOSS_SPLIT : N.MOSS_DRY;
      case BONE: return run > 2 ? 0 : run || this.slipped || patch + (h - 0.5) * 0.2 < 0.1 ? N.ASH_SOIL : N.BED_UMBER;
      default: return N.COLUMN_ROCK;
    }
  }

  /** The floor of the flats, dull or not; it has split along long lines. */
  private glassFloor(wx: number, wz: number): number {
    return !groundDeaf(this, wx, wz) ? N.EAR : Math.abs(this.n.pool.noise(wx * 0.045 + 20, wz * 0.045) + this.n.pool.noise(wx * 0.17, wz * 0.17) * 0.22) < 0.035 ? N.EAR_CRACKED : N.EAR_DULL;
  }

  /** Is this cell rock on all four sides, so that lava put into it stays? */
  held(wx: number, y: number, wz: number): boolean {
    return this.densityAt(wx + 1, y, wz) > 0 && this.densityAt(wx - 1, y, wz) > 0 && this.densityAt(wx, y, wz + 1) > 0 && this.densityAt(wx, y, wz - 1) > 0;
  }
  poolNoise(x: number, z: number): number { return this.n.pool.noise(x * 0.034, z * 0.034) + this.n.pool.noise(x * 0.12, z * 0.12) * 0.18; }
  patchNoise(x: number, z: number): number { return this.n.patch.noise(x, z); }
}

const LABELS = ['listening_flats', 'bellows_wood', 'the_seedbed', 'keepsake_beds', 'the_updraught'];

function tri(a: Col, b: Col, c: Col, d: Col, fx: number, fz: number, y: number): number {
  const iy = y >> 2, fy = (y & 3) * 0.25, lo = bil(a[iy], b[iy], c[iy], d[iy], fx, fz), hi = bil(a[iy + 1], b[iy + 1], c[iy + 1], d[iy + 1], fx, fz);
  return lo + (hi - lo) * fy;
}
function bil(a: number, b: number, c: number, d: number, fx: number, fz: number): number {
  const ab = a + (b - a) * fx, cd = c + (d - c) * fx;
  return ab + (cd - ab) * fz;
}
