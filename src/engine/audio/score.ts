// Arranger: turns a written piece (chords, tunes and a form) into timed notes.
// A piece is a list of steps; each step plays one written section through a set
// of parts (lead, broken chords, pads, bass, counter-line…). The arranger then
// performs it: phrases breathe, sections slow into their cadences, the tune sits
// a little on top, chords are rolled, and no two notes land quite alike.

import { mod12, parseChords, parseMelody, rng, voice } from './theory';
import type { Harmony, Rng, Tone } from './theory';

export type Inst = 'piano' | 'felt' | 'epiano' | 'bell' | 'celesta' | 'pad' | 'bass' | 'drone'
  | 'harp' | 'musicbox' | 'flute' | 'ocarina' | 'strings' | 'cello' | 'tom'
  | 'guzheng' | 'xiao' | 'dizi' | 'fiddle' | 'pizz' | 'air'          // made from the harp, flute, violin and cello samples
  | 'bangu' | 'daluo' | 'xiaoluo' | 'naobo'                           // and its drum and gongs (m: which stroke)
  | 'zheng' | 'dongxiao' | 'qudi' | 'erhu'                            // the real ones, for the ink landscape alone
  | 'lone' | 'bows' | 'pluck' | 'wine' | 'organ' | 'knock' | 'iron' | 'chain' | 'windbell' // the Inverted City's: one cello (bowed, short bows, plucked), rubbed glasses, a pipe organ; a hand on the cello's body, iron, chains, wind chimes
  | 'kalimba' | 'glass' | 'choir' | 'bowl' | 'horn' | 'shaker' | 'block' | 'frame'
  | 'clarinet' | 'oboe' | 'celli' | 'basses' | 'spic' | 'trem'           // the orchestra: full celli, contrabasses, short bows, tremolo
  | 'brass' | 'chime' | 'tick' | 'anvil' | 'backbell'                    // trombones, tubular bells, a clock's wood, iron, a bell played backwards
  | 'timp' | 'roll' | 'bdrum' | 'gong' | 'swell' | 'bowed';               // timpani (and a roll), bass drum, tam-tam, cymbal swell, bowed cymbal

/** What a note is for, so the desk can thin a piece out or fill it up while it
 *  plays: 0 the bed (pads, bass), 1 motion (broken chords), 2 the tune, 3 colour. */
export type Layer = 0 | 1 | 2 | 3;

/** One scheduled note: time (s from piece start), instrument, MIDI pitch,
 *  velocity 0..1, hold time (s), optional stereo pan, optional slide (the
 *  pitch starts this many semitones off and glides in), and its layer. */
export interface MNote { t: number; i: Inst; m: number; v: number; d: number; p?: number; s?: number; l?: Layer }

export interface Composition {
  id: string;
  name: string;
  notes: MNote[];
  len: number;     // seconds until the last note starts ringing out
  /** where the piece proper begins, past its introduction: a hand-over starts here */
  enter?: number;
  beat: number;    // seconds per beat (the delay line is synced to it)
  bar: number;     // seconds per bar
  tonic: number;   // MIDI tonic (octave 3): stingers and the combat layer play in key
  minor: boolean;  // the piece's third is flat
  coll: number;    // its seven notes, named by the major scale they make (pitch class)
  gain: number;    // level trim, measured so every piece sits equally loud
  /** bar lines (s) with the chord sounding there, for the score checks */
  bars: { t: number; d: number; pcs: number[]; sym: string }[];
}

/** Steps apart on the circle of fifths: how many notes two scales don't share. */
export function fifths(a: number, b: number): number {
  const d = mod12((b - a) * 7);
  return Math.min(d, 12 - d);
}
/** Out of some transpositions, the one whose notes sit closest to another
 *  piece's (`near` = its `coll`), so one can follow the other without a jolt. */
export function closest(options: readonly number[], coll: (k: number) => number, near: number): number {
  let best = options[0], cost = 1e9;
  options.forEach((k, i) => { const c = fifths(coll(k), near) + i * 0.01; if (c < cost) { cost = c; best = k; } });
  return best;
}

