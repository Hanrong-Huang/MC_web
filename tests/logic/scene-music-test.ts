// How the music follows the player, checked without playing it: borders don't
// flap, every hand-over finds a close key and a chord both pieces know, and the
// layered scores (Layers.ts) keep their grid through phases, cues and hushes.
//   npx esbuild tests/logic/scene-music-test.ts --bundle --platform=node --format=esm --outfile=/tmp/scene-music-test.mjs && node /tmp/scene-music-test.mjs
import { PIECE_IDS, compose } from '../../src/engine/AudioMusic';
import { CHASE } from '../../src/engine/audio/chase';
import { LayerPlayer } from '../../src/engine/audio/Layers';
import type { LayeredScore } from '../../src/engine/audio/Layers';
import { SceneKeeper, common } from '../../src/engine/audio/Scenes';
import type { Scene } from '../../src/engine/audio/Scenes';
import { fifths } from '../../src/engine/audio/score';
import type { MNote } from '../../src/engine/audio/score';

let fail = 0;
const ok = (c: boolean, what: string): void => { if (!c) { fail++; console.log('FAIL', what); } };

// 1. scenes
const S = (o: Partial<Scene> = {}): Scene => ({ ground: 'surface', place: 'plains', part: 'day', sky: 'dry', ...o });
{
  const k = new SceneKeeper(S(), 0);
  let changes = 0;
  for (let t = 0; t < 120; t += 0.1) if (k.update(t, S({ place: Math.floor(t / 5) % 2 ? 'forest' : 'plains' }))) changes++;
  ok(changes === 0, `weaving along a border changed the music ${changes} times`);
  k.update(120, S());
  let at = 0;
  for (let t = 120; t < 180 && !at; t += 0.1) if (k.update(t, S({ place: 'forest' }))) at = t - 120;
  ok(at > 10 && at < 16, `a new country counted after ${at.toFixed(1)} s`);
  const from = 120 + at;
  let back = 0;
  for (let t = from; t < from + 60 && !back; t += 0.1) if (k.update(t, S())) back = t - from;
  ok(back > 25, `straight back again counted after only ${back.toFixed(1)} s`);
  const c = new SceneKeeper(S({ part: 'night' }), 0);
  let got: string[] | null = null;
  for (let t = 0; t < 10 && !got; t += 0.1) got = c.update(t, { ground: 'cave', place: 'deep', part: 'day', sky: 'dry' });
  ok(!!got && c.scene.place === 'deep' && c.scene.part === 'day', 'under ground everything else counts at once');
  const w = new SceneKeeper(S(), 0);
  let dips = 0;
  for (let t = 0; t < 60; t += 0.1) if (w.update(t, S({ ground: t % 3 < 1.6 ? 'underwater' : 'surface' }))) dips++;
  ok(dips === 0, 'a bobbing head is not a dive');
}

// 2. hand-overs
const inScale = (pc: number, coll: number): boolean => [0, 2, 4, 5, 7, 9, 11].includes((((pc - coll) % 12) + 12) % 12);
const all = [...PIECE_IDS.map((id) => (near: number) => compose('day', 'plains', 5, { force: id, near })),
  ...['wastes', 'crimson', 'warped', 'soul_valley', 'basalt'].map((g) => (near: number) => compose('nether', g, 5, { near }))];
let worst = 0, sum = 0, n = 0;
for (const make of all) for (let near = 0; near < 12; near++) {
  const c = make(near), d = fifths(c.coll, near);
  worst = Math.max(worst, d); sum += d; n++;
  if (d <= 2) for (const pc of common(near, c.coll, c.tonic)) ok(inScale(pc, near) && inScale(pc, c.coll), `${c.id} after ${near}: the bridge holds a note one of them doesn't know`);
}
ok(worst <= 2 && sum / n < 0.6, `keys: worst ${worst} steps, mean ${(sum / n).toFixed(2)}`);
for (const g of PIECE_IDS) { const c = compose('day', 'plains', 9, { force: g, near: 3 }); ok(c.notes.every((x) => x.l !== undefined && x.m >= 22 && x.m <= 108), `${g}: a note without a layer or out of range`); }

