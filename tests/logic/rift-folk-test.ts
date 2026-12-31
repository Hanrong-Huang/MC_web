// The people of the rifts: everybody stands on ground with room for them, what
// lies hidden can be reached, every flag that is asked for can be had, and the
// land that grows on the blank paper leaves the way through it open.
//   npx esbuild tests/logic/rift-folk-test.ts --bundle --platform=node --format=esm --loader:.css=empty --outfile=/tmp/rift-folk-test.mjs && node /tmp/rift-folk-test.mjs
import assert from 'node:assert/strict';
import { B, isSolid } from '../../src/engine/Blocks';
import { homeOf, riftMap } from '../../src/rifts/build';
import { isRiftArm } from '../../src/rifts/folk/items';
import { armOf } from '../../src/rifts/folk/arms';
import type { Cast, Here } from '../../src/rifts/folk/cast';
import { grown, inside, pond, TOP, tree, treeAt, X0, X1, Z0, Z1 } from '../../src/rifts/ink/blankMap';
import { inkCast } from '../../src/rifts/ink/folk';
import { sheet, uOf, wx } from '../../src/rifts/ink/scroll';
import { clockCast, formOf, ROAD } from '../../src/rifts/clock/folk';
import { LAST, px, pz, TOP as DIAL } from '../../src/rifts/clock/plan';
import { cityCast, EAVES, ROAD as STREETS } from '../../src/rifts/city/folk';
import { BASE } from '../../src/rifts/city/home';
import { MOVERS, OUT_THERE } from '../../src/rifts/folk/moving';
import { giantCast } from '../../src/rifts/giant/folk';

const casts: [string, Cast][] = [['ink', inkCast]];
for (const [id, cast] of casts) {
  const run = riftMap(id), home = riftMap(homeOf(id));
  const here = (part: number, atHome: boolean, x: number, flags: string[] = []): Here => ({ home: atHome, part, clues: 0, has: (f) => flags.includes(f), count: () => 0, set: () => {}, run: { host: {}, map: atHome ? home : run, player: { pos: { x } }, save: { falls: 0 }, t: 0 } as unknown as Here['run'] });
  let n = 0;
  const bad: string[] = [];
  for (const p of cast.people) for (const s of p.stands) for (const [m, h] of [[run, false], [home, true]] as const) {
    let on = false;
    for (let part = 0; part < 6 && !on; part++) for (let u = 0; u < 1300 && !on; u += 3) on = !s.when || s.when(here(part, h, wx(u), ['dot:bird', 'dot:fish', 'dot:tree'])) || s.when(here(part, h, wx(u)));
    if (!on) continue;
    const x = Math.floor(s.x), y = Math.floor(s.y), z = Math.floor(s.z);
    // (drawings that become ground are not in the map; people stand on what is always there.)
    if (!isSolid(m.get(x, y - 1, z))) bad.push(`${id}: ${p.id} has no ground at u ${uOf(s.x)}, ${s.y}, ${s.z}`);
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
    const h = { home: atHome, part, clues: 0, has: () => false, count: () => 0, set: () => {}, run: { host: {}, map, save: { falls: 0 }, t: 1, player: { pos: { x, y: 40, z } }, level: { below: !!(bits & 1), goal: () => null, hunt: { gone: !!(bits & 2) }, props: { isDown: () => !!(bits & 4), tower: () => ({ state: 'stand' }) }, fights: { get: (q: number) => ({ state: bits & 16 || (bits & 8 && q < 4) ? 'done' : 'wait' }) } } } } as unknown as Here;
    const on = giantCast.people[0].stands.filter((s) => !s.when || s.when(h));
    assert.equal(on.length, 1, `the guard has ${on.length} places in part ${part}`); stands.add(on[0]);
    for (const p of giantCast.people) for (const l of [...(p.barks ?? []), ...p.lines, ...(p.topics ?? []), ...(p.goods ?? [])]) l.when?.(h);
  }
  assert.equal(stands.size, giantCast.people[0].stands.length, 'one of his places is never taken');
  for (const p of giantCast.people) for (const l of [p.barks ?? [], p.lines, p.topics ?? [], p.goods ?? []]) assert.equal(new Set(l.map((q) => q.id)).size, l.length, `${p.id} says two things under one name`);
  console.log(`ok   giant: ${n} places to stand, ${giantCast.finds.length} finds`);
}

