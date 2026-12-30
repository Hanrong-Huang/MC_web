// Where the echoes of beaten rifts stand in the main world, and drawing them
// into the land. All of it follows from the seed and a small plan kept in the
// save, so the workers that make the land and the game agree. A spot whose land
// somebody has changed before the echo came is given up, or the thing stands
// somewhere else near by. Nothing here may touch the page: workers run it too.

import { CX, CZ, CY, type Chunk } from '../engine/Chunk';
import { hash2 } from '../engine/Noise';
import type { WorldGenerator } from '../engine/WorldGenerator';
import { CUP_CELL, DX, DZ, ISLE_CELL, RIFT_LAND, cupAt, freeCup, freeIsle, islandAt, riftPlaces, type CupSpot, type GateSpot, type IslandSpot } from '../rifts/places';
import { dial } from '../rifts/gate/ruins';
import { drawCup, drawSewing } from './cups';
import { drawIsle } from './isles';
import { RUIN_R, drawRuin, type RuinSpot } from './ruins';

/** What the save remembers of where they stand. */
export interface EchoPlan {
  /** the rifts whose echo has begun */
  on: { city?: 1; ink?: 1; clock?: 1; giant?: 1 };
  /** spots given up, "i3,-4" (i an island, c a cup, r a ruin) */
  off: string[];
  /** spots moved: x, y, z and an island's size */
  at: Record<string, [number, number, number, number]>;
  /** not there yet: it appears before the player's eyes */
  hold?: string;
}
export const emptyPlan = (): EchoPlan => ({ on: {}, off: [], at: {} });
export type EchoKind = 'i' | 'c' | 'r';
export interface Spot { key: string; kind: EchoKind; x: number; y: number; z: number; /** how far it reaches */ r: number }

/** the ruins stand further apart */
export const RUIN_CELL = 208;
const CELL: Record<EchoKind, number> = { i: ISLE_CELL, c: CUP_CELL, r: RUIN_CELL };
const OF: Record<EchoKind, 'city' | 'giant' | 'clock'> = { i: 'city', c: 'giant', r: 'clock' };
/** blocks a cup's saucer and handle reach, and how far its buttons lie about */
export const CUP_REACH = 7, SEWING = 44;

/** A plan with its lists ready to be asked. */
class Known {
  readonly off: Set<string>;
  constructor(readonly plan: EchoPlan) { this.off = new Set(plan.off); if (plan.hold) this.off.add(plan.hold); }
}
const known = new WeakMap<EchoPlan, Known>();
const ask = (p: EchoPlan): Known => { let k = known.get(p); if (!k) known.set(p, k = new Known(p)); return k; };

const ruins = new WeakMap<WorldGenerator, Map<string, RuinSpot | null>>();
/** The level ground of RUIN_CELL square (gx, gz) for an old bell house. */
export function ruinAt(gen: WorldGenerator, gx: number, gz: number, ok?: (x: number, z: number, r: number) => boolean): RuinSpot | null {
  let m = ruins.get(gen);
  if (!m) ruins.set(gen, m = new Map());
  const k = `${gx},${gz}`;
  let v = ok ? undefined : m.get(k);
  if (v !== undefined) return v;
  v = null;
  const S = gen.seed ^ 0x51d3, p = riftPlaces(gen), was = gen.dimension;
  gen.dimension = 'overworld';
  try {
    for (let i = 0; i < 12; i++) {
      const x = gx * RUIN_CELL + 14 + Math.floor(hash2(S ^ (i * 5 + 1), gx, gz) * (RUIN_CELL - 28)), z = gz * RUIN_CELL + 14 + Math.floor(hash2(S ^ (i * 5 + 2), gx, gz) * (RUIN_CELL - 28));
      if (gen.heightAt(x, z) < 65) continue;
      if (Math.hypot(x - p.ring.x, z - p.ring.z) < 44 || [p.gates.city, p.gates.ink, p.gates.giant].some((g) => Math.hypot(x - g.x, z - g.z) < 40)) continue;
      const y = level(gen, x, z, RUIN_R, 3);
      if (!y || !dryLand(gen, x, z) || gen.inVillage(x, z, 16) || gen.nearLandmark(x, z, 14)) continue;
      const cup = cupAt(gen, Math.floor(x / CUP_CELL), Math.floor(z / CUP_CELL));
      if (cup && Math.hypot(cup.x - x, cup.z - z) < 24) continue;
      if (ok && !ok(x, z, RUIN_R)) continue;
      v = { x, y, z, dir: Math.floor(hash2(S ^ 77, gx, gz) * 4), v: hash2(S ^ 78, gx, gz) };
      break;
    }
  } finally { gen.dimension = was; }
  if (!ok) { if (m.size > 512) m.clear(); m.set(k, v); }
  return v;
}
const dryLand = (gen: WorldGenerator, x: number, z: number): boolean => !/ocean|river|beach|swamp|hot_spring|mushroom|jungle/.test(gen.biomeLabel(x, z));
/** The height you stand at on ground no steeper than `most` across, or 0. */
function level(gen: WorldGenerator, x: number, z: number, R: number, most: number): number {
  let lo = 999, hi = 0;
  for (let k = 0; k < 17; k++) {
    const a = k * 0.7854 + 0.3, r = k === 0 ? 0 : k < 9 ? R * 0.55 : R, px = Math.round(x + Math.cos(a) * r), pz = Math.round(z + Math.sin(a) * r), i = gen.slot(px, pz), h = gen.cH[i];
    if (h > 118 || gen.cF[i] !== 0 || gen.cL[i] !== 0 || h < 65 || gen.ravineMask(px, pz) > 0) return 0;
    lo = Math.min(lo, h); hi = Math.max(hi, h);
  }
  return hi - lo > most ? 0 : Math.round((lo + hi) / 2) + 1;
}

