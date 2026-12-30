// Fighting in the rifts: three swings that belong together (two quick ones that
// hold a creature where it is, a third that sweeps and throws), and a slam when
// you strike while falling. Everything within reach in front of you is hit, the
// creatures stop for a blink with each blow, and a run of hits rings higher and
// higher. The main world keeps its own way of fighting.

import { attackDamage, enchLevel } from '../../engine/Blocks';
import { E } from '../../echoes/ids';
import { LANCE, SOLES } from '../../gear/data';
import { wears } from '../../gear/Gear';
import { P, LIT, particles } from '../../engine/gfx/Particles';
import { reducedMotion } from '../../engine/ease';
import type { Actor } from './Actors';
import { Flip } from './Flip';
import type { Run } from './Run';

const STEP = [
  { gap: 0.27, dmg: 0.85, reach: 3.5, arc: 0.45, push: 1.2, lift: 0, stop: 0.035 },
  { gap: 0.27, dmg: 0.85, reach: 3.5, arc: 0.45, push: 1.2, lift: 0, stop: 0.035 },
  { gap: 0.46, dmg: 1.5, reach: 3.9, arc: 0.0, push: 9, lift: 6.5, stop: 0.08 },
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
  /** seconds the creatures stand still */
  stop = 0;
  /** hits, kills and the longest run of hits, for the end of a run */
  tally = { hits: 0, best: 0, slams: 0 };

  constructor(private run: Run) {}

  /** A click (or the button held). */
  press(): void {
    if (this.wait > 0) { this.queued = 0.22; return; }
    this.swing();
  }

  /** how far the arm gets, for the size of the body */
  private arm(): number { return 0.35 + 0.65 * this.run.player.size; }
  /** a lance reaches further, in a narrower arc, and takes longer */
  private get lance(): boolean { return this.run.player.heldId() === E.PIN_LANCE; }

  private power(): number {
    const p = this.run.player, s = p.inventory.getSelected(), sharp = enchLevel(s, 'sharpness'), might = p.effects.get('strength');
    return Math.max(5, attackDamage(p.heldId())) + (sharp > 0 ? 0.5 * sharp + 0.5 : 0) + (might ? 3 * (might.amp + 1) : 0);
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
    const s = STEP[this.step], d = p.aimDir(), y = p.pos.y + p.eyeHeight(), third = this.step === 2, long = this.lance;
    let n = 0;
    for (const a of run.actors.list) {
      if (a.dead || !this.reaches(a, p.pos.x, y, p.pos.z, d, (s.reach + (long ? LANCE.more : 0)) * this.arm(), long ? Math.max(0.35, s.arc + 0.2) : s.arc)) continue;
      if (run.actors.hit(a, { dmg: this.power() * s.dmg, x: p.pos.x, z: p.pos.z, push: s.push, lift: s.lift, heavy: third, from: 'swing' })) { n++; this.spark(a, third); }
    }
    this.arcOf(third, d);
    this.wait = s.gap * (long ? LANCE.slow : 1); this.since = 0;
    this.step = (this.step + 1) % 3;
    if (!n) { run.sfx(third ? 'sweep' : 'swish'); return; }
    this.landed(n, s.stop + (n > 2 ? 0.02 : 0), third);
    p.addExhaustion(0.05);
  }

  private landed(n: number, stop: number, heavy: boolean): void {
    this.combo += n; this.comboT = 2;
    this.tally.hits += n; this.tally.best = Math.max(this.tally.best, this.combo);
    this.stop = Math.max(this.stop, stop);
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
    const wide = 3.4 * (wears(p, E.TILE_BOOTS) ? SOLES.slam : 1); // (tiled soles land wider)
    for (const a of run.actors.list) {
      if (a.dead || Math.hypot(a.pos.x - p.pos.x, a.pos.z - p.pos.z) > wide + a.kind.box.w / 2 || Math.abs(a.my - Flip.mid(p)) > 2.4) continue;
      if (run.actors.hit(a, { dmg: this.power() * 2, x: p.pos.x, z: p.pos.z, push: 7, lift: 8, heavy: true, from: 'slam' })) { n++; this.spark(a, true); }
    }
    for (let i = 0, c = particles.amount(26); i < c; i++) {
      const u = i / c * 6.28, s = 5 + Math.random() * 2;
      particles.add({ kind: P.PUFF, x: p.pos.x + Math.cos(u) * 0.6, y: y + 0.15 * p.up, z: p.pos.z + Math.sin(u) * 0.6, vx: Math.cos(u) * s, vy: 0.4 * p.up, vz: Math.sin(u) * s,
        life: 0.45, size: 0.3, grow: 0.8, r: 0.8, g: 0.72, b: 0.6, a: 0.45, drag: 4, inT: 0.01, outT: 0.35 });
    }
    run.sfx('slam');
    run.shake(0.28, n ? 0.2 : 0.1);
    this.wait = 0.25; this.step = 0;
    if (n) { this.tally.slams++; this.landed(n, 0.09, true); }
    p.vel.y = 7; // springs you back up, ready for the next turn
    run.flip.refill();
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
    this.since += dt;
    if ((this.comboT -= dt) <= 0) this.combo = 0;
    const p = this.run.player;
    if (this.slam && (p.onGround || p.flying || p.dead)) { if (p.onGround) this.land(); else this.slam = false; }
    this.queued = Math.max(0, this.queued - dt);
    if (this.wait > 0 || this.slam) return;
    // a click made a little early, or the button held on somebody
    if (this.queued > 0 || (this.run.host.input.leftDown && this.run.host.playing() && this.since > 0.02 && this.near())) { this.queued = 0; this.swing(); }
  }

  /** Someone in front to go on hitting. */
  near(reach = 4 + (this.lance ? LANCE.more : 0)): boolean {
    const p = this.run.player, d = p.aimDir(), y = p.pos.y + p.eyeHeight();
    return this.run.actors.list.some((a) => !a.dead && this.reaches(a, p.pos.x, y, p.pos.z, d, reach * this.arm(), 0.3));
  }

  reset(): void { this.step = 0; this.wait = 0; this.queued = 0; this.combo = 0; this.slam = false; this.stop = 0; }
}
