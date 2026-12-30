// The Clockwork Cat's body: how it stands, walks, crouches, leaps, lies. Where
// it goes and why is up to whoever has it: hunt.ts on the rug, boss.ts in its
// corner. It is no Actor: blades do nothing to it.

import * as THREE from 'three';
import { bake, instantiate, Kit, PX, type Joints, type Template } from '../../engine/mobs/rig';
import { clamp01, damp, turnTo } from '../../engine/ease';
import type { Run } from '../run/Run';
import { CAT_SCALE, catModel } from './catModel';
import type { GiantScene } from './scene';

let template: Template | null = null;
const V = new THREE.Vector3();

export class CatBody {
  readonly pos = { x: 0, y: 0, z: 0 };
  yaw = 0;
  /** What it is asked to be; it gets there by itself. crouch 0..1, reach -1 (gathered) .. 1 (stretched out in a leap), look: turn and tilt of the head, lids 1 shut, jaw 0..1, ears 1 laid back, tail 0..1 up, rear 1 = head down and hind end up (stuck), lie 1 = down on its side of sleep, over 1 = on its back with its legs in the air, rise 1 = up on its hind legs, tension: how it trembles */
  readonly want = { crouch: 0, reach: 0, lookY: 0, lookX: 0, lids: 0.12, jaw: 0, ears: 0, tail: 0.3, rear: 0, lie: 0, over: 0, rise: 0, shake: 0, key: 1.5, paw: 0, hatch: 0 };
  readonly now = { ...this.want };
  readonly group: THREE.Group;
  readonly joints: Joints;
  private mats: THREE.MeshLambertMaterial[];
  /** how far it has walked, for the feet */
  gait = 0;
  private step = 0;
  /** called when a paw comes down */
  onStep: (() => void) | null = null;
  private t = Math.random() * 10;
  private shade = { x: 0, y: 0, z: 0, r: 4.6 };
  private last = { x: 0, z: 0 };

  constructor(private run: Run, private place: GiantScene) {
    if (!template) { const k = new Kit(); catModel(k, 0); template = bake(k); }
    const b = instantiate(template);
    this.group = b.group; this.joints = b.joints; this.mats = b.mats;
    this.group.scale.setScalar(CAT_SCALE);
    for (const o of this.group.children) o.frustumCulled = false;
    run.scene.add(this.group);
    place.extra.push(this.shade);
  }
  show(on: boolean): void { this.group.visible = on; this.shade.r = on ? 4.6 : 0.01; if (!on) this.shade.y = -99; }
  get shown(): boolean { return this.group.visible; }
  put(x: number, y: number, z: number, yaw: number): void { this.pos.x = this.last.x = x; this.pos.y = y; this.pos.z = this.last.z = z; this.yaw = yaw; Object.assign(this.now, this.want); }
  /** Turn toward a heading, at most this fast (radians a second). */
  turn(yaw: number, rate: number, dt: number): number { const d = turnTo(this.yaw, yaw), m = rate * dt; this.yaw += Math.max(-m, Math.min(m, d * Math.min(1, dt * 8))); return d; }
  toward(x: number, z: number): number { return Math.atan2(this.pos.x - x, this.pos.z - z); }
  /** Look at a place with the head, as far as the neck goes. */
  watch(x: number, y: number, z: number): void {
    const d = turnTo(this.yaw, this.toward(x, z)), l = Math.hypot(x - this.pos.x, z - this.pos.z);
    this.want.lookY = Math.max(-1.1, Math.min(1.1, d)); this.want.lookX = Math.max(-0.9, Math.min(0.5, Math.atan2(y - this.pos.y - 7, Math.max(3, l - 4))));
  }
  ahead(): void { this.want.lookX = this.want.lookY = 0; }
  /** A place on the body, in the world: a joint and an offset (pixels). */
  spot(joint: string, x: number, y: number, z: number, out = V): THREE.Vector3 { this.group.updateMatrixWorld(true); return this.joints[joint].localToWorld(out.set(x * PX, y * PX, z * PX)); }

