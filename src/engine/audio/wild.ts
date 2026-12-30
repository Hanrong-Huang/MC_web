// Pieces that are grown rather than written: the caves and the Nether. No beat
// to speak of; slow harmony over low drones, single tones left to hang, and now
// and then a broken piece of the home motif that never finds its last note.

import { mod12, pick, rng } from './theory';
import type { Rng } from './theory';
import { closest } from './score';
import type { Composition, Inst, Layer, MNote } from './score';

const SCALES: Record<string, number[]> = {
  aeolian: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10], phrygian: [0, 1, 3, 5, 7, 8, 10],
  hijaz: [0, 1, 4, 5, 7, 8, 10], locrian: [0, 1, 3, 5, 6, 8, 10], lydian: [0, 2, 4, 6, 7, 9, 11],
};

/** the major scale each mode borrows its notes from, in semitones above the tonic */
const PARENT: Record<string, number> = { aeolian: 3, dorian: 10, phrygian: 8, hijaz: 8, locrian: 1, lydian: 7 };

interface Field {
  r: Rng; tonic: number; sc: number[]; coll: number; notes: MNote[]; bars: Composition['bars'];
  deg(d: number): number;
  put(t: number, i: Inst, m: number, v: number, d: number, p?: number, s?: number): void;
  /** the layer the next notes belong to */
  on(l: Layer): void;
}
function field(seed: number, scale: string, lo: number, hi: number, near?: number): Field {
  const r = rng(seed);
  let tonic = lo + ((r() * (hi - lo + 1)) | 0);
  const coll = (k: number): number => mod12(k + PARENT[scale]);
  if (near !== undefined) tonic = closest([tonic, ...Array.from({ length: hi - lo + 3 }, (_, i) => lo - 1 + i)], coll, near);
  let layer: Layer = 0;
  const sc = SCALES[scale];
  const notes: MNote[] = [];
  return {
    r, tonic, sc, coll: coll(tonic), notes, bars: [],
    on: (l) => { layer = l; },
    deg: (d) => tonic + sc[((d % 7) + 7) % 7] + 12 * Math.floor(d / 7),
    put: (t, i, m, v, d, p, s) => { notes.push({ t: Math.max(0, t), i, m, v: Math.min(1, v * (0.9 + r() * 0.2)), d, p, s, l: layer }); },
  };
}
const done = (f: Field, id: string, name: string, len: number, beat: number): Composition => {
  f.notes.sort((a, b) => a.t - b.t);
  return { id, name, notes: f.notes, len, beat, bar: beat * 4, tonic: 48 + mod12(f.tonic), minor: f.sc[2] === 3, coll: f.coll, gain: 1, bars: f.bars };
};
const wide = (r: Rng, w = 0.8): number => (r() * 2 - 1) * w;

/** Caves. `depth` 0 = just inside, 1 = near bedrock: darker mode, lower pads,
 *  longer silences. */
