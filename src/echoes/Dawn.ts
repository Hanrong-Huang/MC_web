// After the giant's room: at first light the mist lies low round a teacup and
// footprints as long as a cart lead up to it. Behind the little door in its
// foot lives a family of flufflings; whoever is small enough to go in gets
// something from them once a day, and something better for a coat button.

import * as THREE from 'three';
import type { AudioEngine } from '../engine/Audio';
import { disposeGroup } from '../engine/EntityManager';
import { P, particles } from '../engine/gfx/Particles';
import { Kit, bake, instantiate, type Built3, type Template } from '../engine/mobs/rig';
import { hash2 } from '../engine/Noise';
import type { World } from '../engine/World';
import { fluff } from '../engine/pets/fluffModel';
import { DX, DZ } from '../rifts/places';
import { cupDir } from './cups';
import { Decal, groundAt, print } from './decals';
import type { Spot } from './plan';
import { panOf, tread } from './sounds';

const { sin, cos, atan2, hypot, min, max, abs, PI } = Math;

/** 0..1: how much of the dawn is on (0.96 to 0.06 round sunrise) */
export const dawn = (t: number): number => { const d = t > 0.5 ? t - 1 : t; return max(0, min(1, (d + 0.045) / 0.012, (0.06 - d) / 0.015)); };

/** Where the feet came down on the way to a cup: the last one beside it. */
export function steps(world: World, s: Spot, day: number): { x: number; y: number; z: number; yaw: number; left: boolean }[] {
  for (let i = 0; i < 6; i++) { // (a way over open ground)
    const a = (hash2(day, s.x, s.z) + i / 6) * 2 * PI, dx = -sin(a), dz = -cos(a), out: ReturnType<typeof steps> = [];
    for (let k = 5; k >= 0; k--) {
      const back = 11 + k * 11, side = k % 2 ? 3 : -3, x = s.x + 0.5 - dx * back - dz * side, z = s.z + 0.5 - dz * back + dx * side, y = groundAt(world, x, z, out[out.length - 1]?.y ?? s.y, 10, 12);
      if (y !== null) out.push({ x, y, z, yaw: a, left: k % 2 === 0 });
    }
    if (out.length >= 4) return out;
  }
  return [];
}

export class Prints {
  readonly d = new Decal();
  private feet: { x: number; y: number; z: number; t: number }[] = [];
  private t = 0;
  /** `walk`: they come down one after another, `gap` seconds apart */
  constructor(scene: THREE.Scene, world: World, readonly s: Spot, day: number, private walk = false, gap = 0.85) {
    let n = 0;
    for (const f of steps(world, s, day)) if (print(this.d, world, f.x, f.y, f.z, f.yaw, f.left, walk ? n * gap : -1)) this.feet.push({ x: f.x, y: f.y, z: f.z, t: n++ * gap });
    this.d.show(scene);
  }
  get count(): number { return this.feet.length; }
  /** where the first of them is, to look that way */
  get from(): { x: number; y: number; z: number } | null { return this.feet[0] ?? null; }
  update(dt: number, k: number, audio: AudioEngine, eye: { x: number; z: number; yaw: number }): void {
    this.d.k = k;
    this.d.update(dt);
    if (!this.walk) return;
    for (const f of this.feet) if (this.t <= f.t && this.t + dt > f.t) {
      const d = hypot(f.x - eye.x, f.z - eye.z);
      tread(audio, 0.8 * max(0.1, 1 - d / 90), panOf(eye, eye.yaw, f.x, f.z));
      for (let i = 0, n = particles.amount(26); i < n; i++) { const u = i / n * 2 * PI; particles.add({ kind: P.PUFF, x: f.x + cos(u) * 2, y: f.y + 0.2, z: f.z + sin(u) * 2, vx: cos(u) * 4, vy: 0.7, vz: sin(u) * 4, life: 1.1, size: 0.7, grow: 1.6, r: 0.62, g: 0.58, b: 0.5, a: 0.4, drag: 3, outT: 0.7 }); }
    }
    this.t += dt;
  }
  dispose(): void { this.d.dispose(); }
}

/** Mist low over the grass round a place. */
export function mist(dt: number, x: number, y: number, z: number, reach: number, k: number): void {
  if (Math.random() > dt * 9 * k || !particles.room(0.5)) return;
  const a = Math.random() * 2 * PI, d = Math.sqrt(Math.random()) * reach;
  particles.add({ kind: P.PUFF, x: x + cos(a) * d, y: y + 0.3 + Math.random() * 0.8, z: z + sin(a) * d, vx: 0.25, vy: 0.02, vz: 0.12, life: 6 + Math.random() * 3, size: 3, grow: 4.4, r: 0.86, g: 0.88, b: 0.92, a: 0.16 * k, inT: 2, outT: 2.5 });
}

