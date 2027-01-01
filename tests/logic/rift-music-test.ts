// The rifts' music, checked without playing it: every tune keeps the rules of the
// shared harmony (src/rifts/audio/harmony.ts), so that the last fight can lay the
// four on top of each other; every score plays through its visit and its boss in
// key and within a phone's voices; time turns round on the very note; a boss fight
// is silent where it should be; and nothing is left behind.
//   npx esbuild tests/logic/rift-music-test.ts --bundle --platform=node --format=esm --outfile=/tmp/rift-music-test.mjs && node /tmp/rift-music-test.mjs
import type { AudioEngine } from '../../src/engine/Audio';
import type { Kit } from '../../src/engine/audio/Guest';
import { LayerPlayer } from '../../src/engine/audio/Layers';
import type { LayeredScore } from '../../src/engine/audio/Layers';
import type { Inst, MNote } from '../../src/engine/audio/score';
import { mod12 } from '../../src/engine/audio/theory';
import { CALL, CITY, REPLY } from '../../src/rifts/audio/city';
import { CLOCK, STRIKES, WEIGHTS, WINDING } from '../../src/rifts/audio/clock';
import { FX } from '../../src/rifts/audio/fx';
import type { FxTable, RiftSfx } from '../../src/rifts/audio/fx';
import { BOSS_FX, WARN_SECS } from '../../src/rifts/audio/fxBoss';
import { CHIMES, GIANT, WALTZ } from '../../src/rifts/audio/giant';
import { HOME, MIRROR, broad, chordAt, inBars } from '../../src/rifts/audio/harmony';
import type { Tune } from '../../src/rifts/audio/harmony';
import { AGAIN, COMES, RiftAudio } from '../../src/rifts/audio/index';
import type { BossMood, Mood, Where } from '../../src/rifts/audio/index';
import { BRUSH, INK } from '../../src/rifts/audio/ink';
import { NetherAudio } from '../../src/rifts/audio/nether';
import { LEADS, NETHER, NETHER_CHORDS } from '../../src/rifts/audio/netherTheme';
import type { Now, Spot, Theme } from '../../src/rifts/audio/theme';
import { PATCH } from '../../src/rifts/audio/patch';
import { WALTZ_IN_FOUR, fourTogether } from '../../src/rifts/audio/together';

let fail = 0;
const ok = (c: boolean, what: string): void => { if (!c) { fail++; if (fail < 40) console.log('FAIL', what); } };
const WHITE = [0, 2, 4, 5, 7, 9, 11], FIVE = [0, 2, 4, 7, 9], MINOR = [0, 2, 4, 5, 7, 9, 10];

