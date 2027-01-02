// What the wind-up toys do. Each has a key in its back: at full size you sweep
// them aside from the front; at a bean's size your blade is a pin, but in the
// back, at the key, it does double. Every blow is announced for half a second
// or more, and band.ts sees to it that no more than two are at it at once.

import { clamp01, share, turnTo } from '../../engine/ease';
import { LIT, P, particles } from '../../engine/gfx/Particles';
import type { Joints } from '../../engine/mobs/rig';
import { WARN_SECS } from '../audio';
import { hop, toward, walk } from '../city/foeWalk';
import { lift, to } from '../city/foes';
import type { Sign } from '../city/signs';
import type { Actor, Hit, Kind } from '../run/Actors';
import type { Run } from '../run/Run';
import { m, type Msg } from '../../i18n';
import type { Band } from './band';
import { beetleModel, majorModel, soldierModel, topModel } from './foeModels';
import { WINDS, type Tricks } from './tricks';

const bands = new WeakMap<Run, Band>();
export const setBand = (run: Run, b: Band): void => { bands.set(run, b); };
export const band = (run: Run): Band => bands.get(run)!;
const signs = new WeakMap<Actor, Sign>();
const drop = (a: Actor): void => { const s = signs.get(a); if (s) s.on = false; signs.delete(a); };

export const dist = (a: Actor, run: Run): number => Math.hypot(run.player.pos.x - a.pos.x, run.player.pos.z - a.pos.z);
const fwd = (a: Actor): [number, number] => [-Math.sin(a.yaw), -Math.cos(a.yaw)];
/** on the same floor */
const level = (a: Actor, run: Run): boolean => Math.abs(run.player.pos.y - a.pos.y) < 2.6;
const touches = (a: Actor, run: Run, r: number): boolean => { const p = run.player; return dist(a, run) < r + (a.kind.box.w + p.box.w) / 2 && p.pos.y < a.pos.y + a.kind.box.h + 0.1 && p.pos.y + p.box.h > a.pos.y - 0.1; };
const first = (a: Actor): void => { a.n.side = Math.random() < 0.5 ? -1 : 1; a.n.seed = Math.random() * 6.28; a.n.tok = 0; a.n.key = 0; a.rest = 0.4 + Math.random() * 0.9; a.awake = true; };
/** the z range foeWalk asks for (x is kept by the band) */
const PEN = { z0: 0, z1: 0 };
const go = (a: Actor, run: Run, x: number, z: number, v: number, near = 0.35): boolean => { const b = band(run).pen; PEN.z0 = b.z0; PEN.z1 = b.z1; const m = a.kind.box.w / 2 + 0.4; return walk(a, run, PEN, Math.max(b.x0 + m, Math.min(b.x1 - m, x)), Math.max(b.z0 + m, Math.min(b.z1 - m, z)), v, near); };
/** round the player at a distance; seen from the side: back and forth */
function circle(a: Actor, run: Run, r: number, v: number): void {
  const p = run.player.pos;
  if (run.view.shot?.kind === 'side') { const s = a.pos.x > p.x ? 1 : -1; go(a, run, p.x + s * (r + 1.2 + Math.sin(a.age * 1.1 + a.n.seed) * 1.6), a.pos.z, v); return; }
  const u = Math.atan2(a.pos.x - p.x, a.pos.z - p.z) + (a.n.side ?? 1) * 0.4, w = r + Math.sin(a.age * 0.9 + a.n.seed) * 0.7;
  go(a, run, p.x + Math.sin(u) * w, p.z + Math.cos(u) * w, v);
  if (a.n.wall > 0) a.n.side = -(a.n.side ?? 1);
}
const OPEN = new Set(['back', 'wobble', 'dizzy', 'down', 'rest']);
/** What a blow does, by who strikes from where: small in front a scratch, small behind double. */
function byKey(a: Actor, run: Run | null, dmg: number, h: Hit): number {
  if (!run || h.from !== 'swing') return dmg;
  if (!tiny()) {
    // tin turned toward you: a blow only dents it. In the air, on its back or off its balance it has nothing to hold up
    if (h.breaks || a.n.air > 0 || OPEN.has(a.state)) return dmg * (a.onGround ? 1 : 1.6);
    if (a.kind.weight < 0.9) run.sfx('block', { x: a.pos.x, y: a.my, z: a.pos.z, pitch: 7, vol: 0.45 });
    return dmg * 0.42;
  }
  const [x, z] = fwd(a), dx = h.x - a.pos.x, dz = h.z - a.pos.z, back = (dx * x + dz * z) / (Math.hypot(dx, dz) || 1) < 0.1;
  if (back && WINDS.has(a.kind.id) && tricks && !run.party?.quietly) { tricks.pull(a); return Math.max(1, dmg * 0.4); }
  if (back) { a.n.key = 1; a.stun = Math.max(a.stun, 0.25 * (1 - a.kind.weight)); run.sfx('cog', { x: a.pos.x, y: a.my, z: a.pos.z, pitch: 6, vol: 0.7 }); }
  return dmg * (back ? 3 : 0.45);
}
let tricks: Tricks | null = null;
export const setTricks = (t: Tricks | null): void => { tricks = t; };
let current: Run | null = null;
/** Does the blow come from somebody small? (a friend's, passed on, or yours) */
export const tiny = (): boolean => { const q = current?.party; return (q?.quietly ? q.striker : current?.player.size ?? 1) < 1; };
export const setRun = (r: Run | null): void => { current = r; };

