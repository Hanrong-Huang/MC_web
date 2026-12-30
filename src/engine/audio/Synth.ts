// The bottom layer of the audio engine: the shared noise and wave tables, the
// "event" plumbing every one-shot goes through, and the synthesis primitives
// (noise, tones, FM, formant voices, creaks) all sounds are built from.
//
// Every sound is a short-lived "event": one gain node plus its sources and
// filters. The chain disconnects itself when its last source ends, and each
// bus has a voice cap so a TNT chain or a mob crowd can't swamp the CPU.

export type Pool = 'sfx' | 'amb' | 'music';
/** One live sound: an output gain, its helper nodes, and a count of running sources. */
export interface Ev { t: number; out: GainNode; nodes: AudioNode[]; live: number; pool: Pool; srcs: AudioScheduledSourceNode[]; to: AudioNode; until: number; done?: boolean }


const CAP: Record<Pool, number> = { sfx: 36, amb: 20, music: 80 };

export const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));
export const rand = (a: number, b: number): number => a + Math.random() * (b - a);
export const chance = (p: number): boolean => Math.random() < p;
export const pick = <T>(a: T[]): T => a[(Math.random() * a.length) | 0];


// ------------------------------------------------------------------------------
// primitive option bags
// ------------------------------------------------------------------------------
export interface NzOpt {
  at?: number; dur: number; vol: number;
  color?: 'white' | 'pink' | 'brown';
  type?: BiquadFilterType; f?: number; f1?: number; q?: number;
  type2?: BiquadFilterType; f2?: number; q2?: number;
  attack?: number; curve?: Float32Array; rate?: number; to?: AudioNode;
}
export interface TnOpt {
  at?: number; dur: number; f: number; f1?: number; vol: number;
  type?: OscillatorType; wave?: PeriodicWave; attack?: number; detune?: number;
  glide?: number; to?: AudioNode; lp?: number;
}
export interface VoxOpt {
  at?: number; dur: number; vol: number;
  pitch: number[];                    // f0 contour, points spread evenly over dur
  formants: [number[], number, number][]; // [freq contour, Q, gain]
  type?: OscillatorType; attack?: number; release?: number;
  vib?: [number, number];             // [rate Hz, depth cents]
  rough?: [number, number];           // fast pitch jitter: [rate Hz, depth cents]
  breath?: number; direct?: number; to?: AudioNode;
}


export abstract class Synth {
  protected ctx: BaseAudioContext | null = null;
  protected sfx: GainNode | null = null;
  protected amb: GainNode | null = null;
  protected musicBus: GainNode | null = null;
  protected musicDuck: GainNode | null = null;
  protected white: AudioBuffer | null = null;
  protected pink: AudioBuffer | null = null;
  protected brown: AudioBuffer | null = null;
  protected live: Record<Pool, number> = { sfx: 0, amb: 0, music: 0 };
  protected livePeak: Record<Pool, number> = { sfx: 0, amb: 0, music: 0 };
  protected lastAt = new Map<string, number>();
  protected level = 1;           // loudness of the effect being built (scales ducking)

  /** Unlock / resume the context (safe to call from any gesture). */
  abstract ensure(): void;

