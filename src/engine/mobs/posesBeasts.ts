// How the night beasts move (modelsBeasts.ts). Same signals as the other poses:
// ground covered, state, wind-ups. No allocation per frame.
import type { Entity } from '../EntityManager';
import type { Joint, Joints } from './rig';
import type { MobX } from './state';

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

/** Hops on its one foot; between hops the long arms hold it up like crutches. */
function shanxiao(e: Entity, J: Joints, x: MobX, dt: number): void {
  const t = e.age + x.seed, a = e.limbAmt, k = min(1, 12 * dt), w = e.walkCycle * 0.62;
  const h = abs(sin(w)) * a, dn = (1 - abs(sin(w))) * a, hit = strike(e), hunt = e.state === 'chase';
  J.root.position.y = h * 0.42 - dn * 0.05;
  // the leg folds to spring and trails in the air
  to(J.leg, k, dn * 0.5 - h * 0.35); to(J.knee, k, -dn * 0.95 - h * 0.25); to(J.foot, k, dn * 0.45 + h * 0.6);
  to(J.body, k, -h * 0.12 - dn * 0.12 - hit * 0.35 + sin(t * 1.3) * 0.03, 0, sin(t * 0.9) * 0.05 * (1 - a) + sin(w) * 0.05 * a);
  J.body.position.y = J.body.p0.y + 0.18 - dn * 0.1 + sin(t * 1.7) * 0.01; // carried high, so the one leg shows
  const up = h * 0.35 + (hunt ? 0.75 : 0); // reaching, not cheering
  to(J.armL, k, up + hit * 1.6 + sin(t * 1.1) * 0.05, 0, -0.1 - h * 0.22); to(J.armR, k, up * 0.85 + hit * 1.2 - sin(t * 1.1) * 0.05, 0, 0.1 + h * 0.22);
  to(J.foreL, k, 0.12 + dn * 0.3 + (hunt ? 0.4 : 0)); to(J.foreR, k, 0.12 + dn * 0.3 + (hunt ? 0.4 : 0));
  look(J, 0.8);
  J.head.rotation.x += h * 0.2;
  J.jaw.rotation.x = J.jaw.r0.x - (hunt ? 0.25 : 0) - hit * 0.4 - (x.voice > 0 ? abs(sin(x.voice * 9)) * 0.45 : 0);
}

/** Creeps on three legs; to shoot it plants them, lifts its blind head and draws the bow in its mouth. */
function yu(e: Entity, J: Joints, x: MobX, dt: number): void {
  const t = e.age + x.seed, a = e.limbAmt, w = e.walkCycle, k = min(1, 9 * dt), aim = e.state === 'chase';
  const draw = aim ? clamp(1 - e.shootCooldown / 1.1, 0, 1) : 0;
  for (const [n, ph, sx] of LEGS3) { const s = sin(w + ph) * a, u = max(0, cos(w + ph)) * a; rot(J[`leg${n}`], s * 0.4, 0, sx * u * 0.2); rot(J[`knee${n}`], s * 0.15 - u * 0.25, 0, sx * u * -0.1); }
  J.body.position.y = J.body.p0.y + sin(t * 1.4) * 0.012 + abs(sin(w)) * 0.03 * a - draw * 0.05;
  to(J.body, k, aim ? 0.04 : 0, 0, sin(w) * 0.05 * a);
  to(J.neck, k, aim ? -0.12 : sin(t * 0.8) * 0.06, sin(t * 0.5) * 0.18 * (aim ? 0 : 1));
  rot(J.jaw, -0.04 - draw * 0.1 - (x.voice > 0 ? 0.2 : 0));
  const u = J.head.userData;
  to(J.head, min(1, 8 * dt), (aim ? 0.06 : 0) + (u.lx as number) * 0.8, (u.ly as number) * (aim ? 1 : 0.5) + (aim ? 0 : sin(t * 1.9) * 0.1), aim ? 0 : sin(t * 0.7) * 0.12);
  to(J.bowL, k, 0, draw * 0.42, 0); to(J.bowR, k, 0, -draw * 0.42, 0);
  const p = 1 + draw * 0.3 + sin(t * 3) * 0.04;
  J.throat.scale.set(p, p, p);
  const lit = 0.3 + draw * 0.78; // hidden inside the pouch until it draws
  J.ember.scale.set(lit, lit, lit);
}
const LEGS3: [string, number, number][] = [['L', 0, -1], ['R', PI * 0.66, 1], ['B', PI * 1.33, 0]];

/** Slow heavy beats and long glides, wings folded in the stoop, feet thrown forward at the end. */
function gudiao(e: Entity, J: Joints, x: MobX): void {
  const t = e.age + x.seed, dive = clamp(-e.vel.y / 5, 0, 1), glide = clamp(sin(t * 0.6) * 1.6, 0, 1) * (1 - dive);
  const b = (1 - dive * 0.85) * (1 - glide * 0.8), f = sin(e.age * 6) * b, g = sin(e.age * 6 - 0.9) * b, hold = 0.14 + glide * 0.1 + dive * 0.6;
  J.wingL.rotation.set(0, dive * 0.5, -(f * 0.55 + hold)); J.wingR.rotation.set(0, -dive * 0.5, f * 0.55 + hold);
  J.tipL.rotation.set(0, dive * 0.5, -(g * 0.45 - dive * 0.4 - glide * 0.05)); J.tipR.rotation.set(0, -dive * 0.5, g * 0.45 - dive * 0.4 - glide * 0.05);
  J.root.position.y = J.root.p0.y - f * 0.12;
  rot(J.tail, sin(t * 1.4) * 0.08 + dive * 0.2); rot(J.tail2, sin(t * 1.4 - 0.7) * 0.06, 0, sin(t * 0.9) * 0.12);
  J.body.rotation.x = -dive * 0.55;
  rot(J.neck, dive * 0.3); look(J, 0.7);
  J.jaw.rotation.x = -(0.04 + dive * 0.5 + (x.voice > 0 ? 0.45 : 0));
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
}

export const BEAST_POSES: Record<string, (e: Entity, J: Joints, x: MobX, dt: number) => void> = { shanxiao, yu, gudiao, taisui };
