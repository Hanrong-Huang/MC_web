// Recorded sound: the music's acoustic instruments, a few drums and metals, and
// the long ambience loops. Real recordings and pre-painted textures live in
// public/audio/ (sources + licenses in CREDITS.md) and are played with plain
// Web Audio nodes. This module is imported lazily once the audio context runs,
// so it never touches startup.
//
// Nothing is fetched until something needs it: a piece names its instruments,
// a place its loops. Whatever isn't there yet (still loading, offline, 404) is
// played by the synth voice in Instruments.ts / the noise beds instead, decided
// per piece, so a piece never changes timbre halfway through.
//
// Memory: files are decoded at a lower rate than the speakers run at (they hold
// nothing above it), and the sets that have been silent longest are let go when
// the total passes a limit (tighter on phones).
//
// Routing: one voice group (lowpass → panner) per (instrument, destination,
// pan bucket); each note is a buffer source + an envelope gain feeding it, so a
// piece's own output gains (crossfades, layers) and per-note panning apply.

import type { Inst } from './AudioMusic';

/** A folder of notes under public/audio. */
export type SampledInst = 'piano' | 'harp' | 'cello' | 'strings' | 'flute' | 'pad' | 'choir' | 'horn' | 'basses' | 'celli' | 'spic' | 'trem'
  | 'clarinet' | 'oboe' | 'ocarina' | 'glass' | 'bell' | 'celesta' | 'kalimba' | 'zither' | 'zheng' | 'dongxiao' | 'qudi' | 'erhu' | 'gongs' | 'dragon' | 'lone' | 'bows' | 'pluck' | 'wine' | 'organ' | 'city' | 'brass' | 'chimes' | 'drums' | 'metal' | 'clock' | 'rift' | 'time';
/** An ambience loop or one-shot (public/audio/amb). */
export type LoopName = 'rain' | 'roof' | 'surf' | 'fire' | 'wind' | 'canopy' | 'stream' | 'cave' | 'deep' | 'embers' | 'citywind' | 'wave1' | 'wave2' | 'wave3';
type State = 'idle' | 'loading' | 'ready' | 'failed';

interface Spec {
  notes: number[];   // MIDI pitches that have a <Note>.mp3
  cents?: number[];  // how far each recording is out of tune (measured), corrected on playback
  takes?: number[];  // pitches with a second take (<Note>_b.mp3), used in turn
  hits?: string[];   // unpitched files instead, by name
}

