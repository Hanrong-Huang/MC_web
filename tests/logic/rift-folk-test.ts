// The people of the rifts: everybody stands on ground with room for them, what
// lies hidden can be reached, every flag that is asked for can be had, and the
// land that grows on the blank paper leaves the way through it open.
//   npx esbuild tests/logic/rift-folk-test.ts --bundle --platform=node --format=esm --loader:.css=empty --outfile=/tmp/rift-folk-test.mjs && node /tmp/rift-folk-test.mjs
import assert from 'node:assert/strict';
import { isSolid } from '../../src/engine/Blocks';
import { homeOf, riftMap } from '../../src/rifts/build';
import { isRiftArm } from '../../src/rifts/folk/items';
import { armOf } from '../../src/rifts/folk/arms';
import type { Cast, Here } from '../../src/rifts/folk/cast';
import { grown, inside, pond, TOP, tree, treeAt, X0, X1, Z0, Z1 } from '../../src/rifts/ink/blankMap';
import { inkCast } from '../../src/rifts/ink/folk';
import { sheet, uOf, wx } from '../../src/rifts/ink/scroll';
import { giantCast } from '../../src/rifts/giant/folk';

const casts: [string, Cast][] = [['ink', inkCast]];
for (const [id, cast] of casts) {
  const run = riftMap(id), home = riftMap(homeOf(id));
  const here = (part: number, atHome: boolean, x: number, flags: string[] = []): Here => ({ home: atHome, part, clues: 0, has: (f) => flags.includes(f), count: () => 0, set: () => {}, run: { map: atHome ? home : run, player: { pos: { x } }, save: { falls: 0 }, t: 0 } as unknown as Here['run'] });
  let n = 0;
  const bad: string[] = [];
  for (const p of cast.people) for (const s of p.stands) for (const [m, h] of [[run, false], [home, true]] as const) {
    let on = false;
    for (let part = 0; part < 6 && !on; part++) for (let u = 0; u < 1300 && !on; u += 3) on = !s.when || s.when(here(part, h, wx(u), ['dot:bird', 'dot:fish', 'dot:tree'])) || s.when(here(part, h, wx(u)));
    if (!on) continue;
    const x = Math.floor(s.x), y = Math.floor(s.y), z = Math.floor(s.z);
    // (drawings that become ground are not in the map; people stand on what is always there. The bank gets its depth from the level)
    if (!(h && y === 48) && !isSolid(m.get(x, y - 1, z))) bad.push(`${id}: ${p.id} has no ground at u ${uOf(s.x)}, ${s.y}, ${s.z}`);
    if (isSolid(m.get(x, y, z)) || isSolid(m.get(x, y + 1, z))) bad.push(`${id}: ${p.id} stands in a wall at u ${uOf(s.x)}, ${s.y}`);
    n++;
  }
  for (const f of cast.finds) if (isSolid(run.get(Math.floor(f.x), Math.floor(f.y), Math.floor(f.z)))) bad.push(`${id}: ${f.id} is inside a block`);
  assert.deepEqual([...new Set(bad)], []);
  assert.equal(new Set(cast.people.map((p) => p.id)).size, cast.people.length);
  for (const p of cast.people) for (const l of [p.barks ?? [], p.lines, p.topics ?? [], p.goods ?? []]) assert.equal(new Set(l.map((q) => q.id)).size, l.length, `${p.id} says two things under one name`);
  if (cast.way) for (let part = 0; part < 6; part++) for (let u = 0; u < 1290; u += 7) assert.ok(cast.way(here(part, false, wx(u))));
  for (const f of cast.finds) if (f.item) assert.ok(isRiftArm(f.item) && armOf(f.item)?.swung);
  console.log(`ok   ${id}: ${n} places to stand, ${cast.finds.length} finds`);
}

