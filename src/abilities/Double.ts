// The double: you go back in time, and the one you were stays behind. He goes on
// fighting for a few seconds with whatever you had in your hand, and it is him
// they are after, while you are somewhere else, small and out of sight.

import * as THREE from 'three';
import { RemotePlayerTarget, type Entity, type EntityManager } from '../engine/EntityManager';
import { MobModels, type LimbSet } from '../engine/MobModels';
import { damp, reducedMotion } from '../engine/ease';
import { moveEntity, inWater } from '../engine/Physics';
import type { World } from '../engine/World';
import type { Laid } from './Laid';

export const SECS = 7;
const EVERY = 0.7, PACE = 5, LEASH = 11, REACH = 1.5, FADE = 0.45;
const BOX = { w: 0.6, h: 1.8 };
/** your own clothes, seen through brass */
const COAT = ['#b5502a', '#4a3f38', '#3b2616'] as const, BRASS = new THREE.Color(0.97, 0.84, 0.64);
let models: MobModels | null = null;

export interface DoubleHost {
  scene: THREE.Scene; world: World; entities: EntityManager;
  foe(e: Entity): boolean;
  /** his blade meets somebody */
  strike(e: Entity, dx: number, dz: number): void;
  /** he comes, he is hit, he goes */
  dust(x: number, y: number, z: number, n: number): void;
  /** somebody small enough to be you must be able to grow again */
  over(): void;
}

export class Double implements Laid {
  readonly secs = SECS;
  /** what the mobs take for you */
  readonly target = new RemotePlayerTarget(-7, '');
  private root = new THREE.Group();
  private limbs: LimbSet;
  private mats: THREE.MeshLambertMaterial[];
  private t = 0;
  private wait = 0.35;
  private swing = 1;
  private walk = 0;
  private yaw: number;
  private onGround = false;
  private home: { x: number; z: number };

  constructor(private h: DoubleHost, x: number, y: number, z: number, yaw: number, private life = SECS) {
    const b = (models ??= new MobModels()).player(...COAT);
    this.limbs = b.limbs; this.mats = b.mats; this.yaw = yaw;
    for (const m of b.mats) { m.color.multiply(BRASS); m.emissive.setRGB(0.02, 0.013, 0.005); }
    this.root.add(b.mesh); h.scene.add(this.root);
    const p = this.target.pos; p.x = x; p.y = y; p.z = z; this.home = { x, z };
    h.dust(x, y + 0.9, z, 12);
    this.pose(0, 0);
  }

  update(dt: number): boolean {
    this.t += dt;
    const { world: w, entities: ent } = this.h, T = this.target, p = T.pos, v = T.vel;
    if (this.t > this.life) return false;
    if (T.hit) { T.hit = null; this.h.dust(p.x, p.y + 1, p.z, 4); }
    // the nearest of them, not too far from where you left him
    let foe: Entity | null = null, near = 9;
    for (const e of ent.entities) {
      if (!this.h.foe(e) || Math.abs(e.pos.y - p.y) > 3 || Math.hypot(e.pos.x - this.home.x, e.pos.z - this.home.z) > LEASH) continue;
      const d = Math.hypot(e.pos.x - p.x, e.pos.z - p.z);
      if (d < near) { near = d; foe = e; }
    }
    let wx = 0, wz = 0;
    if (foe) {
      const dx = foe.pos.x - p.x, dz = foe.pos.z - p.z, l = near || 1, to = Math.atan2(-dx, -dz);
      this.yaw += Math.atan2(Math.sin(to - this.yaw), Math.cos(to - this.yaw)) * Math.min(1, dt * 12);
      const gap = near - foe.box.w / 2;
      if (gap > REACH * 0.8) { wx = dx / l; wz = dz / l; }
      if ((this.wait -= dt) <= 0 && gap < REACH && Math.abs(foe.pos.y - p.y) < 2) { this.wait = EVERY; this.swing = 0; this.h.strike(foe, dx, dz); }
    } else this.wait = Math.max(this.wait, 0.2);
    const k = Math.min(1, dt * 11), swims = inWater(w, p, BOX);
    v.x += (wx * PACE - v.x) * k; v.z += (wz * PACE - v.z) * k;
    v.y = swims ? damp(v.y, 2, 4, dt) : Math.max(-40, v.y - 32 * dt);
    const r = moveEntity(w, p, v, dt, BOX, false, this.onGround);
    this.onGround = r.onGround;
    if ((r.hitX || r.hitZ) && r.onGround && (wx || wz)) v.y = 8.9;
    this.pose(dt, Math.hypot(v.x, v.z));
    return true;
  }

  private pose(dt: number, speed: number): void {
    const p = this.target.pos, { legs, arms = [], head } = this.limbs;
    this.target.yaw = this.yaw;
    this.root.position.set(p.x, p.y, p.z); this.root.rotation.y = this.yaw;
    this.walk += dt * Math.min(speed, 8) * 2.2; this.swing = Math.min(1, this.swing + dt / 0.3);
    const s = Math.sin(this.walk) * Math.min(0.9, speed * 0.2), chop = Math.sin(Math.sqrt(this.swing) * Math.PI);
    if (legs[0]) legs[0].rotation.x = s; if (legs[1]) legs[1].rotation.x = -s;
    if (arms[0]) arms[0].rotation.x = -s * 0.8;
    if (arms[1]) { arms[1].rotation.x = s * 0.8 + chop * 1.7 + 0.2; arms[1].rotation.z = chop * 0.3; }
    if (head) head.rotation.x = 0.05 * Math.sin(this.t * 2);
    // he comes in and goes out like a breath on glass
    const a = reducedMotion() ? 1 : Math.min(1, this.t / 0.18, Math.max(0, (this.life - this.t) / FADE)), thin = a < 1;
    for (const m of this.mats) { if (m.transparent !== thin) { m.transparent = thin; m.needsUpdate = true; } m.opacity = a; }
  }

  stop(): void {
    const p = this.target.pos;
    this.h.dust(p.x, p.y + 0.9, p.z, 14);
    this.root.removeFromParent();
    this.root.traverse((o) => { const g = (o as THREE.Mesh).geometry; if (g && !g.userData.shared) g.dispose(); });
    for (const m of this.mats) m.dispose();
    this.h.over();
  }
}
