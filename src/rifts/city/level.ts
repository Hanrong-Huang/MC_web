// The Inverted City: the broken bridge (learn to turn over), the market (three
// fights), the waterway (barrels and broken channels), the gatehouse (shut in
// with three waves) and the courtyard (court.ts). The map says where things are
// by name:
//   start, camp:...   camps
//   gap1..n      where the only way on is over the other street
//   arena:n      middle of a fight, on the lower street
//   foe:n+ foe:n- where its creatures come up, lower and upper street
//   edge:n       (optional, two) where its light curtains hang
//   treasure (any number), hatch (barrels), port (the portcullis), end

import { Tiles } from './manner';
import * as THREE from 'three';
import { m, type Msg } from '../../i18n';
import { LIT, P, particles } from '../../engine/gfx/Particles';
import { B, def, I } from '../../engine/Blocks';
import { roam, type Dweller } from '../home/Life';
import type { Spot } from '../build';
import type { Actor } from '../run/Actors';
import { OUT } from '../run/Guide';
import type { Cast } from '../folk/cast';
import { cityCast } from './folk';
import { Level, type Air, type Cue, type Goal, type Part } from '../run/Level';
import type { Run } from '../run/Run';
import { RiftUI } from '../run/UI';
import { Barrels, cask } from './barrels';
import { CityScene } from './scene';
import { Court, type CityBoss } from './court';
import { Curtain, shimmer } from './foeLights';
import { Pack } from './foePack';
import { KINDS, setPack, type FoeId } from './foes';
import { DRIFT, drifts } from './tiles';
import { Heave } from './heave';
import { heap, load, loose, Pull } from './pull';
import { SORES } from './ray';
import { Riddle } from './riddle';
import { RIDDLES, STRAY, type At } from './scales';
import { CityShare } from './share';
import type { Prey } from '../together/Party';

const LOW = 48, HIGH = 66;
const heldName = (id: number | undefined): string => (id === undefined ? '' : def(id).name);

/** who comes, how many, and on which street: the player's own or the other one */
type Group = [FoeId, number, 'here' | 'across'];
const FIGHTS: Group[][][] = [
  // one: they are all over there, and can't get at you; you can get at them. Then on both sides: take these along to those
  [[['imp', 4, 'across']], [['imp', 3, 'here'], ['imp', 3, 'across']]],
  // two: lanterns fly over the gap, and go home when you turn; a shield digs its heels in
  [[['imp', 3, 'here'], ['bearer', 1, 'across']],
    [['guard', 1, 'here'], ['imp', 3, 'across'], ['bearer', 1, 'across']],
    [['guard', 1, 'here'], ['guard', 1, 'across'], ['imp', 3, 'here']]],
  // three: then the house, which goes over only on its knees
  [[['imp', 3, 'here'], ['bearer', 2, 'across']],
    [['house', 1, 'here'], ['imp', 2, 'across']]],
  // four, by the mills: a short one
  [[['guard', 2, 'across'], ['imp', 3, 'here'], ['bearer', 1, 'across']]],
  // five, shut in at the gatehouse: both faces at once, and the gate itself last
  [[['imp', 3, 'here'], ['imp', 3, 'across'], ['bearer', 1, 'across']],
    [['guard', 1, 'here'], ['guard', 1, 'across'], ['imp', 2, 'here'], ['bearer', 1, 'across']],
    [['doors', 1, 'here'], ['imp', 2, 'across'], ['bearer', 1, 'across']]],
];
/** won in so many seconds: a medal, and your pull reaches further */
const PAR = [13, 17, 21, 8, 26];
/** for whoever stands before one for a while */
const TIPS: Record<string, () => Msg> = {
  under: () => m('You\'re too light for this scale. Look up. What\'s heavy on the other street?'),
  shove: () => m('Push the stone until it\'s right opposite the golden scale. Stand next to it and press {key}, and it falls onto the scale', { key: RiftUI.press(m('the arrows button')) }),
  both: () => m('Each street\'s scale needs a stone, and both stones are on the wrong street. Stand next to one and press {key} to take it across', { key: RiftUI.press(m('the arrows button')) }),
  pair: () => m('This scale needs two stones at once. Bring one over from the other street, then push them together'),
};
const BIG: Partial<Record<string, Msg>> = { house: m('The Walking House'), doors: m('The Twin Doors') };

interface Fight {
  n: number; c: Spot; z0: number; z1: number;
  waves: Group[][];
  state: 'wait' | 'on' | 'over' | 'done';
  wave: number;
  /** seconds in this state or wave */
  t: number;
  /** still to come up: kind, face */
  queue: { id: FoeId; up: 1 | -1; /** (friends) whom it is after */ by?: number }[];
  next: number;
  walls: Curtain[];
  /** seconds the whole of it has lasted */
  took: number;
  /** (friends) you are in there: the light lets you in, and not out again */
  in?: boolean;
}
export type { Fight };

