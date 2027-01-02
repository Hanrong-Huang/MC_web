// The Nest Tumbler: a painted doll that can't be laid down, with another one
// inside it, and more in that. Push it, and it swings back at you. When the city
// turns it falls with everything else, rolls over on the way and stands up on
// the other side. But halfway, once it has rolled over, it has no way left to
// roll back: turn again then, and it comes down on its head.
//   1 the large one
//   2 its shell comes off (two halves, heavy, lying about); the one inside bores
//     itself into the floor and holds on there: something may fall on it
//   3 three small ones

import { clamp01, easeOut, smooth } from '../../../engine/ease';
import { LIT, P, particles } from '../../../engine/gfx/Particles';
import type { Coat, Paint } from '../../../engine/mobs/rig';
import type { Model } from '../../../engine/mobs/parts';
import { m, type Msg } from '../../../i18n';
import type { Actor, Hit, Kind } from '../../run/Actors';
import type { RiftBoss } from '../../run/Boss';
import type { Run } from '../../run/Run';
import { tiles } from '../foeModels';
import { dist, dust, touches } from '../foes';
import { toward } from '../foeWalk';
import { HIGH, LOW } from '../kit';
import { load } from '../pull';
import type { Pack } from '../foePack';
import { COURT } from './plan';
import type { Turning } from './turning';

const RED: Coat = { base: '#a8392b', alt: '#9c3427', rate: 0.12, noise: 0.05 }, GOLD: Coat = { base: '#c8973f', alt: '#a87a2c', rate: 0.25, noise: 0.08 }, BLUE: Coat = { base: '#39466e', alt: '#334067', rate: 0.12, noise: 0.05 };
const PALE = '#ead9bd', INK = '#2a1d18';
const band: Paint = { a: (f) => { if (f.w < 20) return; for (let x = 2; x < f.w; x += 8) { f.p('#f0c25a', x, 1, 4, 1); f.p('#f0c25a', x + 1, 2, 2, 1); } } };
/** round, by stacking: wide below, a neck, a head with a painted face and a cap of tiles */
const doll = (coat: Coat): Model => (k) => {
  k.bone('root', null, 0, 32, 0).bone('body', 'root', 0, 32, 0);
  k.box('body', 0, 0, 0, 20, 3, 20, GOLD, { u: (f) => f.glow('#ffcf7a', 4, 4, 12, 12, 0.9) }, { key: 'sole' });
  k.box('body', 0, 3, 0, 32, 5, 32, coat).box('body', 0, 8, 0, 38, 14, 38, coat, { f: (f) => { f.p('#f0c25a', 14, 2, 10, 10); f.p('#a8392b', 16, 4, 6, 6); f.p('#f0c25a', 18, 6, 2, 2); } });
  k.box('body', 0, 21, 0, 39, 4, 39, GOLD, band).box('body', 0, 25, 0, 34, 7, 34, coat).box('body', 0, 32, 0, 28, 4, 28, coat);
  k.bone('head', 'body', 0, 35, 0);
  k.box('head', 0, 35, 0, 26, 18, 26, coat, {
    f: (f) => {
      f.p(PALE, 4, 3, 18, 13).p(PALE, 6, 2, 14, 15);
      for (const x of [6, 15]) { f.p(INK, x, 8, 5, 1).p(INK, x + 1, 9, 3, 1); f.p('#d98a72', x + 1, 12, 3, 2); }
      f.p('#8f2d22', 11, 13, 4, 1).p('#8f2d22', 12, 14, 2, 1);
      f.p(INK, 7, 5, 4, 1).p(INK, 15, 5, 4, 1);
    },
  });
  const cap: Coat = { base: '#46506a', alt: '#39425a', rate: 0.25, noise: 0.1 };
  k.box('head', 0, 52, 0, 31, 3, 31, cap, tiles('#46506a')).box('head', 0, 55, 0, 22, 3, 22, cap, tiles('#46506a')).box('head', 0, 58, 0, 12, 3, 12, cap, tiles('#46506a')).box('head', 0, 61, 0, 5, 3, 5, GOLD);
  return { legLen: 1 };
};
const bowl: Model = (k) => {
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 8, 0);
  k.box('body', 0, 0, 0, 20, 3, 20, GOLD).box('body', 0, 3, 0, 30, 5, 30, RED).box('body', 0, 8, 0, 36, 10, 36, RED, { f: (f) => { f.p('#f0c25a', 13, 1, 10, 8); f.p('#a8392b', 15, 3, 6, 4); } }).box('body', 0, 18, 0, 37, 3, 37, GOLD, band).box('body', 0, 20.6, 0, 30, 0.6, 30, '#3a1d16');
  return { legLen: 1 };
};
/** half of a doll: as heavy as a stone, and it stays */
export const shell: Kind = { ...load, id: 'shell', box: { w: 1.7, h: 1.15 }, model: bowl, scale: 0.78, burst: 0xa8392b,
  think(a, run, dt) { load.think(a, run, dt); a.awake = false; a.hp = a.maxHp; } };