{ // the clocktower: the same, the mender is always in one place and never behind you, and once it goes you can walk to its top
  const map = riftMap('clock'), home = riftMap(homeOf('clock')), bad: string[] = [];
  const free = (m: typeof map, x: number, y: number, z: number): boolean => { const id = m.get(x, y, z); return !isSolid(id); };
  let n = 0;
  const here = (s: number, atHome: boolean, years = 2.9): Here => ({ home: atHome, part: 0, clues: 1, has: () => false, count: () => 0, set: () => {}, known: () => [], run: { host: {}, map, save: { falls: 4, bag: { fast0: 1 } }, t: 1, crew: { purse: { add() {} } }, ui: { guide: { show() {} } }, player: { hp: 10, pos: { x: px(s), y: 40, z: pz(s) } }, level: { s, years, goal: () => null, gift() {} } } }) as unknown as Here;
  for (const p of clockCast.people) for (const s of p.stands) {
    const x = Math.floor(s.x), y = Math.floor(s.y), z = Math.floor(s.z), runs = [-20, ...ROAD.map((q) => q.from + 1)].some((q) => !s.when || s.when(here(q, false)));
    for (const [m, on] of [[map, runs], [home, !s.when || s.when(here(3, true))]] as const) if (on) { if (!isSolid(m.get(x, y - 1, z))) bad.push(`${p.id} has no ground at ${s.x}, ${s.y}, ${s.z}`); for (let k = 0; k < 2; k++) if (isSolid(m.get(x, y + k, z))) bad.push(`${p.id} stands in a wall at ${s.x}, ${s.y}, ${s.z}`); }
    n++;
  }
  for (const f of clockCast.finds) { if (isSolid(map.get(Math.floor(f.x), Math.floor(f.y), Math.floor(f.z)))) bad.push(`${f.id} is inside a block`); if (!isSolid(map.get(Math.floor(f.x), Math.floor(f.y) - 1, Math.floor(f.z)))) bad.push(`${f.id} hangs in the air`); if (f.item) assert.ok(isRiftArm(f.item) && armOf(f.item)?.swung && armOf(f.item)?.charged); }
  assert.deepEqual([...new Set(bad)], []);
  for (const atHome of [false, true]) for (let s = -26; s < 692; s += 3) for (const years of [0.5, 1.5, 2.9]) {
    const h = here(s, atHome, years);
    for (const p of clockCast.people) {
      const on = p.stands.filter((q) => !q.when || q.when(h));
      assert.ok(on.length >= 1 && (p.id === 'early' || on.length === 1), `${p.id} has ${on.length} places at ${s}`);
      for (const l of [...(p.barks ?? []), ...p.lines, ...(p.topics ?? []), ...(p.goods ?? [])]) l.when?.(h);
      for (const q of p.topics ?? []) if (typeof q.text === 'function') assert.ok(q.text(h).length);
    }
    assert.equal(formOf(h), years > 2 ? 0 : years > 1 ? 1 : 2);
  }
  for (let i = 1; i < ROAD.length; i++) assert.ok(ROAD[i].s > ROAD[i].from && ROAD[i].from > ROAD[i - 1].s, `at ${ROAD[i].from} the mender would be seen to jump`);
  for (const p of clockCast.people) for (const l of [p.barks ?? [], p.lines, p.topics ?? [], p.goods ?? []]) assert.equal(new Set(l.map((q) => q.id)).size, l.length, `${p.id} says two things under one name`);
  // on foot: a step up, any way down, up a ladder; two blocks of room
  const st = home.at('start'), stand = (x: number, y: number, z: number): boolean => free(home, x, y, z) && free(home, x, y + 1, z) && (isSolid(home.get(x, y - 1, z)) || home.get(x, y, z) === B.LADDER || home.get(x, y - 1, z) === B.LADDER);
  const seen = new Set<string>(), todo: [number, number, number][] = [[Math.floor(st.x), Math.floor(st.y), Math.floor(st.z)]];
  let top = 0, far = 0;
  while (todo.length) {
    const [x, y, z] = todo.pop()!, k = `${x},${y},${z}`; if (seen.has(k)) continue; seen.add(k); top = Math.max(top, y);
    if (home.get(x, y, z) === B.LADDER) todo.push([x, y + 1, z]);
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (const d of [1, 0, -1, -2]) {
      // (a slab under your feet lets you up one more)
      const Y = y + d; if (stand(x + a, Y, z + b) && (d < 1 || free(home, x, y + 2, z)) && (d > -1 || free(home, x + a, y, z + b))) { todo.push([x + a, Y, z + b]); break; }
    }
  }
  far = seen.size;
  assert.ok(top >= DIAL, `the way up through the finished clock ends at ${top}`);
  void LAST;
  console.log(`ok   clock: ${n} places to stand, ${clockCast.finds.length} finds, ${far} places on foot, up to ${top}`);
}

