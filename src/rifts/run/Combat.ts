// Fighting in the rifts: three swings that belong together (two quick ones that
// hold a creature where it is, a third that sweeps and throws), and a slam when
// you strike while falling. A swing takes you the last step to whoever it is
// meant for. Held and let go it is a charged blow: slower, wide, and no shield
// keeps it out. The ability key, or a dodge at the last moment (Dodge.ts), makes
// the next one a sweep. A run of hits rings higher and higher. A click is never
// lost: it waits for the swing before it. The one that is hit stands still for a
// blink; everybody else, and you, go on. The main world keeps its own way of
// fighting.

import { attackDamage, enchLevel } from '../../engine/Blocks';

import { effects } from '../../engine/gfx/Effects';
import { P, LIT, particles } from '../../engine/gfx/Particles';
import { reducedMotion } from '../../engine/ease';
import { armOf, FULL, HOLD, stuck } from '../folk/arms';
import type { Actor } from './Actors';
import { Dodge } from './Dodge';
import { Flip } from './Flip';
import type { Run } from './Run';

const STEP = [
  { gap: 0.27, dmg: 0.85, reach: 3.5, arc: 0.45, push: 1.2, lift: 0, stop: 0.035 },
  { gap: 0.27, dmg: 0.85, reach: 3.5, arc: 0.45, push: 1.2, lift: 0, stop: 0.035 },
  { gap: 0.4, dmg: 1.5, reach: 3.9, arc: 0.0, push: 9, lift: 6.5, stop: 0.09 },
];
/** seconds within which the next swing still belongs to the last */
const CHAIN = 0.75;
const HERE = { x: 0, z: 0 };
/** a run of hits is forgotten after this long without one */
const COMBO = 2.4;

/** On the way to a place, there when `t` is over. */
interface Way { on: boolean; t: number; x: number; z: number }

