// Getting about on a street, either way up: go round stalls, hop over a crate,
// never step off an edge and never leave the fight.

import { FENCE_IDS, GATE_IDS, isSolid, SHAPED } from '../../engine/Blocks';
import type { Actor } from '../run/Actors';
import type { Run } from '../run/Run';
import type { Pen } from './foePack';

/** What is `h` above the soles at this place (below them if h < 0)? */
function cell(a: Actor, run: Run, x: number, z: number, h: number): number {
  const s = a.soles;
  return run.world.getBlock(Math.floor(x), a.up > 0 ? Math.floor(s + h) : Math.ceil(s - h) - 1, Math.floor(z));
}

/** 0 no way, 1 clear (a slab or a stair counts), 2 with a hop */
function step(a: Actor, run: Run, x: number, z: number, pen: Pen): number {
  if (z < pen.z0 + 0.6 || z > pen.z1 - 0.6) return 0;
  const h = a.kind.box.h;
  for (let y = 1.25; y < h + 0.2; y += 1) if (isSolid(cell(a, run, x, z, y))) return 0;
  const low = cell(a, run, x, z, 0.25);
  if (isSolid(low)) {
    if (FENCE_IDS.has(low) || GATE_IDS.has(low)) return 0;
    if (SHAPED.has(low)) return 1;
    return h > 2.5 || isSolid(cell(a, run, x, z, h + 1)) ? 0 : 2;
  }
  for (let d = 0.25; d < 3; d++) if (isSolid(cell(a, run, x, z, -d))) return 1;
  return 0;
}

const TURNS = [0, 0.6, -0.6, 1.2, -1.2, 1.9, -1.9];

/** Walk toward a place at a speed. Sets `a.go`; true when there. */
export function walk(a: Actor, run: Run, pen: Pen, x: number, z: number, speed: number, near = 0.35): boolean {
  const dx = x - a.pos.x, dz = z - a.pos.z, d = Math.hypot(dx, dz), n = a.n;
  if (d < near) return true;
  if (!(n.plan > a.age)) { // think again a few times a second
    n.plan = a.age + 0.12 + (a.age * 7 % 0.05);
    const at = Math.atan2(dx, dz), side = n.side ?? 1, w = a.kind.box.w / 2;
    n.dir = NaN;
    for (const t of TURNS) {
      const u = at + t * side, sx = Math.sin(u), sz = Math.cos(u), r = w + 0.45;
      let ok = step(a, run, a.pos.x + sx * r, a.pos.z + sz * r, pen);
      if (ok && w > 0.6) for (const s of [-w, w]) ok = Math.min(ok, step(a, run, a.pos.x + sx * r + sz * s * 0.9, a.pos.z + sz * r - sx * s * 0.9, pen));
      if (!ok) continue;
      n.dir = u; n.hop = ok;
      if (t !== 0 && t * side < 0 && Math.abs(t) > 1) n.side = -side; // it goes round the other way: stay with that
      break;
    }
  }
  if (Number.isNaN(n.dir)) return false;
  const v = Math.min(speed, d * 5);
  a.go.x = Math.sin(n.dir) * v; a.go.z = Math.cos(n.dir) * v;
  if (a.onGround && (n.hop === 2 || n.wall > 0.15) && a.kind.weight < 0.8) hop(a, 8.6);
  return false;
}

/** Can it go this way for `far` blocks (a leap, a charge)? How far, at most. */
export function run(a: Actor, r: Run, pen: Pen, ux: number, uz: number, far: number): number {
  for (let d = a.kind.box.w / 2 + 0.3; d < far; d += 0.5) if (step(a, r, a.pos.x + ux * d, a.pos.z + uz * d, pen) !== 1) return Math.max(0, d - 0.5);
  return far;
}

export function hop(a: Actor, v: number): void { a.vel.y = v; a.onGround = false; }

/** The yaw that looks at a place. */
export const toward = (a: Actor, x: number, z: number): number => Math.atan2(a.pos.x - x, a.pos.z - z);
