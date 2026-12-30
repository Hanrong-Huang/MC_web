// One-shot ambience: birds, insects, owls and frogs, cave noises, waves, the
// murmur of a village and the voices of the Nether.

import type { Scape } from '../AudioScape';
import { Foley, SFX_GAIN } from './Foley';
import { chance, clamp, pick, rand } from './Synth';

/** Ambient mood selector for ambientTick. */
export type AmbientEnv = 'day' | 'night' | 'cave' | 'nether';

export abstract class Wildlife extends Foley {
  protected env: AmbientEnv = 'day';
  protected abstract netherBiome(): string;

  /** Crimson: a deep beast-like growl somewhere in the stems. */
  protected crimsonGrowl(): void {
    const e = this.open('amb', rand(0.4, 0.8), { pan: rand(-0.8, 0.8) });
    if (!e) return;
    const p = rand(0.85, 1.15);
    this.vox(e, {
      dur: rand(1.2, 2), vol: 0.26, pitch: [62 * p, 78 * p, 70 * p, 55 * p], attack: 0.25,
      formants: [[[380, 320], 5, 1], [[760, 640], 6, 0.5], [[1900], 8, 0.12]], rough: [22, 90], breath: 0.3, direct: 0.3,
    });
    this.nz(e, { dur: 1.8, vol: 0.12, color: 'brown', type: 'lowpass', f: 200, attack: 0.4 });
    this.seal(e);
  }

  /** Warped: a far glassy chime pair, or a slow reversed swell. */
  protected warpedChime(): void {
    const e = this.open('amb', rand(0.35, 0.7), { pan: rand(-0.9, 0.9) });
    if (!e) return;
    if (chance(0.55)) {
      const f = pick([659.3, 739.9, 830.6, 987.8]);
      this.fm(e, { f, ratio: 3.5, index: 0.6, dur: 3.2, vol: 0.06, attack: 0.02 });
      this.fm(e, { at: rand(0.3, 0.7), f: f * pick([1.26, 1.335, 1.414]), ratio: 3.5, index: 0.5, dur: 3, vol: 0.045 });
    } else {
      this.nz(e, { dur: 2.2, vol: 0.12, color: 'pink', type: 'bandpass', f: 1800, f1: 600, q: 4, attack: 1.9 });
      this.tn(e, { dur: 2.3, f: rand(300, 420), f1: rand(600, 900), glide: 2.2, vol: 0.04, attack: 1.8 });
    }
    this.seal(e);
  }

  /** Soul sand valley: whispers, or a ghostly moan drifting past. */
  protected soulWhisper(): void {
    const e = this.open('amb', rand(0.3, 0.6), { pan: rand(-1, 1) });
    if (!e) return;
    if (chance(0.6)) {
      let at = 0;
      const n = 3 + ((Math.random() * 5) | 0);
      for (let i = 0; i < n; i++) {
        this.nz(e, { at, dur: rand(0.12, 0.3), vol: 0.07, color: 'white', type: 'bandpass', f: rand(1800, 4200), q: rand(3, 7), attack: 0.03 });
        at += rand(0.12, 0.35);
      }
    } else {
      const f = rand(300, 420);
      this.vox(e, {
        dur: rand(1.8, 2.8), vol: 0.1, pitch: [f, f * 1.12, f * 0.9, f * 0.7], type: 'triangle', attack: 0.5,
        formants: [[[400, 700, 350], 5, 1], [[900, 1100], 6, 0.4]], vib: [4, 30], breath: 0.5, direct: 0.2,
      });
    }
    this.seal(e);
  }

  /** Basalt deltas: a distant boom rolling through the ash. */
  protected basaltBoom(): void {
    const e = this.open('amb', rand(0.5, 0.9), { pan: rand(-0.8, 0.8) });
    if (!e) return;
    this.tn(e, { dur: 1.6, f: 58, f1: 30, vol: 0.28, attack: 0.01 });
    this.nz(e, { dur: rand(2.5, 3.5), vol: 0.24, color: 'brown', type: 'lowpass', f: 320, f1: 70, attack: 0.02 });
    this.nz(e, { at: 0.2, dur: 1.2, vol: 0.06, color: 'pink', type: 'bandpass', f: 1400, curve: this.grains(12, 0.9, 1.3) });
    this.seal(e);
  }