// --- the family ----------------------------------------------------------------------------

let model: Template | null = null;
/** size, and where each one likes to be: across and to the front, from the middle */
const FAMILY: readonly [number, number, number][] = [[0.36, -0.55, 0.35], [0.34, 0.35, 0.95], [0.21, -0.1, -0.35], [0.19, -0.95, 1.0]];

export class Family {
  private who: { b: Built3; u: number; v: number; tu: number; tv: number; yaw: number; hop: number; wait: number; home: [number, number] }[] = [];
  private t = 0;
  private dir: number;
  constructor(scene: THREE.Scene, world: World, readonly s: Spot) {
    if (!model) { const k = new Kit(); fluff(k, 0); model = bake(k); }
    this.dir = cupDir(world.generator, s);
    for (const [size, u, v] of FAMILY) {
      const b = instantiate(model);
      b.group.scale.setScalar(size);
      scene.add(b.group);
      this.who.push({ b, u, v, tu: u, tv: v, yaw: 0, hop: Math.random(), wait: Math.random() * 3, home: [u, v] });
    }
  }
  /** Is somebody in the room (small enough to be)? */
  inside(p: { x: number; y: number; z: number }): boolean { return abs(p.x - this.s.x - 0.5) < 1.5 && abs(p.z - this.s.z - 0.5) < 1.5 && abs(p.y - this.s.y) < 0.9; }
  /** the middle of the room, a little up */
  get middle(): { x: number; y: number; z: number } { return { x: this.s.x + 0.5, y: this.s.y + 0.4, z: this.s.z + 0.5 }; }

  update(dt: number, p: { x: number; y: number; z: number }, small: boolean): void {
    this.t += dt;
    const d = this.dir, cx = this.s.x + 0.5, cz = this.s.z + 0.5, ox = p.x - cx, oz = p.z - cz, pu = ox * DZ[d] - oz * DX[d], pv = ox * DX[d] + oz * DZ[d], near = hypot(ox, oz) < 5, guest = small && near;
    for (const w of this.who) {
      if ((w.wait -= dt) <= 0) {
        w.wait = 1.4 + Math.random() * 3.4;
        // the big ones outside send them to the back wall; a small guest brings them out
        const back = near && !small;
        w.tu = max(-1.15, min(0.6, w.home[0] + (Math.random() - 0.5) * 0.7));
        w.tv = max(-0.3, min(1.2, back ? -0.2 + Math.random() * 0.2 : w.home[1] + (Math.random() - 0.5) * 0.6));
      }
      const du = w.tu - w.u, dv = w.tv - w.v, far = hypot(du, dv), go = far > 0.04 ? 1 : 0;
      if (go) { const v = min(far, 0.75 * dt); w.u += du / far * v; w.v += dv / far * v; w.hop += dt * 3.2; } else w.hop = Math.ceil(w.hop);
      const lu = go ? du : near ? pu - w.u : sin(this.t * 0.3 + w.home[0] * 9), lv = go ? dv : near ? pv - w.v : 1;
      const wx = DX[d] * lv + DZ[d] * lu, wz = DZ[d] * lv - DX[d] * lu, want = atan2(-wx, -wz);
      w.yaw += atan2(sin(want - w.yaw), cos(want - w.yaw)) * min(1, dt * 7);
      const up = abs(sin(w.hop * PI)) * 0.12 + (guest && !go ? abs(sin(this.t * 7 + w.home[0] * 5)) * 0.05 : 0), breath = 1 + sin(this.t * 2.6 + w.home[1] * 4) * 0.03, g = w.b.group, J = w.b.joints;
      g.position.set(cx + DX[d] * w.v + DZ[d] * w.u, this.s.y + up, cz + DZ[d] * w.v - DX[d] * w.u);
      g.rotation.y = w.yaw;
      J.body.scale.set(breath, 2 - breath, breath);
      J.tuft.rotation.set(sin(this.t * 3.1) * 0.12, 0, sin(this.t * 2.3) * 0.14);
    }
  }
  dispose(): void { for (const w of this.who) { w.b.group.removeFromParent(); disposeGroup(w.b.group); for (const m of w.b.mats) m.dispose(); } this.who.length = 0; }
}
