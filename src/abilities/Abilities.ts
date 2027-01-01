// The abilities a player brings home from the rifts, used in the main world, in
// the Nether and in the rifts that are their own: turning over, an ink bridge,
// four seconds back, being small. One key does it all: a tap uses the first of
// the move in hand, a tap while it runs lays the second over it, and what the two
// do together neither can do alone. Held, the key opens a wheel with a place for
// each move (Badge.ts). What was picked stays in hand, resting or not.
// In a shared world the others are told what they need to see (Friends.ts).

import * as THREE from 'three';
import type { AudioEngine } from '../engine/Audio';
import { attackDamage, isSolid, isWet, B } from '../engine/Blocks';
import type { Entity, EntityManager } from '../engine/EntityManager';
import type { HandMotion } from '../engine/gfx/Motion';
import { approach, clamp01, damp, reducedMotion } from '../engine/ease';
import type { Input } from '../engine/Input';
import { effects } from '../engine/gfx/Effects';
import { M } from '../engine/gfx/Marks';
import { P, particles } from '../engine/gfx/Particles';
import { overlapsAny, wayOut, type Vec3 } from '../engine/Physics';
import type { Player } from '../engine/Player';
import { CY } from '../engine/Chunk';
import type { World } from '../engine/World';
import { m, type Msg } from '../i18n';
import type { PlayerRules } from '../rifts/gravity';
import { Flip } from '../rifts/run/Flip';
import type { Rifts } from '../rifts/Rifts';
import { RIFT_IDS } from '../rifts/ids';
import { Badge } from './Badge';
import { Ribbon, Way, inside, loopOf, type Step } from './Blade';
import { Bridge, carry, roomFor } from './Bridge';
import { Double } from './Double';
import { Figure } from './Figure';
import { along, type Tell } from './Friends';
import { Gecko } from './Gecko';
import type { Laid } from './Laid';
import { Lift } from './Lift';
import { ABILITIES, ABILITY_IDS, ABILITY_OF, PAIR_REST, MOVES, alone, fit, idOf, pairs, places, type AbilityId, type Move } from './ids';
import { Trail } from './Rewind';
import { Eyes, body } from './Shrink';
import { BLOWS, Slam, type Phase } from './Slam';
import { sound } from './sounds';
import { Tiny } from './Tiny';
import { Unseen } from './Unseen';

const BOX = { w: 0.6, h: 1.8 }, UPTO = 24;
/** seconds the key is down: from here on the hand chooses and the eyes stand still; from here on the wheel is drawn; until here nothing chosen is still a tap */
const HOLD = 0.16, SEEN = 0.32, SLOWTAP = 0.45;
/** a flick: this far (pixels) within so many seconds */
const FLICK = 44, HURL = 100, BURST = 0.06;
/** how long the way back takes to see */
const REEL = 0.5;
/** a press this much too early still counts; a second one this soon after the first is a slip of the finger */
const EARLY = 0.25, SLIP = 0.22;
/** after a press the key holds what it held for this long */
const KEEP = 0.5;
/** the world, while the wheel is open */
const SLOW = 0.25;
/** under the open sky: how long you fall up, how far round it takes the others along */
const SKY = 0.5, AROUND = 7;
export { pairs };

const rgb = (h: number): { r: number; g: number; b: number } => { const f = (s: number): number => ((h >> s & 255) / 255) ** 2.2; return { r: f(16), g: f(8), b: f(0) }; };
/** what flies about: roof tiles, brass, wool */
const TILE = [0x6d6f86, 0x8a86a8, 0xb9b2c4].map(rgb), BRASS = [0xc8953f, 0x9a6d2c, 0xe0bd74].map(rgb), TUFT = [0xd8cfc0, 0xa9b9d6, 0xe8e2d6].map(rgb);

export interface AbilityHost {
  root: HTMLElement; scene: THREE.Scene;
  world: World; player: Player; audio: AudioEngine; entities: EntityManager; input: Input;
  rifts: Rifts;
  playing(): boolean;
  toast(x: string | Msg): void;
  /** the hand on the screen (src/engine/gfx/Motion.ts) */
  hand?: HandMotion;
  /** a nudge for the view: how strong, how long */
  shake?(size: number, secs: number): void;
  /** under an island that hangs upside down (src/echoes): how far up it may be, and
   *  that you may stay; and the brush over something that waits for it */
  reach?(): number; free?(): boolean; brushed?(): boolean;
  /** in a shared world: what the others get to see, and their strokes of ink */
  tell?: Tell; inks?(): readonly Bridge[];
}
export interface AbleSave { chosen?: string; second?: string; used?: string[]; known?: string[] }
interface Running { id: AbilityId; t: number; total: number; age: number }

export class Abilities {
  /** learnt without a rift (a console, a test) */
  private given = new Set<AbilityId>();
  /** what was picked: the first of it, and the second (none for one by itself) */
  chosen: AbilityId | null = null;
  second: AbilityId | null = null;
  /** the one that runs, and the one laid over it */
  on: Running | null = null;
  over: AbilityId | null = null;
  /** pairs used since somebody last looked (the almanac) */
  readonly tried: [AbilityId, AbilityId][] = [];
  readonly rest: Record<AbilityId, number> = { flip: 0, brush: 0, rewind: 0, shrink: 0 };
  /** (what the rest began at, for the ring) */
  readonly restOf: Record<AbilityId, number> = { flip: 1, brush: 1, rewind: 1, shrink: 1 };
  readonly flip: Flip;
  private bridges: Bridge[] = [];
  private trail = new Trail();
  private reel: { t: number; from: number; x: number; y: number; z: number } | null = null;
  private badge: Badge;
  /** the key (or the button) is down for this long; the wheel is open */
  private held = -1;
  private byTouch = false;
  open = false;
  private point_ = { x: 0, y: 0 };
  /** what the key holds now, and since when it may not change */
  first: AbilityId | null = null;
  then: AbilityId | null = null;
  private keep = 0;
  /** a press that came a little early */
  private early = 0;
  /** 1 as ever, less while the wheel is open; and the time the hand on the key feels */
  pace = 1;
  private real = 0;
  /** can the one in hand be used where you stand? (looked at now and then) */
  here = true;
  private hereT = 0;
  private way = new Way();
  private ribbon: Ribbon;
  private cutting: { way: Step[]; at: number[]; done: Set<Entity>; loop: Step[] | null; looped: boolean } | null = null;
  slam: Slam | null = null;
  /** the other moves, while one runs */
  laid: Laid | null = null;
  private sky = -1;
  /** thrown up with you: who, for how long, what the ground does to them */
  private flung: { e: Entity; t: number; dmg: number }[] = [];
  private figure: Figure;
  private eyes = new Eyes();
  readonly unseen: Unseen;
  readonly tiny: Tiny;
  /** the ink on the ground makes them small */
  private wee = false;
  /** used by themselves at least once, in that order; and the moves that are in the wheel: learnt, or taken as read (Course.ts) */
  used: AbilityId[] = [];
  readonly known = new Set<string>();
  /** put into the hand by a lesson, before it has its place */
  lent: Move | null = null;
  /** for the lessons: one was started; two of them became a move */
  onUse: ((a: AbilityId) => void) | null = null;
  onPair: ((id: string) => void) | null = null;
  private was: Vec3 = { x: 0, y: 0, z: 0 };
  private wasGround = false;
  private dim = '';
  private falling = false;

