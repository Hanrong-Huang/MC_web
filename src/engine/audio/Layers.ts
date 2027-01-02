// Music in layers, for when something is after you: every layer plays bar by bar
// on one shared grid and is faded in or out by how hot the moment is, so the
// score can grow, thin out, change gear or stop dead without ever losing its
// place. The chases in the game run on it (chase.ts); so will boss fights.
//
// Writing a score: a LayeredScore is a tempo and a list of layers. A layer says
// from which heat (0..1) it plays and, if it matters, in which phases; its play()
// writes the notes of one bar. Cues are short figures thrown in at will.
//
// Playing it (all of it safe to call at any moment, on or off the beat):
//   start(score, {tonic})   begins on a downbeat a moment from now
//   heat(v)                 the music follows from the next bar, its loudness at once
//   phase(n)                a new phase, on the next bar line (a bar already written is
//                           written again; 'phrase' = the next 4-bar line,
//                           'now' = cut: whatever sounds stops and n starts on a new downbeat)
//   cue(name, when)         a stinger 'now', on the next 'beat' or 'bar'; the layers make room
//   hush(secs)              instant silence; the score comes back in on a downbeat
//   fade(id, v)             one layer's own fader, moved at once: which of two voices leads
//   duck(depth, hold)       step back for a moment (a roar, a line of text)
//   go(1 | 0 | -1)          time itself: forwards, standing still (only layers marked
//                           `still` go on), or backwards through the same bars, from the
//                           very place it is at, within half a beat
//   pulse(bpm)              a heartbeat under everything, on through a hush; 0 stops it
//   end('won' | 'lost' | 'calm')  the score's own ending, then silence
//   stop(fade)              just fade
// A boss: start() at the door with heat 0.2, pulse(60), phase(1) and cue('strike')
// when it wakes, heat() from its health and distance, hush(1.5) before a big
// attack, end('won') as it falls. `needs` lists the instruments to load ahead.

import type { Inst, MNote } from './score';
import { rng } from './theory';
import type { Rng } from './theory';

/** What a layer sees while it writes a bar. */
export interface Bar {
  n: number;          // bars since the phase began (less than 0 is possible, going backwards)
  /** 1 forwards, -1 this bar is being read from its end (put() turns it round), 0 standing still */
  dir: number;
  phase: number;
  heat: number;
  tonic: number;      // MIDI, octave 3
  meter: number;
  /** a beat, in seconds */
  sec: number;
  r: Rng;
  /** beat in the bar, instrument, pitch, loudness, length in beats, pan, slide (semitones it comes from) */
  put(beat: number, i: Inst, m: number, v: number, d: number, p?: number, s?: number): void;
}
export interface Layer {
  id: string;
  /** heat at which it enters, and at which it is at full level (default: the same) */
  from: number;
  full?: number;
  /** heat above which it leaves again */
  until?: number;
  phases?: readonly number[];
  level?: number;
  /** where its own fader starts, if it has one (see fade()) */
  fader?: number;
  /** keeps to the clock on the wall: never turned round, and goes on while time stands still */
  still?: boolean;
  play(b: Bar): void;
}
export type Ending = 'won' | 'lost' | 'calm';
export interface LayeredScore {
  id: string;
  /** beats a minute, per phase if it is a list (the last one goes on) */
  bpm: number | readonly number[];
  meter: number;
  /** bars in a phrase: what phase(n, 'phrase') waits for (default 4) */
  phrase?: number;
  layers: readonly Layer[];
  cues?: Record<string, (b: Bar) => void>;
  ends?: Partial<Record<Ending, { bars: number; play(b: Bar): void }>>;
  needs: readonly Inst[];
}

/** What the player borrows from the engine. */
export interface LayerHost {
  ctx: BaseAudioContext;
  bus: AudioNode;
  note(n: MNote, at: number, to: AudioNode): void;
  /** stop whatever still sounds into a node that is going away */
  free(to: AudioNode): void;
  /** what sounds into it is fading to nothing: it may stop counting as voices */
  leave(to: AudioNode): void;
}

