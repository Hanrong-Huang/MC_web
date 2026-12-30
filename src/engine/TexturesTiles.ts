// The material tiles by name: which painter makes each and in which colours. `n` is
// the version for tiles that TileVariety lists with more than one.

import { mulberry32 } from './Noise';
import { Px, hex, mixC, pal, type RGB } from './TexturesKit';
import {
  COBBLE_R, GRASS_R, LEAF, SAND_R, SNOW_R, Steps, barkPx, bladeSteps, cells, cobbleSteps, dirtPx, fringe, grassSidePx, grassTopPx,
  gravelPx, leavesPx, lumps, planksPx, ringsPx, sandPx, snowPx, snowSidePx, stonePx,
} from './TexturesNature';
import {
  BASKET, BRICK_BOND, LONG_SHORT, andesitePx, bedrockPx, blackstonePx, blackstoneTopPx, bookshelfPx, calcitePx, castPx, chestPx, columnsPx, coursesPx, cutGemsPx,
  anvilPx, cactusPx, capPx, embersPx, heapPx, melonSidePx, melonTopPx, pumpkinSidePx, pumpkinTopPx, stemPx, ventPx, debrisSidePx, debrisTopPx, enchantSidePx, enchantTopPx, facetsPx, farmlandPx, furnacePx, glowstonePx, hayPx, icePx, ingotsPx, knitPx, limestonePx,
  magmaPx, mossOver, mudPx, netherrackPx, obsidianPx, orePx, ORE_NAMES, platePx, platesPx, shinglesPx, shroomlightPx, smearPx, soulSandPx, soulSoilPx,
  stepCutPx, stoneBricksPx, strataPx, tableSidePx, tableTopPx, tntPx, tuffPx, wartPx,
} from './TexturesBuilt';

type Make = (n: number) => Px;

// average biome tint applied to the untinted grass-side lip so it matches the tinted top
const SIDE_LIP = GRASS_R.map((g): RGB => [g[0] * 0.94, g[1], g[2] * 0.74]);

// --- woods: bark, end grain, boards, leaves ---------------------------------------------
export const OAK_R = pal(['#7a5c33', '#8b6c3e', '#9b7c4a', '#aa8a56', '#b99963', '#c9ab75']), OAK_SEAM = hex('#574022');
export const CHERRY_R = pal(['#b57f7d', '#c5938e', '#d4a59e', '#dfb6ad', '#e9c7bc', '#f3d9ce']), CHERRY_SEAM = hex('#8c5a5b');
export const MAPLE_R = pal(['#9c6238', '#ad7144', '#bc8050', '#ca905e', '#d6a06e', '#e3b484']), MAPLE_SEAM = hex('#74452a');
export const CRIMSON_R = pal(['#4a2036', '#5a2a43', '#6a3450', '#7b3f5e', '#8d4c6d', '#a25f80']), CRIMSON_SEAM = hex('#341427');
export const WARPED_R = pal(['#184542', '#205550', '#29665f', '#33786f', '#3f8a80', '#53a093']), WARPED_SEAM = hex('#10302e');
const OAK_BARK = pal(['#30241a', '#403022', '#51402c', '#625036', '#746042', '#87724f']);
const SPRUCE_BARK = pal(['#20150e', '#2c1e14', '#3a291b', '#4a3624', '#5c462f']);
const JUNGLE_BARK = pal(['#392a14', '#4a371c', '#5c4626', '#6e5631', '#81683e', '#95794a']);
const MAPLE_BARK = pal(['#453a35', '#574a42', '#695b51', '#7d6d61', '#927f71', '#a59283']);
const CHERRY_BARK = pal(['#2a1b20', '#38262b', '#483236', '#5a4044', '#6e5153', '#836466']);
const CRIMSON_BARK = pal(['#2f0c1b', '#421428', '#561f36', '#6b2a45', '#813857', '#98496b']);
const WARPED_BARK = pal(['#1d152b', '#292038', '#362c47', '#443957', '#544868', '#66597c']);

