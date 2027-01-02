// The Living Scroll once the dragon has its eye: the picture has depth. Behind
// the road of the run lies a valley with a river, a bamboo grove, a fall of
// water and hills to walk into; the river goes through the hills to a village
// nobody painted. Further along, the road runs over the clouds from island to
// island. Worker-safe, like map.ts. `u` runs along the scroll (scroll.ts), z is
// how far into the picture (negative) a place lies.

import { B } from '../../engine/Blocks';
import type { RiftMap } from '../build';
import { bed, hills, house, rnd, shard, soft, type HouseLook } from '../home/make';
import { G, RIM } from '../giant/blocks';
import { K } from './ids';
import { BACK, bx, front, FRONT, WALK, wx } from './scroll';
import { GARDENS, onBridge, pool } from './yard';

/** the valley's box, and where its water stands */
export const VALE = { u0: -20, u1: 211, z0: -108, z1: 32, water: 46 };
/** the fall: its middle, its lip, its foot, and how wide it is */
export const FALL = { u: 25, z: -37, top: 93, foot: 46, wide: 7 };
/** Gateways on the road: between two of a pair the scroll is flat again. */
const NEAR: [number, number][] = [[46, 250], [285, 527], [560, 757], [797, 1034], [1070, 1217]];
let gates: [number, number][] | null = null;
/** (each on the nearest level ground) */
export const arches = (): [number, number][] => gates ??= NEAR.map((g) => g.map((u) => { for (let d = 0; d < 40; d++) for (const q of [u + d, u - d]) { const y = road(q); if (y && [-1, 1, -2, 2].every((o) => road(q + o) === y)) return q; } return u; }) as [number, number]);
/** islands beside the camps of the run: middle (u), and which camp */
const ISLES: [number, string][] = [[267, 'bamboo'], [543, 'falls'], [777, 'cloud'], [1055, 'gate'], [1240, 'dragon']];

const VILLAGE: HouseLook = { wall: K.PLASTER, post: K.POST, base: K.STONE, floor: K.PLANK, roof: B.ROOF_TILES, stairs: B.ROOF_TILE_STAIRS, light: K.LANTERN, window: K.PAPER, beam: K.POST };

/** Lowest ground of the road at u, as soles go; 0 over a gap. */
function road(u: number): number {
  const s = front();
  for (let y = 44; y < 158; y++) if (s.at(u, y) && !s.at(u, y + 1)) return y + 1;
  return 0;
}

/** the river's middle at z, and half its width */
const BENDS: [number, number, number][] = [[14, 27, 12], [6, 27, 11.4], [-10, 26, 7.5], [-24, 31, 5.4], [-38, 43, 3.6], [-64, 53, 3.4], [-74, 58, 7]];
function river(z: number): [number, number] {
  let i = 0;
  while (i < BENDS.length - 2 && z < BENDS[i + 1][0]) i++;
  const [za, ua, wa] = BENDS[i], [zb, ub, wb] = BENDS[i + 1], k = soft(0, 1, (z - za) / (zb - za));
  return [ua + (ub - ua) * k, wa + (wb - wa) * k];
}
/** the way through the hill on foot */
const LOOK = { u: 168, z: -45, y: 114 };
const PASS = { u: 112, z0: -31, z1: -69 };
const oval = (u: number, z: number, cu: number, cz: number, ru: number, rz: number): number => Math.hypot((u - cu) / ru, (z - cz) / rz);

export function homeInk(m: RiftMap): void {
  m.tint = [0.62, 0.9, 0.5];
  real(m);
  vale(m);
  village(m);
  cave(m);
  far(m);
  for (const pair of arches()) for (const u of pair) arch(m, u);
  // the two lights: out behind you, another run a little to the side
  m.mark('again', wx(-3), 48, 2.5);
  for (let z = -1; z <= 14; z++) for (let u = -8; u <= 5; u++) for (let k = 0; k < 5; k++) if (k || u > -6) { if (m.get(bx(u), 48 + k, z) && z < 10) m.put(bx(u), 48 + k, z, 0); }
  for (let z = 0; z <= 9; z++) for (let u = -6; u <= 1; u++) { m.put(bx(u), 47, z, K.EARTH); if (!m.get(bx(u), 46, z)) m.put(bx(u), 46, z, K.ROCK); }
}

/** Every drawing of the run is there, in blocks. */
function real(m: RiftMap): void {
  for (const p of front().pieces) {
    const c = p.cells, thin = p.kind === 'vine';
    for (let i = 0; i < c.length; i += 3) for (let z = thin ? 8 : BACK; z <= (thin ? 8 : p.kind === 'lamp' ? BACK : FRONT); z++) m.put(bx(c[i]), c[i + 1], z, p.kind === 'paper' ? 0 : c[i + 2]);
  }
  // (nor the walls of thick ink, wherever they stood across a drawing)
  for (const p of front().pieces) if (p.kind === 'ink') for (let i = 0; i < p.cells.length; i += 3) for (let z = BACK; z <= FRONT; z++) m.put(bx(p.cells[i]), p.cells[i + 1], z, 0);
}

// --- the valley --------------------------------------------------------------------------------

