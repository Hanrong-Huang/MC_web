// Where the portraits of the ordinary creatures are taken (and those of three of
// the rifts'): a piece of the country each of them lives in. Shared by the kind
// of place: open land, caves, the Nether.

import { dice, type Ctx, type Setting, type Vox } from './booth';
import { beams, edge, glow, id, mist, motes, range, wash } from './paint';

const { sin, PI, min, abs, floor, hypot } = Math;

/** one of these, some more often than others */
const some = (r: () => number, list: (string | number)[]): number => { let k = r(); for (let i = 0; i < list.length; i += 2) if ((k -= list[i + 1] as number) < 0) return id(list[i] as string); return id(list[0] as string); };
/** Uneven ground, flat in the middle where the creature stands and rising toward the back. */
function land(v: Vox, seed: number, top: (string | number)[], under: string, rise = 1): (x: number, z: number) => number {
  const hi = (x: number, z: number): number => (abs(x + z * 0.12) < 2.7 && z > -4 ? 0 : floor((sin(x * 0.8 + seed) + sin(z * 0.9 + seed * 2) + 1.2) * 0.55 * rise + max0(-z - 5) * 0.32 * rise + max0(abs(x) - 4) * 0.28 * rise));
  const r = dice(seed);
  for (let x = -10; x <= 10; x++) for (let z = -13; z <= 3; z++) { const h = hi(x, z); v.fill(x, h - 3, z, x, h - 2, z, id(under)).put(x, h - 1, z, some(r, top)); }
  return hi;
}
const max0 = (n: number): number => (n > 0 ? n : 0);
/** Things strewn over it. */
const strew = (v: Vox, hi: (x: number, z: number) => number, list: [number, number, string][]): void => { for (const [x, z, n] of list) v.put(x, hi(x, z), z, id(n)); };
function tree(v: Vox, x: number, y: number, z: number, h: number, log: string, leaf: string, w = 2, tall = 3): void {
  for (let j = 0; j < tall; j++) for (let i = -w; i <= w; i++) for (let k = -w; k <= w; k++) if (hypot(i, k) < w + 0.7 - (j === tall - 1 ? 1 : 0) && !(abs(i) === w && abs(k) === w)) v.put(x + i, y + h - 1 + j, z + k, id(leaf));
  v.fill(x, y, z, x, y + h, z, id(log));
}
const fir = (v: Vox, x: number, y: number, z: number, h: number, snow = false): void => {
  for (let j = 2; j <= h; j++) { const w = j === h ? 0 : ((h - j) % 2 ? 2 : 1); for (let i = -w; i <= w; i++) for (let k = -w; k <= w; k++) if (abs(i) + abs(k) <= w + 0.5) { v.put(x + i, y + j, z + k, id('spruce_leaves')); if (snow && !v.get(x + i, y + j + 1, z + k)) v.put(x + i, y + j + 1, z + k, id('snow_block')); } }
  v.fill(x, y, z, x, y + h - 1, z, id('spruce_log'));
};
const disc = (c: Ctx, x: number, y: number, r: number, col: string): void => { c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, PI * 2); c.fill(); };
const moon = (c: Ctx, w: number, h: number, x: number, y: number, r: number, col = '#eef2ff', halo = '180,200,255'): void => { glow(c, w * x, h * y, w * r * 3.4, halo, 0.6); disc(c, w * x, h * y, w * r, col); c.globalAlpha = 0.16; for (const [a, b, q] of [[-0.35, -0.2, 0.22], [0.25, 0.3, 0.3], [0.1, -0.45, 0.14]]) disc(c, w * (x + a * r), h * y + b * r * w, w * r * q, '#5a6890'); c.globalAlpha = 1; };
const stars = (c: Ctx, w: number, h: number, seed: number, n: number, to: number): void => motes(c, w, h, seed, n, '225,232,255', 0, to);
const embers = (c: Ctx, w: number, h: number, seed: number, n = 60, col = '255,150,60'): void => motes(c, w, h, seed, n, col, 0.02, 0.86, 1);
/** hanging flat clouds, as the game has them */
const clouds = (c: Ctx, w: number, h: number, seed: number, y0: number, y1: number, n: number, col: string, a: number): void => { const r = dice(seed), u = w / 25; for (let i = 0; i < n; i++) { const x = floor(r() * 28 - 3) * u, y = (y0 + r() * (y1 - y0)) * h, l = 4 + floor(r() * 7); c.fillStyle = `rgba(${col},${a})`; c.fillRect(x, y, l * u, u * 0.8); c.fillRect(x + u, y - u * 0.6, (l - 2) * u, u * 0.6); } };

const EYE: Pick<Setting, 'eye' | 'at' | 'fov'> = { eye: [-0.7, 2.1, 8.6], at: [0, 1.7, -1], fov: 40 };
/** The light of a night with a moon on the left. */
const NIGHT: Pick<Setting, 'up' | 'down' | 'amb' | 'key' | 'rim'> = { up: 0x5a78b8, down: 0x202a30, amb: 0.5, key: { dir: [-0.7, 1.1, 0.6], col: 0xa8c0ff, k: 0.95 }, rim: { dir: [0.9, 1, -1.3], col: 0xc0d4ff, k: 1.9 } };
const HELL = (up: number, key: number, rim: number): Pick<Setting, 'up' | 'down' | 'amb' | 'key' | 'rim'> => ({ up, down: 0x5a2010, amb: 0.5, key: { dir: [-0.7, 0.9, 0.8], col: key, k: 0.95 }, rim: { dir: [0.9, 0.7, -1.2], col: rim, k: 2.1 } });

const fortress = (v: Vox): void => {
  const B = id('nether_bricks');
  v.fill(-3, -3, -13, 3, -1, 3, B);
  for (let z = -12; z <= 2; z += 2) for (const x of [-4, 4]) v.fill(x, -3, z, x, z % 4 === 0 ? 1 : 0, z, B).fill(x, -3, z + 1, x, 0, z + 1, B);
  for (const z of [-4, -9]) for (const x of [-4, 4]) v.fill(x, 0, z, x, 7, z, B).fill(x - 1, 7, z - 1, x + 1, 7, z + 1, B);
};
const crimson = (v: Vox, seed: number): ((x: number, z: number) => number) => {
  const hi = land(v, seed, ['crimson_nylium', 0.93, 'netherrack', 0.07], 'netherrack', 1);
  for (const [x, z, h] of [[-5, -6, 6], [4, -7, 7], [-2, -11, 7], [7, -4, 5]]) { tree(v, x, hi(x, z), z, h, 'crimson_stem', 'nether_wart_block', 2, 2); v.put(x + 1, hi(x, z) + h - 1, z + 1, id('shroomlight')); for (const [i, k, l] of [[2, 0, 3], [-1, 2, 2], [1, -1, 4]]) v.fill(x + i, hi(x, z) + h - 1 - l, z + k, x + i, hi(x, z) + h - 2, z + k, id('weeping_vines')); }
  strew(v, hi, [[-3, -1, 'crimson_roots'], [3, -2, 'crimson_roots'], [-4, 1, 'crimson_roots'], [4, 1, 'crimson_roots'], [2, -4, 'crimson_roots'], [-1, -5, 'crimson_roots'], [3, 2, 'crimson_roots']]);
  return hi;
};

