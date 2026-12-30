// The keeper of the hours, on the face of his clock, at 138. The beat never stops
// for you here; what turns is the tune:
//   0  noon: a march, armour coming down on every beat
//   1  wound back: the tune from its end to its beginning, the drums twice as close
//   2  both at once; whoever is winning time has the louder one (`time`)
//   3  the last stretch
// and at the end the great bell that has not struck for years.

import type { Bar, LayeredScore } from '../../engine/audio/Layers';
import { beat, doubled, hanging } from './cityBoss';
import { STRIKES, WINDING, ticking } from './clock';
import { hum } from './far';
import { HOME, chordNotes, rootOver, sing } from './harmony';
import type { Now, Theme } from './theme';

const moved = (b: Bar): number => b.tonic - HOME;
const at16 = (n: number): number => ((n % 16) + 16) % 16;

export function clockBoss(now: Now): LayeredScore {
  /** which bar of the round this is: read from its end while he is wound back */
  const at = (b: Bar): number => (b.phase === 1 ? 15 - at16(b.n) : at16(b.n));
  return {
    id: 'clock-boss', bpm: 138, meter: 4, phrase: 4, needs: CLOCK_FOE,
    layers: [
      { id: 'armour', from: 0, phases: [0], level: 0.78, play: (b) => {
        for (let i = 0; i < 4; i++) {
          b.put(i, 'bdrum', 36, i % 2 ? 0.56 : 0.8, 1);
          b.put(i, 'tom', i % 2 ? 38 : 36, i % 2 ? 0.5 : 0.76, 1);
          b.put(i, 'anvil', 60, i % 2 ? 0.2 : 0.36, 1, i % 2 ? 0.35 : -0.35);
        }
        if (b.n % 4 === 3) beat(b, 'tom', [[3.25, 41, 0.4], [3.5, 43, 0.5], [3.75, 41, 0.6]]);
      } },
      { id: 'ranks', from: 0, phases: [0], level: 0.8, play: (b) => {
        const k = at(b), r = rootOver(k, 38) + moved(b), row = chordNotes(k, 50, 62);
        [0, 12, 0, 12].forEach((o, i) => b.put(i, 'celli', r + o, i % 2 ? 0.42 : 0.6, 0.6, -0.25));
        b.put(0, 'basses', r > 40 ? r - 12 : r, 0.55, 1.7, 0.1);
        b.put(2, 'basses', r > 40 ? r - 12 : r, 0.5, 1.7, 0.1);
        for (const s of now.lean ? [1, 3] : [1, 2.5, 3]) for (const m of row.slice(0, 2)) b.put(s, 'brass', m + moved(b), 0.42, 0.3, 0.2);
      } },
      { id: 'noon', from: 0, phases: [0], level: 0.85, play: (b) => {
        const k = at(b);
        sing(b, WINDING, k, 'horn', 0.78, { oct: now.lean ? 0 : -1, pan: 0.15 });
        if (!now.lean) sing(b, WINDING, k, 'strings', 0.9, { oct: 0, pan: -0.15 });
      } },

      { id: 'unwound', from: 0, phases: [1], level: 1, play: (b) => {
        const k = at(b);
        sing(b, WINDING, k, 'fiddle', 0.86, { back: true, pan: -0.15 });
        sing(b, WINDING, k, 'strings', 0.8, { back: true, oct: now.lean ? 0 : 1, pan: 0.2 });
        sing(b, STRIKES, k, 'backbell', 0.4, { back: true, oct: 1, pan: 0.4 });
      } },
      { id: 'rush', from: 0, phases: [1, 2], level: 0.8, play: (b) => {
        const row = chordNotes(at(b), 50, 72), down = b.phase === 1;
        for (let i = 0; i < 8; i++) {
          const k = [0, 2, 1, 3, 2, 4, 3, 1][down ? 7 - i : i];
          b.put(i * 0.5, 'spic', row[Math.min(k, row.length - 1)] + moved(b), i % 3 === 0 ? 0.66 : 0.4, 0.3, i % 2 ? 0.35 : -0.35);
        }
        const r = rootOver(at(b), 38) + moved(b);
        b.put(0, 'basses', r > 40 ? r - 12 : r, 0.54, 3.7, 0.1);
      } },
      { id: 'close', from: 0, phases: [1, 2], level: 0.74, play: (b) => {
        for (let s = 0; s < 16; s++) {
          const hit = s % 6 === 0 || s === 14;
          if (now.lean && !hit && s % 2) continue;
          b.put(s / 4, 'tom', hit ? 36 : s % 2 ? 43 : 41, hit ? 0.78 : 0.3, 0.3, hit ? 0 : s % 2 ? 0.4 : -0.4);
        }
        beat(b, 'bdrum', [[0, 36, 0.76], [1.5, 36, 0.4], [3, 36, 0.5]]);
        b.put(2, 'anvil', 60, 0.3, 1, 0.3);
      } },
      // his, and yours
      { id: 'fore', from: 0, phases: [2], level: 1.05, fader: 0.6, play: (b) => {
        sing(b, WINDING, at(b), 'horn', 0.78, { oct: -1, pan: 0.35 });
        if (!now.lean) sing(b, WINDING, at(b), 'brass', 0.46, { oct: -1, legato: 0.5, pan: 0.35 });
      } },
      { id: 'back', from: 0, phases: [2], level: 1.05, fader: 0.6, play: (b) => {
        sing(b, WINDING, at(b), 'fiddle', 0.9, { back: true, oct: 1, pan: -0.35 });
        sing(b, WINDING, at(b), 'backbell', 0.34, { back: true, oct: 1, pan: -0.35 });
      } },

      ticking(now, 1.2),
      doubled(now, 3, 16, 0.7),
      hanging(now, 3, 0.9),
      { id: 'cry', from: 0, phases: [3], level: 0.85, play: (b) => {
        const u = moved(b), up = Math.min(3, b.n >> 1);
        if (b.n % 2 === 0) { b.put(0, 'horn', [57, 60, 62, 64][up] + u, 0.8, 7.4, 0.2); b.put(0, 'chime', 74 + u, 0.4, 3, -0.2); }
        const row = [50, 57, 62, 64, 69, 64, 62, 57];
        for (let i = 0; i < 8; i++) b.put(i * 0.5, 'spic', row[(i + up) % 8] + u, 0.44 + 0.04 * i, 0.35, i % 2 ? 0.3 : -0.3);
      } },
    ],
    ends: { won: { bars: 3, play: (b) => {
      const u = moved(b);
      for (const t of [0, 4, 8]) { b.put(t, 'chime', 62 + u, 0.58, 4, -0.1); b.put(t, 'chime', 50 + u, 0.46, 4, 0.1); b.put(t, 'bdrum', 36, 0.6, 1); }
      b.put(0, 'gong', 40, 0.3, 6);
      for (const [k, at] of [[0, 0], [14, 4]] as const) {
        const bar: Bar = { ...b, put: (t, ...x) => b.put(t + at, ...x) };
        sing(bar, WINDING, k, 'cello', 0.9, { oct: -1, pan: -0.2 });
        sing(bar, WINDING, k, 'strings', 0.95, { oct: 1, pan: 0.2 });
        sing(bar, WINDING, k, 'horn', 0.5, { pan: 0 });
        bar.put(0, 'basses', rootOver(k, 36) + u, 0.5, 3.8, 0);
      }
      for (const [m, i, v] of [[38, 'basses', 0.55], [50, 'celli', 0.44], [57, 'celli', 0.36], [62, 'horn', 0.5], [62, 'strings', 0.8], [66, 'strings', 0.65], [69, 'strings', 0.6], [74, 'strings', 0.7]] as const) b.put(8, i, m + u, v, 4.2, (m - 62) * 0.01);
      [62, 66, 69, 74, 78, 81].forEach((m, i) => b.put(8 + i * 0.25, 'bell', m + 12 + u, 0.3, 3, 0.3));
      b.put(8, 'timp', 50 + u, 0.6, 2);
    } } },
  };
}

export const CLOCK_FOE = ['tick', 'anvil', 'tom', 'bdrum', 'celli', 'basses', 'brass', 'horn', 'strings', 'fiddle', 'spic', 'trem', 'chime', 'bell', 'gong', 'cello', 'timp'] as const;

export const clockBossFaders: Theme['faders'] = (now, set) => {
  const his = 0.5 + 0.5 * now.time;
  set('fore', 0.2 + 0.8 * his, 0.25);
  set('back', 1 - 0.8 * his, 0.25);
};

/** a great wheel turning behind the wall: every other beat a tooth catches */
export const clockVoice = hum(0.6, [[46, 0.4, 'sine'], [92, 0.26, 'triangle'], [185, 0.2, 'sawtooth'], [370, 0.17, 'square']], [760, 1.1, 1.15], 0.575, 0.42);
