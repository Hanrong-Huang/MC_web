// The effects of the rifts. Each is layered the same way: the touch (a click of
// noise), what it is made of, a low push, and a ring in the key of the music.
// Phone speakers play nothing under about 300 Hz, so every heavy sound also has
// a body between 300 and 900.
//
// Those of the bosses are in fxBoss.ts; what only one rift needs is with its theme.

import type { Kit } from '../../engine/audio/Guest';
import type { Ev } from '../../engine/audio/Synth';
import { mtof } from '../../engine/audio/theory';

export type RiftSfx =
  | 'swish' | 'sweep' | 'hit' | 'hitHeavy' | 'dive' | 'slam' | 'flip' | 'flipBack' | 'flipDud' | 'camp' | 'retry' | 'beaten'
  | 'warn' | 'block' | 'gate' | 'title'
  | BossSfx
  // the player's own moves, and the courtyard going round (clips.ts: what stands in for them)
  | 'dodge' | 'close' | 'heave' | 'break' | 'turnOver'
  // what a blow meets (beside `hit`), a charged one that lands, a counter; the door behind you when a boss waits
  | 'hitWood' | 'hitTile' | 'hitMetal' | 'charged' | 'counter' | 'bossGate'
  // the great clock's hand goes round; a stroke of the brush; a spring let go; a wooden block comes down
  | 'hand' | 'brush' | 'spring' | 'topple'
  // the ink scroll: a throw of ink, colour washed away, the last dot of the eye
  | 'splash' | 'wash' | 'dot'
  // the clocktower: time takes hold (forwards, backwards), the hour, a wheel that has caught something
  | 'turnOn' | 'turnBack' | 'hour' | 'cog' | 'ratchet'
  // time stands still: a clock runs down, the blow its last tick stops with, a tick in the silence, glass under strain, and it goes
  | 'freeze' | 'stopped' | 'still' | 'strain' | 'shatter'
  // the giant's room: small, big again, a wheel knocked out of the cat
  | 'shrink' | 'grow' | 'cogOut'
  // the Nether: the call before the tide, a glass pillar's own note, the wind humming one, glass going
  | 'tideCall' | 'pillar' | 'hum' | 'crack';
/** What announces a big attack, and what it is made of. WARN_SECS (fxBoss.ts) says how long before the blow. */
export type BossSfx = 'warnTiles' | 'warnSweep' | 'warnRoll' | 'warnBreath' | 'warnTear' | 'warnWind' | 'warnPurr'
  | 'bell' | 'count' | 'roar' | 'impact' | 'fall' | 'seal' | 'heart';

/** What an effect is built with: its event, where on the stage it is (for the
 *  recorded layers beside it), and `step`, how many hits in a row this is. */
export interface Fx { k: Kit; e: Ev; out: AudioNode; vol: number; pan: number; lp: number; /** (for `heart`: ms between its two blows) */ step: number; key: number; /** ±, never the same twice */ turn(n: number): number }

export interface FxDef { gain: number; gap?: number; build(x: Fx): void }
export type FxTable = Partial<Record<RiftSfx, FxDef>>;

/** the ticks a clock runs down with, seconds from the key; the last one stops dead */
export const TICKS = [0.1, 0.19, 0.3, 0.44, 0.62, 0.84, 1.12] as const;
const FIVE = [0, 3, 5, 7, 10]; // the five notes that sit on every chord (harmony.ts), over the tonic
/** the nth step of the ladder, in Hz */
const rung = (key: number, n: number): number => mtof(key + 12 + FIVE[n % 5] + 12 * Math.floor(n / 5));
const vary = (): number => 0.97 + Math.random() * 0.06;

export function drum(x: Fx, file: string, at: number, vel: number, o: { rate?: number; lp?: number; hold?: number; rel?: number } = {}): void {
  x.k.strike(file, 'drums', x.e.t + at, vel * x.vol, x.out, { pan: x.pan, ...o, lp: Math.min(o.lp ?? 9000, x.lp) });
}