/** A written section: chords plus any number of named lines. */
export interface Section { ch: string; [line: string]: string }

/** One pass through a section. */
export interface Step {
  s: string;
  /** bars [from, to) of the section (default: all of it) */
  bars?: [number, number];
  parts: Part[];
  dyn?: number;       // loudness of the pass
  tempo?: number;     // speed of the pass
  rit?: number;       // how much the last bar slows (0..0.4)
  breath?: number;    // seconds of air after the pass
}

export interface PieceDef {
  id: string;
  title: string;
  /** semitones from C (one is picked per playing) */
  keys: number[];
  /** pitch class (in C) that feels like home: 0 major, 9 minor, 2 dorian … */
  home?: number;
  bpm: number;
  meter?: number;
  /** delay-line time in beats (default 0.75) */
  echo?: number;
  sect: Record<string, Section>;
  form: (r: Rng) => Step[];
}

/** What a part sees while it writes its notes. Beats are absolute. */
export interface Desk {
  r: Rng;
  key: number;
  meter: number;
  b0: number;               // beat the pass starts on
  beats: number;            // its length
  from: number;             // first beat of the section being played
  dyn: number;
  sec: Section;
  harm: Harmony[];          // chords of this pass (beats relative to the pass)
  line(name: string): Tone[]; // a tune of this pass (beats relative to the pass)
  mem: Map<string, number[]>; // last voicing per part, so harmony connects across passes
  put(b: number, i: Inst, m: number, v: number, d: number, o?: { p?: number; s?: number; loose?: number; top?: boolean; l?: Layer }): void;
}
export type Part = (d: Desk) => void;

const cache = new WeakMap<Section, { ch?: Harmony[]; lines: Map<string, Tone[]> }>();
function parsed(sec: Section, meter: number): { ch: Harmony[]; lines: Map<string, Tone[]> } {
  let c = cache.get(sec);
  if (!c) { c = { lines: new Map() }; cache.set(sec, c); }
  c.ch ??= parseChords(sec.ch, meter);
  return c as { ch: Harmony[]; lines: Map<string, Tone[]> };
}

const SUSTAINED = new Set<Inst>(['clarinet', 'oboe', 'celli', 'basses', 'trem', 'flute', 'ocarina', 'strings', 'cello', 'xiao', 'dizi', 'fiddle', 'dongxiao', 'qudi', 'erhu', 'horn', 'choir', 'pad', 'air', 'glass', 'lone', 'wine', 'organ']);
const sustained = (i: Inst): boolean => SUSTAINED.has(i);
/** nearest octave of a pitch class to a target */
const near = (pc: number, to: number): number => to + ((mod12(pc - to) + 5) % 12) - 5;

/** How far a tune has to lean forward to sit on top of its accompaniment,
 *  measured per instrument (a struck note fades, a blown one doesn't). */
const FRONT: Partial<Record<Inst, number>> = {
  piano: 1.6, felt: 1.45, epiano: 1.15, celesta: 1.3, musicbox: 1.35, guzheng: 1.75, harp: 1.5, fiddle: 1.9, cello: 1.2,
  clarinet: 0.95, oboe: 0.85, celli: 0.9, xiao: 0.85, horn: 0.78, flute: 0.92, ocarina: 0.88,
};

// ---- parts -------------------------------------------------------------------

interface LeadOpt { line?: string; o?: number; p?: number; harm?: Inst; hv?: number; echo?: Inst; ring?: number; from?: number; to?: number }

/** The tune. `harm` adds a second voice a third to a sixth below from the
 *  chord; `echo` answers the end of each phrase an octave up. */
