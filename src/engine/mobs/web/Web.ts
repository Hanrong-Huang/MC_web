// Who eats whom, and whose fright starts whose. A hungry fox trails a rabbit,
// creeps up, rushes it, and three times out of four is left looking after it.
// A rabbit that bolts lifts the deer, the deer lift the ducks and frogs, each a
// little later and over less ground; then it is quiet for a while. No blood and
// no bodies: a tuft of fur, and it is carried off. (The tide lands: shore.ts.)
// Runs only for animals this game moves itself; the others are their owner's.

import type { Entity, MobKind } from '../../EntityManager';
import type { Player } from '../../Player';
import type { Host, MobBrain } from '../brain';
import { B, def, hasDef, isSolid } from '../../Blocks';
import { particles } from '../../gfx/Particles';
import { Shore } from './shore';

const { sin, cos, abs, max, min, floor, random, hypot, atan2, PI } = Math;
const PHONE = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

/** thoughts a second for all of them together, and hunts at once */
export const THOUGHTS = PHONE ? 20 : 40, HUNTS = PHONE ? 1 : 2;
/** no animal thinks again sooner than this (s) */
const THINK = 0.5;
/** nothing hunts farther from you than this */
const NEAR = 48;
/** one hunt in this many ends with a catch, and never two within FEAST seconds */
const LUCK = 0.25, FEAST = 300;
/** a fox that has eaten, one that has missed, and the least time between hunts */
const FED = 480, SORE = 55, GAP = 42;
/** with fewer than this many about, they are left alone */
export const FEWEST = 3;
/** how far each link of an alarm reaches, the time between links, and the quiet after it */
const REACH = [22, 18, 12], LINK = 0.5, QUIET = 20;
/** who starts at which link */
const LINKS: Record<string, number> = { rabbit: 0, deer: 1, duck: 2, frog: 2, goat: 2, parrot: 2 };

/** what grows there feeds rabbits, and foxes know it */
const LANDS: Record<string, [rabbits: number, foxes: number, deer: number]> = {
  plains: [4, 1, 3], meadow: [4, 1, 3], flower_forest: [4, 1, 3], forest: [4, 1, 3], birch_forest: [4, 1, 3], autumn_forest: [4, 1, 3],
  taiga: [4, 1, 2], old_growth_taiga: [4, 1, 2], snowy_taiga: [4, 1, 2], snow: [4, 1, 0],
};

type Phase = '' | 'trail' | 'stalk' | 'rush' | 'miss' | 'carry' | 'eat';
/** One hunt under way. Two of these exist, and are used over and over. */
export class Hunt {
  fox: Entity | null = null;
  prey: Entity | null = null;
  phase: Phase = '';
  t = 0;
  /** settled as it starts to run: does it end well for the fox? */
  lucky = false;
  /** the way it is going */
  dx = 0; dz = 0; steer = 0;
  /** how long it has been getting nowhere */
  stuck = 0;
}
/** Somebody about to take fright. */
interface Wake { e: Entity | null; at: number; x: number; z: number; link: number; up: boolean }

/** What happened, for tests and for whoever wants to know. */
export type Scene = 'trail' | 'stalk' | 'rush' | 'miss' | 'catch' | 'freed' | 'alarm' | 'herd' | 'ripple' | 'graze' | 'watch' | 'duel' | 'flip' | 'crab' | 'escape' | 'truce';

export class FoodWeb {
  /** seconds this web has run */
  now = 0;
  /** time of day, 0 sunrise, 0.5 sunset (main.ts) */
  hour = 0.2;
  readonly shore: Shore;
  readonly hunts: Hunt[] = [];
  /** told of every scene as it begins */
  onScene: ((s: Scene, e: Entity) => void) | null = null;
  private left = THOUGHTS / 4;
  private wakes: Wake[] = [];
  private quiet = -1;
  private next = 6;
  private feast = -1e9;
  private seekT = 0;
  private stockT = 3;
  private strand = 0;

  constructor(readonly h: Host, private brain: MobBrain) {
    for (let i = 0; i < HUNTS; i++) this.hunts.push(new Hunt());
    for (let i = 0; i < 24; i++) this.wakes.push({ e: null, at: 0, x: 0, z: 0, link: 0, up: false });
    this.shore = new Shore(this);
  }

  // --- shared ------------------------------------------------------------------------

