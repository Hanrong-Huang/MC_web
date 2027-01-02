// What the creatures of the Inverted City do. Each keeps to its own street and
// never turns over: that is the player's trick. Every blow is announced (pose,
// glow, sound) for half a second or more, and foePack.ts sees to it that no
// more than two are at it at once. The others circle, or gather under a player
// who is on the other side, which is what makes coming down on them worth it.

import * as THREE from 'three';
import { clamp01, easeOut, share } from '../../engine/ease';
import { PX, type Joint, type Joints } from '../../engine/mobs/rig';
import { LIT, P, particles } from '../../engine/gfx/Particles';
import type { Actor, Kind } from '../run/Actors';
import { m } from '../../i18n';
import type { Run } from '../run/Run';
import { RiftUI } from '../run/UI';
import { bearerModel, guardModel, houseModel, impModel } from './foeModels';
import type { Mark, Pack } from './foePack';
import { doors } from './doors';
import { hop, run as room, toward, walk } from './foeWalk';

const packs = new WeakMap<Run, Pack>();
export const setPack = (run: Run, p: Pack): void => { packs.set(run, p); };
export const pack = (run: Run): Pack => packs.get(run)!;
const marks = new WeakMap<Actor, Mark>();

const V = new THREE.Vector3();
export const dist = (a: Actor, run: Run): number => Math.hypot(run.player.pos.x - a.pos.x, run.player.pos.z - a.pos.z);
/** on the same street, and not far over its head */
export const near = (a: Actor, run: Run): boolean => {
  const p = run.player, feet = p.up > 0 ? p.pos.y : p.pos.y + 1.8;
  return p.up === a.up && Math.abs(feet - a.soles) < 5;
};
export const fwd = (a: Actor): [number, number] => [-Math.sin(a.yaw), -Math.cos(a.yaw)];
/** does a body at `a` reach the player with this much to spare? */
export const touches = (a: Actor, run: Run, r: number): boolean => {
  const p = run.player;
  return dist(a, run) < r + a.kind.box.w / 2 + 0.3 && a.my + a.kind.box.h / 2 > p.pos.y - 0.2 && a.my - a.kind.box.h / 2 < p.pos.y + 2;
};
const first = (a: Actor): void => { a.n.side = Math.random() < 0.5 ? -1 : 1; a.n.seed = Math.random() * 6.28; a.n.tok = 0; a.rest = 0.3 + Math.random() * 0.8; };

/** Keep to a place on a circle round the player, drifting along it. */
function circle(a: Actor, run: Run, r: number, speed: number): void {
  const p = run.player.pos, u = Math.atan2(a.pos.x - p.x, a.pos.z - p.z) + (a.n.side ?? 1) * 0.35, w = r + Math.sin(a.age * 0.9 + a.n.seed) * 0.6;
  walk(a, run, pack(run).pen, p.x + Math.sin(u) * w, p.z + Math.cos(u) * w, speed);
  if (a.n.wall > 0) a.n.side = -(a.n.side ?? 1);
}

// --- how they move their parts --------------------------------------------------------

export function to(j: Joint | undefined, k: number, rx: number, ry = 0, rz = 0): void {
  if (!j) return;
  j.rotation.x += (j.r0.x + rx - j.rotation.x) * k;
  j.rotation.y += (j.r0.y + ry - j.rotation.y) * k;
  j.rotation.z += (j.r0.z + rz - j.rotation.z) * k;
}
/** (pixels) */
export function lift(j: Joint, k: number, y: number, x = 0, z = 0): void {
  j.position.x += (j.p0.x + x * PX - j.position.x) * k;
  j.position.y += (j.p0.y + y * PX - j.position.y) * k;
  j.position.z += (j.p0.z + z * PX - j.position.z) * k;
}
const squash = (j: Joints, k: number, y: number): void => { const s = j.body.scale; s.y += (y - s.y) * k; s.x = s.z = 1 / Math.sqrt(Math.max(0.4, s.y)); };
const thrown = (a: Actor): boolean => a.stun > 0 && !a.onGround;

// --- the tile imp: small, quick, comes in packs ------------------------------------------