// 1. the rules of a tune (a waltz's beat is longer than theirs: every one of its counts)
const tunes: Record<string, [Tune, number]> = {
  call: [CALL, 1], reply: [REPLY, 1], brush: [BRUSH, 1], winding: [WINDING, 1], strikes: [STRIKES, 1], weights: [WEIGHTS, 1],
  waltz: [WALTZ_IN_FOUR, 1], chimes: [inBars(CHIMES, 3, 4), 1],
};
for (const [name, [t, short]] of Object.entries(tunes)) {
  ok(t.length % 8 === 0, `${name}: ${t.length} bars, not a multiple of 8`);
  t.forEach((bar, n) => bar.forEach((x) => {
    for (const m of [x.m, MIRROR - x.m]) {
      const pc = mod12(m), where = `${name}, bar ${n + 1}`;
      ok(WHITE.includes(pc), `${where}: ${m} is off the scale`);
      if (x.d <= short) continue;
      ok(FIVE.includes(pc), `${where}: a long ${m}`);
      // a held note may be a colour of its chord, never a semitone under or over its root, third or fifth
      if (x.d >= 2) ok(chordAt(n, x.at).pcs.slice(0, 3).every((c) => c === pc || ![1, 11].includes(mod12(pc - c)) || c === chordAt(n).root), `${where}: ${m} rubs against ${chordAt(n, x.at).sym}`);
    }
  }));
}
for (const [name, t] of [['brush', BRUSH], ['waltz', WALTZ]] as const) ok(t.every((b) => b.every((x) => FIVE.includes(mod12(x.m)))), `${name} leaves the five notes`);
const lasting = (a: Tune[number][number], b: Tune[number][number]): number => Math.min(a.at + a.d, b.at + b.d) - Math.max(a.at, b.at);
// call and mirror together never make a semitone that lasts
CALL.forEach((bar, n) => bar.forEach((a) => bar.forEach((b) => { if (lasting(a, b) > 0.6) ok(![1, 11].includes(mod12(a.m - (MIRROR - b.m))), `bar ${n + 1}: the two halves rub`); })));
// nor do any two of the four, laid over each other as written or with one of them read backwards
const four: Record<string, Tune> = { city: CALL, ink: BRUSH, clock: WINDING, giant: WALTZ_IN_FOUR, wound: WINDING.map((b) => b.map((x) => ({ ...x, at: 4 - x.at - x.d }))) };
let rubs = 0;
for (const [i, a] of Object.entries(four)) for (const [j, b] of Object.entries(four)) if (i < j) {
  ok(a.length === 16 && b.length === 16, `${i}, ${j}: not sixteen bars`);
  a.forEach((bar, n) => bar.forEach((x) => b[n].forEach((y) => { const over = lasting(x, y); if (over > 0.05 && [1, 11].includes(mod12(x.m - y.m))) { rubs += over; ok(over <= 0.75, `bar ${n + 1}: ${i} and ${j} rub for ${over} beats`); } })));
}
ok(rubs < 8, `the four rub for ${rubs} beats in all`);
// (they are different tunes: no two open alike)
{ const open = Object.values(four).slice(0, 4).map((t) => t[0].map((x) => x.m).join(' ')); ok(new Set(open).size === 4, 'two of the four open alike'); }
ok(broad(CALL).length === 32 && broad(CALL).every((b) => b.every((x) => x.at >= 0 && x.at < 4)), 'broad()');
// the Nether's five leads over its own eight chords
for (const [spot, t] of Object.entries(LEADS)) {
  ok(t.length === 8, `${spot}: ${t.length} bars`);
  t.forEach((bar, n) => bar.forEach((x) => {
    ok(MINOR.includes(mod12(x.m)), `${spot}, bar ${n + 1}: ${x.m} is off the scale`);
    if (x.d >= 2) ok(NETHER_CHORDS[n].pcs.every((c) => ![1, 11].includes(mod12(x.m - c))), `${spot}, bar ${n + 1}: ${x.m} rubs against ${NETHER_CHORDS[n].sym}`);
  }));
}

