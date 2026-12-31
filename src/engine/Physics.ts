// Sliding AABB collision for the player, mobs, and item drops.
// Entities are positioned by the center of their feet (pos.y = bottom of AABB).
// Full blocks collide as unit cells; shaped blocks (slabs, stairs, fences,
// panes, gates ...) collide with their own boxes, and a walker steps up any
// ledge up to STEP_HEIGHT (a slab or a stair) without jumping.

import { World } from './World';
import { B, def, hasDef, isWet, SHAPED, FENCE_IDS, GATE_IDS, shapeBoxes, connectsTo } from './Blocks';
import type { Box } from './Blocks';

export interface Vec3 { x: number; y: number; z: number }
/** full width (x=z) and height; `step`: walks up ledges this high (default STEP_HEIGHT) */
export interface EntBox { w: number; h: number; step?: number }

export interface MoveResult {
  onGround: boolean;
  hitX: boolean;
  hitY: boolean;
  hitZ: boolean;
}

const EPS = 0.001;
/** a frame so short that its fall is lost in EPS would let go of the ground: whoever stands presses down at least this fast */
export const settled = (vy: number, dt: number): number => (vy <= 0 ? Math.min(vy, -1.5 * EPS / Math.max(dt, EPS)) : vy);
/** sunk into something deeper than this (a door shut on you, sand on your head) is not a plain contact */
const DEEP = 0.1;
/** vanilla step height: walk straight up slabs and stairs */
const STEP_HEIGHT = 0.6;
const FULL: Box[] = [[0, 0, 0, 1, 1, 1]];
const NONE: Box[] = [];

/** Someone walking on a ceiling moves through the world turned over (y -> -y):
 *  every rule below then holds for them as it stands. */
let mirrored = false;
export function inMirror<T>(fn: () => T): T {
  mirrored = true;
  try { return fn(); } finally { mirrored = false; }
}
function cellBoxes(world: World, x: number, y: number, z: number): Box[] {
  if (!mirrored) return boxesAt(world, x, y, z);
  const b = boxesAt(world, x, -1 - y, z);
  return b === FULL || b === NONE ? b : b.map((o): Box => [o[0], 1 - o[4], o[2], o[3], 1 - o[1], o[5]]);
}

/** Collision boxes of the cell (block-local), empty when it doesn't block.
 *  Includes door leaves / trapdoors (their slab) and shaped blocks' partial boxes. */
function boxesAt(world: World, x: number, y: number, z: number): Box[] {
  const id = world.getBlock(x, y, z);
  if (id === B.AIR || isWet(id)) return NONE;
  if (SHAPED.has(id)) {
    const key = `${x},${y},${z}`;
    if (GATE_IDS.has(id)) {
      const st = world.doorStates.get(key);
      return shapeBoxes(id, st?.facing ?? 0, 0, !!st?.open, true) ?? FULL;
    }
    let conn = 0;
    if (FENCE_IDS.has(id) || id === B.GLASS_PANE) {
      if (connectsTo(id, world.getBlock(x, y, z - 1))) conn |= 1;
      if (connectsTo(id, world.getBlock(x, y, z + 1))) conn |= 2;
      if (connectsTo(id, world.getBlock(x - 1, y, z))) conn |= 4;
      if (connectsTo(id, world.getBlock(x + 1, y, z))) conn |= 8;
      if (id === B.GLASS_PANE && conn === 0) conn = world.bedFacings.get(key) === 1 ? 1 | 2 : 4 | 8;
    }
    return hasDef(id) && def(id).solid ? shapeBoxes(id, world.bedFacings.get(key) ?? 0, conn, false, true) ?? FULL : NONE;
  }
  if (hasDef(id) && def(id).solid) return FULL;
  // door leaves and trapdoors collide as their thin slab, open or closed (vanilla)
  const door = world.doorShape(x, y, z, id);
  return door ? [door] : NONE;
}

