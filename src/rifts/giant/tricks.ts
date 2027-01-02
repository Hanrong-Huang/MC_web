// What the change itself does. Grow, and whoever stands against you flies.
// Grow in the air, and you come down like a cupboard. Small, a high blow goes
// over your head; behind a toy you pull its key, and it runs wild into the
// others; on a beetle's back you steer it there yourself.

import { LIT, P, particles } from '../../engine/gfx/Particles';
import { reducedMotion, turnTo } from '../../engine/ease';
import type { Actor } from '../run/Actors';
import type { Run } from '../run/Run';
import { shimmer } from '../city/foeLights';
import { band, cogs, ring } from './foes';
import { armOf } from '../folk/arms';
import { wish } from './props';
import type { Size } from './size';

/** how near you must be when you grow, and how far down before it counts as a fall */
const POP = 1.25, HIGH = 1.7;
/** toys with a key you can pull right out (the big one only loses its breath) */
export const WINDS = new Set(['beetle', 'soldier']);

export class Tricks {
  /** for the hints and the tests */
  readonly log = { flung: 0, best: 0, falls: 0, felled: 0, keys: 0, rides: 0, rammed: 0, over: 0 };
  /** the toy you sit on */
  mount: Actor | null = null;
  /** coming down full size out of the air: from how high */
  private from: number | null = null;
  /** seconds since you grew against somebody who flew */
  private low = 0;
  private w = { x: 0, z: 0 };
  private jump = false;
  /** shot off by the Slingshot, seconds left: grow now and you hit like a cannonball */
  shot = 0;
  /** a heavy landing: what lies there answers */
  onFall: ((x: number, y: number, z: number, far: number) => void) | null = null;
  /** who else flies when you grow under it (the cat), or falls over a toy running wild: true when it did */
  under: (() => boolean) | null = null;
  ram: ((x: number, z: number) => boolean) | null = null;
  constructor(private run: Run, private size: Size) {}

  begin(): void { this.mount = null; this.from = null; this.low = 0; this.shot = 0; }

  /** free ground below the feet, up to `max` */
  private drop(max = 14): number {
    const w = this.run.world, p = this.run.player.pos;
    for (let d = 0; d < max; d += 0.5) if (w.isSolidAt(Math.floor(p.x), Math.floor(p.y - 0.05 - d), Math.floor(p.z))) return Math.max(0, p.y - Math.floor(p.y - 0.05 - d) - 1);
    return max;
  }

  /** The player has just grown. */
  grown(): void {
    const run = this.run, p = run.player;
    if (this.mount) { const a = this.mount; this.mount = null; a.n.ride = 0; a.n.wild = 0; this.burst(a); p.vel.y = 9; p.softFall(); }
    const h = this.drop();
    if (this.shot > 0 && h <= HIGH) { this.shot = 0; p.clearFall(); this.land(5); return; }
    if (!p.onGround && h > HIGH) { this.from = p.pos.y; p.vel.y = Math.min(p.vel.y, -9); p.softFall(); run.sfx('dive'); return; }
    let n = 0;
    for (const a of [...run.actors.list]) {
      if (a.dead || a.n.wild > 0) continue;
      const d = Math.hypot(a.pos.x - p.pos.x, a.pos.z - p.pos.z) - a.kind.box.w / 2;
      if (d > POP || Math.abs(a.pos.y - p.pos.y) > 2.2) continue;
      if (this.fling(a)) n++;
    }
    if (this.under?.()) n++;
    if (!n) return;
    this.log.flung += n; this.log.best = Math.max(this.log.best, n);
    run.combat.chain(n);
    run.sfx('heave', { pitch: 3 }); run.sfx('hitHeavy', { pitch: Math.min(12, n * 2) });
    run.shake(0.22, 0.1 + 0.03 * n); run.punch(0, 6);
    ring(p.pos.x, p.pos.y, p.pos.z, 2.6);
  }
  /** Up it goes, wheels over its head. */
  private fling(a: Actor): boolean {
    const run = this.run, p = run.player, big = a.kind.weight > 0.9;
    const dx = a.pos.x - p.pos.x, dz = a.pos.z - p.pos.z, l = Math.hypot(dx, dz) || 1;
    if (!big) run.party?.claim(a, true);
    if (big) { // its legs go from under it
      if (l > a.kind.box.w * 0.95) return false;
      const ok = run.actors.hit(a, { dmg: 26, x: p.pos.x, z: p.pos.z, push: 0, lift: 6, heavy: true, stop: 0.14, from: 'world' });
      if (ok && !a.dead && run.party && !run.party.owns(a)) run.party.level('top', a.net!.id); else if (ok && !a.dead) { a.n.toppled = 1; band(run).free(a, 0.5); }
      return ok;
    }
    const ok = run.actors.hit(a, { dmg: 9, x: p.pos.x, z: p.pos.z, push: 3.2, lift: 12.5, heavy: true, stop: 0.07, from: 'world' });
    if (ok && !a.dead) { a.vel.y = 12.5; a.onGround = false; a.stun = 1.05; a.n.air = 1; band(run).free(a, 0.8); }
    return ok;
  }

