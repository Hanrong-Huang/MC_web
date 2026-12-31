// The way through the Patchwork's chest: walls with a hole for somebody small,
// hammers that come down between them, wheels that roll across, and at the end
// the wheel that has to go. Twice: a short way, then a longer one.

import { clamp01 } from '../../engine/ease';
import { P, particles } from '../../engine/gfx/Particles';
import type { Spot } from '../build';
import { T, type Draw } from '../clock/draw';
import { cogs } from '../giant/foes';
import { cog } from '../giant/works';
import type { Actor } from '../run/Actors';
import type { Run } from '../run/Run';
import { G, HALF, HALLS } from './yard';

interface Hammer { x: number; z: number; off: number; every: number; y: number }
interface Roller { z: number; off: number; v: number; r: number; x: number; turn: number }

export class Heart {
  /** wheels taken out so far */
  taken = 0;
  /** the way being gone, or -1 */
  at = -1;
  /** its wheel is out: time to leave */
  out = false;
  wheel: Actor | null = null;
  private t = 0;
  private hammers: Hammer[] = [];
  private rollers: Roller[] = [];
  private safe: Spot = { x: 0, y: G, z: 0 };
  private wait = 0;
  constructor(private run: Run, private draw: Draw) {}

  private get h(): (typeof HALLS)[number] { return HALLS[Math.max(0, this.at)]; }
  get z(): number { return this.h.z; }
  /** near the wheel */
  get close(): boolean { return this.at >= 0 && this.run.player.pos.z < this.h.z - this.h.long + 7; }
  get back(): Spot { return this.safe; }

  enter(): Spot {
    const n = this.at = Math.min(1, this.taken), h = HALLS[n], s = this.run.map.all('heart:in')[n], c = this.run.map.all('heart:cog')[n];
    this.t = 0; this.out = false; this.wait = 0;
    this.hammers.length = 0; this.rollers.length = 0;
    // between two walls: hammers over the straight way from hole to hole, and a wheel across it
    for (let b = -8, k = 0; b > -h.long + 8; b -= 11, k++) {
      const from = k % 2 ? -3 : 3, to = -from, wide = b - 11 > -h.long + 8;
      if (k % 2 === n % 2 || !wide) for (let i = 0; i < 3; i++) this.hammers.push({ x: h.x + 0.5 + from + (to - from) * (i + 0.5) / 3, z: h.z + b - 2.6 - i * 2.4, off: i * 0.55, every: 2.1 - n * 0.2, y: 5 });
      else for (let i = 0; i < 2; i++) this.rollers.push({ z: h.z + b - 3.2 - i * 3.6, off: i * 2.2, v: 1.25 + n * 0.2, r: 1.25, x: 0, turn: 0 });
    }
    const a = this.wheel = this.run.actors.add({ ...cog, hp: 54 + n * 14 }, c.x, c.y, c.z, 1, 0);
    a.awake = true;
    this.safe = { x: s.x, y: s.y, z: s.z, yaw: 0 };
    return this.safe;
  }
  leave(): void { this.at = -1; this.wheel = null; this.out = false; }

  update(dt: number, small: boolean): void {
    if (this.at < 0) return;
    const run = this.run, p = run.player, w = this.wheel, h = this.h;
    this.t += dt;
    if (w) {
      const c = run.map.all('heart:cog')[this.at];
      w.n.tiny = small ? 1 : 0; w.vel.x = w.vel.y = w.vel.z = 0; if (!w.dead) { w.pos.x = c.x; w.pos.y = c.y; w.pos.z = c.z; w.face = 0; }
      if (w.dead && !this.out && (this.wait += dt) > 0.7) { this.taken++; this.out = true; run.sfx('cogOut'); run.shake(0.7, 0.3); }
      if (w.dead && this.wait < dt * 1.5) { run.sfx('cogOut'); cogs(w.pos.x, w.my, w.pos.z, 40, 7); }
    }
    for (const q of this.hammers) {
      const c = ((this.t + q.off) % q.every) / q.every, was = q.y;
      q.y = c < 0.12 ? 4.6 * (1 - (c / 0.12) ** 2) : c < 0.28 ? 0 : c < 0.7 ? 4.6 * ((c - 0.28) / 0.42) : 4.6;
      if (c > 0.86) q.y += Math.sin(this.t * 60) * 0.05;
      if (was > 0.1 && q.y <= 0.1) { run.sfx('slam', { x: q.x, y: G, z: q.z, vol: 0.45, pitch: 3 }); if (Math.abs(p.pos.z - q.z) < 8) run.shake(0.1, 0.05); for (let i = 0; i < 4; i++) particles.add({ kind: P.PUFF, x: q.x + (i & 1 ? 1 : -1), y: G + 0.1, z: q.z + (i & 2 ? 0.8 : -0.8), vx: i & 1 ? 2 : -2, vy: 0.4, vz: 0, life: 0.4, size: 0.2, grow: 0.5, r: 0.6, g: 0.5, b: 0.4, a: 0.4, drag: 3, outT: 0.3 }); }
      if (!p.dead && Math.abs(p.pos.x - q.x) < 1.2 + p.box.w / 2 && Math.abs(p.pos.z - q.z) < 0.95 + p.box.w / 2 && p.pos.y + p.box.h > G + q.y && q.y < 3) { run.strike(2, q.x, q.z, 0, 'Taken apart by the Patchwork'); p.pos.z = q.z + (p.pos.z > q.z ? 1 : -1) * (0.98 + p.box.w / 2); p.vel.z = p.pos.z > q.z ? 2 : -2; }
    }
    for (const q of this.rollers) {
      const a = this.t * q.v + q.off, was = q.x; q.x = h.x + 0.5 + Math.sin(a) * (HALF - q.r); q.turn += (q.x - (was || q.x)) / q.r;
      if (!p.dead && Math.abs(p.pos.x - q.x) < q.r * 0.85 + p.box.w / 2 && Math.abs(p.pos.z - q.z) < 0.4 + p.box.w / 2 && p.pos.y < G + q.r * 1.8) { if (run.strike(2, q.x, q.z, 4, 'Taken apart by the Patchwork')) run.sfx('cog', { x: q.x, y: G + 1, z: q.z }); p.pos.z = q.z + (p.pos.z > q.z ? 1 : -1) * (0.42 + p.box.w / 2); }
    }
    this.paint(small);
  }

