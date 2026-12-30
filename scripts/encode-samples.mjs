// Trim, level-match and compress the raw source samples into the repo's
// public/audio/<inst>/<Note>.mp3 set (32 kHz; piano stereo, the rest mono).
// Dev tool, not app code. Run fetch-samples.sh <work> first, then:
//   python3 scripts/bake-audio.py <work>
//   FFMPEG=<path to ffmpeg> node scripts/encode-samples.mjs <work> public/audio [set ...]
// (no set named = all of them)
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, statSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const S = process.argv[2]; // work dir holding raw/<inst>/...
const FF = process.env.FFMPEG ?? 'ffmpeg';
const OUT = process.argv[3];
if (!S || !OUT) throw new Error('usage: node encode-samples.mjs <work dir> <repo>/public/audio');
const only = process.argv.slice(4);
const SR = 32000;
const NAMES = ['C', 'Cs', 'D', 'Ds', 'E', 'F', 'Fs', 'G', 'Gs', 'A', 'As', 'B'];
const nm = (m) => NAMES[m % 12] + (Math.floor(m / 12) - 1);

// [instrument, source subdir, source file stem, real MIDI pitch]
// VSCO strings/winds name middle C "C3", so their real pitch is the name + 12.
const SETS = {
  piano: { stereo: true, kbps: 72, len: (m) => (m < 50 ? 9 : m < 70 ? 8 : m < 82 ? 6 : 4), norm: false, files: [
    ['C1', 24], ['Fs1', 30], ['C2', 36], ['Ds2', 39], ['Fs2', 42], ['A2', 45], ['C3', 48], ['Ds3', 51], ['Fs3', 54], ['A3', 57],
    ['C4', 60], ['Ds4', 63], ['Fs4', 66], ['A4', 69], ['C5', 72], ['Ds5', 75], ['Fs5', 78], ['A5', 81], ['C6', 84], ['Fs6', 90], ['C7', 96],
  ].map(([f, m]) => ['piano', f + '.flac', m]) },
  harp: { kbps: 48, len: (m) => (m < 50 ? 6 : m < 70 ? 5 : 3.5), norm: 'pluck', files: [
    ['D2_mf', 38], ['A2_mf', 45], ['E3_mf', 52], ['G3_mf', 55], ['B3_mf', 59], ['D4_mf', 62], ['F4_mf', 65], ['A4_mf', 69],
    ['C5_mf', 72], ['E5_mf', 76], ['G5_mf', 79], ['B5_mf', 83], ['D6_mf', 86],
  ].map(([f, m]) => ['harp', f + '.wav', m]) },
  cello: { kbps: 48, len: () => 7.5, norm: 'sus', files: [
    ['C1', 36], ['E1', 40], ['G1', 43], ['B1', 47], ['D2', 50], ['F2', 53], ['A2', 57], ['C3', 60], ['E3', 64],
  ].map(([f, m]) => ['cello', f + '.wav', m]) },
  // string ensemble: cello section at the bottom, violas in the middle, violins on top
  strings: { kbps: 48, len: () => 7.5, norm: 'sus', files: [
    ['cello', 'G1', 43], ['cello', 'B1', 47], ['viola', 'D2', 50], ['viola', 'E2', 52], ['viola', 'G2', 55], ['viola', 'B2', 59],
    ['viola', 'D3', 62], ['viola', 'F3', 65], ['viola', 'A3', 69], ['violin', 'C4', 72], ['violin', 'E4', 76], ['violin', 'G4', 79],
  ].map(([d, f, m]) => [d, f + '.wav', m]) },
  flute: { kbps: 48, len: () => 6, norm: 'sus', files: [
    ['C3', 60], ['E3', 64], ['A3', 69], ['C4', 72], ['E4', 76], ['A4', 81], ['C5', 84], ['E5', 88],
  ].map(([f, m]) => ['flute', f + '.wav', m]) },
  // --- files named by their pitch; `tune` = cents each recording is off (measured) ---
  horn: { kbps: 40, len: () => 5.5, norm: 'sus', files: notes('horn', [43, 48, 53, 57, 60, 74]) },
  basses: { kbps: 40, len: () => 6.5, norm: 'sus', files: notes('basses', [30, 34, 36, 44, 49]) },
  celli: { kbps: 48, len: () => 5.5, norm: 'sus', files: notes('celli', [36, 43, 50, 57, 64], { 57: -5, 64: 25 }) },
  spic: { kbps: 48, len: (m) => (m < 50 ? 1 : 0.8), norm: 'pluck', files: notes('spic', [36, 43, 50, 57, 64, '43b', '50b', '57b'], { 36: 7, 57: 5, '43b': 7, '50b': -22, '57b': 6 }) },
  trem: { kbps: 40, len: () => 5, norm: 'sus', files: notes('trem', [47, 53, 59, 65, 72, 79], { 47: 33, 53: 13, 65: 20 }) },
  oboe: { kbps: 40, len: () => 4.2, norm: 'sus', files: notes('oboe', [58, 65, 70, 77, 82]) },
  clarinet: { kbps: 40, len: () => 4.4, norm: 'sus', files: notes('clarinet', [50, 58, 65, 70, 77], { 58: 5 }) },
  ocarina: { kbps: 40, len: () => 3.8, norm: 'sus', files: notes('ocarina', [69, 75, 81, 84], { 69: -5, 81: 12, 84: 16 }) },
  glass: { kbps: 40, len: () => 7, norm: 'sus', skip: 0.35, files: notes('glass', [64, 74, 81]) },
  bell: { kbps: 40, len: (m) => (m < 70 ? 4.5 : 3), norm: 'pluck', files: notes('bell', [60, 68, 76, 84, 92], { 60: 13 }) },
  celesta: { kbps: 48, len: () => 2.2, norm: 'pluck', files: notes('celesta', [84, 91, 96], { 84: 12, 91: 12, 96: 15 }) },
  kalimba: { kbps: 48, len: () => 1.4, norm: 'pluck', files: notes('kalimba', [66, 71, 75, 78], { 66: 16, 71: 18, 75: 9, 78: 14 }) },
  zither: { kbps: 48, len: (m) => (m < 70 ? 4 : 2.8), norm: 'pluck', files: notes('zither', [47, 54, 61, 68, 73, 78, 83], { 54: -10, 61: 37 }) },
  brass: { kbps: 48, len: () => 1, norm: 'pluck', files: notes('brass', [41, 46, 53, 58, 65], { 53: -13, 65: -10 }) },
  chimes: { kbps: 40, len: () => 5.5, norm: 'pluck', files: notes('chimes', [62, 74]) },
  // painted by bake-audio.py (stereo)
  choir: { kbps: 56, stereo: true, len: () => 7.2, norm: 'keep', files: [48, 55, 60, 67, 72].map((m) => ['baked', `choir_${m}.wav`, m]) },
  pad: { kbps: 48, stereo: true, len: () => 7.2, norm: 'keep', files: [41, 48, 55, 62, 69].map((m) => ['baked', `pad_${m}.wav`, m]) },
  // --- hits and loops, by name ---
  drums: { kbps: 48, len: (n) => ({ roll: 5, taiko1: 1.2, taiko2: 1.2, taiko3: 1.2, bd1: 1.6, bd2: 2.2, frame1: 1.2, frame2: 1.2, frame3: 0.8 })[n] ?? 2.6, norm: 'peak',
    files: ['timp1', 'timp2', 'timp3', 'timps', 'roll', 'taiko1', 'taiko2', 'taiko3', 'bd1', 'bd2', 'frame1', 'frame2', 'frame3'].map((n) => ['drums', n + '.wav', n]) },
  metal: { kbps: 40, len: (n) => ({ gong: 9, swell: 9, bow1: 7, bow2: 7 })[n], norm: 'peak', files: ['gong', 'swell', 'bow1', 'bow2'].map((n) => ['metal', n + '.wav', n]) },
  clock: { kbps: 48, len: (n) => (n === 'anvil' ? 1.3 : 0.35), norm: 'peak', files: ['wood1', 'wood2', 'anvil'].map((n) => ['clock', n + '.wav', n]) },
  amb: { kbps: 56, stereo: true, len: () => 99, norm: 'keep', fade: 0,
    files: ['rain', 'surf', 'canopy', 'stream'].map((n) => ['baked', `loop_${n}.wav`, n]) },
  dark: { dir: 'amb', kbps: 48, stereo: true, len: () => 99, norm: 'keep', fade: 0, files: ['roof', 'wind', 'cave', 'deep', 'embers'].map((n) => ['baked', `loop_${n}.wav`, n]) },
  fire: { dir: 'amb', kbps: 40, len: () => 99, norm: 'keep', fade: 0, files: [['baked', 'loop_fire.wav', 'fire'], ['baked', 'wave_1.wav', 'wave1'], ['baked', 'wave_2.wav', 'wave2'], ['baked', 'wave_3.wav', 'wave3']] },
};
/** [folder, file, pitch, second take?, cents off] for files named by their MIDI pitch. */
function notes(dir, list, tune = {}) {
  return list.map((n) => [dir, n + '.wav', parseInt(n, 10), /b$/.test(n) ? '_b' : '', tune[n] ?? 0]);
}

