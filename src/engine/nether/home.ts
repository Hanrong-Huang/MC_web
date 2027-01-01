// The fire carried home. With all five places well the sea draws back and stays back, and
// on the old road, at its lowest, the last of the fire still glows. Take it up, carry it
// along the road to the cold pit where you first came out, set it down and cover it with
// ash, so that it lasts the night. Nothing hunts you on the way and nothing hurries you.
// Then it is quiet for three seconds, the land breathes out, the sea comes in, and the
// name on the stone can be read.

import { m, type Msg } from '../../i18n';
import type { AudioEngine } from '../Audio';
import { B } from '../Blocks';
import { CX, CZ } from '../Chunk';
import type { Entity, MobKind } from '../EntityManager';
import { LIT, P, particles } from '../gfx/Particles';
import { type Lead, type Part } from './guide';
import { DRY_Y, N, type Place } from './ids';
import type { LandGen } from './LandGen';
import { heap, lowOf, type Pit, PIT_Y, pitOf, restAt } from './pit';
import { NameStone } from './stone';
import { TIDE_LOW } from './tide';
import type { LandHost } from './TideLand';

const { atan2, cos, floor, hypot, max, min, random, sin, PI } = Math;
type V3 = { x: number; y: number; z: number };
export interface HomeSave { ok?: 1; at?: [number, number, number]; pit?: 1; told?: 1 }

/** seconds of quiet; when the land begins to breathe out, when the name is alight, when it is over */
const HUSH = 3, NAMED = 8.5, SAID = 12, OVER = 20;

export class Home {
  /** done, once and for all */
  private ok = false;
  private told = false;
  /** where the fire lies, when it isn't in your hands: where it was found, or where it was lost */
  private at: V3 | null = null;
  private inPit = false;
  private carried = false;
  private last: V3 | null = null;
  /** seconds into the end; -1 before */
  private t = -1;
  /** what falls off it then is nothing */
  private stray = 0;
  private lookT = 0; private stepT = 0; private wave = 0;
  private busy = false;
  private turning = false;
  private escort: { e: Entity; side: number; back: number }[] = [];
  private pit: Pit | null = null;
  private stone: NameStone | null = null;
  tell: (text: string) => void = () => {};
  named: (name: string) => void = () => {};
  onDone: (() => void) | null = null;

  constructor(private h: LandHost, private g: LandGen, private well: () => boolean) {
    this.find();
    if (h.online) this.ok = true; // (with others the land is well, and so is its fire)
  }
  /** (the road is laid only once it is known where you come out) */
  private find(): void {
    if (this.pit || !(this.pit = pitOf(this.g))) return;
    this.stone = new NameStone(this.h.renderer.scene, this.pit);
  }
  save(): HomeSave | undefined {
    if (this.ok) return { ok: 1 };
    const at = this.carried ? this.last : this.at;
    return this.told ? { told: 1, ...(at ? { at: [floor(at.x), floor(at.y), floor(at.z)] } : {}), ...(this.inPit ? { pit: 1 } : {}) } : undefined;
  }
  load(s: HomeSave | undefined): void {
    this.ok = !!s?.ok || !!this.h.online; this.told = !!s?.told; this.inPit = !!s?.pit && !s.ok; this.t = -1; this.carried = false;
    this.at = Array.isArray(s?.at) && s!.at.every(Number.isFinite) ? { x: s!.at[0], y: s!.at[1], z: s!.at[2] } : null;
  }
  get done(): boolean { return this.ok; }
  get phase(): string { return this.t >= 0 ? 'end' : !this.on ? '' : this.inPit ? 'cover' : this.carried ? 'carry' : 'fetch'; }
  /** Has it begun? */
  get begun(): boolean { return this.told; }
  /** Is it time for it? */
  get on(): boolean { return !this.ok && !!this.pit && this.well(); }
  /** How fast the tide runs meanwhile: it goes out, and waits. At the end it comes home. */
  get haste(): number {
    const p = this.h.world.tide?.phase;
    if (this.t >= 0) return this.t < HUSH ? 0 : p === 'high' ? 1 : 4;
    return p === 'low' ? 0 : 14;
  }
  /** Nothing has a mind to hurt you while you are about it. */
  get calm(): boolean { return this.t >= 0 || (this.on && (this.carried || this.inPit)); }

  // --- what it asks for --------------------------------------------------------------------

