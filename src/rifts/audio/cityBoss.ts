// The one that swims between the two cities. Its music is the walk's own tune
// under its weight, at 126, on the city's own instruments (city.ts):
//   0  heavy: the cello alone, the tune at half its speed, a hand on its body
//   1  short bows in 3+3+2 and iron; every time it rolls over, the tune goes from
//      the cello up into the glass, or back (side)
//   2  the whole city turns (RiftAudio.bell leaves its hole), and from overhead a
//      pipe organ comes down with the tune; the cello climbs against it in the mirror
//   3  the last stretch: knuckles in semiquavers, the organ held open until the last blow
// and at the end the two halves of the tune, for the first time together.

import type { Bar, Layer, LayeredScore } from '../../engine/audio/Layers';
import { CALL } from './city';
import { HOME, broad, chordNotes, rootOver, sing } from './harmony';
import { hum } from './far';
import type { Now, Theme } from './theme';

const moved = (b: Bar): number => b.tonic - HOME;
const T = 1 / 3;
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

/** the cello's drive: root on the accents, fifth and octave between */
const HITS = [1, 0, 0, 1, 0, 0, 1, 0], FILL = [0, 0, 2, 0, 1, 0, 2, 1];
const drive = (b: Bar, v: number, flip: boolean): void => {
  const c = mod(b.n, 8), r = rootOver(c, 38) + moved(b), row = [r, r + (c === 3 || c === 7 ? 5 : 7), r + 12];
  // (upside down, from where the ceiling is: the same figure under the glass)
  HITS.forEach((hit, i) => { const m = hit ? row[0] : row[FILL[i]]; b.put(i * 0.5, 'bows', flip ? 2 * (HOME + moved(b)) - m + 12 : m, (hit ? 0.85 : 0.48) * v, 0.24, -0.14); });
};
/** a hand on the cello's body, and iron on two and four */
const hand = (b: Bar, v: number, more: boolean): void => {
  for (const [at, m, w] of [[0, 36, 1], [1.5, 36, 0.62], [2, 39, 0.55], [3, 36, 0.8], [3.5, 40, 0.48]] as const) b.put(at, 'knock', m, w * v, 0.4, m < 38 ? -0.05 : 0.2);
  if (more) for (const [at, m, w] of [[0.5, 41, 0.34], [1, 39, 0.46], [2.5, 40, 0.38], [3.75, 41, 0.36]] as const) b.put(at, 'knock', m, w * v, 0.3, at % 1 ? 0.3 : -0.3);
  if (b.n % 4 === 3) for (let i = 1; i < 4; i++) b.put(3 + i * 0.25, 'knock', 38 + i, (0.5 + 0.14 * i) * v, 0.2, i * 0.2 - 0.3);
};
const iron = (b: Bar, v: number): void => { b.put(1, 'iron', 86, 0.62 * v, 0.3, 0.3); b.put(3, 'iron', 86, 0.85 * v, 0.3, -0.3); };
const chains = (b: Bar, every: number, v: number): void => { if (b.n % every === 0) b.put(0, 'chain', 36 + Math.floor(b.n / every) % 3, v, 1, -0.4); };
/** what the tune does not say: its mirror, struck on the strong beats */
const struck = (b: Bar, v: number, pan: number): void => {
  for (const x of CALL[mod(b.n, 16)]) if (x.d >= 1 && x.at % 1 === 0) b.put(x.at, 'bell', 148 - x.m + moved(b), x.at ? v * 0.7 : v, 0.8, pan);
};

