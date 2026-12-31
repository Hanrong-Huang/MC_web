// The Patchwork's tail: a brush as thick as a tree, full of black ink. It
// strikes along a line it shows beforehand and sticks in the ground for a
// moment. Black it can't be hurt; throw ink at it while it is stuck and it takes
// on a colour, lies there and can be hit. Everything on the plane of the
// picture (z 8.5).

import { clamp01, damp, easeOut } from '../../engine/ease';
import type { Model } from '../../engine/mobs/parts';
import { LIT, P, particles } from '../../engine/gfx/Particles';
import { WARN_SECS } from '../audio';
import { T, type Draw } from '../clock/draw';
import type { Blots } from '../ink/blots';
import { KINDS, splash } from '../ink/foes';
import { Actor, type Kind } from '../run/Actors';
import type { Run } from '../run/Run';
import type { Patchwork } from './patchwork';
import { G, WIDE, X, Z } from './yard';

/** (the tail draws itself; this only holds the place) */
const tip: Model = (k) => { k.bone('root', null, 0, 0, 0); k.box('root', 0, 6, 0, 1, 1, 1, '#1d1f27'); return { legLen: 1 }; };
const N = 16, HELD = 4.2, FLY = 36;
type State = 'sway' | 'aim' | 'lunge' | 'stuck' | 'back' | 'low' | 'sweep' | 'drip' | 'held' | 'wash' | 'gone';

export class Tail {
  state: State = 'gone';
  t = 0;
  x = X + 8; y = G + 6;
  /** 0 black .. 1 coloured */
  colour = 0;
  readonly log = { held: 0, lunges: 0, hurt: 0, washes: 0 };
  private actor: Actor;
  private n = 0;
  private from = { x: 0, y: 0 }; private to = { x: 0, y: 0 };
  private struck = false; private helped = 0; private bend = 0;

  constructor(private run: Run, private boss: Patchwork, private blots: Blots) {
    const kind: Kind = { id: 'tail', hp: 999, box: { w: 1.9, h: 1.7 }, weight: 1, speed: 0, flies: true, model: tip, burst: 0x1d1f27, think: () => { /* it goes by plan */ }, pose: () => { /* */ },
      guard: (a, dmg) => { if (this.state !== 'held') { run.sfx('block', { x: a.pos.x, y: a.my, z: a.pos.z, pitch: -4 }); splash(this.x, this.y - 0.4, 5); return 0; } boss.hurt(dmg); splash(this.x, this.y - 0.3, 6, true); return Math.min(dmg, a.hp - 1); } };
    this.actor = new Actor(kind, this.x, this.y, Z, 1); this.actor.awake = true; this.actor.group.visible = false;
  }
  private enter(s: State): void { this.state = s; this.t = 0; this.struck = false; }
  /** On the way in (from its back) or out. */
  show(on: boolean): void {
    const l = this.run.actors.list, i = l.indexOf(this.actor);
    if (on && i < 0) { this.actor.hp = 999; l.push(this.actor); this.x = X + 11; this.y = G + 4; this.n = 0; this.helped = 0; this.colour = 0; this.enter('back'); } else if (!on) { if (i >= 0) l.splice(i, 1); this.state = 'gone'; }
  }
  get on(): boolean { return this.state !== 'gone'; }
  /** Ink came down here. */
  inked(x: number, y: number): void {
    if (!this.on || Math.hypot(x - this.x, y - this.y) > 4.2) return;
    if (this.state === 'stuck' || this.state === 'wash') {
      this.run.blows.off('wash'); if (this.state === 'wash') this.log.washes++;
      this.log.held++; this.enter('held'); this.colour = 0.05; this.run.sfx('turnBack', { x: this.x, y: this.y, z: Z, pitch: 4, vol: 0.7 }); this.run.shake(0.2, 0.1); splash(this.x, this.y, 24, true);
    } else if (this.state !== 'held') { this.run.sfx('flipDud', { x: this.x, y: this.y, z: Z }); splash(this.x, this.y, 8); }
  }

