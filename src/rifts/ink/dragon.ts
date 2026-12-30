// The Ink Dragon. It is a drawing too: blows go through it. When it dives, ink
// gives the piece it reaches a colour and a weight; that piece drags on the
// ground for three seconds, and only there can it be hurt.
//   1  dives, and drops of ink out of the clouds
//   2  it drinks the colour out of the floor (what it drank shows in its
//      throat: strike there), and calls paper people
//   3  dive after dive, and it tears the paper
// At nothing left it lies there as lines again, without an eye. The last stroke
// is that dot: everything stops for a beat, it wakes in colour, the picture gets
// its depth, and it carries you home over the whole scroll. There it waits for
// the orb (Boss.ts).

import * as THREE from 'three';
import { clamp01, damp, easeOut, reducedMotion, smooth, smoother, turnTo } from '../../engine/ease';
import { LIT, P, particles } from '../../engine/gfx/Particles';
import { m } from '../../i18n';
import type { RiftSfx } from '../audio';
import type { Actor, Kind } from '../run/Actors';
import type { RiftBoss } from '../run/Boss';
import type { Shot } from '../run/View';
import type { Ink } from './level';
import { Body, GAP, NODES } from './dragonModel';
import { KINDS, splash } from './foes';
import type { Live } from './pieces';
import { COURT, uOf, WALK, wx } from './scroll';

const AIM = 1.15, DIVE = 1.7, HOLD = 3.5, GULP = 1.35, GORGED = 3.1;
type Move = 'away' | 'enter' | 'swim' | 'aim' | 'dive' | 'caught' | 'loose' | 'gulp' | 'gorged' | 'rain' | 'tear' | 'shift' | 'still' | 'dot' | 'wake' | 'ride' | 'home' | 'gone';
const V = new THREE.Vector3();
/** farther back, and looking higher: it needs the sky */
const COURT_VIEW: Shot = { kind: 'side', yaw: 0, on: { x: 0, z: WALK }, dist: 27, lift: 0.5, fov: 38, wide: 20, rise: 5.2 };

export class Dragon implements RiftBoss {
  readonly name = m('The Ink Dragon');
  readonly maxHp = 600;
  hp = this.maxHp;
  phase = 0;
  spent = false;
  omen = 0;
  readonly size = 9;
  state: Move = 'away';
  t = 0;
  readonly pos = { x: 0, y: -100, z: 0 };
  /** for the music: how much of it has had colour */
  tint = 0;
  readonly log = { dives: 0, caught: 0, gulps: 0, hits: 0 };
  private body: Body | null = null;
  private bits: Actor[] = [];
  private cx = wx((COURT.u0 + COURT.u1) / 2);
  private y = COURT.y;
  private ang = 0;
  private wait = 1;
  private n = 0;
  private from = 1;
  private low = 0;
  private struck = 0;
  private hitAt = -9;
  private time = 0;
  private again_ = false;
  private slabs: Live[] = [];
  private drunk: Live[] = [];
  private tears: { x: number; t: number; m: THREE.Mesh }[] = [];
  private hold = 0;
  private got = 0;
  private twice = false;
  private curve: THREE.CatmullRomCurve3 | null = null;
  private yaw0 = 0;
  private light: THREE.Mesh | null = null;

  constructor(private lv: Ink) { this.slabs = lv.pieces.named('slab'); }
  private get run(): Ink['host'] { return this.lv.host; }
  private get bag(): Record<string, number> { return (this.run.save.bag ??= {}); }
  get again(): boolean { return this.again_; }
  /** is it tamed already (the game was closed on the way home)? */
  get tamed(): boolean { return !!this.bag.tamed; }
  /** stages won stay won when you go down (0 .. 2) */
  private get won(): number { return Math.min(2, this.bag.stage ?? 0); }
  get fighting(): boolean { return this.phase > 0 && this.hp > 0; }
  /** the world stands still for the beat before it wakes */
  get stopped(): boolean { return this.state === 'dot' && this.t < 1; }
  get riding(): boolean { return this.state === 'ride' || (this.state === 'wake' && this.t > 1.7); }

  private enter(s: Move): void { this.state = s; this.t = 0; }
  private at(name: RiftSfx, pitch = 0, vol = 1, in_ = 0): void { this.run.sfx(name, { x: this.pos.x, y: this.pos.y, z: this.pos.z, pitch, vol, in: in_ }); }

  // --- set up, take away --------------------------------------------------------------------------

  begin(): void {
    this.clear();
    this.hp = this.maxHp * (1 - this.won / 3); this.phase = 0; this.spent = false; this.omen = 0; this.tint = 0;
    this.enter('away');
    if (this.run.part === 5) for (const l of this.slabs) this.lv.pieces.make(l, true);
    if (this.tamed) this.wait_();
  }
  private clear(): void {
    this.body?.dispose(); this.body = null;
    this.bits.length = 0; this.drunk.length = 0;
    for (const t of this.tears) { t.m.removeFromParent(); t.m.geometry.dispose(); (t.m.material as THREE.Material).dispose(); }
    this.tears.length = 0;
    this.lv.place.round(false);
  }
  dispose(): void { this.clear(); this.light?.removeFromParent(); this.light?.geometry.dispose(); (this.light?.material as THREE.Material | undefined)?.dispose(); }