const IMP_WIND = 0.52;
export const imp: Kind = {
  id: 'imp', hp: 12, box: { w: 0.7, h: 0.85 }, weight: 0, speed: 4.6, model: impModel, burst: 0x2f7f7c,
  start(a) { first(a); a.awake = true; },
  think(a, run, dt) {
    const pk = pack(run), p = run.player, d = dist(a, run);
    a.face = toward(a, p.pos.x, p.pos.z);
    switch (a.state) {
      case 'idle':
        if (!near(a, run)) { // under the player's street: gather, look up, hop about
          const r = 1.4 + (a.n.seed % 1) * 3.4;
          if (d > r + 1.2) walk(a, run, pk.pen, p.pos.x + Math.sin(a.n.seed * 9) * r, p.pos.z + Math.cos(a.n.seed * 9) * r, 3.4);
          else if (a.onGround && Math.random() < dt * 0.7) hop(a, 5.5);
        } else if (pk.ask(a, dt)) a.enter('close');
        else circle(a, run, 3.9, d > 6 ? 4.6 : 2.6);
        break;
      case 'close':
        if (!near(a, run) || a.t > 2.6) { pk.free(a, 0.8); a.enter('idle'); break; }
        walk(a, run, pk.pen, p.pos.x, p.pos.z, 4.9, 1);
        if (d < 3 && a.onGround) { a.enter('wind'); pk.warn(a, IMP_WIND, 5); }
        break;
      case 'wind':
        if (a.t > IMP_WIND - 0.14) a.face = a.yaw; // the last moment it has made up its mind: step aside
        a.heat = Math.max(a.heat, clamp01(a.t / IMP_WIND));
        if (a.t >= IMP_WIND) {
          const [x, z] = fwd(a);
          a.vel.x = x * 8.5; a.vel.z = z * 8.5; hop(a, 4.8);
          a.n.hit = 0; a.enter('leap');
          run.sfx('swish', { x: a.pos.x, y: a.my, z: a.pos.z, pitch: 7 });
        }
        break;
      case 'leap': {
        const [x, z] = fwd(a);
        a.face = a.yaw;
        if (!a.onGround) { a.go.x = x * 8; a.go.z = z * 8; }
        if (!a.n.hit && touches(a, run, 0.42)) { a.n.hit = 1; pk.strike(3, a.pos.x, a.pos.z, 5); a.vel.x *= -0.3; a.vel.z *= -0.3; }
        if (a.onGround && a.t > 0.12) { a.enter('dazed'); particles.dust(a.pos.x, a.soles, a.pos.z, 0.5); }
        break;
      }
      case 'dazed':
        a.face = a.yaw;
        if (a.t > 0.65) { pk.free(a, 0.9 + Math.random()); a.enter('idle'); }
        break;
    }
  },
  hurt(a, run) { if (a.state !== 'idle') { pack(run).free(a, 0.7); a.enter('idle'); } a.rest = Math.max(a.rest, 0.35); },
  pose(a, dt) {
    const j = a.joints, k = share(16, dt), w = a.walked * 7, go = a.onGround ? Math.min(1, Math.hypot(a.vel.x, a.vel.z) / 3) : 0, s = Math.sin(w) * go;
    if (thrown(a)) {
      const t = a.age * 13; // over and over, limbs out
      to(j.body, 1, t % 6.283, 0, 0.3); lift(j.body, k, 2);
      for (const [S, x] of SD) { to(j[`leg${S}`], k, Math.sin(t + x) * 0.9); to(j[`arm${S}`], k, -1.6, 0, x * 1.4); }
      to(j.tile, k, 0.7); squash(j, k, 1);
      return;
    }
    if (Math.abs(j.body.rotation.x) > 2) j.body.rotation.x = 0;
    switch (a.state) {
      case 'wind': {
        const e = clamp01(a.t / 0.2), sh = Math.sin(a.t * 60) * 0.05 * e; // down on its haunches, tile up, shaking
        squash(j, k, 0.68); to(j.body, k, 0.35, 0, sh); lift(j.body, k, -0.6, 0, 1);
        to(j.tile, k, -0.85 + sh * 2); to(j.armL, k, 0.9, 0, -0.5); to(j.armR, k, 0.9, 0, 0.5); to(j.legL, k, 0.4); to(j.legR, k, 0.4);
        break;
      }
      case 'leap':
        squash(j, k, 1.25); to(j.body, share(30, dt), -1.05); lift(j.body, k, 1); to(j.tile, k, -0.35);
        to(j.armL, k, 1.2, 0, -0.4); to(j.armR, k, 1.2, 0, 0.4); to(j.legL, k, 1); to(j.legR, k, 0.7);
        break;
      case 'dazed': // sits, tile askew
        squash(j, k, 0.9); to(j.body, k, 0.12, 0, Math.sin(a.t * 9) * 0.16); lift(j.body, k, -1.4); to(j.tile, k, 0.15, 0.4, 0.25);
        to(j.armL, k, -0.4, 0, -0.7); to(j.armR, k, -0.4, 0, 0.7); to(j.legL, k, -1.3); to(j.legR, k, -1.3);
        break;
      default: {
        const b = Math.sin(a.age * 3 + a.n.seed) * 0.04;
        squash(j, k, 1 + b - a.flash * 0.25); to(j.body, k, -0.16 * go + a.flash * 0.6, 0, s * 0.18); lift(j.body, k, Math.abs(Math.cos(w)) * go * 1.1);
        to(j.tile, k, b * 1.5 - (a.onGround ? 0 : 0.5), 0, -s * 0.12); to(j.legL, k, s * 1.1); to(j.legR, k, -s * 1.1);
        const up = a.onGround ? 0 : -2.4;
        to(j.armL, k, up || -s * 0.9, 0, -0.15); to(j.armR, k, up || s * 0.9, 0, 0.15);
      }
    }
  },
};
const SD = [['L', -1], ['R', 1]] as const;

