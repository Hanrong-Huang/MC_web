// How blows look in the city: by its roofs. A swing lays a row of tiles through
// the air, one after the other, and they fall off it upwards, as everything that
// breaks here does: what lets go of one street lands on the other. Where it
// meets somebody it cracks like a tile. A held blow is a chain, let out at full
// length. Snow lies on everything and is shaken off. Slate and iron; the warm
// colour of the lanterns is the held blow's, the blue of the far street the counter's.

import { M, OF } from '../../engine/gfx/Marks';
import { particles, P, LIT } from '../../engine/gfx/Particles';
import { reducedMotion } from '../../engine/ease';
import type { Actor } from '../run/Actors';
import { Chips, type Blow, type Dir } from '../run/Manner';
import type { Run } from '../run/Run';

const SLATE = 0x5f6c78, DEEP = 0x454f59, LAMP = 0xc97f38, FAR = 0x558ba0;
const GRID = 24;
const rnd = (a: number, b: number): number => a + Math.random() * (b - a);

export class Tiles extends Chips {
  override readonly hold = 0.045;
  constructor(run: Run, dust = 0xc4b294) { super(run, { cut: SLATE, charged: LAMP, counter: FAR, bits: [0x3f4953, 0x56626e, 0x6c7884], dust }); }

  private get away(): boolean { return this.run.view.away; }
  /** splinters: knocked off one way, then up and away */
  protected override bits(x: number, y: number, z: number, n: number, s: number, d: Dir | null, up = 1): void {
    for (let i = 0, c = particles.amount(n); i < c; i++) {
      const u = Math.random() * 6.28, h = this.c.bits[i % this.c.bits.length], v = s * rnd(0.3, 0.8), q = (o: number): number => ((h >> o & 255) / 255) ** 2;
      particles.add({ kind: P.PIXEL, x, y, z, vx: Math.cos(u) * v + (d?.x ?? 0) * v, vy: rnd(-0.5, 0.25) * s * up, vz: Math.sin(u) * v + (d?.z ?? 0) * v, life: rnd(0.7, 1.05), size: rnd(0.06, 0.12), grow: 0.02, r: q(16), g: q(8), b: q(0), grav: -11 * up, drag: 0.7, spin: rnd(-6, 6), outT: 0.25 });
    }
  }
  /** snow comes off, and is in no hurry about which way is down */
  private snow(x: number, y: number, z: number, n: number, s: number, up: number): void {
    for (let i = 0, c = particles.amount(n); i < c; i++) { const u = Math.random() * 6.28, v = s * rnd(0.3, 1); particles.add({ kind: P.DOT, x: x + Math.cos(u) * 0.2, y: y + rnd(-0.2, 0.3), z: z + Math.sin(u) * 0.2, vx: Math.cos(u) * v, vy: rnd(-0.2, 0.9) * up, vz: Math.sin(u) * v, life: rnd(0.6, 1.1), size: rnd(0.035, 0.065), grow: 0, r: 0.9, g: 0.94, b: 1, a: 0.9, drag: 3, outT: 0.35 }); }
  }
  /** a whole tile goes up */
  private tile(x: number, y: number, z: number, size: number, d: Dir | null, up: number): void {
    if (reducedMotion()) return;
    const at = this.near(x, y, z, 0.35), e = this.run.host.renderer.camera.position, u = Math.random() * 6.28, v = rnd(0.4, 1.4);
    if (Math.hypot(at.x - e.x, at.y - e.y, at.z - e.z) < 1.5) return; // (never in one's face)
    this.toss({ kind: M.PIECE, of: OF.TILE, size, color: Math.random() < 0.5 ? SLATE : DEEP, spin: rnd(-7, 7), life: rnd(0.7, 0.95) }, at.x, at.y, at.z, { x: (d?.x ?? 0) * 2 + Math.cos(u) * v, y: rnd(-1, 1.2) * up, z: (d?.z ?? 0) * 2 + Math.sin(u) * v }, { g: -13, floor: at.y - 50 * up, up });
  }
  /** things in a row, across the view (or along it, seen from outside) */
  private row(of: number, x: number, y: number, z: number, d: Dir, step: number, w: number, h: number, color: number, life: number, a = 1): void {
    const s = step === 1 ? -1 : 1, side = this.away ? { x: d.x, z: d.z } : { x: -d.z * s, z: d.x * s };
    this.marks.add({ kind: M.BOW, x, y, z, dx: side.x, dy: step === 2 ? 0.06 : 0.42 * s, dz: side.z, w, h, bend: (step === 2 ? 0.7 : 0.5) * this.face(d), life, color, a, grid: GRID, dry: of });
  }
  private crack(x: number, y: number, z: number, size: number, color: number, up: number, life = 0.42, wait = 0): void {
    const q = this.near(x, y, z, this.away ? 0.55 : 0.3); // (its own way is up: that is where the pieces go)
    this.marks.add({ kind: M.BREAK, ...q, dx: 0, dy: up, dz: 0, w: size, h: size, life, color, a: 1, grid: GRID, dry: OF.TILE, wait });
  }

