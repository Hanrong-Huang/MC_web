// The land inside the rifts. A rift's map is one piece, made by hand (well, by
// code) and the same in every world; the terrain workers and the game each
// build it once and cut their chunks out of it. Nothing here may touch the
// page: this runs in the workers too.

import { CX, CY, CZ, CHUNK_VOLUME, type Chunk } from '../engine/Chunk';
import type { DoorState } from '../engine/World';
import { buildCity } from './city/map';
import { homeCity } from './city/home';
import { buildUnder } from './city/under/map';
import { homeClock } from './clock/home';
import { homePatch } from './patch/home';
import { buildClock } from './clock/map';
import { homeGiant } from './giant/home';
import { buildGiant } from './giant/map';
import { buildNight } from './giant/night/map';
import { homeInk } from './ink/home';
import { buildHour } from './clock/hour/map';
import { buildInk } from './ink/map';
import { buildBack } from './ink/back/map';
import { homeBlank } from './ink/blankMap';
import { buildPatch } from './patch/map';

export interface Spot { x: number; y: number; z: number; yaw?: number }

/** A map being built: blocks, their facings, and named places in it. */
export class RiftMap {
  readonly chunks = new Map<string, Uint16Array>();
  readonly doors = new Map<string, DoorState>();
  readonly torches = new Map<string, number>();
  /** facing / shape of stairs, slabs, beds... (World.bedFacings) */
  readonly meta = new Map<string, number>();
  /** spawn points, triggers, camps: what the level looks up by name */
  readonly marks = new Map<string, Spot[]>();
  /** grass and leaves are tinted with this */
  tint: [number, number, number] = [0.8, 1, 0.55];
  /** two cities facing each other: from this height up, things fall up */
  split: number | null = null;
  /** the chunk written last: building goes on next to it */
  private last: Uint16Array | null = null;
  private lx = 0;
  private lz = 0;

  /** chunks still shared with the map this one was made from */
  private shared: Set<string> | null = null;

  /** Another map that starts as this one; the two share what stays the same. */
  copy(): RiftMap {
    const m = new RiftMap();
    for (const [k, c] of this.chunks) m.chunks.set(k, c);
    m.shared = new Set(this.chunks.keys());
    for (const [k, v] of this.doors) m.doors.set(k, { ...v });
    for (const [k, v] of this.torches) m.torches.set(k, v);
    for (const [k, v] of this.meta) m.meta.set(k, v);
    for (const [k, v] of this.marks) m.marks.set(k, v.slice());
    m.tint = this.tint; m.split = this.split;
    return m;
  }

  put(x: number, y: number, z: number, id: number, meta?: number): void {
    if (y < 0 || y >= CY) return;
    const cx = x >> 4, cz = z >> 4;
    let c = this.last ?? undefined;
    if (!c || cx !== this.lx || cz !== this.lz) {
      const k = `${cx},${cz}`;
      c = this.chunks.get(k);
      if (!c) this.chunks.set(k, c = new Uint16Array(CHUNK_VOLUME));
      else if (this.shared?.delete(k)) this.chunks.set(k, c = c.slice());
      this.last = c; this.lx = cx; this.lz = cz;
    }
    c[(x & 15) | ((z & 15) << 4) | (y << 8)] = id;
    if (meta !== undefined) this.meta.set(`${x},${y},${z}`, meta);
    else if (this.meta.size) this.meta.delete(`${x},${y},${z}`);
  }

  get(x: number, y: number, z: number): number {
    if (y < 0 || y >= CY) return 0;
    return this.chunks.get(`${x >> 4},${z >> 4}`)?.[(x & 15) | ((z & 15) << 4) | (y << 8)] ?? 0;
  }

  /** Fill a box, ends included. */
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, id: number): void {
    for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) this.put(x, y, z, id);
  }

  mark(name: string, x: number, y: number, z: number, yaw?: number): void {
    const l = this.marks.get(name);
    if (l) l.push({ x, y, z, yaw }); else this.marks.set(name, [{ x, y, z, yaw }]);
  }
  at(name: string): Spot { return this.marks.get(name)![0]; }
  all(name: string): Spot[] { return this.marks.get(name) ?? []; }
}

const BUILDERS: Record<string, (m: RiftMap) => void> = { city: buildCity, ink: buildInk, clock: buildClock, giant: buildGiant, patch: buildPatch };
/** What is different once a rift is the player's own: ways that were shut stand
 *  open, new places begin. (One line each; a rift without one stays as it was.) */
const HOMES: Record<string, (m: RiftMap) => void> = {
  city: homeCity,
  patch: homePatch,
  ink: (m) => { homeInk(m); homeBlank(m); },
  clock: homeClock,
  giant: homeGiant,
};
/** The other side of a rift: a second, harder way through it by its rule turned
 *  round, found in the place that is already yours. (One line each.) */
const DEEPS: Record<string, (m: RiftMap) => void> = { ink: buildBack, clock: buildHour, city: buildUnder, giant: buildNight };
/** the ones that can be walked into (one line each, so that each can be added by itself) */
const OPEN: Record<string, boolean> = {
  city: true,
  giant: true,
  clock: true,
  ink: true,
  patch: true,
};
const built = new Map<string, RiftMap>();
/** Is there anything behind this gate yet? */
export const isOpen = (id: string): boolean => !!OPEN[id];

/** The name of a rift's land after the clear, for riftMap and the terrain workers. */
export const homeOf = (id: string): string => `${id}+`;
/** ... and of its other side. */
export const deepOf = (id: string): string => `${id}-`;
export const hasDeep = (id: string): boolean => !!DEEPS[id];

export function riftMap(id: string): RiftMap {
  let m = built.get(id);
  if (m) return m;
  if (id.endsWith('+')) {
    const base = id.slice(0, -1);
    m = riftMap(base);
    if (HOMES[base]) { m = m.copy(); HOMES[base](m); }
  } else if (id.endsWith('-')) { m = new RiftMap(); DEEPS[id.slice(0, -1)]?.(m); } else { m = new RiftMap(); BUILDERS[id]?.(m); }
  built.set(id, m);
  return m;
}

/** WorldGenerator.generate for the rift dimension. */
export function generateRift(id: string, chunk: Chunk, doors: [string, DoorState][], torches: [string, number][], meta: [string, number][]): void {
  const m = riftMap(id), src = m.chunks.get(`${chunk.cx},${chunk.cz}`);
  if (src) {
    chunk.data.set(src);
    const here = (k: string): boolean => {
      const i = k.indexOf(','), j = k.lastIndexOf(',');
      return Math.floor(+k.slice(0, i) / CX) === chunk.cx && Math.floor(+k.slice(j + 1) / CZ) === chunk.cz;
    };
    for (const e of m.doors) if (here(e[0])) doors.push([e[0], { ...e[1] }]);
    for (const e of m.torches) if (here(e[0])) torches.push(e);
    for (const e of m.meta) if (here(e[0])) meta.push(e);
  }
  chunk.computeHeightmap();
  chunk.scanTorches();
  chunk.ready = true;
  chunk.dirty = true;
}

export function riftTint(id: string, out: { r: number; g: number; b: number }): void {
  const t = riftMap(id).tint;
  out.r = t[0]; out.g = t[1]; out.b = t[2];
}