function vale(m: RiftMap): void {
  const { u0, u1, z0, z1, water } = VALE, P: number[] = [];
  // the road's height everywhere, its gaps bridged
  for (let u = u0; u <= u1; u++) P.push(u < 0 ? 48 : road(u));
  for (let i = 0; i < P.length; i++) if (!P[i]) { let a = i - 1, b = i; while (b < P.length && !P[b]) b++; const from = P[a], to = P[b] ?? from; for (let q = i; q < b; q++) P[q] = from + (to - from) * (q - a) / (b - a); i = b; }
  const W = u1 - u0 + 1, top = new Int16Array(W * (z1 - z0 + 1));
  for (let z = z0; z <= z1; z++) {
    const [ru, rw] = river(z);
    for (let u = u0; u <= u1; u++) {
      if (z >= BACK && z <= FRONT && u >= 0) { top[u - u0 + (z - z0) * W] = 0; if (u < 40 || u > 45) wet(m, u, z, water - 1, P[u - u0]); continue; }
      const p = P[u - u0], n = hills(u, z, 14, 3), rough = hills(u, z, 6, 4);
      let h = z > FRONT
        ? p - 1 - Math.max(0, z - 10) * (1.7 + n) // down to the great river before the picture
        : p + (49.2 + 2.6 * n + 2.2 * soft(45, 75, u) + 9.5 * soft(150, 185, u) - p) * soft(0, 15, BACK - z);
      if (z > FRONT) h = Math.max(h, 43);
      // its far bank, where the paper begins
      if (z > 26) h = Math.max(h, 41 + (z - 26) * 1.7 + rough * 3);
      // the hills: pillars with flat shoulders, as such hills are painted
      let e = Math.min(soft(-35, -42, z), soft(-68, -61, z));
      e = Math.max(e, soft(-99, -105, z), soft(-5, -13, u) * soft(14, 4, z) * soft(-6, -20, z), soft(199, 206, u) * soft(12, 4, z));
      for (const [cu, cz, r, k] of [[60, -25, 7, 1], [153, -25, 9, 1], [186, -20, 8, 0.9], [101, -33, 6, 0.8]]) e = Math.max(e, k * soft(1.25, 0.6, oval(u, z, cu, cz, r, r * 0.8)));
      let t = 0;
      if (e > 0) t = soft(0.3, 0.5, e * (0.42 + 0.72 * hills(u, z, 11, 7)));
      h += t * (12 + 34 * hills(u, z, 27, 8) + 9 * hills(u, z, 13, 9)) + t * 2 * Math.round(rough);
      // (where the fall comes down there has to be something for it to come down)
      const f = soft(1.12, 0.86, oval(u, z, FALL.u, -47, 14, 10));
      if (z <= FALL.z) h = Math.max(h, 49 + f * (FALL.top - 49)); else if (oval(u, z, FALL.u, -45, 15, 14) < 1) h = Math.min(h, 53 + rough * 5);
      // a lookout across from the pavilion in the clouds
      const k = soft(1.1, 0.8, oval(u, z, LOOK.u, LOOK.z, 8, 7)); if (k > 0) h = Math.max(h, 49 + k * (LOOK.y - 49));
      // water: the river, the pool under the fall, the lake behind the hill, the cove under the bridge
      const d = Math.min(z > 14 ? 99 : (Math.abs(u - ru) - rw) / 1, (oval(u, z, FALL.u, -30, 8, 6) - 1) * 6, (oval(u, z, 60, -83, 17, 11) - 1) * 12, z > -5 && z < 20 ? Math.abs(u - 78.5) - 6 : 99);
      let roof = 0, y = Math.round(h);
      if (d < 10 && z > -72 && z < -34 && Math.abs(u - ru) < rw + 6.5 && z > -66) { // through the hill by boat: a grotto with a ledge along it
        const q = Math.abs(u - ru), a = rw + 3.2;
        if (y > 55) { roof = q < a ? 47 + Math.ceil(9 * Math.sqrt(1 - (q / a) ** 2) + rough * 2) : 0; if (roof) y = u > ru && q > rw ? 47 : q > rw ? 45 : 43; }
        else y = Math.round(Math.min(h, water + Math.max(-3, d * 0.9)));
      } else if (d < 12) y = Math.round(Math.min(h, water + Math.max(-3.5, d * 0.75)));
      // the lotus pond stands higher than the river
      const pond = u > 100 && u < 152 && z > -13 && z < 13 ? Math.max(Math.abs(u - 126) - 24.5, z < 0 ? -z - 8 - 3 * n : z - 11.4) : 99;
      if (pond < 4) y = Math.max(46, Math.min(Math.max(y, pond > 0 ? 49 : 0), Math.round(49 + Math.max(-2.6, pond * 0.9))));
      const cap = roof ? Math.round(h) : 0;
      top[u - u0 + (z - z0) * W] = cap || y;
      column(m, u, z, y, cap ? roof : 0, cap, t > 0.5, pond < 0 ? 48 : water - 1, rough);
    }
  }
  // nobody sees the land from outside
  for (let z = z0 - 1; z <= z1 + 1; z++) for (let u = u0 - 1; u <= u1 + 1; u++) if (z < z0 || z > z1 || u < u0 || u > u1) { if (u > u1 && z > -3 && z < 14) continue; const h = top[Math.max(0, Math.min(W - 1, u - u0)) + (Math.max(z0, Math.min(z1, z)) - z0) * W]; for (let k = 39; k < h; k++) if (!m.get(bx(u), k, z)) m.put(bx(u), k, z, RIM); }
  plant(m, (u, z) => top[u - u0 + (z - z0) * W] || 0);
}

/** One column of the land: solid up to y (soles), then, under a roof, room and the hill over it. */
function column(m: RiftMap, u: number, z: number, y: number, roof: number, cap: number, bare: boolean, water: number, rough: number): void {
  const x = bx(u);
  m.put(x, 38, z, RIM);
  for (let k = 39; k < y; k++) m.put(x, k, z, K.ROCK);
  if (y - 1 > water) { m.put(x, y - 1, z, bare && !cap ? (rough > 0.35 ? K.EARTH : K.ROCK) : cap ? K.STONE : K.EARTH); } else { m.put(x, y - 1, z, rough > 0.55 ? B.SAND : K.SLATE); for (let k = y; k <= water; k++) m.put(x, k, z, B.WATER); }
  if (cap) { for (let k = roof; k < cap; k++) m.put(x, k, z, K.ROCK); m.put(x, cap - 1, z, K.EARTH); }
}
/** Under the road itself: water where the drawing had some. */
function wet(m: RiftMap, u: number, z: number, water: number, p: number): void {
  const x = bx(u), pond = u > 100 && u < 152 ? 48 : water;
  m.put(x, 38, z, RIM);
  for (let k = 39; k <= pond; k++) if (!m.get(x, k, z)) m.put(x, k, z, k > pond - 3 ? B.WATER : K.ROCK);
  void p;
}

