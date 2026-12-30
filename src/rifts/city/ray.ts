// The Roofback Ray, the city's boss. It swims in the air between the two
// cities; blows glance off its back, so be in the city its belly looks at.
//   1  slow: a pass low along the street, a shower of its own tiles, the tail
//   2  it rolls over, and you have to change cities with it
//   3  it rings the bell on its tail: one beat of nothing, then eight, then
//      everything loose falls to the other city. Hold on to a lamp post.
// After three or four attacks it rears up, belly open, for a little over two
// seconds. At nothing left it is not dead: `spent`, it lies there and breathes.
//
// It moves by plan, not by physics: this class sets where it is each frame and
// the Actor only carries the body and takes the blows.

import * as THREE from 'three';
import { clamp01, damp, easeOut, reducedMotion, share, smooth, smoother, turnTo } from '../../engine/ease';
import type { Joint } from '../../engine/mobs/rig';
import { LIT, P, particles } from '../../engine/gfx/Particles';
import type { Actor, Kind } from '../run/Actors';
import type { Run } from '../run/Run';
import type { Pack } from './foePack';
import { dust, lift, to } from './foes';
import { HIGH, LOW } from './kit';
import { rayModel, RAY_MID, RAY_SCALE } from './rayModel';
import { SIGN, type Sign, type Signs } from './signs';

const MID = (LOW + HIGH) / 2;
/** seconds of warning: the pass, the shower, the tail */
const WARN = { sweep: 1.2, shower: 1, tail: 1.1 };
/** how long the belly stays open; longer when the bell caught it too */
const OPEN = 2.4, THROWN = 3.1;
/** the bell: a beat (126 to the minute), and how many are counted */
export const BEAT = 60 / 126, COUNT = 8;
/** half the width of the pass, and how near a lamp post is near enough */
const WIDE = 3.1, REACH = 2.5;
/** what the bell on its tail hits */
const TAIL = 2.8;

export interface Hall { x: number; z: number; r: number; posts: { x: number; z: number }[] }
type Move = 'enter' | 'swim' | 'sweepUp' | 'sweep' | 'shower' | 'tailUp' | 'tail' | 'rear' | 'open' | 'shrug' | 'roll' | 'shift' | 'bell' | 'spent' | 'gone';
interface Fall { s: Sign; at: number; up: 1 | -1; let: boolean }

const ground = (up: number): number => (up > 0 ? LOW : HIGH);
const Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), Q3 = new THREE.Quaternion(), AX = new THREE.Vector3(1, 0, 0), AZ = new THREE.Vector3(0, 0, 1), V = new THREE.Vector3();

export class Ray {
  readonly maxHp = 400;
  hp = this.maxHp;
  /** 0 not begun, 1 to 3 */
  phase = 0;
  spent = false;
  /** the middle of its body */
  readonly pos = { x: 0, y: MID, z: 0 };
  /** the city its belly looks at */
  face: 1 | -1 = 1;
  state: Move = 'enter';
  t = 0;
  /** counts blows turned by its back, and is told off when one landed */
  glances = 0;
  /** beats counted since the bell (0 none) */
  beat = 0;
  /** how the fight went (for tests) */
  readonly log = { hits: 0, opens: 0, bells: 0, thrown: 0 };
  private actor: Actor;
  private yaw = Math.PI; private pitch = 0; private roll = 0; private bank = 0;
  private ang = Math.PI / 2;
  private wait = 1; private n = 0; private limit = 3; private last = ''; private cycles = 0;
  private a = { x: 0, z: 0 }; private d = { x: 0, z: 1 };
  private sign: Sign | null = null;
  private falls: Fall[] = [];
  private safe: Sign[] = [];
  private shade: (Sign | null)[] = [null, null];
  private struck = false; private long = false; private brief = false;
  /** blows landed in this opening: a few of them give a heart back */
  private got = 0;
  private flap = 0; private bristle = 0;

  constructor(private run: Run, private pack: Pack, private signs: Signs, private hall: Hall, private poked: () => void, private hearts: (hp: number) => void) {
    const kind: Kind = { id: 'ray', hp: this.maxHp, box: { w: 7, h: 2.2 }, weight: 1, speed: 0, flies: true, model: rayModel, scale: RAY_SCALE, burst: 0x46506a,
      think: (a) => this.place(a), pose: (a, dt) => this.pose(a, dt), guard: (a, dmg, h) => this.guard(a, dmg, h.from === 'arrow') };
    this.actor = run.actors.add(kind, hall.x, MID, hall.z - 44);
    this.actor.awake = true;
    this.pos.x = hall.x; this.pos.z = hall.z - 44;
  }

