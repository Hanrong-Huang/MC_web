// Where the rifts stand in a world: their gates, the ring of stones beside the
// start, and the ground kept free for what a finished rift adds later. All of it
// follows from the terrain generator alone, so the workers that build the land,
// the game and the map each work it out for themselves and agree. Nothing here
// may touch the page: this runs in the workers too.

import type { WorldGenerator } from '../engine/WorldGenerator';
import { CY } from '../engine/Chunk';
import { hash2 } from '../engine/Noise';
import { NS_CELL, planNetherCell } from '../engine/NetherStructures';
import { LandGen } from '../engine/nether/LandGen';
import type { RiftId } from './ids';

const SEA = 64;
/** the first terrain version with the ruins, the ring and the free ground in it */
export const RIFT_LAND = 3;

export type GateId = Exclude<RiftId, 'patch'>;
export const GATE_IDS: readonly GateId[] = ['city', 'ink', 'clock', 'giant'];

/** A gate: two cells wide, four high. */
export interface GateSpot<I = RiftId> {
  id: I;
  dim: 'overworld' | 'nether';
  /** middle of the light, and the height you stand at */
  x: number; y: number; z: number;
  /** the side it is come upon from: 0 = -z, 1 = -x, 2 = +z, 3 = +x */
  dir: number;
  /** the left one of its two cells */
  bx: number; bz: number;
}
export interface RingStone { id: GateId; /** middle of its foot */ x: number; y: number; z: number; /** way to the middle of the ring */ dir: number }
export interface Ring { x: number; y: number; z: number; stones: RingStone[]; gate: GateSpot }
export interface RiftPlaces { spawn: { x: number; y: number; z: number }; gates: Record<GateId, GateSpot>; ring: Ring; /** the old way down to the Nether, lit since before you came */ old: GateSpot<'nether'> }
/** any of them */
export type AnyGate = GateSpot<RiftId | 'nether'>;

export const DX = [0, -1, 0, 1] as const, DZ = [-1, 0, 1, 0] as const;
/** the direction code that points most nearly along (dx, dz) */
const toward = (dx: number, dz: number): number => (Math.abs(dx) > Math.abs(dz) ? (dx < 0 ? 1 : 3) : dz < 0 ? 0 : 2);

/** how far the paved part of a gate and of the ring reaches */
export const GATE_R = 6, RING_R = 6;

function gate<I extends RiftId | 'nether'>(id: I, dim: GateSpot['dim'], bx: number, y: number, bz: number, dir: number): GateSpot<I> {
  const alongX = (dir & 1) === 0;
  return { id, dim, bx, bz, y, dir, x: bx + (alongX ? 1 : 0.5), z: bz + (alongX ? 0.5 : 1) };
}

/** A cell of the ground around a gate: u runs across it (its light is u 0..1), v away from the viewer. */
export const cellX = (g: AnyGate, u: number, v: number): number => g.bx + ((g.dir & 1) === 0 ? u : -DX[g.dir] * v);
export const cellZ = (g: AnyGate, u: number, v: number): number => g.bz + ((g.dir & 1) === 0 ? -DZ[g.dir] * v : u);

const known = new WeakMap<WorldGenerator, RiftPlaces>();

/** The places of this world, worked out the first time they are asked for. */
export function riftPlaces(gen: WorldGenerator): RiftPlaces {
  let p = known.get(gen);
  if (p) return p;
  const was = gen.dimension;
  gen.dimension = 'overworld'; // (biome names are asked for by dimension)
  try {
    const s = gen.findSpawn(), sx = Math.floor(s.x), sz = Math.floor(s.z);
    const taken: [number, number, number][] = [];
    const city = land(gen, 'city', sx, sz, 225, 385, 270, taken);
    const ring = ringAt(gen, sx, sz, city);
    const ink = land(gen, 'ink', sx, sz, 430, 930, 560, taken);
    const giant = land(gen, 'giant', sx, sz, 430, 930, 680, taken);
    const old = land(gen, 'nether', sx, sz, 140, 300, 190, taken);
    p = { spawn: s, gates: { city, ink, giant, clock: clockAt(gen, sx, sz) }, ring, old };
  } finally { gen.dimension = was; }
  known.set(gen, p);
  return p;
}

