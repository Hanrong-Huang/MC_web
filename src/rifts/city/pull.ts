// The pull. When you turn over, the city's weight goes with you: whatever near
// you isn't holding on comes along and falls to the other street. Small ones and
// loose loads always, those who carry a shield only when they have lost their
// footing, a house only on its knees. What falls eighteen blocks lands hard, on
// itself and on whoever stands there. What would come along glows blue.

import { clamp01, share } from '../../engine/ease';
import { LIT, P, particles } from '../../engine/gfx/Particles';
import type { Coat, Paint } from '../../engine/mobs/rig';
import type { Model } from '../../engine/mobs/parts';
import type { Actor, Kind } from '../run/Actors';
import type { Run } from '../run/Run';
import type { Pack } from './foePack';
import { dust, to } from './foes';
import { HIGH, LOW } from './kit';

/** how far round you it reaches, and what one medal adds */
export const REACH = 4.4, MORE = 0.35;
const TINT: [number, number, number] = [0.62, 0.95, 1.7];

// --- something heavy that nobody has tied down ---------------------------------------------------

const STONE: Coat = { base: '#8b8782', alt: '#74706c', rate: 0.25, noise: 0.16 }, IRON: Coat = { base: '#3a3f4a', alt: '#2e323b', rate: 0.2, top: '#59606e', noise: 0.1 };
/** two arrows, one up and one down, in light: this way or that */
const sign: Paint = { a: (f) => { if (f.w < 12 || f.h < 12) return; const c = f.w >> 1, h = f.h >> 1; for (let i = 0; i < 3; i++) { f.glow('#9fe4ff', c - 1 - i, h - 5 + i, 2 + i * 2, 1, 1); f.glow('#9fe4ff', c - 1 - i, h + 4 - i, 2 + i * 2, 1, 1); } f.p('#5d5a57', 0, 0, f.w, 1).p('#5d5a57', 0, f.h - 1, f.w, 1); } };
const loadModel: Model = (k) => {
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 10, 0);
  k.box('body', 0, 1, 0, 20, 18, 20, STONE, sign);
  for (const y of [0, 17]) k.box('body', 0, y, 0, 21.4, 3, 21.4, IRON, undefined, { key: 'band' });
  for (const s of [-1, 1]) k.box('body', s * 10.6, 8, 0, 1.4, 4, 6, IRON, undefined, { key: 'grip' });
  return { legLen: 1 };
};
/** Somebody leans on it: it slides straight on, away from the side they stand at, and they stay behind it. */
function lean(a: Actor, run: Run, dt: number): void {
  const p = run.player, w = p.wish, dx = a.pos.x - p.pos.x, dz = a.pos.z - p.pos.z, r = (a.kind.box.w + p.box.w) / 2 + 0.14;
  if (!a.onGround || a.n.over || p.dead || p.up !== a.up || !p.onGround || Math.abs((p.up > 0 ? p.pos.y : p.pos.y + p.box.h) - a.soles) > 0.6 || run.combat.darting) return;
  const x = Math.abs(dx) > Math.abs(dz), far = Math.abs(x ? dx : dz), off = x ? dz : dx, s = Math.sign(x ? dx : dz), go = (x ? w.x : w.z) * s;
  if (far > r || Math.abs(off) > 0.85 || go < 0.6 * Math.hypot(w.x, w.z) || go < 0.25) return;
  const v = 2.6;
  if (x) { a.vel.x = s * v; a.vel.z *= 0.5; p.vel.z += (off * 5 - p.vel.z) * Math.min(1, dt * 10); } else { a.vel.z = s * v; a.vel.x *= 0.5; p.vel.x += (off * 5 - p.vel.x) * Math.min(1, dt * 10); }
  if ((a.n.slide = (a.n.slide ?? 0) - dt) <= 0) { a.n.slide = 0.32; run.sfx('flipDud', { x: a.pos.x, y: a.my, z: a.pos.z, vol: 0.35, pitch: -9 }); dust(a.pos.x - (x ? s * 0.6 : 0), a.soles, a.pos.z - (x ? 0 : s * 0.6), a.up, 4, 1.6); }
}
export const load: Kind = {
  id: 'load', hp: 9999, box: { w: 1.3, h: 1.25 }, weight: 0.86, speed: 0, model: loadModel, burst: 0x8b8782,
  think(a, run, dt) { a.awake = false; a.face = a.yaw; a.hp = a.maxHp; if (a.kind === load) lean(a, run, dt); },
  // (a blow shoves it along)
  guard(a, dmg, h) {
    const dx = a.pos.x - h.x, dz = a.pos.z - h.z, l = Math.hypot(dx, dz) || 1, v = h.heavy ? 12 : 7;
    if (h.from !== 'world') { a.vel.x += dx / l * v; a.vel.z += dz / l * v; a.stun = 0.3; a.n.jolt = 1; }
    return 0;
  },
  pose(a, dt) { const j = a.joints, k = share(12, dt); a.n.jolt = Math.max(0, (a.n.jolt ?? 0) - dt * 4); to(j.body, k, a.onGround ? 0 : Math.sin(a.age * 5) * 0.16, 0, a.n.jolt * Math.sin(a.age * 40) * 0.06 + (a.onGround ? 0 : Math.cos(a.age * 4) * 0.13)); },
};