// 2. visits and fights, against a pretend audio context
class Param {
  value = 1;
  log: [number, number][] = [];
  cancelScheduledValues(): void { /* */ }
  setValueAtTime(v: number, t = 0): void { this.value = v; this.log.push([t, v]); }
  linearRampToValueAtTime(v: number, t = 0): void { this.value = v; this.log.push([t, v]); }
  exponentialRampToValueAtTime(v: number): void { this.value = v; }
  setTargetAtTime(v: number): void { this.value = v; }
}
let made = 0, freed = 0;
const node = (): Record<string, unknown> => {
  made++;
  let gone = false;
  return { gain: new Param(), frequency: new Param(), Q: new Param(), curve: null, connect: (x: unknown) => x, disconnect: () => { if (!gone) freed++; gone = true; } };
};
const ctx = { currentTime: 0, createGain: node, createWaveShaper: node };
type Heard = { at: number; n: MNote; to: unknown };
let heard: Heard[] = [];
const SKIN = new Set(['tom', 'frame', 'bdrum', 'swell', 'timp', 'tick', 'anvil', 'gong', 'roll', 'bangu', 'daluo', 'xiaoluo', 'naobo']);
const TAIL: Record<string, number> = { pad: 4, bass: 2, harp: 2.2, strings: 1.5, celli: 0.7, basses: 1.2, spic: 0.5, trem: 1.5, tom: 1, frame: 0.8, timp: 1.2, bdrum: 1, guzheng: 0.9, musicbox: 1.4, bell: 2.2, chime: 3, tick: 0.3, anvil: 0.8, gong: 5, roll: 1, brass: 0.4, celesta: 1, pizz: 0.2 };
/** what a phone sounds at once (roughly: each note and its release) */
const voices = (notes: Heard[]): number => {
  const ev = notes.flatMap(({ at, n }) => [[at, 1], [at + (SKIN.has(n.i) ? 0 : n.d) + (TAIL[n.i] ?? 0.5), -1]]).sort((a, b) => a[0] - b[0]);
  let live = 0, peak = 0;
  for (const [, d] of ev) { live += d; peak = Math.max(peak, live); }
  return peak;
};
const fresh = (): Now => ({ up: 1, camp: false, energy: 1, omen: 0, danger: 0, lean: true, colour: 1, time: 1, small: 0, inside: 0, act: 0, health: 1, side: 1, tune: 0, stage: 0, spot: 'glass', lead: 'glass', tide: 0 });
const player = (): LayerPlayer => new LayerPlayer({ ctx: ctx as unknown as BaseAudioContext, bus: {} as AudioNode, note: (n, at, to) => { heard.push({ at, n, to }); }, free: () => { /* */ }, leave: () => { /* */ } });
const inKey = (what: string, scale: number[]): void => {
  for (const { n } of heard) {
    if (!SKIN.has(n.i)) ok(scale.includes(mod12(n.m)), `${what}: ${n.i} plays ${n.m}`);
    ok(n.m >= 24 && n.m <= 100 && n.v > 0 && n.v <= 1.45 && n.d > 0, `${what}: ${n.i} ${n.m} at ${n.v.toFixed(2)} for ${n.d.toFixed(2)}`);
  }
};
let total = 0, most = 0;
const themes: [string, Theme][] = [['city', CITY], ['ink', INK], ['clock', CLOCK], ['giant', GIANT], ['nether', NETHER]];
for (const [id, th] of themes) {
  const now = fresh(), p = player(), scale = id === 'nether' ? MINOR : WHITE;
  const run = (secs: number, o: Partial<Now>): void => {
    Object.assign(now, o);
    p.heat(now.danger);
    th.faders(now, (l, v, s) => p.fade(l, v, s));
    for (const to = ctx.currentTime + secs; ctx.currentTime < to;) { ctx.currentTime += 0.12; p.pump(ctx.currentTime, 0.9); }
  };
  const known = (s: LayeredScore): void => {
    const ids = new Set(s.layers.filter((l) => l.fader !== undefined).map((l) => l.id));
    th.faders(now, (l) => ok(ids.has(l), `${id}: no layer "${l}" with a fader`));
    ok(new Set(s.layers.map((l) => l.id)).size === s.layers.length, `${id}: two layers of one name`);
  };
  heard = [];
  known(th.road(now));
  p.start(th.road(now), { tonic: HOME, seed: 7 });
  const peaks: number[] = [];
  const spots: Spot[] = ['glass', 'hearth', 'moss', 'bone', 'upflow'];
  for (const [i, d] of [0, 0.3, 0.5, 0.75, 1, 0].entries()) for (const up of [1, -1] as const) {
    const from = heard.length;
    run(24, { danger: d, up, small: up < 0 ? 1 : 0, lead: spots[i % 5], tide: [0, 0.4, 0.7, 1, 0.5, 0.2][i] });
    peaks.push(voices(heard.slice(from)));
  }
  run(12, { camp: true }); run(150, { camp: false });
  inKey(`${id}, road`, scale);
  ok(Math.max(...peaks) <= 40, `${id}, road: ${Math.max(...peaks)} voices at once`);
  most = Math.max(most, ...peaks);
  const used = new Set(heard.map((h) => h.n.i));
  for (const i of used) ok([...th.calm, ...th.fight].includes(i as never), `${id}: ${i} is played but never sent for`);
  total += heard.length;
  if (th.boss) {
    heard = [];
    Object.assign(now, { act: 1, danger: 0.8 });
    const score = th.boss(now);
    known(score);
    p.start(score, { tonic: HOME, seed: 3, phase: 0 });
    for (const ph of th.after ? [0, 1, 2, 3, 4] : [0, 1, 2, 3]) {
      const from = heard.length;
      now.act = Math.min(4, ph + 1);
      if (ph) p.phase(ph);
      for (const side of [1, -1, 1] as const) run(9, { side, time: side, danger: 0.7 + 0.1 * ph });
      const some = heard.slice(from);
      ok(some.length > 60, `${id}, boss ${ph}: only ${some.length} notes`);
      ok(voices(some) <= 44, `${id}, boss ${ph}: ${voices(some)} voices at once`);
      most = Math.max(most, voices(some));
    }
    inKey(`${id}, boss`, WHITE);
    const from = heard.length, t0 = ctx.currentTime;
    p.end('won');
    const end = heard.slice(from), lastStart = Math.max(...end.map((h) => h.at)) - t0, over = Math.max(...end.map((h) => h.at + h.n.d)) - t0;
    ok(lastStart > 3 && over > 4 && over < 9, `${id}: its ending lasts ${over.toFixed(1)} s`);
    // (whatever is still held at the very end)
    const home = end.filter((h) => !SKIN.has(h.n.i) && h.n.d > 1 && h.at + h.n.d - t0 > over - 0.7);
    ok(home.length > 3 && home.some((h) => mod12(h.n.m) === 6) && home.every((h) => [2, 6, 9].includes(mod12(h.n.m))), `${id}: it does not come home in major`);
    for (const i of new Set(heard.map((h) => h.n.i))) ok(i === 'backbell' || (th.foe as readonly string[]).includes(i), `${id}: ${i} is in the boss's score and never sent for`);
    total += heard.length;
  } else p.stop(0.5);
  run(16, { omen: 0, act: 0 });
  ok(p.idle, `${id}: still playing`);
}
ok(made === freed, `left behind: ${made - freed}`);

