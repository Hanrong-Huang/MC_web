// The Giant's Room, played: the gap under the door (learn to be small), the rug
// (the cat is out), the desk (from above, shut in with the toys), the shelf (by
// paper plane, then along the books) and the cat's corner. The map says where
// things are (map.ts, room.ts); each place has a file of its own.

import { Chips } from '../run/Manner';
import * as THREE from 'three';
import { m, type Msg } from '../../i18n';
import { riftMap, type Spot } from '../build';
import type { Actor } from '../run/Actors';
import type { Cast } from '../folk/cast';
import { Level, type Air, type Cue, type Goal, type Part } from '../run/Level';
import { OUT } from '../run/Guide';
import type { Run } from '../run/Run';
import { RiftUI } from '../run/UI';
import { Curtain, shimmer } from '../city/foeLights';
import { Band } from './band';
import { BIG, Fights, type Fight } from './fights';
import { cogs, setBand, setRun, setTricks } from './foes';
import { CatBoss } from './boss';
import { Keys } from './desk';
import { I } from '../../engine/Blocks';
import { roam, type Dweller } from '../home/Life';
import { KINDS } from './foes';
import { Morning } from './morning';
import { TOY } from './toys';
import { NEST } from './mapCat';
import { Hunt } from './hunt';
import { giantCast } from './folk';
import { DESK } from './mapDesk';
import { LOWER, UPPER } from './mapShelf';
import { Props } from './props';
import { FLOOR, roomOf } from './room';
import { GiantScene } from './scene';
import { prepare, RoomSet, U } from './set';
import { ALONG, Plane, ShelfLife } from './shelf';
import { Size } from './size';
import { GiantShare } from './share';
import { Stamp } from './stamp';
import { Tricks } from './tricks';
import './giant.css';

/** the desk from above, the window at the top of the picture */
const LIT = new THREE.Color();
const ABOVE = { kind: 'top' as const, yaw: -Math.PI / 2, dist: 20, pitch: -1.15, wide: 15, tall: 52 };

export class Giant extends Level {
  readonly manner = new Chips(this.run, { cut: 0xf2e6cf, charged: 0xd98a4a, counter: 0x6aa6b5, bits: [0xb98a5a, 0xe2d6bd, 0xa9523c], dust: 0xcdbfa6 });
  override readonly made = 'wood';
  override readonly kinds = KINDS;
  override readonly tight = true;
  readonly parts: Part[] = [
    { name: m('The Gap Under the Door'), camp: 'start' },
    { name: m('The Rug'), camp: 'camp:rug' },
    { name: m('The Desk'), camp: 'camp:desk' },
    { name: m('The Shelf'), camp: 'camp:shelf' },
    { name: m("The Cat's Corner"), camp: 'camp:nest' },
  ];
  readonly air: Air = {
    fog: new THREE.Color(0.03, 0.045, 0.085), top: new THREE.Color(0.02, 0.03, 0.06), low: new THREE.Color(0.02, 0.022, 0.035),
    ambient: new THREE.Color(0.1, 0.11, 0.16), sky: new THREE.Color(0.3, 0.32, 0.46),
    key: new THREE.Color(0.32, 0.44, 0.66), dir: new THREE.Vector3(0.8232, 0.5659, -0.0515), near: 40, far: 120,
  };
  readonly size: Size;
  override readonly feat: Stamp;
  readonly tricks: Tricks;
  readonly band: Band;
  readonly props: Props;
  readonly fights: Fights;
  readonly place: GiantScene;
  readonly set: RoomSet;
  readonly hunt: Hunt;
  readonly keys: Keys;
  readonly plane: Plane;
  readonly shelf: ShelfLife;
  private cat: CatBoss;
  private door: Curtain;
  private stood = 0;
  private leaving = 0;
  /** a breath of the map: where the player last stood safely, for what falls off the edge */
  private safe: Spot | null = null;
  private treats: Spot[];
  private hides: Spot[];
  private heard = { small: 0, inside: 0 };

