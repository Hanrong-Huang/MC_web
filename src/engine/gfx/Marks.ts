// What a blow leaves in the air for a moment: a cut, a splash, a wash, a ring, a
// seal. One small pool and one instanced draw, in the main
// world and in every rift. In the scroll they
// are ink (soft hairs, bleeding rims); elsewhere the same shapes are laid on the
// grid of the blocks' own pixels, in the colours of the place. No light is added
// to the picture: a mark is paint, never a glare.

import * as THREE from 'three';

export const M = { CUT: 0, SPLAT: 1, WASH: 2, RING: 3, SEAL: 4 } as const;
export interface Mark {
  kind: number;
  x: number; y: number; z: number;
  /** which way it runs (the world's own directions; it is drawn square to the eye) */
  dx?: number; dy?: number; dz?: number;
  /** length and height, in blocks */
  w: number; h: number;
  /** a cut: how far its middle bulges to the left of its way (-1..1) */
  bend?: number;
  /** seconds until it is gone, seconds before it begins */
  life: number; wait?: number;
  /** size at the end (default 1) */
  grow?: number;
  /** colour (sRGB) and how much of it covers */
  color: number; a?: number;
  /** pixels to a block (0: no grid, as a brush leaves it) */
  grid?: number;
  /** 0 full and wet, 1 hardly any paint in the brush */
  dry?: number;
  /** lies on the ground */
  flat?: boolean;
  /** goes along with somebody */
  on?: { x: number; y: number; z: number };
}