/** It snows again, on both of them. */
function snowing(run: Run, dt: number): void {
  const p = run.player.pos;
  for (let i = 0, n = particles.room(0.8) ? dt * 95 : 0; i < n; i++) {
    if (i + 1 > n && Math.random() > n - i) break;
    const low = Math.random() < 0.55, x = p.x + (Math.random() - 0.5) * 34, z = p.z + (Math.random() - 0.5) * 34, mid = (LOW + HIGH) / 2, v = 1.5 + Math.random() * 0.8;
    particles.add({ kind: P.DOT, x, y: mid + (low ? 1 : -1) * Math.random() * 7, z, vx: (Math.random() - 0.5) * 0.7, vy: low ? -v : v, vz: (Math.random() - 0.5) * 0.7, life: 5.5, size: 0.05 + Math.random() * 0.03, grow: 0, r: 0.9, g: 0.93, b: 0.98, a: 0.85, lit: LIT.SELF, inT: 0.5, outT: 0.8 });
  }
}

export class City extends Level {
  readonly manner = new Tiles(this.run);
  override readonly made = 'tile';
  override readonly twin = true;
  override get cast(): Cast { return cityCast; }
  /** what friends share of it */
  private share_: CityShare | null = null;
  override get shared(): CityShare { return this.share_ ??= new CityShare(this, this.run); }
  readonly parts: Part[];
  readonly air: Air;
  readonly court: Court;
  private place = new CityScene(this.run);
  /** (for tests) */
  override readonly kinds = { ...KINDS, load, heap };
  readonly pack: Pack;
  readonly pull: Pull;
  override readonly feat: Heave;
  override counts(a: Actor): boolean { return !loose(a) && a.kind !== cask && a.maxHp < 9000; }
  readonly riddles: Riddle[];
  private stray: Actor[] = [];
  /** those that lie too far off to be there yet */
  private lie: At[] = [];
  readonly fights: Fight[] = [];
  readonly barrels: Barrels;
  /** rows of the portcullis that are up, and the time to the next */
  private port = 0;
  private portT = 0;
  private wadeT = 0;
  /** for the hints */
  private flips = 0;
  private slams = 0;
  private kills = 0;
  private killT = 9;
  private back = 0;
  private wasReady = true;
  /** the light at the far end: its foot */
  private exit: THREE.Vector3;
  /** the ray lies still and the lamps are lit */
  private won_ = false;
  private stood = 0;
  private left = false;
  private leaving = 0;
  private safe: Spot | null = null;
  private treats: Spot[];

  constructor(run: Run) {
    super(run);
    run.flip.onDown = () => { const p = run.player; this.manner.quake(p.pos.x, p.up > 0 ? p.pos.y : p.pos.y + p.box.h, p.pos.z, p.up, 1.5); };
    const map = run.map;
    this.pack = new Pack(run);
    setPack(run, this.pack);
    this.pull = new Pull(run, this.pack);
    this.feat = new Heave(run, this.pack, (a) => this.counts(a) && !a.kind.flies && !a.kind.open && !a.n.over);
    this.riddles = RIDDLES.map((q) => new Riddle(q, run));
    this.court = new Court(run, this.pack, () => { this.won_ = true; this.place.way(true); this.run.party?.band.shut(); }, (hp) => this.hearts(hp), this.pull);
    this.air = this.court.air;
    this.parts = [{ name: m('The Broken Bridge'), camp: 'start' }];
    if (map.all('camp:market').length) this.parts.push({ name: m('The Night Market'), camp: 'camp:market' });
    if (map.all('camp:gate').length) this.parts.push({ name: m('The Market Gate'), camp: 'camp:gate' });
    this.parts.push({ name: m('The Waterway'), camp: 'camp:water' }, { name: m('The Gatehouse'), camp: 'camp:fort' }, { name: m('The Courtyard'), camp: 'camp:court' });
    // (once the ray has been met, its door is where you start again)
    const court = this.court;
    Object.defineProperty(this.parts[this.parts.length - 1], 'camp', { get: () => court.camp, enumerable: true }); this.parts[this.parts.length - 1].was = ['camp:court', 'door'];
    this.barrels = new Barrels(run);
    // (lanes: 1 left, 2 middle, 4 right) first single ones, then rows with a gap, then full ones
    this.barrels.add(1, -45.5, -8, [2, 5, 3, 7, 6, 5, 7], 2.7);
    this.barrels.add(-1, -104.5, -87, [2, 1, 4, 2, 5], 2.3);
    // the long run: a full row by turns, so there is always one city to go to
    this.barrels.add(1, -174.5, -134, [7, 2, 7, 5], 2.3); this.barrels.add(-1, -174.5, -134, [2, 7, 5, 7], 2.3);
    for (let n = 1; n <= FIGHTS.length; n++) {
      const c = map.all(`arena:${n}`)[0];
      if (!c) continue;
      const edge = map.all(`edge:${n}`), foes = [...map.all(`foe:${n}+`), ...map.all(`foe:${n}-`)];
      let z0 = c.z - 8, z1 = c.z + 8, w = 9;
      for (const f of foes) { w = Math.max(w, Math.abs(f.x - c.x)); z0 = Math.min(z0, f.z - 3); z1 = Math.max(z1, f.z + 3); }
      if (edge.length > 1) { z0 = Math.min(edge[0].z, edge[1].z); z1 = Math.max(edge[0].z, edge[1].z); }
      this.fights.push({ n, c, z0, z1, waves: FIGHTS[n - 1], state: 'wait', wave: -1, t: 0, queue: [], next: 0, took: 0,
        walls: [z0, z1].map((z) => new Curtain(run.scene, c.x, (LOW + HIGH) / 2, z, w * 2 + 13, HIGH - LOW)) });
    }
    const end = map.all('end')[0];
    this.exit = new THREE.Vector3(end.x, end.y, end.z);
    this.treats = map.all('treasure');
    this.cues = this.hints();
  }