// 3. time: it stops, and goes back through the notes it has just played
{
  // (what was torn off the page never sounds: a layer's node is left when that happens)
  const left = new Map<unknown, number>();
  const p = new LayerPlayer({ ctx: ctx as unknown as BaseAudioContext, bus: {} as AudioNode, note: (n, at, to) => { heard.push({ at, n, to }); }, free: () => { /* */ }, leave: (to) => { if (!left.has(to)) left.set(to, ctx.currentTime); } });
  const S = CLOCK.road(fresh());
  heard = [];
  const go = (secs: number): void => { for (const to = ctx.currentTime + secs; ctx.currentTime < to;) { ctx.currentTime += 0.1; p.pump(ctx.currentTime, 0.9); } };
  p.start(S, { tonic: HOME, seed: 1, heat: 0 });
  go(9.3); const t1 = ctx.currentTime; p.go(-1); go(6); const t2 = ctx.currentTime; p.go(0); go(4); const t3 = ctx.currentTime; p.go(1); go(8);
  heard = heard.filter((h) => h.at < (left.get(h.to) ?? 1e9) + 0.27).sort((x, y) => x.at - y.at);
  const wound = (from: number, to: number): number[] => heard.filter((h) => (h.n.i === 'celesta' || h.n.i === 'backbell' && h.n.v > 0.35) && h.at >= from && h.at < to).map((h) => h.n.m);
  const before = wound(0, t1 + 0.25), back = wound(t1 + 0.25, t2);
  ok(back.length > 4 && [...before].reverse().join(' ').includes(back.join(' ')), `backwards: ${before.join(' ')} | ${back.join(' ')}`);
  const still = heard.filter((h) => h.at > t2 + 0.3 && h.at < t3 && h.n.i !== 'tick');
  ok(!still.length, `something plays while time stands: ${[...new Set(still.map((h) => h.n.i))].join(' ')}`);
  ok(heard.some((h) => h.at > t2 + 0.6 && h.at < t3 && h.n.i === 'tick'), 'the ticking stops');
  const on = heard.find((h) => h.at >= t3 && h.n.i !== 'tick');
  ok(!!on && on.at - t3 < 0.6, 'it does not go on at once');
  // and the clock on the wall keeps its beat through all of it
  const ticks = [...new Set(heard.filter((h) => h.n.i === 'tick' && h.n.m > 84).map((h) => Math.round((h.at - heard[0].at) * 20) / 20))].sort((x, y) => x - y);
  for (let i = 1; i < ticks.length; i++) ok(Math.abs((ticks[i] - ticks[0]) / 0.5 - Math.round((ticks[i] - ticks[0]) / 0.5)) < 0.12, `a tick at ${ticks[i]}`);
  p.stop(0.1); go(2);
}

