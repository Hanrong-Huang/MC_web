// The Inverted City: two cities sing to each other across the gap, on instruments
// nobody else in the game has. One cello belongs to the lower one; rubbed wine
// glasses, hand chimes and wind chimes hang in the upper one. On the ground the
// cello leads and glass answers it upside down; turn over and they change places
// at once: the tune is up in the glass, and the cello hangs under it in the mirror.
//
// Fights add no other tune and no drum: a hand on the cello's own body, iron and
// chains, then short bows. All of them move in triplets, so the 84 of the walk
// carries a 126 inside it (two beats of one are three of the other): the boss can
// simply go on at 126. A pipe organ waits for the boss's last stage.

import type { Bar, LayeredScore } from '../../engine/audio/Layers';
import { HOME, chordNotes, fiveNotes, part, rootOver, sing, tune } from './harmony';
import type { Now, Theme } from './theme';
import { CITY_FX, cityPlace } from './cityPlace';
import { BOSS, cityBoss, cityBossFaders, cityVoice } from './cityBoss';

// sixteen bars: a call that reaches up a fifth and settles, twice over the chords
export const CALL = tune('2. 6_ 6 5 | 3-- 1_ 2_ | 3 5- 3 | 2-- 0 | 2. 6_ 6 5 | 1\'- 6 5 | 6 5_ 3. 1 | 2---'
  + ' | 6. 7_ 6 3 | 5- 1 3 | 5. 6_ 5 2 | 2- 7, 2 | 6 1\' 2\'- | 1\'. 6_ 3- | 5 6 1\' 6 | 5- 2-');
// what comes back from the other side, in the gaps
export const REPLY = tune('0--- | 0. 5_ 3_ 2_ 5 | 0--- | 0 5_ 2_ 1_ 2_ 5 | 0--- | 0--- | 0--- | 0_ 6_ 5_ 3_ 2-'
  + ' | 0--- | 0--- | 0--- | 0--- | 0--- | 0- 3_ 2_ 1 | 0--- | 0- 5_ 4_ 2');

const T = 1 / 3; // a triplet quaver: a quaver at 126

const moved = (b: Bar): number => b.tonic - HOME;

/** the swing of the chimes: beat, which of five notes, blow */
const SWING: readonly [number, number, number][] = [[0, 0, 0.62], [2 * T, 2, 0.36], [1, 3, 0.5], [5 * T, 1, 0.34], [2, 2, 0.52], [8 * T, 3, 0.36], [3, 1, 0.46], [11 * T, 2, 0.3]];
// slot (of twelve), low or knuckles, blow: threes across the bar
const HAND: readonly (readonly [number, number, number])[][] = [
  [[0, 36, 0.9], [3, 36, 0.55], [6, 36, 0.8], [8, 39, 0.4], [10, 39, 0.5]],
  [[0, 36, 0.9], [3, 36, 0.55], [5, 40, 0.34], [6, 36, 0.8], [10, 39, 0.5]],
  [[0, 36, 0.9], [3, 36, 0.55], [6, 36, 0.8], [8, 39, 0.4], [9, 40, 0.34], [10, 39, 0.5]],
  [[0, 36, 0.9], [3, 36, 0.55], [6, 36, 0.8], [8, 38, 0.42], [9, 39, 0.5], [10, 40, 0.58], [11, 36, 0.66]],
];
const ACCENT = [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 1, 0];
/** the two notes a chord leaves ringing above */
const AIR: readonly (readonly [number, number])[] = [[69, 74], [69, 72], [67, 72], [67, 74], [69, 74], [69, 76], [69, 72], [67, 74]];

