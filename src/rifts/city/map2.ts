// The Inverted City, second half: the Waterway, the Gatehouse, the Courtyard.
// (Same rules as map.ts: toward -z, heights from each city's own street.)
//
//   7..-7 quay   -8..-43 first water   -44..-47 sluice   -48..-56 quay with a room behind falling water
//   -57..-108 broken channels, one city after the other   -109..-133 mill square (a light fight)
//   -134..-172 the long run   -173..-176 sluice   -177..-190 camp
//   -191..-196 wall   -197..-224 the gatehouse yard   -225..-230 wall, portcullis at -225
//   -231..-240 camp   -241..-262 colonnade   -266..-302 courtyard   -303..-312 its hall
//
// The water itself is CityWater's; marks say where it goes. Each pair of marks
// is a corner and the opposite one (yaw: the city it belongs to):
//   water   a sheet that runs toward +z          fall   off the edge of one
//   veil    down a wall                          wheel  a mill wheel's middle
//   post    a lamp of the courtyard one can hold on to; walk: one along the way there

import { B } from '../../engine/Blocks';
import { rnd, type Face } from './kit';
import { campfire, ends, foes, gate, row, square } from './streets';

/** the water's sides: cells X0..X1 are wet */
const X0 = 44, X1 = 52;

/** A stretch of channel, a block below the street. `drop`: where it ends the
 *  water goes over the edge, away from its own ground. */
function channel(f: Face, z0: number, z1: number, drop = false, x0 = X0, x1 = X1): void {
  const s = f.s;
  for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
    f.dug(x, z);
    f.put(x, -1, z, B.AIR);
    f.put(x, -2, z, x === x0 || x === x1 ? s.trim : s.base);
    if (rnd(x >> 1, z >> 1, 61) < 0.6) f.put(x, -3, z, s.base);
  }
  f.m.mark('water', x0, f.soles(-1), z0, f.up); f.m.mark('water', x1 + 1, f.soles(-1), z1 + 1, f.up);
  if (drop) { f.m.mark('fall', x0, f.soles(-1), z1 + 1, f.up); f.m.mark('fall', x1 + 1, f.soles(-1), z1 + 1, f.up); }
}

/** The channel's open side: a wall too tall to climb out by, lanterns on it. */
function bank(f: Face, x: number, z0: number, z1: number, cool: number[] = []): void {
  for (let z = z0; z <= z1; z++) {
    const post = (z - z0) % 9 === 4;
    f.put(x, -2, z, f.s.base); f.put(x, -1, z, f.s.base); f.put(x, 0, z, post ? f.s.trim : f.s.base);
    f.put(x, 1, z, post ? f.s.trim : f.s.slab);
    if (post) f.put(x, 2, z, cool.some((c) => Math.abs(c - z) < 5) ? B.BLUE_PAPER_LANTERN : B.PAPER_LANTERN);
  }
}

/** A house over the water: barrels come out from under it. `shut`: barred behind. */
function sluice(f: Face, z0: number, z1: number, shut: boolean): void {
  const s = f.s;
  channel(f, z0, z1);
  for (const x of [X0 - 1, X1 + 1]) f.box(x, -2, z0, x, 5, z1, s.post);
  f.box(X0, 3, z0, X1, 5, z1, s.walls[0]);
  for (const z of [z0, z1]) for (let x = X0; x <= X1; x++) {
    f.put(x, 2, z, s.beam); f.put(x, 5, z, s.beam);
    if ((x - X0) % 4 !== 0) f.put(x, 4, z, B.REDSTONE_LAMP_LIT); else f.box(x, 3, z, x, 4, z, s.post);
  }
  for (let z = z0 - 1; z <= z1 + 1; z++) for (let x = X0 - 2; x <= X1 + 2; x++) {
    const e = Math.min(z - z0 + 1, z1 + 1 - z);
    if (e === 0) f.put(x, 6, z, s.stairs, z < z0 ? 2 : 0); else f.put(x, 6, z, s.roof);
    if (e >= 2) f.put(x, 7, z, s.slab);
  }
  if (shut) for (let x = X0; x <= X1; x++) for (let h = -1; h <= 1; h++) f.put(x, h, z0, x % 3 === 2 ? s.post : s.fence);
  f.mark('hatch', (X0 + X1 + 1) / 2, -1, z1 - 0.5);
}

