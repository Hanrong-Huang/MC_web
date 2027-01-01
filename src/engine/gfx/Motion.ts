// The feel of the first-person view: the hand trails behind quick turns and
// settles back like a weight on a spring, dips on landing and leans into falls;
// the camera eases through a landing and leans a hair into sideways steps.
// "View bobbing" off or the system's reduced-motion setting keeps it all still.

import * as THREE from 'three';

function reducedMotion(): boolean {
  try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; }
}

/** A critically-tuned spring that is stable at any frame time. */
class Spring {
  x = 0; v = 0;
  constructor(private w: number, private z: number) {}
  to(target: number, dt: number): number {
    // semi-implicit, in steps short enough for the stiffest spring here
    const n = Math.max(1, Math.ceil(dt / 0.012)), h = dt / n;
    for (let i = 0; i < n; i++) {
      this.v += (this.w * this.w * (target - this.x) - 2 * this.z * this.w * this.v) * h;
      this.x += this.v * h;
    }
    return this.x;
  }
  still(): void { this.x = this.v = 0; }
}

/** What the hand does when an ability is used: where it is (right, up, near) and how it
 *  is turned, at which second. It starts from wherever it was, and ends at rest. */
export type Gesture = 'ready' | 'over' | 'paint' | 'back' | 'small' | 'big' | 'fist' | 'slam' | 'blade';
type Pose = [t: number, x: number, y: number, z: number, rx: number, ry: number, rz: number];
const GESTURES: Record<Gesture, readonly Pose[]> = {
  ready: [[0.07, -0.03, 0.07, 0.03, 0.14, 0, 0.05], [0.3, 0, 0, 0, 0, 0, 0]],
  // the palm turns up, and everything with it
  over: [[0.13, -0.08, 0.14, 0.02, 0.36, 0, 0.3], [0.3, -0.08, 0.12, 0, 0.24, 0, 0.7], [0.62, 0, 0, 0, 0, 0, 0]],
  // from the right to the left, the wrist after the arm
  paint: [[0.07, 0.12, 0.1, 0.02, 0.1, -0.35, -0.2], [0.27, -0.42, 0.02, -0.06, -0.15, 0.55, 0.35], [0.6, 0, 0, 0, 0, 0, 0]],
  // a hand of a clock, turned back
  back: [[0.1, -0.08, 0.09, -0.02, 0.16, 0, -0.28], [0.34, -0.1, 0.06, 0.03, 0.14, 0, 0.5], [0.66, 0, 0, 0, 0, 0, 0]],
  small: [[0.15, -0.12, -0.16, 0.1, -0.25, 0.2, 0.2], [0.46, 0, 0, 0, 0, 0, 0]],
  big: [[0.09, -0.05, -0.08, 0.08, -0.2, 0, 0], [0.22, -0.14, 0.18, -0.12, 0.45, 0, 0.12], [0.6, 0, 0, 0, 0, 0, 0]],
  // raised, and kept there until it comes down
  fist: [[0.12, -0.08, 0.15, 0.02, 0.42, 0, 0.1], [1.4, -0.08, 0.15, 0.02, 0.42, 0, 0.1], [1.6, 0, 0, 0, 0, 0, 0]],
  slam: [[0.05, -0.16, -0.1, -0.12, -0.5, 0, 0.1], [0.16, -0.14, -0.08, -0.1, -0.4, 0, 0.08], [0.42, 0, 0, 0, 0, 0, 0]],
  // drawn across and away: a stroke backwards
  blade: [[0.06, -0.3, 0.06, 0, 0, 0.5, 0.3], [0.24, 0.2, 0.16, -0.04, 0.2, -0.6, -0.5], [0.58, 0, 0, 0, 0, 0, 0]],
};

const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));

export class HandMotion {
  /** sits between the overlay scene and the held item's own rig */
  readonly root = new THREE.Group();
  /** 0 = still (reduced motion / bobbing off), 1 = full */
  amount = 1;
  private yaw = NaN; private pitch = 0; private y = 0;
  private sx = new Spring(13, 0.72);
  private sy = new Spring(13, 0.72);
  private drop = new Spring(16, 0.62);
  private push = new Spring(24, 0.55);

  /** 0..1: drawn back for a heavy blow (it goes there and comes back by itself) */
  raise = 0;
  private back = new Spring(19, 0.8);
  private wide = new Spring(15, 0.6);
  /** The blow goes across: to the left (-1) or to the right (1). */
  sweep(side: number, k = 1): void { this.wide.v += side * 5.5 * k; }

