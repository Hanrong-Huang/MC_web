// The score's instruments. Each is a synth voice; the ones with recordings
// (AudioSamples.ts) play those instead once they have loaded.

import { mtof } from './theory';
import type { Inst, MNote } from './score';
import type { SampleBank } from '../AudioSamples';
import { Synth, clamp, rand } from './Synth';

/** No sampled instruments (synth voices only). */
export const NONE: ReadonlySet<Inst> = new Set();

export abstract class Instruments extends Synth {
  protected pianoWave: PeriodicWave | null = null;
  protected padWave: PeriodicWave | null = null;
  protected harpWave: PeriodicWave | null = null;
  protected fluteWave: PeriodicWave | null = null;
  protected ocarinaWave: PeriodicWave | null = null;
  protected samples: SampleBank | null = null;

  /** Instantiate one scored note on its instrument: the sampled voice when the
   *  piece has it, else the synth. The combat layer stays synth by design. */
  protected note(n: MNote, at: number, to: AudioNode, sampled: ReadonlySet<Inst> = NONE): void {
    const f = mtof(n.m);
    const pan = n.p ?? clamp((n.m - 62) / 60, -0.3, 0.3);
    if (sampled.has(n.i) && this.samples?.play(n.i, at, n.m, n.v, n.d, n.i === 'strings' ? pan * 0.5 : pan, to, n.s)) return;
    switch (n.i) {
      case 'piano': this.piano(at, f, n.v, n.d, to, pan); break;
      case 'felt': this.piano(at, f, n.v, n.d, to, pan, 0.45); break;
      case 'epiano': this.epiano(at, f, n.v, n.d, to, pan); break;
      case 'bell': this.bell(at, f, n.v, n.d, to, pan, 3.5); break;
      case 'celesta': this.bell(at, f, n.v, n.d, to, pan, 4); break;
      case 'pad': case 'organ': this.pad(at, f, n.v, n.d, to); break;
      case 'air': this.pad(at, f, n.v, n.d, to); break;
      case 'bass': this.bass(at, f, n.v, n.d, to); break;
      case 'drone': this.drone(at, f, n.v, n.d, to); break;
      case 'harp': case 'zheng': this.harp(at, f, n.v, n.d, to, pan); break;
      case 'guzheng': this.harp(at, f, n.v, n.d, to, pan); break;
      case 'pizz': case 'pluck': this.harp(at, f, n.v, 0.05, to, pan); break;
      case 'musicbox': this.musicbox(at, f, n.v, to, pan); break;
      case 'flute': case 'dizi': case 'qudi': this.flute(at, f, n.v, n.d, to, pan, false); break;
      case 'ocarina': case 'xiao': case 'dongxiao': this.flute(at, f, n.v, n.d, to, pan, true); break;
      case 'strings': this.strings(at, f, n.v, n.d, to, pan); break;
      case 'fiddle': case 'erhu': this.strings(at, f, n.v * 1.8, n.d, to, pan); break;
      case 'cello': case 'lone': case 'bows': this.cello(at, f, n.v, n.d, to, pan); break;
      case 'tom': this.tom(at, f, n.v, to); break;
      case 'kalimba': this.kalimba(at, f, n.v, to, pan); break;
      case 'glass': case 'wine': this.glass(at, f, n.v, n.d, to, pan); break;
      case 'choir': this.choir(at, f, n.v, n.d, to, pan); break;
      case 'bowl': this.bowl(at, f, n.v, to, pan); break;
      case 'horn': this.horn(at, f, n.v, n.d, to, pan); break;
      case 'brass': this.horn(at, f, n.v * 1.2, Math.min(n.d, 0.5), to, pan); break;
      case 'chime': this.bell(at, f, n.v, n.d + 2, to, pan, 2.76); break;
      case 'tick': this.perc('block', at, f / 2, n.v, to, pan); break;
      case 'bangu': this.perc('block', at, 900, n.v, to, pan); break;
      case 'knock': this.perc('frame', at, f, n.v, to, pan); break;
      case 'iron': case 'chain': this.anvil(at, n.v * 0.5, to, pan); break;
      case 'anvil': this.anvil(at, n.v, to, pan); break;
      case 'backbell': this.backbell(at, f, n.v, n.d, to, pan); break;
      case 'shaker': case 'block': case 'frame': this.perc(n.i, at, f, n.v, to, pan); break;
    }
  }

