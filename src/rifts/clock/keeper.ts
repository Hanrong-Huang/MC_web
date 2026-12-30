// The Timekeeper. He belongs to an hour: at noon his armour is whole and
// nothing gets in; run round the face against the clock and you turn him back to
// before he put it on. Then he can be hurt, and he is quicker. The hour creeps
// back to noon by itself.
//   1  the hand he carries, and the hours that fall
//   2  the great hand of the face comes round; he rushes
//   3  he runs too, the other way, and pulls the hour back while you turn it
// He moves by plan: this class says where he is, the Actor carries the body.

import { clamp01, damp, easeOut, reducedMotion, share, smooth, turnTo } from '../../engine/ease';
import type { Joint } from '../../engine/mobs/rig';
import { PX } from '../../engine/mobs/rig';
import { LIT, P, particles } from '../../engine/gfx/Particles';
import { WARN_SECS, type RiftSfx } from '../audio';
import type { Actor, Kind } from '../run/Actors';
import type { Run } from '../run/Run';
import { T as TILE, type Draw } from './draw';
import type { Pack } from './foes';
import { keeperModel, PIECES } from './keeperModel';
import { ARENA, TOP } from './plan';
import { SIGN, type Sign, type Signs } from './signs';

const SCALE = 1.62;
/** hours: here the last piece of armour is off; here it is whole again */
const BARE = 9, SHUT = 10.5;
type Move = 'enter' | 'walk' | 'raise' | 'down' | 'call' | 'point' | 'sweep' | 'aim' | 'rush' | 'rest' | 'run' | 'turned' | 'shift' | 'spent' | 'gone';
interface Drop { s: Sign; at: number; dur: number }
interface Ring { s: Sign; r: number; max: number; hit: boolean }

export class Keeper {
  readonly maxHp = 420;
  hp = this.maxHp;
  phase = 0;
  spent = false;
  readonly pos = { x: 0, y: TOP + 2.4, z: 0 };
  state: Move = 'enter';
  t = 0;
  /** his hour */
  hour = 12;
  open = false;
  /** blows his armour turned */
  glances = 0;
  /** where the hour is going: 1 to noon, -1 back */
  pull = 1;
  readonly log = { hits: 0, opens: 0, sweeps: 0, hurt: {} as Record<string, number> };
  /** how the great hand lies while it moves (NaN: at rest) */
  sweepAt = NaN;
  private actor: Actor;
  private x = 0; private z = 0; private y = 0; private yaw = Math.PI;
  private dx = 0; private dz = 1;
  private n = 0; private limit = 3; private last = ''; private wait = 1; private struck = false; private brief = false;
  private lane: Sign | null = null; private mark: Sign | null = null; private drops: Drop[] = []; private rings: Ring[] = [];
  private from = 0; private armour = [1, 1, 1, 1, 1, 1, 1]; private walked = 0; private moved = 0; private clang = 0; private got = 0; private hands = 1; private around = 0;

  constructor(private run: Run, private pack: Pack, private signs: Signs, private hearts: (n: number) => void) {
    const kind: Kind = { id: 'keeper', hp: this.maxHp, box: { w: 1.9, h: 4.6 }, weight: 1, speed: 0, flies: true, model: keeperModel, scale: SCALE, burst: 0x4a5264,
      think: (a) => this.place(a), pose: (a, dt) => this.pose(a, dt), guard: (a, dmg, h) => this.guard(a, dmg, h.x, h.z) };
    this.actor = run.actors.add(kind, 0, TOP, 0); this.actor.awake = true;
  }
  begin(brief: boolean): void { this.brief = brief; this.y = 40; this.place(this.actor); this.enter('enter'); }
  get entrance(): number { return this.brief ? 1.3 : 3.6; }
  private enter(s: Move): void { this.state = s; this.t = 0; this.struck = false; }
  private at(name: RiftSfx, pitch = 0, vol = 1, in_ = 0): void { this.run.sfx(name, { x: this.x, y: TOP + 2, z: this.z, pitch, vol, in: in_ }); }
  private pd(): number { const p = this.run.player.pos; return Math.hypot(p.x - this.x, p.z - this.z); }
  private hit(dmg: number, x: number, z: number, push: number, by: string): boolean { const h = this.pack.strike(dmg, x, z, push); if (h) this.log.hurt[by] = (this.log.hurt[by] ?? 0) + dmg; return h; }