  /** A wave rolling in: a slow swell of low surf and a foamy wash as it breaks. */
  protected wave(k: number, pan: number): void {
    const e = this.open('amb', k, { pan: clamp(pan * 0.6 + rand(-0.25, 0.25), -1, 1) });
    if (!e) return;
    const dur = rand(3.8, 5.5);
    this.nz(e, { dur, vol: 0.09, color: 'brown', type: 'lowpass', f: 420, f1: 900, attack: dur * 0.45 });
    this.nz(e, { at: dur * 0.38, dur: dur * 0.6, vol: 0.035, color: 'pink', type: 'bandpass', f: 1400, f1: 700, q: 0.6, attack: 0.25 });
    this.nz(e, { at: dur * 0.42, dur: dur * 0.5, vol: 0.02, type: 'highpass', f: 2600, curve: this.grains(26, 0.6, 1.3, 0.35) });
    this.seal(e);
  }

  /** Village life: a quiet overlapping murmur of voices, or a bell far off. */
  protected villageCue(s: Scape): void {
    const day = this.env === 'day';
    if (day && chance(0.22)) {
      const e = this.open('amb', (SFX_GAIN.bell ?? 1) * 0.22, { pan: s.villagePan * 0.7 });
      if (!e) return;
      const f = rand(430, 520);
      for (let i = 0; i < 3; i++) {
        for (const [m, v, d] of [[1, 0.16, 3.5], [2.4, 0.06, 2], [0.5, 0.08, 4]] as [number, number, number][]) {
          this.tn(e, { at: i * 1.3, dur: d, f: f * m, vol: v, attack: 0.004 });
        }
      }
      this.seal(e);
      return;
    }
    const e = this.open('amb', day ? 0.5 : 0.25, { pan: s.villagePan * 0.7 });
    if (!e) return;
    let at = 0;
    const n = 2 + ((Math.random() * 3) | 0);
    for (let i = 0; i < n; i++) {
      const f = rand(120, 190);
      const d = rand(0.18, 0.35);
      this.vox(e, {
        at, dur: d, vol: 0.08, pitch: [f, f * rand(1.05, 1.25), f * rand(0.85, 1)], attack: 0.03,
        formants: [[[300], 5, 1], [[1000, 850], 5, 0.3], [[2300], 7, 0.3]], vib: [7, 16], direct: 0.3,
      });
      at += rand(0.1, 0.5);
    }
    this.seal(e);
  }

  /** One ambient gesture flavoured by environment and biome. */
  protected atmosphereCue(env: AmbientEnv, biome?: string): void {
    const r = Math.random();
    if (env === 'cave') { this.caveCue(); return; }
    if (env === 'nether') { this.netherCue(); return; }
    if (env === 'night') {
      if (biome === 'snow' || biome === 'taiga') { this.windGust(rand(3, 5), 0.07, true); return; }
      if (biome === 'swamp' && r < 0.5) { this.frogCroak(); return; }
      if (r < 0.45) this.crickets();
      else if (r < 0.65) this.owlHoot();
      else this.windGust(rand(3, 5), 0.05, true);
      return;
    }
    // day: a living world, tinted by the terrain you're standing in
    switch (biome) {
      case 'snow': case 'taiga':
        if (r < 0.65) this.windGust(rand(3, 5), 0.06, false);
        else this.birdChirp('tit');
        return;
      case 'desert':
        if (r < 0.75) this.windGust(rand(3, 6), 0.06, false);
        else this.insectBuzz();
        return;
      case 'jungle':
        if (r < 0.35) this.birdChirp('warble');
        else if (r < 0.6) { this.birdChirp('trill'); this.birdChirp('tit', 0.4); }
        else if (r < 0.8) this.birdChirp('tit');
        else this.insectBuzz();
        return;
      case 'swamp':
        if (r < 0.5) this.frogCroak();
        else if (r < 0.8) this.insectBuzz();
        else this.windGust(3, 0.04, true);
        return;
      case 'mountains':
        if (r < 0.55) this.windGust(rand(3, 6), 0.065, false);
        else this.birdChirp(r < 0.8 ? 'tit' : 'warble');
        return;
    }
    if (r < 0.4) this.birdChirp('warble');
    else if (r < 0.62) this.birdChirp('tit');
    else if (r < 0.78) this.birdChirp('trill');
    else if (r < 0.9) this.insectBuzz();
    else this.windGust(rand(3, 5), 0.045, false);
  }

