// How the ten night beasts hunt. Each has one thing it does that the others don't, shows it before it does it,
// and leaves an opening after. What it is at travels as MobX.move, so a friend sees the same warning.
//   zombie      hops in, squats, and springs at where you stand; then it has to get its foot under it again
//   husk        turns slowly and only hurts what is in front of its eyes
//   drowned     coils its neck, shoots its head out along one line and drags you in
//   slime       heaves up and drops flat all round; be further off, or in the air
//   creeper     comes round your side, lit it still trots after you, then plants itself; a blow sets the spark back
//   spider      darts, stops, darts; rears, stabs, springs off
//   cave_spider is a coin: it tips up on its edge, rolls straight at you and past, and has to come to rest
//   skeleton    shoots at where you stood when its ember flared
//   stray       three in a fan, and away in one bound if you get near
//   phantom     hangs still and cries, stoops at one spot, and passes low
import type { Entity, PlayerLike } from '../EntityManager';
import type { World } from '../World';
import { particles } from '../gfx/Particles';

const { sin, cos, abs, max, min, hypot, atan2, random } = Math;
const G = 32;
/** seconds each move lasts */
export const MOVES: Record<string, Record<string, number>> = {
  zombie: { notice: 0.5, crouch: 0.55, leap: 0.9, rest: 0.85, back: 0.6 },
  husk: { notice: 0.6, glare: 0.85, gaze: 0.25, rest: 0.9 },
  drowned: { notice: 0.4, coil: 0.6, reach: 0.26, slack: 0.75 },
  slime: { swell: 0.75, rest: 1.0 },
  creeper: { notice: 0.5 },
  spider: { dart: 0.5, still: 0.42, rear: 0.45, stab: 0.34, back: 0.6 },
  cave_spider: { tip: 0.55, roll: 1.15, settle: 1.05, away: 0.8 },
  skeleton: { draw: 0.8, lock: 0.35, back: 0.55 },
  stray: { notice: 0.5, draw: 0.9, lock: 0.45, bound: 0.9, rest: 0.45 },
  phantom: { cry: 0.8, stoop: 0.95, skim: 1.05 },
};
export const NIGHT = new Set(Object.keys(MOVES));
/** the moves that come before a blow: heard as well as seen */
const CUES = new Set(['notice', 'crouch', 'glare', 'coil', 'swell', 'rear', 'cry', 'tip']);

export interface Mark { x: number; y: number; z: number; w: number; h: number }
interface Host {
  world: World;
  player: PlayerLike | null;
  audio: { mobSound(kind: string, vol: number, variant?: 'idle' | 'hurt' | 'death'): void };
  /** a blow lands on what it is after; kb < 0 pulls */
  nightHit(e: Entity, dmg: number, dx: number, dz: number, kb: number, fx?: [string, number]): void;
  shootArrow(shooter: string, x: number, y: number, z: number, dx: number, dy: number, dz: number, speed: number, dmg: number): Entity;
  spawnTorchFlame(x: number, y: number, z: number): void;
  spawnSmoke(x: number, y: number, z: number, n: number): void;
}
const turnTo = (a: number, b: number): number => atan2(sin(b - a), cos(b - a));

export class NightHunt {
  /** where it wants to go, and how fast */
  wx = 0; wz = 0; sp = 0;
  constructor(private h: Host) {}

  begin(e: Entity, move: string, secs = MOVES[e.kind as string]?.[move] ?? 0.5): void {
    const x = e.mx;
    x.move = move; x.moveT = x.moveD = secs; x.landed = x.set = false;
    if (CUES.has(move)) this.cue(e);
  }
  private cue(e: Entity): void {
    e.mx.voice = 0.45;
    const p = this.h.player; if (!p) return;
    const v = 1 - hypot(p.pos.x - e.pos.x, p.pos.z - e.pos.z) / 20;
    if (v > 0) this.h.audio.mobSound(e.kind as string, v * 0.75, 'idle');
  }
  /** off the trail: it forgets what it was doing */
  calm(e: Entity, dt: number): void { const x = e.mx; x.move = ''; x.seen -= dt; }