  /** Bring it on; `brief` when you have met before. */
  begin(brief: boolean): void { this.brief = brief; this.enter('enter'); }
  /** Seconds the entrance takes. */
  get entrance(): number { return this.brief ? 1.7 : 4.2; }

  private enter(s: Move): void { this.state = s; this.t = 0; this.struck = false; }
  private pd(): number { const p = this.run.player.pos; return Math.hypot(p.x - this.pos.x, p.z - this.pos.z); }
  private at(name: 'warn' | 'slam' | 'gate' | 'title' | 'flip' | 'hit' | 'sweep' | 'block' | 'dive' | 'beaten', pitch = 0, vol = 1): void { this.run.sfx(name, { x: this.pos.x, y: this.pos.y, z: this.pos.z, pitch, vol }); }
  private drop(): void { if (this.sign) { this.sign.on = false; this.sign = null; } }

  // --- being hit ---------------------------------------------------------------------------

  private guard(a: Actor, dmg: number, arrow: boolean): number {
    if (this.spent) { this.poked(); return 0; }
    if (this.state === 'enter' || this.state === 'shift') return 0;
    if (this.run.player.up !== this.face) {
      this.glances++; this.at('block');
      for (let i = 0, n = particles.amount(8); i < n; i++) particles.add({ kind: P.SPARK, x: a.pos.x + (Math.random() - 0.5) * 3, y: a.my, z: a.pos.z + (Math.random() - 0.5) * 3, vx: (Math.random() - 0.5) * 6, vy: Math.random() * 3, vz: (Math.random() - 0.5) * 6, life: 0.3, size: 0.1, grow: 0.01, r: 1, g: 0.8, b: 0.5, add: true, lit: LIT.SELF, outT: 0.2 });
      return 0;
    }
    const v = arrow && this.state !== 'open' ? dmg * 0.6 : dmg;
    this.log.hits++; this.got++;
    this.hp = Math.max(0, this.hp - v);
    if (this.hp <= 0) { this.fall(); return Math.min(v, a.hp - 1); }
    if (this.phase < 3 && this.hp <= this.maxHp * (1 - this.phase / 3)) this.shift();
    return Math.min(v, a.hp - 1);
  }

  /** The next stage: it cries out, the light changes, you get a breath. */
  private shift(): void {
    this.phase++;
    this.clear();
    this.enter('shift');
    this.run.shake(0.7, 0.25);
    this.at('gate', 0, 1); this.at('warn', -9);
    this.scatter(40);
    this.cycles = 0; this.n = 0;
  }
  private fall(): void {
    this.spent = true;
    this.clear();
    this.enter('spent');
    this.a.x = this.pos.y;
    if (!reducedMotion()) this.run.combat.stop = 0.5; // the last blow takes its time
    this.run.shake(0.6, 0.3);
    this.at('slam', -7); this.scatter(60);
  }
  private clear(): void { this.drop(); for (const f of this.falls) f.s.on = false; this.falls.length = 0; for (const s of this.safe) s.on = false; this.safe.length = 0; this.beat = 0; }

  private scatter(n: number): void {
    for (let i = 0, c = particles.amount(n); i < c; i++) {
      const u = Math.random() * 6.28, r = Math.random() * 6, v = 2 + Math.random() * 6;
      particles.add({ kind: P.PIXEL, x: this.pos.x + Math.cos(u) * r, y: this.pos.y + this.face, z: this.pos.z + Math.sin(u) * r, vx: Math.cos(u) * v, vy: (2 + Math.random() * 6) * this.face, vz: Math.sin(u) * v,
        life: 0.8 + Math.random() * 0.8, size: 0.32, grow: 0.16, r: 0.07, g: 0.1, b: 0.16, grav: 14 * this.face, drag: 0.5, lit: LIT.WORLD, outT: 0.2 });
    }
  }

  // --- what it does next ----------------------------------------------------------------------

