// The book: what counts as seen, beaten and one's own, what is new, saving it
// and opening saves of any age; an entry, words in both languages and a picture
// for everything in it; and spots for the story's pieces that can be stood on.
//   npx esbuild tests/logic/almanac-test.ts --bundle --platform=node --format=esm --outfile=/tmp/almanac-test.mjs && node /tmp/almanac-test.mjs
import assert from 'node:assert/strict';

const ctx = (): unknown => new Proxy({}, {
  get: (_t, k) => k === 'createImageData' || k === 'getImageData' ? (...a: number[]) => { const [w, h] = a.slice(-2); return { data: new Uint8ClampedArray(w * h * 4), width: w, height: h }; }
    : k === 'createRadialGradient' || k === 'createLinearGradient' ? () => ({ addColorStop() { /* */ } }) : () => undefined,
  set: () => true,
});
(globalThis as { document?: unknown }).document = { createElement: () => ({ width: 0, height: 0, getContext: ctx, style: {} }), createElementNS: () => ({ style: {} }), addEventListener() { /* */ } };

const { Notebook } = await import('../../src/almanac/Notebook');
const { BOSS, CHAPTERS, CREATURE, CREATURES, ECHOES, PAIRS, PIECES, PLACES_ALL, pairId } = await import('../../src/almanac/data');
const { FACTS, PLACES, PLACE_GROUPS, RIFT_CREATURES } = await import('../../src/almanac/facts');
const { COLS, ROWS, STORY, pieceOf } = await import('../../src/almanac/story');
const { DRAWINGS } = await import('../../src/almanac/art/pieces');
const { SCENES } = await import('../../src/almanac/scenes');
const { Watch } = await import('../../src/almanac/Watch');
const { netherSpot, riftSpots, settle } = await import('../../src/almanac/spots');
const zh = (await import('../../src/i18n/zh')).default;
const { B, CAPTURABLE, isLiquid, isSolid, mobLabel } = await import('../../src/engine/Blocks');
const { MOB_STATS } = await import('../../src/engine/EntityManager');
const { LINES } = await import('../../src/engine/pets/data');
const { Chunk, CX, CZ } = await import('../../src/engine/Chunk');
const { WorldGenerator } = await import('../../src/engine/WorldGenerator');
const { LandGen } = await import('../../src/engine/nether/LandGen');
const { DRY_Y, PLACES: NETHER } = await import('../../src/engine/nether/ids');
const { exportWorld, importWorld } = await import('../../src/engine/Persistence');
const { homeOf, isOpen, riftMap } = await import('../../src/rifts/build');
const { RIFT_IDS } = await import('../../src/rifts/ids');
const { riftPlaces } = await import('../../src/rifts/places');
type Words = { t: string };

let n = 0;
async function test(name: string, f: () => Promise<void> | void): Promise<void> { await f(); n++; console.log(`ok   ${name}`); }
const words = (x: Words | string): string => (typeof x === 'string' ? x : x.t);
const both = (x: Words | string, what: string): void => { const s = words(x); assert.ok(s, `${what} has no text`); assert.ok(zh[s], `${what} has no Chinese: ${s}`); };

await test('seen, beaten, caught: each goes one way, and only news is new', () => {
  const b = new Notebook();
  assert.equal(b.stage('zombie'), 0);
  assert.ok(b.seen('zombie')); assert.ok(!b.seen('zombie')); assert.equal(b.stage('zombie'), 1);
  assert.ok(b.isNew('c:zombie') && b.fresh() && b.fresh('creatures') && !b.fresh('pets'));
  b.looked('creatures'); assert.ok(!b.fresh());
  assert.ok(b.beaten('zombie')); assert.equal(b.stage('zombie'), 2); assert.ok(b.fresh());
  b.looked('creatures');
  assert.ok(!b.beaten('zombie')); assert.equal(b.times('zombie'), 2); assert.ok(!b.fresh(), 'the second one is no news');
  assert.ok(b.caught('zombie')); assert.equal(b.stage('zombie'), 3); assert.ok(!b.caught('zombie'));
  b.beaten('cod'); assert.equal(b.stage('cod'), 3, 'what cannot be caught shows its colours once beaten');
  assert.ok(b.met('cow') && !b.met('skeleton'), 'only friendly ones are met'); assert.equal(b.stage('cow'), 3);
  assert.ok(!b.seen('nobody') && !b.beaten('nobody') && !b.caught('nobody'));
  assert.equal(b.known(), 3); assert.equal(b.known(['zombie', 'pig']), 1);
});

