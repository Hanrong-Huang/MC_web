// How blows look in a rift. Every place says it in its own way (level.manner),
// by the same few rules:
//   one main shape for a blow, in two or three colours out of the place's own;
//   short, and never a white glare; nothing that hides who is hit or who hits;
//   an accent colour only for a counter and a charged blow.
// The weight of a blow is in the pause, in how the body gives and in the sound.

import { particles, P, LIT } from '../../engine/gfx/Particles';
import { reducedMotion } from '../../engine/ease';
import type { Actor } from './Actors';
import { M, Marks, type Live } from '../../engine/gfx/Marks';
import type { Run } from './Run';

export interface Dir { x: number; y: number; z: number }
export type How = 'charged' | 'counter' | null;
export interface Blow {
  a: Actor;
  /** where it lands, and which way it goes */
  x: number; y: number; z: number; d: Dir;
  big: boolean; how: How;
  /** the first this swing meets (it gets the main shape) */
  first: boolean;
  /** larger, because it is seen from outside */
  far: number;
  /** which swing of the three */
  step: number;
}

export abstract class Manner {
  readonly marks: Marks;
  /** a creature that is hit turns dark for a moment instead of light */
  readonly dark: boolean = false;
  /** seconds somebody you hit, and your own arm with it, is caught for, on top of what a blow always takes */
  readonly hold: number = 0;
  constructor(protected run: Run) { this.marks = new Marks(run.scene); }
  update(dt: number): void { this.marks.update(dt); }
  clear(): void { this.marks.clear(); }
  dispose(): void { this.marks.dispose(); }

  /** the way of a swing through the air */
  abstract swing(x: number, y: number, z: number, d: Dir, step: number, reach: number): void;
  /** the same for a blow that was held: `k` 0..1 */
  abstract heave(x: number, y: number, z: number, d: Dir, k: number, reach: number): void;
  abstract blow(b: Blow): void;
  /** the player comes down on them (`up`: which way is up) */
  abstract slam(x: number, y: number, z: number, up: number, n: number): void;
  /** somebody is beaten */
  abstract gone(a: Actor): void;
  /** somebody comes out of nothing, or goes */
  abstract blink(x: number, y: number, z: number): void;
  /** the dodge */
  abstract step(x: number, y: number, z: number, d: Dir, up: number): void;
  /** a dodge at the last moment */
  abstract close(x: number, y: number, z: number): void;
  /** a blow is being held (`now`: it just got full) */
  abstract gather(x: number, y: number, z: number, k: number, now: boolean): void;
  /** off balance */
  abstract dizzy(x: number, y: number, z: number): void;
  /** one long stroke from here along `d` (a dash, a lance of ink), and wind you can see */
  abstract line(x: number, y: number, z: number, d: Dir, l: number, h: number): void;
  abstract wind(x: number, y: number, z: number, d: Dir, l: number): void;
  /** one of your blows lands again while time runs back (the clock's people turn up in the last rift too) */
  again(a: Actor, heavy: boolean): void {
    const d = this.run.player.aimDir();
    this.swing(a.pos.x - d.x * 1.1, a.my, a.pos.z - d.z * 1.1, d, heavy ? 2 : 1, 1.4);
  }
  /** something heavy comes down here (not you): a boss, its fist, somebody who was thrown. `r`: how far it is felt */
  quake(_x: number, _y: number, _z: number, _up: number, _r: number): void { /* the dust is enough */ }
  /** through your own eyes a thing that is thrown leaves the hand, not the head */
  protected fromHand(x: number, y: number, z: number): [number, number, number] {
    if (this.run.view.away) return [x, y, z];
    const c = this.run.host.renderer.camera.matrixWorld.elements;
    return [x + c[0] * 0.55 - c[4] * 0.35 - c[8] * 0.9, y + c[1] * 0.55 - c[5] * 0.35 - c[9] * 0.9, z + c[2] * 0.55 - c[6] * 0.35 - c[10] * 0.9];
  }
  /** a cord that pulls somebody, from here to there */
  cord(x: number, y: number, z: number, to: Dir): void {
    const l = Math.hypot(to.x - x, to.y - y, to.z - z) || 1;
    this.marks.add({ kind: M.CUT, x: (x + to.x) / 2, y: (y + to.y) / 2, z: (z + to.z) / 2, dx: (to.x - x) / l, dy: (to.y - y) / l, dz: (to.z - z) / l, w: l, h: 0.16, bend: 0.03, life: 0.22, color: this.run.level.paper ? 0x7c2a1e : 0xc8553a, a: 0.95 });
  }
  /** a piece of a way that something leaves behind it in the air, `w` long along `d` */
  trace(x: number, y: number, z: number, d: Dir, w: number, h: number, bend: number, life: number): void {
    this.marks.add({ kind: M.CUT, x, y, z, dx: d.x, dy: d.y, dz: d.z, w, h, bend, life, color: this.run.level.paper ? 0x23506e : 0xe9c878, a: 0.85, grid: this.run.level.paper ? 0 : 16, dry: 0.3 });
  }
  /** a wide stroke across `d`, `w` blocks of it; `cold`: the shadow of a blow, where that falls */
  wide(x: number, y: number, z: number, d: Dir, w: number, h: number, cold = false): void {
    this.marks.add({ kind: M.CUT, x, y, z, dx: -d.z, dy: cold ? 0 : 0.5, dz: d.x, w, h, bend: cold ? 0.3 : 0.7, life: 0.26, color: this.run.level.paper ? 0x2f3a6c : cold ? 0x8fa4dc : 0xdfe8f3, a: 0.85 });
  }
}

