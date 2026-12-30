// The one that swims between the two cities. Its music is the walk's own tune
// under its weight, at 126:
//   0  heavy: low strings and a big drum, the tune at half its speed
//   1  every time it rolls over, high and low change places (side)
//   2  the bell: all of it drives on, with a hole for the bell (RiftAudio.bell)
//   3  the last stretch: drums doubled, the harmony left open until the last blow
// and at the end the two halves of the tune, for the first time together.

import type { Bar, Layer, LayeredScore } from '../../engine/audio/Layers';
import { CALL } from './city';
import { HOME, broad, chordNotes, rootOver, sing } from './harmony';
import { hum } from './far';
import type { Now, Theme } from './theme';

const moved = (b: Bar): number => b.tonic - HOME;
const mod = (n: number, k: number): number => ((n % k) + k) % k;
/** one bar of drums: beat, pitch, blow */
export const beat = (b: Bar, i: 'tom' | 'bdrum' | 'frame' | 'timp', hits: readonly (readonly [number, number, number])[]): void => {
  for (const [at, m, v] of hits) b.put(at, i, m, v, 0.4, i === 'tom' ? (m - 39) * 0.09 : 0);
};
/** A chord that will not come home: a pedal on the fifth, and fourths that climb over it. */
export const OPEN = [[62, 67, 69], [64, 69, 74], [67, 72, 74], [69, 74, 76]];

/** the last stretch, for every rift: `n` slots to the bar on the skins */
export const doubled = (now: Now, phase: number, n: number, level: number): Layer => ({
  id: 'double', from: 0, phases: [phase], level, play: (b) => {
    const step = b.meter / n;
    for (let s = 0; s < n; s++) {
      if (now.lean && s % 4 === 3) continue;
      b.put(s * step, 'tom', s % 4 === 0 ? 36 : s % 2 ? 43 : 41, (s % 4 === 0 ? 0.76 : 0.34) + 0.12 * (s / n), 0.3, s % 2 ? 0.35 : -0.35);
    }
    for (let s = 0; s < b.meter; s++) b.put(s, 'bdrum', 36, s ? 0.5 : 0.8, 1);
  },
});
export const hanging = (now: Now, phase: number, level: number): Layer => ({
  id: 'open', from: 0, phases: [phase], level, play: (b) => {
    const set = OPEN[Math.min(OPEN.length - 1, b.n >> 1)], u = moved(b);
    b.put(0, 'basses', 33 + u, 0.5, b.meter - 0.2, 0);
    b.put(0, 'celli', 45 + u, 0.42, b.meter - 0.2, -0.2);
    set.forEach((m, i) => { if (i || !now.lean) b.put(0, 'trem', m + u, 0.36, b.meter - 0.15, i * 0.3 - 0.3); });
  },
});

