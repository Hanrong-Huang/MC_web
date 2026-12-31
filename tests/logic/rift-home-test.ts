// A beaten rift as the player's own place: its land folded up and opened again,
// stored by itself and only when it changed, an earlier copy when the last one
// is damaged, camps carried over, and water and sand that fall to the nearer city.
//   npx esbuild tests/logic/rift-home-test.ts --bundle --platform=node --format=esm --outfile=/tmp/rift-home-test.mjs && node /tmp/rift-home-test.mjs
import assert from 'node:assert/strict';
import { FakeIDB } from './lib/fake-idb';
import { B } from '../../src/engine/Blocks';
import { ChestState } from '../../src/engine/Inventory';
import { SaveDB, exportWorld, importWorld, type LandSave, type SaveState } from '../../src/engine/Persistence';
import { checkSave, landWhole } from '../../src/engine/SaveCheck';
import { World, emptyDim } from '../../src/engine/World';
import { homeOf, riftMap } from '../../src/rifts/build';
import { firstLand, noExtras, openLand, packLand, sameLand } from '../../src/rifts/home/land';
import { px, pz } from '../../src/rifts/clock/plan';
import { RIFT } from '../../src/rifts/ids';

let n = 0;
async function test(name: string, f: () => Promise<void> | void): Promise<void> { await f(); n++; console.log(`ok   ${name}`); }
const G = (k: string, v: unknown): void => { Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true }); };
const map = riftMap(homeOf('city')), start = map.at('start'), X = Math.floor(start.x), Y = start.y, Z = Math.floor(start.z);

function home(l?: LandSave): World {
  const w = new World(7, 3);
  w.generator.rift = homeOf('city');
  (w.dimData as unknown as Record<string, unknown>)[RIFT] = l ? openLand(l) : emptyDim();
  w.switchDimension(RIFT);
  w.split = map.split;
  for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) w.ensureChunk((X >> 4) + dx, (Z >> 4) + dz);
  return w;
}
const fold = (w: World, bed?: LandSave['bed']): LandSave => { w.stashModified(); return packLand(w.dimData[RIFT], map, { ...noExtras(), bed }); };

await test('the home map: gates stand open, the run\'s own map is left alone', () => {
  const [a] = map.all('port');
  assert.equal(map.get(a.x, a.y, a.z), 0);
  assert.equal(riftMap('city').get(a.x, a.y, a.z), B.CRIMSON_FENCE);
  const c = map.at('court'), far = `${Math.floor(c.x) >> 4},${Math.floor(c.z) >> 4}`;
  assert.ok(map.chunks.get(far) === riftMap('city').chunks.get(far) && far !== `${X >> 4},${Z >> 4}`, 'what is the same is shared');
  const way = [Math.floor(px(35)), 13, Math.floor(pz(35))] as const;
  // (compared as a truth: a failure would print two whole maps)
  assert.ok(!riftMap('clock').get(...way) && riftMap(homeOf('clock')).get(...way), 'the bridge in the clocktower is up for good');
  { const run = riftMap('giant'), own = riftMap(homeOf('giant')); assert.ok(run.get(72, 41, 89) && !own.get(72, 41, 89) && !own.get(72, 44, 84) && own.get(78, 41, 84) && own.get(90, 70, 7), 'the gates of the giant\'s room stand open and its towers lie down after the clear only'); }
  assert.ok(riftMap(homeOf('ink')).marks.has('blank') && !riftMap('ink').marks.has('blank'), 'the paper beyond the scroll is there after the clear only');
});

await test('an untouched land folds up to nothing', () => {
  const l = fold(home());
  assert.equal(l.n, 0); assert.deepEqual(l.beds, {}); assert.deepEqual(l.doors, {});
  assert.ok(landWhole(l));
});

