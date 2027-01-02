// Poses for the rigged mobs. Everything is driven from the entity's motion
// (speed, falling, state) plus a few eased blends in MobX, so an owner's copy
// and a network puppet move alike. No allocation per frame.

import { PET_POSES, PET_QUADS } from '../pets/models';
import type { Entity, PlayerLike } from '../EntityManager';
import type { Joint, Joints } from './rig';
import { MobX } from './state';
import { BEAST_POSES } from './posesBeasts';

const PI = Math.PI;
const { sin, cos, abs, max, min } = Math;

// --- small helpers -------------------------------------------------------------
const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
/** set a joint's turn as an offset from its rest pose */
function rot(j: Joint | undefined, x: number, y = 0, z = 0): void {
  if (j) j.rotation.set(j.r0.x + x, j.r0.y + y, j.r0.z + z);
}
/** ease a joint toward an offset from its rest pose */
function to(j: Joint | undefined, k: number, x: number, y = 0, z = 0): void {
  if (!j) return;
  const r = j.rotation;
  r.x += (j.r0.x + x - r.x) * k; r.y += (j.r0.y + y - r.y) * k; r.z += (j.r0.z + z - r.z) * k;
}
function lift(j: Joint | undefined, x: number, y: number, z = 0): void {
  if (j) j.position.set(j.p0.x + x, j.p0.y + y, j.p0.z + z);
}

// --- four-legged animals ----------------------------------------------------------

export interface Quad {
  /** px the belly drops when lying down */
  drop: number;
  /** grazing: neck and head turn */
  graze: [number, number];
  /** swing amplitude, tail: idle amplitude and speed, hangs (z) or trails (y) */
  a?: number; tail?: [number, number, 'y' | 'z'];
  /** seated like a dog: body pitch and px the rump drops */
  sit?: [number, number];
  /** body bounce scale */
  bob?: number;
}
const QUADS: Record<string, Quad> = {
  pig: { drop: 5, graze: [0, -0.7], tail: [0.35, 5, 'z'] },
  cow: { drop: 10.5, graze: [-0.85, -0.25], a: 0.5, tail: [0.14, 1.7, 'z'] },
  sheep: { drop: 8, graze: [-1.0, -0.2], a: 0.5, tail: [0.3, 6, 'z'] },
  wolf: { drop: 6, graze: [-0.7, -0.2], tail: [0.2, 3, 'y'], sit: [0.55, 4], bob: 1.3 },
  cat: { drop: 4, graze: [-0.7, -0.2], tail: [0.25, 1.8, 'y'], sit: [0.62, 2.6], bob: 1.2 },
  horse: { drop: 11, graze: [-1.35, 0.35], a: 0.52, tail: [0.12, 1.6, 'z'], bob: 1.5 },
  fox: { drop: 4.4, graze: [-0.7, -0.3], tail: [0.22, 2, 'y'], sit: [0.58, 3], bob: 1.3 },
  deer: { drop: 11, graze: [-1.5, 0.4], a: 0.52, tail: [0.2, 7, 'z'], bob: 1.7 },
  panda: { drop: 6.4, graze: [-0.5, -0.2], a: 0.42, tail: [0.1, 3, 'z'], sit: [1.05, 5.4], bob: 1.2 },
  goat: { drop: 8, graze: [-1.35, 0.2], a: 0.55, tail: [0.4, 8, 'z'], bob: 1.3 },
  polar_bear: { drop: 8.4, graze: [-0.7, 0], a: 0.42, tail: [0.1, 3, 'z'], sit: [0.6, 6], bob: 1.3 },
  hedgehog: { drop: 1.2, graze: [0, -0.5], a: 0.7, bob: 0.6 },
  red_panda: { drop: 3.4, graze: [-0.6, -0.1], tail: [0.2, 1.6, 'y'], sit: [0.9, 2.6] },
  capybara: { drop: 4.8, graze: [-0.8, 0.1], a: 0.5 },
  camel: { drop: 17, graze: [-1.9, 1.1], a: 0.42, tail: [0.15, 1.6, 'z'], bob: 1.6 },
};
const LEGS4 = ['FL', 'FR', 'BR', 'BL'] as const;
const LEG = LEGS4.map((l) => `leg${l}`), KNEE = LEGS4.map((l) => `knee${l}`);

function quad(e: Entity, J: Joints, x: MobX, dt: number, q: Quad, swing: number): void {
  const a = e.limbAmt, w = e.walkCycle, run = x.run, t = e.age + x.seed;
  // animals that don't sit like a dog fold their legs and lie down instead
  const down = x.act === 'sit' || x.act === 'eat' || e.sitting, lying = x.act === 'sleep' || (down && !q.sit), sitting = down && !lying;
  x.rest += ((sitting || lying ? 1 : 0) - x.rest) * min(1, 5 * dt);
  const r = x.rest, A = (q.a ?? 0.6) * (1 + run * 0.35);
  // legs: a walking pair moves diagonally; at a run fore and hind pairs bunch and stretch
  const pose = r > 0.02;
  for (let i = 0; i < 4; i++) {
    const back = i > 1;
    const trot = i % 2 === 0 ? 0 : PI;
    const gal = back ? PI + (i === 2 ? 0 : 0.55) : i === 0 ? 0 : 0.55;
    const ph = w + trot + (gal - trot) * run;
    let up = sin(ph) * A * a, kn = -max(0, cos(ph)) * a * (back ? 0.75 : 1.05) * (0.8 + run * 0.4);
    const leg = J[LEG[i]], knee = J[KNEE[i]];
    let dy = 0, dz = 0;
    if (pose) {
      const has = knee !== undefined;
      if (lying) {
        up += ((back ? 1.35 : has ? 1.2 : 1.45) - up) * r;
        kn += (-2.45 - kn) * r;
        dy = has ? 0 : 0.5 / 16;
        if (back && !has) dz = -2 / 16 * r;
      } else if (back) {
        up += ((has ? 1.05 : 1.4) - up) * r; kn += ((has ? -1.2 : 0) - kn) * r;
        dy = -(q.sit?.[1] ?? 2) / 16 * r * 0.8; dz = has ? 0 : -1 / 16 * r;
      } else { up += (-0.08 - up) * r; kn *= 1 - r; }
    }
    if (leg) { leg.rotation.x = leg.r0.x + up; leg.position.set(leg.p0.x, leg.p0.y + dy, leg.p0.z + dz); }
    if (knee) knee.rotation.x = kn;
  }
  // creeping up on something: all of it lower
  x.low += ((x.act === 'stalk' ? 1 : 0) - x.low) * min(1, 6 * dt);
  // trunk: bounce with the stride, rock at a gallop, settle when resting
  const bob = q.bob ?? 1;
  const body = J.body, root = J.root;
  const drop = lying ? -q.drop / 16 * r : 0;
  root.position.y = drop - x.low * 0.13;
  const lunge = e.swingT > 0 ? sin((1 - min(1, e.swingT / 0.3)) * PI) : 0;
  root.position.z = -lunge * 0.22;
  const sitP = !lying && pose ? (q.sit?.[0] ?? 0.4) * r : 0;
  const breath = sin(t * (lying ? 1.3 : 2.1)) * (1 - min(1, a * 2));
  body.position.y = body.p0.y + abs(sin(w)) * a * 0.028 * bob * (1 + run) + breath * 0.008 - (!lying && pose ? (q.sit?.[1] ?? 2) / 16 * r * 0.55 : 0);
  body.rotation.x = body.r0.x + sin(w + 0.6) * 0.09 * run * a * bob + sitP + lunge * -0.12;
  body.rotation.z = sin(w) * 0.03 * a * (1 - run);
  body.scale.set(1 + breath * 0.012, 1 + breath * 0.012, 1);
  // tail
  const tail = J.tail;
  if (tail && q.tail) {
    let [amp, rate] = q.tail;
    if (lying) amp *= 0.15;
    if (e.kind === 'wolf' && e.tamed) { amp = sitting ? 0.35 : 0.65; rate = 13; }
    const sw = sin(t * rate) * amp + swing * 0.22;
    // now and then a proper swish at a fly
    const fly = q.tail[2] === 'z' ? max(0, sin(t * 0.43) - 0.9) * 5 * sin(t * 13) : 0;
    let rx = run * -0.45 * (q.tail[2] === 'z' ? 1 : -0.4);
    if (e.kind === 'wolf') {
      const hp = clamp(e.hp / 8, 0, 1);
      rx = sitting ? -0.5 : e.tamed ? -1.5 * hp + 0.4 : e.angryT > 0 ? -0.95 : 0.1;
    }
    if (lying && q.tail[2] === 'y') { to(tail, min(1, 5 * dt), -tail.r0.x + 0.1, 1.25); } // curled round itself
    else if (q.tail[2] === 'y') { tail.rotation.y = tail.r0.y + sw; tail.rotation.x += (tail.r0.x + rx - tail.rotation.x) * min(1, 6 * dt); } else { tail.rotation.z = tail.r0.z + sw + fly; tail.rotation.x = tail.r0.x + rx; }
    if (J.tail2) rot(J.tail2, lying ? -J.tail2.r0.x : sin(t * rate - 0.9) * 0.1, (lying ? 0.9 : sin(t * rate - 0.9) * amp * 1.2 + swing * 0.2));
  }
  ears(e, J, x, dt, e.angryT > 0 && e.state === 'chase');
  // grazing / sniffing / eating bow the neck
  const eat = e.grazeT > 0 || x.act === 'graze' || x.act === 'sniff';
  x.bow += ((eat ? 1 : 0) - x.bow) * min(1, 4.5 * dt);
  const b = x.bow, chew = eat ? sin(t * 9) * 0.05 : 0;
  const nod = sin(w * 2) * 0.05 * a;
  const lookX = J.head.userData.lx as number, lookY = J.head.userData.ly as number;
  const roll = J.head.userData.lz as number;
  const lieN = lying ? r : 0;
  if (J.neck) {
    J.neck.rotation.x = J.neck.r0.x + q.graze[0] * b + nod - run * 0.12 * a - lieN * 0.35 - sitP * 0.55 + lunge * -0.25;
    J.neck.rotation.y = lookY * 0.4 * (1 - b) + (lying && q.sit ? r * 0.9 : 0);
    J.head.rotation.x = J.head.r0.x + q.graze[1] * b + chew * b + lookX * (1 - b) + run * 0.1 * a - sitP * 0.45 - lieN * 0.25;
    J.head.rotation.y = lookY * 0.6 * (1 - b) + (lying && q.sit ? r * 0.5 : 0);
  } else {
    J.head.rotation.x = J.head.r0.x + q.graze[1] * b + chew * b + lookX * (1 - b) + nod - sitP * 0.9 - lieN * 0.3;
    J.head.rotation.y = lookY * (1 - b);
  }
  if (x.low > 0.01) J.head.rotation.x -= x.low * 0.22;
  J.head.rotation.z = roll;
  jaw(J, x, b * max(0, sin(t * 9)) * 0.16 + lunge * 0.6);
}

