// What the ground says in the courtyard: where something is about to land,
// where the ray is about to pass, where to hold on, and the shadow it casts.
// All of it in one draw; the falling tiles are a second.

import * as THREE from 'three';
import { ENV } from '../../engine/gfx/Env';

export const SIGN = { DISC: 0, STRIP: 1, SAFE: 2, SHADOW: 3, /** a disc for what falls: loose, so it goes along when you turn over */ FALL: 4 } as const;
export interface Sign { on: boolean; kind: number; x: number; y: number; z: number; up: 1 | -1; /** half sizes; yaw: which way rz runs */ rx: number; rz: number; yaw: number; /** 0..1: how far along */ k: number; /** how strongly it shows; two more: only turning over helps */ a: number }

const MAX = 24, TILES = 40;
/** the wave: so many across, so many up */
const ACROSS = 34, HIGH_ = 7;
/** a wave of roof tiles that rolls over a whole street: where its foot is, which way it goes, how high it stands (0..1) */
export interface Tide { on: boolean; x: number; z: number; dx: number; dz: number; y: number; up: 1 | -1; k: number }
export interface Tile { on: boolean; x: number; y: number; z: number; vy: number; turn: number; end: number; up: 1 | -1 }

export class Signs {
  readonly all: Sign[] = [];
  readonly tiles: Tile[] = [];
  private mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private A = new Float32Array(MAX * 4);
  private B = new Float32Array(MAX * 4);
  private C = new Float32Array(MAX * 3);
  private fall: THREE.InstancedMesh<THREE.BoxGeometry, THREE.ShaderMaterial>;
  readonly tide: Tide = { on: false, x: 0, z: 0, dx: 0, dz: 1, y: 0, up: 1, k: 0 };
  private sea: THREE.InstancedMesh<THREE.BoxGeometry, THREE.ShaderMaterial>;
  private time = { value: 0 };
  private M = new THREE.Matrix4();
  private Q = new THREE.Quaternion();
  private E = new THREE.Euler();
  private P = new THREE.Vector3();
  private one = new THREE.Vector3(1, 1, 1);