  constructor(private host: AbilityHost) {
    this.flip = new Flip(host.player);
    this.badge = new Badge(host.root, this);
    this.ribbon = new Ribbon(host.scene); this.figure = new Figure(host.scene);
    this.unseen = new Unseen(host.player, (e) => host.entities.fullHp(e));
    host.entities.sight = this.unseen;
    this.tiny = new Tiny({ world: host.world, player: host.player, entities: host.entities, foe: (e) => this.foe(e), say: (s, v) => sound(host.audio, s, 0, v), puff: (e, big) => {
      sound(host.audio, big ? 'big' : 'small', 0, 0.4);
      if (!big) host.tell?.('tiny', e.pos.x, e.pos.y, e.pos.z, 8);
      this.drops(e.pos.x, e.pos.y + e.box.h * 0.5, e.pos.z, big ? 4 : 8);
      particles.chips(e.pos.x, e.pos.y + 0.3, e.pos.z, 7, 0xd8cfc0, big ? 2.6 : 1.4);
    } });
  }

  // --- what is learnt and chosen ----------------------------------------------------------

  learnt(): readonly AbilityId[] { return this.list; }
  private list: AbilityId[] = [];
  private lookT = 0;
  private count(): AbilityId[] {
    const r = this.host.rifts;
    return this.list = ABILITY_IDS.filter((a) => (this.given.has(a) || RIFT_IDS.some((id) => ABILITY_OF[id] === a && !!r.progress(id)?.cleared)) && (a !== 'shrink' || !!body.set));
  }
  /** Learn one without its rift: __game.abilities.grant('brush') */
  grant(...ids: AbilityId[]): void { for (const a of ids.length ? ids : ABILITY_IDS) this.given.add(a); this.look(); }
  /** The rule of the rift you are at home in, if it is one of these: used freely there. */
  own(): AbilityId | null { const r = this.host.rifts; return r.home && r.run ? ABILITY_OF[r.run.id] ?? null : null; }

  /** what the wheel offers, place by place */
  places(): (Move | null)[] { return places(this.list, this.known); }
  /** the move that is chosen */
  move(): Move | null { return this.lent ?? (this.guest && this.chosen ? alone(this.chosen) : this.chosen ? fit(this.list, this.chosen, this.second, this.known) : null); }
  onPick: ((q: Move) => void)[] = [];
  /** A lesson puts one into the hand, and takes it back (null). */
  lend(q: Move | null): void { if (q) this.badge.hush();
    if (q === this.lent) return;
    if (!this.lent && !this.guest) this.before_ = { chosen: this.chosen, second: this.second };
    this.lent = q; this.guest = false;
    if (q) this.set(q); else this.set(fit(this.list, this.before_?.chosen, this.before_?.second, this.known));
    this.keep = 0; this.hold(); this.badge.draw();
  }
  /** Taken as learnt: every move these make (or all of them at once: a save from before the lessons, a test). */
  know(...ids: string[]): void { for (const id of ids.length ? ids : MOVES.map(idOf)) this.known.add(id); if (!ids.length) this.used = [...this.list]; if (!this.lent && this.chosen) this.set(fit(this.list, this.chosen, this.second, this.known)); this.hold(); this.badge.draw(); }
  /** From nothing, or from any step of the way (Trial.ts). */
  setUp(have: readonly AbilityId[], used: readonly AbilityId[], known: readonly string[]): void {
    if (this.on) this.end(); this.lend(null);
    this.given = new Set(have); this.used = [...used]; this.known.clear(); for (const k of known) this.known.add(k);
    this.list = []; this.chosen = this.second = this.first = this.then = null; for (const a of ABILITY_IDS) this.rest[a] = 0;
    this.look(); this.badge.draw();
  }
  /** Nothing has to rest (a lesson). */
  fresh(): void { if (!this.on) for (const a of ABILITY_IDS) this.rest[a] = 0; }
  /** One from the wheel; the order inside a move is always its own. */
  pick(a: AbilityId, b: AbilityId | null = null): void {
    this.guest = false; this.lent = null; this.set(fit(this.list, a, b, this.known)); this.keep = 0;
    this.hold();
    this.badge.draw();
  }
  private set(q: Move | null): void { this.chosen = q?.ids[0] ?? null; this.second = q?.ids[1] ?? null; }
  /** What the key holds: what was picked, resting or not. It never changes under a finger, nor while something runs. */
  private hold(): void {
    if (this.on || this.reel || this.held >= 0 || this.keep > 0 || this.cutting) return;
    const then = this.guest ? null : this.second;
    if (this.chosen === this.first && then === this.then) return;
    const turned = !!this.first && this.chosen !== this.first;
    this.first = this.chosen; this.then = then; this.hereT = 0;
    this.badge.draw(turned);
  }

  /** in a home the key is that place's own rule to begin with; what was chosen before comes back outside */
  private guest = false;
  private entered = true;
  private before_: { chosen: AbilityId | null; second: AbilityId | null } | null = null;
  private atHome(): void {
    const own = this.own();
    if (own && this.list.includes(own) && own !== this.chosen) {
      if (!this.guest) this.before_ = { chosen: this.chosen, second: this.second };
      this.chosen = own; this.second = null; this.guest = true; this.badge.draw();
    }
    else if (!own && this.guest) {
      const b = this.before_; this.guest = false;
      this.set(fit(this.list, b?.chosen, b?.second, this.known)); this.badge.draw();
    }
  }
  /** Something was learnt since: say so, once. */
  private look(): void {
    const old = this.list, l = this.count();
    if (l.includes('rewind')) this.host.audio.roll?.(); // (the way back is heard backwards)
    if (l.length === old.length) return;
    if (!this.guest && !this.lent) this.set(l.length ? fit(l, this.chosen ?? l[0], this.second, this.known) : null);
    this.badge.draw();
    this.hold();
  }
  save(): AbleSave { const { chosen: c, second: d } = (this.guest || this.lent) && this.before_ ? this.before_ : this; return { ...(c ? { chosen: c } : {}), ...(d ? { second: d } : {}), ...(this.used.length ? { used: [...this.used] } : {}), ...(this.known.size ? { known: [...this.known] } : {}) }; }
  load(s: AbleSave | undefined): void {
    this.used = Array.isArray(s?.used) ? [...new Set(s.used)].filter((a): a is AbilityId => (ABILITY_IDS as readonly string[]).includes(a)) : [];
    this.known.clear(); if (Array.isArray(s?.known)) for (const q of MOVES) if (s.known.includes(idOf(q))) this.known.add(idOf(q));
    const l = this.count(), pick = (v: unknown): AbilityId | null => (l.includes(v as AbilityId) ? v as AbilityId : null);
    this.set(l.length ? fit(l, pick(s?.chosen) ?? this.chosen, pick(s?.second) ?? (s?.chosen ? null : this.second), this.known) : null);
    this.hold();
    this.badge.draw();
  }

  // --- the key -------------------------------------------------------------------------------

