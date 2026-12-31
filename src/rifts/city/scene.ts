// What is in the air of the Inverted City and never touched: the sun going down
// between the two cities, their far quarters, strings of lanterns over the
// streets, lanterns let go by either city (each rises its own way), petals and
// leaves, embers, and the light in the gates. All of it is moved by shaders; a
// frame costs a few uniforms.

import * as THREE from 'three';
import { ENV, FOG_GLSL, SKY_GLSL, TONE_GLSL } from '../../engine/gfx/Env';
import type { Run } from '../run/Run';
import { CITY_AIR } from './air';
import { HIGH, LOW, rnd } from './kit';
import { CityWater } from './water';

const MID = (LOW + HIGH) / 2;
/** the far quarters repeat after this many blocks (a multiple of their spacing) */
const ROW = 667;
/** where the sun goes down: a little left of the way ahead, where the void lies open */
const SUN = new THREE.Vector3(CITY_AIR.dir.x, 0.045, CITY_AIR.dir.z).normalize().multiplyScalar(700);
const ROLL = /* glsl */ `
uniform float uRoll;
vec3 rolled(vec3 w) { float c = cos(uRoll), s = sin(uRoll); vec2 q = w.xy - vec2(48.5, ${MID.toFixed(1)}); return vec3(vec2(48.5, ${MID.toFixed(1)}) + vec2(q.x * c - q.y * s, q.x * s + q.y * c), w.z); }`;
type Uniforms = Record<string, THREE.IUniform>;
const env = (own: Uniforms): Uniforms => ({ ...(ENV as unknown as Uniforms), ...own });

export const LAMP_FRAG = /* glsl */ `
${SKY_GLSL}
${TONE_GLSL}
varying vec3 vCol; varying float vH; varying float vRib; varying vec4 vFog;
void main() {
  // paper lit from inside: brightest round the flame, darker at the hoops and caps
  float cap = step(0.44, abs(vH));
  float k = mix(0.95 - 1.5 * vH * vH, 0.1, cap) * (0.84 + 0.16 * step(0.16, fract(vRib)));
  vec3 c = vCol * k + vec3(1.0, 0.6, 0.2) * 0.14 * (1.0 - cap) * exp(-vH * vH * 14.0);
  #ifndef POST
  c = shoulder(c);
  #endif
  gl_FragColor = vec4(mix(c, vFog.rgb, vFog.a), 1.0);
  #include <colorspace_fragment>
}`;

/** A paper lantern: six sides, bulging, caps at the ends (36 triangles). */
export function lampGeometry(): THREE.BufferGeometry {
  const pos: number[] = [], idx: number[] = [], rings = [[-0.5, 0.16], [-0.42, 0.24], [0, 0.4], [0.42, 0.24], [0.5, 0.16]];
  rings.forEach(([y, r]) => { for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; pos.push(Math.cos(a) * r, y, Math.sin(a) * r); } });
  for (let k = 0; k < rings.length - 1; k++) for (let i = 0; i < 6; i++) {
    const a = k * 6 + i, b = k * 6 + ((i + 1) % 6);
    idx.push(a, a + 6, b, b, a + 6, b + 6);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}
export function instanced(base: THREE.BufferGeometry, n: number, attrs: Record<string, [Float32Array, number]>): THREE.InstancedBufferGeometry {
  const g = new THREE.InstancedBufferGeometry();
  g.index = base.index;
  for (const k of Object.keys(base.attributes)) g.setAttribute(k, base.attributes[k]);
  for (const [k, [a, size]] of Object.entries(attrs)) g.setAttribute(k, new THREE.InstancedBufferAttribute(a, size));
  g.instanceCount = n;
  return g;
}
const quad = (w = 1, h = 1): THREE.BufferGeometry => new THREE.PlaneGeometry(w, h);

export class CityScene {
  private root = new THREE.Group();
  private time = { value: 0 };
  private sun: THREE.Mesh | null = null;
  /** how far the rest of the city has been turned round the way (radians): only its other side sees it turn */
  readonly roll = { value: 0 };
  private eye: THREE.Vector3;
  private mats: THREE.Material[] = [];
  private water: CityWater | null = null;
  /** the light that leads out, dark until the city is won */
  private out: THREE.Mesh | null = null;

