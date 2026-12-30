// The Inverted City: two cities sing to each other across the gap. The strings
// belong to the lower one, the flute to the upper one, and what the flute sings
// is the strings' tune hung upside down. Whoever's street you stand on leads;
// the other answers from far away. Turn over and they change places at once.
//
// Fights add players, never another tune: skins, then low strings, then a run of
// short bows, then the brass. All of them move in triplets, so the 84 of the
// walk carries a 126 inside it (two beats of one are three of the other): the
// boss can simply go on at 126.

import type { Bar, LayeredScore } from '../../engine/audio/Layers';
import { HOME, chordNotes, rootOver, sing, tune, voicings } from './harmony';
import type { Now, Theme } from './theme';
import { cityPlace } from './cityPlace';
import { BOSS, cityBoss, cityBossFaders, cityVoice } from './cityBoss';

// sixteen bars: a call that reaches up a fifth and settles, twice over the chords
export const CALL = tune('2. 6_ 6 5 | 3-- 1_ 2_ | 3 5- 3 | 2-- 0 | 2. 6_ 6 5 | 1\'- 6 5 | 6 5_ 3. 1 | 2---'
  + ' | 6. 7_ 6 3 | 5- 1 3 | 5. 6_ 5 2 | 2- 7, 2 | 6 1\' 2\'- | 1\'. 6_ 3- | 5 6 1\' 6 | 5- 2-');
// what comes back from the other side, in the gaps
export const REPLY = tune('0--- | 0. 5_ 3_ 2_ 5 | 0--- | 0 5_ 2_ 1_ 2_ 5 | 0--- | 0--- | 0--- | 0_ 6_ 5_ 3_ 2-'
  + ' | 0--- | 0--- | 0--- | 0--- | 0--- | 0- 3_ 2_ 1 | 0--- | 0- 5_ 4_ 2');

const BED = voicings(3, 60), WALL = voicings(3, 67);
const T = 1 / 3; // a triplet quaver: a quaver at 126

/** Two bars to arrive, then: tune, air, tune in thinner clothes, air. */
const part = (n: number): { sing: 0 | 1 | 2; bar: number; chord: number } => {
  if (n < 2) return { sing: 0, bar: 0, chord: 0 };
  const k = (n - 2) % 48;
  return { sing: k < 16 ? 1 : k < 24 ? 0 : k < 40 ? 2 : 0, bar: k < 16 ? k : k < 24 ? k - 16 : k < 40 ? k - 24 : k - 40, chord: k % 8 };
};
const moved = (b: Bar): number => b.tonic - HOME;

/** A chord held for its bar; in the last one the fourth sinks to the third. */
function hold(set: readonly number[][], chord: number, put: (m: number, i: number, at: number, d: number) => void): void {
  set[chord].forEach((m, i) => {
    if (chord < 7 || set[8].includes(m)) { put(m, i, 0, 4); return; }
    put(m, i, 0, 2);
    put(set[8][i], i, 2, 2);
  });
}

const STEPS = [[0, 1, 2, 3, 4, 3, 2, 3], [0, 2, 1, 3, 2, 4, 3, -1], [0, -1, 2, 1, 3, -1, 4, 2], [0, 1, 3, -1, 2, 4, -1, 3]];
const RUN = [0, 2, 1, 2, 3, 2, 1, 2, 4, 3, 2, 1];
// slot (of twelve), pitch, blow
const SKINS: [number, number, number][][] = [
  [[0, 36, 0.74], [4, 43, 0.38], [6, 38, 0.56], [10, 41, 0.42]],
  [[0, 36, 0.74], [3, 43, 0.3], [6, 38, 0.56], [8, 41, 0.38], [11, 43, 0.32]],
  [[0, 36, 0.74], [4, 41, 0.4], [7, 43, 0.3], [8, 38, 0.52], [10, 41, 0.36]],
  [[0, 36, 0.74], [4, 43, 0.38], [6, 38, 0.5], [8, 43, 0.4], [9, 41, 0.46], [10, 38, 0.54], [11, 36, 0.62]],
];

