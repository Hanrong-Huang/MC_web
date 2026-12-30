// Ink Landscape: a picture that is still only lines. A zither alone plays the
// tune; every bit of colour brings somebody in (flute, strings, drum, the fiddle
// last), and when the ink rain takes the colour, they go with it.
//
// Five notes and no others (C D E G A). Where the round's chord stands on F, the
// low notes take its third. Fights are the same 72 with sixteenths on the skins.

import type { Bar, LayeredScore } from '../../engine/audio/Layers';
import { FIVE, HOME, chordAt, fiveNotes, part, rootOver, sing, tune } from './harmony';
import { INK_FOE, inkBoss, inkBossFaders, inkVoice } from './inkBoss';
import { INK_FX, inkPlace } from './inkPlace';
import type { Now, Theme } from './theme';

// falls where the city's climbs, and rests on A
export const BRUSH = tune("6 5_ 3_ 2- | 3_ 5_ 6-- | 1' 6_ 5_ 3 5 | 2-- 5,_ 6,_ | 6_ 1'_ 2'- 1'_ 6_ | 3'. 2'_ 1' 6 | 5_ 6_ 1' 6_ 5_ 3 | 2---"
  + " | 2' 1'_ 6_ 5_ 6_ 1' | 6~-- 0 | 5. 6_ 1' 3' | 2'-- 1'_ 6_ | 2'_ 3'_ 2'_ 1'_ 6- | 1' 6_ 5_ 3- | 5 6_ 5_ 3_ 2_ 1 | 2---");
// the flute, from across the water
export const WATER = tune("0--- | 0- 3'_ 2'_ 1' | 0--- | 0- 6_ 1'_ 2' | 0--- | 0--- | 0--- | 0 5_ 6_ 1'_ 2'_ 3'"
  + " | 0--- | 0- 1'_ 2'_ 3' | 0--- | 0- 5_ 3_ 5 | 0--- | 0--- | 0--- | 0 2'_ 1'_ 6_ 5_ 6");

const moved = (b: Bar): number => b.tonic - HOME;
/** the chord's lowest note that is one of the five, at or above `low` */
export const lowFive = (n: number, low: number): number => (FIVE.includes(chordAt(n).root) ? rootOver(n, low) : rootOver(n, low - 4) + 4);
/** every note of the five in a range, low to high */
export const ladder = (low: number, high: number): number[] => { const o: number[] = []; for (let m = low; m <= high; m++) if (FIVE.includes(m % 12)) o.push(m); return o; };
const LADDER = ladder(50, 88);
/** from 0 at `a` to 1 at `b` */
export const ease = (v: number, a: number, b: number): number => Math.max(0, Math.min(1, (v - a) / (b - a)));

/** the hand across all the strings */
export function brush(b: Bar, at: number, from: number, n: number, v: number, step = 0.09): void {
  const i = LADDER.findIndex((m) => m >= Math.min(from, 88));
  for (let k = 0; k < Math.abs(n); k++) {
    const m = LADDER[i + (n > 0 ? k : -k)];
    if (m !== undefined) b.put(at + k * step, 'guzheng', m + moved(b), v * (0.6 + 0.4 * (k / Math.abs(n))), 0.8, -0.3 + 0.6 * (k / Math.abs(n)));
  }
}

const DROPS = [[0, 1.5, 2.5, 3], [0, 1, 2.5], [0, 1.5, 3], [0, 0.5, 2, 3.5]];
// sixteenth, pitch, blow
const BEATS: [number, number, number][][] = [
  [[0, 36, 0.78], [3, 41, 0.36], [6, 38, 0.52], [8, 36, 0.58], [11, 43, 0.34], [14, 41, 0.44]],
  [[0, 36, 0.78], [3, 43, 0.3], [4, 41, 0.4], [7, 38, 0.5], [10, 36, 0.54], [12, 41, 0.4], [14, 43, 0.36]],
  [[0, 36, 0.78], [3, 41, 0.36], [6, 38, 0.52], [8, 36, 0.58], [10, 43, 0.32], [13, 41, 0.44]],
  [[0, 36, 0.78], [4, 38, 0.5], [6, 41, 0.42], [8, 36, 0.56], [10, 41, 0.4], [12, 38, 0.52], [13, 41, 0.46], [14, 43, 0.54], [15, 36, 0.62]],
];

