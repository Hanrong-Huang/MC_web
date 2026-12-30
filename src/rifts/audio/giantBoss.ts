// The wind-up cat: the same waltz, wound tighter. Each wheel you knock out of it
// takes the spring down a turn and the tempo up:
//   0  132, the music box whole
//   1  144, it drops notes, and the strings put them back
//   2  156, strings and drums, and a tooth of the box now and then
//   3  the last stretch
// and at the end the box alone, running down, to its last note.

import type { Bar, LayeredScore } from '../../engine/audio/Layers';
import { beat, doubled, hanging } from './cityBoss';
import { hum } from './far';
import { WALTZ, pair } from './giant';
import { HOME, chordNotes, rootOver, sing } from './harmony';
import type { Now, Theme } from './theme';

const moved = (b: Bar): number => b.tonic - HOME;
const at16 = (n: number): number => ((n % 16) + 16) % 16;
/** the last notes of the waltz, and how long the box takes over each (s) */
const RUNDOWN: [number, number][] = [[76, 0.3], [74, 0.31], [69, 0.33], [72, 0.36], [64, 0.4], [67, 0.45], [69, 0.36], [67, 0.42], [64, 0.62], [60, 0.95], [62, 0]];

export function giantBoss(now: Now): LayeredScore {
  /** one, two-three: low strings and the short bows */
  const oompah = (b: Bar, v: number): void => {
    const r = rootOver(b.n, 38) + moved(b), two = pair(b.n, 57, 71);
    b.put(0, 'basses', r > 40 ? r - 12 : r, v, 2.6, 0.1);
    b.put(0, 'celli', r, v * 1.05, 0.8, -0.25);
    for (const at of [1, 2]) two.forEach((m, i) => { if (!(now.lean && i)) b.put(at, 'spic', m + moved(b), at === 1 ? v : v * 0.8, 0.3, i ? 0.3 : -0.3); });
  };
  return {
    id: 'giant-boss', bpm: [132, 144, 156], meter: 3, phrase: 4, needs: GIANT_FOE,
    layers: [
      { id: 'paws', from: 0, phases: [0], level: 0.9, play: (b) => {
        beat(b, 'bdrum', b.n % 2 ? [[0, 36, 0.6]] : [[0, 36, 0.84]]);
        beat(b, 'tom', b.n % 4 === 3 ? [[0, 36, 0.76], [1, 41, 0.4], [1.5, 38, 0.44], [2, 41, 0.5], [2.5, 36, 0.6]] : [[0, 36, 0.8], [1, 41, 0.36], [2, 38, 0.44]]);
      } },
      { id: 'waltz', from: 0, phases: [0, 1, 2], level: 0.92, play: (b) => oompah(b, 0.52 + 0.05 * b.phase) },
      { id: 'whole', from: 0, phases: [0], level: 0.95, play: (b) => {
        sing(b, WALTZ, at16(b.n), 'musicbox', 1.1, { oct: 1, pan: 0.1 });
        b.put(0, 'musicbox', rootOver(b.n, 62) + moved(b), 0.6, 1, -0.2);
        if (b.n % 4 === 3) for (let i = 0; i < 4; i++) b.put(1 + i * 0.5, 'musicbox', [74, 79, 81, 86][i] + moved(b), 0.4, 0.5, 0.3);
      } },
      { id: 'claws', from: 0, phases: [1, 2], level: 0.8, play: (b) => {
        const hard = b.phase === 2;
        beat(b, 'bdrum', hard ? [[0, 36, 0.8], [1.5, 36, 0.5]] : [[0, 36, 0.76], [2, 36, 0.36]]);
        for (let s = 0; s < 12; s++) {
          const hit = hard ? s % 3 === 0 : s % 4 === 0;
          if (!hit && (now.lean ? s % 4 !== 2 : !hard && s % 2)) continue;
          b.put(s / 4, 'tom', hit ? (s ? 38 : 36) : s % 2 ? 43 : 41, hit ? 0.76 : 0.3, 0.3, hit ? 0 : s % 2 ? 0.4 : -0.4);
        }
      } },
      // the box loses its teeth
      { id: 'gaps', from: 0, phases: [1], level: 1, play: (b) => sing(b, WALTZ, at16(b.n), 'musicbox', 1.1, { oct: 1, pan: 0.1, only: () => b.r() < 0.55 }) },
      { id: 'mend', from: 0, phases: [1], level: 0.95, play: (b) => {
        sing(b, WALTZ, at16(b.n), 'fiddle', 0.78, { oct: now.lean ? 0 : 1, pan: -0.2 });
        if (!now.lean) sing(b, WALTZ, at16(b.n), 'strings', 0.7, { pan: 0.2 });
      } },
      { id: 'few', from: 0, phases: [2], level: 1.05, play: (b) => sing(b, WALTZ, at16(b.n), 'musicbox', 1.1, { oct: 1, pan: 0.1, only: () => b.r() < 0.14 }) },
      { id: 'teeth', from: 0, phases: [2], level: 0.95, play: (b) => {
        sing(b, WALTZ, at16(b.n), 'fiddle', 0.9, { oct: now.lean ? 0 : 1, pan: -0.25 });
        sing(b, WALTZ, at16(b.n), 'horn', 0.66, { oct: -1, pan: 0.2 });
        chordNotes(b.n, 64, 76).slice(0, now.lean ? 1 : 2).forEach((m, i) => b.put(0, 'trem', m + moved(b), 0.3, 2.8, i ? 0.3 : -0.3));
      } },

      doubled(now, 3, 12, 0.62),
      hanging(now, 3, 0.9),
      { id: 'cry', from: 0, phases: [3], level: 0.85, play: (b) => {
        const u = moved(b), up = Math.min(3, b.n >> 1);
        if (b.n % 2 === 0) b.put(0, 'horn', [57, 60, 62, 64][up] + u, 0.8, 5.5, 0.2);
        // (one tooth of the box, stuck)
        for (const at of now.lean ? [0] : [0, 1, 2]) b.put(at, 'musicbox', 86 + u, 0.55, 1, 0.3);
        const row = [50, 57, 62, 64, 69, 74];
        for (let i = 0; i < 6; i++) if (!now.lean || i % 2 === 0) b.put(i * 0.5, 'spic', row[(i + up) % 6] + u, 0.44 + 0.05 * i, 0.35, i % 2 ? 0.3 : -0.3);
      } },
    ],
    ends: { won: { bars: 4.4, play: (b) => {
      const u = moved(b), s = 1 / b.sec;
      let t = 0;
      RUNDOWN.forEach(([m, d], i) => {
        b.put(t * s, 'musicbox', m + 12 + u, 1.25 - i * 0.03, 2, 0.1);
        if (i % 3 === 0 && i < 10) b.put(t * s, 'musicbox', m + u, 0.55, 2, -0.2);
        t += d;
      });
      t -= RUNDOWN[RUNDOWN.length - 1][1];
      b.put(0, 'strings', 57 + u, 0.55, 2.3 * s, -0.2);
      b.put(0, 'basses', 41 + u, 0.36, 2.3 * s, 0);
      b.put(2.4 * s, 'strings', 55 + u, 0.55, (t - 2.4) * s, -0.2);
      b.put(2.4 * s, 'basses', 43 + u, 0.36, (t - 2.4) * s, 0);
      // home, and the rain has stopped
      for (const [m, i, v] of [[38, 'basses', 0.4], [50, 'celli', 0.34], [57, 'strings', 0.6], [62, 'strings', 0.6], [66, 'strings', 0.5]] as const) b.put(t * s, i, m + u, v, 3 * s, (m - 57) * 0.02);
      b.put(t * s, 'harp', 50 + u, 0.4, 3 * s, 0);
      b.put(t * s, 'chime', 74 + u, 0.24, 3 * s, -0.2);
    } } },
  };
}

export const GIANT_FOE = ['musicbox', 'tom', 'bdrum', 'celli', 'basses', 'spic', 'trem', 'fiddle', 'strings', 'horn', 'chime', 'harp'] as const;

export const giantBossFaders: Theme['faders'] = () => { /* its stages do it all */ };

/** a purr as wide as the bed */
export const giantVoice = hum(0.62, [[50, 0.4, 'sine'], [100, 0.24, 'triangle'], [201, 0.18, 'sawtooth'], [402, 0.15, 'triangle']], [470, 1.4, 23], 0.62, 0.36);
