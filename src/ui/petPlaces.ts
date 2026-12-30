// Where a pet comes from: which set its card belongs to, its number there, and
// the little scene of blocks it stands in on the card. A scene is a floor cut out
// of its home, a few blocks around it and a painted sky, all in the game's tiles.

import type { Atlas } from '../engine/Textures';
import { m, type Msg } from '../i18n';
import { TINTED_TILES } from '../engine/Blocks';
import { Blocks, blockMesh, type SceneMesh } from './blockScene';

export type HomeId = 'meadow' | 'nether' | 'city' | 'ink' | 'clock' | 'giant';
export interface CardSet { name: Msg; has: readonly string[] }

/** The sets of the album. A card's number is its place in the list, so new ones go at the end. */
export const SETS: readonly CardSet[] = [
  { name: m('Overworld'), has: ['zombie', 'skeleton', 'spider', 'creeper', 'slime', 'phantom', 'cave_spider', 'gloomlure', 'husk', 'drowned', 'stray'] },
  { name: m('Nether'), has: ['cinderling', 'ashstalker', 'emberghast', 'magma_cube', 'blaze', 'piglin', 'zombified_piglin', 'hoglin', 'wither_skeleton', 'lampwick', 'shellcrab', 'ash_fox', 'hornstove', 'forge_guard', 'whale_calf'] },
  { name: m('The Rifts'), has: ['eaves_ray', 'ink_carp', 'cog_owl', 'fluffling'] },
];
const RIFT_HOMES: Record<string, { home: HomeId; name: Msg }> = {
  eaves_ray: { home: 'city', name: m('The Inverted City') },
  ink_carp: { home: 'ink', name: m('The Living Scroll') },
  cog_owl: { home: 'clock', name: m('The Stopped Clocktower') },
  fluffling: { home: 'giant', name: m("The Giant's Room") },
};

export interface Place { set: CardSet; n: number; home: HomeId; /** the name of the place itself */ name: Msg }
export function placeOf(species: string): Place {
  const set = SETS.find((s) => s.has.includes(species)) ?? SETS[0], rift = RIFT_HOMES[species];
  return { set, n: set.has.indexOf(species) + 1, home: rift?.home ?? (set === SETS[1] ? 'nether' : 'meadow'), name: rift?.name ?? set.name };
}

// --- the scenes ----------------------------------------------------------------------------

export interface Home {
  /** blocks in front of the sky; the pet's feet are at the middle of y = 0, the viewer looks along -z */
  build: (g: Blocks) => void;
  /** 64 x 50 pixels of sky */
  sky: (x: CanvasRenderingContext2D) => void;
  /** colour and strength of the light all round and of the sun, and where the sun stands */
  ambient: [string, number]; sun: [string, number]; from: [number, number, number];
  /** what the orb on the back stands on: top, side */
  stand: [string, string];
}
export const SKY_W = 64, SKY_H = 50;

type Sky = CanvasRenderingContext2D;
const p = (x: Sky, c: string, a: number, b: number, w = 1, h = 1): void => { x.fillStyle = c; x.fillRect(Math.round(a), Math.round(b), Math.round(w), Math.round(h)); };
/** Flat bands of colour, each a little uneven at its lower edge. */
function bands(x: Sky, list: [string, number][]): void {
  let y = 0;
  for (const [c, to] of list) {
    p(x, c, 0, y, SKY_W, SKY_H - y);
    if (y) for (let i = 0; i < SKY_W; i += 4) if ((i * 7 + y * 3) % 5 < 2) p(x, c, i, y - 1, 4, 1);
    y = to;
  }
}
function disc(x: Sky, c: string, cx: number, cy: number, r: number): void {
  for (let y = -r; y <= r; y++) { const w = Math.round(Math.sqrt(r * r + r * 0.6 - y * y)); if (w >= 0) p(x, c, cx - w, cy + y, w * 2 + 1, 1); }
}
/** A toothed wheel; `hole` shows what is behind its hub. */
function wheel(x: Sky, c: string, hole: string, cx: number, cy: number, r: number, turn = 0): void {
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + turn; p(x, c, cx + Math.cos(a) * (r + 1) - 1, cy + Math.sin(a) * (r + 1) - 1, 3, 3); }
  disc(x, c, cx, cy, r); disc(x, hole, cx, cy, r - 3);
  p(x, c, cx - r + 2, cy - 1, r * 2 - 3, 2); p(x, c, cx - 1, cy - r + 2, 2, r * 2 - 3); disc(x, c, cx, cy, 2);
}
/** Roofs of a far quarter; `up` = -1 hangs them from above. */
function roofs(x: Sky, c: string, lamp: string, base: number, up: 1 | -1, at: [number, number, number][]): void {
  const row = (a: number, h: number, w: number): void => p(x, c, a, up > 0 ? base - h : base + h - 1, w, 1);
  for (const [cx, w, h] of at) {
    for (let i = 0; i < h; i++) row(cx - w / 2, i, w);
    for (let i = 0; i < 4; i++) row(cx - w / 2 - 3 + i * 1.5, h + i, w + 6 - i * 3);
    row(cx - w / 2 - 4, h + 1, 1); row(cx + w / 2 + 3, h + 1, 1);
    p(x, lamp, cx - 1, up > 0 ? base - h + 2 : base + h - 4, 2, 2);
  }
}