/** Set on the ground at (u, z) only where it is grass with room over it. */
const grows = (m: RiftMap, u: number, y: number, z: number): boolean => m.get(bx(u), y - 1, z) === K.EARTH && !m.get(bx(u), y, z) && !m.get(bx(u), y + 1, z);

function plant(m: RiftMap, at: (u: number, z: number) => number): void {
  const { u0, u1, z0, z1 } = VALE;
  // the grove, thick in its middle, with a way winding through it
  for (let z = -32; z <= 3; z++) for (let u = 62; u <= 103; u++) {
    const y = at(u, z), way = Math.abs(z + 14 + 5 * Math.sin(u * 0.16)) < 1.7 || Math.abs(u - 78.5) < 9 && z > -8, e = oval(u, z, 84, -15, 21, 17);
    if (way || e > 1 || y > 60 || !grows(m, u, y, z)) continue;
    if (rnd(u, z, 31) < 0.15 && (u + z) % 2 === 0) bamboo(m, u, y, z, 8 + Math.floor(rnd(u, z, 32) * 8));
    else if (rnd(u, z, 33) < 0.12) m.put(bx(u), y, z, rnd(u, z, 34) < 0.5 ? B.FERN : B.BAMBOO_SHOOT);
  }
  // peach trees down both sides of the river, pines on the shoulders of the hills
  for (let z = z0 + 4; z <= 4; z += 1) for (let u = u0 + 4; u <= u1 - 4; u++) {
    if (rnd(Math.floor(u / 6), Math.floor(z / 6), 41) * 36 >> 0 !== ((u % 6 + 6) % 6) + ((z % 6 + 6) % 6) * 6) continue; // (one spot in every six by six)
    const y = at(u, z), [ru, rw] = river(z), d = Math.abs(u - ru) - rw, grove = oval(u, z, 84, -15, 23, 19) < 1, town = z < -66 && z > -100 && u > 70 && u < 160;
    if (y < 47 || grove || town || !grows(m, u, y, z)) continue;
    if (Math.abs(u - PASS.u) < 6 && z > -36) continue;
    if (z > 1 && u > 40) { continue; }
    if (y > 62) { if (rnd(u, z, 42) < 0.4) pine(m, u, y, z, 5 + Math.floor(rnd(u, z, 43) * 3)); } else if (d < 13 && z > -66) { if (u < -1 || u > 13 || z < -16) peach(m, u, y, z, 4 + Math.floor(rnd(u, z, 44) * 3)); } else if (rnd(u, z, 45) < 0.26) pine(m, u, y, z, 6 + Math.floor(rnd(u, z, 46) * 4));
    else if (rnd(u, z, 47) < 0.4) willow(m, u, y, z);
  }
  // what stood painted beside the road stands there now
  for (const g of front().grows) {
    if (g.u < 0 || g.u > u1 || g.u < 44 && g.kind === 'willow') continue;
    const z = Math.min(4, Math.round(g.z) - 2), y = at(g.u, z);
    if (!y || !grows(m, g.u, y, z)) continue;
    if (g.kind === 'pine') pine(m, g.u, y, z, 7); else if (g.kind === 'plum') peach(m, g.u, y, z, 5); else if (g.kind === 'willow') willow(m, g.u, y, z); else if (g.kind === 'bamboo') for (let i = 0; i < 5; i++) { const a = g.u + Math.round((rnd(i, g.u) - 0.5) * 5), b = z - Math.round(rnd(g.u, i) * 4), h = at(a, b); if (h && grows(m, a, h, b)) bamboo(m, a, h, b, 9 + (i % 3) * 2); } else if (g.kind === 'pavilion') pavilion(m, g.u, y, z - 3);
  }
  willow(m, 12, at(12, 3), 3);
  // grass, flowers, reeds, lotus
  for (let z = z0; z <= z1; z++) for (let u = u0; u <= u1; u++) {
    const y = at(u, z), r = rnd(u, z, 51), x = bx(u);
    if (!y || y > 70) continue;
    if (m.get(x, y - 1, z) === K.EARTH && !m.get(x, y, z)) {
      const bloom = hills(u, z, 9, 52);
      if (r < 0.07) m.put(x, y, z, B.TALL_GRASS); else if (bloom > 0.62 && r < 0.2) m.put(x, y, z, [B.ALLIUM, B.OXEYE_DAISY, B.CORNFLOWER, B.PINK_TULIP][Math.floor(bloom * 40) % 4]);
    } else if (m.get(x, y, z) === B.WATER) {
      const pond = u > 100 && u < 152 && z > -13 && z < 13, w = pond ? 49 : 46;
      if (m.get(x, w, z)) continue;
      if (pond ? r < 0.1 : r < 0.016 && z < 12) m.put(x, w, z, r < (pond ? 0.05 : 0.006) ? B.LOTUS_FLOWER : B.LOTUS_PAD);
    }
  }
  // a bridge over the river for whoever is on foot, in one high arch
  for (let i = -10; i <= 10; i++) for (let k = 0; k < 3; k++) {
    const u = 26 + i, z = -11 - k, y = 47 + Math.round(3.4 * Math.sqrt(Math.max(0, 1 - (i / 11) ** 2)) * 10) / 10, h = Math.round(y);
    m.put(bx(u), h, z, K.STONE); if (Math.abs(i) > 6) for (let j = h - 1; j > 43; j--) m.put(bx(u), j, z, K.STONE);
    for (let j = 1; j <= 3; j++) m.put(bx(u), h + j, z, 0);
    if (k !== 1) m.put(bx(u), h + 1, z + (k ? -1 : 1), i % 4 === 0 ? K.LANTERN : B.STONE_BRICK_SLAB, 0);
    if (k !== 1) m.put(bx(u), h, z + (k ? -1 : 1), K.STONE);
  }
  // the ferryman's house, right of where you land
  house(m, bx(9), -13, bx(2), -7, floorFor(m, at, 2, 9, -13, -7, 49), 4, 2, VILLAGE, { bed: true, chest: 'ink:ferry', shelf: true });
  m.mark('boat', wx(21), 46, 4, Math.PI / 2); m.mark('boat', wx(66), 46, -80, 0); m.mark('boat', wx(12), 46, 20, Math.PI / 2);
  // up beside the fall: vines to hold on to, and a roof at the top
  const vy = FALL.top;
  for (let y = at(31, FALL.z + 1); y <= vy; y++) if (!m.get(bx(31), y, FALL.z + 1)) { for (let k = 0; k < 3; k++) if (y < vy) m.put(bx(31), y, FALL.z - k, K.ROCK); m.put(bx(31), y, FALL.z + 1, K.VINE); }
  for (let z = FALL.z - 1; z > -52; z--) for (let u = FALL.u - 3; u <= FALL.u + 3; u++) { m.put(bx(u), vy - 1, z, B.WATER); m.put(bx(u), vy - 2, z, K.SLATE); for (let j = 0; j < 4; j++) m.put(bx(u), vy + j, z, 0); }
  for (let u = FALL.u - 3; u <= FALL.u + 3; u++) m.put(bx(u), vy - 1, FALL.z, K.SLATE);
  const lz = LOOK.z + 9;
  for (let z = LOOK.z - 3; z <= lz - 1; z++) for (let u = LOOK.u - 3; u <= LOOK.u + 3; u++) { for (let k = 0; k < 4; k++) m.put(bx(u), LOOK.y + k, z, 0); for (let k = 1; k < (z > lz - 4 ? LOOK.y - 48 : 6); k++) m.put(bx(u), LOOK.y - k, z, k === 1 ? K.STONE : K.ROCK); }
  for (let y = at(LOOK.u - 2, lz); y <= LOOK.y; y++) m.put(bx(LOOK.u - 2), y, lz, K.VINE);
  lamp(m, LOOK.u + 2, LOOK.y, LOOK.z);
  pavilion(m, 33, vy, -44);
  shard(m, 4, wx(33), vy, -43.5);
}
/** A level floor under a house: the mean of the ground, and the ground made to meet it. */
function floorFor(m: RiftMap, at: (u: number, z: number) => number, u0: number, u1: number, z0: number, z1: number, want = 0): number {
  let s = 0, n = 0;
  for (let z = z0; z <= z1; z++) for (let u = u0; u <= u1; u++) { s += Math.min(60, at(u, z)); n++; }
  const y = want || Math.round(s / n);
  for (let z = z0 - 2; z <= z1 + 2; z++) for (let u = u0 - 2; u <= u1 + 2; u++) { const h = at(u, z), x = bx(u); if (h > 64) continue; for (let k = y; k < y + 9; k++) m.put(x, k, z, 0); for (let k = Math.min(h, y - 1) - 1; k < y - 1; k++) m.put(x, k, z, K.ROCK); m.put(x, y - 1, z, K.EARTH); }
  return y;
}

