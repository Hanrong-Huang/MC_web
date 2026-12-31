// The other sides of the rifts in numbers: they are lands of their own, the way
// to them stands open in the finished rift, and on the back of the painting a
// drawing goes where ink falls, comes back, lifts whoever is in its place, and
// never presses anybody against a ceiling.
//   npx esbuild tests/logic/rift-deep-test.ts --bundle --platform=node --format=esm --loader:.css=empty --outfile=/tmp/rift-deep-test.mjs && node /tmp/rift-deep-test.mjs
import assert from 'node:assert/strict';
import { def } from '../../src/engine/Blocks';
import { deepOf, hasDeep, homeOf, riftMap } from '../../src/rifts/build';
import { FINISHING_STROKE } from '../../src/rifts/folk/items';
import { DEEP_NAMES, RIFT_IDS } from '../../src/rifts/ids';
import { AWAY, Lines, RISE } from '../../src/rifts/ink/back/lines';
import { backSheet, FLIP, HEAP, sOf, sx } from '../../src/rifts/ink/back/sheet';
import { front, sheet, turnTo, wx } from '../../src/rifts/ink/scroll';

for (const id of RIFT_IDS) if (hasDeep(id)) {
  const m = riftMap(deepOf(id)), home = riftMap(homeOf(id)), d = home.all('deep')[0];
  assert.ok(DEEP_NAMES[id], `${id}: no name for its other side`);
  assert.ok(m !== riftMap(id) && m.all('start').length === 1 && m.all('end').length === 1, `${id}: no way in or out`);
  assert.ok(d, `${id}: no way through at home`);
  const free = (x: number, y: number, z: number): boolean => home.get(Math.floor(x), Math.floor(y), Math.floor(z)) === 0;
  assert.ok(!free(d.x, d.y - 1, d.z) && free(d.x, d.y, d.z) && free(d.x, d.y + 1, d.z), `${id}: its light stands in a wall or on nothing`);
  assert.ok(riftMap(id).all('deep').length === 0, `${id}: seen before the clear`);
}
assert.equal(def(FINISHING_STROKE).label, 'Finishing Stroke');
console.log('ok   every other side has its own land, a name, a way in and a way out');

const B = backSheet();
assert.equal(sheet(), front(), 'the painting itself is what everybody asks for'); turnTo(B); assert.equal(sheet(), B); assert.equal(riftMap('ink').at('start').x, wx(8));
{ // the land and its drawings
  const m = riftMap(deepOf('ink'));
  for (const [n] of B.marks) { const p = m.at(n); assert.ok(m.get(Math.floor(p.x), p.y - 1, 8) && !m.get(Math.floor(p.x), p.y, 8) && !m.get(Math.floor(p.x), p.y + 1, 8), `${n} is no place to stand`); }
  for (const p of B.pieces) for (let i = 0; i < p.cells.length; i += 3) assert.equal(B.at(p.cells[i], p.cells[i + 1]), 0, `${p.name}: rock in a drawing at ${FLIP - p.cells[i]}, ${p.cells[i + 1]}`);
  for (const g of B.groups) for (const w of g.waves) for (const [k, s, y] of w) { if (k === 'crane') continue; const x = Math.floor(sx(s)); assert.ok(m.get(x, y - 1, 8) && !m.get(x, y, 8) && !m.get(x, y + 1, 8), `${g.id}: a ${k} stands on nothing at ${s}, ${y}`); }
  assert.ok(Math.abs(sOf(sx(17)) - 17) < 1e-9);
  for (let s = Math.ceil(HEAP.s0); s < HEAP.s1; s++) { const x = Math.floor(sx(s)); assert.ok(m.get(x, HEAP.y - 1, 8), 'a hole in the last floor'); assert.ok(m.get(x, HEAP.y - HEAP.deep - 1, 8), 'a pit without a bottom'); }
  console.log('ok   nothing stands on air, no rock in a drawing, no pit without a bottom');
}

