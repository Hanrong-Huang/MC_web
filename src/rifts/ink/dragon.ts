// The Ink Dragon. It is a drawing too: blows go through it. When it dives, ink
// gives the piece it reaches a colour and a weight; that piece drags on the
// ground for three seconds, and only there can it be hurt.
//   1  dives, drops of ink out of the clouds, and a breath of ink along the
//      whole floor: no step gets you out of it, but you have a brush: drink it
//   2  it drinks the colour out of the floor (what it drank shows in its
//      throat: strike there), calls paper people, and coils round you: draw one
//      of its strokes out of the ring and it ties itself in a knot
//   3  dive after dive in the rain, it tears the paper, and comes riding on a
//      wave as high as the picture: ink a stone and stand behind it
// Without any of that its head can still be struck as it dives past: slowly.
// At nothing left it lies there as lines again, without an eye. The last stroke
// is that dot: everything stops for a beat, it wakes in colour, the picture gets
// its depth, and it carries you home over the whole scroll. There it waits for
// the orb (Boss.ts).

import { M, type Live as Mark } from '../../engine/gfx/Marks';
import { CINNABAR } from './manner';
import { touchUI } from '../../ui/TouchControls';
import * as THREE from 'three';
import { clamp01, damp, easeOut, reducedMotion, smooth, smoother, turnTo } from '../../engine/ease';
import { LIT, P, particles } from '../../engine/gfx/Particles';
import { known, learn, RiftUI } from '../run/UI';
import { AGAIN, COMES } from '../audio/entrance';
import { m } from '../../i18n';
import type { RiftSfx } from '../audio';
import type { Actor, Kind } from '../run/Actors';
import type { Told } from '../together/Band';
import type { Prey } from '../together/Party';
import type { RiftBoss } from '../run/Boss';
import type { Shot } from '../run/View';
import type { Ink } from './level';
import { Body, GAP, NODES } from './dragonModel';
import type { Drink } from './drink';
import { Ending } from './ending';
import { KINDS, splash } from './foes';
import type { Live } from './pieces';
import { COURT, uOf, WALK, wx } from './scroll';

const AIM = 1.15, DIVE = 1.7, HOLD = 2.8, GULP = 1.35, GORGED = 3.1, INHALE = 1.5, BREATH = 2.9, COIL = 2.1, SWELL = 1.5;
/** the opening after one of its great blows came to nothing: this much longer, and blows count more */
const LONGER = 2, HARDER = 1.6;
/** seconds of drinking that empty its breath, and that take a stroke out of its ring */
const CHOKE = 1.15, UNTIE = 0.5;
/** the wave: blocks a second, and how high */
const RUSH = 15, TALL = 9;
/** (remembered between games: whoever has seen it come may go straight to the fight) */
const SEEN = 'ink-dragon-came';
type Move = 'away' | 'enter' | 'swim' | 'aim' | 'dive' | 'caught' | 'loose' | 'gulp' | 'gorged' | 'rain' | 'inhale' | 'breath' | 'coil' | 'squeeze' | 'swell' | 'wave' | 'tear' | 'shift' | 'still' | 'dot' | 'wake' | 'ride' | 'home' | 'gone';
const V = new THREE.Vector3();
/** farther back, and looking higher: it needs the sky */
const COURT_VIEW: Shot = { kind: 'side', yaw: 0, on: { x: 0, z: WALK }, dist: 27, lift: 0.5, fov: 38, wide: 20, rise: 5.2 };

/** (one model for every try: each new one would stay in memory) */
const place: Kind['model'] = (k) => { k.bone('root', null, 0, 0, 0); k.box('root', 0, 0, 0, 0.1, 0.1, 0.1, '#1b1a1e'); return { legLen: 1 }; };

/** How it is, for the other games. */
export interface DragonTold { s: Move; t: number; ph: number; hp: number; max: number; q: number; v: number[]; w: string }
const r2 = (v: number): number => Math.round(v * 100) / 100;

export class Dragon implements RiftBoss {
  readonly name = m('The Ink Dragon');
  maxHp = 900;
  hp = this.maxHp;
  phase = 0;
  spent = false;
  omen = 0;
  readonly size = 9;
  state: Move = 'away';
  t = 0;
  readonly pos = { x: 0, y: -100, z: 0 };
  /** for the music: how much of it has had colour */
  tint = 0;
  readonly log = { dives: 0, caught: 0, gulps: 0, hits: 0, breaths: 0, drunk: 0, coils: 0, untied: 0, waves: 0, broken: 0 };
  private body: Body | null = null;
  private bits: Actor[] = [];
  private cx = wx((COURT.u0 + COURT.u1) / 2);
  private y = COURT.y;
  private ang = 0;
  private wait = 1;
  private n = 0;
  private from = 1;
  private low = 0;
  private struck = 0;
  private hitAt = -9;
  private time = 0;
  private again_ = false;
  private slabs: Live[] = [];
  private drunk: Live[] = [];
  private tears: { x: number; t: number; m: THREE.Mesh }[] = [];
  private hold = 0;
  private got = 0;
  private twice = 0;
  private told = false;
  private curve: THREE.CatmullRomCurve3 | null = null;
  private yaw0 = 0;

  constructor(private lv: Ink) { this.slabs = lv.pieces.named('slab'); }
  private get run(): Ink['host'] { return this.lv.host; }
  private get bag(): Record<string, number> { return (this.run.save.bag ??= {}); }
  get again(): boolean { return this.again_; }
  /** is it tamed already (the game was closed on the way home)? */
  get tamed(): boolean { return !!this.bag.tamed; }
  /** stages won stay won when you go down (0 .. 2) */
  private get won(): number { return Math.min(2, this.bag.stage ?? 0); }
  get fighting(): boolean { return this.phase > 0 && this.hp > 0; }
  /** the world stands still for the beat before it wakes */
  get stopped(): boolean { return (this.state === 'dot' && this.t < 1) || this.hushed; }
  /** it has come, and looks at you, and nothing moves: until the first of the two beats */
  private get hushed(): boolean { return this.state === 'enter' && this.film && !this.quick && !this.run.party && this.t >= COMES.still && this.t < COMES.one; }
  /** it comes to its music (audio/entrance.ts); then `t` is how far that has come */
  private film = false;
  /** ... the short way: only the two beats */
  private quick = false;
  private step = 0;
  /** the ink it comes out of */
  private pool: Mark[] | null = null;
  private dry(): void { if (this.pool) for (const m of this.pool) m.t = m.life; this.pool = null; }
  get skippable(): boolean { return this.state === 'enter' && this.film && !this.quick && this.t > 0.5 && this.t < AGAIN - 0.8 && (!!this.run.base.cleared || known().includes(SEEN)); }
  skip(): boolean {
    if (!this.skippable) return false;
    this.run.audio.skip(); this.dry(); this.t = AGAIN; this.quick = true; this.step = 2; if (this.body) this.body.root.visible = true;
    return true;
  }
  get riding(): boolean { return this.state === 'ride' || (this.state === 'wake' && this.t > 1.7); }

  private enter(s: Move): void { this.state = s; this.t = 0; }
  private at(name: RiftSfx, pitch = 0, vol = 1, in_ = 0): void { this.run.sfx(name, { x: this.pos.x, y: this.pos.y, z: this.pos.z, pitch, vol, in: in_ }); }

  // --- friends: every game plays it, and it does what whoever leads says ------------------------------

  led = true;
  /** the stage it began with, and whether it came without much ado */
  from0 = 0;
  /** you are in its court (friends may play on without you) */
  private inside = false;
  get near(): boolean { return !this.run.party || this.inside; }
  /** (only you are back at the camp) */
  outside(): void { this.inside = false; }
  private preyId = -1; private wrong = 0; private toldT = 0; private asked = -9;
  private get prey(): Prey { const q = this.run.party; return q ? q.prey(this.preyId) : (this.run.player as unknown as Prey); }
  private court(p: { pos: { x: number }; dead: boolean }): boolean { const u = uOf(p.pos.x); return !p.dead && u > COURT.u0 - 4 && u < COURT.u1 + 6; }
  private get there(): { id: number; p: Prey }[] { return this.run.party!.standing().filter((s) => this.court(s.p)); }
  /** Whom next? Seldom the same one twice. */
  private choose(): void {
    if (!this.run.party) return;
    const all = this.there, l = all.length > 1 && Math.random() < 0.75 ? all.filter((s) => s.id !== this.preyId) : all;
    if (l.length) this.preyId = l[Math.floor(Math.random() * l.length)].id;
  }
  /** where the next drop or tear goes: each of them in turn */
  private turn = 0;
  private get some(): Prey { if (!this.run.party) return this.prey; const l = this.there; return l.length ? l[this.turn++ % l.length].p : this.prey; }
  private tells(...t: Told): void { this.run.party?.level(...t); }
  private get over(): boolean { return this.state === 'still' || this.state === 'dot' || this.state === 'wake' || this.state === 'ride' || this.state === 'home' || this.state === 'gone'; }
  leads(on: boolean): void { this.led = on; if (on && this.body && !this.over) { this.choose(); this.wait = Math.max(this.wait, 0.5); } }
  report(): DragonTold { return { s: this.state, t: r2(this.t), ph: this.phase, hp: r2(this.hp), max: this.maxHp, q: this.preyId, v: [this.from, this.hand, this.low, this.hold, this.n0, this.great ? 1 : 0, this.twice, this.drops, this.ang, this.crest].map(r2), w: '' }; }
  take(d: DragonTold): void {
    if (this.led || !this.body || !d || this.over || d.s === 'enter') return;
    this.maxHp = d.max; this.preyId = d.q;
    if (d.s !== 'still') this.hp = d.hp;
    const v = d.v, set = (): void => { [this.from, this.hand, this.low, this.hold, this.n0] = v as [number, 1 | -1, number, number, number]; this.great = !!v[5]; [this.twice, this.drops, this.ang] = v.slice(6, 9); };
    if (d.s === this.state) {
      this.wrong = 0;
      if (Math.abs(this.t - d.t) > 0.3) this.t = d.t;
      if (d.s === 'swim') this.ang = v[8]; else if (d.s === 'wave' && Math.abs(this.crest - v[9]) > 3) this.crest = v[9];
      return;
    }
    if (++this.wrong < 2 && this.state !== 'enter') return;
    this.wrong = 0; // (word of it was lost, or you have only just come)
    if (d.s === 'still') { this.phase = 3; this.hp = 0; this.fall(); return; }
    if (this.phase && d.ph > this.phase) { this.shift(); return; }
    if (this.state === 'enter' && d.ph > 0) { this.phase = d.ph; if (d.ph > 1) this.arena(); this.bag.met = 1; }
    this.shed(); this.calm(); set(); this.told = false;
    if (d.s === 'caught') this.paint(this.n0); else if (d.s === 'gorged') for (let i = 0; i < 9; i++) this.body.colour[i] = 1;
    this.enter(d.s); this.t = d.t; this.crest = v[9];
  }
  /** its coloured piece: so many either side of the middle one */
  private paint(mid: number): void { for (let i = 0; i < NODES; i++) this.body!.colour[i] = Math.abs(i - mid) > 4 ? 0 : 1; }
  hear(t: Told): void {
    const n = t.slice(1) as number[];
    if (!this.body || this.state === 'gone') return;
    switch (t[0]) {
      // what whoever leads decides
      case 'db': if (this.led || this.over || this.state === 'enter' || this.state === 'shift') return; this.preyId = n[1]; if (this.state === 'caught' || this.state === 'gorged') this.shed(); this.calm(); this.go(t[1] as string, t[3] as number[]); break;
      case 'ds': if (!this.led && n[0] > this.phase) this.shift(); break;
      case 'df': if (!this.led && !this.over) { this.hp = 0; this.phase = 3; this.fall(); this.hold = n[0]; } break;
      case 'rip': this.rip(n[0]); break;
      // what anybody does to it
      case 'dh': if (this.led && !this.over && this.state !== 'shift' && this.state !== 'enter') this.hurt(n[0]); break;
      case 'dj': if (this.led) this.jar(n[0]); break;
      case 'dc': if (!this.over && this.state !== 'shift' && this.state !== 'caught' && this.state !== 'gorged') { this.from = n[2]; this.catch(n[0], n[1], false); } break;
      case 'dk': if (!this.over && this.state !== 'shift' && this.state !== 'gorged') { this.hand = n[1] as 1 | -1; this.choke(n[0], false); } break;
      case 'du': if (!this.over && this.state !== 'shift' && this.state !== 'caught') this.untie(n[0], n[1], false); break;
      case 'dr': if (!this.led && this.state === 'ride') { const by = n[0] - this.t; this.t += Math.abs(by) > 6 ? by : Math.max(-0.2, Math.min(0.4, by * 0.4)); } break;
      case 'dot': if (this.state === 'still' || this.state === 'swim' || this.fighting) this.eye(); break;
    }
  }

