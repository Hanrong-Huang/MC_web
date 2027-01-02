// How blows look in the giant's room: as what the toys are made of. A swing is
// sewn through the air, a stitch at a time behind its needle. Where it meets
// somebody they give, and spring back: short strokes that go out too far and
// return. A button comes off and hops away over the floor. A held blow is a
// spring let go, with the head of a match at the end of it. Who is beaten has
// lost their stuffing. Cream thread, red thread; the blue one is the counter's.

import { M, OF } from '../../engine/gfx/Marks';
import { particles, P, LIT } from '../../engine/gfx/Particles';
import { reducedMotion } from '../../engine/ease';
import type { Actor } from '../run/Actors';
import { Chips, type Blow, type Dir } from '../run/Manner';
import type { Run } from '../run/Run';

const THREAD = 0xe6d7b6, RED = 0xa9432f, STEEL = 0x9c8a6c, BLUE = 0x4f8ba0, WOOL = 0xeee6d6;
const BUTTONS = [0xa9432f, 0xd9c8a0, 0x4f7f8f, 0xc08a3a];
const GRID = 24;
const rnd = (a: number, b: number): number => a + Math.random() * (b - a);

export class Toys extends Chips {
  override readonly hold = 0.04;
  constructor(run: Run) { super(run, { cut: THREAD, charged: 0xd07a3c, counter: BLUE, bits: [0xb98a5a, 0xe2d6bd, 0xa9523c], dust: 0xcdbfa6 }); }

  private get away(): boolean { return this.run.view.away; }
  /** cotton wool: light, in no hurry to come down */
  private wool(x: number, y: number, z: number, n: number, s: number, d: Dir | null, up = 1): void {
    for (let i = 0, c = particles.amount(n); i < c; i++) {
      const u = Math.random() * 6.28, v = s * rnd(0.3, 1), g = rnd(0.72, 0.86);
      particles.add({ kind: P.PUFF, x: x + Math.cos(u) * 0.12, y: y + rnd(-0.15, 0.2), z: z + Math.sin(u) * 0.12, vx: Math.cos(u) * v + (d?.x ?? 0) * v, vy: rnd(0.2, 1.1) * s * 0.5 * up, vz: Math.sin(u) * v + (d?.z ?? 0) * v, life: rnd(0.6, 1.1), size: rnd(0.07, 0.13), grow: 0.05, r: g, g: g * 0.96, b: g * 0.88, a: 0.9, grav: 1.6 * up, drag: 3.4, inT: 0.01, outT: 0.3 });
    }
  }
  /** something comes off and hops away */
  private loosen(of: number, x: number, y: number, z: number, size: number, d: Dir | null, floor: number, up: number): void {
    if (reducedMotion()) return;
    const at = this.near(x, y, z, 0.35), e = this.run.host.renderer.camera.position, u = Math.random() * 6.28, v = rnd(0.6, 1.8), soft = of === OF.TUFT;
    if (Math.hypot(at.x - e.x, at.y - e.y, at.z - e.z) < 1.4) return; // (never in one's face)
    this.toss({ kind: M.PIECE, of, size, color: soft ? WOOL : of === OF.BUTTON ? BUTTONS[Math.random() * 4 | 0] : THREAD, spin: rnd(-1, 1) * (soft ? 2 : 9), life: soft ? rnd(0.8, 1.2) : rnd(0.9, 1.15) }, at.x, at.y, at.z,
      { x: (d?.x ?? 0) * 2.2 + Math.cos(u) * v, y: (soft ? rnd(0.8, 2.2) : rnd(3, 4.6)) * up, z: (d?.z ?? 0) * 2.2 + Math.sin(u) * v }, { g: soft ? 2.4 : 15, floor: floor + size / 2 * up, up, back: soft ? 0.1 : 0.62 });
  }
  private sew(of: number, x: number, y: number, z: number, d: Dir, step: number, w: number, h: number, color: number, life: number, lift = 0.42): void {
    const s = step === 1 ? -1 : 1, side = this.away ? { x: d.x, z: d.z } : { x: -d.z * s, z: d.x * s };
    this.marks.add({ kind: M.BOW, x, y, z, dx: side.x, dy: step === 2 ? 0.06 : lift * s, dz: side.z, w, h, bend: (step === 2 ? 0.7 : 0.5) * this.face(d), life, color, a: 1, grid: GRID, dry: of });
  }
  /** it gives, and springs back */
  private give(x: number, y: number, z: number, size: number, color: number, life = 0.36): void {
    this.marks.add({ kind: M.BREAK, ...this.near(x, y, z, this.away ? 0.55 : 0.3), dx: 1, w: size, h: size, life, color, a: 0.95, grid: GRID, dry: OF.SPRING });
  }

