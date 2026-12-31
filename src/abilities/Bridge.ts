// A stroke of ink in the air that can be walked on for a while. It is not made
// of blocks: nothing can be put on it, water runs through it, and only
// players stand on it (in a shared world a friend's too), on whichever side their feet point to. It is felt
// only by coming down on it, so you can jump up through it.

import * as THREE from 'three';
import { ENV, FOG_GLSL, SKY_GLSL } from '../engine/gfx/Env';
import { skyUniforms } from '../engine/gfx/Sky';
import { isSolid } from '../engine/Blocks';
import type { World } from '../engine/World';
import type { Vec3 } from '../engine/Physics';

export const LONG = 8, WIDE = 1.7;
const BACK = 0.6, STEPS = 24, GROW = 0.35, FADE = 2;
/** as high as a step may be to get onto it without a jump */
const STEP = 0.6;

const VERT = /* glsl */ `
varying vec2 vS; varying vec4 vFog; varying vec3 vSky;
${SKY_GLSL}${FOG_GLSL}
void main() {
  vS = vec2(position.z, position.x);
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vFog = envFog(wp.xyz);
  vSky = skyColor(vec3(0.0, 1.0, 0.0));
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
const FRAG = /* glsl */ `
varying vec2 vS; varying vec4 vFog; varying vec3 vSky;
uniform float uLong; uniform float uGrown; uniform float uLeft; uniform float uSeed; uniform float uTime;
float h1(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h1(i), h1(i + vec2(1.0, 0.0)), f.x), mix(h1(i + vec2(0.0, 1.0)), h1(i + vec2(1.0, 1.0)), f.x), f.y); }
void main() {
  float s = vS.x, w = abs(vS.y), hair = n2(vec2(vS.y * 13.0, s * 0.55 + uSeed));
  // the brush lands full, runs dry towards the end, and frays at both sides
  float dry = smoothstep(0.35, 1.05, s / uLong), edge = 0.82 - 0.1 * n2(vec2(s * 1.7, uSeed)) - 0.2 * smoothstep(uLong - 1.4, uLong + 0.2, s) - 0.12 * smoothstep(0.2, -0.6, s);
  if (s > uGrown - 0.7 * hair || w > edge + 0.05 * hair) discard;
  float gone = 1.0 - clamp(uLeft / ${FADE.toFixed(1)}, 0.0, 1.0);
  float a = 0.98 - 0.5 * dry * step(0.62, hair) - 0.35 * smoothstep(edge - 0.12, edge, w);
  // going: it breaks up into flecks, more and more
  if (gone > 0.0) { a *= 1.0 - 0.35 * gone; if (n2(vec2(s * 3.0, vS.y * 5.0) + uSeed) < gone * 0.85) discard; }
  // wet ink takes a little of the sky, and shows its rim against dark ground
  vec3 c = vec3(0.012, 0.014, 0.022) + vSky * (0.025 + 0.045 * hair);
  c += vec3(0.16, 0.24, 0.34) * smoothstep(edge - 0.09, edge - 0.02, w) * 0.8;
  c += vec3(0.5, 0.65, 0.8) * smoothstep(0.5, 0.0, abs(s - uGrown + 0.4)) * step(uGrown, uLong - 0.05);
  c = mix(c, vFog.rgb, vFog.a);
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
  gl_FragColor.a = a;
}`;

export class Bridge {
  readonly mesh: THREE.Mesh;
  /** seconds left */
  t: number;
  /** its number among this player's, for telling the others about it */
  n = 0;
  private age = 0;
  private u: Record<string, THREE.IUniform>;
  private dx: number; private dz: number;

  /** From (x, y, z), y where the soles go, along `yaw`, rising `slope` a block. */
  constructor(scene: THREE.Scene, readonly x: number, readonly y: number, readonly z: number, readonly yaw: number, readonly slope: number, readonly long: number, secs: number) {
    this.dx = -Math.sin(yaw); this.dz = -Math.cos(yaw);
    this.t = secs;
    const pos: number[] = [], idx: number[] = [], w = WIDE / 2;
    for (let i = 0; i <= STEPS; i++) { const s = -BACK + (long + BACK) * i / STEPS; pos.push(-w, 0, s, w, 0, s); if (i) { const k = i * 2; idx.push(k - 2, k - 1, k, k, k - 1, k + 1); } }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    this.u = { ...skyUniforms(), uFogP: ENV.uFogP, uMist: ENV.uMist, uLong: { value: long }, uGrown: { value: 0 }, uLeft: { value: secs }, uSeed: { value: Math.random() * 40 }, uTime: { value: 0 } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: VERT, fragmentShader: FRAG, transparent: true, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }));
    // (its own z runs along the stroke, and the slope is a shear so that y(s) stays plain)
    const c = Math.cos(yaw), n = Math.sin(yaw);
    this.mesh.matrixAutoUpdate = false;
    this.mesh.matrix.set(c, 0, -n, x, 0, 1, slope, y, -n, 0, -c, z, 0, 0, 0, 1);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    scene.add(this.mesh);
  }

  /** Height of the stroke over or under a place, or null beside it. */
  at(px: number, pz: number, spare = 0.22): number | null {
    const x = px - this.x, z = pz - this.z, s = x * this.dx + z * this.dz, w = x * this.dz - z * this.dx;
    if (s < -BACK - spare || s > this.long + spare || Math.abs(w) > WIDE / 2 + spare) return null;
    return this.y + this.slope * Math.max(-BACK, Math.min(this.long, s));
  }

  /** False once it is gone. */
  update(dt: number): boolean {
    this.age += dt; this.t -= dt;
    this.u.uGrown.value = (this.long + 0.8) * Math.min(1, this.age / GROW);
    this.u.uLeft.value = this.t;
    return this.t > 0;
  }
  dispose(): void { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}

/** Room along the way of a stroke: how far it goes before a wall stops whoever walks on it. */
export function roomFor(world: World, x: number, y: number, z: number, yaw: number, slope: number, up: number): number {
  const dx = -Math.sin(yaw), dz = -Math.cos(yaw);
  for (let s = 0.4; s <= LONG; s += 0.2) {
    const h = y + slope * s;
    for (const k of [0.75, 1.5]) if (isSolid(world.getBlock(Math.floor(x + dx * s), Math.floor(h + k * up), Math.floor(z + dz * s)))) return s;
  }
  return LONG;
}

interface Walker { pos: Vec3; vel: Vec3; up: 1 | -1; onGround: boolean; clearFall(): void }
const TALL = 1.8;

/** Let someone stand on the strokes. Call it right after the body has moved, with
 *  where the feet were before. `free` says whether the body fits at a height. */
export function carry(p: Walker, bridges: readonly Bridge[], was: Vec3, wasGround: boolean, free: (y: number) => boolean): boolean {
  const up = p.up, soles = up > 0 ? p.pos.y : p.pos.y + TALL, before = up > 0 ? was.y : was.y + TALL;
  if (p.vel.y > 0.01) return false; // (on the way up it lets you through)
  for (const b of bridges) {
    const h = b.at(p.pos.x, p.pos.z);
    if (h === null) continue;
    const h0 = b.at(was.x, was.z) ?? h, d = (soles - h) * up, d0 = (before - h0) * up;
    const lands = d <= 0.02 && d0 >= -0.15, steps = d < 0 && d >= -STEP && wasGround;
    if (!lands && !steps) continue;
    const y = up > 0 ? h : h - TALL;
    if (!free(y)) continue;
    p.pos.y = y; p.vel.y = 0; p.onGround = true;
    p.clearFall();
    return true;
  }
  return false;
}
