// What one rift has to bring: its parts, its air and what happens in them.

import type * as THREE from 'three';
import { m, type Msg } from '../../i18n';
import type { Spot } from '../build';
import type { Mood } from '../audio';
import type { Dweller } from '../home/Life';
import type { Actor, Kind } from './Actors';
import type { Manner } from './Manner';
import type { RiftBoss } from './Boss';
import type { Cast } from '../folk/cast';
import type { Feat } from './Great';
import type { Run } from './Run';
import type { Shared } from '../together/Party';

/** Air and light of a place (all colours linear). */
export interface Air {
  /** haze at eye level, the sky above and the glow below it */
  fog: THREE.Color; top: THREE.Color; low: THREE.Color;
  /** light that reaches everything, and what open sky adds */
  ambient: THREE.Color; sky: THREE.Color;
  /** a sun or moon (dir points to it) that throws shadows; black = none */
  key: THREE.Color; dir: THREE.Vector3;
  near: number; far: number;
  /** nothing lies beyond what is seen: the haze needn't hide where the land stops loading */
  open?: boolean;
}

export interface Part {
  name: Msg;
  /** the mark (RiftMap) you start this part at; its y is where the soles go */
  camp: string;
  /** other marks this camp has been at: what stands there is kept as well */
  was?: string[];
  /** which face that is on */
  up?: 1 | -1;
}

/** A hint tied to a place and a moment: shown while `when` holds, away once
 *  `done` does, and lit again if it takes the player long. */
export interface Cue { id: string; when(): boolean; done(): boolean; text(touch: boolean): Msg }

/** Where it goes on: one short line, and the place itself. */
export interface Goal {
  /** another id = something new to do (said large once) */
  id: string; text: Msg; at?: { x: number; y: number; z: number };
  /** somebody to beat: the mark shows in a fight too, while they are out of sight */
  foe?: boolean;
  /** no way over the ground: the lights go as the crow flies */
  straight?: boolean;
  /** how far it still is, where that isn't the distance to `at` */
  left?: number;
}