  override goal(): Goal | null {
    if (this.won_) return { id: 'out', text: OUT, at: this.exit };
    if (this.fights.some((f) => f.state === 'on')) { const up = this.run.player.up, l = this.run.actors.list.filter((a) => !a.dead && !loose(a) && a.kind !== cask); return { id: 'fight', text: l.length && l.every((a) => a.up !== up) ? m('They\'re on the other street. Press {key} to turn over', { key: RiftUI.press(m('the arrows button')) }) : m('Beat them all to open the way') }; }
    if (this.riddles.some((r) => r.near)) return { id: 'scales', text: m('Put something heavy on every golden scale') };
    if (this.run.part < this.parts.length - 1) return super.goal();
    return this.boss.phase > 0 ? null : { id: 'court', text: m('Go into the courtyard'), at: this.run.map.at('court') };
  }

  /** The city's boss, for the name, the bar, the music and the sealing throw. */
  override get boss(): CityBoss { return this.court.boss; }

  // --- hints ------------------------------------------------------------------------------

  private hints(): Cue[] {
    const run = this.run, p = run.player, gap = run.map.all('gap1')[0], on = (n: number): boolean => this.fights.some((f) => f.n === n && f.state === 'on');
    const light = (x: Msg, touch: boolean): Msg => { if (touch) run.ui.glow(true); return x; };
    return [
      { id: 'flip', when: () => (!!gap && p.up > 0 && this.flips === 0 && Math.abs(p.pos.z - gap.z) < 9) || (on(1) && this.flips === 0),
        done: () => this.flips > 0,
        text: (touch) => light(touch ? m('Jump, then tap the arrows button') : m('Jump, then press {key}', { key: RiftUI.key() }), touch) },
      { id: 'along', when: () => on(1) && this.flips > 0 && this.pull.seen.taken < 2, done: () => this.pull.seen.taken > 3,
        text: (touch) => light(m('Anything glowing blue falls with you. Get close to it and press {key}', { key: RiftUI.press(m('the arrows button')) }), touch) },
      { id: 'slam', when: () => on(1) && this.flips > 0, done: () => this.slams > 0,
        text: (touch) => light(m('Press {key} to turn over, and hit on the way down', { key: RiftUI.press(m('the arrows button')) }), touch) },
      { id: 'kill', when: () => this.kills > 0 && (on(1) || on(2)) && this.killT < 6, done: () => this.back > 1,
        text: (touch) => light(m('Beat an enemy and you can turn over again straight away, even in the air'), touch) },
      { id: 'row', when: () => run.actors.list.some((a) => a.kind === cask && !a.dead && a.pos.z > p.pos.z - 24 && a.pos.z < p.pos.z && a.up === p.up), done: () => p.pos.z < -48,
        text: (touch) => light(m('Get into a gap between the barrels. No gap? Press {key} to turn over', { key: RiftUI.press(m('the arrows button')) }), touch) },
      { id: 'house', when: () => run.actors.list.some((a) => a.kind.id === 'house' && !a.dead && a.age > 7), done: () => this.pull.seen.house > 0,
        text: (touch) => light(m('Hit it from above, three times, and it goes down on its knees. Then press {key} next to it and it falls with you', { key: RiftUI.press(m('the arrows button')) }), touch) },
      { id: 'home', when: () => this.fights.some((f) => f.state === 'on') && this.pack.seen.hits > 0 && this.pull.seen.home === 0 && run.actors.list.some((a) => a.kind.id === 'bearer' && !a.dead), done: () => this.pull.seen.home > 0,
        text: (touch) => light(m('Press {key} just before the lantern hits you, and it flies back at whoever threw it', { key: RiftUI.press(m('the arrows button')) }), touch) },
      { id: 'shield', when: () => run.actors.list.some((a) => a.kind.id === 'guard' && !a.dead && !!a.n.clang), done: () => this.pull.seen.taken > 24,
        text: () => m('Shield bearers have their feet planted, so they won\'t fall with you. Knock them into the air first, then press {key}', { key: RiftUI.press(m('the arrows button')) }) },
      ...this.riddles.map((q): Cue => ({ id: `scale:${q.plan.id}`, when: () => q.near && q.t > 16, done: () => q.done, text: (touch) => light(TIPS[q.plan.id](), touch) })),
      { id: 'doors', when: () => run.actors.list.some((a) => a.kind.id === 'doors' && !a.dead), done: () => run.actors.list.some((a) => a.kind.id === 'doors' && a.hp < a.maxHp * 0.8),
        text: () => m('Nothing gets through when it\'s shut. Hit it when it opens') },
      { id: 'back', when: () => (this.court.ray?.glances ?? 0) > 0 && p.up !== this.court.ray!.face && this.court.ray!.fails < 2 && !this.boss.spent, done: () => (this.court.ray?.log.hits ?? 0) > 3,
        text: (touch) => light(m('Its back is all tiles, so blades bounce off. See which street the glowing belly faces, and press {key} to go there', { key: RiftUI.press(m('the arrows button')) }), touch) },
      // (it hangs still over its first heaps: what are they for? And whoever has tried twice in vain gets all of it)
      { id: 'heap', when: () => this.court.ray?.state === 'offer' && this.court.ray.t > 1.2 && this.court.ray.fails < 2, done: () => !!this.court.ray?.learnt || (this.court.ray?.log.flung ?? 0) > 0,
        text: (touch) => light(m('Its tiles are lying in heaps. Stand in a golden ring and press {key}, and the heap flies up into its belly', { key: RiftUI.press(m('the arrows button')) }), touch) },
      { id: 'tiles', when: () => { const c = this.court.ray; return !!c && c.phase > 0 && !c.spent && c.fails >= 2; }, done: () => (this.court.ray?.log.felled ?? 0) > 0,
        text: (touch) => light(m('How to beat it: stand on the street its glowing belly faces. When its tiles land, get in a golden ring and press {key} to throw the heap at its belly. After {of} hits it comes down. Then hit the belly', { key: RiftUI.press(m('the arrows button')), of: SORES }), touch) },
      { id: 'seal', when: () => this.boss.spent, done: () => this.won_, text: (touch) => (touch ? m('Tap to throw the orb of light') : m('Attack to throw the orb of light')) },
    ];
  }

