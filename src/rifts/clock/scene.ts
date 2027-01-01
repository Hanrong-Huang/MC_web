// What stands about in the tower and is never touched: wheels in their recesses,
// dead clocks, the light of lamps and of the great face, dust, the lava round
// the foot, and the light dial, which lies on the wall behind you and shows the
// hour wherever you are. Batches (draw.ts) for what is near, shaders for the rest.

import * as THREE from 'three';
import { clamp01, damp, smooth } from '../../engine/ease';
import { ENV, FOG_GLSL, SKY_GLSL, STILL_GLSL } from '../../engine/gfx/Env';
import type { Air } from '../run/Level';
import type { Run } from '../run/Run';
import { T, type Draw } from './draw';
import { bayAt } from './map';
import { baseAt, HOUR, lookAt, R, rnd, ROUND, TOP, WALL } from './plan';
import type { Time } from './time';

type Three = [number, number, number];
/** the air at heights: fog, top, low, ambient, sky */
const AIRS: [number, Three, Three, Three, Three, Three][] = [
  [8, [0.3, 0.085, 0.03], [0.05, 0.022, 0.03], [0.9, 0.27, 0.05], [0.25, 0.16, 0.12], [0.8, 0.55, 0.4]],
  [30, [0.17, 0.1, 0.06], [0.04, 0.035, 0.045], [0.6, 0.2, 0.06], [0.23, 0.21, 0.165], [0.72, 0.66, 0.52]],
  [50, [0.1, 0.06, 0.055], [0.03, 0.025, 0.05], [0.34, 0.12, 0.06], [0.18, 0.145, 0.145], [0.7, 0.58, 0.5]],
  [70, [0.085, 0.085, 0.1], [0.03, 0.04, 0.065], [0.22, 0.12, 0.1], [0.19, 0.2, 0.215], [0.62, 0.62, 0.66]],
  [90, [0.1, 0.14, 0.2], [0.05, 0.08, 0.14], [0.14, 0.12, 0.15], [0.2, 0.235, 0.29], [0.6, 0.7, 0.85]],
  [TOP, [0.07, 0.1, 0.17], [0.03, 0.05, 0.11], [0.42, 0.14, 0.06], [0.24, 0.28, 0.35], [0.6, 0.7, 0.86]],
];
const c3 = (): THREE.Color => new THREE.Color();
export const newAir = (): Air => ({ fog: c3(), top: c3(), low: c3(), ambient: c3(), sky: c3(), key: c3(), dir: new THREE.Vector3(0.3, 0.8, 0.5).normalize(), near: 24, far: 74 });
export function airAt(y: number, a: Air): void {
  let i = 0;
  while (i < AIRS.length - 2 && y > AIRS[i + 1][0]) i++;
  const p = AIRS[i], q = AIRS[i + 1], k = clamp01((y - p[0]) / (q[0] - p[0])), out = [a.fog, a.top, a.low, a.ambient, a.sky];
  for (let j = 0; j < 5; j++) { const u = p[j + 1] as Three, v = q[j + 1] as Three; out[j].setRGB(u[0] + (v[0] - u[0]) * k, u[1] + (v[1] - u[1]) * k, u[2] + (v[2] - u[2]) * k); }
}

const env = (own: Record<string, THREE.IUniform>): Record<string, THREE.IUniform> => ({ ...(ENV as unknown as Record<string, THREE.IUniform>), ...own });

export class Scene {
  readonly root = new THREE.Group();
  private time = { value: 0 };
  private hand = { value: new THREE.Vector4(0, 0, 0, 0) };
  private dial: THREE.Mesh;
  private dialY = 0;
  private mats: THREE.Material[] = [];
  /** how bright the light dial is asked to be (the key shows it for a moment) */
  ask = 0;
  /** how bright it is when nobody asks */
  low = 0.13;
  private lit = 0.3;
  /** clocks that go again (after the keeper): how far up the tower it has come */
  alive = 0;

  constructor(private run: Run) {
    run.scene.add(this.root);
    this.dial = this.makeDial();
    this.shafts(); this.dust(); this.lava();
  }

  private add(g: THREE.BufferGeometry, m: THREE.Material, order = 0): THREE.Mesh { const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = order; this.mats.push(m); this.root.add(o); return o; }