/** a bar on the page: when, which one, how long, which way */
interface Written { at: number; n: number; len: number; dir: number }
interface Take { out: GainNode; layers: GainNode[]; faders: (GainNode | null)[]; cue: GainNode; end: number }

export class LayerPlayer {
  private score: LayeredScore | null = null;
  private take: Take | null = null;       // the nodes playing now; a cut starts a fresh set
  private gone: Take[] = [];
  private beatNode: GainNode | null = null;
  private on_: boolean[] = [];
  private level: number[] = [];
  private faders: number[] = [];
  private nextBar = 0;
  private barAt = 0;                      // when the newest written bar starts, and its beat
  private beatSec = 0.5;
  private bars = 0;
  private page: Written[] = [];           // the bar sounding and those written after it
  private dir = 1;
  private held = { n: 0, f: 0 };          // where time stopped: bar, and how far into it
  private skip = 0;                       // nothing is written before this (a bar joined halfway)
  private grid = 0;                       // the first downbeat of all
  private hot = 0;
  private ph = 0;
  private wantPhase: { n: number; when: 'bar' | 'phrase' } | null = null;
  private tonic = 50;
  private pulseAt = 0;
  private pulseSec = 0;
  private pulseV = 0.6;
  private endAt = 0;                      // everything is over by then (0 = still playing)
  private r: Rng = rng(1);

  constructor(private host: LayerHost) {}

  get playing(): boolean { return !!this.score && !this.endAt; }
  /** still sounding, endings included */
  get busy(): boolean { return !!this.score; }
  /** nothing of it is left on the desk */
  get idle(): boolean { return !this.score && !this.gone.length; }
  get id(): string { return this.score?.id ?? ''; }
  get currentPhase(): number { return this.ph; }
  get direction(): number { return this.dir; }
  /** the length of a beat now, and the next beat after `t` (as long as something plays) */
  get beat(): number { return this.beatSec; }
  beatAfter(t: number): number { const b = this.beatSec, a = this.barAt || this.nextBar; return a + Math.ceil((t - a) / b - 1e-6) * b; }

  private newTake(): Take {
    const { ctx, bus } = this.host;
    const out = ctx.createGain();
    out.gain.value = this.swell();
    out.connect(bus);
    const cue = ctx.createGain();
    cue.connect(bus);
    const faders = this.score!.layers.map((l, i) => { if (l.fader === undefined) return null; const g = ctx.createGain(); g.gain.value = this.faders[i]; g.connect(out); return g; });
    const layers = this.score!.layers.map((_l, i) => { const g = ctx.createGain(); g.gain.value = 0; g.connect(faders[i] ?? out); return g; });
    return { out, layers, faders, cue, end: Infinity };
  }
  /** the whole score leans in a little as it heats up */
  private swell(): number { return 0.72 + 0.28 * this.hot; }

  start(score: LayeredScore, o: { tonic?: number; heat?: number; phase?: number; seed?: number; in?: number } = {}): void {
    this.retire(0.3);
    this.finish();
    this.score = score;
    this.hot = o.heat ?? 0.3;
    this.ph = o.phase ?? 0;
    this.tonic = o.tonic ?? 50;
    this.r = rng(o.seed ?? (Math.random() * 2 ** 31) | 0);
    this.wantPhase = null;
    this.endAt = 0;
    this.bars = 0;
    this.page = [];
    this.dir = 1;
    this.skip = 0;
    this.on_ = score.layers.map(() => false);
    this.level = score.layers.map(() => 0);
    this.faders = score.layers.map((l) => l.fader ?? 1);
    this.take = this.newTake();
    this.barAt = 0;
    this.beatSec = this.tempo();
    this.nextBar = this.grid = this.host.ctx.currentTime + (o.in ?? 0.12);
  }

  private tempo(): number {
    const bpm = this.score!.bpm;
    return 60 / (typeof bpm === 'number' ? bpm : bpm[Math.min(this.ph, bpm.length - 1)]);
  }

