// Models for the thin "wide world" blocks the mesher doesn't draw as cubes or
// plain crosses: petals and fallen leaves on the ground, vines and glow lichen
// on walls, lotus pads on the water, bamboo stalks, waist-high grass, and the
// box lists of the paper and stone lanterns.

import { B, D6, OPAQUE_LUT, GROUND_COVER, CLINGING, FLOATING, isSolid } from './Blocks';
import type { Box } from './Blocks';
import type { GeoBuilder, MeshAtlas } from './Mesher';
import type { UVRect } from './Textures';

type Get = (x: number, y: number, z: number) => number;
const SWAY = 2; // Mesher.FLAG_SWAY (not imported: this file must not run Mesher first)

/** Stable per-cell random bits, so patterns don't change between remeshes. */
function cellHash(x: number, y: number, z: number): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 1274126177) ^ Math.imul(z, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return (h ^ (h >>> 16)) >>> 0;
}

type Quad = readonly (readonly [number, number, number])[];
/** One quad, corners counter-clockwise from its visible side; `rot` turns the tile in quarter turns. */
function quad(g: GeoBuilder, r: UVRect, x: number, y: number, z: number, c: Quad, rot: number,
  sky: number, lit: number, t: ArrayLike<number>, k = 1, both = false, sway = false): void {
  const us = [r.u0, r.u1, r.u1, r.u0], vs = [r.v1, r.v1, r.v0, r.v0];
  const base = g.vertCount;
  for (let i = 0; i < 4; i++) {
    const j = (i + rot) & 3;
    g.v(x + c[i][0], y + c[i][1], z + c[i][2], sky * k, lit * k + (sway && i >= 2 ? SWAY : 0), t[0], t[1], t[2], us[j], vs[j]);
  }
  g.tri2(base, base + 1, base + 2, base, base + 2, base + 3);
  if (both) g.tri2(base, base + 2, base + 1, base, base + 3, base + 2);
}

/** Crossed billboards from y0 to y1, shifted (dx, dz) inside the cell. */
function cross(g: GeoBuilder, r: UVRect, x: number, y: number, z: number, y0: number, y1: number, inset: number, dx: number, dz: number,
  sky: number, lit: number, t: ArrayLike<number>, swayLow: boolean, sway = true): void {
  const a = inset, b = 1 - inset;
  for (const [x0, z0, x1, z1] of [[a, a, b, b], [a, b, b, a]]) {
    const base = g.vertCount;
    const pts = [[x0, y0, z0], [x1, y0, z1], [x1, y1, z1], [x0, y1, z0]];
    const us = [r.u0, r.u1, r.u1, r.u0], vs = [r.v1, r.v1, r.v0, r.v0];
    for (let i = 0; i < 4; i++) {
      const f = sway && (i >= 2 || swayLow) ? SWAY : 0;
      g.v(x + pts[i][0] + dx, y + pts[i][1], z + pts[i][2] + dz, sky, lit + f, t[0], t[1], t[2], us[i], vs[i]);
    }
    g.tri2(base, base + 1, base + 2, base, base + 2, base + 3);
    g.tri2(base, base + 2, base + 1, base, base + 3, base + 2);
  }
}

const WHITE = [1, 1, 1];
// the wall a clinging growth lies on, per D6 direction: corners counter-clockwise seen from the open side
const E = 0.02;
const WALL: readonly Quad[] = [
  [[1 - E, 0, 0], [1 - E, 0, 1], [1 - E, 1, 1], [1 - E, 1, 0]],
  [[E, 0, 1], [E, 0, 0], [E, 1, 0], [E, 1, 1]],
  [[0, 1 - E, 0], [1, 1 - E, 0], [1, 1 - E, 1], [0, 1 - E, 1]],
  [[0, E, 1], [1, E, 1], [1, E, 0], [0, E, 0]],
  [[1, 0, 1 - E], [0, 0, 1 - E], [0, 1, 1 - E], [1, 1, 1 - E]],
  [[0, 0, E], [1, 0, E], [1, 1, E], [0, 1, E]],
];
const FLOOR = (h: number): Quad => [[0, h, 1], [1, h, 1], [1, h, 0], [0, h, 0]];