  // --- being hit -------------------------------------------------------------------------

  private guard(a: Actor, dmg: number, hx: number, hz: number): number {
    if (this.spent || this.state === 'enter' || this.state === 'shift') return 0;
    if (!this.open) {
      this.glances++; this.clang = 1; this.at('block');
      const l = Math.hypot(hx - this.x, hz - this.z) || 1;
      for (let i = 0, n = particles.amount(8); i < n; i++) particles.add({ kind: P.SPARK, x: this.x + (hx - this.x) / l, y: TOP + 1.6 + Math.random(), z: this.z + (hz - this.z) / l, vx: (Math.random() - 0.5) * 7, vy: Math.random() * 4, vz: (Math.random() - 0.5) * 7, life: 0.3, size: 0.1, grow: 0.01, r: 0.8, g: 0.9, b: 1, add: true, lit: LIT.SELF, outT: 0.2 });
      return 0;
    }
    this.log.hits++; this.got++;
    this.hp = Math.max(0, this.hp - dmg);
    if (this.hp <= 0) this.fall(); else if (this.phase < 3 && this.hp <= this.maxHp * (1 - this.phase / 3)) this.shift();
    return Math.min(dmg, a.hp - 1);
  }

  /** Noon strikes: he is whole again, and does things another way. */
  private shift(): void { this.phase++; this.clear(); this.enter('shift'); this.at('roar'); this.at('hour', -5); this.run.shake(0.7, 0.25); this.n = 0; this.hearts(10); }
  private fall(): void {
    this.spent = true; this.clear(); this.enter('spent');
    if (!reducedMotion()) this.run.combat.stop = 0.5;
    this.run.shake(0.6, 0.3); this.at('fall'); this.scatter(50);
  }
  private clear(): void { for (const s of [this.lane, this.mark]) if (s) s.on = false; this.lane = this.mark = null; for (const d of this.drops) d.s.on = false; this.drops.length = 0; for (const r of this.rings) r.s.on = false; this.rings.length = 0; this.sweepAt = NaN; }
  private scatter(n: number, x = this.x, z = this.z): void { for (let i = 0, c = particles.amount(n); i < c; i++) { const u = Math.random() * 6.28, v = 2 + Math.random() * 6; particles.add({ kind: P.PIXEL, x, y: TOP + 1 + Math.random() * 3, z, vx: Math.cos(u) * v, vy: 2 + Math.random() * 6, vz: Math.sin(u) * v, life: 0.9, size: 0.2, grow: 0.08, r: 0.2, g: 0.18, b: 0.14, grav: 15, drag: 0.6, lit: LIT.WORLD, outT: 0.2 }); } }
  private dust(x: number, z: number, n: number, v: number): void { for (let i = 0, c = particles.amount(n); i < c; i++) { const u = i / c * 6.28; particles.add({ kind: P.PUFF, x: x + Math.cos(u) * 0.8, y: TOP + 0.3, z: z + Math.sin(u) * 0.8, vx: Math.cos(u) * v, vy: 0.6, vz: Math.sin(u) * v, life: 0.6, size: 0.4, grow: 1.3, r: 0.6, g: 0.6, b: 0.62, a: 0.4, drag: 3, outT: 0.45 }); } }

  // --- what next ---------------------------------------------------------------------------

