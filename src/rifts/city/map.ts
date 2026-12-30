// The Inverted City: the Broken Bridge and the Night Market.
// Two cities face each other over 18 blocks of air; the player walks toward -z,
// now on one, now on the other. Everything is placed by hand here with the
// builders in kit.ts; the named marks are what level.ts and scene.ts go by.
//
//   z 376..352 arrival   351..312 bridge (fallen 339..326)   311..264 courtyard, wall house
//   263..246 covered bridge   245..226 garden   225..184 islands   190..166 camp
//   169..150 lane   149..126 arena 1   125..114   113..90 arena 2   89..76 (fallen 87..78)
//   75..50 arena 3   49..40   39..10 end square and the city gate   (on: map2.ts)

import { B } from '../../engine/Blocks';
import type { RiftMap } from '../build';
import { Face, HIGH, hush, LOW, rnd } from './kit';
import { LOWER, UPPER, across, campfire, ends, foes, gate, lane, row, square, torn } from './streets';
import { courtyard, gatehouse, waterway } from './map2';

export function buildCity(m: RiftMap): void {
  const L = new Face(m, 1, LOWER), U = new Face(m, -1, UPPER);
  m.split = (LOW + HIGH) / 2; // (loose things fall to the nearer city)
  bridge(L, U);
  market(L, U);
  waterway(L, U);
  gatehouse(L, U);
  courtyard(L, U);
  const all: [number, number][] = [[48, 371], [48, 150], [48, 126], [52, 125], [52, 114], [57, 112], [57, 90], [55, 89], [55, 76], [48, 74], [48, -8]];
  L.way(...all); U.way(...all);
  L.foundations(8);
  U.foundations(8);
  hush(m);
  // two pieces of the story lie on the way
  L.mark('shard:1', 40.5, 0, 303.5); L.mark('shard:2', 38.5, 0, 186.5);
}

