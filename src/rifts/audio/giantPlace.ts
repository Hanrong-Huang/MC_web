// The air of a child's room on a wet night, heard from the carpet: rain on the
// window, and a house full of people a hundred times your size.

import { mtof } from '../../engine/audio/theory';
import { placeOf, rand, swing } from './far';
import type { Far } from './far';
import { FX, type FxTable } from './fx';

export const FAR: Far[] = [
  // somebody upstairs, crossing the room
  { id: 'steps', every: [12, 28], vol: 0.36, lp: [300, 620], play: (k, e) => {
    const n = 4 + (Math.random() * 4 | 0), beat = rand(0.6, 0.78);
    for (let i = 0; i < n; i++) {
      const at = i * beat, v = 0.9 * Math.sin((Math.PI * (i + 0.7)) / (n + 0.4));
      k.tn(e, { at, dur: 0.2, f: 96, f1: 58, vol: 0.5 * v, attack: 0.006 });
      k.nz(e, { at, dur: 0.12, vol: 0.9 * v, color: 'pink', type: 'bandpass', f: 330, q: 0.9 });
      if (i % 3 === 1) k.creak(e, at + 0.1, 0.3, 58, 80, 0.07 * v, 0.7);
    }
  } },
  // wood that has had a warm day
  { id: 'wood', every: [9, 22], vol: 0.5, lp: [1000, 2200], play: (k, e) => { k.creak(e, 0, rand(0.4, 1), 44, 72, 0.1, 0.8); if (Math.random() < 0.5) k.knock(e, rand(0.6, 1.2), rand(260, 360), 0.3, 0.08); } },
  { id: 'thunder', every: [24, 55], vol: 0.27, lp: [260, 520], play: (k, e) => {
    const d = rand(3, 5);
    k.nz(e, { dur: d, vol: 1, color: 'brown', type: 'lowpass', f: 420, f1: 120, attack: d * 0.16, curve: k.grains(16, 0.1, 0.9, 0.5) });
    k.nz(e, { at: 0.2, dur: d * 0.7, vol: 0.5, color: 'pink', type: 'bandpass', f: 340, f1: 200, q: 0.7, attack: 0.4 });
  } },
  // a pipe in the wall, thinking about it
  { id: 'pipe', every: [18, 42], vol: 0.45, lp: [900, 1900], play: (k, e) => {
    let at = 0;
    for (let i = 0; i < 3 + (Math.random() * 3 | 0); i++) { const f = rand(390, 440); k.tn(e, { at, dur: 0.22, f, vol: 0.13, attack: 0.002 }); k.tn(e, { at, dur: 0.1, f: f * 2.8, vol: 0.05, attack: 0.001 }); at += rand(0.12, 0.5); }
  } },
  // a drop off the frame, on to the sill
  { id: 'drop', every: [3, 8], vol: 0.5, lp: [2400, 5200], alone: false, play: (k, e) => { const f = rand(900, 1500); k.tn(e, { dur: 0.05, f, f1: f * 1.6, vol: 0.13, attack: 0.002 }); k.nz(e, { dur: 0.03, vol: 0.14, type: 'bandpass', f: 3100, q: 1 }); } },
  // something else about your size, under the boards
  { id: 'mouse', every: [14, 34], vol: 0.42, lp: [2400, 4800], play: (k, e) => {
    const n = 8 + (Math.random() * 8 | 0);
    let at = 0;
    for (let i = 0; i < n; i++) { k.nz(e, { at, dur: 0.02, vol: 0.2, type: 'bandpass', f: rand(1800, 2900), q: 1.4 }); k.tn(e, { at, dur: 0.02, f: rand(700, 950), vol: 0.05, attack: 0.001 }); at += i === (n >> 1) ? rand(0.3, 0.6) : rand(0.05, 0.09); }
  } },
  // a toy in the box settles, and says one note
  { id: 'toy', every: [20, 46], vol: 0.45, lp: [2000, 4200], play: (k, e) => {
    k.knock(e, 0, rand(420, 560), 0.4, 0.06);
    k.knock(e, rand(0.1, 0.2), rand(360, 480), 0.26, 0.06);
    const f = mtof([74, 81, 86, 79][Math.random() * 4 | 0]);
    k.fm(e, { at: 0.24, f, ratio: 1, index: 0.35, dur: 1.4, vol: 0.09, idxDur: 0.15 });
  } },
  // a gust, and the curtain
  { id: 'gust', every: [15, 36], vol: 0.55, lp: [900, 1900], play: (k, e) => {
    const d = rand(1.6, 2.8);
    k.nz(e, { dur: d, vol: 0.5, color: 'pink', type: 'bandpass', f: 420, f1: 700, q: 1.6, attack: d * 0.5 });
    k.nz(e, { at: d * 0.5, dur: 0.5, vol: 0.24, color: 'pink', type: 'bandpass', f: 900, f1: 500, q: 0.8, attack: 0.1 });
  } },
];

