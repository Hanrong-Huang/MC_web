// The rowing boat: a planked hull with a pair of oars. It floats on any water,
// coasts, skids on ice, drags on land, and throws a wake once under way.
import type { Entity } from '../EntityManager';
import type { LimbSet } from '../MobModels';
import type * as THREE from 'three';
import type { World } from '../World';
import type { AudioEngine } from '../Audio';
import { B } from '../Blocks';
import { moveEntity } from '../Physics';
import { waterFX } from '../WaterFX';
import { Coat, Kit, Template, bake, instantiate, shade } from './rig';

let tpl: Template | null = null;
function template(): Template {
  if (tpl) return tpl;
  const k = new Kit(), oak = '#b08a52', dark = '#7d5c33', rim = '#6a4a28';
  const planks = (n: number): Coat => ({ base: n ? shade(oak, 0.92) : oak, alt: '#96723f', rate: 0.18, noise: 0.08 });
  const seams = { s: (f: import('./rig').Face) => { for (let y = 2; y < f.h; y += 3) f.p(dark, 0, y, f.w, 1); f.p(rim, 0, 0, f.w, 1); for (let x = 3; x < f.w; x += 7) f.p('#d8c49a', x, 1); }, f: (f: import('./rig').Face) => { f.p(rim, 0, 0, f.w, 1); if (f.h > 3) f.p(dark, 0, 3, f.w, 1); }, b: (f: import('./rig').Face) => { f.p(rim, 0, 0, f.w, 1); if (f.h > 3) f.p(dark, 0, 3, f.w, 1); } };
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 3, 0);
  k.box('body', 0, 1.6, 0, 16, 2, 24, planks(1), { t: (f) => { for (let x = 3; x < f.w; x += 4) f.p(dark, x, 0, 1, f.h); }, u: (f) => { for (let x = 3; x < f.w; x += 4) f.p(dark, x, 0, 1, f.h); } });
  for (const s of [-1, 1]) {
    k.box('body', s * 9, 2, 0, 2.2, 7.4, 23, planks(0), seams, { key: 'side' });
    k.box('body', s * 5.9, 2.2, -13, 8.4, 7.7, 2.2, planks(0), seams, { rot: [0, s * -0.52, 0], key: 'bow' });
    k.box('body', s * 5.9, 9.2, -13, 8.6, 0.8, 1.6, rim, undefined, { rot: [0, s * -0.52, 0], key: 'bowrail' });
    k.box('body', s * 9.2, 9, 0, 1.6, 0.8, 23.6, rim, undefined, { key: 'rail' });
    k.box('body', s * 9.2, 9.6, 1, 1.6, 1.6, 1.6, '#5c5f66', undefined, { key: 'lock' });
  }
  k.box('body', 0, 2, 12.6, 16.6, 7.4, 2.2, planks(0), seams).box('body', 0, 2.4, -14.8, 5.6, 8.4, 2.4, planks(0), seams).box('body', 0, 10.4, -15, 2.2, 1.6, 2.2, rim);
  k.box('body', 0, 1.7, -13, 11, 1.8, 3, planks(1));
  k.box('body', 0, 5.2, 5.5, 15.6, 1.2, 4, planks(1), { t: (f) => f.p(dark, 0, 0, f.w, 1) }).box('body', 0, 5.2, -5.5, 15.6, 1.2, 3.4, planks(1), { t: (f) => f.p(dark, 0, 0, f.w, 1) });
  for (const [s, S] of [[-1, 'L'], [1, 'R']] as const) {
    k.bone(`oar${S}`, 'body', s * 9.2, 10.6, 1);
    k.box(`oar${S}`, s * 15, 10.1, 1, 18, 1.2, 1.2, '#9c7a48', { a: (f) => { if (f.w > 6) f.p(dark, 0, 0, 3, f.h); } }, { key: 'shaft' });
    k.box(`oar${S}`, s * 25.4, 8.8, 1, 5.6, 3.6, 1, '#a88650', { f: (f) => f.p(dark, 2, 1, f.w, 1), b: (f) => f.p(dark, 2, 1, f.w, 1) }, { key: 'blade' });
  }
  return (tpl = bake(k));
}