  private paint(small: boolean): void {
    const d = this.draw, h = this.h, p = this.run.player.pos;
    d.plain(); d.light = 1;
    for (const q of this.hammers) {
      if (Math.abs(q.z - p.z) > 26) continue;
      const y = G + q.y, hot = clamp01((((this.t + q.off) % q.every) / q.every - 0.7) / 0.3);
      d.tint(0.62, 0.64, 0.72); d.at(T.iron, q.x, y + 0.8, q.z, 1, 0, 2.4, 1.6, 1.9); d.tint(1, 0.8, 0.45); d.at(T.brass, q.x, y + 1.75, q.z, 1, 0, 1.4, 0.3, 1.2); d.tint(0.5, 0.5, 0.56); d.at(T.iron, q.x, y + 4.6, q.z, 1, 0, 0.6, 5.4, 0.6);
      d.glowing = 1; d.tint(0.3 + hot * 0.9, 0.12 + hot * 0.2, 0.06); d.at(T.glow, q.x, G + 0.03, q.z, 1, 0, 2.5, 0.04, 0.1); d.at(T.glow, q.x, G + 0.03, q.z - 0.95, 1, 0, 2.5, 0.04, 0.1); d.at(T.glow, q.x, G + 0.03, q.z + 0.95, 1, 0, 2.5, 0.04, 0.1); d.plain();
    }
    for (const q of this.rollers) if (Math.abs(q.z - p.z) < 26) { d.tint(1.05, 0.8, 0.45); d.wheel(T.brass, q.x, G + q.r, q.z, 1, 0, q.r, 0.7, q.turn); d.plain(); d.glow(q.x, G + q.r, q.z, 1.2, 0.3, 0.17, 0.06); }
    // works along the walls, turning for its life
    for (let i = 0; i < h.long / 5; i++) { const z = h.z - 2 - i * 5; if (Math.abs(z - p.z) > 26) continue; for (const s of [-1, 1]) { const r = 1.3 + ((i * 7 + (s > 0 ? 3 : 0)) % 4) * 0.35; d.light = 0.8; d.tint(0.9, 0.62, 0.36); d.wheel(T.brass_old, h.x + 0.5 + s * (HALF + 0.35), G + 3 + ((i * 3) % 3), z, 0, 1, r, 0.5, this.t * (i % 2 ? 1 : -1.3) * s); } }
    d.plain(); d.light = 1;
    const c = this.wheel; if (c && !c.dead) { const k = 0.8 + 0.2 * Math.sin(this.t * 6); d.glow(c.pos.x, c.my, c.pos.z + 0.6, 4 * k, 0.42, 0.26, 0.09); d.glow(c.pos.x, c.my, c.pos.z + 0.8, 1.6, 0.4, 0.3, 0.16, 2); }
    // the holes, so that they are seen
    for (let b = -8, k = 0; b > -h.long + 8; b -= 11, k++) d.glow(h.x + 0.5 + (k % 2 ? -3 : 3), G + 0.6, h.z + b + 0.4, 0.8, 0.4, 0.28, 0.1);
    d.glow(p.x, p.y + (small ? 0.4 : 1.2), p.z, small ? 1.6 : 3, 0.16, 0.11, 0.06);
  }
  dispose(): void { this.leave(); }
}