  private next(): void {
    const p = this.run.player, same = p.up === this.face;
    if (this.n >= this.limit) {
      this.n = 0; this.cycles++; this.limit = 3 + (Math.random() < 0.4 ? 1 : 0);
      if (this.phase === 3) { this.ring(); return; }
      this.rear(false);
      return;
    }
    if (this.phase >= 2 && this.last !== 'roll' && (this.n === 1 || (!same && this.n > 0 && Math.random() < 0.5))) { this.last = 'roll'; this.enter('roll'); this.at('flip'); this.at('warn', -5); return; }
    this.n++;
    let pick = 'shower';
    if (same) { const all = ['sweep', 'shower', 'tail'].filter((x) => x !== this.last); pick = this.n === 1 && this.phase === 1 && this.cycles === 0 ? 'sweep' : all[Math.floor(Math.random() * all.length)]; }
    this.last = pick;
    if (pick === 'sweep') this.sweepUp(); else if (pick === 'tail') { this.enter('tailUp'); this.pack.ground(V); this.sign = this.signs.get(SIGN.DISC, V.x, V.y, V.z, p.up, TAIL); this.at('warn', -7); } else this.shower();
  }

  private sweepUp(): void {
    this.enter('sweepUp');
    this.sign = this.signs.get(SIGN.STRIP, 0, 0, 0, this.face, WIDE, 18);
    const p = this.run.player.pos, l = this.pd() || 1;
    this.d.x = (p.x - this.pos.x) / l; this.d.z = (p.z - this.pos.z) / l;
    if (l < 1.5) { this.d.x = -Math.sin(this.yaw); this.d.z = -Math.cos(this.yaw); }
    this.aim(); this.at('warn', -9);
  }
  /** Lay the way through the place where the player is. */
  private aim(): void {
    const p = this.run.player.pos, h = this.hall, s = this.sign;
    // from the player to the point of this line nearest the middle of the court
    const k = (h.x - p.x) * this.d.x + (h.z - p.z) * this.d.z, x = p.x + this.d.x * k, z = p.z + this.d.z * k, off = Math.hypot(x - h.x, z - h.z);
    this.a.x = x; this.a.z = z;
    if (s) { s.x = x; s.z = z; s.y = ground(this.face); s.rz = Math.sqrt(Math.max(9, h.r * h.r - off * off)) + 0.5; s.yaw = Math.atan2(this.d.x, this.d.z); }
  }

  private shower(): void {
    const p = this.run.player, n = this.phase === 1 ? 5 : 7, up = p.up;
    this.enter('shower'); this.at('warn', -3); this.at('gate', 0, 0.35);
    this.pack.ground(V);
    for (let i = 0; i < n; i++) {
      // one where you are, the others about you, never quite closing the ring
      const u = this.t + i * 2.4 + Math.random() * 0.6, r = i ? 3.6 + (i % 3) * 1.7 : 0;
      const s = this.signs.get(SIGN.DISC, V.x + Math.cos(u) * r, i ? ground(up) : V.y, V.z + Math.sin(u) * r, up, 1.9);
      if (s) this.falls.push({ s, at: WARN.shower + (i % 2 ? 0.4 : 0), up, let: false });
    }
  }

  /** Up on its tail before you, belly bared. */
  private rear(long: boolean): void {
    const p = this.run.player.pos, h = this.hall, l = Math.hypot(h.x - p.x, h.z - p.z) || 1;
    this.long = long; this.enter('rear'); this.log.opens++; this.got = 0;
    this.a.x = p.x + (h.x - p.x) / l * 5.9; this.a.z = p.z + (h.z - p.z) / l * 5.9;
    if (l < 2) { this.a.x = p.x - Math.sin(this.yaw) * 5.9; this.a.z = p.z - Math.cos(this.yaw) * 5.9; }
  }

  private ring(): void {
    this.enter('bell'); this.beat = 0; this.log.bells++;
  }

  // --- each frame ---------------------------------------------------------------------------------

  /** Glide to a place. */
  private go(x: number, y: number, z: number, rate: number, dt: number): void { const k = share(rate, dt); this.pos.x += (x - this.pos.x) * k; this.pos.y += (y - this.pos.y) * k; this.pos.z += (z - this.pos.z) * k; }
  private turn(yaw: number, rate: number, dt: number): void { this.yaw += turnTo(this.yaw, yaw) * share(rate, dt); }
  private toward(x: number, z: number): number { return Math.atan2(this.pos.x - x, this.pos.z - z); }