/** Springs and wheels flying out. */
export function cogs(x: number, y: number, z: number, n: number, v = 4): void {
  for (let i = 0, c = particles.amount(n); i < c; i++) {
    const u = Math.random() * 6.28, s = v * (0.5 + Math.random());
    particles.add({ kind: P.PIXEL, x, y, z, vx: Math.cos(u) * s, vy: 2 + Math.random() * v, vz: Math.sin(u) * s, life: 0.6 + Math.random() * 0.6, size: 0.14, grow: 0.05, r: 0.75, g: 0.5, b: 0.14, grav: 16, drag: 0.6, lit: LIT.SELF, outT: 0.2 });
  }
}
/** the key turns: slowly, or fast while it winds up to a blow */
function turn(a: Actor, j: Joints, dt: number, v: number, y = false): void { a.n.key = Math.max(0, a.n.key - dt * 3); a.n.wind = ((a.n.wind ?? 0) + dt * (v + a.n.key * 30)) % 6.283; if (j.key) { if (y) j.key.rotation.y = a.n.wind; else j.key.rotation.z = a.n.wind; } }
const down = (a: Actor): boolean => a.stun > 0 && !a.onGround;

// --- the tin beetle: a run straight at you; a wall, or a sweep, puts it on its back ---------------------

/** what helps against whom: said to whoever keeps being caught */
const HELP: Record<string, Msg> = { beetle: m('The beetle: shrink and jump on its back'), soldier: m('The soldier: shrink, and it swings over your head'), top: m('The top: shrink, then grow right under it'), major: m('The drum major: shrink, run between his feet, and grow') };
const REV = 0.6;
export const beetle: Kind = {
  id: 'beetle', hp: 22, box: { w: 0.85, h: 0.75 }, weight: 0.1, speed: 4, model: beetleModel, burst: 0xb8432f,
  start: first,
  think(a, run, dt) {
    const b = band(run), p = run.player, d = dist(a, run);
    a.face = toward(a, p.pos.x, p.pos.z);
    switch (a.state) {
      case 'idle':
        if (level(a, run) && d < 9 && b.ask(a, dt)) { a.enter('wind'); b.warn(a, 4, REV, HELP.beetle); } else circle(a, run, 4.6, d > 7 ? 4.2 : 2.6);
        break;
      case 'wind': {
        const [x, z] = fwd(a);
        if (a.t > REV - 0.16) a.face = a.yaw;
        a.heat = Math.max(a.heat, clamp01(a.t / REV));
        a.go.x = -x * 1.1; a.go.z = -z * 1.1;
        if (a.t >= REV) { a.n.hit = 0; a.enter('dash'); run.sfx('swish', { x: a.pos.x, y: a.my, z: a.pos.z, pitch: 5 }); }
        break;
      }
      case 'dash': {
        const [x, z] = fwd(a);
        a.face = a.yaw; a.go.x = x * 10.5; a.go.z = z * 10.5;
        if (!a.n.hit && touches(a, run, 0.28)) { a.n.hit = 1; run.strike(4, a.pos.x, a.pos.z, 6, undefined, 'beetle'); }
        if (a.n.wall > 0 && a.t > 0.1) { a.vel.x = -x * 3; a.vel.z = -z * 3; hop(a, 5); a.enter('back'); b.free(a, 0.6); run.sfx('block', { x: a.pos.x, y: a.my, z: a.pos.z, pitch: 4 }); } else if (a.t > 0.85) a.enter('rest');
        break;
      }
      case 'rest': a.face = a.yaw; if (a.t > 0.5) { b.free(a, 0.5 + Math.random() * 0.7); a.enter('idle'); } break;
      case 'back': a.face = a.yaw; if (a.t > 1.7) { hop(a, 4); a.enter('idle'); a.rest = Math.max(a.rest, 0.7); } break;
    }
  },
  guard: (a, dmg, h) => byKey(a, current, dmg, h) * (a.state === 'back' ? 1.4 : 1),
  hurt(a, run) { if (a.stun > 0.3) { band(run).free(a, 0.8); a.enter('back'); } else if (a.state === 'wind' || a.state === 'dash') { band(run).free(a, 0.6); a.enter('idle'); } a.rest = Math.max(a.rest, 0.4); },
  beaten(a) { cogs(a.pos.x, a.my, a.pos.z, 8, 3); },
  pose(a, dt) {
    const j = a.joints, k = share(16, dt), w = a.walked * 9, st = a.state, over = st === 'back';
    to(j.body, share(14, dt), over ? 0 : st === 'wind' ? 0.12 : st === 'dash' ? -0.12 : 0, 0, over ? 2.95 + Math.sin(a.t * 9) * 0.18 : down(a) ? a.age * 14 % 6.28 : 0);
    lift(j.body, k, over ? 5 : Math.abs(Math.sin(w)) * 0.6 + (st === 'wind' ? Math.sin(a.t * 70) * 0.3 : 0));
    for (let i = 0; i < 3; i++) for (const s of [-1, 1]) to(j[`leg${i}${s < 0 ? 'L' : 'R'}`], k, 0, Math.sin((over ? a.t * 16 : w) + i * 2.1 + s) * 0.6, over ? s * 2.6 : 0);
    to(j.head, k, st === 'wind' ? -0.3 : 0);
    turn(a, j, dt, st === 'wind' ? 26 : st === 'dash' ? -30 : 3, true);
  },
};

