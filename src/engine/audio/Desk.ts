// The mixing desk: five buses, the rooms they sound in, and the way out.
//
//   effects ──┐
//   creatures ┴─► glue ──┬─► underwater filter ──┐
//   ambience ──► duck ───┘        ▲              ├─► volume ─► limiter ─► out
//   (each sends a little to) ─► place reverb     │
//   music ─► duck ─► gentler filter ─► + hall ───┤   (+ a tempo echo)
//   interface ───────────────────────────────────┘   (dry, and dry under water)
//
// Right before the volume stand three gates (world, ambience, music) and a tape
// (Tape.ts): time can run back or stand still, and what is heard with it.
//
// The place reverb is swapped for another when the player walks from a wood into
// a cave: the new room fades in while the old one rings out, so nothing jumps.
// Music keeps a hall of its own wherever it plays.

import { Tape } from './Tape';

/** What time does to the sound: runs back, goes on from there; stops, goes on with a rush. */
export type Wind = 'back' | 'on' | 'halt' | 'go';

/** Where the world's sounds are heard. */
export type Space = 'open' | 'woods' | 'room' | 'cave' | 'cavern' | 'deep' | 'nether' | 'street' | 'scroll' | 'tower' | 'carpet' | 'under' | 'glass';

interface Room {
  secs: number;        // how long it rings (-60 dB)
  dark: number;        // 0 bright .. 1 the highs die at once
  early: [number, number, number]; // first reflections: how many, from ms, to ms
  tail: number;        // the wash behind them, against the reflections
  slap?: number[];     // far walls: late echoes (ms)
  sfx: number; mob: number; amb: number; // how much of each bus goes in
}
// Outdoors is not dry: the ground and the nearest trees answer, faintly and dark.
const ROOMS: Record<Space, Room> = {
  open: { secs: 0.9, dark: 0.75, early: [5, 12, 80], tail: 0.35, slap: [210, 340], sfx: 0.07, mob: 0.2, amb: 0.1 },
  woods: { secs: 1.2, dark: 0.62, early: [14, 14, 120], tail: 0.6, sfx: 0.11, mob: 0.26, amb: 0.14 },
  room: { secs: 0.45, dark: 0.45, early: [9, 4, 32], tail: 0.6, sfx: 0.2, mob: 0.24, amb: 0.05 },
  cave: { secs: 1.5, dark: 0.45, early: [10, 9, 60], tail: 0.9, sfx: 0.24, mob: 0.32, amb: 0.2 },
  cavern: { secs: 3.4, dark: 0.55, early: [8, 30, 140], tail: 1, slap: [230, 390, 610], sfx: 0.3, mob: 0.4, amb: 0.28 },
  deep: { secs: 1.8, dark: 0.92, early: [4, 10, 50], tail: 1, sfx: 0.34, mob: 0.4, amb: 0.2 },
  street: { secs: 1.6, dark: 0.6, early: [10, 14, 95], tail: 0.6, slap: [190, 330, 480], sfx: 0.15, mob: 0.26, amb: 0.26 }, // houses on both sides and overhead
  scroll: { secs: 1, dark: 0.5, early: [6, 10, 70], tail: 0.35, slap: [270], sfx: 0.08, mob: 0.2, amb: 0.16 },          // a painted valley: paper near, hills far
  tower: { secs: 4.2, dark: 0.52, early: [9, 22, 150], tail: 1, slap: [190, 370, 560, 740], sfx: 0.28, mob: 0.36, amb: 0.34 }, // hollow, and very tall
  carpet: { secs: 0.5, dark: 0.85, early: [7, 6, 42], tail: 0.5, sfx: 0.13, mob: 0.2, amb: 0.08 },
  under: { secs: 2.3, dark: 0.78, early: [6, 28, 170], tail: 0.85, slap: [220, 410], sfx: 0.24, mob: 0.32, amb: 0.24 },      // the same room, to something the size of a bean
  glass: { secs: 2.8, dark: 0.25, early: [12, 12, 90], tail: 0.8, slap: [240, 430], sfx: 0.2, mob: 0.3, amb: 0.26 },
  nether: { secs: 2.6, dark: 0.7, early: [8, 20, 110], tail: 1, slap: [300, 520], sfx: 0.22, mob: 0.34, amb: 0.22 },
};