  constructor(run: Run) {
    super(run);
    const room = roomOf(run.map);
    this.size = new Size(run); this.feat = new Stamp(run, this.size);
    this.tricks = new Tricks(run, this.size); setTricks(this.tricks);
    this.size.onTurn = (big) => (big ? this.tricks.grown() : this.tricks.shrunk());
    this.tricks.onFall = (x, y, z, far) => { this.props.struck(x, y, z, far); this.cat.fallen(x, z, far); if (this.here === 1 && far > 2) this.hunt.tripped(4.4); };
    this.tricks.under = () => (this.cat.on ? this.cat.grown() : this.here === 1 && this.hunt.tripped(3.2));
    this.tricks.ram = (x, z) => this.cat.rammed(x, z);
    this.band = new Band(run);
    setBand(run, this.band); setRun(run);
    this.set = new RoomSet(run.scene, run.host.renderer, room);
    this.place = new GiantScene(run);
    this.props = new Props(run, room, this.size, { pad: (id) => this.pressed(id), fell: (t, b) => { if (t.def.id === 'grille') this.wind('grille', true); this.hunt.bonk(b, t); }, pushing: () => { /* */ } });
    this.fights = new Fights(run, this.band, [
      { n: 1, part: 0, asked: true, y: FLOOR, pen: { x0: 56, z0: 91, x1: 86, z1: 103.8 }, waves: [[['beetle', 3]], [['soldier', 2], ['beetle', 2]]], gates: [[72.5, 90.9, 3.4, false, 4]] },
      { n: 2, part: 1, y: FLOOR, pen: { x0: 42, z0: 36, x1: 58, z1: 52 }, waves: [[['soldier', 1], ['beetle', 3]], [['soldier', 2], ['top', 1], ['beetle', 2]]], most: 4, gates: [[51, 53, 2.4, false, 1.2], [59, 43, 2.4, true, 1.2]] },
      { n: 3, part: 2, asked: true, y: DESK, pen: { x0: 97, z0: 80, x1: 124, z1: 91 }, waves: [[['top', 2], ['beetle', 4]]] },
      { n: 4, part: 2, y: DESK, pen: { x0: 97, z0: 42, x1: 124, z1: 67 }, waves: [[['soldier', 4], ['beetle', 2]], [['beetle', 4], ['top', 3], ['soldier', 1]], [['major', 1], ['beetle', 3]]] },
      { n: 5, part: 3, y: UPPER, pen: { x0: 69, z0: 4, x1: 86, z1: 11 }, waves: [[['beetle', 3], ['soldier', 1]], [['top', 2], ['soldier', 2]]], gates: [[69.2, 7.5, 7, true, 9], [85.8, 7.5, 7, true, 9]], most: 5 },
      { n: 6, part: 3, y: LOWER, pen: { x0: 73, z0: 4, x1: 90, z1: 11 }, waves: [[['soldier', 2], ['beetle', 2]], [['beetle', 2], ['soldier', 1], ['top', 2]]], gates: [[73.2, 7.5, 7, true, 9], [89.8, 7.5, 7, true, 9]], most: 5 },
    ], (n) => this.won(n));
    this.hunt = new Hunt(run, this.place, this.size);
    this.hunt.hold = () => { const t = this.props.tower('lane'); return t.state !== 'stand' || t.lean > 0 || (this.share_?.lean ?? 9) < 0.5; };
    this.hunt.ahead = () => this.goal()?.at ?? null;
    this.keys = new Keys(run);
    this.plane = new Plane(run, this.size);
    this.shelf = new ShelfLife(run);
    this.cat = new CatBoss(run, this.place, this.size, this.band, this.props, (hp) => this.fights.hearts(hp));
    this.door = new Curtain(run.scene, NEST.x, FLOOR + 3, 44, 3.4, 6);
    this.treats = run.map.all('treasure'); this.hides = run.map.all('hide');
    this.cues = this.hints();
  }

  private wind(id: string, on: boolean): void { for (const w of this.props.winds) if (w.id === id) w.on = on; }

  // --- with friends -------------------------------------------------------------------------------------

  private share_: GiantShare | null = null;
  override get shared(): GiantShare { return this.share_ ??= new GiantShare(this, this.run); }
  override get looms(): number | null { return this.feat.looms; }
  /** Which part you are in: alone that is how far you have come; with friends somebody may be further on than you. */
  private get here(): number { return this.run.party ? this.zone : this.run.part; }
  private zone = 0;
  private where(): number {
    const p = this.run.player.pos, z = this.zone;
    if (this.plane.flying) return Math.min(2, this.run.part);
    const at = this.cat.within || (p.x < (z === 4 ? 36 : 34.2) && p.z < 48) ? 4 : p.z < 13 && p.x > 34 && p.y > (z === 3 ? FLOOR + 6 : LOWER - 0.6) ? 3 : p.x > 94 && p.y > (z === 2 ? DESK - 5 : DESK - 0.6) ? 2 : p.z > 80 ? 0 : 1;
    return Math.min(at, this.run.part);
  }
  /** (somebody has gone on, or you have come after them) */
  private places(now = false): void {
    const z = this.where(), was = this.zone;
    if (z === was && !now) return;
    this.zone = z; this.step = 0; if (z !== 3) this.low = false;
    if (!this.plane.flying && !this.cat.within) this.run.view.set(z === 2 ? ABOVE : z === 3 ? ALONG : null, now ? 0 : undefined);
    if (now) this.run.view.cut();
  }
  /** Is it your fight, or is somebody else in one far off? */
  private by(f: Fight): boolean { const p = this.run.player.pos, b = f.d.pen; return !this.run.party || (p.x > b.x0 - 12 && p.x < b.x1 + 12 && p.z > b.z0 - 12 && p.z < b.z1 + 12 && Math.abs(p.y - f.d.y) < 9); }
  /** Back at the camp alone, the others play on. */
  override returned(_i: number): void {
    this.size.reset(); this.tricks.begin(); this.safe = null; this.stood = 0; this.bump = 0; this.still = false; this.low = false;
    if (this.run.part < 3 && !this.plane.flying) this.plane.reset(false);
    this.places(true);
    if (this.cat.within) this.cat.seated();
  }

  // --- hints -----------------------------------------------------------------------------------------

