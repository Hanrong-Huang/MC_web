// What the great face says before something happens on it: where a hammer or a
// weight comes down, the lane of a rush, a ring running outward, a shadow. All
// of it one draw. Three colours, three answers: a blue dial is a thing on its
// way, and runs back like a clock; red with no dial is he himself, who never
// runs back, so step aside; violet leaves no way out but time.

import * as THREE from 'three';

export const SIGN = { DISC: 0, LANE: 1, RING: 2, SHADOW: 3, FAN: 4, TRACK: 5 } as const;
export interface Sign { on: boolean; kind: number; x: number; z: number; rx: number; rz: number; yaw: number; /** how far along, 0..1 */ k: number; /** how bright; + 2: only the rule of the place helps, and it is violet */ a: number }
const MAX = 28;

export class Signs {
  readonly all: Sign[] = [];
  private A = new Float32Array(MAX * 4); private B = new Float32Array(MAX * 4);
  private mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private time = { value: 0 };
  constructor(private scene: THREE.Scene, y: number) {
    for (let i = 0; i < MAX; i++) this.all.push({ on: false, kind: 0, x: 0, z: 0, rx: 1, rz: 1, yaw: 0, k: 0, a: 1 });
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], 3)); g.setIndex([0, 2, 1, 0, 3, 2]);
    for (const [n, a] of [['iA', this.A], ['iB', this.B]] as const) { const b = new THREE.InstancedBufferAttribute(a, 4); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, b); }
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { uT: this.time }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, vertexShader: /* glsl */ `
attribute vec4 iA; attribute vec4 iB;
varying vec2 vQ; varying vec2 vR; varying vec3 vK;
void main() {
  vQ = position.xz; vR = iA.zw; vK = iB.yzw;
  float c = cos(iB.x), s = sin(iB.x); vec2 q = position.xz * iA.zw;
  gl_Position = projectionMatrix * viewMatrix * vec4(iA.x + c * q.x + s * q.y, ${(y + 0.06).toFixed(2)}, iA.y - s * q.x + c * q.y, 1.0);
}`, fragmentShader: /* glsl */ `
varying vec2 vQ; varying vec2 vR; varying vec3 vK;
uniform float uT;
void main() {
  // drawn on the pixels of the floor (eight to a block), in enamel rather than light
  vec2 vP = (floor(vQ * vR * 8.0) + 0.5) / 8.0 / vR;
  float kind = vK.x, k = vK.y, r = length(vP), v = 0.0, odd = step(1.5, vK.z), al = vK.z - 2.0 * odd;
  if (kind > 2.5 && kind < 3.5) { if (r > 1.0) discard; gl_FragColor = vec4(0.0, 0.0, 0.0, smoothstep(1.0, 0.2, r) * vK.z); return; }
  float beat = 0.8 + 0.2 * sin(uT * (9.0 + 15.0 * k));
  bool thing = kind > 4.5; // (a lane, but of something that runs back)
  if (thing) kind = 1.0;
  if (kind > 3.5) {
    // a blade's reach: a wedge before him, and an edge that runs across it
    if (r > 1.0) discard;
    float w = 1.15, a = atan(vP.x, -vP.y), side = (w - abs(a)) * r * vR.x, e = min(side, (1.0 - r) * vR.x);
    if (e < 0.0) discard;
    float at = (a + w) / (2.0 * w), cut = k * 1.02;
    v = step(e, 0.22) * beat + 0.16 + step(at, cut) * 0.22 + smoothstep(0.09, 0.0, abs(at - cut)) * 0.9 + step(0.72, fract(r * vR.x * 0.8)) * 0.1;
    v = min(1.0, v * 1.1) * al * 0.92;
    gl_FragColor = vec4(vec3(0.78, 0.09, 0.04) * v, v * 0.8);
    #include <colorspace_fragment>
    return;
  }
  if (kind < 0.5) {
    if (r > 1.0) discard;
    // a small dial: its hand goes round once, and then it strikes
    float a = atan(vP.x, vP.y) / 6.2831853, t = fract(a + 1.0), edge = (1.0 - r) * vR.x, tick = step(abs(fract(t * 12.0 + 0.5) - 0.5), 0.07) * step(0.74, r);
    v = step(edge, 0.2) * beat + 0.13 + step(t, k) * (0.2 + 0.25 * k) + tick * 0.35;
  } else if (kind < 1.5) {
    vec2 e = (1.0 - abs(vP)) * vR;
    v = step(min(e.x, e.y), 0.2) * 0.9 + 0.12 + 0.2 * k + step(0.6, fract((vP.y * vR.y + abs(vP.x * vR.x) * 0.8) / 2.6 - uT * 2.4)) * (0.12 + 0.32 * k);
  } else {
    float d = (1.0 - r) * vR.x;
    if (d < 0.0) discard;
    v = step(d, 0.25) + 0.45 * smoothstep(1.3, 0.1, d);
  }
  vec3 c = !thing && kind > 0.5 && kind < 1.5 ? vec3(0.78, 0.09, 0.04) : mix(vec3(0.1, 0.42, 0.62), vec3(0.24, 0.62, 0.78), k);
  c = mix(c, vec3(0.38, 0.18, 0.75), odd);
  v = min(1.0, v * 1.1) * al * 0.92;
  gl_FragColor = vec4(c * v, v * 0.8);
  #include <colorspace_fragment>
}` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; scene.add(this.mesh);
  }
  get(kind: number, x: number, z: number, rx: number, rz = rx, yaw = 0): Sign | null {
    const s = this.all.find((o) => !o.on);
    if (s) { s.on = true; s.kind = kind; s.x = x; s.z = z; s.rx = rx; s.rz = rz; s.yaw = yaw; s.k = 0; s.a = 1; }
    return s ?? null;
  }
  update(real: number): void {
    this.time.value += real;
    let n = 0;
    for (const s of this.all) { if (!s.on || s.a <= 0.01) continue; const i = n * 4; this.A[i] = s.x; this.A[i + 1] = s.z; this.A[i + 2] = s.rx; this.A[i + 3] = s.rz; this.B[i] = s.yaw; this.B[i + 1] = s.kind; this.B[i + 2] = s.k; this.B[i + 3] = s.a; n++; }
    const g = this.mesh.geometry; g.instanceCount = n; this.mesh.visible = n > 0;
    if (n) { g.attributes.iA.needsUpdate = true; g.attributes.iB.needsUpdate = true; }
  }
  clear(): void { for (const s of this.all) s.on = false; }
  dispose(): void { this.scene.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
