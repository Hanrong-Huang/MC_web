// The Stopped Clocktower. You climb round a hollow tower where everything is
// broken, burnt down or run out, and hold a key to run time back (time.ts). Hall,
// glasshouse, candle gallery, gear well, and at the top the great face with its
// keeper. plan.ts says where the ground is, works.ts what the contraptions do;
// here they are put in their places, with the fights and the hints, and the
// player is carried by whatever moves under the feet.

import { Chips } from '../run/Manner';
import { HALL, Plate, Shade, Weighed } from './shade';
import { m } from '../../i18n';
import type { Spot } from '../build';
import type { Actor } from '../run/Actors';
import { OUT } from '../run/Guide';
import { Level, type Air, type Flight, type Cue, type Goal, type Part } from '../run/Level';
import type { RiftBoss } from '../run/Boss';
import type { Run } from '../run/Run';
import type { Shot } from '../run/View';
import './clock.css';
import { Draw, lamps, T } from './draw';
import { clamp01 } from '../../engine/ease';
import { STILL, Stop } from './stop';
import { el } from '../../ui/dom';
import { RiftUI } from '../run/UI';
import { baseAt, CAMPS, floorAt, px, pz, R, ROUND, sOf, TOP, LAST } from './plan';
import type { Cast } from '../folk/cast';
import { RIM } from './arena';
import { clockCast } from './folk';
import { Face } from './face';
import { I } from '../../engine/Blocks';
import { roam, type Dweller } from '../home/Life';
import { CT } from './ids';
import { KINDS } from './foes';
import { Rest } from './rest';
import { Fight, type FightPlan } from './fight';
import { Pack, setPack } from './foes';
import { Candles, Flowers, Grinder, Tree } from './grow';
import { airAt, newAir, Scene } from './scene';
import { Dial, Time } from './time';
import { TowerShare } from './share';
import type { Mate } from '../together/Party';
import { Ballista, Bucket, Climb, Gate, Gong, Great, moment, Pendulum, Plates, Stones, Weight, type Top, type Work } from './works';
import { LIT, P, particles } from '../../engine/gfx/Particles';

/** what is hidden, and where: behind the door that was open an hour ago, over the tree, up the burnt candle, a seat back on the great wheel */
/** a seat that rises faster than this would swallow a jump: what is more goes along with it, up to so much */
const SWIFT = 5, LIFT = 6;
const TREATS: [number, number][] = [[-20, 14], [168, 43], [365.5, 63], [472.5, 71]];

const FIGHTS: FightPlan[] = [
  // the hall: guards. First one, to find out about its back
  { s0: 75, s1: 103.5, y: 20, par: 15, waves: [{ guard: 1 }, { guard: 2 }, { guard: 2, bow: 1 }] },
  // the glasshouse: beetles that roll the whole length
  { s0: 193.5, s1: 222, y: 41, par: 20, waves: [{ beetle: 1 }, { beetle: 1, guard: 2 }, { beetle: 2, guard: 2 }] },
  // and those who throw things
  { s0: 264.5, s1: 286.5, y: 41, par: 16, waves: [{ cuckoo: 1 }, { cuckoo: 1, guard: 2 }, { cuckoo: 2, beetle: 1, guard: 1 }] },
  // the gallery: one bowman to learn on, then more of them
  { s0: 312, s1: 336, y: 50, par: 12, waves: [{ bow: 1 }, { bow: 2, guard: 1 }] },
  { s0: 377, s1: 409, y: 56, par: 21, waves: [{ bow: 2, guard: 2 }, { bow: 2, beetle: 2 }, { cuckoo: 2, guard: 3 }] },
  { s0: 430.5, s1: 440, y: 56, waves: [{ bow: 2 }], open: true },
  // the gear well
  { s0: 500, s1: 539.5, y: 70, par: 38, waves: [{ guard: 3, beetle: 1 }, { bow: 2, guard: 3 }, { cuckoo: 2, beetle: 2 }, { bell: 1, guard: 2 }] },
  // the last of them, before it goes quiet
  { s0: 661, s1: 678, y: 89, par: 11, waves: [{ guard: 2, bow: 1 }, { cuckoo: 1, beetle: 1, guard: 2 }] },
];

/** where one contraption ends and the next begins (for the hints) */
const ROOMS = [20, 46, 62, 98, 137, 150, 161, 174, 190, 224, 262, 287, 301, 338, 372, 405, 440, 470, 497, 541, 576, 591, 601.5, 622, 655, 1e9];
/** a place to come to again: not on the brink, two steps in from it */
function inland(s: number, y: number): number {
  const firm = (q: number): boolean => Math.abs(floorAt(q, y) - y) < 1.1;
  for (let d = 0; d < 2.6; d += 0.4) for (const q of [s - d, s + d]) if (firm(q - 2) && firm(q) && firm(q + 2)) return q;
  return s;
}

export class Clock extends Level {
  readonly manner = new Chips(this.run, { cut: 0xe9e2d0, charged: 0xd9a441, counter: 0x86b7c4, bits: [0xb98a3e, 0x8a6430, 0x5b5148], dust: 0xcfc6b4, sparks: true });
  override readonly made = 'metal';
  override readonly kinds = KINDS;
  /** what friends share of it */
  private share_: TowerShare | null = null;
  override get shared(): TowerShare { return this.share_ ??= new TowerShare(this, this.run); }
  readonly parts: Part[] = [
    { name: m('The Hall'), camp: 'start' }, { name: m('The Glasshouse'), camp: 'camp:glass' }, { name: m('The Candle Gallery'), camp: 'camp:candle' }, { name: m('The Gear Well'), camp: 'camp:gear' }, { name: m('The Great Face'), camp: 'camp:face' },
  ];
  readonly air: Air = newAir();
  readonly time = new Time();
  override readonly feat = new Stop(this.run);
  readonly draw: Draw;
  readonly place: Scene;
  readonly works: Work[] = [];
  readonly gates: Gate[] = [];
  readonly fights: Fight[] = [];
  readonly pack: Pack;
  readonly shade = new Shade();
  readonly weighed: Weighed[] = [];
  /** seconds spent before each of the two doors */
  private puzzled = [0, 0];
  readonly face: Face;
  /** up on the great face, seen from above */
  high = false;
  private leaving = 0;
  /** the camp last set up */
  private was = -1;
  private grinders = [new Grinder(511, 70), new Grinder(528.5, 70)];
  private ground = 0;
  readonly gongs: Gong[] = [];
  readonly ballista = new Ballista(651.6, 89, -1);
  /** the key went down since the last frame */
  private asked = 0;
  private cold: HTMLElement;
  /** how far round the player has come */
  s = 2;
  /** what the player stands on, if it is one of ours */
  on: Top | null = null;
  private safe = { s: 2, y: 14 };
  /** seconds spent on a turn of the tower below your own: a fall, though there is a floor */
  private below = 0;
  private shot: Shot;
  private wide = false;
  private told = 0;