  private hints(): Cue[] {
    const run = this.run, p = run.player, sz = this.size, key = (): { key: Msg } => ({ key: RiftUI.key() });
    const light = (x: Msg, touch: boolean): Msg => { if (touch) run.ui.glow(true); return x; };
    const t = this.tricks.log, near = (d: number): boolean => run.actors.list.some((a) => !a.dead && Math.hypot(a.pos.x - p.pos.x, a.pos.z - p.pos.z) < d);
    const by = (id: string): boolean => { const q = this.props.tower(id); return q.state === 'stand' && Math.hypot(p.pos.x - (q.def.x0 + q.def.x1) / 2, p.pos.z - (q.def.z0 + q.def.z1) / 2) < 8; };
    return [
      { id: 'shrink', when: () => this.here === 0 && this.bump > 1.5 && p.pos.z > 107 && p.pos.z < 119 && !sz.small, done: () => sz.changes > 0,
        text: (touch) => light(touch ? m('The gap is low. Tap the arrows button to shrink') : m('The gap is low. Press {key} to shrink', key()), touch) },
      { id: 'press', when: () => this.here === 0 && p.pos.z < 104 && !this.props.isDown('yard') && (this.props.weak > 1 || this.stand(15)), done: () => this.props.isDown('yard'),
        text: (touch) => light(touch ? m('Too light for the button. Tap again to grow, then step on it') : m('Too light for the button. Press {key} to grow, then step on it', key()), touch) },
      { id: 'push', when: () => this.here === 0 && by('grille') && p.pos.z < 90 && this.stand(12), done: () => this.props.pushed > 0, text: () => m('You\'re strong when you\'re big. Push the yellow brick from the end with the mark') },
      { id: 'air', when: () => this.here === 0 && this.props.tower('grille').state === 'down' && p.pos.z < 90 && p.pos.z > 79 && this.stand(9), done: () => p.pos.y > FLOOR + 6,
        text: (touch) => light(touch ? m('You weigh nothing when you\'re small. Shrink on the grille and the warm air lifts you') : m('You weigh nothing when you\'re small. Press {key} on the grille and the warm air lifts you', key()), touch) },
      { id: 'pop', when: () => !!this.fights.on && t.flung === 0 && sz.small && near(2.2), done: () => t.flung > 0,
        text: (touch) => light(touch ? m('Right next to them, tap again to grow and send them flying') : m('Right next to them, press {key} to grow and send them flying', key()), touch) },
      { id: 'small', when: () => !!this.fights.on && t.flung === 0 && !sz.small && this.fights.on.t > 9 && near(4) && run.actors.count() > 1, done: () => t.flung > 0, text: (touch) => light(touch ? m('Shrink in the middle of them, then grow') : m('Shrink in the middle of them, then press {key} to grow', key()), touch) },
      { id: 'steam', when: () => this.here === 2 && this.props.stiff > 0 && this.stand(14) && !this.props.isDown('desk'), done: () => this.props.isDown('desk'),
        text: (touch) => light(touch ? m('Shrink, and the steam off the tea lifts you. Grow above the button and drop on it') : m('Shrink, and the steam off the tea lifts you. Press {key} above the button and drop on it', key()), touch) },
      { id: 'pull', when: () => !!this.fights.on && this.fights.on.d.n > 1 && this.fights.on.t > 7 && p.hp > 9 && run.actors.count() > 1 && t.flung > 0 && t.keys === 0, done: () => t.keys > 0, text: () => m('Each one has a key in its back. Shrink, get behind it and hit the key. It\'ll run into the others') },
      { id: 'ride', when: () => !!this.fights.on && this.fights.on.d.n > 2 && this.fights.on.t > 7 && t.keys > 0 && t.rides === 0 && run.actors.count('beetle') > 0, done: () => t.rides > 0, text: () => m('Shrink, jump on a beetle and ride it into the others') },
      { id: 'feet', when: () => t.flung > 0 && run.actors.count('major') > 0, done: () => run.actors.list.some((a) => a.kind.id === 'major' && a.state === 'dizzy'), text: () => m('He\'s too heavy to throw. Shrink, run between his feet, and grow there') },
      { id: 'cat', when: () => this.here === 1 && this.hunt.shows && (this.hunt.caught > 0 || this.stand(10)), done: () => this.hunt.fooled > 0 || this.hunt.gone,
        text: (touch) => light(m('The cat can\'t see you when you\'re small and under something. Run from one hiding place to the next'), touch) },
      { id: 'legs', when: () => this.here === 1 && this.hunt.caught > 0 && this.hunt.tripped_ === 0 && this.hunt.shows && !this.hunt.cornered, done: () => this.hunt.tripped_ > 0, text: (touch) => light(m('It\'s big, but its legs are thin. Shrink, run right under its belly, and grow'), touch) },
      { id: 'tower', when: () => this.here === 1 && ['t1', 't2', 't3'].some((t) => by(t)) && !sz.small && this.stand(8), done: () => this.hunt.hits > 0, text: () => m('Drop a tower on the cat and it\'s out for a while') },
      { id: 'hole', when: () => this.here === 1 && Math.hypot(p.pos.x - 51, p.pos.z - 55) < 5 && this.stand(7), done: () => p.pos.z < 52, text: (touch) => light(m('Into the mouse hole. The cat can\'t follow'), touch) },
      { id: 'lane', when: () => this.hunt.cornered && (this.hunt.caught > 0 || this.stand(3)), done: () => this.hunt.gone, text: () => m('Run past the tower, grow, turn round and push. It falls on the cat') },
      { id: 'heater', when: () => this.here === 1 && p.pos.x > 88 && p.pos.z > 62 && p.pos.z < 76 && this.hunt.gone && this.stand(9), done: () => p.pos.y > FLOOR + 8, text: (touch) => light(m('Warm air rises to the desk. Shrink and ride it up'), touch) },
      { id: 'crack', when: () => this.here === 2 && p.pos.z > 74 && p.pos.z < 80 && this.fights.get(3).state === 'wait' && this.stand(9), done: () => p.pos.z > 81, text: (touch) => light(m('There\'s a gap under the eraser'), touch) },
      { id: 'keys', when: () => this.fights.get(4).state === 'on', done: () => this.keys.flung > 2, text: () => m('A key springs up when someone steps off it. Lure them over the keys') },
      { id: 'heavy', when: () => this.here === 2 && this.plane.state === 'wait' && this.fights.get(4).state === 'done' && p.pos.z < 43 && this.stand(7), done: () => this.plane.state !== 'wait', text: (touch) => light(m('The plane only carries things that weigh nothing. Shrink on it'), touch) },
      { id: 'fly', when: () => this.plane.state === 'fly', done: () => this.plane.state === 'there', text: () => m('Hold jump to go up, let go to come down') },
      { id: 'between', when: () => this.here === 3 && !this.low && p.pos.x < 68 && !sz.small && this.stand(9), done: () => p.pos.x > 69, text: (touch) => light(m('There\'s a gap between the books. Shrink to fit'), touch) },
      { id: 'fan', when: () => this.here === 3 && !this.low && p.pos.x > 101 && p.pos.x < 107.5 && this.stand(8), done: () => p.pos.y > UPPER + 6, text: (touch) => light(m('The fan lifts anything light. Shrink'), touch) },
      { id: 'bridge', when: () => this.here === 3 && !this.low && by('bridge') && this.stand(10), done: () => this.props.tower('bridge').state !== 'stand', text: () => m('Push the tall book over to make a bridge') },
      { id: 'bob', when: () => this.here === 3 && !this.low && p.pos.x > 90 && p.pos.x < 100 && this.shelf.hits > 0, done: () => p.pos.x > 101, text: (touch) => light(m('It swings right over you when you\'re small'), touch) },
      { id: 'out', when: () => this.here === 3 && this.low && p.pos.x < 49 && this.stand(6), done: () => p.pos.x < 36, text: (touch) => light(m('Shrink and go out through the keyhole'), touch) },
      { id: 'boxes', when: () => this.cat.phase === 1 && !this.cat.within && this.cat.log.knocks === 0 && this.cat.log.stuck === 0 && this.cat.log.leaps > 0, done: () => this.cat.log.stuck > 0, text: () => m('It can\'t resist a shoebox. Hit one, wait next to it, and step aside when the cat pounces') },
      { id: 'in', when: () => (this.cat.state === 'stuck' || this.cat.state === 'over') && this.cat.t > 2.2, done: () => this.cat.log.ins > 0, text: (touch) => light(this.cat.state === 'stuck' ? m('It\'s stuck. Shrink in the ring and its breath pulls you in') : m('It\'s on its back. Shrink in the ring and its breath pulls you in'), touch) },
      { id: 'belly', when: () => this.cat.phase === 2 && this.cat.log.rears > 1 && this.cat.log.flips === 0, done: () => this.cat.log.flips > 0, text: (touch) => light(m('It\'s rearing up. Shrink, get under its belly, then grow'), touch) },
      { id: 'steamed', when: () => this.cat.phase === 3 && this.cat.state === 'steam' && this.cat.log.flips < 2, done: () => this.cat.log.ins > 2, text: (touch) => light(m('It\'s steaming. Shrink and the steam lifts you. Grow above it'), touch) },
      { id: 'wheel', when: () => this.cat.within && sz.small && !!this.cat.works.wheel && Math.abs(this.cat.works.wheel.pos.x - p.pos.x) < 9, done: () => this.cat.cogs > 0 || (this.cat.works.wheel?.hp ?? 99) < 30, text: (touch) => light(m('Grow, and knock the gear out'), touch) },
      { id: 'seal', when: () => this.cat.spent, done: () => this.cat.won, text: (touch) => (touch ? m('Tap to throw the orb of light') : m('Attack to throw the orb of light')) },
    ];
  }