function road(now: Now): LayeredScore {
  return {
    id: 'city', bpm: 84, meter: 4, phrase: 4, needs: [...CALM, ...FIGHT],
    layers: [
      {
        // the evening itself: held chords, half lit
        id: 'bed', from: 0, until: 0.62, level: 1.5, fader: 1, play: (b) => {
          hold(BED, part(b.n).chord, (m, i, at, d) => { if (i < 2 || !(now.camp || now.lean)) b.put(at + i * 0.08, 'pad', m + moved(b), 0.3 - i * 0.03, d - 0.3, [-0.35, 0.35, 0][i]); });
        },
      },
      {
        id: 'floor', from: 0, until: 0.42, level: 1.5, fader: 1, play: (b) => {
          const { chord } = part(b.n);
          b.put(0, 'bass', rootOver(chord, 36) + moved(b), 0.21, 3.7, 0);
        },
      },
      {
        // a harp walking: up the chord on the ground, down it on the ceiling
        id: 'steps', from: 0, until: 0.44, level: 1.5, fader: 0.7, play: (b) => {
          const p = part(b.n), s = STEPS[(b.n * 3 + (b.n >> 2)) % 4];
          // (under a held E the F would rub, and the bass has it anyway)
          const up = chordNotes(p.chord, 57, 81).filter((m) => p.chord !== 1 && p.chord !== 6 || m % 12 !== 5), rows = now.up > 0 ? up : up.reverse();
          s.forEach((k, i) => {
            if (k < 0 || (i % 2 && b.r() < 0.22)) return;
            b.put(i * 0.5, 'harp', rows[Math.min(k, rows.length - 1)] + moved(b), (i % 4 === 0 ? 0.36 : 0.25) * (p.sing ? 0.85 : 1), 0.8, (i % 2 ? 0.3 : -0.3) * now.up);
          });
        },
      },
      // the lower city: leads while you stand on the ground, answers when you don't
      { id: 'lowCall', from: 0, level: 1.5, fader: 1, play: (b) => {
        const p = part(b.n);
        if (p.sing === 1) {
          // quick bows for the edge of each note, slow ones for its body
          sing(b, CALL, p.bar, 'fiddle', 0.6, { pan: -0.15 });
          sing(b, CALL, p.bar, 'strings', 1, { pan: 0.1 });
          if (p.bar > 7 && !now.lean) sing(b, CALL, p.bar, 'fiddle', 0.16, { oct: 1, pan: 0.2 });
        }
        if (p.sing === 2) sing(b, CALL, p.bar, 'fiddle', 0.74, { pan: -0.1 });
      } },
      { id: 'lowReply', from: 0, level: 1.2, fader: 0, play: (b) => { const p = part(b.n); if (p.sing) sing(b, REPLY, p.bar, 'fiddle', 0.56, { pan: -0.55 }); } },
      // the upper city: the same tune in the mirror
      { id: 'highCall', from: 0, level: 1.5, fader: 0, play: (b) => {
        const p = part(b.n);
        if (p.sing) sing(b, CALL, p.bar, 'flute', p.sing === 1 ? 0.33 : 0.38, { flip: true, oct: p.sing === 1 ? 0 : -1, pan: 0.12 });
      } },
      { id: 'highReply', from: 0, level: 1.2, fader: 1, play: (b) => { const p = part(b.n); if (p.sing) sing(b, REPLY, p.bar, 'flute', 0.28, { flip: true, pan: 0.55 }); } },
      {
        // by the fire: the first notes of the tune, one at a time
        id: 'camp', from: 0, level: 1.5, fader: 0, play: (b) => {
          if (!now.camp) return;
          const p = part(b.n), k = p.chord % 4;
          if (k < 2) sing(b, CALL, k, 'harp', 0.34, { oct: now.up > 0 ? 1 : 0, flip: now.up < 0, pan: 0.1 });
          else if (k === 3) sing(b, REPLY, 7, 'harp', 0.24, { oct: 1, pan: -0.2 });
        },
      },
      {
        // the way to the boss: one low note, and something knocking under the street
        id: 'dread', from: 0, fader: 0, play: (b) => {
          if (now.omen < 0.05) return;
          if (b.n % 2 === 0) {
            b.put(0, 'basses', 38 + moved(b), 0.34, 7.6, 0);
            b.put(0, 'celli', 50 + moved(b), 0.2, 7.6, -0.2); // (the same, where a phone can say it)
            if (now.omen > 0.85) b.put(4, 'trem', 63 + moved(b), 0.13, 3.8, 0.3);
          }
          b.put(0, 'bdrum', 36, 0.3, 1);
          b.put(0, 'tom', 43, 0.2, 1, 0.15);
          if (now.omen > 0.5) b.put(0.34, 'bdrum', 36, 0.2, 1);
        },
      },

      // --- trouble ---------------------------------------------------------------
      {
        id: 'skins', from: 0.2, full: 0.55, level: 0.74, play: (b) => {
          for (const [s, m, v] of SKINS[b.n % 4]) b.put(s * T, 'tom', m, v, 0.4, (m - 39) * 0.09);
          for (const s of now.lean ? [2, 8] : [2, 5, 8, 11]) b.put(s * T, 'frame', 45, s % 6 === 2 ? 0.34 : 0.2, 0.3, s % 6 === 2 ? 0.45 : -0.45);
        },
      },
      {
        id: 'low', from: 0.42, full: 0.65, level: 0.84, play: (b) => {
          const { chord } = part(b.n), r = rootOver(chord, 38) + moved(b);
          [0, 0, 7, 0, 12, 7].forEach((o, i) => b.put(i * 2 * T, 'celli', r + o, i % 3 === 0 ? 0.52 : 0.36, 0.42, -0.25));
          b.put(0, 'basses', r > 43 ? r - 12 : r, 0.42, 3.6, 0.15);
        },
      },
      {
        // short bows, quavers at 126; the accents fall in threes across the bar
        id: 'run', from: 0.5, full: 0.78, level: 0.76, play: (b) => {
          const p = part(b.n), row = chordNotes(p.chord, 50, 72);
          RUN.forEach((k, i) => {
            const m = row[now.up > 0 ? k : 5 - k];
            b.put(i * T, 'spic', m + moved(b), i % 4 === 0 ? 0.52 : i % 2 ? 0.26 : 0.34, 0.24, i % 2 ? 0.35 : -0.35);
          });
        },
      },
      {
        id: 'wall', from: 0.7, full: 0.9, level: 0.66, play: (b) => {
          const { chord } = part(b.n);
          hold(WALL, chord, (m, i, at, d) => { if (i || !now.lean) b.put(at, 'trem', m + moved(b), 0.27, d - 0.2, 0); });
          // the call again, as a signal
          if (chord === 0 || chord === 1 || chord === 4 || chord === 5) sing(b, CALL, chord, 'horn', 0.44, { pan: 0.2 });
          b.put(0, 'timp', rootOver(chord, 43) + moved(b), 0.6, 1);
          if (chord % 2) for (const s of [9, 10, 11]) b.put(s * T, 'timp', rootOver(chord, 43) + moved(b), 0.3 + (s - 9) * 0.1, 0.3);
        },
      },
      {
        // the last breath
        id: 'edge', from: 0.88, level: 0.6, play: (b) => {
          for (let s = 0; s < 12; s++) if (now.lean ? s % 4 === 2 : s % 4) b.put(s * T, 'tom', s % 2 ? 43 : 41, 0.26 + 0.1 * (s / 12), 0.3, s % 2 ? 0.4 : -0.4);
          if (b.n % 4 === 3) b.put(1, 'swell', 60, 0.3, 3);
        },
      },
    ],
    cues: {
      /** someone has seen you: on the next beat, before the drums have their bar */
      start: (b) => {
        b.put(0, 'tom', 36, 0.8, 1);
        b.put(0, 'basses', 38 + moved(b), 0.44, 2.4, 0.1);
        b.put(T, 'tom', 43, 0.36, 1, 0.3);
        b.put(2 * T, 'tom', 41, 0.46, 1, -0.3);
      },
    },
    ends: {
      // the two halves of the tune together at last, and home, in major
      won: { bars: 2.5, play: (b) => {
        const u = moved(b);
        for (const m of BED[6]) b.put(0, 'pad', m + u, 0.3, 3.4);
        b.put(0, 'basses', 41 + u, 0.4, 3.8);
        sing(b, CALL, 6, 'strings', 0.85, { pan: -0.3 });
        sing(b, CALL, 6, 'flute', 0.44, { flip: true, pan: 0.3 });
        for (const [m, i, v] of [[38, 'basses', 0.44], [50, 'celli', 0.34], [57, 'celli', 0.3], [62, 'strings', 0.8], [66, 'strings', 0.6], [69, 'strings', 0.55], [86, 'flute', 0.36]] as const) b.put(4, i, m + u, v, 5.4, (m - 62) * 0.01);
        [62, 66, 69, 74, 78, 81].forEach((m, i) => b.put(4 + i * 0.16, 'harp', m + u, 0.34, 3));
        b.put(4, 'timp', 50 + u, 0.5, 2);
      } },
    },
  };
}