function bridge(L: Face, U: Face): void {
  // --- arrival: a plaza with the light gate at your back
  L.pave(37, 352, 60, 376);
  gate(L, 48, 372, 'gate');
  L.parapet(37, 352, 37, 376); L.parapet(60, 352, 60, 376); L.parapet(37, 376, 60, 376);
  L.parapet(37, 352, 42, 352); L.parapet(55, 352, 60, 352);
  L.tree(40, 364, 0); L.tree(57, 361, 1); L.tree(41, 373, 2);
  L.put(44, 0, 368, B.STONE_LANTERN); L.put(53, 0, 368, B.STONE_LANTERN); L.put(44, 0, 358, B.STONE_LANTERN); L.put(53, 0, 358, B.STONE_LANTERN);
  L.lamp(44, 353); L.lamp(53, 353);
  L.crates(56, 368, 3); L.crates(39, 356, 5, 4);
  L.mark('start', 48.5, 0, 363.5, 0);

  // --- the bridge, and the middle it has lost
  L.pave(43, 340, 53, 351); L.pave(39, 312, 57, 325);
  torn(L, 39, 57, 324, 1, 3);
  for (const z of [340, 325]) torn(L, z === 340 ? 43 : 39, z === 340 ? 53 : 57, z, z === 340 ? 1 : -1, z);
  L.railing(43, 342, 43, 351); L.railing(53, 342, 53, 351);
  L.railing(39, 312, 39, 322); L.railing(57, 312, 57, 322); U.railing(41, 338, 41, 353); U.railing(55, 338, 55, 353);
  L.lamp(43, 349); L.lamp(53, 349); L.lamp(43, 342, true); L.lamp(53, 342, true);
  L.lamp(42, 321); L.lamp(54, 321); L.lamp(42, 314); L.lamp(54, 314);
  for (const [z0, z1] of [[344, 348], [316, 320]]) L.box(46, -26, z0, 50, -2, z1, B.STONE_BRICKS);
  L.mark('gap1', 48.5, 0, 343.5, 0);

  // the street overhead, whole
  U.pave(39, 286, 57, 376);
  row(U, 31, 38, 307, 376, 3, 1); row(U, 58, 65, 307, 376, 1, 2);
  for (const z of [370, 358, 334]) { U.lamp(42, z); U.lamp(54, z); }
  for (const z of [345, 318]) { U.lamp(42, z, true); U.lamp(54, z, true); }
  U.stall(40, 350, 3, 5, 0); U.stall(56, 326, 1, 5, 1); U.tree(43, 364, 0); U.crates(55, 342, 7);
  U.parapet(39, 376, 57, 376);
  U.rope(38, 7, 352, 58, 7, 349); U.rope(38, 7, 332, 58, 7, 335);
  U.tower(26, 346, 4, 3);

  // --- over your head a house bars the way: come down again
  across(U, 38, 58, 300, 306);
  L.pave(38, 286, 58, 311);
  row(L, 30, 37, 286, 311, 3, 3); row(L, 59, 66, 286, 311, 1, 4);
  L.tree(42, 306, 1); L.crates(56, 305, 9); L.stall(57, 294, 1, 5, 2); L.crook(40, 298, 3); L.crook(56, 300, 1);
  L.rope(37, 7, 303, 59, 7, 300);

  // --- a wall on the floor side
  across(L, 38, 58, 282, 288);
  L.lamp(43, 291, true); L.lamp(53, 291, true);
  L.mark('gap2', 48.5, 0, 293.5, 0);
  U.pave(39, 262, 57, 299);
  row(U, 31, 38, 281, 299, 3, 5); row(U, 58, 65, 262, 299, 1, 6);
  U.lamp(43, 295, true); U.lamp(53, 295, true); U.lamp(42, 284); U.lamp(54, 284);
  U.stall(56, 276, 1, 5, 3); U.crates(41, 289, 11);

  // a quiet side street up there, and a roof terrace below it that nothing else leads to
  U.pave(27, 264, 38, 280);
  U.parapet(27, 264, 27, 280); U.parapet(28, 264, 38, 264); U.house(28, 37, 278, 280, 3, 1, 90, { flat: true, plain: true });
  U.lamp(30, 266, true); U.lamp(30, 275, true);
  L.pave(27, 264, 37, 281, B.STONE_BRICKS); L.parapet(27, 264, 37, 264); L.parapet(27, 281, 37, 281);
  L.house(27, 36, 266, 280, 3, 2, 33, { flat: true });
  L.box(27, 5, 266, 36, 5, 280, B.SMOOTH_STONE);
  for (let z = 266; z <= 280; z++) for (let x = 27; x <= 36; x++) if (x === 27 || x === 36 || z === 266 || z === 280) L.put(x, 6, z, (x + z) % 3 ? B.CRIMSON_FENCE : L.s.trim);
  L.put(29, 6, 268, B.STONE_LANTERN); L.put(34, 6, 268, B.STONE_LANTERN); L.put(29, 6, 278, B.STONE_LANTERN); L.put(34, 6, 278, B.STONE_LANTERN);
  L.box(30, 6, 272, 32, 6, 274, B.GOLD_BLOCK); L.box(30, 6, 272, 30, 6, 274, B.STONE_BRICK_SLAB); L.box(32, 6, 272, 32, 6, 274, B.STONE_BRICK_SLAB); L.box(31, 6, 272, 31, 6, 274, B.CHISELED_STONE_BRICKS);
  L.mark('treasure', 31.5, 7, 273.5, 0);

  // --- the street above has lost its middle; below, a roofed bridge catches whoever turns too soon
  L.pave(38, 264, 58, 281); row(L, 59, 66, 264, 281, 1, 7);
  L.tree(55, 275, 0); L.lamp(43, 279); L.crook(40, 268, 3); L.crates(56, 267, 13);
  L.parapet(38, 264, 42, 264); L.parapet(54, 264, 58, 264);
  torn(U, 39, 57, 262, 1, 7);
  U.lamp(43, 266, true); U.lamp(53, 266, true);
  U.mark('gap3', 48.5, 0, 267.5, 0);
  covered(L, 43, 53, 246, 263);

  // --- a garden below, a sunken one above: leave the edge, and turn in the air
  L.pave(38, 226, 58, 245);
  row(L, 30, 37, 229, 245, 3, 8); row(L, 59, 66, 229, 245, 1, 9);
  L.parapet(38, 245, 42, 245); L.parapet(54, 245, 58, 245); L.parapet(38, 226, 38, 228); L.parapet(58, 226, 58, 228);
  L.tree(42, 240, 2); L.tree(54, 237, 0); L.put(43, 0, 232, B.STONE_LANTERN); L.put(53, 0, 244, B.STONE_LANTERN);
  torn(L, 39, 57, 226, 1, 13);
  L.lamp(42, 229, true); L.lamp(54, 229, true);
  L.mark('gap4', 48.5, 0, 230.5, 0);
  row(U, 31, 38, 222, 248, 3, 10); row(U, 58, 65, 222, 248, 1, 11);
  sunken(U, 39, 57, 222, 248);

  // --- islands, one face after the other
  U.pave(40, 209, 56, 221);
  U.parapet(40, 209, 40, 221); U.parapet(56, 209, 56, 221);
  U.lamp(42, 219); U.lamp(54, 219); U.lamp(43, 211, true); U.lamp(53, 211, true); U.rope(40, 6, 220, 56, 6, 219); U.crates(54, 215, 28, 3);
  torn(U, 41, 55, 209, 1, 17);
  U.mark('gap5', 48.5, 0, 213.5, 0);

  L.pave(41, 197, 53, 214);
  L.parapet(41, 197, 41, 214); L.railing(53, 197, 53, 214); torn(L, 42, 52, 214, -1, 19); torn(L, 42, 52, 197, 1, 21);
  L.tree(44, 206, 2); L.put(51, 0, 211, B.STONE_LANTERN); L.lamp(43, 199, true); L.lamp(52, 199, true); L.crates(43, 211, 15, 3);
  L.mark('gap6', 48.5, 0, 201.5, 0);

  U.pave(42, 191, 57, 202); U.pave(37, 184, 59, 190);
  U.railing(42, 191, 42, 202); U.parapet(57, 191, 57, 202); U.parapet(37, 184, 37, 191); U.parapet(59, 184, 59, 191); U.parapet(37, 191, 42, 191); U.parapet(57, 191, 59, 191); torn(U, 43, 56, 202, -1, 23);
  U.stall(55, 192, 1, 5, 6); U.lamp(44, 187, true); U.lamp(54, 187, true); U.tree(41, 187, 0); U.crates(44, 196, 27, 3);
  U.mark('gap7', 48.5, 0, 189.5, 0);

  // --- the camp before the market
  L.pave(37, 166, 59, 190);
  torn(L, 42, 54, 190, -1, 25);
  row(L, 29, 36, 166, 188, 3, 12); row(L, 59, 66, 166, 188, 1, 13);
  L.parapet(37, 190, 41, 190); L.parapet(55, 190, 59, 190);
  L.box(37, 0, 166, 42, 0, 171, B.STONE_BRICKS); L.box(54, 0, 166, 58, 0, 171, B.STONE_BRICKS);
  L.house(37, 42, 166, 171, 3, 2, 60); L.house(54, 58, 166, 171, 1, 2, 61);
  campfire(L, 41, 180);
  L.box(39, 0, 178, 39, 0, 182, B.OAK_STAIRS, 1);
  L.put(41, 0, 183, B.OAK_STAIRS, 2); L.put(42, 0, 183, B.OAK_STAIRS, 2);
  L.tree(56, 184, 1); L.crates(56, 176, 17); L.crook(39, 185, 3); L.lamp(44, 173); L.lamp(52, 173);
  L.rope(37, 6, 183, 58, 6, 180); L.rope(37, 6, 176, 58, 6, 174);
  L.arch(43, 53, 169, 5);
  L.mark('camp:market', 48.5, 0, 172.5, 0);
  L.mark('camp:gate', 55.5, 0, 88.5, 0);
  // above it the way is barred, so everyone comes past the fire
  U.pave(38, 177, 58, 183); across(U, 38, 58, 170, 176);
  row(U, 30, 37, 170, 183, 3, 14); row(U, 59, 66, 170, 183, 1, 15);
}

