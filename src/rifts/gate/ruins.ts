// What stands around the gates and the ring beside the start, block by block.
// Each gate has its own shape, so you can tell from a distance which one it is:
// a roof hanging the wrong way up, a white screen with mountains brushed on it,
// an arch of a child's building blocks, a clock face sunk into the Nether.
// Drawn while the land is made, clipped to one chunk at a time (worker-safe).

import { B } from '../../engine/Blocks';
import { CX, CZ, type Chunk } from '../../engine/Chunk';
import { hash2, hash3 } from '../../engine/Noise';
import type { WorldGenerator } from '../../engine/WorldGenerator';
import { CT } from '../clock/ids';
import { DX, DZ, GATE_R, RING_R, cellX, cellZ, landGates, riftPlaces, type AnyGate, type GateSpot, type Ring } from '../places';

const S = 0x6a7e;
type Draw = (u: number, y: number, v: number, id: number, meta?: number) => void;
/** sides of a cell in the gate's own frame: front (to the viewer), back, left, right */
type Side = 'f' | 'b' | 'l' | 'r';

function side(g: AnyGate, s: Side): number {
  if (s === 'f') return g.dir;
  if (s === 'b') return (g.dir + 2) & 3;
  return (g.dir & 1) === 0 ? (s === 'l' ? 1 : 3) : s === 'l' ? 0 : 2; // (u runs along +x or +z)
}
const near = (c: Chunk, x: number, z: number, R: number): boolean => x + R >= c.cx * CX && x - R < c.cx * CX + CX && z + R >= c.cz * CZ && z - R < c.cz * CZ + CZ;

export function drawRiftLand(gen: WorldGenerator, c: Chunk): void {
  const p = riftPlaces(gen);
  if (near(c, p.ring.x, p.ring.z, RING_R + 5)) ring(gen, c, p.ring);
  for (const g of landGates(p)) if (near(c, g.bx, g.bz, 26)) landGate(gen, c, g);
}

export function drawRiftNether(gen: WorldGenerator, c: Chunk): void {
  const g = riftPlaces(gen).gates.clock;
  if (near(c, g.bx, g.bz, 22)) clock(gen, c, g);
}

const brick = (r: number): number => (r < 0.3 ? B.MOSSY_STONE_BRICKS : r < 0.5 ? B.CRACKED_STONE_BRICKS : B.STONE_BRICKS);

/** A round level floor with worn edges, open sky over it, and the way up to it. */
function landGate(gen: WorldGenerator, c: Chunk, g: AnyGate): void {
  const y = g.y, at: Draw = (u, yy, v, id, meta) => {
    const x = cellX(g, u, v), z = cellZ(g, u, v);
    gen.put(c, x, yy, z, id);
    if (meta !== undefined) gen.putMeta(c, x, yy, z, meta);
  };
  const R = GATE_R + 2;
  for (let v = -R; v <= R; v++) for (let u = -R; u <= R + 1; u++) {
    const x = cellX(g, u, v), z = cellZ(g, u, v);
    if (!gen.inChunk(c, x, z)) continue;
    const d = Math.hypot(u - 0.5, v), r = hash3(gen.seed ^ S, x, 1, z), h = gen.heightAt(x, z);
    if (d > R) continue;
    // the rim runs into the land around it, one step a block
    const slack = d <= GATE_R ? 0 : Math.ceil(d - GATE_R), top = Math.max(y - 1 - slack, Math.min(y - 1 + slack, h));
    gen.underpin(c, x, z, top - 1, B.DIRT);
    for (let yy = top - 3; yy < top; yy++) if (yy > 0) gen.put(c, x, yy, z, yy < top - 1 ? B.STONE : B.DIRT); // (no cave opens under it)
    gen.clearCol(c, x, z, top + 1, Math.max(top + 14, h + 2));
    const grass = gen.freezes(x, z) ? B.SNOW_GRASS : B.GRASS;
    const paved = d < 2.4 || (d < 5.6 && r < 0.62 - d * 0.075) || (v < 0 && (u === 0 || u === 1) && r < 0.8);
    gen.put(c, x, top, z, paved ? (g.id === 'ink' ? (r < 0.2 ? B.ANDESITE : B.CALCITE) : g.id === 'giant' ? (r < 0.3 ? B.PLANKS : B.SMOOTH_STONE) : g.id === 'nether' ? (d < 2.4 && v < 1 && r < 0.12 ? B.MAGMA : r < 0.3 ? B.COBBLE : r < 0.5 ? B.MOSSY_COBBLE : r < 0.75 ? B.STONE_BRICKS : B.CRACKED_STONE_BRICKS) : brick(r)) : grass);
    if (!paved && r > 0.8 && d > 3) gen.put(c, x, top + 1, z, r > 0.96 ? B.OXEYE_DAISY : B.TALL_GRASS);
  }
  gen.clearTrees(c, Math.min(cellX(g, -R, -R), cellX(g, R + 1, R)), Math.min(cellZ(g, -R, -R), cellZ(g, R + 1, R)), Math.max(cellX(g, -R, -R), cellX(g, R + 1, R)), Math.max(cellZ(g, -R, -R), cellZ(g, R + 1, R)), y);
  // stepping stones out toward where you come from, fewer the further they get
  for (let v = -R; v > -24; v--) for (let u = -1; u <= 2; u++) {
    const x = cellX(g, u, v), z = cellZ(g, u, v);
    if (!gen.inChunk(c, x, z)) continue;
    const h = gen.heightAt(x, z), r = hash3(gen.seed ^ S, x, 2, z);
    if (h < 64 || r > 0.95 + v * 0.032 || Math.abs(h - y) > 8) continue;
    const old = c.get(x - c.cx * CX, h, z - c.cz * CZ);
    if (old === B.AIR || old === B.WATER) continue;
    gen.put(c, x, h, z, r < 0.12 ? B.MOSSY_COBBLE : r < 0.3 ? B.GRAVEL : B.COBBLE);
    gen.put(c, x, h + 1, z, B.AIR);
  }
  if (g.id === 'city') city(gen, g, y, at); else if (g.id === 'ink') ink(gen, g, y, at); else if (g.id === 'giant') giant(gen, g, y, at); else old(gen, g, y, at);
}