  /** how long the same thing has been to do (fights don't count): the lines above say where it goes on, how is for whoever stands about */
  private since = 0; private task = '';
  private stand(secs: number): boolean { return this.since > secs; }
  /** Keep still, or go on? Not to and fro: once still, till it is well away or by the next place no more. */
  private still = false;
  private close(c: { x: number; z: number }, p: { x: number; z: number }): boolean {
    const next = this.step === 3 ? [83, 34.5] : this.step === 1 ? [54, 64] : null;
    const d = Math.hypot(c.x - p.x, c.z - p.z), n = next ? Math.hypot(c.x - next[0], c.z - next[1]) : 99;
    this.still = this.still ? d < 12 || n < 7 : d < 8 || n < 4;
    return this.still;
  }
  /** seconds at the foot of the door, too big for it */
  private bump = 0;
  /** the fort has been fought in: whoever falls there begins again at its hole */
  private fort = false;
  /** how far along the way of this part: never said twice, whichever way you turn */
  private step = 0;
  /** Where it goes on, one step at a time. */
  override goal(): Goal | null {
    const run = this.run, p = run.player.pos, f = (n: number): string => this.fights.get(n).state, down = (id: string): boolean => this.props.tower(id).state !== 'stand';
    const to = (id: string, text: Msg, x: number, y: number, z: number, straight = false): Goal => ({ id, text, at: { x, y, z }, straight });
    if (this.cat.won) return to('out', OUT, NEST.x, FLOOR, 44);
    if (this.fights.on && this.by(this.fights.on)) { const a = this.fights.left; return { id: 'fight', text: m('Beat them all to open the way'), ...(a ? { at: a.pos, foe: true, straight: true } : {}) }; }
    const past = (n: number, there: boolean): boolean => { if (there && this.step === n - 1) this.step = n; return this.step >= n; };
    if (this.here === 0) {
      if (!past(1, p.z < 105.5)) return to('gap', m('Get into the room under the door'), 71.5, FLOOR, 103);
      if (!this.props.isDown('yard')) return to('yard', m('Open the gate with the big button'), 63.5, FLOOR, 96.5);
      if (!down('grille')) return to('push', m('Find a way over the wall'), 76, FLOOR, 84);
      return p.z > 80.4 || (p.z > 76 && p.y < FLOOR + 7.4) ? (p.y < FLOOR + 9 ? to('air', m('Find a way over the wall'), 72.5, FLOOR, 84) : to('air', m('Find a way over the wall'), 72.5, FLOOR + 9, 77, true)) : to('rug', m('Fly forward and land on the rug'), 72.5, FLOOR, 73.5, true);
    }
    if (this.here === 1) {
      if (this.hunt.gone) return (p.y > FLOOR + 6 ? to('desk', m('Get up on the desk'), 100, DESK, 72.5, true) : to('desk', m('Get up on the desk'), 92, FLOOR, 71.5));
      if (f(2) === 'wait') {
        const c = this.hunt.body.pos, hid = this.size.small && this.hides.some((h) => Math.abs(h.x - p.x) < 2.6 && Math.abs(h.z - p.z) < 2.6);
        if (hid && this.step > 0 && this.close(c, p)) return { id: 'wait', text: m('Don\'t move, the cat\'s right there') };
        if (!past(1, Math.hypot(p.x - 71, p.z - 65.5) < 2 || p.x < 66)) return to('hut1', m('The cat! Hide under the blue book'), 71, FLOOR, 65.5);
        if (!past(2, Math.hypot(p.x - 54, p.z - 64) < 2 || p.z < 57)) return to('hut2', m('On to the red book'), 54, FLOOR, 64);
      }
      if (f(2) === 'wait') return p.z > 53 ? to('hole', m('Get into the cardboard fort by the red book'), 51, FLOOR, 51.4) : to('fort', m('Get into the cardboard fort by the red book'), 51, FLOOR, 46);
      if (p.x < 60 && p.z < 53) return to('north', m('Out of the fort on the other side'), 61, FLOOR, 43);
      this.step = Math.max(this.step, 2);
      const c = this.hunt.body.pos;
      if (this.step > 2 && this.step < 5 && this.size.small && this.hides.some((h) => Math.abs(h.x - p.x) < 2.6 && Math.abs(h.z - p.z) < 2.6) && this.close(c, p)) return { id: 'wait', text: m('Don\'t move, the cat\'s right there') };
      if (!past(3, (Math.abs(p.x - 72.5) < 2.6 && Math.abs(p.z - 40.5) < 2.6) || p.x > 79)) return to('hut3', m('On to the purple book'), 72.5, FLOOR, 40.5);
      if (!past(4, (Math.abs(p.x - 83) < 2.6 && Math.abs(p.z - 34.5) < 2.6) || p.x > 87)) return to('hut4', m('On to the yellow book'), 83, FLOOR, 34.5);
      if (this.step >= 4 && !this.hunt.easy) run.party?.level('easy');
      this.hunt.easy = this.step >= 4 || (!!run.party && this.hunt.easy);
      if (p.z < 52 || p.x < 88) { const mouth = p.x > 87.5 && p.z > 42; return to('lane', m('Round the corner and down the long alley'), 91, FLOOR, mouth ? 54.5 : 44); }
      return (p.z < 61.1 ? to('drop', m('Run past the tower'), 92, FLOOR, 63) : to('tip', m('Now push the tower over onto the cat'), 92, FLOOR, 60));
    }
    if (this.here === 2) {
      if (this.plane.flying) return null;
      if (f(3) === 'wait') return p.z < 80.5 ? to('crack', m('Get to the other side of the pencils'), 108.5, DESK, 81.5) : this.props.stiff ? to('pad', m('Too stiff to step on. Something heavy has to drop on the button'), 105.5, DESK, 86.5) : to('pad', m('Press the big button down'), 105.5, DESK, 86.5);
      if (f(4) !== 'done') return !past(1, p.z < 77.5) ? to('back', m('Back to the middle of the desk'), 108.5, DESK, 76) : to('keys', m('Go to the keyboard in the middle of the desk'), 110, DESK, 64);
      return to('plane', m('Get on the paper plane'), 103.5, DESK + 2, 38.6);
    }
    if (this.here === 3) {
      if (this.low && p.x > 91.5) return p.x > 107 ? to('wagon', m('Wait for the toy wagon and ride it across'), 107.6, LOWER, 7.5, true) : { id: 'wagon', text: m('Wait for the toy wagon and ride it across') };
      if (this.low) return p.x > 49 ? to('back', m('Go left along the lower board, to the keyhole'), 47, LOWER, 7.5, true) : to('key', m('Out by the keyhole'), this.size.small ? 33 : 45.5, LOWER, 7.5, true);
      if (p.x < 68) return to('books', m('Get past the books'), p.x < 55 ? 56 : 69, UPPER + (p.x < 55 ? 3 : 0), 7.5, true);
      if (p.x < 88 && !down('bridge')) return to('bridge', m('Get across the gap'), 87, UPPER, 7.5, true);
      if (p.x > 95 && p.x < 101.5) return to('bob', m('Get past the swinging ball'), 102.6, UPPER, 7.5, true);
      if (p.x > 101 && p.x < 107.5 && p.y < UPPER + 7) return to('fan', m('Get up over the books'), 103, UPPER + 8, 7.5, true);
      return p.x > 105 ? to('hop', m('Drop down to the lower board'), 119.5, LOWER, 7.5, true) : to('along', m('Go right along the books'), p.y > UPPER + 6 ? 108 : 100, UPPER + (p.y > UPPER + 6 ? 8 : 0), 7.5, true);
    }
    const c = this.cat;
    if (c.within) return c.works.wheel ? to('cog', m('Find the gear and knock it out'), c.works.wheel.pos.x, 60, 8, true) : null;
    if (c.state === 'stuck' || c.state === 'over') { const h = c.ring; return { id: 'in', text: m('Quick, get inside it'), ...(h ? { at: { x: h.x, y: FLOOR, z: h.z }, straight: true, foe: true } : {}) }; }
    if (c.spent) return null;
    if (c.cogs >= 3) return { id: 'down', text: m('It\'s running down'), at: { x: c.pos.x, y: FLOOR, z: c.pos.z }, straight: true, foe: true };
    return c.on ? { id: `box${c.phase}`, text: c.phase === 1 ? m('Find something the cat can\'t resist') : c.phase === 2 ? m('Knock it over from underneath') : m('Knock it down from above') } : to('nest', m('Step into the middle of the corner'), NEST.x, FLOOR, NEST.z);
  }