/** Does any block box overlap the entity AABB at `pos`? */
export function overlapsAny(world: World, pos: Vec3, box: EntBox): boolean {
  const hw = box.w / 2;
  const minX = pos.x - hw, maxX = pos.x + hw, minY = pos.y, maxY = pos.y + box.h;
  const minZ = pos.z - hw, maxZ = pos.z + hw;
  for (let by = Math.floor(minY) - 1; by <= Math.floor(maxY - EPS / 2); by++) {
    for (let bz = Math.floor(minZ); bz <= Math.floor(maxZ - EPS / 2); bz++) {
      for (let bx = Math.floor(minX); bx <= Math.floor(maxX - EPS / 2); bx++) {
        for (const b of cellBoxes(world, bx, by, bz)) {
          if (bx + b[3] > minX + EPS && bx + b[0] < maxX - EPS &&
            by + b[4] > minY + EPS && by + b[1] < maxY - EPS &&
            bz + b[5] > minZ + EPS && bz + b[2] < maxZ - EPS) return true;
        }
      }
    }
  }
  return false;
}

/** `moved` is how far this axis was just carried. A box that was already deep
 *  inside before that never throws the entity out on its far side: it may be
 *  left again, but not entered further. */
function collideAxis(world: World, pos: Vec3, box: EntBox, axis: 'x' | 'y' | 'z', vel: Vec3, moved: number): boolean {
  const hw = box.w / 2;
  const minX = pos.x - hw, maxX = pos.x + hw;
  const minY = pos.y, maxY = pos.y + box.h;
  const minZ = pos.z - hw, maxZ = pos.z + hw;

  const x0 = Math.floor(minX), x1 = Math.floor(maxX - EPS / 2);
  const y0 = Math.floor(minY) - 1, y1 = Math.floor(maxY - EPS / 2); // -1: fences stand 1.5 tall
  const z0 = Math.floor(minZ), z1 = Math.floor(maxZ - EPS / 2);

  // the most restrictive face among every overlapping box wins
  let hit = false, deeper = false;
  let limit = 0, deepTop = 0;
  const mid = axis === 'x' ? pos.x : axis === 'y' ? pos.y + box.h / 2 : pos.z;
  const d = axis === 'x' ? vel.x : axis === 'y' ? vel.y : vel.z;
  for (let by = y0; by <= y1; by++) {
    for (let bz = z0; bz <= z1; bz++) {
      for (let bx = x0; bx <= x1; bx++) {
        const boxes = cellBoxes(world, bx, by, bz);
        for (const b of boxes) {
          const bx0 = bx + b[0], bx1 = bx + b[3], by0 = by + b[1], by1 = by + b[4], bz0 = bz + b[2], bz1 = bz + b[5];
          // The moving axis uses strict overlap so even a tiny penetration is
          // resolved. Perpendicular axes use the same tolerance as
          // `overlapsAny`: otherwise a sub-EPS scrape along a wall can be
          // mistaken for a floor by the next Y pass, lifting the entity to the
          // top of the highest wall box it intersects.
          const overlapX = bx1 > minX + (axis === 'x' ? 0 : EPS) && bx0 < maxX - (axis === 'x' ? 0 : EPS);
          const overlapY = by1 > minY + (axis === 'y' ? 0 : EPS) && by0 < maxY - (axis === 'y' ? 0 : EPS);
          const overlapZ = bz1 > minZ + (axis === 'z' ? 0 : EPS) && bz0 < maxZ - (axis === 'z' ? 0 : EPS);
          if (!(overlapX && overlapY && overlapZ)) continue;
          const lo = axis === 'x' ? bx0 : axis === 'y' ? by0 : bz0;
          const hi = axis === 'x' ? bx1 : axis === 'y' ? by1 : bz1;
          const front = axis === 'x' ? maxX : axis === 'y' ? maxY : maxZ, rear = axis === 'x' ? minX : axis === 'y' ? minY : minZ;
          if ((d >= 0 ? front - moved - lo : Infinity) > DEEP && (d <= 0 ? hi - rear + moved : Infinity) > DEEP) {
            const c = (lo + hi) / 2;
            if (d > 0 ? c > mid : d < 0 && c < mid) { deeper = true; deepTop = Math.max(deepTop, hi); }
            continue;
          }
          if (d > 0) { if (!hit || lo < limit) limit = lo; }
          else if (!hit || hi > limit) limit = hi;
          hit = true;
        }
      }
    }
  }
  if (deeper) {
    if (axis === 'x') { pos.x -= moved; vel.x = 0; }
    else if (axis === 'z') { pos.z -= moved; vel.z = 0; }
    else {
      // what fell or grew under the feet lifts you, if there is room up there
      pos.y -= moved; vel.y = 0;
      if (d < 0 && deepTop - pos.y <= 1 + EPS) {
        const y = pos.y;
        pos.y = deepTop + EPS;
        if (overlapsAny(world, pos, box)) pos.y = y;
      }
    }
    return true;
  }
  if (!hit) return false;
  // resolve along the moving axis (a still axis only reports the contact)
  if (axis === 'x') {
    if (d > 0) pos.x = limit - hw - EPS;
    else if (d < 0) pos.x = limit + hw + EPS;
    vel.x = 0;
  } else if (axis === 'y') {
    if (d > 0) pos.y = limit - box.h - EPS;
    else if (d < 0) pos.y = limit + EPS;
    vel.y = 0;
  } else {
    if (d > 0) pos.z = limit - hw - EPS;
    else if (d < 0) pos.z = limit + hw + EPS;
    vel.z = 0;
  }
  return true;
}

