// The Updraught in the game: cold vessels, and how they get well. Lay any stone
// across the break in the gutter at low tide and the fire runs over it, up the
// cliff and out over the top, fork by fork. What you laid stays, with fire in it.
// Two cliffs are enough: then the others find their own way.

import * as THREE from 'three';
import { GRAVITY_BLOCKS, isSolid } from '../Blocks';
import { chunkKey, CX, CZ } from '../Chunk';
import { particles } from '../gfx/Particles';
import { TIDE_AIR } from './air';
import { BEAT } from './breath';
import { flows } from './grow';
import { N } from './ids';
import type { LandGen } from './LandGen';
import { m } from '../../i18n';
import type { AudioEngine } from '../Audio';
import type { Part } from './guide';
import type { LandHost } from './TideLand';
import { across, BREAK, type Cliff, cliffCold, cliffsNear, GAP, gutter, warm } from './updraught';

const { abs, floor, hypot, max, min, random } = Math;
/** cliffs to join by hand before the rest follow */
export const CLIFFS = 2;
/** blocks a second: over the laid stones, up the vessels */
const CREEP = 3.2, CLIMB = 13;

export interface CliffSave { ok?: 1; h?: string[] }
interface Run { c: Cliff; laid: [number, number, number][]; n: number; t: number; r: number; high: number }

const WELL = { fog: TIDE_AIR.basalt.fog.clone(), ambient: TIDE_AIR.basalt.ambient.clone(), glow: TIDE_AIR.basalt.glow.clone(), glowK: TIDE_AIR.basalt.glowK };
const COLD = { fog: new THREE.Color(0x40221d), ambient: new THREE.Color(0.2, 0.155, 0.16), glow: new THREE.Color(0.85, 0.34, 0.18), glowK: 0.6 };

export class Cliffs {
  private near: Cliff[] = [];
  private lookT = 0;
  private run: Run | null = null;
  private left = new Set<string>();
  private from: [number, number] = [0, 0];
  private spreadT = 0;
  private emberT = 0;
  private beatT = 0;
  private air = -1;
  private airTo = 0;
  tell: (bit: number, text: string) => void = () => {};
  /** a cliff is joined again, or (`all`) every one */
  onWell: ((all: boolean) => void) | null = null;

  constructor(private h: LandHost, private g: LandGen, cold: boolean) { g.cold = cold; }

  save(): CliffSave | undefined { return !this.g.cold ? { ok: 1 } : this.g.joined.size ? { h: [...this.g.joined] } : undefined; }
  /** (before any land is made) */
  load(s: CliffSave | undefined): void { this.h.world.setBody({ cold: !s?.ok, joined: Array.isArray(s?.h) ? s!.h.filter((k) => typeof k === 'string') : [] }); }
  get cold(): boolean { return this.g.cold; }
  get done(): number { return this.g.joined.size; }
  /** Fire is on its way up just now. */
  get running(): boolean { return !!this.run; }
  /** The middle of the nearest break. */
  nearest(x: number, z: number): { x: number; y: number; z: number; c: Cliff } | null {
    let best: Cliff | null = null, bd = 1e9;
    if (this.g.cold) for (const c of cliffsNear(this.g, x, z, 160)) { const d = hypot(c.x - x, c.z - z); if (d < bd && cliffCold(this.g, c)) { bd = d; best = c; } }
    if (!best) return null;
    const [X, Z] = gutter(best, BREAK + (GAP + 1) / 2);
    return { x: X, y: best.y, z: Z, c: best };
  }

