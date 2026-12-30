// The pets' own voices, made with the game's sound tools (Critters.ts asks
// here for any kind it doesn't know). One voice for each line; the forms of
// the fluffling's have three.

import type { Entity } from '../EntityManager';
import type { Kit } from '../audio/Guest';
import type { Ev } from '../audio/Synth';

type V = Pick<Kit, 'nz' | 'tn' | 'fm' | 'vox' | 'grains'> & { bubbles(e: Ev, n: number, spread: number, vol: number): void };

/** What a pet sounds like: its line's voice, or that of the monster it is. */
const LIKE: Record<string, string> = { lampwick: 'blaze', shellcrab: 'magma_cube', hornstove: 'hoglin', forge_guard: 'stone_guardian' };
export function voiceOf(e: Entity): string {
  const k = e.kind as string;
  return k === 'fluffling' && e.variant ? ['', 'fluffcat', 'clockwork_cat'][e.variant] : LIKE[k] ?? k;
}

/** level trims, measured: as loud as a cow */
const LOUD: Record<string, number> = { fluffcat: 2.3, clockwork_cat: 2.6, ash_fox: 2.1, whale_calf: 0.62, eaves_ray: 0.75, cog_owl: 0.75, cog_owl_ore: 1.3 };

const rand = (a: number, b: number): number => a + Math.random() * (b - a);

