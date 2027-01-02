// The Keepsake Beds: hills of folds within a walk, five torn prints in each, every slab to
// be got at on foot from the rise with room to push it home, and land brought up to date in
// place the same as land made well.
import { isSolid } from '../../src/engine/Blocks';
import { Chunk } from '../../src/engine/Chunk';
import { WorldGenerator } from '../../src/engine/WorldGenerator';
import { renew } from '../../src/engine/nether/flats';
import { N } from '../../src/engine/nether/ids';
import { type Bed, bedsNear, bedView, cell, FOOT, groundSlipped, HALF, slabCells, TALL } from '../../src/engine/nether/keepsake';
import type { LandGen } from '../../src/engine/nether/LandGen';

let fails = 0;
const check = (name: string, ok: boolean, more = ''): void => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${more ? ` (${more})` : ''}`); };
for (const seed of (process.argv[2] ?? '83,5,12345').split(',').map(Number)) {
  const w = new WorldGenerator(seed, 3); w.dimension = 'nether';
  const g = w.nether as LandGen;
  g.densityAt(0, 1, 0); g.slipped = true;
  const beds: Bed[] = bedsNear(g, 0, 0, 520).sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z));
  check(`${seed}: hills to find`, beds.length >= 6, `${beds.length}, nearest ${beds.slice(0, 2).map((b) => Math.hypot(b.x, b.z).toFixed(0)).join(' ')}`);
  const land = new Map<string, Chunk>();
  const at = (x: number, y: number, z: number): number => {
    const k = `${x >> 4},${z >> 4}`;
    let c = land.get(k);
    if (!c) { land.set(k, c = new Chunk(x >> 4, z >> 4)); g.generate(c); }
    const id = c.data[(x & 15) | ((z & 15) << 4) | (y << 8)];
    return id === N.TIDE ? 0 : id;
  };
  const some = beds.slice(0, 5);
  let stands = 0, way = 0, reach = 0, torn = 0, dull = 0, all = 0;
  const bad: string[] = [];
  for (const b of some) {
    if (groundSlipped(g, b.x, b.z)) dull++;
    const free = (x: number, y: number, z: number): boolean => !isSolid(at(x, y, z)), ok = (x: number, y: number, z: number): boolean => !free(x, y - 1, z) && free(x, y, z) && free(x, y + 1, z);
    const v = bedView(b), q: [number, number, number][] = [[v.x, v.y, v.z]], seen = new Set([q[0].join()]);
    if (ok(v.x, v.y, v.z)) stands++;
    for (let i = 0; i < q.length && i < 90000; i++) { const [x, y, z] = q[i]; for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (const dy of [0, 1, -1, -2]) { const X = x + dx, Y = y + dy, Z = z + dz, k = `${X},${Y},${Z}`; if (Math.hypot(X - b.x, Z - b.z) > 90 || seen.has(k) || !ok(X, Y, Z) || (dy > 0 && !free(x, y + 2, z)) || (dy < 0 && !free(X, y + 1, Z))) continue; seen.add(k); q.push([X, Y, Z]); } }
    for (const s of b.slabs) {
      all++;
      if (slabCells(s, s.off).every(([x, y, z, id]) => at(x, y, z) === id) && Array.from({ length: s.off }, (_, i) => i).every((i) => { const [x, z] = cell(s, HALF + i, 1); return free(x, FOOT, z) && free(x, FOOT + TALL - 1, z); })) torn++; else bad.push(`torn ${s.key}`);
      const [x, z] = cell(s, HALF * 2 + s.off, 1);
      if (seen.has(`${x},${FOOT},${z}`)) reach++; else bad.push(`reach ${s.key}`);
      const [X, Z] = cell(s, 2, 3);
      if (free(X, FOOT, Z) && free(X, FOOT + 1, Z)) way++;
    }
  }
  check(`${seed}: a rise to stand on before each`, stands === some.length, `${stands} of ${some.length}`);
  check(`${seed}: dull while the layers have slipped`, dull === some.length);
  check(`${seed}: a slab before each torn print, and nothing in its way`, torn === all, `${torn} of ${all} ${bad.join(' ')}`);
  check(`${seed}: every one of them got at on foot`, reach === all, `${reach} of ${all}`);
  check(`${seed}: room to look at each print`, way === all, `${way}`);
  // one slab home: brought up to date in place, the same as made so
  const b = beds[0], before = g.body, s = b.slabs[0];
  g.mended.add(s.key);
  let off = 0, n = 0, own = 0;
  for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) {
    const cx = (b.x >> 4) + dx, cz = (b.z >> 4) + dz, was = new Chunk(cx, cz), now = new Chunk(cx, cz), after = g.body, i = 5 | (5 << 4) | (90 << 8);
    g.body = before; g.generate(was); g.body = after; g.generate(now);
    was.data[i] = N.FORGE_BRICK; // (somebody built this)
    renew(g, was, before); n++;
    if (was.data[i] === N.FORGE_BRICK) own++;
    was.data[i] = now.data[i];
    for (let k = 0; k < was.data.length; k++) if (was.data[k] !== now.data[k]) off++;
  }
  check(`${seed}: brought up to date in place, the same as made well`, off === 0, `${off} cells`);
  check(`${seed}: what was built there stays`, own === n);
  const [x, z] = cell(s, 4, 1), t = b.slabs.find((o) => o !== s)!, [X, Z] = cell(t, 4, 1);
  check(`${seed}: one fold remembers, the next does not`, !groundSlipped(g, x, z) && groundSlipped(g, X, Z));
}
console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
process.exit(fails ? 1 : 0);