  constructor(run: Run) {
    super(run);
    this.draw = new Draw(run.scene);
    this.place = new Scene(run);
    this.shot = this.frame();
    this.pack = new Pack(run, this.time); setPack(run, this.pack);
    this.cold = el('div', 'clock-cold', run.host.root);
    this.face = new Face(run, this.pack, (n) => this.hearts(n));
    const face = this.face;
    Object.defineProperty(this.parts[4], 'camp', { get: () => face.camp, enumerable: true }); this.parts[4].was = ['camp:face', 'camp:dial'];
    this.hall(); this.glass(); this.candle(); this.gear();
    for (const f of FIGHTS) {
      const g: [Gate, Gate] | null = f.open ? null : [new Gate(f.s0, f.y), new Gate(f.s1, f.y)];
      if (g) this.gates.push(...g);
      const i = this.fights.length;
      this.fights.push(new Fight(f, run, this.pack, g, () => this.won(i)));
    }
    this.cues = this.hints();
  }

  /** The lens for this screen: held upright, a wider one from nearer by (the tower is only so wide). */
  private frame(): Shot {
    this.wide = this.run.host.renderer.camera.aspect < 1;
    if (this.high) return this.wide ? { kind: 'top', yaw: 0, dist: 26, pitch: -1.02, fov: 58, wide: 14 } : { kind: 'top', yaw: 0, dist: 21, pitch: -0.93, fov: 41, wide: 19 };
    return this.wide ? { kind: 'tower', x: 0, z: 0, r: R, dist: 21, lift: 2.6, rise: 2.6, fov: 64, wide: 12.5 } : { kind: 'tower', x: 0, z: 0, r: R, dist: 19.5, lift: 2.2, rise: 2.3, fov: 41, wide: 17 };
  }

  // --- what stands where ------------------------------------------------------------------

  private hall(): void {
    // the bridge: it falls before you get there
    this.works.push(new Stones(29, 41, 6, 14, 14, 1.5, 19));
    // a weight that comes down off its chain, at the foot of a wall
    this.works.push(new Weight(58.8, 1.8, 14, 20, 1.3, 46));
    // plates that come your way, and won't take you anywhere
    this.works.push(new Plates(105, 119, 20));
    // seats that all go down
    this.works.push(new Bucket(139.05, 1.75, 20, 30));
    // the door on the left at the start: a moment ago it stood open
    this.gates.push(new Gate(-8, 14, 6, new Dial(0, 1.9, 1.9), (t) => 1 - clamp01((t - 0.2) / 1.2) ** 2));
  }

  private glass(): void {
    // a door that opens for a moment when its gong is struck, too far off to reach
    const door = new Gate(173.5, 30, 6, new Dial(0, 2.4, 2.4), moment(0.1, 0.5));
    this.gates.push(door); this.gongs.push(new Gong(156.5, 30, () => { this.shared.gong(0); door.dial!.go(); this.run.sfx('gate', { x: px(173.5), y: 32, z: pz(173.5) }); }));
    this.works.push(new Tree(181.8, 30, 11));
    this.works.push(new Flowers([0, 1, 2, 3, 4, 5].map((i) => ({ s: 234.6 + i * 4.9, y: 41 + [0, 0.7, 0.2, 1, 0.5, 0][i] })), 0.52, 1.6));
    // both at once: the weight takes you up to a door that shut in the meantime
    const up = new Gate(299.2, 50, 6, new Dial(0, 3.1, 3.1), moment(0.1, 1.5));
    this.works.push(new Weight(293.9, 2.3, 41, 50, 1.5, 280));
    this.gates.push(up); this.gongs.push(new Gong(288.9, 41, () => { this.shared.gong(1); up.dial!.go(); this.run.sfx('gate', { x: px(299), y: 52, z: pz(299) }); }));
  }

  private candle(): void {
    this.works.push(new Candles([0, 1, 2, 3, 4, 5].map((i) => ({ s: 348.4 + i * 4.2, y: 51 + i, low: i ? 44.5 + i * 0.3 : 50 }))));
    this.works.push(new Candles([{ s: 373.8, y: 63, low: 56.3 }], 4, 1.6));
    this.works.push(new Plates(411, 430, 56, -3.2));
  }

  private gear(): void {
    this.works.push(new Great(488, 66, 9, 3.602, 0.4606, 4.6));
    this.works.push(new Stones(541, 558, 28, 70, 84, 1.9, 521));
    this.works.push(new Pendulum(612, 96.9, 13, 0.85));
    // the mirrors: a door for the two of you, and one that takes you both at once
    this.weighed.push(new Weighed([new Plate(583)], new Gate(590.8, 88)), new Weighed([new Plate(594), new Plate(598.8)], new Gate(600.9, 88)));
    this.gates.push(...this.weighed.map((q) => q.gate));
    // a bridge, and behind it a crossbow behind a door. Its bolts go through the bars
    this.works.push(new Stones(635, 647, 6, 89, 89, 1.5, 625));
    const door = new Gate(654.3, 89);
    this.gates.push(door); this.gongs.push(new Gong(656.8, 89, () => { this.shared.gong(2); door.want = 1; this.ballista.jammed = true; this.run.sfx('gate', { x: px(654), y: 91, z: pz(654) }); this.run.sfx('cog', { x: px(652), y: 91, z: pz(652) }); }));
    this.pack.target = (s, y) => { const g = this.gongs[2]; if (g.rung || s < g.s - 0.5 || Math.abs(y - g.y - 1.5) > 1.6) return false; g.strike(); this.run.sfx('hour', { x: px(g.s), y: g.y + 1, z: pz(g.s), pitch: 2 }); return true; };
    // the last lift, up through the hatch
    this.works.push(new Climb(LAST, 89, TOP, 2.9, 6.5));
  }

  /** Round the tower the way lies along the wall: a point a little ahead stands for it. */
  override goal(): Goal | null {
    const f = this.face, run = this.run, y = run.player.pos.y;
    if (f.state === 'won') return { id: 'out', text: OUT, at: { x: 0, y: TOP, z: -23 } };
    if (this.high) return f.state === 'wait' ? { id: 'face', text: m('Step onto the clock face'), at: { x: 0, y: TOP, z: 0 } } : null;
    if (this.fights.some((q) => q.state === 'on')) return { id: 'fight', text: m('Beat them all and the way opens') };
    const at = (s: number, h: number): { x: number; y: number; z: number } => ({ x: px(s), y: h, z: pz(s) });
    const n = run.part + 1, last = n >= CAMPS.length, end = last ? LAST : CAMPS[n][1], s = Math.min(end, this.s + 11);
    return { id: `camp${n}`, text: last ? m('Up through the hatch, onto the clock face') : m('On to: {name}', { name: this.parts[n].name }), at: at(s, last || s === end ? (last ? y : CAMPS[n][2]) : Math.max(y, baseAt(s))), left: Math.max(0, end - this.s), straight: true };
  }

