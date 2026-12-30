// The air of a painted valley: water that is only a line, paper in the wind, and
// small things beyond the edge of the picture. And the sounds of ink.

import { mtof } from '../../engine/audio/theory';
import { placeOf, rand, swing } from './far';
import type { Far } from './far';
import type { FxTable } from './fx';
import { HOME } from './harmony';

export const FAR: Far[] = [
  // bamboo against bamboo
  { id: 'bamboo', every: [4, 11], vol: 0.55, lp: [2200, 4600], alone: false, play: (k, e) => {
    const n = 2 + (Math.random() * 4 | 0), f = rand(300, 460);
    let at = 0;
    for (let i = 0; i < n; i++) { k.knock(e, at, f * rand(0.88, 1.18), 0.36 * rand(0.5, 1), 0.09); at += rand(0.08, 0.34); }
  } },
  // two notes and a turn, from the far bank
  { id: 'bird', every: [7, 18], vol: 0.36, lp: [3500, 7000], play: (k, e) => {
    const f = rand(1900, 2700), n = 2 + (Math.random() * 3 | 0);
    let at = 0;
    for (let i = 0; i < n; i++) { const d = rand(0.08, 0.17), g = f * rand(0.9, 1.15); k.tn(e, { at, dur: d, f: g, f1: g * (i === n - 1 ? 0.72 : rand(1.05, 1.25)), vol: 0.1, attack: 0.02 }); at += d + rand(0.03, 0.12); }
  } },
  // ink rain, on somebody else's hill
  { id: 'rain', every: [16, 36], vol: 0.5, lp: [900, 1900], play: (k, e) => {
    const d = rand(2.4, 4.2);
    k.nz(e, { dur: d, vol: 0.24, color: 'pink', type: 'bandpass', f: 900, f1: 600, q: 0.6, attack: d * 0.45 });
    for (let i = 0; i < 14; i++) { const f = rand(420, 900); k.tn(e, { at: d * 0.2 + Math.random() * d * 0.6, dur: 0.05, f, f1: f * 0.6, vol: 0.05, attack: 0.002 }); }
  } },
  // a sheet lifted by one corner, let down again
  { id: 'sheet', every: [8, 20], vol: 0.5, lp: [2600, 5200], play: (k, e) => {
    const n = 3 + (Math.random() * 3 | 0);
    for (let i = 0; i < n; i++) k.nz(e, { at: i * rand(0.09, 0.17), dur: 0.12, vol: 0.2 * rand(0.5, 1), type: 'bandpass', f: rand(1300, 2600), f1: 900, q: 0.8, attack: 0.02 });
    k.nz(e, { at: n * 0.13, dur: 0.6, vol: 0.12, type: 'bandpass', f: 1700, f1: 700, q: 0.7, attack: 0.08 });
  } },
  // an oar in its strap
  { id: 'oar', every: [18, 40], vol: 0.5, lp: [1300, 2400], play: (k, e) => {
    for (let i = 0; i < 3; i++) {
      k.creak(e, i * 1.3, 0.42, 84, 122, 0.07, 0.9);
      k.nz(e, { at: i * 1.3 + 0.45, dur: 0.6, vol: 0.18, color: 'pink', type: 'bandpass', f: 520, f1: 900, q: 0.9, attack: 0.16 });
    }
  } },
  // cranes, going over
  { id: 'crane', every: [22, 50], vol: 0.32, lp: [1500, 2800], play: (k, e) => {
    for (let i = 0; i < 2 + (Math.random() * 2 | 0); i++) k.vox(e, { at: i * rand(0.5, 0.7), dur: 0.42, vol: 0.3, pitch: [430, 610, 560], attack: 0.05, release: 0.2, rough: [38, 90], formants: [[[1000, 1300], 5, 1], [[2300], 7, 0.5]] });
  } },
  // a temple bell, one stroke, on the song's own notes
  { id: 'temple', every: [26, 60], vol: 0.13, lp: [1100, 2000], play: (k, e) => {
    const f = mtof(HOME + (Math.random() < 0.5 ? 0 : 7));
    for (const [m, v, d] of [[1, 0.26, 4], [1.007, 0.16, 3.4], [2, 0.16, 2.4], [2.74, 0.09, 1.6], [4.1, 0.05, 0.9]]) k.tn(e, { dur: d, f: f * m, vol: v, attack: 0.012 });
    k.knock(e, 0, 190, 0.2, 0.1);
  } },
  // a carp, up and in again
  { id: 'carp', every: [12, 28], vol: 0.5, lp: [1800, 3600], play: (k, e) => {
    k.nz(e, { dur: 0.13, vol: 0.2, color: 'pink', type: 'bandpass', f: 900, f1: 1800, q: 0.9, attack: 0.03 });
    const T = rand(0.42, 0.6);
    k.nz(e, { at: T, dur: 0.34, vol: 0.36, color: 'pink', type: 'bandpass', f: 1200, f1: 480, q: 0.7, attack: 0.01 });
    for (let i = 0; i < 4; i++) { const f = rand(480, 900); k.tn(e, { at: T + 0.06 + i * rand(0.05, 0.11), dur: 0.06, f, f1: f * 1.8, vol: 0.09, attack: 0.003 }); }
  } },
];

