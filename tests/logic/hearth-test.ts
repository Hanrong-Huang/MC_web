// The stone hearth (src/engine/NetherPortal.ts): what rings of stone take fire, what is
// missing from one, what puts it out, and that one built for you holds by itself.
import { B } from '../../src/engine/Blocks';
import { buildPortal, collapseIfBroken, findFrame, hearthStone, lightFrame, portalAxisAt, ringNear, stonesMissing } from '../../src/engine/NetherPortal';
import { N } from '../../src/engine/nether/ids';

let bad = 0;
const check = (n: string, ok: boolean, x: unknown = ''): void => { if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'} ${n} ${ok ? '' : JSON.stringify(x)}`); };
const world = () => {
  const put = new Map<string, number>();
  const w = { getBlock: (x: number, y: number, z: number): number => put.get(`${x},${y},${z}`) ?? (y < 60 ? B.DIRT : B.AIR), setBlock: (x: number, y: number, z: number, id: number): boolean => { put.set(`${x},${y},${z}`, id); return true; } };
  return w;
};
/** a ring of `ids` in turn, `wd` x `ht` inside, its hole beginning at (0,61,0) */
const ring = (w: ReturnType<typeof world>, wd: number, ht: number, ids: number[], along: 'x' | 'z' = 'x', corners = true): void => {
  let i = 0;
  for (let a = -1; a <= wd; a++) for (let h = -1; h <= ht; h++) {
    const ea = a === -1 || a === wd, eh = h === -1 || h === ht;
    if (!(ea || eh) || (!corners && ea && eh)) continue;
    w.setBlock(along === 'x' ? a : 0, 61 + h, along === 'x' ? 0 : a, ids[i++ % ids.length]);
  }
};

const STONES = [B.STONE, B.COBBLE, B.STONE_BRICKS, B.MOSSY_COBBLE, B.OBSIDIAN, B.BRICKS, B.NETHER_BRICKS, B.BLACKSTONE, B.ANDESITE, B.CALCITE, B.BASALT, B.SANDSTONE, N.CINDERSTONE, N.FORGE_BRICK, N.COLUMN_ROCK] as number[];
check('every kind of stone will do', STONES.every(hearthStone), STONES.filter((id) => !hearthStone(id)));
const NOT = [B.AIR, B.DIRT, B.PLANKS, B.LOG, B.GLASS, B.FURNACE, B.FURNACE_LIT, B.CHEST, B.PISTON, B.COBBLE_SLAB, B.COBBLE_STAIRS, B.WATER, B.LAVA, B.PORTAL, B.RESPAWN_ANCHOR, B.SAND] as number[];
check('and nothing else', !NOT.some(hearthStone), NOT.filter(hearthStone));

for (const along of ['x', 'z'] as const) for (const [wd, ht] of [[2, 3], [3, 4], [4, 6], [21, 21]]) for (const corners of [true, false]) {
  const w = world(); ring(w, wd, ht, STONES, along, corners);
  const r = findFrame(w, 0, 61, 0);
  check(`${wd}x${ht} along ${along}${corners ? '' : ', no corners'}`, !!r && r.w === wd && r.h === ht && r.axis === along, r);
}
for (const [wd, ht] of [[1, 3], [2, 2], [22, 3]]) { const w = world(); ring(w, wd, ht, [B.STONE]); check(`${wd}x${ht} is no hearth`, !findFrame(w, 0, 61, 0)); }
{ const w = world(); ring(w, 2, 3, [B.STONE, B.PLANKS]); check('wood in the ring: no', !findFrame(w, 0, 61, 0)); }

{ // held to a stone of the ring from the front, not only into the hole
  const w = world(); ring(w, 2, 3, [B.COBBLE]);
  const spots: [number, number, number][] = [[0, 61, 0], [-1, 62, 1], [2, 63, 1], [0, 64, 1], [1, 61, 1], [0, 61, -1]];
  check('held to any part of it', spots.every((s) => ringNear(w, ...s)), spots.filter((s) => !ringNear(w, ...s)));
  check('not from further off', !ringNear(w, 0, 61, 4));
}
{ // stones out of it
  const w = world(); ring(w, 2, 3, [B.COBBLE]);
  w.setBlock(1, 64, 0, B.AIR);
  let g = stonesMissing(w, 0, 62, 0);
  check('one missing', !ringNear(w, 0, 62, 0) && g.length === 1 && g[0].join() === '1,64,0', g);
  w.setBlock(-1, 62, 0, B.AIR); w.setBlock(2, 61, 0, B.AIR);
  g = stonesMissing(w, 0, 62, 1);
  check('three missing', g.length === 3, g);
  check('open ground: nothing said about stones', !stonesMissing(world(), 0, 61, 0).length);
}
{ // burning, and put out
  const w = world(); ring(w, 2, 3, [B.COBBLE, B.STONE], 'z');
  const r = ringNear(w, 0, 62, 1)!; lightFrame(w, r);
  check('it stands along z', portalAxisAt(w.getBlock, 0, 61, 0) === 'z');
  w.setBlock(0, 62, -1, B.STONE_BRICKS); check('one stone for another: it burns on', collapseIfBroken(w, 0, 62, 0) === 0);
  w.setBlock(0, 62, -1, B.PLANKS); check('wood in its place: out', collapseIfBroken(w, 0, 62, 0) === 6 && w.getBlock(0, 61, 1) === B.AIR);
}
for (const force of [false, true]) for (const axis of ['x', 'z'] as const) { // one that builds itself
  const w = world(), r = buildPortal(w, 0, 61, 0, axis, force, { ring: N.CINDERSTONE, shelf: N.FORGE_BRICK });
  check(`built (${axis}${force ? ', forced' : ''}): holds`, collapseIfBroken(w, r.x, r.y, r.z) === 0 && w.getBlock(0, 61, 0) === B.PORTAL && w.getBlock(0, 64, 0) === N.FORGE_BRICK);
}
console.log(bad ? `${bad} FAILED` : 'all good'); process.exit(bad ? 1 : 0);
