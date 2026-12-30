// After the ink scroll: in the rain a few cranes of folded paper fly over, ink
// running off their wings. The first of them comes down somewhere near and is
// a pool of ink; the Brushstroke over it brings up what was in the picture.

import * as THREE from 'three';
import type { AudioEngine } from '../engine/Audio';
import { CY } from '../engine/Chunk';
import { disposeGroup } from '../engine/EntityManager';
import { P, particles } from '../engine/gfx/Particles';
import { Kit, bake, instantiate, type Built3, type Template } from '../engine/mobs/rig';
import type { World } from '../engine/World';
import { craneModel } from '../rifts/ink/foeModels';
import { Decal, groundAt, pool } from './decals';
import { craneCall, panOf } from './sounds';

export interface CraneHost {
  scene: THREE.Scene; world: World; audio: AudioEngine;
  /** the player's feet, and which way they look */
  eye(): { x: number; y: number; z: number; yaw: number };
  /** is it night? */
  dark(): boolean;
  /** the leader came down and left its ink */
  landed(x: number, y: number, z: number): void;
}
interface Bird { b: Built3; x: number; y: number; z: number; yaw: number; off: [number, number, number]; beat: number }
const { sin, cos, atan2, hypot, PI, max, min, abs } = Math;
/** how fast they go, how far ahead of you the first one gets before it circles */
const SPEED = 6.6, WAITS = 34, LOST = 130;
const SCALE = 2.6;
/** how long a pool stays when nobody comes */
export const STAYS = 150;

let model: Template | null = null;

/** A flat dry spot nobody has touched, open to the sky. (`near`: before a gate, on its paving too, under whatever trees.) */
export function landing(world: World, x: number, z: number, y: number, near = false): { x: number; y: number; z: number } | null {
  const h = near ? groundAt(world, x, z, y, 3, 5, true) : groundAt(world, x, z, y, 40, 40);
  if (h === null || world.touched(Math.floor(x), Math.floor(z), 4) || (!near && world.skyLight(Math.floor(x), h, Math.floor(z)) < 1)) return null;
  for (const [dx, dz] of near ? [[-1, 0], [1, 0], [0, -1], [0, 1]] : [[-2, 0], [2, 0], [0, -2], [0, 2], [-1.6, -1.6], [1.6, 1.6], [1.6, -1.6], [-1.6, 1.6]]) if (groundAt(world, x + dx, z + dz, h, 2, 3, near) !== h) return null;
  return { x, y: h, z };
}

/** What a column ends in, trees and all (over land that isn't there: high up). */
const top = (w: World, x: number, z: number): number => w.getChunk(x >> 4, z >> 4)?.heightmap[(z & 15) * 16 + (x & 15)] ?? CY / 2;

export class Cranes {
  private birds: Bird[] = [];
  private to: { x: number; y: number; z: number } | null = null;
  private down = 0;
  private wait = 0;
  private turn = 1;
  private say = 0;
  /** seconds until the next ones may come */
  rest = 12;
  puddle: { x: number; y: number; z: number; t: number; d: Decal } | null = null;
  constructor(private h: CraneHost) {}

  get flying(): boolean { return this.birds.length > 0; }
  /** where the first one is (for a test) */
  get at(): { x: number; y: number; z: number } | null { const b = this.birds[0]; return b ? { x: b.x, y: b.y, z: b.z } : null; }
  get goal(): { x: number; y: number; z: number } | null { return this.to; }

  /** Send them over, if there is somewhere to come down. `near`: closer by (the first time). */
  send(near = false): boolean {
    const e = this.h.eye(), w = this.h.world;
    let to: { x: number; y: number; z: number } | null = null;
    for (let i = 0; i < (near ? 60 : 14) && !to; i++) {
      const a = near ? e.yaw + (Math.random() - 0.5) * (0.6 + i * 0.04) : Math.random() * 2 * PI, d = near ? 8 + Math.random() * 7 : 44 + Math.random() * 40;
      to = landing(w, Math.floor(e.x - sin(a) * d) + 0.5, Math.floor(e.z - cos(a) * d) + 0.5, e.y, near);
    }
    if (!to) return false;
    this.clear();
    this.to = to; this.down = 0; this.wait = 0; this.turn = Math.random() < 0.5 ? 1 : -1; this.say = 0.4;
    if (!model) { const k = new Kit(); craneModel(k, 0); model = bake(k); }
    // they come from behind you and pass overhead on the way there
    const a = atan2(-(to.x - e.x), -(to.z - e.z)), back = near ? 16 : 46;
    for (let i = 0; i < 3; i++) {
      const b = instantiate(model);
      b.group.scale.setScalar(SCALE * (i ? 0.85 : 1));
      const o: [number, number, number] = i === 0 ? [0, 0, 0] : [(i === 1 ? -1 : 1) * 4.4, 1.2 + i * 0.5, 4.2 + i];
      this.birds.push({ b, x: e.x + sin(a) * back, y: e.y + (near ? 14 : 17), z: e.z + cos(a) * back, yaw: a, off: o, beat: i * 1.3 });
      this.h.scene.add(b.group);
    }
    return true;
  }

