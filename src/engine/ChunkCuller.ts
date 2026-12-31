// Which chunk geometry is worth drawing. A chunk's triangles lie in order of
// height, so any band of its 16-high sections is one index range and culling
// below a chunk's surface costs no extra draw calls. (Its opaque part and the
// part with holes are two such runs in the same buffers.)
//
// Occlusion: a line of sight only ever runs one way along each axis, so per
// octant around the camera the sections are visited outwards, and one is seen
// if a neighbour nearer the camera is, and lets light through from the face it
// was entered by (sectionGraph). That is on the safe side: nothing visible is
// ever dropped. It only depends on the section the camera is in, so it is
// worked out again when that changes or a chunk does, not every frame.

import * as THREE from 'three';
import { SECTIONS } from './Sections';

interface Entry {
  cx: number; cz: number;
  graph: Uint8Array | null;
  meshes: THREE.Mesh[];
  /** seen sections, from..to (to < from: none) */
  lo: number; hi: number;
  /** the seen ones exactly, as bits */
  mask: number;
  /** the frame it came in: drawn once wherever it is, so its buffers go to the
   *  GPU now and not all at once when you turn round */
  fresh: boolean;
  /** when it has faded in (ms): until then you see through it */
  solidAt: number;
}

/** what a chunk mesh carries for the culler */
export interface SectionRange {
  starts: Uint32Array | null; from: number; count: number;
  /** solid parts only: 0 the opaque one, 1 the one with holes */
  part?: 0 | 1;
}

const SIDE = 41;            // chunks across the grid (views up to 18 chunks + margin)
const MID = SIDE >> 1;
const LEVELS = SECTIONS + 1; // one open level above the world
const HERE = 64;            // the camera's own section: every way out is open

export class ChunkCuller {
  /** off: everything in view is drawn whole (for comparing pictures) */
  occlusion = true;
  /** a place that knows better which chunks can't be seen (behind a tower, inside it) */
  hidden: ((cx: number, cz: number) => boolean) | null = null;
  camera: THREE.Camera | null = null;
  /** sections drawn / there, for the debug overlay */
  shown = 0;
  total = 0;

  private map = new Map<string, Entry>();
  private dirty = true;
  private lookedAt = -1e9;
  /** when the next chunk is done fading in */
  private solidNext = Infinity;
  private camCx = NaN; private camCz = NaN; private camS = NaN;
  private entered = new Uint8Array(SIDE * SIDE * LEVELS);
  private seen = new Uint8Array(SIDE * SIDE * LEVELS);
  private cols: (Entry | undefined)[] = new Array(SIDE * SIDE);
  private frustum = new THREE.Frustum();
  private pm = new THREE.Matrix4();
  private box = new THREE.Box3();

  set(key: string, cx: number, cz: number, meshes: THREE.Mesh[], graph: Uint8Array | null, solidAt = 0): void {
    const old = this.map.get(key);
    // the same openings as before (most edits): what is seen stays the same
    const same = !!old && !!old.graph && !!graph && old.graph.every((v, i) => v === graph[i]);
    // an edit may have opened a wall: look again this very frame
    if (old && !same) this.lookedAt = -1e9;
    const e: Entry = { cx, cz, graph, meshes, lo: same ? old.lo : 0, hi: same ? old.hi : SECTIONS - 1, mask: same ? old.mask : -1, fresh: true, solidAt };
    this.map.set(key, e);
    this.range(e);
    if (!same) this.dirty = true;
  }

  delete(key: string): void {
    if (this.map.delete(key)) this.dirty = true;
  }

  /** Could any of these sections (bits) of a chunk be seen from here? */
  sees(key: string, sections: number): boolean {
    const e = this.map.get(key);
    return !e || (e.mask & sections) !== 0;
  }