  /** A blow or a landing shoves the hand (down for positive k). */
  dip(k: number): void { this.drop.v -= k; }
  private pose: number[] = [0, 0, 0, 0, 0, 0];
  private from: number[] = [0, 0, 0, 0, 0, 0];
  private act: readonly Pose[] | null = null;
  private actT = 0;
  play(g: Gesture): void { this.act = GESTURES[g]; this.actT = 0; for (let i = 0; i < 6; i++) this.from[i] = this.pose[i]; }
  private gesture(dt: number): void {
    const l = this.act, o = this.pose;
    if (!l) return;
    this.actT += dt;
    let i = 0;
    while (i < l.length && l[i][0] < this.actT) i++;
    if (i === l.length) { this.act = null; o.fill(0); return; }
    const t0 = i ? l[i - 1][0] : 0, k = clamp((this.actT - t0) / (l[i][0] - t0), 0, 1), e = i ? k * k * (3 - 2 * k) : 1 - (1 - k) ** 2;
    for (let j = 0; j < 6; j++) { const a = i ? l[i - 1][j + 1] : this.from[j]; o[j] = a + (l[i][j + 1] - a) * e; }
  }

  /** The start of a swing: a little shove forward that rings out. */
  kick(): void { this.push.v += 1.1; }

  update(dt: number, cam: THREE.Camera): void {
    const yaw = cam.rotation.y, pitch = cam.rotation.x, y = cam.position.y;
    if (Number.isNaN(this.yaw) || dt <= 0) { this.yaw = yaw; this.pitch = pitch; this.y = y; return; }
    let dy = yaw - this.yaw;
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    const vy = clamp(dy / dt, -9, 9), vp = clamp((pitch - this.pitch) / dt, -7, 7);
    const vv = clamp((y - this.y) / dt, -12, 8);
    this.yaw = yaw; this.pitch = pitch; this.y = y;
    const a = this.amount;
    if (a <= 0) { this.sx.still(); this.sy.still(); this.drop.still(); this.push.still(); this.root.position.set(0, 0, 0); this.root.rotation.set(0, 0, 0); return; }
    const x = this.sx.to(clamp(vy * 0.0115, -0.075, 0.075), dt);
    const p = this.sy.to(clamp(-vp * 0.0105, -0.06, 0.06), dt);
    const d = this.drop.to(clamp(-vv * 0.004, -0.03, 0.035), dt);
    const k = this.push.to(0, dt);
    this.root.position.set(x * a, (p + d) * a, -k * 0.6 * a);
    this.root.rotation.set(-p * 0.9 * a, x * 1.3 * a, -x * 0.8 * a);
    const r = this.back.to(this.raise, dt), q = this.wide.to(0, dt);
    this.root.position.x += r * 0.12 + q * 0.32; this.root.position.y += r * 0.16; this.root.position.z += r * 0.1;
    this.root.rotation.x += r * 0.42; this.root.rotation.z += -r * 0.3 - q * 0.9; this.root.rotation.y -= q * 0.5;
    this.gesture(dt);
    if (this.act) { const g = this.pose; this.root.position.x += g[0]; this.root.position.y += g[1]; this.root.position.z += g[2]; this.root.rotation.x += g[3]; this.root.rotation.y += g[4]; this.root.rotation.z += g[5]; }
  }
}

/** What the camera needs to know about the body it sits on. */
export interface Body {
  onGround: boolean; flying: boolean;
  vel: { x: number; y: number; z: number };
  yaw: number;
}

export class CameraFeel {
  /** added to the eye height / the camera's roll */
  dip = 0;
  roll = 0;
  private land = new Spring(17, 0.7);
  private lean = new Spring(9, 1);
  private fall = 0;
  private grounded = true;
  private still = reducedMotion();

  /** Step once per frame before the camera is placed. Returns how hard the
   *  body just landed (0 when it didn't), in blocks per second. */
  update(dt: number, b: Body, bob: boolean, hand: HandMotion): number {
    const on = bob && !this.still;
    hand.amount = this.still ? 0 : bob ? 1 : 0.35;
    let hit = 0;
    if (b.onGround && !this.grounded && !b.flying && this.fall > 3) {
      hit = this.fall;
      const k = Math.min(1, (this.fall - 3) / 16);
      this.land.v -= 0.7 + 2.6 * k;
      hand.dip(0.35 + 1.1 * k);
    }
    this.grounded = b.onGround;
    this.fall = b.onGround ? 0 : Math.max(this.fall * (b.vel.y > 0 ? 0 : 1), -b.vel.y);
    if (!on) { this.land.still(); this.lean.still(); this.dip = this.roll = 0; return hit; }
    this.dip = clamp(this.land.to(0, dt), -0.24, 0.05);
    const side = b.vel.x * Math.cos(b.yaw) - b.vel.z * Math.sin(b.yaw);
    this.roll = this.lean.to(b.flying ? 0 : clamp(-side * 0.0016, -0.009, 0.009), dt);
    return hit;
  }
}