  heat(v: number): void {
    const h = Math.max(0, Math.min(1, v));
    if (Math.abs(h - this.hot) < 0.01) return;
    this.hot = h;
    if (this.playing) this.take!.out.gain.setTargetAtTime(this.swell(), this.host.ctx.currentTime, 0.25);
  }

  phase(n: number, when: 'now' | 'bar' | 'phrase' = 'bar'): void {
    if (!this.playing) return;
    if (when !== 'now') {
      this.wantPhase = { n, when };
      if (when === 'phrase') return;
      // is the next bar on the page already? then that one is written afresh
      const t = this.host.ctx.currentTime + 0.12, w = this.page.find((x) => x.at > t);
      if (w) { this.tear(w.at, 0.12); this.nextBar = w.at; }
      return;
    }
    this.wantPhase = null;
    this.ph = n;
    this.bars = 0;
    this.cut(0.05, 0.09);
  }

  /** Time turns round, stops or goes on. */
  go(dir: 1 | 0 | -1): void {
    if (dir === this.dir || !this.playing) return;
    if (!this.barAt) { this.dir = dir; return; }
    const now = this.host.ctx.currentTime, half = this.beatSec / 2, len = this.beatSec * this.score!.meter;
    const at = this.barAt + Math.ceil((now + 0.03 - this.barAt) / half - 1e-6) * half;
    if (this.dir) {
      let w = this.page[0];
      for (const x of this.page) if (x.at <= at + 1e-4) w = x;
      const f = Math.min(1, Math.max(0, (at - w.at) / w.len));
      this.held = { n: w.n, f: w.dir > 0 ? f : 1 - f };
    }
    this.tear(at, dir ? 0.05 : 0.3);
    this.dir = dir;
    this.skip = at - 0.004;
    if (!dir) { this.nextBar = at; return; }
    const gone = dir > 0 ? this.held.f : 1 - this.held.f;
    this.bars = this.held.n;
    if (gone > 1 - 1e-3) { this.bars += dir; this.nextBar = at; } else this.nextBar = at - gone * len;
  }

  /** Tear the page at `at`: what is written from there on is gone, and what
   *  sounds falls away in `fade`. New notes go on a new page. */
  private tear(at: number, fade: number): void {
    this.retire(fade, at);
    this.take = this.newTake();
    this.on_.fill(false);
    this.level.fill(0);
    this.page = this.page.filter((w) => w.at < at - 1e-4);
    if (this.page.length) this.barAt = this.page[this.page.length - 1].at;
  }

  /** Drop everything that sounds or is written, and begin again `gap` seconds on. */
  private cut(fade: number, gap: number): void {
    const t = this.host.ctx.currentTime;
    this.retire(fade);
    this.take = this.newTake();
    this.on_.fill(false);
    this.level.fill(0);
    this.nextBar = t + gap;
    this.skip = 0;
    this.page = [];
  }

  private retire(fade: number, from = 0): void {
    const k = this.take;
    if (!k) return;
    const now = this.host.ctx.currentTime, t = Math.max(now, from - 0.01);
    // (a torn page may still have its last bar to play)
    for (const o of this.gone) if (o.end > t + fade + 0.05) { this.sink(o, now, t, fade); o.end = t + fade + 0.05; }
    this.sink(k, now, t, fade);
    k.end = t + fade + 0.05;
    if (fade < 0.5) for (const g of k.layers) this.host.leave(g);
    this.gone.push(k);
    this.take = null;
  }

  private sink(k: Take, now: number, t: number, fade: number): void {
    for (const g of [k.out, k.cue]) {
      g.gain.cancelScheduledValues(now);
      g.gain.setValueAtTime(g.gain.value, now);
      if (t > now) g.gain.setValueAtTime(g.gain.value, t);
      g.gain.linearRampToValueAtTime(0, t + fade);
    }
  }

  hush(secs: number): void { if (this.playing) this.cut(0.04, Math.max(0.1, secs)); }

