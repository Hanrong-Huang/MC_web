// How the creatures of the tide lands live. Each does one thing you have to
// learn: put out a Lampwick's wick, wait for a Shellcrab to land on its back,
// lead a Hornstove into glass, get behind a Forge Guard, chase an Ash Fox home,
// trade with the charcoal traders, ride a Wavestrider, stand on a Bone Whale.
// mobs/brain.ts hands these kinds over whole; the shared parts (blows, loot,
// saving, the ground) stay in EntityManager.

import { m, type Msg } from '../../i18n';
import type { Entity, MobKind, PlayerLike } from '../EntityManager';
import type { Host } from '../mobs/brain';
import type { Interaction } from '../mobs/kinds';
import type { Joints } from '../mobs/rig';
import type { Shore } from '../mobs/web/shore';
import type { Player } from '../Player';
import { B, I, def, isSolid, registryId } from '../Blocks';
import { ChestState } from '../Inventory';
import type { MoveResult } from '../Physics';
import { particles } from '../gfx/Particles';
import { DRY_Y, HIGH_Y, LOW_Y, N, type Place } from './ids';
import { cityNear, type CityKind } from './cities';
import type { LandGen } from './LandGen';
import { TIDE_KINDS, TIDE_STATS, type TideKind } from './kinds';
import { WHALE_SCALE } from './models';

const { sin, cos, abs, max, min, floor, random, hypot, atan2, PI } = Math;
const IS = new Set<string>(TIDE_KINDS);
export const isTideKind = (k: string): boolean => IS.has(k);
/** fewer of them on a phone */
const CAP = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches ? 11 : 16;

/** [kind, weight, fewest, most] by place; `flats` is the sea bed at low tide */
const TABLE: Record<Place | 'flats' | CityKind, [TideKind, number, number, number][]> = {
  glass: [['hornstove', 6, 1, 1], ['lampwick', 3, 1, 2], ['ash_fox', 2, 1, 1]],
  hearth: [['lampwick', 6, 1, 3], ['ash_fox', 3, 1, 1], ['charcoal_trader', 3, 1, 2]],
  glowmoss: [['shellcrab', 4, 1, 1], ['charcoal_trader', 2, 1, 1], ['ash_fox', 2, 1, 1]],
  bone: [['ash_fox', 4, 1, 1], ['hornstove', 3, 1, 1], ['shellcrab', 2, 1, 2], ['forge_guard', 1, 1, 1]],
  upflow: [['shellcrab', 5, 1, 2], ['lampwick', 4, 1, 2], ['forge_guard', 1, 1, 1]],
  forge: [['forge_guard', 7, 1, 2], ['lampwick', 2, 1, 2]], market: [['charcoal_trader', 1, 1, 2]],
  flats: [['shellcrab', 6, 1, 2], ['forge_guard', 2, 1, 1], ['hornstove', 1, 1, 1]],
};
/** What a trader may offer: [asks, how many, gives, how many]. */
const WARES: [number | string, number, number | string, number][] = [
  [N.TIDE_GLASS, 4, 'blaze_rod', 1], [N.TIDE_GLASS, 2, I.GOLDEN_CARROT, 3], [N.TIDE_GLASS, 2, I.ARROW, 16], [N.TIDE_GLASS, 5, N.MOLTEN_SCALE, 1],
  [N.TIDE_GLASS, 3, I.POTION_FIRE_RESISTANCE, 1], [N.TIDE_GLASS, 3, B.OBSIDIAN, 4], [N.TIDE_GLASS, 6, I.WARP_PEARL, 1], [N.TIDE_GLASS, 14, 'netherite_scrap', 1],
  [N.TIDE_GLASS, 3, B.GLOWSTONE, 4], [I.GOLD_INGOT, 3, N.TIDE_GLASS, 1], [I.QUARTZ, 12, N.TIDE_GLASS, 1],
];

type Full = Host & {
  spawnBlazeCharge(x: number, y: number, z: number, dx: number, dy: number, dz: number, owner?: 'mob' | 'pet'): void;
  onToast: ((t: string | Msg) => void) | null;
  calm: ((x: number, z: number, kind?: string) => boolean) | null;
  /** of all the Lampwicks about, only one at a time comes for you here */
  single: (() => boolean) | null;
};

export class TideFolk {
  /** the whale the player stands on */
  private aboard: Entity | null = null;
  constructor(private h: Host, private shore: Shore) {}

  private vol(e: Entity): number {
    const p = this.h.player;
    return p ? max(0, 1 - hypot(p.pos.x - e.pos.x, p.pos.z - e.pos.z) / 26) * 0.8 : 0.4;
  }
  /** Until these have voices of their own, borrowed ones. */
  private say(e: Entity, how: 'idle' | 'hurt' = 'idle', k = 1): void { this.h.audio.mobSound(VOICE[e.kind as TideKind] ?? (e.kind as string), this.vol(e) * k, how); }

  // --- lava -------------------------------------------------------------------------

  /** Height of the lava at a spot, if there is any about the feet. */
  private surface(x: number, y: number, z: number): number {
    const w = this.h.world, X = floor(x), Z = floor(z), Y = floor(y + 0.3), t = w.tide;
    if (t && y < t.level + 0.7 && (w.isTide(X, min(Y, t.top), Z) || w.isTide(X, Y, Z)) && y > t.level - 14) return t.surface(x, z);
    for (let q = Y; q >= Y - 1; q--) if (w.getBlock(X, q, Z) === B.LAVA) { let k = q; while (k < q + 6 && w.getBlock(X, k + 1, Z) === B.LAVA) k++; return k + 0.9; }
    return NaN;
  }
  /** After the shared ground step: a Wavestrider's feet stay on the lava, and
   *  anyone else caught by the tide floats up in it. */
  onLava(e: Entity, r: MoveResult): void {
    const s = this.surface(e.pos.x, e.pos.y, e.pos.z);
    if (Number.isNaN(s)) return;
    if (e.kind === 'wavestrider') {
      if (e.pos.y > s + 0.06 || e.vel.y > 0.5) return;
      if (s - e.pos.y > 0.5) { e.vel.y = max(e.vel.y, 5); return; }
      e.pos.y = s; e.vel.y = 0; r.onGround = true;
    } else if (e.pos.y < s - 0.35) e.vel.y = min(3, e.vel.y + 1.2);
  }

