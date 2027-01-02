// The Patchwork, put together out of what the four left behind. It doesn't want
// to be finished: then there would be nothing more to build. Four stages, each
// with the view and the rule of one rift:
//   1  on all fours under its roof. It marks a place and leaps; turn over while
//      it is in the air and it falls the other way, on to its back
//   2  seen from the side: its tail, a brush of ink (tail.ts). It can be hit
//      once it has a colour
//   3  from above: a clock shuts its chest. Run round it against the clock, back
//      to before the clock was put in
//   4  small: when it gasps, slip in, and take out the wheel that is its heart
//
// It moves by plan: this class says where it is, the Actor carries the body.

import * as THREE from 'three';
import { clamp01, damp, easeOut, reducedMotion, share, smooth, turnTo } from '../../engine/ease';
import type { Joint } from '../../engine/mobs/rig';
import { PX } from '../../engine/mobs/rig';
import { LIT, P, particles } from '../../engine/gfx/Particles';
import { m, type Msg } from '../../i18n';
import { RiftUI } from '../run/UI';
import { WARN_SECS, type RiftSfx } from '../audio';
import { SIGN, type Sign, type Signs } from '../city/signs';
import { Actor, type Kind } from '../run/Actors';
import type { RiftBoss } from '../run/Boss';
import type { Run } from '../run/Run';
import { patchworkModel, SCALE } from './patchworkModel';
import { G, LID, WIDE, X, Z } from './yard';

export const STAGE_HP = 220;
export type Move = 'sleep' | 'enter' | 'walk' | 'crouch' | 'rear' | 'leap' | 'thrown' | 'belly' | 'right' | 'land' | 'shed' | 'curl' | 'roll' | 'dizzy' | 'shift'
  | 'sit' | 'stand' | 'slam' | 'twelve' | 'slamDown' | 'swipeUp' | 'swipe' | 'hours' | 'bare' | 'close' | 'kneel' | 'palm' | 'palmDown' | 'gape' | 'inside' | 'cough' | 'fall' | 'gone';
const HELP: Record<string, () => Msg> = {
  leap: () => m('It lands in the ring. Turn over while it\'s in the air: {key}', { key: RiftUI.press(m('the arrows button')) }),
  quake: () => m('The whole floor\'s about to jump. Turn over onto the ceiling: {key}', { key: RiftUI.press(m('the arrows button')) }),
  tiles: () => m('Tiles land in the rings. Keep moving'), roll: () => m('Get off that strip before it rolls through'),
  tail: () => m('Step aside when the line\'s nearly full. Then ink the tail'), sweep: () => m('Jump over the tail'),
  wash: () => m('Nowhere to hide. Ink the tip before it comes down: {key}', { key: RiftUI.press(m('the brush')) }),
  slam: () => m('It aims ahead of you. Stop for a moment, then run on'), swipe: () => m('Jump over the pencil'),
  twelve: () => m('It\'s about to strike twelve. Hold {key} to turn its clock back', { key: RiftUI.press(m('the clock button')) }),
  palm: () => m('Get out of the ring before the hand comes down'),
};
interface Drop { s: Sign; at: number; dur: number; let: boolean }

/** hours: shut at twelve; here the clock hasn't been put in yet */
const BEFORE = 6.6;
/** seconds its belly, its chest and the way in stay open */
const BELLY = 4.8, BARE = 5.4, GAPE = 7.5;
const AIR = 1.05;
const Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), AZ = new THREE.Vector3(0, 0, 1), V = new THREE.Vector3();

export class Patchwork implements RiftBoss {
  readonly name = m('The Patchwork');
  readonly maxHp = STAGE_HP * 4;
  hp = this.maxHp;
  phase = 0;
  spent = false;
  omen = 0;
  /** (3) the button is held: its hours run back */
  back = false;
  side: 1 | -1 = 1;
  again = false;
  readonly size = 1.6;
  readonly pos = { x: X, y: G + 2, z: Z - 6 };
  state: Move = 'sleep';
  t = 0;
  /** the face it stands on, and which side its soft belly looks at while it lies there */
  face: 1 | -1 = 1;
  hour = 12;
  readonly log = { quakes: 0, twelves: 0, thrown: 0, opens: 0, glances: 0, turned: 0, gapes: 0, hurt: {} as Record<string, number> };
  readonly actor: Actor;
  /** told when a stage is over (the next one's number) */
  onShift: (n: number) => void = () => { /* */ };
  hearts: (n: number) => void = () => { /* */ };
  onSealed: () => void = () => { /* */ };
  sealed(): void { this.onSealed(); }
  x = X; z = Z - 6; y = G; yaw = Math.PI;
  private roll = 0; private rollTo = 0; private vy = 0;
  private h = 4.2;
  private quad = 1; private sit = 0;
  private from = { x: 0, y: 0, z: 0 }; private to = { x: 0, z: 0 }; private cross = false;
  private wait = 1; private n = 0; private struck = false; private listed = false; private brief = false;
  private mark: Sign | null = null; private drops: Drop[] = [];
  private walked = 0; private moved = 0; private clang = 0; private hand: 1 | -1 = 1;
  private angle = 0; swipeAt = NaN; private got = 0; private bang = 0;
  private dir = { x: 0, z: 1 };

  constructor(private run: Run, private signs: Signs) {
    const kind: Kind = { id: 'patchwork', hp: this.maxHp, box: { w: 4.4, h: this.h }, weight: 1, speed: 0, flies: true, model: patchworkModel, scale: SCALE, burst: 0xc0442f,
      think: () => { /* it goes by plan */ }, pose: (a, dt) => this.pose(a, dt), guard: (a, dmg) => this.guard(a, dmg) };
    this.actor = new Actor(kind, this.x, this.y, this.z, 1, this.yaw);
    this.actor.awake = true;
    run.scene.add(this.actor.group);
  }

