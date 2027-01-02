// The Roofback Ray, the city's boss. It swims in the air between the two
// cities; blows glance off its back, so be in the city its belly looks at. The
// tiles it sheds lie about in heaps: turn over beside one and it falls up into
// the belly. Three of those and it hangs there, open. Each stage has one blow no
// step gets you out of, only turning over, and that opens it for long:
//   1  the tide: a wave of tiles over your whole street, and the ray lies spent
//      behind it. Over to the other city, and down on its back.
//   2  it rolls over, tears the street up, and hammers the two cities in turn:
//      be always on the other one.
//   3  it rings the bell on its tail: eight beats, then everything loose falls.
//      Turn over on the last beat and you land on your feet (a lamp post holds
//      you too, but then it hardly opens).
// At nothing left it is not dead: `spent`, it lies there and breathes.
//
// It moves by plan, not by physics: this class sets where it is each frame and
// the Actor only carries the body and takes the blows.

import * as THREE from 'three';
import { WARN_SECS, type RiftSfx } from '../audio';
import { clamp01, damp, easeOut, reducedMotion, share, smooth, smoother, turnTo } from '../../engine/ease';
import type { Joint } from '../../engine/mobs/rig';
import { LIT, P, particles } from '../../engine/gfx/Particles';
import type { Actor, Hit, Kind } from '../run/Actors';
import type { Run } from '../run/Run';
import { RiftUI } from '../run/UI';
import { touchUI } from '../../ui/TouchControls';
import { m, type Msg } from '../../i18n';
import type { Pack } from './foePack';
import type { Prey } from '../together/Party';
import { heap, load, type Pull } from './pull';
import { dust, lift, to } from './foes';
import { HIGH, LOW } from './kit';
import { bellySide } from './sides';
import { rayModel, RAY_MID, RAY_SCALE } from './rayModel';
import type { Tiles } from './manner';
import { SIGN, type Sign, type Signs } from './signs';

const MID = (LOW + HIGH) / 2;
/** seconds of warning: the pass, the shower, the tail */
const WARN = { sweep: 1.2, shower: 1, tail: 1.1 };
/** how long the belly stays open: by itself, after three heaps, after its great blow came to nothing */
const OPEN = 1.5, STRUCK = 2.8, LONG = 3.8;
/** the tide: warning, crossing, and how long it lies there; the hammer: warning, and from stroke to stroke */
const TIDE = { warn: 1.7, go: 2.1, lie: 3.6 }, HAMMER = { warn: 1.6, beat: 1.55, quick: 1.35 };
/** what helps against each: said to whoever keeps being caught. `here`: it is meant for the street the player is on */
const key = (): Msg => (touchUI() ? m('the arrows button') : RiftUI.key());
const HINT: Record<string, (here: boolean) => Msg> = {
  sweep: () => m('It\'s about to charge through. Get off the red lane, or press {key} to turn over', { key: key() }),
  shower: () => m('Tiles are about to land in the blue rings. Keep moving'),
  tail: () => m('Its tail\'s coming down. Get out of the red ring'),
  tide: () => m('The wave\'s too wide to outrun. Press {key} to turn over. When the ray lies flat, stand in the golden ring and press {key} again to land on its back', { key: key() }),
  hammer: (here) => (here ? m('Your street\'s about to be hit. Press {key} to turn over', { key: key() }) : m('It\'s going for the other street next. Stay where you are')),
  bell: () => m('On the eighth stroke of the bell the city turns over. Press {key} on eight to turn with it', { key: key() }),
};
/** the bell: a beat (126 to the minute), and how many are counted */
export const BEAT = 60 / 126, COUNT = 8;
/** half the width of the pass, and how near a lamp post is near enough */
const WIDE = 3.1, REACH = 2.5;
/** heaps into the belly that bring it down; how long it holds still for whoever has never done it, and how often */
export const SORES = 3;
const OFFER = { secs: 10, most: 3 };
/** what the bell on its tail hits */
const TAIL = 2.8;

export interface Hall { x: number; z: number; r: number; posts: { x: number; z: number }[] }
type Move = 'enter' | 'swim' | 'sweepUp' | 'sweep' | 'shower' | 'offer' | 'tailUp' | 'tail' | 'rear' | 'open' | 'shrug' | 'roll' | 'shift' | 'bell' | 'tideUp' | 'tide' | 'beach' | 'pinned' | 'hammer' | 'spent' | 'gone';
interface Fall { s: Sign; at: number; up: 1 | -1; let: boolean }

const ground = (up: number): number => (up > 0 ? LOW : HIGH);
const Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), Q3 = new THREE.Quaternion(), AX = new THREE.Vector3(1, 0, 0), AZ = new THREE.Vector3(0, 0, 1), V = new THREE.Vector3();

/** What whoever leads says of it. */
export interface RayTold { s: Move; t: number; ph: number; f: 1 | -1; hp: number; max: number; p: [number, number, number]; ang: number; a: [number, number]; d: [number, number]; st: 1 | -1; sk: number; h: number; o: number; dz: number; tr: number; /** whom it is after */ q: number; g?: number[]; fl?: number[][] }

export class Ray {
  maxHp = 760;
  hp = this.maxHp;
  // --- with friends: whoever leads decides what it does, the others see the same and answer for themselves ---
  /** this game decides */
  led = true;
  /** whom it is after */
  private prey_: Prey | null = null; private preyId = 0;
  private get prey(): Prey { return this.prey_ ?? (this.run.player as unknown as Prey); }
  /** something new to tell, or only where it aims now */
  private news = false; private fixed = false; private toldT = 0;
  /** what whoever leads said, while the bell still rings here */
  private later: RayTold | null = null;
  /** 0 not begun, 1 to 3 */
  phase = 0;
  spent = false;
  /** the middle of its body */
  readonly pos = { x: 0, y: MID, z: 0 };
  /** the city its belly looks at */
  face: 1 | -1 = 1;
  state: Move = 'enter';
  t = 0;
  /** counts blows turned by its back, and is told off when one landed */
  glances = 0;
  /** beats counted since the bell (0 none) */
  beat = 0;
  private stroke = 0;
  /** how the fight went (for tests) */
  readonly log = { hits: 0, opens: 0, bells: 0, thrown: 0, flung: 0, felled: 0, tricks: 0, held: 0, blows: {} as Record<string, number>, caught: {} as Record<string, number>, stage: [0, 0, 0] };
  private actor: Actor;
  private yaw = Math.PI; private pitch = 0; private roll = 0; private bank = 0;
  private ang = Math.PI / 2;
  private wait = 1; private n = 0; private limit = 3; private last = ''; private cycles = 0;
  private a = { x: 0, z: 0 }; private d = { x: 0, z: 1 };
  private sign: Sign | null = null;
  private falls: Fall[] = [];
  private safe: Sign[] = [];
  private shade: (Sign | null)[] = [null, null];
  private struck = false; private brief = false;
  /** how long it opens this time */
  private open = OPEN;
  /** heaps that hit home since it last opened: each leaves a tear in the belly that glows */
  private dizzy = 0;
  get sores(): number { return this.dizzy; }
  /** tries with the heaps that came to nothing, one after the other (three in a row of anything else do not count) */
  fails = 0;
  /** knows how it is done: it was brought down with heaps once */
  get learnt(): boolean { return !!this.run.save.bag?.tiles; }
  /** brought down with heaps: all the panes stay torn while it is open */
  private torn = false;
  private offers = 0; private shed_ = false; private saidT = 0; private side: 1 | -1 = 1;
  /** the player turned over and has not landed since */
  private flown = false;
  /** the hammer: which street next, which stroke, and whether one landed on the player */
  private street: 1 | -1 = 1; private hits = 0; private clean = true;
  private flinch = 0;
  /** all that was loose is in the air: it hits wherever it hits */
  private wild = 0;
  /** blows landed in this opening: a few of them give a heart back */
  private got = 0;
  private flap = 0; private bristle = 0;

  constructor(private run: Run, private pack: Pack, private signs: Signs, private hall: Hall, private hearts: (hp: number) => void, private pull: Pull, private tear: (stage: number) => void) {
    const kind: Kind = { id: 'ray', hp: this.maxHp, box: { w: 7, h: 2.2 }, weight: 1, speed: 0, flies: true, open: true, model: rayModel, scale: RAY_SCALE, burst: 0x46506a,
      think: (a) => this.place(a), pose: (a, dt) => this.pose(a, dt), guard: (a, dmg, h) => this.guard(a, dmg, h) };
    this.actor = run.actors.add(kind, hall.x, MID, hall.z - 44);
    this.actor.awake = true;
    this.pos.x = hall.x; this.pos.z = hall.z - 44;
    pull.passed = (a) => this.flung(a);
    pull.lit = (a) => (this.usable(a) ? 0.55 + 0.3 * Math.sin(this.run.t * 6) : 0);
    pull.drawn = (a) => (this.target || (a.n.sure && this.phase > 0 && !this.spent) ? this.pos : null);
  }
  /** can something be thrown at it now? */
  private get target(): boolean { return !this.spent && !['enter', 'shift', 'gone', 'beach', 'pinned', 'tide'].includes(this.state) && !this.run.show.on; }

