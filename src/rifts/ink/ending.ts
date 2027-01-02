// After the last stroke: the dragon is a carp again, the one you know. It leaps out of the light,
// swims round you once and then keeps to the door of light, which opens in
// front of you and never lets you walk away from it: go too far, and it is
// ahead of you again.

import * as THREE from 'three';
import type { Entity } from '../../engine/EntityManager';
import { carpPose } from '../../engine/pets/carpModel';
import { koi } from './koiModel';
import { clamp01, damp, easeOut, smooth, turnTo } from '../../engine/ease';
import { LIT, P, particles } from '../../engine/gfx/Particles';
import { Actor, type Kind } from '../run/Actors';
import type { Run } from '../run/Run';
import { WALK, wx } from './scroll';

const KOI: Kind = { id: 'ink:koi', hp: 1, box: { w: 0.6, h: 0.6 }, weight: 0, speed: 0, flies: true, model: koi, burst: 0x9fb4c8, think: () => { /* led by the ending */ }, pose: () => { /* below */ } };
/** the door stands here first: at the water, where the dragon lay */
const DOOR = 13.2;
/** further from it than this, or with your back to it for so long, and it comes along */
const FAR = 13, BACK = 5;

export class Ending {
  readonly at = new THREE.Vector3(wx(DOOR), 48, WALK);
  private door: THREE.Mesh;
  private open = 0;
  private lost = 0;
  private moving = false;
  private t = 0;
  private koi: Actor | null = null;
  private body = { age: 0, variant: 0, vel: { x: 0, y: 0, z: 0 }, swingT: 0 };
  private mood = { beat: 0, seed: 1.7, act: '', pitch: 0, roll: 0, voice: 0 };
  private from = new THREE.Vector3();

