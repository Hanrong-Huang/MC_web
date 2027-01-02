// How the Nether's monsters hold themselves once they are pets (wild ones are
// posed by nether/folk.ts together with what they do).

import type { Entity } from '../EntityManager';
import type { Joints } from '../mobs/rig';
import type { MobX } from '../mobs/state';
import { particles } from '../gfx/Particles';

const { sin, cos, max, min, hypot, random, PI } = Math;
type Pose = (e: Entity, J: Joints, x: MobX, dt: number) => void;
const ease = (from: number, to: number, k: number, dt: number): number => from + (to - from) * min(1, k * dt);

const lampwick: Pose = (e, J, x, dt) => {
  const low = e.sitting ? 0.7 : 1, grow = low * (e.swingT > 0 ? 1.7 : 1);
  J.flame.scale.set(grow * (0.92 + sin(e.age * 13) * 0.1), grow * (1 + sin(e.age * 17 + 1) * 0.16), grow * (0.92 + cos(e.age * 11) * 0.1));
  J.body.position.y = J.body.p0.y + sin(e.age * 2.2 + x.seed) * 0.05;
  J.body.rotation.z = x.roll; J.body.rotation.x = -min(0.25, hypot(e.vel.x, e.vel.z) * 0.04); J.tail.rotation.x = sin(e.age * 3) * 0.3;
  J.armL.rotation.y = sin(e.age * 1.7) * 0.4; J.armR.rotation.y = -sin(e.age * 1.7) * 0.4;
  if (random() < dt * 2.5) particles.ember(e.pos.x, e.pos.y + 1.2, e.pos.z, 0.8);
};
const shellcrab: Pose = (e, J, x, dt) => {
  x.rest = ease(x.rest, e.sitting ? 1 : 0, 6, dt);
  const run = min(1, hypot(e.vel.x, e.vel.z)), low = x.rest, w = e.walkCycle * 6, up = e.swingT > 0 ? 1 : 0.2;
  for (const [s, S] of [[-1, 'L'], [1, 'R']] as const) for (let i = 0; i < 3; i++) {
    const j = J[`leg${S}${i}`], a = w + i * 2.1 + (s > 0 ? PI : 0);
    j.rotation.z = j.r0.z + s * (max(0, sin(a)) * 0.45 * run + low * 0.5); j.rotation.y = cos(a) * 0.35 * run;
  }
  J.body.position.y = J.body.p0.y - low * 0.17;
  J.clawL.rotation.x = -up - low * 0.2 + sin(e.age * 3) * 0.08; J.clawR.rotation.x = -up - low * 0.2 + cos(e.age * 3.4) * 0.08;
  const n = max(0, sin(e.age * 5)) * 0.35; J.nipL.rotation.x = -n; J.nipR.rotation.x = -n;
  J.eyeL.position.y = J.eyeL.p0.y - low * 0.12; J.eyeR.position.y = J.eyeR.p0.y - low * 0.12;
};
const hornstove: Pose = (e, J, x, dt) => {
  x.rest = ease(x.rest, e.sitting ? 1 : 0, 5, dt);
  const s = sin(e.walkCycle * 2.6) * 0.6 * min(1, hypot(e.vel.x, e.vel.z)), bow = e.swingT > 0 ? 0.8 : e.target ? 0.35 : x.rest * 0.3;
  J.legFL.rotation.x = s - x.rest * 0.3; J.legBR.rotation.x = s; J.legFR.rotation.x = -s - x.rest * 0.3; J.legBL.rotation.x = -s;
  J.head.rotation.x = ease(J.head.rotation.x, -bow, 9, dt); J.head.position.y = J.head.p0.y - bow * 0.16;
  J.tail.rotation.z = sin(e.age * 4) * 0.3;
};
const forge_guard: Pose = (e, J, x, dt) => {
  x.rest = ease(x.rest, e.sitting ? 1 : 0, 5, dt);
  const s = sin(e.walkCycle * 3) * min(1, hypot(e.vel.x, e.vel.z)), raise = e.attackCooldown > 0.55 ? 0 : e.target ? 1 : 0;
  J.legL.rotation.x = s * 0.55; J.legR.rotation.x = -s * 0.55; J.body.rotation.x = raise * 0.12 - x.rest * 0.12;
  J.armR.rotation.x = ease(J.armR.rotation.x, e.swingT > 0 ? -0.6 : raise ? 2.3 : 0.1 - s * 0.2, e.swingT > 0 ? 26 : 9, dt);
  J.armL.rotation.x = e.target ? 0.3 : 0.05 + s * 0.1;
  if (!e.target) J.head.rotation.y = sin(e.age * 0.6) * 0.3;
};
export const TIDE_POSES: Record<string, Pose> = { lampwick, shellcrab, hornstove, forge_guard };