  readonly part: Part = {
    place: 'home' as Place, bit: 0, first: '', hue: [1, 0.66, 0.3], afar: true,
    last: m('It sleeps, the way it used to'), full: m('The fire is home'),
    lead: (p): Lead | null => {
      if (!this.on || !this.pit) return null;
      const q = this.pit, count = (n: number): Msg => m('Step {n}/{of}', { n, of: 3 }), mid = { x: q.x, y: PIT_Y, z: q.z }, by = (o: V3): number => hypot(o.x - p.x, o.z - p.z);
      if (this.t >= 0) return { id: this.t < HUSH ? 'hush' : this.t < SAID ? 'up' : 'name', text: this.t < HUSH ? m('Listen now') : this.t < SAID ? m('It breathes') : m('Its name is the Heart'), at: null, near: 0, done: 3, count: count(3), look: this.t > HUSH && this.t < OVER - 4 ? { x: q.sx, y: PIT_Y + 2, z: q.sz } : undefined };
      if (this.inPit) {
        const ash = this.h.player.inventory.count(N.ASH_SOIL) > 0;
        if (ash) return { id: 'cover', text: m('Cover the fire with the ash, so that it lasts the night'), at: mid, near: 4, done: 3, count: count(3), cells: [mid] };
        const lies = this.h.entities.entities.find((d) => d.kind === 'drop' && !d.dead && d.itemId === N.ASH_SOIL && hypot(d.pos.x - q.x, d.pos.z - q.z) < 14);
        if (lies) return { id: 'pickash', text: m('Pick it up'), at: { x: floor(lies.pos.x), y: floor(lies.pos.y), z: floor(lies.pos.z) }, near: 1.5, done: 2, count: count(3) };
        const w = this.h.world, l = heap(q).map(([x, y, z]) => ({ x, y, z })).filter((c) => w.getBlock(c.x, c.y, c.z) === N.ASH_SOIL && w.getBlock(c.x, c.y + 1, c.z) !== N.ASH_SOIL);
        const c = l.sort((a, b) => by(a) - by(b))[0] ?? { x: q.x + (q.az ? 1 : 0), y: PIT_Y - 1, z: q.z + (q.az ? 0 : 1) };
        return { id: 'ash', text: m('Dig up a handful of ash beside the pit'), at: c, near: 3, done: 2, count: count(3), cells: [c] };
      }
      if (this.carried || this.h.player.inventory.count(N.LAST_FIRE) > 0) return by(mid) < 7 ? { id: 'set', text: m('Set the fire down in the middle of the pit'), at: mid, near: 3, done: 1, count: count(2), cells: [{ x: q.x, y: PIT_Y - 1, z: q.z }] }
        : { id: 'carry', text: m('Carry the fire back along the old road, to the cold fire pit'), note: m('The sea stays out until you are there'), at: mid, near: 6, done: 1, count: count(2) };
      const drop = this.lying(), at = drop ? { x: floor(drop.pos.x), y: floor(drop.pos.y), z: floor(drop.pos.z) } : this.at;
      if (!at) return { id: 'down', text: m('Go down the old road, to what still glows there'), at: null, near: 0, done: 0, count: count(1) };
      return drop ? { id: 'pick', text: m('Pick it up'), at, near: 2, done: 0, count: count(1) }
        : by(at) < 6 ? { id: 'take', text: m('Take the fire up in your hands'), at, near: 3, done: 0, count: count(1), cells: [at] }
          : { id: 'down', text: m('Go down the old road, to what still glows there'), at, near: 4, done: 0, count: count(1) };
    },
  };

  /** Where what you hold belongs, if you look about there. */
  home(id: number): V3 | null {
    const q = this.pit, p = this.h.player;
    if (!q || !this.on || this.t >= 0 || this.h.world.dimension !== 'nether' || !(id === N.LAST_FIRE && !this.inPit) && !(id === N.ASH_SOIL && this.inPit)) return null;
    const dx = q.x + 0.5 - p.pos.x, dy = PIT_Y + 0.2 - p.pos.y - 1.6, dz = q.z + 0.5 - p.pos.z, l = hypot(dx, dy, dz), v = p.lookDir();
    return l < 6 && (dx * v.x + dy * v.y + dz * v.z) / l > 0.82 ? { x: q.x, y: PIT_Y, z: q.z } : null;
  }

  private lying(): Entity | undefined { return this.h.entities.entities.find((d) => d.kind === 'drop' && !d.dead && d.itemId === N.LAST_FIRE); }
  private set(x: number, y: number, z: number, id: number): void { this.busy = true; this.h.world.setBlock(x, y, z, id); this.busy = false; }