  private hints(): Cue[] {
    const t = this.time, at = (a: number, b: number, y: number): boolean => this.s > a && this.s < b && Math.abs(this.run.player.pos.y - y) < 5, k = this.pack.seen;
    const wave = (i: number, n = 0): boolean => this.fights[i].state === 'on' && this.fights[i].wave >= n;
    return [
      { id: 'back', when: () => at(20, 42, 14) && t.spent < 0.9, done: () => t.spent > 1.2, text: (touch) => (touch ? m('Hold the clock button: everything around you runs back in time') : m('Hold {key}: everything around you runs back in time', { key: RiftUI.key() })) },
      { id: 'weight', when: () => at(50, 61, 14) && this.stuck > 6, done: () => this.s > 61, text: () => m('This weight fell from up there. Stand on it and hold {key}: it takes you back up', { key: RiftUI.press(m('the clock button')) }) },
      { id: 'plates', when: () => at(98, 106, 20) && this.stuck > 6, done: () => this.s > 118, text: () => m('These plates run the wrong way. Hold {key} and they run back', { key: RiftUI.press(m('the clock button')) }) },
      { id: 'gong', when: () => at(150, 174, 30), done: () => this.gongs[0].rung > 0, text: () => m('There is a gong here. Strike it') },
      { id: 'door', when: () => at(150, 174, 30) && this.gongs[0].rung > 0 && this.s > 161 && this.stuck > 6, done: () => this.s > 175, text: () => m('The door shuts before you get there? Hold {key}: it goes back to when it stood open', { key: RiftUI.press(m('the clock button')) }) },
      { id: 'tree', when: () => at(174, 190, 32) && this.stuck > 4, done: () => this.run.player.pos.y > 36, text: () => m('This stump was a great tree once. Hold {key} until it is in leaf, then climb quickly before it withers', { key: RiftUI.press(m('the clock button')) }) },
      { id: 'surf', when: () => at(224, 262, 41) && this.stuck > 5, done: () => this.s > 262, text: () => m('The flowers shut before you reach them. Hold {key}, and those that have shut open again', { key: RiftUI.press(m('the clock button')) }) },
      { id: 'both', when: () => at(287, 300, 42) && this.stuck > 9, done: () => this.s > 301, text: () => m('Strike the gong first. Then stand on the weight and hold {key}: the door and the weight go back together', { key: RiftUI.press(m('the clock button')) }) },
      { id: 'wax', when: () => at(338, 372, 51) && this.stuck > 5, done: () => this.s > 372, text: () => m('Stand on the candle stump and hold {key}: it grows tall again and lifts you up', { key: RiftUI.press(m('the clock button')) }) },
      { id: 'great', when: () => at(470, 497, 62) && this.stuck > 6, done: () => this.s > 497, text: () => m('Sit on this seat and hold {key}: the great wheel turns back and takes you up', { key: RiftUI.press(m('the clock button')) }) },
      { id: 'shade', when: () => at(576, 591, 88) && !this.weighed[0].open && this.puzzled[0] > 9, done: () => this.weighed[0].open, text: () => m('The door is open while somebody stands on the plate. Stand on it for a while, go to the door, then hold {key}: you, a moment ago, still stand there', { key: RiftUI.press(m('the clock button')) }) },
      { id: 'two', when: () => at(591, 601, 88) && !this.weighed[1].open && this.puzzled[1] > 10 && this.puzzled[1] < 26, done: () => this.weighed[1].open || this.puzzled[1] >= 26, text: () => m('Both plates have to be held down at once. You, a moment ago, can help') },
      { id: 'both2', when: () => at(591, 601, 88) && !this.weighed[1].open && this.puzzled[1] >= 26, done: () => this.weighed[1].open, text: () => m('Stand on one plate, then go to the other and hold {key}: you, a moment ago, still stand on the first', { key: RiftUI.press(m('the clock button')) }) },
      { id: 'swing', when: () => at(601.5, 622, 88) && this.stuck > 6, done: () => this.s > 622, text: () => m('This pendulum has almost stopped. Hold {key} and it swings from side to side again', { key: RiftUI.press(m('the clock button')) }) },
      { id: 'bolt', when: () => at(624, 655, 89) && this.stuck > 8 && !this.gongs[2].rung, done: () => this.gongs[2].rung > 0, text: () => m('There is a gong behind the crossbow. Let an arrow fly past you, then hold {key}: it flies back and strikes the gong', { key: RiftUI.press(m('the clock button')) }) },
      { id: 'echo', when: () => wave(0) && this.fights[0].took > 5, done: () => k.echoes > 2, text: () => m('Strike it a few times, then hold {key}: the same blows land once more', { key: RiftUI.press(m('the clock button')) }) },
      { id: 'behind', when: () => wave(0, 1) && this.fights[0].took > 14 && k.echoes > 2, done: () => k.back > 3, text: () => m('Slip past it, then hold {key}: it goes back to where it was and turns its back on you', { key: RiftUI.press(m('the clock button')) }) },
      { id: 'roll', when: () => wave(1) && this.fights[1].took > 8, done: () => k.bowled > 0 || this.fights[1].wave > 0, text: () => m('When it has rolled past you, hold {key}: it rolls back and knocks the others over', { key: RiftUI.press(m('the clock button')) }) },
      { id: 'cracker', when: () => wave(2) && this.fights[2].took > 8, done: () => k.home > 0, text: () => m('When a cracker comes at you, hold {key}: it flies back to whoever threw it', { key: RiftUI.press(m('the clock button')) }) },
      { id: 'arrow', when: () => wave(3) && this.fights[3].took > 9, done: () => k.home > 2, text: () => m('Let the arrow fly past you, then hold {key}: it flies back and hits whoever shot it', { key: RiftUI.press(m('the clock button')) }) },
      { id: 'dot', when: () => wave(4) && k.dots === 0, done: () => k.dots > 0, text: () => m('Press {key} at the very last moment before a blow lands: your sand comes back, and your next blow hits much harder', { key: RiftUI.press(m('the clock button')) }) },
      { id: 'bell', when: () => { const q = this.face.keeper; return !!q?.arena.bell && q.arena.bell.t > 1 && !q.arena.did.bell && (q.log.blows.bell ?? 0) > 1; }, done: () => (this.face.keeper?.arena.did.bell ?? 0) > 0,
        text: () => m('Hold {key} until the whole floor is back: that undoes his blow and throws him down', { key: RiftUI.press(m('the clock button')) }) },
      { id: 'seal', when: () => this.face.boss.spent, done: () => this.face.state === 'won', text: (touch) => (touch ? m('Tap to throw the orb of light') : m('Attack to throw the orb of light')) },
    ];
  }
  /** seconds since the player last got anywhere (for the hints) */
  private stuck = 0; private far = 0; private room = 0;

  // --- setting up ------------------------------------------------------------------------------

