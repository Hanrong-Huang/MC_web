// The same in the tide lands, at low tide. Shellcrabs come to graze the
// glowmoss; an ash fox sits down a few steps away and waits. Sooner or later a
// crab has had enough, leaps at it, and lands on its back. Half a minute before
// the lava climbs all of that is off, and everybody goes uphill together.

import type { Entity } from '../../EntityManager';
import type { TideFolk } from '../../nether/folk';
import type { Joints } from '../rig';
import type { FoodWeb } from './Web';
import { B, isSolid } from '../../Blocks';
import { particles } from '../../gfx/Particles';
import { N } from '../../nether/ids';
import { FEWEST, HUNTS } from './Web';

const { sin, cos, abs, max, floor, random, hypot, atan2, PI } = Math;
/** the fox keeps this far off while it waits */
const SEAT = 4.6;

type Phase = '' | 'come' | 'watch' | 'dodge' | 'dart' | 'drag' | 'eat';
class Wait { fox: Entity | null = null; crab: Entity | null = null; phase: Phase = ''; t = 0; rounds = 0; dx = 0; dz = 0; steer = 0; stuck = 0; lucky = false }

export class Shore {
  readonly waits: Wait[] = [];
  private seekT = 2;
  private next = 8;
  private calm = false;
  constructor(private web: FoodWeb) { for (let i = 0; i < HUNTS; i++) this.waits.push(new Wait()); }

  leads(e: Entity): boolean { for (const w of this.waits) if (w.fox === e) return true; return false; }

  /** Low water, and long enough of it left. */
  private open(least: number): boolean { const t = this.web.h.world.tide; return !!t && t.phase === 'low' && t.warning <= 0 && t.left > 30 + least; }

  step(dt: number): void {
    const h = this.web.h, t = h.world.tide!;
    const now = t.phase === 'rising' || t.warning > 0;
    if (now && !this.calm) { // the truce
      for (const w of this.waits) if (w.fox) this.end(w);
      for (const e of h.mobList) if (e.kind === 'shellcrab' || e.kind === 'ash_fox' || e.kind === 'hornstove') { if (e.mx.bent) continue; e.mx.retarget = random() * 1.5; if (e.mx.act === 'graze') e.mx.act = ''; }
      if (h.mobList.length) this.web.onScene?.('truce', h.mobList[0]);
    }
    this.calm = now;
    if ((this.seekT -= dt) > 0) return;
    this.seekT = 1;
    if (this.web.now < this.next || !this.open(25) || !h.player || h.player.dead) return;
    let slot: Wait | null = null;
    for (const w of this.waits) if (!w.fox) { slot = w; break; }
    if (!slot || this.web.count('shellcrab') < FEWEST) return;
    for (const f of h.mobList) {
      if (f.kind !== 'ash_fox' || f.mx.act !== '' || !this.web.wild(f) || f.mx.fed > this.web.now || this.leads(f)) continue;
      const you = this.web.toYou(f);
      if ((you < 11 && f.mx.cool <= 0) || you > 46 || !this.web.turn(f)) continue; // (it has its eye on your pockets)
      let best: Entity | null = null, bd = 34;
      for (const c of h.mobList) {
        if (c.kind !== 'shellcrab' || !this.quietCrab(c) || this.taken(c)) continue;
        const d = hypot(c.pos.x - f.pos.x, c.pos.z - f.pos.z) + abs(c.pos.y - f.pos.y) * 3; // (rather one on its own level)
        if (d < bd && abs(c.pos.y - f.pos.y) < 8 && this.web.fair(c)) { bd = d; best = c; }
      }
      if (!best) continue;
      slot.fox = f; slot.crab = best; slot.phase = 'come'; slot.t = 24; slot.rounds = 0; slot.steer = 0; slot.lucky = false; slot.stuck = 0;
      this.next = this.web.now + 30;
      return;
    }
  }
  private taken(c: Entity): boolean { for (const w of this.waits) if (w.crab === c) return true; return false; }
  /** Not busy with you. */
  private quietCrab(c: Entity): boolean {
    const p = this.web.h.player!;
    return !c.held && (c.mx.act === '' || c.mx.act === 'graze') && !(p.mode === 'survival' && this.web.toYou(c) < 12);
  }

