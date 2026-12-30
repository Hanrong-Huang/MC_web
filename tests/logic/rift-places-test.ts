// Where the rifts stand: near enough, dry, level, clear of villages and
// landmarks, the same whoever works it out, and only in new worlds' land.
import { WorldGenerator } from '../../src/engine/WorldGenerator';
import { Chunk, CX, CZ, CY } from '../../src/engine/Chunk';
import { B, isSolid } from '../../src/engine/Blocks';
import { CUP_CELL, ISLE_ABOVE, ISLE_BELOW, ISLE_CELL, ISLE_GAP, RING_R, cellX, cellZ, cupAt, islandAt, riftPlaces } from '../../src/rifts/places';

let fails = 0;
const check = (name: string, ok: boolean, info = ''): void => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${info ? ` (${info})` : ''}`); };
const N = Number(process.env.SEEDS ?? 40);
const seedOf = (k: number): number => Math.imul(k, 2654435761) | 0;
const gen = (g: WorldGenerator, x: number, z: number): Chunk => { const c = new Chunk(x, z); g.generate(c); return c; };
const hash = (c: Chunk): number => { let h = 2166136261; for (let i = 0; i < c.data.length; i++) h = Math.imul(h ^ c.data[i], 16777619); return h >>> 0; };

const cityD: number[] = [], inkD: number[] = [], giantD: number[] = [], clockD: number[] = [], ringD: number[] = [], ms: number[] = [], again: number[] = [], spread: number[] = [];
const bad: string[] = [], wet: string[] = [], on: string[] = [], turned: string[] = [], shut: string[] = [], blind: string[] = [], stoneWet: string[] = [];
for (let k = 1; k <= N; k++) {
  const seed = k === 1 ? 12345 : seedOf(k), g = new WorldGenerator(seed, 3);
  g.findSpawn(); // (asked for anyway when a world opens)
  let t = performance.now();
  const p = riftPlaces(g); ms.push(performance.now() - t);
  t = performance.now(); for (let i = 0; i < 1000; i++) riftPlaces(g); again.push((performance.now() - t) / 1000);
  // another generator that has made some land elsewhere and stands in the Nether, as a worker might
  const w = new WorldGenerator(seed, 3);
  w.dimension = 'nether'; gen(w, 4, -7); w.dimension = 'overworld'; gen(w, 30, 11); w.dimension = 'nether';
  if (JSON.stringify(riftPlaces(w)) !== JSON.stringify(p)) turned.push(`${seed}`);
  if (w.dimension !== 'nether') turned.push(`${seed} dimension`);
  const d = (a: { x: number; z: number }): number => Math.hypot(a.x - p.spawn.x, a.z - p.spawn.z);
  cityD.push(d(p.gates.city)); inkD.push(d(p.gates.ink)); giantD.push(d(p.gates.giant)); ringD.push(d(p.ring));
  clockD.push(Math.hypot(p.gates.clock.x - p.spawn.x / 8, p.gates.clock.z - p.spawn.z / 8));
  if (d(p.gates.city) < 200 || d(p.gates.city) > 400 || d(p.gates.ink) > 1000 || d(p.gates.giant) > 1000 || d(p.gates.city) > Math.min(d(p.gates.ink), d(p.gates.giant))) bad.push(`${seed}: ${[p.gates.city, p.gates.ink, p.gates.giant].map((a) => Math.round(d(a)))}`);
  if (d(p.old) > 310) bad.push(`${seed}: old gate ${d(p.old).toFixed(0)}`);
  for (const id of ['city', 'ink', 'giant', 'old'] as const) {
    const a = id === 'old' ? p.old : p.gates[id];
    let lo = 999, hi = 0;
    for (let v = -5; v <= 5; v++) for (let u = -5; u <= 6; u++) { const h = g.heightAt(cellX(a, u, v), cellZ(a, u, v)); lo = Math.min(lo, h); hi = Math.max(hi, h); }
    spread.push(hi - lo);
    if (lo < 64) wet.push(`${seed} ${id} ${lo}`);
    if (g.inVillage(Math.floor(a.x), Math.floor(a.z), 4) || g.nearLandmark(Math.floor(a.x), Math.floor(a.z), 2)) on.push(`${seed} ${id}`);
    // stand in front of it, walk in: floor under you, room for you
    if (k <= 12) {
      const cs = new Map<string, Chunk>();
      const at = (x: number, y: number, z: number): number => { const cx = Math.floor(x / CX), cz = Math.floor(z / CZ), n = `${cx},${cz}`; if (!cs.has(n)) cs.set(n, gen(g, cx, cz)); return cs.get(n)!.get(x - cx * CX, y, z - cz * CZ); };
      for (const u of [0, 1]) for (let v = -5; v <= 0; v++) {
        const x = cellX(a, u, v), z = cellZ(a, u, v);
        if (!isSolid(at(x, a.y - 1, z)) || isSolid(at(x, a.y, z)) || isSolid(at(x, a.y + 1, z)) || (v === 0 && (isSolid(at(x, a.y + 2, z)) || isSolid(at(x, a.y + 3, z))))) shut.push(`${seed} ${id} ${u},${v}`);
      }
    }
  }
  for (const s of p.ring.stones) if (g.heightAt(s.x, s.z) < 64) stoneWet.push(`${seed} ${s.id}`);
  { // the Nether one: floor and room
    g.dimension = 'nether';
    const a = p.gates.clock;
    for (const u of [0, 1]) for (let v = -4; v <= 0; v++) {
      const x = cellX(a, u, v), z = cellZ(a, u, v), c = gen(g, Math.floor(x / CX), Math.floor(z / CZ)), lx = ((x % CX) + CX) % CX, lz = ((z % CZ) + CZ) % CZ;
      if (!isSolid(c.get(lx, a.y - 1, lz)) || c.get(lx, a.y, lz) !== B.AIR || c.get(lx, a.y + 1, lz) !== B.AIR) shut.push(`${seed} clock ${u},${v}`);
    }
    g.dimension = 'overworld';
  }
  // the start is still open: no stone on the player's head or in their face
  { const x = Math.floor(p.spawn.x), z = Math.floor(p.spawn.z), c = gen(g, Math.floor(x / CX), Math.floor(z / CZ)), lx = ((x % CX) + CX) % CX, lz = ((z % CZ) + CZ) % CZ, h = g.heightAt(x, z);
    if (isSolid(c.get(lx, h + 1, lz)) || isSolid(c.get(lx, h + 2, lz)) || d(p.ring) < RING_R + 3) blind.push(`${seed}`); }
}
const r = (a: number[]): string => `${Math.round(Math.min(...a))} to ${Math.round(Math.max(...a))}`;
const mid = (a: number[]): number => [...a].sort((x, y) => x - y)[a.length >> 1];
check(`${N} seeds: gates as far as they should be, the city's nearest`, bad.length === 0, bad.join('; ') || `city ${r(cityD)}, ink ${r(inkD)}, giant ${r(giantD)}, clock ${r(clockD)}, ring ${r(ringD)}`);
check('the clock stands 200 to 400 from the way in', Math.min(...clockD) >= 200 && Math.max(...clockD) <= 400);
check('no gate in water', wet.length === 0, wet.join('; '));
check('ground under gates is fairly level', mid(spread) <= 4, `middle ${mid(spread)}, most ${Math.max(...spread)}, over 6: ${spread.filter((x) => x > 6).length} of ${spread.length}`);
check('no gate on a village or a landmark', on.length === 0, on.join('; '));
check('the way in is open and has a floor', shut.length === 0, shut.slice(0, 8).join('; '));
check('the start stays open', blind.length === 0, blind.join('; '));
check('hardly a stone in the water', stoneWet.length <= N / 10, `${stoneWet.length} of ${N * 4}`);
check('the same in a worker', turned.length === 0, turned.join('; '));
check('quick', mid(ms) < 80 && mid(again) < 0.01, `first ${mid(ms).toFixed(1)} ms (most ${Math.max(...ms).toFixed(1)}), then ${(mid(again) * 1000).toFixed(2)} µs`);