export const giantPlace = placeOf({
  far: FAR, names: ['riftRain', 'riftPane', 'riftWorks'],
  beds(k, on, now, tc) {
    const t = k.ctx.currentTime, out = on * (1 - 0.9 * now.inside), swell = 0.75 + 0.25 * Math.sin(t * 0.13);
    k.bed('riftRain', 'rain', 0.045 * out * swell, { pan: 0.45, lp: 1500 - 700 * now.small, tc }, 1.3);
    k.bed('riftPane', 'roof', 0.055 * out * swell, { pan: 0.55, lp: 3600 - 2400 * now.small, tc }, 1.2);
    // inside the cat: wheels, close all round
    k.bed('riftWorks', null, 0.2 * (k.soundOn() ? now.inside : 0) * (on > 0 ? 1 : 0), { lp: 3200, tc: 0.15 }, 1, (into, b) => {
      const src = k.loopSrc('pink', 0.8), bp = k.filt('bandpass', 720, 1.4), g = k.ctx.createGain();
      g.gain.value = 0.5;
      src.connect(bp).connect(g).connect(into);
      swing(k, b, 7.2, 0.45, g.gain, 'square');
      const o = k.ctx.createOscillator(), og = k.ctx.createGain();
      o.type = 'sawtooth'; o.frequency.value = 87; og.gain.value = 0.16;
      o.connect(og).connect(into); o.start();
      swing(k, b, 3.6, 0.1, og.gain, 'square');
      b.srcs.push(src, o);
      b.nodes.push(bp, g, og);
    });
  },
  // under the bed: it turns over in its sleep
  stir(k, e, near) {
    k.vox(e, { dur: 2.2, vol: 0.8 + 0.3 * near, pitch: [24, 27, 23], attack: 0.5, release: 0.9, formants: [[[280, 360, 260], 3, 1], [[620, 760, 560], 4, 0.6]], breath: 0.05 });
    k.nz(e, { at: 0.6, dur: 1.1, vol: 0.4, color: 'pink', type: 'bandpass', f: 520, f1: 300, q: 0.8, attack: 0.4 });
    k.tn(e, { dur: 2, f: 72, f1: 58, vol: 0.3, attack: 0.5, type: 'triangle' });
  },
});