const N = 72;
const VERT = /* glsl */ `
attribute vec4 iPos;   // middle, seed
attribute vec4 iDir;   // way, kind (+ 16: lies on the ground)
attribute vec4 iSize;  // half length, half height, bend, cover
attribute vec4 iCol;   // colour, share of its life
attribute vec3 iEx;    // pixels to a block, dryness, seconds since it began
varying vec2 vP;
flat varying vec4 vS;
flat varying vec4 vC;
flat varying vec4 vE;
flat varying vec2 vH;
void main() {
  bool lies = iDir.w > 15.5;
  vec3 right = lies ? vec3(1.0, 0.0, 0.0) : vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 up = lies ? vec3(0.0, 0.0, -1.0) : vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec2 d = vec2(dot(right, iDir.xyz), dot(up, iDir.xyz));
  float l = length(d);
  d = l > 0.05 ? d / l : vec2(1.0, 0.0);
  vP = position.xy * 2.0;
  vec2 q = vP * iSize.xy;
  // (on a grid the picture stays upright: only the way is turned, in the other shader)
  q = vec2(d.x * q.x - d.y * q.y, d.y * q.x + d.x * q.y);
  vS = vec4(iPos.w, mod(iDir.w, 16.0), iSize.z, iSize.w);
  vC = iCol; vE = vec4(iEx, l); vH = iSize.xy;
  vec4 p = viewMatrix * vec4(iPos.xyz + right * q.x + up * q.y, 1.0);
  gl_Position = projectionMatrix * p;
}`;
const FRAG = /* glsl */ `
varying vec2 vP;
flat varying vec4 vS;
flat varying vec4 vC;
flat varying vec4 vE;
flat varying vec2 vH;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float soft(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
void main() {
  float seed = vS.x, kind = vS.y, k = vC.a, secs = vE.z, dry = vE.y, a = 0.0;
  vec2 p = vP;
  float grid = vE.x;
  if (grid > 0.0) p = (floor(p * vH * grid) + 0.5) / (vH * grid);
  vec3 col = vC.rgb;
  float edge = grid > 0.0 ? 0.001 : 0.10;
  if (kind < 0.5) {
    // a cut: a point, a belly early on, and a long end where the hairs part
    float t = p.x * 0.5 + 0.5, bow = vS.z * (0.5 - p.x * p.x), w = 0.44 * pow(max(t, 0.0), 0.22) * pow(max(1.0 - t, 0.0), 0.62) * (1.0 + 0.16 * sin(t * 9.0 + seed * 6.0));
    float v = (p.y - bow * 0.9) / max(w, 0.001);
    a = 1.0 - smoothstep(1.0 - edge * 2.0, 1.0, abs(v));
    // on its way: the brush gets there first, the paint is behind it
    float head = min(1.0, secs * 15.0);
    a *= 1.0 - smoothstep(head - 0.02, head + 0.02, t);
    float hair = soft(vec2(v * 5.5 + seed * 7.0, t * vH.x * 1.7 + seed)) * 0.72 + soft(vec2(v * 13.0 + seed, t * vH.x * 3.0)) * 0.28;
    float gone = dry * (0.18 + 0.62 * t) + smoothstep(0.3, 1.0, k) * 1.05;
    a *= smoothstep(gone - (grid > 0.0 ? 0.001 : 0.16), gone + (grid > 0.0 ? 0.0 : 0.05), hair + 0.06);
    if (grid <= 0.0) col = mix(col, col + 0.10, smoothstep(0.35, 0.9, hair) * 0.35);
  } else if (kind < 1.5) {
    // a splash: an uneven blot, a few streaks thrown out of it and drops beyond them; it dries from the middle
    float r = length(p), s = seed * 40.0;
    vec2 e = p / max(r, 0.001);
    float rim = 0.30 + 0.26 * soft(e * 1.6 + s) + 0.10 * soft(e * 5.0 + s * 1.7);
    float body = 1.0 - smoothstep(rim - edge * 0.45, rim, r);
    a = body * mix(1.0, 0.5 + 0.5 * smoothstep(0.5, 0.95, r / rim), smoothstep(0.08, 0.6, k));
    for (int i = 0; i < 6; i++) {
      float f = float(i), h = hash(vec2(seed * 7.0, f)), b = seed * 6.283 + f * 1.05 + h * 0.9, far = 0.55 + 0.38 * hash(vec2(f, seed * 3.0));
      vec2 d = vec2(cos(b), sin(b)); float on = dot(p, d), off = abs(p.x * d.y - p.y * d.x), z = 0.022 + 0.05 * hash(vec2(seed + 3.0, f));
      a = max(a, (1.0 - smoothstep(z - edge * 0.25, z, length(p - d * far))));
      if (h > 0.45) a = max(a, step(rim * 0.8, r) * step(0.0, on) * (1.0 - smoothstep(0.7, 1.0, off / max((far * 0.9 - on) * 0.13, 0.0001))) * step(on, far * 0.9));
    }
    a *= 1.0 - smoothstep(0.3, 1.0, k + 0.22 * soft(p * 3.0 + s) - 0.08);
  } else if (kind < 2.5) {
    // a wash: pale, spreading, darkest where its edge came to rest
    float n = soft(p * 2.1 + seed * 11.0) * 0.6 + soft(p * 5.0 + seed * 5.0) * 0.4, r = length(p) + (n - 0.5) * 0.55, out_ = 0.72;
    float body = 1.0 - smoothstep(out_ - (grid > 0.0 ? 0.001 : 0.06), out_, r);
    a = body * (0.45 + 0.35 * n + (grid > 0.0 ? 0.0 : 0.5) * smoothstep(out_ - 0.24, out_ - 0.03, r));
    a *= smoothstep(k * 1.25 - 0.45, k * 1.25 - 0.1, n * 0.75 + 0.1);
  } else if (kind < 3.5) {
    // a ring drawn in one go
    float r = length(p), an = fract((atan(p.y, p.x) + seed * 6.283) / 6.283), w = 0.13 * (0.35 + 0.65 * (1.0 - an)) * (1.0 - 0.55 * k), v = (r - 0.82 + 0.02 * sin(an * 9.0)) / max(w, 0.001);
    a = 1.0 - smoothstep(1.0 - edge * 3.0, 1.0, abs(v));
    float hair = soft(vec2(v * 4.5 + seed * 3.0, an * 14.0)), gone = dry * (0.1 + 0.6 * an) + smoothstep(0.35, 1.0, k) * 1.05;
    a *= smoothstep(gone - (grid > 0.0 ? 0.001 : 0.15), gone + 0.04, hair + 0.06) * step(an, min(0.94, secs * 7.0));
  } else {
    // a seal: a stamped square, a few strokes left bare in it
    vec2 q = abs(p); float n = soft(p * 9.0 + seed * 20.0);
    a = (1.0 - smoothstep(0.84, 0.92, max(q.x, q.y) + (n - 0.5) * 0.10));
    float bare = max(max(step(abs(p.x + 0.38), 0.075) * step(abs(p.y), 0.56), step(abs(p.x - 0.3), 0.075) * step(abs(p.y + 0.06), 0.5)), max(step(abs(p.y - 0.5), 0.075) * step(abs(p.x - 0.1), 0.5), step(abs(p.y + 0.12), 0.07) * step(abs(p.x), 0.4)));
    a *= (1.0 - bare) * smoothstep(0.12, 0.3, n + 0.12) * (1.0 - smoothstep(0.65, 1.0, k));
  }
  a *= vS.w;
  if (a < 0.01) discard;
  gl_FragColor = vec4(col, a);
  #include <colorspace_fragment>
}`;

