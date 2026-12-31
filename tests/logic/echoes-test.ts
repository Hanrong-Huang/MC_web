// What beaten rifts leave in the main world: only on land nobody has changed,
// with daylight under the islands; the midnight house put back cell by cell and
// never in a save; one trophy of a kind is as good as ten; old saves.
import assert from 'node:assert/strict';
import { B, ID_LIMIT, META_BLOCKS, def, hasDef } from '../../src/engine/Blocks';
import { CX, CZ, CY, Chunk } from '../../src/engine/Chunk';
import { rleDecode as decodeSaved } from '../../src/engine/Persistence';
import { World } from '../../src/engine/World';
import { WorldGenerator } from '../../src/engine/WorldGenerator';
import { E, TROPHIES } from '../../src/echoes/ids';
import { GIFTS, gift } from '../../src/echoes/gifts';
import { houseCells, isMidnight, lower, raise, theirs } from '../../src/echoes/midnight';
import { FIRST, SEWING, begin, dialPiece, emptyPlan, firstOf, readPlan, ruinOf, spotsNear, type EchoPlan, type Spot } from '../../src/echoes/plan';
import { GEAR_OF, SOLES, landing, ring } from '../../src/gear/data';
import { RIFT_IDS } from '../../src/rifts/ids';
import { riftPlaces } from '../../src/rifts/places';
import { REACH, TROPHY_OF, felt, gathered, readPlaced, type Placed } from '../../src/trophies/data';

let n = 0;
const test = (name: string, f: () => void): void => { const t = performance.now(); f(); n++; console.log(`ok   ${name} (${Math.round(performance.now() - t)} ms)`); };
const SEEDS = [12345, 77, 2024];
const land = (g: WorldGenerator, cx: number, cz: number): Chunk => { const c = new Chunk(cx, cz); g.generate(c); g.drainStates({ doorStates: new Map(), torchFacings: new Map(), bedFacings: new Map() }); g.takeSprings(); return c; };
const same = (a: Uint16Array, b: Uint16Array): number => { let d = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) d++; return d; };
const all: EchoPlan = { on: { city: 1, ink: 1, clock: 1, giant: 1 }, off: [], at: {} };
const chunksRound = (s: Spot, r = s.r): [number, number][] => { const out: [number, number][] = []; for (let z = Math.floor((s.z - r) / CZ); z <= Math.floor((s.z + r) / CZ); z++) for (let x = Math.floor((s.x - r) / CX); x <= Math.floor((s.x + r) / CX); x++) out.push([x, z]); return out; };

test('land without echoes, and older land, is what it was', () => {
  for (const v of [1, 2, 3]) {
    const a = new WorldGenerator(12345, v), b = new WorldGenerator(12345, v);
    b.echo = v === 3 ? emptyPlan() : all;
    for (let i = 0; i < 14; i++) { const cx = (i * 7) % 23 - 11, cz = (i * 5) % 19 - 9; assert.equal(same(land(a, cx, cz).data, land(b, cx, cz).data), 0, `v${v} ${cx},${cz}`); }
    a.dimension = b.dimension = 'nether';
    assert.equal(same(land(a, 1, 2).data, land(b, 1, 2).data), 0);
  }
});

test('the same land whoever makes it, and no cell but where they stand', () => {
  const plain = new WorldGenerator(12345, 3), a = new WorldGenerator(12345, 3), b = new WorldGenerator(12345, 3);
  a.echo = all; b.echo = structuredClone(all);
  let spots = 0;
  for (const kind of ['i', 'c', 'r'] as const) for (const s of spotsNear(a, all, kind, 0, 0, 420).slice(0, 4)) {
    spots++;
    for (const [cx, cz] of chunksRound(s, s.r + 6).reverse()) {
      const x = land(a, cx, cz), y = land(b, cx, cz), p = land(plain, cx, cz);
      assert.equal(same(x.data, y.data), 0);
      for (let i = 0; i < x.data.length; i++) if (x.data[i] !== p.data[i]) {
        const wx = cx * CX + (i & 15), wz = cz * CZ + ((i >> 4) & 15), id = x.data[i];
        const near = (['i', 'c', 'r'] as const).some((k) => spotsNear(a, all, k, wx, wz, k === 'c' ? SEWING + 1 : 26).some((q) => Math.hypot(q.x - wx, q.z - wz) <= (k === 'c' && id >= E.THIMBLE && id <= E.BUTTON_GOLD ? SEWING + 1 : k === 'r' ? 13 : q.r + 1)));
        assert.ok(near, `block ${id} at ${wx},${i >> 8},${wz}`);
      }
    }
  }
  assert.ok(spots >= 8, `${spots} spots`);
});

