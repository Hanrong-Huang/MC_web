// Foley: what the player does to the world. Footsteps, digging and placing per
// material, tools, doors, eating, water, and the interface.

import { SoundClass, def, hasDef } from '../Blocks';
import type { Inst, MNote } from './score';
import { MobVoices } from './MobVoices';
import { NONE } from './Instruments';
import { Ev, chance, clamp, rand } from './Synth';

export type SfxName =
  | 'pop' | 'hurt' | 'hit' | 'eat' | 'burp' | 'click' | 'select' | 'fail' | 'craft' | 'level'
  | 'doorOpen' | 'doorClose' | 'plateOn' | 'plateOff'
  | 'ironDoorOpen' | 'ironDoorClose' | 'fizz'
  | 'explode' | 'bow' | 'snap' | 'fuse' | 'arrowHit' | 'whoosh' | 'lowdur'
  | 'thunder' | 'rain' | 'splash' | 'hoof' | 'mount'
  | 'submerge' | 'emerge'
  | 'chestOpen' | 'chestClose' | 'advancement' | 'equip' | 'lavaPop' | 'bubble'
  | 'jump' | 'death' | 'drink' | 'ignite' | 'bell' | 'crackle'
  | 'orbThrow' | 'orbOpen' | 'orbWobble' | 'orbClick' | 'orbRelease' | 'orbRecall'
  | 'portalTravel' | 'portalLight' | 'portalFizz' | 'anchorCharge' | 'anchorSet' | 'anchorDeplete'
  | 'fireCharge' | 'smith' | 'paddle' | 'goatHorn';


/** Footstep gait: sprinting lands harder and brighter, sneaking barely scuffs. */
export type Gait = 'walk' | 'sprint' | 'sneak';

/** Interface sound names for AudioEngine.ui(). */
export type UiSfx =
  | 'hover' | 'open' | 'close' | 'pickup' | 'place' | 'toggleOn' | 'toggleOff'
  | 'tab' | 'swipe' | 'created' | 'loaded' | 'shutter';
const UI_GAIN: Partial<Record<UiSfx, number>> = {
  hover: 4, open: 1.3, close: 1.3, pickup: 3.2, place: 3.2, toggleOn: 2.6, toggleOff: 2.6,
  tab: 2.2, swipe: 1.6, created: 1.4, loaded: 1.5, shutter: 1.6,
};
const UI_GAP: Partial<Record<UiSfx, number>> = { hover: 0.04, pickup: 0.03, place: 0.03, tab: 0.05, open: 0.1, close: 0.1 };


/** Finer material than Blocks' SoundClass, resolved per block id. */
type Mat = 'grass' | 'plant' | 'leaves' | 'dirt' | 'gravel' | 'mud' | 'sand' | 'snow' | 'wood' | 'bamboo' | 'stone' | 'metal' | 'glass' | 'ice'
  | 'wool' | 'fungus' | 'nether' | 'soul' | 'amethyst' | 'none';
type Act = 'hit' | 'break' | 'place';


/** effects that belong to the menus, not the world: no room, no water over them */
const MENU = new Set<SfxName>(['click', 'select', 'fail', 'lowdur', 'advancement']);

// per-sound loudness trims, balanced against each other by offline renders
export const SFX_GAIN: Partial<Record<SfxName, number>> = {
  pop: 4.5, hit: 1.7, click: 3.5, select: 5, fail: 0.7, plateOn: 1.4, plateOff: 1.4, bow: 1.9,
  snap: 1.8, arrowHit: 1.8, hoof: 1.2, doorOpen: 0.6, doorClose: 0.4, ironDoorOpen: 0.6, ironDoorClose: 0.4, chestClose: 0.35, mount: 0.35,
  submerge: 1.6, emerge: 1.6, splash: 0.6, paddle: 0.45, whoosh: 1.6, lavaPop: 3, bubble: 5, hurt: 1.6,
  thunder: 0.8, jump: 1.6, drink: 1.4, ignite: 1.2, bell: 0.9, crackle: 1.6, goatHorn: 1.3,
};
// material trims: [break/place/hit, step] — evens out how loud each texture reads
const MAT_GAIN: Record<Mat, [number, number]> = {
  stone: [0.95, 1.89], wood: [0.87, 1.05], bamboo: [0.79, 1.17], grass: [0.85, 1.23], plant: [0.89, 1.23], leaves: [0.99, 1.62], dirt: [1.04, 1.42], gravel: [1.50, 1.98], mud: [0.66, 1.05],
  sand: [0.50, 0.80], soul: [0.50, 0.85], snow: [1.64, 2.26], wool: [1.10, 1.27], fungus: [0.78, 1.11], metal: [0.57, 0.94],
  glass: [0.63, 2.22], ice: [0.71, 2.18], nether: [0.76, 1.20], amethyst: [0.70, 1.55], none: [0, 0],
};


export abstract class Foley extends MobVoices {
  /** MIDI tonic of the music playing now, for effects that sing along. */
  protected songKey(): number { return 53; }
  abstract setRain(kind: 'off' | 'rain' | 'thunder', intensity?: number, sheltered?: boolean): void;

  // ==========================================================================
  // block materials: dig / break / place / step
  // ==========================================================================

  private mats = new Map<string, Mat>();
  /** Refine a SoundClass into a material using the block's name (by pattern, so
   *  blocks added later land on something sensible). */
  protected matFor(cls: SoundClass, id?: number): Mat {
    if (id === undefined || !hasDef(id)) return cls;
    const key = `${id}:${cls}`;
    let m = this.mats.get(key);
    if (!m) { m = this.matOf(cls, def(id).name); this.mats.set(key, m); }
    return m;
  }
  private matOf(cls: SoundClass, n: string): Mat {
    if (/amethyst|crystal|geode/.test(n)) return 'amethyst';
    if (/bamboo/.test(n)) return 'bamboo';
    if (/^(dirt|farmland|grass_path|podzol|rooted|mycelium)/.test(n)) return 'dirt';
    if (/mud|clay|peat|silt/.test(n)) return 'mud';
    if (n === 'gravel' || /coral_block|cobbled_shell/.test(n)) return 'gravel';
    if (/^snow|powder_snow/.test(n)) return 'snow';
    if (/leaves|leaf_litter|petals|hay_/.test(n)) return 'leaves';
    if (/moss|wool|carpet|paper_lantern|cactus|^bed|cake|sponge/.test(n)) return 'wool';
    if (/mushroom_(block|stem)|_cap$|shroomlight|wart_block/.test(n)) return 'fungus';
    if (/(^|_)ice$/.test(n)) return 'ice';
    if (n === 'glass_pane') return 'glass';
    if (/^(anvil|lantern|soul_lantern|iron_|gold_block|diamond_block|emerald_block|netherite_block|chain|copper_block)/.test(n)) return 'metal';
    if (/netherrack|nether_quartz|^magma|nether_bricks|nylium|nether_gold/.test(n)) return 'nether';
    if (/^soul_(sand|soil)/.test(n)) return 'soul';
    if (cls === 'grass' && n !== 'grass_block' && n !== 'tnt') return 'plant';
    return cls;
  }

  /** A recorded drum under an effect, for weight no oscillator has. Silent until
   *  the drums have loaded (the painted layers carry the effect alone). */
  protected boom(file: string, at: number, vol: number, o: { pan?: number; rate?: number; hold?: number; rel?: number; lp?: number } = {}): void {
    if (this.sfx) this.samples?.hit(file, 'drums', at, vol, this.sfx, o);
  }

  private popRun = 0;
  private popAt = -9;
  private turns = new Map<string, number>();
  /** Round robin with a shuffle: one of 0..n-1, never the same twice running. */
  protected turn(key: string, n: number): number {
    const last = this.turns.get(key) ?? -1;
    let k = (Math.random() * (n - 1)) | 0;
    if (k >= last && last >= 0) k++;
    this.turns.set(key, k);
    return k;
  }

  /** Dig/place sound for a block sound class. vol ≤ 0.3 reads as a mining hit,
   *  otherwise a break/place; pass the block id for finer materials. */
  dig(cls: SoundClass, vol: number, pitch = 1, id?: number): void {
    this.ensure();
    const act: Act = vol <= 0.3 ? 'hit' : vol < 0.95 ? 'place' : 'break';
    if (act === 'hit' && !this.gate('dighit', 0.05)) return;
    this.material(this.matFor(cls, id), act, vol, pitch);
  }

  /** How wet the ground is where the player stands, 0..1. */
  protected wetness(): number { return 0; }
  private foot = 1;

  /** Footstep on a block: a heel, then the ball of the foot a moment later, left
   *  and right in turn. Sprinting lands harder and closer together with a scuff;
   *  sneaking barely rolls the foot down. */
  step(cls: SoundClass, id?: number, gait: Gait = 'walk'): void {
    if (!this.gate('step', 0.06)) return;
    this.ensure();
    if (!this.ctx) return;
    let m = this.matFor(cls, id);
    if (m === 'none') m = 'stone';
    this.foot = -this.foot;
    const vol = (gait === 'sprint' ? 0.21 : gait === 'sneak' ? 0.07 : 0.15) * rand(0.86, 1.1);
    const e = this.open('sfx', vol * MAT_GAIN[m][1], { pan: this.foot * 0.09 + rand(-0.03, 0.03) });
    if (!e) return;
    const v = this.turn('step:' + m, 5);
    const p = (0.93 + v * 0.035) * (1 + this.foot * 0.018) * (gait === 'sprint' ? 1.06 : gait === 'sneak' ? 0.9 : 1);
    const roll = gait === 'sprint' ? rand(0.028, 0.042) : gait === 'sneak' ? rand(0.09, 0.13) : rand(0.055, 0.08);
    this.contact(e, 0, m, p, 1, v);
    this.contact(e, roll, m, p * 1.16, gait === 'sneak' ? 0.75 : 0.55, (v + 2) % 5);
    if (gait === 'sprint' && chance(0.6)) this.nz(e, { at: roll + 0.02, dur: 0.1, vol: 0.28, color: 'pink', type: 'bandpass', f: rand(1300, 2300), q: 0.8, attack: 0.025 });
    const wet = this.wetness();
    if (wet > 0.2 && m !== 'snow') {
      // the ground is running with rain: a small slap and a spatter
      this.nz(e, { at: 0.012, dur: 0.12, vol: 0.4 * wet, type: 'bandpass', f: 1500 * p, f1: 700, q: 0.8, attack: 0.008 });
      this.nz(e, { at: 0.05, dur: 0.12, vol: 0.16 * wet, type: 'highpass', f: 3400, curve: this.grains(5, 0.85) });
    }
    this.seal(e);
  }