  /** `rain` 0..1 over the main world, `open` = the player is under the sky. */
  update(dt: number, rain: number, open: boolean): void {
    if (this.puddle) this.dry(dt);
    if (!this.birds.length) {
      if (rain < 0.5 || !open || this.puddle) { if (this.rest < 6) this.rest = 6; return; }
      if ((this.rest -= dt) <= 0) this.rest = this.send() ? 70 + Math.random() * 60 : 5;
      return;
    }
    this.fly(dt);
  }

  private fly(dt: number): void {
    const l = this.birds[0], to = this.to!, e = this.h.eye(), d = hypot(to.x - l.x, to.z - l.z), you = hypot(e.x - l.x, e.z - l.z);
    if (you > LOST) { this.clear(); return; }
    if ((this.say -= dt) <= 0) { this.say = 4 + Math.random() * 5; craneCall(this.h.audio, 0.5 * max(0, 1 - you / 60), panOf(e, e.yaw, l.x, l.z)); }
    if (this.down > 0) { this.melt(dt, l, to); }
    else {
      // straight for the spot; too far ahead of you it circles until you come
      const circles = d > 14 && you > WAITS && hypot(to.x - e.x, to.z - e.z) > d;
      this.wait = circles ? this.wait + dt : 0;
      const aim = circles ? l.yaw + this.turn * 0.9 : atan2(-(to.x - l.x), -(to.z - l.z)), by = atan2(sin(aim - l.yaw), cos(aim - l.yaw));
      l.yaw += max(-1.5 * dt, min(1.5 * dt, by));
      const slow = d < 9 && !circles ? 0.35 + 0.65 * d / 9 : 1, v = SPEED * slow * (d < 9 && abs(by) > 0.7 ? 0.4 : 1);
      l.x -= sin(l.yaw) * v * dt; l.z -= cos(l.yaw) * v * dt;
      const ground = top(this.h.world, Math.floor(l.x), Math.floor(l.z)), high = d > 26 || circles ? max(ground + 9, to.y + 15) : to.y + 15 * (d / 26) ** 1.4;
      l.y += max(-6 * dt, min(4 * dt, high - l.y));
      if (this.wait > 40) { this.clear(); return; } // (you went another way)
      if (d < 0.7 && l.y - to.y < 0.6) { this.down = 0.001; l.x = to.x; l.z = to.z; l.y = to.y; }
    }
    for (let i = 0; i < this.birds.length; i++) {
      const b = this.birds[i], J = b.b.joints;
      if (i > 0) {
        if (this.down > 0 || d < 16) { b.y += 5 * dt; b.x -= sin(b.yaw) * SPEED * dt; b.z -= cos(b.yaw) * SPEED * dt; if (b.y > to.y + 60) { this.drop(i--); continue; } } // the others fly on
        else {
          const s = sin(l.yaw), c = cos(l.yaw), k = min(1, dt * 1.6), x = l.x + c * b.off[0] + s * b.off[2], z = l.z - s * b.off[0] + c * b.off[2];
          b.x += (x - b.x) * k; b.z += (z - b.z) * k; b.y += (l.y + b.off[1] - b.y) * k; b.yaw += atan2(sin(l.yaw - b.yaw), cos(l.yaw - b.yaw)) * k;
        }
      }
      b.beat += dt * (i === 0 && d < 12 ? 9 : 5.2);
      const stands = i === 0 && this.down > 0, f = stands ? -1.15 : sin(b.beat) * 0.55 + 0.12, tip = stands ? -0.7 : sin(b.beat - 0.9) * 0.5;
      J.wingL.rotation.z = -f; J.wingR.rotation.z = f; J.tipL.rotation.z = -tip; J.tipR.rotation.z = tip;
      J.neck.rotation.x = stands ? 0.4 * min(1, this.down) : -0.75; J.body.rotation.x = stands ? 0 : 0.06 * sin(b.beat);
      b.b.group.position.set(b.x, b.y, b.z);
      b.b.group.rotation.y = b.yaw;
      if (!stands && Math.random() < dt * 9 && particles.room(0.7)) particles.add({ kind: P.DOT, x: b.x + (Math.random() - 0.5) * 3, y: b.y + 0.7, z: b.z + (Math.random() - 0.5) * 3, vx: 0, vy: -1, vz: 0, life: 2.4, size: 0.1 + Math.random() * 0.1, r: 0.012, g: 0.014, b: 0.024, a: 0.85, grav: 7, hit: 1 });
    }
  }