function birchBark(): Px {
  // smooth white skin with dark slits, each with a grey lip above, and a peeling curl
  const c = cells(3101, 5, 0.6, 1.6);
  const p = lumps(c, 3102, { tone: 3.2, vary: 0.4, light: 0.9 }).clean().px(pal(['#a9a79f', '#bebbb1', '#d0cdc3', '#dfdcd3', '#ebe9e1', '#f7f5ee']));
  for (const [x, y, w, h] of [[1, 2, 6, 1], [11, 5, 4, 1], [3, 8, 4, 2], [12, 10, 6, 1], [5, 13, 5, 1]]) {
    for (let i = 0; i < w; i++) { p.set(x + i, y - 1, '#b9b5aa'); for (let j = 0; j < h; j++) p.set(x + i, y + j, i === 0 || i === w - 1 ? '#6a675f' : '#2f2d2a'); p.set(x + i, y + h, '#f7f5ee'); }
  }
  for (let i = 0; i < 3; i++) { p.set(9 + i, 8 - (i >> 1), '#dccdb4'); p.set(9 + i, 9 - (i >> 1), '#b3a58e'); }
  return p;
}
function cherryBark(): Px {
  // polished dark bark ringed with pale pores
  const p = barkPx(CHERRY_BARK, 3111, { n: 6, ky: 0.15, gap: 0.3, light: 1 });
  for (const [x, y, w] of [[2, 1, 5], [11, 3, 4], [6, 6, 4], [14, 8, 5], [3, 10, 4], [9, 12, 5], [1, 14, 3]]) for (let i = 0; i < w; i++) { p.set(x + i, y, i === 0 || i === w - 1 ? '#8f6c6b' : '#b48f88'); p.mul(x + i, y + 1, 0.72); }
  return p;
}
function jungleBark(): Px {
  // long folds with pads of moss
  const p = barkPx(JUNGLE_BARK, 3121, { n: 6, ky: 0.22, gap: 0.45 });
  for (const [x, y] of [[4, 4], [11, 11]]) for (const [a, b, c] of [[0, 0, '#75883f'], [1, 0, '#647a35'], [2, 1, '#516529'], [0, 1, '#647a35'], [1, 1, '#516529'], [1, 2, '#3f4e20']] as [number, number, string][]) p.set(x + a, y + b, c);
  return p;
}
/** Fungus stalk: twisted fibres with a glowing vein running up through them. */
function stemBark(ramp: RGB[], glow: string[], seed: number): Px {
  const p = barkPx(ramp, seed, { n: 8, ky: 0.24, gap: 0.55 }), r = mulberry32(seed + 9);
  for (const x0 of [3, 11]) {
    let x = x0;
    for (let y = 0; y < 16; y++) {
      if (y > 11) x += Math.sign(x0 - x); else if (r() < 0.35) x += r() < 0.5 ? 1 : -1; // back in line for the block below
      const k = (y + x0) % 6;
      if (k === 5) continue;
      p.set(x, y, glow[k === 2 ? 2 : k === 1 || k === 3 ? 1 : 0]); p.mul(x + 1, y, 0.75);
    }
  }
  return p;
}
const blossom = (p: Px, seed: number): Px => {
  const r = mulberry32(seed);
  for (let i = 0; i < 5; i++) { const x = (r() * 16) | 0, y = (r() * 16) | 0; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) p.set(x + a, y + b, b === 1 || a === 1 ? '#f9d3e0' : '#fff2f6'); p.set(x, y, '#d9507f'); }
  return p;
};
const leafSet = (cols: string[], seed: number, shapes: string[][], c: number, r: number, holes = 0.9, boughs = 6): Make => (n) => leavesPx(pal(cols), seed + n * 17, shapes, c, r, holes, boughs);

