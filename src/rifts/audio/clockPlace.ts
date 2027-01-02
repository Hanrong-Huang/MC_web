// The air of a tower that has stopped, with a sea of lava round its foot: wheels
// that still want to turn, and what hangs and drips and settles in a hollow
// eighty blocks high. They answer to time as well: backwards they run backwards.

import { mtof } from '../../engine/audio/theory';
import { placeOf, rand, swing } from './far';
import type { Far } from './far';
import { FX, type FxTable } from './fx';
import { HOME } from './harmony';

export const FAR: Far[] = [
  // a chain, swinging in the middle of the shaft
  { id: 'chain', every: [6, 16], vol: 0.5, lp: [1900, 4200], play: (k, e) => {
    const n = 5 + (Math.random() * 6 | 0);
    let at = 0;
    for (let i = 0; i < n; i++) { const f = rand(1100, 1900); k.tn(e, { at, dur: 0.09, f, f1: f * 0.98, vol: 0.05, attack: 0.001 }); k.tn(e, { at, dur: 0.05, f: f * 2.3, vol: 0.02, attack: 0.001 }); at += rand(0.05, 0.16); }
  } },
  // lava against the wall, far down
  { id: 'lava', every: [7, 17], vol: 0.26, lp: [380, 760], play: (k, e) => {
    const d = rand(1.2, 2.2);
    k.nz(e, { dur: d, vol: 0.6, color: 'pink', type: 'bandpass', f: 260, f1: 420, q: 0.8, attack: d * 0.35 });
    k.tn(e, { at: d * 0.3, dur: 0.5, f: 92, f1: 58, vol: 0.4, attack: 0.05 });
    for (let i = 0; i < 3; i++) { const f = rand(130, 260); k.tn(e, { at: d * 0.4 + i * rand(0.1, 0.24), dur: 0.12, f, f1: f * 1.6, vol: 0.2, attack: 0.01 }); }
  } },
  // a wheel that gets one tooth further
  { id: 'tooth', every: [9, 22], vol: 0.4, lp: [1500, 3200], play: (k, e) => {
    k.creak(e, 0, 0.7, 40, 78, 0.09, 0.8);
    k.knock(e, 0.72, rand(260, 340), 0.5, 0.14);
    k.tn(e, { at: 0.72, dur: 0.6, f: rand(520, 640), vol: 0.05, attack: 0.002 });
  } },
  // a clock higher up that tries to strike, and has only half of it
  { id: 'half', every: [20, 46], vol: 0.27, lp: [1300, 2600], play: (k, e) => {
    const f = mtof(HOME + 24 + [0, 7, 12][Math.random() * 3 | 0]);
    k.creak(e, 0, 0.4, 90, 130, 0.05, 1.2);
    for (const [m, v, d] of [[1, 0.2, 2.2], [2.76, 0.09, 1.1], [5.4, 0.03, 0.5]]) k.tn(e, { at: 0.45, dur: d, f: f * m, vol: v, attack: 0.002 });
  } },
  // old beams
  { id: 'beam', every: [12, 30], vol: 0.5, lp: [900, 1900], play: (k, e) => { k.creak(e, 0, rand(0.6, 1.3), 34, 58, 0.11, 0.6); if (Math.random() < 0.5) k.knock(e, rand(1.3, 1.8), rand(170, 230), 0.3, 0.16); } },
  // dust let go from a ledge
  { id: 'dust', every: [10, 26], vol: 0.45, lp: [2400, 4600], play: (k, e) => {
    const d = rand(0.8, 1.6);
    k.nz(e, { dur: d, vol: 0.12, type: 'bandpass', f: 3100, f1: 1500, q: 0.7, attack: 0.1, curve: k.grains(30, 0.7, 0.9, 0.2) });
  } },
  // a small part drops, and you hear how high the tower is
  { id: 'cogfall', every: [24, 54], vol: 0.5, lp: [2200, 4200], play: (k, e) => {
    let at = 0;
    const f = rand(1500, 2300);
    for (let i = 0; i < 4; i++) { for (const [m, v] of [[1, 0.09], [2.7, 0.04]]) k.tn(e, { at, dur: 0.16, f: f * m * (1 - i * 0.04), vol: v * (1 - i * 0.2), attack: 0.001 }); at += [0.9, 0.55, 0.3, 0.2][i]; }
  } },
  // a spring somewhere lets out a little
  { id: 'spring', every: [16, 38], vol: 0.4, lp: [1700, 3400], play: (k, e) => {
    for (let i = 0; i < 7; i++) k.knock(e, 0.5 * Math.pow(i / 7, 1.6), 620 - i * 24, 0.2 * (1 - i / 9), 0.05);
    k.tn(e, { dur: 0.9, f: 410, f1: 250, vol: 0.06, attack: 0.01, type: 'triangle' });
  } },
];