  update(dt: number): void {
    if (dt <= 0) return;
    const run = this.run, p = run.player, h = this.hall, c = this.pos, y0 = ground(this.face), f = this.face, was = { x: c.x, z: c.z };
    this.t += dt;
    let pitch = 0, bank = 0, bristle = 0, beatRate = 2.2, heat = 0;
    switch (this.state) {
      case 'enter': {
        const T = this.entrance, k = clamp01(this.t / T);
        // out of the haze behind the hall, over your head, and round
        c.x = h.x + Math.sin(k * 3.14) * 3; c.y = MID + 1.5 * Math.sin(k * 6.28); c.z = h.z - (this.brief ? 26 : 44) + (this.brief ? 35 : 53) * smooth(k);
        this.turn(Math.PI, 6, dt);
        if (this.t >= T) { this.phase = 1; this.ang = Math.PI / 2; this.wait = 0.9; this.enter('swim'); }
        break;
      }
      case 'swim': {
        this.ang += dt * (this.phase === 3 ? 0.62 : 0.5);
        const x = h.x + Math.cos(this.ang) * 8.5, z = h.z + Math.sin(this.ang) * 8.5;
        this.go(x, MID - f * 1.6 + Math.sin(run.t * 0.8) * 0.9, z, 2.2, dt);
        this.turn(this.toward(x - Math.sin(this.ang) * 6, z + Math.cos(this.ang) * 6), 2.6, dt);
        bank = 0.24;
        if ((this.wait -= dt) <= 0 && !p.dead && run.flip.since > 0.4) this.next();
        break;
      }
      case 'sweepUp': {
        const s = this.sign, k = clamp01(this.t / WARN.sweep);
        if (this.t < 0.4) this.aim();
        if (s) s.k = k;
        this.go(this.a.x - this.d.x * (h.r + 5), y0 + f * 5.5, this.a.z - this.d.z * (h.r + 5), 3.4, dt);
        this.turn(Math.atan2(-this.d.x, -this.d.z), 6, dt);
        pitch = 0.25 * k; bristle = k * 0.4; beatRate = 5; heat = k * 0.5;
        if (this.t >= WARN.sweep) { this.enter('sweep'); this.d.x *= 1; this.at('dive'); this.at('sweep', -6); }
        break;
      }
      case 'sweep': {
        const T = this.phase === 3 ? 1.25 : 1.4, k = clamp01(this.t / T), L = h.r + 5, e = k * k * (1.6 - 0.6 * k), s = -L + 2 * L * e;
        c.x = this.a.x + this.d.x * s; c.z = this.a.z + this.d.z * s;
        c.y = y0 + f * (1.9 + 3.8 * Math.abs(e * 2 - 1) ** 3);
        this.turn(Math.atan2(-this.d.x, -this.d.z), 12, dt);
        pitch = 0.25 * (e * 2 - 1); beatRate = 0;
        if (this.sign) { this.sign.k = 1; this.sign.a = 1 - smooth(k * 1.6 - 0.6); }
        if (particles.room(0.6)) dust(c.x, y0, c.z, f, 3, 6);
        const dx = p.pos.x - c.x, dz = p.pos.z - c.z, feet = p.up > 0 ? p.pos.y : p.pos.y + 1.8;
        if (!this.struck && p.up === f && Math.abs(dx * this.d.x + dz * this.d.z) < 3 && Math.abs(dx * this.d.z - dz * this.d.x) < WIDE && (feet - y0) * f < 2.9) {
          this.struck = true;
          if (this.pack.strike(4, p.pos.x - this.d.x * 2 - (dx * this.d.z - dz * this.d.x > 0 ? this.d.z : -this.d.z), p.pos.z - this.d.z * 2 + (dx * this.d.z - dz * this.d.x > 0 ? this.d.x : -this.d.x), 11)) run.shake(0.35, 0.3);
        }
        if (Math.abs(e - 0.5) < 0.06) run.shake(0.25, 0.16);
        if (k >= 1) { this.drop(); this.resume(0.7); }
        break;
      }
      case 'shower': {
        bristle = clamp01(this.t / 0.5); beatRate = 1; heat = bristle * 0.3;
        this.ang += dt * 0.2;
        this.go(h.x + Math.cos(this.ang) * 6, MID - f * 0.5, h.z + Math.sin(this.ang) * 6, 1.6, dt);
        this.turn(this.toward(p.pos.x, p.pos.z), 1.6, dt);
        bank = Math.sin(this.t * 38) * 0.03 * bristle;
        if (this.t > 1.75) this.resume(0.7);
        break;
      }
      case 'tailUp': {
        const s = this.sign, k = clamp01(this.t / WARN.tail);
        if (s && this.t < 0.25) { this.pack.ground(V); if (s.up === p.up) { s.x = V.x; s.y = V.y; s.z = V.z; } }
        if (s) s.k = k;
        const x = s?.x ?? p.pos.x, z = s?.z ?? p.pos.z, l = Math.hypot(h.x - x, h.z - z), ux = l > 2 ? (h.x - x) / l : Math.sin(this.yaw), uz = l > 2 ? (h.z - z) / l : Math.cos(this.yaw);
        this.d.x = ux; this.d.z = uz;
        this.go(x + ux * 11, y0 + f * 5, z + uz * 11, 4.5, dt);
        this.turn(Math.atan2(-ux, -uz), 6, dt); // its back to you, the tail over your head
        pitch = -0.3 * k; heat = k * 0.4;
        if (this.t >= WARN.tail) {
          this.enter('tail');
          this.drop();
          // (the ring that runs out from it is for whoever got away from the bell)
          if (this.pack.caught(x, y0, z, f, TAIL + 0.1, 1.6)) this.pack.strike(3, c.x, c.z, 8); else this.pack.wave(x, y0, z, f, 8.5, 2);
          run.sfx('slam', { x, y: y0, z, pitch: -4 }); run.sfx('title', { x, y: y0, z, vol: 0.4 }); run.shake(0.4, 0.26); dust(x, y0, z, f, 26, 7);
        }
        break;
      }
      case 'tail': pitch = 0.12; if (this.t > 0.9) this.resume(0.6); break;
      case 'rear': case 'open': {
        const up = this.state === 'open' ? 1 : smoother(this.t / 0.65);
        this.go(this.a.x, y0 + f * (2.6 + 3 * up), this.a.z, 6, dt);
        this.turn(this.toward(p.pos.x, p.pos.z), this.state === 'rear' ? 7 : 1.2, dt);
        pitch = 1.32 * up; beatRate = this.state === 'rear' ? 4 : 0.9;
        heat = this.state === 'open' ? 0.35 + 0.35 * Math.sin(this.t * 9) : 0;
        if (this.state === 'rear') { if (this.t > 0.65) { this.enter('open'); run.shake(0.3, 0.14); this.at('slam', 2, 0.6); dust(c.x, y0, c.z, f, 20, 5); } } else if (this.t > (this.long ? THROWN : OPEN)) { if (this.got >= 4) this.hearts(2); this.enter('shrug'); }
        break;
      }
      case 'shrug': {
        const k = clamp01(this.t / 0.55);
        pitch = 1.32 * (1 - smooth(k)); beatRate = 9;
        this.go(this.a.x, MID - f, this.a.z, 2.5, dt);
        if (!this.struck && this.t > 0.3) { this.struck = true; if (p.up === f && this.pd() < 7 && !p.dead) p.applyKnockback(p.pos.x - c.x, p.pos.z - c.z, 7); this.at('sweep', -5); dust(c.x, y0, c.z, f, 24, 9); }
        if (k >= 1) this.resume(1);
        break;
      }
      case 'roll': {
        // over it goes; the belly is another city's
        const T = 1, k = clamp01(this.t / T);
        if (!this.struck && k > 0.5) { this.struck = true; this.face = -f as 1 | -1; this.scatter(24); this.at('sweep', -8); }
        this.go(h.x + Math.cos(this.ang) * 5, MID, h.z + Math.sin(this.ang) * 5, 2, dt);
        beatRate = 0.5;
        if (k >= 1) this.resume(0.35);
        break;
      }
      case 'shift': {
        const k = clamp01(this.t / 1.7);
        this.go(h.x, MID - f * 0.5, h.z, 2.4, dt);
        this.turn(this.toward(p.pos.x, p.pos.z), 3, dt);
        pitch = 1 * Math.sin(k * 3.14) * (1 - k * 0.4); bristle = Math.sin(k * 3.14); heat = bristle; beatRate = 6;
        if (k >= 1) { this.ang = Math.atan2(c.z - h.z, c.x - h.x); this.last = ''; if (this.phase === 2) { this.enter('roll'); this.last = 'roll'; this.at('flip'); } else this.ring(); }
        break;
      }
      case 'bell': this.toll(dt); pitch = -0.2 * Math.min(1, this.t); bristle = 0.3; beatRate = 0.6; heat = 0.5; break;
      case 'spent': {
        // down it comes on the side it is on, and lies there breathing
        const k = clamp01(this.t / 1.1), y = y0 + f * 1.55;
        c.y = this.a.x + (y - this.a.x) * k * k;
        c.x = damp(c.x, h.x, 1.6, dt); c.z = damp(c.z, h.z, 1.6, dt);
        pitch = 0.35 * (1 - k); beatRate = 0;
        if (k >= 1 && !this.struck) { this.struck = true; run.shake(0.9, 0.4); this.run.sfx('slam', { x: c.x, y: y0, z: c.z, pitch: -8 }); this.scatter(50); for (let i = 0; i < 3; i++) dust(c.x + (i - 1) * 5, y0, c.z, f, 20, 9); }
        break;
      }
      case 'gone': break;
    }
    this.shed(dt);
    // the banking follows how it turns; the roll goes round once per change
    this.pitch = damp(this.pitch, pitch * f, this.state === 'rear' || this.state === 'shrug' ? 14 : 6, dt);
    this.bank = damp(this.bank, bank, 4, dt);
    const want = this.face > 0 ? 0 : Math.PI;
    if (this.state === 'roll') { const k = smoother(this.t); this.roll = (this.struck ? want - Math.PI : want) + Math.PI * k; } else this.roll = want;
    this.flap += dt * beatRate; this.bristle = damp(this.bristle, bristle, 9, dt);
    this.actor.heat = Math.max(this.actor.heat, heat);
    this.shades(Math.hypot(c.x - was.x, c.z - was.z));
  }
  private resume(wait: number): void {
    this.ang = Math.atan2(this.pos.z - this.hall.z, this.pos.x - this.hall.x);
    this.wait = wait * (this.phase === 3 ? 0.75 : 1);
    this.enter('swim');
  }

