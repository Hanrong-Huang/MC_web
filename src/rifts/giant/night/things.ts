// What only something heavy can shift: cartons that give way, a ruler over an
// eraser, and the flaps of the cat's own box.

import * as THREE from 'three';
import { clamp01, easeOut, smooth } from '../../../engine/ease';
import { P, particles } from '../../../engine/gfx/Particles';
import type { Run } from '../../run/Run';
import { G } from '../blocks';
import { C } from '../mapFloor';
import { FLOOR as F, M, rnd, T, type Look, type Shape } from '../room';
import { thing } from '../set';
import { BOX, RULER, SIDES, WEAK, type Weak } from './plan';

const box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, t: number, o: Look): Shape => ({ form: 'box', x0, y0, z0, x1, y1, z1, t, o, n: 4, taper: 1 });
const CARD = 0xc79a5e;

function scraps(x: number, y: number, z: number, n: number, v: number): void {
  for (let i = 0, c = particles.amount(n); i < c; i++) { const u = Math.random() * 6.283, s = v * (0.4 + Math.random() * 0.6); particles.add({ kind: i % 3 ? P.PUFF : P.PIXEL, x: x + Math.cos(u), y: y + Math.random(), z: z + Math.sin(u), vx: Math.cos(u) * s, vy: 1 + Math.random() * 3, vz: Math.sin(u) * s, life: 0.7, size: i % 3 ? 0.3 : 0.12, grow: i % 3 ? 0.8 : 0, r: 0.6, g: 0.47, b: 0.3, a: 0.6, drag: 2.5, outT: 0.4 }); }
}

export interface Crate { def: Weak; mesh: THREE.Mesh; down: boolean; t: number }
export class Things {
  readonly crates: Crate[] = [];
  readonly ruler = { t: 9, tipped: false, k: 0, thrown: 0, heavy: 0, flung: false };
  private rule: THREE.Mesh; private rubber: THREE.Mesh;
  /** a flap: open and hanging down, or folded in */
  readonly flaps = SIDES.map((s) => ({ s, shut: false, k: 0, up: 0, mesh: null as unknown as THREE.Mesh }));
  constructor(private run: Run) {
    const r = run.host.renderer, add = (l: Shape[]): THREE.Mesh => { const q = thing(r, l); run.scene.add(q); return q; };
    for (const def of WEAK) {
      const [x0, z0, x1, z1] = def.at, w = (x1 - x0) / 2, d = (z1 - z0) / 2, h = def.h;
      // thin, dented, its tape coming off: another colour than those that stay
      const mesh = add([box(-w, 0, -d, w, h, d, T.CARD, { c: CARD, print: M.PRINT, sign: 7 }), box(-w - 0.05, h - 1.4, -0.5, w + 0.05, h + 0.05, 0.5, T.PAPER, { c: 0xc8432f }), box(-0.5, h - 1.4, -d - 0.05, 0.5, h + 0.05, d + 0.05, T.PAPER, { c: 0xc8432f })]);
      mesh.position.set((x0 + x1) / 2, F, (z0 + z1) / 2);
      this.crates.push({ def, mesh, down: false, t: 9 });
    }
    const q = RULER, ticks: Shape[] = [];
    for (let i = 0; i < 21; i++) ticks.push(box(-q.half + 0.25 + i * 0.52, 0.34, i % 5 ? -0.9 : -0.9, -q.half + 0.33 + i * 0.52, 0.37, i % 5 ? -0.35 : 0.1, T.PLAIN, { c: C.DARK }));
    this.rule = add([box(-q.half, 0, -0.9, q.half, 0.34, 0.9, T.GRAIN, { c: C.GOLD }), box(q.half - 2.1, -0.04, -0.94, q.half - 0.2, 0.38, 0.94, T.PLAIN, { c: C.RED, glow: 0.14 }), box(-q.half + 0.2, -0.04, -0.94, -q.half + 2.1, 0.38, 0.94, T.PLAIN, { c: C.SAGE, glow: 0.14 }), ...ticks]);
    this.rubber = add([box(-1, 0, -1.5, 1, 1, -0.5, T.PLAIN, { c: 0xd8a0a0 }), box(-1, 0, 0.5, 1, 1, 1.5, T.PLAIN, { c: 0xd8a0a0 }), box(-1, 1, -1.5, 1, q.up, 1.5, T.PLAIN, { c: 0xd8a0a0 })]);
    this.rubber.position.set(q.x, F, q.z);
    const B = BOX, L = B.flap;
    for (const f of this.flaps) {
      const wide = (f.s.dx ? B.z1 - B.z0 : B.x1 - B.x0) / 2 - 0.4;
      f.mesh = add([box(-wide, -0.12, 0, wide, 0.12, L, T.CARD, { c: 0xc09a64 }), box(-1.4, 0.13, L * 0.35, 1.4, 0.16, L * 0.75, T.PLAIN, { c: C.RED, print: M.SIGNS, sign: 36, glow: 0.08 })]);
      f.mesh.rotation.order = 'YXZ';
      f.mesh.position.set((B.x0 + B.x1) / 2 + f.s.dx * (B.x1 - B.x0) / 2, F + B.h + 0.1, (B.z0 + B.z1) / 2 + f.s.dz * (B.z1 - B.z0) / 2);
    }
    this.set();
  }

