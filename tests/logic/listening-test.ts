// The Listening Flats: wide level floors with an ear on each, three notes missing from
// its circle while it is ill, every piece of them in walking distance, and land brought
// up to date in place the same as land made well.
import { isSolid } from '../../src/engine/Blocks';
import { Chunk } from '../../src/engine/Chunk';
import { WorldGenerator } from '../../src/engine/WorldGenerator';
import { renew } from '../../src/engine/nether/flats';
import { N } from '../../src/engine/nether/ids';
import type { LandGen } from '../../src/engine/nether/LandGen';
import { type Ear, earsNear, groundDeaf } from '../../src/engine/nether/listening';

let fails = 0;
const check = (name: string, ok: boolean, more = ''): void => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${more ? ` (${more})` : ''}`); };
for (const seed of [83, 5, 12345]) {
  const w = new WorldGenerator(seed, 3); w.dimension = 'nether';
  const g = w.nether as LandGen;
  g.densityAt(0, 1, 0); g.deaf = true;
  const ears: Ear[] = earsNear(g, 0, 0, 480).sort((a, b) => Math.hypot(a.choir.x, a.choir.z) - Math.hypot(b.choir.x, b.choir.z));
  check(`${seed}: ears to find`, ears.length >= 8, `${ears.length}`);
  check(`${seed}: two of them not far from the start`, ears.length > 1 && Math.hypot(ears[1].choir.x, ears[1].choir.z) < 340, ears.slice(0, 2).map((e) => Math.hypot(e.choir.x, e.choir.z).toFixed(0)).join(' '));
  const land = new Map<string, Chunk>();
  const at = (x: number, y: number, z: number): number => {
    const k = `${x >> 4},${z >> 4}`;
    let c = land.get(k);
    if (!c) { land.set(k, c = new Chunk(x >> 4, z >> 4)); g.generate(c); }
    const id = c.data[(x & 15) | ((z & 15) << 4) | (y << 8)];
    return id === N.TIDE ? 0 : id;
  };
  let level = 0, gaps = 0, hushed = 0, reach = 0, dull = 0;
  const some = ears.slice(0, 5);
  for (const e of some) {
    const c = e.choir;
    let flat = 0, n = 0;
    for (let dz = -30; dz <= 30; dz += 6) for (let dx = -30; dx <= 30; dx += 6) if (Math.hypot(dx, dz) < 32) { n++; if (Math.abs(g.standAt(c.x + dx, c.z + dz, 30, 70) - c.y) <= 1) flat++; }
    if (flat / n > 0.95) level++;
    if (groundDeaf(g, c.x, c.z)) dull++;
    if (e.pieces.length === 3 && e.pieces.every((p) => at(c.pads[p.note].x, c.y - 1, c.pads[p.note].z) === 0)) gaps++;
    if (e.pieces.every((p) => at(p.x, p.y, p.z) === N.GLASS_HUSHED)) hushed++;
    // on foot from the circle to beside each piece
    const ok = (x: number, y: number, z: number): boolean => isSolid(at(x, y - 1, z)) && !isSolid(at(x, y, z)) && !isSolid(at(x, y + 1, z));
    const q: [number, number, number][] = [[c.x + 4, c.y, c.z]], seen = new Set([q[0].join()]);
    for (let i = 0; i < q.length && i < 30000; i++) { const [x, y, z] = q[i]; for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (const dy of [0, 1, -1]) { const k = [x + dx, y + dy, z + dz].join(); if (!seen.has(k) && ok(x + dx, y + dy, z + dz)) { seen.add(k); q.push([x + dx, y + dy, z + dz]); } } }
    if (e.pieces.every((p) => q.some(([x, y, z]) => Math.abs(x - p.x) + Math.abs(z - p.z) < 4 && Math.abs(y - p.y) < 3))) reach++;
  }
  check(`${seed}: level floors`, level === 5, `${level} of 5`);
  check(`${seed}: dull while they are deaf`, dull === 5);
  check(`${seed}: three notes missing from each circle`, gaps === 5, `${gaps}`);
  check(`${seed}: a hushed piece for each`, hushed === 5, `${hushed}`);
  check(`${seed}: all of them within a walk`, reach === 5, `${reach}`);
  const e = ears[0], before = g.body;
  g.heard.add(e.key);
  let off = 0, n = 0, own = 0;
  for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) {
    const cx = (e.choir.x >> 4) + dx, cz = (e.choir.z >> 4) + dz, was = new Chunk(cx, cz), now = new Chunk(cx, cz), after = g.body;
    g.body = before; g.generate(was); g.body = after; g.generate(now);
    was.data[5 | (5 << 4) | (60 << 8)] = N.FORGE_BRICK; // (somebody built this)
    renew(g, was, before); n++;
    if (was.data[5 | (5 << 4) | (60 << 8)] === N.FORGE_BRICK) own++;
    was.data[5 | (5 << 4) | (60 << 8)] = now.data[5 | (5 << 4) | (60 << 8)];
    for (let i = 0; i < was.data.length; i++) if (was.data[i] !== now.data[i]) off++;
  }
  check(`${seed}: brought up to date in place, the same as made well`, off === 0, `${off} cells`);
  check(`${seed}: what was built there stays`, own === n);
  check(`${seed}: one ear hears, the next does not`, !groundDeaf(g, e.choir.x, e.choir.z) && groundDeaf(g, ears[4].choir.x, ears[4].choir.z));
}
console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
process.exit(fails ? 1 : 0);
