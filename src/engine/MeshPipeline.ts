// From dirty chunks to meshes on screen. Each frame it hands the most wanted
// chunks to the mesh workers and puts a measured amount of what came back on
// the GPU, so a burst of new chunks is spread over frames instead of landing
// in one.
//
// Who goes first: chunks someone is waiting to see change (an edit), then
// chunks without a mesh (nearest and in view first), then the trickle of
// remeshes from flowing water and lava. Those last ones wait a little, longer
// where nobody can see them, and are done once for several steps: springs
// running in caves all around used to remesh the same near chunks over and over
// while the rest of the view waited.

import type { World } from './World';
import type { Chunk } from './Chunk';
import type { Renderer } from './Renderer';
import type { Atlas } from './Textures';
import type { MeshJob, MeshChunkSnap } from './mesh-worker';
import type { ChunkMeshData, MeshDoor, MeshRedstone } from './Mesher';
import { buildChunkGeometry } from './Mesher';
import { chunkGeometryFromArrays } from './Renderer';
import { chunkKey } from './Chunk';

interface Lane {
  worker: Worker;
  /** chunk key -> Chunk.version the worker holds a copy of */
  sent: Map<string, number>;
  /** jobs posted and not back yet */
  busy: number;
}
interface Done extends ChunkMeshData { id: number; key: string; cx: number; cz: number; ms: number; miss?: boolean }

/** jobs a worker may have waiting: one to work on, one so it never idles */
const PER_LANE = 2;

/** ms a fluid remesh waits for more changes, by distance (chunks, squared) */
function softDelay(d2: number): number { return d2 <= 2 ? 150 : d2 <= 10 ? 500 : 1500; }

function meshBytes(d: ChunkMeshData): number {
  let n = 0;
  for (const g of [d.solid, d.water]) if (g) n += g.positions.byteLength + g.lights.byteLength + g.tints.byteLength + g.uvs.byteLength + g.indices.byteLength;
  return n;
}

export class MeshPipeline {
  /** chunk keys being meshed off-thread */
  readonly inFlight = new Set<string>();
  /** time a chunk takes to mesh (ms, smoothed) and chunks handled last frame */
  ms = 0;
  perFrame = 0;
  /** most bytes to upload in one frame */
  uploadCap = 1_500_000;

  private lanes: Lane[] = [];
  private tried = false;
  private jobId = 0;
  /** newest job shown per chunk: a late result never replaces a newer one */
  private shown = new Map<string, number>();
  private urgentJobs = new Set<number>();
  private ready: Done[] = [];
  private pick: { c: Chunk; score: number }[] = [];

  /** the atlas' opaque tiles as the current meshes have them */
  private holeless: Uint8Array;

  constructor(private world: World, private renderer: Renderer, private atlas: Atlas, private lanesWanted = 1) {
    this.holeless = atlas.opaque.tiles.slice();
  }

  /** Finished meshes still waiting to be shown. */
  get waiting(): number { return this.ready.length; }

  /** One frame's share. `budgetMs` bounds the work done here on this thread. */
  update(px: number, pz: number, budgetMs: number): void {
    if (this.ready.length) this.show(budgetMs);
    if (this.world.dirtySet.size === 0) { this.perFrame = this.inFlight.size; return; }
    const pcx = Math.floor(px / 16), pcz = Math.floor(pz / 16);
    if (this.start()) this.dispatch(pcx, pcz);
    else this.meshHere(pcx, pcz, budgetMs);
  }

  /** The unloaded chunk's mesh is gone, and so is the workers' copy of it. */
  forget(key: string): void {
    // (a mesh of it still on its way belongs to the chunk that just left, or
    // to the other dimension's chunk of the same name)
    if (this.inFlight.has(key) || this.ready.length > 0) this.shown.set(key, this.jobId);
    else this.shown.delete(key);
    for (const l of this.lanes) if (l.sent.delete(key)) l.worker.postMessage({ type: 'drop', key });
  }

  /** The graphics context went away: every mesh has to be made again. */
  remeshAll(): void {
    for (const c of this.world.chunks.values()) { c.meshed = false; this.world.markDirty(c.cx, c.cz); }
  }