const WOODS: Record<string, Make> = {
  log_side: () => barkPx(OAK_BARK, 113), log_top: () => ringsPx(OAK_BARK, pal(['#8a6b3e', '#a4844f', '#b5935c', '#c2a169']), 114),
  birch_log_side: birchBark, birch_log_top: () => ringsPx(pal(['#8f8c82', '#b9b5aa', '#d0cdc3', '#e4e1d8']), pal(['#ab966a', '#c4b07f', '#d5c290', '#e2d2a4']), 333),
  spruce_log_side: () => barkPx(SPRUCE_BARK, 334, { n: 15, ky: 0.6 }), spruce_log_top: () => ringsPx(SPRUCE_BARK, pal(['#5e4527', '#765a35', '#87683f', '#97784c']), 336),
  jungle_log_side: jungleBark, jungle_log_top: () => ringsPx(JUNGLE_BARK, pal(['#8a6033', '#a57c47', '#b68c54', '#c69c63']), 339),
  cherry_log_side: cherryBark, cherry_log_top: () => ringsPx(CHERRY_BARK, pal(['#b57f7d', '#cf9f99', '#e0b8ae', '#efd0c6']), 340),
  maple_log_side: () => barkPx(MAPLE_BARK, 412, { n: 7, ky: 0.16, gap: 0.55 }), maple_log_top: () => ringsPx(MAPLE_BARK, pal(['#a56a3c', '#be8453', '#d09a68', '#e0b283']), 341),
  crimson_stem_side: () => stemBark(CRIMSON_BARK, ['#a8283f', '#dd3c55', '#ff8592'], 8510), crimson_stem_top: () => ringsPx(CRIMSON_BARK, pal(['#5c2238', '#7e3350', '#95445f', '#ad5874']), 342),
  warped_stem_side: () => stemBark(WARPED_BARK, ['#1f8079', '#2fb3a5', '#84f5e2'], 8512), warped_stem_top: () => ringsPx(WARPED_BARK, pal(['#1a5552', '#287470', '#338d86', '#48a89f']), 343),
  planks: (n) => planksPx(OAK_R, OAK_SEAM, 1901, n), cherry_planks: (n) => planksPx(CHERRY_R, CHERRY_SEAM, 1911, n), maple_planks: (n) => planksPx(MAPLE_R, MAPLE_SEAM, 1921, n),
  crimson_planks: (n) => planksPx(CRIMSON_R, CRIMSON_SEAM, 1931, n), warped_planks: (n) => planksPx(WARPED_R, WARPED_SEAM, 1941, n),
  leaves: leafSet(['#27461c', '#325625', '#3e662e', '#4b7738', '#598843', '#6c9d54'], 206, LEAF.oak, 5, 5),
  birch_leaves: leafSet(['#48662f', '#557439', '#638344', '#719250', '#81a15d', '#97b471'], 435, LEAF.round, 6, 6),
  spruce_leaves: leafSet(['#13271a', '#1c3724', '#26462e', '#305538', '#3c6543', '#4f7a54'], 436, LEAF.needle, 5, 6),
  jungle_leaves: leafSet(['#1c3d18', '#275122', '#32632a', '#3f7635', '#4e8941', '#65a254'], 439, LEAF.broad, 4, 5, 0.8, 5),
  cherry_leaves: (n) => blossom(leavesPx(pal(['#b0607f', '#cb7c9c', '#df95b2', '#ebabc4', '#f5c3d6', '#fddde8']), 455 + n * 17, LEAF.round, 6, 6, 0.8, 5), 456 + n),
  maple_leaves: leafSet(['#561511', '#741f19', '#93291f', '#b13826', '#c94d2f', '#e57045'], 461, LEAF.star, 5, 5),
  orange_maple_leaves: leafSet(['#733810', '#925014', '#b0621b', '#c97724', '#de9132', '#f3b04e'], 463, LEAF.star, 5, 5),
  golden_maple_leaves: leafSet(['#765911', '#96761b', '#b59025', '#cfa932', '#e4c246', '#f6dc6c'], 465, LEAF.star, 5, 5),
  bamboo_leaves: leafSet(['#34521c', '#456826', '#588032', '#6e973f', '#86ae50', '#a5c96a'], 467, LEAF.needle, 5, 6, 0.9),
};

