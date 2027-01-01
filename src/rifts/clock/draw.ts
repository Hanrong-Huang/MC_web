// The moving parts of the tower, drawn as a handful of batches: boxes in the
// tower's own materials, wheels, and small lights. Whoever moves something asks
// for it anew each frame (`box`, `gear`, `glow`); only what is near the camera
// gets that far, so a frame is three or four draws whatever is going on.

import * as THREE from 'three';
import { ENV, FOG_GLSL, SKY_GLSL, STILL_GLSL, TONE_GLSL } from '../../engine/gfx/Env';
import { HOUR, R } from './plan';
import { CLOCK_TILES } from './tiles';

const NAMES = Object.keys(CLOCK_TILES);
/** which picture */
export const T = Object.fromEntries(NAMES.map((n, i) => [n.slice(3), i])) as Record<string, number>;
const GRID = 8;

let sheet: THREE.CanvasTexture | null = null;
function tiles(): THREE.CanvasTexture {
  if (sheet) return sheet;
  const c = document.createElement('canvas');
  c.width = c.height = GRID * 16;
  const g = c.getContext('2d')!;
  NAMES.forEach((n, i) => CLOCK_TILES[n]().put(g, (i % GRID) * 16, Math.floor(i / GRID) * 16));
  sheet = new THREE.CanvasTexture(c);
  sheet.colorSpace = THREE.SRGBColorSpace; sheet.flipY = false;
  sheet.magFilter = sheet.minFilter = THREE.NearestFilter; sheet.generateMipmaps = false;
  return sheet;
}

/** How bright a lamp on the piers makes a place (0..1). */
export function lamps(s: number): number { const d = Math.abs(((s - 1.1) / HOUR + 0.5) % 1 - 0.5) * HOUR; return 0.3 + 0.7 * Math.exp(-d * d / 26); }

