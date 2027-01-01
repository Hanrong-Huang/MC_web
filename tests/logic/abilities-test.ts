// The abilities of the main world: which place of the wheel a direction means,
// what the key holds while something rests, and the loop a way closes.
import assert from 'node:assert/strict';
const { PAIRS, inHand, pairOf, placeAt, ABILITY_IDS } = await import('../../src/abilities/ids');
const { Way, inside, loopOf } = await import('../../src/abilities/Blade');
import type { AbilityId } from '../../src/abilities/ids';

let n = 0;
const test = (name: string, f: () => void): void => { f(); n++; console.log(`ok   ${name}`); };
const all = (): boolean => true, rest = (o: Partial<Record<AbilityId, number>> = {}): Record<AbilityId, number> => ({ flip: 0, brush: 0, rewind: 0, shrink: 0, ...o });

test('six places, every two of the four once, opposites share nothing', () => {
  assert.equal(PAIRS.length, 6);
  assert.equal(new Set(PAIRS.map((p) => [...p.ids].sort().join())).size, 6);
  for (let i = 0; i < 3; i++) assert.ok(!PAIRS[i].ids.some((a) => PAIRS[i + 3].ids.includes(a)));
  for (const a of ABILITY_IDS) for (const b of ABILITY_IDS) if (a !== b) assert.equal(pairOf(a, b), pairOf(b, a));
});
test('only the direction counts: every degree means one place and one half', () => {
  for (let d = 0.5; d < 360; d++) {
    const p = placeAt(d, null, all)!, u = (d + 30) % 360;
    assert.equal(p.i, Math.floor(u / 60), `${d}`); assert.equal(p.half, u % 60 < 30 ? 0 : 1, `${d}`);
  }
  assert.deepEqual(placeAt(-10, null, all), { i: 0, half: 0 }); assert.deepEqual(placeAt(10, null, all), { i: 0, half: 1 });
});
test('at an edge the hand may tremble', () => {
  let p = placeAt(28, null, all), changes = 0;
  for (let k = 0; k < 40; k++) { const q = placeAt(30 + (k % 2 ? 5 : -5), p, all); if (q!.i !== p!.i) changes++; p = q; }
  assert.equal(changes, 0);
  assert.equal(placeAt(40, p, all)!.i, 1);
});
test('a place not learnt is never picked', () => {
  for (let d = 0; d < 360; d++) { const p = placeAt(d, null, (i) => i === 2); assert.ok(p === null || p.i === 2); }
  assert.equal(placeAt(300, null, (i) => i === 2), null); assert.equal(placeAt(120, null, (i) => i === 2)!.i, 2);
});
test('the chosen pair first, the other two while it rests, then back', () => {
  const l = ABILITY_IDS;
  assert.deepEqual(inHand(l, 'flip', 'rewind', rest()), { first: 'flip', second: 'rewind' });
  assert.deepEqual(inHand(l, 'flip', 'rewind', rest({ flip: 40, rewind: 40 })), { first: 'brush', second: 'shrink' });
  assert.deepEqual(inHand(l, 'flip', 'rewind', rest({ flip: 30, rewind: 30, brush: 9 })), { first: 'shrink', second: 'brush' });
  assert.deepEqual(inHand(l, 'flip', 'rewind', rest({ flip: 3, rewind: 3, brush: 30, shrink: 30 })), { first: 'flip', second: 'rewind' });
  assert.deepEqual(inHand(['flip', 'rewind', 'brush'], 'flip', 'rewind', rest({ flip: 40, rewind: 40 })), { first: 'brush', second: null });
  assert.deepEqual(inHand(['flip', 'rewind'], 'flip', 'rewind', rest({ flip: 10 })), { first: 'rewind', second: 'flip' });
  assert.deepEqual(inHand([], null, null, rest()), { first: null, second: null });
});
test('a round walk closes a loop, a straight one does not', () => {
  const w = new Way();
  for (let i = 0; i < 50; i++) { const a = i / 47 * 6.283; w.note(0.1, Math.cos(a) * 3, 60, Math.sin(a) * 3); }
  const { way, long } = w.drawn(), loop = loopOf(way);
  assert.ok(long > 15 && loop); assert.ok(inside(loop, 0, 0) && inside(loop, 1.5, -1)); assert.ok(!inside(loop, 5, 0));
  const s = new Way(); for (let i = 0; i < 50; i++) s.note(0.1, i * 0.4, 60, 0);
  assert.equal(loopOf(s.drawn().way), null);
  // there and back on the same line is none either
  const b = new Way(); for (let i = 0; i < 50; i++) b.note(0.1, Math.min(i, 50 - i) * 0.4, 60, i * 0.01);
  assert.equal(loopOf(b.drawn().way), null);
});
test('standing still leaves no way, a jump elsewhere forgets it', () => {
  const w = new Way(); for (let i = 0; i < 40; i++) w.note(0.1, 1, 60, 1);
  assert.ok(w.drawn().long < 0.2); for (let i = 0; i < 9; i++) w.note(0.1, 1 + i, 60, 1); w.note(0.1, 100, 60, 1); assert.equal(w.drawn().way.length, 1);
});
console.log(`\n${n} tests passed`);
