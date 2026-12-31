// The Timekeeper. Time runs back for everything on his face, and not for him: he
// walks on. So he is beaten with what goes back: weights that rise and come down
// on him, rings that close, wheels that fly home, his own great hands.
//   1  hammer blows, falling hours; the great hand comes round, too high to jump
//   2  the outer hours of the floor fall; he rushes, throws wheels, rings the noon
//      bell that takes the whole floor
//   3  every blow falls twice; two great hands close like shears
// His armour lets little through until something of his own has thrown him. He
// moves by plan: this class says where he is, the Actor carries the body. What he
// throws is in arena.ts.

import { clamp01, damp, easeOut, reducedMotion, share, smooth, turnTo } from '../../engine/ease';
import type { Joint } from '../../engine/mobs/rig';
import { PX } from '../../engine/mobs/rig';
import { LIT, P, particles } from '../../engine/gfx/Particles';
import { m } from '../../i18n';
import { WARN_SECS, type RiftSfx } from '../audio';
import type { Actor, Hit, Kind } from '../run/Actors';
import type { Run } from '../run/Run';
import type { Told } from '../together/Band';
import type { Prey } from '../together/Party';
import { RiftUI } from '../run/UI';
import { touchUI } from '../../ui/TouchControls';
import { Arena, HAND_ON, HAND_WARN, RIM, SHEAR_ON, SHEAR_WARN, type ArenaTold, type Him } from './arena';
import type { Draw } from './draw';
import type { Pack } from './foes';
import { keeperModel, PIECES } from './keeperModel';
import { TOP } from './plan';
import { SIGN, type Sign, type Signs } from './signs';

const SCALE = 1.62;
/** what his whole armour lets through, and while he catches his breath */
const STILL = 0.8, WHOLE = 0.25, BREATH = 0.45, REEL = 0.65;
/** a blow taken back this shortly before it lands trips him */
const DOT = 0.24;
type Move = 'enter' | 'walk' | 'swing' | 'swung' | 'raise' | 'down' | 'call' | 'throw' | 'aim' | 'rush' | 'point' | 'push' | 'spread' | 'toll' | 'ring' | 'rest' | 'reel' | 'open' | 'hang' | 'mend' | 'shift' | 'spent' | 'gone';
/** how far the hand he carries reaches */
const REACH = 4.7;
type Blow = 'rest' | 'swing' | 'slam' | 'hours' | 'cog' | 'rush' | 'hand' | 'bell' | 'shears';

/** what helps, for whoever was caught twice */
const HINTS: Record<string, () => ReturnType<typeof m>> = {
  swing: () => m('He swings his blade across. Step back out of the red, or get behind him'), slam: () => m('A ring is running at you. Jump over it, or hold {key} and it runs back', { key: RiftUI.press(m('the clock button')) }), hours: () => m('Weights are falling into the blue rings. Get out, or hold {key}: they rise, and then come down on him', { key: RiftUI.press(m('the clock button')) }), cog: () => m('Get off the blue lane. Once the wheel has flown past, hold {key}: it flies back and hits him', { key: RiftUI.press(m('the clock button')) }),
  rush: () => m('He is about to charge and cannot stop. Get off the red lane'), hand: () => m('You cannot jump the great hand. When it is almost upon you, hold {key}: it turns back and sweeps him away', { key: RiftUI.press(m('the clock button')) }), bell: () => m('The whole floor is falling. Hold {key} until every piece is back in its place', { key: RiftUI.press(m('the clock button')) }), shears: () => m('The two hands close on you from both sides. Hold {key}: they swing back and strike him', { key: RiftUI.press(m('the clock button')) }), again: () => m('The shadow is about to repeat his last blow. Get out of the ring, and lure him into it'), round: () => m('A ring is running at you. Jump as it reaches your feet'),
};

/** How he is, for the other games. */
export interface KeeperTold { s: Move; t: number; p: [number, number, number, number]; ph: number; hp: number; max: number; q: number; l: number; a: ArenaTold }
const r2 = (v: number): number => Math.round(v * 100) / 100;

export class Keeper implements Him {
  maxHp = 1700;
  hp = this.maxHp;
  phase = 0;
  spent = false;
  readonly pos = { x: 0, y: TOP + 2.4, z: 0 };
  state: Move = 'enter';
  t = 0;
  readonly log = { hits: 0, opens: 0, reels: 0, blows: {} as Record<string, number>, hurt: {} as Record<string, number>, dealt: {} as Record<string, number> };
  readonly arena: Arena;
  private actor: Actor;
  x = 0; z = 0; private y = 0; private yaw = Math.PI;
  private dx = 0; private dz = 1;
  private n = 0; private last = ''; private trick = 0; private wait = 1; private struck = false; private brief = false; private long = 4; private due = 99; private sway = 0; private tricks = 0; private thrownBy = '';
  private lane: Sign | null = null; private mark: Sign | null = null;
  private armour = [1, 1, 1, 1, 1, 1, 1]; private walked = 0; private moved = 0; private clang = 0; private vx = 0; private vz = 0; private left = 0;

  constructor(private run: Run, private pack: Pack, private signs: Signs, private hearts: (n: number) => void) {
    const kind: Kind = { id: 'keeper', hp: this.maxHp, box: { w: 1.9, h: 4.6 }, weight: 1, speed: 0, flies: true, model: keeperModel, scale: SCALE, burst: 0x4a5264,
      think: (a) => this.place(a), pose: (a, dt) => this.pose(a, dt), guard: (a, dmg, h) => this.guard(a, dmg, h) };
    this.actor = run.actors.add(kind, 0, TOP, 0); this.actor.awake = true;
    this.arena = new Arena(run, pack, signs, this);
  }
  /** `stage`: how many you have been through already (0 to 2) */
  begin(brief: boolean, stage = 0): void { this.done = stage; this.hp = this.maxHp * (1 - stage / 3); this.brief = brief; this.y = 40; this.place(this.actor); this.enter('enter'); }
  private done = 0;
  get entrance(): number { return this.brief ? 1.3 : 3.6; }
  /** thrown off his feet: everything gets in */
  get open(): boolean { return this.state === 'open' || this.state === 'hang' || this.state === 'reel'; }
  get away(): boolean { return this.spent || this.state === 'enter' || this.state === 'shift' || this.state === 'gone' || this.state === 'open' || this.state === 'hang'; }
  private enter(s: Move): void { this.state = this.actor.state = s; this.t = 0; this.struck = false; this.due = 99; }
  private at(name: RiftSfx, pitch = 0, vol = 1, in_ = 0): void { this.run.sfx(name, { x: this.x, y: TOP + 2, z: this.z, pitch, vol, in: in_ }); }
  /** how far off you are, and whoever he is after */
  private od(): number { const p = this.run.player.pos; return Math.hypot(p.x - this.x, p.z - this.z); }
  private pd(): number { const p = this.prey.pos; return Math.hypot(p.x - this.x, p.z - this.z); }