function road(now: Now): LayeredScore {
  return {
    id: 'ink', bpm: 72, meter: 4, phrase: 4, needs: [...CALM, ...FIGHT],
    layers: [
      { id: 'pluck', from: 0, level: 1.5, fader: 1, play: (b) => {
        const p = part(b.n);
        if (b.n === 0) brush(b, 0, 57, 9, 0.5, 0.16);
        if (!p.sing) return;
        if (now.lean && b.heat > 0.6 && p.sing === 1) return; // (the flute has it by then)
        sing(b, BRUSH, p.bar, 'guzheng', p.sing === 1 ? 0.86 : 0.7, { oct: p.sing === 2 ? 1 : 0, pan: -0.08, legato: 1.2 });
        // a touch from below on the long notes, and a run of the hand into each half
        if (p.bar % 8 === 7) brush(b, 3.1, 55, 9, 0.42);
        else if (p.bar % 4 === 1) b.put(2.98, 'guzheng', 57 + 12 + moved(b), 0.3, 0.8, 0.1);
      } },
      { id: 'drops', from: 0, until: 0.5, level: 1.5, fader: 0.7, play: (b) => {
        const p = part(b.n), row = fiveNotes(p.chord, 50, 70);
        b.put(0, 'guzheng', lowFive(p.chord, 48) + moved(b), 0.5, 3, -0.2);
        DROPS[(b.n * 3 + (b.n >> 3)) % 4].forEach((at, i) => {
          if (i && (b.r() < 0.18 || (now.lean && i === 3))) return;
          if (i) b.put(at, 'guzheng', row[(i * 2 + b.n) % row.length] + moved(b), 0.3 + (p.sing ? 0 : 0.14), 1.6, i % 2 ? 0.35 : -0.35);
        });
      } },
      { id: 'reply', from: 0, until: 0.72, level: 1.1, fader: 0, play: (b) => {
        const p = part(b.n);
        if (p.sing) sing(b, WATER, p.bar, p.sing === 1 ? 'xiao' : 'dizi', p.sing === 1 ? 0.52 : 0.46, { oct: p.sing === 1 ? 0 : 1, pan: 0.45 });
        else if (p.bar % 4 === 2) sing(b, BRUSH, 4, 'xiao', 0.42, { pan: 0.5 });
      } },
      { id: 'flow', from: 0, until: 0.6, level: 1.4, fader: 0, play: (b) => {
        const p = part(b.n), row = fiveNotes(p.chord, 55, 72), u = moved(b);
        b.put(0, 'bass', lowFive(p.chord, 36) + u, 0.21, 3.7, 0);
        b.put(0, 'strings', row[0] + u, 0.36, 3.8, -0.3);
        b.put(0.1, 'strings', row[Math.min(2, row.length - 1)] + u, 0.34, 3.7, 0.3);
      } },
      { id: 'drum', from: 0, until: 0.35, level: 0.85, fader: 0, play: (b) => {
        b.put(0, 'tom', 38, 0.36, 1);
        for (const [at, v] of [[1.5, 0.22], [2.5, 0.3], [3, 0.2], ...(b.n % 2 ? [[3.5, 0.24]] : [])]) b.put(at, 'frame', 45, v, 0.4, at % 1 ? 0.35 : -0.2);
      } },
      { id: 'bow', from: 0, until: 0.55, level: 1.2, fader: 0, play: (b) => {
        const p = part(b.n);
        if (p.sing) sing(b, BRUSH, p.bar, 'fiddle', 0.5, { oct: p.sing === 1 ? 0 : -1, pan: 0.2 });
      } },
      { id: 'camp', from: 0, level: 1.5, fader: 0, play: (b) => {
        if (!now.camp) return;
        const k = part(b.n).chord % 4;
        if (k < 2) sing(b, BRUSH, k, 'guzheng', 0.46, { pan: 0.1 });
        else if (k === 3) b.put(0, 'guzheng', 50 + moved(b), 0.4, 3);
      } },
      { id: 'dread', from: 0, fader: 0, play: (b) => {
        if (now.omen < 0.05) return;
        const u = moved(b);
        if (b.n % 2 === 0) {
          b.put(0, 'basses', 38 + u, 0.34, 7.6, 0);
          b.put(0, 'celli', 50 + u, 0.2, 7.6, -0.2);
          if (now.omen > 0.6) b.put(2.5, 'guzheng', 64 + u, 0.4, 2, 0.3, -2);
          if (now.omen > 0.85) b.put(4, 'trem', 69 + u, 0.13, 3.8, 0.3);
        }
        b.put(0, 'bdrum', 36, 0.32, 1);
        b.put(0, 'tom', 41, 0.2, 1, 0.15);
      } },

      // --- paper men ---------------------------------------------------------------
      { id: 'beats', from: 0.2, full: 0.55, level: 0.76, play: (b) => {
        for (const [s, m, v] of BEATS[b.n % 4]) b.put(s / 4, 'tom', m, v, 0.4, (m - 39) * 0.09);
        for (const s of now.lean ? [2, 10] : [2, 5, 10, 13]) b.put(s / 4, 'tick', s % 4 === 2 ? 79 : 84, 0.34, 0.2, s % 4 === 2 ? 0.4 : -0.4);
      } },
      { id: 'low', from: 0.42, full: 0.65, level: now.lean ? 0.9 : 0.7, play: (b) => {
        const { chord } = part(b.n), r = lowFive(chord, 38) + moved(b);
        for (const [at, o, v] of [[0, 0, 0.56], [0.75, 0, 0.36], [1.5, 12, 0.42], [2, 0, 0.5], [2.75, 0, 0.36], [3.5, 12, 0.42]]) b.put(at, 'celli', r + o, v, 0.5, -0.25);
        b.put(0, 'basses', r > 43 ? r - 12 : r, 0.42, 3.6, 0.15);
      } },
      { id: 'runs', from: 0.5, full: 0.75, level: now.lean ? 1.2 : 0.9, play: (b) => {
        const p = part(b.n), row = fiveNotes(p.chord, 57, 81);
        for (let s = 0; s < 16; s++) {
          if (s % 8 === 7 || (now.lean && s % 3)) continue;
          b.put(s / 4, 'guzheng', row[[0, 2, 1, 2, 3, 2, 1, 2][s % 8] % row.length] + moved(b), s % 4 === 0 ? 0.6 : 0.34, 0.2, s % 2 ? 0.35 : -0.35);
        }
      } },
      { id: 'wall', from: 0.7, full: 0.9, level: now.lean ? 0.95 : 0.75, play: (b) => {
        const p = part(b.n), row = fiveNotes(p.chord, 62, 78), u = moved(b);
        row.slice(0, now.lean ? 1 : 2).forEach((m, i) => b.put(0, 'trem', m + u, 0.3, 3.8, i ? 0.3 : -0.3));
        sing(b, BRUSH, (p.chord + 8) % 16, 'dizi', 0.6, { oct: 1, pan: 0.15 });
        b.put(0, 'timp', lowFive(p.chord, 43) + u, 0.6, 1);
      } },
      { id: 'edge', from: 0.88, level: 0.62, play: (b) => {
        for (let s = 0; s < 16; s++) if (now.lean ? s % 4 === 2 : s % 4) b.put(s / 4, 'tom', s % 2 ? 43 : 41, 0.26 + 0.1 * (s / 16), 0.3, s % 2 ? 0.4 : -0.4);
        if (b.n % 4 === 3 && !now.lean) brush(b, 3, 57, 11, 0.5, 0.08);
      } },
    ],
    cues: { start: (b) => {
      b.put(0, 'tom', 36, 0.8, 1);
      brush(b, 0, 81, -9, 0.6, 0.05);
      b.put(0.5, 'tom', 41, 0.46, 1, -0.3);
    } },
  };
}

