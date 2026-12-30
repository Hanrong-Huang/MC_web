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
import { shimmer } from '../city/foeLights';
import { Band } from './band';
import { BIG, Fights } from './fights';
import { cogs, setBand, setRun } from './foes';
import { Props } from './props';
import { FLOOR, roomOf } from './room';
import { GiantScene } from './scene';
import { prepare, RoomSet, U } from './set';
import { Size } from './size';
import './giant.css';

export class Giant extends Level {
  readonly parts: Part[] = [
    { name: m('The Gap Under the Door'), camp: 'start' },
    { name: m('The Rug'), camp: 'camp:rug' },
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
    this.props = new Props(run, room, this.size, { pad: (id) => this.pressed(id), fell: (t) => { if (t.def.id === 'grille') this.wind('grille', true); }, pushing: () => { /* */ } });
    this.fights = new Fights(run, this.band, [
      { n: 1, part: 0, asked: true, y: FLOOR, pen: { x0: 56, z0: 91, x1: 86, z1: 103.8 }, waves: [[['beetle', 3]], [['beetle', 2], ['soldier', 1]]], gates: [[72.5, 90.9, 3.4, false, 4]] },
      { n: 2, part: 1, y: FLOOR, pen: { x0: 42, z0: 36, x1: 58, z1: 52 }, waves: [[['soldier', 2], ['beetle', 2]], [['top', 1], ['beetle', 3]], [['soldier', 2], ['top', 2]]] },
    ], (n) => this.won(n));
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
    ];
  }

  // --- setting up -------------------------------------------------------------------------------------

  begin(i: number): void {
    this.size.reset();
    this.band.clear();
    this.fights.begin(i);
    this.safe = null;
    this.props.reset((id) => (id === 'yard' || id === 'grille' ? i === 0 : i <= 1));
    if (i > 0) { this.props.shut('yard', false, true); }
    this.wind('grille', this.props.tower('grille').state === 'down');
  }

  private pressed(id: string): void {
    if (id === 'yard') { this.props.shut('yard', false); this.fights.start(1); }
  }
  private won(_n: number): void { /* the way is open */ }

  // --- each frame ---------------------------------------------------------------------------------------

  update(dt: number, real: number): void {
    const run = this.run, p = run.player;
    this.size.update(real);
    this.band.update(dt, real);
    this.props.update(dt);
    this.fights.update(dt, real);
    const big = run.actors.list.find((a) => !!BIG[a.kind.id] && !a.dead);
    run.ui.foe(big ? BIG[big.kind.id]! : null, big ? big.hp / big.maxHp : 0);
    for (let i = 0; i < this.treats.length; i++) this.treasure(real, i);
    if (p.onGround && p.pos.y >= FLOOR - 0.1) this.safe = null;
    const g = this.size.small ? 'giant-big' : 'giant-small';
    if (this.glyph !== g) (this as { glyph: string }).glyph = g;
    this.place.update(real);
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

  // --- what the run asks ----------------------------------------------------------------------------------

  override ability(): boolean { return this.size.turn(); }
  override get charged(): boolean { return !this.size.held; }
  override readonly glyph: string = 'giant-small';
  override mood(): { small: number; inside: number } { this.heard.small = this.size.k; this.heard.inside = 0; return this.heard; }
  override bounds(): [number, number] { return [FLOOR - 14, 150]; }
  override rescue(): Spot | null { return this.safe; }
  override ready(i: number): boolean { return this.fights.ready(i); }
  override beaten(a: Actor): void { if (a.kind.weight > 0.9) cogs(a.pos.x, a.my, a.pos.z, 20); }

  dispose(): void {
    this.run.player.resize(1);
    setRun(null);
    this.fights.dispose(); this.band.dispose(); this.props.dispose(); this.place.dispose(); this.set.dispose();
    U.uFlash.value = 0;
  }
}

// (this file is fetched when the gate comes near: the room is painted while the player walks up)
prepare(roomOf(riftMap('giant')));