  // --- friends: every game plays him, and he does what whoever leads says ----------------------------------
  led = true;
  private preyId = -1;
  private wrong = 0; private toldT = 0; private ex = 0; private ez = 0; private from: number | null = null;
  private get prey(): Prey { const q = this.run.party; return q ? q.prey(this.preyId) : (this.run.player as unknown as Prey); }
  tougher(k: number): void { this.maxHp = Math.round(this.maxHp * k); this.actor.maxHp = this.maxHp; }
  /** up here, and on your feet */
  private up(p: Prey): boolean { return !p.dead && p.pos.y > TOP - 4; }
  private get here(): boolean { return !this.run.party || this.run.player.pos.y > TOP - 4; }
  /** Whom next? Seldom the same one twice. */
  private choose(): void {
    const q = this.run.party;
    if (!q) return;
    const all = q.standing().filter((s) => this.up(s.p)), l = all.length > 1 && Math.random() < 0.75 ? all.filter((s) => s.id !== this.preyId) : all;
    if (l.length) this.preyId = l[Math.floor(Math.random() * l.length)].id;
  }
  private tells(...t: Told): void { this.run.party?.level(...t); }
  /** Whoever led is gone, or is back. */
  lead(on: boolean): void { this.led = on; if (on) { this.choose(); this.wait = Math.max(this.wait, 0.5); } }
  tell(): KeeperTold { return { s: this.state, t: r2(this.t), p: [r2(this.x), r2(this.y), r2(this.z), r2(this.yaw)], ph: this.phase, hp: r2(this.hp), max: this.maxHp, q: this.preyId, l: this.long, a: this.arena.tell() }; }
  take(k: KeeperTold): void {
    if (this.led || this.state === 'gone' || !k) return;
    this.maxHp = this.actor.maxHp = k.max; this.preyId = k.q;
    if (!this.spent) this.hp = k.s === 'spent' ? this.hp : k.hp;
    const [x, y, z, yaw] = k.p; this.ex = x - this.x; this.ez = z - this.z;
    if (Math.hypot(this.ex, this.ez) > 5) { this.x = x; this.z = z; this.ex = this.ez = 0; }
    if (this.state === 'enter' && k.s !== 'enter') { this.phase = k.ph; this.y = y; this.yaw = yaw; this.long = k.l; this.enter(k.s); this.t = k.t; if (k.ph > 1) this.arena.part(true); } // (you have only just come)
    else if (k.s === this.state) { this.wrong = 0; if (Math.abs(this.t - k.t) > 0.3) this.t = k.t; } else if (++this.wrong > 1) { // (word of it was lost)
      this.wrong = 0;
      if (k.s === 'spent') { this.phase = 3; this.fall(); } else if (k.ph > this.phase) this.shift(); else { this.put(); this.long = k.l; this.enter(k.s); this.t = k.t; this.y = y; }
    }
    this.arena.take(k.a);
  }
  hear(t: Told): void {
    const n = t.slice(1) as number[];
    if (this.led) { // what a friend did to him
      if (t[0] === 'kd' && !this.away && this.state !== 'enter') { this.lose(n[0], t[2] as string); this.actor.hp = Math.max(2, this.hp); } else if (t[0] === 'kt') this.stagger('dot', 12);
      return;
    }
    if (t[0] === 'kb') {
      if (this.spent || this.state === 'enter' || this.state === 'shift') return;
      this.preyId = n[1]; this.ex = n[2] - this.x; this.ez = n[3] - this.z; this.put(); this.last = t[1] as string; this.start(t[1] as Blow, t[5] as number[]);
    } else if (t[0] === 'kh') { // something of his own got at him
      const [how, dmg, secs, x, z] = t.slice(1) as [string, number, number, number, number];
      this.x = x; this.z = z; this.ex = this.ez = 0;
      if (secs > 0) this.throws(how, dmg, secs); else this.staggers(how, dmg);
    } else if (t[0] === 'ks') { if (n[0] > this.phase) this.shift(); } else if (t[0] === 'kf') { if (!this.spent) { this.hp = 0; this.fall(); } }
  }
  /** A frame of being put right by them. */
  private right(dt: number): void {
    const q = this.run.party!;
    if (this.led) { if (q.with && (this.toldT -= dt) <= 0) { this.toldT = 0.4; this.tells('k', this.tell()); } return; }
    const k = 1 - Math.exp(-5 * dt); this.x += this.ex * k; this.z += this.ez * k; this.ex *= 1 - k; this.ez *= 1 - k;
  }
  // --- the answer, once, for whoever died of the same blow twice: time runs back by itself --------------
  private help = ''; private going = 0;
  /** is it the tower that holds the key just now? */
  get helping(): boolean { return this.going > 0; }
  private teach(b: Blow): void { if (this.run.blows.show(b)) { this.help = b; this.going = 0; } }
  private lesson(dt: number): void {
    const A = this.arena, h = A.hands, p = this.run.player.pos, was = this.going;
    let now = false, over = false;
    if (!this.here) return;
    if (this.away && !this.going) { this.help = ''; return; }
    if (this.help === 'hand' || this.help === 'shears') {
      over = !h && was > 0 || !!h?.gone;
      if (h && !over) now = was > 0 || (h.kind === 'shears' ? h.t > 1.1 : h.t > 0.4 && ((d) => d > -0.4 && d < 0.7)(turnTo(A.angles(h)[0], Math.atan2(p.x, -p.z)) * h.dir));
    } else if (this.help === 'bell') { over = !A.bell && was > 0; now = !!A.bell && (was > 0 || A.bell.most >= 6); }
    else if (this.help === 'slam') { const l = A.rings.filter((q) => q.dmg); over = !l.length && was > 0; now = l.length > 0 && (was > 0 || l.some((q) => q.r > 1.8)); }
    else if (this.help === 'hours') { over = was > 0.8; now = !over && (was > 0 || A.weights.some((q) => q.t >= 1.15)); }
    else if (this.help === 'cog') { over = was > 0 && !A.cogs.length; now = was > 0 || A.cogs.some((q) => q.t > 0.45); }
    if (over || was > 3.5) { this.help = ''; this.going = 0; this.run.ui.say(m('That was {key}, held down. Now you try', { key: RiftUI.press(m('the clock button')) }), 3.2); return; }
    if (now) { this.going += dt; const t = this.pack.time; t.sand = Math.max(t.sand, 0.7); }
  }
  private hit(dmg: number, x: number, z: number, push: number, by: string): boolean { return this.here && this.pack.strike(dmg, x, z, push, by); }
  private warn(id: string, secs: number, trick = false, lasts = 0): void { this.log.blows[id] = (this.log.blows[id] ?? 0) + 1; if (this.here) this.run.blows.warn(id, { from: this.actor, secs, hint: HINTS[id]?.(), trick, lasts }); }