const LIN = new Map<number, THREE.Color>();
const lin = (h: number): THREE.Color => { let c = LIN.get(h); if (!c) LIN.set(h, c = new THREE.Color(h)); return c; };
interface Live extends Mark { t: number; seed: number }

export class Marks {
  private list: Live[] = [];
  private mesh: THREE.Mesh;
  private geo = new THREE.InstancedBufferGeometry();
  private A = [4, 4, 4, 4, 3].map((n) => new Float32Array(N * n));
  private attrs: THREE.InstancedBufferAttribute[];
  constructor(scene: THREE.Scene) {
    this.geo.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
    this.geo.setIndex([0, 1, 2, 0, 2, 3]);
    this.attrs = ['iPos', 'iDir', 'iSize', 'iCol', 'iEx'].map((name, i) => { const at = new THREE.InstancedBufferAttribute(this.A[i], i < 4 ? 4 : 3); at.setUsage(THREE.DynamicDrawUsage); this.geo.setAttribute(name, at); return at; });
    this.geo.instanceCount = 0;
    this.mesh = new THREE.Mesh(this.geo, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 7; this.mesh.visible = false;
    scene.add(this.mesh);
  }
  get count(): number { return this.list.length; }
  add(m: Mark): void {
    if (this.list.length >= N) this.list.shift();
    this.list.push({ ...m, x: m.x - (m.on?.x ?? 0), y: m.y - (m.on?.y ?? 0), z: m.z - (m.on?.z ?? 0), t: -(m.wait ?? 0), seed: Math.random() });
  }
  /** `light`: how bright the place is (paint does not shine at night) */
  update(dt: number, light = 1): void {
    const l = this.list;
    for (let i = l.length - 1; i >= 0; i--) if ((l[i].t += dt) >= l[i].life) l.splice(i, 1);
    const [pos, dir, size, col, ex] = this.A;
    let n = 0;
    for (const m of l) {
      if (m.t < 0) continue;
      const o = n * 4, k = m.t / m.life, c = lin(m.color), pop = m.kind === M.CUT ? 1 : m.kind === M.SEAL ? 1 + 0.35 * Math.max(0, 1 - m.t / 0.06) : 0.55 + 0.45 * (1 - (1 - Math.min(1, m.t / 0.09)) ** 3), g = pop * (1 + ((m.grow ?? 1) - 1) * (1 - (1 - k) ** 2)) / 2;
      pos[o] = m.x + (m.on?.x ?? 0); pos[o + 1] = m.y + (m.on?.y ?? 0); pos[o + 2] = m.z + (m.on?.z ?? 0); pos[o + 3] = m.seed;
      dir[o] = m.dx ?? 0; dir[o + 1] = m.dy ?? 0; dir[o + 2] = m.dz ?? 0; dir[o + 3] = m.kind + (m.flat ? 16 : 0);
      size[o] = m.w * g; size[o + 1] = m.h * g; size[o + 2] = m.bend ?? 0; size[o + 3] = m.a ?? 1;
      col[o] = c.r * light; col[o + 1] = c.g * light; col[o + 2] = c.b * light; col[o + 3] = k;
      ex[n * 3] = m.grid ?? 0; ex[n * 3 + 1] = m.dry ?? 0.4; ex[n * 3 + 2] = m.t;
      n++;
    }
    this.geo.instanceCount = n; this.mesh.visible = n > 0;
    if (n) this.attrs.forEach((a) => { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; });
  }
  clear(): void { this.list.length = 0; }
  dispose(): void { this.mesh.removeFromParent(); this.geo.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}
