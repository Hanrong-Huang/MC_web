// The Bellows Wood (息林): the lungs of the land. Its trees grow downwards from
// the cavern's roof, forking like windpipes, and every twig ends in a hollow
// ribbed sac with a mouth at the bottom. They all draw one breath together, which
// goes through the wood as a slow wave: the sacs fill and brighten, the mouths in
// the ground blow whoever stands on them up into a sac, then it all sinks again.
// Ill, the wood is short of breath: sacs slack and torn, soot in their mouths, the
// soil cracked. It gets well one bough at a time (wood.ts). A tree keeps to its own
// square of land, two chunks by two, so neighbouring chunks never disagree.

import { type Chunk, CX, CY, CZ } from '../Chunk';
import { hash2, hash3, mulberry32 } from '../Noise';
import { cityNear } from './cities';
import { B } from '../Blocks';
import { put } from './grow';
import { DRY_Y, N, SLACK, TALL } from './ids';
import { HEARTH, type LandGen } from './LandGen';

const { abs, atan2, ceil, cos, floor, hypot, max, min, round, sin, sqrt, PI } = Math;

/** one tree to a square of this size */
export const CELL = 32;
/** `arm`: the bough it is on, 0 to 2; `lit`: alight even while it is ill */
export interface Pod { x: number; y: number; z: number; r: number; arm: number; lit: boolean; /** hollow, for whoever is blown up into it (the others are filled: half the faces) */ open?: boolean; slack?: Pod }
interface Limb { ax: number; ay: number; az: number; bx: number; by: number; bz: number; ra: number; rb: number; /** -1: the trunk */ arm: number }
/** a hole in the ground its bough breathes through, and the sac above it */
export interface Mouth { x: number; y: number; z: number; arm: number; pod: Pod }
export interface Tree { key: string; x: number; z: number; top: number; limbs: Limb[]; pods: Pod[]; mouths: Mouth[]; /** boughs that have a mouth, as bits */ arms: number }
export const WHOLE = 7;
/** A root you can walk up at the edge of the wood, to see all of it at once. */
export interface Lookout { x: number; y: number; z: number; /** into the wood */ ux: number; uz: number; path: [number, number, number][] }

interface Kept { trees: Map<string, Tree | null>; looks: Map<string, Lookout | null> }
const kept = new WeakMap<LandGen, Kept>();
function keep(g: LandGen): Kept {
  let k = kept.get(g);
  if (!k || k.trees.size > 4000) kept.set(g, k = { trees: new Map(), looks: k?.looks ?? new Map() });
  return k;
}

// --- ill or well --------------------------------------------------------------------

const keyOf = (x: number, z: number): string => `${floor(x / CELL)},${floor(z / CELL)}`;
/** Is this bough of a tree still ill? (-1: the trunk, which waits for all of them) */
export function armIll(g: LandGen, key: string, arm: number): boolean {
  if (!g.ill) return false;
  const m = g.healed.get(key) ?? 0;
  return arm < 0 ? m !== WHOLE : !(m >> arm & 1);
}
/** Is the ground ill here? What a tree has healed ends in a ragged line. */
export function groundIll(g: LandGen, x: number, z: number): boolean {
  if (!g.ill) return false;
  if (g.healed.size === 0) return true;
  const n = g.patchNoise(x * 0.09 + 40, z * 0.09) * 6, m = g.patchNoise(x * 0.09, z * 0.09 - 70) * 6;
  return g.healed.get(keyOf(x + n, z + m)) !== WHOLE;
}

// --- the lookouts -----------------------------------------------------------------

