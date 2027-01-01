// Web Audio engine: context, player settings and the clock that drives it all.
//
// Layers (each class extends the one before it):
//   audio/Synth.ts        noise + wave tables, one-shot events, synthesis primitives
//   audio/Instruments.ts  the score's instruments (recorded ones: AudioSamples.ts)
//   audio/MobVoices.ts    creatures
//   audio/Foley.ts        blocks, tools, doors, water, interface
//   audio/Wildlife.ts     birds, insects, cave noises, Nether voices
//   audio/Beds.ts         continuous ambience loops, steered by level and pan
//   audio/Habitat.ts      who lives here and at what hour; places with a sound of their own
//   audio/Director.ts     which piece plays, how one gives way to the next, the chase
//   audio/Ambience.ts     weather, wind, water, fire, caves, the Nether
//   audio/Guest.ts        a place with sound of its own (a rift) moves in
//   Audio.ts (here)       context, settings, timer
//
// Everything lands on audio/Desk.ts: buses, the room the world sounds in, the
// music's hall, ducking and the limiter. Scenes.ts decides when a change of
// place counts; Layers.ts plays layered scores (chases now, boss fights later).

import type { MusicBiomeKey } from './AudioMusic';
import type { SampledInst } from './AudioSamples';
import { Desk, type Wind } from './audio/Desk';
import { FIRST } from './audio/Director';
import { Lodge } from './audio/Guest';
import { Pool, clamp } from './audio/Synth';

export type { Gait, SfxName, UiSfx } from './audio/Foley';
export type { MobVoice } from './audio/MobVoices';
export type { AmbientEnv } from './audio/Wildlife';

/** Overworld biome flavour for the music. */
export type MusicBiome = MusicBiomeKey;

interface AudioSettings { music: boolean; sound: boolean; volume: number; musicVol: number; soundVol: number; ambVol: number }
const SETTINGS_KEY = 'voxelcraft-audio';

export class AudioEngine extends Lodge {
  private settings: AudioSettings = { music: true, sound: true, volume: 0.7, musicVol: 1, soundVol: 1, ambVol: 1 };
  private pumpTimer = 0;
  // sampled instruments (AudioSamples.ts, imported lazily)
  private samplesLoad: Promise<void> | null = null;
  private unlocked = false;
  private resuming = false;
  private sleepT = 0;
  /** older iOS: the looping silent <audio> that holds the playback session */
  private silentEl: HTMLAudioElement | null = null;