  /** May one more thought be had now? */
  spend(n = 1): boolean { if (this.left < n) return false; this.left -= n; return true; }
  /** Is it this one's turn to think (at most twice a second)? */
  turn(e: Entity): boolean {
    if (e.mx.think > this.now || !this.spend()) return false;
    e.mx.think = this.now + THINK * (1 + random() * 0.2);
    return true;
  }
  vol(e: Entity): number { const p = this.h.player; return p ? max(0, 1 - hypot(p.pos.x - e.pos.x, p.pos.z - e.pos.z) / 26) * 0.8 : 0; }
  toYou(e: Entity): number { const p = this.h.player; return p && !p.dead ? hypot(p.pos.x - e.pos.x, p.pos.z - e.pos.z) : 1e9; }
  mayFeast(): boolean { return this.now - this.feast > FEAST && random() < LUCK; }
  feasted(): void { this.feast = this.now; }

  /** Wild and grown, and nobody's in any way. */
  wild(e: Entity): boolean {
    return !e.dead && !e.remote && !e.held && !e.lent && !e.pet && !e.tamed && !e.kept && !e.ownerName && !e.baby && !e.ridden && !e.sitting && !e.saddled && !e.sheared && e.loveT <= 0 && e.still <= 0;
  }
  /** Fair game: wild, in the dark of nobody's lamp, not in a village and not shut in. */
  fair(e: Entity): boolean {
    if (!this.wild(e)) return false;
    const { x, y, z } = e.pos;
    if (this.h.world.anyTorchNear(floor(x), floor(y), floor(z), 9)) return false;
    for (const m of this.h.mobList) if (m.kind === 'villager' && abs(m.pos.x - x) < 24 && abs(m.pos.z - z) < 24) return false;
    return !this.penned(e);
  }
  /** How many wild ones of a kind are near you. */
  count(kind: string): number { let n = 0; for (const m of this.h.mobList) if (m.kind === kind && !m.dead && !m.tamed && this.toYou(m) < NEAR + 8) n++; return n; }

  private queue = new Int16Array(3 * 220);
  private seen = new Set<number>();
  /** Could it not walk seven steps away? Then somebody built round it. */
  penned(e: Entity): boolean {
    const w = this.h.world, q = this.queue, seen = this.seen, x0 = floor(e.pos.x), y0 = floor(e.pos.y + 0.1), z0 = floor(e.pos.z), R = 7;
    seen.clear(); seen.add(0);
    q[0] = 0; q[1] = 0; q[2] = 0;
    for (let i = 0, n = 1; i < n; i++) {
      const dx = q[i * 3], dy = q[i * 3 + 1], dz = q[i * 3 + 2];
      if (abs(dx) >= R || abs(dz) >= R) return false;
      for (let k = 0; k < 4; k++) {
        const X = dx + (k === 0 ? 1 : k === 1 ? -1 : 0), Z = dz + (k === 2 ? 1 : k === 3 ? -1 : 0), key = X * 64 + Z;
        if (seen.has(key)) continue;
        const wx = x0 + X, wz = z0 + Z;
        let y = y0 + dy;
        const id = w.getBlock(wx, y, wz);
        if (isSolid(id)) { if (barrier(id) || isSolid(w.getBlock(wx, y + 1, wz))) continue; y++; } else { let d = 0; while (d < 3 && !isSolid(w.getBlock(wx, y - 1, wz))) { y--; d++; } }
        if (n * 3 + 3 > q.length) return false;
        seen.add(key);
        q[n * 3] = X; q[n * 3 + 1] = y - y0; q[n * 3 + 2] = Z; n++;
      }
    }
    return true;
  }

  /** Good running that way: no wall too high, no water, no drop. */
  clear(e: Entity, dx: number, dz: number): boolean {
    const w = this.h.world;
    let y = floor(e.pos.y + 0.1);
    for (let s = 1; s <= 3; s++) {
      const x = floor(e.pos.x + dx * s * 0.9), z = floor(e.pos.z + dz * s * 0.9);
      const id = w.getBlock(x, y, z);
      if (isSolid(id)) { if (barrier(id) || isSolid(w.getBlock(x, y + 1, z))) return false; y++; }
      let d = 0;
      for (; d < 4; d++) { const b = w.getBlock(x, y - 1, z); if (b === B.WATER || b === B.LAVA || b === B.CACTUS) return false; if (isSolid(b)) break; y--; }
      if (d === 4 || w.getBlock(x, y, z) === B.WATER || w.getBlock(x, y, z) === B.LAVA) return false;
    }
    return true;
  }
  /** Turn (dx, dz) to the nearest way that is clear. The answer is in `way`. */
  readonly way = { x: 0, z: 0 };
  steer(e: Entity, dx: number, dz: number): void {
    const l = hypot(dx, dz) || 1, a = atan2(dz, dx), o = e.mx.seed > 50 ? 1 : -1;
    this.way.x = dx / l; this.way.z = dz / l;
    for (let k = 0; k < 8; k++) {
      const u = a + (k + 1 >> 1) * (k % 2 ? 1 : -1) * o * 0.55, x = cos(u), z = sin(u);
      if (this.clear(e, x, z)) { this.way.x = x; this.way.z = z; return; }
    }
  }

