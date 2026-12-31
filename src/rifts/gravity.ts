// Gravity turned over: the same collision rules, run through the world as a
// mirror shows it (y -> -y). A body keeps its place (`pos` is its low end) and
// only `vel.y` counts away from the feet, so walking, jumping and stepping up
// feel the same on a ceiling as on the ground.

import { canHopUp, inMirror, moveEntity, type EntBox, type MoveResult, type Vec3 } from '../engine/Physics';
import type { World } from '../engine/World';

/** What a rift changes about the player's body (Player.rules). */
export interface PlayerRules {
  /** a left click: true when the rift's own fighting took it */
  swing(): boolean;
  /** does a finger's tap on the world hit (rather than use what is in the hand)? */
  fights(): boolean;
  /** the hand moved the mouse: true when it isn't the head that turns */
  turn?(dx: number, dy: number): boolean;
  /** what the direction keys mean while the camera stands somewhere else */
  steer?(fwd: number, strafe: number): { fwd: number; strafe: number; yaw: number } | null;
  /** where a blow or a throw goes then */
  aim?(): Vec3 | null;
  /** The right button went down and nothing at hand wanted it: true when the rift's rule took it. */
  second?(): boolean;
  /** somebody here is after the player: the right button is the rule's before it is a chest's */
  busy?(): boolean;
  /** a fall never hurts here */
  soft?: boolean;
}

const M: Vec3 = { x: 0, y: 0, z: 0 };

export function moveMirrored(world: World, pos: Vec3, vel: Vec3, dt: number, box: EntBox, sneak = false, wasOnGround = false): MoveResult {
  M.x = pos.x; M.y = -(pos.y + box.h); M.z = pos.z;
  const r = inMirror(() => moveEntity(world, M, vel, dt, box, sneak, wasOnGround));
  pos.x = M.x; pos.y = -M.y - box.h; pos.z = M.z;
  return r;
}

export function hopMirrored(world: World, pos: Vec3, box: EntBox, wx: number, wz: number, rise: number): boolean {
  return inMirror(() => canHopUp(world, { x: pos.x, y: -(pos.y + box.h), z: pos.z }, box, wx, wz, rise));
}

/** Move a body whichever way its feet point. */
export function moveBody(world: World, up: number, pos: Vec3, vel: Vec3, dt: number, box: EntBox, wasOnGround = false): MoveResult {
  return (up > 0 ? moveEntity : moveMirrored)(world, pos, vel, dt, box, false, wasOnGround);
}