type K = Parameters<NonNullable<FxTable['swish']>['build']>[0]['k']; type E = Parameters<NonNullable<FxTable['swish']>['build']>[0]['e'];
/** a small spring: it overshoots, comes back, and is quiet again */
const boing = (k: K, e: E, at: number, f: number, v: number, n = 4): void => {
  for (let i = 0; i < n; i++) { const t = at + i * 0.052, up = i % 2 ? 0.84 : 1.24, g = f * (1 + 0.05 * i); k.tn(e, { at: t, dur: 0.075, f: g, f1: g * up, glide: 0.05, vol: v * Math.pow(0.62, i), attack: 0.004, type: 'triangle' }); }
};
/** a button on the floor, hopping */
const hops = (k: K, e: E, at: number, v: number): void => { let t = at; for (let i = 0; i < 4; i++) { k.knock(e, t, 1900 - i * 60, v * Math.pow(0.6, i), 0.02); t += 0.13 * Math.pow(0.66, i); } };
export const GIANT_FX: FxTable = {
  // a needle through cloth, and its thread after it
  swish: { gain: 1.15, gap: 0.05, build: ({ k, e, turn }) => {
    const p = 0.94 + turn(3) * 0.06;
    k.nz(e, { dur: 0.15, vol: 0.5, color: 'pink', type: 'bandpass', f: 600 * p, f1: 2100 * p, q: 1, attack: 0.06 });
    for (let i = 0; i < 4; i++) k.nz(e, { at: 0.02 + i * 0.024, dur: 0.014, vol: 0.34, type: 'bandpass', f: (2300 + i * 260) * p, q: 2.6 });
    k.tn(e, { at: 0.05, dur: 0.12, f: 900 * p, f1: 1500 * p, vol: 0.035, attack: 0.03 });
  } },
  sweep: { gain: 1.1, gap: 0.05, build: ({ k, e }) => {
    k.nz(e, { dur: 0.32, vol: 0.62, color: 'pink', type: 'bandpass', f: 400, f1: 1700, q: 1, attack: 0.13 });
    for (let i = 0; i < 8; i++) k.nz(e, { at: 0.01 + i * 0.027, dur: 0.015, vol: 0.34, type: 'bandpass', f: 1900 + i * 190, q: 2.6 });
    k.tn(e, { dur: 0.3, f: 110, f1: 74, vol: 0.09, attack: 0.1 });
  } },
  // stuffing takes the edge off it, and it gives back what it got
  hit: { gain: 0.45, gap: 0.03, build: (x) => { const { k, e, turn } = x; FX.hit!.build(x); k.nz(e, { dur: 0.09, vol: 1.1, color: 'pink', type: 'lowpass', f: 620, attack: 0.003 }); boing(k, e, 0.02, 330 + turn(4) * 26, 0.2, 3); } },
  hitHeavy: { gain: 0.5, gap: 0.05, build: (x) => { const { k, e, turn } = x; FX.hitHeavy!.build(x); boing(k, e, 0.03, 232 + turn(3) * 18, 0.3, 5); hops(k, e, 0.2, 0.34); } },
  // the spring lets go, a match is struck on the way
  heave: { gain: 1, gap: 0.05, build: ({ k, e }) => {
    boing(k, e, 0, 176, 0.34, 6);
    k.nz(e, { dur: 0.3, vol: 0.85, color: 'pink', type: 'bandpass', f: 480, f1: 1500, q: 0.9, attack: 0.1 });
    k.nz(e, { at: 0.03, dur: 0.3, vol: 0.2, type: 'highpass', f: 2800, attack: 0.05 });
    k.tn(e, { dur: 0.26, f: 165, f1: 82, vol: 0.28, attack: 0.02 });
  } },
  // over a cushion
  dodge: { gain: 1, gap: 0.05, build: ({ k, e }) => {
    k.nz(e, { dur: 0.22, vol: 0.9, color: 'pink', type: 'bandpass', f: 620, f1: 1300, q: 0.7, attack: 0.04 });
    k.nz(e, { at: 0.02, dur: 0.1, vol: 0.8, color: 'pink', type: 'lowpass', f: 420, attack: 0.01 });
  } },
  // everything runs away upwards, and a cork is out of a bottle
  shrink: { gain: 0.85, gap: 0.15, build: ({ k, e, key }) => {
    k.tn(e, { dur: 0.4, f: 420, f1: 1650, glide: 0.3, vol: 0.2, attack: 0.02 });
    k.tn(e, { dur: 0.7, f: 190, f1: 66, glide: 0.5, vol: 0.4, attack: 0.05, type: 'triangle' }); // (the room, the other way)
    k.nz(e, { dur: 0.4, vol: 0.5, color: 'pink', type: 'bandpass', f: 500, f1: 2400, q: 1.6, attack: 0.28 });
    k.tn(e, { at: 0.3, dur: 0.07, f: 640, f1: 1500, vol: 0.34, attack: 0.002 });
    [31, 36, 38].forEach((o, i) => k.tn(e, { at: 0.32 + i * 0.05, dur: 0.5, f: mtof(key + o), vol: 0.07, attack: 0.003 }));
  } },
  grow: { gain: 0.85, gap: 0.15, build: ({ k, e, key }) => {
    k.tn(e, { dur: 0.4, f: 1500, f1: 380, glide: 0.3, vol: 0.18, attack: 0.02 });
    k.tn(e, { dur: 0.6, f: 62, f1: 150, glide: 0.34, vol: 0.42, attack: 0.12, type: 'triangle' });
    k.nz(e, { dur: 0.4, vol: 0.55, color: 'pink', type: 'bandpass', f: 2200, f1: 420, q: 1.4, attack: 0.1 });
    k.nz(e, { at: 0.32, dur: 0.16, vol: 1.2, color: 'pink', type: 'bandpass', f: 520, f1: 320, q: 0.8, attack: 0.004 });
    k.tn(e, { at: 0.32, dur: 0.2, f: 150, f1: 70, vol: 0.4, attack: 0.004 });
    [12, 19, 24].forEach((o, i) => k.tn(e, { at: 0.32 + i * 0.03, dur: 0.6, f: mtof(key + o), vol: 0.09, attack: 0.004 }));
  } },
  // a wheel out of its place, across the floor
  cogOut: { gain: 0.9, gap: 0.3, build: ({ k, e }) => {
    k.nz(e, { dur: 0.06, vol: 0.9, type: 'bandpass', f: 2400, q: 0.9 });
    k.creak(e, 0, 0.3, 120, 40, 0.4, 1);
    for (const [m, v, d] of [[1, 0.24, 0.7], [2.41, 0.14, 0.5], [3.9, 0.08, 0.3]]) k.tn(e, { at: 0.02, dur: d, f: 740 * m, vol: v, attack: 0.001 });
    k.tn(e, { at: 0.05, dur: 0.6, f: 520, f1: 1350, glide: 0.5, vol: 0.1, attack: 0.02, type: 'triangle' }); // the spring after it
    let at = 0.5;
    for (let i = 0; i < 7; i++) { k.tn(e, { at, dur: 0.12, f: 1280 - i * 20, vol: 0.13 * (1 - i / 9), attack: 0.001 }); at += 0.2 * Math.pow(0.72, i); }
    k.duck(0.4, 0.3, 0.6);
  } },
};
