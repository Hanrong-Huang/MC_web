// The view: where the camera sits and how it moves between places. The body
// may jump (a step up, a saddle, a bed, a hit); the view glides. All of it
// runs on elapsed time, can be interrupted, and keeps still for players who
// asked for less motion.

import * as THREE from 'three';
import { clamp01, damp, reducedMotion, smooth, turnTo } from './ease';

/** What the body did since the last frame that the view should answer to. */
export interface ViewEvents {
  /** blocks climbed in one go (a slab, a stair) */
  step: number;
  /** speed of a landing (blocks/s), 0 = none */
  land: number;
  /** a blow: where it came from (yaw), how hard 0..1 */
  hurt: { yaw: number; k: number } | null;
  /** the body was put somewhere else close by (mounting, getting off): glide */
  glide: boolean;
  /** your own blow landed: how hard 0..1 */
  hit?: number;
}
export const noEvents = (): ViewEvents => ({ step: 0, land: 0, hurt: null, glide: false });

export interface RigInput {
  x: number; y: number; z: number; // the eye
  yaw: number; pitch: number;
  /** ground speed while walking on it, else 0 */
  walk: number;
  bob: boolean;
  /** shaking left 0..1 and its size in blocks (explosions) */
  shake: number; shakeSize: number;
  roll: number;
  /** -1 while standing on a ceiling: what dips and steps goes the other way */
  up?: number;
  /** field of view asked for, and how quickly to get there (per second) */
  fov: number; fovRate: number;
  /** a fixed place to look from (lying in bed) */
  bed: { x: number; y: number; z: number; yaw: number; pitch: number } | null;
}

const HURT_TIME = 0.5;
const LAND_TIME = 0.32;
const HIT_TIME = 0.16;

export class CameraRig {
  private stepOff = 0;
  private bobPhase = 0;
  private bobAmt = 0;
  private landT = 1; private landK = 0;
  private hurtT = 1; private hurtK = 0; private hurtYaw = 0;
  private shakeT = 0;
  private hitT = 1; private hitK = 0; private hitSide = 1;
  /** the pose being left behind, and how far along the move away from it is */
  private from = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 };
  private moveT = 1; private moveTime = 1;
  private wasBed = false;
  private started = false;

  constructor(private cam: THREE.PerspectiveCamera) {}

  /** Glide from where the camera is now to wherever it belongs. */
  glide(seconds: number): void {
    const c = this.cam;
    this.from.x = c.position.x; this.from.y = c.position.y; this.from.z = c.position.z;
    this.from.yaw = c.rotation.y; this.from.pitch = c.rotation.x;
    this.moveT = 0;
    this.moveTime = reducedMotion() ? 0.01 : seconds;
  }

  /** Somewhere else altogether: be there, with nothing left over. */
  cut(): void {
    this.stepOff = 0; this.landT = this.hurtT = this.moveT = 1; this.bobAmt = 0;
  }

  update(dt: number, i: RigInput, ev: ViewEvents): void {
    const { cam } = this;
    const still = reducedMotion();
    if (this.started && (!!i.bed !== this.wasBed)) this.glide(0.75);
    else if (this.started && ev.glide) this.glide(0.3);
    this.wasBed = !!i.bed;
    this.started = true;

    // steps: the feet are up at once, the eyes follow
    if (ev.step > 0) this.stepOff = Math.min(1.1, this.stepOff + ev.step);
    this.stepOff = this.stepOff < 0.002 ? 0 : damp(this.stepOff, 0, 16, dt);

    // walking bob: swells and dies away instead of switching on and off
    this.bobAmt = damp(this.bobAmt, i.bob && !still && i.walk > 0.5 ? Math.min(1, i.walk / 4.3) : 0, 10, dt);
    if (i.walk > 0.5) this.bobPhase += i.walk * dt * 1.7;
    const up = i.up ?? 1;
    let y = i.y - this.stepOff * up + Math.sin(this.bobPhase * 2) * 0.045 * this.bobAmt;

    // landing: the knees give
    if (ev.land > 6 && !still) { this.landT = 0; this.landK = clamp01((ev.land - 6) / 16); }
    if (this.landT < 1) {
      this.landT = Math.min(1, this.landT + dt / LAND_TIME);
      y -= Math.sin(Math.PI * Math.sqrt(this.landT)) * (0.05 + 0.13 * this.landK) * up;
    }

    let x = i.x, z = i.z, yaw = i.yaw, pitch = i.pitch, roll = i.roll;
    // a blow tips the head away from it
    if (ev.hurt && !still) { this.hurtT = 0; this.hurtK = ev.hurt.k; this.hurtYaw = ev.hurt.yaw; }
    if (this.hurtT < 1) {
      this.hurtT = Math.min(1, this.hurtT + dt / HURT_TIME);
      const f = Math.sin(Math.PI * (1 - this.hurtT) ** 3) * (0.05 + 0.13 * this.hurtK);
      const side = this.hurtYaw - i.yaw;
      roll -= Math.sin(side) * f;
      pitch += Math.cos(side) * f * 0.45;
    }
    // your own blow lands: a short nod after it, one way and then the other
    if (ev.hit && !still) { this.hitT = 0; this.hitK = ev.hit; this.hitSide = -this.hitSide; }
    if (this.hitT < 1) {
      this.hitT = Math.min(1, this.hitT + dt / HIT_TIME);
      const f = Math.sin(Math.PI * Math.sqrt(this.hitT)) * (1 - this.hitT) * this.hitK;
      pitch -= f * 0.014; roll += f * 0.012 * this.hitSide;
    }
    // a blast shakes the ground: smooth noise, the same at any frame rate
    if (i.shake > 0 && i.shakeSize > 0 && !still) {
      this.shakeT += dt;
      const t = this.shakeT * 34, m = i.shakeSize * 0.34 * i.shake * i.shake;
      x += (Math.sin(t) + Math.sin(t * 1.7 + 1.3)) * 0.5 * m;
      y += (Math.sin(t * 1.3 + 2.1) + Math.sin(t * 2.1)) * 0.5 * m;
      z += (Math.sin(t * 0.9 + 4) + Math.sin(t * 1.9 + 0.6)) * 0.5 * m;
    }
    if (i.bed) { x = i.bed.x; y = i.bed.y; z = i.bed.z; yaw = i.bed.yaw; pitch = i.bed.pitch; roll = 0; }

    if (this.moveT < 1) {
      this.moveT = Math.min(1, this.moveT + dt / this.moveTime);
      const k = 1 - smooth(this.moveT), f = this.from;
      // (looking around stays yours while the body is moved)
      x += (f.x - x) * k; y += (f.y - y) * k; z += (f.z - z) * k;
      if (i.bed || this.moveTime > 0.5) { yaw += turnTo(yaw, f.yaw) * k; pitch += (f.pitch - pitch) * k; }
    }
    cam.position.set(x, y, z);
    cam.rotation.set(pitch, yaw, roll);

    if (Math.abs(cam.fov - i.fov) > 0.02) {
      cam.fov = damp(cam.fov, i.fov, i.fovRate, dt);
      if (Math.abs(cam.fov - i.fov) < 0.05) cam.fov = i.fov;
      cam.updateProjectionMatrix();
    }
  }
}