export const clockPlace = placeOf({
  far: FAR, names: ['riftGears', 'riftLava', 'riftDraught'],
  beds(k, on, now, tc) {
    const t = k.ctx.currentTime, go = Math.abs(now.time); // the wheels go while time does
    k.bed('riftGears', null, 0.06 * on * (0.25 + 0.75 * go), { pan: 0.35 * Math.sin(t * 0.11), lp: 900 + 1900 * go, tc: Math.min(tc, 0.25) }, 1, (into, b) => {
      const src = k.loopSrc('pink', 0.6), bp = k.filt('bandpass', 430, 1.3), g = k.ctx.createGain();
      g.gain.value = 0.55;
      src.connect(bp).connect(g).connect(into);
      swing(k, b, 4, 0.4, g.gain, 'square'); // two teeth to the beat
      swing(k, b, 0.5, 0.16, g.gain);
      const o = k.ctx.createOscillator(), og = k.ctx.createGain();
      o.type = 'sawtooth'; o.frequency.value = 58; og.gain.value = 0.14;
      o.connect(og).connect(into); o.start();
      b.srcs.push(src, o);
      b.nodes.push(bp, g, og);
    });
    k.bed('riftLava', 'embers', 0.05 * on, { pan: -0.2 * Math.sin(t * 0.06), lp: 1500, tc }, 1.2);
    k.bed('riftDraught', 'wind', 0.026 * on * (0.6 + 0.4 * Math.sin(t * 0.17)), { lp: 1500, tc }, 1.5);
  },
  // the hands of the great face, moving once
  stir(k, e, near) {
    for (let i = 0; i < 3; i++) { k.knock(e, i * 0.62, 150 - i * 8, 0.9 + near * 0.4, 0.3); k.creak(e, i * 0.62 + 0.05, 0.4, 32, 52, 0.16, 0.5); }
    k.tn(e, { at: 1.24, dur: 2, f: 73, f1: 69, vol: 0.32, attack: 0.02, type: 'triangle' });
    k.tn(e, { at: 1.24, dur: 1.5, f: 294, vol: 0.12, attack: 0.02 });
  },
});