  /** May it be hit (and aimed at) at all? */
  list(on: boolean): void {
    if (on === this.listed) return;
    this.listed = on;
    const l = this.run.actors.list, i = l.indexOf(this.actor);
    if (on && i < 0) l.push(this.actor); else if (!on && i >= 0) l.splice(i, 1);
  }

  /** Set it up at the beginning of stage `n`. */
  begin(n: number, brief: boolean): void {
    this.clear(); this.spent = false; this.brief = brief; this.noon = this.full = 0; this.again = brief;
    this.phase = 0; this.hp = this.maxHp - (n - 1) * STAGE_HP;
    this.x = X; this.z = Z - 5; this.y = G; this.yaw = Math.PI; this.face = 1; this.roll = this.rollTo = 0; this.quad = n === 3 ? 0 : 1; this.sit = 0;
    this.hour = 12; this.n = 0; this.wait = 1.2; this.actor.group.visible = true; this.actor.group.scale.setScalar(SCALE);
    this.stageNo = n;
    this.enter('sleep'); this.list(false); this.run.scene.add(this.actor.group); // (the list is emptied when you fall)
    this.angle = this.around();
  }
  private stageNo = 1;
  /** It gets up. */
  wake(): void { this.enter('enter'); this.list(true); }
  get entrance(): number { return this.brief ? 1.2 : 3; }

  enter(s: Move): void { this.state = s; this.t = 0; this.struck = false; }
  at(name: RiftSfx, pitch = 0, vol = 1, in_ = 0): void { this.run.sfx(name, { x: this.x, y: this.y + 2, z: this.z, pitch, vol, in: in_ }); }
  private pd(): number { const p = this.run.player.pos; return Math.hypot(p.x - this.x, p.z - this.z); }
  /** What comes, in `secs`, and what helps (`trick`: only this stage's own rule). */
  tell(by: string, secs: number, trick = false): void {
    // (two that nothing before has taught: said the first time, not only to whoever was caught)
    const said = this.run.blows.warn(by, { from: this.actor, secs, hint: HELP[by]?.(), trick });
    if (!said && this.fresh.delete(by)) this.run.ui.say(HELP[by](), secs + 1);
  }
  private fresh = new Set(['wash', 'swipe']);
  strike(dmg: number, x: number, z: number, push: number, by: string): boolean { const h = this.run.strike(dmg, x, z, push, 'Taken apart by the Patchwork', by); if (h) this.log.hurt[by] = (this.log.hurt[by] ?? 0) + dmg; return h; }
  private feet(): number { const p = this.run.player; return p.up > 0 ? p.pos.y : p.pos.y + p.box.h; }
  private level(up: number): number { return up > 0 ? G : LID; }

  // --- being hit -------------------------------------------------------------------------------------

  get open(): boolean { return this.state === 'belly' || this.state === 'bare'; }
  private guard(a: Actor, dmg: number): number {
    if (this.hp <= 0 || this.state === 'enter' || this.state === 'shift' || this.state === 'inside') return 0;
    if (!this.open) {
      this.log.glances++; this.clang = 1; this.at('block');
      const p = this.run.player.pos, l = this.pd() || 1;
      for (let i = 0, n = particles.amount(8); i < n; i++) particles.add({ kind: P.PIXEL, x: this.x + (p.x - this.x) / l * 2, y: a.my, z: this.z + (p.z - this.z) / l * 2, vx: (Math.random() - 0.5) * 7, vy: Math.random() * 4, vz: (Math.random() - 0.5) * 7, life: 0.3, size: 0.06, grow: 0.02, r: 0.86, g: 0.68, b: 0.34, grav: 9, lit: LIT.SELF, outT: 0.15 });
      return 0;
    }
    this.got++;
    this.hurt(dmg);
    return Math.min(dmg, a.hp - 1);
  }
  /** Something enormous struck it: that costs it something, never a stage. */
  jar(share: number): void {
    if (this.spent || this.phase < 1 || this.hp <= 0 || this.state === 'enter' || this.state === 'shift' || this.state === 'fall') return;
    const v = Math.min(share * STAGE_HP, this.hp - (this.maxHp - this.phase * STAGE_HP) - 2);
    this.chips(this.x, this.y + 2, this.z, 30, 6); this.at('roar', 4, 0.5);
    if (v < 1) return;
    this.actor.flash = 1; this.hp -= v;
    this.run.host.entities.onPlayerHit?.({ x: this.x, y: this.y + 4, z: this.z }, Math.round(v), true, false);
  }
  /** Something got through to it. */
  hurt(dmg: number): void {
    if (this.hp <= 0 || this.state === 'shift') return;
    this.hp = Math.max(this.phase >= 4 ? 0 : this.maxHp - this.phase * STAGE_HP, this.hp - dmg);
    this.chips(this.x, this.y + 2, this.z, 5);
    if (this.phase >= 4 ? this.hp <= 0 : this.hp <= this.maxHp - this.phase * STAGE_HP) this.phase >= 4 ? this.fall() : this.shift();
  }
  /** Blocks flying off it. */
  chips(x: number, y: number, z: number, n: number, v = 4): void {
    for (let i = 0, c = particles.amount(n); i < c; i++) {
      const u = Math.random() * 6.28, s = v * (0.5 + Math.random()), q = CHIP[(Math.random() * CHIP.length) | 0];
      particles.add({ kind: P.PIXEL, x: x + Math.cos(u), y, z: z + Math.sin(u), vx: Math.cos(u) * s, vy: 2 + Math.random() * v, vz: Math.sin(u) * s, life: 0.7 + Math.random() * 0.7, size: 0.26, grow: 0.12, r: q[0], g: q[1], b: q[2], grav: 15, drag: 0.6, lit: LIT.WORLD, outT: 0.2 });
    }
  }
  private dust(x: number, y: number, z: number, n: number, v: number, up = 1): void { if (n >= 16) this.run.level.manner.quake(x, y, z, up, v * 0.55); for (let i = 0, c = particles.amount(n); i < c; i++) { const u = i / c * 6.28; particles.add({ kind: P.PUFF, x: x + Math.cos(u) * 1.4, y: y + 0.25 * up, z: z + Math.sin(u) * 1.4, vx: Math.cos(u) * v, vy: 0.6 * up, vz: Math.sin(u) * v, life: 0.7, size: 0.4, grow: 1.1, r: 0.8, g: 0.74, b: 0.62, a: 0.5, drag: 3, inT: 0.01, outT: 0.5 }); } }