  // --- setting up -----------------------------------------------------------------------------

  begin(i: number): void {
    const from = this.run.map.at(this.parts[i].camp).z; // (the court is behind the last of them)
    const bag = this.run.save.bag ??= {};
    this.pack.clear();
    this.barrels.clear();
    this.won_ = false; this.left = false; this.place.way(false);
    this.court.begin();
    while (i < 5 && this.port > 0) this.bars(--this.port, B.CRIMSON_FENCE);
    this.pack.pen = { z0: -1e9, z1: 1e9 };
    this.stood = this.leaving = 0;
    this.safe = null;
    for (const f of this.fights) {
      if (f.c.z > from) f.state = 'done'; // behind this camp
      else if (f.state !== 'wait') { f.state = 'wait'; f.wave = -1; f.queue.length = 0; }
      f.t = f.took = 0;
      for (const w of f.walls) w.shut = false;
    }
    // (what lies about lies where it belongs again; what was solved on the way here stays solved)
    for (const a of this.stray) { a.dead = true; a.gone = 1; }
this.stray = []; this.lie = STRAY.filter((q) => q[1] < from + 4);
    for (const r of this.riddles) r.begin(r.done || r.plan.z > from);
    let n = 0; for (const k in bag) if (k.startsWith('fast')) n++;
    this.pull.medals = n;
  }

  /** On foot past a camp: only what lies behind is settled. What lies about, what flies and
   *  who runs in the streets ahead stay as they are. */
  override pass(i: number): void {
    const from = this.run.map.at(this.parts[i].camp).z;
    this.pack.pen = { z0: -1e9, z1: 1e9 };
    this.stood = this.leaving = 0; this.safe = null;
    for (const f of this.fights) if (f.c.z > from) { f.state = 'done'; f.t = f.took = 0; for (const w of f.walls) w.shut = false; }
    for (const r of this.riddles) if (r.plan.z > from) r.begin(true);
  }

