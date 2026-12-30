// What the creatures of the tower do. They live on the ring, so there are only
// two ways to go, and time is not theirs: they move while you do and stand when
// you stand (Clock.pace). What they let fly goes with the hour itself: walk left
// and an arrow flies back to whoever shot it. Never more than two attack at
// once, and every blow is announced.

import { clamp01, easeOut, share } from '../../engine/ease';
import { LIT, P, particles } from '../../engine/gfx/Particles';
import { PX, type Joint } from '../../engine/mobs/rig';
import type { Actor, Kind } from '../run/Actors';
import type { Run } from '../run/Run';
import { T, type Draw } from './draw';
import { beetleModel, bellModel, bowModel, guardModel } from './models';
import { px, pz, R, sOf } from './plan';

interface Arrow { on: boolean; s: number; y: number; dir: 1 | -1; from: Actor; s0: number; age: number; hot: number }
interface Wave { on: boolean; s: number; y: number; dir: 1 | -1; r: number; max: number; dmg: number; hit: boolean }

/** All of them together: who may strike, what is in the air. */
export class Pack {
  /** where they may be */
  a = -1e9; b = 1e9;
  gap = 0;
  arrows: Arrow[] = [];
  waves: Wave[] = [];
  /** for tests and hints: arrows that went home */
  seen = { warned: 0, hits: 0, home: 0, shot: 0 };
  /** the player's place, set by the level */
  s = 0; y = 0;
  constructor(readonly run: Run) {
    for (let i = 0; i < 4; i++) this.waves.push({ on: false, s: 0, y: 0, dir: 1, r: 0, max: 0, dmg: 0, hit: false });
  }
  of(a: Actor): number { return sOf(a.pos.x, a.pos.z, this.s); }
  busy(): number { let n = 0; for (const a of this.run.actors.list) if (!a.dead && a.n.tok > 0) n++; return n; }
  ask(a: Actor, most = 2): boolean {
    if (a.rest > 0 || this.gap > 0 || this.run.player.dead || this.busy() >= most || this.run.view.moving) return false;
    a.n.tok = 1; this.gap = 0.34;
    return true;
  }
  free(a: Actor, rest: number): void { a.n.tok = 0; a.rest = Math.max(a.rest, rest); }
  warn(a: Actor, pitch = 0): void { this.seen.warned++; this.run.sfx('warn', { x: a.pos.x, y: a.my, z: a.pos.z, pitch }); }
  strike(dmg: number, x: number, z: number, push: number): boolean { const h = this.run.strike(dmg, x, z, push, 'Out of time in the clocktower'); if (h) this.seen.hits++; return h; }
  /** is the player within r of (s, y), no higher than `high` over it? */
  caught(s: number, y: number, r: number, high = 1.8): boolean { return Math.abs(this.s - s) < r && this.y - y < high && this.y - y > -1.7; }

  shoot(a: Actor, dir: 1 | -1): void {
    this.seen.shot++;
    const s = this.of(a) + dir * 0.7;
    this.arrows.push({ on: true, s, y: a.pos.y + 0.98, dir, from: a, s0: s, age: 0, hot: 0 });
    this.run.sfx('swish', { x: a.pos.x, y: a.my, z: a.pos.z, pitch: 6 });
  }
  wave(s: number, y: number, max: number, dmg: number): void { for (const dir of [1, -1] as const) { const w = this.waves.find((o) => !o.on); if (w) Object.assign(w, { on: true, s, y, dir, r: 1, max, dmg, hit: false }); } }