interface Look { id: string; hp: number; h: number; w: number; scale: number; speed: number; /** seconds it takes to roll over, from rest and in the middle of a fall */ tip: number; back: number; /** how heavily it falls from rest */ g: number; dmg: number }
const LOOKS: Look[] = [
  { id: 'doll1', hp: 200, h: 4, w: 2.4, scale: 1, speed: 2.5, tip: 0.95, back: 1.3, g: 0.5, dmg: 6 },
  { id: 'doll2', hp: 170, h: 2.9, w: 1.75, scale: 0.72, speed: 3.6, tip: 0.8, back: 1.3, g: 0.58, dmg: 5 },
  { id: 'doll3', hp: 56, h: 1.7, w: 1.05, scale: 0.42, speed: 4.4, tip: 0.6, back: 1.3, g: 0.72, dmg: 3 },
];
const HEAD = 3.4, SLAM = 0.85, SPIN = 0.75, BORE = 0.95, STUCK = 4;
const TITLES: Msg[] = [m('The Nesting Tumbler'), m('There\'s another one inside'), m('And three more')];

export class Tumbler implements RiftBoss {
  readonly name = TITLES[0];
  readonly maxHp = LOOKS[0].hp + LOOKS[1].hp + LOOKS[2].hp * 3;
  phase = 0;
  readonly spent = false;
  omen = 0;
  readonly pos = { x: COURT.x, y: LOW + 2, z: COURT.z };
  done = false;
  readonly kinds: Kind[];
  readonly log = { heads: 0, bases: 0, crushed: 0, backs: 0, blows: 0, glanced: 0 };
  /** on its base it was struck this often without a fall on its head: for the hints */
  vain = 0;
  private list: Actor[] = [];
  private busy = 0;

  constructor(private run: Run, private pack: Pack, private turning: Turning, private won: () => void) {
    this.kinds = LOOKS.map((q, i) => this.kind(q, i));
    turning.own = (a) => { if (!this.list.includes(a)) return false; this.turned(a); return true; };
  }
  private get bag(): Record<string, number> { return (this.run.save.bag ??= {}); }
  get fighting(): boolean { return this.phase > 0 && !this.done; }
  get again(): boolean { return !!this.bag.met; }
  sealed(): void { /* it isn't to be had */ }
  get hp(): number { if (!this.phase) return this.maxHp; let n = 0; for (let k = this.phase; k < 3; k++) n += LOOKS[k].hp * (k === 2 ? 3 : 1); for (const a of this.list) if (!a.dead) n += a.hp; return this.done ? 0 : n; }

  begin(): void {
    this.phase = 0; this.omen = 0; this.done = !!this.bag.paid; this.list.length = 0; this.busy = 0; this.vain = 0;
  }
  private meet(): void {
    this.phase = Math.min(3, 1 + (this.bag.stage ?? 0)); this.bag.met = 1;
    if (this.phase > 1) this.shells();
    this.call();
    this.run.stage({ title: TITLES[this.phase - 1], at: { x: COURT.x, y: LOW + 3, z: COURT.z }, far: 13, high: 2.5 });
  }
  private call(): void {
    const k = this.phase - 1, w = this.turning.w, n = k === 2 ? 3 : 1;
    for (let i = 0; i < n; i++) {
      const u = i * 2.094 + 0.5, x = COURT.x + (n > 1 ? Math.sin(u) * 3 : 0), z = COURT.z + (n > 1 ? Math.cos(u) * 3 : 0);
      const a = this.run.actors.add(this.kinds[k], x, w > 0 ? LOW : HIGH, z, w, 0);
      a.awake = true; a.n.th = w > 0 ? 0 : Math.PI; a.n.seed = i * 2.1; a.rest = 1.2 + i * 0.7; a.enter(w > 0 ? 'stand' : 'roof'); this.list.push(a);
    }
  }
  private shells(): void {
    const w = this.turning.w;
    for (const s of [-1, 1]) this.run.actors.add(shell, COURT.x + s * 6.5, w > 0 ? LOW : HIGH, COURT.z + s * 2.5, w, s);
  }

