// The way you have just walked, and the blade of ink it turns into. While the
// brush is out it lies behind you as a thin line; brushed back in time it stands
// up, from your feet to where the line began, cuts whoever is in its way, and
// where the way closes on itself everybody inside.

import * as THREE from 'three';
import { ENV, FOG_GLSL, SKY_GLSL } from '../engine/gfx/Env';
import { skyUniforms } from '../engine/gfx/Sky';
import { damp } from '../engine/ease';

const EVERY = 0.1, MOST = 56, NEAR = 1.7;
export interface Step { x: number; y: number; z: number }

/** The last five and a half seconds of your way, a point each tenth of a second. */
export class Way {
  list: Step[] = [];
  private t = 0;
  note(dt: number, x: number, y: number, z: number): void {
    const l = this.list[0];
    if (l && Math.abs(l.x - x) + Math.abs(l.y - y) + Math.abs(l.z - z) > 6) this.list.length = 0; // (somewhere else altogether)
    if ((this.t -= dt) > 0) return;
    this.t = Math.max(0, this.t + EVERY);
    this.list.unshift({ x, y, z });
    if (this.list.length > MOST) this.list.length = MOST;
  }
  clear(): void { this.list.length = 0; }
  /** from your feet back, without the places where you stood still; how long it is */
  drawn(): { way: Step[]; long: number } {
    const way: Step[] = [];
    let long = 0;
    for (const p of this.list) {
      const l = way[way.length - 1], d = l ? Math.hypot(p.x - l.x, p.y - l.y, p.z - l.z) : 1;
      if (d < 0.16) continue;
      if (l) long += d;
      way.push(p);
    }
    return { way, long };
  }
}

/** The widest loop in a way (seen from above): its corners, or null. */
export function loopOf(way: readonly Step[]): Step[] | null {
  let best: Step[] | null = null, most = 2.5;
  for (let i = 0; i < way.length; i++) {
    let far = 0;
    for (let j = i + 1; j < way.length; j++) {
      far += Math.hypot(way[j].x - way[j - 1].x, way[j].z - way[j - 1].z);
      if (far < 5 || Math.hypot(way[i].x - way[j].x, way[i].z - way[j].z) > NEAR || Math.abs(way[i].y - way[j].y) > 2.5) continue;
      const c = way.slice(i, j + 1);
      let a = 0;
      for (let k = 0; k < c.length; k++) { const p = c[k], q = c[(k + 1) % c.length]; a += p.x * q.z - q.x * p.z; }
      a = Math.abs(a) / 2;
      if (a > most) { most = a; best = c; }
    }
  }
  return best;
}
export function inside(loop: readonly Step[], x: number, z: number): boolean {
  let c = false;
  for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) {
    const a = loop[i], b = loop[j];
    if ((a.z > z) !== (b.z > z) && x < (b.x - a.x) * (z - a.z) / (b.z - a.z) + a.x) c = !c;
  }
  return c;
}

