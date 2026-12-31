// What was built in the tide lands: ruins on the flats that only low tide shows,
// the rings of singing glass, and the ground of the clock tower.

import { Chunk } from '../Chunk';
import { B } from '../Blocks';
import { hash3 } from '../Noise';
import { HIGH_Y, LOW_Y, N } from './ids';
import { cityNear, drawCities } from './cities';
import { clear, put, squares } from './grow';
import { GLASS, type LandGen } from './LandGen';
import { drawEars, earDeaf, earIn } from './listening';
import { drawCradles, hollowRoom } from './cradle';
import { bedRoom, drawBeds } from './keepsake';
import { drawPit } from './pit';
import { cliffsNear } from './updraught';

export function drawBuilt(g: LandGen, c: Chunk): void {
  flatRuins(g, c);
  choirs(g, c);
  drawEars(g, c);
  drawCities(g, c);
  drawBeds(g, c);
  drawCradles(g, c);
  drawPit(g, c);
  if (g.site) clockGround(g, c);
}

/** Broken walls round a chest, down where the tide goes. */
function flatRuins(g: LandGen, c: Chunk): void {
  squares(g, c, 0x7600, 42, 7, 0.75, (x, z, r) => {
    const f = g.standAt(x, z, LOW_Y - 4, 60);
    if (f < LOW_Y + 2 || f > HIGH_Y - 3 || cliffsNear(g, x, z, 27).length || bedRoom(g, x, z, 6) || hollowRoom(g, x, z, 8)) return; // (never across a gutter)
    const w = 3 + ((r() * 2) | 0), d = 3 + ((r() * 2) | 0), door = (r() * 4) | 0;
    for (let dz = -d; dz <= d; dz++) for (let dx = -w; dx <= w; dx++) {
      const wall = Math.abs(dx) === w || Math.abs(dz) === d, h = hash3(g.seed ^ 0x7604, x + dx, 1, z + dz), post = Math.abs(dx) === w && Math.abs(dz) === d;
      if (h < 0.85 || wall) put(c, x + dx, f - 1, z + dz, h < 0.2 ? B.BASALT : N.FORGE_BRICK, true);
      for (let y = f; y < f + 4; y++) clear(c, x + dx, y, z + dz);
      if (!wall || (door < 2 ? dz === (door ? d : -d) && Math.abs(dx) < 2 : dx === (door === 2 ? w : -w) && Math.abs(dz) < 2)) continue;
      const top = post ? 3 + h * 3 : h * 3.4;
      for (let k = 0; k < top; k++) put(c, x + dx, f + k, z + dz, N.FORGE_BRICK);
    }
    put(c, x, f, z, B.CHEST_LOOT);
    put(c, x + (r() < 0.5 ? 1 : -1), f, z + (r() < 0.5 ? 1 : -1), N.TIDE_GLASS_ORE);
  }, 8);
}

// --- rings of singing glass ---------------------------------------------------------

export interface Choir {
  x: number; z: number;
  /** the height you stand at */
  y: number;
  pads: { x: number; z: number; note: number }[];
  /** the tune, as pad numbers */
  tune: number[];
}
export const CHOIR = 104;
const choirs_: WeakMap<LandGen, Map<string, Choir | null>> = new WeakMap();

/** The ring in a square of land, if it has one. */
export function choirIn(g: LandGen, gx: number, gz: number): Choir | null {
  let m = choirs_.get(g);
  if (!m) choirs_.set(g, m = new Map());
  const k = `${gx},${gz}`;
  let v = m.get(k);
  if (v !== undefined) return v;
  v = null;
  const wide = g.floorIn(gx, gz); // (before an ear, in the middle of its floor)
  for (let t = 0; t < 14 && !v; t++) {
    const h = (a: number): number => hash3(g.seed ^ 0x7700, gx * 31 + t, a, gz), x = wide && !t ? wide.x : gx * CHOIR + 12 + Math.floor(h(1) * (CHOIR - 24)), z = wide && !t ? wide.z : gz * CHOIR + 12 + Math.floor(h(2) * (CHOIR - 24));
    if (g.indexAt(x, z) !== GLASS || g.nearClock(x, z, 12) || g.nearRoad(x, z, 16) || cityNear(g, x, z, 14)) continue;
    const y = g.floorAt(x, z, 62);
    if (y < 0 || g.densityAt(x, y + 9, z) > 0) continue;
    let bad = 0;
    for (let a = 0; a < 8; a++) if (Math.abs(g.floorAt(Math.round(x + Math.cos(a * 0.785) * 8), Math.round(z + Math.sin(a * 0.785) * 8), 62) - y) > 2) bad++;
    if (bad > 2) continue;
    const pads = [0, 1, 2, 3, 4].map((i) => ({ x: Math.round(x + Math.cos(i * 1.2566 + 0.3) * 5.4), z: Math.round(z + Math.sin(i * 1.2566 + 0.3) * 5.4), note: i }));
    const tune: number[] = [];
    while (tune.length < 5) { const p = Math.floor(h(10 + tune.length * 3 + t) * 5); tune.push(p === tune[tune.length - 1] ? (p + 2) % 5 : p); }
    v = { x, y, z, pads, tune };
  }
  if (m.size > 200) m.clear();
  m.set(k, v);
  return v;
}
/** The ring nearest to a spot, within `reach`. */
export function choirNear(g: LandGen, x: number, z: number, reach: number): Choir | null {
  for (let gz = Math.floor((z - reach) / CHOIR); gz <= Math.floor((z + reach) / CHOIR); gz++) for (let gx = Math.floor((x - reach) / CHOIR); gx <= Math.floor((x + reach) / CHOIR); gx++) {
    const c = choirIn(g, gx, gz);
    if (c && Math.hypot(c.x - x, c.z - z) <= reach) return c;
  }
  return null;
}
const NOTES = [N.GLASS_0, N.GLASS_1, N.GLASS_2, N.GLASS_3, N.GLASS_4];

