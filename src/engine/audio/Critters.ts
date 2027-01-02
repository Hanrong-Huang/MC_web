// Voices of the creatures added beside the original cast. Called from
// MobVoices.mobSound for any kind it doesn't know itself; a name nobody knows
// makes no sound at all.

import { Instruments } from './Instruments';
import { Ev, chance, rand } from './Synth';
import { petVoice } from '../pets/voice';

/** level trims from offline measurements: everyone speaks about as loud as a cow */
const TRIM: Record<string, number> = {
  rabbit: 3, hedgehog: 2.2, bat: 1.5, turtle: 1.6, duck: 1.6, penguin: 1.4, panda: 1.4, bee: 1.3, stray: 1.5, parrot: 1.2, frog: 1.2,
  squid: 0.75, glow_squid: 0.75, jellyfish: 0.75, stone_guardian: 0.5, guardian: 0.5, golem: 0.5, stone_golem: 0.5,
};

export abstract class Critters extends Instruments {
  /** Water moving off a body: a soft swish with a few bubbles. */
  private swish(e: Ev, vol: number, size: number, n: number): void {
    this.nz(e, { dur: 0.18 + size * 0.2, vol, color: 'pink', type: 'bandpass', f: 900 - size * 400, f1: 1500 - size * 500, q: 0.8, attack: 0.05 });
    this.bubbles(e, n, 0.3, vol * 0.35);
  }

