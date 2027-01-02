// The Living Scroll: a painting you walk through from the side, right to left.
// Only what has colour is there. The ability throws ink ahead of you; what it
// reaches takes its colour: boats, bridges, vines, streams, lanterns. What
// lives here goes stiff in it. The land is in scroll.ts, the look in wash.ts,
// strokes.ts and scene.ts; here is what happens as you go.

import { M } from '../../engine/gfx/Marks';
import { Brushwork, INK, drops } from './manner';
import * as THREE from 'three';
import { damp } from '../../engine/ease';
import { LIT, P, particles } from '../../engine/gfx/Particles';
import { bindingFor, keyMsg } from '../../engine/Keybinds';
import { m, type Msg } from '../../i18n';
import type { Spot } from '../build';
import type { Mood } from '../audio';
import type { Actor } from '../run/Actors';
import type { Mate } from '../together/Party';
import type { RiftBoss } from '../run/Boss';
import { OUT } from '../run/Guide';
import { Level, type Air, type Cue, type Goal, type Part } from '../run/Level';
import type { Run } from '../run/Run';
import { RiftUI } from '../run/UI';
import type { Shot } from '../run/View';
import { Blank } from './blank';
import { bankInk } from './blankMap';
import { Blots } from './blots';
import { Colour } from './colour';
import { Deep } from './deep';
import { Dragon } from './dragon';
import { Flight } from './flight';
import { Drink, THING, type Inked } from './drink';
import { Carps } from './carps';
import { Garden } from './garden';
import { Leap } from './leap';
import { Moon } from './moon';
import { E } from '../../echoes/ids';
import { CLOAK } from '../../gear/data';
import { wears } from '../../gear/Gear';
import { I } from '../../engine/Blocks';
import { roam, type Dweller } from '../home/Life';
import { field, hold, KINDS, splash } from './foes';
import { inkCast } from './folk';
import { FULL, Pot } from './hud';
import type { Cast } from '../folk/cast';
import { Pieces, type Live } from './pieces';
import { InkScene } from './scene';
import { InkShare } from './share';
import { K } from './ids';
import { COURT, sheet, uOf, WALK, wx, type Group } from './scroll';

const PAPER = new THREE.Color(0.835, 0.765, 0.625);
const SIDE: Shot = { kind: 'side', yaw: 0, on: { x: 0, z: WALK }, dist: 18.5, lift: 2.6, fov: 38, wide: 17 };
/** blocks before a camp at which what belongs to it is put in place: well outside the picture */
const SIGHT = 36;
/** how far one throw reaches: its middle, and round that */
const AHEAD = 4.3, RX = 5, RY = 4.3;
/** seconds for a drop to come back when there are none left */
const DRIP = 2.2;
/** this far from where a fight is, it is over */
const AWAY = 22;
/** the rain: blocks a second, and how close it may start */
const RAIN = 3.1, LEAD = 15;
/** in a fight it waits at this distance, for so long */
const WAITS = 8, PATIENT = 14;

const CALM: Partial<Mood> = { colour: 1 };
const bagOf = (run: Run): Record<string, number> => (run.save.bag ??= {});
interface Drawn { x: number; y: number; t: number }
interface Fight { g: Group; state: 'wait' | 'on' | 'done'; wave: number; t: number; /** those of this wave who are there already */ queue: number[] }

export class Ink extends Level implements Inked {
  override readonly kinds = KINDS;
  /** what friends share of it */
  private share_: InkShare | null = null;
  override get shared(): InkShare { return this.share_ ??= new InkShare(this, this.run); }
  /** a friend's dragon, sweeping through */
  guest: Flight | null = null;
  readonly manner = new Brushwork(this.run);
  override readonly paper = true;
  readonly parts: Part[] = [
    { name: m('The Ferry'), camp: 'start' }, { name: m('The Bamboo'), camp: 'camp:bamboo' }, { name: m('The Falls'), camp: 'camp:falls' },
    { name: m('The Sea of Cloud'), camp: 'camp:cloud' }, { name: m('The Dragon Gate'), camp: 'camp:gate' }, { name: m('The Ink Dragon'), camp: 'camp:dragon' },
  ];
  readonly air: Air = {
    fog: PAPER.clone(), top: PAPER.clone().multiplyScalar(1.02), low: PAPER.clone().multiplyScalar(1.01),
    ambient: new THREE.Color(0.5, 0.48, 0.44), sky: new THREE.Color(1.02, 1, 0.95),
    key: new THREE.Color(0, 0, 0), dir: new THREE.Vector3(-0.3, 0.8, 0.5).normalize(), near: 70, far: 150, open: true,
  };
  override readonly glyph = 'ink';
  override readonly par: [number, number] = [1500, 4];
  readonly sheet = sheet();
  readonly colour = new Colour();
  readonly place = new InkScene(this.run);
  readonly pieces = new Pieces(this.run, this.place, this.colour);
  readonly blots = new Blots(this.run);
  readonly garden = new Garden(this.run);
  readonly moon = new Moon(this.run, this.garden, SIDE);
  readonly leap = new Leap(this.run, this.garden, (on) => this.place.round(on), () => this.fights.some((f) => f.g.id === 'gate' && f.state === 'done'));
  readonly carps = new Carps(this.run, this.garden);
  readonly fights: Fight[] = sheet().groups.map((g) => ({ g, state: 'wait', wave: -1, t: 0, queue: [] }));
  readonly dragon: Dragon;
  override readonly feat: Flight;
  override fills(a: Actor): boolean { return a.maxHp < 9000 || !!a.n.dragon; }
  override counts(a: Actor): boolean { return !a.n.dragon && a.maxHp < 9000; }
  /** (the dragon's own way to the run) */
  get host(): Run { return this.run; }
  private pot = new Pot(this.run);
  /** how dark the edge of the paper is */
  gloom = 0;
  /** throws left, and how much of the next */
  ink = FULL;
  /** as many as go in: one more with the pedlar's pouch */
  get full(): number { return FULL + (this.run.crew?.has('had:pouch') ? 1 : 0); }
  private drip = 0;
  /** the brush is over full: the next throw is a big one */
  rich = 0;
  readonly drink = new Drink(this);
  private wait = 0;
  private fly: { u: number; y: number; t: number; x0: number; y0: number; big: number } | null = null;
  private seen = false;
  private safe: Spot | null = null;
  /** ... on a cloud: it is painted again for you */
  private perch: Live | null = null;
  private lastY = 0;
  /** seconds off the ground */
  private off = 0;
  /** what you ride on, and where each has got to */
  readonly boats: { l: Live; u: number; from: number; to: number; on: number }[];
  /** where the rain has got to, and how hard it falls */
  rain = 0;
  private rainK = 0;
  private wet = 0;
  /** seconds the fight lasts that it waits for */
  private held = 0;
  /** lanterns about to set something alight */
  private lit: { l: Live; t: number }[] = [];
  /** lowest ground anywhere near, for every 16 blocks of the way */
  private lows: number[] = [];
  private road: [number, number];
  private look_ = 0;
  /** how long you have stood before thick ink, and before a lantern shut up in it */
  private thickT = 0;
  private caseT = 0;
  /** seconds by the first lantern and by the first bent bamboo without a use for them */
  private lampT = 0; private bentT = 0;
  /** for the hints */
  readonly did = { ink: 0, held: 0, spring: 0, climb: 0, hop: 0, empty: 0, fire: 0, thick: 0, pulled: 0 };
  private near = { u: 0, y: 0 };

  constructor(run: Run) {
    super(run);
    run.host.root.classList.add('ink-rift');
    field.blots = this.blots; field.run = run;
    this.boats = this.pieces.all.filter((l) => l.p.kind === 'raft').map((l) => { const from = (l.p.u0 + l.p.u1) / 2; return { l, u: from, from, to: l.p.to + 2.5, on: 0 }; });
    const s = this.sheet;
    for (let i = 0; i * 16 < s.end + 32; i++) {
      let low = 999;
      for (let u = i * 16 - 14; u < i * 16 + 30; u++) for (let y = 150; y > 38; y--) if (s.at(u, y) && !s.at(u, y + 1)) low = Math.min(low, y);
      for (const p of s.pieces) if (p.u1 > i * 16 - 14 && p.u0 < i * 16 + 30) low = Math.min(low, p.y0);
      this.lows.push(low < 999 ? low : this.lows[i - 1] ?? 47);
    }
    this.camps = this.parts.map((q) => uOf(run.map.at(q.camp).x) - 5);
    this.road = [uOf(run.map.at('camp:cloud').x) + 5.5, s.spots.shelter[s.spots.shelter.length - 1][0]];
    this.pieces.onReal = (l) => this.became(l);
    this.pieces.inside = (l) => this.within(l);
    this.dragon = new Dragon(this); this.feat = new Flight(run);
    this.cues = [...this.hints(), ...this.moon.cues(), ...this.leap.cues()];
  }