  /** Pick what this camera draws. Call right before the main render. */
  apply(camera: THREE.PerspectiveCamera): void {
    this.camera = camera;
    camera.updateMatrixWorld();
    const p = camera.position;
    const cx = Math.floor(p.x / 16), cz = Math.floor(p.z / 16);
    const s = Math.max(0, Math.min(SECTIONS, Math.floor(p.y / 16)));
    // (while chunks stream in, new ones count as seen whole until the next look)
    const now = performance.now();
    if (now > this.solidNext) this.dirty = true;
    if ((this.dirty && now - this.lookedAt > 120) || cx !== this.camCx || cz !== this.camCz || s !== this.camS) {
      this.lookedAt = now;
      this.camCx = cx; this.camCz = cz; this.camS = s;
      this.dirty = false;
      this.search();
    }
    this.frustum.setFromProjectionMatrix(this.pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    this.shown = this.total = 0;
    for (const e of this.map.values()) {
      let vis = e.hi >= e.lo;
      if (vis) {
        // (a little wider than the cells: leaning plants and swaying tops)
        this.box.min.set(e.cx * 16 - 1.5, e.lo * 16 - 1.5, e.cz * 16 - 1.5);
        this.box.max.set(e.cx * 16 + 17.5, e.hi * 16 + 18.5, e.cz * 16 + 17.5);
        vis = this.frustum.intersectsBox(this.box) && !this.hidden?.(e.cx, e.cz);
      }
      this.total += SECTIONS;
      if (vis) this.shown += e.hi - e.lo + 1;
      for (const m of e.meshes) {
        m.visible = e.fresh || (vis && (m.userData.range as SectionRange).count > 0);
        m.frustumCulled = false;
      }
      e.fresh = false;
    }
  }

  /** Everything counts again: for passes from another point of view (shadows
   *  fall from hills you can't see). three.js culls those by itself. */
  showAll(): void {
    for (const e of this.map.values()) for (const m of e.meshes) { m.visible = true; m.frustumCulled = true; }
  }

  /** The seen band as an index range of each mesh, and its turn. Opaque blocks
   *  go first, then those with holes; but where you are and right next to it the
   *  leaves in your face still go before the land they hide. */
  private range(e: Entry): void {
    const far = Math.min(2, Math.max(Math.abs(e.cx - this.camCx), Math.abs(e.cz - this.camCz)) || 0);
    for (const m of e.meshes) {
      const r = m.userData.range as SectionRange;
      if (r.part !== undefined) m.renderOrder = far * 2 + r.part - 6;
      if (!r.starts) { r.from = 0; r.count = Infinity; continue; }
      if (e.hi < e.lo) { r.from = 0; r.count = 0; continue; }
      // (solid geometry runs from the top down, water from the bottom up)
      const a = r.starts[e.lo], b = r.starts[e.hi + 1];
      r.from = Math.min(a, b);
      r.count = Math.abs(b - a);
    }
  }

  private search(): void {
    const { cols, seen, entered, camCx, camCz } = this;
    cols.fill(undefined);
    const row = SIDE * LEVELS;
    let reach = 0;
    for (const e of this.map.values()) {
      const x = e.cx - camCx + MID, z = e.cz - camCz + MID;
      if (x < 0 || z < 0 || x >= SIDE || z >= SIDE) continue;
      cols[z * SIDE + x] = e;
      reach = Math.max(reach, Math.abs(x - MID), Math.abs(z - MID));
    }
    if (!this.occlusion) {
      for (const e of this.map.values()) { e.lo = 0; e.hi = SECTIONS - 1; e.mask = -1; this.range(e); }
      return;
    }
    const now = performance.now();
    this.solidNext = Infinity;
    for (const e of this.map.values()) if (e.solidAt > now && e.solidAt < this.solidNext) this.solidNext = e.solidAt;
    seen.fill(0);
    const s0 = this.camS;
    for (let o = 0; o < 8; o++) {
      const sx = o & 1 ? 1 : -1, sy = o & 2 ? 1 : -1, sz = o & 4 ? 1 : -1;
      // the three faces you leave by going this way, and the ones you come in by
      const outX = sx > 0 ? 1 : 2, outY = sy > 0 ? 4 : 8, outZ = sz > 0 ? 16 : 32;
      const inX = sx > 0 ? 2 : 1, inY = sy > 0 ? 8 : 4, inZ = sz > 0 ? 32 : 16;
      for (let z = -reach; z <= reach; z++) { const a = (MID + z) * row; entered.fill(0, a + (MID - reach) * LEVELS, a + (MID + reach + 1) * LEVELS); }
      entered[(MID * SIDE + MID) * LEVELS + s0] = HERE;
      for (let iz = 0; iz <= reach; iz++) {
        for (let ix = 0; ix <= reach; ix++) {
          const col = (MID + sz * iz) * SIDE + MID + sx * ix;
          const c = cols[col], g = c && c.solidAt <= now ? c.graph : null;
          for (let s = s0; s >= 0 && s < LEVELS; s += sy) {
            const i = col * LEVELS + s;
            const m = entered[i];
            if (m === 0) continue;
            seen[i] = 1;
            let out = 63; // above the world, or a chunk not (quite) there yet: open
            if (g && s < SECTIONS && m !== HERE) {
              out = 0;
              const b = s * 6;
              if (m & inX) out |= g[b + (sx > 0 ? 1 : 0)];
              if (m & inY) out |= g[b + (sy > 0 ? 3 : 2)];
              if (m & inZ) out |= g[b + (sz > 0 ? 5 : 4)];
            }
            if (out & outX && ix < reach) entered[i + sx * LEVELS] |= inX;
            if (out & outY && s + sy >= 0 && s + sy < LEVELS) entered[i + sy] |= inY;
            if (out & outZ && iz < reach) entered[i + sz * SIDE * LEVELS] |= inZ;
          }
        }
      }
    }
    for (let c = 0; c < cols.length; c++) {
      const e = cols[c];
      if (!e) continue;
      let lo = SECTIONS, hi = -1, mask = 0;
      for (let s = 0; s < SECTIONS; s++) if (seen[c * LEVELS + s]) { if (lo > s) lo = s; hi = s; mask |= 1 << s; }
      e.lo = lo; e.hi = hi; e.mask = mask;
      this.range(e);
    }
  }
}