export function buildBoat(): { mesh: THREE.Group; limbs: LimbSet; mats: THREE.MeshLambertMaterial[] } {
  const b = instantiate(template());
  b.group.rotation.order = 'YXZ';
  return { mesh: b.group, mats: b.mats, limbs: { legs: [], rig: b.joints, body: b.joints.body, legLen: 1 } };
}

const isWater = (w: World, x: number, y: number, z: number): boolean => w.getBlock(Math.floor(x), Math.floor(y), Math.floor(z)) === B.WATER;
/** how deep the keel sits (the floor boards stay dry) */
const DRAFT = 0.17;

/** Shared motion: float, drag, collide, and show it. */
function physics(e: Entity, dt: number, w: World): boolean {
  const x = e.mx, q = e.pos;
  let left = Math.min(dt, 0.2);
  let afloat = false;
  while (left > 1e-5) {
    const h = Math.min(left, 1 / 40);
    left -= h;
    let cy = Math.floor(q.y + 0.02);
    afloat = isWater(w, q.x, cy, q.z) || (isWater(w, q.x, cy - 1, q.z) && q.y - cy < 0.1);
    if (afloat) {
      if (!isWater(w, q.x, cy, q.z)) cy--;
      let up = 0;
      while (up < 4 && isWater(w, q.x, cy + up + 1, q.z)) up++;
      const want = cy + up + 0.88 - DRAFT;
      e.vel.y += (Math.max(-3, Math.min(4.5, (want - q.y) * 9)) - e.vel.y) * Math.min(1, 10 * h);
      const f = Math.pow(0.42, h);
      e.vel.x *= f; e.vel.z *= f;
    } else {
      e.vel.y -= 24 * h;
      if (e.onGround) {
        const id = w.getBlock(Math.floor(q.x), Math.floor(q.y - 0.2), Math.floor(q.z));
        const f = Math.pow(id === B.ICE || id === B.PACKED_ICE ? 0.7 : 0.004, h);
        e.vel.x *= f; e.vel.z *= f;
      }
    }
    // lengthways grip: a hull slides far less sideways than ahead
    const fx = -Math.sin(e.yaw), fz = -Math.cos(e.yaw), along = e.vel.x * fx + e.vel.z * fz;
    const g = Math.min(1, (afloat ? 2.4 : 5) * h);
    e.vel.x += (fx * along - e.vel.x) * g; e.vel.z += (fz * along - e.vel.z) * g;
    e.onGround = moveEntity(w, q, e.vel, h, e.box).onGround;
  }
  x.wet = afloat;
  return afloat;
}

function show(e: Entity, dt: number): void {
  const x = e.mx, J = e.limbs?.rig, t = e.age + x.seed;
  const sp = Math.hypot(e.vel.x, e.vel.z);
  const bob = x.wet ? 1 : 0;
  x.pitch += ((bob * Math.min(0.1, sp * 0.014)) - x.pitch) * Math.min(1, 4 * dt);
  e.mesh.position.set(e.pos.x, e.pos.y + bob * Math.sin(t * 1.5) * 0.018, e.pos.z);
  e.mesh.rotation.set(x.pitch + bob * Math.sin(t * 1.1) * 0.014 * (1 + sp * 0.2), e.yaw, bob * Math.sin(t * 1.35) * 0.02 - x.roll + Math.sin(e.age * 40) * 0.2 * e.hurtFlash);
  if (!J) return;
  // oars: shipped along the sides at rest, sweeping in the rider's hands
  for (const [s, j] of [[-1, J.oarL], [1, J.oarR]] as const) {
    const go = x.fly, ph = x.beat;
    const sweep = Math.sin(ph) * 0.55 * go, dip = (Math.cos(ph) > 0 ? -0.36 : 0.1) * go;
    const rest = 1 - go;
    j.rotation.y += (j.r0.y + s * (rest * -1.42) + s * sweep - j.rotation.y) * Math.min(1, 12 * dt);
    j.rotation.z += (s * (dip - rest * 0.03) - j.rotation.z) * Math.min(1, 14 * dt);
  }
}

