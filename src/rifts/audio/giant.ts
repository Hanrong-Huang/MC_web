// The Giant's Room: a music box left open on the desk, a waltz, and under it
// something very large and slow. Shrink, and the box is a storey above you: low,
// far, and the room rings like a hall (Mood.small; RiftAudio does the distance).
//
// Three beats to the bar, but one chord to the bar like the others, and every
// beat of the tune among the five, so that it can lie over them (harmony.ts).

import type { Bar, LayeredScore } from '../../engine/audio/Layers';
import { GIANT_FOE, giantBoss, giantBossFaders, giantVoice } from './giantBoss';
import { GIANT_FX, giantPlace } from './giantPlace';
import { HOME, chordNotes, fiveNotes, part, rootOver, sing, tune } from './harmony';
import type { Now, Theme } from './theme';

export const WALTZ = tune("6 2' 1' | 3'- 1' | 5 1' 3' | 2'-- | 6 2' 3' | 1'- 6 | 5 6 3 | 2--"
  + " | 2 6 1' | 6- 5 | 3 5 1' | 2'- 5 | 3' 2' 6 | 1' 3 5 | 6_ 5_ 3 1 | 2--", 3);
// the small high voice that answers
export const CHIMES = tune("0-- | 0 0 5' | 0-- | 0 5' 2' | 0-- | 0 3' 1' | 0-- | 0 6 2'"
  + " | 0-- | 0 1' 3' | 0-- | 0 0 2' | 0-- | 0-- | 0-- | 0 2' 6", 3);

const moved = (b: Bar): number => b.tonic - HOME;
/** two notes of the chord for the second and third beats */
export const pair = (n: number, low: number, high: number): number[] => fiveNotes(n, low, high).slice(0, 2);
// of six halves of a beat, pitch, blow
const SKINS: [number, number, number][][] = [
  [[0, 36, 0.76], [2, 41, 0.36], [3, 43, 0.28], [4, 38, 0.46]],
  [[0, 36, 0.76], [2, 38, 0.42], [4, 41, 0.4], [5, 43, 0.4]],
  [[0, 36, 0.76], [2, 41, 0.36], [3, 43, 0.28], [4, 38, 0.46]],
  [[0, 36, 0.76], [2, 41, 0.42], [3, 38, 0.44], [4, 41, 0.5], [5, 36, 0.58]],
];