  /** Something loose on its way to the other city meets it in the middle. */
  private flung(a: Actor): void {
    const sure = !!a.n.sure && this.phase > 0 && !this.spent && this.state !== 'shift';
    if (!sure && !this.target || Math.hypot(a.pos.x - this.pos.x, a.pos.z - this.pos.z) > (sure ? 8 : 5.5)) return;
    const big = a.kind === load, from = -a.up;
    for (let i = 0, n = particles.amount(big ? 26 : 16); i < n; i++) { const u = Math.random() * 6.28, v = 3 + Math.random() * 6; particles.add({ kind: P.PIXEL, x: a.pos.x, y: a.my, z: a.pos.z, vx: Math.cos(u) * v, vy: (Math.random() * 6 - 1) * from, vz: Math.sin(u) * v, life: 0.7, size: 0.26, grow: 0.1, r: 0.09, g: 0.13, b: 0.2, grav: 15 * from, drag: 0.5, outT: 0.2 }); }
    a.dead = true; a.gone = 0.2;
    if (from !== this.face && !sure && this.wild <= 0) { // (on the roof: no use)
      this.at('block', -5); this.why(m('That only hit its back. Throw from the street its belly faces'), true); return;
    }
    this.log.flung++; this.flinch = 1; this.dizzy = Math.min(SORES, this.dizzy + 1); this.fails = 0; this.actor.flash = 1;
    this.at('impact', big ? -4 : 0); this.at('break', this.dizzy * 2); this.run.shake(0.35, big ? 0.28 : 0.22); this.run.punch(0.02, 4);
    this.pos.y += this.face * 1.5; // (it is knocked upward, off the belly)
    // (chips of lacquer and a stroke across the belly, in lantern colours)
    (this.run.level.manner as Tiles).split(this.pos.x, this.pos.y - this.face * 2.4, this.pos.z, 5, -this.face, true); (this.run.level.manner as Tiles).split(a.pos.x, a.my, a.pos.z, big ? 3 : 2, from);
    for (let i = 0, n = particles.amount(20); i < n; i++) { const u = Math.random() * 6.28, v = 3 + Math.random() * 6; particles.add({ kind: P.PIXEL, x: this.pos.x, y: this.pos.y - this.face * 1.8, z: this.pos.z, vx: Math.cos(u) * v, vy: -this.face * (1 + Math.random() * 5), vz: Math.sin(u) * v, life: 0.55, size: 0.14, grow: 0.03, r: 0.9, g: 0.45, b: 0.14, lit: LIT.SELF, grav: 9 * this.face, outT: 0.2 }); }
    const c = this.run.combat; c.combo++; c['comboT'] = 2.4;
    { const v = this.wild > 0 ? 12 : big ? 34 : 24; this.run.host.entities.onPlayerHit?.({ x: this.pos.x, y: this.pos.y - this.face * 2.5, z: this.pos.z }, v, true, false); this.hurt(v); }
    if (this.spent || this.phase < 1 || this.state === 'shift') return;
    if (!this.led) { // (whoever leads counts them; it comes down when they say so)
      this.run.party!.level('rs', this.run.player.up, this.wild > 0 ? 1 : 0);
      if (this.dizzy >= SORES) (this.run.save.bag ??= {}).tiles = 1; else if (this.wild <= 0) this.run.ui.say(m('Right in the belly, {n} of {of}!', { n: this.dizzy, of: SORES }), 1.6);
      return;
    }
    if (this.fells(this.run.player.up)) return;
    if (this.wild <= 0) { if (this.state === 'offer' && !this.learnt) this.t = Math.min(this.t, 1); this.run.ui.say(this.learnt ? m('Right in the belly, {n} of {of}!', { n: this.dizzy, of: SORES }) : m('Right in the belly, {n} of {of}! Turn over again and throw the next heap', { n: this.dizzy, of: SORES }), this.learnt ? 1.6 : 2.8); }
  }
  /** Enough of them have hit home: down it comes, belly to that street. */
  private fells(up: 1 | -1): boolean {
    if (this.dizzy >= SORES && ['swim', 'shower', 'offer', 'tailUp', 'tail', 'sweepUp', 'shrug', 'roll'].includes(this.state)) {
      const first = !this.learnt; (this.run.save.bag ??= {}).tiles = 1; this.log.felled++;
      this.clear(); this.face = up; this.rear(first ? LONG : STRUCK); this.torn = true; this.at('roar', 5, 0.8);
      this.run.ui.say(m('It\'s down! Hit its belly, quick!'), 3);
      return true;
    }
    return false;
  }
  /** Why a try with the heaps came to nothing, in a few words, not over and over. */
  private why(t: Msg, fail: boolean): void { if (fail) this.fails++; if (this.saidT > 0) return; this.saidT = 5; this.run.ui.say(t, 3); }
  /** Will this one hit the belly if you turn over beside it? */
  usable(a: Actor): boolean { return this.target && this.phase > 0 && !a.dead && !a.n.over && (a.kind === heap || a.kind === load) && a.up === this.face && Math.hypot(a.pos.x - this.pos.x, a.pos.z - this.pos.z) < 22 && Math.hypot(a.pos.x - this.hall.x, a.pos.z - this.hall.z) < this.hall.r + 2; }
  /** The heaps that are of use: a golden ring round each, and from the one beside you light runs up to where it will strike. */
  private rings: (Sign | null)[] = []; private spot: Sign | null = null;
  private show(dt: number): void {
    const p = this.run.player, l = this.run.actors.list; let n = 0, near: Actor | null = null, d = this.pull.reach + 0.5;
    if (!p.dead) for (const a of l) {
      if (n >= 5 || !this.usable(a)) continue;
      const s = this.rings[n] ??= this.signs.get(SIGN.SAFE, 0, 0, 0, a.up, 1.7); n++;
      if (s) { s.x = a.pos.x; s.z = a.pos.z; s.y = a.soles; s.up = a.up; s.k = 0; s.a = this.state === 'offer' ? 1 : 0.6; }
      const q = Math.hypot(a.pos.x - p.pos.x, a.pos.z - p.pos.z); if (p.up === a.up && q < d) { d = q; near = a; }
    }
    for (let i = n; i < this.rings.length; i++) { const s = this.rings[i]; if (s) s.on = false; } this.rings.length = n;
    if (near) {
      const s = this.spot ??= this.signs.get(SIGN.SAFE, 0, 0, 0, 1, 2.6), y = this.pos.y - this.face * 2;
      if (s) { s.x = this.pos.x; s.z = this.pos.z; s.y = y; s.up = -this.face as 1 | -1; s.k = 0; }
      if (particles.room(0.6)) for (let i = 0; i < 2; i++) if (Math.random() < dt * 40) { const k = Math.random() * 0.8, T = 0.7; particles.add({ kind: P.PIXEL, x: near.pos.x + (this.pos.x - near.pos.x) * k, y: near.my + (y - near.my) * k, z: near.pos.z + (this.pos.z - near.pos.z) * k, vx: (this.pos.x - near.pos.x) * 0.3 / T, vy: (y - near.my) * 0.3 / T, vz: (this.pos.z - near.pos.z) * 0.3 / T, life: T, size: 0.1, grow: 0.02, r: 0.3, g: 0.6, b: 0.85, a: 0.95, lit: LIT.SELF, inT: 0.15, outT: 0.25 }); }
    } else if (this.spot) { this.spot.on = false; this.spot = null; }
  }
  /** You turned over: did you mean a heap, and was it too far off? (asked a moment later, once it is clear whether one came along) */
  private turnT = 0; private took = 0; private missed = 99;
  private turned(): void {
    const p = this.run.player, was = -p.up; this.turnT = 0; if (this.learnt || !this.target || ['tideUp', 'hammer', 'bell', 'sweep'].includes(this.state)) return;
    this.missed = 99; this.took = this.log.flung; for (const a of this.run.actors.list) if (this.usable(a) && a.up === was) this.missed = Math.min(this.missed, Math.hypot(a.pos.x - p.pos.x, a.pos.z - p.pos.z));
    if (this.missed < 11) this.turnT = 0.2;
  }
  private stayed(): void { if (this.log.flung === this.took && !this.run.actors.list.some((a) => (a.kind === heap || a.kind === load) && !a.dead && a.n.over)) this.why(m('You were too far from the heap, so it stayed put. Get in the golden ring first, then press {key}', { key: key() }), true); }
  /** Takes it, and goes on to the next stage if that was the end of this one. */
  /** The whole street came up at it: that hurts, and it stays what it was doing. */
  jar(share: number): void {
    if (this.spent || this.phase < 1 || this.state === 'enter' || this.state === 'shift') return;
    if (!this.led) this.run.party!.level('rj', share);
    const v = Math.min(share * this.maxHp / 3, this.hp - this.maxHp * (1 - this.phase / 3) - 2);
    this.scatter(40); this.at('hitTile', -4); this.at('roar', 6, 0.5);
    if (v < 1) return;
    this.actor.flash = 1; this.run.host.entities.onPlayerHit?.({ x: this.pos.x, y: this.pos.y - this.face * 2.5, z: this.pos.z }, Math.round(v), true, false);
    this.hp -= v;
  }
  private hurt(v: number): void {
    if (!this.led) { this.hp = Math.max(1, this.hp - v); this.run.party!.level('rh', Math.round(v * 10) / 10); return; }
    this.hp = Math.max(0, this.hp - v);
    if (this.hp <= 0) this.fall(); else if (this.phase < 3 && this.hp <= this.maxHp * (1 - this.phase / 3)) this.shift();
  }

  /** Bring it on; `brief` when you have met before. */
  /** `stage`: how many you have been through already (0 to 2) */
  begin(brief: boolean, stage = 0): void { this.done = stage; this.hp = this.maxHp * (1 - stage / 3); this.brief = brief; this.enter('enter'); }
  private done = 0;
  /** Seconds the entrance takes. */
  get entrance(): number { return this.brief ? 1.7 : 4.2; }

