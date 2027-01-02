// Into the painting. Behind a wall with a round gate lies a small garden: while
// you are on the scroll it is not there, and when you turn toward the gate the
// flat hills come apart, the picture gets depth and you walk about in it. Out
// through the gate it folds up again. Nobody fights in here.
//
// What stands here is drawn, not built (the blocks under it can't be seen, see
// map.ts), so that it can fold: everything hangs on one group whose depth goes
// from nothing to what it is.

import * as THREE from 'three';
import { clamp01, damp, reducedMotion, smoother } from '../../engine/ease';
import { m, type Msg } from '../../i18n';
import type { Cue } from '../run/Level';
import type { Run } from '../run/Run';
import type { Shot } from '../run/View';
import { bindingFor, keyMsg } from '../../engine/Keybinds';
import { FISH, LEAVES, POOL_FRAG, ROCK_FRAG, SLOPE, WALL_FRAG, POOL_VERT, type Garden } from './garden';
import { splash } from './foes';
import { drawOne } from './draw';
import { Brush, type Strokes } from './strokes';
import { INK_GLSL, INK_U } from './wash';
import { GARDENS, pool, type Yard } from './yard';

const WALL = 3.4, WATER = -0.42, TURN = 1.1;
/** the pool's edge, as in yard.ts; w is (x, z) from the gate */
const fl = (x: number): string => x.toFixed(3), v2 = (x: number, y: number): string => `vec2(${fl(x)}, ${fl(y)})`;
const SHORE = (g: Yard): string => /* glsl */ `
float edge(vec2 w) { return length((w - ${v2(g.pond[0], g.pond[1])}) / ${v2(g.pond[2], g.pond[3])}) - 1.0 + 0.07 * sin(w.x * 1.3 + 0.6) + 0.06 * sin(w.y * 1.7 + w.x * 0.5); }`;

