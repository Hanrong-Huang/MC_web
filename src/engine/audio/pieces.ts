// The written pieces (notation: see theory.ts; how parts play them: score.ts).
//
// One tune runs through the whole score: the "home" motif, a rising triad that
// settles with a quick turn (3 5 1' | 7 5 6). It is stated in full on the title
// screen and comes back changed elsewhere: in minor under the stars, on the
// cello in the autumn woods, in lydian among the crystals, broken in the Nether.

import { pick } from './theory';
import { arp, bass, beat, block, close, drone, glints, guide, lead, pad, strike, sweep } from './score';
import type { PieceDef } from './score';

export const PIECES: Record<string, PieceDef> = {};
const def = (p: PieceDef): void => { PIECES[p.id] = p; };

// ---- the title -----------------------------------------------------------------
def({
  id: 'home', title: 'Title: Home', keys: [3], bpm: 60,
  sect: {
    A: {
      ch: 'Cadd9 | Am7 | Fmaj7 | C/E | Dm7 | G | Fmaj7 G | C',
      mel: "3 5 1'- | 7_5_ 6-- | 6 1' 3'- | 2'_7_ 1'-- | 4 6 2'- | 1'_6_ 7-- | 6_7_ 1' 5 3 | 2_3_ 1--",
      ctr: '5,-- 3,_5,_ | 6,--- | 1-- 7,_6,_ | 5,--- | 6,-- 5,_4,_ | 5,--- | 4,- 5,- | 3,---',
    },
    A2: {
      ch: 'Cadd9 | Am7 | Fmaj7 | G/B | Dm7 | C/G G | C | F/C C',
      mel: "3 5 1'- | 7_5_ 6-- | 6 1' 3'- | 5'_3'_ 2'-- | 1' 6 4- | 3 5 2'- | 1'_7_ 1'-- | 0---",
      ctr: '5,-- 3,_5,_ | 6,- 1- | 1-- 6,_1_ | 2--- | 4-- 2 | 1- 7,- | 5,--- | 4,- 3,-',
    },
    B: {
      ch: 'Am7 | Em7 | Fmaj7 | C | Dm7 | Em7 | Fmaj7 | G7sus4',
      mel: "1'- 7_6_ 5_6_ | 7-- 5 | 6- 5_4_ 3_4_ | 5--- | 4- 5_6_ 1'_2'_ | 3'-- 2'_1'_ | 6- 1'- | 2'---",
    },
  },
  form: (r) => {
    const bed = pad('pad', 0.31, { n: 3, c: 55 });
    const hand = arp('felt', '0 1 2 3 4 3', 4, 0.21, { n: 3, c: 57, ring: 0.8, v0: 1.5 });
    const second = r() < 0.5;
    return [
      { s: 'A', bars: [0, 2], parts: [hand, pad('pad', 0.3, { n: 3, c: 55 })], dyn: 0.8 },
      { s: 'A', parts: [hand, bed, lead('piano', 0.42)], dyn: 0.92, rit: 0.08 },
      { s: 'A2', parts: [hand, bed, bass('bass', 0.3), lead('piano', 0.44, { harm: 'piano', hv: 0.42 })], rit: 0.1, breath: 0.3 },
      { s: 'B', parts: [arp('felt', '0 2 3 4 3 2', 4, 0.2, { n: 3, c: 59, ring: 0.6, v0: 1.5 }), bed, bass('bass', 0.3), lead(second ? 'epiano' : 'piano', 0.42), pad('strings', 0.17, { n: 3, c: 60 }), guide('horn', 0.2, 55, 0.25)], dyn: 1.05, rit: 0.12 },
      { s: 'A2', parts: [hand, bed, bass('bass', 0.32), lead('piano', 0.45, { echo: 'celesta' }), lead('cello', 0.3, { line: 'ctr', p: -0.25 }), pad('strings', 0.18, { n: 3, c: 64 }), close('felt', 'Cadd9', 0.32, { top: 'celesta' })], dyn: 1.04, rit: 0.24 },
    ];
  },
});

// ---- open country by day -------------------------------------------------------
def({
  id: 'grass', title: 'Tall Grass', keys: [-5, -3, -7], bpm: 64,
  sect: {
    A: {
      ch: 'Fmaj7 | C/E | Fmaj7 | C/E | Dm7 | Am7 | Fmaj7 | Gsus4 G',
      mel: "0 3' 2' 1' | 5-- 3_5_ | 6- 1'- | 5--- | 0 4' 3' 1' | 6-- 5_6_ | 1'- 6- | 2'---",
    },
    B: {
      ch: 'Am7 | G | Fmaj7 | C/E | Dm7 | C/E | Fmaj7 | G',
      mel: "3'- 1'- | 2'- 7- | 1'- 6- | 5-- 6_7_ | 1'- 2'_1'_ 6 | 5- 1'- | 6- 1'_2'_ 3' | 2'---",
    },
    C: { ch: 'Fmaj7 | C/E | Fmaj7 | C/E | Dm7 | G | Cadd9 | Cadd9', mel: "0 3' 2' 1' | 5-- 3_5_ | 6- 1'- | 5--- | 4 6 1'- | 7_6_ 5-- | 3--- | 0---" },
  },
  form: (r) => {
    const l = pick(r, ['piano', 'flute', 'oboe', 'clarinet'] as const);
    const soft = block('felt', [0], 0.27, { n: 3, c: 57, roll: 0.06 });
    return [
      { s: 'A', bars: [0, 4], parts: [soft, glints('felt', 0.24, 0.12, 76)], dyn: 0.85 },
      { s: 'A', parts: [soft, bass('felt', 0.36), lead('piano', 0.46)], breath: 0.4 },
      { s: 'B', parts: [arp('felt', '0 2 3 1', 4, 0.26, { c: 58 }), pad('strings', 0.26, { c: 57 }), bass('bass', 0.28), lead(l, l === 'piano' ? 0.47 : 0.4)], dyn: 1.04 },
      { s: 'A', parts: [soft, pad('pad', 0.34, { c: 55 }), bass('bass', 0.3), lead('piano', 0.46, { echo: 'harp' })], breath: 0.6 },
      ...(r() < 0.6 ? [{ s: 'B', parts: [arp('harp', '0 1 2 3 4 3 2 3', 4, 0.24, { c: 60 }), pad('strings', 0.28, { c: 57 }), guide('horn', 0.24, 53, 0.25), bass('bass', 0.3), strike('swell', [-7], 0.07, 8), lead('piano', 0.46, { harm: 'piano', hv: 0.4 })], dyn: 1.08 }] : []),
      { s: 'C', parts: [soft, pad('pad', 0.3, { c: 55 }), lead('piano', 0.42), close('felt', 'Cadd9', 0.3, { top: 'harp' })], dyn: 0.92 },
    ];
  },
});