  /** One touch of a sole on a material. */
  private contact(e: Ev, at: number, m: Mat, p: number, k: number, v: number): void {
    const thud = (f: number, vol: number, dur = 0.07): void => { this.tn(e, { at, dur, f: f * p, f1: f * 0.55, vol: vol * k, attack: 0.003 }); };
    const grit = (o: { f: number; q?: number; vol: number; dur: number; n: number; sharp: number; f1?: number; floor?: number; type?: BiquadFilterType; color?: 'white' | 'pink' }): void =>
      this.nz(e, { at, dur: o.dur, vol: o.vol * k, color: o.color ?? 'pink', type: o.type ?? 'bandpass', f: o.f * p, f1: o.f1, q: o.q ?? 0.8, curve: this.grains(o.n, o.sharp, 1.2, o.floor ?? 0.1) });
    switch (m) {
      case 'stone': grit({ f: 1900 + v * 160, vol: 0.75, dur: 0.075, n: 2, sharp: 0.85, f1: 900 }); this.nz(e, { at, dur: 0.02, vol: 0.4 * k, type: 'bandpass', f: 2500 * p, q: 1.2 }); thud(165, 0.16, 0.055); break;
      case 'wood':
        this.tn(e, { at, dur: 0.1, f: (185 + v * 14) * p, f1: 160 * p, vol: 0.34 * k, attack: 0.003 });
        this.tn(e, { at, dur: 0.055, f: (440 + v * 22) * p, vol: 0.13 * k, attack: 0.002 });
        grit({ f: 950, vol: 0.32, dur: 0.06, n: 2, sharp: 0.8 });
        if (v === 3 && at === 0 && chance(0.3)) this.creak(e, 0.04, 0.12, 60, 78, 0.05, 0.9); // a board that gives
        break;
      case 'bamboo':
        for (const [mm, vv] of [[1, 0.26], [2.8, 0.1]]) this.tn(e, { at, dur: 0.09 / mm + 0.03, f: (300 + v * 24) * mm * p, vol: vv * k, attack: 0.002 });
        grit({ f: 1500, vol: 0.25, dur: 0.05, n: 2, sharp: 0.9 });
        break;
      case 'grass': case 'plant': grit({ f: 2300 + v * 200, vol: 0.75, dur: 0.13, n: 7, sharp: 0.85, color: 'white' }); this.nz(e, { at, dur: 0.09, vol: 0.34 * k, color: 'pink', type: 'lowpass', f: 520 * p, attack: 0.01 }); thud(105, 0.1, 0.08); break;
      case 'leaves': grit({ f: 2700 + v * 260, vol: 0.85, dur: 0.16, n: 10, sharp: 0.94, color: 'white', floor: 0.04 }); grit({ f: 1100, vol: 0.4, dur: 0.12, n: 5, sharp: 0.8 }); break;
      case 'dirt': grit({ f: 820 + v * 70, vol: 0.85, dur: 0.1, n: 5, sharp: 0.7 }); this.nz(e, { at, dur: 0.08, vol: 0.5 * k, color: 'brown', type: 'lowpass', f: 330 * p }); thud(115, 0.17, 0.08); break;
      case 'gravel': grit({ f: 1500 + v * 140, vol: 0.95, dur: 0.14, n: 9, sharp: 0.96, floor: 0.03 }); grit({ f: 3300, vol: 0.22, dur: 0.1, n: 5, sharp: 0.97, floor: 0 }); thud(110, 0.1); break;
      case 'mud':
        this.nz(e, { at, dur: 0.13, vol: 0.6 * k, color: 'pink', type: 'lowpass', f: 620 * p, f1: 240, attack: 0.012 });
        this.tn(e, { at: at + 0.05, dur: 0.07, f: (190 + v * 20) * p, f1: 420 * p, glide: 0.05, vol: 0.12 * k, attack: 0.012 }); // the foot pulling free
        thud(90, 0.18, 0.09);
        break;
      case 'sand': case 'soul':
        this.nz(e, { at, dur: 0.15, vol: 0.5 * k, type: 'bandpass', f: (3300 + v * 250) * p, f1: 2300, q: 0.5, curve: this.grains(9, 0.4, 1, 0.35) });
        this.nz(e, { at, dur: 0.1, vol: 0.42 * k, color: 'pink', type: 'lowpass', f: 640 * p, attack: 0.015 });
        if (m === 'soul' && at === 0 && chance(0.25)) this.vox(e, { dur: 0.45, vol: 0.05, pitch: [rand(170, 220), rand(140, 170)], type: 'triangle', formants: [[[400, 700], 4, 1]], vib: [5, 20], attack: 0.1 });
        break;
      case 'snow': // the crust gives with a creaking crunch
        this.nz(e, { at, dur: 0.15, vol: 0.75 * k, color: 'pink', type: 'bandpass', f: (900 + v * 90) * p, f1: 1500, q: 1.7, curve: this.grains(9, 0.55, 0.9, 0.25) });
        this.nz(e, { at, dur: 0.1, vol: 0.13 * k, type: 'bandpass', f: 3600 * p, q: 1, curve: this.grains(7, 0.8) });
        this.nz(e, { at, dur: 0.08, vol: 0.24 * k, color: 'brown', type: 'lowpass', f: 380 });
        break;
      case 'wool': this.nz(e, { at, dur: 0.11, vol: 0.6 * k, color: 'pink', type: 'lowpass', f: (560 + v * 40) * p, attack: 0.012 }); thud(95, 0.12, 0.08); break;
      case 'fungus': this.tn(e, { at, dur: 0.11, f: (210 + v * 18) * p, f1: 130 * p, vol: 0.22 * k, attack: 0.008 }); this.nz(e, { at, dur: 0.09, vol: 0.4 * k, color: 'pink', type: 'lowpass', f: 700 * p, attack: 0.008 }); break;
      case 'metal':
        [[1, 0.17], [2.76, 0.08], [5.4, 0.035]].forEach(([mm, vv], q) => this.tn(e, { at, dur: (0.16 + v * 0.02) / (1 + q * 0.6), f: (390 + v * 26) * mm * p, vol: vv * k, attack: 0.002 }));
        this.nz(e, { at, dur: 0.018, vol: 0.3 * k, type: 'highpass', f: 2600 }); thud(150, 0.16);
        break;
      case 'glass': case 'ice':
        this.nz(e, { at, dur: 0.02, vol: 0.4 * k, type: 'bandpass', f: 3000 * p, q: 1.6 });
        this.tn(e, { at, dur: 0.06, f: (m === 'ice' ? 1500 : 2300 + v * 160) * p, vol: 0.06 * k, attack: 0.001 });
        grit({ f: m === 'ice' ? 2200 : 1500, vol: 0.35, dur: 0.06, n: 2, sharp: 0.85 }); thud(190, 0.1, 0.05);
        break;
      case 'nether': grit({ f: 700 + v * 70, vol: 0.8, dur: 0.1, n: 3, sharp: 0.7 }); thud(120, 0.24, 0.08); break;
      case 'amethyst': {
        this.nz(e, { at, dur: 0.02, vol: 0.35 * k, type: 'bandpass', f: 2600 * p, q: 1.3 });
        const f = 1318.5 * Math.pow(2, [0, 3, 5, 7, 10][v] / 12);
        this.fm(e, { at, f, ratio: 2.76, index: 0.8, dur: 0.55, vol: 0.07 * k });
        break;
      }
    }
  }

  /** Landing from a fall: a heavy footstep on the material plus a body thump
   *  that deepens with the height fallen. */
  land(cls: SoundClass, id: number | undefined, fall: number): void {
    this.ensure();
    if (!this.ctx) return;
    const m = this.matFor(cls, id);
    const k = clamp((fall - 1.5) / 10, 0, 1);
    const f = this.open('sfx', (0.24 + 0.24 * k) * MAT_GAIN[m === 'none' ? 'stone' : m][1]);
    if (f) { // both feet, not quite together
      const mm = m === 'none' ? 'stone' : m;
      this.contact(f, 0, mm, rand(0.8, 0.88), 1, this.turn('step:' + mm, 5));
      this.contact(f, rand(0.015, 0.03), mm, rand(0.86, 0.94), 0.85, this.turn('step:' + mm, 5));
      if (k > 0.3) this.nz(f, { at: 0.06, dur: 0.3, vol: 0.5 * k, color: 'pink', type: 'bandpass', f: 1500, curve: this.grains(10, 0.9, 1.3, 0.02) });
      this.seal(f);
    }
    const e = this.open('sfx', 0.35 + 0.65 * k);
    if (!e) return;
    this.tn(e, { dur: 0.16 + 0.1 * k, f: 95, f1: 42, vol: 0.4 });
    this.nz(e, { dur: 0.12, vol: 0.25, color: 'brown', type: 'lowpass', f: 380 });
    if (k > 0.2) this.boom('bd1', e.t, 0.5 * k, { rate: 1.15, lp: 900 });
    // a sharp exhale on a hard landing
    if (k > 0.25) this.nz(e, { at: 0.04, dur: 0.18, vol: 0.06 * k, color: 'pink', type: 'bandpass', f: 1300, q: 1.4, attack: 0.03 });
    this.seal(e);
  }

