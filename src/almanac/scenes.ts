// The places of the book as little pieces of land, built from the game's own
// blocks: a floor plan or two each, and what stands on them.

import { registryId } from '../engine/Blocks';
import type { Atlas } from '../engine/Textures';
import { draw, fromBlocks, type Cube } from './render';

type Out = [number, number, number, number, (number | 'x')?][];
interface Pen {
  /** one block, or a box of them */
  b(name: string, x: number, y: number, z: number, x1?: number, y1?: number, z1?: number): void;
  /** a plant */ p(name: string, x: number, y: number, z: number): void;
  /** a low block of this height */ low(name: string, h: number, x: number, y: number, z: number, x1?: number, z1?: number): void;
  /** round ground: a disc with an uneven rim */ disc(name: string, y: number, r: number, cx?: number, cz?: number, cut?: number): void;
}
interface Scene { yaw?: number; pitch?: number; make(s: Pen): void }

/** a small house: floor plan w x d, walls h, a stepped roof */
const house = (s: Pen, x: number, y: number, z: number, w: number, d: number, h: number, wall: string, roof: string, up = 1): void => {
  for (let k = 0; k < h; k++) for (let i = 0; i < w; i++) for (let j = 0; j < d; j++) if (i === 0 || j === 0 || i === w - 1 || j === d - 1) s.b(k === 1 && (i === 1 || j === 1) ? 'paper_lantern' : wall, x + i, y + k * up, z + j);
  for (let k = 0; k <= (Math.min(w, d) >> 1); k++) s.b(roof, x - 1 + k, y + (h + k) * up, z - 1 + k, x + w - k, y + (h + k) * up, z + d - k);
};