  // --- being hit -------------------------------------------------------------------------

  private guard(a: Actor, dmg: number, h: Hit): number {
    if (this.spent || this.state === 'enter' || this.state === 'shift') return 0;
    const echo = h.from === 'world', open = this.open;
    if (open && !echo) this.pack.past.blow(a, this.pack.time.w, dmg, h.heavy);
    // (time stands still, for him as well: nothing turns a blow aside, though it isn't as if he lay open)
    const still = (this.run.great.on || this.pack.time.still > 0) && !echo;
    a.dull = !open && !echo && !still && this.state !== 'rest';
    if (still && !open) dmg *= STILL;
    else if (!open && !echo) {
      this.clang = 1; this.at('block', a.dull ? -6 : 0);
      const l = Math.hypot(h.x - this.x, h.z - this.z) || 1;
      for (let i = 0, n = particles.amount(8); i < n; i++) particles.add({ kind: P.PIXEL, x: this.x + (h.x - this.x) / l, y: TOP + 1.6 + Math.random(), z: this.z + (h.z - this.z) / l, vx: (Math.random() - 0.5) * 7, vy: Math.random() * 4, vz: (Math.random() - 0.5) * 7, life: 0.3, size: 0.055, grow: 0.02, ...(a.dull ? { r: 0.378, g: 0.387, b: 0.368 } : { r: 0.72, g: 0.81, b: 0.8 }), lit: LIT.SELF, outT: 0.2 });
      dmg *= this.state === 'rest' ? BREATH : h.breaks ? WHOLE * 1.6 : WHOLE;
    }
    if (this.state === 'reel' && !echo) dmg *= REEL;
    this.log.hits++;
    return this.lose(dmg, echo ? 'echo' : open ? 'open' : 'whole');
  }
  /** what is left of him; says how much of it counts for the body */
  private lose(dmg: number, how: string): number {
    if (!this.led) { // (whoever leads says when it is enough)
      this.tells('kd', r2(dmg), how); this.log.dealt[how] = (this.log.dealt[how] ?? 0) + dmg;
      this.hp = Math.max(this.phase < 3 ? this.maxHp * (1 - this.phase / 3) + 1 : 1, this.hp - dmg);
      return Math.min(dmg, this.actor.hp - 1);
    }
    const floor = this.phase < 3 ? this.maxHp * (1 - this.phase / 3) : 0, was = this.hp;
    this.hp = Math.max(floor, this.hp - dmg); this.log.dealt[how] = (this.log.dealt[how] ?? 0) + was - this.hp;
    if (this.hp <= 0) this.fall(); else if (this.hp <= floor) this.shift();
    return Math.min(dmg, this.actor.hp - 1);
  }
  /** by something of his own: a number over his head, and a blow in the ears */
  private own(dmg: number, how: string): void {
    this.actor.flash = 1; this.run.host.entities.onPlayerHit?.({ x: this.x, y: TOP + 3.6 + this.y, z: this.z }, Math.round(dmg), true, false);
    const c = this.run.combat; c.combo++; c['comboT'] = 2.4; c.tally.hits++; c.tally.best = Math.max(c.tally.best, c.combo);
    if (this.led) this.lose(dmg, how);
    this.actor.hp = Math.max(2, this.hp);
  }
  stagger(how: string, dmg: number): void {
    if (this.away) return;
    if (!this.led) { if (how === 'dot') this.tells('kt'); return; } // (all the rest whoever leads sees as well)
    this.tells('kh', how, dmg, 0, r2(this.x), r2(this.z));
    this.staggers(how, dmg);
  }
  private staggers(how: string, dmg: number): void {
    this.log.reels++; this.put(); this.scatter(10); this.at('hitHeavy', 2); this.run.shake(0.25, 0.14); this.pack.time.give(0.7);
    if (this.state !== 'reel') { const l = Math.hypot(this.x, this.z) || 1; this.vx = -this.x / l * 2; this.vz = -this.z / l * 2; }
    this.enter('reel'); this.own(dmg, how);
  }
  thrown(how: string, dmg: number, secs: number): void {
    if (this.away || !this.led) return;
    this.tells('kh', how, dmg, secs, r2(this.x), r2(this.z));
    this.throws(how, dmg, secs);
  }
  private throws(how: string, dmg: number, secs: number): void {
    if (this.run.party) this.arena.got(how);
    if (how === 'hand' || how === 'shears') this.run.blows.off(how); else if (this.arena.hands) { this.run.blows.off(this.arena.hands.kind); this.arena.hands.gone = true; } // (nobody pushes it any more)
    this.log.opens++; this.thrownBy = how; this.put(); this.long = secs; this.pack.time.give(1.6); this.hearts(4);
    if (!reducedMotion()) this.run.combat.stop = Math.max(this.run.combat.stop, 0.14);
    this.at('break'); this.at('gate', 5, 0.7); this.scatter(34); this.run.shake(0.6, 0.3); this.run.punch(0, 7);
    if (how === 'hand' || how === 'shears') { const l = Math.hypot(this.x, this.z) || 1; this.vx = -this.x / l * 13; this.vz = -this.z / l * 13; } else this.vx = this.vz = 0;
    this.enter(how === 'fell' ? 'hang' : 'open'); this.own(dmg, how);
  }
  /** The key went down. Whoever does that just before a blow of his lands trips him. */
  caught(): void { if (this.due < DOT && this.due > -0.12 && this.od() < 6) { this.pack.dot(null); this.pack.seen.back++; this.stagger('dot', 12); } }