function jaw(J: Joints, x: MobX, extra = 0): void {
  if (J.jaw) J.jaw.rotation.x = -(extra + (x.voice > 0 ? abs(sin(x.voice * 9)) * 0.38 : 0));
}

function ears(e: Entity, J: Joints, x: MobX, dt: number, pinned: boolean): void {
  if (!J.earL) return;
  x.flick -= dt;
  if (x.flick < -0.28) { x.flick = 1.5 + Math.random() * 6; x.flickSide = Math.random() < 0.5 ? 0 : 1; }
  const f = x.flick < 0 ? sin(-x.flick / 0.28 * PI * 2) * 0.5 : 0;
  const pin = pinned || x.act === 'sleep' ? 0.55 : 0, bounce = sin(e.walkCycle * 2) * 0.08 * e.limbAmt;
  rot(J.earL, pin + bounce, 0, x.flickSide === 0 ? f : 0);
  rot(J.earR, pin + bounce, 0, x.flickSide === 1 ? -f : 0);
}

// --- birds ------------------------------------------------------------------------

function chicken(e: Entity, J: Joints, x: MobX, dt: number): void {
  const w = e.walkCycle, a = e.limbAmt, t = e.age + x.seed;
  rot(J.legL, sin(w) * a * 0.95); rot(J.legR, -sin(w) * a * 0.95);
  J.body.position.y = J.body.p0.y + abs(cos(w)) * a * 0.02 + sin(t * 2.4) * 0.004;
  J.body.rotation.z = sin(w) * 0.06 * a;
  // the head darts forward and is held as the body catches up
  const thrust = (((w / PI) % 1) + 1) % 1;
  J.neck.position.z = J.neck.p0.z - (thrust < 0.35 ? thrust / 0.35 : 1 - (thrust - 0.35) / 0.65) * 0.09 * a;
  const peck = x.act === 'peck' ? max(0, sin(t * 6)) ** 2 : 0;
  to(J.neck, min(1, 14 * dt), x.act === 'peck' ? -0.95 - peck * 0.55 : 0);
  J.body.rotation.x = x.act === 'peck' ? -0.22 : 0;
  look(J);
  const air = !e.onGround;
  const f = air ? 0.55 + sin(e.age * 30) * 0.75 : max(0, sin(t * 0.8) - 0.965) * 22 * abs(sin(e.age * 20));
  J.wingL.rotation.z = -f; J.wingR.rotation.z = f;
  rot(J.tail, sin(t * 1.7) * 0.05 + (air ? 0.25 : 0), 0, sin(w) * 0.1 * a);
  jaw(J, x, 0);
  if (air) { rot(J.legL, -0.5); rot(J.legR, -0.5); }
}

function duck(e: Entity, J: Joints, x: MobX, dt: number): void {
  const w = e.walkCycle, a = e.limbAmt, t = e.age + x.seed, k = min(1, 8 * dt);
  const afloat = x.wet, flying = !e.onGround && !afloat;
  if (afloat) {
    const pd = sin(t * (3 + e.limbAmt * 7)) * 0.6;
    rot(J.legL, -0.5 + pd); rot(J.legR, -0.5 - pd);
    J.root.position.y = sin(t * 1.9) * 0.02;
    J.body.rotation.z = sin(t * 1.3) * 0.04;
  } else {
    J.root.position.y = 0;
    rot(J.legL, flying ? -1 : sin(w) * a); rot(J.legR, flying ? -1 : -sin(w) * a);
    J.body.rotation.z = sin(w) * 0.14 * a; // waddle
  }
  const dab = x.act === 'dabble';
  J.body.position.y = J.body.p0.y + (dab ? -0.04 : 0) + (afloat ? -0.02 : abs(sin(w)) * a * 0.015);
  J.body.rotation.x += ((dab ? -1.15 : 0) - J.body.rotation.x) * min(1, 3.5 * dt);
  to(J.neck, k, dab ? -0.8 + sin(t * 8) * 0.12 : x.act === 'peck' ? -1.1 - max(0, sin(t * 7)) * 0.4 : x.act === 'sleep' ? 0.6 : sin(w * 2) * 0.12 * a - (flying ? 0.7 : 0),
    x.act === 'preen' ? 1.3 : x.act === 'sleep' ? 2.4 : 0);
  if (x.act === 'sleep' || x.act === 'preen') to(J.head, k, x.act === 'preen' ? -0.5 + sin(t * 9) * 0.15 : -0.2); else look(J);
  const f = flying ? sin(e.age * 26) * 1.1 + 0.35 : max(0, sin(t * 0.6) - 0.97) * 26 * abs(sin(e.age * 16));
  J.wingL.rotation.z = -max(0, f) - (flying ? 0.3 : 0); J.wingR.rotation.z = max(0, f) + (flying ? 0.3 : 0);
  rot(J.tail, 0, max(0, sin(t * 0.9) - 0.7) * sin(t * 22) * 0.9);
  jaw(J, x);
}

