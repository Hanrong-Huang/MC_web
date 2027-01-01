// What a rift brings to be heard: its music, its place, its boss.

import type { Space } from '../../engine/audio/Desk';
import type { Bed } from '../../engine/audio/Beds';
import type { Kit } from '../../engine/audio/Guest';
import type { LayeredScore } from '../../engine/audio/Layers';
import type { Inst } from '../../engine/audio/score';
import type { SampledInst } from '../../engine/AudioSamples';
import type { FxTable } from './fx';

/** The Nether's five places. */
export type Spot = 'glass' | 'hearth' | 'moss' | 'bone' | 'upflow';

/** What the music knows of the moment; scores read it as they write each bar. */
export interface Now {
  /** 1 on the ground, -1 on the ceiling */
  up: 1 | -1;
  /** resting at a camp */
  camp: boolean;
  /** 0 standing still .. 1 running */
  energy: number;
  /** 0 .. 1: how near the boss's door is (the music thins out towards it) */
  omen: number;
  danger: number;
  /** a phone: write fewer notes */
  lean: boolean;
  /** the ink scroll: how much of what you see has its colour (of the dragon, while you fight it) */
  colour: number;
  /** the clocktower: -1 time runs back, 0 it stands, 1 it runs on */
  time: number;
  /** the giant's room: 1 = you are the size of a bean */
  small: number;
  /** ... and 1 = you are inside the cat */
  inside: number;
  /** the Nether: where you are, whose tune is playing (it follows at the end of a line), and how high the lava stands */
  spot: Spot;
  lead: Spot;
  tide: number;
  /** the boss: 0 none, 1 2 3 its stages, 4 the last stretch, 5 beaten and not yet taken */
  act: number;
  /** its health, 1 .. 0 */
  health: number;
  /** the last rift: which theme its part recalls (patch.ts), and which of its boss's four stages this is */
  tune: number;
  stage: number;
  /** which side its belly faces: high and low voices change places with it */
  side: 1 | -1;
}

/** A place's own air: what is always there, and what happens far off. */
export interface Place {
  /** once a frame; `still` (0..1) takes everything away before a boss, at once when it is 1 */
  tick(dt: number, now: Now, still: number, water: number): void;
  leave(fade: number): void;
}

/** The sound a boss is never without. Phones play nothing under about 300 Hz,
 *  so each has a body higher up as well. */
export interface Voice { level: number; build(k: Kit, into: AudioNode, b: Bed): void }

export interface Theme {
  /** the main score: exploring and fighting, in layers over one tempo */
  road(now: Now): LayeredScore;
  /** The boss's own score. Its phases 0, 1, 2 are the fight's three stages, 3 the
   *  last stretch and, with `after`, 4 what plays between the last blow and the
   *  orb closing; ends.won is the ending, four to six seconds. */
  boss?(now: Now): LayeredScore;
  after?: boolean;
  /** For a rift that plays more than one score: which one belongs here now, asked
   *  every frame. When the answer changes, the next one takes over. */
  swap?(now: Now): string;
  /** ... and the phase a boss's score is played in, where that is not simply its stage */
  phase?(now: Now): number;
  /** the layers with faders of their own: id, level, seconds to get there */
  faders(now: Now, set: (id: string, v: number, secs: number) => void): void;
  /** its road follows `time`: backwards, still, forwards */
  timed?: boolean;
  /** level of the whole, so that it sits where the world's pieces do */
  gain: number;
  /** the echo of the place, and another when you are small */
  space: Space;
  spaceSmall?: Space;
  place(k: Kit, air: AudioNode): Place;
  voice?: Voice;
  /** effects only this rift has, or has its own way of doing */
  fx?: FxTable;
  /** loaded first, and loaded once those are here; the boss's as you near its door */
  calm: readonly Inst[];
  fight: readonly Inst[];
  foe?: readonly Inst[];
  /** recordings of its boss's entrance, sent for from this part on */
  comes?: { set: SampledInst; part: number };
}
