// A practice figure: a post with a sack of straw on it. It takes every blow and
// every move like somebody who is against you, but it never strikes back, never
// falls and goes back to its place by itself. Nobody else in a shared world sees it.

import * as THREE from 'three';
import type { Entity, EntityManager } from '../engine/EntityManager';
import { damp } from '../engine/ease';
import { particles } from '../engine/gfx/Particles';
import { moveEntity } from '../engine/Physics';
import type { World } from '../engine/World';

const SACK = 0xc9a865, SACK_LO = 0xa9854a, WOOD = 0x6b4c30, ROPE = 0x7a5a36, FACE = 0x4a3524;
/** x, y, z of the middle, width, height, depth, colour */
const PARTS: [number, number, number, number, number, number, number][] = [
  [0, 0.4, 0, 0.14, 0.8, 0.14, WOOD], [0, 1.18, 0, 1.15, 0.12, 0.12, WOOD],
  [0, 1.0, 0, 0.5, 0.62, 0.34, SACK], [0, 0.74, 0, 0.54, 0.08, 0.38, ROPE], [0.5, 1.18, 0, 0.18, 0.2, 0.2, SACK_LO], [-0.5, 1.18, 0, 0.18, 0.2, 0.2, SACK_LO],
  [0, 1.56, 0, 0.42, 0.42, 0.42, SACK], [0, 1.34, 0, 0.34, 0.06, 0.34, ROPE], [-0.1, 1.6, -0.215, 0.07, 0.07, 0.02, FACE], [0.1, 1.6, -0.215, 0.07, 0.07, 0.02, FACE], [0, 1.47, -0.215, 0.2, 0.05, 0.02, FACE],
  [0, 1.8, 0, 0.56, 0.06, 0.56, SACK_LO], [0, 1.88, 0, 0.32, 0.12, 0.32, SACK_LO],
];
let boxes: Map<number, THREE.BufferGeometry> | null = null;
/** all parts of one colour in one piece, shared by all of them */
function shapes(): Map<number, THREE.BufferGeometry> {
  if (boxes) return boxes;
  boxes = new Map();
  for (const col of new Set(PARTS.map((q) => q[6]))) {
    const pos: number[] = [], nor: number[] = [], idx: number[] = [];
    for (const [x, y, z, w, h, d, c] of PARTS) {
      if (c !== col) continue;
      const b = new THREE.BoxGeometry(w, h, d), n = pos.length / 3, p = b.getAttribute('position'), q = b.getAttribute('normal');
      for (let i = 0; i < p.count; i++) { pos.push(p.getX(i) + x, p.getY(i) + y, p.getZ(i) + z); nor.push(q.getX(i), q.getY(i), q.getZ(i)); }
      for (let i = 0; i < b.index!.count; i++) idx.push(b.index!.getX(i) + n);
      b.dispose();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
    g.userData.shared = true;
    boxes.set(col, g);
  }
  return boxes;
}

export class Straw {
  readonly e: Entity;
  /** drawn up to this height (the shadow's ink), or small (its other ink): only for the show */
  float = 0;
  tiny = false;
  /** blows taken */
  hits = 0;
  private tilt = 0; private spin = 0; private ax = 0; private az = 1;
  private away = 0;
  private size = 1;

  constructor(ent: EntityManager, private world: World, readonly home: { x: number; y: number; z: number }, private yaw: number) {
    const e = this.e = ent.spawnMob('zombie', home.x, home.y, home.z, 0);
    for (const c of [...e.mesh.children]) if (c !== e.shadow) c.removeFromParent();
    e.limbs = null; e.materials = [];
    for (const [col, g] of shapes()) { const mat = new THREE.MeshLambertMaterial({ color: col }); e.materials.push(mat); e.mesh.add(new THREE.Mesh(g, mat)); }
    e.nid = null; e.netSilent = true; e.kept = true; e.hp = 20; e.straw = this; e.yaw = e.visYaw = yaw;
    e.mesh.rotation.y = yaw;
    this.dust();
  }
  private dust(): void { const p = this.e.pos; particles.chips(p.x, p.y + 0.8, p.z, 8, SACK, 1.8); }

  /** In place of everything a mob does. */
  update(dt: number): void {
    const e = this.e, p = e.pos, v = e.vel, h = this.home;
    if (this.float > 0) { v.y = Math.max(-6, Math.min(9, (h.y + this.float - p.y) * 5)); v.x *= Math.exp(-4 * dt); v.z *= Math.exp(-4 * dt); } else v.y = Math.max(-40, v.y - 28 * dt);
    const drag = Math.exp(-(e.onGround ? 9 : 0.6) * dt); v.x *= drag; v.z *= drag;
    const r = moveEntity(this.world, p, v, dt, e.box);
    e.onGround = r.onGround;
    // it swings on its post and comes to rest
    this.spin += (-this.tilt * 90 - this.spin * 5) * dt; this.tilt += this.spin * dt;
    const far = Math.hypot(p.x - h.x, p.z - h.z) > 0.7 || p.y < h.y - 3;
    this.away = far && (e.onGround || p.y < h.y - 3) ? this.away + dt : 0;
    if (this.away > 2.2) { this.dust(); p.x = h.x; p.y = h.y; p.z = h.z; v.x = v.y = v.z = 0; this.away = 0; this.dust(); }
    if (this.tiny || this.size < 0.999) { this.size = damp(this.size, this.tiny ? 0.32 : 1, 14, dt); if (!this.tiny && this.size > 0.98) this.size = 1; e.mesh.scale.setScalar(this.size); }
    e.mesh.position.set(p.x, p.y, p.z);
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw), lx = this.ax * c - this.az * s, lz = this.ax * s + this.az * c;
    e.mesh.rotation.set(lz * this.tilt, this.yaw, -lx * this.tilt);
    const f = e.hurtFlash > 0 ? 0.22 : 0;
    for (const q of e.materials) (q as THREE.MeshLambertMaterial).emissive.setRGB(f, f * 0.75, f * 0.4);
  }
  /** In place of being hurt. */
  hit(dmg: number, kx: number, kz: number): void {
    const e = this.e, l = Math.hypot(kx, kz) || 1;
    this.hits++; e.hp = 20; e.hurtFlash = 0.22;
    this.ax = kx / l; this.az = kz / l; this.spin = Math.min(9, 3 + dmg * 0.4);
    e.vel.x += kx / l * 2.6; e.vel.z += kz / l * 2.6; e.vel.y = Math.max(e.vel.y, 2.6);
    particles.chips(e.pos.x, e.pos.y + e.box.h * 0.6, e.pos.z, 7, SACK, 2.6, kx / l, kz / l);
  }
  /** For the show: tossed. */
  toss(x: number, y: number, z: number): void { const v = this.e.vel; v.x = x; v.y = y; v.z = z; this.spin = 5; this.ax = x || 0.1; this.az = z; const l = Math.hypot(this.ax, this.az); this.ax /= l; this.az /= l; }
  gone(): void { this.dust(); this.e.dead = true; this.e.netSilent = true; }
}