  /** It stands a moment, looks round, and runs into the grass. */
  private melt(dt: number, l: Bird, to: { x: number; y: number; z: number }): void {
    const was = this.down;
    this.down += dt;
    if (was < 1 && this.down >= 1) {
      const d = new Decal();
      pool(d, this.h.world, to.x, to.y, to.z);
      d.show(this.h.scene);
      this.puddle = { ...to, t: STAYS, d };
      this.h.audio.play('splash', 0.35);
    }
    const k = max(0, 1 - max(0, this.down - 1) / 1.1);
    l.b.group.scale.set(SCALE * (1 + (1 - k) * 0.5), max(0.01, SCALE * k), SCALE * (1 + (1 - k) * 0.5));
    if (this.down > 1 && particles.room(0.7) && Math.random() < dt * 40) particles.add({ kind: P.DOT, x: l.x + (Math.random() - 0.5) * 1.6, y: l.y + k * 1.6, z: l.z + (Math.random() - 0.5) * 1.6, vx: 0, vy: 0.4, vz: 0, life: 0.5, size: 0.16, r: 0.012, g: 0.014, b: 0.024, a: 0.9, grav: 9 });
    if (this.down > 2.1) { this.drop(0); this.h.landed(to.x, to.y, to.z); if (this.birds.length) while (this.birds.length) this.drop(0); }
  }

  private dry(dt: number): void {
    const q = this.puddle!, e = this.h.eye();
    q.t -= dt;
    q.d.k = min(1, q.t / 4);
    q.d.update(dt);
    if (q.t <= 0 || hypot(q.x - e.x, q.z - e.z) > LOST) { q.d.dispose(); this.puddle = null; return; }
    // bubbles, and at night a thread of light so that it can be found
    if (Math.random() < dt * 5 && particles.room(0.6)) particles.add({ kind: P.DOT, x: q.x + (Math.random() - 0.5) * 3, y: q.y + 0.05, z: q.z + (Math.random() - 0.5) * 3, vx: 0, vy: 0.7 + Math.random() * 0.9, vz: 0, life: 0.9, size: 0.09, grow: 0.02, r: 0.02, g: 0.024, b: 0.04, a: 0.85, outT: 0.4, ...(this.h.dark() ? { r: 0.55, g: 0.75, b: 1, add: 0.7 } : {}) });
  }
  /** The brush goes over it: gone, and what was in it is out. */
  open(): { x: number; y: number; z: number } | null {
    const q = this.puddle;
    if (!q) return null;
    q.t = min(q.t, 0.8);
    for (let i = 0, n = particles.amount(46); i < n; i++) { // the ink stands up in one long stroke
      const u = i / n, a = u * 14;
      particles.add({ kind: P.DOT, x: q.x + cos(a) * (1.8 - u * 1.3), y: q.y + 0.1 + u * 0.4, z: q.z + sin(a) * (1.8 - u * 1.3), vx: -cos(a) * 1.2, vy: 3 + u * 7, vz: -sin(a) * 1.2, life: 0.8 + u * 0.5, size: 0.24 - u * 0.1, r: 0.012, g: 0.014, b: 0.024, a: 0.95, grav: 10, drag: 0.4, outT: 0.2 });
    }
    return { x: q.x, y: q.y, z: q.z };
  }
  private drop(i: number): void { const b = this.birds.splice(i, 1)[0]; b.b.group.removeFromParent(); disposeGroup(b.b.group); for (const m of b.b.mats) m.dispose(); }
  private clear(): void { while (this.birds.length) this.drop(0); this.to = null; }
  dispose(): void { this.clear(); this.puddle?.d.dispose(); this.puddle = null; }
}