const VERT = /* glsl */ `
attribute vec4 iA; attribute vec3 iC;
varying vec3 vN; varying vec2 vUv; varying vec4 vFog; varying vec4 vA; varying vec3 vC; varying float vIn;
${SKY_GLSL}
${FOG_GLSL}
void main() {
  vec3 size = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz)), a = abs(normal), p = position * size;
  vN = normalize(mat3(instanceMatrix) * (normal / (size * size)));
  vUv = a.z >= a.x && a.z >= a.y ? vec2(p.x, -p.y) : a.x >= a.y ? vec2(p.z, -p.y) : p.xz;
  vec4 wp = instanceMatrix * vec4(position, 1.0);
  vIn = dot(vN.xz, -normalize(wp.xz));
  vFog = envFog(wp.xyz); vA = iA; vC = iC;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
const FRAG = /* glsl */ `
uniform sampler2D uTiles;
uniform vec3 uAmbient; uniform vec3 uFillHigh; uniform vec3 uTorchCol;
varying vec3 vN; varying vec2 vUv; varying vec4 vFog; varying vec4 vA; varying vec3 vC; varying float vIn;
${TONE_GLSL}
void main() {
  vec2 t = floor(fract(vUv + 0.5) * 16.0) + 0.5, at = vec2(mod(vA.x + 0.5, ${GRID}.0) - 0.5, floor((vA.x + 0.5) / ${GRID}.0));
  vec3 c = texture2D(uTiles, (at * 16.0 + t) / ${GRID * 16}.0).rgb * vC;
  // what comes from the middle of the tower lights the side you see; tops catch the lamps
  float up = vN.y * 0.5 + 0.5;
  vec3 l = max(uAmbient, uFillHigh * (0.35 + 0.35 * up)) + uTorchCol * vA.y * (0.3 + 0.4 * up + 0.25 * max(vIn, 0.0));
  c *= mix(l, vec3(1.0), vA.z);
  c += vC * vA.w;
  #ifndef POST
  c = shoulder(c);
  #endif
  gl_FragColor = vec4(mix(c, vFog.rgb, vFog.a * (1.0 - 0.6 * vA.z)), 1.0);
  #include <colorspace_fragment>
}`;

class Batch {
  n = 0;
  readonly mesh: THREE.InstancedMesh;
  readonly m: Float32Array; readonly a: Float32Array; readonly c: Float32Array;
  private A: THREE.InstancedBufferAttribute; private C: THREE.InstancedBufferAttribute;
  constructor(g: THREE.BufferGeometry, mat: THREE.Material, readonly cap: number) {
    this.mesh = new THREE.InstancedMesh(g, mat, cap);
    this.m = this.mesh.instanceMatrix.array as Float32Array;
    this.a = new Float32Array(cap * 4); this.c = new Float32Array(cap * 3);
    g.setAttribute('iA', this.A = new THREE.InstancedBufferAttribute(this.a, 4)); g.setAttribute('iC', this.C = new THREE.InstancedBufferAttribute(this.c, 3));
    for (const b of [this.mesh.instanceMatrix, this.A, this.C]) b.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
  }
  flush(): void {
    const n = this.n;
    this.mesh.count = n; this.mesh.visible = n > 0;
    if (!n) return;
    for (const [b, k] of [[this.mesh.instanceMatrix, 16], [this.A, 4], [this.C, 3]] as const) { b.clearUpdateRanges(); b.addUpdateRange(0, n * k); b.needsUpdate = true; }
  }
}

/** A wheel of radius 1 and thickness 1 in the plane x-y, twelve teeth, six spokes. */
function gearGeometry(): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], N = 24, a = new THREE.Vector3(), b = new THREE.Vector3();
  const quad = (p: number[][]): void => {
    a.set(p[1][0] - p[0][0], p[1][1] - p[0][1], p[1][2] - p[0][2]); b.set(p[2][0] - p[0][0], p[2][1] - p[0][1], p[2][2] - p[0][2]); a.cross(b).normalize();
    for (const i of [0, 1, 2, 0, 2, 3]) { pos.push(...p[i]); nor.push(a.x, a.y, a.z); }
  };
  const ring = (r0: number, r1: number, z: number, n: number): void => {
    for (let i = 0; i < n; i++) {
      const u = i / n * 6.2832, v = (i + 1) / n * 6.2832, c0 = Math.cos(u), s0 = Math.sin(u), c1 = Math.cos(v), s1 = Math.sin(v);
      quad([[c0 * r0, s0 * r0, z], [c0 * r1, s0 * r1, z], [c1 * r1, s1 * r1, z], [c1 * r0, s1 * r0, z]]); // (only the side that is seen)
      quad([[c0 * r1, s0 * r1, z], [c0 * r1, s0 * r1, -z], [c1 * r1, s1 * r1, -z], [c1 * r1, s1 * r1, z]]);
      if (r0 > 0) quad([[c1 * r0, s1 * r0, z], [c1 * r0, s1 * r0, -z], [c0 * r0, s0 * r0, -z], [c0 * r0, s0 * r0, z]]);
    }
  };
  ring(0.64, 0.86, 0.36, N); ring(0, 0.22, 0.5, 8);
  const bar = (u: number, r0: number, r1: number, w0: number, w1: number, z: number): void => {
    const c = Math.cos(u), s = Math.sin(u), at = (r: number, w: number, q: number): number[] => [c * r - s * w, s * r + c * w, q];
    quad([at(r0, -w0, z), at(r1, -w1, z), at(r1, w1, z), at(r0, w0, z)]);
    quad([at(r1, -w1, z), at(r1, -w1, -z), at(r1, w1, -z), at(r1, w1, z)]);
    quad([at(r0, w0, z), at(r1, w1, z), at(r1, w1, -z), at(r0, w0, -z)]);
    quad([at(r1, -w1, z), at(r0, -w0, z), at(r0, -w0, -z), at(r1, -w1, -z)]);
  };
  for (let i = 0; i < 12; i++) bar(i / 12 * 6.2832, 0.84, 1, 0.125, 0.085, 0.36);
  for (let i = 0; i < 6; i++) bar(i / 6 * 6.2832 + 0.26, 0.18, 0.68, 0.06, 0.05, 0.24);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return g;
}

export class Draw {
  private boxes: Batch;
  private gears: Batch;
  private mat: THREE.ShaderMaterial;
  private glows: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private gA = new Float32Array(200 * 4); private gB = new Float32Array(200 * 4); private gn = 0;
  private time = { value: 0 };
  /** the light everything asked for now stands in, and its colour */
  light = 0.6; tr = 1; tg = 1; tb = 1; glowing = 0; add = 0;

  constructor(private scene: THREE.Scene) {
    this.mat = new THREE.ShaderMaterial({ uniforms: { ...(ENV as unknown as Record<string, THREE.IUniform>), uTiles: { value: tiles() } }, vertexShader: VERT, fragmentShader: FRAG });
    this.boxes = new Batch(new THREE.BoxGeometry(1, 1, 1), this.mat, 1100);
    this.gears = new Batch(gearGeometry(), this.mat, 90);
    const q = new THREE.InstancedBufferGeometry();
    q.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); q.setIndex([0, 1, 2, 0, 2, 3]);
    for (const [n, a] of [['iA', this.gA], ['iB', this.gB]] as const) { const b = new THREE.InstancedBufferAttribute(a, 4); b.setUsage(THREE.DynamicDrawUsage); q.setAttribute(n, b); }
    this.glows = new THREE.Mesh(q, new THREE.ShaderMaterial({ uniforms: { uT: this.time, uStill: ENV.uStill }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
attribute vec4 iA; attribute vec4 iB;
uniform float uT;
varying vec2 vP; varying vec4 vB;
void main() {
  vP = position.xy; vB = iB;
  // kind 0: round; 1: a flame, taller than wide, that trembles; 2: a star of light
  float k = iB.w, tall = k > 0.5 && k < 1.5 ? 1.7 : 1.0, f = 0.92 + 0.08 * sin(uT * 11.0 + iA.x * 5.0 + iA.z * 3.0);
  vec4 v = viewMatrix * vec4(iA.xyz, 1.0);
  v.xy += position.xy * vec2(1.0, tall) * iA.w * f;
  if (tall > 1.1) v.x += sin(uT * 6.0 + iA.x * 9.0) * 0.05 * iA.w * (position.y + 1.0);
  gl_Position = projectionMatrix * v;
}`, fragmentShader: /* glsl */ `
${STILL_GLSL}
varying vec2 vP; varying vec4 vB;
void main() {
  float k = vB.w, r = length(vP), a;
  if (k > 0.5 && k < 1.5) { float w = 0.62 * (1.0 - smoothstep(-0.5, 1.0, vP.y)) * smoothstep(-1.0, -0.55, vP.y); a = smoothstep(w, w * 0.35, abs(vP.x)) * step(0.01, w) * 1.3 + 0.16 * smoothstep(1.0, 0.0, r); }
  else if (k > 1.5) a = smoothstep(1.0, 0.0, r) * 0.25 + 0.9 * smoothstep(0.09, 0.0, min(abs(vP.x), abs(vP.y))) * smoothstep(1.0, 0.2, r);
  else a = pow(max(0.0, 1.0 - r), 2.0);
  gl_FragColor = vec4(still(vB.rgb * a), 1.0);
  #include <colorspace_fragment>
}` }));
    this.glows.frustumCulled = false; this.glows.renderOrder = 6;
    scene.add(this.boxes.mesh, this.gears.mesh, this.glows);
  }

  begin(real: number): void { this.time.value += real; this.boxes.n = this.gears.n = 0; this.gn = 0; this.plain(); }
  end(): void {
    this.boxes.flush(); this.gears.flush();
    const g = this.glows.geometry, n = this.gn;
    g.instanceCount = n; this.glows.visible = n > 0;
    if (n) for (const k of ['iA', 'iB']) { const b = g.attributes[k] as THREE.InstancedBufferAttribute; b.clearUpdateRanges(); b.addUpdateRange(0, n * 4); b.needsUpdate = true; }
  }
  plain(): this { this.tr = this.tg = this.tb = 1; this.glowing = this.add = 0; return this; }
  tint(r: number, g: number, b: number): this { this.tr = r; this.tg = g; this.tb = b; return this; }

  /** A box on the ring: middle at (s, y, radius r), w along the way, h high, d deep, leaning by `tilt`. */
  box(tile: number, s: number, y: number, r: number, w: number, h: number, d: number, tilt = 0): void {
    const a = s / R, sn = Math.sin(a), cs = Math.cos(a);
    this.put(this.boxes, tile, sn * r, y, -cs * r, cs, sn, w, h, d, tilt);
  }
  /** The same by world place; (ux, uz) is the way its width runs. */
  at(tile: number, x: number, y: number, z: number, ux: number, uz: number, w: number, h: number, d: number, tilt = 0): void { this.put(this.boxes, tile, x, y, z, ux, uz, w, h, d, tilt); }
  /** A wheel facing the middle of the tower: radius `rad`, thickness d. */
  gear(tile: number, s: number, y: number, r: number, rad: number, d: number, turn: number): void {
    const a = s / R, sn = Math.sin(a), cs = Math.cos(a);
    this.put(this.gears, tile, sn * r, y, -cs * r, cs, sn, rad, rad, d, -turn);
  }
  /** A wheel standing anywhere; (ux, uz) runs across its face. */
  wheel(tile: number, x: number, y: number, z: number, ux: number, uz: number, rad: number, d: number, turn: number): void { this.put(this.gears, tile, x, y, z, ux, uz, rad, rad, d, -turn); }
  /** A wheel lying flat. */
  flat(tile: number, x: number, y: number, z: number, rad: number, d: number, turn: number): void {
    const b = this.gears, i = b.n;
    if (i >= b.cap) return;
    const m = b.m, o = i * 16, c = Math.cos(turn), s = Math.sin(turn);
    m[o] = c * rad; m[o + 1] = 0; m[o + 2] = s * rad; m[o + 3] = 0; m[o + 4] = s * rad; m[o + 5] = 0; m[o + 6] = -c * rad; m[o + 7] = 0; m[o + 8] = 0; m[o + 9] = d; m[o + 10] = 0; m[o + 11] = 0; m[o + 12] = x; m[o + 13] = y; m[o + 14] = z; m[o + 15] = 1;
    this.skin(b, i, tile); b.n++;
  }
  private put(b: Batch, tile: number, x: number, y: number, z: number, ux: number, uz: number, w: number, h: number, d: number, tilt: number): void {
    const i = b.n;
    if (i >= b.cap) return;
    const m = b.m, o = i * 16, ct = Math.cos(tilt), st = Math.sin(tilt);
    m[o] = ct * ux * w; m[o + 1] = st * w; m[o + 2] = ct * uz * w; m[o + 3] = 0;
    m[o + 4] = -st * ux * h; m[o + 5] = ct * h; m[o + 6] = -st * uz * h; m[o + 7] = 0;
    m[o + 8] = -uz * d; m[o + 9] = 0; m[o + 10] = ux * d; m[o + 11] = 0;
    m[o + 12] = x; m[o + 13] = y; m[o + 14] = z; m[o + 15] = 1;
    this.skin(b, i, tile); b.n++;
  }
  private skin(b: Batch, i: number, tile: number): void {
    const a = b.a, c = b.c;
    a[i * 4] = tile; a[i * 4 + 1] = this.light; a[i * 4 + 2] = this.glowing; a[i * 4 + 3] = this.add;
    c[i * 3] = this.tr; c[i * 3 + 1] = this.tg; c[i * 3 + 2] = this.tb;
  }
  /** A light: kind 0 round, 1 a flame, 2 a star. */
  glow(x: number, y: number, z: number, size: number, r: number, g: number, b: number, kind = 0): void {
    const i = this.gn;
    if (i >= 200) return;
    this.gA[i * 4] = x; this.gA[i * 4 + 1] = y; this.gA[i * 4 + 2] = z; this.gA[i * 4 + 3] = size;
    this.gB[i * 4] = r; this.gB[i * 4 + 1] = g; this.gB[i * 4 + 2] = b; this.gB[i * 4 + 3] = kind;
    this.gn++;
  }
  glowAt(s: number, y: number, r: number, size: number, cr: number, cg: number, cb: number, kind = 0): void { this.glow(Math.sin(s / R) * r, y, -Math.cos(s / R) * r, size, cr, cg, cb, kind); }

  /** what it costs (for tests) */
  get counts(): [number, number, number] { return [this.boxes.n, this.gears.n, this.gn]; }
  dispose(): void {
    for (const b of [this.boxes, this.gears]) { this.scene.remove(b.mesh); b.mesh.geometry.dispose(); b.mesh.dispose(); }
    this.scene.remove(this.glows); this.glows.geometry.dispose(); this.glows.material.dispose(); this.mat.dispose();
  }
}
