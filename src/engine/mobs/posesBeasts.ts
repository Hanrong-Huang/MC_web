// How the night beasts move (modelsBeasts.ts). Same signals as the other poses:
// ground covered, state, wind-ups. No allocation per frame.
import type { Entity } from '../EntityManager';
import type { Joint, Joints } from './rig';
import type { MobX } from './state';
import { FUSE } from './modelsBeasts2';

const PI = Math.PI;
const { sin, cos, abs, max, min } = Math;
const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
function rot(j: Joint | undefined, x: number, y = 0, z = 0): void { if (j) j.rotation.set(j.r0.x + x, j.r0.y + y, j.r0.z + z); }
function to(j: Joint | undefined, k: number, x: number, y = 0, z = 0): void {
  if (!j) return;
  const r = j.rotation;
  r.x += (j.r0.x + x - r.x) * k; r.y += (j.r0.y + y - r.y) * k; r.z += (j.r0.z + z - r.z) * k;
}
function look(J: Joints, k = 1): void {
  const h = J.head, u = h.userData;
  h.rotation.set(h.r0.x + (u.lx as number) * k, h.r0.y + (u.ly as number) * k, h.r0.z + (u.lz as number));
}
const strike = (e: Entity): number => (e.swingT > 0 ? sin((1 - min(1, e.swingT / 0.3)) * PI) : max(0, e.attackCooldown - 0.7) / 0.3);

/** A big face must not fill your screen when it reaches you: the closer it is, the further it holds its head back. */
function rear(J: Joints, k: number, set: number, most: number): number {
  const c = clamp((2.6 - (J.root.userData.near as number ?? 9)) / 1.4, 0, 1), z = set + c * most;
  J.root.position.z += (J.root.p0.z + z - J.root.position.z) * k;
  return c;
}

/** All face on one short leg: squats, springs, the long arms swinging late behind it. */
function shanxiao(e: Entity, J: Joints, x: MobX, dt: number): void {
  const t = e.age + x.seed, a = e.limbAmt, k = min(1, 14 * dt), slow = min(1, 7 * dt), w = e.walkCycle * 0.62;
  const h = abs(sin(w)) * a, dn = (1 - abs(sin(w))) * a, hit = strike(e), hunt = e.state === 'chase';
  J.root.position.y = h * 0.5 - dn * 0.1;
  to(J.leg, k, dn * 0.3 + h * 0.15); to(J.knee, k, -dn * 0.5 - h * 0.35); to(J.foot, k, dn * 0.2 - h * 0.35);
  const c = rear(J, min(1, 9 * dt), 0.3, 0.3);
  to(J.body, k, -h * 0.08 + dn * 0.08 + c * 0.14 - hit * 0.16, 0, sin(t * 1.1) * 0.05 * (1 - a));
  J.body.position.y = J.body.p0.y - dn * 0.08 + sin(t * 2) * 0.012;
  const sway = sin(t * 1.3) * 0.06, reach = hunt ? 0.12 : 0;
  to(J.armL, hit > 0 ? k : slow, reach + hit * 2 - h * 0.35 + sway, 0, h * 0.45); to(J.armR, hit > 0 ? k : slow, reach + hit * 2 - h * 0.35 - sway, 0, h * -0.45);
  to(J.foreL, slow, 0.12 + h * 0.3); to(J.foreR, slow, 0.12 + h * 0.3);
  look(J, 0.6);
  J.jaw.rotation.x = J.jaw.r0.x - (hunt ? 0.12 : 0) - hit * 0.4 - (x.voice > 0 ? abs(sin(x.voice * 9)) * 0.45 : 0);
}