  /** Would a step this way end in lava or over a drop? */
  private bad(e: Entity, dx: number, dz: number): boolean {
    const w = this.h.world, r = e.box.w / 2 + 0.6, x = floor(e.pos.x + dx * r), z = floor(e.pos.z + dz * r), y = floor(e.pos.y + 0.05), lava = e.kind === 'wavestrider';
    for (let q = 1; q >= -3; q--) {
      const id = w.getBlock(x, y + q, z);
      if (id === B.LAVA) return !lava;
      if (id === N.CRUST) return e.box.w > 1.2;
      if (id !== B.AIR && isSolid(id)) return false;
    }
    return !lava;
  }

  /** Walk toward (dx, dz) at `speed`, hopping up steps and turning from danger. */
  walk(e: Entity, dt: number, dx: number, dz: number, speed: number, brave = false): MoveResult {
    const l = hypot(dx, dz);
    if (l > 0.001) {
      dx /= l; dz /= l;
      if (!brave && e.onGround && this.bad(e, dx, dz)) {
        let ok = false;
        for (const a of TURNS) { const c = cos(a), s = sin(a), x = dx * c - dz * s, z = dx * s + dz * c; if (!this.bad(e, x, z)) { dx = x; dz = z; ok = true; break; } }
        if (!ok) { dx = 0; dz = 0; }
      }
      if (dx || dz) e.yaw = atan2(-dx, -dz);
    } else { dx = 0; dz = 0; }
    const r = this.h.applyGroundMove(e, dt, dx, dz, speed);
    if ((r.hitX || r.hitZ) && e.onGround && (dx || dz)) e.vel.y = 8.9;
    e.walkCycle += hypot(e.vel.x, e.vel.z) * dt;
    return r;
  }
  /** Stroll and stand about. */
  private roam(e: Entity, dt: number, speed: number): void {
    const x = e.mx;
    if ((x.retarget -= dt) <= 0) {
      x.retarget = 2 + random() * 4;
      if (random() < 0.45) { x.tx = 0; x.tz = 0; } else { const a = random() * PI * 2; x.tx = cos(a); x.tz = sin(a); }
      // up the shore while the sea is about to come
      const t = this.h.world.tide;
      if (t && e.pos.y < DRY_Y && (t.warning > 0 || t.phase === 'rising')) this.uphill(e);
    }
    this.walk(e, dt, x.tx, x.tz, speed);
  }
  private uphill(e: Entity): void {
    const g = this.h.world.generator.nether as LandGen;
    let best = e.pos.y + 0.5;
    for (let k = 0; k < 8; k++) {
      const a = k * 0.785, y = g.standAt(floor(e.pos.x + cos(a) * 9), floor(e.pos.z + sin(a) * 9), LOW_Y, 60);
      if (y > best) { best = y; e.mx.tx = cos(a); e.mx.tz = sin(a); }
    }
  }

  private turn: Entity | null = null; private since = 0;
  private hunts(e: Entity, p: PlayerLike, reach: number): number {
    const d = hypot(p.pos.x - e.pos.x, p.pos.z - e.pos.z);
    if (p.dead || p.mode !== 'survival' || d >= reach || abs(p.pos.y - e.pos.y) >= 9 || this.h.isPet(e)) return -1;
    if (e.angryT > 0) return d;
    const h = this.h as Full;
    if (h.calm?.(e.pos.x, e.pos.z, e.kind)) return -1; // (no quarrel here)
    if (e.kind === 'lampwick' && h.single?.()) {
      const o = this.turn;
      // (one that finds no way to you for a while lets another try)
      if (o && o !== e && !o.dead && o.mx.act !== 'out' && hypot(p.pos.x - o.pos.x, p.pos.z - o.pos.z) < reach && o.age - this.since < 8) return -1;
      if (o !== e) { this.turn = e; this.since = e.age; }
    }
    return d;
  }
  private hit(e: Entity, p: PlayerLike, dmg: number, reach: number, up = 0): boolean {
    if (e.attackCooldown > 0 || p.dead || p.mode !== 'survival' || hypot(p.pos.x - e.pos.x, p.pos.z - e.pos.z) > reach || p.pos.y > e.pos.y + e.box.h + 0.3 || p.pos.y + 1.8 < e.pos.y) return false;
    e.attackCooldown = 1;
    p.damage(dmg, e);
    if (up && 'vel' in p) { const v = (p as Player).vel; v.y = max(v.y, up); }
    return true;
  }

  // --- each of them ------------------------------------------------------------------

  /** Moves and poses the creature. Always true: nothing else drives these. */
  update(e: Entity, dt: number, p: PlayerLike): boolean {
    const x = e.mx, J = e.limbs?.rig;
    if (!J) return false;
    if (e.pet) return false; // (moved by pets/Pets.ts)
    x.actT -= dt; x.cool -= dt;
    this.h.tintMob(e);
    const far = hypot(p.pos.x - e.pos.x, p.pos.z - e.pos.z) > 44;
    switch (e.kind as TideKind) {
      case 'lampwick': this.lampwick(e, dt, p, J, far); break;
      case 'shellcrab': this.crab(e, dt, p, J); break;
      case 'hornstove': this.stove(e, dt, p, J); break;
      case 'charcoal_trader': this.trader(e, dt, p, J); break;
      case 'wavestrider': this.roam(e, dt, e.moveSpeed * 0.6); this.striderPose(e, J); break;
      case 'ash_fox': this.fox(e, dt, p, J); break;
      case 'bone_whale': this.whale(e, dt, J); return true;
      default: this.guard(e, dt, p, J);
    }
    this.h.placeMob(e, dt, e.kind === 'shellcrab' && x.act === 'flip' ? 0.55 : 0);
    if (e.kind === 'shellcrab') e.mesh.rotation.z += x.roll;
    return true;
  }

