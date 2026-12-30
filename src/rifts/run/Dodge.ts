// Out of the way: a quick step the way the keys point (back, without any), for
// which nothing can hurt you. In a fight it is there the moment the sneak key
// goes down; anywhere else a short tap is a step and holding it is sneaking.
// Slip away from a blow at the very last moment and everybody else slows down
// for a while, and your next blow is a counter.

import { reducedMotion } from '../../engine/ease';
import { LIT, P, particles } from '../../engine/gfx/Particles';
import { keySettings } from '../../engine/Keybinds';
import type { Run } from './Run';

/** how long and how far, when the next may come, how short a tap is */
const TIME = 0.26, FAR = 4.3, REST = 0.42, TAP = 0.2;
/** nothing hurts for this long; a blow in the first part of it was close */
const SAFE = 0.3;
/** the slow time: how slow, how long (it comes back smoothly), and how long the counter waits */
const SLOW = 0.22, LONG = 1.1, COUNTER = 1.6;

export class Dodge {
  /** seconds since it began, and which way it went */
  age = 9;
  readonly dir = { x: 0, z: 1 };
  private rest = 0;
  private from = { x: 0, z: 0 };
  private down = -1;
  private far = FAR;
  private aired = false;
  /** what is left of that: on everybody else's clock, so that a blow you slipped away from is over before it ends */
  private kept = 0;
  private slowT = 0;
  /** the next blow is a counter, for this long */
  counter = 0;
  /** how often it was that close */
  close = 0;
  times = 0;
  constructor(private run: Run) {}

  /** on the way */
  get on(): boolean { return this.age < TIME; }
  /** (from the press on, also while the direction is still to come) */
  get safe(): boolean { return this.kept > 0 || this.soon > 0; }
  /** 0 just gone .. 1 ready again */
  get ready(): number { return 1 - Math.max(0, this.rest) / (TIME + REST); }
  /** how fast time goes for everybody else */
  get pace(): number { const k = this.slowT / LONG; return k <= 0 ? 1 : k > 0.35 ? SLOW : 1 + (SLOW - 1) * (k / 0.35); }
  /** 0..1: how much of the slow time is left, for the picture */
  get slow(): number { return Math.max(0, this.slowT / LONG); }

  /** The sneak key went down: true when it was taken for a step. */
  duck(): boolean {
    const p = this.run.player;
    if (this.run.home || p.dead || p.flying || p.riding) return false;
    const fight = this.fighting();
    if (keySettings().sneakToggle) { // (there a press is crouching for good: in a fight never that, elsewhere never a step)
      if (!fight) return false;
      p.sneakLatched = false; this.down = 0; this.go();
      return true;
    }
    this.down = 0;
    return fight && this.go();
  }
  private fighting(): boolean { const p = this.run.player.pos, b = this.run.level.boss; if (b && b.phase > 0 && b.hp > 0 && !b.spent && Math.hypot(b.pos.x - p.x, b.pos.z - p.z) < 45) return true; return this.run.actors.list.some((a) => a.awake && !a.dead && Math.abs(a.pos.x - p.x) + Math.abs(a.pos.z - p.z) < 18 && Math.abs(a.pos.y - p.y) < 7); }

  go(): boolean {
    const run = this.run, p = run.player, c = run.combat;
    if (this.rest > 0 || p.dead || p.flying || p.untouchable || run.view.moving || !run.host.playing() || c.slam || (!p.onGround && this.aired)) return false;
    let { x, z } = p.wish;
    // (both keys at once, and this one a breath sooner: the way is still to come)
    if (Math.hypot(x, z) < 0.3 && this.soon < 0) { this.soon = 0.07; return true; }
    this.soon = -1;
    if (Math.hypot(x, z) < 0.3) { const d = p.aimDir(), l = Math.hypot(d.x, d.z) || 1; x = -d.x / l; z = -d.z / l; }
    const l = Math.hypot(x, z) || 1;
    this.dir.x = x / l; this.dir.z = z / l;
    this.from.x = p.pos.x; this.from.z = p.pos.z;
    this.age = 0; this.kept = SAFE; this.rest = TIME + REST; this.down = -1;
    this.aired = !p.onGround; this.far = FAR * (p.onGround ? 1 : 0.8) * (0.45 + 0.55 * p.size);
    if (!p.onGround) { p.vel.y = Math.max(p.up > 0 ? p.vel.y : p.vel.y, 1.5); p.softFall(); }
    c.free(); this.times++;
    run.sfx('dodge');
    run.punch(-(this.dir.x * Math.cos(p.yaw) - this.dir.z * Math.sin(p.yaw)) * 0.055, 5);
    run.view.face({ x: this.dir.x, y: 0, z: this.dir.z });
    const y = p.up > 0 ? p.pos.y : p.pos.y + p.box.h;
    for (let i = 0, n = particles.amount(12); i < n; i++) particles.add({ kind: P.PUFF, x: p.pos.x + (Math.random() - 0.5) * 0.5, y: y + (0.1 + Math.random() * 0.4) * p.up, z: p.pos.z + (Math.random() - 0.5) * 0.5, vx: -this.dir.x * (1 + Math.random() * 3), vy: 0.6 * p.up, vz: -this.dir.z * (1 + Math.random() * 3), life: 0.35, size: 0.2, grow: 0.7, r: 0.85, g: 0.8, b: 0.72, a: 0.4, drag: 4, inT: 0.01, outT: 0.28 });
    return true;
  }

