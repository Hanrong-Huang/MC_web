// Fighting in the rifts: three swings that belong together (two quick ones that
// hold a creature where it is, a third that sweeps and throws), and a slam when
// you strike while falling. A swing takes you the last step to whoever it is
// meant for. Everything within reach in front of you is hit, and a run of hits rings higher and
// higher. A click is never lost: it waits for the swing before it. The one
// that is hit stands still for a blink; everybody else, and you, go on. The main
// world keeps its own way of fighting.

import { attackDamage, enchLevel } from '../../engine/Blocks';

import { P, LIT, particles } from '../../engine/gfx/Particles';
import { reducedMotion } from '../../engine/ease';
import { armOf, FULL, HOLD, stuck } from '../folk/arms';
import type { Actor } from './Actors';
import { Flip } from './Flip';
import type { Run } from './Run';

const STEP = [
  { gap: 0.27, dmg: 0.85, reach: 3.5, arc: 0.45, push: 1.2, lift: 0, stop: 0.035 },
  { gap: 0.27, dmg: 0.85, reach: 3.5, arc: 0.45, push: 1.2, lift: 0, stop: 0.035 },
  { gap: 0.4, dmg: 1.5, reach: 3.9, arc: 0.0, push: 9, lift: 6.5, stop: 0.09 },
];
/** seconds within which the next swing still belongs to the last */
const CHAIN = 0.75;

export class Combat {
  private step = 0;
  private wait = 0;
  private since = 9;
  private queued = 0;
  /** hits in a row, forgotten after two seconds without one */
  combo = 0;
  private comboT = 0;
  /** falling to strike */
  slam = false;
  /** seconds everything stands still: for the last blow to a boss, nothing less */
  stop = 0;
  /** the swing the body shows: which one, and how long ago it began */
  shown = 0;
  age = 9;
  private lunge = { x: 0, z: 0, t: 0 };
  /** hits, kills and the longest run of hits, for the end of a run */
  tally = { hits: 0, best: 0, slams: 0 };

  constructor(private run: Run) {}

  /** A click (or the button held). */
  press(): void {
    if (this.wait > 0) { this.queued = this.wait + 0.12; return; }
    this.swing();
  }

  /** how far the arm gets, for the size of the body */
  private arm(): number { return 0.35 + 0.65 * this.run.player.size; }

  private power(): number {
    const p = this.run.player, s = p.inventory.getSelected(), sharp = enchLevel(s, 'sharpness'), might = p.effects.get('strength');
    // (the rifts' own weapons never fall behind what you brought along)
    return Math.max(armOf(p.heldId()) ? 8 : 5, attackDamage(p.heldId())) + (sharp > 0 ? 0.5 * sharp + 0.5 : 0) + (might ? 3 * (might.amp + 1) : 0);
  }

  private swing(): void {
    const run = this.run, p = run.player;
    run.host.renderer.triggerSwing();
    // coming down on them: strike when you land
    if (!p.onGround && !p.flying && p.size === 1 && p.vel.y < -3 && !this.slam && this.over()) {
      this.slam = true;
      p.vel.y = Math.min(p.vel.y, -24);
      p.softFall();
      this.wait = 0.2;
      run.sfx('dive');
      return;
    }
    if (this.since > CHAIN) this.step = 0;
    const s = STEP[this.step], d = p.aimDir(), y = p.pos.y + p.eyeHeight(), third = this.step === 2, arm = armOf(p.heldId());
    this.shown = this.step; this.age = 0;
    run.view.face(d);
    this.step_(d, s.reach * this.arm());
    let n = 0;
    for (const a of run.actors.list) {
      if (a.dead || !this.reaches(a, p.pos.x, y, p.pos.z, d, s.reach * this.arm(), s.arc)) continue;
      const was = stuck(a);
      if (run.actors.hit(a, { dmg: this.power() * s.dmg * (arm?.cut?.(a, run, third) ?? 1), x: p.pos.x, z: p.pos.z, push: s.push, lift: s.lift, heavy: third, stop: s.stop, from: 'swing' })) { n++; this.spark(a, third); if (was && a.dead) arm?.finish?.(run, a, d); }
    }
    this.arcOf(third, d);
    arm?.swung?.(run, third, d, n);
    this.wait = s.gap; this.since = 0;
    this.step = (this.step + 1) % 3;
    if (!n) { run.sfx(third ? 'sweep' : 'swish'); return; }
    this.landed(n, third);
    p.addExhaustion(0.05);
  }