/** roof tiles in a heap: what the ray sheds lies there until somebody turns over */
const TILE: Coat = { base: '#46506a', alt: '#39425a', rate: 0.25, noise: 0.12 };
const heapModel: Model = (k) => {
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 2, 0);
  for (const [x, y, z, r] of [[0, 0, 0, 0.1], [5, 0, 4, 0.5], [-6, 0, 2, -0.4], [2, 3, -4, 0.9], [-3, 3, 4, -0.8], [0, 6, 0, 0.3]] as const) k.box('body', x, y, z, 13, 3, 11, TILE, { f: (f) => f.p('#c8973f', 1, 0, f.w - 2, 1) }, { rot: [0, r, 0.06], key: 'tile' });
  return { legLen: 1 };
};
export const heap: Kind = { ...load, id: 'heap', box: { w: 1.1, h: 0.6 }, model: heapModel, weight: 0.4,
  think(a, run, dt) { load.think(a, run, dt); if (a.onGround && (a.n.lies = (a.n.lies ?? 0) + dt) > 9) { a.dead = true; dust(a.pos.x, a.soles, a.pos.z, a.up, 6, 2); } } };

export const loose = (a: Actor): boolean => a.kind === load || a.kind === heap || a.kind.id === 'shell';

export class Pull {
  /** medals: it reaches further */
  medals = 0;
  /** what it did (for hints and tests) */
  readonly seen = { turns: 0, taken: 0, crashed: 0, crushed: 0, home: 0, house: 0 };
  /** something passed on its way across (the ray wants to know) */
  passed: ((a: Actor) => void) | null = null;
  /** where loose things are drawn to while they fall */
  drawn: ((a: Actor) => { x: number; y: number; z: number } | null) | null = null;
  /** 0..1: glows from afar (what the ray's belly has to fear) */
  lit: ((a: Actor) => number) | null = null;
  /** something came down (the other side of the city wants to know) */
  landed: ((a: Actor) => void) | null = null;
  /** what a small one takes when it lands */
  bump = 15;
  private side: 1 | -1 = 1;
  private group = 0;
  constructor(protected run: Run, protected pack: Pack) { this.side = run.player.up; }

  get reach(): number { return REACH + this.medals * MORE; }

  /** Would it come along if you turned over now? */
  goes(a: Actor): boolean {
    const id = a.kind.id;
    if (a.dead || a.up !== this.run.player.up || a.n.over || a.n.hurl) return false;
    if (id === 'imp' || id === 'bearer' || loose(a)) return true;
    if (id === 'guard') return !a.onGround || a.stun > 0.05 || a.reeling > 0 || a.n.open > 0 || a.state === 'open';
    if (id === 'house') return a.state === 'kneel';
    if (id === 'doors') return ['dizzy', 'jam', 'stuck'].includes(a.state) || a.n.open > 0;
    return false;
  }
  private near(a: Actor): boolean { const p = this.run.player.pos; return Math.hypot(a.pos.x - p.x, a.pos.z - p.z) < this.reach + a.kind.box.w / 2 && Math.abs(a.my - p.y - 0.9) < 6; }

