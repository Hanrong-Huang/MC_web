// How blows look in the world that was never finished: they are built. A swing
// is a row of blocks, each only a chalk outline for an instant and then there,
// and gone again one after the other. What it lands on is a small wall that
// comes apart as soon as it stands. Who is beaten was only blocks. Chalk white,
// and the four paints of the box, one to a blow, never all of them at once.

import { M, OF } from '../../engine/gfx/Marks';
import { particles, P } from '../../engine/gfx/Particles';
import { reducedMotion } from '../../engine/ease';
import type { Actor } from '../run/Actors';
import { Chips, type Blow, type Dir } from '../run/Manner';
import type { Run } from '../run/Run';

const PAINTS = [0xa9493a, 0x3f678c, 0xb98b38, 0x578568], CHALK = 0xe9e2d0, HELD = 0xcf8f36, FAR = 0x5b97a8;
const GRID = 24;
const rnd = (a: number, b: number): number => a + Math.random() * (b - a);

export class Blocks extends Chips {
  override readonly hold = 0.05;
  constructor(run: Run) { super(run, { cut: CHALK, charged: HELD, counter: FAR, bits: [0xb9503c, 0x416f9a, 0xc99a3c, 0x5f9272, 0xe2d6bd], dust: 0xd8c9ae }); }

  private get away(): boolean { return this.run.view.away; }
  private chalk(x: number, y: number, z: number, n: number, s: number, up = 1): void {
    for (let i = 0, c = particles.amount(n); i < c; i++) { const u = Math.random() * 6.28, v = s * rnd(0.3, 1), g = rnd(0.66, 0.8); particles.add({ kind: P.PUFF, x, y, z, vx: Math.cos(u) * v, vy: rnd(0, 0.8) * up, vz: Math.sin(u) * v, life: rnd(0.35, 0.6), size: 0.1, grow: 0.35, r: g, g: g * 0.97, b: g * 0.88, a: 0.3, drag: 3.4, outT: 0.3 }); }
  }
  /** a block falls out of it, and knocks on the floor */
  private drop(x: number, y: number, z: number, size: number, color: number, d: Dir | null, floor: number, up: number): void {
    if (reducedMotion()) return;
    const at = this.near(x, y, z, 0.35), e = this.run.host.renderer.camera.position, u = Math.random() * 6.28, v = rnd(0.5, 1.7);
    if (Math.hypot(at.x - e.x, at.y - e.y, at.z - e.z) < 1.4) return; // (never in one's face)
    this.toss({ kind: M.PIECE, of: OF.BLOCK, size, color, spin: rnd(-5, 5), life: rnd(0.8, 1.05) }, at.x, at.y, at.z, { x: (d?.x ?? 0) * 2.2 + Math.cos(u) * v, y: rnd(2.2, 4) * up, z: (d?.z ?? 0) * 2.2 + Math.sin(u) * v }, { g: 16, floor: floor + size / 2 * up, up, back: 0.3 });
  }
  private row(x: number, y: number, z: number, d: Dir, step: number, w: number, h: number, color: number, life: number, lift = 0.42): void {
    const s = step === 1 ? -1 : 1, side = this.away ? { x: d.x, z: d.z } : { x: -d.z * s, z: d.x * s };
    this.marks.add({ kind: M.BOW, x, y, z, dx: side.x, dy: step === 2 ? 0.06 : lift * s, dz: side.z, w, h, bend: (step === 2 ? 0.7 : 0.5) * this.face(d), life, color, a: 1, grid: GRID, dry: OF.BLOCK });
  }
  private wall(x: number, y: number, z: number, size: number, color: number, up: number, life: number): void {
    this.marks.add({ kind: M.BREAK, ...this.near(x, y, z, this.away ? 0.55 : 0.3), dx: 0, dy: up, dz: 0, w: size, h: size, life, color, a: 1, grid: GRID, dry: OF.BLOCK });
  }

