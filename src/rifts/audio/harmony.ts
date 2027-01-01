// The harmony all rift themes share, so that the last fight can play the four
// tunes on top of each other. Any new theme has to keep to it.
//
//   bars   1    2      3   4   5    6    7      8
//          Dm7  Fmaj7  C   G   Dm7  Am7  Fmaj7  Gsus4 G
//
// - One chord a bar, eight bars round, whatever the tempo or the metre: laid on
//   top of each other the tunes agree bar for bar, so a waltz bar becomes a bar.
// - White keys only, home on D (D dorian). The loop never quite lands: G hangs,
//   and only a victory goes on from it to D major (endings, not themes).
// - Notes longer than a beat on C D E G A. These five sit on every chord
//   here, and two tunes that hold to them never rub by a semitone. B and F are
//   for passing. A five-note tune (the ink scroll) can be nothing but the five.
// - The scale is its own mirror image around D: turned upside down (m -> 2 D - m)
//   D stays, C and E change places, so do A and G, B and F. Everything written
//   here stays in the scale and on the chords when it is flipped.
// - A waltz keeps to the five on every beat: one of its beats is longer than one
//   of the others' (inBars() lays it over them).
// - Leave tunes some air at bars 2, 4 and 8 (a held note): others answer there.

import { mod12, parseChords, parseMelody, voice } from '../../engine/audio/theory';
import type { Bar } from '../../engine/audio/Layers';
import type { Inst } from '../../engine/audio/score';

/** D3: the tonic everything is written over */
export const HOME = 50;
export const CHORDS = parseChords('Dm7 | Fmaj7 | C | G | Dm7 | Am7 | Fmaj7 | Gsus4 G', 4);

/** The chord sounding `beat` beats into bar `n` of the round. */
export const chordAt = (n: number, beat = 0): typeof CHORDS[number] => {
  const b = (((n % 8) + 8) % 8) * 4 + beat;
  let c = CHORDS[0];
  for (const x of CHORDS) if (x.b <= b + 1e-6) c = x;
  return c;
};
/** A chord's root at or just above `low`. */
export const rootOver = (n: number, low: number): number => low + mod12(chordAt(n).root - low);
/** The notes of bar n's chord within a range, low to high. */
export const chordNotes = (n: number, low: number, high: number): number[] => {
  const pcs = chordAt(n).pcs, out: number[] = [];
  for (let m = low; m <= high; m++) if (pcs.includes(mod12(m))) out.push(m);
  return out;
};
/** Close voicings around a pitch, led smoothly round the loop. */
export const voicings = (n: number, centre: number): number[][] => {
  const out: number[][] = [];
  for (const c of CHORDS) out.push(voice(c, n, centre, out[out.length - 1] ?? null));
  return out;
};

/** A tune in bars, in numbered notation (theory.ts): 2 is D4. */
export type Tune = { at: number; d: number; m: number; slide?: boolean }[][];
export function tune(src: string, meter = 4): Tune {
  const bars: Tune = src.split('|').map(() => []);
  for (const t of parseMelody(src, meter)) {
    const k = Math.floor(t.b / meter + 1e-6);
    bars[k].push({ at: t.b - k * meter, d: t.d, m: t.m, slide: t.slide });
  }
  return bars;
}

/** The five notes that sit on every chord of the round. */
export const FIVE = [0, 2, 4, 7, 9];
/** The chord's notes that are among the five. */
export const fiveNotes = (n: number, low: number, high: number): number[] => chordNotes(n, low, high).filter((m) => FIVE.includes(mod12(m)));

/** A tune written `from` beats to the bar, in bars of `to`. */
export const inBars = (t: Tune, from: number, to: number): Tune =>
  t.map((bar) => bar.map((x) => ({ ...x, at: (x.at * to) / from, d: (x.d * to) / from })));

/** A tune at half its speed: each bar fills two. */
export function broad(t: Tune, meter = 4): Tune {
  const out: Tune = t.flatMap(() => [[], []]);
  t.forEach((bar, n) => bar.forEach((x) => { const at = x.at * 2, k = at < meter - 1e-6 ? 0 : 1; out[n * 2 + k].push({ ...x, at: at - k * meter, d: x.d * 2 }); }));
  return out;
}

/** The mirror hangs between the two cities, at D5: what one sings at D4 the
 *  other sings at D6, and up is down. */
export const MIRROR = 148;

/** Play one bar of a tune, straight or in the mirror. */
export function sing(b: Bar, t: Tune, bar: number, i: Inst, v: number, o: { flip?: boolean; oct?: number; pan?: number; legato?: number; /** the bar read from its end */ back?: boolean; /** some of its notes only */ only?(k: number): boolean } = {}): void {
  const up = b.tonic - HOME;
  let k = 0;
  for (const x of t[bar] ?? []) {
    if (o.only && !o.only(k++)) continue;
    // higher and longer notes lean out of the line a little
    const m = o.flip ? MIRROR - x.m : x.m, lean = 0.9 + 0.1 * Math.min(1, x.d / 2) + (x.at === 0 ? 0.05 : 0);
    b.put(o.back ? Math.max(0, b.meter - x.at - x.d) : x.at, i, m + up + (o.oct ?? 0) * 12, v * lean, x.d * (o.legato ?? 0.97), o.pan, x.slide ? -2 : undefined);
  }
}

/** How a walk goes on for as long as you like: two bars to arrive, then the tune
 *  (sixteen bars), air (eight), the tune in thinner clothes, air. */
export const part = (n: number): { sing: 0 | 1 | 2; bar: number; chord: number } => {
  if (n >= 0 && n < 2) return { sing: 0, bar: 0, chord: 0 };
  const k = (((n - 2) % 48) + 48) % 48;
  return { sing: k < 16 ? 1 : k < 24 ? 0 : k < 40 ? 2 : 0, bar: k < 16 ? k : k < 24 ? k - 16 : k < 40 ? k - 24 : k - 40, chord: k % 8 };
};
