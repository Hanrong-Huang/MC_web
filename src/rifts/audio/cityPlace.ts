// The air of the Inverted City: an evening wind between two rows of houses,
// paper lanterns touching, and the people of the other street going home. Far
// things happen one at a time, at places around you, never at a fixed interval.

import type { Kit } from '../../engine/audio/Guest';
import type { Ev } from '../../engine/audio/Synth';
import { mtof } from '../../engine/audio/theory';
import { FX, type FxTable } from './fx';
import { HOME } from './harmony';
import type { Now, Place } from './theme';

const rand = (a: number, b: number): number => a + Math.random() * (b - a);

interface Far { id: string; every: [number, number]; vol: number; /** how far away it sounds: the highs that are left */ lp: [number, number]; play(k: Kit, e: Ev): void }

/** One small scene each. */
export const FAR: Far[] = [
  // paper on paper, the wooden ends knocking
  { id: 'lanterns', every: [2.6, 7], vol: 0.5, lp: [2200, 5000], play: (k, e) => {
    const n = 1 + (Math.random() * 3 | 0), f = rand(330, 520);
    for (let i = 0; i < n; i++) {
      const at = i * rand(0.13, 0.3), v = 0.12 * (1 - i * 0.22);
      k.tn(e, { at, dur: 0.07, f: f * (1 + i * 0.03), f1: f * 0.94, vol: v, attack: 0.002 });
      k.tn(e, { at, dur: 0.04, f: f * 2.4, vol: v * 0.4, attack: 0.001 });
      k.nz(e, { at, dur: 0.11, vol: v * 1.1, color: 'pink', type: 'bandpass', f: 1500, q: 0.8, attack: 0.012 });
    }
  } },
  // a clay bell under somebody's eaves, on the notes of the song
  { id: 'chime', every: [11, 27], vol: 0.36, lp: [3500, 6500], play: (k, e) => {
    const five = [0, 5, 7, 12, 14, 17], a = five[Math.random() * 3 | 0], n = 2 + (Math.random() * 3 | 0);
    let at = 0;
    for (let i = 0; i < n; i++) {
      const f = mtof(HOME + 36 + (i % 2 ? five[3 + (Math.random() * 3 | 0)] - 12 : a));
      k.fm(e, { at, f, ratio: 2.76, index: 0.4, dur: rand(1, 1.8), vol: 0.05 / (1 + i * 0.35) });
      at += rand(0.16, 0.5);
    }
  } },
  // two people across the gap: one calls, the other answers from the far side
  { id: 'voices', every: [9, 21], vol: 0.55, lp: [650, 1100], play: (k, e) => {
    const low = Math.random() < 0.55, f0 = low ? rand(105, 145) : rand(185, 250), n = 3 + (Math.random() * 4 | 0);
    let at = 0;
    for (let i = 0; i < n; i++) {
      const d = rand(0.11, 0.24) * (i === n - 1 ? 1.7 : 1), p = f0 * rand(0.9, 1.16) * (1 - i * 0.025);
      const open = rand(420, 720), front = rand(900, 1900);
      k.vox(e, { at, dur: d, vol: 0.34, pitch: [p, p * rand(1, 1.09), p * (i === n - 1 ? 0.8 : 0.96)], attack: 0.03, release: d * 0.5, breath: 0.05,
        formants: [[[open, open * 0.86], 5, 1], [[front, front * rand(0.85, 1.15)], 7, 0.5], [[2400], 8, 0.1]] });
      at += d + rand(0.01, 0.09) + (Math.random() < 0.15 ? 0.2 : 0);
    }
  } },
  // a shutter pulled to for the night, and its bar
  { id: 'shutter', every: [13, 30], vol: 0.55, lp: [1300, 2600], play: (k, e) => {
    const d = rand(0.35, 0.7);
    k.creak(e, 0, d, 70, 105, 0.07, 1.05);
    k.knock(e, d, rand(210, 270), 0.42, 0.13);
    k.nz(e, { at: d, dur: 0.07, vol: 0.2, color: 'pink', type: 'bandpass', f: 700, q: 0.8 });
    k.knock(e, d + rand(0.4, 0.7), rand(320, 390), 0.2, 0.07);
  } },
  // a tile lets go over there, slides, drops through the gap; you wait for it
  { id: 'tile', every: [15, 34], vol: 0.6, lp: [1900, 3600], play: (k, e) => {
    const n = 7 + (Math.random() * 5 | 0), f = rand(900, 1250);
    let at = 0;
    for (let i = 0; i < n; i++) {
      k.tn(e, { at, dur: 0.035, f: f * rand(0.93, 1.07), vol: 0.05 + 0.005 * i, attack: 0.001 });
      k.nz(e, { at, dur: 0.05, vol: 0.1, type: 'bandpass', f: 2100, q: 1.2 });
      at += 0.115 * Math.pow(0.88, i) + 0.015;
    }
    k.nz(e, { dur: at + 0.05, vol: 0.09, color: 'pink', type: 'bandpass', f: 1300, f1: 1900, q: 1.4, attack: at * 0.7 });
    at += rand(0.7, 1.1);
    for (let i = 0; i < 5; i++) k.tn(e, { at: at + i * rand(0.018, 0.05), dur: 0.06, f: rand(1000, 2300), vol: 0.06 / (1 + i * 0.4), attack: 0.001 });
    k.nz(e, { at, dur: 0.09, vol: 0.18, color: 'pink', type: 'bandpass', f: 1100, q: 0.8 });
  } },
  // someone sweeping their step, on what to you is the ceiling
  { id: 'broom', every: [22, 48], vol: 0.42, lp: [2200, 3600], play: (k, e) => {
    const n = 3 + (Math.random() * 3 | 0), beat = rand(0.62, 0.78);
    for (let i = 0; i < n; i++) k.nz(e, { at: i * beat, dur: 0.34, vol: 0.2, type: 'bandpass', f: 2300 + (i % 2) * 300, f1: 3300, q: 0.7, attack: 0.13 });
  } },
  // a bucket going up on its rope
  { id: 'pulley', every: [24, 55], vol: 0.42, lp: [1500, 2600], play: (k, e) => {
    const n = 3 + (Math.random() * 2 | 0);
    for (let i = 0; i < n; i++) k.creak(e, i * 0.52, 0.27, 150, 205 + i * 8, 0.055, 1.5);
    for (let i = 0; i < 3; i++) { const f = rand(700, 1300); k.tn(e, { at: n * 0.52 + i * rand(0.2, 0.4), dur: 0.06, f, f1: f * 1.7, glide: 0.04, vol: 0.05, attack: 0.003 }); }
  } },
  // washing on a line, taking the wind
  { id: 'cloth', every: [10, 26], vol: 0.5, lp: [1200, 2400], play: (k, e) => {
    const n = 2 + (Math.random() * 3 | 0);
    for (let i = 0; i < n; i++) k.nz(e, { at: i * rand(0.12, 0.24), dur: 0.15, vol: 0.24 * rand(0.5, 1), color: 'pink', type: 'bandpass', f: rand(420, 720), f1: 260, q: 0.8, attack: 0.018 });
  } },
];