def({
  id: 'wander', title: 'The Long Way Round', keys: [2, 0, 4], bpm: 92, meter: 3, echo: 1.5,
  sect: {
    A: {
      ch: 'C | G/B | Am7 | Em7 | F | C/E | Dm7 | G7sus4',
      mel: '5- 3 | 2-- | 1 2 3 | 5,-- | 6, 1 3 | 5- 3 | 4_3_ 2- | 2--',
    },
    A2: { ch: 'C | G/B | Am7 | Em7 | F | C/E | G | C', mel: "5- 3 | 2-- | 1 2 3 | 5-- | 6 5 3 | 5- 1' | 7_6_ 5- | 1'--" },
    B: {
      ch: 'Am7 | Fmaj7 | C | G | Am7 | Fmaj7 | Dm7 | G7sus4',
      mel: "1'- 6 | 3'- 1' | 2'_1'_ 5- | 7-- | 1'- 6 | 4'- 3' | 1' 2'_1'_ 6 | 5--",
    },
  },
  form: (r) => {
    const l = pick(r, ['flute', 'oboe', 'ocarina'] as const);
    const walk = arp('harp', '0 1 2 3 2 1', 3, 0.3, { c: 60, ring: 0.5 });
    const bs = bass('bass', 0.3);
    return [
      { s: 'A', bars: [0, 4], parts: [walk], dyn: 1.1 },
      { s: 'A', parts: [walk, lead(l, 0.42, { o: 1 })] },
      { s: 'A2', parts: [walk, bs, lead(l, 0.42, { harm: 'harp', hv: 0.6 })], breath: 0.4 },
      { s: 'B', parts: [arp('harp', '0 2 3 4 3 2', 3, 0.28, { c: 62 }), pad('strings', 0.28, { c: 57 }), bs, lead('piano', 0.46)], dyn: 1.05 },
      { s: 'A', parts: [walk, bs, guide('cello', 0.3), lead('piano', 0.42, { o: 1 }), lead(l, 0.26, { o: 0 })] },
      { s: 'B', parts: [arp('harp', '0 2 3 4 3 2', 3, 0.28, { c: 62 }), pad('strings', 0.3, { c: 57 }), bs, guide('horn', 0.22, 55, 0.3), lead(l, 0.42)], dyn: 1.08, rit: 0.12 },
      { s: 'A2', parts: [walk, bs, pad('pad', 0.26, { c: 55 }), lead(l, 0.4), close('harp', 'Cadd9', 0.36, { top: 'celesta' })], dyn: 0.94 },
    ];
  },
});

def({
  id: 'grove', title: 'Moss and Light', keys: [0, 2, -2], home: 0, bpm: 70,
  sect: {
    A: {
      ch: 'Dm7 | G | Cmaj7 | Am7 | Dm7 | G | C | C',
      mel: "6- 5_6_ 1' | 7-- 5 | 3- 2_3_ 5 | 6--- | 4- 3_4_ 6 | 5-- 2 | 3--- | 0---",
    },
    B: {
      ch: 'Fmaj7 | Em7 | Dm7 | C | Fmaj7 | Em7 | Dm7 | G7sus4',
      mel: "1'- 6_1'_ 3' | 2'- 7- | 1'- 6_5_ 4 | 5-- 3 | 6- 1'_3'_ 4' | 3'- 2'_7_ 5 | 6 4 6 1' | 2'---",
    },
  },
  form: (r) => {
    const [a, b] = pick(r, [['flute', 'clarinet'], ['ocarina', 'flute'], ['clarinet', 'oboe'], ['oboe', 'clarinet']] as const);
    const web = arp('harp', '0 1 3 2 4 2 3 1', 4, 0.27, { c: 60 });
    return [
      { s: 'A', bars: [0, 4], parts: [web], dyn: 1.05 },
      { s: 'A', parts: [web, bass('bass', 0.26), lead(a, 0.4, { echo: 'harp' })] },
      { s: 'A', parts: [web, bass('bass', 0.28), pad('air', 0.3, { c: 55 }), lead(a, 0.4, { harm: b, hv: 0.5 })] },
      { s: 'B', parts: [arp('piano', '0 2 3 4', 4, 0.26, { c: 60 }), pad('strings', 0.27, { c: 57 }), bass('bass', 0.28), lead(b, 0.42)], dyn: 1.05, rit: 0.1 },
      { s: 'A', parts: [web, pad('strings', 0.24, { c: 57 }), guide('cello', 0.32), lead('piano', 0.44), close('harp', 'Cadd9', 0.34, { top: 'harp' })], dyn: 0.95 },
    ];
  },
});

def({
  id: 'tinker', title: 'Small Things', keys: [-3, 0, 2], bpm: 88, echo: 0.75,
  sect: {
    A: {
      ch: 'C | F | C | G | Am7 | F | Dm7 | G',
      mel: "5_3_ 5_1'_ 0_5_ 3 | 4_3_ 4_6_ 0_4_ 1 | 5_3_ 5_1'_ 0_7_ 1' | 2'-- 0 | 1'_6_ 1'_3'_ 0_1'_ 6 | 6_5_ 4_6_ 0_5_ 4 | 3_4_ 3_2_ 0_6_ 4 | 5-- 0",
    },
    A2: {
      ch: 'C | F | C | G | Am7 | F | G | C',
      mel: "5_3_ 5_1'_ 0_5_ 3 | 4_3_ 4_6_ 0_4_ 1 | 5_3_ 5_1'_ 0_7_ 1' | 2'-- 0 | 1'_6_ 1'_3'_ 0_1'_ 6 | 4'_3'_ 1'_6_ 0_1'_ 6 | 5_4_ 2_7,_ 0_2_ 5 | 1-- 0",
    },
    B: { ch: 'Fmaj7 | Em7 | Dm7 | C | Fmaj7 | G | Em7 Am7 | Dm7 G', mel: "1' 6 1' 3' | 2'- 7- | 6 4 6 1' | 5--- | 6 1' 4' 3' | 2'- 7- | 5 7 6 1' | 4' 2' 7-" },
  },
  form: (r) => {
    const l = pick(r, ['kalimba', 'musicbox'] as const);
    const tick = arp('pizz', '0 . 2 . 0 . 3 .', 4, 0.3, { n: 3, c: 55, ring: 0 });
    return [
      { s: 'A', bars: [0, 4], parts: [tick, glints('harp', 0.24, 0.15, 79)] },
      { s: 'A', parts: [tick, lead(l, 0.44)] },
      { s: 'A2', parts: [tick, lead(l, 0.44), pad('pad', 0.24, { c: 57 }), beat('shaker', 60, 'o.oxo.ox', 0.5, 0.3)] },
      { s: 'B', parts: [arp('harp', '0 1 2 3 2 3 2 1', 4, 0.27, { c: 60 }), pad('strings', 0.24, { c: 57 }), bass('bass', 0.28), lead('celesta', 0.36)], dyn: 1.02 },
      { s: 'A', parts: [tick, bass('bass', 0.24), lead(l, 0.42), pad('pad', 0.24, { c: 57 }), beat('shaker', 60, 'o.oxo.ox', 0.45, 0.3)] },
      { s: 'A2', parts: [tick, lead(l, 0.42, { harm: 'kalimba', hv: 0.6 }), close('harp', 'C6', 0.32, { top: 'celesta' })], dyn: 0.95 },
    ];
  },
});

def({
  id: 'clouds', title: 'Slow Clouds', keys: [5, 3, 0], bpm: 54,
  sect: {
    A: { ch: 'Cmaj9 | G/B | Am9 | Fmaj7#11 | Dm9 | Em7 | Fmaj9 | G6', mel: "3-- 5 | 7--- | 1'-- 3' | 7--- | 6-- 1' | 7-- 5 | 6- 5- | 2---" },
    B: { ch: 'Am9 | Em7 | Fmaj7 | C/E | Dm9 | Am7 | Fmaj7#11 | G7sus4', mel: "5'-- 3' | 2'--- | 3'-- 1' | 5--- | 1'-- 6 | 3'--- | 7- 1'- | 2'---" },
  },
  form: () => [
    { s: 'A', bars: [0, 4], parts: [pad('strings', 0.46, { n: 4, c: 57 }), pad('pad', 0.2, { c: 55 }), glints('felt', 0.3, 0.2, 77)] },
    { s: 'A', parts: [pad('strings', 0.3, { n: 4, c: 57 }), bass('bass', 0.24), lead('piano', 0.42)] },
    { s: 'B', parts: [pad('strings', 0.32, { n: 4, c: 58 }), bass('bass', 0.26), arp('felt', '. 1 3 2', 4, 0.22, { c: 62 }), strike('swell', [-7], 0.07, 8), lead('piano', 0.44, { echo: 'celesta' })], dyn: 1.08 },
    { s: 'A', parts: [pad('strings', 0.34, { n: 4, c: 57 }), bass('bass', 0.24), lead('horn', 0.36), glints('celesta', 0.16, 0.14, 86), close('felt', 'Cmaj9', 0.32, { top: 'celesta' })] },
  ],
});

