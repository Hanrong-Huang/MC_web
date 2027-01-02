// The Clockwork Cat in its corner. Blades do nothing to it: the way is in, by
// the keyhole, and what makes it hold still for that is another use of your two
// sizes each time. Inside is a short way to one wheel (works.ts); knock that out
// and it throws you out.
//   1 it hunts      its tail goes over the small; knock on a shoebox and it
//                   leaps in there head first
//   2 it knows      no box fools it any more. It breathes in, and carries off
//                   whoever weighs nothing; it rears up, and only right under its
//                   belly you are safe, small. Grow there and over it goes
//   3 overwound     breath and tail one after the other, three leaps running,
//                   and then it steams: up in the steam, small, and down on its
//                   back, big
// Whoever rides a beetle into its legs brings it down at any time. After the
// third wheel it runs down, the hatch opens, and out rolls who was driving.

import * as THREE from 'three';
import { m } from '../../i18n';
import { clamp01, damp, reducedMotion, smooth, smoother, turnTo } from '../../engine/ease';
import { LIT, P, particles } from '../../engine/gfx/Particles';
import { bake, instantiate, Kit, type Joints, type Template } from '../../engine/mobs/rig';
import type { Model } from '../../engine/mobs/parts';
import { WARN_SECS } from '../audio';
import type { Spot } from '../build';
import { shimmer } from '../city/foeLights';
import { SIGN, type Sign } from '../city/signs';
import type { RiftBoss } from '../run/Boss';
import type { Run } from '../run/Run';
import type { Prey } from '../together/Party';
import type { Told } from '../together/Band';
import type { Band } from './band';
import { CatBody } from './cat';
import { KINDS, ring } from './foes';
import { G } from './blocks';
import { BOXES, IN, NEST } from './mapCat';
import type { Props } from './props';
import { FLOOR as F, M, T, type Shape } from './room';
import type { GiantScene } from './scene';
import { thing } from './set';
import type { Size } from './size';
import { Works } from './works';

const box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, o: Shape['o'], t: number = T.CARD): Shape => ({ form: 'box', x0, y0, z0, x1, y1, z1, t, o, n: 4, taper: 1 });
/** half a shoebox, and how near a leap must pass to end in it */
const HALF = 2.5, CATCH = 3.3;
/** from the sign to the blow: the tail, both paws */
const TAIL = 1.05, REAR = 1.5;
type Move = 'under' | 'out' | 'prowl' | 'stalk' | 'gather' | 'leap' | 'land' | 'swipe' | 'tail' | 'inhale' | 'rear' | 'slam' | 'steam' | 'over' | 'stuck' | 'free' | 'inside' | 'hurt' | 'wind down' | 'asleep';

/** How it is, for the other games: state, seconds, where; who, from and to, the box it goes for, the boxes. */
export interface CatTold { s: Move; t: number; p: number[]; c: number; ph: number; q: number; f: number[]; b: number; n: number[]; k: Crate['state'][] }
const r2 = (v: number): number => Math.round(v * 100) / 100;

/** What was driving it: a ball of dust with eyes. */
const fluffModel: Model = (k) => {
  const D = '#a79db4', L = '#c9c1d2';
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 6, 0);
  k.box('body', 0, 2, 0, 13, 11, 12, { base: D, alt: L, rate: 0.35, top: '#d9d2e0', noise: 0.2 }, { f: (f) => { f.eyes('#8f859c', (g) => { g.p('#2a2433', 2, 3, 3, 4).p('#ffffff', 2, 3, 1, 2).p('#2a2433', 8, 3, 3, 4).p('#ffffff', 8, 3, 1, 2); }); f.p('#d99aa6', 1, 7, 2, 1).p('#d99aa6', 10, 7, 2, 1).p('#5a4f66', 6, 7, 1, 1); } });
  k.box('body', 0, 1, 0, 11, 13, 13, { base: D, alt: L, rate: 0.35, noise: 0.2 }, undefined, { rot: [0.5, 0, 0] }).box('body', 0, 1.5, 0.6, 14, 11, 10, { base: D, alt: L, rate: 0.35, noise: 0.2 }, undefined, { rot: [0, 0, 0.6] });
  for (const [x, z, h] of [[-4, 2, 4], [3, 3, 5], [0, -1, 5.5], [5, -2, 3]]) k.box('body', x, 11, z, 1.4, h, 1.4, L, undefined, { rot: [z * 0.1, 0, -x * 0.09], key: 'tuft' });
  k.box('body', 4.6, 12, 2, 4, 4, 1.2, '#b9503c', { a: (f) => f.p('#f0d0b0', 1, 1).p('#f0d0b0', 2, 2) }); // a lost button behind its ear
  for (const x of [-3, 3]) { k.bone(x < 0 ? 'footL' : 'footR', 'root', x, 2, -1); k.box(x < 0 ? 'footL' : 'footR', x, 0, -2, 3.4, 2.4, 5, '#8f859c', undefined, { key: 'foot' }); }
  return { legLen: 0.2 };
};

let fluffT: Template | null = null;

interface Crate { x: number; z: number; mesh: THREE.Mesh; state: 'up' | 'used' | 'flat' | 'coming'; t: number; yaw: number }

export class CatBoss implements RiftBoss {
  readonly name = m('The Clockwork Cat');
  readonly maxHp = 300;
  /** wheels knocked out so far */
  cogs = 0;
  phase = 0;
  spent = false;
  omen = 0;
  again = false;
  readonly size = 2.4;
  readonly pos = { x: NEST.x as number, y: F as number, z: 56 };
  readonly body: CatBody;
  readonly works: Works;
  readonly crates: Crate[] = [];
  state: Move = 'under';
  t = 0;
  /** the way out is open */
  won = false;
  readonly log = { leaps: 0, stuck: 0, ins: 0, hits: 0, knocks: 0, flips: 0, tails: 0, breaths: 0, rears: 0, steams: 0 };
  private fluff: { group: THREE.Group; joints: Joints; mats: THREE.Material[] };
  private fy = 0; private fvy = 0;
  private wait = 2; private n = 0; private ang = 1.6;
  private from = { x: 0, z: 0 }; private to = { x: 0, z: 0 }; private crate: Crate | null = null;
  private sign: Sign | null = null; private hole: Sign | null = null;
  private busy = false; /** leaps still to come after this one */ private twice = 0; private quick = false; private helpers = 0;
  private hot = new THREE.Vector3(); private losses = 0;

  constructor(private run: Run, private place: GiantScene, private sizes: Size, private band: Band, private props: Props, private hearts: (hp: number) => void) {
    this.body = new CatBody(run, place);
    this.body.onStep = () => run.sfx('slam', { x: this.body.pos.x, y: F, z: this.body.pos.z, pitch: -9, vol: 0.2 });
    this.works = new Works(run);
    for (const [x, z] of BOXES) {
      const c = 0xb08a5a, w = 0.18, mesh = thing(run.host.renderer, [box(-HALF, 0, -HALF, HALF, w, HALF, { c }), box(-HALF, 0, HALF - w, HALF, 5, HALF, { c, print: M.PRINT, sign: 3 }), box(-HALF, 0, -HALF, -HALF + w, 5, HALF, { c, print: M.PRINT, sign: 10 }), box(HALF - w, 0, -HALF, HALF, 5, HALF, { c, print: M.PRINT, sign: 10 }), box(-HALF, 5 - w, -HALF + 0.6, HALF, 5, HALF, { c }),
        box(-HALF, 4.4, -HALF - 1.4, HALF, 4.55, -HALF + 0.7, { c, rx: 0.5 }), box(-1.8, 0.2, -0.8, 1.8, 0.5, 2, { c: 0xe6e0d0, yaw: 0.3 }, T.PAPER)]);
      run.scene.add(mesh);
      this.crates.push({ x, z, mesh, state: 'flat', t: 0, yaw: 0 });
    }
    if (!fluffT) { const k = new Kit(); fluffModel(k, 0); fluffT = bake(k); }
    this.fluff = instantiate(fluffT); this.fluff.group.scale.setScalar(1.5); run.scene.add(this.fluff.group);
    this.show(false);
  }
  get hp(): number { return this.spent ? 0 : Math.max(1, this.maxHp - this.cogs * 100 - (this.within ? 0 : 100 * this.loose) - (this.works.wheel ? 100 * (1 - Math.max(0, this.works.wheel.hp) / this.works.wheel.maxHp) : 0)); }
  /** where to get in, while there is a way */
  get ring(): { x: number; z: number } | null { return this.hole; }
  /** is it on? (names, bar) */
  get on(): boolean { return this.phase > 0 && !this.spent; }
  /** how loose the next wheel sits already (it was stamped at) */
  private loose = 0;
  /** A foot came down beside it: something inside comes loose, and it crouches with its ears back. */
  jar(share: number, told = false): void {
    if (!this.on || this.within || this.busy) return;
    if (!this.led) this.tells('kjar', share);
    this.loose = Math.min(0.45, this.loose + share); this.wait = Math.max(this.wait, 1.6);
    this.run.sfx('cog', this.at()); this.run.sfx('warnPurr', { ...this.at(), pitch: 5, vol: 0.6 });
    if (!told) this.run.host.entities.onPlayerHit?.(this.at(), Math.round(share * 100), true, false);
  }
  get within(): boolean { return this.state === 'inside'; }

