// Saving worlds: all-or-nothing writes, the earlier copy, full or blocked
// storage, damaged saves, world files, and the same world in two tabs.
import assert from 'node:assert/strict';
import { FakeIDB } from './lib/fake-idb';
import { SaveDB, SaveError, WorldsFile, exportWorld, importWorld, importWorlds, rleEncode, rleDecode, type SaveState } from '../../src/engine/Persistence';
import { checkSave, looksWhole } from '../../src/engine/SaveCheck';
import { noteExport, reminderDue, remindLater } from '../../src/engine/SaveSafety';
import { WorldLock } from '../../src/engine/WorldLock';
import { B } from '../../src/engine/Blocks';

const G = globalThis as Record<string, unknown>;
const set = (k: string, v: unknown): void => { Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true }); };
let n = 0;
async function test(name: string, f: () => Promise<void> | void): Promise<void> { await f(); n++; console.log(`ok   ${name}`); }
const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
const fresh = (): FakeIDB => { const i = new FakeIDB(); set('indexedDB', i); return i; };

const chunk = (id: number): Uint8Array => { const d = new Uint16Array(16 * 16 * 160); d.fill(id, 0, 5000); return rleEncode(d); };
function world(played: number, extra: Partial<SaveState> = {}, chunks = 3): SaveState {
  const w: Record<string, Uint8Array> = {};
  for (let i = 0; i < chunks; i++) w[`${i},0`] = chunk(B.STONE);
  return {
    version: 2, seed: 42, genV: 2, gameMode: 'survival',
    player: { x: 1, y: 70, z: 2, pitch: 0, yaw: 0, health: 20, hunger: 20, flying: false },
    inventory: { slots: [{ id: B.DIRT, count: 5 }, null], selected: 0 },
    world: w, blockEntities: {}, environment: { dayTime: 0.2 }, lastPlayed: played, ...extra,
  };
}
const kind = async (p: Promise<unknown>): Promise<string> => { try { await p; return 'fine'; } catch (e) { return e instanceof SaveError ? e.kind : String(e); } };

await test('save, list and load', async () => {
  fresh();
  const db = new SaveDB();
  await db.save('A', world(100)); await db.save('B', world(200, { gameMode: 'creative' }));
  assert.deepEqual(await db.list(), [{ slot: 'A', lastPlayed: 100, gameMode: 'survival', seed: 42 }, { slot: 'B', lastPlayed: 200, gameMode: 'creative', seed: 42 }]);
  assert.equal((await db.load('A'))!.lastPlayed, 100);
  await db.delete('A');
  assert.equal(await db.load('A'), null);
  assert.equal((await db.list()).length, 1);
});

await test('worlds from the first version of the storage are upgraded and listed', async () => {
  const idb = fresh();
  idb.disks.set('voxelcraft', { version: 1, stores: new Map([['saves', new Map<string, unknown>([['Old', world(5)], ['Junk', 7]])]]), tabs: new Set() });
  const db = new SaveDB();
  const l = await db.list();
  assert.deepEqual(l.map((s) => [s.slot, !!s.damaged]), [['Junk', true], ['Old', false]]);
  assert.equal(idb.raw('info').size, 2, 'noted, so the next list reads no worlds');
  assert.equal((await db.load('Old'))!.seed, 42);
});

await test('an old tab in the way of the upgrade is named', async () => {
  const idb = fresh();
  idb.disks.set('voxelcraft', { version: 1, stores: new Map([['saves', new Map()]]), tabs: new Set([{ onversionchange: null } as never]) });
  const real = globalThis.setTimeout;
  set('setTimeout', (f: () => void, ms?: number) => real(f, (ms ?? 0) > 1000 ? 60 : ms));
  assert.equal(await kind(new SaveDB().list()), 'othertab');
  set('setTimeout', real);
});

await test('two tabs of this version: one can always upgrade or read', async () => {
  fresh();
  const a = new SaveDB(), b = new SaveDB();
  await a.save('W', world(1));
  assert.equal((await b.list()).length, 1);
  await a.save('W', world(2));
  assert.equal((await b.load('W'))!.lastPlayed, 2);
});