function penguin(e: Entity, J: Joints, x: MobX, dt: number): void {
  const w = e.walkCycle, a = e.limbAmt, t = e.age + x.seed;
  const belly = x.act === 'slide' || x.wet;
  x.fly += ((belly ? 1 : 0) - x.fly) * min(1, 6 * dt);
  const f = x.fly;
  J.root.position.y = f * (x.wet ? 0.1 : 0.02) + abs(sin(w)) * a * 0.02 * (1 - f);
  J.body.rotation.x = -1.42 * f + sin(t * 2) * 0.012 + x.pitch * f;
  J.body.position.y = J.body.p0.y - 0.06 * f;
  J.body.rotation.z = (sin(w) * 0.2 * a) * (1 - f); // the waddle
  J.body.rotation.y = sin(w) * 0.12 * a * (1 - f);
  const flap = x.wet ? sin(t * 9) * 0.6 : 0;
  const idle = max(0, sin(t * 0.7) - 0.93) * 12 * abs(sin(t * 12));
  rot(J.wingL, 0.7 * f, 0, -(0.25 * a + idle * 0.5 + (0.5 + flap) * f)); rot(J.wingR, 0.7 * f, 0, 0.25 * a + idle * 0.5 + (0.5 + flap) * f);
  rot(J.legL, (sin(w) * a * 0.7) * (1 - f) - 1.2 * f); rot(J.legR, (-sin(w) * a * 0.7) * (1 - f) - 1.2 * f);
  J.legL.position.z = J.legL.p0.z + f * 0.25; J.legR.position.z = J.legR.p0.z + f * 0.25;
  look(J);
  J.head.rotation.x += 1.2 * f;
}

function parrot(e: Entity, J: Joints, x: MobX, dt: number): void {
  const t = e.age + x.seed, flying = !e.onGround && !x.wet;
  x.fly += ((flying ? 1 : 0) - x.fly) * min(1, 7 * dt);
  const f = x.fly, a = e.limbAmt * (1 - f), w = e.walkCycle;
  J.body.rotation.x = J.body.r0.x - 0.75 * f + (x.act === 'preen' ? 0.1 : 0);
  J.root.position.y = f * sin(e.age * 15 + 1.2) * 0.03 + abs(sin(w)) * a * 0.03;
  J.body.rotation.z = sin(w) * 0.1 * a + (x.act === 'perch' ? sin(t * 1.1) * 0.03 : 0);
  const flap = sin(e.age * 15) * 1.05;
  J.wingL.rotation.set(0, 0, -(1.15 + flap) * f); J.wingR.rotation.set(0, 0, (1.15 + flap) * f);
  rot(J.tail, 0.35 * f + sin(t * 2) * 0.04);
  rot(J.legL, -1.1 * f + sin(w) * a); rot(J.legR, -1.1 * f - sin(w) * a);
  if (x.act === 'preen') to(J.head, min(1, 8 * dt), -0.5 + sin(t * 10) * 0.15, 1.6); else { look(J); J.head.rotation.x += 0.7 * f; J.head.rotation.z += max(0, sin(t * 0.55) - 0.8) * 1.6; }
  rot(J.crest, x.voice > 0 || e.hurtFlash > 0 ? -0.5 : 0.25);
}

/** default head look: pitch / yaw / tilt eased by the shared prelude */
function look(J: Joints, k = 1): void {
  const h = J.head, u = h.userData;
  h.rotation.set(h.r0.x + (u.lx as number) * k, h.r0.y + (u.ly as number) * k, h.r0.z + (u.lz as number));
}

// --- hoppers ------------------------------------------------------------------------

function rabbit(e: Entity, J: Joints, x: MobX, dt: number): void {
  const t = e.age + x.seed, k = min(1, 16 * dt), air = !e.onGround;
  const v = clamp(e.vel.y / 5, -1, 1);
  // crouch, spring, stretch out, land on the forepaws
  to(J.body, k, air ? 0.38 * v : x.land > 0 ? -0.18 : 0);
  J.body.position.y = J.body.p0.y - (x.land > 0 ? sin(min(1, x.land / 0.16) * PI) * 0.05 : 0) + (air ? 0 : sin(t * 5) * 0.004);
  for (const s of ['L', 'R']) { to(J[`legB${s}`], k, air ? -0.95 - v * 0.35 : 0); to(J[`legF${s}`], k, air ? 0.85 * (0.4 + v) : 0); }
  const nose = sin(t * 11) * 0.025;
  if (x.act === 'graze' || x.act === 'sniff') to(J.head, min(1, 6 * dt), -0.55 + nose * 2); else if (x.act === 'sit') { look(J); J.body.rotation.x += 0.5 * min(1, dt * 60) * 0; J.head.rotation.x += 0.15; } else { look(J); J.head.rotation.x += nose; }
  x.flick -= dt;
  if (x.flick < -0.25) { x.flick = 1 + Math.random() * 4; x.flickSide = Math.random() < 0.5 ? 0 : 1; }
  const f = x.flick < 0 ? sin(-x.flick / 0.25 * PI) * 0.4 : 0, back = air ? 0.75 : x.run * 0.6;
  to(J.earL, k, back, 0, x.flickSide === 0 ? f : 0); to(J.earR, k, back, 0, x.flickSide ? -f : 0);
  rot(J.tail, sin(t * 9) * 0.05);
}

function frog(e: Entity, J: Joints, x: MobX, dt: number): void {
  const t = e.age + x.seed, k = min(1, 18 * dt), air = !e.onGround, swim = x.wet;
  const kick = swim ? (sin(t * 5) * 0.5 + 0.5) * min(1, e.limbAmt + 0.2) : 0;
  const out = air && !swim ? 1 : kick;
  to(J.body, k, air && !swim ? clamp(e.vel.y / 8, -0.5, 0.5) : x.land > 0 ? -0.08 : 0);
  for (const [s, sx] of [['L', -1], ['R', 1]] as const) {
    to(J[`legB${s}`], k, -2.3 * out, sx * -0.35 * out); to(J[`kneeB${s}`], k, 2.0 * out);
    to(J[`legF${s}`], k, air || swim ? -0.9 : 0, swim ? sx * 0.5 : 0);
    J[`eye${s}`].position.y = J[`eye${s}`].p0.y - (e.blinkT < 0 ? 0.05 : 0); // frogs blink their eyes down into the head
  }
  // the throat balloons when it croaks
  const puff = x.voice > 0 ? 1 + abs(sin(x.voice * 11)) * 1.3 : 1 + sin(t * 6) * 0.06;
  J.throat.scale.set(puff, puff, puff);
  J.body.position.y = J.body.p0.y - (x.land > 0 ? 0.03 : 0);
}