// the land with ruins does not depend on who draws which chunk first, and version 2 keeps none of it
{
  let differ = 0, none = 0, some = 0;
  for (const seed of [12345, 777]) {
    const a = new WorldGenerator(seed, 3), b = new WorldGenerator(seed, 3), old = new WorldGenerator(seed, 2), old2 = new WorldGenerator(seed, 2);
    const p = riftPlaces(a);
    riftPlaces(old); // (asked for in an older world too: its land must not care)
    for (const g of [p.gates.city, p.gates.ink, p.gates.giant, p.ring]) {
      const cx = Math.floor(g.x / CX), cz = Math.floor(g.z / CZ), at: [number, number][] = [];
      for (let z = -2; z <= 2; z++) for (let x = -2; x <= 2; x++) at.push([cx + x, cz + z]);
      const one = at.map(([x, z]) => hash(gen(a, x, z))), two = [...at].reverse().map(([x, z]) => hash(gen(b, x, z))).reverse();
      const was = at.map(([x, z]) => hash(gen(old, x, z))), was2 = at.map(([x, z]) => hash(gen(old2, x, z)));
      one.forEach((h, i) => { if (h !== two[i]) differ++; if (was[i] !== was2[i]) none++; if (h !== was[i]) some++; });
    }
  }
  check('ruins do not depend on the order chunks are made in', differ === 0, `${differ} differ`);
  check('older worlds have none of it', none === 0 && some > 20, `${none} touched; ${some} new chunks differ`);
}