  private enter(s: Move): void { this.state = s; this.t = 0; this.struck = false; this.news = true; }
  private pd(p = this.run.player.pos): number { return Math.hypot(p.x - this.pos.x, p.z - this.pos.z); }
  private at(name: RiftSfx, pitch = 0, vol = 1, in_ = 0): void { this.run.sfx(name, { x: this.pos.x, y: this.pos.y, z: this.pos.z, pitch, vol, in: in_ }); }
  private drop(): void { if (this.sign) { this.sign.on = false; this.sign = null; } }

  // --- being hit ---------------------------------------------------------------------------

  /** The way its belly looks, as its body lies in this very moment (rolled over, reared up). */
  private belly(o: THREE.Vector3): THREE.Vector3 { return o.set(0, -1, 0).applyQuaternion(this.actor.joints.body.getWorldQuaternion(Q1)); }
  /** Does a blow from there meet the belly? Where it comes from counts, not which way the weight of whoever strikes it goes. */
  soft(x: number, y: number, z: number): boolean { return bellySide(this.belly(V), this.pos, x, y, z); }
  private guard(a: Actor, dmg: number, h: Hit): number {
    if (this.spent) return 0;
    if (this.state === 'enter' || this.state === 'shift') return 0;
    const p = this.run.player, cracked = this.state === 'pinned', arrow = h.from === 'arrow', q = h.at ?? (h.from === 'world' ? { x: h.x, y: ground(p.up) + p.up, z: h.z } : { x: p.pos.x, y: p.pos.y + 0.9, z: p.pos.z });
    if (!cracked && (this.state === 'beach' || !this.soft(q.x, q.y, q.z))) {
      // off the roof: a dull clank, grey sparks and chips of slate, right where you struck
      this.glances++; this.at('block', -6);
      const d = p.aimDir(), X = h.from === 'swing' ? p.pos.x + d.x * 2 : q.x, Y = h.from === 'swing' ? p.pos.y + p.eyeHeight() + d.y * 2 : q.y, Z = h.from === 'swing' ? p.pos.z + d.z * 2 : q.z;
      for (let i = 0, n = particles.amount(12); i < n; i++) { const chip = i % 2 === 0; particles.add({ kind: P.PIXEL, x: X, y: Y, z: Z, vx: (Math.random() - 0.5) * 7, vy: (Math.random() - 0.3) * 5, vz: (Math.random() - 0.5) * 7, life: chip ? 0.5 : 0.25, size: chip ? 0.1 : 0.09, grow: 0.01, ...(chip ? { r: 0.09, g: 0.12, b: 0.18, grav: 14 * p.up } : { r: 0.55, g: 0.57, b: 0.6 }), outT: 0.2 }); }
      if (this.glances > 1 && this.state !== 'beach') this.why(m('Blades can\'t get through its back. Hit the glowing belly'), false);
      return 0;
    }
    const v = (arrow && this.state !== 'open' ? 0.6 : cracked ? 1.35 : 1) * dmg;
    this.log.hits++; this.got++;
    this.hurt(v);
    return Math.min(v, a.hp - 1);
  }

  /** The next stage: it cries out, the light changes, you get a breath. */
  private shift(): void {
    this.phase++;
    this.clear();
    this.enter('shift');
    const two = this.phase === 2;
    this.run.stage({ title: two ? m('It rips up the street') : m('It rings its bell'), sub: two ? m('Anything loose on the ground falls with you') : m('It\'s going all out now. Listen for the bell'), at: this.pos, face: this.yaw, far: 13, high: 2.5, look: 0, secs: 2.4, act: () => { this.scatter(40); this.tear(this.phase); } });
    this.cycles = 0; this.n = 0; this.dizzy = 0;
  }
  private fall(): void {
    this.spent = true;
    this.clear();
    this.enter('spent');
    this.a.x = this.pos.y;
    if (!reducedMotion()) this.run.combat.stop = 0.5; // the last blow takes its time
    this.run.shake(0.6, 0.3);
    this.at('fall'); this.scatter(60);
  }
  private clear(): void { this.drop(); for (const s of this.rings) if (s) s.on = false; this.rings.length = 0; if (this.spot) this.spot.on = false; this.spot = null; for (const f of this.falls) f.s.on = false; this.falls.length = 0; for (const s of this.safe) s.on = false; this.safe.length = 0; this.beat = 0; this.signs.tide.on = false; for (const id in HINT) this.run.blows.off(id); }

  private scatter(n: number): void {
    for (let i = 0, c = particles.amount(n); i < c; i++) {
      const u = Math.random() * 6.28, r = Math.random() * 6, v = 2 + Math.random() * 6;
      particles.add({ kind: P.PIXEL, x: this.pos.x + Math.cos(u) * r, y: this.pos.y + this.face, z: this.pos.z + Math.sin(u) * r, vx: Math.cos(u) * v, vy: (2 + Math.random() * 6) * this.face, vz: Math.sin(u) * v,
        life: 0.8 + Math.random() * 0.8, size: 0.32, grow: 0.16, r: 0.07, g: 0.1, b: 0.16, grav: 14 * this.face, drag: 0.5, lit: LIT.WORLD, outT: 0.2 });
    }
  }

  // --- what it does next ----------------------------------------------------------------------

  private next(): void {
    if (!this.led) return;
    this.choose();
    const p = this.prey, same = p.up === this.face, last = this.phase === 3;
    if (this.shed_) {
      this.shed_ = false; const n = this.run.actors.list.some((a) => a.kind === heap && this.usable(a));
      if (n && !this.learnt && this.offers < OFFER.most) { // (across the heaps from you, low enough to be seen without looking straight up)
        const l = Math.hypot(this.hall.x - p.pos.x, this.hall.z - p.pos.z), ux = l > 1 ? (this.hall.x - p.pos.x) / l : -Math.sin(p.yaw), uz = l > 1 ? (this.hall.z - p.pos.z) / l : -Math.cos(p.yaw);
        this.a.x = p.pos.x + ux * 11; this.a.z = p.pos.z + uz * 11; this.enter('offer'); return; }
    }
    if (this.n >= this.limit) {
      this.n = 0; this.cycles++; this.limit = last ? 2 : 3;
      const all = this.phase === 1 ? ['tide'] : this.phase === 2 ? ['hammer', 'hammer', 'tide'] : ['bell', 'hammer', 'tide'], pick = all[(this.cycles - 1) % all.length];
      this.last = pick;
      if (pick === 'tide') this.tideUp(); else if (pick === 'hammer') this.hammer(); else this.ring();
      return;
    }
    if (this.phase >= 2 && this.last !== 'roll' && (this.n === 1 || (!same && this.n > 0 && Math.random() < 0.5))) { this.last = 'roll'; this.enter('roll'); this.at('warnRoll'); return; }
    this.n++;
    let pick = 'shower';
    if (same) { const all = ['sweep', 'shower', 'tail'].filter((x) => x !== this.last); pick = this.n === 1 && this.cycles === 0 ? 'shower' : all[Math.floor(Math.random() * all.length)]; }
    this.last = pick;
    if (pick === 'sweep') this.sweepUp(); else if (pick === 'tail') this.tailUp(); else this.shower();
  }
  /** Say that it comes, count it, and tell whoever keeps being caught what helps. */
  private warn(id: string, secs: number, trick = false, lasts = 0): void { if (id !== 'hammer' || !this.hits) this.log.blows[id] = (this.log.blows[id] ?? 0) + 1; this.run.blows.warn(id, { from: this.pos, secs, trick, lasts, hint: HINT[id](this.street === this.run.player.up), part: id === 'hammer' }); if (this.run.blows.show(id)) { this.help = id; this.told = false; } }
  // --- the answer, once, for whoever died of the same blow twice: the city turns over by itself -----------
  private help = ''; private told = false;
  private lesson(): void {
    const run = this.run, p = run.player, s = this.state, id = this.help;
    const live = id === 'tide' ? s === 'tideUp' || s === 'tide' : id === 'hammer' ? s === 'hammer' : id === 'bell' ? s === 'bell' : id === 'shower' ? s === 'shower' : false;
    if (!live) { this.help = ''; return; }
    let now = false;
    if (id === 'tide') { const w = this.signs.tide; now = s === 'tide' && p.up === this.street && (p.pos.x - w.x) * this.d.x + (p.pos.z - w.z) * this.d.z < 5.5; }
    else if (id === 'hammer') now = p.up === this.street && this.stroke - this.t < 0.45;
    else if (id === 'bell') now = this.t - this.stroke > BEAT * COUNT - 0.16;
    else now = this.t > WARN.shower * 0.8;
    if (!now || p.dead) return;
    run.flip.refill();
    if (!run.flip.turn()) return;
    run.sfx('flip');
    if (!this.told) run.ui.say(m('That one was done for you. Next time, press {key} yourself', { key: key() }), 2.8);
    if (id !== 'hammer') this.help = ''; else this.told = true;
  }
  private land(id: string, dmg: number, x: number, z: number, push: number): boolean { const hit = this.pack.strike(dmg, x, z, push, id); if (hit) this.log.caught[id] = (this.log.caught[id] ?? 0) + 1; return hit; }

  private tailUp(): void { const p = this.prey; this.enter('tailUp'); this.pack.ground(V, p); this.sign = this.signs.get(SIGN.DISC, V.x, V.y, V.z, p.up, TAIL); this.warn('tail', WARN.tail); this.at('warnWind', 0, 1, WARN.tail - WARN_SECS.warnWind); }

