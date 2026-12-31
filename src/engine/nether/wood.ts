// The Bellows Wood in the game: its breath, and how it gets well. Every bough is
// choked with soot where it breathes; a flame at the mouth in the ground (a
// Lampwick's, drawn there, or your own) runs up the draught and burns the bough
// free. When the last bough of a tree is free the tree sneezes, whoever stands at
// its mouth goes up with it, and colour comes back into the ground about it. A few
// trees are enough: then the rest of the wood catches its breath by itself.

import * as THREE from 'three';
import type { AudioEngine } from '../Audio';
import type { MobKind } from '../EntityManager';
import { chunkKey, CX, CZ } from '../Chunk';
import { particles } from '../gfx/Particles';
import { I, isSolid } from '../Blocks';
import { TIDE_AIR } from './air';
import { armIll, BREATH, blowAt, CELL, fillAt, groundIll, mend, sighAt, slack, treesNear, WHOLE, type Mouth, type Pod, type Tree } from './bellows';
import { PODS_MAX, setPod } from './breath';
import { N, TALL } from './ids';
import type { LandGen } from './LandGen';
import { m } from '../../i18n';
import type { Lead, Part } from './guide';
import type { LandHost } from './TideLand';

const { abs, floor, hypot, max, min, random, sin, PI } = Math;
/** trees to free by hand before the wood manages the rest */
export const TREES = 3;
/** seconds the flame takes up the draught; from the last bough to the sneeze */
const RUN = 1.3, HOLD = 1.5, BLAST = 2.6;
/** how far sacs are seen to move, and where that begins to fade */
const SEEN = 70, FADE = 52;

export interface WoodSave { ok?: 1; h?: [string, number][] }
interface Fire { t: Tree; m: Mouth; at: number }
interface Spread { x: number; z: number; r: number; all: boolean; left: Set<string> }

// how the air looks well (what air.ts says) and ill: the same amber, gone dull
const WELL = { fog: TIDE_AIR.crimson.fog.clone(), ambient: TIDE_AIR.crimson.ambient.clone(), glow: TIDE_AIR.crimson.glow.clone(), glowK: TIDE_AIR.crimson.glowK };
const ILL = { fog: new THREE.Color(0x6b4829), ambient: new THREE.Color(0.235, 0.18, 0.12), glow: new THREE.Color(0.9, 0.5, 0.26), glowK: 0.52 };

export class Wood {
  private time = 0;
  private trees: Tree[] = [];
  private lookT = 0;
  private fires: Fire[] = [];
  /** boughs burnt free a moment ago: when their sacs begin to fill */
  private fresh = new Map<Pod, number>();
  private held: { t: Tree; at: number } | null = null;
  private blast: { t: Tree; until: number } | null = null;
  private spreads: Spread[] = [];
  private spreadT = 0;
  private emberT = 0;
  private probed = 0;
  private seen = new WeakSet<object>();
  /** 0 ill to 1 well, where you stand, as the air shows it */
  private air = -1;
  private airTo = 0;
  /** says something once per world (TideLand) */
  tell: (bit: number, text: string) => void = () => {};
  /** a tree has got well, or (`all`) the whole wood */
  onWell: ((all: boolean) => void) | null = null;

  constructor(private h: LandHost, private g: LandGen, ill: boolean) { g.ill = ill; }

  // --- kept with the world ---------------------------------------------------------

  save(): WoodSave | undefined { return !this.g.ill ? { ok: 1 } : this.g.healed.size ? { h: [...this.g.healed] } : undefined; }
  /** (before any land is made) */
  load(s: WoodSave | undefined): void {
    this.h.world.setBody({ ill: !s?.ok, healed: Array.isArray(s?.h) ? s!.h.filter((e) => Array.isArray(e) && typeof e[0] === 'string' && Number.isFinite(e[1])) : [] });
  }
  get ill(): boolean { return this.g.ill; }
  /** trees freed so far */
  get done(): number { let n = 0; for (const m of this.g.healed.values()) if (m === WHOLE) n++; return n; }
  /** The nearest mouth that is still choked. */
  nearest(x: number, z: number): Mouth | null {
    let best: Mouth | null = null, bd = 1e9;
    if (this.g.ill) for (const t of treesNear(this.g, x, z, 90)) for (const m of t.mouths) { const d = hypot(m.x - x, m.z - z); if (d < bd && armIll(this.g, t.key, m.arm)) { bd = d; best = m; } }
    return best;
  }