  private launch(e: Entity, ux: number, uz: number, dist: number, vy: number): void {
    const v = dist / (2 * vy / G), x = e.mx;
    x.lx = ux; x.lz = uz; x.ls = v;
    e.vel.x = ux * v; e.vel.z = uz * v; e.vel.y = vy; e.onGround = false;
  }
  private clear(e: Entity, q: Mark, up = 1.3): boolean {
    const x = e.pos.x, y = e.pos.y + min(up, e.box.h * 0.8), z = e.pos.z, dx = q.x - x, dy = q.y + q.h * 0.6 - y, dz = q.z - z, d = hypot(dx, dy, dz) || 1;
    return !this.h.world.raycast(x, y, z, dx / d, dy / d, dz / d, d);
  }

  /** One frame of the hunt. False: the common chase and the common blow will do. */
  drive(e: Entity, dt: number, q: Mark, p: PlayerLike | null): boolean {
    const x = e.mx, kind = e.kind as string;
    if (kind === 'slime' && e.variant === 0) return false; // the small ones only bump
    const dx = q.x - e.pos.x, dz = q.z - e.pos.z, dy = q.y - e.pos.y, d = hypot(dx, dz) || 1e-3, ux = dx / d, uz = dz / d;
    const T = MOVES[kind];
    if (x.seen <= 0 && T.notice) this.begin(e, 'notice');
    x.seen = 6;
    x.hunt -= dt; x.dodge -= dt; x.moveT -= dt;
    const over = x.move !== '' && x.moveT <= 0, air = (): boolean => !(e.onGround && x.moveT < x.moveD - 0.12);
    this.wx = this.wz = 0; this.sp = e.moveSpeed;
    const go = (k: number, ax = ux, az = uz): void => { this.wx = ax; this.wz = az; this.sp = e.moveSpeed * k; };
    const fly = (): void => { this.wx = x.lx; this.wz = x.lz; this.sp = x.ls; };
    const done = (next = ''): void => { if (next) this.begin(e, next); else x.move = ''; };
    /** the last moment of a warning: from here on it goes for where you are now */
    const aim = (left: number): void => { if (!x.set && x.moveT <= left) { x.set = true; x.lx = ux; x.lz = uz; x.ls = d; } };
    const near = d < e.box.w * 0.5 + 0.45;
    let face = true;
    if (x.move === 'notice') { if (over) done(); }
    else switch (kind) {
      case 'zombie':
        if (x.move === 'crouch') { aim(0.18); face = !x.set; if (over) { this.launch(e, x.lx, x.lz, max(0.8, min(4.6, x.ls - 0.35)), 8); done('leap'); } }
        else if (x.move === 'leap') {
          fly(); face = false;
          if (!x.landed && d < 1.3 && abs(dy) < 1.9) { x.landed = true; e.swingT = 0.3; this.h.nightHit(e, 5, x.lx, x.lz, 6); }
          if (over || !air()) { e.vel.x *= 0.3; e.vel.z *= 0.3; done('rest'); }
        } else if (x.move === 'rest') {
          face = false; if (!over) break;
          x.hunt = 0.25; done();
          if (d < 2.1) { this.launch(e, -ux, -uz, 2.3, 6); done('back'); } // kicks itself off again
        } else if (x.move === 'back') { fly(); if (over || !air()) done(); }
        else {
          if (!near) go(0.5 + 0.95 * abs(sin(e.walkCycle * 0.62)));
          if (d < 4.3 && x.hunt <= 0 && e.onGround && abs(dy) < 1.7) done('crouch');
        }
        break;
      case 'husk': {
        face = false;
        const off = turnTo(e.yaw, atan2(-dx, -dz)), rate = x.move === 'glare' ? 0.55 : x.move ? 0 : 1.7;
        e.yaw += max(-rate * dt, min(rate * dt, off));
        if (x.move === 'glare') {
          if (!over) break;
          const fx = -sin(e.yaw), fz = -cos(e.yaw);
          for (let i = 1; i < 5; i++) this.h.spawnTorchFlame(e.pos.x + fx * i * 0.95, e.pos.y + 1.35 - i * 0.05, e.pos.z + fz * i * 0.95);
          if (abs(off) < 0.5 && d < 4.3 && abs(dy) < 2.2 && this.clear(e, q)) this.h.nightHit(e, 5, dx, dz, 3, ['hunger', 8]);
          done('gaze');
        } else if (x.move === 'gaze') { if (over) done('rest'); }
        else if (x.move === 'rest') { if (over) { done(); x.hunt = 0.3; } }
        else {
          if (!near) go(abs(off) > 1.1 ? 0.3 : 0.95, -sin(e.yaw), -cos(e.yaw));
          if (d < 3.5 && abs(off) < 0.35 && x.hunt <= 0 && abs(dy) < 2.2) done('glare');
        }
        break;
      }
      case 'drowned':
        face = x.move !== 'reach' && x.move !== 'slack';
        if (!this.neck(e, dx, dy, dz, d, over) && !near) { const s = sin(e.age * 2.3 + x.seed) * 0.5; go(1, ux - uz * s, uz + ux * s); }
        break;
      case 'slime': {
        const R = e.box.w * 0.5 + 1.25;
        if (x.move === 'swell') {
          if (!over) break;
          particles.goo(e.pos.x, e.pos.y + 0.1, e.pos.z, 10 + e.variant * 6, e.box.w * 1.7);
          if (d < R && dy < 0.55 && dy > -1.5) this.h.nightHit(e, e.variant * 2 + 1, dx, dz, 7);
          done('rest');
        } else if (x.move === 'rest') { if (over) { done(); x.hunt = 0.5; } }
        else { if (!near) go(1); if (d < R - 0.25 && x.hunt <= 0 && e.onGround) done('swell'); }
        break;
      }
      case 'creeper': {
        // not straight at you: round to your side first
        const s = d > 4 && d < 13 ? (x.seed > 50 ? 0.75 : -0.75) : 0;
        if (!near) go(1.15, ux * cos(s) - uz * sin(s), uz * cos(s) + ux * sin(s));
        break;
      }
      case 'spider':
        if (x.move === 'dart') { face = false; fly(); if (over) done('still'); if (d < 2) done('still'); }
        else if (x.move === 'rear') { aim(0.16); face = !x.set; if (over) { this.launch(e, x.lx, x.lz, max(0.4, min(2.4, x.ls - 0.6)), 4); done('stab'); } }
        else if (x.move === 'stab') {
          fly(); face = false;
          if (!x.landed && x.moveT < x.moveD * 0.6 && d < 1.5 && abs(dx * x.lz - dz * x.lx) < 0.75 && abs(dy) < 1.8) { x.landed = true; e.swingT = 0.3; this.h.nightHit(e, 4, dx, dz, 4); }
          if (over) { this.launch(e, -ux, -uz, 3.3, 6); done('back'); }
        } else if (x.move === 'back') { fly(); if (over || !air()) done('still'); }
        else if (x.move === '' || over) {
          if (d < 2.7 && abs(dy) < 1.8) done('rear');
          else { const s = (random() - 0.5) * (d > 4 ? 1.5 : 0.5); x.lx = ux * cos(s) - uz * sin(s); x.lz = uz * cos(s) + ux * sin(s); x.ls = e.moveSpeed * 2; e.yaw = atan2(-x.lx, -x.lz); done('dart'); }
        }
        break;
      case 'cave_spider':
        if (x.move === 'tip') { aim(0.16); face = !x.set; if (over) { e.yaw = atan2(-x.lx, -x.lz); done('roll'); } }
        else if (x.move === 'roll') {
          face = false; this.wx = x.lx; this.wz = x.lz; this.sp = 8.2;
          if (!x.landed && d < 1.05 && abs(dy) < 1.7) { x.landed = true; this.h.nightHit(e, 3, x.lx, x.lz, 4, ['poison', 5]); }
          const past = dx * x.lx + dz * x.lz < -2.6, stuck = x.moveT < x.moveD - 0.25 && hypot(e.vel.x, e.vel.z) < 2.5;
          if (over || past || stuck) { e.vel.x *= 0.25; e.vel.z *= 0.25; done('settle'); }
        } else if (x.move === 'settle') { face = false; if (over) { done(); x.hunt = 0.7; } }
        else if (x.move === 'away') { go(1.6, -ux, -uz); e.yaw = atan2(ux, uz); face = false; if (over) { done(); x.hunt = 0.2; } }
        else {
          if (!near) go(1);
          if (d < 2.8 && x.hunt <= 0) done('away'); // it needs a run-up
          else if (d < 8 && x.hunt <= 0 && e.onGround && abs(dy) < 1.6 && this.clear(e, q, 0.5)) done('tip');
        }
        break;
      case 'skeleton': case 'stray': this.archer(e, q, dx, dz, d, ux, uz, over, air, go, fly, done); face = x.move !== 'back' && x.move !== 'bound'; break;
      default: return false;
    }
    if (face) e.yaw = atan2(-dx, -dz);
    return true;
  }