const VERT = /* glsl */ `
attribute vec2 aS;  // how far along, which edge
varying vec2 vS; varying vec4 vFog;
uniform float uHead; uniform float uBlade; uniform float uAge;
${SKY_GLSL}${FOG_GLSL}
void main() {
  vec3 p = position;
  // where it has passed it stands up at once, and sinks again behind
  float past = (uHead - aS.x) / 3.2, up = uBlade * smoothstep(-0.05, 0.12, past) * (1.0 - smoothstep(0.55, 1.6, past));
  p.y += (aS.y > 0.5 ? 1.0 : 0.0) * (0.05 + 1.35 * up);
  vS = aS;
  vFog = envFog(p);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;
const FRAG = /* glsl */ `
varying vec2 vS; varying vec4 vFog;
uniform float uHead; uniform float uBlade; uniform float uK; uniform float uLong; uniform float uSeed;
float h1(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h1(i), h1(i + vec2(1.0, 0.0)), f.x), mix(h1(i + vec2(0.0, 1.0)), h1(i + vec2(1.0, 1.0)), f.x), f.y); }
void main() {
  // on the grid of the blocks' own pixels
  float s = floor(vS.x * 16.0) / 16.0, v = floor(vS.y * 12.0) / 12.0, hair = n2(vec2(s * 0.9 + uSeed, v * 9.0));
  float dry = smoothstep(uLong * 0.55, uLong, s);
  if (uBlade > 0.5) {
    if (s > uHead) discard;
    if (hair < 0.16 + 0.5 * v * v + 0.3 * dry) discard;
    if (hair > uK) discard;
  } else if (n2(vec2(s * 2.0 + uSeed, 3.0)) + 0.25 * dry > uK + 0.15) discard;
  vec3 c = mix(vec3(0.014, 0.016, 0.024), vec3(0.09, 0.14, 0.2), uBlade * smoothstep(0.55, 0.95, v));
  c += vec3(0.42, 0.52, 0.6) * uBlade * step(abs(uHead - s), 0.18);
  gl_FragColor = vec4(mix(c, vFog.rgb, vFog.a), 1.0);
  #include <colorspace_fragment>
}`;

/** How long the blade takes over the whole way, and to go. */
const RUN = 0.34, GO = 0.42;

export class Ribbon {
  private mesh: THREE.Mesh;
  private pos = new Float32Array((MOST + 1) * 6);
  private along = new Float32Array((MOST + 1) * 4);
  private geo = new THREE.BufferGeometry();
  private u = { ...skyUniforms(), uHead: { value: 0 }, uBlade: { value: 0 }, uAge: { value: 0 }, uK: { value: 0 }, uLong: { value: 1 }, uSeed: { value: 0 }, uFogP: ENV.uFogP, uMist: ENV.uMist };
  /** the blade: seconds since it began, or -1 */
  private t = -1;
  private k = 0;

  constructor(scene: THREE.Scene) {
    const idx: number[] = [];
    for (let i = 1; i <= MOST; i++) { const k = i * 2; idx.push(k - 2, k - 1, k, k, k - 1, k + 1); }
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('aS', new THREE.BufferAttribute(this.along, 2).setUsage(THREE.DynamicDrawUsage));
    this.geo.setIndex(idx);
    this.geo.setDrawRange(0, 0);
    this.mesh = new THREE.Mesh(this.geo, new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 2;
    scene.add(this.mesh);
  }

  /** `flat`: a line lying on the ground, a hand wide; else both edges over one another. */
  private lay(way: readonly Step[], flat: boolean): number {
    const n = Math.min(way.length, MOST + 1), P = this.pos, S = this.along;
    let s = 0;
    for (let i = 0; i < n; i++) {
      const p = way[i], a = way[Math.max(0, i - 1)], b = way[Math.min(n - 1, i + 1)], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1, w = flat ? 0.055 : 0;
      if (i) s += Math.hypot(p.x - a.x, p.y - a.y, p.z - a.z);
      const y = p.y + (flat ? 0.02 : 0.03);
      P[i * 6] = p.x - dz / l * w; P[i * 6 + 1] = y; P[i * 6 + 2] = p.z + dx / l * w;
      P[i * 6 + 3] = p.x + dz / l * w; P[i * 6 + 4] = y; P[i * 6 + 5] = p.z - dx / l * w;
      S[i * 4] = s; S[i * 4 + 1] = 0; S[i * 4 + 2] = s; S[i * 4 + 3] = flat ? 0 : 1;
    }
    this.geo.getAttribute('position').needsUpdate = true; this.geo.getAttribute('aS').needsUpdate = true;
    this.geo.setDrawRange(0, Math.max(0, (n - 1) * 6));
    this.u.uLong.value = Math.max(1, s);
    return s;
  }

  /** The way behind you, as long as it may become a blade. */
  trace(dt: number, way: readonly Step[], show: boolean): void {
    if (this.t >= 0) return;
    this.k = damp(this.k, show ? 1 : 0, show ? 6 : 9, dt);
    this.mesh.visible = this.k > 0.03 && way.length > 1;
    if (!this.mesh.visible) return;
    this.lay(way, true);
    this.u.uBlade.value = 0; this.u.uK.value = this.k;
  }

  private long = 0;
  cut(way: readonly Step[]): void {
    this.long = this.lay(way, false);
    this.t = 0;
    this.u.uBlade.value = 1; this.u.uK.value = 1; this.u.uHead.value = 0; this.u.uSeed.value = Math.random() * 30;
    this.mesh.visible = true;
  }
  /** How far along the way the blade has come, or -1 when there is none. */
  update(dt: number): number {
    if (this.t < 0) return -1;
    this.t += dt;
    const k = Math.min(1, this.t / RUN), head = (this.long + 3.4) * (k * (1.6 - 0.6 * k));
    this.u.uHead.value = head;
    this.u.uK.value = 1 - Math.max(0, (this.t - RUN) / GO);
    if (this.t > RUN + GO) { this.t = -1; this.k = 0; this.mesh.visible = false; return -1; }
    return head;
  }
  get busy(): boolean { return this.t >= 0; }
  hide(): void { this.t = -1; this.k = 0; this.mesh.visible = false; }
  dispose(): void { this.mesh.removeFromParent(); this.geo.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}