const FLOOR = (g: Yard): string => /* glsl */ `
varying vec2 vQ; varying vec3 vL;
uniform float uSee;
${INK_GLSL}
${SHORE(g)}
${LEAVES}
void main() {
  vec2 p = vec2(vL.x, -vL.z); float g = inkGrain(p * vec2(0.7, 0.8)), h = inkGrain(p * 2.3 + 5.0), d = edge(p);
  if (d < 0.0 && p.y > 0.0) discard;
  vec3 c = mix(PAPER * 1.02, vec3(0.46, 0.50, 0.38), smoothstep(-0.2, 0.9, g + 0.35 * h) * 0.5); // moss, in washes
  c = mix(c, vec3(0.30, 0.36, 0.27), smoothstep(0.3, 1.0, h) * smoothstep(0.0, 0.8, g) * 0.35);
  // flat stones to step on: from the gate to the bridge, and on to the pavilion
  float st = 9.0; for (int i = 0; i < ${g.pavilion ? 9 : 8}; i++) { float f = float(i); vec2 o = f < 3.0 ? vec2(0.12 * sin(f * 2.3) - 0.05, 0.4 + f * 0.95) : ${g.pavilion ? 'vec2(1.9 + (f - 3.0) * 0.72, 3.2 + (f - 3.0) * 1.0 + 0.2 * sin(f * 1.9))' : 'vec2(1.5 + (f - 3.0) * 0.42 + 0.15 * sin(f * 2.1), 3.1 + (f - 3.0) * 0.95)'}; st = min(st, length((p - o) / vec2(0.52 + 0.06 * sin(f * 3.1), 0.38)) - 1.0 + 0.10 * sin(atan(p.y - o.y, p.x - o.x) * 3.0 + f)); }
  c = mix(c, mix(vec3(0.34, 0.35, 0.34), PAPER * 0.84, 0.5 + 0.5 * h), 1.0 - smoothstep(-0.05, 0.02, st)); c = mix(c, SOOT, (1.0 - smoothstep(0.03, 0.13, abs(st))) * 0.75);
  // the pool's rim: stones set in a row, wet toward the water
  float a = atan((p.y - ${fl(g.pond[1])}) / ${fl(g.pond[3])}, (p.x - (${fl(g.pond[0])})) / ${fl(g.pond[2])}), k = abs(fract(a * ${fl(g.pavilion ? 5.1 : 3.0)}) - 0.5) * 2.0, rim = (1.0 - smoothstep(0.075, 0.095, d + 0.012 * h));
  c = mix(c, mix(vec3(0.20, 0.215, 0.225), PAPER * 0.72, smoothstep(0.0, 0.08, d) * (0.6 + 0.4 * sin(floor(a * ${fl(g.pavilion ? 5.1 : 3.0)} + 0.5) * 7.0))), rim); c = mix(c, SOOT, rim * max(smoothstep(0.86, 0.95, k), 1.0 - smoothstep(0.0, 0.012, d)) * 0.9); c = mix(c, SOOT, (1.0 - smoothstep(0.008, 0.02, abs(d - 0.085))) * 0.7);
  // what stands here keeps the light off the ground, to one side
  float sdw = 0.0; vec3 q; ${g.things.map(([x, z, w]) => `q = vec3(${fl(x)}, ${fl(z)}, ${fl(w * 1.15)}); sdw = max(sdw, 1.0 - smoothstep(0.35, 1.05, length((p - q.xy - vec2(0.55 * q.z, 0.05)) / vec2(q.z * 1.25, 0.42)) + 0.14 * h));`).join(' ')}
  ${g.pavilion ? `vec2 pv = abs(p - ${v2(g.pavilion.x + 0.5, g.pavilion.z + 0.1)}); sdw = max(sdw, (1.0 - smoothstep(1.9, 3.0, max(pv.x, pv.y * 1.15) + 0.25 * g)) * 0.85);` : ''} sdw = max(sdw, 0.8 * (1.0 - smoothstep(0.0, 1.5, ${fl(g.back)} - p.y + 0.4 * g)));
  c = mix(c, vec3(0.20, 0.23, 0.25), sdw * 0.5);
  // bamboo you don't see, off to the sides: its shadow on the moss
  float grove = smoothstep(4.2, 7.5, abs(p.x + 0.6) + 1.2 * g + 2.0 * (1.0 - smoothstep(-2.5, 2.0, p.y))); c = mix(c, vec3(0.22, 0.27, 0.25), leaves(vec2(p.x, p.y * 1.25)) * grove * 0.55);
  // the paper it is painted on: nothing beyond
  float e = min(min(vL.x - (${fl(g.left)}), ${fl(g.right)} - vL.x), ${fl(g.back + 0.2)} - p.y), al = smoothstep(0.0, 2.4, e + 1.1 * g) * uSee;
  if (al < 0.02) discard;
  gl_FragColor = vec4(c, al);
  #include <colorspace_fragment>
}`;
const LOCAL = /* glsl */ `varying vec2 vQ; varying vec3 vL; void main() { vQ = uv; vL = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
/** the pool's shader was made for an upright sheet: it gets the same picture of a level one */
const LEVEL = (z0: number, d: number): string => /* glsl */ `varying vec2 vQ; varying vec2 vW; uniform vec4 uBox; void main() { vQ = vec2(uv.x, 1.0 - clamp((-position.z - ${fl(z0)}) / ${fl(d)}, 0.0, 1.0)); vQ.y = 1.0 - vQ.y; vW = vec2(position.x, -position.z); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

const BOX_VERT = /* glsl */ `attribute vec4 aFace; attribute vec3 color; varying vec4 vF; varying vec3 vC; varying vec3 vL; void main() { vF = aFace; vC = color; vL = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const BOX_FRAG = /* glsl */ `
varying vec4 vF; varying vec3 vC; varying vec3 vL;
uniform float uSee;
${INK_GLSL}
void main() {
  vec2 q = vF.xy; vec3 c = vC; float g = inkGrain(q * 1.3 + vL.xz);
  if (vF.z > 0.0) {
    // a drawn edge, now thick and now thin, and a wash that did not take everywhere
    vec2 d = min(q, vF.zw - q); float e = min(d.x, d.y), w = 0.035 + 0.02 * sin(q.x * 2.1 + q.y * 1.7 + vL.x);
    c *= 0.94 + 0.10 * g; c = mix(c, SOOT, (1.0 - smoothstep(w * 0.6, w, e)) * 0.88);
  } else {
    // tiles of a roof: rows that run to the top, round ends along the eaves
    float k = abs(fract(q.x) - 0.5) * 2.0, t = q.y; c = mix(c, PAPER * 0.5, 0.22 * smoothstep(0.5, 0.05, k) * (0.6 + 0.4 * g)); c = mix(c, SOOT, smoothstep(0.66, 0.96, k) * 0.7);
    c = mix(c, SOOT, 1.0 - smoothstep(0.03, 0.07, t)); c = mix(c, SOOT, smoothstep(0.9, 1.0, t)); c = mix(c, SOOT, (1.0 - smoothstep(0.02, 0.05, abs(-vF.w - 0.5))) * 0.8);
  }
  if (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5) > uSee) discard;
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}`;

/** hills behind it and to its sides, out of the mist that it stands over: how far, how high, how dark */
const RANGES = [[9, 2.6, 0.62, 1.0], [20, 5.2, 0.44, 1.9], [36, 8.6, 0.3, 3.2]] as const;
/** (they count as standing right behind the wall, in front of the road's own hills) */
const AFAR = /* glsl */ `varying vec2 vQ; varying vec3 vL; uniform float uBack; void main() { vQ = uv; vL = position; vec4 v = modelViewMatrix * vec4(position, 1.0); float d = length(cameraPosition - (modelMatrix * vec4(0.0, 0.0, -uBack, 1.0)).xyz); v.xyz *= (d + 0.5) / (d - position.z - uBack); gl_Position = projectionMatrix * v; }`;
const RANGE_FRAG = /* glsl */ `
varying vec2 vQ; varying vec3 vL;
uniform float uSee; uniform vec4 uRange; // how high, how dark, scale, seed
${INK_GLSL}
void main() {
  vec2 p = vL.xy; float s = uRange.z, x = p.x / s + uRange.w;
  float a = 0.5 + 0.5 * sin(x * 0.33 + 1.3 * sin(x * 0.17)), t = smoothstep(0.35, 0.8, a), h = uRange.x * (0.25 + 0.75 * t * (0.7 + 0.3 * sin(x * 0.71)) ) + s * (0.16 * sin(x * 1.9 + sin(x * 0.9)) + 0.07 * sin(x * 5.3));
  float d = h - p.y; if (d < 0.0) discard;
  float q = p.x + sin(p.y * 0.6 / s) * 0.7, dry = sin(q * 2.3 / s + sin(p.y * 1.1 / s) * 1.7) * sin(q * 1.1 / s - p.y * 0.4 / s);
  float ink = (1.0 - smoothstep(0.0, (3.2 + 1.2 * dry) * s, d)) * (0.72 + 0.2 * dry) + 0.5 * (1.0 - smoothstep(0.0, 0.16 * s, d));
  vec3 c = mix(vec3(0.17, 0.20, 0.23), mix(vec3(0.06, 0.25, 0.36), vec3(0.12, 0.36, 0.28), smoothstep(0.3, 2.6, d / s)), uInk.z * 0.8);
  float al = ink * uRange.y * uSee * smoothstep(0.0, 0.16, vQ.x) * smoothstep(1.0, 0.84, vQ.x); if (al < 0.01) discard;
  gl_FragColor = vec4(c, al);
  #include <colorspace_fragment>
}`;

interface Koi { x: number; z: number; way: number; v: number; len: number; kind: number; seed: number; t: number; bend: number; fear: number }
const RED = [0.50, 0.060, 0.03], PALE = [0.60, 0.585, 0.53], TIMBER = [0.20, 0.11, 0.07], TILE = [0.060, 0.085, 0.095];

interface Made { y: Yard; root: THREE.Group; fish: Koi[]; pads: number[][]; lines: Strokes }

export class Moon {
  /** you are in there (or on the way in) */
  in = false;
  /** how far it has opened */
  private k = 0;
  /** the garden you are in, or were in last */
  private g: Made | null = null;
  private made: Made[] = [];
  private get root(): THREE.Group { return this.g!.root; }
  private mats: THREE.Material[] = [];
  private see = { value: 0 };
  private at = -1;
  private still = 0;
  private wet = false;
  private ask = 0;
  private shot: Extract<Shot, { kind: 'top' }> = { kind: 'top', yaw: 0, dist: 11.4, pitch: -0.35, fov: 42, wide: 10 };
  readonly did = { in: 0, read: 0 };

  constructor(private run: Run, private garden: Garden, private side: Shot) {}

  private mat(v: string, f: string, own: Record<string, THREE.IUniform> = {}, o: Partial<THREE.ShaderMaterialParameters> = {}): THREE.ShaderMaterial {
    const x = new THREE.ShaderMaterial({ uniforms: { ...INK_U, uSee: this.see, ...own }, vertexShader: v, fragmentShader: f, side: THREE.DoubleSide, transparent: true, depthWrite: false, ...o }); this.mats.push(x); return x;
  }
  /** (made the first time a gate is near) */
  private build(n: number): Made {
    const YARD = GARDENS[n], small = n > 0, root = new THREE.Group(), fish: Koi[] = [], pads: number[][] = [], [cx, cz, rx, rz] = YARD.pond, x0 = small ? cx - rx - 0.9 : -9.5, z0 = small ? cz - rz - 0.8 : 2.6, x1 = small ? cx + rx + 0.9 : 4, z1 = small ? cz + rz + 0.8 : 11.9;
    this.run.scene.add(root);
    const level = (x0: number, x1: number, z0: number, z1: number, y: number): THREE.BufferGeometry => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([x0, y, -z0, x1, y, -z0, x1, y, -z1, x0, y, -z1], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; };
    const add = (g: THREE.BufferGeometry, x: THREE.Material, order: number): THREE.Mesh => { const o = new THREE.Mesh(g, x); o.renderOrder = order; root.add(o); return o; };
    add(level(YARD.left, YARD.right, -3.6, YARD.back + 0.2, 0), this.mat(LOCAL, FLOOR(YARD), {}, { depthWrite: true }), -1);
    add(level(x0, x1, z0, z1, WATER), this.mat(LEVEL(small ? z0 : 3, small ? z1 - z0 : 8), `#define SHORE\n${SHORE(YARD)}\n${POOL_FRAG}\nfloat shore(vec2 w) { return edge(w); }`, { uBox: { value: new THREE.Vector4(x0, 0, x1 - x0, small ? z1 - z0 : 8) } }), 1);
    // the far wall, its windows, and two lower ones that step back at its ends
    const wall = (x: number, w: number, h: number, z: number, pane: number, y = 2.0): void => { const g = new THREE.PlaneGeometry(w, h), o = add(g, this.mat(POOL_VERT, WALL_FRAG, { uBox: { value: new THREE.Vector4(0, 0, w, h) }, uMoon: { value: new THREE.Vector3(0, 0, -1) }, uPane: { value: new THREE.Vector3(-4.4, y, pane) } }), -2); o.position.set(x + w / 2, h / 2, -z); o.userData.x = x; };
    if (small) { wall(-5.6, 11.2, 3.3, YARD.back - 0.3, 0.55, 1.5); wall(-9, 4, 2.8, YARD.back + 0.3, 0, 1.6); wall(5, 4, 2.8, YARD.back + 0.3, 0, 1.6); } else { wall(-9, 15.4, 3.6, YARD.back - 0.3, 0.6, 1.55); wall(5.6, 5.2, 3.0, YARD.back + 0.3, 0, 1.6); }
    for (const [x, z, , h] of YARD.things) { const w = h * 0.8, g = new THREE.PlaneGeometry(w, h), o = add(g, this.mat(POOL_VERT, ROCK_FRAG.replace('smoothstep(0.0, 0.06, vQ.y)', 'smoothstep(0.0, 0.06, vQ.y) * uSee').replace('uniform vec4 uBox;', 'uniform vec4 uBox;\nuniform float uSee;'), { uBox: { value: new THREE.Vector4(Math.abs(x * 3.7), 0, w, h) } }), 2); o.position.set(x, h / 2 - 0.05, -z); }
    this.timber(YARD, root);
    RANGES.forEach(([z, h, dark, s], i) => { const g = new THREE.PlaneGeometry(70 + z * 2.4, h * 1.4 + 10); g.translate(0, h * 0.7 - 5, -YARD.back - z); add(g, this.mat(AFAR, RANGE_FRAG, { uBack: { value: YARD.back }, uRange: { value: new THREE.Vector4(h, dark, s, i * 7.3 + n * 4.1) } }), -5 - i); });
    // bamboo at the back, where it hides nothing, and a plum by the pavilion
    const b = new Brush(12);
    if (small) { drawOne(b, 'plum', -3.4, 0, -8.7, 1.15); for (const [x, z, s] of [[6, 9, 0.5], [-9.4, 5.6, 0.7], [-10.4, 8.4, 0.62], [9.2, 5.4, 0.7]]) drawOne(b, 'bamboo', x, 0, -z, s); drawOne(b, 'grass', 1.9, 0, -8.6, 1); drawOne(b, 'grass', -5.6, 0, -4.4, 0.9); } else { for (const [x, z, s] of [[-9.6, 9.6, 0.55], [-8.2, 13, 0.62], [8.6, 12.6, 0.6], [-13, 6.4, 0.8], [-14.2, 9.4, 0.7], [12.4, 6.8, 0.78], [13.6, 10.2, 0.7]]) drawOne(b, 'bamboo', x, 0, -z, s); drawOne(b, 'plum', 2.6, 0, -12.4, 0.85); drawOne(b, 'grass', -6.4, 0, -11.2, 1); drawOne(b, 'grass', 3.9, 0, -4.6, 1); drawOne(b, 'reed', 2.5, -0.4, -9.2, 0.55); }
    const lines = b.make(true); root.add(lines.root);
    const put = (x: number, z: number, way: number, len: number, kind: number): void => { fish.push({ x, z, way, v: 0.5, len, kind, seed: Math.random() * 9, t: Math.random() * 6, bend: 0, fear: 0 }); };
    if (small) { put(-2.4, 6, 0.3, 2.9, FISH.KOI); put(-3.6, 6.6, 2, 1, FISH.RED); put(-0.4, 5.6, 4, 0.9, FISH.RED); for (const [x, z, s] of [[-4.2, 5, 1.2], [-3.6, 4.5, 0.9], [0.3, 7.1, 1.1]]) pads.push([x, z, s, FISH.PAD]); pads.push([-4, 4.8, 0.7, FISH.FLOWER]); } else {
    put(-4, 5.4, 0.3, 3.1, FISH.KOI);
    for (const [x, z, w, l, k] of [[-6, 7, 1, 1.5, 0], [-1, 9, 3, 1.15, 0], [-6.6, 8.4, 0.4, 1.2, 0], [0.6, 8.6, 2.5, 1, 0], [-2, 5, 2.9, 1.25, 0], [1.4, 6.9, 2, 1.1, 2], [-4.4, 9.4, 5.9, 1.05, 0]]) put(x, z, w, l, k);
    for (const [x, z, s] of [[-7, 6, 1.5], [-6.3, 5.1, 1.1], [-1.9, 9.9, 1.4], [-0.9, 9.5, 1], [1.9, 7.9, 1.2], [-6.9, 9.3, 1]]) pads.push([x, z, s, FISH.PAD]);
    pads.push([-6.7, 5.7, 0.85, FISH.FLOWER], [-1.4, 9.8, 0.7, FISH.FLOWER]);
    }
    return { y: YARD, root, fish, pads, lines };
  }
  /** The bridge, the pavilion and its lantern: boxes with drawn edges. */
  private timber(YARD: Yard, root: THREE.Group): void {
    const p: number[] = [], c: number[] = [], f: number[] = [], idx: number[] = [];
    const quad = (v: number[][], w: number, h: number, t: number[], k: number): void => { const n = p.length / 3; for (const q of v) { p.push(q[0], q[1], -q[2]); c.push(t[0] * k, t[1] * k, t[2] * k); } f.push(0, 0, w, h, w, 0, w, h, w, h, w, h, 0, h, w, h); idx.push(n, n + 1, n + 2, n, n + 2, n + 3); };
    const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, t: number[]): void => {
      const w = x1 - x0, h = y1 - y0, d = z1 - z0;
      quad([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], w, d, t, 1.08); quad([[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]], w, h, t, 0.74);
      quad([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], d, h, t, 0.52); quad([[x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0]], d, h, t, 0.60);
    };
    for (const [a, b, z0, z1] of YARD.spans) {
      const long = b - a > z1 - z0, n = Math.max(2, Math.round((long ? b - a : z1 - z0) / 1.5));
      for (let i = 0; i < n; i++) { const s = i / n, e = (i + 1) / n; if (long) box(a + (b - a) * s, a + (b - a) * e, -0.18, 0.02, z0, z1, PALE); else box(a, b, -0.18, 0.02, z0 + (z1 - z0) * s, z0 + (z1 - z0) * e, PALE); }
      for (const x of [a + 0.2, b - 0.45]) for (const z of [z0 + 0.3, z1 - 0.5]) box(x, x + 0.24, -1.6, -0.18, z, z + 0.24, [0.3, 0.3, 0.28]);
    }
    // low rails, on the sides where you would fall in
    const rail = (x0: number, z0: number, x1: number, z1: number): void => { const l = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(l / 1.5)); for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, z = z0 + (z1 - z0) * i / n; box(x - 0.06, x + 0.06, 0, 0.62, z - 0.06, z + 0.06, RED); } box(Math.min(x0, x1) - 0.045, Math.max(x0, x1) + 0.045, 0.5, 0.6, Math.min(z0, z1) - 0.045, Math.max(z0, z1) + 0.045, RED); };
    if (YARD.pavilion) {
    rail(-1.1, 3.9, -1.1, 6.3); rail(0.9, 3.9, 0.9, 8.1); rail(-5.1, 6.3, -1.1, 6.3); rail(-3.1, 8.1, 0.9, 8.1); rail(-5.1, 6.3, -5.1, 11); rail(-3.1, 8.1, -3.1, 11);
    const { x, z, r } = YARD.pavilion, q = 1.6;
    box(x - 2, x + 2, 0, 0.1, z - 2, z + 2, PALE);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { box(x + sx * q - 0.13, x + sx * q + 0.13, 0.1, 2.75, z + sz * q - 0.13, z + sz * q + 0.13, RED); box(x + sx * q - 0.24, x + sx * q + 0.24, 0.1, 0.32, z + sz * q - 0.24, z + sz * q + 0.24, [0.4, 0.4, 0.38]); }
    for (const s of [-1, 1]) { box(x - q, x + q, 2.4, 2.66, z + s * q - 0.08, z + s * q + 0.08, TIMBER); box(x + s * q - 0.08, x + s * q + 0.08, 2.4, 2.66, z - q, z + q, TIMBER); box(x + s * q - 0.15, x + s * q + 0.15, 0.5, 0.6, z - q, z + q, TIMBER); }
    box(x - q, x + q, 0.5, 0.6, z + q - 0.15, z + q + 0.15, TIMBER);
    // the roof: four slopes that sag, with their corners drawn up
    const N = 8, M = 5, at = (e: number, i: number, j: number): number[] => { const a = i / N * 2 - 1, t = j / M, w = (r + 0.35) * Math.pow(1 - t, 1.25) + 0.05 * (1 - t), up = 2.62 + 2.1 * Math.pow(t, 1.5) * 1.0 + 0.55 * Math.pow(Math.abs(a), 3) * Math.pow(1 - t, 3), [u, v] = [a * w, w]; return e === 0 ? [x + u, up, z - v] : e === 1 ? [x + v, up, z + u] : e === 2 ? [x - u, up, z + v] : [x - v, up, z - u]; };
    for (let e = 0; e < 4; e++) { const k = [0.95, 0.72, 0.6, 1.1][e], n0 = p.length / 3; for (let j = 0; j <= M; j++) for (let i = 0; i <= N; i++) { const v = at(e, i, j); p.push(v[0], v[1], -v[2]); c.push(TILE[0] * k * 1.5, TILE[1] * k * 1.5, TILE[2] * k * 1.5); f.push(i / N * 10, j / M, -1, -Math.abs(i / N - 0.5)); } for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { const o = n0 + j * (N + 1) + i; idx.push(o, o + 1, o + N + 1, o + 1, o + N + 2, o + N + 1); } }
    box(x - 0.14, x + 0.14, 4.6, 5.1, z - 0.14, z + 0.14, TIMBER);
    // a lantern, lit
    box(x - 0.02, x + 0.02, 1.95, 2.5, z - 0.02, z + 0.02, TIMBER); box(x - 0.24, x + 0.24, 1.45, 1.98, z - 0.24, z + 0.24, [1.15, 0.34, 0.10]);
    }
    // the stone with the writing on it
    const [wx, wz] = YARD.words; box(wx - 0.65, wx + 0.65, 0, 0.25, wz - 0.4, wz + 0.4, [0.36, 0.37, 0.36]);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setAttribute('aFace', new THREE.Float32BufferAttribute(f, 4)); g.setIndex(idx);
    const o = new THREE.Mesh(g, this.mat(BOX_VERT, BOX_FRAG, {}, { transparent: false, depthWrite: true })); o.frustumCulled = false; root.add(o);
  }

  /** the gate you could go through from where you stand */
  private near(): number {
    const p = this.run.player.pos;
    return this.garden.gates.findIndex((g) => Math.abs(p.x - g.x) < 1.5 && Math.abs(p.y - g.y) < 0.6);
  }
  private get calm(): boolean { const p = this.run.player; return !this.run.actors.list.some((a) => !a.dead && Math.abs(a.pos.x - p.pos.x) < 16 && Math.abs(a.pos.y - p.pos.y) < 8); }
  get may(): boolean { const r = this.run; return !this.in && !this.garden.off && !r.player.dead && !r.view.moving && r.view.shot === this.side && r.player.onGround && this.near() >= 0 && this.calm; }

  private enter(i: number): void {
    const g = this.garden.gates[i], r = this.run;
    for (const o of this.made) if (o) o.root.visible = false; this.g = this.made[i] ??= this.build(i);
    this.at = i; this.in = true; this.did.in++; this.still = 0; this.shot.yaw = 0;
    this.root.position.set(g.x, g.y, WALL); this.root.visible = true;
    for (const o of this.root.children) if (o.userData.x !== undefined) { const b = ((o as THREE.Mesh).material as THREE.ShaderMaterial).uniforms.uBox.value as THREE.Vector4; b.x = g.x + (o.userData.x as number); b.y = g.y; }
    r.view.set(this.shot, TURN); r.sfx('flip', { vol: 0.5 });
  }
  private leave(secs = TURN): void {
    if (!this.in) return;
    this.in = false; this.run.view.set(this.side, secs); if (secs <= 0) { this.k = 0; this.run.view.cut(); }
    this.run.sfx('flipBack', { vol: 0.5 });
  }

  update(dt: number, real: number): void {
    const r = this.run, p = r.player;
    if (!this.in) {
      this.ask = this.may && r.view.into > 0.45 ? this.ask + real : 0;
      if (this.ask > 0.06) this.enter(this.near());
    } else {
      const g = this.garden.gates[this.at], x = p.pos.x - g.x, z = WALL - p.pos.z;
      if (p.dead || Math.abs(x) > 13 || Math.abs(p.pos.y - g.y) > 6 || r.view.shot !== this.shot) { if (r.view.shot === this.shot) this.leave(p.dead ? TURN : 0); else this.in = false; } else if (z < -3.5 && !r.view.moving) this.leave();
      // the picture turns a little as you go from side to side: near things pass far ones
      const to = Math.max(-0.42, Math.min(0.42, (x + 1) * 0.05)) * clamp01(z / 3);
      if (!reducedMotion()) this.shot.yaw = damp(this.shot.yaw, to, 1.6, real);
    }
    const was = this.k; this.k = this.in ? Math.min(1, this.k + real / (reducedMotion() ? 0.3 : TURN)) : Math.max(0, this.k - real / (reducedMotion() ? 0.3 : TURN));
    const e = smoother(this.k), gate = this.at >= 0 ? this.garden.gates[this.at] : null;
    INK_U.uInkSide.value.y = e; this.garden.shut = this.k > 0.5; this.garden.laid.length = 0;
    if (!gate || (!this.k && !was)) return;
    this.root.visible = this.k > 0; this.see.value = smoother(clamp01(this.k * 1.6)); this.root.scale.z = reducedMotion() ? 1 : Math.max(0.02, e);
    // the front wall is in the way once you are behind it
    const inside = this.in && WALL - p.pos.z > 0.7; gate.see.value = damp(gate.see.value as number, inside ? 0 : 1, inside ? 7 : 5, real);
    if (this.k > 0.02) this.swim(dt, gate);
  }

  private swim(dt: number, g: { x: number; y: number }): void {
    const r = this.run, { y: Y, fish, pads } = this.g!, [cx, cz] = Y.pond, p = r.player, px = p.pos.x - g.x, pz = WALL - p.pos.z, move = Math.hypot(p.vel.x, p.vel.z), deep = this.root.scale.z, out = this.garden.laid;
    this.still = move < 0.4 ? this.still + dt : 0;
    const wet = this.in && p.pos.y < g.y - 0.3; if (wet !== this.wet) { this.wet = wet; if (wet) { splash(p.pos.x, g.y + WATER, 9); r.sfx('splash', { vol: 0.5, pitch: 3 }); } }
    // knee-deep, and up against the bank: one step gets you out
    if (this.wet && p.onGround && Math.hypot(r.view.push, r.view.into) > 0.5 && move < 1.2) { p.vel.y = 8.9; splash(p.pos.x, g.y + WATER, 4); }
    for (const f of fish) {
      const dx = f.x - px, dz = f.z - pz, l = Math.hypot(dx, dz) || 1;
      if (wet && l < 3.2 || move > 3 && l < 1.7) f.fear = 1; f.fear = Math.max(0, f.fear - dt * 0.7);
      let turn = Math.sin(f.t * 0.11 + f.seed * 5) * 0.4, want = f.kind === FISH.KOI ? 0.5 : 0.65;
      const ahead = pool(f.x + Math.cos(f.way) * (0.5 + f.len * 0.5), f.z + Math.sin(f.way) * (0.5 + f.len * 0.5), Y);
      const to = (a: number, k: number): void => { turn = Math.sin(a - f.way) * k || k * 0.6; };
      if (f.fear > 0) { to(Math.atan2(dz, dx), 5); want = 3.2 * f.fear + 0.6; } else if (this.still > 1.4 && l < 7 && l > 1.1 + f.len * 0.3 && pool(px, pz, Y) < 0.75) { to(Math.atan2(-dz, -dx), 1.5); want = 0.9; }
      if (ahead > -0.16) to(Math.atan2(cz - f.z, cx - f.x), 3.4);
      for (const q of fish) if (q !== f) { const ex = f.x - q.x, ez = f.z - q.z, d = Math.hypot(ex, ez), n = (q.len + f.len) * 0.34; if (d < n && q.len >= f.len) turn += Math.sin(Math.atan2(ez, ex) - f.way) * 2 * (1 - d / n); }
      f.bend += (turn * 0.5 - f.bend) * Math.min(1, dt * 3); f.way += turn * dt; f.v = damp(f.v, want, f.fear > 0 ? 6 : 1.2, dt); f.t += dt * (3 + f.v * 3.2);
      f.x += Math.cos(f.way) * f.v * dt; f.z += Math.sin(f.way) * f.v * dt;
      if (pool(f.x, f.z, Y) > -0.05) { f.x += (cx - f.x) * dt; f.z += (cz - f.z) * dt; }
    }
    const a = this.see.value, y = g.y + WATER;
    for (const f of fish) out.push([g.x + f.x - 0.25, y - 0.02, WALL - (f.z - 0.3) * deep, f.len, f.way, f.bend, f.t, FISH.SHADOW, f.seed, a * 0.8]);
    for (const f of fish) out.push([g.x + f.x, y + 0.01, WALL - f.z * deep, f.len, f.way, f.bend, f.t, f.kind, f.seed, a]);
    for (const [x, z, s, k] of pads) out.push([g.x + x, y + (k === FISH.PAD ? 0.03 : 0.06), WALL - z * deep, s, x % 6, 0, 0, k, Math.abs(x % 3), a]);
  }

  cues(): Cue[] {
    return [{ id: 'moon', when: () => this.may && this.did.in === 0, done: () => this.did.in > 0, text: (t): Msg => (t ? m('Push the stick up to walk in through the moon gate') : m('Hold {key} to walk in through the moon gate', { key: keyMsg(bindingFor('forward')) })) },
      { id: 'moonstone', when: () => { const g = this.garden.gates[this.at], p = this.run.player.pos; if (!this.in) return false; const [x, z] = GARDENS[this.at].words; return Math.hypot(p.x - g.x - x, WALL - p.z - z + 0.5) < 2; }, done: () => false, text: () => (this.at > 0 ? m('The stone says: It wants to jump tomorrow. I told it the gate is only ink. It said, so am I') : m('The stone says: I drew the pond. The fish came on their own')) },
      { id: 'moonout', when: () => this.in && this.still > 9, done: () => !this.in && this.did.in > 0, text: () => m('Walk back out through the gate to go on') }];
  }
  dispose(): void { INK_U.uInkSide.value.y = 0; for (const g of this.made) if (g) { g.lines.dispose(); g.root.removeFromParent(); g.root.traverse((o) => (o as THREE.Mesh).geometry?.dispose()); } for (const x of this.mats) x.dispose(); }
}