  // --- setting up -------------------------------------------------------------------------------------

  begin(i: number): void {
    const run = this.run, here = run.map.at(this.parts[i].camp), fresh = Math.hypot(run.player.pos.x - here.x, run.player.pos.z - here.z) < 0.3;
    if (fresh && (!this.size.small || this.size.room())) this.size.reset(); // (passing by a camp you stay as you are)
    if (i !== 1) this.fort = false; else if (this.fort && fresh) run.stand({ x: 51, y: FLOOR, z: 56, yaw: 0 });
    this.band.clear(); this.tricks.begin();
    this.fights.begin(i);
    this.safe = null;
    this.props.reset((id) => (id === 'yard' || id === 'grille' ? i === 0 : id === 'desk' || id === 'plane' ? i <= 2 : id === 'bridge' ? i <= 3 : i <= 1));
    if (i > 0) this.props.shut('yard', false, true);
    if (i > 2) { this.props.shut('desk', false, true); this.props.shut('plane', false, true); }
    this.keys.reset();
    this.plane.reset(i > 2);
    this.shelf.reset();
    this.cat.begin(i === 4);
    this.stood = this.leaving = 0;
    this.low = false; this.step = 0;
    // (at a camp by the curtain the picture is there at once; on the way it glides)
    const c = this.run.map.at(this.parts[i].camp), p = this.run.player.pos, now = Math.hypot(p.x - c.x, p.z - c.z) < 0.3;
    if (this.run.party) this.places(true); else { this.run.view.set(i === 2 ? ABOVE : i === 3 ? ALONG : null, now ? 0 : undefined); if (now) this.run.view.cut(); }
    this.wind('grille', this.props.tower('grille').state === 'down');
    this.hunt.begin(i === 1);
    this.bump = 0; this.still = false; this.hunt.easy = false;
  }