  /** Once a frame, before anybody moves. */
  update(dt: number): void {
    const run = this.run, p = run.player, live = !p.dead && run.flip.ready;
    if (p.up !== this.side) { this.side = p.up; if (run.flip.since < 0.2 && !p.dead) this.turned(); }
    for (const a of run.actors.list) {
      if (a.dead || a.n.hurl) continue; // (heave.ts has it)
      if (a.n.over && (!run.party || run.party.owns(a))) this.fall(a, dt); else {
        // what would come along shows it, more so while you are off the ground
        const on = live && this.near(a) && this.goes(a), k = a.n.blue = clamp01((a.n.blue ?? 0) + (on ? 5 : -5) * dt), q = Math.max(this.lit?.(a) ?? 0, k * (p.onGround ? 0.5 : 1));
        a.dye = q > 0.01 ? [1 + (TINT[0] - 1) * q, 1 + (TINT[1] - 1) * q, 1 + (TINT[2] - 1) * q] : null;
      }
    }
  }

  private turned(): void {
    const run = this.run, p = run.player, was = -p.up as 1 | -1;
    this.seen.turns++; this.group++;
    let n = 0;
    for (const a of run.actors.list) {
      if (a.dead || a.up !== was || a.n.over || !this.near(a)) continue;
      p.up = was; const goes = this.goes(a); p.up = -was as 1 | -1;
      if (!goes) { if (a.kind.id === 'guard') { a.n.clang = 1; run.sfx('block', { x: a.pos.x, y: a.my, z: a.pos.z, vol: 0.4, pitch: -5 }); } continue; } // (it digs its heels in)
      this.take(a); n++; if (a.kind.id === 'house') this.seen.house++;
    }
    this.seen.taken += n;
    this.seen.home += this.pack.turned(p.pos.x, p.pos.y + 0.9, p.pos.z, this.reach + 2.6);
    if (n) { run.sfx('sweep', { pitch: -7, vol: 0.7 }); run.punch(0, 4); }
  }
  /** Off it goes, to the other street. */
  take(a: Actor): void {
    this.run.party?.claim(a, true);
    a.n.sure = loose(a) && (this.lit?.(a) ?? 0) > 0 ? 1 : 0; // (it was marked: then it strikes, whatever the ray does meanwhile)
    a.n.over = 1; a.n.group = this.group; a.n.came = 0; a.n.lies = 0;
    a.turn(); a.vel.y = 2; (a as { floor: number }).floor = a.up > 0 ? LOW : HIGH;
    a.vel.x *= 0.4; a.vel.z *= 0.4;
    if (a.n.tok) this.pack.free(a, 1);
    if (!loose(a)) a.enter(a.kind.id === 'doors' ? 'dizzy' : 'idle');
    a.stun = 2.4; a.dye = TINT;
    for (let i = 0, c = particles.amount(8); i < c; i++) { const u = i / c * 6.28; particles.add({ kind: P.PIXEL, x: a.pos.x + Math.cos(u) * 0.7, y: a.my, z: a.pos.z + Math.sin(u) * 0.7, vx: 0, vy: 5 * -a.up, vz: 0, life: 0.45, size: 0.096, grow: 0.02, r: 0.36, g: 0.675, b: 0.8, lit: LIT.SELF, outT: 0.3 }); }
  }