  /** He goes on another way. */
  private shift(): void {
    if (this.led) this.tells('ks', this.phase + 1);
    this.phase++; this.put(); this.arena.clear(true); this.enter('shift'); this.n = this.trick = 0; this.last = ''; this.hearts(10); this.pack.time.give(9); this.pack.past.clear();
    const two = this.phase === 2;
    const act = (): void => { if (two) this.arena.part(true); this.arena.ring(this.x, this.z, 14, 0); this.at('impact'); this.at('hour', -5); };
    if (!this.here) { act(); return; }
    this.run.stage({ title: two ? m('The floor comes apart') : m('He has learnt from you'), sub: two ? m('The edge of the floor falls away. Stay near the middle') : m('Each of his blows now falls a second time'), at: this.pos, far: 10, high: 3.5, secs: 2.5, act });
  }
  private fall(): void {
    if (this.led) this.tells('kf');
    this.spent = true; this.put(); this.arena.clear(true); this.enter('spent');
    if (!reducedMotion()) this.run.combat.stop = 0.5;
    this.run.shake(0.6, 0.3); this.at('fall'); this.scatter(50);
  }
  /** what he was about to do comes to nothing */
  private put(): void { for (const s of [this.lane, this.mark]) if (s) s.on = false; this.lane = this.mark = null; for (const id of ['swing', 'slam', 'rush', 'cog']) this.run.blows.off(id); if (this.state === 'toll' || this.state === 'ring') this.run.blows.off('bell'); }
  private scatter(n: number, x = this.x, z = this.z): void { for (let i = 0, c = particles.amount(n); i < c; i++) { const u = Math.random() * 6.28, v = 2 + Math.random() * 6; particles.add({ kind: P.PIXEL, x, y: TOP + 1 + Math.random() * 3, z, vx: Math.cos(u) * v, vy: 2 + Math.random() * 6, vz: Math.sin(u) * v, life: 0.9, size: 0.2, grow: 0.08, r: 0.2, g: 0.18, b: 0.14, grav: 15, drag: 0.6, lit: LIT.WORLD, outT: 0.2 }); } }

  // --- what next ---------------------------------------------------------------------------

  private next(): void {
    this.choose();
    const d = this.pd(), f = this.phase;
    if (this.n >= (f === 3 ? 5 : 4)) { this.n = 0; this.start('rest'); return; }
    this.n++; this.trick++;
    let pick: Blow;
    if (this.trick > (this.tricks ? 4 : 2) && !this.arena.hands && !this.arena.bell) { this.trick = 0; pick = f === 1 ? 'hand' : f === 2 ? 'bell' : this.tricks % 3 === 1 ? 'hand' : 'shears'; } else {
      const all: Blow[] = f === 1 ? (d < 5 ? ['swing', 'slam', 'hours'] : ['slam', 'hours']) : f === 2 ? (d < 5 ? ['swing', 'slam', 'cog', 'rush'] : ['rush', 'cog', 'slam', 'hours']) : d < 5 ? ['swing', 'slam', 'rush', 'hours'] : ['rush', 'cog', 'slam', 'hours'];
      const can = all.filter((q) => q !== this.last && !(q === 'hours' && this.arena.weights.length > 3));
      if (!can.length) { this.n--; this.trick--; this.wait = 0.4; return; } // (nothing fits from here: he comes nearer)
      pick = can[Math.floor(Math.random() * can.length)];
    }
    this.last = pick;
    this.start(pick);
  }
  /** (tests ask for one) */
  start(b: Blow, g: number[] = []): void {
    const p = this.prey.pos, quick = this.phase === 3 ? 0.82 : 1; let a = Math.atan2(p.x, -p.z);
    if (this.led) { // (what is left to chance is settled here, for all of them)
      if (b === 'hours') g = this.places(); else if (b === 'hand') { const dir = Math.random() < 0.5 ? 1 : -1; g = [a - dir * 1.9, dir]; } else if (b === 'shears') g = [a]; else if (b === 'bell' && this.run.party) g = [this.arena.hour(p.x, p.z)];
      this.tells('kb', b, this.preyId, r2(this.x), r2(this.z), g);
    } else if (!g.length && (b === 'hand' || b === 'shears')) return;
    if (b === 'rest') { this.enter('rest'); this.at('retry', -6, 0.5); return; }
    if (b === 'swing') { this.enter('swing'); this.warn('swing', 0.85 * quick); this.at('warnSweep', 2, 0.7, 0); }
    else if (b === 'slam') { this.enter('raise'); this.warn('slam', 1.15 * quick); }
    else if (b === 'hours') this.call(g);
    else if (b === 'cog') { this.enter('throw'); this.left = this.phase === 3 ? 3 : 2; this.warn('cog', 0.75); this.at('warnSweep', 5, 0.8, 0); }
    else if (b === 'rush') { this.enter('aim'); this.lane = this.signs.get(SIGN.LANE, 0, 0, 1.5, 7); this.warn('rush', 0.85 * quick); this.at('warnSweep', 0, 1, 0); }
    else {
      const t = this.pack.time; this.tricks++; t.sand = Math.max(t.sand, Math.min(t.max, b === 'hand' ? 2.4 : 3.4)); // (the glass is turned over for you)
      if (b === 'hand') { const dir = g[1] as 1 | -1; this.sway = dir; this.arena.hand(g[0], dir, this.phase === 3 ? 2.7 : 3.1); this.enter('point'); this.warn('hand', HAND_WARN + HAND_ON, true, 2.6); this.at('warnWind', 0, 1, Math.max(0, HAND_WARN - WARN_SECS.warnWind)); }
      else if (b === 'shears') { a = g[0]; this.arena.shears(a, 2.5); this.enter('spread'); this.warn('shears', SHEAR_WARN + SHEAR_ON, true, 1.4); this.at('warnWind', -3, 1, Math.max(0, SHEAR_WARN - WARN_SECS.warnWind)); }
      else { this.enter('toll'); this.from = g[0] ?? null; this.warn('bell', 3.2, true, 3); this.at('warnWind', -5, 1, 0); }
    }
    this.teach(b);
  }
  /** The hours come down: where you stand, between you and him, and round about. */
  private call(g: number[]): void {
    this.enter('call'); this.warn('hours', 1.15); this.at('warnTiles', -5, 1, 1.15 - WARN_SECS.warnTiles);
    for (let i = 0; i < g.length; i += 3) this.arena.weight(g[i], g[i + 1], g[i + 2]);
  }
  /** x, z, how much later, of each */
  private places(): number[] {
    const l: number[] = [], p = this.prey.pos, n = this.phase === 1 ? 4 : 3, k = this.pd() > 6 ? 0.5 : 0.75, off = Math.random() * 6.28, most = this.phase === 1 ? 16 : RIM - 2.4;
    for (let i = 0; i < n; i++) {
      let x = i === 0 ? p.x : i === 1 ? this.x + (p.x - this.x) * k + (p.x - this.x) * 0 : p.x + Math.sin(off + i * 2.1) * 5.2, z = i === 0 ? p.z : i === 1 ? this.z + (p.z - this.z) * k : p.z + Math.cos(off + i * 2.1) * 5.2;
      const r = Math.hypot(x, z); if (r > most) { x *= most / r; z *= most / r; }
      if (i === 1 && Math.hypot(x - p.x, z - p.z) < 3) continue;
      l.push(x, z, i * 0.12);
    }
    // (one more for everybody else up here)
    if (this.run.party) for (const s of this.run.party.standing()) if (s.id !== this.preyId && this.up(s.p) && Math.hypot(s.p.pos.x, s.p.pos.z) < most) l.push(r2(s.p.pos.x), r2(s.p.pos.z), 0.24);
    return l;
  }