export const SCENES: Record<string, Scene> = {
  'rift:city': { yaw: 0.6, pitch: 0.12, make: (s) => {
    s.b('stone_bricks', 0, 0, 0, 12, 0, 5); s.b('smooth_stone', 0, 0, 3, 12, 0, 4); house(s, 1, 1, 0, 3, 3, 2, 'oak_planks', 'roof_tiles'); house(s, 8, 1, 0, 4, 3, 3, 'white_wool', 'roof_tiles');
    s.b('stone_bricks', 0, 13, 0, 12, 13, 5); house(s, 5, 12, 0, 4, 3, 3, 'oak_planks', 'celadon_tiles', -1); house(s, 0, 12, 0, 3, 3, 2, 'white_wool', 'roof_tiles', -1); s.b('paper_lantern', 11, 11, 4, 11, 12, 4); s.b('paper_lantern', 5, 1, 4); } },
  'rift:ink': { yaw: 0.5, pitch: 0.25, make: (s) => {
    s.b('ink_paper', 0, 0, 0, 14, 0, 5); s.b('ink_paper', 0, 1, 0, 14, 8, 0); for (const [x, h] of [[2, 5], [3, 6], [4, 4], [9, 3], [10, 5], [11, 6], [12, 3]]) s.b('ink_slate', x, 1, 1, x, h, 1);
    s.b('ink_cloud', 5, 6, 1, 8, 6, 1); s.b('ink_plank', 5, 2, 3, 9, 2, 4); s.b('ink_post', 4, 1, 3, 4, 2, 4); s.b('ink_post', 10, 1, 3, 10, 2, 4); s.b('ink_bamboo', 1, 1, 4, 1, 4, 4); s.b('ink_bamboo', 2, 1, 2, 2, 5, 2); s.b('ink_blossom', 12, 3, 3, 13, 4, 4); s.b('ink_pine', 12, 1, 3, 12, 2, 3); s.b('ink_lantern', 7, 1, 1); } },
  'rift:clock': { yaw: 0.7, pitch: 0.3, make: (s) => {
    for (let y = 0; y < 11; y++) for (let a = 0; a < 40; a++) { const x = Math.round(5 + Math.cos(a / 40 * 6.283) * 3.4), z = Math.round(5 + Math.sin(a / 40 * 6.283) * 3.4); s.b(y === 0 || y === 6 ? 'riveted_iron' : y === 10 ? 'brass_plate' : (a * 7 + y * 3) % 11 === 0 ? 'tarnished_brass' : 'clocktower_bricks', x, y, z); }
    s.b('dial_stone', 4, 7, 8, 6, 9, 8); s.b('brass_plate', 5, 8, 9); s.b('brass_plate', 5, 9, 9); s.b('brass_plate', 6, 8, 9); s.b('roof_tiles', 3, 11, 3, 7, 11, 7); s.b('roof_tiles', 4, 12, 4, 6, 12, 6); s.b('brass_plate', 5, 13, 5);
    s.disc('lava', -1, 7, 5, 5); s.b('cinderstone', 0, 0, 8, 1, 0, 9); } },
  'rift:giant': { yaw: 0.65, pitch: 0.42, make: (s) => {
    s.b('giant_wood', 0, 0, 0, 13, 0, 8); s.b('red_wool', 3, 1, 2, 13, 1, 8); s.b('blue_wool', 5, 1, 4, 13, 1, 6); s.b('red_wool', 7, 1, 5, 11, 1, 5);
    s.b('giant_paper', 0, 1, 0, 13, 7, 0); s.b('giant_wood', 0, 1, 1, 13, 1, 1); s.b('yellow_wool', 5, 2, 3, 6, 3, 4); s.b('lime_wool', 7, 2, 3, 8, 3, 4); s.b('blue_wool', 6, 4, 3, 7, 5, 4); s.b('giant_tin', 11, 2, 6, 12, 3, 7); } },
  'rift:patch': { yaw: 0.7, pitch: 0.45, make: (s) => {
    for (let x = 0; x < 9; x++) for (let z = 0; z < 7; z++) if ((x * 5 + z * 3) % 7 !== 0 || x < 5) s.b(x < 5 ? 'grass_block' : x < 7 ? 'dirt' : 'white_wool', x, 0, z);
    s.b('oak_log', 1, 1, 1, 1, 3, 1); s.b('oak_leaves', 0, 4, 0, 2, 5, 2); s.b('oak_planks', 3, 1, 3, 5, 1, 5); s.b('oak_planks', 3, 2, 3, 3, 2, 5); s.b('oak_planks', 4, 2, 3); s.b('red_wool', 7, 3, 2); s.b('yellow_wool', 8, 5, 4); s.b('blue_wool', 6, 4, 6); } },

  'nether:glass': { yaw: 0.5, pitch: 0.24, make: (s) => { // the coil, side on, and rings over the floor before it
    for (let x = -8; x <= 8; x++) for (let z = -3; z <= 7; z++) if (Math.hypot(x, z - 1) < 8.4) { const r = Math.round(Math.hypot(x + 1, z - 4)); s.b(r === 2 || r === 5 ? 'ear_shell_rib' : 'listening_glass', x, 0, z); }
    for (let h = 0; h <= 12; h++) for (let u = -6; u <= 6; u++) {
      const q = Math.hypot(u, h - 6), t = ((Math.atan2(h - 6, u) + 17.1) % 6.283) / 6.283, w = (6.2 - q) / 2.45 - t * 0.95;
      if (q < 6.4 - t * 1.9) s.b(q < 0.8 || Math.abs(w - Math.floor(w) - 0.42) < 0.21 ? 'ear_line' : 'ear_shell', u, h + 1, -2);
    }
    for (const [x, z, h, n] of [[-6, 2, 3, 1], [6, 1, 5, 3], [5, 3, 2, 0]]) s.b(`singing_glass_${n}`, x, 1, z, x, h, z); } },
  'nether:hearth': { make: (s) => {
    s.disc('hearth_soil', 0, 6); s.disc('cinderstone', -1, 5);
    // two sacs on their twigs, and a mouth in the ground
    for (const [x, z, h, r] of [[-3, -2, 4, 2], [2, 1, 6, 2]]) {
      for (let y = 0; y < 5; y++) for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) { const w = [1.6, 2.3, 2.3, 2, 1.2][y], q = Math.hypot(i, j); if (q <= w && (q > w - 1.1 || y === 4)) s.b(i === 0 || j === 0 || y === 4 ? 'sac_rib' : 'breath_sac', x + i, h + y, z + j); }
      s.b('breathwood', x, h + 5, z, x, 12, z);
    }
    s.b('hearth_vent', -3, 0, -2); for (const [x, z] of [[-4, -2], [-2, -2], [-3, -1], [-3, -3]]) s.b('sac_rib', x, 1, z);
    for (const [x, z] of [[-4, 3], [0, 1], [4, 0], [-1, 4]]) s.p('embergrass', x, 1, z); } },
  'nether:glowmoss': { make: (s) => {
    s.disc('lava_crust', 0, 6.4); s.disc('glowmoss', 0, 4.2, -2, -1); s.disc('lava', -1, 6.4); s.b('glowmoss', 4, 0, 3, 5, 0, 4);
    for (const [x, z, h] of [[-3, -2, 5], [0, -3, 3]]) { s.b('giant_bone', x, 1, z, x, h, z); s.disc('glowmoss', h + 1, 2.4, x, z); }
    for (const [x, z] of [[-4, 1], [-1, 1], [1, -1], [4, 3]]) s.p('glowcap', x, 1, z); } },
  'nether:bone': { yaw: 0.95, pitch: 0.3, make: (s) => {
    s.b('ash_soil', -7, 0, -3, 7, 0, 3); for (let x = -6; x <= 5; x++) s.b('giant_bone', x, 6 + Math.round(1.4 * Math.sin((x + 6) / 11 * 3.14)), 0);
    for (const x of [-6, -3, 0, 3]) for (const q of [-1, 1]) { s.b('giant_bone', x, 6, q); s.b('giant_bone', x, 5, q * 2, x, 6, q * 2); s.b('giant_bone', x, 1, q * 3, x, 4, q * 3); }
    s.b('giant_bone', 5, 2, -1, 8, 5, 1); s.b('giant_bone', 6, 1, -1, 8, 1, 1); s.b('singing_glass_1', -2, 3, 0, -1, 4, 0); } },
  'nether:upflow': { yaw: 0.45, pitch: 0.16, make: (s) => { // a black cliff, the fire forking up it from a gutter
    for (let x = -7; x <= 7; x++) s.b('column_rock', x, 0, -3, x, 11 - Math.round(Math.abs(x) * 0.45 + (x & 1)), -1);
    for (const [x0, y0, x1, y1] of [[0, 0, 0, 4], [1, 3, 1, 7], [0, 6, 0, 10], [-1, 4, -1, 5], [-2, 5, -2, 7], [-3, 7, -3, 9], [-4, 6, -5, 6], [2, 6, 3, 6], [4, 6, 4, 8], [5, 8, 5, 8], [2, 3, 3, 3], [4, 3, 4, 4]]) s.b('fire_vein', x0, y0, -1, x1, y1, -1);
    s.b('column_rock', -1, 0, 0, 1, 0, 5); s.b('fire_vein', 0, 0, 0, 0, 0, 5); s.b('lava', -7, -1, 3, 7, -1, 7); } },

  'echo:city': { yaw: 0.6, pitch: -0.12, make: (s) => {
    s.disc('grass_block', 9, 6); s.disc('stone', 10, 4.6); s.disc('stone', 11, 3); house(s, -3, 8, -1, 3, 3, 2, 'oak_planks', 'roof_tiles', -1); house(s, 1, 8, -2, 3, 3, 3, 'white_wool', 'celadon_tiles', -1); s.b('paper_lantern', 0, 7, 3, 0, 8, 3); s.b('oak_leaves', -5, 6, 1, -4, 7, 2); s.b('oak_log', -4, 8, 1); } },
  'echo:ink': { yaw: 0.65, pitch: 0.35, make: (s) => {
    s.disc('grass_block', 0, 6); s.disc('black_wool', 0, 2.3, 1, 1); s.b('ink_post', -5, 1, 1, -5, 2, 1); s.b('ink_blossom', -6, 3, 0, -4, 4, 2); s.p('wild_rice', 4, 1, -1); s.p('wild_rice', 3, 1, -3); s.p('short_grass', -2, 1, 3);
    s.b('white_wool', 1, 8, -2, 1, 8, 2); s.b('white_wool', 2, 8, 0, 4, 9, 0); s.b('black_wool', 5, 9, 0); s.b('white_wool', 0, 8, 0, -2, 9, 0); s.b('black_wool', -3, 9, 0); s.b('red_wool', 1, 9, 3); s.b('black_wool', 1, 8, -3); } },
  'echo:clock': { yaw: 0.7, pitch: 0.35, make: (s) => {
    s.disc('mossy_stone_bricks', 0, 6); for (const [x, z, h] of [[-4, -3, 7], [0, -5, 7], [4, -3, 7], [-5, 1, 3], [4, 2, 2]]) s.b(h < 5 ? 'cracked_stone_bricks' : 'stone_bricks', x, 1, z, x, h, z);
    s.b('chiseled_stone_bricks', -4, 8, -4, 4, 8, -3); s.b('gold_block', -1, 6, -4, 1, 7, -4); s.b('gold_block', -2, 5, -4, 2, 5, -4); s.b('stone_lantern', -2, 1, 1); s.b('stone_lantern', 2, 1, 0); } },
  'echo:giant': { yaw: 0.6, pitch: 0.4, make: (s) => {
    s.disc('grass_block', 0, 6.4); for (let y = 1; y < 6; y++) for (let a = 0; a < 40; a++) { const r = 2 + y * 0.32, x = Math.round(-1 + Math.cos(a / 40 * 6.283) * r), z = Math.round(-1 + Math.sin(a / 40 * 6.283) * r); s.b(y === 4 ? 'blue_wool' : 'quartz_block', x, y, z); }
    s.b('quartz_block', 3, 4, -1, 4, 4, -1); s.b('quartz_block', 5, 2, -1, 5, 4, -1); s.b('quartz_block', 3, 2, -1, 4, 2, -1); s.b('spruce_log', -1, 1, 2); s.low('red_wool', 0.4, 2, 1, 4, 3, 5); s.b('iron_block', -5, 1, 3); s.p('oxeye_daisy', 4, 1, 2); s.p('dandelion', -3, 1, 4); } },

  'pair:flip+rewind': { yaw: 0.6, pitch: 0.24, make: (s) => { s.disc('stone', 0, 6); s.disc('smooth_stone', 1, 6); s.disc('cobblestone', 1, 4); s.disc('stone', 1, 2.4); s.b('gold_block', 0, 9, 0, 0, 10, 0); s.low('gold_block', 0.3, 0, 7, 0); s.low('gold_block', 0.2, 0, 5, 0); s.b('red_wool', 0, 2, 0, 0, 3, 0); for (const [x, z] of [[-4, 1], [3, 3], [2, -4]]) s.b('cobblestone', x, 2, z); } },
  'pair:flip+brush': { yaw: 0.6, pitch: 0.2, make: (s) => { s.disc('grass_block', 0, 6); s.b('black_wool', -5, 7, 0, 5, 7, 1); s.b('red_wool', 1, 5, 0, 1, 6, 0); s.p('poppy', -3, 1, 3); s.p('short_grass', 3, 1, 3); s.p('short_grass', -2, 1, 4); } },
  'pair:flip+shrink': { yaw: 0.6, pitch: -0.1, make: (s) => { s.disc('grass_block', 9, 6); s.disc('dirt', 8, 5.6); s.disc('stone', 7, 4.6, 0, 0, 1); s.disc('stone', 6, 3, 0, 0, 1); s.b('red_wool', 0, 2, 1); s.b('oak_log', -2, 10, 0, -2, 12, 0); s.b('oak_leaves', -3, 13, -1, -1, 14, 1); } },
  'pair:brush+rewind': { yaw: 0.6, pitch: 0.42, make: (s) => { s.disc('grass_block', 0, 7); for (let i = 0; i < 26; i++) { const a = i / 26 * 6.0 + 0.4, x = Math.round(Math.cos(a) * 4.6), z = Math.round(Math.sin(a) * 4.6); if (i < 9) s.b('black_wool', x, 1, z, x, i < 6 ? 2 : 1, z); else s.low('black_wool', 0.12, x, 1, z); } s.b('green_wool', -1, 1, 0, -1, 2, 0); s.b('green_wool', 1, 1, 1, 1, 2, 1); s.b('green_wool', 0, 1, -2, 0, 2, -2); s.b('red_wool', 4, 1, 3, 4, 2, 3); s.p('short_grass', -5, 1, 3); s.p('poppy', 1, 1, 6); } },
  'pair:brush+shrink': { yaw: 0.5, pitch: 0.3, make: (s) => { s.b('red_terracotta', -9, 0, -2, -6, 6, 2); s.b('red_terracotta', 7, 0, -2, 10, 6, 2); s.b('orange_wool', -9, 4, -2, -6, 4, 2); s.b('orange_wool', 7, 4, -2, 10, 4, 2); s.b('red_sand', -9, 0, -2, 10, 0, 2); s.low('black_wool', 0.25, -5, 6, 0, 6, 0); s.b('red_wool', 0, 7, 0); } },
  'pair:shrink+rewind': { yaw: 0.7, pitch: 0.35, make: (s) => { s.b('mossy_stone_bricks', 0, 0, 0, 10, 0, 5); s.b('stone_bricks', 0, 1, 0, 10, 5, 0); s.b('cracked_stone_bricks', 0, 1, 1, 0, 4, 4); s.b('chiseled_stone_bricks', 3, 3, 0); s.b('chiseled_stone_bricks', 7, 2, 0); s.b('piston', 3, 1, 1); s.b('oak_planks', 3, 3, 2, 3, 3, 4); s.b('oak_planks', 7, 2, 1, 7, 2, 3); s.b('red_wool', 5, 1, 3); } },
};

