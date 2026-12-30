// Music theory toolkit for the score (pure data, no audio): a seeded PRNG, a
// compact numbered notation for melodies, chord symbols, and a voicer that
// moves every inner part as little as possible from one chord to the next.
//
// Everything is written as if the piece were in C (or its relative modes) and
// transposed afterwards, so a tune reads the same in every key.
//
// Melody notation ("numbered notation"): 1..7 are the notes of the C major
// scale, 0 is a rest.
//   '  ,      octave up / down (1' = C5, 5, = G3; plain digits sit in C4..B4)
//   #  b      accidentals, written before the digit
//   length    plain = one beat, _ = half, = = quarter, t = third of a beat,
//             a dot after any of these = half as long again, each - adds a beat
//   ~         slide into the note from a step below, before any - (guzheng, xiao)
//   |         bar line (checked: every bar must add up to the meter)

/** One written note: beat within its section, length in beats, pitch in C. */
export interface Tone { b: number; d: number; m: number; slide: boolean }
/** A chord lasting `d` beats from beat `b`. */
export interface Harmony { b: number; d: number; sym: string; root: number; bass: number; pcs: number[] }

export type Rng = () => number;

/** Small fast seeded PRNG (mulberry32) so a seed always yields the same piece. */
export function rng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function pick<T>(r: Rng, a: readonly T[]): T { return a[(r() * a.length) | 0]; }
export function mtof(m: number): number { return 440 * Math.pow(2, (m - 69) / 12); }
export const mod12 = (n: number): number => ((n % 12) + 12) % 12;

const MAJOR = [0, 2, 4, 5, 7, 9, 11];

/** Parse a melody line. Throws on a bar that doesn't add up (caught by the
 *  score test, so a typo never ships). */
export function parseMelody(src: string, meter: number): Tone[] {
  const out: Tone[] = [];
  let beat = 0;
  src.split('|').forEach((bar, bi) => {
    const start = beat;
    const text = bar.replace(/\s+/g, '');
    const note = /([#b]?)([0-7])([',]*)([_=t]?)(\.?)(~?)(-*)/y;
    while (note.lastIndex < text.length) {
      const at = note.lastIndex;
      const m = note.exec(text);
      if (!m) throw new Error(`bad note at "${text.slice(at)}" in bar ${bi + 1}: ${bar}`);
      let d = m[4] === '_' ? 0.5 : m[4] === '=' ? 0.25 : m[4] === 't' ? 1 / 3 : 1;
      if (m[5]) d *= 1.5;
      d += m[7].length;
      const deg = +m[2];
      if (deg > 0) {
        let p = 60 + MAJOR[deg - 1] + (m[1] === '#' ? 1 : m[1] === 'b' ? -1 : 0);
        for (const c of m[3]) p += c === "'" ? 12 : -12;
        out.push({ b: beat, d, m: p, slide: !!m[6] });
      }
      beat += d;
    }
    if (bar.trim() && Math.abs(beat - start - meter) > 1e-6) throw new Error(`bar ${bi + 1} is ${beat - start} beats, not ${meter}: ${bar}`);
  });
  return out;
}

const QUALITY: Record<string, number[]> = {
  '': [0, 4, 7], m: [0, 3, 7], 5: [0, 7], 6: [0, 4, 7, 9], m6: [0, 3, 7, 9], 69: [0, 4, 7, 9, 2],
  7: [0, 4, 7, 10], maj7: [0, 4, 7, 11], m7: [0, 3, 7, 10], m7b5: [0, 3, 6, 10], dim: [0, 3, 6], dim7: [0, 3, 6, 9],
  9: [0, 4, 10, 2, 7], maj9: [0, 4, 11, 2, 7], m9: [0, 3, 10, 2, 7], add9: [0, 4, 7, 2], madd9: [0, 3, 7, 2],
  sus2: [0, 2, 7], sus4: [0, 5, 7], '7sus4': [0, 5, 10, 7], '9sus4': [0, 5, 10, 2], 'maj7#11': [0, 4, 11, 6, 7], 'add#11': [0, 4, 7, 6],
  aug: [0, 4, 8], m11: [0, 3, 10, 5, 7],
};
const LETTER: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** Parse a chord line: bars split by |, chords inside a bar share it equally. */
export function parseChords(src: string, meter: number): Harmony[] {
  const out: Harmony[] = [];
  src.split('|').forEach((bar, bi) => {
    const syms = bar.trim().split(/\s+/).filter(Boolean);
    syms.forEach((sym, k) => {
      const m = /^([A-G])([#b]?)([^/]*)(?:\/([A-G])([#b]?))?$/.exec(sym);
      const q = m ? QUALITY[m[3]] : undefined;
      if (!m || !q) throw new Error(`bad chord "${sym}"`);
      const acc = (s: string | undefined): number => (s === '#' ? 1 : s === 'b' ? -1 : 0);
      const root = mod12(LETTER[m[1]] + acc(m[2]));
      out.push({
        b: bi * meter + (k * meter) / syms.length, d: meter / syms.length, sym, root,
        bass: m[4] ? mod12(LETTER[m[4]] + acc(m[5])) : root, pcs: q.map((x) => mod12(root + x)),
      });
    });
  });
  return out;
}

/** Choose `n` pitches for a chord near `center`, moving as little as possible
 *  from `prev`. The bass is played elsewhere, so with too many tones the root
 *  goes first (then the fifth); low close seconds are avoided. */
export function voice(h: Harmony, n: number, center: number, prev: number[] | null): number[] {
  let pcs = [...h.pcs];
  const drop = (pc: number): void => { if (pcs.length > n) pcs = pcs.filter((x) => x !== pc); };
  drop(h.root);
  drop(mod12(h.root + 7));
  if (pcs.length > n) pcs = pcs.slice(0, n);
  const cand: number[] = [];
  for (let m = center - 11; m <= center + 11; m++) if (pcs.includes(mod12(m))) cand.push(m);
  let best: number[] = [];
  let bestCost = Infinity;
  const cur: number[] = [];
  const walk = (from: number): void => {
    if (cur.length === n) {
      let cost = 0;
      const have = new Set(cur.map(mod12));
      cost += (Math.min(pcs.length, n) - have.size) * 14;               // cover the chord
      const mean = cur.reduce((a, b) => a + b, 0) / n;
      cost += Math.abs(mean - center) * (prev ? 0.5 : 1.6);
      for (let i = 1; i < n; i++) {
        const gap = cur[i] - cur[i - 1];
        if (gap === 1) cost += 7;
        if (gap === 2) cost += cur[i] < 60 ? 5 : 1;
        if (gap > 9) cost += (gap - 9) * 1.5;
      }
      if (prev && prev.length === n) {
        for (let i = 0; i < n; i++) cost += Math.abs(cur[i] - prev[i]);
      }
      if (cost < bestCost) { bestCost = cost; best = [...cur]; }
      return;
    }
    for (let i = from; i < cand.length; i++) { cur.push(cand[i]); walk(i + 1); cur.pop(); }
  };
  walk(0);
  return best;
}