// --- the eave guard: its shield turns every blow from the front --------------------------------

const GUARD_WIND = 0.65;
/** nothing between it and a blow: just struck, staggered, or hit from above */
const open = (a: Actor): boolean => a.stun > 0 || a.n.open > 0 || a.state === 'open' || a.state === 'bash';
export const guard: Kind = {
  id: 'guard', hp: 22, box: { w: 0.95, h: 2 }, weight: 0.45, speed: 3, turn: 1.9, model: guardModel, burst: 0x8a3a2c,
  start(a) { first(a); a.awake = true; a.n.open = 0; a.n.clang = 0; },
  think(a, run, dt) {
    const pk = pack(run), p = run.player, d = dist(a, run);
    a.n.open = Math.max(0, a.n.open - dt); a.n.clang = Math.max(0, a.n.clang - dt * 4);
    a.face = toward(a, p.pos.x, p.pos.z);
    switch (a.state) {
      case 'idle':
        if (!near(a, run)) { if (d > 4) walk(a, run, pk.pen, p.pos.x + Math.sin(a.n.seed) * 2.5, p.pos.z + Math.cos(a.n.seed) * 2.5, 2.4); }
        else if (d < 4.5 && pk.ask(a, dt)) a.enter('close');
        else if (d > 3.4) walk(a, run, pk.pen, p.pos.x, p.pos.z, 2.6, 3.2);
        else circle(a, run, 3, 1.3);
        break;
      case 'close':
        if (!near(a, run) || a.t > 2.5) { pk.free(a, 0.8); a.enter('idle'); break; }
        walk(a, run, pk.pen, p.pos.x, p.pos.z, 3.1, 1.6);
        if (d < 2.5) { a.enter('wind'); pk.warn(a, GUARD_WIND, -3); }
        break;
      case 'wind':
        if (a.t > GUARD_WIND - 0.15) a.face = a.yaw;
        a.heat = Math.max(a.heat, clamp01(a.t / GUARD_WIND) * 0.8);
        if (a.t >= GUARD_WIND) { a.n.hit = 0; a.enter('bash'); run.sfx('sweep', { x: a.pos.x, y: a.my, z: a.pos.z, pitch: -4 }); }
        break;
      case 'bash': {
        const [x, z] = fwd(a);
        a.face = a.yaw;
        if (room(a, run, pk.pen, x, z, 1.4) > 0.5) { a.vel.x = x * 6.5; a.vel.z = z * 6.5; }
        const p2 = p.pos, dx = p2.x - a.pos.x, dz = p2.z - a.pos.z;
        if (!a.n.hit && touches(a, run, 0.75) && (dx * x + dz * z) / (Math.hypot(dx, dz) || 1) > 0.35) { a.n.hit = 1; pk.strike(4, a.pos.x, a.pos.z, 9); run.shake(0.15, 0.08); }
        if (a.t > 0.24) a.enter('open');
        break;
      }
      case 'open': // the shield is out to one side: now
        a.face = a.yaw;
        if (a.t > 1.15) { pk.free(a, 1.5 + Math.random()); a.enter('idle'); }
        break;
    }
  },
  guard(a, dmg, h) {
    if (h.from === 'slam' || h.from === 'world') { a.n.open = 1.3; return dmg; }
    if (open(a)) return dmg;
    const dx = h.x - a.pos.x, dz = h.z - a.pos.z, [x, z] = fwd(a);
    if ((dx * x + dz * z) / (Math.hypot(dx, dz) || 1) < 0.15) return dmg;
    a.n.clang = 1;
    return 0;
  },
  hurt(a, run) {
    if (a.stun > 0.3 && a.state !== 'idle') { pack(run).free(a, 0.9); a.enter('idle'); }
  },
  pose(a, dt) {
    const j = a.joints, k = share(13, dt), w = a.walked * 3.1, go = a.onGround ? Math.min(1, Math.hypot(a.vel.x, a.vel.z) / 2) : 0, s = Math.sin(w) * go;
    to(j.legL, k, s * 0.6); to(j.legR, k, -s * 0.6);
    lift(j.body, k, Math.abs(Math.cos(w)) * go * 0.7 - (a.state === 'wind' ? 1.2 : 0));
    if (a.stun > 0.05 || a.n.open > 0) { // off balance, shield flung wide
      const t = a.age * 11;
      to(j.body, k, 0.45, 0, Math.sin(t) * 0.12); to(j.head, k, 0.3, 0, Math.sin(t) * 0.2);
      to(j.shield, k, -0.5, 1.3, -0.5); lift(j.shield, k, 2, -13, 6); to(j.armL, k, -0.6, 0, -1.3); to(j.armR, k, -0.5, 0, 1.2);
      return;
    }
    switch (a.state) {
      case 'wind': {
        const sh = Math.sin(a.t * 55) * 0.03;
        to(j.body, k, 0.22, -0.45, sh); to(j.head, k, -0.1, 0.4); to(j.shield, k, 0.1, -0.3, sh); lift(j.shield, k, 0.5, 3, 5.4); to(j.armL, k, -0.8, 0.5); to(j.armR, k, 0.8);
        break;
      }
      case 'bash': { const q = share(32, dt); to(j.body, q, -0.4, 0.35); to(j.head, q, 0.2, -0.2); to(j.shield, q, 0.1, 0); lift(j.shield, q, 1, 0, -6); to(j.armL, q, -1.5, 0.3); to(j.armR, q, 0.6); break; }
      case 'open': // leaning on it, out of breath
        to(j.body, k, -0.35, 0.5, 0); to(j.head, k, 0.35 + Math.sin(a.t * 7) * 0.08, -0.3); to(j.shield, k, -0.5, 1.1, 0.2); lift(j.shield, k, -5, -9, 5); to(j.armL, k, -0.7, 0, -0.6); to(j.armR, k, 0.1, 0, 0.3);
        break;
      default: {
        const b = Math.sin(a.age * 2.2 + a.n.seed) * 0.03, c = a.n.clang;
        to(j.body, k, b + c * 0.16 + a.flash * 0.4, 0, s * 0.04); to(j.head, k, -b * 2, 0); to(j.shield, share(24, dt), b + c * 0.25, 0, c * Math.sin(a.age * 50) * 0.08); lift(j.shield, share(24, dt), Math.sin(w * 2) * go * 0.4, 0, c * 2.6);
        to(j.armL, k, -0.95, 0.45); to(j.armR, k, s * 0.5 + 0.1);
      }
    }
  },
};