export const lead = (i: Inst, v: number, o: LeadOpt = {}): Part => (d) => {
  v *= FRONT[i] ?? 1;
  const tones = d.line(o.line ?? 'mel').filter((t) => t.b >= (o.from ?? 0) - 1e-6 && t.b < (o.to ?? 1e9) - 1e-6);
  if (!tones.length) return;
  const mean = tones.reduce((a, t) => a + t.m, 0) / tones.length;
  tones.forEach((t, k) => {
    const strong = Math.abs(t.b % d.meter) < 1e-6 ? 1.06 : t.b % 1 ? 0.92 : 1;
    const vv = v * strong * (1 + (t.m - mean) * 0.012);
    const next = tones[k + 1];
    const gap = next ? next.b - t.b : 99;
    const m = t.m + 12 * (o.o ?? 0) + d.key;
    // struck strings ring on, but a neighbour's step damps them, as a hand would
    const step = !!next && gap < t.d + 0.01 && Math.abs(next.m - t.m) <= 2;
    const len = sustained(i) ? t.d * (gap > t.d + 0.1 ? 0.95 : 1.01) : step && o.ring === undefined ? t.d + 0.12 : t.d * 1.3 + (o.ring ?? 0.6);
    d.put(d.b0 + t.b, i, m, vv, len, { p: o.p ?? (i === 'piano' || i === 'felt' ? -0.2 : 0), s: t.slide ? -2 : undefined, loose: 0.6, top: true, l: 2 });
    if (o.harm && t.d >= 1) {
      const h = chordAt(d.harm, t.b);
      let best = 0;
      for (let x = 3; x <= 9; x++) if (h.pcs.includes(mod12(t.m - x))) { best = x; if (x !== 5) break; }
      if (best) d.put(d.b0 + t.b, o.harm, m - best, (vv / (FRONT[i] ?? 1)) * (o.hv ?? 0.55) * (FRONT[o.harm] ?? 1), len, { p: (o.p ?? 0) - 0.25, l: 2 });
    }
    // answer a phrase end (a long note, or one followed by a rest) from afar
    if (o.echo && (t.d >= 2.5 || gap > t.d + 0.9) && t.b > d.meter) {
      const h = chordAt(d.harm, t.b + Math.min(1, t.d / 2));
      const up = h.pcs.map((pc) => near(pc, t.m + 12)).sort((a, b) => a - b);
      const q = [up[up.length - 1], up[Math.max(0, up.length - 2)]];
      q.forEach((mm, j) => d.put(d.b0 + t.b + Math.min(t.d, 3) * 0.5 + j * 0.5, o.echo!, mm + d.key, (v / (FRONT[i] ?? 1)) * (0.42 - j * 0.1), 2.5, { p: 0.4 - j * 0.7, l: 3 }));
    }
  });
};

const chordAt = (hs: Harmony[], b: number): Harmony => {
  let c = hs[0];
  for (const h of hs) if (h.b <= b + 1e-6) c = h;
  return c;
};

/** Voice a chord for a part, carrying on from the part's previous chord. */
function voiced(d: Desk, id: string, h: Harmony, n: number, center: number): number[] {
  const v = voice(h, n, center - d.key, d.mem.get(id) ?? null);
  d.mem.set(id, v);
  return v.map((m) => m + d.key);
}
function bassOf(d: Desk, h: Harmony, id = 'bass', center = 43): number {
  const prev = d.mem.get(id)?.[0];
  let m = near(h.bass, prev !== undefined ? prev * 0.5 + (center - d.key) * 0.5 : center - d.key) | 0;
  m = near(h.bass, Math.round(m));
  while (m + d.key < 33) m += 12;
  while (m + d.key > 50) m -= 12;
  d.mem.set(id, [m]);
  return m + d.key;
}

interface ArpOpt { n?: number; c?: number; ring?: number; spread?: number; low?: boolean; v0?: number }
/** Broken chords. Pattern: 0 = bass, 1.. = chord tones low to high (past the
 *  last one they climb an octave), . = rest. The pattern spans `span` beats and
 *  restarts with each chord; every note rings to the end of its chord. */