  /** A resource pack replaced tiles. Where one gained or lost its holes, the
   *  meshes have it on the wrong side: tell the workers and mesh again. */
  tilesChanged(): void {
    const tiles = this.atlas.opaque.tiles;
    if (tiles.every((v, i) => v === this.holeless[i])) return;
    this.holeless = tiles.slice();
    for (const l of this.lanes) l.worker.postMessage({ type: 'opaque', opaque: this.atlas.opaque });
    this.renderer.distrustTiles();
    for (const k of this.inFlight) this.shown.set(k, this.jobId); // (still sorted the old way)
    for (const d of this.ready) this.shown.set(d.key, this.jobId);
    this.remeshAll();
  }

  dispose(): void {
    for (const l of this.lanes) l.worker.terminate();
    this.lanes.length = 0;
    this.ready.length = 0;
  }

  /** Fill `pick` with the `n` chunks to do next, best first. */
  private choose(pcx: number, pcz: number, n: number): void {
    const { world, pick } = this;
    pick.length = 0;
    const now = performance.now();
    for (const key of world.dirtySet) {
      const c = world.chunks.get(key);
      if (!c || !c.ready) { world.dirtySet.delete(key); continue; }
      if (this.inFlight.has(key)) continue; // one job at a time per chunk, so results come in order
      const dx = c.cx - pcx, dz = c.cz - pcz;
      let score = world.streamOrder(dx, dz);
      if (c.meshed) {
        if (c.urgent) score -= 10_000;
        else {
          const wait = now - c.dirtyAt;
          const seen = this.renderer.culler.sees(key, c.trickled);
          if (wait < (seen ? softDelay(dx * dx + dz * dz) : 10_000)) continue;
          score += 10_000;
        }
      }
      if (pick.length === n && score >= pick[n - 1].score) continue;
      if (!world.neighborsReady(c.cx, c.cz)) continue; // the mesher reads all nine
      let i = pick.length < n ? pick.length : n - 1;
      while (i > 0 && pick[i - 1].score > score) { pick[i] = pick[i - 1]; i--; }
      pick[i] = { c, score };
    }
  }

  private dispatch(pcx: number, pcz: number): void {
    // an edit may go past the usual limit: it shouldn't wait for the streaming
    let room = 0;
    for (const l of this.lanes) room += Math.max(0, PER_LANE - l.busy);
    this.choose(pcx, pcz, Math.max(room, 1));
    for (const { c } of this.pick) {
      const urgent = c.meshed && c.urgent;
      if (room <= 0 && !urgent) break;
      let lane = this.lanes[0];
      for (const l of this.lanes) if (l.busy < lane.busy) lane = l;
      if (lane.busy > PER_LANE + 1) break;
      const id = ++this.jobId;
      const { job, transfers } = this.buildJob(lane, c, id);
      lane.worker.postMessage({ type: 'job', job }, transfers);
      lane.busy++;
      room--;
      if (urgent) this.urgentJobs.add(id);
      this.inFlight.add(c.key);
      this.taken(c);
    }
    this.perFrame = this.inFlight.size;
  }

  /** The chunk's current state is being meshed; a later edit marks it again. */
  private taken(c: Chunk): void {
    c.dirty = false;
    c.urgent = false;
    c.trickled = 0;
    this.world.dirtySet.delete(c.key);
  }

  /** No workers here: mesh on this thread, as much as fits. */
  private meshHere(pcx: number, pcz: number, budgetMs: number): void {
    const t0 = performance.now();
    this.perFrame = 0;
    do {
      this.choose(pcx, pcz, 1);
      const c = this.pick[0]?.c;
      if (!c) break;
      const m0 = performance.now();
      const data = buildChunkGeometry(this.world, c, this.atlas);
      this.ms = this.ms * 0.9 + (performance.now() - m0) * 0.1;
      this.taken(c);
      this.put(c, data);
      this.perFrame++;
    } while (performance.now() - t0 < budgetMs);
  }

  private put(c: Chunk, data: ChunkMeshData): void {
    c.meshed = true;
    this.renderer.setChunkGeometry(c.key, c.cx, c.cz, chunkGeometryFromArrays(data));
  }

  private onDone(lane: Lane, d: Done): void {
    lane.busy--;
    this.inFlight.delete(d.key);
    if (d.miss) {
      // the worker lacked a chunk version we thought it had: resend everything
      lane.sent.clear();
      const c = this.world.chunks.get(d.key);
      if (c) { this.world.markDirty(c.cx, c.cz); }
      return;
    }
    this.ms = this.ms * 0.9 + d.ms * 0.1;
    this.ready.push(d);
  }