  override home(): void {
    this.court.settle(); this.place.way(false);
    this.air.near = 70; this.air.far = 215;
    this.stand = { ...this.run.map.at('start'), up: 1 };
    this.cues = this.around();
  }
  /** at home: where a fall ends */
  private stand: (Spot & { up: 1 | -1 }) | null = null;
  private still = 0;
  override dwell(dt: number): void {
    this.court.rest(dt); this.place.update(dt); snowing(this.run, dt);
    const p = this.run.player, s = this.stand!;
    if (this.wasReady && !this.run.flip.ready) this.flips++;
    this.wasReady = this.run.flip.ready;
    // (really on something: in the moment of turning over the feet still think so)
    if (!p.onGround || p.pos.y < 19 || p.pos.y > 92 || !this.run.world.isSolidAt(Math.floor(p.pos.x), p.below(0.2), Math.floor(p.pos.z))) this.still = 0;
    else if ((this.still += dt) > 0.7) { this.still = 0; s.x = p.pos.x; s.y = p.up > 0 ? p.pos.y : p.pos.y + p.box.h; s.z = p.pos.z; s.yaw = p.yaw; s.up = p.up; }
  }
  override dwellers(): Dweller[] {
    return [{ kind: roam(KINDS.imp, { hp: 14, dmg: 2, reach: 1.6, speed: 3.6, blow: 'leap' }), drop: [[DRIFT.SLATE, 3, 0.7], [I.REDSTONE, 2, 0.4]] }, { kind: roam(KINDS.guard, { hp: 22, dmg: 3, reach: 2.2, speed: 2.4, wind: 0.8, blow: 'bash' }), drop: [[DRIFT.GREEN, 4, 0.7], [I.IRON_INGOT, 1, 0.5]] }];
  }
  /** What is new, once it is yours. */
  private around(): Cue[] {
    const p = this.run.player, near = (x: number, z: number, d: number): boolean => Math.hypot(p.pos.x - x, p.pos.z - z) < d, had = this.flips;
    return [
      { id: 'east', when: () => near(56, 364, 6) && this.run.t > 2, done: () => p.pos.x > 72, text: () => m('There\'s a street with a house for you over the bridge. The temple\'s to the west, the floating isles to the north') },
      { id: 'over', when: () => p.up > 0 && p.pos.x > 78 && p.pos.z < 340 && p.pos.z > 300, done: () => p.up < 0 || this.flips > had, text: (t) => (t ? m('There are gardens overhead. Jump, then tap the arrows button') : m('There are gardens overhead. Jump, then press {key}', { key: RiftUI.key() })) },
      { id: 'drift', when: () => near(104, 325, 9) && p.up > 0, done: () => p.inventory.slots.some((s) => !!s && drifts(s.id)), text: () => m('Drift tiles weigh almost nothing. With nothing under them, they float down to the nearest city') },
      { id: 'bed', when: () => p.up < 0 && (p.inventory.getSelected()?.id === B.BED || /_hoe$/.test(heldName(p.inventory.getSelected()?.id))), done: () => p.up > 0, text: () => m('Beds and crops need solid ground: the lower city, or the top of an isle') },
      { id: 'isle', when: () => near(66, 405, 9), done: () => p.up < 0 && p.pos.z > 380, text: () => m('There\'s another side to this isle. Step off the edge and turn over') },
    ];
  }

  private wave(f: Fight, n: number): void {
    f.wave = n; f.t = 0; f.next = 0.15;
    const party = this.run.party;
    if (BIG[f.waves[n][0][0]]) { this.hearts(8); f.next = 1.8; } // a breath before the big one
    const who = this.hunted(f); let k = f.wave;
    for (const [id, count, where] of f.waves[n]) for (let i = 0, c = BIG[id] ? 1 : Math.round(count * (1 + 0.5 * (who.length - 1))); i < c; i++) {
      const q = who[k++ % who.length], up = q.p.up;
      f.queue.push({ id, up: where === 'here' ? up : -up as 1 | -1, ...(party ? { by: q.id } : {}) });
    }
  }

  /** Whom they are after: you, or all of you who are in there. */
  private hunted(f: Fight): { id: number; p: Prey }[] {
    const party = this.run.party, me = { id: party?.me ?? 0, p: this.run.player as unknown as Prey };
    if (!party) return [me];
    const all = party.standing(), l = all.filter((s) => s.p.pos.z > f.z0 - 1 && s.p.pos.z < f.z1 + 1);
    return l.length ? l : all.length ? all : [me];
  }

  /** The next one comes up: at a free spot of its street, not on top of the player. */
  private raise(f: Fight): void {
    const q = f.queue.shift()!, party = this.run.party, who = party ? this.hunted(f) : null, one = who?.find((s) => s.id === q.by) ?? who?.[0], p = one?.p ?? this.run.player, big = !!BIG[q.id];
    const spots = this.run.map.all(`foe:${f.n}${q.up > 0 ? '+' : '-'}`);
    let best: Spot | null = null, score = -1e9;
    for (const s of spots) {
      const d = Math.hypot(s.x - p.pos.x, s.z - p.pos.z);
      let v = Math.random() * 3 - Math.abs(d - (big ? 11 : 8)) * 0.5 - (d < 4 && p.up === q.up ? 20 : 0);
      if (big) v -= Math.abs(s.x - f.c.x); // it needs room
      for (const a of this.run.actors.list) if (!a.dead && a.up === q.up && Math.hypot(a.pos.x - s.x, a.pos.z - s.z) < (big ? 2.5 : 1.4)) v -= 12;
      if (v > score) { score = v; best = s; }
    }
    if (!best) return;
    const a = this.run.actors.add(KINDS[q.id], best.x, best.y, best.z, q.up, Math.atan2(best.x - p.pos.x, best.z - p.pos.z));
    if (party) { if (big) a.hp = a.maxHp = Math.round(a.maxHp * (1 + 0.6 * (party.size - 1))); party.add(a, one!.id); }
    this.rises(best, q.up, big, a.my);
  }
  /** What it looks like when one does. */
  rises(best: { x: number; y: number; z: number }, up: 1 | -1, big: boolean, my: number): void {
    const q = { up };
    for (let i = 0, n = particles.amount(big ? 40 : 14); i < n; i++) {
      const u = i / n * 6.28, v = big ? 4 : 2;
      particles.add({ kind: P.PUFF, x: best.x, y: best.y + 0.2 * q.up, z: best.z, vx: Math.cos(u) * v, vy: 0.8 * q.up, vz: Math.sin(u) * v, life: 0.6, size: 0.3, grow: big ? 1.3 : 0.7, r: 0.6, g: 0.5, b: 0.4, a: 0.5, drag: 3, outT: 0.45 });
    }
    if (big) { this.run.shake(0.5, 0.25); this.run.sfx('slam', { x: best.x, y: best.y, z: best.z, pitch: -6 }); } else this.run.sfx('swish', { x: best.x, y: my, z: best.z, pitch: 3, vol: 0.6 });
  }