/** A bridge with a roof: posts, rails, lit from inside. */
function covered(f: Face, x0: number, x1: number, z0: number, z1: number): void {
  const s = f.s, mid = (x0 + x1) >> 1;
  f.pave(x0, z0, x1, z1, B.PLANKS);
  f.railing(x0, z0, x0, z1, 4); f.railing(x1, z0, x1, z1, 4);
  for (let z = z0; z <= z1; z += 4) for (const x of [x0, x1]) for (let h = 0; h <= 4; h++) f.put(x, h, z, h ? B.RED_TERRACOTTA : s.trim);
  for (let z = z0; z <= z1; z++) {
    for (let x = x0; x <= x1; x++) f.put(x, 5, z, x === x0 || x === x1 ? s.beam : s.roof);
    f.put(x0 - 1, 5, z, s.stairs, 3); f.put(x1 + 1, 5, z, s.stairs, 1);
    f.put(x0 + 1, 6, z, s.stairs, 3); f.put(x1 - 1, 6, z, s.stairs, 1);
    for (let x = x0 + 2; x <= x1 - 2; x++) f.put(x, 6, z, s.roof);
    f.put(mid, 7, z, s.slab);
  }
  for (let z = z0 + 2; z <= z1; z += 5) f.put(mid, 4, z, B.PAPER_LANTERN);
  for (const z of [z0 + 4, z0 + 12]) f.box(x0 + 4, -22, z, x1 - 4, -2, z + 2, B.STONE_BRICKS);
}