  private archer(e: Entity, q: Mark, dx: number, dz: number, d: number, ux: number, uz: number, over: boolean, air: () => boolean,
    go: (k: number, ax?: number, az?: number) => void, fly: () => void, done: (next?: string) => void): void {
    const x = e.mx, deer = e.kind === 'stray';
    if (x.move === 'draw') {
      if (!over) return;
      x.gx = q.x; x.gy = q.y + q.h * 0.62; x.gz = q.z; done('lock'); return; // from here on it shoots at that spot
    }
    if (x.move === 'lock') { if (over) { this.loose(e, deer); done(); x.hunt = deer ? 1.5 : 1.05; x.side = -x.side; } return; }
    if (x.move === 'back') { go(2.4, -ux, -uz); if (over) done(); return; }
    if (x.move === 'bound') { fly(); if (over || !air()) done('rest'); return; }
    if (x.move === 'rest') { if (over) done(); return; }
    if (d < (deer ? 5 : 3) && x.dodge <= 0 && e.onGround) {
      x.dodge = deer ? 4 : 3.6;
      if (deer) { e.yaw = atan2(dx, dz); this.launch(e, -ux, -uz, 5.5, 9.5); done('bound'); } else { done('back'); }
      return;
    }
    if (x.hunt <= 0 && d > 2.2 && d < 15 && this.clear(e, q)) { done('draw'); return; }
    // between shots: the one sidles along the bank, the other walks as if you weren't there
    const r = d > 11 ? 1 : d < 5.5 && deer ? -0.6 : 0, s = (x.side ||= x.seed > 50 ? 1 : -1) * (deer ? 0.35 : 0.9), l = hypot(r, s);
    go(deer ? 0.55 : 0.9, (ux * r - uz * s) / l, (uz * r + ux * s) / l);
    if (d > 15) go(1);
  }
  private loose(e: Entity, deer: boolean): void {
    const x = e.mx, X = e.pos.x, Y = e.pos.y + 1.5, Z = e.pos.z, dx = x.gx - X, dy = x.gy - Y, dz = x.gz - Z, d = hypot(dx, dy, dz) || 1;
    const v = deer ? 15 : 22, up = 8 * d / (v * v), a = atan2(dz, dx), f = hypot(dx, dz) / d;
    e.swingT = 0.3;
    for (const k of deer ? [-0.34, 0, 0.34] : [0]) this.h.shootArrow(e.kind as string, X, Y, Z, cos(a + k) * f, dy / d + up, sin(a + k) * f, v, deer ? 2 : 4);
  }

