// Short musical cues: a place reached, a night survived, an advancement. Most
// are cut from the home motif, so the score keeps answering itself.

import { mod12, pick, rng } from './theory';
import type { Composition, Inst, MNote } from './score';

export type StingerKind = 'village' | 'peak' | 'cave' | 'sunrise' | 'nightfall' | 'nether' | 'discover'
  | 'eastern' | 'crystal' | 'frost' | 'sea' | 'survived' | 'advancement' | 'death';

const MAJ = [0, 2, 4, 5, 7, 9, 11], MIN = [0, 2, 3, 5, 7, 8, 10], LYD = [0, 2, 4, 6, 7, 9, 11], PENT = [0, 2, 4, 7, 9];

/** A cue in `tonic` when a piece is sounding, so it sits inside the music. */
export function stinger(kind: StingerKind, seed: number, tonic?: number): Composition {
  const r = rng(seed);
  const k = tonic ?? 53 + ((r() * 6) | 0);
  const deg = (sc: number[], d: number): number => k + sc[((d % sc.length) + sc.length) % sc.length] + 12 * Math.floor(d / sc.length);
  const notes: MNote[] = [];
  const n = (t: number, i: Inst, m: number, v: number, d: number, p?: number, s?: number): void => { notes.push({ t, i, m, v, d, p, s }); };
  const chord = (i: Inst, sc: number[], ds: number[], v: number, d: number, at = 0, o = 0): void => ds.forEach((x, j) => n(at, i, deg(sc, x) + o, v, d, (j - 1) * 0.15));
  switch (kind) {
    case 'village':
      [0, 2, 4, 7, 9, 11].forEach((d, i) => n(i * 0.075, 'harp', deg(MAJ, d), 0.38, 3, -0.3 + i * 0.1));
      chord('pad', MAJ, [0, 2, 4], 0.32, 5);
      [[4, 0.9, 0.5], [5, 1.4, 0.35], [7, 1.75, 1.7]].forEach(([d, t, l]) => n(t, 'flute', deg(MAJ, d) + 12, 0.4, l));
      break;
    case 'peak':
      chord('strings', LYD, [0, 4, 7, 9], 0.34, 5.5, 0, 0);
      n(0, 'bass', k - 12, 0.4, 5); n(0, 'swell', 60, 0.1, 6); n(0.4, 'horn', k, 0.26, 1.2, 0.2); n(1.6, 'horn', deg(LYD, 4), 0.3, 3.4, 0.2);
      [[2, 1], [4, 1.6], [7, 2.2], [10, 3.1]].forEach(([d, t], i) => n(t, 'bell', deg(LYD, d) + 12, 0.16, 4, (i - 1.5) * 0.35));
      break;
    case 'cave':
      n(0, 'cello', k - 12, 0.36, 3.4); n(0, 'basses', k - 24, 0.26, 4.5); n(0.2, 'gong', k, 0.1, 6, 0.3); n(0.3, 'air', k, 0.3, 5); n(0.3, 'air', deg(MIN, 1) + 12, 0.14, 5);
      n(1.6, 'bowl', deg(MIN, 4), 0.28, 8, -0.4); n(2.9, 'felt', deg(MIN, 9), 0.26, 5, 0.4);
      break;
    case 'sunrise':
      // the home motif over an opening chord
      chord('strings', MAJ, [0, 4, 9], 0.27, 6);
      [[2, 0.3, 1], [4, 1, 1], [7, 1.7, 1.7], [6, 3.3, 0.5], [4, 3.65, 0.5], [5, 4, 2.2]].forEach(([d, t, l]) => n(t, 'flute', deg(MAJ, d) + 12, 0.36, l));
      [0, 2, 4, 7, 9].forEach((d, i) => n(1.7 + i * 0.13, 'harp', deg(MAJ, d) + 12, 0.24, 3, -0.4 + i * 0.2));
      n(0, 'bass', k - 12, 0.32, 5.5);
      break;
    case 'nightfall':
      [[9, 0], [7, 0.75], [4, 1.5], [2, 2.5]].forEach(([d, t]) => n(t, 'piano', deg(MIN, d) + 12, 0.34, 4));
      chord('pad', MIN, [0, 2, 4], 0.36, 6, 0, 0); n(0, 'cello', k - 12, 0.28, 4.5);
      break;
    case 'nether':
      n(0, 'basses', k - 24, 0.4, 5); n(0, 'gong', k, 0.24, 7); n(0, 'bdrum', 36, 0.5, 2); n(0.5, 'cello', k - 11, 0.4, 3.4); n(0.2, 'choir', k, 0.26, 5); n(0.2, 'choir', k + 1 + 12, 0.12, 5); n(2.6, 'bell', k + 18, 0.13, 4, 0.4);
      break;
    case 'eastern':
      [0, 1, 2, 3, 4, 5, 6, 7].forEach((d, i) => n(Math.pow(i / 8, 0.8) * 1, 'guzheng', deg(PENT, d), 0.2 + i * 0.022, 2.6, -0.4 + i * 0.1));
      n(1.15, 'xiao', deg(PENT, 6), 0.4, 1.3, 0, -2); n(2.5, 'xiao', deg(PENT, 7), 0.34, 0.45); n(2.95, 'xiao', deg(PENT, 5), 0.36, 2.2);
      break;
    case 'crystal':
      chord('glass', LYD, [0, 4, 8], 0.34, 5.5);
      [2, 4, 7, 10, 13].forEach((d, i) => n(0.4 + i * 0.32, 'celesta', deg(LYD, d) + 12, 0.24 - i * 0.02, 3, -0.5 + i * 0.25));
      break;
    case 'frost':
      chord('strings', MAJ, [2, 4, 7], 0.2, 5, 0, 12);
      [[7, 0.2], [4, 0.75], [2, 1.3], [8, 2.2]].forEach(([d, t], i) => n(t, 'musicbox', deg(MAJ, d) + 24, 0.3, 2, (i - 1.5) * 0.3));
      break;
    case 'sea':
      [0, 2, 4, 7, 4, 2].forEach((d, i) => n(i * 0.3, 'harp', deg(MAJ, d), 0.32, 3, -0.3 + i * 0.12));
      chord('strings', MAJ, [0, 4, 9], 0.25, 5.5); n(1.8, 'horn', deg(MAJ, 4), 0.3, 1.1); n(2.95, 'horn', deg(MAJ, 7), 0.32, 2.4);
      break;
    case 'survived': {
      // home, whole, for once: the night is over
      chord('strings', MAJ, [0, 2, 4, 7], 0.27, 3.4); chord('strings', MAJ, [-2, 0, 3, 5], 0.27, 5, 3.4);
      n(0, 'bass', k - 12, 0.4, 3.3); n(3.4, 'bass', deg(MAJ, 3) - 12, 0.4, 4.5);
      [[2, 0.1], [4, 0.75], [7, 1.4], [6, 3.0], [4, 3.3], [5, 3.6]].forEach(([d, t]) => n(t, 'piano', deg(MAJ, d) + 12, 0.42, 3));
      [0, 2, 4, 7, 9, 11].forEach((d, i) => n(1.4 + i * 0.11, 'harp', deg(MAJ, d), 0.26, 3, -0.4 + i * 0.16));
      break;
    }
    case 'advancement':
      // the motif's rise, quick and bright, landing on the sixth
      [[2, 0], [4, 0.13], [7, 0.26], [9, 0.46]].forEach(([d, t], i) => { n(t, 'celesta', deg(MAJ, d) + 12, 0.34 - i * 0.02, 2.4, -0.25 + i * 0.16); n(t, 'harp', deg(MAJ, d), 0.36, 2.5, 0.25 - i * 0.16); });
      chord('strings', MAJ, [0, 4, 7], 0.24, 2.4, 0.3);
      break;
    case 'death':
      // the motif upside down
      [[7, 0], [4, 0.9], [2, 1.8], [1, 3.1]].forEach(([d, t]) => n(t, 'felt', deg(MIN, d) + 12, 0.36, 5));
      n(0, 'cello', k - 12, 0.34, 5); chord('air', MIN, [0, 2, 4], 0.28, 6.5);
      break;
    default:
      // somewhere new: a question the landscape answers later
      chord('strings', MAJ, [0, 4, 9], 0.25, 4.5);
      [[2, 0.2], [4, 0.5], [7, 0.8], pick(r, [[9, 1.4], [8, 1.4], [11, 1.4]])].forEach(([d, t], i) => n(t, i % 2 ? 'celesta' : 'harp', deg(MAJ, d) + 12, 0.3, 3, -0.3 + i * 0.2));
  }
  notes.sort((a, b) => a.t - b.t);
  const len = notes.reduce((m, x) => Math.max(m, x.t + Math.min(x.d, 4)), 0);
  const dark = kind === 'nightfall' || kind === 'cave' || kind === 'death' || kind === 'nether';
  return { id: `sting:${kind}`, name: `stinger:${kind}`, notes, len, beat: 0.42, bar: 1.7, tonic: 48 + mod12(k), minor: dark, coll: mod12(k + (dark ? 3 : 0)), gain: 1, bars: [] };
}