def({
  id: 'above', title: 'Above the Clouds', keys: [0, 2, -1], bpm: 56,
  sect: {
    A: { ch: 'Cadd9 | D/C | Cadd9 | D/C | Am7 | Em7 | C | D7sus4 D', mel: "5- 3'- | 2'-- #4' | 5'--- | 3'- 2'- | 1'- 3'- | 2'-- 7 | 5--- | 6- 2'-" },
    B: { ch: 'Gadd9 | D/F# | Em7 | Cmaj7 | Gadd9 | D/F# | Cadd9 | D', mel: "5- 7- | 2'- 1'_7_ 6 | 7 2' 5'- | #4'_2'_ 3'-- | 5- 7- | 6-- 2' | 3'- 5'- | 2'---" },
  },
  form: () => [
    { s: 'A', bars: [0, 2], parts: [pad('strings', 0.42, { n: 4, c: 58 }), drone(0, 0.3)] },
    { s: 'A', parts: [pad('strings', 0.33, { n: 4, c: 58 }), bass('bass', 0.36), lead('horn', 0.36, { o: -1 }), glints('bell', 0.12, 0.08, 86)] },
    { s: 'B', parts: [pad('strings', 0.38, { n: 4, c: 60 }), bass('bass', 0.4), arp('harp', '0 1 2 3 4 5 4 3', 4, 0.26, { c: 60 }), pad('celli', 0.2, { n: 2, c: 46 }), strike('swell', [-8], 0.11, 9), strike('roll', [-3], 0.12, 3), strike('timp', [0, 16], 0.3, 3), lead('horn', 0.36, { o: -1 }), lead('flute', 0.32)], dyn: 1.1 },
    { s: 'A', parts: [pad('strings', 0.34, { n: 4, c: 58 }), bass('bass', 0.36), lead('piano', 0.42), glints('bell', 0.12, 0.1, 86), close('harp', 'Cadd9', 0.36, { top: 'bell' })], dyn: 0.95 },
  ],
});

// ---- the turning of the day -----------------------------------------------------
def({
  id: 'dawn', title: 'Before the Birds', keys: [-2, 0, -4], bpm: 56,
  sect: {
    A: { ch: 'C5 | C5 | Fmaj7/C | C | Am7 | Fmaj7 | Dm7 | G7sus4', mel: "0- 3 5 | 1'--- | 7_5_ 6-- | 5--- | 0 3 5 3' | 2'_1'_ 6-- | 4- 6- | 2'---" },
    B: { ch: 'C/E | F | G/F | Em7 | Am7 | Dm7 | Fmaj7 G | C', mel: "5'-- 3' | 4'- 3'_1'_ 6 | 2'-- 1'_2'_ | 7--- | 1'- 3'- | 2'- 1'_6_ 4 | 6 1' 2' 7 | 1'---" },
  },
  form: (r) => [
    { s: 'A', bars: [0, 2], parts: [pad('air', 0.36, { n: 2, c: 57 }), glints('harp', 0.26, 0.2, 79)], dyn: 0.7 },
    { s: 'A', parts: [pad('strings', 0.27, { c: 57 }), drone(0, 0.24), lead(pick(r, ['flute', 'oboe'] as const), 0.36)], dyn: 0.85 },
    { s: 'B', parts: [arp('harp', '0 1 2 3 4 3 2 1', 4, 0.27, { c: 60 }), pad('strings', 0.32, { c: 58 }), bass('bass', 0.32), guide('horn', 0.24, 55, 0.25), strike('swell', [-8], 0.09, 9), lead('piano', 0.44)], dyn: 1.05, rit: 0.1 },
    { s: 'A', bars: [4, 8], parts: [pad('strings', 0.3, { c: 58 }), bass('bass', 0.3), arp('harp', '. 1 2 3', 4, 0.24, { c: 62 }), lead('piano', 0.42), lead('flute', 0.24)], dyn: 1 },
    { s: 'B', bars: [4, 8], parts: [pad('strings', 0.3, { c: 58 }), bass('bass', 0.3), lead('flute', 0.36), close('harp', 'Cadd9', 0.34, { top: 'celesta' })], dyn: 0.95 },
  ],
});

def({
  id: 'lamps', title: 'Lamps', keys: [1, -1, 3], bpm: 62,
  sect: {
    A: { ch: 'Fmaj9 | Em7 | Dm9 | Cmaj7 | Fmaj7 | Em7 A7 | Dm9 | G7sus4', mel: "5-- 3_5_ | 7- 5- | 4-- 3_4_ | 3--- | 1'-- 6_1'_ | 7 5 3 #1' | 2'-- 1'_6_ | 5---" },
    B: { ch: 'Bbmaj7 | Am7 | Dm7 | G7sus4 | Bbmaj7 | Am7 | Dm7 G7sus4 | C6', mel: "2'-- 1'_b7_ | 1'- 5- | 6-- 5_4_ | 5--- | 2'-- 3'_4'_ | 3'- 1'- | 6_1'_ 2' 5- | 3---" },
  },
  form: (r) => {
    const l = pick(r, ['clarinet', 'ocarina', 'piano'] as const);
    const warm = block('epiano', [0, 2.5], 0.26, { n: 3, c: 58, roll: 0.04 });
    return [
      { s: 'A', bars: [0, 4], parts: [warm, bass('bass', 0.32)], dyn: 0.85 },
      { s: 'A', parts: [warm, bass('bass', 0.36), lead('piano', 0.42)] },
      { s: 'B', parts: [warm, bass('bass', 0.36, { fifth: 2 }), pad('strings', 0.28, { c: 57 }), lead(l, 0.4)], dyn: 1.05 },
      { s: 'A', parts: [warm, bass('bass', 0.36), pad('pad', 0.3, { c: 55 }), lead('cello', 0.42, { o: -1 }), glints('celesta', 0.16, 0.12, 84)] },
      { s: 'B', bars: [4, 8], parts: [warm, bass('bass', 0.34), pad('strings', 0.26, { c: 57 }), lead('piano', 0.4), close('epiano', 'C6', 0.3, { top: 'celesta' })], dyn: 0.92 },
    ];
  },
});

// ---- night ------------------------------------------------------------------------
def({
  id: 'stars', title: 'The Same Stars', keys: [-2, 0, 3], home: 9, bpm: 58,
  sect: {
    A: {
      ch: 'Am9 | Fmaj7 | C | Am7 | Dm7 | Am/C | Fmaj7 | Em7',
      mel: "6, 1 3- | 2_7,_ 1-- | 1 3 5- | 4_2_ 3-- | 4 6 1'- | 7_6_ 3-- | 1' 6 5 3 | 2- 7,-",
    },
    A2: {
      ch: 'Am9 | Fmaj7 | C | Am7 | Dm7 | Am/C | Em7 | Am',
      mel: "6, 1 3- | 2_7,_ 1-- | 1 3 5- | 4_2_ 3-- | 4 6 1'- | 3'_2'_ 1'-- | 7_6_ 5 2 3 | 6,---",
    },
    B: { ch: 'Fmaj7 | G | Am7 | C/G | Fmaj7 | G | Em7 | Am9', mel: "6-- 1' | 7-- 5 | 1'- 3'_2'_ 1' | 5--- | 4 5 6 1' | 2'-- 7 | 5- 7- | 6---" },
  },
  form: () => {
    const hand = arp('felt', '0 1 2 3 . 2', 4, 0.22, { c: 57, ring: 0.8, v0: 1.4 });
    return [
      { s: 'A', bars: [0, 2], parts: [hand], dyn: 0.8 },
      { s: 'A', parts: [hand, lead('piano', 0.4, { o: 1 })], dyn: 0.9 },
      { s: 'A2', parts: [hand, pad('pad', 0.32, { c: 55 }), bass('bass', 0.3), lead('piano', 0.42, { o: 1, echo: 'celesta' })], breath: 0.5 },
      { s: 'B', parts: [arp('felt', '0 2 3 1', 4, 0.22, { c: 59 }), pad('strings', 0.26, { c: 58 }), lead('cello', 0.44, { o: -1, p: -0.15 })], dyn: 1.05 },
      { s: 'A2', parts: [hand, pad('strings', 0.24, { c: 57 }), bass('bass', 0.3), lead('piano', 0.42, { o: 1 }), guide('cello', 0.28, 50), close('felt', 'Am9', 0.3, { top: 'celesta' })], dyn: 0.94 },
    ];
  },
});