  /** Tiles that were marked come down one after the other. */
  private shed(dt: number): void {
    const FLY = 0.55;
    for (let i = this.falls.length - 1; i >= 0; i--) {
      const q = this.falls[i], s = q.s;
      q.at -= dt;
      s.k = clamp01(1 - q.at / WARN.shower);
      if (!q.let && q.at < FLY) { q.let = true; for (let n = 0; n < 4; n++) { const u = n * 1.6; this.signs.drop(s.x + Math.cos(u) * 0.8, this.pos.y + this.face, s.z + Math.sin(u) * 0.8, s.y + 0.1 * q.up, q.at + n * 0.03, q.up); } }
      if (q.at > 0) continue;
      s.on = false; this.falls.splice(i, 1);
      if (this.pack.caught(s.x, s.y, s.z, q.up, 2.05, 1.5)) this.pack.strike(2, s.x, s.z, 5);
      this.run.sfx('beaten', { x: s.x, y: s.y, z: s.z, vol: 0.7 });
      dust(s.x, s.y, s.z, q.up, 7, 3);
      for (let n = 0, m = particles.amount(8); n < m; n++) { const u = Math.random() * 6.28, v = 1.5 + Math.random() * 3; particles.add({ kind: P.PIXEL, x: s.x, y: s.y + 0.3 * q.up, z: s.z, vx: Math.cos(u) * v, vy: (2 + Math.random() * 3) * q.up, vz: Math.sin(u) * v, life: 0.6, size: 0.22, grow: 0.08, r: 0.09, g: 0.13, b: 0.2, grav: 15 * q.up, drag: 0.6, outT: 0.2 }); }
    }
  }