function choirs(g: LandGen, c: Chunk): void {
  const x0 = c.cx * 16, z0 = c.cz * 16;
  for (let gz = Math.floor((z0 - 11) / CHOIR); gz <= Math.floor((z0 + 27) / CHOIR); gz++) for (let gx = Math.floor((x0 - 11) / CHOIR); gx <= Math.floor((x0 + 27) / CHOIR); gx++) {
    const q = choirIn(g, gx, gz);
    if (!q || q.x < x0 - 11 || q.x > x0 + 27 || q.z < z0 - 11 || q.z > z0 + 27) continue;
    const { x, y, z } = q, ear = earIn(g, gx, gz), gone = ear && earDeaf(g, ear) ? ear.pieces.map((p) => p.note) : []; // (ill, notes are missing from it)
    for (let dz = -9; dz <= 9; dz++) for (let dx = -9; dx <= 9; dx++) {
      const d = Math.hypot(dx, dz);
      if (d > 9.2) continue;
      for (let k = y - 7; k < y; k++) put(c, x + dx, k, z + dz, k === y - 1 ? (Math.abs(d - 5.4) < 1.7 || d < 2.6 ? N.FORGE_BRICK : ear && gone.length ? N.EAR_DULL : N.EAR) : N.CINDERSTONE, true);
      for (let k = y; k < y + (d < 8 ? 7 : 4); k++) clear(c, x + dx, k, z + dz);
    }
    for (const p of q.pads) for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) { if (gone.includes(p.note)) clear(c, p.x + a, y - 1, p.z + b, true); else put(c, p.x + a, y - 1, p.z + b, NOTES[p.note], true); }
    for (let i = 0; i < 5; i++) { // a slim pillar of the same note behind each
      const a = i * 1.2566 + 0.3, X = Math.round(x + Math.cos(a) * 8.6), Z = Math.round(z + Math.sin(a) * 8.6);
      for (let k = 0; k < 4 + i; k++) put(c, X, y + k, Z, gone.includes(i) && k !== 1 ? N.GLASS_DUMB : NOTES[i], true); // (its colour still shows which is which)
    }
    // the chamber under the middle, shut by a lid of dull glass
    for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) for (let k = y - 7; k < y - 1; k++) {
      const wall = Math.abs(dx) === 3 || Math.abs(dz) === 3 || k === y - 7 || (k === y - 2 && (Math.abs(dx) > 1 || Math.abs(dz) > 1));
      put(c, x + dx, k, z + dz, wall ? N.FORGE_BRICK : B.AIR, true);
    }
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) put(c, x + dx, y - 1, z + dz, N.GLASS_CRACKED, true);
    for (const [dx, dz, n] of [[-1, 0, 4], [-2, 0, 3], [-2, 1, 2], [-2, 2, 1]]) for (let k = 0; k < n; k++) put(c, x + dx, y - 6 + k, z + dz, N.FORGE_BRICK, true); // steps out
    put(c, x + 2, y - 6, z, B.CHEST_LOOT, true);
    for (const [dx, dz] of [[2, 2], [2, -2]]) put(c, x + dx, y - 6, z + dz, N.TIDE_GLASS_BLOCK, true);
  }
}

// --- the clock tower's ground ----------------------------------------------------------

/** A paved round with a gateway where the lower door will be, and steps cut up
 *  the shelf behind; the tower itself belongs to its rift. */
function clockGround(g: LandGen, c: Chunk): void {
  const s = g.site!, x0 = c.cx * 16, z0 = c.cz * 16;
  if (s.x < x0 - 30 || s.x > x0 + 46 || s.z < z0 - 30 || s.z > z0 + 46) return;
  const ox = [0, -1, 0, 1][s.dir], oz = [-1, 0, 1, 0][s.dir];
  for (let dz = -s.r; dz <= s.r; dz++) for (let dx = -s.r; dx <= s.r; dx++) {
    const d = Math.hypot(dx, dz), h = hash3(g.seed ^ 0x7801, s.x + dx, 1, s.z + dz);
    if (d > s.r + 0.3) continue;
    for (let y = s.base - 4; y < s.base; y++) put(c, s.x + dx, y, s.z + dz, y < s.base - 1 ? N.CINDERSTONE : Math.abs(d - s.r + 1) < 0.8 ? B.COPPER_BLOCK : h < 0.8 ? N.FORGE_BRICK : B.BASALT, true);
    if (dx * ox + dz * oz > -s.r + 3) for (let y = s.base; y < s.base + 18; y++) clear(c, s.x + dx, y, s.z + dz);
    // twelve stones round the edge, like the hours
    if (d > s.r - 1.2) { const a = (Math.atan2(dz, dx) / Math.PI * 6 + 12) % 1; if ((a < 0.13 || a > 0.93) && !(dx * ox + dz * oz > 0 && Math.abs(dx * oz - dz * ox) < 3)) for (let k = 0; k < 2; k++) put(c, s.x + dx, s.base + k, s.z + dz, k ? B.COPPER_BLOCK : N.COLUMN_ROCK); }
  }
  // the gateway
  for (const p of [-2, 2]) for (let k = 0; k < 5; k++) put(c, s.door.x + oz * p, s.base + k, s.door.z + ox * p, N.FORGE_BRICK, true);
  for (let p = -2; p <= 2; p++) put(c, s.door.x + oz * p, s.base + 5, s.door.z + ox * p, B.COPPER_BLOCK, true);
}
