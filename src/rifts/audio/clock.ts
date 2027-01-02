// The Stopped Clocktower: a clock goes on whatever you do, and a tune plays over
// it only while you walk. To the right it plays as written; to the left the same
// bars are read from their end, from the very note you turned on (LayerPlayer.go);
// stand still, and there is nothing but the ticking.
//
// The tune is a key being wound: four quick steps up an octave, and one back. It
// is a bell's (and a bell rings backwards when time does); thumb pianos are the
// wheels, and a cello comes in under the second half.
//
// Everything here has to make sense from both ends: one chord to the bar, and
// under the tune nothing but long notes and wheels.

import type { Bar, LayeredScore } from '../../engine/audio/Layers';
import { CLOCK_FOE, clockBoss, clockBossFaders, clockVoice } from './clockBoss';
import { CLOCK_FX, clockPlace } from './clockPlace';
import { HOME, chordNotes, part, rootOver, sing, tune, voicings } from './harmony';
import type { Now, Theme } from './theme';

// sixteen bars: wound up twice, wound further, run down; then let go and wound again
export const WINDING = tune("2 5_ 6_ 2' 6 | 1'- 6- | 1 5_ 6_ 1' 5 | 6- 5- | 2 5_ 6_ 2' 3' | 3'- 1'- | 6 5_ 3_ 5 6 | 2---"
  + " | 2' 6_ 5_ 2 3 | 5- 6- | 1' 5_ 3_ 1 2 | 2- 5- | 2 5_ 6_ 2' 3' | 3'- 1'- | 6 5_ 3_ 5 6 | 2---");
// the cello under it
export const WEIGHTS = tune("0--- | 0--- | 0--- | 0--- | 6,--- | 3,- 5,- | 6,- 1- | 2---"
  + " | 6,--- | 1--- | 5,--- | 5,--- | 6,--- | 3,- 5,- | 6,- 1- | 2---");
export const STRIKES = tune("0--- | 0- 6_ 1'_ 3' | 0--- | 0- 0 2' | 0--- | 0--- | 0--- | 0- 2'_ 1'_ 6"
  + " | 0--- | 0--- | 0--- | 0 5_ 6_ 1'_ 2'_ 5' | 0--- | 0--- | 0--- | 0 2' 5 2'");

const BED = voicings(3, 60);
const moved = (b: Bar): number => b.tonic - HOME;
/** a bell, or the same bell backwards */
const bells = (b: Bar): 'bell' | 'backbell' => (b.dir < 0 ? 'backbell' : 'bell');
// the wheels: on the beat, just after it, and a limp (beat, which note of the chord, blow)
const GEARS: [number, number, number][] = [[0.5, 1, 0.5], [1.5, 2, 0.36], [2, 1, 0.48], [3, 0, 0.36], [3.5, 2, 0.38]];
// eighths of a beat pair: sixteenths of the bar, pitch, blow
const SKINS: [number, number, number][][] = [
  [[0, 36, 0.78], [3, 41, 0.34], [6, 38, 0.52], [8, 36, 0.56], [11, 43, 0.32], [12, 38, 0.5], [14, 41, 0.4]],
  [[0, 36, 0.78], [3, 43, 0.3], [6, 38, 0.52], [8, 36, 0.56], [10, 41, 0.36], [12, 38, 0.5], [13, 41, 0.38], [14, 43, 0.48], [15, 36, 0.56]],
];

/** the escapement: every beat a tick, between them a tock */
export const ticking = (now: Now, level: number, o: { phases?: readonly number[]; fader?: number } = {}): LayeredScore['layers'][number] => ({
  id: 'tick', from: 0, level, still: true, ...o, play: (b) => {
    for (let i = 0; i < b.meter; i++) {
      b.put(i, 'tick', i % 2 ? 86 : 88, i ? 0.46 : 0.56, 0.2, -0.2);
      if (!now.lean || b.dir === 0) b.put(i + 0.5, 'tick', 81, 0.26, 0.2, 0.25);
    }
  },
});