/** Something very large, turning over somewhere: a whole roof of tiles gets up,
 *  row after row, and lies down again. */
function stir(k: Kit, e: Ev, near: number): void {
  const n = 16 + Math.round(near * 12), d = 1.1 + near * 0.7;
  for (let i = 0; i < n; i++) {
    const x = i / n, at = d * x + rand(0, 0.03), f = 620 + 900 * Math.sin(Math.PI * x) + rand(-60, 60);
    k.tn(e, { at, dur: 0.05, f, f1: f * 0.9, vol: 0.05 * (0.4 + Math.sin(Math.PI * x)), attack: 0.002 });
  }
  k.nz(e, { dur: d + 0.3, vol: 0.5, color: 'pink', type: 'bandpass', f: 380, f1: 1100, q: 1.1, attack: d * 0.7 });
  k.nz(e, { at: d * 0.8, dur: 1.4, vol: 0.5, color: 'pink', type: 'lowpass', f: 520, f1: 160, attack: 0.3 });
  k.tn(e, { at: d * 0.5, dur: 1.9, f: 88, f1: 61, vol: 0.3, attack: 0.5, type: 'triangle' });
}

export function cityPlace(k: Kit, air: AudioNode): Place {
  const next = FAR.map((f) => rand(0.5, 1) * f.every[1] * 0.45);
  let gust = 0.4, gustTo = 0.5, gustT = 0, bedT = 0, tidyT = 5, crowd = 0, stirT = 4, was = 0;

  /** `side`: the pan it should keep to (an answer comes from across). */
  const happen = (f: Far, side = rand(-0.95, 0.95), at?: number): void => {
    const e = k.open('amb', f.vol * 1.35, { to: air, pan: side, lp: rand(...f.lp) * (Math.random() < 0.4 ? 0.7 : 1), at });
    if (!e) return;
    f.play(k, e);
    k.seal(e);
  };

  return {
    tick(dt, now: Now, still, water) {
      const live = k.soundOn();
      if ((gustT -= dt) <= 0) { gustT = rand(2, 6); gustTo = Math.pow(Math.random(), 0.8); }
      gust += (gustTo - gust) * Math.min(1, dt * 0.45);
      if (still === 1 && was !== 1) bedT = 0;
      was = still;
      if ((bedT -= dt) <= 0) {
        bedT = 0.25;
        const on = live ? 1 - still : 0, hush = still === 1 ? 0.1 : 0;
        // the wind comes along the street from one end, then from the other
        const pan = 0.5 * Math.sin(k.ctx.currentTime * 0.13) * now.up;
        k.bed('riftWind', 'wind', 0.055 * on * (0.45 + 0.75 * gust), { pan, lp: 1500 + 2600 * gust, tc: hush || 0.8 }, 1.5, (into, b) => {
          const src = k.loopSrc('pink', 0.8), bp = k.filt('bandpass', 420, 0.6);
          src.connect(bp).connect(into);
          b.srcs.push(src);
          b.nodes.push(bp);
        });
        // the city's own wind: with the boss's music 6 dB down, and nearly gone from its last blow until it is sealed
        const boss = now.act === 5 ? 0.126 : now.act ? 0.5 : 1;
        k.bed('riftCity', 'citywind', live ? (still === 1 ? 0 : 0.8 * boss) : 0, { tc: now.act === 5 || still === 1 ? 0.05 : 0.4 }, 1);
        // it whistles through the eaves when it picks up
        k.bed('riftEaves', null, 0.02 * on * Math.max(0, gust - 0.35), { pan: -pan, lp: 2600, tc: hush || 1.2 }, 1, (into, b) => {
          const src = k.loopSrc('white');
          for (const [f, q] of [[523, 26], [784, 30]]) { const bp = k.filt('bandpass', f, q); src.connect(bp).connect(into); b.nodes.push(bp); }
          b.srcs.push(src);
        });
        k.bed('riftWater', 'stream', 0.085 * on * water, { tc: hush || 0.6 }, 1.3);
      }
      if ((tidyT -= dt) <= 0) { tidyT = 2; k.tidy(); }
      if (live && still < 1 && now.omen > 0.25 && (stirT -= dt) <= 0) {
        stirT = rand(6, 10) - 2.5 * now.omen;
        const e = k.open('amb', 0.2 + 0.5 * now.omen, { to: air, pan: rand(-0.7, 0.7), lp: 700 + 2200 * now.omen });
        if (e) stir(k, e, now.omen);
      }
      if (!live || still > 0.75) return;
      // in a fight the streets go quiet
      const rate = dt * (now.danger > 0.2 ? 0.3 : 1) * (1 - still);
      crowd = Math.max(0, crowd - dt);
      for (let i = 0; i < FAR.length; i++) {
        const f = FAR[i];
        next[i] -= f.id === 'lanterns' ? rate * (0.5 + 1.1 * gust) : rate;
        if (next[i] > 0) continue;
        if (crowd > 0 && f.id !== 'lanterns') { next[i] = rand(0.5, 2.5); continue; } // one thing at a time
        next[i] = rand(...f.every);
        const side = rand(-0.95, 0.95);
        happen(f, side);
        if (f.id !== 'lanterns') crowd = 1.6;
        if (f.id === 'voices' && Math.random() < 0.6) { happen(f, -side * rand(0.6, 1), k.ctx.currentTime + rand(1.7, 2.6)); crowd = 4; }
      }
    },
    leave(fade) { for (const b of ['riftWind', 'riftCity', 'riftEaves', 'riftWater']) k.bedStop(b, fade); },
  };
}