function slime(e: Entity, J: Joints, x: MobX, dt: number): void {
  const t = e.age + x.seed;
  x.vy += (e.vel.y - x.vy) * min(1, 14 * dt);
  const land = x.land > 0 ? sin(min(1, x.land / 0.28) * PI) : 0;
  const crouch = e.onGround && e.shootCooldown < 0.22 && e.shootCooldown > 0 ? (0.22 - e.shootCooldown) / 0.22 : 0;
  const st = e.onGround ? 1 + sin(t * 2.6) * 0.025 - land * 0.42 - crouch * 0.28 : 1 + clamp(abs(x.vy) * 0.035, 0, 0.38);
  const j = J.body;
  j.scale.y += (st - j.scale.y) * min(1, 22 * dt);
  const w = 1 / Math.sqrt(max(0.3, j.scale.y));
  j.scale.x = j.scale.z = w;
  // the core sloshes a beat behind the skin
  J.core.position.y = J.core.p0.y - clamp(x.vy * 0.012, -0.12, 0.12) * J.core.p0.y * 3;
  J.core.rotation.y = sin(t * 0.8) * 0.12;
  J.core.rotation.z = sin(t * 1.9) * 0.04 + clamp(e.vel.x * 0.02, -0.1, 0.1);
}

// --- two-legged -------------------------------------------------------------------

function walkLegs(e: Entity, J: Joints, A: number, drag = 0): number {
  const w = e.walkCycle, a = e.limbAmt;
  const s = sin(w) * a * A;
  rot(J.legL, s); rot(J.legR, -s * (1 - drag));
  if (J.kneeL) { rot(J.kneeL, -max(0, cos(w)) * a * 0.8); rot(J.kneeR, -max(0, -cos(w)) * a * 0.8 * (1 - drag)); }
  return s;
}

function undead(e: Entity, J: Joints, x: MobX, dt: number): void {
  const t = e.age + x.seed, a = e.limbAmt, w = e.walkCycle, k = min(1, 9 * dt);
  walkLegs(e, J, 0.7, 0.25);
  const hunt = e.state === 'chase', swim = x.wet && !e.onGround && e.kind === 'drowned';
  // a lurching gait: the trunk rolls over the stiff leg
  rot(J.body, sin(w * 2) * 0.03 * a - (hunt ? 0.08 : 0) - (swim ? 0.7 : 0), sin(w) * 0.09 * a, sin(w + 0.4) * 0.08 * a + sin(t * 0.7) * 0.02);
  J.body.position.y = J.body.p0.y - abs(sin(w)) * 0.03 * a;
  const lunge = e.attackCooldown > 0.7 || e.swingT > 0 ? max(max(0, e.attackCooldown - 0.7) / 0.3, e.swingT > 0 ? sin((1 - min(1, e.swingT / 0.3)) * PI) : 0) : 0;
  // idle arms hang and drag; on the hunt one claw gropes ahead while the other
  // hangs back, and they trade places as it swipes
  const lead = sin(t * 0.8) > 0 ? 1 : 0;
  const gl = hunt ? (lead ? 1.25 : 0.35) : 0.16, gr = hunt ? (lead ? 0.3 : 1.2) : 0.1;
  to(J.armL, k, gl + sin(t * 1.7) * 0.07 + lunge * (lead ? -0.7 : 1.3) - sin(w) * 0.4 * a, 0.12, -0.1 - (hunt ? 0.12 : 0));
  to(J.armR, k, gr + sin(t * 1.5 + 1) * 0.08 + lunge * (lead ? 1.3 : -0.7) + sin(w) * 0.3 * a, -0.12, 0.1 + (hunt ? 0.12 : 0));
  to(J.foreL, k, 0.28 + (hunt && lead ? 0.35 : 0) - lunge * 0.2); to(J.foreR, k, 0.36 + (hunt && !lead ? 0.35 : 0) - lunge * 0.2);
  if (swim) { const s = sin(t * 5); to(J.armL, k, 2.4 + s * 0.5, 0, -0.5); to(J.armR, k, 2.4 - s * 0.5, 0, 0.5); rot(J.legL, s * 0.5 - 0.2); rot(J.legR, -s * 0.5 - 0.2); }
  look(J);
  J.head.rotation.z += sin(t * 0.6) * 0.1; // lolling
  if (swim) J.head.rotation.x += 0.6;
  J.jaw.rotation.x = -(0.12 + abs(sin(t * 1.1)) * 0.06 + (x.voice > 0 ? 0.4 : 0) + lunge * 0.4);
  if (J.cloth) rot(J.cloth, -0.15 * a - 0.05 - sin(t * 2) * 0.05, 0, sin(t * 1.4) * 0.06);
}

function archer(e: Entity, J: Joints, x: MobX, dt: number): void {
  const t = e.age + x.seed, a = e.limbAmt, w = e.walkCycle, k = min(1, 10 * dt);
  const s = walkLegs(e, J, 0.75);
  const aim = e.state === 'chase';
  rot(J.body, 0, aim ? -0.32 : sin(w) * 0.06 * a, sin(w) * 0.03 * a);
  J.body.position.y = J.body.p0.y + abs(sin(w)) * 0.025 * a + sin(t * 2) * 0.004;
  const draw = aim ? clamp(1 - e.shootCooldown / 1.1, 0, 1) : 0;
  if (aim) {
    to(J.armR, k, PI / 2 + (J.head.userData.lx as number) * 0.8, 0.3, 0); to(J.foreR, k, 0);
    to(J.armL, k, PI / 2 - 0.05, -0.5 + draw * 0.35, 0); to(J.foreL, k, 0.25 + draw * 1.0, 0, 0);
  } else {
    to(J.armR, k, -s * 0.8 + 0.12 + sin(t * 1.1) * 0.04, 0, 0.05); to(J.foreR, k, 0.35);
    to(J.armL, k, s * 0.8 + sin(t * 1.2 + 2) * 0.04, 0, -0.05); to(J.foreL, k, 0.2);
  }
  // keep the bow upright whether the arm hangs or aims; the string follows the draw
  J.bow.rotation.x = aim ? -(J.armR.rotation.x + J.foreR.rotation.x - PI / 2) * 0.6 : -0.9;
  J.strU.rotation.x = -draw * 0.42; J.strD.rotation.x = draw * 0.42;
  show(J.nock, draw > 0.05);
  J.nock.position.y = J.nock.p0.y + draw * 0.19;
  look(J);
  if (aim) J.head.rotation.y += 0.32;
  J.jaw.rotation.x = -(x.voice > 0 ? abs(sin(x.voice * 24)) * 0.4 : 0.02);
  J.head.rotation.x += x.voice > 0 ? sin(x.voice * 40) * 0.03 : 0;
  if (J.cloth) rot(J.cloth, -0.18 * a - sin(t * 1.8) * 0.04);
}