  /** Put finished meshes on screen within the frame's upload and time budget
   *  (always at least one); edits get twice the room. */
  private show(budgetMs: number): void {
    const t0 = performance.now();
    let bytes = 0, shown = 0;
    const keep: Done[] = [];
    for (const d of this.ready) {
      const urgent = this.urgentJobs.has(d.id);
      const size = meshBytes(d);
      if (shown > 0 && (bytes + size > this.uploadCap * (urgent ? 2 : 1) || (!urgent && performance.now() - t0 > budgetMs))) { keep.push(d); continue; }
      this.urgentJobs.delete(d.id);
      const c = this.world.chunks.get(d.key);
      // unloaded meanwhile (or unloaded and back): not this chunk's mesh
      if (!c || !c.ready || (this.shown.get(d.key) ?? 0) >= d.id) continue;
      this.shown.set(d.key, d.id);
      this.put(c, d);
      bytes += size; shown++;
    }
    this.ready = keep;
  }

  /** Lazily start the workers; false when there are none here. */
  private start(): boolean {
    if (this.tried) return this.lanes.length > 0;
    this.tried = true;
    if (typeof Worker === 'undefined') return false;
    try {
      const rects = this.atlas.allRects();
      for (let i = 0; i < this.lanesWanted; i++) {
        const worker = new Worker(new URL('./mesh-worker.ts', import.meta.url), { type: 'module' });
        const lane: Lane = { worker, sent: new Map(), busy: 0 };
        worker.postMessage({ type: 'init', rects, opaque: this.atlas.opaque });
        worker.onmessage = (e: MessageEvent) => this.onDone(lane, e.data as Done);
        worker.onerror = () => this.failed();
        this.lanes.push(lane);
      }
    } catch {
      this.failed();
    }
    return this.lanes.length > 0;
  }

  /** Fall back to meshing on this thread; whatever was under way starts over. */
  private failed(): void {
    for (const l of this.lanes) l.worker.terminate();
    this.lanes.length = 0;
    for (const k of this.inFlight) {
      const c = this.world.chunks.get(k);
      if (c) this.world.markDirty(c.cx, c.cz);
    }
    this.inFlight.clear();
  }

  /** Snapshot the 3x3 chunk region + the world state the mesher reads, with
   *  transferable buffers. */
  private buildJob(lane: Lane, center: Chunk, id: number): { job: MeshJob; transfers: Transferable[] } {
    const { world } = this;
    const { cx, cz } = center;
    const chunks: (MeshChunkSnap | null)[] = [];
    const transfers: Transferable[] = [];
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const c = world.getChunk(cx + dx, cz + dz);
        if (!c || !c.ready) { chunks.push(null); continue; }
        if (lane.sent.get(c.key) === c.version) { // the worker has it
          chunks.push({ cx: c.cx, cz: c.cz, ver: c.version });
          continue;
        }
        const data = c.data.slice();
        const heightmap = c.heightmap.slice();
        const torches = new Uint32Array(c.torches), glowers = new Uint32Array(c.glowers);
        chunks.push({ cx: c.cx, cz: c.cz, ver: c.version, data, heightmap, torches, glowers });
        transfers.push(data.buffer, heightmap.buffer, torches.buffer, glowers.buffer);
        lane.sent.set(c.key, c.version);
      }
    }
    const tint = world.columnTints(cx, cz); // cached per chunk (worker-computed)
    transfers.push(tint.buffer);
    const job: MeshJob = {
      id, key: chunkKey(cx, cz), cx, cz, chunks, tint,
      // state entries of the chunk itself + 1 block (door halves, liquid edges)
      torchFacings: world.torchFacings.around(cx, cz),
      bedFacings: world.bedFacings.around(cx, cz),
      doorStates: world.doorStates.around(cx, cz) as [string, MeshDoor][],
      redstoneStates: world.redstoneStates.around(cx, cz) as [string, MeshRedstone][],
      redstonePower: world.redstonePower.around(cx, cz),
      waterLevels: world.waterLevels.around(cx, cz),
      lavaLevels: world.lavaLevels.around(cx, cz),
      ...(world.split !== null ? { split: world.split } : {}),
    };
    return { job, transfers };
  }
}