/** Two posts carrying a tiled roof upside down, its lanterns standing on end. */
function city(gen: WorldGenerator, g: AnyGate, y: number, at: Draw): void {
  for (const u of [-2, 3]) {
    at(u, y, 0, B.CHISELED_STONE_BRICKS);
    for (let k = 1; k <= 5; k++) at(u, y + k, 0, k === 3 ? B.CHISELED_STONE_BRICKS : k < 3 ? B.MOSSY_STONE_BRICKS : B.STONE_BRICKS);
    for (const [s, v] of [['b', -1], ['f', 1]] as const) at(u, y, v, B.STONE_BRICK_STAIRS, side(g, s));
    at(u, y, -3, B.ANDESITE); at(u, y + 1, -3, B.STONE_LANTERN);
  }
  for (let u = -2; u <= 3; u++) at(u, y + 6, 0, B.ROOF_TILES);
  // rings that widen as they go up; a corner has fallen away
  for (let k = 0; k < 4; k++) {
    const u0 = -2 - k, u1 = 3 + k, v0 = -1 - k, v1 = 1 + k, yy = y + 7 + k;
    for (let u = u0; u <= u1; u++) for (let v = v0; v <= v1; v++) {
      const gone = k > 1 && u + v > u1 + v1 - 3 - (k - 1) || hash3(gen.seed ^ S, u + 40, k, v + 40) < 0.03 * k;
      if (gone) continue;
      const s: Side | null = v === v0 ? 'b' : v === v1 ? 'f' : u === u0 ? 'r' : u === u1 ? 'l' : null;
      const corner = (u === u0 || u === u1) && (v === v0 || v === v1);
      if (k === 3) at(u, yy, v, s ? B.ROOF_TILE_SLAB : B.PLANKS, s ? (corner ? 1 : 0) : undefined);
      else if (!s || corner) at(u, yy, v, s ? B.ROOF_TILES : B.PLANKS);
      else at(u, yy, v, B.ROOF_TILE_STAIRS, side(g, s) + 4);
    }
  }
  for (const [u, v] of [[-4, -3], [5, -3], [-4, 3]]) at(u, y + 11, v, B.PAPER_LANTERN);
  // the corner that fell
  at(5, y, 3, B.ROOF_TILES); at(4, y, 4, B.ROOF_TILE_STAIRS, side(g, 'l')); at(6, y, 2, B.ROOF_TILE_SLAB, 0); at(5, y + 1, 3, B.ROOF_TILE_SLAB, 0);
}