  // --- set up, take away --------------------------------------------------------------------------

  begin(): void {
    this.clear();
    this.maxHp = 900; this.inside = false; this.wrong = 0;
    this.hp = this.maxHp * (1 - this.won / 3); this.phase = 0; this.spent = false; this.omen = 0; this.tint = 0;
    this.enter('away');
    if (this.run.part === 5) this.floor();
    if (this.tamed) this.wait_();
  }
  floor(): void { for (const l of this.slabs) if (!l.real) this.lv.pieces.make(l, true); }
  private clear(): void {
    this.body?.dispose(); this.body = null;
    this.bits.length = 0; this.drunk.length = 0;
    for (const t of this.tears) { t.m.removeFromParent(); t.m.geometry.dispose(); (t.m.material as THREE.Material).dispose(); }
    this.tears.length = 0; this.storm = this.drops = this.gap = 0; this.sip = this.sipped = 0; this.great = false; this.told = this.film = false; this.twice = 0; this.bag_.length = 0; this.last = ''; this.n = 0;
    if (this.surf) { this.surf.removeFromParent(); this.surf.geometry.dispose(); (this.surf.material as THREE.Material).dispose(); this.surf = null; }
    this.lv.place.round(false);
  }
  dispose(): void { this.clear(); this.end?.dispose(); this.end = null; }

  /** `told`: a friend is at it already, from which stage, and whether it comes without much ado. */
  meet(told?: number, again?: boolean): void {
    if (this.body || this.tamed) return;
    const party = this.run.party;
    this.again_ = again ?? !!this.bag.met; this.from0 = Math.min(2, told ?? this.won);
    if (party) { this.led = party.leads; this.maxHp = Math.round(900 * (1 + 0.6 * (party.size - 1))); this.hp = this.maxHp * (1 - this.from0 / 3); this.inside = false; this.choose(); }
    this.body = new Body(this.run);
    const a = this.body.at;
    for (let i = 0; i < NODES; i++) { a[i * 3] = this.cx + 30 + i * GAP; a[i * 3 + 1] = this.y + 9; a[i * 3 + 2] = -9; }
    // three places on it that can be hit; put where the colour is
    const kind: Kind = { id: 'dragon', hp: 9999, box: { w: 1.7, h: 1.9 }, weight: 1, speed: 0, flies: true, open: true, model: place, burst: 0x1b1a1e,
      think: (o) => { o.vel.x = o.vel.y = o.vel.z = 0; }, pose: () => { /* it is only a place */ }, guard: (o, dmg) => this.guard(o, dmg) };
    for (let i = 0; i < 3; i++) { const b = this.run.actors.add(kind, this.cx, -60, WALK); b.awake = true; b.n.dragon = 1; b.group.visible = false; this.bits.push(b); }
    if (!party) this.run.view.set(COURT_VIEW);
    this.enter('enter'); this.step = 0; this.dry(); this.got = 0;
    this.quick = this.again_; this.film = this.run.audio.comes(this.quick ? AGAIN : 0);
    if (this.film) { this.t = this.quick ? AGAIN : 0; if (this.quick) this.step = 2; }
  }

  /** until the next stroke of the way it will come */
  private mark = 0; private marked = 0;
  private guard(a: Actor, dmg: number): number {
    const dive = this.state === 'dive';
    if (this.state !== 'caught' && this.state !== 'gorged' && !dive) return 0;
    if (dive) dmg *= 0.7; else if (this.great) dmg *= HARDER;
    if (this.time - this.hitAt < 0.06) return 0; // (one blow, however many places it touches)
    this.hitAt = this.time;
    this.log.hits++; this.got++;
    a.flash = 0;
    if (this.got % 6 === 5 && this.lv.ink < this.lv.full) this.lv.ink++;
    if (this.led) this.hurt(dmg); else { this.tells('dh', r2(dmg)); this.hp = Math.max(this.phase < 3 ? this.maxHp * (1 - this.phase / 3) + 1 : 1, this.hp - dmg); } // (whoever leads says when it is enough)
    return Math.min(dmg, 1);
  }
  private hurt(dmg: number): void {
    this.hp = Math.max(0, this.hp - dmg);
    if (this.hp <= 0) this.fall(); else if (this.phase < 3 && this.hp <= this.maxHp * (1 - this.phase / 3)) this.shift();
  }
  /** The small one got its teeth into it: that hurts, and it goes on with what it was doing. */
  jar(share: number): void {
    if (this.phase < 1 || this.hp <= 0 || this.state === 'enter' || this.state === 'shift' || this.state === 'still') return;
    if (!this.led) { this.tells('dj', share); this.at('roar', 4, 0.6); this.run.shake(0.3, 0.14); return; }
    const v = Math.min(share * this.maxHp / 3, this.hp - this.maxHp * (1 - this.phase / 3) - 2);
    this.at('roar', 4, 0.6); this.run.shake(0.3, 0.14);
    if (v < 1) return;
    this.hp -= v; this.run.host.entities.onPlayerHit?.({ x: this.pos.x, y: this.pos.y + 1, z: WALK }, Math.round(v), true, false);
  }
  private shift(): void {
    if (this.led) this.tells('ds', this.phase + 1);
    this.phase++; this.bag.stage = Math.max(this.bag.stage ?? 0, this.phase - 1); this.calm(); this.tint = Math.max(0.25, this.tint);
    this.shed(); this.enter('shift'); this.great = false; this.drops = this.storm = 0; this.told = false; this.bag_.length = 0; this.last = '';
    this.at('roar'); this.run.shake(0.8, 0.28);
    const two = this.phase === 2;
    if (!this.near) this.arena(); else this.run.stage({ title: two ? m('It\'s thirsty') : m('It rips the sky open'), at: { x: this.cx, y: this.y + 5, z: 3 }, far: 24, high: 4, act: () => this.arena() });
    const p = this.run.player; if (!p.dead) p.hp = Math.min(20, p.hp + 8); if (p.hunger < 14) p.hunger = 14;
    this.n = 0;
  }
  private fall(): void {
    const at = this.court(this.prey) ? this.prey.pos.x : this.run.player.pos.x;
    if (this.led) this.tells('df', r2(at));
    this.shed(); this.calm();
    for (const b of this.bits) { b.pos.y = b.home.y = -60; }
    this.enter('still');
    if (!reducedMotion()) this.run.combat.stop = 0.5;
    this.run.shake(0.7, 0.3); this.at('fall');
    for (const a of this.run.actors.list) if (!a.n.dragon && !a.dead && (!this.run.party || this.run.party.owns(a))) this.run.actors.hit(a, { dmg: 999, x: a.pos.x + 1, z: WALK, push: 4, lift: 5, heavy: true, from: 'world' });
    this.lv.blots.clear();
    this.hold = at;
  }
  /** Its colour runs off it. */
  /** The court changes with it: the floor has holes, and in the end its two ends are gone. */
  private arena(): void {
    const gone = this.phase === 2 ? [1, 3, 5] : this.phase === 3 ? [0, 6] : [];
    this.slabs.forEach((l, i) => {
      if (!gone.includes(i)) { if (!l.real) this.lv.pieces.make(l); return; }
      if (!l.real) return;
      this.lv.pieces.unmake(l); l.t = this.phase === 3 ? -9999 : -12; this.drunk.push(l);
      for (let k = 0; k < 10; k++) splash(wx(l.p.u0 + Math.random() * 5), this.y, 2);
    });
    const p = this.run.player, a = wx(COURT.u0 - 2 + this.in_), c = wx(COURT.u1 + 3 - this.in_);
    if (!this.near) { this.at('wash'); return; }
    if (p.pos.x > a) p.pos.x = a - 1; else if (p.pos.x < c) p.pos.x = c + 1;
    // nobody stands over a hole when it is over
    const s = this.slabs.filter((l) => l.real).sort((q, w) => Math.abs((q.p.u0 + q.p.u1) / 2 - uOf(p.pos.x)) - Math.abs((w.p.u0 + w.p.u1) / 2 - uOf(p.pos.x)))[0];
    if (s && !this.slabs.some((l) => l.real && uOf(p.pos.x) > l.p.u0 - 0.5 && uOf(p.pos.x) < l.p.u1 + 0.5)) { p.pos.x = wx((s.p.u0 + s.p.u1) / 2); p.vel.x = 0; }
    this.at('wash');
  }
  private get in_(): number { return this.phase === 3 ? 6 : 0; }
  private shed(): void {
    const b = this.body!;
    for (let i = 0; i < NODES; i++) if (b.colour[i] > 0.3) { splash(b.at[i * 3], b.at[i * 3 + 1], 3); }
    b.colour.fill(0); b.headColour = 0;
  }

