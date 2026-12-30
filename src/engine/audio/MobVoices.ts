// Mob voices: formant synthesis tuned per creature (idle, hurt, death).

import { Critters } from './Critters';
import { Ev, chance, rand } from './Synth';

/** Mob vocalisation kind. */
export type MobVoice = 'idle' | 'hurt' | 'death';

export abstract class MobVoices extends Critters {
  // ==========================================================================
  // mob voices
  // ==========================================================================

  /** Synthesized mob voices; vol already includes distance falloff. */
  mobSound(kind: string, vol: number, variant: MobVoice = 'idle', pan = 0): void {
    if (!this.ctx || vol <= 0.02) return;
    if (!this.gate(`mob:${kind}:${variant}`, variant === 'idle' ? 0.25 : 0.08)) return;
    const e = this.open('sfx', vol, { pan });
    if (!e) return;
    const hurt = variant === 'hurt';
    const death = variant === 'death';
    const p = rand(0.92, 1.08) * (hurt ? 1.15 : death ? 0.9 : 1);
    const dl = death ? 1.6 : hurt ? 0.6 : 1; // length scale
    switch (kind) {
      case 'pig': {
        if (hurt || death) {
          this.vox(e, {
            dur: 0.3 * dl, vol: 0.3, pitch: [300 * p, 440 * p, death ? 160 * p : 280 * p], attack: 0.01,
            formants: [[[700], 4, 1], [[1800], 6, 0.5]], rough: [40, 60], breath: 0.1,
          });
        } else {
          // two nasal grunts: "oink-oink"
          for (const [at, f] of [[0, 1], [0.2, 0.9]] as [number, number][]) {
            this.vox(e, {
              at, dur: 0.15, vol: 0.34, pitch: [150 * p * f, 180 * p * f, 125 * p * f], attack: 0.01, release: 0.06,
              formants: [[[480, 520], 4, 1], [[1350], 6, 0.6], [[2600], 8, 0.2]], rough: [34, 55], breath: 0.12,
            });
          }
        }
        break;
      }
      case 'cow': {
        // "mmm-ooo": a low buzz whose mouth opens then closes
        this.vox(e, {
          dur: (hurt ? 0.4 : rand(0.95, 1.3)) * (death ? 1.4 : 1), vol: 0.32,
          pitch: death ? [120 * p, 110 * p, 70 * p] : [104 * p, 118 * p, 112 * p, 90 * p], attack: 0.08,
          formants: [[[300, 650, 600, 380], 4, 1], [[750, 1050, 950], 5, 0.5], [[2400], 8, 0.12]],
          vib: [5, 14], breath: 0.06, direct: 0.35,
        });
        break;
      }
      case 'sheep': {
        // a bleat: "baa-aa" with a goat-like tremble
        this.vox(e, {
          dur: (hurt ? 0.3 : rand(0.5, 0.7)) * dl, vol: 0.26, pitch: [290 * p, 310 * p, 270 * p], attack: 0.03,
          formants: [[[650, 800, 780], 5, 1], [[1300, 1650], 6, 0.6], [[2600], 8, 0.2]],
          vib: [16, 70], breath: 0.1,
        });
        break;
      }
      case 'chicken': {
        if (hurt || death) {
          this.vox(e, { dur: 0.22 * dl, vol: 0.2, pitch: [1100 * p, 1500 * p, 900 * p], type: 'square', formants: [[[1400], 4, 1], [[3000], 6, 0.5]], rough: [50, 80], breath: 0.2 });
        } else {
          // "buk-buk-buk... bagawk"
          const n = 2 + ((Math.random() * 3) | 0);
          for (let i = 0; i < n; i++) {
            this.vox(e, { at: i * rand(0.1, 0.14), dur: 0.07, vol: 0.18, pitch: [680 * p, 820 * p, 640 * p], type: 'square', attack: 0.005, release: 0.03, formants: [[[1000], 4, 1], [[2600], 6, 0.4]] });
          }
          if (chance(0.5)) {
            this.vox(e, { at: n * 0.13 + 0.05, dur: 0.22, vol: 0.18, pitch: [760 * p, 1300 * p, 900 * p], type: 'square', attack: 0.01, formants: [[[1200, 1500], 4, 1], [[2800], 6, 0.4]], rough: [30, 30] });
          }
        }
        break;
      }
      case 'zombie': {
        // a rasping, hollow groan
        this.vox(e, {
          dur: (hurt ? 0.45 : rand(0.9, 1.3)) * (death ? 1.5 : 1), vol: 0.34,
          pitch: death ? [110 * p, 95 * p, 50 * p] : hurt ? [150 * p, 120 * p, 100 * p] : [92 * p, 108 * p, 96 * p, 80 * p],
          attack: 0.08, formants: [[[500, 420, 380], 5, 1], [[950, 800], 6, 0.55], [[2400], 8, 0.15]],
          vib: [5, 25], rough: [38, 90], breath: 0.3, direct: 0.3,
        });
        break;
      }
      case 'skeleton': {
        // bone rattle: a run of hollow clacks
        const n = death ? 14 : hurt ? 7 : 6 + ((Math.random() * 4) | 0);
        let at = 0;
        for (let i = 0; i < n; i++) {
          const f = rand(1100, 2200) * p * (death ? 1 - i / (n * 2) : 1);
          this.nz(e, { at, dur: 0.03, vol: 0.85, type: 'bandpass', f, q: 9 });
          this.tn(e, { at, dur: 0.045, f: f * 0.5, f1: f * 0.45, vol: 0.13, type: 'triangle', attack: 0.002 });
          at += rand(0.035, 0.07) * (death ? 1.3 : 1);
        }
        if (!hurt) this.nz(e, { at: 0.05, dur: 0.5, vol: 0.06, color: 'pink', type: 'bandpass', f: 1000, q: 1.5, attack: 0.15 });
        break;
      }
      case 'spider': {
        // a hissing chitter
        const d = (hurt ? 0.3 : 0.55) * dl;
        this.nz(e, { dur: d, vol: 0.3, type: 'bandpass', f: 3200 * p, q: 2.2, curve: this.grains(Math.round(d * 60), 0.95, 1, 0.3) });
        this.nz(e, { dur: d * 0.8, vol: 0.12, color: 'pink', type: 'bandpass', f: 1400 * p, q: 1.5, attack: 0.05 });
        if (hurt || death) this.vox(e, { dur: 0.25 * dl, vol: 0.12, pitch: [900 * p, 1400 * p, 700 * p], formants: [[[2400], 5, 1]], rough: [60, 90], breath: 0.3 });
        break;
      }
      case 'creeper': {
        // creepers are near-silent: a leafy rustle (and a crumble on hurt)
        this.nz(e, { dur: 0.3 * dl, vol: 0.3, type: 'bandpass', f: 2600 * p, q: 0.8, curve: this.grains(hurt || death ? 14 : 6, 0.8, 1.2) });
        if (hurt || death) this.nz(e, { dur: 0.35 * dl, vol: 0.2, type: 'highpass', f: 3000, attack: 0.02 });
        break;
      }
      case 'wolf': {
        if (hurt) {
          this.vox(e, { dur: 0.18, vol: 0.3, pitch: [900 * p, 1350 * p, 700 * p], type: 'sawtooth', attack: 0.005, formants: [[[1100], 4, 1], [[2400], 6, 0.5]], breath: 0.1 });
        } else if (death) {
          this.vox(e, { dur: 0.8, vol: 0.28, pitch: [1000 * p, 900 * p, 420 * p], type: 'triangle', formants: [[[1000, 700], 4, 1], [[2200], 6, 0.4]], vib: [6, 40] });
        } else {
          const r = Math.random();
          if (r < 0.55) {
            // one or two barks
            const n = chance(0.5) ? 2 : 1;
            for (let i = 0; i < n; i++) {
              this.vox(e, { at: i * 0.22, dur: 0.13, vol: 0.34, pitch: [380 * p, 540 * p, 300 * p], attack: 0.005, release: 0.06, formants: [[[900], 4, 1], [[1800], 5, 0.6]], rough: [40, 60], breath: 0.25 });
            }
          } else if (r < 0.82) {
            // panting
            for (let i = 0; i < 4; i++) this.nz(e, { at: i * 0.16, dur: 0.12, vol: 0.14, color: 'pink', type: 'bandpass', f: i % 2 ? 1300 : 1600, q: 1.2, attack: 0.03 });
          } else {
            // a soft whine
            this.vox(e, { dur: 0.55, vol: 0.18, pitch: [900 * p, 1300 * p, 1050 * p], type: 'triangle', formants: [[[1200], 3, 1]], vib: [6, 35] });
          }
        }
        break;
      }
      case 'villager': {
        // "hrmm", "hmm?" — nasal mumbles
        const n = hurt || death ? 1 : 1 + ((Math.random() * 3) | 0);
        let at = 0;
        for (let i = 0; i < n; i++) {
          const d = hurt ? 0.2 : death ? 0.7 : rand(0.18, 0.3);
          const f = 150 * p * rand(0.95, 1.1);
          const rise = !hurt && !death && i === n - 1 && chance(0.4);
          this.vox(e, {
            at, dur: d, vol: 0.3, pitch: death ? [f * 1.1, f, f * 0.6] : rise ? [f, f * 1.05, f * 1.35] : [f, f * 1.18, f * 0.9],
            attack: 0.02, formants: [[[280], 5, 1], [[1100, 900], 5, 0.35], [[2400], 7, 0.45]], vib: [7, 18], rough: [30, 25], direct: 0.4,
          });
          at += d + rand(0.03, 0.08);
        }
        break;
      }
      case 'phantom': {
        this.vox(e, {
          dur: (hurt ? 0.4 : 0.8) * dl, vol: 0.2, pitch: [900 * p, 1450 * p, 520 * p], attack: 0.05,
          formants: [[[1600, 1100], 3, 1], [[3000], 5, 0.4]], vib: [9, 80], rough: [45, 50], breath: 0.4,
        });
        break;
      }
      case 'horse': {
        if (!hurt && !death && chance(0.45)) {
          // a snort: breathy blast through the nose
          this.nz(e, { dur: 0.3, vol: 0.4, color: 'pink', type: 'bandpass', f: 900, f1: 600, q: 1.2, curve: this.grains(10, 0.5, 1, 0.5) });
          this.vox(e, { dur: 0.25, vol: 0.08, pitch: [90, 80], formants: [[[400], 4, 1]], rough: [45, 80] });
        } else {
          // a whinny: rising cry into a long, strongly-trembling fall
          this.vox(e, {
            dur: (hurt ? 0.35 : 0.9) * (death ? 1.5 : 1), vol: 0.24,
            pitch: [420 * p, 780 * p, 700 * p, death ? 260 * p : 380 * p], attack: 0.03,
            formants: [[[700, 900, 700], 5, 1], [[1600], 6, 0.5], [[2800], 8, 0.2]], vib: [9, 90], breath: 0.15,
          });
          if (!hurt) this.nz(e, { at: 0.9 * (death ? 1.5 : 1), dur: 0.25, vol: 0.2, color: 'pink', type: 'bandpass', f: 800, q: 1, attack: 0.02 });
        }
        break;
      }
      case 'cat': {
        if (!hurt && !death && chance(0.25)) {
          // purr: a low, amplitude-flickering rumble
          this.nz(e, { dur: 1.2, vol: 0.18, color: 'brown', type: 'lowpass', f: 320, curve: this.grains(30, 0.3, 1, 0.3) });
        } else if (hurt) {
          this.vox(e, { dur: 0.28, vol: 0.26, pitch: [700 * p, 900 * p, 600 * p], formants: [[[900, 1200], 4, 1], [[2600], 6, 0.5]], rough: [40, 40], breath: 0.2 });
        } else {
          // "mi-aow": the vowel sweeps i → a → u as the pitch rises and falls
          this.vox(e, {
            dur: (death ? 0.9 : rand(0.4, 0.6)), vol: 0.24, pitch: death ? [650 * p, 700 * p, 380 * p] : [540 * p, 720 * p, 480 * p], attack: 0.03,
            formants: [[[350, 850, 500], 4, 1], [[2200, 1300, 1000], 5, 0.6], [[3000], 8, 0.15]], vib: [6, 12],
          });
        }
        break;
      }
      case 'cinderling': {
        // a spitting ember hiss with a small shrill screech
        this.nz(e, { dur: 0.3 * dl, vol: 0.3, type: 'highpass', f: 2600, curve: this.grains(16, 0.9, 1.1, 0.3) });
        this.vox(e, { at: 0.04, dur: 0.22 * dl, vol: 0.16, pitch: [950 * p, 1350 * p, 800 * p], type: 'square', formants: [[[1800], 4, 1], [[3200], 6, 0.4]], rough: [50, 60] });
        break;
      }
      case 'ashstalker': {
        // a low molten growl with crackling on top
        this.vox(e, {
          dur: (hurt ? 0.4 : 0.75) * dl, vol: 0.34, pitch: [82 * p, 95 * p, 68 * p], attack: 0.05,
          formants: [[[450, 380], 5, 1], [[900], 6, 0.5], [[2200], 8, 0.15]], rough: [30, 110], breath: 0.25, direct: 0.35,
        });
        this.nz(e, { dur: 0.6 * dl, vol: 0.14, color: 'pink', type: 'bandpass', f: 1800, curve: this.grains(14, 0.9, 1) });
        break;
      }
      case 'emberghast': {
        // a far, childlike wail — the Nether's floating menace
        this.vox(e, {
          dur: (hurt ? 0.5 : 1.2) * dl, vol: 0.22, pitch: hurt ? [900 * p, 1200 * p, 800 * p] : [560 * p, 700 * p, 640 * p, 460 * p],
          type: 'triangle', attack: 0.12, formants: [[[500, 700, 450], 4, 1], [[1100, 900], 5, 0.5]], vib: [5.5, 40], breath: 0.15,
        });
        this.nz(e, { dur: 0.6, vol: 0.06, type: 'bandpass', f: 2200, q: 1.2, attack: 0.1 });
        break;
      }
      default: this.netherVoice(e, kind, hurt, death, p, dl);
    }
    this.seal(e);
  }

