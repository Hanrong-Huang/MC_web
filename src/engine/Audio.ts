// Web Audio engine — every footstep, creak and mob voice is synthesized in code;
// the music mixes synth voices with a few recorded instruments.
//
// Layers (each class extends the one before it):
//   audio/Synth.ts        noise + wave tables, one-shot events, synthesis primitives
//   audio/Instruments.ts  the score's instruments
//   audio/MobVoices.ts    creatures
//   audio/Foley.ts        blocks, tools, doors, water, interface
//   audio/Wildlife.ts     birds, insects, cave noises, Nether voices
//   Audio.ts (here)       context, mixing desk, music director, ambience beds
//
//   sfx events ───► sfxBus ─► comp ──┐          (+ cave echo sized to the room)
//   ambience ─────► ambBus ──────────┼─► master ─► underwater LP ─► limiter ─► out
//   beds (wind, rain…) ─► ambBus     │     ▲
//   music notes ─► piece ─► musicBus ─► duck ─┘   (combat layer + stingers too)
//             (sends from all three) ─► reverb ────────┘   (+ tempo delay on music)
//
// Continuous ambience "beds" (wind, leaves, surf, streams, rain, snow, fire…)
// are driven by listen(), which probes the world around the player a few
// times a second (AudioScape.ts) and glides each bed toward its level/pan.

import { compose, fragment, stinger, suits, TITLE_SEED } from './AudioMusic';
import type { ComposeOpts, Composition, DayPart, Inst, MNote, MusicBiomeKey, MusicEnv, StingerKind } from './AudioMusic';
import type { SampleBank, SampledInst } from './AudioSamples';
import { probeScape, Scape, ScapeWorld, ScapePlayer, ScapeMob, ScapeWeather } from './AudioScape';
import { SFX_GAIN, SfxName } from './audio/Foley';
import { NONE } from './audio/Instruments';
import { Pool, chance, clamp, rand } from './audio/Synth';
import { AmbientEnv, Wildlife } from './audio/Wildlife';

export type { Gait, SfxName, UiSfx } from './audio/Foley';
export type { MobVoice } from './audio/MobVoices';
export type { AmbientEnv } from './audio/Wildlife';

/** Overworld biome flavour for the generative music (key/tempo/colour shifts). */
export type MusicBiome = MusicBiomeKey;

interface AudioSettings { music: boolean; sound: boolean; volume: number; musicVol: number; soundVol: number }

interface Piece { id: string; gain: number; notes: MNote[]; i: number; t0: number; end: number; out: GainNode; env: string; fading: boolean; name: string; tonic: number; minor: boolean; sampled: ReadonlySet<Inst>; biome?: string }
/** A continuous ambience loop: sources → (own filters) → lp → gain → pan → amb bus. */
interface Bed { srcs: AudioScheduledSourceNode[]; g: GainNode; pan: StereoPannerNode; lp: BiquadFilterNode; nodes: AudioNode[]; x: Record<string, AudioNode>; quiet: number } // quiet = ctx time it fell silent (0 = playing)
/** How rain is heard: out in it, under a canopy, under a roof, or deep inside. */
type Shelter = 'open' | 'leaves' | 'roof' | 'deep';

const SETTINGS_KEY = 'voxelcraft-audio';
/** Biomes with a sound of their own: these win over "coast" and "peak". */
const DISTINCT = new Set(['cherry_grove', 'bamboo_grove', 'karst', 'lotus_marsh', 'mushroom_island', 'coral_reef', 'kelp_forest', 'autumn_forest',
  'hot_springs', 'jungle', 'swamp', 'ice_spikes', 'volcano']);
const GREETING: Record<string, StingerKind> = {
  cherry_grove: 'eastern', bamboo_grove: 'eastern', karst: 'eastern', lotus_marsh: 'eastern',
  snow: 'frost', ice_spikes: 'frost', snowy_taiga: 'frost', ocean: 'sea', deep_ocean: 'sea', coral_reef: 'sea', kelp_forest: 'sea',
};

export class AudioEngine extends Wildlife {
  private master: GainNode | null = null;
  private uwFilter: BiquadFilterNode | null = null;
  private sfxVerb: GainNode | null = null;
  private reverbIn: GainNode | null = null;
  private delay: DelayNode | null = null;
  private rainBuf: AudioBuffer | null = null;
  private combatBus: GainNode | null = null;
  private echo: { d: DelayNode; fb: GainNode; wet: GainNode } | null = null;
  private settings: AudioSettings = { music: true, sound: true, volume: 0.7, musicVol: 1, soundVol: 1 };
  // held so the effect graph isn't garbage-collected mid-session
  private fx: AudioNode[] = [];
  private pumpTimer = 0;
  // sampled instruments (AudioSamples.ts, imported lazily)
  private samplesAt = -1;       // ctx time sample loading was requested (-1 = never)
  private samplesLoad: Promise<void> | null = null;
  private samplesDone = false;

  // generative music state
  private musicMode: 'menu' | 'game' = 'game';
  private piece: Piece | null = null;
  private nextPieceAt = 6;
  private menuCount = 0;
  private recent: string[] = [];      // pieces heard lately, newest first
  private time: number | undefined;   // world clock 0..1 (0 = sunrise), when the caller gives it
  private placeWant = '';
  private placeSince = 0;
  private greetWant = '';
  private greetSince = 0;
  private greeted = new Set<string>();
  private nightSince = -1;            // ctx time the current night began under the open sky (-1 = it isn't night)
  private biome: MusicBiome | undefined;
  private envAt = -99;         // ctx time of the last ambientTick (game is live)
  private fragT = 40;          // seconds until a short musical fragment between pieces

  // ambience
  private atmosphereT = 8;
  private heartT = 0;
  private bubbleT = 2;
  private rainState: 'off' | 'rain' | 'thunder' = 'off';
  private patterT = 0;
  private snowK = 0;           // current snowfall level (0 = none)
  private blizzardK = 0;       // how hard the blizzard wind howls (0..1)
  private shimmerT = 1;
  private beds = new Map<string, Bed>();
  // soundscape probe + the state that reacts to it
  private scape: Scape | null = null;
  private scapeT = 0;
  private gust = 0.5;          // shared wind-gust signal (random walk), drives wind + leaves
  private gustTo = 0.5;
  private windPan = 0;
  private waveT = 2;
  private fireT = 0.5;
  private villageT = 8;
  private threat = 0;          // smoothed chase intensity → combat music layer
  private combatNext = 0;
  private combatBar = 0;
  private combatOn = false;
  private musicCtx = 'surface'; // surface | cave | nether | underwater: crossing one crossfades
  private dayPart: 'day' | 'night' | '' = '';
  private seenVillageAt = -999;
  private peakLatch = false;
  private surfaceSince = 0;
  private old: Piece[] = [];   // pieces fading out under a crossfade
  private uw: { src: AudioBufferSourceNode; g: GainNode; nodes: AudioNode[] } | null = null;
  private underwater = false;
  private netherBed: { src: AudioBufferSourceNode; g: GainNode; nodes: AudioNode[] } | null = null;
  private unlocked = false;
  private resuming = false;
  /** older iOS: the looping silent <audio> that holds the playback session */
  private silentEl: HTMLAudioElement | null = null;