  /** The key, or the button on the screen, went down. */
  press(touch = false): void {
    if (!this.host.playing() || !this.first || this.host.player.dead) return;
    this.byTouch = touch;
    this.keep = KEEP;
    // the hand and the badge answer at once, whatever the press turns out to be
    this.badge.kick();
    // with only one learnt there is nothing to pick: it can't wait
    if (this.learnt().length < 2) { this.use(); return; }
    if (!this.on && !(this.rest[this.first] > EARLY)) { this.host.hand?.play('ready'); sound(this.host.audio, 'raise'); }
    this.held = 0; this.since = performance.now();
    this.point_.x = this.point_.y = 0; this.moved.length = 0; this.unturn.yaw = this.unturn.pitch = 0;
  }
  release(): void {
    if (this.held < 0) return;
    this.held = this.down();
    const { held, host: h } = this, slow = held < SLOWTAP;
    if (this.open && !this.byTouch) this.point(...h.input.consumeMouse()); // (what the hand did since the last picture counts too)
    this.held = -1;
    this.keep = KEEP;
    if (!this.open) { const c = this.byTouch ? null : this.meant(held, HURL); if (c && (c !== this.move() || c === this.badge.want)) this.took(c); else this.use(); return; } // (over before anything was asked: a tap, unless the hand was flung)
    this.open = false;
    let c = this.meant(held);
    this.badge.wheel(false);
    if (c && !this.byTouch && held < SEEN && c === this.move() && c !== this.badge.want) c = null; // (what is in the hand already: that was a tap)
    if (c) this.took(c); else if (slow) this.use(); // (nobody wanted the wheel: a tap that took a little longer)
    else if (this.on) this.end(); // (let go in the middle: what runs is over)
  }
  private took(c: Move): void { sound(this.host.audio, 'pick'); this.pick(c.ids[0], c.ids[1]); this.badge.say(c); for (const f of this.onPick) f(c); }
  /** What a hand that has let go meant: a place, or (null) no place at all. A key
   *  held only for a moment while the eyes go on turning is a tap, so a quick one
   *  has to be a real flick; and a flick may have begun with the press itself. */
  private meant(held: number, least = FLICK): Move | null {
    if (this.byTouch || (held >= SEEN && this.badge.pointed())) return this.badge.pointed();
    // the fastest moment of it: eyes that follow somebody go evenly, a flick is a burst
    const w = this.moved; let from = -1, best = 0;
    for (let i = 0; i < w.length; i++) { let x = 0, y = 0; for (let k = i; k < w.length && w[k].t < w[i].t + BURST; k++) { x += w[k].x; y += w[k].y; } const l = Math.hypot(x, y); if (l > best) { best = l; from = i; } }
    const all = w.reduce((n, q) => n + Math.hypot(q.x, q.y), 0);
    if (best < least || best / BURST < 1.35 * all / held) return null;
    let x = 0, y = 0; for (let k = from; k < w.length; k++) { x += w[k].x; y += w[k].y; }
    if (least !== FLICK) this.badge.ready_();
    this.badge.aim(x, y, 1);
    // the eyes were still free when it began: they go back to where they looked
    if (w[from].t < HOLD) { const e = held < HOLD ? this.host.player : this.eyes_; this.unturn.yaw = w[from].yaw - e.yaw; this.unturn.pitch = w[from].pitch - e.pitch; }
    return this.badge.pointed();
  }
  /** how the hand moved since the key went down, and where the eyes were then; where they were when it began to choose */
  private moved: { t: number; x: number; y: number; yaw: number; pitch: number }[] = []; private eyes_ = { yaw: 0, pitch: 0 };
  private unturn = { yaw: 0, pitch: 0 };
  /** seconds since the key went down, by the clock (a frame is too coarse for a tap) */
  private since = 0; private down(): number { return (performance.now() - this.since) / 1000; }
  /** The hand moves while the key is down and the eyes are still free. */
  feel(dx: number, dy: number): void { if (this.held >= 0 && !this.byTouch && (dx || dy)) this.moved.push({ t: this.down(), x: dx, y: dy, yaw: this.host.player.yaw, pitch: this.host.player.pitch }); }
  /** The key of the tips, at the wheel: what the moves do, for whoever wants to see it. */
  help(): boolean { if (!this.open) return false; this.badge.help(); return true; }
  /** Not let go but taken away (a menu, another place). */
  private let_(): void { if (this.held < 0) return; this.held = -1; if (this.open) { this.open = false; this.badge.wheel(false); } }
  /** How fast the world goes: slowly while you choose. Called with the real time of a frame, first of all. */
  flow(dt: number): number {
    this.real = dt;
    this.pace = approach(this.pace, this.open && this.host.playing() ? SLOW : 1, this.open ? 7 : 4.5, dt);
    return this.pace;
  }
  /** The hand moves while the wheel is open. */
  point(dx: number, dy: number): void {
    if (this.byTouch || (!dx && !dy)) return;
    this.feel(dx, dy);
    const p = this.point_, l = Math.hypot(p.x += dx, p.y += dy);
    if (l > 90) { p.x *= 90 / l; p.y *= 90 / l; }
    this.badge.aim(p.x, p.y);
  }
  /** The finger: how far it is from where it came down. */
  slide(dx: number, dy: number): void {
    if (this.held < 0) return;
    if (!this.open && Math.hypot(dx, dy) > 18) this.unfold();
    if (this.open) this.badge.aim(dx * 1.4, dy * 1.4);
  }
  /** the hand came over a place of the wheel; a sign has come to its place */
  touched(): void { sound(this.host.audio, 'aim'); }
  landedSign(): void { sound(this.host.audio, 'pick'); }
  /** Show a move going to its place; which place a lesson wants. */
  enter(q: Move): void { if (!this.open) this.badge.enter(q); }
  get showing(): boolean { return this.badge.busy; }
  want(q: Move | null): void { this.badge.want = q; }
  private unfold(): void { this.open = true; this.eyes_.yaw = this.host.player.yaw; this.eyes_.pitch = this.host.player.pitch; this.badge.wheel(true, this.held < SEEN); }

  // --- using one -----------------------------------------------------------------------------------

  private no(why?: Msg): false {
    this.host.audio.play('fail');
    if (why) this.host.toast(why);
    this.badge.dud();
    return false;
  }

  /** A tap: start the first of what is in hand, or lay the second over the one that runs. */
  use(): boolean {
    const p = this.host.player, a = this.first;
    if (!a || p.dead) return false;
    if (this.reel || this.cutting) { this.early = EARLY; return false; }
    if (this.on) return this.pair();
    if (a === this.own() && a !== 'rewind') { this.host.rifts.ability(); return true; } // (the way back is the same everywhere)
    if (this.rest[a] > 0) {
      if (this.rest[a] <= EARLY) { this.early = EARLY + 0.05; return false; }
      return this.no(m('Rests for another {n} s', { n: Math.ceil(this.rest[a]) }));
    }
    return this.start(a);
  }

  private start(a: AbilityId): boolean {
    const p = this.host.player, i = ABILITIES[a];
    if (p.isRiding()) return this.no(m('Get off first'));
    if (a === 'flip') {
      if (p.flying) return this.no(m('Not while flying'));
      if (p.swimming) return this.no(m('Not in water'));
      if (this.ceiling()) this.turn(); else if (this.open_()) this.toSky(); else return this.no(m('Not enough room overhead'));
      this.host.hand?.play('over');
    } else if (a === 'brush') {
      if (this.host.brushed?.()) { this.tire('brush', 1.5); this.badge.kick(); return true; }
      if (!this.stroke(i.secs) && !this.blading()) return this.no(m('There\'s no room to paint here'));
      this.host.hand?.play('paint');
    } else if (a === 'rewind') {
      if (!this.goBack()) return this.no(m('There\'s nowhere to go back to yet'));
      this.host.hand?.play('back');
    } else if (!this.resize(true)) return this.no();
    // (after the way back there is a moment in which the second may still follow)
    const secs = this.sky >= 0 ? 2.4 : i.secs;
    this.on = { id: a, t: secs, total: secs, age: 0 };
    this.over = null;
    this.onUse?.(a);
    this.badge.kick();
    return true;
  }

  /** The brush for the blade: the way you walk is what counts, a wall right ahead is no matter. */
  private blading(): boolean { return this.then === 'rewind' && this.rest.rewind <= 0; }
  /** The second of the two over the one that runs. */
  pair(): boolean {
    const on = this.on;
    if (!on) return false;
    if (this.slam) { this.slam.now(); return true; }
    if (this.laid) { if (!this.laid.tap?.()) this.end(); return true; }
    if (on.age < SLIP) return false; // (twice by accident: the second is not spent)
    const b = this.partner();
    if (this.over || !b) { if (on.id !== 'rewind' || this.over) this.end(); return true; }
    const both = (x: AbilityId, y: AbilityId): boolean => (on.id === x && b === y) || (on.id === y && b === x);
    if (both('flip', 'rewind') ? !this.bell() : both('brush', 'rewind') ? !this.blade() : both('brush', 'flip') ? !this.lift() : both('brush', 'shrink') ? !this.dwarf() : both('shrink', 'flip') ? !this.gecko() : both('rewind', 'shrink') ? !this.double() : true) return false;
    if (this.on) this.over = b;
    this.tried.push([on.id, b]);
    this.onPair?.(`${on.id}+${b}`);
    this.badge.kick();
    return true;
  }
  /** What a tap would lay over the one that runs: the other one in hand, if it is ready. */
  partner(): AbilityId | null {
    const on = this.on;
    if (!on || this.over) return null;
    const b = on.id === this.first ? this.then : this.first;
    return b && b !== on.id && this.list.includes(b) && !(this.rest[b] > 0) ? b : null;
  }