  private meet(): void {
    this.again_ = !!this.bag.met;
    this.body = new Body(this.run);
    const a = this.body.at;
    for (let i = 0; i < NODES; i++) { a[i * 3] = this.cx + 30 + i * GAP; a[i * 3 + 1] = this.y + 9; a[i * 3 + 2] = -9; }
    // three places on it that can be hit; put where the colour is
    const kind: Kind = { id: 'dragon', hp: 9999, box: { w: 1.7, h: 1.9 }, weight: 1, speed: 0, flies: true, open: true, model: (k) => { k.bone('root', null, 0, 0, 0); k.box('root', 0, 0, 0, 0.1, 0.1, 0.1, '#1b1a1e'); return { legLen: 1 }; }, burst: 0x1b1a1e,
      think: (o) => { o.vel.x = o.vel.y = o.vel.z = 0; }, pose: () => { /* it is only a place */ }, guard: (o, dmg) => this.guard(o, dmg) };
    for (let i = 0; i < 3; i++) { const b = this.run.actors.add(kind, this.cx, -60, WALK); b.awake = true; b.n.dragon = 1; b.group.visible = false; this.bits.push(b); }
    this.run.view.set(COURT_VIEW);
    this.enter('enter');
  }

  private guard(a: Actor, dmg: number): number {
    if (this.state !== 'caught' && this.state !== 'gorged') return 0;
    if (this.time - this.hitAt < 0.06) return 0; // (one blow, however many places it touches)
    this.hitAt = this.time;
    this.log.hits++; this.got++;
    this.hp = Math.max(0, this.hp - dmg);
    a.flash = 0;
    if (this.got % 6 === 5 && this.lv.ink < this.lv.full) this.lv.ink++;
    if (this.hp <= 0) this.fall(); else if (this.phase < 3 && this.hp <= this.maxHp * (1 - this.phase / 3)) this.shift();
    return Math.min(dmg, 1);
  }
  private shift(): void {
    this.phase++; this.bag.stage = this.phase - 1; this.tint = Math.max(0.25, this.tint);
    this.shed(); this.enter('shift');
    this.at('roar'); this.run.shake(0.8, 0.28);
    const p = this.run.player; p.hp = Math.min(20, p.hp + 8); if (p.hunger < 14) p.hunger = 14;
    this.n = 0;
  }
  private fall(): void {
    this.shed();
    for (const b of this.bits) { b.pos.y = b.home.y = -60; }
    this.enter('still');
    if (!reducedMotion()) this.run.combat.stop = 0.5;
    this.run.shake(0.7, 0.3); this.at('fall');
    for (const a of this.run.actors.list) if (!a.n.dragon && !a.dead) this.run.actors.hit(a, { dmg: 99, x: a.pos.x + 1, z: WALK, push: 4, lift: 5, heavy: true, from: 'world' });
    this.lv.blots.clear();
    this.hold = this.run.player.pos.x;
  }
  /** Its colour runs off it. */
  private shed(): void {
    const b = this.body!;
    for (let i = 0; i < NODES; i++) if (b.colour[i] > 0.3) { splash(b.at[i * 3], b.at[i * 3 + 1], 3); }
    b.colour.fill(0); b.headColour = 0;
  }

  // --- ink ---------------------------------------------------------------------------------------------

  /** Ink came down at x, y. */
  inked(x: number, y: number, rx: number, ry: number): void {
    const b = this.body;
    if (!b || (this.state !== 'dive' && this.state !== 'caught')) return;
    let n = 0;
    for (let i = 2; i < NODES - 2; i++) {
      if (Math.abs(b.at[i * 3 + 2] - WALK) > 3) continue;
      const u = (b.at[i * 3] - x) / (rx + 0.6), v = (b.at[i * 3 + 1] - y) / (ry + 0.8);
      if (u * u + v * v < 1) { b.colour[i] = 1; n++; }
    }
    if (n < 2 || this.state === 'caught') return;
    // that piece is real now, and heavy
    let from = -1, to = -1;
    for (let i = 2; i < NODES - 2; i++) if (b.colour[i] > 0.5) { if (from < 0) from = i; to = i; }
    // (no more of it than you can reach)
    const mid = Math.max(5, Math.min(21, Math.round((from + to) / 2)));
    for (let i = 0; i < NODES; i++) b.colour[i] = Math.abs(i - mid) > 4 ? 0 : 1;
    this.n0 = mid; this.hold = Math.max(this.cx - 15, Math.min(this.cx + 15, b.at[mid * 3]));
    this.enter('caught'); this.got = 0; this.log.caught++;
    this.tint = Math.min(1, this.tint + 0.24);
    this.at('impact', 2); this.run.shake(0.3, 0.16);
    if (this.lv.ink < this.lv.full) this.lv.ink++;
    const p = this.run.player; if (!p.dead) p.hp = Math.min(20, p.hp + 2);
  }
  private n0 = 10;

