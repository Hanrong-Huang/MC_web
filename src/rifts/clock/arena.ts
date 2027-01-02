// What the great face throws at you, and what becomes of it when time runs back.
// Everything here has a clock of its own that goes with the tower's time: weights
// that fall and rise, rings that run out and in, wheels that fly out and home,
// the great hands, the floor of the outer hours, and the shadows of blows that
// have been struck before. Only the Timekeeper himself is not in it (keeper.ts),
// and that is how he is beaten.

import { clamp01, reducedMotion, turnTo } from '../../engine/ease';
import { LIT, P, particles } from '../../engine/gfx/Particles';
import type { Run } from '../run/Run';
import type { RiftSfx } from '../audio';
import { CT } from './ids';
import { T as TILE, type Draw } from './draw';
import { faceBlock } from './map';
import type { Pack } from './foes';
import { ARENA, rnd, TOP } from './plan';
import { SIGN, type Sign, type Signs } from './signs';

/** What the things of the face do to him. */
export interface Him {
  readonly x: number; readonly z: number;
  /** nothing gets at him just now */
  readonly away: boolean;
  /** a little out of step: his guard is down for a moment */
  stagger(how: string, dmg: number): void;
  /** thrown: wide open for some seconds */
  thrown(how: string, dmg: number, secs: number): void;
}

export interface Weight { x: number; z: number; t: number; s: Sign | null; hit: boolean; up: number; kept: number; /** it was up again: whoever stands under it did not see it coming */ rose: boolean }
interface Ring { by: string; x: number; z: number; r: number; max: number; dmg: number; hit: boolean; s: Sign | null }
interface Cog { x: number; z: number; dx: number; dz: number; t: number; hit: boolean; back: boolean }
export interface Hands { kind: 'hand' | 'shears'; at: number; dir: 1 | -1; t: number; dur: number; s: Sign | null; s2: Sign | null; /** the hub: it turns with them */ hub: Sign | null; hit: number; gone: boolean; lag: number }
interface Slab { t: number; on: boolean; gone: number; y: number; was: number; home: boolean }
interface Shade { kind: 'slam' | 'swing'; x: number; z: number; yaw: number; bx: number; bz: number; r: number; t: number; s: Sign | null; done: boolean }

/** a weight strikes the floor after this long, and lies there so long */
const LAND = 1.15, LIES = 9;
/** the outer hours begin here; they tremble, fall, and are out of sight */
export const RIM = 12.6;
const SHAKE = 0.8, DEEP = 2.5, HOURS = Math.PI / 6;
const PLUNGE = 13;
/** how long before it lands a great hand is shown, in the tower's seconds */
export const HAND_WARN = 1.35, SHEAR_WARN = 1.25;
/** they reach whoever stands on their hub, or far round the face, only so much later */
export const HAND_ON = 0.9, SHEAR_ON = 1.9;
const HUB = 1.7;
const SHADE = 1.7;

/** Where all of it is, for the other games: the hands, the bell, the floor. */
export interface ArenaTold { h?: [Hands['kind'], number, 1 | -1, number, number]; b?: [number, number]; s: [number, number, number][] | 0 }
const r2 = (v: number): number => Math.round(v * 100) / 100;

export class Arena {
  readonly weights: Weight[] = [];
  readonly rings: Ring[] = [];
  readonly cogs: Cog[] = [];
  readonly shades: Shade[] = [];
  readonly slabs: Slab[] = Array.from({ length: 12 }, () => ({ t: 0, on: false, gone: 0, y: 0, was: 0, home: false }));
  hands: Hands | null = null;
  /** the outer hours are loose: they are slabs now, not floor */
  loose = false;
  /** the bell is ringing the floor away: seconds of it, and how much of the floor had gone at most */
  bell: { t: number; most: number; s: Sign | null; hurt: number; hits: number } | null = null;
  /** what got at him, by name (tests) */
  readonly did: Record<string, number> = {};
  private cut = -1; private beat = 0; private whole = true;

  constructor(private run: Run, private pack: Pack, private signs: Signs, private him: Him) {}

  private sfx(n: RiftSfx, x: number, z: number, pitch = 0, vol = 1): void { this.run.sfx(n, { x, y: TOP + 1, z, pitch, vol }); }
  private hurt(id: string, dmg: number, x: number, z: number, push: number): boolean { if (this.run.party && this.run.player.pos.y < TOP - 9) return false; return this.pack.strike(dmg, x, z, push, id); }