  /** Birdsong: a warbling phrase, a two-note "fee-bee" whistle, or a trill. */
  protected birdChirp(kind: 'warble' | 'tit' | 'trill', at = 0): void {
    const e = this.open('amb', rand(0.5, 1), { pan: rand(-0.8, 0.8) });
    if (!e) return;
    e.t += at;
    if (kind === 'tit') {
      const f = rand(3000, 3800);
      const reps = 1 + ((Math.random() * 2) | 0);
      for (let r = 0; r < reps; r++) {
        this.tn(e, { at: r * 0.55, dur: 0.22, f, f1: f * 0.97, vol: 0.05, attack: 0.02 });
        this.tn(e, { at: r * 0.55 + 0.26, dur: 0.2, f: f * 0.84, f1: f * 0.82, vol: 0.045, attack: 0.02 });
      }
    } else if (kind === 'trill') {
      const f = rand(3800, 5000);
      const n = 8 + ((Math.random() * 8) | 0);
      for (let i = 0; i < n; i++) this.tn(e, { at: i * 0.045, dur: 0.035, f: f * (1 - i * 0.008), f1: f * 0.85, vol: 0.035, attack: 0.004 });
    } else {
      const n = 3 + ((Math.random() * 5) | 0);
      let at2 = 0;
      let base = rand(2200, 3300);
      for (let i = 0; i < n; i++) {
        const f = base * rand(0.85, 1.25);
        this.tn(e, { at: at2, dur: rand(0.05, 0.12), f, f1: f * rand(0.75, 1.35), vol: 0.045, attack: 0.006 });
        at2 += rand(0.07, 0.16);
        base *= rand(0.95, 1.03);
      }
    }
    this.seal(e);
  }

  /** Night crickets: pulse groups ("chirp-chirp-chirp") from a couple of spots. */
  protected crickets(): void {
    const e = this.open('amb', 1, { pan: rand(-0.7, 0.7) });
    if (!e) return;
    const f = rand(4200, 4900);
    const groups = 3 + ((Math.random() * 4) | 0);
    const gap = rand(0.35, 0.55);
    for (let g = 0; g < groups; g++) {
      for (let k = 0; k < 3; k++) this.tn(e, { at: g * gap + k * 0.035, dur: 0.028, f, vol: 0.05, attack: 0.004 });
    }
    this.seal(e);
  }

  /** A warm daytime insect buzz with a wing-beat flutter. */
  protected insectBuzz(): void {
    const e = this.open('amb', 1, { pan: rand(-0.8, 0.8) });
    if (!e) return;
    const dur = rand(0.8, 1.6);
    this.vox(e, { dur, vol: 0.035, pitch: [rand(180, 240), rand(200, 260), rand(170, 230)], type: 'sawtooth', attack: dur * 0.3, release: dur * 0.4, formants: [[[2400], 3, 1], [[4200], 4, 0.5]], vib: [rand(3, 6), 60] });
    this.seal(e);
  }

  /** A soft two-note owl hoot, low with gentle vibrato. */
  protected owlHoot(): void {
    const e = this.open('amb', 1, { pan: rand(-0.7, 0.7) });
    if (!e) return;
    const f = rand(340, 400);
    this.vox(e, { dur: 0.35, vol: 0.05, pitch: [f, f * 1.03, f * 0.96], type: 'triangle', attack: 0.06, formants: [[[f * 1.2], 2, 1]], vib: [6, 10], direct: 1 });
    this.vox(e, { at: 0.5, dur: 0.5, vol: 0.045, pitch: [f * 0.98, f, f * 0.9], type: 'triangle', attack: 0.08, formants: [[[f * 1.2], 2, 1]], vib: [6, 10], direct: 1 });
    this.seal(e);
  }

  /** A low throaty frog croak — two quick rasps. */
  protected frogCroak(): void {
    const e = this.open('amb', 1, { pan: rand(-0.7, 0.7) });
    if (!e) return;
    const f = rand(95, 140);
    for (const at of [0, 0.2]) {
      this.vox(e, { at, dur: 0.14, vol: 0.16, pitch: [f, f * 0.85], attack: 0.01, formants: [[[600], 4, 1], [[1400], 5, 0.4]], rough: [25, 120], direct: 0.4 });
    }
    this.seal(e);
  }