// --- ground --------------------------------------------------------------------------
const MYCELIUM_R = pal(['#5b4c5a', '#6d5d6c', '#7f6f7e', '#928292', '#a797a6', '#c4b6c2']);
const CRIMSON_MOSS = pal(['#4c0a0d', '#661113', '#821a1a', '#9d2723', '#b8382f', '#db5a48']), WARPED_MOSS = pal(['#0b3d39', '#114f49', '#18635b', '#21796e', '#2f9285', '#58c0ad']);
const RED_SAND_R = pal(['#96492a', '#a85932', '#b8683b', '#c67746', '#d28954', '#e09d68']);
const TUFTS = [4, 4, 5, 3, 3, 4, 6, 5, 4, 3, 3, 5, 7, 4, 3, 4];
const SANDSTONE_R = pal(['#b39a66', '#c6ae78', '#d5bf8a', '#e1cd9a', '#ecdcab', '#f5e9bf']), BEDS: [number, number, number][] = [[0, 4, 0.4], [4, 5, -0.2], [9, 3, -0.7], [12, 4, 0.2]];
const GROUND: Record<string, Make> = {
  grass_top: grassTopPx, grass_side: (n) => grassSidePx(n, SIDE_LIP), dirt: dirtPx, sand: (n) => sandPx(n), gravel: gravelPx, snow_top: snowPx, snow_side: snowSidePx,
  red_sand: (n) => sandPx(n + 4, RED_SAND_R), farmland_top: farmlandPx, mud: mudPx,
  clay: () => smearPx(pal(['#838a9b', '#929aa9', '#a0a7b4', '#adb4bf', '#bbc1ca']), 3),
  moss_block: (n) => bladeSteps(3201 + n * 7, 6, 6, 2, 5).px(pal(['#3b5121', '#48602a', '#567033', '#66813e', '#78934b', '#90aa5e'])),
  mycelium_top: (n) => bladeSteps(3211 + n * 7, 5, 6, 2, 5).px(MYCELIUM_R),
  mycelium_side: () => fringe(dirtPx(), 3213, MYCELIUM_R, TUFTS),
  crimson_nylium_top: (n) => bladeSteps(3221 + n * 7, 5, 5, 2, 5).px(CRIMSON_MOSS), warped_nylium_top: (n) => bladeSteps(3231 + n * 7, 5, 5, 2, 5).px(WARPED_MOSS),
  crimson_nylium_side: () => fringe(netherrackPx(), 3223, CRIMSON_MOSS, TUFTS), warped_nylium_side: () => fringe(netherrackPx(), 3233, WARPED_MOSS, TUFTS),
  ice: (n) => icePx(false, n), packed_ice: (n) => icePx(true, n),
  sandstone_top: () => smearPx(SANDSTONE_R, 3241, 2), red_sandstone_top: () => smearPx(RED_SAND_R, 3243, 2),
  sandstone_side: () => strataPx(SANDSTONE_R, 7, BEDS), red_sandstone_side: () => strataPx(RED_SAND_R, 9, BEDS),
};