  update(dt: number): void {
    const run = this.run, p = run.player;
    if (this.done) return;
    if (!this.phase) {
      if (run.part !== 3) return;
      this.omen = clamp01((-255 - p.pos.z) / 14);
      if (p.pos.z < COURT.z + COURT.r - 3 && !p.dead) this.meet();
      return;
    }
    this.list = this.list.filter((a) => !a.dead);
    this.busy = Math.max(0, this.busy - dt);
    // nobody leaves the court while it lasts
    const keep = (q: { x: number; z: number }, r: number, v?: { x: number; z: number }): void => { const dx = q.x - COURT.x, dz = q.z - COURT.z, d = Math.hypot(dx, dz), R = COURT.r - 0.4 - r; if (d <= R) return; q.x = COURT.x + dx / d * R; q.z = COURT.z + dz / d * R; if (v) { const o = (v.x * dx + v.z * dz) / d; if (o > 0) { v.x -= dx / d * o; v.z -= dz / d * o; } } };
    if (!run.show.on) keep(p.pos, 0.3, p.vel);
    for (const a of run.actors.list) if (!a.dead) keep(a.pos, a.kind.box.w / 2, a.vel);
    const a = this.list[0]; if (a) { this.pos.x = a.pos.x; this.pos.y = a.my; this.pos.z = a.pos.z; }
  }

  /** The city turned: down it goes, or up. */
  private turned(a: Actor): void {
    const k = LOOKS[this.phase - 1] ?? LOOKS[2];
    if (a.state === 'bore') { this.run.sfx('block', { x: a.pos.x, y: a.my, z: a.pos.z, vol: 0.5, pitch: -6 }); return; } // (it holds on)
    const rest = a.state !== 'fall';
    // (whoever has the idea and not the moment is told so)
    if (a.up < 0 && this.log.heads < 2) { if (!rest && !a.n.gold) this.run.ui.say(m('Too soon. Wait for the somersault'), 2); else if (a.state === 'roof' && a.t < 3) this.run.ui.say(m('Too late, it\'s landed. Turn the city while it\'s still in the air'), 2.4); }
    this.off(a);
    a.turn(); (a as { floor: number }).floor = a.up > 0 ? LOW : HIGH; a.vel.x *= 0.3; a.vel.z *= 0.3; if (rest) a.vel.y = 1;
    a.n.g = rest ? k.g : 1; a.n.from = a.n.th; a.n.tip = rest ? k.tip : k.back; a.n.gold = 0;
    a.enter('fall');
    if (a.up > 0) { const r = a.kind.box.w * 0.75; this.pack.mark(a.pos.x, LOW, a.pos.z, 1, r, Math.sqrt(2 * (a.pos.y - LOW) / (32 * a.n.g)) + 0.1, true); }
  }
  private off(a: Actor): void { this.run.blows.off('slam', a); this.run.blows.off('spin', a); this.run.blows.off('bore', a); this.run.blows.off('back', a); a.n.lean = 0; a.n.back = 0; }

  private kind(q: Look, i: number): Kind {
    return {
      id: q.id, hp: q.hp, box: { w: q.w, h: q.h }, weight: 1, speed: q.speed, model: doll(i === 0 ? RED : i === 1 ? BLUE : RED), scale: q.scale, burst: i === 1 ? 0x39466e : 0xa8392b, poise: 0,
      think: (a, run, dt) => this.think(a, run, dt, q, i),
      pose: (a, dt) => this.pose(a, dt),
      guard: (a, dmg, h) => this.guard(a, dmg, h, i),
      beaten: (a, run) => this.beaten(a, run),
    };
  }

