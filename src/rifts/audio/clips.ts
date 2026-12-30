// Recorded sounds of the rifts (public/audio/rift/<file>.mp3), and what they
// take the place of. To add one: put the file there, its name into the 'rift'
// set in AudioSamples.ts, and a line here. Until it has loaded, or without it,
// the built sound of the same name plays (fx.ts, fxBoss.ts).

import type { RiftSfx } from './fx';

export interface Clip {
  /** played in turn, never the same twice running */
  files: readonly string[];
  /** level, dB: over the file as it is */
  db: number;
  /** each time a little louder or softer (dB) and higher or lower (semitones) */
  jitter?: number; tune?: number;
  /** the built sound goes on under it, at this level (default: it is replaced) */
  under?: number;
  /** the music steps back for it: how far (0..1), for how long */
  duck?: [number, number];
}

export const CLIPS: Partial<Record<RiftSfx, Clip>> = {
  // a boss comes in, and goes on to its next stage
  roar: { files: ['roar'], db: -5, duck: [0.6, 1.4] },
  // its last blow: the body lands about 1.9 s in
  fall: { files: ['fall'], db: -3 },
  // waiting for their files: 'dodge', 'close' (slipped away at the last moment),
  // 'heave' (the charged blow), 'break' (a shield or the balance gone), 'impact'
  // (the boss's blows), 'gate' (the door shuts), 'turnOver' (the courtyard goes round), 'hour' and 'turnOn' (the clocktower),
  // 'splash' (the ink), 'cogOut' (the toys)
};

/** What has no built sound of its own yet: the one that stands in for it, and how much louder. */
export const LIKE: Partial<Record<RiftSfx, [RiftSfx, number]>> = {
  dodge: ['swish', 0.8], close: ['flip', 0.7], heave: ['sweep', 1.2], break: ['block', 1], turnOver: ['flip', 1.2],
};

/** Now and then, far off: which files, how often (s), how loud each, how far to a side. */
export interface Stray { id: string; files: readonly { file: string; db: number }[]; every: [number, number]; jitter: number; tune: number; pan: number }
export const STRAYS: Partial<Record<string, readonly Stray[]>> = {
  city: [
    { id: 'chain', files: [{ file: 'chain1', db: -15 }, { file: 'chain2', db: -11 }, { file: 'chain3', db: -7.5 }], every: [12, 28], jitter: 2.5, tune: 1.5, pan: 0.7 },
    { id: 'drip', files: [{ file: 'drip1', db: -18 }, { file: 'drip2', db: -9 }], every: [6, 16], jitter: 2.5, tune: 2.5, pan: 0.8 },
  ],
};
/** seconds at least between two of them */
export const APART = 2;
export const gainOf = (db: number): number => Math.pow(10, db / 20);