  constructor(private run: Run) {
    const mt = new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 }, uK: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec2 vP; uniform float uT, uK;
void main() { float x = abs(vP.x + 0.07 * sin(vP.y * 2.6 + uT * 2.0)) / max(uK, 0.02), a = exp(-x * x * 3.2) + 0.55 * exp(-x * 1.5); a *= smoothstep(3.4, 2.2, abs(vP.y)); vec3 c = mix(vec3(0.85, 0.2, 0.06), vec3(1.0, 0.95, 0.82), exp(-x * x * 9.0)); gl_FragColor = vec4(c, min(1.0, a)); }` });
    this.door = new THREE.Mesh(new THREE.PlaneGeometry(6, 7), mt);
    this.door.renderOrder = 4;
    this.place();
    run.scene.add(this.door);
  }
  private place(): void { this.door.position.set(this.at.x, this.at.y + 3, this.at.z); }

  /** It comes out of the orb's light at (x, y, z). */
  leap(x: number, y: number, z: number): void {
    if (this.koi) return;
    this.koi = new Actor(KOI, x, y, z, 1);
    this.koi.group.scale.setScalar(0.92);
    this.run.scene.add(this.koi.group);
    this.from.set(x, y, z); this.t = 0;
    this.run.sfx('splash', { x, y, z });
    for (let i = 0, n = particles.amount(46); i < n; i++) { const a = Math.random() * 6.28, s = 2 + Math.random() * 4; particles.add({ kind: P.INK, x, y, z, vx: Math.cos(a) * s, vy: 3 + Math.random() * 4, vz: Math.sin(a) * s, life: 0.8 + Math.random() * 0.4, size: 0.112, grow: 0.031, r: 0.03, g: 0.22, b: 0.26, a: 0.9, grav: 9, lit: LIT.SELF, outT: 0.4 }); }
  }

  update(dt: number): void {
    const p = this.run.player, m = this.door.material as THREE.ShaderMaterial;
    this.t += dt;
    // it opens, and closes to open again nearer to you
    const dx = this.at.x - p.pos.x, dz = this.at.z - p.pos.z, d = Math.hypot(dx, dz, (this.at.y - p.pos.y) * 0.5);
    const seen = (-Math.sin(p.yaw) * dx - Math.cos(p.yaw) * dz) / (Math.hypot(dx, dz) || 1) > 0.25;
    this.lost = d > FAR || !seen ? this.lost + dt * (d > FAR ? 3 : 1) : 0;
    if (this.lost > BACK) { this.moving = true; this.lost = 0; }
    this.open = this.moving ? Math.max(0, this.open - dt * 3) : Math.min(1, this.open + dt / 0.7);
    if (this.moving && this.open <= 0) { this.moving = false; this.ahead(); }
    m.uniforms.uT.value += dt; m.uniforms.uK.value = easeOut(this.open) * (1 + 0.06 * Math.sin(this.t * 2.2));
    this.door.scale.y = 0.25 + 0.75 * easeOut(this.open);
    this.door.rotation.y = Math.atan2(p.pos.x - this.at.x, p.pos.z - this.at.z);
    // its light lies on the ground, and small ones are drawn in from around you
    if (Math.random() < dt * 26) { const a = Math.random() * 6.28, r = 1 + Math.random() * 5, T = 0.9 + Math.random() * 0.5, x = this.at.x + Math.cos(a) * r, z = this.at.z + Math.sin(a) * r; particles.add({ kind: P.INK, x, y: this.at.y + 0.1 + Math.random() * 0.4, z, vx: (this.at.x - x) / T, vy: 1.4 + Math.random(), vz: (this.at.z - z) / T, life: T, size: 0.099, grow: 0.03, r: 0.55, g: 0.3, b: 0.07, a: 0.9, lit: LIT.SELF, inT: 0.15, outT: 0.3 }); }
    if (Math.random() < dt * 9 && d > 2.5) { const k = Math.random(), T = 1; particles.add({ kind: P.INK, x: p.pos.x + dx * k * 0.5, y: p.pos.y + 0.12, z: p.pos.z + dz * k * 0.5, vx: dx * 0.5 / T, vy: 0.15, vz: dz * 0.5 / T, life: T, size: 0.081, grow: 0.03, r: 0.55, g: 0.3, b: 0.07, a: 0.85, lit: LIT.SELF, inT: 0.2, outT: 0.4 }); }
    this.swim(dt);
  }
  /** In front of you, on whatever is there to stand on. */
  private ahead(): void {
    const p = this.run.player, w = this.run.world;
    let x = p.pos.x - Math.sin(p.yaw) * 6, z = p.pos.z - Math.cos(p.yaw) * 6, y = Math.floor(p.pos.y + 0.5);
    const free = (a: number, b: number, c: number): boolean => !w.isSolidAt(Math.floor(a), b, Math.floor(c));
    if (!free(x, y + 1, z)) { x = p.pos.x - Math.sin(p.yaw) * 3; z = p.pos.z - Math.cos(p.yaw) * 3; }
    if (!p.flying) { for (let i = 0; i < 4 && !free(x, y, z); i++) y++; for (let i = 0; i < 6 && free(x, y - 1, z); i++) y--; if (free(x, y - 1, z)) { x = p.pos.x; z = p.pos.z; y = Math.floor(p.pos.y + 0.5); x -= Math.sin(p.yaw) * 2.4; z -= Math.cos(p.yaw) * 2.4; } }
    this.at.set(x, y, z); this.place();
  }

  private swim(dt: number): void {
    const k = this.koi, p = this.run.player;
    if (!k) return;
    const t = this.t, e = this.body, o = k.pos, was = { ...o };
    let x: number, y: number, z: number;
    if (t < 1.1) { // out of the water in one leap, over to you
      const q = smooth(clamp01(t / 1.1));
      x = this.from.x + (p.pos.x - Math.sin(p.yaw) * 3 - this.from.x) * q; z = this.from.z + (p.pos.z - Math.cos(p.yaw) * 3 - this.from.z) * q;
      y = this.from.y + (p.pos.y + 1.4 - this.from.y) * q + Math.sin(q * Math.PI) * 2.4;
      o.x = x; o.y = y; o.z = z;
    } else {
      if (t < 5.4) { const a = Math.atan2(-Math.sin(p.yaw), -Math.cos(p.yaw)) + (t - 1.1) * 1.75; x = p.pos.x + Math.sin(a) * 3; z = p.pos.z + Math.cos(a) * 3; y = p.pos.y + 1.1 + Math.sin(t * 1.7) * 0.35; } else { const a = t * 1.3; x = this.at.x + Math.cos(a) * 1.7; z = this.at.z + Math.sin(a) * 1.7; y = this.at.y + 1.7 + Math.sin(t * 1.9) * 0.5; }
      const r = 1 - Math.exp(-3.4 * dt); o.x += (x - o.x) * r; o.y += (y - o.y) * r; o.z += (z - o.z) * r;
    }
    if (dt > 0) { e.vel.x = (o.x - was.x) / dt; e.vel.y = (o.y - was.y) / dt; e.vel.z = (o.z - was.z) / dt; }
    const flat = Math.hypot(e.vel.x, e.vel.z);
    if (flat > 0.2) k.yaw += turnTo(k.yaw, Math.atan2(-e.vel.x, -e.vel.z)) * (1 - Math.exp(-9 * dt));
    this.mood.pitch = damp(this.mood.pitch, Math.atan2(e.vel.y, flat + 1) * 0.8, 6, dt);
    e.age += dt;
    k.group.position.set(o.x, o.y, o.z); k.group.rotation.set(0, k.yaw, 0);
    carpPose(e as unknown as Entity, k.joints, this.mood as unknown as Parameters<typeof carpPose>[2], dt);
    if (Math.random() < dt * 14) particles.add({ kind: P.INK, x: o.x, y: o.y + 0.3, z: o.z, vy: -0.3, life: 0.7, size: 0.074, grow: 0.03, r: 0.04, g: 0.24, b: 0.28, a: 0.75, lit: LIT.SELF, outT: 0.4 });
  }

  /** Is the player in the light? */
  get entered(): boolean { const p = this.run.player.pos; return this.open > 0.6 && Math.hypot(p.x - this.at.x, p.z - this.at.z) < 1.5 && Math.abs(p.y - this.at.y) < 4; }

  dispose(): void {
    this.door.removeFromParent(); this.door.geometry.dispose(); (this.door.material as THREE.Material).dispose();
    if (this.koi) { this.koi.group.removeFromParent(); this.koi.dispose(); this.koi = null; }
  }
}
