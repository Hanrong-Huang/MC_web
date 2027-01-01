// Ink Landscape: a picture that is still only lines, and most of it is paper. A
// guzheng says two bars and lets them ring. Colour brings the xiao, then the hand
// across all the strings, then, once in a walk and a long way off, an erhu; until
// they come the guzheng says their lines, and when the ink rain takes the colour,
// they go with it. One of them at a time, and seconds of nobody.
//
// Five notes and no others (C D E G A). Where the round's chord stands on F, the
// low notes take its third. Fights are the same 68 with sixteenths on the skins.

import type { Bar, LayeredScore } from '../../engine/audio/Layers';
import { FIVE, HOME, chordAt, fiveNotes, part, rootOver, sing, tune } from './harmony';
import { INK_FOE, inkBoss, inkBossFaders, inkVoice } from './inkBoss';
import { INK_FX, inkPlace } from './inkPlace';
import type { Now, Theme } from './theme';

// one stroke, lifted, and one laid down: D D E C, then A G A
export const BRUSH = tune("2' 2'_ 3'_ 1'. 0_ | 6_ 5_ 6-- | 1' 1'_ 2'_ 6- | 5_ 3_ 5-- | 2' 2'_ 3'_ 5'- | 3'_ 2'_ 3'-- | 2' 1'_ 6_ 1'- | 6_ 1'_ 2'--"
  + " | 2' 2'_ 3'_ 1'. 0_ | 6_ 1'_ 2'-- | 3' 2'_ 1'_ 5- | 5_ 6_ 2'-- | 2' 2'_ 3'_ 5'- | 3'_ 2'_ 1'-- | 1' 1'_ 2'_ 6- | 5_ 3_ 2--");

/** A walk through the picture: one of them speaks, and then nobody does. Two bars
 *  of the tune to a phrase; what is not in here is wind and water. */
const WALK = 36;
type Who = 'strings' | 'breath' | 'bow';
const SAID: readonly [number, number, Who][] = [[1, 0, 'strings'], [5, 2, 'breath'], [10, 4, 'breath'], [12, 6, 'breath'], [17, 8, 'bow'], [19, 10, 'bow'], [24, 12, 'strings'], [28, 14, 'breath']];
/** the low string that a phrase is laid on: bar of the walk, pitch, beat */
const GROUND: readonly [number, number, number][] = [[0, 38, 0], [3, 45, 0], [7, 43, 0], [10, 38, 0], [14, 45, 0], [17, 50, 0], [21, 45, 0], [24, 38, 0], [30, 38, 2]];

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
    if (m !== undefined) b.put(at + k * step, 'zheng', m + moved(b), v * (0.6 + 0.4 * (k / Math.abs(n))), 0.8, -0.3 + 0.6 * (k / Math.abs(n)));
  }
}

// sixteenth, pitch, blow
const BEATS: [number, number, number][][] = [
  [[0, 36, 0.78], [3, 41, 0.36], [6, 38, 0.52], [8, 36, 0.58], [11, 43, 0.34], [14, 41, 0.44]],
  [[0, 36, 0.78], [3, 43, 0.3], [4, 41, 0.4], [7, 38, 0.5], [10, 36, 0.54], [12, 41, 0.4], [14, 43, 0.36]],
  [[0, 36, 0.78], [3, 41, 0.36], [6, 38, 0.52], [8, 36, 0.58], [10, 43, 0.32], [13, 41, 0.44]],
  [[0, 36, 0.78], [4, 38, 0.5], [6, 41, 0.42], [8, 36, 0.56], [10, 41, 0.4], [12, 38, 0.52], [13, 41, 0.46], [14, 43, 0.54], [15, 36, 0.62]],
];

const COMES: Record<Who, number> = { strings: 0, breath: 0.1, bow: 0.55 };
const here = (now: Now, w: Who): boolean => w === 'strings' || now.colour > COMES[w] + 0.05;