// --- the lantern bearer: throws across the gap ----------------------------------------------------

const AIM = 0.75, LOCK = 0.4, FLY = 1.15;
export const bearer: Kind = {
  id: 'bearer', hp: 12, box: { w: 0.75, h: 1.95 }, weight: 0.12, speed: 3, model: bearerModel, burst: 0xffb545,
  start(a) { first(a); a.awake = true; a.n.lit = 1; a.rest += 0.6; },
  think(a, run, dt) {
    const pk = pack(run), p = run.player, d = dist(a, run), same = near(a, run);
    a.face = toward(a, p.pos.x, p.pos.z);
    a.n.lit = Math.min(1, a.n.lit + dt * 0.7);
    if (a.state === 'aim') {
      a.heat = Math.max(a.heat, clamp01(a.t / AIM));
      const mk = marks.get(a);
      if (mk && a.t < LOCK) { pk.ground(V); mk.move(V.x, V.y, V.z); mk.up = p.up; } // follows for a moment, then stays put
      if (a.t >= AIM) {
        const [x, z] = fwd(a);
        if (mk) pk.toss(a, a.pos.x + x * 1.2, a.soles + 1.9 * a.up, a.pos.z + z * 1.2, mk, FLY, 3, false); pk.quiet = 1.6;
        marks.delete(a);
        a.n.lit = 0; a.enter('thrown');
      }
      return;
    }
    if (a.state === 'thrown') { if (a.t > 0.5) { pk.free(a, 2.2 + Math.random() * 1.4); a.enter('idle'); } return; }
    // on the player's own street it backs away, but slower than you walk
    if (same && d < 5) { const l = d || 1; walk(a, run, pk.pen, a.pos.x + (a.pos.x - p.pos.x) / l * 3, a.pos.z + (a.pos.z - p.pos.z) / l * 3, 2.7); }
    else if (d > (same ? 10 : 8)) walk(a, run, pk.pen, p.pos.x, p.pos.z, 3);
    else if (!same && d < 3.5) walk(a, run, pk.pen, p.pos.x + Math.sin(a.n.seed) * 6, p.pos.z + Math.cos(a.n.seed) * 6, 2);
    else circle(a, run, same ? 7.5 : 6, 1.2);
    if (a.n.lit >= 1 && pk.quiet <= 0 && d < 16 && a.onGround && pk.ask(a, dt)) {
      pk.ground(V);
      const mk = pk.mark(V.x, V.y, V.z, p.up, 2.1, AIM + FLY);
      if (!mk) { pk.free(a, 0.6); return; }
      marks.set(a, mk); a.enter('aim'); pk.warn(a, AIM + FLY, 9, 'lamp'); pk.quiet = 1.2;
    }
  },
  hurt(a, run) { drop(a, run); if (a.state !== 'idle') { pack(run).free(a, 1.6); a.enter('idle'); } },
  beaten(a, run) { drop(a, run); },
  pose(a, dt) {
    const j = a.joints, k = share(12, dt), go = Math.min(1, Math.hypot(a.vel.x, a.vel.z) / 2.5), sway = Math.sin(a.age * 2.1 + a.n.seed), l = a.n.lit;
    // it glides; the hem and the lantern lag behind
    j.lamp.scale.setScalar(Math.max(0.01, easeOut(l)));
    if (thrown(a)) { const t = a.age * 9; to(j.body, k, Math.sin(t) * 0.9, 0, Math.cos(t) * 0.7); to(j.head, k, 0.5); to(j.armL, k, -2.2, 0, -1); to(j.armR, k, -2, 0, 1); to(j.pole, k, 0.8); return; }
    lift(j.body, k, Math.sin(a.age * 4 + a.n.seed) * 0.35 + go * 0.5);
    if (a.state === 'aim') {
      const c = clamp01(a.t / 0.3), sh = Math.sin(a.t * 50) * 0.03 * c; // the pole swings far back and trembles
      to(j.body, k, 0.3, -0.4, sh); to(j.head, k, -0.5, 0.3); to(j.armR, k, -2.2, 0.2, 0.3 + sh); to(j.armL, k, -1.7, -0.3); to(j.pole, k, 1.5 + sh * 2); to(j.lamp, k, -0.4);
    } else if (a.state === 'thrown') { const q = share(30, dt); to(j.body, q, -0.55, 0.3); to(j.head, q, 0.1); to(j.armR, q, -0.6, 0.2); to(j.armL, q, 0.5); to(j.pole, q, -0.9); }
    else { to(j.body, k, -0.2 * go + a.flash * 0.6, 0, sway * 0.05); to(j.head, k, sway * 0.05, sway * 0.2); to(j.armR, k, -0.5 + sway * 0.04, 0, 0.1); to(j.armL, k, 0.1 + sway * 0.08, 0, -0.12); to(j.pole, k, 0.35 + sway * 0.05); to(j.lamp, share(5, dt), 0.2 + go * 0.4 - sway * 0.12, 0, sway * 0.15); }
  },
};
function drop(a: Actor, run: Run): void { run.blows.off('blow', a); const mk = marks.get(a); if (mk) { run.blows.off('lamp', a); run.blows.off('slab', a); pack(run).unmark(mk); marks.delete(a); } }