  // --- the crab ------------------------------------------------------------------------------

  /** A crab with nobody to fight: to the moss, and eat. True when it was moved. */
  crab(e: Entity, dt: number, J: Joints, folk: TideFolk): boolean {
    const x = e.mx, h = this.web.h;
    for (const w of this.waits) if (w.crab === e && (w.phase === 'watch' || w.phase === 'dodge')) {
      const f = w.fox!, dx = f.pos.x - e.pos.x, dz = f.pos.z - e.pos.z, d = hypot(dx, dz) || 1;
      if (x.act === 'brace') { // it has had enough of being looked at
        folk.walk(e, dt, 0, 0, 0); e.yaw = atan2(-dx, -dz); folk.crabPose(e, J, 0, 0.9, 0.6);
        if (x.actT <= 0) { x.tx = dx / d; x.tz = dz / d; e.vel.y = 8.4; e.vel.x = x.tx * 7; e.vel.z = x.tz * 7; x.act = 'leap'; x.actT = 1; w.phase = 'dodge'; w.t = 1.6; w.steer = 0; this.web.onScene?.('duel', e); }
        return true;
      }
      if (w.phase === 'watch' && w.t < 1.2) { folk.walk(e, dt, 0, 0, 0); e.yaw = atan2(-dx, -dz); folk.crabPose(e, J, 0, 0.7 + sin(e.age * 9) * 0.25); return true; } // claws up: go away
    }
    if (x.act === 'graze') {
      folk.walk(e, dt, 0, 0, 0);
      const c = sin(e.age * 5);
      folk.crabPose(e, J, 0, 0.1, 0.25);
      J.clawL.rotation.x += max(0, c) * 0.9; J.clawR.rotation.x += max(0, -c) * 0.9; // one claw, then the other
      if (random() < dt * 2.2 && this.web.toYou(e) < 30) particles.chips(e.pos.x - sin(e.yaw) * 0.6, e.pos.y + 0.15, e.pos.z - cos(e.yaw) * 0.6, 2, 0x4fd8a8, 0.8);
      if (x.actT <= 0) { x.act = ''; x.hasGoal = false; x.cool = 1; }
      return true;
    }
    if (x.act !== '' || (!this.open(0) && !x.bent) || e.tamed) return false;
    if (!x.hasGoal) {
      if (x.cool > 0 || !this.web.turn(e)) return false;
      this.moss(e);
      if (!x.hasGoal) { x.cool = 2 + random() * 3; return false; }
      x.retarget = 7;
    }
    const dx = x.gx - e.pos.x, dz = x.gz - e.pos.z, d = hypot(dx, dz);
    if (d < 0.8) { x.act = 'graze'; x.actT = 4 + random() * 5; this.web.onScene?.('graze', e); return true; }
    if ((x.retarget -= dt) <= 0) { x.hasGoal = false; x.cool = 2; return false; }
    // sideways, as crabs go
    const y = e.yaw;
    folk.walk(e, dt, dx, dz, e.moveSpeed * (x.bent ? 0.95 : 0.6));
    e.yaw = y + atan2(sin(e.yaw + PI / 2 - y), cos(e.yaw + PI / 2 - y)) * Math.min(1, 6 * dt);
    folk.crabPose(e, J, 9, 0.2);
    void h;
    return true;
  }
  /** A tuft of glowmoss it can walk to. */
  private moss(e: Entity): void {
    const w = this.web.h.world, x = e.mx;
    for (let k = 0; k < 7; k++) {
      const a = random() * PI * 2, r = 1.5 + random() * 7, X = floor(e.pos.x + cos(a) * r), Z = floor(e.pos.z + sin(a) * r);
      for (let y = floor(e.pos.y) + 2; y > e.pos.y - 4; y--) {
        const id = w.getBlock(X, y - 1, Z);
        if (id === B.AIR || !isSolid(id)) continue;
        if ((id === N.GLOWMOSS || w.getBlock(X, y, Z) === N.GLOWCAP) && !isSolid(w.getBlock(X, y, Z)) && w.getBlock(X, y, Z) !== B.LAVA) { x.gx = X + 0.5; x.gz = Z + 0.5; x.hasGoal = true; return; }
        break;
      }
    }
  }