/** The nearest free place for an entity that is inside something (a door shut
 *  on it, a block pushed into it), at most `reach` away; null if it is shut in. */
export function wayOut(world: World, pos: Vec3, box: EntBox, reach = 1.1): Vec3 | null {
  const hw = box.w / 2, xs = [pos.x], ys = [pos.y], zs = [pos.z];
  for (let by = Math.floor(pos.y) - 1; by <= Math.floor(pos.y + box.h); by++) {
    for (let bz = Math.floor(pos.z - hw); bz <= Math.floor(pos.z + hw); bz++) {
      for (let bx = Math.floor(pos.x - hw); bx <= Math.floor(pos.x + hw); bx++) {
        for (const b of cellBoxes(world, bx, by, bz)) {
          if (bx + b[3] <= pos.x - hw || bx + b[0] >= pos.x + hw || by + b[4] <= pos.y || by + b[1] >= pos.y + box.h
            || bz + b[5] <= pos.z - hw || bz + b[2] >= pos.z + hw) continue;
          xs.push(bx + b[0] - hw - EPS, bx + b[3] + hw + EPS);
          zs.push(bz + b[2] - hw - EPS, bz + b[5] + hw + EPS);
          ys.push(by + b[4] + EPS, by + b[1] - box.h - EPS);
        }
      }
    }
  }
  let best: Vec3 | null = null, far = reach;
  const at = { x: 0, y: 0, z: 0 };
  for (const x of xs) for (const z of zs) for (const y of ys) {
    const d = Math.hypot(x - pos.x, y - pos.y, z - pos.z);
    if (d >= far || d === 0) continue;
    at.x = x; at.y = y; at.z = z;
    if (!overlapsAny(world, at, box)) { far = d; best = { x, y, z }; }
  }
  return best;
}

/** Try to walk `delta` along `axis` by first lifting up to STEP_HEIGHT onto a
 *  low ledge (slab, stair). Commits and returns true only if it fits. */
function tryStep(world: World, pos: Vec3, box: EntBox, axis: 'x' | 'z', delta: number): boolean {
  const start = { ...pos }, high = box.step ?? STEP_HEIGHT;
  pos.y += high;
  if (overlapsAny(world, pos, box)) { Object.assign(pos, start); return false; }
  if (axis === 'x') pos.x += delta; else pos.z += delta;
  if (overlapsAny(world, pos, box)) { Object.assign(pos, start); return false; }
  // settle back down onto whatever we stepped up on
  const down = { x: 0, y: -high - 0.01, z: 0 };
  pos.y += down.y;
  if (collideAxis(world, pos, box, 'y', down, down.y) && pos.y >= start.y + EPS) return true;
  Object.assign(pos, start); // nothing to climb onto
  return false;
}

/**
 * Move an entity with axis-separated sweeps + substepping against tunneling.
 * `sneak` keeps the entity from walking off edges (requires prior onGround).
 */