  /** A wave of its own tiles over the whole of your street, and it rides in behind. */
  private tideUp(): void {
    const p = this.prey, h = this.hall;
    this.enter('tideUp'); this.street = p.up; this.hits = 0;
    const l = Math.hypot(this.pos.x - p.pos.x, this.pos.z - p.pos.z) || 1;
    this.d.x = (p.pos.x - this.pos.x) / l; this.d.z = (p.pos.z - this.pos.z) / l;
    // (where it will lie: near where you are now, not over the hole)
    let x = p.pos.x - h.x, z = p.pos.z - h.z; const r = Math.hypot(x, z) || 1, q = Math.min(11, Math.max(this.phase > 1 ? 8.5 : 0, r)) / r; x *= q; z *= q;
    this.a.x = h.x + x; this.a.z = h.z + z;
    this.sign = this.signs.get(SIGN.DISC, h.x, ground(p.up), h.z, p.up, h.r + 0.6);
    if (this.sign) this.sign.a = 2.9;
    this.warn('tide', TIDE.warn, true, TIDE.go + 0.2); this.at('warnTiles', -5, 1, 0.1); this.at('warnSweep', -7, 1, TIDE.warn - WARN_SECS.warnSweep);
  }
  /** The bell on its tail comes down on one city, then on the other, and so on. */
  private hammer(): void {
    const p = this.prey;
    this.enter('hammer'); this.street = p.up; this.hits = 0; this.clean = true; this.stroke = HAMMER.warn;
    this.mark(HAMMER.warn);
  }
  private mark(secs: number): void {
    this.drop(); const h = this.hall;
    this.sign = this.signs.get(SIGN.DISC, h.x, ground(this.street), h.z, this.street, h.r + 0.6);
    if (this.sign) this.sign.a = 2.9;
    this.warn('hammer', secs, true); this.at('warnWind', -4, 1, Math.max(0, secs - WARN_SECS.warnWind));
  }

  private sweepUp(): void {
    this.enter('sweepUp');
    this.sign = this.signs.get(SIGN.STRIP, 0, 0, 0, this.face, WIDE, 18);
    const p = this.prey.pos, l = this.pd(p) || 1;
    this.d.x = (p.x - this.pos.x) / l; this.d.z = (p.z - this.pos.z) / l;
    if (l < 1.5) { this.d.x = -Math.sin(this.yaw); this.d.z = -Math.cos(this.yaw); }
    this.warn('sweep', WARN.sweep);
    this.aim(); this.at('warnSweep', 0, 1, WARN.sweep - WARN_SECS.warnSweep);
  }
  /** Lay the way through the place where the player is. */
  private aim(): void {
    const p = this.prey.pos, h = this.hall, s = this.sign;
    // from the player to the point of this line nearest the middle of the court
    const k = (h.x - p.x) * this.d.x + (h.z - p.z) * this.d.z, x = p.x + this.d.x * k, z = p.z + this.d.z * k, off = Math.hypot(x - h.x, z - h.z);
    this.a.x = x; this.a.z = z;
    if (s) { s.x = x; s.z = z; s.y = ground(this.face); s.rz = Math.sqrt(Math.max(9, h.r * h.r - off * off)) + 0.5; s.yaw = Math.atan2(this.d.x, this.d.z); }
  }

  private shower(): void {
    const p = this.prey, n = this.phase === 1 ? 5 : 7, up = p.up;
    this.enter('shower'); this.warn('shower', WARN.shower); this.at('warnTiles', 0, 1, WARN.shower - WARN_SECS.warnTiles);
    this.pack.ground(V, p);
    for (let i = 0; i < n; i++) {
      // one where you are, the others about you, never quite closing the ring
      const u = this.t + i * 2.4 + Math.random() * 0.6, r = i ? 3.6 + (i % 3) * 1.7 : 0;
      const s = this.signs.get(SIGN.FALL, V.x + Math.cos(u) * r, i ? ground(up) : V.y, V.z + Math.sin(u) * r, up, 1.9);
      if (s) this.falls.push({ s, at: WARN.shower + (i % 2 ? 0.4 : 0), up, let: false });
    }
  }

  /** Up on its tail before you, belly bared. */
  private rear(secs: number): void {
    const p = this.prey.pos, h = this.hall, l = Math.hypot(h.x - p.x, h.z - p.z) || 1;
    this.open = secs; this.torn = false; this.enter('rear'); this.log.opens++; this.got = 0; this.dizzy = 0;
    this.a.x = p.x + (h.x - p.x) / l * 5.9; this.a.z = p.z + (h.z - p.z) / l * 5.9;
    if (this.phase > 1 && l < 9.5) { const k = l < 0.5 ? 0 : 1, ux = k ? (p.x - h.x) / l : 1, uz = k ? (p.z - h.z) / l : 0, r = Math.max(9.4, l + 5.4); this.a.x = h.x + ux * r; this.a.z = h.z + uz * r; } // (not over the hole)
    else if (l < 2) { this.a.x = p.x - Math.sin(this.yaw) * 5.9; this.a.z = p.z - Math.cos(this.yaw) * 5.9; }
  }

  private ring(): void {
    this.enter('bell'); this.beat = 0; this.log.bells++;
    this.stroke = this.run.bell(this.pos) - BEAT * COUNT; // (the music says when)
    this.warn('bell', this.stroke + BEAT * COUNT, true);
  }

  // --- each frame ---------------------------------------------------------------------------------

  /** Glide to a place. */
  private go(x: number, y: number, z: number, rate: number, dt: number): void { const k = share(rate, dt); this.pos.x += (x - this.pos.x) * k; this.pos.y += (y - this.pos.y) * k; this.pos.z += (z - this.pos.z) * k; }
  private turn(yaw: number, rate: number, dt: number): void { this.yaw += turnTo(this.yaw, yaw) * share(rate, dt); }
  private toward(x: number, z: number): number { return Math.atan2(this.pos.x - x, this.pos.z - z); }