  /** Something was put down or broken. */
  changed(x: number, y: number, z: number, was: number, now: number): void {
    const q = this.pit;
    if (this.busy || !q || this.h.world.dimension !== 'nether') return;
    const mid = x === q.x && y === PIT_Y && z === q.z, a = this.h.audio;
    if (now === N.LAST_FIRE) {
      if (mid && this.on) {
        this.inPit = true; this.carried = false; this.at = null;
        a.play('ignite'); (a as AudioEngine).noteBlock('chime', 0, 0.8); this.ring(x, z, 40, 2.6);
      } else { this.at = { x, y, z }; this.carried = false; } // (set down for a moment: it waits there)
    } else if (was === N.LAST_FIRE && now !== N.LAST_FIRE) {
      if (mid && this.inPit && now === N.ASH_SOIL) { this.set(x, y, z, N.BANKED); this.begin(); return; }
      if (mid && this.inPit && now === B.AIR) { // (once it lies in its place no blow puts it out)
        this.set(x, y, z, N.LAST_FIRE); this.stray = 0.4; return;
      }
      this.at = null; this.last = { x, y, z };
      if (this.on && !this.carried) { a.play('ignite', 0.6); (a as AudioEngine).noteBlock('chime', 7, 0.7); this.ring(x, z, 24, 1.8, y); }
    }
  }

  // --- on the way ------------------------------------------------------------------------------

  /** The fire is nowhere to be found any more: it lies where you last had it. */
  private restore(): void {
    const w = this.h.world, inv = this.h.player.inventory;
    if (this.inPit) return;
    const has = inv.count(N.LAST_FIRE) > 0, lies = this.lying();
    if (has) { this.carried = true; return; }
    if (lies) { this.last = { x: lies.pos.x, y: lies.pos.y, z: lies.pos.z }; if (this.h.player.dead || w.getBlock(floor(lies.pos.x), floor(lies.pos.y), floor(lies.pos.z)) === B.LAVA) lies.dead = true; else return; }
    if (this.carried) { // (fallen, or let go of: never lost)
      this.carried = false;
      this.at = this.safe(this.last ?? this.h.player.pos);
      this.tell('The fire is still where you had it last.');
    }
    if (!this.at) { const l = lowOf(this.g); if (l) this.at = this.safe({ x: l.x, y: l.h + 1, z: l.z }); }
    const a = this.at;
    if (!a || !w.getChunk(floor(a.x / CX), floor(a.z / CZ))?.ready || w.getBlock(a.x, a.y, a.z) === N.LAST_FIRE) return;
    const s = this.safe(a, true); // (now that the land is there to look at)
    this.at = s; this.set(s.x, s.y, s.z, N.LAST_FIRE);
  }
  /** A place to lie: on the ground, above the low sea. */
  private safe(p: V3, look = false): V3 {
    const w = this.h.world, x = floor(p.x), z = floor(p.z), y0 = floor(p.y);
    if (!look && !w.getChunk(floor(x / CX), floor(z / CZ))?.ready) return { x, y: y0, z };
    const s = restAt((X, Y, Z) => w.isSolidAt(X, Y, Z), (X, Y, Z) => w.getBlock(X, Y, Z) === B.AIR || w.getBlock(X, Y, Z) === N.LAST_FIRE, x, y0, z);
    if (s) return s;
    const l = lowOf(this.g); return l && (l.x !== x || l.z !== z) ? this.safe({ x: l.x, y: l.h + 1, z: l.z }, look) : { x, y: y0, z };
  }

  /** They come up beside the road and go along with you, a little way off. */
  private walk(dt: number): void {
    const p = this.h.player, me = p.pos, q = this.pit!, a = atan2(q.z - me.z, q.x - me.x);
    this.escort = this.escort.filter((c) => !c.e.dead);
    if (this.escort.length < 5 && (this.stepT -= dt) <= 0) {
      this.stepT = 2.2;
      const n = this.escort.length, side = n & 1 ? 1 : -1, back = -4 + n * 3.5, s = this.beside(side, back, a), y = this.ground(s.x, s.z);
      if (y !== null) {
        const e = this.h.entities.spawnMob('shellcrab' as MobKind, s.x, y + 0.02, s.z);
        e.mx.bent = true; this.escort.push({ e, side, back });
        for (let i = 0; i < 6; i++) particles.ember(s.x + random() - 0.5, y + 0.2, s.z + random() - 0.5, 1.4);
      }
    }
    for (const c of this.escort) {
      const s = this.beside(c.side, c.back, a), x = c.e.mx, d = hypot(s.x - c.e.pos.x, s.z - c.e.pos.z);
      if (d > 34) { c.e.dead = true; continue; }
      if (x.act === 'flip') continue;
      x.bent = true; x.retarget = 5;
      if (d > 2.4) { x.gx = s.x; x.gz = s.z; x.hasGoal = true; if (x.act === 'graze') x.act = ''; } else { x.hasGoal = false; x.act = 'graze'; x.actT = 0.6; }
    }
  }
  private beside(side: number, back: number, a: number): { x: number; z: number } {
    const me = this.h.player.pos, off = side * 7;
    return { x: me.x - cos(a) * back - sin(a) * off, z: me.z - sin(a) * back + cos(a) * off };
  }
  private ground(x: number, z: number): number | null {
    const w = this.h.world, X = floor(x), Z = floor(z), y0 = floor(this.h.player.pos.y);
    for (let y = y0 + 5; y > y0 - 6; y--) if (w.getBlock(X, y, Z) === B.AIR && w.getBlock(X, y + 1, Z) === B.AIR && w.isSolidAt(X, y - 1, Z)) return y;
    return null;
  }