  // --- the falling bell: turned over, and back in time ------------------------------------------------

  private bell(): boolean {
    const p = this.host.player, high = p.up < 0 || (!p.onGround && this.sky >= 0);
    if (p.swimming || p.flying) return this.no(m('Not in water'));
    if (!this.footing()) return this.no(m('There\'s nothing to land on here'));
    if (p.up < 0) { const v = p.onGround ? 0 : -p.vel.y; this.turn(false); p.vel.y = v; } // (the one time the view turns: from here on you stay upright)
    this.sky = -1; this.falling = false;
    p.untouchable = true;
    this.slam = new Slam(p, this.host.world, high, (n) => this.struck(n), (f) => this.phase(f));
    if (this.slam.phase === 'drop') this.sign(this.slam); // (from the air it goes straight down: the sign comes with it)
    this.on!.t = this.on!.total = 9;
    return true;
  }
  /** Something firm below, before anything that burns? */
  private footing(): boolean {
    const { world, player: p } = this.host, x = Math.floor(p.pos.x), z = Math.floor(p.pos.z);
    for (let y = Math.floor(p.pos.y + 0.01) - 1; y > 0; y--) { const id = world.getBlock(x, y, z); if (id === B.LAVA || id === B.FIRE) return false; if (isSolid(id) || isWet(id)) return true; }
    return false;
  }
  private phase(f: Phase): void {
    const h = this.host, p = h.player, s = this.slam;
    if (f === 'drop') h.hand?.play('fist');
    if (f === 'rise') { sound(h.audio, 'over', 0, 0.7); h.hand?.play('over'); }
    if (f === 'back') { sound(h.audio, 'back', 0, 0.8); h.hand?.play('back'); this.brass(p.pos.x, p.pos.y + 0.6, p.pos.z, 10); }
    if (f === 'hang' && s) this.sign(s);
  }
  /** A ring on the ground: where it will come down, and how far the blow reaches. */
  private sign(s: Slam): void {
    const p = this.host.player, r = BLOWS[s.n].r * 2;
    s.mark.x = p.pos.x; s.mark.y = s.ground() + 0.03; s.mark.z = p.pos.z;
    effects.marks?.add({ kind: M.RING, x: s.mark.x, y: s.mark.y, z: s.mark.z, w: r, h: r, life: 0.75, grow: 1, color: 0xb98a42, a: 0.5, grid: 16, flat: true, on: s.mark });
  }
  /** It comes down for the `n`th time. */
  private struck(n: number): void {
    const { player: p, entities: ent, audio, world } = this.host, b = BLOWS[n], x = p.pos.x, y = p.pos.y, z = p.pos.z;
    sound(audio, 'slam', n);
    this.host.tell?.('slam', x, y, z, n);
    this.host.hand?.play('slam');
    if (!reducedMotion()) this.host.shake?.(0.05 + n * 0.035, 0.2 + n * 0.06);
    const under = world.getBlock(Math.floor(x), Math.floor(y - 0.5), Math.floor(z));
    for (let i = 0, k = particles.amount(3 + n * 2); i < k; i++) { const u = i / k * 6.283, r = b.r * 0.45; if (isSolid(under)) ent.spawnBlockParticles(Math.floor(x + Math.cos(u) * r), Math.floor(y), Math.floor(z + Math.sin(u) * r), under, 3); }
    effects.marks?.add({ kind: M.RING, x, y: y + 0.05, z, w: b.r * 2.1, h: b.r * 2.1, life: 0.34 + n * 0.05, grow: 1.25, color: 0xd9cdb2, a: 0.6, grid: 16, flat: true });
    this.brass(x, y + 0.2, z, 8 + n * 6);
    for (const e of [...ent.entities]) {
      if (!this.foe(e)) continue;
      const dx = e.pos.x - x, dz = e.pos.z - z, d = Math.max(0, Math.hypot(dx, dz) - e.box.w / 2);
      if (d > b.r || Math.abs(e.pos.y - y) > 2.6) continue;
      ent.hurt(e, Math.max(1, Math.round(b.dmg * (1 - 0.5 * d / b.r))), dx || 0.1, dz, p);
      if (e.dead) continue;
      // (up rather than away, and slow for a while: the next one finds them; but out of your face)
      const l = Math.hypot(dx, dz) || 1, out = l < 2 ? 6 : 1.5;
      e.vel.x = (dx || 0.1) / l * out; e.vel.z = dz / l * out; e.vel.y = 5 + n;
      e.stopT = Math.max(e.stopT, 0.05 + n * 0.02); e.slow = Math.max(e.slow, 1.3);
    }
  }

  // --- the blade of ink: brushed, and back in time ---------------------------------------------------------

  private blade(): boolean {
    const { way, long } = this.way.drawn();
    if (long < 3) return this.no(m('Walk a few steps first. The path behind you turns into the blade'));
    const at: number[] = [];
    let s = 0;
    way.forEach((q, i) => { if (i) s += Math.hypot(q.x - way[i - 1].x, q.y - way[i - 1].y, q.z - way[i - 1].z); at.push(s); });
    this.cutting = { way, at, done: new Set(), loop: loopOf(way), looped: false };
    this.ribbon.cut(way);
    this.way.clear();
    sound(this.host.audio, 'blade');
    this.host.tell?.('blade', way[0].x, way[0].y, way[0].z, ...along(way));
    this.host.hand?.play('blade');
    this.on!.t = this.on!.total = 1.2;
    return true;
  }
  private cuts(dt: number): void {
    const c = this.cutting, head = this.ribbon.update(dt);
    if (!c) return;
    const { entities: ent } = this.host, long = c.at[c.at.length - 1];
    if (head >= 0) for (const e of [...ent.entities]) {
      if (!this.foe(e) || c.done.has(e)) continue;
      for (let i = 1; i < c.way.length && c.at[i - 1] <= head; i++) {
        const a = c.way[i - 1], b = c.way[i], dx = b.x - a.x, dz = b.z - a.z, l = dx * dx + dz * dz || 1, k = Math.max(0, Math.min(1, ((e.pos.x - a.x) * dx + (e.pos.z - a.z) * dz) / l));
        const x = a.x + dx * k, z = a.z + dz * k, y = a.y + (b.y - a.y) * k;
        if (c.at[i - 1] + (c.at[i] - c.at[i - 1]) * k > head || Math.hypot(e.pos.x - x, e.pos.z - z) > 1.25 + e.box.w / 2 || e.pos.y > y + 1.9 || e.pos.y + e.box.h < y - 0.6) continue;
        c.done.add(e);
        this.slice(e, 10, dx, dz);
        break;
      }
    }
    if (!c.looped && (head < 0 || head > long)) {
      c.looped = true;
      if (c.loop) {
        let x = 0, y = 0, z = 0;
        for (const q of c.loop) { x += q.x; y += q.y; z += q.z; }
        x /= c.loop.length; y /= c.loop.length; z /= c.loop.length;
        const r = Math.max(...c.loop.map((q) => Math.hypot(q.x - x, q.z - z)));
        effects.marks?.add({ kind: M.WASH, x, y: y + 0.06, z, w: r * 1.9, h: r * 1.9, life: 0.8, color: 0x0a0c12, a: 0.6, grid: 16, dry: 0.45, flat: true });
        sound(this.host.audio, 'loop');
        for (const e of [...ent.entities]) if (this.foe(e) && inside(c.loop, e.pos.x, e.pos.z) && Math.abs(e.pos.y - y) < 4) this.slice(e, c.done.has(e) ? 6 : 14, x - e.pos.x, z - e.pos.z);
      }
      this.cutting = null;
      if (this.on) this.end();
      this.keep = KEEP;
    }
  }
  private slice(e: Entity, dmg: number, dx: number, dz: number): void {
    const l = Math.hypot(dx, dz) || 1, y = e.pos.y + e.box.h * 0.55;
    this.host.entities.hurt(e, dmg, dx / l * 0.4, dz / l * 0.4, this.host.player);
    e.vel.x *= 0.3; e.vel.z *= 0.3;
    effects.marks?.add({ kind: M.CUT, x: e.pos.x, y, z: e.pos.z, dx: dx / l, dy: 0.25, dz: dz / l, w: 1.5 + e.box.w, h: 0.34, bend: 0.5, life: 0.3, color: 0x0c0e14, a: 0.95, grid: 16, dry: 0.25 });
    this.drops(e.pos.x, y, e.pos.z, 7);
  }

