// How blows look in the scroll: with a brush. A cut is one stroke, a heavy one is
// drawn with a dry brush, what flies is drops, what is beaten runs out into a
// pale wash. Splashes lie on the paper behind whoever fights. Cinnabar is kept
// for the counter and its seal.

import { particles, P, LIT } from '../../engine/gfx/Particles';
import { reducedMotion } from '../../engine/ease';
import type { Actor } from '../run/Actors';
import { Manner, type Blow, type Dir } from '../run/Manner';
import { M } from '../../engine/gfx/Marks';

export const INK = 0x15161b, PALE = 0x5a606b, CINNABAR = 0xb23a24, AZURITE = 0x23506e;
/** in front of whoever fights, and on the paper behind them */
const FRONT = 10.25, BACK = 7.02;
const rnd = (a: number, b: number): number => a + Math.random() * (b - a);

/** Drops of ink (or of red paste) that fly: `sx`, `sy` is the way most of them go. */
export function drops(x: number, y: number, n: number, sx: number, sy: number, wide: number, red = false, size = 1): void {
  for (let i = 0, m = particles.amount(n); i < m; i++) {
    const s = rnd(0.45, 1.1), q = i % 4 === 0 ? 1.7 : 1;
    particles.add({ kind: P.INK, x: x + rnd(-0.2, 0.2), y: y + rnd(-0.2, 0.2), z: rnd(8.9, 9.8), vx: sx * s + rnd(-wide, wide), vy: sy * s + rnd(-wide, wide) * 0.8, vz: 0, life: rnd(0.4, 0.8), size: rnd(0.09, 0.17) * q * size, grow: 0.05 * size,
      r: red ? 0.42 : 0.008, g: red ? 0.045 : 0.009, b: red ? 0.02 : 0.012, a: 0.95, grav: 15, drag: 0.6, hit: 2, lit: LIT.SELF, inT: 0.01, outT: 0.3 });
  }
}

export class Brushwork extends Manner {
  override readonly dark = true;
  private cut(x: number, y: number, dx: number, dy: number, w: number, h: number, bend: number, o: { color?: number; a?: number; life?: number; dry?: number; wait?: number; z?: number }): void {
    this.marks.add({ kind: M.CUT, x, y, z: o.z ?? this.near, dx, dy, dz: 0, w: w * this.size, h: h * this.size, bend, life: o.life ?? 0.3, color: o.color ?? INK, a: o.a ?? 0.92, dry: o.dry ?? 0.35, wait: o.wait });
  }
  private splat(x: number, y: number, size: number, a = 0.75, life = 0.9, color = INK): void { this.marks.add({ kind: M.SPLAT, x, y, z: BACK, dx: 1, w: size, h: size, grow: 1.12, life, color, a }); }
  private wash(x: number, y: number, w: number, h: number, a = 0.5, life = 1, color = PALE): void { this.marks.add({ kind: M.WASH, x, y, z: BACK + 0.03, dx: 1, w, h, grow: 1.4, life, color, a }); }