/** Lies flat like something left on the bank; to shoot it rears its bow at you and the string goes back. */
function yu(e: Entity, J: Joints, x: MobX, dt: number): void {
  const t = e.age + x.seed, a = e.limbAmt, w = e.walkCycle, k = min(1, 7 * dt), aim = e.state === 'chase';
  const draw = aim ? clamp(1 - e.shootCooldown / 1.1, 0, 1) : 0;
  for (const [n, ph, sx] of LEGS3) { const s = sin(w + ph) * a, u = max(0, cos(w + ph)) * a; rot(J[`leg${n}`], s * 0.4, 0, sx * u * 0.2); rot(J[`knee${n}`], s * 0.15 - u * 0.25, 0, sx * u * -0.1); }
  J.body.position.y = J.body.p0.y + (aim ? 0.16 : -0.1) + sin(t * 1.4) * 0.012;
  to(J.body, k, aim ? -0.24 : 0, 0, sin(w) * 0.06 * a);
  rot(J.jaw, -0.05 - (x.voice > 0 ? 0.4 : 0));
  to(J.bowL, k, 0, draw * 0.2, 0); to(J.bowR, k, 0, -draw * 0.2, 0);
  J.throat.position.z = J.throat.p0.z + draw * 0.3; // the bolt slides home
  const lit = 0.55 + draw * 0.75 + sin(t * 9) * 0.08 * draw;
  J.ember.scale.set(lit, lit, lit);
}
const LEGS3: [string, number, number][] = [['L', 0, -1], ['R', PI * 0.66, 1], ['B', PI * 1.33, 0]];

/** Slow heavy beats and long glides, wings folded in the stoop, feet thrown forward at the end. */
function gudiao(e: Entity, J: Joints, x: MobX): void {
  const t = e.age + x.seed, dive = clamp(-e.vel.y / 5, 0, 1), glide = clamp(sin(t * 0.6) * 1.6, 0, 1) * (1 - dive);
  const b = (1 - dive * 0.85) * (1 - glide * 0.8), f = sin(e.age * 6) * b, g = sin(e.age * 6 - 0.9) * b, hold = 0.34 + glide * 0.1 + dive * 0.6;
  const pitch = 0.85 * (1 - dive) * (1 - glide * 0.35); // the undersides turned to you: wings, not sticks
  J.wingL.rotation.set(pitch, dive * 0.5, -(f * 0.55 + hold)); J.wingR.rotation.set(pitch, -dive * 0.5, f * 0.55 + hold);
  J.tipL.rotation.set(0, dive * 0.5, -(g * 0.45 - dive * 0.4 - glide * 0.05)); J.tipR.rotation.set(0, -dive * 0.5, g * 0.45 - dive * 0.4 - glide * 0.05);
  J.root.position.y = J.root.p0.y - f * 0.12;
  rot(J.tail, sin(t * 1.4) * 0.08 + dive * 0.2); rot(J.tail2, sin(t * 1.4 - 0.7) * 0.06, 0, sin(t * 0.9) * 0.12);
  J.body.rotation.x = -dive * 0.55;
  rot(J.neck, dive * 0.3); look(J, 0.7);
  J.jaw.rotation.x = -(0.05 + dive * 0.3 + (x.voice > 0 ? 0.35 : 0));
  rot(J.legL, dive * 0.9); rot(J.legR, dive * 0.9);
}

/** Heaves itself along: gathers, lurches, spreads where it lands. */
function taisui(e: Entity, J: Joints, x: MobX, dt: number): void {
  const t = e.age + x.seed;
  x.vy += (e.vel.y - x.vy) * min(1, 14 * dt);
  const land = x.land > 0 ? sin(min(1, x.land / 0.28) * PI) : 0;
  const crouch = e.onGround && e.shootCooldown < 0.22 && e.shootCooldown > 0 ? (0.22 - e.shootCooldown) / 0.22 : 0;
  const st = e.onGround ? 1 + sin(t * 1.5) * 0.03 - land * 0.3 - crouch * 0.22 : 1 + clamp(abs(x.vy) * 0.025, 0, 0.24);
  const j = J.body;
  j.scale.y += (st - j.scale.y) * min(1, 16 * dt);
  const w = 1 / Math.sqrt(max(0.4, j.scale.y));
  j.scale.x = w * (1 + sin(t * 1.5 + 1) * 0.012); j.scale.z = w * (1 - sin(t * 1.5 + 1) * 0.012);
  j.rotation.z = sin(t * 0.8) * 0.02;
  look(J, 0.35);
}