/** An empty boat (or another player's, when `puppet`). */
export function updateBoat(e: Entity, dt: number, w: World, puppet: boolean, player?: { pos: { x: number; y: number; z: number }; riding: Entity | null } | null): void {
  e.hurtFlash = Math.max(0, e.hurtFlash - dt);
  const x = e.mx, sp = Math.hypot(e.vel.x, e.vel.z);
  x.fly += ((e.ridden && sp > 0.4 ? 1 : 0) - x.fly) * Math.min(1, 5 * dt);
  x.beat += dt * (2.5 + sp * 0.7);
  x.roll *= Math.max(0, 1 - 4 * dt);
  if (puppet) { x.wet = isWater(w, e.pos.x, e.pos.y + 0.02, e.pos.z); if (e.ridden) wake(e, dt, sp); show(e, dt); return; }
  // nudged along by whoever wades into it
  if (player && player.riding !== e) {
    const dx = e.pos.x - player.pos.x, dz = e.pos.z - player.pos.z, d = Math.hypot(dx, dz);
    if (d > 0.01 && d < 1.1 && Math.abs(player.pos.y - e.pos.y) < 0.9) { e.vel.x += dx / d * 5 * dt; e.vel.z += dz / d * 5 * dt; }
  }
  physics(e, dt, w);
  show(e, dt);
}

function wake(e: Entity, dt: number, sp: number): void {
  const x = e.mx;
  if (!x.wet || sp < 1) return;
  x.retarget -= dt * (0.6 + sp * 0.35);
  if (x.retarget > 0) return;
  x.retarget = 0.34;
  const s = Math.sin(e.yaw), c = Math.cos(e.yaw);
  for (const side of [-1, 1]) {
    // foam curls off both bows, rings spread astern
    waterFX.ripple(e.pos.x + s * 1 + c * side * 0.65, e.pos.y + 0.1, e.pos.z + c * 1 - s * side * 0.65, 0.35 + sp * 0.07);
    if (sp > 3) waterFX.splash(e.pos.x - s * 0.95 + c * side * 0.5, e.pos.y + 0.1, e.pos.z - c * 0.95 - s * side * 0.5, 0.02, 0.3);
  }
}

/** The rider pulls (`fwd`) and steers (`turn`, right = 1). Returns the change in heading. */
export function driveBoat(e: Entity, dt: number, w: World, fwd: number, turn: number, audio: AudioEngine): number {
  const x = e.mx;
  e.hurtFlash = Math.max(0, e.hurtFlash - dt);
  const pull = x.wet ? (fwd > 0 ? 7.6 : 3.2) : w.getBlock(Math.floor(e.pos.x), Math.floor(e.pos.y - 0.2), Math.floor(e.pos.z)) === B.ICE ? 9 : 2.2;
  const go = fwd * pull + (fwd === 0 && turn !== 0 ? 0.6 : 0);
  e.vel.x += -Math.sin(e.yaw) * go * dt; e.vel.z += -Math.cos(e.yaw) * go * dt;
  const sp = Math.hypot(e.vel.x, e.vel.z), cap = 8.4;
  if (sp > cap) { e.vel.x *= cap / sp; e.vel.z *= cap / sp; }
  // yaw rate eases in and out, and the hull heels into the turn
  const want = -turn * (x.wet ? 1.9 : 0.9) * (fwd < 0 ? -1 : 1);
  x.vy += (want - x.vy) * Math.min(1, 4 * dt);
  const dy = x.vy * dt;
  e.yaw += dy;
  x.roll += (-x.vy * 0.05 * Math.min(1, sp / 3) - x.roll) * Math.min(1, 4 * dt);
  const rowing = fwd !== 0 || turn !== 0, was = Math.cos(x.beat);
  x.fly += ((rowing ? 1 : 0) - x.fly) * Math.min(1, 6 * dt);
  if (rowing) x.beat += dt * 4.6;
  if (rowing && x.wet && was <= 0 && Math.cos(x.beat) > 0) { // the blades bite
    audio.play('splash', 0.16);
    const s = Math.sin(e.yaw), c = Math.cos(e.yaw);
    for (const side of [-1, 1]) waterFX.ripple(e.pos.x + c * side * 1.7, e.pos.y + 0.1, e.pos.z - s * side * 1.7, 0.3);
  }
  physics(e, dt, w);
  wake(e, dt, sp);
  show(e, dt);
  return dy;
}
