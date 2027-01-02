// The cat on the last night. Two lights in the dark: what they touch, it sees.
// What is small makes no noise; whoever grows can be heard all over the room,
// and it comes and jumps on that very spot. It weighs as much as a cupboard, so
// whatever stands there gives way. (What gives way is the level's: things.ts.)

import * as THREE from 'three';
import { clamp01, damp } from '../../../engine/ease';
import { P, particles } from '../../../engine/gfx/Particles';
import { m } from '../../../i18n';
import type { Sign } from '../../city/signs';
import type { Run } from '../../run/Run';
import type { Band } from '../band';
import { CatBody } from '../cat';
import { ring } from '../foes';
import { FLOOR as F } from '../room';
import type { GiantScene } from '../scene';
import { U } from '../set';
import type { Size } from '../size';
import { Beam, Ground, RAYS } from './ground';
import { ROUNDS } from './plan';

type State = 'round' | 'hear' | 'notice' | 'go' | 'crouch' | 'spring' | 'after' | 'paw' | 'dazed' | 'over' | 'boxed' | 'asleep';
export interface Lair {
  /** a noise here: is it meant for something? where to come down then */
  bait(x: number, z: number): { x: number; z: number; /** seconds from the noise to the jump */ grace?: number } | null;
  /** it has come down here */
  landed(x: number, z: number): void;
  /** is this inside its own box? */
  within(x: number, z: number): boolean;
}
/** how near it must be to jump, and seconds of gathering itself and of the jump */
const LEAP = 10.5, GATHER = 0.8, FLY = 0.5;
/** from the noise to the jump at the least, however near it was: time to be gone */
const GRACE = 2.1;
/** whoever is this near where it comes down is under it */
export const PAWS = 2.3;
/** (under the edge of a book is under it) */
const EDGE = [[0, 0], [0.6, 0], [-0.6, 0], [0, 0.6], [0, -0.6]];
const CALM = new THREE.Color(2.6, 1.9, 0.8), KEEN = new THREE.Color(3.4, 1.35, 0.45), AT = { x: 0, z: 0 };

export class Prowl {
  readonly body: CatBody;
  readonly ground: Ground;
  readonly beam: Beam;
  state: State = 'round';
  t = 0;
  part = 0;
  /** for the hints and the tests */
  readonly log = { heard: 0, seen: 0, leaps: 0, hits: 0, tripped: 0, boxed: 0 };
  /** seconds it sees nothing yet (just come, just lost you) */
  blind = 0;
  /** its eyes shut: it goes by ear alone */
  shut = false;
  /** how long it stays in its box, how long it gathers itself */
  stay = 4; gather = GATHER;
  private left = 0;
  private way = 0;
  private spot = { x: 0, z: 0 };
  private chasing = false;
  private from = { x: 0, y: 0, z: 0 };
  private to = { x: 0, z: 0 };
  private dur = FLY; private high = 5; private harm = true;
  private plan = 0;
  private grace = GRACE;
  private since = 9; private wait = GATHER;
  private late: { x: number; z: number } | null = null;
  private sign: Sign | null = null;
  private glow = new THREE.Color();
  private tex: THREE.DataTexture;
  private head = { x: 0, y: 0, z: 0 };

  constructor(private run: Run, place: GiantScene, private size: Size, private band: Band, private lair: Lair) {
    this.body = new CatBody(run, place);
    this.body.group.traverse((o) => { const q = (o as THREE.Mesh).material as THREE.MeshLambertMaterial | undefined; if (q?.color) q.color.setScalar(0.5); }); // (no lamp but its own)
    this.ground = new Ground(run.world); this.beam = new Beam(this.ground);
    this.body.onStep = () => { const v = this.state === 'go' ? 0.24 : 0.13; run.sfx('slam', { x: this.body.pos.x, y: F, z: this.body.pos.z, pitch: -9, vol: v }); };
    this.tex = new THREE.DataTexture(this.beam.far, RAYS, 3, THREE.RedFormat, THREE.FloatType);
    this.tex.minFilter = this.tex.magFilter = THREE.NearestFilter; this.tex.needsUpdate = true;
    U.uEyeFar.value = this.tex;
  }