  // --- each frame -----------------------------------------------------------------------------

  /** `free`: he does not mind where there is no floor */
  private step(x: number, z: number, v: number, dt: number, free = false): void {
    const dx = x - this.x, dz = z - this.z, l = Math.hypot(dx, dz) || 1, q = Math.min(l, v * dt);
    let nx = this.x + dx / l * q, nz = this.z + dz / l * q;
    const r = Math.hypot(nx, nz); if (r > 16.6) { nx *= 16.6 / r; nz *= 16.6 / r; }
    // round whatever lies there
    for (const w of this.arena.weights) if (w.up < 4.2) { const ex = nx - w.x, ez = nz - w.z, e = Math.hypot(ex, ez) || 1; if (e < 2.1) { const s = Math.sign(ex * dz - ez * dx) || 1; nx = w.x + ex / e * 2.1 + dz / l * s * v * dt * 0.7; nz = w.z + ez / e * 2.1 - dx / l * s * v * dt * 0.7; } }
    if (!free && !this.arena.firm(nx, nz) && this.arena.firm(this.x, this.z)) return; // (he looks where he goes)
    this.moved = Math.hypot(nx - this.x, nz - this.z) / Math.max(dt, 1e-3); this.x = nx; this.z = nz;
  }
  private look(x: number, z: number, rate: number, dt: number): void { this.yaw += turnTo(this.yaw, Math.atan2(this.x - x, this.z - z)) * share(rate, dt); }
  /** a blow's shadow stays behind, to fall once more */
  private echo(kind: 'slam' | 'swing', bx: number, bz: number, r: number): void { if (this.phase === 3) this.arena.shade(kind, this.x, this.z, this.yaw, bx, bz, r); }