  /** `flow` how the hour runs (signed), `dt` real time, `pace` the creatures' share of it */
  update(dt: number, flow: number, pace: number): void {
    this.gap = Math.max(0, this.gap - dt * pace);
    for (let i = this.arrows.length - 1; i >= 0; i--) {
      const q = this.arrows[i], v = (flow > 0 ? 13 * flow : 17 * flow) * dt;
      q.s += q.dir * v; q.age += v;
      q.hot = flow < -0.1 ? Math.min(1, q.hot + dt * 6) : Math.max(0, q.hot - dt * 3);
      if (flow > 0.02 && this.caught(q.s, q.y - 0.95, 0.42 + Math.abs(v) / 2, 0.95)) {
        this.strike(3, px(q.s - q.dir), pz(q.s - q.dir), 5); this.burst(q); this.arrows.splice(i, 1); continue;
      }
      if (flow < -0.02) {
        // on its way home: whoever it meets
        let hit: Actor | null = null;
        for (const a of this.run.actors.list) if (!a.dead && Math.abs(this.of(a) - q.s) < a.kind.box.w / 2 + 0.25 + Math.abs(v) / 2 && q.y > a.pos.y - 0.2 && q.y < a.pos.y + a.kind.box.h + 0.3) { hit = a; break; }
        if (hit) {
          this.seen.home++;
          this.run.actors.hit(hit, { dmg: 13, x: hit.pos.x + (px(q.s + q.dir) - px(q.s)) * 2, z: hit.pos.z + (pz(q.s + q.dir) - pz(q.s)) * 2, push: 7, lift: 5, heavy: true, from: 'world' });
          this.run.sfx('hitHeavy', { x: hit.pos.x, y: hit.my, z: hit.pos.z, pitch: 3 }); this.run.combat.stop = Math.max(this.run.combat.stop, 0.05); this.burst(q); this.arrows.splice(i, 1); continue;
        }
        if (q.age < -1.5) { this.burst(q); this.arrows.splice(i, 1); continue; }
      }
      if (q.age > 32 || q.s < this.a - 0.5 || q.s > this.b + 0.5) { this.burst(q); this.arrows.splice(i, 1); }
    }
    for (const w of this.waves) {
      if (!w.on) continue;
      w.r += dt * 8.5 * Math.max(pace, 0.25);
      if (!w.hit && this.caught(w.s + w.dir * w.r, w.y, 0.6, 0.6)) { w.hit = true; this.strike(w.dmg, px(w.s), pz(w.s), 6); }
      if (w.r > w.max) w.on = false;
    }
  }
  private burst(q: Arrow): void { for (let i = 0, n = particles.amount(6); i < n; i++) particles.add({ kind: P.SPARK, x: px(q.s), y: q.y, z: pz(q.s), vx: (Math.random() - 0.5) * 5, vy: Math.random() * 4, vz: (Math.random() - 0.5) * 5, life: 0.3, size: 0.07, grow: 0.01, r: 1, g: 0.75, b: 0.35, add: true, lit: LIT.SELF, grav: 9, outT: 0.15 }); }

  draw(d: Draw): void {
    d.plain(); d.light = 1;
    for (const q of this.arrows) {
      const c = q.hot;
      d.glowing = 0.35; d.box(T.brass, q.s, q.y, R, 1.15, 0.09, 0.09); d.glowing = 0.2; d.box(T.iron, q.s + q.dir * 0.62, q.y, R, 0.2, 0.2, 0.2, 0.785); d.box(T.cloth, q.s - q.dir * 0.5, q.y, R, 0.26, 0.26, 0.05);
      d.glowAt(q.s + q.dir * 0.4, q.y, R - 0.2, 0.75, 0.7 * (1 - c) + 0.2, 0.4 + 0.2 * c, 0.14 + 0.9 * c);
      for (let i = 1; i < 5; i++) d.glowAt(q.s - q.dir * i * 0.4 * (c > 0.5 ? -1 : 1), q.y, R, 0.24, (0.5 * (1 - c) + 0.12) / i, (0.28 + 0.2 * c) / i, (0.1 + 0.6 * c) / i);
    }
    for (const w of this.waves) if (w.on) {
      const s = w.s + w.dir * w.r, k = clamp01((w.max - w.r) / 2);
      d.glowing = 1; d.tint(1.2, 0.55, 0.16); for (let i = 0; i < 4; i++) d.box(T.glow, s - w.dir * i * 0.24, w.y + (0.32 - i * 0.07) * k, R, 0.16, (0.64 - i * 0.14) * k, 2.6 - i * 0.3); d.plain();
      d.glowAt(s, w.y + 0.3, R - 1, 1.3, 0.6 * k, 0.25 * k, 0.06 * k);
    }
    // where a beetle will roll, where a hammer comes down
    for (const a of this.run.actors.list) if (!a.dead && a.n.lane > 0) { const s = this.of(a), k = a.n.lane, w = a.n.dir > 0 ? 1 : -1; for (let i = 0; i < 7; i++) { const on = (a.t * 2.4 - i * 0.16) % 1; d.glowing = 1; d.tint(1.1 * k, 0.34 * k, 0.08 * k); d.box(T.glow, s + w * (1.1 + i * 1.05), a.floor + 0.05, R, 0.5, 0.05, 1.7 * (0.5 + 0.5 * Math.abs(Math.sin(on * 3.14)))); } d.plain(); }
    for (const a of this.run.actors.list) if (!a.dead && a.n.spot > 0) { const k = a.n.spot; d.glowing = 1; d.tint(1.2 * k, 0.32 * k, 0.07 * k); const s = this.of(a) + a.n.dir * a.n.reach; d.box(T.glow, s, a.floor + 0.05, R, 3.4 * k, 0.05, 2.8); d.tint(1.2, 0.5, 0.12); for (const u of [-1.75, 1.75]) d.box(T.glow, s + u, a.floor + 0.2, R, 0.1, 0.36, 2.9); d.plain(); }
  }
  clear(): void { this.arrows.length = 0; for (const w of this.waves) w.on = false; this.gap = 0; }
}