/** A garden four blocks down, from house front to house front: fall in, and
 *  the only way out is back over. x0..x1 is the open part, z0 and z1 its rims. */
function sunken(f: Face, x0: number, x1: number, z0: number, z1: number): void {
  const s = f.s, deep = 4, mid = (x0 + x1) >> 1;
  for (let z = z0; z <= z1; z++) for (let x = x0 - 1; x <= x1 + 1; x++) {
    const side = x < x0 || x > x1, wall = side || z === z0 || z === z1;
    f.dug(x, z);
    if (!side || !f.get(x, -1, z)) f.put(x, -1, z, wall ? s.trim : B.AIR);
    for (let h = -2; h >= -deep; h--) f.put(x, h, z, wall ? s.base : B.AIR);
    f.put(x, -deep - 1, z, wall ? s.base : Math.abs(x - mid) <= 1 ? s.path : rnd(x, z, 31) < 0.8 ? B.MOSS_BLOCK : s.trim);
    f.put(x, -deep - 2, z, s.body(x, z, -6));
  }
  const big = z1 - z0 > 15;
  if (big) for (const [x, z] of [[x0 + 3, z0 + 5], [x1 - 3, z0 + 11], [x0 + 3, z0 + 18], [x1 - 3, z1 - 4]]) {
    for (let h = -deep; h <= -1; h++) f.put(x, h, z, s.log);
    for (let h = -2; h <= 1; h++) for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++)
      if (Math.hypot(dx, dz) + rnd(x + dx, z + dz, h + 9) * 0.8 < [2.4, 2.8, 2.3, 1.4][h + 2] && !f.get(x + dx, h, z + dz)) f.put(x + dx, h, z + dz, s.leaves[0]);
    f.m.mark('leaves', x + 0.5, f.y(0) + 0.5, z + 0.5, f.up > 0 ? 0 : 1);
  }
  for (let z = z0 + 2; z < z1; z += big ? 6 : 3) for (const x of [x0 + (big ? 5 : 1), x1 - (big ? 5 : 1)]) {
    f.put(x, -deep, z, s.trim); f.put(x, -deep + 1, z, z < z0 + 4 || !big ? B.BLUE_PAPER_LANTERN : B.PAPER_LANTERN);
  }
  if (!big) { f.box(x0 + 2, -deep, z1 - 1, x0 + 3, -deep, z1 - 1, B.HAY_BALE); }
}

// --- the Night Market ---------------------------------------------------------------------

