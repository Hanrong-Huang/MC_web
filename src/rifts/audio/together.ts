// The four tunes on top of each other, bar for bar, as the harmony was written
// for (harmony.ts): for the last fight. Each has a register, a side and a fader
// of its own (city, ink, clock, giant), so they can come in one at a time.

import type { Layer, LayeredScore } from '../../engine/audio/Layers';
import type { Inst } from '../../engine/audio/score';
import { CALL } from './city';
import { WINDING } from './clock';
import { WALTZ } from './giant';
import { HOME, inBars, rootOver, sing, voicings } from './harmony';
import type { Tune } from './harmony';
import { BRUSH } from './ink';

export const WALTZ_IN_FOUR = inBars(WALTZ, 3, 4);
const BED = voicings(3, 60);

const line = (id: string, t: Tune, i: Inst, v: number, oct: number, pan: number): Layer =>
  ({ id, from: 0, level: 1, fader: 1, play: (b) => sing(b, t, ((b.n % 16) + 16) % 16, i, v, { oct, pan }) });

export const fourTogether = (bpm = 126): LayeredScore => ({
  id: 'four', bpm, meter: 4, phrase: 8, needs: ['fiddle', 'guzheng', 'cello', 'musicbox', 'pad', 'basses', 'tom', 'bdrum'],
  layers: [
    line('city', CALL, 'fiddle', 0.8, 0, -0.3),
    line('ink', BRUSH, 'guzheng', 0.8, 0, 0.35),
    line('clock', WINDING, 'cello', 0.9, -1, 0),
    line('giant', WALTZ_IN_FOUR, 'musicbox', 0.8, 1, 0.15),
    { id: 'floor', from: 0, level: 1, play: (b) => {
      const k = ((b.n % 8) + 8) % 8, u = b.tonic - HOME;
      BED[k].forEach((m, i) => b.put(0, 'pad', m + u, 0.26, 3.7, [-0.35, 0.35, 0][i]));
      b.put(0, 'basses', rootOver(k, 33) + u, 0.4, 3.7, 0);
      b.put(0, 'bdrum', 36, 0.55, 1);
      for (const [at, v] of [[0, 0.6], [1.5, 0.3], [2, 0.44], [3, 0.34], [3.5, 0.4]]) b.put(at, 'tom', at % 2 ? 41 : 36, v, 0.4);
    } },
  ],
});