  /** What is next for whoever walks here (guide.ts). */
  readonly part: Part = {
    place: 'upflow', bit: 65536, first: 'These cliffs have gone cold. The fire does not get up them any more.', hue: [1, 0.5, 0.22],
    last: m('Fire goes up every cliff again'), full: m('Cliffs {n}/{of}', { n: CLIFFS, of: CLIFFS }),
    lead: (p) => {
      if (!this.g.cold) return null;
      const of = CLIFFS, done = min(this.done, of - 1), count = m('Cliffs {n}/{of}', { n: done, of }), o = this.nearest(p.x, p.z), w = this.h.world, tide = w.tide!;
      if (this.run) return { id: 'up', text: m('Joined. Look up: the fire climbs the cliff'), at: null, near: 0, done, count: m('Cliffs {n}/{of}', { n: min(of, this.done + 1), of }), look: { x: this.run.c.x, y: max(this.run.c.y + 6, this.run.high), z: this.run.c.z } };
      if (!o) return { id: 'far', text: m('Follow the foot of the black cliffs'), at: null, near: 0, done, count };
      const by = hypot(o.x + 0.5 - p.x, o.z + 0.5 - p.z) < 10, high = tide.height > 0.02, at = { x: o.x, y: o.y, z: o.z };
      const ph = tide.phase, note = ph === 'high' ? m('The lava is in. It goes out again in {n} seconds', { n: Math.ceil(tide.left / 5) * 5 }) : ph === 'rising' ? m('The lava is coming in. Get up high') : ph === 'falling' ? m('The lava is going out') : tide.untilRise < 60 ? m('The lava comes in soon') : undefined, wait = high && ph !== 'falling';
      if (!by) return { id: 'find', text: m('Find the break in the stone channel that brings fire to the cliff'), note, wait, at, near: 6, done, count };
      const cells: { x: number; y: number; z: number }[] = [];
      for (let i = BREAK + 1; i <= BREAK + GAP; i++) { const [x, z] = gutter(o.c, i); if (!isSolid(w.getBlock(x, o.y, z))) cells.push({ x, y: o.y, z }); }
      const have = this.h.player.mode === 'creative' || this.h.player.inventory.slots.some((s) => !!s && s.count > 0 && isSolid(s.id) && !GRAVITY_BLOCKS.has(s.id));
      return { id: have ? 'lay' : 'dig', text: have ? m('Lay stone across the gap, from end to end') : m('Dig a few blocks of rock to bridge the gap'), note: note ?? (have ? undefined : m('Gravel falls through. Glass sand holds, and comes up with bare hands')), wait, at, near: 6, done, count, cells };
    },
  };

  /** Something was laid here: does it reach across? */
  laid(x: number, y: number, z: number): void {
    const w = this.h.world;
    if (!this.g.cold || this.run || w.dimension !== 'nether') return;
    for (const c of cliffsNear(this.g, x, z, 26)) {
      if (!cliffCold(this.g, c) || abs(y - c.y) > 1) continue;
      const over = across(c, (a, b, d) => w.getBlock(a, b, d), (id) => isSolid(id));
      if (!over) continue;
      this.run = { c, laid: over, n: 0, t: 0, r: 0, high: 0 };
      this.h.audio.play('ignite');
      return;
    }
  }

  private flow(dt: number): void {
    const s = this.run;
    if (!s) return;
    const { world: w, audio, player: p } = this.h, c = s.c;
    s.t += dt;
    if (s.n < s.laid.length) { // over the stones, one after another
      if (s.t < 1 / CREEP) return;
      s.t = 0;
      const [x, y, z] = s.laid[s.n++];
      if (isSolid(w.getBlock(x, y, z))) w.setBlock(x, y, z, N.VEIN);
      audio.play('lavaPop', 0.5);
      for (let i = 0; i < 10; i++) particles.ember(x + random(), y + 1.05, z + random(), 2.5);
      if (s.n < s.laid.length) return;
      // (alight from here on; how far it shows is up to the front, in the shader)
      w.setBody({ joined: [...this.g.joined, c.key] });
      BEAT.value.set(c.x, c.y, c.z, 0.01);
      for (const k of c.parts.keys()) { const [cx, cz] = k.split(',').map(Number); w.redraw(cx, cz, (d) => warm(this.g, d)); }
      s.high = c.top - c.y + 10;
      return;
    }
    s.r += dt * (s.r < BREAK + 1 ? 5 : CLIMB);
    BEAT.value.w = Math.max(0.01, s.r);
    const y = min(c.top + 1, c.y + s.r);
    if (particles.room(0.8)) for (let i = 0; i < 2; i++) { const u = (random() - 0.5) * min(24, s.r); particles.ember(c.x + c.sx * u - c.dx * 1.2 + 0.5, y - abs(u) * 0.4, c.z + c.sz * u - c.dz * 1.2 + 0.5, 1.5); }
    if (s.r > c.top - c.y && s.r - dt * CLIMB <= c.top - c.y) { // out over the top
      audio.play('explode', 0.3); audio.play('level');
      p.shakeT = p.shakeDur = 0.6; p.shakeMag = 0.12;
      for (let i = 0; i < 60; i++) particles.ember(c.x + c.sx * (random() - 0.5) * 6, c.top + 1, c.z + c.sz * (random() - 0.5) * 6, 6 + random() * 6);
    }
    if (s.r < s.high + 14) return;
    BEAT.value.w = 0;
    this.run = null;
    const all = this.done >= CLIFFS;
    if (all) {
      w.setBody({ cold: false, joined: [] });
      this.tell(256, 'The ground moved. Only a little.');
    }
    this.spread(c, all);
    this.onWell?.(all);
  }