// --- the soldier: a march, and a lunge with a pin ---------------------------------------------------------

const AIM = 0.65;
export const soldier: Kind = {
  id: 'soldier', hp: 30, box: { w: 0.7, h: 1.85 }, weight: 0.25, speed: 2.7, turn: 4, model: soldierModel, made: 'metal', burst: 0x35608c,
  start: first,
  think(a, run, dt) {
    const b = band(run), p = run.player, d = dist(a, run);
    a.face = toward(a, p.pos.x, p.pos.z);
    switch (a.state) {
      case 'idle': if (level(a, run) && d < 6 && b.ask(a, dt)) a.enter('close'); else circle(a, run, 4, d > 6 ? 3.1 : 1.7); break;
      case 'close':
        if (a.t > 2.6 || !level(a, run)) { b.free(a, 0.8); a.enter('idle'); break; }
        go(a, run, p.pos.x, p.pos.z, 3.2, 1.7);
        if (d < 3.1) { a.enter('wind'); b.warn(a, 0, AIM, HELP.soldier); }
        break;
      case 'wind':
        if (a.t > AIM - 0.2) a.face = a.yaw;
        a.heat = Math.max(a.heat, clamp01(a.t / AIM));
        if (a.t >= AIM) { const [x, z] = fwd(a); a.vel.x = x * 9; a.vel.z = z * 9; a.n.hit = 0; a.enter('thrust'); run.sfx('swish', { x: a.pos.x, y: a.my, z: a.pos.z, pitch: 1 }); }
        break;
      case 'thrust': {
        const [x, z] = fwd(a), dx = p.pos.x - a.pos.x, dz = p.pos.z - a.pos.z, ahead = dx * x + dz * z, off = Math.abs(dx * z - dz * x);
        a.face = a.yaw;
        if (!a.n.hit && a.t < 0.22 && ahead > 0 && ahead < 2.7 && off < 0.62 && level(a, run) && p.pos.y < a.pos.y + 1.6) { a.n.hit = 1; if (p.size < 1) tricks?.over(); else run.strike(4, a.pos.x, a.pos.z, 6, undefined, 'soldier'); }
        if (a.t > 0.7) { b.free(a, 0.5 + Math.random() * 0.7); a.enter('idle'); }
        break;
      }
    }
  },
  guard: (a, dmg, h) => byKey(a, current, dmg, h),
  hurt(a, run) { if (a.stun > 0.25 && a.state !== 'idle') { band(run).free(a, 0.8); a.enter('idle'); } },
  beaten(a) { cogs(a.pos.x, a.my, a.pos.z, 10, 3.5); },
  pose(a, dt) {
    const j = a.joints, k = share(15, dt), go = a.onGround ? Math.min(1, Math.hypot(a.vel.x, a.vel.z) / 2) : 0, s = Math.sin(a.walked * 5) * go;
    // clockwork: it goes in ticks
    const tick = Math.round(s * 3) / 3;
    if (down(a)) { to(j.body, 1, a.age * 10 % 6.28); to(j.armL, k, -2); return; }
    if (Math.abs(j.body.rotation.x) > 2) j.body.rotation.x = 0;
    to(j.legL, k, tick * 0.8); to(j.legR, k, -tick * 0.8); to(j.head, k, 0, Math.sin(a.age * 1.3 + a.n.seed) * 0.2);
    if (a.state === 'wind') { to(j.body, k, 0.18, 0.5); to(j.armR, k, 0.35 + Math.sin(a.t * 60) * 0.03, -0.45); lift(j.armR, k, 2, 0, 7); to(j.armL, k, -1); } else if (a.state === 'thrust' && a.t < 0.4) { const q = share(34, dt); to(j.body, q, -0.3, -0.35); to(j.armR, q, 0.1, 0.3); lift(j.armR, q, 1, 0, -6); to(j.armL, q, 0.8); } else { to(j.body, k, -0.05 * go + a.flash * 0.4, 0, tick * 0.09); to(j.armR, k, 0.75); lift(j.armR, k, 0); to(j.armL, k, -tick * 0.9); }
    turn(a, j, dt, a.state === 'wind' ? 22 : 2.4);
  },
};