export function cityBoss(now: Now): LayeredScore {
  const SLOW = broad(CALL);
  const RUN = [0, 2, 1, 2, 3, 2, 1, 2];
  const run = (b: Bar, low: number, high: number, v: number): void => {
    const row = chordNotes(mod(b.n, 8), low, high);
    RUN.forEach((k, i) => b.put(i * 0.5, 'spic', row[Math.min(k, row.length - 1)] + moved(b), i % 3 === 0 ? v : v * 0.6, 0.4, i % 2 ? 0.35 : -0.35));
  };
  return {
    id: 'city-boss', bpm: 126, meter: 4, phrase: 4, needs: BOSS,
    layers: [
      // --- it swims, slowly ---------------------------------------------------------
      { id: 'tread', from: 0, phases: [0], level: 0.95, play: (b) => {
        beat(b, 'bdrum', [[0, 36, 0.85], [2, 36, 0.55]]);
        beat(b, 'tom', b.n % 4 === 3 ? [[0, 36, 0.8], [2, 36, 0.5], [3, 38, 0.45], [3.33, 41, 0.5], [3.67, 43, 0.6]] : [[0, 36, 0.8], [1.5, 36, 0.32], [2, 38, 0.52], [3.5, 41, 0.3]]);
      } },
      { id: 'drag', from: 0, phases: [0], level: 0.95, play: (b) => {
        const r = rootOver(b.n >> 1, 38) + moved(b);
        b.put(0, 'celli', r, 0.66, 2.7, -0.25);
        b.put(0, 'celli', r + 12, 0.4, 2.7, -0.1);
        b.put(3, 'celli', r, 0.5, 0.8, -0.25);
        b.put(0, 'basses', r > 40 ? r - 12 : r, 0.6, 3.7, 0.1);
        if (b.n % 2 === 0) b.put(0, 'timp', rootOver(b.n >> 1, 43) + moved(b), 0.55, 1.4);
      } },
      { id: 'dirge', from: 0, phases: [0], level: 0.95, play: (b) => {
        const k = b.n < 4 ? -1 : mod(b.n - 4, 32);
        if (k < 0) return;
        sing(b, SLOW, k, 'horn', 0.62, { oct: -1, pan: 0.2 });
        if (!now.lean) sing(b, SLOW, k, 'celli', 0.34, { oct: 0, pan: -0.3 });
      } },
      { id: 'cold', from: 0, phases: [0], level: 0.8, play: (b) => {
        if (b.n % 2) return;
        const top = [74, 76, 72, 74][(b.n >> 1) % 4] + moved(b);
        b.put(0, 'trem', top, 0.3, 7.6, 0.3);
        if (!now.lean) b.put(0, 'trem', top - 12, 0.2, 7.6, -0.3);
      } },
      // (as it is hurt, something starts running under it)
      { id: 'stir', from: 0.72, full: 0.95, phases: [0], level: 0.6, play: (b) => {
        const r = rootOver(b.n >> 1, 50) + moved(b);
        for (let i = 0; i < 8; i++) b.put(i * 0.5, 'spic', i % 4 === 3 ? r + 7 : r, i % 4 ? 0.32 : 0.5, 0.3, i % 2 ? 0.3 : -0.3);
      } },

      // --- it rolls ------------------------------------------------------------------
      { id: 'roll', from: 0, phases: [1], level: 0.86, play: (b) => {
        beat(b, 'bdrum', [[0, 36, 0.72], [2.5, 36, 0.4]]);
        beat(b, 'tom', [[0, 36, 0.8], [1, 43, 0.34], [1.5, 41, 0.42], [2, 38, 0.6], [3, 36, 0.52], [3.5, 43, 0.36], ...(b.n % 4 === 3 ? [[3.25, 41, 0.4], [3.75, 38, 0.6]] as const : [])]);
        if (!now.lean) beat(b, 'frame', [[0.5, 45, 0.24], [1.5, 45, 0.3], [2.5, 45, 0.24], [3.5, 45, 0.34]]);
      } },
      { id: 'floor', from: 0, phases: [1, 2], level: 0.9, play: (b) => {
        const c = mod(b.n, 8), r = rootOver(c, 38) + moved(b);
        b.put(0, 'basses', r > 40 ? r - 12 : r, 0.55, 3.7, 0.1);
        b.put(0, 'timp', rootOver(c, 43) + moved(b), 0.6, 1);
        if (c % 2) { b.put(3, 'timp', rootOver(c, 43) + moved(b), 0.4, 0.4); b.put(3.5, 'timp', rootOver(c, 43) + moved(b), 0.5, 0.4); }
      } },
      { id: 'highTune', from: 0, phases: [1], level: 1, fader: 1, play: (b) => {
        sing(b, CALL, mod(b.n, 16), 'fiddle', 0.92, { pan: -0.2 });
        sing(b, CALL, mod(b.n, 16), 'strings', 0.85, { oct: now.lean ? 0 : 1, pan: 0.2 });
      } },
      { id: 'lowRun', from: 0, phases: [1], level: 0.85, fader: 1, play: (b) => run(b, 45, 62, 0.66) },
      { id: 'lowTune', from: 0, phases: [1], level: 1, fader: 0, play: (b) => {
        sing(b, CALL, mod(b.n, 16), 'horn', 0.66, { oct: -1, pan: 0.15 });
        if (!now.lean) sing(b, CALL, mod(b.n, 16), 'celli', 0.6, { oct: -1, pan: -0.15 });
      } },
      { id: 'highRun', from: 0, phases: [1], level: 0.85, fader: 0, play: (b) => run(b, 65, 82, 0.62) },

      // --- the bell -------------------------------------------------------------------
      { id: 'drive', from: 0, phases: [2], level: 0.82, play: (b) => {
        const row = chordNotes(mod(b.n, 8), 50, 72);
        for (let i = 0; i < 8; i++) {
          const hit = i === 0 || i === 3 || i === 6;
          b.put(i * 0.5, 'spic', row[hit ? 0 : 1 + (i % 3)] + moved(b), hit ? 0.78 : 0.42, 0.4, i % 2 ? 0.35 : -0.35);
          if (hit) b.put(i * 0.5, 'celli', rootOver(mod(b.n, 8), 38) + moved(b), 0.56, i === 6 ? 0.8 : 1.2, -0.2);
        }
      } },
      { id: 'pound', from: 0, phases: [2], level: 0.8, play: (b) => {
        beat(b, 'bdrum', [[0, 36, 0.8], [1.5, 36, 0.5], [3, 36, 0.6]]);
        beat(b, 'tom', [[0, 36, 0.84], [0.75, 43, 0.3], [1, 41, 0.4], [1.5, 38, 0.66], [2.25, 43, 0.34], [2.5, 41, 0.42], [3, 36, 0.72], [3.5, 41, 0.44], [3.75, 43, 0.5]]);
      } },
      { id: 'signal', from: 0, phases: [2], level: 0.95, play: (b) => {
        const k = mod(b.n, 16);
        if (k % 4 < 2) { sing(b, CALL, k, 'horn', 0.72, { pan: 0.2 }); if (!now.lean) sing(b, CALL, k, 'brass', 0.4, { oct: -1, legato: 0.6, pan: -0.1 }); } else sing(b, CALL, k, 'strings', 0.95, { oct: 1, pan: -0.1 });
        if (b.n % 4 === 0) b.put(0, 'chime', 62 + moved(b), 0.4, 4, 0.1);
      } },
      { id: 'shiver', from: 0, phases: [2], level: 0.6, play: (b) => {
        if (now.lean && b.n % 2) return;
        const top = chordNotes(mod(b.n, 8), 74, 84);
        b.put(0, 'trem', top[0] + moved(b), 0.32, now.lean ? 7.6 : 3.8, 0.3);
      } },

      // --- the last stretch -------------------------------------------------------------
      doubled(now, 3, 16, 0.7),
      hanging(now, 3, 0.9),
      { id: 'cry', from: 0, phases: [3], level: 1, play: (b) => {
        // the call's first leap, over and over, and never what comes after it
        const u = moved(b), up = Math.min(3, b.n >> 1);
        if (b.n % 2 === 0) { b.put(0, 'horn', 57 + u, 0.72, 1.4, 0.2); b.put(1.5, 'horn', [62, 64, 67, 69][up] + u, 0.8, 5.6, 0.2); }
        const row = [50, 52, 55, 57, 62, 64, 67, 69];
        for (let i = 0; i < 8; i++) b.put(i * 0.5, 'spic', row[(i + up) % 8] + u, 0.44 + 0.04 * i, 0.35, i % 2 ? 0.3 : -0.3);
      } },
    ],
    ends: {
      won: { bars: 3, play: (b) => {
        const u = moved(b);
        for (const [k, at] of [[0, 0], [14, 4]] as const) {
          const bar: Bar = { ...b, put: (t, ...x) => b.put(t + at, ...x) };
          sing(bar, CALL, k, 'strings', 1, { pan: -0.3 });
          sing(bar, CALL, k, 'horn', 0.5, { oct: -1, pan: 0.1 });
          sing(bar, CALL, k, 'flute', 0.5, { flip: true, pan: 0.3 });
          bar.put(0, 'basses', rootOver(k, 36) + u, 0.5, 3.8, 0);
          bar.put(0, 'timp', rootOver(k, 43) + u, 0.6, 1);
        }
        for (const [m, i, v] of [[38, 'basses', 0.55], [50, 'celli', 0.44], [57, 'celli', 0.36], [62, 'horn', 0.5], [62, 'strings', 0.85], [66, 'strings', 0.65], [69, 'strings', 0.6], [74, 'strings', 0.6], [86, 'flute', 0.4]] as const) b.put(8, i, m + u, v, 3.6, (m - 62) * 0.01);
        [62, 66, 69, 74, 78, 81].forEach((m, i) => b.put(8 + i * 0.22, 'harp', m + u, 0.4, 3));
        b.put(8, 'chime', 62 + u, 0.42, 4);
        b.put(8, 'timp', 50 + u, 0.6, 2);
        b.put(8, 'bdrum', 36, 0.7, 1);
      } },
    },
  };
}

export const BOSS = ['tom', 'bdrum', 'frame', 'timp', 'celli', 'basses', 'spic', 'trem', 'horn', 'brass', 'chime', 'fiddle', 'strings', 'flute', 'harp'] as const;

export const cityBossFaders: Theme['faders'] = (now, set) => {
  const high = now.side > 0 ? 1 : 0;
  set('highTune', high, 0.3);
  set('lowRun', high, 0.3);
  set('lowTune', 1 - high, 0.3);
  set('highRun', 1 - high, 0.3);
};

/** A roof and a half of tiles, moving: a low hum that swells, and a grinding above it. */
export const cityVoice = hum(0.62, [[41, 0.4, 'sine'], [82.6, 0.26, 'triangle'], [164, 0.22, 'sawtooth'], [331, 0.19, 'sawtooth']], [520, 0.95, 6.3], 0.45);