function road(now: Now): LayeredScore {
  /** the phrase this bar belongs to, if it is for `who` to say */
  const phrase = (b: Bar, who: Who): { bar: number; who: Who } | null => {
    const k = b.n % WALK, s = SAID.find(([n]) => k === n || k === n + 1);
    return s && (here(now, s[2]) ? s[2] : 'strings') === who ? { bar: s[1] + k - s[0], who: s[2] } : null;
  };
  return {
    id: 'ink', bpm: 68, meter: 4, phrase: 4, needs: [...CALM, ...FIGHT],
    layers: [
      { id: 'strings', from: 0, until: 0.6, level: 1.5, fader: 1, play: (b) => {
        const said = phrase(b, 'strings');
        if (!said) return;
        // (a line of somebody who isn't here yet, softer)
        sing(b, BRUSH, said.bar, 'zheng', said.who === 'strings' ? 0.8 : 0.56, { pan: -0.08, legato: 1.5 });
        // a touch from below before the note that is left to ring
        if (said.bar % 2) b.put(0.9, 'zheng', fiveNotes(part(said.bar + 2).chord, 60, 72)[0] + moved(b), 0.24, 0.3, 0.05);
      } },
      { id: 'ground', from: 0, until: 0.5, level: 1.5, fader: 0.7, play: (b) => {
        const k = b.n % WALK;
        for (const [n, m, at] of GROUND) if (n === k) { b.put(at, 'zheng', m + moved(b), 0.56, 7, -0.2); if (m === 38) b.put(at + 0.07, 'zheng', 50 + moved(b), 0.24, 5, -0.2); }
        // the string only touched
        if (k === 22) [[0, 74, 0.24], [0.9, 79, 0.2], [1.8, 86, 0.15]].forEach(([at, m, v]) => b.put(at, 'zheng', m + moved(b), v, 4, 0.15));
      } },
      { id: 'breath', from: 0, until: 0.72, level: 1.1, fader: 0, play: (b) => {
        const said = phrase(b, 'breath');
        if (said) sing(b, BRUSH, said.bar, 'dongxiao', said.bar === 5 ? 0.66 : 0.56, { pan: 0.1, legato: 1 });
        else if (b.n % WALK === 31 && here(now, 'breath')) b.put(0, 'dongxiao', 69 + moved(b), 0.3, 3.6, 0.4, -2);
      } },
      { id: 'wash', from: 0, until: 0.6, level: 1.4, fader: 0, play: (b) => { if (b.n % WALK === 9) brush(b, 2.9, 50, 11, 0.34, 0.1); } },
      { id: 'bow', from: 0, until: 0.55, level: 1.2, fader: 0, play: (b) => {
        const said = phrase(b, 'bow');
        if (said) sing(b, BRUSH, said.bar, 'erhu', 0.34, { pan: 0.5, legato: 1 });
      } },
      { id: 'camp', from: 0, level: 1.5, fader: 0, play: (b) => {
        if (!now.camp) return;
        const k = part(b.n).chord % 4;
        if (k < 2) sing(b, BRUSH, k, 'zheng', 0.46, { pan: 0.1 });
        else if (k === 3) b.put(0, 'zheng', 50 + moved(b), 0.4, 3);
      } },
      { id: 'dread', from: 0, fader: 0, play: (b) => {
        if (now.omen < 0.05) return;
        const u = moved(b);
        if (b.n % 2 === 0) {
          b.put(0, 'basses', 38 + u, 0.34, 7.6, 0);
          b.put(0, 'celli', 50 + u, 0.2, 7.6, -0.2);
          if (now.omen > 0.6) b.put(2.5, 'zheng', 64 + u, 0.4, 2, 0.3, -2);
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
          b.put(s / 4, 'zheng', row[[0, 2, 1, 2, 3, 2, 1, 2][s % 8] % row.length] + moved(b), s % 4 === 0 ? 0.6 : 0.34, 0.2, s % 2 ? 0.35 : -0.35);
        }
      } },
      { id: 'wall', from: 0.7, full: 0.9, level: now.lean ? 0.95 : 0.75, play: (b) => {
        const p = part(b.n), row = fiveNotes(p.chord, 62, 78), u = moved(b);
        row.slice(0, now.lean ? 1 : 2).forEach((m, i) => b.put(0, 'trem', m + u, 0.3, 3.8, i ? 0.3 : -0.3));
        sing(b, BRUSH, (p.chord + 8) % 16, 'qudi', 0.6, { oct: 1, pan: 0.15 });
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

const CALM = ['zheng', 'dongxiao', 'erhu'] as const;
const FIGHT = ['tom', 'tick', 'celli', 'basses', 'qudi', 'erhu', 'trem', 'timp', 'bdrum'] as const;

export const INK: Theme = {
  road, gain: 1.9, space: 'scroll',
  calm: CALM, fight: FIGHT, foe: INK_FOE, comes: { set: 'dragon', part: 4 },
  boss: inkBoss, after: true, voice: inkVoice, fx: INK_FX,
  faders(now, set) {
    if (now.act) { inkBossFaders(now, set); return; }
    const o = now.omen, c = now.colour, on = (now.camp ? 0 : 1) * Math.max(0, 1 - o * 2), secs = 1.4;
    set('strings', now.camp ? 0 : Math.max(0, 1 - o * 1.3), 1.6);
    set('ground', (now.camp ? 0.4 : 1) * Math.max(0, 1 - o * 1.7), 1.8);
    set('breath', ease(c, COMES.breath, 0.25) * on, secs);
    set('wash', ease(c, 0.3, 0.45) * on, secs);
    set('bow', ease(c, COMES.bow, 0.75) * on, secs);
    set('camp', now.camp ? 1 : 0, 1.6);
    set('dread', Math.min(1, o * 1.6), 1.2);
  },
  place: inkPlace,
};