  begin(i: number): void {
    const [, s, y] = CAMPS[i];
    this.pack.clear(); this.time.stop();
    this.fights.forEach((f) => { if (f.state === 'on' || f.plan.s0 > s) f.reset(f.plan.s0 < s); else f.reset(true); });
    // (reached on foot: the hour goes on; it is where another try starts)
    const bag = this.run.save.bag ??= {}, came = this.run.view.shot?.kind === 'tower' && Math.abs(this.s - s) < 7 && Math.abs(this.run.player.pos.y - y) < 3 && i > this.was;
    for (let n = bag.grains ?? 0; n > 0 && this.time.max < 4 + (bag.grains ?? 0) / 3 - 0.01; n--) this.time.grain();
    if (!came) this.s = s;
    this.was = i; this.on = null; this.swept = -9; this.held = false; this.stuck = 0; this.far = s; this.safe = { s, y };
    for (const w of this.works) w.reset();
    for (const g of this.gates) g.dial?.reset();
    this.shade.reset(); this.puzzled = [0, 0]; if (s < HALL.s0) for (const q of this.weighed) q.reset();
    if (s < 640) { this.ballista.reset(); this.gongs[2].rung = 0; this.gates.find((g) => g.s > 654 && g.s < 655)!.want = 0; }
    this.face.begin();
    this.high = i === 4 && this.face.camp === 'camp:dial'; this.leaving = 0; this.left = false;
    if (!came) this.run.view.set(this.shot = this.frame());
    this.settle(0);
  }
  /** Only you are back at the camp. */
  override returned(i: number): void {
    const [, s, y] = CAMPS[i], was = this.high;
    this.s = s; this.on = null; this.was = i; this.swept = -9; this.held = false; this.stuck = 0; this.far = s; this.safe = { s, y }; this.time.sand = this.time.max;
    for (const f of this.fights) f.in = false;
    this.high = i === 4 && this.face.camp === 'camp:dial'; this.face.outside();
    if (was !== this.high) this.run.view.set(this.shot = this.frame());
  }
  /** On foot past a camp: the tower's works, its doors, what is in the air and the hour go
   *  on as they are. Only the fights behind you are over, and the glass is full. */
  override pass(i: number): void {
    const [, s, y] = CAMPS[i];
    for (const f of this.fights) if (f.plan.s0 < s && f.state !== 'done' && !(this.run.party && f.state === 'on')) f.reset(true);
    this.time.sand = this.time.max;
    if (this.run.party && Math.abs(this.s - s) > 9) { this.was = i; return; } // (a friend got there: you are where you are)
    this.was = i; this.swept = -9; this.held = false; this.stuck = 0; this.far = s; this.safe = { s, y }; this.puzzled = [0, 0];
    this.leaving = 0; this.left = false;
  }
  /** (tests put the player somewhere) */
  jumpTo(s: number): void { this.s = s; this.on = null; }

  // --- each frame --------------------------------------------------------------------------------

  private settle(dt: number): void {
    const { s } = this, y = this.run.player.pos.y;
    for (const w of this.works) {
      const d = w.dial;
      if (d) {
        if (!d.awake && w.wake !== undefined && s > w.wake && s < w.s1 && y > w.y0 - 2 && y < w.y1) { d.awake = true; this.shared.woke(this.works.indexOf(w)); this.run.sfx('crack', { x: px(w.s0), y, z: pz(w.s0), vol: 0.6 }); }
        d.run(this.time.step < 0 ? this.time.step * (w.heavy ?? 1) : this.time.step);
      }
      w.set(this.time, this.on ?? (w instanceof Climb ? this.rider(w) : null), dt);
      if (w.heard) { const q = w.tops[0]; this.run.sfx(w.heard, { x: px(q.s), y: q.y, z: pz(q.s), vol: w.heard === 'slam' ? 1 : 0.35, pitch: w.heard === 'slam' ? -3 : 0 }); if (w.heard === 'slam' && Math.abs(q.s - s) < 20) this.run.shake(0.35, 0.2); }
    }
    for (const g of this.gates) g.dial?.run(this.time.step);
  }

  /** (the last lift goes for a friend as well) */
  private rider(w: Climb): Top | null { const t = w.tops[0]; return this.mates.some((f) => Math.abs(f.pos.y - t.y) < 1.2 && Math.abs(sOf(f.pos.x, f.pos.z, t.s) - t.s) < t.w + 0.3) ? t : null; }

  /** Where the player's steps lead, and what carries the player. */
  private walk(dt: number): void {
    if (this.high) { this.stroll(); return; }
    const p = this.run.player, now = sOf(p.pos.x, p.pos.z, this.s), from = Math.abs(now - this.s) > 5 ? now : this.s, on = Math.abs(now - this.s) > 2.5 || p.dead ? null : this.on;
    this.s = now;
    this.settle(dt);
    let y = p.pos.y;
    if (on) { this.s += on.ds; y += on.dy; }
    // doors (nobody gets past one between two frames either)
    for (const g of this.gates) if (g.shut() && !this.lets(g, from) && y < g.y + g.h && y > g.y - 2 && (Math.abs(this.s - g.s) < 0.62 || (from - g.s) * (this.s - g.s) < 0)) this.s = g.s + (from < g.s ? -0.62 : 0.62);
    // whoever is in a fight behind gates stays in it, also with a dodge at the first moment
    if (this.run.party) for (const f of this.fights) if (f.state === 'on') { const q = Math.abs(y - f.plan.y) < 4; if (q && this.s > f.plan.s0 + 0.7 && this.s < f.plan.s1 - 0.7) { f.in = true; f.range(); } else if (!q || this.s < f.plan.s0 - 4 || this.s > f.plan.s1 + 4) f.in = false; }
    for (const f of this.fights) if (f.state === 'on' && f.in && !f.plan.open && Math.abs(y - f.plan.y) < 3 && this.s > f.plan.s0 - 4 && this.s < f.plan.s1 + 4) this.s = Math.max(f.plan.s0 + 0.62, Math.min(f.plan.s1 - 0.62, this.s));
    // out from under whatever comes down
    for (const w of this.works) if (w instanceof Weight && w.falling && this.time.step > 0) { const t = w.tops[0]; if (Math.abs(this.s - t.s) < w.half + 0.3 && y < t.y - 0.9 && y > t.y - 4.5) this.s += (this.s < t.s ? -1 : 1) * Math.min(12 * dt, w.half + 0.35 - Math.abs(this.s - t.s)); }
    // (nothing lies beyond the last cage: its far side is shut)
    if (y > 87 && this.s > LAST + 2.7 && this.s < LAST + 6) this.s = LAST + 2.7;
    // a jump takes along what was under your feet: off a seat that shoots up you go up faster still
    if (on && p.vel.y > 4 && !p.onGround && dt > 0) p.vel.y += Math.max(0, Math.min(LIFT, on.dy / dt - SWIFT));
    // land on whatever is there, or on what comes up from below faster than you rise
    this.on = null;
    if (!p.flying) {
      const drop = Math.max(0.56, -p.vel.y * dt * 1.6 + 0.15);
      let best: Top | null = null;
      for (const w of this.works) {
        if (this.s < w.s0 || this.s > w.s1 || y < w.y0 || y > w.y1 + 3) continue;
        for (const t of w.tops) if (t.on && Math.abs(this.s - t.s) < t.w + 0.4 && y <= t.y + 0.07 && (p.vel.y <= 0.02 ? y >= t.y - Math.max(drop, t.dy + 0.3) : t.dy > 0 && y - p.vel.y * dt >= t.y - t.dy - 0.1) && (!best || t.y > best.y)) best = t;
      }
      if (best) {
        if (!p.onGround && p.vel.y < -7) this.run.sfx('flipDud', { x: p.pos.x, y: best.y, z: p.pos.z, vol: 0.35 });
        y = best.y; p.vel.y = 0; p.onGround = true; p.clearFall(); this.on = best;
      }
    }
    if (this.s !== now || y !== p.pos.y) { p.pos.x = px(this.s); p.pos.z = pz(this.s); p.pos.y = y; }
    if (p.vel.y < -4) p.clearFall(); // (a fall costs what `rescue` takes, not bones)
    if (p.onGround) { const f = floorAt(this.s, y); if (Math.abs(f - y) < 0.7) { this.safe.s = this.s; this.safe.y = f; } }
    this.below = p.onGround && !this.on && !p.dead && y < this.safe.y - 3 && !(Math.abs(floorAt(this.s, y) - y) < 0.7) ? this.below + dt : 0;
    if (this.below > 0.35) { this.below = 0; { const w = this.rescue(); if (w) this.run.back(w, 1); } }
  }