def({
  id: 'moth', title: 'Moth', keys: [4, 2, 5], bpm: 74, meter: 3, echo: 1,
  sect: {
    A: { ch: 'C | Em7 | F | Fm6 | C/E | Am7 | Dm7 | G7sus4', mel: "5 1' 3' | 2'- 7 | 1' 6 4 | b6-- | 5 1' 3' | 5'- 3' | 4' 2' 1' | 2'--" },
    A2: { ch: 'C | Em7 | F | Fm6 | C/E | Am7 | G7sus4 | C', mel: "5 1' 3' | 2'- 7 | 1' 6 4 | b6-- | 5 1' 2' | 3'- 1' | 2' 1' 5 | 1'--" },
    B: { ch: 'Am7 | Em7 | Fmaj7 | C | Am7 | Em7 | Fm6 | G7sus4', mel: "3' 1' 6 | 7- 5 | 6 1' 3' | 5-- | 3' 1' 6 | 7 2' 5' | 4' 2' b6 | 5--" },
  },
  form: (r) => {
    const l = pick(r, ['celesta', 'musicbox'] as const);
    const rock = arp('felt', '0 1 2', 3, 0.23, { n: 2, c: 60, ring: 0.6 });
    return [
      { s: 'A', bars: [0, 4], parts: [rock], dyn: 0.8 },
      { s: 'A', parts: [rock, lead(l, 0.38)] },
      { s: 'A2', parts: [rock, pad('pad', 0.3, { c: 55 }), lead(l, 0.38)], breath: 0.5 },
      { s: 'B', parts: [rock, pad('strings', 0.24, { c: 57 }), bass('bass', 0.26), lead('epiano', 0.36), lead(l, 0.16, { o: 1 })], dyn: 1.03, rit: 0.12 },
      { s: 'A2', parts: [rock, pad('pad', 0.3, { c: 55 }), lead(l, 0.36, { harm: 'epiano', hv: 0.7 }), close('felt', 'C6', 0.28, { top: 'musicbox' })], dyn: 0.9 },
    ];
  },
});

def({
  id: 'embers', title: 'Embers', keys: [-4, -2, 1], home: 9, bpm: 50,
  sect: {
    A: { ch: 'Am9 | Am9 | Dm9 | Dm9 | Fmaj9 | Em7 | Am9 | Am9', mel: "0- 3'- | 2'_1'_ 7-- | 0- 6- | 5_4_ 3-- | 0 5 6 1' | 7-- 5 | 3--- | 0---" },
    B: { ch: 'Cmaj9 | G/B | Dm9 | Am9 | Fmaj9 | C/E | Dm9 | Em7', mel: "0 3' 5'- | 2'--- | 0 1' 4'- | 7--- | 6- 1'- | 3'-- 2' | 1'- 6- | 7---" },
  },
  form: () => [
    { s: 'A', bars: [0, 2], parts: [pad('air', 0.4, { n: 4, c: 55 }), drone(9, 0.24)], dyn: 0.8 },
    { s: 'A', parts: [pad('pad', 0.3, { n: 4, c: 56 }), bass('bass', 0.26), lead('piano', 0.38)] },
    { s: 'B', parts: [pad('strings', 0.28, { n: 4, c: 57 }), bass('bass', 0.26), lead('piano', 0.4, { echo: 'harp' })], dyn: 1.05 },
    { s: 'A', parts: [pad('pad', 0.3, { n: 4, c: 56 }), bass('bass', 0.26), lead('cello', 0.38, { o: -1 }), glints('felt', 0.24, 0.12, 78), close('felt', 'Am9', 0.28)], dyn: 0.95 },
  ],
});

// ---- weather and water ----------------------------------------------------------
def({
  id: 'rain', title: 'Rain on the Roof', keys: [-4, -2, 0], home: 9, bpm: 60,
  sect: {
    A: { ch: 'Am7 | Fmaj7 | Cadd9 | G/B | Am7 | Fmaj7 | C/E | G7sus4', mel: "0 3' 3' 2'_1'_ | 6--- | 0 5 5 3_2_ | 2--- | 0 3' 3' 2'_1'_ | 1'-- 6 | 5- 3- | 5---" },
    B: { ch: 'Dm7 | G | Cmaj7 | Am7 | Dm7 | G | C6 | C6', mel: "4 6 1' 6 | 2'- 7- | 5 7 3' 7 | 1'--- | 4 6 1' 4' | 3'_2'_ 7-- | 3'-- 2' | 1'---" },
  },
  form: () => {
    const drops = arp('felt', '0 2 1 3 2 4 1 3', 4, 0.19, { c: 60, ring: 0.7, v0: 1.6 });
    return [
      { s: 'A', bars: [0, 4], parts: [drops], dyn: 0.85 },
      { s: 'A', parts: [drops, lead('piano', 0.4)] },
      { s: 'B', parts: [drops, pad('pad', 0.34, { c: 55 }), bass('bass', 0.3), lead('clarinet', 0.36)], dyn: 1.03 },
      { s: 'A', parts: [drops, pad('air', 0.32, { c: 55 }), guide('cello', 0.32, 50), lead('piano', 0.4)] },
      { s: 'B', parts: [drops, pad('pad', 0.32, { c: 55 }), bass('bass', 0.28), lead('piano', 0.38), close('felt', 'C6', 0.28)], dyn: 0.93 },
    ];
  },
});

def({
  id: 'gutters', title: 'Grey Afternoon', keys: [0, 2, -3], bpm: 54,
  sect: {
    A: { ch: 'Cmaj9 | Am9 | Fmaj9 | G7sus4 | Cmaj9 | Am9 | Dm9 | G7sus4', mel: "7-- 5_6_ | 3--- | 6-- 5_3_ | 2--- | 7-- 5_6_ | 1'- 7_5_ 3 | 4- 6- | 5---" },
    B: { ch: 'Em7 | Fmaj7 | Em7 | Am7 | Dm9 | Em7 | Fmaj9 | G7sus4', mel: "3 5 7- | 6-- 5_6_ | 7- 2'- | 1'--- | 6- 5_3_ 4 | 5- 7- | 6-- 5 | 2---" },
  },
  form: () => {
    const ep = block('epiano', [0, 1.5, 3], 0.2, { n: 3, c: 59, roll: 0.05 });
    return [
      { s: 'A', bars: [0, 4], parts: [ep, bass('bass', 0.3)], dyn: 0.85 },
      { s: 'A', parts: [ep, bass('bass', 0.32), lead('felt', 0.44)] },
      { s: 'B', parts: [ep, bass('bass', 0.32), pad('strings', 0.22, { c: 57 }), lead('felt', 0.46)], dyn: 1.04 },
      { s: 'A', parts: [ep, bass('bass', 0.32), pad('pad', 0.3, { c: 55 }), lead('clarinet', 0.36, { o: -1 }), close('epiano', 'Cmaj9', 0.28)], dyn: 0.95 },
    ];
  },
});