  /** A bell heard backwards: it gathers out of nothing and stops as it is struck. */
  private backbell(at: number, f: number, v: number, dur: number, to: AudioNode, pan: number): void {
    const e = this.open('music', 1, { at, to, pan });
    if (!e) return;
    const d = clamp(dur, 0.2, 2.4);
    for (const [m, vv] of [[1, 0.13], [2.01, 0.03], [3.5, 0.018]]) this.tn(e, { dur: d + 0.05, f: f * m, vol: vv * v, attack: d });
    this.nz(e, { at: d - 0.01, dur: 0.02, vol: 0.03 * v, color: 'pink', type: 'bandpass', f: Math.min(5000, f * 3), q: 1.5 });
  }

  /** Iron on iron. */
  private anvil(at: number, v: number, to: AudioNode, pan: number): void {
    const e = this.open('music', 1, { at, to, pan });
    if (!e) return;
    for (const [f, vv, d] of [[1244, 0.07, 0.5], [2904, 0.05, 0.4], [3827, 0.03, 0.3], [5803, 0.03, 0.22]]) this.tn(e, { dur: d, f, vol: vv * v, attack: 0.001 });
    this.nz(e, { dur: 0.03, vol: 0.12 * v, type: 'bandpass', f: 3200, q: 0.8 });
  }

  /** Thumb piano: a soft round tine with a quick wooden tick. */
  private kalimba(at: number, f: number, v: number, to: AudioNode, pan: number): void {
    const e = this.open('music', 1, { at, to, pan });
    if (!e) return;
    const dur = clamp(1.5 * Math.pow(440 / f, 0.45), 0.5, 2);
    this.tn(e, { dur, f, vol: 0.2 * v, attack: 0.003 });
    this.tn(e, { dur: dur * 0.35, f: f * 2.98, vol: 0.03 * v, attack: 0.002 });
    this.tn(e, { dur: 0.05, f: f * 6.3, vol: 0.02 * v, attack: 0.001 });
    this.nz(e, { dur: 0.018, vol: 0.05 * v, color: 'pink', type: 'bandpass', f: 1400, q: 1.2 });
  }

  /** Glass harmonica: two almost-equal sines that beat slowly, swelling in. */
  private glass(at: number, f: number, v: number, dur: number, to: AudioNode, pan: number): void {
    const e = this.open('music', 1, { at, to, pan });
    if (!e) return;
    const ctx = this.ctx!;
    const a = Math.min(dur * 0.4, 1.8), rel = Math.min(dur * 0.5, 2.8);
    const pk = 0.034 * v * clamp(Math.pow(330 / f, 0.35), 0.6, 1.3);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(pk, at + a);
    g.gain.setValueAtTime(pk, at + dur);
    g.gain.linearRampToValueAtTime(0, at + dur + rel);
    g.connect(e.out);
    e.nodes.push(g);
    for (const [m, vv] of [[1, 1], [1 + 0.55 / f, 0.7], [2.0035, 0.22], [3.01, 0.05]]) {
      const o = ctx.createOscillator();
      o.frequency.value = f * m;
      const og = ctx.createGain();
      og.gain.value = vv;
      o.connect(og).connect(g);
      e.nodes.push(og);
      this.run(e, o, at, at + dur + rel + 0.03);
    }
  }

