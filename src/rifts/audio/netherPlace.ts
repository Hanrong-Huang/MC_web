// The air of the Nether's five places. Their beds cross over in about four
// seconds as you walk from one to the next; what happens far off belongs to the
// place you are in. Under all of it the lava, louder the higher it stands.

import type { Kit } from '../../engine/audio/Guest';
import type { Ev } from '../../engine/audio/Synth';
import { mtof } from '../../engine/audio/theory';
import { placeOf, rand, swing } from './far';
import type { Far } from './far';
import type { Fx, FxTable } from './fx';
import type { Now, Spot } from './theme';

const only = (s: Spot) => (now: Now): boolean => now.spot === s;
/** the pillars' notes, low to high: they sit on every chord of the piece but one */
const PILLARS = [62, 65, 67, 69, 72, 74, 77, 79];

/** glass, rung with a finger */
function ring(k: Kit, e: Ev, at: number, f: number, v: number, d: number): void {
  for (const [m, vv, dd] of [[1, 1, 1], [1.004, 0.6, 0.9], [2.32, 0.34, 0.5], [4.25, 0.16, 0.3], [6.63, 0.07, 0.18]]) k.tn(e, { at, dur: d * dd, f: f * m, vol: v * vv, attack: 0.002 });
}
/** a long throat, a very long way off */
function whale(k: Kit, e: Ev, at: number, d: number, f: number, v: number): void {
  k.vox(e, { at, dur: d, vol: v, pitch: [f, f * 1.5, f * 1.48, f * 1.32, f * 0.98], attack: d * 0.2, release: d * 0.45, vib: [3.1, 22], breath: 0.04, direct: 0.5, formants: [[[300, 520, 480, 330], 3, 1], [[760, 1100, 980, 700], 5, 0.5]] });
  k.tn(e, { at: at + d * 0.1, dur: d * 0.9, f: f * 3, f1: f * 2.96, vol: v * 0.12, attack: d * 0.3 });
}