  // --- the others: each in a file of its own -------------------------------------------------------------------

  private lay(l: Laid): true { this.laid = l; this.on!.t = this.on!.total = l.secs; return true; }
  /** Rising Ink: the stroke that was just painted, turned over. */
  private lift(): boolean {
    const b = this.bridges[this.bridges.length - 1], h = this.host, p = h.player;
    if (!b) return this.no(m('There\'s no room to paint here'));
    b.t = Math.max(b.t, 6.4);
    sound(h.audio, 'lift');
    h.tell?.('lift', b.x, b.y, b.z, b.yaw, b.slope, b.long, 6);
    h.hand?.play('over');
    return this.lay(new Lift({ scene: h.scene, player: p, entities: h.entities, foe: (e) => this.foe(e), landed: (e, dmg) => {
      h.entities.hurt(e, dmg, e.pos.x - p.pos.x || 0.1, e.pos.z - p.pos.z, p);
      e.vel.x *= 0.15; e.vel.z *= 0.15; e.vel.y = 2; e.slow = Math.max(e.slow, 1.2);
      sound(h.audio, 'slam', 0, 0.4);
      effects.marks?.add({ kind: M.WASH, x: e.pos.x, y: e.pos.y + 0.05, z: e.pos.z, w: 1.5 + e.box.w, h: 1.5 + e.box.w, life: 0.5, color: 0x0a0c12, a: 0.6, grid: 16, dry: 0.4, flat: true });
      this.drops(e.pos.x, e.pos.y + 0.2, e.pos.z, 8);
    } }, b));
  }

  /** The gecko: small as you are, up any wall. */
  private gecko(): boolean {
    const h = this.host, p = h.player;
    if (p.flying) return this.no(m('Not while flying'));
    if (p.swimming) return this.no(m('Not in water'));
    sound(h.audio, 'grip', 1);
    h.hand?.play('over');
    return this.lay(new Gecko({ world: h.world, player: p, entities: h.entities, flip: this.flip, jump: () => h.playing() && h.input.held('jump'), foe: (e) => this.foe(e),
      step: (w) => { sound(h.audio, 'grip', w === 'over' ? 1 : 0, w === 'off' ? 0.5 : 1); if (w === 'over') h.tell?.('turn', p.pos.x, p.pos.y, p.pos.z, -1); },
      pounced: (e) => {
        sound(h.audio, 'slam', 0, 0.6); h.hand?.play('slam');
        if (!reducedMotion()) h.shake?.(0.05, 0.18);
        effects.marks?.add({ kind: M.RING, x: e.pos.x, y: e.pos.y + e.box.h, z: e.pos.z, w: 1.6, h: 1.6, life: 0.3, grow: 1.25, color: 0xd9cdb2, a: 0.6, grid: 16, flat: true });
        this.wool(e.pos.x, e.pos.y + e.box.h, e.pos.z);
      } }));
  }
  /** where you were when time took you back */
  private left = { x: 0, y: 0, z: 0, yaw: 0 };
  /** The double: he stays there and fights, you are small and gone. */
  private double(): boolean {
    const h = this.host, p = h.player, q = this.left;
    if (!this.resize(true)) return this.no();
    h.tell?.('double', q.x, q.y, q.z, q.yaw);
    const dmg = Math.max(5, Math.min(9, attackDamage(p.heldId())));
    const d = new Double({ scene: h.scene, world: h.world, entities: h.entities, foe: (e) => this.foe(e), dust: (x, y, z, n) => this.brass(x, y, z, n), over: () => { this.unseen.decoy = null; },
      strike: (e, dx, dz) => {
        // (not by you: a blow of his doesn't give you away)
        const l = Math.hypot(dx, dz) || 1;
        sound(h.audio, 'raise');
        effects.marks?.add({ kind: M.CUT, x: e.pos.x - dx / l * e.box.w * 0.4, y: e.pos.y + e.box.h * 0.6, z: e.pos.z - dz / l * e.box.w * 0.4, dx: dz / l, dy: -0.4, dz: -dx / l, w: 1.4, h: 0.3, bend: 0.5, life: 0.24, color: 0x6b4a1e, a: 0.9, grid: 16, dry: 0.25 });
        e.fought = true;
        h.entities.hurt(e, dmg, dx, dz);
        e.vel.x *= 0.45; e.vel.z *= 0.45; e.vel.y = Math.min(e.vel.y, 3);
      } }, q.x, q.y, q.z, q.yaw);
    this.unseen.decoy = d.target;
    return this.lay(d);
  }
  private wool(x: number, y: number, z: number): void { for (let i = 0, n = particles.amount(9); i < n; i++) { const u = i / n * 6.283; particles.add({ kind: P.PIXEL, x, y, z, vx: Math.cos(u) * 2.6, vy: 1.4, vz: Math.sin(u) * 2.6, life: 0.4, size: 0.09, grow: 0.03, ...TUFT[i % 3], grav: 6, drag: 2, spin: 3, outT: 0.15 }); } }
  /** Shrinking Ink: the stroke stays, and whoever touches it is tiny. */
  private dwarf(): boolean {
    const b = this.bridges[this.bridges.length - 1];
    if (!b) return this.no(m('There\'s no room to paint here'));
    b.t = Math.max(b.t, 9);
    this.wee = true; this.inkT = 0;
    sound(this.host.audio, 'dwarf');
    this.host.hand?.play('small');
    // the stroke draws itself together once, so that one sees something has changed
    for (let i = 0, n = particles.amount(20); i < n; i++) {
      const s = Math.random() * b.long, w = (i % 2 ? 1 : -1) * 1.3, dx = -Math.sin(b.yaw), dz = -Math.cos(b.yaw);
      particles.add({ kind: P.PIXEL, x: b.x + dx * s - dz * w, y: b.y + b.slope * s + 0.15 + Math.random() * 0.5, z: b.z + dz * s + dx * w, vx: dz * w * 2.6, vy: -0.4, vz: -dx * w * 2.6, life: 0.4, size: 0.09, grow: 0.03, ...TUFT[i % 3], spin: 3, outT: 0.15 });
    }
    this.on!.t = this.on!.total = 9;
    return true;
  }

  private tire(a: AbilityId, secs: number): void { this.rest[a] = this.restOf[a] = secs; }