  /** The bell: one beat of nothing, the stroke, eight beats, and the world turns over. */
  private toll(dt: number): void {
    const run = this.run, p = run.player, h = this.hall, t = this.t - BEAT * 1.5;
    this.go(h.x, MID, h.z, 2.6, dt);
    this.turn(this.toward(p.pos.x, p.pos.z), 1.2, dt);
    const b = t < 0 ? 0 : Math.floor(t / BEAT) + 1;
    if (b !== this.beat) {
      this.beat = b;
      if (b === 1) {
        run.sfx('title'); run.shake(0.5, 0.18);
        for (const q of h.posts) { const s = this.signs.get(SIGN.SAFE, q.x, ground(p.up), q.z, p.up, REACH); if (s) this.safe.push(s); }
        for (let i = 0, n = particles.amount(30); i < n; i++) { const u = i / n * 6.28; particles.add({ kind: P.DOT, x: this.pos.x, y: this.pos.y, z: this.pos.z, vx: Math.cos(u) * 14, vy: 0, vz: Math.sin(u) * 14, life: 0.9, size: 0.5, grow: 0.2, r: 1, g: 0.6, b: 0.2, a: 0.7, add: true, lit: LIT.SELF, drag: 1, outT: 0.6 }); }
      } else if (b <= COUNT) run.sfx('hit', { pitch: b, vol: b > COUNT - 2 ? 1 : 0.6 });
    }
    for (const s of this.safe) { s.k = clamp01(1 - t / (BEAT * COUNT)); s.up = p.up; s.y = ground(p.up); }
    if (t >= BEAT * COUNT) this.heave();
  }

