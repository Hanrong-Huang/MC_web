// Camps before the clear: a chest, a bed and a few bits of furniture may stand
// within a few steps of a camp you have reached. Everything else in a run stays
// as it was made. What stands there is part of the run's progress: it is written
// down with it and put back when its chunk comes in again.

import { B } from '../../engine/Blocks';
import { ChestState, FurnaceState } from '../../engine/Inventory';
import type { ChestSave, FurnaceSave, SlotData } from '../../engine/Persistence';
import type { Run } from '../run/Run';
import type { Spot } from '../build';
import type { CampSave } from './land';

/** how far from the camp, and how many blocks each camp takes */
const REACH = 5, MOST = 16;
const FURNITURE = new Set<number>([B.CHEST, B.BARREL, B.BED, B.BED_HEAD, B.TABLE, B.FURNACE, B.FURNACE_LIT, B.TORCH, B.SOUL_TORCH, B.LANTERN, B.SOUL_LANTERN, B.CAMPFIRE, B.FLOWER_POT, B.CAKE, B.BOOKSHELF]);

export class Camps {
  constructor(private run: Run) {}
  /** the last camp walked to: one without a fire keeps its things too, though you start again from the one before */
  private get far(): number { return Math.min(this.run.level.parts.length - 1, Math.max(this.run.part, this.run.save.far ?? 0)); }

  /** where camp `i` is, and where else it has been */
  private spots(i: number): Spot[] { const { level, map } = this.run, q = level.parts[i], all = [q.camp, ...(q.was ?? [])]; return all.filter((n, k) => all.indexOf(n) === k).map((n) => map.at(n)); }

  /** The camp this cell belongs to, or -1. */
  private at(x: number, y: number, z: number): number {
    const { level } = this.run;
    for (let i = 0; i <= this.far; i++) for (const c of this.spots(i)) {
      const up = level.parts[i].up ?? 1, h = up > 0 ? y - Math.floor(c.y) : Math.ceil(c.y) - 1 - y;
      if (h >= -1 && h <= 3 && Math.hypot(x + 0.5 - c.x, z + 0.5 - c.z) <= REACH) return i;
    }
    return -1;
  }
  private own(x: number, y: number, z: number): boolean {
    const id = this.run.world.getBlock(x, y, z);
    return FURNITURE.has(id) && this.run.map.get(x, y, z) !== id;
  }

  /** May this cell be changed? With `held` something is put there, without it is taken. */
  may(x: number, y: number, z: number, held?: number): boolean {
    const i = this.at(x, y, z);
    if (i < 0) return false;
    if (held === undefined) return this.own(x, y, z);
    return FURNITURE.has(held) && this.count(i) < MOST;
  }

  private cells(i: number, f: (x: number, y: number, z: number) => void): void {
    const seen = new Set<string>();
    for (const c of this.spots(i)) for (let cx = Math.floor(c.x), cz = Math.floor(c.z), y0 = Math.floor(c.y), y = y0 - 4; y <= y0 + 4; y++) for (let z = cz - REACH; z <= cz + REACH; z++) for (let x = cx - REACH; x <= cx + REACH; x++) if (this.own(x, y, z) && this.at(x, y, z) === i) { const k = `${x},${y},${z}`; if (!seen.has(k)) { seen.add(k); f(x, y, z); } }
  }
  private count(i: number): number { let n = 0; this.cells(i, () => n++); return n; }

  /** Put back what stands at the camps, chunk by chunk as they come in. */
  open(): void {
    this.run.world.onChunkInstalled = (cx, cz) => {
      const s = this.run.save.camp, w = this.run.world;
      if (!s) return;
      for (const [x, y, z, id, meta, torch] of s.cells) {
        if (Math.floor(x / 16) !== cx || Math.floor(z / 16) !== cz) continue;
        const k = `${x},${y},${z}`;
        if (torch !== undefined) w.torchFacings.set(k, torch);
        w.setBlock(x, y, z, id);
        if (meta !== undefined) w.bedFacings.set(k, meta);
        const be = s.be[k];
        if (be && !w.blockEntities.has(k)) w.blockEntities.set(k, be.type === 'chest' ? ChestState.from(be as ChestSave) : FurnaceState.from(be as FurnaceSave));
      }
    };
  }

  /** Write down what stands there now. Camps too far off to be loaded stay as they were noted. */
  keep(): void {
    const w = this.run.world, was = this.run.save.camp, out: CampSave = { cells: [], be: {} };
    const loaded = (x: number, z: number): boolean => !!w.getChunk(Math.floor(x / 16), Math.floor(z / 16))?.ready;
    const note = (x: number, y: number, z: number): void => {
      const k = `${x},${y},${z}`, meta = w.bedFacings.get(k), torch = w.torchFacings.get(k), be = w.blockEntities.get(k);
      out.cells.push([x, y, z, w.getBlock(x, y, z), ...(meta !== undefined || torch !== undefined ? [meta ?? 0] : []), ...(torch !== undefined ? [torch] : [])] as CampSave['cells'][number]);
      if (be && !be.isEmpty()) out.be[k] = be.serialize();
    };
    for (let i = 0; i <= this.far; i++) this.cells(i, (x, y, z) => { if (loaded(x, z) && !out.cells.some((c) => c[0] === x && c[1] === y && c[2] === z)) note(x, y, z); });
    for (const c of was?.cells ?? []) if (!loaded(c[0], c[2])) { out.cells.push(c); const k = `${c[0]},${c[1]},${c[2]}`; if (was!.be[k]) out.be[k] = was!.be[k]; }
    if (out.cells.length) this.run.save.camp = out; else delete this.run.save.camp;
  }

  dispose(): void { this.run.world.onChunkInstalled = () => {}; }
}

/** What a run that is thrown away leaves behind: the furniture and what was in it. */
export function salvaged(s: CampSave | undefined): SlotData[] {
  const out: SlotData[] = [];
  for (const c of s?.cells ?? []) if (c[3] !== B.BED_HEAD) out.push({ id: c[3] === B.FURNACE_LIT ? B.FURNACE : c[3], count: 1 });
  for (const be of Object.values(s?.be ?? {})) for (const x of be.type === 'chest' ? be.slots : [(be as FurnaceSave).input, (be as FurnaceSave).fuel, (be as FurnaceSave).output]) if (x) out.push({ ...x });
  return out;
}
