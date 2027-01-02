// Where the first hearth of a world comes up below: on the open ground at the old road's
// beginning, across from the cold pit, so that whoever steps out of it has the pit, the
// stone and the cliff with the name before them.

import type { PortalAxis } from '../NetherPortal';
import type { LandGen } from './LandGen';
import { PIT_Y } from './pit';

/** how far the first fire may pull you aside, and how far from the pit's side it stands */
const PULL = 90, BACK = 7;

export interface Landing { x: number; y: number; z: number; axis: PortalAxis; /** the way you look as you step out, along the sheet's normal */ dir: 1 | -1 }

/** For somebody who would come out at (x, z); null when that is too far off. */
export function landing(g: LandGen, x: number, z: number): Landing | null {
  const o = g.start, f = g.face;
  if (!o || !f || Math.hypot(o.x - x, o.z - z) > PULL) return null;
  const X = Math.round(o.x) + f.nx * BACK, Z = Math.round(o.z) + f.nz * BACK, axis: PortalAxis = f.nx ? 'z' : 'x';
  return { x: axis === 'x' ? X - 1 : X, y: PIT_Y, z: axis === 'z' ? Z - 1 : Z, axis, dir: f.nx + f.nz > 0 ? -1 : 1 };
}