export function caveMusic(seed: number, depth: number, near?: number): Composition {
  const deep = depth > 0.55;
  const f = field(seed, deep ? 'phrygian' : rng(seed ^ 7)() < 0.6 ? 'aeolian' : 'dorian', 48, 53, near); // C3..F3
  const { r, put, deg, on } = f;
  const span = 13;                                  // seconds per harmony
  const roots = pick(r, deep ? [[0, 1, 0, 5, 1, 0], [0, 3, 1, 0, 6, 0]] : [[0, 5, 3, 0, 6, 0], [0, 3, 5, 2, 6, 0], [0, 6, 3, 5, 4, 0]]);
  const len = roots.length * span * 2;
  put(0, 'drone', f.tonic - 12, deep ? 0.2 : 0.17, len + 4);
  let quoted = false;
  for (let k = 0; k < roots.length * 2; k++) {
    const t = k * span;
    const root = roots[k >> 1];
    const tones = [root, root + 2, root + 4, root + 6];
    f.bars.push({ t, d: span, pcs: tones.map((d) => mod12(deg(d))), sym: `deg${root}` });
    on(0);
    if (k % 2 === 0) {
      // a pad that arrives late and leaves early: the rock itself breathing
      const i: Inst = deep ? 'air' : pick(r, ['air', 'choir', 'choir', 'pad']);
      for (const d of [root, root + 4]) put(t + 0.5 + r() * 2, i, deg(d) - (deep ? 0 : 0), 0.34, span * 1.55, wide(r, 0.3));
      put(t + 4 + r() * 2, i, deg(root + (deep ? 1 : 2)) + 12, 0.17, span * 1.1, wide(r, 0.5));
      // contrabasses under it, felt more than heard
      put(t + 1.5 + r(), 'basses', deg(root) - (deg(root) > 54 ? 24 : 12), deep ? 0.26 : 0.19, span * 1.3, 0.1);
    }
    on(3);
    // metal: a bowed edge, or a gong nobody struck
    if (k % 4 === (deep ? 1 : 3) && r() < (deep ? 0.8 : 0.45)) put(t + r() * 5, r() < 0.65 ? 'bowed' : 'gong', deg(root + (r() < 0.5 ? 7 : 11)), deep ? 0.13 : 0.08, 7, wide(r, 0.7));
    // a bowl, somewhere
    if (r() < 0.7) put(t + 2 + r() * 5, 'bowl', deg(pick(r, tones)) - (r() < 0.3 ? 12 : 0), 0.3, 11, wide(r, 0.6));
    on(2);
    // stones into still water: one tone, sometimes answered
    const n = r() < 0.35 ? 0 : r() < 0.75 ? 1 : 2;
    for (let q = 0; q < n; q++) {
      const at = t + 3 + r() * (span - 6);
      const d = pick(r, tones) + 7;
      const i: Inst = pick(r, ['felt', 'felt', 'bell', 'harp']);
      put(at, i, deg(d) + (i === 'bell' ? 12 : 0), i === 'bell' ? 0.13 : 0.34, 6, wide(r));
      if (r() < 0.55) put(at + 0.9 + r() * 0.8, i, deg(d + pick(r, [-2, -1, 2])) + (i === 'bell' ? 12 : 0), i === 'bell' ? 0.1 : 0.24, 6, wide(r));
    }
    // once, past the middle: three notes of home, and no answer
    if (!quoted && k >= roots.length - 1 && r() < 0.7) {
      quoted = true;
      [2, 4, 7].forEach((d, j) => put(t + 5 + j * 1.3, 'felt', deg(d) + 12, 0.32 - j * 0.03, 7, -0.3 + j * 0.3));
      put(t + 5 + 3 * 1.3 + 0.6, 'felt', deg(6) + 12, 0.2, 7, 0.4);
    }
    if (deep && k % 3 === 1 && r() < 0.7) {
      // two low voices that lean on each other and let go
      put(t + 1, 'cello', deg(root) - 12, 0.32, 7, 0.15);
      put(t + 3.4, 'cello', deg(root + 1) - 12, 0.2, 3.2, -0.25);
    }
  }
  return done(f, deep ? 'lightless' : 'hollow', deep ? 'Lightless' : 'Hollow', len, 0.8);
}