const SPECS: Record<SampledInst, Spec> = {
  piano: { notes: [24, 30, 36, 39, 42, 45, 48, 51, 54, 57, 60, 63, 66, 69, 72, 75, 78, 81, 84, 90, 96] },
  harp: { notes: [38, 45, 52, 55, 59, 62, 65, 69, 72, 76, 79, 83, 86], cents: [-11, -7, -6, -8, -14, -14, -1, -13, -11, -8, -5, -9, -8] },
  flute: { notes: [60, 64, 69, 72, 76, 81, 84, 88] },
  cello: { notes: [36, 40, 43, 47, 50, 53, 57, 60, 64] },
  strings: { notes: [43, 47, 50, 52, 55, 59, 62, 65, 69, 72, 76, 79] },
  pad: { notes: [41, 48, 55, 62, 69] },
  choir: { notes: [48, 55, 60, 67, 72] },
  horn: { notes: [43, 48, 53, 57, 60, 74] },
  basses: { notes: [30, 34, 36, 44, 49] },
  celli: { notes: [36, 43, 50, 57, 64] },
  spic: { notes: [36, 43, 50, 57, 64], takes: [43, 50, 57] },
  trem: { notes: [47, 53, 59, 65, 72, 79] },
  clarinet: { notes: [50, 58, 65, 70, 77] },
  oboe: { notes: [58, 65, 70, 77, 82] },
  ocarina: { notes: [69, 75, 81, 84] },
  glass: { notes: [64, 74, 81] },
  bell: { notes: [60, 68, 76, 84, 92] },
  celesta: { notes: [84, 91, 96] },
  kalimba: { notes: [66, 71, 75, 78] },
  zither: { notes: [47, 54, 61, 68, 73, 78, 83] },
  zheng: { notes: [38, 45, 50, 55, 57, 60, 62, 67, 72, 74, 79, 86], cents: [-6, 9, 11, 8, 8, 16, -4, 20, 2, 9, 10, 27] },
  dongxiao: { notes: [60, 62, 67, 69, 71, 72, 74, 81], cents: [20, 4, 4, 17, -10, 45, 31, -39] },
  qudi: { notes: [69, 71, 73, 74, 76, 78, 79], cents: [-5, -11, -20, -6, 2, -16, 32] },
  erhu: { notes: [62, 67, 69, 72, 74, 76, 79, 81], cents: [-10, 6, 10, 16, 22, 1, 4, 25] },
  gongs: { notes: [], hits: ['bangu1', 'bangu2', 'bangu3', 'bangu4', 'bangu5', 'daluo1', 'daluo2', 'daluo3', 'daluo4', 'daluo5', 'xiaoluo3', 'xiaoluo4', 'xiaoluo5', 'naobo3', 'naobo4'] },
  lone: { notes: [36, 39, 42, 45, 48, 51, 54, 57, 60, 63, 66] },
  bows: { notes: [36, 39, 42, 45, 48, 51, 54, 57, 60, 63, 66], takes: [36, 39, 42, 45, 48, 51, 54, 57, 60, 63, 66] },
  pluck: { notes: [36, 39, 42, 45, 48] },
  wine: { notes: [63, 66, 70, 74] },
  organ: { notes: [24, 30, 36, 42, 48, 54, 60, 66, 72, 78, 84] },
  city: { notes: [], hits: ['knock1', 'knock2', 'knock3', 'knock4', 'knock5', 'knock6', 'iron1', 'iron2', 'iron3', 'wind-up', 'wind-down'] },
  // (not notes: the ink dragon's entrance, src/rifts/audio/entrance.ts)
  dragon: { notes: [], hits: ['rise', 'two'] },
  brass: { notes: [41, 46, 53, 58, 65] },
  chimes: { notes: [62, 74] },
  clock: { notes: [], hits: ['wood1', 'wood2', 'anvil'] },
  drums: { notes: [], hits: ['timp1', 'timp2', 'timp3', 'timps', 'roll', 'taiko1', 'taiko2', 'taiko3', 'bd1', 'bd2', 'frame1', 'frame2', 'frame3'] },
  metal: { notes: [], hits: ['gong', 'swell', 'bow1', 'bow2'] },
  // (not the score's: what happens in a rift, src/rifts/audio/clips.ts)
  rift: { notes: [], hits: ['roar', 'fall', 'chain1', 'chain2', 'chain3', 'drip1', 'drip2',
    'hit-wood-1', 'hit-wood-2', 'hit-tile-1', 'hit-tile-2', 'hit-metal-1', 'hit-metal-2', 'hit-charged', 'hit-counter', 'boss-blow-1', 'boss-blow-2', 'boss-blow-3', 'boss-gate',
    'courtyard-turn', 'clock-hand', 'clock-rewind', 'ink-brush', 'ink-splash', 'giant-spring', 'giant-block'] },
  // (only where time can be stopped)
  time: { notes: [], hits: ['stop', 'hit', 'break'] },
};
/** loop length in seconds: each file repeats its own beginning at its end, folded back here */
const LOOPS: Partial<Record<LoopName, number>> = { rain: 11.4, roof: 7.6, surf: 11.4, fire: 12.9, wind: 12, canopy: 12, stream: 12, cave: 14, deep: 12, embers: 12, citywind: 29.9 };

/** How an instrument of the score is played from the recordings. Some are
 *  relatives made from another's files: a sample recorded higher and slowed
 *  down sounds bigger and darker, one sped up smaller and brighter, and the
 *  envelope and tone filter do the rest. */
