// The ink dragon, at 132. It is a line too, until you colour it:
//   0  drums, and a flute that keeps breaking off
//   1  every stretch of it that takes colour brings one more player; when it
//      drinks the colour out of the ground they are gone again
//   2  all of them, low down
//   3  the last stretch: everything stops, wind, one cry on the suona, heard here and
//      nowhere else; the big drum and the gong come in under its last note, then all
//   4  after the last blow (the dot in its eye): one beat of nothing, then
//      everybody at once, from the bottom to the top, for as long as it carries you

import type { Bar, Layer, LayeredScore } from '../../engine/audio/Layers';
import { beat, doubled, hanging } from './cityBoss';
import { hum } from './far';
import { HOME, fiveNotes, sing } from './harmony';
import { BRUSH, brush, ease, lowFive } from './ink';
import type { Now, Theme } from './theme';

const moved = (b: Bar): number => b.tonic - HOME;
const at16 = (n: number): number => ((n % 16) + 16) % 16;

/** The suona's cry (public/audio/suona/cry.mp3; to change it, change the file and
 *  this): seconds into it where the blow falls. The blow is on bar HUSH. */
const CRY = 5.5, HUSH = 4;
/** not before the cry is over */
const risen = (l: Layer): Layer => ({ ...l, play: (b) => { if (b.n >= HUSH) l.play(b); } });