/** the picture on the screen, from the top row down: # is ink, o the red seal, space a hole torn in the paper */
const BRUSHED = [
  '...........   ',
  '..#..........  ',
  '.###....#......',
  '.####..###...o.',
  '#####.#####....',
  '######.....###.',
  '#####.......###',
  '####........###',
];
/** A tall white screen between dark posts, black mountains brushed across it. */
function ink(gen: WorldGenerator, g: AnyGate, y: number, at: Draw): void {
  void gen;
  BRUSHED.forEach((row, j) => {
    const yy = y + BRUSHED.length - 1 - j;
    for (let i = 0; i < 15; i++) {
      const u = i - 7 + (i > 7 ? 1 : 0), k = row[i] ?? ' ';
      const us = i === 7 ? [0, 1] : [u]; // the middle column is as wide as the light
      for (const q of us) {
        if (q >= -1 && q <= 2 && yy < y + 5) continue; // the way in
        if (k !== ' ') at(q, yy, 0, k === '#' ? B.BLACK_WOOL : k === 'o' ? B.RED_TERRACOTTA : B.CALCITE);
      }
    }
  });
  for (const u of [-8, 9]) for (let k = 0; k < (u < 0 ? 9 : 6); k++) at(u, y + k, 0, B.SPRUCE_LOG);
  for (const u of [-1, 2]) for (let k = 0; k < 5; k++) at(u, y + k, 0, B.CALCITE);
  for (const [u, v, n] of [[-6, 3, 7], [-5, 4, 5], [-7, 2, 4], [7, 3, 6], [6, 4, 4]]) {
    at(u, y - 1, v, B.GRASS);
    for (let k = 0; k < n; k++) at(u, y + k, v, B.BAMBOO);
  }
  for (const u of [-3, 4]) { at(u, y, -3, B.BLACKSTONE); at(u, y + 1, -3, B.PAPER_LANTERN); }
}

/** An arch of building blocks: two stacks of cubes, a plank across them, a roof
 *  on the plank, and one cube that rolled away. */
function giant(gen: WorldGenerator, g: AnyGate, y: number, at: Draw): void {
  void g;
  const cube = (u0: number, y0: number, v0: number, id: number, mark: number): void => {
    for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) for (let d = 0; d < 3; d++) {
      const edge = (a === 1 ? 0 : 1) + (b === 1 ? 0 : 1) + (d === 1 ? 0 : 1);
      if (edge === 0) continue;
      at(u0 + a, y0 + b, v0 + d, edge === 1 ? mark : id);
    }
  };
  cube(-4, y, -1, B.BLUE_WOOL, B.WOOL); cube(-4, y + 3, -1, B.YELLOW_WOOL, B.WOOL);
  cube(3, y, -1, B.LIME_WOOL, B.WOOL); cube(3, y + 3, -1, B.ORANGE_WOOL, B.WOOL);
  for (let u = -5; u <= 6; u++) for (let v = -1; v <= 1; v++) at(u, y + 6, v, (u + 5) % 4 === 3 ? B.LOG : B.PLANKS);
  for (let k = 0; k < 4; k++) for (let u = -3 + k; u <= 4 - k; u++) for (let v = -1; v <= 1; v++) at(u, y + 7 + k, v, B.RED_WOOL);
  // the one that rolled away, and a thimble-high button beside it
  const v = 4, u = hash2(gen.seed ^ S, 5, 5) < 0.5 ? -6 : 5;
  cube(u, y, v, B.CYAN_WOOL, B.WOOL);
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (a || b) at((u < 0 ? 5 : -5) + a, y, -4 + b, B.STONE_SLAB, 0);
}

/** The old way down: a hearth as big as a house front, lit since before anybody can say.
 *  The house it stood in is gone. */