interface Voicing {
  from: SampledInst;
  gain: number;            // velocity → level, matched by offline renders
  lp: number;              // voice-group lowpass (Hz): a warmer top end
  peak?: [number, number, number]; // resonance: Hz, Q, dB
  shift?: number;          // choose the recording this many semitones away
  bowed?: boolean;         // sustained: swell in / out, re-bowed past the sample's length
  slow?: boolean;          // an ensemble: attack and release follow the note's length
  wide?: boolean;          // two desks, left and right, from neighbouring recordings
  atk?: number;            // fixed attack (s)
  rel?: number;            // fixed release (s)
  ring?: number;           // plucked: seconds it rings past the written length (negative = damped)
  vib?: number;            // cents of late vibrato (a finger on the string)
  bright?: number;         // how far soft notes close the lowpass (0..1)
}
const VOICES: Partial<Record<Inst, Voicing>> = {
  piano: { from: 'piano', gain: 0.62, lp: 8000, bright: 0.45 },
  felt: { from: 'piano', gain: 0.6, lp: 2300, atk: 0.006 },                                   // a cloth between hammer and string
  harp: { from: 'harp', gain: 0.37, lp: 9000 },
  guzheng: { from: 'zither', gain: 0.38, lp: 8500, vib: 14, ring: 0.7 },                        // a Vietnamese dan tranh, its close cousin
  pizz: { from: 'harp', gain: 0.5, lp: 2000, peak: [240, 1, 3], shift: 5, ring: -9, rel: 0.16 },    // damped at once
  flute: { from: 'flute', gain: 0.8, lp: 6500, bowed: true },
  xiao: { from: 'flute', gain: 0.78, lp: 2800, shift: 7, bowed: true, atk: 0.13, rel: 0.32 },     // end-blown bamboo: dark and breathy
  dizi: { from: 'flute', gain: 0.52, lp: 7000, peak: [2600, 1.2, 3], shift: -5, bowed: true, atk: 0.035, rel: 0.14 },
  // the ink landscape's own: a real guzheng, xiao, qudi and erhu, as they were recorded
  zheng: { from: 'zheng', gain: 0.38, lp: 9000, vib: 14, ring: 1.1 },
  dongxiao: { from: 'dongxiao', gain: 0.44, lp: 6500, bowed: true, atk: 0.1, rel: 0.34 },
  qudi: { from: 'qudi', gain: 0.34, lp: 8000, bowed: true, atk: 0.03, rel: 0.16 },
  erhu: { from: 'erhu', gain: 0.3, lp: 5200, bowed: true, atk: 0.09, rel: 0.26 },
  // the Inverted City's own: one cello below, glass and a pipe organ above
  lone: { from: 'lone', gain: 0.62, lp: 4800, bowed: true, atk: 0.06, rel: 0.24 },
  bows: { from: 'bows', gain: 0.58, lp: 5600, ring: 0.05, rel: 0.16 },
  pluck: { from: 'pluck', gain: 0.5, lp: 2600, ring: 0.9 },
  wine: { from: 'wine', gain: 0.56, lp: 7500, bowed: true, atk: 0.1, rel: 0.9 },
  organ: { from: 'organ', gain: 0.42, lp: 6500, bowed: true, atk: 0.015, rel: 0.26 },
  clarinet: { from: 'clarinet', gain: 0.5, lp: 5200, bowed: true, atk: 0.07, rel: 0.22 },
  oboe: { from: 'oboe', gain: 0.42, lp: 6000, bowed: true, atk: 0.05, rel: 0.2 },
  ocarina: { from: 'ocarina', gain: 0.92, lp: 5000, bowed: true, atk: 0.05, rel: 0.18 },
  horn: { from: 'horn', gain: 0.84, lp: 3600, bowed: true, atk: 0.09, rel: 0.4 },
  cello: { from: 'cello', gain: 0.55, lp: 4200, bowed: true },
  celli: { from: 'celli', gain: 0.6, lp: 5200, bowed: true, atk: 0.05, rel: 0.3 },              // the whole section, leaning in
  basses: { from: 'basses', gain: 0.62, lp: 1600, bowed: true, atk: 0.12, rel: 0.5 },
  bass: { from: 'basses', gain: 0.8, lp: 620, bowed: true, atk: 0.28, rel: 0.9 },               // the same, a long way back
  spic: { from: 'spic', gain: 0.62, lp: 5200, ring: 0.05, rel: 0.2 },
  trem: { from: 'trem', gain: 0.42, lp: 5200, bowed: true, slow: true, wide: true },
  strings: { from: 'strings', gain: 0.15, lp: 5000, bowed: true, slow: true, wide: true },
  fiddle: { from: 'strings', gain: 0.44, lp: 5600, shift: -2, bowed: true, atk: 0.05, rel: 0.16 },
  pad: { from: 'pad', gain: 0.24, lp: 3600, bowed: true, atk: 1.6, rel: 2.4 },
  air: { from: 'pad', gain: 0.27, lp: 1100, shift: 9, bowed: true, atk: 2.4, rel: 2.8 },          // slowed down: grain and distance
  choir: { from: 'choir', gain: 0.3, lp: 4200, bowed: true, atk: 1.2, rel: 1.8 },
  glass: { from: 'glass', gain: 0.31, lp: 6000, bowed: true, atk: 1.1, rel: 2.4 },
  bell: { from: 'bell', gain: 0.85, lp: 7000, ring: 2.5 },
  celesta: { from: 'celesta', gain: 0.62, lp: 7500, ring: 1.2 },
  kalimba: { from: 'kalimba', gain: 0.66, lp: 6000, ring: 0.8 },
  brass: { from: 'brass', gain: 0.62, lp: 4200, ring: 0.08, rel: 0.2 },                         // trombones, short
  chime: { from: 'chimes', gain: 0.6, lp: 5200, ring: 3 },
};

/** Drums and metal: which file for how hard a blow, its level, and the pitch
 *  (MIDI) it speaks at, if it follows the written note. */
