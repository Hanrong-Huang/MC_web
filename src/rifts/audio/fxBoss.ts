// The bosses' effects. The heavier the blow, the longer and lower its warning,
// and each kind has one of its own, so that you know with your back turned what
// is coming. WARN_SECS: start the warning this long before the blow lands.

import { mtof } from '../../engine/audio/theory';
import { drum, shards } from './fx';
import type { FxTable } from './fx';

/** seconds from the start of a warning to the moment it speaks of */
export const WARN_SECS = { warnTiles: 0.95, warnSweep: 0.75, warnRoll: 1.2, warnBreath: 1.1, warnTear: 0.6, warnWind: 0.95, warnPurr: 1.2 } as const;

export const BOSS_FX: FxTable = {
  // a back full of roof tiles getting up, row after row
  warnTiles: { gain: 1.1, gap: 0.3, build: ({ k, e, turn }) => {
    const T = 0.95, n = 17, p = 0.95 + turn(3) * 0.05;
    for (let i = 0; i < n; i++) {
      const x = i / n, at = T * (1 - Math.pow(1 - x, 1.5)) * 0.9, f = (560 + 1150 * x) * p * (0.97 + Math.random() * 0.06);
      k.tn(e, { at, dur: 0.05, f, f1: f * 0.92, vol: 0.09 + 0.12 * x, attack: 0.001 });
      k.nz(e, { at, dur: 0.035, vol: 0.22 + 0.25 * x, type: 'bandpass', f: f * 1.9, q: 1.5 });
    }
    k.nz(e, { dur: T, vol: 0.85, color: 'pink', type: 'bandpass', f: 640 * p, f1: 2100 * p, q: 1.6, attack: T * 0.92 }); // the scrape under them
    k.tn(e, { dur: T, f: 74, f1: 104, vol: 0.34, attack: T * 0.8, type: 'triangle' });
    k.tn(e, { dur: T, f: 222, f1: 312, vol: 0.14, attack: T * 0.85, type: 'triangle' });
  } },
  // the tail drawn back: the air goes with it
  warnSweep: { gain: 1.15, gap: 0.3, build: ({ k, e }) => {
    const T = 0.75;
    for (const [at, f] of [[0, 620], [0.13, 520]]) { k.tn(e, { at, dur: 0.07, f, f1: f * 0.9, vol: 0.3, attack: 0.001, type: 'triangle' }); k.nz(e, { at, dur: 0.03, vol: 0.4, type: 'bandpass', f: f * 3, q: 1.2 }); }
    k.nz(e, { dur: T, vol: 1.3, color: 'pink', type: 'bandpass', f: 280, f1: 1150, q: 2.2, attack: T * 0.93 });
    k.tn(e, { dur: T, f: 118, f1: 236, vol: 0.32, attack: T * 0.88, type: 'triangle' });
    k.tn(e, { dur: T, f: 354, f1: 708, vol: 0.1, attack: T * 0.9, type: 'triangle' });
  } },
  // all of it going over: beams groan, everything on its back slides
  warnRoll: { gain: 1.05, gap: 0.4, build: ({ k, e }) => {
    const T = 1.2;
    k.creak(e, 0, T * 0.95, 27, 46, 0.42, 0.55);
    k.tn(e, { dur: T, f: 84, f1: 47, vol: 0.5, attack: 0.25, type: 'triangle' });
    k.tn(e, { dur: T, f: 252, f1: 141, vol: 0.24, attack: 0.25, type: 'triangle' });
    k.nz(e, { dur: T, vol: 1.1, color: 'pink', type: 'bandpass', f: 900, f1: 330, q: 1, attack: T * 0.7 });
    for (let i = 0; i < 9; i++) { const f = 1300 - i * 90; k.tn(e, { at: 0.2 + i * 0.1, dur: 0.05, f, f1: f * 0.9, vol: 0.1, attack: 0.001 }); }
  } },
  // the dragon drawing breath: up to the very edge, then nothing
  warnBreath: { gain: 1.1, gap: 0.4, build: ({ k, e }) => {
    const T = 1.1;
    k.nz(e, { dur: T, vol: 1.7, color: 'pink', type: 'bandpass', f: 260, f1: 1500, q: 1.8, attack: T * 0.95 });
    k.nz(e, { dur: T, vol: 0.4, type: 'bandpass', f: 900, f1: 3600, q: 2, attack: T * 0.96 });
    k.vox(e, { dur: T, vol: 0.5, pitch: [58, 66, 82], attack: T * 0.7, release: 0.06, rough: [23, 60], formants: [[[300, 520], 4, 1], [[760, 1250], 6, 0.6]] });
  } },
  // paper giving way
  warnTear: { gain: 1, gap: 0.3, build: ({ k, e }) => {
    const T = 0.6;
    k.nz(e, { dur: T, vol: 2.2, type: 'bandpass', f: 1300, f1: 3400, q: 0.9, curve: k.grains(46, 0.8, 0.7, 0.3) });
    k.nz(e, { dur: T, vol: 1.6, color: 'pink', type: 'bandpass', f: 420, f1: 980, q: 1.2, attack: T * 0.8 });
    k.tn(e, { dur: T, f: 150, f1: 300, vol: 0.2, attack: T * 0.8, type: 'triangle' });
  } },
  // a spring wound: three clacks, and it goes after the third
  warnWind: { gain: 1.2, gap: 0.4, build: ({ k, e }) => {
    for (let i = 0; i < 3; i++) {
      const at = i * 0.3, f = 430 * (1 + i * 0.16);
      k.knock(e, at, f, 0.9 + i * 0.15, 0.12);
      k.tn(e, { at, dur: 0.1, f: f * 4.1, vol: 0.12, attack: 0.001 });
      k.nz(e, { at, dur: 0.03, vol: 0.8, type: 'bandpass', f: 2600, q: 1 });
      k.creak(e, at + 0.06, 0.22, 60 + i * 26, 96 + i * 34, 0.14 + i * 0.05, 0.8);
    }
    k.tn(e, { dur: 0.95, f: 92, f1: 184, vol: 0.24, attack: 0.85, type: 'triangle' });
  } },
  // the purr sinks, and sinks, and is not there any more
  warnPurr: { gain: 1.15, gap: 0.4, build: ({ k, e }) => {
    const T = 0.92; // (then the silence is the warning)
    k.vox(e, { dur: T, vol: 0.95, pitch: [27, 22, 16], attack: 0.12, release: 0.05, formants: [[[330, 210], 3, 1], [[700, 460], 4, 0.8], [[1500, 900], 5, 0.25]], breath: 0.06 });
    k.tn(e, { dur: T, f: 104, f1: 52, vol: 0.24, attack: 0.2, type: 'triangle' });
    for (let i = 0, at = 0.04; at < T - 0.03; i++) { k.nz(e, { at, dur: 0.045, vol: 1.5 * Math.min(1, at * 6), color: 'pink', type: 'bandpass', f: 760 - at * 330, q: 1.3, attack: 0.008 }); at += 0.048 + 0.03 * at; } // (what a phone hears of it)
    k.tn(e, { at: T + 0.02, dur: 0.05, f: 1900, vol: 0.12, attack: 0.001 });
  } },

  // cast bronze, struck from outside with a beam. (RiftAudio.bell() plays it on the beat.)
  bell: { gain: 0.8, build: (x) => {
    const { k, e, key } = x, f = mtof(key);
    for (const [m, v, d] of [[0.5, 0.16, 5], [1, 0.34, 4.6], [1.004, 0.2, 4], [1.19, 0.16, 3], [1.5, 0.1, 2.6], [2, 0.26, 2.8], [2.52, 0.12, 1.8], [3.01, 0.12, 1.5], [4.18, 0.09, 1], [5.43, 0.06, 0.7]]) k.tn(e, { dur: d, f: f * m, vol: v, attack: 0.003 });
    k.nz(e, { dur: 0.16, vol: 1, color: 'pink', type: 'bandpass', f: 620, f1: 380, q: 0.8 });
    k.knock(e, 0, 210, 0.5, 0.14);
    k.strike('gong', 'metal', e.t, 0.3 * x.vol, x.out, { rate: 0.9, lp: 1400, hold: 2, rel: 1.4 });
  } },
  // one of the eight after it; `step` 1..7, tighter and higher
  count: { gain: 0.95, build: ({ k, e, key, step }) => {
    const f = mtof(key + 12 + [0, 0, 0, 2, 2, 5, 5, 7][step]), hard = step > 4 ? 1.35 : 1;
    k.knock(e, 0, 480 + step * 45, 0.8 * hard, 0.09);
    k.tn(e, { dur: 0.3, f: f * 2, vol: 0.15 * hard, attack: 0.002, type: 'triangle' });
    k.tn(e, { dur: 0.2, f: 110 + step * 4, f1: 62, vol: 0.4 * hard, attack: 0.003 });
    if (step > 4) k.knock(e, 0.12, 620 + step * 45, 0.5, 0.07);
  } },
  // low, long, and with a throat a phone can still hear
  roar: { gain: 1, gap: 0.8, build: (x) => {
    const { k, e } = x, d = 1.9;
    k.vox(e, { dur: d, vol: 1, pitch: [46, 68, 62, 52, 38], attack: 0.16, release: 0.9, rough: [31, 120], breath: 0.12, direct: 0.35,
      formants: [[[290, 430, 400, 300], 3, 1], [[640, 980, 860, 620], 4, 0.9], [[1500, 2100, 1700, 1300], 5, 0.35]] });
    k.vox(e, { at: 0.05, dur: d - 0.1, vol: 0.55, pitch: [93, 139, 122, 101, 74], attack: 0.2, release: 0.8, rough: [27, 160], formants: [[[380, 560, 420], 4, 1], [[1100, 1450, 1000], 6, 0.5]] });
    k.nz(e, { dur: d, vol: 1.1, color: 'pink', type: 'bandpass', f: 420, f1: 260, q: 0.8, attack: 0.25 });
    k.tn(e, { dur: d, f: 82, f1: 31, vol: 0.42, attack: 0.1 });
    k.strike('gong', 'metal', e.t, 0.3 * x.vol, x.out, { rate: 0.6, lp: 900, hold: 1.6, rel: 1.4 });
    k.duck(0.6 * x.vol, 0.9, 0.7);
  } },
  // all its weight. RiftAudio takes everything else away for the tenth of a second before
  impact: { gain: 0.95, gap: 0.12, build: (x) => {
    const { k, e } = x, v = x.turn(3), p = 0.93 + v * 0.05;
    k.nz(e, { dur: 0.05, vol: 0.9, type: 'bandpass', f: 2100 * p, q: 0.7 });
    k.nz(e, { dur: 0.42, vol: 4, color: 'pink', type: 'bandpass', f: 640 * p, f1: 300, q: 0.7, attack: 0.006 });
    k.tn(e, { dur: 0.32, f: 430 * p, f1: 240, vol: 0.95, attack: 0.003, type: 'triangle' });
    k.tn(e, { dur: 0.95, f: 98 * p, f1: 28, glide: 0.45, vol: 0.62, attack: 0.008 });
    k.nz(e, { at: 0.02, dur: 1, vol: 0.7, color: 'brown', type: 'lowpass', f: 210 });
    shards(x, 0.07, 10, 0.6, 0.22, 600, 2000);
    k.nz(e, { at: 0.12, dur: 0.9, vol: 0.32, color: 'pink', type: 'bandpass', f: 1200, f1: 500, q: 0.6, attack: 0.1 });
    drum(x, 'bd2', 0.003, 0.6, { rate: 0.7, lp: 1300, hold: 0.8, rel: 0.6 });
    drum(x, 'taiko3', 0, 0.5, { rate: 0.66 + v * 0.05, lp: 2800, hold: 0.5, rel: 0.5 });
    k.duck(0.62 * x.vol, 0.35, 0.6);
  } },
  // it goes down, and lets its breath out
  fall: { gain: 0.9, gap: 1, build: (x) => {
    const { k, e } = x;
    k.vox(e, { dur: 1.7, vol: 0.7, pitch: [66, 58, 44, 33], attack: 0.12, release: 1.1, rough: [17, 80], breath: 0.2, formants: [[[420, 300, 240], 3, 1], [[900, 620, 480], 4, 0.6]] });
    k.nz(e, { at: 0.2, dur: 1.8, vol: 0.7, color: 'pink', type: 'bandpass', f: 700, f1: 220, q: 0.8, attack: 0.3 });
    const T = 0.85;
    k.nz(e, { at: T, dur: 0.6, vol: 2.4, color: 'pink', type: 'bandpass', f: 460, f1: 240, q: 0.7, attack: 0.02 });
    k.tn(e, { at: T, dur: 0.8, f: 84, f1: 32, vol: 0.5, attack: 0.01 });
    k.tn(e, { at: T, dur: 0.3, f: 330, f1: 190, vol: 0.4, attack: 0.004, type: 'triangle' });
    shards(x, T + 0.05, 9, 0.8, 0.16, 700, 2200);
  } },
  // the orb closes: one small click, and the light comes back
  seal: { gain: 0.95, gap: 0.5, build: ({ k, e, key }) => {
    k.nz(e, { dur: 0.018, vol: 0.9, type: 'bandpass', f: 3100, q: 1.2 });
    k.knock(e, 0, 860, 0.6, 0.06);
    k.tn(e, { dur: 0.1, f: 1720, f1: 1640, vol: 0.2, attack: 0.001 });
    [12, 19, 24, 28, 31, 36].forEach((o, i) => {
      const f = mtof(key + o), at = 0.05 + i * 0.05; // (home, and in major)
      k.tn(e, { at, dur: 1.9 - i * 0.12, f, vol: 0.15, attack: 0.008 });
      k.tn(e, { at, dur: 0.5, f: f * 2.76, vol: 0.02, attack: 0.002 });
    });
    k.nz(e, { at: 0.04, dur: 1.3, vol: 0.24, type: 'highpass', f: 5200, attack: 0.3 });
  } },
  // your own: two soft blows, with enough above them for a phone
  heart: { gain: 0.9, build: ({ k, e, step }) => {
    for (const [at, v] of [[0, 1], [step / 1000, 0.62]]) {
      k.tn(e, { at, dur: 0.17, f: 74, f1: 43, vol: 0.62 * v, attack: 0.008 });
      k.tn(e, { at, dur: 0.1, f: 196, f1: 118, vol: 0.34 * v, attack: 0.006, type: 'triangle' });
      k.nz(e, { at, dur: 0.07, vol: 1.9 * v, color: 'pink', type: 'bandpass', f: 430, q: 1.4, attack: 0.008 });
      k.tn(e, { at, dur: 0.07, f: 372, f1: 250, vol: 0.13 * v, attack: 0.005 });
    }
  } },
};