  // --- ink ---------------------------------------------------------------------------------------------

  /** Ink came down at x, y. */
  inked(x: number, y: number, rx: number, ry: number): void {
    const b = this.body;
    if (!b || (this.state !== 'dive' && this.state !== 'caught')) return;
    let n = 0;
    for (let i = 2; i < NODES - 2; i++) {
      if (Math.abs(b.at[i * 3 + 2] - WALK) > 3) continue;
      const u = (b.at[i * 3] - x) / (rx + 0.6), v = (b.at[i * 3 + 1] - y) / (ry + 0.8);
      if (u * u + v * v < 1) { b.colour[i] = 1; n++; }
    }
    if (n < 2 || this.state === 'caught') return;
    // that piece is real now, and heavy
    let from = -1, to = -1;
    for (let i = 2; i < NODES - 2; i++) if (b.colour[i] > 0.5) { if (from < 0) from = i; to = i; }
    // (no more of it than you can reach)
    const mid = Math.max(5, Math.min(21, Math.round((from + to) / 2)));
    this.catch(mid, Math.max(this.cx - 15, Math.min(this.cx + 15, b.at[mid * 3])), true);
  }
  /** `yours`: it was your ink. */
  private catch(mid: number, hold: number, yours: boolean): void {
    if (yours) this.tells('dc', mid, r2(hold), this.from);
    this.great = false; this.paint(mid); this.n0 = mid; this.hold = hold;
    this.enter('caught'); this.got = 0; this.log.caught++;
    this.tint = Math.min(1, this.tint + 0.24);
    this.at('impact', 2); this.run.shake(0.3, 0.16);
    if (!yours) return;
    if (this.lv.ink < this.lv.full) this.lv.ink++;
    const p = this.run.player; if (!p.dead) p.hp = Math.min(20, p.hp + 2);
  }
  private n0 = 10;

  /** The ability while it lies there: the last stroke. */
  stroke(): boolean | null {
    if (this.state !== 'still') return null;
    if (this.t < 1.2) return false;
    this.tells('dot');
    this.eye(); return true;
  }
  private eye(): void {
    this.shed(); this.enter('dot'); this.hp = 0; this.phase = 3; this.run.party?.lift();
    this.bag.tamed = 1; this.bag.stage = 0;
    const p = this.run.player; p.vel.x = 0;
    this.run.sfx('dot');
    this.run.host.renderer.triggerSwing();
    for (let i = 0; i < 10; i++) { const T = 0.3, b = this.body!.at; particles.add({ kind: P.INK, x: p.pos.x, y: p.pos.y + 1.3, z: 9.6, vx: (b[0] - p.pos.x) / T + (Math.random() - 0.5), vy: (b[1] - p.pos.y - 1) / T + 3, life: T, size: 0.186, grow: 0.112, r: 0.02, g: 0.02, b: 0.03, a: 1, grav: 20, lit: LIT.SELF, inT: 0, outT: 0.04 }); }
    this.run.host.save();
  }

  /** Ink drawn out of what it is doing (drink.ts). */
  drink(dt: number, d: Drink): boolean {
    const b = this.body, p = this.run.player;
    if (!b || (this.state !== 'breath' && this.state !== 'coil')) return false;
    const a = b.at;
    if (this.state === 'breath') {
      if (!this.inJet()) return false; // (it is all round you: whichever way you point)
      this.sip += dt; this.sipped = 0.2;
      const was = this.got; this.got = Math.floor(this.sip / 0.32); if (this.got > was) d.gain();
      if (this.sip > CHOKE) { this.log.drunk++; this.choke(p.pos.x + this.hand * 3.4, true); }
      return true;
    }
    if (this.t < 0.3 || (this.run.party && Math.abs(p.pos.x - this.low) > 10)) return false;
    this.sip += dt;
    const n = Math.floor(this.time * 9) % NODES; for (let i = 0; i < 2; i++) { const j = (n + i * 7) % NODES; particles.add({ kind: P.INK, x: a[j * 3], y: a[j * 3 + 1], z: 9.6, vx: (p.pos.x - a[j * 3]) * 5, vy: (p.pos.y + 1 - a[j * 3 + 1]) * 5, life: 0.2, size: 0.186, grow: 0.03, r: 0.02, g: 0.02, b: 0.03, a: 0.95, lit: LIT.SELF, inT: 0.01, outT: 0.03 }); }
    if (this.sip > UNTIE) {
      this.log.untied++; d.gain(2);
      const s = p.pos.x > this.cx ? -1 : 1;
      this.untie(p.pos.x + s * 2.4, s, true);
    }
    return true;
  }
  /** A stroke is out of its ring: it has tied itself in a knot. */
  private untie(hold: number, s: number, yours: boolean): void {
      if (yours) this.tells('du', r2(hold), s);
      const b = this.body!; this.run.blows.off('coil'); b.colour.fill(0); for (let i = 7; i < 16; i++) b.colour[i] = 1;
      this.n0 = 11; this.hold = hold; this.from = -s; this.great = true; this.enter('caught'); this.got = 0;
      this.at('impact', -2); if (this.near) { this.run.shake(0.5, 0.24); this.run.punch(0, -7); }
  }
  /** Out of breath: its head is down beside you, full of its own ink. */
  private choke(x: number, yours: boolean): void {
    const b = this.body!;
    if (yours) this.tells('dk', r2(x), this.hand);
    this.run.blows.off('breath');
    for (let i = 0; i < NODES; i++) b.colour[i] = i < 9 ? 1 : 0;
    this.n0 = 3; this.got = 0; this.hold = Math.max(this.cx - 14, Math.min(this.cx + 14, x)); this.from = -this.hand; this.great = true;
    this.enter('gorged'); this.at('impact', 1); if (this.near) { this.run.shake(0.5, 0.24); this.run.punch(0, -7); } if (yours) this.lv.rich = 1;
  }
  /** Is the player in its breath, with nothing in between? */
  private inJet(): boolean {
    const p = this.run.player, a = this.body!.at, d = (a[0] - p.pos.x) * this.hand;
    if (d < 0 || d > Math.min(46, Math.max(0, this.t) * 34) || p.pos.y > this.y + 3.6) return false;
    return !this.sheltered(a[0]);
  }
  /** a standing stone between the player and x? */
  private sheltered(x: number): Live | null {
    const p = this.run.player.pos.x;
    return this.lv.pieces.named('stele').find((l) => { const q = wx((l.p.u0 + l.p.u1) / 2); return l.real && (q - p) * (x - q) > 0; }) ?? null;
  }
  private hand: 1 | -1 = 1;
  private sip = 0;
  private sipped = 0;
  private tick = 0;
  /** one of its great blows came to nothing */
  private great = false;
  private crest = 0;
  private surf: THREE.Mesh | null = null;
  /** where a throw goes that nobody aims: the nearest of it, if it is near */
  nearest(x: number, y: number, out: { u: number; y: number }): boolean {
    const b = this.body;
    if (!b || !this.fighting) return false;
    let best = 8;
    for (let i = 3; i < NODES - 4; i++) { if (Math.abs(b.at[i * 3 + 2] - WALK) > 3) continue; const d = Math.hypot(b.at[i * 3] - x, b.at[i * 3 + 1] - y); if (d < best) { best = d; out.u = uOf(b.at[i * 3]); out.y = b.at[i * 3 + 1]; } }
    return best < 8;
  }

  // --- each frame ------------------------------------------------------------------------------------------

  update(dt: number, real: number): void {
    const run = this.run, p = run.player, u = uOf(p.pos.x);
    this.time += dt; this.t += this.state === 'dot' ? real : dt;
    if (this.state === 'away') {
      if (run.part !== 5) return;
      const door = COURT.u0 + 2;
      this.omen = this.bag.met ? 1 : clamp01((u - door + 14) / 13);
      if (run.party) { // (whoever comes first; whoever leads says so)
        if (run.party.leads) { if (run.party.standing().some((s) => uOf(s.p.pos.x) > door + 3.5)) { this.choose(); this.meet(); } } else if (u > door + 3.5 && !p.dead && Math.abs(run.t - this.asked) > 0.4) { this.asked = run.t; this.tells('dm'); }
      } else if (u > door + 3.5 && !p.dead) this.meet();
      return;
    }
    const b = this.body;
    if (!b) { this.after(real); return; }
    this.struck = Math.max(0, this.struck - dt);
    if (run.party && !this.over) {
      const was = this.inside, in_ = !p.dead && u > COURT.u0 + 3 && u < COURT.u1 + 4;
      if (!was && in_) { this.inside = true; this.lv.frame(COURT_VIEW); }
      if (this.led && run.party.with && (this.toldT -= dt) <= 0) { this.toldT = 0.4; this.tells('d', this.report()); }
      if (this.led && !this.court(this.prey)) this.choose();
    }
    if (((this.phase > 0 && this.hp > 0) || (this.state === 'enter' && this.film)) && this.near) this.pen();
    if (this.storm > 0 && this.fighting && (this.gap -= dt) <= 0) { this.gap = 0.24; this.storm--; const p = this.some; if (this.led) this.lv.blots.drop(this.storm % 3 === 0 ? p.pos.x + p.vel.x * 0.5 : this.cx + (Math.random() - 0.5) * 24, this.y + 10.5, 3, 0.85); }
    this.move(b, dt, real);
    this.torn(dt);
    this.pos.x = b.at[0]; this.pos.y = b.at[1]; this.pos.z = b.at[2];
    b.update(this.hushed ? 0 : real);
    this.zones(b);
    // the floor it drank comes back by itself in the end (what it is still drinking is there, and stays on the list)
    if (this.state !== 'gulp') for (let i = this.drunk.length - 1; i >= 0; i--) { const l = this.drunk[i]; l.t += dt; if (l.real) this.drunk.splice(i, 1); else if (l.t > 11) { this.lv.pieces.make(l); this.drunk.splice(i, 1); } }
  }