  // --- what he calls up ------------------------------------------------------------------------------

  weight(x: number, z: number, late = 0): void { const s = this.signs.get(SIGN.DISC, x, z, 2.3); this.weights.push({ x, z, t: -late, s, hit: false, up: 40, kept: 0, rose: false }); }
  ring(x: number, z: number, max: number, dmg: number, by = 'round'): void { const s = this.signs.get(SIGN.RING, x, z, 1); if (s) s.k = dmg ? 0.6 : 0; this.rings.push({ x, z, by, r: 1, max, dmg, hit: !dmg, s }); }
  cog(x: number, z: number, dx: number, dz: number): void { this.cogs.push({ x, z, dx, dz, t: 0, hit: false, back: false }); }
  hand(at: number, dir: 1 | -1, dur: number): void { this.hands = { kind: 'hand', at, dir, t: -HAND_WARN, dur, s: this.lane(at), s2: null, hub: this.signs.get(SIGN.DISC, 0, 0, HUB), hit: 0, gone: false, lag: 0.55 }; }
  shears(at: number, dur: number): void { this.hands = { kind: 'shears', at, dir: 1, t: -SHEAR_WARN, dur, s: this.lane(at + Math.PI - 0.2), s2: this.lane(at + Math.PI + 0.2), hub: this.signs.get(SIGN.DISC, 0, 0, HUB), hit: 0, gone: false, lag: 0 }; }
  private lane(a: number): Sign | null { const r = ARENA / 2, s = this.signs.get(SIGN.LANE, Math.sin(a) * r, -Math.cos(a) * r, 0.9, r, Math.atan2(Math.sin(a), -Math.cos(a))); if (s) s.a = 2.95; return s; }
  /** He struck here. A moment later he strikes here once more: it is still in the air. */
  shade(kind: Shade['kind'], x: number, z: number, yaw: number, bx: number, bz: number, r: number, after = SHADE): void { this.shades.push({ kind, x, z, yaw, bx, bz, r, t: -after, s: null, done: false }); }
  startBell(from: number): void {
    const s = this.signs.get(SIGN.DISC, 0, 0, RIM - 0.2); if (s) s.a = 2.6;
    this.bell = { t: 0, most: 0, s, hurt: 0, hits: 0 };
    for (let i = 0; i < 12; i++) this.drop((from + 1 + i) % 12, 0.35 + i * 0.13);
  }
  /** An hour of the floor breaks loose. */
  drop(i: number, after = 0): void { const b = this.slabs[i]; if (!this.loose || b.on) return; b.on = true; b.home = false; b.t = -after; b.gone = 0; if (!after) this.sfx('crack', ...this.mid(i), 0, 0.7); }
  mid(i: number, r = 15.8): [number, number] { return [Math.sin(i * HOURS) * r, -Math.cos(i * HOURS) * r]; }
  hour(x: number, z: number): number { return ((Math.round(Math.atan2(x, -z) / HOURS) % 12) + 12) % 12; }

  // --- the floor --------------------------------------------------------------------------------------

  /** how high the floor lies here: 0 where it is whole, -40 where there is none */
  level(x: number, z: number): number { const r = Math.hypot(x, z); return !this.loose || r < RIM || r > ARENA + 1.6 ? 0 : this.slabs[this.hour(x, z)].y; }
  /** ground that bears: whoever steps here stays up */
  firm(x: number, z: number): boolean { return this.level(x, z) > -0.35; }
  /** hours of the floor that are down */
  get fallen(): number { let n = 0; for (const b of this.slabs) if (b.y < -0.5) n++; return n; }

  /** The outer hours part from the rest (or grow together again): the blocks go, one hour every third frame. */
  part(on: boolean, now = false): void {
    if (on === this.loose && this.cut < 0) return;
    this.loose = on; this.cut = 0;
    if (now) while (this.cut >= 0) this.carve();
  }
  private carve(): void {
    const w = this.run.world, i = this.cut, E = 20.6;
    for (let x = -21; x <= 20; x++) for (let z = -21; z <= 20; z++) {
      const cx = x + 0.5, cz = z + 0.5, r = Math.hypot(cx, cz);
      if (r < RIM || r >= E || this.hour(cx, cz) !== i) continue;
      w.setBlock(x, TOP - 1, z, this.loose ? 0 : faceBlock(cx, cz, r)); w.setBlock(x, TOP - 2, z, this.loose ? 0 : CT.DIAL_DARK);
    }
    this.whole = false;
    if (++this.cut >= 12) { this.cut = -1; this.whole = !this.loose; }
  }