  /** On foot past a camp: only what lies behind is settled; what stands about stays as you left it. */
  override pass(i: number): void {
    if (i !== 1) this.fort = false;
    this.fights.pass(i); this.safe = null;
    this.props.shut('yard', false, true);
    if (i > 2) { this.props.shut('desk', false, true); this.props.shut('plane', false, true); if (this.plane.state !== 'there' && !this.run.party) this.plane.reset(true); }
    this.stood = this.leaving = 0;
    if (!this.run.party) { this.step = 0; if (i < 3) this.low = false; }
    if (!this.run.party) this.run.view.set(i === 2 ? ABOVE : i === 3 ? ALONG : null);
    this.hunt.begin(i === 1); this.hunt.easy = false;
    if (i === 4) this.cat.begin(true);
  }
  /** (its people are there while you are still on the way: over the yard, up to the desk, in the plane, along the lower board) */
  override get soon(): number {
    const i = this.here, p = this.run.player.pos, near = (id: string, d: number): boolean => { const c = this.run.map.at(id); return Math.hypot(p.x - c.x, p.z - c.z) < d; };
    if (i === 0) return this.props.shutters.some((q) => q.def.id === 'yard' && q.open) && p.z < 88 && near('camp:rug', 22) ? 1 : 0;
    if (i === 1) return p.y > FLOOR + 3 && near('camp:desk', 26) ? 2 : 1;
    if (i === 2) return this.plane.flying ? 3 : 2;
    return i === 3 && this.low && p.x < 50 ? 4 : i;
  }