  /** The others come alight, and the falls run to the top: nearest first. */
  private spread(c: Cliff, all: boolean): void {
    this.from = [c.x, c.z];
    if (!all) return;
    const cx = floor(c.x / CX), cz = floor(c.z / CZ);
    for (let j = -13; j <= 13; j++) for (let i = -13; i <= 13; i++) if (this.h.world.getChunk(cx + i, cz + j)?.ready) this.left.add(chunkKey(cx + i, cz + j));
  }
  private follow(dt: number): void {
    if (!this.left.size || (this.spreadT -= dt) > 0) return;
    for (let n = 0; n < 5 && this.left.size; n++) {
      let best = '', bd = 1e9;
      for (const k of this.left) { const [cx, cz] = k.split(',').map(Number), d = hypot(cx * CX + 8 - this.from[0], cz * CZ + 8 - this.from[1]); if (d < bd) { bd = d; best = k; } }
      this.left.delete(best);
      const [cx, cz] = best.split(',').map(Number), c = this.h.world.getChunk(cx, cz);
      if (!c?.ready) continue;
      const was = c.data.slice();
      warm(this.g, c); flows(this.g, c);
      if (was.every((v, i) => v === c.data[i])) continue;
      this.spreadT = 0.06; this.h.world.redraw(cx, cz, () => {});
      return;
    }
  }

  update(dt: number): void {
    const p = this.h.player.pos, g = this.g;
    if ((this.lookT -= dt) <= 0) {
      this.lookT = 0.6;
      this.near = cliffsNear(g, p.x, p.z, 70);
      this.airTo = !g.cold ? 1 : this.near.some((c) => !cliffCold(g, c) && hypot(c.x - p.x, c.z - p.z) < 44) ? 1 : 0;
      if (this.air < 0) this.air = this.airTo;
      this.hint(p.x, p.y, p.z);
    }
    this.flow(dt);
    this.follow(dt);
    // the broken end drips
    if ((this.emberT -= dt) <= 0) {
      this.emberT = 0.12;
      for (const c of this.near) if (cliffCold(g, c) && hypot(c.x - p.x, c.z - p.z) < 48 && particles.room(0.5)) { const [x, z] = gutter(c, BREAK + GAP + 1); particles.ember(x + random(), c.y + 0.9, z + random(), 1.6); }
    }
    // and the fire beats against it: louder the nearer you come
    if ((this.beatT -= dt) <= 0) {
      this.beatT = 1.62;
      const o = this.run ? null : this.nearest(p.x, p.z), d = o ? hypot(o.x - p.x, o.z - p.z) : 99, v = 0.75 * (1 - d / 60);
      if (v > 0.03) { const a = this.h.audio as AudioEngine; a.noteBlock('basedrum', 0, v); setTimeout(() => a.noteBlock('basedrum', 0, v * 0.6), 260); }
    }
    this.air += (this.airTo - this.air) * min(1, dt * 0.7);
    const a = TIDE_AIR.basalt, k = this.air;
    a.fog.copy(COLD.fog).lerp(WELL.fog, k); a.ambient.copy(COLD.ambient).lerp(WELL.ambient, k); a.glow.copy(COLD.glow).lerp(WELL.glow, k); a.glowK = COLD.glowK + (WELL.glowK - COLD.glowK) * k;
  }

  /** By the foot of a cold cliff there is nothing left for anybody to quarrel over. */
  calm(x: number, z: number): boolean { return this.g.cold && this.near.some((c) => cliffCold(this.g, c) && hypot(c.x - x, c.z - z) < 34); }

  private hint(x: number, y: number, z: number): void {
    const o = this.nearest(x, z);
    if (!o || this.run || hypot(o.x - x, o.z - z) > 9 || abs(o.y - y) > 7) return;
    this.tell(128, 'The fire stops here. Any old stone would bridge it.');
  }

  clear(): void {
    if (this.run) { // (gone in the middle of it: it is done all the same)
      BEAT.value.w = 0;
      if (this.run.n >= this.run.laid.length && this.done >= CLIFFS) this.h.world.setBody({ cold: false, joined: [] });
      this.run = null;
    }
    this.near = []; this.left.clear(); this.air = -1; this.lookT = 0;
  }
  dispose(): void { this.clear(); const a = TIDE_AIR.basalt; a.fog.copy(WELL.fog); a.ambient.copy(WELL.ambient); a.glow.copy(WELL.glow); a.glowK = WELL.glowK; }
}