// --- what grows ------------------------------------------------------------------------------------

function pine(m: RiftMap, u: number, y: number, z: number, h: number): void {
  const x = bx(u), lean = rnd(u, z, 61) < 0.5 ? 1 : -1;
  for (let k = 0; k < h; k++) m.put(x + (k > h * 0.55 ? lean : 0), y + k, z, K.POST);
  const pad = (cx: number, cy: number, cz: number, r: number): void => { for (let c = -r; c <= r; c++) for (let a = -r; a <= r; a++) if (a * a * 0.8 + c * c < r * r + 0.6 - rnd(cx + a, cz + c, cy) * 1.6 && !m.get(cx + a, cy, cz + c)) m.put(cx + a, cy, cz + c, K.PINE); };
  pad(x + lean, y + h, z, 2); pad(x + lean, y + h + 1, z, 1); pad(x - 1, y + Math.round(h * 0.55), z + 1, 2); pad(x + 2, y + Math.round(h * 0.75), z - 1, 2);
}
export function peach(m: RiftMap, u: number, y: number, z: number, h: number): void {
  const x = bx(u);
  for (let k = 0; k < h; k++) m.put(x, y + k, z, K.POST);
  m.put(x + 1, y + h - 1, z, K.POST); m.put(x - 1, y + h - 2, z, K.POST);
  for (let j = -1; j <= 2; j++) for (let c = -3; c <= 3; c++) for (let a = -3; a <= 3; a++) if (a * a + c * c + j * j * 2.4 < 8.6 - rnd(x + a, z + c, j) * 4.4 && !m.get(x + a, y + h + j, z + c)) m.put(x + a, y + h + j, z + c, K.BLOSSOM);
  for (let i = 0; i < 5; i++) { const a = Math.round((rnd(u, i, 62) - 0.5) * 8), c = Math.round((rnd(z, i, 63) - 0.5) * 8); if (grows(m, u - a, y, z + c)) m.put(x + a, y, z + c, B.PINK_PETALS, i % 4); }
}
function willow(m: RiftMap, u: number, y: number, z: number): void {
  const x = bx(u), h = 6;
  for (let k = 0; k < h; k++) m.put(x, y + k, z, K.POST);
  for (let j = 0; j <= 1; j++) for (let c = -3; c <= 3; c++) for (let a = -3; a <= 3; a++) { const d = a * a + c * c; if (d < 10.5 - j * 6 && !m.get(x + a, y + h + j, z + c)) m.put(x + a, y + h + j, z + c, B.BAMBOO_LEAVES); if (!j && d > 4.5 && d < 10.5 && rnd(x + a, z + c, 64) < 0.62) for (let k = 1, n = 1 + Math.floor(rnd(x + a, z + c, 65) * 4); k <= n; k++) if (!m.get(x + a, y + h - k, z + c)) m.put(x + a, y + h - k, z + c, K.VINE); }
}
function bamboo(m: RiftMap, u: number, y: number, z: number, h: number): void {
  const x = bx(u);
  for (let k = 0; k < h; k++) m.put(x, y + k, z, K.BAMBOO);
  for (const [k, n] of [[h - 1, 4], [h - 4, 2]]) for (let i = 0; i < n; i++) { const s = (i + (u & 1) * (n === 2 ? 1 : 0)) % 4, a = [1, 0, -1, 0][s], c = [0, 1, 0, -1][s]; if (!m.get(x + a, y + k, z + c)) m.put(x + a, y + k, z + c, B.BAMBOO_LEAVES); }
  m.put(x, y + h, z, B.BAMBOO_LEAVES);
}
/** Four red posts and a roof with turned-up corners. */
function pavilion(m: RiftMap, u: number, y: number, z: number): void {
  const x = bx(u);
  for (let c = -3; c <= 3; c++) for (let a = -3; a <= 3; a++) { for (let k = 0; k < 7; k++) m.put(x + a, y + k, z + c, 0); m.put(x + a, y - 1, z + c, K.STONE); if (!m.get(x + a, y - 2, z + c)) m.put(x + a, y - 2, z + c, K.ROCK); }
  for (const a of [-2, 2]) for (const c of [-2, 2]) for (let k = 0; k < 4; k++) m.put(x + a, y + k, z + c, K.LACQUER);
  for (let r = 3; r >= 0; r--) for (let c = -r; c <= r; c++) for (let a = -r; a <= r; a++) if (r === 0 || Math.max(Math.abs(a), Math.abs(c)) === r) {
    const corner = Math.abs(a) === r && Math.abs(c) === r;
    if (r === 0 || corner) m.put(x + a, y + 4 + (3 - r) + (corner && r === 3 ? 1 : 0), z + c, K.TILE); else m.put(x + a, y + 4 + (3 - r), z + c, B.ROOF_TILE_STAIRS, c === -r ? 2 : c === r ? 0 : a === -r ? 3 : 1);
  }
  m.put(x, y + 5, z, K.LANTERN);
}