  private pressed(id: string): void {
    if (id === 'yard') { this.props.shut('yard', false); this.fights.start(1); }
    if (id === 'desk') this.fights.start(3);
  }
  private won(n: number): void {
    if (n === 3) this.props.shut('desk', false);
    if (n === 4) this.props.shut('plane', false);
  }
  /** on the lower board of the shelf already */
  private low = false;
  get below(): boolean { return this.low; }
  override get cast(): Cast { return giantCast; }
  override launched(): void { this.tricks.shot = 0.7; }
  /** the cat is after you, or you are after it */
  override get tense(): boolean {
    const p = this.run.player.pos, c = this.hunt.body.pos;
    return this.cat.on || (this.here === 1 && !this.run.home && this.hunt.shows && Math.hypot(p.x - c.x, p.z - c.z) < 13 && !(this.size.small && this.hides.some((h) => Math.abs(h.x - p.x) < 2.6 && Math.abs(h.z - p.z) < 2.6)));
  }

  /** Off the desk, or through a hole in the shelf: back a little way. */
  private edges(): void {
    const run = this.run, p = run.player, q = p.pos;
    if (p.dead || p.untouchable) return;
    // (over the row of books at the shelf's foot there is nothing, and no way back)
    if (p.onGround && q.y < FLOOR + 5 && q.x > 42 && q.x < 98 && q.z > 12 && q.z < 26 && !run.home) { run.back(run.camp(), 0); return; }
    if (this.here === 2) {
      if (p.onGround && q.y > DESK - 0.1 && q.x > 97.5) this.safe = { x: q.x, y: DESK, z: q.z };
      if (!this.plane.flying && q.y < DESK - 4) run.back(this.safe && this.free(this.safe) ? this.safe : run.camp(), 2);
    } else if (this.here === 3 && q.x > 36 && q.z < 13) {
      if (q.x > 117.5 && q.y < UPPER - 0.7) { this.low = true; p.clearFall(); }
      const y = this.low ? LOWER : UPPER;
      let best: Spot | null = null;
      for (const s of run.map.all('safe')) if (s.y === y && (this.low ? s.x > q.x - 0.5 : s.x < q.x + 0.5) && (!best || Math.abs(s.x - q.x) < Math.abs(best.x - q.x))) best = s;
      if (q.y < y - 3) run.back(best ?? run.camp(), 2);
    }
  }
  private free(s: Spot): boolean { const w = this.run.world; return w.isSolidAt(Math.floor(s.x), s.y - 1, Math.floor(s.z)) && !w.isSolidAt(Math.floor(s.x), s.y, Math.floor(s.z)); }

  // --- each frame ---------------------------------------------------------------------------------------

  update(dt: number, real: number): void {
    const run = this.run, p = run.player;
    if (run.party) this.places();
    this.size.update(real);
    this.tricks.update(dt);
    this.band.update(dt, real);
    this.props.update(dt);
    this.fights.update(dt, real);
    this.hunt.update(dt, !!this.fights.on);
    const big = run.actors.list.find((a) => !!BIG[a.kind.id] && !a.dead);
    if (this.here === 3 && this.soon === 4) this.cat.early();
    this.cat.update(dt, real);
    this.leave(real);
    run.ui.foe(this.cat.on ? this.cat.name : big ? BIG[big.kind.id]! : null, this.cat.on ? this.cat.hp / this.cat.maxHp : big ? big.hp / big.maxHp : 0);
    for (let i = 0; i < this.treats.length; i++) this.treasure(real, i);
    this.keys.update(dt, this.here >= 1 && this.here <= 3);
    this.plane.update(dt, this.here === 2 || this.here === 3);
    this.shelf.update(dt, this.here === 3 || this.plane.flying);
    if (this.here === 0 && p.pos.z < 109 && p.pos.z > 106 && !this.size.small) this.bump += real;
    if (this.fights.on?.d.n === 2) this.fort = true; else if (this.here === 1 && this.fights.get(2).state === 'done') this.fort = false;
    { const id = this.goal()?.id ?? ''; if (id !== this.task) { this.task = id; this.since = 0; } else if (!this.fights.on && !p.dead) this.since += real; }
    this.edges();
    if (this.here >= 3 && run.view.shot === ALONG && p.pos.x < 34.2 && !p.dead) run.view.set(null); // out by the keyhole
    if (run.view.shot) run.view.wide = this.plane.flying ? 1 : this.cat.within ? (this.size.small ? 0.8 : 0.95) : this.size.small ? 0.66 : this.fights.on ? 1.08 : 0.9;
    this.shine(real);
    const g = this.size.small ? 'giant-big' : 'giant-small';
    if (this.glyph !== g) (this as { glyph: string }).glyph = g;
    this.place.update(real);
  }