export function inkBoss(now: Now): LayeredScore {
  /** a pattern across the strings, in quavers */
  const strum = (b: Bar, low: number, high: number, v: number): void => {
    const row = fiveNotes(b.n, low, high);
    [0, 2, 1, 3, 2, 1, 3, 2].forEach((k, i) => (now.lean && i % 3 ? undefined : b.put(i * 0.5, 'zheng', row[k % row.length] + moved(b), i % 3 === 0 ? v : v * 0.62, 0.35, i % 2 ? 0.35 : -0.35)));
  };
  /** a phone doesn't write for the ones who aren't in (they come back with the next bar) */
  const away = (i: number): boolean => now.lean && ease(now.colour, i * 0.19 + 0.02, i * 0.19 + 0.12) === 0;
  const root = (b: Bar, v: number): void => {
    const r = lowFive(b.n, 38) + moved(b);
    b.put(0, 'basses', r > 41 ? r - 12 : r, v, 3.7, 0.1);
  };
  return {
    id: 'ink-boss', bpm: 132, meter: 4, phrase: 4, needs: INK_FOE,
    layers: [
      { id: 'gaps', from: 0, phases: [0], level: 0.95, play: (b) => {
        const odd = b.n % 2;
        beat(b, 'bdrum', odd ? [[2.5, 36, 0.6]] : [[0, 36, 0.86], [1.5, 36, 0.5]]);
        beat(b, 'tom', odd ? [[2.5, 36, 0.6], [3, 41, 0.44], [3.5, 38, 0.6]] : [[0, 36, 0.84], [0.75, 41, 0.34], [1.5, 38, 0.6]]);
        if (odd) for (const s of [0.5, 1, 1.5]) b.put(s, 'tick', 79, 0.3, 0.2, s === 1 ? 0.3 : -0.3);
        if (b.n % 8 === 0) b.put(0, 'gong', 40, 0.3, 6);
      } },
      { id: 'broken', from: 0, phases: [0], level: 1.1, play: (b) => {
        // a phrase begun, cut off; begun again somewhere else
        const k = b.n % 4, from = [0, 4, 9, 5][(b.n >> 2) % 4];
        if (k === 1) sing(b, BRUSH, from, 'qudi', 0.66, { only: (i) => i < 3, pan: 0.25 });
        if (k === 3) { b.put(1, 'qudi', 69 + moved(b), 0.6, 0.4, 0.3, -2); b.put(1.5, 'qudi', 74 + moved(b), 0.7, 1.4, 0.3, -2); }
        if (k === 0) b.put(0, 'basses', 38 + moved(b), 0.5, 7.5, 0);
        if (k === 0) b.put(0, 'celli', 50 + moved(b), 0.4, 7.5, -0.2);
      } },

      { id: 'pulse', from: 0, phases: [1, 2], level: 0.86, play: (b) => {
        beat(b, 'bdrum', [[0, 36, 0.78], [1.5, 36, 0.42], [2.5, 36, 0.5]]);
        beat(b, 'tom', [[0, 36, 0.82], [0.75, 41, 0.34], [1.5, 38, 0.58], [2, 43, 0.34], [2.5, 36, 0.6], [3, 41, 0.42], [3.5, 38, 0.5], ...(b.n % 4 === 3 ? [[3.25, 43, 0.44], [3.75, 41, 0.6]] as const : [])]);
        if (!now.lean) for (const s of [0.5, 1, 2, 3]) b.put(s, 'tick', s % 1 ? 84 : 79, 0.3, 0.2, 0.4);
        root(b, 0.5);
      } },
      // one more with every stretch of it that you have coloured
      { id: 'one', from: 0, phases: [1, 2], level: 1.1, fader: 0, play: (b) => (away(0) ? undefined : strum(b, b.phase === 2 ? 50 : 57, b.phase === 2 ? 69 : 79, 0.62)) },
      { id: 'two', from: 0, phases: [1, 2], level: 0.95, fader: 0, play: (b) => {
        if (away(1)) return;
        const r = lowFive(b.n, 38) + moved(b);
        for (const [s, o, v] of [[0, 0, 0.6], [1.5, 0, 0.44], [2.5, 12, 0.5], [3.5, 0, 0.4]]) b.put(s, 'celli', r + o, v, s === 0 ? 1.3 : 0.8, -0.25);
      } },
      { id: 'three', from: 0, phases: [1, 2], level: 0.8, fader: 0, play: (b) => {
        if (away(2)) return;
        const row = fiveNotes(b.n, b.phase === 2 ? 57 : 65, 81);
        row.slice(0, now.lean ? 1 : 2).forEach((m, i) => b.put(0, 'trem', m + moved(b), 0.36, 3.8, i ? 0.35 : -0.35));
      } },
      { id: 'four', from: 0, phases: [1, 2], level: 1, fader: 0, play: (b) => {
        if (away(3)) return;
        if (b.phase === 2) { sing(b, BRUSH, at16(b.n), 'horn', 0.7, { oct: -1, pan: 0.2 }); if (!now.lean) sing(b, BRUSH, at16(b.n), 'brass', 0.44, { oct: -1, legato: 0.5, pan: -0.1 }); } else sing(b, BRUSH, at16(b.n), 'erhu', 0.8, { pan: 0.15 });
      } },
      { id: 'five', from: 0, phases: [1, 2], level: 1, fader: 0, play: (b) => {
        if (away(4)) return;
        sing(b, BRUSH, at16(b.n), 'qudi', 0.62, { oct: b.phase === 2 ? 0 : 1, pan: -0.2 });
        if (b.n % 4 === 3 && !now.lean) brush(b, 3, 57, 11, 0.5, 0.08);
      } },

      { id: 'suona', from: 0, phases: [3], level: 1, play: (b) => {
        const u = moved(b), at = HUSH * b.meter - CRY / b.sec; // in beats, from the top of the phase
        if (at >= b.n * b.meter && at < (b.n + 1) * b.meter) b.put(at - b.n * b.meter, 'suona', 81 + u, 1, CRY + 2);
        // the ground comes up under its last note
        if (b.n === HUSH - 1) for (let i = 0; i < 16; i++) b.put(i / 4, 'tom', i % 2 ? 38 : 36, 0.1 + 0.5 * (i / 15) ** 1.6, 0.3, i % 2 ? 0.2 : -0.2);
        if (b.n !== HUSH) return;
        b.put(0, 'tom', 36, 1, 1); b.put(0, 'bdrum', 36, 0.9, 1); b.put(0, 'gong', 40, 0.7, 6);
        [38, 50, 57, 62, 69, 74].forEach((m, i) => b.put(i * 0.03, 'zheng', m + u, 0.8, 3, -0.3 + i * 0.1));
      } },
      risen(doubled(now, 3, 16, 0.72)),
      risen(hanging(now, 3, 0.9)),
      risen({ id: 'cry', from: 0, phases: [3], level: 1, play: (b) => {
        const u = moved(b), up = Math.min(3, b.n >> 1);
        if (b.n % 2 === 0) { b.put(0, 'qudi', 69 + u, 0.7, 0.45, 0.2); b.put(0.5, 'qudi', 67 + u, 0.66, 0.45, 0.2); b.put(1, 'qudi', [64, 69, 74, 76][up] + u, 0.8, 5.6, 0.2, -2); }
        const row = [50, 55, 57, 62, 64, 67, 69, 74];
        for (let i = 0; i < 8; i++) if (!now.lean || i % 2 === 0) b.put(i * 0.5, 'zheng', row[(i + up) % 8] + u, 0.44 + 0.04 * i, 0.3, i % 2 ? 0.3 : -0.3);
      } }),

      { id: 'ride', from: 0, phases: [4], level: 1, play: (b) => {
        const k = at16(b.n), high = b.n >= 4, u = moved(b);
        root(b, 0.5);
        beat(b, 'bdrum', [[0, 36, 0.76], [2, 36, 0.5]]);
        beat(b, 'tom', [[0, 36, 0.74], [1, 41, 0.34], [1.5, 38, 0.46], [2, 36, 0.56], [3, 41, 0.36], [3.5, 43, 0.44]]);
        if (!high) {
          sing(b, BRUSH, k, 'horn', 0.72, { oct: -1, pan: 0.2 });
          sing(b, BRUSH, k, 'celli', 0.6, { oct: b.n < 2 ? -1 : 0, pan: -0.2 });
          if (b.n > 1) strum(b, 50, 69, 0.5);
          if (b.n === 3) { b.put(1, 'swell', 60, 0.42, 3); brush(b, 2.6, 52, now.lean ? 9 : 15, 0.6, now.lean ? 0.15 : 0.09); }
          return;
        }
        sing(b, BRUSH, k, 'strings', 1, { oct: 1, pan: -0.25 });
        sing(b, BRUSH, k, 'qudi', 0.62, { oct: 1, pan: 0.25 });
        if (!now.lean) sing(b, BRUSH, k, 'horn', 0.56, { pan: 0.05 });
        if (!now.lean || b.n % 2) strum(b, 62, 84, 0.52);
        fiveNotes(b.n, 57, 69).slice(0, now.lean ? 1 : 2).forEach((m, i) => b.put(0, 'trem', m + u, 0.26, 3.8, i ? 0.3 : -0.3));
        if (b.n % 8 === 4) b.put(0, 'chime', 62 + u, 0.36, 4);
      } },
    ],
    ends: { won: { bars: 3, play: (b) => {
      const u = moved(b);
      for (const [k, at] of [[0, 0], [14, 4]] as const) {
        const bar: Bar = { ...b, put: (t, ...x) => b.put(t + at, ...x) };
        sing(bar, BRUSH, k, 'zheng', 0.8, { oct: 1, pan: -0.1, legato: 1.4 });
        sing(bar, BRUSH, k, 'strings', 0.95, { oct: 1, pan: -0.3 });
        sing(bar, BRUSH, k, 'qudi', 0.56, { oct: 1, pan: 0.3 });
        sing(bar, BRUSH, k, 'horn', 0.5, { oct: 0, pan: 0.1 });
        bar.put(0, 'basses', lowFive(k, 36) + u, 0.5, 3.8, 0);
        bar.put(0, 'bdrum', 36, 0.6, 1);
        bar.put(0, 'tom', 38, 0.6, 1);
      }
      for (const [m, i, v] of [[38, 'basses', 0.55], [50, 'celli', 0.44], [57, 'celli', 0.36], [62, 'horn', 0.5], [69, 'strings', 0.6], [74, 'strings', 0.85], [78, 'strings', 0.6], [86, 'qudi', 0.5]] as const) b.put(8, i, m + u, v, 4, (m - 62) * 0.01);
      (now.lean ? [50, 62, 69, 74, 81] : [50, 57, 62, 66, 69, 74, 78, 81, 86]).forEach((m, i) => b.put(8 + i * 0.12, 'zheng', m + u, 0.55, 3, -0.3 + i * 0.07));
      b.put(8, 'timp', 50 + u, 0.6, 2);
      b.put(8, 'chime', 74 + u, 0.36, 4);
    } } },
  };
}

export const INK_FOE = ['tom', 'bdrum', 'tick', 'zheng', 'qudi', 'erhu', 'horn', 'brass', 'celli', 'basses', 'trem', 'strings', 'gong', 'swell', 'chime', 'timp', 'suona'] as const;

export const inkBossFaders: Theme['faders'] = (now, set) => {
  ['one', 'two', 'three', 'four', 'five'].forEach((id, i) => set(id, ease(now.colour, i * 0.19 + 0.02, i * 0.19 + 0.12), 0.35));
};

/** breath, long and wet, and something like a string drawn very slowly */
export const inkVoice = hum(0.62, [[49, 0.36, 'sine'], [98, 0.22, 'triangle'], [196, 0.16, 'sawtooth'], [392, 0.12, 'triangle']], [640, 1.5, 0.34], 0.27, 0.42);
