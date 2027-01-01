// One part of the unfinished world. Only one is there at a time: it is made when
// you come to its camp and taken down when you go on, each with its own view,
// its own rule and its own light. level.ts strings them together.

import * as THREE from 'three';
import type { Mood } from '../audio';
import type { Spot } from '../build';
import type { Actor } from '../run/Actors';
import type { RiftBoss } from '../run/Boss';
import type { Feat } from '../run/Great';
import type { Air, Cue, Goal } from '../run/Level';
import type { Run } from '../run/Run';
import type { Msg } from '../../i18n';

/** Air out of plain numbers: fog, top, low, ambient, sky, key (all linear). */
export function air(fog: number[], top: number[], low: number[], ambient: number[], sky: number[], key: number[], near: number, far: number, dir: [number, number, number] = [0.4, 0.8, 0.35], open = false): Air {
  const c = (a: number[]): THREE.Color => new THREE.Color(a[0], a[1], a[2]);
  return { fog: c(fog), top: c(top), low: c(low), ambient: c(ambient), sky: c(sky), key: c(key), dir: new THREE.Vector3(...dir).normalize(), near, far, open };
}

export interface Foe { name: Msg; k: number }

export abstract class Stage {
  abstract readonly air: Air;
  cues: Cue[] = [];
  /** the light at its end is lit */
  done = false;
  /** the strong one here: its name and what it has left */
  foe: Foe | null = null;
  constructor(readonly run: Run) {}
  /** From its camp, everything as at the start. */
  abstract begin(): void;
  /** where it goes on in here (nothing said: to the light at its end) */
  goal(): Goal | null { return null; }
  /** the great one of the rift this part comes from */
  get feat(): Feat | null { return null; }
  /** all of them that may be used in here (drawn once behind the curtain) */
  get feats(): Feat[] { return this.feat ? [this.feat] : []; }
  /** the button is meant for something that lies there (then who has nothing new to say lets it by) */
  wants(): boolean { return false; }
  abstract update(dt: number, real: number): void;
  abstract dispose(): void;
  ability(): boolean | null { return null; }
  get charged(): boolean { return this.run.flip.ready; }
  get glyph(): string { return 'flip'; }
  pace(): number { return 1; }
  mood(): Partial<Mood> | null { return null; }
  bounds(): [number, number] { return [-6, 166]; }
  rescue(): (Spot & { up?: 1 | -1 }) | null { return null; }
  beaten(_a: Actor): void { /* */ }
  slammed(_n: number): void { /* */ }
  get boss(): RiftBoss | null { return null; }
  /** which theme the music plays (audio/patch.ts) */
  tune = 0;
}