interface Hit { file: string; gain: number; at?: number }
const HITS: Partial<Record<Inst, { from: SampledInst; pick: (v: number, m: number) => Hit; rel?: number }>> = {
  tom: { from: 'drums', pick: (v) => (v < 0.4 ? { file: 'taiko1', gain: 1.1, at: 37 } : v < 0.78 ? { file: 'taiko2', gain: 0.92, at: 37 } : { file: 'taiko3', gain: 0.86, at: 37 }) },
  bdrum: { from: 'drums', pick: (v) => (v < 0.6 ? { file: 'bd1', gain: 0.66 } : { file: 'bd2', gain: 0.6 }) },
  frame: { from: 'drums', pick: (v) => (v < 0.24 ? { file: 'frame3', gain: 0.75 } : v < 0.45 ? { file: 'frame1', gain: 0.52 } : { file: 'frame2', gain: 0.42 }) },
  timp: { from: 'drums', rel: 0.5, pick: (v, m) => {
    const hard = m < 48.2 ? { file: 'timp1', at: 46.84 } : m < 51 ? { file: 'timp2', at: 49.56 } : { file: 'timp3', at: 52.49 };
    return v < 0.34 ? { file: 'timps', gain: 1.1, at: 49.49 } : { ...hard, gain: 0.8 };
  } },
  tick: { from: 'clock', pick: (_v, m) => (m < 84 ? { file: 'wood2', gain: 0.5, at: 88 } : { file: 'wood1', gain: 0.5, at: 88 }) },
  anvil: { from: 'clock', pick: () => ({ file: 'anvil', gain: 0.42 }) },
  roll: { from: 'drums', rel: 0.4, pick: () => ({ file: 'roll', gain: 0.6 }) },
  // the Beijing opera's clapper drum, two gongs and small cymbals: the written note is the stroke (36 + which), its length the hand laid on it
  bangu: { from: 'gongs', pick: (_v, m) => ({ file: `bangu${m - 36}`, gain: 0.5 }) },
  daluo: { from: 'gongs', rel: 0.12, pick: (_v, m) => ({ file: `daluo${m - 36}`, gain: 0.5 }) },
  xiaoluo: { from: 'gongs', rel: 0.1, pick: (_v, m) => ({ file: `xiaoluo${m - 36}`, gain: 0.5 }) },
  naobo: { from: 'gongs', rel: 0.1, pick: (_v, m) => ({ file: `naobo${m - 36}`, gain: 0.5 }) },
  // a hand on the cello's body (36, 37 low, from 38 up the knuckles), iron, chains and wind chimes (36 they rise, 37 they fall)
  knock: { from: 'city', pick: (v, m) => ({ file: m < 38 ? `knock${v < 0.6 ? 1 : 2}` : `knock${3 + (m % 4)}`, gain: m < 38 ? 0.62 : 0.42 }) },
  iron: { from: 'city', pick: (v) => ({ file: `iron${v < 0.45 ? 1 : v < 0.75 ? 2 : 3}`, gain: 0.26 }) },
  chain: { from: 'rift', pick: (_v, m) => ({ file: `chain${1 + (m % 3)}`, gain: 0.7 }) },
  windbell: { from: 'city', pick: (_v, m) => ({ file: m < 37 ? 'wind-up' : 'wind-down', gain: 0.22 }) },
  gong: { from: 'metal', pick: () => ({ file: 'gong', gain: 0.7 }) },
  swell: { from: 'metal', pick: () => ({ file: 'swell', gain: 0.6 }) },
  bowed: { from: 'metal', pick: (_v, m) => (m < 71 ? { file: 'bow1', gain: 0.7, at: 64.9 } : { file: 'bow2', gain: 0.5, at: 77.94 }) },
};

const NAMES = ['C', 'Cs', 'D', 'Ds', 'E', 'F', 'Fs', 'G', 'Gs', 'A', 'As', 'B'];
const noteName = (m: number): string => NAMES[m % 12] + (Math.floor(m / 12) - 1);
const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));

interface Group { input: AudioNode; nodes: AudioNode[] }
interface Cut { buf: AudioBuffer; from: number } // where the sound starts, past the codec's padding
/** loaded samples of one instrument, sorted by pitch */
interface Bank { midi: number[]; cut: Cut[]; second: (Cut | undefined)[]; hits: Map<string, Cut>; bytes: number; used: number }

export interface BankOptions { phone?: boolean }

export class SampleBank {
  private state = new Map<SampledInst, State>();
  private loading = new Map<SampledInst, Promise<void>>();
  private banks = new Map<SampledInst, Bank>();
  private loops = new Map<LoopName, { state: State; buf?: AudioBuffer; bytes: number; used: number }>();
  private groups = new Map<AudioNode, Map<string, Group>>();
  private ends: { s: number; t: number; to: AudioNode }[] = []; // the voices in flight: when each starts and ends, where it plays (polyphony cap)
  private decoder: BaseAudioContext;
  private maxVoices: number;
  private limit: number;         // decoded bytes to keep
  private wide: boolean;
  private flip = 0;
  private mono: boolean;
  bytes = 0;
  played = 0;                    // sampled notes triggered, and lost to the cap (harness stats)
  lost = 0;