  override swing(x: number, y: number, z: number, d: Dir, step: number, reach: number): void {
    if (reducedMotion()) return;
    const e = this.away ? 1 : 0.8;
    this.row(x + d.x * reach, y + d.y * reach - 0.1, z + d.z * reach, d, step, reach * (step === 2 ? 1.9 : 1.45) * e, reach * 0.55 * e, PAINTS[step], 0.32);
  }
  override heave(x: number, y: number, z: number, d: Dir, k: number, reach: number): void {
    const eyes = !this.away, q = eyes ? 0.8 : 0.5, l = reach * (eyes ? 1.2 : 1.1) * (1 + 0.2 * k), at = [x + d.x * reach * q, y + d.y * reach * q - (eyes ? 0.3 : 0), z + d.z * reach * q] as const;
    if (!reducedMotion()) { this.row(...at, d, 2, l, reach * 0.4, HELD, 0.4); this.row(at[0], at[1] + 0.27, at[2], d, 2, l * 0.72, reach * 0.34, HELD, 0.36); } // (two courses of it)
    this.dust(x + d.x, y - 1, z + d.z, 4, 2.6, 0.7); this.chalk(x + d.x, y - 0.6, z + d.z, 5, 2.4);
  }
  override blow(b: Blow): void {
    const { x, y, z, d, big, how, a, far } = b, e = this.away ? 1 : 0.72, up = a.up, paint = how === 'counter' ? FAR : how ? HELD : PAINTS[b.step];
    this.wall(x, y + (this.away ? 0 : 0.1 * up), z, (how ? 1.5 : big ? 1.3 : 1) * e * far, paint, up, how ? 0.5 : big ? 0.42 : 0.34);
    if (b.first && how === 'counter' && !reducedMotion()) this.row(x, y, z, d, 1, 2.2 * far * (0.4 + 0.6 * e), 0.7 * far * e, CHALK, 0.34);
    this.bits(x, y, z, how ? 6 : big ? 4 : 2, big ? 4 : 2.8, d, up); this.chalk(x, y, z, big ? 4 : 2, 1.6, up);
    if (big && b.first) for (let i = 0; i < (how ? 3 : 2); i++) this.drop(x, y, z, rnd(0.16, 0.24), i ? PAINTS[(b.step + i) % 4] : paint, d, a.soles, up);
    if (how) this.dust(a.pos.x, a.soles + 0.15 * up, a.pos.z, 6, 2.6, 0.75, up);
  }
  override slam(x: number, y: number, z: number, up: number, n: number): void {
    this.marks.add({ kind: M.BREAK, x, y: y + 0.07 * up, z, dx: 0, dy: 0, dz: -1, w: 3.4, h: 3.4, life: 0.55, color: n ? PAINTS[2] : this.c.dust, a: n ? 0.95 : 0.8, grid: GRID, dry: OF.BLOCK, flat: true });
    this.dust(x, y + 0.15 * up, z, 10, 5, 0.75, up); this.chalk(x, y + 0.2 * up, z, 8, 4, up);
    for (let i = 0; i < (n ? 6 : 3); i++) this.drop(x + Math.cos(i * 1.05 + x) * 1.7, y + 0.3 * up, z + Math.sin(i * 1.05 + x) * 1.7, rnd(0.18, 0.28), PAINTS[i % 4], null, y, up);
  }
  override gone(a: Actor): void {
    super.gone(a);
    const w = a.kind.box.w, h = a.kind.box.h, n = w > 1.5 ? 12 : 6, c = a.kind.burst;
    for (let i = 0; i < n; i++) this.drop(a.pos.x + rnd(-0.4, 0.4) * w, a.pos.y + (i + 0.5) / n * h, a.pos.z + rnd(-0.4, 0.4) * w, rnd(0.2, 0.3) * Math.min(1.6, 0.7 + w * 0.3), i % 3 ? c : PAINTS[i % 4], null, a.soles, a.up);
    this.chalk(a.pos.x, a.my, a.pos.z, 8, 1.8, a.up);
  }
  override blink(x: number, y: number, z: number): void { super.blink(x, y, z); this.chalk(x, y + 0.8, z, 9, 1.6); }
  override step(x: number, y: number, z: number, d: Dir, up: number): void { super.step(x, y, z, d, up); this.chalk(x, y + 0.2 * up, z, 5, 1.8, up); }
  override line(x: number, y: number, z: number, d: Dir, l: number, h: number): void {
    this.marks.add({ kind: M.BOW, x: x + d.x * l / 2, y: y + d.y * l / 2, z: z + d.z * l / 2, dx: d.x, dy: d.y, dz: d.z, w: l, h: Math.max(0.4, h), bend: 0.06, life: 0.34, color: CHALK, a: 1, grid: GRID, dry: OF.BLOCK });
  }
  /** the ground was only put together: blocks jump out of it */
  override quake(x: number, y: number, z: number, up: number, r: number): void {
    const w = Math.min(6.5, r * 1.3);
    this.marks.add({ kind: M.BREAK, x, y: y + 0.07 * up, z, dx: 0, dy: 0, dz: -1, w, h: w, life: 0.65, color: PAINTS[2], a: 0.95, grid: 16, dry: OF.BLOCK, flat: true });
    this.chalk(x, y + 0.2 * up, z, Math.min(14, 5 + Math.round(r * 2)), 2.4 + r * 0.5, up);
    for (let i = 0, n = Math.min(7, 2 + Math.round(r * 0.9)); i < n; i++) { const u = i / n * 6.28 + x; this.drop(x + Math.cos(u) * w * 0.3, y + 0.3 * up, z + Math.sin(u) * w * 0.3, rnd(0.2, 0.34), PAINTS[i % 4], { x: Math.cos(u), y: 0, z: Math.sin(u) }, y, up); }
  }
  override cord(x: number, y: number, z: number, to: Dir): void {
    [x, y, z] = this.fromHand(x, y, z); const l = Math.hypot(to.x - x, to.y - y, to.z - z) || 1;
    this.marks.add({ kind: M.BOW, x: (x + to.x) / 2, y: (y + to.y) / 2, z: (z + to.z) / 2, dx: (to.x - x) / l, dy: (to.y - y) / l, dz: (to.z - z) / l, w: l, h: 0.4, bend: 0.04, life: 0.34, color: CHALK, a: 1, grid: GRID, dry: OF.BLOCK });
  }
  override wide(x: number, y: number, z: number, d: Dir, w: number, h: number, cold = false): void {
    this.marks.add({ kind: M.BOW, x, y, z, dx: -d.z, dy: cold ? 0 : 0.3, dz: d.x, w, h, bend: cold ? 0.3 : 0.6, life: 0.36, color: cold ? FAR : PAINTS[1], a: 0.95, grid: GRID, dry: OF.BLOCK });
  }
  override trace(x: number, y: number, z: number, d: Dir, w: number, h: number, bend: number, life: number): void {
    this.marks.add({ kind: M.BOW, x, y, z, dx: d.x, dy: d.y, dz: d.z, w, h, bend, life: life + 0.06, color: CHALK, a: 0.95, grid: GRID, dry: OF.BLOCK });
  }
}