  /** The long neck, on land and under water. True while it must stand for it. */
  neck(e: Entity, dx: number, dy: number, dz: number, d: number, over: boolean): boolean {
    const x = e.mx;
    if (x.move === 'coil') { if (over) { x.lx = dx / (d || 1); x.lz = dz / (d || 1); this.begin(e, 'reach'); } return true; }
    if (x.move === 'reach') {
      if (!x.landed && x.moveT < x.moveD * 0.55) {
        x.landed = true;
        const along = dx * x.lx + dz * x.lz, side = abs(dx * x.lz - dz * x.lx);
        if (along > 0 && along < 3.7 && side < 0.8 && abs(dy) < 2.1) this.h.nightHit(e, 5, dx, dz, -5.5);
      }
      if (over) this.begin(e, 'slack');
      return true;
    }
    if (x.move === 'slack') { if (over) { x.move = ''; x.hunt = 0.55; } return true; }
    if (x.move === '' && d < 3.3 && abs(dy) < 2 && x.hunt <= 0) { this.begin(e, 'coil'); return true; }
    return false;
  }
  /** under water (brain.ts steers): is it busy with its neck? */
  swims(e: Entity, dt: number, dx: number, dy: number, dz: number, d: number): boolean {
    const x = e.mx; x.hunt -= dt; x.moveT -= dt; x.seen = 6;
    if (x.move === 'notice') x.move = '';
    return this.neck(e, dx, dy, dz, d, x.move !== '' && x.moveT <= 0);
  }

