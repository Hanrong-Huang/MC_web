// The Bellows Wood: every tree keeps to its own square and can be healed, chunks
// made ill and mended match chunks made well, and the breath never jumps.
import { Chunk } from '../../src/engine/Chunk';
import { WorldGenerator } from '../../src/engine/WorldGenerator';
import { armIll, blowAt, BREATH, CELL, fillAt, groundIll, lookoutIn, mend, treeIn, WHOLE, type Tree } from '../../src/engine/nether/bellows';
import { DRY_Y, N, SLACK, TALL } from '../../src/engine/nether/ids';
import type { LandGen } from '../../src/engine/nether/LandGen';

let fails = 0;
const check = (name: string, ok: boolean, more = ''): void => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${more ? ` (${more})` : ''}`); };
const make = (seed: number): LandGen => { const g = new WorldGenerator(seed, 3); g.dimension = 'nether'; const n = g.nether as LandGen; n.densityAt(0, 1, 0); return n; };

for (const seed of [83, 12345, 2]) {
  const g = make(seed), trees: Tree[] = [];
  for (let z = -16; z < 16; z++) for (let x = -16; x < 16; x++) {
    const t = treeIn(g, x, z);
    if (!t) continue;
    trees.push(t);
    for (const p of t.pods) if (p.x - p.r < x * CELL || p.x + p.r > (x + 1) * CELL || p.z - p.r < z * CELL || p.z + p.r > (z + 1) * CELL) check(`${seed}: a sac stays in its square`, false, t.key);
    for (const m of t.mouths) if (m.y < DRY_Y || m.pod.y - m.pod.r * TALL - m.y > 25 || m.pod.x !== m.x + 0.5) check(`${seed}: a mouth lies under its sac, over the tide`, false, t.key);
  }
  check(`${seed}: a wood of them`, trees.length > 40, `${trees.length} trees`);
  let looks = 0;
  for (let z = -6; z < 6; z++) for (let x = -6; x < 6; x++) if (lookoutIn(g, x, z)) looks++;
  check(`${seed}: places to see it from`, looks > 5, `${looks}`);

  // ill, then mended: the same as if it had always been well
  let off = 0, left = 0, n = 0;
  for (const t of trees.slice(0, 14)) for (const [a, b] of [[0, 0], [1, 1]]) {
    const cx = Math.floor(t.x / CELL) * 2 + a, cz = Math.floor(t.z / CELL) * 2 + b, was = new Chunk(cx, cz), well = new Chunk(cx, cz);
    g.ill = true; g.generate(was); g.ill = false; mend(g, was); g.generate(well);
    for (let i = 0; i < was.data.length; i++) { if (was.data[i] !== well.data[i]) off++; if (was.data[i] >= N.SAC_DRY && was.data[i] <= N.SOOT) left++; }
    n++;
  }
  check(`${seed}: nothing ill is left after mending`, left === 0, `${left}`);
  check(`${seed}: mended land is the land made well`, off / n < 12, `${(off / n).toFixed(1)} cells a chunk differ`);

  // one bough at a time
  const t = trees.find((q) => q.mouths.length === 3)!, m = t.mouths[0], cx = Math.floor(m.x / 16), cz = Math.floor(m.z / 16);
  g.ill = true;
  const c = new Chunk(cx, cz), at = (y: number): number => c.data[(m.x - cx * 16) | ((m.z - cz * 16) << 4) | (y << 8)];
  g.generate(c);
  check(`${seed}: its mouth is choked`, at(m.y) === N.SOOT && at(m.y - 1) === N.HEARTH_VENT);
  g.healed.set(t.key, 1 << m.arm); mend(g, c);
  check(`${seed}: one bough burnt free, the others not`, at(m.y) !== N.SOOT && !armIll(g, t.key, m.arm) && armIll(g, t.key, t.mouths[1].arm) && armIll(g, t.key, -1) && groundIll(g, t.x, t.z));
  // the way up is open: from the hole into the sac
  let clear = true;
  for (let y = m.y; y < m.pod.y; y++) if (at(y) !== 0) clear = false;
  check(`${seed}: the way up into the sac is open`, clear);
  g.healed.set(t.key, WHOLE);
  check(`${seed}: then all of the tree, and the ground at its foot`, !armIll(g, t.key, -1) && !groundIll(g, Math.floor(t.x / CELL) * CELL + 16, Math.floor(t.z / CELL) * CELL + 16));
}

for (const ill of [false, true]) {
  let jump = 0, low = 9, high = -9, was = fillAt(0, 0, 0, ill);
  for (let t = 0; t < BREATH * 8; t += 1 / 60) { const f = fillAt(t, 0, 0, ill); jump = Math.max(jump, Math.abs(f - was)); low = Math.min(low, f); high = Math.max(high, f); was = f; const b = blowAt(t, 0, 0, ill); if (b < 0 || b > 1) jump = 9; }
  check(`the ${ill ? 'short' : 'full'} breath runs smoothly`, jump < 0.06 && low >= 0 && high <= 1 && (ill ? high < 0.6 : high > 0.98), `${jump.toFixed(3)} a frame, ${low.toFixed(2)} to ${high.toFixed(2)}`);
}
check('a slack sac is longer than a full one', SLACK > TALL);
console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
process.exit(fails ? 1 : 0);