  // --- the fox -------------------------------------------------------------------------------

  /** Moves a fox that is waiting on a crab; its speed, or -1 when it isn't. */
  fox(e: Entity, dt: number, folk: TideFolk): number {
    let w: Wait | null = null;
    for (const k of this.waits) if (k.fox === e) w = k;
    if (!w) return -1;
    const c = w.crab!, h = this.web.h, you = this.web.toYou(e);
    if (e.mx.act !== '' || e.dead || c.dead || c.remote || !this.web.wild(e) || e.hurtFlash > 0 || you < 6 || (!c.held && (!this.web.wild(c) || c.hurtFlash > 0 || (h.player!.mode === 'survival' && this.web.toYou(c) < 9)))) { this.end(w); return -1; }
    w.t -= dt;
    let dx = c.pos.x - e.pos.x, dz = c.pos.z - e.pos.z, sp = 0;
    const d = hypot(dx, dz) || 1;
    switch (w.phase) {
      case 'come':
        sp = 2.6;
        // (up against something: round it)
        w.stuck = hypot(e.vel.x, e.vel.z) < 0.7 ? w.stuck + dt : max(0, w.stuck - dt);
        if (w.stuck > 0.7) { w.stuck = 0; const a = atan2(dz, dx) + (random() < 0.5 ? 1 : -1) * (1 + random() * 0.9); w.dx = cos(a); w.dz = sin(a); w.steer = 1.2 + random(); }
        if (d < SEAT + 0.4) { w.phase = 'watch'; w.t = 5 + random() * 5; this.web.onScene?.('watch', e); } else if (w.t <= 0) { this.end(w); return -1; }
        break;
      case 'watch': // sits, and looks
        if (d > SEAT + 2.5) sp = 1.8; else if (d < SEAT - 1.2) { sp = 1.8; dx = -dx; dz = -dz; }
        if (w.t <= 0 && c.mx.act !== 'brace') {
          if (c.mx.act === 'graze' || c.mx.act === '') { c.mx.act = 'brace'; c.mx.actT = 0.6; h.audio.mobSound('magma_cube', this.web.vol(c), 'idle'); w.t = 3; }
          else { this.end(w); return -1; }
        }
        break;
      case 'dodge': // one step to the side is all it takes
        if (w.t > 0.8) { sp = 6; const s = e.mx.seed > 50 ? 1 : -1; [dx, dz] = [-dz * s, dx * s]; }
        if (c.mx.act === 'flip') { w.phase = 'dart'; w.t = 3.4; c.mx.actT = 3.6; w.steer = 0; w.lucky = this.web.mayFeast(); this.web.onScene?.('flip', c); }
        else if (w.t <= 0) { this.end(w); return -1; }
        break;
      case 'dart':
        // (when it won't come off, it goes in late, and the crab is up again)
        sp = w.t > (w.lucky ? 2.9 : 1.7) ? 0 : 5.4;
        if (d < 1.35 && c.mx.act === 'flip' && w.lucky) { this.take(w); break; }
        if (c.mx.act === 'flip' && d < 1.5) sp = 0;
        if (c.mx.act !== 'flip') { // back on its legs, and snapping
          this.web.onScene?.('escape', c);
          e.vel.y = 5; e.vel.x = -dx / d * 5; e.vel.z = -dz / d * 5;
          if (++w.rounds >= 2) { this.end(w); return -1; }
          w.phase = 'watch'; w.t = 6 + random() * 5;
        }
        break;
      case 'drag': { // backwards, tugging
        const p = h.player!;
        sp = 1.7; dx = e.pos.x - p.pos.x; dz = e.pos.z - p.pos.z;
        if (w.t <= 0) { w.phase = 'eat'; w.t = 4; }
        break;
      }
      case 'eat':
        if (random() < dt * 4) particles.chips(c.pos.x, c.pos.y + 0.5, c.pos.z, 2, 0xe0762c, 1.4);
        if (w.t <= 0) {
          particles.chips(c.pos.x, c.pos.y + 0.4, c.pos.z, 12, 0xb8532a, 2);
          c.held = false; c.dead = true; e.mx.fed = this.web.now + 480; w.fox = w.crab = null; w.phase = ''; return 0;
        }
        break;
    }
    if (sp > 0 && (w.steer -= dt) <= 0) { w.steer = 0.25; w.dx = dx; w.dz = dz; }
    folk.walk(e, dt, sp ? w.dx : 0, sp ? w.dz : 0, sp);
    if (!sp || w.phase === 'drag') e.yaw = w.phase === 'drag' ? atan2(w.dx, w.dz) : atan2(-dx, -dz);
    if (c.held) {
      const s = sin(e.yaw), k = cos(e.yaw);
      c.pos.x = e.pos.x - s * 1.05; c.pos.z = e.pos.z - k * 1.05; c.pos.y = e.pos.y;
      c.mesh.position.set(c.pos.x, c.pos.y + 0.55, c.pos.z);
      c.mesh.rotation.set(0.12, e.visYaw, PI + sin(e.age * 7) * 0.05);
      c.mesh.visible = e.mesh.visible; c.mesh.userData.still = e.mesh.userData.still;
    }
    return sp;
  }
  /** How low it crouches now. */
  low(e: Entity): number { for (const w of this.waits) if (w.fox === e) return w.phase === 'watch' ? 0.12 : w.phase === 'dart' || w.phase === 'eat' ? 0.1 : 0; return 0; }