const LOOK = 96, RISE = 12, WAY = 25;
export function lookoutIn(g: LandGen, gx: number, gz: number): Lookout | null {
  const m = keep(g).looks, key = `${gx},${gz}`;
  let l = m.get(key);
  if (l === undefined) m.set(key, l = findLookout(g, gx, gz));
  return l;
}
function findLookout(g: LandGen, gx: number, gz: number): Lookout | null {
  const r = mulberry32((hash2(g.seed ^ 0x7260, gx, gz) * 4294967296) | 0);
  for (let k = 0; k < 26; k++) {
    // (kept clear of its square's edges by the whole length of the root)
    const x = gx * LOOK + 30 + floor(r() * (LOOK - 60)), z = gz * LOOK + 30 + floor(r() * (LOOK - 60)), a0 = r() * PI * 2;
    if (g.indexAt(x, z) !== HEARTH || g.nearClock(x, z, 20) || g.kept(x, z, 14)) continue;
    const y = g.floorAt(x, z, 70);
    if (y < 0) continue;
    for (let i = 0; i < 8; i++) {
      const a = a0 + i * PI / 4, ux = cos(a), uz = sin(a), at = (d: number): number => g.indexAt(round(x + ux * d), round(z + uz * d));
      if (at(18) !== HEARTH || at(36) !== HEARTH || at(52) !== HEARTH || at(-34) === HEARTH) continue;
      const fx = round(x - ux * WAY), fz = round(z - uz * WAY), fy = g.floorAt(fx, fz, 70);
      if (fy < 0 || abs(fy - y) > 7 || cityNear(g, x, z, 14)) continue;
      // the way up: a root with a slight bend, open above
      const path: [number, number, number][] = [], end = y + RISE;
      let ok = true;
      for (let s = 0; s <= WAY && ok; s++) {
        const k2 = s / WAY, side = 3 * sin(k2 * PI), px = fx + (x - fx) * k2 - uz * side, pz = fz + (z - fz) * k2 + ux * side, py = fy - 1 + (end - fy) * k2 * (0.75 + 0.25 * k2);
        ok = g.densityAt(floor(px), floor(py) + 4, floor(pz)) <= 0 && g.densityAt(floor(px), floor(py) + 2, floor(pz)) <= 0;
        path.push([px, py, pz]);
      }
      if (ok && g.densityAt(x, end + 8, z) <= 0) return { x, y: end, z, ux, uz, path };
    }
  }
  return null;
}
function lookoutNear(g: LandGen, x: number, z: number): Lookout | null { return lookoutIn(g, floor(x / LOOK), floor(z / LOOK)); }

// --- the trees ----------------------------------------------------------------------

export function treeIn(g: LandGen, gx: number, gz: number): Tree | null {
  const m = keep(g).trees, key = `${gx},${gz}`;
  let t = m.get(key);
  if (t === undefined) m.set(key, t = growTree(g, gx, gz));
  return t;
}