test('an echo never comes where the land was changed: it moves or stays away', () => {
  for (const seed of SEEDS) {
    const g = new WorldGenerator(seed, 3);
    for (const [id, kind] of [['city', 'i'], ['giant', 'c'], ['clock', 'r']] as const) {
      const before = begin(g, emptyPlan(), id, [], false), was = spotsNear(g, before, kind, 0, 0, 700);
      assert.ok(was.length > 3, `${seed} ${kind}: ${was.length}`);
      // somebody dug under every second of them
      const edited = new Set(was.filter((_, i) => i % 2 === 0).map((s) => `${Math.floor(s.x / CX)},${Math.floor(s.z / CZ)}`));
      const plan = begin(g, emptyPlan(), id, edited, false);
      let moved = 0;
      for (const s of spotsNear(g, plan, kind, 0, 0, 900)) {
        if (plan.at[s.key]) moved++;
        for (const [cx, cz] of chunksRound(s, s.r + 1)) assert.ok(!edited.has(`${cx},${cz}`), `${s.key} stands on ${cx},${cz}`);
      }
      assert.equal(moved + plan.off.filter((k) => !k.endsWith('*') || k === (kind === 'r' ? '' : `${kind}*`)).length >= edited.size - 3, true, `${kind}: ${moved} moved, ${plan.off.length} gone of ${edited.size}`);
      assert.deepEqual(begin(g, plan, id, [], false), plan, 'and begins once');
      assert.deepEqual(readPlan(JSON.parse(JSON.stringify(plan))), plan, 'a save brings the same back');
    }
  }
});

test('the first one waits by its gate until it is let go', () => {
  let shown = 0;
  for (const seed of SEEDS) {
    const g = new WorldGenerator(seed, 3), p = riftPlaces(g);
    const plan = begin(g, emptyPlan(), 'city', []), s = firstOf(g, { ...plan, hold: undefined }, 'i');
    assert.ok(s === null || plan.hold === FIRST.city);
    assert.equal(firstOf(g, plan, 'i'), null);
    if (s) { shown++; assert.ok(Math.hypot(s.x - p.gates.city.x, s.z - p.gates.city.z) < 100); }
    const c = firstOf(g, begin(g, emptyPlan(), 'giant', [], false), 'c');
    if (c) { shown++; assert.ok(Math.hypot(c.x - p.gates.giant.x, c.z - p.gates.giant.z) < 60); }
    assert.equal(readPlan(plan).hold, undefined, 'and after a reload it is simply there');
  }
  assert.ok(shown >= SEEDS.length * 2 - 1, `${shown}`);
});