  /** Is the player holding on: on the ground, within reach of a post? */
  private holding(): boolean {
    const p = this.run.player, feet = p.up > 0 ? p.pos.y : p.pos.y + 1.8;
    return Math.abs(feet - ground(p.up)) < 1.7 && this.hall.posts.some((q) => Math.hypot(q.x - p.pos.x, q.z - p.pos.z) < REACH);
  }
  private heave(): void {
    const run = this.run, p = run.player, held = this.holding(), h = this.hall;
    for (const s of this.safe) s.on = false;
    this.safe.length = 0; this.beat = 0;
    run.shake(0.8, held ? 0.24 : 0.36); run.sfx('flip'); run.sfx('slam', { pitch: -6, vol: 0.8 });
    // everything that lies loose goes over to the other side
    for (let i = 0, n = particles.amount(90); i < n; i++) {
      const u = Math.random() * 6.28, r = Math.sqrt(Math.random()) * h.r;
      particles.add({ kind: i % 3 ? P.PIXEL : P.PUFF, x: h.x + Math.cos(u) * r, y: ground(p.up) + 0.3 * p.up, z: h.z + Math.sin(u) * r, vx: 0, vy: 2 * p.up, vz: 0, life: 1.2, size: i % 3 ? 0.18 : 0.6, grow: 0.1, r: 0.4, g: 0.3, b: 0.26, a: 0.8, grav: -20 * p.up, outT: 0.3 });
    }
    // it is not spared either: it comes down with its belly to the side you were on
    this.face = p.up;
    if (!held && !p.dead) {
      this.log.thrown++;
      const l = Math.hypot(h.x - p.pos.x, h.z - p.pos.z) || 1;
      this.rear(false);
      run.flip.refill(); run.flip.turn();
      p.vel.x = (h.x - p.pos.x) / l * 3; p.vel.z = (h.z - p.pos.z) / l * 3;
      run.flip.since = 0.2; // (thrown, not turned: no grace)
      this.pack.strike(4, p.pos.x, p.pos.z, 0);
    } else this.rear(true);
    this.scatter(30);
  }

  /** Its shadow, on both streets. */
  private shades(_v: number): void {
    for (const i of [0, 1]) {
      const up = i ? -1 : 1, s = this.shade[i] ??= this.signs.get(SIGN.SHADOW, 0, 0, 0, up as 1 | -1, 9, 10);
      if (!s) continue;
      const far = Math.abs(this.pos.y - ground(up));
      s.on = this.state !== 'gone';
      s.x = this.pos.x; s.z = this.pos.z; s.y = ground(up); s.yaw = this.yaw; s.a = 0.75 - far * 0.028;
      s.rz = 10 * Math.max(0.45, Math.cos(this.pitch));
    }
  }

  // --- the body --------------------------------------------------------------------------------------