export function petVoice(a: V, e: Ev, kind: string, hurt: boolean, death: boolean, p: number, dl: number): boolean {
  const bad = hurt || death;
  e.out.gain.value *= LOUD[kind] ?? 1;
  switch (kind) {
    // an airy, falling whistle and a clink of roof tiles
    case 'eaves_ray':
      a.vox(e, { dur: (bad ? 0.35 : 0.75) * dl, vol: 0.17, type: 'triangle', pitch: bad ? [620 * p, 760 * p, 380 * p] : [430 * p, 590 * p, 540 * p, 360 * p], attack: 0.07, formants: [[[700, 520], 3, 1]], vib: [5, 30], breath: 0.35, direct: 0.35 });
      for (const [at, f] of [[0.04, 1720], [0.13, 2140]]) a.fm(e, { at: at + (bad ? 0 : 0.3), f: f * p, ratio: 1.47, index: 1.1, dur: 0.16, vol: 0.05 });
      return true;
    // a plop, bubbles, and one soft low string
    case 'ink_carp':
      a.tn(e, { dur: 0.16 * dl, f: 250 * p, f1: (bad ? 180 : 520) * p, vol: 0.3, attack: 0.006 });
      a.bubbles(e, bad ? 8 : 5, 0.35, 0.09);
      a.tn(e, { at: 0.1, dur: 0.9 * dl, f: (bad ? 146 : 196) * p, f1: (bad ? 130 : 194) * p, type: 'triangle', vol: 0.15, attack: 0.008, lp: 900 });
      a.tn(e, { at: 0.24, dur: 0.8 * dl, f: 294 * p, type: 'triangle', vol: bad ? 0 : 0.09, attack: 0.008, lp: 1100 });
      return true;
    // two wooden hoots over a ticking works
    case 'cog_owl':
      for (let i = 0; i < 4; i++) a.nz(e, { at: i * 0.12, dur: 0.02, vol: i % 2 ? 0.1 : 0.16, type: 'bandpass', f: i % 2 ? 3300 : 2500, q: 5 });
      a.vox(e, { dur: 0.2 * dl, vol: 0.2, type: 'triangle', pitch: [(bad ? 520 : 350) * p, 370 * p, 330 * p], attack: 0.03, formants: [[[420], 4, 1]], breath: 0.2, direct: 0.4 });
      if (!bad) a.vox(e, { at: 0.27, dur: 0.38, vol: 0.2, type: 'triangle', pitch: [330 * p, 355 * p, 300 * p], attack: 0.04, formants: [[[400], 4, 1]], breath: 0.2, direct: 0.4 });
      return true;
    // its bell, struck three times, and a hoot
    case 'cog_owl_call':
      for (let i = 0; i < 3; i++) {
        a.fm(e, { at: i * 0.42, f: 880, ratio: 2.76, index: 1.6, dur: 1.1, vol: 0.13 });
        a.fm(e, { at: i * 0.42, f: 440, ratio: 1.41, index: 0.8, dur: 1.4, vol: 0.1 });
      }
      a.vox(e, { at: 1.3, dur: 0.5, vol: 0.18, type: 'triangle', pitch: [350, 375, 300], attack: 0.04, formants: [[[420], 4, 1]], breath: 0.2, direct: 0.4 });
      return true;
    // ticks that run together, then a bright ping
    case 'cog_owl_ore':
      for (let i = 0; i < 6; i++) a.nz(e, { at: 0.34 * (1 - (1 - i / 6) ** 1.8), dur: 0.018, vol: 0.13, type: 'bandpass', f: 2900 + i * 200, q: 6 });
      for (const [at, f] of [[0.36, 1175], [0.46, 1760]]) a.fm(e, { at, f, ratio: 3.5, index: 0.7, dur: 0.75, vol: 0.09 });
      return true;
    // a squeak
    case 'fluffling':
      for (let i = 0; i < (bad ? 1 : 2); i++) a.vox(e, { at: i * 0.16, dur: 0.12 * dl, vol: 0.16, type: 'triangle', pitch: bad ? [1500 * p, 900 * p] : [900 * p, 1350 * p * (1 + i * 0.15), 1150 * p], attack: 0.015, formants: [[[1400], 2, 1]], direct: 0.45, breath: 0.15 });
      return true;
    // a small meow and a purr; the last one purrs on a spring
    case 'fluffcat': case 'clockwork_cat': {
      const c = kind === 'clockwork_cat', f = c ? 0.72 : 1;
      a.vox(e, { dur: (bad ? 0.28 : 0.45) * dl, vol: 0.18, pitch: bad ? [700 * p * f, 900 * p * f, 520 * p * f] : [520 * p * f, 680 * p * f, 560 * p * f, 430 * p * f], attack: 0.05, formants: [[[800, 1500, 900], 4, 1], [[2600], 6, 0.35]], ...(bad ? { rough: [45, 70] as [number, number] } : {}) });
      if (!bad) for (let i = 0; i < (c ? 12 : 8); i++) a.nz(e, { at: 0.42 + i * 0.045, dur: 0.035, vol: 0.14, color: 'brown', type: 'lowpass', f: 420 });
      if (c) for (let i = 0; i < 5; i++) a.nz(e, { at: 0.46 + i * 0.1, dur: 0.02, vol: 0.09, type: 'bandpass', f: 2700, q: 6 });
      return true;
    }
    // two blocks knocked together, and a hum that goes up at the end
    case 'blocklet':
      for (let i = 0; i < (bad ? 1 : 3); i++) { a.nz(e, { at: i * 0.11, dur: 0.03, vol: 0.2, type: 'bandpass', f: (1150 + i * 260) * p, q: 7 }); a.tn(e, { at: i * 0.11, dur: 0.09 * dl, f: (520 + i * 120) * p, f1: (430 + i * 110) * p, vol: 0.15, attack: 0.002 }); }
      a.vox(e, { at: bad ? 0.02 : 0.32, dur: 0.24 * dl, vol: 0.13, type: 'triangle', pitch: bad ? [640 * p, 420 * p] : [560 * p, 620 * p, 840 * p], attack: 0.03, formants: [[[900], 3, 1]], breath: 0.15, direct: 0.5 });
      return true;
    // a yip through embers
    case 'ash_fox':
      for (let i = 0; i < (bad ? 1 : 2); i++) a.vox(e, { at: i * 0.17, dur: 0.13 * dl, vol: 0.2, pitch: [620 * p, (bad ? 1250 : 940) * p, 560 * p], attack: 0.012, formants: [[[1000, 1300], 4, 1], [[2300], 6, 0.4]], rough: [38, 45], breath: 0.2 });
      a.nz(e, { at: 0.08, dur: 0.55 * dl, vol: 0.13, color: 'pink', type: 'highpass', f: 1800, curve: a.grains(14, 0.9) });
      return true;
    // a long low call that slides up and sinks again
    case 'whale_calf':
      a.vox(e, { dur: (bad ? 0.7 : 1.5) * dl, vol: 0.22, pitch: bad ? [230 * p, 330 * p, 150 * p] : [118 * p, 150 * p, 235 * p, 170 * p, 104 * p], attack: 0.18, formants: [[[300, 520, 280], 3, 1], [[900, 1300, 800], 5, 0.25]], vib: [4, 35], direct: 0.4 });
      a.tn(e, { at: 0.1, dur: 1.3 * dl, f: 59 * p, f1: 88 * p, vol: 0.2, attack: 0.25 });
      for (let i = 0; i < 3; i++) a.tn(e, { at: rand(0.3, 1.2) * dl, dur: 0.07, f: 170, f1: 420, vol: 0.09, attack: 0.004 });
      return true;
  }
  return false;
}