const packs = new WeakMap<Run, Pack>();
export const setPack = (r: Run, p: Pack): void => { packs.set(r, p); };
const pack = (r: Run): Pack => packs.get(r)!;

// --- helpers --------------------------------------------------------------------------------

function to(j: Joint | undefined, k: number, rx: number, ry = 0, rz = 0): void { if (!j) return; j.rotation.x += (j.r0.x + rx - j.rotation.x) * k; j.rotation.y += (j.r0.y + ry - j.rotation.y) * k; j.rotation.z += (j.r0.z + rz - j.rotation.z) * k; }
function lift(j: Joint, k: number, y: number, z = 0): void { j.position.y += (j.p0.y + y * PX - j.position.y) * k; j.position.z += (j.p0.z + z * PX - j.position.z) * k; }
/** which way the player is, and how far */
const way = (a: Actor, k: Pack): 1 | -1 => (k.s >= k.of(a) ? 1 : -1);
const far = (a: Actor, k: Pack): number => Math.abs(k.s - k.of(a));
const level = (a: Actor, k: Pack): boolean => Math.abs(k.y - a.pos.y) < 2.6;
/** run along the ring; false at the end of where it may be */
function go(a: Actor, k: Pack, dir: number, v: number): boolean {
  const s = k.of(a), w = a.kind.box.w / 2 + 0.3;
  if ((dir > 0 && s > k.b - w) || (dir < 0 && s < k.a + w)) return false;
  const q = s / R; a.go.x = Math.cos(q) * dir * v; a.go.z = Math.sin(q) * dir * v;
  return true;
}
function look(a: Actor, k: Pack, dir: number): void { const q = k.of(a) / R; a.face = Math.atan2(-Math.cos(q) * dir, -Math.sin(q) * dir); }
const first = (a: Actor): void => { a.awake = true; a.n.tok = 0; a.n.dir = -1; a.n.seed = Math.random() * 6; a.rest = 0.4 + Math.random() * 0.7; };
const wound = (a: Actor, dt: number, v: number): void => { if (a.joints.key) { a.n.key = (a.n.key ?? 0) + dt * v; } };

// --- the guard --------------------------------------------------------------------------------------