  /** One voice. `p` pitch factor and `dl` length factor already carry the
   *  hurt / death colouring. Returns false for an unknown kind. */
  protected critterVoice(e: Ev, kind: string, hurt: boolean, death: boolean, p: number, dl: number): boolean {
    const bad = hurt || death;
    e.out.gain.value *= (TRIM[kind] ?? 1) * (kind === 'dolphin' && hurt ? 2.2 : (kind === 'hedgehog' || kind === 'rabbit') && bad ? 0.5 : 1);
    switch (kind) {
      // ---- in the water ----
      case 'cod': case 'salmon': case 'tropical_fish': {
        const s = kind === 'salmon' ? 0.7 : kind === 'cod' ? 0.45 : 0.15;
        this.swish(e, bad ? 0.34 : 0.2, s, bad ? 4 : 2);
        if (bad) for (let i = 0; i < 3; i++) this.nz(e, { at: 0.05 + i * 0.09, dur: 0.05, vol: 0.3, color: 'pink', type: 'lowpass', f: 900 - s * 300 }); // flapping
        break;
      }
      case 'squid': case 'glow_squid': {
        this.nz(e, { dur: 0.42 * dl, vol: 0.4, color: 'brown', type: 'lowpass', f: 700 * p, f1: 240, attack: 0.05 });
        this.tn(e, { dur: 0.3 * dl, f: 190 * p, f1: 95 * p, vol: 0.14, attack: 0.04 });
        this.bubbles(e, bad ? 7 : 3, 0.4, 0.05);
        if (kind === 'glow_squid') for (const [at, f] of [[0.05, 1318], [0.18, 1760], [0.34, 1568]]) this.fm(e, { at, f: f * p, ratio: 2.76, index: 0.35, dur: 0.7, vol: 0.022 });
        break;
      }
      case 'dolphin': {
        if (bad) this.vox(e, { dur: 0.35 * dl, vol: 0.15, pitch: [1900 * p, 2500 * p, 1300 * p], type: 'triangle', formants: [[[1900, 1500], 3, 1]], rough: [48, 90], breath: 0.1 });
        else {
          // a creaky run of clicks, then a rising and falling whistle
          for (let i = 0; i < 11; i++) this.nz(e, { at: i * 0.026, dur: 0.012, vol: 0.2, type: 'bandpass', f: 2300 * p, q: 3 });
          this.vox(e, { at: 0.32, dur: 0.38, vol: 0.13, pitch: [1200 * p, 2100 * p, 1500 * p, 2400 * p], type: 'triangle', attack: 0.04, formants: [[[1500, 2200], 2, 1]], direct: 0.4, vib: [14, 60] });
          if (chance(0.5)) this.vox(e, { at: 0.78, dur: 0.25, vol: 0.12, pitch: [2300 * p, 1500 * p], type: 'triangle', attack: 0.03, formants: [[[2000, 1500], 2, 1]], direct: 0.4 });
        }
        break;
      }
      case 'turtle': {
        // a slow, dry breath out, and a creak of shell
        this.nz(e, { dur: 0.6 * dl, vol: bad ? 0.4 : 0.28, color: 'pink', type: 'bandpass', f: 620 * p, f1: 420, q: 1.6, attack: 0.16 });
        this.vox(e, { dur: 0.45 * dl, vol: bad ? 0.2 : 0.09, pitch: [135 * p, 155 * p, 105 * p], attack: 0.1, formants: [[[420, 520], 4, 1], [[1100], 6, 0.3]], rough: [30, 80], breath: 0.4 });
        break;
      }
      case 'jellyfish': {
        this.tn(e, { dur: 0.9 * dl, f: 300 * p, f1: 210 * p, vol: 0.1, attack: 0.25 });
        this.tn(e, { at: 0.06, dur: 0.8 * dl, f: 603 * p, f1: 430 * p, vol: 0.04, attack: 0.25 });
        this.bubbles(e, 2, 0.5, 0.03);
        if (bad) this.nz(e, { dur: 0.3, vol: 0.16, type: 'highpass', f: 3000, curve: this.grains(12, 0.93) }); // the sting
        break;
      }

      // ---- on land ----
      case 'rabbit': {
        if (bad) this.vox(e, { dur: 0.2 * dl, vol: 0.18, pitch: [1500 * p, 2000 * p, 1300 * p], type: 'triangle', formants: [[[1900], 3, 1]], rough: [50, 60], direct: 0.3 });
        else for (let i = 0; i < 3; i++) this.nz(e, { at: i * 0.09, dur: 0.05, vol: 0.12, color: 'pink', type: 'bandpass', f: 1900 * p, q: 2, attack: 0.012 }); // a twitching nose
        break;
      }
      case 'bat': {
        const n = bad ? 3 : 2 + ((Math.random() * 4) | 0);
        for (let i = 0; i < n; i++) this.tn(e, { at: i * rand(0.05, 0.09), dur: 0.05, f: 4300 * p * rand(0.9, 1.15), f1: 3100 * p, vol: 0.055, attack: 0.006 });
        this.nz(e, { dur: 0.25, vol: 0.14, color: 'pink', type: 'lowpass', f: 900, curve: this.grains(6, 0.5) });
        break;
      }
      case 'fox': {
        if (death) this.vox(e, { dur: 0.7, vol: 0.24, pitch: [900 * p, 1050 * p, 420 * p], formants: [[[1100, 800], 4, 1], [[2300], 6, 0.4]], rough: [42, 70], breath: 0.2 });
        else if (hurt) this.vox(e, { dur: 0.22, vol: 0.28, pitch: [900 * p, 1300 * p, 800 * p], formants: [[[1300], 4, 1], [[2500], 6, 0.5]], rough: [50, 80], breath: 0.15 });
        else if (chance(0.6)) {
          // "wow-wow-wow": three quick hoarse yaps
          for (let i = 0; i < 3; i++) this.vox(e, { at: i * 0.21, dur: 0.12, vol: 0.27, pitch: [520 * p, 760 * p, 480 * p], attack: 0.008, release: 0.06, formants: [[[900, 1150, 850], 4, 1], [[2000], 6, 0.45]], rough: [52, 90], breath: 0.3 });
        } else this.vox(e, { dur: 0.75, vol: 0.2, pitch: [620 * p, 980 * p, 900 * p, 640 * p], attack: 0.05, formants: [[[900, 1300, 900], 3, 1], [[2400], 6, 0.35]], rough: [36, 55], breath: 0.35 }); // the night scream, kept gentle
        break;
      }
      case 'deer': {
        if (bad) this.vox(e, { dur: 0.32 * dl, vol: 0.27, pitch: [420 * p, 560 * p, 300 * p], attack: 0.02, formants: [[[800, 700], 4, 1], [[1700], 6, 0.4]], rough: [38, 70], breath: 0.15 });
        else if (chance(0.5)) this.vox(e, { dur: 0.42, vol: 0.22, pitch: [330 * p, 410 * p, 350 * p], attack: 0.04, formants: [[[620, 850, 700], 4, 1], [[1700], 6, 0.35]], vib: [9, 25], breath: 0.1 }); // a soft mew
        else this.nz(e, { dur: 0.28, vol: 0.34, color: 'pink', type: 'bandpass', f: 1000 * p, f1: 650, q: 1.2, attack: 0.02 }); // a snort
        break;
      }
      case 'panda': case 'red_panda': {
        const q = kind === 'red_panda' ? 1.75 : 1;
        if (bad) this.vox(e, { dur: 0.34 * dl, vol: 0.27, pitch: [360 * q * p, 520 * q * p, 300 * q * p], attack: 0.015, formants: [[[750, 650], 4, 1], [[1600], 6, 0.4]], rough: [34, 70], breath: 0.15 });
        else {
          // a bleating "eh-eh-ehh"
          const n = 2 + ((Math.random() * 2) | 0);
          for (let i = 0; i < n; i++) this.vox(e, { at: i * 0.2, dur: i === n - 1 ? 0.32 : 0.13, vol: 0.22, pitch: [250 * q * p, 300 * q * p, 235 * q * p], attack: 0.015, formants: [[[560, 700], 4, 1], [[1350], 6, 0.45], [[2500], 8, 0.12]], vib: [13, 60], breath: 0.12 });
        }
        break;
      }
      case 'goat': {
        // "meh-eh-eh": hard tremble, nasal
        this.vox(e, {
          dur: (hurt ? 0.32 : rand(0.6, 0.95)) * (death ? 1.3 : 1), vol: 0.27, pitch: death ? [400 * p, 360 * p, 190 * p] : [330 * p, 390 * p, 370 * p, 320 * p], attack: 0.025,
          formants: [[[700, 950, 880], 5, 1], [[1500, 1800], 6, 0.6], [[2700], 8, 0.2]], vib: [11, 130], rough: [27, 40], breath: 0.12,
        });
        break;
      }
      case 'polar_bear': {
        this.vox(e, {
          dur: (hurt ? 0.45 : rand(0.8, 1.2)) * (death ? 1.4 : 1), vol: 0.37, pitch: bad ? [120 * p, 150 * p, 70 * p] : [72 * p, 92 * p, 84 * p, 62 * p], attack: 0.07,
          formants: [[[380, 560, 420], 4, 1], [[820, 980], 5, 0.5], [[2100], 7, 0.12]], rough: [27, 130], breath: 0.35, direct: 0.35,
        });
        if (!bad) this.nz(e, { at: rand(0.7, 1), dur: 0.3, vol: 0.28, color: 'pink', type: 'bandpass', f: 520, f1: 380, q: 1.2, attack: 0.05 });
        break;
      }
      case 'penguin': {
        // a braying "ar-ar-aaah"
        const n = bad ? 1 : 2 + ((Math.random() * 2) | 0);
        for (let i = 0; i < n; i++) this.vox(e, { at: i * 0.19, dur: i === n - 1 ? 0.34 * dl : 0.12, vol: 0.23, pitch: [310 * p, 400 * p, death ? 190 * p : 330 * p], attack: 0.012, formants: [[[780, 1000], 4, 1], [[1900], 6, 0.5]], rough: [62, 130], breath: 0.25 });
        break;
      }
      case 'duck': {
        const n = bad ? 1 : 2 + ((Math.random() * 3) | 0);
        for (let i = 0; i < n; i++) this.vox(e, { at: i * 0.17, dur: (bad ? 0.24 : 0.13) * (death ? 1.5 : 1), vol: 0.25 * (1 - i * 0.1), pitch: [245 * p, 260 * p, 205 * p], attack: 0.008, release: 0.05, formants: [[[900, 1150, 850], 5, 1], [[1900], 6, 0.6], [[2800], 8, 0.2]], rough: [74, 90], breath: 0.15 });
        break;
      }
      case 'frog': {
        if (bad) this.vox(e, { dur: 0.22 * dl, vol: 0.26, pitch: [420 * p, 560 * p, 250 * p], formants: [[[800], 3, 1], [[1700], 5, 0.4]], rough: [45, 90] });
        else for (const at of chance(0.5) ? [0, 0.22] : [0]) this.vox(e, { at, dur: 0.17, vol: 0.28, pitch: [165 * p, 205 * p, 175 * p], attack: 0.014, formants: [[[480, 780, 560], 4, 1], [[1500], 5, 0.4]], rough: [41, 130], direct: 0.25 });
        break;
      }
      case 'hedgehog': {
        // snuffling through leaves; a hiss and a pop when bothered
        if (bad) { this.nz(e, { dur: 0.32 * dl, vol: 0.28, type: 'bandpass', f: 3600 * p, q: 1, attack: 0.02 }); this.tn(e, { at: 0.02, dur: 0.05, f: 800 * p, f1: 380, vol: 0.12 }); }
        else for (let i = 0; i < 5; i++) this.nz(e, { at: i * 0.1 + rand(0, 0.03), dur: 0.07, vol: 0.2, color: 'pink', type: 'bandpass', f: (i % 2 ? 1500 : 1150) * p, q: 2, attack: 0.02 });
        break;
      }
      case 'parrot': {
        if (bad) this.vox(e, { dur: 0.3 * dl, vol: 0.19, pitch: [1100 * p, 1700 * p, 700 * p], type: 'square', formants: [[[1900], 3, 1], [[3000], 6, 0.3]], rough: [66, 120], breath: 0.3 });
        else if (chance(0.55)) {
          // conversational: whistles and a chuckle
          const b = 1300 * p;
          this.tn(e, { dur: 0.16, f: b, f1: b * 1.45, vol: 0.12, attack: 0.02 }); this.tn(e, { at: 0.2, dur: 0.22, f: b * 1.5, f1: b * 1.05, vol: 0.12, attack: 0.02 });
          for (let i = 0; i < 3; i++) this.vox(e, { at: 0.5 + i * 0.1, dur: 0.07, vol: 0.16, pitch: [520 * p, 620 * p, 470 * p], type: 'square', attack: 0.006, formants: [[[1200], 4, 1], [[2300], 6, 0.4]] });
        } else for (let i = 0; i < 2; i++) this.vox(e, { at: i * 0.26, dur: 0.19, vol: 0.15, pitch: [780 * p, 1050 * p, 660 * p], type: 'square', attack: 0.01, formants: [[[1700], 3, 1], [[2700], 6, 0.35]], rough: [64, 140], breath: 0.3 });
        break;
      }
      case 'bee': {
        const b = (hurt ? 290 : 215) * p;
        this.vox(e, { dur: (hurt ? 0.5 : rand(0.7, 1.2)) * (death ? 0.7 : 1), vol: 0.13, pitch: death ? [b, b * 0.8, b * 0.4] : [b, b * 1.07, b * 0.97, b * 1.02], attack: 0.12, release: 0.25, formants: [[[640, 820], 2, 1], [[1700], 3, 0.3]], vib: [rand(6, 10), 60], direct: 0.2 });
        break;
      }
      case 'capybara': {
        if (bad) this.vox(e, { dur: 0.25 * dl, vol: 0.24, pitch: [420 * p, 640 * p, 360 * p], formants: [[[900], 4, 1], [[1800], 6, 0.4]], rough: [44, 80], breath: 0.15 });
        else {
          // contented: a run of soft clicks and a low purring grunt
          for (let i = 0; i < 6; i++) this.tn(e, { at: i * 0.07, dur: 0.035, f: 640 * p * (1 + i * 0.03), f1: 420 * p, vol: 0.13, attack: 0.003 });
          this.vox(e, { at: 0.46, dur: 0.4, vol: 0.2, pitch: [118 * p, 132 * p, 112 * p], attack: 0.06, formants: [[[420, 480], 4, 1], [[1000], 6, 0.3]], rough: [23, 60], breath: 0.15, direct: 0.35 });
        }
        break;
      }
      case 'camel': {
        this.vox(e, {
          dur: (hurt ? 0.4 : rand(0.8, 1.2)) * (death ? 1.4 : 1), vol: 0.32, pitch: bad ? [190 * p, 240 * p, 110 * p] : [105 * p, 140 * p, 125 * p, 90 * p], attack: 0.07,
          formants: [[[420, 700, 500], 4, 1], [[1000, 1250], 5, 0.5], [[2300], 8, 0.12]], rough: [31, 110], vib: [4, 40], breath: 0.2, direct: 0.25,
        });
        if (!bad && chance(0.5)) this.nz(e, { at: 1, dur: 0.35, vol: 0.24, color: 'pink', type: 'lowpass', f: 700, curve: this.grains(9, 0.55, 1, 0.3) }); // blubbering lips
        break;
      }
      case 'shroomling': {
        // squeaky and round, with a puff of spores
        const n = bad ? 1 : 2 + ((Math.random() * 2) | 0);
        for (let i = 0; i < n; i++) { const f = 520 * p * (1 + (i % 2) * 0.25); this.tn(e, { at: i * 0.14, dur: 0.13 * dl, f, f1: f * (death ? 0.5 : 1.45), glide: 0.09, vol: 0.16, attack: 0.012 }); this.tn(e, { at: i * 0.14, dur: 0.09, f: f * 2, f1: f * 2.8, vol: 0.03, attack: 0.012 }); }
        this.nz(e, { at: 0.06, dur: 0.24, vol: 0.09, color: 'pink', type: 'bandpass', f: 2400, q: 0.7, attack: 0.05 });
        break;
      }

      // ---- not friendly ----
      case 'drowned': {
        // the shambler's groan heard through a throat full of water
        this.vox(e, {
          dur: (hurt ? 0.45 : rand(0.9, 1.3)) * (death ? 1.4 : 1), vol: 0.35, pitch: bad ? [140 * p, 115 * p, 62 * p] : [82 * p, 98 * p, 86 * p, 70 * p], attack: 0.09,
          formants: [[[360, 480, 320], 4, 1], [[780, 640], 5, 0.5]], vib: [7, 60], rough: [19, 150], breath: 0.25, direct: 0.35,
        });
        this.bubbles(e, 6, 0.9, 0.05);
        break;
      }
      case 'husk': {
        // dry: more breath than voice, sand running out of it
        this.vox(e, {
          dur: (hurt ? 0.42 : rand(0.8, 1.2)) * (death ? 1.4 : 1), vol: 0.31, pitch: bad ? [165 * p, 140 * p, 75 * p] : [108 * p, 122 * p, 110 * p, 90 * p], attack: 0.07,
          formants: [[[560, 470], 5, 1], [[1150, 980], 6, 0.6], [[2500], 7, 0.25]], rough: [44, 120], breath: 0.7,
        });
        this.nz(e, { at: 0.2, dur: 0.7 * dl, vol: 0.09, type: 'bandpass', f: 3600, q: 0.6, attack: 0.2 });
        break;
      }
      case 'stray': {
        // cold bones: a lighter rattle and a long icy breath
        const n = death ? 14 : 6 + ((Math.random() * 4) | 0);
        let at = 0;
        for (let i = 0; i < n; i++) { const f = rand(1500, 2700) * p * (death ? 1 - i / (n * 2) : 1); this.nz(e, { at, dur: 0.03, vol: 0.55, type: 'bandpass', f, q: 8 }); this.tn(e, { at, dur: 0.05, f: f * 0.5, vol: 0.09, type: 'triangle', attack: 0.002 }); at += rand(0.035, 0.075); }
        this.nz(e, { at: 0.1, dur: 0.9, vol: 0.13, color: 'pink', type: 'bandpass', f: 1500 * p, f1: 900, q: 4, attack: 0.3 });
        break;
      }
      case 'slime': {
        // wet and round: a slap and a stretch
        this.nz(e, { dur: 0.17 * dl, vol: 0.36, color: 'pink', type: 'lowpass', f: 900 * p, f1: 240, attack: 0.005 });
        this.tn(e, { dur: 0.16 * dl, f: 230 * p, f1: 95 * p, vol: 0.2, attack: 0.005 });
        this.tn(e, { at: 0.09, dur: 0.14, f: 180 * p, f1: 430 * p, glide: 0.11, vol: 0.13, attack: 0.02 });
        if (bad) this.bubbles(e, death ? 7 : 3, 0.4, 0.06);
        break;
      }
      case 'cave_spider': {
        const d = (hurt ? 0.28 : 0.45) * dl;
        this.nz(e, { dur: d, vol: 0.5, type: 'bandpass', f: 3900 * p, q: 2.6, curve: this.grains(Math.round(d * 75), 0.96, 1, 0.22) });
        this.nz(e, { dur: d * 0.9, vol: 0.22, color: 'pink', type: 'bandpass', f: 1900 * p, q: 1.6, attack: 0.05 });
        if (bad) this.vox(e, { dur: 0.22 * dl, vol: 0.14, pitch: [1200 * p, 1700 * p, 900 * p], formants: [[[2600], 5, 1]], rough: [64, 90], breath: 0.3 });
        break;
      }
      case 'gloomlure': {
        // a pretty, wrong little song in the dark; a shriek when it drops the act
        if (hurt) {
          this.vox(e, { dur: 0.6, vol: 0.27, pitch: [500 * p, 1500 * p, 1150 * p, 420 * p], attack: 0.015, formants: [[[900, 1800, 900], 3, 1], [[2600], 6, 0.3]], rough: [57, 170], breath: 0.35 });
          this.tn(e, { dur: 0.5, f: 90, f1: 45, vol: 0.2 });
        } else if (death) {
          this.vox(e, { dur: 1.2, vol: 0.25, pitch: [900 * p, 620 * p, 210 * p], attack: 0.03, formants: [[[1200, 500], 3, 1]], rough: [31, 150], breath: 0.4 });
        } else for (const [at, f] of [[0, 659], [0.34, 784], [0.68, 740], [1.15, 466]]) { this.fm(e, { at, f: f * p, ratio: 3.51, index: 0.5, dur: 1.1, vol: 0.06, attack: 0.02 }); this.tn(e, { at, dur: 0.9, f: f * p * 1.012, vol: 0.03, attack: 0.05 }); }
        break;
      }
      case 'stone_guardian': case 'guardian': case 'golem': case 'stone_golem': {
        // rock on rock, and something humming inside it
        this.nz(e, { dur: 0.7 * dl, vol: 0.55, color: 'brown', type: 'lowpass', f: 420 * p, f1: 160, curve: this.grains(9, 0.45, 1, 0.45) });
        this.nz(e, { at: 0.04, dur: 0.55 * dl, vol: 0.3, color: 'pink', type: 'bandpass', f: 950 * p, q: 0.9, curve: this.grains(bad ? 16 : 8, 0.92, 1.1, 0.05) });
        this.tn(e, { dur: 1 * dl, f: 61 * p, f1: death ? 32 : 57 * p, vol: 0.3, attack: 0.12 });
        this.vox(e, { dur: 0.9 * dl, vol: 0.12, pitch: [82 * p, 92 * p, death ? 45 * p : 78 * p], attack: 0.2, formants: [[[260, 340], 5, 1], [[700], 6, 0.35]], vib: [3, 20], direct: 0.4 });
        break;
      }
      default: return petVoice(this as unknown as Parameters<typeof petVoice>[0], e, kind, hurt, death, p, dl);
    }
    return true;
  }
}