function villager(e: Entity, J: Joints, x: MobX, dt: number): void {
  const t = e.age + x.seed, a = e.limbAmt, w = e.walkCycle, k = min(1, 8 * dt);
  walkLegs(e, J, 0.6);
  J.body.position.y = J.body.p0.y + abs(sin(w)) * 0.025 * a + sin(t * 1.8) * 0.005;
  rot(J.body, x.run * -0.12, sin(w) * 0.06 * a, sin(w) * 0.035 * a);
  rot(J.skirt, sin(w * 2) * 0.03 * a, 0, sin(w) * 0.05 * a);
  if (J.cloth) rot(J.cloth, -0.12 * a, 0, sin(w) * 0.08 * a);
  if (J.scarf) rot(J.scarf, 0.2 * a + sin(t * 1.6) * 0.04, 0, sin(t * 1.2) * 0.05);
  look(J);
  const talk = x.voice > 0, s = sin(w) * 0.6 * a;
  // standing about, a villager works, scratches a chin, stretches: one thing at
  // a time, a few seconds each, and never two neighbours in step
  const beat = t % 17, idle = a < 0.15 && !talk && e.state !== 'flee';
  let al = -s, ar = s * 0.8, fl = 0.22 + a * 0.15, fr = 0.3 + a * 0.2, zl = -0.03, zr = 0.03;
  if (e.state === 'flee') { al = 2.3 + sin(t * 14) * 0.3; ar = 2.3 - sin(t * 14) * 0.3; fl = fr = 0.5; } else if (talk) {
    // open hands, talking with them
    al = 0.55 + sin(x.voice * 8) * 0.25; ar = 0.75 + sin(x.voice * 9 + 1) * 0.3; fl = fr = 0.9; zl = -0.2; zr = 0.2;
    J.head.rotation.x += sin(x.voice * 12) * 0.1; J.head.rotation.z += sin(x.voice * 7) * 0.06;
  } else if (idle && beat < 5) { // at work with the tool
    const v = e.variant % 6, q = sin(t * 5);
    if (v === 2) { ar = 0.85; fr = 0.95; al = 0.75; fl = 1.15 + max(0, sin(t * 2)) * 0.15; zl = 0.25; J.head.rotation.x -= 0.35; } // reading
    else if (v === 0 || v === 4) { ar = 0.9 + q * 0.5; fr = 0.5 - q * 0.2; al = 0.6 + q * 0.3; fl = 0.7; J.head.rotation.x -= 0.2; } // hoeing, hammering
    else if (v === 1) { ar = 0.9 + q * 0.18; al = 0.9 + q * 0.18; fl = fr = 0.5; zl = 0.12; zr = -0.12; J.head.rotation.x -= 0.3; } // rolling dough
    else if (v === 5) { ar = 1.05 + max(0, sin(t * 1.2) - 0.8) * 2; fr = 0.25; } // fishing
    else { ar = 0.5; fr = 1.1; al = 0.65 + q * 0.15; fl = 1.2; zl = 0.35; J.head.rotation.x -= 0.25; } // sorting herbs
  } else if (idle && beat > 8 && beat < 10) { al = 1.1; fl = 1.75; zl = 0.35; J.head.rotation.z += 0.1; } // hand to the chin
  else if (idle && beat > 12.5 && beat < 14) { al = 2.7; zl = -0.35; fl = 0.35 + sin(t * 11) * 0.35; } // a wave
  to(J.armL, k, al, 0, zl); to(J.armR, k, ar, 0, zr);
  to(J.foreL, k, fl); to(J.foreR, k, fr);
  if (e.variant % 6 === 3) rot(J.tool, -J.armR.rotation.x - J.foreR.rotation.x, 0, sin(w * 2) * 0.1 * a); // a basket hangs level
}

function gloomlure(e: Entity, J: Joints, x: MobX, dt: number): void {
  const frozen = x.act === 'still';
  const t = e.age + x.seed, a = e.limbAmt, w = e.walkCycle, k = min(1, 7 * dt);
  if (!frozen) {
    walkLegs(e, J, 0.75);
    rot(J.footL, -sin(w) * 0.3 * a); rot(J.footR, sin(w) * 0.3 * a);
    const hunt = e.state === 'chase', strike = e.swingT > 0 ? sin((1 - min(1, e.swingT / 0.3)) * PI) : 0;
    rot(J.body, -0.1 * a - strike * 0.3 + sin(t * 0.9) * 0.03, sin(w) * 0.12 * a, sin(w) * 0.06 * a);
    J.body.position.y = J.body.p0.y - abs(sin(w)) * 0.07 * a + sin(t) * 0.015;
    to(J.armL, k, (hunt ? 0.75 : 0.05) + sin(w) * 0.35 * a + strike * 0.9, 0, -0.08); to(J.armR, k, (hunt ? 0.6 : 0.05) - sin(w) * 0.35 * a + strike * 0.7, 0, 0.08);
    to(J.foreL, k, hunt ? 0.35 : 0); to(J.foreR, k, hunt ? 0.35 : 0);
    look(J);
    J.head.rotation.z += sin(t * 0.8) * 0.12;
    J.jaw.rotation.x = -(0.08 + strike * 0.7 + (x.voice > 0 ? 0.5 : 0) + (hunt ? 0.15 : 0));
  } else {
    // caught in your gaze: only a tremor, and the lamp still swinging
    J.body.rotation.z = sin(e.age * 46) * 0.012;
  }
  rot(J.stalk, sin(t * 1.1) * 0.06, 0, sin(t * 0.8) * 0.09); rot(J.stalk2, sin(t * 1.1 - 0.7) * 0.09, 0, sin(t * 0.8 - 0.7) * 0.1);
  rot(J.lamp, -(J.body.rotation.x - J.body.r0.x) - (J.head.rotation.x - J.head.r0.x) + sin(t * 1.7) * 0.12, 0, sin(t * 1.3) * 0.14);
}

function guardian(e: Entity, J: Joints, x: MobX, dt: number): void {
  const t = e.age + x.seed, a = e.limbAmt, w = e.walkCycle;
  walkLegs(e, J, 0.5);
  const slam = e.swingT > 0 ? 1 - min(1, e.swingT / 0.5) : 0;
  // wind both fists overhead, then bring them down
  const up = slam > 0 ? (slam < 0.45 ? slam / 0.45 : max(0, 1 - (slam - 0.45) / 0.3)) : 0;
  rot(J.body, up * 0.2 - (slam > 0.45 ? 0.3 * (1 - slam) : 0), sin(w) * 0.07 * a, sin(w) * 0.045 * a);
  J.body.position.y = J.body.p0.y - abs(sin(w)) * 0.04 * a + sin(t * 1.2) * 0.008;
  const k = min(1, 16 * dt);
  to(J.armL, k, -sin(w) * 0.42 * a + up * 2.5 + 0.03, 0, -0.03 - sin(t * 1.2) * 0.01); to(J.armR, k, sin(w) * 0.42 * a + up * 2.5 + 0.03, 0, 0.03 + sin(t * 1.2) * 0.01);
  to(J.foreL, k, 0.12 + up * 0.35); to(J.foreR, k, 0.12 + up * 0.35);
  look(J, 0.8);
}

function shroomling(e: Entity, J: Joints, x: MobX, dt: number): void {
  const t = e.age + x.seed, a = e.limbAmt, w = e.walkCycle, k = min(1, 8 * dt);
  const hide = x.act === 'hide' || x.act === 'sleep';
  x.rest += ((hide ? 1 : 0) - x.rest) * min(1, 9 * dt);
  const r = x.rest;
  rot(J.legL, sin(w) * a); rot(J.legR, -sin(w) * a);
  rot(J.body, 0, sin(w) * 0.1 * a, sin(w) * 0.16 * a);
  J.body.position.y = J.body.p0.y + abs(sin(w)) * 0.05 * a - r * 0.1;
  // the cap flops a moment behind the walk, and pulls down over a shy face
  J.head.position.y = J.head.p0.y - r * 0.3 + sin(t * 2) * 0.006;
  const sq = 1 + abs(sin(w)) * 0.08 * a + (x.land > 0 ? -0.25 : 0);
  J.head.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));
  rot(J.head, sin(w * 2) * 0.05 * a, 0, sin(w - 0.6) * 0.09 * a + sin(t * 0.9) * 0.02);
  to(J.armL, k, sin(w) * 0.5 * a, 0, -a * 0.6 - (x.voice > 0 ? 1.4 : 0)); to(J.armR, k, -sin(w) * 0.5 * a, 0, a * 0.6 + (x.voice > 0 ? 1.4 : 0));
}

/** The burstpod scuttles on root-toes; when it lights up it squats, throws its
 *  leaves open and stares, trembling. */