/** What a place paints with. */
export interface Paint {
  /** a plain cut, a charged one, a counter */
  cut: number; charged: number; counter: number;
  /** bits that fly (what things here are made of), and the dust of the place */
  bits: number[]; dust: number;
  /** small sparks where metal meets metal */
  sparks?: boolean;
}
/** something that was knocked off, on its way */
interface Loose { m: Live; at: { x: number; y: number; z: number }; vx: number; vy: number; vz: number; g: number; floor: number; up: number; back: number }
const rnd = (a: number, b: number): number => a + Math.random() * (b - a);
const part = (h: number, s: number): number => { const v = (h >> s & 255) / 255; return v * v; };

/** The way of the three rifts that stand in the round: chips, dust, and cuts on the blocks' own grid of pixels. */
export class Chips extends Manner {
  private loose: Loose[] = [];
  constructor(run: Run, protected c: Paint) { super(run); }
  /** A piece flies: pulled by `g` towards its ground (less than nothing: away from it), springing back from `floor` by `back`. */
  protected toss(m: { kind: number; size: number; color: number; spin: number; life: number; of?: number }, x: number, y: number, z: number, v: Dir, o: { g: number; floor: number; up: number; back?: number }): void {
    const at = { x, y, z };
    this.loose.push({ m: this.marks.add({ kind: m.kind, x, y, z, dx: 1, w: m.size, h: m.size, bend: m.spin, life: m.life, color: m.color, a: 1, grid: 16, dry: m.of, on: at }), at, vx: v.x, vy: v.y, vz: v.z, g: o.g * o.up, floor: o.floor, up: o.up, back: o.back ?? 0.35 });
  }
  override update(dt: number): void {
    for (let i = this.loose.length - 1; i >= 0; i--) {
      const w = this.loose[i], p = w.at;
      if (w.m.t >= w.m.life) { this.loose.splice(i, 1); continue; }
      w.vy -= w.g * dt; p.x += w.vx * dt; p.y += w.vy * dt; p.z += w.vz * dt;
      if ((p.y - w.floor) * w.up < 0 && w.vy * w.up < 0) { p.y = w.floor; w.vy *= -w.back; w.vx *= 0.6; w.vz *= 0.6; }
    }
    super.update(dt);
  }
  override clear(): void { this.loose.length = 0; super.clear(); }
  /** seen from outside: 1 to the right of the picture, -1 to the left (a bow is a bow either way) */
  protected face(d: Dir): 1 | -1 { if (!this.run.view.away) return 1; const c = this.run.host.renderer.camera.matrixWorld.elements; return d.x * c[0] + d.y * c[1] + d.z * c[2] < 0 ? -1 : 1; }
  /** a step towards the eye, so that nobody stands in front of it */
  protected near(x: number, y: number, z: number, by = 0.55): { x: number; y: number; z: number } {
    const c = this.run.host.renderer.camera.position, X = c.x - x, Y = c.y - y, Z = c.z - z, l = by / (Math.hypot(X, Y, Z) || 1);
    return { x: x + X * l, y: y + Y * l, z: z + Z * l };
  }
  protected bits(x: number, y: number, z: number, n: number, s: number, d: Dir | null, up = 1): void {
    for (let i = 0, c = particles.amount(n); i < c; i++) {
      const u = Math.random() * 6.28, h = this.c.bits[i % this.c.bits.length], v = s * rnd(0.4, 1);
      particles.add({ kind: P.PIXEL, x, y, z, vx: Math.cos(u) * v * 0.7 + (d?.x ?? 0) * v, vy: rnd(0.2, 0.9) * s * up, vz: Math.sin(u) * v * 0.7 + (d?.z ?? 0) * v, life: rnd(0.35, 0.7), size: rnd(0.06, 0.11), grow: 0.03,
        r: part(h, 16), g: part(h, 8), b: part(h, 0), grav: 14 * up, drag: 1, spin: rnd(-6, 6), hit: up > 0 ? 3 : 0, outT: 0.2 });
    }
  }
  protected dust(x: number, y: number, z: number, n: number, s: number, size: number, up = 1): void {
    const h = this.c.dust;
    for (let i = 0, c = particles.amount(n); i < c; i++) {
      const u = i / c * 6.28 + Math.random() * 0.5;
      particles.add({ kind: P.PUFF, x: x + Math.cos(u) * 0.35, y, z: z + Math.sin(u) * 0.35, vx: Math.cos(u) * s, vy: rnd(0.1, 0.5) * up, vz: Math.sin(u) * s, life: rnd(0.4, 0.7), size: size * 0.5, grow: size, r: part(h, 16), g: part(h, 8), b: part(h, 0), a: 0.32, drag: 3.6, inT: 0.02, outT: 0.4 });
    }
  }
  protected sparks(x: number, y: number, z: number, n: number, d: Dir | null): void {
    for (let i = 0, c = particles.amount(n); i < c; i++) { const u = Math.random() * 6.28, s = rnd(2, 4.5); particles.add({ kind: P.PIXEL, x, y, z, vx: Math.cos(u) * s + (d?.x ?? 0) * 2, vy: rnd(0, 0.8) * s, vz: Math.sin(u) * s + (d?.z ?? 0) * 2, life: rnd(0.16, 0.32), size: 0.045, grow: 0.02, r: 1, g: 0.62, b: 0.2, lit: LIT.SELF, grav: 9, drag: 2, outT: 0.1 }); }
  }
  /** across the view, a little up or down by turns */
  private cut(x: number, y: number, z: number, d: Dir, step: number, w: number, h: number, color: number, a: number, life: number, dry: number, wait = 0): void {
    const s = step === 1 ? -1 : 1, up = step === 2 ? 0.08 : 0.5 * s;
    // (seen from behind the hand it goes across, seen from the side along)
    const side = this.run.view.away ? { x: d.x, z: d.z } : { x: -d.z * s, z: d.x * s };
    this.marks.add({ kind: M.CUT, x, y, z, dx: side.x, dy: up, dz: side.z, w, h, bend: step === 2 ? 0.75 : 0.55, life, color, a, grid: 16, dry, wait });
  }
  swing(x: number, y: number, z: number, d: Dir, step: number, reach: number): void {
    if (reducedMotion()) return;
    this.cut(x + d.x * reach, y + d.y * reach - 0.1, z + d.z * reach, d, step, reach * (step === 2 ? 2 : 1.5), reach * 0.5, this.c.cut, 0.5, 0.17, 0.75);
  }
  heave(x: number, y: number, z: number, d: Dir, k: number, reach: number): void {
    if (!reducedMotion()) { const eyes = !this.run.view.away, q = eyes ? 0.75 : 0.5; this.cut(x + d.x * reach * q, y + d.y * reach * q - (eyes ? 0.35 : 0), z + d.z * reach * q, d, 2, reach * (eyes ? 0.85 : 1) * (1 + 0.2 * k), reach * (eyes ? 0.2 : 0.32), this.c.charged, eyes ? 0.62 : 0.8, 0.24, 0.6); }
    this.dust(x + d.x, y - 1, z + d.z, 5, 2.6, 0.8);
  }
  blow(b: Blow): void {
    const { x, y, z, d, big, how, far } = b, c = this.c;
    if (b.first && how !== 'charged') { // (a held one has drawn its own already)
      // (through one's own eyes the stroke is near: narrower, thinner, sooner gone, so the ground stays in sight)
      const e = this.run.view.away ? 1 : 0.62, up = this.run.view.away ? 0 : 0.35 * b.a.up;
      this.cut(x, y + (how ? up : 0), z, d, b.step, (how ? 2.4 * (0.4 + 0.6 * e) : big ? 2 : 1.35) * far, (how ? 0.75 * e * e : big ? 0.62 * e : 0.4) * far, how ? c[how] : c.cut, how ? 0.82 : 0.9, how ? 0.26 * e : big ? 0.2 : 0.14, 0.3);
      if (how === 'counter') this.cut(x, y + up, z, d, 1, 1.9 * far * (0.4 + 0.6 * e), 0.42 * far * e, c.cut, 0.95, 0.24 * e, 0.35, 0.05);
    }
    this.bits(x, y, z, how ? 9 : big ? 7 : 4, big ? 4.5 : 3, d, b.a.up);
    if (c.sparks) this.sparks(x, y, z, how ? 8 : big ? 5 : 3, d);
    if (big) this.dust(b.a.pos.x, b.a.up > 0 ? b.a.pos.y + 0.15 : b.a.pos.y + b.a.kind.box.h - 0.15, b.a.pos.z, how ? 7 : 4, how ? 2.8 : 1.8, how ? 0.8 : 0.55, b.a.up);
  }
  slam(x: number, y: number, z: number, up: number, n: number): void {
    this.marks.add({ kind: M.RING, x, y: y + 0.06 * up, z, w: 2.2, h: 2.2, grow: 2.6, life: 0.32, color: this.c.dust, a: n ? 0.75 : 0.5, grid: 16, dry: 0.4, flat: true });
    this.dust(x, y + 0.15 * up, z, 12, 5, 0.75, up); this.bits(x, y + 0.2 * up, z, n ? 10 : 6, 4, null, up);
  }
  /** something goes up: `r` blocks wide; `hot` with embers in it, `back` as time runs the other way */
  burst(x: number, y: number, z: number, up: number, r: number, hot: boolean, back = false): void {
    this.marks.add({ kind: M.RING, x, y: y + 0.07 * up, z, w: back ? r * 2 : 1.4, h: back ? r * 2 : 1.4, grow: back ? 0.3 : r * 1.35, life: 0.34, color: hot && !back ? this.c.charged : back ? this.c.counter : this.c.dust, a: 0.85, grid: 16, dry: 0.35, flat: true });
    if (back) return;
    this.dust(x, y + 0.3 * up, z, 10, r * 1.5, 1, up); this.bits(x, y + 0.3 * up, z, 9, 3 + r, null, up);
    if (hot) for (let i = 0, n = particles.amount(12); i < n; i++) { const u = Math.random() * 6.28, v = r * rnd(0.7, 1.7); particles.add({ kind: P.PIXEL, x, y: y + 0.3 * up, z, vx: Math.cos(u) * v, vy: rnd(1, 4.5) * up, vz: Math.sin(u) * v, life: rnd(0.35, 0.75), size: rnd(0.06, 0.11), grow: 0.03, r: 0.95, g: rnd(0.2, 0.5), b: 0.06, lit: LIT.SELF, grav: 6 * up, drag: 1.6, blink: 2, outT: 0.2 }); }
  }
  gone(a: Actor): void {
    const w = a.kind.box.w, h = a.kind.box.h, b = a.kind.burst;
    for (let i = 0, n = particles.amount(16); i < n; i++) { const u = Math.random() * 6.28, s = rnd(0.8, 2.6); particles.add({ kind: P.PIXEL, x: a.pos.x + rnd(-0.4, 0.4) * w, y: a.pos.y + Math.random() * h, z: a.pos.z + rnd(-0.4, 0.4) * w, vx: Math.cos(u) * s, vy: rnd(0.4, 2.6) * a.up, vz: Math.sin(u) * s, life: rnd(0.5, 0.95), size: rnd(0.08, 0.15), grow: 0.05, r: part(b, 16), g: part(b, 8), b: part(b, 0), grav: 11 * a.up, drag: 1, spin: rnd(-6, 6), hit: a.up > 0 ? 3 : 0, outT: 0.25 }); }
    this.dust(a.pos.x, a.my - h * 0.2, a.pos.z, 7, 1.1, Math.min(1.1, 0.5 + w * 0.4), a.up);
  }
  blink(x: number, y: number, z: number): void { this.dust(x, y + 0.6, z, 8, 1, 0.8); }
  step(x: number, y: number, z: number, d: Dir, up: number): void { for (let i = 0; i < 3; i++) this.dust(x - d.x * 0.3 * i, y + 0.12 * up, z - d.z * 0.3 * i, 2, 0.8, 0.45, up); }
  close(x: number, y: number, z: number): void {
    // (through one's own eyes it lies round the feet)
    if (!this.run.view.away) { const p = this.run.player; this.marks.add({ kind: M.RING, x, y: p.up > 0 ? p.pos.y + 0.07 : p.pos.y + p.box.h - 0.07, z, w: 2, h: 2, grow: 2.6, life: 0.4, color: this.c.counter, a: 0.7, grid: 16, dry: 0.35, flat: true }); return; }
    this.marks.add({ kind: M.RING, x, y, z, w: 1.5, h: 1.5, grow: 1.5, life: 0.36, color: this.c.counter, a: 0.8, grid: 16, dry: 0.35, on: this.run.player.pos });
  }
  gather(x: number, y: number, z: number, k: number, now: boolean): void {
    if (!this.run.view.away) { const d = this.run.player.aimDir(); x += d.x * 1.6; y += d.y * 1.6 + 0.1; z += d.z * 1.6; }
    if (now) this.marks.add({ kind: M.RING, x, y, z, w: this.run.view.away ? 1.1 : 0.5, h: this.run.view.away ? 1.1 : 0.5, grow: 0.5, life: 0.22, color: this.c.charged, a: 0.9, grid: 16, dry: 0.2, on: this.run.player.pos });
    if (Math.random() < 0.3 + k * 0.3) { const u = Math.random() * 6.28, r = this.run.view.away ? 1.2 : 0.55; particles.add({ kind: P.PIXEL, x: x + Math.cos(u) * r, y: y + Math.sin(u) * r, z: z + rnd(-0.4, 0.4), vx: -Math.cos(u) * r * 4, vy: -Math.sin(u) * r * 4, life: 0.24, size: this.run.view.away ? 0.05 : 0.025, grow: 0.02, r: part(this.c.charged, 16), g: part(this.c.charged, 8), b: part(this.c.charged, 0), a: 0.9, lit: LIT.SELF, inT: 0.05, outT: 0.05 }); }
  }
  dizzy(x: number, y: number, z: number): void { const h = this.c.charged; particles.add({ kind: P.PIXEL, x, y, z, life: 0.4, size: 0.07, grow: 0.03, r: part(h, 16), g: part(h, 8), b: part(h, 0), lit: LIT.SELF, outT: 0.2 }); }
  line(x: number, y: number, z: number, d: Dir, l: number, h: number): void { this.marks.add({ kind: M.CUT, x: x + d.x * l / 2, y: y + d.y * l / 2, z: z + d.z * l / 2, dx: d.x, dy: d.y, dz: d.z, w: l, h, bend: 0.06, life: 0.28, color: this.c.cut, a: 0.85, grid: 16, dry: 0.4 }); }
  wind(x: number, y: number, z: number, d: Dir, l: number): void {
    const v = l * 2.6;
    for (let i = 0, c = particles.amount(12); i < c; i++) particles.add({ kind: P.PUFF, x: x + d.x + rnd(-0.6, 0.6), y: y + d.y + rnd(-0.6, 0.6), z: z + d.z + rnd(-0.6, 0.6), vx: d.x * v, vy: d.y * v + rnd(-0.6, 1), vz: d.z * v, life: rnd(0.3, 0.5), size: 0.25, grow: 0.8, r: part(this.c.dust, 16), g: part(this.c.dust, 8), b: part(this.c.dust, 0), a: 0.26, drag: 2.4, inT: 0.03, outT: 0.3 });
    for (let i = 0; i < 2; i++) this.marks.add({ kind: M.CUT, x: x + d.x * l * 0.5, y: y + d.y * l * 0.5 + (i - 0.5) * 0.8, z: z + d.z * l * 0.5, dx: d.x, dy: d.y, dz: d.z, w: l * (0.9 - i * 0.2), h: 0.4, bend: i ? -0.3 : 0.3, life: 0.34, color: this.c.dust, a: 0.4, grid: 16, dry: 0.95, wait: i * 0.05 });
  }
}