  /** The ability while it lies there: the last stroke. */
  stroke(): boolean | null {
    if (this.state !== 'still') return null;
    if (this.t < 1.2) return false;
    this.enter('dot');
    this.bag.tamed = 1; this.bag.stage = 0;
    const p = this.run.player; p.vel.x = 0;
    this.run.sfx('dot');
    this.run.host.renderer.triggerSwing();
    for (let i = 0; i < 10; i++) { const T = 0.3, b = this.body!.at; particles.add({ kind: P.DOT, x: p.pos.x, y: p.pos.y + 1.3, z: 9.6, vx: (b[0] - p.pos.x) / T + (Math.random() - 0.5), vy: (b[1] - p.pos.y - 1) / T + 3, life: T, size: 0.3, grow: 0.18, r: 0.02, g: 0.02, b: 0.03, a: 1, grav: 20, lit: LIT.SELF, inT: 0, outT: 0.04 }); }
    this.run.host.save();
    return true;
  }

  // --- each frame ------------------------------------------------------------------------------------------

  update(dt: number, real: number): void {
    const run = this.run, p = run.player, u = uOf(p.pos.x);
    this.time += dt; this.t += this.state === 'dot' ? real : dt;
    if (this.state === 'away') {
      if (run.part !== 5) return;
      const door = COURT.u0 + 2;
      this.omen = this.bag.met ? 1 : clamp01((u - door + 14) / 13);
      if (u > door + 3.5 && !p.dead) this.meet();
      return;
    }
    const b = this.body;
    if (!b) { this.after(real); return; }
    this.struck = Math.max(0, this.struck - dt);
    if (this.phase > 0 && this.hp > 0) this.pen();
    this.move(b, dt, real);
    this.torn(dt);
    this.pos.x = b.at[0]; this.pos.y = b.at[1]; this.pos.z = b.at[2];
    b.update(real);
    this.zones(b);
    // the floor it drank comes back by itself in the end
    for (let i = this.drunk.length - 1; i >= 0; i--) { const l = this.drunk[i]; l.t += dt; if (l.real) this.drunk.splice(i, 1); else if (l.t > 11) { this.lv.pieces.make(l); this.drunk.splice(i, 1); } }
  }

  /** Nobody leaves while it lasts. */
  private pen(): void {
    const p = this.run.player, a = wx(COURT.u0 - 2), c = wx(COURT.u1 + 3);
    if (p.pos.x > a) { p.pos.x = a; p.vel.x = Math.min(0, p.vel.x); } else if (p.pos.x < c) { p.pos.x = c; p.vel.x = Math.max(0, p.vel.x); }
  }

  /** The head goes there; the rest follows like a rope. */
  private lead(b: Body, x: number, y: number, z: number): void {
    const a = b.at;
    a[0] = x; a[1] = y; a[2] = z;
    for (let i = 1; i < NODES; i++) this.pull(a, i, i - 1);
  }
  private pull(a: Float32Array, i: number, j: number): void {
    const dx = a[i * 3] - a[j * 3], dy = a[i * 3 + 1] - a[j * 3 + 1], dz = a[i * 3 + 2] - a[j * 3 + 2], l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
    if (l <= GAP * 0.98) return;
    const k = GAP / l;
    a[i * 3] = a[j * 3] + dx * k; a[i * 3 + 1] = a[j * 3 + 1] + dy * k; a[i * 3 + 2] = a[j * 3 + 2] + dz * k;
  }
  /** Steer the head toward a place, never faster than `v`. */
  private seek(b: Body, x: number, y: number, z: number, rate: number, v: number, dt: number): void {
    const a = b.at, k = 1 - Math.exp(-rate * dt), l = Math.hypot(x - a[0], y - a[1], z - a[2]) || 1, s = Math.min(k, v * dt / l);
    this.lead(b, a[0] + (x - a[0]) * s, a[1] + (y - a[1]) * s, a[2] + (z - a[2]) * s);
  }