  protected makeNoise(color: 'white' | 'pink' | 'brown'): AudioBuffer {
    const ctx = this.ctx!;
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      if (color === 'white') d[i] = w;
      else if (color === 'pink') {
        // Paul Kellet's economy pink filter
        b0 = 0.99765 * b0 + w * 0.099;
        b1 = 0.963 * b1 + w * 0.2965;
        b2 = 0.57 * b2 + w * 1.0527;
        d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.2;
      } else {
        last = (last + 0.02 * w) / 1.02;
        d[i] = last * 3.5;
      }
    }
    return buf;
  }

  protected makeWave(harm: number[]): PeriodicWave {
    const ctx = this.ctx!;
    const real = new Float32Array(harm.length + 1);
    const imag = new Float32Array(harm.length + 1);
    harm.forEach((a, i) => { imag[i + 1] = a; });
    return ctx.createPeriodicWave(real, imag);
  }

  /** Procedural reverb impulse: pre-delay, a few early reflections, then a
   *  decorrelated stereo tail whose highs die away faster than its lows. */
  protected makeImpulse(dur: number, decay: number): AudioBuffer {
    const ctx = this.ctx!;
    const sr = ctx.sampleRate;
    const len = Math.floor(sr * dur);
    const buf = ctx.createBuffer(2, len, sr);
    const pre = Math.floor(sr * 0.018);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let lp = 0;
      for (let i = pre; i < len; i++) {
        const x = i / len;
        const k = 0.75 - 0.68 * x; // lowpass coefficient: bright start, dark tail
        lp += (Math.random() * 2 - 1 - lp) * k;
        d[i] = lp * Math.pow(1 - x, decay);
      }
      for (let r = 0; r < 7; r++) {
        const at = pre + Math.floor(sr * (0.006 + Math.random() * 0.07));
        if (at < len) d[at] += (Math.random() < 0.5 ? -1 : 1) * (0.7 - r * 0.07);
      }
    }
    return buf;
  }


  // ==========================================================================
  // event plumbing
  // ==========================================================================

  /** Open a one-shot event on a pool's bus. Returns null when the pool is full —
   *  the extra sound is simply skipped. `at` is an absolute context time. */
  protected open(pool: Pool, vol: number, o: { pan?: number; at?: number; to?: AudioNode; lp?: number } = {}): Ev | null {
    const ctx = this.ctx;
    const bus = o.to ?? (pool === 'sfx' ? this.sfx : pool === 'amb' ? this.amb : this.musicBus);
    if (!ctx || !bus || vol <= 0.0003) return null;
    if (this.live[pool] >= CAP[pool]) { this.sweep(ctx.currentTime); if (this.live[pool] >= CAP[pool]) return null; }
    const out = ctx.createGain();
    out.gain.value = vol;
    const e: Ev = { t: o.at ?? ctx.currentTime + 0.005, out, nodes: [], live: 0, pool, srcs: [], to: bus, until: 0 };
    this.sounding.add(e);
    let tail: AudioNode = out;
    if (o.lp) {
      // distance: air and leaves eat the highs
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = o.lp;
      f.Q.value = 0.5;
      tail = tail.connect(f);
      e.nodes.push(f);
    }
    if (o.pan) {
      const p = ctx.createStereoPanner();
      p.pan.value = clamp(o.pan, -1, 1);
      tail = tail.connect(p);
      e.nodes.push(p);
    }
    tail.connect(bus);
    if (++this.live[pool] > this.livePeak[pool]) this.livePeak[pool] = this.live[pool];
    return e;
  }

  /** Start a source inside an event; the event tears itself down after the last one ends. */
  protected run(e: Ev, src: AudioScheduledSourceNode, start: number, stop: number, offset?: number): void {
    e.live++;
    e.srcs.push(src);
    e.until = Math.max(e.until, stop);
    src.onended = () => {
      src.disconnect();
      if (--e.live <= 0) this.close(e);
    };
    if (offset !== undefined && src instanceof AudioBufferSourceNode) src.start(start, offset);
    else src.start(start);
    src.stop(stop);
  }

  protected close(e: Ev): void {
    if (e.done) return;
    e.done = true;
    this.sounding.delete(e);
    for (const n of e.nodes) n.disconnect();
    e.out.disconnect();
    e.nodes.length = 0;
    e.srcs.length = 0;
    this.live[e.pool] = Math.max(0, this.live[e.pool] - 1);
  }

  /** A finished piece's output is going away: silence whatever still sounds
   *  into it. (A source cut off from the speakers may never report its end, and
   *  a long drone or pad would then hold its place in the voice cap for good.) */
  protected release(to: AudioNode): void {
    for (const e of [...this.sounding]) {
      if (e.to !== to) continue;
      for (const s of e.srcs) { s.onended = null; try { s.stop(); } catch { /* not started */ } s.disconnect(); }
      this.close(e);
    }
  }
  private sounding = new Set<Ev>();

  /** Close events whose last source should have stopped a while ago but never
   *  said so: a lost 'ended' must not cost a place in the voice cap for good. */
  protected sweep(now: number): void {
    for (const e of [...this.sounding]) {
      if (!e.until || now < e.until + 1) continue;
      for (const s of e.srcs) { s.onended = null; s.disconnect(); }
      this.close(e);
    }
  }

  /** Release an event that ended up with no sources. */
  protected seal(e: Ev | null): void { if (e && e.live === 0) this.close(e); }

  /** Rate-limit a named sound so stacked triggers (a pile of pickups) don't phase. */
  protected gate(key: string, gap: number): boolean {
    const now = this.ctx?.currentTime ?? 0;
    const last = this.lastAt.get(key) ?? -1;
    if (now - last < gap) return false;
    this.lastAt.set(key, now);
    return true;
  }

  /** Temporarily lower the music under a loud event, then recover smoothly. */
  protected duck(depth: number, hold: number, release = 1.8): void {
    const g = this.musicDuck?.gain;
    if (!g || !this.ctx) return;
    const t = this.ctx.currentTime;
    const target = Math.min(g.value, 1 - depth);
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(target, t + 0.05);
    g.setValueAtTime(target, t + 0.05 + hold);
    g.linearRampToValueAtTime(1, t + 0.05 + hold + release);
  }

  // ==========================================================================
  // synthesis primitives
  // ==========================================================================

  /** Random crackle envelope: `count` grains, sharper with `sharp`→1, weighted
   *  toward the start by `skew`, over a faint decaying floor. */
  protected grains(count: number, sharp: number, skew = 1.5, floor = 0.08): Float32Array {
    const n = 192;
    const c = new Float32Array(n);
    const w = 1 + (1 - sharp) * 8;
    for (let k = 0; k < count; k++) {
      const p = Math.floor(Math.pow(Math.random(), skew) * (n - 6));
      const a = 0.3 + Math.random() * 0.7;
      for (let j = 0; j < w * 4 && p + j < n; j++) c[p + j] = Math.max(c[p + j], a * Math.exp(-j / w));
    }
    for (let i = 0; i < n; i++) {
      const fade = 1 - i / n;
      c[i] = Math.min(1, c[i] + floor * fade) * Math.sqrt(fade);
    }
    c[0] = 0;
    c[n - 1] = 0;
    return c;
  }

  /** Filtered noise layer with either a decay envelope or a grain curve. */
  protected nz(e: Ev, o: NzOpt): void {
    const ctx = this.ctx!;
    const t = e.t + (o.at ?? 0);
    const src = ctx.createBufferSource();
    src.buffer = o.color === 'pink' ? this.pink : o.color === 'brown' ? this.brown : this.white;
    src.loop = true;
    src.playbackRate.value = o.rate ?? 1;
    let head: AudioNode = src;
    if (o.type) {
      const f = ctx.createBiquadFilter();
      f.type = o.type;
      f.frequency.setValueAtTime(o.f ?? 1000, t);
      if (o.f1) f.frequency.exponentialRampToValueAtTime(Math.max(30, o.f1), t + o.dur);
      f.Q.value = o.q ?? (o.type === 'bandpass' ? 1 : 0.7);
      head.connect(f);
      head = f;
      e.nodes.push(f);
    }
    if (o.type2) {
      const f = ctx.createBiquadFilter();
      f.type = o.type2;
      f.frequency.value = o.f2 ?? 1000;
      f.Q.value = o.q2 ?? 0.7;
      head.connect(f);
      head = f;
      e.nodes.push(f);
    }
    const g = ctx.createGain();
    if (o.curve) {
      const c = new Float32Array(o.curve.length);
      for (let i = 0; i < c.length; i++) c[i] = o.curve[i] * o.vol;
      g.gain.value = 0;
      g.gain.setValueCurveAtTime(c, t, o.dur);
    } else {
      const a = o.attack ?? 0.003;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(o.vol, t + a);
      g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(a + 0.005, o.dur));
    }
    head.connect(g).connect(o.to ?? e.out);
    e.nodes.push(g);
    this.run(e, src, t, t + o.dur + 0.03, Math.random() * 1.5);
  }

  /** Oscillator layer with a pitch sweep and a fast-attack exponential decay. */
  protected tn(e: Ev, o: TnOpt): OscillatorNode {
    const ctx = this.ctx!;
    const t = e.t + (o.at ?? 0);
    const osc = ctx.createOscillator();
    if (o.wave) osc.setPeriodicWave(o.wave); else osc.type = o.type ?? 'sine';
    osc.frequency.setValueAtTime(o.f, t);
    if (o.f1 !== undefined) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.f1), t + (o.glide ?? o.dur));
    if (o.detune) osc.detune.value = o.detune;
    const g = ctx.createGain();
    const a = o.attack ?? 0.004;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(o.vol, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(a + 0.005, o.dur));
    let head: AudioNode = osc;
    if (o.lp) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = o.lp;
      head.connect(f);
      head = f;
      e.nodes.push(f);
    }
    head.connect(g).connect(o.to ?? e.out);
    e.nodes.push(g);
    this.run(e, osc, t, t + o.dur + 0.03);
    return osc;
  }

  /** Two-operator FM voice: bells, chimes, e-piano tines. */
  protected fm(e: Ev, o: { at?: number; f: number; ratio: number; index: number; dur: number; vol: number; idxDur?: number; attack?: number; to?: AudioNode }): void {
    const ctx = this.ctx!;
    const t = e.t + (o.at ?? 0);
    const car = ctx.createOscillator();
    car.frequency.value = o.f;
    const mod = ctx.createOscillator();
    mod.frequency.value = o.f * o.ratio;
    const mg = ctx.createGain();
    mg.gain.setValueAtTime(o.f * o.index, t);
    mg.gain.exponentialRampToValueAtTime(Math.max(0.01, o.f * o.index * 0.04), t + (o.idxDur ?? o.dur * 0.4));
    mod.connect(mg).connect(car.frequency);
    const g = ctx.createGain();
    const a = o.attack ?? 0.003;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(o.vol, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
    car.connect(g).connect(o.to ?? e.out);
    e.nodes.push(mg, g);
    this.run(e, car, t, t + o.dur + 0.03);
    this.run(e, mod, t, t + o.dur + 0.03);
  }

  /** Formant voice: a buzzy glottal source through vowel-like bandpass
   *  resonances, with pitch contour, vibrato, roughness and breath. */
  protected vox(e: Ev, o: VoxOpt): void {
    const ctx = this.ctx!;
    const t = e.t + (o.at ?? 0);
    const d = o.dur;
    const osc = ctx.createOscillator();
    osc.type = o.type ?? 'sawtooth';
    const pts = o.pitch;
    osc.frequency.setValueAtTime(pts[0], t);
    for (let i = 1; i < pts.length; i++) osc.frequency.linearRampToValueAtTime(pts[i], t + (d * i) / (pts.length - 1));
    const env = ctx.createGain();
    const a = o.attack ?? 0.02;
    const rel = Math.min(o.release ?? d * 0.4, d - a);
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(o.vol, t + a);
    env.gain.setValueAtTime(o.vol, t + d - rel);
    env.gain.exponentialRampToValueAtTime(0.0001, t + d);
    env.connect(o.to ?? e.out);
    e.nodes.push(env);
    let breath: AudioBufferSourceNode | null = null;
    let bg: GainNode | null = null;
    if (o.breath) {
      breath = ctx.createBufferSource();
      breath.buffer = this.pink;
      breath.loop = true;
      bg = ctx.createGain();
      bg.gain.value = o.breath * 4;
      breath.connect(bg);
      e.nodes.push(bg);
    }
    for (const [fs, q, gain] of o.formants) {
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = q;
      bp.frequency.setValueAtTime(fs[0], t);
      for (let i = 1; i < fs.length; i++) bp.frequency.linearRampToValueAtTime(fs[i], t + (d * i) / (fs.length - 1));
      const fg = ctx.createGain();
      fg.gain.value = gain * Math.sqrt(q) * 0.4; // narrow bands pass less energy — compensate
      osc.connect(bp);
      if (bg) bg.connect(bp);
      bp.connect(fg).connect(env);
      e.nodes.push(bp, fg);
    }
    if (o.direct) {
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = pts[0] * 3;
      const dg = ctx.createGain();
      dg.gain.value = o.direct;
      osc.connect(lp).connect(dg).connect(env);
      e.nodes.push(lp, dg);
    }
    const mod = (rate: number, cents: number, shape: OscillatorType): void => {
      const l = ctx.createOscillator();
      l.type = shape;
      l.frequency.value = rate;
      const lg = ctx.createGain();
      lg.gain.value = cents;
      l.connect(lg).connect(osc.detune);
      e.nodes.push(lg);
      this.run(e, l, t, t + d + 0.03);
    };
    if (o.vib) mod(o.vib[0], o.vib[1], 'sine');
    if (o.rough) mod(o.rough[0], o.rough[1], 'triangle');
    this.run(e, osc, t, t + d + 0.03);
    if (breath) this.run(e, breath, t, t + d + 0.03, Math.random() * 1.5);
  }

  /** Stick-slip friction creak (doors, chests, saddles): a jittery low pulse
   *  train rung through wood-like resonances. */
  protected creak(e: Ev, at: number, dur: number, r0: number, r1: number, vol: number, body = 1): void {
    const ctx = this.ctx!;
    const t = e.t + at;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    const n = 24;
    const curve = new Float32Array(n);
    for (let i = 0; i < n; i++) curve[i] = (r0 + (r1 - r0) * (i / (n - 1))) * (0.8 + Math.random() * 0.4);
    osc.frequency.setValueCurveAtTime(curve, t, dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + dur * 0.2);
    g.gain.setValueAtTime(vol, t + dur * 0.7);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    for (const [f, q, gg] of [[720 * body, 7, 1], [1500 * body, 9, 0.7], [2900 * body, 10, 0.35]] as [number, number, number][]) {
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = f * rand(0.92, 1.08);
      bp.Q.value = q;
      const bg = ctx.createGain();
      bg.gain.value = gg * 2.4;
      osc.connect(bp).connect(bg).connect(g);
      e.nodes.push(bp, bg);
    }
    g.connect(e.out);
    e.nodes.push(g);
    this.run(e, osc, t, t + dur + 0.03);
  }

  /** Resonant wooden knock: two body modes + a click. */
  protected knock(e: Ev, at: number, f: number, vol: number, dur = 0.12): void {
    this.tn(e, { at, dur, f, f1: f * 0.92, vol: vol * 0.7 });
    this.tn(e, { at, dur: dur * 0.6, f: f * 2.37, f1: f * 2.2, vol: vol * 0.32 });
    this.nz(e, { at, dur: 0.025, vol: vol * 0.5, type: 'bandpass', f: f * 4, q: 1.2 });
  }


  /** Short rising "bloop"s — bubbles breaking. */
  protected bubbles(e: Ev, n: number, spread: number, vol: number): void {
    for (let i = 0; i < n; i++) {
      const f = rand(380, 900);
      this.tn(e, { at: Math.random() * spread, dur: rand(0.04, 0.08), f, f1: f * rand(1.6, 2.3), vol: vol * rand(0.5, 1), attack: 0.003 });
    }
  }
}