  get lamps(): Live[] { return this.pieces.all.filter((l) => l.p.kind === 'lamp'); }
  get u(): number { return uOf(this.run.player.pos.x); }
  /** the part of the scroll you are in: past its camp, lit or not */
  override get leg(): number { return this.legOf(this.u); }
  private legOf(u: number): number { let i = this.run.part; while (i + 1 < this.parts.length && u > this.camps[i + 1]) i++; return i; }
  private camps: number[] = [];

  // --- friends ---

  /** does this game play it? */
  private mine(a: Actor): boolean { return !this.run.party || this.run.party.owns(a); }
  /** everybody who is up, you among them */
  private get here(): { x: number; y: number; z: number }[] { const q = this.run.party; return q ? q.standing().map((s) => s.p.pos) : this.run.player.dead ? [] : [this.run.player.pos]; }
  /** the others who are up */
  private get mates(): Mate[] { const q = this.run.party; return q ? [...q.mates.values()].filter((f) => f.here && !f.dead) : []; }
  /** Ink holds it: the game that plays it says so. */
  private grips(a: Actor): void { if (this.mine(a)) hold(a, this.run); else this.shared.say('hold', a.net!.id); }
  /** Only you are back at the camp; the others play on. */
  override returned(_i: number): void {
    this.ink = this.full; this.drip = 0; this.rich = 0; this.drink.stop(); this.fly = null; this.safe = this.perch = null; this.dragon.outside();
    this.run.view.set(SIDE, 0); this.run.view.cut(); this.look_ = 0;
  }
  /** (the picture of its court, or the usual one) */
  frame(court: Shot | null): void { this.run.view.set(court ?? SIDE); }

  // --- hints ----------------------------------------------------------------------------------

  /** Along the scroll to the next camp; the dragon says for itself what it wants. */
  override goal(): Goal | null {
    const run = this.run;
    if (bagOf(run).paid && run.seal.state !== 'draw' && run.seal.state !== 'shake') return { id: 'out', text: OUT, at: this.dragon.end?.at ?? run.map.at('end'), straight: true };
    const g = super.goal();
    return g && { ...g, straight: true };
  }

  private hints(): Cue[] {
    const run = this.run, p = run.player, key = RiftUI.key, jump = (): Msg => keyMsg(bindingFor('jump'));
    const light = (x: Msg, touch: boolean): Msg => { if (touch) run.ui.glow(true); return x; };
    const close = (l: Live | undefined, d = 7): boolean => !!l && this.u > l.p.u0 - d && this.u < l.p.u1 + d && Math.abs(p.pos.y - l.p.y0) < 9;
    const some = (kind: string, real: boolean, d = 6): boolean => this.pieces.all.some((l) => l.p.kind === kind && l.real === real && close(l, d));
    const on = (id: string): boolean => this.fights.some((f) => f.g.id === id && f.state === 'on');
    return [
      { id: 'ink', when: () => this.u > 10 && !run.view.moving && !this.boats[0].l.real, done: () => this.boats[0].l.real,
        text: (t) => light(t ? m('Tap the brush to throw ink and colour the drawing in') : m('Press {key} to throw ink and colour the drawing in', { key: key() }), t) },
      { id: 'board', when: () => this.boats[0].l.real && this.boats[0].on <= 0 && this.u < 20 && this.leg === 0, done: () => this.boats[0].on > 0, text: () => m('It has colour now. Step aboard') },
      { id: 'lamp', when: () => this.lampT > 9, done: () => this.lamps[0].real, text: (t) => light(m('Ink the lantern to light it. It burns the paper wall down'), t) },
      { id: 'behind', when: () => this.lamps.some((l) => l.p.name === 'yard' && !l.real) && this.leg === 0 && this.pieces.all.some((l) => l.p.kind === 'paper' && l.p.name === 'yard' && close(l, 5)), done: () => this.lamps.some((l) => l.p.name === 'yard' && l.real), text: () => m('This wall\'s lantern hangs above the previous wall') },
      { id: 'thick', when: () => this.thickT > 11, done: () => this.did.thick > 0, text: (t) => light(t ? m('It\'s only ink. Hold the brush button to soak it up') : m('It\'s only ink. Hold {key} to soak it up', { key: key() }), t) },
      { id: 'case', when: () => this.caseT > 7, done: () => this.lamps.some((l) => l.p.name === 'cave1' && l.real), text: () => m('Soak up the ink, then ink the lantern inside before it closes again') },
      { id: 'faint', when: () => run.actors.list.some((a) => a.kind.id === 'faint' && !a.dead && (a.n.dull ?? 0) > 1 && !(a.n.solid > 0)), done: () => run.actors.list.some((a) => a.kind.id === 'faint' && a.n.solid > 0), text: (t) => light(m('It\'s only lines, so you can\'t hit it. Ink it first'), t) },
      { id: 'brolly', when: () => run.actors.list.some((a) => a.kind.id === 'brolly' && !a.dead && !a.n.bare && (a.n.dull ?? 0) > 2), done: () => this.did.pulled > 0, text: (t) => light(t ? m('Ink runs off the umbrella. Hold the brush button to pull the umbrella away') : m('Ink runs off the umbrella. Hold {key} to pull the umbrella away', { key: key() }), t) },
      { id: 'draw', when: () => this.leg > 0 && this.drink.log.burst === 0 && run.actors.list.filter((a) => !a.dead && a.n.held > 0).length > 1, done: () => this.drink.log.burst > 1, text: (t) => light(t ? m('They\'re soaked. Hit them, then hold the brush button to pull all the ink out at once') : m('They\'re soaked. Hit them, then hold {key} to pull all the ink out at once', { key: key() }), t) },
      { id: 'hold', when: () => on('first') || on('row') || on('both'), done: () => this.did.held > 4, text: (t) => light(m('Ink freezes them for two seconds. Hit them then'), t) },
      { id: 'fire', when: () => on('lanterns'), done: () => this.did.fire > 0, text: (t) => light(m('There\'s a lantern over their heads. Ink it and the paper men catch fire'), t) },
      { id: 'climb', when: () => some('vine', true, 3) && this.did.climb < 1.2, done: () => this.did.climb >= 1.2, text: (t) => (t ? m('Hold the jump button to climb') : m('Hold {key} to climb', { key: jump() })) },
      { id: 'spring', when: () => this.bentT > 4 && some('spring', true, 4) && this.did.spring === 0, done: () => this.did.spring > 0, text: () => m('Jump on the bent bamboo and it throws you up') },
      { id: 'wet', when: () => this.pieces.all.some((l) => l.p.name === 'wet' && l.real && close(l, 6)), done: () => this.leg > 2, text: () => m('Colour washes off wet stone. Be quick') },
      { id: 'rain', when: () => this.rainK > 0.1, done: () => this.leg > 3, text: () => m('The ink rain is washing the path away behind you. Keep moving') },
      { id: 'carp', when: () => this.leg === 4 && some('solid', false, 5) && run.t > 1, done: () => this.did.hop > 1, text: () => m('Land on a carp\'s back to bounce up') },
      { id: 'stamp', when: () => run.actors.list.some((a) => a.kind.id === 'seal' && !a.dead && (a.n.dull ?? 0) > 1), done: () => run.actors.list.some((a) => a.kind.id === 'seal' && a.state === 'stuck'), text: (t) => light(m('Your hits bounce off. Ink it before it lands and it sticks to the ground'), t) },
      { id: 'comes', when: () => this.dragon.skippable, done: () => this.dragon.state !== 'enter', text: (t) => (t ? m('Tap to skip') : m('Attack to skip')) },
      { id: 'colour', when: () => this.dragon.fighting && this.dragon.log.caught === 0 && ['swim', 'aim', 'dive'].includes(this.dragon.state), done: () => this.dragon.log.caught > 0, text: (t) => light(m('It dives along the red line. Ink it as it passes, then hit the coloured part'), t) },
      { id: 'floor', when: () => this.dragon.fighting && this.dragon.log.gulps > 0 && this.pieces.all.some((l) => l.p.name === 'slab' && !l.real), done: () => this.dragon.log.gulps > 2, text: (t) => light(m('It\'s drinking the colour off the floor. Hit its throat, then ink the floor again'), t) },
      { id: 'eye', when: () => this.dragon.state === 'still' && this.dragon.t > 1.2, done: () => this.dragon.state !== 'still', text: (t) => light(t ? m('It has no eyes yet. Tap the brush to paint them') : m('It has no eyes yet. Press {key} to paint them', { key: key() }), t) },
      { id: 'look', when: () => this.dragon.state === 'ride' && this.dragon.t > 1.5 && this.dragon.t < 8, done: () => this.dragon.state === 'home', text: () => m('It\'s taking you back. Enjoy the view') },
      { id: 'seal', when: () => this.dragon.spent, done: () => !this.dragon.spent && !!bagOf(run).paid, text: (t) => (t ? m('Tap to throw the orb of light') : m('Attack to throw the orb of light')) },
      { id: 'out', when: () => run.seal.state === 'none' && !!bagOf(run).paid, done: () => false, text: () => m('Step into the light to leave') },
      { id: 'empty', when: () => this.did.empty > 0 && this.ink === 0, done: () => false, text: () => m('Out of ink. It refills slowly, and faster when you beat enemies') },
    ];
  }