  /** Nobody leaves while it lasts. */
  private pen(): void {
    const p = this.run.player, a = wx(COURT.u0 - 2 + this.in_), c = wx(COURT.u1 + 3 - this.in_);
    if (this.run.show.on) return;
    if (p.pos.x > a) { p.pos.x = a; p.vel.x = Math.min(0, p.vel.x); } else if (p.pos.x < c) { p.pos.x = c; p.vel.x = Math.max(0, p.vel.x); }
  }

  /** The head goes there; the rest follows like a rope. */
  private lead(b: Body, x: number, y: number, z: number): void {
    const a = b.at;
    a[0] = x; a[1] = y; a[2] = z;
    for (let i = 1; i < NODES; i++) this.pull(a, i, i - 1);
  }
  private pull(a: Float32Array, i: number, j: number): void {
    const dx = a[i * 3] - a[j * 3], dy = a[i * 3 + 1] - a[j * 3 + 1], dz = a[i * 3 + 2] - a[j * 3 + 2], l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
    if (l <= GAP * 0.98) return;
    const k = GAP / l;
    a[i * 3] = a[j * 3] + dx * k; a[i * 3 + 1] = a[j * 3 + 1] + dy * k; a[i * 3 + 2] = a[j * 3 + 2] + dz * k;
  }
  /** Steer the head toward a place, never faster than `v`. */
  private seek(b: Body, x: number, y: number, z: number, rate: number, v: number, dt: number): void {
    const a = b.at, k = 1 - Math.exp(-rate * dt), l = Math.hypot(x - a[0], y - a[1], z - a[2]) || 1, s = Math.min(k, v * dt / l);
    this.lead(b, a[0] + (x - a[0]) * s, a[1] + (y - a[1]) * s, a[2] + (z - a[2]) * s);
  }

  /** It comes, and the music says when: a line behind the hills, ink that runs together on the
   *  floor, and on the leap of the tune it rises out of that. The long slide brings it down to
   *  you. Nothing moves. Then it strikes the floor twice, and on the third beat it is a fight. */
  private comes(b: Body, dt: number, real: number): [jaw: number, gloom: number] {
    const run = this.run, { cx, y } = this, a = b.at, c = run.audio.coming, was = this.step;
    if (c >= 0) this.t = c; else if (this.hushed) this.t += real;
    const T = this.t, side = this.prey.pos.x > cx ? -1 : 1, px = Math.max(cx - 12, Math.min(cx + 12, this.prey.pos.x + side * 6));
    const burst = (x: number, n: number): void => { for (let i = 0; i < n; i++) splash(x + (Math.random() - 0.5) * 5, y, 8 + (i % 3) * 3); };
    let jaw = 0.1, gloom = 0;
    if (T < COMES.leap && !this.quick) {
      // far off, and only a line; it goes down behind the hills as the bow begins
      const k = clamp01(T / COMES.gather), down = smooth(clamp01((T - COMES.gather + 1.6) / 2));
      this.lead(b, cx + 30 - 50 * k - 6 * down, y + 11 + 2.4 * Math.sin(T * 0.9) - 26 * down, -34);
      b.root.visible = down < 1;
      // ink comes along the floor from everywhere, more and more of it
      const g = clamp01((T - COMES.gather + 0.6) / (COMES.leap - COMES.gather + 0.6));
      gloom = 0.34 * g;
      // ... and lies there in one pool, blacker and wider, until something is under it
      if (g > 0.08 && this.near) {
        const mk = run.level.manner.marks, p = this.pool ??= [M.WASH, M.SPLAT].map((kind) => mk.add({ kind, x: cx, y, z: 8.4, dx: 1, w: 1, h: 1, life: 1, color: 0x14151a, a: 0, dry: 0 }));
        const [wash, body] = p, beat = 0.06 * Math.sin(T * 9) * g;
        wash.t = 0.1; wash.w = 3 + 13 * g; wash.h = 0.9 + 1.5 * g; wash.y = y + 0.1; wash.a = 0.5 * g;
        body.t = 0.1; body.w = (1.5 + 8 * g * g) * (1 + beat); body.h = (0.7 + 2.4 * g * g) * (1 + beat); body.y = y + 0.1; body.a = Math.min(0.95, 0.2 + g);
      }
      if (g > 0 && dt > 0) {
        if (particles.room(0.8)) for (let i = 0, n = Math.random() < 0.3 + g ? 1 + Math.round(2 * g) : 0; i < n; i++) { const s = Math.random() < 0.5 ? -1 : 1, d = 4 + Math.random() * 15, q = 0.9 - 0.4 * g; particles.add({ kind: P.INK, x: cx + s * d, y: y + 0.08, z: 7.6 + Math.random() * 2, vx: -s * d / q, vy: 0, life: q, size: 0.12 + 0.1 * g, grow: 0.05, r: 0.02, g: 0.02, b: 0.03, a: 0.85, lit: LIT.SELF, inT: 0.1, outT: 0.08 }); }
        if ((this.tick -= dt) <= 0) { this.tick = 0.5 - 0.3 * g; splash(cx + (Math.random() - 0.5) * (1.5 + 3 * g), y, 7 + Math.round(4 * g)); if (g > 0.55 && this.near) run.shake(0.2, 0.03 + 0.07 * g); }
      }
      return [jaw, gloom];
    }
    if (this.step < 1) {
      // up, out of it
      this.step = 1; this.dry();
      b.root.visible = true;
      for (let i = 0; i < NODES; i++) { a[i * 3] = cx; a[i * 3 + 1] = y - 3 - i * GAP; a[i * 3 + 2] = 3; }
      burst(cx, 10);
      if (this.near) { run.shake(1.1, 0.3); run.punch(0, -8); run.ui.title(m('The Ink Dragon'), m('You can only hit it where it has colour')); }
    }
    if (T < COMES.slide && !this.quick) {
      const u = T - COMES.leap, w = (u - 1.1) * 1.55;
      if (u < 1.1) this.lead(b, cx + Math.sin(u * 3) * 1.1, y - 3 + 17 * easeOut(u / 1.1), 3);
      else this.seek(b, cx + 14 * Math.sin(w), y + 12 + 2.2 * Math.cos(w * 1.3), 2 + 2 * Math.cos(w), 6, 34, dt);
      if (u < 1.6 && dt > 0 && particles.room(0.8)) for (let i = 0; i < 3; i++) { const j = Math.floor(Math.random() * NODES) * 3; if (a[j + 1] > y) particles.add({ kind: P.INK, x: a[j], y: a[j + 1], z: a[j + 2] + 1, vx: (Math.random() - 0.5) * 3, vy: -2, life: 0.5, size: 0.16, grow: 0.03, r: 0.02, g: 0.02, b: 0.03, a: 0.9, grav: 14, lit: LIT.SELF, outT: 0.2 }); }
      return [1, 0.12];
    }
    if (T < COMES.one) {
      // down with the slide, and its face in front of yours
      if (this.step < 2) { this.step = 2; if (this.near) run.punch(0, 4); }
      this.seek(b, px, y + 4.2 + (T < COMES.still - 0.6 ? 0.14 * Math.sin(this.time * 2) : 0), WALK - 0.8, this.quick ? 9 : 6, this.quick ? 90 : 44, dt);
      if (T >= COMES.still && !this.quick) learn(SEEN);
      return [T < COMES.land + 0.5 && !this.quick ? 1 : 0.14, 0.16];
    }
    // one; and two
    if (this.step < 3) this.step = 3;
    if (T >= COMES.two && this.step < 4) this.step = 4;
    // (its chin is on the floor with the beat; before the second it is already on its way)
    const two = this.step === 4, s = T - (two ? COMES.two : COMES.one), hit = Math.exp(-s * 5), low = s < 0.1 || (!two && T > COMES.two - 0.1);
    if (this.step !== was && this.near) { run.shake(two ? 1 : 0.7, two ? 0.38 : 0.28); run.punch(two ? 0.03 : -0.03, two ? -9 : -6); }
    if (this.step !== was) { burst(px - side * 2, two ? 5 : 3); burst(cx - side * 9, two ? 5 : 3); for (const l of this.slabs) if (l.real) splash(wx((l.p.u0 + l.p.u1) / 2), y, 7); }
    this.seek(b, px, low ? y + 0.9 : y + 1.2 + (two ? 4.2 : 3.4) * (1 - Math.exp(-s * 6)), WALK - 0.8, low ? 60 : 16, 60, dt);
    jaw = two ? 1 : 0.5; gloom = 0.45 * hit;
    if (T >= COMES.fight) { this.phase = 1 + (run.party ? this.from0 : this.won); if (this.phase > 1) this.arena(); this.bag.met = 1; this.wait = 1; this.ang = side > 0 ? 0 : Math.PI; this.film = false; this.enter('swim'); }
    return [jaw, gloom];
  }