// 4. a whole fight, through RiftAudio: when it is silent, and for how long
const kit = {
  ctx, lean: true, music: {}, sfx: {}, amb: {}, musicOn: () => true, soundOn: () => true,
  open: (_p: string, _v: number, o: { at?: number } = {}) => ({ t: o.at ?? ctx.currentTime, out: {}, nodes: [], srcs: [] }), seal: () => { /* */ },
  nz: () => { /* */ }, tn: () => { /* */ }, fm: () => { /* */ }, vox: () => { /* */ }, creak: () => { /* */ }, knock: () => { /* */ }, strike: () => { /* */ },
  grains: () => new Float32Array(8), turn: () => 0, gate: () => true, note: (n: MNote, at: number, to: unknown) => { heard.push({ at, n, to }); }, need: () => { /* */ }, fetch: () => {}, has: () => false,
  free: () => { /* */ }, forget: () => { /* */ }, duck: () => { /* */ }, roll: () => { /* */ }, wind: () => false, room: () => { /* */ }, bed: (name: string) => { beds.add(name); }, bedStop: (name: string) => { beds.delete(name); },
  loopSrc: node, filt: node, tidy: () => { /* */ },
} as unknown as Kit;
const beds = new Set<string>();
const engine = { kit: () => kit, lodge: () => { /* */ } } as unknown as AudioEngine;
const calm: Mood = { part: 1, foes: 0, heat: 0, boss: null, camp: false };
for (const id of ['city', 'ink', 'clock', 'giant'] as Where[]) {
  made = freed = 0;
  RiftAudio.preload(engine, id);
  await new Promise((r) => setTimeout(r, 20));
  const R = new RiftAudio(engine, id), ear = { x: 0, y: 0, z: 0, yaw: 0 };
  heard = [];
  R.enter();
  const go = (secs: number, m: Partial<Mood>): void => { for (const to = ctx.currentTime + secs; ctx.currentTime < to;) { ctx.currentTime += 0.1; R.update(0.1, { ...calm, ...m }, ear); R.pump(ctx.currentTime, 0.9, false); } };
  /** notes that will be heard: written from here on, or on a page that was not torn off */
  const after = (t: number, i: number): number => { const n = heard.slice(i).filter((h) => h.at >= t - 0.02); return n.length ? Math.min(...n.map((h) => h.at)) - t : 99; };
  const boss = (o: Partial<BossMood>): Partial<Mood> => ({ boss: { phase: 1, health: 1, x: 5, y: 0, z: 5, ...o } });
  go(12, {});
  go(8, boss({ phase: 0, door: 1 }));
  let t = ctx.currentTime, i = heard.length;
  go(8, boss({}));
  ok(Math.abs(after(t, i) - 2.1) < 0.15, `${id}: ${after(t, i).toFixed(2)} s of silence at the door`);
  for (const [phase, health] of [[2, 0.6], [3, 0.3], [3, 0.1]] as const) {
    t = ctx.currentTime; i = heard.length;
    go(6, boss({ phase, health }));
    ok(after(t, i) < 2.2, `${id}: stage ${phase} (${health}) comes after ${after(t, i).toFixed(2)} s`);
  }
  if (id === 'city') { const s = R.bell(); ok(s > 4 && s < 4.9, `the world turns ${s.toFixed(2)} s after the bell is asked for`); go(1, boss({ phase: 3, health: 0.1 })); }
  t = ctx.currentTime; i = heard.length;
  go(6, boss({ phase: 3, health: 0, spent: true }));
  if (id === 'ink') ok(after(t, i) > 0.4 && after(t, i) < 0.75, `ink: it rises after ${after(t, i).toFixed(2)} s`); else ok(i === heard.length, `${id}: music over a beaten boss`);
  t = ctx.currentTime; i = heard.length;
  go(0.2, boss({ phase: 3, health: 0, spent: true, sealed: true }));
  ok(heard.length > i + 10 && after(t, i) < 0.6, `${id}: no tune when it is taken`);
  go(14, boss({ phase: 3, health: 0, spent: true, sealed: true }));
  i = heard.length;
  go(6, {});
  ok(heard.length > i, `${id}: no music afterwards`);
  ok(!beds.has('riftFoe'), `${id}: its voice stays`);
  // killed by it, and back
  go(3, boss({ phase: 1 })); R.sfx('retry'); t = ctx.currentTime; i = heard.length; go(5, boss({ phase: 0, door: 0.9 }));
  ok(after(t, i) > 1 && after(t, i) < 3, `${id}: the road is back ${after(t, i).toFixed(2)} s after a fall`);
  t = ctx.currentTime; i = heard.length; go(3, boss({ phase: 1, again: true }));
  ok(Math.abs(after(t, i) - 0.8) < 0.15, `${id}: ${after(t, i).toFixed(2)} s of silence the second time`);
  R.leave();
  for (let k = 0; k < 60; k++) { ctx.currentTime += 0.1; R.pump(ctx.currentTime, 0.9, false); }
  ok(!R.pump(ctx.currentTime, 0.9, false) && made === freed + 0, `${id}: left behind ${made - freed}`);
}
{
  NetherAudio.preload(engine, 'nether');
  await new Promise((r) => setTimeout(r, 20));
  const R = new NetherAudio(engine), ear = { x: 0, y: 0, z: 0, yaw: 0 };
  heard = [];
  R.enter();
  const go = (secs: number): void => { for (const to = ctx.currentTime + secs; ctx.currentTime < to;) { ctx.currentTime += 0.1; R.update(0.1, calm, ear); R.pump(ctx.currentTime, 0.9, false); } };
  R.place('glass'); R.tide(0.5); go(30);
  const t = ctx.currentTime;
  for (let k = 0; k < 10; k++) { R.place(k % 2 ? 'glass' : 'moss'); go(1); }
  R.place('glass'); go(20);
  ok(!heard.some((h) => h.at > t && h.n.i === 'flute'), 'walking on a border changes the music');
  R.place('moss'); const t2 = ctx.currentTime; go(20);
  const flute = heard.find((h) => h.at > t2 && h.n.i === 'flute');
  ok(!!flute && flute.at - t2 > 3 && flute.at - t2 < 17, `the moss is heard ${flute ? (flute.at - t2).toFixed(1) : '-'} s after arriving`);
  ok(Math.abs(R.melody([0, 1, 2]) - 1.86) < 0.01, 'melody()');
  R.pillar(3); R.call();
  R.leave();
}
// the ink dragon's entrance: its music, a pause in the middle of it, the short way, and called off
{
  const struck: { at: number; file: string; from?: number }[] = [];
  const full = { ...kit, has: () => true, strike: (file: string, _s: string, at: number, _v: number, _to: unknown, o: { from?: number } = {}) => { if (file === 'rise' || file === 'two') struck.push({ at, file, from: o.from }); } } as unknown as Kit;
  const eng = { kit: () => full, lodge: () => { /* */ } } as unknown as AudioEngine;
  for (const way of ['whole', 'paused', 'skipped', 'again', 'off'] as const) {
    made = freed = 0;
    const R = new RiftAudio(eng, 'ink'), ear = { x: 0, y: 0, z: 0, yaw: 0 };
    heard = []; struck.length = 0;
    R.enter();
    const go = (secs: number, m: Partial<Mood>, paused = false): void => { for (let k = Math.round(secs / 0.05); k > 0; k--) { ctx.currentTime += 0.05; if (!paused) R.update(0.05, { ...calm, part: 5, ...m }, ear); R.pump(ctx.currentTime, 0.9, paused); } };
    const door: Partial<Mood> = { boss: { phase: 0, door: 1 } }, on: Partial<Mood> = { boss: { phase: 1, health: 1, x: 5, y: 0, z: 5, again: way === 'again' } };
    go(8, {}); go(4, door);
    let t = ctx.currentTime;
    const page = heard.length; // (what the road had written before this fades with it)
    const from = way === 'again' ? AGAIN : 0, late = way === 'again' || way === 'skipped' ? AGAIN : 0;
    t -= from;
    ok(R.comes(from), `entrance, ${way}: it does not begin`);
    if (way === 'off') { go(5, door); go(1, {}); ok(R.coming < 0, 'entrance: it goes on after you have left'); go(3, {}); ok(heard.some((h) => h.at > t + 5), 'entrance: no road after it was called off'); }
    else {
      if (way === 'paused') { go(6, door); const c = R.coming; go(30, {}, true); ok(Math.abs(R.coming - c) < 0.11, `entrance: ${(R.coming - c).toFixed(2)} s go by in a pause`); go(0.05, door); t = ctx.currentTime - c; ok(struck.some((s) => s.file === 'rise' && Math.abs((s.from ?? 0) - c) < 0.11), 'entrance: it begins again from the top'); }
      if (way === 'skipped') { go(4, door); R.skip(); t = ctx.currentTime - AGAIN; }
      while (R.coming >= 0 && R.coming < COMES.fight) go(0.05, door);
      const notes = heard.slice(page).filter((h) => h.at > t + late + 0.2 && h.at > ctx.currentTime - 5).map((h) => h.at), two = struck[struck.length - 1];
      ok(two.file === 'two' && Math.abs(two.at - t - COMES.one) < 0.25, `entrance, ${way}: the two beats at ${(two.at - t).toFixed(2)}`);
      go(4, on);
      const first = Math.min(...heard.slice(page).map((h) => h.at).filter((x) => x > t + late + 1.2));
      ok(Math.abs(first - two.at - (COMES.fight - COMES.one)) < 0.05, `entrance, ${way}: the fight ${(first - two.at).toFixed(2)} s after the first beat`);
      { const over = notes.filter((x) => x <= first - 0.02); ok(!over.length, `entrance, ${way}: something plays over it: ${over.map((x) => (x - t).toFixed(2)).join(' ')} (first ${(first - t).toFixed(2)})`); }
      ok(R.coming < 0, `entrance, ${way}: never over`);
      if (way === 'whole') ok(struck.length === 2 && Math.abs(struck[0].at - t) < 0.2, `entrance: ${struck.map((s) => s.file).join(' ')}`);
      if (way === 'again') ok(struck.length === 1, 'entrance: the whole of it the second time');
      go(6, on);
    }
    R.leave();
    for (let k = 0; k < 80; k++) { ctx.currentTime += 0.1; R.pump(ctx.currentTime, 0.9, false); }
    ok(!R.pump(ctx.currentTime, 0.9, false) && made === freed, `entrance, ${way}: left behind ${made - freed}`);
  }
}
// the last rift: its parts play the others' themes, its boss one a stage, then all four
{
  made = freed = 0;
  RiftAudio.preload(engine, 'patch');
  await new Promise((r) => setTimeout(r, 20));
  const R = new RiftAudio(engine, 'patch'), ear = { x: 0, y: 0, z: 0, yaw: 0 };
  heard = [];
  R.enter();
  const go = (secs: number, m: Partial<Mood>): Heard[] => {
    const t = ctx.currentTime, i = heard.length;
    for (const to = t + secs; ctx.currentTime < to;) { ctx.currentTime += 0.1; R.update(0.1, { ...calm, ...m }, ear); R.pump(ctx.currentTime, 0.9, false); }
    const h = heard.slice(i).filter((x) => x.at >= t), has = PATCH;
    for (const x of h) ok([...has.calm, ...has.fight, ...has.foe!, 'backbell'].includes(x.n.i), `patch, ${JSON.stringify(m)}: ${x.n.i} is played and never sent for`);
    ok(voices(h) <= 44, `patch, ${JSON.stringify(m)}: ${voices(h)} voices at once`);
    return h;
  };
  const tellsBy: Inst[][] = [['zheng'], ['cello'], ['harp', 'fiddle', 'flute'], ['musicbox']];
  tellsBy.forEach((by, tune) => { go(3, { tune, colour: 1 }); const h = go(14, { tune, colour: 1, foes: 2 }); ok(h.some((x) => by.includes(x.n.i)), `part of tune ${tune}: ${[...new Set(h.map((x) => x.n.i))].join(' ')}`); });
  const boss = (o: Partial<BossMood>): Partial<Mood> => ({ tune: 4, boss: { phase: 1, health: 1, x: 5, y: 0, z: 5, ...o } });
  go(6, { tune: 4 }); go(4, boss({ phase: 0, door: 0.8 }));
  for (const [phase, health] of [[1, 0.9], [2, 0.7], [3, 0.4], [4, 0.24]] as const) {
    const i = heard.length, t = ctx.currentTime;
    go(9, boss({ phase, health }));
    const first = Math.min(...heard.slice(i).filter((x) => x.at > t + 0.5).map((x) => x.at)) - t;
    ok(first < (phase === 1 ? 2.3 : 1.2), `patch: stage ${phase} is heard after ${first.toFixed(2)} s`);
  }
  const has = (h: Heard[], ...is: Inst[]): boolean => is.every((i) => h.some((x) => x.n.i === i));
  ok(has(go(12, boss({ phase: 4, health: 0.1 })), 'fiddle', 'guzheng', 'cello', 'musicbox', 'tom'), 'patch: not all four in the last stretch');
  go(2, boss({ phase: 4, health: 0, spent: true }));
  const calmly = go(12, { ...boss({ phase: 4, health: 0, spent: true }), colour: 1 });
  ok(has(calmly, 'fiddle', 'guzheng', 'musicbox') && !has(calmly, 'tom'), 'patch: the world fills with colour in silence, or with drums');
  const i = heard.length;
  go(14, { ...boss({ phase: 4, health: 0, spent: true, sealed: true }), tune: 5 });
  ok(heard.length > i + 10, 'patch: no tune when it is taken');
  ok(has(go(10, { tune: 5 }), 'musicbox'), 'patch: the finished world is silent');
  R.leave();
  for (let k = 0; k < 60; k++) { ctx.currentTime += 0.1; R.pump(ctx.currentTime, 0.9, false); }
  ok(made === freed, `patch: left behind ${made - freed}`);
}
// 5. every effect has something to play, somewhere
{
  const all: FxTable = { ...FX, ...BOSS_FX, ...INK.fx, ...CLOCK.fx, ...GIANT.fx, ...NETHER.fx };
  const NAMES: RiftSfx[] = ['swish', 'sweep', 'hit', 'hitHeavy', 'dive', 'slam', 'flip', 'flipBack', 'flipDud', 'camp', 'retry', 'beaten', 'warn', 'block', 'gate', 'title', 'warnTiles', 'warnSweep', 'warnRoll', 'warnBreath', 'warnTear', 'warnWind', 'warnPurr',
    'bell', 'count', 'roar', 'impact', 'fall', 'seal', 'heart', 'splash', 'wash', 'dot', 'turnOn', 'turnBack', 'hour', 'cog', 'shrink', 'grow', 'cogOut', 'tideCall', 'pillar', 'hum', 'crack'];
  for (const n of NAMES) ok(!!all[n], `no effect "${n}"`);
  for (const n of Object.keys(WARN_SECS)) ok(!!all[n as RiftSfx], `no warning "${n}"`);
  ok(fourTogether().layers.length === 5, 'the four together');
}
console.log(fail ? `${fail} FAILED` : `rift music: all good (${total} notes, ${most} voices at once by the rough count)`);
process.exit(fail ? 1 : 0);