export const CLOCK_FX: FxTable = {
  // blows here go by the clock: into the air a tick, and a tock for the next
  swish: { gain: 1.1, gap: 0.05, build: ({ k, e, turn }) => {
    const v = turn(2) > 0 ? 1 : 0.74;
    k.knock(e, 0, 1500 * v, 0.55, 0.035); k.nz(e, { dur: 0.016, vol: 0.5, type: 'bandpass', f: 4300 * v, q: 2.2 });
    k.nz(e, { dur: 0.12, vol: 0.34, color: 'pink', type: 'bandpass', f: 1300, f1: 2100, q: 1.1, attack: 0.03 });
  } },
  // once round the dial
  sweep: { gain: 1.1, gap: 0.05, build: ({ k, e }) => {
    for (let i = 0; i < 4; i++) { const v = i % 2 ? 0.74 : 1; k.knock(e, i * 0.042, 1500 * v, 0.34 + i * 0.07, 0.03); k.nz(e, { at: i * 0.042, dur: 0.014, vol: 0.34, type: 'bandpass', f: 4300 * v, q: 2.2 }); }
    k.nz(e, { dur: 0.24, vol: 0.6, color: 'pink', type: 'bandpass', f: 800, f1: 1900, q: 1, attack: 0.08 });
  } },
  // it lands: the old blow under it, brass over it, and the tick it was caught on
  hit: { gain: 0.45, gap: 0.03, build: (x) => {
    FX.hit!.build(x);
    const { k, e, turn } = x, p = 1 + turn(3) * 0.03;
    for (const [m, v, d] of [[1, 0.16, 0.2], [2.76, 0.12, 0.13], [5.4, 0.06, 0.07]]) k.tn(e, { dur: d, f: 760 * p * m, vol: v, attack: 0.001 });
    k.knock(e, 0.085, 1250, 0.42, 0.03);
  } },
  hitHeavy: { gain: 0.5, gap: 0.05, build: (x) => {
    FX.hitHeavy!.build(x);
    const { k, e } = x;
    for (const [m, v, d] of [[1, 0.2, 0.5], [2.41, 0.13, 0.34], [3.9, 0.07, 0.2]]) k.tn(e, { dur: d, f: 520 * m, vol: v, attack: 0.001 });
    k.knock(e, 0.11, 1250, 0.5, 0.03); k.knock(e, 0.16, 930, 0.4, 0.03);
  } },
  // the spring is wound, a tooth at a time, and runs off
  ratchet: { gain: 0.9, gap: 0.02, build: ({ k, e, step }) => {
    const f = 620 * Math.pow(2, step / 12); k.knock(e, 0, f, 0.5, 0.03); k.nz(e, { dur: 0.012, vol: 0.45, type: 'bandpass', f: f * 4.2, q: 2 });
  } },
  heave: { gain: 1.15, gap: 0.05, build: ({ k, e }) => {
    for (let i = 0; i < 7; i++) k.knock(e, 0.012 * i + 0.003 * i * i, 1500 - i * 130, 0.42, 0.026);
    k.nz(e, { dur: 0.3, vol: 0.9, color: 'pink', type: 'bandpass', f: 520, f1: 1500, q: 0.9, attack: 0.09 });
    k.tn(e, { dur: 0.24, f: 190, f1: 90, vol: 0.28, attack: 0.02 });
  } },
  dodge: { gain: 1, gap: 0.05, build: ({ k, e }) => {
    k.knock(e, 0, 1100, 0.34, 0.03); k.knock(e, 0.06, 1480, 0.28, 0.03);
    k.nz(e, { dur: 0.18, vol: 0.55, color: 'pink', type: 'bandpass', f: 900, f1: 1700, q: 1, attack: 0.04 });
  } },
  // time takes hold: a wheel bites, and everything leans forward
  turnOn: { gain: 0.7, gap: 0.25, build: ({ k, e, key }) => {
    k.knock(e, 0, 520, 0.8, 0.08);
    k.nz(e, { dur: 0.32, vol: 0.5, color: 'pink', type: 'bandpass', f: 420, f1: 1700, q: 1.4, attack: 0.05 });
    [12, 19, 24].forEach((o, i) => k.tn(e, { at: i * 0.06, dur: 0.5, f: mtof(key + o), vol: 0.12, attack: 0.004 }));
  } },
  // the same, taken up again from its end
  turnBack: { gain: 0.75, gap: 0.25, build: ({ k, e, key }) => {
    [24, 19, 12].forEach((o, i) => k.tn(e, { at: i * 0.06, dur: 0.34, f: mtof(key + o), vol: 0.15, attack: 0.3 }));
    k.nz(e, { dur: 0.4, vol: 0.55, color: 'pink', type: 'bandpass', f: 1800, f1: 380, q: 1.6, attack: 0.34 });
    k.knock(e, 0.4, 430, 0.8, 0.08);
  } },
  hour: { gain: 0.8, gap: 0.4, build: (x) => {
    const { k, e, key } = x, f = mtof(key + 12);
    for (const [m, v, d] of [[0.5, 0.2, 4], [1, 0.26, 3.6], [1.2, 0.12, 2.4], [2, 0.18, 2], [2.99, 0.08, 1.2], [4.2, 0.05, 0.7]]) k.tn(e, { dur: d, f: f * m, vol: v, attack: 0.002 });
    k.knock(e, 0, 330, 0.5, 0.1);
  } },
  // one of them went into the wheels
  cog: { gain: 0.85, gap: 0.15, build: ({ k, e }) => {
    for (let i = 0; i < 5; i++) { const at = i * 0.07; k.knock(e, at, 300 + i * 30, 0.7, 0.08); k.nz(e, { at, dur: 0.05, vol: 0.7, type: 'bandpass', f: 1900, q: 1 }); }
    k.creak(e, 0, 0.42, 70, 34, 0.4, 0.7);
    k.nz(e, { at: 0.32, dur: 0.3, vol: 1.7, color: 'pink', type: 'bandpass', f: 720, f1: 380, q: 0.8, attack: 0.01 });
    k.tn(e, { at: 0.32, dur: 0.3, f: 130, f1: 52, vol: 0.5, attack: 0.004 });
  } },
};