  /** Out by the light, once it sleeps. */
  private leave(dt: number): void {
    const run = this.run, p = run.player, d = this.door;
    d.shut = this.cat.won;
    d.update(dt, p.pos.x, p.pos.y, p.pos.z);
    if (!this.cat.won) return;
    if (this.leaving > 0) { if ((this.leaving -= dt) <= 0) run.finish(); return; }
    if (Math.abs(p.pos.z - 44) < 30) shimmer(NEST.x, FLOOR, 44, 1.4, dt, 20);
    this.stood = !p.dead && Math.abs(p.pos.x - NEST.x) < 1.8 && Math.abs(p.pos.z - 44) < 1.2 ? this.stood + dt : 0;
    if (this.stood < 0.35) return;
    this.leaving = 3.2;
    const s = Math.round(run.save.time);
    run.sfx('title');
    run.ui.title(m('The room\'s gone quiet'), m('{time}, longest combo {n}', { time: `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`, n: run.combat.tally.best }));
  }

  /** Four yellow hearts for whoever finds a hidden place. Each once a run. */
  private treasure(dt: number, i: number): void {
    const s = this.treats[i], p = this.run.player, bag = this.run.save.bag ??= {}, key = `treasure${i + 1}`;
    if (bag[key]) return;
    const d = Math.hypot(p.pos.x - s.x, p.pos.y - s.y, p.pos.z - s.z);
    if (d > 26) return;
    shimmer(s.x, s.y, s.z, 0.6, dt, 26);
    if (d > 1.4 || p.dead) return;
    bag[key] = 1;
    p.addEffect('absorption', 240, 1);
    p.hp = 20;
    this.run.sfx('camp');
    this.run.host.toast(m('Four extra yellow hearts. Well spotted'));
    for (let n = 0; n < 24; n++) shimmer(s.x, s.y, s.z, 1.2, 1, 99);
  }

  /** The light that goes with you where the camera stands back, and the colour of the air by place. */
  private shine(dt: number): void {
    const run = this.run, p = run.player.pos, a = this.air, k = 1 - Math.exp(-2.5 * dt), away = run.view.shot ? 1 : 0;
    U.uIn.value.set(p.x, p.y + 2.6, p.z + (run.view.shot?.kind === 'side' ? 3 : 0));
    const desk = this.here === 2 && !this.plane.flying ? 1 : 0;
    LIT.setRGB(0.95 * away, 0.85 * away, 0.74 * away).multiplyScalar(desk ? 0.55 : 1); U.uYou.value.lerp(LIT, k);
    LIT.setRGB(0.3 + 0.35 * desk + 0.5 * away, 0.32 + 0.18 * desk + 0.45 * away, 0.46 - 0.06 * desk + 0.36 * away); a.sky.lerp(LIT, k);
  }

  // --- your own ------------------------------------------------------------------------------------------

  private day: Morning | null = null;
  override home(): void {
    this.size.reset(); this.hunt.begin(false); this.keys.reset(); this.plane.reset(false);
    this.day = new Morning(this.run, this.size, this.props, this.place, this.cat, this.air);
    this.cues = this.day.cues();
  }
  override dwell(dt: number): void { this.day!.update(dt); this.keys.update(dt, true); this.plane.update(dt, false); }
  override dwellers(): Dweller[] {
    return [{ kind: roam(KINDS.beetle, { hp: 14, dmg: 2, reach: 1.5, speed: 4 }), drop: [[TOY.GOLD, 2, 0.6], [I.GOLD_NUGGET, 2, 0.4]] }, { kind: roam(KINDS.soldier, { hp: 20, dmg: 3, reach: 2.4, speed: 3, wind: 0.7, blow: 'thrust' }), drop: [[TOY.RED, 3, 0.7], [TOY.BUTTON_CREAM, 2, 0.4]] }];
  }

  // --- what the run asks ----------------------------------------------------------------------------------

  override ability(): boolean { return this.size.turn(); }
  override get charged(): boolean { return !this.size.held; }
  override readonly glyph: string = 'giant-small';
  override get boss(): CatBoss { return this.cat; }
  override mood(): { small: number; inside: number } { this.heard.small = this.size.k; this.heard.inside = this.cat.within ? 1 : 0; return this.heard; }
  override bounds(): [number, number] { return [FLOOR - 14, 150]; }
  override rescue(): Spot | null { if (this.day) return this.day.safe; return this.cat.rescue() ?? this.safe; }
  override ready(i: number): boolean { const p = this.run.player; return p.onGround && !this.plane.flying && Math.abs(p.pos.y - this.run.map.at(this.parts[i].camp).y) < 6 && this.fights.ready(i); }
  override beaten(a: Actor): void { if (a.kind.weight > 0.9) cogs(a.pos.x, a.my, a.pos.z, 20); }

  dispose(): void {
    this.day?.dispose(); this.feat.dispose();
    this.run.player.resize(1);
    setRun(null); setTricks(null);
    this.fights.dispose(); this.band.dispose(); this.props.dispose(); this.hunt.dispose(); this.keys.dispose(); this.plane.dispose(); this.shelf.dispose(); this.cat.dispose(); this.door.dispose(this.run.scene); this.place.dispose(); this.set.dispose();
    U.uFlash.value = 0; U.uYou.value.setRGB(0, 0, 0);
  }
}

// (this file is fetched when the gate comes near: the room is painted while the player walks up)
prepare(roomOf(riftMap('giant')));