const CALM = ['pad', 'bass', 'harp', 'strings', 'fiddle', 'flute'] as const;
const FIGHT = ['tom', 'frame', 'bdrum', 'celli', 'basses', 'spic', 'trem', 'horn', 'timp', 'swell'] as const;

export const CITY: Theme = {
  road, gain: 1.9,
  calm: CALM, fight: FIGHT, foe: BOSS, space: 'street',
  boss: cityBoss, voice: cityVoice,
  faders(now, set) {
    if (now.act) { cityBossFaders(now, set); return; }
    const o = now.omen, lead = (now.camp ? 0 : 1 + 0.4 * now.danger) * Math.max(0, 1 - o * 2.5), up = now.up > 0;
    const secs = now.camp ? 1.6 : 0.4; // (quick: the voices change places while the world turns)
    set('lowCall', up ? lead : 0, secs);
    set('highReply', up ? lead : 0, secs);
    set('highCall', up ? 0 : lead, secs);
    set('lowReply', up ? 0 : lead, secs);
    set('steps', (now.camp ? 0.35 : 0.45 + 0.55 * now.energy) * Math.max(0, 1 - o * 1.7), 1.8);
    set('bed', Math.max(0, 1 - Math.max(0, o - 0.2) * 1.4), 1.8);
    set('floor', (now.camp ? 0.6 : 1) * (1 - o), 1.8);
    set('camp', now.camp ? 1 : 0, 1.6);
    set('dread', Math.min(1, o * 1.6), 1.2);
  },
  place: cityPlace,
};