  /** On its rounds in this part, from the far side of it. */
  begin(part: number): void {
    const r = ROUNDS[part];
    this.part = part; this.body.show(true);
    this.body.put(r.from[0], F, r.from[1], r.from[2]);
    this.ground.survey(); this.way = 0; this.late = null; this.blind = 3; this.shut = false; this.stay = 4; this.gather = GATHER;
    this.enter('round');
  }
  /** You have gone on: it comes after you, over the cartons. */
  follow(part: number): void {
    if (part === this.part || this.state === 'asleep') return;
    this.part = part; this.way = 0; this.late = null; this.blind = 2.5;
    const r = ROUNDS[part].from;
    this.jump(r[0], r[1], 0.95, 13, false, 'over');
    this.run.sfx('roar', { x: this.body.pos.x, y: F + 6, z: this.body.pos.z, pitch: 5, vol: 0.35 });
  }
  private enter(s: State): void {
    this.state = s; this.t = 0; this.plan = 0;
    const w = this.body.want;
    w.crouch = 0; w.reach = 0; w.shake = 0; w.jaw = 0; w.paw = 0; w.rear = 0; w.lie = 0; w.lookX = -0.3; w.lookY = 0; w.key = s === 'asleep' ? 0.1 : s === 'go' ? 6 : 1.5;
    w.ears = s === 'go' || s === 'crouch' ? 0.8 : 0; w.lids = s === 'round' ? 0.2 : s === 'after' || s === 'asleep' ? 0.9 : 0.02; w.tail = s === 'go' ? 0.1 : 0.5;
    if (s !== 'crouch' && s !== 'spring' && this.sign) { this.sign.on = false; this.sign = null; }
  }
  get busy(): boolean { return this.state === 'hear' || this.state === 'notice' || this.state === 'go' || this.state === 'crouch' || this.state === 'spring'; }
  get inBox(): boolean { return this.lair.within(this.body.pos.x, this.body.pos.z) && this.state !== 'over'; }

  // --- what it hears and sees ---------------------------------------------------------------------------------

  /** A noise. A loud one it jumps on; a soft one makes it look. */
  hear(x: number, z: number, loud: boolean): void {
    const s = this.state;
    if (s === 'asleep' || s === 'dazed') return;
    if (!loud) { if (s === 'round' && this.t > 0.6) { this.log.heard++; this.spot.x = x; this.spot.z = z; this.enter('notice'); } return; }
    const b = this.lair.bait(x, z), q = b ?? { x, z };
    if (s === 'spring' || s === 'over' || s === 'boxed' || s === 'crouch') { this.late = q; return; }
    this.log.heard++; this.late = null; this.chasing = false; this.since = 0; this.grace = b?.grace ?? GRACE;
    this.spot.x = q.x; this.spot.z = q.z;
    if (s !== 'go') { this.enter('hear'); this.run.sfx('warnPurr', { x: this.body.pos.x, y: F + 6, z: this.body.pos.z, vol: 0.8 }); }
  }
  /** Small, and under something: no paw gets there. */
  hidden(): boolean {
    const p = this.run.player, w = this.run.world;
    if (!this.size.small) return false;
    for (const [a, b] of EDGE) for (let y = 1; y < 4; y++) if (w.isSolidAt(Math.floor(p.pos.x + a), Math.floor(p.pos.y) + y, Math.floor(p.pos.z + b))) return true;
    return false;
  }
  /** On its way to this spot, or about to jump on it. */
  coming(x: number, z: number): boolean { return ['hear', 'go', 'crouch', 'spring'].includes(this.state) && Math.hypot(this.spot.x - x, this.spot.z - z) < 2; }
  /** Somebody is telling you something: for as long as that it takes no notice of you. */
  hush(): void { this.blind = Math.max(this.blind, 1.5); this.quiet = 0.5; }
  private quiet = 0;
  /** Is the light of its eyes on you? */
  get lit(): boolean { const p = this.run.player; return !p.dead && !p.untouchable && this.beam.on(p.pos.x, p.pos.y, p.pos.z, p.box.h); }
  private sees(): boolean { return this.blind <= 0 && !this.shut && this.lit; }

  /** You grew between its legs: it sits down for a while. */
  tripped(r = 3.2): boolean {
    const p = this.run.player.pos, c = this.body.pos;
    if (this.state === 'asleep' || this.state === 'over' || this.state === 'spring' || Math.hypot(p.x - c.x, p.z - c.z) > r || Math.abs(p.y - F) > 4) return false;
    this.log.tripped++;
    const v = this.body.spot('head', 0, 14, 0);
    this.run.sfx('roar', { x: v.x, y: v.y, z: v.z, pitch: 6, vol: 0.5 }); this.run.level.manner.quake(c.x, F, c.z, 1, 4); ring(c.x, F, c.z, 4); this.run.shake(0.3, 0.16);
    this.enter('dazed');
    return true;
  }