  update(dt: number): void {
    if (dt <= 0) return;
    const run = this.run, p = run.player, q = this.prey, h = this.hall, c = this.pos, y0 = ground(this.face), f = this.face, was = { x: c.x, z: c.z };
    this.t += dt;
    if (this.phase > 0 && !this.spent) this.log.stage[this.phase - 1] += dt;
    if (p.onGround) this.flown = false; else if (run.flip.since < 0.1) this.flown = true;
    this.saidT -= dt; if (p.up !== this.side) { this.side = p.up; if (run.flip.since < 0.2 && !p.dead) this.turned(); }
    if (this.turnT > 0 && (this.turnT -= dt) <= 0) this.stayed();
    this.show(dt);
    this.wild -= dt;
    this.flinch = Math.max(0, this.flinch - dt * 2.5);
    if (this.help) this.lesson();
    let pitch = 0, bank = 0, bristle = 0, beatRate = 2.2, heat = 0;
    switch (this.state) {
      case 'enter': {
        const T = this.entrance, k = clamp01(this.t / T);
        // out of the haze behind the hall, over your head, and round
        c.x = h.x + Math.sin(k * 3.14) * 3; c.y = MID + 1.5 * Math.sin(k * 6.28); c.z = h.z - (this.brief ? 26 : 44) + (this.brief ? 35 : 53) * smooth(k);
        this.turn(Math.PI, 6, dt);
        if (this.t >= T) { this.phase = 1 + this.done; for (let i = 2; i <= this.phase; i++) this.tear(i); this.ang = Math.PI / 2; this.wait = 0.9; this.enter('swim'); }
        break;
      }
      case 'swim': {
        this.ang += dt * (this.phase === 3 ? 0.62 : 0.5);
        const x = h.x + Math.cos(this.ang) * 8.5, z = h.z + Math.sin(this.ang) * 8.5;
        this.go(x, MID - f * 1.6 + Math.sin(run.t * 0.8) * 0.9, z, 2.2, dt);
        this.turn(this.toward(x - Math.sin(this.ang) * 6, z + Math.cos(this.ang) * 6), 2.6, dt);
        bank = 0.24 + Math.sin(this.flinch * 9) * this.flinch * 0.5;
        if ((this.wait -= dt) <= 0 && (run.party ? run.party.standing().length > 0 : !p.dead && run.flip.since > 0.4)) this.next();
        break;
      }
      case 'sweepUp': {
        const s = this.sign, k = clamp01(this.t / WARN.sweep);
        if (this.t < 0.4) { if (this.led) this.aim(); } else if (this.t - dt < 0.4) this.fixed = true;
        if (s) s.k = k;
        this.go(this.a.x - this.d.x * (h.r + 5), y0 + f * 5.5, this.a.z - this.d.z * (h.r + 5), 3.4, dt);
        this.turn(Math.atan2(-this.d.x, -this.d.z), 6, dt);
        pitch = 0.25 * k; bristle = k * 0.4; beatRate = 5; heat = k * 0.5;
        if (this.t >= WARN.sweep) { this.enter('sweep'); this.d.x *= 1; this.at('dive'); this.at('sweep', -6); }
        break;
      }
      case 'sweep': {
        const T = this.phase === 3 ? 1.25 : 1.4, k = clamp01(this.t / T), L = h.r + 5, e = k * k * (1.6 - 0.6 * k), s = -L + 2 * L * e;
        c.x = this.a.x + this.d.x * s; c.z = this.a.z + this.d.z * s;
        c.y = y0 + f * (1.9 + 3.8 * Math.abs(e * 2 - 1) ** 3);
        this.turn(Math.atan2(-this.d.x, -this.d.z), 12, dt);
        pitch = 0.25 * (e * 2 - 1); beatRate = 0;
        if (this.sign) { this.sign.k = 1; this.sign.a = 1 - smooth(k * 1.6 - 0.6); }
        if (particles.room(0.6)) dust(c.x, y0, c.z, f, 3, 6);
        const dx = p.pos.x - c.x, dz = p.pos.z - c.z, feet = p.up > 0 ? p.pos.y : p.pos.y + 1.8;
        if (!this.struck && p.up === f && Math.abs(dx * this.d.x + dz * this.d.z) < 3 && Math.abs(dx * this.d.z - dz * this.d.x) < WIDE && (feet - y0) * f < 2.9) {
          this.struck = true;
          if (this.land('sweep', 4, p.pos.x - this.d.x * 2 - (dx * this.d.z - dz * this.d.x > 0 ? this.d.z : -this.d.z), p.pos.z - this.d.z * 2 + (dx * this.d.z - dz * this.d.x > 0 ? this.d.x : -this.d.x), 11)) run.shake(0.35, 0.3);
        }
        if (Math.abs(e - 0.5) < 0.06) run.shake(0.25, 0.16);
        if (k >= 1) { this.drop(); this.resume(this.phase === 3 ? 0.1 : 0.7); }
        break;
      }
      case 'shower': {
        bristle = clamp01(this.t / 0.5); beatRate = 1; heat = bristle * 0.3;
        this.ang += dt * 0.2;
        this.go(h.x + Math.cos(this.ang) * 6, MID - f * 0.5, h.z + Math.sin(this.ang) * 6, 1.6, dt);
        this.turn(this.toward(q.pos.x, q.pos.z), 1.6, dt);
        bank = Math.sin(this.t * 38) * 0.03 * bristle;
        if (this.t > 1.75) {
          this.shed_ = true;
          if (!this.led) break;
          // (in the first stage, and until you know what they are for, its belly comes round to the street its tiles lie in)
          if (q.up !== f && !q.dead && (this.phase === 1 || !this.learnt)) { this.enter('roll'); this.at('warnRoll'); } else this.resume(this.phase === 3 ? 0.2 : 0.7);
        }
        break;
      }
      case 'offer': { // it hangs there, belly over the heaps, and does nothing: a good moment to find out what they are for
        this.go(this.a.x, MID - f * (1.6 + 0.5 * Math.sin(this.t * 1.6)), this.a.z, 1.8, dt); pitch = 0.32; // (its belly a little toward you)
        this.turn(this.toward(q.pos.x, q.pos.z), 1.4, dt);
        beatRate = 1.1; bank = Math.sin(this.flinch * 9) * this.flinch * 0.5; let left = 0;
        for (const a of run.actors.list) if (a.kind === heap && !a.dead) { a.n.lies = Math.min(a.n.lies ?? 0, 3); if (a.up === f) left++; }
        if (this.led && (this.t > OFFER.secs || (!left && this.t > 2))) { if (this.t > OFFER.secs) this.fails++; this.offers++; this.resume(0.6); }
        break;
      }
      case 'tailUp': {
        const s = this.sign, k = clamp01(this.t / WARN.tail);
        if (this.led && this.t >= 0.25 && this.t - dt < 0.25) this.fixed = true;
        if (s && this.led && this.t < 0.25) { this.pack.ground(V, q); if (s.up === q.up) { s.x = V.x; s.y = V.y; s.z = V.z; } }
        if (s) s.k = k;
        const x = s?.x ?? q.pos.x, z = s?.z ?? q.pos.z, l = Math.hypot(h.x - x, h.z - z), ux = l > 2 ? (h.x - x) / l : Math.sin(this.yaw), uz = l > 2 ? (h.z - z) / l : Math.cos(this.yaw);
        this.d.x = ux; this.d.z = uz;
        this.go(x + ux * 11, y0 + f * 5, z + uz * 11, 4.5, dt);
        this.turn(Math.atan2(-ux, -uz), 6, dt); // its back to you, the tail over your head
        pitch = -0.3 * k; heat = k * 0.4;
        if (this.t >= WARN.tail) {
          this.enter('tail');
          this.drop();
          // (the ring that runs out from it is for whoever got away from the bell)
          if (this.pack.caught(x, y0, z, f, TAIL + 0.1, 1.6)) this.land('tail', 3, c.x, c.z, 8); else this.pack.wave(x, y0, z, f, 8.5, 2);
          run.sfx('impact', { x, y: y0, z }); run.shake(0.4, 0.26); run.level.manner.quake(x, y0, z, f, 3.9); dust(x, y0, z, f, 26, 7);
        }
        break;
      }
      case 'tail': pitch = 0.12; if (this.t > 0.9) this.resume(0.6); break;
      case 'rear': case 'open': {
        const up = this.state === 'open' ? 1 : smoother(this.t / 0.65);
        this.go(this.a.x, y0 + f * (2.6 + 3 * up), this.a.z, 6, dt);
        this.turn(this.toward(q.pos.x, q.pos.z), this.state === 'rear' ? 7 : 1.2, dt);
        pitch = 1.32 * up; beatRate = this.state === 'rear' ? 4 : 0.9;
        heat = this.state === 'open' ? 0.35 + 0.35 * Math.sin(this.t * 9) : 0;
        if (this.state === 'rear') { if (this.t > 0.65) { this.enter('open'); run.shake(0.3, 0.14); this.at('slam', 2, 0.6); run.level.manner.quake(c.x, y0, c.z, f, 2.8); dust(c.x, y0, c.z, f, 20, 5); } } else if (this.t > this.open) { if (this.got >= 4) this.hearts(2); this.enter('shrug'); }
        break;
      }
      case 'shrug': {
        const k = clamp01(this.t / 0.55);
        pitch = 1.32 * (1 - smooth(k)); beatRate = 9;
        this.go(this.a.x, MID - f, this.a.z, 2.5, dt);
        if (!this.struck && this.t > 0.3) { this.struck = true; if (p.up === f && this.pd() < 7 && !p.dead) p.applyKnockback(p.pos.x - c.x, p.pos.z - c.z, 7); this.at('sweep', -5); this.run.level.manner.quake(c.x, y0, c.z, f, 5.0); dust(c.x, y0, c.z, f, 24, 9); }
        if (k >= 1) this.resume(1);
        break;
      }
      case 'roll': {
        // over it goes; the belly is another city's
        const T = 1, k = clamp01(this.t / T);
        if (!this.struck && k > 0.5) { this.struck = true; this.face = -f as 1 | -1; this.scatter(24); this.at('sweep', -8); }
        this.go(h.x + Math.cos(this.ang) * 5, MID, h.z + Math.sin(this.ang) * 5, 2, dt);
        beatRate = 0.5;
        if (k >= 1) this.resume(0.35);
        break;
      }
      case 'shift': {
        const k = clamp01(this.t / 1.7);
        this.go(h.x, MID - f * 0.5, h.z, 2.4, dt);
        this.turn(this.toward(q.pos.x, q.pos.z), 3, dt);
        pitch = 1 * Math.sin(k * 3.14) * (1 - k * 0.4); bristle = Math.sin(k * 3.14); heat = bristle; beatRate = 6;
        if (k >= 1 && !run.show.on && this.led) { this.ang = Math.atan2(c.z - h.z, c.x - h.x); this.last = this.phase === 2 ? 'hammer' : 'bell'; this.cycles = 1; if (this.phase === 2) this.hammer(); else this.ring(); }
        break;
      }
      case 'tideUp': {
        const k = clamp01(this.t / TIDE.warn), L = h.r + 2, w = this.signs.tide, u = this.street;
        this.face = u; if (this.sign) this.sign.k = k;
        this.go(h.x - this.d.x * (L + 3), ground(u) + u * 6, h.z - this.d.z * (L + 3), 4, dt);
        this.turn(Math.atan2(-this.d.x, -this.d.z), 6, dt);
        bristle = k; heat = k * 0.7; beatRate = 7; pitch = 0.4 * k;
        w.on = true; w.dx = this.d.x; w.dz = this.d.z; w.up = u; w.y = ground(u); w.k = smooth(k * 1.2 - 0.2); w.x = h.x - this.d.x * L; w.z = h.z - this.d.z * L;
        if (k > 0.4) run.shake(0.15, 0.05 + 0.1 * k);
        if (this.t >= TIDE.warn) { this.enter('tide'); this.stroke = 0; this.at('sweep', -8); this.at('dive', -3); }
        break;
      }
      case 'tide': {
        const k = clamp01(this.t / TIDE.go), L = h.r + 2, w = this.signs.tide, at = -L + 2 * L * k, u = this.street;
        w.x = h.x + this.d.x * at; w.z = h.z + this.d.z * at; w.k = 1 - smooth(k * 8 - 7);
        run.shake(0.15, 0.14);
        if (particles.room(0.7)) for (const q of [-9, 0, 9]) dust(w.x - this.d.z * q, ground(u), w.z + this.d.x * q, u, 2, 5);
        // it comes in behind the wave and comes to rest where you were
        const e = smooth(k * 1.15), sx = h.x - this.d.x * (L + 3), sz = h.z - this.d.z * (L + 3);
        c.x = sx + (this.a.x - sx) * e; c.z = sz + (this.a.z - sz) * e; c.y = ground(u) + u * (6 - 4.3 * smooth(k * 1.3 - 0.3));
        this.turn(Math.atan2(-this.d.x, -this.d.z), 8, dt); bristle = 0.5; beatRate = 0;
        const ahead = (p.pos.x - w.x) * this.d.x + (p.pos.z - w.z) * this.d.z, feet = p.up > 0 ? p.pos.y : p.pos.y + 1.8;
        if (p.up === u && ahead < 1.6 && ahead > -3 && (feet - ground(u)) * u < 5.6 && this.hits < 2 && (this.stroke -= dt) <= 0) { this.stroke = 0.3; if (this.land('tide', this.hits ? 2 : 4, p.pos.x - this.d.x * 3, p.pos.z - this.d.z * 3, 13)) this.hits++; }
        if (this.sign) this.sign.a = 2.9 - 0.85 * smooth(k * 2 - 1);
        if (k >= 1) { w.on = false; this.drop(); this.enter('beach'); const s = this.sign = this.signs.get(SIGN.SAFE, this.a.x, ground(-u), this.a.z, -u as 1 | -1, 4.6); if (s) s.k = 0; this.at('beaten', -6); }
        break;
      }
      case 'beach': {
        // flat on its belly, roof up, out of breath: only what falls on it from the other city gets through
        const k = clamp01(this.t / TIDE.lie);
        c.y = y0 + f * (1.65 + 0.12 * Math.sin(this.t * 4)); beatRate = 1.2; bristle = 0.25; heat = 0.4 + 0.3 * Math.sin(this.t * 8);
        if (this.sign) this.sign.k = 1 - k;
        if (this.flown && p.up === f && Math.hypot(p.pos.x - c.x, p.pos.z - c.z) < 5.6 && Math.abs(p.pos.y + 0.9 - c.y) < 3.6 && !p.dead) this.crash();
        else if (k >= 1 && this.led) { this.drop(); this.choose(); if (this.prey.up === f) this.rear(OPEN); else this.resume(0.5); }
        break;
      }
      case 'pinned': {
        const k = clamp01(this.t / 0.35);
        c.y = y0 + f * (1.65 - 0.35 * Math.sin(k * 3.14)); beatRate = 0.6; bristle = 1 - smooth(this.t / this.open); heat = 0.35 + 0.35 * Math.sin(this.t * 9); bank = Math.sin(this.t * 13) * 0.05;
        this.carry();
        if (this.t > this.open) { if (this.got >= 4) this.hearts(2); this.a.x = c.x; this.a.z = c.z; this.enter('shrug'); }
        break;
      }
      case 'hammer': {
        const left = this.stroke - this.t, u = this.street, wait = this.hits ? (this.phase === 3 ? HAMMER.quick : HAMMER.beat) : HAMMER.warn, k = clamp01(1 - left / wait);
        if (this.sign) this.sign.k = k;
        this.go(h.x + Math.cos(this.ang) * 4, MID + u * (k * k * 3 - 1), h.z + Math.sin(this.ang) * 4, 5, dt);
        this.turn(this.toward(q.pos.x, q.pos.z) + Math.PI, 3, dt);
        // (the tail goes to the street that is struck: pitched that way, whichever way up it is)
        pitch = (-0.25 - 0.75 * k * k) * u * f; heat = k * 0.7; bristle = k * 0.4; beatRate = 3;
        if (left <= 0) {
          this.hits++;
          run.shake(0.5, 0.34); run.sfx('slam', { x: h.x, y: ground(u), z: h.z, pitch: -4 }); run.sfx('impact', { x: h.x, y: ground(u), z: h.z, pitch: -3 });
          for (let i = 0; i < 6; i++) { this.run.level.manner.quake(h.x + Math.cos(i) * 9, ground(u), h.z + Math.sin(i) * 9, u, 3.3); dust(h.x + Math.cos(i) * 9, ground(u), h.z + Math.sin(i) * 9, u, 10, 6); }
          this.pack.wave(h.x, ground(u), h.z, u, h.r, 0);
          const feet = p.up > 0 ? p.pos.y : p.pos.y + 1.8;
          if (p.up === u && (feet - ground(u)) * u < 4 && Math.hypot(p.pos.x - h.x, p.pos.z - h.z) < h.r + 6 && this.land('hammer', 4, h.x, h.z, 6)) { this.clean = false; p.vel.y = 7; }
          if (this.hits >= (this.phase === 3 ? 5 : 4)) { this.drop(); if (!this.led) { if (this.clean) run.blows.got('hammer'); this.stroke = 1e9; break; } this.choose(); if (this.clean) { run.blows.got('hammer'); this.log.tricks++; this.at('roar', 5, 0.7); this.face = this.prey.up; this.rear(LONG); } else { this.face = this.prey.up; this.rear(OPEN); } break; }
          this.street = -u as 1 | -1; const w = this.phase === 3 ? HAMMER.quick : HAMMER.beat; this.stroke += w; this.mark(w);
        }
        break;
      }
      case 'bell': this.toll(dt); pitch = -0.2 * Math.min(1, this.t); bristle = 0.3; beatRate = 0.6; heat = 0.5; break;
      case 'spent': {
        // down it comes on the side it is on, and lies there breathing
        const k = clamp01(this.t / 1.1), y = y0 + f * 1.55;
        c.y = this.a.x + (y - this.a.x) * k * k;
        c.x = damp(c.x, h.x, 1.6, dt); c.z = damp(c.z, h.z, 1.6, dt);
        pitch = 0.35 * (1 - k); beatRate = 0;
        if (k >= 1 && !this.struck) { this.struck = true; run.shake(0.9, 0.4); this.run.sfx('slam', { x: c.x, y: y0, z: c.z, pitch: -8 }); this.scatter(50); for (let i = 0; i < 3; i++) { this.run.level.manner.quake(c.x + (i - 1) * 5, y0, c.z, f, 5.0); dust(c.x + (i - 1) * 5, y0, c.z, f, 20, 9); } }
        break;
      }
      case 'gone': break;
    }
    this.shed(dt);
    // the banking follows how it turns; the roll goes round once per change
    this.pitch = damp(this.pitch, pitch * f, this.state === 'rear' || this.state === 'shrug' ? 14 : 6, dt);
    this.bank = damp(this.bank, bank, 4, dt);
    const want = this.face > 0 ? 0 : Math.PI;
    if (this.state === 'roll') { const k = smoother(this.t); this.roll = (this.struck ? want - Math.PI : want) + Math.PI * k; } else this.roll = damp(this.roll, want, 11, dt);
    this.flap += dt * beatRate; this.bristle = damp(this.bristle, bristle, 9, dt);
    this.actor.n.open = ['rear', 'open', 'beach', 'pinned'].includes(this.state) ? 1 : 0; // (its glow is no warning now)
    this.actor.heat = Math.max(this.actor.heat, heat);
    this.shades(Math.hypot(c.x - was.x, c.z - was.z));
    this.speak(dt);
  }
  /** You came down on its roof. */
  private crash(): void {
    const run = this.run, p = run.player, c = this.pos;
    this.drop(); this.log.tricks++; this.log.opens++; this.got = 0; this.open = LONG;
    this.enter('pinned');
    p.vel.y = 8; p.softFall(); run.flip.refill(); this.flown = false;
    run.shake(0.6, 0.4); run.punch(0.04, 8); if (!reducedMotion()) run.combat.stop = 0.14;
    this.at('slam', -5); this.at('impact', -2); this.at('roar', 4, 0.6); this.scatter(46);
    for (let i = 0; i < 4; i++) { this.run.level.manner.quake(c.x + (i - 1.5) * 3, ground(this.face), c.z, this.face, 3.9); dust(c.x + (i - 1.5) * 3, ground(this.face), c.z, this.face, 14, 7); }
    if (this.led) this.hurt(38); else run.party!.level('rc');
  }
  /** Somebody else came down on it. */
  private crashed(): void {
    if (this.state !== 'beach' && this.state !== 'pinned') return;
    this.drop(); this.got = 0; this.open = LONG; this.enter('pinned');
    this.run.shake(0.4, 0.25); this.at('slam', -5); this.at('roar', 4, 0.6); this.scatter(30);
  }
  /** While it lies pinned you stand on its roof. */
  private carry(): void {
    const p = this.run.player, c = this.pos, f = this.face;
    if (p.up !== f || p.dead) return;
    const dx = p.pos.x - c.x, dz = p.pos.z - c.z, sx = Math.sin(this.yaw), cz = Math.cos(this.yaw), along = Math.abs(dx * sx + dz * cz), side = Math.abs(dx * cz - dz * sx);
    if (along > 6.4 || side > 4.6) return;
    const top = c.y + f * 1.75, feet = f > 0 ? p.pos.y : p.pos.y + 1.8, under = (top - feet) * f;
    if (under < 0 || under > 2.4 || p.vel.y > 0.5) return;
    p.pos.y = f > 0 ? top : top - 1.8; p.vel.y = 0; p.onGround = true; p.softFall(); this.run.flip.refill();
    this.run.combat.down(); // (a blow on the way down lands here: this ground is not the world's)
  }
  private resume(wait: number): void {
    if (!this.led) return;
    this.ang = Math.atan2(this.pos.z - this.hall.z, this.pos.x - this.hall.x);
    this.wait = wait * (this.phase === 3 ? 0.75 : 1);
    this.enter('swim');
  }