  constructor(private ctx: BaseAudioContext, private base: string, o: BankOptions = {}) {
    const phone = !!o.phone;
    this.maxVoices = phone ? 34 : 72;
    this.limit = (phone ? 48 : 112) * 1024 * 1024;
    this.wide = !phone;
    this.mono = phone;
    // decoding resamples to the rate of the context that asks
    this.decoder = ctx;
    const rate = Math.min(ctx.sampleRate, phone ? 24000 : 32000);
    try { if (rate < ctx.sampleRate) this.decoder = new OfflineAudioContext(1, 1, rate); } catch { /* this browser only decodes at its own rate */ }
  }

  // ---- loading ---------------------------------------------------------------

  /** The folders behind some instruments of the score. */
  private sets(insts: Iterable<Inst>): Set<SampledInst> {
    const out = new Set<SampledInst>();
    for (const i of insts) { const f = VOICES[i]?.from ?? HITS[i]?.from; if (f) out.add(f); }
    return out;
  }

  /** Fetch + decode whatever these instruments need. Resolves when all have
   *  settled; failures leave an instrument on its synth voice (and are tried
   *  again the next time somebody asks). */
  async need(insts: Iterable<Inst>): Promise<void> {
    await this.load([...this.sets(insts)]);
  }

  /** Is this one recording here? */
  has(file: string, set: SampledInst): boolean { return !!this.banks.get(set)?.hits.has(file); }

  /** Is everything these instruments need here (or known to be missing)? */
  settled(insts: Iterable<Inst>): boolean {
    for (const k of this.sets(insts)) if (this.pending(k)) return false;
    return true;
  }

  async load(only: readonly SampledInst[]): Promise<void> {
    const now = this.ctx.currentTime;
    await Promise.all(only.map((k) => {
      const have = this.banks.get(k);
      if (have) { have.used = Math.max(have.used, now); return undefined; }
      let p = this.loading.get(k);
      if (!p) {
        this.state.set(k, 'loading');
        p = this.loadInst(k).finally(() => this.loading.delete(k));
        this.loading.set(k, p);
      }
      return p;
    }));
  }

  private async fetchCut(path: string): Promise<Cut> {
    const r = await fetch(`${this.base}${path}.mp3`);
    if (!r.ok) throw new Error(`${r.status}`);
    const buf = await this.decoder.decodeAudioData(await r.arrayBuffer());
    return { buf, from: this.onset(buf) };
  }

  private async loadInst(k: SampledInst): Promise<void> {
    const sp = SPECS[k];
    const bank: Bank = { midi: [], cut: [], second: [], hits: new Map(), bytes: 0, used: this.ctx.currentTime };
    const got: [number, Cut][] = [];
    const seconds = new Map<number, Cut>();
    const take = async (path: string, keep: (c: Cut) => void): Promise<void> => {
      let c = await this.fetchCut(path);
      if (this.mono && (k === 'piano' || k === 'rift' || k === 'dragon' || k === 'time')) c = this.fold(c);
      bank.bytes += c.buf.length * c.buf.numberOfChannels * 4;
      keep(c);
    };
    const jobs = sp.hits ? sp.hits.map((h) => take(`${k}/${h}`, (c) => bank.hits.set(h, c)))
      : [...sp.notes.map((m) => take(`${k}/${noteName(m)}`, (c) => got.push([m, c]))),
        ...(sp.takes ?? []).map((m) => take(`${k}/${noteName(m)}_b`, (c) => seconds.set(m, c)))];
    const main = sp.hits ? jobs.length : sp.notes.length;
    const res = await Promise.allSettled(jobs);
    const ok = res.slice(0, main).filter((x) => x.status === 'fulfilled').length;
    // a few missing files just widen the repitch; most missing → synth fallback
    if (ok < Math.ceil(main * 0.75)) { this.state.set(k, 'failed'); return; }
    got.sort((a, b) => a[0] - b[0]);
    bank.midi = got.map((g) => g[0]);
    bank.cut = got.map((g) => g[1]);
    bank.second = bank.midi.map((m) => seconds.get(m));
    bank.used = this.ctx.currentTime;
    this.banks.set(k, bank);
    this.bytes += bank.bytes;
    this.state.set(k, 'ready');
    this.trim();
  }

  /** Now and then: keep what the playing piece uses, let the rest go if there is too much. */
  tidy(using: Iterable<Inst>): void {
    if (this.bytes <= this.limit) return;
    const now = this.ctx.currentTime;
    for (const k of this.sets(using)) { const b = this.banks.get(k); if (b) b.used = Math.max(b.used, now); }
    this.trim();
  }