const MADE = { wood: 'hitWood', tile: 'hitTile', metal: 'hitMetal' } as const;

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
  private lunge: Way = { on: false, t: 0, x: 0, z: 0 };
  /** hits, kills and the longest run of hits, for the end of a run */
  tally = { hits: 0, best: 0, slams: 0 };

  readonly dodge: Dodge;
  /** the ability was just used: the next blow is a sweep, for this long */
  private primed = 0;
  constructor(private run: Run) { this.dodge = new Dodge(run); }

  /** The sneak key went down. */
  duck(): boolean { return this.dodge.duck(); }
  /** A dodge or the ability cuts the last blow short. */
  free(): void { this.wait = 0; this.queued = 0; this.charge = 0; this.lunge.on = false; }
  prime(): void { this.free(); this.primed = 0.9; }
  /** on the way through them: a dodge, or a weapon's dash */
  get darting(): boolean { return this.dodge.on || this.run_.on; }
  /** 0..1 how full the charged blow is; -1 while none is gathered */
  get full(): number { return this.charge > HOLD ? Math.min(1, (this.charge - HOLD) / FULL) : -1; }
  /** another blow at once: shown beside the number of hits */
  get left(): number { return Math.max(0, this.comboT / COMBO); }

  /** A click (or the button held). */
  press(): void {
    if (this.wait > 0 || this.slam || this.dodge.on) { this.queued = Math.max(this.wait, this.dodge.on ? 0.26 - this.dodge.age : 0) + 0.12; return; }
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
    const counter = this.dodge.counter > 0;
    if (counter || this.primed > 0) this.step = 2;
    if (this.primed > 0 || counter) { /* (the rift's own answer to its rule, if it has one) */
      const d = p.aimDir();
      if (this.follow(d, counter)) return;
    }
    this.dodge.counter = this.primed = 0;
    const s = STEP[this.step], d = p.aimDir(), y = p.pos.y + p.eyeHeight(), third = this.step === 2, arm = armOf(p.heldId());
    this.shown = this.step; this.age = 0;
    run.host.renderer.hand.sweep(this.step === 1 ? 1 : -1, third ? 1.7 : 0.8);
    run.view.face(d);
    // (it is struck from where the step ends)
    const go = this.step_(d, s.reach * this.arm(), counter ? 4 : 1.7), px = p.pos.x + go.x, pz = p.pos.z + go.z;
    let n = 0, met: Actor | null = null;
    for (const a of [...run.actors.list]) { // (who comes out of a beaten one is not hit by the same blow)
      if (a.dead || !this.reaches(a, px, y, pz, d, s.reach * this.arm(), s.arc)) continue;
      const was = stuck(a);
      if (run.actors.hit(a, { dmg: this.power() * s.dmg * (counter ? 1.7 : 1) * (arm?.cut?.(a, run, third) ?? 1), breaks: counter, x: p.pos.x, z: p.pos.z, push: s.push, lift: s.lift, heavy: third, stop: s.stop, from: 'swing' })) { n++; met ??= a; this.spark(a, third, counter ? 'counter' : null); if (was && a.dead) arm?.finish?.(run, a, d); }
    }
    this.arcOf(third, d);
    arm?.swung?.(run, third, d, n);
    this.wait = s.gap; this.since = 0;
    this.step = (this.step + 1) % 3;
    if (!n) { run.sfx(third ? 'sweep' : 'swish'); return; }
    this.landed(n, third, met, counter ? 'counter' : null);
    p.addExhaustion(0.05);
  }

  /** The blow right after the ability (or a counter): the level may have one of its own. */
  private follow(d: { x: number; y: number; z: number }, counter: boolean): boolean {
    const run = this.run, p = run.player;
    let n = 0;
    const did = run.level.follow?.(d, counter, (a, times, push, lift) => {
      const ok = run.actors.hit(a, { dmg: this.power() * times, breaks: true, x: p.pos.x - d.x, z: p.pos.z - d.z, push, lift, heavy: true, stop: 0.1, from: 'swing' });
      if (ok) { n++; this.spark(a, true, counter ? 'counter' : 'charged'); }
      return ok;
    });
    if (!did) return false;
    this.dodge.counter = this.primed = 0;
    this.shown = 2; this.age = 0; run.view.face(d);
    this.wait = 0.34; this.step = 0; this.since = 0;
    if (n) { this.landed(n, true, null, counter ? 'counter' : 'charged'); p.addExhaustion(0.05); }
    return true;
  }

  /** The last step to whoever stands just out of reach ahead (never over an edge). */
  private step_(d: { x: number; y: number; z: number }, reach: number, far = 1.7): { x: number; z: number } {
    const run = this.run, p = run.player, l = Math.hypot(d.x, d.z);
    if (!p.onGround || p.size < 1 || l < 0.3 || this.dodge.on) return HERE;
    const x = d.x / l, z = d.z / l; let gap = 9;
    for (const a of run.actors.list) {
      if (a.dead || a.up !== p.up || Math.abs(a.my - Flip.mid(p)) > 1.8) continue;
      const dx = a.pos.x - p.pos.x, dz = a.pos.z - p.pos.z, on = dx * x + dz * z;
      if (on > 0 && Math.abs(dx * z - dz * x) < 1.2 + a.kind.box.w / 2) gap = Math.min(gap, on - a.kind.box.w / 2);
    }
    const go = Math.min(far, gap - 1.3);
    if (go < 0.25 || gap > reach + far) return HERE;
    // (ground under the feet all the way there, and nothing in the way of the body)
    const w = run.world, r = p.box.w / 2, low = p.pos.y + (p.up > 0 ? 0.6 : 0.1), high = p.pos.y + p.box.h - (p.up > 0 ? 0.1 : 0.6), fy = Math.floor(p.up > 0 ? p.pos.y - 0.5 : p.pos.y + p.box.h + 0.5);
    for (let k = 0.5; k <= go + 0.5; k += 0.5) if (!w.isSolidAt(Math.floor(p.pos.x + x * k), fy, Math.floor(p.pos.z + z * k))) return HERE;
    for (let k = 0.3; k <= go + r; k += 0.3) for (const side of [-0.8 * r, 0.8 * r]) for (const h of [low, high]) if (w.isSolidAt(Math.floor(p.pos.x + x * k - z * side), Math.floor(h), Math.floor(p.pos.z + z * k + x * side))) return HERE;
    this.lunge = { on: true, t: 0.11, x: p.pos.x + x * go, z: p.pos.z + z * go };
    return { x: x * go, z: z * go };
  }

  /** Held and let go: the weapon's own blow. */
  private charge = 0;
  /** the weapon it began with: another one in the hand begins anew */
  private with = 0;
  /** thrown up by a weapon, and on nothing since: once is all until you land */
  aloft = false;
  private cleared = 0;
  /** how many were let go */
  charges = 0;
  private loose(k: number): void {
    const run = this.run, p = run.player, d = p.aimDir(), arm = armOf(p.heldId());
    let n = 0;
    this.charges++; this.queued = 0;
    run.host.renderer.triggerSwing();
    this.shown = 2; this.age = 0; run.view.face(d);
    run.sfx('heave');
    run.punch(0.03, 5 + 4 * k); run.host.renderer.hand.sweep(-1, 2.4);
    this.from = this.step_(d, 4.4 * this.arm(), 2.6);
    (arm?.charged ?? this.heave)(run, d, k, (a, times, push, lift) => {
      const was = stuck(a), ok = run.actors.hit(a, { dmg: this.power() * times, breaks: true, x: p.pos.x - d.x, z: p.pos.z - d.z, push, lift, heavy: true, stop: 0.1, from: 'swing' });
      if (ok) { n++; this.spark(a, true, 'charged'); if (was && a.dead) arm?.finish?.(run, a, d); }
      return ok;
    });
    this.wait = 0.34; this.step = 0; this.since = 0;
    if (n) { this.landed(n, true, null, 'charged'); p.addExhaustion(0.1); }
  }
  /** how far the step before a charged blow goes */
  private from = HERE;
  /** What any weapon does when it was held: everybody in front, thrown well back. */
  private heave = (run: Run, d: { x: number; y: number; z: number }, k: number, hit: (a: Actor, times: number, push: number, lift: number) => boolean): void => {
    const p = run.player, y = p.pos.y + p.eyeHeight(), r = (4 + 0.7 * k) * this.arm();
    for (const a of [...run.actors.list]) if (!a.dead && this.reaches(a, p.pos.x + this.from.x, y, p.pos.z + this.from.z, d, r, -0.05)) hit(a, 1.5 + 1.4 * k, 10 + 5 * k, 5 + 2.5 * k);
    if (reducedMotion()) return;
    const yaw = Math.atan2(d.x, d.z), h = y - 0.5 * p.up;
    for (let i = 0, n = particles.amount(44); i < n; i++) {
      const q = i / (n - 1) - 0.5, u = yaw + q * 3.2, s = 5 + 5 * k;
      particles.add({ kind: i % 3 ? P.DOT : P.SPARK, x: p.pos.x + Math.sin(u) * r * 0.5, y: h + d.y * r * 0.5, z: p.pos.z + Math.cos(u) * r * 0.5, vx: Math.sin(u) * s, vy: d.y * s, vz: Math.cos(u) * s,
        life: 0.2 + 0.05 * Math.random(), size: 0.3 + 0.14 * k, grow: 0.05, r: 1, g: 0.72 + 0.2 * k, b: 0.36 + 0.3 * k, a: 0.6, add: true, drag: 3, lit: LIT.SELF, inT: 0.01, outT: 0.14 });
    }
  };
  private run_: Way = { on: false, t: 0, x: 0, z: 0 };
  dash(d: { x: number; z: number }, l: number): void { const p = this.run.player.pos; this.run_ = { on: true, t: Math.max(0.06, l / 38), x: p.x + d.x * l, z: p.z + d.z * l }; }
  /** A frame of the way there: just as far at 15 frames a second as at 240. */
  private toward(q: Way, dt: number): void {
    const p = this.run.player, s = 1 / Math.max(dt, q.t);
    if (q.t <= 0) { q.on = false; p.vel.x *= 0.12; p.vel.z *= 0.12; return; }
    p.vel.x = (q.x - p.pos.x) * s; p.vel.z = (q.z - p.pos.z) * s; p.driven = true; p.drivenFar = Math.hypot(q.x - p.pos.x, q.z - p.pos.z);
    q.t -= dt;
  }

  /** A blow of another kind that belongs to the run of hits. */
  chain(n = 1): void { this.combo += n; this.comboT = COMBO; this.tally.best = Math.max(this.tally.best, this.combo); }

  /** `how`: a charged blow or a counter says so; `a`: the first it met. */
  private landed(n: number, heavy: boolean, a: Actor | null = null, how: 'charged' | 'counter' | null = null): void {
    if (n === 1 && this.blunt) { this.blunt = false; this.run.punch(-0.006, 0); return; } // (off armour: its own clank is all there is, and it belongs to no run of hits)
    this.blunt = false;
    this.combo += n; this.comboT = COMBO;
    this.run.punch(this.shown === 1 ? -0.008 : 0.008, heavy ? 3 : 0.8);
    this.tally.hits += n; this.tally.best = Math.max(this.tally.best, this.combo);
    const made = a?.kind.made ?? this.run.level.made;
    this.run.sfx(heavy ? 'hitHeavy' : 'hit', { pitch: Math.min(12, this.combo - 1), vol: how || (a && made !== 'soft') ? 0.7 : 1 });
    if (how) this.run.sfx(how);
    else if (a && made !== 'soft') this.run.sfx(MADE[made]);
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

  /** Set down by something that is no ground of the world (the back of a beast): a dive ends there. */
  down(): void { if (this.slam) this.land(); }
  private land(): void {
    const run = this.run, p = run.player, y = p.up > 0 ? p.pos.y : p.pos.y + p.box.h;
    this.slam = false;
    let n = 0;
    for (const a of [...run.actors.list]) {
      if (a.dead || Math.hypot(a.pos.x - p.pos.x, a.pos.z - p.pos.z) > 3.4 + a.kind.box.w / 2 || Math.abs(a.my - Flip.mid(p)) > Math.max(2.4, 1.5 + a.kind.box.h / 2)) continue;
      if (run.actors.hit(a, { dmg: this.power() * 2 * (armOf(p.heldId())?.cut?.(a, run, true) ?? 1), x: p.pos.x, z: p.pos.z, push: 7, lift: 8, heavy: true, stop: 0.09, from: 'slam' })) { n++; this.spark(a, true); }
    }
    for (let i = 0, c = particles.amount(26); i < c; i++) {
      const u = i / c * 6.28, s = 5 + Math.random() * 2;
      particles.add({ kind: P.PUFF, x: p.pos.x + Math.cos(u) * 0.6, y: y + 0.15 * p.up, z: p.pos.z + Math.sin(u) * 0.6, vx: Math.cos(u) * s, vy: 0.4 * p.up, vz: Math.sin(u) * s,
        life: 0.45, size: 0.3, grow: 0.8, r: 0.8, g: 0.72, b: 0.6, a: 0.45, drag: 4, inT: 0.01, outT: 0.35 });
    }
    effects.play('shock', p.pos.x, y, p.pos.z, { size: 1.1, color: run.level.paper ? 0x1a1c22 : 0xffd9a0, alpha: n ? 0.95 : 0.6 });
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
    const p = this.run.player, paper = this.run.level.paper, y = p.pos.y + p.eyeHeight() - 0.15 * p.up, r = (wide ? 2.3 : 1.9) * this.arm(), side = this.step === 1 ? -1 : 1;
    const yaw = Math.atan2(d.x, d.z), n = wide ? 18 : 10, span = wide ? 2.2 : 1.3;
    for (let i = 0; i < n; i++) {
      const k = i / (n - 1) - 0.5, u = yaw + k * span * side, up = wide ? 0 : -k * 0.9 * side * p.up;
      particles.add({ kind: P.DOT, x: p.pos.x + Math.sin(u) * r, y: y + d.y * r + up, z: p.pos.z + Math.cos(u) * r, vx: d.x * 1.2, vy: d.y * 1.2, vz: d.z * 1.2,
        life: 0.13 + i * 0.004, size: wide ? 0.26 : 0.2, grow: 0.04, ...(paper ? { r: 0.02, g: 0.022, b: 0.03, a: 0.6 } : { r: 1, g: 0.86, b: 0.6, a: 0.34, add: true }), lit: LIT.SELF, inT: 0.01, outT: 0.1 });
    }
  }

  /** What a blow looks like where it lands. A charged one and a counter are bigger,
   *  in a colour of their own, with a ring round the feet; on paper it is ink that flies. */
  private blunt = false;
  private spark(a: Actor, big: boolean, how: 'charged' | 'counter' | null = null): void {
    if (a.dull) { this.blunt = true; return; }
    const run = this.run, p = run.player, paper = run.level.paper, dx = p.pos.x - a.pos.x, dz = p.pos.z - a.pos.z, l = Math.hypot(dx, dz) || 1, w = Math.min(a.kind.box.w / 2, l);
    let x = a.pos.x + dx / l * w, z = a.pos.z + dz / l * w, y = Math.max(a.pos.y + 0.3, Math.min(a.pos.y + a.kind.box.h - 0.2, a.kind.box.h > 3 ? p.pos.y + p.eyeHeight() - 0.2 * p.up : a.my));
    // (seen from outside it has to be larger, and on the side of it that shows)
    const away = run.view.away, far = away ? 1.7 : 1;
    if (away) { const c = run.host.renderer.camera.position, X = c.x - x, Y = c.y - y, Z = c.z - z, k = Math.min(3, Math.max(a.kind.box.w, a.kind.box.h) / 2 + 0.3) / (Math.hypot(X, Y, Z) || 1); x += X * k; y += Y * k; z += Z * k; }
    else if (a.kind.box.w > 2.5) { // (one that fills the view: where you look)
      const d = p.aimDir(), t = Math.max(1.5, Math.min(2.8, l - a.kind.box.w / 2)); x = p.pos.x + d.x * t; y = p.pos.y + p.eyeHeight() + d.y * t; z = p.pos.z + d.z * t;
    }
    const ink = paper ? 0xb8301c : undefined;
    if (how) {
      const color = paper ? 0xb8301c : how === 'counter' ? 0x9fe0ff : 0xffa040;
      effects.play('crit', x, y, z, { size: away ? 2.5 : 1.05, color, dx: -dx, dz: -dz });
      effects.play('shock', a.pos.x, a.up > 0 ? a.pos.y : a.pos.y + a.kind.box.h, a.pos.z, { size: 0.7 * far, color: paper ? 0x1a1c22 : color, alpha: 0.85 });
    } else effects.play('hit', x, y, z, { size: (big ? 1.35 : 0.85) * far * (paper ? 1.35 : 1), color: ink, dx: -dx, dz: -dz });
    const n = particles.amount(how ? 26 : big ? 16 : 7);
    for (let i = 0; i < n; i++) {
      const u = Math.random() * 6.28, s = 2 + Math.random() * (how ? 7 : big ? 5 : 3);
      if (paper) particles.add({ kind: P.DOT, x, y, z, vx: Math.cos(u) * s * 0.8, vy: (Math.random() - 0.2) * s, vz: Math.sin(u) * s * 0.3, life: 0.35 + Math.random() * 0.3, size: (big ? 0.34 : 0.22) * far * (0.5 + Math.random()), grow: 0.03,
        r: i % 4 ? 0.02 : 0.5, g: i % 4 ? 0.022 : 0.04, b: i % 4 ? 0.03 : 0.02, a: 0.92, grav: 12, lit: LIT.SELF, drag: 2, outT: 0.12 });
      else particles.add({ kind: P.SPARK, x, y, z, vx: Math.cos(u) * s, vy: (Math.random() - 0.3) * s, vz: Math.sin(u) * s, life: 0.18 + Math.random() * 0.2, size: (big ? 0.11 : 0.08) * far, grow: 0.01,
        r: how === 'counter' ? 0.55 : 1, g: how === 'counter' ? 0.88 : 0.75, b: how === 'counter' ? 1 : 0.35, add: true, lit: LIT.SELF, drag: 3, outT: 0.1 });
    }
  }

  update(dt: number): void {
    this.stop = Math.max(0, this.stop - dt);
    this.wait = Math.max(0, this.wait - dt);
    this.since += dt; this.age += dt; this.primed = Math.max(0, this.primed - dt);
    // (a menu took the keys away: that is neither a blow nor a step)
    const input = this.run.host.input;
    if (input.cleared !== this.cleared) { this.cleared = input.cleared; this.charge = this.queued = 0; this.dodge.forget(); }
    this.dodge.update(dt);
    this.run.host.renderer.hand.raise = Math.max(0, this.full);
    if ((this.comboT -= dt) <= 0) this.combo = 0;
    const p = this.run.player, held = p.heldId();
    if (p.onGround || p.onLadder || p.swimming || p.flying) this.aloft = false;
    if (held !== this.with) { this.with = held; this.charge = 0; }
    if (this.lunge.on) { if (p.onGround && !p.dead) this.toward(this.lunge, dt); else if ((this.lunge.t -= dt) <= 0) this.lunge.on = false; }
    if (this.slam && (p.onGround || p.flying || p.dead)) { if (p.onGround && !p.dead) this.land(); else this.slam = false; }
    // (while the button is down a click made early waits: it may yet be a charged blow)
    if (this.charge <= 0.12) this.queued = Math.max(0, this.queued - dt);
    const q = this.run_;
    if (q.on) { this.toward(q, dt); p.untouchable = q.on; p.vel.y = Math.max(0, p.vel.y); }
    // held down it gathers a blow of its own, let go it comes
    if (!p.dead && !this.dodge.on) {
      if (input.leftDown && this.run.host.playing() && !this.slam) {
        const was = this.charge; this.charge += dt;
        if (this.charge > HOLD) this.gather(Math.min(1, (this.charge - HOLD) / FULL), was - HOLD < FULL && this.charge - HOLD >= FULL);
        if (this.charge > 0.12) return;
      } else { const k = this.charge - HOLD; this.charge = 0; if (k > 0 && !this.slam && this.run.host.playing()) { this.loose(Math.min(1, k / FULL)); return; } }
    } else { this.charge = 0; if (p.dead) this.queued = 0; }
    if (this.wait > 0 || this.slam) return;
    // a click made a little early
    if (this.queued > 0 && !this.dodge.on) { this.queued = 0; if (this.run.host.playing()) this.swing(); }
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

  /** The numbers for the page at the end, over a break in the game. */
  keep(bag: Record<string, number>): void { if (this.tally.best) bag.combo = this.tally.best; if (this.dodge.close) bag.close = this.dodge.close; }
  recall(bag: Record<string, number>): void { this.tally.best = bag.combo ?? 0; this.dodge.close = bag.close ?? 0; }

  reset(): void { this.step = 0; this.wait = 0; this.queued = 0; this.combo = 0; this.slam = false; this.stop = 0; this.lunge.on = false; this.age = 9; this.charge = 0; this.primed = 0; this.dodge.reset(); this.run.host.renderer.hand.raise = 0; this.run.player.driven = false; if (this.run_.on) { this.run_.on = false; this.run.player.untouchable = false; } }
}