  /** `cover`: how far they hide what they lie on (more on pale ground, where light alone wouldn't show) */
  constructor(private scene: THREE.Scene, cover = 0.8) {
    for (let i = 0; i < MAX; i++) this.all.push({ on: false, kind: 0, x: 0, y: 0, z: 0, up: 1, rx: 1, rz: 1, yaw: 0, k: 0, a: 1 });
    for (let i = 0; i < TILES; i++) this.tiles.push({ on: false, x: 0, y: 0, z: 0, vy: 0, turn: 0, end: 0, up: 1 });
    // a square on the ground, and a low wall of light round it, seen without looking down
    const pos: number[] = [-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], idx = [0, 2, 1, 0, 3, 2], N = 36;
    for (let i = 0; i <= N; i++) { const a = (i / N) * Math.PI * 2; pos.push(Math.cos(a), 0, Math.sin(a), Math.cos(a), 1, Math.sin(a)); }
    for (let i = 0; i < N; i++) { const q = 4 + i * 2; idx.push(q, q + 1, q + 2, q + 2, q + 1, q + 3); }
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aWall', new THREE.Float32BufferAttribute(pos.map((_, i) => i).filter((i) => i % 3 === 0).map((i) => (i < 12 ? 0 : 1)), 1));
    g.setIndex(idx);
    for (const [n, a, s] of [['iA', this.A, 4], ['iB', this.B, 4], ['iC', this.C, 3]] as const) { const b = new THREE.InstancedBufferAttribute(a, s); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, b); }
    g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { uT: this.time }, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
      vertexShader: /* glsl */ `
attribute vec4 iA; attribute vec4 iB; attribute vec3 iC; attribute float aWall;
varying vec2 vQ; varying vec2 vR; varying vec3 vK; varying float vWall; varying float vH;
void main() {
  vec3 p = position;
  bool strip = iC.x > 0.5 && iC.x < 1.5;
  if (aWall > 0.5 && strip) p.xz /= max(abs(p.x), abs(p.z)); // the wall follows the outline
  vQ = p.xz; vR = iB.xy; vK = iC; vWall = aWall; vH = p.y;
  float c = cos(iB.z), s = sin(iB.z);
  vec2 q = p.xz * iB.xy;
  float high = iC.x > 2.5 && iC.x < 3.5 ? 0.0 : iC.x > 1.5 ? 1.1 : 0.85;
  vec3 wp = iA.xyz + vec3(c * q.x + s * q.y, (0.05 + p.y * high) * iA.w, -s * q.x + c * q.y);
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`, fragmentShader: /* glsl */ `
varying vec2 vQ; varying vec2 vR; varying vec3 vK; varying float vWall; varying float vH;
uniform float uT;
void main() {
  // painted on the pixels of the paving (eight to a block), in chalk and lacquer rather than light
  vec2 vP = vWall > 0.5 ? vQ : (floor(vQ * vR * 8.0) + 0.5) / 8.0 / vR;
  float kind = vK.x, k = vK.y, a = vK.z, r = length(vP);
  bool trick = a > 1.5;
  if (trick) a -= 2.0;
  bool loose = kind > 3.5; // (blue, like all that falls with you)
  if (loose) kind = 0.0;
  if (kind > 2.5) { // a shadow
    if (vWall > 0.5) discard;
    float s = smoothstep(1.0, 0.25, r) * a;
    gl_FragColor = vec4(0.0, 0.0, 0.0, s);
    return;
  }
  bool safe = kind > 1.5;
  vec3 hot = safe ? vec3(0.80, 0.50, 0.14) : trick ? vec3(0.42, 0.2, 0.72) : loose ? vec3(0.1, 0.42, 0.72) : vec3(0.78, 0.13, 0.04);
  float beat = safe ? 0.75 + 0.25 * sin(uT * 13.2) : 0.75 + 0.25 * sin(uT * (10.0 + 14.0 * k)), v;
  if (vWall > 0.5) v = (1.0 - vH) * (safe ? 0.1 : 0.16 + 0.3 * k) * beat;
  else if (kind > 0.5 && !safe) { // a way through: edges, and arrows running along it
    vec2 e = (1.0 - abs(vP)) * vR;
    float line = step(min(e.x, e.y), 0.2);
    float run = fract((vP.y * vR.y + abs(vP.x * vR.x) * 0.7) / 3.0 - uT * 2.2);
    v = line * 0.9 + 0.13 + 0.2 * k + step(0.62, run) * (0.12 + 0.3 * k);
  } else {
    if (r > 1.0) discard;
    float line = step((1.0 - r) * vR.x, 0.2);
    v = line * beat + (safe ? 0.1 + 0.12 * step(abs(r - k), 0.06) * 3.0 : 0.13 + step(r, k) * (0.16 + 0.22 * k));
  }
  float c = min(1.0, v * 1.15) * min(a, 1.0) * 0.92;
  gl_FragColor = vec4(hot * c, c * (vWall > 0.5 ? 0.35 : ${cover.toFixed(2)}));
  #include <colorspace_fragment>
}` }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    scene.add(this.mesh);
    // roof tiles on their way down
    this.fall = new THREE.InstancedMesh(new THREE.BoxGeometry(0.8, 0.2, 1.05), new THREE.ShaderMaterial({ uniforms: ENV as unknown as Record<string, THREE.IUniform>, vertexShader: /* glsl */ `
uniform vec3 uAmbient; uniform vec3 uFillHigh;
varying vec3 vCol;
void main() {
  vec3 n = normalize(mat3(instanceMatrix) * normal);
  vCol = mix(vec3(0.035, 0.05, 0.085), vec3(0.07, 0.1, 0.16), step(0.5, abs(normal.y))) * (uAmbient * 2.5 + uFillHigh * (1.0 + 0.5 * n.y) + vec3(0.25, 0.14, 0.08));
  gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.0);
}`, fragmentShader: /* glsl */ `
varying vec3 vCol;
void main() { gl_FragColor = vec4(vCol, 1.0);
  #include <colorspace_fragment>
}` }), TILES);
    this.fall.frustumCulled = false;
    this.fall.visible = false;
    scene.add(this.fall);
    this.sea = new THREE.InstancedMesh(new THREE.BoxGeometry(1.35, 0.26, 1.3), this.fall.material, ACROSS * HIGH_);
    this.sea.frustumCulled = false;
    this.sea.visible = false;
    scene.add(this.sea);
  }
  /** Its shape this frame: a slope that climbs and curls over at the top. */
  private roll(): void {
    const w = this.tide, T = this.time.value;
    this.sea.visible = w.on && w.k > 0.02;
    if (!this.sea.visible) return;
    const yaw = Math.atan2(w.dx, w.dz);
    let n = 0;
    for (let i = 0; i < ACROSS; i++) {
      const u = (i - (ACROSS - 1) / 2) * 1.16, sway = Math.sin(i * 0.9 + T * 7) * 0.28;
      for (let j = 0; j < HIGH_; j++) {
        const q = j / (HIGH_ - 1), high = (0.2 + 5.6 * q * (1 - 0.16 * q)) * w.k + sway * q, on = -3.4 + 4.6 * q * q + sway * 0.6, tip = 1.35 * (1 - q) - 1.5 * q * q + Math.sin(T * 16 + i * 1.7 + j) * 0.16;
        this.P.set(w.x + w.dx * on - w.dz * u, w.y + high * w.up, w.z + w.dz * on + w.dx * u);
        this.M.compose(this.P, this.Q.setFromEuler(this.E.set(-tip * w.up, yaw, Math.sin(i * 2.3 + j) * 0.12, 'YXZ')), this.one);
        this.sea.setMatrixAt(n++, this.M);
      }
    }
    this.E.order = 'XYZ';
    this.sea.instanceMatrix.needsUpdate = true;
  }

  get(kind: number, x: number, y: number, z: number, up: 1 | -1, rx: number, rz = rx, yaw = 0): Sign | null {
    const s = this.all.find((o) => !o.on);
    if (!s) return null;
    s.on = true; s.kind = kind; s.x = x; s.y = y; s.z = z; s.up = up; s.rx = rx; s.rz = rz; s.yaw = yaw; s.k = 0; s.a = 1;
    return s;
  }
  /** Let a tile go: from (x, y, z) to where it breaks, in `secs`. */
  drop(x: number, y: number, z: number, end: number, secs: number, up: 1 | -1): void {
    const t = this.tiles.find((o) => !o.on);
    if (!t) return;
    t.on = true; t.x = x; t.y = y; t.z = z; t.end = end; t.up = up; t.turn = Math.random() * 6; t.vy = (end - y) / secs;
  }

  /** `dt` stands still when the fight does, `real` never. */
  update(dt: number, real: number): void {
    this.time.value += real;
    let n = 0;
    for (const s of this.all) {
      if (!s.on || s.a <= 0.01) continue;
      this.A.set([s.x, s.y, s.z, s.up], n * 4); this.B.set([s.rx, s.rz, s.yaw, 0], n * 4); this.C.set([s.kind, s.k, s.a], n * 3);
      n++;
    }
    const g = this.mesh.geometry;
    g.instanceCount = n;
    this.mesh.visible = n > 0;
    if (n) for (const k of ['iA', 'iB', 'iC']) g.attributes[k].needsUpdate = true;
    let c = 0;
    for (const t of this.tiles) {
      if (!t.on) continue;
      t.y += t.vy * dt; t.turn += dt * 9;
      if ((t.end - t.y) * t.vy <= 0) { t.on = false; continue; }
      this.M.compose(this.P.set(t.x, t.y, t.z), this.Q.setFromEuler(this.E.set(t.turn, t.turn * 0.7, 0.3)), this.one);
      this.fall.setMatrixAt(c++, this.M);
    }
    this.fall.count = c;
    this.fall.visible = c > 0;
    if (c) this.fall.instanceMatrix.needsUpdate = true;
    this.roll();
  }
  clear(): void { this.tide.on = false; for (const s of this.all) s.on = false; for (const t of this.tiles) t.on = false; }
  dispose(): void {
    for (const m of [this.mesh, this.fall]) { this.scene.remove(m); m.geometry.dispose(); m.material.dispose(); }
    this.fall.dispose(); this.scene.remove(this.sea); this.sea.geometry.dispose(); this.sea.dispose();
  }
}
