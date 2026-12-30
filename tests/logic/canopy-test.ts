// Leaves of a felled tree, block drops of leaves, laying rules that broke before.
import { Canopy, isLog, orphanLeaves } from '../../src/engine/Canopy';
import { B, I, REPLACEABLE, def } from '../../src/engine/Blocks';
import { FISHING_FINDS, fishingLoot } from '../../src/engine/WideWorld';

let failed = 0;
const check = (n: string, ok: boolean, x: unknown = ''): void => { console.log(`${ok ? 'PASS' : 'FAIL'} ${n}${x !== '' ? ` (${JSON.stringify(x)})` : ''}`); if (!ok) failed++; };
const m = new Map<string, number>(), get = (x: number, y: number, z: number): number => m.get(`${x},${y},${z}`) ?? 0, set = (x: number, y: number, z: number, id: number): void => { m.set(`${x},${y},${z}`, id); };
const tree = (X: number, Z: number): void => { for (let y = 3; y < 7; y++) for (let x = -2; x <= 2; x++) for (let z = -2; z <= 2; z++) set(X + x, y, Z + z, B.LEAVES); for (let y = 0; y < 6; y++) set(X, y, Z, B.LOG); };

check('logs are logs', isLog(B.LOG) && isLog(B.CHERRY_LOG) && !isLog(B.PLANKS) && !isLog(B.PUMPKIN_STEM) && !isLog(B.CAMPFIRE));
tree(0, 0);
set(0, 0, 0, 0); check('cutting the foot leaves the crown', orphanLeaves(get, 0, 0, 0).length === 0);
for (let y = 1; y < 5; y++) { set(0, y, 0, 0); check(`log ${y}: still held`, orphanLeaves(get, 0, y, 0).length === 0); }
set(0, 5, 0, 0);
const all = orphanLeaves(get, 0, 5, 0);
check('the last log frees the whole crown', all.length === 25 * 4 - 3, all.length);
// a neighbour whose crown touches keeps its own leaves
m.clear(); tree(0, 0); tree(5, 0);
for (let y = 0; y < 6; y++) set(0, y, 0, 0);
const near = orphanLeaves(get, 0, 5, 0);
check('leaves by the next trunk stay', near.length < 97 && near.every(([x]) => x < 1), near.length);
// a hedge far from any wood is nobody's business
m.clear(); for (let x = 0; x < 9; x++) set(x + 8, 0, 0, B.LEAVES); set(0, 0, 0, 0);
check('a hedge is left alone', orphanLeaves(get, 0, 0, 0).length === 0);
const c = new Canopy(); let n = 0; c.add(all); c.add(all);
for (let t = 0; t < 20; t += 0.05) c.update(0.05, () => { n++; });
check('every leaf withers once', n === all.length, n);

check('grass gives way, stone does not', REPLACEABLE.has(B.TALL_GRASS) && REPLACEABLE.has(B.LAVA) && !REPLACEABLE.has(B.STONE) && !REPLACEABLE.has(B.POPPY));
check('the lotus has a tile of its own', def(B.LOTUS_FLOWER).faces?.sides === 'lotus_bloom');
const ids = (l: string, t: number): Set<number> => new Set(fishingLoot(l, t).map((x) => x[0])), warm = ids('coral_reef', 0.9), cold = ids('snow', 0.1);
check('tropical fish in warm water, none in the cold', warm.has(I.TROPICAL_FISH) && !cold.has(I.TROPICAL_FISH));
check('salmon in the cold', cold.has(I.RAW_SALMON)); check('finds are real items', FISHING_FINDS.size > 0 && [...FISHING_FINDS].every((x) => !!def(x)));
console.log(failed ? `${failed} FAILED` : 'ALL PASS');
if (failed) throw new Error('failed');