/** Lowest and highest ground around a gate and before it, or null where it
 *  can't stand: water, lava, a landform, a ravine. */
function footing(gen: WorldGenerator, x: number, z: number, R: number, wet: boolean): [number, number] | null {
  let lo = 999, hi = 0;
  for (let k = 0; k < 21; k++) {
    const a = k * 0.7854 + 0.2, r = k === 0 ? 0 : k < 5 ? R * 0.5 : k < 13 ? R : R + 1.5;
    const px = Math.round(x + Math.cos(a) * r), pz = Math.round(z + Math.sin(a) * r), i = gen.slot(px, pz), h = gen.cH[i];
    if (h > 116 || gen.cF[i] !== 0 || gen.cL[i] !== 0 || (!wet && h < SEA + 2) || gen.ravineMask(px, pz) > 0) return null;
    if (h < lo) lo = h;
    if (h > hi) hi = h;
  }
  return [lo, hi];
}

/** places that suit a rift, by the name of the land */
const LIKES: Partial<Record<AnyGate['id'], RegExp>> = {
  city: /plains|meadow|flower|savanna|lavender|cherry/,
  ink: /karst|bamboo|cherry|autumn|lotus|lavender/,
  giant: /plains|meadow|flower|savanna/,
};
/** thick forest: nobody would see the gate for the trees */
const DARK = /jungle|dark_forest|old_growth|mushroom|swamp|hot_spring/;

function land<I extends RiftId | 'nether'>(gen: WorldGenerator, id: I, sx: number, sz: number, r0: number, r1: number, want: number, taken: [number, number, number][]): GateSpot<I> {
  const S = gen.seed ^ (id === 'city' ? 0x51c1 : id === 'ink' ? 0x51c2 : id === 'giant' ? 0x51c3 : 0x51c5), N = 260, turn = hash2(S, 1, 2) * Math.PI * 2;
  let best = -1e9, bx = 0, bz = 0, by = 0;
  // from what is asked for down to whatever there is
  for (let pass = 0; pass < 4 && best === -1e9; pass++) {
    const steep = [3, 6, 14, 99][pass], apart = [1.1, 0.8, 0.45, 0][pass];
    for (let k = 0; k < N; k++) {
      const r = r0 + (r1 - r0) * ((k * 0.618034) % 1), a = turn + k * 2.399963;
      const x = Math.round(sx + Math.cos(a) * r), z = Math.round(sz + Math.sin(a) * r);
      if (gen.heightAt(x, z) < SEA + 2) continue;
      if (taken.some((t) => Math.abs(Math.atan2(Math.sin(a - t[2]), Math.cos(a - t[2]))) < apart || Math.hypot(x - t[0], z - t[1]) < 160)) continue;
      const f = footing(gen, x, z, GATE_R + 1, false);
      if (!f || f[1] - f[0] > steep) continue;
      const label = gen.biomeLabel(x, z);
      let score = -(f[1] - f[0]) * 3 - Math.abs(r - want) / (id === 'city' || id === 'nether' ? 25 : 60) + (LIKES[id]?.test(label) ? 7 : 0) - (DARK.test(label) ? 9 : 0) - Math.max(0, f[1] - 92) * 0.4;
      if (score <= best || gen.inVillage(x, z, 14) || gen.nearLandmark(x, z, 12)) continue;
      // a dry walk there is worth something
      for (let q = 1; q < 12; q++) if (gen.heightAt(Math.round(sx + (x - sx) * q / 12), Math.round(sz + (z - sz) * q / 12)) < SEA) score -= id === 'city' || id === 'nether' ? 1.6 : 0.5;
      if (score > best) { best = score; bx = x; bz = z; by = Math.round((f[0] + f[1]) / 2); }
    }
  }
  if (best === -1e9) { // hardly any land at all: the driest column, wherever it is within reach
    let top = -1;
    for (let k = 0; k < 1200; k++) {
      const r = r0 + (r1 + 60 - r0) * ((k * 0.618034) % 1), a = turn + k * 2.399963, x = Math.round(sx + Math.cos(a) * r), z = Math.round(sz + Math.sin(a) * r), h = gen.heightAt(x, z);
      if (h > top && gen.cF[gen.slot(x, z)] === 0 && !gen.inVillage(x, z, 14) && !gen.nearLandmark(x, z, 12)) { top = h; bx = x; bz = z; by = Math.max(h, SEA + 1); }
    }
  }
  taken.push([bx, bz, Math.atan2(bz - sz, bx - sx)]);
  return gate(id, 'overworld', bx, by + 1, bz, toward(sx - bx, sz - bz));
}