  /** A block being struck, broken or set down. Breaking has a crack and then the
   *  pieces falling; placing has a thunk that settles; mining taps come in five
   *  shades so a long dig never machine-guns. */
  protected material(mat: Mat, act: Act, vol: number, pitch: number): void {
    if (mat === 'none' || !this.ctx) return;
    const [gBreak, gStep] = MAT_GAIN[mat];
    const e = this.open('sfx', vol * (mat === 'glass' && act !== 'break' ? gStep : gBreak) * (act === 'hit' ? 3.2 : 1), { pan: rand(-0.06, 0.06) });
    if (!e) return;
    const v = this.turn(`${act}:${mat}`, 5);
    const p = pitch * (0.92 + v * 0.04) * rand(0.98, 1.02);
    const big = act !== 'hit', broke = act === 'break';
    const len = act === 'hit' ? 0.62 : act === 'place' ? 0.85 : 1;
    const grit = (at: number, dur: number, vv: number, f: number, n: number, sharp: number, o: Partial<{ q: number; f1: number; color: 'white' | 'pink' | 'brown'; type: BiquadFilterType; floor: number }> = {}): void =>
      this.nz(e, { at, dur, vol: vv, color: o.color ?? 'pink', type: o.type ?? 'bandpass', f: f * p, f1: o.f1, q: o.q ?? 0.8, curve: this.grains(n, sharp, 1.3, o.floor ?? 0.06) });
    const body = (f: number, vv: number, dur = 0.09): void => { this.tn(e, { dur, f: f * p, f1: f * 0.5, vol: vv, attack: 0.003 }); };
    if (act === 'place') body(130, 0.2, 0.1);
    switch (mat) {
      case 'stone':
        this.nz(e, { dur: 0.03, vol: 0.5, type: 'bandpass', f: (2300 + v * 160) * p, q: 1.3 });
        grit(0, 0.17 * len, 0.9, 2000, broke ? 7 : 3, 0.85, { f1: 900, q: 0.6 });
        if (broke) { grit(0.07, 0.3, 0.42, 1500, 9, 0.93, { floor: 0 }); body(150, 0.28, 0.1); } else body(170, act === 'hit' ? 0.15 : 0.22, 0.07);
        break;
      case 'nether':
        this.nz(e, { dur: 0.2 * len, vol: 0.8, color: 'pink', type: 'lowpass', f: 1100 * p, f1: 380, curve: this.grains(big ? 9 : 4, 0.7) });
        this.nz(e, { dur: 0.08, vol: 0.3, type: 'bandpass', f: 520 * p, q: 3 });
        body(120, 0.3, 0.1);
        if (broke) grit(0.08, 0.26, 0.4, 900, 7, 0.9, { floor: 0 });
        break;
      case 'wood':
        this.knock(e, 0, (290 + v * 18) * p, big ? 0.5 : 0.4, 0.12 * len + 0.02);
        grit(0, 0.1 * len, 0.3, 900, big ? 5 : 2, 0.75);
        if (broke) { grit(0.02, 0.18, 0.3, 1900, 6, 0.93, { q: 1.4, color: 'white' }); this.knock(e, rand(0.07, 0.11), 210 * p, 0.2, 0.09); }
        break;
      case 'bamboo':
        for (const [mm, vv, d] of [[1, 0.36, 0.14], [2.85, 0.14, 0.07], [5.1, 0.05, 0.04]]) this.tn(e, { dur: d * len, f: (330 + v * 22) * mm * p, vol: vv, attack: 0.002 });
        grit(0, 0.08, 0.25, 1700, 3, 0.9);
        if (broke) { grit(0.03, 0.22, 0.35, 2600, 7, 0.95, { color: 'white', floor: 0 }); this.tn(e, { at: 0.1, dur: 0.1, f: 410 * p, vol: 0.12, attack: 0.002 }); }
        break;
      case 'grass': case 'plant': {
        const hi = mat === 'plant' ? 1.3 : 1;
        grit(0, 0.2 * len, 0.9, 2500 * hi, big ? 15 : 7, 0.85, { color: 'white' });
        this.nz(e, { dur: 0.12 * len, vol: 0.28, color: 'pink', type: 'lowpass', f: 600 * p, attack: 0.01 });
        if (big && mat === 'plant') this.tn(e, { dur: 0.03, f: 1400 * p, f1: 700, vol: 0.06 }); // the stem snapping
        if (mat === 'grass' && broke) grit(0.06, 0.18, 0.4, 900, 6, 0.8);
        break;
      }
      case 'leaves':
        grit(0, 0.26 * len, 0.9, 2800, big ? 20 : 8, 0.94, { color: 'white', floor: 0.03 });
        grit(0.02, 0.22 * len, 0.35, 1200, big ? 8 : 3, 0.85);
        break;
      case 'dirt':
        grit(0, 0.16 * len, 0.95, 900, big ? 10 : 5, 0.75);
        this.nz(e, { dur: 0.1, vol: 0.55, color: 'brown', type: 'lowpass', f: 360 * p });
        body(110, big ? 0.24 : 0.14, 0.09);
        if (broke) grit(0.09, 0.2, 0.35, 1400, 8, 0.93, { floor: 0 });
        break;
      case 'gravel':
        grit(0, 0.19 * len, 0.95, 1350, big ? 16 : 8, 0.95, { q: 0.7, floor: 0.04 });
        this.nz(e, { dur: 0.08, vol: 0.4, color: 'brown', type: 'lowpass', f: 380 * p });
        if (broke) grit(0.1, 0.28, 0.4, 2100, 12, 0.97, { floor: 0 });
        break;
      case 'mud':
        this.nz(e, { dur: 0.2 * len, vol: 0.75, color: 'pink', type: 'lowpass', f: 800 * p, f1: 240, attack: 0.01 });
        this.tn(e, { at: 0.05, dur: 0.1, f: 180 * p, f1: 480 * p, glide: 0.07, vol: 0.16, attack: 0.015 });
        body(95, 0.22, 0.12);
        break;
      case 'sand': case 'soul':
        this.nz(e, { dur: 0.24 * len, vol: 0.55, type: 'highpass', f: 2000 * p, type2: 'lowpass', f2: 7000, curve: this.grains(big ? 22 : 11, 0.55, 1.1, 0.25) });
        this.nz(e, { dur: 0.12 * len, vol: 0.34, color: 'pink', type: 'lowpass', f: 900 * p, attack: 0.015 });
        if (broke) this.nz(e, { at: 0.1, dur: 0.3, vol: 0.2, type: 'bandpass', f: 3800, f1: 2400, q: 0.6, attack: 0.05 }); // grains running back in
        if (mat === 'soul' && chance(0.6)) this.vox(e, { dur: 0.45, vol: 0.05, pitch: [rand(170, 220), rand(140, 170)], type: 'triangle', formants: [[[400, 700], 4, 1]], vib: [5, 20], attack: 0.1 });
        break;
      case 'snow':
        this.nz(e, { dur: 0.18 * len, vol: 0.85, color: 'pink', type: 'bandpass', f: 1050 * p, q: 1.4, type2: 'lowpass', f2: 3000, curve: this.grains(big ? 12 : 7, 0.6, 1.2, 0.2) });
        this.nz(e, { dur: 0.12 * len, vol: 0.24, color: 'brown', type: 'lowpass', f: 380 });
        break;
      case 'wool':
        this.nz(e, { dur: 0.16 * len, vol: 0.55, color: 'pink', type: 'lowpass', f: 750 * p, curve: this.grains(4, 0.3, 1.2, 0.35) });
        grit(0, 0.1, 0.12, 1800, 5, 0.5, { color: 'white' });
        break;
      case 'fungus':
        this.tn(e, { dur: 0.16 * len, f: 230 * p, f1: 120 * p, vol: 0.3, attack: 0.006 });
        this.nz(e, { dur: 0.13 * len, vol: 0.5, color: 'pink', type: 'lowpass', f: 800 * p, f1: 350, attack: 0.006 });
        if (broke) this.nz(e, { at: 0.05, dur: 0.3, vol: 0.12, type: 'bandpass', f: 3000, q: 0.7, attack: 0.06 }); // a puff of spores
        break;
      case 'metal': {
        this.nz(e, { dur: 0.025, vol: 0.45, type: 'highpass', f: 2800 });
        const base = (520 + v * 24) * p, ring = (big ? 0.6 : 0.25) * len;
        [[1, 0.2], [2.76, 0.12], [5.4, 0.06], [8.93, 0.03]].forEach(([m, vv], k) => this.tn(e, { dur: ring / (1 + k * 0.5), f: base * m, vol: vv, attack: 0.002 }));
        body(160, 0.2, 0.07);
        break;
      }
      case 'glass': case 'ice': {
        if (broke) {
          // shatter: a burst of bright shards over a gritty hiss, the last ones late
          this.nz(e, { dur: 0.42, vol: 0.5, type: 'highpass', f: 3000, curve: this.grains(18, 0.95, 1.8) });
          for (let i = 0; i < 8; i++) this.tn(e, { at: Math.pow(Math.random(), 1.7) * 0.36, dur: rand(0.06, 0.28), f: rand(2000, 5800) * p * (mat === 'ice' ? 0.7 : 1), vol: rand(0.025, 0.07), attack: 0.002 });
          body(220, 0.2, 0.06);
        } else {
          this.nz(e, { dur: 0.03, vol: 0.45, type: 'bandpass', f: 2900 * p, q: 1.5 });
          this.nz(e, { dur: 0.1 * len, vol: 0.4, color: 'pink', type: 'lowpass', f: 1700 * p, curve: this.grains(3, 0.8) });
          this.tn(e, { dur: 0.07, f: (mat === 'ice' ? 1700 : 3000) * p, vol: 0.05, attack: 0.001 });
        }
        break;
      }
      case 'amethyst': {
        this.nz(e, { dur: 0.03, vol: 0.4, type: 'bandpass', f: 2600 * p, q: 1.3 });
        const notes = [0, 3, 5, 7, 10, 12];
        const n = broke ? 4 : big ? 3 : 1;
        for (let i = 0; i < n; i++) this.fm(e, { at: i * 0.05, f: 1318.5 * Math.pow(2, notes[(v + i * 2) % 6] / 12), ratio: 2.76, index: 0.9, dur: big ? 1.1 : 0.6, vol: 0.09 });
        break;
      }
    }
    this.seal(e);
  }

  // ==========================================================================
  // one-shot effects
  // ==========================================================================