// --- the walking house: closes the last fight ---------------------------------------------------------

/** seconds of warning before each of its blows */
const POUND = 1.1, CHARGE = 0.85, HURL = 1.05;
/** this many slams bring it to its knees */
const CRACKS = 3;
export const house: Kind = {
  id: 'house', hp: 190, box: { w: 2.1, h: 3 }, weight: 1, speed: 2.6, turn: 1.7, model: houseModel, burst: 0x4a5568,
  start(a) { first(a); a.awake = true; a.rest = 1.4; a.n.crack = 0; a.n.called = 0; a.n.open = 0; },
  think(a, run) {
    const pk = pack(run), p = run.player, d = dist(a, run), same = near(a, run), angry = a.hp < a.maxHp / 2;
    const [fx, fz] = fwd(a);
    const over = (rest: number): void => { pk.free(a, rest * (angry ? 0.65 : 1)); a.enter('idle'); };
    a.face = toward(a, p.pos.x, p.pos.z);
    if (a.n.crack >= CRACKS && a.state !== 'kneel') { a.n.crack = 0; drop(a, run); a.n.tok = 0; a.enter('kneel'); if (!a.n.told) { a.n.told = 1; run.ui.say(run.mode === 'deep' ? m('It\'s on its knees! Hit it now') : m('It\'s on its knees! Press {key} next to it', { key: RiftUI.press(m('the arrows button')) }), 2.6); } run.shake(0.4, 0.2); tilesOff(a, 30); run.sfx('slam', { x: a.pos.x, y: a.my, z: a.pos.z, pitch: -5 }); }
    switch (a.state) {
      case 'idle':
        if (angry && !a.n.called) { a.n.called = 1; a.enter('call'); pk.warn(a, 1.3, -7); break; }
        if (a.rest <= 0 && !p.dead && run.flip.since > 0.5 && pk.busy() < 2) {
          if (!same) { // you are on the other street: a piece of its own roof
            pk.ground(V);
            const mk = pk.mark(V.x, V.y, V.z, p.up, 2.7, HURL + 1.2);
            if (mk) { marks.set(a, mk); a.n.tok = 1; a.enter('hurl'); pk.warn(a, HURL + 1.2, -5, 'slab'); } else a.rest = 0.5;
          } else if (d < 4.4) { a.n.tok = 1; a.enter('pound'); pk.warn(a, POUND, -7); } else if (d > 5.5 && Math.abs(turned(a, p.pos.x, p.pos.z)) < 0.4 && room(a, run, pk.pen, fx, fz, 5) >= 5) { a.n.tok = 1; a.enter('scrape'); pk.warn(a, CHARGE, -9); }
        }
        if (d > 3) walk(a, run, pk.pen, p.pos.x, p.pos.z, angry ? 3.1 : 2.5, 2.6);
        break;
      case 'pound': {
        if (a.t > POUND - 0.4) a.face = a.yaw;
        a.heat = Math.max(a.heat, clamp01(a.t / POUND) * 0.55);
        let mk = marks.get(a);
        if (!mk && a.t > 0.15) { mk = pk.mark(0, a.soles, 0, a.up, 2.8, POUND - 0.15, true) ?? undefined; if (mk) marks.set(a, mk); }
        mk?.move(a.pos.x + fx * 2.1, a.soles, a.pos.z + fz * 2.1);
        if (a.t >= POUND) {
          const x = a.pos.x + fx * 2.1, z = a.pos.z + fz * 2.1;
          drop(a, run); a.enter('down');
          if (pk.caught(x, a.soles, z, a.up, 2.9, 1.3)) pk.strike(5, a.pos.x, a.pos.z, 9);
          pk.wave(x, a.soles, z, a.up, 10, 3, a);
          run.sfx('slam', { x, y: a.soles, z, pitch: -4 }); run.shake(0.35, 0.22); run.level.manner.quake(x, a.soles, z, a.up, 3.3); dust(x, a.soles, z, a.up, 24, 6);
        }
        break;
      }
      case 'down': a.face = a.yaw; if (a.t > 1.2) over(0.9); break; // fists stuck in the street
      case 'scrape':
        if (a.t > CHARGE - 0.25) a.face = a.yaw;
        a.heat = Math.max(a.heat, clamp01(a.t / CHARGE) * 0.55);
        if (particles.room(0.6) && a.onGround) particles.dust(a.pos.x - fx, a.soles, a.pos.z - fz, 0.7, 0.2, -fx * 2, -fz * 2);
        if (a.t >= CHARGE) { a.n.hit = 0; a.enter('charge'); }
        break;
      case 'charge': {
        a.face = a.yaw;
        const free = room(a, run, pk.pen, fx, fz, 1.6);
        a.go.x = fx * 9.5; a.go.z = fz * 9.5;
        if (!a.n.hit && touches(a, run, 0.5)) { a.n.hit = 1; pk.strike(4, a.pos.x - fx * 2, a.pos.z - fz * 2, 12); }
        if (free < 1.2 || a.n.wall > 0) { a.go.x = a.go.z = 0; a.vel.x = a.vel.z = 0; a.n.tok = 0; a.enter('dizzy'); run.shake(0.4, 0.2); tilesOff(a, 14); run.sfx('slam', { x: a.pos.x, y: a.my, z: a.pos.z }); } else if (a.t > 1.15) a.enter('stop');
        break;
      }
      case 'stop': a.face = a.yaw; if (a.t > 0.8) over(0.7); break;
      case 'dizzy': a.face = a.yaw; if (a.t > 2) over(0.5); break;
      case 'hurl': {
        a.heat = Math.max(a.heat, clamp01(a.t / HURL) * 0.55);
        const mk = marks.get(a);
        if (mk && a.t < HURL - 0.45) { pk.ground(V); mk.move(V.x, V.y, V.z); mk.up = p.up; }
        if (a.t >= HURL) {
          if (mk) pk.toss(a, a.pos.x + fx, a.soles + 4 * a.up, a.pos.z + fz, mk, 1.2, 4, true);
          marks.delete(a); a.enter('stop');
        }
        break;
      }
      case 'call': // the door opens, and out they come
        a.heat = Math.max(a.heat, 0.5 * Math.sin(clamp01(a.t / 1.3) * Math.PI));
        if (a.t > 1.3) { pk.calls++; over(0.6); }
        break;
      case 'kneel': a.face = a.yaw; if (a.t > 3) over(0.8); break;
    }
  },
  guard(a, dmg, h) {
    if (h.from === 'slam' || h.from === 'world') a.n.crack++;
    return a.state === 'kneel' ? dmg * 1.5 : a.state === 'dizzy' ? dmg * 1.25 : dmg;
  },
  beaten(a, run) {
    drop(a, run); tilesOff(a, 60); run.level.manner.quake(a.pos.x, a.soles, a.pos.z, a.up, 2.8); dust(a.pos.x, a.soles, a.pos.z, a.up, 30, 5); run.shake(0.6, 0.3);
    run.sfx('slam', { x: a.pos.x, y: a.my, z: a.pos.z, pitch: -7 });
  },
  pose(a, dt) {
    const j = a.joints, k = share(9, dt), w = a.walked * 1.7, go = Math.min(1, Math.hypot(a.vel.x, a.vel.z) / 2), s = Math.sin(w) * go, st = a.state;
    to(j.legL, k, s * 0.5); to(j.legR, k, -s * 0.5);
    const b = Math.sin(a.age * 1.8) * 0.02;
    // the roof rattles after everything else
    // (and it sits the more askew the more often it was struck from above)
    to(j.roof, share(7, dt), b + 0.1 * (a.n.crack ?? 0) + a.flash * 0.12 * Math.sin(a.age * 60), 0, -s * 0.07 + (st === 'dizzy' ? Math.sin(a.t * 6) * 0.13 : 0) + 0.12 * (a.n.crack ?? 0));
    let jaw = 0.05, sink = Math.abs(Math.cos(w)) * go * 1.2;
    if (st === 'pound') { const e = clamp01(a.t / 0.45); to(j.body, k, 0.2 * e, 0, Math.sin(a.t * 45) * 0.012); arms(j, k, -2.9 * e, -0.35 * e, 0.12); jaw = 0.9; } else if (st === 'down') { const q = share(28, dt); to(j.body, q, -0.42); arms(j, q, -0.75, -0.1, 0.05); sink = -2; jaw = 0.3; } else if (st === 'scrape') { to(j.body, k, -0.35, 0, Math.sin(a.t * 40) * 0.015); arms(j, k, 0.7, -0.7, 0.35); to(j.legR, k, Math.sin(a.t * 14) * 0.6); jaw = 0.7; } else if (st === 'charge') { to(j.body, k, -0.4); arms(j, k, 0.9, -0.9, 0.3); jaw = 1.1; } else if (st === 'dizzy') { to(j.body, k, 0.15, 0, Math.sin(a.t * 6) * 0.1); arms(j, k, 0.1, -0.1, 0.25 + Math.sin(a.t * 6) * 0.1); jaw = 0.6; } else if (st === 'hurl') { const e = clamp01(a.t / 0.5); to(j.body, k, 0.25 * e); to(j.armR, k, -3.2 * e, 0, 0.1); to(j.foreR, k, -0.2); to(j.armL, k, -0.5); jaw = 0.8; } else if (st === 'stop') { const q = share(20, dt); to(j.body, q, -0.25); arms(j, q, -0.6, -0.4, 0.15); jaw = 0.3; } else if (st === 'call') { to(j.body, k, 0.18); arms(j, k, -0.3, -0.4, 0.9); jaw = 1.5; } else if (st === 'kneel') { to(j.body, k, -0.3, 0, Math.sin(a.t * 3) * 0.04); arms(j, k, -0.5, -0.15, 0.3); sink = -7; to(j.legL, k, -1.2); to(j.legR, k, 0.9); jaw = 0.7; } else { to(j.body, k, b, 0, s * 0.06); to(j.armL, k, -s * 0.45, 0, -0.08); to(j.armR, k, s * 0.45, 0, 0.08); to(j.foreL, k, -0.15); to(j.foreR, k, -0.15); }
    lift(j.body, k, sink);
    to(j.jaw, share(14, dt), -jaw);
  },
};
function arms(j: Joints, k: number, up: number, fore: number, out: number): void { to(j.armL, k, up, 0, -out); to(j.armR, k, up, 0, out); to(j.foreL, k, fore); to(j.foreR, k, fore); }
const turned = (a: Actor, x: number, z: number): number => { const d = toward(a, x, z) - a.yaw; return Math.atan2(Math.sin(d), Math.cos(d)); };
export function dust(x: number, y: number, z: number, up: number, n: number, v: number): void {
  for (let i = 0, c = particles.amount(n); i < c; i++) {
    const u = i / c * 6.28;
    particles.add({ kind: P.PUFF, x: x + Math.cos(u), y: y + 0.2 * up, z: z + Math.sin(u), vx: Math.cos(u) * v, vy: 0.6 * up, vz: Math.sin(u) * v, life: 0.7, size: 0.4, grow: 1.2, r: 0.55, g: 0.48, b: 0.4, a: 0.5, drag: 3, inT: 0.01, outT: 0.5 });
  }
}
/** Roof tiles flying off it. */
function tilesOff(a: Actor, n: number): void {
  for (let i = 0, c = particles.amount(n); i < c; i++) {
    const u = Math.random() * 6.28, v = 2 + Math.random() * 4;
    particles.add({ kind: P.PIXEL, x: a.pos.x + Math.cos(u), y: a.soles + 2.8 * a.up, z: a.pos.z + Math.sin(u), vx: Math.cos(u) * v, vy: (3 + Math.random() * 4) * a.up, vz: Math.sin(u) * v,
      life: 0.7 + Math.random() * 0.6, size: 0.24, grow: 0.12, r: 0.07, g: 0.09, b: 0.14, grav: 16 * a.up, drag: 0.5, lit: LIT.WORLD, outT: 0.2 });
  }
}

export const KINDS = { imp, guard, bearer, house, doors } as const;
export type FoeId = keyof typeof KINDS;