  /** Blows: on its base they only set it swinging, and it swings back. */
  private guard(a: Actor, dmg: number, h: Hit, i: number): number {
    const run = this.run; this.log.blows++;
    a.dull = false;
    if (h.from === 'world') { if (a.state !== 'head') { this.log.crushed++; this.over(a); a.stun = 0; } return dmg * 1.7; }
    if (a.state === 'head') return dmg * 1.5;
    if (a.state === 'dizzy') return dmg;
    this.log.glanced++; this.vain++;
    a.dull = true; a.n.lean = 1; a.n.lx = Math.sign((a.pos.x - h.x) * Math.cos(a.yaw) - (a.pos.z - h.z) * Math.sin(a.yaw)) || 1;
    run.sfx('block', { x: a.pos.x, y: a.my, z: a.pos.z, vol: 0.45, pitch: i * 4 - 2 });
    if (!a.n.back && a.up > 0 && a.onGround && a.state === 'stand') { a.n.back = i === 2 ? 0.75 : 0.62; run.blows.warn('back', { from: a, secs: a.n.back, hint: m('Push it and it swings back at you. Hit once, then step away') }); }
    return dmg * (i === 2 ? 0.4 : 0.3);
  }
  /** On its head it is. */
  private over(a: Actor): void {
    this.off(a); a.n.th = a.up > 0 ? Math.PI : 0; a.enter('head'); this.vain = 0;
    const y = a.soles;
    this.run.sfx('slam', { x: a.pos.x, y, z: a.pos.z, pitch: 2 }); this.run.sfx('hour', { x: a.pos.x, y, z: a.pos.z, pitch: 4, vol: 0.5 }); this.run.shake(0.4, 0.2); if (a.up > 0) this.run.punch(0, -4);
    this.run.level.manner.quake(a.pos.x, y, a.pos.z, a.up, 2.8); dust(a.pos.x, y, a.pos.z, a.up, 20, 5);
  }

