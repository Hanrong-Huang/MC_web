// Everything around the player that isn't music: weather, wind, water, fire,
// caves, deep water and the Nether, steered by the probe of the surroundings
// (AudioScape.ts). The long beds are recordings or pre-painted loops
// (public/audio/amb) once they have loaded, plain filtered noise until then.

import { probeScape } from '../AudioScape';
import type { Scape, ScapeMob, ScapePlayer, ScapeWeather, ScapeWorld } from '../AudioScape';
import type { MusicBiomeKey } from '../AudioMusic';
import type { Bed, Shelter } from './Beds';
import type { Space } from './Desk';
import { Director } from './Director';
import { SFX_GAIN } from './Foley';
import { chance, clamp, rand } from './Synth';
import type { AmbientEnv } from './Wildlife';

/** open country where the grass is tall enough to hear */
const GRASSY = new Set(['plains', 'meadow', 'savanna', 'lavender_fields', 'river', 'karst', 'flower_forest', 'cherry_grove']);

export abstract class Ambience extends Director {
  private rainBuf: AudioBuffer | null = null;
  private atmosphereT = 8;
  private heartT = 0;
  private bubbleT = 2;
  private whaleT = 12;
  private waveN = 0;
  private rainState: 'off' | 'rain' | 'thunder' = 'off';
  private patterT = 0;
  private snowK = 0;           // current snowfall level (0 = none)
  private blizzardK = 0;       // how hard the blizzard wind howls (0..1)
  private shimmerT = 1;
  private scapeT = 0;
  private gustTo = 0.5;
  private windPan = 0;
  private waveT = 2;
  private fireT = 0.5;
  private villageT = 8;
  private seenVillageAt = -999;
  private peakLatch = false;
  private spaceWant: Space = 'open';
  private spaceHeld = 0;
  private lastPos: { x: number; y: number; z: number } | null = null;

  protected raining(): 'off' | 'rain' | 'thunder' { return this.rainState; }
  protected override wetness(): number {
    return this.rainState !== 'off' && this.rainShelter === 'open' ? this.rainK : 0;
  }

  /** The title screen has no weather and no place. */
  protected silenceWorld(): void {
    this.setRain('off'); this.setSnow(0); this.setUnderwater(false);
    for (const k of [...this.beds.keys()]) this.bedStop(k, 1.2);
    this.desk?.enter('open');
    this.lastPos = null;
  }

  // ==========================================================================
  // weather
  // ==========================================================================

  /** Pre-rendered rain wash: warm brown/pink noise with thousands of soft,
   *  low droplet ticks, rolled off above ~2.5 kHz so it reads as a cosy
   *  steady downpour rather than hiss. The tail is cross-faded into the head
   *  so the loop has no seam. Built once, on demand. */
  private makeRain(): AudioBuffer {
    const ctx = this.ctx!;
    const sr = ctx.sampleRate;
    const len = Math.floor(sr * 6);
    const fade = Math.floor(sr * 0.5);
    const buf = ctx.createBuffer(2, len, sr);
    const tmp = new Float32Array(len + fade);
    const a1 = 1 - Math.exp(-2 * Math.PI * 2400 / sr); // one-pole lowpass coefficients
    const a2 = 1 - Math.exp(-2 * Math.PI * 3600 / sr);
    for (let ch = 0; ch < 2; ch++) {
      let b0 = 0, b1 = 0, b2 = 0, br = 0;
      for (let i = 0; i < tmp.length; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.99765 * b0 + w * 0.099;
        b1 = 0.963 * b1 + w * 0.2965;
        b2 = 0.57 * b2 + w * 1.0527;
        br = (br + 0.02 * w) / 1.02;
        tmp[i] = (b0 + b1 + b2 + w * 0.1848) * 0.03 + br * 0.5;
      }
      // droplets: damped sinusoids (two-pole resonator recurrence, no sin/exp
      // per sample) — lower, rounder and softer than a hiss of white ticks
      for (let k = 0; k < 1500; k++) {
        const at = (Math.random() * len) | 0;
        const w = (2 * Math.PI * (700 + Math.pow(Math.random(), 1.6) * 2600)) / sr;
        const tau = (0.0012 + Math.random() * 0.004) * sr;
        const rr = Math.exp(-1 / tau);
        const c1 = 2 * rr * Math.cos(w), c2 = -rr * rr;
        let y1 = (0.02 + Math.pow(Math.random(), 4) * 0.16) * Math.sin(w), y2 = 0;
        const n = Math.floor(tau * 4);
        for (let j = 0; j < n; j++) {
          tmp[at + j] += y1;
          const y = c1 * y1 + c2 * y2;
          y2 = y1;
          y1 = y;
        }
      }
      // two gentle lowpass passes: rolls the highs off (no crackle, no fizz)
      let l1 = 0, l2 = 0;
      for (let i = 0; i < tmp.length; i++) {
        l1 += (tmp[i] - l1) * a1;
        l2 += (l1 - l2) * a2;
        tmp[i] = l2;
      }
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = tmp[i];
      for (let i = 0; i < fade; i++) {
        const x = i / fade;
        d[i] = tmp[i] * Math.sqrt(x) + tmp[len + i] * Math.sqrt(1 - x);
      }
    }
    return buf;
  }