  /** The one that runs is over, by the key or by the clock. */
  end(): void {
    const on = this.on, p = this.host.player;
    if (!on) return;
    this.laid?.stop(); this.laid = null; this.wee = false;
    if ((on.id === 'shrink' || this.over === 'shrink') && !this.resize(false)) { on.t = 0.4; return; } // (no room to grow yet)
    if (this.over === 'flip') p.softFall(); // (grown in the air: it still doesn't hurt)
    if (this.slam) this.landed();
    if (p.up < 0) { this.turn(); this.host.hand?.play('over'); }
    this.sky = -1;
    this.wipe();
    const o = this.over;
    this.on = null; this.over = null;
    this.tire(on.id, o ? PAIR_REST : ABILITIES[on.id].rest);
    if (o) this.tire(o, PAIR_REST);
    if (on.id === 'rewind') this.way.clear();
    this.keep = Math.max(this.keep, KEEP);
    this.badge.draw();
  }
  private landed(): void { this.slam = null; const p = this.host.player; p.untouchable = false; p.softFall(); this.falling = !p.onGround; if (p.onGround) p.clearFall(); }
  /** Everything back to normal at once: another place, death, a saddle. */
  private drop(): void {
    const p = this.host.player;
    if (this.slam) this.landed();
    this.laid?.stop(); this.laid = null; this.wee = false; this.tiny.restore();
    this.sky = -1; this.flung.length = 0; this.cutting = null; this.ribbon.hide(); this.way.clear(); this.early = 0;
    if (this.on) {
      if (p.size < 1 && !body.set?.(p, false, this.host.world)) p.resize(1);
      this.tire(this.on.id, this.over ? PAIR_REST : ABILITIES[this.on.id].rest);
      if (this.over) this.tire(this.over, PAIR_REST);
      this.on = null; this.over = null;
      if (!this.host.rifts.inside) this.flip.set(1);
      p.clearFall();
    }
    this.wipe();
    for (const b of this.bridges.splice(0)) b.dispose();
    if (this.reel) { this.reel = null; p.untouchable = false; this.host.audio.wind?.('on'); }
    this.flip.roll = this.flip.shift = 0;
    this.falling = false;
    this.trail.clear();
  }

  // --- small ----------------------------------------------------------------------------------------

  private resize(small: boolean): boolean {
    const h = this.host, p = h.player, was = p.eyeHeight() + this.eyes.shift, y = p.pos.y;
    if (p.size < 1 === small) return true;
    if (!body.set?.(p, small, h.world)) return false;
    this.eyes.go(p, was + y - p.pos.y, 1.62);
    sound(h.audio, small ? 'small' : 'big');
    h.tell?.('size', p.pos.x, p.pos.y, p.pos.z, small ? 1 : 0);
    h.hand?.play(small ? 'small' : 'big');
    // tufts of wool: drawn in, or pushed out
    for (let i = 0, n = particles.amount(small ? 12 : 18); i < n; i++) {
      const u = i / n * 6.283, v = small ? -2.2 : 4.2, r = small ? 1.15 : 0.4;
      particles.add({ kind: P.PIXEL, x: p.pos.x + Math.cos(u) * r, y: p.pos.y + 0.15 + Math.random() * 0.5, z: p.pos.z + Math.sin(u) * r, vx: Math.cos(u) * v, vy: small ? 0.3 : 1.2, vz: Math.sin(u) * v, life: 0.34 + Math.random() * 0.15, size: 0.09, grow: 0.03, ...TUFT[i % 3], grav: small ? 0 : 5, drag: 2, spin: 3, outT: 0.15 });
    }
    if (!small) for (const e of h.entities.entities) { // whoever stands too close is pushed aside
      if (!this.foe(e)) continue;
      const dx = e.pos.x - p.pos.x, dz = e.pos.z - p.pos.z, d = Math.hypot(dx, dz);
      if (d > 2.8 || Math.abs(e.pos.y - p.pos.y) > 2 || !h.entities.claim(e)) continue;
      const k = 14 - d * 2;
      e.vel.x += (d ? dx / d : 1) * k; e.vel.z += (d ? dz / d : 0) * k; e.vel.y = Math.max(e.vel.y, 5);
    }
    return true;
  }

  /** Somebody who is against you (never a pet, a villager, a cow). */
  private foe(e: Entity): boolean { const n = this.host.entities; return !e.dead && n.hostile(e) && !n.isPet(e); }

  // --- turning over --------------------------------------------------------------------------------