  private lampwick(e: Entity, dt: number, p: PlayerLike, J: Joints, far: boolean): void {
    const x = e.mx, out = x.act === 'out', d = this.hunts(e, p, 22);
    if (out && x.actT <= 0) { x.act = ''; particles.flame(e.pos.x, e.pos.y + 1.1, e.pos.z, 0.2); this.h.audio.play('ignite', this.vol(e)); }
    if (out) {
      // on the ground without its light: it can only hop away
      const a = atan2(e.pos.z - p.pos.z, e.pos.x - p.pos.x);
      this.walk(e, dt, cos(a), sin(a), 1.7);
      if (e.onGround && random() < dt * 2.4) e.vel.y = 5;
      J.body.rotation.z = sin(e.age * 9) * 0.2; J.flame.scale.setScalar(0.001);
      return;
    }
    // round and round you, a little over your head, facing in
    let gx: number, gy: number, gz: number;
    if (d >= 0) {
      e.state = 'chase';
      x.beat += dt * 0.95 * (x.seed > 50 ? 1 : -1);
      gx = p.pos.x + cos(x.beat) * 5.6; gz = p.pos.z + sin(x.beat) * 5.6; gy = p.pos.y + 1.7 + sin(e.age * 1.3 + x.seed) * 0.7;
      e.yaw = atan2(e.pos.x - p.pos.x, e.pos.z - p.pos.z);
      if (x.cool <= 0 && d < 13) {
        // the flame swells before it spits: three, one after another
        if (x.actT <= 0 && x.act !== 'aim') { x.act = 'aim'; x.actT = 0.7; e.burst = 3; }
        else if (x.act === 'aim' && x.actT <= 0) {
          const y = e.pos.y + 1, n = this.h.entities.length;
          (this.h as Full).spawnBlazeCharge(e.pos.x, y, e.pos.z, p.pos.x - e.pos.x, p.pos.y + 0.9 - y, p.pos.z - e.pos.z);
          const shot = this.h.entities[n]; if (shot) { shot.shooter = 'lampwick'; shot.dmg = (this.h as Full).single?.() ? 2 : 3; }
          x.actT = 0.28;
          if (this.turn === e) this.since = e.age;
          if (--e.burst <= 0) { x.act = ''; x.cool = 3 + random() * 1.6; }
        }
      }
    } else {
      e.state = 'idle';
      if ((x.retarget -= dt) <= 0) { x.retarget = 3 + random() * 4; const a = random() * PI * 2; x.gx = e.pos.x + cos(a) * 6; x.gz = e.pos.z + sin(a) * 6; }
      gx = x.gx || e.pos.x; gz = x.gz || e.pos.z; gy = e.pos.y;
      const w = this.h.world; let k = 0;
      while (k < 5 && !isSolid(w.getBlock(floor(e.pos.x), floor(e.pos.y) - 1 - k, floor(e.pos.z))) && w.getBlock(floor(e.pos.x), floor(e.pos.y) - 1 - k, floor(e.pos.z)) !== B.LAVA) k++;
      gy += k < 2 ? 1 : k > 3 ? -1 : 0;
    }
    const sp = d >= 0 ? 5.2 : 1.4, k = min(1, 3 * dt), dx = gx - e.pos.x, dy = gy - e.pos.y, dz = gz - e.pos.z, l = max(1, hypot(dx, dy, dz));
    e.vel.x += (dx / l * sp - e.vel.x) * k; e.vel.y += (dy / l * sp * 0.8 - e.vel.y) * k; e.vel.z += (dz / l * sp - e.vel.z) * k;
    this.fly(e, dt);
    const grow = x.act === 'aim' ? 1.5 + sin(e.age * 30) * 0.2 : 1;
    J.flame.scale.set(grow * (0.92 + sin(e.age * 13) * 0.1), grow * (1 + sin(e.age * 17 + 1) * 0.16), grow * (0.92 + cos(e.age * 11) * 0.1));
    J.body.position.y = J.body.p0.y + sin(e.age * 2.2 + x.seed) * 0.06;
    J.body.rotation.z = -e.vel.x * 0.02; J.tail.rotation.x = sin(e.age * 3) * 0.3;
    J.armL.rotation.y = sin(e.age * 1.7) * 0.4; J.armR.rotation.y = -sin(e.age * 1.7) * 0.4;
    if (!far && random() < dt * 5) particles.ember(e.pos.x, e.pos.y + 1.2, e.pos.z, 0.8);
    if (random() < dt * 0.1) this.say(e);
  }
  private fly(e: Entity, dt: number): void {
    const w = this.h.world, q = e.pos, v = e.vel, free = (X: number, Y: number, Z: number): boolean => { const a = w.getBlock(floor(X), floor(Y), floor(Z)), b = w.getBlock(floor(X), floor(Y + 0.9), floor(Z)); return !isSolid(a) && !isSolid(b) && a !== B.LAVA; };
    const nx = q.x + v.x * dt, ny = q.y + v.y * dt, nz = q.z + v.z * dt;
    if (free(nx + Math.sign(v.x) * 0.35, q.y, q.z)) q.x = nx; else { v.x = 0; v.y += 6 * dt; }
    if (free(q.x, q.y, nz + Math.sign(v.z) * 0.35)) q.z = nz; else { v.z = 0; v.y += 6 * dt; }
    if (free(q.x, ny, q.z)) q.y = ny; else v.y = 0;
    e.onGround = false;
  }

