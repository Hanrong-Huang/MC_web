// How blows look in the tower: by the clock. A swing is a hand going over the
// dial, in ticks; the marks it has passed stay for a moment. Where it meets
// somebody it is caught for a beat, throws a few sparks and goes on. A held
// blow is wound up, one mark of the twelve after the other, and comes down from
// twelve. Who is beaten comes apart into wheels. Brass and ivory; the cold blue
// of the steel hands is kept for time itself: the counter, and what runs back.

import { M, OF, type Live } from '../../engine/gfx/Marks';
import { reducedMotion } from '../../engine/ease';
import type { Actor } from '../run/Actors';
import { Chips, type Blow, type Dir } from '../run/Manner';
import type { Run } from '../run/Run';

const IVORY = 0xefe6d2, BRASS = 0xe0aa48, STEEL = 0x8fc3d2, DARK = 0xb9853c;
const GRID = 16;
/** seconds a hand is caught for on what it meets */
const CATCH = 0.06;
const rnd = (a: number, b: number): number => a + Math.random() * (b - a);

export class Hands extends Chips {
  override readonly hold = CATCH;
  private wound: Live | null = null;
  private teeth = 0;
  constructor(run: Run) { super(run, { cut: IVORY, charged: BRASS, counter: STEEL, bits: [0xb98a3e, 0x8a6430, 0x5b5148], dust: 0xcfc6b4, sparks: true }); }

  private get away(): boolean { return this.run.view.away; }
  /** 1: to the right of the picture, -1: to the left */
  private side(d: Dir): 1 | -1 { const c = this.run.host.renderer.camera.matrixWorld.elements; return d.x * c[0] + d.y * c[1] + d.z * c[2] < 0 ? -1 : 1; }
  /** One hand. `mid`: where the middle of its way points, over (+) or under (-) ahead; `round`: how far it goes, down (+) or up (-); radians. */
  private hand(x: number, y: number, z: number, d: Dir, mid: number, round: number, r: number, color: number, o: { held?: number; wait?: number; life?: number; a?: number } = {}): void {
    const s = this.side(d), c = this.run.host.renderer.camera.matrixWorld.elements, k = Math.cos(mid), u = Math.sin(mid), q = this.near(x, y, z);
    // (ahead and up as the picture has them)
    this.marks.add({ kind: M.HAND, ...q, dx: c[0] * s * k + c[4] * u, dy: c[1] * s * k + c[5] * u, dz: c[2] * s * k + c[6] * u, w: r * 2, h: r * 2, bend: -round * s, life: o.life ?? 0.34 + (o.held ?? 0), color, a: o.a ?? 0.95, grid: GRID, dry: o.held ?? 0, wait: o.wait });
  }
  private dial(x: number, y: number, z: number, size: number, color: number, o: { life?: number; grow?: number; a?: number; flat?: boolean; wait?: number; on?: { x: number; y: number; z: number } } = {}): Live {
    return this.marks.add({ kind: M.DIAL, x, y, z, dx: 1, w: size, h: size, grow: o.grow ?? 1.15, life: o.life ?? 0.4, color, a: o.a ?? 0.9, grid: GRID, dry: 1, flat: o.flat, wait: o.wait, on: o.on });
  }
  private wheel(x: number, y: number, z: number, size: number, d: Dir | null, floor: number, up: number): void {
    if (reducedMotion()) return;
    const at = this.near(x, y, z, 0.4), u = Math.random() * 6.28, v = rnd(0.5, 1.6);
    this.toss({ kind: M.GEAR, size, color: Math.random() < 0.6 ? BRASS : DARK, spin: Math.random() < 0.5 ? 1 : -1, life: rnd(0.65, 0.85) }, at.x, at.y, at.z,
      { x: (d?.x ?? 0) * 2.4 + Math.cos(u) * v, y: rnd(3.2, 5) * up, z: (d?.z ?? 0) * 2.4 + Math.sin(u) * v }, { g: 15, floor: floor + size / 2 * up, up });
  }
  override clear(): void { this.wound = null; super.clear(); }