function growTree(g: LandGen, gx: number, gz: number): Tree | null {
  if (hash2(g.seed ^ 0x7230, gx, gz) > 0.9) return null; // (a clearing)
  const r = mulberry32((hash2(g.seed ^ 0x7231, gx, gz) * 4294967296) | 0);
  let best: Tree | null = null;
  for (let i = 0; i < 7; i++) {
    const t = tryTree(g, gx, gz, r);
    if (t && t.pods.length > (best?.pods.length ?? 0)) best = t;
    if (best && best.pods.length > (i < 3 ? 6 : 4)) break;
  }
  return best;
}
function tryTree(g: LandGen, gx: number, gz: number, r: () => number): Tree | null {
  const x0 = gx * CELL, z0 = gz * CELL, x = x0 + 9 + floor(r() * 14), z = z0 + 9 + floor(r() * 14);
  if (g.indexAt(x, z) !== HEARTH || g.nearClock(x, z, 12) || g.kept(x, z, 8) || g.clearing(x, z) || cityNear(g, x, z, 14)) return null;
  const look = lookoutNear(g, x, z), f = g.floorAt(x, z, 80);
  if (f < 0 || (look && hypot(look.x + look.ux * 4 - x, look.z + look.uz * 4 - z) < 15)) return null;
  let top = f + 6;
  while (top < 122 && g.densityAt(x, top, z) <= 0) top++;
  if (top - f < 30) return null;
  const S = min(1.05, max(0.62, (top - f) / 60)), limbs: Limb[] = [], pods: Pod[] = [], mouths: Mouth[] = [];
  const limb = (a: number[], b: number[], ra: number, rb: number, arm = -1): void => { limbs.push({ ax: a[0], ay: a[1], az: a[2], bx: b[0], by: b[1], bz: b[2], ra, rb, arm }); };
  // roots gripping the roof, the windpipe, its first fork
  const turn = r() * PI * 2, fork = [x + (r() - 0.5) * 4, top - (13 + r() * 6) * S, z + (r() - 0.5) * 4], neck = [x, top - 4, z];
  for (let i = 0; i < 6; i++) { const a = turn + i * 1.047 + (r() - 0.5) * 0.5, d = 5 + r() * 3; limb(neck, [x + cos(a) * d, top + 1.5, z + sin(a) * d], 1.7 * S, 0.8); }
  limb([x, top + 3, z], neck, 3.2 * S, 2.5 * S); limb(neck, fork, 2.5 * S, 1.9 * S);
  const hang = (tip: number[], big: number, arm: number): boolean => {
    for (const k of [1, 0.8, 0.62]) {
      const rr = round(max(2.5, big * k) * 4) / 4, h = rr * TALL, px = round(tip[0]) + 0.5, pz = round(tip[2]) + 0.5, py = round(tip[1] - h) + 0.5;
      if (px - rr < x0 + 1 || px + rr > x0 + CELL - 1 || pz - rr < z0 + 1 || pz + rr > z0 + CELL - 1) continue;
      if (g.clearing(px, pz)) continue; // (nothing hangs before the cliff with the name)
      const ground = g.floorAt(floor(px), floor(pz), 90);
      if (ground < 0 || py - h < ground + 6) continue;
      if (look && hypot(look.x + look.ux * 7 - px, look.z + look.uz * 7 - pz) < rr + 12) continue;
      let ok = true;
      for (const q of [-0.9, 0, 0.9]) for (const [dx, dz] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) if (g.densityAt(floor(px + dx * rr * (1 - abs(q) * 0.5)), floor(py + q * h), floor(pz + dz * rr * (1 - abs(q) * 0.5))) > 0) ok = false;
      for (const p of pods) if (hypot(p.x - px, (p.y - py) / TALL, p.z - pz) < p.r + rr + 1.2) ok = false;
      if (!ok) continue;
      const p: Pod = { x: px, y: py, z: pz, r: rr, arm, lit: hash3(g.seed ^ 0x7232, floor(px), 3, floor(pz)) < 0.12 };
      pods.push(p);
      // a mouth in the ground under it, where the breath can reach: one to a bough
      if (py - h - ground < 25 && !mouths.some((q) => q.arm === arm)) { mouths.push({ x: floor(px), y: ground, z: floor(pz), arm, pod: p }); p.open = true; }
      return true;
    }
    return false;
  };
  const down = (top - f) * 0.2;
  for (let i = 0; i < 3; i++) {
    const a = turn + i * 2.094 + (r() - 0.5) * 0.7, out = (4.5 + r() * 2.5), mid = [fork[0] + cos(a) * out, fork[1] - down * (0.6 + r() * 0.5), fork[2] + sin(a) * out];
    limb(fork, mid, 1.8 * S, 1.25 * S, i);
    const n = 2 + (r() < 0.55 ? 1 : 0);
    for (let j = 0; j < n; j++) {
      const b = a + (j - (n - 1) / 2) * 1.15 + (r() - 0.5) * 0.4, o = 3.5 + r() * 4, drop = down * (j === 1 ? 1.1 : 0.35 + r() * 0.8), tip = [mid[0] + cos(b) * o, mid[1] - 2 - drop, mid[2] + sin(b) * o], big = (3.6 + r() * 1.9) * min(1, S + 0.1);
      const was = pods.length;
      // (in the way of something: a little to the side, or higher)
      if (!hang(tip, big, i) && !hang([mid[0] + cos(b + 0.6) * o * 1.4, tip[1] + 3, mid[2] + sin(b + 0.6) * o * 1.4], big, i) && !hang([mid[0] + cos(b - 0.6) * o * 0.8, tip[1] + 5, mid[2] + sin(b - 0.6) * o * 0.8], big, i)) continue;
      const p = pods[was];
      limb(mid, [p.x, p.y + p.r * TALL - 0.5, p.z], 1.2 * S, 0.85, i);
    }
  }
  if (!mouths.length) return null;
  let arms = 0;
  for (const q of mouths) arms |= 1 << q.arm;
  return { key: `${gx},${gz}`, x, z, top, limbs, pods, mouths, arms };
}