/** The four stones, a few steps from where a new player wakes up, the city's on
 *  the side its gate lies. */
function ringAt(gen: WorldGenerator, sx: number, sz: number, city: GateSpot): Ring {
  const way = Math.atan2(city.z - sz, city.x - sx);
  let best = -1e9, cx = sx, cz = sz;
  for (let d = 11; d <= 19; d += 2) {
    for (let k = 0; k < 16; k++) {
      const a = way + k * Math.PI / 8, x = Math.round(sx + Math.cos(a) * d), z = Math.round(sz + Math.sin(a) * d);
      const f = footing(gen, x, z, RING_R + 1, true);
      if (!f || gen.inVillage(x, z, RING_R + 2) || gen.nearLandmark(x, z, RING_R + 2)) continue;
      // level, close, on the way to the first gate, and seen between two stones
      const score = -(f[1] - f[0]) * 3 - (f[0] < SEA + 1 ? 12 : 0) - (d - 11) * 0.5 + Math.cos(a - way) * 2 + Math.abs(Math.sin(a * 2)) * 4;
      if (score > best) { best = score; cx = x; cz = z; }
    }
  }
  if (best === -1e9) { cx = sx + 12; }
  const first = toward(city.x - cx, city.z - cz), order: GateId[] = ['city', 'ink', 'clock', 'giant'];
  const stones = order.map((id, i): RingStone => {
    const d = (first + i) & 3, x = cx + DX[d] * RING_R, z = cz + DZ[d] * RING_R;
    return { id, x, y: Math.max(gen.heightAt(x, z), SEA) + 1, z, dir: (d + 2) & 3 };
  });
  const y = Math.max(gen.heightAt(cx, cz), SEA) + 1;
  return { x: cx, y, z: cz, stones, gate: gate('patch', 'overworld', cx, y, cz, (first + 1) & 3) };
}

/** The clock tower's gate, in the Nether: 200 to 400 blocks from where a portal
 *  built at the start would come out. */
function clockAt(gen: WorldGenerator, sx: number, sz: number): GateSpot {
  const ox = Math.floor(sx / 8), oz = Math.floor(sz / 8), n = gen.nether;
  if (n instanceof LandGen) { // it stands on the high shelf, dry at every tide; the low door is ClockSite's own
    const s = n.chooseSite(ox, oz);
    return gate('clock', 'nether', s.ledge.x, s.ledge.y, s.ledge.z, (s.dir + 2) & 3);
  }
  const turn = hash2(gen.seed ^ 0x51c4, 3, 4) * Math.PI * 2;
  let best = -1e9, bx = ox + 260, by = 40, bz = oz;
  for (let k = 0; k < 150; k++) {
    const r = 215 + 170 * ((k * 0.618034) % 1), a = turn + k * 2.399963, x = Math.round(ox + Math.cos(a) * r), z = Math.round(oz + Math.sin(a) * r);
    const p = planNetherCell(gen.seed, Math.floor(x / NS_CELL), Math.floor(z / NS_CELL));
    if (p && x >= p.x0 - 14 && x <= p.x1 + 14 && z >= p.z0 - 14 && z <= p.z1 + 14) continue;
    const y = n.floorAt(x, z, 84);
    if (y < 0) continue;
    let bad = 0;
    for (let q = 0; q < 8; q++) {
      const b = q * Math.PI / 4, f = n.floorAt(Math.round(x + Math.cos(b) * 5), Math.round(z + Math.sin(b) * 5), 84);
      bad += f < 0 ? 5 : Math.min(5, Math.abs(f - y));
    }
    for (let h = 1; h < 12; h++) if (n.densityAt(x, y + h, z) > 0) { bad += 12 - h; break; }
    const score = -bad - Math.abs(r - 290) / 40;
    if (score > best) { best = score; bx = x; by = y; bz = z; }
    if (best > -3) break;
  }
  return gate('clock', 'nether', bx, by, bz, toward(ox - bx, oz - bz));
}