await test('pets, places and pieces', () => {
  const b = new Notebook(), l = LINES[0].id;
  assert.equal(b.form(l), -1);
  assert.ok(b.grown(l, 0) && b.grown(l, 2) && !b.grown(l, 1)); assert.equal(b.form(l), 2);
  assert.ok(b.grown('zombie', 0)); assert.deepEqual(b.singles(), ['zombie']);
  assert.ok(b.found('rift:city') && !b.found('rift:city') && !b.found('rift:nowhere'));
  assert.ok(b.piece('city:1') && !b.piece('city:1') && !b.piece('city:6')); assert.equal(b.read, 1);
  b.advanced('nether');
  for (const p of ['progress', 'pets', 'places', 'story'] as const) { assert.ok(b.fresh(p), p); b.looked(p); assert.ok(!b.fresh(p), p); }
  assert.ok(!b.fresh());
});

await test('saved and opened again, in the save and in a file', async () => {
  const b = new Notebook(); assert.equal(b.save(), undefined, 'an empty book takes no room');
  b.seen('pig'); b.beaten('zombie'); b.beaten('zombie'); b.caught('spider'); b.beaten('city:imp'); b.grown('spider', 0); b.found('nether:bone'); b.piece('ink:3'); b.looked('pets');
  const state = { seed: 4, player: { x: 1, y: 70, z: 1 }, inventory: { slots: [], armor: [], selected: 0 }, world: {}, book: b.save() };
  const back = importWorld(await exportWorld('W', state as never, {}).text()).state;
  const c = new Notebook(); c.load(back.book);
  assert.deepEqual(c.save(), b.save());
  assert.equal(c.stage('pig'), 1); assert.equal(c.times('zombie'), 2); assert.equal(c.stage('spider'), 3); assert.equal(c.stage('city:imp'), 3); assert.ok(c.been('nether:bone') && c.has('ink:3'));
  assert.ok(c.fresh('story') && !c.fresh('pets'));
});

await test('worlds from before start empty; rubbish is left out', () => {
  for (const v of [undefined, null, 5, 'x', [], {}]) { const b = new Notebook(); b.load(v); assert.ok(b.empty && !b.fresh()); }
  const b = new Notebook();
  b.load({ v: 1, seen: ['pig', 'pig', 'nobody', 4], beaten: { zombie: 2.7, skeleton: 'x', spider: -1, nobody: 3, creeper: NaN, husk: 0 }, caught: 'pig', forms: { ash_fox: 1, 'a b': 2 }, places: ['rift:city', 'rift:x'], pieces: ['city:1', 'city:9'], news: ['c:pig', 'zz', 3] });
  assert.deepEqual(b.save(), { v: 1, seen: ['pig', 'zombie'], beaten: { zombie: 2 }, caught: [], forms: { ash_fox: 1 }, places: ['rift:city'], pieces: ['city:1'], news: ['c:pig'] });
});

await test('every creature of the game has its entry, name and words', async () => {
  // (the bosses' young are on the page of pets)
  const young = new Set(LINES.flatMap((s) => [s.id, ...s.forms.map((f) => f.kind)]));
  for (const k of Object.keys(MOB_STATS)) assert.ok(CREATURE.has(k) || young.has(k), `${k} is not in the book`);
  const kinds: Record<string, string[]> = {
    city: Object.keys((await import('../../src/rifts/city/foes')).KINDS), ink: Object.keys((await import('../../src/rifts/ink/foes')).KINDS),
    clock: Object.keys((await import('../../src/rifts/clock/foes')).KINDS), giant: Object.keys((await import('../../src/rifts/giant/foes')).KINDS),
  };
  for (const [r, l] of Object.entries(kinds)) { for (const k of l) assert.ok(CREATURE.has(`${r}:${k}`), `${r}:${k} is not in the book`); assert.ok(BOSS[r as 'city'], `${r} has no boss`); }
  assert.equal(CREATURE.size, CREATURES.length);
  for (const c of CREATURES) {
    both(FACTS[c.id] ?? '', `the entry of ${c.id}`);
    if (c.id.includes(':')) both(RIFT_CREATURES[c.id] ?? '', `the name of ${c.id}`); else { assert.ok(MOB_STATS[c.id as 'pig'], `${c.id} is no creature`); both(mobLabel(c.id), c.id); }
  }
  for (const k of Object.keys(FACTS)) assert.ok(CREATURE.has(k), `${k} has an entry for nobody`);
  for (const k of CAPTURABLE) assert.ok(CREATURE.get(k)?.how === 'catch' || CREATURE.get(k)?.how === 'friend' || LINES.some((s) => s.id === k), `${k} can be caught`);
});

