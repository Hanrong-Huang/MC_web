// The fire carried home: the pit and its stone on dry, level ground beside the road's
// beginning, the lowest place of the road above the low sea, and a way on foot from one
// to the other while the sea is out.
import { isSolid } from '../../src/engine/Blocks';
import { Chunk } from '../../src/engine/Chunk';
import { WorldGenerator } from '../../src/engine/WorldGenerator';
import { DRY_Y, LOW_Y, N } from '../../src/engine/nether/ids';
import type { LandGen } from '../../src/engine/nether/LandGen';
import { heap, lowOf, pitOf, PIT_Y, restAt } from '../../src/engine/nether/pit';

let fails = 0;
const check = (name: string, ok: boolean, more = ''): void => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${more ? ` (${more})` : ''}`); };
for (const seed of (process.argv[2] ?? '83,1,77,12345,9,2027').split(',').map(Number)) {
  const w = new WorldGenerator(seed, 3); w.dimension = 'nether';
  const g = w.nether as LandGen, p = pitOf(g), l = lowOf(g);
  if (!p || !l) { check(`${seed}: a pit and a road`, false); continue; }
  const land = new Map<string, Chunk>();
  const at = (x: number, y: number, z: number): number => { const k = `${x >> 4},${z >> 4}`; let c = land.get(k); if (!c) { land.set(k, c = new Chunk(x >> 4, z >> 4)); g.generate(c); } return c.data[(x & 15) | ((z & 15) << 4) | (y << 8)]; };
  check(`${seed}: a bed of ash, open above`, at(p.x, PIT_Y - 1, p.z) === N.ASH_SOIL && [0, 1, 2, 3].every((k) => at(p.x, PIT_Y + k, p.z) === 0));
  check(`${seed}: ash to cover it with`, heap(p).every(([x, y, z]) => at(x, y, z) === N.ASH_SOIL));
  check(`${seed}: the stone stands`, at(p.sx, PIT_Y + 2, p.sz) === N.COLUMN_ROCK && at(p.sx - p.ax, PIT_Y + 2, p.sz - p.az) === 0);
  check(`${seed}: above the high sea`, PIT_Y > DRY_Y);
  check(`${seed}: not on the road`, !g.nearRoad(p.x, p.z, 4), JSON.stringify(p));
  const free = (x: number, y: number, z: number): boolean => { const id = at(x, y, z); return !isSolid(id) && !(id === N.TIDE && y <= LOW_Y) && id !== 11 && id !== 10; }, ok = (x: number, y: number, z: number): boolean => free(x, y, z) && free(x, y + 1, z) && isSolid(at(x, y - 1, z)) && at(x, y - 1, z) !== N.CRUST;
  const s = restAt((X, Y, Z) => isSolid(at(X, Y, Z)), (X, Y, Z) => { const id = at(X, Y, Z); return id === 0 || (id === N.TIDE && Y > LOW_Y); }, l.x, Math.floor(l.h) + 1, l.z);
  check(`${seed}: the fire has ground to lie on`, !!s && ok(s.x, s.y, s.z) && Math.hypot(s.x - l.x, s.z - l.z) < 5, `${JSON.stringify(s)}, road at ${l.h.toFixed(1)}`);
  if (!s) continue;
  const q: [number, number, number][] = [[s.x, s.y, s.z]], seen = new Map([[q[0].join(), 0]]);
  let far = -1;
  for (let i = 0; i < q.length && i < 90000 && far < 0; i++) {
    const [X, Y, Z] = q[i], n = seen.get(q[i].join())!;
    if (Math.hypot(X - p.x, Z - p.z) < 3.5 && Y === PIT_Y) { far = n; break; }
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (const dy of [0, 1, -1, -2]) { const c: [number, number, number] = [X + dx, Y + dy, Z + dz], k = c.join(); if (seen.has(k) || !ok(...c) || (dy > 0 && !free(X, Y + 2, Z)) || (dy < 0 && !free(X + dx, Y + 1, Z + dz))) continue; seen.set(k, n + 1); q.push(c); }
  }
  check(`${seed}: a way home on foot`, far > 30 && far < 330, `${far} steps`);
}
console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
process.exit(fails ? 1 : 0);