  /** Back to the street, at the nearest of its spots. */
  private down(f: Fight, a: Actor): void {
    let best: Spot | null = null, d = 1e9;
    for (const s of this.run.map.all(`foe:${f.n}${a.up > 0 ? '+' : '-'}`)) { const l = Math.hypot(s.x - a.pos.x, s.z - a.pos.z); if (l < d) { d = l; best = s; } }
    a.n.high = 0;
    if (!best) return;
    a.blink(best.x, a.up > 0 ? best.y : best.y - a.kind.box.h, best.z);
  }

  /** The hook goes over and brings them along, whoever carries a shield too: only a house is too much for it. */
  override snatch(x: number, z: number, r: number): number {
    const up = this.run.player.up; let n = 0;
    for (const a of this.run.actors.list) if (!a.dead && a.up !== up && !a.n.over && !loose(a) && a.kind !== cask && a.kind.weight < 0.8 && Math.hypot(a.pos.x - x, a.pos.z - z) < r + a.kind.box.w / 2) { this.pull.take(a); n++; }
    return n;
  }
  /** The pedlar's lodestone: it counts like a medal. */
  gift(): void { (this.run.save.bag ??= {}).faststone = 1; this.pull.medals++; }

  // --- each frame -----------------------------------------------------------------------------------

  update(dt: number, real: number): void {
    const run = this.run, p = run.player;
    // what the hints want to know
    this.killT += dt;
    if (this.wasReady && !run.flip.ready) { this.flips++; if (this.killT < 2.5) this.back++; }
    this.wasReady = run.flip.ready;
    if (p.onGround) for (let i = 1; ; i++) {
      const g = run.map.all(`gap${i}`)[0];
      if (!g) break;
      if (Math.abs(p.pos.z - g.z) < 2.5 && (g.y > (LOW + HIGH) / 2) === (p.up < 0)) this.safe = g;
    }
    const big = run.actors.list.find((a) => !!BIG[a.kind.id] && !a.dead);
    const boss = this.court.state === 'fight';
    run.ui.foe(boss ? this.boss.name : big ? BIG[big.kind.id]! : null, boss ? this.boss.hp / this.boss.maxHp : big ? big.hp / big.maxHp : 0);
    this.pull.update(dt);
    this.barrels.update(dt);
    this.wade(dt);
    this.gates(real);
    this.pack.update(dt);
    for (const f of this.fights) {
      if (f.state === 'wait' && !p.dead && p.pos.z < f.z1 - 2.2 && p.pos.z > f.z0) { if (run.party && !run.party.leads) this.shared.near(f.n); else this.close(f); }
      if (f.state === 'on') this.fight(f, dt);
      else if (f.state === 'over' && (f.t += dt) > 1.1) { f.state = 'done'; this.pack.pen = { z0: -1e9, z1: 1e9 }; run.sfx('gate'); for (const w of f.walls) w.shut = false; }
      for (const w of f.walls) w.update(real, p.pos.x, p.pos.y, p.pos.z);
    }
    if (this.lie.length) this.lie = this.lie.filter(([x, z, up]) => {
      const party = this.run.party, id = `s${x},${z}g${party?.gen ?? 0}`;
      if (party?.has(id)) return false; // (a friend has pushed it about already)
      if (this.run.player.pos.z - z > 60 || !this.run.world.isSolidAt(Math.floor(x), up > 0 ? LOW - 1 : HIGH, Math.floor(z))) return true; { const a = this.run.actors.add(load, x, up > 0 ? LOW : HIGH, z, up, x % 0.6); party?.add(a, 0, id); this.stray.push(a); } return false; });
    for (const r of this.riddles) r.update(real, !r.plan.after || this.fights[r.plan.after - 1]?.state === 'done');
    for (let i = 0; i < this.treats.length; i++) this.treasure(real, i);
    this.court.update(dt, real);
    this.finish(real);
    this.place.update(real);
  }