  private take(w: Wait): void {
    const c = w.crab!, h = this.web.h;
    c.held = true; c.vel.x = c.vel.y = c.vel.z = 0; c.mx.roll = 0;
    if (c.shadow) c.shadow.visible = false;
    particles.chips(c.pos.x, c.pos.y + 0.5, c.pos.z, 12, 0xe0762c, 2.2);
    h.audio.play('snap', this.web.vol(c)); h.audio.mobSound('fox', this.web.vol(c), 'idle');
    this.web.feasted();
    w.phase = 'drag'; w.t = 7; w.steer = 0;
    this.web.onScene?.('crab', w.fox!);
    // the others pull their legs in
    for (const o of h.mobList) if (o !== c && o.kind === 'shellcrab' && !o.remote && !o.dead && (o.mx.act === '' || o.mx.act === 'graze') && hypot(o.pos.x - c.pos.x, o.pos.z - c.pos.z) < 11) { o.mx.act = 'hide'; o.mx.actT = 1.6 + random(); o.mx.hasGoal = false; }
  }

  private end(w: Wait): void {
    const f = w.fox, c = w.crab;
    if (f) f.mx.fed = this.web.now + (w.phase === 'come' ? 6 : 25 + random() * 20);
    if (w.phase === 'come') this.next = this.web.now + 4; // (never got there: another try soon)
    if (c) {
      if (c.mx.act === 'brace') c.mx.act = '';
      if (c.held) {
        c.held = false;
        if (!c.dead && !c.remote) { if (c.shadow) c.shadow.visible = true; c.mx.act = 'flip'; c.mx.actT = 0.4; c.mx.roll = PI; c.pos.y += 0.1; this.web.onScene?.('freed', c); }
      }
    }
    w.fox = w.crab = null; w.phase = '';
  }
}