  /** `step`: seconds gone by in the tower (< 0: back); his own go by with `dt`. */
  update(step: number, dt: number): void {
    if (dt <= 0) return;
    const run = this.run, p = run.player, arena = this.arena, quick = this.phase === 3 ? 0.82 : 1;
    this.t += dt; this.moved = 0; this.clang = Math.max(0, this.clang - dt * 4); this.due -= dt;
    arena.update(step, dt); if (this.help) this.lesson(dt);
    if (run.party) { this.right(dt); if (this.led && !this.up(this.prey)) this.choose(); }
    const q_ = this.prey, px = q_.pos.x, pz = q_.pos.z, ox = p.pos.x, oz = p.pos.z;
    // nothing under his feet any more
    if (!this.away && this.y < 0.5 && !arena.firm(this.x, this.z)) { arena.did.fell = (arena.did.fell ?? 0) + 1; this.thrown('fell', 60, 5); }
    switch (this.state) {
      case 'enter': {
        const T0 = this.entrance, k = clamp01((this.t - T0 * 0.4) / 0.55);
        this.y = 40 * (1 - k * k);
        if (k >= 1 && !this.struck) { this.struck = true; this.at('slam', -7); this.at('impact'); run.shake(0.9, 0.4); arena.dust(0, 0, 40, 9); arena.ring(0, 0, 12, 0); if (this.done) arena.part(true); }
        this.look(px, pz, 5, dt);
        if (this.t >= T0) { this.phase = 1 + this.done; this.wait = 0.6; this.enter('walk'); }
        break;
      }
      case 'walk': {
        this.look(px, pz, 5, dt);
        const v = this.phase === 3 ? 3.9 : this.phase === 2 ? 3.3 : 2.9;
        if (this.pd() > 3) this.step(px, pz, step < 0 ? v * 1.25 : v, dt); // (he makes for you while you are busy)
        else if (this.thin < 0.7) this.step(this.x + (this.x < px ? -4 : 4), this.z, v, dt); // (out of the picture's way)
        else if (this.pd() < 2.3) this.step(this.x * 2 - px, this.z * 2 - pz, v * 0.8, dt); // (and leaves you room to stand)
        if (step >= 0 && (this.wait -= dt) <= 0 && this.led && !q_.dead) this.next();
        break;
      }
      case 'swing': { // the hand he carries, once across in front of him
        const W = 0.85 * quick, k = clamp01(this.t / W);
        if (!this.mark) this.mark = this.signs.get(SIGN.FAN, px, pz, REACH);
        if (this.t < W * 0.5) { this.look(px, pz, 9, dt); this.step(px, pz, 3.2, dt); }
        const x = this.x - Math.sin(this.yaw) * 2.1, z = this.z - Math.cos(this.yaw) * 2.1; if (this.mark) { this.mark.x = this.x; this.mark.z = this.z; this.mark.yaw = this.yaw; this.mark.k = k; }
        this.due = W - this.t; this.actor.heat = Math.max(this.actor.heat, k * 0.4);
        if (k >= 1) { if (this.mark) this.mark.on = false; this.mark = null; this.enter('swung'); this.at('sweep', -2); if (this.od() < REACH + 0.1 && (this.od() < 1.3 || Math.abs(turnTo(this.yaw, Math.atan2(this.x - ox, this.z - oz))) < 1.15 + 0.3 / Math.max(1, this.od())) && p.pos.y - TOP < 1.9) this.hit(4, this.x, this.z, 9, 'swing'); this.echo('swing', x, z, 2.9); }
        break;
      }
      case 'swung': if (this.t > 0.6) this.resume(0.4); break;
      case 'raise': { // the hand goes up, a dial fills under where it will fall
        const W = 1.15 * quick, k = clamp01(this.t / W);
        if (!this.mark) { this.mark = this.signs.get(SIGN.DISC, px, pz, 3); this.at('warnSweep', -5, 1, Math.max(0, W - WARN_SECS.warnSweep)); }
        const q = this.mark;
        if (this.t < W * 0.45) { this.look(px, pz, 9, dt); const d = Math.min(4.4, this.pd()), l = this.pd() || 1; if (q) { q.x = this.x + (px - this.x) / l * d; q.z = this.z + (pz - this.z) / l * d; } if (this.pd() > 4) this.step(px, pz, 5, dt); }
        if (q) q.k = k; this.due = W - this.t;
        this.actor.heat = Math.max(this.actor.heat, k * 0.4);
        if (k >= 1) {
          const x = q?.x ?? px, z = q?.z ?? pz; if (q) q.on = false; this.mark = null;
          this.enter('down'); run.sfx('impact', { x, y: TOP, z }); run.shake(0.4, 0.26); arena.dust(x, z, 26, 7);
          if (Math.hypot(ox - x, oz - z) < 2.75 && p.pos.y - TOP < 1.6) this.hit(5, this.x, this.z, 9, 'slam');
          arena.ring(x, z, 9.5, 3, 'slam'); this.echo('slam', x, z, 3);
          if (Math.hypot(x, z) > RIM - 1) arena.drop(arena.hour(x, z));
        }
        break;
      }
      case 'down': if (this.t > 0.75 * quick) this.resume(0.45); break;
      case 'call': this.look(px, pz, 3, dt); if (this.t > 1.2) this.resume(0.7); break;
      case 'throw': { // wheels off his back, one after another
        const W = 0.75, k = clamp01(this.t / W);
        this.look(px, pz, 8, dt); this.actor.heat = Math.max(this.actor.heat, k * 0.4);
        { if (!this.lane && this.t < W) this.lane = this.signs.get(SIGN.TRACK, this.x, this.z, 0.95, 7.5); const s = this.lane, l = this.pd() || 1; if (s) { s.x = this.x + (px - this.x) / l * 8; s.z = this.z + (pz - this.z) / l * 8; s.yaw = Math.atan2(px - this.x, pz - this.z); s.k = k; } }
        if (k >= 1 && this.t >= W + (this.phase === 3 ? 0.22 : 0.42) * (this.phase === 3 ? 3 - this.left : 2 - this.left)) {
          const l = this.pd() || 1, a = Math.atan2(px - this.x, pz - this.z) + (this.phase === 3 ? (this.left - 2) * 0.26 : 0); void l;
          arena.cog(this.x + Math.sin(a) * 1.4, this.z + Math.cos(a) * 1.4, Math.sin(a), Math.cos(a)); this.at('swish', -4); this.at('cog', 3, 0.6);
          if (--this.left <= 0) { if (this.lane) this.lane.on = false; this.lane = null; this.enter('swung'); }
        }
        break;
      }
      case 'aim': {
        const W = 0.85 * quick, k = clamp01(this.t / W), s = this.lane;
        if (this.t < W * 0.6) { this.look(px, pz, 10, dt); const l = this.pd() || 1; this.dx = (px - this.x) / l; this.dz = (pz - this.z) / l; }
        if (s) { s.x = this.x + this.dx * 7; s.z = this.z + this.dz * 7; s.yaw = Math.atan2(this.dx, this.dz); s.k = k; }
        this.actor.heat = Math.max(this.actor.heat, k * 0.5); this.due = W + 0.1 - this.t;
        if (k >= 1) { if (s) s.on = false; this.lane = null; this.enter('rush'); this.at('dive', -3); }
        break;
      }
      case 'rush': {
        const k = this.t / 0.62; this.step(this.x + this.dx * 5, this.z + this.dz * 5, 25 * (1 - k * 0.5), dt, true);
        if (!this.struck && this.od() < 2 && p.pos.y - TOP < 2.5) { this.struck = true; this.hit(4, this.x - this.dx, this.z - this.dz, 10, 'rush'); }
        if (particles.room(0.6)) arena.dust(this.x, this.z, 2, 2);
        if (k >= 1) this.resume(0.75);
        break;
      }
      case 'point': case 'push': { // the great hand: he goes round behind it, his shoulder to it
        const h = arena.hands;
        if (!h || h.kind !== 'hand') { this.resume(0.6); break; }
        const [a] = arena.angles(h), my = Math.atan2(this.x, -this.z), want = a - h.dir * (h.t < 0 ? 0.55 : 0.4), far = turnTo(my, want), v = h.t < 0 ? 9 : 6.2, r = 7.5, q = my + Math.sign(far) * Math.min(Math.abs(far), 0.35), tx = Math.sin(h.t < 0 ? want : q) * r, tz = -Math.cos(h.t < 0 ? want : q) * r;
        if (h.t >= 0 && this.state === 'point') this.enter('push');
        if (step >= 0 && (h.t < 0 || far * h.dir > 0.02)) this.step(tx, tz, v, dt, true);
        this.look(this.x + Math.cos(my) * h.dir * 4, this.z + Math.sin(my) * h.dir * 4, 9, dt);
        break;
      }
      case 'spread': { // two hands: he stands where they come from, and draws them together
        const h = arena.hands;
        if (!h || h.kind !== 'shears') { this.resume(0.6); break; }
        this.step(-Math.sin(h.at) * 9, Math.cos(h.at) * 9, 12, dt, true); this.look(0, 0, 9, dt);
        break;
      }
      case 'toll': // into the middle, and the hand goes up over the bell of the face
        this.step(0, 0, 11, dt, true); this.look(px, pz, 5, dt); this.actor.heat = Math.max(this.actor.heat, clamp01(this.t) * 0.5);
        if (this.t > 0.9) { this.enter('ring'); arena.startBell(this.from ?? arena.hour(px, pz)); this.at('hour', -7); run.shake(0.4, 0.2); }
        break;
      case 'ring': this.look(px, pz, 2, dt); if (!arena.bell) this.resume(0.9); break;
      case 'rest': if (this.t > 1.5) this.resume(0.3); break;
      case 'reel': this.slide(dt, 4); if (this.t > 1.5) this.resume(0.25); break;
      case 'open': this.slide(dt, 5); if (this.t > this.long) this.enter('mend'); break;
      case 'hang': { const r = Math.hypot(this.x, this.z) || 1, k = clamp01(this.t / 0.25), w = RIM - 0.4; this.x += (this.x / r * w - this.x) * k; this.z += (this.z / r * w - this.z) * k; this.y = damp(this.y, -2, 9, dt); this.look(0, 0, 8, dt); if (this.t > this.long) { this.x *= (w - 2.4) / w; this.z *= (w - 2.4) / w; this.enter('mend'); } break; }
      case 'mend': this.y = damp(this.y, 0, 12, dt); if (!this.struck) { this.struck = true; this.at('gate', 2, 0.7); this.mark = this.signs.get(SIGN.DISC, this.x, this.z, 3); this.warn('round', 0.7); } if (this.mark) this.mark.k = clamp01(this.t / 0.7); if (this.t > 0.7) { this.y = 0; this.put(); arena.ring(this.x, this.z, 7, 2); this.at('impact', 0, 0.6); run.shake(0.2, 0.12); this.n = 0; this.resume(0.5); } break;
      case 'shift': this.y = damp(this.y, 0, 9, dt); this.step(0, 0, 9, dt, true); this.look(px, pz, 5, dt); if (!run.show.on && this.t > (run.party ? 2.6 : 0.3)) { this.y = 0; this.resume(0.5); } break;
      case 'spent': this.y = damp(this.y, 0, 5, dt); this.step(0, 0, 2, dt, true); if (this.t > 0.8) this.look(this.x, this.z + 9, 3, dt); // (so that the small one inside is seen)
        break;
      case 'gone': break;
    }
    this.walked += this.moved * dt; this.bare(dt);
    this.pos.x = this.x; this.pos.z = this.z; this.pos.y = TOP + 2.4 + this.y;
  }
  /** 1 .. 0.2: how solid he looks. You are seen through him when he stands between you and the camera. */
  private thin = 1; private drawn = 0;
  private bare(dt: number): void {
    const p = this.run.player.pos, c = this.run.host.renderer.camera.position, foot = TOP + this.y; let over = false;
    for (const h of [0.4, 1.4]) {
      const x = p.x - this.x, z = p.z - this.z, dx = c.x - p.x, dy = c.y - p.y - h, dz = c.z - p.z, k = Math.max(0, Math.min(1, -(x * dx + z * dz) / (dx * dx + dz * dz || 1))), y = p.y + h + dy * k;
      if (k > 0 && y > foot && y < foot + 5.2 && Math.hypot(x + dx * k, z + dz * k) < 1.25) over = true;
    }
    this.thin = damp(this.thin, over && !this.spent && !this.run.show.on ? 0.2 : 1, over ? 12 : 6, dt); if (this.thin > 0.995) this.thin = 1;
    this.actor.see(this.thin); const q = this.thin < 1 ? 6 : 0;
    if (this.drawn !== q) { this.drawn = q; this.actor.group.traverse((o) => { o.renderOrder = q; }); } // (drawn after you, or you would not show)
  }
  private slide(dt: number, brake: number): void { const f = Math.exp(-brake * dt); this.x += this.vx * dt; this.z += this.vz * dt; this.vx *= f; this.vz *= f; const r = Math.hypot(this.x, this.z), most = this.arena.loose ? RIM - 1.2 : 16; if (r > most) { this.x *= most / r; this.z *= most / r; } }
  private resume(wait: number): void { this.wait = wait * (this.phase === 3 ? 0.45 : 1); this.enter('walk'); }