  /** In the running water: it pulls, and it splashes. */
  private wade(dt: number): void {
    const p = this.run.player, x = p.pos.x, z = p.pos.z, feet = p.up > 0 ? p.pos.y : p.pos.y + 1.8;
    if (!p.onGround || p.dead || z > -3 || z < -180 || x < 43.7 || x > 53.3 || Math.abs(feet - (p.up > 0 ? 47 : 67)) > 0.2) return;
    p.vel.z += 14 * dt; // (against the ground's grip: about a block a second)
    const v = Math.hypot(p.vel.x, p.vel.z);
    if (v < 1.6 || (this.wadeT -= dt * v) > 0) return;
    this.wadeT = 1.9;
    this.run.host.audio.swimStroke(false, 0.45);
    for (let i = 0, n = particles.amount(5); i < n; i++) particles.add({ kind: P.PUFF, x: x + (Math.random() - 0.5) * 0.7, y: feet + 0.35 * p.up, z: z + (Math.random() - 0.5) * 0.7, vx: (Math.random() - 0.5) * 2, vy: (1 + Math.random() * 1.4) * p.up, vz: (Math.random() - 0.5) * 2, life: 0.35, size: 0.12, grow: 0.12, r: 0.75, g: 0.66, b: 0.7, a: 0.5, grav: 8 * p.up, outT: 0.25 });
  }

  /** The portcullis behind the last wave goes up a bar at a time. */
  private gates(dt: number): void {
    const f = this.fights[4];
    if (this.port >= 5 || f?.state === 'on' || f?.state === 'wait' || (this.portT -= dt) > 0) return;
    this.portT = 0.14;
    this.bars(this.port++, 0);
  }
  private bars(row: number, id: number): void {
    const [a, b] = this.run.map.all('port');
    for (let x = a.x; x <= b.x; x++) this.run.world.setBlock(x, a.y + row, a.z, id);
  }

  close(f: Fight, told = false): void {
    f.state = 'on'; f.in = false;
    for (const w of f.walls) w.shut = true;
    this.pack.pen = { z0: f.z0, z1: f.z1 };
    this.run.sfx('gate');
    if (!told) this.wave(f, 0);
  }

  private fight(f: Fight, dt: number): void {
    const run = this.run, p = run.player;
    if (run.party) { f.in = p.pos.z < f.z1 - 0.3 && p.pos.z > f.z0 + 0.3 || (!!f.in && p.pos.z < f.z1 + 2 && p.pos.z > f.z0 - 2); }
    // the curtains are as good as a wall
    if (!run.party || f.in) {
      if (p.pos.z > f.z1 - 0.4) { p.pos.z = f.z1 - 0.4; p.vel.z = Math.min(0, p.vel.z); }
      if (p.pos.z < f.z0 + 0.4) { p.pos.z = f.z0 + 0.4; p.vel.z = Math.max(0, p.vel.z); }
    }
    f.took += dt;
    for (const a of run.actors.list) {
      if ((loose(a) && (a.pos.z > f.z1 + 3 || a.pos.z < f.z0 - 3)) || (run.party && !run.party.owns(a))) continue;
      const w = a.kind.box.w / 2;
      if (a.pos.z > f.z1 - w) { a.pos.z = f.z1 - w; a.vel.z = Math.min(0, a.vel.z); } else if (a.pos.z < f.z0 + w) { a.pos.z = f.z0 + w; a.vel.z = Math.max(0, a.vel.z); }
      // thrown onto a roof: it doesn't stay up there, or the fight would never end
      if (a.dead || a.n.over || loose(a) || a.n.tok > 0 || (a.soles - a.floor) * a.up < 1.6) a.n.high = 0;
      else if ((a.n.high = (a.n.high ?? 0) + dt) > 2.5) this.down(f, a);
    }
    f.t += dt;
    if (run.party && !run.party.leads) { if (this.pack.calls > 0) { this.pack.calls = 0; run.party.level('calls', f.n); } return; }
    while (this.pack.calls > 0) { this.pack.calls--; const who = this.hunted(f); for (let i = 0; i < 3 + who.length - 1; i++) { const q = who[i % who.length]; f.queue.push({ id: 'imp', up: -q.p.up as 1 | -1, ...(run.party ? { by: q.id } : {}) }); } }
    if (f.queue.length) {
      if ((f.next -= dt) <= 0 && this.foes() < (run.party ? 16 : 12)) { this.raise(f); f.next = 0.18; }
      return;
    }
    const left = this.foes(), last = f.wave >= f.waves.length - 1;
    if (!last && f.t > 1.5 && left <= (f.wave === 0 && f.n === 1 ? 0 : 1)) this.wave(f, f.wave + 1);
    else if (last && left === 0) this.won(f);
  }

  /** those who fight (a load is nobody) */
  private foes(): number { let n = 0; for (const a of this.run.actors.list) if (!a.dead && !loose(a) && a.kind !== cask) n++; return n; }