  /** The player has just shrunk. */
  shrunk(): void { this.from = null; this.low = 0; }

  /** A blow meant for somebody of your size went over you. */
  over(): void {
    const c = this.run.combat.dodge;
    this.log.over++;
    c.graze();
  }

  /** The key comes out: it runs wild for as long as its spring lasts. */
  pull(a: Actor): void {
    if (a.n.wild > 0 || a.dead) return;
    this.run.party?.claim(a, true);
    const run = this.run, p = run.player, dx = a.pos.x - p.pos.x, dz = a.pos.z - p.pos.z, l = Math.hypot(dx, dz) || 1;
    band(run).free(a, 9);
    a.n.wild = 1.5; a.n.wx = dx / l; a.n.wz = dz / l; a.n.ride = 0; a.stun = 0;
    // toward the next one, if there is one more or less ahead
    let best = 0.2; for (const b of run.actors.list) { if (b === a || b.dead) continue; const x = b.pos.x - a.pos.x, z = b.pos.z - a.pos.z, m = Math.hypot(x, z) || 1, on = (x * dx + z * dz) / m / l; if (m < 12 && on > best) { best = on; a.n.wx = x / m; a.n.wz = z / m; } }
    this.log.keys++;
    run.combat.chain();
    run.sfx('cogOut', { x: a.pos.x, y: a.my, z: a.pos.z, pitch: 5, vol: 0.6 }); run.sfx('warnWind', { x: a.pos.x, y: a.my, z: a.pos.z, pitch: 8, vol: 0.5 });
    cogs(a.pos.x, a.my, a.pos.z, 6, 5);
  }

  /** On its back. */
  private sit(a: Actor): void {
    const run = this.run;
    run.party?.claim(a, true);
    band(run).free(a, 9);
    this.mount = a; a.n.ride = 1; a.n.wild = 3.6; a.stun = 0; a.n.wx = -Math.sin(run.player.yaw); a.n.wz = -Math.cos(run.player.yaw);
    this.log.rides++; this.jump = true;
    run.sfx('cog', { x: a.pos.x, y: a.my, z: a.pos.z, pitch: 7 });
  }
  private off(hop: boolean): void {
    const a = this.mount, p = this.run.player;
    this.mount = null;
    if (a) { a.n.ride = 0; a.n.wild = Math.min(a.n.wild, 0.7); }
    if (hop) { p.vel.y = 8.2; p.vel.x = (a?.vel.x ?? 0) * 0.3; p.vel.z = (a?.vel.z ?? 0) * 0.3; }
    p.clearFall();
  }