  /** Far-off voices on an "oo": two drifting saws through vowel formants. */
  private choir(at: number, f: number, v: number, dur: number, to: AudioNode, pan: number): void {
    const e = this.open('music', 1, { at, to, pan });
    if (!e) return;
    const ctx = this.ctx!;
    const a = Math.min(dur * 0.4, 2), rel = Math.min(dur * 0.4, 2.4), end = at + dur + rel;
    const g = ctx.createGain();
    const pk = 0.05 * v;
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(pk, at + a);
    g.gain.setValueAtTime(pk, at + dur);
    g.gain.linearRampToValueAtTime(0, end);
    g.connect(e.out);
    e.nodes.push(g);
    const mix = ctx.createGain();
    mix.gain.value = 1;
    e.nodes.push(mix);
    for (const [ff, q, gg] of [[Math.max(380, f * 1.02), 1.6, 1], [820, 4, 0.5], [2500, 6, 0.06]]) {
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = ff;
      bp.Q.value = q;
      const bg = ctx.createGain();
      bg.gain.value = gg;
      mix.connect(bp).connect(bg).connect(g);
      e.nodes.push(bp, bg);
    }
    const l = ctx.createOscillator();
    l.frequency.value = rand(4.4, 5.2);
    const lg = ctx.createGain();
    lg.gain.setValueAtTime(0, at);
    lg.gain.linearRampToValueAtTime(9, at + a + 0.6);
    l.connect(lg);
    e.nodes.push(lg);
    this.run(e, l, at, end + 0.03);
    for (const det of [-8, 7]) {
      const o = ctx.createOscillator();
      o.setPeriodicWave(this.padWave!);
      o.frequency.value = f;
      o.detune.value = det + rand(-2, 2);
      lg.connect(o.detune);
      o.connect(mix);
      this.run(e, o, at, end + 0.03);
    }
  }

  /** A struck metal bowl: slow beating partials that take ten seconds to die. */
  private bowl(at: number, f: number, v: number, to: AudioNode, pan: number): void {
    const e = this.open('music', 1, { at, to, pan });
    if (!e) return;
    for (const [m, vv, d] of [[1, 0.07, 9], [1 + 0.7 / f, 0.055, 8], [2.72, 0.03, 5.5], [2.72 + 1.1 / f, 0.02, 5], [5.15, 0.009, 3], [8.1, 0.004, 1.6]]) {
      this.tn(e, { dur: d, f: f * m, vol: vv * v, attack: 0.03 });
    }
    this.nz(e, { dur: 0.06, vol: 0.02 * v, color: 'pink', type: 'bandpass', f: Math.min(1800, f * 4), q: 1.5, attack: 0.01 });
  }

  /** A mellow horn: harmonics that open as the note blooms and close again. */
  private horn(at: number, f: number, v: number, dur: number, to: AudioNode, pan: number): void {
    const e = this.open('music', 1, { at, to, pan });
    if (!e) return;
    const ctx = this.ctx!;
    const a = Math.min(0.16, dur * 0.3), rel = 0.4, end = at + dur + rel;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 0.6;
    lp.frequency.setValueAtTime(f * 1.3, at);
    lp.frequency.linearRampToValueAtTime(Math.min(2200, f * (2.6 + 3 * v)), at + a * 1.8);
    lp.frequency.linearRampToValueAtTime(f * 1.8, end);
    const g = ctx.createGain();
    const pk = 0.078 * v;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(pk, at + a);
    g.gain.linearRampToValueAtTime(pk * 0.82, at + Math.max(a + 0.01, dur));
    g.gain.exponentialRampToValueAtTime(0.0001, end);
    lp.connect(g).connect(e.out);
    e.nodes.push(lp, g);
    for (const det of [-3, 4]) {
      const o = ctx.createOscillator();
      o.setPeriodicWave(this.padWave!);
      o.frequency.value = f;
      o.detune.setValueAtTime(det - 25, at);
      o.detune.linearRampToValueAtTime(det, at + 0.09);
      o.connect(lp);
      this.run(e, o, at, end + 0.03);
    }
  }

  /** Light hand percussion: seed shaker, wood block, frame drum. */
  private perc(i: 'shaker' | 'block' | 'frame', at: number, f: number, v: number, to: AudioNode, pan: number): void {
    const e = this.open('music', 1, { at, to, pan });
    if (!e) return;
    if (i === 'shaker') {
      this.nz(e, { dur: rand(0.05, 0.08), vol: 0.13 * v, type: 'bandpass', f: rand(5000, 6000), q: 1.1, attack: 0.014 });
    } else if (i === 'block') {
      const p = rand(0.985, 1.015);
      this.tn(e, { dur: 0.075, f: f * 2 * p, f1: f * 1.93 * p, vol: 0.2 * v, attack: 0.001 });
      this.tn(e, { dur: 0.03, f: f * 5.2 * p, vol: 0.05 * v, attack: 0.001 });
    } else {
      this.tn(e, { dur: 0.32, f: f * 1.25, f1: f * 0.96, glide: 0.07, vol: 0.3 * v, attack: 0.003 });
      this.tn(e, { dur: 0.16, f: f * 2.2, vol: 0.06 * v, attack: 0.002 });
      this.nz(e, { dur: 0.05, vol: 0.16 * v, color: 'pink', type: 'lowpass', f: 1300 + 1200 * v });
    }
  }