  /** Put the actor where the plan says. */
  private place(a: Actor): void {
    const f = this.face, c = this.pos, low = this.state === 'rear' || this.state === 'open' || this.spent, b = a.kind.box;
    b.w = low ? 5 : 7; b.h = this.spent ? 3 : low ? 4.4 : 2.2;
    a.up = f; a.vel.x = a.vel.y = a.vel.z = 0; a.stun = 0;
    a.pos.x = c.x; a.pos.z = c.z;
    a.pos.y = low ? (f > 0 ? LOW : HIGH - b.h) : c.y - b.h / 2;
    a.yaw = a.face = this.yaw;
    a.hp = Math.max(1, this.hp);
    (a as unknown as { tilt: number }).tilt = f > 0 ? 0 : Math.PI; // (it rolls by itself)
  }

  private pose(a: Actor, dt: number): void {
    const j = a.joints, k = share(12, dt), f = this.face, st = this.state, up = st === 'open' || st === 'rear';
    // the whole of it: about its own middle, whichever way the actor stands
    const gy = f > 0 ? a.pos.y : a.pos.y + a.kind.box.h;
    j.root.position.set(0, (this.pos.y - gy) * f / RAY_SCALE, 0);
    Q1.setFromAxisAngle(AZ, f > 0 ? 0 : -Math.PI); Q2.setFromAxisAngle(AX, this.pitch); Q3.setFromAxisAngle(AZ, this.roll + this.bank);
    j.root.quaternion.copy(Q1.multiply(Q2).multiply(Q3));
    // wings: a wave that runs out to the tips
    const w = this.flap, sp = this.spent, amp = st === 'sweep' ? 0.05 : up ? 0.3 : 0.28, br = Math.sin(a.age * 1.7);
    for (const [S, x] of [['L', -1], ['R', 1]] as const) {
      const rest = st === 'sweep' ? 0.12 : up ? -0.35 + Math.sin(this.t * 7) * 0.05 : sp ? 0.16 : 0;
      to(j[`wing${S}`], k, 0, 0, x * (rest + Math.sin(w) * amp)); to(j[`mid${S}`], k, 0, 0, x * (rest * 0.6 + Math.sin(w - 0.8) * amp * 1.1)); to(j[`tip${S}`], k, 0, 0, x * (rest * 0.5 + Math.sin(w - 1.6) * amp * 1.4));
      to(j[`lobe${S}`], k, up ? 0.3 : 0.1, x * (0.12 + 0.1 * Math.sin(w * 0.7)));
    }
    to(j.head, k, sp ? -0.1 : up ? -0.2 : 0.04 * Math.sin(w), up ? Math.sin(this.t * 5) * 0.1 : 0);
    // the tiles on its back get up before they fly
    lift(j.roof as Joint, k, this.bristle * 2.2 + (this.bristle > 0.1 ? Math.sin(a.age * 60) * 0.35 * this.bristle : 0));
    j.roof.rotation.z = this.bristle * Math.sin(a.age * 47) * 0.02;
    j.body.scale.y = sp ? 1 + 0.05 * br : up ? 1 + 0.03 * Math.sin(this.t * 6) : 1;
    // the tail: trails, whips, or lies along the ground when it stands on it
    const over = st === 'tailUp' ? smooth(this.t / 0.6) : 0, hit = st === 'tail' ? 1 - smooth(this.t / 0.7) : 0, ring = st === 'bell';
    for (let i = 0; i < 4; i++) {
      const s = Math.sin(w * 0.8 - i * 0.7);
      const rx = up ? (i ? 0.02 : -1.25) : over ? 0.42 * over : hit ? -0.16 * hit - (i === 3 ? 0 : 0.02) : ring ? (i ? 0.3 : 0.1) + 0.05 * s : sp ? (i ? 0 : -0.06) : 0.05 * s;
      to(j[`tail${i}`], hit > 0.8 ? share(40, dt) : share(9, dt), rx, 0.09 * s * (sp ? 0.2 : 1) + (ring ? Math.sin(this.t * 6.6) * 0.16 : 0));
    }
    to(j.bell, share(10, dt), ring ? Math.sin(this.t * 6.6 - 1) * 0.6 : 0.1 * Math.sin(w));
  }

  /** Taken away (sealed, or the run is over). */
  leave(): void { this.clear(); this.state = 'gone'; for (const s of this.shade) if (s) s.on = false; this.shade = [null, null]; this.actor.dead = true; this.actor.gone = 1; }
  get body(): Actor { return this.actor; }
}