/** The echo beside the gate you step out of: seen at once, wherever the others are. */
const firsts = new WeakMap<WorldGenerator, { i: IslandSpot | null; c: CupSpot | null }>();
export function firstSpots(gen: WorldGenerator): { i: IslandSpot | null; c: CupSpot | null } {
  let f = firsts.get(gen);
  if (f) return f;
  const p = riftPlaces(gen), was = gen.dimension;
  gen.dimension = 'overworld';
  const before = (g: GateSpot, d: number, a: number): [number, number] => { // so far out in front of it, turned by a
    const w = Math.atan2(DZ[g.dir], DX[g.dir]) + a;
    return [Math.round(g.x + Math.cos(w) * d), Math.round(g.z + Math.sin(w) * d)];
  };
  try {
    f = { i: null, c: null };
    for (let k = 0; k < 40 && !f.i; k++) {
      const [x, z] = before(p.gates.city, 44 + (k % 5) * 6, (k % 2 ? 1 : -1) * (0.15 + Math.floor(k / 2) * 0.05)), cell = islandAt(gen, Math.floor(x / ISLE_CELL), Math.floor(z / ISLE_CELL));
      if (cell && Math.hypot(cell.x - x, cell.z - z) < cell.r + 26) { if (Math.hypot(cell.x - p.gates.city.x, cell.z - p.gates.city.z) < 90) break; continue; }
      f.i = freeIsle(gen, x, z, 10, 3);
    }
    for (let k = 0; k < 60 && !f.c; k++) {
      const [x, z] = before(p.gates.giant, 17 + (k % 6) * 3, (k % 2 ? 1 : -1) * (0.45 + Math.floor(k / 6) * 0.12));
      f.c = freeCup(gen, x, z);
    }
  } finally { gen.dimension = was; }
  firsts.set(gen, f);
  return f;
}
/** the keys of those two: they lie in no square */
export const FIRST = { city: 'i*', giant: 'c*', /** the Nether gate's dial, whole again */ clock: 'n*' } as const;
/** The missing piece of the dial over the Clocktower's gate, or none where it isn't due. */
export const dialPiece = (gen: WorldGenerator, plan: EchoPlan): ReturnType<typeof dial> => (plan.on.clock && !ask(plan).off.has(FIRST.clock) ? dial(riftPlaces(gen).gates.clock, true) : []);
export function drawDial(gen: WorldGenerator, c: Chunk, plan: EchoPlan): void {
  for (const [x, y, z, id] of dialPiece(gen, plan)) if (gen.inChunk(c, x, z)) gen.put(c, x, y, z, id);
}