interface Slot { space: Space; into: GainNode; conv: ConvolverNode; out: GainNode; until: number }

const lerpTo = (p: AudioParam, v: number, t: number, secs: number): void => {
  p.cancelScheduledValues(t);
  p.setValueAtTime(p.value, t);
  p.linearRampToValueAtTime(v, t + secs);
};

export class Desk {
  /** set by the player's volume */
  readonly master: GainNode;
  readonly music: GainNode;
  readonly musicDuck: GainNode;
  readonly sfx: GainNode;
  readonly mob: GainNode;
  readonly amb: GainNode;
  readonly ui: GainNode;
  /** past the rooms, the gates and the tape: what is heard while time stands */
  readonly over: GainNode;
  private gates: Record<'world' | 'music' | 'amb', GainNode>;
  private tape: Tape | null = null;
  private wound: Wind | null = null;
  /** the tempo echo behind the music */
  readonly echo: DelayNode;
  private world: BiquadFilterNode;
  private musicOut: BiquadFilterNode;
  private ambDuck: GainNode;
  private pauseGain: GainNode;
  private sends: Record<'sfx' | 'mob' | 'amb', GainNode>;
  private roomIn: GainNode;
  private slots: Slot[] = [];
  private impulses = new Map<Space | 'hall', AudioBuffer>();
  private keep: AudioNode[] = []; // held so the graph isn't collected mid-session
  private ducked = { to: 1, until: -1 };
  private dims = 1;

  /** `phone`: shorter rooms, which is most of what a reverb costs. */
  constructor(private ctx: BaseAudioContext, private phone = false) {
    const gain = (v = 1): GainNode => { const g = ctx.createGain(); g.gain.value = v; return g; };
    const lowpass = (): BiquadFilterNode => { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 20000; f.Q.value = 0.7; return f; };
    this.master = gain();
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -5;
    limiter.knee.value = 3;
    limiter.ratio.value = 16;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.16;
    // (it needs a moment to take hold: the first instant of a great blow is rounded off after it, never cut)
    const top = ctx.createWaveShaper(), curve = new Float32Array(2049);
    for (let i = 0; i < 2049; i++) { const v = (i - 1024) / 1024, a = Math.abs(v); curve[i] = Math.sign(v) * (a < 0.7 ? a : 0.7 + 0.19 * Math.tanh((a - 0.7) / 0.19)); }
    top.curve = curve;
    this.master.connect(limiter).connect(top).connect(ctx.destination);
    this.pauseGain = gain();
    this.gates = { world: gain(), music: gain(), amb: gain() };
    this.pauseGain.connect(this.gates.world).connect(this.master);
    this.over = gain();
    this.over.connect(this.master);

    this.world = lowpass();
    this.world.connect(this.pauseGain);
    this.musicOut = lowpass();
    this.musicOut.connect(this.gates.music).connect(this.master);

    // effects and creatures share a gentle glue
    const glue = ctx.createDynamicsCompressor();
    glue.threshold.value = -18;
    glue.knee.value = 10;
    glue.ratio.value = 3;
    glue.attack.value = 0.003;
    glue.release.value = 0.12;
    glue.connect(this.world);
    this.sfx = gain();
    this.mob = gain();
    this.sfx.connect(glue);
    this.mob.connect(glue);
    this.amb = gain();
    this.ambDuck = gain();
    this.amb.connect(this.ambDuck).connect(this.gates.amb).connect(this.world);
    this.ui = gain();
    this.ui.connect(this.master);

    // the place
    this.roomIn = gain();
    this.sends = { sfx: gain(0), mob: gain(0), amb: gain(0) };
    this.sfx.connect(this.sends.sfx).connect(this.roomIn);
    this.mob.connect(this.sends.mob).connect(this.roomIn);
    this.gates.amb.connect(this.sends.amb).connect(this.roomIn);

    // music: bus → duck → a touch of polish → out, plus its hall and echo
    this.music = gain();
    this.musicDuck = gain();
    const low = ctx.createBiquadFilter();
    low.type = 'highpass';
    low.frequency.value = 32;
    const air = ctx.createBiquadFilter();
    air.type = 'highshelf';
    air.frequency.value = 3200;
    air.gain.value = 2.5;
    this.music.connect(this.musicDuck).connect(low).connect(air).connect(this.musicOut);
    const hall = ctx.createConvolver();
    hall.buffer = this.impulse('hall');
    const toHall = gain(0.5);
    const hallOut = gain(0.95);
    air.connect(toHall).connect(hall).connect(hallOut).connect(this.musicOut);
    // a soft feedback delay, darkened each repeat so echoes melt into the hall
    this.echo = ctx.createDelay(2.0);
    this.echo.delayTime.value = 0.6;
    const fb = gain(0.28);
    const fbLp = ctx.createBiquadFilter();
    fbLp.type = 'lowpass';
    fbLp.frequency.value = 2600;
    const wet = gain(0.13);
    air.connect(this.echo);
    this.echo.connect(fbLp).connect(fb).connect(this.echo);
    this.echo.connect(wet).connect(this.musicOut);
    wet.connect(toHall);
    this.keep = [limiter, glue, low, air, hall, toHall, hallOut, fb, fbLp, wet];
    this.enter('open', 0);
  }