export const arp = (i: Inst, pat: string, span: number, v: number, o: ArpOpt = {}): Part => (d) => {
  const steps = pat.split(' ');
  if (i === 'felt') v *= 0.85;
  const step = span / steps.length;
  const n = o.n ?? 3;
  for (const h of d.harm) {
    const vo = voiced(d, `arp${i}`, h, n, o.c ?? 58);
    const low = bassOf(d, h);
    for (let k = 0; k * step < h.d - 1e-6; k++) {
      const c = steps[k % steps.length];
      if (c === '.') continue;
      const x = +c;
      const m = x === 0 ? low : vo[(x - 1) % n] + 12 * Math.floor((x - 1) / n);
      const at = k * step;
      const accent = x === 0 ? (o.v0 ?? 1.3) : k % 2 ? 0.86 : 1;
      d.put(d.b0 + h.b + at, i, m, v * accent, Math.max(step, h.d - at) + (o.ring ?? 0.4), { p: ((k % steps.length) / steps.length - 0.5) * (o.spread ?? 0.5), l: 1 });
    }
  }
};

/** Sustained chords; notes shared with the next chord are held over. */
export const pad = (i: Inst, v: number, o: { n?: number; c?: number; bass?: boolean; every?: number } = {}): Part => (d) => {
  const n = o.n ?? 3;
  interface Held { m: number; b: number; e: number; p: number }
  let held: Held[] = [];
  const out: Held[] = [];
  for (const h of d.harm) {
    const vo = voiced(d, `pad${i}${o.c ?? 0}`, h, n, o.c ?? 57);
    if (o.bass) vo.push(bassOf(d, h, `padb${i}`, 45));
    const now: Held[] = [];
    vo.forEach((m, j) => {
      const k = held.find((x) => x.m === m && x.e - x.b < d.meter * 3 && Math.abs(x.e - h.b) < 1e-6);
      if (k) { k.e = h.b + h.d; now.push(k); } else { const f = { m, b: h.b, e: h.b + h.d, p: j >= n ? 0 : (j - (n - 1) / 2) * 0.22 }; now.push(f); out.push(f); }
    });
    held = now;
  }
  for (const h of out) d.put(d.b0 + h.b, i, h.m, i === 'strings' ? v * 1.35 : v, h.e - h.b + 0.15, { p: h.p, loose: 0.3 });
};

/** Struck or strummed chords at the given beats of every bar. */
export const block = (i: Inst, beats: number[], v: number, o: { n?: number; c?: number; len?: number; roll?: number } = {}): Part => (d) => {
  const n = o.n ?? 3;
  for (const h of d.harm) {
    const vo = voiced(d, `blk${i}`, h, n, o.c ?? 60);
    for (let bar = Math.floor(h.b / d.meter) * d.meter; bar < h.b + h.d; bar += d.meter) {
      beats.forEach((bt, k) => {
        const b = bar + bt;
        if (b < h.b - 1e-6 || b >= h.b + h.d - 1e-6) return;
        vo.forEach((m, j) => d.put(d.b0 + b + j * (o.roll ?? 0.03), i, m, v * (k ? 0.85 : 1), o.len ?? h.b + h.d - b, { p: (j - n / 2) * 0.12, l: 1 }));
      });
    }
  }
};

/** Bass notes: one per chord, or root and fifth at given beats. */
export const bass = (i: Inst, v: number, o: { fifth?: number; c?: number; len?: number } = {}): Part => (d) => {
  for (const h of d.harm) {
    const m = bassOf(d, h, `b${i}`, o.c ?? 43);
    d.put(d.b0 + h.b, i, m, v, (o.fifth && h.d > o.fifth ? o.fifth : h.d) * (o.len ?? 1), { p: 0 });
    if (o.fifth && h.d > o.fifth) {
      const f = h.pcs.includes(mod12(h.root + 7)) ? near(h.root + 7, m - d.key + 2) + d.key : m;
      d.put(d.b0 + h.b + o.fifth, i, f, v * 0.75, (h.d - o.fifth) * (o.len ?? 1), { p: 0 });
    }
  }
};

/** A quiet inner line drawn from the chords' thirds and sevenths, one long
 *  note each, moving by the smallest step it can. */