  private next(): void {
    if (this.n >= this.limit) { this.n = 0; this.limit = 3 + (Math.random() < 0.4 ? 1 : 0); this.got = 0; this.enter('rest'); this.at('retry', -6, 0.5); return; }
    this.n++;
    const d = this.pd(), all = this.open ? (d > 5 ? ['rush', 'call', 'rush'] : ['raise', 'rush', 'raise']) : this.phase === 1 ? ['raise', 'call'] : ['raise', 'call', 'point'];
    if (this.phase === 3 && this.last !== 'run') all.push('run', 'run');
    const can = all.filter((x) => x !== this.last), pick = this.phase === 2 && this.n === 1 && this.log.sweeps === 0 ? 'point' : can[Math.floor(Math.random() * can.length)] ?? all[0];
    this.last = pick;
    if (pick === 'raise') this.enter('raise');
    else if (pick === 'call') this.call();
    else if (pick === 'point') { this.log.sweeps++; this.hands = this.phase === 3 ? 2 : 1; const p = this.run.player.pos; this.from = Math.atan2(p.x, -p.z) - 1.9; this.enter('point'); this.lane = this.signs.get(SIGN.LANE, 0, 0, 0.7, ARENA / 2); this.at('warnWind', 0, 1, 1.15 - WARN_SECS.warnWind); }
    else if (pick === 'rush') { this.enter('aim'); this.lane = this.signs.get(SIGN.LANE, 0, 0, 1.5, 6); this.at('warnSweep', 0, 1, 0); }
    else { this.around = 0; this.enter('run'); this.at('turnOn', -3); }
  }
  /** The hours come down: where you stand, and on some of the numbers. */
  private call(): void {
    this.enter('call'); this.at('warnTiles', -5, 1, 1.2 - WARN_SECS.warnTiles);
    const p = this.run.player.pos, n = this.phase + 4, off = Math.floor(Math.random() * 12);
    for (let i = 0; i < n; i++) {
      const a = (off + i * 5) % 12 / 12 * 6.283, r = i % 2 ? 9.2 : 15.2, x = i ? Math.sin(a) * r : p.x, z = i ? -Math.cos(a) * r : p.z, s = this.signs.get(SIGN.DISC, x, z, 2.5);
      if (s) this.drops.push({ s, at: 1.2 + (i % 3) * 0.22, dur: 1.2 + (i % 3) * 0.22 });
    }
  }

  // --- each frame -----------------------------------------------------------------------------

  private step(x: number, z: number, v: number, dt: number): void {
    const dx = x - this.x, dz = z - this.z, l = Math.hypot(dx, dz) || 1, m = Math.min(l, v * dt);
    this.x += dx / l * m; this.z += dz / l * m; this.moved = m / Math.max(dt, 1e-3);
    const r = Math.hypot(this.x, this.z); if (r > 16) { this.x *= 16 / r; this.z *= 16 / r; }
  }
  private look(x: number, z: number, rate: number, dt: number): void { this.yaw += turnTo(this.yaw, Math.atan2(this.x - x, this.z - z)) * share(rate, dt); }

