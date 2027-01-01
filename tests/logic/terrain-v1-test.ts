// Worlds made before generator version 2 regenerate their unedited chunks from
// the seed on every visit, and multiplayer clients must all agree on the land,
// so version-1 output has to stay identical block for block. This hashes a
// spread of version-1 chunks (block data, pending door/torch/bed states,
// springs, biome tints) against values recorded before version 2 existed.
import { WorldGenerator } from '../../src/engine/WorldGenerator';
import { Chunk } from '../../src/engine/Chunk';

const GOLD: Record<string, string> = {
  '12345,overworld,-3,-3,5': '4f40e7d6',
  '12345,overworld,40,-25,5': 'a7517797',
  '12345,overworld,-60,55,5': '7a370a3',
  '12345,overworld,120,130,5': 'b0312602',
  '12345,overworld,-14,12,5': '4ef9d052',
  '12345,overworld,17,12,5': '390ee3b7',
  '12345,nether,-3,-3,4': '2a266c9f',
  '12345,nether,20,9,4': 'b9388bd4',
  '1,overworld,-3,-3,5': '4d907157',
  '1,overworld,40,-25,5': '12d33549',
  '1,overworld,-60,55,5': '4e902ba7',
  '1,overworld,120,130,5': 'eca3fe94',
  '1,overworld,-14,12,5': 'b43c1de',
  '1,overworld,17,12,5': 'f6d26140',
  '1,nether,-3,-3,4': '98e48095',
  '1,nether,20,9,4': '2b3b7804',
  '-987654321,overworld,-3,-3,5': '4f952196',
  '-987654321,overworld,40,-25,5': '8a155b24',
  '-987654321,overworld,-60,55,5': '92ae3cc4',
  '-987654321,overworld,120,130,5': '9bd741ef',
  '-987654321,overworld,-14,12,5': 'e8d52a7b',
  '-987654321,overworld,17,12,5': '285e500e',
  '-987654321,nether,-3,-3,4': '2cbf559',
  '-987654321,nether,20,9,4': 'f04f3b66',
  '424242,overworld,-3,-3,5': 'ddcd7627',
  '424242,overworld,40,-25,5': 'bf8c6e65',
  '424242,overworld,-60,55,5': '66897792',
  '424242,overworld,120,130,5': '8e425c72',
  '424242,overworld,-14,12,5': 'e18c4499',
  '424242,overworld,17,12,5': '86efcac6',
  '424242,nether,-3,-3,4': 'e5b18858',
  '424242,nether,20,9,4': '4871a858',
};

let h = 0;
const mix = (v: number): void => { h = Math.imul(h ^ v, 16777619) >>> 0; };
const str = (s: string): void => { for (let i = 0; i < s.length; i++) mix(s.charCodeAt(i)); };

function hashArea(seed: number, dim: 'overworld' | 'nether', cx: number, cz: number, n: number): string {
  h = 2166136261;
  const g = new WorldGenerator(seed);
  g.dimension = dim;
  for (let z = cz; z < cz + n; z++) for (let x = cx; x < cx + n; x++) {
    const c = new Chunk(x, z);
    g.generate(c);
    for (let i = 0; i < c.data.length; i++) mix(c.data[i]);
    const sink = { doorStates: new Map(), torchFacings: new Map<string, number>(), bedFacings: new Map<string, number>() };
    g.drainStates(sink as never);
    for (const m of [sink.doorStates, sink.torchFacings, sink.bedFacings]) for (const [k, v] of m) str(k + JSON.stringify(v));
    for (const s of g.takeSprings()) mix(s);
    const t = { r: 0, g: 0, b: 0 };
    for (let i = 0; i < 256; i += 5) { g.grassTint(x * 16 + (i & 15), z * 16 + (i >> 4), t); mix(Math.round(t.r * 1e4)); mix(Math.round(t.g * 1e4)); mix(Math.round(t.b * 1e4)); }
  }
  return h.toString(16);
}

const areas: [number, 'overworld' | 'nether', number, number, number][] = [];
for (const seed of [12345, 1, -987654321, 424242]) {
  for (const [cx, cz] of [[-3, -3], [40, -25], [-60, 55], [120, 130], [-14, 12], [17, 12]]) areas.push([seed, 'overworld', cx, cz, 5]);
  areas.push([seed, 'nether', -3, -3, 4], [seed, 'nether', 20, 9, 4]);
}
let bad = 0;
const out: Record<string, string> = {};
for (const a of areas) {
  const key = a.join(','), v = hashArea(...a);
  out[key] = v;
  if (GOLD[key] !== v) { bad++; console.log(`FAIL version-1 terrain changed at ${key}: ${v} (was ${GOLD[key]})`); }
}
if (process.argv.includes('--print')) console.log(JSON.stringify(out));
if (bad) process.exitCode = 1;
else console.log(`ALL PASS (${areas.length} areas of version-1 terrain unchanged)`);