const cells = new Map<string, number>();
const m = riftMap(deepOf('ink')), key = (x: number, y: number, z: number): string => `${x},${y},${z}`;
const at = (x: number, y: number, z: number): number => cells.get(key(x, y, z)) ?? m.get(x, y, z);
const world = { setBlock: (x: number, y: number, z: number, id: number) => { cells.set(key(x, y, z), id); return true; }, getBlock: at, isSolidAt: (x: number, y: number, z: number) => at(x, y, z) !== 0 };
const nothing = (): void => { /* */ };
const player = { pos: { x: sx(5), y: 62, z: 8.5 }, vel: { x: 0, y: 0, z: 0 }, dead: false, onGround: true, clearFall: nothing };
const hits: number[] = [];
const run = { world, player, sfx: nothing, shake: nothing, actors: { list: [] as unknown[], hit: (_a: unknown, h: { dmg: number }) => hits.push(h.dmg) } };
const L = new Lines(run as never, { strokes: { set: nothing } } as never, { fill: nothing, splash: nothing, wash: nothing } as never);
L.reset(0);
const live = (secs: number): void => { for (let t = 0; t < secs; t += 1 / 60) L.update(1 / 60, 1 / 60); };
const full = (l: (typeof L.all)[number]): number => { let n = 0; for (let i = 0; i < l.p.cells.length; i += 3) if (at(1339 - l.p.cells[i], l.p.cells[i + 1], 8)) n++; return n / (l.p.cells.length / 3); };
const mid = (l: (typeof L.all)[number]): number => (l.p.u0 + l.p.u1) / 2;
{
  const w = L.named('wall')[0];
  assert.equal(full(w), 1); assert.ok(L.ink(mid(w), w.p.y0 + 1, 3.8, 3.4) >= 1); assert.equal(full(w), 0); assert.ok(L.wet(w));
  live(AWAY - 0.3); assert.equal(full(w), 0, 'back too soon'); live(1); assert.equal(full(w), 1); assert.ok(L.there(w));
  const s = L.named('spilt')[0]; assert.equal(full(s), 0, 'old ink hides it'); live(20); assert.equal(full(s), 0); L.ink(mid(s), s.p.y1, 3, 3); assert.equal(s.left, Infinity, 'more ink changes nothing');
  L.draw(s); live(0.3); assert.equal(full(s), 1, 'drawn out, it is there again');
  console.log('ok   ink takes a drawing away for a while, and old ink has to be drawn out');
}
{ // stand where it was
  const p = L.named('pillar')[0];
  L.ink(mid(p), p.p.y0 + 1, 3.8, 3.4); player.pos.x = wx(mid(p)); player.pos.y = p.p.y0;
  live(AWAY + (p.p.y1 - p.p.y0 + 1) / RISE + 0.3);
  assert.ok(Math.abs(player.pos.y - p.p.y1 - 1) < 0.01, `not on top of it (${player.pos.y})`); assert.equal(full(p), 1); assert.ok(L.log.lifted > 0);
  // a roof over it: it waits
  const w = L.named('wall')[0]; L.ink(mid(w), w.p.y0 + 1, 3.8, 3.4); player.pos.x = wx(mid(w)); player.pos.y = w.p.y0; live(AWAY + 4);
  assert.equal(full(w), 0, 'it closed on you under the rock'); player.pos.x = sx(5); live(1); assert.equal(full(w), 1);
  console.log('ok   it lifts whoever stands in its place, and waits where there is no room');
}
{ // whoever stood on it
  const f = L.named('floor')[0], a = { pos: { x: wx(mid(f)), y: f.p.y1 + 1, z: 8.5 }, vel: { x: 0, y: 0, z: 0 }, kind: { id: 'man', box: { w: 0.7, h: 1.6 }, weight: 0 }, n: {} as Record<string, number>, stun: 0, onGround: true, dead: false };
  run.actors.list.push(a);
  L.ink(mid(f), f.p.y1, 3, 3); assert.ok(a.n.fell > 0); a.pos.y -= 6; a.onGround = true; live(0.1); assert.equal(hits.length, 1, 'the fall costs nothing');
  run.actors.list.length = 0; live(AWAY + 1);
  L.ink(mid(f), f.p.y1, 3, 3); L.restore(); live(1); assert.ok(L.all.every((l) => full(l) === 1 && L.there(l)), 'something is still missing');
  console.log('ok   whoever loses the floor falls and pays for it, and in the end all of it is there');
}
turnTo(null); assert.equal(sheet(), front());
