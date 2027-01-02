// Brush strokes: every line of the scroll, in one instanced draw for each
// stretch of it. A stroke goes from one point to another with a bend in it; the
// shader gives it a brush's swelling and its dry end. Lines that wait for
// colour tremble a little, as if they were being drawn over and over.

import * as THREE from 'three';
import { INK_GLSL, INK_U } from './wash';
import { mulberry32 } from '../../engine/Noise';

/** line: swells and thins. leaf: pointed. wet: broad and pale. run: broken up, moving along. wave: rocks */
export const S = { LINE: 0, LEAF: 1, WET: 2, RUN: 3, WAVE: 4 } as const;
/** hidden, drawn for good, waiting for colour */
export const ON = { NO: 0, YES: 1, LINE: 2 } as const;
const COLS = 7, SPAN = 44;

const VERT = /* glsl */ `
attribute vec4 aEnds;
attribute vec4 aForm;   // z, bend, width, kind
attribute vec4 aInk;    // pigment, how dark
attribute vec2 aLife;   // seed, on
varying vec4 vS;        // along, across, seed, kind
varying vec4 vC;        // colour, alpha
varying float vL;
varying float vZ;
${INK_GLSL}
void main() {
  float t = position.x, s = position.y, seed = aLife.x, kind = aForm.w;
  vec2 d = aEnds.zw - aEnds.xy;
  float len = max(length(d), 0.01);
  vec2 dir = d / len, n = vec2(-dir.y, dir.x);
  float hump = 4.0 * t * (1.0 - t);
  float w;
  if (kind > 0.5 && kind < 1.5) w = aForm.z * pow(max(sin(3.14159 * pow(t, 0.62)), 0.0), 0.8);
  else if (kind > 1.5 && kind < 2.5) w = aForm.z * (0.35 + 0.65 * hump);
  else w = aForm.z * (0.5 + 0.5 * sqrt(hump)) * (1.0 + 0.3 * sin(seed * 7.0 + t * 5.0));
  vec2 p = aEnds.xy + d * t + n * (aForm.y * hump);
  // drawn over and over, a few times a second
  float again = floor(uInk.y * 6.0 + seed);
  if (aLife.y > 1.5) p += vec2(sin(again * 12.9 + t * 3.0), sin(again * 78.2 + t * 4.0)) * 0.045;
  if (kind > 3.5) p += vec2(sin(uInk.y * 0.5 + seed) * 0.5, sin(uInk.y * 1.3 + seed * 2.0 + t * 2.0) * 0.09);
  p += n * (s * w * 0.5);
  if (aLife.y < 0.5) p = vec2(0.0);
  vec4 wp = modelMatrix * vec4(p, aForm.x, 1.0);
  vec3 m = inkAt(wp.xy, 0.0);
  float near = step(3.0, aForm.x); // (what stands far back keeps to ink)
  vC.rgb = mix(SOOT, aInk.rgb, m.x * near * step(0.001, aInk.r + aInk.g + aInk.b));
  // things farther back are paler
  float back = clamp((9.0 - aForm.x) / 26.0, 0.0, 0.75);
  vC.a = aInk.a * (1.0 - back) * smoothstep(0.03, 0.6, m.z);
  if (aLife.y > 1.5) vC.a *= 0.82;
  if (aLife.y > 1.5) vC.rgb = mix(vC.rgb, vec3(0.05, 0.11, 0.27), 0.75 * (0.6 + 0.4 * sin(uInk.y * 2.4 + aEnds.x * 0.4)));
  if (uInkBack > 0.5) { // chalk: ink runs over it, and what it ate is only a trace
    vC.rgb = mix(CHALK, SOOT, m.x * near * 0.85);
    vC.a = aInk.a * (1.0 - back * 1.15) * smoothstep(0.03, 0.6, m.z) * (aLife.y > 1.5 ? 0.24 : 1.0);
  }
  vS = vec4(t, s, seed, kind); vL = len; vZ = w;
  gl_Position = projectionMatrix * viewMatrix * wp;
  vC.a *= mix(1.0, smoothstep(6.5, 11.0, gl_Position.w), uInkSide.y); // (in the garden nothing painted hangs before your eyes)
}`;
const FRAG = /* glsl */ `
varying vec4 vS;
varying vec4 vC;
varying float vL;
varying float vZ;
${INK_GLSL}
void main() {
  float e = abs(vS.y), a = 1.0 - smoothstep(0.72, 1.0, e);
  // the hairs of the brush part toward the end of a stroke
  float h = sin(vS.y * 9.0 + vS.z * 13.0 + sin(vS.x * vL * 1.3 + vS.z) * 1.2) * 0.5 + 0.5;
  float dry = smoothstep(0.45, 1.0, vS.x) * 0.75 + 0.12;
  if (vS.w < 0.5) a *= 1.0 - dry * h * smoothstep(0.05, 0.14, vZ);
  else if (vS.w < 1.5) a *= 0.88 + 0.12 * h;
  else if (vS.w < 2.5) a *= (0.55 + 0.45 * h) * (1.0 - e * e) * smoothstep(0.0, 0.2, vS.x) * smoothstep(1.0, 0.8, vS.x);
  else if (vS.w < 3.5) a *= smoothstep(0.15, 0.5, sin(vS.x * vL * 1.15 - uInk.y * 5.0 + vS.z * 6.0) * 0.5 + 0.5) * (1.0 - 0.5 * h);
  else a *= 1.0 - 0.4 * h;
  a *= vC.a;
  if (a < 0.01) discard;
  gl_FragColor = vec4(vC.rgb, a);
  #include <colorspace_fragment>
}`;

