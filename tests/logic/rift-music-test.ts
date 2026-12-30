// The rifts' music, checked without playing it: every tune keeps the rules of the
// shared harmony (src/rifts/audio/harmony.ts), so that the last fight can lay the
// four on top of each other, and the city's score plays through a visit in key,
// within a phone's voices, and leaves nothing behind.
//   npx esbuild tests/logic/rift-music-test.ts --bundle --platform=node --format=esm --outfile=/tmp/rift-music-test.mjs && node /tmp/rift-music-test.mjs
import { LayerPlayer } from '../../src/engine/audio/Layers';
import type { MNote } from '../../src/engine/audio/score';
import { mod12 } from '../../src/engine/audio/theory';
import { CALL, CITY, REPLY } from '../../src/rifts/audio/city';
import { HOME, MIRROR, chordAt } from '../../src/rifts/audio/harmony';
import type { Tune } from '../../src/rifts/audio/harmony';
import type { Now } from '../../src/rifts/audio/theme';

let fail = 0;
const ok = (c: boolean, what: string): void => { if (!c) { fail++; console.log('FAIL', what); } };
const WHITE = [0, 2, 4, 5, 7, 9, 11], FIVE = [0, 2, 4, 7, 9];

// 1. the rules of a tune
const tunes: Record<string, Tune> = { call: CALL, reply: REPLY };
for (const [name, t] of Object.entries(tunes)) {
  ok(t.length % 8 === 0, `${name}: ${t.length} bars, not a multiple of 8`);
  t.forEach((bar, n) => bar.forEach((x) => {
    for (const m of [x.m, MIRROR - x.m]) {
      const pc = mod12(m), where = `${name}, bar ${n + 1}`;
      ok(WHITE.includes(pc), `${where}: ${m} is off the scale`);
      if (x.d <= 1) continue;
      ok(FIVE.includes(pc), `${where}: a long ${m}`);
      // a held note may be a colour of its chord, never a semitone under or over its root, third or fifth
      if (x.d >= 2) ok(chordAt(n, x.at).pcs.slice(0, 3).every((c) => c === pc || ![1, 11].includes(mod12(pc - c)) || c === chordAt(n).root), `${where}: ${m} rubs against ${chordAt(n, x.at).sym}`);
    }
  }));
}
// call and mirror together never make a semitone that lasts
CALL.forEach((bar, n) => bar.forEach((a) => bar.forEach((b) => {
  const over = Math.min(a.at + a.d, b.at + b.d) - Math.max(a.at, b.at);
  if (over > 0.6) ok(![1, 11].includes(mod12(a.m - (MIRROR - b.m))), `bar ${n + 1}: the two halves rub`);
})));

// 2. a visit, against a pretend audio context
class Param { value = 1; cancelScheduledValues(): void { /* */ } setValueAtTime(v: number): void { this.value = v; } linearRampToValueAtTime(v: number): void { this.value = v; } setTargetAtTime(v: number): void { this.value = v; } }
let made = 0, freed = 0;
const ctx = { currentTime: 0, createGain: () => { made++; let gone = false; return { gain: new Param(), connect: (x: unknown) => x, disconnect: () => { if (!gone) freed++; gone = true; } }; } };
const heard: { at: number; n: MNote }[] = [];
const p = new LayerPlayer({ ctx: ctx as unknown as BaseAudioContext, bus: {} as AudioNode, note: (n, at) => { heard.push({ at, n }); }, free: () => { /* */ }, leave: () => { /* */ } });
const now: Now = { up: 1, camp: false, energy: 1, omen: 0, danger: 0, lean: true };
const run = (secs: number, o: Partial<Now>): void => {
  Object.assign(now, o);
  p.heat(now.danger);
  CITY.faders(now, (id, v, s) => p.fade(id, v, s));
  for (const to = ctx.currentTime + secs; ctx.currentTime < to;) { ctx.currentTime += 0.12; p.pump(ctx.currentTime, 0.9); }
};
const SKIN = new Set(['tom', 'frame', 'bdrum', 'swell', 'timp']);
p.start(CITY.road(now), { tonic: HOME, seed: 7 });
const ids = new Set(CITY.road(now).layers.filter((l) => l.fader !== undefined).map((l) => l.id));
CITY.faders(now, (id) => ok(ids.has(id), `no layer "${id}" with a fader`));
for (const d of [0, 0.3, 0.5, 0.75, 1, 0]) for (const up of [1, -1] as const) run(24, { danger: d, up });
run(12, { camp: true }); run(150, { camp: false });
for (const { n } of heard) {
  if (!SKIN.has(n.i)) ok(WHITE.includes(mod12(n.m)), `${n.i} plays ${n.m}`);
  ok(n.m >= 24 && n.m <= 96 && n.v > 0 && n.v <= 1.2, `${n.i} ${n.m} at ${n.v.toFixed(2)}`);
}
// what a phone sounds at once (roughly: each note and its release)
const TAIL: Record<string, number> = { pad: 4, bass: 2, harp: 2.2, strings: 1.5, celli: 0.7, basses: 1.2, spic: 0.5, trem: 1.5, tom: 1, frame: 0.8, timp: 1.2, bdrum: 1 };
const ev = heard.flatMap(({ at, n }) => [[at, 1], [at + (SKIN.has(n.i) ? 0 : n.d) + (TAIL[n.i] ?? 0.5), -1]]).sort((a, b) => a[0] - b[0]);
let live = 0, peak = 0;
for (const [, d] of ev) { live += d; peak = Math.max(peak, live); }
ok(peak <= 40, `${peak} voices at once`);
run(12, { omen: 0.9 });
p.end('won'); run(12, { omen: 0 });
ok(p.idle && made === freed, `left behind: ${made - freed}`);
console.log(fail ? `${fail} FAILED` : `rift music: all good (${heard.length} notes, ${peak} voices at once)`);
process.exit(fail ? 1 : 0);