  update(dt: number): void {
    const n = this.now, w = this.want, j = this.joints;
    this.t += dt;
    for (const k in w) { const q = k as keyof typeof w; n[q] = damp(n[q], w[q], q === 'reach' || q === 'paw' ? 14 : q === 'lids' || q === 'jaw' ? 16 : 7, dt); }
    const moved = Math.hypot(this.pos.x - this.last.x, this.pos.z - this.last.z), v = dt > 0 ? Math.min(14, moved / dt) : 0;
    this.last.x = this.pos.x; this.last.z = this.pos.z;
    this.gait += moved * 0.62;
    const go = clamp01(v / 2.5) * (1 - Math.abs(n.reach)), run = clamp01((v - 4) / 4);
    if (go > 0.3) { const s = Math.floor(this.gait / Math.PI * 2); if (s !== this.step) { this.step = s; this.onStep?.(); } }
    const g = this.group;
    g.rotation.order = 'YXZ';
    const up = (1 - Math.cos(n.over * Math.PI)) / 2;
    g.position.set(this.pos.x, this.pos.y + up * 6.6 + Math.sin(n.over * Math.PI) * 2.2, this.pos.z);
    g.rotation.set(0, this.yaw, n.over * Math.PI);
    const s = Math.sin, breathe = s(this.t * 1.6) * 0.012, sh = n.shake * s(this.t * 47) * 0.02, low = n.crouch * 13 + n.lie * 24 + Math.max(0, -n.reach) * 5;
    j.body.position.y = j.body.p0.y + n.rise * 9 * PX - (low + Math.abs(s(this.gait * 2)) * go * -1.6) * PX;
    j.body.rotation.x = -n.reach * 0.12 - n.rear * 0.42 + n.rise * 0.95 + s(this.gait * 2) * 0.03 * run; j.body.rotation.z = s(this.gait) * 0.03 * go + sh;
    j.chest.rotation.x = n.crouch * 0.1 - n.reach * 0.08 - n.rear * 0.2 + breathe; j.chest.rotation.y = s(this.gait) * 0.06 * go;
    // legs: front and hind of opposite sides together; bent by as much as it is low
    const legs = [['FL', 0, 1], ['FR', Math.PI, 1], ['BL', Math.PI * (1 - run * 0.8), -1], ['BR', run * 0.6, -1]] as const;
    const bend = Math.acos(Math.max(0.2, 1 - Math.min(26, low) / 32));
    for (const [id, off, front] of legs) {
      const a = s(this.gait + off) * (0.42 + 0.25 * run) * go, up = Math.max(0, Math.cos(this.gait + off)) * go;
      let hip = a, knee = 0;
      if (front > 0) { hip += bend * 0.95; knee = -bend * 1.9 - up * 0.7; } else { hip += -bend * 0.95; knee = bend * 1.9 - up * 0.5; }
      hip += n.reach > 0 ? n.reach * (front > 0 ? 1.5 : -1.2) : 0; knee *= 1 - Math.max(0, n.reach);
      if (id === 'FR') { hip += n.paw * 1.3; knee -= n.paw * 0.5; }
      if (front > 0) { hip += n.rise * (0.9 + 0.12 * s(this.t * 9 + off)); knee -= n.rise * 0.9; } else hip -= n.rise * 0.95;
      if (n.over > 0.3) { hip += s(this.t * 11 + off) * 0.45 * n.over; knee += (front > 0 ? -0.9 : 0.9) * n.over; }
      if (front > 0) { hip += n.rear * 0.95; } else { hip += n.rear * 0.42 + n.rear * s(this.t * 13 + off) * 0.3; knee += n.rear * 0.3 * Math.max(0, s(this.t * 13 + off)); }
      j[id].rotation.x = hip; j[`k${id}`].rotation.x = knee; j[`p${id}`].rotation.x = -(hip + knee) * (1 - Math.max(0, n.reach) * 0.7) - (front > 0 ? j.chest.rotation.x : 0) - j.body.rotation.x;
    }
    j.neck.rotation.x = n.lookX * 0.45 - n.crouch * 0.12 - n.rear * 0.4 - n.lie * 0.35; j.neck.rotation.y = n.lookY * 0.5;
    j.head.rotation.x = n.lookX * 0.55 + n.crouch * 0.1 - n.lie * 0.15 - n.reach * 0.1; j.head.rotation.y = n.lookY * 0.55; j.head.rotation.z = s(this.t * 0.7) * 0.03 + sh * 2;
    j.jaw.rotation.x = -n.jaw * 0.55;
    for (const [e, d] of [['L', -1], ['R', 1]] as const) {
      j[`ear${e}`].rotation.x = -n.ears * 0.7 + s(this.t * 1.1 + d) * 0.03; j[`ear${e}`].rotation.z = -d * n.ears * 0.3;
      const blink = this.t % 5.3 < 0.13 ? 1 : 0, l = Math.max(blink, n.lids);
      j[`lid${e}`].scale.y = Math.max(0.02, l);
    }
    for (let i = 0; i < 6; i++) { const q = j[`tail${i}`]; q.rotation.x = (i === 0 ? 0.55 : 0.22) * n.tail * (1 - n.lie) - (1 - n.tail) * (i === 0 ? 0.5 : -0.12) + s(this.t * 1.7 - i * 0.6) * 0.05; q.rotation.y = s(this.t * (1.3 + n.shake * 5) - i * 0.7) * (0.12 + n.shake * 0.12); }
    j.wind.rotation.x = 0; j.wind.rotation.z += dt * n.key;
    j.hatch.rotation.x = n.hatch * 1.7;
    this.shade.x = this.pos.x; this.shade.z = this.pos.z; this.shade.y = this.pos.y;
  }
  dispose(): void { this.run.scene.remove(this.group); for (const m of this.mats) m.dispose(); const i = this.place.extra.indexOf(this.shade); if (i >= 0) this.place.extra.splice(i, 1); }
}