  /** A blow came while on the way: was it close? True: it did nothing. */
  slip(x: number, z: number): boolean {
    if (!this.safe) return false;
    this.graze();
    void x; void z;
    return true;
  }
  /** That was close, by a step or by the rift's own rule: time holds its breath, and the next blow is a counter. */
  graze(): void {
    if (this.slowT > 0 || this.counter > 0) return;
    const run = this.run, p = run.player;
    this.slowT = LONG; this.counter = COUNTER; this.close++; this.rest = 0;
    run.sfx('close');
    run.ui.flash();
    if (!reducedMotion()) run.punch(0, -7);
    for (let i = 0, n = particles.amount(22); i < n; i++) { const u = i / n * 6.28; particles.add({ kind: P.SPARK, x: p.pos.x + Math.cos(u) * 0.7, y: p.pos.y + 1, z: p.pos.z + Math.sin(u) * 0.7, vx: Math.cos(u) * 6, vy: 0.5, vz: Math.sin(u) * 6, life: 0.4, size: 0.12, grow: 0, r: 0.6, g: 0.85, b: 1, add: true, lit: LIT.SELF, drag: 4, outT: 0.2 }); }
  }

  /** The key was taken away rather than let go. */
  forget(): void { this.down = -1; }

  /** seconds left to name a direction (-1: nobody waits) */
  private soon = -1;
  update(dt: number): void {
    if (this.soon >= 0) { this.soon -= dt; const w = this.run.player.wish; if (this.soon <= 0 || Math.hypot(w.x, w.z) >= 0.3) { this.soon = Math.max(0, this.soon); this.go(); this.soon = -1; } }
    const run = this.run, p = run.player, input = run.host.input;
    this.age += dt; this.rest = Math.max(0, this.rest - dt); this.kept = Math.max(0, this.kept - dt * this.pace);
    this.slowT = Math.max(0, this.slowT - dt); this.counter = Math.max(0, this.counter - dt);
    if (p.onGround && !this.on) this.aired = false;
    // a short tap, away from any fight
    if (this.down >= 0) { this.down += dt; if (!input.held('sneak')) { if (this.down < TAP) this.go(); this.down = -1; } else if (this.down >= TAP) this.down = -1; }
    if (!this.on || p.dead) return;
    // (from where it has got to, to where it should be after this frame: as far at 30 frames a second as at 144)
    const d = this.dir, k = Math.min(1, (this.age + dt) / TIME), want = this.far * (1.52 * k - 0.52 * k * k);
    const went = (p.pos.x - this.from.x) * d.x + (p.pos.z - this.from.z) * d.z, way = Math.max(0, Math.min(34 * dt, want - went));
    let v = way / Math.max(dt, 0.004);
    // (never over an edge you stood on, however far one frame goes: there it is a step on the spot, and as safe)
    if (p.onGround && this.ground(0, 0)) for (let s = 0.7; ; s = Math.min(s + 0.5, way + 0.7)) {
      if (!this.ground(d.x * s, d.z * s)) { v = Math.min(v, Math.max(0, s - 1.2) / Math.max(dt, 0.004)); break; }
      if (s >= way + 0.7) break;
    }
    p.vel.x = d.x * v; p.vel.z = d.z * v; p.driven = true; p.drivenFar = v * Math.max(dt, 0.004);
  }
  private ground(x: number, z: number): boolean {
    const w = this.run.world, p = this.run.player, X = Math.floor(p.pos.x + x), Z = Math.floor(p.pos.z + z), y = p.up > 0 ? p.pos.y - 0.3 : p.pos.y + p.box.h + 0.3;
    for (let i = 0; i < 2; i++) if (w.isSolidAt(X, Math.floor(y - i * p.up), Z)) return true;
    return this.run.level.footing(p.pos.x + x, p.pos.y, p.pos.z + z);
  }

  reset(): void { this.age = 9; this.kept = 0; this.rest = 0; this.slowT = 0; this.counter = 0; this.down = -1; this.soon = -1; this.aired = false; }
}