  private move(b: Body, dt: number, real: number): void {
    const run = this.run, p = run.player, q_ = this.prey, { cx, y } = this, a = b.at;
    let jaw = 0.12 + 0.1 * Math.sin(this.time * 1.7), gloom = [0, 0.12, 0.42, 0.85][this.phase] ?? 0;
    switch (this.state) {
      case 'enter': {
        if (this.film) { [jaw, gloom] = this.comes(b, dt, real); break; }
        // far behind the hills first, only a line; then it turns and comes
        const T = this.again_ ? 1.8 : 4.2, k = clamp01(this.t / T), w = k * 6.6 + 0.4;
        const far = 1 - smooth(k * 1.2 - 0.2);
        this.lead(b, cx + 24 * Math.cos(w) + far * 5, y + 8 + 3.4 * Math.sin(w * 1.6), 2 - 34 * far * (this.again_ ? 0.4 : 1));
        if (!this.again_ && this.got === 0 && k > 0.5) { this.got = 1; this.at('roar'); run.shake(1, 0.26); if (this.near) run.ui.title(m('The Ink Dragon'), m('You can only hit it where it has colour')); jaw = 1; }
        if (k > 0.5 && k < 0.8) jaw = 1;
        if (k >= 1) { this.phase = 1 + (run.party ? this.from0 : this.won); if (this.phase > 1) this.arena(); this.bag.met = 1; this.wait = 1; this.ang = 0; this.enter('swim'); }
        break;
      }
      case 'swim': {
        this.ang += dt * (this.phase === 3 ? 1.35 : 1.05);
        this.seek(b, cx + Math.cos(this.ang) * 17, y + 9.6 + Math.sin(this.ang * 2) * 2.4, 3.4 + Math.sin(this.ang) * 1.5, 5, 24, dt);
        if ((this.wait -= dt) <= 0 && this.led && !q_.dead && (!run.party || this.court(q_)) && this.drops <= 0) this.next();
        break;
      }
      case 'rain': {
        this.ang += dt * 1.3;
        this.seek(b, cx + Math.cos(this.ang) * 16, y + 11 + Math.sin(this.ang * 2) * 1.6, 3, 5, 26, dt);
        jaw = 0.8;
        if (this.drops > 0 && (this.gap -= dt) <= 0) { this.gap = this.phase === 3 ? 0.2 : 0.27; this.drops--; const p = this.some, at = this.drops % 3 === 0 ? p.pos.x + p.vel.x * 0.5 : cx + (Math.random() - 0.5) * 34; if (this.led) this.lv.blots.drop(at, y + 10.5, 3, 0.85); }
        if (this.drops <= 0 && this.t > 1.2) { this.wait = 0.9; this.enter('swim'); }
        break;
      }
      case 'aim': {
        if (this.t < 0.05 && !this.told) { this.told = true; if (this.near) this.run.blows.warn('dive', { from: this.pos, secs: AIM + 0.35, hint: m('Ink it as it passes') }); }
        const k = clamp01(this.t / AIM);
        if (this.t < AIM * 0.55) this.low = Math.max(cx - 14, Math.min(cx + 14, q_.pos.x));
        this.seek(b, cx + this.from * 20, y + 10.5, WALK, 4.5, 32, dt);
        jaw = k;
        // where it will pass, in cinnabar
        if ((this.mark -= dt) <= 0) { // (short strokes one after the other, the way it will come; drawn from both its ends)
          this.mark = 0.05; const n = this.marked++;
          for (const o of [0, 0.5]) { const q = (n * 0.05 + o) % 1; this.path(q, V); const x = V.x, h = V.y; this.path(Math.min(1, q + 0.02), V); this.lv.manner.marks.add({ kind: M.CUT, x, y: h, z: 9.9, dx: V.x - x, dy: V.y - h, w: 2, h: 0.95, bend: 0.1, life: 0.95, color: CINNABAR, a: 0.9, dry: 0.3 }); }
        }
        if (k >= 1) { this.told = false; this.enter('dive'); this.log.dives++; this.at('dive', -6); this.at('sweep', -8); }
        break;
      }
      case 'dive': {
        const T = this.phase === 3 ? DIVE * 0.9 : DIVE, k = this.t / T;
        this.path(Math.min(1, k), V);
        const w = 1 - Math.exp(-16 * dt);
        if (k < 1) this.lead(b, a[0] + (V.x - a[0]) * w, a[1] + (V.y - a[1]) * w, a[2] + (WALK + 0.2 - a[2]) * w);
        else this.lead(b, a[0] - this.from * 20 * dt, a[1] + 9 * dt, a[2]);
        jaw = k < 0.5 ? 1 : 0.3;
        this.touch(b);
        if (this.t > T + 0.75) { if (this.twice > 0) { this.twice--; this.dive(); } else { this.wait = this.phase === 3 ? 0.9 : 1.3; this.ang = this.from > 0 ? Math.PI : 0; this.enter('swim'); } }
        break;
      }
      case 'caught': case 'gorged': {
        const T = (this.state === 'gorged' ? GORGED : HOLD) + (this.great ? LONGER : 0), c = this.n0, th = this.t > T - 0.5 ? 1 : 0;
        if (this.state === 'caught') {
          // the coloured piece lies on the ground, both ends strain to get away
          const k = 1 - Math.exp(-9 * dt), i = c * 3;
          a[i] += (this.hold + Math.sin(this.time * 31) * 0.05 * (1 + th * 3) - a[i]) * k; a[i + 1] += (y + 0.95 + Math.abs(Math.sin(this.time * 9)) * 0.12 - a[i + 1]) * k; a[i + 2] += (WALK - a[i + 2]) * k;
          const s = this.from;
          a[0] += ((this.hold - s * 7.5 + Math.sin(this.time * 5) * 1.4) - a[0]) * k * 0.4; a[1] += (y + 6.5 + Math.sin(this.time * 7) * 1.2 - a[1]) * k * 0.4;
          for (let j = c - 1; j >= 0; j--) this.pull(a, j, j + 1);
          for (let j = c + 1; j < NODES; j++) { a[j * 3 + 1] += Math.max(-0.4, (y + 0.7 + (j - c) * 0.22 + Math.sin(this.time * 6 + j) * 0.4 - a[j * 3 + 1])) * k * 0.25; this.pull(a, j, j - 1); }
        } else this.seek(b, this.hold - this.from * 3.2, y + 1.9 + Math.sin(this.time * 8) * 0.12, WALK, 7, 20, dt);
        jaw = 0.6 + 0.4 * Math.sin(this.time * 11);
        if (th) for (let j = 0; j < NODES; j++) b.colour[j] = Math.max(0, b.colour[j] - dt * 1.4);
        if (this.t > T) { this.great = false; this.shed(); this.at('wash'); this.enter('loose'); }
        break;
      }
      case 'loose': case 'shift': {
        this.seek(b, cx + this.from * 9, y + 11.5, 5, 3.5, 26, dt);
        jaw = this.state === 'shift' ? 1 : 0.4;
        if (this.t > (this.state === 'shift' ? 1.7 : 0.7)) { this.wait = 0.7; this.ang = this.from > 0 ? 0 : Math.PI; this.enter('swim'); }
        break;
      }
      case 'gulp': {
        const k = clamp01(this.t / GULP);
        this.hold = Math.max(cx - 12, Math.min(cx + 12, this.low));
        this.seek(b, this.hold - this.from * 5.5, y + 4.6 - k * 1.2, WALK, 5, 30, dt);
        jaw = 1;
        // colour rises out of the floor into its mouth
        if (particles.room(0.8)) for (const l of this.drunk) for (let i = 0; i < 2; i++) { const x = wx(l.p.u0 + Math.random() * 5), q = 0.45; particles.add({ kind: P.INK, x, y: y + 0.1, z: 8 + Math.random() * 2, vx: (a[0] - x) / q, vy: (a[1] - 0.6 - y) / q, life: q, size: 0.211, grow: 0.062, r: 0.05 + 0.5 * Math.random(), g: 0.28, b: 0.34, a: 0.9, lit: LIT.SELF, inT: 0.03, outT: 0.08 }); }
        for (const l of this.drunk) this.lv.colour.wash(l.p.u0, l.p.u1, y - 3, y, dt * 0.8);
        if (k >= 1) {
          for (const l of this.drunk) { this.lv.pieces.unmake(l); l.t = 0; }
          this.at('wash'); run.shake(0.3, 0.12);
          // what it drank shines in its throat
          for (let i = 0; i < NODES; i++) b.colour[i] = i < 8 ? 1 : 0;
          this.n0 = 4; this.got = 0; b.headColour = 0;
          this.tint = Math.max(0.1, this.tint - 0.2);
          this.enter('gorged');
        }
        break;
      }
      case 'inhale': { // to one end of the court, low, and its mouth opens
        const T = INHALE * (this.phase === 3 ? 0.85 : 1), k = clamp01(this.t / T);
        if (k < 0.55) this.low = Math.max(cx - 21, Math.min(cx + 21, q_.pos.x + this.hand * 11));
        this.seek(b, this.low, y + 2.1 + Math.sin(this.time * 9) * 0.1, WALK, 5, 40, dt);
        jaw = k;
        // the air goes into it
        if (particles.room(0.8)) for (let i = 0; i < 3; i++) { const d = 3 + Math.random() * 9, q = 0.4; particles.add({ kind: P.INK, x: a[0] - this.hand * d, y: a[1] + (Math.random() - 0.5) * 6, z: 9.4, vx: this.hand * d / q, vy: 0, life: q, size: 0.124, grow: 0.03, r: 0.05, g: 0.05, b: 0.09, a: 0.7, lit: LIT.SELF, inT: 0.05, outT: 0.05 }); }
        if (k >= 1) { this.enter('breath'); this.log.breaths++; this.sip = this.sipped = this.got = 0; this.tick = 0.05; this.at('roar', -4); this.at('dive', -8); run.shake(0.5, 0.2); }
        break;
      }
      case 'breath': { // all along the floor
        this.seek(b, this.low, y + 2 + Math.sin(this.time * 23) * 0.12, WALK, 6, 20, dt);
        jaw = 1; this.sipped -= dt;
        const far = Math.min(46, this.t * 34), stone = this.lv.pieces.named('stele').filter((l) => l.real).map((l) => wx((l.p.u0 + l.p.u1) / 2)).filter((q) => (a[0] - q) * this.hand > 0).sort((q, w) => (w - q) * this.hand)[0], drunk = this.sipped > 0;
        let end = far; if (stone !== undefined) end = Math.min(end, (a[0] - stone) * this.hand - 0.8); if (drunk) end = Math.min(end, Math.max(0.5, (a[0] - p.pos.x) * this.hand - 0.6));
        if (particles.room(0.9)) for (let i = 0; i < 14; i++) { const T = 0.2 + Math.random() * 0.28, l = Math.max(1, end) * (0.55 + Math.random() * 0.45); particles.add({ kind: P.INK, x: a[0] - this.hand * (1 + Math.random() * end * 0.6), y: y + 0.4 + Math.random() * 2.6, z: 8.4 + Math.random() * 1.6, vx: -this.hand * l / T * 0.8, vy: (Math.random() - 0.5) * 3, life: T, size: (0.9 + Math.random() * 0.7) * 0.62, grow: 0.372, r: 0.015, g: 0.017, b: 0.03, a: 0.9, lit: LIT.SELF, inT: 0.03, outT: 0.1 }); }
        if (drunk) for (let i = 0; i < 2; i++) particles.add({ kind: P.INK, x: p.pos.x + this.hand * (1 + Math.random() * 1.6), y: p.pos.y + 0.4 + Math.random() * 1.8, z: 9.7, vx: -this.hand * 9, vy: 0, life: 0.14, size: 0.211, grow: 0.03, r: 0.1, g: 0.3, b: 0.42, a: 0.95, lit: LIT.SELF, inT: 0.01, outT: 0.04 });
        if ((this.tick -= dt) <= 0) { this.tick = 0.6; this.at('sweep', -9, 0.6); run.shake(0.3, 0.08); if (!drunk && !run.player.dead && this.inJet() && run.strike(2, a[0], WALK, 4, undefined, 'breath')) this.stung++; }
        if (this.t > BREATH) { this.wait = 0.8; this.enter('swim'); }
        break;
      }
      case 'coil': case 'squeeze': { // a ring round you, and it closes
        const T = COIL * (this.phase === 3 ? 0.88 : 1), k = this.state === 'coil' ? clamp01(this.t / T) : 1, r = 8.5 - 6.3 * smooth(k) + (this.state === 'squeeze' ? 0.25 * Math.sin(this.t * 30) : 0);
        if (k < 0.35) this.low += (q_.pos.x - this.low) * (1 - Math.exp(-6 * dt));
        const w = this.time * 2.6, f = 1 - Math.exp(-9 * dt);
        for (let i = 0; i < NODES; i++) { const g = w - i * GAP / Math.max(2.4, r) , R = r + i * 0.045, X = this.low + Math.cos(g) * R, Y = y + 1.9 + Math.sin(g) * R * 0.8; a[i * 3] += (X - a[i * 3]) * f; a[i * 3 + 1] += (Y - a[i * 3 + 1]) * f; a[i * 3 + 2] += (WALK + 0.9 * Math.sin(i * 0.6) - a[i * 3 + 2]) * f; }
        jaw = 0.4 + 0.3 * k;
        if (this.t > 0.35) { const m0 = Math.max(0.6, r - 1.3), d = p.pos.x - this.low; if (Math.abs(d) > m0 && (!run.party || (this.near && !p.dead && (this.preyId === run.party.me || Math.abs(d) < m0 + 0.8)))) { p.pos.x = this.low + Math.sign(d) * m0; p.vel.x = 0; } }
        if (this.state === 'coil') { if (k >= 1) { this.enter('squeeze'); this.got = 0; this.at('impact'); run.shake(0.4, 0.2); } break; }
        // (one hard squeeze, however many frames it takes)
        if (!this.got && (!run.party || (this.near && Math.abs(p.pos.x - this.low) < 2.4 && Math.abs(p.pos.y - y) < 5)) && run.strike(6, this.low + (p.pos.x > this.low ? -1 : 1), WALK, 1, undefined, 'coil')) { this.got = 1; this.stung += 2; }
        if (this.t > 0.6) { this.shed(); this.enter('loose'); }
        break;
      }
      case 'swell': { // out at one end the ink rises, higher than anything
        const k = clamp01(this.t / SWELL);
        this.seek(b, cx + this.hand * 25, y + 3 + 7 * k, 4, 4, 34, dt); jaw = k;
        this.crest = cx + this.hand * 27; this.roll(k, dt);
        if (k >= 1) { this.enter('wave'); this.log.waves++; this.got = 0; this.at('sweep', -10); this.at('dive', -9); }
        break;
      }
      case 'wave': {
        const was = this.crest; this.crest -= this.hand * RUSH * dt; this.roll(1, dt); jaw = 1;
        this.lead(b, this.crest + this.hand * 0.6, y + TALL - 2.4 + Math.sin(this.time * 6) * 0.3, WALK - 0.6);
        run.shake(0.1, 0.05);
        const past = (x: number): boolean => (was - x) * this.hand > 0 && (this.crest - x) * this.hand <= 0;
        // it breaks on the stone you stand behind, and what rode on it comes down
        const st = this.lv.pieces.named('stele').find((l) => l.real && past(wx((l.p.u0 + l.p.u1) / 2) + this.hand)), sx = st ? wx((st.p.u0 + st.p.u1) / 2) : 0;
        if (st) {
          for (let i = 0; i < 40; i++) splash(sx + this.hand * (1 + Math.random() * 2), y + Math.random() * 6, 2);
          this.lv.pieces.unmake(st);
          if (run.party ? this.there.some((s) => (sx - s.p.pos.x) * this.hand > 0) : (sx - p.pos.x) * this.hand > 0) {
            this.log.broken++; run.blows.off('wave'); this.calm();
            for (let i = 0; i < NODES; i++) b.colour[i] = i < 10 ? 1 : 0;
            this.n0 = 4; this.hold = Math.max(cx - 13, Math.min(cx + 13, sx - this.hand * 0.5)); this.from = -this.hand; this.great = true; this.enter('gorged'); this.got = 0;
            this.at('impact', -3); run.shake(0.7, 0.3); run.punch(0, -8); break;
          }
        }
        if (!this.got && Math.abs(this.crest - p.pos.x) < 1.6 && !p.dead) { this.tick -= dt; if (this.tick <= 0) { this.tick = 0.26; if (run.strike(this.got ? 2 : 6, this.crest + this.hand * 2, WALK, 13, undefined, 'wave')) this.got = 1; } }
        if ((this.crest - cx) * this.hand < -28) { this.calm(); this.wait = 0.8; this.enter('swim'); }
        break;
      }
      case 'tear': {
        this.ang += dt * 1.2;
        this.seek(b, cx + Math.cos(this.ang) * 15, y + 11 + Math.sin(this.ang * 2) * 1.5, 3, 5, 26, dt);
        jaw = 1;
        const every = 0.72;
        if (this.drops > 0 && this.t > (4 - this.drops) * every) { this.drops--; if (this.led) { const p = this.some, x = r2(p.pos.x + p.vel.x * 0.25); this.rip(x); this.tells('rip', x); } }
        if (this.drops <= 0 && this.t > 3.6) { this.wait = 0.6; this.enter('swim'); }
        break;
      }
      case 'still': {
        // it comes down along the floor, its head beside you
        const s = this.hold > cx ? -1 : 1, x = Math.max(cx - 13, Math.min(cx + 13, this.hold + s * 4.2)), k = 1 - Math.exp(-2.6 * dt);
        this.lead(b, a[0] + (x - a[0]) * k, a[1] + (y + 0.95 - a[1]) * k, a[2] + (WALK - 0.4 - a[2]) * k);
        for (let i = 1; i < NODES; i++) { const g = i * GAP; a[i * 3] += (x + s * g * 0.86 - a[i * 3]) * k * 0.6; a[i * 3 + 1] += (y + 0.7 + Math.sin(i * 0.55) * 0.35 + 0.12 * Math.sin(this.t * 1.6 + i * 0.3) - a[i * 3 + 1]) * k; a[i * 3 + 2] += (WALK - 1.4 + Math.sin(i * 0.4) - a[i * 3 + 2]) * k; this.pull(a, i, i - 1); }
        jaw = 0.15 + 0.12 * Math.sin(this.t * 1.6); gloom = 0.55 * (1 - clamp01(this.t));
        for (const l of this.slabs) if (!l.real && this.t > 0.4) this.lv.pieces.make(l);
        break;
      }
      case 'dot': {
        gloom = 0;
        if (this.t > 0.3) b.headColour = 1;
        if (this.t >= 1.05) { this.enter('wake'); this.at('roar', 5); this.at('seal', 0, 0.8); run.shake(0.8, 0.16); this.lv.flood(uOf(a[0])); this.yaw0 = p.pos.x > a[0] ? Math.PI / 2 : -Math.PI / 2; }
        break;
      }
      case 'wake': {
        // colour runs down it; it rises over you, and the picture gets its depth
        for (let i = 0; i < NODES; i++) if (this.t * 26 > i) b.colour[i] = Math.min(1, b.colour[i] + real * 5);
        const k = smooth(this.t / 1.7), w = this.t * 2.2;
        this.seek(b, p.pos.x + Math.cos(w) * 6 * (1 - k * 0.8), y + 2 + 5 * k, WALK + Math.sin(w) * 5 * k, 3, 14, real);
        if (this.t > 1.7 && !this.curve) { this.lv.place.round(true); this.fly(b); run.view.set(null, 1.4); }
        if (this.t > 1.75) { this.enter('ride'); this.set = p.yaw = Math.atan2(a[6] - a[0], a[8] - a[2]); this.own = false; run.host.renderer.setHeldVisible(false); }
        break;
      }
      case 'ride': // (all on one back: whoever leads says how far it is)
        if (run.party?.leads && run.party.with && (this.toldT -= real) <= 0) { this.toldT = 0.5; this.tells('dr', r2(this.t)); }
        this.ride(b, real); return;
      case 'home': {
        // it curls up by the bank and waits
        const w = this.t * 0.4, x = wx(24), k = 1 - Math.exp(-1.6 * real);
        this.lead(b, a[0] + (x + 5.5 - a[0]) * k, a[1] + (50.2 + Math.sin(w * 3) * 0.12 - a[1]) * k, a[2] + (WALK - 0.5 - a[2]) * k);
        for (let i = 1; i < NODES; i++) { const g = i * 0.42 + 0.4; a[i * 3] += (x + 5.2 - i * 0.12 - 5.2 * (1 - Math.cos(g)) - a[i * 3]) * k; a[i * 3 + 1] += (48.4 + Math.sin(i * 0.7 + w * 2) * 0.8 - a[i * 3 + 1]) * k; a[i * 3 + 2] += (WALK - 1.5 - Math.sin(g) * 4.4 - a[i * 3 + 2]) * k; this.pull(a, i, i - 1); }
        if (this.t > 1.8) this.spent = true;
        break;
      }
      case 'gone': b.fade = Math.max(0, 1 - this.t / 0.9); if (this.t > 0.95) this.clear(); return;
      case 'away': break;
    }
    b.jaw = damp(b.jaw, jaw, 12, real);
    this.lv.gloom = damp(this.lv.gloom, gloom, 1.6, real);
  }