  /** Let go of whatever has been silent longest while over the limit. */
  private trim(): void {
    const now = this.ctx.currentTime;
    while (this.bytes > this.limit) {
      let old: SampledInst | null = null, loop: LoopName | null = null, t = now - 25; // (a piece starting soon may be counting on newer ones)
      for (const [k, b] of this.banks) if (b.used < t) { t = b.used; old = k; }
      for (const [k, l] of this.loops) if (l.buf && l.used < t) { t = l.used; loop = k; old = null; }
      if (loop) { this.bytes -= this.loops.get(loop)!.bytes; this.loops.delete(loop); }
      else if (old) { this.bytes -= this.banks.get(old)!.bytes; this.banks.delete(old); this.state.set(old, 'idle'); }
      else return;
    }
  }

  /** Where the sound begins: past decoder padding and leading silence. */
  private onset(ab: AudioBuffer): number {
    const d = ab.getChannelData(0);
    const scan = Math.min(d.length, Math.floor(ab.sampleRate * 0.5));
    let peak = 0;
    for (let i = 0; i < scan; i++) { const v = Math.abs(d[i]); if (v > peak) peak = v; }
    let on = 0;
    while (on < scan && Math.abs(d[on]) < peak * 0.02) on++;
    return Math.max(0, on / ab.sampleRate - 0.002);
  }

  private fold(c: Cut): Cut {
    if (c.buf.numberOfChannels < 2) return c;
    const out = this.ctx.createBuffer(1, c.buf.length, c.buf.sampleRate);
    const d = out.getChannelData(0), a = c.buf.getChannelData(0), b = c.buf.getChannelData(1);
    for (let i = 0; i < d.length; i++) d[i] = (a[i] + b[i]) * 0.5;
    return { buf: out, from: c.from };
  }

  /** A seamless ambience loop (or a single wave), or null while it isn't here.
   *  Asking starts the download. */
  loop(name: LoopName): AudioBuffer | null {
    const have = this.loops.get(name);
    if (have) { have.used = this.ctx.currentTime; return have.buf ?? null; }
    const slot: { state: State; buf?: AudioBuffer; bytes: number; used: number } = { state: 'loading', bytes: 0, used: this.ctx.currentTime };
    this.loops.set(name, slot);
    void this.fetchCut(`amb/${name}`).then(({ buf }) => {
      const secs = LOOPS[name];
      let out = buf;
      if (secs && buf.duration > secs + 0.2) {
        // fold the repeated beginning back over the start: the seam disappears
        const n = Math.floor(secs * buf.sampleRate), xf = Math.floor(0.25 * buf.sampleRate), skip = Math.floor(0.12 * buf.sampleRate);
        out = this.ctx.createBuffer(buf.numberOfChannels, n, buf.sampleRate);
        for (let c = 0; c < buf.numberOfChannels; c++) {
          const s = buf.getChannelData(c), d = out.getChannelData(c);
          d.set(s.subarray(skip, skip + n));
          for (let i = 0; i < xf && skip + n + i < s.length; i++) { const x = i / xf; d[i] = s[skip + i] * x + s[skip + n + i] * (1 - x); }
        }
      }
      slot.buf = out;
      slot.state = 'ready';
      slot.bytes = out.length * out.numberOfChannels * 4;
      this.bytes += slot.bytes;
      this.trim();
    }).catch(() => { slot.state = 'failed'; setTimeout(() => { if (this.loops.get(name) === slot) this.loops.delete(name); }, 30000); }); // offline: ask again later
    return null;
  }

  status(): Record<string, State> { return Object.fromEntries(this.state); }
  /** still worth waiting for */
  pending(k: SampledInst): boolean { return this.state.get(k) === 'loading'; }
  /** the instruments that play sampled right now (snapshotted per piece) */
  ready(): Set<Inst> {
    const s = new Set<Inst>();
    for (const [i, v] of Object.entries(VOICES) as [Inst, Voicing][]) if (this.state.get(v.from) === 'ready') s.add(i);
    for (const [i, h] of Object.entries(HITS) as [Inst, { from: SampledInst }][]) if (this.state.get(h.from) === 'ready') s.add(i);
    return s;
  }
  voices(now: number): number {
    // drop finished voices in place (no new array per call)
    let n = 0;
    for (let i = 0; i < this.ends.length; i++) if (this.ends[i].t > now) this.ends[n++] = this.ends[i];
    this.ends.length = n;
    return n;
  }
  /** Would one more at `at` be too many? (Notes are written a bar ahead: only
   *  the ones sounding at that moment count.) */
  private full(at: number): boolean {
    if (this.voices(this.ctx.currentTime) < this.maxVoices) return false;
    let n = 0;
    for (const e of this.ends) if (e.s <= at && e.t > at) n++;
    return n >= this.maxVoices;
  }

