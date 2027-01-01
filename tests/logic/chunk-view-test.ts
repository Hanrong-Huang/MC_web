// The shortcuts of the chunk renderer, checked against the slow and simple way:
//  - the mesher's light floods against a plain flood fill
//  - sight culling against rays walked through the blocks: whatever a ray
//    reaches must be in a section that is drawn
//  - the per-chunk index of block state (CellMap) against a scan of all keys
import * as THREE from 'three';
import { World } from '../../src/engine/World';
import { B, OPAQUE_LUT, emitLevel, SOUL_LIGHTS } from '../../src/engine/Blocks';
import { CY, isGlower } from '../../src/engine/Chunk';
import { buildChunkGeometry } from '../../src/engine/Mesher';
import { SKYR, TORCHR, regionIdx, RX0, RX1 } from '../../src/engine/MesherLight';
import { sectionGraph, SECTIONS } from '../../src/engine/Sections';
import { ChunkCuller } from '../../src/engine/ChunkCuller';
import { CellMap } from '../../src/engine/CellMap';

let fails = 0;
const check = (name: string, ok: boolean, more = ''): void => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ` ${more}`}`); if (!ok) fails++; };
let seed = 7;
const rnd = (): number => ((seed = (seed * 16807) % 2147483647) / 2147483647);
// a made-up atlas: a cell per tile, those of leaves and plants (and more, to be nasty) with holes
const cells = new Map<string, number>();
const holey = (n: string): boolean => /leaves|glass|torch|grass$|poppy|vines|fern|flower|stone$/.test(n);
const atlas = {
  opaque: { cols: 8, rows: 128, tiles: new Uint8Array(1024) },
  rect: (n: string) => {
    let c = cells.get(n);
    if (c === undefined) { cells.set(n, c = cells.size); atlas.opaque.tiles[c] = holey(n) ? 0 : 1; }
    return { u0: ((c & 7) + 0.01) / 8, v0: ((c >> 3) + 0.01) / 128, u1: ((c & 7) + 0.99) / 8, v1: ((c >> 3) + 0.99) / 128 };
  },
};

for (const [dim, ox, oz] of [['overworld', 19, -12], ['overworld', -3, 0], ['nether', 0, 0]] as const) {
  const world = new World(12345, 2);
  world.dimension = dim; world.generator.dimension = dim;
  const R = 4;
  for (let z = -R; z <= R; z++) for (let x = -R; x <= R; x++) world.ensureChunk(ox + x, oz + z);
  for (let i = 0; i < 60; i++) {
    const x = ox * 16 + Math.floor(rnd() * 48 - 16), z = oz * 16 + Math.floor(rnd() * 48 - 16), y = 10 + Math.floor(rnd() * 80);
    world.setBlock(x, y, z, [B.TORCH, B.GLOWSTONE, B.AIR, B.LANTERN, B.STONE][i % 5]);
  }

  // --- light -------------------------------------------------------------------
  const chunk = world.getChunk(ox, oz)!;
  const geo = buildChunkGeometry(world as never, chunk, atlas);
  const at = (x: number, y: number, z: number): number => world.getBlock(ox * 16 + x, y, oz * 16 + z);
  const W = RX1 - RX0 + 1;
  const plain = (sources: [number, number, number, number][]): Uint8Array => {
    const L = new Uint8Array(W * W * CY), idx = (x: number, y: number, z: number): number => ((z - RX0) * W + (x - RX0)) * CY + y;
    const q: [number, number, number][] = [];
    for (const [x, y, z, l] of sources) if (l > L[idx(x, y, z)]) { L[idx(x, y, z)] = l; q.push([x, y, z]); }
    for (let i = 0; i < q.length; i++) {
      const [x, y, z] = q[i], l = L[idx(x, y, z)] - 1;
      for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
        const a = x + dx, b = y + dy, c = z + dz;
        if (a < RX0 || a > RX1 || c < RX0 || c > RX1 || b < 0 || b >= CY || OPAQUE_LUT[at(a, b, c)] || L[idx(a, b, c)] >= l) continue;
        L[idx(a, b, c)] = l; q.push([a, b, c]);
      }
    }
    return L;
  };
  const sky: [number, number, number, number][] = [], warm: [number, number, number, number][] = [];
  for (let z = RX0; z <= RX1; z++) {
    for (let x = RX0; x <= RX1; x++) {
      const c = world.getChunk(ox + (x >> 4), oz + (z >> 4))!;
      for (let y = c.heightmap[(z & 15) * 16 + (x & 15)]; y < CY; y++) sky.push([x, y, z, 15]);
      for (let y = 0; y < CY; y++) {
        const id = at(x, y, z), below = at(x, y - 1, z);
        const lit = (dx: number, dy: number, dz: number): boolean => { const n = world.getBlock(ox * 16 + x + dx, y + dy, oz * 16 + z + dz); return n !== B.LAVA && !OPAQUE_LUT[n]; };
        if (id === B.LAVA && (lit(0, 1, 0) || lit(1, 0, 0) || lit(-1, 0, 0) || lit(0, 0, 1) || lit(0, 0, -1))) warm.push([x, y, z, 14]);
        if (id === B.TORCH) warm.push([x, y, z, 14]);
        else if (isGlower(id) && !SOUL_LIGHTS.has(id) && !(id === B.FIRE && (below === B.SOUL_SAND || below === B.SOUL_SOIL))) warm.push([x, y, z, emitLevel(id)]);
      }
    }
  }
  const S = plain(sky), T = plain(warm);
  let badS = 0, badT = 0, lit = 0;
  for (let z = -1; z <= 16; z++) for (let x = -1; x <= 16; x++) for (let y = 0; y < CY; y++) {
    const i = regionIdx(x, z, y);
    if (S[i] !== SKYR[i]) badS++;
    if (T[i] !== TORCHR[i] && at(x, y, z) !== B.LAVA) badT++; // (lava shines by itself)
    if (T[i]) lit++;
  }
  check(`${dim} ${ox},${oz}: sky light as a plain flood gives it`, badS === 0, `${badS} cells`);
  check(`${dim} ${ox},${oz}: block light as a plain flood gives it (${lit} cells lit)`, badT === 0 && lit > 0, `${badT} cells`);
  // --- the opaque part and the part with holes ---------------------------------
  const G = geo.solid!, open = G.starts!, cut = G.cutStarts!, end = G.indices.length;
  let order = open[SECTIONS] === 0 && open[0] === cut[SECTIONS] && cut[0] === end && open[0] > 0 && open[0] < end;
  for (let s = 0; s < SECTIONS; s++) if (open[s] < open[s + 1] || cut[s] < cut[s + 1]) order = false;
  check(`${dim} ${ox},${oz}: section offsets cover the whole index`, order, `${[...open].join()} | ${[...cut].join()}`);
  let wrong = 0, away = 0, torn = 0;
  const used = new Uint8Array(G.positions.length / 12);
  for (let i = 0; i < end; i += 6) {
    const q = G.indices[i] >> 2, a = q * 4;
    used[q] = 1;
    for (let k = 1; k < 6; k++) if (G.indices[i + k] >> 2 !== q) torn++;
    const tile = Math.floor((G.uvs[a * 2 + 1] + G.uvs[a * 2 + 5]) * 64) * 8 + Math.floor((G.uvs[a * 2] + G.uvs[a * 2 + 4]) * 4);
    if (atlas.opaque.tiles[tile] !== (i < open[0] ? 1 : 0)) wrong++;
    const st = i < open[0] ? open : cut;
    let s = SECTIONS - 1;
    while (i >= st[s]) s--;
    const y = (G.positions[a * 3 + 1] + G.positions[a * 3 + 7]) / 2;
    if (y < s * 16 - 1 || y > s * 16 + 17) away++;
  }
  check(`${dim} ${ox},${oz}: every quad with a hole in it is in the part for those, no other is`, wrong === 0, `${wrong} of ${end / 6}`);
  check(`${dim} ${ox},${oz}: and lies in its section, on four vertices of its own`, away === 0 && torn === 0 && used.every((v) => v === 1), `${away} ${torn}`);
  const unsure = buildChunkGeometry(world as never, chunk, { rect: atlas.rect }).solid!;
  check(`${dim} ${ox},${oz}: tiles nobody vouches for all count as having holes`, unsure.starts![0] === 0 && unsure.cutStarts![0] === end);

  // --- sight -------------------------------------------------------------------
  const culler = new ChunkCuller();
  for (const c of world.chunks.values()) culler.set(c.key, c.cx, c.cz, [], sectionGraph(c.data));
  const cam = new THREE.PerspectiveCamera(70, 1.6, 0.05, 1000);
  let views = 0, rays = 0, missed = 0, seen = 0, all = 0;
  for (let i = 0; i < 4000 && views < 40; i++) {
    const x = ox * 16 + rnd() * 48 - 16, z = oz * 16 + rnd() * 48 - 16, y = 4 + rnd() * (i % 4 ? 70 : 180);
    if (y < CY && OPAQUE_LUT[world.getBlock(Math.floor(x), Math.floor(y), Math.floor(z))]) continue;
    views++;
    cam.position.set(x, y, z);
    culler.apply(cam);
    const E = culler as unknown as { map: Map<string, { mask: number }> };
    for (const e of E.map.values()) for (let s = 0; s < SECTIONS; s++) { all++; if (e.mask & (1 << s)) seen++; }
    for (let r = 0; r < 300; r++) {
      const d = new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize();
      rays++;
      for (let t = 0; t < 110; t += 0.21) {
        const bx = Math.floor(x + d.x * t), by = Math.floor(y + d.y * t), bz = Math.floor(z + d.z * t);
        if (by < 0) break;
        if (by >= CY) continue;
        const c = world.getChunk(bx >> 4, bz >> 4);
        if (!c) break;
        if (!culler.sees(c.key, 1 << (by >> 4))) { missed++; break; }
        if (OPAQUE_LUT[world.getBlock(bx, by, bz)]) break;
      }
    }
  }
  check(`${dim} ${ox},${oz}: every section a ray reaches is drawn (${views} views, ${rays} rays)`, missed === 0, `${missed} missed`);
  check(`${dim} ${ox},${oz}: and a good part of the rest isn't (${Math.round(seen / all * 100)}% drawn)`, seen < all * 0.9);
}