function creeper(e: Entity, J: Joints, x: MobX, dt: number): void {
  const w = e.walkCycle * 1.3, a = e.limbAmt, t = e.age + x.seed, lit = e.state === 'fuse';
  const f = lit ? clamp(1 - e.fuseT / 1.5, 0, 1) : 0;
  x.rest += ((lit ? 1 : 0) - x.rest) * min(1, 7 * dt);
  const r = x.rest;
  for (let i = 0; i < 4; i++) {
    const ph = w + (i % 2 ? PI : 0), side = i === 0 || i === 3 ? -1 : 1;
    rot(J[LEG[i]], sin(ph) * a * 0.8, 0, side * (max(0, cos(ph)) * a * 0.35 + r * 0.3));
  }
  J.body.position.y = J.body.p0.y + abs(sin(w)) * 0.05 * a + sin(t * 1.9) * 0.008 - r * 0.05;
  rot(J.body, 0, sin(w) * 0.08 * a, sin(w) * 0.09 * a + sin(e.age * 46) * f * 0.03);
  const breath = 1 + sin(t * 1.9) * 0.015;
  J.body.scale.set(breath, 1 / breath, breath);
  look(J);
  J.head.position.y = J.head.p0.y + r * (0.06 + f * 0.1);
  // the collar: flutters as it goes, opens like a flower before the burst
  const flap = sin(w * 2) * 0.1 * a + sin(t * 1.4) * 0.03, open = r * (0.75 + f * 0.7);
  rot(J.leafF, open + flap); rot(J.leafB, open - flap); rot(J.leafL, open + flap * 0.7); rot(J.leafR, open - flap * 0.7);
  rot(J.fuse, sin(t * 2.2) * 0.08 - a * 0.15, 0, sin(t * 1.7) * 0.1 + f * sin(e.age * 40) * 0.2);
}

const SPL = [0, 1, 2, 3].map((i) => [`leg${i}L`, `leg${i}R`, `shin${i}L`, `shin${i}R`]);
function spider(e: Entity, J: Joints, x: MobX): void {
  const w = e.walkCycle * 1.5, a = e.limbAmt, t = e.age + x.seed;
  for (let i = 0; i < 4; i++) {
    for (let s = 0; s < 2; s++) {
      const side = s ? 1 : -1, ph = w + (i % 2 ? PI : 0) + (s ? PI : 0);
      const up = max(0, cos(ph)) * a;
      rot(J[SPL[i][s]], 0, sin(ph) * 0.34 * a, side * (up * 0.32 + sin(t * 1.3 + i) * 0.015));
      rot(J[SPL[i][s + 2]], 0, 0, side * (up * -0.25 + sin(t * 1.3 + i) * 0.01));
    }
  }
  const pounce = e.swingT > 0 ? sin((1 - min(1, e.swingT / 0.3)) * PI) : 0;
  J.body.position.y = J.body.p0.y + sin(w * 2) * 0.012 * a + sin(t * 1.6) * 0.01;
  rot(J.body, pounce * 0.3 + (e.state === 'chase' ? 0.06 : 0));
  rot(J.abdomen, sin(t * 1.6) * 0.035 + sin(w) * 0.03 * a, sin(w) * 0.06 * a);
  look(J, 0.7);
  const f = sin(t * 7) * 0.09 + pounce * 0.5;
  rot(J.fangL, f, 0, -0.05); rot(J.fangR, -f * 0.6 + pounce * 0.5, 0, 0.05);
}

function flapper(e: Entity, J: Joints, x: MobX): void {
  const t = e.age + x.seed;
  if (e.kind === 'bat') {
    const f = sin(e.age * 27), g = sin(e.age * 27 - 0.9);
    J.wingL.rotation.set(0, 0.2, -f * 0.95); J.wingR.rotation.set(0, -0.2, f * 0.95);
    J.tipL.rotation.z = -g * 0.75; J.tipR.rotation.z = g * 0.75;
    J.root.position.y = J.root.p0.y - f * 0.05;
    rot(J.body, sin(t * 3) * 0.08);
    rot(J.earL, 0, 0, sin(t * 6) * 0.08); rot(J.earR, 0, 0, -sin(t * 6) * 0.08);
    return;
  }
  const dive = clamp(-e.vel.y / 5, 0, 1);
  const f = sin(e.age * 7) * (1 - dive * 0.8), g = sin(e.age * 7 - 0.9) * (1 - dive * 0.8);
  J.wingL.rotation.z = -(f * 0.5 + 0.08 + dive * 0.5); J.wingR.rotation.z = f * 0.5 + 0.08 + dive * 0.5;
  J.tipL.rotation.z = -(g * 0.55 - dive * 0.3); J.tipR.rotation.z = g * 0.55 - dive * 0.3;
  J.root.position.y = J.root.p0.y - f * 0.1;
  rot(J.tail, sin(t * 2.4) * 0.12, sin(t * 1.7) * 0.15); rot(J.tail2, sin(t * 2.4 - 0.8) * 0.18, sin(t * 1.7 - 0.8) * 0.2);
  rot(J.head, -dive * 0.3 + sin(t * 1.3) * 0.05); J.jaw.rotation.x = -(0.06 + dive * 0.55 + (x.voice > 0 ? 0.4 : 0));
  J.body.rotation.x = -dive * 0.5;
}

function bee(e: Entity, J: Joints, x: MobX): void {
  const t = e.age + x.seed, f = sin(e.age * 74);
  rot(J.wingL, 0, 0, -0.35 - f * 0.55); rot(J.wingR, 0, 0, 0.35 + f * 0.55);
  J.root.position.y = sin(t * 5) * 0.035;
  rot(J.body, e.angryT > 0 ? 0.35 : sin(t * 2.3) * 0.08, 0, sin(t * 3.1) * 0.08);
  rot(J.earL, sin(t * 4) * 0.12); rot(J.earR, sin(t * 4 + 1) * 0.12);
  const s = e.sheared ? 1 : 0.001; // pollen baskets, filled at a flower
  J.pollen.scale.set(s, s, s);
}

// --- in the water --------------------------------------------------------------------

function fish(e: Entity, J: Joints, x: MobX, dt: number): void {
  const sp = Math.hypot(e.vel.x, e.vel.y, e.vel.z), flop = !x.wet;
  x.beat += dt * (flop ? 22 : 4 + sp * 6.5);
  const b = x.beat, amp = flop ? 0.7 : 0.16 + min(0.3, sp * 0.14);
  J.body.rotation.y = sin(b) * amp * 0.4;
  J.tail.rotation.y = sin(b - 0.8) * amp * 1.1; J.tail2.rotation.y = sin(b - 1.6) * amp * 1.7;
  const f = sin(b * 0.7) * 0.35;
  rot(J.finL, 0, f * 0.6, -f * 0.5); rot(J.finR, 0, -f * 0.6, f * 0.5);
  // out of water it lies on its side and slaps about
  x.roll += ((flop && e.onGround ? PI / 2 : clamp(x.roll, -0.4, 0.4) * 0.9) - x.roll) * min(1, 10 * dt);
  J.root.rotation.set(flop ? sin(b * 0.7) * 0.2 : x.pitch, 0, x.roll);
}

function squidA(e: Entity, J: Joints, x: MobX, dt: number): void {
  // jet stroke: arms open slowly, snap shut, then trail
  const c = x.beat % 1, open = c < 0.55 ? sin((c / 0.55) * PI * 0.5) : max(0, 1 - (c - 0.55) / 0.16);
  const t = e.age + x.seed, idle = !x.wet;
  for (let i = 0; i < 8; i++) {
    const wv = sin(t * 2 + i * 0.9) * 0.08;
    rot(J[`arm${i}`], idle ? -1.2 : -0.12 - open * 0.75 + wv); rot(J[`armb${i}`], idle ? 0.3 : 0.1 + open * 0.55 + sin(t * 2.4 + i) * 0.14);
  }
  const sq = 1 + (1 - open) * 0.05 - open * 0.03;
  J.body.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));
  J.root.rotation.x += ((idle ? PI / 2 : x.pitch) - J.root.rotation.x) * min(1, 3 * dt);
  J.root.rotation.z = sin(t * 0.7) * 0.08;
}

