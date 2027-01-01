// Every shaped block can be held and dropped: its little model always exists
// (the respawn anchor had none, and taking it in hand stopped the game).
import { shapedItemGeometry, hasShapedItemModel, tileCount } from '../../src/engine/Textures';
import type { Atlas } from '../../src/engine/Textures';
import { allDefs } from '../../src/engine/Blocks';
import '../../src/engine/WideWorld';

let fails = 0;
const atlas = { rect: () => ({ u0: 0, v0: 0, u1: 1, v1: 1 }) } as unknown as Atlas;
let n = 0;
for (const d of allDefs()) {
  if (!hasShapedItemModel(d.id)) continue;
  n++;
  let ok = false;
  try { const g = shapedItemGeometry(d.id, atlas); ok = !!g && g.getAttribute('position').count >= 24; } catch { /* counted below */ }
  if (!ok) { fails++; console.log(`FAIL ${d.name} has a model to hold`); }
}
const [tiles, room] = tileCount(); // (one past the end would leave some block without a face)
if (tiles > room) { fails++; console.log(`FAIL ${tiles} tiles, room for ${room}`); }
if (n < 30) { fails++; console.log(`FAIL only ${n} shaped blocks found`); }
console.log(fails ? `${fails} FAILED` : `PASS ${n} shaped blocks have a model to hold`);
process.exit(fails ? 1 : 0);