  // --- setting up ---------------------------------------------------------------------------------

  begin(i: number): void {
    const run = this.run, at = uOf(run.map.at(this.parts[i].camp).x);
    this.colour.fill(0, 9999, 0, 200, 0);
    if (i > 0) this.colour.fill(0, Math.round(at) + 6, 0, 200, 1);
    this.pieces.reset(i, () => false);
    for (const f of this.fights) { f.state = f.g.part < i ? 'done' : 'wait'; f.wave = -1; f.t = 0; f.queue.length = 0; }
    this.blots.clear(); this.dry(0, true);
    this.ink = this.full; this.drip = 0; this.rich = 0; this.drink.stop(); this.fly = null; this.safe = this.perch = null;
    this.lit.length = 0;
    for (const b of this.boats) { const past = b.l.p.part < i; b.u = past ? b.to : b.from; b.on = 0; if (past) this.pieces.make(b.l, true); }
    this.rain = 0; this.rainK = 0;
    this.carps.begin(i);
    this.gloom = 0; this.flow_ = null;
    // the first time, the picture takes its depth away while you watch
    if (i === 0 && !this.seen) { run.view.set(null, 0); this.look_ = 0.9; } else { run.view.set(null, 0); run.view.set(SIDE, 0); run.view.cut(); this.look_ = 0; }
    this.seen = true;
    this.dragon.begin();
    if (i === 5 && this.dragon.tamed) { run.view.set(null, 0); this.colour.fill(0, 9999, 0, 200, 1); }
  }

  /** On foot past a camp: the picture stays as you made it, nothing is painted anew and the
   *  camera goes on. Only round the camp colour spreads, slowly. */
  override pass(i: number): void {
    const c = this.run.map.at(this.parts[i].camp);
    for (const f of this.fights) if (f.g.part < i && !(this.run.party && f.state === 'on')) { f.state = 'done'; f.wave = -1; f.t = 0; f.queue.length = 0; }
    this.colour.splash(uOf(c.x), c.y + 2, 13, 8, 1.8);
    this.ink = this.full; this.drip = 0;
    if (i === 5) { this.dragon.begin(); if (this.dragon.tamed) this.begin(i); }
  }
  /** the part whose camp is a good screen away */
  override get soon(): number { const u = this.u; let i = this.leg; while (i + 1 < this.parts.length && u > this.camps[i + 1] - SIGHT) i++; return i; }

  /** Is the player where thick ink wants to come back? Whoever else is there goes under in it. */
  private within(l: Live): boolean {
    const p = l.p, P = this.run.player, hits = (x: number, y: number, w: number, h: number): boolean => { const u = uOf(x); return u + w > p.u0 - 0.5 && u - w < p.u1 + 0.5 && y + h > p.y0 && y < p.y1 + 1; };
    if (!P.dead && hits(P.pos.x, P.pos.y, 0.35, 1.8)) return true;
    if (this.run.party) for (const f of this.mates) if (hits(f.pos.x, f.pos.y, 0.35, 1.8)) return true;
    for (const a of this.run.actors.list) if (!a.dead && !a.n.dragon && this.mine(a) && hits(a.pos.x, a.pos.y, a.kind.box.w / 2, a.kind.box.h)) this.run.actors.hit(a, { dmg: 30, x: a.pos.x + 1, z: WALK, push: 0, lift: 0, heavy: true, from: 'world' });
    return false;
  }
  private became(l: Live): void {
    const { p } = l;
    if (p.kind === 'lamp') { this.run.sfx('gate', { x: wx(p.u0), y: p.y0, z: 8, vol: 0.5, pitch: 5 }); this.lit.push({ l, t: p.name === 'fire' ? 0.3 : 0.45 }); } else if (p.kind === 'peach') this.fruit(l);
  }
  private fruit(l: Live): void {
    const x = wx(l.p.u0 + 1), y = l.p.y0 + 3.4;
    this.run.player.hp = Math.min(20, this.run.player.hp + 8);
    this.run.sfx('camp', { x, y, z: 8, vol: 0.5, pitch: 5 }); this.run.sfx('brush', { x, y, z: 8 });
    for (let i = 0, n = particles.amount(30); i < n; i++) particles.add({ kind: i % 3 ? P.PETAL : P.HEART, x: x + (Math.random() - 0.5) * 3, y: y + Math.random() * 1.4, z: 8 + Math.random() * 1.6, vx: (Math.random() - 0.5) * 2, vy: Math.random() * 1.4, vz: 0, life: 1.4 + Math.random(), size: 0.2, r: 0.9, g: 0.28, b: 0.4, a: 0.95, grav: 1.4, drag: 1, lit: LIT.SELF, outT: 0.5 });
  }

  // --- throwing ink ------------------------------------------------------------------------------------

  /** Beyond the scroll's left end the paper goes on (its blocks are in the land from the start, so what you build or dig there stays). */
  private blank: Blank | null = null;
  /** At home ink is for the blank paper. */
  private pour(): boolean {
    const run = this.run, p = run.player, d = p.aimDir(), y = p.pos.y + p.eyeHeight();
    if (!this.blank?.over(p.pos.x) || this.wait > 0) return false;
    const l = d.y < -0.1 ? Math.min(13, (137 - y) / d.y) : 11, h = Math.hypot(d.x, d.z) || 1, r = Math.max(8, l * (d.y < -0.1 ? h : 1));
    const x = p.pos.x + d.x / h * r, z = p.pos.z + d.z / h * r;
    this.wait = 0.5;
    run.host.renderer.triggerSwing(); run.sfx('splash');
    for (let i = 0, c = particles.amount(40); i < c; i++) { const a = Math.random() * 6.28, q = Math.sqrt(Math.random()) * 5, T = 0.25 + Math.random() * 0.25, ex = x + Math.cos(a) * q, ez = z + Math.sin(a) * q; particles.add({ kind: P.INK, x: p.pos.x, y: y - 0.3, z: p.pos.z, vx: (ex - p.pos.x) / T, vy: (137 - y) / T + 5 * T, vz: (ez - p.pos.z) / T, life: T, size: 0.211, grow: 0.099, r: 0.02, g: 0.022, b: 0.03, a: 0.92, grav: 10, lit: LIT.SELF, inT: 0, outT: 0.05 }); }
    this.blank.splash(x, z);
    return true;
  }

