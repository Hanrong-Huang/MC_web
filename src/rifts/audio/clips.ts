// Recorded sounds of the rifts (public/audio/rift/<file>.mp3), and what they
// take the place of. To add one: put the file there, its name into the 'rift'
// set in AudioSamples.ts, and a line here. Until it has loaded, or without it,
// the built sound of the same name plays (fx.ts, fxBoss.ts).

import type { RiftSfx } from './fx';

export interface Clip {
  /** the folder, and set, it is in (default: 'rift') */
  set?: 'time';
  /** played in turn, never the same twice running */
  files: readonly string[];
  /** level, dB: over the file as it is */
  db: number;
  /** ... and each file by itself, on top */
  each?: readonly number[];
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
  // what a blow meets: over the built `hit`, which climbs with the combo
  hitWood: { files: ['hit-wood-1', 'hit-wood-2'], db: -6, each: [0, 1.4], jitter: 1.5, tune: 0.7 },
  hitTile: { files: ['hit-tile-1', 'hit-tile-2'], db: -6, each: [3.8, -0.6], jitter: 1.5, tune: 0.7 },
  hitMetal: { files: ['hit-metal-1', 'hit-metal-2'], db: -6, each: [-7.4, -2.8], jitter: 1.5, tune: 0.7 },
  charged: { files: ['hit-charged'], db: -9, jitter: 1, tune: 0.5 },
  counter: { files: ['hit-counter'], db: -4, jitter: 1, tune: 0.4 },
  // a boss's heavy blow: what it lands on, and the built push under it
  impact: { files: ['boss-blow-1', 'boss-blow-2', 'boss-blow-3'], db: -8, each: [-2.7, -1.7, -1.9], jitter: 1, tune: 0.6, under: 0.55 },
  bossGate: { files: ['boss-gate'], db: -3 },
  turnOver: { files: ['courtyard-turn'], db: -3 },
  hand: { files: ['clock-hand'], db: 1, jitter: 1, tune: 0.4 },
  turnBack: { files: ['clock-rewind'], db: -9, jitter: 1, tune: 0.6, under: 0.5 },
  // the clock's great one: how time stops, and how the clock breaks when it goes on
  freeze: { set: 'time', files: ['stop'], db: 1.5 },
  stopped: { set: 'time', files: ['hit'], db: -0.5 },
  shatter: { set: 'time', files: ['break'], db: 1.5 },
  brush: { files: ['ink-brush'], db: 0, jitter: 1, tune: 0.8 },
  splash: { files: ['ink-splash'], db: -3, jitter: 1.5, tune: 0.8, under: 0.4 },
  spring: { files: ['giant-spring'], db: 3, jitter: 1.5, tune: 1 },
  topple: { files: ['giant-block'], db: -9, jitter: 1, tune: 0.6 },
  // waiting for their files: 'dodge', 'close' (slipped away at the last moment),
  // 'heave' (the charged blow on its way), 'break' (a shield or the balance gone), 'cog'
};

/** What has no built sound of its own: the one that stands in for it, and how much louder. */
export const LIKE: Partial<Record<RiftSfx, [RiftSfx, number]>> = {
  dodge: ['swish', 0.8], close: ['flip', 0.7], heave: ['sweep', 1.2], break: ['block', 1], turnOver: ['flip', 1.2],
  hitWood: ['hit', 0], hitTile: ['hit', 0], hitMetal: ['hit', 0], charged: ['slam', 0.5], counter: ['block', 0.8], bossGate: ['gate', 1],
  hand: ['sweep', 1], brush: ['swish', 0.8], spring: ['flip', 0.5], topple: ['slam', 0.8],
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