// --- CellMap -----------------------------------------------------------------------
{
  const m = new CellMap<number>(), ref = new Map<string, number>();
  for (let i = 0; i < 4000; i++) {
    const k = `${Math.floor(rnd() * 80 - 40)},${Math.floor(rnd() * 20)},${Math.floor(rnd() * 80 - 40)}`;
    if (rnd() < 0.3) { m.delete(k); ref.delete(k); } else { m.set(k, i); ref.set(k, i); }
  }
  let same = m.size === ref.size;
  for (let cz = -3; cz <= 3; cz++) {
    for (let cx = -3; cx <= 3; cx++) {
      const want = [...ref].filter(([k]) => { const [x, , z] = k.split(',').map(Number); return x >= cx * 16 - 1 && x <= cx * 16 + 16 && z >= cz * 16 - 1 && z <= cz * 16 + 16; });
      const got = m.around(cx, cz);
      if (want.length !== got.length || got.some(([k, v]) => ref.get(k) !== v)) same = false;
    }
  }
  check('CellMap hands out a chunk and its rim', same);
  m.clear();
  check('CellMap clears', m.size === 0 && m.around(0, 0).length === 0);
}
console.log(fails ? `\n${fails} FAILURES` : '\nall passed');
process.exit(fails ? 1 : 0);
