// The Nether of version-3 worlds: how much land each tide leaves, the same
// chunks whatever order they are made in, a clock tower you can walk to at low
// tide and a ledge that stays dry, and the two cities open where they should be.
import { WorldGenerator } from '../../src/engine/WorldGenerator';
import { Chunk } from '../../src/engine/Chunk';
import { rleDecode, rleEncode } from '../../src/engine/Persistence';
import { B, isSolid } from '../../src/engine/Blocks';
import { HIGH_Y, LOW_Y, N } from '../../src/engine/nether/ids';
import { cityIn, type City } from '../../src/engine/nether/cities';
import { LandGen } from '../../src/engine/nether/LandGen';
import { Tide, TIDE_ROUND, TIDE_WARN } from '../../src/engine/nether/tide';

let fails = 0;
const check = (name: string, ok: boolean, info = ''): void => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${info ? ` (${info})` : ''}`); };
const hash = (c: Chunk): number => { let h = 2166136261; for (let i = 0; i < c.data.length; i++) h = Math.imul(h ^ c.data[i], 16777619); return h >>> 0; };
const make = (seed: number, v = 3): WorldGenerator => { const g = new WorldGenerator(seed, v); g.dimension = 'nether'; return g; };

/** The land with the tide at `top`: made as it is asked for. */
class Land {
  private cs = new Map<string, Chunk>();
  constructor(private g: WorldGenerator, public top: number) {}
  at(x: number, y: number, z: number): number {
    const cx = x >> 4, cz = z >> 4, k = `${cx},${cz}`;
    let c = this.cs.get(k);
    if (!c) { c = new Chunk(cx, cz); this.g.generate(c); this.cs.set(k, c); }
    const id = c.data[(x & 15) | ((z & 15) << 4) | (y << 8)];
    return id === N.TIDE ? (y <= this.top ? B.LAVA : B.AIR) : id;
  }
  free(x: number, y: number, z: number): boolean { const id = this.at(x, y, z); return !isSolid(id) && id !== B.LAVA && id !== N.UPFLOW; }
  /** Room to stand, with a floor that isn't crust. */
  stand(x: number, y: number, z: number): boolean { const f = this.at(x, y - 1, z); return isSolid(f) && f !== N.CRUST && this.free(x, y, z) && this.free(x, y + 1, z); }
  /** Steps on foot from one spot to within `near` of another: jumps of one, drops of three. -1 = no way. */
  walk(a: [number, number, number], b: [number, number, number], near: number, most = 260000): number {
    const seen = new Set<string>([a.join()]);
    let row: [number, number, number][] = [a];
    for (let n = 0; row.length && seen.size < most; n++) {
      const next: typeof row = [];
      for (const [x, y, z] of row) {
        if (Math.abs(x - b[0]) <= near && Math.abs(z - b[2]) <= near && Math.abs(y - b[1]) <= 1) return n;
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (let d = 1; d >= -3; d--) {
          const X = x + dx, Y = y + d, Z = z + dz;
          if (!this.stand(X, Y, Z)) continue;
          if (d === 1 && !this.free(x, y + 2, z)) break;
          let clear = true;
          for (let q = Y + 2; q <= y + 1 && clear; q++) clear = this.free(X, q, Z);
          const k = `${X},${Y},${Z}`;
          if (clear && !seen.has(k)) { seen.add(k); next.push([X, Y, Z]); }
          break;
        }
      }
      row = next;
    }
    return -1;
  }
}

// --- older worlds keep theirs (version 1 is held by terrain-v1-test)
{
  let h = 2166136261;
  const g = make(12345, 2);
  for (let z = 0; z < 12; z++) for (let x = 0; x < 12; x++) { const c = new Chunk(x - 8, z - 8); g.generate(c); for (let i = 0; i < c.data.length; i++) h = Math.imul(h ^ c.data[i], 16777619); }
  check('version 2 keeps its Nether', (h >>> 0).toString(16) === 'e77a35be', (h >>> 0).toString(16));
}

// --- the round
{
  const t = new Tide(), seen: string[] = [];
  let warned = 0, lo = 99, hi = 0;
  for (let i = 0; i < TIDE_ROUND * 4; i++) { t.advance(0.25); if (seen[seen.length - 1] !== t.phase) seen.push(t.phase); if (t.warning > 0) warned += 0.25; lo = Math.min(lo, t.level); hi = Math.max(hi, t.level); }
  check('low, rising, high, falling, low', seen.join() === 'low,rising,high,falling,low' && t.round === 1);
  check('thirty seconds of warning', Math.abs(warned - TIDE_WARN) < 1);
  check('twelve blocks between the tides', Math.abs(hi - lo - 12) < 0.01 && Math.floor(lo) === LOW_Y && Math.floor(hi) === HIGH_Y);
}

// --- how much of the land is dry
const SEEDS = [1, 2, 3, 12345, 777, -987654321, 424242, 99];
{
  const lows: number[] = [], highs: number[] = [];
  let places = 0;
  for (const seed of SEEDS) {
    const g = make(seed).nether as LandGen, p = new Set<string>();
    let low = 0, high = 0, n = 0;
    g.densityAt(0, 1, 0);
    for (let z = -400; z < 400; z += 10) for (let x = -400; x < 400; x += 10) { n++; if (g.densityAt(x, LOW_Y, z) > 0) low++; if (g.densityAt(x, HIGH_Y, z) > 0) high++; p.add(g.placeAt(x, z)); }
    lows.push(Math.round(low / n * 100)); highs.push(Math.round(high / n * 100)); if (p.size === 5) places++;
  }
  check('low tide lays most of it open', lows.every((v) => v >= 72), `${lows.join(' ')} %`);
  check('high tide takes a good part back', highs.every((v, i) => v >= 28 && v <= 64 && lows[i] - v >= 25), `${highs.join(' ')} %`);
  check('all five places near the start', places >= 7, `${places} of 8`);
}

// --- the same land in any order
{
  const a = make(777), b = make(777), at: [number, number][] = [];
  for (let z = -4; z < 4; z++) for (let x = -4; x < 4; x++) at.push([x, z]);
  const one = at.map(([x, z]) => { const c = new Chunk(x, z); a.generate(c); return hash(c); });
  const two = [...at].reverse().map(([x, z]) => { const c = new Chunk(x, z); b.generate(c); return hash(c); }).reverse();
  check('the same chunks in any order', one.join() === two.join());
  const c = new Chunk(1, 2); a.generate(c);
  const back = rleDecode(rleEncode(c.data), c.data.length);
  check('a chunk of the sea comes back from a save', c.data.includes(N.TIDE) && c.data.every((v, i) => v === back[i]));
}

// --- the clock tower's ground
for (const seed of [12345, 2, 424242]) {
  const g = make(seed), land = g.nether as LandGen;
  land.densityAt(0, 1, 0);
  const s = land.site!;
  g.dimension = 'overworld'; const sp = g.findSpawn(); g.dimension = 'nether';
  const ox = Math.floor(sp.x / 8), oz = Math.floor(sp.z / 8), far = Math.hypot(s.x - ox, s.z - oz);
  check(`${seed}: the tower is 200 to 400 blocks off`, far >= 200 && far <= 400, `${Math.round(far)}`);
  const L = new Land(g, LOW_Y), H = new Land(g, HIGH_Y);
  check(`${seed}: the low door is dry at low tide only`, L.stand(s.door.x, s.door.y, s.door.z) && !H.free(s.door.x, s.door.y, s.door.z));
  check(`${seed}: the ledge is dry at high tide`, H.stand(s.ledge.x, s.ledge.y, s.ledge.z), JSON.stringify(s.ledge));
  let from: [number, number, number] | null = null; // where a portal would come out
  for (let r = 0; r < 60 && !from; r += 2) for (let a = 0; a < 6.28 && !from; a += 0.4) { const x = Math.round(ox + Math.cos(a) * r), z = Math.round(oz + Math.sin(a) * r), y = land.floorAt(x, z, 80); if (y > 0 && L.stand(x, y, z)) from = [x, y, z]; }
  const n = from ? L.walk(from, [s.door.x, s.door.y, s.door.z], 1) : -1;
  check(`${seed}: a dry walk to it at low tide`, n > 0, `${n} steps`);
}

// --- the cities
{
  const g = make(12345), land = g.nether as LandGen, found: City[] = [];
  for (let z = -2; z < 2; z++) for (let x = -2; x < 2; x++) { const c = cityIn(land, x, z); if (c && found.filter((f) => f.kind === c.kind).length < 3) found.push(c); }
  for (const c of found) {
    const L = new Land(g, LOW_Y), H = new Land(g, HIGH_Y), name = `${c.kind} at ${c.x}, ${c.z}`;
    if (c.kind === 'forge') {
      check(`${name}: from the gate to the hall at low tide`, L.walk([c.x + 1, c.y, c.z + 19], [c.x + 5, c.y, c.z], 1, 30000) > 0);
      check(`${name}: up a tower to the decks`, L.walk([c.x + 5, c.y, c.z], [c.x + 6, 44, c.z], 1, 30000) > 0);
      check(`${name}: at high tide the hall is under, the decks dry`, !H.free(c.x + 5, c.y, c.z) && H.stand(c.x + 6, 44, c.z));
      check(`${name}: up from the lava's edge`, H.walk([c.x, 41, c.z + 20], [c.x + 6, 44, c.z], 1, 30000) > 0);
    } else {
      const s = c.ux * 30, t = c.uz * 30;
      check(`${name}: over the bridge and to every board`, [[-15, 0], [0, 14], [0, -14]].every(([u, v]) => H.walk([c.x + s, c.y, c.z + t], [c.x + u * c.ux - v * c.uz, c.y, c.z + u * c.uz + v * c.ux], 2, 30000) > 0));
    }
  }
  check('both kinds of city near the start', new Set(found.map((c) => c.kind)).size === 2);
}

console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
process.exit(fails ? 1 : 0);