let mat: THREE.ShaderMaterial | null = null;
export const strokeMaterial = (): THREE.ShaderMaterial => (mat ??= new THREE.ShaderMaterial({ uniforms: { ...INK_U }, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
let base: THREE.BufferGeometry | null = null;
function strip(): THREE.BufferGeometry {
  if (base) return base;
  const p: number[] = [], idx: number[] = [];
  for (let i = 0; i < COLS; i++) p.push(i / (COLS - 1), -1, 0, i / (COLS - 1), 1, 0);
  for (let i = 0; i < COLS - 1; i++) idx.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
  base = new THREE.BufferGeometry();
  base.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); base.setIndex(idx);
  return base;
}
const LIN = new Map<number, THREE.Color>();
const pig = (h: number): THREE.Color => { let c = LIN.get(h); if (!c) LIN.set(h, c = new THREE.Color(h)); return c; };

/** x0 y0 x1 y1 z bend width kind r g b dark seed on, group */
const SIZE = 15;
export interface Look { z?: number; bend?: number; kind?: number; pigment?: number; dark?: number }

/** Collects strokes (world x and y), then makes meshes of them. */
export class Brush {
  private s: number[] = [];
  /** strokes drawn from here on belong to this group, which can be hidden or set trembling */
  group = -1;
  on: number = ON.YES;
  readonly rnd: () => number;
  constructor(seed: number) { this.rnd = mulberry32(seed); }
  get count(): number { return this.s.length / SIZE; }
  line(x0: number, y0: number, x1: number, y1: number, w: number, o: Look = {}): this {
    const c = o.pigment === undefined ? null : pig(o.pigment);
    this.s.push(x0, y0, x1, y1, o.z ?? 10.02, o.bend ?? 0, w, o.kind ?? 0, c ? c.r : 0, c ? c.g : 0, c ? c.b : 0, o.dark ?? 0.9, this.rnd() * 10, this.on, this.group);
    return this;
  }
  make(whole = false): Strokes { return new Strokes(this.s, whole); }
}

export class Strokes {
  readonly root = new THREE.Group();
  private at = new Map<number, { life: THREE.InstancedBufferAttribute; from: number; n: number }>();
  constructor(s: number[], whole: boolean) {
    const n = s.length / SIZE, order = Array.from({ length: n }, (_, i) => i), bin = new Int32Array(n), first = new Map<number, number>();
    for (let i = 0; i < n; i++) {
      const g = s[i * SIZE + 14];
      let b = whole ? 0 : Math.floor(s[i * SIZE] / SPAN);
      if (g >= 0) { const f = first.get(g); if (f === undefined) first.set(g, b); else b = f; }
      bin[i] = b;
    }
    order.sort((a, b) => bin[a] - bin[b] || s[a * SIZE + 14] - s[b * SIZE + 14] || a - b);
    for (let i = 0; i < n;) {
      let j = i;
      while (j < n && bin[order[j]] === bin[order[i]]) j++;
      const m = j - i, ends = new Float32Array(m * 4), form = new Float32Array(m * 4), ink = new Float32Array(m * 4), life = new Float32Array(m * 2), box = new THREE.Box3();
      const la = new THREE.InstancedBufferAttribute(life, 2);
      for (let k = 0; k < m; k++) {
        const q = order[i + k] * SIZE, r = Math.abs(s[q + 5]) + s[q + 6] + 0.6;
        for (let c = 0; c < 4; c++) { ends[k * 4 + c] = s[q + c]; form[k * 4 + c] = s[q + 4 + c]; ink[k * 4 + c] = s[q + 8 + c]; }
        life[k * 2] = s[q + 12]; life[k * 2 + 1] = s[q + 13];
        for (const e of [0, 2]) { box.expandByPoint(V.set(s[q + e] - r, s[q + e + 1] - r, s[q + 4])); box.expandByPoint(V.set(s[q + e] + r, s[q + e + 1] + r, s[q + 4])); }
        const g = s[q + 14];
        if (g >= 0) { const o = this.at.get(g); if (o) o.n++; else this.at.set(g, { life: la, from: k, n: 1 }); }
      }
      const g = new THREE.InstancedBufferGeometry(), b = strip();
      g.index = b.index; g.setAttribute('position', b.attributes.position);
      g.setAttribute('aEnds', new THREE.InstancedBufferAttribute(ends, 4)); g.setAttribute('aForm', new THREE.InstancedBufferAttribute(form, 4));
      g.setAttribute('aInk', new THREE.InstancedBufferAttribute(ink, 4)); g.setAttribute('aLife', la);
      g.instanceCount = m;
      g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
      const o = new THREE.Mesh(g, strokeMaterial());
      o.renderOrder = 3;
      this.root.add(o);
      i = j;
    }
  }
  /** Hide a group, show it for good, or let it wait for colour. */
  set(group: number, on: number): void {
    const o = this.at.get(group);
    if (!o || o.life.array[o.from * 2 + 1] === on) return;
    for (let k = 0; k < o.n; k++) o.life.array[(o.from + k) * 2 + 1] = on;
    o.life.addUpdateRange(o.from * 2, o.n * 2);
    o.life.needsUpdate = true;
  }
  dispose(): void { this.root.removeFromParent(); for (const m of this.root.children) (m as THREE.Mesh).geometry.dispose(); }
}
const V = new THREE.Vector3();