/** one roof tile on another: dry, no ring to speak of */
const clack = (k: Kit, e: Ev, at: number, f: number, v: number): void => {
  k.knock(e, at, f, v, 0.028); k.nz(e, { at, dur: 0.014, vol: v * 0.8, type: 'bandpass', f: f * 3.1, q: 1.8 }); k.tn(e, { at, dur: 0.06, f: f * 2.3, vol: v * 0.1, attack: 0.001 });
};
/** what lets go here goes up: bits of it, each a little higher and softer than the last */
const away = (k: Kit, e: Ev, at: number, n: number, v: number): void => {
  for (let i = 0; i < n; i++) { const t = at + i * 0.045 + i * i * 0.006, f = 1700 * Math.pow(1.17, i); k.tn(e, { at: t, dur: 0.07, f, f1: f * 1.05, vol: v * (1 - i / (n + 1)), attack: 0.001 }); k.nz(e, { at: t, dur: 0.01, vol: v * 1.6 * (1 - i / (n + 1)), type: 'bandpass', f: f * 1.9, q: 2.4 }); }
};
const link = (k: Kit, e: Ev, at: number, f: number, v: number): void => {
  for (const [m, a, d] of [[1, 1, 0.07], [2.63, 0.7, 0.05], [4.1, 0.4, 0.03]]) k.tn(e, { at, dur: d, f: f * m, vol: v * a, attack: 0.001 });
  k.nz(e, { at, dur: 0.012, vol: v * 2.2, type: 'bandpass', f: f * 3, q: 1.6 });
};
export const CITY_FX: FxTable = {
  // a hand along the edge of a roof: three tiles, one after the other
  swish: { gain: 1.1, gap: 0.05, build: ({ k, e, turn }) => {
    const p = 0.94 + turn(3) * 0.06;
    k.nz(e, { dur: 0.13, vol: 0.4, color: 'pink', type: 'bandpass', f: 700 * p, f1: 1900 * p, q: 1.2, attack: 0.05 });
    for (let i = 0; i < 3; i++) clack(k, e, 0.02 + i * 0.03, (820 + i * 110) * p, 0.3 + i * 0.07);
  } },
  // ... and the whole row
  sweep: { gain: 1.1, gap: 0.05, build: ({ k, e }) => {
    k.nz(e, { dur: 0.28, vol: 0.55, color: 'pink', type: 'bandpass', f: 420, f1: 1600, q: 1.1, attack: 0.11 });
    for (let i = 0; i < 7; i++) clack(k, e, 0.01 + i * 0.03, 700 + i * 85, 0.24 + 0.05 * Math.min(i, 4));
    k.tn(e, { dur: 0.3, f: 105, f1: 72, vol: 0.09, attack: 0.1 });
  } },
  hit: { gain: 0.45, gap: 0.03, build: (x) => { FX.hit!.build(x); away(x.k, x.e, 0.05, 3, 0.1); } },
  hitHeavy: { gain: 0.5, gap: 0.05, build: (x) => { FX.hitHeavy!.build(x); clack(x.k, x.e, 0.02, 620, 0.5); away(x.k, x.e, 0.07, 6, 0.13); } },
  // the chain runs out, faster and faster, and is there
  heave: { gain: 1, gap: 0.05, build: ({ k, e, turn }) => {
    const p = 1 + turn(3) * 0.04;
    let at = 0; for (let i = 0; i < 9; i++) { link(k, e, at, (560 + (i % 2) * 150 + i * 16) * p, 0.09 + i * 0.008); at += 0.036 - i * 0.0026; }
    k.nz(e, { dur: 0.3, vol: 0.8, color: 'pink', type: 'bandpass', f: 480, f1: 1400, q: 0.9, attack: 0.1 });
    k.tn(e, { dur: 0.26, f: 170, f1: 82, vol: 0.3, attack: 0.02 });
  } },
  // a foot through the snow on the tiles
  dodge: { gain: 1, gap: 0.05, build: ({ k, e }) => {
    k.nz(e, { dur: 0.2, vol: 0.8, color: 'pink', type: 'bandpass', f: 1500, f1: 800, q: 0.7, attack: 0.03 });
    k.nz(e, { at: 0.03, dur: 0.16, vol: 0.12, type: 'highpass', f: 4200, attack: 0.03 }); clack(k, e, 0.07, 760, 0.24);
  } },
};
