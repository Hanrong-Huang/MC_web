// The abilities of the main world: which place of the wheel a direction means,
// what stands where on it, and the loop a way closes.
import assert from 'node:assert/strict';
const { MOVES, fit, places, placeAt, ABILITY_IDS } = await import('../../src/abilities/ids');
const { Way, inside, loopOf } = await import('../../src/abilities/Blade');
import type { AbilityId } from '../../src/abilities/ids';

let n = 0;
const test = (name: string, f: () => void): void => { f(); n++; console.log(`ok   ${name}`); };

const at = (l: readonly AbilityId[]): string[] => places(l).map((q) => q?.ids.join('+') ?? '');
test('one place, one move; every ability can be used by itself', () => {
  assert.equal(new Set(MOVES.map((q) => q.at)).size, MOVES.length);
  assert.deepEqual(at(ABILITY_IDS), ['flip+rewind', 'brush+rewind', 'brush+flip', 'brush+shrink', 'shrink+flip', 'rewind+shrink']);
  for (let k = 1; k < 16; k++) { const l = ABILITY_IDS.filter((_, i) => k >> i & 1); for (const a of l) assert.ok(places(l).some((q) => q?.ids[0] === a), `${l} ${a}`); }
});
test('a place stays where it is when more is learnt', () => {
  for (let k = 1; k < 16; k++) for (let j = 1; j < 16; j++) if ((k & j) === k) {
    const few = places(ABILITY_IDS.filter((_, i) => k >> i & 1)), more = places(ABILITY_IDS.filter((_, i) => j >> i & 1));
    few.forEach((q, i) => { if (q) assert.equal(more[i]?.ids[0], q.ids[0]); });
  }
});
test('a rough flick hits: up to 25 degrees off, and any direction means something', () => {
  const all = places(ABILITY_IDS);
  all.forEach((q, i) => { if (q) for (let d = -25; d <= 25; d++) if (q.ids.length > 1 || Math.abs(d) <= 25) assert.equal(placeAt(i * 60 + d, null, all), i, `${i} ${d}`); });
  for (let d = -400; d < 400; d++) assert.notEqual(placeAt(d, null, all), null);
  assert.equal(placeAt(90, null, places(['flip', 'rewind'])), 0); assert.equal(placeAt(10, null, places([])), null);
});
test('at an edge the hand may tremble', () => {
  const all = places(ABILITY_IDS); let p = placeAt(28, null, all), changes = 0;
  for (let k = 0; k < 40; k++) { const q = placeAt(30 + (k % 2 ? 5 : -5), p, all); if (q !== p) changes++; p = q; }
  assert.equal(changes, 0); assert.equal(placeAt(40, p, all), 1);
});
test('the order inside a move is always its own, and older choices still mean something', () => {
  const l = ABILITY_IDS, f = (a: AbilityId | null, b?: AbilityId | null, x = l): string => fit(x, a, b)?.ids.join('+') ?? '';
  assert.equal(f('rewind', 'flip'), 'flip+rewind'); assert.equal(f('rewind', 'brush'), 'brush+rewind'); assert.equal(f('flip', 'brush'), 'brush+flip');
  assert.equal(f('flip', 'shrink'), 'shrink+flip'); assert.equal(f('shrink', 'rewind'), 'rewind+shrink'); assert.equal(f('shrink', 'brush'), 'brush+shrink');
  // (one by itself, where the other half isn't learnt)
  assert.equal(f('shrink', 'flip', ['shrink', 'rewind']), 'shrink'); assert.equal(f('shrink'), 'shrink+flip'); assert.equal(f('brush'), 'brush+rewind');
  assert.equal(f('flip', 'shrink', ['flip', 'shrink']), 'shrink+flip'); assert.equal(f('flip', null, ['flip', 'shrink']), 'flip'); assert.equal(f(null), 'flip+rewind'); assert.equal(f(null, null, []), '');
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