// --- the top: a spin that bounces about; when it runs down it wobbles, and can be had ------------------------

const HUM = 0.55;
export const top: Kind = {
  id: 'top', hp: 24, box: { w: 0.85, h: 1.15 }, weight: 0.15, speed: 5, model: topModel, burst: 0x7f5475,
  start: first,
  think(a, run, dt) {
    const b = band(run), p = run.player, d = dist(a, run);
    switch (a.state) {
      case 'idle': if (level(a, run) && d < 9 && b.ask(a, dt)) { a.enter('wind'); b.warn(a, 7, HUM, HELP.top); } else circle(a, run, 5, 3); break;
      case 'wind':
        a.heat = Math.max(a.heat, clamp01(a.t / HUM));
        if (a.t >= HUM) { const l = d || 1; a.n.dx = (p.pos.x - a.pos.x) / l; a.n.dz = run.view.shot?.kind === 'side' ? 0 : (p.pos.z - a.pos.z) / l; if (run.view.shot?.kind === 'side') a.n.dx = Math.sign(a.n.dx) || 1; a.n.hit = 0; a.enter('spin'); run.sfx('sweep', { x: a.pos.x, y: a.my, z: a.pos.z, pitch: 6 }); }
        break;
      case 'spin': {
        const px = a.pos.x, pz = a.pos.z, q = band(run).pen;
        a.go.x = a.n.dx * 7.6; a.go.z = a.n.dz * 7.6;
        if ((a.n.wall > 0.15 || px < q.x0 + 0.7 || px > q.x1 - 0.7 || pz < q.z0 + 0.7 || pz > q.z1 - 0.7) && a.t - (a.n.turned ?? 0) > 0.25) {
          // off the wall, more or less toward you
          a.n.turned = a.t; a.n.bounce = (a.n.bounce ?? 0) + 1;
          const l = d || 1; a.n.dx = (p.pos.x - px) / l * 0.8 - a.n.dx * 0.2; a.n.dz = run.view.shot?.kind === 'side' ? 0 : (p.pos.z - pz) / l * 0.8 - a.n.dz * 0.2;
          const m = Math.hypot(a.n.dx, a.n.dz) || 1; a.n.dx /= m; a.n.dz /= m; if (run.view.shot?.kind === 'side') a.n.dx = -Math.sign(a.vel.x || a.n.dx) || 1;
          run.sfx('block', { x: px, y: a.my, z: pz, pitch: 6, vol: 0.6 });
        }
        if (!a.n.hit && touches(a, run, 0.2)) { a.n.hit = 1; run.strike(4, px, pz, 7, undefined, 'top'); }
        if (a.t > 2.1) { a.n.turned = 0; a.enter('wobble'); b.free(a, 0.4); }
        break;
      }
      case 'wobble': if (a.t > 1.8) { a.rest = 1 + Math.random(); a.enter('idle'); } break;
    }
  },
  guard: (a, dmg, h) => (a.state === 'spin' && h.from === 'swing' && !h.breaks ? dmg * 0.2 : byKey(a, current, dmg, h) * (a.state === 'wobble' ? 1.3 : 1)),
  hurt(a, run) { if (a.stun > 0.3 && a.state !== 'wobble') { band(run).free(a, 0.6); a.enter('wobble'); } },
  beaten(a) { cogs(a.pos.x, a.my, a.pos.z, 10, 5); },
  pose(a, dt) {
    const st = a.state, v = st === 'spin' ? 30 : st === 'wind' ? 14 + a.t * 26 : st === 'wobble' ? Math.max(0, 9 - a.t * 5) : 11, j = a.joints;
    a.n.wind = ((a.n.wind ?? 0) + dt * v) % 6.283;
    const tilt = st === 'wobble' ? 0.18 + Math.min(1, a.t) * 0.85 : st === 'spin' ? 0.12 : 0.1, u = a.age * (st === 'wobble' ? 4 : 2.4);
    j.root.rotation.x += (Math.cos(u) * tilt - j.root.rotation.x) * share(12, dt); j.root.rotation.z += (Math.sin(u) * tilt - j.root.rotation.z) * share(12, dt);
    j.spin.rotation.y = a.n.wind;
  },
};