export interface Flight { x: number; y: number; z: number; dx: number; dy: number; dz: number }
export abstract class Level {
  abstract readonly parts: Part[];
  abstract readonly air: Air;
  cues: Cue[] = [];
  /** everyone who may turn up here: drawn once behind the curtain on the way in */
  readonly kinds: Readonly<Record<string, Kind>> = {};
  constructor(protected run: Run) {}
  /** Set part `i` up from the start: on entering, on reaching it, after a fall. */
  abstract begin(i: number): void;
  /** Camp `i` is reached on foot, in full view: what the player sees goes on as it
   *  is. (A level that doesn't say how sets the part up as after a fall.) */
  pass(i: number): void { this.begin(i); }
  /** Once a frame, before the creatures move. `dt` stops while they do. */
  abstract update(dt: number, real: number): void;
  /** The run is over for good and the land is the player's own: called once, in
   *  place of begin(). Put out what belongs to the run and leave the scenery;
   *  what was shut in the map itself is opened in build.ts (HOMES). */
  home(): void { /* as the map has it */ }
  /** Then once a frame, in place of update(). */
  dwell(_dt: number): void { /* nothing moves */ }
  /** Who still lives in the dark places of it then (home/Life.ts). */
  dwellers(): Dweller[] { return []; }
  /** May camp `i` be taken now? */
  ready(_i: number): boolean { return true; }
  /** The player is beyond camp `i` without having come by it: it counts as reached. */
  past(_i: number): boolean { return false; }
  /** What the player is to do now. Unless a level knows better: on to the next camp. */
  goal(): Goal | null {
    const n = this.run.part + 1, q = this.parts[n];
    return q ? { id: `camp${n}`, text: m('On to: {name}', { name: q.name }), at: this.run.map.at(q.camp) } : null;
  }
  /** how far the player has really come, whatever camp they would wake up at (another go may have fewer) */
  get leg(): number { return this.run.part; }
  /** the part that comes into sight next: people are at their places in it before you can see them */
  get soon(): number { return this.leg; }
  /** one may go where only somebody small fits */
  readonly tight: boolean = false;
  /** Ground that isn't made of blocks (a lift, a loose stone): is there some under this point? */
  footing(_x: number, _y: number, _z: number): boolean { return false; }
  beaten(_a: Actor): void { /* a creature was beaten */ }
  slammed(_n: number): void { /* the player came down on n creatures */ }
  /** Below or above this the player has fallen out of the place. */
  bounds(): [number, number] { return [-6, 166]; }
  /** Where to be put back after falling out, without starting the part again. */
  rescue(): (Spot & { up?: 1 | -1 }) | null { return null; }
  /** where the camera is, when the player's eyes aren't it */
  pose(): { x: number; y: number; z: number; yaw: number; pitch: number } | null { return null; }
  /** What its creatures are made of, to the ear (a kind can say otherwise). */
  readonly made: 'wood' | 'tile' | 'metal' | 'soft' = 'soft';
  /** How blows look here. */
  abstract readonly manner: Manner;
  /** The place is light as paper: fire and the like show as paint there, not as light. */
  readonly paper: boolean = false;
  /** The boss, if the level has one (name, bar, music and the sealing throw go by it). */
  get boss(): RiftBoss | null { return null; }
  /** The ability key: true or false = the level's own rule took it (and whether it
   *  worked); null = gravity turns over, as in the city. */
  ability(): boolean | null { return null; }
  /** Its power let off all at once (Great.ts). */
  readonly feat: Feat | null = null;
  /** how large friends see you, where that is not your size (null: it is) */
  get looms(): number | null { return null; }
  /** Somebody to fight, not a thing that can be struck. */
  counts(a: Actor): boolean { return a.maxHp < 9000; }
  /** a blow to this one fills it */
  fills(a: Actor): boolean { return this.counts(a); }
  /** The blow right after the ability (or after a dodge at the last moment, `counter`):
   *  this rift's own, done here with `hit` (times the weapon's strength, push, lift).
   *  False: the usual sweep. */
  follow?(d: { x: number; y: number; z: number }, counter: boolean, hit: (a: Actor, times: number, push: number, lift: number) => boolean): boolean;
  /** is there a use of the ability in hand? (the phone button) */
  get charged(): boolean { return this.run.flip.ready; }
  /** who lives here and is nobody's enemy, and what lies hidden (folk/) */
  get cast(): Cast | null { return null; }
  /** A stroke of ink came down here (the Great Brush): true when the rift's own rule took it. */
  daub(_x: number, _y: number, _z: number): boolean { return false; }
  /** One long stroke of the brush from here along `d`. */
  line(x: number, y: number, z: number, d: { x: number; y: number; z: number }, l: number): void { for (let t = 2; t < l; t += 3) this.daub(x + d.x * t, y + d.y * t, z + d.z * t); }
  /** A gust from here along `d`, `reach` blocks far: what flies turns round. */
  gust(_x: number, _y: number, _z: number, _d: { x: number; y: number; z: number }, _reach: number): void { /* nothing flies */ }
  /** its power is something held: a short tap of the button is free for talking */
  readonly holds: boolean = false;
  /** Something lies where the hand points that the power is meant for (then who has nothing new to say lets it by). */
  wants(): boolean { return false; }
  /** time runs back just now: what will strike again does it at once */
  get turning(): boolean { return false; }
  /** May the player walk through this one just now? (somebody who is being taken back where they came from can't give way) */
  passes(_a: Actor): boolean { return false; }
  /** Something flies along here: a place that isn't straight bends its way. */
  along(_q: Flight): void { /* straight on */ }
  /** The Eave Hook, thrown over to the other street: whoever it catches there within `r` of here comes over. How many. */
  snatch(_x: number, _z: number, _r: number): number { return 0; }
  /** there is another street over your head, and people on it */
  readonly twin: boolean = false;
  /** The player shot themselves off, small (the Slingshot). */
  launched(): void { /* nothing more to it */ }
  /** something hunts the player that isn't one of the creatures: no time for a talk */
  get tense(): boolean { return false; }
  /** what the phone button shows (a class of its own in the level's css); empty: there is nothing to press */
  readonly glyph: string = 'flip';
  /** how fast time goes for the creatures (0 = they stand still) */
  pace(): number { return 1; }
  /** The attack key while something is only being shown: true when that was enough of it. */
  enough(): boolean { return false; }
  /** what the music should know of this place (colour, time, small, water...) */
  mood(): Partial<Mood> | null { return null; }
  /** what the other side of a rift gives, the first time: a thing, what it does, and the last piece of the answer */
  readonly prize: { item: number; note: Msg; clue: string } | null = null;
  /** seconds and falls for a gold medal (twice the time, or three falls more: silver) */
  readonly par: [number, number] = [1500, 2];
  /** What friends who play it together share of it (together/). Null: this one is for one alone so far. */
  get shared(): Shared | null { return null; }
  /** (friends play on) you alone stand at the camp of this part again. */
  returned(_part: number): void { /* nothing to put right */ }
  abstract dispose(): void;
}