/** The Nether, one voice per region. */
export function netherMusic(seed: number, region: string | undefined, near?: number): Composition {
  const g = region === 'soul_valley' ? 'soul' : region ?? 'wastes';
  const scale = g === 'crimson' ? 'hijaz' : g === 'warped' ? 'lydian' : g === 'soul' ? 'aeolian' : g === 'basalt' ? 'locrian' : 'phrygian';
  const f = field(seed, scale, 48, 52, near);
  const { r, put, deg, on } = f;
  const beat = g === 'crimson' ? 0.86 : g === 'warped' ? 1 : 1.3;
  const bar = beat * 4;
  const prog = pick(r, g === 'warped' ? [[0, 1, 0, 4], [0, 1, 2, 1]] : g === 'soul' ? [[0, 5, 3, 4], [0, 3, 6, 0]] : [[0, 1, 0, 5], [0, 1, 6, 0], [0, 0, 1, 0]]);
  const n = 28;
  const len = n * bar;
  put(0, 'drone', f.tonic - 12, g === 'soul' || g === 'warped' ? 0.16 : 0.2, len + 2);
  for (let b = 0; b < n; b++) {
    const t = b * bar;
    const root = prog[(b >> 1) % 4];
    const tones = [root, root + 2, root + 4];
    f.bars.push({ t, d: bar, pcs: tones.map((d) => mod12(deg(d))), sym: `deg${root}` });
    const arc = Math.sin((Math.PI * (b + 1)) / (n + 1)); // grows to the middle, thins out again
    on(0);
    if (b % 2 === 0) {
      const i: Inst = g === 'soul' ? 'choir' : g === 'warped' ? 'glass' : g === 'basalt' ? 'air' : g === 'crimson' && arc > 0.75 ? 'trem' : 'strings';
      for (const d of g === 'warped' ? [root, root + 4, root + 8] : [root, root + 4]) put(t, i, deg(d) + (g === 'warped' ? 12 : 0), 0.26 + 0.1 * arc, bar * 2.1, wide(r, 0.35));
      if (g !== 'warped' && b % 4 === 2) put(t + bar * 0.5, i, deg(root + 1) + 12, 0.13, bar * 1.4, wide(r, 0.5));
      if (g !== 'warped') put(t, 'basses', deg(root) - (deg(root) > 54 ? 24 : 12), (g === 'soul' ? 0.17 : 0.26) + 0.06 * arc, bar * 1.9, 0.1);
    }
    on(1);
    switch (g) {
      case 'crimson': {
        // drums a long way off, closing in, and a cello that circles the flat second
        if (b >= 4 && b < n - 2) {
          put(t, 'tom', 36, 0.34 * arc + 0.1, 1);
          if (b % 2) { put(t + beat * 1.5, 'tom', 41, 0.24 * arc, 1, -0.3); put(t + beat * 3, 'tom', 38, 0.3 * arc, 1, 0.3); }
          if (b % 4 === 3) { put(t + beat * 2.5, 'frame', 45, 0.24 * arc, 0.4, 0.4); put(t + beat * 3.5, 'frame', 45, 0.32 * arc, 0.4, 0.4); }
          if (arc > 0.7) for (let q = 0; q < 8; q++) if (q % 4 !== 3) put(t + (q * beat) / 2, 'spic', deg(root + [0, 0, 1, 0, 4, 0, 1, 0][q]) - 12, q % 4 ? 0.15 : 0.24, beat * 0.3, -0.35);
        }
        on(2);
        if (b % 8 === 6 && arc > 0.4) { put(t, 'horn', deg(root + 4), 0.24, bar * 0.9, 0.25); put(t + bar * 0.95, 'horn', deg(root + 3), 0.2, bar * 0.9, 0.25); }
        if (b % 4 === 1) [[7, 0], [8, 1], [7, 2], [4, 3]].forEach(([d, q]) => put(t + q * beat, 'cello', deg(d) - 12, 0.36, beat * 1.05, -0.15));
        break;
      }
      case 'warped': {
        for (let q = 0; q < 4; q++) if (r() < 0.24) {
          const d = root + pick(r, [7, 9, 11, 10]);
          put(t + q * beat, 'celesta', deg(d) + 12, 0.2, 4, wide(r));
          if (r() < 0.5) put(t + (q + 0.5) * beat, 'celesta', deg(d - 1) + 12, 0.13, 4, wide(r));
        }
        if (b % 8 === 5) [2, 4, 7, 6].forEach((d, j) => put(t + j * beat * 1.5, 'epiano', deg(d) + 12, 0.28, 3, -0.3 + j * 0.2)); // home, seen through water
        break;
      }
      case 'soul': {
        on(2);
        if (b % 4 === 2) {
          // a sigh: a falling step that slides
          const d = pick(r, [7, 9, 11]);
          put(t, 'xiao', deg(d), 0.32, beat * 1.7, wide(r, 0.6), 1);
          put(t + beat * 1.8, 'xiao', deg(d - 1), 0.26, beat * 2.6, wide(r, 0.6), 1);
        }
        if (b % 8 === 7) put(t + beat, 'bowl', deg(root), 0.26, 10, wide(r, 0.5));
        break;
      }
      case 'basalt': {
        if (b % 3 === 1) { put(t + r() * beat, 'bdrum', 36, 0.34, 1, wide(r, 0.4)); if (r() < 0.4) put(t + beat * 2.5, 'timp', f.tonic, 0.2, 1.4, 0.2); }
        if (r() < 0.4) put(t + r() * bar, 'bowl', deg(pick(r, tones)) - 12, 0.3, 11, wide(r, 0.5));
        on(3);
        if (b % 7 === 5) put(t, r() < 0.5 ? 'gong' : 'bowed', deg(root + 8), 0.12, 8, wide(r, 0.7));
        on(2);
        if (b % 4 === 3) put(t, 'horn', deg(root + 1) - 12, 0.24, bar * 0.9, 0.15);
        break;
      }
      default: {
        on(2);
        // the wastes: hollow piano octaves and a cracked bell
        if (b % 2 === 0 && r() < 0.75) { put(t, 'piano', deg(root) - 24, 0.5, bar * 2); put(t + 0.03, 'piano', deg(root) - 12, 0.36, bar * 2); }
        if (b % 8 === 3) [2, 4, 7].forEach((d, j) => put(t + j * beat, 'felt', deg(d) + 12, 0.34, 5, -0.2 + j * 0.2));
        if (b % 8 === 4) { put(t, 'felt', deg(8) + 12, 0.3, 6, 0.3); }
        if (r() < 0.16) { const m = deg(root + 14); put(t + beat, 'bell', m, 0.15, 4, 0.4); put(t + beat * 2.4, 'bell', m + 6, 0.1, 4, -0.4); }
        if (b % 4 === 1) put(t, 'cello', deg(root + 1) - 12, 0.34, bar * 0.8, -0.1);
      }
    }
  }
  const names: Record<string, string> = { crimson: 'Red Forest', warped: 'Teal Static', soul: 'Valley of Sighs', basalt: 'Ashfall', wastes: 'Ember' };
  return done(f, `nether:${g}`, names[g] ?? 'Ember', len, beat);
}