def({
  id: 'tide', title: 'Tidewater', keys: [-5, -3, 0], bpm: 168, meter: 6, echo: 2.25,
  sect: {
    A: { ch: 'C | F/C | C | G | Am | F | C/G | G', mel: "5-- 3- 5 | 6-- 4-- | 5-- 3- 1 | 2----- | 1-- 3- 5 | 6-- 1'-- | 5-- 3- 2 | 2-----" },
    A2: { ch: 'C | F/C | C | G | Am | F | C/G G | C', mel: "5-- 3- 5 | 6-- 4-- | 5-- 3- 1 | 2----- | 1-- 3- 5 | 6-- 1'- 6 | 5- 3 2- 7, | 1-----" },
    B: { ch: 'F | C/E | Dm | Am | F | C/E | Dm7 | G7sus4', mel: "1'-- 6- 1' | 3'-- 1'-- | 2'-- 1'- 6 | 1'----- | 4'-- 3'- 1' | 5'-- 3'-- | 4'- 3' 2'- 1' | 2'-----" },
  },
  form: (r) => {
    const l = pick(r, ['flute', 'fiddle', 'ocarina'] as const);
    const swell = arp('harp', '0 1 2 3 2 1', 6, 0.3, { c: 60, ring: 1 });
    return [
      { s: 'A', bars: [0, 4], parts: [swell], dyn: 1.05 },
      { s: 'A', parts: [swell, bass('bass', 0.3), lead('piano', 0.44)] },
      { s: 'A2', parts: [swell, bass('bass', 0.3), pad('pad', 0.28, { c: 55 }), lead(l, 0.4)], breath: 0.4 },
      { s: 'B', parts: [arp('piano', '0 2 3 4 3 2', 6, 0.23, { c: 60, ring: 1 }), pad('strings', 0.32, { c: 58 }), bass('bass', 0.34), lead(l, 0.42)], dyn: 1.07, rit: 0.1 },
      { s: 'A', parts: [swell, bass('bass', 0.3), guide('cello', 0.32), lead('piano', 0.42), lead(l, 0.22)] },
      { s: 'A2', parts: [swell, pad('strings', 0.26, { c: 57 }), lead('piano', 0.4), close('harp', 'Cadd9', 0.34, { top: 'harp' })], dyn: 0.93 },
    ];
  },
});

def({
  id: 'blue', title: 'Blue Room', keys: [1, -1, -4], bpm: 46, echo: 1,
  sect: {
    A: { ch: 'Fmaj7#11 | Em7 | Fmaj7#11 | G6 | Am9 | Em7 | Dm9 | Cmaj9', mel: "7-- 5 | 3--- | 7-- 1' | 3'--- | 0 5' 3' 7 | 5--- | 6- 1'- | 3---" },
    B: { ch: 'Am9 | Am9 | Fmaj9 | Fmaj9 | Cmaj9 | G6 | Fmaj7#11 | Fmaj7#11', mel: "3- 5- | 7--- | 0 6 1' 5' | 3'--- | 2'- 7- | 5-- 3 | 7--- | 0---" },
  },
  form: () => [
    { s: 'A', bars: [0, 2], parts: [pad('glass', 0.4, { n: 3, c: 57 }), drone(5, 0.25)], dyn: 0.8 },
    { s: 'A', parts: [pad('glass', 0.38, { n: 4, c: 57 }), bass('bass', 0.22), lead('epiano', 0.36)] },
    { s: 'B', parts: [pad('choir', 0.32, { n: 3, c: 57 }), bass('bass', 0.22), arp('harp', '. 1 . 3 . 2 . 4', 4, 0.22, { c: 62 }), lead('epiano', 0.36, { echo: 'celesta' })], dyn: 1.04 },
    { s: 'A', parts: [pad('glass', 0.4, { n: 4, c: 57 }), pad('choir', 0.2, { n: 2, c: 64 }), bass('bass', 0.22), lead('celesta', 0.34), close('epiano', 'Fmaj7#11', 0.3)], dyn: 0.95 },
  ],
});

def({
  id: 'whale', title: 'Whale Road', keys: [2, 0, -2], home: 2, bpm: 44, echo: 1,
  sect: {
    A: { ch: 'Dm9 | Dm9 | Bbmaj7 | Bbmaj7 | Fmaj9 | Fmaj9 | G6 | Am7', mel: "6-- 5_6_ | 3--- | 0 4 6 2' | 1'--- | 0 5 1' 5' | 3'--- | 2'- 7- | 5---" },
    B: { ch: 'Fmaj9 | C/E | Dm9 | Am7 | Bbmaj7 | Fmaj9 | G7sus4 | G7sus4', mel: "1'-- 5 | 3--- | 4 6 3'- | 1'--- | 2'- 6- | 5-- 3 | 2--- | 0---" },
  },
  form: () => [
    { s: 'A', bars: [0, 2], parts: [pad('air', 0.42, { n: 3, c: 54 }), drone(2, 0.26)], dyn: 0.8 },
    { s: 'A', parts: [pad('choir', 0.3, { n: 3, c: 57 }), bass('bass', 0.32), lead('cello', 0.36, { o: -1 }), glints('harp', 0.22, 0.12, 80)] },
    { s: 'B', parts: [pad('glass', 0.34, { n: 3, c: 60 }), bass('bass', 0.32), arp('epiano', '. 1 3 2', 4, 0.2, { c: 62 }), strike('bowed', [0, 18], 0.07, 7, 77, 0.4), lead('horn', 0.3)], dyn: 1.05 },
    { s: 'A', bars: [0, 4], parts: [pad('choir', 0.3, { n: 3, c: 57 }), bass('bass', 0.3), lead('epiano', 0.34), close('harp', 'Dm9', 0.3)], dyn: 0.9 },
  ],
});

// ---- cold, hot, green ---------------------------------------------------------------
def({
  id: 'snow', title: 'White Quiet', keys: [2, 0, -3], home: 9, bpm: 58,
  sect: {
    A: { ch: 'Am | Em7 | Fmaj7 | C | Am7 | Em7 | Dm7 | Em7', mel: "3' 1' 6 1' | 7--- | 3' 1' 6 5 | 5--- | 1' 2' 3' 5' | 3'-- 2' | 1' 6 4 6 | 7---" },
    B: { ch: 'F | G | Em7 | Am7 | F | G | Cmaj7 | Em7', mel: "6-- 5_6_ | 7- 2'- | 3'-- 2'_7_ | 1'--- | 4'-- 3'_4'_ | 2'- 5- | 3'- 7- | 2'---" },
  },
  form: (r) => {
    const l = pick(r, ['musicbox', 'celesta'] as const);
    return [
      { s: 'A', bars: [0, 4], parts: [pad('strings', 0.44, { c: 60 }), glints(l, 0.32, 0.25, 84)] },
      { s: 'A', parts: [pad('strings', 0.34, { c: 58 }), lead(l, 0.44)] },
      { s: 'B', parts: [arp('felt', '0 2 3 4', 4, 0.22, { c: 60 }), pad('strings', 0.24, { c: 57 }), lead('fiddle', 0.3), bass('bass', 0.3)], dyn: 1.06, rit: 0.1 },
      { s: 'A', parts: [pad('strings', 0.28, { c: 58 }), bass('bass', 0.28), lead(l, 0.38), lead('piano', 0.3, { o: -1 }), close('felt', 'Am9', 0.28, { top: l })], dyn: 0.95 },
    ];
  },
});

def({
  id: 'mirage', title: 'Mirage', keys: [-2, 0, -4], home: 4, bpm: 66,
  sect: {
    A: { ch: 'E | E | Am | E | Am | E7 | F | E', mel: "3- 4_#5_ 6 | #5_4_ 3-- | 6 7 1' 7_6_ | #5--- | 1'- 7_6_ #5_6_ | 7- 6_#5_ 4 | 6_#5_ 4 3_2_ 4 | 3---" },
    B: { ch: 'Am | G | F | E | Am | Dm | F | E', mel: "6_1'_ 3'- 2'_1'_ | 7-- 5 | 6_1'_ 2' 1'_6_ 4 | #5--- | 3'- 4'_3'_ 2'_1'_ | 2'- 6- | 1'_7_ 6 #5_4_ 6 | #5---" },
  },
  form: (r) => {
    const l = pick(r, ['oboe', 'ocarina', 'flute'] as const);
    const oud = arp('guzheng', '0 . 2 3 0 2 . 3', 4, 0.27, { c: 57, ring: 0.2 });
    const hand = beat('frame', 45, 'x..o.ox.', 0.42);
    return [
      { s: 'A', bars: [0, 4], parts: [drone(4, 0.4, { fifth: true }), oud], dyn: 0.85 },
      { s: 'A', parts: [drone(4, 0.38, { fifth: true }), oud, lead(l, 0.42)] },
      { s: 'A', parts: [drone(4, 0.36, { fifth: true }), oud, hand, lead(l, 0.42, { harm: 'harp', hv: 0.5 })] },
      { s: 'B', parts: [oud, hand, pad('strings', 0.26, { c: 57 }), bass('bass', 0.3), lead('fiddle', 0.34)], dyn: 1.06 },
      { s: 'A', parts: [drone(4, 0.38, { fifth: true }), oud, hand, lead(l, 0.4), close('harp', 'E5', 0.36)], dyn: 0.95 },
    ];
  },
});