  /** What a toy does whose key is out (foes.ts asks it instead of thinking). */
  drive(a: Actor, dt: number): void {
    const run = this.run, side = run.view.shot?.kind === 'side', rides = a.n.ride > 0;
    if (rides) {
      const w = wish(run, this.w), l = Math.hypot(w.x, w.z);
      if (l > 0.3) { const at = Math.atan2(a.n.wx, a.n.wz), to = Math.atan2(w.x, w.z), u = at + Math.max(-7 * dt, Math.min(7 * dt, turnTo(at, to))); a.n.wx = Math.sin(u); a.n.wz = Math.cos(u); }
    }
    if (side) { a.n.wx = Math.sign(a.n.wx) || 1; a.n.wz = 0; }
    a.face = Math.atan2(-a.n.wx, -a.n.wz); a.yaw += turnTo(a.yaw, a.face) * Math.min(1, dt * 14);
    const v = rides ? 9.4 : 10.5; a.go.x = a.n.wx * v; a.go.z = a.n.wz * v;
    a.heat = 0.6;
    for (const b of [...run.actors.list]) {
      if (b === a || b.dead || Math.abs(b.pos.y - a.pos.y) > 1.6) continue;
      const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, r = (a.kind.box.w + b.kind.box.w) / 2 + 0.35;
      if (Math.hypot(dx, dz) > r || a.age - (b.n.ram ?? -9) < 0.5) continue;
      b.n.ram = a.age;
      if (run.actors.hit(b, { dmg: b.kind.weight > 0.9 ? 22 : 15, x: a.pos.x, z: a.pos.z, push: 7, lift: 8, heavy: true, stop: 0.06, from: 'world' })) { if (!run.party || run.party.owns(b)) b.n.air = 1; this.log.rammed++; run.combat.chain(); run.sfx('hitHeavy', { x: b.pos.x, y: b.my, z: b.pos.z, pitch: 4 }); run.shake(0.14, 0.08); }
      if (!rides && b.kind.weight > 0.9) a.n.wild = 0;
    }
    if (this.ram?.(a.pos.x, a.pos.z)) { this.log.rammed++; if (this.mount === a) this.off(true); this.burst(a); return; }
    if (Math.random() < dt * 26) particles.add({ kind: P.PIXEL, x: a.pos.x, y: a.pos.y + 0.15, z: a.pos.z, vx: -a.n.wx * 3 + Math.random() - 0.5, vy: 1.5, vz: -a.n.wz * 3 + Math.random() - 0.5, life: 0.25, size: 0.05, grow: 0.02, r: 0.9, g: 0.675, b: 0.24, lit: LIT.SELF, outT: 0.1 });
    if (a.n.wall > 0 && a.n.wild < 3.2) { if (rides) { a.n.wx = -a.n.wx; a.n.wz = -a.n.wz; a.n.wall = 0; a.n.wild -= 0.5; run.sfx('block', { x: a.pos.x, y: a.my, z: a.pos.z, pitch: 5 }); } else a.n.wild = 0; }
    if ((a.n.wild -= dt) <= 0) { if (this.mount === a) this.off(true); this.burst(a); }
  }
  /** The spring lets go all at once. */
  private burst(a: Actor): void {
    const run = this.run;
    a.n.wild = 0;
    for (const b of [...run.actors.list]) if (b !== a && !b.dead && Math.hypot(b.pos.x - a.pos.x, b.pos.z - a.pos.z) < 2.3 && Math.abs(b.pos.y - a.pos.y) < 2) run.actors.hit(b, { dmg: 7, x: a.pos.x, z: a.pos.z, push: 6, lift: 6, heavy: true, from: 'world' });
    cogs(a.pos.x, a.my, a.pos.z, 18, 6); ring(a.pos.x, a.pos.y, a.pos.z, 2);
    run.sfx('impact', { x: a.pos.x, y: a.my, z: a.pos.z, vol: 0.5, pitch: 6 });
    run.actors.hit(a, { dmg: 999, x: a.pos.x - a.n.wx, z: a.pos.z - a.n.wz, push: 5, lift: 7, heavy: true, from: 'world' });
  }