const CALM = ['guzheng', 'xiao', 'bass', 'strings', 'tom', 'frame'] as const;
const FIGHT = ['tom', 'tick', 'celli', 'basses', 'dizi', 'fiddle', 'trem', 'timp', 'bdrum'] as const;

export const INK: Theme = {
  road, gain: 1.9, space: 'scroll',
  calm: CALM, fight: FIGHT, foe: INK_FOE,
  boss: inkBoss, after: true, voice: inkVoice, fx: INK_FX,
  faders(now, set) {
    if (now.act) { inkBossFaders(now, set); return; }
    const o = now.omen, c = now.colour, on = (now.camp ? 0 : 1) * Math.max(0, 1 - o * 2), secs = 1.4;
    set('pluck', now.camp ? 0 : Math.max(0, 1 - o * 1.3), 1.6);
    set('drops', (now.camp ? 0.4 : 0.5 + 0.5 * now.energy) * Math.max(0, 1 - o * 1.7), 1.8);
    set('reply', ease(c, 0.1, 0.25) * on, secs);
    set('flow', ease(c, 0.3, 0.5) * (now.camp ? 0.5 : 1) * Math.max(0, 1 - o * 1.4), secs);
    set('drum', ease(c, 0.55, 0.7) * on, secs);
    set('bow', ease(c, 0.75, 0.95) * on, secs);
    set('camp', now.camp ? 1 : 0, 1.6);
    set('dread', Math.min(1, o * 1.6), 1.2);
  },
  place: inkPlace,
};