export const inkPlace = placeOf({
  far: FAR, names: ['riftWater', 'riftPaper', 'riftWind'],
  beds(k, on, now, tc) {
    const t = k.ctx.currentTime, wet = 0.4 + 0.6 * now.colour; // (a line of water makes less noise than water)
    k.bed('riftWater', 'stream', 0.075 * on * wet, { pan: 0.3 * Math.sin(t * 0.07), lp: 1800 + 3600 * now.colour, tc }, 1.3);
    k.bed('riftWind', 'wind', 0.035 * on * (0.6 + 0.4 * Math.sin(t * 0.21)), { lp: 2400, tc }, 1.5, (into, b) => {
      const src = k.loopSrc('pink', 0.8), bp = k.filt('bandpass', 520, 0.6);
      src.connect(bp).connect(into);
      b.srcs.push(src);
      b.nodes.push(bp);
    });
    // the sheet it is all painted on
    k.bed('riftPaper', null, 0.03 * on, { pan: -0.3 * Math.sin(t * 0.09), lp: 5200, tc }, 1, (into, b) => {
      const src = k.loopSrc('white', 0.6), bp = k.filt('bandpass', 2100, 0.8), g = k.ctx.createGain();
      g.gain.value = 0.35;
      src.connect(bp).connect(g).connect(into);
      swing(k, b, 7.7, 0.22, g.gain, 'triangle');
      swing(k, b, 0.31, 0.3, g.gain);
      b.srcs.push(src);
      b.nodes.push(bp, g);
    });
  },
  // brush strokes in the clouds, long ones
  stir(k, e, near) {
    const d = 1.4 + near;
    k.nz(e, { dur: d, vol: 0.7, color: 'pink', type: 'bandpass', f: 340, f1: 1300, q: 1.6, attack: d * 0.8 });
    k.nz(e, { at: d, dur: 1.6, vol: 0.5, color: 'pink', type: 'bandpass', f: 900, f1: 260, q: 1, attack: 0.1 });
    k.tn(e, { dur: d + 1, f: 66, f1: 98, vol: 0.3, attack: d * 0.6, type: 'triangle' });
  },
});

export const INK_FX: FxTable = {
  // a full brush, thrown: the flick, the wet slap, and drops running down after it
  splash: { gain: 0.95, gap: 0.1, build: ({ k, e, key, turn }) => {
    const p = 0.94 + turn(3) * 0.06;
    k.nz(e, { dur: 0.12, vol: 0.4, color: 'pink', type: 'bandpass', f: 700 * p, f1: 2300 * p, q: 1.2, attack: 0.08 });
    const T = 0.1;
    k.nz(e, { at: T, dur: 0.26, vol: 1.7, color: 'pink', type: 'bandpass', f: 1150 * p, f1: 420, q: 0.7, attack: 0.006 });
    k.tn(e, { at: T, dur: 0.16, f: 300 * p, f1: 130, vol: 0.4, attack: 0.004 });
    for (let i = 0; i < 9; i++) { const f = 420 + Math.random() * 760; k.tn(e, { at: T + 0.05 + 0.42 * Math.pow(Math.random(), 1.3), dur: 0.05, f, f1: f * 1.7, vol: 0.12, attack: 0.003 }); }
    // what was a line is a thing now: it rings
    [12, 19, 24].forEach((o, i) => k.tn(e, { at: T + 0.08 + i * 0.05, dur: 0.9, f: mtof(key + o), vol: 0.1, attack: 0.006 }));
    k.duck(0.15, 0.1, 0.4);
  } },
  // the rain takes the colour back
  wash: { gain: 0.8, gap: 0.25, build: ({ k, e, key }) => {
    k.nz(e, { dur: 0.9, vol: 0.8, color: 'pink', type: 'bandpass', f: 1700, f1: 360, q: 0.8, attack: 0.12 });
    for (let i = 0; i < 8; i++) { const f = 700 - i * 40; k.tn(e, { at: 0.08 + i * 0.085, dur: 0.06, f, f1: f * 0.6, vol: 0.11, attack: 0.003 }); }
    [24, 19, 12].forEach((o, i) => k.tn(e, { at: i * 0.12, dur: 0.6, f: mtof(key + o), f1: mtof(key + o - 1), vol: 0.08, attack: 0.02 }));
  } },
  // the dot in its eye: one drop, and it can see
  dot: { gain: 0.9, gap: 0.5, build: ({ k, e, key }) => {
    k.tn(e, { dur: 0.09, f: 520, f1: 1150, vol: 0.4, attack: 0.004 });
    k.nz(e, { dur: 0.05, vol: 0.4, type: 'bandpass', f: 1800, q: 1 });
    for (const [o, v, d] of [[36, 0.2, 2.6], [43, 0.1, 2.2], [24, 0.14, 3], [48, 0.05, 1.4]]) k.tn(e, { at: 0.1, dur: d, f: mtof(key + o), vol: v, attack: 0.004 });
    k.duck(0.6, 0.6, 1);
  } },
};