  override wants(): boolean {
    const p = this.run.player, d = this.run.view.pointing;
    if (this.run.home || !this.run.view.away || this.moon.in || this.ink <= 0) return false;
    const du = d ? -d.x : Math.sin(p.yaw) >= 0 ? 1 : -1, dy = d ? d.y : 0.12;
    return this.pieces.wants(this.u + du * AHEAD, p.pos.y + 1 + dy * AHEAD, RX, RY);
  }
  override ability(): boolean {
    if (this.run.home) return this.blank?.over(this.run.player.pos.x) ? this.pour() : this.deep!.paint();
    const run = this.run, p = run.player, eye = this.dragon.stroke();
    if (eye !== null) return eye;
    if (run.view.moving || !run.view.away || this.moon.in) return false; // (no ink in the garden: there is nothing to draw in)
    this.drink.press();
    if (this.wait > 0) return false;
    if (this.ink <= 0) { this.did.empty++; run.sfx('flipDud'); return false; }
    this.ink--; this.wait = 0.26; this.did.ink++;
    if (this.ink === 0) this.drip = 0;
    const u = this.u, y = p.pos.y + 1, face = Math.sin(p.yaw) >= 0 ? 1 : -1, n = this.near;
    let du = face, dy = 0.12, far = AHEAD;
    const seen = run.view.pointing;
    if (seen) { du = -seen.x; dy = seen.y; } else if (this.dragon.nearest(p.pos.x, y, n)) { const l = Math.hypot(n.u - u, n.y - y) || 1; du = (n.u - u) / l; dy = (n.y - y) / l; far = Math.min(5.6, l); } else {
      // somebody close by, else the nearest drawing, else straight ahead
      let best: Actor | null = null, d = 7;
      for (const a of run.actors.list) { if (a.dead || a.stun > 0.4 || a.n.ink > 0 || a.n.dragon || this.pieces.walled(u, uOf(a.pos.x), p.pos.y)) continue; const e = Math.hypot(a.pos.x - p.pos.x, a.my - y) + ((uOf(a.pos.x) - u) * face < 0 ? 3 : 0); if (e < d) { d = e; best = a; } }
      let line = this.pieces.target(u, y - 0.8, face, 9.5, n) as unknown, dl = line ? Math.hypot(n.u - u, n.y - y) : 99;
      // (people who are still a drawing count as one)
      const who = this.run.crew.target(p.pos.x, y, Math.min(9.5, dl + 1.5));
      if (who) { line = who; n.u = uOf(who.x); n.y = who.y; dl = Math.hypot(n.u - u, n.y - y); }
      if (best && (d < 5 || !line || dl > 7)) { n.u = uOf(best.pos.x) + face * 0.8; n.y = best.my; } else if (!line) { n.u = u + face * 6; n.y = y; }
      const l = Math.hypot(n.u - u, n.y - y) || 1;
      du = (n.u - u) / l; dy = (n.y - y) / l; far = Math.max(3.2, Math.min(5.6, l));
    }
    this.fly = { u: u + du * far, y: y + dy * far, t: 0, x0: p.pos.x, y0: y + 0.2, big: this.rich };
    this.rich = 0;
    run.host.renderer.triggerSwing();
    run.sfx('splash');
    // the ink on its way: a sheet of drops
    const tx = wx(this.fly.u), ty = this.fly.y;
    for (let i = 0, c = particles.amount(34); i < c; i++) {
      const a = Math.random() * 6.28, q = Math.sqrt(Math.random()), T = 0.2 + Math.random() * 0.2, ex = tx + Math.cos(a) * q * RX * 0.85, ey = ty + Math.sin(a) * q * RY * 0.85;
      particles.add({ kind: P.INK, x: p.pos.x, y: y + 0.2, z: 8.6 + Math.random() * 1.6, vx: (ex - p.pos.x) / T, vy: (ey - y) / T + 5 * T, vz: 0, life: T, size: 0.186, grow: (0.14 + Math.random() * 0.25) * 0.62, r: 0.02, g: 0.022, b: 0.03, a: 0.92, grav: 10, lit: LIT.SELF, inT: 0, outT: 0.05 });
    }
    return true;
  }
  override get charged(): boolean { return this.ink > 0; }
  override get cast(): Cast { return inkCast; }
  override daub(x: number, y: number): boolean { this.land(uOf(x), y); return true; }
  /** ... and what it leaves can be stood on for a few seconds, if it runs level. */
  override line(x: number, y: number, z: number, d: { x: number; y: number; z: number }, l: number): void {
    super.line(x, y, z, d, l);
    if (!this.run.view.away || Math.abs(d.y) > 0.55) return;
    const w = this.run.world, p = this.run.player, s = d.x < 0 ? -1 : 1, y0 = Math.floor(p.pos.y + 0.05) - 1, x0 = Math.floor(x);
    for (let i = 1; i <= Math.min(7, l); i++) {
      const X = x0 + s * i, Y = y0 + Math.round(d.y * i * 0.9);
      if (w.getBlock(X, Y, 8) || w.getBlock(X, Y + 1, 8)) { if (i > 2) break; continue; }
      const c: Drawn = { x: X, y: Y, t: 4.2 + i * 0.12 };
      this.draws(c);
    }
    if (this.run.party && this.drawn.length) this.shared.say('line', this.drawn.filter((c) => c.t > 4).map((c) => [c.x, c.y, Math.round(c.t * 10) / 10]));
  }
  draws(c: Drawn): void { for (let q = 7; q <= 9; q++) this.run.world.setBlock(c.x, c.y, q, K.SLATE); this.drawn.push(c); }
  /** what the brush has drawn and will run off again */
  private drawn: Drawn[] = [];
  private dry(dt: number, all = false): void {
    for (let i = this.drawn.length - 1; i >= 0; i--) {
      const c = this.drawn[i];
      if (!all && (c.t -= dt) > 0) { if (c.t < 1 && Math.random() < dt * 8) particles.add({ kind: P.INK, x: c.x + Math.random(), y: c.y, z: 9.6, vx: 0, vy: -1, life: 0.6, size: 0.099, grow: 0.031, r: 0.02, g: 0.022, b: 0.03, a: 0.9, grav: 8, lit: LIT.SELF, outT: 0.2 }); continue; }
      // (something real stands there by now: that stays)
      const u = Math.floor(uOf(c.x + 0.5)), kept = this.pieces.all.some((l) => { if (!l.real || l.gone || u < l.p.u0 || u > l.p.u1 || c.y < l.p.y0 || c.y > l.p.y1) return false; for (let i = 0; i < l.p.cells.length; i += 3) if (l.p.cells[i] === u && l.p.cells[i + 1] === c.y) return true; return false; });
      if (!kept) for (let q = 7; q <= 9; q++) if (this.run.world.getBlock(c.x, c.y, q) === K.SLATE) this.run.world.setBlock(c.x, c.y, q, 0);
      this.drawn.splice(i, 1);
    }
  }
  override gust(x: number, y: number, _z: number, d: { x: number }, reach: number): void { this.blots.blow(x, y, d.x < 0 ? -1 : 1, reach); }

  /** It comes down: what is there takes its colour, who is there is held. */
  land(u: number, y: number, big = 0, yours = true): void {
    if (yours) this.shared.say('ink', Math.round(u * 100) / 100, Math.round(y * 100) / 100, big);
    const run = this.run, RX = big ? 8.4 : 5, RY = big ? 6.2 : 4.3;
    if (big) { if (yours) run.shake(0.3, 0.16); run.sfx('slam', { vol: 0.6, pitch: -2 }); splash(wx(u), y, 30); }
    this.colour.splash(u, y, RX, RY);
    this.pieces.ink(u, y, RX, RY);
    if (yours) this.dragon.inked(wx(u), y, RX, RY);
    run.crew.reach(wx(u), y, RX, RY);
    let n = 0;
    for (const a of run.actors.list) {
      if (a.dead || a.n.dragon) continue;
      const x = (uOf(a.pos.x) - u) / (RX + a.kind.box.w / 2), e = (a.my - y) / (RY + a.kind.box.h / 2);
      if (x * x + e * e < 1) { n++; if (!this.mine(a)) continue; hold(a, run); if (big && a.n.held > 0) { a.n.marks = 1; run.actors.hit(a, { dmg: 6, x: wx(u), z: WALK, push: 2, lift: 0, heavy: false, from: 'world' }); } }
    }
    if (yours) this.did.held += n;
    if (n > 1 && yours) run.shake(0.12, 0.05);
    const X = wx(u);
    for (let i = 0, c = particles.amount(12); i < c; i++) particles.add({ kind: P.INK, x: X + (Math.random() - 0.5) * RX * 1.7, y: y + (Math.random() - 0.3) * RY, z: 10.2, vx: 0, vy: -1 - Math.random() * 2, life: 0.5 + Math.random() * 0.5, size: 0.074, grow: 0.031, r: 0.02, g: 0.022, b: 0.03, a: 0.8, grav: 6, lit: LIT.SELF, outT: 0.3 });
  }