test('daylight passes the islands', () => {
  const w = new World(12345, 3);
  w.setEcho(all);
  const dark = new World(12345, 3);
  for (const s of spotsNear(w.generator, all, 'i', 0, 0, 500).slice(0, 3)) {
    for (const [cx, cz] of chunksRound(s, s.r + 16)) { w.ensureChunk(cx, cz); dark.ensureChunk(cx, cz); }
    let shade = 0, cells = 0;
    for (let z = s.z - s.r; z <= s.z + s.r; z++) for (let x = s.x - s.r; x <= s.x + s.r; x++) { const y = w.generator.heightAt(x, z) + 1; cells++; if (w.skyLight(x, y, z) < dark.skyLight(x, y, z)) shade++; }
    assert.equal(shade, 0, `${shade} of ${cells} columns darker`);
    // and still after somebody has changed the chunk and it was loaded again
    const c = w.getChunk(s.x >> 4, s.z >> 4)!;
    w.setBlock(s.x, w.generator.heightAt(s.x, s.z) + 1, s.z, B.PLANKS); w.stashModified();
    const back = new World(12345, 3); back.setEcho(all); back.savedChunks.set(c.key, w.savedChunks.get(c.key)!);
    back.ensureChunk(c.cx, c.cz);
    for (let i = 0; i < 256; i++) { const x = c.cx * CX + (i & 15), z = c.cz * CZ + (i >> 4), y = w.generator.heightAt(x, z) + 1; if (x !== s.x || z !== s.z) assert.equal(back.skyLight(x, y, z), w.skyLight(x, y, z)); }
  }
});

/** a world with the ruin's land in it */
function atRuin(seed: number, i = 0): { w: World; s: Spot } {
  const w = new World(seed, 3), plan = begin(w.generator, emptyPlan(), 'clock', [], false);
  w.setEcho(plan);
  const s = spotsNear(w.generator, plan, 'r', 0, 0, 900)[i];
  for (const [cx, cz] of chunksRound(s, 26)) w.ensureChunk(cx, cz);
  return { w, s };
}
const snap = (w: World): string => JSON.stringify([[...w.chunks.values()].map((c) => [c.key, c.modified, Buffer.from(c.data.buffer, c.data.byteOffset, c.data.byteLength).toString('base64'), [...c.heightmap].join(), [...c.torches].sort().join(), [...c.glowers].sort().join()]), [...w.bedFacings].sort(), [...w.torchFacings].sort(), [...w.doorStates.keys()].sort()]);

test('at midnight the house stands for a minute, and every cell is put back', () => {
  for (const seed of SEEDS) for (let i = 0; i < 3; i++) {
    const { w, s } = atRuin(seed, i), r = ruinOf(w.generator, s), was = snap(w);
    const keep = theirs(w, r)!;
    assert.equal(keep.size, 0);
    assert.ok(raise(w, r, keep));
    let wrong = 0;
    for (const c of houseCells(r).values()) if (w.getBlock(c.x, c.y, c.z) !== c.id || w.bedFacings.get(`${c.x},${c.y},${c.z}`) !== c.meta) wrong++;
    assert.equal(wrong, 0, 'it stands whole');
    assert.ok([...w.chunks.values()].every((c) => !c.modified), 'and counts as nobody\'s work');
    assert.equal(raise(w, r, keep), null, 'one at a time');
    lower(w);
    assert.equal(snap(w) === was, true, `seed ${seed}, ruin ${i}`);
    lower(w);
    assert.equal(w.lent, null);
  }
});

test('what the player dug or built there stays, before, during and after', () => {
  const { w, s } = atRuin(12345), r = ruinOf(w.generator, s);
  const cells = [...houseCells(r).values()], mine = cells.filter((c) => c.y === r.y && c.id !== B.AIR).slice(0, 5);
  for (const [i, c] of mine.entries()) w.setBlock(c.x, c.y, c.z, i % 2 ? B.DIAMOND_BLOCK : B.OAK_STAIRS);
  w.bedFacings.set(`${mine[0].x},${mine[0].y},${mine[0].z}`, 2);
  const chest = cells.find((c) => c.y === r.y + 2 && !mine.includes(c))!;
  const was = snap(w), keep = theirs(w, r)!;
  assert.ok(keep.size >= mine.length - 1 && keep.size <= mine.length, `${keep.size}`);
  raise(w, r, keep);
  for (const [i, c] of mine.entries()) assert.equal(w.getBlock(c.x, c.y, c.z), i % 2 ? B.DIAMOND_BLOCK : B.OAK_STAIRS);
  // a save made in that minute has the land as it is by day
  w.stashModified();
  const facings = w.facingsToSave('overworld');
  assert.ok(w.savedChunks.size > 0);
  for (const [k, blob] of w.savedChunks) {
    const d = decodeSaved(blob, CX * CZ * CY), before = JSON.parse(was)[0].find((c: string[]) => c[0] === k)[2];
    assert.equal(Buffer.from(d.buffer, d.byteOffset, d.byteLength).toString('base64') === before, true, k);
  }
  assert.deepEqual([...facings].sort(), JSON.parse(was)[1]);
  assert.ok(chest);
  lower(w);
  assert.equal(snap(w) === was, true);
  // more than a little: it is their place now
  for (const c of cells.filter((q) => q.y === r.y + 1).slice(0, 20)) w.setBlock(c.x, c.y, c.z, B.BRICKS);
  assert.equal(theirs(w, r), null);
});