  private shift(): void {
    this.clear();
    this.phase++; this.stageNo = this.phase;
    this.from.x = this.x; this.from.y = this.y; this.from.z = this.z;
    this.enter('shift'); this.at('roar', -2); this.run.shake(0.8, 0.28); this.chips(this.x, this.y + 2, this.z, 40, 7);
    if (!reducedMotion()) this.run.combat.stop = 0.25;
    this.n = 0; this.hour = 12; this.list(false);
    this.hearts(10);
    this.onShift(this.phase);
  }
  private fall(): void {
    this.clear(); this.enter('fall'); this.list(false);
    if (!reducedMotion()) this.run.combat.stop = 0.5;
    this.run.shake(0.8, 0.3); this.at('fall');
  }
  clear(): void { this.run.blows.clear(); if (this.mark) this.mark.on = false; this.mark = null; for (const d of this.drops) d.s.on = false; this.drops.length = 0; this.swipeAt = NaN; }

  // --- moving about ------------------------------------------------------------------------------------------

  private step(x: number, z: number, v: number, dt: number): void {
    const dx = x - this.x, dz = z - this.z, l = Math.hypot(dx, dz) || 1, q = Math.min(l, v * dt);
    this.x += dx / l * q; this.z += dz / l * q; this.moved = q / Math.max(dt, 1e-3);
    this.within(WIDE - 2.4);
  }
  private within(r: number): boolean { const dx = this.x - X, dz = this.z - Z, l = Math.hypot(dx, dz); if (l <= r) return false; this.x = X + dx / l * r; this.z = Z + dz / l * r; return true; }
  private look(x: number, z: number, rate: number, dt: number): void { this.yaw += turnTo(this.yaw, Math.atan2(this.x - x, this.z - z)) * share(rate, dt); }
  /** the player's bearing from it, growing with the clock seen from above */
  private around(): number { const p = this.run.player.pos; return Math.atan2(p.x - this.x, -(p.z - this.z)); }
  /** where it rests on a face */
  private base(f: number): number { return f > 0 ? G : LID - this.h; }