/** Pottery breaking up: a handful of short clinks, each its own pitch. */
export function shards(x: Fx, at: number, n: number, spread: number, vol: number, low = 900, high = 2600): void {
  for (let i = 0; i < n; i++) {
    const f = low + Math.random() * (high - low), t = at + spread * Math.pow((i + Math.random()) / n, 1.5);
    x.k.tn(x.e, { at: t, dur: 0.05 + Math.random() * 0.05, f, f1: f * 0.94, vol: vol * (0.4 + Math.random() * 0.6) * (1 - i / (n * 1.4)), attack: 0.001 });
    if (i % 2) x.k.nz(x.e, { at: t, dur: 0.018, vol: vol * 0.8, type: 'bandpass', f: f * 1.7, q: 1.4 });
  }
}

export const FX: FxTable = {
  // (until their recordings are there)
  freeze: { gain: 1, build: ({ k, e }) => {
    k.nz(e, { dur: 0.1, vol: 0.5, type: 'bandpass', f: 400, f1: 4200, q: 1.4, attack: 0.09 });
    for (const q of [293.7, 440, 587.3]) k.tn(e, { at: 0.1, dur: 1, f: q, f1: q / 4, vol: 0.11, attack: 0.01 });
    k.nz(e, { at: 0.1, dur: 1, vol: 0.8, type: 'bandpass', f: 4800, f1: 220, q: 2, attack: 0.05 });
    TICKS.slice(0, -1).forEach((at, i) => { k.knock(e, at, 1250 - i * 130, 0.5 + i * 0.1, 0.05 + i * 0.012); k.tn(e, { at, dur: 0.06 + i * 0.02, f: 200, f1: 95, vol: i * 0.07, attack: 0.002 }); });
  } },
  stopped: { gain: 1.3, build: ({ k, e }) => { k.tn(e, { dur: 1, f: 62, f1: 36, vol: 0.8, attack: 0.003 }); k.tn(e, { dur: 0.6, f: 230, f1: 108, vol: 0.6, attack: 0.002 }); k.tn(e, { dur: 0.35, f: 420, f1: 216, vol: 0.3, attack: 0.002, type: 'triangle' }); k.nz(e, { dur: 0.22, vol: 1.2, color: 'pink', type: 'bandpass', f: 300, q: 0.7 }); k.knock(e, 0, 430, 0.8, 0.09); } },
  still: { gain: 0.8, build: ({ k, e, step }) => { const f = step % 2 ? 1180 : 1560; k.knock(e, 0, f, 0.5, 0.05); k.nz(e, { dur: 0.016, vol: 0.45, type: 'bandpass', f: f * 2.8, q: 2 }); k.tn(e, { dur: 0.5, f: f * 0.5, vol: 0.05, attack: 0.002 }); } },
  strain: { gain: 0.5, build: ({ k, e }) => { for (const at of [0, 0.07, 0.11]) { k.nz(e, { at, dur: 0.012, vol: 0.5, type: 'highpass', f: 3000 }); k.tn(e, { at, dur: 0.04, f: 2100 + at * 6000, vol: 0.1, attack: 0.001 }); } } },
  shatter: { gain: 1.2, build: ({ k, e }) => {
    k.tn(e, { dur: 1.1, f: 70, f1: 34, vol: 0.8, attack: 0.003 }); k.tn(e, { dur: 0.6, f: 230, f1: 108, vol: 0.5, attack: 0.002 });
    k.nz(e, { dur: 0.4, vol: 1.5, type: 'highpass', f: 2200 }); k.nz(e, { dur: 0.2, vol: 1.2, type: 'bandpass', f: 1600, q: 0.8 });
    for (let i = 0; i < 16; i++) k.tn(e, { at: 0.02 + Math.random() ** 2 * 1.1, dur: 0.1 + Math.random() * 0.2, f: 1800 + Math.random() * 5200, vol: 0.09, attack: 0.001 });
  } },
  // a blade through the air: up, and away
  swish: { gain: 1.4, gap: 0.05, build: ({ k, e, turn }) => {
    const v = turn(4), p = 0.86 + v * 0.09;
    k.nz(e, { dur: 0.11, vol: 0.42, color: 'pink', type: 'bandpass', f: 620 * p, f1: 2500 * p, q: 1.3, attack: 0.07 });
    k.nz(e, { at: 0.075, dur: 0.13, vol: 0.36, color: 'pink', type: 'bandpass', f: 2500 * p, f1: 800 * p, q: 1.1, attack: 0.012 });
    k.nz(e, { at: 0.03, dur: 0.12, vol: 0.05, type: 'highpass', f: 4200, attack: 0.05 });
  } },
  // the third one, wide and heavy
  sweep: { gain: 1.25, gap: 0.05, build: ({ k, e, turn }) => {
    const p = 0.9 + turn(3) * 0.09;
    k.nz(e, { dur: 0.2, vol: 0.46, color: 'pink', type: 'bandpass', f: 320 * p, f1: 1700 * p, q: 1.2, attack: 0.13 });
    k.nz(e, { at: 0.14, dur: 0.24, vol: 0.42, color: 'pink', type: 'bandpass', f: 1700 * p, f1: 380 * p, q: 1, attack: 0.02 });
    k.tn(e, { dur: 0.32, f: 105 * p, f1: 72, vol: 0.09, attack: 0.12 });
  } },
  hit: { gain: 0.45, gap: 0.03, build: (x) => {
    const { k, e, key, step } = x, v = x.turn(4), p = vary() * (0.94 + v * 0.04), f = rung(key, Math.min(step, 10));
    k.nz(e, { dur: 0.028, vol: 0.6, type: 'bandpass', f: 2500 * p, q: 1.1 });
    k.nz(e, { dur: 0.1, vol: 1.9, color: 'pink', type: 'bandpass', f: (900 + v * 100) * p, f1: 520, q: 0.8 });
    k.tn(e, { dur: 0.09, f: 560 * p, f1: 400 * p, vol: 0.42, attack: 0.001 });
    k.tn(e, { dur: 0.1, f: 175 * p, f1: 78, vol: 0.32, attack: 0.002 });
    k.tn(e, { dur: 0.26, f, vol: 0.22, attack: 0.002 });
    k.tn(e, { dur: 0.12, f: f * 2.76, vol: 0.045, attack: 0.001 });
  } },
  hitHeavy: { gain: 0.5, gap: 0.05, build: (x) => {
    const { k, e, key, step } = x, v = x.turn(3), p = vary() * (0.94 + v * 0.05), f = rung(key, Math.min(step, 10));
    k.nz(e, { dur: 0.035, vol: 0.7, type: 'bandpass', f: 2900 * p, q: 0.9 });
    k.nz(e, { at: 0.004, dur: 0.17, vol: 2.4, attack: 0.006, color: 'pink', type: 'bandpass', f: (820 + v * 90) * p, f1: 420, q: 0.7 });
    k.tn(e, { dur: 0.13, f: 520 * p, f1: 310, vol: 0.6, attack: 0.001, type: 'triangle' });
    k.tn(e, { dur: 0.24, f: 135 * p, f1: 46, glide: 0.14, vol: 0.38, attack: 0.006 });
    k.tn(e, { at: 0.012, dur: 0.42, f, vol: 0.17, attack: 0.002 });
    k.tn(e, { at: 0.012, dur: 0.36, f: f * 1.5, vol: 0.09, attack: 0.002 });
    k.tn(e, { at: 0.012, dur: 0.16, f: f * 2.76, vol: 0.04, attack: 0.001 });
    shards(x, 0.03, 4, 0.16, 0.1);
    drum(x, 'taiko2', 0, 0.3, { rate: 0.9 + v * 0.07, lp: 2600, hold: 0.3, rel: 0.3 });
    k.duck(0.22 * x.vol, 0.09, 0.45);
  } },
  // falling to strike: the air rushes in, everything else draws its breath
  dive: { gain: 0.95, gap: 0.1, build: ({ k, e, vol }) => {
    k.nz(e, { dur: 0.4, vol: 0.44, color: 'pink', type: 'bandpass', f: 480, f1: 2300, q: 1.5, attack: 0.3 });
    k.nz(e, { dur: 0.4, vol: 0.1, type: 'highpass', f: 3600, attack: 0.33 });
    k.tn(e, { dur: 0.42, f: 720, f1: 190, vol: 0.075, attack: 0.16 });
    k.duck(0.62 * vol, 0.2, 0.35);
  } },
  // a stone floor taking all of you: short, and as big as the street
  slam: { gain: 0.85, gap: 0.1, build: (x) => {
    const { k, e } = x, v = x.turn(3), p = vary() * (0.95 + v * 0.04);
    k.nz(e, { dur: 0.05, vol: 0.6, type: 'bandpass', f: 1900 * p, q: 0.7 });                                  // the crack
    k.nz(e, { dur: 0.3, vol: 3.6, attack: 0.008, color: 'pink', type: 'bandpass', f: 760 * p, f1: 380, q: 0.7 });              // the stone
    k.tn(e, { dur: 0.22, f: 480 * p, f1: 300, vol: 0.85, attack: 0.004, type: 'triangle' });                       // what a phone hears of the drop
    k.tn(e, { dur: 0.5, f: 118 * p, f1: 33, glide: 0.26, vol: 0.55, attack: 0.012 });                              // the drop
    k.nz(e, { at: 0.01, dur: 0.5, vol: 0.5, color: 'brown', type: 'lowpass', f: 240 });
    shards(x, 0.05, 9, 0.42, 0.24, 700, 2300);                                                                  // tiles jumping
    k.nz(e, { at: 0.08, dur: 0.5, vol: 0.34, color: 'pink', type: 'bandpass', f: 1500, f1: 700, q: 0.6, attack: 0.06 }); // dust
    drum(x, 'bd2', 0.006, 0.42, { rate: 0.82, lp: 1500, hold: 0.45, rel: 0.4 });
    drum(x, 'taiko3', 0.004, 0.36, { rate: 0.8 + v * 0.05, lp: 3000, hold: 0.35, rel: 0.35 });
    k.duck(0.55 * x.vol, 0.2, 0.7);
  } },
  // The world turning over, in the third of a second it takes: a breath in, a low
  // swing, and a bell played backwards that arrives as you do. Turning back is the
  // same thing the other way round: the bell first, and the breath let go.
  flip: { gain: 0.9, gap: 0.08, build: ({ k, e, key }) => {
    const f = mtof(key + 19), T = 0.35;
    k.nz(e, { dur: T + 0.05, vol: 0.65, color: 'pink', type: 'bandpass', f: 380, f1: 1700, q: 1.1, attack: T * 0.85 });
    k.tn(e, { dur: T + 0.2, f: 74, f1: 148, glide: T, vol: 0.3, attack: T * 0.55 });
    k.tn(e, { dur: T + 0.1, f: 220, f1: 494, glide: T, vol: 0.2, attack: T * 0.6, type: 'triangle' });
    for (const [m, v] of [[1, 0.24], [2.76, 0.11], [5.4, 0.035]]) k.tn(e, { dur: T + 0.03, f: f * m, vol: v, attack: T });
    k.tn(e, { at: T, dur: 1, f: f * 1.4983, vol: 0.13, attack: 0.004 });
    k.tn(e, { at: T, dur: 0.5, f: f * 2.9966, vol: 0.035, attack: 0.003 });
    k.duck(0.25, 0.3, 0.6);
  } },
  flipBack: { gain: 0.9, gap: 0.08, build: ({ k, e, key }) => {
    const f = mtof(key + 19), T = 0.35;
    for (const [m, v, d] of [[1.4983, 0.22, 0.9], [4.13, 0.07, 0.4], [1, 0.09, 1.2]]) k.tn(e, { dur: d, f: f * m, vol: v, attack: 0.003 });
    k.nz(e, { dur: T + 0.12, vol: 0.65, color: 'pink', type: 'bandpass', f: 1800, f1: 340, q: 1.1, attack: 0.05 });
    k.tn(e, { dur: T + 0.2, f: 160, f1: 66, glide: T, vol: 0.32, attack: 0.05 });
    k.tn(e, { dur: T + 0.1, f: 494, f1: 220, glide: T, vol: 0.2, attack: 0.04, type: 'triangle' });
    k.tn(e, { at: T * 0.9, dur: 0.14, f: 98, f1: 60, vol: 0.4, attack: 0.006 });
    k.duck(0.25, 0.3, 0.6);
  } },
  // no turn left: the breath catches, a dull wooden knock
  flipDud: { gain: 0.6, gap: 0.16, build: ({ k, e }) => {
    k.nz(e, { dur: 0.09, vol: 0.3, color: 'pink', type: 'bandpass', f: 520, f1: 900, q: 1.2, attack: 0.06 });
    k.knock(e, 0.07, 310, 0.7, 0.1);
    k.knock(e, 0.17, 262, 0.55, 0.12);
  } },
  // a camp: the lantern catches, and the harp says so
  camp: { gain: 0.95, gap: 1, build: (x) => {
    const { k, e, key } = x;
    k.nz(e, { dur: 0.55, vol: 0.4, color: 'pink', type: 'bandpass', f: 320, f1: 1100, q: 0.8, attack: 0.16 });
    k.nz(e, { at: 0.12, dur: 0.5, vol: 0.1, type: 'bandpass', f: 2600, q: 0.8, curve: k.grains(9, 0.9) });
    [0, 7, 14, 17, 21, 26].forEach((o, i) => {
      const f = mtof(key + 12 + o), at = 0.16 + i * 0.11;
      k.tn(e, { at, dur: 1.5 - i * 0.08, f, vol: 0.13, attack: 0.004 });
      k.tn(e, { at, dur: 0.4, f: f * 2, vol: 0.045, attack: 0.002 });
      k.tn(e, { at, dur: 0.12, f: f * 3.01, vol: 0.022, attack: 0.001 });
    });
    for (const o of [0, 7, 12]) k.tn(e, { at: 0.2, dur: 1.9, f: mtof(key + o), vol: 0.07, attack: 0.35, type: 'triangle', lp: 900 });
    k.duck(0.4, 1, 1.4);
  } },
  // falling out of it: everything runs down, and the street goes quiet
  retry: { gain: 0.9, gap: 0.5, build: ({ k, e, key }) => {
    for (const [o, v] of [[24, 0.2], [27, 0.15], [31, 0.13]]) k.tn(e, { dur: 1, f: mtof(key + o), f1: mtof(key + o - 13), glide: 0.9, vol: v, attack: 0.02, type: 'triangle', lp: 2400 });
    k.tn(e, { dur: 0.7, f: 120, f1: 40, vol: 0.4, attack: 0.01 });
    k.nz(e, { dur: 0.8, vol: 0.42, color: 'pink', type: 'bandpass', f: 1900, f1: 320, q: 0.8, attack: 0.05 });
    k.duck(0.5, 0.4, 1.2);
  } },
  // one less of them: it goes to pieces, on a note
  beaten: { gain: 0.85, gap: 0.04, build: (x) => {
    const { k, e, key } = x, f = mtof(key + 24 + FIVE[x.turn(5)]);
    k.nz(e, { dur: 0.05, vol: 0.5, type: 'bandpass', f: 1700, q: 0.9 });
    k.nz(e, { dur: 0.3, vol: 1.3, color: 'pink', type: 'bandpass', f: 1300, f1: 520, q: 0.7, attack: 0.01 });
    k.tn(e, { dur: 0.13, f: 260, f1: 110, vol: 0.45, attack: 0.002 });
    shards(x, 0.02, 8, 0.32, 0.17, 1000, 3000);
    k.tn(e, { at: 0.03, dur: 0.6, f, vol: 0.14, attack: 0.003 });
    k.tn(e, { at: 0.1, dur: 0.7, f: f * 1.4983, vol: 0.1, attack: 0.003 });
  } },
  // it is about to strike: two quick taps and a rising edge, right in the ear's best range
  warn: { gain: 1.5, gap: 0.12, build: ({ k, e, turn }) => {
    const p = [0.96, 1, 1.05][turn(3)];
    [0, 0.085].forEach((at, i) => {
      k.tn(e, { at, dur: 0.07, f: (1180 + i * 260) * p, f1: (1130 + i * 260) * p, vol: 0.32, attack: 0.001 });
      k.tn(e, { at, dur: 0.05, f: (590 + i * 130) * p, vol: 0.24, attack: 0.001, type: 'triangle' });
      k.nz(e, { at, dur: 0.02, vol: 0.4, type: 'bandpass', f: 2700 * p, q: 1.4 });
    });
    k.nz(e, { at: 0.12, dur: 0.3, vol: 0.9, color: 'pink', type: 'bandpass', f: 900 * p, f1: 2900 * p, q: 3, attack: 0.24 });
    k.tn(e, { at: 0.12, dur: 0.3, f: 740 * p, f1: 1480 * p, vol: 0.15, attack: 0.22, type: 'triangle' });
  } },
  // off its shell: hard, bright, and nothing low, so it plainly did no harm
  block: { gain: 0.55, gap: 0.05, build: ({ k, e, turn }) => {
    const p = 0.92 + turn(4) * 0.05;
    k.nz(e, { dur: 0.02, vol: 0.7, type: 'highpass', f: 2600 });
    for (const [m, v, d] of [[1, 0.26, 0.24], [1.52, 0.17, 0.2], [2.71, 0.12, 0.14], [4.3, 0.05, 0.08]]) k.tn(e, { dur: d, f: 830 * m * p, f1: 815 * m * p, vol: v, attack: 0.001 });
    k.nz(e, { at: 0.02, dur: 0.12, vol: 0.2, type: 'bandpass', f: 3400 * p, q: 2, curve: k.grains(5, 0.95) });
  } },
  // a city gate: the chain runs, the wood groans, it falls to
  gate: { gain: 0.9, gap: 0.4, build: (x) => {
    const { k, e } = x;
    for (let i = 0; i < 11; i++) {
      const at = i * 0.062 + Math.random() * 0.012, f = 1500 + (i % 3) * 330 + Math.random() * 160;
      k.tn(e, { at, dur: 0.05, f, vol: 0.075, attack: 0.001 });
      k.nz(e, { at, dur: 0.022, vol: 0.2, type: 'bandpass', f: 3100, q: 1.3 });
    }
    k.creak(e, 0.1, 0.75, 44, 66, 0.3, 0.7);
    k.nz(e, { dur: 0.85, vol: 0.3, color: 'brown', type: 'bandpass', f: 190, f1: 330, q: 0.8, attack: 0.3 });
    const T = 0.86;
    k.nz(e, { at: T, dur: 0.22, vol: 3, color: 'pink', type: 'bandpass', f: 700, f1: 400, q: 0.7 });
    k.tn(e, { at: T, dur: 0.42, f: 100, f1: 38, glide: 0.2, vol: 0.5, attack: 0.006 });
    k.knock(e, T, 330, 1.1, 0.2);
    k.knock(e, T + 0.13, 290, 0.5, 0.16);
    drum(x, 'bd2', T, 0.75, { rate: 0.8, lp: 1300, hold: 0.6, rel: 0.5 });
    k.duck(0.35 * x.vol, 1, 0.8);
  } },
  // the first sound of the place: a gong far below, and a fifth opening over it
  title: { gain: 0.6, gap: 1, build: (x) => {
    const { k, e, key } = x;
    k.tn(e, { dur: 3.6, f: mtof(key - 12), vol: 0.2, attack: 0.05 });
    k.tn(e, { dur: 3, f: mtof(key), vol: 0.22, attack: 0.08, type: 'triangle', lp: 700 });
    k.nz(e, { dur: 2.6, vol: 0.3, color: 'pink', type: 'bandpass', f: 260, f1: 900, q: 0.7, attack: 1.1 });
    [[12, 0.1, 0.26], [19, 0.55, 0.24], [24, 1.05, 0.2]].forEach(([o, at, v]) => {
      k.tn(e, { at, dur: 2.6, f: mtof(key + o), vol: v, attack: 0.02 });
      k.tn(e, { at, dur: 1.2, f: mtof(key + o) * 2.76, vol: v * 0.22, attack: 0.004 });
    });
    k.strike('gong', 'metal', e.t, 0.35 * x.vol, x.out, { rate: 0.75, lp: 1800, hold: 2.4, rel: 1.8 });
  } },
};