  // --- friends -----------------------------------------------------------------------------------------

  tell(): ArenaTold {
    const h = this.hands, b = this.bell;
    return { ...(h && !h.gone ? { h: [h.kind, r2(h.at), h.dir, r2(h.t), h.dur] as ArenaTold['h'] } : {}), ...(b ? { b: [r2(b.t), b.most] as [number, number] } : {}), s: this.slabs.some((q) => q.on) ? this.slabs.map((q) => [q.on ? 1 : 0, r2(q.t), q.home ? 1 : 0]) : 0 };
  }
  /** (small differences are only the way the word came) */
  take(q: ArenaTold): void {
    const h = this.hands;
    if (q.h && !h) { if (q.h[3] < 0.3) { if (q.h[0] === 'hand') this.hand(q.h[1], q.h[2], q.h[4]); else this.shears(q.h[1], q.h[4]); this.hands!.t = q.h[3]; } } else if (q.h && h && !h.gone && Math.abs(h.t - q.h[3]) > 0.3) h.t = q.h[3];
    if (q.b && this.bell) { this.bell.most = Math.max(this.bell.most, q.b[1]); if (Math.abs(this.bell.t - q.b[0]) > 0.3) this.bell.t = q.b[0]; }
    if (this.loose && q.s) q.s.forEach(([on, t, home], i) => { const b = this.slabs[i]; if (!!on !== b.on && Math.abs(t) > 0.4) { b.on = !!on; b.t = t; b.gone = 0; } if (b.on && on) { b.home = !!home; if (Math.abs(b.t - t) > 0.3) b.t = t; } });
  }
  /** Whoever leads saw it get at him: so it is spent here too. */
  got(how: string): void {
    const h = this.hands;
    if (h && h.kind === how) h.gone = true;
    if (how === 'bell' && this.bell) { for (const q of this.slabs) { q.on = false; q.y = 0; } this.endBell(); }
  }

  // --- each frame ------------------------------------------------------------------------------------

  /** `step`: seconds gone by in the tower (< 0: back). */
  update(step: number, dt: number): void {
    if (this.cut >= 0 && this.beat++ % 3 === 0) this.carve();
    this.busy = true;
    this.fallings(step, dt); this.running(step); this.flying(step, dt); this.turning(step, dt); this.floor(step, dt); this.ringing(step, dt); this.again(step);
    this.busy = false;
    if (this.late) { const all = this.late > 1; this.late = 0; this.clear(all); }
  }

  private fallings(step: number, dt: number): void {
    const p = this.run.player, me = this.him;
    for (let i = this.weights.length - 1; i >= 0; i--) {
      const w = this.weights[i], was = w.t;
      w.t += step;
      if (step < 0 && was >= LAND - 0.5) w.t = Math.max(w.t, LAND - 0.5); // (it hangs there, up on its chain, as long as you hold it)
      const q = LAND - w.t; w.up = q <= 0 ? 0 : q <= 0.5 ? 34 * q * q : 8.5 + (q - 0.5) * 46;
      if (was < LAND && w.t >= LAND) {
        this.sfx('slam', w.x, w.z, 1, 0.8); this.dust(w.x, w.z, 14, 5); this.run.shake(0.2, 0.12);
        if (Math.hypot(p.pos.x - w.x, p.pos.z - w.z) < 2.1 && p.pos.y - TOP < 2) this.hurt('hours', 4, w.x, w.z, 7);
        if (w.rose && !me.away && Math.hypot(me.x - w.x, me.z - w.z) < 2.9) { this.done('weight'); w.kept = LIES; me.thrown('weight', 45, 4.6); }
        if (this.loose && Math.hypot(w.x, w.z) > RIM) this.drop(this.hour(w.x, w.z));
      }
      if (was >= LAND && w.t < LAND) w.rose = true;
      if (was >= LAND && w.t < LAND) this.sfx('turnBack', w.x, w.z, 4, 0.5);
      if (step > 0 && w.t > LAND) w.kept += dt;
      // (its sign is given back once it lies there: another blow may have it by now)
      const over = w.t < LAND && w.t > -0.05;
      if (over && !w.s) w.s = this.signs.get(SIGN.DISC, w.x, w.z, 2.3); else if (!over && w.s) { w.s.on = false; w.s = null; }
      if (w.s) w.s.k = clamp01(w.t / LAND);
      if (w.kept > LIES) { if (w.s) w.s.on = false; this.weights.splice(i, 1); this.dust(w.x, w.z, 8, 2); continue; }
      // something to walk round while it lies there
      if (w.up < 1.6 && w.t >= LAND && p.pos.y > TOP - 3) { const dx = p.pos.x - w.x, dz = p.pos.z - w.z, l = Math.hypot(dx, dz) || 1; if (l < 1.45 && p.pos.y - TOP < 2.2) { p.pos.x += dx / l * (1.45 - l); p.pos.z += dz / l * (1.45 - l); } }
    }
  }

