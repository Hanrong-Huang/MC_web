// A place that brings its own sound (a rift) lodges with the engine: the world's
// music, weather and beds step back while it is in, and come back after it.
// What it plays with is the Kit: the engine's own buses, voices and recordings.

import type { LoopName, SampledInst } from '../AudioSamples';
import { Ambience } from './Ambience';
import type { Bed } from './Beds';
import type { Space, Wind } from './Desk';
import type { Inst, MNote } from './score';
import type { Ev, NzOpt, Pool, Synth, TnOpt, VoxOpt } from './Synth';

export interface Guest {
  /** tonic (MIDI) of its music, for effects that sing along */
  readonly key: number;
  /** instruments to keep in memory while it is in */
  readonly uses: Iterable<Inst>;
  /** Write music up to `now + ahead`. Goes on being called after it has left,
   *  until it answers false: nothing of it sounds any more. */
  pump(now: number, ahead: number, paused: boolean): boolean;
}

export interface Kit {
  readonly ctx: BaseAudioContext;
  /** a phone: fewer voices */
  readonly lean: boolean;
  readonly music: AudioNode;
  readonly sfx: AudioNode;
  readonly amb: AudioNode;
  /** heard even while time stands */
  readonly over: AudioNode;
  musicOn(): boolean;
  soundOn(): boolean;
  open(pool: Pool, vol: number, o?: { pan?: number; at?: number; to?: AudioNode; lp?: number }): Ev | null;
  seal(e: Ev | null): void;
  nz(e: Ev, o: NzOpt): void;
  tn(e: Ev, o: TnOpt): void;
  fm(e: Ev, o: Parameters<Synth['fm']>[1]): void;
  vox(e: Ev, o: VoxOpt): void;
  creak(e: Ev, at: number, dur: number, r0: number, r1: number, vol: number, body?: number): void;
  knock(e: Ev, at: number, f: number, vol: number, dur?: number): void;
  grains(count: number, sharp: number, skew?: number, floor?: number): Float32Array;
  /** round robin, never the same twice running */
  turn(key: string, n: number): number;
  gate(key: string, gap: number): boolean;
  /** a note of the score: its recording once that is here, else the synth voice */
  note(n: MNote, at: number, to: AudioNode): void;
  /** a drum or a piece of metal by file name (silent until loaded) */
  strike(file: string, set: SampledInst, at: number, vel: number, to: AudioNode, o?: { pan?: number; rate?: number; hold?: number; rel?: number; lp?: number; from?: number }): void;
  need(insts: Iterable<Inst>): void;
  /** a set of recordings that no score names; and whether one of them has come */
  fetch(set: SampledInst): void;
  has(file: string, set: SampledInst): boolean;
  /** stop whatever sounds into a node that is going away */
  free(to: AudioNode): void;
  forget(to: AudioNode): void;
  duck(depth: number, hold: number, release?: number): void;
  roll(): void;
  wind(w: Wind, k?: number, clear?: number): boolean;
  room(space: Space, secs?: number): void;
  bed(name: string, loop: LoopName | null, level: number, o: { pan?: number; lp?: number; tc?: number }, gain?: number, build?: (into: AudioNode, b: Bed) => void): void;
  bedStop(name: string, fade?: number): void;
  loopSrc(color: 'white' | 'pink' | 'brown', rate?: number): AudioBufferSourceNode;
  filt(type: BiquadFilterType, f: number, q?: number): BiquadFilterNode;
  /** now and then: beds and rooms that have fallen silent are let go */
  tidy(): void;
}

/** every recording there is; play() answers no for one that hasn't come */
const ANY = { has: () => true } as unknown as ReadonlySet<Inst>;

export abstract class Lodge extends Ambience {
  private kit_: Kit | null = null;

  /** Someone moves in, or (null) out again. */
  lodge(g: Guest | null, fade = 1.6): void {
    if (this.guest === g) return;
    if (this.guest) this.parting.push(this.guest);
    this.guest = g;
    this.stepAside(!!g, fade);
    if (g) this.silenceWorld();
  }

  /** The engine's instruments, for a guest (null before there is any sound). */
  kit(): Kit | null {
    const ctx = this.ctx, d = this.desk;
    if (!ctx || !d) return null;
    if (this.kit_?.ctx === ctx) return this.kit_;
    return this.kit_ = {
      ctx, lean: this.lean, music: d.music, sfx: d.sfx, amb: d.amb, over: d.over,
      musicOn: () => this.musicAllowed(),
      soundOn: () => this.settingsSound(),
      open: (p, v, o) => this.open(p, v, o),
      seal: (e) => this.seal(e),
      nz: (e, o) => this.nz(e, o),
      tn: (e, o) => { this.tn(e, o); },
      fm: (e, o) => this.fm(e, o),
      vox: (e, o) => this.vox(e, o),
      creak: (e, at, dur, r0, r1, vol, body) => this.creak(e, at, dur, r0, r1, vol, body),
      knock: (e, at, f, vol, dur) => this.knock(e, at, f, vol, dur),
      grains: (n, s, k, f) => this.grains(n, s, k, f),
      turn: (k, n) => this.turn(k, n),
      gate: (k, gap) => this.gate(k, gap),
      note: (n, at, to) => this.note(n, at, to, ANY),
      strike: (file, set, at, vel, to, o) => { this.samples?.hit(file, set, at, vel, to, o); },
      need: (i) => this.want(i),
      fetch: (set) => { void this.samples?.load([set]); },
      has: (file, set) => !!this.samples?.has(file, set),
      free: (to) => { this.release(to); this.samples?.drop(to); },
      forget: (to) => this.samples?.forget(to),
      duck: (depth, hold, rel) => this.duck(depth, hold, rel),
      room: (s, secs) => d.enter(s, secs),
      roll: () => d.roll(),
      wind: (w, v, c) => d.wind(w, v, c),
      bed: (name, loop, level, o, gain = 1, build) => {
        if (loop) this.recBed(name, loop, level, o, gain, build);
        else if (build) this.bedSet(name, level, o, build);
      },
      bedStop: (name, fade) => { this.bedStop(name, fade); this.bedStop(`${name}~`, fade); },
      loopSrc: (c, rate) => this.loopSrc((c === 'white' ? this.white : c === 'pink' ? this.pink : this.brown)!, rate),
      filt: (type, f, q) => this.filt(type, f, q),
      tidy: () => { this.reapBeds(ctx.currentTime); d.tidy(); },
    };
  }
}