  /** The last step to whoever stands just out of reach ahead (never over an edge). */
  private step_(d: { x: number; y: number; z: number }, reach: number): void {
    const run = this.run, p = run.player, l = Math.hypot(d.x, d.z);
    if (!p.onGround || p.size < 1 || l < 0.3) return;
    const x = d.x / l, z = d.z / l; let gap = 9;
    for (const a of run.actors.list) {
      if (a.dead || a.up !== p.up || Math.abs(a.my - Flip.mid(p)) > 1.8) continue;
      const dx = a.pos.x - p.pos.x, dz = a.pos.z - p.pos.z, on = dx * x + dz * z;
      if (on > 0 && Math.abs(dx * z - dz * x) < 1.2 + a.kind.box.w / 2) gap = Math.min(gap, on - a.kind.box.w / 2);
    }
    const go = Math.min(1.7, gap - 1.3);
    if (go < 0.25 || gap > reach + 1.7) return;
    // (ground under the feet all the way there)
    const w = run.world, fy = Math.floor(p.up > 0 ? p.pos.y - 0.5 : p.pos.y + p.box.h + 0.5);
    for (let k = 0.5; k <= go + 0.5; k += 0.5) if (!w.isSolidAt(Math.floor(p.pos.x + x * k), fy, Math.floor(p.pos.z + z * k))) return;
    this.lunge.x = x * go / 0.11; this.lunge.z = z * go / 0.11; this.lunge.t = 0.11;
  }

  /** Held and let go: the weapon's own blow. */
  private charge = 0;
  private loose(k: number): void {
    const run = this.run, p = run.player, d = p.aimDir(), arm = armOf(p.heldId())!;
    let n = 0;
    run.host.renderer.triggerSwing();
    this.shown = 2; this.age = 0; run.view.face(d);
    run.sfx('sweep');
    arm.charged!(run, d, k, (a, times, push, lift) => {
      const was = stuck(a), ok = run.actors.hit(a, { dmg: this.power() * times, x: p.pos.x - d.x, z: p.pos.z - d.z, push, lift, heavy: true, stop: 0.1, from: 'swing' });
      if (ok) { n++; this.spark(a, true); if (was && a.dead) arm.finish?.(run, a, d); }
      return ok;
    });
    this.wait = 0.34; this.step = 0; this.since = 0;
    if (n) { this.landed(n, true); p.addExhaustion(0.1); }
  }
  /** Seconds of a dash left, and which way. */
  private run_ = { t: 0, x: 0, z: 0 };
  dash(d: { x: number; z: number }, l: number): void { const p = this.run.player.pos; this.run_ = { t: Math.max(0.06, l / 38), x: p.x + d.x * l, z: p.z + d.z * l }; }

  private landed(n: number, heavy: boolean): void {
    this.combo += n; this.comboT = 2;
    this.tally.hits += n; this.tally.best = Math.max(this.tally.best, this.combo);
    this.run.sfx(heavy ? 'hitHeavy' : 'hit', { pitch: Math.min(12, this.combo - 1) });
    if (heavy) this.run.shake(0.16, 0.09);
  }

  /** In reach, in the arc in front, and not behind a wall. */
  private reaches(a: Actor, x: number, y: number, z: number, d: { x: number; y: number; z: number }, reach: number, arc: number): boolean {
    const half = a.kind.box.w / 2, dx = a.pos.x - x, dz = a.pos.z - z;
    const cy = Math.max(a.pos.y, Math.min(a.pos.y + a.kind.box.h, y)), dy = cy - y;
    const flat = Math.hypot(dx, dz);
    if (Math.hypot(Math.max(0, flat - half), dy) > reach) return false;
    const l = Math.hypot(dx, a.my - y, dz) || 1;
    if (flat > half + 0.4 && (dx * d.x + (a.my - y) * d.y + dz * d.z) / l < arc) return false;
    const w = this.run.world.raycast(x, y, z, dx / l, (a.my - y) / l, dz / l, l);
    return !w || w.dist > l - half - 0.3 || !this.run.world.isSolidAt(w.x, w.y, w.z);
  }