  private running(step: number): void {
    const p = this.run.player, me = this.him;
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const q = this.rings[i];
      q.r += step * 8.6;
      if (q.s) { q.s.rx = q.s.rz = Math.max(0.1, q.r); q.s.a = clamp01((q.max - q.r) / 2); }
      if (step > 0 && !q.hit && Math.abs(Math.hypot(p.pos.x - q.x, p.pos.z - q.z) - q.r) < 0.55 && p.pos.y - TOP < 0.5) { q.hit = true; this.hurt(q.by, q.dmg, q.x, q.z, 5); }
      const home = q.r < 0.7 && step < 0;
      if (home && q.dmg && !me.away && Math.hypot(me.x - q.x, me.z - q.z) < 5.5) { this.done('ring'); me.stagger('ring', 16); }
      if (home || q.r >= q.max) { if (q.s) q.s.on = false; this.rings.splice(i, 1); }
    }
  }

  private flying(step: number, dt: number): void {
    const p = this.run.player, me = this.him;
    for (let i = this.cogs.length - 1; i >= 0; i--) {
      const q = this.cogs[i];
      q.t += step; q.back = step < 0;
      const d = q.t * 15, k = clamp01(q.t / 0.55);
      if (step < 0) { q.x += (me.x - q.x) * (1 - k); q.z += (me.z - q.z) * (1 - k); } // (it finds him, wherever he has gone)
      const x = q.x + q.dx * d, z = q.z + q.dz * d;
      if (step > 0 && !q.hit && Math.hypot(p.pos.x - x, p.pos.z - z) < 1.15 && p.pos.y - TOP < 1.25) { q.hit = true; this.hurt('cog', 3, x - q.dx, z - q.dz, 6); this.sfx('cog', x, z); }
      if (q.t < 0.06 && step < 0) { this.cogs.splice(i, 1); if (!me.away) { this.done('cog'); me.stagger('cog', 24); this.sfx('cog', me.x, me.z, 2); } continue; }
      if (q.t > 2.8) this.cogs.splice(i, 1);
      if (particles.room(0.6) && Math.random() < dt * 30) particles.add({ kind: P.PIXEL, x, y: TOP + 0.8, z, vx: (Math.random() - 0.5) * 4, vy: Math.random() * 3, vz: (Math.random() - 0.5) * 4, life: 0.3, size: 0.044, grow: 0.02, r: q.back ? 0.5 : 1, g: 0.675, b: q.back ? 1 : 0.35, lit: LIT.SELF, grav: 9, outT: 0.15 });
    }
  }

  /** where the hands are: one angle, or two */
  angles(h: Hands): [number, number | null] {
    if (h.kind === 'hand') { const k = clamp01(h.t / h.dur); return [h.at + h.dir * 6.2832 * 1.04 * (k < 0.15 ? k * k / 0.3 : k - 0.075) / 0.925, null]; }
    const k = clamp01(h.t / h.dur), open = (Math.PI - 0.2) * (1 - k ** 1.25) + 0.02;
    return [h.at + open, h.at - open];
  }
  private unhand(): void { for (const s of [this.hands?.s, this.hands?.s2, this.hands?.hub]) if (s) s.on = false; this.hands = null; }
  private turning(step: number, dt: number): void {
    const h = this.hands, p = this.run.player, me = this.him;
    if (!h) return;
    const run = this.run, was = h.t, [a0] = this.angles(h);
    // (he leans against the second pair of hands himself: they go back slowly)
    h.t += step * (step < 0 && h.kind === 'shears' ? 0.72 : 1);
    if (h.t < 0 && was >= 0) h.t = 0;
    const warn = h.kind === 'hand' ? HAND_WARN : SHEAR_WARN;
    const on = h.kind === 'hand' ? HAND_ON : SHEAR_ON;
    if (h.t < on && !h.gone) { h.hub ??= this.signs.get(SIGN.DISC, 0, 0, HUB); if (h.hub) h.hub.k = clamp01((h.t + warn) / (on + warn)); } else if (h.hub) { h.hub.on = false; h.hub = null; } // (time run back brings it back too)
    if (h.t < 0) { const k = 1 + h.t / warn; for (const s of [h.s, h.s2]) if (s) s.k = k; if (h.t < -warn) h.t = -warn; return; }
    if (was < 0) { for (const s of [h.s, h.s2]) if (s) s.on = false; h.s = h.s2 = null; this.sfx('hand', 0, 0); this.sfx('slam', 0, 0, 3, 0.6); run.shake(0.3, 0.14); }
    const [a, b] = this.angles(h), pa = Math.atan2(p.pos.x, -p.pos.z), r = Math.hypot(p.pos.x, p.pos.z);
    h.hit = Math.max(0, h.hit - dt);
    if (h.kind === 'hand') {
      // (its hub turns with it: nobody stands there)
      if (step > 0 && h.hit <= 0 && h.t > 0.12) { const d = r < HUB ? (h.t > on ? 0 : 9) : turnTo(a, pa) * h.dir; if (d > -0.5 && d < 1.0 / Math.max(3, r) + 0.03) { h.hit = 0.26; if (this.hurt('hand', 5, p.pos.x - Math.cos(a) * 2 * h.dir, p.pos.z - Math.sin(a) * 2 * h.dir, 9)) h.hit = 9; } }
      // he comes along behind it. Swung back, it finds him (also where it began, if he is about there)
      if (h.t > 0.45) h.lag = 1;
      const ha = Math.atan2(me.x, -me.z);
      if (step < 0 && !h.gone && Math.hypot(me.x, me.z) > 2) { const d0 = turnTo(a0, ha) * h.dir, d = turnTo(a, ha) * h.dir; if (d0 < 0.05 && d >= -0.12 || Math.abs(d) < 0.12 || h.t <= 0.02 && was > 0 && h.lag >= 1 && Math.abs(d) < 0.9) { h.gone = true; this.done('hand'); me.thrown('hand', 70, 5.4); } }
      if (h.t >= h.dur || h.gone && step >= 0) this.unhand();
      return;
    }
    const open = Math.abs(turnTo(h.at, a));
    if (step > 0 && h.hit <= 0 && h.t > 0.12) { const d = Math.abs(turnTo(h.at, pa)); if (r < HUB ? h.t > on : Math.abs(d - open) < 1.1 / Math.max(3, r) || (open < 0.12 && d < 0.3)) { h.hit = 0.26; if (this.hurt('shears', 6, p.pos.x + (d ? Math.sin(h.at + Math.PI) : 0), p.pos.z - Math.cos(h.at + Math.PI), 9)) h.hit = 9; } }
    if (step < 0 && h.t <= 0.05 && was > 0.25 * 0 && !h.gone && h.lag > 0) { h.gone = true; this.done('shears'); me.thrown('shears', 90, 5.8); }
    if (h.t > 0.45) h.lag = 1; // (they have to have come some way)
    if (h.t >= h.dur) { if (was < h.dur) { const x = Math.sin(h.at) * 12, z = -Math.cos(h.at) * 12; this.sfx('impact', x, z); run.shake(0.5, 0.25); } this.unhand(); } else if (h.gone && step >= 0) this.unhand();
    void b;
  }

  private floor(step: number, dt: number): void {
    for (let i = 0; i < 12; i++) {
      const b = this.slabs[i]; b.was = b.y;
      if (!b.on) { b.y = 0; continue; }
      const t0 = b.t;
      b.t += step; if (b.home) b.t -= dt * 2.4;
      if (step > 0 && t0 < 0 && b.t >= 0) this.sfx('crack', ...this.mid(i), 2, 0.5);
      if (b.t > DEEP) { b.t = DEEP; b.gone += dt; if (b.gone > 7) b.home = true; }
      if (b.t <= 0 && t0 > 0) { if (b.home) b.on = false; else b.t = step < 0 ? 0 : b.t; this.sfx('slam', ...this.mid(i), 5, 0.45); if (!reducedMotion()) this.run.shake(0.1, 0.07); }
      const f = Math.max(0, b.t - SHAKE); b.y = b.on ? -PLUNGE * f * f : 0;
    }
  }

  private ringing(step: number, dt: number): void {
    const b = this.bell, p = this.run.player;
    if (!b) return;
    b.t = Math.max(0, b.t + step); b.most = Math.max(b.most, this.fallen); b.hurt = Math.max(0, b.hurt - dt);
    const hot = clamp01((b.t - 1.9) / 0.4);
    if (b.s) b.s.k = clamp01(b.t / 2.1);
    if (hot >= 1 && step > 0 && b.hurt <= 0 && Math.hypot(p.pos.x, p.pos.z) < RIM + 0.5 && p.pos.y > TOP - 1.2) { const h = this.hurt('bell', b.hits ? 3 : 4, 0, 0, 13); b.hurt = 0.8; if (h) b.hits++; }
    if (hot > 0 && particles.room(0.5)) for (let i = 0; i < 2; i++) { const u = Math.random() * 6.28, r = Math.sqrt(Math.random()) * RIM; particles.add({ kind: P.PIXEL, x: Math.sin(u) * r, y: TOP + 0.1, z: Math.cos(u) * r, vx: 0, vy: 3 + Math.random() * 3, vz: 0, life: 0.5, size: 0.08, grow: 0.02, r: 0.675, g: 0.36, b: 0.8, lit: LIT.SELF, outT: 0.3 }); }
    // every hour back in its place: the stroke he put all his weight in never fell. The more of
    // the floor had gone by then, the harder he is thrown; the very start of it only trips him
    if (step < 0 && this.slabs.every((q) => !q.on || q.t <= 0)) {
      for (const q of this.slabs) { q.on = false; q.y = 0; }
      this.endBell(); this.done('bell'); this.sfx('impact', 0, 0); this.run.shake(0.6, 0.3); this.dust(0, 0, 30, 11);
      if (!this.him.away) { if (b.most >= 5) this.him.thrown('bell', 36, 5.6); else this.him.stagger('bell', 14 + b.most * 3); }
    } else if (b.t > 5.2) this.endBell();
  }
  /** Somebody went down with the floor: that was the price of it. It is over, and the floor comes back. */
  mercy(told = false): void { if (!this.bell) return; if (!told) this.run.party?.level('mercy'); this.endBell(); for (const q of this.slabs) if (q.on) { if (q.t > 0) q.home = true; else { q.on = false; q.y = 0; } } } // (what had not broken loose yet stays where it is)
  private endBell(): void { if (this.bell?.s) this.bell.s.on = false; this.bell = null; }

  /** The shadows of his blows: they fall a second time, on whoever is there, him as well. */
  private again(step: number): void {
    const p = this.run.player, me = this.him;
    for (let i = this.shades.length - 1; i >= 0; i--) {
      const q = this.shades[i], was = q.t;
      q.t = Math.max(-SHADE, q.t + step);
      if (q.t > -1 && !q.s && !q.done) { q.s = this.signs.get(SIGN.DISC, q.bx, q.bz, q.r); }
      if (q.s && q.t >= 0) { q.s.on = false; q.s = null; }
      if (q.s) { q.s.on = q.t < 0; q.s.k = clamp01(1 + q.t); q.s.a = 0.8; }
      if (was < 0 && q.t >= 0) {
        q.done = true;
        this.sfx('impact', q.bx, q.bz, 4, 0.7); this.dust(q.bx, q.bz, 16, 6); this.run.shake(0.25, 0.14);
        if (Math.hypot(p.pos.x - q.bx, p.pos.z - q.bz) < q.r && p.pos.y - TOP < 1.4) this.hurt('again', 3, q.x, q.z, 7);
        if (!me.away && Math.hypot(me.x - q.bx, me.z - q.bz) < q.r + 0.7) { this.done('again'); me.stagger('again', 36); }
      }
      if (q.t > 0.35) { if (q.s) q.s.on = false; this.shades.splice(i, 1); }
    }
  }
  private busy = false; private late = 0;
  private done(what: string): void { this.did[what] = (this.did[what] ?? 0) + 1; }

  /** A new stage, or the end: nothing hangs in the air any more. */
  clear(floor = false): void {
    if (this.busy) { this.late = Math.max(this.late, floor ? 2 : 1); return; } // (one of them just did it: once all have been gone through)
    for (const w of this.weights) if (w.s) w.s.on = false; for (const q of this.rings) if (q.s) q.s.on = false; for (const q of this.shades) if (q.s) q.s.on = false;
    this.unhand();
    this.weights.length = this.rings.length = this.cogs.length = this.shades.length = 0; this.endBell();
    if (floor) for (const b of this.slabs) { b.on = false; b.y = b.was = b.t = 0; }
  }
  dust(x: number, z: number, n: number, v: number): void { if (n >= 14) this.run.level.manner.quake(x, TOP, z, 1, v * 0.5); for (let i = 0, c = particles.amount(n); i < c; i++) { const u = i / c * 6.28; particles.add({ kind: P.PUFF, x: x + Math.cos(u) * 0.8, y: TOP + 0.3, z: z + Math.sin(u) * 0.8, vx: Math.cos(u) * v, vy: 0.6, vz: Math.sin(u) * v, life: 0.6, size: 0.4, grow: 1.3, r: 0.6, g: 0.6, b: 0.62, a: 0.4, drag: 3, outT: 0.45 }); } }

  // --- drawing -----------------------------------------------------------------------------------------

  draw(d: Draw, cold: number): void {
    d.plain(); d.light = 0.9;
    for (const w of this.weights) if (w.up < 26) {
      const y = TOP + 1.15 + w.up, sink = clamp01((w.kept - LIES + 0.6) / 0.6) * 2.4, hung = w.up > 1 && cold > 0.1;
      d.glowing = hung ? 0.25 : 0; d.at(TILE.brass, w.x, y - sink, w.z, 1, 0, 2, 2.3, 2); d.at(TILE.brass_old, w.x, y + 1.35 - sink, w.z, 1, 0, 1.2, 0.5, 1.2); d.at(TILE.iron, w.x, y - 0.6 - sink, w.z, 1, 0, 2.1, 0.3, 2.1); d.glowing = 0;
      d.at(TILE.iron, w.x, y + 1.6 + 3 - sink, w.z, 1, 0, 0.16, 6, 0.16);
      if (hung) d.glow(w.x, y, w.z, 2.6, 0.2, 0.4, 0.8);
    }
    for (const q of this.cogs) {
      const x = q.x + q.dx * q.t * 15, z = q.z + q.dz * q.t * 15, c = q.back ? 1 : 0;
      d.plain(); d.glowing = 0.3; d.tint(1 - 0.4 * c, 1, 1 + 0.6 * c); d.flat(TILE.brass, x, TOP + 0.85, z, 1.15, 0.36, q.t * 19); d.plain(); d.glow(x, TOP + 0.9, z, 1.9, 0.9 - 0.6 * c, 0.4 + 0.2 * c, 0.1 + c);
    }
    if (this.hands && this.hands.t >= 0) { const h = this.hands, [a, b] = this.angles(h); this.blade(d, a, h.kind === 'hand' ? h.dir : -1, cold); if (b !== null) this.blade(d, b, 1, cold); d.plain(); d.flat(TILE.brass, 0, TOP + 1.2, 0, 2.3, 2.2, a); }
    for (const q of this.shades) { // him, a moment ago
      const k = clamp01((q.t + SHADE) * 3) * (q.t > 0 ? 1 - q.t / 0.35 : 1), sn = -Math.sin(q.yaw), cs = -Math.cos(q.yaw), up = clamp01(1 + q.t * 1.6), y = TOP;
      d.plain(); d.glowing = 1; d.tint(0.16 * k, 0.34 * k, 0.62 * k);
      d.at(TILE.glow, q.x, y + 2.6, q.z, cs, -sn, 1.3, 2.6, 0.12); d.at(TILE.glow, q.x, y + 4.5, q.z, cs, -sn, 1.1, 1.1, 0.12); for (const u of [-0.45, 0.45]) d.at(TILE.glow, q.x + cs * u, y + 0.65, q.z - sn * u, cs, -sn, 0.42, 1.3, 0.12);
      const l = Math.hypot(q.bx - q.x, q.bz - q.z) || 1, ux = (q.bx - q.x) / l, uz = (q.bz - q.z) / l; // (the hand he struck with)
      d.at(TILE.glow, q.x + ux * 1.9, y + 0.5 + up * 4.4 * (q.t < 0 ? 1 : 0), q.z + uz * 1.9, ux, uz, 4.6, 0.5, 0.3, q.t < 0 ? up * 0.7 : -0.1); d.plain();
      d.glow(q.x, y + 2.6, q.z, 2.6, 0.1 * k, 0.24 * k, 0.5 * k);
    }
    if (this.loose || !this.whole) this.hours(d);
  }
  /** One great hand: as high as he is, a wall of iron with a wake of light. */
  private blade(d: Draw, a: number, dir: number, cold: number): void {
    const ux = Math.sin(a), uz = -Math.cos(a), nx = -uz * dir, nz = ux * dir, c = cold;
    d.plain(); d.light = 1; d.at(TILE.iron, ux * 9.2, TOP + 1.25, uz * 9.2, ux, uz, 15.6, 2.3, 0.55); d.at(TILE.brass, ux * 14.2, TOP + 1.3, uz * 14.2, ux, uz, 3.6, 2.7, 1); d.at(TILE.brass_old, ux * 17.7, TOP + 1.2, uz * 17.7, ux, uz, 2, 2, 0.6); d.at(TILE.brass, ux * 9.2, TOP + 2.45, uz * 9.2, ux, uz, 15.8, 0.24, 0.8);
    d.glowing = 1; d.tint(0.75 - 0.4 * c, 0.3 + 0.4 * c, 1.3); d.at(TILE.glow, ux * 9.8 + nx * 0.32, TOP + 1.2, uz * 9.8 + nz * 0.32, ux, uz, 17, 0.2, 0.08); d.at(TILE.glow, ux * 9.8 + nx * 0.32, TOP + 0.4, uz * 9.8 + nz * 0.32, ux, uz, 17, 0.14, 0.08);
    for (let i = 0; i < 6; i++) { // (the light it draws behind it)
      const q = a - dir * (0.05 + i * 0.085), k = (1 - i / 6) * 0.26, sn = Math.sin(q), cs = -Math.cos(q); d.tint(0.5 * k, 0.2 * k + 0.2 * c * k, k);
      for (const [r, l, w] of [[5.5, 6, 0.66], [11.4, 6, 1.12], [16.6, 4.6, 1.55]] as const) d.at(TILE.glow, sn * r, TOP + 0.05 + i * 0.004, cs * r, sn, cs, l, 0.04, w);
    }
    d.plain(); for (let j = 4; j < 19; j += 3) d.glow(ux * j + nx * 0.5, TOP + 1.2, uz * j + nz * 0.5, 1.5, 0.28, 0.12 + 0.12 * c, 0.6);
  }
  /** The outer hours, each a slab of its own. */
  private hours(d: Draw): void {
    for (let i = 0; i < 12; i++) {
      const b = this.slabs[i];
      if (this.cut >= 0 ? (this.loose ? i >= this.cut : i < this.cut) : !this.loose) continue;
      if (b.y < -36) continue;
      const a = i * HOURS, sn = Math.sin(a), cs = -Math.cos(a), shake = b.on && b.t > 0 && b.t < SHAKE ? b.t / SHAKE : 0, j = shake * 0.07, y = TOP + b.y + (rnd(i, Math.floor(b.t * 60), 3) - 0.5) * j, tilt = b.on ? Math.min(0.5, -b.y * 0.05) * (i % 2 ? 1 : -1) : 0, big = i % 3 === 0;
      d.plain(); d.light = 0.72 + 0.28 * Math.max(0, 1 + b.y / 12); d.tint(0.9, 1, 1.22);
      for (const [r, w, dd] of [[13.75, 6.75, 2.2], [15.9, 7.85, 2.2], [18.05, 8.95, 2.2]] as const) d.at(TILE.dial_dark, sn * r, y - 0.5, cs * r, -cs, sn, w, 0.98, dd, tilt);
      d.at(TILE.brass, sn * 19.6, y - 0.42, cs * 19.6, -cs, sn, 9.9, 0.98, 1, tilt); d.at(TILE.brass_old, sn * 12.7, y - 0.44, cs * 12.7, -cs, sn, 6.4, 0.98, 0.22, tilt);
      d.at(TILE.dial, sn * 15.6, y + 0.015, cs * 15.6, -cs, sn, big ? 1.7 : 0.8, 0.04, 3.4, tilt); d.at(TILE.iron, sn * 16, y - 1.3, cs * 16, -cs, sn, 5, 0.8, 4, tilt);
      if (shake > 0) { d.glowing = 1; d.tint(1.2 * shake, 0.42 * shake, 0.1 * shake); d.at(TILE.glow, sn * 12.9, y + 0.03, cs * 12.9, -cs, sn, 6.2, 0.05, 0.16); d.at(TILE.glow, sn * 18.9, y + 0.03, cs * 18.9, -cs, sn, 9, 0.05, 0.16); d.plain(); }
    }
  }
}