  // --- friends: every game plays it; whoever leads says what it does next and where it is --------------

  private preyId = -1; private toldT = 0; private said = ''; private before: Move = 'under'; private asked = 0;
  private get led(): boolean { const q = this.run.party; return !q || q.leads; }
  /** whom it is after */
  private get prey(): Prey { const q = this.run.party; return q ? q.prey(this.preyId) : (this.run.player as unknown as Prey); }
  private at_({ p }: { p: Prey }): boolean { return p.pos.x < 38 && p.pos.z < 48 && p.pos.y < F + 24; }
  private get there(): { id: number; p: Prey }[] { return this.run.party!.standing().filter((s) => this.at_(s)); }
  private choose(): void {
    if (!this.run.party) return;
    const all = this.there, l = all.length > 1 && Math.random() < 0.7 ? all.filter((s) => s.id !== this.preyId) : all;
    if (l.length) this.preyId = l[Math.floor(Math.random() * l.length)].id;
  }
  private tells(...t: Told): void { this.run.party?.level(...t); }
  tell(): CatTold {
    const c = this.body, s = this.sign;
    return { s: this.state, t: r2(this.t), p: [c.pos.x, c.pos.y, c.pos.z, c.yaw].map(r2), c: this.cogs, ph: this.phase, q: this.preyId, f: [this.from.x, this.from.z, this.to.x, this.to.z, s?.x ?? 0, s?.z ?? 0].map(r2), b: this.crate ? this.crates.indexOf(this.crate) : -1,
      n: [this.twice, this.quick ? 1 : 0, this.then ? 1 : 0, this.n, r2(this.loose)], k: this.crates.map((k) => k.state) };
  }
  /** `now`: you have just come. */
  take(d: CatTold, now = false): void {
    if (!d || !this.body.shown || this.led || this.busy || this.cogs >= 3 || this.won) return;
    const c = this.body, inside = d.s === 'inside';
    this.preyId = d.q; this.loose = this.within ? 0 : d.n[4];
    d.k.forEach((st, i) => { const k = this.crates[i]; if (k.state === st) return; if (st === 'coming' && k.state === 'flat') { k.state = 'coming'; k.t = 0; k.yaw = Math.atan2(k.x - NEST.x, k.z - NEST.z); } else if (now && k.state === 'up' && st !== 'up') { this.solid(k, false); k.state = 'flat'; } });
    if (now) { this.cogs = d.c; this.phase = d.ph; if (d.s !== 'under') this.props.shut('quilt', true, true); }
    // in there together, and out again
    if (inside !== this.within) { if (inside ? !this.run.retrying : d.c > this.cogs) void this.go(inside); if (inside || this.within) return; }
    if (inside || this.phase === 0 && d.s === 'under') return;
    this.cogs = d.c; if (d.s !== 'under') this.phase = d.ph;
    const [x, y, z, yaw] = d.p, off = Math.hypot(x - c.pos.x, z - c.pos.z);
    [this.twice, , , this.n] = d.n;
    if (d.s !== this.state) {
      if (d.s === this.before && this.t < 0.45 && !now) return; // (word from a moment ago: here it has gone on already)
      this.quick = !!d.n[1]; this.then = !!d.n[2];
      [this.from.x, this.from.z, this.to.x, this.to.z] = d.f; this.crate = d.b < 0 ? null : this.crates[d.b];
      switch (d.s) {
        case 'out': this.wakes(); break;
        case 'gather': { const tw = this.twice; this.gather(this.quick); this.twice = tw; break; }
        case 'leap': { const g = this.sign; this.enter('leap'); this.sign = g; this.run.sfx('dive', this.at()); break; }
        case 'swipe': this.hits(); break;
        case 'tail': this.tailed(); break;
        case 'inhale': this.breathe(); break;
        case 'rear': this.rears(); break;
        case 'steam': this.drop(); this.steams(); break;
        case 'over': this.topple(true); break;
        case 'stuck': if (this.crate) this.stick(); break;
        case 'prowl': this.drop(); this.enter('prowl'); break;
        default: this.drop(); this.enter(d.s);
      }
      this.t = d.t;
    } else if (Math.abs(this.t - d.t) > 0.25) this.t = d.t;
    if (this.state === 'leap') { [this.from.x, this.from.z, this.to.x, this.to.z] = d.f; this.crate = d.b < 0 ? null : this.crates[d.b]; }
    if (this.sign && (this.state === 'gather' || this.state === 'leap')) { this.sign.x = d.f[4] || this.sign.x; this.sign.z = d.f[5] || this.sign.z; }
    const e = off > 5 || now ? 1 : off > 0.25 ? 0.4 : 0;
    if (this.state !== 'leap' || now) { c.pos.x += (x - c.pos.x) * e; c.pos.z += (z - c.pos.z) * e; if (now) c.pos.y = y; }
    if (Math.abs(turnTo(c.yaw, yaw)) > 0.12) c.yaw += turnTo(c.yaw, yaw) * 0.4;
  }
  hear(t: Told): void {
    const n = t[1] as number;
    switch (t[0]) {
      case 'k': this.take(t[1] as CatTold); break;
      case 'kmeet': if (this.led && this.state === 'under' && this.phase === 0) this.wakes(); break;
      case 'kover': if (this.on && !this.within && !this.busy && this.state !== 'over') this.topple(true); break;
      case 'klure': if (this.led && this.cogs === 0) { this.lure = this.crates[n]; this.lureT = 5; this.lurer = t[2] as number; this.body.want.ears = 1; } break;
      case 'kin': if (this.led && this.on && !this.within) void this.go(true); break;
      case 'kjar': if (this.led) this.jar(n, true); break;
    }
  }
  /** This game leads now. */
  lead(): void { if (this.on && !this.within) { this.choose(); this.wait = Math.max(this.wait, 0.6); this.said = ''; } }
  /** What runs about by its feet is gone. */
  private sweep(): void {
    const party = this.run.party, l = this.run.actors;
    if (!party) { l.clear(); return; }
    for (const a of [...l.list]) if (!a.dead && a.kind.id !== 'cog' && party.owns(a)) { party.gone(a); l.away(a); }
  }

  private show(on: boolean): void { this.body.show(on); this.fluff.group.visible = false; for (const c of this.crates) c.mesh.visible = on; }

  // --- setting up -------------------------------------------------------------------------------------