/** Draw one PLANT_MODELS block. `wx`/`wz` are world coordinates (for stable variety). */
export function emitPlantModel(g: GeoBuilder, atlas: MeshAtlas, id: number, x: number, y: number, z: number, wx: number, wz: number,
  sky: number, lit: number, get: Get, tint: ArrayLike<number>): void {
  const h = cellHash(wx, y, wz);
  if (GROUND_COVER.has(id)) {
    if (id === B.MOSS_CARPET) {
      const r = atlas.rect('moss_block'), t = 1 / 16;
      quad(g, r, x, y, z, FLOOR(t), h & 3, sky, lit, WHITE);
      const rs = { ...r, v0: r.v1 - (r.v1 - r.v0) * t };
      const lo = 0.002, hi = 0.998;
      const sides: [number, number, Quad][] = [
        [1, 0, [[hi, 0, 1], [hi, 0, 0], [hi, t, 0], [hi, t, 1]]], [-1, 0, [[lo, 0, 0], [lo, 0, 1], [lo, t, 1], [lo, t, 0]]],
        [0, 1, [[0, 0, hi], [1, 0, hi], [1, t, hi], [0, t, hi]]], [0, -1, [[1, 0, lo], [0, 0, lo], [0, t, lo], [1, t, lo]]],
      ];
      for (const [dx, dz, c] of sides) { const n = get(x + dx, y, z + dz); if (n !== id && !OPAQUE_LUT[n]) quad(g, rs, x, y, z, c, 0, sky, lit, WHITE, 0.6); }
      return;
    }
    quad(g, atlas.rect(id === B.PINK_PETALS ? 'pink_petals' : 'leaf_litter'), x, y, z, FLOOR(0.02 + (h & 7) * 0.003), (h >> 3) & 3, sky, lit, WHITE);
    return;
  }
  if (CLINGING.has(id)) {
    const vine = id === B.VINES;
    const r = atlas.rect(vine ? 'vines' : 'glow_lichen');
    const glow = vine ? lit : Math.max(lit, 0.55);
    let n = 0;
    for (let d = 0; d < 6; d++) {
      if (vine && (d === 2 || d === 3)) continue;
      const [dx, dy, dz] = D6[d];
      if (!isSolid(get(x + dx, y + dy, z + dz))) continue;
      quad(g, r, x, y, z, WALL[d], vine ? 0 : (h >> (d * 2)) & 3, sky, glow, vine ? tint : WHITE, vine ? 0.85 : 1);
      n++;
    }
    if (!n) cross(g, r, x, y, z, 0, 1, 0.2, 0, 0, sky, glow, vine ? tint : WHITE, true); // trailing free from a branch
    return;
  }
  if (FLOATING.has(id)) {
    const y0 = -0.07 - (h & 3) * 0.004; // rests on the water sheet (8/9 high, a touch lower)
    quad(g, atlas.rect('lotus_pad'), x, y, z, FLOOR(y0), h & 3, sky, lit, WHITE, 1, true);
    if (id === B.LOTUS_FLOWER) cross(g, atlas.rect('lotus_bloom'), x, y, z, y0, y0 + 0.86, 0.18, 0, 0, sky, lit, WHITE, false);
    return;
  }
  if (id === B.LARGE_GRASS) {
    const dx = ((h & 15) / 15 - 0.5) * 0.3, dz = (((h >> 4) & 15) / 15 - 0.5) * 0.3;
    const top = 1.55 + ((h >> 8) & 3) * 0.12;
    cross(g, atlas.rect('large_grass'), x, y, z, 0, 0.9, 0.12, dx, dz, sky, lit, tint, false, false);
    cross(g, atlas.rect('large_grass_top'), x, y, z, 0.9, top, 0.12, dx, dz, sky, lit, tint, false);
    return;
  }
  // bamboo: a slim four-sided stalk with leafy sprigs on its last few segments
  const c = cellHash(wx, 0, wz); // the whole stalk leans off-centre together
  const ox = 0.5 + ((c & 7) - 3.5) / 32, oz = 0.5 + (((c >> 3) & 7) - 3.5) / 32;
  let up = 1;
  while (up < 6 && get(x, y + up, z) === B.BAMBOO) up++;
  const w = up <= 2 ? 1.5 / 16 : 2 / 16;
  const full = atlas.rect('bamboo_stalk');
  const du = (full.u1 - full.u0) / 16;
  const r: UVRect = { u0: full.u0 + du * 6, u1: full.u0 + du * 10, v0: full.v0, v1: full.v1 };
  const a = ox - w, b = ox + w, e = oz - w, f = oz + w;
  const own = get(x, y - 1, z) === B.BAMBOO ? 1 : 0;
  quad(g, r, x, y, z, [[b, 0, f], [b, 0, e], [b, 1, e], [b, 1, f]], 0, sky, lit, WHITE, 0.62);
  quad(g, r, x, y, z, [[a, 0, e], [a, 0, f], [a, 1, f], [a, 1, e]], 0, sky, lit, WHITE, 0.62);
  quad(g, r, x, y, z, [[a, 0, f], [b, 0, f], [b, 1, f], [a, 1, f]], 0, sky, lit, WHITE, 0.85);
  quad(g, r, x, y, z, [[b, 0, e], [a, 0, e], [a, 1, e], [b, 1, e]], 0, sky, lit, WHITE, 0.85);
  if (up === 1) quad(g, { ...r, v1: r.v0 + (r.v1 - r.v0) / 4 }, x, y, z, [[a, 1, f], [b, 1, f], [b, 1, e], [a, 1, e]], 0, sky, lit, WHITE);
  if (own && up <= 5 && (up <= 3 || (h & 1))) cross(g, atlas.rect('bamboo_sprig'), x, y, z, -0.1, 1, up <= 2 ? -0.1 : 0.02, ox - 0.5, oz - 0.5, sky, lit, WHITE, true);
}