const PIKE = 0.62;
const guard: Kind = {
  id: 'guard', hp: 21, box: { w: 0.8, h: 1.9 }, weight: 0.25, speed: 3.2, model: guardModel, burst: 0xb98a38, scale: 1.02,
  start: first,
  think(a, run, dt) {
    const k = pack(run), d = far(a, k), w = way(a, k);
    if (a.state === 'idle' || a.state === 'close') { a.n.dir = w; look(a, k, w); }
    switch (a.state) {
      case 'idle':
        if (level(a, k) && d < 6 && k.ask(a)) a.enter('close');
        else if (d > 3.6 + (a.n.seed % 1) * 1.6) go(a, k, w, d > 8 ? 3.6 : 2.5);
        else if (d < 2.4) go(a, k, -w, 1.6);
        break;
      case 'close':
        if (a.t > 2.6 || !level(a, k)) { k.free(a, 0.7); a.enter('idle'); break; }
        go(a, k, w, 3.8);
        if (d < 2.6) { a.enter('wind'); k.warn(a, -1); }
        break;
      case 'wind':
        look(a, k, a.n.dir); a.heat = Math.max(a.heat, clamp01(a.t / PIKE)); wound(a, dt, 26);
        if (a.t >= PIKE) { a.n.hit = 0; a.enter('stab'); run.sfx('sweep', { x: a.pos.x, y: a.my, z: a.pos.z, pitch: 2 }); }
        break;
      case 'stab': {
        look(a, k, a.n.dir); go(a, k, a.n.dir, a.t < 0.16 ? 8 : 0);
        const ahead = (k.s - k.of(a)) * a.n.dir;
        if (!a.n.hit && a.t < 0.24 && ahead > -0.5 && ahead < 2.2 && k.caught(k.s, a.pos.y, 9, 1.5)) { a.n.hit = 1; k.strike(3, a.pos.x, a.pos.z, 6); }
        if (a.t > 0.95) { k.free(a, 0.6 + Math.random() * 0.8); a.enter('idle'); }
        break;
      }
    }
  },
  hurt(a, run) { if (a.stun > 0.3 && a.state !== 'idle') { pack(run).free(a, 0.6); a.enter('idle'); } },
  pose(a, dt) {
    const j = a.joints, k = share(15, dt), w = a.walked * 4.4, s = a.onGround ? Math.min(1, Math.hypot(a.vel.x, a.vel.z) / 2) * Math.sin(w) : 0, st = a.state;
    to(j.legL, k, s * 0.8); to(j.legR, k, -s * 0.8); lift(j.body, k, Math.abs(Math.cos(w)) * Math.abs(s) * 1.2 - (st === 'wind' ? 1.6 : 0));
    j.key.rotation.z = (a.n.key = (a.n.key ?? 0) + dt * (st === 'wind' ? 24 : -1.4));
    if (a.stun > 0.2 && !a.onGround) { to(j.body, k, 0, 0, Math.sin(a.age * 14) * 0.5); return; }
    to(j.head, k, 0, Math.sin(a.age * 1.7 + a.n.seed) * 0.25);
    if (st === 'wind') { to(j.body, k, 0.12, -0.5); to(j.armR, k, -0.9, 0.2); to(j.pike, k, 0.9); lift(j.pike, k, 0, 5); to(j.armL, k, -0.5); } else if (st === 'stab') { const e = share(40, dt); to(j.body, e, -0.28, 0.35); to(j.armR, e, 1.35 - clamp01(a.t - 0.4) * 1.2); to(j.pike, e, -1.35 + clamp01(a.t - 0.4) * 1.2); lift(j.pike, e, 0, -4 + clamp01((a.t - 0.35) * 2) * 4); to(j.armL, k, -0.7); } else { to(j.body, k, -Math.abs(s) * 0.1); to(j.armR, k, -s * 0.4 + 0.3); to(j.pike, k, -0.3 + 0.9); lift(j.pike, k, 0); to(j.armL, k, s * 0.7); }
  },
};

// --- the bowman --------------------------------------------------------------------------------------