  // --- going and jumping ------------------------------------------------------------------------------------------

  private walk(x: number, z: number, v: number, dt: number): boolean {
    const c = this.body.pos, g = this.ground;
    if ((this.plan -= dt) <= 0) { this.plan = 0.35; if (!g.aim(x, z, c.x, c.z)) return true; }
    if (Math.hypot(g.goal.x - c.x, g.goal.z - c.z) < 0.9) return true;
    const s = g.step(c.x, c.z, AT), l = Math.hypot(s.x - c.x, s.z - c.z);
    if (l < 0.05) return true;
    const off = this.body.turn(this.body.toward(s.x, s.z), v > 5 ? 6 : 2.8, dt), k = Math.min(l, Math.max(0.15, Math.cos(off)) * v * dt);
    const nx = c.x + (s.x - c.x) / l * k, nz = c.z + (s.z - c.z) / l * k, was = g.free(c.x, c.z);
    if (!was || g.free(nx, nz)) { c.x = nx; c.z = nz; } else if (g.free(nx, c.z)) c.x = nx; else if (g.free(c.x, nz)) c.z = nz; else { c.x += (Math.floor(c.x) + 0.5 - c.x) * dt * 4; c.z += (Math.floor(c.z) + 0.5 - c.z) * dt * 4; }
    return false;
  }
  private jump(x: number, z: number, secs: number, high: number, harm: boolean, s: State = 'spring'): void {
    const c = this.body.pos;
    this.from.x = c.x; this.from.y = c.y; this.from.z = c.z; this.to.x = x; this.to.z = z; this.dur = secs; this.high = high; this.harm = harm;
    this.enter(s); this.body.want.reach = 1; this.body.want.ears = 0.8;
    this.run.sfx('swish', { x: c.x, y: F + 4, z: c.z, pitch: -5, vol: 0.8 });
  }
  /** Out of its box, to whichever side is widest. */
  private out(): void {
    const c = this.body.pos, p = this.run.player.pos;
    let best = [47, 36], v = -1e9;
    for (const q of ROUNDS[3].way) { const d = Math.hypot(q[0] - c.x, q[1] - c.z), e = Math.hypot(q[0] - p.x, q[1] - p.z) + Math.random() * 6; if (d < 24 && e > v) { v = e; best = q; } }
    this.jump(best[0], best[1], 0.7, 9, false, 'over'); this.blind = 1.2;
    this.run.sfx('roar', { x: c.x, y: F + 6, z: c.z, pitch: 7, vol: 0.4 });
  }
  /** In the box for good. */
  sleep(): void { this.enter('asleep'); this.late = null; this.body.want.lie = 1; }

  private land(): void {
    const run = this.run, c = this.body.pos, p = run.player;
    run.sfx('slam', { x: c.x, y: F, z: c.z, pitch: -4, vol: 1 }); run.shake(0.3, Math.hypot(p.pos.x - c.x, p.pos.z - c.z) < 14 ? 0.18 : 0.07);
    run.level.manner.quake(c.x, F, c.z, 1, 4.5); ring(c.x, F, c.z, 4.5);
    this.lair.landed(c.x, c.z);
    if (!this.harm) return;
    this.log.leaps++;
    if (!p.dead && !p.untouchable && this.quiet <= 0 && !this.hidden() && p.pos.y < F + 3 && Math.hypot(p.pos.x - c.x, p.pos.z - c.z) < PAWS + p.box.w / 2 && run.strike(5, c.x, c.z, 9, undefined, 'pounce')) { this.log.hits++; this.blind = 2.5; }
  }

  // --- each frame ------------------------------------------------------------------------------------------------------