await test('the tab dies between writes: the old save is untouched', async () => {
  const idb = fresh();
  const db = new SaveDB();
  await db.save('W', world(1));
  await db.keepBackup('W', world(1));
  const before = JSON.stringify([...idb.raw('info')]);
  void db.save('W', world(2)).catch(() => {});
  await wait(1);
  idb.dead = true; // after the first writes, before the commit
  await wait(40);
  idb.dead = false;
  const again = new SaveDB();
  assert.equal((await again.load('W'))!.lastPlayed, 1);
  assert.equal(JSON.stringify([...idb.raw('info')]), before);
  assert.equal((await again.load('W', 'prev'))!.lastPlayed, 1);
});

await test('a page on its way out writes in the same task', async () => {
  const idb = fresh();
  const db = new SaveDB();
  await db.save('W', world(1)); await db.keepBackup('W', world(1));
  const s = world(9);
  const p = db.save('W', s, { quick: true });
  s.lastPlayed = 777; // changes after the call must not matter: the copy is taken at once
  await p;
  assert.equal((await db.load('W'))!.lastPlayed, 9);
  assert.equal((await db.list())[0].backup, 1, 'and still knows its earlier copy');
  assert.equal(idb.raw('saves').size, 1);
});

await test('the earlier copy: kept on opening, renewed as you play, given back, and back again', async () => {
  fresh();
  const db = new SaveDB();
  await db.save('W', world(1000));
  assert.equal((await db.list())[0].backup, undefined);
  await db.keepBackup('W', (await db.load('W'))!);
  await db.save('W', world(2000));
  assert.equal((await db.list())[0].backup, 1000);
  const now = Date.now;
  Date.now = () => now() + 25 * 60_000;
  await db.save('W', world(3000));
  Date.now = now;
  assert.equal((await db.list())[0].backup, 2000, 'renewed with the save before, not the new one');
  assert.equal(await db.restore('W'), true);
  assert.equal((await db.load('W'))!.lastPlayed, 2000);
  assert.deepEqual((await db.list())[0], { slot: 'W', lastPlayed: 2000, gameMode: 'survival', seed: 42, backup: 3000 });
  await db.restore('W');
  assert.equal((await db.load('W'))!.lastPlayed, 3000);
  assert.equal(await db.restore('nothing'), false);
});

await test('a broken save never becomes the earlier copy, and the copy replaces it', async () => {
  const idb = fresh();
  const db = new SaveDB();
  await db.save('W', world(1)); await db.keepBackup('W', world(1));
  await db.keepBackup('W', { ...world(5), player: { ...world(5).player, x: NaN } });
  assert.equal((await db.load('W', 'prev'))!.lastPlayed, 1);
  idb.unreadable.add('saves/W');
  assert.equal(await kind(db.load('W')), 'other');
  assert.equal(await db.restore('W'), true, 'even when the current one cannot be read');
  idb.unreadable.clear();
  assert.equal((await db.load('W'))!.lastPlayed, 1);
  assert.equal((await db.list())[0].backup, undefined);
});

await test('damaged worlds are marked, and the mark goes with a good save', async () => {
  fresh();
  const db = new SaveDB();
  await db.save('W', world(1)); await db.keepBackup('W', world(1));
  await db.markDamaged('W');
  assert.equal((await db.list())[0].damaged, true);
  await db.restore('W');
  assert.equal((await db.list())[0].damaged, undefined);
});

await test('full storage: earlier copies make way, then it says so and keeps the old save', async () => {
  const idb = fresh();
  const db = new SaveDB();
  await db.save('Other', world(1)); await db.keepBackup('Other', world(1));
  await db.save('W', world(1)); await db.keepBackup('W', world(1));
  idb.quota = idb.used() + 100;
  assert.deepEqual(await db.save('W', world(2)), { backupLost: false });
  assert.deepEqual(await db.save('W', world(3, {}, 12)), { backupLost: true });
  assert.equal((await db.load('W'))!.lastPlayed, 3);
  assert.equal((await db.list()).find((s) => s.slot === 'W')!.backup, undefined);
  assert.equal(await kind(db.save('W', world(4, {}, 4000))), 'full');
  assert.equal((await db.load('W'))!.lastPlayed, 3, 'the save before is still there');
  assert.equal((await db.load('Other'))!.lastPlayed, 1);
});