  /** `turned`: hours the player ran round the face this frame (against the clock < 0). */
  update(dt: number, turned: number): void {
    if (dt <= 0) return;
    const run = this.run, p = run.player, was = this.hour;
    this.t += dt; this.moved = 0; this.clang = Math.max(0, this.clang - dt * 4);
    // the hour: you, and noon
    if (this.phase > 0 && !this.spent && this.state !== 'shift') {
      let to = this.phase === 1 ? 0.15 : 0.22;
      if (this.state === 'run') to += 0.62; else if (this.state === 'rest') to = 0.05; else if (this.state === 'turned') to = 0;
      this.hour = Math.max(5.6, Math.min(12, this.hour + turned + to * dt));
      const v = (this.hour - was) / dt; this.pull = damp(this.pull, v > 0.05 ? 1 : v < -0.05 ? -1 : this.open ? -1 : 1, 5, dt);
      if (!this.open && this.hour <= BARE) { this.open = true; this.log.opens++; this.hearts(2); this.clear(); this.enter('turned'); this.at('turnBack'); this.at('gate', 5, 0.5); this.scatter(26); run.shake(0.35, 0.16); } else if (this.open && this.hour >= SHUT) { this.open = false; this.at('gate', 2, 0.7); this.at('turnOn', -4); if (this.state === 'rest') this.enter('walk'); }
    }
    if (this.state === 'shift') this.hour = damp(this.hour, 12, 4, dt);
    const px = p.pos.x, pz = p.pos.z, quick = this.open ? 1.35 : 1;
    switch (this.state) {
      case 'enter': {
        const T0 = this.entrance, k = clamp01((this.t - T0 * 0.4) / 0.55);
        this.y = 40 * (1 - k * k);
        if (k >= 1 && !this.struck) { this.struck = true; this.at('slam', -7); this.at('impact'); run.shake(0.9, 0.4); this.dust(0, 0, 40, 9); this.ring(0, 0, 12, 0); }
        this.look(px, pz, 5, dt);
        if (this.t >= T0) { this.phase = 1; this.wait = 0.6; this.enter('walk'); }
        break;
      }
      case 'walk':
        this.look(px, pz, 5 * quick, dt);
        if (this.pd() > 3.4) this.step(px, pz, (this.phase === 3 ? 3.4 : 2.7) * quick, dt);
        if ((this.wait -= dt * quick) <= 0 && !p.dead) this.next();
        break;
      case 'raise': { // the hand goes up, a dial fills under where it will fall
        const W = this.open ? 0.85 : 1.05, k = clamp01(this.t / W);
        if (!this.mark) { this.mark = this.signs.get(SIGN.DISC, px, pz, 3); this.at('warnSweep', -5, 1, W - WARN_SECS.warnSweep); }
        const m = this.mark;
        if (this.t < W * 0.55) { this.look(px, pz, 9, dt); const d = Math.min(4.4, this.pd()), l = this.pd() || 1; if (m) { m.x = this.x + (px - this.x) / l * d; m.z = this.z + (pz - this.z) / l * d; } if (this.pd() > 4) this.step(px, pz, 5, dt); }
        if (m) m.k = k;
        this.actor.heat = Math.max(this.actor.heat, k * 0.4);
        if (k >= 1) {
          const x = m?.x ?? px, z = m?.z ?? pz; if (m) m.on = false; this.mark = null;
          this.enter('down'); run.sfx('impact', { x, y: TOP, z }); run.shake(0.4, 0.26); this.dust(x, z, 26, 7);
          if (Math.hypot(px - x, pz - z) < 3 && p.pos.y - TOP < 1.6) this.hit(3, this.x, this.z, 9, 'hand'); else this.ring(x, z, 9, 2);
        }
        break;
      }
      case 'down': if (this.t > (this.open ? 0.8 : 0.75)) this.resume(0.45); break;
      case 'call': this.look(px, pz, 3, dt); if (this.t > 1.5) this.resume(0.5); break;
      case 'point': { // the great hand lights up where it lies
        const k = clamp01(this.t / 1.15), s = this.lane, r = ARENA / 2;
        this.step(0, 0, 4, dt); this.look(Math.sin(this.from) * 9, -Math.cos(this.from) * 9, 6, dt);
        if (s) { s.x = Math.sin(this.from) * r; s.z = -Math.cos(this.from) * r; s.yaw = Math.atan2(Math.sin(this.from), -Math.cos(this.from)); s.k = k; s.rz = r; }
        if (k >= 1) { if (s) s.on = false; this.lane = null; this.sweepAt = this.from; this.enter('sweep'); this.at('sweep', -8); this.at('slam', 3, 0.5); }
        break;
      }
      case 'sweep': { // and goes round once, with the clock: jump it, or run ahead of it
        const D = 3.3 - this.phase * 0.15, k = this.t / D, turn = 6.283 * (this.hands === 2 ? 0.75 : 1.02) * (k < 0.12 ? k * k / 0.24 : k - 0.06) / 0.94, r = Math.hypot(px, pz), before = this.sweepAt;
        this.sweepAt = this.from + turn; this.yaw = -this.sweepAt; void before;
        for (let i = 0; i < this.hands; i++) { const d = turnTo(this.sweepAt + i * Math.PI, Math.atan2(px, -pz)) * r; if (r > 1.5 && r < ARENA && d > -1.1 && d < 0.55 && p.pos.y - TOP < 0.62) { this.hit(3, px - Math.cos(this.sweepAt) * 2, pz - Math.sin(this.sweepAt) * 2, 8, 'sweep'); } }
        if (k >= 1) { this.sweepAt = NaN; this.resume(0.5); }
        break;
      }
      case 'aim': {
        const W = 0.78, k = clamp01(this.t / W), s = this.lane;
        if (this.t < W * 0.6) { this.look(px, pz, 10, dt); const l = this.pd() || 1; this.dx = (px - this.x) / l; this.dz = (pz - this.z) / l; }
        if (s) { s.x = this.x + this.dx * 6; s.z = this.z + this.dz * 6; s.yaw = Math.atan2(this.dx, this.dz); s.k = k; }
        this.actor.heat = Math.max(this.actor.heat, k * 0.5);
        if (k >= 1) { if (s) s.on = false; this.lane = null; this.enter('rush'); this.at('dive', -3); }
        break;
      }
      case 'rush': {
        const k = this.t / 0.5; this.step(this.x + this.dx * 5, this.z + this.dz * 5, 23 * (1 - k * 0.5), dt);
        if (!this.struck && this.pd() < 2 && p.pos.y - TOP < 2.5) { this.struck = true; this.hit(3, this.x - this.dx, this.z - this.dz, 10, 'rush'); }
        if (particles.room(0.6)) this.dust(this.x, this.z, 2, 2);
        if (k >= 1) this.resume(0.75);
        break;
      }
      case 'run': { // with the clock, as fast as he can: every step brings noon nearer
        const a = Math.atan2(this.x, -this.z) + 0.5; this.around += dt;
        const x = Math.sin(a) * 10.5, z = -Math.cos(a) * 10.5; this.step(x, z, 6.6 * (this.open ? 1.1 : 1), dt); this.look(x, z, 9, dt);
        if (!this.struck && this.pd() < 1.8 && p.pos.y - TOP < 2.5) { this.struck = true; this.hit(3, this.x, this.z, 9, 'run'); }
        if (this.t > 3.4) this.resume(0.3);
        break;
      }
      case 'rest': if (this.t > (this.open ? 2.3 : 1.7)) { if (this.got >= 5) this.hearts(2); this.resume(0.4); } break;
      case 'turned': this.look(px, pz, 2, dt); if (this.t > 1.5) { this.n = 0; this.resume(0.2); } break;
      case 'shift': this.step(0, 0, 6, dt); this.look(px, pz, 3, dt); if (this.t > 1.9) { this.open = false; this.ring(this.x, this.z, 14, 2); this.at('impact'); this.last = ''; this.resume(0.5); } break;
      case 'spent': this.step(0, 0, 2, dt); if (this.t > 0.8) this.look(this.x, this.z + 9, 3, dt); // (so that the small one inside is seen)
        this.y = damp(this.y, 0, 5, dt); break;
      case 'gone': break;
    }
    this.fallings(dt);
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const q = this.rings[i]; q.r += dt * 8.6; q.s.rx = q.s.rz = q.r; q.s.a = clamp01((q.max - q.r) / 2);
      if (!q.hit && q.s.k > 0 && Math.abs(Math.hypot(px - q.s.x, pz - q.s.z) - q.r) < 0.55 && p.pos.y - TOP < 0.5) { q.hit = true; this.hit(q.s.k > 1 ? 3 : 2, q.s.x, q.s.z, 5, 'ring'); }
      if (q.r >= q.max) { q.s.on = false; this.rings.splice(i, 1); }
    }
    this.walked += this.moved * dt;
    this.pos.x = this.x; this.pos.z = this.z; this.pos.y = TOP + 2.4 + this.y;
  }
  private ring(x: number, z: number, max: number, dmg: number): void { const s = this.signs.get(SIGN.RING, x, z, 1); if (s) { s.k = dmg ? 0.6 : 0; this.rings.push({ s, r: 1, max, hit: false }); } }
  private resume(wait: number): void { this.wait = wait * (this.phase === 3 ? 0.7 : 1); this.enter('walk'); }
  private fallings(dt: number): void {
    const p = this.run.player;
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const q = this.drops[i]; q.at -= dt; q.s.k = clamp01(1 - q.at / q.dur);
      if (q.at > 0) continue;
      q.s.on = false; this.drops.splice(i, 1);
      if (Math.hypot(p.pos.x - q.s.x, p.pos.z - q.s.z) < 2.55 && p.pos.y - TOP < 2) this.hit(3, q.s.x, q.s.z, 6, 'hours');
      this.run.sfx('slam', { x: q.s.x, y: TOP, z: q.s.z, vol: 0.55, pitch: 3 }); this.dust(q.s.x, q.s.z, 8, 4); this.run.shake(0.12, 0.07);
    }
  }

  // --- drawing ------------------------------------------------------------------------------------

  /** Weights on their way down, and the great hands: the hour he is at, and the one that sweeps. */
  draw(d: Draw): void {
    d.plain(); d.light = 0.9;
    for (const q of this.drops) if (q.at < 0.6) { const y = TOP + 1 + q.at * q.at * 60 + q.at * 6; d.at(TILE.brass, q.s.x, y, q.s.z, 1, 0, 1.7, 2.3, 1.7); d.at(TILE.brass_old, q.s.x, y + 1.35, q.s.z, 1, 0, 1, 0.5, 1); d.at(TILE.iron, q.s.x, y + 3.2, q.s.z, 1, 0, 0.16, 3.4, 0.16); }
    if (!Number.isNaN(this.sweepAt)) for (let i = 0; i < this.hands; i++) {
      const a = this.sweepAt + i * Math.PI, ux = Math.sin(a), uz = -Math.cos(a);
      d.plain(); d.at(TILE.iron, ux * 8.6, TOP + 0.4, uz * 8.6, ux, uz, 16.4, 0.5, 0.9); d.at(TILE.brass, ux * 14.4, TOP + 0.42, uz * 14.4, ux, uz, 3.4, 0.56, 1.9); d.at(TILE.brass, ux * 17.4, TOP + 0.42, uz * 17.4, ux, uz, 2.6, 0.5, 0.8);
      d.glowing = 1; d.tint(1.3, 0.5, 0.12); d.at(TILE.glow, ux * 9.6 + uz * -0.5, TOP + 0.4, uz * 9.6 + ux * 0.5, ux, uz, 18, 0.16, 0.12); d.plain();
      for (let j = 3; j < 18; j += 3) d.glow(ux * j, TOP + 0.5, uz * j, 1.1, 0.5, 0.18, 0.04);
    }
    if (this.open && !this.spent) d.glow(this.x - Math.sin(this.yaw) * 0.5, TOP + 2.7 + this.y, this.z - Math.cos(this.yaw) * 0.5, 2 + Math.sin(this.t * 9) * 0.25, 1.1, 0.6, 0.2);
  }

  private place(a: Actor): void { a.pos.x = this.x; a.pos.z = this.z; a.pos.y = TOP + this.y; a.vel.x = a.vel.y = a.vel.z = 0; a.face = this.yaw; a.yaw = this.yaw; a.stun = 0; }
  leave(): void { this.clear(); const i = this.run.actors.list.indexOf(this.actor); if (i >= 0) { this.run.scene.remove(this.actor.group); this.actor.dispose(); this.run.actors.list.splice(i, 1); } this.state = 'gone'; }

  private pose(a: Actor, dt: number): void {
    const j = a.joints, k = share(12 * (this.open ? 1.4 : 1), dt), w = this.walked * 1.15, v = clamp01(this.moved / 3), s = Math.sin(w) * v, st = this.state, t = this.t;
    const to = (q: Joint, r: number, x: number, y = 0, z = 0): void => { q.rotation.x += (q.r0.x + x - q.rotation.x) * r; q.rotation.y += (q.r0.y + y - q.rotation.y) * r; q.rotation.z += (q.r0.z + z - q.rotation.z) * r; };
    const lift = (q: Joint, r: number, y: number): void => { q.position.y += (q.p0.y + y * PX - q.position.y) * r; };
    let body = 0.06 + v * 0.12, armR = 0.35 - s * 0.35, armL = s * 0.5, hand = -0.3, twist = 0, low = Math.abs(Math.cos(w)) * v * 1.2, rate = k, out = 0.1;
    if (st === 'raise') { const e = easeOut(t / 0.5); body = 0.25 * e; armR = 2.9 * e; armL = 2.5 * e; hand = -1.1 * e; twist = 0.2 * e; } else if (st === 'down') { rate = share(44, dt); const b = smooth((t - 0.4) * 2.4); body = -0.55 * (1 - b); armR = 0.95 * (1 - b) + 0.3 * b; hand = -0.75 * (1 - b); armL = 0.8 * (1 - b); low = -3 * (1 - b); } else if (st === 'call') { const e = easeOut(t / 0.35); body = 0.2 * e; armL = 2.8 * e; armR = 0.4; } else if (st === 'point' || st === 'sweep') { body = -0.1; armR = 1.45; hand = -1.5; armL = -0.5; low = -1; } else if (st === 'aim') { const e = easeOut(t / 0.4); body = -0.3 * e; twist = -0.7 * e; armR = -0.6 * e; hand = 0.5; low = -3 * e; } else if (st === 'rush') { rate = share(40, dt); body = -0.6; twist = 0.3; armR = 1.5; hand = -1.4; armL = -0.8; } else if (st === 'rest') { const e = easeOut(t / 0.4); body = -0.45 * e; armR = 0.6 * e; armL = 0.5 * e; low = -3 * e + Math.sin(t * 5) * 0.4; } else if (st === 'turned') { body = 0.3 * Math.exp(-t * 1.5); armL = 1 * Math.exp(-t); armR = 0.8 * Math.exp(-t); out = 0.6 * Math.exp(-t); twist = Math.sin(t * 13) * 0.2 * Math.exp(-t * 2); } else if (st === 'shift') { const e = Math.sin(clamp01(t / 1.9) * 3.14); body = 0.35 * e; armR = 2.6 * e; armL = 2.6 * e; out = 0.5 * e; } else if (st === 'spent') { const e = smooth(t / 0.9); body = -0.35 * e; armR = 0.35 * e; armL = 0.35 * e; hand = -0.2; low = -13 * e; } else if (st === 'enter' && this.y > 0.5) { body = -0.2; armR = 2.6; hand = -1; armL = 0.8; }
    to(j.body, rate, body, twist, this.clang * 0.05); lift(j.body, rate, low);
    to(j.armR, rate, armR, 0, out); to(j.armL, rate, armL, 0, -out); to(j.hand, rate, hand);
    const kneel = st === 'spent' ? smooth(t / 0.9) : 0;
    to(j.legL, k, s * 0.7 + kneel * 1.5); to(j.legR, k, -s * 0.7 + kneel * 1.5); lift(j.legL, k, -kneel * 12); lift(j.legR, k, -kneel * 12);
    to(j.head, k, st === 'spent' || st === 'rest' ? -0.35 : 0.05, 0, Math.sin(a.age * 1.3) * 0.05); to(j.cloak, share(6, dt), -v * 0.35 - 0.05 + Math.sin(a.age * 2) * 0.04);
    j.hh.rotation.z = -this.hour / 12 * 6.283; j.mh.rotation.z = -this.hour * 6.283; j.heart.rotation.y += dt * (this.open ? 5 : 1.4); const beat = 1 + (this.open ? 0.12 * Math.sin(a.age * 11) : 0); j.heart.scale.setScalar(beat);
    // the armour: each piece has its hour, and flies there and back
    PIECES.forEach((n, i) => {
      const want = this.spent ? 0 : st === 'enter' ? 1 : smooth((this.hour - (BARE + i * 0.4)) / 0.3); // (open and shut follow the hour)
      const q = this.armour[i] = damp(this.armour[i], want, this.spent ? 3 : 9, dt), g = j[n] as Joint, o = 1 - q, side = n.endsWith('L') ? -1 : n.endsWith('R') ? 1 : 0;
      g.scale.setScalar(Math.max(0.001, q > 0.03 ? 1 - o * 0.45 : 0.001));
      g.position.set(g.p0.x + side * o * 1.6 + Math.sin(i * 2.1) * o * (side ? 0 : 0.8), g.p0.y + o * (n === 'helm' ? 1.7 : 0.5) - (this.spent ? o * 2.2 : 0), g.p0.z - o * (side ? 0.3 : 1.4));
      g.rotation.set(o * 2 * (i % 2 ? 1 : -1), 0, o * 2.4 * (side || 1));
    });
    const small = this.spent ? smooth((t - 1) / 0.6) : 0; j.owl.scale.setScalar(1 + small * 0.9); j.owl.position.z = j.owl.p0.z - small * 0.35;
  }
}