function decode(file) {
  const buf = execFileSync(FF, ['-nostdin', '-v', 'quiet', '-i', file, '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'pipe'] });
  return new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4);
}
const rms = (x, a, b) => { let s = 0; b = Math.min(b, x.length); for (let i = a; i < b; i++) s += x[i] * x[i]; return Math.sqrt(s / Math.max(1, b - a)); };

let total = 0;
const report = [];
// piano: one gain for the whole set (keeps the instrument's own register balance)
let pianoPeak = 0;
if (!only.length || only.includes('piano')) for (const [d, f] of SETS.piano.files) { const x = decode(join(S, 'raw', d, f)); for (const v of x) pianoPeak = Math.max(pianoPeak, Math.abs(v)); }

const cleaned = new Set();
for (const [inst, set] of Object.entries(SETS)) {
  if (only.length && !only.includes(inst)) continue;
  const dir = join(OUT, set.dir ?? inst);
  if (!cleaned.has(dir) && !set.dir) rmSync(dir, { recursive: true, force: true });
  cleaned.add(dir);
  mkdirSync(dir, { recursive: true });
  for (const [d, f, midi, take = '', cents = 0] of set.files) {
    const named = typeof midi === 'string';
    const src = join(S, 'raw', d, f);
    const x = decode(src);
    let peak = 0;
    for (const v of x) peak = Math.max(peak, Math.abs(v));
    let onset = 0;
    for (let i = 0; i < x.length; i++) if (Math.abs(x[i]) > peak * 0.02) { onset = i; break; }
    const start = set.fade === 0 ? 0 : Math.max(0, onset / SR - 0.006) + (set.skip ?? 0);
    const len = Math.min(set.len(midi), x.length / SR - start);
    let gainDb;
    if (!set.norm) gainDb = 20 * Math.log10(0.7 / pianoPeak);
    else if (set.norm === 'keep') gainDb = 0;
    else if (set.norm === 'peak') gainDb = 20 * Math.log10(0.85 / peak);
    else {
      // level-match: a pluck by its first half second, a sustain by its body
      const a = onset + (set.norm === 'pluck' ? 0 : Math.floor(0.4 * SR));
      const r = rms(x, a, a + Math.floor((set.norm === 'pluck' ? 0.5 : 2) * SR));
      gainDb = 20 * Math.log10((set.norm === 'pluck' ? 0.12 : 0.1) / r);
      gainDb = Math.min(gainDb, 20 * Math.log10(0.89 / peak));
    }
    const fade = set.fade ?? Math.min(1.5, len * 0.3);
    const out = join(dir, (named ? midi : nm(midi) + take) + '.mp3');
    // out of tune at the source: play it that much faster or slower
    const tune = cents ? `asetrate=${(48000 * 2 ** (-cents / 1200)).toFixed(3)},aresample=${SR},` : '';
    execFileSync(FF, ['-nostdin', '-v', 'error', '-y', '-ss', start.toFixed(4), '-t', len.toFixed(3), '-i', src,
      '-af', `${tune && 'aresample=48000,'}${tune}volume=${gainDb.toFixed(2)}dB${fade ? `,afade=t=out:st=${(len - fade).toFixed(3)}:d=${fade.toFixed(3)}` : ''}`,
      '-ac', set.stereo ? '2' : '1', '-ar', String(SR), '-c:a', 'libmp3lame', '-b:a', set.kbps + 'k', '-map_metadata', '-1', out], { stdio: ['ignore', 'pipe', 'pipe'] });
    const sz = statSync(out).size;
    total += sz;
    report.push(`${inst.padEnd(8)} ${(named ? midi : nm(midi)).padEnd(6)} ${named ? '   ' : String(midi).padStart(3)}  ${len.toFixed(1)}s  gain ${gainDb.toFixed(1).padStart(6)} dB  ${(sz / 1024).toFixed(0).padStart(4)} KB`);
  }
}
console.log(report.join('\n'));
for (const inst of readdirSync(OUT)) {
  const t = readdirSync(join(OUT, inst)).reduce((s, f) => s + statSync(join(OUT, inst, f)).size, 0);
  console.log(`${inst}: ${(t / 1024).toFixed(0)} KB`);
}
console.log(`written ${(total / 1024 / 1024).toFixed(2)} MB`);