  private move(b: Body, dt: number, real: number): void {
    const run = this.run, p = run.player, { cx, y } = this, a = b.at;
    let jaw = 0.12 + 0.1 * Math.sin(this.time * 1.7), gloom = [0, 0.12, 0.42, 0.85][this.phase] ?? 0;
    switch (this.state) {
      case 'enter': {
        // far behind the hills first, only a line; then it turns and comes
        const T = this.again_ ? 1.8 : 4.2, k = clamp01(this.t / T), w = k * 6.6 + 0.4;
        const far = 1 - smooth(k * 1.2 - 0.2);
        this.lead(b, cx + 24 * Math.cos(w) + far * 5, y + 8 + 3.4 * Math.sin(w * 1.6), 2 - 34 * far * (this.again_ ? 0.4 : 1));
        if (!this.again_ && this.got === 0 && k > 0.5) { this.got = 1; this.at('roar'); run.shake(1, 0.26); run.ui.title(m('The Ink Dragon'), m('Only what has colour can be struck.')); jaw = 1; }
        if (k > 0.5 && k < 0.8) jaw = 1;
        if (k >= 1) { this.phase = 1 + this.won; this.bag.met = 1; this.wait = 1; this.ang = 0; this.enter('swim'); }
        break;
      }
      case 'swim': {
        this.ang += dt * (this.phase === 3 ? 1.35 : 1.05);
        this.seek(b, cx + Math.cos(this.ang) * 17, y + 9.6 + Math.sin(this.ang * 2) * 2.4, 3.4 + Math.sin(this.ang) * 1.5, 5, 24, dt);
        if ((this.wait -= dt) <= 0 && !p.dead && this.drops <= 0) this.next();
        break;
      }
      case 'rain': {
        this.ang += dt * 1.3;
        this.seek(b, cx + Math.cos(this.ang) * 16, y + 11 + Math.sin(this.ang * 2) * 1.6, 3, 5, 26, dt);
        jaw = 0.8;
        if (this.drops > 0 && (this.gap -= dt) <= 0) { this.gap = this.phase === 3 ? 0.2 : 0.27; this.drops--; const at = this.drops % 3 === 0 ? p.pos.x + p.vel.x * 0.5 : cx + (Math.random() - 0.5) * 34; this.lv.blots.drop(at, y + 10.5, 3, 0.85); }
        if (this.drops <= 0 && this.t > 1.2) { this.wait = 0.9; this.enter('swim'); }
        break;
      }
      case 'aim': {
        const k = clamp01(this.t / AIM);
        if (this.t < AIM * 0.55) this.low = Math.max(cx - 14, Math.min(cx + 14, p.pos.x));
        this.seek(b, cx + this.from * 20, y + 10.5, WALK, 4.5, 32, dt);
        jaw = k;
        // where it will pass, in cinnabar
        if (particles.room(0.8)) for (let i = 0; i < 4; i++) { this.path((this.t * 1.1 + i * 0.25) % 1, V); particles.add({ kind: P.DOT, x: V.x, y: V.y, z: 9.8, life: 0.42, size: 0.85, grow: 0.4, r: 0.62, g: 0.05, b: 0.02, a: 0.85, lit: LIT.SELF, inT: 0.04, outT: 0.2 }); }
        if (k >= 1) { this.enter('dive'); this.log.dives++; this.at('dive', -6); this.at('sweep', -8); }
        break;
      }
      case 'dive': {
        const T = this.phase === 3 ? DIVE * 0.9 : DIVE, k = this.t / T;
        this.path(Math.min(1, k), V);
        const w = 1 - Math.exp(-16 * dt);
        if (k < 1) this.lead(b, a[0] + (V.x - a[0]) * w, a[1] + (V.y - a[1]) * w, a[2] + (WALK + 0.2 - a[2]) * w);
        else this.lead(b, a[0] - this.from * 20 * dt, a[1] + 9 * dt, a[2]);
        jaw = k < 0.5 ? 1 : 0.3;
        this.touch(b);
        if (this.t > T + 0.75) { if (this.twice) { this.twice = false; this.dive(); } else { this.wait = this.phase === 3 ? 0.9 : 1.3; this.ang = this.from > 0 ? Math.PI : 0; this.enter('swim'); } }
        break;
      }
      case 'caught': case 'gorged': {
        const T = this.state === 'gorged' ? GORGED : HOLD, c = this.n0, th = this.t > T - 0.5 ? 1 : 0;
        if (this.state === 'caught') {
          // the coloured piece lies on the ground, both ends strain to get away
          const k = 1 - Math.exp(-9 * dt), i = c * 3;
          a[i] += (this.hold + Math.sin(this.time * 31) * 0.05 * (1 + th * 3) - a[i]) * k; a[i + 1] += (y + 0.95 + Math.abs(Math.sin(this.time * 9)) * 0.12 - a[i + 1]) * k; a[i + 2] += (WALK - a[i + 2]) * k;
          const s = this.from;
          a[0] += ((this.hold - s * 7.5 + Math.sin(this.time * 5) * 1.4) - a[0]) * k * 0.4; a[1] += (y + 6.5 + Math.sin(this.time * 7) * 1.2 - a[1]) * k * 0.4;
          for (let j = c - 1; j >= 0; j--) this.pull(a, j, j + 1);
          for (let j = c + 1; j < NODES; j++) { a[j * 3 + 1] += Math.max(-0.4, (y + 0.7 + (j - c) * 0.22 + Math.sin(this.time * 6 + j) * 0.4 - a[j * 3 + 1])) * k * 0.25; this.pull(a, j, j - 1); }
        } else this.seek(b, this.hold - this.from * 3.2, y + 1.9 + Math.sin(this.time * 8) * 0.12, WALK, 7, 20, dt);
        jaw = 0.6 + 0.4 * Math.sin(this.time * 11);
        if (th) for (let j = 0; j < NODES; j++) b.colour[j] = Math.max(0, b.colour[j] - dt * 1.4);
        if (this.t > T) { this.shed(); this.at('wash'); this.enter('loose'); }
        break;
      }
      case 'loose': case 'shift': {
        this.seek(b, cx + this.from * 9, y + 11.5, 5, 3.5, 26, dt);
        jaw = this.state === 'shift' ? 1 : 0.4;
        if (this.t > (this.state === 'shift' ? 1.7 : 0.7)) { this.wait = 0.7; this.ang = this.from > 0 ? 0 : Math.PI; this.enter('swim'); }
        break;
      }
      case 'gulp': {
        const k = clamp01(this.t / GULP);
        this.hold = Math.max(cx - 12, Math.min(cx + 12, this.low));
        this.seek(b, this.hold - this.from * 5.5, y + 4.6 - k * 1.2, WALK, 5, 30, dt);
        jaw = 1;
        // colour rises out of the floor into its mouth
        if (particles.room(0.8)) for (const l of this.drunk) for (let i = 0; i < 2; i++) { const x = wx(l.p.u0 + Math.random() * 5), q = 0.45; particles.add({ kind: P.DOT, x, y: y + 0.1, z: 8 + Math.random() * 2, vx: (a[0] - x) / q, vy: (a[1] - 0.6 - y) / q, life: q, size: 0.34, grow: 0.1, r: 0.05 + 0.5 * Math.random(), g: 0.28, b: 0.34, a: 0.9, lit: LIT.SELF, inT: 0.03, outT: 0.08 }); }
        for (const l of this.drunk) this.lv.colour.wash(l.p.u0, l.p.u1, y - 3, y, dt * 0.8);
        if (k >= 1) {
          for (const l of this.drunk) { this.lv.pieces.unmake(l); l.t = 0; }
          this.at('wash'); run.shake(0.3, 0.12);
          // what it drank shines in its throat
          for (let i = 0; i < NODES; i++) b.colour[i] = i < 8 ? 1 : 0;
          this.n0 = 4; this.got = 0; b.headColour = 0;
          this.tint = Math.max(0.1, this.tint - 0.2);
          this.enter('gorged');
        }
        break;
      }
      case 'tear': {
        this.ang += dt * 1.2;
        this.seek(b, cx + Math.cos(this.ang) * 15, y + 11 + Math.sin(this.ang * 2) * 1.5, 3, 5, 26, dt);
        jaw = 1;
        const every = 0.72;
        if (this.drops > 0 && this.t > (4 - this.drops) * every) { this.drops--; this.rip(p.pos.x + p.vel.x * 0.25); }
        if (this.drops <= 0 && this.t > 3.6) { this.wait = 0.6; this.enter('swim'); }
        break;
      }
      case 'still': {
        // it comes down along the floor, its head beside you
        const s = this.hold > cx ? -1 : 1, x = Math.max(cx - 13, Math.min(cx + 13, this.hold + s * 4.2)), k = 1 - Math.exp(-2.6 * dt);
        this.lead(b, a[0] + (x - a[0]) * k, a[1] + (y + 0.95 - a[1]) * k, a[2] + (WALK - 0.4 - a[2]) * k);
        for (let i = 1; i < NODES; i++) { const g = i * GAP; a[i * 3] += (x + s * g * 0.86 - a[i * 3]) * k * 0.6; a[i * 3 + 1] += (y + 0.7 + Math.sin(i * 0.55) * 0.35 + 0.12 * Math.sin(this.t * 1.6 + i * 0.3) - a[i * 3 + 1]) * k; a[i * 3 + 2] += (WALK - 1.4 + Math.sin(i * 0.4) - a[i * 3 + 2]) * k; this.pull(a, i, i - 1); }
        jaw = 0.15 + 0.12 * Math.sin(this.t * 1.6); gloom = 0.55 * (1 - clamp01(this.t));
        for (const l of this.slabs) if (!l.real && this.t > 0.4) this.lv.pieces.make(l);
        break;
      }
      case 'dot': {
        gloom = 0;
        if (this.t > 0.3) b.headColour = 1;
        if (this.t >= 1.05) { this.enter('wake'); this.at('roar', 5); this.at('seal', 0, 0.8); run.shake(0.8, 0.16); this.lv.flood(uOf(a[0])); this.yaw0 = p.pos.x > a[0] ? Math.PI / 2 : -Math.PI / 2; }
        break;
      }
      case 'wake': {
        // colour runs down it; it rises over you, and the picture gets its depth
        for (let i = 0; i < NODES; i++) if (this.t * 26 > i) b.colour[i] = Math.min(1, b.colour[i] + real * 5);
        const k = smooth(this.t / 1.7), w = this.t * 2.2;
        this.seek(b, p.pos.x + Math.cos(w) * 6 * (1 - k * 0.8), y + 2 + 5 * k, WALK + Math.sin(w) * 5 * k, 3, 14, real);
        if (this.t > 1.7 && !this.curve) { this.lv.place.round(true); this.fly(b); run.view.set(null, 1.4); }
        if (this.t > 1.75) { this.enter('ride'); this.set = p.yaw = Math.atan2(a[6] - a[0], a[8] - a[2]); this.own = false; run.host.renderer.setHeldVisible(false); }
        break;
      }
      case 'ride': this.ride(b, real); return;
      case 'home': {
        // it curls up by the bank and waits
        const w = this.t * 0.4, x = wx(24), k = 1 - Math.exp(-1.6 * real);
        this.lead(b, a[0] + (x + 5.5 - a[0]) * k, a[1] + (50.2 + Math.sin(w * 3) * 0.12 - a[1]) * k, a[2] + (WALK - 0.5 - a[2]) * k);
        for (let i = 1; i < NODES; i++) { const g = i * 0.42 + 0.4; a[i * 3] += (x + 5.2 - i * 0.12 - 5.2 * (1 - Math.cos(g)) - a[i * 3]) * k; a[i * 3 + 1] += (48.4 + Math.sin(i * 0.7 + w * 2) * 0.8 - a[i * 3 + 1]) * k; a[i * 3 + 2] += (WALK - 1.5 - Math.sin(g) * 4.4 - a[i * 3 + 2]) * k; this.pull(a, i, i - 1); }
        if (this.t > 1.8) this.spent = true;
        break;
      }
      case 'gone': b.fade = Math.max(0, 1 - this.t / 0.9); if (this.t > 0.95) this.clear(); return;
      case 'away': break;
    }
    b.jaw = damp(b.jaw, jaw, 12, real);
    this.lv.gloom = damp(this.lv.gloom, gloom, 1.6, real);
  }