  private think(a: Actor, run: Run, dt: number, q: Look, i: number): void {
    const p = run.player, d = dist(a, run), pk = this.pack;
    a.face = a.yaw;
    if (a.n.back > 0 && (a.n.back -= dt) <= 0) {
      a.n.back = 0;
      if (a.state === 'stand') { a.n.lean = -1.3; this.log.backs++; run.sfx('sweep', { x: a.pos.x, y: a.my, z: a.pos.z, pitch: -3 }); if (touches(a, run, i === 2 ? 0.7 : 1.15)) run.strike(i === 2 ? 1 : 2, a.pos.x, a.pos.z, 8, undefined, 'back'); }
    }
    switch (a.state) {
      case 'fall': {
        if (!a.onGround) a.vel.y += 32 * (1 - a.n.g) * dt;
        // it rolls over, all at once, near the end of its time
        const to = a.up > 0 ? 0 : Math.PI, k = clamp01((a.t - a.n.tip + 0.32) / 0.32);
        a.n.th = a.n.from + (to - a.n.from) * smooth(k);
        if (k >= 1 && !a.n.gold && Math.abs(a.n.from - to) > 1) {
          a.n.gold = 1;
          if (a.up < 0) run.sfx('dot', { pitch: 12, vol: 0.8 });
          for (let j = 0, n = particles.amount(16); j < n; j++) { const u = j / n * 6.28; particles.add({ kind: P.PIXEL, x: a.pos.x + Math.cos(u) * q.w * 0.6, y: a.my, z: a.pos.z + Math.sin(u) * q.w * 0.6, vx: Math.cos(u) * 3, vy: 0, vz: Math.sin(u) * 3, life: 0.5, size: 0.1, grow: 0.02, r: 1, g: 0.7, b: 0.25, a: 1, lit: LIT.SELF, drag: 2, outT: 0.2 }); }
        }
        if (!a.onGround || a.t < 0.1) break;
        const y = a.soles, hits = a.up > 0 && pk.caught(a.pos.x, y, a.pos.z, 1, q.w * 0.6 + 0.5, 2);
        if (Math.abs(a.n.th - to) > 0.6) { this.log.heads++; this.over(a); if (hits) run.strike(q.dmg - 2, a.pos.x, a.pos.z, 9, undefined, 'under'); break; }
        this.log.bases++; a.n.th = to;
        run.sfx('slam', { x: a.pos.x, y, z: a.pos.z, pitch: i * 3 - 4 }); run.shake(0.3, i === 2 ? 0.08 : 0.18); run.level.manner.quake(a.pos.x, y, a.pos.z, a.up, 2.2); dust(a.pos.x, y, a.pos.z, a.up, 14, 4);
        if (hits) run.strike(q.dmg, a.pos.x, a.pos.z, 10, undefined, 'under');
        if (a.up > 0 && i < 2) pk.wave(a.pos.x, y, a.pos.z, 1, 6.5, 2);
        a.enter(a.up > 0 ? 'stand' : 'roof'); a.rest = 0.9 + Math.random() * 0.4; a.n.lean = 0.6;
        break;
      }
      case 'head':
        if (a.t > HEAD - i * 0.4) { a.enter('rise'); }
        break;
      case 'rise': {
        const to = a.up > 0 ? 0 : Math.PI, k = clamp01(a.t / 0.45);
        a.n.th = to + (Math.PI - 2 * to) * (1 - smooth(k));
        if (k >= 1) { a.n.th = to; a.enter(a.up > 0 ? 'stand' : 'roof'); a.rest = 0.7; a.n.lean = 0.8; if (a.up > 0 && touches(a, run, 0.5)) run.strike(2, a.pos.x, a.pos.z, 8); }
        break;
      }
      case 'stand': {
        a.face = toward(a, p.pos.x, p.pos.z);
        if (a.n.back > 0) break;
        // it rocks along, from one side of its base to the other
        const near = i === 2 ? 2.4 : 3.2, go = d > near ? q.speed * (0.5 + 0.5 * Math.abs(Math.sin(a.age * 5 + a.n.seed))) : 0, u = Math.atan2(p.pos.x - a.pos.x, p.pos.z - a.pos.z);
        a.go.x = Math.sin(u) * go; a.go.z = Math.cos(u) * go;
        if (a.rest > 0 || this.busy > 0 || p.dead || run.show.on) break;
        this.busy = i === 2 ? 0.9 : 0.5; a.n.hit = 0;
        const last = a.n.last;
        if (i === 1 && last !== 3 && d < 11) { a.n.last = 3; a.enter('aim'); a.n.x = p.pos.x; a.n.z = p.pos.z; run.blows.warn('bore', { from: a, secs: BORE, hint: m('It digs in and holds on. Lure it under something heavy, turn the city over, then back') }); break; }
        if (d < near + 1.6 && last !== 1) { a.n.last = 1; a.enter('tilt'); run.blows.warn('slam', { from: a, secs: SLAM * (i === 2 ? 0.75 : 1), hint: m('It\'s about to fall flat on you. Get to the side') }); break; }
        a.n.last = 2; a.enter('wind'); run.blows.warn('spin', { from: a, secs: SPIN, lasts: 1.2, hint: m('It spins straight at you. Step aside, then hit it while it\'s dizzy') });
        break;
      }
      case 'tilt': {
        const s = SLAM * (i === 2 ? 0.75 : 1);
        if (a.t < s - 0.2) a.face = toward(a, p.pos.x, p.pos.z);
        a.heat = Math.max(a.heat, clamp01(a.t / s));
        if (a.t < s) break;
        const x = -Math.sin(a.yaw), z = -Math.cos(a.yaw), dx = p.pos.x - a.pos.x, dz = p.pos.z - a.pos.z, f = dx * x + dz * z, o = Math.abs(dx * z - dz * x);
        a.enter('lie');
        run.sfx('slam', { x: a.pos.x + x * 2, y: LOW, z: a.pos.z + z * 2, pitch: i * 3 - 2 }); run.shake(0.25, 0.14);
        run.level.manner.quake(a.pos.x + x * q.h * 0.8, a.soles, a.pos.z + z * q.h * 0.8, 1, 2.2); dust(a.pos.x + x * q.h * 0.8, a.soles, a.pos.z + z * q.h * 0.8, 1, 12, 4);
        if (f > 0 && f < q.h + 0.8 && o < q.w * 0.5 + 0.45 && p.pos.y - a.soles < 1.6) run.strike(q.dmg, a.pos.x, a.pos.z, 8, undefined, 'slam');
        break;
      }
      case 'lie': if (a.t > 0.55) { a.enter('dizzy'); a.n.long = 0.5; a.n.lean = -0.9; } break;
      case 'wind':
        a.face = a.t < SPIN - 0.15 ? toward(a, p.pos.x, p.pos.z) : a.yaw;
        a.heat = Math.max(a.heat, clamp01(a.t / SPIN));
        if (a.t >= SPIN) { a.enter('spin'); a.n.dx = -Math.sin(a.yaw); a.n.dz = -Math.cos(a.yaw); run.sfx('sweep', { x: a.pos.x, y: a.my, z: a.pos.z, pitch: -6 }); }
        break;
      case 'spin': {
        const v = 11.5; a.go.x = a.n.dx * v; a.go.z = a.n.dz * v; a.vel.x = a.go.x; a.vel.z = a.go.z;
        if (!a.n.hit && touches(a, run, 0.35)) { a.n.hit = 1; run.strike(q.dmg - 1, a.pos.x, a.pos.z, 9, undefined, 'spin'); }
        const rim = Math.hypot(a.pos.x - COURT.x, a.pos.z - COURT.z) > COURT.r - q.w / 2 - 0.7;
        if (a.t > 1.15 || (rim && a.t > 0.25)) { a.vel.x = a.vel.z = 0; a.enter('dizzy'); a.n.long = rim ? 2.2 : 1.2; if (rim) { run.sfx('impact', { x: a.pos.x, y: a.my, z: a.pos.z }); run.shake(0.25, 0.12); } }
        break;
      }
      case 'dizzy': if (a.t > a.n.long) { a.enter('stand'); a.rest = Math.max(a.rest, 0.8 + Math.random() * 0.5); } break;
      // the second one: up, and down like a drill
      case 'aim': {
        const k = clamp01(a.t / BORE);
        if (a.t < BORE - 0.45) { a.n.x = p.pos.x; a.n.z = p.pos.z; }
        if (a.onGround && a.t < 0.2 && !a.n.jump) { a.n.jump = 1; a.vel.y = 13.5; }
        a.vel.x = (a.n.x - a.pos.x) * 5; a.vel.z = (a.n.z - a.pos.z) * 5; if (a.t > 0.42 && a.t < BORE) a.vel.y = Math.max(a.vel.y, 0);
        if (!a.n.marked && a.t > BORE - 0.45) { a.n.marked = 1; pk.mark(a.n.x, LOW, a.n.z, 1, 1.7, 0.65, true); }
        a.heat = Math.max(a.heat, k);
        if (a.t < BORE) break;
        a.vel.x = a.vel.z = 0; a.vel.y = Math.min(a.vel.y, -22);
        if (!a.onGround) break;
        a.n.jump = a.n.marked = 0; a.enter('bore'); a.pos.y = LOW;
        run.sfx('slam', { x: a.pos.x, y: LOW, z: a.pos.z, pitch: 3 }); run.shake(0.3, 0.18); run.level.manner.quake(a.pos.x, LOW, a.pos.z, 1, 2.8); dust(a.pos.x, LOW, a.pos.z, 1, 18, 5);
        if (pk.caught(a.pos.x, LOW, a.pos.z, 1, 1.9, 1.6)) run.strike(q.dmg, a.pos.x, a.pos.z, 9, undefined, 'bore');
        break;
      }
      case 'bore':
        if (a.t < STUCK) { if (Math.random() < dt * 14) dust(a.pos.x, LOW, a.pos.z, 1, 2, 2); break; }
        if (this.turning.w < 0) { a.enter('stand'); this.turned(a); break; } // (it lets go, and off it falls)
        a.enter('dizzy'); a.n.long = 0.6;
        break;
      // up there it goes along over your head, and lets things drop
      case 'roof': {
        const u = Math.atan2(p.pos.x - a.pos.x, p.pos.z - a.pos.z), go = d > 0.6 ? Math.min(q.speed * 1.15, d * 3) : 0;
        a.go.x = Math.sin(u) * go; a.go.z = Math.cos(u) * go; a.face = toward(a, p.pos.x, p.pos.z);
        if (a.rest > 0 || this.busy > 0 || p.dead || run.show.on) break;
        const g = pk.ground(V3), mk = pk.mark(g.x, g.y, g.z, 1, 1.7, 1.15);
        if (mk) { pk.toss(a, a.pos.x, a.soles - q.h, a.pos.z, mk, 1.15, 3, false); pk.warn(a, 1.15, 5, 'lamp'); }
        a.rest = 1.9 + Math.random() * 0.6; this.busy = 0.7;
        break;
      }
    }
  }