  /** Underground dread: moans, reversed swells, echoing drips, far rockfalls
   *  and the occasional unseen footsteps. */
  protected caveCue(): void {
    const r = Math.random();
    const e = this.open('amb', 1, { pan: rand(-0.8, 0.8) });
    if (!e) return;
    if (r < 0.25) {
      // a low, slowly-wavering moan — the classic cave unease
      const dur = rand(2.6, 4.6);
      const b = rand(58, 100);
      this.vox(e, { dur, vol: 0.3, pitch: [b, b * 1.07, b * 0.94], type: 'sawtooth', attack: dur * 0.4, release: dur * 0.5, formants: [[[380, 300], 3, 1], [[700], 4, 0.3]], vib: [0.7, 30], breath: 0.1 });
    } else if (r < 0.45) {
      // a reversed swell that stops dead
      const dur = rand(1.5, 2.6);
      this.nz(e, { dur, vol: 0.14, color: 'pink', type: 'bandpass', f: 300, f1: 1800, q: 1.5, attack: dur - 0.02 });
      this.tn(e, { dur, f: rand(180, 260), f1: rand(300, 420), vol: 0.03, type: 'triangle', attack: dur - 0.02 });
    } else if (r < 0.7) {
      // a lone drip, echoing into the reverb
      const f = rand(1400, 2200);
      this.tn(e, { dur: 0.08, f: f * 0.7, f1: f, glide: 0.02, vol: 0.16 });
      this.tn(e, { at: rand(0.3, 0.9), dur: 0.07, f: f * 0.8, f1: f * 1.1, glide: 0.02, vol: 0.08 });
    } else if (r < 0.87) {
      // distant rockfall rumble with a trickle of pebbles
      this.nz(e, { dur: rand(1.4, 2.4), vol: 0.22, color: 'brown', type: 'lowpass', f: 200, f1: 60, curve: this.grains(8, 0.3, 1.2, 0.4) });
      this.nz(e, { at: 0.3, dur: 1, vol: 0.06, color: 'pink', type: 'bandpass', f: 1500, curve: this.grains(10, 0.95) });
    } else {
      // footsteps somewhere in the dark
      for (let i = 0; i < 3; i++) {
        this.nz(e, { at: i * rand(0.45, 0.55), dur: 0.14, vol: 0.4, color: 'pink', type: 'bandpass', f: 1100, q: 0.8, curve: this.grains(6, 0.9, 1.3) });
      }
    }
    this.seal(e);
  }

  /** Nether ambience: lava pops, a far roar, or a ghostly wail. */
  protected netherCue(): void {
    const r = Math.random();
    // each biome has its own voice; the wastes keep the classic mix below
    switch (this.netherBiome()) {
      case 'crimson': if (r < 0.55) { this.crimsonGrowl(); return; } break;
      case 'warped': if (r < 0.7) { this.warpedChime(); return; } break;
      case 'soul': if (r < 0.75) { this.soulWhisper(); return; } break;
      case 'basalt': if (r < 0.6) { this.basaltBoom(); return; } break;
    }
    if (r < 0.45) {
      const e = this.open('amb', rand(0.4, 0.9), { pan: rand(-0.8, 0.8) });
      if (!e) return;
      const n = 1 + ((Math.random() * 3) | 0);
      for (let i = 0; i < n; i++) {
        this.tn(e, { at: i * rand(0.1, 0.3), dur: 0.06, f: rand(160, 300), f1: rand(500, 900), glide: 0.03, vol: 0.1 });
        this.nz(e, { at: i * 0.2, dur: 0.3, vol: 0.08, color: 'pink', type: 'bandpass', f: 1800, curve: this.grains(8, 0.9, 1.2) });
      }
      this.seal(e);
    } else if (r < 0.75) {
      const e = this.open('amb', 1, { pan: rand(-0.6, 0.6) });
      if (!e) return;
      const dur = rand(2.5, 4);
      this.nz(e, { dur, vol: 0.2, color: 'brown', type: 'lowpass', f: 260, f1: 90, attack: dur * 0.35 });
      this.tn(e, { dur, f: rand(40, 55), f1: rand(32, 40), vol: 0.07, attack: dur * 0.3 });
      this.seal(e);
    } else {
      this.mobSound('emberghast', rand(0.12, 0.25), 'idle', rand(-0.8, 0.8));
    }
  }


  /** A gust of wind passing. */
  protected windGust(dur: number, vol: number, dark: boolean): void {
    const e = this.open('amb', vol, { pan: rand(-0.5, 0.5) });
    if (!e) return;
    this.nz(e, { dur, vol: 1, color: 'pink', type: 'bandpass', f: dark ? 320 : 480, f1: dark ? 200 : 300, q: 0.9, attack: dur * 0.45 });
    this.nz(e, { dur: dur * 0.8, vol: 0.4, type: 'bandpass', f: dark ? 900 : 1300, f1: 700, q: 3, attack: dur * 0.4 });
  }
}