  /** Note block: its instrument (picked by the block beneath) at pitch step
   *  0..24, F#3 up two octaves like vanilla. Harp/flute use the sample bank
   *  when it has loaded; everything else is synthesized. vol scales by distance. */
  noteBlock(inst: string, pitch: number, vol = 1): void {
    this.ensure();
    const ctx = this.ctx, to = this.sfx;
    if (!ctx || !to || vol <= 0.01) return;
    const at = ctx.currentTime + 0.01;
    const m = 54 + clamp(Math.round(pitch), 0, 24), v = 0.5 * clamp(vol, 0, 1.2);
    const sampled = this.samples?.ready() ?? NONE;
    if (inst === 'flute' || inst === 'harp' || inst === 'bell') void this.samples?.need([inst === 'bell' ? 'bell' : inst]);
    const n = (i: Inst, mm: number, d: number, vv = v): void => this.note({ t: 0, i, m: mm, v: vv, d, p: 0 }, at, to, sampled);
    switch (inst) {
      case 'bass': n('bass', m - 24, 0.45, v * 1.3); break;
      case 'basedrum': n('tom', m - 18, 0.3, v * 1.4); break;
      case 'bell': n('bell', m + 24, 1.2, v * 0.8); break;
      case 'flute': n('flute', m + 12, 0.45); break;
      case 'chime': n('celesta', m + 24, 1.4, v * 0.8); break;
      case 'guitar': n('epiano', m - 12, 0.5); break;
      case 'xylophone': n('musicbox', m + 24, 0.3); break;
      case 'iron_xylophone': n('celesta', m, 0.4); break;
      case 'cow_bell': n('bell', m + 12, 0.3, v * 0.7); break;
      case 'didgeridoo': n('drone', m - 24, 0.7, v * 1.3); break;
      case 'banjo': n('harp', m, 0.25); break;
      case 'pling': n('epiano', m, 0.8); break;
      case 'snare': case 'hat': case 'bit': {
        const e = this.open('sfx', v);
        if (!e) return;
        const k = Math.pow(2, (m - 66) / 12);
        if (inst === 'snare') {
          this.nz(e, { dur: 0.16, vol: 0.55, type: 'bandpass', f: 1500 * k, q: 0.9 });
          this.tn(e, { dur: 0.07, f: 190 * k, f1: 150 * k, vol: 0.2 });
        } else if (inst === 'hat') {
          this.nz(e, { dur: 0.05, vol: 0.45, type: 'highpass', f: 5200 * k });
        } else {
          this.tn(e, { dur: 0.22, f: 440 * k, vol: 0.14, type: 'square', attack: 0.002 });
        }
        this.seal(e);
        break;
      }
      default: n('harp', m, 0.8);
    }
  }

  /** Play a named effect; vol (0..1) scales it, e.g. for distance. */
  play(name: SfxName, vol = 1): void {
    this.ensure();
    if (!this.ctx) return;
    const gaps: Partial<Record<SfxName, number>> = {
      pop: 0.035, select: 0.03, click: 0.025, hit: 0.04, eat: 0.07, splash: 0.08, arrowHit: 0.03,
      hoof: 0.05, fuse: 0.12, bubble: 0.03, lavaPop: 0.05, fail: 0.08, level: 0.1,
    };
    const g = gaps[name];
    if (g !== undefined && !this.gate(name, g)) return;
    if (name === 'rain') { this.setRain('rain', 0.5); return; }
    const e = this.open(MENU.has(name) ? 'ui' : 'sfx', (SFX_GAIN[name] ?? 1) * clamp(vol, 0, 1.5));
    if (!e) return;
    this.level = clamp(vol, 0, 1);
    // a very quiet splash is an oar or a wading leg, not a body going in
    if (name === 'splash' && vol < 0.25) e.out.gain.value *= 3.4;
    this.buildSfx(e, name === 'splash' && vol < 0.25 ? 'paddle' : name);
    this.seal(e);
  }