  /** Drive the continuous rain bed. Call with kind='off' to stop. In the open
   *  and under leaves it is rain on ground; under a roof, rain on the roof; deep
   *  inside only the weight of it. A soft rumble lies underneath. */
  setRain(kind: 'off' | 'rain' | 'thunder', intensity = 0.6, sheltered: boolean | Shelter = false): void {
    this.ensure();
    const ctx = this.ctx;
    if (!ctx || !this.amb) return;
    if (kind === 'off') {
      if (this.rainState !== 'off') for (const k of ['rain', 'rain~', 'rainRoof', 'rainRoof~', 'rainLow']) this.bedStop(k, 3);
      this.rainState = 'off';
      return;
    }
    const k = clamp(intensity, 0, 1);
    const sh: Shelter = sheltered === true ? 'roof' : sheltered === false ? 'open' : sheltered;
    this.rainState = kind;
    const storm = kind === 'thunder' ? 1.2 : 1;
    const painted = (roof: boolean) => (into: AudioNode, bed: Bed): void => {
      this.rainBuf ??= this.makeRain();
      const src = this.loopSrc(this.rainBuf);
      const lp = this.filt('lowpass', roof ? 520 : 2400);
      src.connect(lp).connect(into);
      bed.srcs.push(src);
      bed.nodes.push(lp);
    };
    const outside = sh === 'open' ? 1 : sh === 'leaves' ? 0.8 : sh === 'roof' ? 0.22 : 0.04;
    this.recBed('rain', 'rain', (0.065 + 0.115 * k) * storm * outside, { lp: sh === 'open' ? 3400 + 2400 * k : sh === 'leaves' ? 2600 : 900, tc: 1.1 }, 1.05, painted(false));
    const roof = sh === 'roof' ? 1 : sh === 'deep' ? 0.28 : 0;
    this.recBed('rainRoof', 'roof', (0.06 + 0.09 * k) * storm * roof, { lp: sh === 'deep' ? 420 : 2600, tc: 1.1 }, 1.2, painted(true));
    // a warm low rumble underneath (heavier in a storm, fuller under a roof)
    const low = (0.03 + 0.035 * k) * (kind === 'thunder' ? 1.5 : 1) * (sh === 'roof' ? 1.25 : sh === 'deep' ? 0.5 : 1);
    this.bedSet('rainLow', low, { lp: sh === 'deep' ? 90 : 170, tc: 1.5 }, (into, bed) => {
      const src = this.loopSrc(this.brown!, 0.7);
      src.connect(into);
      bed.srcs.push(src);
    });
    this.rainShelter = sh;
    this.rainK = k;
  }
  private rainShelter: Shelter = 'open';
  private rainK = 0;

  /** Sparse individual drops over the wash: soft pats on leaves, muffled taps
   *  and the odd gutter plink on a roof, gentle splats on open ground. */
  private patterTick(dt: number): void {
    if (this.rainState === 'off' || !this.ctx) return;
    const sh = this.rainShelter;
    if (sh === 'deep') return;
    this.patterT -= dt;
    if (this.patterT > 0) return;
    const rate = (sh === 'roof' ? 3.2 : sh === 'leaves' ? 4 : 1.6) * (0.4 + this.rainK);
    this.patterT = rand(0.4, 1.6) / rate;
    const e = this.open('amb', 1, { pan: rand(-0.85, 0.85) });
    if (!e) return;
    if (sh === 'roof') {
      // a soft tap on the roof above; now and then a drip from the eaves
      this.nz(e, { dur: 0.05, vol: rand(0.03, 0.07), color: 'pink', type: 'lowpass', f: rand(500, 900) });
      this.tn(e, { dur: 0.05, f: rand(160, 300), f1: 120, vol: rand(0.01, 0.025) });
      if (chance(0.12)) {
        const f = rand(900, 1500);
        this.tn(e, { at: rand(0.1, 0.4), dur: 0.07, f, f1: f * 1.4, glide: 0.03, vol: 0.02 });
      }
    } else if (sh === 'leaves') {
      // drops pattering through the canopy, and a fat drip falling off a leaf
      const n = 1 + ((Math.random() * 3) | 0);
      for (let i = 0; i < n; i++) {
        this.nz(e, { at: i * rand(0.03, 0.09), dur: 0.035, vol: rand(0.02, 0.045), color: 'pink', type: 'bandpass', f: rand(1400, 2600), q: 1.6 });
      }
      if (chance(0.2)) {
        const f = rand(700, 1300);
        this.tn(e, { at: 0.15, dur: 0.06, f, f1: f * 1.6, glide: 0.025, vol: 0.02 });
      }
    } else {
      this.nz(e, { dur: 0.04, vol: rand(0.02, 0.045), color: 'pink', type: 'bandpass', f: rand(1000, 1900), q: 1.2 });
      // drops on open water ring: tiny bubbles, each with its own note
      const wet = this.scape?.water ?? 0;
      if (wet > 0.15) for (let i = 0; i < 1 + ((Math.random() * 4 * wet) | 0); i++) {
        const f = rand(900, 2300);
        this.tn(e, { at: rand(0, 0.35), dur: rand(0.03, 0.055), f, f1: f * rand(1.15, 1.5), glide: 0.03, vol: rand(0.006, 0.02), attack: 0.003 });
      }
    }
    this.seal(e);
  }

