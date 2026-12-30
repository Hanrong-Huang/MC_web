// The water of the Waterway, each stream lying on its own city's ground: one
// sheet for all channels, one for what falls off their ends and down the wall,
// and the two mill wheels. Three draws, no reflections rendered: the sheet
// shows the sky it would mirror.

import * as THREE from 'three';
import { ENV, FOG_GLSL, SKY_GLSL, TONE_GLSL } from '../../engine/gfx/Env';
import type { RiftMap } from '../build';

/** how deep it stands in a channel (blocks), and how fast it runs */
export const DEPTH = 0.3, FLOW = 4.5;

const NOISE = /* glsl */ `
float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }`;

export class CityWater {
  private mats: THREE.Material[] = [];
  private geos: THREE.BufferGeometry[] = [];

  constructor(private root: THREE.Group, map: RiftMap, private time: { value: number }) {
    this.sheets(map);
    this.falls(map);
    this.wheels(map);
  }

  private mesh(g: THREE.BufferGeometry, vertexShader: string, fragmentShader: string, o: Partial<THREE.ShaderMaterialParameters>, order = 0): void {
    const m = new THREE.ShaderMaterial({ uniforms: { ...(ENV as unknown as Record<string, THREE.IUniform>), uT: this.time }, vertexShader, fragmentShader, side: THREE.DoubleSide, ...o });
    const q = new THREE.Mesh(g, m);
    q.renderOrder = order;
    this.mats.push(m); this.geos.push(g);
    this.root.add(q);
  }