/** Trots like a dog; when it is lit the spark runs down its own tail towards it. */
function huodou(e: Entity, J: Joints, x: MobX, dt: number): void {
  const t = e.age + x.seed, a = e.limbAmt, w = e.walkCycle * 1.1, lit = e.state === 'fuse', f = lit ? clamp(1 - e.fuseT / 1.5, 0, 1) : 0;
  x.rest += ((lit ? 1 : 0) - x.rest) * min(1, 7 * dt);
  for (let i = 0; i < 4; i++) rot(J[DOG[i]], sin(w + (i === 0 || i === 3 ? 0 : PI)) * 0.6 * a, 0, x.rest * (i % 2 ? 0.16 : -0.16));
  J.body.position.y = J.body.p0.y + abs(sin(w)) * 0.05 * a + sin(t * 2) * 0.008 - x.rest * 0.06;
  rot(J.body, x.rest * -0.06, 0, sin(e.age * 46) * f * 0.03);
  J.tail.rotation.set(J.tail.r0.x + sin(t * 1.6) * 0.05 + sin(w * 2) * 0.04 * a, 0, sin(t * 1.1) * 0.07 * (1 - x.rest));
  // what has burnt is gone
  const at = (1 - f) * (FUSE.length - 1), i = min(FUSE.length - 2, Math.floor(at)), u = at - i;
  for (let q = 1; q < FUSE.length; q++) { const s = q <= at + 0.5 ? 1 : 0.001; J[`seg${q}`].scale.set(s, s, s); }
  const end = FUSE[FUSE.length - 1], A = FUSE[i], B = FUSE[i + 1], m = J.ember;
  m.position.set(m.p0.x, m.p0.y + (A[1] + (B[1] - A[1]) * u - end[1]) / 16, m.p0.z + (A[2] + (B[2] - A[2]) * u - end[2]) / 16);
  const g = 0.9 + sin(t * 17) * 0.1 + f * 0.5; m.scale.set(g, g, g);
  look(J, 0.8);
  J.jaw.rotation.x = J.jaw.r0.x - x.rest * 0.4 - (x.voice > 0 ? 0.35 : 0);
}
const DOG = ['legFL', 'legFR', 'legBL', 'legBR'];

/** Walks like any deer. To shoot it bows, and what it has gathered between its horns comes at you. */
function fuzhu(e: Entity, J: Joints, x: MobX, dt: number): void {
  const t = e.age + x.seed, a = e.limbAmt, w = e.walkCycle, k = min(1, 6 * dt), aim = e.state === 'chase', draw = aim ? clamp(1 - e.shootCooldown / 1.1, 0, 1) : 0;
  for (let i = 0; i < 4; i++) rot(J[DOG[i]], sin(w + (i === 0 || i === 3 ? 0 : PI)) * 0.55 * a);
  J.body.position.y = J.body.p0.y + abs(sin(w)) * 0.05 * a + sin(t * 1.4) * 0.01; rot(J.body, 0, 0, sin(w) * 0.03 * a);
  to(J.neck, k, sin(t * 0.8) * 0.03 + draw * 0.1 - (e.swingT > 0 ? 0.3 : 0)); look(J, 0.6); J.head.rotation.x -= draw * 0.3;
  const lit = 0.35 + draw * 0.85 + sin(t * 8) * 0.08 * draw; J.ember.scale.set(lit, lit, lit);
  J.jaw.rotation.x = J.jaw.r0.x - (x.voice > 0 ? 0.35 : 0);
}

/** A little weight slung between eight stilts: the legs step, the body only sways. */
const stilts = (reach: number) => (e: Entity, J: Joints, x: MobX): void => {
  const w = e.walkCycle * 1.1, a = e.limbAmt, t = e.age + x.seed, hit = e.swingT > 0 ? sin((1 - min(1, e.swingT / 0.3)) * PI) : 0;
  for (let i = 0; i < 4; i++) for (let s = 0; s < 2; s++) {
    const ph = w + (i % 2 ? PI : 0) + (s ? PI : 0), up = max(0, cos(ph)) * a, side = s ? 1 : -1;
    rot(J[STILT[i][s]], i === 0 ? hit * 0.5 : 0, sin(ph) * reach * a, side * (up * 0.2 + sin(t * 1.2 + i) * 0.012));
    rot(J[STILT[i][s + 2]], 0, 0, side * up * -0.12);
  }
  J.body.position.y = J.body.p0.y + sin(t * 1.5) * 0.03 + sin(w * 2) * 0.02 * a - hit * 0.12;
  rot(J.body, hit * 0.35 + (e.state === 'chase' ? 0.08 : 0), 0, sin(t * 0.9) * 0.05 + sin(w) * 0.05 * a);
  look(J, 0.6);
};
const STILT = [0, 1, 2, 3].map((i) => [`leg${i}R`, `leg${i}L`, `shin${i}R`, `shin${i}L`]);