  private fall(a: Actor, dt: number): void {
    a.stun = Math.max(a.stun, 0.2); a.n.came += dt;
    const aim = a.n.sure && !a.n.half ? this.drawn?.(a) : null;
    if (aim) { // (marked: along the line of light, straight at it, past eaves and lamps)
      const dx = aim.x - a.pos.x, dy = aim.y - a.my, dz = aim.z - a.pos.z, l = Math.hypot(dx, dy, dz) || 1, v = Math.min(l, (6 + 34 * clamp01(a.n.came * 1.6)) * dt);
      a.pos.x += dx / l * v; a.pos.y += dy / l * v; a.pos.z += dz / l * v; a.vel.x = a.vel.y = a.vel.z = 0; a.onGround = false;
      if (l < 3.2 || a.n.came > 2.5) { a.n.half = 1; this.passed?.(a); }
    } else if (!a.n.half && !aim && Math.abs(a.my - (LOW + HIGH) / 2) < 2) { a.n.half = 1; this.passed?.(a); }
    // (a body that falls finds somebody to fall on, if there is one about)
    const to = loose(a) && !a.n.sure && !a.n.half ? this.drawn?.(a) : null;
    if (to) { const l = Math.hypot(to.x - a.pos.x, to.z - a.pos.z) || 1, v = Math.min(15, l * 4), k = Math.min(1, dt * 9); a.vel.x += ((to.x - a.pos.x) / l * v - a.vel.x) * k; a.vel.z += ((to.z - a.pos.z) / l * v - a.vel.z) * k; }
    if (!to && a.kind !== heap && a.n.came > 0.35) {
      let b: Actor | null = null, d = loose(a) ? 3.8 : 4.2;
      for (const c of this.run.actors.list) { if (c === a || c.dead || c.up !== a.up || c.n.over || loose(c)) continue; const l = Math.hypot(c.pos.x - a.pos.x, c.pos.z - a.pos.z); if (l < d) { d = l; b = c; } }
      if (b) { a.vel.x += ((b.pos.x - a.pos.x) * 2.6 - a.vel.x) * Math.min(1, dt * 7); a.vel.z += ((b.pos.z - a.pos.z) * 2.6 - a.vel.z) * Math.min(1, dt * 7); }
    }
    if (particles.room(0.6)) particles.add({ kind: P.PIXEL, x: a.pos.x + (Math.random() - 0.5) * a.kind.box.w, y: a.my, z: a.pos.z + (Math.random() - 0.5) * a.kind.box.w, vx: 0, vy: 0, vz: 0, life: 0.4, size: 0.08, grow: 0.02, r: 0.27, g: 0.54, b: 0.8, a: 0.7, lit: LIT.SELF, outT: 0.3 });
    if (a.onGround && !aim && a.n.came > 0.12) this.crash(a); else if (a.n.came > 4) { a.n.over = a.n.half = 0; a.dye = null; }
  }

  /** It is down. */
  private crash(a: Actor): void {
    const run = this.run, big = a.kind.box.w > 1.6, heavy = loose(a) || big, x = a.pos.x, z = a.pos.z, y = a.soles, r = big ? 3.6 : heavy ? 2.6 : 2.1, dmg = big ? 40 : heavy ? 24 : 13;
    a.n.over = a.n.half = 0; a.dye = null; a.vel.x = a.vel.y = a.vel.z = 0; a.stun = 0.7;
    this.seen.crashed++;
    run.sfx(heavy ? 'slam' : 'impact', { x, y, z, vol: heavy ? 1 : 0.55, pitch: heavy ? -2 : 5 }); run.shake(0.25, heavy ? 0.2 : 0.1);
    if (heavy) run.level.manner.quake(x, y, z, a.up, (heavy ? 6 : 4) * 0.55); dust(x, y, z, a.up, heavy ? 22 : 10, heavy ? 6 : 4);
    let n = 0;
    for (const b of run.actors.list) {
      if (b === a || b.dead || b.up !== a.up || b.n.over || (b.n.group === a.n.group && !loose(a)) || Math.hypot(b.pos.x - x, b.pos.z - z) > r + b.kind.box.w / 2 || Math.abs(b.soles - y) > 2.4) continue;
      if (loose(b)) { const l = Math.hypot(b.pos.x - x, b.pos.z - z) || 1; b.vel.x += (b.pos.x - x) / l * 5; b.vel.z += (b.pos.z - z) / l * 5; continue; }
      if (run.actors.hit(b, { dmg, x, z, push: 7, lift: 7, heavy: true, breaks: true, stop: 0.08, from: 'world' })) { n++; this.count(); }
    }
    this.seen.crushed += n;
    if (!loose(a)) { this.count(); a.stun = 0; run.actors.hit(a, { dmg: a.kind.id === 'house' ? 55 : a.kind.id === 'doors' ? 38 : this.bump, x: x + 0.1, z, push: 0, lift: 4, heavy: true, breaks: true, from: 'world' }); if (!a.dead) a.stun = 1.1; }
    if (a.kind === heap) a.n.lies = 7;
    this.landed?.(a);
  }
  private count(): void { const c = this.run.combat; c.combo++; c['comboT'] = 2.4; c.tally.hits++; c.tally.best = Math.max(c.tally.best, c.combo); }
}