  begin(on: boolean): void {
    // after two losses the wheels already knocked out stay out (all but the last: with none left there is nothing to win)
    if (!on) this.losses = this.cogs = 0; else if (this.phase > 0 && !this.won) { if (++this.losses < 2) this.cogs = 0; else this.cogs = Math.min(2, this.cogs); } else this.cogs = 0;
    this.loose = 0; this.bag = []; this.fresh = true; this.last = this.did = ''; this.twice = 0; this.then = this.shown = false; this.phase = 0; this.spent = this.won = this.busy = false; this.omen = 0; this.wait = 1.4; this.n = 0; this.crate = null; this.helpers = 0;
    this.drop(); this.works.leave(); this.show(on);
    this.place.rain = 1;
    this.props.shut('quilt', false, true);
    for (const c of this.crates) { if (c.state === 'up' && on && this.cogs === 0) continue; if (c.state === 'up') this.solid(c, false); c.state = 'flat'; if (on && this.cogs === 0) this.stand(c); }
    if (!on) return;
    this.enter('under');
    const w = this.body.want; w.lids = 1; w.lie = 1;
    this.body.put(24, F, 57, Math.PI);
  }
  /** For good: it sleeps in the middle of its corner, and purrs. */
  sleep(): void {
    this.show(true); this.won = true; this.enter('asleep');
    for (const c of this.crates) { c.state = 'flat'; c.mesh.visible = false; }
    this.body.put(NEST.x, F, NEST.z - 5, Math.PI);
  }
  /** Its boxes are put up while you are still on the shelf, one a frame. */
  early(): void { const c = this.crates.find((q) => q.state === 'flat'); if (this.cogs === 0 && c) { c.mesh.visible = true; this.stand(c); } }
  private solid(c: Crate, on: boolean): void { const w = this.run.world; for (let y = 0; y < 5; y++) for (let z = 0; z < 5; z++) for (let x = 0; x < 5; x++) w.setBlock(Math.floor(c.x - HALF) + x, F + y, Math.floor(c.z - HALF) + z, on ? G.PAPER : 0); }
  /** is the player where it would stand? */
  private inside(c: Crate): boolean { const p = this.run.player, r = HALF + p.box.w / 2 + 0.1; return Math.abs(p.pos.x - c.x) < r && Math.abs(p.pos.z - c.z) < r && p.pos.y < F + 5.1; }
  private stand(c: Crate): void {
    if (this.inside(c)) { c.state = 'coming'; c.t = 0; c.yaw = Math.atan2(c.x - NEST.x, c.z - NEST.z); c.mesh.scale.set(1, 1, 1); return; } // (never around anybody: it comes down when they have gone)
    c.state = 'up'; c.t = 0; c.yaw = Math.atan2(c.x - NEST.x, c.z - NEST.z) + 0; // (its mouth to the middle)
    c.mesh.position.set(c.x, F, c.z); c.mesh.rotation.set(0, c.yaw, 0); c.mesh.scale.set(1, 1, 1);
    this.solid(c, true);
  }
  private enter(s: Move): void {
    if (s !== this.state) this.before = this.state;
    this.state = s; this.t = 0;
    Object.assign(this.body.want, { crouch: 0, reach: 0, lookX: 0, lookY: 0, lids: 0.05, jaw: 0, ears: 0.2, tail: 0.4, rear: 0, lie: 0, over: 0, rise: 0, shake: 0, paw: 0, hatch: 0, key: 1.5 + this.cogs * 2.5 });
  }
  private drop(): void { if (this.sign) { this.sign.on = false; this.sign = null; } if (this.hole) { this.hole.on = false; this.hole = null; } }
  /** the first is slowest */
  private get pace(): number { return 1 + this.cogs * 0.18; }
  private pd(): number { const p = this.run.player.pos, c = this.body.pos; return Math.hypot(p.x - c.x, p.z - c.z); }
  private at(): { x: number; y: number; z: number } { const c = this.body.pos; return { x: c.x, y: F + 4, z: c.z }; }

  /** Where to be put back after a fall inside; null outside. */
  rescue(): Spot | null { return this.within ? this.run.map.all('in')[this.cogs] : null; }

  // --- in and out ---------------------------------------------------------------------------------------------