export const guide = (i: Inst, v: number, c = 53, p = -0.2): Part => (d) => {
  for (const h of d.harm) {
    const want = [h.pcs[1], h.pcs[3] ?? h.pcs[2] ?? h.pcs[0]];
    const prev = d.mem.get(`g${i}`)?.[0];
    let best = 0, cost = 1e9;
    for (const pc of want) {
      const m = near(pc, Math.round(prev ?? c - d.key));
      const x = Math.abs(m - (prev ?? c - d.key)) + Math.abs(m - (c - d.key)) * 0.4 + (m === prev ? 0.8 : 0);
      if (x < cost) { cost = x; best = m; }
    }
    d.mem.set(`g${i}`, [best]);
    d.put(d.b0 + h.b, i, best + d.key, v, h.d * 0.98, { p, loose: 0.4 });
  }
};

/** A held low note (and optional fifth) under the whole pass. */
export const drone = (pc: number, v: number, o: { fifth?: boolean; i?: Inst; c?: number } = {}): Part => (d) => {
  const m = near(pc, (o.c ?? 40) - d.key) + d.key;
  d.put(d.b0, o.i ?? 'drone', m, v, d.beats + 2, { loose: 0 });
  if (o.fifth) d.put(d.b0, o.i ?? 'drone', m + 7, v * 0.5, d.beats + 2, { loose: 0 });
};

/** Percussion pattern, one character per slot of the bar: x loud, o soft, . rest. */
export const beat = (i: Inst, m: number, pat: string, v: number, p = 0): Part => (d) => {
  const slot = d.meter / pat.length;
  for (let b = 0; b < d.beats - 1e-6; b += d.meter) {
    [...pat].forEach((c, k) => {
      if (c === '.') return;
      if (c === 'o' && d.r() < 0.12) return;
      d.put(d.b0 + b + k * slot, i, m, v * (c === 'x' ? 1 : 0.55), 0.4, { p, l: 3 });
    });
  }
};

/** Something struck or swelling at given beats of the pass (negative = before
 *  it): a gong, a cymbal, a timpani roll into the next section. Without a pitch
 *  it speaks at the bass note of the moment. */
export const strike = (i: Inst, beats: number[], v: number, d = 4, m = 0, p = 0): Part => (d2) => {
  for (const b of beats) {
    let pitch = m;
    if (!pitch) { const h = chordAt(d2.harm, Math.max(0, b)); pitch = near(h.root, 50 - d2.key) + d2.key; }
    d2.put(Math.max(0, d2.b0 + b), i, pitch, v, d, { p, l: 3 });
  }
};

/** Occasional high chord tones, like light catching on something. */
export const glints = (i: Inst, v: number, chance: number, c = 84): Part => (d) => {
  for (const h of d.harm) for (let b = 0; b < h.d; b++) {
    if (d.r() > chance) continue;
    const pc = h.pcs[(d.r() * h.pcs.length) | 0];
    d.put(d.b0 + h.b + b + (d.r() < 0.4 ? 0.5 : 0), i, near(pc, c - d.key) + d.key, v * (0.7 + d.r() * 0.5), 3, { p: d.r() * 1.2 - 0.6, l: 3 });
  }
};

/** A run up (or down) the pentatonic into the first beat: a guzheng sweep. */
export const sweep = (i: Inst, v: number, bars: number[], down = false, lo = 55, span = 14): Part => (d) => {
  const PENTA = [0, 2, 4, 7, 9];
  for (const bar of bars) {
    const seq: number[] = [];
    for (let m = lo; m < lo + span + 10; m++) if (PENTA.includes(mod12(m))) seq.push(m);
    if (down) seq.reverse();
    const n = seq.length;
    seq.forEach((m, k) => {
      const x = k / n;
      d.put(d.b0 + bar * d.meter - (down ? 0 : 1.1) + 1.05 * Math.pow(x, 0.8), i, m + d.key, v * (0.45 + 0.55 * (down ? 1 - x : x)), 2.5, { p: (x - 0.5) * 0.9, loose: 0.3, l: 1 });
    });
  }
};