  /** Tiles that were marked come down one after the other. */
  private shed(dt: number): void {
    const FLY = 0.55;
    for (let i = this.falls.length - 1; i >= 0; i--) {
      const q = this.falls[i], s = q.s;
      q.at -= dt;
      s.k = clamp01(1 - q.at / WARN.shower);
      if (!q.let && q.at < FLY) { q.let = true; for (let n = 0; n < 4; n++) { const u = n * 1.6; this.signs.drop(s.x + Math.cos(u) * 0.8, this.pos.y + this.face, s.z + Math.sin(u) * 0.8, s.y + 0.1 * q.up, q.at + n * 0.03, q.up); } }
      if (q.at > 0) continue;
      s.on = false; this.falls.splice(i, 1);
      // (what breaks stays lying there, for whoever knows what to do with it)
      if (this.led && (i % 2 === 0 || this.phase === 1)) { let n = 0; for (const a of this.run.actors.list) if (a.kind === heap && !a.dead) n++; if (n < 5) this.run.actors.add(heap, s.x, s.y, s.z, q.up, Math.random() * 6); }
      if (this.pack.caught(s.x, s.y, s.z, q.up, 2.05, 1.5)) this.land('shower', 2, s.x, s.z, 5);
      this.run.sfx('beaten', { x: s.x, y: s.y, z: s.z, vol: 0.7 });
      dust(s.x, s.y, s.z, q.up, 7, 3);
      for (let n = 0, m = particles.amount(8); n < m; n++) { const u = Math.random() * 6.28, v = 1.5 + Math.random() * 3; particles.add({ kind: P.PIXEL, x: s.x, y: s.y + 0.3 * q.up, z: s.z, vx: Math.cos(u) * v, vy: (2 + Math.random() * 3) * q.up, vz: Math.sin(u) * v, life: 0.6, size: 0.22, grow: 0.08, r: 0.09, g: 0.13, b: 0.2, grav: 15 * q.up, drag: 0.6, outT: 0.2 }); }
    }
  }