// --- behind the hill ------------------------------------------------------------------------------------

function village(m: RiftMap): void {
  const y = 49, bare = (u0: number, u1: number, z0: number, z1: number, id: number): void => { for (let z = z0; z <= z1; z++) for (let u = u0; u <= u1; u++) { const x = bx(u); for (let k = y; k < y + 26; k++) m.put(x, k, z, 0); for (let k = 45; k < y - 1; k++) m.put(x, k, z, K.ROCK); m.put(x, y - 1, z, id); } };
  // a level floor in the hollow (round at its ends), and the way through the hill to it
  for (let z = -101; z <= -66; z++) for (let u = 66; u <= 166; u++) if (oval(u, z, 116, -84, 47 + 4 * hills(u, z, 8, 71), 16 + 3 * hills(u, z, 7, 72)) < 1 && oval(u, z, 60, -83, 18.6, 12) > 1) bare(u, u, z, z, K.EARTH);
  for (let z = PASS.z0 + 6; z >= PASS.z1 - 2; z--) for (let u = PASS.u - 3; u <= PASS.u + 3; u++) {
    const x = bx(u), q = Math.abs(u - PASS.u - Math.round(1.2 * Math.sin(z * 0.2))), h = 6 - (q > 1 ? q - 1 : 0) - (q > 2 ? 1 : 0);
    if (q > 3) continue;
    for (let k = 51; k < 51 + h; k++) m.put(x, k, z, 0);
    if (z > PASS.z1 + 4) m.put(x, 50, z, q < 2 ? K.STONE : K.SLATE); else { m.put(x, 50, z, 0); m.put(x, 49, z, z > PASS.z1 + 2 ? B.STONE_BRICK_STAIRS : 0, z > PASS.z1 + 2 ? 2 : undefined); m.put(x, 48, z, K.STONE); }
    if (m.get(x, 49, z) === 0 && z > PASS.z1 + 4) m.put(x, 49, z, K.ROCK);
    if (q === 3 && (z & 7) === 0) { m.put(x, 51, z, K.LANTERN); }
  }
  // the lane, a square with an old peach tree and a well
  for (let u = 74; u <= 152; u++) for (let k = -1; k <= 1; k++) m.put(bx(u), y - 1, -84 + k + Math.round(1.3 * Math.sin(u * 0.13)), rnd(u, k, 73) < 0.8 ? K.STONE : K.SLATE);
  for (let z = -83; z <= -67; z++) for (let k = -1; k <= 1; k++) m.put(bx(PASS.u + k), y - 1, z, K.STONE);
  for (let z = -89; z <= -79; z++) for (let u = 107; u <= 117; u++) if (oval(u, z, 112, -84, 5.7, 5.7) < 1) m.put(bx(u), y - 1, z, K.STONE);
  peach(m, 109, y, -87, 7);
  for (const [a, c] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [-1, 1], [1, -1]]) { m.put(bx(115) + a, y, -86 + c, a && c ? K.POST : B.STONE_BRICK_SLAB, a && c ? undefined : 0); if (a && c) { m.put(bx(115) + a, y + 1, -86 + c, K.POST); } m.put(bx(115) + a, y + 2, -86 + c, B.ROOF_TILE_SLAB, 0); }
  m.put(bx(115), y + 2, -86, B.ROOF_TILES); for (let k = 45; k < y; k++) m.put(bx(115), k, -86, B.WATER);
  // the houses: some along the back, some with their backs to the hill you came through
  const row: [number, number, number, number, number, 0 | 2, NonNullable<Parameters<typeof house>[9]>][] = [
    [80, -97, 88, -91, 4, 2, { bed: true, shelf: true }], [94, -98, 104, -91, 5, 2, { chest: 'ink:elder', shelf: true, bed: true }], [119, -97, 126, -91, 4, 2, { bed: true }], [131, -96, 141, -90, 4, 2, { shelf: true, chest: '-' }],
    [84, -78, 91, -72, 4, 0, { bed: true }], [96, -77, 104, -71, 4, 0, { chest: '-', shelf: true }], [121, -78, 129, -71, 5, 0, { bed: true, chest: '-' }],
  ];
  for (const [u0, z0, u1, z1, h, door, fit] of row) { bare(u0 - 1, u1 + 1, z0 - 1, z1 + 1, K.EARTH); house(m, bx(u1), z0, bx(u0), z1, y, h, door, VILLAGE, fit); const mid = Math.floor((bx(u1) + bx(u0)) / 2), out = door === 2 ? 1 : -1, z = door === 2 ? z1 : z0; for (let k = 1; k < 7; k++) if (m.get(mid, y - 1, z + out * k) === K.EARTH) m.put(mid, y - 1, z + out * k, K.STONE); m.put(mid + 2, y, z + out, B.STONE_LANTERN); }
  // gardens: rice in shallow water, melons, a fence of bamboo
  for (let z = -80; z <= -72; z++) for (let u = 136; u <= 150; u++) { if (oval(u, z, 143, -76, 7.6, 4.6) > 1) continue; m.put(bx(u), y - 1, z, B.WATER); m.put(bx(u), y - 2, z, B.MUD); if ((u + z) % 2 === 0) m.put(bx(u), y, z, B.LOTUS_PAD); }
  for (let z = -95; z <= -90; z++) for (let u = 146; u <= 153; u++) if (m.get(bx(u), y - 1, z) === K.EARTH) { if (z === -92) m.put(bx(u), y - 1, z, B.WATER); else { m.put(bx(u), y - 1, z, B.FARMLAND); m.put(bx(u), y, z, [B.WHEAT_2, B.CARROT_2, B.BEETROOT_2][Math.abs(z) % 3]); } }
  for (const [u, z, h] of [[76, -90, 5], [92, -80, 5], [116, -74, 4], [128, -86, 6], [144, -86, 5], [156, -84, 5]]) if (m.get(bx(u), y - 1, z) === K.EARTH) peach(m, u, y, z, h);
  for (const [u, z] of [[82, -82], [98, -86], [124, -82], [140, -82]]) lamp(m, u, y, z);
  m.mark('village', wx(112), y, -80, 0);
  // the landing on the lake
  for (let u = 72; u <= 79; u++) for (let k = 0; k < 2; k++) { m.put(bx(u), 47, -81 - k, K.PLANK); m.put(bx(u), 48, -81 - k, 0); m.put(bx(u), 49, -81 - k, 0); }
  for (const u of [78, 79]) for (let k = 0; k < 2; k++) m.put(bx(u), 48, -81 - k, u === 79 ? K.PLANK : B.OAK_STAIRS, u === 79 ? undefined : 1);
  shard(m, 3, wx(101), y, -98 + 1.5 + 4);
}
function lamp(m: RiftMap, u: number, y: number, z: number): void { const x = bx(u); m.put(x, y, z, K.POST); m.put(x, y + 1, z, K.POST); m.put(x, y + 2, z, K.LANTERN); m.put(x, y + 3, z, B.ROOF_TILE_SLAB, 0); }