// version-2 land is what it was before the rifts came (values recorded then)
{
  const GOLD: Record<string, number> = { '12345,1,-1': 2449156517, '12345,14,12': 971466644, '12345,-20,30': 760864490, '777,0,0': 3761508151, '777,-14,9': 1711990311, '424242,17,-22': 3487784188, '-987654321,-3,-3': 1463639338, '-987654321,25,8': 3681938496 };
  let moved = '';
  for (const [k, want] of Object.entries(GOLD)) {
    const [seed, cx, cz] = k.split(',').map(Number), g = new WorldGenerator(seed, 2);
    let h = 0;
    for (let z = 0; z < 3; z++) for (let x = 0; x < 3; x++) h = Math.imul(h ^ hash(gen(g, cx + x, cz + z)), 16777619) >>> 0;
    if (h !== want) moved += ` ${k}`;
  }
  check('version-2 worlds are unchanged', !moved, moved);
}

// what is kept free for later
{
  let land = 0, isles = 0, cups = 0, patches = 0, close = 0, t = 0;
  for (let k = 1; k <= 6; k++) {
    const g = new WorldGenerator(seedOf(k), 3), p = riftPlaces(g), t0 = performance.now();
    for (let z = -5; z <= 5; z++) for (let x = -5; x <= 5; x++) {
      let dry = 0;
      for (let q = 0; q < 9; q++) if (g.heightAt(x * ISLE_CELL + 32 + (q % 3) * 64, z * ISLE_CELL + 32 + Math.floor(q / 3) * 64) >= 64) dry++;
      const s = islandAt(g, x, z);
      if (dry > 1) { land++; if (s) isles++; }
      if (s) {
        for (let a = 0; a < 40; a++) { const h = g.heightAt(Math.round(s.x + Math.cos(a) * s.r * (a % 4 + 1) / 4), Math.round(s.z + Math.sin(a) * s.r * (a % 4 + 1) / 4)); if (h + ISLE_GAP - 5 > s.y - ISLE_BELOW) close++; }
        if (s.y + ISLE_ABOVE >= CY) close++;
      }
      patches++;
      const c = cupAt(g, x, z);
      if (c) { cups++; if (Math.floor(c.x / CUP_CELL) !== x || Math.hypot(c.x - p.ring.x, c.z - p.ring.z) < 40) close++; }
    }
    t += performance.now() - t0;
  }
  check('room for upside-down islands over most land', isles / land > 0.7, `${isles} of ${land} squares; ${cups} teacups in ${patches}; ${(t / 6 / 121).toFixed(2)} ms a square`);
  check('that room is really free', close === 0, `${close}`);
}
console.log(fails ? `\n${fails} FAILED` : '\nALL PASS');
if (fails) process.exit(1);