  /** How it passes: down through the low point and up the other side. */
  private path(k: number, v: THREE.Vector3): void {
    const x0 = this.cx + this.from * 20, x1 = this.cx - this.from * 20, q = 2 * k - 1;
    // a parabola through the ends and the low point
    const l0 = (k - 0.5) * (k - 1) * 2, l1 = -4 * k * (k - 1), l2 = 2 * k * (k - 0.5);
    v.set(x0 * l0 + this.low * l1 + x1 * l2, this.y + 1.35 + 9.4 * q * q, WALK);
  }

  private touch(b: Body): void {
    const p = this.run.player, a = b.at, my = p.pos.y + 0.9;
    if (this.struck > 0) return;
    if (Math.abs(a[0] - p.pos.x) < 1.35 && Math.abs(a[1] - my) < 1.7) { this.struck = 1.2; this.run.strike(5, a[0] + this.from, WALK, 8, undefined, 'dive'); return; }
    for (let i = 3; i < NODES - 3; i++) if (Math.abs(a[i * 3] - p.pos.x) < 0.7 && Math.abs(a[i * 3 + 1] - my) < 1.3) { this.struck = 1.2; this.run.strike(3, a[i * 3] + this.from, WALK, 5, undefined, 'dive'); return; }
  }

  /** The places to strike sit on what has colour. */
  private zones(b: Body): void {
    const dive = this.state === 'dive', on = this.state === 'caught' || this.state === 'gorged' || dive, a = b.at;
    this.bits.forEach((o, i) => {
      const n = dive ? i * 2 : Math.max(0, Math.min(NODES - 1, this.n0 + (i - 1) * 2));
      o.pos.x = on ? a[n * 3] : this.cx; o.pos.y = on ? a[n * 3 + 1] - 0.95 : -60; o.pos.z = WALK; o.dead = !on; o.gone = 0; o.stun = 0;
    });
  }