  // --- twenty times a second -----------------------------------------------------------

  step(isNight: boolean): void {
    const w = this.h.world, dt = 0.05;
    this.now += dt;
    this.left = min(THOUGHTS / 4, this.left + THOUGHTS * dt);
    if (w.dimension === 'nether') { if (w.tide) this.shore.step(dt); return; }
    if (w.dimension !== 'overworld') return;
    for (const k of this.wakes) if (k.e && k.at <= this.now) this.wake(k);
    if ((this.seekT -= dt) <= 0) { this.seekT = 1; this.seek(isNight); }
  }

  /** How keen they are to hunt: dawn and dusk most, noon least. */
  keen(isNight: boolean): number {
    const d = min(abs(this.hour - 0.5), this.hour, 1 - this.hour); // (from sunset, from sunrise)
    return d < 0.08 ? 1 : isNight ? 0.8 : 0.6;
  }

  private seek(isNight: boolean): void {
    if (this.now < this.next || !this.h.player || this.h.player.dead) return;
    let slot: Hunt | null = null;
    for (const h of this.hunts) if (!h.fox) { slot = h; break; }
    if (!slot || this.count('rabbit') < FEWEST) return;
    for (const f of this.h.mobList) {
      if (f.kind !== 'fox' || !this.wild(f) || f.mx.fed > this.now || f.state === 'flee' || this.busy(f)) continue;
      const you = this.toYou(f);
      if (you < 8 || you > NEAR || !this.turn(f)) continue;
      let best: Entity | null = null, bd = 42;
      for (const r of this.h.mobList) {
        if (r.kind !== 'rabbit' || this.busy(r)) continue;
        const d = hypot(r.pos.x - f.pos.x, r.pos.z - f.pos.z);
        // (rather one you could see it take)
        const far = d + max(0, this.toYou(r) - 24) * 0.7 - (this.company(r) ? 9 : 0);
        if (far < bd && this.toYou(r) < NEAR && abs(r.pos.y - f.pos.y) < 9 && this.fair(r)) { bd = far; best = r; }
      }
      if (!best) continue;
      slot.fox = f; slot.prey = best; slot.lucky = false; slot.steer = 0; slot.stuck = 0;
      this.go(slot, 'trail', 34);
      f.mx.act = ''; f.state = 'wander';
      this.next = this.now + GAP / this.keen(isNight);
      return;
    }
  }
  /** Deer about, who will want to know? */
  private company(r: Entity): boolean { for (const m of this.h.mobList) if (m.kind === 'deer' && hypot(m.pos.x - r.pos.x, m.pos.z - r.pos.z) < REACH[1]) return true; return false; }
  private go(h: Hunt, phase: Phase, t: number): void {
    h.phase = phase; h.t = t;
    if (h.fox && (phase === 'trail' || phase === 'stalk' || phase === 'rush' || phase === 'miss')) this.onScene?.(phase, h.fox);
  }

  /** Is it in a hunt, on either side? */
  busy(e: Entity): boolean { for (const h of this.hunts) if (h.fox === e || h.prey === e) return true; return false; }
  /** Does the web move it now (so that the shared moods leave it be)? */
  leads(e: Entity): boolean { for (const h of this.hunts) if (h.fox === e) return true; return this.shore.leads(e); }

  // --- every frame: the fox ---------------------------------------------------------------