  // --- drawing ------------------------------------------------------------------------------------

  draw(d: Draw): void {
    this.arena.draw(d, this.pack.time.cold);
    if (this.spent) return;
    // (and what he is about to do: red at his side for the blade, blue over his head for what falls)
    const side = this.state === 'swing' ? Math.min(1, this.t / 0.25) : 0, over = this.state === 'raise' ? Math.min(1, this.t / 0.25) : 0;
    if (side) for (let i = 0; i < 4; i++) { const q = 1.2 + i * 0.75; d.glow(this.x + Math.cos(this.yaw) * q, TOP + 1.7, this.z - Math.sin(this.yaw) * q, 0.95, 1.5 * side, 0.16 * side, 0.05 * side); }
    if (over) for (let i = 0; i < 3; i++) d.glow(this.x, TOP + 5 + i * 0.7, this.z, 1.1, 0.12 * over, 0.7 * over, 1.2 * over);
    if (this.open) d.glow(this.x - Math.sin(this.yaw) * 0.5, TOP + 2.7 + this.y, this.z - Math.cos(this.yaw) * 0.5, 2.4 + Math.sin(this.t * 9) * 0.3, 1.3, 0.7, 0.24);
    // blows of yours that still hang there: they land again
    const n = Math.min(8, this.pack.past.hanging(this.actor, this.pack.time.w, 4)); for (let i = 0; i < n; i++) { const u = (i - (n - 1) / 2) * 0.42; d.glow(this.x + u, TOP + 5.6 + this.y, this.z, 0.26, 0.4, 0.7, 1.2); }
  }

  private place(a: Actor): void { a.pos.x = this.x; a.pos.z = this.z; a.pos.y = TOP + this.y; a.vel.x = a.vel.y = a.vel.z = 0; a.face = this.yaw; a.yaw = this.yaw; a.stun = 0; a.state = this.state; a.reeling = 0; a.hp = Math.max(2, this.hp); }
  leave(): void { this.put(); this.arena.clear(true); const i = this.run.actors.list.indexOf(this.actor); if (i >= 0) { this.run.scene.remove(this.actor.group); this.actor.dispose(); this.run.actors.list.splice(i, 1); } this.state = 'gone'; }