  /** Is there someone to come down on? */
  private over(): boolean {
    const p = this.run.player;
    return this.run.actors.list.some((a) => !a.dead && a.up === p.up && Math.hypot(a.pos.x - p.pos.x, a.pos.z - p.pos.z) < 5 && (p.pos.y - a.pos.y) * p.up > 1.5);
  }

  private land(): void {
    const run = this.run, p = run.player, y = p.up > 0 ? p.pos.y : p.pos.y + p.box.h;
    this.slam = false;
    let n = 0;
    for (const a of run.actors.list) {
      if (a.dead || Math.hypot(a.pos.x - p.pos.x, a.pos.z - p.pos.z) > 3.4 + a.kind.box.w / 2 || Math.abs(a.my - Flip.mid(p)) > 2.4) continue;
      if (run.actors.hit(a, { dmg: this.power() * 2 * (armOf(p.heldId())?.cut?.(a, run, true) ?? 1), x: p.pos.x, z: p.pos.z, push: 7, lift: 8, heavy: true, stop: 0.09, from: 'slam' })) { n++; this.spark(a, true); }
    }
    for (let i = 0, c = particles.amount(26); i < c; i++) {
      const u = i / c * 6.28, s = 5 + Math.random() * 2;
      particles.add({ kind: P.PUFF, x: p.pos.x + Math.cos(u) * 0.6, y: y + 0.15 * p.up, z: p.pos.z + Math.sin(u) * 0.6, vx: Math.cos(u) * s, vy: 0.4 * p.up, vz: Math.sin(u) * s,
        life: 0.45, size: 0.3, grow: 0.8, r: 0.8, g: 0.72, b: 0.6, a: 0.45, drag: 4, inT: 0.01, outT: 0.35 });
    }
    run.sfx('slam');
    run.shake(0.28, n ? 0.2 : 0.1);
    this.wait = 0.25; this.step = 0;
    if (n) { this.tally.slams++; this.landed(n, true); }
    p.vel.y = 7; // springs you back up, ready for the next turn
    run.flip.refill();
    armOf(p.heldId())?.slam?.(run, n);
    run.onSlam(n);
  }

  /** The bright cut a swing leaves in the air. */
  private arcOf(wide: boolean, d: { x: number; y: number; z: number }): void {
    if (reducedMotion()) return;
    const p = this.run.player, y = p.pos.y + p.eyeHeight() - 0.15 * p.up, r = (wide ? 2.3 : 1.9) * this.arm(), side = this.step === 1 ? -1 : 1;
    const yaw = Math.atan2(d.x, d.z), n = wide ? 18 : 10, span = wide ? 2.2 : 1.3;
    for (let i = 0; i < n; i++) {
      const k = i / (n - 1) - 0.5, u = yaw + k * span * side, up = wide ? 0 : -k * 0.9 * side * p.up;
      particles.add({ kind: P.DOT, x: p.pos.x + Math.sin(u) * r, y: y + d.y * r + up, z: p.pos.z + Math.cos(u) * r, vx: d.x * 1.2, vy: d.y * 1.2, vz: d.z * 1.2,
        life: 0.13 + i * 0.004, size: wide ? 0.26 : 0.2, grow: 0.04, r: 1, g: 0.86, b: 0.6, a: 0.34, add: true, lit: LIT.SELF, inT: 0.01, outT: 0.1 });
    }
  }

  private spark(a: Actor, big: boolean): void {
    const p = this.run.player, dx = p.pos.x - a.pos.x, dz = p.pos.z - a.pos.z, l = Math.hypot(dx, dz) || 1, w = a.kind.box.w / 2;
    const x = a.pos.x + dx / l * w, z = a.pos.z + dz / l * w;
    for (let i = 0, n = particles.amount(big ? 16 : 7); i < n; i++) {
      const u = Math.random() * 6.28, s = 2 + Math.random() * (big ? 5 : 3);
      particles.add({ kind: P.SPARK, x, y: a.my, z, vx: Math.cos(u) * s, vy: (Math.random() - 0.3) * s, vz: Math.sin(u) * s, life: 0.18 + Math.random() * 0.2, size: big ? 0.11 : 0.08, grow: 0.01,
        r: 1, g: 0.75, b: 0.35, add: true, lit: LIT.SELF, drag: 3, outT: 0.1 });
    }
  }

