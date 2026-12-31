// The Seedbed: a hollow within reach of the start, open on one side, an island in its
// middle that the high tide cuts off but for the cords, everything on it to be got at on
// foot, a cord alive when its place is well, and all of it brought up to date in place.
import { isSolid } from '../../src/engine/Blocks';
import { Chunk } from '../../src/engine/Chunk';
import { WorldGenerator } from '../../src/engine/WorldGenerator';
import { bed, cradleView, eggCells, HOLLOW, pod, seat, STAND } from '../../src/engine/nether/cradle';
import { renew } from '../../src/engine/nether/flats';
import { N } from '../../src/engine/nether/ids';
import { bedRoom } from '../../src/engine/nether/keepsake';
import type { LandGen } from '../../src/engine/nether/LandGen';

let fails = 0;
const check = (name: string, ok: boolean, more = ''): void => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${more ? ` (${more})` : ''}`); };
for (const seed of (process.argv[2] ?? '83,5,12345').split(',').map(Number)) {
  const w = new WorldGenerator(seed, 3); w.dimension = 'nether';
  const g = w.nether as LandGen;
  g.densityAt(0, 1, 0); g.barren = true;
  const all = seat(g, 0, 0, 900).sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z)), some = all.slice(0, 3);
  check(`${seed}: hollows to find`, all.length >= 3 && Math.hypot(all[0].x, all[0].z) < 460, all.slice(0, 3).map((f) => Math.hypot(f.x, f.z).toFixed(0)).join(' '));
  check(`${seed}: none runs into a hill`, all.every((f) => !bedRoom(g, f.x, f.z, HOLLOW + 6)));
  const land = new Map<string, Chunk>();
  const at = (x: number, y: number, z: number): number => { const k = `${x >> 4},${z >> 4}`; let c = land.get(k); if (!c) { land.set(k, c = new Chunk(x >> 4, z >> 4)); g.generate(c); } return c.data[(x & 15) | ((z & 15) << 4) | (y << 8)]; };
  let reach = 0, high = 0, seeds = 0, beds = 0;
  for (const f of some) {
    const v = cradleView(f);
    for (const tide of [28, 40]) {
      const lava = (id: number, y: number): boolean => id === N.TIDE && y <= tide, free = (x: number, y: number, z: number): boolean => { const id = at(x, y, z); return !isSolid(id) && !lava(id, y); }, ok = (x: number, y: number, z: number): boolean => isSolid(at(x, y - 1, z)) && free(x, y, z) && free(x, y + 1, z);
      let sy = v.y; while (sy < v.y + 6 && !ok(v.x, sy, v.z)) sy++;
      const q: [number, number, number][] = [[v.x, sy, v.z]], seen = new Set([q[0].join()]);
      for (let i = 0; i < q.length && i < 60000; i++) { const [x, y, z] = q[i]; for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (const dy of [0, 1, -1, -2]) { const X = x + dx, Y = y + dy, Z = z + dz, k = `${X},${Y},${Z}`; if (Math.hypot(X - f.x, Z - f.z) > 58 || seen.has(k) || !ok(X, Y, Z) || (dy > 0 && !free(x, y + 2, z)) || (dy < 0 && !free(X, y + 1, Z))) continue; seen.add(k); q.push([X, Y, Z]); } }
      const by = (x: number, z: number): boolean => [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => seen.has(`${x + a},${STAND},${z + b}`));
      if ([0, 1, 2, 3].every((i) => by(...pod(f, i)) && by(...bed(f, i)))) { if (tide === 28) reach++; else high++; }
    }
    if ([0, 1, 2, 3].every((i) => { const [x, z] = pod(f, i); return at(x, STAND, z) === N.POD; })) seeds++;
    if ([0, 1, 2, 3].every((i) => { const [x, z] = bed(f, i); return at(x, STAND - 1, z) === N.FURROW && at(x, STAND, z) === 0; })) beds++;
  }
  check(`${seed}: seeds and ground within a walk at low tide`, reach === some.length, `${reach} of ${some.length}`);
  check(`${seed}: and over the cords at high tide`, high === some.length, `${high} of ${some.length}`);
  check(`${seed}: a seed at every cord that is alive`, seeds === some.length, `${seeds}`);
  check(`${seed}: open ground for each`, beds === some.length, `${beds}`);
  const f = all[0];
  g.cold = true; land.clear();
  const [cx, cz] = pod(f, 1), [ox, oz] = pod(f, 0);
  check(`${seed}: a cord withers with its place`, at(cx, STAND, cz) === N.POD_DRY && at(ox, STAND, oz) === N.POD);
  g.cold = false;
  // the egg grows from shrunken to whole, and what is sown stays clear of it
  const size = [0, 1, 2, 3, 4].map((s) => eggCells(f, s, s > 1, false).filter((c) => c[3] === N.EGG || c[3] === N.EGG_DULL || c[3] === N.UNBORN || c[3] === N.MOSS_SPLIT).length);
  check(`${seed}: the egg fills out`, size.every((v, i) => !i || v > size[i - 1]), size.join(' '));
  check(`${seed}: what is sown stands clear of it`, [0, 1, 2, 3].every((i) => { const [x, z] = bed(f, i); return !eggCells(f, 4, true, false).some((c) => c[0] === x && c[2] === z && c[1] < STAND + 3 && c[3]); }));
  const before = g.body; g.barren = false;
  let off = 0;
  for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) { const X = (f.x >> 4) + dx, Z = (f.z >> 4) + dz, was = new Chunk(X, Z), now = new Chunk(X, Z), after = g.body; g.body = before; g.generate(was); g.body = after; g.generate(now); renew(g, was, before); for (let k = 0; k < was.data.length; k++) if (was.data[k] !== now.data[k]) off++; }
  check(`${seed}: brought up to date in place, the same as made well`, off === 0, `${off} cells`);
}
console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
process.exit(fails ? 1 : 0);