await test('dug, built, turned and filled: all of it comes back, and only that is kept', () => {
  const w = home();
  w.setBlock(X, Y - 1, Z, B.AIR); w.setBlock(X + 1, Y, Z, B.CHEST);
  const c = new ChestState(); c.slots[4] = { id: B.DIRT, count: 9 }; w.blockEntities.set(`${X + 1},${Y},${Z}`, c);
  w.setBlock(X + 2, Y, Z, B.BED); w.bedFacings.set(`${X + 2},${Y},${Z}`, 3);
  // (a stair from the map, gone: its facing must not come back with the chunk)
  const cx = X >> 4, cz = Z >> 4, turned = [...map.meta.keys()].find((k) => { const [x, , z] = k.split(',').map(Number); return x >> 4 === cx && z >> 4 === cz; });
  if (turned) { const [x, y, z] = turned.split(',').map(Number); w.setBlock(x, y, z, B.AIR); w.bedFacings.delete(turned); }
  const l = fold(w, { x: 1, y: 2, z: 3 });
  assert.equal(l.n, 1);
  const w2 = home(structuredClone(l));
  assert.equal(w2.getBlock(X, Y - 1, Z), B.AIR); assert.equal(w2.getBlock(X + 1, Y, Z), B.CHEST);
  assert.deepEqual((w2.blockEntities.get(`${X + 1},${Y},${Z}`) as ChestState).slots[4], { id: B.DIRT, count: 9 });
  assert.equal(w2.bedFacings.get(`${X + 2},${Y},${Z}`), 3);
  if (turned) assert.equal(w2.bedFacings.has(turned), false);
  const other = [...map.meta.entries()].find(([k]) => { const [x, , z] = k.split(',').map(Number); return x >> 4 === cx && z >> 4 === cz && k !== turned; });
  if (other) assert.equal(w2.bedFacings.get(other[0]), other[1]);
  // folding it again without a change gives the same, so nothing is written
  w.stashModified();
  assert.ok(sameLand(l, fold(w, { x: 1, y: 2, z: 3 })));
  w.setBlock(X + 3, Y, Z, B.DIRT);
  assert.ok(!sameLand(l, fold(w, { x: 1, y: 2, z: 3 })));
});

await test('what stood at the camps of the run is there in the home', () => {
  const at = `${X},${Y},${Z}`;
  const l = firstLand(map, { cells: [[X, Y, Z, B.CHEST], [X + 1, Y, Z, B.BED, 2]], be: { [at]: { type: 'chest', slots: [{ id: B.DIRT, count: 3 }] } } });
  const w = home(l);
  assert.equal(w.getBlock(X, Y, Z), B.CHEST); assert.equal(w.bedFacings.get(`${X + 1},${Y},${Z}`), 2);
  assert.equal((w.blockEntities.get(at) as ChestState).slots[0]!.count, 3);
  assert.equal(w.getBlock(X, Y - 1, Z), map.get(X, Y - 1, Z));
  assert.equal(firstLand(map).n, 0);
});

await test('water and lava fall to the nearer city and spread there', () => {
  const w = home(), x = X - 4, z = Z - 2;
  for (const y of [62, 53]) w.setBlock(x, y, z, B.WATER);
  for (let i = 0; i < 400 && w.fluidsBusy(); i++) w.tickWater();
  const col = (cx: number): number[] => { const l: number[] = []; for (let y = 40; y < 72; y++) if (w.getBlock(cx, y, z) === B.WATER) l.push(y); return l; };
  assert.deepEqual(col(x), [48, 49, 50, 51, 52, 53, 62, 63, 64, 65]);
  assert.deepEqual(col(x + 1).filter((y) => y === 48 || y === 65).length > 0, true);
  // the one overhead dries up when its spring is taken
  w.setBlock(x, 62, z, B.AIR);
  for (let i = 0; i < 400 && w.fluidsBusy(); i++) w.tickWater();
  assert.deepEqual(col(x), [48, 49, 50, 51, 52, 53]);
  // everywhere else down is down
  const o = new World(7, 3); assert.equal(o.side(100), 1); assert.equal(w.side(56), 1); assert.equal(w.side(57), -1);
});

// --- in storage ------------------------------------------------------------------------------

const world = (played: number, extra: Partial<SaveState> = {}): SaveState => ({
  version: 2, seed: 42, genV: 3, gameMode: 'survival',
  player: { x: 1, y: 70, z: 2, pitch: 0, yaw: 0, health: 20, hunger: 20, flying: false },
  inventory: { slots: [], selected: 0 }, world: {}, blockEntities: {}, environment: { dayTime: 0.2 }, lastPlayed: played, ...extra,
});
const land = (id: number): LandSave => { const w = home(); w.setBlock(X, Y + 1, Z, id); return fold(w); };
const idAt = (l: LandSave): number => home(l).getBlock(X, Y + 1, Z);
const key = 'W\u0000city';
const fresh = (): FakeIDB => { const i = new FakeIDB(); G('indexedDB', i); return i; };