def({
  id: 'canopy', title: 'Green Cathedral', keys: [2, 0, -3], bpm: 84,
  sect: {
    A: { ch: 'C | Bb/C | F/C | C | C | Bb/C | F | C', mel: "0 5_6_ 1'- | b7_6_ 5-- | 0 4_5_ 6- | 5_3_ 1-- | 0 5_6_ 1' 3' | 2'- b7- | 6_1'_ 6_5_ 4- | 5---" },
    B: { ch: 'Am7 | F | C | Gm7 | Am7 | F | Bb | G7sus4', mel: "3'- 1'_6_ 1' | 6--- | 5_6_ 5_3_ 1- | 2--- | 3'- 1'_6_ 1' | 4'- 1'- | 2'_b7_ 2' 4'- | 5'---" },
  },
  form: (r) => {
    const l = pick(r, ['flute', 'xiao'] as const);
    const pool = arp('kalimba', '1 3 4 3 5 3 4 2', 4, 0.26, { c: 60, ring: 0.2 });
    const wood = beat('block', 67, 'x..o..x...o.o...', 0.34, -0.35);
    const shake = beat('shaker', 60, 'o.xoo.xo', 0.4, 0.35);
    return [
      { s: 'A', bars: [0, 4], parts: [pool, shake], dyn: 0.85 },
      { s: 'A', parts: [pool, shake, drone(0, 0.3), lead(l, 0.4)] },
      { s: 'A', parts: [pool, shake, wood, bass('bass', 0.32), lead(l, 0.4, { harm: 'kalimba', hv: 0.6 })] },
      { s: 'B', parts: [pool, shake, wood, pad('strings', 0.26, { c: 58 }), bass('bass', 0.34), lead('piano', 0.42)], dyn: 1.05 },
      { s: 'A', parts: [pool, wood, pad('air', 0.3, { c: 57 }), bass('bass', 0.3), lead(l, 0.4), close('harp', 'C69', 0.32)], dyn: 0.95 },
    ];
  },
});

def({
  id: 'marsh', title: 'Lantern Marsh', keys: [0, -2, 2], home: 2, bpm: 58,
  sect: {
    A: { ch: 'Dm9 | G/D | Dm9 | G/D | Fmaj7 | C | Em7 | Am7', mel: '4-- 3_2_ | 7,--- | 4-- 3_5_ | 2--- | 6- 5_4_ 3 | 5--- | 7- 6_5_ 3 | 6---' },
    B: { ch: 'Fmaj7 | C/E | Dm9 | Am7 | Fmaj7 | G | Dm9 | Dm9', mel: "6- 1'- | 5-- 3 | 4_5_ 6 5- | 3--- | 1'- 2'_1'_ 6 | 7-- 5 | 6--- | 0---" },
  },
  form: (r) => {
    const l = pick(r, ['clarinet', 'ocarina'] as const);
    const ripple = arp('harp', '0 1 2 3 2 . 1 .', 4, 0.24, { c: 57 });
    return [
      { s: 'A', bars: [0, 4], parts: [ripple, drone(2, 0.36)], dyn: 1.1 },
      { s: 'A', parts: [ripple, drone(2, 0.28), lead(l, 0.38, { o: l === 'ocarina' ? 1 : 0 })] },
      { s: 'B', parts: [block('epiano', [0, 2.5], 0.22, { c: 58 }), bass('bass', 0.32), pad('air', 0.32, { c: 56 }), lead('cello', 0.4, { o: -1 })], dyn: 1.04 },
      { s: 'A', parts: [ripple, pad('strings', 0.24, { c: 57 }), bass('bass', 0.28), lead('epiano', 0.36), close('harp', 'Dm9', 0.3, { top: 'celesta' })], dyn: 0.95 },
    ];
  },
});

def({
  id: 'amber', title: 'Amber', keys: [2, 0, -2], home: 9, bpm: 60,
  sect: {
    A: { ch: 'Am | G6 | Fmaj7 | Em7 | Dm9 | C | Dm7 | E7sus4 E', mel: '3-- 2_1_ | 7,- 5,- | 1-- 7,_6,_ | 5,--- | 6, 1 4 3 | 3-- 5 | 4 3 2_1_ 2 | 3---' },
    B: { ch: 'C | G/B | Am7 | Fmaj7 | C/E | F | Dm7 | G', mel: "5-- 3_5_ | 7- 5- | 1'-- 7_6_ | 6--- | 3 5 1'- | 7_5_ 6-- | 4 6 2'- | 1'_6_ 7--" },
  },
  form: () => {
    const leaves = arp('piano', '0 2 3 1 3 2', 4, 0.23, { c: 60, ring: 0.6 });
    return [
      { s: 'A', bars: [0, 4], parts: [leaves], dyn: 0.85 },
      { s: 'A', parts: [leaves, lead('cello', 0.46, { p: -0.12 })] },
      { s: 'B', parts: [leaves, bass('bass', 0.3), pad('strings', 0.26, { c: 58 }), lead('piano', 0.44)], dyn: 1.05, rit: 0.1 },
      { s: 'A', parts: [leaves, bass('bass', 0.28), pad('strings', 0.24, { c: 60 }), lead('cello', 0.46, { p: -0.12 }), lead('felt', 0.24, { o: 1 })], breath: 0.3 },
      { s: 'B', parts: [leaves, pad('strings', 0.26, { c: 58 }), guide('cello', 0.3, 50), lead('oboe', 0.34), close('piano', 'C6', 0.32)], dyn: 0.96 },
    ];
  },
});

// ---- the eastern lands -----------------------------------------------------------
// Pentatonic tunes, open harmony, a plucked zither (guzheng) and end-blown flute
// (xiao), with a brighter bamboo flute (dizi) among the cherry trees.
def({
  id: 'bamboo', title: 'Wind in the Bamboo', keys: [2, 0, -1], home: 9, bpm: 54,
  sect: {
    A: { ch: 'Am7 | C | Dm7 | Am | Am7 | C | Dm7 | Am', mel: '6,-- 1_2_ | 3~-- 5_3_ | 2- 1_2_ 3_1_ | 6,--- | 6~-- 5_3_ | 5- 3_2_ 1 | 2_3_ 1_2_ 6,- | 6,---' },
    B: { ch: 'F | C | Dm7 | Am | F | Em7 | Dm7 G | Am', mel: "1'~-- 6_1'_ | 2'_1'_ 6 5- | 6-- 5_3_ | 3-- 5_6_ | 1'~-- 2'_3'_ | 2'- 1'_6_ 5 | 6_5_ 3 2_3_ 5 | 6---" },
  },
  form: () => {
    const zither = arp('guzheng', '0 2 3 4 . 3', 4, 0.27, { c: 57, ring: 0.4 });
    return [
      { s: 'A', bars: [0, 2], parts: [sweep('guzheng', 0.24, [1], false, 48), drone(9, 0.24)], dyn: 0.85, tempo: 0.92 },
      { s: 'A', parts: [arp('guzheng', '0 . 3 .', 4, 0.27, { c: 57 }), lead('xiao', 0.44, { o: 1 })] },
      { s: 'B', parts: [zither, pad('air', 0.3, { n: 2, c: 57 }), lead('xiao', 0.44), sweep('guzheng', 0.18, [4], true, 60)], dyn: 1.05, rit: 0.12 },
      { s: 'A', parts: [zither, pad('strings', 0.22, { n: 2, c: 57 }), lead('guzheng', 0.4, { o: 1, ring: 1.2 }), beat('block', 72, 'x.......', 0.26, 0.4)] },
      { s: 'A', bars: [4, 8], parts: [zither, lead('xiao', 0.4, { o: 1 }), close('guzheng', 'Am7', 0.34)], dyn: 0.9 },
    ];
  },
});