{ // the giant's room: the same, and wherever you are in it exactly one place is the guard's
  const map = riftMap('giant'), home = riftMap(homeOf('giant')), bad: string[] = [];
  let n = 0;
  for (const p of giantCast.people) for (const s of p.stands) {
    const x = Math.floor(s.x), y = Math.floor(s.y), z = Math.floor(s.z), tall = p.tall * (p.scale ?? 1) > 1 ? 2 : 1;
    for (const m of [map, home]) { if (!isSolid(m.get(x, y - 1, z))) bad.push(`${p.id} has no ground at ${s.x}, ${s.y}, ${s.z}`); for (let k = 0; k < tall; k++) if (isSolid(m.get(x, y + k, z))) bad.push(`${p.id} stands in a wall at ${s.x}, ${s.y}, ${s.z}`); }
    n++;
  }
  for (const f of giantCast.finds) { if (isSolid(map.get(Math.floor(f.x), Math.floor(f.y), Math.floor(f.z)))) bad.push(`${f.id} is inside a block`); if (f.item) assert.ok(isRiftArm(f.item) && armOf(f.item)?.charged); }
  assert.deepEqual([...new Set(bad)], []);
  const stands = new Set<unknown>();
  for (const atHome of [false, true]) for (let part = 0; part < 5; part++) for (let bits = 0; bits < 32; bits++) for (let x = 20; x < 124; x += 9) for (let z = 5; z < 146; z += 10) {
    const h = { home: atHome, part, clues: 0, has: () => false, count: () => 0, set: () => {}, run: { map, save: { falls: 0 }, t: 1, player: { pos: { x, y: 40, z } }, level: { below: !!(bits & 1), goal: () => null, hunt: { gone: !!(bits & 2) }, props: { isDown: () => !!(bits & 4), tower: () => ({ state: 'stand' }) }, fights: { get: (q: number) => ({ state: bits & 16 || (bits & 8 && q < 4) ? 'done' : 'wait' }) } } } } as unknown as Here;
    const on = giantCast.people[0].stands.filter((s) => !s.when || s.when(h));
    assert.equal(on.length, 1, `the guard has ${on.length} places in part ${part}`); stands.add(on[0]);
    for (const p of giantCast.people) for (const l of [...(p.barks ?? []), ...p.lines, ...(p.topics ?? []), ...(p.goods ?? [])]) l.when?.(h);
  }
  assert.equal(stands.size, giantCast.people[0].stands.length, 'one of his places is never taken');
  for (const p of giantCast.people) for (const l of [p.barks ?? [], p.lines, p.topics ?? [], p.goods ?? []]) assert.equal(new Set(l.map((q) => q.id)).size, l.length, `${p.id} says two things under one name`);
  console.log(`ok   giant: ${n} places to stand, ${giantCast.finds.length} finds`);
}

{ // the blank paper
  const solid = new Set<string>(), at = (x: number, y: number, z: number): string => `${x},${y},${z}`;
  let trees = 0, cells = 0, water = 0;
  for (let x = X0; x <= X1; x++) for (let z = Z0; z <= Z1; z++) if (inside(x, z) > 0) {
    cells++;
    let top = TOP;
    for (const [y, id] of grown(x, z)) if (isSolid(id)) { solid.add(at(x, y, z)); top = y; }
    if (pond(x, z)) { water++; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) assert.ok(inside(x + a, z + b) > 0, 'the pond would run off the paper'); }
    const t = tree(x, z);
    if (t) { trees++; for (const [a, b, c, id] of treeAt(t, x, z)) if (isSolid(id)) solid.add(at(x + a, top + 1 + b, z + c)); }
  }
  // you can walk from one end to the drawing: some line of open ground all the way
  let reach = new Set<number>([8]);
  for (let x = X1; x > X0 + 8; x--) {
    const open = (z: number): boolean => !solid.has(at(x, TOP + 1, z)) && !solid.has(at(x, TOP + 2, z)) && inside(x, z) > 0;
    const next = new Set<number>();
    for (const z of reach) for (let a = z; open(a) && a < z + 12; a++) next.add(a);
    for (const z of reach) for (let a = z; open(a) && a > z - 12; a--) next.add(a);
    assert.ok(next.size, `the way is shut at x ${x}`);
    reach = next;
  }
  assert.ok(trees > 30 && trees < 700 && water > 60, `${trees} trees, ${water} water`);
  console.log(`ok   the blank paper: ${cells} columns, ${trees} trees, ${water} of water, a way through`);
}
void sheet;