/** What a sac hangs like while it is ill: narrower, longer, from the same twig. */
export function slack(p: Pod): Pod {
  if (p.slack) return p.slack;
  const r = round(p.r * 0.84 * 4) / 4, h = r * SLACK;
  return p.slack = { ...p, r, y: round(p.y + p.r * TALL - h) + 0.5 };
}

/** The trees about a spot. */
export function treesNear(g: LandGen, x: number, z: number, reach: number): Tree[] {
  const out: Tree[] = [];
  for (let gz = floor((z - reach) / CELL); gz <= floor((z + reach) / CELL); gz++) for (let gx = floor((x - reach) / CELL); gx <= floor((x + reach) / CELL); gx++) {
    const t = treeIn(g, gx, gz);
    if (t) out.push(t);
  }
  return out;
}

// --- into the chunk ----------------------------------------------------------------------

export function drawBellows(g: LandGen, c: Chunk): void {
  const t = treeIn(g, floor(c.cx * CX / CELL), floor(c.cz * CZ / CELL));
  if (t) drawTree(g, c, t);
  const bx = c.cx * CX, bz = c.cz * CZ;
  for (let gz = floor((bz - 30) / LOOK); gz <= floor((bz + CZ + 30) / LOOK); gz++) for (let gx = floor((bx - 30) / LOOK); gx <= floor((bx + CX + 30) / LOOK); gx++) {
    const l = lookoutIn(g, gx, gz);
    if (l) drawLookout(g, c, l);
  }
}
function drawTree(g: LandGen, c: Chunk, t: Tree): void {
  for (const p of t.pods) drawPod(g, c, p, armIll(g, t.key, p.arm));
  for (const l of t.limbs) drawLimb(c, l, armIll(g, t.key, l.arm) ? N.DRY_WOOD : N.BREATHWOOD);
  for (const m of t.mouths) drawMouth(g, c, m, armIll(g, t.key, m.arm));
}

const PARTS = new Set<number>([N.SAC, N.SAC_DRY, N.SAC_RIB, N.SOOT]);
/** Bring a chunk that is there already up to how the wood is now: what was slack
 *  is full, what was cracked is whole. What people built stays as it is. */