  /** `under`: seen from between the weights, at night (under/) */
  constructor(private run: Run, under = false) {
    this.eye = run.host.renderer.camera.position;
    run.scene.add(this.root);
    if (!under) { this.sun = this.sunset(); this.sun.rotation.y = Math.atan2(-SUN.x, -SUN.z); }
    this.quarters();
    if (under) { this.adrift(); this.embers(); return; }
    this.ropes();
    this.adrift();
    this.petals();
    this.embers();
    this.gates();
    this.water = new CityWater(this.root, run.map, this.time);
  }

  /** The gate at the far end: lit, or only a frame. */
  way(open: boolean): void { if (this.out) this.out.visible = open; }

  update(dt: number): void {
    this.time.value += dt;
    this.sun?.position.copy(this.eye).add(SUN);
  }

  dispose(): void {
    this.water?.dispose();
    this.root.removeFromParent();
    this.root.traverse((o) => { (o as THREE.Mesh).geometry?.dispose(); });
    for (const m of this.mats) m.dispose();
  }

  private mat(vertexShader: string, fragmentShader: string, o: Partial<THREE.ShaderMaterialParameters> = {}, own: Uniforms = {}): THREE.ShaderMaterial {
    const m = new THREE.ShaderMaterial({ uniforms: env({ uT: this.time, ...own }), vertexShader, fragmentShader, ...o });
    this.mats.push(m);
    return m;
  }
  private add(g: THREE.BufferGeometry, m: THREE.Material, order = 0): THREE.Mesh {
    const o = new THREE.Mesh(g, m);
    o.frustumCulled = false; // (moved in the shader, or all around)
    o.renderOrder = order;
    this.root.add(o);
    return o;
  }

  /** The sun on the horizon at the end of the street, with bars of cloud over it. */
  private sunset(): THREE.Mesh {
    return this.add(quad(1500, 760), this.mat(/* glsl */ `
varying vec2 vP;
void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`, /* glsl */ `
varying vec2 vP;
uniform float uT;
float n1(float x) { float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(fract(sin(i * 91.7) * 4375.5), fract(sin((i + 1.0) * 91.7) * 4375.5), f); }
void main() {
  float r = length(vP * vec2(1.0, 1.04));
  // thin clouds, mirrored over the horizon as everything here is
  float y = abs(vP.y), row = floor(y / 11.0);
  float bar = smoothstep(0.42, 0.62, n1(vP.x * 0.011 + row * 17.3 + uT * 0.006 * (1.0 + mod(row, 3.0)))) * smoothstep(0.5, 0.2, abs(fract(y / 11.0) - 0.5)) * smoothstep(4.0, 16.0, y);
  float disc = smoothstep(57.0, 55.0, r) * (1.0 - 0.75 * bar);
  float halo = exp(-r / 85.0) * 0.4 + exp(-length(vP * vec2(0.34, 1.35)) / 95.0) * 0.6;
  float edge = smoothstep(380.0, 180.0, y) * smoothstep(750.0, 380.0, abs(vP.x));
  vec3 c = vec3(0.95, 0.3, 0.07) * disc + vec3(0.8, 0.25, 0.09) * halo * edge * (1.0 - 0.35 * bar) + vec3(0.5, 0.13, 0.1) * bar * edge * exp(-r / 240.0) * 0.5;
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
  gl_FragColor.a = 0.0;
}`, { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }), -2);
  }