  /** The bell: one beat of nothing, the stroke, eight beats, and the world turns over. */
  private toll(dt: number): void {
    const run = this.run, p = run.player, h = this.hall, t = this.t - this.stroke;
    this.go(h.x, MID, h.z, 2.6, dt);
    this.turn(this.toward(this.prey.pos.x, this.prey.pos.z), 1.2, dt);
    const b = t < 0 ? 0 : Math.floor(t / BEAT) + 1;
    if (b !== this.beat) {
      this.beat = b;
      if (b === 1) {
        run.shake(0.5, 0.18);
        for (const q of h.posts) { const s = this.signs.get(SIGN.SAFE, q.x, ground(p.up), q.z, p.up, REACH); if (s) this.safe.push(s); }
        for (let i = 0, n = particles.amount(30); i < n; i++) { const u = i / n * 6.28; particles.add({ kind: P.PIXEL, x: this.pos.x, y: this.pos.y, z: this.pos.z, vx: Math.cos(u) * 14, vy: 0, vz: Math.sin(u) * 14, life: 0.9, size: 0.2, grow: 0.06, r: 0.92, g: 0.56, b: 0.2, a: 0.8, lit: LIT.SELF, drag: 1, outT: 0.6 }); }
      }
    }
    for (const s of this.safe) { s.k = clamp01(1 - t / (BEAT * COUNT)); s.up = p.up; s.y = ground(p.up); }
    if (t >= BEAT * COUNT) this.heave();
  }

  /** Is the player holding on: on the ground, within reach of a post? */
  private holding(): boolean {
    const p = this.run.player, feet = p.up > 0 ? p.pos.y : p.pos.y + 1.8;
    return Math.abs(feet - ground(p.up)) < 1.7 && this.hall.posts.some((q) => Math.hypot(q.x - p.pos.x, q.z - p.pos.z) < REACH);
  }
  private heave(): void {
    const run = this.run, p = run.player, held = this.holding(), h = this.hall;
    for (const s of this.safe) s.on = false;
    this.safe.length = 0; this.beat = 0;
    run.shake(0.8, held ? 0.24 : 0.36); run.sfx('turnOver'); run.sfx('impact');
    // everything that lies loose goes over to the other side
    for (let i = 0, n = particles.amount(90); i < n; i++) {
      const u = Math.random() * 6.28, r = Math.sqrt(Math.random()) * h.r;
      particles.add({ kind: i % 3 ? P.PIXEL : P.PUFF, x: h.x + Math.cos(u) * r, y: ground(p.up) + 0.3 * p.up, z: h.z + Math.sin(u) * r, vx: 0, vy: 2 * p.up, vz: 0, life: 1.2, size: i % 3 ? 0.18 : 0.6, grow: 0.1, r: 0.4, g: 0.3, b: 0.26, a: 0.8, grav: -20 * p.up, outT: 0.3 });
    }
    const with_ = !p.dead && run.flip.since < 0.62 && !p.onGround;
    this.wild = 1.8;
    for (const a of run.actors.list) if ((a.kind === heap || a.kind === load) && !a.dead && !a.n.over && Math.hypot(a.pos.x - h.x, a.pos.z - h.z) < h.r + 2) this.pull.take(a);
    if (with_) {
      // you went with it, on your feet; the ray did not
      this.log.tricks++; this.at('roar', 5, 0.8);
      if (this.led) { this.face = p.up; this.rear(LONG); } else run.party!.level('rb', p.up);
    } else if (!held && !p.dead) {
      this.log.thrown++; if (this.led) this.face = p.up;
      const l = Math.hypot(h.x - p.pos.x, h.z - p.pos.z) || 1;
      run.flip.refill(); run.flip.turn();
      p.vel.x = (h.x - p.pos.x) / l * 3; p.vel.z = (h.z - p.pos.z) / l * 3;
      run.flip.since = 0.2; // (thrown, not turned: no grace)
      this.land('bell', 4, p.pos.x, p.pos.z, 0);
      this.resume(1.2);
    } else { this.log.held++; if (this.led) { if (p.dead) this.choose(); this.face = this.prey.dead ? p.up : p.dead ? this.prey.up : p.up; this.rear(OPEN); } }
    this.scatter(30);
    if (!this.led) { this.stroke = 1e9; const l = this.later; this.later = null; if (l) this.take(l, true); }
  }

  // --- told, and heard ----------------------------------------------------------------------------------