  // --- what it does next ----------------------------------------------------------------------------------------

  private drops = 0;
  private gap = 0;
  private dive(): void { this.from = -this.from; this.enter('aim'); this.at('warnBreath', 0, 1, Math.max(0, AIM - 1.1)); }
  private rainfall(n: number): void { this.enter('rain'); this.drops = n; this.gap = 0.4; this.at('warnWind', 2); }
  private gulp(g: number[]): void {
    this.enter('gulp'); this.log.gulps++;
    this.low = g[0]; this.from = g[0] > this.cx ? 1 : -1;
    this.drunk.push(...g.slice(1).map((i) => this.slabs[i]).filter((l) => l.real));
    for (const l of this.drunk) this.lv.place.strokes.set(l.p.id, 2);
    this.at('warnBreath', -3, 1, Math.max(0, GULP - 1.1));
  }
  /** what is still to come before anything comes again */
  private bag_: string[] = [];
  private last = '';
  /** Never the same twice running; every blow of a stage comes round. */
  private pick(): string {
    if (!this.bag_.length) {
      this.bag_ = { 1: ['dive', 'breath', 'rain', 'dive'], 2: ['gulp', 'coil', 'dive2', 'call', 'breath'], 3: ['wave', 'storm', 'tear', 'coil', 'dive3', 'gulp'] }[this.phase as 1 | 2 | 3]!.slice();
      if (this.n > 0) for (let i = this.bag_.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [this.bag_[i], this.bag_[j]] = [this.bag_[j], this.bag_[i]]; }
      if (this.bag_[0] === this.last) this.bag_.push(this.bag_.shift()!);
    }
    return (this.last = this.bag_.shift()!);
  }
  /** how often it was drunk or drawn open to no avail: whoever hasn't found that out by now is told, every time, until it works */
  private stung = 0;
  private tell(what: 'breath' | 'coil', secs: number): void {
    if (this.stung < 3 || (what === 'breath' ? this.log.drunk : this.log.untied) > 0) return;
    const key = RiftUI.key(), touch = touchUI();
    if (this.near) this.run.ui.say(what === 'breath' ? (touch ? m('It\'s breathing ink. Face it and hold the brush button to soak it up') : m('It\'s breathing ink. Face it and hold {key} to soak it up', { key })) : touch ? m('Hold the brush button to open a gap in the ring of ink') : m('Hold {key} to open a gap in the ring of ink', { key }), secs);
    this.run.ui.glow(true);
  }
  private next(): void {
    this.n++; this.choose();
    const what = this.pick(), x = this.prey.pos.x;
    // (what is left to chance, or hangs on where they stand, is settled here for all of them)
    const g = what === 'gulp' ? this.thirst(x) : what === 'breath' || what === 'wave' ? [x > this.cx ? -1 : 1] : what === 'coil' ? [r2(x)] : [this.from];
    this.tells('db', what, this.preyId, g);
    this.go(what, g);
  }
  private warn(id: string, o: Parameters<Ink['host']['blows']['warn']>[1]): void { if (this.near) this.run.blows.warn(id, o); }
  /** Which of the floor it drinks: under them, and one beside it (never all: there is always somewhere to go). */
  private thirst(x: number): number[] {
    const u = uOf(x), near = this.slabs.filter((l) => l.real).sort((q, w) => Math.abs((q.p.u0 + q.p.u1) / 2 - u) - Math.abs((w.p.u0 + w.p.u1) / 2 - u));
    return [r2(x), ...near.slice(0, Math.min(this.phase === 3 ? 3 : 2, Math.max(0, near.length - 3))).map((l) => this.slabs.indexOf(l))];
  }
  private go(what: string, g: number[]): void {
    const run = this.run, p = this.prey, key = RiftUI.key();
    if (what.startsWith('dive') || what === 'storm') this.from = g[0];
    switch (what) {
      case 'dive': this.dive(); break;
      case 'dive2': this.twice = 1; this.dive(); break;
      case 'dive3': this.twice = 2; this.dive(); break;
      case 'storm': this.twice = 1; this.storm = 11; this.gap = 0.6; this.dive(); break;
      case 'rain': this.rainfall(9); break;
      case 'tear': this.enter('tear'); this.drops = 4; this.at('warnTear', -2); this.warn('tear', { from: p.pos, secs: 0.9, hint: m('Get off the red line') }); break;
      case 'gulp': this.gulp(g); this.warn('gulp', { from: this.pos, secs: GULP, hint: m('Hit its throat') }); break;
      case 'call': for (let i = 0; this.led && i < 2; i++) { const s = i ? 1 : -1, a = run.actors.add(i ? KINDS.faint : KINDS.brolly, this.cx + s * (17 - this.in_), this.y, WALK); splash(a.pos.x, this.y, 9); } this.rainfall(6); break;
      case 'breath': this.hand = g[0] as 1 | -1; this.enter('inhale'); this.at('warnBreath', -2); this.warn('breath', { from: this.pos, secs: INHALE, trick: true, hint: m('That\'s ink. Hold {key} to soak it up', { key }) }); this.tell('breath', INHALE + BREATH); break;
      case 'coil': this.low = g[0]; this.sip = 0; this.enter('coil'); this.at('warnWind', -4); this.at('swish', -8); this.warn('coil', { from: this.pos, secs: COIL, trick: true, hint: m('Ink all round you. Hold {key} to open a gap', { key }) }); this.tell('coil', COIL + 0.6); break;
      case 'wave': this.hand = g[0] as 1 | -1; this.tick = 0; this.enter('swell'); this.at('roar', -5); this.at('warnTear', -6); this.warn('wave', { from: this.pos, secs: SWELL + 1.4, trick: true, hint: m('Ink the outline of a stone and hide behind it') }); break;
    }
  }
  /** drops that fall while it does something else */
  private storm = 0;