await test('every place has a name, a clue, words and a picture', () => {
  for (const p of PLACES_ALL) { const o = PLACES[p]; assert.ok(o, p); both(o.name, p); both(o.clue, p); both(o.text, p); assert.ok(SCENES[p], `${p} has no picture`); assert.ok(PLACE_GROUPS.some((g) => p.startsWith(`${g[1]}:`)), p); }
  assert.equal(PLACES_ALL.length, RIFT_IDS.length + 5 + ECHOES.length + PAIRS.length);
  assert.equal(pairId('rewind', 'flip'), 'flip+rewind'); assert.equal(pairId('flip', 'flip'), null);
});

await test('thirty pieces, thirty drawings, one picture', () => {
  assert.equal(PIECES.length, 30); assert.equal(COLS * ROWS, 30);
  assert.equal(new Set(PIECES.map((p) => pieceOf(p).at.join())).size, 30);
  for (const c of CHAPTERS) { assert.equal(STORY[c].length, 5); assert.equal(DRAWINGS[c].length, 5); }
  for (const p of PIECES) {
    const { title, text, at } = pieceOf(p); both(title, p); both(text, p);
    assert.ok(at[0] >= 0 && at[0] < COLS && at[1] >= 0 && at[1] < ROWS);
    assert.ok(words(text).length < 240 && zh[words(text)].length < 130, `${p} is too long for a small page`);
  }
  assert.equal(new Set(PIECES.map((p) => words(pieceOf(p).text))).size, 30);
});

const CAMPS: Record<string, string[]> = {
  city: ['start', 'camp:market', 'camp:gate', 'camp:water', 'camp:fort', 'camp:court'], ink: ['start', 'camp:bamboo', 'camp:falls', 'camp:cloud', 'camp:gate', 'camp:dragon'],
  clock: ['start', 'camp:glass', 'camp:candle', 'camp:gear', 'camp:face'], giant: ['start', 'camp:rug', 'camp:desk', 'camp:shelf', 'camp:nest'],
};
await test('in every rift: two on the way, five once it is yours, all of them on their feet', () => {
  for (const id of ['city', 'ink', 'clock', 'giant'] as const) for (const home of [false, true]) {
    const map = riftMap(home ? homeOf(id) : id), camps = CAMPS[id].filter((c) => map.all(c).length).map((camp) => ({ camp }));
    assert.ok(camps.length >= 5, `${id}: camps`);
    const l = riftSpots(map, id, camps, home);
    assert.ok(l.length >= (home ? 4 : 2), `${id}${home ? ' home' : ''}: ${l.map((s) => s.piece)}`);
    assert.ok(l.some((s) => s.piece === `${id}:1`) && l.some((s) => s.piece === `${id}:2`));
    assert.deepEqual(riftSpots(map, id, camps, home), l, 'the same every time');
    for (const s of l) {
      const x = Math.floor(s.x), z = Math.floor(s.z), y = Math.round(s.y), at = (k: number): number => map.get(x, s.up > 0 ? y + k : y - 1 - k, z);
      assert.ok(isSolid(at(-1)), `${s.piece} hangs in the air`);
      for (const k of [0, 1]) assert.ok(!isSolid(at(k)) && !isLiquid(at(k)), `${s.piece} is inside something`);
    }
  }
  assert.ok(!isOpen('patch') || riftMap('patch').all('start').length);
});