// --- the drum major: he beats the floor, he marches over you, he calls for more --------------------------------

const POUND = 1.15, MARCH = 0.95;
export const major: Kind = {
  id: 'major', hp: 190, box: { w: 1.7, h: 3.1 }, weight: 0.95, speed: 2.5, turn: 2.2, model: majorModel, made: 'metal', burst: 0x9c3b30,
  start(a) { first(a); a.rest = 1.2; a.n.last = 0; a.n.called = 0; },
  think(a, run, dt) {
    const b = band(run), p = run.player, d = dist(a, run), [x, z] = fwd(a), over = (rest: number): void => { drop(a); b.free(a, rest); a.enter('idle'); };
    a.face = toward(a, p.pos.x, p.pos.z);
    if (a.n.toppled) { a.n.toppled = 0; drop(a); a.enter('dizzy'); }
    switch (a.state) {
      case 'idle':
        if (a.hp < a.maxHp * (a.n.called ? 0.3 : 0.65) && a.n.called < 2) { a.n.called++; a.enter('call'); b.warn(a, -5); break; }
        if (a.rest <= 0 && !p.dead && b.busy() < 2) {
          a.n.tok = 1;
          if (d < 4.6 && a.n.last !== 1) { a.n.last = 1; a.enter('pound'); run.sfx('warnWind', { x: a.pos.x, y: a.my, z: a.pos.z, in: POUND - WARN_SECS.warnWind }); const s = b.disc(a.pos.x, a.pos.y, a.pos.z, 4.4); if (s) signs.set(a, s); } else { a.n.last = 2; a.enter('stamp'); b.warn(a, -7, MARCH, HELP.major); const s = b.strip(a.pos.x, a.pos.y, a.pos.z, 1.25, 6, 0); if (s) signs.set(a, s); }
        }
        if (d > 3) go(a, run, p.pos.x, p.pos.z, 2.5, 2.6);
        break;
      case 'pound': {
        const s = signs.get(a);
        a.heat = Math.max(a.heat, clamp01(a.t / POUND) * 0.6);
        if (s) { s.x = a.pos.x; s.z = a.pos.z; s.k = clamp01(a.t / POUND); }
        if (a.t >= POUND) {
          drop(a); a.enter('down');
          if (d < 4.5 && p.pos.y < a.pos.y + 1.1 && p.pos.y > a.pos.y - 1) { if (p.size < 1 && d < 1.7) tricks?.over(); else run.strike(4, a.pos.x, a.pos.z, 11, undefined, 'major'); }
          run.sfx('impact', { x: a.pos.x, y: a.pos.y, z: a.pos.z, vol: 0.8 }); run.shake(0.35, 0.22); run.level.manner.quake(a.pos.x, a.pos.y, a.pos.z, 1, 4.4); ring(a.pos.x, a.pos.y, a.pos.z, 4.4);
        }
        break;
      }
      case 'down': a.face = a.yaw; if (a.t > 1.5) over(0.9); break; // his sticks are through the skin
      case 'stamp': {
        const s = signs.get(a);
        if (a.t > MARCH - 0.25) a.face = a.yaw;
        if (s) { s.x = a.pos.x + x * 6; s.z = a.pos.z + z * 6; s.yaw = Math.atan2(x, z); s.k = clamp01(a.t / MARCH); }
        a.heat = Math.max(a.heat, clamp01(a.t / MARCH) * 0.6);
        if (a.t >= MARCH) { drop(a); a.n.hit = 0; a.enter('march'); }
        break;
      }
      case 'march':
        a.face = a.yaw; a.go.x = x * 8.6; a.go.z = z * 8.6;
        if (!a.n.hit && touches(a, run, 0.3)) { a.n.hit = 1; if (p.size < 1) tricks?.over(); else run.strike(4, a.pos.x - x * 2, a.pos.z - z * 2, 11, undefined, 'major'); }
        if (a.n.wall > 0 && a.t > 0.2) { a.vel.x = a.vel.z = 0; a.enter('dizzy'); run.shake(0.3, 0.2); run.sfx('slam', { x: a.pos.x, y: a.my, z: a.pos.z }); cogs(a.pos.x, a.my, a.pos.z, 10); } else if (a.t > 1.3) over(0.9);
        break;
      case 'dizzy': a.face = a.yaw; if (a.t > 2.2) over(0.6); break;
      case 'call': a.heat = Math.max(a.heat, 0.4); if (Math.floor(a.t * 8) !== Math.floor((a.t - dt) * 8)) run.sfx('count', { x: a.pos.x, y: a.my, z: a.pos.z, pitch: 1 + Math.floor(a.t * 4) }); if (a.t > 1.2) { b.calls += 2; over(0.8); } break;
    }
  },
  guard: (a, dmg, h) => byKey(a, current, dmg, h) * (a.state === 'dizzy' || a.state === 'down' ? 1.35 : 1),
  beaten(a, run) { drop(a); cogs(a.pos.x, a.my, a.pos.z, 60, 6); run.shake(0.5, 0.3); run.sfx('slam', { x: a.pos.x, y: a.my, z: a.pos.z, pitch: -7 }); },
  pose(a, dt) {
    const j = a.joints, k = share(10, dt), st = a.state, go = Math.min(1, Math.hypot(a.vel.x, a.vel.z) / 2), s = Math.sin(a.walked * 2) * go;
    to(j.legL, k, s * 0.6); to(j.legR, k, -s * 0.6); lift(j.body, k, Math.abs(Math.cos(a.walked * 2)) * go * 1.2 + (st === 'down' ? -2 : 0));
    to(j.head, k, st === 'dizzy' ? 0.2 : 0, st === 'dizzy' ? Math.sin(a.t * 7) * 0.4 : 0);
    if (st === 'pound') { const e = clamp01(a.t / 0.5); to(j.body, k, 0.16 * e, 0, Math.sin(a.t * 45) * 0.012); to(j.armL, k, -2.7 * e, 0, -0.2); to(j.armR, k, -2.7 * e, 0, 0.2); } else if (st === 'down') { const q = share(30, dt); to(j.body, q, -0.36); to(j.armL, q, -0.2, 0.3); to(j.armR, q, -0.2, -0.3); } else if (st === 'dizzy') { to(j.body, k, 0.12, 0, Math.sin(a.t * 6) * 0.12); to(j.armL, k, 0.3, 0, -0.7); to(j.armR, k, 0.3, 0, 0.7); } else { const beat = Math.sin(a.age * (st === 'call' ? 25 : st === 'stamp' ? 18 : 6)), up = st === 'call' ? 0.5 : 0.22; to(j.body, k, st === 'march' ? -0.25 : -0.02, 0, s * 0.05); to(j.armL, share(22, dt), -0.2 - beat * up); to(j.armR, share(22, dt), -0.2 + beat * up); }
    turn(a, j, dt, st === 'pound' || st === 'stamp' ? 16 : st === 'dizzy' ? 0 : 2);
  },
};