  /** Clean: hearts back, a breath, and the way opens. */
  won(f: Fight): void {
    const p = this.run.player;
    f.state = 'over'; f.t = 0;
    this.pack.clear();
    this.hearts(10);
    if (p.hunger < 14) p.hunger = 14;
    this.run.sfx('camp');
    // quick work earns a medal: from now on your turn takes more along
    const par = PAR[f.n - 1], bag = this.run.save.bag ??= {}, secs = Math.round(f.took * 10) / 10;
    if (f.took <= par && !bag[`fast${f.n}`]) { bag[`fast${f.n}`] = 1; this.pull.medals++; this.run.ui.say(m('{n} seconds, that was fast! Things a bit further off now come with you when you turn over', { n: secs }), 3); } else this.run.ui.say(m('{n} seconds. Beat {par} and things a bit further off will come with you too', { n: secs, par }), 3);
  }
  private hearts(hp: number): void {
    const p = this.run.player;
    p.hp = Math.min(20, p.hp + hp);
    for (let i = 0, n = particles.amount(12); i < n; i++) {
      const u = i / n * 6.28;
      particles.add({ kind: P.HEART, x: p.pos.x + Math.cos(u) * 1.1, y: p.pos.y + 0.6 + Math.random(), z: p.pos.z + Math.sin(u) * 1.1, vx: 0, vy: 0.7, vz: 0, life: 1.2, size: 0.22, r: 1, g: 0.16, b: 0.14, lit: LIT.SELF, outT: 0.5 });
    }
  }

  /** Four yellow hearts for whoever finds a hidden room. Each once a run. */
  private treasure(dt: number, i: number): void {
    const s = this.treats[i], p = this.run.player, bag = this.run.save.bag ??= {}, key = `treasure${i + 1}`;
    const up = s.y > (LOW + HIGH) / 2 ? -1 : 1, d = Math.hypot(p.pos.x - s.x, p.pos.y + 0.9 - s.y - up, p.pos.z - s.z);
    if (d > 30 || bag[key]) return;
    shimmer(s.x, s.y, s.z, 0.6, dt, 26, up);
    if (d > 1.7 || p.dead) return;
    bag[key] = 1;
    p.addEffect('absorption', 240, 1);
    p.hp = 20;
    this.run.sfx('camp');
    this.run.host.toast(m('Four extra yellow hearts. Well spotted'));
    for (let n = 0; n < 24; n++) shimmer(s.x, s.y, s.z, 1.2, 1, 99, up);
  }

  /** The music hears the water. */
  override mood(): { water: number } {
    const w = this.wet, z = this.run.player.pos.z;
    this.heard.water = w ? Math.max(0, 1 - Math.max(0, z - w[1], w[0] - z) / 18) : 0;
    return this.heard;
  }
  private heard = { water: 0 };
  private wet: [number, number] | null = ((): [number, number] | null => { const l = this.run.map.all('water').map((s) => s.z); return l.length ? [Math.min(...l), Math.max(...l)] : null; })();

  /** Into the light at the end, once the city is won. */
  private finish(dt: number): void {
    const e = this.exit, p = this.run.player;
    if (!this.won_ || this.left) return;
    if (this.leaving > 0) {
      if ((this.leaving -= dt) <= 0) { this.left = true; this.run.finish(); }
      return;
    }
    if (Math.abs(p.pos.z - e.z) < 30) shimmer(e.x, e.y, e.z, 1.4, dt, 20);
    const in_ = !p.dead && Math.abs(p.pos.x - e.x) < 1.7 && Math.abs(p.pos.z - e.z) < 1.2 && p.up > 0 && Math.abs(p.pos.y - e.y) < 3;
    this.stood = in_ ? this.stood + dt : 0;
    if (this.stood < 0.35) return;
    this.leaving = 3.2;
    const s = Math.round(this.run.save.time);
    this.run.sfx('title');
    this.run.ui.title(m('The city\'s gone quiet'), m('{time}, longest combo {n}', { time: `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`, n: this.run.combat.tally.best }));
  }

  /** Below the lower street and above the upper one there is only sky. */
  override bounds(): [number, number] { return [16, 98]; }
  /** The last place before a hole that was reached, on the street it is on. */
  override rescue(): (Spot & { up?: 1 | -1 }) | null {
    if (this.stand) return this.stand;
    const s = this.safe, c = this.court.rescue();
    if (c) return c;
    return s ? { ...s, up: s.y > (LOW + HIGH) / 2 ? -1 : 1 } : null;
  }
  override ready(i: number): boolean { return this.fights.every((f) => f.state !== 'on' && (f.c.z < this.run.map.at(this.parts[i].camp).z || f.state !== 'wait')); }

  beaten(a: Actor): void { if (a.kind === cask) this.run.party?.level('cask', a.n.key); if (a.kind !== cask && !loose(a)) { this.kills++; this.killT = 0; } }
  slammed(n: number): void { if (n) this.slams++; }

  dispose(): void {
    this.place.dispose();
    this.court.dispose();
    this.barrels.clear();
    this.pack.dispose();
    for (const f of this.fights) for (const w of f.walls) w.dispose(this.run.scene);
    for (const r of this.riddles) r.dispose();
  }
}