  /** Thunder heard `dist` blocks away: the rumble arrives after a delay that
   *  grows with distance (sound is slower than the flash) and rolls softer. */
  thunder(dist: number): void {
    this.ensure();
    const ctx = this.ctx;
    if (!ctx) return;
    const vol = clamp(1 - dist / 200, 0.3, 1);
    const delay = clamp(dist / 85, 0.15, 3.5);
    const pan = rand(-0.5, 0.5);
    const e = this.open('sfx', (SFX_GAIN.thunder ?? 1) * vol, { at: ctx.currentTime + delay, pan });
    if (!e) return;
    this.level = vol;
    this.buildSfx(e, 'thunder');
    this.seal(e);
    // under it, drums the size of a hill: struck once, then rolling away
    const near = clamp((vol - 0.55) / 0.45, 0, 1), t = ctx.currentTime + delay;
    this.boom('bd2', t + 0.03, 0.5 * vol, { rate: 0.52, lp: 260 + 700 * near, pan });
    if (near > 0.2) this.boom('taiko3', t, 0.42 * near, { rate: 0.6, lp: 2200, pan });
    this.boom('roll', t + 0.25, 0.5 * vol, { rate: 0.42, lp: 220 + 240 * near, pan: -pan * 0.6, hold: rand(2.5, 4.5), rel: 2.4 });
    this.boom('bd2', t + rand(0.9, 1.7), 0.32 * vol, { rate: 0.42, lp: 200, pan: -pan });
  }

  /** Snowfall (k 0..1): a hushed, muffled stillness with faint ice-crystal
   *  glints. The blizzard howl itself rides on the wind bed (windBed). */
  setSnow(k: number, shelter: Shelter = 'open'): void {
    this.ensure();
    if (!this.ctx || !this.amb) return;
    this.snowK = clamp(k, 0, 1);
    this.snowShelter = shelter;
    if (this.snowK <= 0.01) { this.bedStop('snow', 2); return; }
    const sh = shelter === 'roof' ? 0.35 : shelter === 'deep' ? 0.1 : 1;
    this.bedSet('snow', 0.03 * this.snowK * sh, { lp: shelter === 'open' ? 900 : 450, tc: 1.5 }, (into, bed) => {
      const src = this.loopSrc(this.pink!, 0.5);
      const hp = this.filt('highpass', 140);
      src.connect(hp).connect(into);
      bed.srcs.push(src);
      bed.nodes.push(hp);
    });
  }
  private snowShelter: Shelter = 'open';

  /** Ice-crystal glints drifting past in snowfall (very quiet). */
  private shimmerTick(dt: number): void {
    if (this.snowK <= 0.05 || !this.ctx || this.snowShelter === 'deep') return;
    this.shimmerT -= dt;
    if (this.shimmerT > 0) return;
    this.shimmerT = rand(1.2, 4) / (0.5 + this.snowK);
    const e = this.open('amb', this.snowShelter === 'roof' ? 0.3 : 1, { pan: rand(-0.9, 0.9) });
    if (!e) return;
    const n = 1 + ((Math.random() * 3) | 0);
    for (let i = 0; i < n; i++) {
      this.fm(e, { at: i * rand(0.05, 0.16), f: rand(3200, 6400), ratio: 3.13, index: 0.35, dur: rand(0.4, 0.9), vol: rand(0.004, 0.009) });
    }
    this.seal(e);
  }

  /** The wind bed: gusting air, with a resonant whistle on top in a blizzard.
   *  `howl` (0..1) brings in the whistle; `muffle` darkens it indoors. */
  private windBed(level: number, howl: number, muffle: boolean): void {
    const g = this.gust;
    this.recBed('wind', 'wind', level * (0.5 + 0.7 * g), { pan: this.windPan, lp: muffle ? 420 : 2600 + 3400 * g, tc: 0.7 }, 1.5, (into, bed) => {
      const src = this.loopSrc(this.pink!, 0.8);
      const bp = this.filt('bandpass', 420, 0.6);
      this.lfo(bed, 0.11, 160, bp.frequency);
      src.connect(bp).connect(into);
      bed.srcs.push(src);
      bed.nodes.push(bp);
    });
    const b = this.bedSet('howl', level * howl * (0.3 + 1.3 * g * g), { pan: this.windPan, lp: muffle ? 600 : 5000, tc: 0.7 }, (into, bed) => {
      const ws = this.loopSrc(this.white!, 1);
      bed.srcs.push(ws);
      for (const [k, f, q] of [['a', 950, 14], ['b', 1500, 18]] as [string, number, number][]) {
        const bp = this.filt('bandpass', f, q);
        ws.connect(bp).connect(into);
        bed.x[k] = bp;
      }
    });
    if (!b || !this.ctx) return;
    const t = this.ctx.currentTime;
    (b.x.a as BiquadFilterNode).frequency.setTargetAtTime(620 + 900 * g + rand(-90, 90), t, 1.2);
    (b.x.b as BiquadFilterNode).frequency.setTargetAtTime(1100 + 1100 * g + rand(-150, 150), t, 1.5);
  }

  /** Muffle the whole mix while the head is under water: the deep is heard
   *  instead, and strings of bubbles going up past the ears. */
  setUnderwater(on: boolean): void {
    this.ensure();
    const ctx = this.ctx;
    if (!ctx || !this.desk || on === this.underwater) return;
    this.underwater = on;
    this.desk.submerge(on);
    this.recBed('deep', 'deep', on ? 0.16 : 0, { tc: on ? 0.3 : 0.15 }, 1.1, (into, bed) => {
      const src = this.loopSrc(this.brown!, 0.6);
      const lp = this.filt('lowpass', 420, 0.8);
      src.connect(lp).connect(into);
      bed.srcs.push(src);
      bed.nodes.push(lp);
    });
    if (on) this.bubbleT = 0.3;
  }

