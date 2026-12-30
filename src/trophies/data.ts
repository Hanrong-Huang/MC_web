// One trophy from each boss: which block it is, what it does for whoever is
// within sixteen blocks of it. One of a kind is enough: more do nothing more.

import { E } from '../echoes/ids';
import { RIFT_IDS, type RiftId } from '../rifts/ids';

export const TROPHY_OF: Record<RiftId, number> = { city: E.TILE_LANTERN, ink: E.LIVING_PICTURE, clock: E.HOUSE_CLOCK, giant: E.TIN_CAT, patch: E.BLANK_BLOCK };
export const RIFT_OF = new Map<number, RiftId>(RIFT_IDS.map((r) => [TROPHY_OF[r], r]));
/** how far each one reaches */
export const REACH = 16;
/** all five within this of the unpainted block open a light of your own */
export const TOGETHER = 16;

/** soft: no harm from a fall; dye: dyeing uses none up; fire: furnaces go twice as fast; cat: burstpods keep away */
export type Boon = 'soft' | 'dye' | 'fire' | 'cat';
export const BOON: Partial<Record<number, Boon>> = { [E.TILE_LANTERN]: 'soft', [E.LIVING_PICTURE]: 'dye', [E.HOUSE_CLOCK]: 'fire', [E.TIN_CAT]: 'cat' };

/** Where one stands: `dim` is a dimension's name, or a rift's for one that is your own. */
export interface Placed { id: number; dim: string; x: number; y: number; z: number }

/** Is this boon felt here? One or ten of them make no difference. */
export function felt(list: readonly Placed[], boon: Boon, dim: string, x: number, y: number, z: number, reach = REACH): boolean {
  for (const p of list) if (BOON[p.id] === boon && p.dim === dim && (p.x + 0.5 - x) ** 2 + (p.y + 0.5 - y) ** 2 + (p.z + 0.5 - z) ** 2 <= reach * reach) return true;
  return false;
}
/** The unpainted block with the other four about it, or null. */
export function gathered(list: readonly Placed[]): Placed | null {
  return list.find((b) => b.id === E.BLANK_BLOCK && [E.TILE_LANTERN, E.LIVING_PICTURE, E.HOUSE_CLOCK, E.TIN_CAT].every((id) => list.some((p) => p.id === id && p.dim === b.dim && Math.hypot(p.x - b.x, p.y - b.y, p.z - b.z) <= TOGETHER))) ?? null;
}
/** What a save says, with only what makes sense left in it. */
export function readPlaced(v: unknown): Placed[] {
  return Array.isArray(v) ? v.filter((p): p is Placed => !!p && RIFT_OF.has(p.id) && typeof p.dim === 'string' && [p.x, p.y, p.z].every(Number.isInteger)).map((p) => ({ id: p.id, dim: p.dim, x: p.x, y: p.y, z: p.z })) : [];
}