export interface WidePart { b: Box; t: string[]; vOff?: number; glow?: boolean }
const S = 1 / 16;
const box = (a: number, b: number, c: number, d: number, e: number, f: number): Box => [a * S, b * S, c * S, d * S, e * S, f * S];
const all = (side: string, top = side): string[] => [side, side, top, top, side, side];

/** Box list of the new shaped blocks (lanterns), or null for the others. */
export function wideParts(id: number): WidePart[] | null {
  if (id === B.PAPER_LANTERN || id === B.BLUE_PAPER_LANTERN) {
    const side = id === B.PAPER_LANTERN ? 'paper_lantern' : 'blue_paper_lantern';
    return [
      { b: box(3, 4, 3, 13, 12, 13), t: all(side, 'paper_lantern_cap'), glow: true },
      { b: box(4, 3, 4, 12, 13, 12), t: all(side, 'paper_lantern_cap'), glow: true },
      { b: box(6, 13, 6, 10, 14, 10), t: all('paper_lantern_cap') },
      { b: box(6, 2, 6, 10, 3, 10), t: all('paper_lantern_cap') },
      { b: box(7.5, 14, 7.5, 8.5, 16, 8.5), t: all('paper_lantern_cap') },
      { b: box(7.5, 0, 7.5, 8.5, 2, 8.5), t: all(side) },
    ];
  }
  if (id === B.STONE_LANTERN) {
    return [
      { b: box(3, 0, 3, 13, 2, 13), t: all('andesite') },
      { b: box(5.5, 2, 5.5, 10.5, 7, 10.5), t: all('andesite') },
      { b: box(4, 7, 4, 12, 12, 12), t: all('stone_lantern_light', 'andesite'), glow: true },
      { b: box(2, 12, 2, 14, 14, 14), t: all('andesite') },
      { b: box(5, 14, 5, 11, 16, 11), t: all('andesite') },
    ];
  }
  return null;
}