  // ---- playing -----------------------------------------------------------------

  private group(k: Inst, lpHz: number, peak: Voicing['peak'], dest: AudioNode, pan: number): Group {
    let byDest = this.groups.get(dest);
    if (!byDest) { byDest = new Map(); this.groups.set(dest, byDest); }
    const key = `${k}:${pan}:${lpHz}`;
    let g = byDest.get(key);
    if (g) return g;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = lpHz;
    lp.Q.value = 0.5;
    const pn = this.ctx.createStereoPanner();
    pn.pan.value = pan;
    g = { input: lp, nodes: [lp, pn] };
    if (peak) {
      const pk = this.ctx.createBiquadFilter();
      pk.type = 'peaking';
      [pk.frequency.value, pk.Q.value, pk.gain.value] = peak;
      lp.connect(pk).connect(pn).connect(dest);
      g.nodes.push(pk);
    } else lp.connect(pn).connect(dest);
    byDest.set(key, g);
    return g;
  }

  /** The loaded sample nearest a pitch (ties go up) and its playback rate;
   *  `skip` = the second nearest instead. */
  private pick(k: SampledInst, midi: number, shift = 0, skip = false): { cut: Cut; rate: number } {
    const b = this.banks.get(k)!;
    const want = midi + shift;
    let best = 0;
    for (let i = 1; i < b.midi.length; i++) if (Math.abs(b.midi[i] - want) <= Math.abs(b.midi[best] - want)) best = i;
    if (skip) {
      const lo = best - 1, hi = best + 1;
      if (hi < b.midi.length && (lo < 0 || b.midi[hi] - want < want - b.midi[lo])) best = hi; else if (lo >= 0) best = lo;
    }
    const sp = SPECS[k];
    const off = sp.cents ? sp.cents[sp.notes.indexOf(b.midi[best])] / 100 : 0;
    const second = b.second[best];
    return { cut: second && (this.flip ^= 1) ? second : b.cut[best], rate: Math.pow(2, (midi - b.midi[best] - off) / 12) };
  }

  /** One voice: the sample from `at`, rising to `vel` over `atk` (0 =
   *  struck), held for `dur`, then an exponential release. Returns its end. */
  private voice(c: Cut, rate: number, input: AudioNode, at: number, vel: number, atk: number, dur: number, rel: number, bend = 0, vib = 0): number {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = c.buf;
    const r = src.playbackRate;
    r.value = rate;
    if (bend) {
      r.setValueAtTime(rate * Math.pow(2, bend / 12), at);
      r.setValueAtTime(rate * Math.pow(2, bend / 12), at + 0.07);
      r.linearRampToValueAtTime(rate, at + 0.2);
    }
    if (vib && dur > 0.9) {
      // the left hand rocks the string once the note has settled
      let t = at + 0.38;
      r.setValueAtTime(rate, t);
      for (let i = 0; i < 8 && t < at + dur; i++) {
        t += 0.095;
        r.linearRampToValueAtTime(rate * Math.pow(2, ((i % 2 ? -0.6 : 1) * vib * Math.min(1, (i + 1) / 3) * (1 - i / 11)) / 1200), t);
      }
      r.linearRampToValueAtTime(rate, t + 0.1);
    }
    const g = ctx.createGain();
    const p = g.gain;
    const a = Math.max(atk, 0.0015); // (never a hard edge)
    p.setValueAtTime(0, at);
    p.linearRampToValueAtTime(vel, at + a);
    const off = at + Math.max(dur, a);
    p.setValueAtTime(vel, off);
    p.setTargetAtTime(0, off, Math.max(0.01, rel / 3)); // ~exponential decay, -60 dB by ~2 rel
    const end = Math.min(off + rel * 2.5, at + (c.buf.duration - c.from) / rate);
    src.connect(g).connect(input);
    src.start(at, c.from);
    src.stop(end + 0.02);
    src.onended = () => { src.disconnect(); g.disconnect(); };
    return end;
  }

  /** A drum or a piece of metal, struck. `rate` tunes it freely. */
  hit(file: string, set: SampledInst, at: number, vel: number, dest: AudioNode, o: { pan?: number; rate?: number; hold?: number; rel?: number; lp?: number; /** begin this far into it (s) */ from?: number } = {}): boolean {
    const b = this.banks.get(set);
    const c = b?.hits.get(file);
    if (!b || !c) return false;
    if (this.full(at)) { this.lost++; return true; }
    b.used = Math.max(b.used, at);
    const g = this.group('tom', o.lp ?? 9000, undefined, dest, Math.round(clamp(o.pan ?? 0, -0.8, 0.8) * 5) / 5);
    this.ends.push({ s: at, t: this.voice(o.from === undefined ? c : { buf: c.buf, from: o.from }, o.rate ?? 1, g.input, at, vel, 0, o.hold ?? 20, o.rel ?? 0.4), to: dest });
    return true;
  }

