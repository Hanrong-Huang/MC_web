// Continuous ambience: named noise and tone loops that glide toward a level, a
// pan and a brightness, and are torn down when they have been silent a while.

import type { LoopName } from '../AudioSamples';
import { clamp } from './Synth';
import { Wildlife } from './Wildlife';

/** A continuous ambience loop: sources → (own filters) → lp → gain → pan → amb bus. */
export interface Bed { srcs: AudioScheduledSourceNode[]; g: GainNode; pan: StereoPannerNode; lp: BiquadFilterNode; nodes: AudioNode[]; x: Record<string, AudioNode>; quiet: number } // quiet = ctx time it fell silent (0 = playing)
/** How rain is heard: out in it, under a canopy, under a roof, or deep inside. */
export type Shelter = 'open' | 'leaves' | 'roof' | 'deep';


export abstract class Beds extends Wildlife {
  protected beds = new Map<string, Bed>();
  private sweptAt = 0;
  protected gust = 0.5;        // shared wind-gust signal (random walk): drives wind, leaves, bamboo

  // ---- beds: long-lived loops glided toward a level --------------------------

  /** A looping noise source started at a random offset. */
  protected loopSrc(buf: AudioBuffer, rate = 1): AudioBufferSourceNode {
    const src = this.ctx!.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.playbackRate.value = rate;
    src.start(this.ctx!.currentTime, Math.random() * buf.duration);
    return src;
  }

  protected filt(type: BiquadFilterType, f: number, q = 0.7): BiquadFilterNode {
    const b = this.ctx!.createBiquadFilter();
    b.type = type;
    b.frequency.value = f;
    b.Q.value = q;
    return b;
  }

  /** Create (if needed) and steer a named bed. `build` wires its sources into
   *  `into` the first time; returns null when there's nothing to play. */
  protected bedSet(name: string, level: number, o: { pan?: number; lp?: number; tc?: number },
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

  /** A bed played from a recorded loop. Until the loop has arrived (`build`
   *  given) a painted stand-in plays; then the two change places. `gain` evens
   *  the recording's level against the painting's. */
  protected recBed(name: string, loop: LoopName, level: number, o: { pan?: number; lp?: number; tc?: number }, gain: number,
    build?: (into: AudioNode, b: Bed) => void): void {
    const real = `${name}~`;
    const buf = level > 0.0005 ? this.samples?.loop(loop) ?? null : null;
    if (buf || this.beds.has(real)) {
      if (build) this.bedSet(name, 0, o, build);
      this.bedSet(real, level * gain, o, (into, bed) => {
        const src = this.loopSrc(buf!);
        src.connect(into);
        bed.srcs.push(src);
      });
    } else if (build) this.bedSet(name, level, o, build);
  }

  /** Fade a bed out and release all of its nodes. */
  protected bedStop(name: string, fade = 1.5): void {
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
  protected reapBeds(now: number): void {
    if (now - this.sweptAt > 5) { this.sweptAt = now; this.sweep(now); }
    for (const [k, b] of this.beds) if (b.quiet && now - b.quiet > 6) this.bedStop(k, 0.3);
  }

  /** A slow sine LFO wired into `param` (depth in the param's units). */
  protected lfo(bed: Bed, rate: number, depth: number, param: AudioParam, type: OscillatorType = 'sine'): void {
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

  /** Render a seamless loop once and keep it (`secs` long, tail folded into
   *  the head): cheaper to play than the dozens of nodes it stands for. */
  protected loop(name: string, secs: number, channels: number, paint: (d: Float32Array, sr: number, ch: number) => void): AudioBuffer {
    const have = this.loops.get(name);
    if (have) return have;
    const ctx = this.ctx!;
    const sr = 16000; // (all of it sits below 5 kHz; a low rate keeps the baking to a few ms)
    const n = Math.floor(sr * secs), fold = Math.floor(sr * 0.4);
    const buf = ctx.createBuffer(channels, n, sr);
    for (let ch = 0; ch < channels; ch++) {
      const tmp = new Float32Array(n + fold);
      paint(tmp, sr, ch);
      const d = buf.getChannelData(ch);
      d.set(tmp.subarray(0, n));
      for (let i = 0; i < fold; i++) {
        const x = i / fold;
        d[i] = tmp[i] * Math.sqrt(x) + tmp[n + i] * Math.sqrt(1 - x);
      }
    }
    this.loops.set(name, buf);
    return buf;
  }
  private loops = new Map<string, AudioBuffer>();
}