export function mend(g: LandGen, c: Chunk): void {
  const d = c.data, bx = c.cx * CX, bz = c.cz * CZ, t = treeIn(g, floor(bx / CELL), floor(bz / CELL));
  if (t) {
    for (const p of t.pods) {
      if (armIll(g, t.key, p.arm)) continue;
      const q = slack(p), h = q.r * SLACK + 2;
      for (let y = floor(q.y - h); y <= q.y + h; y++) for (let z = max(0, floor(q.z - q.r - 2) - bz); z <= min(CZ - 1, ceil(q.z + q.r + 2) - bz); z++) for (let x = max(0, floor(q.x - q.r - 2) - bx); x <= min(CX - 1, ceil(q.x + q.r + 2) - bx); x++) {
        const i = x | (z << 4) | (y << 8);
        if (PARTS.has(d[i])) d[i] = B.AIR;
      }
    }
    for (const l of t.limbs) if (!armIll(g, t.key, l.arm)) drawLimb(c, l, B.AIR, N.DRY_WOOD);
    for (const m of t.mouths) if (!armIll(g, t.key, m.arm)) for (let y = 0; y < 2; y++) for (let k = -2; k <= 2; k++) for (let j = -2; j <= 2; j++) {
      const x = m.x + j - bx, z = m.z + k - bz, i = x | (z << 4) | ((m.y + y) << 8);
      if (x >= 0 && x < CX && z >= 0 && z < CZ && d[i] === N.SOOT) d[i] = B.AIR;
    }
    drawTree(g, c, t);
  }
  const whole = !t || !armIll(g, t.key, -1);
  for (let z = 0; z < CZ; z++) for (let x = 0; x < CX; x++) {
    const wx = bx + x, wz = bz + z;
    if (groundIll(g, wx, wz)) continue;
    for (let y = DRY_Y - 1; y < CY - 4; y++) {
      const i = x | (z << 4) | (y << 8), id = d[i];
      if (id < N.SAC_DRY || id > N.SOOT) continue;
      const open = d[i + 256] === B.AIR;
      if (id === N.DRY_GRASS) d[i] = N.EMBERGRASS;
      else if (id === N.DRY_SOIL || (id === N.SOOT && (whole || y <= g.floorAt(wx, wz, 90)))) { d[i] = N.HEARTH_SOIL; if (open && grassy(g, wx, y, wz)) d[i + 256] = N.EMBERGRASS; }
      else if (whole) d[i] = id === N.DRY_WOOD ? N.BREATHWOOD : id === N.SAC_DRY ? N.SAC : id; // (buds under the roof)
    }
  }
  for (const [gx, gz] of [[floor((bx - 30) / LOOK), floor((bz - 30) / LOOK)], [floor((bx + 46) / LOOK), floor((bz - 30) / LOOK)], [floor((bx - 30) / LOOK), floor((bz + 46) / LOOK)], [floor((bx + 46) / LOOK), floor((bz + 46) / LOOK)]]) {
    const l = g.ill ? null : lookoutIn(g, gx, gz);
    if (l) { for (let i = 0; i < d.length; i++) if (d[i] === N.DRY_WOOD) d[i] = N.BREATHWOOD; break; }
  }
}
/** Does embergrass stand on this ground, once it is well? */
export const grassy = (g: LandGen, x: number, y: number, z: number): boolean => hash3(g.seed ^ 0x7f10, x, y, z) < 0.15;

/** `was`: only over that block, instead of into the open. */
function drawLimb(c: Chunk, l: Limb, id: number, was = -1): void {
  const R = max(l.ra, l.rb) + 0.5, bx = c.cx * CX, bz = c.cz * CZ;
  const xa = max(bx, floor(min(l.ax, l.bx) - R)), xb = min(bx + CX - 1, ceil(max(l.ax, l.bx) + R)), za = max(bz, floor(min(l.az, l.bz) - R)), zb = min(bz + CZ - 1, ceil(max(l.az, l.bz) + R));
  if (xa > xb || za > zb) return;
  const ux = l.bx - l.ax, uy = l.by - l.ay, uz = l.bz - l.az, uu = ux * ux + uy * uy + uz * uz;
  for (let y = floor(min(l.ay, l.by) - R); y <= ceil(max(l.ay, l.by) + R); y++) for (let z = za; z <= zb; z++) for (let x = xa; x <= xb; x++) {
    const px = x + 0.5 - l.ax, py = y + 0.5 - l.ay, pz = z + 0.5 - l.az, k = min(1, max(0, (px * ux + py * uy + pz * uz) / uu)), rr = l.ra + (l.rb - l.ra) * k;
    if ((px - ux * k) ** 2 + (py - uy * k) ** 2 + (pz - uz * k) ** 2 <= rr * rr) { if (was < 0) put(c, x, y, z, id); else if (c.data[(x - bx) | ((z - bz) << 4) | (y << 8)] === was) c.data[(x - bx) | ((z - bz) << 4) | (y << 8)] = id; }
  }
}