  update(dt: number): void {
    const run = this.run, b = this.body, c = b.pos, p = run.player, w = b.want;
    if (dt > 0) {
      this.t += dt; this.since += dt; this.quiet = Math.max(0, this.quiet - dt); this.blind = Math.max(0, this.blind - dt);
      this.head.x = c.x; this.head.y = F + 7; this.head.z = c.z;
      this.think(dt);
    }
    b.update(dt);
    // the light
    const q = this.beam, dark = this.shut || this.state === 'asleep' ? 0 : this.state === 'after' || this.state === 'dazed' || this.state === 'spring' || this.state === 'over' ? 0.12 : 1, keen = this.busy;
    q.yaw = b.yaw + b.now.lookY * 1.05; q.x = c.x - Math.sin(b.yaw) * 3.4 - Math.sin(q.yaw) * 1.6; q.z = c.z - Math.cos(b.yaw) * 3.4 - Math.cos(q.yaw) * 1.6;
    q.lit = damp(q.lit, dark, 9, dt); q.wide = damp(q.wide, keen ? 0.3 : 0.44, 5, dt); q.reach = 30;
    q.cast(); this.tex.needsUpdate = true;
    this.glow.lerp(keen ? KEEN : CALM, 1 - Math.exp(-7 * dt));
    U.uEye.value.set(q.x, q.z, q.yaw, q.wide); U.uEyeReach.value = q.reach; U.uEyeCol.value.copy(this.glow).multiplyScalar(q.lit < 0.02 ? 0 : q.lit);
    w.lids = this.shut ? 1 : w.lids;
    void p;
  }