  /** Roof tiles come down on marked places, one of them yours. */
  private rain(n: number, up: 1 | -1, first = 1.1): void {
    this.tell('tiles', first);
    const p = this.run.player.pos;
    this.at('warnTiles', 0, 1, Math.max(0, first - WARN_SECS.warnTiles));
    for (let i = 0; i < n; i++) {
      const u = i * 2.4 + this.t * 7 + this.x, r = i ? 3 + (i * 1.9) % 6 : 0;
      let x = p.x + Math.cos(u) * r, z = p.z + Math.sin(u) * r; const l = Math.hypot(x - X, z - Z); if (l > WIDE - 1) { x = X + (x - X) / l * (WIDE - 1); z = Z + (z - Z) / l * (WIDE - 1); }
      const s = this.signs.get(SIGN.DISC, x, this.level(up), z, up, 2.2);
      if (s) this.drops.push({ s, at: first + (i % 3) * 0.24, dur: first + (i % 3) * 0.24, let: false });
    }
  }
  private falling(dt: number): void {
    const p = this.run.player;
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const q = this.drops[i]; q.at -= dt; q.s.k = clamp01(1 - q.at / q.dur);
      if (!q.let && q.at < 0.5) { q.let = true; for (let j = 0; j < 4; j++) this.signs.drop(q.s.x + Math.cos(j * 1.7) * 1.1, q.s.y + 14 * q.s.up, q.s.z + Math.sin(j * 1.7) * 1.1, q.s.y, Math.max(0.1, q.at + j * 0.03), q.s.up); }
      if (q.at > 0) continue;
      q.s.on = false; this.drops.splice(i, 1);
      if (p.up === q.s.up && Math.abs(this.feet() - q.s.y) < 2 && Math.hypot(p.pos.x - q.s.x, p.pos.z - q.s.z) < 2.25) this.strike(3, q.s.x, q.s.z, 6, 'tiles');
      this.run.sfx('slam', { x: q.s.x, y: q.s.y, z: q.s.z, vol: 0.5, pitch: 4 }); this.dust(q.s.x, q.s.y, q.s.z, 8, 4, q.s.up); this.run.shake(0.1, 0.06);
    }
  }

  // --- each frame ----------------------------------------------------------------------------------------------

  update(dt: number): void {
    const run = this.run;
    if (dt > 0) {
      this.t += dt; this.moved = 0; this.clang = Math.max(0, this.clang - dt * 4); this.bang = Math.max(0, this.bang - dt * 3);
      switch (this.stageNo) { case 1: this.one(dt); break; case 2: this.two(dt); break; case 3: this.three(dt); break; default: this.four(dt); }
      if (this.state === 'enter') this.come(dt); else if (this.state === 'shift') this.change(dt);
      this.falling(dt);
      this.roll += turnTo(this.roll, this.rollTo) * share(9, dt);
      this.walked += this.moved * dt;
    }
    this.pos.x = this.x; this.pos.y = this.y + 2; this.pos.z = this.z;
    this.side = this.face;
    const a = this.actor;
    a.kind.box.h = this.h;
    a.pos.x = this.x; a.pos.y = this.y; a.pos.z = this.z; a.vel.x = a.vel.y = a.vel.z = 0; a.face = a.yaw = this.yaw; a.stun = 0; a.flash = Math.min(a.flash, 0.3);
    if (!this.listed) a.update(run, dt);
  }

  private come(dt: number): void {
    const T0 = this.entrance, p = this.run.player.pos;
    this.look(p.x, p.z, 2, dt);
    if (!this.struck && this.t > T0 * 0.45) { this.struck = true; this.at('roar', this.stageNo - 2); this.run.shake(0.7, 0.25); this.chips(this.x, this.y + 3, this.z, 16); }
    if (this.t >= T0) { this.phase = this.stageNo; this.ready(); }
  }
  /** On to the next stage: over to where it is wanted. */
  private change(dt: number): void {
    const n = this.stageNo, k = smooth((this.t - 0.4) / 1.3), x1 = n === 2 ? X + 15 : X, z1 = n === 2 ? Z - 5.5 : n === 4 ? Z - 2 : Z;
    this.x = this.from.x + (x1 - this.from.x) * k; this.z = this.from.z + (z1 - this.from.z) * k;
    this.y = this.from.y + (G - this.from.y) * k + Math.sin(k * Math.PI) * 2.5; this.face = 1; this.rollTo = 0; this.vy = 0;
    if (n === 2) this.look(X + 40, Z + 14, 4, dt); else this.look(X, Z + 30, 4, dt);
    if (k >= 1 && !this.struck) { this.struck = true; this.at('impact'); this.run.shake(0.5, 0.25); this.dust(this.x, G, this.z, 30, 8); }
    if (this.t > 2.4 && !this.run.view.moving) this.ready();
  }
  private ready(): void {
    const n = this.stageNo;
    this.angle = this.around(); this.wait = 0.7; this.got = 0; this.n = 0;
    this.list(n !== 2);
    this.enter(n === 1 ? 'walk' : n === 2 ? 'sit' : n === 3 ? 'stand' : 'kneel');
  }

  // --- 1: under its roof ----------------------------------------------------------------------------------------------

  private one(dt: number): void {
    const run = this.run, p = run.player, px = p.pos.x, pz = p.pos.z, quick = this.hp < this.maxHp - STAGE_HP / 2 ? 1.2 : 1;
    const rear = this.state === 'rear'; this.quad = damp(this.quad, rear ? 0.1 : 1, 6, dt); this.h = damp(this.h, rear ? 6.4 : 4.2, 8, dt);
    switch (this.state) {
      case 'walk':
        this.look(px, pz, 4, dt);
        this.y = damp(this.y, this.base(this.face), 10, dt); this.rollTo = this.face > 0 ? 0 : Math.PI;
        if (this.pd() > 4.5) this.step(px, pz, 2.5 * quick, dt);
        if ((this.wait -= dt * quick) <= 0 && !p.dead && run.flip.since > 0.6) {
          this.n++;
          if (p.up !== this.face || this.n % 2 === 0) this.crouch(); else if (this.n % 4 === 1 && (quick === 1 || this.n % 8 === 1)) { this.enter('shed'); this.rain(5, p.up); } else if (this.n % 4 === 1) { this.enter('rear'); this.tell('quake', 1.7, true); this.at('warnSweep', -7); } else { this.enter('curl'); this.tell('roll', 0.95); this.at('warnRoll', 0, 1, Math.max(0, 0.95 - WARN_SECS.warnRoll)); this.mark = this.signs.get(SIGN.STRIP, this.x, this.level(this.face), this.z, this.face, 2.3, 8); }
        }
        break;
      case 'crouch': { // down on its haunches, and a place fills up
        const W = 1.15, k = clamp01(this.t / W), s = this.mark;
        this.look(px, pz, 8, dt); this.actor.heat = Math.max(this.actor.heat, k * 0.4);
        if (s) { if (this.t < W * 0.6) { s.x = px; s.z = pz; s.up = p.up; s.y = this.level(p.up); } s.k = k; }
        if (k >= 1) {
          this.from.x = this.x; this.from.y = this.y; this.from.z = this.z;
          this.to.x = s?.x ?? px; this.to.z = s?.z ?? pz; this.cross = (s?.up ?? p.up) !== this.face;
          this.enter('leap'); this.at('dive', -4); this.dust(this.x, this.level(this.face), this.z, 16, 5, this.face); run.shake(0.2, 0.1);
        }
        break;
      }
      case 'leap': {
        const k = clamp01(this.t / AIR), f = this.cross ? -this.face : this.face;
        // turned over while it hangs there: it goes the other way, with its feet still where they were
        if (run.flip.since < this.t && this.t < AIR - 0.06) { this.thrown(p.up); break; }
        this.x = this.from.x + (this.to.x - this.from.x) * k; this.z = this.from.z + (this.to.z - this.from.z) * k; this.within(WIDE - 2.4);
        this.y = this.from.y + (this.base(f) - this.from.y) * k + Math.sin(k * Math.PI) * 6 * (this.cross ? 0 : this.face);
        if (this.cross) this.rollTo = f > 0 ? 0 : Math.PI;
        if (k >= 1) {
          this.face = f as 1 | -1; this.land(3.7, 4); this.enter('land');
        }
        break;
      }
      case 'thrown': {
        const f = this.face, to = this.base(f);
        this.vy += -34 * f * dt; this.y += this.vy * dt; this.roll += Math.sin(this.t * 9) * dt * 1.2;
        if ((this.y - to) * f <= 0) {
          this.y = to; this.vy = 0; this.log.thrown++; this.log.opens++; this.got = 0; this.enter('belly');
          this.at('impact'); this.at('fall', 4, 0.6); run.shake(0.5, 0.3); this.dust(this.x, this.level(f), this.z, 30, 8, f); this.chips(this.x, this.level(f) + f, this.z, 24, 6);
        }
        break;
      }
      case 'belly': // on its back, all fours in the air
        this.look(px, pz, 0.6, dt);
        if (this.t > BELLY) { if (this.got > 5) this.hearts(2); this.enter('right'); this.rollTo = this.face > 0 ? 0 : Math.PI; this.at('sweep', -5); }
        break;
      case 'right': if (this.t > 0.8) { this.wait = 0.8; this.enter('walk'); } break;
      case 'land': if (this.t > 1) { this.wait = 0.5; this.enter('walk'); } break;
      case 'shed': this.look(px, pz, 3, dt); if (this.t > 1.8) { this.wait = 0.4; this.enter('walk'); } break;
      case 'rear': { // up on its hind legs, and then all of it comes down: the floor jumps
        const W = 1.7, k = clamp01(this.t / W); this.look(px, pz, 3, dt); this.actor.heat = Math.max(this.actor.heat, k * 0.6);
        if (k >= 1) {
          this.enter('land'); this.at('impact', -5); run.shake(0.7, 0.4); this.dust(this.x, this.level(this.face), this.z, 40, 11, this.face); this.log.quakes++;
          for (let i = 0; i < 3; i++) this.dust(this.x, this.level(this.face), this.z, 16, 5 + i * 5, this.face);
          if (p.up === this.face && Math.abs(this.feet() - this.level(this.face)) < 3) this.strike(5, this.x, this.z, 6, 'quake');
        }
        break;
      }
      case 'curl': { // pulls itself in, and rolls along a strip
        const W = 0.95, k = clamp01(this.t / W), s = this.mark;
        if (this.t < W * 0.6) { this.look(px, pz, 9, dt); const l = this.pd() || 1; this.dir.x = (px - this.x) / l; this.dir.z = (pz - this.z) / l; }
        if (s) { s.x = this.x + this.dir.x * 9; s.z = this.z + this.dir.z * 9; s.rz = 9; s.yaw = Math.atan2(this.dir.x, this.dir.z); s.k = k; }
        if (k >= 1) { if (s) s.on = false; this.mark = null; this.enter('roll'); this.at('sweep', -7); }
        break;
      }
      case 'roll': {
        this.x += this.dir.x * 15 * dt; this.z += this.dir.z * 15 * dt; this.moved = 15;
        const bump = this.within(WIDE - 2.2);
        if (!this.struck && p.up === this.face && this.pd() < 2.9 && Math.abs(this.feet() - this.level(this.face)) < 3) { this.struck = true; this.strike(4, this.x - this.dir.x, this.z - this.dir.z, 11, 'roll'); }
        if (particles.room(0.6)) this.dust(this.x, this.level(this.face), this.z, 2, 2, this.face);
        if (bump || this.t > 1.2) { this.enter('dizzy'); if (bump) { run.shake(0.4, 0.2); this.at('slam', -4); this.chips(this.x, this.y + 2, this.z, 14); } }
        break;
      }
      case 'dizzy': if (this.t > 1.1) { this.wait = 0.2; this.enter('walk'); } break;
      default: break;
    }
  }
  private crouch(): void { const p = this.run.player; this.enter('crouch'); this.tell('leap', 1.15 + AIR); this.at('warnSweep', -2, 1, Math.max(0, 1.15 + AIR - 0.6 - WARN_SECS.warnSweep)); this.mark = this.signs.get(SIGN.DISC, p.pos.x, this.level(p.up), p.pos.z, p.up, 3.6); }
  private thrown(up: 1 | -1): void { if (this.mark) this.mark.on = false; this.mark = null; this.face = up; this.vy = 6 * -up; this.enter('thrown'); this.run.blows.off('leap'); this.at('flip', -6); }
  /** It comes down on its feet. */
  private land(r: number, dmg: number): void {
    if (this.mark) this.mark.on = false; this.mark = null;
    const p = this.run.player, f = this.face;
    this.at('impact'); this.run.shake(0.45, 0.28); this.dust(this.x, this.level(f), this.z, 28, 8, f);
    if (p.up === f && Math.abs(this.feet() - this.level(f)) < 1.8 && this.pd() < r) this.strike(dmg, this.x, this.z, 11, 'leap');
  }

  // --- 2: its back to you, and the tail at work (tail.ts) ------------------------------------------------------------------

  private two(dt: number): void { this.quad = damp(this.quad, 0.85, 5, dt); this.sit = damp(this.sit, 1, 4, dt); this.h = 4.2; if (this.state === 'sit') this.yaw += turnTo(this.yaw, -Math.PI / 2 - 0.6 + Math.sin(this.t * 0.7) * 0.08) * share(3, dt); }

  // --- 3: the clock in its chest -------------------------------------------------------------------------------------------------

  private three(dt: number): void {
    const run = this.run, p = run.player, px = p.pos.x, pz = p.pos.z, late = this.hp < this.maxHp - STAGE_HP * 2.5;
    const bare = this.state === 'bare';
    this.quad = damp(this.quad, bare ? 0.3 : 0.12, 5, dt); this.sit = damp(this.sit, bare ? 1 : 0, 6, dt); this.h = damp(this.h, bare ? 4 : 7, 6, dt);
    // your steps round it are its hours
    const a = this.around(), d = turnTo(this.angle, a); this.angle = a;
    if (this.state !== 'shift' && this.state !== 'enter' && !bare && this.state !== 'close') {
      const was = this.hour;
      this.hour = Math.max(BEFORE - 0.1, Math.min(12, this.hour + (Math.abs(d) < 0.5 && !p.dead ? d * (d < 0 ? 1.91 : 0.6) : 0) + (this.back ? -1.15 : late ? 0.42 : 0.3) * dt));
      if (this.hour < was) this.log.turned += was - this.hour;
      if (this.hour <= BEFORE) { this.clear(); this.log.opens++; this.got = 0; this.enter('bare'); this.at('turnBack'); this.run.blows.off('twelve'); this.noon = 0; this.at('gate', 5, 0.6); this.chips(this.x, G + 4, this.z, 26, 6); run.shake(0.4, 0.18); this.hearts(2); return; }
    }
    // left alone, it strikes twelve: that is heard everywhere
    if (!bare && this.state !== 'close' && this.state !== 'shift' && this.state !== 'enter') {
      if (this.noon > 0) {
        if (this.hour < 11.1) { this.noon = 0; run.blows.off('twelve'); run.sfx('turnBack', { pitch: 4, vol: 0.6 }); }
        else if ((this.noon -= dt) <= 0) { this.noon = 0; this.full = 0; this.log.twelves++; this.at('hour', -9); run.shake(0.6, 0.35); for (let i = 0; i < 4; i++) this.dust(this.x, G, this.z, 18, 4 + i * 5); this.strike(5, this.x, this.z, 7, 'twelve'); }
      } else if (this.hour > 11.9) { if ((this.full += dt) > (late ? 5 : 7) && this.state === 'stand') { this.noon = 2.6; this.tell('twelve', 2.6, true); this.at('hour', -5); this.at('hour', -5, 0.8, 0.8); this.at('hour', -5, 0.6, 1.6); } } else this.full = 0;
    }
    switch (this.state) {
      case 'stand': // turns after you, slowly; keeps to the middle
        this.look(px, pz, 3.2, dt); this.step(X, Z, 1.5, dt);
        if ((this.wait -= dt) <= 0 && !p.dead) {
          this.n++;
          if (this.n % 3 === 1) { this.hand = this.hand > 0 ? -1 : 1; this.enter('slam'); this.tell('slam', 1.15); this.mark = this.signs.get(SIGN.DISC, px, G, pz, 1, 2.9); this.at('warnSweep', -4, 1, Math.max(0, 1.15 - WARN_SECS.warnSweep)); }
          else if (this.n % 3 === 2) { this.enter('swipeUp'); this.tell('swipe', 1.3); this.at('warnWind', 0, 1, Math.max(0, 1 - WARN_SECS.warnWind)); }
          else { this.enter('hours'); this.rain(late ? 7 : 5, 1, 1.15); }
        }
        break;
      case 'slam': { // where you will be, if you go on running
        const W = 1.15, k = clamp01(this.t / W), s = this.mark;
        if (s) { if (this.t < W * 0.48) { const v = p.vel; let x = px + v.x * 0.45 - this.x, z = pz + v.z * 0.45 - this.z; const l = Math.hypot(x, z) || 1, r = Math.min(9.5, l); x *= r / l; z *= r / l; s.x = this.x + x; s.z = this.z + z; } s.k = k; this.look(s.x, s.z, 9, dt); if (Math.hypot(s.x - this.x, s.z - this.z) > 5.6 && Math.hypot(this.x - X, this.z - Z) < 3.5) this.step(s.x, s.z, 5, dt); }
        this.actor.heat = Math.max(this.actor.heat, k * 0.35);
        if (k >= 1) {
          const x = s?.x ?? px, z = s?.z ?? pz; if (s) s.on = false; this.mark = null; this.enter('slamDown');
          run.sfx('impact', { x, y: G, z }); run.shake(0.4, 0.24); this.dust(x, G, z, 24, 7);
          if (Math.hypot(px - x, pz - z) < 2.95 && p.pos.y < G + 1.6) this.strike(4, x, z, 9, 'slam');
        }
        break;
      }
      case 'slamDown': if (this.t > 0.7) { this.wait = 0.35; this.enter('stand'); } break;
      case 'swipeUp': { // an arm goes out behind you and comes round with the clock: jump it
        const k = clamp01(this.t / 1);
        if (k < 0.7) this.bang = this.angle - 1.5;
        this.yaw += turnTo(this.yaw, -this.bang) * share(6, dt); this.swipeAt = this.bang;
        if (k >= 1) { this.enter('swipe'); this.at('sweep', -6); }
        break;
      }
      case 'swipe': {
        const D = 1.9, k = this.t / D; this.swipeAt = this.bang0 + Math.min(1, k) * 6.6 * (k < 0.15 ? k / 0.15 : 1);
        this.yaw = -this.swipeAt;
        const r = this.pd(), e = turnTo(this.swipeAt, a) * r;
        if (!this.struck && r < 10.5 && e > -1.4 && e < 0.7 && p.pos.y - G < 0.75) { this.struck = true; this.strike(3, px - Math.cos(this.swipeAt) * 2, pz - Math.sin(this.swipeAt) * 2, 9, 'swipe'); }
        if (k >= 1) { this.swipeAt = NaN; this.wait = 0.4; this.enter('stand'); }
        break;
      }
      case 'hours': this.look(px, pz, 2, dt); if (this.t > 1.7) { this.wait = 0.3; this.enter('stand'); } break;
      case 'bare': this.look(px, pz, 1, dt); if (this.t > BARE) { this.enter('close'); this.at('turnOn', -3); this.at('gate', -3); } break;
      case 'close': this.hour = damp(this.hour, 12, 4, dt); if (this.t > 1) { this.hour = 12; this.wait = 0.4; this.enter('stand'); } break;
      default: break;
    }
    if (this.state !== 'swipe' && this.state !== 'swipeUp') this.bang = 0; else this.bang0 = this.state === 'swipeUp' ? this.bang : this.bang0;
  }
  private bang0 = 0;
  /** seconds it has stood at twelve, and until it strikes */
  private full = 0; noon = 0;

  // --- 4: out of breath -----------------------------------------------------------------------------------------------------------------

  /** where one can slip in while it gasps */
  get mouth(): { x: number; z: number } { this.gap.x = this.x - Math.sin(this.yaw) * 3; this.gap.z = this.z - Math.cos(this.yaw) * 3; return this.gap; }
  private gap = { x: 0, z: 0 };
  private four(dt: number): void {
    const run = this.run, p = run.player, px = p.pos.x, pz = p.pos.z;
    const gape = this.state === 'gape';
    this.quad = damp(this.quad, gape ? 0.62 : 0.8, 5, dt); this.sit = damp(this.sit, gape ? 1 : 0.3, 5, dt); this.h = 4.2;
    switch (this.state) {
      case 'kneel':
        this.look(px, pz, 2.6, dt); if (this.pd() > 7) this.step(px, pz, 1.6, dt);
        if ((this.wait -= dt) <= 0 && !p.dead) {
          if (this.n >= 4) { this.n = 0; this.log.gapes++; this.enter('gape'); this.at('retry', -6, 0.6); this.at('warnBreath', -4, 0.7); this.mark = this.signs.get(SIGN.SAFE, this.mouth.x, G, this.mouth.z, 1, 1.5); break; }
          this.n++; this.hand = this.hand > 0 ? -1 : 1; this.enter('palm'); this.tell('palm', 1.1); this.mark = this.signs.get(SIGN.DISC, px, G, pz, 1, 2.6); this.at('warnSweep', -1, 1, Math.max(0, 1.1 - WARN_SECS.warnSweep));
          if (this.n === 3) this.rain(4, 1, 1.3);
        }
        break;
      case 'palm': {
        const W = 1.1, k = clamp01(this.t / W), s = this.mark;
        if (s) { if (this.t < W * 0.42) { let x = px - this.x, z = pz - this.z; const l = Math.hypot(x, z) || 1, r = Math.min(8, l); x *= r / l; z *= r / l; s.x = this.x + x; s.z = this.z + z; } s.k = k; this.look(s.x, s.z, 6, dt); if (Math.hypot(s.x - this.x, s.z - this.z) > 5) this.step(s.x, s.z, 4, dt); }
        this.actor.heat = Math.max(this.actor.heat, k * 0.35);
        if (k >= 1) { const x = s?.x ?? px, z = s?.z ?? pz; if (s) s.on = false; this.mark = null; this.enter('palmDown'); run.sfx('impact', { x, y: G, z }); run.shake(0.4, 0.24); this.dust(x, G, z, 24, 7); if (Math.hypot(px - x, pz - z) < 2.6 && p.pos.y < G + 1.6) this.strike(4, x, z, 9, 'palm'); }
        break;
      }
      case 'palmDown': if (this.t > 0.6) { this.wait = 0.45; this.enter('kneel'); } break;
      case 'gape': { const s = this.mark, g = this.mouth; if (s) { s.x = g.x; s.z = g.z; s.k = clamp01(this.t / GAPE); } if (this.t > GAPE) { if (s) s.on = false; this.mark = null; this.wait = 0.8; this.enter('kneel'); } break; }
      case 'cough': this.look(px, pz, 1.5, dt); if (this.t > 1.8) { this.wait = 0.8; this.n = 1; this.enter('kneel'); } break;
      default: break;
    }
  }
  /** Somebody is in there. */
  entered(): void { if (this.mark) this.mark.on = false; this.mark = null; for (const d of this.drops) d.s.on = false; this.drops.length = 0; this.enter('inside'); this.list(false); }
  /** And out again. */
  left(): void { this.enter('cough'); this.list(true); this.at('roar', 3, 0.8); this.chips(this.mouth.x, G + 1, this.mouth.z, 24, 7); this.run.shake(0.5, 0.2); }

  // --- how it holds itself ---------------------------------------------------------------------------------------------------------------------

  private pose(a: Actor, dt: number): void {
    const j = a.joints, st = this.state, t = this.t, q = this.quad, k = share(10, dt), w = this.walked * 1.3, v = clamp01(this.moved / 2.5), s = Math.sin(w) * v, g = a.group;
    const to = (o: Joint, r: number, x: number, y = 0, z = 0): void => { o.rotation.x += (o.r0.x + x - o.rotation.x) * r; o.rotation.y += (o.r0.y + y - o.rotation.y) * r; o.rotation.z += (o.r0.z + z - o.rotation.z) * r; };
    const lift = (o: Joint, r: number, y: number, z = 0): void => { o.position.y += (o.p0.y + y * PX - o.position.y) * r; o.position.z += (o.p0.z + z * PX - o.position.z) * r; };
    // the whole of it: turned to where it looks, and rolled over about its middle
    Q1.setFromAxisAngle(UP, this.yaw); Q2.setFromAxisAngle(AZ, this.roll); g.quaternion.copy(Q1).multiply(Q2);
    const mid = 2.1; V.set(0, mid, 0).applyQuaternion(g.quaternion);
    const heave = st === 'crouch' ? -0.5 * easeOut(t / 0.4) : 0;
    g.position.set(this.x - V.x, this.y + mid - V.y + (heave * this.face), this.z - V.z);
    if (st === 'fall') { const e = clamp01(t / 0.7); g.scale.set(SCALE * (1 - e * 0.5), SCALE * Math.max(0.01, 1 - e), SCALE * (1 - e * 0.5)); if (e >= 1) g.visible = false; } else if (a.age > 0.4) g.scale.setScalar(SCALE);
    if (st === 'inside' || st === 'gone') g.visible = false; else if (st !== 'fall') g.visible = true;
    const flail = st === 'belly' || st === 'thrown', beat = Math.sin(a.age * 1.7) * 0.03, sleep = st === 'sleep' ? 1 : 0;
    const rate = st === 'slamDown' || st === 'palmDown' ? share(40, dt) : st === 'curl' || st === 'roll' ? share(16, dt) : k, curl = st === 'curl' || st === 'roll' ? 1 : 0;
    // hips and chest: from standing to all fours
    to(j.body, rate, -1.42 * q + (st === 'crouch' ? 0.18 : 0) + beat + this.sit * 0.25 * (1 - q));
    lift(j.body, k, q * 11 - this.sit * 9 - sleep * 7 - curl * 6 + Math.abs(Math.cos(w)) * v * 1.4, q * 9);
    to(j.chest, rate, curl * -0.7 + (st === 'slam' || st === 'palm' ? 0.22 : st === 'slamDown' || st === 'palmDown' ? -0.35 : beat * 1.5), st === 'slam' || st === 'palm' ? this.hand * 0.25 : 0, this.clang * Math.sin(a.age * 50) * 0.04);
    if (st === 'roll') j.root.rotation.x -= dt * 13; else j.root.rotation.x += (Math.round(j.root.rotation.x / 6.2832) * 6.2832 - j.root.rotation.x) * k;
    if (st === 'roll') { j.root.position.y = j.root.p0.y + 0.4; } else j.root.position.y += (j.root.p0.y - j.root.position.y) * k;
    // it hangs its head; looks up when it is about to do something
    to(j.head, k, 1.05 * q - 0.3 * (1 - q) - (st === 'crouch' || st === 'enter' ? -0.25 : 0) - sleep * 0.6 - curl * 0.8 + (st === 'bare' || st === 'gape' ? -0.5 : 0), Math.sin(a.age * 0.8) * 0.12, Math.sin(a.age * 1.1) * 0.05);
    to(j.shell, k, st === 'shed' ? Math.sin(t * 34) * 0.05 : this.clang * 0.06);
    // the clock, and what is behind it
    const ajar = st === 'bare' || st === 'gape' || st === 'cough' ? 1 : st === 'close' ? 1 - clamp01(t * 2) : 0;
    to(j.dial, share(ajar ? 12 : 8, dt), ajar * 2.3);
    j.hh.rotation.z = -this.hour / 12 * 6.283; j.mh.rotation.z = -this.hour * 6.283;
    j.heart.rotation.z += dt * (1.2 + ajar * 4 + this.phase * 0.4); j.key.rotation.x += dt * (ajar ? 0.4 : 1 + this.phase);
    const pulse = 1 + ajar * 0.12 * Math.sin(a.age * 10); j.heart.scale.setScalar(pulse);
    for (const [S, sd] of [['L', -1], ['R', 1]] as const) {
      const arm = j[`arm${S}`], fore = j[`fore${S}`], leg = j[`leg${S}`], mine = this.hand === sd, step = s * sd;
      let x = 1.42 * q - step * 0.45, z = sd * (0.75 * q + 0.14), f = -0.05 - 0.5 * (1 - q) * 0.4, fz = -sd * 0.72 * q, y = 0;
      if (flail) { x = 0.3 + Math.sin(a.age * 9 + sd) * 0.5; z = sd * (1.1 + Math.cos(a.age * 8 + sd) * 0.3); f = 0.5; fz = 0; }
      if (curl) { x = 0.5; z = sd * 0.15; f = 1.7; fz = 0; }
      if (st === 'crouch') x -= 0.3;
      if (st === 'leap') { x = q * 0.5 + 1.2; z = sd * 0.7; f = 0; fz = 0; }
      if ((st === 'slam' || st === 'palm') && mine) { const e = easeOut(t / 0.5); x = 2.9 * e + q * 0.6; z = sd * 0.15; f = 0.35 * e; fz = 0; }
      if ((st === 'slamDown' || st === 'palmDown') && mine) { x = 0.95 + q * 0.9; z = -sd * 0.1; f = 0.05; fz = 0; }
      if (st === 'swipeUp' || st === 'swipe') { if (sd > 0) { x = 1.05; z = 0; y = 0; f = 0.1; fz = 0; } else { x = -0.4; } }
      if (st === 'bare') { x = 0.15; z = sd * 0.75; f = 0.4; fz = 0; }
      if (st === 'gape') { x = 1.3 * q; z = sd * 0.95; f = 0.2; fz = -sd * 0.5; }
      to(arm, rate, x, y, z); to(fore, rate, f, 0, fz);
      to(leg, k, step * 0.5 + (flail ? Math.sin(a.age * 10 + sd * 2) * 0.6 : 0) + this.sit * 0.9 + (st === 'crouch' ? 0.35 : 0) + curl * 1.2, 0, sd * this.sit * 0.2);
      lift(leg, k, -this.sit * 5, q * 6 - this.sit * 5);
    }
  }
  dispose(): void { this.clear(); this.list(false); this.run.scene.remove(this.actor.group); this.actor.dispose(); }
}
const CHIP: [number, number, number][] = [[0.55, 0.07, 0.03], [0.05, 0.2, 0.46], [0.75, 0.42, 0.05], [0.1, 0.33, 0.09], [0.75, 0.66, 0.5], [0.24, 0.09, 0.26]];