// --- ground kept free ------------------------------------------------------------

/** Is this column inside the clearing of a gate, the ring or a teacup? Nothing
 *  tall grows there. */
export function keptClear(gen: WorldGenerator, x: number, z: number): boolean {
  const p = riftPlaces(gen), R = GATE_R + 3;
  for (const g of landGates(p)) {
    const dx = x - g.bx, dz = z - g.bz;
    if (dx * dx + dz * dz > 900) continue;
    if (dx * dx + dz * dz < R * R) return true;
    // the way up to it
    const out = dx * DX[g.dir] + dz * DZ[g.dir], off = (g.dir & 1) === 0 ? dx - 0.5 : dz - 0.5;
    if (out > 0 && out < 24 && Math.abs(off) < 5) return true;
  }
  const rx = x - p.ring.x, rz = z - p.ring.z;
  if (rx * rx + rz * rz < (RING_R + 4) * (RING_R + 4)) return true;
  const c = cupAt(gen, Math.floor(x / CUP_CELL), Math.floor(z / CUP_CELL));
  return !!c && (x - c.x) * (x - c.x) + (z - c.z) * (z - c.z) < CUP_R * CUP_R;
}
/** all that stand in the main world */
export const landGates = (p: RiftPlaces): AnyGate[] => [p.gates.city, p.gates.ink, p.gates.giant, p.old];

/** The same for buildings, with room to spare. */
export function keptFrom(gen: WorldGenerator, x: number, z: number, pad: number): boolean {
  const p = riftPlaces(gen), R = GATE_R + 8 + pad;
  for (const g of landGates(p)) if (Math.hypot(x - g.x, z - g.z) < R) return true;
  if (Math.hypot(x - p.ring.x, z - p.ring.z) < R) return true;
  for (let gz = Math.floor((z - 40) / CUP_CELL); gz <= Math.floor((z + 40) / CUP_CELL); gz++) for (let gx = Math.floor((x - 40) / CUP_CELL); gx <= Math.floor((x + 40) / CUP_CELL); gx++) {
    const c = cupAt(gen, gx, gz);
    if (c && Math.hypot(x - c.x, z - c.z) < CUP_R + 6 + pad) return true;
  }
  return false;
}

/** After the Inverted City: an island hanging upside down. `y` is its flat
 *  ground, which looks down; its body goes up from there, houses hang below. */
export interface IslandSpot { x: number; y: number; z: number; r: number }
/** After the Giant's Room: a teacup on the grass, `y` the height you stand at. */
export interface CupSpot { x: number; y: number; z: number }

export const ISLE_CELL = 192, CUP_CELL = 160;
/** what an island needs under its ground, over it, and between it and the land */
export const ISLE_BELOW = 9, ISLE_ABOVE = 11, ISLE_GAP = 14;
const CUP_R = 8;

const cells = new WeakMap<WorldGenerator, { isles: Map<string, IslandSpot | null>; cups: Map<string, CupSpot | null> }>();
const cellsOf = (gen: WorldGenerator): { isles: Map<string, IslandSpot | null>; cups: Map<string, CupSpot | null> } => {
  let c = cells.get(gen);
  if (!c) cells.set(gen, c = { isles: new Map(), cups: new Map() });
  return c;
};
function cached<T>(m: Map<string, T | null>, gx: number, gz: number, make: () => T | null): T | null {
  const k = `${gx},${gz}`;
  let v = m.get(k);
  if (v === undefined) { if (m.size > 1024) m.clear(); m.set(k, v = make()); }
  return v;
}

