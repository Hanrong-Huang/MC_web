// The ink dragon, at 132, as a fight is played on a Chinese stage: guzheng, side
// flute and erhu, and the clapper drum, two gongs and small cymbals of the Beijing
// opera. It strikes, stops dead, and strikes again. One round is fourteen bars:
// an exchange, nothing, the blade; a long one with the flute over it; nothing but
// a falling bow and the clapper gathering; everybody; and the entrance again.
//   0  the round
//   1  the same from deeper down, and the erhu says more of it with every stretch
//      of the dragon that takes colour; when it drinks the colour up it is gone
//   2  all of them
//   3  the last stretch: no more standing still
//   4  after the last blow (the dot in its eye): one beat of nothing, then the
//      whole tune, from the bottom to the top, for as long as it carries you
// (The big drum is a stand-in: no Chinese one under a clear licence yet.)

import type { Bar, LayeredScore } from '../../engine/audio/Layers';
import { hum } from './far';
import { HOME, fiveNotes, sing } from './harmony';
import { BRUSH, brush, ease, lowFive } from './ink';
import type { Now, Theme } from './theme';

const moved = (b: Bar): number => b.tonic - HOME;
const at16 = (n: number): number => ((n % 16) + 16) % 16;

/** a line: [beat of the round, beats, pitch] */
type Line = readonly (readonly [number, number, number])[];
const line = (from: number, t: string): Line => { let at = from; return t.trim().split(/\s+/).map((x) => { const [m, d] = x.split(':').map(Number), n = [at, d, m] as const; at += d; return n; }); };
/** beats in a round */
const ROUND = 56;
const BLADE = 9.5, SECOND = 11, STAND = 27, THIRD = 32, LAST = 48, ENTER = 50;
const FLUTE = line(SECOND, '74:1 74:.5 76:.5 79:2 76:.5 74:.5 76:3 74:1 72:.5 69:.5 72:2 69:.5 72:.5 74:2.8');
const HIGH = line(THIRD, '74:1 74:.5 76:.5 79:2 76:.5 74:.5 72:3 72:1 72:.5 74:.5 69:2 79:.5 76:.5 74:2.6');
const BOW = line(THIRD, '74:1 74:.5 76:.5 79:2 76:.5 74:.5 72:3 72:1 72:.5 74:.5 69:2 67:.5 64:.5 62:2.6');
/** three strings at a time, in sixteenths */
const HAND = [0, 1, 2, 0, 1, 2, 0, 1, 2, 0, 2, 1, 0, 2, 1, 2];
const ONE = [[50, 57, 62], [48, 55, 60]], TWO = [[50, 57, 62], [55, 62, 67], [57, 60, 64], [50, 57, 62]], ALL = [[50, 57, 62], [55, 62, 67], [57, 64, 69], [62, 67, 74]];
type Skin = 'bangu' | 'daluo' | 'xiaoluo' | 'naobo';