  private crab(e: Entity, dt: number, p: PlayerLike, J: Joints): void {
    const x = e.mx, d = this.hunts(e, p, 12);
    if (x.act === 'flip') {
      // on its back, legs in the air: now is the time
      this.walk(e, dt, 0, 0, 0);
      x.roll += (PI - x.roll) * min(1, 14 * dt);
      if (x.actT <= 0) { x.act = ''; e.vel.y = 5; x.cool = 2.2 + random() * 1.5; }
      this.crabPose(e, J, 14, 0); return;
    }
    x.roll *= max(0, 1 - 12 * dt);
    if (x.act === 'leap') {
      this.h.applyGroundMove(e, dt, x.tx, x.tz, 7);
      this.hit(e, p, 4, 1.4);
      if (e.onGround && x.actT < 0.7) { x.act = 'flip'; x.actT = 2.8; this.h.audio.play('snap', this.vol(e)); this.h.spawnPoof(e.pos.x, e.pos.y, e.pos.z); }
      this.crabPose(e, J, 4, 0.8); return;
    }
    if (x.act === 'hide') { if (x.actT <= 0) x.act = ''; this.walk(e, dt, 0, 0, 0); this.crabPose(e, J, 0, 0, 1); return; }
    if (x.act === 'coil') { // sinks low before it jumps
      this.walk(e, dt, 0, 0, 0); this.crabPose(e, J, 0, 0, 0.6);
      if (x.actT <= 0) { const dx = p.pos.x - e.pos.x, dz = p.pos.z - e.pos.z, l = hypot(dx, dz) || 1; x.tx = dx / l; x.tz = dz / l; e.vel.y = 8.4; e.vel.x = x.tx * 7; e.vel.z = x.tz * 7; x.act = 'leap'; x.actT = 1; }
      return;
    }
    if (d >= 0) {
      e.state = 'chase';
      const dx = p.pos.x - e.pos.x, dz = p.pos.z - e.pos.z;
      if (d < 4.6 && x.cool <= 0 && e.onGround) { x.act = 'coil'; x.actT = 0.55; this.say(e); }
      else {
        // sidles in: across you as much as toward you
        const s = sin(e.age * 0.7 + x.seed) > 0 ? 1 : -1, k = d < 3 ? -0.4 : 1;
        this.walk(e, dt, dx / d * k - dz / d * 0.9 * s, dz / d * k + dx / d * 0.9 * s, e.moveSpeed);
      }
      e.yaw = atan2(-dx, -dz);
    } else if (this.shore.crab(e, dt, J, this)) { e.state = 'idle'; return; } else { e.state = 'idle'; const y = e.yaw; this.roam(e, dt, e.moveSpeed * 0.5); if (x.tx || x.tz) e.yaw = y + atan2(sin(e.yaw + PI / 2 - y), cos(e.yaw + PI / 2 - y)) * min(1, 6 * dt); }
    this.crabPose(e, J, 9, 0.25);
  }
  crabPose(e: Entity, J: Joints, kick: number, up: number, low = 0): void {
    const w = kick === 14 ? e.age * 14 : e.walkCycle * 6;
    for (const [s, S] of [[-1, 'L'], [1, 'R']] as const) for (let i = 0; i < 3; i++) { const j = J[`leg${S}${i}`], a = w + i * 2.1 + (s > 0 ? PI : 0); j.rotation.z = j.r0.z + s * (kick ? max(0, sin(a)) * 0.45 : 0.3) + s * low * 0.5; j.rotation.y = kick ? cos(a) * 0.35 : 0; }
    J.body.position.y = J.body.p0.y - low * 0.17;
    J.clawL.rotation.x = -up - low * 0.3 + sin(e.age * 3) * 0.08; J.clawR.rotation.x = -up - low * 0.3 + cos(e.age * 3.4) * 0.08;
    const n = max(0, sin(e.age * 5)) * 0.35; J.nipL.rotation.x = -n; J.nipR.rotation.x = -n;
    J.eyeL.position.y = J.eyeL.p0.y - low * 0.2; J.eyeR.position.y = J.eyeR.p0.y - low * 0.2;
  }