  /** Felt piano: two slightly detuned strings (beating), a brightness filter
   *  that closes as the note rings, a prompt decay into a long aftersound, a
   *  damper release when the hold ends, and a faint hammer knock. */
  private piano(at: number, f: number, v: number, hold: number, to: AudioNode, pan: number, soft = 1): void {
    const e = this.open('music', 1, { at, to, pan });
    if (!e) return;
    const ctx = this.ctx!;
    const nat = clamp(7 * Math.pow(220 / f, 0.5), 1.2, 9); // lower strings ring longer
    const end = at + Math.min(nat, hold + 0.4);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 0.2;
    lp.frequency.setValueAtTime(Math.min(11000, f * (3 + 7 * v) * soft), at);
    lp.frequency.exponentialRampToValueAtTime(Math.max(f * 1.4, 250), at + nat * 0.5);
    const g = ctx.createGain();
    const pk = 0.13 * v;
    const decayAt = (x: number): number => pk * 0.4 * Math.pow(0.03, clamp((x - at - 0.3) / (nat - 0.3), 0, 1));
    const tRel = Math.max(at + 0.32, end - 0.2);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(pk, at + 0.006);
    g.gain.exponentialRampToValueAtTime(pk * 0.4, at + 0.3);
    g.gain.exponentialRampToValueAtTime(Math.max(0.00005, decayAt(tRel)), tRel);
    g.gain.exponentialRampToValueAtTime(0.00003, Math.max(tRel + 0.05, end));
    lp.connect(g).connect(e.out);
    e.nodes.push(lp, g);
    for (const dt of [-1.6, 1.9]) {
      const o = ctx.createOscillator();
      o.setPeriodicWave(this.pianoWave!);
      o.frequency.value = f;
      o.detune.value = dt + rand(-0.5, 0.5);
      o.connect(lp);
      this.run(e, o, at, end + 0.05);
    }
    if (v > 0.25) this.nz(e, { at: at - e.t, dur: 0.018, vol: 0.02 * v, color: 'pink', type: 'bandpass', f: Math.min(4000, f * 3), q: 1 });
  }

  /** Rhodes-like electric piano: FM tine with a bell-ish attack. */
  protected epiano(at: number, f: number, v: number, hold: number, to: AudioNode, pan: number): void {
    const e = this.open('music', 1, { at, to, pan });
    if (!e) return;
    const dur = Math.min(clamp(5 * Math.pow(220 / f, 0.4), 1, 6), hold + 0.6);
    this.fm(e, { f, ratio: 1, index: 0.9 + v, dur, vol: 0.2 * v, idxDur: 0.9 });
    this.fm(e, { f: f * 2, ratio: 7, index: 0.3, dur: Math.min(0.5, dur), vol: 0.036 * v, idxDur: 0.2 });
  }

  /** Bell / celesta: inharmonic FM with a long shimmering decay. */
  protected bell(at: number, f: number, v: number, hold: number, to: AudioNode, pan: number, ratio: number): void {
    const e = this.open('music', 1, { at, to, pan });
    if (!e) return;
    const dur = ratio === 4 ? clamp(hold, 1.2, 2.2) : clamp(hold + 1.5, 2, 5);
    this.fm(e, { f, ratio, index: ratio === 4 ? 0.8 : 1.4, dur, vol: 0.19 * v, idxDur: 0.6 });
    this.tn(e, { at: 0, dur: dur * 0.7, f: f * 2.01, vol: 0.03 * v });
  }