export const FAR: Far[] = [
  // --- the glass waste
  { id: 'rings', every: [6, 15], vol: 0.28, lp: [2600, 6000], when: only('glass'), play: (k, e) => ring(k, e, 0, mtof(PILLARS[Math.random() * 8 | 0] + 12), 0.13, 2.6) },
  { id: 'crack', every: [9, 22], vol: 0.42, lp: [2800, 5600], when: only('glass'), play: (k, e) => {
    k.nz(e, { dur: 0.05, vol: 0.4, type: 'bandpass', f: 4200, q: 0.9 });
    for (let i = 0; i < 6; i++) k.tn(e, { at: 0.03 + i * rand(0.03, 0.12), dur: 0.12, f: rand(1700, 3900), vol: 0.05, attack: 0.001 });
  } },
  // --- the hearth wood
  { id: 'burst', every: [5, 13], vol: 0.38, lp: [1200, 2800], when: only('hearth'), play: (k, e) => {
    k.knock(e, 0, rand(230, 330), 0.7, 0.12);
    k.nz(e, { dur: 0.09, vol: 0.7, color: 'pink', type: 'bandpass', f: 1300, q: 0.8 });
    for (let i = 0; i < 5; i++) k.nz(e, { at: 0.05 + Math.random() * 0.5, dur: 0.02, vol: 0.26, type: 'bandpass', f: rand(1800, 3600), q: 1.2 });
  } },
  { id: 'sparks', every: [7, 18], vol: 0.4, lp: [3000, 6000], when: only('hearth'), play: (k, e) => k.nz(e, { dur: rand(1.4, 2.4), vol: 0.2, type: 'bandpass', f: 4200, f1: 1900, q: 0.8, curve: k.grains(26, 0.9, 1.1, 0.02) }) },
  // --- the moss sea
  { id: 'spore', every: [4, 11], vol: 0.42, lp: [2800, 6000], when: only('moss'), play: (k, e) => {
    const n = 2 + (Math.random() * 3 | 0);
    let at = 0;
    for (let i = 0; i < n; i++) { const f = rand(1100, 1900); k.tn(e, { at, dur: 0.05, f: 480, f1: 900, vol: 0.12, attack: 0.002 }); k.tn(e, { at: at + 0.04, dur: 0.12, f, f1: f * rand(1.1, 1.5), vol: 0.07, attack: 0.015 }); at += rand(0.14, 0.4); }
  } },
  { id: 'drip', every: [2.4, 7], vol: 0.45, lp: [2400, 5200], alone: false, when: only('moss'), play: (k, e) => { const f = rand(620, 1200); k.tn(e, { dur: 0.09, f, f1: f * 1.7, vol: 0.13, attack: 0.002 }); k.tn(e, { at: 0.12, dur: 0.05, f: f * 1.4, f1: f * 2, vol: 0.05, attack: 0.002 }); } },
  // --- the valley of bones
  { id: 'bones', every: [8, 20], vol: 0.5, lp: [1300, 2800], when: only('bone'), play: (k, e) => {
    let at = 0;
    for (let i = 0; i < 4 + (Math.random() * 4 | 0); i++) { k.knock(e, at, rand(420, 820), 0.42 * (1 - i * 0.1), 0.07); at += rand(0.06, 0.26); }
  } },
  { id: 'whale', every: [18, 40], vol: 0.3, lp: [500, 1000], when: (n) => n.spot === 'bone' || n.tide > 0.7, play: (k, e) => whale(k, e, 0, rand(2.6, 3.8), rand(82, 104), 0.6) },
  // --- the falls that go up
  { id: 'rocks', every: [8, 19], vol: 0.27, lp: [800, 1700], when: only('upflow'), play: (k, e) => {
    k.nz(e, { dur: 0.7, vol: 0.5, color: 'pink', type: 'bandpass', f: 320, f1: 900, q: 1.1, attack: 0.4 });
    const T = rand(1.1, 1.8); // (up, and you wait for it)
    k.nz(e, { at: T, dur: 0.4, vol: 1, color: 'pink', type: 'bandpass', f: 460, f1: 260, q: 0.8, attack: 0.008 });
    k.tn(e, { at: T, dur: 0.4, f: 110, f1: 52, vol: 0.5, attack: 0.005 });
    for (let i = 0; i < 4; i++) k.knock(e, T + 0.08 + i * rand(0.06, 0.16), rand(240, 420), 0.3, 0.08);
  } },
  // --- anywhere
  { id: 'belch', every: [9, 24], vol: 0.25, lp: [500, 1100], play: (k, e) => {
    const f = rand(90, 150);
    k.tn(e, { dur: 0.34, f, f1: f * 2.1, vol: 0.4, attack: 0.05 });
    k.nz(e, { at: 0.24, dur: 0.6, vol: 0.5, color: 'pink', type: 'bandpass', f: 620, f1: 280, q: 0.8, attack: 0.03 });
  } },
];