await test('blocked storage and a dropped connection', async () => {
  const idb = fresh();
  idb.mode = 'blocked';
  assert.equal(await kind(new SaveDB().list()), 'blocked');
  assert.equal(await kind(new SaveDB().save('W', world(1))), 'blocked');
  set('indexedDB', undefined);
  assert.equal(await kind(new SaveDB().list()), 'blocked');
  const ok = fresh();
  const db = new SaveDB();
  await db.save('W', world(1));
  for (const t of [...ok.disks.get('voxelcraft')!.tabs]) t.lose();
  await db.save('W', world(2));
  assert.equal((await db.load('W'))!.lastPlayed, 2);
});

await test('checkSave: a good save passes through unchanged', () => {
  const s = checkSave(structuredClone(world(7, {
    spawn: { x: 1, y: 2, z: 3 }, water: { '1,2,3': 4 }, doors: { '1,2,3': { facing: 2, open: true, hingeRight: false, top: false } },
    blockEntities: { '0,60,0': { type: 'chest', slots: [{ id: B.DIRT, count: 3 }, null] } },
    pets: [{ kind: 'wolf', x: 1, y: 2, z: 3, hp: 8, sitting: true }], redstoneStates: { '1,1,1': { active: true, facing: 2 } },
  })));
  assert.equal(s.seed, 42); assert.equal(s.genV, 2);
  assert.deepEqual(s.water, { '1,2,3': 4 });
  assert.deepEqual(s.doors, { '1,2,3': { facing: 2, open: true, hingeRight: false, top: false } });
  assert.deepEqual(s.blockEntities['0,60,0'], { type: 'chest', slots: [{ id: B.DIRT, count: 3 }, null] });
  assert.deepEqual(s.pets, [{ kind: 'wolf', x: 1, y: 2, z: 3, hp: 8, sitting: true }]);
  assert.deepEqual([...s.world['0,0']], [...world(7).world['0,0']]);
  assert.deepEqual(s.inventory.slots, [{ id: B.DIRT, count: 5 }, null]);
});

await test('checkSave: rubbish is dropped, never thrown at the game', () => {
  const bad = checkSave({
    seed: 5, gameMode: 'god', player: { x: null, y: 'up', health: NaN, effects: [null, { id: 'speed', t: 3 }] },
    inventory: { slots: [{ id: 99999, count: 1 }, { id: B.DIRT, count: 'x' }, 5, { id: B.DIRT, count: 2 }], selected: 44 },
    dimension: 'nether', world: { '0,0': 'text', 'x': chunk(1), '1,1': chunk(4095), '2,2': new Uint8Array([9]) },
    blockEntities: { '1,1,1': null, '2,2,2': { type: 'chest' }, '3,3,3': {} }, water: { '1,1,1': 'wet' }, pets: 'none', drops: [{ x: 1 }],
    environment: null, nether: { portals: 3, anchor: {} }, fires: [null], campfires: [{ k: 'a' }],
  });
  assert.ok(Number.isNaN(bad.player.x) && bad.dimension === 'overworld', 'no position: the game uses the spawn');
  assert.equal(bad.player.health, 20);
  assert.deepEqual(bad.inventory.slots, [null, null, null, { id: B.DIRT, count: 2 }]);
  assert.deepEqual(Object.keys(bad.world), ['1,1']);
  assert.ok(rleDecode(bad.world['1,1'], 100).every((v) => v === 0), 'unknown blocks become air');
  assert.deepEqual(bad.blockEntities['2,2,2'], { type: 'chest', slots: [] });
  assert.deepEqual([bad.water, bad.pets, bad.drops, bad.fires], [{}, [], [], []]);
  for (const v of [null, undefined, 3, 'x', [], {}, { seed: 'a' }]) assert.throws(() => checkSave(v));
  assert.ok(!looksWhole(bad) && looksWhole(world(1)));
});