function road(now: Now): LayeredScore {
  return {
    id: 'city', bpm: 84, meter: 4, phrase: 4, needs: [...CALM, ...FIGHT],
    layers: [
      {
        // the evening itself: two glasses rubbed, far apart
        id: 'bed', from: 0, until: 0.62, level: 1, fader: 1, play: (b) => {
          const two = AIR[part(b.n).chord];
          two.forEach((m, i) => { if (!(i && now.lean && now.danger > 0.4)) b.put(i * 0.5, 'wine', m + moved(b), 0.3, 3.9 - i * 0.5, i ? 0.45 : -0.45); });
          if (b.n % 24 === 0) b.put(0, 'windbell', now.up > 0 ? 36 : 37, 0.5, 4, 0.35);
        },
      },
      {
        id: 'floor', from: 0, until: 0.42, level: 1, fader: 1, play: (b) => {
          const { chord } = part(b.n), r = rootOver(chord, 36) + moved(b);
          b.put(0, 'pluck', r, 0.6, 1.8, -0.05);
          b.put(8 * T, 'pluck', r + (chord === 3 || chord === 7 ? 0 : 7), 0.32, 1.2, -0.05);
        },
      },
      {
        // the chimes swing: up the chord on the ground, down it on the ceiling
        id: 'steps', from: 0, until: 0.44, level: 1, fader: 0.7, play: (b) => {
          const p = part(b.n), five = fiveNotes(p.chord, 62, 79).slice(0, 5), row = now.up > 0 ? five : five.reverse();
          SWING.forEach(([at, k, v], i) => {
            if (i % 2 && b.r() < 0.16) return;
            b.put(at, 'bell', row[Math.min(k, row.length - 1)] + moved(b), v * (p.sing ? 0.38 : 0.52), 0.7, (i % 2 ? 0.42 : -0.42) * now.up);
          });
        },
      },
      // the lower city: the cello leads while you stand on the ground ...
      { id: 'lowCall', from: 0, level: 1, fader: 1, play: (b) => {
        const p = part(b.n);
        if (p.sing) sing(b, CALL, p.bar, 'lone', p.sing === 1 ? 0.9 : 0.66, { oct: -1, pan: -0.12 });
      } },
      // ... and hangs under the glass, in the mirror, when you don't
      { id: 'lowReply', from: 0, level: 1, fader: 0, play: (b) => { const p = part(b.n); if (p.sing) sing(b, CALL, p.bar, 'lone', 0.5, { flip: true, oct: -2, pan: -0.2 }); } },
      // the upper city: the tune in the glass
      { id: 'highCall', from: 0, level: 1, fader: 0, play: (b) => {
        const p = part(b.n);
        if (!p.sing) return;
        sing(b, CALL, p.bar, 'wine', 0.9, { oct: 1, pan: 0.18 });
        sing(b, CALL, p.bar, 'bell', p.sing === 1 ? 0.55 : 0.36, { oct: 1, pan: 0.1, legato: 0.5 });
      } },
      { id: 'highReply', from: 0, level: 1, fader: 1, play: (b) => {
        const p = part(b.n);
        if (!p.sing) return;
        sing(b, REPLY, p.bar, 'wine', 0.7, { flip: true, oct: -1, pan: 0.45 });
        sing(b, REPLY, p.bar, 'bell', 0.36, { flip: true, pan: 0.45, legato: 0.5 });
      } },
      {
        // by the fire: the first notes of the tune, one at a time
        id: 'camp', from: 0, level: 1, fader: 0, play: (b) => {
          if (!now.camp) return;
          const p = part(b.n), k = p.chord % 4;
          if (k < 2) sing(b, CALL, k, 'bell', 0.5, { oct: now.up > 0 ? 1 : 0, flip: now.up < 0, pan: 0.1, legato: 0.8 });
          else if (k === 3) sing(b, REPLY, 7, 'bell', 0.36, { oct: 1, pan: -0.2, legato: 0.8 });
        },
      },
      {
        // the way to the boss: one low note, and something knocking under the street
        id: 'dread', from: 0, fader: 0, play: (b) => {
          if (now.omen < 0.05) return;
          if (b.n % 2 === 0) {
            b.put(0, 'lone', 38 + moved(b), 0.5, 7.6, 0);
            b.put(0, 'lone', 50 + moved(b), 0.28, 7.6, -0.2); // (the same, where a phone can say it)
            if (now.omen > 0.85) b.put(4, 'wine', 74 + moved(b), 0.3, 3.8, 0.3);
            if (now.omen > 0.5) b.put(5.5, 'chain', 36 + (b.n >> 1) % 3, 0.3, 1, 0.4);
          }
          b.put(0, 'knock', 36, 0.55, 1);
          if (now.omen > 0.5) b.put(0.34, 'knock', 36, 0.36, 1);
        },
      },

      // --- trouble ---------------------------------------------------------------
      {
        id: 'skins', from: 0.2, full: 0.55, level: 0.9, play: (b) => {
          for (const [s, m, v] of HAND[b.n % 4]) b.put(s * T, 'knock', m, v, 0.4, m < 38 ? -0.05 : (m - 39) * 0.25);
          for (const s of now.lean ? [3] : [3, 9]) b.put(s * T, 'iron', 86, s === 3 ? 0.7 : 0.5, 0.3, s === 3 ? 0.35 : -0.35);
          if (b.n % 4 === 0) b.put(0, 'chain', 36 + (b.n >> 2) % 3, 0.55, 1, -0.4);
        },
      },
      {
        // short bows, quavers at 126; the accents fall in threes across the bar
        id: 'low', from: 0.42, full: 0.65, level: 0.95, play: (b) => {
          const { chord } = part(b.n), r = rootOver(chord, 38) + moved(b), fifth = chord === 3 || chord === 7 ? 5 : 7;
          ACCENT.forEach((hit, i) => {
            const m = hit ? r : r + [0, fifth, 12, 0, fifth, 12][i % 6];
            b.put(i * T, 'bows', now.up > 0 ? m : 2 * HOME + 2 * moved(b) - m, hit ? 0.8 : 0.45, 0.24, -0.14);
          });
        },
      },
      {
        // the chimes strike what the cello does not say: the mirror of the tune, on its strong beats
        id: 'run', from: 0.5, full: 0.78, level: 0.8, play: (b) => {
          const p = part(b.n);
          for (const x of CALL[p.bar % 16]) if (x.d >= 1 && x.at % 1 === 0) b.put(x.at, 'bell', (now.up > 0 ? 148 - x.m : x.m + 12) + moved(b), x.at ? 0.3 : 0.42, 0.8, 0.35);
        },
      },
      {
        id: 'wall', from: 0.7, full: 0.9, level: 0.9, play: (b) => {
          const { chord } = part(b.n), row = chordNotes(chord, 57, 72).filter((m) => m % 12 !== 5 && m % 12 !== 11);
          if (now.lean) return;
          for (let i = 0; i < 12; i++) b.put(i * T, 'bows', row[i % row.length] + moved(b), ACCENT[i] ? 0.5 : 0.3, 0.2, 0.3);
        },
      },
      {
        // the last breath
        id: 'edge', from: 0.88, level: 0.7, play: (b) => {
          for (let s = 0; s < 12; s++) if (now.lean ? s % 4 === 2 : s % 4) b.put(s * T, 'knock', 38 + (s % 4), 0.4 + 0.2 * (s / 12), 0.3, s % 2 ? 0.4 : -0.4);
          if (b.n % 2 === 1) b.put(3, 'chain', 36 + (b.n >> 1) % 3, 0.6, 1, 0.3);
        },
      },
    ],
    cues: {
      /** someone has seen you: on the next beat, before the hand has its bar */
      start: (b) => {
        b.put(0, 'knock', 36, 1, 1);
        b.put(0, 'chain', 36, 0.7, 1, -0.3);
        b.put(0, 'lone', 38 + moved(b), 0.7, 2.4, -0.1);
        b.put(T, 'knock', 39, 0.5, 1, 0.3);
        b.put(2 * T, 'knock', 40, 0.62, 1, -0.3);
      },
    },
    ends: {
      // the two halves of the tune together at last, and home, in major
      won: { bars: 2.5, play: (b) => {
        const u = moved(b);
        b.put(0, 'pluck', 41 + u, 0.6, 3);
        sing(b, CALL, 6, 'lone', 0.85, { oct: -1, pan: -0.2 });
        sing(b, CALL, 6, 'wine', 0.8, { flip: true, oct: -1, pan: 0.3 });
        sing(b, CALL, 6, 'bell', 0.5, { flip: true, pan: 0.3, legato: 0.6 });
        for (const [m, i, v] of [[38, 'lone', 0.6], [50, 'lone', 0.6], [57, 'lone', 0.45], [66, 'wine', 0.6], [69, 'wine', 0.6], [74, 'wine', 0.6]] as const) b.put(4, i, m + u, v, 5.4, (m - 58) * 0.015);
        [62, 66, 69, 74, 78, 81, 86].forEach((m, i) => b.put(4 + i * 0.16, 'bell', m + u, 0.5, 3, i * 0.1 - 0.3));
        b.put(4, 'windbell', 37, 0.5, 4, 0.3);
        b.put(4, 'knock', 36, 0.6, 2);
      } },
    },
  };
}

const CALM = ['wine', 'bell', 'lone', 'pluck', 'windbell'] as const;
const FIGHT = ['knock', 'iron', 'chain', 'bows'] as const;

export const CITY: Theme = {
  road, gain: 1.9,
  calm: CALM, fight: FIGHT, foe: BOSS, space: 'street',
  boss: cityBoss, voice: cityVoice, fx: CITY_FX,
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