  /** Right after a throw a blow reaches as far as the ink: everyone it holds takes it. */
  override follow(d: { x: number; y: number; z: number }, _counter: boolean, hit: (a: Actor, times: number, push: number, lift: number) => boolean): boolean {
    const run = this.run, p = run.player, y = p.pos.y + 1, s = d.x < 0 ? -1 : 1, list = run.actors.list.filter((a) => !a.dead && !a.n.dragon && a.n.held > 0 && (a.pos.x - p.pos.x) * s > -1 && Math.abs(a.pos.x - p.pos.x) < 7.5 && Math.abs(a.my - y) < 3.4);
    if (!list.length) return false;
    run.host.renderer.triggerSwing(); run.sfx('sweep', { pitch: 2 });
    this.manner.marks.add({ kind: M.CUT, x: p.pos.x + s * 3.9, y: y - 0.1, z: 10.25, dx: s, dy: 0.02, w: 7.4, h: 1.7, bend: 0.4 * s, life: 0.42, color: INK, a: 0.95, dry: 0.5 }); drops(p.pos.x + s * 5, y, 10, s * 8, 2, 2);
    for (const a of list) { hit(a, 1.15, 0.5, 2.5); if (!a.dead) { a.stun = Math.max(a.stun, 1.2); a.n.held = Math.max(a.n.held, 1.2); } }
    return true;
  }

  override beaten(a: Actor): void {
    // full of ink when it goes: that splashes whoever stands beside it, and so on
    if (a.n.held > 0 && !a.n.popped) {
      let n = 0;
      for (const o of this.run.actors.list) if (o !== a && !o.dead && !o.n.dragon && !(o.n.held > 0) && Math.hypot(o.pos.x - a.pos.x, o.my - a.my) < 3.4) { this.grips(o); n++; }
      if (n) { this.run.sfx('splash', { x: a.pos.x, y: a.my, z: WALK, vol: 0.6 }); splash(a.pos.x, a.my, 14); this.did.held += n; }
    }
    if (this.ink < this.full) this.ink++;
    splash(a.pos.x, a.my, 8);
    // where it fell, the paper keeps a little colour
    this.colour.splash(uOf(a.pos.x), a.my, 1.8, 1.4, 0.2);
  }

  // --- each frame -----------------------------------------------------------------------------------------

  update(dt: number, real: number): void {
    const run = this.run, p = run.player;
    if (this.look_ > 0 && (this.look_ -= real) <= 0) run.view.set(SIDE);
    // a jump can be steered: most of what you land on is small
    if (!p.onGround && !p.onLadder && run.view.away && !this.moon.in && !this.run.combat.slam) { const w = run.view.push; p.vel.x = damp(p.vel.x, w * 6.5, Math.abs(w) > 0.2 ? 5 : 3.5, dt); }
    // ... and still made a moment after running off an edge
    const jump = run.host.input.held('jump');
    this.off = p.onGround || p.onLadder ? 0 : this.off + dt;
    if (jump && this.off > 0 && this.off < 0.11 && p.vel.y <= 0 && !p.dead) { p.vel.y = 8.9; this.off = 1; }
    p.clearFall(); // nobody is hurt by falling in a painting
    this.wait = Math.max(0, this.wait - real);
    if (this.fly && (this.fly.t += real) > 0.13) { const f = this.fly; this.fly = null; this.land(f.u, f.y, f.big); }
    if (this.ink < (this.dragon.fighting ? 3 : 2)) { this.drip += real / (this.ink ? DRIP * 1.7 : DRIP); if (this.drip >= 1) { this.ink++; this.drip = 0; } }
    for (let i = this.lit.length - 1; i >= 0; i--) {
      const { l } = this.lit[i];
      if ((this.lit[i].t -= real) > 0) continue;
      this.lit.splice(i, 1);
      if (l.p.name === 'fire') this.fire(l); else for (const q of this.pieces.all) if (q.p.kind === 'paper' && q.p.name === l.p.name) { this.pieces.burn(q); this.scorch(q); }
    }
    this.drink.update(real);
    if (!this.lamps[0].real && this.lamps.some((l) => l.p.name === 'screen' && !l.real && Math.abs((l.p.u0 + l.p.u1) / 2 - this.u) < 9)) this.lampT += dt;
    if (this.did.spring === 0 && this.pieces.all.some((l) => l.p.kind === 'spring' && l.real && Math.abs((l.p.u0 + l.p.u1) / 2 - this.u) < 4)) this.bentT += dt;
    if (this.did.thick < 1 || this.leg === 2) { let a = false, c = false; for (const l of this.pieces.all) if (l.p.kind === 'ink' && l.real && Math.abs((l.p.u0 + l.p.u1) / 2 - this.u) < 6 && Math.abs(l.p.y0 - p.pos.y) < 6) { a = true; if (l.p.name === 'case') c = true; } this.thickT = a ? this.thickT + real : 0; this.caseT = c ? this.caseT + real : 0; }
    this.ferry(dt);
    this.lifts(real);
    this.dry(dt);
    this.fighting(dt);
    this.pieces.update(dt, real);
    this.raining(dt);
    this.carps.update(dt, this); this.moon.update(dt, real); this.leap.update(dt, real); this.garden.update(dt);
    this.blots.update(dt);
    if (this.soon === 5 && this.leg < 5) this.dragon.floor(); // (its floor is there before you see it)
    this.dragon.update(dt, real);
    if (this.guest?.out && !this.guest.update(dt)) this.guest.stop();
    this.flowing(real);
    this.pot.gloom(this.gloom);
    this.air.open = run.view.away;
    this.colour.update(real);
    this.place.update(real, Math.min(1, this.shareK * 1.5));
    this.pot.update(real, this.ink, this.drip, run.host.playing() && run.view.away && !p.dead, this.full, this.rich > 0);
    if ((this.shareT -= real) < 0) { this.shareT = 0.3; this.shareNow = this.colour.share(this.u, p.pos.y); }
    this.shareK = damp(this.shareK, this.shareNow, 1.2, real);
    // solid ground under you, or a cloud you painted: where you are put back after a fall
    const u = Math.floor(this.u + 0.5), y = Math.round(p.pos.y);
    if (p.onGround && !this.moon.in && Math.abs(p.pos.y - y) < 0.05) {
      if (sheet().at(u, y - 1) && sheet().at(u + 1, y - 1) && sheet().at(u - 1, y - 1)) { this.safe = { x: wx(u), y, z: WALK, yaw: Math.PI / 2 }; this.perch = null; }
      else if (!this.dragon.fighting) {
        const l = this.pieces.all.find((q) => q.real && q.p.kind === 'cloud' && !q.p.fade && q.p.y1 === y - 1 && u > q.p.u0 && u < q.p.u1);
        if (l) { this.safe = { x: wx(l.p.u0 + 1.5), y, z: WALK, yaw: Math.PI / 2 }; this.perch = l; }
      }
    }
    this.lastY = p.pos.y;
  }
  private shareT = 0;
  private shareNow = 0;
  private shareK = 0;

  // --- your own ----------------------------------------------------------------------------------------

  private deep: Deep | null = null;