export function moveEntity(
  world: World, pos: Vec3, vel: Vec3, dt: number, box: EntBox,
  sneak = false, wasOnGround = false,
): MoveResult {
  const res: MoveResult = { onGround: false, hitX: false, hitY: false, hitZ: false };
  const maxStep = 0.4;
  const maxDelta = Math.max(Math.abs(vel.x), Math.abs(vel.y), Math.abs(vel.z)) * dt;
  const steps = Math.max(1, Math.ceil(maxDelta / maxStep));
  const sdt = dt / steps;

  for (let s = 0; s < steps; s++) {
    // Y
    const fallingBefore = vel.y;
    pos.y += vel.y * sdt;
    if (collideAxis(world, pos, box, 'y', vel, fallingBefore * sdt)) {
      res.hitY = true;
      if (fallingBefore <= 0) res.onGround = true;
    }
    const grounded = wasOnGround || res.onGround;
    // X (with sneak edge guard + step-up onto low ledges)
    const oldX = pos.x, dx = vel.x * sdt;
    pos.x += dx;
    if (collideAxis(world, pos, box, 'x', vel, dx)) {
      const blockedX = pos.x;
      pos.x = oldX;
      if (grounded && dx !== 0 && tryStep(world, pos, box, 'x', dx)) vel.x = dx / sdt;
      else { pos.x = blockedX; res.hitX = true; }
    }
    if (sneak && wasOnGround && !hasSupport(world, pos, box)) {
      pos.x = oldX;
      vel.x = 0;
    }
    // Z
    const oldZ = pos.z, dz = vel.z * sdt;
    pos.z += dz;
    if (collideAxis(world, pos, box, 'z', vel, dz)) {
      const blockedZ = pos.z;
      pos.z = oldZ;
      if (grounded && dz !== 0 && tryStep(world, pos, box, 'z', dz)) vel.z = dz / sdt;
      else { pos.z = blockedZ; res.hitZ = true; }
    }
    if (sneak && wasOnGround && !hasSupport(world, pos, box)) {
      pos.z = oldZ;
      vel.z = 0;
    }
  }

  // settled-on-ground check (covers standing still)
  if (!res.onGround && vel.y === 0 && hasSupport(world, pos, box, 0.05)) {
    res.onGround = true;
  }
  return res;
}

/** Is there solid ground under the AABB within `depth` blocks? */
export function hasSupport(world: World, pos: Vec3, box: EntBox, depth = 0.6): boolean {
  const hw = box.w / 2;
  const minX = pos.x - hw, maxX = pos.x + hw, minZ = pos.z - hw, maxZ = pos.z + hw;
  const x0 = Math.floor(minX), x1 = Math.floor(maxX - EPS);
  const z0 = Math.floor(minZ), z1 = Math.floor(maxZ - EPS);
  const y0 = Math.floor(pos.y - depth) - 1, y1 = Math.floor(pos.y - EPS);
  for (let by = y0; by <= y1; by++) {
    for (let bz = z0; bz <= z1; bz++) {
      for (let bx = x0; bx <= x1; bx++) {
        for (const b of cellBoxes(world, bx, by, bz)) {
          if (bx + b[3] <= minX || bx + b[0] >= maxX || bz + b[5] <= minZ || bz + b[2] >= maxZ) continue;
          const top = by + b[4], bot = by + b[1];
          if (top > pos.y - depth && bot < pos.y - EPS) return true;
        }
      }
    }
  }
  return false;
}

/** Is the collision shape just ahead a jumpable ledge with room to stand on
 *  it? Used by touch auto-jump and by the water-edge helper. Unlike a block-id
 *  check, this respects slabs/stairs, 1.5-block fences, and shaped headroom. */
export function canHopUp(
  world: World, pos: Vec3, box: EntBox, wx: number, wz: number, maxRise: number,
): boolean {
  if (Math.hypot(wx, wz) < 0.1 || maxRise <= 0) return false;
  const probe = box.w / 2 + 0.3;
  const target: Vec3 = {
    x: pos.x + (Math.abs(wx) > Math.abs(wz) ? Math.sign(wx) * probe : 0),
    y: pos.y,
    z: pos.z + (Math.abs(wz) >= Math.abs(wx) ? Math.sign(wz) * probe : 0),
  };
  if (!overlapsAny(world, target, box)) return false;

  const hw = box.w / 2;
  const minX = target.x - hw, maxX = target.x + hw;
  const minZ = target.z - hw, maxZ = target.z + hw;
  const x0 = Math.floor(minX), x1 = Math.floor(maxX - EPS / 2);
  const z0 = Math.floor(minZ), z1 = Math.floor(maxZ - EPS / 2);
  const y0 = Math.floor(pos.y) - 1, y1 = Math.floor(pos.y + maxRise);
  let landingY = -Infinity;
  for (let by = y0; by <= y1; by++) {
    for (let bz = z0; bz <= z1; bz++) {
      for (let bx = x0; bx <= x1; bx++) {
        for (const b of cellBoxes(world, bx, by, bz)) {
          if (bx + b[3] <= minX + EPS || bx + b[0] >= maxX - EPS ||
              bz + b[5] <= minZ + EPS || bz + b[2] >= maxZ - EPS) continue;
          const top = by + b[4] + EPS;
          if (top > pos.y + EPS && top <= pos.y + maxRise + EPS) landingY = Math.max(landingY, top);
        }
      }
    }
  }
  if (!Number.isFinite(landingY)) return false;
  target.y = landingY;
  return !overlapsAny(world, target, box);
}