  /** With friends in there, the gate of a fight lets you in to them. */
  private lets(g: Gate, from: number): boolean {
    if (!this.run.party) return false;
    const f = this.fights.find((q) => q.state === 'on' && !!q.gates?.includes(g));
    return !!f && !f.in && (g === f.gates![0] ? from < g.s + 0.6 : from > g.s - 0.6);
  }

  /** On the great face: free to go anywhere there is a floor. */
  private slab = -1;
  private stroll(): void {
    const p = this.run.player, f = this.face, r = Math.hypot(p.pos.x, p.pos.z);
    // (the hatch you came up by is shut again)
    if (r > R - 3 && p.pos.y < TOP && p.pos.y > TOP - 2 && p.vel.y <= 0) { p.pos.y = TOP; p.vel.y = 0; p.onGround = true; p.clearFall(); }
    if (f.loose && r > RIM - 0.7) {
      // an hour of the floor: it carries you, down and up again
      const y = TOP + f.level(p.pos.x, p.pos.z), a = f.keeper!.arena, i = a.hour(p.pos.x, p.pos.z);
      if (this.slab === i && p.vel.y <= 0.02) p.pos.y += a.slabs[i].y - a.slabs[i].was;
      this.slab = -1;
      if (p.vel.y <= 0.02 && p.pos.y <= y + 0.07 && p.pos.y >= y - Math.max(0.6, -p.vel.y * 0.03 + 0.2)) { p.pos.y = y; p.vel.y = 0; p.onGround = true; p.clearFall(); this.slab = i; }
    } else this.slab = -1;
    if (p.vel.y < -4) p.clearFall();
    this.safe.s = sOf(0, 1, LAST); this.safe.y = TOP;
  }

  /** Through the hatch: the camera rises over you. */
  private climb(): void {
    this.high = true; this.on = null;
    this.run.view.set(this.shot = this.frame());
    this.run.sfx('hour', { pitch: -7, vol: 0.7 });
  }

  update(dt: number, real: number): void {
    const run = this.run, p = run.player;
    if ((run.host.renderer.camera.aspect < 1) !== this.wide) { this.shot = this.frame(); run.view.set(this.shot, 0.4); }
    const t = this.time, fight = this.fights.some((f) => f.state === 'on') || this.face.state === 'fight';
    this.asked = Math.max(0, this.asked - real);
    const want = !p.dead && !run.show.on && run.host.playing() && (this.asked > 0 || run.holding || !!this.face.keeper?.helping);
    const mine = t.own; if (run.party) t.friend = this.shared.turning;
    const took = t.run(real, want, fight, real > 0 ? dt / real : 0);
    if (run.party && t.own !== mine) this.shared.turns(t.own);
    if (took) this.pack.turned();
    if (t.own && !mine) { this.pack.pressed(); if (this.high) this.face.turned(); }
    if (run.party && run.great.on && !this.stopped) { t.still = STILL; this.shared.still(STILL); }
    this.stopped = run.great.on;
    if (!took && this.held && !t.back && t.flow >= 0) { this.pack.released(); if (want) run.sfx('flipDud'); }
    this.held = t.back || (this.held && t.flow < 0); // (let go, it still runs back for a breath: they come to when it has stopped)
    this.walk(real); this.mirrors(real); this.strike(); this.shoot();
    if (!this.high && p.pos.y > TOP - 0.08 && !p.dead) this.climb();
    if (this.high || (this.s > 575 && p.pos.y > 80)) this.face.walk(this.high ? 700 : this.s);
    if (this.high || (run.party && this.face.state !== 'wait')) this.face.update(t.step, t.still > 0 && run.party ? 0 : dt, real, this.high);
    this.out(real); this.treats(real);
    const on = Math.max(0, t.step);
    for (const g of this.gates) g.update(real);
    for (const g of this.gongs) g.age += real;
    this.voice(real);
    this.pack.s = this.s; this.pack.y = p.pos.y;
    this.breath(dt);
    this.pack.update(t.step, dt);
    for (const f of this.fights) { const was = f.state; f.update(on, this.s, p.pos.y); if (was === 'wait' && f.state === 'on') for (const q of this.fights) if (q !== f && q.state === 'on' && (!run.party || run.party.leads)) q.leave(); }
    this.grind(dt);
    const room = ROOMS.findIndex((q) => q > this.s);
    if (Math.abs(this.s - this.far) > 7 || fight || room !== this.room) { this.far = this.s; this.stuck = 0; this.room = room; } else this.stuck += real;
    let big = null; for (const a of run.actors.list) if (a.kind.id === 'bell' && !a.dead) big = a;
    const b = this.face.boss, boss = this.face.state === 'fight' && (this.high || !run.party);
    run.ui.foe(boss ? b.name : big ? m('The Quarter Bell') : null, boss ? b.hp / b.maxHp : big ? big.hp / big.maxHp : 0);
    airAt(p.pos.y, this.air);
    if (this.high) this.face.tint(this.air, real);
    else if (this.face.boss.omen > 0 && p.pos.y > 80) { const k = 1 - this.face.boss.omen * 0.5; this.air.ambient.multiplyScalar(k); this.air.sky.multiplyScalar(k); } // (it gets dark on the way up)
    if (t.cold > 0.02) { const k = t.cold * 0.55, a = this.air; a.ambient.r *= 1 - k * 0.6; a.ambient.g *= 1 - k * 0.2; a.ambient.b *= 1 + k * 0.35; a.sky.r *= 1 - k * 0.6; a.sky.g *= 1 - k * 0.15; a.sky.b *= 1 + k * 0.3; a.fog.r *= 1 - k * 0.7; a.fog.b *= 1 + k * 0.6; }
    const still = this.feat.k;
    if (still > 0.02) { const k = still * 0.5, a = this.air; for (const c of [a.ambient, a.sky, a.fog]) { const g = (c.r + c.g + c.b) / 3; c.r += (g * 1.02 - c.r) * k * 1.6; c.g += (g * 0.97 - c.g) * k * 1.6; c.b += (g * 0.9 - c.b) * k * 1.6; c.multiplyScalar(1 - 0.35 * k); } } // (the colour goes out of it, like an old photograph)
    const o = t.cold.toFixed(2); if (this.cold.style.opacity !== o) this.cold.style.opacity = o;
    this.place.update(real, this.time, this.s, p.pos.y, run.view.shot?.kind === 'tower');
    this.paint(real);
  }