  /** Warm pad: two detuned soft-saw voices spread left/right through a
   *  lowpass that breathes open and closed. Slow swell in, slow release. */
  protected pad(at: number, f: number, v: number, dur: number, to: AudioNode): void {
    const e = this.open('music', 1, { at, to });
    if (!e) return;
    const ctx = this.ctx!;
    const a = Math.min(dur * 0.35, 2.4);
    const rel = Math.min(dur * 0.4, 3);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 0.5;
    lp.frequency.setValueAtTime(Math.min(1800, f * 2.5), at);
    lp.frequency.linearRampToValueAtTime(Math.min(3200, f * 4.5), at + dur * 0.5);
    lp.frequency.linearRampToValueAtTime(Math.min(1500, f * 2), at + dur + rel);
    const g = ctx.createGain();
    const pk = 0.045 * v;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(pk, at + a);
    g.gain.setValueAtTime(pk, at + dur);
    g.gain.linearRampToValueAtTime(0.0001, at + dur + rel);
    lp.connect(g).connect(e.out);
    e.nodes.push(lp, g);
    for (const [det, side] of [[-7, -0.45], [7, 0.45]]) {
      const o = ctx.createOscillator();
      o.setPeriodicWave(this.padWave!);
      o.frequency.value = f;
      o.detune.setValueAtTime(det, at);
      o.detune.linearRampToValueAtTime(det * -0.4, at + dur + rel); // slow chorus drift
      const pn = ctx.createStereoPanner();
      pn.pan.value = side;
      o.connect(pn).connect(lp);
      e.nodes.push(pn);
      this.run(e, o, at, at + dur + rel + 0.05);
    }
  }

  /** Round sub bass under the ambient pieces. */
  protected bass(at: number, f: number, v: number, dur: number, to: AudioNode): void {
    const e = this.open('music', 1, { at, to });
    if (!e) return;
    const ctx = this.ctx!;
    const g = ctx.createGain();
    const pk = 0.12 * v;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(pk, at + 0.25);
    g.gain.exponentialRampToValueAtTime(pk * 0.4, at + dur * 0.6);
    g.gain.linearRampToValueAtTime(0.0001, at + dur + 1);
    g.connect(e.out);
    e.nodes.push(g);
    const o = ctx.createOscillator();
    o.frequency.value = f;
    o.connect(g);
    const o2 = ctx.createOscillator();
    o2.type = 'triangle';
    o2.frequency.value = f * 2;
    const g2 = ctx.createGain();
    g2.gain.value = 0.18;
    o2.connect(g2).connect(g);
    e.nodes.push(g2);
    this.run(e, o, at, at + dur + 1.05);
    this.run(e, o2, at, at + dur + 1.05);
  }