  /** How it passes: down through the low point and up the other side. */
  private path(k: number, v: THREE.Vector3): void {
    const x0 = this.cx + this.from * 20, x1 = this.cx - this.from * 20, q = 2 * k - 1;
    // a parabola through the ends and the low point
    const l0 = (k - 0.5) * (k - 1) * 2, l1 = -4 * k * (k - 1), l2 = 2 * k * (k - 0.5);
    v.set(x0 * l0 + this.low * l1 + x1 * l2, this.y + 1.35 + 9.4 * q * q, WALK);
  }

  private touch(b: Body): void {
    const p = this.run.player, a = b.at, my = p.pos.y + 0.9;
    if (this.struck > 0) return;
    if (Math.abs(a[0] - p.pos.x) < 1.35 && Math.abs(a[1] - my) < 1.7) { this.struck = 1.2; this.run.strike(5, a[0] + this.from, WALK, 8); return; }
    for (let i = 3; i < NODES - 3; i++) if (Math.abs(a[i * 3] - p.pos.x) < 0.7 && Math.abs(a[i * 3 + 1] - my) < 1.3) { this.struck = 1.2; this.run.strike(3, a[i * 3] + this.from, WALK, 5); return; }
  }

  /** The places to strike sit on what has colour. */
  private zones(b: Body): void {
    const on = this.state === 'caught' || this.state === 'gorged', a = b.at;
    this.bits.forEach((o, i) => {
      const n = Math.max(0, Math.min(NODES - 1, this.n0 + (i - 1) * 2));
      o.pos.x = on ? a[n * 3] : this.cx; o.pos.y = on ? a[n * 3 + 1] - 0.95 : -60; o.pos.z = WALK; o.dead = !on; o.gone = 0; o.stun = 0;
    });
  }