  protected buildSfx(e: Ev, name: SfxName): void {
    switch (name) {
      case 'pop': {
        // item pickup: a soft bubble. Scooping up several in a row climbs a
        // pentatonic ladder, so clearing a floor of drops plays a little run
        const now = this.ctx!.currentTime;
        this.popRun = now - this.popAt < 0.7 ? Math.min(this.popRun + 1, 9) : 0;
        this.popAt = now;
        const PENTA = [0, 2, 4, 7, 9];
        const f = 494 * Math.pow(2, (PENTA[this.popRun % 5] + 12 * Math.floor(this.popRun / 5)) / 12) * rand(0.985, 1.015);
        this.tn(e, { dur: 0.075, f, f1: f * 2, glide: 0.035, vol: 0.18, attack: 0.002 });
        this.tn(e, { dur: 0.05, f: f * 2, f1: f * 3.9, glide: 0.03, vol: 0.045 });
        this.nz(e, { dur: 0.012, vol: 0.05, type: 'highpass', f: 3000 });
        break;
      }
      case 'hurt': {
        // the player's "oof": a short voiced grunt plus a body thump
        const p = rand(0.94, 1.08);
        this.vox(e, {
          dur: 0.22, vol: 0.6, pitch: [205 * p, 228 * p, 150 * p], attack: 0.008, release: 0.12,
          formants: [[[640, 560], 5, 1], [[1100, 950], 6, 0.55], [[2450], 8, 0.15]],
          rough: [32, 30], breath: 0.1, direct: 0.25,
        });
        this.tn(e, { dur: 0.1, f: 115, f1: 55, vol: 0.3 });
        this.nz(e, { dur: 0.06, vol: 0.25, color: 'pink', type: 'lowpass', f: 900 });
        this.duck(0.25, 0.1, 0.8);
        break;
      }
      case 'hit': {
        // a blow landing: sub thump, flesh slap, a little swish; three weights in rotation
        const v = this.turn('hit', 3), p = 0.92 + v * 0.08;
        this.tn(e, { dur: 0.13, f: 150 * p, f1: 52, vol: 0.42 });
        this.nz(e, { dur: 0.09, vol: 0.45, color: 'pink', type: 'lowpass', f: (1300 + v * 300) * p, f1: 350 });
        this.nz(e, { dur: 0.025, vol: 0.2, type: 'bandpass', f: 2300 * p, q: 1.2 });
        this.nz(e, { dur: 0.1, vol: 0.06, type: 'bandpass', f: 900, f1: 2400, q: 1.5, attack: 0.03 });
        if (v === 2) this.tn(e, { at: 0.012, dur: 0.05, f: 320, f1: 160, vol: 0.12, attack: 0.002 }); // a knuckle of bone
        this.boom('taiko1', e.t, 0.3 * this.level, { rate: 1.5 + v * 0.12, lp: 1500, hold: 0.12, rel: 0.12 });
        break;
      }
      case 'eat': {
        // a munch: crunch, then the jaw closing; bites differ in wetness and size
        const v = this.turn('eat', 4), p = [1, 0.86, 1.14, 0.94][v];
        this.nz(e, { dur: 0.15, vol: 0.55, color: 'pink', type: 'bandpass', f: 1450 * p, q: 1.1, curve: this.grains(5 + v * 2, 0.86, 1.1, 0.12) });
        this.nz(e, { dur: 0.09, vol: 0.14, type: 'highpass', f: 3300, curve: this.grains(4, 0.9) });
        this.tn(e, { dur: 0.07, f: 190 * p, f1: 110, vol: 0.13, attack: 0.01 });
        if (v & 1) this.nz(e, { at: 0.13, dur: 0.07, vol: 0.2, color: 'pink', type: 'bandpass', f: 700 * p, f1: 1100, q: 2.2, attack: 0.02 });
        break;
      }
      case 'burp': {
        this.vox(e, {
          dur: 0.4, vol: 0.3, pitch: [125, 118, 88], attack: 0.02, release: 0.15,
          formants: [[[480, 560], 5, 1], [[850, 900], 6, 0.5]], rough: [26, 70], breath: 0.08, direct: 0.3,
        });
        break;
      }
      case 'click': {
        // UI click: a crisp woody "tock"
        this.tn(e, { dur: 0.035, f: 1650, f1: 1250, vol: 0.14, attack: 0.001 });
        this.tn(e, { dur: 0.05, f: 620, f1: 480, vol: 0.1, attack: 0.001 });
        this.nz(e, { dur: 0.012, vol: 0.12, type: 'bandpass', f: 4000, q: 1 });
        break;
      }
      case 'select': {
        this.tn(e, { dur: 0.03, f: 1900, f1: 1700, vol: 0.05, attack: 0.001 });
        this.nz(e, { dur: 0.01, vol: 0.05, type: 'bandpass', f: 5000, q: 1.5 });
        break;
      }
      case 'fail': {
        this.tn(e, { dur: 0.1, f: 200, f1: 160, vol: 0.12, type: 'square', lp: 1200 });
        this.tn(e, { at: 0.08, dur: 0.14, f: 150, f1: 110, vol: 0.12, type: 'square', lp: 900 });
        break;
      }
      case 'craft': {
        // wooden bench thunk + a light sparkle of the new item
        this.knock(e, 0, 280, 0.45, 0.1);
        this.nz(e, { dur: 0.08, vol: 0.2, color: 'pink', type: 'bandpass', f: 1200, curve: this.grains(4, 0.8) });
        this.fm(e, { at: 0.06, f: 1568, ratio: 3.01, index: 0.6, dur: 0.5, vol: 0.05 });
        this.fm(e, { at: 0.12, f: 2093, ratio: 3.01, index: 0.5, dur: 0.6, vol: 0.04 });
        break;
      }
      case 'level': {
        // two bright notes, a fifth apart, in the key of the music
        const k = 440 * Math.pow(2, (this.songKey() + 24 - 69) / 12);
        this.fm(e, { f: k, ratio: 2, index: 1.1, dur: 0.9, vol: 0.12, idxDur: 0.2 });
        this.fm(e, { at: 0.11, f: k * 1.4983, ratio: 2, index: 1, dur: 1.1, vol: 0.1, idxDur: 0.25 });
        this.fm(e, { at: 0.22, f: k * 2.5198, ratio: 3.5, index: 0.4, dur: 1.2, vol: 0.035 });
        break;
      }
      case 'advancement': {
        // a toast sliding in, and the home motif's rise sung in the key of the music
        this.nz(e, { dur: 0.35, vol: 0.05, type: 'bandpass', f: 700, f1: 2600, q: 1.2, attack: 0.2 });
        const k = 440 * Math.pow(2, (this.songKey() + 12 - 69) / 12);
        [[4, 0.1], [7, 0.23], [12, 0.36], [16, 0.56], [19, 0.6]].forEach(([d, at], i) => {
          const f = k * Math.pow(2, d / 12);
          this.fm(e, { at, f, ratio: 2, index: 0.8, dur: 1.5 - i * 0.08, vol: 0.08 - i * 0.008, idxDur: 0.3 });
          this.fm(e, { at: at + 0.004, f: f * 2, ratio: 4, index: 0.5, dur: 1.1, vol: 0.022 });
        });
        for (const d of [0, 7, 12]) this.tn(e, { at: 0.36, dur: 1.7, f: k * 0.5 * Math.pow(2, d / 12), vol: 0.035, wave: this.padWave ?? undefined, attack: 0.2, lp: 1500 });
        this.duck(0.35, 1, 1.4);
        break;
      }
      case 'equip': {
        // armor on: a cloth rustle with a few chain-mail jingles
        this.nz(e, { dur: 0.22, vol: 0.4, color: 'pink', type: 'bandpass', f: 1400, q: 0.8, curve: this.grains(8, 0.5, 1.2, 0.2) });
        for (let i = 0; i < 4; i++) this.tn(e, { at: rand(0.02, 0.16), dur: rand(0.05, 0.12), f: rand(3200, 6000), vol: 0.03 });
        this.knock(e, 0.02, 220, 0.2, 0.08);
        break;
      }
      case 'doorOpen': {
        // latch click, then a rising hinge creak
        this.knock(e, 0, 520, 0.3, 0.05);
        this.creak(e, 0.03, rand(0.26, 0.34), rand(55, 70), rand(90, 120), 0.07);
        this.knock(e, 0.28, 240, 0.18, 0.1);
        break;
      }
      case 'doorClose': {
        // a short creak into a solid wooden clunk
        this.creak(e, 0, 0.14, rand(95, 110), rand(60, 75), 0.05);
        this.knock(e, 0.12, 190, 0.6, 0.16);
        this.nz(e, { at: 0.12, dur: 0.12, vol: 0.25, color: 'brown', type: 'lowpass', f: 300 });
        break;
      }
      case 'fizz': {
        // a redstone torch burning out: a hiss with a falling whistle
        this.nz(e, { dur: 0.4, vol: 0.35, type: 'highpass', f: 2600, attack: 0.01 });
        this.tn(e, { dur: 0.16, f: 1500, f1: 700, glide: 0.14, vol: 0.05 });
        break;
      }
      case 'ironDoorOpen': {
        // a heavy latch clack, then the iron leaf grinding round on its hinge
        this.knock(e, 0, 330, 0.34, 0.07);
        this.creak(e, 0.02, rand(0.3, 0.36), rand(36, 44), rand(52, 60), 0.05, 0.6);
        for (const [m, v] of [[1, 0.05], [2.76, 0.03], [5.4, 0.015]] as [number, number][]) this.tn(e, { at: 0.02, dur: 0.5, f: 610 * m, vol: v, attack: 0.003 });
        break;
      }
      case 'ironDoorClose': {
        // the leaf swings shut into its frame: a dull clang with a metal ring
        this.creak(e, 0, 0.12, 50, 40, 0.04, 0.6);
        this.knock(e, 0.1, 150, 0.7, 0.2);
        for (const [m, v] of [[1, 0.07], [2.76, 0.035], [5.4, 0.02]] as [number, number][]) this.tn(e, { at: 0.1, dur: 0.7, f: 470 * m, vol: v, attack: 0.002 });
        this.nz(e, { at: 0.1, dur: 0.1, vol: 0.2, color: 'brown', type: 'lowpass', f: 380 });
        break;
      }
      case 'chestOpen': {
        // heavy lid: a slow low creak and a soft settle
        this.knock(e, 0, 300, 0.2, 0.06);
        this.creak(e, 0.02, rand(0.45, 0.55), rand(38, 45), rand(62, 72), 0.08, 0.8);
        this.nz(e, { at: 0.05, dur: 0.3, vol: 0.05, color: 'pink', type: 'bandpass', f: 600, q: 0.8, attack: 0.1 });
        break;
      }
      case 'chestClose': {
        this.creak(e, 0, 0.16, 70, 45, 0.05, 0.8);
        this.knock(e, 0.15, 150, 0.7, 0.18);
        this.nz(e, { at: 0.15, dur: 0.16, vol: 0.35, color: 'brown', type: 'lowpass', f: 260 });
        break;
      }
      case 'plateOn': {
        this.knock(e, 0, 340, 0.3, 0.06);
        this.nz(e, { dur: 0.04, vol: 0.14, color: 'pink', type: 'lowpass', f: 800 });
        break;
      }
      case 'plateOff': {
        this.knock(e, 0, 420, 0.22, 0.05);
        break;
      }
      case 'explode': {
        // crack → roaring body → sub thump → rolling debris tail, into the reverb
        this.nz(e, { dur: 0.06, vol: 0.9, type: 'highpass', f: 1200 });
        this.nz(e, { dur: 1.3, vol: 1.0, color: 'brown', type: 'lowpass', f: 1400, f1: 140, attack: 0.004 });
        this.tn(e, { dur: 0.9, f: 70, f1: 26, vol: 0.85 });
        this.nz(e, { at: 0.05, dur: 2.6, vol: 0.55, color: 'brown', type: 'lowpass', f: 320, f1: 90, curve: this.grains(10, 0.3, 1.3, 0.5) });
        this.nz(e, { at: 0.1, dur: 1.4, vol: 0.18, color: 'pink', type: 'bandpass', f: 1600, q: 0.8, curve: this.grains(26, 0.95, 1.4, 0.05) });
        const k = this.level;
        this.boom('taiko3', e.t, 0.85 * k, { rate: rand(0.55, 0.62), lp: 3200 });
        this.boom('bd2', e.t + 0.01, 0.95 * k, { rate: 0.6 });
        this.boom('bd2', e.t + 0.16, 0.45 * k, { rate: 0.44, lp: 300 });
        this.duck(0.7 * k, 0.6, 2.5);
        break;
      }
      case 'bow': {
        // the limbs snap straight, the string sings, the arrow hisses away
        const p = rand(0.95, 1.06);
        this.tn(e, { dur: 0.06, f: 130 * p, f1: 80, vol: 0.2, attack: 0.002 });
        this.tn(e, { dur: 0.2, f: 196 * p, f1: 178 * p, vol: 0.2, type: 'triangle', lp: 1400 });
        this.tn(e, { dur: 0.09, f: 392 * p, f1: 350 * p, vol: 0.07, type: 'sawtooth', lp: 1800 });
        this.nz(e, { dur: 0.26, vol: 0.2, type: 'bandpass', f: 2700, f1: 600, q: 1.4, attack: 0.012 });
        break;
      }
      case 'arrowHit': {
        // thunk + the shaft quivering
        this.knock(e, 0, 260, 0.45, 0.08);
        const q = this.tn(e, { dur: 0.28, f: 180, vol: 0.08, type: 'triangle' });
        const ctx = this.ctx!;
        const l = ctx.createOscillator();
        l.frequency.value = 34;
        const lg = ctx.createGain();
        lg.gain.value = 60;
        l.connect(lg).connect(q.detune);
        e.nodes.push(lg);
        this.run(e, l, e.t, e.t + 0.3);
        break;
      }
      case 'snap': {
        // something breaks: a dry crack with splinters
        this.nz(e, { dur: 0.12, vol: 0.6, type: 'highpass', f: 1500, curve: this.grains(4, 0.95, 1.6) });
        this.tn(e, { dur: 0.05, f: 900, f1: 200, vol: 0.18, type: 'triangle' });
        this.tn(e, { dur: 0.07, f: 140, f1: 70, vol: 0.2 });
        break;
      }
      case 'fuse': {
        // a lit fuse: sizzling, spitting hiss
        this.nz(e, { dur: 0.05, vol: 0.3, type: 'bandpass', f: 3000, q: 1.2 });
        this.nz(e, { dur: 1.3, vol: 0.2, type: 'highpass', f: 3200, type2: 'lowpass', f2: 9000, curve: this.grains(45, 0.8, 1, 0.45) });
        this.nz(e, { dur: 1.3, vol: 0.06, type: 'bandpass', f: 6000, q: 2, attack: 0.1 });
        break;
      }
      case 'whoosh': {
        // a swing: forehand and backhand in turn
        const v = this.turn('whoosh', 3), p = [0.86, 1, 1.16][v];
        this.nz(e, { dur: 0.22, vol: 0.24, color: 'pink', type: 'bandpass', f: 520 * p, f1: 1900 * p, q: 1.5, attack: 0.09 });
        this.nz(e, { at: 0.05, dur: 0.13, vol: 0.05, type: 'bandpass', f: 2600 * p, f1: 1500, q: 1.2, attack: 0.05 });
        break;
      }
      case 'lowdur': {
        this.tn(e, { dur: 0.08, f: 880, f1: 760, vol: 0.09, type: 'square', lp: 2400 });
        this.tn(e, { at: 0.08, dur: 0.1, f: 660, f1: 520, vol: 0.08, type: 'square', lp: 2000 });
        break;
      }
      case 'thunder': {
        // distant, rolling thunder: a soft muffled onset (only when the strike
        // is close), then overlapping low swells that roll away — never a
        // sharp crack
        const near = this.level;
        if (near > 0.72) {
          this.nz(e, { dur: 0.7, vol: 0.5 * (near - 0.6), color: 'brown', type: 'lowpass', f: 1300, f1: 260, curve: this.grains(9, 0.55, 2, 0.3) });
        }
        const rolls = 2 + ((Math.random() * 3) | 0);
        let at = 0.02;
        for (let i = 0; i < rolls; i++) {
          const dur = rand(2.4, 4.2);
          this.nz(e, {
            at, dur, vol: 0.62 * (1 - i * 0.14), color: 'brown', type: 'lowpass',
            f: 300 * (0.7 + near * 0.6), f1: 85, q: 0.5, curve: this.grains(6, 0.04, 0.8, 0.5),
          });
          at += rand(0.6, 1.5);
        }
        this.tn(e, { at: 0.1, dur: 3.2, f: 46, f1: 29, vol: 0.28, attack: 0.5 });
        this.duck(0.35 * this.level, 1.6, 3.5);
        break;
      }
      case 'paddle': {
        // an oar: the blade bites, the water folds round it, drips off the return
        const p = [0.88, 1, 1.12][this.turn('paddle', 3)];
        this.nz(e, { dur: 0.42, vol: 0.32, type: 'bandpass', f: 420 * p, f1: 950 * p, q: 0.8, attack: 0.07 });
        this.tn(e, { at: 0.03, dur: 0.16, f: 150 * p, f1: 300 * p, glide: 0.13, vol: 0.12, attack: 0.03 });
        this.creak(e, 0, 0.16, 48, 60, 0.03, 0.8); // the rowlock
        for (let i = 0; i < 4; i++) { const f = rand(900, 1900); this.tn(e, { at: rand(0.35, 0.75), dur: 0.045, f, f1: f * 1.5, glide: 0.02, vol: rand(0.015, 0.035), attack: 0.002 }); }
        break;
      }
      case 'splash': {
        // entering water: a hollow plunge, a spray of droplets, then bubbles
        const p = rand(0.85, 1.15);
        this.tn(e, { dur: 0.16, f: 260 * p, f1: 90, vol: 0.2 });
        this.nz(e, { dur: 0.45, vol: 0.4, type: 'bandpass', f: 1100 * p, f1: 600, q: 0.7, attack: 0.015 });
        this.nz(e, { dur: 0.3, vol: 0.22, type: 'highpass', f: 2800, curve: this.grains(14, 0.85, 1.4) });
        for (let i = 0; i < 6; i++) {
          const f = rand(900, 2400);
          this.tn(e, { at: rand(0.08, 0.45), dur: rand(0.03, 0.06), f, f1: f * rand(1.3, 1.8), vol: rand(0.015, 0.035), attack: 0.002 });
        }
        this.bubbles(e, 5, 0.4, 0.05);
        break;
      }
      case 'bubble': {
        this.bubbles(e, 1, 0, 0.07);
        break;
      }
      case 'submerge': {
        this.nz(e, { dur: 0.45, vol: 0.4, type: 'lowpass', f: 900, f1: 180 });
        this.tn(e, { dur: 0.35, f: 360, f1: 110, vol: 0.14 });
        this.bubbles(e, 6, 0.5, 0.05);
        break;
      }
      case 'emerge': {
        this.nz(e, { dur: 0.3, vol: 0.3, type: 'bandpass', f: 1400, f1: 2600, q: 0.8 });
        this.nz(e, { dur: 0.18, vol: 0.12, type: 'highpass', f: 3500, curve: this.grains(8, 0.8) });
        // a quick gasp of air
        this.nz(e, { at: 0.12, dur: 0.28, vol: 0.12, color: 'pink', type: 'bandpass', f: 1500, q: 1.5, attack: 0.08 });
        break;
      }
      case 'hoof': {
        const p = rand(0.9, 1.12);
        this.knock(e, 0, 480 * p, 0.35, 0.07);
        this.nz(e, { dur: 0.08, vol: 0.2, color: 'pink', type: 'lowpass', f: 700 * p, curve: this.grains(4, 0.8) });
        this.tn(e, { dur: 0.06, f: 110, f1: 60, vol: 0.18 });
        break;
      }
      case 'mount': {
        // saddle leather creak + a settle
        this.creak(e, 0, 0.3, 30, 45, 0.05, 0.6);
        this.nz(e, { dur: 0.15, vol: 0.18, color: 'pink', type: 'bandpass', f: 800, curve: this.grains(4, 0.4) });
        this.tn(e, { at: 0.2, dur: 0.1, f: 120, f1: 70, vol: 0.15 });
        break;
      }
      case 'lavaPop': {
        this.tn(e, { dur: 0.06, f: rand(180, 320), f1: rand(600, 900), glide: 0.03, vol: 0.12 });
        this.nz(e, { dur: 0.25, vol: 0.1, color: 'pink', type: 'bandpass', f: 2000, curve: this.grains(10, 0.9, 1.2) });
        break;
      }
      case 'jump': {
        // push-off: a cloth swish and a short breath
        const p = rand(0.9, 1.12);
        this.nz(e, { dur: 0.14, vol: 0.09, color: 'pink', type: 'bandpass', f: 900 * p, f1: 1700 * p, q: 1.1, attack: 0.03 });
        this.nz(e, { dur: 0.1, vol: 0.035, color: 'pink', type: 'bandpass', f: 1500 * p, q: 1.6, attack: 0.02 });
        break;
      }
      case 'death': {
        // a long falling groan, a body thump, and the world going quiet
        const p = rand(0.95, 1.05);
        this.vox(e, {
          dur: 0.75, vol: 0.55, pitch: [220 * p, 205 * p, 150 * p, 110 * p], attack: 0.01, release: 0.4,
          formants: [[[650, 520, 480], 5, 1], [[1100, 900], 6, 0.5], [[2450], 8, 0.12]],
          rough: [30, 40], breath: 0.12, direct: 0.25,
        });
        this.tn(e, { at: 0.35, dur: 0.3, f: 90, f1: 38, vol: 0.45 });
        this.nz(e, { at: 0.35, dur: 0.25, vol: 0.3, color: 'brown', type: 'lowpass', f: 420 });
        this.duck(0.6, 1.5, 3);
        break;
      }
      case 'drink': {
        // three gulps: throaty bloops with a wet swallow
        for (let i = 0; i < 3; i++) {
          const at = i * rand(0.2, 0.26);
          const f = rand(260, 340);
          this.tn(e, { at, dur: 0.09, f, f1: f * 1.9, glide: 0.06, vol: 0.14, attack: 0.01 });
          this.nz(e, { at, dur: 0.1, vol: 0.12, color: 'pink', type: 'lowpass', f: 900, attack: 0.02 });
        }
        break;
      }
      case 'ignite': {
        // flint on steel, then the flame catching with a soft whoomph
        this.nz(e, { dur: 0.12, vol: 0.4, type: 'highpass', f: 3200, curve: this.grains(6, 0.95, 1.4) });
        this.tn(e, { dur: 0.08, f: rand(3800, 4600), vol: 0.04 });
        this.nz(e, { at: 0.06, dur: 0.5, vol: 0.3, color: 'brown', type: 'lowpass', f: 300, f1: 900, attack: 0.08 });
        this.nz(e, { at: 0.12, dur: 0.6, vol: 0.12, type: 'bandpass', f: 2600, q: 1, curve: this.grains(14, 0.9, 1, 0.1) });
        break;
      }
      case 'goatHorn': {
        // a blown horn: a breathy low note that leaps a fifth and hangs over the hills
        const f = [147, 165, 175, 196][(Math.random() * 4) | 0];
        this.vox(e, {
          dur: 2.7, vol: 0.3, pitch: [f * 0.96, f, f, f * 1.01, f * 1.5, f * 1.5, f * 1.5, f * 1.44], attack: 0.14, release: 0.9,
          formants: [[[380, 620, 700, 560], 2.5, 1], [[1050, 1250, 1100], 4, 0.45], [[2300], 6, 0.1]], vib: [4.6, 9], rough: [26, 14], breath: 0.05, direct: 0.5,
        });
        this.nz(e, { dur: 0.25, vol: 0.05, color: 'pink', type: 'bandpass', f: 900, q: 1, attack: 0.03 });
        break;
      }
      case 'bell': {
        // a village bell tolling in the distance: inharmonic partials + hum
        const f = rand(430, 520);
        for (const [m, v, d] of [[1, 0.16, 4.5], [2.0, 0.08, 3], [2.4, 0.07, 2.4], [3.0, 0.04, 1.8], [0.5, 0.1, 5.5]] as [number, number, number][]) {
          this.tn(e, { dur: d, f: f * m * rand(0.998, 1.002), vol: v, attack: 0.004 });
        }
        this.nz(e, { dur: 0.04, vol: 0.08, type: 'bandpass', f: f * 4, q: 2 });
        break;
      }
      case 'crackle': {
        // a few snaps and pops from a fire or furnace
        this.nz(e, { dur: rand(0.12, 0.3), vol: 0.35, type: 'bandpass', f: rand(1800, 3200), q: 0.9, curve: this.grains(3 + ((Math.random() * 5) | 0), 0.97, 1.2, 0) });
        if (chance(0.3)) this.tn(e, { dur: 0.03, f: rand(500, 900), f1: 300, vol: 0.05 });
        break;
      }
      case 'rain': break;
      case 'orbThrow': case 'orbOpen': case 'orbWobble': case 'orbClick': case 'orbRelease': case 'orbRecall':
        this.catcherSfx(e, name);
        break;
      case 'portalTravel': case 'portalLight': case 'portalFizz': case 'anchorCharge': case 'anchorSet':
      case 'anchorDeplete': case 'fireCharge': case 'smith':
        this.netherSfx(e, name);
        break;
    }
  }