  /** What is next for whoever walks here (guide.ts). */
  readonly part: Part = {
    place: 'hearth', bit: 32768, first: 'The whole wood is short of breath. Look at the soot in the ground.', hue: [1, 0.66, 0.28],
    last: m('The whole wood breathes again'), full: m('Trees {n}/{of}', { n: TREES, of: TREES }),
    lead: (p) => {
      if (!this.g.ill) return null;
      const of = TREES, done = min(this.done, of - 1), count = m('Trees {n}/{of}', { n: done, of }), o = this.nearest(p.x, p.z);
      const big = (this.held ?? this.blast)?.t;
      if (big) return { id: 'up', text: m('The whole tree draws again. Look up'), at: null, near: 0, done, count: m('Trees {n}/{of}', { n: min(of, this.g.healed.get(big.key) === WHOLE ? this.done : this.done + 1), of }), look: { x: big.x, y: big.top - 24, z: big.z } };
      if (this.fires.length) return { id: 'up', text: m('It draws again. Look up'), at: null, near: 0, done, count };
      if (this.inside && p.y > this.inside.y + 5) return { id: 'down', text: m('Step into the hole in the floor. The air sets you down softly'), at: { x: this.inside.x, y: Math.floor(p.y) - 1, z: this.inside.z }, near: 9, done, count };
      if (!o) return { id: 'far', text: m('Look for soot in the ground'), at: null, near: 0, done, count };
      const by = hypot(o.x + 0.5 - p.x, o.z + 0.5 - p.z) < 6, l: Lead = { id: 'burn', text: m('Burn the mouths in the ground free'), at: o, near: 4, done, count };
      if (!by) return l;
      const tree = treesNear(this.g, o.x, o.z, 90).find((q) => q.mouths.includes(o)), all = tree?.mouths.length ?? 0, free = tree ? tree.mouths.filter((q) => !armIll(this.g, tree.key, q.arm)).length : 0;
      const cells: { x: number; y: number; z: number }[] = [];
      for (let y = o.y + 1; y >= o.y; y--) for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) if (this.h.world.getBlock(o.x + dx, y, o.z + dz) === N.SOOT && (y > o.y || !cells.length || cells[0].y === y)) cells.push({ x: o.x + dx, y, z: o.z + dz });
      return { ...l, id: 'here', text: m('Stand beside this mouth till a Lampwick, a floating candle, spits fire at you. Then step aside'), note: free ? m('{n} of {all} mouths of this tree are free', { n: free, all }) : this.h.player.inventory.count(I.FLINT_AND_STEEL) > 0 ? m('Or light it yourself, with flint and steel') : undefined, cells };
    },
  };

  /** The mouth whose sac the player has been blown into, until they are down again. */
  inside: { x: number; y: number; z: number } | null = null;

  private comeT = 1; private idle = 0;
  /** The fire has to come from somewhere: with nobody about to give it, a Lampwick drifts up. */
  private call(dt: number): void {
    if ((this.comeT -= dt) > 0) return;
    this.comeT = 1.5;
    const { player: { pos: p }, world: w, entities } = this.h, o = this.g.ill ? this.nearest(p.x, p.z) : null;
    if (!o || hypot(o.x - p.x, o.z - p.z) > 9 || this.held || this.blast || this.inside || this.fires.length) { this.idle = 0; return; }
    if ((this.idle += 1.5) > 16) this.idle = 0; // (those about do nothing: one more)
    else if (entities.entities.some((e) => (e.kind as string) === 'lampwick' && !e.dead && !e.pet && hypot(e.pos.x - p.x, e.pos.z - p.z) < 20 && Math.abs(e.pos.y - p.y) < 8)) return;
    const a = random() * PI * 2, d = 12 + random() * 5, x = floor(p.x + sin(a) * d), z = floor(p.z + Math.cos(a) * d);
    let y = floor(p.y) + 7;
    while (y > 41 && !isSolid(w.getBlock(x, y - 1, z))) y--;
    if (y > 41 && Math.abs(y - p.y) < 6 && !isSolid(w.getBlock(x, y + 2, z)) && !isSolid(w.getBlock(x, y + 3, z))) entities.spawnMob('lampwick' as MobKind, x + 0.5, y + 2, z + 0.5);
  }

  // --- the breath ----------------------------------------------------------------------

  /** How hard a mouth in the ground blows, and how high it carries. */
  blow(x: number, y: number, z: number): [number, number] {
    let ill = false, lift = 14, k = 1;
    for (const t of this.trees) for (const m of t.mouths) if (m.x === x && m.z === z) {
      ill = armIll(this.g, t.key, m.arm); lift = ill ? 7 : m.pod.y - y;
      if (this.blast?.t === t) return [1.5, lift];
      if (this.held?.t === t) k = 0;
    }
    if (isSolid(this.h.world.getBlock(x, y + 1, z))) return [0, 0];
    return [k * blowAt(this.time, x, z, ill), lift];
  }

  private full(p: Pod, key: string): number {
    const since = this.time - (this.fresh.get(p) ?? -99), ill = armIll(this.g, key, p.arm), f = fillAt(this.time, p.x, p.z, ill);
    let v = ill ? 0.6 + 0.34 * f : 0.58 + 0.42 * f;
    if (since < 3) { // flat first, then all at once, a little too full
      const k = min(1, max(0, since) / 1.1), over = 1 + 0.25 * sin(k * PI) * k;
      v = 0.03 + (max(v, 0.85) - 0.03) * min(1, k * k * (3 - 2 * k) * over);
    }
    if (this.held?.t.key === key) v = 0.35 + 0.1 * sin(this.time * 24);
    else if (this.blast?.t.key === key) { const q = this.blast.until - this.time; v = min(1, 0.35 + (BLAST - q) * 3); }
    return v;
  }

  private pods(px: number, pz: number): void {
    const near: { p: Pod; key: string; d: number }[] = [];
    for (const t of this.trees) for (const p of t.pods) { const d = hypot(p.x - px, p.z - pz); if (d < SEEN) near.push({ p, key: t.key, d }); }
    near.sort((a, b) => a.d - b.d);
    // (the last places fade, so that nobody sees a sac stop)
    const edge = near.length > PODS_MAX ? near[PODS_MAX].d : SEEN;
    for (let i = 0; i < PODS_MAX; i++) {
      const n = near[i];
      if (!n) { setPod(i, null, 0, false); continue; }
      const k = min(1, max(0, (min(edge, SEEN) - n.d) / (SEEN - FADE) * 2)), ill = armIll(this.g, n.key, n.p.arm), f = this.full(n.p, n.key);
      setPod(i, ill ? slack(n.p) : n.p, this.fresh.has(n.p) ? f : 0.97 + (f - 0.97) * k, ill);
    }
  }

  // --- the flame ---------------------------------------------------------------------------

  /** Something burns or has burst into flame here. */
  scorch(x: number, y: number, z: number): void {
    if (!this.g.ill || this.h.world.dimension !== 'nether') return;
    for (const t of treesNear(this.g, x, z, 6)) for (const m of t.mouths) {
      if (hypot(m.x + 0.5 - x, m.z + 0.5 - z) > 3.1 || abs(m.y - y) > 5 || !armIll(this.g, t.key, m.arm) || this.fires.some((f) => f.m === m)) continue;
      this.fires.push({ t, m, at: this.time });
      this.h.audio.play('ignite');
      for (let i = 0; i < 14; i++) particles.ember(m.x + random(), m.y + 0.4, m.z + random(), 3);
      return;
    }
  }

  private burn(): void {
    for (let i = this.fires.length - 1; i >= 0; i--) {
      const f = this.fires[i], k = (this.time - f.at) / RUN, p = f.m.pod, top = p.y - p.r * TALL;
      if (k < 1) { // up it goes
        if (particles.room(0.8)) for (let n = 0; n < 2; n++) { const y = f.m.y + (top - f.m.y) * max(0, k - random() * 0.25); particles.ember(p.x + (random() - 0.5) * 0.9, y, p.z + (random() - 0.5) * 0.9, 5); }
        continue;
      }
      this.fires.splice(i, 1);
      this.free(f.t, f.m);
    }
  }

  /** A bough burnt free. */
  private free(t: Tree, m: Mouth): void {
    const g = this.g, { audio, world, player: p } = this.h;
    let bits = (g.healed.get(t.key) ?? 0) | 1 << m.arm;
    if ((bits & t.arms) === t.arms) bits = WHOLE;
    const all = bits === WHOLE;
    world.setBody({ healed: [...g.healed.entries()].filter(([k]) => k !== t.key).concat([[t.key, bits]]) });
    let n = 0;
    for (const q of t.pods) if (q.arm === m.arm) {
      this.fresh.set(q, this.time + 0.15 + n++ * 0.45);
      const y = q.y - q.r * TALL + 1;
      particles.smoke(q.x, y, q.z, 10);
      for (let i = 0; i < 16; i++) particles.ember(q.x + (random() - 0.5) * 2, y, q.z + (random() - 0.5) * 2, -1.4);
    }
    particles.smoke(m.x + 0.5, m.y + 0.5, m.z + 0.5, 12);
    audio.play('lavaPop');
    p.shakeT = p.shakeDur = 0.3; p.shakeMag = 0.06;
    this.redo(t);
    if (all) this.held = { t, at: this.time + HOLD };
  }

  /** The four chunks a tree stands in, as it is now. */
  private redo(t: Tree): void {
    const cx = floor(t.x / CELL) * 2, cz = floor(t.z / CELL) * 2;
    for (let z = 0; z < 2; z++) for (let x = 0; x < 2; x++) this.h.world.redraw(cx + x, cz + z, (c) => mend(this.g, c));
  }

  private sneeze(t: Tree): void {
    const { audio, player: p } = this.h;
    this.held = null;
    this.blast = { t, until: this.time + BLAST };
    audio.play('explode', 0.35); audio.play('level');
    p.shakeT = p.shakeDur = 0.7; p.shakeMag = 0.16;
    for (const q of t.pods) {
      const y = q.y - q.r * TALL;
      particles.smoke(q.x, y, q.z, 14);
      for (let i = 0; i < 22; i++) particles.ember(q.x + (random() - 0.5) * q.r * 2, y + random() * q.r, q.z + (random() - 0.5) * q.r * 2, random() < 0.5 ? -3 : 2);
    }
    for (const m of t.mouths) for (let i = 0; i < 12; i++) particles.ember(m.x + random(), m.y + 0.5, m.z + random(), 9);
    const all = this.done >= TREES;
    if (all) { this.h.world.setBody({ ill: false, healed: [] }); this.tell(256, 'The ground moved. Only a little.'); }
    this.spread(t.x, t.z, all);
    this.onWell?.(all);
  }

  /** The colour runs outward from a tree, a chunk at a time. */
  private spread(x: number, z: number, all: boolean): void {
    const left = new Set<string>(), R = all ? 13 : 2, cx = floor(x / CX), cz = floor(z / CZ);
    for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) if (this.h.world.getChunk(cx + i, cz + j)?.ready) left.add(chunkKey(cx + i, cz + j));
    this.spreads.push({ x, z, r: 0, all, left });
  }
  private run(dt: number): void {
    const s = this.spreads[0];
    if (!s) return;
    s.r += dt * (s.all ? 26 : 14);
    if ((this.spreadT -= dt) > 0) return;
    let best = '', bd = 1e9;
    for (const k of s.left) { const [cx, cz] = k.split(',').map(Number), d = hypot(cx * CX + 8 - s.x, cz * CZ + 8 - s.z); if (d < bd) { bd = d; best = k; } }
    if (!best) { this.spreads.shift(); return; }
    if (bd - 14 > s.r) return;
    s.left.delete(best);
    this.spreadT = 0.05;
    const [cx, cz] = best.split(',').map(Number), c = this.h.world.getChunk(cx, cz);
    if (!c?.ready) return;
    // (only land that has anything ill in it)
    let any = false;
    for (let i = 40 << 8; i < c.data.length && !any; i++) any = c.data[i] >= N.SAC_DRY && c.data[i] <= N.SOOT;
    if (!any) { this.spreadT = 0; return; }
    if (s.all) for (const t of this.trees) for (const q of t.pods) if (floor(q.x / CX) === cx && floor(q.z / CZ) === cz && !this.fresh.has(q)) this.fresh.set(q, this.time + random() * 0.4);
    this.h.world.redraw(cx, cz, (d) => mend(this.g, d));
  }

  /** Land somebody had built on, stored while the wood was ill, comes back as it was:
   *  one chunk at a look is seen to. */
  private probe(x: number, z: number): void {
    if (this.g.ill || this.spreads.length) return;
    const i = this.probed = (this.probed + 1) % 49, c = this.h.world.getChunk(floor(x / CX) + i % 7 - 3, floor(z / CZ) + floor(i / 7) - 3);
    if (!c?.ready || !c.modified || this.seen.has(c)) return;
    this.seen.add(c);
    if (c.data.some((v) => v >= N.SAC_DRY && v <= N.SOOT)) this.h.world.redraw(c.cx, c.cz, (d) => mend(this.g, d));
  }

  // --- a frame ----------------------------------------------------------------------------------

  update(dt: number): void {
    const p = this.h.player.pos, g = this.g;
    this.time += dt;
    this.call(dt);
    if ((this.lookT -= dt) <= 0) {
      this.lookT = 0.6;
      this.trees = treesNear(g, p.x, p.z, SEEN);
      let n = 0;
      for (let i = 0; i < 9; i++) n += groundIll(g, p.x + (i % 3 - 1) * 14, p.z + (floor(i / 3) - 1) * 14) ? 0 : 1;
      this.airTo = n / 9;
      if (this.air < 0) this.air = this.airTo;
      for (const [q, at] of this.fresh) if (this.time - at > 4) this.fresh.delete(q);
      this.probe(p.x, p.z);
    }
    this.burn();
    if (this.held && this.time >= this.held.at) this.sneeze(this.held.t);
    if (this.blast && this.time > this.blast.until) this.blast = null;
    this.run(dt);
    this.pods(p.x, p.z);
    this.breeze(dt, p.x, p.y, p.z);
    // the light of the place comes and goes with it
    this.air += (this.airTo - this.air) * min(1, dt * 0.7);
    const a = TIDE_AIR.crimson, k = this.air, f = fillAt(this.time, p.x, p.z, k < 0.5) - 0.4;
    a.fog.copy(ILL.fog).lerp(WELL.fog, k); a.ambient.copy(ILL.ambient).lerp(WELL.ambient, k); a.glow.copy(ILL.glow).lerp(WELL.glow, k);
    a.glowK = (ILL.glowK + (WELL.glowK - ILL.glowK) * k) * (1 + f * (0.12 + 0.22 * k));
  }

  /** Warm air falling out of the sacs, with sparks in it, and the draught going up. */
  private breeze(dt: number, px: number, py: number, pz: number): void {
    if ((this.emberT -= dt) > 0) return;
    this.emberT = 0.05;
    if (!this.trees.length || !particles.room(0.55)) return;
    if (this.g.ill && random() < 0.4) { // (smoke stands over the choked mouths: that is where to look)
      const c = this.trees[floor(random() * this.trees.length)], m = c.mouths[floor(random() * c.mouths.length)];
      if (armIll(this.g, c.key, m.arm) && hypot(m.x - px, m.z - pz) < 48) particles.smoke(m.x + 0.5, m.y + 1.6 + random() * 2, m.z + 0.5, 1);
    }
    const t = this.trees[floor(random() * this.trees.length)], q = t.pods[floor(random() * t.pods.length)];
    if (hypot(q.x - px, q.z - pz) > 34) return;
    const ill = armIll(this.g, t.key, q.arm), s = sighAt(this.time, q.x, q.z, ill);
    if (random() < s) {
      const y = q.y - q.r * TALL;
      if (ill) { if (random() < 0.3) particles.dust(q.x, y, q.z, 0.5, 0.2); } else particles.ember(q.x + (random() - 0.5) * 2, y, q.z + (random() - 0.5) * 2, -1.1);
    }
    // about your own feet: toward the nearest mouth while it draws, away again after
    if (py < 70 && !ill && random() < 0.5) { const a = random() * 2 * PI, r = 2 + random() * 6; particles.ember(px + sin(a) * r, py + 0.2 + random() * 1.5, pz + Math.cos(a) * r, blowAt(this.time, px, pz, false) > 0.2 ? 2.2 : -0.3); }
  }

  /** Is it well here, so that nobody picks a quarrel? */
  calm(x: number, z: number): boolean { return !groundIll(this.g, x, z) && this.g.placeAt(x, z) === 'hearth'; }

  clear(): void { this.trees = []; this.fires.length = 0; this.fresh.clear(); this.held = this.blast = null; this.spreads.length = 0; this.air = -1; this.lookT = 0; for (let i = 0; i < PODS_MAX; i++) setPod(i, null, 0, false); }
  dispose(): void { this.clear(); const a = TIDE_AIR.crimson; a.fog.copy(WELL.fog); a.ambient.copy(WELL.ambient); a.glow.copy(WELL.glow); a.glowK = WELL.glowK; }
}
export { BREATH };