function old(gen: WorldGenerator, g: AnyGate, y: number, at: Draw): void {
  const r = (u: number, k: number): number => hash3(gen.seed ^ S, u + 60, k, 9);
  const worn = (k: number, l: number): number => { const q = r(k, l); return q < 0.2 ? B.MOSSY_STONE_BRICKS : q < 0.42 ? B.CRACKED_STONE_BRICKS : q < 0.6 ? B.COBBLE : B.STONE_BRICKS; };
  // the mouth is four wide and six high: this one leads to a world, not to a room
  for (let u = -2; u <= 3; u++) for (let k = -1; k <= 6; k++) {
    const rim = u === -2 || u === 3 || k === -1 || k === 6;
    at(u, y + k, 0, rim ? (k === 6 ? B.SMOOTH_STONE : worn(u, k)) : B.PORTAL);
  }
  // cheeks on both sides, as deep as a room's wall, one of them fallen in
  for (const [u0, h] of [[-3, 6], [4, 6], [-4, 3], [5, 5], [-5, 1], [6, 2]] as const) for (let k = 0; k < h; k++) for (const v of [-1, 0, 1]) {
    if (v !== 0 && (Math.abs(u0 - 0.5) > 4 || k > h - 2)) continue;
    at(u0, y + k, v, worn(u0 + v * 3, k));
  }
  // the shelf over the mouth, wider than all the rest
  for (let u = -4; u <= 5; u++) for (const v of [-1, 0, 1]) if (v === 0 || (u > -4 && r(u, 30 + v) > 0.12)) at(u, y + 7, v, B.SMOOTH_STONE);
  // the chimney narrows as it goes, and its top is long gone; a lamp still hangs from the shelf
  for (let k = 8; k <= 13; k++) { const s = k < 10 ? 2 : 1; for (let u = -s; u <= s + 1; u++) if (k < 11 || r(u, k) > (k - 10) * 0.27) at(u, y + k, 0, worn(u, k)); }
  at(5, y + 6, 1, B.LANTERN, 1);
  // two fires that never went out, and what fell
  for (const u of [-4, 5]) { at(u, y - 1, -4, B.COBBLE); at(u, y, -4, B.STONE_BRICKS); at(u, y + 1, -4, B.SHROOMLIGHT); }
  for (const [u, v] of [[-5, 3], [-4, 4], [5, 3], [6, 1], [4, 5]]) at(u, y, v, r(u, v) < 0.5 ? B.CRACKED_STONE_BRICKS : B.MOSSY_COBBLE);
}

/** The clock's: a great copper dial on edge, half sunk, the light where its hands were. */
function clock(gen: WorldGenerator, c: Chunk, g: GateSpot): void {
  const y = g.y, at: Draw = (u, yy, v, id, meta) => {
    const x = cellX(g, u, v), z = cellZ(g, u, v);
    gen.put(c, x, yy, z, id);
    if (meta !== undefined) gen.putMeta(c, x, yy, z, meta);
  };
  const R = GATE_R + 2;
  for (let v = -R; v <= R; v++) for (let u = -R; u <= R + 1; u++) {
    const x = cellX(g, u, v), z = cellZ(g, u, v), d = Math.hypot(u - 0.5, v), r = hash3(gen.seed ^ S, x, 3, z);
    if (d > R || !gen.inChunk(c, x, z)) continue;
    // a level floor, a hollow over it as high as the dial, a foot down into whatever is below
    const edge = d > GATE_R;
    for (let yy = y - 1; yy > y - (edge ? 3 : 7); yy--) {
      const old = c.get(x - c.cx * CX, yy, z - c.cz * CZ);
      if (yy === y - 1 || old === B.AIR || old === B.LAVA) gen.put(c, x, yy, z, r < 0.5 ? B.BLACKSTONE : r < 0.75 ? B.BASALT : B.NETHERRACK);
    }
    const roof = y + Math.round(11 * Math.sqrt(Math.max(0, 1 - (d / (R + 1)) ** 2)));
    for (let yy = y; yy <= roof; yy++) gen.put(c, x, yy, z, B.AIR);
    if (d < 2.6 && r < 0.6) gen.put(c, x, y - 1, z, B.COPPER_BLOCK);
  }
  // a way cut to it through whatever stands there, and laid over whatever doesn't
  for (let v = -R; v > -20; v--) for (let u = -2; u <= 3; u++) {
    const x = cellX(g, u, v), z = cellZ(g, u, v), r = hash3(gen.seed ^ S, x, 3, z), rim = u === -2 || u === 3;
    if (!gen.inChunk(c, x, z)) continue;
    const old = c.get(x - c.cx * CX, y - 1, z - c.cz * CZ);
    if (!rim && (old === B.AIR || old === B.LAVA || r < 0.4)) gen.put(c, x, y - 1, z, r < 0.7 ? B.BLACKSTONE : B.BASALT);
    for (let yy = y; yy < y + (rim ? 5 : 7); yy++) gen.put(c, x, yy, z, B.AIR);
  }
  // the dial: a rim twelve blocks across with its hours marked, a bite out of it
  for (const [x, yy, z, id] of dial(g, false)) gen.put(c, x, yy, z, id);
  at(6, y, 2, B.COPPER_BLOCK); at(5, y, 3, B.COPPER_BLOCK); at(-5, y, -3, B.LANTERN, 0); at(6, y, -3, B.LANTERN, 0);
}

/** The dial's cells: those that stand, or the piece that is missing, with a lamp
 *  for each hour round it (it has those once the clock goes again). */