  fade(id: string, v: number, secs = 0.4): void {
    const i = this.score?.layers.findIndex((l) => l.id === id) ?? -1;
    if (i < 0 || this.faders[i] === v) return;
    this.faders[i] = v;
    const g = this.take?.faders[i]?.gain, t = this.host.ctx.currentTime;
    if (!g || this.endAt) return;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(v, t + secs);
  }

  duck(depth: number, hold: number, release = 0.8): void {
    if (!this.playing) return;
    const g = this.take!.out.gain, t = this.host.ctx.currentTime, v = this.swell();
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(v * (1 - depth), t + 0.05);
    g.setValueAtTime(v * (1 - depth), t + 0.05 + hold);
    g.linearRampToValueAtTime(v, t + 0.05 + hold + release);
  }

  cue(name: string, when: 'now' | 'beat' | 'bar' = 'beat'): boolean {
    const c = this.score?.cues?.[name];
    if (!c || !this.playing) return false;
    const now = this.host.ctx.currentTime;
    let at = now + 0.02;
    if (when !== 'now' && this.barAt) {
      const step = when === 'beat' ? this.beatSec : this.beatSec * this.score!.meter;
      at = this.barAt + Math.ceil((now + 0.03 - this.barAt) / step) * step;
      if (at > this.nextBar) at = this.nextBar;
    }
    c(this.bar(at, this.take!.cue));
    // the layers make room for it
    const g = this.take!.out.gain, v = this.swell();
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.setTargetAtTime(v * 0.55, at - 0.02, 0.03);
    g.setTargetAtTime(v, at + 0.9, 0.5);
    return true;
  }

  pulse(bpm: number, v = 0.6): void {
    this.pulseV = v;
    const sec = bpm > 0 ? 60 / bpm : 0;
    if (sec && !this.pulseSec) this.pulseAt = this.host.ctx.currentTime + 0.05;
    this.pulseSec = sec;
    if (sec && !this.beatNode) { this.beatNode = this.host.ctx.createGain(); this.beatNode.connect(this.host.bus); }
  }

  end(how: Ending = 'calm'): void {
    if (!this.playing) return;
    const e = this.score!.ends?.[how];
    const now = this.host.ctx.currentTime;
    // it lands on the next beat; what was playing falls away under it
    const at = this.barAt ? Math.min(this.nextBar, this.barAt + Math.ceil((now + 0.06 - this.barAt) / this.beatSec) * this.beatSec) : now + 0.05;
    this.pulseSec = 0;
    this.retire(how === 'calm' ? 2.6 : Math.max(0.12, at - now + 0.12));
    this.take = this.newTake();
    this.take.out.gain.value = 1;
    if (e) e.play(this.bar(Math.max(at, now + 0.02), this.take.cue));
    this.endAt = at + (e ? e.bars * this.score!.meter * this.beatSec + 4 : 0.2);
  }

  stop(fade = 1.5): void {
    if (!this.score) return;
    const t = this.host.ctx.currentTime;
    this.pulseSec = 0;
    this.retire(fade);
    this.endAt = t + fade + 0.1;
  }

  private bar(at: number, to: AudioNode, still = false): Bar {
    const beat = this.beatSec, r = this.r, meter = this.score!.meter, skip = this.skip, back = this.dir < 0 && !still;
    // (a bar joined between two beats: the wall clock keeps its own beat)
    const off = still && Math.round((at - this.grid) / (beat / 2)) & 1 ? 0.5 : 0;
    return {
      n: this.bars, dir: this.dir, phase: this.ph, heat: this.hot, tonic: this.tonic, meter, sec: beat, r,
      put: (b, i, m, v, d, p, s) => {
        let t = at + (back ? Math.max(0, meter - b - d) : b + off) * beat, len = d * beat;
        if (t < skip) { // joined halfway: only what is long enough to be worth joining
          if (t + len < skip + beat * 0.75) return;
          len -= skip - t;
          t = skip;
        }
        this.host.note({ t: 0, i, m, v: v * (0.93 + r() * 0.13), d: len, p, s }, t + r() * 0.007, to);
      },
    };
  }