  // --- the end -----------------------------------------------------------------------------------

  private begin(): void {
    this.t = 0; this.wave = 0;
    const a = this.h.audio as AudioEngine;
    a.hush(HUSH);
    for (const c of this.escort) { c.e.mx.hasGoal = false; c.e.mx.act = 'graze'; c.e.mx.actT = OVER; }
  }
  private end(dt: number): void {
    const was = this.t, q = this.pit!, a = this.h.audio as AudioEngine, p = this.h.player;
    this.t += dt;
    const at = (s: number): boolean => was < s && this.t >= s;
    if (at(HUSH)) { const s = this.h.world.tide; if (s?.phase === 'low') s.set(TIDE_LOW - 0.5); a.landBreath(); // (and with that breath the sea turns)
       p.shakeT = p.shakeDur = 3.5; p.shakeMag = 0.03; }
    // (your eyes are led to the stone, if you look somewhere else)
    if (this.t > HUSH + 0.6 && this.t < HUSH + 3) {
      const dx = q.sx + 0.5 - p.pos.x, dz = q.sz + 0.5 - p.pos.z, off = atan2(sin(atan2(-dx, -dz) - p.yaw), cos(atan2(-dx, -dz) - p.yaw));
      if (this.turning || Math.abs(off) > 0.75) { this.turning = true; const k = min(1, dt * 2.4); p.yaw += off * k; p.pitch += (atan2(PIT_Y + 2.4 - p.pos.y - 1.6, hypot(dx, dz)) - p.pitch) * k; }
    } else this.turning = false;
    if (at(HUSH + 1)) this.ring(q.x, q.z, 90, 7);
    if (at(5)) a.noteBlock('chime', 0, 0.8); if (at(5.8)) a.noteBlock('chime', 7, 0.8); if (at(6.6)) a.noteBlock('chime', 12, 0.9);
    if (at(NAMED)) { this.named('The Hearth'); a.play('level'); }
    if (at(SAID)) this.h.toast('It has had a name all along: the Heart. All this way you have been walking on it.');
    // light runs out over the ground, from under your feet to as far as you can see
    if (this.t > HUSH + 0.8 && this.wave < 120) {
      const r0 = this.wave; this.wave += dt * (10 + this.wave * 0.35);
      const n = min(46, 6 + this.wave * 0.7);
      for (let i = 0; i < n && particles.room(0.8); i++) {
        const b = random() * PI * 2, r = r0 + random() * (this.wave - r0), x = q.x + 0.5 + cos(b) * r, z = q.z + 0.5 + sin(b) * r, y = this.top(x, z);
        if (y !== null) particles.add({ kind: random() < 0.35 ? P.SPARK : P.DOT, x, y: y + 0.12, z, vx: cos(b) * 1.4, vy: 0.5 + random() * 1.2, vz: sin(b) * 1.4, life: 1.5 + random() * 1.3, size: 0.16 + r * 0.003, r: 1, g: 0.62 + random() * 0.2, b: 0.26, a: 0.95, add: true, lit: LIT.SELF, outT: 0.8 });
      }
    }
    if (this.t >= OVER) {
      this.t = -1; this.ok = true; this.inPit = false; this.at = null;
      for (const c of this.escort) { c.e.mx.bent = false; c.e.mx.act = ''; }
      this.escort = [];
      this.onDone?.();
    }
  }
  private top(x: number, z: number): number | null {
    const w = this.h.world, X = floor(x), Z = floor(z);
    if (!w.getChunk(floor(X / CX), floor(Z / CZ))?.ready) return null;
    for (let y = 62; y > 29; y--) { const id = w.getBlock(X, y, Z); if (id !== B.AIR && w.getBlock(X, y + 1, Z) === B.AIR) return id === B.LAVA ? y + 0.9 : y + 1; }
    return null;
  }
  private ring(x: number, z: number, n: number, v: number, y = PIT_Y): void {
    for (let i = 0; i < n; i++) { const a = i / n * PI * 2; particles.add({ kind: P.DOT, x: x + 0.5 + cos(a) * 0.4, y: y + 0.3, z: z + 0.5 + sin(a) * 0.4, vx: cos(a) * v, vy: 0.4 + random() * 0.8, vz: sin(a) * v, life: 1.5, size: 0.14, r: 1, g: 0.66, b: 0.3, a: 0.9, add: true, lit: LIT.SELF, outT: 0.6 }); }
  }