  /** The dragon is awake: the picture has depth, and everything in it is there. */
  override home(): void {
    const a = this.air;
    this.colour.full(); this.garden.rest(); this.place.deepen(); this.carps.begin(-1);
    for (const l of this.pieces.all) { if (l.p.kind === 'paper' || l.p.kind === 'ink') l.gone = true; else { l.real = l.keep = true; l.rows = 999; if (l.p.kind === 'flow') this.place.setFlow(l.p, 1); } }
    // morning: mist in the valleys, a low sun
    a.fog.setRGB(0.86, 0.8, 0.67); a.top.setRGB(0.62, 0.74, 0.76); a.low.setRGB(0.88, 0.82, 0.69);
    a.ambient.setRGB(0.36, 0.37, 0.38); a.sky.setRGB(0.74, 0.78, 0.76); a.key.setRGB(0.92, 0.74, 0.5); a.dir.set(-0.62, 0.52, -0.42).normalize();
    a.near = 46; a.far = 150; a.open = false;
    this.deep = new Deep(this.run, SIDE);
    this.cues = this.deep.cues();
    this.pieces.settled = true;
    for (const f of this.fights) f.state = 'done';
    this.blank = new Blank(this.run);
  }
  override dwellers(): Dweller[] {
    return [{ kind: roam(KINDS.man, { hp: 16, dmg: 3, reach: 1.7, speed: 3.4 }), drop: [[K.PAPER, 2, 0.7], [I.INK_SAC, 1, 0.35]] }, { kind: roam(KINDS.imp, { hp: 10, dmg: 2, reach: 1.5, speed: 4.6, wind: 0.45 }), drop: [[I.INK_SAC, 2, 0.6]] }];
  }
  override dwell(dt: number): void {
    const p = this.run.player, d = this.deep!;
    d.update(dt); this.wait = Math.max(0, this.wait - dt); this.blank?.update(dt);
    if (d.flat && !p.onGround && !p.onLadder) p.vel.x = damp(p.vel.x, this.run.view.push * 6.5, Math.abs(this.run.view.push) > 0.2 ? 5 : 3.5, dt);
    if (d.flat) p.clearFall();
    if (Math.abs(p.pos.z - WALK) < 2 && !p.dead) { this.ferry(dt); this.lifts(dt); } else for (const b of this.boats) this.place.boats[b.l.p.name].at.position.set(wx(b.u), b.l.p.y1 + 0.55, WALK);
    this.colour.update(dt); this.place.update(dt, 1);
    if (p.onGround && Math.abs(p.pos.z - WALK) < 1.6) { const u = Math.floor(this.u + 0.5), y = Math.round(p.pos.y); if (Math.abs(p.pos.y - y) < 0.05 && this.run.world.isSolidAt(Math.floor(p.pos.x), y - 1, 8) && this.sheet.at(u, y - 1)) this.safe = { x: wx(u), y, z: WALK, yaw: Math.PI / 2 }; } else if (p.onGround) this.safe = null;
    this.lastY = p.pos.y;
  }

  /** What a friend's game says of a boat: over to that, softly. */
  readonly led: number[] = [];
  /** Is a friend on it? */
  private aboard(b: Ink['boats'][0], deck: number): boolean { return this.mates.some((f) => Math.abs(uOf(f.pos.x) - b.u) < 3.9 && Math.abs(f.pos.y - deck) < 0.8 && f.vel.y < 4); }
  /** which of them you are on (-1: none) */
  riding = -1;

  /** Boats: they go when you are on them, wait when you are not, and come back if they left without you. */
  private ferry(dt: number): void {
    const p = this.run.player, t = this.run.t, with_ = !!this.run.party;
    this.riding = -1;
    for (const [i, b] of this.boats.entries()) {
      const { p: q } = b.l, deck = q.y1 + 0.55 + Math.sin(t * 1.7) * 0.05, at = this.place.boats[q.name].at;
      at.position.set(wx(b.u), deck, WALK); at.rotation.z = Math.sin(t * 1.3) * 0.02;
      at.visible = Math.abs(this.u - b.u) < 60;
      if (!b.l.real || (!at.visible && !with_)) continue;
      const on = Math.abs(this.u - b.u) < 3.9 && p.vel.y <= 0.01 && p.pos.y > deck - 0.7 && p.pos.y - (this.lastY > deck - 0.01 ? 0 : 0.1) <= deck + 0.02;
      let v = 0;
      if (on) this.riding = i;
      if (on) { p.pos.y = deck; p.vel.y = 0; p.onGround = true; b.on = 0.5; if (b.u < b.to) v = q.speed; } else if (with_ && this.aboard(b, deck)) { b.on = 0.5; if (b.u < b.to) v = q.speed; } else {
        b.on -= dt;
        if (b.on < -2.5 && with_) { const us = this.here.map((w) => uOf(w.x)); v = us.some((w) => w < b.u - 4 && w > b.u - 70) && b.u > b.from ? -6 : us.some((w) => w > b.u + 4) && b.u < b.to ? 6 : 0; } else if (b.on < -2.5) v = this.u < b.u - 4 && b.u > b.from ? -6 : this.u > b.u + 4 && b.u < b.to ? 6 : 0;
      }
      const was = b.u;
      let more = 0; if (this.led[i]) { more = this.led[i] * Math.min(1, dt * 5); this.led[i] -= more; }
      b.u = Math.max(b.from, Math.min(b.to, b.u + v * dt + more));
      if (on) {
        p.pos.x -= b.u - was;
        // (its ends hold you while it is out on the water)
        const o = this.u - b.u;
        if (b.u > b.from + 0.3 && b.u < b.to - 0.05 && Math.abs(o) > 3) { p.pos.x = wx(b.u + Math.sign(o) * 3); p.vel.x = 0; }
      }
      // a knock doesn't put you overboard; only you do
      const o = this.u - b.u, lean = -this.run.view.push;
      if (!on && b.on > 0 && b.u > b.from + 0.3 && b.u < b.to - 0.3 && Math.abs(o) > 3.2 && Math.abs(o) < 4.5 && lean * o <= 0.1) { p.pos.x = wx(b.u + Math.sign(o) * 3.2); p.vel.x = 0; }
      if (v && Math.random() < dt * 14) particles.add({ kind: P.INK, x: wx(b.u) + 3 * Math.sign(v), y: q.y1 + 0.1, z: 9 + Math.random() * 1.5, vx: 1, vy: 0.6, life: 0.7, size: 0.13, grow: 0.05, r: 0.07, g: 0.26, b: 0.36, a: 0.6, grav: 5, lit: LIT.SELF, outT: 0.4 });
    }
  }

  /** A lantern lit over their heads: whatever is paper below it goes up. */
  private fire(l: Live): void {
    const run = this.run, x = wx(l.p.u0), y = l.p.y0;
    run.sfx('slam', { x, y, z: WALK, vol: 0.6, pitch: 2 }); run.shake(0.2, 0.1);
    for (let i = 0, n = particles.amount(46); i < n; i++) { const u = Math.random() * Math.PI, v = 3 + Math.random() * 6; particles.add({ kind: P.INK, x: x + (Math.random() - 0.5), y: y + 0.2, z: 8 + Math.random() * 2.4, vx: Math.cos(u) * v, vy: -Math.sin(u) * v * 0.9, life: 0.35 + Math.random() * 0.4, size: 0.372, grow: 0.093, r: 0.5, g: 0.05 + Math.random() * 0.16, b: 0.02, a: 0.9, lit: LIT.SELF, drag: 1.5, outT: 0.3 }); }
    this.manner.marks.add({ kind: M.WASH, x, y: y - 2, z: 7.05, dx: 1, w: 6.5, h: 5, grow: 1.35, life: 0.9, color: 0xc2512c, a: 0.75 });
    for (const a of run.actors.list) if (!a.dead && Math.abs(a.pos.x - x) < 4.4 && a.my < y + 1.5 && a.my > y - 6 && this.mine(a)) run.actors.hit(a, { dmg: 14, x, z: WALK, push: 5, lift: 6, heavy: true, from: 'world' });
    this.did.fire++;
  }

  /** Whoever stands right behind a wall that goes up. */
  private scorch(q: Live): void {
    const run = this.run, x = wx(q.p.u0);
    for (const a of run.actors.list) if (!a.dead && Math.abs(a.pos.x - x) < 3.2 && Math.abs(a.pos.y - q.p.y0) < 5 && this.mine(a)) { run.actors.hit(a, { dmg: 14, x, z: WALK, push: 5, lift: 6, heavy: true, from: 'world' }); this.did.fire++; }
  }