  private pose(a: Actor, dt: number): void {
    const j = a.joints, k = share(this.phase === 3 ? 15 : 12, dt), w = this.walked * 1.15, v = clamp01(this.moved / 3), s = Math.sin(w) * v, st = this.state, t = this.t;
    const to = (q: Joint, r: number, x: number, y = 0, z = 0): void => { q.rotation.x += (q.r0.x + x - q.rotation.x) * r; q.rotation.y += (q.r0.y + y - q.rotation.y) * r; q.rotation.z += (q.r0.z + z - q.rotation.z) * r; };
    const lift = (q: Joint, r: number, y: number): void => { q.position.y += (q.p0.y + y * PX - q.position.y) * r; };
    let body = 0.06 + v * 0.12, armR = 0.35 - s * 0.35, armL = s * 0.5, hand = -0.3, twist = 0, low = Math.abs(Math.cos(w)) * v * 1.2, rate = k, out = 0.1;
    if (st === 'raise') { const e = easeOut(t / 0.35); body = 0.3 * e; armR = 3.05 * e; armL = 2.9 * e; hand = -0.9 * e; low = 5 * e; out = 0.05; }
    else if (st === 'down') { rate = share(44, dt); const b = smooth((t - 0.4) * 2.4); body = -0.55 * (1 - b); armR = 0.95 * (1 - b) + 0.3 * b; hand = -0.75 * (1 - b); armL = 0.8 * (1 - b); low = -3 * (1 - b); }
    else if (st === 'swing') { const e = easeOut(t / 0.3); body = -0.35 * e; twist = -1.45 * e; armR = 1 * e; out = 1.5 * e; hand = -1.4 * e; armL = 0.9 * e; low = -6 * e; }
    else if (st === 'swung' && this.last === 'swing') { rate = share(40, dt); const b = smooth((t - 0.25) * 3); body = -0.2 * (1 - b); twist = 1.2 * (1 - b); armR = 1.3 * (1 - b); out = -0.5 * (1 - b) + 0.1; hand = -1.3 * (1 - b); low = -1.5 * (1 - b); }
    else if (st === 'throw') { const e = easeOut(t / 0.5); body = 0.2 * e; twist = 0.9 * e * Math.cos(Math.max(0, t - 0.75) * 9); armL = 1.9 * e; armR = 0.5; low = -1 * e; }
    else if (st === 'call' || st === 'spread') { const e = easeOut(t / 0.35), k2 = st === 'spread' ? 1 : 0; body = 0.2 * e; armL = 2.8 * e; armR = 0.4 + 2.2 * e * k2; out = 0.1 + 0.7 * e * k2; }
    else if (st === 'point' || st === 'push') { body = -0.34 - v * 0.15; armR = 1.5; hand = -1.5; armL = 1.4; low = -2 + Math.abs(Math.cos(w)) * v; twist = 0.3; }
    else if (st === 'toll') { const e = easeOut(t / 0.6); body = 0.3 * e; armR = 3 * e; armL = 2.8 * e; hand = -1.2 * e; }
    else if (st === 'ring') { rate = share(30, dt); body = -0.6; armR = 1 + Math.sin(t * 12) * 0.05; armL = 1; hand = -0.9; low = -5; }
    else if (st === 'aim') { const e = easeOut(t / 0.4); body = -0.3 * e; twist = -0.7 * e; armR = -0.6 * e; hand = 0.5; low = -3 * e; }
    else if (st === 'rush') { rate = share(40, dt); body = -0.6; twist = 0.3; armR = 1.5; hand = -1.4; armL = -0.8; }
    else if (st === 'rest') { const e = easeOut(t / 0.4); body = -0.45 * e; armR = 0.6 * e; armL = 0.5 * e; low = -3 * e + Math.sin(t * 5) * 0.4; }
    else if (st === 'reel') { const e = Math.exp(-t * 1.6); body = 0.45 * e; armL = 1.2 * e; armR = 1 * e; out = 0.7 * e; twist = Math.sin(t * 12) * 0.3 * e; }
    else if (st === 'open') { const e = t < 0.35 ? t / 0.35 : 1; rate = share(20, dt); body = -0.5 * e + Math.sin(t * 7) * 0.05; twist = Math.sin(t * 3) * 0.12; armR = 0.3; armL = 0.2; out = 0.5; hand = -0.2; low = -12 * e; }
    else if (st === 'hang') { rate = share(20, dt); body = -0.25 + Math.sin(t * 8) * 0.06; armR = 2.7; armL = 2.7; out = 0.3; hand = -1.4; }
    else if (st === 'mend') { const e = Math.sin(clamp01(t / 0.7) * 3.14); body = 0.25 * e; armR = 1.6 * e; armL = 1.6 * e; out = 0.8 * e; }
    else if (st === 'shift') { const e = Math.sin(clamp01(t / 1.9) * 3.14); body = 0.35 * e; armR = 2.6 * e; armL = 2.6 * e; out = 0.5 * e; }
    else if (st === 'spent') { const e = smooth(t / 0.9); body = -0.35 * e; armR = 0.35 * e; armL = 0.35 * e; hand = -0.2; low = -13 * e; }
    else if (st === 'enter' && this.y > 0.5) { body = -0.2; armR = 2.6; hand = -1; armL = 0.8; }
    to(j.body, rate, body, twist, this.clang * 0.05); lift(j.body, rate, low);
    to(j.armR, rate, armR, 0, out); to(j.armL, rate, armL, 0, -out); to(j.hand, rate, hand);
    const kneel = st === 'spent' ? smooth(t / 0.9) : st === 'open' ? Math.min(1, t / 0.35) * 0.9 : 0;
    to(j.legL, k, s * 0.7 + kneel * 1.5); to(j.legR, k, -s * 0.7 + kneel * 1.5); lift(j.legL, k, -kneel * 12); lift(j.legR, k, -kneel * 12);
    to(j.head, k, st === 'spent' || st === 'rest' || st === 'open' ? -0.35 : 0.05, 0, Math.sin(a.age * 1.3) * 0.05); to(j.cloak, share(6, dt), -v * 0.35 - 0.05 + Math.sin(a.age * 2) * 0.04);
    const hour = this.pack.time.h; j.hh.rotation.z = -hour / 12 * 6.283; j.mh.rotation.z = -hour * 6.283; j.heart.rotation.y += dt * (this.open ? 5 : 1.4); const beat = 1 + (this.open ? 0.12 * Math.sin(a.age * 11) : 0); j.heart.scale.setScalar(beat);
    // the armour: it springs off him when he is thrown, piece after piece, and is drawn back on
    PIECES.forEach((n, i) => {
      const want = this.spent ? 0 : st === 'open' || st === 'hang' ? (t > i * 0.03 ? 0 : 1) : st === 'reel' ? 0.72 : 1;
      const q = this.armour[i] = damp(this.armour[i], want, this.spent ? 3 : want < 0.5 ? 16 : 9, dt), g = j[n] as Joint, o = 1 - q, side = n.endsWith('L') ? -1 : n.endsWith('R') ? 1 : 0;
      g.scale.setScalar(Math.max(0.001, q > 0.03 ? 1 - o * 0.45 : 0.001));
      g.position.set(g.p0.x + side * o * 1.6 + Math.sin(i * 2.1) * o * (side ? 0 : 0.8), g.p0.y + o * (n === 'helm' ? 1.7 : 0.5) - (this.spent ? o * 2.2 : 0), g.p0.z - o * (side ? 0.3 : 1.4));
      g.rotation.set(o * 2 * (i % 2 ? 1 : -1), 0, o * 2.4 * (side || 1));
    });
    const small = this.spent ? smooth((t - 1) / 0.6) : 0; j.owl.scale.setScalar(1 + small * 0.9); j.owl.position.z = j.owl.p0.z - small * 0.35;
  }
}
