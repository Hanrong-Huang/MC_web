// Version-2 worlds: the same land whatever order its chunks arrive in, nothing
// left hanging in the air, a dry start, every new biome within reach, and every
// new block and item obtainable without creative mode.
import { WorldGenerator } from '../../src/engine/WorldGenerator';
import { V2_LABELS } from '../../src/engine/TerrainV2';
import { Chunk, CX, CZ, CY } from '../../src/engine/Chunk';
import { B, I, allDefs, def, isSolid, plantSupported, AQUATIC, GROUND_COVER, CLINGING, FLOATING, CREATIVE_ITEMS, CROSS_BLOCKS, VINE_BLOCKS } from '../../src/engine/Blocks';
import { allRecipes, ingredientOptions, matchRecipe, smeltResult } from '../../src/engine/Inventory';
import { wideDrops, WIDE_LOOT } from '../../src/engine/WideWorld';
import { cherryTree, mapleTree, ledgeTree } from '../../src/engine/Trees';

const nameOf = (id: number): string => (id ? def(id).name : 'air');
let fails = 0;
const check = (name: string, ok: boolean, info = ''): void => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok || !info ? '' : ` (${info})`}`); };
const hash = (c: Chunk): number => { let h = 2166136261; for (let i = 0; i < c.data.length; i++) h = Math.imul(h ^ c.data[i], 16777619); return h >>> 0; };
const gen = (g: WorldGenerator, x: number, z: number): Chunk => { const c = new Chunk(x, z); g.generate(c); return c; };

// a new world starts under open sky, on firm dry ground, with a tree in reach
{
  let roofed = 0, stuck = 0, treeless = 0;
  for (let k = 1; k <= 40; k++) {
    const g = new WorldGenerator(Math.imul(k, 2654435761) | 0, 2), s = g.findSpawn(), x = Math.floor(s.x), z = Math.floor(s.z);
    const cs = new Map<string, Chunk>();
    const at = (a: number, y: number, b: number): number => {
      const cx = Math.floor(a / CX), cz = Math.floor(b / CZ), n = `${cx},${cz}`;
      if (!cs.has(n)) cs.set(n, gen(g, cx, cz));
      return cs.get(n)!.get(a - cx * CX, y, b - cz * CZ);
    };
    const h = g.heightAt(x, z);
    if (!isSolid(at(x, h, z)) || isSolid(at(x, h + 1, z)) || isSolid(at(x, h + 2, z))) stuck++;
    for (let y = h + 1; y < CY; y++) if (isSolid(at(x, y, z))) { roofed++; break; }
    let tree = false;
    for (let a = -40; a <= 40 && !tree; a++) for (let b = -40; b <= 40 && !tree; b++) for (let y = 2; y < 4 && !tree; y++) tree = /_log$/.test(nameOf(at(x + a, g.heightAt(x + a, z + b) + y, z + b)));
    if (!tree) treeless++;
  }
  check('40 starts: none inside a tree', stuck === 0, `${stuck}`);
  check('40 starts: open sky', roofed <= 1, `${roofed}`);
  check('40 starts: wood within 40 blocks', treeless <= 2, `${treeless}`);
}

const seen = new Set<number>();
for (const seed of [12345, 777, -987654321]) {
  const g = new WorldGenerator(seed, 2);
  // where each new biome is
  const at = new Map<string, [number, number]>();
  for (let r = 0; r <= 4000; r += 40) for (let a = 0; a < Math.max(1, r / 20); a++) {
    const t = a / Math.max(1, r / 20) * Math.PI * 2, x = Math.round(Math.cos(t) * r), z = Math.round(Math.sin(t) * r), l = g.biomeLabel(x, z);
    if (!at.has(l) && g.biomeLabel(x + 24, z) === l && g.biomeLabel(x - 24, z) === l && g.biomeLabel(x, z + 24) === l) at.set(l, [x, z]);
  }
  const missing = V2_LABELS.filter((l) => !at.has(l));
  check(`seed ${seed}: all new biomes within 4000 blocks`, missing.length === 0, missing.join(','));

  const s = g.findSpawn(), sx = Math.floor(s.x), sz = Math.floor(s.z);
  check(`seed ${seed}: spawn on dry land`, g.heightAt(sx, sz) >= 65 && Math.abs(s.y - g.heightAt(sx, sz) - 2) < 0.01 && Math.hypot(sx, sz) < 1500, JSON.stringify(s));
  {
    const c = gen(g, Math.floor(sx / CX), Math.floor(sz / CZ)), lx = ((sx % CX) + CX) % CX, lz = ((sz % CZ) + CZ) % CZ, h = g.heightAt(sx, sz);
    check(`seed ${seed}: spawn has solid ground and head room`, isSolid(c.get(lx, h, lz)) && !isSolid(c.get(lx, h + 1, lz)) && !isSolid(c.get(lx, h + 2, lz)), `${c.get(lx, h, lz)}`);
  }

  let bad = 0, floating = 0, firstFloat = '';
  const fresh = new WorldGenerator(seed, 2);
  for (const [label, [bx, bz]] of [...at, ['spawn', [sx, sz]] as [string, [number, number]]]) {
    const cx = Math.floor(bx / CX) - 1, cz = Math.floor(bz / CZ) - 1, N = 3, cs = new Map<string, Chunk>();
    for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) cs.set(`${cx + x},${cz + z}`, gen(g, cx + x, cz + z));
    // another generator, the other way round
    for (let z = N - 1; z >= 0; z--) for (let x = N - 1; x >= 0; x--) if (hash(gen(fresh, cx + x, cz + z)) !== hash(cs.get(`${cx + x},${cz + z}`)!)) bad++;
    const get = (x: number, y: number, z: number): number => cs.get(`${Math.floor(x / CX)},${Math.floor(z / CZ)}`)?.get(((x % CX) + CX) % CX, y, ((z % CZ) + CZ) % CZ) ?? B.STONE;
    for (let z = cz * CZ; z < (cz + N) * CZ; z++) for (let x = cx * CX; x < (cx + N) * CX; x++) for (let y = 1; y < CY - 1; y++) {
      const id = get(x, y, z);
      if (id === B.AIR || id === B.STONE || id === B.WATER) continue;
      seen.add(id);
      const below = get(x, y - 1, z), above = get(x, y + 1, z);
      let ok = true;
      if (id === B.STALACTITE || id === B.GLOW_BERRY_VINES) ok = isSolid(above) || above === id;
      else if (id === B.VINES) ok = above === id || isSolid(above) || plantSupported(get, x, y, z, id) === true;
      else if (CLINGING.has(id) || FLOATING.has(id) || AQUATIC.has(id)) ok = plantSupported(get, x, y, z, id) === true;
      else if (id === B.BAMBOO || id === B.STALAGMITE || id === B.SUGAR_CANE) ok = isSolid(below) || below === id;
      else if (id >= 400 && (GROUND_COVER.has(id) || CROSS_BLOCKS.has(id) || id === B.LARGE_GRASS)) ok = isSolid(below);
      if (!ok) { floating++; if (floating < 25) firstFloat += `\n   ${label}: ${nameOf(id)} at ${x},${y},${z} on ${nameOf(below)}, under ${nameOf(above)}`; }
      if (AQUATIC.has(id) && y > 64) { floating++; firstFloat ||= `${label}: dry ${def(id).name}`; }
    }
  }
  // the new landmarks: drawn whole across borders, and their blocks count as found
  const kinds = new Set<string>();
  for (let r = 0; r < 40; r++) for (let x = -r; x <= r; x++) for (let z = -r; z <= r; z++) {
    if (Math.max(Math.abs(x), Math.abs(z)) !== r) continue;
    const lm = g.landmarkAt(x, z);
    if (!lm || kinds.has(lm.kind)) continue;
    kinds.add(lm.kind);
    for (let cz = Math.floor(lm.z0 / CZ); cz <= Math.floor(lm.z1 / CZ); cz++) for (let cx = Math.floor(lm.x0 / CX); cx <= Math.floor(lm.x1 / CX); cx++) {
      const c = gen(g, cx, cz);
      if (hash(gen(fresh, cx, cz)) !== hash(c)) bad++;
      for (const id of c.data) seen.add(id);
    }
  }
  const absent = ['shrine', 'tea_house', 'bath_house', 'lotus_pavilion', 'coral_ruin'].filter((k) => !kinds.has(k));
  check(`seed ${seed}: the new landmarks appear`, absent.length === 0, absent.join(','));
  check(`seed ${seed}: chunks do not depend on generation order`, bad === 0, `${bad} differ`);
  check(`seed ${seed}: no floating plants`, floating === 0, `${floating}; ${firstFloat}`);
}

// a crown must fit the margin the generator scans around a chunk, or it would be cut at the border
let reach = 0;
for (let i = 0; i < 600; i++) {
  const sink = { put: (x: number, _y: number, z: number): void => { reach = Math.max(reach, Math.abs(x), Math.abs(z)); }, leaf: (x: number, _y: number, z: number): void => { reach = Math.max(reach, Math.abs(x), Math.abs(z)); } };
  cherryTree(sink, i * 77, 0, 70, 0, i / 600); mapleTree(sink, i * 77, 0, 70, 0, i / 600, B.MAPLE_LEAVES); ledgeTree(sink, i * 77, 0, 70, 0, i / 600);
}
check('new trees stay within the planting margin', reach <= 8, `${reach}`);

// --- recipes ---------------------------------------------------------------------
const wide = (id: number): boolean => (id >= 400 && id < 600);
const wrong: string[] = [];
for (const r of allRecipes()) {
  if (r.out === B.PORTAL) continue;
  const w = Math.max(r.shape.length, ...r.shape.map((row) => row.length)), grid = Array.from({ length: w * w }, () => null as { id: number; count: number } | null);
  r.shape.forEach((row, y) => row.forEach((id, x) => { if (id) grid[y * w + x] = { id, count: 1 }; }));
  const m = matchRecipe(grid, w);
  if (!m || m.id !== r.out) wrong.push(`${def(r.out).name} -> ${m ? def(m.id).name : 'nothing'}`);
}
check('every recipe makes what the book shows', wrong.length === 0, wrong.join('; '));

// --- everything can be had in survival ----------------------------------------------
const MOBS = [I.RAW_SALMON, I.VENISON, I.INK_SAC, I.GLOW_INK_SAC, I.HONEY_BOTTLE, I.HONEYCOMB, I.SLIME_BALL, I.TURTLE_SCUTE, I.TROPICAL_FISH, I.GOAT_HORN, I.RAW_DUCK,
  I.PORKCHOP, I.CHICKEN, I.MUTTON, I.BEEF, I.FEATHER, I.LEATHER, I.BONE, I.STRING, I.GUNPOWDER, I.RAW_FISH, B.WOOL];
const have = new Set<number>([...MOBS, ...WIDE_LOOT.map((l) => l[0])]);
// farm crops, seeds and buckets of the older game
[I.WHEAT, I.SEEDS, I.CARROT, I.POTATO, I.BEETROOT, I.BEETROOT_SEEDS, I.PUMPKIN_SEEDS, I.MELON_SEEDS, I.APPLE, I.FLINT, I.SUGAR, I.WATER_BUCKET, I.MILK_BUCKET, I.REDSTONE].forEach((id) => { if (id) have.add(id); });
let rolls = 0; const rnd = (): number => ((rolls = (rolls * 16807 + 12345) % 2147483647) / 2147483647);
for (const id of seen) {
  if (id === B.AIR || id === B.BEDROCK || id === B.LAVA) continue;
  if (VINE_BLOCKS.has(id)) have.add(id); // (shears)
  if (wideDrops(id, false)) { for (let k = 0; k < 200; k++) for (const [w, n] of [...wideDrops(id, false, rnd)!, ...wideDrops(id, true, rnd)!]) if (n > 0) have.add(w); have.add(id); continue; }
  for (const [w, n] of wideDrops(id, true) ?? []) if (n > 0) have.add(w);
  const d = def(id);
  if (d.drop === null) continue;
  have.add(d.drop?.id ?? id);
  if (id === B.GLOW_BERRY_VINES) have.add(I.GLOW_BERRIES);
}
for (let grew = true; grew;) {
  grew = false;
  const add = (id: number | undefined): void => { if (id && !have.has(id)) { have.add(id); grew = true; } };
  for (const id of [...have]) add(smeltResult(id));
  for (const r of allRecipes()) if (r.ingredients.every((id) => ingredientOptions(id, r.out).some((o) => have.has(o)))) add(r.out);
}
const UPPER = new Set([B.CHERRY_DOOR_LOWER, B.CHERRY_DOOR_UPPER, B.MAPLE_DOOR_LOWER, B.MAPLE_DOOR_UPPER, B.BAMBOO_DOOR_LOWER, B.BAMBOO_DOOR_UPPER]);
// ores with a gem inside only ever give the gem (there is no silk touch)
const GEMS = new Set([B.LAPIS_ORE, B.EMERALD_ORE]);
const lost = allDefs().filter((d) => wide(d.id) && !UPPER.has(d.id) && !GEMS.has(d.id) && !have.has(d.id)).map((d) => d.name);
check('every new block and item can be had in survival', lost.length === 0, lost.join(','));
const hidden = allDefs().filter((d) => wide(d.id) && !UPPER.has(d.id) && !CREATIVE_ITEMS.includes(d.id)).map((d) => d.name);
check('every new block and item is in the creative list', hidden.length === 0, hidden.join(','));

console.log(fails ? `\n${fails} FAILED` : '\nALL PASS');
if (fails) process.exit(1);