  /** Whom next? One of those who are up, seldom the same one twice. */
  private choose(): void {
    const q = this.run.party;
    if (!q) return;
    const all = q.standing().filter((s) => Math.hypot(s.p.pos.x - this.hall.x, s.p.pos.z - this.hall.z) < this.hall.r + 4), l = all.length > 1 && Math.random() < 0.75 ? all.filter((s) => s.id !== this.preyId) : all;
    const one = l[Math.floor(Math.random() * l.length)];
    if (one) { this.preyId = one.id; this.prey_ = one.p; }
  }
  private speak(dt: number): void {
    const q = this.run.party;
    if (!q || !this.led) { this.news = this.fixed = false; return; }
    if (!this.news && !this.fixed && (this.toldT -= dt) > 0) return;
    this.toldT = 0.4;
    q.level('ray', this.tell(), this.news ? 1 : 0);
    this.news = this.fixed = false;
  }
  tell(): RayTold {
    const g = this.sign, w = (v: number): number => Math.round(v * 100) / 100;
    return { s: this.state, t: w(this.t), ph: this.phase, f: this.face, hp: w(this.hp), max: this.maxHp, p: [w(this.pos.x), w(this.pos.y), w(this.pos.z)], ang: w(this.ang), a: [w(this.a.x), w(this.a.z)], d: [w(this.d.x), w(this.d.z)], st: this.street, sk: w(Math.min(1e6, this.stroke)), h: this.hits, o: this.open, dz: this.dizzy, tr: this.torn ? 1 : 0, q: this.preyId,
      ...(g ? { g: [g.kind, w(g.x), w(g.y), w(g.z), g.up, w(g.rx), w(g.rz), w(g.yaw)] } : {}), ...(this.falls.length ? { fl: this.falls.map((f) => [w(f.s.x), w(f.s.y), w(f.s.z), w(f.at)]) } : {}) };
  }
  /** What comes of itself after what. */
  private static readonly THEN: Partial<Record<Move, Move>> = { enter: 'swim', sweepUp: 'sweep', tailUp: 'tail', tideUp: 'tide', tide: 'beach', rear: 'open', open: 'shrug', pinned: 'shrug' };
  /** Whoever led is gone: from here on it is up to this game. What waited for their word goes on. */
  lead(): void {
    if (this.led) return;
    this.led = true; this.later = null; this.choose();
    if (this.spent || this.state === 'enter') return;
    if (this.stroke > 1e6 || this.state === 'shift') { this.face = this.prey.up; this.resume(0.8); this.drop(); }
  }
  /** What it does, from whoever leads. `fresh`: it has just begun to. */
  take(r: RayTold, fresh: boolean): void {
    if (this.led || this.state === 'gone') return;
    if (this.state === 'bell' && r.s !== 'bell' && this.stroke < 1e6) { if (fresh) this.later = r; this.hp = r.hp; return; } // (the bell rings by your own music: that first)
    this.maxHp = r.max; this.preyId = r.q; this.prey_ = this.run.party!.prey(r.q);
    if (r.s !== this.state) {
      if (Ray.THEN[this.state] === r.s) { this.t = 99; return; } // (it does that by itself, now)
      if (Ray.THEN[r.s] === this.state) { this.hp = r.hp; return; } // (it has done so already)
      this.begins(r);
    } else if (fresh && (r.s === 'hammer' || r.s === 'sweepUp' || r.s === 'shower' || r.s === 'tailUp') && this.t > 1) this.begins(r);
    this.phase = r.ph; this.hp = r.hp; this.street = r.st; this.dizzy = r.dz; this.torn = !!r.tr; this.open = r.o; this.ang = r.ang;
    if (this.state !== 'spent') { this.face = r.s === 'roll' ? this.face : r.f; [this.a.x, this.a.z] = r.a; [this.d.x, this.d.z] = r.d; }
    if (Math.abs(this.t - r.t) > 0.12 && this.state !== 'bell') this.t = r.t;
    if (Math.hypot(this.pos.x - r.p[0], this.pos.y - r.p[1], this.pos.z - r.p[2]) > 4) [this.pos.x, this.pos.y, this.pos.z] = r.p;
    if (r.s === 'hammer') { if (this.hits < r.h && this.stroke < 1e6) this.hits = r.h; if (this.stroke < 1e6 && r.h === this.hits) this.stroke = r.sk; }
    const g = r.g;
    if (g) {
      if (!this.sign) { this.sign = this.signs.get(g[0], g[1], g[2], g[3], g[4] as 1 | -1, g[5], g[6]); if (this.sign && (r.s === 'tideUp' || r.s === 'tide' || r.s === 'hammer')) this.sign.a = 2.9; }
      if (this.sign) { this.sign.x = g[1]; this.sign.y = g[2]; this.sign.z = g[3]; this.sign.up = g[4] as 1 | -1; this.sign.rx = g[5]; this.sign.rz = g[6]; this.sign.yaw = g[7]; }
    }
  }
  /** Do as it does over there: the same calls, so the same signs and sounds. */
  private begins(r: RayTold): void {
    this.clear();
    switch (r.s) {
      case 'sweepUp': this.sweepUp(); break;
      case 'tailUp': this.tailUp(); break;
      case 'tideUp': this.tideUp(); break;
      case 'hammer': if (r.f) this.face = r.f; this.street = r.st; this.hammer(); break;
      case 'bell': this.ring(); break;
      case 'shower': this.shower(); (r.fl ?? []).forEach(([x, y, z, at], i) => { const f = this.falls[i]; if (f) { f.s.x = x; f.s.y = y; f.s.z = z; f.at = at; } }); break;
      case 'roll': this.enter('roll'); this.at('warnRoll'); break;
      case 'rear': this.face = r.f; [this.a.x, this.a.z] = r.a; this.rear(r.o); if (r.tr || r.o >= STRUCK) this.at('roar', 5, 0.8); break;
      case 'shift': this.phase = r.ph - 1; this.shift(); break;
      case 'spent': this.hp = 0; this.fall(); break;
      case 'pinned': this.enter('pinned'); this.run.shake(0.4, 0.25); this.at('slam', -5); this.at('roar', 4, 0.6); this.scatter(30); break;
      default: this.enter(r.s);
    }
  }
  /** Something about it that a friend saw to: only for whoever leads. */
  hear(k: string, v: number, wild: number): void {
    if (!this.led || this.spent) return;
    if (k === 'rh') { if (this.state !== 'enter' && this.state !== 'shift') this.hurt(v); }
    else if (k === 'rs') { this.flinch = 1; this.dizzy = Math.min(SORES, this.dizzy + 1); this.fails = 0; if (!wild && this.phase > 0 && this.state !== 'shift') this.fells(v > 0 ? 1 : -1); }
    else if (k === 'rj') this.jar(v);
    else if (k === 'rc') { if (this.state === 'beach') { this.crashed(); this.hurt(38); } }
    else if (k === 'rb') { if (this.state === 'bell' || this.state === 'rear' || this.state === 'open' || (this.state === 'swim' && this.last === 'bell')) { this.clear(); this.face = v > 0 ? 1 : -1; const one = this.run.party?.standing().find((s) => s.p.up === this.face); if (one) { this.preyId = one.id; this.prey_ = one.p; } this.rear(LONG); } }
  }

  /** Its shadow, on both streets. */
  private shades(_v: number): void {
    for (const i of [0, 1]) {
      const up = i ? -1 : 1, s = this.shade[i] ??= this.signs.get(SIGN.SHADOW, 0, 0, 0, up as 1 | -1, 9, 10);
      if (!s) continue;
      const far = Math.abs(this.pos.y - ground(up));
      s.on = this.state !== 'gone';
      s.x = this.pos.x; s.z = this.pos.z; s.y = ground(up); s.yaw = this.yaw; s.a = 0.75 - far * 0.028;
      s.rz = 10 * Math.max(0.45, Math.cos(this.pitch));
    }
  }

  // --- the body --------------------------------------------------------------------------------------

  /** Put the actor where the plan says. */
  private place(a: Actor): void {
    const f = this.face, c = this.pos, flat = this.state === 'beach' || this.state === 'pinned' || this.spent, low = this.state === 'rear' || this.state === 'open' || flat, b = a.kind.box;
    b.w = low ? 5 : 7; b.h = flat ? 3 : low ? 4.4 : 2.2;
    a.up = f; a.vel.x = a.vel.y = a.vel.z = 0; a.stun = 0;
    a.pos.x = c.x; a.pos.z = c.z;
    a.pos.y = low ? (f > 0 ? LOW : HIGH - b.h) : c.y - b.h / 2;
    a.yaw = a.face = this.yaw;
    a.hp = Math.max(1, this.hp);
    (a as unknown as { tilt: number }).tilt = f > 0 ? 0 : Math.PI; // (it rolls by itself)
  }

  private pose(a: Actor, dt: number): void {
    const j = a.joints, k = share(12, dt), f = this.face, st = this.state, up = st === 'open' || st === 'rear';
    // the whole of it: about its own middle, whichever way the actor stands
    const gy = f > 0 ? a.pos.y : a.pos.y + a.kind.box.h;
    j.root.position.set(0, (this.pos.y - gy) * f / RAY_SCALE, 0);
    Q1.setFromAxisAngle(AZ, f > 0 ? 0 : -Math.PI); Q2.setFromAxisAngle(AX, this.pitch); Q3.setFromAxisAngle(AZ, this.roll + this.bank);
    j.root.quaternion.copy(Q1.multiply(Q2).multiply(Q3));
    // wings: a wave that runs out to the tips
    const w = this.flap, sp = this.spent, amp = st === 'sweep' ? 0.05 : up ? 0.3 : 0.28, br = Math.sin(a.age * 1.7);
    for (const [S, x] of [['L', -1], ['R', 1]] as const) {
      const rest = st === 'sweep' ? 0.12 : up ? -0.35 + Math.sin(this.t * 7) * 0.05 : sp ? 0.16 : 0;
      to(j[`wing${S}`], k, 0, 0, x * (rest + Math.sin(w) * amp)); to(j[`mid${S}`], k, 0, 0, x * (rest * 0.6 + Math.sin(w - 0.8) * amp * 1.1)); to(j[`tip${S}`], k, 0, 0, x * (rest * 0.5 + Math.sin(w - 1.6) * amp * 1.4));
      to(j[`lobe${S}`], k, up ? 0.3 : 0.1, x * (0.12 + 0.1 * Math.sin(w * 0.7)));
    }
    to(j.head, k, sp ? -0.1 : up ? -0.2 : 0.04 * Math.sin(w), up ? Math.sin(this.t * 5) * 0.1 : 0);
    // the tiles on its back get up before they fly
    lift(j.roof as Joint, k, this.bristle * 2.2 + (this.bristle > 0.1 ? Math.sin(a.age * 60) * 0.35 * this.bristle : 0));
    j.roof.rotation.z = this.bristle * Math.sin(a.age * 47) * 0.02;
    j.body.scale.y = sp ? 1 + 0.05 * br : up ? 1 + 0.03 * Math.sin(this.t * 6) : 1;
    for (let i = 0; i < SORES; i++) { const q = j[`sore${i}`], v = i < (this.torn && (st === 'rear' || st === 'open') ? SORES : this.dizzy) ? 1 + 0.12 * Math.sin(a.age * 11 + i) : 0.01; q.scale.setScalar(q.scale.x + (v - q.scale.x) * share(i < this.dizzy ? 22 : 6, dt)); }
    // the tail: trails, whips, or lies along the ground when it stands on it
    const over = st === 'tailUp' ? smooth(this.t / 0.6) : 0, hit = st === 'tail' ? 1 - smooth(this.t / 0.7) : 0, ring = st === 'bell' || st === 'hammer';
    for (let i = 0; i < 4; i++) {
      const s = Math.sin(w * 0.8 - i * 0.7);
      const rx = up ? (i ? 0.02 : -1.25) : over ? 0.42 * over : hit ? -0.16 * hit - (i === 3 ? 0 : 0.02) : ring ? (i ? 0.3 : 0.1) + 0.05 * s : sp ? (i ? 0 : -0.06) : 0.05 * s;
      to(j[`tail${i}`], hit > 0.8 ? share(40, dt) : share(9, dt), rx, 0.09 * s * (sp ? 0.2 : 1) + (ring ? Math.sin(this.t * 6.6) * 0.16 : 0));
    }
    to(j.bell, share(10, dt), ring ? Math.sin(this.t * 6.6 - 1) * 0.6 : 0.1 * Math.sin(w));
  }

  /** Taken away (sealed, or the run is over). */
  leave(): void { this.clear(); this.pull.passed = this.pull.drawn = this.pull.lit = null; for (const a of this.run.actors.list) if (a.kind === heap) { a.dead = true; a.gone = 1; } this.state = 'gone'; for (const s of this.shade) if (s) s.on = false; this.shade = [null, null]; this.actor.dead = true; this.actor.gone = 1; }
  get body(): Actor { return this.actor; }
}