  /** Nether-pass one-shots: portal travel/lighting/collapse, the respawn
   *  anchor, fire charges and netherite smithing. */
  protected netherSfx(e: Ev, name: SfxName): void {
    switch (name) {
      case 'portalTravel': {
        // the vanilla travel "vwoooom": a huge swept whoosh over a falling drone,
        // with glassy shimmer on top
        this.nz(e, { dur: 2.6, vol: 0.5, color: 'pink', type: 'bandpass', f: 180, f1: 2600, q: 1.4, attack: 0.9 });
        this.nz(e, { at: 0.6, dur: 2.2, vol: 0.32, color: 'brown', type: 'lowpass', f: 900, f1: 120, attack: 0.3 });
        for (const [f, d] of [[110, 0], [164.8, 7], [220.5, -9]] as [number, number][]) {
          this.tn(e, { dur: 2.8, f: f * 1.5, f1: f * 0.6, glide: 2.6, vol: 0.09, type: 'sawtooth', detune: d, attack: 0.5, lp: 700 });
        }
        for (let i = 0; i < 6; i++) this.fm(e, { at: 0.3 + i * 0.22, f: rand(900, 1700), ratio: 2.76, index: 0.8, dur: 1.2, vol: 0.03 });
        this.duck(0.5, 1.5, 2.5);
        break;
      }
      case 'portalLight': {
        // a whoomph as the sheet catches, then a rising shimmer that settles into the hum
        this.nz(e, { dur: 0.7, vol: 0.4, color: 'brown', type: 'lowpass', f: 250, f1: 1200, attack: 0.05 });
        this.nz(e, { at: 0.05, dur: 1.6, vol: 0.14, color: 'pink', type: 'bandpass', f: 600, f1: 3200, q: 2, attack: 0.3 });
        [0, 4, 7, 11, 14].forEach((s, i) => this.fm(e, { at: 0.15 + i * 0.09, f: 311 * Math.pow(2, s / 12), ratio: 3.01, index: 0.9, dur: 1.6, vol: 0.05 }));
        this.tn(e, { at: 0.1, dur: 2.2, f: 55, vol: 0.12, type: 'sawtooth', attack: 0.4, lp: 300 });
        break;
      }
      case 'portalFizz': {
        // the sheet winks out: a glassy shatter falling away
        this.nz(e, { dur: 0.5, vol: 0.35, type: 'highpass', f: 2400, curve: this.grains(14, 0.95, 1.1) });
        for (let i = 0; i < 4; i++) this.fm(e, { at: i * 0.05, f: rand(1200, 2400), ratio: 1.41, index: 1.2, dur: 0.5, vol: 0.05 });
        this.tn(e, { dur: 0.9, f: 220, f1: 55, vol: 0.12, type: 'triangle', attack: 0.01 });
        break;
      }
      case 'anchorCharge': {
        // glowstone packed in: a thick thunk and a rising portal chime
        this.tn(e, { dur: 0.25, f: 120, f1: 60, vol: 0.35, attack: 0.002 });
        this.nz(e, { dur: 0.2, vol: 0.25, color: 'brown', type: 'lowpass', f: 700 });
        [0, 5, 10].forEach((s, i) => this.fm(e, { at: 0.08 + i * 0.07, f: 392 * Math.pow(2, s / 12), ratio: 2, index: 1, dur: 1, vol: 0.06 }));
        this.nz(e, { at: 0.1, dur: 0.9, vol: 0.08, color: 'pink', type: 'bandpass', f: 800, f1: 2400, q: 3, attack: 0.2 });
        break;
      }
      case 'anchorSet': {
        // spawn set: a deep resonant bell swell
        for (const [m, v, d] of [[1, 0.14, 2.6], [1.5, 0.08, 2], [2.01, 0.06, 1.6], [0.5, 0.12, 3]] as [number, number, number][]) {
          this.tn(e, { dur: d, f: 196 * m, vol: v, attack: 0.08 });
        }
        this.nz(e, { dur: 1.4, vol: 0.08, color: 'pink', type: 'bandpass', f: 400, f1: 1600, q: 2, attack: 0.4 });
        break;
      }
      case 'anchorDeplete': {
        // a charge spent: a falling glassy drone
        this.tn(e, { dur: 1.4, f: 330, f1: 110, glide: 1.2, vol: 0.12, type: 'triangle', attack: 0.05 });
        this.nz(e, { dur: 1.2, vol: 0.1, color: 'pink', type: 'bandpass', f: 2200, f1: 400, q: 2, attack: 0.1 });
        break;
      }
      case 'fireCharge': {
        // a blaze's "fwoosh": a breathy flame burst with a hollow pop
        this.nz(e, { dur: 0.45, vol: 0.45, color: 'pink', type: 'bandpass', f: 500, f1: 1500, q: 0.8, attack: 0.02 });
        this.nz(e, { dur: 0.35, vol: 0.3, color: 'brown', type: 'lowpass', f: 400, attack: 0.01 });
        this.tn(e, { dur: 0.12, f: 180, f1: 90, vol: 0.2 });
        this.nz(e, { at: 0.08, dur: 0.4, vol: 0.12, type: 'bandpass', f: 2600, q: 1, curve: this.grains(10, 0.9, 1.1, 0.1) });
        break;
      }
      case 'smith': {
        // netherite forged onto diamond: two heavy anvil strikes and a sizzle
        for (const at of [0, 0.28]) {
          this.fm(e, { at, f: 1350 * rand(0.97, 1.03), ratio: 2.41, index: 2.2, dur: 0.9, vol: 0.12 });
          this.tn(e, { at, dur: 0.18, f: 160, f1: 80, vol: 0.3 });
          this.nz(e, { at, dur: 0.06, vol: 0.3, type: 'bandpass', f: 3000, q: 1 });
        }
        this.nz(e, { at: 0.45, dur: 0.9, vol: 0.14, type: 'highpass', f: 3500, curve: this.grains(18, 0.9, 1.2, 0.3) });
        break;
      }
    }
  }