/** How wide a sac is at a height: round above, fuller below, like a drop. */
const wide = (p: Pod, dy: number, h: number): number => { const t = dy / h; return abs(t) >= 1 ? 0 : p.r * sqrt(1 - t * t) * (1 - 0.16 * t); };

function drawPod(g: LandGen, c: Chunk, pod: Pod, ill: boolean): void {
  const p = ill ? slack(pod) : pod;
  const bx = c.cx * CX, bz = c.cz * CZ, R = p.r + 1.2, xa = max(bx, floor(p.x - R)), xb = min(bx + CX - 1, ceil(p.x + R)), za = max(bz, floor(p.z - R)), zb = min(bz + CZ - 1, ceil(p.z + R));
  if (xa > xb || za > zb) return;
  const h = p.r * (ill ? SLACK : TALL), sac = ill && !p.lit ? N.SAC_DRY : N.SAC, n = pod.r > 3.9 ? 8 : 4, turn = n === 4 ? PI / 4 : 0, rip = hash2(g.seed ^ 0x7233, floor(p.x), floor(p.z)) * PI * 2, low = floor(p.y - h);
  for (let y = low; y <= ceil(p.y + h); y++) {
    const dy = y + 0.5 - p.y, w = wide(p, dy, h), wu = wide(p, dy + 1, h), wd = wide(p, dy - 1, h);
    if (w <= 0) continue;
    for (let z = za; z <= zb; z++) for (let x = xa; x <= xb; x++) {
      const dx = x + 0.5 - p.x, dz = z + 0.5 - p.z, q = hypot(dx, dz);
      if (q > w + 0.25) continue;
      const out = q + 1 > w + 0.25 || q > wu + 0.25 || q > wd + 0.25, mouth = dy < -h * 0.55 && q < 1.55;
      if (mouth) { if (ill && dy < -h + 2.6 && hash3(g.seed ^ 0x7234, x, y, z) < 0.85) put(c, x, y, z, N.SOOT); continue; }
      if (!out) { if (!p.open) put(c, x, y, z, ill ? N.SOOT : N.SAC_RIB); continue; }
      const a = atan2(dz, dx), rib = abs(sin((a - turn) * n / 2)) * q * 2 / n < 0.7, lip = dy < -h * 0.55 && q < 2.65;
      if (rib || lip || dy > h * 0.8) { put(c, x, y, z, N.SAC_RIB); continue; }
      if (ill) {
        // torn down one side, and worn through here and there
        const da = abs(((a - rip) % (2 * PI) + 3 * PI) % (2 * PI) - PI);
        if ((!p.lit && da < 0.5 && abs(dy) < h * 0.5) || hash3(g.seed ^ 0x7235, x, y, z) < (p.lit ? 0.05 : 0.13)) continue;
      }
      put(c, x, y, z, sac);
    }
  }
}

/** The mouth in the ground: a raised lip about it. Ill, it is choked with soot,
 *  and still blows a little once that is dug away. */
function drawMouth(g: LandGen, c: Chunk, m: Mouth, ill: boolean): void {
  put(c, m.x, m.y - 1, m.z, N.HEARTH_VENT, true);
  for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {
    const q = hypot(dx, dz), h = hash3(g.seed ^ 0x7236, m.x + dx, 1, m.z + dz);
    if (q > 2.3) continue;
    if (ill && (q < 1.1 || h < 0.35)) { if (q < 1.1) put(c, m.x + dx, m.y, m.z + dz, N.SOOT); if (q < 0.5) put(c, m.x, m.y + 1, m.z, N.SOOT); }
    if (q > 0.5) { put(c, m.x + dx, m.y - 1, m.z + dz, N.SAC_RIB, q < 1.6); if (q > 1.6 && h < 0.7) put(c, m.x + dx, m.y, m.z + dz, N.SAC_RIB); }
  }
}

