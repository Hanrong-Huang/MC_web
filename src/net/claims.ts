// Land claims: protected columns of land (from bedrock to sky). Shared by the
// server, which refuses other people's edits there, and the client, which
// doesn't let them start.

import type { Claim, Dim } from './protocol';

export const CLAIM_RADIUS = 10;
export const CLAIM_RADIUS_MAX = 24;
/** pieces of land one player can hold */
export const CLAIMS_PER_PLAYER = 3;
/** blocks around the world spawn only admins can claim */
export const SPAWN_CLEAR = 12;

export const inClaim = (c: Claim, d: Dim, x: number, z: number): boolean =>
  c.d === d && x >= c.x1 && x <= c.x2 && z >= c.z1 && z <= c.z2;

export function claimAt(list: readonly Claim[], d: Dim, x: number, z: number): Claim | null {
  const bx = Math.floor(x), bz = Math.floor(z);
  for (const c of list) if (inClaim(c, d, bx, bz)) return c;
  return null;
}

export const sameName = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();

export const mayEdit = (c: Claim | null, name: string): boolean =>
  !c || sameName(c.o, name) || c.t.some((t) => sameName(t, name));

export const overlaps = (a: Claim, b: Claim): boolean =>
  a.d === b.d && a.x1 <= b.x2 && a.x2 >= b.x1 && a.z1 <= b.z2 && a.z2 >= b.z1;