/** A dark place under the hill, off the way through it: whoever is left of the paper folk keeps to it. */
function cave(m: RiftMap): void {
  const rooms: [number, number, number, number, number][] = [[130, -52, 9, 6, 7], [148, -55, 9, 7, 9], [165, -50, 8, 6, 6]], y = 51;
  for (let z = -64; z <= -42; z++) for (let u = PASS.u + 3; u <= 174; u++) {
    let h = 0;
    for (const [cu, cz, ru, rz, k] of rooms) { const d = oval(u, z, cu, cz, ru + 2 * hills(u, z, 5, 81), rz + 2 * hills(u, z, 4, 82)); if (d < 1) h = Math.max(h, k * Math.sqrt(1 - d * d) + 1.6); }
    if (u < 166 && Math.abs(z + 52 + Math.round(2 * Math.sin(u * 0.17))) < 2) h = Math.max(h, 3.4);
    if (h < 2) continue;
    const x = bx(u);
    for (let k = y; k < y + h; k++) m.put(x, k, z, 0);
    m.put(x, y - 1, z, rnd(u, z, 83) < 0.3 ? K.SLATE : K.ROCK); m.put(x, y - 2, z, K.ROCK);
    if (rnd(u, z, 84) < 0.05) m.put(x, y, z, B.STALAGMITE);
  }
  for (const [u, z] of [[128, -52], [134, -50], [147, -57], [151, -52], [164, -50]]) m.mark('foe', wx(u), y, z);
  m.put(bx(168), y, -50, B.CHEST); m.mark('chest:ink:cave', bx(168), y, -50);
  shard(m, 5, wx(150), y, -59.5);
}

// --- the road beyond the valley ---------------------------------------------------------------------------