export function cityBoss(now: Now): LayeredScore {
  const SLOW = broad(CALL);
  return {
    id: 'city-boss', bpm: 126, meter: 4, phrase: 4, needs: BOSS,
    layers: [
      // --- it swims, slowly ---------------------------------------------------------
      { id: 'tread', from: 0, phases: [0], level: 1, play: (b) => {
        b.put(0, 'knock', 36, 1, 1, -0.05);
        b.put(1.5, 'knock', 39, 0.36, 0.4, 0.25);
        b.put(2, 'knock', 36, 0.66, 1, -0.05);
        b.put(3.5, 'knock', 40, 0.4, 0.4, -0.25);
        if (b.n % 4 === 3) for (let i = 0; i < 3; i++) b.put(3 + i * T, 'knock', 39 + i, 0.5 + 0.12 * i, 0.3, 0.3 - i * 0.3);
        chains(b, 4, 0.75);
      } },
      { id: 'drag', from: 0, phases: [0], level: 1, play: (b) => {
        const r = rootOver(b.n >> 1, 38) + moved(b);
        b.put(0, 'bows', r, 0.9, 0.5, -0.14);
        b.put(0, 'pluck', r > 47 ? r - 12 : r, 0.9, 2.4, 0.05);
        b.put(3, 'bows', r, 0.6, 0.4, -0.14);
      } },
      { id: 'dirge', from: 0, phases: [0], level: 1, play: (b) => {
        const k = b.n < 4 ? -1 : mod(b.n - 4, 32);
        if (k >= 0) { sing(b, SLOW, k, 'lone', 1, { oct: -1, pan: 0.05 }); return; }
        if (b.n === 0) b.put(0, 'lone', 38 + moved(b), 0.9, 14, 0);
      } },
      { id: 'cold', from: 0, phases: [0], level: 0.9, play: (b) => {
        if (b.n % 2) return;
        const top = [74, 76, 72, 74][(b.n >> 1) % 4] + moved(b);
        b.put(0, 'wine', top, 0.42, 7.6, 0.4);
        if (!now.lean) b.put(0, 'wine', top - 12, 0.34, 7.6, -0.4);
        b.put(0, 'bell', top + 12, 0.4, 2, 0.4);
      } },
      // (as it is hurt, something starts running under it)
      { id: 'stir', from: 0.72, full: 0.95, phases: [0], level: 0.8, play: (b) => {
        const r = rootOver(b.n >> 1, 50) + moved(b);
        for (let i = 0; i < 8; i++) b.put(i * 0.5, 'bows', i % 4 === 3 ? r + 7 : r, i % 4 ? 0.4 : 0.6, 0.24, i % 2 ? 0.3 : -0.1);
      } },

      // --- it rolls ------------------------------------------------------------------
      { id: 'roll', from: 0, phases: [1], level: 1, play: (b) => { hand(b, 0.95, !now.lean); iron(b, 0.9); chains(b, 4, 0.6); } },
      // its belly up: the tune in the glass, and the bows running under the ceiling
      { id: 'highTune', from: 0, phases: [1], level: 1, fader: 1, play: (b) => {
        sing(b, CALL, mod(b.n, 16), 'wine', 1.2, { oct: 1, pan: 0.15 });
        sing(b, CALL, mod(b.n, 16), 'bell', 0.56, { oct: 1, pan: 0.05, legato: 0.6 });
      } },
      { id: 'lowRun', from: 0, phases: [1], level: 0.8, fader: 1, play: (b) => drive(b, 0.9, true) },
      // its belly down: the cello has it, over its own drive
      { id: 'lowTune', from: 0, phases: [1], level: 1, fader: 0, play: (b) => sing(b, CALL, mod(b.n, 16), 'lone', 1.2, { oct: -1, pan: 0.05 }) },
      { id: 'highRun', from: 0, phases: [1], level: 1, fader: 0, play: (b) => { drive(b, 1, false); struck(b, 0.4, 0.35); } },

      // --- the whole city turns, and the organ comes down --------------------------------
      { id: 'pound', from: 0, phases: [2], level: 1, play: (b) => { hand(b, 1, !now.lean); iron(b, 1); chains(b, 4, 0.75); } },
      { id: 'drive', from: 0, phases: [2], level: 1, play: (b) => drive(b, 1, false) },
      { id: 'organ', from: 0, phases: [2], level: 1, play: (b) => {
        const k = mod(b.n, 16), c = k % 8, r = rootOver(c, 26) + moved(b), legato = 0.94;
        sing(b, CALL, k, 'organ', 0.92, { oct: 1, pan: -0.2, legato });
        sing(b, CALL, k, 'organ', 0.74, { pan: 0.2, legato });
        if (!now.lean) sing(b, CALL, k, 'organ', 0.3, { oct: 2, pan: 0, legato, only: () => k < 8 });
        b.put(0, 'organ', r, 0.72, 3.85, 0);
        b.put(0, 'organ', r + 12, 0.85, 3.85, 0);
        for (const m of chordNotes(c, 55, 64).filter((x) => x % 12 !== 5 && x % 12 !== 11).slice(0, now.lean ? 1 : 2)) b.put(0, 'organ', m + moved(b), 0.3, 3.7, m % 2 ? 0.5 : -0.5);
      } },
      // against it, upside down
      { id: 'signal', from: 0, phases: [2], level: 1, play: (b) => sing(b, CALL, mod(b.n, 16), 'lone', 0.85, { flip: true, oct: -2, pan: -0.1 }) },

      // --- the last stretch -------------------------------------------------------------
      { id: 'double', from: 0, phases: [3], level: 1, play: (b) => {
        for (let s = 0; s < 16; s++) {
          if (now.lean && s % 4 === 3) continue;
          b.put(s * 0.25, 'knock', s % 4 === 0 ? 36 : 38 + (s % 3), (s % 4 === 0 ? (s ? 0.66 : 1) : 0.4) + 0.14 * (s / 16), 0.3, s % 4 ? (s % 2 ? 0.35 : -0.35) : -0.05);
        }
        iron(b, 1); chains(b, 2, 0.7);
      } },
      { id: 'open', from: 0, phases: [3], level: 1, play: (b) => {
        const set = OPEN[Math.min(OPEN.length - 1, b.n >> 1)], u = moved(b);
        b.put(0, 'organ', 33 + u, 0.8, 3.9, 0);
        b.put(0, 'organ', 45 + u, 0.8, 3.9, 0);
        set.forEach((m, i) => { if (i || !now.lean) b.put(0, 'organ', m + u, 0.62, 3.9, i * 0.3 - 0.3); });
      } },
      { id: 'cry', from: 0, phases: [3], level: 1, play: (b) => {
        // the call's first leap, over and over, and never what comes after it
        const u = moved(b), up = Math.min(3, b.n >> 1);
        if (b.n % 2 === 0) { b.put(0, 'lone', 57 + u, 1.1, 1.4, 0.05); b.put(1.5, 'lone', [62, 64, 67, 69][up] + u, 1.2, 5.6, 0.05); b.put(1.5, 'bell', [74, 76, 79, 81][up] + u, 0.5, 3, 0.3); }
        const row = [50, 52, 55, 57, 62, 64, 67, 69];
        for (let i = 0; i < 8; i++) b.put(i * 0.5, 'bows', row[(i + up) % 8] + u, 0.55 + 0.045 * i, 0.24, i % 2 ? 0.25 : -0.2);
      } },
    ],
    ends: {
      won: { bars: 3, play: (b) => {
        const u = moved(b);
        for (const [k, at] of [[0, 0], [14, 4]] as const) {
          const bar: Bar = { ...b, put: (t, ...x) => b.put(t + at, ...x) };
          sing(bar, CALL, k, 'lone', 1.1, { oct: -1, pan: -0.15 });
          sing(bar, CALL, k, 'organ', 0.7, { oct: 1, legato: 0.94 });
          sing(bar, CALL, k, 'wine', 0.9, { flip: true, oct: -1, pan: 0.3 });
          sing(bar, CALL, k, 'bell', 0.6, { flip: true, pan: 0.3, legato: 0.6 });
          bar.put(0, 'organ', rootOver(k, 26) + u, 0.7, 3.8, 0);
          bar.put(0, 'organ', rootOver(k, 38) + u, 0.7, 3.8, 0);
          bar.put(0, 'knock', 36, 0.8, 1);
        }
        for (const [m, i, v] of [[26, 'organ', 0.7], [38, 'organ', 0.8], [57, 'organ', 0.5], [62, 'organ', 0.6], [66, 'organ', 0.62], [74, 'organ', 0.5], [50, 'lone', 0.8], [57, 'lone', 0.6], [69, 'wine', 0.7], [78, 'wine', 0.7]] as const) b.put(8, i, m + u, v, 7, (m - 56) * 0.012);
        [62, 66, 69, 74, 78, 81, 86].forEach((m, i) => b.put(8 + i * 0.22, 'bell', m + u, 0.4, 3, i * 0.1 - 0.3));
        b.put(8, 'windbell', 37, 0.6, 5, 0.3);
        b.put(8, 'knock', 36, 1, 1);
        b.put(8, 'chain', 37, 0.7, 1, -0.3);
      } },
    },
  };
}

export const BOSS = ['lone', 'bows', 'pluck', 'wine', 'bell', 'windbell', 'knock', 'iron', 'chain', 'organ'] as const;

export const cityBossFaders: Theme['faders'] = (now, set) => {
  const high = now.side > 0 ? 1 : 0;
  set('highTune', high, 0.3);
  set('lowRun', high, 0.3);
  set('lowTune', 1 - high, 0.3);
  set('highRun', 1 - high, 0.3);
};

/** A roof and a half of tiles, moving: a low hum that swells, and a grinding above it. */
export const cityVoice = hum(0.62, [[41, 0.4, 'sine'], [82.6, 0.26, 'triangle'], [164, 0.22, 'sawtooth'], [331, 0.19, 'sawtooth']], [520, 0.95, 6.3], 0.45);