function market(L: Face, U: Face): void {
  // --- the lane in: stalls on both faces
  lane(L, U, 43, 53, 150, 165, 20);
  U.pave(43, 166, 53, 169); row(U, 35, 42, 166, 169, 3, 22); row(U, 54, 61, 166, 169, 1, 23);
  L.stall(43, 158, 3, 5, 0); L.stall(53, 152, 1, 5, 1); L.lamp(43, 165); L.lamp(53, 160);
  U.stall(53, 160, 1, 5, 2); U.stall(43, 152, 3, 5, 3); U.lamp(43, 159); U.lamp(53, 158);
  L.rope(42, 6, 163, 54, 6, 162); L.rope(42, 6, 156, 54, 6, 155); U.rope(42, 6, 160, 54, 6, 159);

  // --- arena 1: the well square
  square(L, U, 36, 60, 126, 149, 24);
  ends(L, U, 36, 60, 149, 43, 53, 1); ends(L, U, 36, 60, 126, 47, 57, 2);
  well(L, 48, 134); // the well, and overhead its twin
  well(U, 48, 142);
  L.stall(39, 130, 0, 5, 4); L.stall(40, 144, 2, 5, 5); L.crates(56, 133, 21); L.crates(57, 144, 22); L.tree(56, 139, 1);
  U.stall(52, 131, 0, 5, 6); U.stall(53, 146, 2, 5, 7); U.crates(40, 133, 23); U.crates(39, 144, 24); U.tree(40, 138, 0);
  for (const [x, z] of [[38, 137], [58, 129], [58, 148], [38, 128]]) { L.lamp(x, z); U.lamp(96 - x, z); }
  L.rope(35, 7, 146, 61, 7, 144); L.rope(35, 7, 131, 61, 7, 133); U.rope(35, 7, 142, 61, 7, 140);
  foes(L, U, 1, 48, 138, [[-5, -6], [5, -8], [-6, 3], [6, 5], [0, -9], [0, 8], [8, -2]], [[5, -6], [-5, -8], [6, 3], [-6, 5], [0, -9], [0, 8], [8, 0]]);

  // --- the lane bends right
  lane(L, U, 47, 57, 114, 125, 26);
  L.stall(47, 117, 3, 5, 8); U.stall(57, 117, 1, 5, 9); L.lamp(57, 124); L.lamp(57, 116); U.lamp(47, 122); U.lamp(47, 115);
  L.rope(46, 6, 121, 58, 6, 120); U.rope(46, 6, 118, 58, 6, 117);

  // --- arena 2: the tea garden
  square(L, U, 45, 69, 90, 113, 28);
  ends(L, U, 45, 69, 113, 47, 57, 3); ends(L, U, 45, 69, 90, 50, 60, 4);
  pavilion(L, 57, 102); pavilion(U, 57, 102);
  L.tree(48, 95, 2); L.tree(66, 109, 0); U.tree(66, 95, 0); U.tree(48, 109, 0);
  L.crates(65, 95, 31); L.crates(49, 108, 32); U.crates(49, 95, 33); U.crates(65, 108, 34);
  L.stall(68, 100, 1, 5, 10); L.stall(46, 100, 3, 5, 11); U.stall(68, 100, 1, 5, 12); U.stall(46, 100, 3, 5, 13);
  for (const [x, z] of [[62, 92], [52, 111], [62, 112], [52, 92]]) { L.lamp(x, z); U.lamp(x, z); }
  L.rope(44, 7, 111, 70, 7, 109); L.rope(44, 7, 94, 70, 7, 96); U.rope(44, 7, 106, 70, 7, 107);
  foes(L, U, 2, 57, 102, [[-7, -5], [7, -6], [-7, 5], [7, 6], [0, -9], [0, 9], [-3, 7], [4, -8]], [[7, -3], [-7, -4], [7, 4], [-7, 4], [0, -9], [0, 9], [3, 7], [-4, -8]]);

  // --- the lane has sunk away below (no fall to your death in the market): over it, and a loft for those who look
  lane(L, U, 50, 60, 76, 89, 30, true);
  U.pave(41, 76, 49, 89); U.parapet(41, 76, 41, 89); U.parapet(42, 76, 49, 76); U.parapet(42, 89, 49, 89);
  U.lamp(43, 78, true); U.lamp(43, 87, true); U.tree(45, 86, 0); U.crates(45, 78, 51, 3);
  sunken(L, 50, 60, 78, 87);
  L.lamp(50, 89, true); L.lamp(60, 89, true); U.lamp(50, 89); U.lamp(60, 76, true); U.lamp(50, 76, true); U.stall(60, 81, 1, 5, 14);
  U.rope(49, 6, 84, 61, 6, 83);
  loft(L, 42, 49, 78, 87);

  // --- arena 3: the dyers' yard
  square(L, U, 36, 60, 50, 75, 32);
  ends(L, U, 36, 60, 75, 50, 60, 5); ends(L, U, 36, 60, 50, 43, 53, 6);
  dyers(L, 48, 62); dyers(U, 48, 62);
  L.tree(39, 71, 1); L.tree(57, 54, 2); U.tree(39, 54, 0); U.tree(56, 70, 0);
  L.crates(57, 69, 41); L.crates(39, 55, 42); U.crates(57, 55, 43); U.crates(39, 69, 44);
  L.stall(37, 60, 3, 5, 15); L.stall(59, 60, 1, 5, 16); U.stall(37, 60, 3, 5, 17); U.stall(59, 60, 1, 5, 18);
  for (const [x, z] of [[45, 73], [55, 52], [41, 52], [48, 74]]) { L.lamp(x, z); U.lamp(x, z); }
  L.rope(35, 7, 72, 61, 7, 70); L.rope(35, 7, 53, 61, 7, 55); U.rope(35, 7, 66, 61, 7, 68);
  foes(L, U, 3, 48, 62, [[-7, -7], [7, -3], [-8, 5], [7, 5], [0, -10], [0, 10], [-3, 8], [3, -8]], [[7, -7], [-7, -3], [8, 5], [-7, 5], [0, -10], [0, 10], [3, 8], [-3, -8]]);

  // --- the last lane, and the square before the city gate
  lane(L, U, 43, 53, 40, 49, 34);
  L.stall(43, 42, 3, 5, 19); U.stall(53, 42, 1, 5, 20); L.lamp(53, 48); U.lamp(43, 48);
  L.rope(42, 6, 45, 54, 6, 44);
  for (const f of [L, U]) {
    f.pave(37, 16, 59, 39);
    const k = f.up > 0 ? 0 : 50;
    row(f, 29, 36, 16, 39, 3, 36 + k); row(f, 60, 67, 16, 39, 1, 37 + k);
    cityGate(f);
    for (const x of [42, 54]) { f.tree(x, 34, x); f.lamp(x, 28); f.lamp(x, 21); }
  }
  ends(L, U, 37, 59, 39, 43, 53, 7);
  L.mark('camp:water', 48.5, 0, 23.5, 0);
  L.rope(36, 7, 36, 60, 7, 35); L.rope(36, 7, 27, 60, 7, 26); U.rope(36, 7, 31, 60, 7, 32);
}