function far(m: RiftMap): void {
  const s = front();
  for (let u = VALE.u1 + 1; u < s.end; u++) {
    const deep = 1 + Math.floor(5 * hills(Math.floor(u / 9), 0, 2, 91)), top = road(u);
    for (let y = 40; y < 158; y++) {
      const id = s.at(u, y);
      if (!id || id === G.PAPER) continue;
      const own = (id === K.ROCK || id === K.EARTH || id === K.STONE) && y < top && y > top - 6;
      for (let k = 1; k <= (own ? deep : id === K.TILE ? 2 : 0); k++) if (!m.get(bx(u), y, BACK - k)) m.put(bx(u), y, BACK - k, id);
      if (own && y < top - 1) for (let k = 1; k <= 2; k++) if (!m.get(bx(u), y, FRONT + k) && y < top - k) m.put(bx(u), y, FRONT + k, y === top - k - 1 ? K.EARTH : id);
    }
    if (top && deep > 3 && m.get(bx(u), top - 1, 4) === K.EARTH && !m.get(bx(u), top, 4)) { const r = rnd(u, 5, 92); if (r < 0.07) { if (u > 262 && u < 540) for (let i = 0; i < 2; i++) bamboo(m, u + i, top, 3 + i, 8 + (u % 5)); else if (r < 0.04) pine(m, u, top, 4, 6); else peach(m, u, top, 4, 4); } else if (r < 0.3) m.put(bx(u), top, 4, r < 0.18 ? B.TALL_GRASS : B.FERN); }
  }
  // basins for the water that was only drawn
  for (const [a, b, y] of s.spots.water) if (a > VALE.u1) for (let u = a - 1; u <= b + 1; u++) for (let z = 1; z <= 14; z++) {
    const x = bx(u), rim = z === 1 || z === 14 || u === a - 1 || u === b + 1, deep = 2 + Math.round(2 * soft(0, 5, Math.min(z - 1, 14 - z, u - a + 1, b + 1 - u)));
    for (let k = 1; k <= deep + 1; k++) if (!m.get(x, y - k, z)) m.put(x, y - k, z, rim || k > deep ? (rim && k === 1 ? K.EARTH : K.ROCK) : B.WATER);
    if (!rim && rnd(u, z, 93) < 0.06 && !m.get(x, y, z)) m.put(x, y, z, rnd(u, z, 94) < 0.3 ? B.LOTUS_FLOWER : B.LOTUS_PAD);
  }
  ISLES.forEach(([u, name], i) => isle(m, u, road(u), name, i));
  gardens(m); dragonGate(m);
  // where the ray's wings are needed: a pavilion on a cloud, out over the valley
  const cu = 168, cz = -19, cy = 101;
  for (let c = -6; c <= 6; c++) for (let a = -8; a <= 8; a++) { const d = Math.hypot(a / 8, c / 6); if (d < 1) for (let k = 0; k < 1 + 3 * (1 - d); k++) m.put(bx(cu) + a, cy - 1 - k, cz + c, K.CLOUD); }
  vault(m, bx(cu), cy, cz);
}

/** The gardens, in stone and water now: the bridge over the pool on the road, the white wall with its round gate, and what is behind it. */
function gardens(m: RiftMap): void {
  const s = front();
  for (const [a, b, y] of s.spots.pond ?? []) for (let u = a - 1; u <= b + 1; u++) for (let z = 4; z <= 14; z++) {
    const x = bx(u), edge = z === 4 || z === 14 || u < a || u > b, road = z >= BACK && z <= FRONT;
    for (let k = 1; k <= 4; k++) if (!road || k > 1) m.put(x, y - k, z, edge ? (k === 1 ? K.EARTH : K.ROCK) : k === 1 ? 0 : k < 4 ? B.WATER : K.ROCK);
    if (!road) for (let k = 0; k < 6; k++) m.put(x, y + k, z, 0);
    if (!edge && !road && rnd(u, z, 95) < 0.09) m.put(x, y - 1, z, rnd(u, z, 96) < 0.35 ? B.LOTUS_FLOWER : B.LOTUS_PAD);
  }
  s.yard.filter((q) => q.kind === 'wall').forEach((q, n) => {
    const YARD = GARDENS[n];
    const gx = Math.floor(wx(q.u) - q.w / 2 + q.moon), put = (x: number, z: number, y: number, id: number): void => { m.put(gx + x, q.y + y, 3 - z, id); };
    for (let z = 0; z <= YARD.back; z++) for (let x = YARD.left; x <= YARD.right; x++) {
      const wet = z > 0 && z < YARD.back && pool(x, z - 0.1, YARD) < 0, over = onBridge(x, z - 0.1, YARD, 0.2);
      for (let k = 0; k < 16; k++) put(x, z, k, 0);
      put(x, z, -1, wet ? (over ? K.PLANK : B.WATER) : K.EARTH); put(x, z, -2, wet ? B.WATER : K.EARTH); for (let k = 3; k < 6; k++) put(x, z, -k, K.ROCK);
      const wall = z === 0 || z === YARD.back || x === YARD.left || x === YARD.right, door = z === 0 ? Math.abs(x) : 9;
      if (!wall) continue;
      const pane = z === YARD.back && Math.abs(x) % 4 === 2;
      for (let k = 0; k < 4; k++) if (!(door < 2 && k < (door ? 3 : 4))) put(x, z, k, pane && (k === 1 || k === 2) ? 0 : K.PLASTER);
      put(x, z, 4, K.TILE);
    }
    for (const [a, c, , h] of YARD.things) for (let k = 0; k < h; k++) put(Math.round(a), Math.min(YARD.back - 1, Math.round(c)), k, K.STONE);
    if (!YARD.pavilion) { peach(m, bx(gx - 4), q.y, 3 - 9, 5); return; }
    for (const [x, z, h] of [[-10, 9, 9], [-9, 11, 11], [-10, 13, 10], [-8, 13, 8]]) bamboo(m, bx(gx + x), q.y, 3 - z, h);
    const { x: px, z: pz } = YARD.pavilion, cx = Math.round(px), cz = Math.round(pz);
    for (const a of [-2, 2]) for (const c of [-2, 2]) for (let k = 0; k < 4; k++) put(cx + a, cz + c, k, K.LACQUER);
    for (let r = 3; r >= 0; r--) for (let c = -r; c <= r; c++) for (let a = -r; a <= r; a++) put(cx + a, cz + c, 7 - r, K.TILE);
    put(cx, cz, 3, K.LANTERN);
  });
}