  /** Moves a fox that is hunting. False: it isn't. */
  drive(e: Entity, dt: number, p: Parameters<Host['animateMob']>[2]): boolean {
    let h: Hunt | null = null;
    for (const k of this.hunts) if (k.fox === e) h = k;
    if (!h) return false;
    const r = h.prey!, x = e.mx, q = e.pos, you = this.toYou(e);
    h.t -= dt;
    const gone = r.dead || r.remote || (!r.held && h.phase !== 'miss' && !this.wild(r));
    if (e.dead || !this.wild(e) || gone || e.hurtFlash > 0 || (you < 5.5 && !(p as Player).sneaking) || you < 2.5) { this.end(h, true); return false; }
    let dx = r.pos.x - q.x, dz = r.pos.z - q.z;
    const d = hypot(dx, dz) || 1;
    let sp = 0;
    e.state = 'wander'; e.stateTime = 1; x.act = '';
    switch (h.phase) {
      case 'trail': // nose to the ground, at a trot
        sp = 3;
        h.stuck = hypot(e.vel.x, e.vel.z) < 0.9 ? h.stuck + dt : max(0, h.stuck - dt);
        if (h.stuck > 0.6) { // up against something: round it
          h.stuck = 0; const a = atan2(dz, dx) + (random() < 0.5 ? 1 : -1) * (0.9 + random());
          this.steer(e, cos(a), sin(a)); h.dx = this.way.x; h.dz = this.way.z; h.steer = 1.2 + random();
        }
        if (d < 12) this.go(h, 'stalk', 13); else if (h.t <= 0) { this.end(h); e.mx.fed = this.now + 8; this.next = min(this.next, this.now + 6); return false; } // (no way through)
        break;
      case 'stalk': // belly low, a few steps and a wait
        x.act = 'stalk';
        sp = sin(e.age * 1.5 + x.seed) > -0.35 ? 1.25 : 0;
        if (h.t < 11 && d < 9 && random() < dt * 0.1) this.rush(h); // (it was seen)
        else if (d < 5.5 || h.t <= 0) { if (d < 13) this.rush(h); else { this.end(h); return false; } }
        break;
      case 'rush': {
        e.state = 'chase';
        sp = h.lucky ? 7.6 : max(4.2, 5.6 - (3.6 - h.t) * 0.5);
        if (h.lucky && d < 1.25 && abs(r.pos.y - q.y) < 1.6) { this.take(h); return this.drive(e, dt, p); }
        if (e.onGround && (h.lucky ? d < 2.6 && d > 1.4 : h.t < 0.5)) { e.vel.y = 5.4; if (!h.lucky) { this.go(h, 'miss', 3.6); x.cool = 0; } } // the pounce
        else if (h.t <= 0) this.go(h, 'miss', 3.2);
        this.bolt(r, e, dt);
        break;
      }
      case 'miss': // stands there looking after it
        if (h.t > 3.1 || !e.onGround) sp = 4; else { if (x.cool !== -1) { x.cool = -1; particles.dust(q.x, q.y + 0.1, q.z); } x.act = 'sit'; e.yaw = atan2(-dx, -dz); }
        if (h.t > 2.4) this.bolt(r, e, dt);
        if (h.t <= 0) { this.end(h); return false; }
        break;
      case 'carry': { // off with it, away from you
        const p2 = this.h.player!;
        sp = 3.4; dx = q.x - p2.pos.x; dz = q.z - p2.pos.z;
        if (h.t <= 0 || you > 34) this.go(h, 'eat', 3.2);
        break;
      }
      case 'eat':
        x.act = 'sniff';
        if (random() < dt * 3) this.tuft(r, 2);
        if (h.t <= 0) { this.tuft(r, 5); r.held = false; r.dead = true; x.fed = this.now + FED; this.next = max(this.next, this.now + GAP); h.prey = null; h.fox = null; h.phase = ''; return false; }
        break;
    }
    if (sp > 0 && (h.steer -= dt) <= 0) {
      h.steer = h.phase === 'rush' ? 0.12 : 0.3;
      this.steer(e, dx, dz); h.dx = this.way.x; h.dz = this.way.z;
    }
    if (sp > 0) e.yaw = atan2(-h.dx, -h.dz);
    this.h.tintMob(e);
    const res = this.h.applyGroundMove(e, dt, sp ? h.dx : 0, sp ? h.dz : 0, sp);
    if ((res.hitX || res.hitZ) && e.onGround && sp) e.vel.y = 8.9;
    this.h.animateMob(e, dt, p);
    this.h.placeMob(e, dt);
    if (r.held) this.mouth(e, r);
    return true;
  }