export function dial(g: GateSpot, missing: boolean): [x: number, y: number, z: number, id: number][] {
  const out: [number, number, number, number][] = [];
  for (let u = -6; u <= 7; u++) for (let k = 0; k <= 9; k++) {
    const du = u - 0.5, dk = k - 3, d = Math.hypot(du, dk);
    if (d < 4.6 || d > 6.1 || (du > 3 && dk > 3) !== missing) continue;
    const hour = Math.atan2(du, dk) / (Math.PI / 6), mark = Math.abs(hour - Math.round(hour)) < 0.15 && d > 5;
    out.push([cellX(g, u, 0), g.y + k, cellZ(g, u, 0), d < 5 && !mark ? B.BLACKSTONE : mark ? B.GLOWSTONE : B.COPPER_BLOCK]);
  }
  if (missing) for (let h = -3; h <= 3; h++) for (let r = 5.6; ; r += 0.2) { // the first cell outside the rim
    const u = Math.round(0.5 + r * Math.sin(h * Math.PI / 6)), k = Math.round(3 + r * Math.cos(h * Math.PI / 6));
    if (Math.hypot(u - 0.5, k - 3) <= 6.1) continue;
    out.push([cellX(g, u, 0), g.y + k, cellZ(g, u, 0), CT.LAMP]);
    break;
  }
  return out;
}

/** what caps each stone, so they can be told apart from afar */
const CAPS = { city: B.ROOF_TILES, ink: B.CALCITE, clock: B.COPPER_BLOCK, giant: B.BLUE_WOOL } as const;

/** Four standing stones and a worn round floor between them; its middle waits. */
function ring(gen: WorldGenerator, c: Chunk, r: Ring): void {
  const R = RING_R + 1;
  gen.clearTrees(c, r.x - R - 1, r.z - R - 1, r.x + R + 1, r.z + R + 1, Math.min(r.y, ...r.stones.map((s) => s.y)) - 2);
  for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
    const x = r.x + dx, z = r.z + dz, d = Math.hypot(dx, dz);
    if (!gen.inChunk(c, x, z) || d > R) continue;
    const q = hash3(gen.seed ^ S, x, 4, z), h = gen.heightAt(x, z);
    if (d < 2.3) { // the middle is level
      gen.underpin(c, x, z, r.y - 2, B.STONE);
      for (let y = r.y - 3; y < r.y - 1; y++) gen.put(c, x, y, z, B.STONE);
      gen.put(c, x, r.y - 1, z, d < 1.3 ? B.SMOOTH_STONE : brick(q));
      gen.clearCol(c, x, z, r.y, Math.max(h + 2, r.y + 6));
    } else if (h >= 64 && (q < 0.16 || (Math.abs(d - RING_R) < 0.6 && q < 0.7))) {
      gen.put(c, x, h, z, q < 0.08 ? B.MOSSY_COBBLE : brick(q * 1.6));
      gen.put(c, x, h + 1, z, B.AIR);
    }
  }
  // the cells the last gate will stand in
  for (const u of [0, 1]) gen.put(c, cellX(r.gate, u, 0), r.y - 1, cellZ(r.gate, u, 0), B.CHISELED_STONE_BRICKS);
  for (const s of r.stones) {
    const ax = DZ[s.dir] !== 0 ? 1 : 0, az = 1 - ax; // the stone is three wide across the way it looks
    for (let w = -1; w <= 1; w++) {
      const x = s.x + ax * w, z = s.z + az * w;
      if (!gen.inChunk(c, x, z)) continue;
      gen.underpin(c, x, z, s.y - 1, B.STONE);
      gen.put(c, x, s.y, z, B.MOSSY_STONE_BRICKS);
      for (let k = 1; k < 4; k++) gen.put(c, x, s.y + k, z, w === 0 ? B.SMOOTH_STONE : brick(hash3(gen.seed ^ S, x, k + 6, z)));
      // shoulders sloping up to a coloured block under a flat cap
      if (w === 0) { gen.put(c, x, s.y + 4, z, CAPS[s.id]); gen.put(c, x, s.y + 5, z, B.STONE_BRICK_SLAB); gen.putMeta(c, x, s.y + 5, z, 0); } else {
        gen.put(c, x, s.y + 4, z, B.STONE_BRICK_STAIRS);
        gen.putMeta(c, x, s.y + 4, z, ax ? (w < 0 ? 3 : 1) : w < 0 ? 2 : 0);
        gen.put(c, x, s.y + 5, z, B.AIR);
      }
      // room to stand before it and behind it
      for (const f of [1, -1]) gen.clearCol(c, x + DX[s.dir] * f, z + DZ[s.dir] * f, Math.max(s.y, gen.heightAt(x + DX[s.dir] * f, z + DZ[s.dir] * f) + 1), s.y + 4);
    }
  }
}