  /** At the way in, small, and seen from the side. (a friend who comes back from the camp too, while the others are still in there) */
  seated(n = this.cogs): void {
    const run = this.run, p = run.player, s = run.map.all('in')[n];
    this.sizes.set(0.25);
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 3; dx++) run.world.ensureChunk(Math.floor(s.x / 16) + dx, Math.floor(s.z / 16) + dz);
    p.pos = { x: s.x + (run.party ? 0.7 * run.party.standing().filter((q) => q.id < run.party!.me).length : 0), y: s.y + 0.01, z: s.z }; p.vel = { x: 0, y: 0, z: 0 }; p.clearFall();
    run.view.set({ kind: 'side', yaw: 0, on: { x: 0, z: IN.z }, dist: 17, lift: 2.6, wide: 13.5, tall: 56 }, 0); run.view.cut();
  }
  private async go(inward: boolean): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    const run = this.run, p = run.player, n = this.cogs;
    if (run.party) { if (inward) this.tells('kin'); run.party.lift(); }
    this.sizes.held = true; p.untouchable = true;
    run.sfx(inward ? 'shrink' : 'grow', { pitch: 3 });
    await run.host.cover(0.16);
    if ((p.dead && !(run.party && !inward)) || this.phase === 0) { this.busy = false; this.sizes.held = false; p.untouchable = false; void run.host.lift(0.2); return; }
    if (inward) {
      this.log.ins++;
      this.enter('inside'); this.drop();
      this.seated(n);
      this.sweep();
      this.works.enter(n);
      if (this.works.wheel) { const w = this.works.wheel; w.hp = w.maxHp * (1 - this.loose); if (run.party) run.party.add(w); this.loose = 0; }
    } else {
      this.cogs = n + 1;
      { const w = this.works.wheel; if (w && !w.dead && run.party?.owns(w)) { run.party.gone(w); run.actors.away(w); } }
      this.works.leave(); this.sweep();
      run.view.set(null, 0); run.view.cut();
      const c = this.body;
      // out by the keyhole and away from it, at full size
      const h = c.spot('plate', 0, 0, 0), u = Math.atan2(NEST.x - h.x, NEST.z - h.z) + (run.party ? 0.5 * run.party.standing().filter((q) => q.id < run.party!.me).length : 0), x = h.x + Math.sin(u) * 3.5, z = h.z + Math.cos(u) * 3.5;
      p.pos = { x, y: F + 3.2, z }; p.vel = { x: Math.sin(u) * 7, y: 5, z: Math.cos(u) * 7 }; p.clearFall(); this.sizes.set(1);
      p.yaw = Math.atan2(p.pos.x - c.pos.x, p.pos.z - c.pos.z); p.pitch = 0.1;
      this.enter('hurt');
      this.hearts(6);
      if (this.crate) { this.crate.state = 'used'; this.crate.t = 0; }
      if (this.cogs >= 3) { this.phase = 3; this.enter('wind down'); } else this.phase = this.cogs + 1;
    }
    run.host.arrive();
    this.busy = false;
    void run.host.lift(0.25);
    window.setTimeout(() => { this.sizes.held = false; p.untouchable = false; }, 700);
  }

  // --- each frame -----------------------------------------------------------------------------------------------

  update(dt: number, real: number): void {
    if (!this.body.shown) return;
    const c = this.body;
    const party = this.run.party;
    if (party && this.phase > 0 && this.cogs < 3 && !this.busy && party.leads && party.with && ((this.toldT -= real) <= 0 || this.said !== this.state)) { this.toldT = 0.15; this.said = this.state; this.tells('k', this.tell()); }
    if (dt > 0) { this.t += dt; if (!this.within) this.acts(dt); else this.workson(dt); }
    for (const k of this.crates) this.crateMoves(k, dt);
    if (dt > 0) c.update(dt);
    // its flank and its breath
    if (this.fluff.group.visible) this.fluffs(dt);
    if (!this.spent) { this.pos.x = c.pos.x; this.pos.y = F + 3; this.pos.z = c.pos.z; }
    if (this.won) this.place.rain = damp(this.place.rain, 0, 0.7, real);
  }

  private workson(dt: number): void {
    this.works.update(dt);
    if (this.works.wheel?.dead && !this.busy) {
      const p = this.run.player;
      this.run.sfx('cogOut'); this.run.shake(0.6, 0.3); p.vel.y = 9; p.vel.x = -5;
      if (!reducedMotion()) this.run.combat.stop = 0.3;
      void this.go(false);
    }
  }

  private acts(dt: number): void {
    const run = this.run, p = run.player, c = this.body, w = c.want, q = this.pace, d = this.pd(), h_ = this.prey, e = this.run.party ? Math.hypot(h_.pos.x - c.pos.x, h_.pos.z - c.pos.z) : d, led = this.led; // (p, d: you; h_, e: whom it is after)
    if (run.party && led && (h_.dead || !this.at_({ p: h_ })) && this.phase > 0) this.choose();
    switch (this.state) {
      case 'under': {
        const l = Math.hypot(p.pos.x - NEST.x, p.pos.z - NEST.z);
        this.omen = p.pos.y < F + 8 && !p.dead ? clamp01((20 - l) / 11) : 0;
        w.lie = 1; w.lids = this.omen > 0.35 ? (this.t % 4 < 0.2 ? 1 : 0.35 - this.omen * 0.35) : 1; w.lookX = 0.1; w.tail = 0; c.watch(p.pos.x, p.pos.y, p.pos.z); w.lookX = 0.2;
        if (run.party) {
          const come = led ? this.there.some((s) => s.p.onGround && Math.hypot(s.p.pos.x - NEST.x, s.p.pos.z - NEST.z) < 9.5) : l < 9.5 && p.onGround && !p.dead;
          if (come && run.t > 0.5) { if (led) this.wakes(); else if ((this.asked -= dt) <= 0) { this.asked = 0.4; this.tells('kmeet'); } }
        } else if (l < 9.5 && p.onGround && !p.dead && run.t > 0.5) this.wakes();
        break;
      }
      case 'out': { // two eyes; then all of it
        const T0 = this.gone ? 0.6 : 1.9, k = clamp01((this.t - T0) / 0.8);
        w.lids = 0; w.ears = 1; w.crouch = 1; w.shake = 1; w.lie = k > 0 ? 0 : 0.8;
        if (k > 0) { w.crouch = 0; w.shake = 0; w.reach = 1; w.jaw = 1; }
        c.pos.z = 57 + (30 - 57) * smooth(k); c.pos.x = 24 + (NEST.x - 24) * k; c.pos.y = F + Math.sin(k * Math.PI) * 5 * smooth(k * 3);
        c.yaw = 0; // out it comes, head first (north)
        if (k > 0 && this.t - dt <= T0) run.sfx('roar', this.at());
        const l = d || 1; if (k > 0.6 && d < 5 && !p.dead) p.applyKnockback((p.pos.x - c.pos.x) / l, (p.pos.z - c.pos.z) / l, 6 * dt * 10);
        if (k >= 1 && this.t > T0 + 0.8) { this.thud(4.5); this.props.shut('quilt', true); this.enter('prowl'); this.wait = 1.2; this.ang = 0; }
        break;
      }
      case 'prowl': {
        this.ang += dt * 0.42 * q * (this.n & 1 ? 1 : -1);
        const x = NEST.x + Math.sin(this.ang) * 9.5, z = NEST.z + Math.cos(this.ang) * 9.5, off = Math.hypot(x - c.pos.x, z - c.pos.z);
        const v = Math.min(off * 1.6, 4.6 * q) * dt; if (off > 0.4) { c.pos.x += (x - c.pos.x) / off * v; c.pos.z += (z - c.pos.z) / off * v; this.clear(c.pos); }
        if (e < 4.6 && !h_.dead) { const v = 4.5 * dt / (e || 1); c.pos.x += (c.pos.x - h_.pos.x) * v; c.pos.z += (c.pos.z - h_.pos.z) * v; this.clear(c.pos); }
        c.turn(off > 2.5 ? c.toward(x, z) : c.toward(h_.pos.x, h_.pos.z), 2.6, dt); c.watch(h_.pos.x, h_.pos.y + 1, h_.pos.z); w.tail = 0.6; w.crouch = 0.15;
        if ((this.wait -= dt * q) <= 0 && led && !h_.dead) { this.choose(); this.next(this.run.party ? Math.hypot(this.prey.pos.x - c.pos.x, this.prey.pos.z - c.pos.z) : d); }
        break;
      }
      case 'stalk': { // low, and straight at you; who only runs is run down
        w.crouch = 0.45; w.tail = 0.15; w.ears = 0.6; c.watch(h_.pos.x, h_.pos.y, h_.pos.z); c.turn(c.toward(h_.pos.x, h_.pos.z), 3.4, dt);
        const v = Math.min(e - 4.5, 7.4 * (this.t > 2.4 ? 1.7 : 1) * q * dt); if (v > 0) { c.pos.x += (h_.pos.x - c.pos.x) / e * v; c.pos.z += (h_.pos.z - c.pos.z) / e * v; this.clear(c.pos); }
        if (!led) break;
        if (e < (this.want_ === 'swipe' ? 6.2 : this.want_ === 'rear' ? 4.8 : 7.4)) { if (this.want_ === 'swipe') this.hits(); else if (this.want_ === 'rear') this.rears(); else this.tailed(); } else if (this.t > (this.did === 'leap' || this.cogs ? 4.5 : 2.4)) { if (this.cogs && this.did !== 'inhale') this.breathe(); else this.gather(); }
        break;
      }
      case 'gather': {
        const secs = this.quick ? 0.85 : WARN_SECS.warnPurr, s = this.sign, k = clamp01(this.t / secs);
        w.crouch = 1; w.shake = 1; w.ears = 1; w.reach = -0.7; w.tail = 0.1;
        c.turn(c.toward(h_.pos.x, h_.pos.z), this.t < secs - 0.36 ? 5 : 0, dt);
        if (e < 9 && this.t < 0.55 && !this.quick) { const v = 9 * dt / (e || 1); c.pos.x += (c.pos.x - h_.pos.x) * v; c.pos.z += (c.pos.z - h_.pos.z) * v; this.clear(c.pos); }
        if (s && this.t < secs - 0.36) { s.x = h_.pos.x; s.z = h_.pos.z; }
        if (s) s.k = k;
        if (k >= 1) this.leaps(s?.x ?? h_.pos.x, s?.z ?? h_.pos.z);
        break;
      }
      case 'leap': {
        const T = 0.46, k = clamp01(this.t / T);
        w.reach = 1; w.jaw = 1; w.ears = 1;
        c.pos.x = this.from.x + (this.to.x - this.from.x) * k; c.pos.z = this.from.z + (this.to.z - this.from.z) * k; c.pos.y = F + Math.sin(k * Math.PI) * 2.6;
        if (k > 0.4 && this.touch(2.6) && this.sign && Math.hypot(p.pos.x - this.sign.x, p.pos.z - this.sign.z) < 2.9 && run.strike(5, this.from.x, this.from.z, 11, undefined, 'leap')) this.log.hits++;
        if (k < 1) break;
        c.pos.y = F; this.drop();
        if (this.crate) { this.stick(); break; }
        this.thud(3.6);
        if (this.twice > 0) { this.twice--; this.gather(); break; }
        if (this.cogs > 1) { this.steams(); break; }
        this.enter('land');
        break;
      }
      case 'land': w.crouch = 0.7; w.lookY = Math.sin(this.t * 9) * 0.3; if (this.t > 1.2 / q) this.rest(1); break;
      case 'swipe': {
        const s = this.sign, k = clamp01(this.t / 0.85), fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw);
        w.paw = this.t < 0.85 ? 1 : -0.6; w.crouch = 0.35; w.lookX = -0.5; w.ears = 0.8;
        if (this.t < 0.6) c.turn(c.toward(h_.pos.x, h_.pos.z), 3.4, dt);
        if (s) { s.x = c.pos.x + fx * 5.4; s.z = c.pos.z + fz * 5.4; s.k = k; }
        if (k >= 1 && s) {
          if (Math.hypot(p.pos.x - s.x, p.pos.z - s.z) < 3.4 && p.pos.y < F + 2 && run.strike(4, c.pos.x, c.pos.z, 10, undefined, 'swipe')) this.log.hits++;
          run.level.manner.quake(s.x, F, s.z, 1, 3.2); ring(s.x, F, s.z, 3.2); run.sfx('impact', { x: s.x, y: F, z: s.z, vol: 0.7 }); run.shake(0.25, 0.18); this.drop();
        }
        if (this.t > 1.5) this.rest(0.8);
        break;
      }
      case 'tail': { // round once with the tail out, faster than anybody runs: it goes over a bean
        const g = this.sign, k = clamp01(this.t / TAIL);
        w.tail = 0; w.crouch = 0.3; w.ears = 0.7;
        if (g) { g.x = c.pos.x; g.z = c.pos.z; g.k = k; }
        if (this.t > TAIL) {
          c.yaw += dt * 12 * (this.n & 1 ? 1 : -1);
          if (this.t - dt <= TAIL) {
            run.sfx('sweep', { ...this.at(), pitch: -6 }); this.drop();
            for (let i = 0, n = particles.amount(40); i < n; i++) { const u = i / n * 6.283, q = 6 + Math.random() * 3; particles.add({ kind: P.PUFF, x: c.pos.x + Math.cos(u) * q, y: F + 1.2, z: c.pos.z + Math.sin(u) * q, vx: -Math.sin(u) * 9, vy: 0.4, vz: Math.cos(u) * 9, life: 0.4, size: 0.4, grow: 0.8, r: 0.8, g: 0.75, b: 0.8, a: 0.4, drag: 3, outT: 0.3 }); }
            if (d < 9) { if (this.sizes.small) this.missed(); else if (run.strike(4, c.pos.x, c.pos.z, 14, undefined, 'tail')) this.log.hits++; }
          }
          if (this.t > TAIL + 0.55) this.rest(0.9);
        }
        break;
      }
      case 'inhale': { // it draws breath: what weighs nothing goes along
        const k = clamp01(this.t / 0.9), sure = this.t > 0.9, h = c.spot('jaw', 0, 0, -8, this.hot);
        w.jaw = 1; w.crouch = 0.35 + 0.2 * k; w.ears = 0.9; w.lids = 0; w.shake = sure ? 0.7 : 0.2; w.lookY = 0; w.lookX = 0.3;
        c.turn(c.toward(h_.pos.x, h_.pos.z), sure ? 1.6 : 4, dt);
        if (particles.room(0.8)) for (let i = 0; i < (sure ? 9 : 4); i++) { const u = c.yaw + Math.PI + (Math.random() - 0.5) * 1.5, q = 5 + Math.random() * 9, T0 = 0.42, x = h.x + Math.sin(u) * q, z = h.z + Math.cos(u) * q, y = F + 0.3 + Math.random() * 4; particles.add({ kind: P.PIXEL, x, y, z, vx: (h.x - x) / T0, vy: (h.y - y) / T0, vz: (h.z - z) / T0, life: T0, size: 0.104, grow: 0.02, r: 0.765, g: 0.792, b: 0.8, a: 0.55, lit: LIT.SELF, inT: 0.08, outT: 0.08 }); }
        if (sure && !p.dead) {
          const dx = h.x - p.pos.x, dz = h.z - p.pos.z, l = Math.hypot(dx, dz) || 1, front = -(Math.sin(c.yaw) * (p.pos.x - c.pos.x) + Math.cos(c.yaw) * (p.pos.z - c.pos.z)) / (d || 1);
          if (l < 17 && front > 0.1) {
            if (this.sizes.small) {
              const q = 1 - Math.exp(-6 * dt); p.vel.x += (dx / l * 15 - p.vel.x) * q; p.vel.z += (dz / l * 15 - p.vel.z) * q; p.vel.y += ((h.y - p.pos.y) * 2.4 - p.vel.y) * q; p.clearFall(); p.driven = true; p.drivenFar = Math.hypot(p.vel.x, p.vel.z) * dt + 0.01;
              if (l < 2.2 && (this.tick -= dt) <= 0) { this.tick = 0.7; if (run.strike(4, h.x, h.z, 16, undefined, 'inhale')) this.log.hits++; }
            } else { p.vel.x += dx / l * 7 * dt; p.vel.z += dz / l * 7 * dt; }
          }
        }
        if (this.t > 2.5) { if (!this.sizes.small) this.missed(); if (this.then) { this.then = false; this.tailed(); } else this.rest(0.7); }
        break;
      }
      case 'rear': { // up on its hind legs over you
        const g = this.sign, k = clamp01(this.t / REAR);
        w.reach = 0; w.rise = smooth(k * 1.6); w.jaw = 0.6; w.ears = 1; w.shake = k * 0.5; c.watch(h_.pos.x, h_.pos.y, h_.pos.z);
        c.turn(c.toward(h_.pos.x, h_.pos.z), this.t < 0.5 ? 4 : 0.4, dt);
        if (this.t < 0.7 && e > 1.2) { const v = 5 * dt / e; c.pos.x += (h_.pos.x - c.pos.x) * v; c.pos.z += (h_.pos.z - c.pos.z) * v; this.clear(c.pos); }
        if (g) { g.x = c.pos.x; g.z = c.pos.z; g.k = k; }
        shimmer(c.pos.x, F + 0.2, c.pos.z, 1.8, dt, 46);
        if (k >= 1) {
          this.enter('slam'); this.drop(); this.thud(7); run.shake(0.45, 0.3);
          if (d < 7 && p.pos.y < F + 2) { if (this.sizes.small && d < 3.1) this.missed(); else if (run.strike(5, c.pos.x, c.pos.z, 13, undefined, 'rear')) this.log.hits++; }
        }
        break;
      }
      case 'slam': w.crouch = 0.25; w.lookY = Math.sin(this.t * 9) * 0.3; shimmer(c.pos.x, F + 0.2, c.pos.z, 1.8, dt, 46); if (this.t > 1.5 / q) this.rest(0.8); break;
      case 'steam': { // hot from all the leaping: it stands there and steams
        w.crouch = 0.1; w.jaw = 0.7; w.shake = 0.5; w.key = 14; w.lids = 0.3; w.lookX = 0.25;
        const r = 5.2, l = Math.hypot(p.pos.x - c.pos.x, p.pos.z - c.pos.z);
        if (particles.room(0.8)) for (let i = 0; i < 4; i++) { const u = Math.random() * 6.283, q0 = 2.4 + Math.random() * (r - 2.4); particles.add({ kind: P.PUFF, x: c.pos.x + Math.cos(u) * q0, y: F + Math.random() * 3, z: c.pos.z + Math.sin(u) * q0, vx: Math.cos(u) * 0.4, vy: 7 + Math.random() * 3, vz: Math.sin(u) * 0.4, life: 1.1, size: 0.5, grow: 1.1, r: 0.95, g: 0.9, b: 0.88, a: 0.3, drag: 0.3, inT: 0.1, outT: 0.6 }); }
        if (l < r && this.sizes.small && !p.dead) { const up = clamp01((F + 12 - p.pos.y) / 2.5); p.vel.y += (8.5 * up + (1 - up) * Math.sin(this.t * 3) - p.vel.y) * (1 - Math.exp(-7 * dt)) + 15.5 * dt; p.clearFall(); if (p.pos.y > F + 5) { p.vel.x += (c.pos.x - p.pos.x) * dt * 6; p.vel.z += (c.pos.z - p.pos.z) * dt * 6; } }
        if (this.t % 1.1 < dt) run.sfx('wash', { ...this.at(), pitch: 6, vol: 0.5 });
        if (this.t > 6.5) this.rest(0.8);
        break;
      }
      case 'over': w.over = 1; w.shake = 0.5; w.jaw = 0.5 + 0.4 * Math.sin(this.t * 9); w.lookY = Math.sin(this.t * 5) * 0.6; w.tail = 1; this.held(dt); break;
      case 'stuck': this.held(dt); break;
      case 'free': w.shake = 1; w.lookY = Math.sin(this.t * 14) * 0.6; w.ears = 1; if (this.t > 1) this.rest(0.6); break;
      case 'hurt': { // it bucks, the box flies, something rattles in there
        w.shake = 1; w.ears = 1; w.jaw = 0.8; w.lookY = Math.sin(this.t * 10) * 0.7; w.crouch = 0.4 + 0.4 * Math.sin(this.t * 8);
        if (this.t - dt <= 0) run.sfx('roar', this.at());
        c.pos.x = damp(c.pos.x, NEST.x, 1.6, dt); c.pos.z = damp(c.pos.z, NEST.z - 6, 1.6, dt);
        if (this.t > 1.3 && !this.shown) { this.shown = true; this.scene(); }
        if (this.t > 2) { this.helpers = 2; this.shown = false; this.bag = []; this.fresh = true; this.rest(1.7); }
        break;
      }
      case 'wind down': { // slower, and slower
        const k = clamp01(this.t / 4.2);
        c.pos.x = damp(c.pos.x, NEST.x - 1, 1.1, dt); c.pos.z = damp(c.pos.z, NEST.z - 5, 1.1, dt);
        c.turn(Math.PI, 1.2, dt);
        w.key = 6 * (1 - k) ** 2; w.crouch = k * 0.9; w.lie = smooth((k - 0.55) * 2.4); w.lids = smooth((k - 0.4) * 1.8); w.tail = 0.4 * (1 - k); w.lookX = -0.4 * k; w.lookY = Math.sin(this.t * 3) * 0.3 * (1 - k);
        const tick = 0.18 + k * 0.75; if (Math.floor(this.t / tick) !== Math.floor((this.t - dt) / tick)) run.sfx('cog', { ...this.at(), pitch: -Math.floor(k * 9), vol: 0.8 * (1 - k * 0.5) });
        if (k >= 1) { this.enter('asleep'); run.sfx('fall', this.at()); this.fluff.group.visible = true; this.pos.x = c.pos.x; this.pos.z = c.pos.z + 3; this.fy = 1.6; this.fvy = 6; this.fx = 0; }
        break;
      }
      case 'asleep': {
        w.lie = 1; w.lids = 1; w.crouch = 0.6; w.tail = 0; w.key = 0; w.hatch = 1; w.lookX = -0.3;
        if (this.won) { w.lids = 0.75 + 0.2 * Math.sin(this.t * 0.9); w.hatch = 0; w.key = 0.8; if (this.t % 3.2 < dt) run.sfx('warnPurr', { ...this.at(), vol: 0.35, pitch: -2 }); }
        break;
      }
    }
    this.spotAt.x = c.pos.x; this.spotAt.z = c.pos.z; this.knock(dt);
    // nobody stands inside it (small, there is room between its legs)
    if (d < 2.7 && !p.dead && !this.sizes.small && this.state !== 'over' && this.state !== 'leap' && this.state !== 'under' && p.pos.y < F + 4 && c.pos.y < F + 1) { const k = (2.7 - d) * 40 * dt / (d || 1); p.vel.x += (p.pos.x - c.pos.x) * k; p.vel.z += (p.pos.z - c.pos.z) * k; }
    // wind-up beetles it shook loose
    if (this.helpers > 0 && led && this.state === 'prowl' && run.actors.count() < (run.party ? run.party.size + 1 : 2)) { this.helpers--; const u = this.ang + 2 + this.helpers, b = run.actors.add(KINDS.beetle, NEST.x + Math.sin(u) * 6, F, NEST.z + Math.cos(u) * 6); run.party?.add(b, this.preyId > 0 ? this.preyId : undefined); }
  }
  /** Out it comes. */
  private wakes(): void {
    const run = this.run; this.choose();
    this.enter('out');
    this.phase = this.cogs + 1; this.omen = 1; run.sfx('warnPurr', { ...this.at(), pitch: -3 }); run.ui.title(this.name, this.cogs === 0 ? m('You can\'t hurt it from the outside') : this.cogs === 1 ? m('It\'s soft underneath') : m('After three pounces it has to let off steam')); this.gone = run.save.bag?.metcat === 1; (run.save.bag ??= {}).metcat = 1; this.again = this.gone;
  }
  // --- its bag of blows ---
  private bag: string[] = [];
  private last = '';
  /** a stage begins with its blows in this order */
  private fresh = true;
  /** never the same twice running, and all of a stage's come round */
  private pick(): string {
    if (!this.bag.length) {
      this.bag = [['swipe', 'tail', 'leap', 'swipe', 'leap'], ['inhale', 'rear', 'tail', 'rear', 'swipe'], ['both', 'leap', 'swipe', 'both', 'leap']][Math.min(2, this.cogs)].slice();
      if (this.fresh) this.fresh = false; else for (let i = this.bag.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]]; }
      if (this.bag[0] === this.last) this.bag.push(this.bag.shift()!);
    }
    return (this.last = this.bag.shift()!);
  }
  /** the tail comes right after the breath */
  private then = false;
  private tailed(): void {
    this.enter('tail'); this.did = 'tail'; this.log.tails++; this.sign = this.band.disc(this.body.pos.x, F, this.body.pos.z, 9);
    this.run.sfx('warnWind', this.at()); this.run.blows.warn('tail', { from: this.spotAt, secs: TAIL, trick: true, hint: m('Shrink. The tail goes over your head') });
  }
  private breathe(): void { this.enter('inhale'); this.did = 'inhale'; this.log.breaths++; this.tick = 0; this.run.sfx('warnWind', { ...this.at(), pitch: -5 }); this.run.blows.warn('inhale', { from: this.spotAt, secs: 0.9, trick: true, hint: m('Stay big. Its breath only blows light things away') }); if (!this.told.has(`in${this.cogs}`)) { this.told.add(`in${this.cogs}`); this.run.ui.say(m('Stay big. Its breath only blows light things away'), 2.2); } }
  private rears(): void { this.enter('rear'); this.did = 'rear'; this.log.rears++; this.sign = this.band.disc(this.body.pos.x, F, this.body.pos.z, 7); this.run.sfx('warnPurr', this.at()); this.run.blows.warn('rear', { from: this.spotAt, secs: REAR, trick: true, hint: m('Shrink and get right under its belly') }); }
  private tick = 0;
  /** its head, for the signs (moves along) */
  private spotAt = { x: 0, y: F + 6, z: 0 };

  /** Somebody of your size grew here: under the belly it loses its feet. */
  grown(): boolean {
    if (this.cogs > 1 || (this.state !== 'rear' && this.state !== 'slam') || this.pd() > 3.1) return false;
    this.topple();
    return true;
  }
  /** Something heavy came down here. */
  fallen(x: number, z: number, far: number): boolean {
    if (!this.on || this.within || this.state === 'over' || this.state === 'stuck' || this.state === 'hurt' || this.cogs < 1 || this.cogs > 2 || far < 3.5) return false;
    if (Math.hypot(x - this.body.pos.x, z - this.body.pos.z) > 4.8) return false;
    this.topple();
    return true;
  }
  /** A toy running wild met its legs. */
  rammed(x: number, z: number): boolean {
    if (!this.on || this.within || this.busy || this.cogs > 2 || this.state === 'over' || this.state === 'stuck' || this.state === 'hurt' || this.state === 'leap' || this.state === 'out' || Math.hypot(x - this.body.pos.x, z - this.body.pos.z) > 3.3) return false;
    this.topple();
    return true;
  }
  /** Over it goes, wheels and all. */
  private topple(told = false): void {
    const c = this.body, run = this.run;
    if (!told) this.tells('kover');
    this.log.flips++; this.crate = null; this.drop(); this.then = false; this.twice = 0;
    for (const id of ['tail', 'inhale', 'rear', 'leap', 'swipe']) run.blows.off(id);
    this.enter('over');
    run.sfx('roar', { ...this.at(), pitch: 4 }); run.sfx('slam', { ...this.at(), pitch: -4 }); run.sfx('cogOut', this.at());
    run.shake(0.5, 0.3); run.punch(0.04, 8); if (!reducedMotion()) run.combat.stop = 0.16;
    this.run.level.manner.quake(c.pos.x, F, c.pos.z, 1, 5); ring(c.pos.x, F, c.pos.z, 5);
    this.sweep();
    this.hole = this.band.signs.get(SIGN.SAFE, c.pos.x, F, c.pos.z, 1, 2.6);
  }
  /** You hit a box with it looking on: it can't help itself. */
  private knock(dt: number): void {
    const p = this.run.player, c = this.body.pos;
    const now = this.run.host.input.leftDown; const press = now && !this.held1; this.held1 = now;
    if (this.lure && (this.lureT -= dt) <= 0) this.lure = null;
    if (this.lure && this.led && this.run.party && this.lurer > 0) this.preyId = this.lurer;
    const by = this.run.party ? this.prey : p;
    if (this.lure && this.led && (this.state === 'prowl' || this.state === 'stalk') && Math.hypot(by.pos.x - this.lure.x, by.pos.z - this.lure.z) < 6.5 && Math.hypot(c.x - this.lure.x, c.z - this.lure.z) > 5.6) { this.lure = null; this.log.knocks++; this.gather(true); this.sign!.x = p.pos.x; this.sign!.z = p.pos.z; return; }
    if (!press || this.cogs > 0 || this.sizes.small || p.dead) return;
    for (const k of this.crates) {
      if (k.state !== 'up' || Math.hypot(p.pos.x - k.x, p.pos.z - k.z) > 4.9) continue;
      this.run.sfx('block', { x: k.x, y: F + 2, z: k.z, pitch: -4 }); this.run.sfx('hour', { x: k.x, y: F + 2, z: k.z, pitch: -7, vol: 0.4 });
      k.mesh.rotation.z = 0.09; window.setTimeout(() => { k.mesh.rotation.z = -0.05; }, 80); window.setTimeout(() => { k.mesh.rotation.z = 0; }, 160);
      for (let i = 0; i < 10; i++) { const u = i / 10 * 6.283; particles.add({ kind: P.PUFF, x: k.x + Math.cos(u) * 2.4, y: F + 4.6, z: k.z + Math.sin(u) * 2.4, vx: Math.cos(u) * 2, vy: 1.4, vz: Math.sin(u) * 2, life: 0.6, size: 0.25, grow: 0.6, r: 0.9, g: 0.8, b: 0.6, a: 0.5, drag: 3, outT: 0.4 }); }
      if (this.led) { this.lurer = this.run.party?.me ?? 0; this.lure = k; this.lureT = 5; } else this.tells('klure', this.crates.indexOf(k), this.run.party!.me);
      this.body.want.ears = 1; // (it heard that, and comes as soon as it can)
      return;
    }
  }
  /** the box it heard, and for how long it keeps it in mind */
  private lurer = 0;
  private lure: Crate | null = null; private lureT = 0;
  private held1 = false;
  private gone = false;
  private fx = 0;

  private next(d: number): void {
    this.n++;
    let w = this.pick(); if (w === this.did) w = this.pick(); // (it leapt already, when it couldn't reach you)
    switch (w) {
      case 'leap': this.twice = this.cogs > 1 ? 2 : 0; this.gather(); break;
      case 'tail': if (d > 8) { this.want_ = 'tail'; this.enter('stalk'); } else this.tailed(); break;
      case 'rear': if (d > 5) { this.want_ = 'rear'; this.enter('stalk'); } else this.rears(); break;
      case 'inhale': this.breathe(); break;
      case 'both': this.then = true; this.breathe(); break;
      default: if (d > 7) { this.want_ = 'swipe'; this.enter('stalk'); } else this.hits();
    }
  }
  /** what has been said once already */
  private told = new Set<string>();
  /** what it did last */
  private did = '';
  /** what it creeps up for */
  private want_ = 'swipe';
  private hits(): void {
    this.run.blows.warn('swipe', { from: this.spotAt, secs: 0.85, hint: m('Dodge round behind it') });
    this.enter('swipe'); this.did = 'swipe'; this.sign = this.band.disc(this.body.pos.x, F, this.body.pos.z, 3.4); this.run.sfx('warnSweep', { ...this.at(), in: 0.1 });
  }
  private gather(quick = false): void {
    const p = this.prey.pos;
    this.drop();
    this.quick = quick || (this.cogs > 1 && this.twice < 2); this.did = 'leap';
    this.enter('gather'); this.sign = this.band.disc(p.x, F, p.z, 2.8);
    if (this.quick) this.run.sfx('warnSweep', this.at()); else this.run.sfx('warnPurr', this.at());
    this.run.blows.warn('leap', { from: this.spotAt, secs: (this.quick ? 0.85 : WARN_SECS.warnPurr) + 0.2, hint: m('Dodge out of the ring at the last moment') });
    if (this.told.size < 3 && !this.told.has('leap')) { this.told.add('leap'); this.run.ui.say(m('Dodge out of the ring at the last moment'), 1.8); }
  }
  private leaps(x: number, z: number): void {
    const c = this.body.pos, dx = x - c.x, dz = z - c.z, l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l;
    this.log.leaps++;
    let go = Math.min(l + 2.5, 24);
    this.crate = null;
    // a box on the way?
    for (const k of this.crates) {
      if (k.state !== 'up') continue;
      const s = (k.x - c.x) * ux + (k.z - c.z) * uz, off = Math.abs((k.x - c.x) * uz - (k.z - c.z) * ux);
      if (s > 2 && s < l + 6.5 && off < CATCH && (!this.crate || s < go)) { this.crate = k; go = s; }
    }
    this.from.x = c.x; this.from.z = c.z;
    if (this.crate) { const k = this.crate, a = k.x - c.x, b = k.z - c.z, m2 = Math.hypot(a, b) || 1; this.to.x = k.x - a / m2 * 5.6; this.to.z = k.z - b / m2 * 5.6; this.body.yaw = Math.atan2(-a, -b); } else {
      this.to.x = c.x + ux * go; this.to.z = c.z + uz * go;
      const r = Math.hypot(this.to.x - NEST.x, this.to.z - NEST.z); if (r > NEST.r) { this.to.x = NEST.x + (this.to.x - NEST.x) / r * NEST.r; this.to.z = NEST.z + (this.to.z - NEST.z) / r * NEST.r; }
    }
    this.enter('leap'); this.run.sfx('dive', this.at());
  }
  /** Keep off the boxes and inside the corner. */
  private clear(q: { x: number; z: number }): void {
    for (const k of this.crates) { if (k.state !== 'up') continue; const dx = q.x - k.x, dz = q.z - k.z, l = Math.hypot(dx, dz) || 1; if (l < 5.4) { q.x = k.x + dx / l * 5.4; q.z = k.z + dz / l * 5.4; } }
    const r = Math.hypot(q.x - NEST.x, q.z - NEST.z); if (r > NEST.r) { q.x = NEST.x + (q.x - NEST.x) / r * NEST.r; q.z = NEST.z + (q.z - NEST.z) / r * NEST.r; }
  }
  private touch(r: number): boolean { const p = this.run.player, c = this.body.pos; return !p.dead && Math.hypot(p.pos.x - c.x, p.pos.z - c.z) < r && p.pos.y < c.y + 5; }
  private thud(r: number): void { const c = this.body.pos; this.run.sfx('impact', { x: c.x, y: F, z: c.z, vol: 0.8 }); this.run.shake(0.35, 0.24); this.run.level.manner.quake(c.x, F, c.z, 1, r); ring(c.x, F, c.z, r); }
  private rest(s: number): void { this.drop(); this.enter('prowl'); this.wait = s; const c = this.body.pos; this.ang = Math.atan2(c.x - NEST.x, c.z - NEST.z); }

  /** Head first into the box. */
  private stick(): void {
    const k = this.crate!, c = this.body;
    this.log.stuck++;
    this.solid(k, false); k.state = 'used'; k.t = -99; k.yaw = c.yaw + Math.PI;
    this.enter('stuck'); this.thud(4); this.run.sfx('slam', { x: k.x, y: F, z: k.z, pitch: 2 });
    this.sweep();
    this.hole = this.band.signs.get(SIGN.SAFE, c.pos.x, F, c.pos.z, 1, 2.6);
  }
  /** It pulls and kicks; its keyhole breathes, and takes in what is light. */
  private held(dt: number): void {
    const c = this.body, w = c.want, p = this.run.player, long = 9.5 - this.cogs * 1.2, h = c.spot('plate', 0, 0, 0, this.hot), k = this.crate;
    if (k) { w.rear = 1; w.tail = 1; w.shake = 0.6; w.lids = 0.05; } w.key = 5;
    if (k) { k.mesh.position.set(k.x + Math.sin(this.t * 13) * 0.12, F, k.z + Math.cos(this.t * 11) * 0.12); k.mesh.rotation.y = k.yaw + Math.sin(this.t * 12) * 0.05; }
    const u = Math.atan2(h.x - c.pos.x, h.z - c.pos.z), far = this.state === 'over' ? 2.9 : 1.4, gx = h.x + Math.sin(u) * far, gz = h.z + Math.cos(u) * far; // (the ring lies where you can see it)
    if (this.hole) { this.hole.x = gx; this.hole.z = gz; this.hole.k = clamp01(this.t / long); }
    shimmer(gx, F + 0.3, gz, 1.2, dt, 34); if (Math.random() < dt * 14) particles.add({ kind: P.PIXEL, x: h.x, y: h.y, z: h.z, vx: Math.sin(u) * 1.5, vy: 0.6, vz: Math.cos(u) * 1.5, life: 0.8, size: 0.16, grow: 0.12, r: 0.9, g: 0.54, b: 0.2, a: 0.5, lit: LIT.SELF, outT: 0.5 });
    const d = Math.hypot(p.pos.x - gx, p.pos.z - gz);
    if (this.sizes.small && d < 3.1 && !p.dead) { // up it goes
      const q = 1 - Math.exp(-9 * dt);
      p.vel.x += ((h.x - p.pos.x) * 4 - p.vel.x) * q; p.vel.z += ((h.z - p.pos.z) * 4 - p.vel.z) * q; p.vel.y += ((h.y - p.pos.y) * 4 + 1.5 - p.vel.y) * q; p.clearFall(); p.untouchable = true;
      if (Math.hypot(p.pos.x - h.x, p.pos.y - h.y, p.pos.z - h.z) < 1.2) void this.go(true);
      this.t = Math.min(this.t, long - 0.5);
    } else if (!this.busy && p.untouchable && !this.sizes.held) p.untouchable = false;
    if (this.t > long && !this.busy) { if (k) { k.state = 'used'; k.t = 0; } this.run.sfx('sweep', this.at()); this.crate = null; this.drop(); this.enter('free'); }
  }

  private crateMoves(k: Crate, dt: number): void {
    if (k.state === 'up' || k.t < 0) return;
    k.t += dt;
    if (k.state === 'used') { // flattened
      const q = clamp01(k.t / 0.3); k.mesh.scale.set(1 + q * 0.25, 1 - q * 0.93, 1 + q * 0.25);
      if (q >= 1) { k.state = 'flat'; k.t = 0; }
    } else if (k.state === 'flat' && this.led && k.t > 5 && this.on && this.cogs < 1 && !this.within) {
      const p = this.run.player.pos, c = this.body.pos;
      if (Math.hypot(p.x - k.x, p.z - k.z) > 4.5 && Math.hypot(c.x - k.x, c.z - k.z) > 5.5) { k.state = 'coming'; k.t = 0; k.yaw = Math.atan2(k.x - NEST.x, k.z - NEST.z); }
    } else if (k.state === 'coming') { // another comes down from above
      if (this.inside(k)) k.t = Math.min(k.t, 0.72); // (it hangs there while you stand under it)
      const q = clamp01(k.t / 1.1); k.mesh.scale.set(1, 1, 1); k.mesh.rotation.set(0, k.yaw + (1 - q) * 2, 0); k.mesh.position.set(k.x, F + 26 * (1 - q * q), k.z);
      if (q >= 1) { this.stand(k); this.run.sfx('topple', { x: k.x, y: F, z: k.z }); this.run.level.manner.quake(k.x, F, k.z, 1, 3); ring(k.x, F, k.z, 3); }
    }
  }

  /** Another stage: what has changed is shown before it starts. */
  private shown = false;
  private scene(): void {
    const two = this.cogs === 1;
    this.run.stage({ title: two ? m('It won\'t fall for the shoeboxes any more') : m('It\'s wound far too tight'), sub: two ? m('It\'s soft underneath') : m('After three pounces it has to let off steam'), at: this.pos, face: this.body.yaw, far: 15, high: 5, look: 5, act: () => { for (const k of this.crates) if (k.state !== 'flat') { if (k.state === 'up') this.solid(k, false); k.state = 'used'; k.t = 0; } this.run.sfx('sweep', this.at()); if (!two) this.thud(6); } });
  }
  /** Hot, after three leaps. */
  private steams(): void { this.enter('steam'); this.log.steams++; this.run.sfx('warnPurr', { ...this.at(), pitch: 5 }); }
  /** What was meant for you went by: that was the right size. */
  private missed(): void { this.run.combat.dodge.graze(); }

  /** The Fluffling tumbles out, looks about, and trembles. */
  private fluffs(dt: number): void {
    const g = this.fluff.group, j = this.fluff.joints, p = this.run.player.pos;
    this.fx += dt;
    const t = this.fx, k = clamp01(t / 1.5), c = this.body.pos;
    this.fvy -= 22 * dt; this.fy += this.fvy * dt; if (this.fy < 0) { this.fy = 0; if (Math.abs(this.fvy) > 2) { this.fvy *= -0.55; this.run.sfx('hit', { pitch: 7, vol: 0.4 }); } else this.fvy = 0; }
    this.pos.x = c.x; this.pos.z = c.z + 3 + 5.5 * smoother(k); this.pos.y = F + this.fy;
    g.position.set(this.pos.x, this.pos.y, this.pos.z);
    j.body.rotation.x = k < 1 ? t * 9 : damp(j.body.rotation.x % 6.283, 0, 10, dt);
    if (k >= 1 && this.fvy === 0 && !this.spent && t > 2.1) { this.spent = true; this.run.sfx('title', { vol: 0.4 }); }
    g.rotation.y = k < 1 ? 0 : damp(g.rotation.y, Math.atan2(this.pos.x - p.x, this.pos.z - p.z), 5, dt);
    j.body.scale.setScalar(1 + (this.spent ? Math.sin(t * 34) * 0.02 : 0));
  }

  // --- for the seal --------------------------------------------------------------------------------------------------

  sealed(): void { this.fluff.group.visible = false; this.won = true; this.enter('asleep'); }
  dispose(): void {
    this.body.dispose(); this.works.dispose(); this.run.scene.remove(this.fluff.group); for (const x of this.fluff.mats) x.dispose();
    for (const c of this.crates) { this.run.scene.remove(c.mesh); c.mesh.geometry.dispose(); }
  }
}