  swing(x: number, y: number, _z: number, d: Dir, step: number, reach: number): void {
    if (reducedMotion()) return;
    const s = d.x < 0 ? -1 : 1, up = step === 1 ? 0.55 : step === 2 ? 0.02 : -0.5;
    this.cut(x + d.x * reach, y + d.y * reach, s, up + d.y, reach * (step === 2 ? 1.7 : 1.3), reach * 0.6, step === 1 ? -0.6 * s : 0.6 * s, { color: PALE, a: 0.5, life: 0.2, dry: 0.95 });
  }
  heave(x: number, y: number, _z: number, d: Dir, k: number, reach: number): void {
    const s = d.x < 0 ? -1 : 1;
    this.cut(x + s * reach * 0.72, y, s, d.y * 0.6 + 0.03, reach * (1.15 + 0.25 * k), 1.9 + 0.5 * k, 0.42 * s, { life: 0.44, dry: 0.62, a: 0.94 });
    drops(x + s * reach * 0.8, y, 9, s * 9, 2.5, 2.2);
  }
  /** larger on something as large as the dragon, and in front of its flank */
  private near = FRONT; private size = 1;
  blow(b: Blow): void {
    this.near = Math.max(FRONT, b.z + 0.3); this.size = b.a.n.dragon ? 1.5 : 1;
    this.hit(b);
    this.near = FRONT; this.size = 1;
  }
  private hit(b: Blow): void {
    const { x, y, how, big, a } = b, s = b.d.x < 0 ? -1 : 1, far = a.pos.x + s * 0.3;
    if (how === 'counter') {
      if (b.first) {
        this.cut(x + s * 0.7, y, s, 0.4, 3.7, 1.15, 0.45 * s, { life: 0.42, dry: 0.28, a: 0.95 });
        this.cut(x + s * 0.7, y + 0.05, s, -0.45, 3, 0.75, -0.4 * s, { color: CINNABAR, life: 0.5, dry: 0.3, wait: 0.06, a: 0.95 });
        this.marks.add({ kind: M.SEAL, x: far + s * 0.8, y: y - 0.62, z: BACK + 0.05, dx: 1, w: 0.66, h: 0.66, life: 0.9, color: CINNABAR, a: 0.9, wait: 0.12 });
      }
      this.splat(far, y, 2.8, 0.85); drops(x, y, 11, s * 7, 3, 2.4);
    } else if (how === 'charged') {
      this.splat(far + rnd(-0.3, 0.3), y + rnd(-0.3, 0.2), 2.8, 0.85, 1); drops(x, y, 9, s * 8, 3.4, 2.4);
    } else if (big) {
      if (b.first) this.cut(x + s * 0.7, y, s, 0.05, 3.1, 1.5, 0.45 * s, { life: 0.34, dry: 0.5, a: 0.94 });
      this.splat(far + rnd(-0.2, 0.2), y + rnd(-0.2, 0.2), 2.1, 0.75); drops(x, y, 7, s * 6, 3, 1.8);
    } else {
      const up = b.step === 1 ? 0.75 : -0.7;
      if (b.first) this.cut(x + s * 0.3, y, s, up, 2, 0.95, (b.step === 1 ? -0.55 : 0.55) * s, { life: 0.24, dry: 0.3 });
      this.splat(far, y, 1.3, 0.55, 0.6); drops(x, y, 4, s * 4, up * 2 + 1.4, 1.4);
    }
  }
  slam(x: number, y: number, _z: number, up: number, n: number): void {
    const k = n ? 1 : 0.7;
    for (const s of [-1, 1]) this.cut(x + s * 2 * k, y + 0.14 * up, s, 0.02, 3.6 * k, 0.9 * k, 0.3 * s, { life: 0.42, dry: 0.7, a: 0.85 });
    this.splat(x, y + 0.5 * up, 2.8 * k, 0.6, 0.8);
    for (const s of [-1, 1]) drops(x + s * 0.4, y + 0.2, 6 * k, s * 5, 5 * up, 1.6);
  }
  gone(a: Actor): void {
    const w = a.kind.box.w, h = a.kind.box.h, y = a.my, s = Math.sign(a.vel.x) || 1;
    this.wash(a.pos.x + s * 0.2, y, w + 1.9, h + 1.3, 0.62, 1.1);
    this.splat(a.pos.x, y - h * 0.15, Math.min(3, 1.3 + w), 0.7, 1.1);
    drops(a.pos.x, y, 7, s * 2.5, 3.5, 1.8);
    // (paper people: a few scraps come down)
    if (a.kind.burst >> 16 > 200) for (let i = 0, n = particles.amount(5); i < n; i++) particles.add({ kind: P.LEAF, x: a.pos.x + rnd(-0.4, 0.4), y: y + rnd(-0.3, 0.6), z: 9.4, vx: s * rnd(0.4, 2.2), vy: rnd(1, 3), vz: 0, life: rnd(0.8, 1.3), size: rnd(0.2, 0.32), r: 0.72, g: 0.64, b: 0.47, grav: 3.4, drag: 1.6, spin: rnd(-4, 4), lit: LIT.SELF, outT: 0.4 });
  }
  blink(x: number, y: number): void { this.wash(x, y + 0.8, 2, 2.2, 0.5, 0.7); drops(x, y + 0.8, 4, 0, 2, 1.6); }
  step(x: number, y: number, _z: number, d: Dir, up: number): void {
    const s = d.x < 0 ? -1 : 1;
    for (let i = 0; i < 2; i++) this.cut(x + s * 0.7, y + (0.35 + i * 0.75) * up, s, 0.01, 2.6 - i * 0.5, 0.3, 0.1 * s, { color: PALE, a: 0.55, life: 0.34, dry: 0.95, wait: i * 0.03, z: 7.4 });
  }
  close(x: number, y: number): void { this.marks.add({ kind: M.RING, x, y: y + 0.2, z: 7.4, dx: 1, w: 2.4, h: 2.4, grow: 1.12, life: 0.6, color: AZURITE, a: 0.85, dry: 0.65, on: this.run.player.pos }); }
  gather(x: number, y: number, _z: number, k: number, now: boolean): void {
    if (now) this.marks.add({ kind: M.RING, x, y, z: FRONT, dx: 1, w: 1.5, h: 1.5, grow: 0.7, life: 0.26, color: INK, a: 0.8, dry: 0.5, on: this.run.player.pos });
    if (Math.random() < 0.3 + k * 0.3) { const u = Math.random() * 6.28, r = 1.4; particles.add({ kind: P.INK, x: x + Math.cos(u) * r, y: y + Math.sin(u) * r, z: 9.4, vx: -Math.cos(u) * r * 4, vy: -Math.sin(u) * r * 4, life: 0.24, size: 0.09 + k * 0.05, grow: 0.04, r: 0.01, g: 0.011, b: 0.014, a: 0.85, lit: LIT.SELF, inT: 0.05, outT: 0.05 }); }
  }
  dizzy(x: number, y: number): void { particles.add({ kind: P.INK, x, y, z: 9.2, life: 0.4, size: 0.1, grow: 0.04, r: 0.02, g: 0.022, b: 0.03, a: 0.8, lit: LIT.SELF, outT: 0.2 }); }
  line(x: number, y: number, _z: number, d: Dir, l: number, h: number): void {
    this.cut(x + d.x * l / 2, y + d.y * l / 2, d.x, d.y, l * 1.05, h, 0.08 * (d.x < 0 ? -1 : 1), { life: 0.36, dry: 0.5, a: 0.94 });
    drops(x + d.x * l * 0.7, y + d.y * l * 0.7, 6, d.x * 7, d.y * 7 + 1.5, 1.4);
  }
  wind(x: number, y: number, _z: number, d: Dir, l: number): void {
    const s = d.x < 0 ? -1 : 1;
    for (let i = 0; i < 4; i++) this.cut(x + d.x * l * (0.42 + 0.06 * i) + rnd(-0.3, 0.3), y + d.y * l * 0.45 + (i - 1.5) * 0.62, d.x, d.y + rnd(-0.05, 0.05), l * rnd(0.55, 0.85), 0.75, (i % 2 ? -0.5 : 0.5) * s, { color: PALE, a: 0.6, life: 0.42, dry: 0.9, wait: i * 0.035, z: i % 2 ? FRONT : 7.4 });
  }
}
