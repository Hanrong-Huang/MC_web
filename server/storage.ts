// How a world is written down, shared by the Node file and the Durable
// Object's tables.

import type { WorldData, Ban, Mute, Person } from './core';
import { isDim, type CellState, type Claim, type EntState, type NetMode, type Place, type PlayerSave } from '../src/net/protocol';

/** Everything about a world that isn't a row of its own. */
export interface Meta {
  seed: number; genV: number; mode: NetMode; dayTime: number; weather: WorldData['weather']; weatherLeft: number; nextId: number;
  spawn?: Place; seedSpawn?: Place;
  homes: Record<string, Place>; warps: Record<string, Place>; claims: Claim[]; bans: Ban[]; mutes: Record<string, Mute>;
}

export function metaOf(w: WorldData): Meta {
  const now = Date.now();
  return {
    seed: w.seed, genV: w.genV, mode: w.mode, dayTime: w.dayTime, weather: w.weather, weatherLeft: w.weatherLeft, nextId: w.nextId,
    ...(w.spawn ? { spawn: w.spawn } : {}), ...(w.seedSpawn ? { seedSpawn: w.seedSpawn } : {}),
    homes: Object.fromEntries(w.homes), warps: Object.fromEntries(w.warps), claims: w.claims, bans: [...w.bans.values()],
    mutes: Object.fromEntries([...w.mutes].filter(([, m]) => m.until > now)),
  };
}

export function assemble(m: Meta, rows: {
  cells: Map<string, CellState>; players: Map<string, PlayerSave>; people: Map<string, Person>; vehicles: Map<string, EntState>;
}): WorldData {
  return {
    seed: m.seed, genV: m.genV, mode: m.mode, dayTime: m.dayTime, weather: m.weather, weatherLeft: m.weatherLeft, nextId: m.nextId, ...rows,
    ...(m.spawn ? { spawn: m.spawn } : {}), ...(m.seedSpawn ? { seedSpawn: m.seedSpawn } : {}),
    homes: new Map(Object.entries(m.homes)), warps: new Map(Object.entries(m.warps)), claims: m.claims,
    bans: new Map(m.bans.map((b) => [b.name.toLowerCase(), b])), mutes: new Map(Object.entries(m.mutes)),
  };
}

// --- cells in boxes ------------------------------------------------------------------
// The Durable Object keeps changed cells in boxes of 16×16×16, one row each:
// building in one place writes one row instead of one per block, and opening a
// world reads hundreds of rows instead of tens of thousands. (Reads and writes
// are what the free plan counts.)

const BOX = 16;

/** The box a cell (`dim|x,y,z`) is in. */
export function boxOf(key: string): string {
  const bar = key.indexOf('|');
  const [x, y, z] = key.slice(bar + 1).split(',');
  return `${key.slice(0, bar)}|${Math.floor(+x / BOX)},${Math.floor(+y / BOX)},${Math.floor(+z / BOX)}`;
}

/** What a box holds, without the parts its key says already. */
export function packBox(box: string, cells: ReadonlyMap<string, CellState>): string {
  const bar = box.indexOf('|'), d = box.slice(0, bar);
  const [bx, by, bz] = box.slice(bar + 1).split(',').map(Number);
  const out: unknown[] = [];
  for (let y = by * BOX; y < (by + 1) * BOX; y++) for (let z = bz * BOX; z < (bz + 1) * BOX; z++) for (let x = bx * BOX; x < (bx + 1) * BOX; x++) {
    const c = cells.get(`${d}|${x},${y},${z}`);
    if (!c) continue;
    const { d: _d, k: _k, id, ...more } = c;
    const i = (y - by * BOX) * BOX * BOX + (z - bz * BOX) * BOX + (x - bx * BOX);
    out.push(i, Object.keys(more).length ? { id, ...more } : id);
  }
  return JSON.stringify(out);
}

export function unpackBox(box: string, text: string, into: Map<string, CellState>): void {
  const bar = box.indexOf('|'), d = box.slice(0, bar);
  if (!isDim(d)) return;
  const [bx, by, bz] = box.slice(bar + 1).split(',').map(Number);
  const list = JSON.parse(text) as (number | Omit<CellState, 'd' | 'k'>)[];
  for (let n = 0; n + 1 < list.length; n += 2) {
    const i = list[n] as number, v = list[n + 1];
    const k = `${bx * BOX + i % BOX},${by * BOX + Math.floor(i / (BOX * BOX))},${bz * BOX + Math.floor(i / BOX) % BOX}`;
    into.set(`${d}|${k}`, typeof v === 'number' ? { d, k, id: v } : { d, k, ...v });
  }
}