  /** Play one scored note. Returns false when the caller should use its synth
   *  voice instead; true when handled (or dropped at the polyphony cap). */
  play(k: Inst, at: number, midi: number, v: number, hold: number, pan: number, dest: AudioNode, slide = 0): boolean {
    const h = HITS[k];
    if (h) {
      const x = h.pick(v, midi);
      const ok = this.hit(x.file, h.from, at, x.gain * v * (0.94 + Math.random() * 0.12), dest, {
        pan, rate: (x.at === undefined ? 1 : Math.pow(2, clamp(midi - x.at, -7, 7) / 12)) * (0.992 + Math.random() * 0.016), hold: h.rel ? Math.max(hold, 0.25) : undefined, rel: h.rel,
      });
      if (ok) this.played++;
      return ok;
    }
    const vc = VOICES[k];
    const bank = vc && this.banks.get(vc.from);
    if (!vc || !bank) return false;
    if (this.full(at)) { this.lost++; return true; }
    bank.used = Math.max(bank.used, at + hold);
    // softly struck strings are darker too, in three steps
    const lp = vc.bright ? vc.lp * (1 - vc.bright * (v < 0.3 ? 1 : v < 0.45 ? 0.5 : 0)) : vc.lp;
    const wide = !!vc.wide && this.wide;
    const vel = vc.gain * v * (0.96 + Math.random() * 0.08) * (wide ? 0.74 : 1); // a touch of human unevenness
    for (let side = 0; side < (wide ? 2 : 1); side++) {
      const g = this.group(k, lp, vc.peak, dest, Math.round(clamp(wide ? pan * 0.5 + (side ? 0.55 : -0.55) : pan, -0.8, 0.8) * 5) / 5);
      const { cut, rate } = this.pick(vc.from, midi, vc.shift, side === 1);
      const t0 = at + (side ? 0.013 : 0);
      if (!vc.bowed) {
        // struck/plucked: ring for the hold like a pedalled note, then damp smoothly
        const harp = vc.from === 'harp';
        const ring = vc.ring !== undefined && vc.ring < 0 ? Math.min(hold, 0.12) : hold + (vc.ring ?? (harp ? 0.9 : 0.25));
        const rel = vc.rel ?? (harp ? 0.7 : clamp(0.25 + hold * 0.06, 0.3, 0.8));
        this.ends.push({ s: t0, t: this.voice(cut, rate, g.input, t0, vel, vc.atk ?? 0, ring, rel, slide, vc.vib), to: dest });
        continue;
      }
      // bowed / blown: swell in, hold, fade — re-bow if longer than the sample
      const short = hold < 0.5;
      const atk = Math.min(hold * 0.6, vc.atk ?? (vc.slow ? clamp(hold * 0.3, 0.12, 1.1) : k === 'flute' ? 0.05 : short ? 0.02 : 0.1));
      const rel = vc.rel ?? (vc.slow ? clamp(hold * 0.3, 0.15, 1.2) : k === 'flute' ? 0.2 : short ? 0.12 : 0.35);
      const usable = Math.max(1.5, (cut.buf.duration - cut.from - 1.6) / rate);
      const xf = Math.min(1.4, usable * 0.4);
      let t = t0;
      let left = Math.max(0.12, hold);
      let first = true;
      while (left > 0) {
        const seg = left + rel <= usable ? left : Math.min(left, usable - xf);
        // the next bow swells in while this one fades out
        this.ends.push({ s: t, t: this.voice(cut, rate, g.input, t, vel, first ? atk : xf, seg, left <= seg ? rel : xf, first ? slide : 0), to: dest });
        first = false;
        t += seg;
        left -= seg;
        if (t - t0 > 60) break;
      }
    }
    this.played++;
    return true;
  }

  /** What plays into a node has been faded out: it no longer counts as a voice. */
  forget(dest: AudioNode): void { for (const e of this.ends) if (e.to === dest) e.t = 0; }

  /** A destination (a finished piece's output) is going away: free its voices. */
  drop(dest: AudioNode): void {
    this.forget(dest);
    const byDest = this.groups.get(dest);
    if (!byDest) return;
    for (const g of byDest.values()) for (const n of g.nodes) n.disconnect();
    this.groups.delete(dest);
  }
  /** how many destinations still hold voice groups (harness stat) */
  get held(): number { return this.groups.size; }
}