/** Dust running out over the floor from a blow. */
export function ring(x: number, y: number, z: number, r: number): void {
  for (let i = 0, c = particles.amount(30); i < c; i++) {
    const u = i / c * 6.283;
    particles.add({ kind: P.PUFF, x: x + Math.cos(u) * r * 0.4, y: y + 0.15, z: z + Math.sin(u) * r * 0.4, vx: Math.cos(u) * r * 2.2, vy: 0.5, vz: Math.sin(u) * r * 2.2, life: 0.55, size: 0.35, grow: 0.9, r: 0.6, g: 0.6, b: 0.68, a: 0.45, drag: 3.4, inT: 0.01, outT: 0.4 });
  }
}

/** A toy whose key is out runs wild; and whoever is small is hard to keep in sight. */
const wound = (k: Kind): Kind => ({ ...k,
  think(a, run, dt) {
    if (a.n.air > 0 && a.onGround) a.n.air = Math.max(0, a.n.air - dt * 1.4);
    if (a.n.wild > 0) { tricks?.drive(a, dt); return; }
    k.think(a, run, dt);
    if (run.player.size < 1 && (a.state === 'idle' || a.state === 'close' || a.state === 'rest') && !Number.isNaN(a.face)) a.face = a.yaw + Math.max(-0.16, Math.min(0.16, turnTo(a.yaw, a.face)));
  },
});
export const KINDS = { beetle: wound(beetle), soldier: wound(soldier), top: wound(top), major: wound(major) } as const;
export type FoeId = keyof typeof KINDS;