  /** Streams that carry you up, bamboo that throws you, vines. */
  private lifts(dt: number): void {
    const p = this.run.player, u = this.u;
    if (p.onLadder) { this.did.climb += dt; if (this.run.host.input.held('forward')) p.vel.y = Math.max(p.vel.y, 3.4); }
    for (const l of this.pieces.all) {
      if (!l.real) continue;
      const q = l.p;
      if (q.kind === 'flow') {
        if (u < q.u0 - 0.75 || u > q.u1 + 0.75 || p.pos.y < q.y0 - 0.5 || p.pos.y > q.y1 + 1.5) continue;
        // up to the brim, and there it holds you till you step off
        const top = q.y1 + 1.3 - p.pos.y, v = Math.min(8.5, top * 6);
        if (p.vel.y < v) p.vel.y = damp(p.vel.y, v, 9, dt);
        if (Math.random() < dt * 30) particles.add({ kind: P.INK, x: p.pos.x + (Math.random() - 0.5), y: p.pos.y + Math.random() * 1.5, z: 9.6, vy: 5, life: 0.4, size: 0.087, grow: 0.031, r: 0.07, g: 0.26, b: 0.36, a: 0.75, lit: LIT.SELF, outT: 0.2 });
      } else if (q.kind === 'spring') {
        if (p.onGround && u > q.u0 - 0.8 && u < q.u1 + 0.8 && Math.abs(p.pos.y - q.y1 - 1) < 0.1) {
          p.vel.y = Math.sqrt(2 * 32 * q.to) + 0.4; p.onGround = false;
          this.did.spring++;
          this.run.sfx('flip', { pitch: 5, vol: 0.7 });
          for (let i = 0; i < 8; i++) particles.add({ kind: P.LEAF, x: p.pos.x + (Math.random() - 0.5) * 2, y: q.y1 + 1, z: 8 + Math.random() * 2, vx: (Math.random() - 0.5) * 4, vy: 2 + Math.random() * 4, life: 0.9, size: 0.2, r: 0.16, g: 0.4, b: 0.1, a: 1, grav: 6, drag: 1, lit: LIT.SELF, outT: 0.3 });
        }
      }
    }
  }

  /** The brush draws colour out of the drawings before it, and the dragon's breath out of the air (never out of what you stand on). */
  sip(dt: number, d: Drink, x: number, y: number): boolean {
    let any = false;
    for (const l of this.pieces.all) {
      if (!Pieces.loose(l)) continue;
      const q = l.p, u = Math.max(q.u0, Math.min(q.u1, this.u)), v = Math.max(q.y0, Math.min(q.y1 + 1, y));
      if (!d.reaches(u, v) || this.stands(l)) { l.out = Math.max(0, l.out - dt); continue; }
      any = true;
      l.out += dt / THING;
      d.stream(wx(q.u0 + Math.random() * (q.u1 - q.u0)), q.y0 + Math.random() * (q.y1 - q.y0 + 1), x, y, dt * 60);
      if (l.out < 1) continue;
      this.pieces.drain(l); this.shared.say('drain', this.pieces.all.indexOf(l));
      d.log.things++; if (q.kind === 'ink') { d.log.thick++; this.did.thick++; }
      d.gain();
      this.run.sfx('wash', { x: wx((q.u0 + q.u1) / 2), y: q.y1, z: 8.5, vol: 0.5, pitch: 4 });
    }
    return this.dragon.drink(dt, d) || any;
  }
  /** what is under your feet stays */
  private stands(l: Live): boolean {
    if (this.run.party && this.mates.some((f) => this.under(l, uOf(f.pos.x), f.pos.y, true))) return true;
    return this.under(l, this.u, this.run.player.pos.y, this.run.player.onLadder);
  }
  private under(l: Live, u: number, y: number, climbs: boolean): boolean {
    const p = { pos: { y } }, q = l.p;
    if (q.kind === 'flow' || q.kind === 'vine') return u > q.u0 - 1 && u < q.u1 + 1 && p.pos.y > q.y0 - 0.5 && p.pos.y < q.y1 + 1.5 && (q.kind === 'flow' || climbs);
    return u > q.u0 - 0.9 && u < q.u1 + 0.9 && p.pos.y > q.y1 + 0.5 && p.pos.y < q.y1 + 2.2;
  }


  // --- fights ------------------------------------------------------------------------------------------------

  private fighting(dt: number): void {
    const run = this.run, u = this.u, list = run.actors.list;
    let big: Actor | null = null;
    for (const a of list) if (a.kind.id === 'seal' && !a.dead) big = a;
    if (this.dragon.fighting && this.dragon.near) run.ui.foe(this.dragon.name, this.dragon.hp / this.dragon.maxHp); else run.ui.foe(big ? m('The Walking Seal') : null, big ? big.hp / big.maxHp : 0);
    const here = this.here, with_ = !!run.party;
    if (this.moon.in && !with_) return; // (a garden is a quiet place)
    if (with_ && !run.party!.leads) return; // (whoever leads says who comes)
    for (const f of this.fights) {
      if (f.state === 'done' || !here.length) continue;
      if (f.state === 'wait') {
        if (!here.some((w) => { const q = uOf(w.x); return f.g.part === this.legOf(q) && q >= f.g.u && q <= f.g.u1 + 6 && Math.abs(w.y - f.g.y) <= 9; })) continue;
        f.state = 'on'; f.wave = 0; f.t = 0; f.queue.length = 0;
        for (const a of list) if (!a.dead && a.n.was === this.mark(f)) this.dismiss(a); // (those left over from last time: here they come anew)
      } else if (here.every((w) => { const q = uOf(w.x); return q < Math.min(f.g.u, f.g.u0) - AWAY || q > f.g.u1 + AWAY || Math.abs(w.y - f.g.y) > AWAY; })) {
        // gone past it: it begins again for whoever comes back, and nobody of it stays behind to fill the scroll
        f.state = 'wait'; f.wave = -1; f.queue.length = 0;
        for (const a of list) if (!a.dead && a.n.group === this.mark(f)) { if (this.afar(a)) this.dismiss(a); else { run.party?.claim(a, true); a.n.group = -1; a.n.was = this.mark(f); } }
        continue;
      }
      const w = f.g.waves[f.wave];
      f.t += dt;
      let left = 0;
      w.forEach(([k, au, ay, at = 0], i) => {
        if (f.queue.includes(i)) return;
        if (f.t < 0.1 + at) { left++; return; }
        // (never more than twelve at once: then somebody from further back has to go)
        if (run.actors.count() >= (with_ ? 16 : 12)) { const o = list.find((a) => !a.dead && !a.n.dragon && a.n.group !== this.mark(f) && this.afar(a)); if (!o) { left++; return; } this.dismiss(o); }
        f.queue.push(i); this.raise(k, au, ay, f);
        if (with_ && k !== 'seal') { const e = (run.party!.size - 1) * 0.5; for (let j = Math.floor(e) + (e % 1 && i % 2 === 0 ? 1 : 0); j > 0; j--) this.raise(k, au + (j % 2 ? 0.7 : -0.7), ay, f); }
      });
      if (left) continue;
      let alive = 0;
      for (const a of list) if (!a.dead && a.n.group === this.mark(f)) alive++;
      if (alive > (f.wave < f.g.waves.length - 1 ? 1 : 0)) continue;
      if (f.wave < f.g.waves.length - 1) { f.wave++; f.t = 0; f.queue.length = 0; } else this.won(f);
    }
  }
  /** Nobody is left: what they held shut opens. */
  won(f: Fight): void {
    const run = this.run;
    f.state = 'done';
    for (const l of this.pieces.all) if (l.p.lock === f.g.id) this.pieces.burn(l);
    if (this.pieces.all.some((l) => l.p.lock === f.g.id)) { run.sfx('gate'); if (!run.player.dead) run.player.hp = Math.min(20, run.player.hp + 6); }
  }
  private mark(f: Fight): number { return f.g.waves.length * 1000 + this.fights.indexOf(f); }
  /** out of the picture, or shut off from you */
  private afar(a: Actor): boolean { return this.run.party ? this.here.every((w) => this.off_(a, w)) : this.off_(a, this.run.player.pos); }
  private off_(a: Actor, p: { x: number; y: number }): boolean { return Math.abs(a.pos.x - p.x) > 19 || Math.abs(a.my - p.y) > 14 || (Math.abs(a.pos.x - p.x) > 9 && this.pieces.walled(uOf(p.x), uOf(a.pos.x), p.y)); }
  private dismiss(a: Actor): void { if (this.run.party) { this.run.party.claim(a, true); this.run.party.gone(a); } a.dead = true; a.gone = 9; this.run.blows.off(a.kind.id, a); }
  private raise(k: Group['waves'][0][0][0], u: number, y: number, f: Fight): void {
    const run = this.run, x = wx(u), a = run.actors.add(KINDS[k], x, y + (k === 'crane' ? 0 : 0.02), WALK, 1, run.player.pos.x < x ? Math.PI / 2 : -Math.PI / 2);
    a.n.group = this.mark(f);
    if (run.party) { if (k === 'seal') a.hp = a.maxHp = Math.round(a.maxHp * (1 + 0.6 * (run.party.size - 1))); const near = run.party.standing().sort((s, t) => Math.hypot(s.p.pos.x - x, s.p.pos.y - y) - Math.hypot(t.p.pos.x - x, t.p.pos.y - y)), few = near.find((s) => !run.actors.list.some((o) => !o.dead && o.kind.speed && o.net?.owner === s.id) && Math.abs(s.p.pos.x - x) < 24) ?? near[0]; run.party.add(a, few?.id); this.shared.say('came', Math.round(x * 10) / 10, Math.round(y * 10) / 10, k === 'seal' ? 30 : 9); }
    splash(x, y, k === 'seal' ? 30 : 9);
    run.sfx('swish', { x, y, z: WALK, pitch: 2, vol: 0.5 });
  }