  override swing(x: number, y: number, z: number, d: Dir, step: number, reach: number): void {
    if (reducedMotion()) return;
    if (!this.away) { super.swing(x, y, z, d, step, reach); return; }
    if (step === 2) this.hand(x, y, z, d, 0, 5.8, reach * 0.92, BRASS, { a: 0.85 });
    else this.hand(x, y, z, d, 0.25, step === 1 ? -2 : 2, reach * 0.88, IVORY, { a: 0.8, life: 0.28 });
  }
  override heave(x: number, y: number, z: number, d: Dir, k: number, reach: number): void {
    if (!this.away) { super.heave(x, y, z, d, k, reach); return; }
    const r = reach * (0.62 + 0.1 * k);
    if (!reducedMotion()) { this.hand(x, y, z, d, 0.62, 2.1, r, BRASS, { held: CATCH, life: 0.5 }); this.hand(x, y, z, d, 0.72, 1.7, r * 0.66, IVORY, { held: CATCH, wait: 0.03, life: 0.44 }); }
    this.dust(x + d.x, y - 1, z + d.z, 5, 2.6, 0.8);
  }
  override blow(b: Blow): void {
    if (!this.away) { super.blow(b); return; }
    const { x, y, z, d, big, how, a } = b, p = this.run.player, r = Math.max(1.5, Math.min(2.7, Math.hypot(x - p.pos.x, z - p.pos.z) + 0.3)), my = p.pos.y + p.box.h * 0.6, floor = a.up > 0 ? a.pos.y : a.pos.y + a.kind.box.h;
    if (b.first && !reducedMotion()) {
      if (how === 'counter') { // two hands close on one point
        this.hand(p.pos.x, my, p.pos.z, d, 0.75, 1.5, r * 1.15, STEEL, { life: 0.46 }); this.hand(p.pos.x, my, p.pos.z, d, -0.6, -1.2, r * 0.85, IVORY, { life: 0.42 });
      } else if (how !== 'charged') {
        if (big) this.hand(p.pos.x, my, p.pos.z, d, 0, 5.8, r * 1.08, BRASS, { held: CATCH });
        else this.hand(p.pos.x, my, p.pos.z, d, 0.1, b.step === 1 ? -2 : 2, r, IVORY, { held: CATCH });
      }
    }
    if (how) { if (b.first) this.run.sfx('hour', { pitch: how === 'counter' ? 5 : -2, vol: 0.5 }); const q = this.near(x, y, z); this.dial(q.x, q.y, q.z, 1.9, how === 'counter' ? STEEL : BRASS, { grow: 1.5, life: 0.42 }); }
    this.sparks(x, y, z, how ? 9 : big ? 6 : 3, d); this.bits(x, y, z, big ? 4 : 2, big ? 4 : 2.6, d, a.up);
    if (big && b.first) this.wheel(x, y, z, how ? 0.75 : 0.55, d, floor, a.up);
    if (how) this.dust(a.pos.x, floor + 0.15 * a.up, a.pos.z, 5, 2.4, 0.7, a.up);
  }
  override slam(x: number, y: number, z: number, up: number, n: number): void {
    this.dial(x, y + 0.07 * up, z, 3, n ? BRASS : IVORY, { flat: true, grow: 2, life: 0.5 });
    if (this.away && !reducedMotion()) { const q = this.near(x, y, z); this.marks.add({ kind: M.TICK, x: q.x, y: q.y + 1.5 * up, z: q.z, dx: 0, dy: 1, dz: 0, w: 2.6, h: 0.16, life: 0.26, color: IVORY, a: 0.8, grid: GRID }); }
    if (n) this.run.sfx('hour', { pitch: -7, vol: 0.4 });
    this.dust(x, y + 0.15 * up, z, 10, 4.6, 0.7, up); this.sparks(x, y + 0.2 * up, z, n ? 8 : 4, null);
  }
  override gone(a: Actor): void {
    super.gone(a);
    const w = a.kind.box.w, n = w > 1.5 ? 5 : 3, floor = a.up > 0 ? a.pos.y : a.pos.y + a.kind.box.h;
    for (let i = 0; i < n; i++) this.wheel(a.pos.x + rnd(-0.3, 0.3) * w, a.my + rnd(-0.2, 0.3), a.pos.z, rnd(0.5, 0.7) + (i ? 0 : 0.35) * Math.min(1.6, w), null, floor, a.up);
  }
  override step(x: number, y: number, z: number, d: Dir, up: number): void {
    if (!this.away || reducedMotion()) { super.step(x, y, z, d, up); return; }
    // three marks where you were a moment ago, the oldest gone first
    for (let i = 0; i < 3; i++) { const q = this.near(x - d.x * (0.25 + 0.5 * i), y + (0.95 - 0.1 * i) * up, z - d.z * (0.25 + 0.5 * i), -0.4); this.marks.add({ kind: M.TICK, ...q, dx: 0, dy: 1, dz: 0, w: 1.5 - 0.3 * i, h: 0.14, life: 0.34 - 0.07 * i, color: IVORY, a: 0.62, grid: GRID }); }
  }
  override close(x: number, y: number, z: number): void {
    if (!this.away) { super.close(x, y, z); return; }
    const p = this.run.player.pos;
    this.dial(x, y, z, 3.1, STEEL, { life: 0.6, grow: 1.1, on: p });
  }
  /** The spring is wound: another of the twelve marks for every tooth. */
  override gather(x: number, y: number, z: number, k: number, now: boolean): void {
    if (!this.away) { super.gather(x, y, z, k, now); return; }
    const n = Math.floor(k * 12 + 0.001), q = this.near(x, y + 0.25, z), m = this.wound;
    if (!m || m.t >= m.life || n < this.teeth) { this.wound = this.dial(q.x, q.y, q.z, 2.7, IVORY, { life: 1, grow: 1, a: 0.8, on: this.run.player.pos }); this.teeth = -1; }
    const live = this.wound!;
    live.t = 0.3; live.dry = n / 12; live.color = k >= 1 ? BRASS : IVORY; live.a = k >= 1 ? 1 : 0.75;
    if (n !== this.teeth) { this.teeth = n; if (n && n < 12) this.run.sfx('ratchet', { pitch: n, vol: 0.5 }); }
    if (now) this.dial(q.x, q.y, q.z, 2.7, BRASS, { life: 0.3, grow: 1.4, on: this.run.player.pos });
  }
  override line(x: number, y: number, z: number, d: Dir, l: number, h: number): void {
    if (!this.away) { super.line(x, y, z, d, l, h); return; }
    const q = this.near(x, y, z, 0.4); // the long hand, straight ahead
    this.marks.add({ kind: M.HAND, ...q, dx: d.x, dy: d.y, dz: d.z, w: l * 2, h: l * 2, bend: 0.05, life: 0.3, color: IVORY, a: 0.9, grid: GRID, dry: 0 });
  }
  /** One of your blows lands again, on its way back. */
  override again(a: Actor, heavy: boolean): void {
    const d = this.run.player.aimDir();
    this.hand(a.pos.x - d.x * 1.1, a.my, a.pos.z - d.z * 1.1, d, 0.1, heavy ? -2.6 : -1.8, heavy ? 1.9 : 1.5, STEEL, { life: 0.3 });
  }
  /** the twelve marks jump out of the floor, and a wheel or two with them */
  override quake(x: number, y: number, z: number, up: number, r: number): void {
    const w = Math.min(6, r * 1.1);
    this.dial(x, y + 0.07 * up, z, w, DARK, { flat: true, grow: 1.5, life: 0.6 });
    this.sparks(x, y + 0.2 * up, z, Math.min(12, 3 + Math.round(r * 2)), null); this.bits(x, y + 0.2 * up, z, Math.min(8, 2 + Math.round(r)), 3 + r * 0.5, null, up);
    for (let i = 0, n = Math.min(4, Math.round(r * 0.7)); i < n; i++) { const u = i / n * 6.28 + x; this.wheel(x + Math.cos(u) * w * 0.3, y + 0.3 * up, z + Math.sin(u) * w * 0.3, rnd(0.45, 0.75), { x: Math.cos(u), y: 0, z: Math.sin(u) }, y, up); }
  }
  override cord(x: number, y: number, z: number, to: Dir): void {
    [x, y, z] = this.fromHand(x, y, z); const l = Math.hypot(to.x - x, to.y - y, to.z - z) || 1;
    this.marks.add({ kind: M.BOW, x: (x + to.x) / 2, y: (y + to.y) / 2, z: (z + to.z) / 2, dx: (to.x - x) / l, dy: (to.y - y) / l, dz: (to.z - z) / l, w: l, h: 0.4, bend: 0.04, life: 0.34, color: BRASS, a: 1, grid: GRID, dry: OF.CHAIN });
  }
  override wide(x: number, y: number, z: number, d: Dir, w: number, h: number, cold = false): void {
    this.marks.add({ kind: M.BOW, x, y, z, dx: -d.z, dy: cold ? 0 : 0.3, dz: d.x, w, h, bend: cold ? 0.3 : 0.6, life: 0.36, color: cold ? STEEL : BRASS, a: 0.95, grid: GRID, dry: OF.CHAIN });
  }
  override trace(x: number, y: number, z: number, d: Dir, w: number, h: number, bend: number, life: number): void {
    this.marks.add({ kind: M.BOW, x, y, z, dx: d.x, dy: d.y, dz: d.z, w, h, bend, life: life + 0.06, color: BRASS, a: 0.95, grid: GRID, dry: OF.CHAIN });
  }
}