export const HOMES: Record<HomeId, Home> = {
  meadow: {
    ambient: ['#dfeaff', 1.7], sun: ['#fff0cc', 2.3], from: [-3, 5, 4], stand: ['grass_top', 'grass_side'],
    sky: (x) => {
      bands(x, [['#7fb6e8', 14], ['#94c5ee', 24], ['#aed6f2', 50]]);
      for (const [a, b, w] of [[6, 7, 13], [10, 5, 7], [43, 11, 15], [47, 9, 8]]) { p(x, '#f4f9fd', a, b, w, 2); p(x, '#d3e6f5', a, b + 2, w, 1); }
      for (let i = 0; i < 16; i++) { const h = [9, 11, 12, 12, 10, 8, 7, 8, 11, 13, 14, 13, 11, 9, 8, 8][i]; p(x, '#86b2b4', i * 4, 38 - h, 4, 30); }
      for (let i = 0; i < 16; i++) { const h = [4, 3, 3, 5, 7, 8, 8, 6, 4, 3, 3, 5, 6, 8, 9, 7][i]; p(x, '#6fa277', i * 4, 38 - h, 4, 30); p(x, '#81b581', i * 4, 38 - h, 4, 1); }
    },
    build: (g) => {
      for (let x = -3; x <= 3; x++) for (let z = -3; z <= 0; z++) g.cube(x, z < -1 && x > 0 ? 0 : -1, z, 'grass_top', 'grass_side', 'dirt');
      for (const x of [1, 2, 3]) g.cube(x, -1, -2, 'dirt', 'dirt');
      g.cube(3, 1, -3, 'grass_top', 'grass_side', 'dirt');
      for (let y = 0; y < 3; y++) g.cube(-2, y, -2, 'log_top', 'log_side');
      for (const [x, y, z] of [[-3, 2, -2], [-3, 2, -1], [-2, 2, -1], [-3, 3, -2], [-2, 3, -2], [-1, 3, -2], [-2, 3, -1], [-3, 1, -3]]) g.cube(x, y, z, 'leaves', 'leaves');
      for (const [t, x, z] of [['tall_grass', -1.55, -0.6], ['poppy', -1.35, 0.25], ['dandelion', 1.45, 0.2], ['tall_grass', 1.75, -0.5], ['cornflower', 1, -0.95], ['oxeye_daisy', -0.8, -1.4]] as const) g.cross(x, 0, z, t);
      g.cross(1.4, 1, -2.2, 'tall_grass'); g.cross(2.2, 1, -2, 'poppy');
    },
  },
  nether: {
    ambient: ['#ffb08a', 1.5], sun: ['#ff9a50', 2.4], from: [-2, 3, 5], stand: ['crimson_nylium_top', 'crimson_nylium_side'],
    sky: (x) => {
      bands(x, [['#3a0f12', 12], ['#571714', 24], ['#7c2416', 34], ['#b23c18', 50]]);
      for (const [a, w, h] of [[3, 6, 17], [14, 4, 9], [29, 5, 13], [41, 8, 20], [55, 4, 11]]) { p(x, '#2a0b0f', a, 0, w, h); p(x, '#2a0b0f', a + 1, h, w - 2, 3); }
      p(x, '#f07a22', 0, 39, SKY_W, 11); for (let i = 0; i < SKY_W; i += 5) p(x, '#ffc04a', i + (i % 3), 40 + (i * 7) % 6, 3, 1);
    },
    build: (g) => {
      for (let x = -3; x <= 3; x++) for (let z = -3; z <= 0; z++) g.cube(x, -1, z, 'crimson_nylium_top', 'crimson_nylium_side', 'netherrack');
      for (const [x, y, z] of [[-3, 0, -2], [-3, 1, -2], [-2, 0, -3], [3, 0, -3]]) g.cube(x, y, z, 'blackstone', 'blackstone');
      for (let y = 0; y < 3; y++) g.cube(2, y, -2, 'hearthwood_top', 'hearthwood', undefined, 0.45);
      g.cube(-3, 2, -2, 'shroomlight', 'shroomlight', undefined, 0.8);
      g.cross(1.5, 0, 0.1, 'embergrass', 0.4); g.cross(-1.5, 0, -0.3, 'crimson_roots');
    },
  },
  city: {
    ambient: ['#dcdcf6', 1.9], sun: ['#ffd8b0', 2.4], from: [-1.6, 3, 5], stand: ['roof_tiles', 'roof_tiles'],
    sky: (x) => {
      bands(x, [['#33214a', 8], ['#57294f', 14], ['#8c3a48', 19], ['#c9583a', 32], ['#8c3a48', 36], ['#57294f', 42], ['#33214a', 50]]);
      disc(x, '#ffb45a', 38, 25, 6); disc(x, '#ffd98a', 38, 25, 4); p(x, '#c9583a', 30, 23, 11, 1); p(x, '#c9583a', 35, 27, 12, 1);
      const far: [number, number, number][] = [[7, 10, 4], [24, 8, 3], [52, 12, 4]], near: [number, number, number][] = [[15, 9, 4], [61, 8, 3], [43, 8, 2]];
      for (const up of [1, -1] as const) { const b = up > 0 ? 50 : 0; roofs(x, '#4b2340', '#ffb45a', b, up, far.map(([a, w, h]) => [a, w, h + 6])); roofs(x, '#2a1732', '#ffd070', b, up, near); }
    },
    build: (g) => {
      // two roofs with the open air between them: one below, one hanging head down
      const top = 2.72;
      for (let x = -3; x <= 3; x++) {
        for (const [y, z0, d] of [[-0.95, -2.6, 3.4], [-0.62, -2.2, 2.4], [-0.29, -1.8, 1.4]] as const) for (let z = z0; z < z0 + d - 0.01; z += 1) {
          const l = Math.min(1, z0 + d - z);
          g.box(x, y, z, 1, 0.33, l, 'roof_tiles', 'roof_tiles');
          g.box(x, top - y - 0.33, z, 1, 0.33, l, 'roof_tiles', 'roof_tiles');
        }
        // the ridge, a lacquered beam
        g.box(x, 0.04, -1.3, 1, 0.12, 0.3, 'ink_lacquer', 'ink_lacquer');
        g.box(x, top - 0.16, -1.3, 1, 0.12, 0.3, 'ink_lacquer', 'ink_lacquer');
      }
      for (const [x, y, z] of [[-1.7, 1.5, -0.35], [1.35, 1.85, -0.6]]) { g.box(x + 0.23, y + 0.54, z + 0.23, 0.05, 1, 0.05, 'black_wool', 'black_wool'); g.lamp(x, y, z, 'paper_lantern', 'paper_lantern_cap'); }
    },
  },
  ink: {
    ambient: ['#fff8ea', 2.2], sun: ['#ffffff', 1.5], from: [-2, 5, 4], stand: ['ink_earth_top', 'ink_earth'],
    sky: (x) => {
      p(x, '#efe8d6', 0, 0, SKY_W, SKY_H); disc(x, '#d4614a', 48, 11, 5);
      const hills = (c: string, base: number, hs: number[]): void => hs.forEach((h, i) => p(x, c, i * 4, base - h, 4, 50));
      hills('#d3cfc3', 34, [6, 9, 14, 19, 21, 17, 11, 7, 5, 8, 12, 15, 13, 9, 6, 4]);
      hills('#a9aba6', 40, [3, 4, 6, 8, 7, 5, 9, 14, 17, 15, 9, 6, 5, 9, 12, 10]);
      hills('#777d80', 46, [9, 7, 5, 4, 5, 7, 6, 4, 3, 4, 6, 8, 11, 12, 9, 7]);
      p(x, '#efe8d6', 5, 30, 20, 2); p(x, '#efe8d6', 32, 35, 22, 2);
    },
    build: (g) => {
      for (let x = -3; x <= 3; x++) for (let z = -3; z <= 0; z++) g.cube(x, -1, z, 'ink_earth_top', 'ink_earth', 'ink_rock');
      for (const [x, y, z] of [[2, 0, -3], [3, 0, -3], [3, 1, -3], [3, 0, -2]]) g.cube(x, y, z, 'ink_rock_top', 'ink_rock');
      for (const [x, z, n] of [[-3, -2, 4], [-2, -3, 4]]) for (let y = 0; y < n; y++) g.box(x + 0.3, y, z + 0.3, 0.4, 1, 0.4, 'ink_bamboo_top', 'ink_bamboo');
      for (const [x, y, z] of [[-3, 3, -2], [-2, 3, -2], [-2, 2, -3]]) g.cube(x, y, z, 'ink_blossom', 'ink_blossom');
      g.cross(1.5, 0, 0.1, 'ink_vine');
    },
  },
  clock: {
    ambient: ['#ffe2b8', 1.6], sun: ['#ffe0a8', 2.5], from: [-3, 4, 5], stand: ['ct_brass', 'ct_brass'],
    sky: (x) => {
      p(x, '#2c2230', 0, 0, SKY_W, SKY_H);
      for (let y = 0; y < SKY_H; y += 5) for (let a = (y / 5) % 2 ? -4 : 0; a < SKY_W; a += 9) p(x, (a * 3 + y) % 4 < 2 ? '#352a37' : '#312634', a, y, 8, 4);
      // the great face, lit from behind
      disc(x, '#8a6228', 38, 21, 19); disc(x, '#d8a848', 38, 21, 18); disc(x, '#c98f42', 38, 21, 16); disc(x, '#dcab58', 38, 21, 12); disc(x, '#e8c274', 38, 21, 7);
      for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; p(x, '#5a3c22', 38 + Math.cos(a) * 13.6 - 0.5, 21 + Math.sin(a) * 13.6 - 0.5, i % 3 ? 1 : 2, i % 3 ? 1 : 2); }
      for (let i = 0; i < 10; i++) p(x, '#3a2a30', 38 + i * 0.75, 21 - i * 0.8, 2, 2);
      p(x, '#3a2a30', 38, 9, 2, 13); disc(x, '#8a6228', 38, 21, 2);
      wheel(x, '#7a5a2c', '#2c2230', 7, 13, 10, 0.2); wheel(x, '#5c4630', '#2c2230', 13, 33, 7, 0.1); wheel(x, '#6a4e2c', '#2c2230', 62, 40, 8, 0.3);
    },
    build: (g) => {
      for (let x = -3; x <= 3; x++) for (let z = -3; z <= 0; z++) g.cube(x, -1, z, 'ct_floor', 'ct_floor_side', 'ct_brick');
      for (let y = 0; y < 4; y++) g.cube(-3, y, -2, 'ct_brass', 'ct_pipes');
      g.cube(-2, 0, -2, 'ct_brass', 'ct_brass'); g.cube(3, 0, -2, 'ct_case_top', 'ct_case'); g.cube(3, 1, -2, 'ct_case_top', 'ct_case');
      g.cube(2, 0, -2, 'ct_lamp', 'ct_lamp', undefined, 0.75);
      g.box(-1.6, 0, 0, 0.3, 0.45, 0.3, 'ct_candle_top', 'ct_candle', 0.6);
    },
  },
  giant: {
    ambient: ['#b8c4f0', 1.7], sun: ['#ffe0b0', 2.2], from: [3, 4, 5], stand: ['planks', 'planks'],
    sky: (x) => {
      p(x, '#232a48', 0, 0, SKY_W, SKY_H);
      p(x, '#4a3a34', 21, 3, 34, 31); p(x, '#7fa0d8', 23, 5, 30, 27); p(x, '#a9c4ea', 23, 24, 30, 8); disc(x, '#f6f0d4', 44, 12, 4);
      p(x, '#4a3a34', 37, 5, 2, 27); p(x, '#4a3a34', 23, 17, 30, 2); p(x, '#5c4a40', 18, 34, 40, 3);
      for (const [a, c, h] of [[0, '#8a3a38', 24], [5, '#3f6a58', 29], [10, '#b0863c', 21]] as const) { p(x, c, a, 50 - h - 8, 5, 50); p(x, '#f0e2c0', a + 1, 50 - h - 4, 3, 2); }
      p(x, '#3a2c2c', 0, 42, SKY_W, 8);
    },
    build: (g) => {
      for (let x = -3; x <= 3; x++) for (let z = -3; z <= 0; z++) g.cube(x, -1, z, 'planks', 'planks');
      for (const [x, y, z, t] of [[2, 0, -2, 'red_wool'], [3, 0, -2, 'yellow_wool'], [2, 1, -2, 'blue_wool'], [-3, 0, -2, 'lime_wool']] as const) g.cube(x, y, z, t, t);
      for (let i = 0; i < 4; i++) g.box(-2.6 + i * 0.75, 0, -2.6, 0.75, 0.42, 0.42, 'yellow_terracotta', 'yellow_terracotta');
      g.box(0.4, 0.06, -2.55, 0.4, 0.3, 0.3, 'maple_planks', 'maple_planks');
      g.box(1.3, 0, -0.3, 0.5, 0.14, 0.5, 'gold_block', 'gold_block');
    },
  },
};

/** The scene of a place, or only the block its orb stands on. */
export function homeBlocks(atlas: Atlas, id: HomeId, orb = false): SceneMesh {
  const h = HOMES[id], g = new Blocks();
  if (orb) g.cube(-0.5, -1, -0.5, h.stand[0], h.stand[1]); else h.build(g);
  return blockMesh(atlas, g, TINTED_TILES);
}
