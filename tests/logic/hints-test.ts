// When hints show, stay, come back and stop (src/ui/hintPlan.ts).
import { HintPlan, type Step } from '../../src/ui/hintPlan';
let failures = 0;
const check = (name: string, ok: boolean, more: unknown = ''): void => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}`, ok ? '' : more); if (!ok) failures++; };
interface V { wood: boolean; planks: boolean; bite: boolean; pet: boolean }
const LIST: Step<V>[] = [
  { id: 'bite', brief: true, hold: 2.5, when: (v) => v.bite, until: (v) => !v.bite },
  { id: 'wood', hold: 20, when: (v) => !v.wood, until: (v) => v.wood },
  { id: 'planks', hold: 16, when: (v) => v.wood && !v.planks, until: (v) => v.planks },
  { id: 'pet', hold: 8, when: (v) => v.pet },
];
const make = () => { const seen = new Set<string>(); const p = new HintPlan<V, Step<V>>(LIST, seen); const v: V = { wood: false, planks: false, bite: false, pet: false };
  /** plays `s` seconds; how long each was up */
  const go = (s: number, on = true, busy = false): Record<string, number> => { const o: Record<string, number> = {}; for (let t = 0; t < s; t += 0.4) { p.update(0.4, on, busy, v); if (p.cur) o[p.cur.id] = (o[p.cur.id] ?? 0) + 0.4; } return o; };
  return { p, v, seen, go }; };
{
  const a = make();
  check('a step is up for half a minute', Math.abs(a.go(50).wood - 34) < 1, a.p);
  check('... and isn\'t written off when nobody did it', !a.seen.has('wood') && !a.p.cur);
  check('... it comes back after a minute', a.go(50).wood > 1, a.p.cur);
  a.v.wood = true; a.go(0.8);
  check('done: gone at once, for good', a.seen.has('wood') && a.p.cur?.id !== 'wood');
  check('the next step follows', a.go(2).planks > 0);
  const b = make(); b.go(3600);
  check('after a few times it gives up', b.seen.has('wood') && !b.p.cur);
}
{
  const a = make(); a.v.wood = a.v.planks = a.v.pet = true;
  const up = a.go(60).pet;
  check('one that only tells something: once, long enough to read', up > 12 && up < 16 && a.seen.has('pet'), up);
  check('the key brings it back', a.p.toggle(a.v) && a.p.cur?.id === 'pet');
  check('... and puts it away', a.p.toggle(a.v) && !a.p.cur);
  a.v.planks = false; a.go(3); a.go(40); a.v.pet = false;
  check('the key prefers the step you are at', !a.p.cur && a.p.toggle(a.v) && a.p.cur?.id === 'planks', a.p.cur);
}
{
  const a = make(); a.go(4); a.v.bite = true; a.go(0.8);
  check('a bite pushes the rest aside', (a.p.cur as Step<V> | null)?.id === 'bite', a.p.cur);
  a.v.bite = false; a.go(2);
  check('... which come straight back', (a.p.cur as Step<V> | null)?.id === 'wood', a.p.cur);
}
{
  const a = make();
  check('switched off: nothing', !Object.keys(a.go(100, false)).length);
  a.p.toggle(a.v);
  check('... unless asked for', a.go(10, false).wood > 9);
  const b = make();
  check('something else on the screen: it waits', !Object.keys(b.go(100, true, true)).length);
}
console.log(failures ? `${failures} FAILED` : 'all good');
process.exit(failures ? 1 : 0);