/** The spot of one square, moved or not, or null where there is none (any more). */
export function spotIn(gen: WorldGenerator, plan: EchoPlan, kind: EchoKind, gx: number, gz: number): Spot | null {
  const key = `${kind}${gx},${gz}`, k = ask(plan);
  if (k.off.has(key)) return null;
  return spot(gen, plan, key, kind, () => (kind === 'i' ? islandAt(gen, gx, gz) : kind === 'c' ? cupAt(gen, gx, gz) : ruinAt(gen, gx, gz)));
}
function spot(gen: WorldGenerator, plan: EchoPlan, key: string, kind: EchoKind, find: () => { x: number; y: number; z: number; r?: number } | null): Spot | null {
  const at = plan.at[key];
  const s = at ? { x: at[0], y: at[1], z: at[2], r: at[3] } : find();
  return s ? { key, kind, x: s.x, y: s.y, z: s.z, r: kind === 'i' ? s.r ?? 10 : kind === 'c' ? CUP_REACH : RUIN_R } : null;
}
export function firstOf(gen: WorldGenerator, plan: EchoPlan, kind: 'i' | 'c'): Spot | null {
  const key = `${kind}*`;
  return ask(plan).off.has(key) ? null : spot(gen, plan, key, kind, () => firstSpots(gen)[kind]);
}

/** Every spot of a kind whose middle may be within `reach` of a place. */
export function spotsNear(gen: WorldGenerator, plan: EchoPlan, kind: EchoKind, x: number, z: number, reach: number): Spot[] {
  if (!plan.on[OF[kind]]) return [];
  const c = CELL[kind], out: Spot[] = [], near = (s: Spot | null): void => { if (s && Math.hypot(s.x - x, s.z - z) <= reach) out.push(s); };
  for (let gz = Math.floor((z - reach) / c); gz <= Math.floor((z + reach) / c); gz++) for (let gx = Math.floor((x - reach) / c); gx <= Math.floor((x + reach) / c); gx++) near(spotIn(gen, plan, kind, gx, gz));
  if (kind !== 'r') near(firstOf(gen, plan, kind));
  return out;
}
export const ruinOf = (gen: WorldGenerator, s: Spot): RuinSpot => {
  const [gx, gz] = s.key.slice(1).split(',').map(Number), S = gen.seed ^ 0x51d3;
  return { x: s.x, y: s.y, z: s.z, dir: Math.floor(hash2(S ^ 77, gx, gz) * 4), v: hash2(S ^ 78, gx, gz) };
};

const touches = (s: Spot, cx: number, cz: number, r = s.r): boolean => s.x + r >= cx * CX && s.x - r < cx * CX + CX && s.z + r >= cz * CZ && s.z - r < cz * CZ + CZ;

/** Draw what stands in this chunk. The last thing done to new land. */
export function drawEchoes(gen: WorldGenerator, c: Chunk, plan: EchoPlan): void {
  const x = c.cx * CX + 8, z = c.cz * CZ + 8;
  for (const kind of ['i', 'c', 'r'] as const) {
    if (!plan.on[OF[kind]]) continue;
    for (const s of here(gen, plan, kind, x, z)) drawSpot(gen, c, s);
  }
}
/** Those that can reach the chunk round (x, z). (Each stays inside its square.) */
function* here(gen: WorldGenerator, plan: EchoPlan, kind: EchoKind, x: number, z: number): Generator<Spot> {
  const c = CELL[kind], a = spotIn(gen, plan, kind, Math.floor(x / c), Math.floor(z / c));
  if (a) yield a;
  if (kind !== 'r') { const b = firstOf(gen, plan, kind); if (b) yield b; }
}
export function drawSpot(gen: WorldGenerator, c: Chunk, s: Spot): void {
  if (s.kind === 'c' && touches(s, c.cx, c.cz, SEWING)) drawSewing(gen, c, s);
  if (!touches(s, c.cx, c.cz)) return;
  if (s.kind === 'i') drawIsle(gen, c, s); else if (s.kind === 'c') drawCup(gen, c, s); else drawRuin(gen, c, ruinOf(gen, s));
}

/** Daylight falls through the islands: for each column of a chunk under one, the
 *  height from which nothing counts as a roof (0 = as ever), or null. */
