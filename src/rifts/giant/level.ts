// The Giant's Room, played: the gap under the door (learn to be small), the rug
// (the cat is out), the desk (from above, shut in with the toys), the shelf (by
// paper plane, then along the books) and the cat's corner. The map says where
// things are (map.ts, room.ts); each place has a file of its own.

import * as THREE from 'three';
import { m, type Msg } from '../../i18n';
import { riftMap, type Spot } from '../build';
import type { Actor } from '../run/Actors';
import { Level, type Air, type Cue, type Part } from '../run/Level';
import type { Run } from '../run/Run';
import { RiftUI } from '../run/UI';
import { Curtain, shimmer } from '../city/foeLights';
import { Band } from './band';
import { BIG, Fights } from './fights';
import { cogs, setBand, setRun } from './foes';
import { CatBoss } from './boss';
import { Keys } from './desk';
import { I } from '../../engine/Blocks';
import { roam, type Dweller } from '../home/Life';
import { KINDS } from './foes';
import { Morning } from './morning';
import { TOY } from './toys';
import { NEST } from './mapCat';
import { Hunt } from './hunt';
import { DESK } from './mapDesk';
import { LOWER, UPPER } from './mapShelf';
import { Props } from './props';
import { FLOOR, roomOf } from './room';
import { GiantScene } from './scene';
import { prepare, RoomSet, U } from './set';
import { ALONG, Plane, ShelfLife } from './shelf';
import { Size } from './size';
import './giant.css';

/** the desk from above, the window at the top of the picture */
const LIT = new THREE.Color();
const ABOVE = { kind: 'top' as const, yaw: -Math.PI / 2, dist: 20, pitch: -1.15, wide: 15, tall: 52 };

export class Giant extends Level {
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
  private heard = { small: 0, inside: 0 };

  constructor(run: Run) {
    super(run);
    const room = roomOf(run.map);
    this.size = new Size(run);
    this.band = new Band(run);
    setBand(run, this.band); setRun(run);
    this.set = new RoomSet(run.scene, run.host.renderer, room);
    this.place = new GiantScene(run);
    this.props = new Props(run, room, this.size, { pad: (id) => this.pressed(id), fell: (t, b) => { if (t.def.id === 'grille') this.wind('grille', true); this.hunt.bonk(b, t); }, pushing: () => { /* */ } });
    this.fights = new Fights(run, this.band, [
      { n: 1, part: 0, asked: true, y: FLOOR, pen: { x0: 56, z0: 91, x1: 86, z1: 103.8 }, waves: [[['beetle', 3]], [['beetle', 2], ['soldier', 1]]], gates: [[72.5, 90.9, 3.4, false, 4]] },
      { n: 2, part: 1, y: FLOOR, pen: { x0: 42, z0: 36, x1: 58, z1: 52 }, waves: [[['soldier', 2], ['beetle', 2]], [['top', 1], ['beetle', 3]], [['soldier', 2], ['top', 2]]], gates: [[50.5, 53, 1.4, false, 1.2], [59, 43.5, 1.4, true, 1.2]] },
      { n: 3, part: 2, asked: true, y: DESK, pen: { x0: 97, z0: 80, x1: 124, z1: 91 }, waves: [[['beetle', 3], ['top', 1]], [['top', 2], ['soldier', 1]]] },
      { n: 4, part: 2, y: DESK, pen: { x0: 97, z0: 42, x1: 124, z1: 67 }, waves: [[['beetle', 4], ['soldier', 1]], [['soldier', 2], ['top', 2], ['beetle', 2]], [['beetle', 3], ['top', 2], ['soldier', 2]], [['major', 1], ['beetle', 1]]] },
      { n: 5, part: 3, y: UPPER, pen: { x0: 69, z0: 4, x1: 86, z1: 11 }, waves: [[['beetle', 4]], [['soldier', 2], ['beetle', 2]], [['top', 2], ['soldier', 2]]], gates: [[69.2, 7.5, 7, true, 9], [85.8, 7.5, 7, true, 9]], most: 5 },
      { n: 6, part: 3, y: LOWER, pen: { x0: 73, z0: 4, x1: 90, z1: 11 }, waves: [[['top', 2], ['beetle', 2]], [['soldier', 3], ['beetle', 2]], [['beetle', 3], ['soldier', 2], ['top', 2]]], gates: [[73.2, 7.5, 7, true, 9], [89.8, 7.5, 7, true, 9]], most: 5 },
    ], (n) => this.won(n));
    this.hunt = new Hunt(run, this.place, this.size);
    this.keys = new Keys(run);
    this.plane = new Plane(run, this.size);
    this.shelf = new ShelfLife(run);
    this.cat = new CatBoss(run, this.place, this.size, this.band, this.props, (hp) => this.fights.hearts(hp));
    this.door = new Curtain(run.scene, NEST.x, FLOOR + 3, 44, 3.4, 6);
    this.treats = run.map.all('treasure');
    this.cues = this.hints();
  }