  update(dt: number): void {
    this.stop = Math.max(0, this.stop - dt);
    this.wait = Math.max(0, this.wait - dt);
    this.since += dt; this.age += dt;
    if ((this.comboT -= dt) <= 0) this.combo = 0;
    const p = this.run.player;
    if (this.lunge.t > 0) { this.lunge.t -= dt; if (p.onGround && !p.dead) { p.vel.x = this.lunge.x; p.vel.z = this.lunge.z; } }
    if (this.slam && (p.onGround || p.flying || p.dead)) { if (p.onGround) this.land(); else this.slam = false; }
    this.queued = Math.max(0, this.queued - dt);
    const q = this.run_;
    if (q.t > 0) { p.untouchable = true; const s = 1 / Math.max(dt, q.t); p.vel.x = (q.x - p.pos.x) * s * 1.1; p.vel.z = this.run.view.away ? 0 : (q.z - p.pos.z) * s * 1.1; p.vel.y = Math.max(0, p.vel.y); if ((q.t -= dt) <= 0) { p.untouchable = false; p.vel.x *= 0.12; p.vel.z *= 0.12; } }
    // a weapon of the rifts: held down it gathers its own blow, let go it comes
    if (armOf(p.heldId())?.charged && !p.dead) {
      if (this.run.host.input.leftDown && this.run.host.playing() && !this.slam) {
        const was = this.charge; this.charge += dt;
        if (this.charge > HOLD) this.gather(Math.min(1, (this.charge - HOLD) / FULL), was - HOLD < FULL && this.charge - HOLD >= FULL);
        if (this.charge > 0.12) return;
      } else { const k = this.charge - HOLD; this.charge = 0; if (k > 0 && !this.slam) { this.loose(Math.min(1, k / FULL)); return; } }
    } else this.charge = 0;
    if (this.wait > 0 || this.slam) return;
    // a click made a little early, or the button held on somebody
    if (this.queued > 0 || (this.run.host.input.leftDown && this.run.host.playing() && this.since > 0.02 && this.near())) { this.queued = 0; this.swing(); }
  }

  /** What you see of it: light drawn in, and a flash when it is full. */
  private gather(k: number, now: boolean): void {
    const p = this.run.player, y = p.pos.y + p.eyeHeight() - 0.5;
    if (now) { this.run.sfx('camp', { vol: 0.3, pitch: 9 }); for (let i = 0; i < 14; i++) { const u = i / 14 * 6.28; particles.add({ kind: P.SPARK, x: p.pos.x, y, z: p.pos.z, vx: Math.cos(u) * 5, vy: Math.sin(u) * 5, vz: 0, life: 0.22, size: 0.13, grow: 0, r: 1, g: 0.9, b: 0.6, add: true, lit: LIT.SELF, drag: 3, outT: 0.12 }); } }
    if (Math.random() < 0.55 + k * 0.4) { const u = Math.random() * 6.28, r = 1.5; particles.add({ kind: P.DOT, x: p.pos.x + Math.cos(u) * r, y: y + Math.sin(u) * r, z: p.pos.z + (Math.random() - 0.5), vx: -Math.cos(u) * r * 4, vy: -Math.sin(u) * r * 4, vz: 0, life: 0.24, size: 0.1 + k * 0.08, grow: 0, r: 1, g: 0.86, b: 0.55, a: 0.8, add: true, lit: LIT.SELF, inT: 0.05, outT: 0.05 }); }
  }

  /** Someone in front to go on hitting. */
  near(reach = 4): boolean {
    const p = this.run.player, d = p.aimDir(), y = p.pos.y + p.eyeHeight();
    return this.run.actors.list.some((a) => !a.dead && this.reaches(a, p.pos.x, y, p.pos.z, d, reach * this.arm(), 0.3));
  }

  reset(): void { this.step = 0; this.wait = 0; this.queued = 0; this.combo = 0; this.slam = false; this.stop = 0; this.lunge.t = 0; this.age = 9; this.charge = 0; if (this.run_.t > 0) { this.run_.t = 0; this.run.player.untouchable = false; } }
}