  /** The rest of both cities, out in the haze: old quarters on their rock,
   *  roof over roof, below and (turned over) above. */
  private quarters(): void {
    const at: number[] = [], size: number[] = [];
    let k = 0;
    const out = this.run.home ? 58 : 0; // (your own city is wider, the haze thinner)
    const put = (x: number, z: number, face: number, near: number): void => {
      k++;
      // mostly broad halls, now and then a slim tower; the roofs stay off the
      // middle of the air, so the sun keeps its window
      const tall = rnd(k, 4) < 0.16, w = tall ? 8 + rnd(k, 1) * 4 : 14 + rnd(k, 1) * 16, d = tall ? w : 14 + rnd(k, 2) * 16;
      const deck = 20 + rnd(k, 5) * 12 - near * 7 - (x < 50 ? 5 : 0), h = tall ? 18 + rnd(k, 3) * 5 : 9 + rnd(k, 3) * 7;
      at.push(x, face > 0 ? deck - 40 : 2 * MID - deck + 40, z, face * (still ? 2 : 1));
      size.push(w, h, d, k);
    };
    // the rows beside the streets go along with you (they move up behind the haze);
    // the ones across the ends stay where they are
    let still = false;
    for (const face of [1, -1]) {
      for (let z = 0; z < ROW; z += 23) for (const s of [-1, 1]) {
        put(50 + s * (52 + out + rnd(z, s + face, 5) * 14), z + rnd(z, s + face, 6) * 10, face, 1);
        put(50 + s * (82 + out + rnd(z, s + face, 7) * 20), z + rnd(z, s + face, 8) * 14, face, 0);
        put(50 + s * (124 + out + rnd(z, s + face, 10) * 60), z + rnd(z, s + face, 9) * 14, face, 0);
      }
      still = true;
      for (let x = -30; x <= 130; x += 21) { put(x, -372 - out - rnd(x, face, 11) * 50, face, 0); put(x + 9, 440 + out + rnd(x, face, 12) * 40, face, 0); }
      still = false;
    }
    // one block: a 40 high rock, then three storeys (each a third of the height) under wide hipped roofs
    const pos: number[] = [], kind: number[] = [];
    const walls = (y0: number, y1: number, r0: number, r1: number, t: number): void => { // four walls, sloping from half-width r0 to r1
      const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
      for (let i = 0; i < 4; i++) {
        const [a0, a1] = c[i], [b0, b1] = c[(i + 1) % 4];
        for (const [u, v, y, r] of [[a0, a1, y0, r0], [a0, a1, y1, r1], [b0, b1, y1, r1], [a0, a1, y0, r0], [b0, b1, y1, r1], [b0, b1, y0, r0]]) { pos.push(u * r, y, v * r); kind.push(t + (i & 1) * 0.25); }
      }
    };
    walls(-1, 0, 0.42, 0.56, 0);
    for (let t = 0; t < 3; t++) {
      const r = 0.46 - t * 0.12, y = t / 3;
      walls(y, y + 0.24, r, r, 1);
      walls(y + 0.22, y + 0.36, r + 0.13, t === 2 ? 0.02 : r - 0.14, 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aKind', new THREE.Float32BufferAttribute(kind, 1));
    this.add(instanced(g, at.length / 4, { iAt: [new Float32Array(at), 4], iSize: [new Float32Array(size), 4] }), this.mat(/* glsl */ `
attribute vec4 iAt; attribute vec4 iSize; attribute float aKind;
${ROLL}
varying vec3 vL; varying vec3 vW; varying float vKind; varying float vSeed;
void main() {
  vec3 q = vec3(position.x * iSize.x, position.y < 0.0 ? 0.0 : 40.0 + position.y * iSize.y, position.z * iSize.z);
  vL = vec3(q.x, position.y * 3.0, q.z); vKind = aKind; vSeed = iSize.w;
  float row = step(abs(iAt.w), 1.5), z = mix(iAt.z, cameraPosition.z - 330.0 + mod(iAt.z - cameraPosition.z + 330.0, ${ROW.toFixed(1)}), row);
  float in1 = mix(1.0, smoothstep(330.0, 270.0, abs(z - cameraPosition.z)), row); // (sunk into the haze where it comes and goes)
  vW = rolled(vec3(iAt.x + q.x, iAt.y + (q.y - (1.0 - in1) * 60.0) * sign(iAt.w), z + q.z));
  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
}`, /* glsl */ `
${SKY_GLSL}
varying vec3 vL; varying vec3 vW; varying float vKind; varying float vSeed;
float h1(vec3 p) { return fract(sin(dot(p, vec3(12.98, 78.23, 37.71))) * 43758.5); }
void main() {
  vec3 to = vW - cameraPosition;
  float d = length(to.xz), kind = floor(vKind), side = step(0.1, fract(vKind));
  vec3 sky = skyColor(normalize(to));
  // dark against the dusk, paler with distance; walls take a little of the evening
  vec3 c = kind < 0.5 ? vec3(0.045, 0.03, 0.07) : kind < 1.5 ? mix(vec3(0.12, 0.07, 0.1), vec3(0.2, 0.09, 0.08), side) : mix(vec3(0.03, 0.025, 0.055), vec3(0.055, 0.035, 0.06), side);
  float fog = 0.34 + 0.5 * smoothstep(20.0, 220.0, d);
  // a row of windows under each roof
  if (kind == 1.0) {
    vec3 c0 = c;
    float u = (side > 0.5 ? vL.z : vL.x) / 3.3, f = fract(u), y = fract(vL.y);
    float on = step(0.62, h1(vec3(floor(u), floor(vL.y), vSeed + side * 7.0))) * step(0.5, h1(vec3(3.0, floor(vL.y), vSeed + side * 3.0)));
    float in1 = step(0.3, f) * step(f, 0.7) * step(0.16, y) * step(y, 0.56);
    c += vec3(1.0, 0.45, 0.14) * on * in1 * clamp(1.1 - d / 170.0, 0.0, 1.0) * smoothstep(0.45, 0.15, max(fwidth((side > 0.5 ? vL.z : vL.x) / 3.3), fwidth(vL.y)));
    vec3 n = normalize(to);
    c = mix(c0, c, smoothstep(0.08, 0.45, abs(side > 0.5 ? n.x : n.z))); // (edge on, a row of windows would run into a line)
    fog = mix(fog, fog * 0.6, on * in1);
  }
  gl_FragColor = vec4(mix(c, sky, fog), 1.0);
  #include <colorspace_fragment>
}`, { side: THREE.DoubleSide }, { uRoll: this.roll }));
  }

  /** Strings of lanterns across the streets, each hanging toward its own ground. */
  private ropes(): void {
    const ends = this.run.map.all('rope'), line: number[] = [], at: number[] = [], col: number[] = [];
    const warm = [[1.25, 0.2, 0.06], [1.3, 0.42, 0.08], [1.25, 0.2, 0.06], [1.3, 0.75, 0.25]], other = [[1.2, 0.62, 0.16], [0.75, 0.24, 0.9], [1.2, 0.62, 0.16], [0.2, 0.55, 1.1]];
    for (let i = 0; i + 1 < ends.length; i += 2) {
      const a = ends[i], b = ends[i + 1], up = a.yaw ?? 1, len = Math.hypot(b.x - a.x, b.z - a.z), n = Math.round(len / 2.9);
      const y = (t: number): number => a.y + (b.y - a.y) * t - up * len * 0.055 * 4 * t * (1 - t);
      const steps = n * 2;
      for (let s = 0; s < steps; s++) for (const t of [s / steps, (s + 1) / steps]) line.push(a.x + 0.5 + (b.x - a.x) * t, y(t), a.z + 0.5 + (b.z - a.z) * t);
      for (let s = 1; s < n; s++) {
        const t = s / n, c = (up > 0 ? warm : other)[(s + i) % 4];
        at.push(a.x + 0.5 + (b.x - a.x) * t, y(t), a.z + 0.5 + (b.z - a.z) * t, up);
        col.push(c[0], c[1], c[2]);
      }
    }
    if (!at.length) return;
    this.add(instanced(lampGeometry(), at.length / 4, { iAt: [new Float32Array(at), 4], iCol: [new Float32Array(col), 3] }), this.mat(/* glsl */ `
attribute vec4 iAt; attribute vec3 iCol;
uniform float uT;
varying vec3 vCol; varying float vH; varying float vRib; varying vec4 vFog;
${SKY_GLSL}
${FOG_GLSL}
void main() {
  float ph = iAt.x * 0.7 + iAt.z * 1.3, s = sin(uT * 1.3 + ph) * 0.09 + sin(uT * 0.47 + ph * 2.0) * 0.05;
  float down = 0.62 - position.y * 0.92;
  vec3 wp = vec3(iAt.x + position.x + s * down * 0.4, iAt.y - iAt.w * down, iAt.z + position.z + s * down);
  vCol = iCol * (0.94 + 0.06 * sin(uT * 5.0 + ph * 3.0)); vH = position.y; vRib = position.y * 7.0; vFog = envFog(wp);
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`, LAMP_FRAG, { side: THREE.DoubleSide }));
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(line, 3));
    const m = new THREE.LineBasicMaterial({ color: 0x1c1016 });
    this.mats.push(m);
    const o = new THREE.LineSegments(g, m);
    this.root.add(o);
  }

  /** Lanterns let go beyond the streets. Those of the lower city rise, those of
   *  the upper city rise too, which from here looks like falling. */
  private adrift(): void {
    const n = 64, a = new Float32Array(n * 4), b = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const s = i & 1 ? 1 : -1;
      a.set([50 + s * (24 + rnd(i, 1, 20) * 42), rnd(i, 2, 20), rnd(i, 3, 20) * 300, i % 4 < 2 ? 1 : -1], i * 4);
      b.set(i % 4 < 2 ? [1.3, 0.45, 0.12] : [1.2, 0.7, 0.3], i * 3);
    }
    this.add(instanced(lampGeometry(), n, { iAt: [a, 4], iCol: [b, 3] }), this.mat(/* glsl */ `
attribute vec4 iAt; attribute vec3 iCol;
uniform float uT;
${ROLL}
varying vec3 vCol; varying float vH; varying float vRib; varying vec4 vFog;
${SKY_GLSL}
${FOG_GLSL}
void main() {
  float k = fract(iAt.y + uT * (0.006 + 0.004 * fract(iAt.y * 7.3)));
  float ph = iAt.y * 40.0, grow = smoothstep(0.0, 0.1, k) * smoothstep(1.0, 0.86, k);
  vec3 c = vec3(iAt.x + sin(uT * 0.21 + ph) * 2.0, ${MID.toFixed(1)} + iAt.w * (k * 62.0 - 40.0), cameraPosition.z - 150.0 + mod(iAt.z - cameraPosition.z + 150.0, 300.0) + cos(uT * 0.17 + ph) * 2.0);
  grow *= smoothstep(150.0, 130.0, abs(c.z - cameraPosition.z));
  vec3 wp = rolled(c + position * vec3(1.5, 1.7 * iAt.w, 1.5) * grow);
  vCol = iCol * (0.9 + 0.1 * sin(uT * 3.0 + ph)); vH = position.y; vRib = 0.5; vFog = envFog(wp);
  vFog.a *= 0.55; // (lights carry further than walls)
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`, LAMP_FRAG, { side: THREE.DoubleSide }, { uRoll: this.roll }));
  }