  private wind(id: string, on: boolean): void { for (const w of this.props.winds) if (w.id === id) w.on = on; }

  // --- hints -----------------------------------------------------------------------------------------

  private hints(): Cue[] {
    const run = this.run, p = run.player, sz = this.size, key = (): { key: Msg } => ({ key: RiftUI.key() });
    const light = (x: Msg, touch: boolean): Msg => { if (touch) run.ui.glow(true); return x; };
    const by = (id: string): boolean => { const t = this.props.tower(id); return t.state === 'stand' && Math.hypot(p.pos.x - (t.def.x0 + t.def.x1) / 2, p.pos.z - (t.def.z0 + t.def.z1) / 2) < 8; };
    return [
      { id: 'shrink', when: () => run.part === 0 && p.pos.z > 107 && p.pos.z < 119 && !sz.small, done: () => sz.changes > 0,
        text: (touch) => light(touch ? m('The gap is low. Tap the arrows button to shrink') : m('The gap is low. Press {key} to shrink', key()), touch) },
      { id: 'press', when: () => run.part === 0 && p.pos.z < 104 && !this.props.isDown('yard') && (sz.small || this.props.weak > 0), done: () => this.props.isDown('yard'),
        text: (touch) => light(touch ? m('Too light for the button. Tap again to grow, then step on it') : m('Too light for the button. Press {key} to grow, then step on it', key()), touch) },
      { id: 'push', when: () => run.part === 0 && by('grille') && p.pos.z < 90, done: () => this.props.pushed > 0, text: () => m('Full size is strong. Walk against the big brick to push it over') },
      { id: 'air', when: () => run.part === 0 && this.props.tower('grille').state === 'down' && p.pos.z < 90 && p.pos.z > 79, done: () => p.pos.y > FLOOR + 6,
        text: (touch) => light(touch ? m('Small, you weigh nothing. Shrink over the grille and let the warm air lift you') : m('Small, you weigh nothing. Press {key} over the grille and let the warm air lift you', key()), touch) },
      { id: 'cat', when: () => run.part === 1 && this.hunt.shows, done: () => this.hunt.fooled > 0 || this.hunt.gone,
        text: (touch) => light(m('Small and under something, the cat can\'t see you. Run from one hiding place to the next'), touch) },
      { id: 'tower', when: () => run.part === 1 && ['t1', 't2', 't3'].some((t) => by(t)) && !sz.small, done: () => this.hunt.hits > 0, text: () => m('A tower on its head sends the cat off for a while') },
      { id: 'hole', when: () => run.part === 1 && Math.hypot(p.pos.x - 50.5, p.pos.z - 55) < 5, done: () => p.pos.z < 52, text: (touch) => light(m('In by the mouse hole. The cat can\'t follow'), touch) },
      { id: 'lane', when: () => this.hunt.state === 'lane' || this.hunt.state === 'wiggle', done: () => this.hunt.gone, text: () => m('It is right behind you. Get past the tower and push it over on the cat') },
      { id: 'heater', when: () => run.part === 1 && p.pos.x > 88 && p.pos.z > 62 && p.pos.z < 76, done: () => p.pos.y > FLOOR + 8, text: (touch) => light(m('Warm air goes up to the desk. Be small'), touch) },
      { id: 'crack', when: () => run.part === 2 && p.pos.z > 74 && p.pos.z < 80 && this.fights.get(3).state === 'wait', done: () => p.pos.z > 81, text: (touch) => light(m('There is a crack under the eraser'), touch) },
      { id: 'keys', when: () => this.fights.get(4).state === 'on', done: () => this.keys.flung > 2, text: () => m('A key springs up when you step off it. Lead them over the keys') },
      { id: 'heavy', when: () => run.part === 2 && this.plane.state === 'wait' && this.fights.get(4).state === 'done' && p.pos.z < 43, done: () => this.plane.state !== 'wait', text: (touch) => light(m('The plane carries only what weighs nothing. Shrink on it'), touch) },
      { id: 'fly', when: () => this.plane.state === 'fly', done: () => this.plane.state === 'there', text: () => m('Hold jump to climb, let go to sink') },
      { id: 'bridge', when: () => run.part === 3 && !this.low && by('bridge'), done: () => this.props.tower('bridge').state !== 'stand', text: () => m('Push the tall book over and it is a bridge') },
      { id: 'bob', when: () => run.part === 3 && !this.low && p.pos.x > 90 && p.pos.x < 100 && this.shelf.hits > 0, done: () => p.pos.x > 101, text: (touch) => light(m('It swings over the heads of the small'), touch) },
      { id: 'out', when: () => run.part === 3 && this.low && p.pos.x < 49, done: () => p.pos.x < 36, text: (touch) => light(m('A keyhole. It leads out'), touch) },
      { id: 'boxes', when: () => this.cat.phase === 1 && (this.cat.state === 'prowl' || this.cat.state === 'gather' || this.cat.state === 'land') && this.cat.log.stuck === 0, done: () => this.cat.log.stuck > 0, text: () => m('Stand by a shoebox when it is about to leap, then get out of the way') },
      { id: 'in', when: () => this.cat.state === 'stuck', done: () => this.cat.log.ins > 0, text: (touch) => light(m('It is stuck. Shrink in the ring and its breath takes you in'), touch) },
      { id: 'wheel', when: () => this.cat.within && sz.small && !!this.cat.works.wheel && Math.abs(this.cat.works.wheel.pos.x - p.pos.x) < 9, done: () => this.cat.cogs > 0 || (this.cat.works.wheel?.hp ?? 99) < 30, text: (touch) => light(m('Full size, and knock the wheel out'), touch) },
      { id: 'seal', when: () => this.cat.spent, done: () => this.cat.won, text: (touch) => (touch ? m('Tap to throw the orb of light') : m('Attack to throw the orb of light')) },
    ];
  }

