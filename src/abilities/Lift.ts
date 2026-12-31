// Rising Ink: the stroke on the ground is turned over, and what stands on it
// falls up. The ink itself runs upwards at both edges, so that everybody can see
// where. Foes hang at the top for a breath and come down hard; you may ride it
// too, and land as if nothing had happened.

import * as THREE from 'three';
import { CY } from '../engine/Chunk';
import { damp, reducedMotion } from '../engine/ease';
import type { Entity, EntityManager } from '../engine/EntityManager';
import { ENV, FOG_GLSL, SKY_GLSL } from '../engine/gfx/Env';
import { P, particles } from '../engine/gfx/Particles';
import { skyUniforms } from '../engine/gfx/Sky';
import type { Player } from '../engine/Player';
import { WIDE, type Bridge } from './Bridge';
import type { Laid } from './Laid';

/** how long it runs, how high it carries, how long somebody hangs there */
const SECS = 6;
export const RISE = 7;
const HANG = 1.7, AGAIN = 2.4;
/** it begins this far from where it was painted: you walk into it, it doesn't take you unasked */
const FROM = 1.3, TALL = 4.6, GO = 0.5;

/** where its edges begin to run */
const NEAR = 2.8;

const VERT = /* glsl */ `
attribute vec3 aS;  // along, height, which edge
varying vec3 vS; varying vec4 vFog;
${SKY_GLSL}${FOG_GLSL}
void main() {
  vS = aS;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vFog = envFog(wp.xyz);
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
const FRAG = /* glsl */ `
varying vec3 vS; varying vec4 vFog;
uniform float uTime; uniform float uK; uniform float uSeed;
float h1(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  // threads of ink on the grid of the blocks' own pixels, each running up at its own pace
  float s = floor(vS.x * 12.0), a = h1(vec2(s, floor(vS.z + 0.5) * 7.0 + uSeed)), y = floor(vS.y * 12.0) / 12.0, h = y / ${TALL.toFixed(1)};
  if (a < 0.66) discard;
  a = (a - 0.66) * 2.94;
  float run = fract(y * (0.22 + 0.2 * a) - uTime * (0.55 + 0.6 * a) + a * 7.0), full = 0.5 - 0.4 * h;
  if (run > full * uK || h > uK * (0.4 + 0.6 * a)) discard;
  // the head of a thread is wet and takes a little light
  float head = smoothstep(full * uK - 0.12, full * uK, run);
  vec3 c = mix(vec3(0.014, 0.016, 0.024), vec3(0.2, 0.28, 0.38), head * 0.8 + 0.12 * a);
  gl_FragColor = vec4(mix(c, vFog.rgb, vFog.a), 1.0);
  #include <colorspace_fragment>
}`;

/** The ink running up along both edges of a stroke. */
export class Rise {
  private mesh: THREE.Mesh;
  private u = { ...skyUniforms(), uK: { value: 0 }, uTime: { value: 0 }, uSeed: { value: Math.floor(Math.random() * 30) }, uFogP: ENV.uFogP, uMist: ENV.uMist };
  private k = 0;
  constructor(scene: THREE.Scene, private b: { x: number; y: number; z: number; yaw: number; slope: number; long: number }, public t = SECS) {
    const pos: number[] = [], at: number[] = [], idx: number[] = [], dx = -Math.sin(b.yaw), dz = -Math.cos(b.yaw), w = WIDE / 2 - 0.08;
    const wall = (e: number, s0: number, w0: number, s1: number, w1: number): void => {
      const n = pos.length / 3, l = Math.hypot(s1 - s0, w1 - w0);
      for (const [s, v, q] of [[s0, w0, 0], [s1, w1, l]]) for (const y of [0, TALL]) { pos.push(dx * s - dz * v, b.slope * s + y, dz * s + dx * v); at.push(q, y, e); }
      idx.push(n, n + 1, n + 2, n + 2, n + 1, n + 3);
    };
    wall(1, NEAR, -w, b.long, -w); wall(2, NEAR, w, b.long, w); wall(3, b.long, -w, b.long, w); // (none right before the eyes)
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aS', new THREE.Float32BufferAttribute(at, 3)); g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide }));
    this.mesh.position.set(b.x, b.y, b.z); this.mesh.frustumCulled = false;
    scene.add(this.mesh);
  }
  /** False once it is gone. */
  update(dt: number): boolean {
    this.t -= dt;
    this.k = damp(this.k, this.t > 0 ? 1 : 0, this.t > 0 ? 7 : 6, dt);
    this.u.uK.value = this.k; this.u.uTime.value += dt * (reducedMotion() ? 0.25 : 1);
    if (this.t > 0 && !reducedMotion() && Math.random() < dt * 22 && particles.room(0.6)) {
      const b = this.b, s = NEAR + Math.random() * (b.long - NEAR), w = (Math.random() - 0.5) * WIDE, dx = -Math.sin(b.yaw), dz = -Math.cos(b.yaw);
      particles.add({ kind: P.INK, x: b.x + dx * s - dz * w, y: b.y + b.slope * s + 0.05, z: b.z + dz * s + dx * w, vy: 1.5, life: 0.9, size: 0.09 + Math.random() * 0.07, r: 0.012, g: 0.014, b: 0.022, a: 1, grav: -7, outT: 0.3 });
    }
    return this.t > -GO;
  }
  dispose(): void { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}

interface Up { t: number; y0: number; top: number; down: boolean; heavy: boolean; wait: number }
export interface LiftHost {
  scene: THREE.Scene; player: Player; entities: EntityManager;
  foe(e: Entity): boolean;
  /** somebody came down: from how high, how hard */
  landed(e: Entity, dmg: number): void;
}

export class Lift implements Laid {
  readonly secs = SECS;
  private t = 0;
  private rise: Rise;
  private up = new Map<Entity, Up>();
  /** you are being carried */
  riding = false;

  constructor(private h: LiftHost, private b: Bridge) { this.rise = new Rise(h.scene, b); }

  /** How high the ink lies under a place that counts as over it, else null. */
  private over(x: number, z: number, spare: number): number | null {
    const b = this.b, dx = -Math.sin(b.yaw), dz = -Math.cos(b.yaw), px = x - b.x, pz = z - b.z, s = px * dx + pz * dz, w = px * dz - pz * dx;
    return s < FROM - spare * 0.5 || s > b.long + spare || Math.abs(w) > WIDE / 2 + spare ? null : b.y + b.slope * Math.max(0, Math.min(b.long, s));
  }

  update(dt: number): boolean {
    this.t += dt;
    const { entities: ent } = this.h, runs = this.t < SECS;
    if (runs) for (const e of ent.entities) {
      if (this.up.has(e) || !this.h.foe(e) || e.ridden) continue;
      const y = this.over(e.pos.x, e.pos.z, 0.45 + e.box.w / 2);
      if (y === null || e.pos.y > y + 2.4 || e.pos.y + e.box.h < y - 1.2 || !ent.claim(e)) continue;
      const heavy = ent.fullHp(e) >= 60;
      this.up.set(e, { t: 0, y0: e.pos.y, top: Math.min(CY - 4, y + (heavy ? 1.8 : RISE - 0.6 + Math.random() * 1.2)), down: false, heavy, wait: 0 });
    }
    for (const [e, u] of this.up) {
      if (e.dead) { this.up.delete(e); continue; }
      u.t += dt;
      if (u.wait > 0) { if ((u.wait -= dt) <= 0) this.up.delete(e); continue; }
      e.slow = 0; e.attackCooldown = Math.max(e.attackCooldown, 0.2); e.shootCooldown = Math.max(e.shootCooldown, 0.2);
      if (e.state === 'fuse') e.state = 'chase';
      if (!u.down) {
        const k = Math.min(1, dt * 6);
        e.vel.x -= e.vel.x * k; e.vel.z -= e.vel.z * k;
        const want = Math.max(-2, Math.min(12, (u.top + 0.15 * Math.sin(u.t * 3) - e.pos.y) * 4.5));
        e.vel.y += (want - e.vel.y) * Math.min(1, dt * 9) + 16 * dt; e.onGround = false;
        if (u.t > (u.heavy ? 0.7 : HANG) || !runs) { u.down = true; u.t = 0; u.y0 = Math.min(u.y0, e.pos.y); u.top = e.pos.y; e.vel.y = -6; }
      } else if ((e.onGround && u.t > 0.05) || e.mx?.wet || u.t > 3) {
        const fell = u.top - e.pos.y;
        u.wait = AGAIN;
        if (!e.mx?.wet && fell > 0.6) this.h.landed(e, Math.round(Math.min(9, 1 + fell * 1.2)));
      } else e.vel.y = Math.max(-34, e.vel.y - 45 * dt);
    }
    this.carry(dt, runs);
    const seen = this.rise.update(dt);
    return runs || seen || [...this.up.values()].some((u) => u.wait <= 0);
  }

  /** You, if you walk into it: up, for as long as you stay in it. Crouch to sink. */
  private carry(dt: number, runs: boolean): void {
    const p = this.h.player, y = runs && !p.flying && !p.swimming && p.up > 0 ? this.over(p.pos.x, p.pos.z, 0.1) : null, was = this.riding;
    this.riding = y !== null && p.pos.y > y - 0.6 && p.pos.y < y + RISE + 1.5;
    if (!this.riding) { if (was) { p.vel.y = Math.min(p.vel.y, 3); p.softFall(); } return; }
    if (p.sneaking && p.pos.y <= y! + 0.05) { this.riding = false; return; } // (stays down)
    const want = p.sneaking ? -4 : Math.max(-3, Math.min(9, (Math.min(CY - 4, y! + RISE) - p.pos.y) * 3.5));
    p.vel.y += (want - p.vel.y) * Math.min(1, dt * 7) + 16 * dt; // (what the ground takes back in the next step)
    p.onGround = false; p.gliding = false; p.softFall();
    const k = Math.min(1, dt * 6);
    p.vel.x += (p.wish.x * 4.6 - p.vel.x) * k; p.vel.z += (p.wish.z * 4.6 - p.vel.z) * k;
  }

  /** The key again: down with them, now. */
  tap(): boolean { if (this.t >= SECS) return true; this.t = SECS; this.rise.t = Math.min(this.rise.t, 0); return true; }
  stop(): void {
    for (const [e, u] of this.up) if (!e.dead && !u.wait) e.vel.y = Math.min(e.vel.y, 0);
    this.up.clear(); this.rise.dispose();
    if (this.riding) { this.riding = false; this.h.player.softFall(); }
  }
}