{ // the two cities: everybody has ground under their soles (which may be over them), Eave is never on your street unless there is no other, and the snow leads down to the key
  const map = riftMap('city'), home = riftMap(homeOf('city')), bad: string[] = [];
  const here = (z: number, up: 1 | -1, atHome: boolean): Here => ({ home: atHome, part: 0, clues: 1, has: () => false, count: () => 0, set: () => {}, known: () => [1], run: { host: {}, map, save: { falls: 4, bag: {} }, t: 1, crew: { purse: { add() {} } }, ui: { guide: { show() {} } }, player: { hp: 10, up, pos: { x: 48, y: 48, z } }, level: { gift() {} } } }) as unknown as Here;
  let n = 0;
  for (const p of cityCast.people) for (const s of p.stands) {
    const up = s.up ?? 1, x = Math.floor(s.x), z = Math.floor(s.z), feet = up > 0 ? Math.ceil(s.y) : Math.floor(s.y) - 1, tall = Math.ceil(p.tall * (p.scale ?? 1) - 0.35);
    const atHome = !s.when || [1, -1].some((u) => s.when!(here(360, u as 1 | -1, true))), runs = !s.when || STREETS.some((q) => [1, -1].some((u) => s.when!(here(Math.max(q.to + 0.5, -300), u as 1 | -1, false))));
    for (const [m, on] of [[map, runs], [home, atHome]] as const) if (on) {
      const under = m.get(x, s.y % 1 ? Math.floor(s.y) : up > 0 ? s.y - 1 : s.y, z);
      if (!isSolid(under)) bad.push(`${p.id} has nothing to stand on at ${s.x}, ${s.y}, ${s.z}`);
      for (let k = 0; k < tall; k++) if (m.get(x, feet + k * up, z)) bad.push(`${p.id} is in a wall at ${s.x}, ${s.y}, ${s.z} (${k})`);
    }
    assert.ok(atHome || runs, `${p.id} is never at ${s.x}, ${s.z}`);
    n++;
  }
  for (const f of cityCast.finds) for (const m of f.when ? [home] : [map]) {
    if (isSolid(m.get(Math.floor(f.x), Math.floor(f.y), Math.floor(f.z)))) bad.push(`${f.id} is inside a block`);
    if (![-1, 1].some((d) => [1, 2].some((k) => isSolid(m.get(Math.floor(f.x), Math.floor(f.y) + d * k, Math.floor(f.z)))))) bad.push(`${f.id} hangs in the air`);
    if (f.item) assert.ok(isRiftArm(f.item) && armOf(f.item)?.swung && armOf(f.item)?.charged);
  }
  assert.deepEqual([...new Set(bad)], []);
  for (const atHome of [false, true]) for (let z = 370; z > -300; z -= 3) for (const up of [1, -1] as const) {
    const h = here(z, up, atHome);
    for (const p of cityCast.people) {
      const on = p.stands.filter((q) => !q.when || q.when(h));
      assert.ok(on.length >= 1 && (p.id.endsWith('er') || on.length === 1), `${p.id} has ${on.length} places at ${z}`);
      if (p.id === 'eave') { const only = STREETS.find((q) => z > q.to)?.only; assert.ok(on[0].up !== up || (!atHome && only), `Eave is on your street at ${z}`); }
      if (p.id === 'updown') assert.equal(on[0].up, -up);
      for (const l of [...(p.barks ?? []), ...p.lines, ...(p.topics ?? []), ...(p.goods ?? [])]) l.when?.(h);
      for (const q of p.topics ?? []) if (typeof q.text === 'function') assert.ok(q.text(h).length);
    }
  }
  assert.equal(EAVES.length, 14);
  for (let i = 1; i < STREETS.length; i++) assert.ok(STREETS[i].to < STREETS[i - 1].to && STREETS[i].z < STREETS[i - 1].to - 2, `at ${STREETS[i - 1].to} she would be behind you`);
  for (const p of cityCast.people) for (const l of [p.barks ?? [], p.lines, p.topics ?? [], p.goods ?? []]) assert.equal(new Set(l.map((q) => q.id)).size, l.length, `${p.id} says two things under one name`);
  // down the snow and up again, and along the lower street to the fire
  const st = home.at('start'), free = (x: number, y: number, z: number): boolean => !isSolid(home.get(x, y, z)), stand = (x: number, y: number, z: number): boolean => free(x, y, z) && free(x, y + 1, z) && isSolid(home.get(x, y - 1, z));
  const walk = (from: [number, number, number], ok: (x: number, y: number, z: number) => boolean): boolean => {
    const seen = new Set<string>(), todo = [from];
    while (todo.length) {
      const [x, y, z] = todo.pop()!, k = `${x},${y},${z}`; if (seen.has(k)) continue; seen.add(k); if (ok(x, y, z)) return true;
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (const d of [1, 0, -1]) if (stand(x + a, y + d, z + b) && (d < 1 || free(x, y + 2, z)) && (d > -1 || free(x + a, y + 1, z + b))) { todo.push([x + a, y + d, z + b]); break; }
    }
    return false;
  };
  const s0: [number, number, number] = [Math.floor(st.x), st.y, Math.floor(st.z)], key = (x: number, y: number, z: number): boolean => y === BASE.y && Math.hypot(x - BASE.x, z - BASE.z) < 2.5;
  assert.ok(walk(s0, key), 'the snow leads down to the key'); assert.ok(walk([BASE.x + 2, BASE.y, BASE.z], (x, y, z) => x === s0[0] && y === s0[1] && z === s0[2]), 'and up again');
  for (let z = 352; z > 175; z--) if (z < 245 || z > 263) for (const x of [47, 48, 49]) assert.ok([47, 46, 45].some((y) => isSolid(home.get(x, y, z))), `a hole in the lower street at ${x}, ${z}`);
  assert.ok(walk(s0, (_x, _y, z) => z === 175), 'the lower street can be walked to the fire');
  console.log(`ok   city: ${n} places to stand, ${cityCast.finds.length} finds, the snow stairs go down and up`);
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
{ // one of each finished rift may be asked to move out, once, and only at home
  const casts = { ink: inkCast, clock: clockCast, city: cityCast, giant: giantCast } as const;
  for (const [id, cast] of Object.entries(casts)) {
    const who = cast.people.find((p) => p.id === MOVERS[id as keyof typeof casts]);
    assert.ok(who, `${id}: nobody to move out`);
    const q = who.topics?.find((t) => t.id === 'move'), flags = new Set<string>(), at = (home: boolean, band?: object): Here => ({ home, run: { host: { band } }, has: (f: string) => flags.has(f) }) as unknown as Here;
    assert.ok(q && q.when!(at(true)) && !q.when!(at(false)) && !q.when!(at(true, {})), `${id}: not asked at home, or asked in a shared world`);
    flags.add(OUT_THERE(who.id)); assert.ok(!q.when!(at(true)), `${id}: asked twice`);
    assert.equal(cast.people.filter((p) => p.topics?.some((t) => t.id === 'move')).length, 1, `${id}: more than one may go`);
  }
  console.log('ok   one of each finished rift may move out into the world');
}
void sheet;