export function lidsOf(gen: WorldGenerator, cx: number, cz: number): Uint8Array | null {
  const plan = gen.echo;
  if (!plan || !plan.on.city || gen.genV < RIFT_LAND || gen.dimension !== 'overworld') return null;
  let out: Uint8Array | null = null;
  for (const s of here(gen, plan, 'i', cx * CX + 8, cz * CZ + 8)) {
    if (!touches(s, cx, cz)) continue;
    out ??= new Uint8Array(CX * CZ);
    for (let z = 0; z < CZ; z++) for (let x = 0; x < CX; x++) if (Math.hypot(cx * CX + x - s.x, cz * CZ + z - s.z) <= s.r + 1) out[z * CX + x] = Math.min(CY - 1, s.y - 10);
  }
  return out;
}

// --- when a rift is beaten ----------------------------------------------------------

/** Begin a rift's echo. `edited` are the chunks of the main world somebody has
 *  changed: a spot on one of them moves, or is given up. */
export function begin(gen: WorldGenerator, plan: EchoPlan, id: 'city' | 'ink' | 'clock' | 'giant', edited: Iterable<string>, hold = true, editedNether: ReadonlySet<string> = new Set()): EchoPlan {
  const p: EchoPlan = { on: { ...plan.on, [id]: 1 }, off: plan.off.slice(), at: { ...plan.at } };
  if (plan.on[id]) return plan;
  const kind: EchoKind | null = id === 'city' ? 'i' : id === 'giant' ? 'c' : id === 'clock' ? 'r' : null;
  if (!kind) return p;
  if (id === 'clock') { // (its first change is in the Nether)
    if (dial(riftPlaces(gen).gates.clock, true).some(([x, , z]) => editedNether.has(`${Math.floor(x / CX)},${Math.floor(z / CZ)}`))) p.off.push(FIRST.clock); else if (hold) p.hold = FIRST.clock;
  }
  const set = new Set(edited), c = CELL[kind];
  const free = (x: number, z: number, r: number): boolean => {
    for (let cz = Math.floor((z - r) / CZ); cz <= Math.floor((z + r) / CZ); cz++) for (let cx = Math.floor((x - r) / CX); cx <= Math.floor((x + r) / CX); cx++) if (set.has(`${cx},${cz}`)) return false;
    return true;
  };
  const cells = new Set<string>();
  for (const k of set) { const [cx, cz] = k.split(',').map(Number); cells.add(`${Math.floor(cx * CX / c)},${Math.floor(cz * CZ / c)}`); }
  for (const k of cells) {
    const [gx, gz] = k.split(',').map(Number), key = `${kind}${k}`, s = spotIn(gen, p, kind, gx, gz);
    if (!s || free(s.x, s.z, s.r + 1)) continue;
    const ok = (x: number, z: number, r: number): boolean => free(x, z, r + 1);
    const to = kind === 'i' ? islandAt(gen, gx, gz, ok) : kind === 'c' ? cupAt(gen, gx, gz, ok) : ruinAt(gen, gx, gz, ok);
    if (to) p.at[key] = [to.x, to.y, to.z, (to as IslandSpot).r ?? 0]; else p.off.push(key);
  }
  const first = id === 'city' ? FIRST.city : id === 'giant' ? FIRST.giant : null;
  if (first) {
    const s = firstOf(gen, p, kind as 'i' | 'c');
    if (s && !free(s.x, s.z, s.r + 1)) p.off.push(first); else if (s && hold) p.hold = first;
  }
  return { ...p }; // (a new one: what was asked of it on the way is remembered by the old)
}

/** What a save says, with only what makes sense left in it. */
export function readPlan(v: unknown): EchoPlan {
  const o = v as Partial<EchoPlan> | undefined, p = emptyPlan();
  if (!o || typeof o !== 'object') return p;
  for (const id of ['city', 'ink', 'clock', 'giant'] as const) if (o.on?.[id]) p.on[id] = 1;
  if (Array.isArray(o.off)) p.off = o.off.filter((k) => typeof k === 'string' && /^[icrn](\*|-?\d+,-?\d+)$/.test(k));
  if (o.at && typeof o.at === 'object') for (const [k, a] of Object.entries(o.at)) if (/^[icr]-?\d+,-?\d+$/.test(k) && Array.isArray(a) && a.length >= 4 && a.every((n) => Number.isInteger(n))) p.at[k] = [a[0], a[1], a[2], a[3]];
  return p; // (what was held back is simply there after a reload)
}