const DRAW = 0.8;
const bow: Kind = {
  id: 'bow', hp: 14, box: { w: 0.75, h: 2.1 }, weight: 0.1, speed: 3, model: bowModel, burst: 0x6a3d26,
  start: first,
  think(a, run, dt) {
    const k = pack(run), d = far(a, k), w = way(a, k);
    if (a.state !== 'loose') { a.n.dir = w; look(a, k, w); }
    switch (a.state) {
      case 'idle':
        if (d < 7) go(a, k, -w, 3); else if (d > 13) go(a, k, w, 2.6);
        if (Math.abs(k.y - a.pos.y) < 1.6 && d < 17 && d > 2.4 && k.ask(a)) { a.enter('aim'); k.warn(a, 4); }
        break;
      case 'aim':
        if (d < 4) go(a, k, -w, 1.6);
        a.heat = Math.max(a.heat, clamp01(a.t / DRAW) * 0.8); wound(a, dt, 20);
        if (a.t >= DRAW) { k.shoot(a, w); a.enter('loose'); }
        break;
      case 'loose':
        if (d < 7) go(a, k, -w, 2.4);
        if (a.t > 0.55) { k.free(a, 1.3 + Math.random() * 0.8); a.enter('idle'); }
        break;
    }
  },
  hurt(a, run) { if (a.state === 'aim') { pack(run).free(a, 0.8); a.enter('idle'); } },
  pose(a, dt) {
    const j = a.joints, k = share(14, dt), w = a.walked * 4, s = Math.sin(w) * Math.min(1, Math.hypot(a.vel.x, a.vel.z)), st = a.state;
    to(j.legL, k, s * 0.7); to(j.legR, k, -s * 0.7); to(j.legB, k, Math.cos(w) * Math.abs(s) * 0.6); lift(j.body, k, Math.abs(s) * 0.8);
    to(j.bob, 1, 0, 0, Math.sin(a.age * 5) * 0.3); j.key.rotation.z += dt * (st === 'aim' ? 20 : -1);
    if (a.stun > 0.2) { to(j.body, k, 0, 0, Math.sin(a.age * 14) * 0.4); return; }
    to(j.body, k, st === 'aim' ? 0.1 : 0); to(j.head, k, 0, 0, Math.sin(a.age * 2 + a.n.seed) * 0.08);
    const up = st === 'aim' || (st === 'loose' && a.t < 0.3), e = st === 'aim' ? easeOut(a.t / DRAW) : 0;
    to(j.armL, k, up ? 1.5 : 0.3, 0, up ? 0.2 : 0); to(j.bow, k, up ? -1.5 : -0.3); to(j.armR, st === 'loose' ? share(40, dt) : k, up ? 1.5 : 0.2, up ? -0.5 + e * 0.1 : 0); lift(j.armR, k, 0, up ? e * 5 : 0);
    to(j.dart, k, up ? -1.5 : 0, up ? 0.5 : 0); j.dart.scale.setScalar(st === 'loose' ? 0.01 : Math.min(1, j.dart.scale.x + dt * 3));
  },
};

// --- the beetle ---------------------------------------------------------------------------------------