  /** Maple leaves going down and cherry petals going up, in the box of air around the eye. */
  private petals(): void {
    const n = 110, a = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) a.set([rnd(i, 1, 30), rnd(i, 2, 30), rnd(i, 3, 30), i % 2 ? 1 : -1], i * 4);
    this.add(instanced(quad(0.13, 0.1), n, { iAt: [a, 4] }), this.mat(/* glsl */ `
attribute vec4 iAt;
uniform float uT;
varying vec3 vCol; varying float vA;
void main() {
  vec3 box = vec3(30.0, ${(HIGH - LOW).toFixed(1)}, 30.0);
  float ph = iAt.x * 50.0;
  vec3 p = iAt.xyz * box + vec3(uT * 0.5 + sin(uT * 0.6 + ph) * 0.8, -iAt.w * uT * (0.55 + 0.3 * iAt.z), uT * 0.28 + cos(uT * 0.5 + ph) * 0.7);
  vec3 org = vec3(cameraPosition.x - 15.0, ${LOW.toFixed(1)}, cameraPosition.z - 15.0);
  p = org + mod(p - vec3(org.x, 0.0, org.z), box);
  float t = uT * (1.6 + iAt.y) + ph;
  vec3 q = vec3(position.x * cos(t), position.y, position.x * sin(t));
  q.yz = mat2(cos(t * 0.7), -sin(t * 0.7), sin(t * 0.7), cos(t * 0.7)) * q.yz;
  float d = distance(p, cameraPosition);
  vA = smoothstep(15.0, 11.0, d) * smoothstep(0.7, 1.6, d);
  vCol = iAt.w > 0.0 ? mix(vec3(0.75, 0.2, 0.03), vec3(0.85, 0.42, 0.06), iAt.z) : mix(vec3(0.8, 0.38, 0.45), vec3(0.85, 0.6, 0.62), iAt.z);
  gl_Position = projectionMatrix * viewMatrix * vec4(p + q * vA, 1.0);
}`, /* glsl */ `
varying vec3 vCol; varying float vA;
void main() {
  if (vA < 0.02) discard;
  gl_FragColor = vec4(vCol * 0.62, 1.0);
  #include <colorspace_fragment>
}`, { side: THREE.DoubleSide }));
  }

  /** Sparks over the camp fires. */
  private embers(): void {
    const fires = this.run.map.all('fire'), m = 18, n = m * fires.length, a = new Float32Array(n * 4), at = new Float32Array(n * 3);
    if (!n) return;
    for (let i = 0; i < n; i++) { const f = fires[Math.floor(i / m)]; a.set([rnd(i, 1, 40), rnd(i, 2, 40), rnd(i, 3, 40), 0], i * 4); at.set([f.x, f.y, f.z], i * 3); }
    this.add(instanced(quad(0.055, 0.055), n, { iAt: [a, 4], iFire: [at, 3] }), this.mat(/* glsl */ `
attribute vec4 iAt; attribute vec3 iFire;
uniform float uT;
varying float vA;
void main() {
  float k = fract(iAt.x + uT * (0.22 + 0.2 * iAt.y)), a = iAt.z * 6.28 + uT * 0.8;
  vec3 c = iFire + vec3(cos(a) * (0.15 + k * 0.7), 0.4 + k * 3.4, sin(a * 1.3) * (0.15 + k * 0.7));
  vA = 1.0 - k;
  vec4 v = viewMatrix * vec4(c, 1.0);
  v.xy += position.xy * (0.5 + vA);
  gl_Position = projectionMatrix * v;
}`, /* glsl */ `
varying float vA;
void main() { gl_FragColor = vec4(vec3(1.5, 0.55, 0.12) * vA, 1.0); 
  #include <colorspace_fragment>
}`, { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  }

  /** The light in the gates: a curtain with slow streaks, and its glow. */
  private gates(): void {
    const at = this.run.map.all('gate');
    if (!at.length) return;
    const m = this.mat(/* glsl */ `
varying vec2 vP; varying vec4 vFog;
${SKY_GLSL}
${FOG_GLSL}
void main() { vP = position.xy; vec4 wp = modelMatrix * vec4(position, 1.0); vFog = envFog(wp.xyz); gl_Position = projectionMatrix * viewMatrix * wp; }`, /* glsl */ `
varying vec2 vP; varying vec4 vFog;
uniform float uT;
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  #define H(q) fract(sin(dot(q, vec2(127.1, 311.7))) * 43758.5)
  return mix(mix(H(i), H(i + vec2(1, 0)), f.x), mix(H(i + vec2(0, 1)), H(i + vec2(1, 1)), f.x), f.y); }
void main() {
  // the doorway is 3 x 5 about the origin; beyond it only the glow
  vec2 e = max(abs(vP) - vec2(1.5, 2.5), 0.0);
  float inside = step(e.x + e.y, 0.0), r = length(e);
  float s = n2(vec2(vP.x * 3.4, vP.y * 0.35 - uT * 0.5)) * 0.6 + n2(vec2(vP.x * 9.0 + 4.0, vP.y * 0.8 - uT * 1.1)) * 0.4;
  float core = exp(-vP.x * vP.x * 1.4);
  vec3 c = mix(vec3(0.34, 0.12, 0.85), vec3(1.25, 0.95, 1.5), smoothstep(0.35, 0.95, s * 0.55 + core * 0.55));
  float a = inside * (0.55 + 0.4 * s) + (1.0 - inside) * 0.38 * exp(-r * 1.5);
  c = mix(vec3(0.42, 0.18, 0.95), c, inside);
  a *= 1.0 - vFog.a * 0.7;
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * a, a * inside * 0.8);
}`, { transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
    for (const g of at) this.add(quad(8, 10), m, 3).position.set(g.x, g.y + 2.5, g.z);
    const o = this.run.map.all('gate:out')[0];
    if (!o) return;
    this.out = this.add(quad(8, 10), m, 3);
    this.out.position.set(o.x, o.y + 2.5, o.z);
    this.out.visible = false;
  }
}