  /** The hall of mirrors: you, and you a moment ago, and what the two of you weigh. */
  private mirrors(dt: number): void {
    const p = this.run.player, y = p.pos.y, s = this.s, here = !this.high && !p.dead && s > HALL.s0 && s < HALL.s1 + 14 && y > 80, h = this.shade;
    h.update(this.time, here, s, y, dt);
    if (!here && !h.now && !this.run.party) return;
    const n = h.weighs() ? h.now : null, by: [number, number, boolean][] = [[s, y, p.onGround]]; if (n) by.push([n.s, n.y, true]);
    for (const f of this.mates) if (Math.abs(f.pos.y - HALL.y) < 3) by.push([sOf(f.pos.x, f.pos.z, (HALL.s0 + HALL.s1) / 2), f.pos.y, f.onGround]);
    this.weighed.forEach((q, i) => {
      const had = q.open, r = q.update(dt, by, s), at = { x: px(q.gate.s), y: HALL.y + 3, z: pz(q.gate.s) };
      if (r === 'open') { this.run.sfx('gate', at); this.run.sfx('camp'); this.run.shake(0.25, 0.12); } else if (r) { this.run.sfx('cog', at); if (r === 'gate') this.run.sfx('gate', { ...at, vol: 0.7 }); }
      if (q.open && !had) this.shared.opened(i);
      if (!q.open && y < 92 && (i ? s > 591 && s < 601 : s > 580 && s < 591)) this.puzzled[i] += dt;
    });
  }

  /** Which turn of the tower somebody is on: the one whose way is nearest to their height. */
  whereabouts(p: { x: number; y: number; z: number }): number {
    const a = sOf(p.x, p.z, 0); let best = a, d = 1e9;
    for (let k = 0; k < 6; k++) { const s = a + k * ROUND, e = Math.abs(baseAt(s) + 1 - p.y); if (s > -30 && e < d) { d = e; best = s; } }
    return best;
  }
  private get mates(): Mate[] { const q = this.run.party; return q ? [...q.mates.values()].filter((f) => f.here && !f.dead) : []; }
  /** all the small clocks there are, always in the same order */
  dials(): Dial[] { return this.clocks ??= [...this.works.map((w) => w.dial), ...this.gates.map((g) => g.dial), this.ballista.dial].filter((d): d is Dial => !!d); }
  private clocks: Dial[] | null = null;
  private stopped = false;
  private held = false; private swept = -9; private left = false;
  /** Gongs are struck like anything else. */
  private strike(): void {
    const c = this.run.combat, p = this.run.player;
    if (c.age > 0.09 || this.high) return;
    const face = Math.sign(-Math.sin(this.run.view.heading) * Math.cos(this.s / R) - Math.cos(this.run.view.heading) * Math.sin(this.s / R)) || 1;
    for (const g of this.gongs) if (Math.abs(g.y - p.pos.y) < 2.6 && Math.abs(g.s - this.s) < 2.7 && (Math.abs(g.s - this.s) < 1.3 || Math.sign(g.s - this.s) === face) && g.strike()) this.run.sfx('hour', { x: px(g.s), y: g.y + 1, z: pz(g.s), pitch: 3 });
  }
  private shoot(): void { const b = this.ballista; if (this.high || this.s < 646.6 || this.s > 662 || this.run.player.pos.y < 80) return; if (b.run(this.time.step) && this.pack.arrows.length < 6) this.pack.fly(b.s + b.dir * 1.4, b.y + 1, b.dir, null); }

  /** Whoever falls apart does so in their own time, whichever way it runs; and the Timekeeper goes by nobody's but his. */
  private breath(dt: number): void { const k = 1 - this.pace(); if (k > 0) for (const a of this.run.actors.list) if (a.dead || a.kind.id === 'keeper') a.update(this.run, dt * k, 0); }

  /** Whatever stands between the wheels while time runs. */
  private grind(dt: number): void {
    this.ground = Math.max(0, this.ground - dt);
    const run = this.run, p = run.player;
    for (const g of this.grinders) {
      g.update(this.time);
      if (Math.abs(g.s - this.s) > 40 || g.bite <= 0 || Math.abs(p.pos.y - g.y) > 9) continue;
      const pull = this.time.flow > 0 ? 1 : -1; // forwards they draw in, backwards they throw out
      for (const a of run.actors.list) {
        if (a.dead || !this.pack.mine(a)) continue;
        const s = this.pack.of(a), d = g.s - s;
        if (Math.abs(d) > 2.9 || a.pos.y > g.y + 0.5) continue;
        const q = s / R, v = Math.sign(d) * pull * g.bite * 16 * dt * (1.1 - a.kind.weight);
        a.vel.x += Math.cos(q) * v; a.vel.z += Math.sin(q) * v;
        a.n.mill = Math.max(0, (a.n.mill ?? 0) - dt);
        if (Math.abs(d) < 1 && a.n.mill <= 0 && pull > 0) { a.n.mill = 0.6; run.sfx('cog', { x: a.pos.x, y: a.my, z: a.pos.z }); run.actors.hit(a, { dmg: a.kind.id === 'bell' ? 9 : 10, x: px(g.s), z: pz(g.s), push: 3, lift: 8, heavy: true, from: 'world' }); }
      }
      if (this.ground <= 0 && pull > 0 && Math.abs(g.s - this.s) < 0.95 && p.pos.y < g.y + 0.4) { this.ground = 1; if (run.strike(2, px(g.s), pz(g.s), 4, 'Ground between two wheels')) run.sfx('cog'); p.vel.y = 7; }
    }
  }