/** A closing chord, rolled and left to ring. */
export const close = (i: Inst, sym: string, v: number, o: { top?: Inst; n?: number } = {}): Part => (d) => {
  const h = parseChords(sym, d.meter)[0];
  const at = d.b0 + d.beats;
  d.put(at, i, bassOf(d, h), v, 8, {});
  const vo = voice(h, o.n ?? 4, 62 - d.key, null).map((m) => m + d.key);
  vo.forEach((m, k) => d.put(at + 0.12 + k * 0.13, i, m, v * 0.72, 8, { p: (k - 1.5) * 0.15 }));
  if (o.top) d.put(at + 1.4, o.top, near(h.pcs[h.pcs.length > 3 ? 3 : 2], 86 - d.key) + d.key, v * 0.5, 5, { p: 0.35 });
};

// ---- performance -------------------------------------------------------------

/** Play a written piece through. Same seed, same performance. */
export function perform(def: PieceDef, seed: number, opts: { slow?: number; soft?: number; near?: number } = {}): Composition {
  const r = rng(seed);
  const meter = def.meter ?? 4;
  // following another piece, it is transposed to share as many notes as it can
  let key = def.keys[(r() * def.keys.length) | 0];
  if (opts.near !== undefined) key = closest([key, ...def.keys.filter((k) => k !== key), ...def.keys.flatMap((k) => [k - 1, k + 1, k - 2, k + 2])], mod12, opts.near);
  const steps = def.form(r);
  const beatSec = 60 / (def.bpm * (opts.slow ?? 1) * (0.98 + r() * 0.04));

  // tempo map: seconds at every quarter of a beat
  const Q = 4;
  const at: number[] = [0];
  const bars: Composition['bars'] = [];
  interface Raw { b: number; d: number; i: Inst; m: number; v: number; p?: number; s?: number; loose: number; top: boolean; l: Layer }
  const raw: Raw[] = [];
  const mem = new Map<string, number[]>();
  const gauss = (): number => (r() + r() + r() - 1.5) / 1.5;
  let b0 = 0, intro = 0;
  steps.forEach((st, si) => {
    if (si === 1) intro = b0;
    const sec = def.sect[st.s];
    const p = parsed(sec, meter);
    const total = Math.round(p.ch.reduce((m, h) => Math.max(m, h.b + h.d), 0));
    const from = (st.bars?.[0] ?? 0) * meter, to = Math.min(total, (st.bars?.[1] ?? 1e3) * meter);
    const beats = to - from;
    const harm = p.ch.filter((h) => h.b >= from - 1e-6 && h.b < to - 1e-6).map((h) => ({ ...h, b: h.b - from }));
    const last = si === steps.length - 1;
    const rit = st.rit ?? (last ? 0.22 : 0.05);
    const dyn = st.dyn ?? 1;
    for (let q = 1; q <= beats * Q; q++) {
      const b = q / Q;
      const phrase = (b % (meter * 4)) / (meter * 4);
      let f = (st.tempo ?? 1) * (1 + 0.022 * Math.sin(phrase * Math.PI * 1.15 - 0.1)); // push into the phrase, relax out of it
      const left = beats - b;
      if (left < meter) f *= 1 - rit * (1 - left / meter);
      at.push(at[at.length - 1] + beatSec / f / Q);
    }
    if (st.breath) at[at.length - 1] += st.breath;
    const desk: Desk = {
      r, key, meter, b0, beats, from, dyn, sec, harm, mem,
      line: (name) => {
        if (sec[name] === undefined) throw new Error(`${def.id}: section ${st.s} has no line "${name}"`);
        let l = p.lines.get(name);
        if (!l) { l = parseMelody(sec[name], meter); p.lines.set(name, l); }
        return l.filter((t) => t.b >= from - 1e-6 && t.b < to - 1e-6).map((t) => ({ ...t, b: t.b - from }));
      },
      put: (b, i, m, v, d, o = {}) => {
        const phrase = ((b - b0) % (meter * 4)) / (meter * 4);
        const arc = 0.93 + 0.12 * Math.sin(Math.PI * Math.min(1, Math.max(0, phrase * 1.1)));
        raw.push({ b, d, i, m, v: v * dyn * arc * (1 + 0.07 * gauss()), p: o.p, s: o.s, loose: o.loose ?? 1, top: !!o.top, l: o.l ?? 0 });
      },
    };
    for (const part of st.parts) part(desk);
    for (const h of harm) bars.push({ t: b0 + h.b, d: h.d, pcs: h.pcs.map((x) => mod12(x + key)), sym: h.sym });
    b0 += beats;
  });
  const sec = (b: number): number => {
    const x = Math.max(0, b) * Q;
    const i = Math.floor(x);
    if (i >= at.length - 1) return at[at.length - 1] + ((x - at.length + 1) / Q) * beatSec * 1.25;
    return at[i] + (at[i + 1] - at[i]) * (x - i);
  };
  // the layers are voiced one by one, so an inner part can land a semitone from
  // its neighbour (or crowd the bass): give way to the tune, then to whoever
  // spoke first, by moving to another chord tone or resting
  raw.sort((a, b) => a.b - b.b || +b.top - +a.top);
  const RING: Partial<Record<Inst, number>> = { harp: 2.5, guzheng: 2.5, piano: 3, felt: 3, epiano: 3, kalimba: 1, musicbox: 1.5, celesta: 1.5, pizz: 0.2 };
  const endOf = (n: Raw): number => n.b + Math.min(n.d, RING[n.i] ?? 1e3);
  const rubs = (m: number, n: Raw, other: Raw): boolean => {
    const gap = Math.abs(m - other.m);
    if (gap !== 1 && !(gap === 2 && m < 52 && other.m < 52)) return false;
    return Math.min(endOf(n), endOf(other)) - Math.max(n.b, other.b) > 0.6;
  };
  const DRY = new Set<Inst>(['shaker', 'block', 'frame', 'tom', 'drone', 'bowl', 'bass', 'timp', 'roll', 'bdrum', 'gong', 'swell', 'bowed']);
  const kept: Raw[] = [];
  let bi = 0;
  for (let k = 0; k < raw.length; k++) {
    const n = raw[k];
    if (n.top || DRY.has(n.i)) { kept.push(n); continue; }
    const near: Raw[] = [];
    for (let j = kept.length - 1; j >= 0 && kept[j].b > n.b - meter * 3; j--) if (!DRY.has(kept[j].i) || kept[j].i === 'bass') near.push(kept[j]);
    for (let j = k + 1; j < raw.length && raw[j].b < endOf(n); j++) if (raw[j].top) near.push(raw[j]);
    if (near.some((o) => rubs(n.m, n, o))) {
      while (bi + 1 < bars.length && bars[bi + 1].t <= n.b + 1e-6) bi++;
      let to = 0;
      for (const x of [2, 3, -2, -3, 4, 5, -4, -5]) {
        const m = n.m + x;
        if (bars[bi].pcs.includes(mod12(m)) && !near.some((o) => rubs(m, n, o) || (o.m === m && Math.abs(o.b - n.b) < 0.1))) { to = x; break; }
      }
      if (!to) continue;
      n.m += to;
    }
    kept.push(n);
  }
  const notes: MNote[] = kept.map((n) => {
    const t = Math.max(0, sec(n.b) + 0.014 * n.loose * gauss());
    return { t, i: n.i, m: n.m, v: Math.max(0.02, Math.min(1, n.v * (opts.soft ?? 1))), d: Math.max(0.05, sec(n.b + n.d) - sec(n.b)), p: n.p, s: n.s, l: n.l };
  });
  notes.sort((a, b) => a.t - b.t);
  const home = mod12((def.home ?? 0) + key);
  return {
    id: def.id, name: def.title, notes, len: sec(b0) + 2, enter: sec(intro), bar: beatSec * meter, beat: beatSec * ((def.echo ?? 0.75) / 0.75), tonic: 48 + home, minor: [9, 2, 4, 11].includes(def.home ?? 0), coll: mod12(key), gain: 1,
    bars: bars.map((x) => ({ ...x, t: sec(x.t), d: sec(x.t + x.d) - sec(x.t) })),
  };
}