  private fill([x0, z0, x1, z1]: readonly number[], h: number, id: number): void { const w = this.run.world; for (let y = 0; y < h; y++) for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) w.setBlock(x, F + y, z, id); }
  /** As they stand at the beginning of part `i`. */
  begin(i: number): void {
    for (const c of this.crates) { const down = c.def.part < i; this.fill(c.def.at, c.def.h, down ? 0 : G.PAPER); c.down = down; c.t = 9; }
    const q = RULER, z = Math.floor(q.z); this.fill([q.x - 1, z - 1, q.x + 1, z + 2], 2, G.WOOD); this.fill([q.x - 1, z, q.x + 1, z + 1], 1, 0);
    this.ruler.t = 9; this.ruler.tipped = false; this.ruler.k = 0; this.ruler.flung = false;
    this.set();
  }
  crate(id: string): Crate { return this.crates.find((c) => c.def.id === id)!; }
  get left(): number { return this.flaps.filter((f) => !f.shut).length; }

  /** A noise here: which of these is it for? */
  bait(x: number, z: number): { x: number; z: number; grace?: number } | null {
    for (const c of this.crates) { const [x0, z0, x1, z1] = c.def.at; if (!c.down && Math.hypot(x - (x0 + x1) / 2, z - (z0 + z1) / 2) < c.def.ear) return { x: c.def.land[0], z: c.def.land[1] }; }
    const q = RULER, hx = q.x + q.high * (q.half - 1);
    if (Math.hypot(x - hx, z - q.z) < 3) return { x: hx + q.high * 0.6, z: q.z, grace: 3.8 }; // (it is a way to the other end)
    return null;
  }
  /** The cat has come down here. What gave way (its ground), or null. */
  struck(x: number, z: number): Weak['at'] | null {
    let any: Weak['at'] | null = null;
    for (const c of this.crates) if (!c.down && Math.hypot(x - c.def.land[0], z - c.def.land[1]) < 1.5) {
      c.down = true; c.t = 0; any = c.def.at;
      this.fill(c.def.at, c.def.h, 0);
      const p = c.mesh.position; this.run.sfx('topple', { x: p.x, y: F, z: p.z }); this.run.shake(0.4, 0.2); scraps(p.x, F + 1, p.z, 34, 6);
    }
    const q = RULER, hx = q.x + q.high * (q.half - 1);
    if (Math.hypot(x - hx, z - q.z) < 3) { this.tip(); any = [0, 0, 0, 0]; }
    return any;
  }
  /** Down goes the high end, and up whatever sits on the low one. */
  private tip(): void {
    const run = this.run, p = run.player, q = RULER, r = this.ruler, lx = q.x - q.high * (q.half - 1);
    r.tipped = true; r.t = 0;
    run.sfx('spring', { x: lx, y: F, z: q.z }); scraps(lx, F, q.z, 10, 3);
    if (p.dead || Math.abs(p.pos.x - lx) > 2 || Math.abs(p.pos.z - q.z) > 1.6 || p.pos.y > F + 1.6) return;
    const small = p.size < 1;
    p.pos.y = Math.max(p.pos.y, F + 0.6); p.onGround = false; p.clearFall();
    p.vel.y = small ? 17.5 : 8; p.vel.x = small ? -q.high * 4.2 : 0; p.vel.z = 0;
    r.flung = small; if (small) r.thrown++; else r.heavy++;
    run.punch(0, 6);
  }

  /** You grew here: a flap hanging over you flies up. In the box somebody catches it and pulls it shut. */
  pop(x: number, z: number, caught: boolean): { shut: boolean } | null {
    const B = BOX;
    for (const f of this.flaps) {
      if (f.shut) continue;
      const mx = (B.x0 + B.x1) / 2, mz = (B.z0 + B.z1) / 2, out = f.s.dx ? (x - mx) * f.s.dx - (B.x1 - B.x0) / 2 : (z - mz) * f.s.dz - (B.z1 - B.z0) / 2, side = Math.abs(f.s.dx ? z - mz : x - mx);
      if (out < -0.2 || out > 3 || side > 6.8) continue;
      f.up = 1; this.run.sfx('heave', { x, y: F + 4, z, pitch: 2 }); scraps(x, F + 3, z, 12, 3);
      if (caught) { f.shut = true; this.run.sfx('gate', { x, y: F + 5, z, pitch: 4 }); this.run.shake(0.25, 0.12); }
      return { shut: caught };
    }
    return null;
  }

  private set(): void {
    for (const c of this.crates) { const k = c.down ? easeOut(clamp01(c.t / 0.22)) : 0; c.mesh.scale.set(1 + 0.12 * k, 1 - 0.965 * k, 1 + 0.12 * k); c.mesh.rotation.y = c.down ? 0.05 * k * (rnd(c.def.at[0]) > 0.5 ? 1 : -1) : 0; }
    const q = RULER, u = Math.asin(q.up / q.half) * q.high * (1 - 2 * this.ruler.k);
    this.rule.position.set(q.x, F + q.up, q.z); this.rule.rotation.z = u;
    for (const f of this.flaps) { // hanging down outside .. straight up .. folded over the box
      const yaw = Math.atan2(f.s.dx, f.s.dz); f.mesh.rotation.y = yaw; f.mesh.rotation.x = 1.35 - (1.35 + Math.PI) * smooth(f.k);
    }
  }
  update(dt: number): void {
    for (const c of this.crates) c.t += dt;
    const r = this.ruler; r.t += dt;
    // (over the wall you go, whether you push on or not)
    if (r.flung) { const v = this.run.player; if (v.onGround && r.t > 0.2 || r.t > 1.7 || v.dead) r.flung = false; else v.vel.x = -RULER.high * Math.max(5.4, -RULER.high * v.vel.x); }
    if (r.tipped && r.t > 1.6) r.tipped = false;
    r.k += Math.max(-dt * 1.8, Math.min(dt * 9, (r.tipped ? 1 : 0) - r.k));
    for (const f of this.flaps) { f.up = Math.max(0, f.up - dt * 1.3); const to = f.shut ? 1 : f.up > 0.35 ? 0.42 : 0; f.k += Math.max(-dt * 1.2, Math.min(dt * 3.2, to - f.k)); }
    this.set();
  }
  dispose(): void { for (const o of [...this.crates.map((c) => c.mesh), this.rule, this.rubber, ...this.flaps.map((f) => f.mesh)]) { this.run.scene.remove(o); o.geometry.dispose(); } }
}