/** A round well under a little roof. */
function well(f: Face, x: number, z: number): void {
  const s = f.s;
  for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {
    const c = Math.abs(dx) === 2 && Math.abs(dz) === 2, rim = Math.abs(dx) === 2 || Math.abs(dz) === 2;
    if (c) { for (let h = 0; h <= 3; h++) f.put(x + dx, h, z + dz, h ? s.log : s.trim); } else if (rim) f.put(x + dx, 0, z + dz, s.base);
    else f.put(x + dx, 0, z + dz, B.SEA_LANTERN);
    f.put(x + dx, 4, z + dz, s.roof);
  }
  for (let d = -3; d <= 3; d++) {
    f.put(x + d, 4, z - 3, s.stairs, 2); f.put(x + d, 4, z + 3, s.stairs, 0);
    if (Math.abs(d) < 3) { f.put(x - 3, 4, z + d, s.stairs, 3); f.put(x + 3, 4, z + d, s.stairs, 1); }
  }
  f.box(x - 1, 5, z - 1, x + 1, 5, z + 1, s.roof); f.put(x, 6, z, s.trim);
  f.put(x, 3, z, B.PAPER_LANTERN);
}

/** An open tea house: a low deck, posts, tables. Its corners are cover, its middle is not a trap. */
function pavilion(f: Face, x: number, z: number): void {
  const s = f.s, r = 3;
  f.pave(x - r, z - r, x + r, z + r, s.plank);
  for (const dx of [-r, r]) for (const dz of [-r, r]) {
    for (let h = 0; h <= 3; h++) f.put(x + dx, h, z + dz, h ? B.RED_TERRACOTTA : s.trim);
    f.put(x + dx - Math.sign(dx), 0, z + dz, s.fence); f.put(x + dx, 0, z + dz - Math.sign(dz), s.fence);
  }
  for (let d = -r - 1; d <= r + 1; d++) {
    f.put(x + d, 4, z - r - 1, s.stairs, 2); f.put(x + d, 4, z + r + 1, s.stairs, 0);
    if (Math.abs(d) <= r) { f.put(x - r - 1, 4, z + d, s.stairs, 3); f.put(x + r + 1, 4, z + d, s.stairs, 1); }
  }
  f.box(x - r, 4, z - r, x + r, 4, z + r, s.roof);
  f.box(x - 1, 5, z - 1, x + 1, 5, z + 1, s.roof); f.put(x, 6, z, s.trim);
  f.put(x, 3, z, B.PAPER_LANTERN); f.put(x - 2, 3, z + 2, B.PAPER_LANTERN); f.put(x + 2, 3, z - 2, B.PAPER_LANTERN);
}