def({
  id: 'karst', title: 'River Between the Peaks', keys: [2, 0, 5], bpm: 52,
  sect: {
    A: { ch: 'C | Am7 | F | C | Am7 | F | Dm7 G | C', mel: "5~-- 6_1'_ | 3'-- 2'_1'_ | 2'_1'_ 6- 5_6_ | 5--- | 3~-- 5_6_ | 1'- 6_5_ 3 | 2- 3_5_ 2 | 1---" },
    B: { ch: 'Am7 | Em7 | F | C | Dm7 | Am7 | F | G7sus4', mel: "3'~- 5'_3'_ 2' | 3'-- 1'_2'_ | 1'- 2'_1'_ 6 | 5-- 3_5_ | 6- 1'_2'_ 1' | 3'-- 2'_1'_ | 6- 5_6_ 1' | 2'---" },
  },
  form: () => {
    const water = arp('guzheng', '0 1 2 3 4 3 2 3', 4, 0.25, { c: 60, ring: 0.5 });
    return [
      { s: 'A', bars: [0, 2], parts: [pad('strings', 0.26, { n: 2, c: 57 }), sweep('guzheng', 0.24, [1], false, 52), drone(0, 0.26)], dyn: 0.85 },
      { s: 'A', parts: [arp('guzheng', '0 . 2 3', 4, 0.27, { c: 58 }), pad('strings', 0.2, { n: 2, c: 57 }), lead('xiao', 0.44)] },
      { s: 'B', parts: [water, pad('strings', 0.3, { c: 58 }), bass('bass', 0.32), lead('dizi', 0.34), sweep('guzheng', 0.17, [4], false, 57)], dyn: 1.08, rit: 0.12 },
      { s: 'A', parts: [water, pad('strings', 0.26, { c: 57 }), bass('bass', 0.3), lead('guzheng', 0.42, { ring: 1.2 }), lead('xiao', 0.24, { o: 0 })] },
      { s: 'B', bars: [4, 8], parts: [water, pad('strings', 0.26, { c: 58 }), lead('xiao', 0.42)], dyn: 0.95, rit: 0.15 },
      { s: 'A', bars: [6, 8], parts: [arp('guzheng', '0 . 2 3', 4, 0.26, { c: 58 }), lead('xiao', 0.38), close('guzheng', 'C69', 0.34, { top: 'harp' })], dyn: 0.85 },
    ];
  },
});

def({
  id: 'petals', title: 'Falling Petals', keys: [5, 3, 2], bpm: 66,
  sect: {
    A: { ch: 'Fmaj7 | G6 | Em7 | Am7 | Dm7 | G | C | C', mel: "5' 3' 2' 1' | 2'-- 1'_2'_ | 3'~- 5- | 6--- | 6 1' 2' 3' | 2'- 5- | 1'--- | 0---" },
    B: { ch: 'Am7 | Em7 | F | C | Dm7 | Em7 | Fmaj7 | G7sus4', mel: "1'- 3'_2'_ 1' | 2'-- 5 | 6- 1'_6_ 5 | 3-- 5 | 6 1' 2'- | 3'- 2'_3'_ 5' | 3'-- 1' | 2'---" },
  },
  form: (r) => {
    const l = pick(r, ['dizi', 'flute'] as const);
    const fall = arp('harp', '0 4 3 2 1 3 2 1', 4, 0.25, { c: 62, ring: 0.6 });
    return [
      { s: 'A', bars: [0, 4], parts: [fall], dyn: 1.1 },
      { s: 'A', parts: [fall, lead('guzheng', 0.5, { ring: 1 }), pad('air', 0.34, { c: 57 })] },
      { s: 'A', parts: [fall, bass('bass', 0.28), pad('strings', 0.24, { c: 57 }), lead(l, 0.38), guide('cello', 0.24)], breath: 0.4 },
      { s: 'B', parts: [arp('piano', '0 2 3 4 3 2', 4, 0.23, { c: 60 }), pad('strings', 0.3, { c: 58 }), bass('bass', 0.3), guide('cello', 0.3), lead('piano', 0.44, { echo: 'harp' })], dyn: 1.07, rit: 0.12 },
      { s: 'A', parts: [fall, bass('bass', 0.28), pad('strings', 0.26, { c: 57 }), lead('guzheng', 0.38, { ring: 1 }), lead(l, 0.22, { o: 0 }), close('harp', 'C69', 0.32, { top: 'celesta' })], dyn: 0.95 },
    ];
  },
});

// ---- odd places and people ----------------------------------------------------------
def({
  id: 'spore', title: 'Spore Waltz', keys: [5, 3, 0], bpm: 116, meter: 3, echo: 1,
  sect: {
    A: { ch: 'C | C#dim7 | Dm7 | G7 | Em7 | A7 | Dm7 G7 | C', mel: "5_6_ 5 3 | 5_b7_ 5 3 | 4_5_ 4 2 | 7,-- | 3_4_ 3 5 | #1'_7_ 6 5 | 4 6 7 | 1'- 0" },
    B: { ch: 'F | Fm6 | C | A7 | D7 | D7 | G7sus4 | G7', mel: "1'- 6 | b6_1'_ 2' 1' | 5- 3 | #1'-- | #4_6_ 1' 2' | 6- #4 | 5 6 1' | 7- 0" },
  },
  form: () => {
    const oom = [bass('pizz', 0.5, { len: 0.3 }), block('pizz', [1, 2], 0.26, { c: 60, len: 0.4, roll: 0.01 })];
    return [
      { s: 'A', bars: [0, 4], parts: oom, dyn: 0.85 },
      { s: 'A', parts: [...oom, lead('ocarina', 0.4)] },
      { s: 'A', parts: [...oom, lead('ocarina', 0.38), lead('kalimba', 0.32, { o: 1 }), beat('block', 74, 'x..o..', 0.32, 0.4)] },
      { s: 'B', parts: [...oom, pad('pad', 0.24, { c: 57 }), lead('celesta', 0.38)], dyn: 1.04, rit: 0.14, breath: 0.35 },
      { s: 'A', parts: [...oom, lead('ocarina', 0.38), beat('block', 74, 'x..o..', 0.32, 0.4)] },
      { s: 'B', parts: [...oom, pad('strings', 0.2, { c: 57 }), lead('kalimba', 0.42), beat('block', 74, 'x..o..', 0.3, 0.4)], rit: 0.2, breath: 0.5 },
      { s: 'A', parts: [...oom, lead('ocarina', 0.36), lead('celesta', 0.22, { o: 1 }), close('pizz', 'C6', 0.45, { n: 3 })], dyn: 0.92 },
    ];
  },
});

