// What the clocktower's weapons do after the blow: a blow that lands once more a
// second later, a hand that goes all the way round you, an arrow that comes
// back, a pendulum that swings there and back. Where time can be run back
// (Level.turning) what is still to come lands at once, and harder.

import * as THREE from 'three';
import { M } from '../../engine/gfx/Marks';
import { LIT, P, particles } from '../../engine/gfx/Particles';
import type { Actor, Hit } from '../run/Actors';
import type { Flight } from '../run/Level';
import type { Run } from '../run/Run';

type Dir = { x: number; y: number; z: number };
interface Task { t: number; on: Actor | null; go: (early: boolean) => void }
interface Hand { x: number; y: number; z: number; d: Dir; r: number; t: number; left: number; hit: Set<Actor>; strike: (a: Actor, times: number) => void; mark: number }
interface Arrow extends Flight { on: boolean; back: boolean; far: number; t: number; dmg: number; big: number; hot: boolean; hit: Set<Actor> }
const N = 8, OUT = 30, HOME = 34, ROUND = 0.62;
const V = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), F = new THREE.Vector3(0, 0, 1), W = new THREE.Vector3(), X = new THREE.Matrix4();
/** seconds from one swing of the pendulum to the next, and how nearly it has to be met */
export const BEAT = 0.58, NEAR = 0.15;

export class Again {
  private tasks: Task[] = [];
  private hands: Hand[] = [];
  private arrows: Arrow[] = Array.from({ length: N }, () => ({ on: false, back: false, far: 0, t: 0, dmg: 0, big: 1, hot: false, hit: new Set<Actor>(), x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 0 }));
  private mesh: THREE.InstancedMesh | null = null;
  /** seconds since the pendulum was last swung */
  private since = 9;
  private due = false;
  /** for the tests */
  readonly log = { again: 0, early: 0, round: 0, out: 0, home: 0, beats: 0, best: 0 };
  private row = 0;
  constructor(private run: Run) {}

  // --- a blow that lands again ---------------------------------------------------------------------------

  /** In `secs`, or as soon as time runs back. With `a`: only while they are there. */
  in(secs: number, a: Actor | null, go: (early: boolean) => void): void { if (this.tasks.length < 40) this.tasks.push({ t: secs, on: a, go }); }
  /** The same blow, a second later, wherever they are by then. */
  repeat(a: Actor, dmg: number): void {
    this.in(1, a, (early) => {
      const run = this.run, d = this.from(a);
      if (!run.actors.hit(a, { dmg: dmg * (early ? 1.5 : 1), x: a.pos.x - d.x, z: a.pos.z - d.z, push: 3, lift: 3, heavy: early, breaks: early, stop: 0.04, from: 'world' } as Hit)) return;
      this.log.again++; if (early) this.log.early++;
      run.combat.chain();
      run.level.manner.blow({ a, x: a.pos.x, y: a.my, z: a.pos.z, d, big: early, how: null, first: true, far: run.view.away ? 1.6 : 1, step: 1 });
      run.sfx('hitMetal', { x: a.pos.x, y: a.my, z: a.pos.z, pitch: early ? 2 : 6, vol: 0.7 });
    });
  }
  private from(a: Actor): Dir { const p = this.run.player.pos, x = a.pos.x - p.x, z = a.pos.z - p.z, l = Math.hypot(x, z) || 1; return { x: x / l, y: 0, z: z / l }; }

  // --- the hand that goes round -----------------------------------------------------------------------------