export const LANDS: Record<string, (form: number) => Setting> = {
  // --- open land ------------------------------------------------------------------------------
  zombie: () => ({ ...EYE, ...NIGHT, // a path at night, the lights of a village it will not reach
    sky(c, w, h) { wash(c, w, h, [[0, '#101c3c'], [0.5, '#2c4a78'], [1, '#16233a']]); stars(c, w, h, 3, 80, 0.5); moon(c, w, h, 0.72, 0.17, 0.12); range(c, w, h, 5, 0.66, 0.24, '20,34,60', 0.8); },
    build(v) {
      const hi = land(v, 21, ['grass_block', 1], 'dirt'); for (let z = -12; z <= 3; z++) for (const x of [0, 1]) v.put(x + floor(sin(z * 0.5) * 1.2), hi(x, z) - 1, z, id('gravel'));
      for (const [x, z] of [[-5, -10], [-4, -10], [-3, -10]]) v.fill(x, hi(-4, -10), z, x, hi(-4, -10) + 2, z, id('oak_planks')); v.put(-4, hi(-4, -10) + 1, -10, id('glowstone')).fill(-6, hi(-4, -10) + 3, -11, -2, hi(-4, -10) + 3, -9, id('spruce_log'));
      for (const x of [-4, -3]) v.put(x, 0, -2, id('oak_fence')); v.fill(3, 0, -3, 3, 1, -3, id('oak_log')).put(3, 2, -3, id('jack_o_lantern')); tree(v, 6, hi(6, -7), -7, 4, 'oak_log', 'oak_leaves');
      strew(v, hi, [[-3, 0, 'short_grass'], [3, 0, 'large_grass'], [-2, 1, 'short_grass'], [4, -1, 'poppy'], [-3, -4, 'large_grass'], [2, 2, 'short_grass'], [-4, 1, 'oxeye_daisy']]);
    },
    lamps: [{ at: [3.5, 2.6, -1.2], col: 0xffa040, k: 1.6, r: 6 }], fog: { col: 0x1c2f52, near: 10, far: 24 },
    who: { at: [-0.1, 0, -0.2], yaw: -0.35, act: 'walk', phase: 1, scale: 1.7 }, lift: 1.25,
    over(c, w, h) { mist(c, w, h, 4, 0.52, 0.66, 5, 0.12); edge(c, w, h, 0.5); } }),
  skeleton: () => ({ ...EYE, ...NIGHT, // white trees, white bones
    sky(c, w, h) { wash(c, w, h, [[0, '#1a1638'], [0.45, '#4a4a88'], [1, '#1c1c38']]); stars(c, w, h, 9, 70, 0.4); moon(c, w, h, 0.28, 0.2, 0.17, '#f6f0ff', '200,180,255'); range(c, w, h, 15, 0.64, 0.22, '40,36,80', 0.7); },
    build(v) {
      const hi = land(v, 33, ['grass_block', 0.9, 'dirt', 0.1], 'dirt');
      for (const [x, z, h] of [[-4, -3, 7], [4, -5, 7], [-2, -8, 7], [6, -2, 8], [1, -11, 8], [-7, -7, 7]]) tree(v, x, hi(x, z), z, h, 'birch_log', 'birch_leaves', 2, 3);
      strew(v, hi, [[-2, -1, 'fern'], [3, -1, 'short_grass'], [2, 1, 'fern'], [-3, 1, 'short_grass'], [3, 1, 'blue_wool'], [-1, -4, 'allium'], [2, -3, 'allium']]); v.put(3, 0, 1, id('mossy_cobblestone'));
    },
    fog: { col: 0x34346a, near: 9, far: 21 }, who: { at: [0.1, 0, -0.2], yaw: 0.45, act: 'walk', phase: 2.2, scale: 1.7 }, lift: 1.3,
    over(c, w, h) { beams(c, w, h, '190,180,255', [[0.2, 0.1, 0.8, 0.35], [0.36, 0.06, 0.7, 0.25]], 0.2); mist(c, w, h, 14, 0.5, 0.68, 8, 0.16); edge(c, w, h, 0.5); } }),
  creeper: () => ({ ...EYE, // the one bright morning of the album
    sky(c, w, h) { wash(c, w, h, [[0, '#78bce4'], [0.5, '#d8ecd8'], [1, '#9cc890']]); glow(c, w * 0.75, h * 0.12, w * 0.7, '255,240,180', 0.8); clouds(c, w, h, 6, 0.06, 0.3, 6, '255,255,255', 0.75); range(c, w, h, 25, 0.66, 0.24, '90,140,120', 0.6); },
    build(v) {
      const hi = land(v, 12, ['grass_block', 1], 'dirt'); for (const [x, z, h] of [[-5, -5, 5], [5, -7, 5], [-1, -11, 5], [7, -3, 6]]) tree(v, x, hi(x, z), z, h, 'oak_log', 'oak_leaves', 2, 3);
      strew(v, hi, [[-3, -1, 'large_grass'], [3, 0, 'dandelion'], [-2, 1, 'poppy'], [2, -3, 'large_grass'], [-3, 1, 'short_grass'], [3, 1, 'short_grass'], [4, -2, 'cornflower'], [-1, -4, 'dandelion'], [2, 2, 'oxeye_daisy'], [-4, -2, 'red_tulip']]);
    },
    up: 0xb8dcf8, down: 0x6a8050, amb: 0.75, key: { dir: [0.7, 1.2, 0.7], col: 0xfff0c8, k: 0.95 }, rim: { dir: [-0.8, 0.9, -1.2], col: 0xfff4c0, k: 1 },
    fog: { col: 0xb8d8c0, near: 11, far: 28 }, who: { at: [0, 0, -0.2], yaw: -0.4, act: 'walk', phase: 0.8, scale: 1.95 }, lift: 1.1,
    over(c, w, h) { beams(c, w, h, '255,244,200', [[0.8, 0.12, 0.85, 0.4], [0.95, 0.08, 0.8, 0.35]], -0.3); motes(c, w, h, 8, 40, '255,250,210', 0.1, 0.7); } }),
  slime: () => ({ ...EYE, // the swamp at dusk
    sky(c, w, h) { wash(c, w, h, [[0, '#2e4a4e'], [0.45, '#a8b070'], [0.62, '#d8c878'], [1, '#38483a']]); glow(c, w * 0.3, h * 0.36, w * 0.5, '255,226,140', 0.7); range(c, w, h, 35, 0.62, 0.2, '50,72,60', 0.7); },
    build(v) {
      const hi = land(v, 44, ['grass_block', 0.45, 'mud', 0.4, 'moss_block', 0.15], 'mud', 0.7);
      for (const [x, z, h] of [[-5, -4, 5], [5, -6, 6], [-1, -10, 6]]) { tree(v, x, hi(x, z), z, h, 'oak_log', 'oak_leaves', 2, 2); for (const [i, k, l] of [[2, 0, 3], [-1, 2, 2], [1, 1, 3], [-2, 0, 2]]) v.fill(x + i, hi(x, z) + h - 1 - l, z + k, x + i, hi(x, z) + h - 2, z + k, id('vines')); }
      strew(v, hi, [[-3, 0, 'wild_rice'], [3, -1, 'wild_rice'], [3, 1, 'brown_mushroom'], [-3, 1, 'large_grass'], [-2, -3, 'wild_rice'], [2, -4, 'wild_rice'], [4, 0, 'red_mushroom'], [-4, -1, 'large_grass']]);
    },
    up: 0x9ab08a, down: 0x40503a, amb: 0.6, key: { dir: [-0.8, 0.8, 0.5], col: 0xffe0a0, k: 1 }, rim: { dir: [0.8, 0.9, -1.2], col: 0xf4ffb0, k: 1.6 },
    fog: { col: 0x8a9868, near: 8, far: 20 }, who: { at: [0, 0, -0.3], yaw: -0.45, scale: 2.9, phase: 1, orb: 0.8 }, lift: 1.25,
    over(c, w, h) { mist(c, w, h, 24, 0.44, 0.64, 9, 0.24); motes(c, w, h, 18, 34, '230,255,140', 0.2, 0.75, 1); edge(c, w, h, 0.45); } }),
  phantom: () => ({ // high over the tree tops
    sky(c, w, h) { wash(c, w, h, [[0, '#0a1030'], [0.5, '#24407c'], [1, '#4a78a8']]); stars(c, w, h, 19, 150, 0.7); moon(c, w, h, 0.5, 0.3, 0.29); clouds(c, w, h, 16, 0.5, 0.66, 7, '150,180,220', 0.35); clouds(c, w, h, 26, 0.62, 0.8, 9, '190,212,240', 0.4); },
    build(v) { for (const [x, z, h] of [[-5, -9, 5], [-2, -11, 4], [2, -10, 5], [6, -9, 6], [0, -8, 3], [-7, -7, 4]]) fir(v, x, -6, z, h); },
    ...NIGHT, fog: { col: 0x3a609a, near: 12, far: 26 }, eye: [0, 0.6, 9], at: [0, 1.6, -1], fov: 40,
    who: { at: [-0.12, 1.9, 0], yaw: -0.5, tilt: [0.34, -0.24], phase: 1.2, scale: 1.45, act: 'air' }, lift: 1.35, raise: 0.08,
    over(c, w, h) { edge(c, w, h, 0.45); } }),
  husk: () => ({ ...EYE, // noon in the sand
    sky(c, w, h) { wash(c, w, h, [[0, '#5aa8d8'], [0.45, '#f0dca0'], [1, '#e0b868']]); glow(c, w * 0.62, h * 0.14, w * 0.8, '255,250,210', 0.95); disc(c, w * 0.62, h * 0.14, w * 0.09, '#fffdf0'); range(c, w, h, 45, 0.66, 0.16, '196,150,84', 0.7); },
    build(v) {
      const hi = land(v, 52, ['sand', 1], 'sandstone', 0.8); for (const [x, z, h] of [[-4, -4, 3], [5, -6, 4], [-7, -8, 2]]) v.fill(x, hi(x, z), z, x, hi(x, z) + h, z, id('cactus'));
      for (const [x, h] of [[3, 4], [6, 2], [4, 0], [5, 1]]) v.fill(x, hi(x, -9), -9, x, hi(x, -9) + h, -9, id('sandstone')); v.fill(3, 6, -9, 4, 6, -9, id('chiseled_stone_bricks')); v.fill(3, 0, -2, 4, 0, -2, id('sandstone')).put(3, 1, -2, id('sandstone_slab'));
    },
    up: 0xcfe0f0, down: 0xc09a58, amb: 0.75, key: { dir: [0.5, 1.4, 0.6], col: 0xfff0c0, k: 1.1 }, rim: { dir: [-0.7, 0.9, -1.2], col: 0xffe8a0, k: 1 },
    fog: { col: 0xecd296, near: 11, far: 27 }, who: { at: [0, 0, -0.2], yaw: 0.35, act: 'walk', phase: 1, scale: 1.7 }, lift: 1.05,
    over(c, w, h) { motes(c, w, h, 28, 50, '255,240,190', 0.3, 0.8); } }),
  stray: () => ({ ...EYE, // waiting for the snow to stop
    sky(c, w, h) { wash(c, w, h, [[0, '#7c98b8'], [0.5, '#c8d8e8'], [1, '#a8c0d4']]); range(c, w, h, 55, 0.62, 0.3, '110,136,164', 0.6); },
    build(v) { const hi = land(v, 63, ['snow_grass', 0.7, 'snow_block', 0.3], 'dirt', 1.1); for (const [x, z, h] of [[-5, -5, 8], [5, -6, 9], [-1, -11, 9], [7, -3, 7], [-8, -9, 9]]) fir(v, x, hi(x, z), z, h, true); v.fill(3, 0, -2, 4, 0, -1, id('packed_ice')).put(3, 1, -2, id('ice')).put(-3, 0, 0, id('snow_block')); },
    up: 0xd0e2f4, down: 0x90a8c0, amb: 0.7, key: { dir: [-0.6, 1.1, 0.7], col: 0xe8f0ff, k: 0.7 }, rim: { dir: [0.8, 0.9, -1.2], col: 0xffffff, k: 1.1 },
    fog: { col: 0xbccede, near: 9, far: 22 }, who: { at: [0, 0, -0.2], yaw: -0.4, act: 'walk', phase: 2, scale: 1.7 }, lift: 1.05,
    over(c, w, h) { const r = dice(70), u = w / 250; for (let i = 0; i < 300; i++) { c.globalAlpha = 0.35 + r() * 0.6; c.fillStyle = '#ffffff'; const s = u * (1 + floor(r() * 3)); c.fillRect(r() * w, r() * h, s, s); } c.globalAlpha = 1; mist(c, w, h, 34, 0.4, 0.7, 7, 0.3); } }),
  gloomlure: () => ({ ...EYE, // the only light in the wood is its own
    sky(c, w, h) { wash(c, w, h, [[0, '#060a10'], [0.6, '#122430'], [1, '#060a0c']]); },
    build(v) { const hi = land(v, 73, ['grass_block', 0.6, 'mycelium', 0.2, 'moss_block', 0.2], 'dirt'); for (const [x, z, h] of [[-4, -3, 9], [4, -4, 9], [-2, -8, 10], [6, -8, 9], [2, -11, 10], [-7, -6, 9]]) tree(v, x, hi(x, z), z, h, 'spruce_log', 'spruce_leaves', 2, 3); strew(v, hi, [[-2, 0, 'fern'], [3, 0, 'red_mushroom'], [-3, 1, 'large_grass'], [2, 1, 'fern'], [2, -3, 'brown_mushroom'], [-3, -1, 'glowcap'], [3, -2, 'fern']]); },
    up: 0x4a7088, down: 0x141c1c, amb: 0.42, key: { dir: [-0.5, 1.2, 0.6], col: 0x88b0d0, k: 0.6 }, rim: { dir: [0.8, 0.9, -1.3], col: 0x90d0e8, k: 1.7 },
    lamps: [{ at: [0.6, 3.6, 1.2], col: 0xffb050, k: 1.9, r: 8 }], fog: { col: 0x0e1e28, near: 7, far: 18 }, who: { at: [0, 0, -0.4], yaw: -0.25, phase: 1, scale: 1.27 }, lift: 1.2,
    over(c, w, h) { mist(c, w, h, 44, 0.46, 0.7, 8, 0.1); motes(c, w, h, 38, 26, '255,210,130', 0.15, 0.7); edge(c, w, h, 0.7); } }),
  drowned: () => ({ ...EYE, // a street on the sea bed
    sky(c, w, h) { wash(c, w, h, [[0, '#4ac0d0'], [0.4, '#1a708c'], [1, '#06283c']]); glow(c, w * 0.6, 0, w * 0.9, '200,255,250', 0.7); },
    build(v) {
      const hi = land(v, 82, ['sand', 0.6, 'gravel', 0.3, 'clay', 0.1], 'stone'); for (const [x, z, h] of [[-4, -3, 6], [-3, -5, 8], [4, -4, 7], [5, -6, 9], [-6, -7, 9], [2, -9, 7], [3, 1, 2]]) v.fill(x, hi(x, z), z, x, hi(x, z) + h, z, id('kelp'));
      strew(v, hi, [[-3, 0, 'pink_coral_fan'], [3, -1, 'yellow_coral_fan'], [-2, 1, 'seagrass'], [2, 1, 'seagrass'], [-3, 1, 'sea_pickle'], [2, -3, 'purple_coral_fan'], [-1, -5, 'seagrass']]); v.fill(4, 0, -2, 5, 1, -2, id('pink_coral_block')).put(5, 2, -2, id('yellow_coral_block')).put(-5, 1, -2, id('blue_coral_block')).put(-4, 0, -1, id('purple_coral_block'));
      for (const x of [-1, 0, 1, 2]) v.put(x, hi(x, -10), -10, id('oak_planks')); v.fill(-1, 1, -10, -1, 5, -10, id('oak_log')).fill(2, 1, -10, 2, 3, -10, id('oak_log')); // the ship
    },
    up: 0x70d0e0, down: 0x103848, amb: 0.65, key: { dir: [0.3, 1.4, 0.3], col: 0xb0fff4, k: 0.85 }, rim: { dir: [-0.8, 1, -1.2], col: 0x90f0ff, k: 1.5 },
    fog: { col: 0x14607a, near: 8, far: 20 }, who: { at: [0, 0.12, -0.2], yaw: 0.4, act: 'walk', phase: 1.4, scale: 1.7 }, lift: 1.25,
    over(c, w, h) { beams(c, w, h, '190,255,250', [[0.5, 0.1, 0.8, 0.4], [0.72, 0.07, 0.7, 0.35], [0.3, 0.05, 0.6, 0.3]], -0.1); motes(c, w, h, 48, 50, '210,255,255', 0.05, 0.8); edge(c, w, h, 0.45); } }),
  cave_spider: () => ({ ...EYE, // violet stone far down
    sky(c, w, h) { wash(c, w, h, [[0, '#120a20'], [0.5, '#2c1c48'], [1, '#0c0818']]); glow(c, w * 0.35, h * 0.3, w * 0.6, '170,110,240', 0.45); },
    build(v) {
      const r = dice(92), rock = (): number => some(r, ['dripstone_block', 0.4, 'tuff', 0.35, 'stone', 0.25]);
      for (let x = -9; x <= 9; x++) for (let z = -12; z <= 3; z++) for (let y = -4; y <= 12; y++) if (hypot((x + z * 0.1) / 4.7, (y - 3.2) / 4.4) * 5 + sin(x * 1.1 + z) * 0.5 + sin(y + z * 0.7) * 0.4 > 5) v.put(x, y, z, r() < 0.08 ? id('amethyst_block') : rock());
      for (let x = -4; x <= 4; x++) for (let z = -5; z <= 2; z++) v.fill(x, -3, z, x, -1, z, rock());
      for (const [x, y, z] of [[-3, 0, -2], [3, 0, -1], [-4, 0, 0], [2, 0, -4], [3, 0, 1]]) v.put(x, y, z, id('amethyst_cluster')); for (const [x, z] of [[-2, -3], [2, -3], [-3, -5], [1, -6], [4, -4]]) v.put(x, 6, z, id('stalactite')).put(x, 7, z, id('dripstone_block'));
      v.put(-3, 0, -4, id('stalagmite')).put(1, 0, -5, id('stalagmite'));
    },
    up: 0x7a60b8, down: 0x241838, amb: 0.5, key: { dir: [-0.4, 1, 0.8], col: 0xc8b0ff, k: 1 }, rim: { dir: [0.7, 1, -1.3], col: 0xd0a0ff, k: 2 },
    lamps: [{ at: [-3, 1.4, -1], col: 0xb070ff, k: 1.6, r: 7 }, { at: [3.2, 1.2, 0.2], col: 0xd080ff, k: 1.3, r: 6 }], fog: { col: 0x20143a, near: 8, far: 19 },
    eye: [-1.2, 2.1, 7.4], at: [0, 1.1, -1], who: { at: [0.1, 0, -0.4], yaw: -0.6, act: 'walk', phase: 1.1, scale: 2.25 }, lift: 1.5, raise: 0.14,
    over(c, w, h) { motes(c, w, h, 58, 50, '220,180,255', 0.05, 0.8); edge(c, w, h, 0.6); } }),
  // --- the Nether -------------------------------------------------------------------------------
  cinderling: () => ({ ...EYE, ...HELL(0xb85030, 0xffa060, 0xffc060),
    sky(c, w, h) { wash(c, w, h, [[0, '#30080a'], [0.5, '#a02c14'], [0.68, '#f07820'], [1, '#30080a']]); glow(c, w * 0.5, h * 0.55, w * 0.7, '255,170,60', 0.6); range(c, w, h, 65, 0.62, 0.26, '60,12,10', 0.8); },
    build(v) { const hi = land(v, 13, ['netherrack', 0.86, 'magma', 0.08, 'nether_quartz_ore', 0.06], 'netherrack'); strew(v, hi, [[-3, -2, 'fire'], [3, -3, 'fire'], [4, 0, 'fire'], [-2, -5, 'fire']]); for (const [x, z, n] of [[-2, -4, 4], [3, -5, 3], [1, -9, 3], [5, -3, 3], [-5, -2, 4]]) v.fill(x, 9 - n, z, x, 10, z, id('netherrack')).put(x, 9 - n, z, id('glowstone')); },
    lamps: [{ at: [-2.5, 1, -1], col: 0xff8030, k: 1.4, r: 6 }, { at: [3.6, 1, 0.6], col: 0xff9040, k: 1.4, r: 6 }], fog: { col: 0x781c0e, near: 9, far: 22 },
    eye: [-0.9, 1.7, 7.4], at: [0, 1.4, -1], who: { at: [0, 0, 0], yaw: -0.55, act: 'run', phase: 1.3, scale: 3.1 }, lift: 1.15, over(c, w, h) { embers(c, w, h, 11, 90); edge(c, w, h, 0.45); } }),
  ashstalker: () => ({ ...EYE, ...HELL(0x9a7470, 0xe0b8a8, 0xff9050),
    sky(c, w, h) { wash(c, w, h, [[0, '#1c1416'], [0.5, '#5c3c38'], [0.66, '#c06038'], [1, '#1c1214']]); disc(c, w * 0.7, h * 0.3, w * 0.12, '#e06a34'); glow(c, w * 0.7, h * 0.3, w * 0.5, '240,110,50', 0.5); range(c, w, h, 75, 0.6, 0.24, '40,26,26', 0.8); },
    build(v) { const hi = land(v, 24, ['ash_soil', 0.7, 'netherrack', 0.2, 'soul_soil', 0.1], 'netherrack'); for (const [x, z, h] of [[-4, -4, 5], [-5, -3, 3], [5, -6, 7], [4, -6, 4], [-1, -10, 5]]) v.fill(x, hi(x, z), z, x, hi(x, z) + h, z, id('basalt')); strew(v, hi, [[3, 0, 'embergrass'], [-3, 0, 'embergrass'], [2, -3, 'embergrass'], [-2, 1, 'embergrass']]); },
    fog: { col: 0x4a2e2a, near: 9, far: 21 }, who: { at: [0, 0, 0], yaw: -0.7, act: 'walk', phase: 1.2, scale: 2.5 }, eye: [-0.9, 1.6, 7.8], at: [0, 1.5, -1], lift: 1.35,
    over(c, w, h) { motes(c, w, h, 68, 70, '210,200,200', 0.02, 0.85); embers(c, w, h, 21, 24); edge(c, w, h, 0.5); } }),
  emberghast: () => ({ // over the blue fires
    sky(c, w, h) { wash(c, w, h, [[0, '#06141c'], [0.5, '#14505c'], [0.7, '#38a0a0'], [1, '#08181c']]); glow(c, w * 0.5, h * 0.6, w * 0.7, '90,230,230', 0.4); range(c, w, h, 85, 0.66, 0.3, '10,40,48', 0.8); },
    build(v) { const hi = land(v, 35, ['soul_sand', 0.6, 'soul_soil', 0.4], 'soul_soil', 1.2); strew(v, hi, [[-3, -1, 'fire'], [3, -3, 'soul_torch']]); v.put(-3, hi(-3, -1), -1, id('soul_torch')); for (const x of [-5, 4]) { const z = x < 0 ? -5 : -7, y = hi(x, z); v.fill(x, y, z, x, y + 5, z, id('giant_bone')).fill(x + (x < 0 ? 1 : -1), y + 5, z, x + (x < 0 ? 2 : -2), y + 6, z, id('giant_bone')); } for (const [x, z] of [[2, -6], [-2, -8]]) v.fill(x, hi(x, z), z, x, hi(x, z) + 3, z, id('basalt')); },
    up: 0x60b8c0, down: 0x123238, amb: 0.55, key: { dir: [-0.6, 1.1, 0.8], col: 0xe0ffff, k: 0.8 }, rim: { dir: [0.8, 0.8, -1.2], col: 0x70ffff, k: 2 }, lamps: [{ at: [0.6, 0.6, 1.4], col: 0xff8840, k: 1.2, r: 6 }],
    ...EYE, fog: { col: 0x164a54, near: 9, far: 22 }, who: { at: [0, 1.35, -0.2], yaw: -0.35, phase: 1.2, scale: 1.75 }, lift: 1.1, over(c, w, h) { motes(c, w, h, 78, 60, '150,255,250', 0.05, 0.85); edge(c, w, h, 0.5); } }),
  magma_cube: () => ({ ...EYE, ...HELL(0x88685c, 0xffb070, 0xff8030),
    sky(c, w, h) { wash(c, w, h, [[0, '#141014'], [0.5, '#3c2c30'], [0.7, '#c04a18'], [1, '#180c0c']]); glow(c, w * 0.4, h * 0.66, w * 0.8, '255,120,30', 0.6); },
    build(v) { const hi = land(v, 46, ['basalt', 0.5, 'blackstone', 0.36, 'magma', 0.14], 'basalt', 1.1), r = dice(6); for (let i = 0; i < 26; i++) { const x = floor(r() * 18) - 9, z = -4 - floor(r() * 8); if (abs(x) < 2 && z > -6) continue; v.fill(x, hi(x, z), z, x, hi(x, z) + 1 + floor(r() * 7), z, id('basalt')); } v.fill(-3, 0, -1, -3, 1, -2, id('basalt')).put(3, 0, 0, id('blackstone')); },
    lamps: [{ at: [0, 0.6, 1.6], col: 0xff7020, k: 1.6, r: 7 }, { at: [-2.6, 0.5, -3], col: 0xff6010, k: 1.6, r: 7 }], fog: { col: 0x4a2218, near: 9, far: 20 }, who: { at: [0, 0.75, -0.3], yaw: -0.5, act: 'air', phase: 1, scale: 3.3, orb: 0.8 }, lift: 1.2,
    over(c, w, h) { motes(c, w, h, 88, 50, '200,190,190', 0.02, 0.6); embers(c, w, h, 31, 50); edge(c, w, h, 0.5); } }),
  blaze: () => ({ ...EYE, ...HELL(0x9a4030, 0xffc070, 0xffe070),
    sky(c, w, h) { wash(c, w, h, [[0, '#1c0608'], [0.5, '#6a1a10'], [0.72, '#f08020'], [1, '#280808']]); glow(c, w * 0.5, h * 0.36, w * 0.7, '255,190,70', 0.5); },
    build: fortress, lamps: [{ at: [0, 2.4, 1.4], col: 0xffc050, k: 1.7, r: 9 }], fog: { col: 0x541410, near: 9, far: 22 }, who: { at: [0, 0.55, -0.4], yaw: -0.3, phase: 1.4, scale: 1.75 }, lift: 1.1,
    over(c, w, h, p) { const q = p(0, 2, 0); c.save(); c.globalCompositeOperation = 'screen'; glow(c, q.x, q.y, w * 0.5, '255,170,50', 0.3); c.restore(); embers(c, w, h, 41, 110, '255,210,90'); edge(c, w, h, 0.5); } }),
  wither_skeleton: () => ({ ...EYE, ...HELL(0x80504c, 0xffc8a0, 0xff7038),
    sky(c, w, h) { wash(c, w, h, [[0, '#280a0c'], [0.45, '#b03818'], [0.7, '#ff9a38'], [1, '#280a0a']]); glow(c, w * 0.5, h * 0.42, w * 0.6, '255,190,90', 0.7); },
    build(v) { fortress(v); const B = id('nether_bricks'); v.fill(-9, 0, -7, -3, 12, -7, B).fill(3, 0, -7, 9, 12, -7, B).fill(-2, 7, -7, 2, 12, -7, B).fill(-2, 6, -7, -2, 6, -7, B).fill(2, 6, -7, 2, 6, -7, B); v.put(-3, 0, -2, id('soul_torch')).put(3, 0, -4, id('crimson_roots')); },
    fog: { col: 0x6a2012, near: 10, far: 24 }, who: { at: [0, 0, -0.3], yaw: 0.35, act: 'walk', phase: 1, scale: 1.4 }, lift: 2.1,
    over(c, w, h) { beams(c, w, h, '255,170,90', [[0.5, 0.2, 0.9, 0.2]], 0); embers(c, w, h, 51, 50); edge(c, w, h, 0.45); } }),
  piglin: () => ({ ...EYE, ...HELL(0xb04848, 0xffc890, 0xffb060),
    sky(c, w, h) { wash(c, w, h, [[0, '#240610'], [0.55, '#8c1c24'], [1, '#240608']]); glow(c, w * 0.6, h * 0.36, w * 0.6, '255,90,60', 0.45); },
    build(v) { crimson(v, 57); v.fill(3, 0, -2, 4, 0, -2, id('gold_block')).put(3, 1, -2, id('gold_block')).put(4, 0, -1, id('gold_block')).put(-4, 0, -1, id('chest')); }, lamps: [{ at: [-3.6, 4.4, -2.4], col: 0xffa050, k: 1.6, r: 8 }, { at: [3.6, 2.4, 0.2], col: 0xffd060, k: 1.1, r: 5 }],
    fog: { col: 0x5a1018, near: 9, far: 21 }, who: { at: [0, 0, -0.2], yaw: -0.4, act: 'walk', phase: 1, scale: 1.7 }, lift: 1.25, over(c, w, h) { motes(c, w, h, 98, 50, '255,110,90', 0.02, 0.8); edge(c, w, h, 0.5); } }),
  hoglin: () => ({ ...EYE, ...HELL(0xc05858, 0xffb8a0, 0xff9058),
    sky(c, w, h) { wash(c, w, h, [[0, '#30081c'], [0.55, '#a02840'], [1, '#2c0810']]); glow(c, w * 0.35, h * 0.34, w * 0.6, '255,120,110', 0.5); },
    build(v) { crimson(v, 68); }, lamps: [{ at: [-3.6, 4.4, -2.4], col: 0xffa050, k: 1.4, r: 8 }], fog: { col: 0x701828, near: 9, far: 21 }, who: { at: [0.35, 0, -0.9], yaw: -0.62, act: 'walk', phase: 1.2, scale: 1.42 }, lift: 1.35,
    over(c, w, h) { motes(c, w, h, 108, 50, '255,150,130', 0.02, 0.8); edge(c, w, h, 0.45); } }),
  zombified_piglin: () => ({ ...EYE, ...HELL(0x94504c, 0xffc0a0, 0xffa050), // by the gate it once went through
    sky(c, w, h) { wash(c, w, h, [[0, '#200810'], [0.5, '#7c2020'], [0.7, '#c85020'], [1, '#200808']]); range(c, w, h, 95, 0.62, 0.24, '50,12,14', 0.8); },
    build(v) { land(v, 79, ['netherrack', 0.9, 'nether_gold_ore', 0.1], 'netherrack'); const O = id('stone_bricks'), y = 0; v.fill(-3, y, -4, 2, y, -4, O).fill(-3, y, -4, -3, y + 6, -4, O).fill(2, y, -4, 2, y + 4, -4, O).fill(-3, y + 6, -4, 0, y + 6, -4, O); v.fill(-2, y + 1, -4, 1, y + 5, -4, id('portal')); v.put(3, 0, -1, id('gold_block')).put(-4, 0, -1, id('gold_block')).put(2, y + 5, -4, 0); },
    lamps: [{ at: [-0.5, 3, -2.6], col: 0xa050ff, k: 2, r: 8 }], fog: { col: 0x541614, near: 10, far: 23 }, who: { at: [0.3, 0, -0.1], yaw: 0.4, act: 'walk', phase: 1.2, scale: 1.7 }, lift: 1.25,
    over(c, w, h, p) { const q = p(-0.5, 3, -3.6); c.save(); c.globalCompositeOperation = 'screen'; glow(c, q.x, q.y, w * 0.55, '150,70,255', 0.45); c.restore(); motes(c, w, h, 118, 40, '200,130,255', 0.1, 0.65); embers(c, w, h, 61, 30); edge(c, w, h, 0.5); } }),
  lampwick: () => ({ ...EYE, ...HELL(0xa06038, 0xffc070, 0xffd080),
    sky(c, w, h) { wash(c, w, h, [[0, '#180c10'], [0.55, '#5c2c1c'], [1, '#1c0c0a']]); glow(c, w * 0.5, h * 0.36, w * 0.7, '255,160,60', 0.4); },
    build(v) { const hi = land(v, 90, ['hearth_soil', 0.9, 'ash_soil', 0.1], 'hearth_soil'); for (const [x, z, h] of [[-5, -5, 7], [4, -6, 8], [-1, -10, 8], [7, -3, 6]]) { for (let y = 0; y < 5; y++) for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { const w = [1.5, 2.3, 2.3, 2, 1.1][y]; if (Math.hypot(i, j) <= w) v.put(x + i, hi(x, z) + h - 2 + y, z + j, id(i === 0 || j === 0 || y === 4 ? 'sac_rib' : 'breath_sac')); } for (let y = h + 3; y < h + 12; y++) v.put(x, hi(x, z) + y, z, id('breathwood')); } strew(v, hi, [[-3, 0, 'embergrass'], [3, -1, 'embergrass'], [2, 1, 'embergrass'], [-2, -3, 'embergrass'], [3, 1, 'glowcap'], [-2, 1, 'embergrass'], [4, -2, 'embergrass']]); },
    lamps: [{ at: [0, 3.6, 0.8], col: 0xffb040, k: 2.2, r: 9 }], fog: { col: 0x40201a, near: 8, far: 20 }, who: { at: [0, 1.25, -0.2], yaw: -0.3, phase: 1.2, scale: 2.2 }, lift: 1.1,
    over(c, w, h, p) { const q = p(0, 3.6, 0); c.save(); c.globalCompositeOperation = 'screen'; glow(c, q.x, q.y, w * 0.45, '255,180,70', 0.4); c.restore(); embers(c, w, h, 71, 60, '255,200,100'); edge(c, w, h, 0.6); } }),
  shellcrab: () => ({ ...EYE, ...HELL(0x60a088, 0xd0ffd8, 0xffa050),
    sky(c, w, h) { wash(c, w, h, [[0, '#081418'], [0.5, '#1c5048'], [0.68, '#e07828'], [1, '#101410']]); glow(c, w * 0.5, h * 0.62, w * 0.7, '255,140,50', 0.5); range(c, w, h, 105, 0.6, 0.24, '10,34,34', 0.8); },
    build(v) { const hi = land(v, 14, ['glowmoss', 0.75, 'cinderstone', 0.25], 'cinderstone'); strew(v, hi, [[-3, -1, 'glowcap'], [3, -2, 'glowcap'], [-2, -4, 'glowcap'], [4, 0, 'glowcap'], [-4, 1, 'glowcap'], [2, -5, 'glowcap']]); for (const [x, z, h] of [[-5, -5, 4], [5, -6, 5], [0, -9, 3]]) v.fill(x, hi(x, z), z, x, hi(x, z) + h, z, id('mushroom_stem')).fill(x - 1, hi(x, z) + h, z - 1, x + 1, hi(x, z) + h, z + 1, id('glowmoss')).put(x, hi(x, z) + h + 1, z, id('shroomlight')); },
    lamps: [{ at: [-3, 1, 0], col: 0x60ffc0, k: 1.3, r: 6 }, { at: [3.5, 1, -0.6], col: 0x60ffc0, k: 1.3, r: 6 }], fog: { col: 0x1c3c34, near: 9, far: 20 }, eye: [-0.8, 2.2, 7.6], at: [0, 1.4, -1], who: { at: [0.1, 0, -0.6], yaw: -0.4, phase: 1.3, scale: 1.95 }, lift: 1.35,
    over(c, w, h) { motes(c, w, h, 128, 60, '140,255,200', 0.05, 0.8); embers(c, w, h, 81, 20); edge(c, w, h, 0.5); } }),
  ash_fox: (form) => ({ ...EYE, ...HELL(0xa898a8, 0xffe0c0, 0xffa060),
    sky(c, w, h) { wash(c, w, h, [[0, '#28202c'], [0.5, '#7c5c64'], [0.68, '#e89058'], [1, '#2c1e20']]); glow(c, w * 0.35, h * 0.5, w * 0.6, '255,180,110', 0.6); range(c, w, h, 115, 0.62, 0.2, '70,50,56', 0.7); },
    build(v) { const hi = land(v, 25, ['ash_soil', 1], 'ash_soil', 0.9), B = id('giant_bone'); for (const z of [-5, -8, -11]) { for (const s of [-3, 3]) v.fill(s, hi(s, z), z, s, 5, z, B); v.fill(-2, 6, z, 2, 6, z, B); } v.fill(0, 7, -12, 0, 7, -4, B); v.put(3, 0, -2, id('chest')).put(4, 0, -1, id('gold_block')); strew(v, hi, [[-3, 0, 'embergrass'], [-3, -2, 'embergrass'], [2, 1, 'embergrass']]); },
    fog: { col: 0x8a5c50, near: 9, far: 22 }, who: { at: [0, 0, 0], yaw: -0.75, act: form ? 'walk' : 'sit', phase: 1.1, scale: [2.15, 1.75, 1.5][form] ?? 2.4 }, eye: [-0.8, 1.7, 7.8], at: [0, 1.5, -1], lift: 1.25,
    over(c, w, h) { motes(c, w, h, 138, 60, '255,230,210', 0.02, 0.85); if (form > 1) embers(c, w, h, 91, 60); edge(c, w, h, 0.4); } }),
  hornstove: () => ({ ...EYE, ...HELL(0xb090c0, 0xffe0d0, 0xffa0c0),
    sky(c, w, h) { wash(c, w, h, [[0, '#241838'], [0.5, '#8c4878'], [0.68, '#ffa078'], [1, '#2c1828']]); glow(c, w * 0.6, h * 0.5, w * 0.6, '255,170,140', 0.6); },
    build(v) { const hi = land(v, 36, ['glass_sand', 0.9, 'cinderstone', 0.1], 'cinderstone', 0.8); [[-5, -4, 5, 0], [-4, -5, 7, 1], [5, -5, 8, 2], [4, -7, 5, 3], [-1, -9, 7, 4], [6, -3, 4, 1], [-7, -8, 9, 3], [2, -11, 9, 0], [-3, -7, 4, 2]].forEach(([x, z, h, n]) => v.fill(x, hi(x, z), z, x, hi(x, z) + h, z, id(`singing_glass_${n}`))); v.put(3, 0, 0, id('singing_glass_4')).put(-3, 0, 1, id('singing_glass_2')); },
    fog: { col: 0x8a4c70, near: 10, far: 24 }, who: { at: [0.35, 0, -0.8], yaw: -0.6, act: 'walk', phase: 1.1, scale: 1.45 }, lift: 1.2,
    over(c, w, h) { beams(c, w, h, '255,200,220', [[0.7, 0.1, 0.8, 0.3], [0.86, 0.06, 0.7, 0.25]], -0.25); motes(c, w, h, 148, 50, '255,220,240', 0.05, 0.8); edge(c, w, h, 0.4); } }),
  forge_guard: () => ({ ...EYE, ...HELL(0x9a6048, 0xffc890, 0xff9030),
    sky(c, w, h) { wash(c, w, h, [[0, '#140a08'], [0.6, '#5c200c'], [1, '#180a08']]); },
    build(v) { const F = id('forge_brick'), r = dice(8); v.fill(-9, -3, -12, 9, -1, 3, F); for (let i = 0; i < 26; i++) v.put(floor(r() * 9) - 4, -1, floor(r() * 9) - 6, id('cinderstone')); v.fill(-9, 0, -8, 9, 12, -8, F).fill(-9, 0, -8, -6, 12, 0, F).fill(6, 0, -8, 9, 12, 0, F); v.fill(-2, 0, -8, 2, 4, -8, 0).fill(-1, 5, -8, 1, 5, -8, 0).fill(-3, 0, -10, 3, 7, -10, id('magma')); for (const x of [-4, 4]) v.fill(x, 0, -6, x, 9, -6, id('column_rock')).put(x, 5, -5, id('lantern')); v.put(-3, 0, -2, id('anvil')).put(4, 0, -2, id('furnace_lit')).put(4, 1, -2, id('furnace_lit')); },
    lamps: [{ at: [0, 2.4, -6], col: 0xff7020, k: 3, r: 11 }, { at: [3.4, 1.4, -0.4], col: 0xffa040, k: 1.4, r: 6 }], fog: { col: 0x3c1408, near: 10, far: 24 }, who: { at: [0, 0, -0.6], yaw: -0.35, act: 'walk', phase: 0.8, scale: 1.45 }, lift: 1.35,
    over(c, w, h, p) { const q = p(0, 2.4, -8); c.save(); c.globalCompositeOperation = 'screen'; glow(c, q.x, q.y, w * 0.6, '255,120,30', 0.4); c.restore(); embers(c, w, h, 101, 70); edge(c, w, h, 0.5); } }),
  whale_calf: (form) => ({ ...HELL(0xc08070, 0xffe0c0, 0xffa040), // out of the lava with a leap
    sky(c, w, h) {
      wash(c, w, h, [[0, '#2c0c18'], [0.4, '#a03028'], [0.6, '#ff9a3c'], [0.62, '#ffb850'], [0.64, '#e05a14'], [1, '#7c1c08']]); glow(c, w * 0.5, h * 0.6, w * 0.6, '255,220,120', 0.7); disc(c, w * 0.52, h * 0.38, w * 0.23, '#ffcf70'); glow(c, w * 0.52, h * 0.38, w * 0.6, '255,190,90', 0.4);
      const r = dice(5); for (let i = 0; i < 150; i++) { const k = r(), y = h * (0.625 + k * k * 0.375), l = w * (0.02 + k * 0.14); c.globalAlpha = 0.35 + r() * 0.4; c.fillStyle = r() < 0.5 ? '#ffc050' : '#a02c08'; c.fillRect(r() * w - l / 2, y, l, 1 + k * h * 0.006); } c.globalAlpha = 1;
    },
    build(v) { for (const [x, z, h] of [[-7, -9, 6], [-8, -8, 4], [8, -11, 8], [7, -10, 5]]) v.fill(x, -6, z, x, h - 4, z, id('column_rock')); },
    fog: { col: 0xb04020, near: 12, far: 30 }, eye: [0, 1.2, 9], at: [0, 1.5, -1], fov: 40, who: { at: [0, [1.4, 1.5, 1.4][form] ?? 1.4, 0], yaw: -0.95, tilt: [0.32, 0], phase: 1.3, scale: [2.1, 1.04, 0.84][form] ?? 1.2 }, lift: 1.25, raise: 0.06,
    over(c, w, h) { embers(c, w, h, 111, 90, '255,190,90'); edge(c, w, h, 0.35); } }),
  // --- out of the rifts ------------------------------------------------------------------------------
  eaves_ray: (form) => ({ // between two cities, one of them hanging
    sky(c, w, h) { wash(c, w, h, [[0, '#28306c'], [0.32, '#c86a80'], [0.46, '#ffc890'], [0.6, '#d87a7c'], [1, '#2c2c60']]); glow(c, w * 0.5, h * 0.45, w * 0.8, '255,220,160', 0.6); clouds(c, w, h, 36, 0.34, 0.56, 7, '255,226,200', 0.4); },
    build(v) {
      const T = id('roof_tiles'), W = id('white_wool'), L = id('paper_lantern'), P = id('oak_log');
      const house = (x: number, z: number, y: number, up: number, w: number): void => { for (let i = 0; i <= w; i++) v.fill(x - w - 1 + i, y + up * i, z - 3, x + w + 1 - i, y + up * i, z, T); const lo = min(y - up * 4, y - up), hi = lo + 3; v.fill(x - w, lo, z - 3, x + w, hi, z - 1, W); for (const k of [-w, 0, w]) v.fill(x + k, lo, z - 1, x + k, hi, z - 1, P); v.put(x - 1, y - up * 2, z + 1, L).put(x + w, y - up, z + 1, L); };
      house(-5, -5, -3, 1, 3); house(5, -7, -2, 1, 3); house(0, -11, -1, 1, 3); house(5, -5, 9, -1, 3); house(-5, -8, 8, -1, 3); house(1, -12, 8, -1, 3);
    },
    up: 0xf0b8b0, down: 0xb090c0, amb: 0.65, key: { dir: [-0.7, 1, 0.9], col: 0xffe8c8, k: 0.85 }, rim: { dir: [0.7, 0.8, -1.3], col: 0xffd0a0, k: 1.6 }, lamps: [{ at: [-4, -3, -3.4], col: 0xffa050, k: 1.4, r: 7 }, { at: [6, -2, -5], col: 0xffa050, k: 1.4, r: 7 }],
    fog: { col: 0xd8848a, near: 11, far: 28 }, eye: [0, 3.6, 9.6], at: [0, 2.3, 0], fov: 40, who: { at: [0, 2.3, 0], yaw: -0.6, tilt: [0.42, -0.2], phase: 1.2, scale: [2.5, 1.85, 1.3][form] ?? 1.6 }, lift: 1.25, raise: 0.06,
    over(c, w, h) { motes(c, w, h, 158, 40, '255,230,190', 0.05, 0.85); edge(c, w, h, 0.4); } }),
  cog_owl: (form) => ({ // before the great face
    sky(c, w, h) {
      wash(c, w, h, [[0, '#141c30'], [0.6, '#2c4454'], [1, '#141a24']]); const X = w * 0.5, Y = h * 0.34, R = w * 0.42; glow(c, X, Y, R * 1.7, '255,214,130', 0.7); disc(c, X, Y, R, '#8a6428'); disc(c, X, Y, R * 0.95, '#f2deb0'); disc(c, X, Y, R * 0.74, '#e6cb94');
      c.save(); c.translate(X, Y); c.fillStyle = '#4a3418'; for (let i = 0; i < 12; i++) { c.save(); c.rotate(i * PI / 6); c.fillRect(-w * 0.012, -R * 0.92, w * 0.024, R * (i % 3 ? 0.11 : 0.16)); c.restore(); } for (const [a, l, t] of [[-1.15, 0.52, 0.03], [0.62, 0.84, 0.022]]) { c.save(); c.rotate(a); c.fillRect(-w * t / 2, -R * l, w * t, R * l); c.restore(); } c.restore();
    },
    build(v) {
      const B = id('clocktower_bricks'), P = id('brass_plate'); v.fill(-9, -3, -5, 9, -1, 3, id('clocktower_flags')); for (const x of [-6, -5, 5, 6]) v.fill(x, 0, -5, x, 12, -5, B); for (const x of [-4, 4]) v.fill(x, 0, -4, x, 1, -4, P).put(x, 2, -4, id('brass_lamp'));
      for (const [X, Y, R] of [[-5, 6, 2.6], [6, 3, 2.2]]) for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) { const d = hypot(a, b); if (d < R && d > 0.8 || (d < R + 0.9 && (a * b === 0 || abs(a) === abs(b)))) v.put(X + a, Y + b, -4, id(d < 1.5 ? 'tarnished_brass' : 'brass_plate')); }
      v.fill(0, -1, -1, 0, -1, -1, P); v.put(-3, 0, 0, id('great_candle')).put(3, 0, -1, id('great_candle')).put(3, 1, -1, id('great_candle')); for (const x of [-1, 0, 1]) v.put(x, 0, -1, P);
    },
    up: 0x90a8b8, down: 0x4a3c28, amb: 0.55, key: { dir: [-0.6, 1, 1], col: 0xffe6b8, k: 1 }, rim: { dir: [0.4, 0.8, -1.3], col: 0xffd890, k: 2 }, lamps: [{ at: [-3.4, 2, 0.6], col: 0xffb050, k: 1.4, r: 6 }, { at: [3.6, 3, -0.4], col: 0xffb050, k: 1.4, r: 6 }],
    ...EYE, fog: { col: 0x24384a, near: 12, far: 28 }, who: { at: [0, 1, -0.5], yaw: -0.35, act: 'perch', phase: 1.1, scale: [2.7, 2.2, 1.7][form] ?? 2 }, lift: 1.2,
    over(c, w, h) { motes(c, w, h, 168, 50, '255,230,170', 0.05, 0.85); edge(c, w, h, 0.5); } }),
  blocklet: (form) => ({ // on squared paper, where the painting stops and only the pencil goes on
    sky(c, w, h) {
      wash(c, w, h, [[0, '#4f8fd0'], [0.45, '#a8d0ec'], [0.66, '#f0e2c4'], [1, '#e8dcc2']]); clouds(c, w, h, 12, 0.08, 0.34, 6, '255,255,255', 0.75); range(c, w, h, 9, 0.66, 0.16, '110,150,120', 0.9); range(c, w, h, 4, 0.7, 0.1, '86,132,84', 1);
      // the right side was never coloured in: bare paper, torn along a slant
      const X = (y: number): number => w * (0.7 - y / h * 0.34 + sin(y / h * 31) * 0.012 + sin(y / h * 83) * 0.007);
      c.save(); c.beginPath(); c.moveTo(w, 0); for (let y = 0; y <= h; y += h / 90) c.lineTo(X(y), y); c.lineTo(w, h); c.closePath(); c.fillStyle = '#efe6d2'; c.fill(); c.clip();
      const u = w / 15; c.fillStyle = 'rgba(112,150,190,0.34)'; for (let x = 0; x < w; x += u) c.fillRect(floor(x), 0, max0(w / 420) + 1, h); for (let y = 0; y < h; y += u) c.fillRect(0, floor(y), w, max0(w / 420) + 1);
      c.strokeStyle = 'rgba(70,66,74,0.75)'; c.lineWidth = w / 150; c.lineJoin = 'round';
      c.beginPath(); c.arc(w * 0.84, h * 0.13, w * 0.075, 0, PI * 2); for (let i = 0; i < 10; i++) { const a = i * PI / 5; c.moveTo(w * 0.84 + sin(a) * w * 0.1, h * 0.13 + Math.cos(a) * w * 0.1); c.lineTo(w * 0.84 + sin(a) * w * 0.135, h * 0.13 + Math.cos(a) * w * 0.135); } c.stroke();
      c.beginPath(); c.moveTo(w * 0.45, h * 0.64); for (const [x, y] of [[0.56, 0.52], [0.62, 0.57], [0.74, 0.42], [0.86, 0.55], [0.92, 0.5], [1.02, 0.6]]) c.lineTo(w * x, h * y); c.stroke(); c.restore();
    },
    build(v) {
      const P = id('toy_paper'), cols = ['red', 'gold', 'sage', 'blue', 'plum', 'cream'], r = dice(31);
      v.fill(-10, -3, -13, 10, -1, 3, P); for (let x = -10; x <= 0; x++) for (let z = -13; z <= 3; z++) if (x + z * 0.35 < -2.4 + sin(z * 1.7) * 0.7) v.put(x, -1, z, id('toy_green_felt'));
      for (const [x, z, h] of [[-5, -5, 4], [-6, -5, 2], [-4, -7, 6], [-7, -7, 5], [-3, -10, 3], [-8, -4, 3]]) for (let y = 0; y < h; y++) v.put(x, y, z, id(`toy_block_${cols[floor(r() * cols.length)]}`));
      v.put(-4, 6, -7, id('toy_roof')).put(-5, 4, -5, id('toy_roof')); // and on the other side nobody has coloured them yet
      for (const [x, z, h] of [[4, -5, 3], [5, -5, 5], [6, -7, 7], [3, -9, 2], [7, -4, 2]]) for (let y = 0; y < h; y++) v.put(x, y, z, id(y === h - 1 && h > 3 ? 'toy_lines' : r() < 0.5 ? 'toy_blank' : 'toy_lines'));
      v.put(-3, 0, 0, id('toy_block_red')).put(3, 0, -1, id('toy_blank')); for (let z = -12; z < -3; z++) v.put(1, -1, z, id('toy_road'));
    },
    up: 0xc8dcf0, down: 0xb8a684, amb: 0.72, key: { dir: [-0.7, 1.1, 0.9], col: 0xfff0d0, k: 0.85 }, rim: { dir: [0.7, 0.9, -1.2], col: 0xfff4dc, k: 1.4 }, lamps: [],
    ...EYE, fog: { col: 0xe4dcc8, near: 13, far: 34 }, who: { at: [form === 2 ? 0.45 : 0, 0, form === 2 ? -1.6 : -0.4], yaw: -0.4, act: 'walk', phase: 0.9, scale: [2.9, 1.9, 1.4][form] ?? 2 }, lift: 1.15,
    over(c, w, h) { motes(c, w, h, 77, 26, '255,250,235', 0.05, 0.8); edge(c, w, h, 0.28); } }),
};
