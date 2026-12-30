// The written score, checked without playing it: every bar adds up, every tune
// has as many bars as its chords, the pieces sit in range and in key, moods
// never point at a piece that doesn't exist, and nothing repeats back to back.
//   npx esbuild tests/logic/score-test.ts --bundle --platform=node --format=esm --outfile=/tmp/score-test.mjs && node /tmp/score-test.mjs
import { PIECE_IDS, TITLE_SEED, compose, fragment, poolFor, stinger, suits } from '../../src/engine/AudioMusic';
import type { MusicEnv, StingerKind } from '../../src/engine/AudioMusic';
import { PIECES } from '../../src/engine/audio/pieces';
import { mod12, parseChords, parseMelody } from '../../src/engine/audio/theory';

let fail = 0;
const ok = (c: boolean, what: string): void => { if (!c) { fail++; console.log('FAIL', what); } };

// 1. notation
for (const p of Object.values(PIECES)) {
  const meter = p.meter ?? 4;
  for (const [name, sec] of Object.entries(p.sect)) {
    const where = `${p.id}/${name}`;
    try {
      const bars = sec.ch.split('|').length;
      parseChords(sec.ch, meter);
      for (const [line, src] of Object.entries(sec)) {
        if (line === 'ch') continue;
        ok(src.split('|').length === bars, `${where}.${line}: ${src.split('|').length} bars over ${bars} of harmony`);
        parseMelody(src, meter);
      }
    } catch (e) { ok(false, `${where}: ${(e as Error).message}`); }
  }
}

// 2. performances: length, range, harmony, polyphony, determinism
const DRUMS = new Set(['shaker', 'block', 'frame', 'tom', 'drone', 'bowl']);
for (const id of PIECE_IDS) for (const seed of [1, 77, 4242]) {
  const c = compose('day', 'plains', seed, { force: id });
  ok(c.len > 60 && c.len < 200, `${id}: ${c.len.toFixed(0)} s long`);
  ok(c.notes.every((n) => n.m >= 24 && n.m <= 108 && n.v > 0 && n.v <= 1 && n.d > 0 && Number.isFinite(n.t)), `${id}: a note out of range`);
  let good = 0, all = 0;
  for (const n of c.notes) {
    if (DRUMS.has(n.i)) continue;
    let bar = c.bars[0];
    for (const b of c.bars) if (b.t <= n.t + 0.06) bar = b;
    if (!bar) continue;
    const w = n.v * Math.min(n.d, 2);
    all += w;
    if (bar.pcs.includes(mod12(n.m))) good += w;
  }
  ok(good / all > 0.8, `${id}: only ${(100 * good / all).toFixed(0)}% of the music belongs to its chords`);
  const ev = c.notes.flatMap((n) => [[n.t, 1], [n.t + Math.min(n.d, 6), -1]]).sort((a, b) => a[0] - b[0]);
  let live = 0, peak = 0;
  for (const [, d] of ev) { live += d; peak = Math.max(peak, live); }
  ok(peak <= 34, `${id}: ${peak} voices at once`);
  const again = compose('day', 'plains', seed, { force: id });
  ok(JSON.stringify(again.notes) === JSON.stringify(c.notes), `${id}: the same seed played differently`);
}
ok(compose('menu', undefined, TITLE_SEED).name.startsWith('Title'), 'the title screen opens on its theme');
for (const g of ['wastes', 'crimson', 'warped', 'soul_valley', 'basalt', undefined]) ok(compose('nether', g, 9).notes.length > 30, `nether ${g}`);

// 3. moods: every place, hour and weather has music, and it moves on
const places = ['plains', 'meadow', 'forest', 'birch_forest', 'flower_forest', 'dark_forest', 'autumn_forest', 'cherry_grove', 'bamboo_grove', 'karst', 'lotus_marsh', 'swamp',
  'snow', 'snowy_taiga', 'ice_spikes', 'taiga', 'old_growth_taiga', 'desert', 'badlands', 'savanna', 'volcano', 'jungle', 'ocean', 'deep_ocean', 'coral_reef', 'kelp_forest', 'beach',
  'river', 'mountains', 'peak', 'impact_crater', 'sinkhole', 'hot_springs', 'mushroom_island', 'lavender_fields', 'village', 'somewhere_new'];
const known = new Set([...PIECE_IDS, 'nether']);
for (const place of places) for (const env of ['day', 'night', 'creative', 'cave', 'underwater'] as MusicEnv[]) for (const part of ['dawn', 'day', 'dusk', 'night'] as const) for (const rain of [false, true]) {
  const pool = poolFor(env, place, { part, rain });
  ok(Object.keys(pool).length > 0 && Object.keys(pool).every((k) => known.has(k)), `${env}/${place}/${part}: unknown piece in ${Object.keys(pool)}`);
}
for (const place of places) {
  let recent: string[] = [];
  for (let i = 0; i < 12; i++) {
    const c = compose('day', place, 100 + i * 31, { recent });
    ok(c.id !== recent[0], `${place}: ${c.id} twice running`);
    recent = [c.id, ...recent].slice(0, 3);
  }
}
ok(suits('mirage', 'day', 'desert') && !suits('mirage', 'day', 'snow'), 'a desert piece does not suit the snow');
ok(compose('day', 'cherry_grove', 3, {}).notes.length > 0, 'cherry grove');

// 4. cues and scraps
for (const k of ['village', 'peak', 'cave', 'sunrise', 'nightfall', 'nether', 'discover', 'eastern', 'crystal', 'frost', 'sea', 'survived', 'advancement', 'death'] as StingerKind[]) {
  const c = stinger(k, 5, 55);
  ok(c.notes.length > 2 && c.len > 1 && c.len < 12, `stinger ${k}`);
}
for (const env of ['day', 'night', 'cave', 'nether', 'underwater'] as MusicEnv[]) ok(fragment(env, 3, 'karst').notes.length > 3, `fragment ${env}`);

console.log(fail ? `${fail} FAILED` : 'score: all good');
process.exit(fail ? 1 : 0);