function drawLookout(g: LandGen, c: Chunk, l: Lookout): void {
  const bx = c.cx * CX, bz = c.cz * CZ;
  if (abs(l.x - bx - 8) > 42 || abs(l.z - bz - 8) > 42) return;
  const wood = g.ill ? N.DRY_WOOD : N.BREATHWOOD;
  const seg = (a: readonly number[], b: readonly number[], ra: number, rb: number): void => drawLimb(c, { ax: a[0], ay: a[1], az: a[2], bx: b[0], by: b[1], bz: b[2], ra, rb, arm: -1 }, wood);
  // the root: round below, its back trodden flat, a step at a time
  for (let i = 0; i < l.path.length; i++) {
    const [px, py, pz] = l.path[i], y = floor(py);
    for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) for (let dy = -3; dy <= 0; dy++) if (dx * dx + dz * dz + dy * dy * 0.7 < 5) put(c, floor(px) + dx, y + dy, floor(pz) + dz, dy === 0 && abs(dx) + abs(dz) < 3 ? N.SAC_RIB : wood);
  }
  // its end, spread like a hand, with a rim of ribs toward the wood
  const y = l.y - 1;
  for (let dz = -5; dz <= 5; dz++) for (let dx = -5; dx <= 5; dx++) {
    const q = hypot(dx, dz), ahead = dx * l.ux + dz * l.uz;
    if (q > 4.4) continue;
    put(c, l.x + dx, y, l.z + dz, N.SAC_RIB);
    if (q < 3.2) put(c, l.x + dx, y - 1, l.z + dz, wood);
    if (q > 3.5 && ahead > -1 && ahead < 2.6) put(c, l.x + dx, y + 1, l.z + dz, N.SAC_RIB);
  }
  // and what carries it, down into the ground
  const f = g.floorAt(l.x, l.z, 70);
  for (let i = 0; i < 3; i++) { const a = i * 2.1 + l.ux, X = l.x + cos(a) * 6, Z = l.z + sin(a) * 6; seg([l.x, y - 1, l.z], [X, max(DRY_Y, f - 2), Z], 1.6, 1.2); }
}

// --- the breath -------------------------------------------------------------------------------

/** seconds of a breath, and how many of them it draws in */
export const BREATH = 5.8, IN = 3.3, SHORT = 7.4;
const ease = (k: number): number => k * k * (3 - 2 * k);
/** Where in its breath the wood is at a spot (it passes through as a wave). */
const when = (time: number, x: number, z: number, whole: number): number => ((time - x * 0.021 - z * 0.013) % whole + whole) % whole;

/** How full a sac is, 0 to 1. */
export function fillAt(time: number, x: number, z: number, ill: boolean): number {
  if (!ill) { const t = when(time, x, z, BREATH); return t < IN ? ease(t / IN) : 1 - ease((t - IN) / (BREATH - IN)); }
  // draws a little, catches, draws again, and lets go all at once
  const t = when(time, x, z, SHORT);
  if (t < 1.3) return 0.3 * ease(t / 1.3);
  if (t < 2.4) return 0.3 - 0.07 * sin((t - 1.3) * 17) * (2.4 - t);
  if (t < 3.8) return 0.3 + 0.16 * ease((t - 2.4) / 1.4);
  return t < 4.7 ? 0.46 * (1 - ease((t - 3.8) / 0.9)) : 0;
}
/** How hard the mouths in the ground blow, 0 to 1: while the wood breathes in. */
export function blowAt(time: number, x: number, z: number, ill: boolean): number {
  const t = when(time, x, z, ill ? SHORT : BREATH), end = ill ? 1.3 : IN;
  return t > end ? 0 : min(1, t * 3, (end - t) * 3) * (ill ? 0.45 : 1);
}
/** How hard the warm air falls out of the sacs, 0 to 1. */
export function sighAt(time: number, x: number, z: number, ill: boolean): number {
  const t = when(time, x, z, ill ? SHORT : BREATH), a = ill ? 3.8 : IN, b = ill ? 4.7 : BREATH;
  return t < a || t > b ? 0 : sin((t - a) / (b - a) * PI) * (ill ? 0.5 : 1);
}
