// The cliff with the name: in every land it stands across from where the first hearth comes
// up, nothing is in the way of it, it is written in veins of fire, and the old road is free.
import assert from 'node:assert/strict';
import { B, isSolid } from '../../src/engine/Blocks';
import { Chunk, CX, CZ } from '../../src/engine/Chunk';
import { landing } from '../../src/engine/nether/arrival';
import { N } from '../../src/engine/nether/ids';
import { LandGen } from '../../src/engine/nether/LandGen';
import { across, FOOT, HALF, REACH, TOP } from '../../src/engine/nether/nameface';
import { WorldGenerator } from '../../src/engine/WorldGenerator';
import { riftPlaces } from '../../src/rifts/places';

for (const seed of [7, 83, 12345, -902211, 55, 424242, 1, 2, 3, 99, 31337, -5]) {
  const g = new WorldGenerator(seed, 3), s = riftPlaces(g).spawn, land = g.nether as LandGen;
  assert.ok(land instanceof LandGen);
  g.dimension = 'nether';
  const cs = new Map<string, Chunk>();
  const at = (x: number, y: number, z: number): number => { x = Math.floor(x); y = Math.floor(y); z = Math.floor(z); const cx = Math.floor(x / CX), cz = Math.floor(z / CZ), k = `${cx},${cz}`; if (!cs.has(k)) { const c = new Chunk(cx, cz); g.generate(c); cs.set(k, c); } return cs.get(k)!.get(x - cx * CX, y, z - cz * CZ); };
  const f = land.face!, l = landing(land, s.x / 8, s.z / 8);
  assert.ok(f && l, `${seed}: no cliff, or the first hearth is too far from it`);
  // you come out on firm ground, with room, and look straight at it
  const ox = l.axis === 'z' ? l.dir : 0, oz = l.axis === 'x' ? l.dir : 0;
  assert.ok((f.x - l.x) * ox + (f.z - l.z) * oz > 40, `${seed}: it is not before you`);
  for (const k of [1, 2, 3]) assert.ok(isSolid(at(l.x + ox * k, l.y - 1, l.z + oz * k)) && !isSolid(at(l.x + ox * k, l.y, l.z + oz * k)) && !isSolid(at(l.x + ox * k, l.y + 1, l.z + oz * k)), `${seed}: no room to step out`);
  // the strokes, and how many of them are seen from there
  let fire = 0, cut = 0, seen = 0;
  const ex = l.x + 0.5 + ox * 1.7, ey = l.y + 1.6, ez = l.z + 0.5 + oz * 1.7;
  for (let u = -Math.floor(HALF); u < HALF; u++) for (let y = FOOT; y < TOP; y++) for (let q = -5; q <= 5; q++) {
    const x = f.x + f.nx * q + f.nz * u, z = f.z + f.nz * q - f.nx * u, id = at(x, y, z);
    if (id !== N.VEIN && id !== N.VEIN_COLD) continue;
    cut++; if (id === N.VEIN) fire++;
    const tx = x + 0.5 + f.nx * 0.6, tz = z + 0.5 + f.nz * 0.6, d = Math.hypot(tx - ex, y + 0.5 - ey, tz - ez);
    let free = true;
    // (what stands between you and the face; the lips of the cut itself don't count)
    for (let t = 1; t < d - 9 && free; t += 0.5) free = !isSolid(at(ex + (tx - ex) * t / d, ey + (y + 0.5 - ey) * t / d, ez + (tz - ez) * t / d));
    if (free) seen++;
  }
  assert.ok(cut > 500 && fire > cut * 0.35, `${seed}: ${fire} of ${cut} cells hold fire`);
  assert.ok(seen > cut * 0.93, `${seed}: only ${seen} of ${cut} cells of it are to be seen`);
  // the old road is free of it
  for (let t = 0; t < 120; t += 2) { const r = land.roadAt(t)!, [u, q] = across(f, r.x, r.z); assert.ok(q > 16 || Math.abs(u) > REACH + 4, `${seed}: it stands on the road at ${t}`); }
  assert.notEqual(at(f.x - f.nx * 8, 80, f.z - f.nz * 8), B.AIR);
  console.log(`PASS ${seed}: ${cut} cells cut, ${fire} with fire, ${Math.round(seen / cut * 100)}% seen from the hearth`);
}