  // ---- rooms -------------------------------------------------------------------

  get space(): Space { return this.slots[this.slots.length - 1]?.space ?? 'open'; }

  /** Move the world's sounds into another room, crossfading over `secs`. */
  enter(space: Space, secs = 1.4): void {
    const t = this.ctx.currentTime;
    const cur = this.slots[this.slots.length - 1];
    if (cur?.space === space) return;
    const r = ROOMS[space];
    const into = this.ctx.createGain(), out = this.ctx.createGain(), conv = this.ctx.createConvolver();
    conv.buffer = this.impulse(space);
    this.roomIn.connect(into).connect(conv).connect(out).connect(this.world);
    if (secs > 0) { into.gain.setValueAtTime(0, t); into.gain.linearRampToValueAtTime(1, t + secs); }
    if (cur) { lerpTo(cur.into.gain, 0, t, secs); cur.until = t + secs + ROOMS[cur.space].secs; }
    this.slots.push({ space, into, conv, out, until: Infinity });
    // three rooms at once is enough: the oldest is cut (it is nearly silent)
    if (this.slots.length > 3) this.close(this.slots.shift()!);
    for (const k of ['sfx', 'mob', 'amb'] as const) this.sends[k].gain.setTargetAtTime(r[k], t, Math.max(0.01, secs / 3));
  }

  private close(s: Slot): void {
    this.roomIn.disconnect(s.into);
    for (const n of [s.into, s.conv, s.out]) n.disconnect();
  }

  /** Release rooms that have finished ringing. Call now and then. */
  tidy(): void {
    const t = this.ctx.currentTime;
    for (let i = this.slots.length - 2; i >= 0; i--) if (t > this.slots[i].until) { this.close(this.slots[i]); this.slots.splice(i, 1); }
  }
  get rooms(): number { return this.slots.length; }

