// What plays when something is after you, out in the world: a layered score
// (Layers.ts) whose heat is how many hunters are how close. One of them far off
// is a pulse and a held breath; a crowd at your heels is the whole orchestra.

import type { Bar, LayeredScore } from './Layers';

/** semitones above the tonic of the dark mode it moves in (with a flat second) */
const D = [0, 1, 3, 5, 7, 8, 10, 12, 13, 15];
/** four bars of harmony: home, home, the flat second or sixth, back */
const root = (b: Bar): number => [0, 0, b.n % 8 < 4 ? 8 : 1, 0][b.n % 4];
const low = (b: Bar): number => { const m = b.tonic + root(b); return m > 54 ? m - 24 : m - 12; };

const RUNS = [
  [0, 0, 12, 0, 1, 0, 7, 0], [0, 0, 12, 0, 8, 0, 7, 1], [0, 12, 0, 1, 0, 12, 10, 8], [0, 0, 3, 0, 1, 0, 5, 3],
];
const GROOVES: [number, number, number][][] = [
  [[0, 36, 0.86], [1.5, 40, 0.42], [2, 37, 0.62], [3, 42, 0.4], [3.5, 42, 0.32]],
  [[0, 36, 0.86], [0.75, 41, 0.34], [1.5, 38, 0.52], [2.5, 36, 0.7], [3.5, 41, 0.4]],
  [[0, 36, 0.86], [0.5, 43, 0.28], [1, 41, 0.36], [2, 38, 0.66], [2.75, 43, 0.3], [3.25, 40, 0.44]],
];

export const CHASE: LayeredScore = {
  id: 'chase', bpm: 104, meter: 4,
  needs: ['bdrum', 'basses', 'spic', 'trem', 'horn', 'gong', 'strings', 'celli'],
  layers: [
    {
      // a heart, and one low note that will not move
      id: 'pulse', from: 0, play: (b) => {
        for (const [t, v] of [[0, 0.5], [0.5, 0.3], [2, 0.44], [2.5, 0.26]]) b.put(t, 'bdrum', 36, v * (b.heat > 0.5 ? 0.8 : 1), 1);
        if (b.n % 2 === 0) b.put(0, 'basses', low(b), 0.34, 7.6, 0.1);
      },
    },
    {
      // something high and still, a step from resolving
      id: 'dread', from: 0.06, until: 0.55, level: 0.9, play: (b) => {
        if (b.n % 4 === 0) { b.put(0, 'trem', b.tonic + 24, 0.18, 7.5, -0.3); b.put(4, 'trem', b.tonic + 25, 0.15, 7.6, 0.3); }
        if (b.n % 8 === 5) b.put(0, 'bowed', b.tonic + 25, 0.07, 6, 0.4);
      },
    },
    {
      // short bows circle the flat second
      id: 'run', from: 0.2, full: 0.5, play: (b) => {
        const s = RUNS[(b.n >> 1) % 4], q = root(b);
        s.forEach((o, i) => {
          const m = b.tonic - 12 + q + o;
          b.put(i * 0.5, 'spic', m, i % 4 === 0 ? 0.5 : i % 2 ? 0.27 : 0.34, 0.4, -0.3);
          if (b.heat > 0.6) b.put(i * 0.5, 'spic', m + 12, i % 4 === 0 ? 0.34 : 0.2, 0.4, 0.35);
        });
      },
    },
    {
      id: 'drums', from: 0.3, full: 0.6, play: (b) => {
        for (const [t, m, v] of GROOVES[b.n % 3]) b.put(t, 'tom', m, v, 0.5, (m - 39) * 0.08);
        if (b.n % 4 === 3) for (const [t, m, v] of [[2.5, 45, 0.4], [2.75, 43, 0.44], [3, 43, 0.5], [3.25, 41, 0.56], [3.5, 38, 0.66], [3.75, 36, 0.76]]) b.put(t, 'tom', m, v, 0.4, (3.1 - t) * 0.5);
        b.put(1, 'frame', 45, 0.34, 0.4, 0.4);
        b.put(3, 'frame', 45, 0.3, 0.4, 0.4);
      },
    },
    {
      // horns call across it, two notes that ask and don't answer
      id: 'horns', from: 0.46, full: 0.7, play: (b) => {
        const q = b.tonic + root(b);
        if (b.n % 2 === 0) { b.put(0, 'horn', q, 0.5, 1.4, 0.2); b.put(1.5, 'horn', q + 1, 0.46, 2.3, 0.2); }
        else if (b.n % 4 === 3) { b.put(0, 'horn', q + 7, 0.46, 0.9, 0.2); b.put(1, 'horn', q + 8, 0.5, 2.8, 0.2); }
      },
    },
    {
      // the strings pile up
      id: 'wall', from: 0.62, full: 0.85, play: (b) => {
        const q = b.tonic + root(b);
        for (const [o, v] of b.n % 4 < 2 ? [[12, 0.3], [19, 0.28], [b.heat > 0.8 ? 25 : 24, 0.26]] : [[12, 0.3], [20, 0.28], [25, 0.26]]) b.put(0, 'trem', q + o, v, 3.9, 0);
        b.put(0, 'celli', q - 12, 0.4, 1.9, -0.25);
        b.put(2, 'celli', q - 12 + D[1], 0.4, 1.9, -0.25);
        if (b.n % 8 === 0) b.put(0, 'gong', 50, 0.3, 8);
      },
    },
  ],
  cues: {
    /** something has seen you */
    start: (b) => {
      b.put(0, 'bdrum', 36, 0.72, 2);
      b.put(0, 'basses', low(b), 0.5, 3.5, 0.1);
      b.put(0, 'trem', b.tonic + 13, 0.2, 3, 0.3);
    },
  },
  ends: {
    // it lost you: the low note rises to somewhere warmer, and lets go
    calm: { bars: 2, play: (b) => {
      const t = b.tonic;
      for (const [o, v] of [[-12, 0.3], [3, 0.24], [7, 0.24], [14, 0.2]]) b.put(0.5, 'strings', t + o, v, 5.5, o * 0.01);
      b.put(0.5, 'basses', low(b), 0.28, 5.5, 0.1);
      b.put(2, 'horn', t + 3, 0.22, 1.8, 0.2);
      b.put(4, 'horn', t + 7, 0.24, 3.4, 0.2);
    } },
  },
};