  // --- what it does next ----------------------------------------------------------------------------------------

  private drops = 0;
  private gap = 0;
  private dive(): void { this.from = -this.from; this.enter('aim'); this.at('warnBreath', 0, 1, Math.max(0, AIM - 1.1)); }
  private rainfall(n: number): void { this.enter('rain'); this.drops = n; this.gap = 0.4; this.at('warnWind', 2); }
  private gulp(): void {
    this.enter('gulp'); this.log.gulps++;
    const p = this.run.player, u = uOf(p.pos.x);
    this.low = p.pos.x; this.from = p.pos.x > this.cx ? 1 : -1;
    // the slab under you and one beside it (never all: there is always somewhere to go)
    const near = this.slabs.filter((l) => l.real).sort((q, w) => Math.abs((q.p.u0 + q.p.u1) / 2 - u) - Math.abs((w.p.u0 + w.p.u1) / 2 - u));
    this.drunk.push(...near.slice(0, Math.min(this.phase === 3 ? 3 : 2, Math.max(0, near.length - 3))));
    for (const l of this.drunk) this.lv.place.strokes.set(l.p.id, 2);
    this.at('warnBreath', -3, 1, Math.max(0, GULP - 1.1));
  }
  private next(): void {
    const n = this.n++, run = this.run;
    if (this.phase === 1) { if (n % 3 === 2) this.rainfall(9); else this.dive(); return; }
    if (this.phase === 2) {
      if (n % 4 === 0) this.gulp(); else if (n % 4 === 2) { this.rainfall(8); for (let i = 0; i < 2; i++) { const s = i ? 1 : -1, a = run.actors.add(KINDS.man, this.cx + s * 21, this.y, WALK); splash(a.pos.x, this.y, 9); } } else this.dive();
      return;
    }
    if (n % 4 === 0) { this.twice = true; this.dive(); } else if (n % 4 === 1) { this.enter('tear'); this.drops = 4; this.at('warnTear', -2); } else if (n % 4 === 2) this.gulp(); else this.dive();
  }