  round(d: Dir, r: number, times: number, strike: (a: Actor, times: number) => void): void { const p = this.run.player; this.hands.push({ x: p.pos.x, y: p.pos.y + p.box.h * 0.55 * p.up, z: p.pos.z, d, r, t: 0, left: times, hit: new Set(), strike, mark: 0 }); }
  /** In the picture's plane where the place is seen from the side, else level round you. */
  private point(h: Hand, u: number): Dir {
    const l = Math.hypot(h.d.x, h.d.z) || 1, x = h.d.x / l, z = h.d.z / l, c = Math.cos(u), s = Math.sin(u);
    return this.flat ? { x: x * c, y: -s, z: z * c } : { x: x * c - z * s, y: 0, z: z * c + x * s };
  }
  private get flat(): boolean { const k = this.run.view.shot?.kind; return k === 'side' || k === 'tower'; }
  private turn(h: Hand, dt: number): boolean {
    const run = this.run, p = run.player, a0 = h.t / ROUND * 6.283;
    h.t += dt * (run.level.turning ? 1.6 : 1); h.x = p.pos.x; h.y = p.pos.y + p.box.h * 0.55; h.z = p.pos.z;
    const a1 = Math.min(6.283, h.t / ROUND * 6.283);
    for (; h.mark <= a1; h.mark += 0.42) { // (its way, drawn piece by piece)
      const q = this.point(h, h.mark), t = this.point(h, h.mark + 1.571), r = h.r * 0.8;
      run.level.manner.marks.add({ kind: M.CUT, x: h.x + q.x * r, y: h.y + q.y * r, z: h.z + q.z * r, dx: t.x, dy: t.y, dz: t.z, w: 2.3, h: 0.55, bend: 0.32, life: 0.26, color: run.level.paper ? 0x23506e : 0xe9c878, a: 0.85, grid: run.level.paper ? 0 : 16, dry: 0.3 });
    }
    for (const a of run.actors.list) {
      if (a.dead || h.hit.has(a)) continue;
      const x = a.pos.x - h.x, y = a.my - h.y, z = a.pos.z - h.z, half = a.kind.box.w / 2;
      if (Math.hypot(x, this.flat ? y : 0, z) > h.r + half || (!this.flat && Math.abs(y) > 2.2)) continue;
      const l = Math.hypot(h.d.x, h.d.z) || 1, on = (x * h.d.x + z * h.d.z) / l, off = this.flat ? -y : (z * h.d.x - x * h.d.z) / l;
      let u = Math.atan2(off, on); if (u < -0.35) u += 6.283;
      if (u > a1 || u < a0 - 0.6) continue;
      h.hit.add(a); this.log.round++; h.strike(a, h.left > 1 ? 1 : 1.15);
    }
    if (h.t < ROUND) return true;
    if (--h.left <= 0) return false;
    h.t = 0; h.mark = 0; h.hit.clear(); run.sfx('sweep', { pitch: 4 });
    return true;
  }

  // --- the arrow that comes back ------------------------------------------------------------------------------