  override swing(x: number, y: number, z: number, d: Dir, step: number, reach: number): void {
    if (reducedMotion()) return;
    const e = this.away ? 1 : 0.8;
    this.row(OF.TILE, x + d.x * reach, y + d.y * reach - 0.1, z + d.z * reach, d, step, reach * (step === 2 ? 1.9 : 1.45) * e, reach * 0.55 * e, SLATE, 0.3, 0.85);
  }
  override heave(x: number, y: number, z: number, d: Dir, k: number, reach: number): void {
    const eyes = !this.away, q = eyes ? 0.8 : 0.5;
    if (!reducedMotion()) this.row(OF.CHAIN, x + d.x * reach * q, y + d.y * reach * q - (eyes ? 0.2 : 0), z + d.z * reach * q, d, 2, reach * (eyes ? 1.25 : 1.1) * (1 + 0.2 * k), reach * 0.45, LAMP, 0.36);
    this.dust(x + d.x, y - 1, z + d.z, 4, 2.6, 0.7); this.snow(x + d.x, y - 0.8, z + d.z, 8, 3, 1);
  }
  override blow(b: Blow): void {
    const { x, y, z, d, big, how, a, far } = b, e = this.away ? 1 : 0.72, up = a.up;
    this.crack(x, y + (this.away ? 0 : 0.12 * up), z, (how ? 1.6 : big ? 1.35 : 1) * e * far, how === 'counter' ? FAR : SLATE, up, how ? 0.46 : big ? 0.4 : 0.3);
    if (b.first && how === 'counter' && !reducedMotion()) this.row(OF.TILE, x, y, z, d, 1, 2.3 * far * (0.4 + 0.6 * e), 0.7 * far * e, FAR, 0.34);
    this.bits(x, y, z, how ? 8 : big ? 6 : 3, big ? 4.2 : 3, d, up); this.snow(x, y, z, how ? 9 : big ? 6 : 3, 2.4, up);
    if (big && b.first) for (let i = 0; i < (how ? 2 : 1); i++) this.tile(x, y, z, how ? 0.42 : 0.34, d, up);
    if (how) this.dust(a.pos.x, a.soles + 0.15 * up, a.pos.z, 6, 2.6, 0.75, up);
  }
  override slam(x: number, y: number, z: number, up: number, n: number): void {
    this.marks.add({ kind: M.BREAK, x, y: y + 0.07 * up, z, dx: 0, dy: 0, dz: -1, w: 3.4, h: 3.4, life: 0.55, color: n ? SLATE : DEEP, a: n ? 0.95 : 0.8, grid: GRID, dry: OF.TILE, flat: true });
    this.dust(x, y + 0.15 * up, z, 10, 5, 0.75, up); this.snow(x, y + 0.2 * up, z, 14, 5, up); this.bits(x, y + 0.2 * up, z, n ? 10 : 6, 4, null, up);
    for (let i = 0; i < (n ? 4 : 2); i++) this.tile(x + Math.cos(i * 1.7 + x) * 1.7, y + 0.2 * up, z + Math.sin(i * 1.7 + x) * 1.7, rnd(0.28, 0.4), null, up);
  }
  override gone(a: Actor): void {
    const w = a.kind.box.w, h = a.kind.box.h, c = a.kind.burst, q = (o: number): number => ((c >> o & 255) / 255) ** 2;
    this.dust(a.pos.x, a.my - h * 0.2, a.pos.z, 7, 1.1, Math.min(1.1, 0.5 + w * 0.4), a.up);
    for (let i = 0, n = particles.amount(16); i < n; i++) { const u = Math.random() * 6.28, s = rnd(0.6, 2.2); particles.add({ kind: P.PIXEL, x: a.pos.x + rnd(-0.4, 0.4) * w, y: a.pos.y + Math.random() * h, z: a.pos.z + rnd(-0.4, 0.4) * w, vx: Math.cos(u) * s, vy: rnd(-1.4, 0.4) * a.up, vz: Math.sin(u) * s, life: rnd(0.8, 1.25), size: rnd(0.08, 0.15), grow: 0.04, r: q(16), g: q(8), b: q(0), grav: -rnd(8, 12) * a.up, drag: 0.8, spin: rnd(-6, 6), outT: 0.3 }); }
    for (let i = 0, n = w > 1.5 ? 7 : 3; i < n; i++) this.tile(a.pos.x + rnd(-0.4, 0.4) * w, a.my + rnd(-0.3, 0.3) * h, a.pos.z + rnd(-0.4, 0.4) * w, rnd(0.3, 0.42) * Math.min(1.5, 0.7 + w * 0.3), null, a.up);
    this.bits(a.pos.x, a.my, a.pos.z, 7, 3, null, a.up); this.snow(a.pos.x, a.my, a.pos.z, 10, 2, a.up);
  }
  override step(x: number, y: number, z: number, d: Dir, up: number): void {
    super.step(x, y, z, d, up); this.snow(x, y + 0.2 * up, z, 9, 2.6, up);
  }
  override blink(x: number, y: number, z: number): void { super.blink(x, y, z); this.snow(x, y + 0.8, z, 12, 1.6, 1); }
  /** sparks off the chain as it is drawn in */
  override gather(x: number, y: number, z: number, k: number, now: boolean): void {
    super.gather(x, y, z, k, now);
    if (now) { const d = this.run.player.aimDir(), e = !this.away; for (let i = 0, n = particles.amount(5); i < n; i++) particles.add({ kind: P.PIXEL, x: x + (e ? d.x * 1.6 : 0), y: y + (e ? d.y * 1.6 : 0), z: z + (e ? d.z * 1.6 : 0), vx: rnd(-1.6, 1.6), vy: rnd(-0.4, 1.6), vz: rnd(-1.6, 1.6), life: rnd(0.2, 0.34), size: 0.03, grow: 0, r: 1, g: 0.62, b: 0.22, lit: LIT.SELF, outT: 0.1 }); }
  }
  /** the street cracks where it lands, and its tiles leave it */
  override quake(x: number, y: number, z: number, up: number, r: number): void {
    const w = Math.min(6.5, r * 1.3);
    this.marks.add({ kind: M.BREAK, x, y: y + 0.07 * up, z, dx: 0, dy: 0, dz: -1, w, h: w, life: 0.65, color: DEEP, a: 0.95, grid: 16, dry: OF.TILE, flat: true });
    for (let i = 0, n = Math.min(6, 1 + Math.round(r * 0.9)); i < n; i++) { const u = i / n * 6.28 + x; this.tile(x + Math.cos(u) * w * 0.3, y + 0.2 * up, z + Math.sin(u) * w * 0.3, rnd(0.3, 0.5), { x: Math.cos(u), y: 0, z: Math.sin(u) }, up); }
    this.bits(x, y + 0.2 * up, z, Math.min(14, 4 + Math.round(r * 2)), 3 + r * 0.6, null, up); this.snow(x, y + 0.2 * up, z, 8 + Math.round(r * 2), 3 + r * 0.5, up);
  }
  /** something gives in the air: the belly of the great one, a thing that was thrown */
  split(x: number, y: number, z: number, size: number, up: number, hot = false): void {
    this.crack(x, y, z, size, hot ? LAMP : SLATE, up, 0.55);
    for (let i = 0; i < 3; i++) this.tile(x + rnd(-0.3, 0.3) * size, y, z + rnd(-0.3, 0.3) * size, rnd(0.34, 0.5), null, up);
  }
  override cord(x: number, y: number, z: number, to: Dir): void {
    [x, y, z] = this.fromHand(x, y, z);
    const l = Math.hypot(to.x - x, to.y - y, to.z - z) || 1;
    this.marks.add({ kind: M.BOW, x: (x + to.x) / 2, y: (y + to.y) / 2, z: (z + to.z) / 2, dx: (to.x - x) / l, dy: (to.y - y) / l, dz: (to.z - z) / l, w: l, h: 0.4, bend: 0.04, life: 0.34, color: 0x8b97a3, a: 1, grid: GRID, dry: OF.CHAIN });
  }
  override wide(x: number, y: number, z: number, d: Dir, w: number, h: number, cold = false): void {
    this.marks.add({ kind: M.BOW, x, y, z, dx: -d.z, dy: cold ? 0 : 0.3, dz: d.x, w, h, bend: cold ? 0.3 : 0.6, life: 0.36, color: cold ? FAR : SLATE, a: 0.95, grid: GRID, dry: OF.TILE });
  }
  override line(x: number, y: number, z: number, d: Dir, l: number, h: number): void {
    this.marks.add({ kind: M.BOW, x: x + d.x * l / 2, y: y + d.y * l / 2, z: z + d.z * l / 2, dx: d.x, dy: d.y, dz: d.z, w: l, h: Math.max(0.4, h), bend: 0.06, life: 0.32, color: 0xa9b6c2, a: 1, grid: GRID, dry: OF.CHAIN });
  }
  override trace(x: number, y: number, z: number, d: Dir, w: number, h: number, bend: number, life: number): void {
    this.marks.add({ kind: M.BOW, x, y, z, dx: d.x, dy: d.y, dz: d.z, w, h, bend, life: life + 0.06, color: 0x8b97a3, a: 1, grid: GRID, dry: OF.CHAIN });
  }
}