function jelly(e: Entity, J: Joints, x: MobX): void {
  const c = x.beat % 1, push = c < 0.35 ? sin((c / 0.35) * PI * 0.5) : 1 - (c - 0.35) / 0.65, t = e.age + x.seed;
  J.bell.scale.set(1.08 - push * 0.26, 0.9 + push * 0.3, 1.08 - push * 0.26);
  for (let i = 0; i < 10; i++) {
    const wv = sin(t * 1.5 + i * 1.1) * 0.12;
    rot(J[`arm${i}`], (i < 4 ? -0.06 : 0.1) - push * 0.22 + wv); rot(J[`armb${i}`], push * 0.3 + sin(t * 1.5 + i * 1.1 - 0.9) * 0.22);
  }
  J.root.rotation.set(sin(t * 0.5) * 0.14 + x.pitch * 0.3, 0, cos(t * 0.43) * 0.14);
}

function dolphin(e: Entity, J: Joints, x: MobX, dt: number): void {
  const sp = Math.hypot(e.vel.x, e.vel.y, e.vel.z), leap = !x.wet && !e.onGround;
  x.beat += dt * (2.5 + sp * 2);
  const b = x.beat, amp = (leap ? 0.1 : 0.12 + min(0.26, sp * 0.055));
  rot(J.body, sin(b) * amp * 0.35); rot(J.tail, sin(b - 0.8) * amp * 1.2 + (leap ? 0.2 : 0)); rot(J.tail2, sin(b - 1.6) * amp * 1.9);
  rot(J.head, -sin(b) * amp * 0.3 + (J.head.userData.lx as number) * 0.3, (J.head.userData.ly as number) * 0.4);
  rot(J.finL, 0, sin(b * 0.5) * 0.12, -sin(b * 0.5) * 0.18); rot(J.finR, 0, -sin(b * 0.5) * 0.12, sin(b * 0.5) * 0.18);
  jaw(J, x);
  J.root.rotation.set(x.pitch, 0, x.roll);
}

function turtle(e: Entity, J: Joints, x: MobX): void {
  const t = e.age + x.seed, a = e.limbAmt, w = e.walkCycle;
  if (x.wet) {
    const f = sin(t * (1.6 + a * 1.4)), g = cos(t * (1.6 + a * 1.4));
    rot(J.legFL, g * 0.25, 0.25 + f * 0.2, -f * 0.62); rot(J.legFR, g * 0.25, -0.25 - f * 0.2, f * 0.62);
    rot(J.legBL, 0, 0.5 + f * 0.2, -f * 0.2); rot(J.legBR, 0, -0.5 - f * 0.2, f * 0.2);
    J.root.rotation.set(x.pitch, 0, sin(t * 0.8) * 0.05);
  } else {
    // hauls itself along: opposite flippers plant and drag
    const s = sin(w) * a, u = max(0, cos(w)) * a, v = max(0, -cos(w)) * a;
    rot(J.legFL, 0, s * 0.5, -u * 0.35 + 0.1); rot(J.legFR, 0, s * 0.5, v * 0.35 - 0.1);
    rot(J.legBR, 0, -s * 0.4, u * 0.2); rot(J.legBL, 0, -s * 0.4, -v * 0.2);
    J.root.rotation.set(abs(s) * 0.05, 0, s * 0.06);
  }
  look(J, 0.7);
  J.head.position.z = J.head.p0.z + (x.act === 'hide' || e.hurtFlash > 0 ? 0.22 : 0) - sin(t * 0.7) * 0.012;
  rot(J.tail, 0, sin(t * 3) * 0.2);
}

// --- entry -------------------------------------------------------------------------------

/** hide a merged part by shrinking its joint to nothing */
function show(j: Joint | undefined, on: boolean): void { if (j) j.scale.setScalar(on ? 1 : 0.0001); }

/** Pose one rigged mob for this frame. */
export function animateRig(e: Entity, dt: number, p: PlayerLike, tempted: boolean): void {
  const limbs = e.limbs!, J = limbs.rig!, x = e.mx;
  const hs = Math.hypot(e.vel.x, e.vel.z), kind = e.kind as string;

  // eyes
  if (limbs.faces) {
    e.blinkT -= dt;
    if (e.blinkT < -0.14) e.blinkT = 1.6 + Math.random() * 4.6;
    const shut = e.blinkT < 0 || x.act === 'sleep' || e.hurtFlash > 0.2, angry = e.angryT > 0 || (e.state === 'chase' && !e.tamed);
    for (const f of limbs.faces) {
      const want = shut ? f.closed : angry && f.angry ? f.angry : f.open;
      if (f.mat.map !== want) f.mat.map = want;
    }
  }
  x.voice = max(0, x.voice - dt);
  x.land = max(0, x.land - dt);
  if (e.onGround) { if (x.air > 0.12) x.land = kind === 'slime' ? 0.28 : 0.16; x.air = 0; } else x.air += dt;

  // stride: the phase advances with ground covered; the amplitude eases so legs settle
  const ref = max(0.6, e.moveSpeed * 0.85);
  const grounded = e.onGround || kind === 'spider' || kind === 'cave_spider' || x.wet;
  const target = grounded && x.act !== 'slide' ? min(1, hs / ref) : e.limbAmt * 0.9;
  e.limbAmt += (target - e.limbAmt) * min(1, 8 * dt);
  e.walkCycle += hs * dt * (1.75 / max(0.16, limbs.legLen)) * (1 - x.run * 0.38) * (e.baby ? 1.5 : 1);
  if (e.walkCycle > 1e4) e.walkCycle -= PI * 2 * 1000;
  const fast = hs > max(2.4, e.moveSpeed * 1.55);
  x.run += ((fast ? 1 : 0) - x.run) * min(1, 5 * dt);

  // head: what it looks at, eased into userData.lx/ly/lz for the pose to use
  if (J.head) headAim(e, J.head, x, dt, p, tempted, hs);

  const beast = J.root?.userData.beast as string | undefined;
  if (beast) { J.root.userData.near = Math.hypot(p.pos.x - e.pos.x, p.pos.z - e.pos.z); BEAST_POSES[beast](e, J, x, dt); return; }

  const swing = sin(e.walkCycle) * e.limbAmt * 0.6;
  const q = QUADS[kind] ?? PET_QUADS[kind]?.[e.variant];
  if (q) quad(e, J, x, dt, q, swing);
  switch (kind) {
    case 'wolf': case 'cat': show(J.collar, e.tamed); break;
    case 'sheep': {
      const on = !e.sheared;
      show(J.wool, on); show(J.woolH, on); show(J.woolFL, on); show(J.woolFR, on); show(J.woolBL, on); show(J.woolBR, on);
      break;
    }
    case 'panda': {
      const eat = x.act === 'eat';
      show(J.snack, eat);
      if (eat || (x.act === 'sit' && x.rest > 0.5)) { // sat back, stem to its mouth
        const c = eat ? sin(e.age * 7) * 0.05 : 0;
        J.legFR.rotation.set(1.25 * x.rest + c, 0.5 * x.rest, 0); J.legFL.rotation.set(1.05 * x.rest - c, -0.45 * x.rest, 0);
        J.legFR.position.y += 0.44 * x.rest; J.legFL.position.y += 0.44 * x.rest; // shoulders rise with the chest
        J.legFR.position.z += 0.05 * x.rest; J.legFL.position.z += 0.05 * x.rest;
        J.head.rotation.x += eat ? -0.1 + abs(sin(e.age * 7)) * 0.08 : 0;
      }
      break;
    }
    case 'polar_bear': if (e.swingT > 0) { // rears and swipes
      const s = sin((1 - min(1, e.swingT / 0.3)) * PI);
      J.body.rotation.x += s * 0.5; J.legFR.rotation.x += s * 1.5; J.legFL.rotation.x += s * 0.6;
    } break;
    case 'goat': if (e.state === 'chase' || e.swingT > 0) { J.neck.rotation.x -= 0.5; J.head.rotation.x -= 0.5; } break;
    case 'horse': if (e.bucking > 0) { J.legFL.rotation.x = 1 + sin(e.age * 18) * 0.4; J.legFR.rotation.x = 0.8 - sin(e.age * 18) * 0.4; J.body.rotation.x = 0.42 + sin(e.age * 20) * 0.16; } else if (e.ridden) { J.neck.rotation.x -= 0.25; J.head.rotation.x += 0.05; } break;
    case 'hedgehog': { // rolls up when frightened
      const h = x.act === 'hide' ? 1 : 0;
      x.fly += (h - x.fly) * min(1, 8 * dt);
      const f = x.fly;
      J.head.rotation.x -= 1.3 * f; J.head.position.y = J.head.p0.y - 0.04 * f; J.head.position.z = J.head.p0.z + 0.12 * f;
      J.body.scale.set(1 + 0.06 * f, 1 + 0.16 * f, 1 - 0.14 * f); J.root.position.y -= 0.07 * f;
      break;
    }
    case 'camel': if (e.ridden) { J.neck.rotation.x -= 0.6; J.head.rotation.x += 0.5; } break; // out of the rider's view
    case 'capybara': show(J.orange, e.variant === 1 || e.tamed); break;
    case 'chicken': chicken(e, J, x, dt); break;
    case 'duck': duck(e, J, x, dt); break;
    case 'penguin': penguin(e, J, x, dt); break;
    case 'parrot': parrot(e, J, x, dt); break;
    case 'rabbit': rabbit(e, J, x, dt); break;
    case 'frog': frog(e, J, x, dt); break;
    case 'slime': slime(e, J, x, dt); break;
    case 'zombie': case 'husk': case 'drowned': undead(e, J, x, dt); break;
    case 'skeleton': case 'stray': archer(e, J, x, dt); break;
    case 'villager': villager(e, J, x, dt); break;
    case 'gloomlure': gloomlure(e, J, x, dt); break;
    case 'stone_guardian': guardian(e, J, x, dt); break;
    case 'shroomling': shroomling(e, J, x, dt); break;
    case 'creeper': creeper(e, J, x, dt); break;
    case 'spider': case 'cave_spider': spider(e, J, x); break;
    case 'bat': case 'phantom': flapper(e, J, x); break;
    case 'bee': bee(e, J, x); break;
    case 'cod': case 'salmon': case 'tropical_fish': fish(e, J, x, dt); break;
    case 'squid': case 'glow_squid': squidA(e, J, x, dt); break;
    case 'jellyfish': jelly(e, J, x); break;
    case 'dolphin': dolphin(e, J, x, dt); break;
    case 'turtle': turtle(e, J, x); break;
    default: PET_POSES[kind]?.(e, J, x, dt);
  }
}