const SPIN = 0.75;
const beetle: Kind = {
  id: 'beetle', hp: 22, box: { w: 0.95, h: 0.95 }, weight: 0.35, speed: 3, model: beetleModel, burst: 0x5f8f80, scale: 1.15,
  start: first,
  think(a, run, dt) {
    const k = pack(run), d = far(a, k), w = way(a, k);
    a.n.lane = 0;
    switch (a.state) {
      case 'idle':
        a.n.dir = w; look(a, k, w);
        if (level(a, k) && d < 11 && d > 2.2 && k.ask(a)) { a.enter('wind'); k.warn(a, 1); } else if (d > 7) go(a, k, w, 3); else if (d < 4) go(a, k, -w, 2);
        break;
      case 'wind':
        look(a, k, a.n.dir); a.n.lane = clamp01(a.t / 0.25); a.heat = Math.max(a.heat, clamp01(a.t / SPIN) * 0.8); wound(a, dt, 30);
        if (a.t >= SPIN) { a.n.hit = 0; a.n.turns = 0; a.enter('roll'); run.sfx('dive', { x: a.pos.x, y: a.my, z: a.pos.z, pitch: 3 }); }
        break;
      case 'roll': {
        look(a, k, a.n.dir); a.stun = 0;
        const ok = go(a, k, a.n.dir, 9.5);
        if (!ok || a.n.wall > 0) { if (a.n.turns++ < 1) { a.n.dir = -a.n.dir; a.vel.x *= -0.6; a.vel.z *= -0.6; a.n.wall = 0; a.n.hit = 0; run.sfx('block', { x: a.pos.x, y: a.my, z: a.pos.z }); } else a.t = 9; }
        if (!a.n.hit && k.caught(k.of(a), a.pos.y, 0.85, 0.95)) { a.n.hit = 1; k.strike(3, a.pos.x, a.pos.z, 8); }
        if (a.t > 1.5) { a.enter('back'); a.vel.y = 4; }
        break;
      }
      case 'back': if (a.t > 1.7) { k.free(a, 1.2 + Math.random()); a.enter('idle'); } break;
    }
  },
  guard(a, dmg, h) { // rolled up, its shell turns a light blow
    if (a.state === 'roll' && !h.heavy && h.from === 'swing') { a.n.clang = 1; return 0; }
    return a.state === 'back' ? dmg * 1.5 : dmg;
  },
  hurt(a, run) { if (a.state === 'wind' && a.stun > 0.3) { pack(run).free(a, 0.6); a.enter('idle'); } if (a.state === 'roll') { a.enter('back'); a.vel.y = 5; } },
  pose(a, dt) {
    const j = a.joints, k = share(16, dt), w = a.walked * 6, v = Math.min(1, Math.hypot(a.vel.x, a.vel.z)), st = a.state;
    if (st === 'roll') { j.body.rotation.x -= dt * 17; j.body.position.y = j.body.p0.y + 0.12; for (const n of ['aL', 'bL', 'cL', 'aR', 'bR', 'cR']) j[n].scale.setScalar(0.01); j.key.scale.setScalar(0.4); return; }
    if (Math.abs(j.body.rotation.x) > 3.3) j.body.rotation.x %= 6.2832;
    for (const n of ['aL', 'bL', 'cL', 'aR', 'bR', 'cR']) j[n].scale.setScalar(Math.min(1, j[n].scale.x + dt * 6));
    j.key.scale.setScalar(Math.min(1, j.key.scale.x + dt * 6)); j.key.rotation.y += dt * (st === 'wind' ? 26 : -1.5);
    const back = st === 'back' && a.t < 1.35;
    to(j.body, k, st === 'wind' ? -0.25 + Math.sin(a.t * 60) * 0.04 : 0, 0, back ? 3.0 + Math.sin(a.t * 9) * 0.12 : 0); lift(j.body, k, st === 'wind' ? 1.4 : back ? 2 : 0);
    ['aL', 'bL', 'cL', 'aR', 'bR', 'cR'].forEach((n, i) => { const s = Math.sin(w + (i % 2) * 3.14 + (i > 2 ? 3.14 : 0)); to(j[n], k, back ? Math.sin(a.t * 16 + i) * 0.7 : s * 0.5 * v, 0, back ? (i > 2 ? 2.2 : -2.2) : 0); });
    to(j.hornL, k, 0, Math.sin(a.age * 4) * 0.2); to(j.hornR, k, 0, -Math.sin(a.age * 4) * 0.2);
  },
};

// --- the quarter bell ----------------------------------------------------------------------------------------