def({
  id: 'village', title: 'Bread and Bells', keys: [2, -5, 0], bpm: 96, echo: 0.75,
  sect: {
    A: { ch: 'C | F G | C | G C | Am | G | C | G C', mel: "1 1_2_ 3 5 | 6_5_ 3_5_ 2- | 1 1_2_ 3 5 | 6_5_ 2_3_ 1- | 6, 6,_1_ 2 3 | 5_3_ 2_1_ 2- | 1 1_2_ 3 5 | 6_5_ 2_3_ 1-" },
    B: { ch: 'Am | Em | F | C | Am | Em | F G | C', mel: "6 6_7_ 1' 6 | 7_6_ 5_6_ 7- | 6_5_ 4_5_ 6 1' | 5- 3- | 6 6_7_ 1' 3' | 2'_1'_ 7_6_ 5- | 4_5_ 6 5_4_ 2 | 1---" },
  },
  form: (r) => {
    const l = pick(r, ['flute', 'fiddle'] as const);
    const strum = arp('harp', '0 2 3 2 0 2 3 2', 4, 0.28, { c: 60, ring: 0.1 });
    const drum = beat('frame', 50, 'x.o.x.oo', 0.24);
    return [
      { s: 'A', bars: [0, 2], parts: [strum], dyn: 0.85 },
      { s: 'A', parts: [strum, lead(l, 0.4, { o: 1 })] },
      { s: 'B', parts: [strum, drum, bass('pizz', 0.42, { fifth: 2, len: 0.4 }), lead(l, 0.38)] },
      { s: 'A', parts: [strum, drum, bass('pizz', 0.42, { fifth: 2, len: 0.4 }), lead('flute', 0.36, { o: 1 }), lead('fiddle', 0.24, { o: 0, p: 0.25 })], dyn: 1.04, breath: 0.2 },
      { s: 'B', parts: [arp('harp', '0 1 2 3 2 3 2 1', 4, 0.26, { c: 60 }), pad('strings', 0.24, { c: 57 }), guide('cello', 0.32), lead('piano', 0.42)], tempo: 0.9, rit: 0.1 },
      { s: 'A', parts: [strum, drum, bass('pizz', 0.42, { fifth: 2, len: 0.4 }), lead(l, 0.4, { o: 1, harm: 'harp', hv: 0.6 }), close('harp', 'C', 0.36, { top: 'musicbox' })], dyn: 1 },
    ];
  },
});

def({
  id: 'geode', title: 'Geode', keys: [0, 2, -3], bpm: 48, echo: 1.5,
  sect: {
    A: { ch: 'Cmaj9 | D/C | Em7 | Cmaj9 | Am9 | D/C | Gmaj7/B | Cmaj9', mel: "5 7 3'- | 2'_6_ #4-- | 3 7 5'- | 3'_2'_ 7-- | 1' 3' 7- | 6- 2'- | 7 #4' 5'- | 3'---" },
    B: { ch: 'Em9 | Em9 | Cmaj7#11 | Cmaj7#11 | Am9 | Bm7 | Cmaj9 | D7sus4', mel: "7-- 5 | #4--- | 0 7 3' #4' | 5'--- | 0 3' 1' 7 | 6-- #4 | 5- 7- | 6---" },
  },
  form: () => [
    { s: 'A', bars: [0, 2], parts: [pad('glass', 0.4, { n: 3, c: 60 }), glints('celesta', 0.18, 0.2, 90)], dyn: 0.75 },
    { s: 'A', parts: [pad('glass', 0.38, { n: 4, c: 58 }), drone(0, 0.24), lead('celesta', 0.36)] },
    { s: 'B', parts: [pad('choir', 0.3, { n: 3, c: 59 }), pad('glass', 0.2, { n: 2, c: 70 }), bass('bass', 0.3), lead('harp', 0.4, { ring: 1.6 }), glints('bell', 0.1, 0.1, 91)], dyn: 1.05 },
    { s: 'A', parts: [pad('glass', 0.38, { n: 4, c: 58 }), pad('choir', 0.18, { n: 2, c: 64 }), bass('bass', 0.28), lead('celesta', 0.34, { harm: 'harp', hv: 0.7 }), close('harp', 'Cmaj9', 0.32, { top: 'bell' })], dyn: 0.95 },
  ],
});

// ---- under the weather, under the trees ------------------------------------------------
def({
  id: 'storm', title: 'The Long Thunder', keys: [2, 0, -3], home: 9, bpm: 72,
  sect: {
    A: { ch: 'Am | Am | F | G | Am | Dm7 | F | E7sus4 E', mel: '6,-- 1_2_ | 3--- | 4- 3_1_ 6, | 2--- | 3-- 5_6_ | 4- 2_1_ 6, | 1- 2_3_ 4 | 3---' },
    B: { ch: 'F | C/E | Dm7 | Am | F | G | Am | E7sus4 E', mel: "1'-- 7_6_ | 5- 3- | 4 6 1' 6 | 3--- | 1'-- 2'_3'_ | 2'- 7- | 1'_7_ 6 3- | 3---" },
  },
  form: () => {
    const run = arp('spic', '0 1 2 1 0 1 3 1', 4, 0.3, { n: 3, c: 52, ring: 0, v0: 1.5, spread: 0.3 });
    const low = bass('basses', 0.34);
    return [
      { s: 'A', bars: [0, 4], parts: [pad('strings', 0.26, { n: 2, c: 52 }), low, strike('roll', [0, 8], 0.16, 4), glints('felt', 0.24, 0.12, 76)], dyn: 0.8 },
      { s: 'A', parts: [run, low, pad('air', 0.3, { n: 2, c: 57 }), lead('horn', 0.4, { p: 0.15 })], dyn: 0.95 },
      { s: 'B', parts: [run, low, pad('trem', 0.22, { n: 3, c: 62 }), strike('timp', [0, 14, 15, 16, 30], 0.3, 2), strike('swell', [-8], 0.1, 9), lead('celli', 0.4, { o: -1, p: -0.2 }), lead('piano', 0.36)], dyn: 1.05, rit: 0.1 },
      { s: 'A', parts: [run, low, pad('strings', 0.28, { n: 3, c: 60 }), strike('timp', [0, 16], 0.28, 2), lead('horn', 0.4, { p: 0.15, harm: 'horn', hv: 0.5 })], dyn: 1.04 },
      { s: 'B', bars: [4, 8], parts: [low, pad('strings', 0.26, { n: 3, c: 57 }), lead('piano', 0.38), strike('gong', [15], 0.12, 8), close('felt', 'Am', 0.3)], dyn: 0.85 },
    ];
  },
});

def({
  id: 'roots', title: 'Under the Old Trees', keys: [0, -2, 3], home: 2, bpm: 54,
  sect: {
    A: { ch: 'Dm9 | Am7 | Fmaj7 | Em7 | Dm9 | Am7 | G | Dm7', mel: "6-- 5_3_ | 5--- | 1'-- 7_6_ | 7--- | 6- 4_3_ 2 | 3- 1- | 2- 7,_1_ 2 | 2---" },
    B: { ch: 'Fmaj7 | C/E | Dm7 | Am7 | Fmaj7 | G | Dm9 | Dm9', mel: "1'- 3'_2'_ 1' | 5--- | 6- 5_4_ 2 | 3--- | 6- 1'- | 7-- 5 | 6--- | 0---" },
  },
  form: (r) => {
    const l = pick(r, ['clarinet', 'xiao'] as const);
    const moss = arp('harp', '0 . 2 . 3 . 1 .', 4, 0.24, { c: 55, ring: 1 });
    return [
      { s: 'A', bars: [0, 2], parts: [pad('pad', 0.32, { n: 3, c: 50 }), drone(2, 0.26)], dyn: 0.8 },
      { s: 'A', parts: [pad('pad', 0.3, { n: 3, c: 52 }), bass('bass', 0.34), lead(l, 0.4, { o: -1 }), glints('harp', 0.2, 0.1, 74)], dyn: 0.9 },
      { s: 'B', parts: [moss, pad('strings', 0.24, { c: 55 }), bass('bass', 0.34), lead('cello', 0.4, { o: -1, p: -0.2 }), guide('horn', 0.18, 53, 0.3)], dyn: 1.02 },
      { s: 'A', parts: [moss, pad('choir', 0.2, { n: 2, c: 60 }), bass('bass', 0.32), lead(l, 0.38, { o: -1 }), lead('felt', 0.22, { o: 0 }), close('harp', 'Dm9', 0.3)], dyn: 0.95 },
    ];
  },
});
