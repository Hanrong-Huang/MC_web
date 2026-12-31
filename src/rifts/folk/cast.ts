// Who lives in a rift besides its creatures: what a level tells about them.
// They are nobody's enemy. What they say depends on how far you are, what you
// have found and how often you came; everything they say can be skipped.
//
//   barks   one line over their head as you come near
//   lines   what they say when you talk to them: the first one that fits and
//           hasn't been said yet, then the `again` ones in turn
//   topics  what you may ask after that (and their wares)

import type { Msg } from '../../i18n';
import type { Model } from '../../engine/mobs/parts';
import type { Run } from '../run/Run';
import type { Someone } from './Someone';

/** What a line may ask about: the run, and what is remembered of this rift for good. */
export interface Here {
  readonly run: Run;
  /** the rift is the player's own */
  readonly home: boolean;
  /** the part of the run you are in (0 at home too) */
  readonly part: number;
  has(flag: string): boolean;
  count(flag: string): number;
  set(flag: string, n?: number): void;
  /** clues found so far */
  readonly clues: number;
}

export interface Line {
  id: string;
  when?(h: Here): boolean;
  /** may be said again, in turn with the others of its kind */
  again?: boolean;
  text: Msg[];
  then?(h: Here): void;
}
export interface Topic {
  id: string; label: Msg;
  when?(h: Here): boolean;
  text?: Msg[] | ((h: Here) => Msg[]);
  then?(h: Here): void;
  /** opens the wares instead */
  shop?: boolean;
  /** asked once and then gone from the list */
  once?: boolean;
}
export interface Good {
  id: string;
  /** a thing for the bag ... */
  item?: number; count?: number;
  /** ... or something else: its name, its picture and what it does */
  name?: Msg; draw?(c: CanvasRenderingContext2D): void; take?(h: Here): void;
  /** something to be told: they say it at once */
  tells?: Msg[];
  line: Msg; price: number;
  /** there is only one */
  once?: boolean;
  when?(h: Here): boolean;
}

/** Where somebody stands; the first that fits holds. `y` is where the soles go. */
export interface Stand { when?(h: Here): boolean; x: number; y: number; z: number; up?: 1 | -1; yaw?: number }

export interface Person {
  id: string; name: Msg;
  /** variant 0: before they are awake (a line drawing), 1: as they are */
  model: Model;
  /** blocks tall, for what is shown over their head */
  tall: number; scale?: number;
  stands: Stand[];
  barks?: Line[]; lines: Line[]; topics?: Topic[]; goods?: Good[];
  pose(s: Someone, dt: number): void;
  /** needs the rift's own rule before there is anybody to talk to (ink) */
  asleep?: boolean;
  /** a sheet of paper: turns its broad side to whoever looks */
  flat?: boolean;
  /** They look different at different times: which of `forms` it is now (0 ..). Variant 1 + that of the model. */
  form?(h: Here): number;
  forms?: number;
  /** 'over': lives on the other street, over your head, and calls across; 'near': hangs the other way up beside you */
  across?: 'over' | 'near';
  /** comes along once awake */
  follows?(h: Here): boolean;
}

/** Something that lies hidden: buttons, a weapon, a page. */
export interface Find {
  id: string;
  x: number; y: number; z: number;
  /** what you get */
  buttons?: number; item?: number; note?: Msg;
  /** looks like this item, but is only to be seen: its note says what it is */
  shows?: number;
  when?(h: Here): boolean;
  /** only a drawing until ink reaches it */
  asleep?: boolean;
  then?(h: Here): void;
}

export interface Cast {
  people: Person[];
  finds: Find[];
  /** what there is to find out here, and the pieces of the answer: flag and the sentence that is kept */
  question: Msg;
  clues: [flag: string, text: Msg][];
  /** The way from here, for whoever is asked: said in one line, and shown by a string of lights to that place. */
  way?(h: Here): { text: Msg; x: number; y: number; z: number } | null;
  /** once a frame while the game runs */
  tick?(h: Here, dt: number): void;
}