/** Tall frames hung with dyed cloth. */
function dyers(f: Face, x: number, z: number): void {
  const s = f.s, cols = f.up > 0 ? [B.RED_WOOL, B.ORANGE_WOOL, B.YELLOW_WOOL] : [B.PURPLE_WOOL, B.BLUE_WOOL, B.CYAN_WOOL];
  let n = 0;
  for (const [dx, dz] of [[-4, -4], [2, -1], [-4, 3]]) {
    const ax = x + dx, az = z + dz, c = cols[n++ % 3];
    for (const e of [0, 4]) { f.put(ax + e, 0, az, s.trim); for (let h = 1; h <= 4; h++) f.put(ax + e, h, az, s.fence); }
    for (let i = 0; i <= 4; i++) f.put(ax + i, 5, az, s.beam);
    for (let i = 1; i <= 3; i++) for (let h = 1 + (rnd(i, az, 4) < 0.5 ? 1 : 0); h <= 4; h++) f.put(ax + i, h, az, i === 2 ? B.WOOL : c);
    f.put(ax + 4, 4, az + 1, s.fence); f.put(ax + 4, 3, az + 1, B.PAPER_LANTERN);
  }
}

/** A flat roof beside the broken lane, reached only from the other face. */
function loft(f: Face, x0: number, x1: number, z0: number, z1: number): void {
  const s = f.s;
  for (let h = 5; h <= 9; h++) for (let z = z0 - 1; z <= z1 + 1; z++) for (let x = x0 - 1; x <= x1 + 1; x++) f.put(x, h, z, B.AIR);
  f.box(x0, 0, z0, x1, 4, z1, s.walls[1]);
  for (let z = z0 + 1; z < z1; z++) if ((z - z0) % 3) f.put(x1, 1, z, B.REDSTONE_LAMP_LIT);
  for (let z = z0; z <= z1; z += 3) f.box(x1, 0, z, x1, 4, z, s.post);
  for (let z = z0; z <= z1; z++) f.put(x1 + 1, 4, z, s.slab, 1);
  f.box(x0, 5, z0, x1, 5, z1, B.SMOOTH_STONE);
  for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) if (x === x0 || x === x1 || z === z0 || z === z1) f.put(x, 6, z, (x + z) % 3 ? s.fence : s.trim);
  f.put(x0 + 2, 6, z0 + 2, B.STONE_LANTERN); f.put(x0 + 2, 6, z1 - 2, B.STONE_LANTERN); f.put(x1 - 2, 6, z0 + 2, B.STONE_LANTERN);
  f.mark('treasure', x0 + 4.5, 6, z0 + 5.5, 0);
}

/** The city's gate, standing open: the way to the water. */
function cityGate(f: Face): void {
  const s = f.s;
  f.pave(29, 8, 67, 15, s.base);
  f.box(29, 0, 9, 67, 6, 15, s.base);
  for (let x = 29; x <= 67; x++) {
    f.put(x, 7, 15, (x & 1) ? s.base : s.slab);
    if ((x - 48) % 6 === 0) for (let h = 1; h <= 6; h++) f.put(x, h, 16, s.trim);
    f.put(x, 0, 16, s.trim);
  }
  // doors with studs, under a two-storey roof
  f.box(43, 0, 15, 53, 6, 16, s.trim);
  for (let h = 0; h <= 4; h++) for (let x = 45; x <= 51; x++) { f.put(x, h, 16, B.AIR); f.put(x, h, 15, h && h < 4 && (x === 46 || x === 50) ? B.GOLD_BLOCK : x === 48 ? s.post : B.CRIMSON_PLANKS); }
  for (let x = 41; x <= 55; x++) {
    f.put(x, 7, 17, s.stairs, 0); f.box(x, 7, 13, x, 7, 16, s.roof);
    if (x > 41 && x < 55) for (const h of [8]) f.put(x, h, 15, x % 3 ? B.REDSTONE_LAMP_LIT : s.post);
  }
  f.put(44, 5, 17, B.PAPER_LANTERN); f.put(52, 5, 17, B.PAPER_LANTERN);
  // the leaves are folded back along the way through
  f.box(46, 0, 8, 50, 4, 16, B.AIR);
  for (const x of [45, 51]) for (let z = 11; z <= 15; z++) for (let h = 0; h <= 4; h++) f.put(x, h, z, h === 2 && z % 2 ? B.GOLD_BLOCK : B.CRIMSON_PLANKS);
  f.put(48, 4, 12, B.PAPER_LANTERN);
}
