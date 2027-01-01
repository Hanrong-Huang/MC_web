// The way to the flag: round cliffs, water and lava, over steps, and only as far as the land is loaded.
import { B } from '../../src/engine/Blocks';
import { WaySearch, type Goal, type Spot } from '../../src/engine/WaySearch';
let bad = 0;
const check = (n: string, ok: boolean, x: unknown = ''): void => { console.log(`${ok ? 'PASS' : 'FAIL'} ${n}${ok ? '' : ` ${JSON.stringify(x)}`}`); if (!ok) bad++; };
/** a map of ground heights; '~' over a height is water up to 10, 'L' lava */
type Col = { h: number; top?: number };
const land = (f: (x: number, z: number) => Col, R = 60) => ({
  loaded: (x: number, z: number) => Math.abs(x) <= R && Math.abs(z) <= R,
  getBlock: (x: number, y: number, z: number) => { const c = f(x, z); return y < c.h ? B.STONE : c.top !== undefined && y < 10 ? c.top : B.AIR; },
});
const go = (l: ReturnType<typeof land>, me: Spot, to: Goal, boat = false): WaySearch => { const w = new WaySearch(l, me, to, boat); for (let i = 0; i < 10000 && !w.step(performance.now() + 1); i++); return w; };
const len = (p: Spot[]): number => p.slice(1).reduce((s, q, i) => s + Math.hypot(q.x - p[i].x, q.z - p[i].z), 0);
const O = { x: 0.5, y: 10, z: 0.5 };

let w = go(land(() => ({ h: 10 })), O, { x: 20.5, z: 0.5 });
check('straight over open ground', w.whole && len(w.path) < 21 && w.path.every((p) => Math.abs(p.z - 0.5) < 0.01 && p.y === 10), w.path);
w = go(land((x, z) => ({ h: x === 8 && Math.abs(z) < 10 ? 13 : 10 })), O, { x: 20.5, z: 0.5 });
check('round a wall', w.whole && w.path.some((p) => Math.abs(p.z) > 9) && w.path.every((p) => p.y < 10.6), w.path);
w = go(land((x) => ({ h: 10 + Math.max(0, Math.min(6, x - 5)) })), O, { x: 20.5, z: 0.5 });
check('up a stair of blocks', w.whole && w.path[w.path.length - 1].y === 16, w.path);
w = go(land((x) => ({ h: x > 5 ? 7 : 10 })), O, { x: 20.5, z: 0.5 });
check('down a drop of three', w.whole);
w = go(land((x) => ({ h: x > 5 ? 5 : 10 })), O, { x: 20.5, z: 0.5 });
check('not down one of five', !w.whole && w.path.every((p) => p.x < 6), w.path);
// a river, with a ford far to one side; and one too long to go round
w = go(land((x, z) => (x > 5 && x < 12 && z < 7 ? { h: 4, top: B.WATER } : { h: 10 })), O, { x: 20.5, z: 0.5 });
check('round deep water when that is near', w.whole && w.path.some((p) => p.z > 6), w.path);
w = go(land((x) => (x > 5 && x < 12 ? { h: 4, top: B.WATER } : { h: 10 })), O, { x: 20.5, z: 0.5 });
check('across it when there is no other way', w.whole && w.path.some((p) => p.x > 7 && p.x < 10 && Math.abs(p.y - 9.9) < 0.6), w.path);
w = go(land((x, z) => (Math.abs(z) < 5 ? { h: 4, top: B.WATER } : { h: 10 })), { x: 0.5, y: 9.6, z: 0.5 }, { x: 30.5, z: 0.5 }, true);
check('a boat keeps to the water', w.whole && w.path.every((p) => Math.abs(p.z) < 5), w.path);
w = go(land((x, z) => (x > 5 && x < 9 && z < 20 ? { h: 4, top: B.LAVA } : { h: 10 })), O, { x: 20.5, z: 0.5 });
check('never through lava', w.whole && w.path.every((p) => !(p.x > 5.5 && p.x < 8.5 && p.z < 20)), w.path);
w = go(land((x) => (x > 5 && x < 9 ? { h: 4, top: B.LAVA } : { h: 10 })), O, { x: 20.5, z: 0.5 });
check('and it stops before it', !w.whole && w.path.every((p) => p.x < 6));
w = go(land(() => ({ h: 10 })), O, { x: 900.5, z: 300.5 });
check('far away: the next stretch of it', !w.whole && w.path[w.path.length - 1].x > 35 && w.path[w.path.length - 1].z > 5, w.path[w.path.length - 1]);
w = go(land(() => ({ h: 10 }), 24), O, { x: 900.5, z: 0.5 });
check('as far as the land is there', w.path[w.path.length - 1].x > 20 && w.path[w.path.length - 1].x < 25.5, w.path[w.path.length - 1]);
w = go(land((x, z) => ({ h: Math.max(Math.abs(x), Math.abs(z)) === 3 ? 14 : 10 })), O, { x: 20.5, z: 0.5 });
check('shut in: it gives up soon', w.done && !w.whole && w.path.length < 6);
w = go(land(() => ({ h: 10 })), { x: 0.5, y: 13, z: 0.5 }, { x: 9.5, z: 0.5 });
check('in the middle of a jump it starts on the ground', w.whole && w.path[0].y === 10, w.path[0]);
w = go(land((x) => ({ h: x > 6 ? 16 : 10 })), O, { x: 12.5, z: 0.5, y: 16 });
check('a place high above is not reached from under it', !w.whole);
// how long: a maze of pits, and only a crumb at a time
const pits = land((x, z) => ({ h: (x * 7 + z * 13) % 5 === 1 || (x & 7) === 3 && (z & 15) !== 5 ? 4 : 10 })), v = new WaySearch(pits, O, { x: 400, z: 400 });
let slow = 0, all = 0, n = 0;
for (; !v.done; n++) { const t = performance.now(); v.step(t + 0.5); const d = performance.now() - t; all += d; if (n > 3) slow = Math.max(slow, d); }
console.log(`a hard one: ${all.toFixed(1)} ms in ${n} pieces, the longest ${slow.toFixed(2)} ms`);
check('a hard one is soon over', all < 250);
console.log(bad ? `${bad} FAILED` : 'ALL PASS'); if (bad) process.exit(1);