  /** A tear in the paper, from top to bottom: first a thread of red, then the black behind it. */
  private rip(x: number): void {
    const g = new THREE.PlaneGeometry(1, 30, 1, 14), v = g.attributes.position;
    for (let i = 0; i < v.count; i++) v.setX(i, v.getX(i) * (0.55 + 0.45 * Math.sin(v.getY(i) * 2.1 + i)) + 0.12 * Math.sin(v.getY(i) * 3.7));
    const o = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xa31408, fog: false, transparent: true, side: THREE.DoubleSide }));
    o.position.set(x, this.y + 10, 9.9); o.scale.x = 0.06; o.renderOrder = 6;
    this.run.scene.add(o); this.tears.push({ x, t: 0, m: o });
    this.run.sfx('warnTear', { x, y: this.y, z: WALK });
  }
  private torn(dt: number): void {
    for (let i = this.tears.length - 1; i >= 0; i--) {
      const t = this.tears[i], was = t.t; t.t += dt;
      const mt = t.m.material as THREE.MeshBasicMaterial;
      if (t.t < 0.62) t.m.scale.x = 0.07 + 0.05 * Math.sin(t.t * 40); else {
        if (was < 0.62) { mt.color.set(0x07080b); this.run.sfx('impact', { x: t.x, y: this.y, z: WALK }); this.run.shake(0.25, 0.14); if (Math.abs(this.run.player.pos.x - t.x) < 1.25) this.run.strike(4, t.x + Math.sign(t.x - this.run.player.pos.x) * 0.5, WALK, 6); }
        const k = (t.t - 0.62) / 0.6; t.m.scale.x = 2 * easeOut(k * 5) * (1 - smooth(k)); mt.opacity = 1 - smooth(k * 1.2 - 0.2);
        if (k >= 1) { t.m.removeFromParent(); t.m.geometry.dispose(); mt.dispose(); this.tears.splice(i, 1); }
      }
    }
  }

  // --- home ----------------------------------------------------------------------------------------------------------

  private fly(b: Body): void {
    const a = b.at, s = this.lv.sheet, pts = [new THREE.Vector3(a[0], a[1], a[2])];
    const over = (u: number): number => { for (let y = 158; y > 40; y--) if (s.at(Math.round(u), y)) return y; return 0; };
    for (let u = COURT.u0 - 30, i = 0; u > 70; u -= 62, i++) {
      let top = 46; for (let q = -20; q <= 20; q += 4) top = Math.max(top, over(u + q));
      pts.push(new THREE.Vector3(wx(u), Math.min(168, top + 9 + 5 * Math.sin(i * 1.3)), WALK + 9 + 9 * Math.sin(i * 0.9)));
    }
    pts.push(new THREE.Vector3(wx(44), 62, WALK + 12), new THREE.Vector3(wx(22), 54, WALK + 7), new THREE.Vector3(wx(12), 51.5, WALK + 1));
    this.curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    this.curve.arcLengthDivisions = 400; this.curve.getLengths();
  }
  /** Seconds of the flight. */
  static readonly FLIGHT = 25;
  private ride(b: Body, dt: number): void {
    const run = this.run, p = run.player, T = Dragon.FLIGHT, k = clamp01(this.t / T), e = k < 0.06 ? smoother(k / 0.06) * 0.03 + 0 : 0.03 + (k - 0.06) / 0.94 * 0.97, q = k > 0.9 ? 1 - Math.pow((1 - k) / 0.1, 1.6) * (1 - (0.03 + 0.84 / 0.94 * 0.97)) : e, a = b.at;
    this.curve!.getPointAt(clamp01(q), V);
    V.y += Math.sin(this.t * 1.9) * 0.7 * (1 - k);
    const w = 1 - Math.exp(-8 * dt);
    const ox = a[12], oz = a[14];
    this.lead(b, a[0] + (V.x - a[0]) * w, a[1] + (V.y - a[1]) * w, a[2] + (V.z - a[2]) * w);
    b.jaw = damp(b.jaw, 0.1, 5, dt); this.lv.gloom = damp(this.lv.gloom, 0, 2, dt);
    this.pos.x = a[0]; this.pos.y = a[1]; this.pos.z = a[2];
    // you sit behind its horns; looking about is yours
    run.host.renderer.setHeldVisible(false); // (the change of view shows it again)
    const mount = smooth(this.t / 0.8);
    p.pos.x += (a[12] - p.pos.x) * mount; p.pos.y += (a[13] + 0.85 - p.pos.y) * mount; p.pos.z += (a[14] - p.pos.z) * mount;
    p.vel.x = p.vel.y = p.vel.z = 0; p.clearFall(); p.untouchable = true;
    // you look ahead and a little to the scroll below, until you look for yourself; then you turn with it
    if (Math.hypot(a[12] - ox, a[14] - oz) > 0.02) {
      const go = Math.atan2(-(a[12] - ox), -(a[14] - oz));
      if (Math.abs(turnTo(this.set, p.yaw)) > 0.03 && this.t > 0.3) this.own = true;
      if (this.own) p.yaw += turnTo(this.yaw0, go); else { p.yaw += turnTo(p.yaw, go + 0.42 * Math.min(1, run.host.renderer.camera.aspect / 1.5)) * (1 - Math.exp(-2.6 * dt)); p.pitch = damp(p.pitch, -0.16, 2, dt); }
      this.set = p.yaw; this.yaw0 = go;
    }
    if (Math.random() < dt * 20) { const i = 3 + (Math.random() * 26 | 0); particles.add({ kind: P.PETAL, x: a[i * 3], y: a[i * 3 + 1], z: a[i * 3 + 2], vx: Math.random() - 0.5, vy: 0.5, vz: Math.random() - 0.5, life: 2, size: 0.2, r: 0.9, g: 0.35, b: 0.45, a: 0.9, grav: 0.8, drag: 0.5, lit: LIT.SELF, outT: 0.6 }); }
    if (k > 0.7 && !this.banked) { this.banked = true; this.lv.bank(); }
    if (k >= 1) this.land();
  }
  private banked = false;
  /** the way you were last turned, and whether you have looked about since */
  private set = 0;
  private own = false;
  private land(): void {
    const p = this.run.player, c = this.run.map.at('start');
    p.pos.x = c.x - 1; p.pos.y = c.y + 0.6; p.pos.z = WALK; p.yaw = Math.PI / 2; p.pitch = 0; p.untouchable = false;
    this.curve = null;
    this.run.host.renderer.setHeldVisible(true);
    this.enter('home');
    this.run.sfx('camp');
  }
  /** The game was closed after the last stroke: there it still lies. */
  private wait_(): void {
    this.body = new Body(this.run);
    const a = this.body.at;
    for (let i = 0; i < NODES; i++) { a[i * 3] = wx(24); a[i * 3 + 1] = 49; a[i * 3 + 2] = WALK - i * 0.2; }
    this.body.colour.fill(1); this.body.headColour = 1;
    this.hp = 0; this.phase = 3;
    this.lv.place.round(true); this.lv.bank();
    this.land();
    if (this.bag.paid) { this.enter('gone'); this.t = 2; this.clear(); this.lv.place.round(true); this.way(); }
  }

  /** The orb has it. */
  sealed(): void {
    this.spent = false;
    this.enter('gone');
    this.run.player.hp = 20;
    const c = this.pos;
    for (let i = 0, n = particles.amount(90); i < n; i++) { const u = Math.random() * 6.28, r = 1 + Math.random() * 6; particles.add({ kind: P.DOT, x: c.x + Math.cos(u) * r, y: c.y + (Math.random() - 0.4) * 4, z: c.z + Math.sin(u) * r, vx: -Math.cos(u) * r, vy: Math.random(), vz: -Math.sin(u) * r, life: 1 + Math.random() * 0.6, size: 0.34, grow: 0.05, r: 0.2, g: 0.75, b: 0.7, a: 0.85, lit: LIT.SELF, add: 0.5, inT: 0.1, outT: 0.5 }); }
    this.way();
  }
  /** The way out stands open. */
  private way(): void {
    if (this.light) return;
    const e = this.run.map.at('end'), mt = new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec2 vP; uniform float uT;
void main() { float x = abs(vP.x + 0.06 * sin(vP.y * 3.0 + uT * 2.0)), a = exp(-x * x * 9.0) + 0.5 * exp(-x * 2.4); a *= smoothstep(2.6, 1.6, abs(vP.y)); vec3 c = mix(vec3(0.7, 0.12, 0.04), vec3(1.0, 0.93, 0.78), exp(-x * x * 26.0)); gl_FragColor = vec4(c, min(1.0, a)); }` });
    this.light = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 5.4), mt);
    this.light.position.set(e.x, e.y + 2.6, e.z); this.light.renderOrder = 4;
    this.run.scene.add(this.light);
  }
  private leaving = 0;
  private after(dt: number): void {
    const p = this.run.player;
    if (!this.light) return;
    const e = this.light.position; (this.light.material as THREE.ShaderMaterial).uniforms.uT.value += dt;
    this.light.rotation.y = Math.atan2(p.pos.x - e.x, p.pos.z - e.z);
    if (Math.hypot(p.pos.x - e.x, p.pos.z - e.z) < 1.5 && !this.leaving && this.run.seal.state !== 'draw' && this.run.seal.state !== 'shake') { this.leaving = 1; this.run.finish(); }
  }
}