await test('one world in a file, and files from before', async () => {
  const w = world(9);
  const back = importWorld(await exportWorld('My World', w, { playSec: 60 }).text());
  assert.equal(back.slot, 'My World');
  assert.deepEqual([...back.state.world['0,0']], [...w.world['0,0']]);
  assert.deepEqual(back.meta, { playSec: 60 });
  const old = JSON.stringify({ format: 'voxelcraft-world', fileVersion: 1, slot: 'Old', state: { seed: 1, world: { '0,0': 'AAAC' } } });
  assert.equal(importWorld(old).slot, 'Old');
});

await test('all worlds in a file', async () => {
  const f = new WorldsFile();
  f.add({ slot: 'A', state: world(1), meta: { day: 3 } }); f.add({ slot: 'B "q"', state: world(2) });
  const text = await f.blob().text();
  assert.deepEqual(importWorlds(text).map((w) => [w.slot, w.state.lastPlayed]), [['A', 1], ['B "q"', 2]]);
  for (const t of ['', '{', '[]', '{"format":"x"}', '{"format":"voxelcraft-worlds","worlds":[]}', text.slice(0, -30)]) assert.throws(() => importWorlds(t));
});

await test('the export reminder', () => {
  const m = new Map<string, string>();
  set('localStorage', { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); } });
  const metas = { A: { playSec: 3 * 3600 }, B: { playSec: 600 } };
  assert.equal(reminderDue(['A', 'B'], metas), 0);
  metas.B.playSec = 3 * 3600;
  assert.equal(reminderDue(['A', 'B'], metas), 6);
  assert.equal(reminderDue(['A'], metas), 0, 'only worlds that are still here');
  remindLater();
  assert.equal(reminderDue(['A', 'B'], metas), 0);
  assert.equal(reminderDue(['A', 'B'], metas, Date.now() + 4 * 86_400_000), 6);
  noteExport(['A', 'B'], metas);
  assert.equal(reminderDue(['A', 'B'], metas, Date.now() + 4 * 86_400_000), 0);
  metas.A.playSec += 5 * 3600;
  assert.equal(reminderDue(['A', 'B'], metas), 5);
});

// --- two tabs -------------------------------------------------------------------------------
class FakeLocks {
  held = new Map<string, { free: () => void; steal: () => void }>();
  async request(name: string, o: { ifAvailable?: boolean; steal?: boolean }, cb: (l: object | null) => Promise<void> | undefined): Promise<void> {
    await wait(1);
    const cur = this.held.get(name);
    if (cur && o.ifAvailable) { await cb(null); return; }
    if (cur && o.steal) cur.steal();
    let steal = (): void => {};
    const stolen = new Promise<never>((_, no) => { steal = () => no(new DOMException('stolen', 'AbortError')); });
    const me = { free: () => {}, steal };
    this.held.set(name, me);
    try { await Promise.race([cb({}), stolen]); } finally { if (this.held.get(name) === me) this.held.delete(name); }
  }
}
for (const [label, locks] of [['with Web Locks', new FakeLocks()], ['over plain http', undefined]] as const) {
  await test(`the same world in two tabs (${label})`, async () => {
    set('navigator', { locks });
    const log: string[] = [];
    const a = (await WorldLock.take('W'))!;
    assert.ok(a);
    a.onLost = () => log.push('a lost'); a.onAsked = () => { log.push('a asked'); setTimeout(() => a.release(), 100); };
    assert.equal(await WorldLock.take('W'), null, 'the second tab is told');
    assert.ok(await WorldLock.take('Another').then((l) => { l?.release(); return l; }));
    const b = (await WorldLock.takeOver('W'))!;
    assert.deepEqual(log, ['a asked'], 'the first saves and lets go');
    assert.ok(b && b.mine && !a.mine);
    b.onLost = () => log.push('b lost'); b.onAsked = () => { /* asleep */ };
    const c = (await WorldLock.takeOver('W', 700))!;
    await wait(20);
    assert.ok(c.mine && !b.mine, 'a sleeping tab loses it');
    assert.deepEqual(log, ['a asked', 'b lost']);
    c.release();
    const d = await WorldLock.take('W');
    assert.ok(d); d!.release();
  });
}

void G;
console.log(`saves: ${n} checks passed`);
process.exit(0);