  /** Nether denizens: piglin grunts (and an admiring "hmm?"), zombified
   *  groan-snorts, hoglin growls, the strider's warbling trill, the blaze's
   *  crackling breath and fire-charge whoosh, the wither skeleton's heavy
   *  rattle and the magma cube's wet squelch. */
  protected netherVoice(e: Ev, kind: string, hurt: boolean, death: boolean, p: number, dl: number): void {
    switch (kind) {
      case 'piglin':
      case 'zombified_piglin': {
        const z = kind === 'zombified_piglin';
        if (hurt || death) {
          // an indignant squeal (a rasping one when rotten)
          this.vox(e, {
            dur: 0.32 * dl, vol: 0.3, pitch: death ? [340 * p, 300 * p, 140 * p] : [300 * p, 420 * p, 280 * p], attack: 0.01,
            formants: [[[750, 600], 4, 1], [[1700], 6, 0.5], [[2800], 8, 0.15]], rough: z ? [45, 120] : [35, 60], breath: z ? 0.35 : 0.12,
          });
        } else {
          // gruff snorting grunts: "hrrmph ... hmph"
          const n = 1 + ((Math.random() * 3) | 0);
          for (let i = 0; i < n; i++) {
            const f = (z ? 92 : 124) * p * rand(0.92, 1.08);
            this.vox(e, {
              at: i * rand(0.2, 0.3), dur: rand(0.14, 0.24), vol: 0.32, pitch: [f, f * 1.15, f * 0.85], attack: 0.012, release: 0.06,
              formants: [[[520, 440], 4, 1], [[1250, 1100], 6, 0.5], [[2500], 8, 0.15]],
              rough: z ? [40, 120] : [30, 70], breath: z ? 0.32 : 0.18, direct: 0.3,
            });
          }
          if (z && chance(0.5)) this.nz(e, { at: n * 0.24, dur: 0.3, vol: 0.12, color: 'pink', type: 'bandpass', f: 700, q: 1.2, attack: 0.03 });
        }
        break;
      }
      case 'piglin_admire': {
        // a pleased, curious rising "hmm-hm?" with a snort
        this.vox(e, {
          dur: 0.55, vol: 0.3, pitch: [120 * p, 128 * p, 165 * p, 190 * p], attack: 0.03,
          formants: [[[420, 480], 4, 1], [[1050], 6, 0.45], [[2400], 8, 0.15]], vib: [6, 10], rough: [30, 40], breath: 0.12, direct: 0.35,
        });
        this.nz(e, { at: 0.6, dur: 0.14, vol: 0.18, color: 'pink', type: 'bandpass', f: 900, q: 1.1, attack: 0.01 });
        break;
      }
      case 'hoglin': {
        if (hurt || death) {
          this.vox(e, {
            dur: 0.4 * dl, vol: 0.34, pitch: death ? [210 * p, 180 * p, 70 * p] : [170 * p, 230 * p, 140 * p], attack: 0.015,
            formants: [[[600, 520], 4, 1], [[1400], 6, 0.5]], rough: [30, 140], breath: 0.3, direct: 0.35,
          });
        } else {
          // a deep, wet growl and a snort through the snout
          this.vox(e, {
            dur: rand(0.5, 0.8), vol: 0.36, pitch: [68 * p, 82 * p, 60 * p], attack: 0.05,
            formants: [[[380, 320], 5, 1], [[780], 6, 0.5], [[2000], 8, 0.12]], rough: [24, 140], breath: 0.3, direct: 0.45,
          });
          this.nz(e, { at: rand(0.4, 0.7), dur: 0.22, vol: 0.3, color: 'pink', type: 'bandpass', f: 650, f1: 420, q: 1.3, curve: this.grains(8, 0.5, 1, 0.4) });
        }
        break;
      }
      case 'strider': {
        // a warbling, bird-like trill (a sharp squeak when hurt)
        if (hurt || death) {
          this.vox(e, { dur: 0.25 * dl, vol: 0.24, pitch: [900 * p, 1300 * p, death ? 500 * p : 800 * p], type: 'triangle',
            formants: [[[1200], 4, 1], [[2600], 6, 0.4]], rough: [40, 40], breath: 0.1 });
        } else {
          const n = 1 + ((Math.random() * 2) | 0);
          for (let i = 0; i < n; i++) {
            this.vox(e, { at: i * 0.32, dur: rand(0.22, 0.34), vol: 0.2, pitch: [560 * p, 760 * p, 620 * p], type: 'triangle',
              attack: 0.02, formants: [[[900, 1250], 4, 1], [[2400], 6, 0.35]], vib: [24, 110] });
          }
        }
        break;
      }
      case 'blaze': {
        if (hurt || death) {
          // a hollow metallic clank over a gasp of flame
          this.tn(e, { dur: 0.3 * dl, f: 880 * p, f1: 560 * p, vol: 0.12, type: 'triangle' });
          this.tn(e, { dur: 0.25 * dl, f: 1320 * p, f1: 900 * p, vol: 0.05, type: 'square', lp: 2400 });
          this.nz(e, { dur: 0.4 * dl, vol: 0.22, type: 'bandpass', f: 1400, f1: 500, q: 0.8, attack: 0.01 });
        } else {
          // crackling, rasping breath: in ... and out
          for (const [at, f0, f1] of [[0, 520, 900], [0.55, 950, 420]] as [number, number, number][]) {
            this.nz(e, { at, dur: 0.5, vol: 0.2, color: 'pink', type: 'bandpass', f: f0 * p, f1: f1 * p, q: 1.4, attack: 0.18 });
          }
          this.nz(e, { dur: 1.1, vol: 0.12, type: 'highpass', f: 2600, curve: this.grains(18, 0.9, 1, 0.1) });
          this.tn(e, { dur: 1, f: 150 * p, f1: 120 * p, vol: 0.03, type: 'sawtooth', lp: 500, attack: 0.2 });
        }
        break;
      }
      case 'blaze_shoot': {
        // a fire charge leaving: a roaring whoosh with a low thump
        this.nz(e, { dur: 0.4, vol: 0.34, type: 'bandpass', f: 1600 * p, f1: 380, q: 0.7, attack: 0.008 });
        this.nz(e, { dur: 0.3, vol: 0.12, type: 'highpass', f: 3000, curve: this.grains(10, 0.85, 1.2) });
        this.tn(e, { dur: 0.16, f: 140 * p, f1: 60, vol: 0.14 });
        break;
      }
      case 'small_fireball_hit': {
        // a blaze's fireball splashing out: a bright spitting sizzle, no body
        this.nz(e, { dur: 0.35, vol: 0.26, type: 'highpass', f: 2400 * p, curve: this.grains(14, 0.8, 1.1, 0.05) });
        this.nz(e, { dur: 0.18, vol: 0.18, color: 'pink', type: 'bandpass', f: 1100 * p, f1: 2400, q: 1.2, attack: 0.004 });
        break;
      }
      case 'emberghast_shoot': {
        // the big one leaving: a deep, hollow "fwoomp" under a slow roar
        this.tn(e, { dur: 0.3, f: 95 * p, f1: 42, vol: 0.3, attack: 0.01 });
        this.nz(e, { dur: 0.7, vol: 0.3, color: 'brown', type: 'lowpass', f: 900 * p, f1: 260, attack: 0.03 });
        this.nz(e, { at: 0.05, dur: 0.6, vol: 0.14, color: 'pink', type: 'bandpass', f: 500 * p, f1: 1300, q: 0.9, attack: 0.08 });
        break;
      }
      case 'fireball_hit': {
        // the big fireball bursting: a muffled thump and a rolling crackle
        this.tn(e, { dur: 0.22, f: 120 * p, f1: 45, vol: 0.32 });
        this.nz(e, { dur: 0.5, vol: 0.34, color: 'brown', type: 'lowpass', f: 1200 * p, f1: 200, attack: 0.004 });
        this.nz(e, { at: 0.05, dur: 0.6, vol: 0.14, type: 'highpass', f: 2600, curve: this.grains(12, 0.9, 1, 0.1) });
        break;
      }
      case 'wither_skeleton': {
        // a heavier, lower rattle than the plain skeleton's
        const n = death ? 12 : hurt ? 6 : 5 + ((Math.random() * 4) | 0);
        let at = 0;
        for (let i = 0; i < n; i++) {
          const f = rand(650, 1300) * p * (death ? 1 - i / (n * 2) : 1);
          this.nz(e, { at, dur: 0.04, vol: 0.75, type: 'bandpass', f, q: 7 });
          this.tn(e, { at, dur: 0.06, f: f * 0.4, f1: f * 0.35, vol: 0.14, type: 'triangle', attack: 0.002 });
          at += rand(0.05, 0.09) * (death ? 1.3 : 1);
        }
        this.vox(e, { dur: 0.5 * dl, vol: 0.08, pitch: [70 * p, 64 * p], formants: [[[400], 4, 1]], rough: [30, 90], breath: 0.3 });
        break;
      }
      case 'magma_cube': {
        // a wet, molten squelch (bigger when hurt) with a few popping bubbles
        const k = hurt || death ? 1.3 : 1;
        this.nz(e, { dur: 0.2 * dl, vol: 0.32 * k, color: 'brown', type: 'lowpass', f: 700 * p, f1: 180, attack: 0.004 });
        this.nz(e, { dur: 0.16, vol: 0.12, type: 'bandpass', f: 1300 * p, f1: 600, q: 2, attack: 0.004 });
        this.tn(e, { dur: 0.14, f: 110 * p * k, f1: 55, vol: 0.12 });
        this.bubbles(e, death ? 5 : 2, 0.3, 0.04);
        break;
      }
      default: this.critterVoice(e, kind, hurt, death, p, dl); // (an unknown name is silent)
    }
  }

}