function road(now: Now): LayeredScore {
  return {
    id: 'clock', bpm: 120, meter: 4, phrase: 4, needs: [...CALM, ...FIGHT],
    layers: [
      ticking(now, 1.1, { fader: 1 }),
      { id: 'bed', from: 0, until: 0.62, level: 0.9, fader: 1, play: (b) => {
        const { chord } = part(b.n);
        BED[chord].forEach((m, i) => { if (i < 2 || !now.lean) b.put(0, 'pad', m + moved(b), 0.26 - i * 0.03, 3.7, [-0.35, 0.35, 0][i]); });
        b.put(0, 'bass', rootOver(chord, 36) + moved(b), 0.19, 3.7, 0);
      } },
      { id: 'hand', from: 0, level: 1, fader: 1, play: (b) => {
        const p = part(b.n);
        const late = p.bar > 3;
        if (p.sing === 1) {
          // (a clock's bell one way, the same bell breathed in the other)
          sing(b, WINDING, p.bar, b.dir < 0 ? 'backbell' : 'celesta', b.dir < 0 ? 0.5 : 0.72, { oct: 1, pan: 0.12 });
          if (late && !now.lean) sing(b, WINDING, p.bar, 'kalimba', 0.5, { pan: 0.05 });
          sing(b, WEIGHTS, p.bar, 'cello', 0.7, { pan: -0.15 });
        }
        if (p.sing === 2) { sing(b, WINDING, p.bar, 'cello', 0.84, { oct: -1, pan: -0.1 }); if (!now.lean) sing(b, WINDING, p.bar, 'celesta', 0.26, { oct: 1, pan: 0.3 }); }
      } },
      { id: 'strikes', from: 0, until: 0.75, level: 1.4, fader: 1, play: (b) => {
        const p = part(b.n);
        if (p.sing) sing(b, STRIKES, p.bar, bells(b), 0.32, { oct: 1, pan: 0.4 });
        else if (p.bar % 4 === 0) b.put(0, bells(b), 74 + moved(b), 0.3, 3, 0.4);
      } },
      { id: 'gears', from: 0, until: 0.5, level: 1.2, fader: 0.7, play: (b) => {
        const p = part(b.n), row = chordNotes(p.chord, 67, 79).filter((m) => m % 12 !== 5);
        b.put(0, 'pizz', rootOver(p.chord, 38) + moved(b), 0.5, 0.5, -0.1);
        for (const [at, k, v] of GEARS) {
          if (at === 3.5 && (now.lean || b.r() < 0.2)) continue;
          b.put(at, 'kalimba', row[Math.min(k, row.length - 1)] + moved(b), v, 0.5, at % 1 ? 0.35 : -0.35);
        }
      } },
      { id: 'camp', from: 0, level: 1.5, fader: 0, play: (b) => {
        if (!now.camp) return;
        const k = part(b.n).chord;
        if (k % 4 < 2) sing(b, WINDING, k, 'celesta', 0.3, { oct: 1, pan: 0.1 });
      } },
      { id: 'dread', from: 0, fader: 0, still: true, play: (b) => {
        if (now.omen < 0.05) return;
        const u = moved(b);
        if (b.n % 2 === 0) { b.put(0, 'basses', 38 + u, 0.34, 7.6, 0); b.put(0, 'celli', 50 + u, 0.2, 7.6, -0.2); if (now.omen > 0.85) b.put(4, 'trem', 63 + u, 0.13, 3.8, 0.3); }
        b.put(0, 'bdrum', 36, 0.32, 1);
        b.put(0, 'tick', 76, 0.8, 0.2, 0);
        if (now.omen > 0.5) b.put(2, 'anvil', 60, 0.16, 1, 0.3);
      } },

      // --- wind-up soldiers -------------------------------------------------------
      { id: 'skins', from: 0.2, full: 0.55, level: 0.66, still: true, play: (b) => {
        // (time stands, and so do they: one blow to the bar, to keep your place)
        if (b.dir === 0) { b.put(0, 'tom', 36, 0.42, 1); return; }
        for (const [s, m, v] of SKINS[b.n & 1]) b.put(s / 4, 'tom', m, v, 0.4, (m - 39) * 0.09);
        if (!now.lean) for (const s of [2, 6, 10, 14]) b.put(s / 4, 'frame', 45, s % 8 === 6 ? 0.32 : 0.2, 0.3, 0.4);
      } },
      { id: 'low', from: 0.42, full: 0.65, level: 0.6, play: (b) => {
        const { chord } = part(b.n), r = rootOver(chord, 38) + moved(b);
        [0, 0, 7, 0, 12, 0, 7, 12].forEach((o, i) => { if (!now.lean || i % 2 === 0) b.put(i * 0.5, 'celli', r + o, i % 4 === 0 ? 0.54 : 0.36, 0.42, -0.25); });
        b.put(0, 'basses', r > 43 ? r - 12 : r, 0.42, 3.6, 0.15);
      } },
      { id: 'run', from: 0.5, full: 0.78, level: 0.76, play: (b) => {
        const row = chordNotes(part(b.n).chord, 52, 74);
        [0, 2, 1, 3, 2, 4, 3, 1].forEach((k, i) => b.put(i * 0.5, 'spic', row[Math.min(k, row.length - 1)] + moved(b), i % 3 === 0 ? 0.6 : 0.36, 0.3, i % 2 ? 0.35 : -0.35));
      } },
      { id: 'wall', from: 0.7, full: 0.9, level: 0.7, play: (b) => {
        const { chord } = part(b.n), u = moved(b);
        chordNotes(chord, 64, 76).slice(0, now.lean ? 1 : 2).forEach((m, i) => b.put(0, 'trem', m + u, 0.28, 3.8, i ? 0.3 : -0.3));
        sing(b, WINDING, chord + 8, 'horn', 0.5, { oct: -1, pan: 0.2 });
        b.put(0, 'timp', rootOver(chord, 43) + u, 0.6, 1);
        b.put(2, 'anvil', 60, 0.3, 1, 0.35);
      } },
      { id: 'edge', from: 0.88, level: 0.6, play: (b) => {
        for (let s = 0; s < 16; s++) if (now.lean ? s % 4 === 2 : s % 4) b.put(s / 4, 'tom', s % 2 ? 43 : 41, 0.26 + 0.1 * (s / 16), 0.3, s % 2 ? 0.4 : -0.4);
      } },
    ],
    cues: { start: (b) => {
      b.put(0, 'tom', 36, 0.8, 1);
      b.put(0, 'anvil', 60, 0.34, 1, 0.2);
      b.put(0, 'basses', 38 + moved(b), 0.44, 2.4, 0.1);
      b.put(0.5, 'tom', 41, 0.46, 1, -0.3);
    } },
  };
}