/** Room for an island of size `r` over (x, z), `up` higher than it needs to be. */
export function freeIsle(gen: WorldGenerator, x: number, z: number, r: number, up: number): IslandSpot | null {
  if (gen.heightAt(x, z) < SEA) return null;
  let hi = SEA;
  for (let a = 0; a < 30; a++) { const q = r * [1, 0.75, 0.4][a % 3]; hi = Math.max(hi, gen.heightAt(Math.round(x + Math.cos(a * 2.4) * q), Math.round(z + Math.sin(a * 2.4) * q))); }
  const y = hi + ISLE_GAP + ISLE_BELOW + up;
  if (y + ISLE_ABOVE > CY - 4 || gen.nearIsland(x, z, r + 6)) return null; // (the ordinary floating ones)
  return { x, y, z, r };
}

type Free = (x: number, z: number, r: number) => boolean;
/** The free air of ISLE_CELL square (gx, gz), if it has any over land; with `ok`,
 *  the first place there that suits it (src/echoes builds there). */
export function islandAt(gen: WorldGenerator, gx: number, gz: number, ok?: Free): IslandSpot | null {
  const find = (): IslandSpot | null => {
    const S = gen.seed ^ 0x51d1, p = riftPlaces(gen);
    for (let k = 0; k < 14; k++) {
      const r = 8 + Math.floor(hash2(S ^ (k * 7 + 1), gx, gz) * 6), room = r + 4;
      const x = gx * ISLE_CELL + room + Math.floor(hash2(S ^ (k * 7 + 2), gx, gz) * (ISLE_CELL - 2 * room));
      const z = gz * ISLE_CELL + room + Math.floor(hash2(S ^ (k * 7 + 3), gx, gz) * (ISLE_CELL - 2 * room));
      const s = freeIsle(gen, x, z, r, Math.floor(hash2(S ^ (k * 7 + 4), gx, gz) * 10));
      if (!s || Math.hypot(x - p.ring.x, z - p.ring.z) < 48 || landGates(p).some((g) => Math.hypot(x - g.x, z - g.z) < 40)) continue;
      if (!ok || ok(x, z, r)) return s;
    }
    return null;
  };
  return ok ? find() : cached(cellsOf(gen).isles, gx, gz, find);
}

/** A level patch of grass at (x, z), whatever lies around it. */
export function freeCup(gen: WorldGenerator, x: number, z: number): CupSpot | null {
  const f = footing(gen, x, z, 5, false);
  return !f || f[1] - f[0] > 2 || gen.inVillage(x, z, 12) || gen.nearLandmark(x, z, 10) ? null : { x, y: gen.heightAt(x, z) + 1, z };
}

/** The level patch of grass kept in CUP_CELL square (gx, gz), if there is one; with
 *  `ok`, the first place there that suits it. */
export function cupAt(gen: WorldGenerator, gx: number, gz: number, ok?: Free): CupSpot | null {
  const find = (): CupSpot | null => {
    const S = gen.seed ^ 0x51d2, p = riftPlaces(gen), was = gen.dimension;
    if (hash2(S, gx, gz) > 0.75) return null;
    gen.dimension = 'overworld';
    try {
      for (let k = 0; k < 10; k++) {
        const x = gx * CUP_CELL + 12 + Math.floor(hash2(S ^ (k * 5 + 1), gx, gz) * (CUP_CELL - 24)), z = gz * CUP_CELL + 12 + Math.floor(hash2(S ^ (k * 5 + 2), gx, gz) * (CUP_CELL - 24));
        if (!/plains|meadow|flower|savanna|cherry|lavender|autumn|birch|^forest$/.test(gen.biomeLabel(x, z))) continue;
        const f = footing(gen, x, z, 5, false);
        if (!f || f[1] - f[0] > 1) continue;
        if (Math.hypot(x - p.ring.x, z - p.ring.z) < 40 || landGates(p).some((g) => Math.hypot(x - g.x, z - g.z) < 44)) continue;
        if (gen.inVillage(x, z, 12) || gen.nearLandmark(x, z, 10)) continue;
        if (!ok || ok(x, z, CUP_R - 1)) return { x, y: gen.heightAt(x, z) + 1, z };
      }
      return null;
    } finally { gen.dimension = was; }
  };
  return ok ? find() : cached(cellsOf(gen).cups, gx, gz, find);
}