  private think(dt: number): void {
    const run = this.run, b = this.body, c = b.pos, p = run.player, w = b.want, seen = this.sees(), d = Math.hypot(this.spot.x - c.x, this.spot.z - c.z);
    switch (this.state) {
      case 'round': {
        if (this.late) { const l = this.late; this.late = null; this.log.heard++; this.spot.x = l.x; this.spot.z = l.z; this.chasing = false; this.since = 0.6; this.enter('hear'); break; }
        const l = ROUNDS[this.part].way, q = l[this.way % l.length];
        if (this.walk(q[0], q[1], this.shut ? 4.6 : 3.3, dt)) { this.way++; this.plan = 0; }
        w.lookY = Math.sin(this.t * 0.9) * 0.62; w.lookX = -0.35;
        if (seen) { this.log.seen++; this.chasing = true; this.spot.x = p.pos.x; this.spot.z = p.pos.z; this.enter('notice'); run.sfx('warnPurr', { x: c.x, y: F + 6, z: c.z, vol: 0.9 }); }
        break;
      }
      case 'notice': // a glance: something was there
        b.watch(this.spot.x, F, this.spot.z); b.turn(b.toward(this.spot.x, this.spot.z), 3.4, dt); w.ears = 0; w.tail = 1;
        if (seen) { this.chasing = true; this.spot.x = p.pos.x; this.spot.z = p.pos.z; }
        if (this.t > 0.55) this.enter(this.chasing ? 'go' : seen ? 'go' : this.t > 1.6 ? 'round' : 'notice'), this.state === 'notice' && (this.t = 0.56);
        break;
      case 'hear': // it has heard that: head up, round with it
        b.watch(this.spot.x, F, this.spot.z); b.turn(b.toward(this.spot.x, this.spot.z), 5, dt); w.tail = 1; w.crouch = 0.2;
        if (this.t > 0.6) this.enter('go');
        break;
      case 'go': { // (what thumped has all its attention: it doesn't look at you on the way)
        b.watch(this.spot.x, F, this.spot.z);
        if (seen && this.chasing) { this.spot.x = p.pos.x; this.spot.z = p.pos.z; const q = this.lair.within(this.spot.x, this.spot.z) ? this.lair.bait(this.spot.x, this.spot.z) : null; if (q) { this.spot.x = q.x; this.spot.z = q.z; } }
        const there = this.walk(this.spot.x, this.spot.z, 8.5, dt), near = d < LEAP && (this.ground.straight(c.x, c.z, this.spot.x, this.spot.z) || this.lair.within(this.spot.x, this.spot.z));
        if (near || (there && d < 13)) {
          this.enter('crouch'); this.wait = this.chasing ? this.gather : Math.max(this.gather, this.grace - this.since); run.blows.warn('pounce', { from: this.head, secs: this.wait + FLY, hint: this.size.small ? m('Run! The cat\'s about to land on you') : m('It can hear you when you\'re big. Shrink and run') });
          run.sfx('warnPurr', { x: c.x, y: F + 3, z: c.z });
          this.sign = this.band.disc(this.spot.x, F, this.spot.z, PAWS);
        } else if (there || this.t > 9) this.enter('paw');
        break;
      }
      case 'crouch':
        if (seen && this.chasing && this.t < this.wait * 0.45) { this.spot.x = p.pos.x; this.spot.z = p.pos.z; }
        b.watch(this.spot.x, F, this.spot.z); b.turn(b.toward(this.spot.x, this.spot.z), 7, dt); w.crouch = 1; w.shake = 1; w.ears = 1; w.tail = 0.1; w.reach = -0.7; w.key = 7;
        if (this.sign) { this.sign.x = this.spot.x; this.sign.z = this.spot.z; this.sign.k = clamp01(this.t / (this.wait + FLY)); }
        if (this.t > this.wait) { const s = this.sign; this.sign = null; this.jump(this.spot.x, this.spot.z, FLY, 5, true); this.sign = s; }
        break;
      case 'spring': case 'over': {
        const k = clamp01(this.t / this.dur);
        c.x = this.from.x + (this.to.x - this.from.x) * k; c.z = this.from.z + (this.to.z - this.from.z) * k; c.y = F + (this.from.y - F) * (1 - k) + Math.sin(k * Math.PI) * this.high;
        b.turn(b.toward(this.to.x + (this.to.x - this.from.x), this.to.z + (this.to.z - this.from.z)), 8, dt);
        w.reach = k < 0.75 ? 1 : 0; w.crouch = k > 0.75 ? 0.8 : 0;
        if (this.sign) this.sign.k = clamp01((this.wait + this.t) / (this.wait + FLY));
        if (k < 1) break;
        c.y = F; const over = this.state === 'over';
        if (over) { run.sfx('slam', { x: c.x, y: F, z: c.z, pitch: -6, vol: 0.6 }); run.shake(0.2, 0.08); this.enter('round'); break; }
        this.enter('after'); this.land();
        if (this.inBox && this.left <= 0) { this.log.boxed++; this.left = this.stay; this.late = null; this.enter('boxed'); }
        break;
      }
      case 'after': // both feet on it, nose down: it sees nothing for a breath
        w.crouch = 0.7; w.lookX = -0.9; w.lookY = Math.sin(this.t * 9) * 0.25; w.paw = 0.3 + 0.3 * Math.sin(this.t * 12);
        if (this.left > 0) { this.enter('boxed'); break; }
        if (this.t > 1.35) { this.blind = Math.max(this.blind, 1.3); this.enter('round'); }
        break;
      case 'paw': // it can't get there: it feels about
        b.watch(this.spot.x, F, this.spot.z); b.turn(b.toward(this.spot.x, this.spot.z), 3, dt); w.crouch = 0.9; w.paw = 0.6 + 0.4 * Math.sin(this.t * 7);
        if (Math.floor(this.t * 1.1) !== Math.floor((this.t - dt) * 1.1)) run.sfx('swish', { x: c.x, y: F, z: c.z, pitch: -4, vol: 0.6 });
        if (seen && !this.hidden() && this.t > 0.5) { this.chasing = true; this.enter('go'); } else if (this.t > 2.6) { this.blind = 2; this.way++; this.enter('round'); }
        break;
      case 'dazed': w.crouch = 0.8; w.lids = 0.6; w.ears = 1; w.lookY = Math.sin(this.t * 6) * 0.4; if (this.t > 4.5) { this.blind = 1; this.enter('round'); } break;
      case 'boxed': { // in there it looks what it has caught, and turns round
        this.left -= dt;
        w.crouch = 0.35; w.lookX = -0.5; b.turn(b.yaw + 1.5, 1.7, dt);
        const q = this.lair.within(p.pos.x, p.pos.z) && !p.dead && this.t > 1.1 && !p.untouchable;
        if (this.left <= 0) { this.left = 0; this.out(); } else if (q) { this.wait = GATHER; this.spot.x = p.pos.x; this.spot.z = p.pos.z; const g = this.lair.bait(p.pos.x, p.pos.z); if (g) { this.spot.x = g.x; this.spot.z = g.z; } this.enter('crouch'); }
        break;
      }
      case 'asleep': w.lie = 1; w.lids = 1; w.lookY = 0.5; if (Math.random() < dt * 0.5) particles.add({ kind: P.PUFF, x: c.x - Math.sin(b.yaw) * 5, y: F + 4, z: c.z - Math.cos(b.yaw) * 5, vx: 0, vy: 0.5, vz: 0, life: 1.6, size: 0.3, grow: 0.5, r: 0.9, g: 0.88, b: 0.95, a: 0.25, inT: 0.3, outT: 0.8 }); break;
    }
  }
  dispose(): void { this.body.dispose(); this.tex.dispose(); U.uEyeFar.value = null; U.uEyeCol.value.setRGB(0, 0, 0); }
}