  /** A dial of light thrown on the wall behind the player: a piece of a cylinder. */
  private makeDial(): THREE.Mesh {
    const pos: number[] = [], idx: number[] = [], N = 20, W = 6.6, r = WALL - 1.55;
    for (let i = 0; i <= N; i++) { const u = (i / N * 2 - 1) * W, a = u / R; for (const v of [-W, W]) pos.push(Math.sin(a) * r, v, -Math.cos(a) * r); }
    for (let i = 0; i < N; i++) { const q = i * 2; idx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    return this.add(g, new THREE.ShaderMaterial({ uniforms: { uH: this.hand, uStill: ENV.uStill }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
varying vec2 vP;
void main() { vP = vec2(atan(position.x, -position.z) * ${R.toFixed(1)}, position.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`, fragmentShader: /* glsl */ `
${STILL_GLSL}
varying vec2 vP;
uniform vec4 uH; // hour angle, minute angle, strength, which way
float hand(float a, float len, float w) { vec2 d = vec2(sin(a), cos(a)); float l = dot(vP, d), o = abs(vP.x * d.y - vP.y * d.x); return smoothstep(w, w * 0.45, o * (0.6 + 0.6 * l / len)) * step(-0.7, l) * step(l, len); }
void main() {
  float r = length(vP), a = atan(vP.x, vP.y), q = a / 0.5235988;
  float f = abs(fract(q + 0.5) - 0.5) * 0.5236 * r, big = step(abs(fract(q / 3.0 + 0.5) - 0.5), 0.17);
  float ring = smoothstep(0.1, 0.03, abs(r - 6.05)) * 0.8 + smoothstep(0.08, 0.03, abs(r - 5.75)) * 0.5;
  float tick = step(4.7 - big * 0.5, r) * step(r, 5.55) * smoothstep(0.1 + 0.09 * big, 0.04, f);
  // the part of the round the minute hand has just swept
  float back = mod((uH.y - a) * (uH.w >= 0.0 ? 1.0 : -1.0), 6.2831853), sweep = exp(-back * 1.5) * step(r, 5.6) * abs(uH.w) * 0.34;
  float h = max(hand(uH.x, 3.1, 0.3), hand(uH.y, 5.0, 0.2));
  float v = max(max(ring, tick), h * 1.25) + sweep + 0.05 * step(r, 6.1);
  vec3 c = mix(vec3(1.0, 0.7, 0.34), vec3(0.45, 0.7, 1.0), step(uH.w, -0.05) * min(1.0, -uH.w * 1.6));
  gl_FragColor = vec4(still(c * v * uH.z), 1.0);
  #include <colorspace_fragment>
}` }), 2);
  }

  /** Light falling in from the great face: long slanting sheets along the wall. */
  private shafts(): void {
    const n = 80, at = new Float32Array(n * 4), k = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      const s = -30 + i * 9.1 + rnd(i, 1) * 5, y = baseAt(s) - 2;
      at.set([s, y, R + 2.1 + rnd(i, 2) * 1.2, 13 + rnd(i, 3) * 3], i * 4);
      k.set([1 + rnd(i, 4) * 1.7, 0.5 + rnd(i, 5) * 0.5, y / TOP, i], i * 4);
    }
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('iA', new THREE.InstancedBufferAttribute(at, 4)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(k, 4)); g.instanceCount = n;
    this.add(g, new THREE.ShaderMaterial({ uniforms: { uT: this.time, uStill: ENV.uStill }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: /* glsl */ `
attribute vec4 iA; attribute vec4 iB;
uniform float uT;
varying vec2 vP; varying vec3 vC;
void main() {
  vP = position.xy;
  float s = iA.x + position.x * iB.x * (1.25 - 0.4 * position.y) + position.y * 5.0, a = s / ${R.toFixed(1)};
  vec3 wp = vec3(sin(a) * iA.z, iA.y + position.y * iA.w, -cos(a) * iA.z);
  // only the storey you are on
  float d = abs(wp.y - position.y * iA.w + 4.0 - cameraPosition.y);
  float on = smoothstep(16.0, 8.0, d) * (0.75 + 0.25 * sin(uT * 0.35 + iB.w * 2.0));
  vC = mix(vec3(1.0, 0.6, 0.27), vec3(0.55, 0.75, 1.0), smoothstep(0.3, 0.75, iB.z)) * iB.y * on;
  gl_Position = on < 0.01 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`, fragmentShader: /* glsl */ `
${STILL_GLSL}
varying vec2 vP; varying vec3 vC;
void main() { float a = (1.0 - vP.x * vP.x) * smoothstep(0.0, 0.35, vP.y) * smoothstep(1.0, 0.7, vP.y) * 0.17; gl_FragColor = vec4(still(vC * a), 1.0);
  #include <colorspace_fragment>
}` }), 3);
  }

  /** Dust in the light, and cinders from below: in a box about the player. */
  private dust(): void {
    const n = 90, a = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) a.set([rnd(i, 1, 5), rnd(i, 2, 5), rnd(i, 3, 5), rnd(i, 4, 5)], i * 4);
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('iA', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = n;
    this.add(g, new THREE.ShaderMaterial({ uniforms: { uT: this.time, uH: this.hand, uStill: ENV.uStill }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: /* glsl */ `
attribute vec4 iA;
uniform float uT;
varying vec2 vP; varying vec3 vC;
void main() {
  vP = position.xy;
  vec3 box = vec3(30.0, 18.0, 30.0), f = (inverse(viewMatrix) * vec4(0.0, 0.0, -17.0, 1.0)).xyz;
  float ember = step(0.72, iA.w), ph = iA.x * 40.0;
  vec3 p = iA.xyz * box + vec3(sin(uT * 0.4 + ph) * 0.9, uT * mix(-0.16, 0.7, ember), cos(uT * 0.33 + ph) * 0.9), o = f - box * 0.5;
  p = o + mod(p - o, box);
  float e = smoothstep(9.0, 6.5, abs(p.y - f.y)) * (0.5 + 0.5 * sin(uT * (1.0 + iA.y) + ph));
  vC = mix(vec3(0.75, 0.68, 0.55), vec3(1.5, 0.5, 0.12), ember) * e * mix(0.34, 0.9 * smoothstep(80.0, 20.0, p.y), ember);
  vec4 v = viewMatrix * vec4(p, 1.0);
  v.xy += position.xy * mix(0.05, 0.045, ember);
  gl_Position = projectionMatrix * v;
}`, fragmentShader: /* glsl */ `
${STILL_GLSL}
varying vec2 vP; varying vec3 vC;
void main() { gl_FragColor = vec4(still(vC * smoothstep(1.0, 0.2, length(vP))), 1.0);
  #include <colorspace_fragment>
}` }), 4);
  }

  /** The lava: inside at the bottom of the shaft, and a sea of it round the tower. */
  private lava(): void {
    const g = new THREE.RingGeometry(0, 240, 48, 6); g.rotateX(-Math.PI / 2); g.translate(0, 3.2, 0);
    this.add(g, new THREE.ShaderMaterial({ uniforms: env({ uT: this.time }), vertexShader: /* glsl */ `
varying vec3 vW; varying vec4 vFog;
${SKY_GLSL}
${FOG_GLSL}
void main() { vW = position; vFog = envFog(position); vFog.a *= 0.55; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`, fragmentShader: /* glsl */ `
${STILL_GLSL}
varying vec3 vW; varying vec4 vFog;
uniform float uT;
float h(vec2 p) { return fract(sin(dot(p, vec2(12.98, 78.23))) * 43758.5); }
float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
void main() {
  vec2 p = floor(vW.xz * 2.0) / 2.0 * 0.23;
  float v = n(p + uT * 0.05) * 0.6 + n(p * 2.7 - uT * 0.09) * 0.4;
  vec3 c = mix(vec3(1.7, 0.42, 0.05), vec3(0.24, 0.045, 0.03), smoothstep(0.35, 0.66, v));
  gl_FragColor = vec4(still(mix(c, vFog.rgb, vFog.a)), 1.0);
  #include <colorspace_fragment>
}` }));
  }

  /** Everything near (s, y): wheels, dead clocks, the lamps' light. */
  props(d: Draw, s: number, y: number, time: Time): void {
    const n0 = Math.floor((s - 21) / HOUR), n1 = Math.floor((s + 21) / HOUR);
    for (let n = n0; n <= n1; n++) for (let k = -1; k <= 1; k++) {
      const m = n + k * 12, S = m * HOUR, base = baseAt(S + HOUR / 2);
      if (m < -4 || m > 51 || Math.abs(base + 4 - y) > 15) continue;
      const mid = S + HOUR / 2 + 1.1, bay = bayAt(m), look = lookAt(S + HOUR / 2), warm = look === 'face' ? 0.25 : 1;
      d.light = 0.75;
      // the lamp on the pier
      d.glowAt(S + 1.1, base + 5.5, WALL - 2.1, 2.5, 0.42 * (0.35 + 0.65 * warm), 0.26 * (0.7 + 0.3 * warm), 0.1 + 0.2 * (1 - warm));
      if (look === 'candle') d.glowAt(S + 1.1, base + 6.6, WALL - 1.1, 0.6, 1.5, 0.8, 0.28, 1);
      if (bay === 'wheels') this.wheels(d, m, mid, base, time.h * 1.9);
      else if (bay === 'clock') this.clock(d, m, mid, base, time);
      else if (bay === 'pipes') { const q = time.h * 2.6; d.gear(T.brass, mid - 1.5, base + 5.4, WALL + 0.4, 1.7, 0.6, q); d.gear(T.brass_old, mid + 1.42, base + 4.2, WALL + 0.4, 1.4, 0.5, -q * 1.7 / 1.4 + 0.2); }
    }
  }

  wheels(d: Draw, m: number, s: number, y: number, q: number): void {
    const a = rnd(m, 1, 8), r1 = 2.5 + a * 0.8, r2 = 1.35 + rnd(m, 2, 8) * 0.5, r3 = 1.05, D = WALL + 1.5;
    const x1 = s - 1.6, y1 = y + 3.9, u = 0.5 + a * 0.5, x2 = x1 + Math.cos(u) * (r1 + r2) * 0.955, y2 = y1 + Math.sin(u) * (r1 + r2) * 0.955, x3 = x2 + Math.cos(-1.2) * (r2 + r3) * 0.95, y3 = y2 + Math.sin(-1.2) * (r2 + r3) * 0.95;
    d.light = 0.8; d.gear(T.brass, x1, y1, D, r1, 0.6, q); d.gear(T.brass_old, x2, y2, D - 0.05, r2, 0.5, -q * r1 / r2 + 0.13); d.gear(T.brass, x3, y3, D + 0.05, r3, 0.5, q * r1 / r3);
    d.gear(T.iron, x1 + 1.2, y1 + 2.6, D + 0.55, 2.1, 0.4, -q * 0.6);
    // what hangs from them: a weight on a chain, going down with the hour
    const w = 2.4 + 1.5 * Math.sin(q * 0.31 + m), top = y + 8.6, wx = s - 4.1;
    for (let h = top; h > y + w + 0.6; h -= 0.62) d.box(T.iron, wx, h, WALL - 0.4, 0.12, 0.46, 0.12);
    d.box(T.brass, wx, y + w, WALL - 0.4, 0.62, 1.3, 0.62); d.box(T.brass_old, wx, y + w + 0.75, WALL - 0.4, 0.36, 0.25, 0.36);
  }

  /** A clock that stopped, each at an hour of its own. */
  clock(d: Draw, m: number, s: number, y: number, time: Time): void {
    const cy = y + 4.7, r = WALL + 1.6, go = this.alive > y ? 1 : 0, h = go ? this.time.value * 0.25 : rnd(m, 5, 9) * 12, a = h / 12 * 6.2832, b = h * 6.2832;
    d.light = 0.8; d.gear(T.brass, s, cy, r + 0.2, 2.9, 0.4, 0);
    d.glowing = go ? 0.85 : 0.22; d.box(T.dial, s, cy, r, 3.6, 3.6, 0.3); d.box(T.dial, s, cy, r + 0.01, 3.6, 3.6, 0.3, 0.785); d.glowing = 0;
    for (let i = 0; i < 12; i++) { const q = i / 12 * 6.2832; d.box(T.iron, s + Math.sin(q) * 1.95, cy + Math.cos(q) * 1.95, r - 0.18, 0.16, i % 3 ? 0.36 : 0.6, 0.12, -q); }
    d.box(T.brass_old, s + Math.sin(a) * 0.55, cy + Math.cos(a) * 0.55, r - 0.26, 0.26, 1.5, 0.12, -a); d.box(T.brass_old, s + Math.sin(b) * 0.8, cy + Math.cos(b) * 0.8, r - 0.32, 0.18, 2.1, 0.12, -b);
    d.box(T.case, s, y + 0.9, r, 2.4, 1.8, 0.6); const p = go ? Math.sin(this.time.value * 3.1) * 0.4 : 0.12;
    d.box(T.brass, s + Math.sin(p) * 1.3, cy - 2.6 - Math.cos(p) * 0.4, r - 0.3, 0.5, 0.5, 0.14); void time;
  }

  update(dt: number, time: Time, s: number, y: number, show: boolean): void {
    this.time.value += dt;
    this.ask = Math.max(0, this.ask - dt);
    const want = !show ? 0 : this.ask > 0 ? 0.85 : this.low + 0.62 * time.cold;
    this.lit = damp(this.lit, want, this.ask > 0 ? 9 : 4, dt);
    this.dialY = Math.abs(this.dialY - y) > 14 ? y : damp(this.dialY, y, 3, dt);
    const cam = this.run.view.shot ? this.run.view.yaw() : -s / R;
    this.dial.rotation.y = cam; this.dial.position.y = this.dialY + 5.2; this.dial.visible = this.lit > 0.02;
    this.hand.value.set((time.h / 12) * 6.2832, time.h * 6.2832, smooth(this.lit) * 0.9 + this.lit * 0.1, time.flow > 0 ? time.flow * 0.3 : time.flow * 0.6);
  }

  dispose(): void { this.root.removeFromParent(); this.root.traverse((o) => { (o as THREE.Mesh).geometry?.dispose(); }); for (const m of this.mats) m.dispose(); }
}
export { ROUND };