function headAim(e: Entity, h: Joint, x: MobX, dt: number, p: PlayerLike, tempted: boolean, hs: number): void {
  const u = h.userData;
  if (u.lx === undefined) { u.lx = 0; u.ly = 0; u.lz = 0; }
  const dx = p.pos.x - e.pos.x, dz = p.pos.z - e.pos.z, dist = Math.hypot(dx, dz);
  e.lookT -= dt;
  if (e.lookT <= 0) {
    e.lookT = 1.6 + Math.random() * 3.6;
    e.watching = Math.random() < 0.55;
    const idle = Math.random() < 0.3;
    e.lookYaw = idle ? 0 : (Math.random() - 0.5) * 1.6;
    e.lookPitch = idle ? 0 : (Math.random() - 0.55) * 0.5;
  }
  const aggro = e.state === 'chase' || e.state === 'fuse';
  const close = dist < 4 && (e.kind === 'villager' || e.kind === 'stone_guardian' || e.tamed);
  const watch = !p.dead && !e.ridden && x.act !== 'sleep' && (aggro || tempted || close || (e.watching && dist < 8 && e.state !== 'flee' && e.grazeT <= 0));
  let tx = e.lookPitch, ty = e.lookYaw, tz = 0;
  if (hs > 0.5 && !watch) { tx = 0; ty = 0; }
  if (e.ridden) { tx = -0.2; ty = 0; }
  if (watch) {
    const dy = p.pos.y + 1.6 - (e.pos.y + e.box.h * 0.9);
    tx = Math.atan2(dy, dist) * 0.7;
    ty = Math.atan2(-dx, -dz) - e.visYaw;
    ty = clamp(Math.atan2(sin(ty), cos(ty)), -0.85, 0.85);
    // curious animals cock their heads
    if ((e.kind === 'wolf' || e.kind === 'fox' || e.kind === 'red_panda' || e.kind === 'parrot') && (tempted || dist < 3)) tz = 0.3;
  }
  const k = min(1, (watch ? 6.5 : 3.2) * dt);
  u.lx += (tx - u.lx) * k; u.ly += (ty - u.ly) * k; u.lz += (tz - u.lz) * k;
}

/** Model viewer hook (test harness): pose a bare model at a phase. */
export function preview(kind: string, m: { joints: Joints; faces: unknown[]; meta: { legLen: number } }, variant: number, phase: number, act: string): void {
  const x = new MobX(); x.seed = 0; x.wet = act === 'swim'; x.act = ACTS_PREVIEW.has(act) ? act : ''; x.beat = phase / 6.28;
  const e = {
    kind, variant, mx: x, limbs: { rig: m.joints, faces: m.faces, legLen: m.meta.legLen, legs: [] }, age: phase * 0.3 + 1, blinkT: 3, walkCycle: phase, limbAmt: act === 'walk' || act === 'run' || act === 'chase' ? 1 : 0,
    vel: { x: 0, y: act === 'air' ? 4 : 0, z: act === 'walk' ? -1.2 : act === 'run' ? -5 : act === 'chase' ? -2 : act === 'swim' ? -1.2 : 0 }, pos: { x: 0, y: 0, z: 0 }, box: { w: 1, h: 1 }, onGround: act !== 'air', moveSpeed: act === 'run' ? 2 : 1.2, visYaw: 0,
    state: act === 'chase' ? 'chase' : act === 'fuse' ? 'fuse' : 'idle', hurtFlash: 0, angryT: 0, swingT: act === 'attack' ? 0.15 : 0, attackCooldown: 0, shootCooldown: 0.4, grazeT: act === 'graze' ? 1 : 0, hp: 8, tamed: false, sitting: false, sheared: false, baby: false, bucking: 0, ridden: false, lookT: 9, watching: false, lookYaw: 0, lookPitch: 0, fuseT: 0.4,
  } as unknown as Entity;
  const p = { pos: { x: 0, y: 0, z: -30 }, dead: true } as unknown as PlayerLike;
  const wc = phase;
  for (let i = 0; i < 40; i++) { e.walkCycle = wc; animateRig(e, 0.05, p, false); e.age = phase * 0.3 + 1; if (act === 'attack') e.swingT = 0.15; }
}
const ACTS_PREVIEW = new Set(['graze', 'peck', 'sit', 'sleep', 'preen', 'dabble', 'slide', 'eat', 'hide', 'still', 'perch']);
