// The Updraught: every cliff has a gutter that is broken, stone across the break
// joins it (and only then), and land warmed in place matches land made warm.
import { isSolid } from '../../src/engine/Blocks';
import { Chunk } from '../../src/engine/Chunk';
import { WorldGenerator } from '../../src/engine/WorldGenerator';
import { flows } from '../../src/engine/nether/grow';
import { DRY_Y, HIGH_Y, LOW_Y, N } from '../../src/engine/nether/ids';
import type { LandGen } from '../../src/engine/nether/LandGen';
import { across, BREAK, cliffIn, GAP, gutter, warm, type Cliff } from '../../src/engine/nether/updraught';

let fails = 0;
const check = (name: string, ok: boolean, more = ''): void => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${more ? ` (${more})` : ''}`); };
for (const seed of [83, 12345, 2]) {
  const w = new WorldGenerator(seed, 3); w.dimension = 'nether';
  const g = w.nether as LandGen, all: Cliff[] = [];
  g.densityAt(0, 1, 0); g.cold = true;
  for (let z = -10; z < 10; z++) for (let x = -10; x < 10; x++) { const c = cliffIn(g, x, z); if (c) all.push(c); }
  check(`${seed}: cliffs to find`, all.length > 12, `${all.length}`);
  let near = 1e9;
  for (const a of all) for (const b of all) if (a !== b) near = Math.min(near, Math.hypot(a.x - b.x, a.z - b.z));
  check(`${seed}: none runs into the next`, near > 34, near.toFixed(0));

  const land = new Map<string, Chunk>();
  const at = (x: number, y: number, z: number): number => {
    const k = `${x >> 4},${z >> 4}`;
    let c = land.get(k);
    if (!c) { land.set(k, c = new Chunk(x >> 4, z >> 4)); g.generate(c); }
    const id = c.data[(x & 15) | ((z & 15) << 4) | (y << 8)];
    return id === N.TIDE ? 0 : id; // (at low tide)
  };
  const put = (x: number, y: number, z: number, id: number): void => { at(x, y, z); land.get(`${x >> 4},${z >> 4}`)!.data[(x & 15) | ((z & 15) << 4) | (y << 8)] = id; };
  let whole = 0, joins = 0, dry = 0, stand = 0, up = 0;
  for (const c of all.slice(0, 10)) {
    if (!across(c, at, isSolid)) whole++;
    if (c.y > LOW_Y + 1 && c.y <= HIGH_Y) dry++;
    // ground to stand on beside the break, within reach of it
    let s = 0;
    for (let i = BREAK; i <= BREAK + GAP + 1; i++) for (const u of [-3, 3, -4, 4]) { const [x, z] = gutter(c, i, u), y = g.standAt(x, z, LOW_Y + 1, DRY_Y + 4); if (y > 0 && Math.abs(y - c.y) < 5) s++; }
    if (s > 8) stand++;
    for (let i = BREAK + 1; i < BREAK + GAP; i++) { const [x, z] = gutter(c, i); put(x, c.y, z, N.CINDERSTONE); }
    const almost = across(c, at, isSolid), [x, z] = gutter(c, BREAK + GAP);
    put(x, c.y, z, N.CINDERSTONE);
    const over = across(c, at, isSolid);
    if (!almost && over && over.length >= GAP) joins++;
    // the vessels run most of the way up
    let high = 0;
    for (const l of c.parts.values()) for (const [i] of l) high = Math.max(high, i >> 8);
    if (high >= c.top - 6) up++;
  }
  check(`${seed}: the gutters are broken`, whole === 10, `${whole} of 10`);
  check(`${seed}: five stones across join them, four do not`, joins === 10, `${joins} of 10`);
  check(`${seed}: they lie where only the low tide leaves them dry`, dry === 10, `${dry}`);
  check(`${seed}: there is ground beside the break`, stand >= 9, `${stand}`);
  check(`${seed}: the vessels reach the top`, up >= 9, `${up}`);

  let off = 0, n = 0;
  for (const c of all.slice(0, 5)) for (const k of c.parts.keys()) {
    const [cx, cz] = k.split(',').map(Number), was = new Chunk(cx, cz), now = new Chunk(cx, cz);
    g.cold = true; g.generate(was); g.cold = false; warm(g, was); flows(g, was); g.generate(now); n++;
    for (let i = 0; i < was.data.length; i++) if (was.data[i] !== now.data[i]) off++;
  }
  check(`${seed}: land warmed in place is land made warm`, off / n < 3, `${(off / n).toFixed(1)} cells a chunk differ`);
}
console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
process.exit(fails ? 1 : 0);
