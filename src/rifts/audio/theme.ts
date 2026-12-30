// What a rift brings to be heard: its music and its place.

import type { Kit } from '../../engine/audio/Guest';
import type { LayeredScore } from '../../engine/audio/Layers';
import type { Inst } from '../../engine/audio/score';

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
}

/** A place's own air: what is always there, and what happens far off. */
export interface Place {
  /** once a frame; `still` (0..1) takes everything away before a boss */
  tick(dt: number, now: Now, still: number, water: number): void;
  leave(fade: number): void;
}

export interface Theme {
  /** the main score: exploring and fighting, in layers over one tempo */
  road(now: Now): LayeredScore;
  /** The boss's own score, when it is written. Its phases 0, 1, 2 are the
   *  fight's three stages and 3 the last stretch; ends.won is the ending. */
  boss?(now: Now): LayeredScore;
  /** the layers with faders of their own: id, level, seconds to get there */
  faders(now: Now, set: (id: string, v: number, secs: number) => void): void;
  /** level of the whole, so that it sits where the world's pieces do */
  gain: number;
  place(k: Kit, air: AudioNode): Place;
  /** loaded first, and loaded once those are here */
  calm: readonly Inst[];
  fight: readonly Inst[];
}