/** Comes on bent under it, arms hanging, the great mask held level. */
function hanba(e: Entity, J: Joints, x: MobX, dt: number): void {
  const t = e.age + x.seed, a = e.limbAmt, w = e.walkCycle * 0.9, k = min(1, 9 * dt), hit = strike(e), hunt = e.state === 'chase';
  rot(J.legL, sin(w) * 0.6 * a + 0.12); rot(J.legR, -sin(w) * 0.6 * a + 0.12); rot(J.kneeL, -max(0, cos(w)) * 0.5 * a - 0.2); rot(J.kneeR, -max(0, -cos(w)) * 0.5 * a - 0.2);
  J.body.position.y = J.body.p0.y - 0.02 + abs(sin(w)) * 0.03 * a + sin(t * 1.6) * 0.008;
  const c = rear(J, k, 0.2, 0.55);
  to(J.body, k, -0.12 * a + c * 0.2 - hit * 0.12, sin(w) * 0.05 * a);
  to(J.armL, k, 0.3 + hit * 1.8 + sin(t) * 0.05 + sin(w) * 0.15 * a, 0, 0.05); to(J.armR, k, 0.3 + hit * 1.8 - sin(t) * 0.05 - sin(w) * 0.15 * a, 0, -0.05);
  look(J, 0.5); J.head.rotation.x += 0.12 * a - c * 0.15;
  // the eyes slide out at you once it has seen you
  const out = hunt ? 0 : 0.3 + sin(t * 0.9) * 0.05;
  J.orbL.position.z += (J.orbL.p0.z + out - J.orbL.position.z) * k; J.orbR.position.z += (J.orbR.p0.z + out - J.orbR.position.z) * k;
}

/** An ape that sends its head on ahead: the neck sways, coils back and strikes. */
function wuzhiqi(e: Entity, J: Joints, x: MobX, dt: number): void {
  const t = e.age + x.seed, a = e.limbAmt, w = e.walkCycle, k = min(1, 8 * dt), hit = strike(e), hunt = e.state === 'chase';
  rot(J.legL, sin(w) * 0.7 * a); rot(J.legR, -sin(w) * 0.7 * a);
  J.body.position.y = J.body.p0.y + abs(sin(w)) * 0.05 * a + sin(t * 1.3) * 0.01; to(J.body, k, hunt ? -0.08 : 0, sin(w) * 0.08 * a);
  to(J.armL, k, -sin(w) * 0.5 * a + hit * 0.6); to(J.armR, k, sin(w) * 0.5 * a + hit * 0.6);
  const lean = hunt ? 0.05 : 0, c = rear(J, k, 0.15, 0.4);
  for (let i = 0; i < 5; i++) to(J[`neck${i}`], k, (i < 2 ? -1 : 1) * lean + c * 0.06 - hit * 0.1 + sin(t * 1.1 - i * 0.8) * 0.05, 0, sin(t * 0.7 - i * 0.9) * 0.12);
  look(J, 0.7); J.head.rotation.x += hit * 0.3 - c * 0.35;
  J.jaw.rotation.x = J.jaw.r0.x - 0.05 - hit * 0.5 - (x.voice > 0 ? 0.4 : 0);
}

export const BEAST_POSES: Record<string, (e: Entity, J: Joints, x: MobX, dt: number) => void> = { shanxiao, yu, gudiao, taisui, fuzhu, huodou, xiaoshao: stilts(0.3), biqian: stilts(0.4), hanba, wuzhiqi };
