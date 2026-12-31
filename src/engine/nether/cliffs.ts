// The Updraught in the game: cold vessels, and how they get well. Lay any stone
// across the break in the gutter at low tide and the fire runs over it, up the
// cliff and out over the top, fork by fork. What you laid stays, with fire in it.
// Two cliffs are enough: then the others find their own way.

import * as THREE from 'three';
import { isSolid } from '../Blocks';
import { chunkKey, CX, CZ } from '../Chunk';
import { particles } from '../gfx/Particles';
import { TIDE_AIR } from './air';
import { BEAT } from './breath';
import { flows } from './grow';
import { N } from './ids';
import type { LandGen } from './LandGen';
import type { LandHost } from './TideLand';
import { across, BREAK, type Cliff, cliffCold, cliffsNear, GAP, gutter, warm } from './updraught';

const { abs, floor, hypot, min, random } = Math;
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
  private stood = 0;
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
    this.air += (this.airTo - this.air) * min(1, dt * 0.7);
    const a = TIDE_AIR.basalt, k = this.air;
    a.fog.copy(COLD.fog).lerp(WELL.fog, k); a.ambient.copy(COLD.ambient).lerp(WELL.ambient, k); a.glow.copy(COLD.glow).lerp(WELL.glow, k); a.glowK = COLD.glowK + (WELL.glowK - COLD.glowK) * k;
  }

  private hint(x: number, y: number, z: number): void {
    const m = this.nearest(x, z);
    if (!m || this.run || hypot(m.x - x, m.z - z) > 9 || abs(m.y - y) > 7) return;
    this.tell(128, 'The fire stops here. Any old stone would bridge it.');
    if ((this.stood += 0.6) > 14) this.tell(512, 'Lay stone from one broken end to the other, before the tide comes in.');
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