  /** Mob-catcher effects: the throw, the captive being drawn in, the rattling
   *  wobbles, the latch click + success chime, a release and a recall. */
  protected catcherSfx(e: Ev, name: SfxName): void {
    switch (name) {
      case 'orbThrow': {
        // an overarm swish with a glassy ting as the orb leaves the hand
        const p = rand(0.92, 1.1);
        this.nz(e, { dur: 0.26, vol: 0.34, type: 'bandpass', f: 500 * p, f1: 2600 * p, q: 1.3, attack: 0.09 });
        this.nz(e, { at: 0.1, dur: 0.18, vol: 0.12, type: 'highpass', f: 3500, attack: 0.02 });
        this.fm(e, { at: 0.1, f: 2349 * p, ratio: 2.76, index: 0.5, dur: 0.35, vol: 0.05 });
        break;
      }
      case 'orbOpen': {
        // the dome pops, a rising suction pulls the mob in, then the lid claps shut
        this.knock(e, 0, 1250, 0.2, 0.05);
        this.nz(e, { at: 0.03, dur: 0.6, vol: 0.4, type: 'bandpass', f: 300, f1: 3200, q: 2.2, attack: 0.35 });
        this.tn(e, { at: 0.03, dur: 0.58, f: 220, f1: 1320, glide: 0.55, vol: 0.09, type: 'triangle', attack: 0.25 });
        [1318.5, 1568, 1975.5, 2637].forEach((f, i) =>
          this.fm(e, { at: 0.12 + i * 0.1, f, ratio: 3.01, index: 0.5, dur: 0.4, vol: 0.035 }));
        this.knock(e, 0.66, 980, 0.32, 0.06);
        this.nz(e, { at: 0.66, dur: 0.03, vol: 0.18, type: 'bandpass', f: 4200, q: 1.5 });
        break;
      }
      case 'orbWobble': {
        // the orb rocks on the ground: a hollow rattle, rim taps on each side
        const p = rand(0.94, 1.06);
        this.knock(e, 0, 760 * p, 0.3, 0.07);
        this.knock(e, 0.11, 640 * p, 0.22, 0.06);
        this.nz(e, { dur: 0.2, vol: 0.12, color: 'pink', type: 'bandpass', f: 2200, q: 1.2, curve: this.grains(6, 0.8, 1.2, 0.2) });
        this.tn(e, { at: 0.02, dur: 0.12, f: 1480 * p, f1: 1400 * p, vol: 0.03, type: 'triangle' });
        break;
      }
      case 'orbClick': {
        // the latch catches (a crisp two-part click), then a bright success chime
        this.tn(e, { dur: 0.02, f: 3200, f1: 2200, vol: 0.3, type: 'square', lp: 5000, attack: 0.001 });
        this.knock(e, 0.035, 1100, 0.45, 0.05);
        this.nz(e, { dur: 0.03, vol: 0.3, type: 'highpass', f: 4000 });
        [1046.5, 1318.5, 1568, 2093].forEach((f, i) =>
          this.fm(e, { at: 0.16 + i * 0.07, f, ratio: 2, index: 1, dur: 0.9 - i * 0.1, vol: 0.075, idxDur: 0.2 }));
        this.fm(e, { at: 0.44, f: 3136, ratio: 3.5, index: 0.4, dur: 0.9, vol: 0.03 });
        break;
      }
      case 'orbRelease': {
        // the dome snaps open with a flash: a pop, a burst of air, a shimmering sweep up
        this.knock(e, 0, 1150, 0.35, 0.05);
        this.nz(e, { dur: 0.4, vol: 0.4, type: 'bandpass', f: 3000, f1: 600, q: 1, attack: 0.005 });
        this.tn(e, { dur: 0.3, f: 180, f1: 70, vol: 0.2 });
        this.tn(e, { at: 0.04, dur: 0.5, f: 660, f1: 1760, glide: 0.35, vol: 0.06, type: 'triangle', attack: 0.02 });
        [1568, 2093, 2637].forEach((f, i) =>
          this.fm(e, { at: 0.08 + i * 0.06, f, ratio: 3.01, index: 0.6, dur: 0.6, vol: 0.04 }));
        break;
      }
      case 'orbRecall': {
        // a humming beam draws the pet back: a falling shimmer into a soft clack
        this.nz(e, { dur: 0.55, vol: 0.3, type: 'bandpass', f: 3400, f1: 400, q: 2, attack: 0.08 });
        const hum = this.tn(e, { dur: 0.55, f: 880, f1: 330, glide: 0.5, vol: 0.08, type: 'triangle', attack: 0.05 });
        const ctx = this.ctx!;
        const l = ctx.createOscillator();
        l.frequency.value = 18;
        const lg = ctx.createGain();
        lg.gain.value = 40;
        l.connect(lg).connect(hum.detune);
        e.nodes.push(lg);
        this.run(e, l, e.t, e.t + 0.58);
        [2637, 2093, 1568, 1318.5].forEach((f, i) =>
          this.fm(e, { at: i * 0.08, f, ratio: 3.01, index: 0.5, dur: 0.35, vol: 0.03 }));
        this.knock(e, 0.52, 940, 0.28, 0.05);
        break;
      }
    }
  }