function road(now: Now): LayeredScore {
  return {
    id: 'giant', bpm: 96, meter: 3, phrase: 4, needs: [...CALM, ...FIGHT],
    layers: [
      { id: 'box', from: 0, level: 0.86, fader: 1, play: (b) => {
        const p = part(b.n);
        if (b.n === 0) for (let i = 0; i < 6; i++) b.put(i * 0.5, 'musicbox', [62, 69, 74, 76, 81, 86][i] + moved(b), 0.4, 1, -0.2 + i * 0.08);
        if (p.sing) sing(b, WALTZ, p.bar, 'musicbox', p.sing === 1 ? 1 : 0.8, { oct: 1, pan: 0.12 });
      } },
      { id: 'boxFar', from: 0, level: 1.4, fader: 0, play: (b) => {
        if (now.small < 0.05) return; // (its fader is down: nobody would hear it)
        const p = part(b.n);
        if (p.sing) sing(b, WALTZ, p.bar, 'musicbox', 1, { pan: 0.2 });
        else sing(b, WALTZ, p.bar + 8, 'musicbox', 0.8, { pan: 0.2, only: (k) => k === 0 || b.n % 2 === 0 });
      } },
      // the comb's lower teeth
      { id: 'teeth', from: 0, until: 0.62, level: 0.8, fader: 1, play: (b) => {
        const p = part(b.n), u = moved(b), two = pair(p.chord, 64, 78);
        b.put(0, 'musicbox', rootOver(p.chord, 50) + u, 0.62, 2, -0.2);
        for (const at of [1, 2]) two.forEach((m, i) => { if (!(now.lean && i)) b.put(at + i * 0.03, 'musicbox', m + u, at === 1 ? 0.4 : 0.32, 1, -0.1 + i * 0.2); });
      } },
      { id: 'answer', from: 0, until: 0.62, level: 1.3, fader: 1, play: (b) => {
        const p = part(b.n);
        if (p.sing) sing(b, CHIMES, p.bar, 'celesta', 0.26, { oct: 1, pan: 0.45 });
        else if (p.bar % 4 === 2) sing(b, WALTZ, 6, 'harp', 0.34, { oct: 1, pan: -0.3 });
      } },
      // the size of the place
      { id: 'under', from: 0, level: 1.5, fader: 1, play: (b) => {
        const p = part(b.n), u = moved(b);
        b.put(0, 'basses', rootOver(p.chord, 33) + u, 0.2, 2.8, 0);
        if (!now.lean || b.n % 2 === 0) b.put(0, 'strings', chordNotes(p.chord, 48, 60)[0] + u, 0.4, now.lean ? 5.6 : 2.8, -0.2);
      } },
      { id: 'steps', from: 0, until: 0.5, level: 1.3, fader: 1, play: (b) => {
        if (b.n % 4 === 1) { b.put(0, 'bdrum', 36, 0.32, 1, 0.3); b.put(1.5, 'bdrum', 36, 0.24, 1, 0.35); }
        if (b.n % 8 === 0) b.put(0, 'chime', 50 + moved(b), 0.24, 4, -0.35);
      } },
      { id: 'camp', from: 0, level: 1.5, fader: 0, play: (b) => {
        if (!now.camp) return;
        const k = part(b.n).chord;
        if (k % 4 < 2) sing(b, WALTZ, k, 'musicbox', 0.6, { oct: 1, pan: 0.1 });
      } },
      { id: 'dread', from: 0, fader: 0, play: (b) => {
        if (now.omen < 0.05) return;
        const u = moved(b);
        if (b.n % 2 === 0) {
          b.put(0, 'basses', 38 + u, 0.34, 5.6, 0);
          b.put(0, 'celli', 50 + u, 0.2, 5.6, -0.2);
          if (now.omen > 0.85) b.put(3, 'trem', 63 + u, 0.13, 2.8, 0.3);
        }
        b.put(0, 'bdrum', 36, 0.32, 1);
        b.put(0, 'tom', 41, 0.2, 1, 0.15);
        if (now.omen > 0.4 && b.n % 4 === 2) b.put(1, 'musicbox', 86 + u, 0.4, 1, 0.4);
      } },

      // --- wind-up toys ------------------------------------------------------------
      { id: 'skins', from: 0.2, full: 0.55, level: 0.7, play: (b) => {
        for (const [s, m, v] of SKINS[b.n % 4]) b.put(s / 2, 'tom', m, v, 0.4, (m - 39) * 0.09);
        for (const s of now.lean ? [2] : [1, 2]) b.put(s, 'frame', 45, s === 1 ? 0.34 : 0.26, 0.3, s === 1 ? 0.45 : -0.45);
      } },
      { id: 'low', from: 0.42, full: 0.65, level: 0.76, play: (b) => {
        const { chord } = part(b.n), r = rootOver(chord, 38) + moved(b);
        [0, 7, 12, 7, 0, 7].forEach((o, i) => { if (!now.lean || i % 2 === 0) b.put(i / 2, 'celli', r + o, i === 0 ? 0.58 : 0.36, 0.42, -0.25); });
        b.put(0, 'basses', r > 43 ? r - 12 : r, 0.42, 2.7, 0.15);
      } },
      { id: 'run', from: 0.5, full: 0.78, level: 0.72, play: (b) => {
        const row = chordNotes(part(b.n).chord, 55, 77);
        [0, 1, 2, 3, 2, 1, 2, 3, 4, 3, 2, 1].forEach((k, i) => { if (!now.lean || i % 2 === 0) b.put(i / 4, 'spic', row[Math.min(k, row.length - 1)] + moved(b), i % 4 === 0 ? 0.6 : 0.32, 0.2, i % 2 ? 0.35 : -0.35); });
      } },
      { id: 'wall', from: 0.7, full: 0.9, level: 0.74, play: (b) => {
        const { chord } = part(b.n), u = moved(b);
        sing(b, WALTZ, chord + 8, 'fiddle', 0.62, { pan: -0.15 });
        chordNotes(chord, 62, 74).slice(0, now.lean ? 1 : 2).forEach((m, i) => b.put(0, 'trem', m + u, 0.26, 2.8, i ? 0.3 : -0.3));
        b.put(0, 'timp', rootOver(chord, 43) + u, 0.6, 1);
      } },
      { id: 'edge', from: 0.88, level: 0.6, play: (b) => {
        for (let s = 0; s < 12; s++) if (now.lean ? s % 4 === 2 : s % 4) b.put(s / 4, 'tom', s % 2 ? 43 : 41, 0.26 + 0.1 * (s / 12), 0.3, s % 2 ? 0.4 : -0.4);
      } },
    ],
    cues: { start: (b) => {
      b.put(0, 'tom', 36, 0.8, 1);
      b.put(0, 'basses', 38 + moved(b), 0.44, 2.4, 0.1);
      b.put(0, 'pizz', 62 + moved(b), 0.7, 0.4, -0.2);
      b.put(0.5, 'pizz', 69 + moved(b), 0.7, 0.4, 0.2);
    } },
  };
}

const CALM = ['musicbox', 'celesta', 'harp', 'basses', 'strings', 'bdrum', 'chime'] as const;
const FIGHT = ['tom', 'frame', 'celli', 'spic', 'trem', 'fiddle', 'timp', 'pizz'] as const;

export const GIANT: Theme = {
  road, gain: 1.9, space: 'carpet', spaceSmall: 'under',
  calm: CALM, fight: FIGHT, foe: GIANT_FOE,
  boss: giantBoss, voice: giantVoice, fx: GIANT_FX,
  faders(now, set) {
    if (now.act) { giantBossFaders(now, set); return; }
    const o = now.omen, on = now.camp ? 0 : Math.max(0, 1 - o * 1.4), tiny = now.small > 0.5;
    set('box', tiny ? 0 : on, 0.35);
    set('boxFar', tiny ? on : 0, 0.35);
    set('teeth', (now.camp ? 0.35 : 0.6 + 0.4 * now.energy) * (tiny ? 0.35 : 1) * Math.max(0, 1 - o * 1.7), tiny ? 0.35 : 1.4);
    set('answer', tiny ? 0 : on, 0.5);
    set('under', (now.camp ? 0.6 : 1) * (tiny ? 0.8 : 1) * (1 - o * 0.7), 1);
    set('steps', now.camp ? 0.5 : 1, 1.6);
    set('camp', now.camp ? 1 : 0, 1.6);
    set('dread', Math.min(1, o * 1.6), 1.2);
  },
  place: giantPlace,
};