/** A few notes for the long silences between pieces: a scrap of a tune half
 *  remembered, over one soft chord. */
export function fragment(dark: boolean, seed: number, voices: readonly Inst[]): Composition {
  const r = rng(seed);
  const sc = dark ? MIN : MAJ;
  const k = 53 + ((r() * 7) | 0);
  const deg = (d: number): number => k + sc[((d % 7) + 7) % 7] + 12 * Math.floor(d / 7);
  const root = pick(r, [0, 3, 5]);
  const beat = 60 / (52 + r() * 10);
  const notes: MNote[] = [];
  for (const d of [root, root + 2, root + 4]) notes.push({ t: 0, i: dark ? 'pad' : pick(r, ['pad', 'air'] as const), m: deg(d), v: 0.3, d: beat * 8 });
  const cell = pick(r, [[2, 4, 7], [7, 6, 4], [4, 7, 6], [2, 4, 7, 6, 4, 5], [7, 4]]);
  const i = pick(r, voices);
  let t = beat;
  cell.forEach((d, j) => {
    const quick = cell.length > 4 && j > 2 && j < 5;
    notes.push({ t: t + r() * 0.03, i, m: deg(d + (root ? root - (root === 5 ? 7 : 0) : 0)) + 12, v: 0.32 - j * 0.02, d: 3.2, p: -0.3 + j * 0.15 });
    t += beat * (quick ? 0.5 : 1);
  });
  return { id: 'fragment', name: 'fragment', notes, len: t + beat * 4, beat, bar: beat * 4, tonic: 48 + mod12(k), minor: dark, coll: mod12(k + (dark ? 3 : 0)), gain: 1, bars: [] };
}