  constructor() {
    super();
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (raw) {
        const saved = JSON.parse(raw) as Partial<AudioSettings>;
        this.settings = { ...this.settings, ...saved, ambVol: saved.ambVol ?? saved.soundVol ?? 1 }; // (one slider used to cover both)
      }
    } catch { /* default settings */ }
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', this.onHide);
  }

  // ==========================================================================
  // settings
  // ==========================================================================

  get musicOn(): boolean { return this.settings.music; }
  get soundOn(): boolean { return this.settings.sound; }
  get volume(): number { return this.settings.volume; }
  get musicVolume(): number { return this.settings.musicVol; }
  /** effects, footsteps, creatures, menus */
  get soundVolume(): number { return this.settings.soundVol; }
  /** wind, water, weather, birds and insects */
  get ambienceVolume(): number { return this.settings.ambVol; }
  protected settingsSound(): boolean { return this.settings.sound; }
  protected musicAllowed(): boolean { return this.settings.music && this.settings.musicVol > 0; }

  // perceptual (squared) taper
  private masterFor(v: number): number { const c = clamp(v, 0, 1); return c * c; }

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
    if (this.desk) this.glide(this.desk.master.gain, this.masterFor(this.settings.volume), 0.1);
    this.persist();
  }
  setMusicVolume(v: number): void { this.settings.musicVol = clamp(v, 0, 1); this.applyBusGains(); this.persist(); }
  setSoundVolume(v: number): void { this.settings.soundVol = clamp(v, 0, 1); this.applyBusGains(); this.persist(); }
  setAmbienceVolume(v: number): void { this.settings.ambVol = clamp(v, 0, 1); this.applyBusGains(); this.persist(); }

  setMusic(on: boolean): void {
    this.settings.music = on;
    this.applyBusGains();
    if (!on) this.fadePiece(0.6);
    else if (this.ctx) this.nextPieceAt = this.ctx.currentTime + 1.5 + Math.random() * 2.5;
    this.persist();
  }

  setSound(on: boolean): void {
    this.settings.sound = on;
    this.applyBusGains();
    this.persist();
  }

  private applyBusGains(): void {
    const s = this.settings, d = this.desk;
    if (!d) return;
    const fx = s.sound ? s.soundVol : 0;
    this.glide(d.music.gain, s.music ? s.musicVol : 0, 0.5);
    for (const b of [d.sfx, d.mob, d.over]) this.glide(b.gain, fx, 0.08);
    this.glide(d.ui.gain, fx * UI_LEVEL, 0.08);
    this.glide(d.amb.gain, s.sound ? s.ambVol : 0, 0.4);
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
    if (ctx && this.unlocked && (ctx.state === 'running' || document.hidden)) return; // (out of sight it stays asleep)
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

  /** The tab went out of sight: fade, then stop the clock altogether (no CPU, no
   *  battery, and every beat still in its place on return); fade back in after. */
  private onHide = (): void => {
    const ctx = this.ctx, d = this.desk;
    if (!(ctx instanceof AudioContext) || !d) return;
    window.clearTimeout(this.sleepT);
    if (document.hidden) {
      this.glide(d.master.gain, 0, 0.6);
      this.sleepT = window.setTimeout(() => { if (document.hidden) void ctx.suspend().catch(() => { /* already closed */ }); }, 900);
    } else if (this.unlocked) {
      void ctx.resume().catch(() => { /* needs a tap */ });
      // (its clock stands still until it really runs, so the fade waits for that by itself)
      this.glide(d.master.gain, this.masterFor(this.settings.volume), 0.7);
    } else d.master.gain.value = this.masterFor(this.settings.volume);
  };

  /** Phones get shorter rooms, fewer voices and a smaller store of samples. */
  private phone(): boolean {
    if (typeof navigator === 'undefined' || typeof matchMedia !== 'function') return false;
    const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
    return matchMedia('(pointer: coarse)').matches || (mem !== undefined && mem <= 2);
  }

  /** Build the mixing graph on a context. Public so a test harness can render
   *  the engine into an OfflineAudioContext. */
  attachContext(ctx: BaseAudioContext, phone = this.phone()): boolean {
    try {
      this.ctx = ctx;
      const s = this.settings;
      const d = this.desk = new Desk(ctx, phone);
      d.master.gain.value = this.masterFor(s.volume);
      this.sfx = d.sfx;
      this.mob = d.mob;
      this.ui_ = d.ui;
      this.amb = d.amb;
      this.musicBus = d.music;
      this.lean = phone;
      d.sfx.gain.value = d.mob.gain.value = d.over.gain.value = s.sound ? s.soundVol : 0;
      d.ui.gain.value = (s.sound ? s.soundVol : 0) * UI_LEVEL;
      d.amb.gain.value = s.sound ? s.ambVol : 0;
      d.music.gain.value = s.music ? s.musicVol : 0;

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
        // real instruments: the first ones are fetched in the background once
        // the context exists (a user gesture made it), the rest when a piece asks
        window.setTimeout(() => { void this.loadSamples(FIRST); }, 150);
      }
      this.nextPieceAt = ctx.currentTime + (this.musicMode === 'menu' ? 0.8 : 6);
      return true;
    } catch {
      this.ctx = null;
      this.desk = null;
      return false;
    }
  }

  /** Bring in the recordings (public/audio): the bank itself, then the sets
   *  named. Resolves to the instruments that are sampled by then. */
  async loadSamples(only: readonly SampledInst[] = FIRST): Promise<string[]> {
    const ctx = this.ctx;
    if (!ctx) return [];
    this.samplesLoad ??= (async () => {
      try {
        const { SampleBank } = await import('./AudioSamples');
        this.samples = new SampleBank(ctx, 'audio/', { phone: this.lean }); // relative to the page, like the build's base './'
      } catch { /* offline / blocked: the synth voices carry on */ }
    })();
    await this.samplesLoad;
    await this.samples?.load(only);
    return [...(this.samples?.ready() ?? [])];
  }

  // ==========================================================================
  // the clock
  // ==========================================================================

  /** Title-screen music on/off. The game switches it off when a world starts. */
  setMenuMusic(on: boolean): void {
    if (!this.switchMenu(on)) return;
    if (on) this.silenceWorld();
    this.setPaused(false);
  }

  private setPaused(on: boolean): void {
    if (on === this.paused) return;
    this.paused = on;
    this.desk?.dim(on);
    if (on && this.desk?.winding === 'back') this.desk.wind('on');
  }

  /** Somebody here can turn time: keep what is heard from now on. */
  roll(): void { this.desk?.roll(); }
  /** Time runs back, stands, goes on: and the sound with it (Desk.wind). */
  wind(w: Wind, k?: number, clear?: number): boolean { return this.desk?.wind(w, k, clear) ?? false; }

  /** Scheduler heartbeat (timer-driven so the title screen has music too):
   *  instantiates notes just ahead of the audio clock and starts new pieces. */
  protected pump = (): void => {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    // no frame for a while with a world open: the game is paused
    this.setPaused(this.musicMode === 'game' && this.envAt > 0 && ctx.currentTime - this.envAt > 0.7);
    this.pumpMusic(ctx.currentTime, typeof document !== 'undefined' && document.hidden ? 2.5 : 0.9);
  };

  /** Voice / scheduler counters (for harnesses and debugging). */
  debugStats(): { live: Record<Pool, number>; peak: Record<Pool, number>; piece: string | null; rain: string; beds: Record<string, number>; threat: number; fading: number; space: string; rooms: number; scene: string; samples: Record<string, string> | null; sampledNotes: number; lostNotes: number; sampleVoices: number; sampleBytes: number; held: number } {
    const beds: Record<string, number> = {};
    for (const [k, b] of this.beds) { const n = k.replace('~', ''); beds[n] = Math.max(beds[n] ?? 0, +b.g.gain.value.toFixed(4)); } // (~ = the recorded one)
    const sc = this.scene;
    return {
      live: { ...this.live }, peak: { ...this.livePeak }, piece: this.piece?.name ?? null, rain: this.raining(),
      beds, threat: +this.threat.toFixed(2), fading: this.old.length, space: this.desk?.space ?? '', rooms: this.desk?.rooms ?? 0, scene: `${sc.ground}/${sc.place}/${sc.part}/${sc.sky}`,
      samples: this.samples?.status() ?? null, sampledNotes: this.samples?.played ?? 0, lostNotes: this.samples?.lost ?? 0,
      sampleVoices: this.samples && this.ctx ? this.samples.voices(this.ctx.currentTime) : 0, sampleBytes: this.samples?.bytes ?? 0, held: this.samples?.held ?? 0,
    };
  }
}

/** the interface bus skips the effects' glue, whose make-up gain would lift it more */
const UI_LEVEL = 1.2;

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