  /** Long, slowly-breathing drone (root + fifth) for caves and the Nether. */
  protected drone(at: number, f: number, v: number, dur: number, to: AudioNode): void {
    const e = this.open('music', 1, { at, to });
    if (!e) return;
    const ctx = this.ctx!;
    const g = ctx.createGain();
    const pk = 0.07 * v;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(pk, at + 4);
    g.gain.setValueAtTime(pk, at + Math.max(4, dur - 4));
    g.gain.linearRampToValueAtTime(0.0001, at + dur);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = Math.min(900, f * 5);
    lp.connect(g).connect(e.out);
    e.nodes.push(g, lp);
    // a very slow tremolo keeps it alive
    const lfo = ctx.createOscillator();
    lfo.frequency.value = rand(0.07, 0.13);
    const lg = ctx.createGain();
    lg.gain.value = pk * 0.35;
    lfo.connect(lg).connect(g.gain);
    e.nodes.push(lg);
    this.run(e, lfo, at, at + dur + 0.05);
    for (const [m, type, det] of [[1, 'triangle', -4], [1.5, 'sine', 3], [2, 'sawtooth', 6]] as [number, OscillatorType, number][]) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = f * m;
      o.detune.value = det;
      const og = ctx.createGain();
      og.gain.value = type === 'sawtooth' ? 0.12 : 0.6;
      o.connect(og).connect(lp);
      e.nodes.push(og);
      this.run(e, o, at, at + dur + 0.05);
    }
  }

  /** Harp: a plucked string — bright attack that mellows as the filter
   *  closes, long natural ring (lower strings longer), a soft finger pluck. */
  protected harp(at: number, f: number, v: number, hold: number, to: AudioNode, pan: number): void {
    const e = this.open('music', 1, { at, to, pan });
    if (!e) return;
    const ctx = this.ctx!;
    const dur = Math.min(clamp(3.4 * Math.pow(220 / f, 0.35), 0.9, 5), hold + 1.4);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 0.4;
    lp.frequency.setValueAtTime(Math.min(12000, f * 10), at);
    lp.frequency.exponentialRampToValueAtTime(Math.max(300, f * 2.2), at + 0.5);
    const g = ctx.createGain();
    const pk = 0.14 * v;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(pk, at + 0.004);
    g.gain.exponentialRampToValueAtTime(pk * 0.35, at + 0.25);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    lp.connect(g).connect(e.out);
    e.nodes.push(lp, g);
    const o = ctx.createOscillator();
    o.setPeriodicWave(this.harpWave!);
    o.frequency.value = f;
    o.detune.value = rand(-2, 2);
    o.connect(lp);
    this.run(e, o, at, at + dur + 0.05);
    this.nz(e, { at: at - e.t, dur: 0.014, vol: 0.025 * v, color: 'pink', type: 'bandpass', f: Math.min(5000, f * 4), q: 1.5 });
  }

  /** Music box: a small steel tine — pure FM tone with a glassy partial,
   *  quick to speak and gently fading. */
  protected musicbox(at: number, f: number, v: number, to: AudioNode, pan: number): void {
    const e = this.open('music', 1, { at, to, pan });
    if (!e) return;
    const dur = clamp(2.2 * Math.pow(523 / f, 0.4), 0.8, 2.6);
    this.fm(e, { f, ratio: 1, index: 0.35, dur, vol: 0.16 * v, idxDur: 0.15, attack: 0.002 });
    this.tn(e, { dur: dur * 0.25, f: f * 5.43, vol: 0.022 * v, attack: 0.001 });
    this.tn(e, { dur: dur * 0.6, f: f * 2.01, vol: 0.025 * v, attack: 0.002 });
  }

  /** Flute / ocarina: a breathy, rounded tone. Soft chiff on the attack,
   *  vibrato that blooms after the note settles, breath noise throughout. */
  protected flute(at: number, f: number, v: number, hold: number, to: AudioNode, pan: number, ocarina: boolean): void {
    const e = this.open('music', 1, { at, to, pan });
    if (!e) return;
    const ctx = this.ctx!;
    const d = Math.max(0.18, hold);
    const end = at + d + 0.22;
    const g = ctx.createGain();
    const pk = (ocarina ? 0.078 : 0.1) * v;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(pk * 1.12, at + (ocarina ? 0.045 : 0.07));
    g.gain.linearRampToValueAtTime(pk, at + 0.18);
    g.gain.setValueAtTime(pk * 0.92, at + d);
    g.gain.exponentialRampToValueAtTime(0.0001, end);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = Math.min(9000, f * (ocarina ? 4 : 6));
    lp.connect(g).connect(e.out);
    e.nodes.push(g, lp);
    const o = ctx.createOscillator();
    o.setPeriodicWave(ocarina ? this.ocarinaWave! : this.fluteWave!);
    o.frequency.value = f;
    o.connect(lp);
    // delayed vibrato
    const l = ctx.createOscillator();
    l.frequency.value = rand(4.6, 5.4);
    const lg = ctx.createGain();
    lg.gain.setValueAtTime(0, at);
    lg.gain.linearRampToValueAtTime(0, at + Math.min(0.35, d * 0.5));
    lg.gain.linearRampToValueAtTime(ocarina ? 7 : 11, at + Math.min(0.9, d));
    l.connect(lg).connect(o.detune);
    e.nodes.push(lg);
    this.run(e, o, at, end + 0.03);
    this.run(e, l, at, end + 0.03);
    // breath + chiff
    this.nz(e, { at: at - e.t, dur: d + 0.2, vol: 0.012 * v, color: 'pink', type: 'bandpass', f: Math.min(6000, f * 2), q: 1.2, attack: 0.08, to: g });
    this.nz(e, { at: at - e.t, dur: 0.06, vol: (ocarina ? 0.06 : 0.12) * v, type: 'bandpass', f: Math.min(7000, f * 3), q: 2 });
  }

  /** String section: three detuned bowed saws per note, swelling in slowly,
   *  with a shared ensemble vibrato; spread across the stereo field. */
  protected strings(at: number, f: number, v: number, dur: number, to: AudioNode, pan: number): void {
    const e = this.open('music', 1, { at, to, pan: pan * 0.5 });
    if (!e) return;
    const ctx = this.ctx!;
    const a = clamp(dur * 0.3, 0.12, 1.1);
    const rel = clamp(dur * 0.3, 0.15, 1.2);
    const end = at + dur + rel;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 0.6;
    lp.frequency.setValueAtTime(Math.min(1800, f * 2.5), at);
    lp.frequency.linearRampToValueAtTime(Math.min(3800, f * 4.5), at + a + 0.4);
    const g = ctx.createGain();
    const pk = 0.022 * v;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(pk, at + a);
    g.gain.setValueAtTime(pk, at + dur);
    g.gain.linearRampToValueAtTime(0.0001, end);
    lp.connect(g).connect(e.out);
    e.nodes.push(lp, g);
    const l = ctx.createOscillator();
    l.frequency.value = rand(5, 5.8);
    const lg = ctx.createGain();
    lg.gain.value = 7;
    l.connect(lg);
    e.nodes.push(lg);
    this.run(e, l, at, end + 0.03);
    for (const [det, side] of [[-9, -0.5], [2, 0], [10, 0.5]]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = f;
      o.detune.value = det;
      lg.connect(o.detune);
      const pn = ctx.createStereoPanner();
      pn.pan.value = side;
      o.connect(pn).connect(lp);
      e.nodes.push(pn);
      this.run(e, o, at, end + 0.03);
    }
  }

  /** Cello: a bowed saw through a woody body resonance, a little bow noise,
   *  and vibrato that arrives after the attack. */
  protected cello(at: number, f: number, v: number, dur: number, to: AudioNode, pan: number): void {
    const e = this.open('music', 1, { at, to, pan });
    if (!e) return;
    const ctx = this.ctx!;
    const short = dur < 0.5;
    const a = short ? 0.02 : 0.12;
    const rel = short ? 0.12 : 0.35;
    const end = at + dur + rel;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = Math.min(2200, f * 5);
    const body = ctx.createBiquadFilter();
    body.type = 'peaking';
    body.frequency.value = 280;
    body.Q.value = 1.4;
    body.gain.value = 6;
    const g = ctx.createGain();
    const pk = 0.06 * v;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(pk, at + a);
    g.gain.setValueAtTime(pk * (short ? 0.7 : 0.9), at + dur);
    g.gain.exponentialRampToValueAtTime(0.0001, end);
    lp.connect(body).connect(g).connect(e.out);
    e.nodes.push(lp, body, g);
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.value = f;
    o.connect(lp);
    if (!short) {
      const l = ctx.createOscillator();
      l.frequency.value = rand(4.8, 5.4);
      const lg = ctx.createGain();
      lg.gain.setValueAtTime(0, at);
      lg.gain.linearRampToValueAtTime(0, at + 0.25);
      lg.gain.linearRampToValueAtTime(13, at + 0.8);
      l.connect(lg).connect(o.detune);
      e.nodes.push(lg);
      this.run(e, l, at, end + 0.03);
    }
    this.run(e, o, at, end + 0.03);
    this.nz(e, { at: at - e.t, dur: Math.min(dur, 0.4), vol: 0.008 * v, color: 'pink', type: 'bandpass', f: Math.min(4000, f * 6), q: 1, attack: 0.03 });
  }

  /** Low tom / taiko: a pitched skin thump with a noisy strike. */
  protected tom(at: number, f: number, v: number, to: AudioNode): void {
    const e = this.open('music', 1, { at, to });
    if (!e) return;
    const t = at - e.t;
    this.tn(e, { at: t, dur: 0.45, f: f * 1.9, f1: f, glide: 0.12, vol: 0.34 * v, attack: 0.003 });
    this.nz(e, { at: t, dur: 0.12, vol: 0.18 * v, color: 'brown', type: 'lowpass', f: 700 });
    this.nz(e, { at: t, dur: 0.02, vol: 0.05 * v, type: 'bandpass', f: 1800, q: 1 });
  }

}