// --- rock and ores --------------------------------------------------------------------
const TERRA = (cols: string[], seed: number, bands = false): Make => () => (bands ? strataPx(pal(cols), seed, [[0, 6, 0], [6, 4, -0.4], [10, 6, 0.3]], 2.4) : smearPx(pal(cols), seed, 2));
const coral = (cols: string[], seed: number): Make => () => {
  // folded like a brain: round ridges with a dimple running along each
  const c = cells(seed, 11), s = lumps(c, seed + 1, { tone: 3, vary: 0.5, light: 1.3, gap: 0.85 });
  for (let k = 0; k < 256; k++) if (c.edge[k] > 0.85 && Math.abs(c.dx[k] + c.dy[k]) < 0.5) s.v[k] = 1.4;
  return s.px(pal(cols));
};
const ROCK: Record<string, Make> = {
  stone: stonePx, cobble: (n) => cobbleSteps(1201 + n * 31).px(COBBLE_R), mossy_cobble: () => mossOver(cobbleSteps(1201).px(COBBLE_R), 2013, 0.42), bedrock: bedrockPx, obsidian: obsidianPx,
  andesite: andesitePx, tuff: tuffPx, calcite: calcitePx, limestone: limestonePx,
  dripstone_block: () => barkPx(pal(['#5d463b', '#725748', '#876a59', '#9b7d6a', '#af917d', '#c2a692']), 2161, { n: 7, ky: 0.3, gap: 0.4, light: 1 }),
  netherrack: netherrackPx, magma: magmaPx, glowstone: glowstonePx, soul_sand: soulSandPx, soul_soil: soulSoilPx, blackstone: blackstonePx, blackstone_top: blackstoneTopPx, shroomlight: shroomlightPx,
  nether_wart_block: (n) => wartPx(pal(['#470405', '#5c0807', '#751010', '#8f1a17', '#a82722', '#c23a30']), 8520 + n * 7), warped_wart_block: (n) => wartPx(pal(['#063d3a', '#0a514c', '#106860', '#178076', '#22988c', '#38b3a5']), 8521 + n * 7),
  basalt_side: () => columnsPx(pal(['#232429', '#34353b', '#44454c', '#55565d', '#686970', '#7e7f84']), 9, [4, 5, 3, 4]),
  // the columns seen from above
  basalt_top: () => lumps(cells(2283, 9), 2284, { tone: 3, vary: 0.4, light: 0.5, gap: 0.95 }).clean().px(pal(['#26272c', '#393a40', '#494a51', '#5a5b62', '#6b6c73', '#7e7f84'])),
  ancient_debris_side: () => debrisSidePx(pal(['#2f1f1a', '#443029', '#594138', '#6f5347', '#876858', '#a2806d'])), ancient_debris_top: () => debrisTopPx(pal(['#2f1f1a', '#443029', '#594138', '#6f5347', '#876858', '#a2806d'])),
  terracotta: TERRA(['#7f4430', '#8d4f38', '#9a5b41', '#a7684b', '#b57858'], 6), red_terracotta: TERRA(['#75291f', '#853326', '#933f2f', '#a24c3a', '#b25c48'], 12, true), yellow_terracotta: TERRA(['#9b6a20', '#ae7c28', '#be8c32', '#cd9c40', '#dcae55'], 14, true),
  pink_coral_block: coral(['#7f3059', '#a04472', '#c05c8b', '#da7aa5', '#ee9dbe', '#fcc6db'], 4130), orange_coral_block: coral(['#8a3a1e', '#ab4c29', '#ca6536', '#e4824a', '#f5a268', '#ffc795'], 4131),
  yellow_coral_block: coral(['#83681f', '#a68628', '#c5a334', '#deba46', '#f0d364', '#fdea94'], 4132), purple_coral_block: coral(['#4a2b70', '#633d90', '#7f54ae', '#9b70c8', '#b892de', '#d6baf0'], 4133),
  blue_coral_block: coral(['#1f3f7c', '#2c569c', '#3c70bb', '#558ed3', '#7baee6', '#acd0f6'], 4134),
};
for (const o of ORE_NAMES) ROCK[o] = () => orePx(o, o.startsWith('nether') ? netherrackPx() : stonePx());