  private make(): THREE.InstancedMesh {
    const g = new THREE.CylinderGeometry(0.045, 0.045, 1.1, 5); g.rotateX(Math.PI / 2);
    const m = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: 0xe9c878, fog: false }), N);
    for (let i = 0; i < N; i++) m.setMatrixAt(i, X.makeScale(0, 0, 0));
    m.frustumCulled = false; this.run.scene.add(m);
    return m;
  }
  loose(x: number, y: number, z: number, d: Dir, far: number, dmg: number, big = 1): void {
    const a = this.arrows.find((q) => !q.on);
    if (!a) return;
    this.mesh ??= this.make();
    Object.assign(a, { on: true, back: false, far, t: 0, dmg, big, hot: false, x, y, z, dx: d.x, dy: d.y, dz: d.z }); a.hit.clear();
    this.log.out++; this.row = 0;
  }
  private fly(a: Arrow, dt: number): void {
    const run = this.run, p = run.player, w = run.world;
    a.t += dt;
    if (!a.back && run.level.turning) { a.back = a.hot = true; a.hit.clear(); }
    const v = (a.back ? HOME : OUT * Math.max(0.25, Math.min(1, a.far / 3))) * dt;
    if (a.back) {
      const x = p.pos.x - a.x, y = p.pos.y + p.box.h * 0.55 - a.y, z = p.pos.z - a.z, l = Math.hypot(x, y, z) || 1;
      if (l < 0.9 || a.t > 4) { a.on = false; this.log.home++; if (l < 0.9) run.sfx('swish', { pitch: 9, vol: 0.4 }); return; }
      a.dx = x / l; a.dy = y / l; a.dz = z / l;
    }
    a.x += a.dx * v; a.y += a.dy * v; a.z += a.dz * v;
    if (!a.back) {
      run.level.along(a); a.far -= v;
      if (a.far <= 0 || w.isSolidAt(Math.floor(a.x + a.dx * 0.5), Math.floor(a.y + a.dy * 0.5), Math.floor(a.z + a.dz * 0.5))) { a.back = true; a.hit.clear(); }
    }
    if (Math.random() < 0.7) particles.add({ kind: run.level.paper ? P.INK : P.PIXEL, x: a.x, y: a.y, z: a.z, vx: 0, vy: 0, vz: 0, life: 0.2, size: 0.05 * a.big, grow: 0.01, r: a.back ? 0.35 : 0.75, g: a.back ? 0.5 : 0.55, b: a.back ? 0.62 : 0.24, a: 0.6, lit: LIT.SELF, outT: 0.15 });
    for (const q of run.actors.list) {
      if (q.dead || a.hit.has(q) || Math.hypot(q.pos.x - a.x, q.pos.z - a.z) > 0.45 * a.big + q.kind.box.w / 2 + v / 2 || a.y < q.pos.y - 0.4 || a.y > q.pos.y + q.kind.box.h + 0.4) continue;
      a.hit.add(q);
      const back = a.back;
      if (!run.actors.hit(q, { dmg: a.dmg * (a.hot ? 1.5 : back ? 1.15 : 1), x: q.pos.x - a.dx, z: q.pos.z - a.dz, push: back ? 6 : 2, lift: back ? 4 : 1.5, heavy: back, breaks: back, stop: 0.03, from: 'world' } as Hit)) continue;
      this.row++; this.log.best = Math.max(this.log.best, this.row); run.combat.chain();
      run.sfx('hit', { x: a.x, y: a.y, z: a.z, pitch: back ? 7 : 4, vol: 0.7 });
      run.level.manner.blow({ a: q, x: a.x, y: a.y, z: a.z, d: { x: a.dx, y: 0, z: a.dz }, big: false, how: null, first: back, far: run.view.away ? 1.5 : 1, step: back ? 1 : 0 });
    }
  }

  // --- the pendulum --------------------------------------------------------------------------------------------------

  /** Is it just passing the middle? */
  get beat(): boolean { return Math.abs(this.since - BEAT) < NEAR; }
  /** It was swung: from here on it counts. */
  swung(met: boolean): void { if (this.beat && met) this.log.beats++; this.since = 0; this.due = true; }

  update(dt: number): void {
    const run = this.run, early = run.level.turning;
    if ((this.since += dt) >= BEAT - NEAR && this.due) { this.due = false; run.sfx('cog', { vol: 0.22, pitch: 9 }); } // (you hear it come)
    for (let i = this.tasks.length - 1; i >= 0; i--) {
      const t = this.tasks[i];
      if (t.on?.dead) { this.tasks.splice(i, 1); continue; }
      if ((t.t -= dt) > 0 && !(early && t.t < 0.92)) continue;
      this.tasks.splice(i, 1); t.go(early);
    }
    for (let i = this.hands.length - 1; i >= 0; i--) if (!this.turn(this.hands[i], dt)) this.hands.splice(i, 1);
    const m = this.mesh;
    if (!m) return;
    let any = false;
    for (let i = 0; i < N; i++) {
      const a = this.arrows[i];
      if (!a.on) continue;
      any = true; this.fly(a, dt);
      m.setMatrixAt(i, a.on ? X.compose(V.set(a.x, a.y, a.z), Q.setFromUnitVectors(F, W.set(a.dx, a.dy, a.dz).normalize()), S.set(a.big * 1.4, a.big * 1.4, a.big)) : X.makeScale(0, 0, 0));
    }
    m.visible = any;
    if (any) m.instanceMatrix.needsUpdate = true;
  }
  clear(): void { this.tasks.length = this.hands.length = 0; this.since = 9; this.due = false; for (let i = 0; i < N; i++) if (this.arrows[i].on) { this.arrows[i].on = false; this.mesh?.setMatrixAt(i, X.makeScale(0, 0, 0)); if (this.mesh) this.mesh.instanceMatrix.needsUpdate = true; } }
  dispose(): void { const m = this.mesh; if (!m) return; m.removeFromParent(); m.geometry.dispose(); (m.material as THREE.Material).dispose(); m.dispose(); }
}
