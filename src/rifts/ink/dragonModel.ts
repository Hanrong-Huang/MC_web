// The Ink Dragon's body: one long tube bent along a row of points, all in the
// vertex shader; the fragment shader draws it, in one wash of ink from a wet
// black back to a bare belly, or in its pigments where ink has reached it. Head and claws are block models.

import * as THREE from 'three';
import { LIT, P, particles } from '../../engine/gfx/Particles';
import { bake, instantiate, Kit, type Built3, type Paint } from '../../engine/mobs/rig';
import { SIDES, type Model } from '../../engine/mobs/parts';
import type { Run } from '../run/Run';
import { INK_GLSL, INK_U } from './wash';

/** points along it, and the blocks between two of them */
export const NODES = 32, GAP = 0.92;
const RINGS = 80, SIDESN = 10;

const VERT = /* glsl */ `
uniform vec4 uP[${NODES}];   // where, and how thick
uniform float uC[${NODES}];  // colour there
attribute vec3 aAt;          // along 0..1, round 0..1, 1 = the fin
varying vec3 vN; varying vec3 vE; varying vec4 vA; varying float vK;
vec3 at(int i) { return uP[clamp(i, 0, ${NODES - 1})].xyz; }
void main() {
  float f = aAt.x * float(${NODES - 1}), i = min(floor(f), float(${NODES - 2})), t = f - i;
  int k = int(i);
  vec3 a = at(k - 1), b = at(k), c = at(k + 1), d = at(k + 2);
  vec3 p = 0.5 * (2.0 * b + (c - a) * t + (2.0 * a - 5.0 * b + 4.0 * c - d) * t * t + (3.0 * b - a - 3.0 * c + d) * t * t * t);
  vec3 dir = normalize((c - a) * (1.0 - t) + (d - b) * t + vec3(0.0005, 0.0, 0.0003));
  vec3 side = normalize(cross(dir, vec3(0.0, 1.0, 0.0)) + vec3(0.0, 0.0, 0.0001));
  vec3 up = cross(side, dir);
  float w = mix(uP[k].w, uP[k + 1].w, t), r = aAt.y * 6.28318;
  vK = mix(uC[k], uC[k + 1], t);
  vec3 n;
  if (aAt.z > 0.5) { n = side; p += up * w * (0.8 + aAt.y * 0.95) - dir * aAt.y * w * 0.5; }
  else { n = side * sin(r) + up * cos(r); p += n * w * vec3(1.0, 1.0, 1.0); }
  vN = n; vE = cameraPosition - p; vA = vec4(aAt.x * float(${NODES - 1}) * ${GAP.toFixed(2)}, aAt.y, aAt.z, w);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;
const FRAG = /* glsl */ `
uniform float uFade;
uniform float uBlack;
uniform float uWash; // painted in washes (0: only its lines)
varying vec3 vN; varying vec3 vE; varying vec4 vA; varying float vK;
${INK_GLSL}
void main() {
  float s = vA.x, r = vA.y, k = smoothstep(0.3, 0.6, vK + 0.12 * sin(s * 7.0 + r * 19.0));
  vec3 paper, pig;
  float ink;
  if (vA.z > 0.5) {
    // the fin along its back: rays, and a ragged edge
    float tooth = abs(fract(s * 1.25) - 0.5) * 2.0;
    if (r > 0.45 + 0.55 * tooth) discard;
    ink = max(smoothstep(0.72, 0.9, r / (0.45 + 0.55 * tooth)), smoothstep(0.8, 0.95, tooth) * 0.6);
    paper = mix(PAPER * 0.95, SOOT * 1.5, uWash * (0.98 - 0.2 * r * r)); pig = mix(vec3(0.62, 0.07, 0.03), vec3(0.9, 0.34, 0.06), r);
  } else {
    float edge = 1.0 - abs(dot(normalize(vN), normalize(vE)));
    float a = abs(r - 0.5) * 2.0; // 0 belly .. 1 back
    // scales, in rows like tiles; plates across the belly
    vec2 q = vec2(s * 2.6, r * 16.0); q.x += mod(floor(q.y), 2.0) * 0.5;
    float scale = length(vec2(fract(q.x) - 0.15, fract(q.y) - 0.5) * vec2(1.0, 1.15)), arc = smoothstep(0.42, 0.5, scale) * (1.0 - smoothstep(0.55, 0.66, scale));
    float plate = smoothstep(0.82, 0.96, fract(s * 2.0)), belly = 1.0 - smoothstep(0.26, 0.33, a);
    ink = max(smoothstep(0.62, 0.86, edge), mix(arc * 0.55, plate * 0.6, belly));
    paper = PAPER * (1.0 - 0.12 * (1.0 - a));
    if (uWash > 0.5) {
      // the brush goes along it: wettest on the back and at the neck, running out of ink towards the tail
      float way = s / ${((NODES - 1) * GAP).toFixed(2)}, g = inkGrain(vec2(s * 0.55, r * 9.0)), hair = 0.5 + 0.5 * sin(r * 83.0 + sin(s * 0.9) * 2.0 + g * 2.0);
      float wet = smoothstep(0.14, 0.64, a + 0.12 * g + 0.16 * (1.0 - smoothstep(0.0, 0.22, way)));
      float dry = smoothstep(0.55, 1.0, way);
      if (hair < (way - 0.9) * 9.0) discard;
      wet *= 1.0 - 0.75 * dry * smoothstep(0.35, 0.8, hair);
      paper = mix(paper, SOOT, wet * (0.9 + 0.09 * a));
      // where it is black the scales are what the brush left out
      float left = arc * (1.0 - belly) * smoothstep(0.45, 0.8, wet);
      paper = mix(paper, PAPER * 0.5, left * 0.26); ink *= 1.0 - 0.8 * smoothstep(0.45, 0.8, wet);
    }
    pig = mix(mix(vec3(0.10, 0.42, 0.33), vec3(0.045, 0.21, 0.34), a), vec3(0.86, 0.6, 0.22), belly) * (0.75 + 0.35 * a + 0.25 * (1.0 - scale));
  }
  if (uInkBack > 0.5) { paper *= CHALK / PAPER; pig = SILK * 0.35; }
  vec3 c = mix(mix(paper, pig, k), SOOT, ink * mix(0.92, 0.78, k));
  // all brushwork: wet black, and the lines are where the brush ran dry
  if (uBlack > 0.5) { float dry = 0.5 + 0.5 * sin(s * 5.0 + r * 31.0 + sin(s * 1.7) * 3.0); c = mix(SOOT, PAPER, clamp(ink * 0.5 * dry + 0.1 * smoothstep(0.86, 1.0, dry), 0.0, 1.0)); }
  if (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5) > uFade) discard;
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}`;

const INK = '#1b1a1e', PAPER = '#f1e8d2', SH = '#d2c7ab';
/** Long jaws, antlers, a mane, whiskers. Painted as lines; `dye` gives it colour. */
const headModel = (c: { skin: string; jaw: string; mane: string; horn: string; eye: boolean }): Model => (k) => {
  const edge: Paint = { a: (f) => { f.p(INK, 0, 0, f.w, 1).p(INK, 0, f.h - 1, f.w, 1).p(INK, 0, 0, 1, f.h).p(INK, f.w - 1, 0, 1, f.h); } };
  k.bone('root', null, 0, 0, 0).bone('head', 'root', 0, 0, 0);
  k.box('head', 0, -6, 2, 15, 14, 16, c.skin, { a: edge.a, s: (f) => { f.p(c.jaw, 1, f.h - 5, f.w - 2, 4).p(INK, 3, 3, 7, 1).p(c.eye ? '#fff6df' : PAPER, 3, 4, 6, 4).p(INK, 2, 4, 1, 4).p(INK, 9, 4, 1, 4).p(INK, 3, 8, 6, 1); if (c.eye) f.p(INK, 4, 5, 3, 3).p('#fff', 4, 5); } });
  // brow, snout, nose
  k.box('head', 0, 6.4, -2, 13, 3.4, 9, c.mane, edge);
  k.box('head', 0, -3, -14, 11, 7.4, 18, c.skin, { a: edge.a, s: (f) => { for (let x = 2; x < f.w; x += 4) f.p('#fffaf0', x, f.h - 2, 2, 2).p(INK, x + 2, f.h - 2, 1, 2); f.p(INK, 1, 2, 2, 2); } });
  k.box('head', 0, 3.6, -20, 9, 4, 6, c.skin, edge);
  for (const [sx] of SIDES) {
    k.box('head', sx * 4.6, 3, -23, 3, 3, 3, c.mane);
    // antlers: two bends and a tine
    k.box('head', sx * 4, 8, 5, 2.6, 9, 2.6, c.horn, undefined, { rot: [-0.7, 0, 0] }).box('head', sx * 4.4, 14, 11, 2.2, 9, 2.2, c.horn, undefined, { rot: [-1, 0, sx * -0.25] }).box('head', sx * 4.6, 14.4, 7, 1.8, 6, 1.8, c.horn, undefined, { rot: [0.2, 0, 0] });
    k.box('head', sx * 8.2, 0, 8, 1.6, 6, 9, c.mane, edge, { rot: [0.3, sx * 0.4, 0] });
    k.bone(`whisk${sx}`, 'head', sx * 5.4, 1, -20);
    k.box(`whisk${sx}`, sx * 6.4, 0.4, -10, 0.9, 0.9, 22, INK, undefined, { rot: [0.12, sx * 0.25, 0] }).box(`whisk${sx}`, sx * 9.6, -4, 5, 0.8, 0.8, 14, INK, undefined, { rot: [-0.5, sx * 0.2, 0] });
  }
  for (const [x, y, z, l] of [[0, 4, 12, 12], [5, 1, 12, 13], [-5, 1, 12, 13], [4, -4, 12, 11], [-4, -4, 12, 11]]) k.box('head', x, y, z, 4, 4, l, c.mane, edge, { rot: [y > 2 ? 0.3 : y > 0 ? 0.1 : -0.25, x * 0.03, 0] });
  k.bone('jaw', 'head', 0, -4, 0);
  k.box('jaw', 0, -8.4, -10, 9.6, 3.4, 20, c.jaw, { a: edge.a, s: (f) => { for (let x = 3; x < f.w - 3; x += 4) f.p('#fffaf0', x, 0, 2, 1); } });
  k.box('jaw', 0, -5.4, -10, 6, 1, 14, c.eye ? '#c0331f' : SH).box('jaw', 0, -14, -6, 3, 6, 6, c.mane, edge, { rot: [0.5, 0, 0] });
  return { legLen: 0.4 };
};
const clawModel = (skin: string, gold: string): Model => (k) => {
  const edge: Paint = { a: (f) => { f.p(INK, 0, 0, 1, f.h).p(INK, f.w - 1, 0, 1, f.h).p(INK, 0, f.h - 1, f.w, 1); } };
  k.bone('root', null, 0, 0, 0).bone('leg', 'root', 0, 0, 0);
  k.box('leg', 0, -9, 1, 5, 11, 6, skin, edge, { rot: [0.5, 0, 0] }); k.bone('foot', 'leg', 0, -9, 4);
  k.box('foot', 0, -16, 2, 3.6, 9, 4, skin, edge, { rot: [-0.5, 0, 0] });
  for (const x of [-3, 0, 3]) k.box('foot', x, -18.4, -2.4, 1.8, 2, 7, gold, edge, { rot: [0.25, x * -0.1, 0] });
  k.box('foot', 0, -18.4, 6, 1.6, 1.8, 4, gold, edge);
  return { legLen: 0.4 };
};
const make = (m: Model): Built3 => { const k = new Kit(), meta = m(k, 0); const b = instantiate(bake(k, !!meta.angry)); b.group.rotation.order = 'YXZ'; return b; };

export class Body {
  readonly root = new THREE.Group();
  readonly at: Float32Array;
  readonly colour = new Float32Array(NODES);
  private pts: THREE.Vector4[] = [];
  private mat: THREE.ShaderMaterial;
  private geo: THREE.BufferGeometry;
  /** [as lines, in colour] */
  private heads: Built3[];
  private claws: { b: Built3[]; node: number; side: number }[] = [];
  /** how far its jaws are open, and its colour from the head on */
  jaw = 0;
  /** it was given legs */
  legs = true;
  /** always as lines, head and claws (on the back of the painting) */
  plain = false;
  headColour = 0;
  private t = 0;
  private drip = 0;

  constructor(private run: Run, readonly size = 1, readonly black = false, lines = false) {
    this.at = new Float32Array(NODES * 3);
    for (let i = 0; i < NODES; i++) this.pts.push(new THREE.Vector4(0, -200, 0, size * thick(i)));
    const p: number[] = [], idx: number[] = [], n = SIDESN + 1;
    for (let i = 0; i <= RINGS; i++) for (let j = 0; j < n; j++) p.push(i / RINGS, j / SIDESN, 0);
    for (let i = 0; i < RINGS; i++) for (let j = 0; j < SIDESN; j++) { const o = i * n + j; idx.push(o, o + 1, o + n, o + n, o + 1, o + n + 1); }
    const o = p.length / 3;
    for (let i = 0; i <= RINGS; i++) p.push(i / RINGS, 0, 1, i / RINGS, 1, 1);
    for (let i = 0; i < RINGS; i++) idx.push(o + i * 2, o + i * 2 + 1, o + i * 2 + 2, o + i * 2 + 2, o + i * 2 + 1, o + i * 2 + 3);
    const g = this.geo = new THREE.BufferGeometry();
    g.setAttribute('aAt', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('position', g.attributes.aAt); g.setIndex(idx);
    this.mat = new THREE.ShaderMaterial({ uniforms: { ...INK_U, uP: { value: this.pts }, uC: { value: this.colour }, uFade: { value: 1 }, uBlack: { value: black ? 1 : 0 }, uWash: { value: black || lines ? 0 : 1 } }, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide });
    const m = new THREE.Mesh(g, this.mat); m.frustumCulled = false;
    this.root.add(m);
    const dark = { skin: '#26252b', jaw: '#36343c', mane: '#131217', horn: '#8f897c', eye: true };
    this.heads = black ? [make(headModel(dark))] : [make(headModel(lines ? { skin: PAPER, jaw: '#e3d8bd', mane: '#cbbfa2', horn: '#e6dcc4', eye: false } : { skin: '#2b2a30', jaw: '#8d8676', mane: '#151419', horn: '#9a917d', eye: false })), make(headModel({ skin: '#2f8f86', jaw: '#e2b04a', mane: '#c9402a', horn: '#e9c878', eye: true }))];
    for (const h of this.heads) { h.group.scale.setScalar(1.5 * size); this.root.add(h.group); }
    for (const [node, side] of [[7, 1], [7, -1], [19, 1], [19, -1]]) { const b = black ? [make(clawModel('#26252b', '#8f897c'))] : [make(lines ? clawModel(PAPER, '#e3d8bd') : clawModel('#2b2a30', '#151419')), make(clawModel('#2f8f86', '#e2b04a'))]; for (const q of b) { q.group.scale.setScalar(1.25 * size); this.root.add(q.group); } this.claws.push({ b, node, side }); }
    run.scene.add(this.root);
  }
  set fade(k: number) { this.mat.uniforms.uFade.value = k; for (const h of this.heads) h.group.visible = false; if (k < 0.99) for (const c of this.claws) for (const b of c.b) b.group.visible = false; }
  get fade(): number { return this.mat.uniforms.uFade.value as number; }

  /** Put it where `at` says. */
  update(dt: number): void {
    const a = this.at;
    this.t += dt;
    for (let i = 0; i < NODES; i++) this.pts[i].set(a[i * 3], a[i * 3 + 1], a[i * 3 + 2], this.size * thick(i));
    if (this.fade < 0.99) return;
    D.set(a[0] - a[6], a[1] - a[7], a[2] - a[8]).normalize();
    const lit = this.headColour > 0.5 && !this.plain ? 1 : 0, yaw = Math.atan2(-D.x, -D.z), pitch = Math.asin(Math.max(-1, Math.min(1, D.y)));
    this.heads.forEach((h, i) => {
      h.group.visible = i === lit;
      if (i !== lit) return;
      h.group.position.set(a[0] + D.x * 0.2, a[1] + D.y * 0.2, a[2] + D.z * 0.2); h.group.rotation.set(pitch, yaw, 0);
      h.joints.jaw.rotation.x = h.joints.jaw.r0.x - this.jaw * 0.6;
      for (const s of [-1, 1]) { const w = h.joints[`whisk${s}`]; w.rotation.y = w.r0.y + Math.sin(this.t * 2.6 + s) * 0.18; w.rotation.x = w.r0.x + Math.sin(this.t * 2.1 + s * 2) * 0.16; }
    });
    // a little ink comes off the end of its tail and hangs there, thinning
    if (this.size === 1 && !this.black && this.root.visible && this.colour[NODES - 1] < 0.5 && dt > 0 && (this.drip -= dt) < 0 && particles.room(0.7)) {
      this.drip = 0.07; const i = (NODES - 1 - Math.floor(Math.random() * 3)) * 3;
      particles.add({ kind: P.INK, x: a[i], y: a[i + 1], z: a[i + 2], vx: (Math.random() - 0.5) * 0.6, vy: -0.25, life: 0.9, size: 0.3, grow: 0.25, r: 0.04, g: 0.04, b: 0.05, a: 0.42, drag: 1.5, lit: LIT.SELF, inT: 0.05, outT: 0.8 });
    }
    for (const c of this.claws) {
      const n = c.node, x = a[(n - 1) * 3] - a[(n + 1) * 3], y = a[(n - 1) * 3 + 1] - a[(n + 1) * 3 + 1], z = a[(n - 1) * 3 + 2] - a[(n + 1) * 3 + 2], l = Math.hypot(x, z) || 1, on = this.colour[n] > 0.5 && !this.plain ? 1 : 0;
      c.b.forEach((b, i) => {
        b.group.visible = i === on && this.legs;
        if (!b.group.visible) return;
        const w = this.size * thick(n) * 0.8;
        b.group.position.set(a[n * 3] - z / l * c.side * w, a[n * 3 + 1] - w * 0.5, a[n * 3 + 2] + x / l * c.side * w);
        b.group.rotation.set(Math.atan2(y, l) * 0.6 + Math.sin(this.t * 2.2 + n + c.side) * 0.35, Math.atan2(-x, -z), 0);
      });
    }
  }
  dispose(): void {
    this.root.removeFromParent(); this.geo.dispose(); this.mat.dispose();
    for (const h of [...this.heads, ...this.claws.flatMap((c) => c.b)]) for (const m of h.mats) m.dispose();
  }
}
/** thickest behind the neck, thin at the tail */
const thick = (i: number): number => { const k = i / (NODES - 1); return 0.62 + 0.42 * Math.sin(Math.PI * Math.min(1, k * 1.5 + 0.12)) - 0.52 * Math.max(0, k - 0.45) / 0.55; };
const D = new THREE.Vector3();