export function inkBoss(now: Now): LayeredScore {
  /** Which beat of the round this bar starts on, and a put() for the round's beats: only what falls into this bar. */
  const round = (b: Bar, len = ROUND): { k: number; on(at: number, play: (t: number) => void): void } => {
    const k = ((b.n * 4) % len + len) % len;
    return { k, on: (at, play) => { const t = at - k; if (t > -0.001 && t < 3.999) play(Math.max(0, t)); } };
  };
  let before = 0;
  /** one stroke: out of some, never the same twice running */
  const stroke = (b: Bar, t: number, i: Skin, takes: readonly number[], v: number, d: number, p: number): void => {
    const l = takes.length > 1 ? takes.filter((x) => x * 10 + i.length !== before) : takes, n = l[Math.floor(b.r() * l.length)];
    before = n * 10 + i.length;
    b.put(t, i, 36 + n, v, d, p + 0.1 * (b.r() - 0.5));
  };
  /** the walk of the fight, as a player beats it: loud where a phrase begins, under the tune after that, and some strokes left out */
  const walk = (b: Bar, s: number, t: number, v: number): void => {
    const i = s % 16, start = s % 32 === 0, heavy = [0, 3, 6, 8, 11, 14].includes(i), r = b.r;
    const u = v * (0.8 + 0.3 * Math.sin(Math.PI * Math.min(1, (s % 32) / 28))) * (0.84 + 0.32 * r());
    if (start || r() > (heavy ? 0.1 : now.lean ? 0.7 : 0.42)) stroke(b, t, 'bangu', start ? [5, 4] : heavy ? [3, 4, 2] : [1, 2], u * (start ? 0.95 : heavy ? 0.46 : 0.2), 0.3, -0.12);
    if (start) { stroke(b, t, 'daluo', [5, 4], v, 2.2, 0); stroke(b, t, 'naobo', [4], v * 0.62, 1.2, 0.2); }
    else if (i === 0) { stroke(b, t, 'daluo', [3, 2], u * 0.46, 1.5, 0); if (r() < 0.6) stroke(b, t, 'naobo', [3], u * 0.3, 0.45, 0.2); }
    if (i === 8 && r() < 0.7) stroke(b, t, 'daluo', [2, 1, 3], u * 0.3, 1.1, 0);
    if ((i === 4 || i === 12) && r() < (i === 4 ? 0.85 : 0.65)) stroke(b, t, 'naobo', [3, 4], u * (i === 4 ? 0.36 : 0.26), 0.4, 0.2);
    if ((i === 6 || i === 14) && r() < 0.72) stroke(b, t, 'xiaoluo', [3, 4, 5], u * 0.34, 0.66, 0.28);
    if (i === 11 && r() < 0.35) stroke(b, t, 'xiaoluo', [3, 4], u * 0.2, 0.45, 0.28);
  };
  const chord = (b: Bar, t: number, v: number, ms: readonly number[] = [38, 50, 57, 62, 69, 74]): void => ms.forEach((m, i) => { if (!now.lean || i !== 3) b.put(t + 0.024 * i, 'zheng', m + moved(b), v * (i < 2 ? 1 : 0.8), 3, -0.2 + 0.08 * i); });
  const say = (b: Bar, l: Line, i: 'qudi' | 'erhu', v: number, o: { oct?: number; pan: number; len?: number }): void => {
    const R = round(b, o.len);
    for (const [at, d, m] of l) R.on(at, (t) => b.put(t, i, m + moved(b) + 12 * (o.oct ?? 0), v, d * 0.96, o.pan, d >= 1.5 ? -1 : undefined));
  };
  /** sixteenths of a round that lie in [from, to) and in this bar */
  const steps = (b: Bar, from: number, to: number, len: number | undefined, play: (s: number, t: number) => void): void => {
    const { k } = round(b, len);
    for (let j = 0; j < 16; j++) { const at = k + j / 4; if (at >= from && at < to) play(Math.round((at - from) * 4), j / 4); }
  };
  const strum = (b: Bar, from: number, to: number, rows: readonly (readonly number[])[], v: number, more: number, up = 0, len?: number): void => steps(b, from, to, len, (s, t) => {
    const i = s % 16, on = i % 3 === 0 && i < 13 || i === 14;
    if (now.lean && !on && i % 2) return;
    b.put(t, 'zheng', rows[(s >> 4) % rows.length][HAND[i]] + up + moved(b), (v + more * s / (4 * (to - from))) * (on ? 1 : 0.52), 0.25, s % 2 ? -0.15 : 0.15);
  });
  return {
    id: 'ink-boss', bpm: 132, meter: 4, phrase: 4, needs: INK_FOE,
    layers: [
      { id: 'gongs', from: 0, phases: [0, 1, 2], level: 0.85, play: (b) => {
        const R = round(b), v = [0.82, 0.88, 0.96][b.phase] ?? 1, one = (at: number, i: Skin, n: number, u: number, d: number, p = 0): void => R.on(at, (t) => b.put(t, i, 36 + n, u, d, p));
        steps(b, 0, 7.5, undefined, (s, t) => walk(b, s, t, 0.88 * v));
        one(BLADE, 'daluo', 5, 0.95, 3.4); one(BLADE + 0.25, 'bangu', 5, 0.8, 0.3, -0.1);
        steps(b, SECOND, STAND, undefined, (s, t) => walk(b, s, t, v));
        one(STAND, 'daluo', 5, 0.85, 1.8);
        // the clapper, gathering from nothing; then half a second of air
        const n = now.lean ? 11 : 16;
        for (let i = 0; i < n; i++) { const u = i / (n - 1); one(STAND + 1.6 + 2.2 * (1 - (1 - u) ** 1.5), 'bangu', u < 0.3 ? 1 : u < 0.55 ? 2 : u < 0.8 ? 3 : 4, 0.12 + 0.6 * u ** 1.3, 0.3, -0.12); }
        steps(b, THIRD, LAST, undefined, (s, t) => walk(b, s, t, 1.15 * v));
        // the last one; and the entrance, as a warrior comes on: clapper, gong, cymbals, gong, and stands still
        one(LAST, 'daluo', 4, 0.75, 0.9); one(LAST, 'bangu', 5, 0.8, 0.3); one(LAST + 0.5, 'naobo', 4, 0.5, 0.5, 0.2); one(LAST + 0.5, 'xiaoluo', 5, 0.42, 0.7, 0.28);
        one(LAST + 1, 'daluo', 5, 0.95, 2); one(LAST + 1, 'bangu', 5, 0.9, 0.3);
        one(ENTER + 1, 'daluo', 4, 0.7, 1.2); one(ENTER + 2, 'naobo', 4, 0.5, 0.5, 0.2); one(ENTER + 2, 'xiaoluo', 4, 0.4, 0.7, 0.28); one(ENTER + 3, 'daluo', 3, 0.6, 1); one(ENTER + 3.5, 'naobo', 4, 0.5, 0.5, 0.2); one(ENTER + 4, 'daluo', 5, 0.95, 1.9);
        for (const [at, k, u] of [[0, 3, 0.5], [0.5, 4, 0.7], [1, 4, 0.6], [3, 4, 0.6], [4, 5, 0.75], [4.25, 2, 0.4]]) one(ENTER + at, 'bangu', k, u, 0.3, -0.12);
      } },
      { id: 'strings', from: 0, phases: [0, 1, 2], level: 1.7, play: (b) => {
        const R = round(b), up = b.phase === 2 ? 12 : 0, v = b.phase * 0.03;
        strum(b, 0, 7.5, ONE, 0.52 + v, 0.14);
        R.on(BLADE, (t) => chord(b, t, 0.85));
        strum(b, SECOND, STAND, TWO, 0.5 + v, 0.1);
        R.on(STAND, (t) => chord(b, t, 0.7, [38, 50, 57]));
        R.on(THIRD, (t) => chord(b, t, 0.8));
        strum(b, THIRD, LAST, ALL, 0.56 + v, 0.12, up);
        R.on(LAST, (t) => chord(b, t, 0.6)); R.on(LAST + 1, (t) => chord(b, t, 0.8)); R.on(ENTER + 4, (t) => chord(b, t, 0.78));
      } },
      { id: 'flute', from: 0, phases: [0, 1, 2], level: 2.2, play: (b) => { say(b, FLUTE, 'qudi', 0.8, { pan: 0.2 }); say(b, HIGH, 'qudi', 0.86, { pan: 0.2 }); } },
      // standing still: one stroke of the bow, falling
      { id: 'fall', from: 0, phases: [0, 1, 2], level: 2, play: (b) => { const R = round(b); R.on(STAND + 1, (t) => b.put(t, 'erhu', 81 + moved(b), 0.72, 1.8, 0.15, -2)); R.on(STAND + 2.85, (t) => b.put(t, 'erhu', 79 + moved(b), 0.5, 0.75, 0.15)); } },
      { id: 'bow', from: 0, phases: [0, 1, 2], level: 1.8, play: (b) => say(b, BOW, 'erhu', 0.72, { pan: -0.25 }) },
      // ... and it joins the flute in the long exchange once the dragon has some colour
      { id: 'more', from: 0, phases: [0, 1, 2], level: 1.7, fader: 0, play: (b) => { if (now.colour > 0.02 || !now.lean) say(b, FLUTE, 'erhu', 0.6, { oct: -1, pan: -0.25 }); } },
      { id: 'deep', from: 0, phases: [1, 2], level: 1.5, play: (b) => {
        const low = (s: number, t: number): void => {
          if (s % 8 === 0 || s % 16 === 6) b.put(t, 'zheng', (s % 32 < 16 ? 38 : 43) + moved(b), s % 16 ? 0.5 : 0.7, 1.4, -0.1);
          if (s % 16 === 0 || s % 32 === 22) b.put(t, 'bdrum', 36, s % 16 ? 0.4 : 0.62, 1);
        };
        steps(b, 0, 7.5, undefined, low); steps(b, SECOND, STAND, undefined, low); steps(b, THIRD, LAST, undefined, low);
      } },

      // the last stretch: the third exchange over and over, and nobody stands still
      { id: 'rush', from: 0, phases: [3], level: 0.85, play: (b) => steps(b, 0, 16, 16, (s, t) => walk(b, s, t, 1.18)) },
      { id: 'all', from: 0, phases: [3], level: 1.8, play: (b) => {
        strum(b, 0, 16, ALL, 0.62, 0.1, b.n % 8 > 3 ? 12 : 0, 16);
        for (let t = 0; t < 4; t++) b.put(t, 'bdrum', 36, t ? 0.26 : 0.42, 1);
        b.put(0, 'zheng', 38 + moved(b), 0.7, 1.6, -0.1); b.put(2, 'zheng', 45 + moved(b), 0.55, 1.4, -0.1);
        const again = (l: Line): Line => l.map(([at, d, m]) => [at - THIRD, d, m] as const);
        say(b, again(HIGH), 'qudi', 1.1, { pan: 0.2, len: 16 });
        say(b, again(BOW), 'erhu', 0.8, { pan: -0.25, len: 16 });
      } },

      { id: 'ride', from: 0, phases: [4], level: 1.5, play: (b) => {
        const k = at16(b.n), high = b.n >= 4, u = moved(b), r = lowFive(b.n, 38) + u;
        b.put(0, 'zheng', r, 0.62, 3.6, -0.15); b.put(2, 'zheng', r + 12, 0.4, 2, -0.1);
        b.put(0, 'bdrum', 36, 0.6, 1); b.put(2, 'bdrum', 36, 0.36, 1);
        b.put(0, 'bangu', 39, 0.34, 0.3, -0.12); b.put(1.5, 'bangu', 38, 0.26, 0.3, -0.12); b.put(3, 'bangu', 38, 0.22, 0.3, -0.12);
        if (b.n % 8 === 4) { b.put(0, 'daluo', 41, 0.6, 7); b.put(0, 'naobo', 40, 0.34, 2, 0.2); }
        if (!high) {
          sing(b, BRUSH, k, 'dongxiao', 0.8, { pan: 0.15 });
          if (b.n > 1) { sing(b, BRUSH, k, 'erhu', 0.5, { pan: -0.2 }); half(b, 50, 69, 0.42); }
          if (b.n === 3) brush(b, 2.6, 52, now.lean ? 9 : 15, 0.6, now.lean ? 0.15 : 0.09);
          return;
        }
        sing(b, BRUSH, k, 'erhu', 0.95, { pan: -0.2 });
        sing(b, BRUSH, k, 'qudi', 0.66, { oct: 1, pan: 0.25 });
        if (!now.lean) sing(b, BRUSH, k, 'dongxiao', 0.46, { pan: 0.05 });
        if (!now.lean || b.n % 2) half(b, 62, 84, 0.5);
      } },
    ],
    ends: { won: { bars: 3, play: (b) => {
      const u = moved(b);
      for (const [k, at] of [[0, 0], [14, 4]] as const) {
        const bar: Bar = { ...b, put: (t, ...x) => b.put(t + at, ...x) };
        sing(bar, BRUSH, k, 'zheng', 0.8, { pan: -0.1, legato: 1.4 });
        sing(bar, BRUSH, k, 'erhu', 0.9, { pan: -0.3 });
        sing(bar, BRUSH, k, 'qudi', 0.6, { oct: 1, pan: 0.3 });
        bar.put(0, 'zheng', lowFive(k, 38) + u, 0.6, 3.8, 0);
        bar.put(0, 'bdrum', 36, 0.6, 1);
        bar.put(0, 'daluo', at ? 39 : 40, 0.5, 3.4);
      }
      // home, and for once in major
      for (const [m, i, v] of [[62, 'dongxiao', 0.5], [66, 'dongxiao', 0.4], [69, 'erhu', 0.5], [74, 'erhu', 0.75], [86, 'qudi', 0.5]] as const) b.put(8, i, m + u, v, 4, (m - 62) * 0.01);
      (now.lean ? [38, 62, 66, 69, 74, 81] : [38, 50, 57, 62, 66, 69, 74, 78, 81, 86]).forEach((m, i) => b.put(8 + i * 0.12, 'zheng', m + u, 0.55, 3.6, -0.3 + i * 0.07));
      b.put(8, 'daluo', 41, 0.5, 4);
    } } },
  };

  /** a pattern across the strings, in quavers */
  function half(b: Bar, low: number, high: number, v: number): void {
    const row = fiveNotes(b.n, low, high);
    [0, 2, 1, 3, 2, 1, 3, 2].forEach((k, i) => (now.lean && i % 3 ? undefined : b.put(i * 0.5, 'zheng', row[k % row.length] + moved(b), i % 3 === 0 ? v : v * 0.62, 0.35, i % 2 ? 0.35 : -0.35)));
  }
}

export const INK_FOE = ['bangu', 'daluo', 'xiaoluo', 'naobo', 'bdrum', 'zheng', 'qudi', 'erhu', 'dongxiao'] as const;

export const inkBossFaders: Theme['faders'] = (now, set) => set('more', ease(now.colour, 0.02, 0.2), 0.35);

/** breath, long and wet, and something like a string drawn very slowly */
export const inkVoice = hum(0.62, [[49, 0.36, 'sine'], [98, 0.22, 'triangle'], [196, 0.16, 'sawtooth'], [392, 0.12, 'triangle']], [640, 1.5, 0.34], 0.27, 0.42);