  /** How far the name on the stone is alight. */
  get lit(): number { return this.ok ? 1 : this.t < 0 ? 0 : min(1, max(0, (this.t - HUSH - 1.2) / (NAMED - HUSH - 1.2))); }
  /** How much warmer the light of the whole land is just now. */
  get glow(): number { return this.t < HUSH ? 0 : min(1, (this.t - HUSH) / 3) * min(1, (OVER - this.t) / 5); }

  update(dt: number): void {
    this.find();
    const q = this.pit, me = this.h.player.pos;
    if (!q) return;
    this.stone?.update(hypot(me.x - q.x, me.z - q.z) < 70, this.lit);
    if (this.stray > 0) { this.stray -= dt; const d = this.lying(); if (d) d.dead = true; }
    if (this.t >= 0) { this.end(dt); return; }
    if (this.ok) { if (hypot(me.x - q.x, me.z - q.z) < 30 && random() < dt * 1.6 && this.h.world.getBlock(q.x, PIT_Y, q.z) === N.BANKED) particles.ember(q.x + 0.5 + (random() - 0.5) * 0.6, PIT_Y + 1, q.z + 0.5 + (random() - 0.5) * 0.6, 0.9); return; }
    if ((this.lookT -= dt) <= 0) {
      this.lookT = 0.3;
      if (this.on) {
        if (!this.told) { this.told = true; this.tell('All five are well. The sea has drawn back from the old road, and something still glows there.'); }
        const tide = this.h.world.tide!;
        if (tide.phase === 'low' && tide.warning > 0) tide.set(5); // (it doesn't even think of coming back)
        this.restore();
        if (this.inPit && this.h.world.getChunk(floor(q.x / CX), floor(q.z / CZ))?.ready && this.h.world.getBlock(q.x, PIT_Y, q.z) !== N.LAST_FIRE) this.set(q.x, PIT_Y, q.z, N.LAST_FIRE);
      }
    }
    if (this.on && this.carried) {
      if (!this.h.player.dead && me.y > DRY_Y - 14 && this.h.player.onGround) this.last = { x: me.x, y: me.y, z: me.z };
      this.walk(dt);
      // it sheds a little of itself as it goes
      if (random() < dt * 14) { const v = this.h.player.lookDir(), s = this.h.player.eyeHeight(); particles.ember(me.x + v.x * 0.7 - v.z * 0.35 + (random() - 0.5) * 0.3, me.y + s - 0.45, me.z + v.z * 0.7 + v.x * 0.35 + (random() - 0.5) * 0.3, 0.8); }
    }
    const a = this.at;
    if (a && !this.carried && hypot(a.x - me.x, a.z - me.z) < 60 && random() < dt * 9) particles.ember(a.x + 0.5 + (random() - 0.5) * 0.5, a.y + 0.5, a.z + 0.5 + (random() - 0.5) * 0.5, 1.6);
  }
  /** You go up, or out of the land: the fire stays with it. */
  leave(): void {
    const inv = this.h.player.inventory;
    if (this.carried || inv.count(N.LAST_FIRE) > 0) {
      for (let i = 0; i < inv.slots.length; i++) if (inv.slots[i]?.id === N.LAST_FIRE) inv.slots[i] = null;
      inv.onChange();
      if (this.on) { this.carried = false; this.at = this.last && { x: floor(this.last.x), y: floor(this.last.y), z: floor(this.last.z) }; this.tell('The fire stays with its land. It lies where you last stood.'); }
    }
    if (this.t >= 0) { this.t = -1; this.ok = true; this.inPit = false; this.onDone?.(); }
    this.escort = [];
    this.stone?.dispose();
  }
  dispose(): void { this.stone?.dispose(); }
}