  private rush(h: Hunt): void {
    h.lucky = this.mayFeast();
    this.go(h, 'rush', h.lucky ? 5 : 2.4 + random() * 1.3);
    h.steer = 0;
    this.h.audio.mobSound('fox', this.vol(h.fox!) * 0.7, 'idle');
    this.alarm(h.prey!, h.fox!.pos.x, h.fox!.pos.z);
    this.flee(h.prey!, h.fox!.pos.x, h.fox!.pos.z, 1.5);
  }
  /** The one it is after jinks this way and that. */
  private bolt(r: Entity, from: Entity, dt: number): void {
    r.state = 'flee'; r.stateTime = max(r.stateTime, 0.6);
    if ((r.mx.retarget -= dt) > 0) return;
    r.mx.retarget = 0.3 + random() * 0.25;
    const jink = (random() - 0.5) * 1.5, dx = r.pos.x - from.pos.x, dz = r.pos.z - from.pos.z, c = cos(jink), s = sin(jink);
    this.steer(r, dx * c - dz * s, dx * s + dz * c);
    r.yaw = atan2(-this.way.x, -this.way.z);
  }
  private take(h: Hunt): void {
    const r = h.prey!;
    this.tuft(r, 14);
    r.held = true; r.vel.x = r.vel.y = r.vel.z = 0; r.state = 'idle';
    if (r.shadow) r.shadow.visible = false;
    this.feasted();
    this.go(h, 'carry', 9 + random() * 4);
    this.onScene?.('catch', h.fox!);
  }
  private tuft(r: Entity, n: number): void {
    const c = FUR[r.variant] ?? FUR[0];
    particles.chips(r.pos.x, r.pos.y + 0.3, r.pos.z, n, c, 1.3);
    if (n > 6) { this.h.spawnPoof(r.pos.x, r.pos.y, r.pos.z); }
  }
  /** Across its jaws. */
  private mouth(e: Entity, r: Entity): void {
    const s = sin(e.visYaw), c = cos(e.visYaw), low = e.mx.act === 'sniff' ? 0.16 : 0;
    r.pos.x = e.pos.x - s * 0.62; r.pos.z = e.pos.z - c * 0.62; r.pos.y = e.pos.y + 0.2 - low + abs(sin(e.walkCycle)) * 0.03;
    r.yaw = r.visYaw = e.visYaw + PI / 2;
    r.mesh.position.set(r.pos.x, r.pos.y, r.pos.z);
    r.mesh.rotation.set(0, r.yaw, 0.25);
    r.mesh.visible = e.mesh.visible; r.mesh.userData.still = e.mesh.userData.still; // (seen when the fox is)
  }

  /** Over, one way or another. What it was carrying gets up and runs. */
  end(h: Hunt, scared = false): void {
    const f = h.fox, r = h.prey;
    if (f) {
      f.mx.act = ''; f.mx.cool = 2; f.state = 'idle'; f.stateTime = 1;
      f.mx.fed = this.now + SORE * (0.7 + random() * 0.6);
      if (scared && !f.dead && !f.remote) { const p = this.h.player; if (p && this.toYou(f) < 9) this.flee(f, p.pos.x, p.pos.z, 2); }
    }
    if (r?.held) {
      r.held = false;
      if (!r.dead && !r.remote) {
        if (r.shadow) r.shadow.visible = true;
        r.mesh.rotation.z = 0;
        if (f) { r.pos.y = f.pos.y + 0.05; if (isSolid(this.h.world.getBlock(floor(r.pos.x), floor(r.pos.y + 0.2), floor(r.pos.z)))) { r.pos.x = f.pos.x; r.pos.z = f.pos.z; } this.flee(r, f.pos.x, f.pos.z, 3); }
        r.vel.y = 5;
        this.onScene?.('freed', r);
      }
    }
    h.fox = h.prey = null; h.phase = '';
  }

  // --- alarms -------------------------------------------------------------------------------