const SLAM = 0.95;
const bell: Kind = {
  id: 'bell', hp: 150, box: { w: 2, h: 2.5 }, weight: 0.93, speed: 2, model: bellModel, burst: 0xa9793a, scale: 1.12,
  start(a) { first(a); a.rest = 1.4; a.n.reach = 2.2; a.n.n = 0; },
  think(a, run, dt) {
    const k = pack(run), d = far(a, k), w = way(a, k), angry = a.hp < a.maxHp / 2;
    a.n.spot = 0;
    if (a.state === 'idle') { a.n.dir = w; look(a, k, w); }
    switch (a.state) {
      case 'idle':
        if (d > 2.8) go(a, k, w, angry ? 3.2 : 2.3);
        if (a.rest <= 0 && !run.player.dead && k.busy() < 2) {
          if (d < 4.6 && level(a, k)) { a.n.tok = 1; a.n.n++; a.enter(a.n.n % 3 === 0 ? 'ringUp' : 'raise'); if (a.n.n % 3 === 0) run.sfx('warnWind', { x: a.pos.x, y: a.my, z: a.pos.z }); else k.warn(a, -5); } else if (d > 9) { a.n.tok = 1; a.enter('ringUp'); run.sfx('warnWind', { x: a.pos.x, y: a.my, z: a.pos.z }); }
        }
        break;
      case 'raise': { // a hammer goes up over a marked place
        look(a, k, a.n.dir); a.n.spot = clamp01(a.t / (SLAM * 0.8)); a.heat = Math.max(a.heat, clamp01(a.t / SLAM) * 0.5); wound(a, dt, 16);
        if (a.t >= SLAM * (angry ? 0.8 : 1)) {
          a.enter('down');
          const s = k.of(a) + a.n.dir * a.n.reach;
          if (k.caught(s, a.pos.y, 2, 1.7)) k.strike(5, a.pos.x, a.pos.z, 9);
          k.wave(s, a.pos.y, angry ? 11 : 7, 3); run.sfx('slam', { x: a.pos.x, y: a.pos.y, z: a.pos.z }); run.shake(0.3, 0.2);
        }
        break;
      }
      case 'down': if (a.t > (angry ? 1.1 : 1.5)) { a.n.tok = 0; a.rest = 0.7; a.enter('idle'); } break;
      case 'ringUp': // both hammers against itself: a ring of sound both ways, then it is dazed
        a.heat = Math.max(a.heat, clamp01(a.t / 1) * 0.7); wound(a, dt, 22);
        if (a.t >= 0.95) { a.enter('dazed'); k.wave(k.of(a), a.pos.y, 15, 4); run.sfx('hour', { x: a.pos.x, y: a.my, z: a.pos.z, pitch: -5 }); run.sfx('impact', { x: a.pos.x, y: a.my, z: a.pos.z, vol: 0.7 }); run.shake(0.5, 0.2); }
        break;
      case 'dazed': if (a.t > 2.3) { a.n.tok = 0; a.rest = 0.9; a.enter('idle'); } break;
    }
  },
  guard(a, dmg) { return a.state === 'dazed' ? dmg * 1.4 : dmg; },
  pose(a, dt) {
    const j = a.joints, k = share(12, dt), w = a.walked * 2.6, v = Math.min(1, Math.hypot(a.vel.x, a.vel.z)), s = Math.sin(w) * v, st = a.state;
    to(j.legL, k, s * 0.6); to(j.legR, k, -s * 0.6); lift(j.body, k, Math.abs(Math.cos(w)) * v * 1.4); j.key.rotation.z += dt * (st === 'raise' || st === 'ringUp' ? 14 : -0.8);
    to(j.clap, k, 0, 0, Math.sin(a.age * 3 + s) * (st === 'dazed' ? 0.6 : 0.15));
    if (st === 'raise') { const e = easeOut(a.t / 0.6); to(j.body, k, 0.2 * e, 0.2); to(j.armR, k, 2.7 * e, 0, -0.1); to(j.armL, k, -0.3); } else if (st === 'down') { const e = share(46, dt), b = clamp01((a.t - 0.6) * 1.6); to(j.body, e, -0.3 * (1 - b), -0.15 * (1 - b)); to(j.armR, e, 0.9 * (1 - b)); to(j.armL, k, -0.4 * (1 - b)); } else if (st === 'ringUp') { const e = easeOut(a.t / 0.6); to(j.body, k, 0.1); to(j.armL, k, 0.7 * e, 0, -1.2 * e); to(j.armR, k, 0.7 * e, 0, 1.2 * e); } else if (st === 'dazed') { const q = Math.max(0, 1 - a.t / 2); to(j.body, share(30, dt), 0, 0, Math.sin(a.t * 22) * 0.09 * q); to(j.armL, k, 0.5, 0, 0.25); to(j.armR, k, 0.5, 0, -0.25); } else { to(j.body, k, 0, 0, s * 0.06); to(j.armL, k, s * 0.4); to(j.armR, k, -s * 0.4); }
  },
  beaten(a, run) { run.shake(0.7, 0.3); run.sfx('slam', { x: a.pos.x, y: a.my, z: a.pos.z, pitch: -6 }); run.sfx('hour', { x: a.pos.x, y: a.my, z: a.pos.z, pitch: -7 }); },
};

export const KINDS = { guard, bow, beetle, bell };
export type FoeId = keyof typeof KINDS;