test('leaving in the middle of it changes nothing either', () => {
  const { w, s } = atRuin(77), r = ruinOf(w.generator, s), key = `${Math.floor(r.x / CX)},${Math.floor(r.z / CZ)}`;
  w.setBlock(r.x, r.y + 30, r.z, B.GLASS); // (so that the chunk is kept)
  const was = w.getChunk(Math.floor(r.x / CX), Math.floor(r.z / CZ))!.data.slice(), beds = JSON.stringify([...w.bedFacings].sort());
  raise(w, r, theirs(w, r)!);
  w.switchDimension('nether');
  lower(w);
  assert.equal(same(decodeSaved(w.dimData.overworld.savedChunks.get(key)!, was.length), was), 0);
  w.switchDimension('overworld');
  assert.equal(JSON.stringify([...w.bedFacings].sort()), beds);
  assert.equal(same(w.ensureChunk(Math.floor(r.x / CX), Math.floor(r.z / CZ)).data, was), 0);
});

test('midnight is one real minute', () => { let on = 0; for (let i = 0; i < 1200; i++) if (isMidnight((i + 0.5) / 1200)) on++; assert.equal(on, 60); assert.ok(isMidnight(0.75)); });

test('the dial over the Clocktower is made whole, unless somebody built there', () => {
  const g = new WorldGenerator(12345, 3), p = riftPlaces(g).gates.clock, plan = begin(g, emptyPlan(), 'clock', []);
  assert.equal(dialPiece(g, plan).length, 0, 'not before it is seen');
  const cells = dialPiece(g, { ...plan, hold: undefined });
  assert.ok(cells.length >= 6);
  g.dimension = 'nether';
  const x0 = Math.floor(cells[0][0] / CX), z0 = Math.floor(cells[0][2] / CZ), plain = land(g, x0, z0);
  g.echo = { ...plan, hold: undefined };
  const whole = land(g, x0, z0);
  assert.equal(same(plain.data, whole.data), cells.filter(([x, , z]) => Math.floor(x / CX) === x0 && Math.floor(z / CZ) === z0).length);
  assert.ok(begin(g, emptyPlan(), 'clock', [], true, new Set([`${x0},${z0}`])).off.includes(FIRST.clock));
  assert.ok(p);
});

