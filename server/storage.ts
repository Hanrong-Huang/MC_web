// How a world is written down, shared by the Node file and the Durable
// Object's tables. Everything added after the first version is optional, so an
// older world loads as it is: nothing stored is ever dropped or rewritten in
// an incompatible way, and code from before these fields simply ignores them.

import type { WorldData, Ban, Mute } from './core';
import type { CellState, Claim, EntState, NetMode, Place, PlayerSave } from '../src/net/protocol';
import type { Account } from './accounts';

/** What the first version stored about the world as a whole. */
export interface Meta1 {
  seed: number; mode: NetMode; dayTime: number;
  homes?: Record<string, Place>; spawn?: Place; weather?: WorldData['weather']; weatherLeft?: number;
}
/** Added later, kept apart so that older code writing Meta1 can't lose it. */
export interface Meta2 {
  genV: number; nextId: number; modern?: boolean; seedSpawn?: Place;
  warps?: Record<string, Place>; claims?: Claim[]; bans?: Ban[]; mutes?: Record<string, Mute>;
}

export const meta1 = (w: WorldData): Meta1 => ({
  seed: w.seed, mode: w.mode, dayTime: w.dayTime, homes: Object.fromEntries(w.homes),
  ...(w.spawn ? { spawn: w.spawn } : {}), weather: w.weather, weatherLeft: w.weatherLeft,
});

export function meta2(w: WorldData): Meta2 {
  const now = Date.now();
  return {
    genV: w.genV, nextId: w.nextId, ...(w.modern ? { modern: true } : {}), ...(w.seedSpawn ? { seedSpawn: w.seedSpawn } : {}),
    warps: Object.fromEntries(w.warps), claims: w.claims, bans: [...w.bans.values()],
    mutes: Object.fromEntries([...w.mutes].filter(([, m]) => m.until > now)),
  };
}

/** A world from what was stored. No Meta2 = it was made before terrain
 *  versions, so its land is version 1 and must stay that way. */
export function assemble(m: Meta1, m2: Partial<Meta2> | undefined, rows: {
  cells: Map<string, CellState>; players: Map<string, PlayerSave>; accounts: Map<string, Account>; vehicles: Map<string, EntState>;
}): WorldData {
  return {
    seed: m.seed, mode: m.mode, dayTime: m.dayTime ?? 0.1, genV: m2?.genV ?? 1, ...rows,
    homes: new Map(Object.entries(m.homes ?? {})), ...(m.spawn ? { spawn: m.spawn } : {}),
    ...(m2?.seedSpawn ? { seedSpawn: m2.seedSpawn } : {}),
    weather: m.weather ?? 'clear', weatherLeft: m.weatherLeft ?? 300,
    warps: new Map(Object.entries(m2?.warps ?? {})), claims: m2?.claims ?? [],
    bans: new Map((m2?.bans ?? []).map((b) => [b.name.toLowerCase(), b])), mutes: new Map(Object.entries(m2?.mutes ?? {})),
    nextId: m2?.nextId ?? 1, modern: m2?.modern ?? false,
  };
}