  /** A fight is won: hearts, a breath, and a grain of sand for whoever was quick. */
  private won(i: number): void {
    const f = this.fights[i], q = f.plan, bag = this.run.save.bag ??= {}, secs = Math.round(f.took * 10) / 10;
    this.hearts(q.waves.length > 3 ? 12 : 8); this.run.sfx('camp'); this.pack.arrows.length = this.pack.bombs.length = 0; this.time.give(9);
    if (!q.par) return;
    if (f.took <= q.par && !bag[`fast${i}`]) { bag[`fast${i}`] = 1; this.run.ui.say(m('{n} seconds, that was quick! One more grain of sand: you can run time back for longer', { n: secs }), 3); this.grain(); } else this.run.ui.say(m('{n} seconds. Win in {par} or less for one more grain of sand', { n: secs, par: q.par }), 3);
  }
  /** how old Early is just now: 0 a child .. 3 old (folk.ts) */
  years = 2.99;
  /** (bought) */
  gift(): void { this.grain(); }
  /** One more grain in the glass, for the rest of this visit and the next. */
  private grain(): void { if (this.time.grain()) { const bag = this.run.save.bag ??= {}; bag.grains = (bag.grains ?? 0) + 1; } }
  hearts(hp: number): void {
    const p = this.run.player;
    p.hp = Math.min(20, p.hp + hp); if (p.hunger < 14) p.hunger = 14;
    for (let i = 0, n = particles.amount(10); i < n; i++) { const u = i / n * 6.28; particles.add({ kind: P.HEART, x: p.pos.x + Math.cos(u), y: p.pos.y + 0.6 + Math.random(), z: p.pos.z + Math.sin(u), vx: 0, vy: 0.7, vz: 0, life: 1.2, size: 0.22, r: 1, g: 0.16, b: 0.14, lit: LIT.SELF, outT: 0.5 }); }
  }

  /** Time takes hold, or lets go: you hear it. */
  private voice(dt: number): void {
    const w = this.time.way;
    if (w !== this.told) { if (w > 0 && this.told <= 0) this.run.sfx('turnOn', { vol: 0.5 }); else if (w < 0 && this.told >= 0) this.run.sfx('turnBack', { vol: 0.6 }); this.told = w; }
    void dt;
  }

  private paint(real: number): void {
    const d = this.draw, s = this.s, y = this.run.player.pos.y, run = this.run;
    d.begin(real);
    this.feat.draw(d, s, R, this.high);
    if (this.high) { this.face.draw(d, this.run.t); this.sands(d); if (run.party) for (const f of this.mates) if (this.shared.by.has(f.id) && f.pos.y > TOP - 3) { for (let i = 0; i < 12; i++) { const a = i / 12 * 6.2832 - run.t * 3, sn = Math.sin(a), cs = -Math.cos(a); d.plain(); d.glowing = 1; d.tint(0.5, 0.85, 1.4); d.at(T.glow, f.pos.x + sn * 1.35, f.pos.y + 0.09, f.pos.z + cs * 1.35, sn, cs, 0.3, 0.06, 0.13); } d.plain(); } d.end(); return; }
    this.place.props(d, s, y, this.time);
    for (const w of this.works) if (w.s1 > s - 22 && w.s0 < s + 22 && w.y1 > y - 13 && w.y0 < y + 15) { d.plain(); d.light = lamps((w.s0 + w.s1) / 2); w.draw(d, this.time); }
    for (const g of this.gates) if (Math.abs(g.s - s) < 22 && Math.abs(g.y - y) < 15) { d.plain(); d.light = 0.7; g.draw(d); }
    for (const g of this.gongs) if (Math.abs(g.s - s) < 22 && Math.abs(g.y - y) < 14) { d.plain(); d.light = 0.8; g.draw(d, this.run.t, g !== this.gongs[2] || !g.rung); }
    if (Math.abs(this.ballista.s - s) < 24 && Math.abs(this.ballista.y - y) < 14) { d.plain(); d.light = 0.8; this.ballista.draw(d); }
    for (const g of this.grinders) if (Math.abs(g.s - s) < 22 && Math.abs(g.y - y) < 14) { d.plain(); d.light = lamps(g.s); g.draw(d, this.time); }
    const bag = this.run.save.bag, bob = this.run.t * 1.4;
    TREATS.forEach(([q, h], i) => { if (bag?.[`treat${i}`] || Math.abs(q - s) > 22 || Math.abs(h - y) > 14) return; d.plain(); d.light = 1; d.glowing = 0.4; d.gear(T.brass, q, h + 1.1 + Math.sin(bob) * 0.12, R, 0.5, 0.2, bob); d.glowAt(q, h + 1.1, R - 0.3, 1.5, 0.9, 0.62, 0.22, 2); });
    if (s > HALL.s0 - 20 && s < HALL.s1 + 20 && Math.abs(y - HALL.y) < 14) { for (const q of this.weighed) q.draw(d); this.shade.draw(d, this.time); }
    this.pack.draw(d); d.plain();
    if (run.party) for (const f of this.mates) if (this.shared.by.has(f.id)) { const q = this.whereabouts(f.pos); if (Math.abs(q - s) < 22) this.hold(d, q, f.pos.y); }
    this.glass_(d, s, y);
    d.glowAt(s, y + 1.25, R + 1.6, 1.2, 0.13, 0.1, 0.06); // (so that you stand out from the wall; small enough not to be cut by the floor)
    d.end();
  }

  /** A friend who turns it back: twelve cold grains round them, going the wrong way. */
  private hold(d: Draw, s: number, y: number): void {
    d.plain(); d.glowing = 1; d.tint(0.5, 0.85, 1.4);
    for (let i = 0; i < 12; i++) { const a = i / 12 * 6.2832 - this.run.t * 3; d.box(T.glow, s + Math.sin(a) * 1.25, y + 1 + Math.cos(a) * 1.25, R + 0.7, 0.1, 0.24, 0.06, -a); }
    d.plain(); d.glowAt(s, y + 1, R - 0.4, 1.7, 0.12, 0.26, 0.5);
  }
  /** The same on the great face, where you are seen from above: a ring on the floor. */
  private sands(d: Draw): void {
    const t = this.time, p = this.run.player.pos, back = this.mineBack;
    this.shown += ((back || t.sand < t.max - 0.02 ? 1 : 0) - this.shown) * 0.16;
    if (this.shown < 0.03 || this.run.player.dead) return;
    const n = Math.round(t.max * 3), k = this.shown, low = t.sand < 0.9;
    d.plain(); d.glowing = 1;
    for (let i = 0; i < n; i++) {
      const a = i / n * 6.2832, on = clamp01(t.sand * 3 - i), q = 1.35 + 0.2 * (1 - k), sn = Math.sin(a), cs = -Math.cos(a);
      if (back) d.tint(0.35 + 0.25 * on, 0.55 + 0.4 * on, 0.8 + 0.7 * on); else if (low) d.tint(0.5 + 0.9 * on, 0.22 + 0.3 * on, 0.1); else d.tint(0.24 + 0.95 * on, 0.18 + 0.62 * on, 0.12 + 0.16 * on);
      d.at(T.glow, p.x + sn * q, p.y + 0.09, p.z + cs * q, sn, cs, (on > 0.5 ? 0.34 : 0.18) * k, 0.06, (on > 0.5 ? 0.17 : 0.1) * k);
    }
    d.plain();
  }
  /** (what a friend turns back costs you nothing) */
  private get mineBack(): boolean { return this.run.party ? this.time.own : this.time.back; }
  /** The sand in hand: a ring of grains round you, while it is less than all of it. */
  private shown = 0;
  private glass_(d: Draw, s: number, y: number): void {
    const t = this.time, back = this.mineBack, want = back || t.sand < t.max - 0.02 ? 1 : 0;
    this.shown += (want - this.shown) * 0.16;
    if (this.shown < 0.03) return;
    const n = Math.round(t.max * 3), k = this.shown, low = t.sand < 0.9;
    d.plain(); d.glowing = 1;
    for (let i = 0; i < n; i++) {
      const a = i / n * 6.2832, on = clamp01(t.sand * 3 - i), q = 1.32 + 0.12 * (1 - k);
      if (back) d.tint(0.35 + 0.25 * on, 0.55 + 0.4 * on, 0.8 + 0.7 * on); else if (low) d.tint(0.5 + 0.9 * on, 0.22 + 0.3 * on, 0.1); else d.tint(0.24 + 0.95 * on, 0.18 + 0.62 * on, 0.12 + 0.16 * on);
      d.box(T.glow, s + Math.sin(a) * q, y + 1 + Math.cos(a) * q, R + 0.75, (on > 0.5 ? 0.12 : 0.07) * k, (on > 0.5 ? 0.24 : 0.14) * k, 0.06, -a);
    }
    d.plain();
  }