  private pose(a: Actor, dt: number): void {
    const j = a.joints, g = a.group.rotation.z, t = a.t;
    // which way its base looks is its own affair, not that of the ground it falls to
    j.root.rotation.z = (a.n.th ?? 0) - g;
    // pushed, it swings, less and less
    a.n.lv = ((a.n.lv ?? 0) - (a.n.la ?? 0) * 60 * dt) * Math.exp(-1.7 * dt); if (a.n.lean) { a.n.lv += a.n.lean * 2.6; a.n.lean = 0; }
    a.n.la = Math.max(-0.7, Math.min(0.7, (a.n.la ?? 0) + a.n.lv * dt));
    const walk = a.state === 'stand' || a.state === 'roof' ? Math.min(1, Math.hypot(a.vel.x, a.vel.z) / 2) * 0.17 * Math.sin(a.age * 5 + (a.n.seed ?? 0)) : 0;
    let rx = 0, rz = a.n.la * 0.7 + walk, ry = 0, up = 0;
    switch (a.state) {
      case 'tilt': rx = 0.42 * easeOut(clamp01(t / 0.35)) + Math.sin(t * 46) * 0.015; break;
      case 'lie': rx = -1.32 * easeOut(clamp01(t / 0.12)); up = -0.4 * clamp01(t / 0.12); break;
      case 'wind': ry = t * t * 16; break;
      case 'spin': ry = t * 26; rx = -0.16; break;
      case 'dizzy': rx = Math.sin(t * 5) * 0.16; rz += Math.cos(t * 5) * 0.16; ry = t * 1.5; break;
      case 'aim': ry = t * 22; break;
      case 'bore': ry = Math.max(0, 1 - t) * 14; up = -0.55 * clamp01(t / 0.1); rz += Math.sin(t * 30) * 0.02; break;
      case 'head': rx = Math.sin(t * 6.5) * 0.13 * Math.max(0.3, 1 - t / 3); rz += Math.cos(t * 5.1) * 0.1; break;
      case 'fall': rx = Math.sin(t * 9) * 0.08; break;
    }
    const b = j.body, s = 1 - Math.exp(-28 * dt);
    b.rotation.x += (rx - b.rotation.x) * s; b.rotation.z += (rz - b.rotation.z) * s; b.rotation.y = ry; b.position.y += (b.p0.y + up - b.position.y) * s;
    if (a.state === 'head' || a.n.gold && a.state === 'fall') a.heat = Math.max(a.heat, a.state === 'head' ? 0.1 : 0.4);
  }

  private beaten(a: Actor, run: Run): void {
    this.off(a);
    if (this.list.some((o) => o !== a && !o.dead)) return;
    const p = run.player;
    if (this.phase < 3) {
      const k = this.bag.stage = this.phase++; p.hp = Math.min(20, p.hp + 8); this.busy = 3;
      run.stage({ title: TITLES[k], at: { x: a.pos.x, y: a.my, z: a.pos.z }, far: 11, high: 2.5, act: () => { if (k === 1) this.shells(); this.call(); } });
      return;
    }
    this.done = true; this.bag.stage = 0; this.run.blows.clear(); this.pack.clear();
    this.won();
  }
}
const V3 = new (class { x = 0; y = 0; z = 0; set(x: number, y: number, z: number): this { this.x = x; this.y = y; this.z = z; return this; } })() as unknown as Parameters<Pack['ground']>[0];