  // --- setting up -------------------------------------------------------------------------------------

  begin(i: number): void {
    if (!this.size.small || this.size.room()) this.size.reset();
    this.band.clear();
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
    this.low = false;
    // (at a camp by the curtain the picture is there at once; on the way it glides)
    const c = this.run.map.at(this.parts[i].camp), p = this.run.player.pos, now = Math.hypot(p.x - c.x, p.z - c.z) < 0.3;
    this.run.view.set(i === 2 ? ABOVE : i === 3 ? ALONG : null, now ? 0 : undefined);
    if (now) this.run.view.cut();
    this.wind('grille', this.props.tower('grille').state === 'down');
    this.hunt.begin(i === 1);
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

  /** Off the desk, or through a hole in the shelf: back a little way. */
  private edges(): void {
    const run = this.run, p = run.player, q = p.pos;
    if (p.dead || p.untouchable) return;
    if (run.part === 2) {
      if (p.onGround && q.y > DESK - 0.1 && q.x > 97.5) this.safe = { x: q.x, y: DESK, z: q.z };
      if (!this.plane.flying && q.y < DESK - 4) run.back(this.safe && this.free(this.safe) ? this.safe : run.camp(), 2);
    } else if (run.part === 3 && q.x > 36 && q.z < 13) {
      if (q.x > 117.5 && q.y < UPPER + 0.5) { this.low = true; p.clearFall(); }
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
    this.size.update(real);
    this.band.update(dt, real);
    this.props.update(dt);
    this.fights.update(dt, real);
    this.hunt.update(dt, !!this.fights.on);
    const big = run.actors.list.find((a) => !!BIG[a.kind.id] && !a.dead);
    this.cat.update(dt, real);
    this.leave(real);
    run.ui.foe(this.cat.on ? this.cat.name : big ? BIG[big.kind.id]! : null, this.cat.on ? this.cat.hp / this.cat.maxHp : big ? big.hp / big.maxHp : 0);
    for (let i = 0; i < this.treats.length; i++) this.treasure(real, i);
    this.keys.update(dt, run.part >= 1 && run.part <= 3);
    this.plane.update(dt, run.part === 2 || run.part === 3);
    this.shelf.update(dt, run.part === 3 || this.plane.flying);
    this.edges();
    if (run.part >= 3 && run.view.shot === ALONG && p.pos.x < 34.2 && !p.dead) run.view.set(null); // out by the keyhole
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
    run.ui.title(m('The room is asleep'), m('{time}, longest combo {n}', { time: `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`, n: run.combat.tally.best }));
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
    this.run.host.toast(m('Four yellow hearts, for looking around'));
    for (let n = 0; n < 24; n++) shimmer(s.x, s.y, s.z, 1.2, 1, 99);
  }

  /** The light that goes with you where the camera stands back, and the colour of the air by place. */
  private shine(dt: number): void {
    const run = this.run, p = run.player.pos, a = this.air, k = 1 - Math.exp(-2.5 * dt), away = run.view.shot ? 1 : 0;
    U.uIn.value.set(p.x, p.y + 2.6, p.z + (run.view.shot?.kind === 'side' ? 3 : 0));
    const desk = run.part === 2 && !this.plane.flying ? 1 : 0;
    LIT.setRGB(0.95 * away, 0.85 * away, 0.74 * away).multiplyScalar(desk ? 0.55 : 1); U.uYou.value.lerp(LIT, k);
    LIT.setRGB(0.3 + 0.35 * desk + 0.5 * away, 0.32 + 0.18 * desk + 0.45 * away, 0.46 - 0.06 * desk + 0.36 * away); a.sky.lerp(LIT, k);
  }

  // --- your own ------------------------------------------------------------------------------------------

  private day: Morning | null = null;
  override home(): void {
    this.size.reset(); this.keys.reset(); this.plane.reset(false);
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
  override ready(i: number): boolean { return this.run.player.onGround && !this.plane.flying && this.fights.ready(i); }
  override beaten(a: Actor): void { if (a.kind.weight > 0.9) cogs(a.pos.x, a.my, a.pos.z, 20); }

  dispose(): void {
    this.day?.dispose();
    this.run.player.resize(1);
    setRun(null);
    this.fights.dispose(); this.band.dispose(); this.props.dispose(); this.hunt.dispose(); this.keys.dispose(); this.plane.dispose(); this.shelf.dispose(); this.cat.dispose(); this.door.dispose(this.run.scene); this.place.dispose(); this.set.dispose();
    U.uFlash.value = 0; U.uYou.value.setRGB(0, 0, 0);
  }
}

// (this file is fetched when the gate comes near: the room is painted while the player walks up)
prepare(roomOf(riftMap('giant')));