/** Does the entity AABB overlap the given block cell? */
export function boxIntersectsBlock(pos: Vec3, box: EntBox, bx: number, by: number, bz: number): boolean {
  const hw = box.w / 2;
  return pos.x + hw > bx && pos.x - hw < bx + 1 &&
    pos.y + box.h > by && pos.y < by + 1 &&
    pos.z + hw > bz && pos.z - hw < bz + 1;
}

/** Center of the entity is inside water? */
export function inWater(world: World, pos: Vec3, box: EntBox): boolean {
  return isWet(world.getBlock(Math.floor(pos.x), Math.floor(pos.y + box.h * 0.5), Math.floor(pos.z)));
}

/** Center of the entity is inside lava? */
export function inLava(world: World, pos: Vec3, box: EntBox): boolean {
  return world.getBlock(Math.floor(pos.x), Math.floor(pos.y + box.h * 0.5), Math.floor(pos.z)) === B.LAVA;
}

const FLOW_TMP: Vec3 = { x: 0, y: 0, z: 0 };
/**
 * Vanilla fluid pushing: the summed flow of every cell of `fluid` the AABB
 * overlaps, normalised into `out` (zero for still water). `cheap` samples
 * only the cell at the box centre (drops, mobs). Returns whether the box
 * touches the fluid at all.
 */
export function fluidPush(world: World, fluid: number, pos: Vec3, box: EntBox, out: Vec3, cheap = false): boolean {
  out.x = 0; out.y = 0; out.z = 0;
  const hw = box.w / 2;
  const x0 = Math.floor(cheap ? pos.x : pos.x - hw), x1 = Math.floor(cheap ? pos.x : pos.x + hw - EPS);
  const z0 = Math.floor(cheap ? pos.z : pos.z - hw), z1 = Math.floor(cheap ? pos.z : pos.z + hw - EPS);
  const y0 = Math.floor(cheap ? pos.y + box.h * 0.5 : pos.y), y1 = Math.floor(cheap ? pos.y + box.h * 0.5 : pos.y + box.h - EPS);
  let touched = false;
  for (let y = y0; y <= y1; y++) {
    for (let z = z0; z <= z1; z++) {
      for (let x = x0; x <= x1; x++) {
        const id = world.getBlock(x, y, z);
        if ((isWet(id) ? B.WATER : id) !== fluid) continue;
        touched = true;
        world.fluidFlow(fluid, x, y, z, FLOW_TMP);
        out.x += FLOW_TMP.x; out.y += FLOW_TMP.y; out.z += FLOW_TMP.z;
      }
    }
  }
  const len = Math.hypot(out.x, out.y, out.z);
  if (len > 1e-6) { out.x /= len; out.y /= len; out.z /= len; }
  return touched;
}

export function eyeInWater(world: World, pos: Vec3, eyeHeight: number): boolean {
  return isWet(world.getBlock(Math.floor(pos.x), Math.floor(pos.y + eyeHeight), Math.floor(pos.z)));
}

/** Slab-method ray vs AABB; returns entry distance or null. */
export function rayAABB(
  ox: number, oy: number, oz: number,
  dx: number, dy: number, dz: number,
  minX: number, minY: number, minZ: number,
  maxX: number, maxY: number, maxZ: number,
): number | null {
  let tmin = -Infinity, tmax = Infinity;
  const axes: [number, number, number, number][] = [
    [ox, dx, minX, maxX], [oy, dy, minY, maxY], [oz, dz, minZ, maxZ],
  ];
  for (const [o, d, mn, mx] of axes) {
    if (Math.abs(d) < 1e-9) {
      if (o < mn || o > mx) return null;
    } else {
      let t1 = (mn - o) / d, t2 = (mx - o) / d;
      if (t1 > t2) { const t = t1; t1 = t2; t2 = t; }
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) return null;
    }
  }
  if (tmax < 0) return null;
  return Math.max(0, tmin);
}