const CALM = ['tick', 'pad', 'bass', 'cello', 'celesta', 'kalimba', 'bell', 'pizz'] as const;
const FIGHT = ['tom', 'frame', 'bdrum', 'celli', 'basses', 'spic', 'trem', 'horn', 'timp', 'anvil'] as const;

export const CLOCK: Theme = {
  road, gain: 1.9, space: 'tower', timed: true,
  calm: CALM, fight: FIGHT, foe: CLOCK_FOE,
  boss: clockBoss, voice: clockVoice, fx: CLOCK_FX,
  faders(now, set) {
    if (now.act) { clockBossFaders(now, set); return; }
    const o = now.omen, on = now.camp ? 0 : Math.max(0, 1 - o * 2);
    set('hand', on, 1.2);
    set('strikes', on, 1.6);
    set('gears', (now.camp ? 0 : 0.5 + 0.5 * now.energy) * Math.max(0, 1 - o * 1.7), 1.8);
    set('bed', (now.camp ? 0.7 : 1) * Math.max(0, 1 - Math.max(0, o - 0.2) * 1.4), 1.8);
    // (the last thing to stop, at the very door)
    set('tick', now.camp ? 0.4 : o > 0.9 ? 0 : 0.8 + 0.2 * o, 1);
    set('camp', now.camp ? 1 : 0, 1.6);
    set('dread', Math.min(1, o * 1.6), 1.2);
  },
  place: clockPlace,
};