export const netherPlace = placeOf({
  far: FAR, names: ['netherLava', 'netherGlass', 'netherBreath', 'netherDrip', 'netherBone', 'netherFall'],
  beds(k, on, now, tc) {
    const t = k.ctx.currentTime, is = (s: Spot): number => (now.spot === s ? on : 0), slow = tc < 0.5 ? tc : 1.35; // (1.35 s: over in four)
    k.bed('netherLava', 'embers', 0.045 * on * (0.45 + 0.75 * now.tide) * (now.spot === 'moss' ? 0.5 : 1), { pan: 0.25 * Math.sin(t * 0.08), lp: 1100 + 1300 * now.tide, tc: slow }, 1.3);
    // wind over the mouths of ten thousand bottles
    k.bed('netherGlass', null, 0.045 * is('glass') * (0.7 + 0.3 * Math.sin(t * 0.23)), { pan: 0.3 * Math.sin(t * 0.1), tc: slow }, 1, (into, b) => {
      const src = k.loopSrc('white');
      for (const [f, q, v] of [[294, 40, 1], [440, 46, 0.9], [587, 50, 0.7], [880, 60, 0.45], [1319, 70, 0.25]]) {
        const bp = k.filt('bandpass', f, q), g = k.ctx.createGain();
        g.gain.value = v * 2.2;
        src.connect(bp).connect(g).connect(into);
        swing(k, b, rand(0.07, 0.19), v * 1.1, g.gain);
        b.nodes.push(bp, g);
      }
      b.srcs.push(src);
    });
    // the wood: in for three seconds and a bit, out for two and a half (nether/bellows.ts)
    k.bed('netherBreath', null, 0.11 * is('hearth'), { pan: -0.2, lp: 1600, tc: slow }, 1, (into, b) => {
      const src = k.loopSrc('pink', 0.7), bp = k.filt('bandpass', 420, 0.9), g = k.ctx.createGain();
      g.gain.value = 0.55;
      src.connect(bp).connect(g).connect(into);
      swing(k, b, 0.172, 0.45, g.gain);
      swing(k, b, 0.172, 170, bp.frequency);
      b.srcs.push(src);
      b.nodes.push(bp, g);
    });
    k.bed('netherDrip', 'cave', 0.075 * is('moss'), { pan: 0.2, lp: 3600, tc: slow }, 1.4);
    // a wind that has to find its way through ribs
    k.bed('netherBone', 'wind', 0.075 * is('bone') * (0.7 + 0.3 * Math.sin(t * 0.19)), { pan: 0.35 * Math.sin(t * 0.09), lp: 1000, tc: slow }, 1.4);
    k.bed('netherFall', null, 0.085 * is('upflow'), { pan: 0.3, lp: 1300, tc: slow }, 1, (into, b) => {
      const src = k.loopSrc('brown', 1.4), low = k.filt('bandpass', 170, 0.6), g = k.ctx.createGain();
      const wash = k.loopSrc('pink', 0.6), bp = k.filt('bandpass', 560, 0.8), wg = k.ctx.createGain();
      g.gain.value = 1.1; wg.gain.value = 0.42;
      src.connect(low).connect(g).connect(into);
      wash.connect(bp).connect(wg).connect(into);
      swing(k, b, 0.9, 0.3, g.gain);
      b.srcs.push(src, wash);
      b.nodes.push(low, g, bp, wg);
    });
  },
});

const note = (x: Fx): number => mtof(PILLARS[Math.min(7, x.step)]);
export const NETHER_FX: FxTable = {
  // something as long as a street, telling the others it is time
  tideCall: { gain: 0.8, gap: 4, build: ({ k, e }) => {
    whale(k, e, 0, 4.2, 73.4, 0.75);
    whale(k, e, 1.4, 3.6, 73.4, 0.24); // (the far wall)
    whale(k, e, 3.4, 4.4, 98, 0.46);
    k.nz(e, { dur: 6.5, vol: 0.4, color: 'pink', type: 'bandpass', f: 240, f1: 460, q: 0.8, attack: 3 });
    k.duck(0.45, 4, 2.5);
  } },
  pillar: { gain: 0.8, gap: 0.03, build: (x) => { const f = note(x); x.k.nz(x.e, { dur: 0.02, vol: 0.4, type: 'bandpass', f: 3400, q: 1 }); ring(x.k, x.e, 0, f, 0.24, 2.4); ring(x.k, x.e, 0.01, f * 2, 0.07, 1.2); } },
  hum: { gain: 0.6, build: (x) => { const f = note(x); for (const [m, v] of [[1, 0.2], [1.006, 0.13], [2, 0.04]]) x.k.tn(x.e, { dur: 1.1, f: f * m, vol: v, attack: 0.28 }); x.k.nz(x.e, { dur: 1, vol: 0.5, color: 'pink', type: 'bandpass', f, q: 18, attack: 0.3 }); } },
  crack: { gain: 0.7, gap: 0.08, build: ({ k, e }) => {
    k.nz(e, { dur: 0.05, vol: 0.9, type: 'bandpass', f: 3900, q: 0.8 });
    k.nz(e, { dur: 0.16, vol: 0.8, color: 'pink', type: 'bandpass', f: 1500, f1: 900, q: 0.8 });
    for (let i = 0; i < 9; i++) k.tn(e, { at: 0.02 + 0.5 * Math.pow(Math.random(), 1.4), dur: 0.14, f: rand(1300, 4200), vol: 0.1, attack: 0.001 });
  } },
};