  /** A room's answer to a clap, painted once and kept: a pre-delay, a handful of
   *  first reflections, then a decorrelated wash whose highs die before its lows. */
  private impulse(k: Space | 'hall'): AudioBuffer {
    const have = this.impulses.get(k);
    if (have) return have;
    const r: Omit<Room, 'sfx' | 'mob' | 'amb'> = k === 'hall' ? { secs: 2.9, dark: 0.4, early: [9, 16, 95], tail: 1 } : ROOMS[k];
    const sr = this.ctx.sampleRate;
    const secs = r.secs * (this.phone ? 0.7 : 1);
    const slap = r.slap ?? [];
    const n = Math.floor(sr * Math.max(secs * 0.92, (slap[slap.length - 1] ?? 0) / 1000 + 0.12));
    const buf = this.ctx.createBuffer(2, n, sr);
    const first = Math.floor((sr * r.early[1]) / 1000);
    const fall = Math.pow(10, -3 / (sr * secs)); // per sample
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      // the wash: noise through a lowpass that closes as it dies away
      let lp = 0, env = r.tail * 0.32, c = 1 - r.dark * 0.45;
      const cEnd = Math.max(0.035, 0.32 * (1 - r.dark)), cStep = Math.pow(cEnd / c, 1 / n);
      const swell = Math.floor(sr * 0.03);
      for (let i = first; i < n; i++) {
        lp += (Math.random() * 2 - 1 - lp) * c;
        d[i] = lp * env * (i - first < swell ? (i - first) / swell : 1);
        env *= fall;
        c *= cStep;
      }
      const tap = (ms: number, a: number): void => {
        const at = Math.floor((sr * ms) / 1000);
        const w = 3 + Math.floor(r.dark * 14); // walls are rough: each reflection is a little smeared
        for (let i = 0; i < w && at + i < n; i++) d[at + i] += (a * Math.sin((Math.PI * (i + 0.5)) / w)) / Math.sqrt(w);
      };
      const [count, from, to] = r.early;
      for (let i = 0; i < count; i++) {
        const ms = from + (to - from) * Math.pow((i + Math.random() * 0.8) / count, 1.4);
        tap(ms, (Math.random() < 0.5 ? -1 : 1) * 1.5 * Math.pow(1 - (i / count) * 0.75, 1.2));
      }
      slap.forEach((ms, i) => { for (let j = 0; j < 3; j++) tap(ms * (1 + (Math.random() - 0.5) * 0.08), (Math.random() < 0.5 ? -1 : 1) * 0.55 * Math.pow(0.6, i)); });
      for (let i = Math.max(0, n - 400); i < n; i++) d[i] *= (n - i) / 400;
    }
    if (this.impulses.size > 5) for (const key of this.impulses.keys()) if (key !== 'hall' && !this.slots.some((s) => s.space === key)) { this.impulses.delete(key); break; }
    this.impulses.set(k, buf);
    return buf;
  }

  // ---- time ------------------------------------------------------------------------

  /** Have the tape run from now on (for a place, or a person, that can turn time). */
  roll(): void { this.tape ??= new Tape(this.ctx, [this.gates.world, this.gates.music], this.master, this.phone); }
  /** Is the sound wound back, or standing, just now? */
  get winding(): Wind | null { return this.wound; }

  /** `back`: what was heard runs backwards, at `k` times its speed, and only your own doings are heard with it;
   *  `on`: and from there on again. `halt`: all of it slows down within `k` seconds until nothing is left, and what
   *  sounds after that is dull (and hardly there at all for the first `clear_` seconds, when something has to be heard by itself); `go`: it rushes back. False if there is no tape for it (a halt works without). */
  wind(w: Wind, k = 1, clear_ = 0): boolean {
    const t = this.ctx.currentTime, g = this.gates, tape = this.tape?.ready ? this.tape : null;
    const ramp = (p: AudioParam, ...to: [number, number][]): void => { p.cancelScheduledValues(t); p.setValueAtTime(p.value, t); for (const [at, v] of to) p.linearRampToValueAtTime(v, t + at); };
    const clear = (hz: number, at: number, secs: number): void => { const f = this.world.frequency; f.cancelScheduledValues(t); f.setValueAtTime(f.value, t); f.setValueAtTime(f.value, t + at); f.exponentialRampToValueAtTime(hz, t + at + secs); };
    if (w === 'back') {
      if (!tape) return false;
      tape.back(k);
      ramp(g.world.gain, [0.03, 0], [0.22, 0], [0.45, 0.7]);
      for (const n of [g.music, g.amb]) ramp(n.gain, [0.03, 0]);
    } else if (w === 'halt') {
      tape?.halt(k);
      const q = clear_ > k;
      if (tape || q) { if (q) ramp(g.world.gain, [0.02, 0], [k, 0], [k + 0.02, 0.1], [clear_ - 0.04, 0.1], [clear_, 0.95]); else ramp(g.world.gain, [0.02, 0], [k * 0.94, 0], [k, 0.95]); for (const n of [g.music, g.amb]) ramp(n.gain, [0.02, 0]); } else for (const n of [g.music, g.amb]) ramp(n.gain, [k, 0]);
      clear(480, tape ? k * 0.9 : 0, tape ? 0.02 : k);
    } else {
      if (!this.wound) return false;
      const rush = this.wound === 'halt';
      if (rush) { tape?.go(); clear(20000, 0, 0.05); } else tape?.on();
      if (rush) { ramp(g.world.gain, [0.02, 1]); ramp(g.amb.gain, [0.25, 0.4], [0.9, 1]); ramp(g.music.gain, [0.35, 0.25], [1.3, 1]); } // (the music keeps out of the way of what broke)
      else for (const n of [g.world, g.music, g.amb]) ramp(n.gain, [0.16, 1]);
    }
    this.wound = w === 'back' || w === 'halt' ? w : null;
    return true;
  }

  // ---- filters and faders ----------------------------------------------------------

  /** Close the world's (and, less, the music's) highs while the head is under water. */
  submerge(on: boolean): void {
    const t = this.ctx.currentTime;
    for (const [f, hz, secs] of [[this.world, 700, 0.45], [this.musicOut, 2600, 0.8]] as [BiquadFilterNode, number, number][]) {
      f.frequency.cancelScheduledValues(t);
      f.frequency.setValueAtTime(f.frequency.value, t);
      f.frequency.exponentialRampToValueAtTime(on ? hz : 20000, t + secs);
    }
  }

  /** Lower the music (and, half as far, the ambience) under something loud. A
   *  shallower duck never lifts a deeper one that is still holding. */
  duck(depth: number, hold: number, release = 1.8): void {
    const t = this.ctx.currentTime, to = 1 - depth;
    if (t < this.ducked.until && to >= this.ducked.to) return;
    this.ducked = { to, until: t + 0.05 + hold };
    for (const [p, v] of [[this.musicDuck.gain, to], [this.ambDuck.gain, 1 - depth * 0.5]] as [AudioParam, number][]) {
      p.cancelScheduledValues(t);
      p.setValueAtTime(p.value, t);
      p.linearRampToValueAtTime(Math.min(p.value, v), t + 0.05);
      p.setValueAtTime(Math.min(p.value, v), t + 0.05 + hold);
      p.linearRampToValueAtTime(1, t + 0.05 + hold + release);
    }
  }

  /** Not a sound for so many seconds, music and all; then it all comes back slowly. */
  hush(secs: number): void {
    const t = this.ctx.currentTime;
    for (const g of [this.pauseGain.gain, this.musicDuck.gain]) {
      const v = g === this.pauseGain.gain ? this.dims : 1;
      g.cancelScheduledValues(t); g.setValueAtTime(g.value, t);
      g.linearRampToValueAtTime(0, t + 0.35); g.setValueAtTime(0, t + secs); g.linearRampToValueAtTime(v, t + secs + (g === this.pauseGain.gain ? 0.4 : 6));
    }
    this.ducked = { to: 0, until: t + secs + 6 };
  }

  /** The world steps back while the game is paused. */
  dim(on: boolean): void {
    const v = on ? 0.32 : 1;
    if (v === this.dims) return;
    this.dims = v;
    lerpTo(this.pauseGain.gain, v, this.ctx.currentTime, on ? 0.5 : 0.25);
  }
}