  update(dt: number): void {
    if (!this.on) return;
    const run = this.run, p = run.player, px = p.pos.x, py = p.pos.y + 0.9, quick = this.boss.hp < this.boss.maxHp * 0.625 ? 1.25 : 1;
    this.t += dt;
    const near = (r: number): boolean => Math.hypot(px - this.x, py - this.y) < r + 0.7;
    const glide = (x: number, y: number, v: number): void => { this.x = damp(this.x, x, v, dt); this.y = damp(this.y, y, v, dt); };
    this.colour = damp(this.colour, this.state === 'held' ? 1 : 0, this.state === 'held' ? 9 : 5, dt);
    switch (this.state) {
      case 'back': glide(px + (px > X ? -5 : 5), G + 6.4, 3.2); if (this.t > 0.9) this.enter('sway'); break;
      case 'sway':
        glide(px + (px > X ? -5.2 : 5.2) + Math.sin(this.t * 1.8) * 1.2, G + 6.4 + Math.sin(this.t * 2.6) * 0.5, 2.4);
        if (this.t > 0.9 / quick && !p.dead && !run.view.moving) {
          this.n++;
          if (this.n % 7 === 5 && quick > 1) { this.enter('wash'); this.boss.tell('wash', 1.9, true); run.sfx('warnBreath', { x: this.x, y: this.y, z: Z, pitch: -4 }); } else if (this.n % 4 === 3) { this.boss.tell('sweep', 1.05); this.enter('low'); run.sfx('warnSweep', { x: this.x, y: this.y, z: Z, pitch: -3, in: Math.max(0, 1.05 - WARN_SECS.warnSweep) }); } else if (this.n % 4 === 0) { this.enter('drip'); run.sfx('warnBreath', { x: this.x, y: this.y, z: Z, pitch: 3, vol: 0.7 }); } else { this.enter('aim'); this.boss.tell('tail', 0.95 / quick); run.sfx('warnTear', { x: this.x, y: this.y, z: Z }); }
        }
        break;
      case 'aim': { // it draws back, and the line it will take fills up
        const W = 0.95 / quick;
        if (this.t < W * 0.55) {
          this.from.x = this.x; this.from.y = this.y;
          const dx = px + p.vel.x * 0.15 - this.x, dy = Math.min(-1.2, py - this.y), l = Math.hypot(dx, dy) || 1, d = (this.y - G - 0.8) / (-dy / l);
          this.to.x = Math.max(X - WIDE + 1, Math.min(X + WIDE - 6, this.x + dx / l * d)); this.to.y = G + 0.8;
        }
        this.x = this.from.x - (this.to.x - this.from.x) * 0.08 * easeOut(this.t / W); this.y = this.from.y + 0.7 * easeOut(this.t / W);
        if (this.t >= W) { this.enter('lunge'); this.log.lunges++; this.from.x = this.x; this.from.y = this.y; run.sfx('dive', { x: this.x, y: this.y, z: Z, pitch: 1 }); }
        break;
      }
      case 'lunge': {
        const l = Math.hypot(this.to.x - this.from.x, this.to.y - this.from.y) || 1, k = clamp01(this.t * FLY / l);
        this.x = this.from.x + (this.to.x - this.from.x) * k; this.y = this.from.y + (this.to.y - this.from.y) * k;
        if (!this.struck && near(0.9)) { this.struck = true; if (this.boss.strike(4, this.from.x, Z, 8, 'tail')) this.log.hurt++; }
        if (particles.room(0.6)) splash(this.x, this.y, 2);
        if (k >= 1) { this.stick(); run.sfx('impact', { x: this.x, y: G, z: Z }); run.shake(0.35, 0.22); splash(this.x, G + 0.3, 26); }
        break;
      }
      case 'stuck': this.y = G + 0.8 + Math.sin(this.t * 40) * 0.05 * clamp01(this.t - 0.9); if (this.t > 1.9 / quick) this.enter('back'); break;
      case 'low': { // along the ground, from its own side to the other: jump
        const W = 1.05 / quick, k = this.t / W; glide(X + WIDE - 5, G + 0.75, 6); this.to.x = X - WIDE + 1; this.to.y = G + 0.75;
        if (k >= 1) { this.enter('sweep'); run.sfx('sweep', { x: this.x, y: this.y, z: Z, pitch: -6 }); }
        break;
      }
      case 'sweep':
        this.x -= 21 * quick * dt; this.y = G + 0.75;
        if (!this.struck && Math.abs(px - this.x) < 1.2 && p.pos.y < G + 1.35) { this.struck = true; if (this.boss.strike(4, this.x + 2, Z, 9, 'sweep')) this.log.hurt++; }
        if (particles.room(0.6)) splash(this.x + 1, G + 0.2, 2);
        if (this.x < X - WIDE + 1.2) { this.stick(); run.sfx('slam', { x: this.x, y: G, z: Z }); run.shake(0.25, 0.15); }
        break;
      case 'wash': { // up in the middle of the picture, and fuller and fuller: when it lets go there is ink everywhere
        glide(X + (px > X ? -2 : 2), G + 4.6, 4);
        if (particles.room(0.6)) splash(this.x + Math.sin(this.t * 9), this.y, 2);
        if (this.t > 1.9) {
          for (let i = -9; i <= 9; i++) splash(X + i * 2, G + 0.6 + (i & 1), 5);
          run.sfx('impact', { x: this.x, y: this.y, z: Z, pitch: 2 }); run.shake(0.5, 0.3);
          if (this.boss.strike(5, this.x, Z, 8, 'wash')) this.log.hurt++;
          this.enter('back');
        }
        break;
      }
      case 'drip': { // it shakes itself out over you
        const was = Math.floor((this.t - dt) / 0.3), now = Math.floor(this.t / 0.3); glide(px + Math.sin(this.t * 3) * 4, G + 7.4, 5);
        if (now !== was && now < 6) this.blots.drop(this.x + (now % 2 ? 1.4 : -1.4), this.y - 0.6, 3, 0.4);
        if (this.t > 2.3) this.enter('back');
        break;
      }
      case 'held': this.y = damp(this.y, G + 0.8, 10, dt); if (this.t > HELD) { splash(this.x, this.y, 20); this.enter('back'); } break;
      default: break;
    }
    // folk of paper, twice
    const left = (this.boss.hp - this.boss.maxHp * 0.5) / (this.boss.maxHp * 0.25);
    if (this.helped < 2 && left < [0.7, 0.35][this.helped]) { this.helped++; for (const s of [-1, 1]) { const x = X + s * (WIDE - 3); run.actors.add(this.helped > 1 && s > 0 ? KINDS.lancer : KINDS.man, x, G, Z, 1, s > 0 ? Math.PI / 2 : -Math.PI / 2); splash(x, G + 0.5, 9); } }
    const a = this.actor; a.pos.x = this.x; a.pos.y = this.y - 0.85; a.pos.z = Z; a.vel.x = a.vel.y = a.vel.z = 0; a.stun = 0; a.n.ink = 0;
    a.n.tok = 0;
    this.bend = damp(this.bend, this.state === 'lunge' || this.state === 'stuck' || this.state === 'held' || this.state === 'sweep' ? 0.4 : 1, 7, dt);
  }
  private stick(): void { this.enter('stuck'); }