// --- built ------------------------------------------------------------------------------
const WOOL_R = pal(['#aeb2bf', '#c2c5cf', '#d5d7dd', '#e4e5e7', '#f1f0ee', '#fdfcf8']);
const BUILT: Record<string, Make> = {
  cactus_side: () => cactusPx(false), cactus_top: () => cactusPx(true), pumpkin_side: pumpkinSidePx, pumpkin_top: pumpkinTopPx, melon_side: melonSidePx, melon_top: melonTopPx,
  compost: () => heapPx(pal(['#2c1e12', '#412d1b', '#553b24', '#6a4b2f', '#806041']), ['#7d9a3a', '#5c7a28', '#a07a34'], 0.35, 2591), compost_ready: () => heapPx(pal(['#2c1e12', '#412d1b', '#553b24', '#6a4b2f', '#806041']), ['#efece2', '#d8d4c6'], 0.5, 2593),
  campfire_ash: embersPx, anvil: () => anvilPx(false), anvil_top: () => anvilPx(true), steam_vent_top: () => ventPx(true), steam_vent_side: () => ventPx(false),
  red_mushroom_block: () => capPx(true), brown_mushroom_block: () => capPx(false), mushroom_stem: stemPx,
  bricks: () => coursesPx(pal(['#6e2c22', '#84392b', '#984a37', '#aa5b44', '#bd7156', '#cf886a']), hex('#4e3a36'), BRICK_BOND, 2001),
  stone_bricks: stoneBricksPx, mossy_stone_bricks: () => mossOver(stoneBricksPx(), 2009, 0.45),
  nether_bricks: () => coursesPx(pal(['#1f0d12', '#2c141a', '#3a1c22', '#48252b', '#5a3238']), hex('#10060a'), LONG_SHORT, 2005),
  prismarine_bricks: () => coursesPx(pal(['#3f7a70', '#4f8f82', '#60a394', '#74b5a4', '#8cc7b5', '#a8dac8']), hex('#2b5a54'), BASKET, 2007),
  smooth_stone: () => platePx(pal(['#6b6e75', '#8a8c90', '#9b9c9d', '#a9a9a7', '#b6b5b0', '#c7c5be']), 2411), smooth_stone_slab_side: () => platePx(pal(['#6b6e75', '#8a8c90', '#9b9c9d', '#a9a9a7', '#b6b5b0', '#c7c5be']), 2413, true),
  quartz_block: () => platePx(pal(['#b9b1a8', '#d2cbc1', '#e0dad1', '#eae5dd', '#f3efe8', '#fdfbf6']), 2421),
  iron_block: () => platesPx(pal(['#6e747c', '#8d939a', '#aeb3b8', '#c3c7ca', '#d6d8d9', '#e8e9e8', '#fbfaf6']), 1),
  gold_block: () => ingotsPx(pal(['#8a5a10', '#b98018', '#dda628', '#f2c33a', '#fbdc62', '#fff0a0', '#fffbdc']), 2),
  diamond_block: () => cutGemsPx(pal(['#12706e', '#1f938d', '#35b5ab', '#55d3c7', '#86ebdf', '#bcf9f1', '#f0fffc'])),
  emerald_block: () => stepCutPx(pal(['#0a5a30', '#128044', '#1fa558', '#36c56f', '#66e094', '#a6f5c0', '#e4ffec'])),
  copper_block: () => shinglesPx(pal(['#7a3a24', '#a85638', '#cb7250', '#e08e68', '#efab86', '#fbcbaa']), 4),
  coal_block: () => facetsPx(pal(['#0d0e12', '#16181d', '#20232a', '#2c3038', '#3f4551', '#606977']), 11, 8),
  redstone_block: () => facetsPx(pal(['#640a05', '#8c120a', '#b41d11', '#d62d1c', '#f05236', '#ff9474']), 13, 9, 1.2, 1.7),
  amethyst_block: () => facetsPx(pal(['#55378f', '#6c4aa8', '#8662c2', '#a07cd8', '#bf9fec', '#e6d3ff']), 17, 8, 1.2, 1.7),
  lapis_block: () => {
    // polished blue stone with threads of gold
    const p = facetsPx(pal(['#152f82', '#1f3f9c', '#2a51b6', '#3a66cc', '#5684e0', '#82a8f4']), 19, 7, 0.9, 1.2, 0.7);
    for (const [x, y] of [[3, 4], [4, 5], [5, 5], [6, 6], [11, 10], [12, 11], [12, 12], [10, 9], [13, 2], [2, 13]]) { p.set(x, y, '#f0cf6a'); p.mul(x + 1, y + 1, 0.8); }
    return p;
  },
  netherite_block: () => castPx(pal(['#1b1a1e', '#2a282d', '#38363b', '#48454b', '#5a565c', '#74706f']), 8, hex('#a89a8a')),
  table_top: tableTopPx, table_side: () => tableSidePx(false), table_front: () => tableSidePx(true),
  furnace_top: () => furnacePx('top'), furnace_side: () => furnacePx('side'), furnace_front: () => furnacePx('front'), furnace_front_on: () => furnacePx('on'),
  chest_top: () => chestPx('top'), chest_side: () => chestPx('side'), chest_front: () => chestPx('front'),
  bookshelf: bookshelfPx, hay_side: () => hayPx(false), hay_top: () => hayPx(true), tnt_top: () => tntPx(true), tnt_side: () => tntPx(false),
  enchanting_table_top: enchantTopPx, enchanting_table_side: enchantSidePx, wool: () => knitPx(WOOL_R),
};

/** Wool dyed `col`: shadows lean cold and lights warm, so the stitches stay readable. */
export function dyedWoolPx(col: string): Px {
  const c = hex(col), dark = mixC(c, [18, 14, 48], 0.42), light = mixC(c, [255, 246, 224], 0.26);
  return knitPx([0, 0.28, 0.52, 0.72, 0.88, 1].map((t) => (t < 0.72 ? mixC(dark, c, t / 0.72) : mixC(c, light, (t - 0.72) / 0.28))));
}

export const MATERIAL_TILES: Record<string, Make> = { ...GROUND, ...ROCK, ...WOODS, ...BUILT };
export { SAND_R, SNOW_R, Steps };