/** Two steps from the water up to the quay, on both sides. */
function steps(f: Face, z: number): void { for (const x of [X0, X1]) f.box(x, -1, z - 1, x, -1, z + 1, f.s.slab); }

export function waterway(L: Face, U: Face): void {
  // --- the quay behind the city gate
  for (const f of [L, U]) {
    f.pave(36, -7, 60, 7);
    channel(f, -7, -3);
    const w = f === L ? 36 : 60, o = f === L ? 60 : 36;
    row(f, f === L ? 28 : 61, f === L ? 35 : 68, -7, 7, f === L ? 3 : 1, f === L ? 70 : 71);
    f.parapet(o, -7, o, 7);
    f.lamp(42, 4); f.lamp(54, 4); f.crates(o > 48 ? 57 : 39, 2, 72); f.stall(w, -4, f === L ? 3 : 1, 5, 21);
  }
  L.parapet(53, -7, 59, -7); U.parapet(37, -7, 43, -7); L.parapet(36, -7, 43, -7); U.parapet(53, -7, 60, -7);
  L.rope(35, 6, 3, 61, 6, 2);
  L.mark('gap8', 48.5, 0, 0.5, 0);

  // --- the first water: houses on one side, the evening on the other
  for (const f of [L, U]) {
    channel(f, -43, -8);
    if (f === L) { row(f, 53, 60, -43, -8, 1, 73); bank(f, 43, -43, -8, [-20, -38]); } else { row(f, 36, 43, -43, -8, 3, 74); bank(f, 53, -43, -8, [-20, -38]); }
    // a plank bridge from house to post
    f.box(X0 - 1, 3, -27, X1 + 1, 3, -26, f.s.plank); f.box(X0 - 1, 4, -27, X1 + 1, 4, -27, f.s.fence);
    const p = f === L ? 43 : 53; f.box(p, 0, -27, p, 2, -26, f.s.post);
    sluice(f, -47, -44, false);
  }
  L.rope(42, 6, -14, 54, 6, -15); U.rope(42, 6, -33, 54, 6, -34); L.rope(42, 6, -37, 54, 6, -36);

  // --- a quay to catch your breath; water runs down a wall, and there is light behind it
  for (const f of [L, U]) {
    f.pave(36, -56, 60, -48); channel(f, -56, -48); steps(f, -52);
    f.lamp(42, -49); f.lamp(54, -55);
  }
  L.parapet(60, -56, 60, -48); L.tree(57, -53, 1); L.crates(55, -49, 75, 3); row(L, 28, 35, -56, -48, 3, 76);
  store(L);
  row(U, 61, 68, -56, -48, 1, 77); U.parapet(36, -56, 36, -48); U.tree(39, -52, 0); U.crates(56, -50, 78);
  L.mark('gap9', 48.5, -1, -53.5, 0);

  // --- broken: over the short holes, and turn over for the long ones
  for (const [z0, z1] of [[-65, -57], [-80, -68], [-108, -97]]) channel(L, z0, z1, z1 !== -57);
  for (const [z0, z1] of [[-63, -57], [-86, -74], [-102, -89]]) channel(U, z0, z1, z1 !== -57);
  // (a tongue of stone in the middle: there the jump is a short one)
  L.box(47, -2, -66, 49, -2, -66, L.s.trim); U.box(47, -2, -87, 49, -2, -87, U.s.trim);
  bank(L, 43, -65, -57); bank(L, 53, -65, -57); bank(L, 43, -80, -68, [-79]); bank(L, 43, -108, -97); bank(L, 53, -108, -97);
  row(L, 53, 60, -80, -68, 1, 79);
  bank(U, 53, -63, -57); bank(U, 43, -63, -57); bank(U, 53, -86, -74); bank(U, 43, -102, -89, [-100]);
  row(U, 36, 43, -86, -74, 3, 80); row(U, 53, 60, -102, -89, 1, 81);
  sluice(U, -106, -103, true);
  L.rope(42, 6, -78, 54, 6, -77); U.rope(42, 6, -82, 54, 6, -83);
  L.mark('gap10', 48.5, -1, -62.5, 0); L.mark('gap11', 48.5, -1, -72.5, 0); L.mark('gap12', 48.5, -1, -77.5, 0);
  U.mark('gap13', 48.5, -1, -76.5, 0); U.mark('gap14', 48.5, -1, -83.5, 0); U.mark('gap15', 48.5, -1, -93.5, 0); U.mark('gap16', 48.5, -1, -99.5, 0);
  L.mark('gap17', 48.5, -1, -100.5, 0);
  for (const x of [X0, X1]) L.box(x, -1, -108, x, -1, -107, L.s.slab);
  L.box(X0, -1, -108, X1, -1, -108, L.s.slab);

  // --- the mill square
  square(L, U, 36, 60, -133, -109, 82);
  ends(L, U, 36, 60, -109, X0, X1, 2); ends(L, U, 36, 60, -133, X0, X1, 3);
  for (const f of [L, U]) {
    const a = f === L ? 36 : 58, r = f === L ? 39 : 57;
    channel(f, -130, -112, false, a, a + 2); f.railing(r, -130, r, -112);
    f.box(f === L ? 35 : 61, 0, -127, f === L ? 35 : 61, 6, -115, f.s.base);
    f.m.mark('wheel', a + 1.5, f.soles(0) + 1.6 * f.up, -120.5, f.up);
  }
  L.crates(56, -113, 83); L.crates(43, -129, 84); L.tree(56, -128, 2); L.lamp(43, -112); L.lamp(53, -130); L.stall(59, -122, 1, 5, 22);
  U.crates(40, -113, 85); U.crates(53, -129, 86); U.tree(40, -128, 0); U.lamp(53, -112); U.lamp(43, -130); U.stall(37, -122, 3, 5, 23);
  L.rope(35, 7, -114, 61, 7, -116); U.rope(35, 7, -127, 61, 7, -125);
  foes(L, U, 4, 48, -121, [[-5, -6], [6, -4], [-4, 6], [6, 6], [0, -9], [0, 8]], [[5, -6], [-6, -4], [4, 6], [-6, 6], [0, -9], [0, 8]]);
  L.mark('gap18', 48.5, 0, -130.5, 0);

  // --- the long run: both waters, turn and turn about
  for (const f of [L, U]) {
    channel(f, -172, -134); steps(f, -135);
    if (f === L) { row(f, 36, 43, -172, -134, 3, 87); bank(f, 53, -172, -134); } else { row(f, 53, 60, -172, -134, 1, 88); bank(f, 43, -172, -134); }
    for (const z of [-148, -161]) { f.box(X0 - 1, 3, z, X1 + 1, 3, z, f.s.beam); f.put(48, 2, z, B.PAPER_LANTERN); const p = f === L ? 53 : 43; f.box(p, 2, z, p, 2, z, f.s.post); }
    sluice(f, -176, -173, f === U);
  }
  L.rope(42, 6, -141, 54, 6, -142); U.rope(42, 6, -155, 54, 6, -154); L.rope(42, 6, -168, 54, 6, -167);

  // --- a camp under the wall
  L.pave(36, -190, 60, -177); channel(L, -180, -177); steps(L, -179);
  row(L, 28, 35, -190, -177, 3, 89); L.parapet(60, -190, 60, -177);
  campfire(L, 42, -185); L.box(40, 0, -187, 40, 0, -183, B.OAK_STAIRS, 1); L.crates(56, -187, 90); L.tree(56, -181, 0); L.lamp(44, -189); L.lamp(52, -189);
  L.rope(36, 6, -183, 60, 6, -185);
  L.mark('camp:fort', 48.5, 0, -186.5, 0); L.mark('gap19', 48.5, 0, -181.5, 0);
  U.pave(38, -190, 58, -177); row(U, 38, 47, -190, -177, 3, 91); row(U, 49, 58, -190, -177, 1, 92);
}