  /** Something hidden: four yellow hearts and a grain of sand, each once a run. */
  private treats(dt: number): void {
    const p = this.run.player, bag = this.run.save.bag ??= {};
    TREATS.forEach(([s, y], i) => {
      if (bag[`treat${i}`] || Math.abs(this.s - s) > 1.2 || Math.abs(p.pos.y - y) > 1.6 || p.dead || this.high) return;
      bag[`treat${i}`] = 1;
      p.addEffect('absorption', 240, 1); p.hp = 20;
      this.grain();
      this.run.sfx('camp'); this.run.host.toast(m('You found a secret: four yellow hearts and a grain of sand'));
      for (let n = 0; n < 24; n++) { const u = Math.random() * 6.28, v = 1 + Math.random() * 3; particles.add({ kind: P.PIXEL, x: px(s), y: y + 0.8, z: pz(s), vx: Math.cos(u) * v, vy: 1 + Math.random() * 3, vz: Math.sin(u) * v, life: 0.9, size: 0.08, grow: 0.02, r: 0.9, g: 0.72, b: 0.28, lit: LIT.SELF, drag: 1.5, outT: 0.5 }); }
    });
    void dt;
  }

  /** Into the light on the ledge, once he is beaten. */
  private out(dt: number): void {
    if (this.leaving > 0) { if ((this.leaving -= dt) <= 0) { this.left = true; this.run.finish(); } return; }
    if (this.left || this.face.stood < 0.35 || this.face.state !== 'won') return;
    this.leaving = 3.2;
    const s = Math.round(this.run.save.time);
    this.run.sfx('title');
    this.run.ui.title(m('The clocks are going again'), m('{time}, longest combo {n}', { time: `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`, n: this.run.combat.tally.best }));
  }

  // --- your own -----------------------------------------------------------------------------------

  private quiet: Rest | null = null;
  override home(): void { this.pack.clear(); this.quiet = new Rest(this.run, this.time, this.draw, this.place, this.face, this.air); this.cues = this.quiet.cues(); }
  override dwell(dt: number): void { this.quiet!.update(dt); }
  override dwellers(): Dweller[] {
    return [{ kind: roam(KINDS.beetle, { hp: 18, dmg: 3, reach: 1.7, speed: 3.6 }), drop: [[I.REDSTONE, 3, 0.6], [CT.BRASS, 1, 0.5]] }, { kind: roam(KINDS.guard, { hp: 24, dmg: 4, reach: 2.4, speed: 2.8, wind: 0.75, blow: 'stab' }), drop: [[I.GOLD_NUGGET, 4, 0.7], [CT.CASE, 1, 0.4]] }];
  }

  // --- what Run asks ------------------------------------------------------------------------------

  override ability(): boolean {
    if (this.run.show.on) return false;
    if (this.time.sand <= 0.05) { this.run.sfx('flipDud'); return false; }
    // (it readies one sweep, not one after another)
    this.asked = 0.13; const ready = this.run.t - this.swept > 1.6; if (ready) this.swept = this.run.t; return ready;
  }
  override get charged(): boolean { return this.time.sand > 0.3; }
  override footing(x: number, y: number, z: number): boolean { const s = sOf(x, z, this.s); if (this.high) { const l = this.face.level(x, z); return this.face.loose && l > -0.35 && Math.abs(y - TOP - l) < 0.8; } return this.works.some((w) => s > w.s0 && s < w.s1 && w.tops.some((t) => t.on && Math.abs(t.s - s) < t.w + 0.1 && Math.abs(t.y - y) < 0.7)); }
  override get cast(): Cast { return clockCast; }
  override readonly holds = true;
  override get turning(): boolean { return this.time.back; }
  override passes(a: Actor): boolean { return this.time.step < 0 && a.kind.id !== 'keeper'; }
  override along(q: Flight): void {
    const s = sOf(q.x, q.z, this.s), w = q.dx * Math.cos(s / R) + q.dz * Math.sin(s / R);
    if (this.high || Math.abs(w) < 0.3) return;
    q.x = px(s); q.z = pz(s); const f = Math.sign(w) * Math.hypot(q.dx, q.dz); q.dx = Math.cos(s / R) * f; q.dz = Math.sin(s / R) * f;
  }
  override readonly glyph = 'clock';
  override readonly par: [number, number] = [1080, 3];
  override pace(): number { return this.time.still > 0 ? 0 : Math.max(0, this.time.flow); }
  override get boss(): RiftBoss { return this.face.boss; }
  override mood(): { time: number } { if (this.quiet) { this.heard.time = this.quiet.way; return this.heard; } this.heard.time = this.feat.k > 0.5 ? 0 : this.time.way; return this.heard; }
  private heard = { time: 0 };
  override bounds(): [number, number] { if (this.quiet) return [2.5, 999]; return [this.safe.y - 9, 166]; }
  override rescue(): Spot | null { if (this.quiet) return null; if (this.high) { this.face.keeper?.arena.mercy(); const k = this.face.keeper, a = k && k.phase > 1 ? Math.atan2(-k.x, -k.z) : 0, r = k && k.phase > 1 ? 9 : 15; return { x: Math.sin(a) * r, y: TOP, z: Math.cos(a) * r, yaw: a }; } const y = this.safe.y, s = inland(this.safe.s, y); return { x: px(s), y, z: pz(s), yaw: -s / R }; }
  override ready(i: number): boolean {
    const [, s, y] = CAMPS[i], p = this.run.player;
    return Math.abs(this.s - s) < 4.4 && Math.abs(p.pos.y - y) < 3 && p.onGround && this.fights.every((f) => f.state !== 'on' && (f.plan.s0 > s || f.state === 'done' || !!f.plan.open));
  }
  beaten(a: Actor): void { a.n.tok = 0; }
  dispose(): void { this.quiet?.dispose(); this.cold.remove(); this.face.dispose(); this.pack.clear(); this.draw.dispose(); this.place.dispose(); }
}