  /** the gudiao, in the air: round you, a cry, one stoop, and low past you */
  soar(e: Entity, dt: number, q: Mark, prey: boolean): void {
    const x = e.mx, dx = q.x - e.pos.x, dz = q.z - e.pos.z, d = hypot(dx, dz) || 1, ease = (vx: number, vy: number, vz: number, k: number): void => {
      const s = min(1, k * dt); e.vel.x += (vx - e.vel.x) * s; e.vel.y += (vy - e.vel.y) * s; e.vel.z += (vz - e.vel.z) * s;
    };
    x.moveT -= dt;
    const over = x.moveT <= 0;
    if (x.move === 'cry') {
      ease(0, 0.4, 0, 5); e.yaw = atan2(-dx, -dz);
      if (over) { x.gx = q.x; x.gy = q.y + 0.7; x.gz = q.z; this.begin(e, 'stoop'); }
    } else if (x.move === 'stoop') {
      const ax = x.gx - e.pos.x, ay = x.gy - e.pos.y, az = x.gz - e.pos.z, l = hypot(ax, ay, az) || 1;
      if (!x.landed) { const v = 12.5; ease(ax / l * v, ay / l * v, az / l * v, 9); e.yaw = atan2(-ax, -az); }
      if (!x.landed && prey && d < 1.35 && abs(q.y + 0.9 - e.pos.y) < 1.5) { this.h.nightHit(e, 4, e.vel.x, e.vel.z, 6); x.landed = true; }
      if (over || l < 0.8 || x.landed) { const h = hypot(e.vel.x, e.vel.z) || 1; x.lx = e.vel.x / h; x.lz = e.vel.z / h; this.begin(e, 'skim'); }
    } else if (x.move === 'skim') {
      const k = x.moveT / x.moveD; ease(x.lx * 4.4, (x.gy + 0.35 - e.pos.y) * 3, x.lz * 4.4, 5); e.yaw = atan2(-x.lx, -x.lz);
      if (k < 0.1) { x.move = ''; e.circling = 0; }
    } else {
      // round and round, a little above the lamps
      const s = x.seed > 50 ? 1 : -1, r = max(-0.8, min(0.8, (d - 6.5) * 0.3)), ux = dx / d, uz = dz / d, wx = -uz * s + ux * r, wz = ux * s + uz * r, l = hypot(wx, wz) || 1, v = e.moveSpeed * (d > 14 ? 2 : 1.35);
      ease(wx / l * v, (q.y + 4.6 + sin(e.age * 0.9) * 0.5 - e.pos.y) * 1.2, wz / l * v, 3);
      e.yaw = atan2(-wx, -wz);
      if (e.circling > 3.4 && d < 9 && prey && e.pos.y > q.y + 2.5 && this.clear(e, q, 0)) this.begin(e, 'cry');
    }
  }

  /** A blow has landed on it. */
  struck(e: Entity): void {
    const x = e.mx, m = x.move;
    switch (e.kind as string) {
      case 'zombie': if (m === 'crouch') this.begin(e, 'rest'); break; // knocked off its one foot
      case 'husk': e.vel.x *= 0.35; e.vel.z *= 0.35; e.vel.y = min(e.vel.y, 2.5); break; // it hardly feels it
      case 'slime': e.vel.x *= 0.55; e.vel.z *= 0.55; break;
      case 'creeper': if (e.state === 'fuse') { e.fuseT = min(1.5, e.fuseT + 0.35); this.h.spawnSmoke(e.pos.x, e.pos.y + e.box.h, e.pos.z, 3); } break;
      case 'spider': if (m === 'rear') this.begin(e, 'still', 0.7); break;
      case 'cave_spider': if (m === 'tip' || m === 'roll') this.begin(e, 'settle'); else if (m !== 'settle') this.begin(e, 'away'); break;
      case 'skeleton': case 'stray': if (m === 'draw' || m === 'lock') { x.move = ''; x.hunt = 0.7; } break;
      case 'phantom': if (m) { x.move = ''; e.circling = 0.8; } break;
      default: break;
    }
  }

  /** a friend's copy was told what it is at */
  told(e: Entity, move: string): void {
    if (move === e.mx.move) return;
    if (move && MOVES[e.kind as string]?.[move]) this.begin(e, move); else e.mx.move = '';
  }
}
/** how far through what it is doing, 0..1 */
export const through = (e: Entity): number => min(1, max(0, 1 - e.mx.moveT / (e.mx.moveD || 1)));