export function scene(id: string, atlas: Atlas, w: number, h: number): HTMLCanvasElement | null {
  const sc = SCENES[id];
  if (!sc) return null;
  const all = new Map<string, Out[number]>(), put = (x: number, y: number, z: number, name: string, how?: number | 'x'): void => { const b = registryId(name, -1); if (b > 0) all.set(`${x},${y},${z}`, [x, y, z, b, how]); };
  sc.make({
    b: (n, x, y, z, x1 = x, y1 = y, z1 = z) => { for (let c = Math.min(z, z1); c <= Math.max(z, z1); c++) for (let b = Math.min(y, y1); b <= Math.max(y, y1); b++) for (let a = Math.min(x, x1); a <= Math.max(x, x1); a++) put(a, b, c, n); },
    p: (n, x, y, z) => put(x, y, z, n, 'x'),
    low: (n, k, x, y, z, x1 = x, z1 = z) => { for (let c = z; c <= z1; c++) for (let a = x; a <= x1; a++) put(a, y, c, n, k); },
    disc: (n, y, r, cx = 0, cz = 0, cut = 0) => { for (let z = -8; z <= 8; z++) for (let x = -8; x <= 8; x++) if (Math.hypot(x, z) + ((x * 7 + z * 13 + y * 5) & 3) * 0.22 <= r && !(cut && ((x * 3 + z * 5) & 7) === 3)) put(Math.round(cx + x), y, Math.round(cz + z), n); },
  });
  return draw(fromBlocks([...all.values()] as Cube[], atlas), { w, h, yaw: sc.yaw ?? 0.65, pitch: sc.pitch ?? 0.42, rim: 2 });
}