  /** Something frightened `e`: whoever is near takes it from there. */
  alarm(e: Entity, x: number, z: number): void {
    const link = LINKS[e.kind as string];
    if (link === undefined || link > 1 || this.now < this.quiet || this.h.world.dimension !== 'overworld') return;
    this.quiet = this.now + QUIET;
    this.onScene?.('alarm', e);
    if (link === 0) this.pass(e, x, z, 0, 0.12);
    this.pass(e, e.pos.x, e.pos.z, link + (link === 0 ? 1 : 0), LINK);
  }
  /** Those of one link round `e` will start, one after another. */
  private pass(e: Entity, x: number, z: number, link: number, wait: number): void {
    if (link > 2) return;
    let k = 0;
    for (const m of this.h.mobList) {
      if (m === e || LINKS[m.kind as string] !== link || m.dead || m.remote || m.tamed || m.held || m.ridden || m.sitting || m.state === 'flee' || this.leads(m)) continue;
      const d = hypot(m.pos.x - e.pos.x, m.pos.z - e.pos.z);
      if (d > REACH[link] || abs(m.pos.y - e.pos.y) > 7) continue;
      let w: Wake | null = null;
      for (const o of this.wakes) { if (o.e === m) { w = null; break; } if (!o.e) w = o; }
      if (!w) continue;
      w.e = m; w.x = x; w.z = z; w.link = link; w.up = link > 0; // (raises its head first)
      w.at = this.now + wait * (0.7 + d / REACH[link] * 0.5) + (link === 1 ? k * 0.16 : random() * 0.2);
      k++;
    }
  }
  private wake(k: Wake): void {
    const e = k.e!;
    if (e.dead || e.remote || e.held || e.tamed || this.leads(e)) { k.e = null; return; }
    if (k.up) {
      k.up = false; k.at = this.now + 0.32;
      e.mx.act = 'still'; e.mx.actT = 0.5; e.grazeT = 0; e.state = 'idle'; e.stateTime = 0.6;
      if (e.kind !== 'parrot') e.yaw = atan2(e.pos.x - k.x, e.pos.z - k.z);
      return;
    }
    k.e = null;
    this.flee(e, k.x, k.z, k.link === 1 ? 2.6 + random() : 1.6 + random() * 0.8);
    if (k.link === 1) { this.onScene?.('herd', e); this.pass(e, e.pos.x, e.pos.z, 2, LINK); } else if (k.link === 2) this.onScene?.('ripple', e);
  }
  /** Off, away from (x, z), over good ground. */
  flee(e: Entity, x: number, z: number, secs: number): void {
    const a = (random() - 0.5) * 0.8, dx = e.pos.x - x, dz = e.pos.z - z, c = cos(a), s = sin(a);
    e.mx.act = ''; e.grazeT = 0;
    e.state = 'flee'; e.stateTime = secs;
    if (e.kind === 'duck' && !e.mx.wet) { // to the water, if there is any
      for (let k = 0; k < 8; k++) { const u = k * 0.785, X = e.pos.x + cos(u) * 5, Z = e.pos.z + sin(u) * 5; if (this.brain.watery(X, e.pos.y - 0.6, Z)) { e.yaw = atan2(-cos(u), -sin(u)); return; } }
    }
    this.steer(e, dx * c - dz * s, dx * s + dz * c);
    e.yaw = atan2(-this.way.x, -this.way.z);
  }

  // --- enough of each ----------------------------------------------------------------------------

  /** Once a second (MobBrain.spawns): a web needs all its strands. Whoever is
   *  missing in this kind of land comes in from beyond, a few at a time. */
  stock(isNight: boolean, land: number, cap: number): void {
    if (--this.stockT > 0) return;
    this.stockT = 3; this.strand = (this.strand + 1) % 3;
    const p = this.h.player!, want = LANDS[this.h.world.generator.biomeLabel(floor(p.pos.x), floor(p.pos.z))];
    if (!want) return;
    const few = cap < 9 ? 0.75 : 1;
    if (this.strand === 0) { if (this.count('rabbit') < want[0] * few) this.brain.bring('rabbit', 2); }
    else if (this.strand === 1) { if (this.count('fox') < want[1]) this.brain.bring('fox', 1); }
    else if (!isNight && land < cap + 3 && this.count('deer') < want[2] * few) this.brain.bring('deer', 2);
  }
}

/** rabbit coats, as in MobModels */
const FUR = [0xb08a5e, 0xf2efe8, 0xd9bd84, 0x5a4636, 0x9a9088];

const barriers = new Map<number, boolean>();
/** Fences, walls and gates: one block, but nobody hops them. */
export function barrier(id: number): boolean {
  let b = barriers.get(id);
  if (b === undefined) { b = hasDef(id) && /fence|wall|gate|door/.test(def(id).name); barriers.set(id, b); }
  return b;
}
export type { MobKind };
