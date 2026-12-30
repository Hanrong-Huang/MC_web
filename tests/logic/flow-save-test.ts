// Springs run by themselves in every new chunk. That alone must not make the
// chunk a saved one, and nothing of it may be lost or left behind either:
// what comes back after unloading is the seed's chunk with its spring running
// again, while chunks the player worked in are kept as they are.
import { World } from '../../src/engine/World';
import { B, isWet } from '../../src/engine/Blocks';
import { CY } from '../../src/engine/Chunk';

let fails = 0;
const check = (name: string, ok: boolean, more: unknown = ''): void => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ` ${String(more)}`}`); if (!ok) fails++; };
const world = new World(12345, 2);
world.viewDist = 4;
const settle = (x: number, z: number): void => {
  for (let i = 0; i < 60; i++) world.update(x, z, 1000);
  for (let i = 0; i < 400 && world.fluidsBusy(); i++) world.tickWater(100_000), world.tickLava(100_000);
};
const wet = (): Map<string, number> => {
  const m = new Map<string, number>();
  for (const c of world.chunks.values()) { let n = 0; for (let i = 0; i < c.data.length; i++) if (isWet(c.data[i]) || c.data[i] === B.LAVA) n++; m.set(c.key, n); }
  return m;
};
settle(305, -190);
const flowed = [...world.chunks.values()].filter((c) => c.flowed);
check(`springs ran (${flowed.length} chunks, ${world.waterLevels.size} flowing cells)`, flowed.length > 5 && world.waterLevels.size > 20);
check('none of them counts as edited', [...world.chunks.values()].every((c) => !c.modified));
world.stashModified();
check('and none is saved', world.savedChunks.size === 0);
check('nor are their levels', Object.keys(world.savedLevels('overworld', 'water')).length === 0);

// the player digs in one of them and puts a source down in another
const [a, b] = flowed;
let y = CY - 1;
while (!world.isSolidAt(a.cx * 16 + 8, y, a.cz * 16 + 8)) y--;
world.setBlock(a.cx * 16 + 8, y, a.cz * 16 + 8, B.GLASS);
const keptA = a.data.slice();
const waterA = world.waterLevels.around(a.cx, a.cz).length;
const before = wet(), levels = world.waterLevels.size;
check('an edited one is', (world.stashModified(), world.savedChunks.size === 1 && world.savedChunks.has(a.key)));
check('with its levels', Object.keys(world.savedLevels('overworld', 'water')).length >= Math.min(1, waterA));

settle(3000, 3000);
check('far away their levels are forgotten', !world.waterLevels.hasChunk(b.cx, b.cz) && !world.lavaLevels.hasChunk(b.cx, b.cz));
settle(305, -190);
const back = world.getChunk(a.cx, a.cz)!;
let same = 0;
for (let i = 0; i < keptA.length; i++) if (back.data[i] === keptA[i]) same++;
check('the edited chunk came back as it was', same > keptA.length - 40 && world.getBlock(a.cx * 16 + 8, y, a.cz * 16 + 8) === B.GLASS, keptA.length - same);
const after = wet();
let off = 0, total = 0;
for (const [k, n] of before) { total += n; off += Math.abs((after.get(k) ?? 0) - n); }
check(`the water found its way again (${levels} -> ${world.waterLevels.size} flowing cells)`, off < total * 0.01 && Math.abs(world.waterLevels.size - levels) < levels * 0.1, `${off} of ${total}`);

// a bucket emptied where a spring once ran is a source, whatever was there
const k = world.waterLevels.around(b.cx, b.cz)[0]?.[0];
if (k) {
  const [x, yy, z] = k.split(',').map(Number);
  world.setBlock(x, yy, z, B.AIR);
  world.setBlock(x, yy, z, B.WATER);
  check('a placed source is a source', world.waterLevel(x, yy, z) === 0);
}
console.log(fails ? `\n${fails} FAILURES` : '\nall passed');
process.exit(fails ? 1 : 0);