/** The Dragon Gate: four posts of cinnabar, three bays of roofs, close behind the road as it was painted. */
function dragonGate(m: RiftMap): void {
  for (const q of front().yard) if (q.kind === 'gate') {
    const gx = bx(q.u), put = (x: number, y: number, z: number, id: number): void => m.put(gx + x, q.y + y, z, id);
    for (let x = -9; x <= 10; x++) for (let y = 0; y < 21; y++) for (const z of [5, 6]) put(x, y, z, 0);
    const z = 5, roof = (x0: number, x1: number, y: number): void => { for (let x = x0 - 1; x <= x1 + 1; x++) for (let c = -1; c <= 1; c++) put(x, y, z + c, K.TILE); for (let x = x0; x <= x1; x++) put(x, y + 1, z, K.TILE); put(x0 - 1, y + 1, z, K.TILE); put(x1 + 1, y + 1, z, K.TILE); };
    for (const x of [-8, -3, 3, 8]) for (let y = -6; y < (Math.abs(x) === 3 ? 14 : 10); y++) put(x, y, z, y < 1 ? K.STONE : K.LACQUER);
    for (const [x0, x1, y] of [[-8, -3, 7], [3, 8, 7], [-3, 3, 9], [-3, 3, 12]]) for (let x = x0; x <= x1; x++) put(x, y, z, K.LACQUER);
    for (let x = -2; x <= 2; x++) for (const y of [10, 11]) put(x, y, z, K.PLANK);
    roof(-8, -4, 10); roof(4, 8, 10); roof(-3, 3, 14); roof(-2, 2, 17); for (const x of [-2, 2]) for (const y of [15, 16]) put(x, y, z, K.LACQUER);
  }
}

/** A small walled pavilion whose door has a paw on it. */
function vault(m: RiftMap, x: number, y: number, z: number): void {
  for (let c = -2; c <= 2; c++) for (let a = -2; a <= 2; a++) { m.put(x + a, y - 1, z + c, K.JADE); const e = Math.max(Math.abs(a), Math.abs(c)) === 2; for (let k = 0; k < 3; k++) if (e) m.put(x + a, y + k, z + c, Math.abs(a) === 2 && Math.abs(c) === 2 ? K.LACQUER : K.PLASTER); }
  for (let r = 3; r >= 0; r--) for (let c = -r; c <= r; c++) for (let a = -r; a <= r; a++) if (Math.max(Math.abs(a), Math.abs(c)) === r) m.put(x + a, y + 3 + (3 - r), z + c, r === 0 || (Math.abs(a) === r && Math.abs(c) === r) ? K.TILE : B.ROOF_TILE_STAIRS, r === 0 || (Math.abs(a) === r && Math.abs(c) === r) ? undefined : c === -r ? 2 : c === r ? 0 : a === -r ? 3 : 1);
  for (let k = 0; k < 2; k++) m.put(x, y + k, z + 2, K.PAPER);
  m.mark('paw', x, y, z + 2); m.mark('paw', x, y + 1, z + 2);
  m.put(x, y, z - 1, B.CHEST); m.mark('chest:ink:vault', x, y, z - 1); m.put(x + 1, y + 2, z - 1, K.LANTERN);
}

function isle(m: RiftMap, u: number, y: number, name: string, i: number): void {
  for (let z = -18; z <= 6; z++) for (let a = -17; a <= 17; a++) {
    const d = oval(a, z, 0, -5, 15.5 + 2 * hills(u + a, z, 6, 95), 11 + 2 * hills(u + a, z, 5, 96)), x = bx(u + a);
    if (d > 1 && z < 3) continue;
    const base = road(u + a);
    if (z >= 3 && (d > 1.4 || Math.abs(base - y) > 1)) continue;
    const deep = 2 + 9 * Math.sqrt(Math.max(0, 1 - Math.min(1, d) ** 2)) + 2 * rnd(a, z, 97);
    for (let k = 1; k <= deep; k++) if (!m.get(x, y - k, z)) m.put(x, y - k, z, k === 1 ? K.EARTH : K.ROCK);
    for (let k = 0; k < 9; k++) if (m.get(x, y + k, z) && z < 7) m.put(x, y + k, z, 0);
    const r = rnd(u + a, z, 98); if (d < 0.95 && r < 0.12) m.put(x, y, z, r < 0.07 ? B.TALL_GRASS : B.OXEYE_DAISY);
  }
  const walled = i === 0 || i === 3; // (a garden stands there: gardens())
  if (walled) { m.mark(`isle:${name}`, wx(u), y, WALK); return; }
  pavilion(m, u - 6, y, -7);
  if (i % 2) peach(m, u + 5, y, -4, 5); else pine(m, u + 6, y, -4, 7);
  if (i === 0) for (let k = 0; k < 9; k++) bamboo(m, u + 8 - (k % 3) * 2, y, -10 + k, 9 + (k % 4));
  if (i === 4) { peach(m, u + 9, y, -9, 6); bed(m, bx(u - 6), y, -7, 1); m.put(bx(u + 2), y, -12, B.CHEST); m.mark('chest:ink:isle', bx(u + 2), y, -12); }
  lamp(m, u + 1, y, 3);
  m.mark(`isle:${name}`, wx(u), y, -3);
}

/** A gateway over the road. */
function arch(m: RiftMap, u: number): void {
  const x = bx(u), y = road(u);
  for (const z of [BACK - 1, FRONT + 1]) { for (let k = 1; k < 4; k++) if (!m.get(x, y - k, z)) m.put(x, y - k, z, K.STONE); m.put(x, y, z, K.STONE); for (let k = 1; k < 6; k++) m.put(x, y + k, z, K.LACQUER); }
  for (let z = BACK; z <= FRONT; z++) { for (let k = 0; k < 5; k++) m.put(x, y + k, z, 0); m.put(x, y + 5, z, K.POST); m.put(x, y + 4, z, z === 8 ? K.JADE : 0); m.put(x, y - 1, z, K.JADE); }
  for (let z = BACK - 2; z <= FRONT + 2; z++) { m.put(x, y + 6, z, K.TILE); m.put(x + 1, y + 6, z, B.ROOF_TILE_STAIRS, 1); m.put(x - 1, y + 6, z, B.ROOF_TILE_STAIRS, 3); }
  m.put(x, y + 7, BACK - 2, K.TILE); m.put(x, y + 7, FRONT + 2, K.TILE);
  m.mark('arch', wx(u), y, WALK);
}