test('trophies: one or ten of a kind are the same, and only so near', () => {
  const at = (id: number, x: number, dim = 'overworld'): Placed => ({ id, dim, x, y: 70, z: 0 });
  const one = [at(E.TILE_LANTERN, 0)], ten = Array.from({ length: 10 }, (_, i) => at(E.TILE_LANTERN, i % 3));
  for (const x of [0, 10, 15, 40]) assert.equal(felt(one, 'soft', 'overworld', x, 70, 0), felt(ten.slice(0, 1), 'soft', 'overworld', x, 70, 0));
  assert.equal(felt(ten, 'soft', 'overworld', 0.5, 70.5, 0.5), true); // (a yes, never a number to add up)
  assert.equal(felt(one, 'soft', 'overworld', REACH + 1.5, 70, 0), false);
  assert.equal(felt(one, 'soft', 'nether', 0, 70, 0), false);
  assert.equal(felt(one, 'dye', 'overworld', 0, 70, 0), false);
  const five = [E.TILE_LANTERN, E.LIVING_PICTURE, E.HOUSE_CLOCK, E.TIN_CAT, E.BLANK_BLOCK].map((id, i) => at(id, i * 2));
  assert.equal(gathered(five)?.id, E.BLANK_BLOCK);
  assert.equal(gathered(five.slice(1)), null);
  assert.equal(gathered(five.map((p, i) => (i === 2 ? { ...p, dim: 'nether' } : p))), null);
  assert.equal(gathered(five.map((p, i) => (i === 0 ? { ...p, x: 60 } : p))), null);
  assert.deepEqual(readPlaced(JSON.parse(JSON.stringify(five))), five);
  assert.deepEqual(readPlaced([{ id: 1, dim: 'overworld', x: 1, y: 2, z: 3 }, null, { id: E.TIN_CAT, dim: 4 }, 'x']), []);
  assert.deepEqual(readPlaced(undefined), []);
});

test('every boss gives a trophy, every rift but the last its gear', () => {
  assert.deepEqual(RIFT_IDS.map((r) => TROPHY_OF[r]).sort(), [...TROPHIES].sort());
  for (const r of RIFT_IDS) { assert.ok(def(TROPHY_OF[r]).block); assert.equal(def(TROPHY_OF[r]).drop, null); if (r !== 'patch') assert.ok(hasDef(GEAR_OF[r]!)); }
  for (const id of TROPHIES) { assert.ok(META_BLOCKS.has(id)); assert.ok(id < ID_LIMIT); }
});

test('landing: boots halve it, the lantern takes it all, together no more than that', () => {
  assert.equal(landing(9, false, false), 9); assert.equal(landing(9, true, false), 4); assert.equal(landing(9, false, true), 0); assert.equal(landing(9, true, true), 0);
  assert.equal(ring(SOLES.from - 0.1), 0); assert.ok(ring(SOLES.from) >= 1); assert.equal(ring(300), SOLES.most);
});

test('gifts are things that exist, a few at a time', () => {
  for (const what of Object.keys(GIFTS) as (keyof typeof GIFTS)[]) for (let i = 0; i < 60; i++) {
    const g = gift(what);
    assert.ok(g.length > 0 && g.length < 8);
    assert.equal(new Set(g.map((x) => x.id)).size, g.length, 'never one twice');
    for (const x of g) { assert.ok(hasDef(x.id)); assert.ok(x.count > 0 && x.count <= 64); }
  }
});

test('a damaged plan is read as far as it makes sense', () => {
  assert.deepEqual(readPlan(null), emptyPlan()); assert.deepEqual(readPlan({ on: { city: true, moon: 1 }, off: ['i1,2', 'x', 4], at: { 'i1,1': [1, 2, 3, 4], 'c0,0': [1, 'a'], bad: [1, 2, 3, 4] } }), { on: { city: 1 }, off: ['i1,2'], at: { 'i1,1': [1, 2, 3, 4] } });
});

test('new land costs no more than before', () => {
  const a = new WorldGenerator(2024, 3), b = new WorldGenerator(2024, 3);
  b.echo = all;
  land(a, 90, 90); land(b, 90, 90);
  const time = (g: WorldGenerator, k: number): number => { const t = performance.now(); for (let i = 0; i < 120; i++) land(g, 200 + k * 40 + i % 12, 200 + Math.floor(i / 12)); return (performance.now() - t) / 120; };
  let x = Infinity, y = Infinity;
  for (let k = 0; k < 3; k++) { x = Math.min(x, time(a, k)); y = Math.min(y, time(b, k)); }
  console.log(`     ${x.toFixed(2)} ms a chunk without, ${y.toFixed(2)} ms with all four`);
  assert.ok(y < x * 1.25 + 0.4, `${x} -> ${y}`);
});

console.log(`\nALL PASS (${n})`);