  // --- the rain ---------------------------------------------------------------------------------------------------

  /** Shelters: under a roof the rain stops, and starts again behind you when you leave. */
  private roof = new Set<number>();
  private raining(dt: number): void {
    const run = this.run, p = run.player, own = this.u, open = (q: number): boolean => this.legOf(q) === 3 && q > this.road[0] && q < this.road[1] && !this.sheet.spots.shelter.some((s) => q > s[0] - 0.7 && q < s[1] + 0.7);
    const mine = !p.dead && open(own);
    let u = own, on = mine;
    if (run.party) { // (it comes for whoever is last of those out in the open)
      const all = run.party.standing().map((s) => ({ id: s.id, u: uOf(s.p.pos.x) })), out = all.filter((s) => open(s.u));
      on = out.length > 0; if (on) u = Math.min(...out.map((s) => s.u));
      for (const s of out) if (this.roof.has(s.id) && s.u < this.rain + 4) this.rain = Math.min(this.rain, s.u - LEAD);
      this.roof = new Set(all.filter((s) => !open(s.u)).map((s) => s.id));
    }
    if (on && this.rainK < 0.02) this.rain = u - LEAD;
    this.rainK = damp(this.rainK, on ? 1 : 0, on ? 1.6 : 2.4, dt);
    if (on) {
      const gap = u - this.rain, fight = this.fights.some((f) => f.state === 'on');
      this.held = fight ? this.held + dt : 0;
      // it never falls far behind, and holds back a little when it has nearly got you
      if (!fight || gap > WAITS || this.held > PATIENT) this.rain += dt * (gap > 17 ? RAIN * 1.9 : gap < 4 ? RAIN * 0.5 : gap < 8 ? RAIN * 0.8 : RAIN);
    }
    this.place.setRain(this.rain, this.rainK);
    if (this.rainK < 0.4) return;
    // what it has passed is washed out
    // (not what is close to somebody in the straw cloak)
    const dry = wears(p, E.STRAW_CLOAK) ? own - CLOAK.dry : Infinity;
    this.colour.wash(this.rain - 16, Math.min(this.rain, dry), 100, 150, dt * 1.6);
    for (const l of this.pieces.all) if (l.p.u1 < dry && l.real && l.p.part === 3 && l.p.kind !== 'raft' && l.p.kind !== 'ink' && l.p.u1 < this.rain - 1 && l.p.u1 > this.rain - 40) this.pieces.unmake(l, false);
    if (own < this.rain - 0.5 && !p.dead && (mine || !run.party)) {
      this.wet += dt;
      if (this.wet > 0.8) { this.wet = 0; run.strike(2, p.pos.x + 2, p.pos.z, 2, 'Washed away by the ink rain'); run.sfx('wash', { vol: 0.6 }); }
    } else this.wet = 0.4;
  }

  // --- the rest -----------------------------------------------------------------------------------------------------

  /** Backs of carp and boats are like ground: the level says when you stand on one. */
  hopped(): void { this.did.hop++; if (this.ink < this.full) this.ink++; }

  override bounds(): [number, number] {
    if (this.deep) return [this.deep.flat ? (this.lows[Math.max(0, Math.round(this.u / 16))] ?? 60) - 14 : 30, 999];
    if (this.dragon.riding) return [-99, 999];
    if (this.dragon.state === 'home') return [34, 999];
    return [(this.lows[Math.max(0, Math.round(this.u / 16))] ?? 100) - 8, 178];
  }
  override rescue(): (Spot & { up?: 1 | -1 }) | null {
    if (this.deep) return this.safe;
    this.rainK = 0; this.ink = Math.max(this.ink, 3);
    if (this.dragon.fighting) { const l = this.pieces.named('slab')[3]; this.pieces.make(l); this.shared.say('make', this.pieces.all.indexOf(l)); return { ...this.run.map.at('eye'), up: 1 }; }
    if (this.dragon.tamed) return { ...this.run.map.at('start'), up: 1 };
    // the boat is waiting where you can get at it
    if (this.safe) for (const b of this.boats) if (uOf(this.safe.x) < b.u && !(this.run.party && this.aboard(b, b.l.p.y1 + 0.55))) { b.u = b.from; b.on = 0; this.shared.say('boat', this.boats.indexOf(b), b.u, 1); }
    if (this.perch) { this.pieces.make(this.perch, true); this.shared.say('make', this.pieces.all.indexOf(this.perch)); }
    return this.safe ? { ...this.safe, up: 1 } : null;
  }
  override mood(): Partial<Mood> { if (this.deep) return CALM; return { colour: this.dragon.phase > 0 ? this.dragon.tint : this.shareK * 1.3 }; }
  override get boss(): RiftBoss | null { return this.dragon.phase > 0 || this.dragon.omen > 0 ? this.dragon : null; }
  override pace(): number { return this.dragon.stopped ? 0 : 1; }
  override enough(): boolean { return this.dragon.skip() || this.leap.skip(); }

  // --- the end of it --------------------------------------------------------------------------------------------------

  /** Colour runs out over the whole scroll, both ways from here. */
  private flow_: { u: number; r: number } | null = null;
  flood(u: number): void { this.flow_ = { u, r: 4 }; }
  private flowing(dt: number): void {
    const f = this.flow_;
    if (!f) return;
    const was = f.r; f.r += dt * (60 + f.r * 1.6);
    for (const [a, b] of [[f.u - f.r, f.u - was + 1], [f.u + was - 1, f.u + f.r]]) this.colour.fill(Math.round(a), Math.round(b), 0, 200, 1);
    // everything that was still a line is real, a few at a time
    let n = 0;
    for (const l of this.pieces.all) if (!l.real && !l.gone && Math.abs(l.p.u0 - f.u) < f.r) { if (l.p.kind === 'paper') { this.pieces.burn(l, true); continue; } this.pieces.make(l, true); l.left = 1e9; if (++n > 2) break; }
    if (f.r > 1700 && !n) this.flow_ = null;
  }
  /** The bank you came from has room on this side too, once the picture has depth. */
  bank(): void {
    bankInk((x, y, z, id) => this.run.world.setBlock(x, y, z, id));
  }

  dispose(): void {
    this.run.host.root.classList.remove('ink-rift');
    this.colour.dispose(); this.place.dispose(); this.blots.dispose(); this.blank?.dispose(); this.carps.dispose(); this.moon.dispose(); this.garden.dispose(); this.pot.dispose(); this.dragon.dispose(); this.feat.dispose(); this.guest?.dispose(); this.deep?.dispose();
    field.blots = null; field.run = null;
  }
}
export { COURT };