await test('a save writes only the lands it brings, a load has them all', async () => {
  const idb = fresh(), db = new SaveDB();
  await db.save('W', world(1, { lands: { city: land(B.DIRT), ink: land(B.STONE) } }));
  const ink = idb.raw('lands').get('W\u0000ink');
  assert.equal((idb.raw('saves').get('W') as SaveState).lands, undefined, 'never inside the world itself');
  await db.save('W', world(2, { lands: { city: land(B.COBBLE) } }));
  assert.equal(idb.raw('lands').get('W\u0000ink'), ink, 'not written again');
  await db.save('W', world(3));
  const s = checkSave((await new SaveDB().load('W'))!);
  assert.equal(idAt(s.lands!.city), B.COBBLE); assert.equal(idAt(s.lands!.ink), B.STONE);
  await db.save('V', world(1));
  assert.equal((await db.load('V'))!.lands, undefined);
  await db.delete('W');
  assert.equal(idb.raw('lands').size, 0);
});

await test('the tab dies while writing: world and land both stay as they were', async () => {
  const idb = fresh(), db = new SaveDB();
  await db.save('W', world(1, { lands: { city: land(B.DIRT) } }));
  void db.save('W', world(2, { lands: { city: land(B.COBBLE) } })).catch(() => {});
  await new Promise((r) => setTimeout(r, 1));
  idb.dead = true; await new Promise((r) => setTimeout(r, 40)); idb.dead = false;
  const s = (await new SaveDB().load('W'))!;
  assert.equal(s.lastPlayed, 1); assert.equal(idAt(s.lands!.city), B.DIRT);
});

await test('a damaged land gives way to the copy before it, and never replaces that copy', async () => {
  const idb = fresh();
  await new SaveDB().save('W', world(1, { lands: { city: land(B.DIRT) } }));
  await new SaveDB().save('W', world(2, { lands: { city: land(B.COBBLE) } })); // (another day: the old one is put by)
  const good = idb.raw('lands').get(key) as LandSave;
  idb.raw('lands').set(key, { ...good, world: {} }); // cut short
  const warn = console.warn; console.warn = () => {};
  const s = (await new SaveDB().load('W'))!;
  assert.equal(idAt(s.lands!.city), B.DIRT);
  await new SaveDB().save('W', world(3, { lands: { city: land(B.STONE) } }));
  assert.equal(idAt(idb.raw('lands').get(`${key}\u0000prev`) as LandSave), B.DIRT);
  assert.equal(idAt((await new SaveDB().load('W'))!.lands!.city), B.STONE);
  idb.raw('lands').set(key, 7); idb.raw('lands').set(`${key}\u0000prev`, null);
  assert.equal((await new SaveDB().load('W'))!.lands, undefined, 'both gone: the land starts afresh, the world opens');
  console.warn = warn;
});

await test('saves and files from before there were lands; files carry them now', async () => {
  const idb = fresh();
  idb.disks.set('voxelcraft', { version: 2, stores: new Map([['saves', new Map<string, unknown>([['Old', world(5)]])], ['prev', new Map()], ['info', new Map()]]), tabs: new Set() });
  assert.equal((await new SaveDB().load('Old'))!.lastPlayed, 5);
  assert.equal(checkSave(world(1)).lands, undefined);
  const f = await exportWorld('W', world(1, { lands: { city: land(B.DIRT) } })).text();
  const back = importWorld(f).state;
  assert.ok(landWhole(back.lands!.city)); assert.equal(idAt(back.lands!.city), B.DIRT);
  assert.equal(importWorld(await exportWorld('W', world(1)).text()).state.lands, undefined);
});

await test('rubbish in a land is dropped, not thrown at the game', () => {
  const l = land(B.DIRT);
  const s = checkSave({ ...world(1), lands: { city: { ...l, beds: { a: 1, '1,2,3': 'x', '4,5,6': 2 }, blockEntities: { '1,1,1': 5 }, drops: [{ id: 99999 }], bed: { x: NaN } }, ink: 5 } });
  assert.deepEqual(s.lands!.city.beds, { '4,5,6': 2 }); assert.equal(s.lands!.city.bed, undefined); assert.equal(s.lands!.city.drops!.length, 0);
  assert.equal(s.lands!.ink, undefined);
  home(s.lands!.city);
});
console.log(`rift home: ${n} checks passed`);