  override swing(x: number, y: number, z: number, d: Dir, step: number, reach: number): void {
    if (reducedMotion()) return;
    const e = this.away ? 1 : 0.8, q = [x + d.x * reach, y + d.y * reach - 0.1, z + d.z * reach] as const;
    this.sew(OF.STITCH, ...q, d, step, reach * (step === 2 ? 1.9 : 1.5) * e, reach * 0.55 * e, THREAD, 0.34);
    if (step === 2) this.sew(OF.STITCH, q[0], q[1] - 0.16, q[2], d, step, reach * 1.7 * e, reach * 0.5 * e, RED, 0.34);
  }
  override heave(x: number, y: number, z: number, d: Dir, k: number, reach: number): void {
    const eyes = !this.away, q = eyes ? 0.8 : 0.5, l = reach * (eyes ? 1.1 : 1) * (1 + 0.2 * k);
    if (!reducedMotion()) this.sew(OF.SPRING, x + d.x * reach * q, y + d.y * reach * q - (eyes ? 0.25 : 0), z + d.z * reach * q, d, 2, l, reach * 0.36, STEEL, 0.38);
    this.flare(x + d.x * reach * 0.9, y + d.y * reach * 0.9, z + d.z * reach * 0.9, 9);
    this.dust(x + d.x, y - 1, z + d.z, 4, 2.6, 0.7);
  }
  /** the head of a match, struck */
  private flare(x: number, y: number, z: number, n: number): void {
    for (let i = 0, c = particles.amount(n); i < c; i++) { const u = Math.random() * 6.28, v = rnd(0.6, 2.2); particles.add({ kind: P.PIXEL, x, y, z, vx: Math.cos(u) * v, vy: rnd(0.4, 2.4), vz: Math.sin(u) * v, life: rnd(0.22, 0.45), size: rnd(0.035, 0.06), grow: -0.02, r: 0.95, g: rnd(0.34, 0.6), b: 0.14, lit: LIT.SELF, grav: -1.5, drag: 3, outT: 0.15 }); }
  }
  override blow(b: Blow): void {
    const { x, y, z, d, big, how, a, far } = b, e = this.away ? 1 : 0.75, up = a.up, floor = a.soles;
    this.give(x, y + (this.away ? 0 : 0.1 * up), z, (how ? 1.9 : big ? 1.6 : 1.15) * e * far, how === 'counter' ? BLUE : how ? this.c.charged : THREAD, how ? 0.46 : big ? 0.4 : 0.32);
    if (b.first && how === 'counter' && !reducedMotion()) // a cross stitch, right on them
      for (const s of [0, 1]) this.sew(OF.STITCH, x, y + 0.1 * up, z, d, s, 1.9 * far * e, 0.3, BLUE, 0.46, 0.9);
    this.wool(x, y, z, how ? 8 : big ? 6 : 3, big ? 2.6 : 1.8, d, up); this.bits(x, y, z, big ? 3 : 1, 3, d, up);
    if (big && b.first) { this.loosen(OF.BUTTON, x, y, z, how ? 0.25 : 0.21, d, floor, up); if (how) this.loosen(OF.TUFT, x, y, z, 0.4, d, floor, up); }
    if (how === 'charged') this.flare(x, y, z, 8);
    if (how) this.dust(a.pos.x, floor + 0.15 * up, a.pos.z, 6, 2.6, 0.75, up);
  }
  override slam(x: number, y: number, z: number, up: number, n: number): void {
    this.marks.add({ kind: M.BREAK, x, y: y + 0.07 * up, z, dx: 1, w: 3.6, h: 3.6, life: 0.5, color: n ? THREAD : this.c.dust, a: n ? 0.95 : 0.75, grid: GRID, dry: OF.SPRING, flat: true });
    this.dust(x, y + 0.15 * up, z, 12, 5, 0.8, up); this.wool(x, y + 0.2 * up, z, n ? 12 : 7, 4, null, up);
    for (let i = 0; i < (n ? 4 : 2); i++) this.loosen(OF.BUTTON, x + Math.cos(i * 1.7 + x) * 1.7, y + 0.3 * up, z + Math.sin(i * 1.7 + x) * 1.7, rnd(0.18, 0.25), null, y, up);
  }
  override gone(a: Actor): void {
    super.gone(a);
    const w = a.kind.box.w, h = a.kind.box.h, n = w > 1.5 ? 6 : 3;
    this.wool(a.pos.x, a.my, a.pos.z, 16, 2.4, null, a.up);
    for (let i = 0; i < n; i++) this.loosen(i % 2 ? OF.BUTTON : OF.TUFT, a.pos.x + rnd(-0.3, 0.3) * w, a.my + rnd(-0.2, 0.3) * h, a.pos.z + rnd(-0.3, 0.3) * w, (i % 2 ? rnd(0.18, 0.26) : rnd(0.3, 0.42)) * Math.min(1.5, 0.7 + w * 0.3), null, a.soles, a.up);
  }
  override blink(x: number, y: number, z: number): void { super.blink(x, y, z); this.wool(x, y + 0.8, z, 10, 1.6, null); }
  override step(x: number, y: number, z: number, d: Dir, up: number): void { super.step(x, y, z, d, up); this.wool(x, y + 0.2 * up, z, 5, 1.8, { x: -d.x, y: 0, z: -d.z }, up); }
  override gather(x: number, y: number, z: number, k: number, now: boolean): void {
    super.gather(x, y, z, k, now);
    if (now) { const d = this.run.player.aimDir(), e = this.away ? 0 : 1.6; this.flare(x + d.x * e, y + d.y * e, z + d.z * e, 7); }
  }
  override line(x: number, y: number, z: number, d: Dir, l: number, h: number): void {
    this.marks.add({ kind: M.BOW, x: x + d.x * l / 2, y: y + d.y * l / 2, z: z + d.z * l / 2, dx: d.x, dy: d.y, dz: d.z, w: l, h: Math.max(0.4, h), bend: 0.06, life: 0.36, color: THREAD, a: 1, grid: GRID, dry: OF.STITCH });
  }
  /** the floor gives under it and throws back what lay there: buttons, wool */
  override quake(x: number, y: number, z: number, up: number, r: number): void {
    const w = Math.min(6.5, r * 1.35);
    this.marks.add({ kind: M.BREAK, x, y: y + 0.07 * up, z, dx: 1, w, h: w, life: 0.6, color: THREAD, a: 0.9, grid: 16, dry: OF.SPRING, flat: true });
    this.wool(x, y + 0.2 * up, z, Math.min(18, 6 + Math.round(r * 2)), 2.6 + r * 0.5, null, up);
    for (let i = 0, n = Math.min(6, 1 + Math.round(r * 0.9)); i < n; i++) { const u = i / n * 6.28 + x; this.loosen(i % 3 ? OF.BUTTON : OF.TUFT, x + Math.cos(u) * w * 0.3, y + 0.3 * up, z + Math.sin(u) * w * 0.3, i % 3 ? rnd(0.2, 0.3) : rnd(0.32, 0.44), { x: Math.cos(u), y: 0, z: Math.sin(u) }, y, up); }
  }
  override cord(x: number, y: number, z: number, to: Dir): void {
    [x, y, z] = this.fromHand(x, y, z); const l = Math.hypot(to.x - x, to.y - y, to.z - z) || 1;
    this.marks.add({ kind: M.BOW, x: (x + to.x) / 2, y: (y + to.y) / 2, z: (z + to.z) / 2, dx: (to.x - x) / l, dy: (to.y - y) / l, dz: (to.z - z) / l, w: l, h: 0.4, bend: 0.04, life: 0.34, color: RED, a: 1, grid: GRID, dry: OF.STITCH });
  }
  override wide(x: number, y: number, z: number, d: Dir, w: number, h: number, cold = false): void {
    this.marks.add({ kind: M.BOW, x, y, z, dx: -d.z, dy: cold ? 0 : 0.3, dz: d.x, w, h, bend: cold ? 0.3 : 0.6, life: 0.36, color: cold ? BLUE : THREAD, a: 0.95, grid: GRID, dry: OF.STITCH });
  }
  override trace(x: number, y: number, z: number, d: Dir, w: number, h: number, bend: number, life: number): void {
    this.marks.add({ kind: M.BOW, x, y, z, dx: d.x, dy: d.y, dz: d.z, w, h, bend, life: life + 0.06, color: RED, a: 0.95, grid: GRID, dry: OF.STITCH });
  }
}