  // --------------------------------------------------------------------------
  // water: body splashes, swim strokes, dripping exits, nearby flowing water
  // --------------------------------------------------------------------------

  /** Something hits the water. `force` 0..1 (from impact speed) scales it from
   *  a light plop to a heavy crash with spray, falling droplets and bubbles. */
  waterSplash(force: number, vol = 1, pan = 0): void {
    this.ensure();
    if (!this.ctx || !this.gate('wsplash', 0.07)) return;
    const k = clamp(force, 0, 1);
    const e = this.open('sfx', (0.45 + 0.85 * k) * clamp(vol, 0, 1.5), { pan });
    if (!e) return;
    const p = rand(0.9, 1.12);
    // the slap of the surface breaking + the hollow gulp of the cavity closing
    this.tn(e, { dur: 0.1 + k * 0.08, f: 230 * p, f1: 70, vol: 0.12 + 0.22 * k, attack: 0.002 });
    this.tn(e, { at: 0.06 + k * 0.05, dur: 0.12, f: 140 * p, f1: 420 * p, glide: 0.1, vol: 0.05 + 0.08 * k });
    // crash of water thrown up, a spray hiss, a low body whump on big hits
    this.nz(e, { dur: 0.3 + 0.55 * k, vol: 0.3 + 0.3 * k, type: 'bandpass', f: 2100 * p, f1: 650, q: 0.55, attack: 0.006 });
    this.nz(e, { dur: 0.35 + 0.6 * k, vol: 0.12 + 0.2 * k, type: 'highpass', f: 3800, curve: this.grains(10 + 24 * k, 0.85, 1.3) });
    if (k > 0.25) this.nz(e, { dur: 0.45, vol: 0.4 * k, color: 'brown', type: 'lowpass', f: 480, f1: 110, attack: 0.01 });
    // spray raining back onto the surface
    const drops = 3 + Math.round(9 * k);
    for (let i = 0; i < drops; i++) {
      const f = rand(900, 2400);
      this.tn(e, { at: rand(0.18, 0.5 + 0.6 * k), dur: rand(0.03, 0.06), f, f1: f * rand(1.3, 1.8), glide: 0.02, vol: rand(0.015, 0.04), attack: 0.002 });
    }
    this.bubbles(e, 2 + Math.round(5 * k), 0.4 + 0.4 * k, 0.045);
    if (k > 0.55) this.duck(0.18 * k, 0.25, 1.2);
    this.seal(e);
  }

  /** Climbing out of water: a slosh as the body clears, then streaming drips. */
  waterExit(vol = 1): void {
    this.ensure();
    if (!this.ctx || !this.gate('wexit', 0.5)) return;
    const e = this.open('sfx', 0.8 * clamp(vol, 0, 1.5));
    if (!e) return;
    this.nz(e, { dur: 0.34, vol: 0.22, type: 'bandpass', f: 800, f1: 1700, q: 0.8, attack: 0.04 });
    this.nz(e, { at: 0.05, dur: 1.1, vol: 0.1, color: 'pink', type: 'bandpass', f: 2600, q: 1.2, curve: this.grains(20, 0.92, 1.1, 0.02) });
    for (let i = 0; i < 7; i++) {
      const f = rand(1100, 2700);
      this.tn(e, { at: 0.1 + Math.pow(Math.random(), 1.4) * 1.1, dur: rand(0.03, 0.05), f, f1: f * rand(1.4, 1.9), glide: 0.018, vol: rand(0.02, 0.045), attack: 0.002 });
    }
    this.seal(e);
  }

  /** One swim stroke: a paddling swish at the surface, muffled with bubbles
   *  when the head is under. */
  swimStroke(under: boolean, vol = 1): void {
    this.ensure();
    if (!this.ctx || !this.gate('wstroke', 0.2)) return;
    const e = this.open('sfx', 0.55 * clamp(vol, 0, 1.5));
    if (!e) return;
    const p = rand(0.85, 1.15);
    if (under) {
      this.nz(e, { dur: 0.4, vol: 0.2, color: 'brown', type: 'lowpass', f: 380 * p, f1: 700 * p, attack: 0.08 });
      this.bubbles(e, 2, 0.3, 0.03);
    } else {
      this.nz(e, { dur: 0.32, vol: 0.2, type: 'bandpass', f: 520 * p, f1: 1250 * p, q: 0.9, attack: 0.07 });
      this.nz(e, { at: 0.12, dur: 0.24, vol: 0.07, type: 'highpass', f: 2800, curve: this.grains(6, 0.75) });
    }
    this.seal(e);
  }


  // ==========================================================================
  // UI sound palette (menus, inventory, loading) — owned by the UI track
  // ==========================================================================

  /** Interface sounds: soft, dry and short so they never compete with the world. */
  ui(name: UiSfx, vol = 1): void {
    this.ensure();
    if (!this.ctx) return;
    if (!this.gate(`ui:${name}`, UI_GAP[name] ?? 0.03)) return;
    const e = this.open('ui', (UI_GAIN[name] ?? 1) * clamp(vol, 0, 1.5));
    if (!e) return;
    const p = rand(0.97, 1.03);
    switch (name) {
      case 'hover':
        // a feather-light tick
        this.tn(e, { dur: 0.028, f: 2350 * p, f1: 2150 * p, vol: 0.05, attack: 0.001 });
        this.nz(e, { dur: 0.008, vol: 0.03, type: 'bandpass', f: 6200, q: 2 });
        break;
      case 'open':
        // inventory open: an airy upward whoosh with a leathery flap
        this.nz(e, { dur: 0.2, vol: 0.32, color: 'pink', type: 'bandpass', f: 520, f1: 2600, q: 1.1, attack: 0.07 });
        this.nz(e, { at: 0.03, dur: 0.07, vol: 0.14, color: 'pink', type: 'lowpass', f: 900, curve: this.grains(3, 0.6) });
        this.tn(e, { at: 0.02, dur: 0.09, f: 170 * p, f1: 240 * p, vol: 0.06 });
        break;
      case 'close':
        // the same gesture folding back down
        this.nz(e, { dur: 0.16, vol: 0.28, color: 'pink', type: 'bandpass', f: 2300, f1: 480, q: 1.1, attack: 0.03 });
        this.tn(e, { at: 0.07, dur: 0.07, f: 200 * p, f1: 120 * p, vol: 0.09 });
        break;
      case 'pickup':
        // lifting a stack: a small bright blip
        this.tn(e, { dur: 0.055, f: 720 * p, f1: 1180 * p, glide: 0.03, vol: 0.1, attack: 0.002 });
        this.nz(e, { dur: 0.02, vol: 0.05, type: 'bandpass', f: 3600, q: 1.2 });
        break;
      case 'place':
        // setting it down: a dull wooden tock
        this.tn(e, { dur: 0.05, f: 980 * p, f1: 620 * p, vol: 0.09, attack: 0.001 });
        this.tn(e, { dur: 0.06, f: 260 * p, f1: 190 * p, vol: 0.08, attack: 0.001 });
        this.nz(e, { dur: 0.018, vol: 0.06, color: 'pink', type: 'bandpass', f: 1800, q: 1 });
        break;
      case 'toggleOn':
        this.tn(e, { dur: 0.05, f: 880, vol: 0.07, type: 'triangle' });
        this.tn(e, { at: 0.055, dur: 0.08, f: 1320, vol: 0.07, type: 'triangle' });
        break;
      case 'toggleOff':
        this.tn(e, { dur: 0.05, f: 1320, vol: 0.06, type: 'triangle' });
        this.tn(e, { at: 0.055, dur: 0.08, f: 880, vol: 0.06, type: 'triangle' });
        break;
      case 'tab':
        // page flick
        this.nz(e, { dur: 0.045, vol: 0.18, type: 'highpass', f: 2600, curve: this.grains(3, 0.9, 1) });
        this.tn(e, { dur: 0.025, f: 1500 * p, vol: 0.04 });
        break;
      case 'swipe':
        // screen transition: a soft breath of air
        this.nz(e, { dur: 0.26, vol: 0.14, color: 'pink', type: 'lowpass', f: 380, f1: 1900, attack: 0.1 });
        break;
      case 'created': {
        // new world: a bright rising bell arpeggio
        const notes = [523.25, 659.25, 783.99, 1046.5];
        notes.forEach((f, i) => this.fm(e, { at: i * 0.075, f, ratio: 3.5, index: 0.7, dur: 0.9 - i * 0.1, vol: 0.075, idxDur: 0.15 }));
        this.nz(e, { at: 0.25, dur: 0.5, vol: 0.05, type: 'highpass', f: 6000, curve: this.grains(10, 0.95, 1.1) });
        break;
      }
      case 'loaded': {
        // loading-complete sting: a warm chord swell under a sparkling run
        for (const [f, v] of [[130.81, 0.09], [196, 0.06], [261.63, 0.05], [329.63, 0.04]] as [number, number][]) {
          this.tn(e, { dur: 1.7, f, vol: v, wave: this.padWave ?? undefined, attack: 0.28, lp: 1600 });
        }
        [783.99, 987.77, 1174.66, 1567.98, 1975.53].forEach((f, i) =>
          this.fm(e, { at: 0.12 + i * 0.065, f, ratio: 2, index: 0.8, dur: 1.1, vol: 0.05, idxDur: 0.2 }));
        this.nz(e, { at: 0.1, dur: 0.9, vol: 0.05, type: 'highpass', f: 5200, curve: this.grains(14, 0.95, 0.9) });
        this.duck(0.5, 0.8, 2.2);
        break;
      }
      case 'shutter':
        // screenshot: a mechanical camera shutter
        this.nz(e, { dur: 0.018, vol: 0.4, type: 'highpass', f: 3000 });
        this.tn(e, { dur: 0.03, f: 420, f1: 260, vol: 0.12 });
        this.nz(e, { at: 0.07, dur: 0.035, vol: 0.3, type: 'bandpass', f: 2200, q: 1.4 });
        this.tn(e, { at: 0.07, dur: 0.04, f: 520, f1: 300, vol: 0.1 });
        break;
    }
    this.seal(e);
  }
}