await test('in the Nether: one in each of the five places, dry and with room', () => {
  for (const seed of [12345, 77, -902211]) {
    const g = new WorldGenerator(seed, 3), s = riftPlaces(g).spawn, land = g.nether as InstanceType<typeof LandGen>;
    assert.ok(land instanceof LandGen);
    g.dimension = 'nether';
    const cs = new Map<string, InstanceType<typeof Chunk>>();
    const at = (x: number, y: number, z: number): number => { const cx = Math.floor(x / CX), cz = Math.floor(z / CZ), k = `${cx},${cz}`; if (!cs.has(k)) { const c = new Chunk(cx, cz); g.generate(c); cs.set(k, c); } return cs.get(k)!.get(x - cx * CX, y, z - cz * CZ); };
    NETHER.forEach((p, i) => {
      const spot = netherSpot(land, i, s.x / 8, s.z / 8);
      assert.ok(spot, `${seed}: nowhere in ${p}`);
      assert.deepEqual(netherSpot(land, i, s.x / 8, s.z / 8), spot);
      const e = settle(at, { x: Math.floor(spot.x), y: Math.round(spot.y), z: Math.floor(spot.z) });
      assert.ok(e, `${seed}: no room in ${p}`);
      assert.ok(e.y >= DRY_Y && isSolid(at(e.x, e.y - 1, e.z)) && !isSolid(at(e.x, e.y, e.z)), `${seed}: ${p}`);
      assert.ok(Math.hypot(e.x - s.x / 8, e.z - s.z / 8) < 460, `${seed}: ${p} is too far`);
    });
  }
});

await test('looking round: in view, not behind a wall, not behind you; rifts and pets', () => {
  const walls = new Set<number>(), mob = (kind: string, z: number) => ({ kind, pos: { x: 0.5, y: 64, z }, box: { w: 0.6, h: 1.8 }, dead: false, pet: null });
  const world = { dimension: 'overworld', generator: { nether: null }, getBlock: (_x: number, _y: number, z: number) => (walls.has(z) ? B.STONE : B.AIR) };
  const player = { pos: { x: 0.5, y: 64, z: 0.5 }, yaw: 0, pitch: 0, dead: false, eyeHeight: () => 1.6 };
  const pig = mob('pig', -8), cow = mob('cow', 9), pets = { list: [] as { sp: string; form: number; id: number }[] }, entities = { entities: [pig, cow, mob('arrow', -3)], pets };
  const book = new Notebook(), w = new Watch(book, { world, player, entities, rifts: null, abilities: null } as never), look = (): void => { w.update(0.5); };
  walls.add(-4); look(); assert.equal(book.stage('pig'), 0, 'behind a wall');
  walls.clear(); look(); assert.equal(book.stage('pig'), 1); assert.equal(book.stage('cow'), 0, 'behind you');
  pig.pos.z = -60; assert.equal(book.fresh(), true); book.looked('creatures'); look(); assert.ok(!book.fresh());
  pets.list.push({ sp: 'zombie', form: 0, id: 1 }, { sp: LINES.find((l) => l.boss)!.id, form: 1, id: 2 }); look();
  assert.equal(book.stage('zombie'), 3); assert.equal(book.form(LINES.find((l) => l.boss)!.id), 1);
  player.dead = true; player.yaw = Math.PI; look(); assert.equal(book.stage('cow'), 0); player.dead = false; look(); assert.equal(book.stage('cow'), 1);

  const done: Record<string, unknown> = { city: { v: 1 }, ink: { v: 1, cleared: { time: 60, medal: 2 } } };
  const b2 = new Notebook(), w2 = new Watch(b2, { world, player, entities: { entities: [], pets: { list: [] } }, rifts: { progress: (id: string) => done[id] }, abilities: null } as never);
  w2.update(0.5);
  assert.ok(b2.been('rift:city') && b2.been('rift:ink') && !b2.been('rift:clock')); assert.equal(b2.stage(BOSS.city!), 0); assert.equal(b2.stage(BOSS.ink!), 3); assert.equal(b2.times(BOSS.ink!), 1);
});

console.log(`\n${n} tests passed`);