/** The room behind the falling water. */
function store(f: Face): void {
  const s = f.s;
  f.box(28, 0, -56, 35, 5, -48, s.base);
  f.box(29, 0, -55, 34, 3, -49, B.AIR); f.pave(29, -55, 34, -49, s.plank);
  f.box(35, 0, -53, 35, 2, -51, B.AIR);
  f.box(35, 3, -54, 35, 3, -50, s.beam); f.box(36, 4, -54, 36, 4, -50, s.trim); // the gutter it runs from
  for (const z of [-54, -50]) f.box(36, 0, z, 36, 3, z, s.post);
  f.m.mark('veil', 36.5, f.soles(4), -53, f.up); f.m.mark('veil', 36.5, f.soles(0), -50, f.up);
  for (const z of [-55, -49]) { f.put(29, 0, z, s.trim); f.put(29, 1, z, B.PAPER_LANTERN); f.put(34, 0, z, B.BARREL); f.put(33, 0, z, B.BARREL); f.put(34, 1, z, B.HAY_BALE); }
  f.put(29, 1, -52, B.REDSTONE_LAMP_LIT); f.put(30, 0, -52, B.GOLD_BLOCK);
  f.mark('treasure', 31.5, 0, -51.5, 0);
}

// --- the gatehouse -----------------------------------------------------------------------