  constructor() {
    super();
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (raw) this.settings = { ...this.settings, ...JSON.parse(raw) };
    } catch { /* default settings */ }
  }

  // ==========================================================================
  // settings
  // ==========================================================================

  get musicOn(): boolean { return this.settings.music; }
  get soundOn(): boolean { return this.settings.sound; }
  get volume(): number { return this.settings.volume; }
  get musicVolume(): number { return this.settings.musicVol; }
  get soundVolume(): number { return this.settings.soundVol; }

  // perceptual (squared) taper; 0.7 lands on the old fixed 0.35 master gain
  private masterFor(v: number): number { const c = clamp(v, 0, 1); return 0.72 * c * c; }

  /** Smoothly glide an AudioParam to a value (no zipper clicks). */
  private glide(p: AudioParam, v: number, time = 0.12): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    p.cancelScheduledValues(t);
    p.setValueAtTime(p.value, t);
    p.linearRampToValueAtTime(v, t + time);
  }

  /** Master loudness 0..1; ramps smoothly and persists. */
  setVolume(v: number): void {
    this.settings.volume = clamp(v, 0, 1);
    if (this.master) this.glide(this.master.gain, this.masterFor(this.settings.volume), 0.1);
    this.persist();
  }

  /** Music loudness 0..1 (relative to master). */
  setMusicVolume(v: number): void {
    this.settings.musicVol = clamp(v, 0, 1);
    this.applyBusGains();
    this.persist();
  }

  /** Sound-effect + ambience loudness 0..1 (relative to master). */
  setSoundVolume(v: number): void {
    this.settings.soundVol = clamp(v, 0, 1);
    this.applyBusGains();
    this.persist();
  }

  setMusic(on: boolean): void {
    this.settings.music = on;
    this.applyBusGains();
    if (!on) this.fadePiece(0.6);
    else if (this.ctx) this.nextPieceAt = this.ctx.currentTime + rand(1.5, 4);
    this.persist();
  }

  setSound(on: boolean): void {
    this.settings.sound = on;
    this.applyBusGains();
    this.persist();
  }

  private applyBusGains(): void {
    const s = this.settings;
    if (this.musicBus) this.glide(this.musicBus.gain, s.music ? s.musicVol : 0, 0.5);
    if (this.sfx) this.glide(this.sfx.gain, s.sound ? s.soundVol : 0, 0.08);
    if (this.amb) this.glide(this.amb.gain, s.sound ? s.soundVol : 0, 0.4);
  }

  private persist(): void {
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(this.settings)); } catch { /* ignore */ }
  }

  // ==========================================================================
  // context lifecycle
  // ==========================================================================

  /** Must be called from a user gesture at least once (safe to call repeatedly). */
  ensure(): void {
    this.iosPlayback();
    const ctx = this.ctx;
    if (ctx && ctx.state === 'running' && this.unlocked) return;
    // resume synchronously too, so a call inside a user gesture always counts
    if (ctx instanceof AudioContext && ctx.state !== 'running') ctx.resume().catch(() => { /* needs a gesture */ });
    void this.ensureRunning();
  }

  /** True once the Web Audio context is running (unlocked after a user gesture). */
  get isRunning(): boolean {
    return this.ctx?.state === 'running';
  }

  private async ensureRunning(): Promise<void> {
    if (!this.ctx) {
      this.iosPlayback();
      let ctx: AudioContext;
      try { ctx = new AudioContext({ latencyHint: 'interactive' }); } catch { return; }
      if (!this.attachContext(ctx)) return;
    }
    const ctx = this.ctx;
    if (!(ctx instanceof AudioContext)) return; // offline test contexts render on demand
    if (ctx.state !== 'running') this.unlocked = false;
    // one resume loop at a time — play() may be called many times per frame
    if (this.resuming) return;
    this.resuming = true;
    try {
      for (let i = 0; i < 24 && ctx.state !== 'running'; i++) {
        try { await ctx.resume(); } catch { /* gesture may be required */ }
        if ((ctx.state as string) === 'running') break;
        await new Promise<void>((r) => setTimeout(r, 25));
      }
    } finally {
      this.resuming = false;
    }
    if (ctx.state === 'running') this.unlock();
  }

  /** iPhone/iPad: Web Audio follows the ring/silent switch — in silent mode a
   *  web game makes no sound at all, while videos still play. Declaring the
   *  page's audio as media playback (Audio Session API, iOS 16.4+) lifts that;
   *  older iOS gets the same from a looping silent <audio> started in a tap. */
  private iosPlayback(): void {
    if (typeof navigator === 'undefined') return;
    const nav = navigator as Navigator & { audioSession?: { type: string } };
    if (nav.audioSession) {
      try { if (nav.audioSession.type !== 'playback') nav.audioSession.type = 'playback'; } catch { /* read-only here */ }
      return;
    }
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
      (/Macintosh/.test(navigator.userAgent) && (navigator.maxTouchPoints ?? 0) > 1); // iPadOS reports a Mac
    if (!ios || this.silentEl || typeof Audio === 'undefined') return;
    try {
      const a = new Audio(silentWavUrl());
      a.loop = true;
      a.setAttribute('playsinline', '');
      a.play().then(() => { this.silentEl = a; }, () => { /* needs a tap: retried on the next one */ });
    } catch { /* no media element */ }
  }

  /** iOS/Safari unlock trick: play a one-sample silent buffer while the context
   *  is running inside a user gesture. Only marked done when state is 'running'. */
  private unlock(): void {
    const ctx = this.ctx;
    if (this.unlocked || !ctx || ctx.state !== 'running') return;
    try {
      const b = ctx.createBufferSource();
      b.buffer = ctx.createBuffer(1, 1, 22050);
      b.connect(ctx.destination);
      b.start(0);
      this.unlocked = true;
      if (this.nextPieceAt < ctx.currentTime) this.nextPieceAt = ctx.currentTime + (this.musicMode === 'menu' ? 0.6 : 6);
    } catch { /* ignore — ensure() will retry on the next gesture */ }
  }

  /** Build the mixing graph on a context. Public so a test harness can render
   *  the engine into an OfflineAudioContext. */
  attachContext(ctx: BaseAudioContext): boolean {
    try {
      this.ctx = ctx;
      const s = this.settings;
      this.master = ctx.createGain();
      this.master.gain.value = this.masterFor(s.volume);
      // master → underwater lowpass (transparent until submerged) → limiter → out
      this.uwFilter = ctx.createBiquadFilter();
      this.uwFilter.type = 'lowpass';
      this.uwFilter.frequency.value = 20000;
      this.uwFilter.Q.value = 0.7;
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -5;
      limiter.knee.value = 3;
      limiter.ratio.value = 16;
      limiter.attack.value = 0.002;
      limiter.release.value = 0.18;
      this.master.connect(this.uwFilter).connect(limiter).connect(ctx.destination);

      // shared reverb: procedural stereo impulse with damped (darker) tail
      const reverb = ctx.createConvolver();
      reverb.buffer = this.makeImpulse(3.2, 2.6);
      this.reverbIn = ctx.createGain();
      const verbOut = ctx.createGain();
      verbOut.gain.value = 0.85;
      this.reverbIn.connect(reverb).connect(verbOut).connect(this.master);

      // sound effects: gentle glue compression, small room send (grows in caves)
      this.sfx = ctx.createGain();
      this.sfx.gain.value = s.sound ? s.soundVol : 0;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -18;
      comp.knee.value = 10;
      comp.ratio.value = 3;
      comp.attack.value = 0.003;
      comp.release.value = 0.12;
      this.sfx.connect(comp).connect(this.master);
      this.sfxVerb = ctx.createGain();
      this.sfxVerb.gain.value = 0.035;
      this.sfx.connect(this.sfxVerb).connect(this.reverbIn);
      // cave echo: a darkened slapback whose delay follows the size of the
      // space (silent above ground)
      const ed = ctx.createDelay(1.0);
      ed.delayTime.value = 0.18;
      const efb = ctx.createGain();
      efb.gain.value = 0.3;
      const elp = ctx.createBiquadFilter();
      elp.type = 'lowpass';
      elp.frequency.value = 2200;
      const ewet = ctx.createGain();
      ewet.gain.value = 0;
      this.sfx.connect(ed);
      ed.connect(elp).connect(efb).connect(ed);
      elp.connect(ewet).connect(this.master);
      this.echo = { d: ed, fb: efb, wet: ewet };

      // ambience (birds, wind, cave cues, rain): its own bus, generous reverb
      this.amb = ctx.createGain();
      this.amb.gain.value = s.sound ? s.soundVol : 0;
      this.amb.connect(this.master);
      const ambVerb = ctx.createGain();
      ambVerb.gain.value = 0.3;
      this.amb.connect(ambVerb).connect(this.reverbIn);

      // music: bus (on/off × volume) → duck → master, plus reverb + tempo delay
      this.musicBus = ctx.createGain();
      this.musicBus.gain.value = s.music ? s.musicVol : 0;
      this.musicDuck = ctx.createGain();
      this.musicBus.connect(this.musicDuck).connect(this.master);
      // combat layer: its own gain under the music bus, raised by threat
      this.combatBus = ctx.createGain();
      this.combatBus.gain.value = 0;
      this.combatBus.connect(this.musicBus);
      const musicVerb = ctx.createGain();
      musicVerb.gain.value = 0.42;
      this.musicDuck.connect(musicVerb).connect(this.reverbIn);
      // soft feedback delay, darkened each repeat so echoes melt into the reverb
      this.delay = ctx.createDelay(2.0);
      this.delay.delayTime.value = 0.6;
      const fb = ctx.createGain();
      fb.gain.value = 0.28;
      const fbLp = ctx.createBiquadFilter();
      fbLp.type = 'lowpass';
      fbLp.frequency.value = 2600;
      const delayWet = ctx.createGain();
      delayWet.gain.value = 0.14;
      this.musicDuck.connect(this.delay);
      this.delay.connect(fbLp).connect(fb).connect(this.delay);
      this.delay.connect(delayWet).connect(this.master);
      delayWet.connect(this.reverbIn);
      this.fx = [limiter, reverb, verbOut, comp, ambVerb, musicVerb, fb, fbLp, delayWet, elp];

      // shared noise sources: generated once, played from random offsets
      this.white = this.makeNoise('white');
      this.pink = this.makeNoise('pink');
      this.brown = this.makeNoise('brown');
      this.pianoWave = this.makeWave([1, 0.42, 0.26, 0.19, 0.1, 0.07, 0.055, 0.03, 0.022, 0.012, 0.008]);
      this.padWave = this.makeWave([1, 0.5, 0.33, 0.22, 0.14, 0.09, 0.06, 0.04]);
      this.harpWave = this.makeWave([1, 0.55, 0.24, 0.16, 0.07, 0.05, 0.02]);
      this.fluteWave = this.makeWave([1, 0.32, 0.12, 0.05, 0.02]);
      this.ocarinaWave = this.makeWave([1, 0.04, 0.07, 0.01]);

      if (typeof window !== 'undefined' && ctx instanceof AudioContext) {
        this.pumpTimer = window.setInterval(this.pump, 120);
        // build the rain texture ahead of time, off the critical path
        window.setTimeout(() => { if (!this.rainBuf && this.ctx) this.rainBuf = this.makeRain(); }, 4000);
        // real instrument samples for the music: fetched in the background
        // once the context exists (a user gesture made it), synth until then
        this.samplesAt = ctx.currentTime;
        window.setTimeout(() => { void this.loadSamples(); }, 250);
      }
      this.nextPieceAt = ctx.currentTime + (this.musicMode === 'menu' ? 0.6 : 6);
      return true;
    } catch {
      this.ctx = null;
      return false;
    }
  }

  /** Load the sampled music instruments (public/audio). Called by
   *  itself on a live context; harnesses call it on an offline one. Resolves
   *  to the instruments that ended up sampled. */
  async loadSamples(only?: readonly SampledInst[]): Promise<string[]> {
    const ctx = this.ctx;
    if (!ctx) return [];
    this.samplesLoad ??= (async () => {
      try {
        const { SampleBank } = await import('./AudioSamples');
        const bank = new SampleBank(ctx, 'audio/') // relative to the page, like the build's base './';
        this.samples = bank;
        await bank.load(only);
      } catch { /* offline / blocked: the synth voices carry on */ }
      this.samplesDone = true;
    })();
    await this.samplesLoad;
    return [...(this.samples?.ready() ?? [])];
  }

  /** Voice / scheduler counters (for harnesses and debugging). */
  debugStats(): { live: Record<Pool, number>; peak: Record<Pool, number>; piece: string | null; rain: string; nether: boolean; beds: Record<string, number>; threat: number; fading: number; samples: Record<string, string> | null; sampledNotes: number; sampleVoices: number } {
    const beds: Record<string, number> = {};
    for (const [k, b] of this.beds) beds[k] = +b.g.gain.value.toFixed(4);
    return {
      live: { ...this.live }, peak: { ...this.livePeak }, piece: this.piece?.name ?? null, rain: this.rainState,
      nether: !!this.netherBed, beds, threat: +this.threat.toFixed(2), fading: this.old.length,
      samples: this.samples?.status() ?? null, sampledNotes: this.samples?.played ?? 0,
      sampleVoices: this.samples && this.ctx ? this.samples.voices(this.ctx.currentTime) : 0,
    };
  }

  // ==========================================================================
  // weather + underwater beds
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

  // ---- beds: long-lived loops glided toward a level --------------------------

  /** A looping noise source started at a random offset. */
  private loopSrc(buf: AudioBuffer, rate = 1): AudioBufferSourceNode {
    const src = this.ctx!.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.playbackRate.value = rate;
    src.start(this.ctx!.currentTime, Math.random() * buf.duration);
    return src;
  }

  private filt(type: BiquadFilterType, f: number, q = 0.7): BiquadFilterNode {
    const b = this.ctx!.createBiquadFilter();
    b.type = type;
    b.frequency.value = f;
    b.Q.value = q;
    return b;
  }

  /** Create (if needed) and steer a named bed. `build` wires its sources into
   *  `into` the first time; returns null when there's nothing to play. */
  private bedSet(name: string, level: number, o: { pan?: number; lp?: number; tc?: number },
    build: (into: AudioNode, b: Bed) => void): Bed | null {
    const ctx = this.ctx;
    if (!ctx || !this.amb) return null;
    let b = this.beds.get(name);
    if (!b) {
      if (level <= 0.0005) return null;
      const lp = this.filt('lowpass', o.lp ?? 18000);
      const g = ctx.createGain();
      g.gain.value = 0;
      const pan = ctx.createStereoPanner();
      pan.pan.value = clamp(o.pan ?? 0, -1, 1);
      lp.connect(g).connect(pan).connect(this.amb);
      b = { srcs: [], g, pan, lp, nodes: [lp, g, pan], x: {}, quiet: 0 };
      build(lp, b);
      this.beds.set(name, b);
    }
    const t = ctx.currentTime;
    b.g.gain.setTargetAtTime(Math.max(0, level), t, o.tc ?? 0.6);
    if (o.pan !== undefined) b.pan.pan.setTargetAtTime(clamp(o.pan, -1, 1), t, 0.5);
    if (o.lp !== undefined) b.lp.frequency.setTargetAtTime(o.lp, t, 0.5);
    b.quiet = level <= 0.0005 ? b.quiet || t : 0;
    return b;
  }

  /** Fade a bed out and release all of its nodes. */
  private bedStop(name: string, fade = 1.5): void {
    const b = this.beds.get(name);
    const ctx = this.ctx;
    if (!b || !ctx) return;
    this.beds.delete(name);
    const t = ctx.currentTime;
    b.g.gain.cancelScheduledValues(t);
    b.g.gain.setValueAtTime(b.g.gain.value, t);
    b.g.gain.linearRampToValueAtTime(0, t + fade);
    const first = b.srcs[0];
    const release = (): void => {
      for (const s of b.srcs) s.disconnect();
      for (const n of b.nodes) n.disconnect();
      for (const n of Object.values(b.x)) n.disconnect();
    };
    if (first) first.onended = release;
    for (const s of b.srcs) { try { s.stop(t + fade + 0.05); } catch { /* already stopped */ } }
    if (!first) release();
  }

  /** Beds that have sat silent for a while are torn down to save CPU. */
  private reapBeds(now: number): void {
    for (const [k, b] of this.beds) if (b.quiet && now - b.quiet > 6) this.bedStop(k, 0.3);
  }

  /** Drive the continuous rain bed. Call with kind='off' to stop. A warm,
   *  low-passed wash with slow natural swells over a soft rumble; under a
   *  canopy the highs soften, under a roof it becomes a muffled drumming. */
  setRain(kind: 'off' | 'rain' | 'thunder', intensity = 0.6, sheltered: boolean | Shelter = false): void {
    this.ensure();
    const ctx = this.ctx;
    if (!ctx || !this.amb) return;
    if (kind === 'off') {
      if (this.rainState !== 'off') { this.bedStop('rain', 2.5); this.bedStop('rainLow', 2.5); }
      this.rainState = 'off';
      return;
    }
    const k = clamp(intensity, 0, 1);
    const sh: Shelter = sheltered === true ? 'roof' : sheltered === false ? 'open' : sheltered;
    this.rainState = kind;
    if (!this.rainBuf) this.rainBuf = this.makeRain();
    const storm = kind === 'thunder' ? 1.15 : 1;
    const shelterGain = sh === 'roof' ? 0.8 : sh === 'deep' ? 0.3 : sh === 'leaves' ? 0.9 : 1;
    const level = (0.05 + 0.075 * k) * storm * shelterGain;
    const lp = sh === 'roof' ? 520 : sh === 'deep' ? 260 : sh === 'leaves' ? 1500 : 1900 + 700 * k;
    const b = this.bedSet('rain', level, { lp, tc: 1.2 }, (into, bed) => {
      const src = this.loopSrc(this.rainBuf!);
      const hp = this.filt('highpass', 90);
      src.connect(hp).connect(into);
      // slow, natural intensity swells: two incommensurate LFOs on the gain
      const depth = this.ctx!.createGain();
      depth.gain.value = 0;
      depth.connect(bed.g.gain);
      bed.srcs.push(src);
      for (const hz of [0.031, 0.0137]) {
        const l = this.ctx!.createOscillator();
        l.frequency.value = hz;
        l.connect(depth);
        l.start();
        bed.srcs.push(l);
      }
      bed.nodes.push(hp);
      bed.x.depth = depth;
    });
    if (b) (b.x.depth as GainNode).gain.setTargetAtTime(level * 0.22, ctx.currentTime, 1);
    // a warm low rumble underneath (heavier in a storm, fuller under a roof)
    const low = (0.035 + 0.04 * k) * (kind === 'thunder' ? 1.5 : 1) * (sh === 'roof' ? 1.25 : sh === 'deep' ? 0.5 : 1);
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
      this.nz(e, { dur: 0.04, vol: rand(0.015, 0.035), color: 'pink', type: 'bandpass', f: rand(1000, 1900), q: 1.2 });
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
    const e = this.open('sfx', (SFX_GAIN.thunder ?? 1) * vol, { at: ctx.currentTime + delay, pan: rand(-0.4, 0.4) });
    if (!e) return;
    this.level = vol;
    this.buildSfx(e, 'thunder');
    this.seal(e);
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

  /** The wind bed: a gusting band of noise with a resonant whistle on top.
   *  `howl` (0..1) brings in the blizzard whistle; `muffle` darkens it indoors. */
  private windBed(level: number, howl: number, muffle: boolean): void {
    const g = this.gust;
    const b = this.bedSet('wind', level * (0.4 + 0.8 * g), { pan: this.windPan, lp: muffle ? 420 : 5000, tc: 0.7 }, (into, bed) => {
      const src = this.loopSrc(this.pink!, 0.8);
      const bp = this.filt('bandpass', 420, 0.6);
      src.connect(bp).connect(into);
      const ws = this.loopSrc(this.white!, 1);
      const wbp = this.filt('bandpass', 950, 14);
      const wbp2 = this.filt('bandpass', 1500, 18);
      const wg = this.ctx!.createGain();
      wg.gain.value = 0;
      ws.connect(wbp).connect(wg);
      ws.connect(wbp2).connect(wg);
      wg.connect(into);
      bed.srcs.push(src, ws);
      bed.nodes.push(bp, wbp, wbp2, wg);
      bed.x.bp = bp;
      bed.x.wbp = wbp;
      bed.x.wbp2 = wbp2;
      bed.x.wg = wg;
    });
    if (!b || !this.ctx) return;
    const t = this.ctx.currentTime;
    (b.x.bp as BiquadFilterNode).frequency.setTargetAtTime(260 + 560 * g, t, 0.8);
    (b.x.wbp as BiquadFilterNode).frequency.setTargetAtTime(620 + 900 * g + rand(-90, 90), t, 1.2);
    (b.x.wbp2 as BiquadFilterNode).frequency.setTargetAtTime(1100 + 1100 * g + rand(-150, 150), t, 1.5);
    (b.x.wg as GainNode).gain.setTargetAtTime(howl * (0.35 + 2.2 * g * g), t, 0.6);
  }

  /** Muffle the whole mix and run a soft bubble bed while the head is submerged. */
  setUnderwater(on: boolean): void {
    this.ensure();
    const ctx = this.ctx;
    if (!ctx || !this.uwFilter || !this.amb) return;
    if (on === this.underwater) return;
    this.underwater = on;
    const t = ctx.currentTime;
    const f = this.uwFilter.frequency;
    f.cancelScheduledValues(t);
    f.setValueAtTime(f.value, t);
    f.exponentialRampToValueAtTime(on ? 600 : 20000, t + 0.45);
    if (on && !this.uw) {
      const src = ctx.createBufferSource();
      src.buffer = this.brown;
      src.loop = true;
      src.playbackRate.value = 0.6;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 420;
      lp.Q.value = 0.8;
      const g = ctx.createGain();
      g.gain.value = 0;
      src.connect(lp).connect(g).connect(this.amb);
      src.onended = () => { src.disconnect(); lp.disconnect(); g.disconnect(); };
      src.start();
      this.glide(g.gain, 0.12, 0.5);
      this.uw = { src, g, nodes: [lp] };
      this.bubbleT = 0.3;
    } else if (!on && this.uw) {
      this.glide(this.uw.g.gain, 0, 0.4);
      this.uw.src.stop(t + 0.5);
      this.uw = null;
    }
  }

  private flowBed: { g: GainNode; roar: GainNode; srcs: AudioScheduledSourceNode[] } | null = null;

  /** Loop bed for nearby moving water: `level` 0..1 (how much flowing water /
   *  waterfall is close by), `fall` 0..1 how much of it is falling (adds a
   *  deeper roar). Call every so often; it glides between settings. */
  setWaterFlow(level: number, fall = 0): void {
    const ctx = this.ctx;
    if (!ctx || !this.amb) return;
    const k = clamp(level, 0, 1);
    if (k < 0.01) {
      if (this.flowBed) {
        const b = this.flowBed;
        this.flowBed = null;
        this.glide(b.g.gain, 0, 0.8);
        for (const s of b.srcs) s.stop(ctx.currentTime + 0.9);
      }
      return;
    }
    if (!this.flowBed) {
      // babble: pink noise through a wobbling bandpass; roar: brown noise
      const babble = ctx.createBufferSource();
      babble.buffer = this.pink; babble.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass'; bp.frequency.value = 1100; bp.Q.value = 0.7;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.37;
      const lg = ctx.createGain();
      lg.gain.value = 380;
      lfo.connect(lg).connect(bp.frequency);
      const roar = ctx.createBufferSource();
      roar.buffer = this.brown; roar.loop = true; roar.playbackRate.value = 0.8;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = 500;
      const rg = ctx.createGain();
      rg.gain.value = 0;
      const g = ctx.createGain();
      g.gain.value = 0;
      babble.connect(bp).connect(g);
      roar.connect(lp).connect(rg).connect(g);
      g.connect(this.amb);
      const all: AudioNode[] = [babble, roar, lfo, bp, lg, lp, rg, g];
      babble.onended = () => { for (const n of all) n.disconnect(); };
      babble.start(ctx.currentTime, Math.random() * 1.5);
      roar.start(ctx.currentTime, Math.random() * 1.5);
      lfo.start();
      this.flowBed = { g, roar: rg, srcs: [babble, roar, lfo] };
    }
    this.glide(this.flowBed.g.gain, 0.09 * k, 0.9);
    this.glide(this.flowBed.roar.gain, 0.9 * clamp(fall, 0, 1), 0.9);
  }

  /** A short weather gesture; callers retrigger it every ~1-2 seconds.
   *  (listen() drives weather by itself; this remains for older callers.) */
  weatherLoop(kind: 'rain' | 'thunder' | 'snow', intensity: number, isNight = false, sheltered = false): void {
    this.ensure();
    if (!this.ctx) return;
    const k = clamp(intensity, 0, 1);
    if (k <= 0.02) return;
    if (kind === 'snow') {
      this.setSnow(k, sheltered ? 'roof' : 'open');
      if (chance(0.45)) this.windGust(rand(2.5, 4), 0.05 * k, isNight);
      return;
    }
    this.setRain(kind, k, sheltered);
  }


  // ==========================================================================
  // generative music + ambience
  // ==========================================================================

  /** Title-screen music on/off. The game switches it off when a world starts;
   *  in-game pieces then follow ambientTick's environment. */
  setMenuMusic(on: boolean): void {
    const want = on ? 'menu' : 'game';
    if (this.musicMode === want) return;
    this.musicMode = want;
    this.fadePiece(on ? 1.5 : 3);
    this.menuCount = 0;
    this.envAt = -99;
    if (this.ctx) this.nextPieceAt = this.ctx.currentTime + (on ? 1.2 : rand(10, 22));
    if (!on) this.fragT = rand(50, 90);
    if (on) {
      this.setRain('off'); this.setSnow(0); this.setUnderwater(false); this.stopNetherBed(); this.setWaterFlow(0);
      for (const k of [...this.beds.keys()]) this.bedStop(k, 1.2);
      this.threat = 0;
      this.scape = null;
      this.dayPart = '';
    }
  }

  /** Scheduler heartbeat (timer-driven so the title screen has music too):
   *  instantiates notes just ahead of the audio clock and starts new pieces. */
  private pump = (): void => {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    this.pumpMusic(ctx.currentTime, typeof document !== 'undefined' && document.hidden ? 2.5 : 0.9);
  };

  /** Instantiate a piece's notes up to `horizon`. */
  private schedule(p: Piece, now: number, horizon: number): void {
    while (p.i < p.notes.length && p.t0 + p.notes[p.i].t < horizon) {
      const n = p.notes[p.i++];
      const at = p.t0 + n.t;
      if (at < now - 0.08) continue; // tab was throttled — drop, don't pile up
      this.note(n, Math.max(at, now + 0.01), p.out, p.sampled);
    }
  }

  /** Schedule music up to `now + ahead`. Public for offline-render harnesses. */
  pumpMusic(now: number, ahead: number): void {
    // pieces fading under a crossfade keep playing (quieter and quieter) until done
    if (this.old.length) {
      this.old = this.old.filter((q) => {
        if (now > q.end) { q.out.disconnect(); this.samples?.drop(q.out); return false; }
        this.schedule(q, now, Math.min(now + ahead, q.end - 0.3));
        return true;
      });
    }
    this.pumpCombat(now, ahead);
    const p = this.piece;
    if (p) {
      this.schedule(p, now, now + ahead);
      if (now > p.end) {
        p.out.disconnect();
        this.samples?.drop(p.out);
        this.piece = null;
        // a natural ending earns a silence
        this.nextPieceAt = now + (this.musicMode === 'menu' ? rand(5, 10) : this.scape?.creative ? rand(25, 60) : rand(35, 90));
      }
      return;
    }
    if (!this.settings.music || this.settings.musicVol <= 0) return;
    const live = this.musicMode === 'menu' || now - this.envAt < 4;
    // give the piano samples a few seconds to arrive so the title theme opens
    // on the real instrument (the synth takes over if they don't)
    const waiting = this.samplesAt >= 0 && !this.samplesDone && this.samples?.pending('piano') !== false && now - this.samplesAt < 6;
    if (live && now >= this.nextPieceAt && !waiting) this.startPiece(now);
  }

  /** What the music should be about right now. */
  private musicEnv(): MusicEnv {
    if (this.musicMode === 'menu') return 'menu';
    switch (this.musicCtx) {
      case 'underwater': return 'underwater';
      case 'cave': return 'cave';
      case 'nether': return 'nether';
    }
    if (this.dayPartNow() === 'night') return 'night';
    return this.scape?.creative && this.env === 'day' ? 'creative' : 'day';
  }

  /** The hour in words. Without a clock (older callers) day and night only. */
  private dayPartNow(): DayPart {
    const t = this.time;
    if (t === undefined) return this.env === 'night' ? 'night' : 'day';
    return t < 0.055 || t > 0.955 ? 'dawn' : t < 0.43 ? 'day' : t < 0.535 ? 'dusk' : 'night';
  }

  /** The place flavour: a village, a peak or the coast beat an ordinary biome,
   *  but never one with a sound of its own (a karst river is not "the beach"). */
  private musicBiome(): MusicBiome | undefined {
    const s = this.scape;
    if (s && this.musicCtx === 'surface') {
      if (s.villagers >= 3) return 'village';
      if (s.label && DISTINCT.has(s.label)) return s.label;
      if (s.y > 112 && s.sky > 0.9) return 'peak';
      if (s.ocean) return s.label.includes('ocean') ? s.label : s.leaves < 0.1 && s.y > 64 ? 'beach' : 'ocean';
      return s.label || this.biome;
    }
    return this.biome;
  }

  private moodOpts(): ComposeOpts {
    const s = this.scape;
    return {
      rain: this.rainState !== 'off', part: this.dayPartNow(),
      depth: s ? clamp((58 - s.y) / 52, 0, 1) : 0.3, crystal: !!s && s.crystal > 0.15,
    };
  }

  /** Begin a piece for the mood (optionally forcing a seed, for harnesses). */
  startPiece(now: number, seed?: number): string {
    if (!this.ctx || !this.musicBus) return '';
    const menu = this.musicMode === 'menu';
    const s = seed ?? (menu && this.menuCount === 0 ? TITLE_SEED : (Math.random() * 2 ** 31) | 0);
    this.menuCount++;
    const c = compose(this.musicEnv(), menu ? undefined : this.musicBiome(), s, { ...this.moodOpts(), recent: this.recent });
    return this.startComposed(c, now);
  }

  /** Put a composed piece on the desk and let the scheduler play it. */
  startComposed(c: Composition, now: number): string {
    const ctx = this.ctx;
    if (!ctx || !this.musicBus) return '';
    const menu = this.musicMode === 'menu';
    this.recent = [c.id, ...this.recent.filter((x) => x !== c.id)].slice(0, 3);
    const out = ctx.createGain();
    out.gain.value = c.gain;
    if (menu) {
      // title screen warmth: a little low-mid body, the top end rolled off
      const body = ctx.createBiquadFilter();
      body.type = 'lowshelf'; body.frequency.value = 260; body.gain.value = 2;
      const soft = ctx.createBiquadFilter();
      soft.type = 'lowpass'; soft.frequency.value = 4200; soft.Q.value = 0.5;
      out.connect(body).connect(soft).connect(this.musicBus);
    } else {
      out.connect(this.musicBus);
    }
    if (this.delay) this.delay.delayTime.setTargetAtTime(clamp(c.beat * 0.75, 0.25, 1.2), now, 0.3);
    this.piece = {
      id: c.id, gain: c.gain, notes: c.notes, i: 0, t0: now + 0.2, end: now + 0.2 + c.len + 9, out,
      env: menu ? 'menu' : this.musicCtx, fading: false, name: c.name, tonic: c.tonic, minor: c.minor,
      sampled: this.samples?.ready() ?? NONE,
      biome: menu ? undefined : this.musicBiome(),
    };
    return c.name;
  }

  /** Somewhere else now? A piece that belongs to the place you left bows out
   *  once the new place has held for a while; one that fits anywhere stays. */
  private checkPlace(now: number): void {
    const place = this.musicCtx === 'surface' ? this.musicBiome() ?? '' : '';
    if (place !== this.placeWant) { this.placeWant = place; this.placeSince = now; }
    const p = this.piece;
    if (!place || !p || p.fading || p.env !== 'surface' || now - this.placeSince < 22) return;
    if (now - p.t0 < 30 || p.end - now < 30 || p.biome === place) return;
    const env = this.musicEnv();
    const fits = (['dawn', 'day', 'dusk', 'night'] as const).some((part) => suits(p.id, part === 'night' ? 'night' : env === 'creative' ? env : 'day', place, { part }))
      || suits(p.id, 'day', place, { rain: true });
    if (fits) { p.biome = place; return; }
    this.fadePiece(9);
    this.nextPieceAt = now + rand(9, 18);
  }

  /** The first time a new kind of country is entered, a few notes greet it. */
  private greetPlace(now: number, label: string): void {
    if (label !== this.greetWant) { this.greetWant = label; this.greetSince = now; return; }
    if (now - this.greetSince < 5 || this.greeted.has(label)) return;
    const first = this.greeted.size === 0; // where the world opened: nothing to announce
    this.greeted.add(label);
    if (first || label === 'river' || label === 'plains') return;
    this.playStinger(GREETING[label] ?? 'discover', 100);
  }

  /** Fade the current piece out over `sec`; it keeps playing underneath
   *  whatever starts next (a crossfade), then releases itself. */
  private fadePiece(sec: number): void {
    const p = this.piece;
    if (!p || !this.ctx) return;
    p.fading = true;
    const t = this.ctx.currentTime;
    p.out.gain.cancelScheduledValues(t);
    p.out.gain.setValueAtTime(p.out.gain.value, t);
    p.out.gain.linearRampToValueAtTime(0, t + sec);
    p.end = t + sec + 0.1;
    this.old.push(p);
    this.piece = null;
  }

  /** A short situational cue: arriving in a village, topping a peak, dawn…
   *  Sits in the key of whatever is playing and ducks it while it sounds. */
  playStinger(kind: StingerKind, gap = 240): boolean {
    const ctx = this.ctx;
    if (!ctx || !this.musicBus || !this.settings.music || this.settings.musicVol <= 0) return false;
    const now = ctx.currentTime;
    const urgent = kind === 'death' || kind === 'survived';
    if (now - (this.lastAt.get('sting:' + kind) ?? -1e9) < gap || (!urgent && now - (this.lastAt.get('sting') ?? -1e9) < 40)) return false;
    this.lastAt.set('sting:' + kind, now);
    this.lastAt.set('sting', now);
    const p = this.piece;
    const c = stinger(kind, (Math.random() * 2 ** 31) | 0, p?.tonic);
    const t0 = now + 0.15;
    const sampled = this.samples?.ready() ?? NONE;
    for (const n of c.notes) this.note(n, t0 + n.t, this.musicBus, sampled);
    if (p) {
      const g = p.out.gain;
      g.cancelScheduledValues(now);
      g.setValueAtTime(g.value, now);
      g.linearRampToValueAtTime(0.35 * p.gain, now + 0.8);
      g.setValueAtTime(0.35 * p.gain, t0 + c.len * 0.7);
      g.linearRampToValueAtTime(p.gain, t0 + c.len + 2.5);
    } else if (this.nextPieceAt < t0 + c.len + 4) {
      this.nextPieceAt = t0 + c.len + rand(4, 10);
    }
    return true;
  }

  /** Two effects also touch the music: dying silences it for a slow falling
   *  figure, and an advancement is sung in the key of whatever is playing. */
  override play(name: SfxName, vol = 1): void {
    super.play(name, vol);
    if (name === 'death') {
      this.fadePiece(1.6);
      if (this.ctx) this.nextPieceAt = this.ctx.currentTime + rand(25, 45);
      this.playStinger('death', 6);
    }
  }
  protected override songKey(): number { return this.piece?.tonic ?? 53; }

  /** Combat layer: a low pulse of toms and a tense cello ostinato in the key of
   *  the current piece, faded in by how hard you're being chased. */
  private pumpCombat(now: number, ahead: number): void {
    const bus = this.combatBus;
    if (!bus) return;
    const want = this.threat > 0.08 && this.settings.music && this.musicMode === 'game';
    if (want && !this.combatOn) {
      this.combatOn = true;
      this.combatNext = now + 0.15;
      this.combatBar = 0;
    }
    if (!this.combatOn) return;
    bus.gain.setTargetAtTime(want ? 0.35 + 0.65 * this.threat : 0, now, want ? 0.8 : 2.2);
    if (!want && bus.gain.value < 0.01) { this.combatOn = false; return; }
    const beat = 0.6;
    while (this.combatNext < now + ahead) {
      if (this.combatNext >= now - 0.05) this.combatBarNotes(this.combatNext, beat);
      this.combatNext += beat * 4;
      this.combatBar++;
    }
  }

  private combatBarNotes(t: number, beat: number): void {
    const to = this.combatBus!;
    const k = (this.piece?.tonic ?? 50) - 12;
    const bar = this.combatBar, hot = this.threat;
    const put = (b: number, i: Inst, m: number, v: number, d = 0.4, p = 0): void =>
      this.note({ t: 0, i, m, v: v * rand(0.92, 1.06), d, p }, t + b * beat + rand(0, 0.008), to);
    // drums: a heartbeat at first, then four grooves in rotation with a fill every fourth bar
    const groove = hot < 0.35 ? [[0, 36, 0.9], [0.5, 36, 0.4], [2, 36, 0.8], [2.5, 36, 0.35]]
      : [[[0, 36, 1], [1.5, 41, 0.5], [2, 38, 0.8], [3, 43, 0.45]], [[0, 36, 1], [1, 43, 0.35], [1.5, 38, 0.6], [2.5, 36, 0.8], [3.5, 41, 0.45]],
        [[0, 36, 1], [0.75, 41, 0.4], [1.5, 38, 0.6], [2.25, 41, 0.4], [3, 38, 0.8]]][bar % 3];
    for (const [b, m, v] of groove) put(b, 'tom', m, v);
    if (bar % 4 === 3 && hot >= 0.35) for (const [b, m, v] of [[3, 45, 0.5], [3.25, 43, 0.55], [3.5, 40, 0.65], [3.75, 36, 0.8]]) put(b, 'tom', m, v, 0.3, (3.4 - b) * 0.5);
    if (hot > 0.3) for (const b of [1, 3]) put(b, 'frame', 50, 0.36, 0.3, 0.3);
    // low strings circle the flat second
    const ost = [[0, 0, 12, 0, 1, 0, 7, 0], [0, 0, 12, 0, 8, 0, 7, 1], [0, 12, 0, 1, 0, 12, 10, 8], [0, 0, 1, 0, 3, 1, 0, -2]][(bar >> 1) % 4];
    if (hot > 0.18) ost.forEach((o, i) => put(i * 0.5, 'cello', k + o, i % 4 === 0 ? 0.52 : 0.33, beat * 0.32, -0.2));
    // and when it is desperate, a chord that will not resolve over the top
    if (hot > 0.5) {
      const top = bar % 4 < 2 ? [24, 31, hot > 0.8 ? 25 : 36] : [24, 32, 37];
      for (const o of top) put(0, 'strings', k + o, 0.28, beat * 3.9, 0.25);
      if (hot > 0.75 && bar % 2 === 0) { put(0, 'horn', k + 12, 0.36, beat * 1.3, -0.1); put(1.5, 'horn', k + 13, 0.34, beat * 2, -0.1); }
    }
  }

  /** Call every frame; env + biome pick the mood of music and ambience. */
  ambientTick(dt: number, env: AmbientEnv = 'day', biome?: MusicBiome): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    if (this.musicMode === 'menu') this.setMenuMusic(false); // a world is running
    // the music "context" (surface / cave / nether / underwater) only changes
    // once the new one has held for a few seconds, then the piece crossfades
    const want = env === 'nether' ? 'nether' : this.underwater ? 'underwater' : env === 'cave' ? 'cave' : 'surface';
    if (want !== this.ctxWant) { this.ctxWant = want; this.ctxSince = now; }
    if (want !== this.musicCtx && now - this.ctxSince > (want === 'nether' ? 0.5 : 4)) {
      const from = this.musicCtx;
      this.musicCtx = want;
      if (this.piece && this.piece.env !== want) {
        this.fadePiece(want === 'underwater' || from === 'underwater' ? 3 : 6);
        this.nextPieceAt = now + (want === 'nether' ? rand(4, 8) : rand(3, 7));
      }
      if (want === 'cave' && from === 'surface' && now - this.surfaceSince > 30) this.playStinger('cave', 180);
      if (want === 'nether') this.playStinger('nether', 120);
      if (want === 'surface') this.surfaceSince = now;
    }
    // crossing into another Nether biome: once it has held a while, the piece
    // crossfades into one composed for the new biome
    if (want === 'nether' && this.musicCtx === 'nether') {
      if (biome !== this.nbWant) { this.nbWant = biome; this.nbSince = now; }
      const p = this.piece;
      if (p && !p.fading && p.env === 'nether' && biome && p.biome !== biome && now - this.nbSince > 10) {
        this.fadePiece(7);
        this.nextPieceAt = now + rand(4, 7);
      }
    }
    // dawn and dusk on the surface
    if ((env === 'day' || env === 'night') && want === 'surface') {
      if (this.dayPart && env !== this.dayPart) {
        const lasted = this.nightSince >= 0 ? now - this.nightSince : 0;
        this.playStinger(env === 'night' ? 'nightfall' : lasted > 150 && this.scape && !this.scape.creative ? 'survived' : 'sunrise', 300);
      }
      if (env === 'night') { if (this.nightSince < 0) this.nightSince = now; } else this.nightSince = -1;
      this.dayPart = env;
    }
    if (env !== this.env && this.sfxVerb && !this.scape) {
      // footsteps and digging echo underground (listen() refines this by room size)
      this.glide(this.sfxVerb.gain, env === 'cave' ? 0.34 : env === 'nether' ? 0.2 : 0.035, 2);
    }
    this.env = env;
    this.biome = biome;
    this.envAt = now;
    this.checkPlace(now);
    this.pump();

    // Nether: a constant low rumble bed
    if (env === 'nether') this.startNetherBed(); else this.stopNetherBed();

    if (!this.settings.sound) return;
    this.patterTick(dt);
    this.shimmerTick(dt);
    // environment ambience: birdsong by day, crickets and owls at night, dread
    // underground, lava and far wails in the Nether
    this.atmosphereT -= dt;
    if (this.atmosphereT <= 0) {
      if (this.rainState === 'off' || env === 'cave' || env === 'nether' || chance(0.25)) this.atmosphereCue(env, biome);
      this.atmosphereT = (env === 'cave' ? 9 : env === 'day' ? 7 : env === 'nether' ? 5 : 9) + Math.random() * 16;
    }
    // a short musical fragment now and then in the long gaps between pieces
    this.fragT -= dt;
    if (this.fragT <= 0) {
      this.fragT = rand(45, 100);
      if (!this.piece && this.settings.music && this.nextPieceAt - now > 20) this.playFragment(this.musicEnv());
    }
    if (this.underwater) {
      this.bubbleT -= dt;
      if (this.bubbleT <= 0) {
        this.bubbleT = rand(0.4, 2.2);
        const e = this.open('amb', 0.8, { pan: rand(-0.6, 0.6) });
        if (e) { this.bubbles(e, 1 + ((Math.random() * 3) | 0), 0.3, 0.05); this.seal(e); }
      }
    }
  }
  private ctxWant = 'surface';
  private nbWant: string | undefined;
  private nbSince = 0;
  private ducked = false;
  private ctxSince = 0;

  private playFragment(env: MusicEnv): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicBus) return;
    const c = fragment(env, (Math.random() * 2 ** 31) | 0, this.musicBiome());
    const t0 = ctx.currentTime + 0.1;
    const sampled = this.samples?.ready() ?? NONE;
    for (const n of c.notes) this.note(n, t0 + n.t, this.musicBus, sampled);
  }

  /** Probe the world around the player a few times a second and steer every
   *  ambience bed, the weather beds, the cave echo, the combat layer and the
   *  place stingers from it. `time` is the world clock (0..1, 0 = sunrise).
   *  Call every frame while a world is running. */
  listen(dt: number, world: ScapeWorld, player: ScapePlayer, mobs: readonly ScapeMob[], weather: ScapeWeather | null, time?: number): void {
    this.time = time;
    if (!this.ctx || this.musicMode === 'menu') return;
    this.scapeT -= dt;
    if (this.scapeT > 0) return;
    this.scapeT = 0.33;
    this.scape = probeScape(world, player, mobs, weather);
    this.applyScape(this.scape, 0.33);
  }

  /** Mix the ambience for one probe result. Public for harnesses. */
  applyScape(s: Scape, dt: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    this.scape = s;
    const nether = s.dim === 'nether';
    const under = s.underground;
    const shelter: Shelter = under || (s.enclosed > 0.9 && s.sky < 0.3) ? 'deep'
      : s.roof === 'solid' ? 'roof' : s.roof === 'leaves' ? 'leaves' : 'open';
    const exposure = shelter === 'open' ? 1 : shelter === 'leaves' ? 0.75 : shelter === 'roof' ? 0.3 : 0;
    const quiet = !this.settings.sound;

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
      : (0.01 + 0.075 * alt + (wet ? 0.025 * s.intensity : 0)) * windy * (exposure + indoorWind * 0.5) + 0.2 * this.blizzardK * Math.max(exposure, indoorWind);
    this.windBed(wind, clamp(this.blizzardK * 1.1 + alt * 0.4 - 0.15, 0, 1), exposure < 0.5);

    // --- foliage rustle, tugged by the same gusts ------------------------------
    const leafLvl = nether || under || quiet ? 0 : s.leaves * (0.006 + 0.03 * this.gust) * (wet ? 0.5 : 1) * (0.4 + 0.6 * exposure);
    this.bedSet('leaves', leafLvl, { pan: s.leafPan * 0.7, tc: 0.5 }, (into, bed) => {
      const src = this.loopSrc(this.pink!, 1.3);
      const hp = this.filt('highpass', 1100);
      const bp = this.filt('bandpass', 2600, 0.6);
      src.connect(hp).connect(bp).connect(into);
      bed.srcs.push(src);
      bed.nodes.push(hp, bp);
    });

    // --- sea / lake: a low surf bed plus waves rolling in -----------------------
    const surf = nether || quiet ? 0 : (s.ocean ? 1 : s.water > 0.4 ? (s.water - 0.4) * 0.8 : 0) * (under ? 0.2 : 0.5 + 0.5 * exposure);
    this.bedSet('surf', 0.03 * surf, { pan: s.waterPan * 0.5, lp: 420, tc: 1 }, (into, bed) => {
      const src = this.loopSrc(this.brown!, 0.9);
      src.connect(into);
      bed.srcs.push(src);
    });
    this.waveT -= dt;
    if (surf > 0.05 && this.waveT <= 0) {
      this.waveT = rand(4.5, 8.5);
      this.wave(surf, s.waterPan);
    }

    // --- streams and waterfalls ----------------------------------------------
    const flow = quiet ? 0 : s.flow * (under ? 0.8 : 1);
    const st = this.bedSet('stream', 0.045 * flow, { pan: s.flowPan * 0.7, tc: 0.6 }, (into, bed) => {
      const src = this.loopSrc(this.white!, 1);
      for (const k of ['a', 'b', 'c']) {
        const bp = this.filt('bandpass', 800, 5);
        const g = this.ctx!.createGain();
        g.gain.value = 0.6;
        src.connect(bp).connect(g).connect(into);
        bed.nodes.push(bp, g);
        bed.x[k] = bp;
      }
      // a waterfall's broadband roar rides on top when there's a lot of flow
      const fall = this.loopSrc(this.pink!, 1);
      const flp = this.filt('lowpass', 2200);
      const fg = this.ctx!.createGain();
      fg.gain.value = 0;
      fall.connect(flp).connect(fg).connect(into);
      bed.srcs.push(src, fall);
      bed.nodes.push(flp);
      bed.x.fg = fg;
    });
    if (st) {
      // burbling: the resonances wander every probe
      for (const k of ['a', 'b', 'c']) (st.x[k] as BiquadFilterNode).frequency.setTargetAtTime(rand(380, 1600), now, 0.12);
      (st.x.fg as GainNode).gain.setTargetAtTime(flow > 0.5 ? (flow - 0.5) * 1.6 : 0, now, 0.8);
      if (chance(0.3 * flow)) {
        const e = this.open('amb', 0.5 * flow, { pan: s.flowPan * 0.7 });
        if (e) { this.bubbles(e, 1 + ((Math.random() * 2) | 0), 0.25, 0.05); this.seal(e); }
      }
    }

    // --- fire, furnaces, lava ------------------------------------------------------
    this.bedSet('fire', quiet ? 0 : 0.04 * s.fire, { pan: s.firePan * 0.8, lp: 600, tc: 0.4 }, (into, bed) => {
      const src = this.loopSrc(this.brown!, 1.2);
      src.connect(into);
      bed.srcs.push(src);
    });
    this.fireT -= dt;
    if (s.fire > 0.05 && this.fireT <= 0 && !quiet) {
      this.fireT = rand(0.15, 0.7) / (0.3 + s.fire);
      const e = this.open('amb', (SFX_GAIN.crackle ?? 1) * 0.35 * s.fire, { pan: s.firePan * 0.8 });
      if (e) { this.buildSfx(e, 'crackle'); this.seal(e); }
    }
    this.bedSet('lava', quiet ? 0 : 0.05 * s.lava, { pan: s.lavaPan * 0.8, lp: 240, tc: 0.6 }, (into, bed) => {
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
    this.bedSet('caveAir', cave && !quiet ? 0.028 : 0, { lp: 130, tc: 2 }, (into, bed) => {
      const src = this.loopSrc(this.brown!, 0.5);
      src.connect(into);
      bed.srcs.push(src);
    });
    const room = clamp(s.room / 22, 0, 1);
    if (this.echo) {
      this.echo.wet.gain.setTargetAtTime(cave ? 0.05 + 0.16 * room : 0, now, 1);
      this.echo.d.delayTime.setTargetAtTime(clamp(0.05 + s.room * 0.017, 0.06, 0.42), now, 1);
      this.echo.fb.gain.setTargetAtTime(cave ? 0.18 + 0.22 * room : 0, now, 1);
    }
    if (this.sfxVerb) this.sfxVerb.gain.setTargetAtTime(cave ? 0.1 + 0.3 * room : nether ? 0.2 : 0.035 + 0.04 * s.enclosed, now, 1.5);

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

    // --- chases: the combat layer rises fast and settles slowly -----------------
    this.threat += (s.threat - this.threat) * (s.threat > this.threat ? 0.4 : 0.07);
    if (this.threat < 0.01) this.threat = 0;
    const p = this.piece;
    if (p && this.threat > 0.05) { p.out.gain.setTargetAtTime(p.gain * (1 - 0.6 * this.threat), now, 1.2); this.ducked = true; }
    else if (p && this.ducked && this.threat === 0) { p.out.gain.setTargetAtTime(p.gain, now, 2); this.ducked = false; }

    this.reapBeds(now);
  }

  private startNetherBed(): void {
    const ctx = this.ctx;
    if (this.netherBed || !ctx || !this.amb) return;
    const src = ctx.createBufferSource();
    src.buffer = this.brown;
    src.loop = true;
    src.playbackRate.value = 0.5;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 160;
    lp.Q.value = 2;
    const g = ctx.createGain();
    g.gain.value = 0;
    // slow swells, like a furnace breathing
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.09;
    const lg = ctx.createGain();
    lg.gain.value = 0.04;
    lfo.connect(lg).connect(g.gain);
    src.connect(lp).connect(g).connect(this.amb);
    src.onended = () => { try { lfo.stop(); } catch { /* already */ } for (const n of [src, lp, g, lfo, lg]) n.disconnect(); };
    src.start(0, Math.random());
    lfo.start();
    this.glide(g.gain, 0.12, 3);
    this.netherBed = { src, g, nodes: [lp, lfo, lg] };
  }

  private stopNetherBed(): void {
    const b = this.netherBed;
    if (!b || !this.ctx) return;
    this.glide(b.g.gain, 0, 2);
    b.src.stop(this.ctx.currentTime + 2.1);
    this.netherBed = null;
  }

  // --- Nether biomes: one bed per biome, levelled by the blended weights so
  //     walking between them crossfades; plus the portal hum and charge swell

  /** latest Nether biome weights (null outside the Nether) — flavours the cues */
  private netherW: Record<string, number> | null = null;
  private soulWindT = 0;

  /** A slow sine LFO wired into `param` (depth in the param's units). */
  private lfo(bed: Bed, rate: number, depth: number, param: AudioParam, type: OscillatorType = 'sine'): void {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = rate;
    const g = ctx.createGain();
    g.gain.value = depth;
    o.connect(g).connect(param);
    o.start(ctx.currentTime + Math.random() * 0.5);
    bed.srcs.push(o);
    bed.nodes.push(g);
  }

  /**
   * Steer the Nether ambience: `w` = biome weights (null = not in the Nether),
   * `hum`/`humPan` = the nearest portal's hum (0..1), `charge` = how far the
   * player is through standing in a portal (0..1). Call a few times a second.
   */
  netherScape(w: Record<string, number> | null, hum: number, humPan: number, charge: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.amb) return;
    const quiet = !this.settings.sound || this.musicMode === 'menu';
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

    // nether wastes: the low furnace roar
    this.bedSet('nWastes', 0.08 * k('wastes'), { lp: 260, tc: 1.6 }, (into, bed) => {
      const src = this.loopSrc(this.brown!, 0.7);
      const g = ctx.createGain();
      g.gain.value = 0.8;
      this.lfo(bed, 0.06, 0.25, g.gain);
      src.connect(g).connect(into);
      bed.srcs.push(src);
      bed.nodes.push(g);
    });

    // portal hum: a detuned low drone with a breathy whoosh riding on it
    this.bedSet('portalHum', quiet ? 0 : 0.085 * hum, { pan: humPan * 0.8, lp: 900, tc: 0.4 }, (into, bed) => {
      for (const [f, d, v] of [[55, 0, 0.5], [55.7, 0, 0.45], [110.4, 5, 0.3], [164.9, -6, 0.12]] as [number, number, number][]) {
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = f;
        o.detune.value = d;
        const g = ctx.createGain();
        g.gain.value = v;
        o.connect(g).connect(into);
        o.start();
        bed.srcs.push(o);
        bed.nodes.push(g);
      }
      const n = this.loopSrc(this.pink!, 1);
      const bp = this.filt('bandpass', 520, 2.5);
      this.lfo(bed, 0.23, 260, bp.frequency);
      const ng = ctx.createGain();
      ng.gain.value = 0.9;
      this.lfo(bed, 0.4, 0.4, ng.gain);
      n.connect(bp).connect(ng).connect(into);
      bed.srcs.push(n);
      bed.nodes.push(bp, ng);
    });

    // standing in a portal: a rising, whirling swell (it peaks as you're taken)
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

  /** Stepping into a portal: the vanilla trigger sound's first breath. */
  portalTrigger(): void {
    this.ensure();
    const e = this.open('sfx', 0.9);
    if (!e) return;
    this.nz(e, { dur: 1.4, vol: 0.28, color: 'pink', type: 'bandpass', f: 300, f1: 1400, q: 2.2, attack: 0.5 });
    this.tn(e, { dur: 1.5, f: 82, f1: 110, vol: 0.12, type: 'sawtooth', attack: 0.4, lp: 400 });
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
    const on = !!this.ctx && this.settings.sound && hpFrac > 0 && hpFrac <= 0.3;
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
  }
  private tensionT = 0;

}

let silentUrl = '';
/** A tenth of a second of silence as an 8-bit mono WAV (for iosPlayback). */
function silentWavUrl(): string {
  if (silentUrl) return silentUrl;
  const n = 800, b = new Uint8Array(44 + n), v = new DataView(b.buffer);
  const str = (o: number, t: string): void => { for (let i = 0; i < t.length; i++) b[o + i] = t.charCodeAt(i); };
  str(0, 'RIFF'); v.setUint32(4, 36 + n, true); str(8, 'WAVEfmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true);
  str(36, 'data'); v.setUint32(40, n, true);
  b.fill(128, 44); // 8-bit PCM silence is the midpoint
  silentUrl = URL.createObjectURL(new Blob([b], { type: 'audio/wav' }));
  return silentUrl;
}