  private turn(loud = true): void {
    const p = this.host.player, up = p.up > 0;
    this.flip.ready = true;
    p.gliding = false;
    this.flip.turn(); // (the landing it leads to doesn't hurt)
    this.falling = true;
    if (loud) { sound(this.host.audio, up ? 'over' : 'down'); this.host.tell?.('turn', p.pos.x, p.pos.y, p.pos.z, up ? 1 : -1); }
    // bits of roof, the way you go
    for (let i = 0, n = particles.amount(14); i < n; i++) {
      const u = i / n * 6.283, v = 1.5 + Math.random() * 1.6;
      particles.add({ kind: P.PIXEL, x: p.pos.x + Math.cos(u) * 0.55, y: p.pos.y + (up ? 0.1 : 1.7), z: p.pos.z + Math.sin(u) * 0.55, vx: Math.cos(u) * v, vy: (up ? 1 : -1) * (2 + Math.random() * 2.4), vz: Math.sin(u) * v, life: 0.5, size: 0.085, grow: 0.03, ...TILE[i % 3], grav: up ? -5 : 9, drag: 1.2, spin: 4, outT: 0.18 });
    }
  }
  /** Room to fall up into? */
  private open_(): boolean {
    const { world, player: p } = this.host, y0 = Math.floor(p.pos.y + BOX.h + 0.01);
    for (let y = y0; y <= y0 + 9 && y < CY; y++) { const id = world.getBlock(Math.floor(p.pos.x), y, Math.floor(p.pos.z)); if (isSolid(id) || isWet(id) || id === B.FIRE) return false; }
    return y0 + 9 < CY;
  }
  /** With nothing overhead: up into the sky for a moment, and whoever is against you comes along. */
  private toSky(): void {
    const { player: p, entities: ent } = this.host;
    this.turn();
    this.sky = 0;
    for (const e of ent.entities) {
      if (!this.foe(e) || e.ridden || Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z) > AROUND || Math.abs(e.pos.y - p.pos.y) > 4 || !ent.claim(e)) continue;
      // (the great and heavy hardly leave the ground)
      const heavy = ent.fullHp(e) >= 60;
      e.vel.y = heavy ? 9 : 19 + Math.random() * 2; e.vel.x *= 0.2; e.vel.z *= 0.2; e.onGround = false;
      if (e.state === 'fuse') e.state = 'chase';
      this.flung.push({ e, t: 0, dmg: heavy ? 4 : 8 });
      particles.chips(e.pos.x, e.pos.y + 0.1, e.pos.z, 5, 0x8d8a94, 1.6);
    }
  }
  private skyward(dt: number): void {
    const p = this.host.player;
    if (this.sky >= 0 && !this.slam) {
      const was = this.sky; this.sky += dt;
      if (this.sky < SKY) { if (p.up < 0) p.vel.y = -(5 + 11 * Math.sin(Math.min(1, this.sky / SKY) * 2.2)); } // (away from the feet is up: it draws you along, gently first)
      else if (was < SKY && p.up < 0) { this.turn(false); p.vel.y = 8.5; } // over the top, and down
      else if (p.onGround || p.swimming) { p.clearFall(); this.sky = -1; if (this.on?.id === 'flip' && !this.over) { sound(this.host.audio, 'down', 0, 0.5); this.end(); } }
    }
    for (let i = this.flung.length - 1; i >= 0; i--) {
      const f = this.flung[i], e = f.e;
      f.t += dt;
      if (e.dead || f.t > 5) { this.flung.splice(i, 1); continue; }
      if (f.t < 0.3 || (!e.onGround && !e.mx?.wet)) continue;
      this.flung.splice(i, 1);
      if (e.mx?.wet) continue;
      this.host.entities.hurt(e, f.dmg, e.pos.x - p.pos.x || 0.1, e.pos.z - p.pos.z, p);
      e.vel.x *= 0.2; e.vel.z *= 0.2; e.vel.y = 3;
      sound(this.host.audio, 'slam', 0, 0.35);
      particles.chips(e.pos.x, e.pos.y + 0.1, e.pos.z, 9, 0x9b8f7c, 2.6);
    }
  }
  /** Something to land on overhead, near enough, with nothing burning before it. */
  private ceiling(): boolean {
    const { world, player: p } = this.host, y0 = Math.floor(p.pos.y + BOX.h + 0.01), upto = Math.max(UPTO, this.host.reach?.() ?? 0);
    if (this.inkOver() !== null) return true;
    for (const [dx, dz] of [[0, 0], [-0.29, -0.29], [0.29, 0.29], [0.29, -0.29], [-0.29, 0.29]]) {
      const x = Math.floor(p.pos.x + dx), z = Math.floor(p.pos.z + dz);
      for (let y = y0; y <= y0 + upto && y < CY - 1; y++) {
        const id = world.getBlock(x, y, z);
        if (id === B.LAVA || id === B.FIRE) return false;
        if (isWet(id)) break;
        if (isSolid(id)) return true;
      }
    }
    return false;
  }
  /** The nearest stroke of ink over the head. */
  private inkOver(): number | null {
    const p = this.host.player.pos;
    let best: number | null = null;
    for (const b of [...this.bridges, ...(this.host.inks?.() ?? [])]) { const h = b.at(p.x, p.z); if (h !== null && h > p.y + BOX.h - 0.3 && h < p.y + BOX.h + UPTO && (best === null || h < best)) best = h; }
    return best;
  }

  // --- the brush --------------------------------------------------------------------------------------

  /** From the soles along the way you look, level or rising with a steep look. */
  private stroke(secs: number): boolean {
    const { world, player: p, scene } = this.host, up = p.up, y = up > 0 ? p.pos.y + 0.015 : p.pos.y + BOX.h - 0.015;
    const tilt = Math.abs(p.pitch) < 0.24 ? 0 : Math.tan(Math.max(-0.95, Math.min(0.95, p.pitch - Math.sign(p.pitch) * 0.24)));
    let slope = Math.max(-0.5, Math.min(0.5, tilt));
    if (p.onGround && slope * up < 0) slope = 0; // (not into the ground you stand on)
    const long = roomFor(world, p.pos.x, y, p.pos.z, p.yaw, slope, up);
    if (long < 1.4) return false;
    this.paint(new Bridge(scene, p.pos.x, y, p.pos.z, p.yaw, slope, long, secs), long);
    return true;
  }
  private strokes = 0;
  /** What is painted goes. */
  private wipe(): void {
    if (!this.bridges.length) return;
    const p = this.host.player.pos;
    for (const b of this.bridges) b.t = Math.min(b.t, 0.6);
    this.host.tell?.('inkoff', p.x, p.y, p.z);
  }
  private paint(b: Bridge, long: number): void {
    this.bridges.push(b);
    this.host.tell?.('ink', b.x, b.y, b.z, ++this.strokes, b.yaw, b.slope, b.long, b.t);
    sound(this.host.audio, 'paint');
    const p = this.host.player, dx = -Math.sin(p.yaw), dz = -Math.cos(p.yaw);
    for (let i = 0, n = particles.amount(26); i < n; i++) {
      const s = Math.random() * long, w = (Math.random() - 0.5) * 1.6;
      particles.add({ kind: P.DOT, x: b.x + dx * s - dz * w, y: b.y + b.slope * s, z: b.z + dz * s + dx * w, vx: dx * 2, vy: 0.5 + Math.random() * 1.6, vz: dz * 2, life: 0.5 + Math.random() * 0.4, size: 0.1 + Math.random() * 0.12, r: 0.02, g: 0.025, b: 0.04, a: 0.9, grav: 9, outT: 0.2 });
    }
  }

  /** Whoever touches the ink goes slowly for a while. */
  private inkT = 0;
  private stain(dt: number): void {
    if ((this.inkT -= dt) > 0) return;
    this.inkT = 0.12;
    for (const e of this.host.entities.entities) {
      const wee = this.wee && !!this.on;
      if ((e.remote && !wee) || !this.foe(e)) continue; // (those a friend looks after, they slow down)
      for (const b of this.bridges) {
        const h = b.at(e.pos.x, e.pos.z, 0.15 + e.box.w / 2);
        if (h === null || e.pos.y > h + 1.2 || e.pos.y + e.box.h < h - 0.4) continue;
        if (e.slow < 0.4) this.drops(e.pos.x, e.pos.y + e.box.h * 0.5, e.pos.z, 6);
        e.slow = Math.max(e.slow, 3);
        if (wee) this.tiny.take(e);
        break;
      }
    }
  }
  private drops(x: number, y: number, z: number, n: number): void {
    for (let i = 0, k = particles.amount(n); i < k; i++) { const u = Math.random() * 6.283, v = 1 + Math.random() * 1.8; particles.add({ kind: P.INK, x, y, z, vx: Math.cos(u) * v, vy: 0.6 + Math.random() * 2.2, vz: Math.sin(u) * v, life: 0.5, size: 0.09 + Math.random() * 0.07, r: 0.012, g: 0.014, b: 0.022, a: 1, grav: 11, hit: 1, outT: 0.15 }); }
  }
  private brass(x: number, y: number, z: number, n: number): void {
    for (let i = 0, k = particles.amount(n); i < k; i++) { const u = i / k * 6.283, v = 2 + Math.random() * 1.6; particles.add({ kind: P.PIXEL, x: x + Math.cos(u) * 0.4, y, z: z + Math.sin(u) * 0.4, vx: Math.cos(u) * v, vy: Math.random() * 1.4, vz: Math.sin(u) * v, life: 0.45, size: 0.08, grow: 0.03, ...BRASS[i % 3], grav: 6, drag: 1.6, spin: 5, outT: 0.18 }); }
  }

  // --- the way back ------------------------------------------------------------------------------------------

  private goBack(): boolean {
    const { world, player: p } = this.host, t = this.trail;
    if (!t.ready) return false;
    const i = t.target((q) => !!world.getChunk(Math.floor(q.x / 16), Math.floor(q.z / 16))?.ready && !this.stuck(q));
    if (i === null) return false;
    this.reel = { t: 0, from: i, x: p.pos.x, y: p.pos.y, z: p.pos.z };
    this.left = { x: p.pos.x, y: p.pos.y, z: p.pos.z, yaw: p.yaw };
    p.untouchable = true;
    p.gliding = false;
    sound(this.host.audio, 'back', 0, this.host.audio.wind?.('back', 2.2) ? 0.6 : 1);
    this.brass(p.pos.x, p.pos.y + 0.9, p.pos.z, 14);
    { const q = t.back(i); this.host.tell?.('back', p.pos.x, p.pos.y, p.pos.z, q.x, q.y, q.z); }
    return true;
  }
  /** Is this place walled up by now, with no way out beside it either? */
  private stuck(q: Vec3): boolean { const w = this.host.world; return overlapsAny(w, q, BOX) && !wayOut(w, q, BOX); }

  /** Along the way you came, fast; then you stand there as you were. */
  private rewinding(dt: number): void {
    const r = this.reel!, p = this.host.player, t = this.trail;
    r.t += dt / (reducedMotion() ? 0.05 : REEL);
    const end = r.t >= 1, k = end ? r.from : r.from * r.t * r.t * (3 - 2 * r.t), q = t.along(k, r.from);
    p.pos.x = q.x; p.pos.y = q.y; p.pos.z = q.z;
    p.vel.x = p.vel.y = p.vel.z = 0;
    p.clearFall();
    if (particles.room(0.7)) particles.add({ kind: P.PIXEL, x: p.pos.x + (Math.random() - 0.5) * 0.7, y: p.pos.y + Math.random() * 1.2, z: p.pos.z + (Math.random() - 0.5) * 0.7, life: 0.55, size: 0.07, grow: 0.02, ...BRASS[Math.floor(Math.random() * 3)], spin: 5, outT: 0.3 });
    if (!end) return;
    const m0 = t.back(r.from), out = overlapsAny(this.host.world, m0, BOX) ? wayOut(this.host.world, m0, BOX) : null;
    p.pos = out ?? { x: m0.x, y: m0.y, z: m0.z };
    p.hp = Math.max(p.hp, m0.hp); // (it never takes away what you healed since)
    p.fireT = Math.min(p.fireT, m0.fire);
    p.air = Math.max(p.air, m0.air);
    p.untouchable = false;
    this.reel = null;
    this.host.audio.wind?.('on');
    this.trail.clear(); // (not back and back again)
    this.brass(p.pos.x, p.pos.y + 0.5, p.pos.z, 8);
  }

  // --- each frame ---------------------------------------------------------------------------------------------

  /** What the player's body goes by while it hangs from a ceiling: nothing of its own, but no wings and no wall climbing. */
  private rules: PlayerRules = { swing: () => false, fights: () => false };

  /** Right before the player moves: where the feet are now. */
  before(): void {
    const p = this.host.player;
    this.was.x = p.pos.x; this.was.y = p.pos.y; this.was.z = p.pos.z; this.wasGround = p.onGround;
  }

  /** Right after the player moved. `live` = nothing is being swapped behind a veil. */
  update(dt: number, live: boolean): void {
    const { player: p, world, rifts, input } = this.host, run = rifts.inside && !rifts.home;
    if ((this.lookT -= dt) <= 0) { this.lookT = 0.5; this.look(); }
    this.eyes.update(dt, p); this.look_(dt);
    if (!this.chosen) return;
    if (world.dimension !== this.dim || !live || p.dead || run || p.isRiding()) {
      this.dim = world.dimension; this.entered = true;
      this.drop();
      this.let_();
      this.unseen.update(dt, false); this.figure.update(dt, null, 0); this.ribbon.trace(dt, [], false);
      this.badge.update(dt, !run && !p.dead && this.host.playing());
      return;
    }
    if (this.entered) { this.entered = false; this.atHome(); }
    for (const a of ABILITY_IDS) if (this.rest[a] > 0) this.rest[a] = Math.max(0, this.rest[a] - dt);
    this.keep = Math.max(0, this.keep - this.real);
    { const u = this.unturn; if (u.yaw || u.pitch) { const k = Math.min(1, this.real * 16), dy = u.yaw * k, dp = u.pitch * k; p.yaw += dy; p.pitch += dp; u.yaw -= dy; u.pitch -= dp; if (Math.abs(u.yaw) + Math.abs(u.pitch) < 0.002) u.yaw = u.pitch = 0; } }
    // the key
    if (this.held >= 0) {
      this.held = this.down();
      if (!this.host.playing()) this.let_(); else {
        if (!this.open && this.held > HOLD) this.unfold();
        if (this.open && this.held > SEEN) this.badge.draw_();
        if (!this.byTouch && !input.held('ability')) this.release();
      }
    }
    if (this.early > 0 && !this.reel && !this.cutting && this.held < 0) { this.early -= dt; const a = this.first; if (this.on ? this.on.age >= SLIP : a && this.rest[a] <= 0) { this.early = 0; this.use(); } }
    if (this.reel) this.rewinding(dt);
    else if (this.slam) { this.slam.update(dt); if (this.slam.done) this.end(); } else {
      if (p.up > 0) this.trail.note(dt, p.pos, p.yaw, p.hp, p.fireT, p.air);
      if (this.bridges.length && !p.flying) carry(p, this.bridges, this.was, this.wasGround, (y) => !overlapsAny(world, { x: p.pos.x, y: y + (p.up > 0 ? 0.002 : -0.002), z: p.pos.z }, BOX));
      this.hanging();
      if (this.laid && !this.laid.update(dt)) this.end();
      if (!this.cutting && this.on?.id !== 'rewind') this.way.note(dt, p.pos.x, p.up > 0 ? p.pos.y : p.pos.y + p.box.h, p.pos.z);
    }
    this.skyward(dt);
    this.flip.update(dt);
    if (this.bridges.length) this.stain(dt);
    this.tiny.update(dt);
    this.cuts(dt);
    for (let i = this.bridges.length - 1; i >= 0; i--) if (!this.bridges[i].update(dt)) this.bridges.splice(i, 1)[0].dispose();
    const on = this.on;
    if (on) {
      on.age += dt;
      if (on.id === 'flip' && this.host.free?.()) on.t = Math.max(on.t, on.total - 0.01); // (as long as you like)
      else if (this.laid) on.t = Math.max(0.01, on.t - dt); // (it says itself when it is over)
      else if (!this.reel && !this.cutting && !this.slam && (on.t -= dt) <= 0) this.end();
    }
    this.unseen.update(dt, p.size < 1);
    this.hold();
    // the line behind you, while it may become a blade; where the way back would lead
    const b = this.partner();
    this.ribbon.trace(dt, this.way.list, !!on && !!b && ((on.id === 'brush' && b === 'rewind') || (on.id === 'rewind' && b === 'brush' && !this.reel)));
    const to = !on && !this.reel && this.first === 'rewind' && this.rest.rewind <= 0 && this.trail.ready ? this.trail.back(this.trail.length - 1) : null;
    this.figure.update(dt, to, to ? Math.hypot(to.x - p.pos.x, to.y - p.pos.y, to.z - p.pos.z) : 0);
    if ((this.hereT -= dt) <= 0) { this.hereT = 0.25; this.here = this.can(); }
    this.badge.update(dt, this.host.playing());
  }

  /** Would the one in hand work where you are? */
  private can(): boolean {
    const p = this.host.player, a = this.first;
    if (!a || this.on || p.isRiding()) return !p.isRiding();
    if (a === 'flip') return !p.flying && !p.swimming && (this.open_() || this.ceiling());
    if (a === 'rewind') return this.trail.ready;
    if (a === 'brush') return this.blading() || roomFor(this.host.world, p.pos.x, p.pos.y + 0.015, p.pos.z, p.yaw, 0, p.up) >= 1.4;
    return true;
  }

  /** On a ceiling, or on the way there or back. */
  private hanging(): void {
    const { player: p, rifts } = this.host;
    if (!rifts.home) p.rules = p.up < 0 ? this.rules : null;
    const ours = !!this.on && p.up < 0 && this.sky < 0 && !this.laid && this.own() !== 'flip';
    // walked past its edge: never on into the sky
    if (ours && !p.onGround && this.flip.since > 0.05 && !this.ceiling()) { this.end(); return; }
    if (this.falling && p.onGround && this.flip.since > 0.15) { this.falling = false; p.clearFall(); }
  }

  /** For the camera: the head's roll and how far the eyes still are from their new place. */
  get roll(): number { return this.flip.roll; }
  get shift(): number { return this.flip.shift + this.eyes.shift; }

  /** The eyes look a little down for the whole of the falling bell: to where it comes down. */
  nod = 0;
  private look_(dt: number): void {
    const p = this.host.player, to = this.slam && !reducedMotion() && p.up > 0 ? Math.min(0, -0.62 - p.pitch) : 0;
    this.nod = damp(this.nod, to, to ? 6 : 5, dt);
    if (!to && this.nod > -0.002) this.nod = 0;
  }

  dispose(): void { this.drop(); this.badge.dispose(); this.ribbon.dispose(); this.figure.dispose(); this.host.entities.sight = null; if (!this.host.rifts.inside) { this.host.player.up = 1; this.host.player.rules = null; } }
}