/** A wall right across, with towers' roofs on it. `way`: a passage of that half width. */
function rampart(f: Face, z0: number, z1: number, way: number): void {
  const s = f.s, x0 = 32, x1 = 64;
  f.pave(x0, z0, x1, z1, s.base);
  f.box(x0, 0, z0, x1, 6, z1, s.base);
  for (const z of [z0, z1]) for (let x = x0; x <= x1; x++) {
    const d = Math.abs(x - 48);
    if (d % 6 === 0 && d > 5) for (let h = 0; h <= 6; h++) f.put(x, h, z, s.trim);
    else if (d > 6 && d % 6 === 3) { f.put(x, 3, z, B.REDSTONE_LAMP_LIT); f.put(x, 4, z, B.REDSTONE_LAMP_LIT); }
    if (d > 7) f.put(x, 7, z, x & 1 ? s.base : s.slab);
  }
  // the house over the gate
  f.box(41, 7, z0 + 1, 55, 7, z1 - 1, s.walls[0]);
  for (let x = 41; x <= 55; x++) for (const z of [z0 + 1, z1 - 1]) f.put(x, 7, z, x % 3 ? B.REDSTONE_LAMP_LIT : s.post);
  for (let x = 39; x <= 57; x++) { f.put(x, 8, z0, s.stairs, 2); f.box(x, 8, z0 + 1, x, 8, z1 - 1, s.roof); f.put(x, 8, z1, s.stairs, 0); }
  for (const z of [z0, z1]) {
    const out = z === z0 ? -1 : 1;
    f.box(48 - 3, 0, z, 48 + 3, 5, z, s.trim);
    if (way) f.box(48 - way, 0, z, 48 + way, 4, z, B.AIR);
    else for (let h = 0; h <= 4; h++) for (let x = 46; x <= 50; x++) f.put(x, h, z, x === 48 ? s.post : h % 2 && (x === 46 || x === 50) ? B.GOLD_BLOCK : s.plank);
    for (const x of [44, 52]) f.put(x, 4, z + out, B.PAPER_LANTERN);
  }
  if (way) { f.box(48 - way, 0, z0, 48 + way, 4, z1, B.AIR); f.put(48, 4, (z0 + z1) >> 1, B.PAPER_LANTERN); }
}