  private stove(e: Entity, dt: number, p: PlayerLike, J: Joints): void {
    const x = e.mx, d = this.hunts(e, p, 18);
    let bow = 0;
    if (x.act === 'stun') {
      this.walk(e, dt, 0, 0, 0);
      J.head.rotation.z = sin(e.age * 8) * 0.25; bow = 0.25;
      if (random() < dt * 9) particles.glint(e.pos.x + random() - 0.5, e.pos.y + 1.9, e.pos.z + random() - 0.5, 1);
      if (x.actT <= 0) { x.act = ''; x.cool = 1.6; J.head.rotation.z = 0; }
    } else if (x.act === 'paw') {
      // head down, hoof scraping: the way it faces now is the way it goes
      this.walk(e, dt, 0, 0, 0); bow = 0.7;
      if (x.actT > 0.3) e.yaw = atan2(e.pos.x - p.pos.x, e.pos.z - p.pos.z);
      if (random() < dt * 14) { this.h.spawnSmoke(e.pos.x, e.pos.y + 1.9, e.pos.z, 1); particles.ember(e.pos.x - sin(e.yaw), e.pos.y + 0.8, e.pos.z - cos(e.yaw), 1); }
      if (x.actT <= 0) { x.act = 'run'; x.actT = 1.7; x.tx = -sin(e.yaw); x.tz = -cos(e.yaw); this.say(e, 'hurt'); }
    } else if (x.act === 'run') {
      bow = 0.8;
      const y = e.yaw, r = this.h.applyGroundMove(e, dt, x.tx, x.tz, 11);
      e.yaw = y; e.walkCycle += 11 * dt;
      if (this.hit(e, p, 6, 1.7, 7)) { x.act = ''; x.cool = 2.4; }
      else if (r.hitX || r.hitZ) this.crash(e);
      else if (x.actT <= 0 || (e.onGround && this.bad(e, x.tx, x.tz))) { x.act = ''; x.cool = 1.4 + random(); e.vel.x *= 0.3; e.vel.z *= 0.3; }
      if (random() < dt * 20) particles.dust(e.pos.x, e.pos.y + 0.1, e.pos.z);
    } else if (d >= 0) {
      e.state = 'chase';
      const dx = p.pos.x - e.pos.x, dz = p.pos.z - e.pos.z;
      if (d < 13 && x.cool <= 0 && e.onGround && abs(p.pos.y - e.pos.y) < 2.5) { x.act = 'paw'; x.actT = 0.95; this.say(e); } else this.walk(e, dt, dx, dz, d < 4 ? 0.6 : e.moveSpeed);
      if (d < 2) this.hit(e, p, 3, 1.6);
    } else { e.state = 'idle'; this.roam(e, dt, e.moveSpeed * 0.5); }
    legs(J, e.walkCycle * 2.6, 0.6);
    J.head.rotation.x += (-bow - J.head.rotation.x) * min(1, 9 * dt); J.head.position.y = J.head.p0.y - bow * 0.16;
    J.tail.rotation.z = sin(e.age * 4) * 0.3;
    if (random() < dt * 1.5) this.h.spawnSmoke(e.pos.x + sin(e.yaw + 0.5) * 0.5, e.pos.y + 1.9, e.pos.z + cos(e.yaw + 0.5) * 0.5, 1);
  }
  /** It ran into something. Singing glass rings it dizzy, and cracks open. */
  private crash(e: Entity): void {
    const w = this.h.world, x = e.mx, fx = floor(e.pos.x + x.tx * 1.3), fz = floor(e.pos.z + x.tz * 1.3), y0 = floor(e.pos.y + 0.1);
    let glass = 0;
    for (let y = y0; y < y0 + 5; y++) for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const id = w.getBlock(fx + dx, y, fz + dz);
      if (id < N.GLASS_0 || id > N.GLASS_4 || (y > y0 + 1 && random() < 0.45)) continue;
      w.setBlock(fx + dx, y, fz + dz, N.GLASS_CRACKED);
      particles.blockBurst(fx + dx, y, fz + dz, id, 3);
      glass++;
    }
    x.act = 'stun'; x.actT = glass ? 4.2 : 1.1;
    e.vel.x = -x.tx * 4; e.vel.z = -x.tz * 4; e.vel.y = 4;
    if (glass) { for (let i = 0; i < 4; i++) this.h.audio.noteBlock('chime', [0, 3, 7, 12][i], this.vol(e)); } else this.h.audio.play('hit');
  }

  private trader(e: Entity, dt: number, p: PlayerLike, J: Joints): void {
    const x = e.mx, d = hypot(p.pos.x - e.pos.x, p.pos.z - e.pos.z);
    if (e.angryT > 0 && this.hunts(e, p, 18) >= 0) {
      e.state = 'chase';
      this.walk(e, dt, p.pos.x - e.pos.x, p.pos.z - e.pos.z, d < 1.4 ? 0 : 3.4);
      if (this.hit(e, p, 4, 1.7)) e.swingT = 0.3;
    } else if (d < 4.5) { this.walk(e, dt, 0, 0, 0); e.yaw = atan2(e.pos.x - p.pos.x, e.pos.z - p.pos.z); if (x.cool <= 0) { x.cool = 9; this.say(e); } }
    else { e.state = 'idle'; this.roam(e, dt, e.moveSpeed); }
    const s = sin(e.walkCycle * 3.4) * min(1, hypot(e.vel.x, e.vel.z));
    J.legL.rotation.x = s * 0.7; J.legR.rotation.x = -s * 0.7; J.armL.rotation.x = -s * 0.5; J.armR.rotation.x = -0.12 - (e.swingT > 0 ? 1.4 : 0) + s * 0.1;
    J.head.rotation.x = d < 4.5 ? -0.1 + sin(e.age * 1.3) * 0.05 : 0; J.head.rotation.z = sin(e.age * 0.8 + x.seed) * 0.08; J.pack.rotation.z = s * 0.05;
  }

  private striderPose(e: Entity, J: Joints): void {
    const w = e.walkCycle * 2.2, sp = min(1, hypot(e.vel.x, e.vel.z) / 2);
    for (const [end, a] of [['F', 0], ['B', PI]] as const) for (const [S, b] of [['L', 0], ['R', PI]] as const) { const q = sin(w + a + b) * sp; J[`leg${end}${S}`].rotation.x = q * 0.5; J[`knee${end}${S}`].rotation.x = max(0, -cos(w + a + b)) * sp * 0.6; }
    J.neck.rotation.x = 0.3 + sin(e.age * 1.4) * 0.05; J.head.rotation.x = -0.12 + sin(w * 2) * 0.06 * sp;
    J.tail.rotation.y = sin(e.age * 1.6 + w) * 0.25; J.tail2.rotation.y = sin(e.age * 1.6 + w - 0.8) * 0.35;
  }
  /** The rider's step (EntityManager.rideHorse) poses it too. */
  ridden(e: Entity, dt: number): void {
    e.walkCycle += hypot(e.vel.x, e.vel.z) * dt;
    if (e.limbs?.rig) this.striderPose(e, e.limbs.rig);
    const s = this.surface(e.pos.x, e.pos.y, e.pos.z);
    if (!Number.isNaN(s) && random() < dt * 8 && hypot(e.vel.x, e.vel.z) > 1) particles.ember(e.pos.x + random() - 0.5, s + 0.1, e.pos.z + random() - 0.5, 1.6);
  }

  // --- the fox ------------------------------------------------------------------------

  private fox(e: Entity, dt: number, p: PlayerLike, J: Joints): void {
    const x = e.mx, d = hypot(p.pos.x - e.pos.x, p.pos.z - e.pos.z), able = !p.dead && p.mode === 'survival' && 'inventory' in p;
    let sp = this.shore.fox(e, dt, this);
    if (sp >= 0) { /* waiting on a crab */ } else if (x.act === 'home') { // sits by what it has gathered
      this.walk(e, dt, 0, 0, 0);
      if (d < 3 && x.actT <= 0) { x.act = 'away'; x.actT = 8; }
      if (x.actT < -40) x.act = '';
    } else if (x.act === 'away') { sp = 5.4; this.walk(e, dt, e.pos.x - p.pos.x, e.pos.z - p.pos.z, sp); if (x.actT <= 0) x.act = ''; }
    else if (x.act === 'loot') {
      // off home with it, stopping to look back so that you can keep up
      const dx = x.gx - e.pos.x, dz = x.gz - e.pos.z, wait = d > 9 && sin(e.age * 1.4) > 0.2;
      sp = wait ? 0 : d < 5 ? 6 : 4.8;
      this.walk(e, dt, wait ? 0 : dx, wait ? 0 : dz, sp);
      if (wait) e.yaw = atan2(e.pos.x - p.pos.x, e.pos.z - p.pos.z);
      if (random() < dt * 8) particles.ember(e.pos.x + sin(e.yaw) * 0.7, e.pos.y + 0.6, e.pos.z + cos(e.yaw) * 0.7, 0.6);
      if (hypot(dx, dz) < 1.8 || x.actT <= 0) { x.act = 'home'; x.actT = 3; this.say(e); }
    } else if (able && d < 11 && x.cool <= 0) {
      if (d < 1.5) this.steal(e, p as Player); else { sp = d > 5 ? 3.2 : 1.5; this.walk(e, dt, p.pos.x - e.pos.x, p.pos.z - e.pos.z, sp); } // creeps the last steps
    } else { this.roam(e, dt, 1.6); sp = 1.6; }
    sp = max(0, sp);
    const low = this.shore.low(e) || (able && x.act === '' && x.cool <= 0 && d < 5 ? 0.12 : 0);
    legs(J, e.walkCycle * 5, min(0.9, 0.25 + sp * 0.12) * min(1, hypot(e.vel.x, e.vel.z)));
    J.body.position.y = J.body.p0.y - low - (x.act === 'home' ? 0.12 : 0); J.head.rotation.x = -low * 2;
    J.tail.rotation.x = 0.35 + (x.act === 'loot' ? 0.4 : 0) + sin(e.age * 3) * 0.08; J.tail2.rotation.y = sin(e.age * 4) * 0.25;
  }
  private steal(e: Entity, p: Player): void {
    const inv = p.inventory, may: number[] = [];
    inv.slots.forEach((s, i) => { if (s && i !== inv.selected && def(s.id).stack > 1) may.push(i); });
    e.mx.cool = 40;
    const den = this.den(e, p);
    if (!may.length || !den) return;
    const s = inv.slots[may[floor(random() * may.length)]]!, n = min(s.count, 1 + floor(random() * 4)), id = s.id;
    s.count -= n; if (s.count <= 0) inv.slots[inv.slots.indexOf(s)] = null;
    inv.onChange();
    const st = new ChestState(), key = `${den[0]},${den[1]},${den[2]}`, put = (it: number, c: number): void => { if (it > 0 && c > 0) st.slots[floor(random() * st.slots.length)] ??= { id: it, count: c }; };
    st.slots[4] = { id, count: n };
    put(N.TIDE_GLASS, 1 + floor(random() * 5)); put(I.GOLD_NUGGET, 3 + floor(random() * 12)); put(I.GOLD_INGOT, floor(random() * 4)); put(registryId('molten_scale'), floor(random() * 2)); put(I.DIAMOND, random() < 0.2 ? 1 : 0); put(I.GOLDEN_CARROT, floor(random() * 3)); put(I.EMERALD, floor(random() * 3));
    this.h.world.setBlock(den[0], den[1], den[2], B.BARREL);
    this.h.world.blockEntities.set(key, st);
    e.mx.gx = den[0] + 0.5; e.mx.gz = den[2] + 0.5; e.mx.act = 'loot'; e.mx.actT = 26;
    this.say(e, 'hurt'); this.h.audio.play('pop');
    (this.h as Full).onToast?.(m('An Ash Fox ran off with {n} {item}', { n, item: m(def(id).label) }));
  }
  /** A dry spot some way off for its hoard. */
  private den(e: Entity, p: Player): [number, number, number] | null {
    const w = this.h.world, g = w.generator.nether as LandGen, away = atan2(e.pos.z - p.pos.z, e.pos.x - p.pos.x) + (random() - 0.5);
    for (let k = 0; k < 26; k++) {
      const a = away + (k % 2 ? 1 : -1) * k * 0.13, r = 16 + (k * 5) % 13, X = floor(e.pos.x + cos(a) * r), Z = floor(e.pos.z + sin(a) * r), y = g.floorAt(X, Z, floor(e.pos.y) + 10);
      if (y < DRY_Y || abs(y - e.pos.y) > 7 || !w.getChunk(X >> 4, Z >> 4)?.ready) continue;
      if (isSolid(w.getBlock(X, y - 1, Z)) && w.getBlock(X, y - 1, Z) !== N.CRUST && w.getBlock(X, y, Z) === B.AIR && w.getBlock(X, y + 1, Z) === B.AIR) return [X, y, Z];
    }
    return null;
  }

  // --- the whale --------------------------------------------------------------------------

  private open(x: number, z: number): boolean { const w = this.h.world, X = floor(x), Z = floor(z); return w.isTide(X, HIGH_Y - 5, Z) && w.isTide(X, HIGH_Y, Z) && w.getBlock(X, HIGH_Y + 2, Z) === B.AIR; }
  private whale(e: Entity, dt: number, J: Joints): void {
    const w = this.h.world, t = w.tide!, x = e.mx, p = this.h.player, on = this.aboard === e;
    e.mesh.scale.setScalar(WHALE_SCALE);
    const up = t.height > 0.62 && !(t.phase === 'falling'), deep = t.surface(e.pos.x, e.pos.z) - 1.35 + sin(e.age * 0.8) * 0.12;
    const dir = (a: number, r: number): boolean => { const X = e.pos.x - sin(a) * r, Z = e.pos.z - cos(a) * r; return this.open(X, Z) && this.open(X + cos(a) * 2.4, Z - sin(a) * 2.4) && this.open(X - cos(a) * 2.4, Z + sin(a) * 2.4); };
    let want = 1.5, turn = 0;
    if (on && p) {
      // goes where its rider looks, and waits while they crouch
      want = p.sneaking ? 0 : 6;
      const a = atan2(sin(p.yaw - e.yaw), cos(p.yaw - e.yaw)); turn = max(-0.75, min(0.75, a * 1.6));
    } else if (p && hypot(p.pos.x - e.pos.x, p.pos.z - e.pos.z) < 34 && hypot(p.pos.x - e.pos.x, p.pos.z - e.pos.z) > 7) {
      const a = atan2(e.pos.x - p.pos.x, e.pos.z - p.pos.z) - e.yaw; turn = max(-0.4, min(0.4, atan2(sin(a), cos(a)))); want = 2.6; // curious
    } else turn = sin(e.age * 0.13 + x.seed) * 0.2;
    if (!dir(e.yaw, 6.5)) {
      const l = dir(e.yaw + 0.8, 7), r = dir(e.yaw - 0.8, 7);
      if (!(on && abs(turn) > 0.3)) turn = l && !r ? 0.8 : r && !l ? -0.8 : x.seed > 50 ? 0.8 : -0.8;
      want = 0.4;
    }
    x.vy += (turn - x.vy) * min(1, 2 * dt); x.fly += (want - x.fly) * min(1, 1.2 * dt);
    const dyaw = x.vy * dt, ox = e.pos.x, oz = e.pos.z, oy = e.pos.y;
    e.yaw += dyaw;
    const nx = e.pos.x - sin(e.yaw) * x.fly * dt, nz = e.pos.z - cos(e.yaw) * x.fly * dt;
    if (this.open(nx - sin(e.yaw) * 4, nz - cos(e.yaw) * 4)) { e.pos.x = nx; e.pos.z = nz; } else x.fly = 0;
    e.pos.y += ((up ? deep : t.level - 9) - e.pos.y) * min(1, (up ? 1.4 : 0.35) * dt);
    if (!up && e.pos.y < t.level - 5) e.dead = true;
    e.vel.x = e.vel.y = e.vel.z = 0; e.onGround = true; e.visYaw = e.yaw;
    if (p) this.board(e, p, dyaw, ox, oy, oz, up);
    const s = e.age * (0.9 + x.fly * 0.25);
    e.mesh.position.set(e.pos.x, e.pos.y, e.pos.z);
    e.mesh.rotation.set(sin(s) * 0.02, e.yaw, -x.vy * 0.08);
    J.tail.rotation.x = sin(s) * 0.16; J.tail2.rotation.x = sin(s - 0.9) * 0.3; J.finL.rotation.z = J.finL.r0.z + sin(s * 0.8) * 0.18; J.finR.rotation.z = J.finR.r0.z - sin(s * 0.8) * 0.18;
    J.jaw.rotation.x = -max(0, sin(e.age * 0.4)) * 0.1;
    if (up && random() < dt * (3 + x.fly * 4)) particles.ember(e.pos.x - sin(e.yaw) * 5 + (random() - 0.5) * 4, t.level + 0.1, e.pos.z - cos(e.yaw) * 5 + (random() - 0.5) * 4, 2);
    if (x.cool <= 0) { x.cool = 16 + random() * 14; this.h.audio.play('goatHorn', this.vol(e) * 0.5); for (let i = 0; i < 10; i++) particles.ember(e.pos.x - sin(e.yaw) * 3.4, e.pos.y + 2.6, e.pos.z - cos(e.yaw) * 3.4, 6); }
  }
  /** Standing on its back: carried along and turned with it. */
  private board(e: Entity, p: Player, dyaw: number, ox: number, oy: number, oz: number, up: boolean): void {
    const was = this.aboard === e, top0 = oy + 2.46, dx = p.pos.x - ox, dz = p.pos.z - oz, c = cos(e.yaw), s = sin(e.yaw), lx = dx * c - dz * s, lz = dx * s + dz * c;
    const over = abs(lx) < 1.75 && lz > -4.5 && lz < 3.2 && !p.dead && !p.flying && !p.riding && up;
    if (!over || p.vel.y > 0.3 || p.pos.y < top0 - 0.9 || p.pos.y > top0 + (was ? 0.5 : 0.25)) { if (was && (!over || p.pos.y > top0 + 2.5)) this.aboard = null; if (!(was && over)) return; }
    this.aboard = e;
    const a = dyaw, ca = cos(a), sa = sin(a), rx = dx * ca + dz * sa, rz = -dx * sa + dz * ca, nx = e.pos.x + rx, nz = e.pos.z + rz;
    if (!isSolid(this.h.world.getBlock(floor(nx), floor(p.pos.y + 0.5), floor(nz)))) { p.pos.x = nx; p.pos.z = nz; }
    if (p.vel.y > 0.3) return; // (jumping: comes down on it again)
    if (p.pos.y <= e.pos.y + 2.46 + 0.5) { p.pos.y = e.pos.y + 2.46; p.vel.y = 0; p.onGround = true; p.clearFall(); }
  }

  // --- the guard ----------------------------------------------------------------------------

  private guard(e: Entity, dt: number, p: PlayerLike, J: Joints): void {
    const x = e.mx, d = this.hunts(e, p, 13), y0 = e.yaw;
    let raise = 0;
    if (d >= 0) {
      e.state = 'chase';
      const dx = p.pos.x - e.pos.x, dz = p.pos.z - e.pos.z, to = atan2(-dx, -dz), a = atan2(sin(to - y0), cos(to - y0));
      const hold = x.act === 'blow' || d < 1.9;
      this.walk(e, dt, hold ? 0 : dx, hold ? 0 : dz, x.act === 'tired' ? 0 : e.moveSpeed);
      // heavy: it turns slower than you can walk round it
      e.yaw = y0 + max(-1, min(1, a)) * (x.act === 'blow' || x.act === 'tired' ? 0.25 : 1.5) * dt; e.visYaw = e.yaw;
      if (x.act === '' && d < 2.7 && abs(a) < 0.7 && x.cool <= 0) { x.act = 'blow'; x.actT = 0.75; this.say(e); }
      if (x.act === 'blow') {
        raise = min(1, (0.75 - x.actT) * 3);
        if (x.actT <= 0) { x.act = 'tired'; x.actT = 0.9; x.cool = 1.8; if (abs(a) < 0.9) this.hit(e, p, 7, 3, 5); this.h.audio.play('smith', this.vol(e)); for (let i = 0; i < 8; i++) particles.ember(e.pos.x - sin(e.yaw) * 1.8, e.pos.y + 0.2, e.pos.z - cos(e.yaw) * 1.8, 3); }
      } else if (x.act === 'tired') { raise = -0.4; if (x.actT <= 0) x.act = ''; }
    } else { e.state = 'idle'; x.act = ''; this.roam(e, dt, e.moveSpeed * 0.5); }
    const s = sin(e.walkCycle * 3) * min(1, hypot(e.vel.x, e.vel.z));
    J.legL.rotation.x = s * 0.55; J.legR.rotation.x = -s * 0.55; J.body.rotation.x = raise > 0 ? 0.12 * raise : raise * 0.5;
    J.armR.rotation.x += ((raise > 0 ? raise * 2.5 : raise < 0 ? 0.9 : 0.1 - s * 0.2) - J.armR.rotation.x) * min(1, (raise < 0 ? 26 : 9) * dt);
    J.armL.rotation.x = d >= 0 ? 0.3 : 0.05 + s * 0.1; J.head.rotation.y = sin(e.age * 0.6) * (d >= 0 ? 0 : 0.3);
  }

  // --- blows, hands, loot ---------------------------------------------------------------------

  /** What a blow of `dmg` from (kx, kz) really does (0 = turned aside). */
  armor(e: Entity, dmg: number, kx: number, kz: number, by: Entity | Player | undefined): number {
    const x = e.mx;
    if (!by || e.tamed) return dmg;
    if (e.kind === 'shellcrab') {
      if (x.bent) { x.act = 'flip'; x.actT = 6; this.h.audio.play('hit', this.vol(e)); return 0; } // (busy eating, it is over at a touch)
      if (x.act === 'flip') return dmg * 1.6;
      if (x.act !== 'leap' && x.act !== 'coil') { x.act = 'hide'; x.actT = 1.1; x.cool = min(x.cool, 0.4); }
      this.clank(e); return 0;
    }
    if (e.kind === 'hornstove') return x.act === 'stun' ? dmg * 2 : dmg;
    if (e.kind === 'forge_guard') {
      // (kx, kz) points the way the blow pushes: against its facing = from the front
      const l = hypot(kx, kz) || 1, front = -(kx * -sin(e.yaw) + kz * -cos(e.yaw)) / l;
      if (front > 0.15) { this.clank(e); return 0; }
      return dmg * 1.5;
    }
    return dmg;
  }
  private clank(e: Entity): void {
    this.h.audio.play('arrowHit', this.vol(e)); this.h.audio.play('plateOn', this.vol(e));
    particles.crit(e.pos.x, e.pos.y + e.box.h * 0.7, e.pos.z);
  }

  onHurt(e: Entity, byPlayer: boolean): boolean {
    if (e.pet) return true;
    const x = e.mx;
    if (byPlayer && TIDE_STATS[e.kind as TideKind].hostile) e.angryT = 15;
    if (e.kind === 'lampwick' && x.act !== 'out') { x.act = 'out'; x.actT = 5; e.vel.y = 0; this.h.spawnSmoke(e.pos.x, e.pos.y + 1.2, e.pos.z, 6); this.h.audio.play('fizz', this.vol(e)); }
    else if (e.kind === 'charcoal_trader' && byPlayer) for (const o of this.h.mobList) if (o.kind === e.kind && !o.dead && hypot(o.pos.x - e.pos.x, o.pos.z - e.pos.z) < 14) { if (o.angryT <= 0) this.h.spawnAngry(o.pos.x, o.pos.y + 2.1, o.pos.z); o.angryT = 20; }
    if (e.kind === 'ash_fox' && x.act === '') { x.act = 'away'; x.actT = 6; }
    if (e.kind === 'bone_whale') { e.vel.x = e.vel.y = e.vel.z = 0; }
    return true;
  }

  /** Half-second thoughts that need no frame rate: who has wandered too far. */
  tick(e: Entity, d: number): boolean {
    if (e.pet) return false;
    if (d > (e.kind === 'bone_whale' ? 90 : 60) && !e.tamed && !e.kept && !e.ridden) e.dead = true;
    e.hp = min(e.hp, TIDE_STATS[e.kind as TideKind].hp);
    return true;
  }

  interact(e: Entity): 'mount' | 'trade' | null | undefined {
    if (e.kind === 'wavestrider') { e.kept = true; return 'mount'; }
    if (e.kind === 'charcoal_trader') {
      if (e.angryT > 0) return null;
      if (!e.trades.length) {
        const pool = WARES.map((w): [number, number, number, number] => [idOf(w[0]), w[1], idOf(w[2]), w[3]]).filter((w) => w[0] > 0 && w[2] > 0);
        for (let i = 0; i < 4 && pool.length; i++) { const [a, n, b, k] = pool.splice(floor(random() * pool.length), 1)[0]; e.trades.push({ give: a, giveCount: n, get: b, getCount: k, uses: 0, max: 8 }); }
      }
      return 'trade';
    }
    return undefined;
  }
  label(e: Entity): Interaction | undefined { return e.kind === 'wavestrider' && !e.ridden ? 'Ride' : e.kind === 'charcoal_trader' && e.angryT <= 0 ? 'Trade' : undefined; }

  // --- where they turn up ------------------------------------------------------------------------

  /** One try a tick (EntityManager.trySpawn), `n` creatures being about already. */
  spawn(n: number): void {
    const p = this.h.player, w = this.h.world, t = w.tide;
    if (!p || !t) return;
    let whales = 0, striders = 0;
    for (const e of this.h.mobList) { if (e.kind === 'bone_whale') whales++; else if (e.kind === 'wavestrider' && !e.ridden) striders++; }
    const a = random() * PI * 2, r = 14 + random() * 22, x = floor(p.pos.x + cos(a) * r), z = floor(p.pos.z + sin(a) * r);
    if (!whales && t.phase === 'high' && t.left > 40) {
      const wx = floor(p.pos.x + cos(a) * (r + 10)), wz = floor(p.pos.z + sin(a) * (r + 10));
      if (w.getChunk(wx >> 4, wz >> 4)?.ready) { let ok = true; for (let k = 0; k < 8 && ok; k++) ok = this.open(wx + cos(k * 0.785) * 7, wz + sin(k * 0.785) * 7); if (ok) { const e = this.h.spawnMob('bone_whale' as MobKind, wx, t.level - 8, wz); e.shadow && (e.shadow.visible = false); return; } }
    }
    if (n >= CAP || random() > 0.6 || !w.getChunk(x >> 4, z >> 4)?.ready) return;
    const lava = this.surface(x + 0.5, t.level - 0.4, z + 0.5);
    if (lava === t.level && w.getBlock(x, t.top, z) === B.LAVA) { if (striders < 3 && random() < 0.35 && w.getBlock(x, t.top + 2, z) === B.AIR) this.h.spawnMob('wavestrider' as MobKind, x + 0.5, t.level, z + 0.5); return; }
    const py = floor(p.pos.y);
    for (let y = py + 9; y > py - 12; y--) {
      if (y < LOW_Y + 1) return;
      const id = w.getBlock(x, y - 1, z);
      if (!isSolid(id) || id === N.CRUST || w.getBlock(x, y, z) !== B.AIR || w.getBlock(x, y + 1, z) !== B.AIR || w.getBlock(x, y + 2, z) !== B.AIR) continue;
      if (y < DRY_Y && (t.phase !== 'low' || t.left < 60)) return;
      if (w.anyTorchNear(x, y, z, 7)) return;
      const g = w.generator.nether as LandGen, city = cityNear(g, x, z);
      const list = TABLE[city ? city.kind : y < DRY_Y ? 'flats' : g.placeAt(x, z)];
      let q = random() * list.reduce((s, k) => s + k[1], 0), pick = list[0];
      for (const k of list) { q -= k[1]; if (q <= 0) { pick = k; break; } }
      let same = 0; for (const e of this.h.mobList) if (e.kind === pick[0]) same++;
      if (same >= (FEW[pick[0]] ?? 5)) return;
      const c = pick[2] + floor(random() * (pick[3] - pick[2] + 1));
      for (let i = 0; i < c; i++) {
        const X = x + (i ? floor(random() * 5) - 2 : 0), Z = z + (i ? floor(random() * 5) - 2 : 0);
        if (i && (!isSolid(w.getBlock(X, y - 1, Z)) || w.getBlock(X, y, Z) !== B.AIR || w.getBlock(X, y + 1, Z) !== B.AIR)) continue;
        const e = this.h.spawnMob(pick[0] as MobKind, X + 0.5, y + (pick[0] === 'lampwick' ? 2 : 0), Z + 0.5);
        if (pick[0] === 'lampwick' && isSolid(w.getBlock(X, y + 2, Z))) e.pos.y = y;
        if (pick[0] === 'ash_fox') e.mx.cool = 6 + random() * 10;
      }
      return;
    }
  }
}

/** no more of these about at once */
const FEW: Partial<Record<TideKind, number>> = { hornstove: 3, ash_fox: 2, forge_guard: 4 };
const TURNS = [0.6, -0.6, 1.2, -1.2, 1.9, -1.9, 2.7, PI];
const VOICE: Record<TideKind, string> = { lampwick: 'blaze', shellcrab: 'magma_cube', hornstove: 'hoglin', charcoal_trader: 'piglin', wavestrider: 'strider', ash_fox: 'fox', bone_whale: 'dolphin', forge_guard: 'stone_guardian' };
const idOf = (v: number | string): number => (typeof v === 'number' ? v : registryId(v));
/** Four legs trotting: diagonal pairs together. */
function legs(J: Joints, w: number, k: number): void {
  const s = sin(w) * k; J.legFL.rotation.x = s; J.legBR.rotation.x = s; J.legFR.rotation.x = -s; J.legBL.rotation.x = -s;
}