  /** The wave: a wall of ink with foam along its lip. */
  private roll(k: number, dt: number): void {
    if (!this.surf) {
      const mt = new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 }, uK: { value: 0 }, uD: { value: 1 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
        vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `varying vec2 vP; uniform float uT, uK, uD;
void main() {
  float x = vP.x * uD, y = vP.y + 7.0, h = ${TALL.toFixed(1)} * uK;   // x < 0: ahead of it
  float lip = 2.6 * smoothstep(0.35, 1.0, y / max(h, 0.1)) + 0.4 * sin(y * 1.3 + uT * 7.0);
  float front = x + lip + 1.0 - 2.2 * pow(1.0 - clamp(y / max(h, 0.1), 0.0, 1.0), 2.0);
  float top = h - 0.011 * max(x, 0.0) * max(x, 0.0) + 0.25 * sin(x * 1.7 - uT * 6.0) - y;
  float a = smoothstep(0.0, 0.22, front) * smoothstep(0.0, 0.22, top) * smoothstep(15.0, 6.0, x);
  if (a < 0.01) discard;
  float foam = 1.0 - smoothstep(0.0, 0.55, min(front, top)), run = smoothstep(0.55, 0.95, sin(front * 2.4 + y * 0.35 + 1.2 * sin(y * 0.8 + uT * 3.0)) * 0.5 + 0.5);
  vec3 c = mix(vec3(0.012, 0.014, 0.026), vec3(0.05, 0.10, 0.19), run * 0.8);
  gl_FragColor = vec4(mix(c, vec3(0.80, 0.75, 0.62), foam * (0.65 + 0.35 * sin(y * 5.0 + uT * 9.0))), a);
}` });
      this.surf = new THREE.Mesh(new THREE.PlaneGeometry(34, 26), mt); this.surf.renderOrder = 7;
      this.run.scene.add(this.surf);
    }
    const u = (this.surf.material as THREE.ShaderMaterial).uniforms; u.uT.value += dt; u.uK.value = smooth(k); u.uD.value = this.hand;
    this.surf.visible = true; this.surf.position.set(this.crest, this.y + 6, 9.95);
    if (particles.room(0.8)) for (let i = 0; i < 3; i++) splash(this.crest - this.hand * (2 + Math.random()), this.y + TALL * k * Math.random(), 1);
  }
  private calm(): void { if (this.surf) this.surf.visible = false; }

  /** A tear in the paper, from top to bottom: first a thread of red, then the black behind it. */
  private rip(x: number): void {
    const g = new THREE.PlaneGeometry(1, 30, 1, 14), v = g.attributes.position;
    for (let i = 0; i < v.count; i++) v.setX(i, v.getX(i) * (0.55 + 0.45 * Math.sin(v.getY(i) * 2.1 + i)) + 0.12 * Math.sin(v.getY(i) * 3.7));
    const o = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xa31408, fog: false, transparent: true, side: THREE.DoubleSide }));
    o.position.set(x, this.y + 10, 9.9); o.scale.x = 0.06; o.renderOrder = 6;
    this.run.scene.add(o); this.tears.push({ x, t: 0, m: o });
    this.run.sfx('warnTear', { x, y: this.y, z: WALK });
  }
  private torn(dt: number): void {
    for (let i = this.tears.length - 1; i >= 0; i--) {
      const t = this.tears[i], was = t.t; t.t += dt;
      const mt = t.m.material as THREE.MeshBasicMaterial;
      if (t.t < 0.62) t.m.scale.x = 0.07 + 0.05 * Math.sin(t.t * 40); else {
        if (was < 0.62) { mt.color.set(0x07080b); this.run.sfx('impact', { x: t.x, y: this.y, z: WALK }); this.run.shake(0.25, 0.14); if (Math.abs(this.run.player.pos.x - t.x) < 1.25) this.run.strike(4, t.x + Math.sign(t.x - this.run.player.pos.x) * 0.5, WALK, 6, undefined, 'tear'); }
        const k = (t.t - 0.62) / 0.6; t.m.scale.x = 2 * easeOut(k * 5) * (1 - smooth(k)); mt.opacity = 1 - smooth(k * 1.2 - 0.2);
        if (k >= 1) { t.m.removeFromParent(); t.m.geometry.dispose(); mt.dispose(); this.tears.splice(i, 1); }
      }
    }
  }

  // --- home ----------------------------------------------------------------------------------------------------------

  private fly(b: Body): void {
    const a = b.at, s = this.lv.sheet, pts = [new THREE.Vector3(a[0], a[1], a[2])];
    const over = (u: number): number => { for (let y = 158; y > 40; y--) if (s.at(Math.round(u), y)) return y; return 0; };
    for (let u = COURT.u0 - 30, i = 0; u > 70; u -= 62, i++) {
      let top = 46; for (let q = -20; q <= 20; q += 4) top = Math.max(top, over(u + q));
      pts.push(new THREE.Vector3(wx(u), Math.min(168, top + 9 + 5 * Math.sin(i * 1.3)), WALK + 9 + 9 * Math.sin(i * 0.9)));
    }
    pts.push(new THREE.Vector3(wx(44), 62, WALK + 12), new THREE.Vector3(wx(22), 54, WALK + 7), new THREE.Vector3(wx(12), 51.5, WALK + 1));
    this.curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    this.curve.arcLengthDivisions = 400; this.curve.getLengths();
  }
  /** Seconds of the flight. */
  static readonly FLIGHT = 25;
  private ride(b: Body, dt: number): void {
    const run = this.run, p = run.player, T = Dragon.FLIGHT, k = clamp01(this.t / T), e = k < 0.06 ? smoother(k / 0.06) * 0.03 + 0 : 0.03 + (k - 0.06) / 0.94 * 0.97, q = k > 0.9 ? 1 - Math.pow((1 - k) / 0.1, 1.6) * (1 - (0.03 + 0.84 / 0.94 * 0.97)) : e, a = b.at;
    this.curve!.getPointAt(clamp01(q), V);
    V.y += Math.sin(this.t * 1.9) * 0.7 * (1 - k);
    const w = 1 - Math.exp(-8 * dt);
    const n4 = 12 + 9 * this.seat, ox = a[n4], oz = a[n4 + 2];
    this.lead(b, a[0] + (V.x - a[0]) * w, a[1] + (V.y - a[1]) * w, a[2] + (V.z - a[2]) * w);
    b.jaw = damp(b.jaw, 0.1, 5, dt); this.lv.gloom = damp(this.lv.gloom, 0, 2, dt);
    this.pos.x = a[0]; this.pos.y = a[1]; this.pos.z = a[2];
    // you sit behind its horns; looking about is yours
    run.host.renderer.setHeldVisible(false); // (the change of view shows it again)
    const mount = smooth(this.t / 0.8);
    p.pos.x += (a[n4] - p.pos.x) * mount; p.pos.y += (a[n4 + 1] + 0.85 - p.pos.y) * mount; p.pos.z += (a[n4 + 2] - p.pos.z) * mount;
    p.vel.x = p.vel.y = p.vel.z = 0; p.clearFall(); p.untouchable = true;
    for (const [id, at] of this.seats) { const i = 12 + 9 * this.seatOf(id); at.x = a[i]; at.y = a[i + 1] + 0.85; at.z = a[i + 2]; }
    // you look ahead and a little to the scroll below, until you look for yourself; then you turn with it
    if (Math.hypot(a[n4] - ox, a[n4 + 2] - oz) > 0.02) {
      const go = Math.atan2(-(a[n4] - ox), -(a[n4 + 2] - oz));
      if (Math.abs(turnTo(this.set, p.yaw)) > 0.03 && this.t > 0.3) this.own = true;
      if (this.own) p.yaw += turnTo(this.yaw0, go); else { p.yaw += turnTo(p.yaw, go + 0.42 * Math.min(1, run.host.renderer.camera.aspect / 1.5)) * (1 - Math.exp(-2.6 * dt)); p.pitch = damp(p.pitch, -0.16, 2, dt); }
      this.set = p.yaw; this.yaw0 = go;
    }
    if (Math.random() < dt * 20) { const i = 3 + (Math.random() * 26 | 0); particles.add({ kind: P.PETAL, x: a[i * 3], y: a[i * 3 + 1], z: a[i * 3 + 2], vx: Math.random() - 0.5, vy: 0.5, vz: Math.random() - 0.5, life: 2, size: 0.2, r: 0.9, g: 0.35, b: 0.45, a: 0.9, grav: 0.8, drag: 0.5, lit: LIT.SELF, outT: 0.6 }); }
    if (k > 0.7 && !this.banked) { this.banked = true; this.lv.bank(); }
    if (k >= 1) this.land();
  }
  /** friends sit one behind the other */
  private seats = new Map<number, { x: number; y: number; z: number }>();
  /** where a friend sits, while you ride */
  sits(id: number): { x: number; y: number; z: number } | null {
    if (this.state !== 'ride' || this.t < 1) { this.seats.clear(); return null; }
    let q = this.seats.get(id); if (!q) this.seats.set(id, q = { ...this.pos }); return q;
  }
  private seatOf(id: number): number { return this.run.party!.standing().filter((s) => s.id < id).length; }
  private get seat(): number { return this.run.party ? this.seatOf(this.run.party.me) : 0; }
  private banked = false;
  /** the way you were last turned, and whether you have looked about since */
  private set = 0;
  private own = false;
  private land(): void {
    const p = this.run.player, c = this.run.map.at('start');
    p.pos.x = c.x - 1; p.pos.y = c.y + 0.6; p.pos.z = WALK; p.yaw = Math.PI / 2; p.pitch = 0; p.untouchable = false;
    this.curve = null;
    this.run.host.renderer.setHeldVisible(true);
    this.enter('home');
    this.run.sfx('camp');
  }
  /** The game was closed after the last stroke: there it still lies. */
  private wait_(): void {
    this.body = new Body(this.run);
    const a = this.body.at;
    for (let i = 0; i < NODES; i++) { a[i * 3] = wx(24); a[i * 3 + 1] = 49; a[i * 3 + 2] = WALK - i * 0.2; }
    this.body.colour.fill(1); this.body.headColour = 1;
    this.hp = 0; this.phase = 3;
    this.lv.place.round(true); this.lv.bank();
    this.land();
    if (this.bag.paid) { this.enter('gone'); this.t = 2; this.clear(); this.lv.place.round(true); this.way(); }
  }

  /** The orb has it. */
  sealed(): void {
    this.spent = false;
    this.enter('gone');
    this.run.player.hp = 20;
    const c = this.pos;
    for (let i = 0, n = particles.amount(90); i < n; i++) { const u = Math.random() * 6.28, r = 1 + Math.random() * 6; particles.add({ kind: P.INK, x: c.x + Math.cos(u) * r, y: c.y + (Math.random() - 0.4) * 4, z: c.z + Math.sin(u) * r, vx: -Math.cos(u) * r, vy: Math.random(), vz: -Math.sin(u) * r, life: 1 + Math.random() * 0.6, size: 0.211, grow: 0.031, r: 0.03, g: 0.22, b: 0.24, a: 0.9, lit: LIT.SELF, inT: 0.1, outT: 0.5 }); }
    this.way();
  }
  /** The way out stands open. */
  private way(): void { this.end ??= new Ending(this.run); }
  end: Ending | null = null;
  private leaving = 0;
  private after(dt: number): void {
    const e = this.end, s = this.run.seal.state;
    if (!e) return;
    if (s === 'done') e.leap(this.pos.x, this.pos.y + 0.6, this.pos.z);
    e.update(dt);
    if (e.entered && !this.leaving && s !== 'draw' && s !== 'shake') { this.leaving = 1; this.run.finish(); }
  }
}