export function gatehouse(L: Face, U: Face): void {
  rampart(L, -196, -191, 2); rampart(U, -196, -191, 0);
  rampart(L, -230, -225, 2); rampart(U, -230, -225, 0);
  // the portcullis, down (level.ts lifts it)
  L.box(46, 0, -225, 50, 4, -225, B.CRIMSON_FENCE);
  L.mark('port', 46, 0, -225); L.mark('port', 50, 4, -225);
  for (const f of [L, U]) {
    f.pave(35, -224, 61, -197);
    // galleries along both sides: a lit wall, a roof on posts
    for (const [w, d] of [[34, 1], [62, -1]]) {
      f.pave(Math.min(w, w - d), -224, Math.max(w, w - d), -197, f.s.base);
      f.box(w, 0, -224, w, 5, -197, f.s.walls[1]);
      for (let z = -224; z <= -197; z++) {
        const k = (z + 224) % 7;
        if (k === 0) f.box(w, 0, z, w, 5, z, f.s.post);
        else if (k === 3 || k === 4) f.put(w, 1, z, B.REDSTONE_LAMP_LIT);
        f.put(w, 0, z, f.s.base);
        f.put(w + d, 5, z, f.s.roof); f.put(w + 2 * d, 5, z, f.s.roof); f.put(w + 3 * d, 5, z, f.s.stairs, d > 0 ? 1 : 3); f.put(w + d, 6, z, f.s.slab); f.put(w, 6, z, f.s.roof);
        if (k === 0) { f.box(w + 3 * d, 1, z, w + 3 * d, 4, z, B.RED_TERRACOTTA); f.put(w + 3 * d, 0, z, f.s.trim); }
      }
    }
    for (const [x, z] of [[42, -203], [54, -203], [42, -218], [54, -218]]) f.lamp(x, z);
    // a stone table in the middle to dodge round, and carts
    f.box(46, 0, -212, 50, 0, -209, f.s.trim); f.put(46, 1, -212, B.PAPER_LANTERN); f.put(50, 1, -209, B.PAPER_LANTERN);
    f.crates(f.up > 0 ? 57 : 39, -200, 93); f.crates(f.up > 0 ? 39 : 57, -221, 94);
    for (const x of [40, 56]) for (let h = 1; h <= 4; h++) { f.put(x, h, -197, f.s.cloth[0]); f.put(x, h, -224, f.s.cloth[1]); }
  }
  L.rope(35, 7, -204, 61, 7, -202); U.rope(35, 7, -217, 61, 7, -219);
  foes(L, U, 5, 48, -210, [[-8, -7], [8, -6], [-8, 6], [8, 7], [0, -10], [0, 9], [-5, -10], [5, 9]], [[8, -7], [-8, -6], [8, 6], [-8, 7], [0, -10], [0, 9], [5, -10], [-5, 9]]);
}

// --- the courtyard ------------------------------------------------------------------------------

/** middle and radius of the round court */
export const COURT = { x: 48.5, z: -283.5, r: 18 };