  /** Down, and full size: everybody round about goes up. */
  private land(far: number): void {
    const run = this.run, p = run.player, k = Math.min(1, far / 8), r = 3 + 2 * k;
    let n = 0;
    this.log.falls++;
    for (const a of [...run.actors.list]) {
      const d = Math.hypot(a.pos.x - p.pos.x, a.pos.z - p.pos.z) - a.kind.box.w / 2;
      if (a.dead || d > r || Math.abs(a.pos.y - p.pos.y) > 2.4) continue;
      if (a.kind.weight < 0.8) run.party?.claim(a, true);
      if (run.actors.hit(a, { dmg: 13 + 13 * k, x: p.pos.x, z: p.pos.z, push: 6, lift: 10, heavy: true, stop: 0.1, from: 'world' })) { n++; if (!a.dead && a.kind.weight < 0.9) { a.vel.y = 10; a.onGround = false; a.stun = 1; a.n.air = 1; } }
    }
    this.log.felled += n;
    if (n) run.combat.chain(n);
    run.sfx('slam', { pitch: -3 }); run.sfx('impact', { vol: 0.5 + 0.4 * k });
    run.shake(0.34, 0.16 + 0.14 * k); run.punch(0, 5 + 5 * k);
    run.level.manner.quake(p.pos.x, p.pos.y, p.pos.z, 1, 2.5 + 2.5 * k);
    for (const q of [r * 0.6, r]) ring(p.pos.x, p.pos.y, p.pos.z, q);
    p.vel.y = 5.5; p.clearFall();
    armOf(p.heldId())?.slam?.(run, n);
    this.onFall?.(p.pos.x, p.pos.y, p.pos.z, far);
  }

  update(dt: number): void {
    const run = this.run, p = run.player;
    this.low = this.size.small ? this.low + dt : 0; this.shot = Math.max(0, this.shot - dt);
    if (p.dead) { this.from = null; if (this.mount) this.off(false); return; }
    if (this.from !== null) {
      if (this.size.small || p.flying) this.from = null;
      else if (p.onGround) { const far = this.from - p.pos.y; this.from = null; if (far > 1) this.land(far); } else p.vel.y = Math.min(p.vel.y, -9);
    }
    const jump = run.host.input.held('jump');
    if (this.mount) {
      const a = this.mount;
      if (a.dead || !this.size.small || (run.party && !run.party.owns(a))) { this.mount = null; } else {
        p.pos.x = a.pos.x; p.pos.z = a.pos.z; p.pos.y = a.pos.y + a.kind.box.h + 0.02; p.vel.x = p.vel.y = p.vel.z = 0; p.clearFall();
        if (jump && !this.jump) this.off(true);
        this.jump = jump;
        return;
      }
    }
    this.jump = jump;
    if (!this.size.small) return;
    for (const a of run.actors.list) {
      if (a.dead || a.age < 0.4) continue;
      const dx = p.pos.x - a.pos.x, dz = p.pos.z - a.pos.z, d = Math.hypot(dx, dz), top = a.pos.y + a.kind.box.h;
      // down onto a beetle's back
      if (a.kind.id === 'beetle' && !(a.n.wild > 0) && a.state !== 'back' && a.stun <= 0 && p.vel.y <= 0 && d < 0.62 && p.pos.y > top - 0.3 && p.pos.y < top + 0.3) { this.sit(a); return; }
      // the key shows, for who can reach it
      if (WINDS.has(a.kind.id) && !(a.n.wild > 0) && d < 7) { const x = Math.sin(a.yaw), z = Math.cos(a.yaw); if (Math.random() < dt * 14) shimmer(a.pos.x + x * a.kind.box.w * 0.55, a.my, a.pos.z + z * a.kind.box.w * 0.55, 0.22, 0.12, 60); }
    }
    if (!reducedMotion() && this.low < 0.02) run.punch(0, -4);
  }
}
