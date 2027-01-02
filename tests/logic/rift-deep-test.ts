// The other sides of the rifts in numbers: they are lands of their own, the way
// to them stands open in the finished rift, and on the back of the painting a
// drawing goes where ink falls, comes back, lifts whoever is in its place, and
// never presses anybody against a ceiling.
//   npx esbuild tests/logic/rift-deep-test.ts --bundle --platform=node --format=esm --loader:.css=empty --outfile=/tmp/rift-deep-test.mjs && node /tmp/rift-deep-test.mjs
import assert from 'node:assert/strict';
import { def } from '../../src/engine/Blocks';
import { deepOf, hasDeep, homeOf, riftMap } from '../../src/rifts/build';
import { CATS_PAW, FINISHING_STROKE, THIRTEENTH, TOPSY } from '../../src/rifts/folk/items';
import { DEEP_NAMES, RIFT_IDS } from '../../src/rifts/ids';
import { HIGH, LOW } from '../../src/rifts/city/kit';
import { CAMPS as UNDER, COURT, SCALES, STONES, WEIGHTS } from '../../src/rifts/city/under/plan';
import { load } from '../../src/rifts/city/pull';
import { Turning } from '../../src/rifts/city/under/turning';
import { Beam, Ground } from '../../src/rifts/giant/night/ground';
import { BOX, BUTTON, CAMPS as NIGHT, FOES, GATE, HUTS, ROUNDS, RULER, SIDES, WEAK } from '../../src/rifts/giant/night/plan';
import { FLOOR } from '../../src/rifts/giant/room';
import { px, pz } from '../../src/rifts/clock/plan';
import { CAMPS as HOURS, GROUND, groundAt, ROOMS, STOREYS } from '../../src/rifts/clock/hour/plan';
import { Belt, Bob, Door, Ferry, Hoist, Span, Wax } from '../../src/rifts/clock/hour/works';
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
assert.equal(def(FINISHING_STROKE).label, 'Finishing Stroke'); assert.equal(def(THIRTEENTH).label, 'Thirteenth Stroke'); assert.equal(def(TOPSY).label, 'Topsy Maul'); assert.equal(def(CATS_PAW).label, 'Cat\'s Paw');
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
{ // the thirteenth hour: ground under every camp and every place you come back to, and none in the holes you go down by
  const h = riftMap(deepOf('clock')), solid = (q: number, y: number): boolean => h.get(Math.floor(px(q)), y - 1, Math.floor(pz(q))) !== 0, free = (q: number, y: number): boolean => [0, 1].every((k) => h.get(Math.floor(px(q)), y + k, Math.floor(pz(q))) === 0);
  for (const [n, q, y] of HOURS) assert.ok(solid(q, y) && free(q, y), `${n}: no place to stand`);
  for (const r of ROOMS) assert.ok(solid(...r.back) && free(...r.back), `${r.id}: back to nowhere`);
  for (const [n, a, b, y] of GROUND) for (let q = Math.ceil(a) + 1; q < b - 1; q++) { assert.ok(solid(q, y) && free(q, y), `storey ${n}: no way at ${q}`); assert.equal(groundAt(n, q, y), y); }
  for (const [n, t] of STOREYS.entries()) if (t.out) { const m = (Math.max(t.out[0], n % 2 ? -5 : 89) + Math.min(t.out[1], n % 2 ? 2 : 94)) / 2; for (let y = STOREYS[n + 1].y; y < t.y; y++) assert.equal(h.get(Math.floor(px(m)), y, Math.floor(pz(m))), 0, `storey ${n}: the hole is shut at ${y}`); assert.ok(solid(m, STOREYS[n + 1].y), 'and nothing to land on'); }
  console.log('ok   the thirteenth hour has ground where it should, and holes where you go down');

  // steps move the pieces, in their room or on their own boards; as many back leave all as it was
  const d = new Door(60, 100, 0, [45, 61], [0, 11, 0], (t) => 1 - Math.max(0, Math.min(1, (t - 4.5) / 4.5)));
  assert.equal(d.feel(3, 30, 0, null), 0, 'heard from another room'); for (let i = 0; i < 14; i++) d.feel(1, 46 + i, 0, null); d.set(); assert.ok(d.gate!.shut(), 'walked all the way, it is shut'); for (let i = 0; i < 14; i++) d.feel(-1, 60 - i, 0, null); d.set(); assert.ok(!d.gate!.shut());
  const f = new Ferry(22, 38, 100, 2.3, 3.5); assert.equal(f.feel(1, 24, 0, null), 0); f.feel(9, 24, 0, f.tops[0]); f.set(); assert.ok(Math.abs(f.tops[0].s + f.half - 38) < 0.01, 'the boat stops at the other side');
  const l = new Hoist(48.3, 2.1, 84, 89, 8); assert.equal(l.feel(1, 48, 1, l.tops[0]), 0, 'at the bottom you can walk off'); assert.equal(l.feel(-5, 48, 1, l.tops[0]), -5); l.feel(-9, 48, 1, l.tops[0]); l.set(); assert.equal(l.tops[0].y, 89); assert.equal(l.feel(-1, 48, 1, l.tops[0]), 0, 'and off at the top');
  const w = new Wax(68, 1.75, 52, 52.5, 58, 9); w.feel(-9, 68, 3, w.tops[0]); w.set(); assert.equal(w.tops[0].y, 58);
  const b = new Belt(32, 44, 58); assert.equal(b.feel(-3, 40, 3, b.tops[0]), -3, 'it takes every step');
  const p = new Bob(59, 77.1, 12, 0.7, 2.2, 2, [45.5, 72], 0.1); p.feel(4.3, 46, 2, null); p.set(); assert.ok(p.tops[0].s - 1.75 < 50.4 && Math.abs(p.tops[0].y - 68) < 0.5, 'it hangs beside you as you come to the edge'); p.feel(2.2, 50, 2, null); p.set(); assert.ok(p.tops[0].s + 1.75 > 67.6 && Math.abs(p.tops[0].y - 68) < 0.5, 'and a few steps later beside the other');
  // the bridge and the door that want two hours: there is one hour for each, and none for both
  const g = new Span(28, 38, 4, 89, 1, [16, 45], [-13, 0, 0], (t, i) => (-t - 0.2 - (3 - i) * 0.6) / 2.4), at = (t: number): boolean => { g.t = t; g.set(); return g.whole; };
  assert.ok(at(-6) && !at(-2)); console.log('ok   what goes by your steps goes back by them');
}
{ // between the weights: whichever way the city lies, there is a next step
  const u = riftMap(deepOf('city')), solid = (x: number, y: number, z: number): boolean => u.get(Math.floor(x), y, Math.floor(z)) !== 0;
  for (const [n, z, h] of UNDER) assert.ok(solid(48, LOW + h - 1, z) && !solid(48, LOW + h, z) && !solid(48, LOW + h + 1, z), `${n}: no place to stand`);
  for (const [x, z, h = 0] of STONES) assert.ok(solid(x, LOW + h - 1, z) && !solid(x, LOW + h, z) && solid(x, HIGH, z) && !solid(x, HIGH - 1, z), `a stone at ${x}, ${z} has no floor or no ceiling`);
  for (const [x, z] of SCALES) for (let y = LOW; y < HIGH; y++) assert.equal(u.get(Math.floor(x), y, Math.floor(z)), 0, 'something is between a scale and the floor');
  // nothing is in the way of what goes up and down, and at one of its stops each is level with the ground beside it
  for (const w of WEIGHTS) {
    for (let x = w.x0; x <= w.x1; x++) for (let z = w.z0; z <= w.z1; z++) for (let y = Math.min(w.lo, w.hi); y < Math.max(w.lo, w.hi) + w.tall; y++) assert.equal(u.get(x, y, z), 0, `${w.id} is stuck at ${x}, ${y}, ${z}`);
    if (!w.gate) assert.ok([w.lo, w.hi].some((y) => solid(48, y, w.z1 + 1) || solid(48, y, w.z0 - 1) || WEIGHTS.some((o) => o !== w && (o.lo === y || o.hi === y) && (o.z1 === w.z0 - 1 || o.z0 === w.z1 + 1))), `${w.id} leads nowhere`);
  }
  // the whole way, turning where it needs it: from the start to the court, on ground or on a weight
  const top = (z: number, w: 1 | -1, y: number): number | null => { const l = WEIGHTS.filter((q) => z >= q.z0 && z <= q.z1), at = (h: number): boolean => solid(48, h, z) || l.some((q) => { const b = w > 0 ? q.lo : q.hi; return h >= b && h < b + q.tall; }); for (let h = y + 1; h >= y - 8; h--) if (at(h - 1) && !at(h) && !at(h + 1)) return h; return null; };
  const seen = new Set<string>(), todo: [number, number, 1 | -1][] = [[-3, LOW, -1]]; let far = 0;
  while (todo.length) {
    const [z, y, w] = todo.pop()!, k = `${z},${y},${w}`; if (seen.has(k)) continue; seen.add(k); far = Math.min(far, z);
    for (const d of [1, -1]) { const h = top(z + d, w, y); if (h !== null && z + d < 2) todo.push([z + d, h, w]); }
    const r = WEIGHTS.find((q) => !q.gate && z >= q.z0 && z <= q.z1 && (w > 0 ? q.lo : q.hi) + 1 === y); // (it takes you along)
    todo.push([z, r ? (w > 0 ? r.hi : r.lo) + 1 : y, -w as 1 | -1]);
  }
  assert.ok(far <= COURT.z, `the way ends at ${far}`);
  for (const w of [1, -1] as const) { const one = new Set<number>(), go: [number, number][] = [[-3, LOW]]; while (go.length) { const [z, y] = go.pop()!; if (one.has(z)) continue; one.add(z); for (const d of [1, -1]) { const h = top(z + d, w, y); if (h !== null && z + d < 2) go.push([z + d, h]); } } assert.ok(Math.min(...one) > -60, 'one can walk through without ever turning the city'); }
  console.log('ok   between the weights every step has its turn, and no way through without one');

  // what falls and what holds on
  const quiet = (): void => { /* */ }, mk = (id: string, up: 1 | -1, n: object = {}): Record<string, unknown> => ({ kind: id === 'load' ? load : { id, box: { w: 1, h: 1 }, weight: 0 }, up, pos: { x: 40, y: up > 0 ? LOW : HIGH - 1, z: 0 }, vel: { x: 0, y: 0, z: 0 }, my: LOW, soles: up > 0 ? LOW : HIGH, onGround: true, stun: 0, reeling: 0, state: 'idle', dead: false, n: {}, enter: quiet, turn(this: { up: number }) { this.up = -this.up; }, ...n });
  const small = mk('imp', 1), stone = mk('load', 1), shield = mk('guard', 1), tired = mk('guard', 1, { reeling: 1 }), all = [small, stone, shield, tired];
  const r = { player: { pos: { x: 0, y: LOW, z: 0 }, up: 1, dead: false }, flip: { since: 9, ready: true }, actors: { list: all }, sfx: quiet, punch: quiet, shake: quiet }, pack = { turned: () => 0, free: quiet };
  const t = new Turning(r as never, pack as never); t.set(1);
  assert.ok(t.turn()); assert.deepEqual(all.map((a) => a.up), [-1, -1, 1, -1], 'only a shield that stands firm stays'); assert.ok(!t.turn(), 'it turns again before anything has landed');
  t.cool = 0; assert.ok(t.turn()); assert.deepEqual(all.map((a) => a.up), [1, 1, 1, 1], 'all of them come back');
  console.log('ok   what isn\'t tied down goes up and comes back, and a shield stays');
}
{ // after lights out: where the cat goes it can go, where you hide its light doesn't come, and each thing in the way is one it can reach
  const n = riftMap(deepOf('giant')), F = FLOOR, shut = new Set<string>(), k = (x: number, y: number, z: number): string => `${x},${y},${z}`, solid = (x: number, y: number, z: number): boolean => shut.has(k(Math.floor(x), y, Math.floor(z))) || n.get(Math.floor(x), y, Math.floor(z)) !== 0;
  const fill = ([x0, z0, x1, z1]: readonly number[], h: number, on: boolean): void => { for (let x = x0; x < x1; x++) for (let z = z0; z < z1; z++) for (let y = F; y < F + h; y++) if (on) shut.add(k(x, y, z)); else shut.delete(k(x, y, z)); };
  for (const [name, x, y, z] of NIGHT) assert.ok(solid(x, y - 1, z) && !solid(x, y, z) && !solid(x, y + 1, z), `${name}: no place to stand`);
  for (const [x, z] of FOES) assert.ok(!solid(x, F, z) && !solid(x, F + 1, z), `a soldier in a wall at ${x}, ${z}`);
  for (const w of WEAK) { for (let x = w.at[0]; x < w.at[2]; x++) for (let z = w.at[1]; z < w.at[3]; z++) for (let y = 0; y < w.h; y++) assert.ok(!solid(x, F + y, z), `${w.id}: something stands in it`); fill(w.at, w.h, true); }
  const g = new Ground({ isSolidAt: solid } as never); g.survey();
  const way = (x: number, z: number, X: number, Z: number): number => { assert.ok(g.aim(X, Z, x, z)); return Math.hypot(g.goal.x - X, g.goal.z - Z); };
  ROUNDS.forEach((r, i) => { assert.ok(g.free(r.from[0], r.from[1]), `part ${i}: it comes down on something`); for (const [x, z] of r.way) { assert.ok(g.free(x, z), `part ${i}: ${x}, ${z} is no place for a cat`); assert.ok(way(r.from[0], r.from[1], x, z) < 1, `part ${i}: it never gets to ${x}, ${z}`); } });
  for (const w of WEAK) assert.ok(way(...ROUNDS[w.part].from.slice(0, 2) as [number, number], ...w.land) < 8, `${w.id}: out of its reach`);
  assert.ok(way(74, 60, (BUTTON.x0 + BUTTON.x1) / 2, (BUTTON.z0 + BUTTON.z1) / 2) < 8); assert.ok(way(92, 34, RULER.x + RULER.high * (RULER.half - 1), RULER.z) < 6); assert.ok(way(33, 44, (BOX.x0 + BOX.x1) / 2, (BOX.z0 + BOX.z1) / 2) < 10.5);
  // somebody small gets from the bed to the wall once the carton and the gate are gone, and not before
  const bean = (x: number, z: number, X: number, Z: number): boolean => { const seen = new Set([Math.floor(z) * 200 + Math.floor(x)]), l = [[Math.floor(x), Math.floor(z)]]; while (l.length) { const [a, b] = l.pop()!; if (a === Math.floor(X) && b === Math.floor(Z)) return true; for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const i = a + u, j = b + v; if (i < 0 || j < 0 || i > 127 || j > 103 || solid(i, F, j) || seen.has(j * 200 + i)) continue; seen.add(j * 200 + i); l.push([i, j]); } } return false; };
  const gate = [GATE.x0, Math.round(GATE.z0), GATE.x1, Math.round(GATE.z1)];
  assert.ok(!bean(17, 71, 43, 64), 'out from under the bed without the cat'); fill(WEAK[0].at, 5, false); assert.ok(bean(17, 71, 43, 64));
  assert.ok(solid(86, F, GATE.z0 + 0.5) && !bean(43, 64, 86, 48), 'past the gate without the button');
  for (let x = gate[0]; x < gate[2]; x++) for (let z = 53; z < 56; z++) for (let y = F; y < F + 6; y++) if (n.get(x, y, z)) n.put(x, y, z, 0);
  assert.ok(bean(43, 64, 86, 48) && bean(86, 48, 68, 16)); assert.ok(!bean(68, 16, 50, 30), 'there is a way round the high wall');
  assert.ok(solid(61, F + 7, 16) && !solid(61, F + 8, 16), 'nothing to land on over the ruler');
  for (const s of SIDES) { const x = (BOX.x0 + BOX.x1) / 2 + s.dx * ((BOX.x1 - BOX.x0) / 2 - 0.5), z = (BOX.z0 + BOX.z1) / 2 + s.dz * ((BOX.z1 - BOX.z0) / 2 - 0.5); assert.ok(!solid(x, F, z) && solid(x, F + 1, z), `no hole to the ${s.id}`); assert.ok(bean(50, 30, x + s.dx * 2, z + s.dz * 2)); }
  // the light: before a carton and not behind it; under a book it sees feet, not a head
  const b = new Beam(g); g.survey(); b.x = 48; b.z = 65; b.yaw = -Math.PI / 2; b.cast();
  assert.ok(b.on(51, F, 65, 0.45) && !b.on(61, F, 65, 1.8), 'light through a carton'); assert.ok(!b.on(48, F, 75, 1.8), 'light behind its back');
  b.lit = 0; assert.ok(!b.on(51, F, 65, 1.8), 'it sees with its eyes shut');
  for (const [x0, z0, x1, z1] of HUTS) { const x = (x0 + x1) / 2, z = (z0 + z1) / 2; assert.ok(!solid(x, F, z) && solid(x, F + 1, z), 'no roof over a hiding place'); }
  console.log('ok   after lights out the cat gets where it must, you get nowhere without it, and its light stops at a carton');
}
turnTo(null); assert.equal(sheet(), front());