  // ==========================================================================
  // every frame
  // ==========================================================================

  /** Call every frame; env + biome pick the mood of music and ambience. */
  ambientTick(dt: number, env: AmbientEnv = 'day', biome?: MusicBiomeKey): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    if (this.musicMode === 'menu') this.setMenuMusic(false); // a world is running
    this.env = env;
    this.biome = biome;
    this.envAt = now;
    this.directMusic(dt, now);
    this.pump();
    this.netherFloor(env === 'nether');

    if (!this.settingsSound()) return;
    this.patterTick(dt);
    this.shimmerTick(dt);
    // now and then: dread underground, lava and far wails in the Nether (the
    // surface has its own cast of birds and insects, see Habitat.ts)
    this.atmosphereT -= dt;
    if (this.atmosphereT <= 0 && !this.guest) {
      this.atmosphereCue(env);
      this.atmosphereT = (env === 'cave' ? 14 : env === 'nether' ? 5 : 9) + Math.random() * 18;
    }
    if (this.underwater) {
      if (!this.beds.has('deep~')) this.recBed('deep', 'deep', 0.16, {}, 1.1);
      this.bubbleT -= dt;
      if (this.bubbleT <= 0) {
        this.bubbleT = rand(0.4, 2.2);
        const e = this.open('amb', 0.8, { pan: rand(-0.6, 0.6) });
        if (e) { this.bubbles(e, 1 + ((Math.random() * 3) | 0), 0.3, 0.05); this.seal(e); }
      }
      this.whaleT -= dt;
      if (this.whaleT <= 0) {
        this.whaleT = rand(22, 60);
        const l = this.scape?.label ?? '';
        if (l === 'deep_ocean' || ((l === 'ocean' || l === 'kelp_forest' || l === 'coral_reef') && chance(0.4))) this.whaleCall();
      }
    }
  }
  abstract setMenuMusic(on: boolean): void;
  protected abstract pump: () => void;

  /** Probe the world around the player a few times a second and steer every
   *  ambience bed, the weather beds, the room they sound in, the chase music and
   *  the place stingers from it. `time` is the world clock (0..1, 0 = sunrise).
   *  Call every frame while a world is running. */
  listen(dt: number, world: ScapeWorld, player: ScapePlayer, mobs: readonly ScapeMob[], weather: ScapeWeather | null, time?: number): void {
    this.time = time;
    if (!this.ctx || this.musicMode === 'menu' || this.guest) return;
    this.scapeT -= dt;
    if (this.scapeT > 0) return;
    this.scapeT = 0.33;
    const p = player.pos, l = this.lastPos;
    if (l) {
      const d = Math.hypot(p.x - l.x, p.y - l.y, p.z - l.z);
      this.exertion(d > 24 ? 0 : d / 0.33, 0.33); // (a teleport is not a sprint)
      l.x = p.x; l.y = p.y; l.z = p.z;
    } else this.lastPos = { x: p.x, y: p.y, z: p.z };
    this.applyScape(probeScape(world, player, mobs, weather), 0.33);
  }

  /** Put the world's sounds in the room the probe describes, once it has held
   *  for a second (a doorway changes nothing), or three between wood and field. */
  private place(s: Scape): void {
    const cave = s.underground && s.enclosed > 0.5;
    const big = this.desk?.space === 'cavern' ? 7.5 : 9.5;
    const to: Space = this.underwater ? 'deep' : s.dim === 'nether' ? 'nether' : cave ? (s.room > big ? 'cavern' : 'cave')
      : s.roof === 'solid' && s.enclosed > 0.6 ? 'room' : s.leaves > 0.3 ? 'woods' : 'open';
    if (to !== this.spaceWant) { this.spaceWant = to; this.spaceHeld = 0; }
    else {
      const from = this.desk?.space;
      const hold = to === 'deep' || from === 'deep' ? 1 : (to === 'open' && from === 'woods') || (to === 'woods' && from === 'open') ? 10 : 3;
      if (++this.spaceHeld >= hold) this.desk?.enter(to);
    }
    this.desk?.tidy();
  }

  /** Mix the ambience for one probe result. Public for harnesses. */
  applyScape(s: Scape, dt: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    this.scape = s;
    this.place(s);
    const nether = s.dim === 'nether';
    const under = s.underground;
    const shelter: Shelter = under || (s.enclosed > 0.9 && s.sky < 0.3) ? 'deep'
      : s.roof === 'solid' ? 'roof' : s.roof === 'leaves' ? 'leaves' : 'open';
    const exposure = shelter === 'open' ? 1 : shelter === 'leaves' ? 0.75 : shelter === 'roof' ? 0.3 : 0;
    const quiet = !this.settingsSound();

    // --- weather --------------------------------------------------------------
    const wet = !nether && s.weather !== 'clear' && s.intensity > 0.2 && !quiet;
    if (wet && !s.cold) this.setRain(s.weather === 'thunder' ? 'thunder' : 'rain', s.intensity, shelter);
    else if (this.rainState !== 'off') this.setRain('off');
    if (wet && s.cold) this.setSnow(s.intensity, shelter);
    else if (this.snowK > 0) this.setSnow(0);
    // a blizzard: snow in a storm, or heavy snow high up
    this.blizzardK = wet && s.cold
      ? clamp((s.weather === 'thunder' ? 0.85 : 0.3) * s.intensity + clamp((s.y - 90) / 50, 0, 0.5) * s.intensity, 0, 1) : 0;

    // --- wind: altitude, exposure, storms, blizzards ----------------------------
    if (chance(0.14)) this.gustTo = Math.pow(Math.random(), 0.7);
    const gustRate = 0.18 + this.blizzardK * 0.3;
    this.gust += (this.gustTo - this.gust) * gustRate;
    const swing = 0.1 + this.blizzardK * 0.25;
    this.windPan = clamp(this.windPan + rand(-swing, swing), -0.4 - this.blizzardK * 0.45, 0.4 + this.blizzardK * 0.45);
    const alt = clamp((s.y - 78) / 60, 0, 1);
    const windy = s.biome === 'desert' || s.biome === 'snow' || s.biome === 'taiga' || s.biome === 'mountains' ? 1.3 : 1;
    const indoorWind = shelter === 'roof' ? 0.3 : shelter === 'deep' ? 0.08 : 0;
    const wind = nether || quiet ? 0
      : (0.014 + 0.075 * alt + (wet ? 0.025 * s.intensity : 0)) * windy * (exposure + indoorWind * 0.5) + 0.2 * this.blizzardK * Math.max(exposure, indoorWind);
    this.windBed(wind, clamp(this.blizzardK * 1.1 + alt * 0.4 - 0.15, 0, 1), exposure < 0.5);

    // --- foliage rustle, tugged by the same gusts (tall grass, faintly, in open country)
    const grass = GRASSY.has(s.label) ? 0.0025 + 0.007 * this.gust : 0;
    const leafLvl = nether || under || quiet ? 0 : (s.leaves * (0.008 + 0.032 * this.gust) + grass) * (wet ? 0.5 : 1) * (0.4 + 0.6 * exposure);
    this.recBed('leaves', 'canopy', leafLvl, { pan: s.leafPan * 0.6, lp: exposure < 0.5 ? 900 : 9000, tc: 0.6 }, 1.5, (into, bed) => {
      const src = this.loopSrc(this.pink!, 1.3);
      const hp = this.filt('highpass', 1100);
      const bp = this.filt('bandpass', 2600, 0.6);
      src.connect(hp).connect(bp).connect(into);
      bed.srcs.push(src);
      bed.nodes.push(hp, bp);
    });

    // --- sea / lake: a low surf bed plus waves rolling in -----------------------
    const surf = nether || quiet ? 0 : (s.ocean ? 1 : s.water > 0.4 && s.label !== 'river' ? (s.water - 0.4) * 0.8 : 0) * (under ? 0.2 : 0.5 + 0.5 * exposure);
    this.recBed('surf', 'surf', 0.05 * surf, { pan: s.waterPan * 0.4, lp: exposure < 0.5 ? 700 : 4200, tc: 1.2 }, 1.25, (into, bed) => {
      const src = this.loopSrc(this.brown!, 0.9);
      const lp = this.filt('lowpass', 420);
      src.connect(lp).connect(into);
      bed.srcs.push(src);
      bed.nodes.push(lp);
    });
    this.waveT -= dt;
    if (surf > 0.05 && s.label !== 'river' && !this.underwater && this.waveT <= 0) {
      // sets: a few small ones, then the big ones, then a lull
      const set = 0.55 + 0.45 * Math.sin((this.waveN++ / 7) * Math.PI * 2);
      this.waveT = rand(4.2, 6) + (set < 0.2 ? 3 : 0);
      this.breaker(1.7 * surf * (0.45 + 0.7 * set), s.waterPan);
    }

    // --- streams and waterfalls ----------------------------------------------
    // (a river moves even where its blocks are still)
    const flow = quiet ? 0 : Math.max(s.flow * (under ? 0.8 : 1), !nether && s.label === 'river' ? 0.65 * s.water : 0);
    const side = (s.flow > 0.05 ? s.flowPan : s.waterPan) * 0.7;
    this.recBed('stream', 'stream', 0.095 * flow * (1 - 0.5 * s.fall), { pan: side * 0.8, tc: 0.6 }, 1.3, (into, bed) => {
      const src = this.loopSrc(this.white!, 1);
      bed.srcs.push(src);
      [520, 860, 1350].forEach((f, i) => {
        const bp = this.filt('bandpass', f, 5);
        this.lfo(bed, 0.23 + i * 0.17, f * 0.4, bp.frequency);
        src.connect(bp).connect(into);
        bed.nodes.push(bp);
      });
    });
    // a waterfall's broad roar rides on top when there's a lot of flow
    this.bedSet('falls', 0.055 * Math.max(flow > 0.5 ? (flow - 0.5) * 1.2 : 0, flow * s.fall * 1.6), { pan: side, lp: 2600, tc: 0.8 }, (into, bed) => {
      const src = this.loopSrc(this.pink!, 1);
      const low = this.loopSrc(this.brown!, 0.9);
      const g = ctx.createGain();
      g.gain.value = 0.7;
      src.connect(into);
      low.connect(g).connect(into);
      bed.srcs.push(src, low);
      bed.nodes.push(g);
    });

    // --- fire, furnaces, lava ------------------------------------------------------
    this.recBed('fire', 'fire', quiet ? 0 : 0.07 * s.fire, { pan: s.firePan * 0.8, lp: 7000, tc: 0.4 }, 1.6, (into, bed) => {
      const src = this.loopSrc(this.brown!, 1.2);
      const lp = this.filt('lowpass', 600);
      src.connect(lp).connect(into);
      bed.srcs.push(src);
      bed.nodes.push(lp);
    });
    this.fireT -= dt;
    if (s.fire > 0.05 && this.fireT <= 0 && !quiet) {
      this.fireT = rand(0.15, 0.7) / (0.3 + s.fire) * (this.beds.has('fire~') ? 3 : 1);
      const e = this.open('amb', (SFX_GAIN.crackle ?? 1) * 0.35 * s.fire, { pan: s.firePan * 0.8 });
      if (e) { this.buildSfx(e, 'crackle'); this.seal(e); }
    }
    this.bedSet('lava', quiet ? 0 : 0.05 * Math.max(s.lava, s.label === 'volcano' && !under ? 0.4 : 0), { pan: s.lavaPan * 0.8, lp: 240, tc: 0.6 }, (into, bed) => {
      const src = this.loopSrc(this.brown!, 0.6);
      src.connect(into);
      bed.srcs.push(src);
    });
    if (s.lava > 0.05 && chance(0.18 * s.lava) && !quiet) {
      const e = this.open('amb', (SFX_GAIN.lavaPop ?? 1) * 0.5 * s.lava, { pan: s.lavaPan * 0.8 });
      if (e) { this.buildSfx(e, 'lavaPop'); this.seal(e); }
    }

    // --- caves: still air, and footsteps that echo by the size of the space ----
    const cave = under && s.enclosed > 0.5;
    const room = clamp(s.room / 22, 0, 1);
    this.recBed('caveAir', 'cave', cave && !quiet ? 0.03 + 0.03 * room : 0, { lp: 700 + 3600 * room, tc: 2 }, 1.5, (into, bed) => {
      const src = this.loopSrc(this.brown!, 0.5);
      const low = this.filt('lowpass', 130);
      src.connect(low).connect(into);
      // the hollow note of the chamber: a draught across an opening somewhere
      const wind = this.loopSrc(this.pink!, 0.6);
      const bp = this.filt('bandpass', 150, 9);
      this.lfo(bed, 0.05, 14, bp.frequency);
      const g = ctx.createGain();
      g.gain.value = 1;
      wind.connect(bp).connect(g).connect(into);
      bed.srcs.push(src, wind);
      bed.nodes.push(low, bp, g);
    });

    this.habitat(s, this.time, wet ? s.intensity : 0, quiet);

    // --- villages: murmurs, a far bell --------------------------------------------
    if (s.villagers >= 2 && !nether) {
      if (now - this.seenVillageAt > 150) this.playStinger('village', 300);
      this.seenVillageAt = now;
    }
    this.villageT -= dt;
    if (s.villagers >= 2 && this.villageT <= 0 && !quiet && !under) {
      this.villageT = rand(6, 14);
      this.villageCue(s);
    }

    if (!nether && !under && s.label) this.greetPlace(now, s.label);

    // --- peaks ---------------------------------------------------------------------
    if (!nether && !this.peakLatch && s.y > 118 && s.sky > 0.95) {
      this.peakLatch = true;
      this.playStinger('peak', 300);
    }
    if (s.y < 100) this.peakLatch = false;

    this.feelThreat(s.threat);
    this.reapBeds(now);
  }

  /** A wave coming in: one of a few recorded ones, no two at the same speed;
   *  painted until they have loaded. */
  private breaker(k: number, pan: number): void {
    const n = this.turn('wave', 3);
    const buf = this.samples?.loop((['wave1', 'wave2', 'wave3'] as const)[n]);
    if (!buf) { this.wave(k, pan); return; }
    const from = clamp(pan + rand(-0.5, 0.5), -0.9, 0.9);
    const e = this.open('amb', 0.1 * k, { pan: from, lp: 2400 + 3000 * k });
    if (!e) return;
    const src = this.ctx!.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rand(0.66, 0.92);
    src.connect(e.out);
    this.run(e, src, e.t, e.t + buf.duration / src.playbackRate.value + 0.05);
  }

  /** The Nether's floor: a furnace breathing a long way down. */
  private netherFloor(on: boolean): void {
    if (!on && !this.beds.has('floor') && !this.beds.has('floor~')) return;
    this.recBed('floor', 'embers', on && this.settingsSound() ? 0.17 : 0, { tc: 2.5 }, 1, (into, bed) => {
      const src = this.loopSrc(this.brown!, 0.5);
      const lp = this.filt('lowpass', 160, 2);
      this.lfo(bed, 0.09, 0.03, bed.g.gain);
      src.connect(lp).connect(into);
      bed.srcs.push(src);
      bed.nodes.push(lp);
    });
    if (!on) this.reapBeds(this.ctx!.currentTime);
  }

  // --- Nether biomes: one bed per biome, levelled by the blended weights so
  //     walking between them crossfades; plus the portal hum and charge swell

  /** latest Nether biome weights (null outside the Nether) — flavours the cues */
  private netherW: Record<string, number> | null = null;
  private soulWindT = 0;

  /**
   * Steer the Nether ambience: `w` = biome weights (null = not in the Nether),
   * `hum`/`humPan` = the nearest portal's hum (0..1), `charge` = how far the
   * player is through standing in a portal (0..1). Call a few times a second.
   */
  netherScape(w: Record<string, number> | null, hum: number, humPan: number, charge: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.amb) return;
    const quiet = !this.settingsSound() || this.musicMode === 'menu';
    this.netherW = w;
    const k = (b: string): number => (w && !quiet ? w[b] ?? 0 : 0);

    // crimson forest: a deep, slowly breathing rumble with a growl in it
    this.bedSet('nCrimson', 0.11 * k('crimson'), { lp: 220, tc: 1.6 }, (into, bed) => {
      const src = this.loopSrc(this.brown!, 0.35);
      const bp = this.filt('bandpass', 75, 1.1);
      const g = ctx.createGain();
      g.gain.value = 0.7;
      this.lfo(bed, 0.11, 0.3, g.gain);
      src.connect(bp).connect(g).connect(into);
      const growl = ctx.createOscillator();
      growl.type = 'sawtooth';
      growl.frequency.value = 41;
      this.lfo(bed, 0.07, 3, growl.frequency);
      const glp = this.filt('lowpass', 120, 2);
      const gg = ctx.createGain();
      gg.gain.value = 0.05;
      this.lfo(bed, 0.19, 0.04, gg.gain);
      growl.connect(glp).connect(gg).connect(into);
      growl.start();
      bed.srcs.push(src, growl);
      bed.nodes.push(bp, g, glp, gg);
    });

    // warped forest: eerie high tones shimmering against each other
    this.bedSet('nWarped', 0.028 * k('warped'), { tc: 1.6 }, (into, bed) => {
      [587.3, 880.9, 1318.5, 1975.5, 2489].forEach((f, i) => {
        const o = ctx.createOscillator();
        o.frequency.value = f;
        this.lfo(bed, 0.05 + i * 0.037, f * 0.006, o.frequency);
        const g = ctx.createGain();
        g.gain.value = 0.22 / (1 + i * 0.5);
        this.lfo(bed, 0.13 + i * 0.071, 0.18 / (1 + i * 0.5), g.gain);
        o.connect(g).connect(into);
        o.start(ctx.currentTime + i * 0.3);
        bed.srcs.push(o);
        bed.nodes.push(g);
      });
      const air = this.loopSrc(this.pink!, 1);
      const bp = this.filt('bandpass', 3400, 3);
      const ag = ctx.createGain();
      ag.gain.value = 0.35;
      air.connect(bp).connect(ag).connect(into);
      bed.srcs.push(air);
      bed.nodes.push(bp, ag);
    });

    // soul sand valley: a hollow, ghostly wind whose howl wanders
    const soul = this.bedSet('nSoul', 0.075 * k('soul'), { tc: 1.6 }, (into, bed) => {
      const src = this.loopSrc(this.pink!, 0.8);
      for (const [key, f, q] of [['a', 420, 9], ['b', 760, 11]] as [string, number, number][]) {
        const bp = this.filt('bandpass', f, q);
        const g = ctx.createGain();
        g.gain.value = key === 'a' ? 1 : 0.6;
        src.connect(bp).connect(g).connect(into);
        bed.nodes.push(bp, g);
        bed.x[key] = bp;
      }
      const low = this.filt('lowpass', 160);
      const lg = ctx.createGain();
      lg.gain.value = 0.35;
      src.connect(low).connect(lg).connect(into);
      bed.srcs.push(src);
      bed.nodes.push(low, lg);
    });
    if (soul) {
      this.soulWindT -= 0.2;
      if (this.soulWindT <= 0) {
        this.soulWindT = rand(1.5, 4);
        (soul.x.a as BiquadFilterNode).frequency.setTargetAtTime(rand(300, 620), ctx.currentTime, 1.4);
        (soul.x.b as BiquadFilterNode).frequency.setTargetAtTime(rand(560, 1100), ctx.currentTime, 1.8);
      }
    }

    // basalt deltas: a heavy low rumble; the crackle comes as grains below
    this.bedSet('nBasalt', 0.09 * k('basalt'), { lp: 130, tc: 1.6 }, (into, bed) => {
      const src = this.loopSrc(this.brown!, 0.5);
      src.connect(into);
      bed.srcs.push(src);
    });
    if (k('basalt') > 0.05 && chance(0.4 * k('basalt'))) {
      const e = this.open('amb', (SFX_GAIN.crackle ?? 1) * 0.3 * k('basalt'), { pan: rand(-0.9, 0.9) });
      if (e) { this.buildSfx(e, 'crackle'); this.seal(e); }
    }

    // nether wastes: hot wind over the furnace
    this.recBed('nWastes', 'wind', 0.05 * k('wastes'), { lp: 700, tc: 1.6 }, 1, (into, bed) => {
      const src = this.loopSrc(this.brown!, 0.7);
      src.connect(into);
      bed.srcs.push(src);
    });

    // a hearth's fire: a low roar that comes and goes like breath, a draught
    // whistling in the stones, and coals settling
    this.bedSet('portalHum', quiet ? 0 : 0.1 * hum, { pan: humPan * 0.8, lp: 2600, tc: 0.4 }, (into, bed) => {
      const roar = this.loopSrc(this.brown!, 1), rl = this.filt('lowpass', 240, 0.8), rg = ctx.createGain();
      rg.gain.value = 1.5;
      this.lfo(bed, 0.18, 0.6, rg.gain); this.lfo(bed, 0.18, 90, rl.frequency);
      roar.connect(rl).connect(rg).connect(into);
      const air = this.loopSrc(this.pink!, 1), bp = this.filt('bandpass', 620, 5), ag = ctx.createGain();
      ag.gain.value = 0.35;
      this.lfo(bed, 0.18, 0.25, ag.gain); this.lfo(bed, 0.11, 120, bp.frequency);
      air.connect(bp).connect(ag).connect(into);
      bed.srcs.push(roar, air);
      bed.nodes.push(rl, rg, bp, ag);
    });

    // standing in the fire: a rising, whirling swell (it peaks as you're taken)
    const c = quiet ? 0 : Math.pow(charge, 1.3);
    const ch = this.bedSet('portalCharge', 0.16 * c, { lp: 300 + 3200 * c, tc: 0.25 }, (into, bed) => {
      const n = this.loopSrc(this.pink!, 1);
      const bp = this.filt('bandpass', 700, 1.6);
      this.lfo(bed, 3.1, 300, bp.frequency);
      n.connect(bp).connect(into);
      const o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.value = 110;
      const og = ctx.createGain();
      og.gain.value = 0.25;
      this.lfo(bed, 5.5, 0.12, og.gain);
      o.connect(og).connect(into);
      o.start();
      bed.srcs.push(n, o);
      bed.nodes.push(bp, og);
      bed.x.osc = o;
    });
    if (ch) (ch.x.osc as OscillatorNode).frequency.setTargetAtTime(110 + 330 * c, ctx.currentTime, 0.3);
    this.reapBeds(ctx.currentTime);
  }

  /** Not a sound for so many seconds. */
  hush(secs: number): void { this.ensure(); this.desk?.hush(secs); }
  /** Something as large as the land lets its breath go, for the first time in ages. */
  landBreath(loud = 1): void {
    this.ensure();
    const e = this.open('sfx', loud);
    if (!e) return;
    // a short breath in, then a very long one out, with the ground humming under it
    this.nz(e, { dur: 1.5, vol: 0.2, color: 'pink', type: 'bandpass', f: 240, f1: 620, q: 1, attack: 1.1 });
    this.nz(e, { at: 1.5, dur: 6.2, vol: 0.62, color: 'brown', type: 'lowpass', f: 620, f1: 110, attack: 0.9 });
    this.nz(e, { at: 1.5, dur: 5.4, vol: 0.26, color: 'pink', type: 'bandpass', f: 560, f1: 170, q: 0.9, attack: 0.7 });
    for (const [f, v] of [[36.7, 0.2], [73.4, 0.14], [110, 0.05]] as [number, number][]) this.tn(e, { at: 1.4, dur: 6.6, f, f1: f * 0.985, glide: 6, vol: v, type: 'sine', attack: 1.6 });
    this.seal(e);
  }

  /** Stepping into a hearth: the flue draws its first breath. */
  portalTrigger(): void {
    this.ensure();
    const e = this.open('sfx', 0.9);
    if (!e) return;
    this.nz(e, { dur: 1.3, vol: 0.34, color: 'pink', type: 'bandpass', f: 260, f1: 1100, q: 1.6, attack: 0.55 });
    this.nz(e, { dur: 1.4, vol: 0.3, color: 'brown', type: 'lowpass', f: 160, f1: 420, attack: 0.5 });
    this.seal(e);
  }

  /** Dominant Nether biome from the last netherScape weights. */
  protected netherBiome(): string {
    const w = this.netherW;
    if (!w) return 'wastes';
    let best = 'wastes', bw = -1;
    for (const [b, v] of Object.entries(w)) if (v > bw) { bw = v; best = b; }
    return best;
  }

  /** A soft heartbeat that emerges and quickens as health drops — survival
   *  tension — over a low, slowly-beating dissonant drone. hpFrac is
   *  health/maxHealth; silent above 30%. Call every frame. */
  heartbeatTick(dt: number, hpFrac: number): void {
    const on = !!this.ctx && this.settingsSound() && hpFrac > 0 && hpFrac <= 0.3;
    const k = on ? 1 - hpFrac / 0.3 : 0; // 0 at 30% hp, 1 near death
    this.tensionT -= dt;
    if (this.tensionT <= 0) {
      this.tensionT = 0.5;
      this.bedSet('tension', on ? 0.02 + 0.035 * k : 0, { lp: 240 + 400 * k, tc: 1.2 }, (into, bed) => {
        // two low saws a semitone apart beat against each other
        for (const f of [55, 58.27, 110.3]) {
          const o = this.ctx!.createOscillator();
          o.type = f > 100 ? 'sine' : 'sawtooth';
          o.frequency.value = f;
          const g = this.ctx!.createGain();
          g.gain.value = f > 100 ? 0.5 : 0.35;
          o.connect(g).connect(into);
          o.start();
          bed.srcs.push(o);
          bed.nodes.push(g);
        }
      });
      if (!on) this.reapBeds(this.ctx?.currentTime ?? 0);
    }
    if (!on) { this.heartT = 0; return; }
    this.heartT -= dt;
    if (this.heartT > 0) return;
    this.heartT = 1.0 - k * 0.45; // ~1.0s → ~0.55s as it worsens
    const e = this.open('sfx', 0.5 + k * 0.8);
    if (!e) return;
    for (const [at, v] of [[0, 1], [0.16, 0.7]]) {
      this.tn(e, { at, dur: 0.12, f: 70, f1: 42, vol: 0.2 * v, attack: 0.01 });
      this.nz(e, { at, dur: 0.08, vol: 0.12 * v, color: 'brown', type: 'lowpass', f: 180 });
    }
    this.seal(e);
  }  private tensionT = 0;
}