  private sheets(map: RiftMap): void {
    const at = map.all('water'), pos: number[] = [], own: number[] = [], ends: number[] = [], idx: number[] = [];
    for (let i = 0; i + 1 < at.length; i += 2) {
      const a = at[i], b = at[i + 1], up = a.yaw ?? 1, n = Math.max(1, Math.round((b.z - a.z) / 6)), first = pos.length / 3;
      for (let k = 0; k <= n; k++) for (const u of [0, 1]) { pos.push(u ? b.x : a.x, a.y + DEPTH * up, a.z + ((b.z - a.z) * k) / n); own.push(up, u * (b.x - a.x), b.x - a.x); ends.push(a.z, b.z); }
      for (let k = 0; k < n; k++) { const q = first + k * 2; idx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); }
    }
    if (!at.length) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aOwn', new THREE.Float32BufferAttribute(own, 3)); g.setAttribute('aEnds', new THREE.Float32BufferAttribute(ends, 2));
    g.setIndex(idx);
    this.mesh(g, /* glsl */ `
attribute vec3 aOwn; attribute vec2 aEnds; varying vec2 vEnds;
varying vec3 vW; varying vec3 vOwn; varying vec4 vFog;
${SKY_GLSL}
${FOG_GLSL}
void main() { vW = position; vOwn = aOwn; vEnds = aEnds; vFog = envFog(position); gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`, /* glsl */ `
varying vec2 vEnds;
varying vec3 vW; varying vec3 vOwn; varying vec4 vFog;
uniform float uT;
${SKY_GLSL}
${TONE_GLSL}
${NOISE}
void main() {
  vec2 q = floor(vec2(vW.x, vW.z - uT * ${FLOW.toFixed(1)}) * 8.0 + 0.5) / 8.0; // (as coarse as everything else here is painted)
  float a = n2(q * vec2(1.7, 0.5)), b = n2(q * vec2(4.3, 1.3) + 7.0), c = n2(q * vec2(0.8, 0.22) - vec2(3.0, uT * 0.4));
  vec3 to = vW - cameraPosition, V = normalize(to);
  float far = smoothstep(50.0, 8.0, length(to));
  vec3 N = normalize(vec3((a - 0.5) * 0.5 + (b - 0.5) * 0.35, vOwn.x, (b - 0.5) * 0.3 * far));
  vec3 sky = skyColor(reflect(V, N));
  float fres = 0.1 + 0.72 * pow(1.0 - abs(dot(V, N)), 3.0);
  vec3 col = mix(vec3(0.012, 0.04, 0.06), sky * 0.85 + vec3(0.01, 0.02, 0.04), fres);
  // long threads of foam, and froth along the walls
  float edge = min(vOwn.y, vOwn.z - vOwn.y);
  float foam = smoothstep(0.7, 0.84, a * 0.62 + c * 0.5) * (0.3 + 0.7 * step(0.45, b)) + step(edge + (b - 0.5) * 0.7, 0.3) * 0.6;
  col += vec3(0.36, 0.3, 0.33) * foam * (0.35 + 0.65 * far);
  // where it ends it breaks white: here you would go over
  float brink = min(vW.z - vEnds.x, vEnds.y - vW.z);
  col += vec3(0.62, 0.56, 0.6) * (step(brink + (b - 0.5) * 0.35, 0.42) * 0.9 + step(abs(brink - 0.85 + (a - 0.5) * 0.5), 0.12) * 0.4);
  // lamplight broken up on it
  col += vec3(1.1, 0.45, 0.13) * smoothstep(0.8, 0.97, b) * smoothstep(0.45, 0.8, c) * 0.8 * far;
  #ifndef POST
  col = shoulder(col);
  #endif
  gl_FragColor = vec4(mix(col, vFog.rgb, vFog.a), 1.0);
  #include <colorspace_fragment>
}`, {});
  }

  /** Off the edge and away, and down the wall before the hidden room. */
  private falls(map: RiftMap): void {
    const pos: number[] = [], own: number[] = [], idx: number[] = [], at = map.all('fall'), veil = map.all('veil'), LONG = 17;
    const strip = (n: number, p: (k: number, u: number) => [number, number, number], w: number, len: number, kind: number): void => {
      const first = pos.length / 3;
      for (let k = 0; k <= n; k++) for (const u of [0, 1]) { pos.push(...p(k / n, u)); own.push(u * w, (k / n) * len, kind, w); }
      for (let k = 0; k < n; k++) { const q = first + k * 2; idx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); }
    };
    for (let i = 0; i + 1 < at.length; i += 2) {
      const a = at[i], b = at[i + 1], up = a.yaw ?? 1;
      strip(7, (k, u) => [u ? b.x : a.x, a.y + up * (DEPTH - k * k * LONG), a.z + 1.9 * k * (2 - k)], b.x - a.x, LONG, 0);
    }
    for (let i = 0; i + 1 < veil.length; i += 2) {
      const a = veil[i], b = veil[i + 1];
      strip(3, (k, u) => [a.x + 0.35 * Math.sqrt(k), a.y + (b.y - a.y) * k, u ? b.z : a.z], Math.abs(b.z - a.z), Math.abs(b.y - a.y), 1);
    }
    if (!idx.length) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aOwn', new THREE.Float32BufferAttribute(own, 4));
    g.setIndex(idx);
    this.mesh(g, /* glsl */ `
attribute vec4 aOwn;
varying vec4 vOwn; varying vec4 vFog;
${SKY_GLSL}
${FOG_GLSL}
void main() { vOwn = aOwn; vFog = envFog(position); gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`, /* glsl */ `
varying vec4 vOwn; varying vec4 vFog;
uniform float uT;
${NOISE}
void main() {
  float wall = vOwn.z, v = vOwn.y, run = uT * mix(7.0, 3.4, wall);
  vec2 q = floor(vec2(vOwn.x, v) * 8.0 + 0.5) / 8.0;
  float a = n2(vec2(q.x * 3.1, v * 0.35 - run * 0.35)), b = n2(vec2(vOwn.x * 8.0 + 3.0, v * 1.1 - run * 1.1));
  float s = a * 0.65 + b * 0.35;
  vec3 c = mix(vec3(0.16, 0.13, 0.2), vec3(0.95, 0.72, 0.68), smoothstep(0.35, 0.85, s));
  float edge = smoothstep(0.0, 0.3, min(vOwn.x, vOwn.w - vOwn.x) + b * 0.12);
  float thin = mix(smoothstep(17.0, 3.0, v + b * 5.0), 0.86, wall);
  float k = (0.35 + 0.6 * smoothstep(0.25, 0.7, s)) * edge * thin * (1.0 - vFog.a);
  gl_FragColor = vec4(c, k);
  #include <colorspace_fragment>
}`, { transparent: true, depthWrite: false }, 2);
  }

  /** Mill wheels, turned by the race under them. */
  private wheels(map: RiftMap): void {
    const at = map.all('wheel');
    if (!at.length) return;
    const pos: number[] = [], nor: number[] = [], shade: number[] = [], R = 4.6;
    const beam = (w: number, h: number, d: number, y: number, x: number, turn: number, tone: number): void => { // a box at radius y, turned about the axle (x)
      const b = new THREE.BoxGeometry(w, h, d).toNonIndexed();
      b.translate(x, y, 0); b.rotateX(turn);
      pos.push(...b.attributes.position.array); nor.push(...b.attributes.normal.array);
      for (let i = 0; i < b.attributes.position.count; i++) shade.push(tone);
      b.dispose();
    };
    const N = 12;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      beam(2, 0.9, 0.14, R + 0.1, 0, a, 0.8);
      for (const x of [-0.95, 0.95]) { beam(0.16, 0.34, (2 * Math.PI * R) / N + 0.1, R - 0.35, x, a, 0.6); if (i % 2 === 0) beam(0.18, R, 0.26, R / 2, x, a, 0.7); }
    }
    beam(2.9, 0.7, 0.7, 0, 0, 0, 0.5);
    const base = new THREE.BufferGeometry(), g = new THREE.InstancedBufferGeometry();
    base.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('position', base.attributes.position);
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('aTone', new THREE.Float32BufferAttribute(shade, 1));
    g.setAttribute('iAt', new THREE.InstancedBufferAttribute(new Float32Array(at.flatMap((s) => [s.x, s.y, s.z, s.yaw ?? 1])), 4));
    g.instanceCount = at.length;
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(at[0].x + 11, 57, at[0].z), 24);
    this.mesh(g, /* glsl */ `
attribute vec4 iAt; attribute float aTone;
uniform float uT; uniform vec3 uAmbient; uniform vec3 uFillHigh; uniform vec3 uKeyCol; uniform vec3 uKeyDir;
varying vec3 vCol; varying vec4 vFog;
${SKY_GLSL}
${FOG_GLSL}
void main() {
  float t = uT * 0.55 * iAt.w, s = sin(t), c = cos(t);
  mat2 r = mat2(c, -s, s, c);
  vec3 p = position, n = normal;
  p.yz = r * p.yz; n.yz = r * n.yz;
  vec3 wp = p + iAt.xyz;
  vec3 light = uAmbient * 1.6 + uFillHigh * (0.45 + 0.3 * n.y) + uKeyCol * max(dot(n, uKeyDir), 0.0) * 0.5 + vec3(0.3, 0.16, 0.07);
  vCol = vec3(0.17, 0.085, 0.045) * aTone * light * (abs(normal.x) > 0.5 ? 1.25 : 0.95); vFog = envFog(wp);
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`, /* glsl */ `
varying vec3 vCol; varying vec4 vFog;
void main() { gl_FragColor = vec4(mix(vCol, vFog.rgb, vFog.a), 1.0);
  #include <colorspace_fragment>
}`, { side: THREE.FrontSide });
  }

  dispose(): void { for (const m of this.mats) m.dispose(); for (const g of this.geos) g.dispose(); }
}