// 3. layered scores, against a pretend audio context
class Param { value = 1; cancelScheduledValues(): void { /* */ } setValueAtTime(v: number): void { this.value = v; } linearRampToValueAtTime(v: number): void { this.value = v; } setTargetAtTime(v: number): void { this.value = v; } }
let made = 0, freed = 0;
const ctx = { currentTime: 0, createGain: () => { made++; let gone = false; return { gain: new Param(), connect: (x: unknown) => x, disconnect: () => { if (!gone) freed++; gone = true; } }; } };
const heard: { at: number; n: MNote; to: unknown }[] = [];
const host = { ctx: ctx as unknown as BaseAudioContext, bus: {} as AudioNode, note: (nt: MNote, at: number, to: AudioNode) => { heard.push({ at, n: nt, to }); }, free: () => { /* */ }, leave: () => { /* */ } };
const run = (p: LayerPlayer, to: number): void => { while (ctx.currentTime < to) { ctx.currentTime += 0.12; p.pump(ctx.currentTime, 0.9); } };
const click: LayeredScore = {
  id: 'click', bpm: [120, 60], meter: 4, needs: [],
  layers: [{ id: 'a', from: 0, phases: [0], play: (b) => b.put(0, 'tom', 40, 1, 1) }, { id: 'b', from: 0, phases: [1], play: (b) => b.put(0, 'tom', 50, 1, 1) }, { id: 'hot', from: 0.5, play: (b) => b.put(0, 'horn', 60, 1, 1) }],
  cues: { hit: (b) => b.put(0, 'gong', 50, 1, 4) }, ends: { won: { bars: 1, play: (b) => b.put(0, 'strings', 60, 1, 4) } },
};
{
  const p = new LayerPlayer(host);
  p.start(click, { heat: 0.2, in: 0.1 });
  run(p, 7);
  const a = heard.filter((h) => h.n.m === 40).map((h) => h.at);
  ok(a.length >= 3 && a.every((t, i) => !i || Math.abs(t - a[i - 1] - 2) < 0.02), `bars drift: ${a.map((x) => x.toFixed(2))}`);
  ok(!heard.some((h) => h.n.i === 'horn'), 'a hot layer played in the cold');
  p.heat(0.8); run(p, 10);
  const horn = heard.find((h) => h.n.i === 'horn');
  ok(!!horn && a.concat(heard.filter((h) => h.n.m === 40).map((h) => h.at)).some((t) => Math.abs(t - horn.at) < 0.02), 'heat did not enter on a bar line');
  p.phase(1, 'phrase'); const asked = ctx.currentTime; run(p, 20);
  const b = heard.filter((h) => h.n.m === 50 && h.n.i === 'tom').map((h) => h.at);
  const phrases = (b[0] - a[0]) / 8; // (a hair early is as good as a hair late)
  ok(b.length > 1 && Math.abs(phrases - Math.round(phrases)) < 0.02 && b[0] > asked, `phase came in at ${b[0]?.toFixed(2)}, not on a phrase`);
  ok(Math.abs(b[1] - b[0] - 4) < 0.02, 'the second phase has its own tempo');
  p.cue('hit', 'beat');
  const cue = heard.find((h) => h.n.i === 'gong')!;
  ok(Math.abs((cue.at - b[0]) % 1) < 0.02 || Math.abs((cue.at - b[0]) % 1) > 0.98, 'a cue off the beat');
  const t0 = ctx.currentTime, count = heard.length;
  p.hush(1.5); run(p, t0 + 1.4 - 0.9);
  const next = heard.slice(count).find((h) => h.n.i === 'tom');
  run(p, t0 + 6);
  const back = heard.slice(count).filter((h) => h.n.i === 'tom').map((h) => h.at);
  ok(!next || next.at >= t0 + 1.4, 'played through a hush');
  ok(Math.abs(back[0] - t0 - 1.5) < 0.15, `back ${(back[0] - t0).toFixed(2)} s after a hush of 1.5`);
  p.end('won'); ok(!p.playing && p.busy, 'the ending sounds');
  run(p, ctx.currentTime + 15);
  const after = heard.length; run(p, ctx.currentTime + 10);
  ok(!p.busy && heard.length === after && heard.some((h) => h.n.i === 'strings'), 'the score did not end');
  ok(made === freed, `nodes left behind: ${made - freed}`);
}
{
  // the chase, all the way up and down, twice; starting over while it plays
  const p = new LayerPlayer(host);
  for (let k = 0; k < 2; k++) {
    p.start(CHASE, { tonic: 50, heat: 0.1 }); p.pulse(60);
    for (const h of [0.3, 0.6, 1, 0.4, 0.05]) { p.heat(h); run(p, ctx.currentTime + 6); }
  }
  p.end('calm'); run(p, ctx.currentTime + 20);
  ok(!p.busy && made === freed, `the chase left ${made - freed} nodes`);
  ok(heard.every((h) => h.n.m >= 22 && h.n.m <= 100 && h.n.v > 0 && h.n.v <= 1.2), 'a chase note out of range');
}
console.log(fail ? `${fail} FAILED` : 'scene music: all good');
process.exit(fail ? 1 : 0);