export function courtyard(L: Face, U: Face): void {
  // --- a last fire
  L.pave(38, -240, 58, -231); L.parapet(38, -240, 38, -231); L.parapet(58, -240, 58, -231);
  L.parapet(38, -240, 42, -240); L.parapet(54, -240, 58, -240);
  campfire(L, 42, -236); L.box(40, 0, -238, 40, 0, -234, B.OAK_STAIRS, 1); L.crates(55, -234, 95, 4); L.tree(55, -237, 2);
  L.mark('camp:court', 48.5, 0, -234.5, 0);
  U.pave(38, -240, 58, -231); U.parapet(38, -240, 38, -231); U.parapet(58, -240, 58, -231); U.tree(42, -235, 0); U.lamp(54, -236);

  // --- the walk: pillars and lamps, nobody there
  for (const f of [L, U]) {
    const s = f.s;
    f.pave(43, -265, 53, -241);
    for (let z = -262; z <= -241; z++) {
      const k = (z + 262) % 7;
      for (const x of [43, 53]) {
        if (k === 0) { f.put(x, 0, z, s.trim); f.box(x, 1, z, x, 4, z, B.RED_TERRACOTTA); } else f.put(x, 0, z, s.fence);
        f.put(x, 5, z, s.beam); f.put(x, 6, z, s.slab);
      }
      if (k === 0) { f.box(43, 5, z, 53, 5, z, s.beam); for (const x of [44, 52]) f.put(x, 4, z, s.slab, 1); }
      if (k === 3 || k === 4) for (const x of [43, 53]) if (k === 3) f.m.mark('walk', x + 0.5, f.soles(3), z + 1, f.up);
    }
  }
  L.mark('door', 48.5, 0, -259.5, 0);

  // --- the round court, the same in both cities
  const cx = 48, cz = -284, R = COURT.r;
  for (const f of [L, U]) {
    const s = f.s;
    for (let z = cz - R - 5; z <= cz + R + 5; z++) for (let x = cx - R - 5; x <= cx + R + 5; x++) {
      const d = Math.hypot(x - cx, z - cz), a = Math.atan2(z - cz, x - cx);
      if (d > R + 4.4) continue;
      const gap = Math.abs(x - cx) <= 3 && Math.abs(z - cz) > R - 2;
      const ring = d < 2.5 ? s.trim : Math.abs(d - 5) < 0.6 || Math.abs(d - 13.5) < 0.6 ? s.path : d > R + 0.4 ? s.base : undefined;
      f.pave(x, z, x, z, ring);
      if (d <= R + 0.4) continue;
      // the gallery: a low wall, pillars, a ring of roof, a lit wall behind
      const spoke = Math.abs(((a * 24) / (Math.PI * 2) + 48) % 1 - 0.5) > 0.42;
      if (d > R + 3.4) { if (!gap) { f.box(x, 0, z, x, 4, z, spoke ? s.post : s.walls[0]); f.put(x, 0, z, s.base); if (!spoke && (x + z) % 3 === 0) f.put(x, 2, z, B.REDSTONE_LAMP_LIT); } f.put(x, 5, z, s.roof); f.put(x, 6, z, s.slab); } else {
        if (d < R + 1.45 && !gap) { if (spoke) { f.put(x, 0, z, s.trim); f.box(x, 1, z, x, 4, z, B.RED_TERRACOTTA); } else f.put(x, 0, z, s.slab); }
        f.put(x, 5, z, d < R + 1.45 ? s.slab : s.roof, d < R + 1.45 ? 1 : undefined);
      }
    }
    for (let k = 0; k < 6; k++) {
      const a = k * Math.PI / 3, x = Math.round(cx + Math.cos(a) * 11), z = Math.round(cz + Math.sin(a) * 11);
      f.put(x, 0, z, s.trim); f.put(x, 1, z, s.fence); f.put(x, 2, z, s.fence);
      f.m.mark('post', x + 0.5, f.soles(3), z + 0.5, f.up);
    }
  }
  L.mark('court', COURT.x, 0, COURT.z, 0);

  // --- the hall at the far side, and the light out of here (CityScene's, once it is over)
  for (const f of [L, U]) {
    const s = f.s;
    f.pave(34, -316, 62, -308, s.base);
    f.box(34, 0, -316, 62, 6, -309, s.base);
    for (let x = 34; x <= 62; x++) for (let h = 0; h <= 6; h++) f.put(x, h, -308, (x - 48) % 4 === 0 ? s.post : h === 3 || h === 6 ? s.beam : h === 0 ? s.base : s.walls[0]);
    for (let x = 34; x <= 62; x++) if (Math.abs(x - 48) > 3 && (x - 48) % 4) for (const h of [1, 2, 4, 5]) if (h > 3 || (x & 1)) f.put(x, h, -308, B.REDSTONE_LAMP_LIT);
    for (let x = 33; x <= 63; x++) { f.put(x, 7, -307, s.stairs, 0); f.box(x, 7, -316, x, 7, -308, s.roof); if (x > 35 && x < 61) { f.put(x, 8, -309, s.stairs, 0); f.box(x, 8, -316, x, 8, -310, s.roof); } }
  }
  L.pave(45, -308, 51, -306); L.box(45, 0, -308, 51, 5, -307, B.AIR);
  gate(L, 48, -308, 'gate:out');
  L.mark('end', 48.5, 0, -306.2, 0);
  L.way([48, -177], [48, -264]); U.way([48, -241], [48, -264]);
}