  /** Write the bars up to `now + ahead`. */
  pump(now: number, ahead: number): void {
    if (this.gone.length) this.gone = this.gone.filter((k) => { if (now < k.end) return true; this.dispose(k); return false; });
    const s = this.score;
    if (!s) return;
    if (this.pulseSec && this.beatNode) {
      if (this.pulseAt < now - 1) this.pulseAt = now + 0.02;
      while (this.pulseAt < now + ahead) {
        // two soft blows, the second one behind
        this.host.note({ t: 0, i: 'bdrum', m: 36, v: 0.55 * this.pulseV, d: 1 }, this.pulseAt, this.beatNode);
        this.host.note({ t: 0, i: 'bdrum', m: 36, v: 0.34 * this.pulseV, d: 1 }, this.pulseAt + Math.min(0.26, this.pulseSec * 0.28), this.beatNode);
        this.pulseAt += this.pulseSec;
      }
    }
    if (this.endAt) { if (now > this.endAt) this.finish(); return; }
    // (a sleeping tab: don't write the bars it slept through)
    if (this.nextBar < now - 1 - this.beatSec * s.meter) this.nextBar = now + 0.05;
    while (this.nextBar < now + ahead) this.write();
  }

  private write(): void {
    const s = this.score!, k = this.take!, at = this.nextBar;
    const w = this.wantPhase;
    if (w && (w.when === 'bar' || this.bars % (s.phrase ?? 4) === 0)) { this.ph = w.n; this.bars = 0; this.held = { n: 0, f: 0 }; this.wantPhase = null; }
    this.beatSec = this.tempo();
    s.layers.forEach((l, i) => {
      // a layer that is in leaves only once the heat is clearly below its door
      const here = (!l.phases || l.phases.includes(this.ph)) && (this.dir !== 0 || !!l.still);
      const on = here && this.hot >= l.from - (this.on_[i] ? 0.07 : 0) && (l.until === undefined || this.hot <= l.until + (this.on_[i] ? 0.05 : 0));
      const full = l.full ?? l.from;
      const lv = on ? (l.level ?? 1) * (full > l.from ? 0.45 + 0.55 * Math.max(0, Math.min(1, (this.hot - l.from) / (full - l.from))) : 1) : 0;
      if (Math.abs(lv - this.level[i]) > 0.01) {
        const p = k.layers[i].gain;
        if (on && !this.on_[i]) p.setValueAtTime(lv, Math.max(at - 0.01, this.skip - 0.01, this.host.ctx.currentTime)); // new notes speak from the downbeat
        else p.setTargetAtTime(lv, Math.max(at, this.host.ctx.currentTime), on ? this.beatSec : this.beatSec * 0.5);
        this.level[i] = lv;
      }
      this.on_[i] = on;
      if (on) l.play(this.bar(at, k.layers[i], l.still));
    });
    const len = this.beatSec * s.meter;
    if (this.page.length > 2) this.page.shift();
    this.page.push({ at, n: this.bars, len, dir: this.dir });
    this.barAt = at;
    if (this.dir) this.bars += this.dir;
    this.nextBar = at + len;
  }

  private dispose(k: Take): void {
    for (const g of [...k.layers, k.cue]) { this.host.free(g); g.disconnect(); }
    for (const g of k.faders) g?.disconnect();
    k.out.disconnect();
  }

  private finish(): void {
    if (this.take) { this.dispose(this.take); this.take = null; }
    const b = this.beatNode;
    if (b) {
      const t = this.host.ctx.currentTime;
      b.gain.setValueAtTime(1, t);
      b.gain.linearRampToValueAtTime(0, t + 0.3);
      this.gone.push({ out: b, layers: [], faders: [], cue: b, end: t + 0.35 });
      this.beatNode = null;
    }
    this.score = null;
    this.endAt = 0;
    this.pulseSec = 0;
  }
}