  /** where the line of a blow runs (for the path on the ground and in the air) */
  private path(d: Draw, x0: number, y0: number, x1: number, y1: number, k: number): void {
    const n = Math.min(26, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 0.75)), a = Math.atan2(y1 - y0, x1 - x0);
    d.glowing = 1;
    for (let i = 0; i < n; i++) { const u = (i + 0.5) / n, on = u < k * 1.15; d.tint(on ? 1.15 : 0.62, on ? 0.3 : 0.3, on ? 0.08 : 0.2); d.at(T.glow, x0 + (x1 - x0) * u, y0 + (y1 - y0) * u, Z - 0.3, 1, 0, 0.5, on ? 0.34 : 0.16, 0.1, a); }
    d.plain();
  }
  draw(d: Draw): void {
    if (!this.on) return;
    const st = this.state, k = this.colour;
    if (st === 'aim') this.path(d, this.from.x, this.from.y, this.to.x, this.to.y, clamp01(this.t / 0.95));
    if (st === 'low') this.path(d, X + WIDE - 5, G + 0.5, this.to.x, G + 0.5, clamp01(this.t / 1.05));
    // from its rump in a bow to the tip, thinner and thinner, and then the tuft
    const b = this.boss, x0 = b.x - 2.5, y0 = G + 2.6, x1 = this.x, y1 = this.y, cx = (x0 + x1) / 2 + 2, cy = Math.max(y0, y1) + 1 + 5 * this.bend;
    let ox = x0, oy = y0, z0 = b.z + 0.5;
    d.light = 1;
    for (let i = 1; i <= N; i++) {
      const u = i / N, v = 1 - u, x = v * v * x0 + 2 * v * u * cx + u * u * x1, y = v * v * y0 + 2 * v * u * cy + u * u * y1, w = 1.35 - u * 0.6, l = Math.hypot(x - ox, y - oy) + 0.25, z = z0 + (Z - z0) * Math.min(1, u * 1.6), wave = Math.sin(b.t * 3 + i * 0.7) * 0.12;
      const c = PIG[i % PIG.length], q = Math.min(1, k * (1 + u));
      d.glowing = 0.25; d.tint(0.055 + (c[0] - 0.055) * q, 0.06 + (c[1] - 0.06) * q, 0.105 + (c[2] - 0.105) * q);
      d.at(T.wax, (x + ox) / 2, (y + oy) / 2 + wave, z, 1, 0, l, w, w, Math.atan2(y - oy, x - ox));
      ox = x; oy = y;
    }
    const a = Math.atan2(y1 - oy + (y1 - cy) * 0.5, x1 - cx), ux = Math.cos(a), uy = Math.sin(a);
    d.tint(1.1, 0.75, 0.3); d.at(T.wax, x1 - ux * 0.75, y1 - uy * 0.75, Z, 1, 0, 0.7, 1.15, 1.15, a);
    for (let i = 0; i < 4; i++) { const r = 1.25 - i * 0.3; d.glowing = 0.2 + k * 0.5; d.tint(0.04 + k * 1.1, 0.045 + k * 0.26, 0.08 + k * 0.04); d.at(T.wax, x1 - ux * 0.2 + ux * i * 0.4, y1 - uy * 0.2 + uy * i * 0.4, Z, 1, 0, 0.55, r, r, a); }
    d.plain();
    if (st === 'held') { d.glow(x1, y1, Z + 0.6, 2.6 + Math.sin(this.t * 9) * 0.2, 0.34 * k, 0.14 * k, 0.04); if (particles.room(0.6) && Math.random() < 0.2) particles.add({ kind: P.PIXEL, x: x1 + Math.random() - 0.5, y: y1 + 0.5, z: Z + 0.8, vx: 0, vy: 1.4, vz: 0, life: 0.8, size: 0.070, grow: 0.03, r: 1, g: 0.5, b: 0.2, lit: LIT.SELF, outT: 0.4 }); }
    if (st === 'stuck') d.glow(x1, y1, Z + 0.7, 2, 0.35, 0.35, 0.45, 2);
  }
  dispose(): void { this.show(false); this.actor.dispose(); }
}
const PIG: [number, number, number][] = [[1.05, 0.34, 0.24], [0.3, 0.55, 0.9], [1.1, 0.8, 0.28], [0.42, 0.72, 0.38], [0.68, 0.42, 0.7]];
