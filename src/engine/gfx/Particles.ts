// Every small thing in the air, in one instanced draw: chips of broken blocks,
// dust, petals and leaves, sparks, flames, smoke, steam, fireflies, spores,
// hearts and notes, plus butterflies and birds that are steered elsewhere
// (Ambience) and only drawn here. Fixed typed-array pools, no allocation per
// frame. Things that don't glow take the light of the cell they are in.

import * as THREE from 'three';
import { ENV, SKY_GLSL, FOG_GLSL, VOLUME_GLSL } from './Env';
import { skyUniforms } from './Sky';
import { effects } from './Effects';
import { WET_LUT, hasDef, def, TINTED_TILES } from '../Blocks';
import type { World } from '../World';
import type { Atlas } from '../Textures';

const MAX = 2400;
const CAPS = [320, 900, 2300];

/** What a particle looks like. */
export const P = {
  TEX: 0, DOT: 1, PIXEL: 2, PETAL: 3, LEAF: 4, WINGS: 5, BIRD: 6, PUFF: 7, SPARK: 8, HEART: 9, RING: 10, NOTE: 11, FLUFF: 12, ANGRY: 13, ZED: 14, INK: 15,
} as const;

/** How it is lit: by the world, by itself, or a silhouette against the sky. */
export const LIT = { WORLD: 0, SELF: 1, SKY: 2 } as const;

const VERT = /* glsl */ `
attribute vec4 iPos;    // centre, size
attribute vec4 iCol;    // linear colour, alpha
attribute vec4 iParam;  // kind, additive, turn, lighting
attribute vec4 iUv;     // atlas rect of a chip, or: flap, heading, tumble
uniform vec3 uKeyCol;
uniform vec3 uFillHigh;
uniform vec3 uTorchCol;
uniform vec3 uSoulCol;
uniform vec3 uAmbient;
uniform vec3 uTintMul;
uniform vec4 uNetherGlow;
uniform vec4 uLightP;
varying vec2 vC;
varying vec4 vCol;
varying vec3 vP;        // kind, additive, flap
varying vec2 vT;
varying vec4 vFog;
${VOLUME_GLSL}
${SKY_GLSL}
${FOG_GLSL}
void main() {
  vC = position.xy * 2.0;
  float kind = iParam.x;
  vP = vec3(kind, iParam.y, iUv.x);
  vT = iUv.xy + (position.xy + 0.5) * iUv.zw;
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  float s = sin(iParam.z), c = cos(iParam.z);
  vec2 q = vec2(c * position.x - s * position.y, s * position.x + c * position.y);
  vec3 wp;
  if (kind > 14.5) {
    // a drop of ink: drawn out along the way it flies
    vec2 d = vec2(dot(right, iUv.xyz), dot(up, iUv.xyz));
    float sp = length(d), st = 1.0 + min(sp * 0.09, 1.6);
    d = sp > 0.2 ? d / sp : vec2(1.0, 0.0);
    q = position.xy * vec2(st, 1.0 / sqrt(st));
    q = vec2(d.x * q.x - d.y * q.y, d.y * q.x + d.x * q.y);
    vT = vec2(iUv.w, st);
  }
  if (kind > 2.5 && kind < 4.5) {
    // petals and leaves are little cards turning over in the air
    vec3 a = vec3(cos(iUv.x) * cos(iUv.y), sin(iUv.y), sin(iUv.x) * cos(iUv.y));
    vec3 b = normalize(cross(a, vec3(0.3, 1.0, 0.2)));
    wp = iPos.xyz + (a * q.x + b * q.y) * iPos.w;
  } else if (kind > 4.5 && kind < 6.5) {
    // wings: a cross-strip along the heading, its two halves folding up and down
    vec3 f = vec3(sin(iUv.y), 0.0, cos(iUv.y)), r = vec3(f.z, 0.0, -f.x);
    float lift = abs(position.x) * 2.0;
    wp = iPos.xyz + (r * position.x * cos(iUv.x) + f * position.y * (kind > 5.5 ? 0.55 : 0.8) + vec3(0.0, lift * sin(iUv.x) * 0.5, 0.0)) * iPos.w;
  } else if (kind > 9.5 && kind < 10.5) {
    wp = iPos.xyz + vec3(position.x, 0.0, position.y) * iPos.w; // lies on the ground
  } else {
    wp = iPos.xyz + (right * q.x + up * q.y) * iPos.w;
  }
  float d = distance(cameraPosition, iPos.xyz);
  vCol = vec4(iCol.rgb, iCol.a * smoothstep(0.18, 0.7, d));
  vFog = vec4(0.0);
  if (iParam.w < 0.5) {
    vec3 v = volLight(iPos.xyz);
    vec3 l = uKeyCol * 0.62 * smoothstep(0.35, 0.9, v.x) + uFillHigh * (v.x + uNetherGlow.a)
      + mix(uTorchCol, uSoulCol, v.z) * v.y * (1.0 - 0.6 * v.x * uLightP.x) + uNetherGlow.rgb * uNetherGlow.a * 0.25;
    vCol.rgb *= max(l, uAmbient) * uTintMul;
    vFog = envFog(iPos.xyz);
  } else if (iParam.w < 1.5) {
    vCol.rgb *= 1.0 + uLightP.z * 0.8;
    vFog.a = envFog(iPos.xyz).a;
    vCol.a *= 1.0 - vFog.a; // a light in the fog just drowns
    vFog.a = 0.0;
  } else {
    vFog = vec4(skyColor(normalize(iPos.xyz - cameraPosition)), 0.3);
  }
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}
`;
const FRAG = /* glsl */ `
uniform sampler2D map;
varying vec2 vC;
varying vec4 vCol;
varying vec3 vP;
varying vec2 vT;
varying vec4 vFog;
void main() {
  float k = vP.x, r = length(vC), a = 1.0;
  vec3 col = vCol.rgb;
  vec2 q = abs(vC);
  if (k < 0.5) {
    vec4 t = texture2D(map, vT);
    if (t.a < 0.35) discard;
    col *= t.rgb;
  } else if (k < 1.5) {
    a = smoothstep(1.0, 0.1, r);
    a *= a;
  } else if (k < 2.5) {
    a = 1.0;
    col *= max(q.x, q.y) < 0.55 ? 1.25 : 0.85;
  } else if (k < 3.5) {
    // petal: a notched teardrop on a 6-pixel grid
    vec2 g = (floor((vC * 0.5 + 0.5) * 6.0) + 0.5) / 3.0 - 1.0;
    if (length(g * vec2(1.25, 1.0) + vec2(0.0, -0.05)) > 0.92 || (g.y > 0.6 && abs(g.x) < 0.2)) discard;
    col *= 0.86 + 0.22 * smoothstep(-0.8, 0.8, g.y);
  } else if (k < 4.5) {
    // leaf: pointed at both ends, a darker midrib
    vec2 g = (floor((vC * 0.5 + 0.5) * 8.0) + 0.5) / 4.0 - 1.0;
    if (abs(g.x) > 0.62 * (1.0 - g.y * g.y) + 0.02) discard;
    col *= abs(g.x) < 0.14 ? 0.7 : 0.9 + 0.2 * step(0.0, g.x);
  } else if (k < 5.5) {
    // butterfly: two pairs of rounded wings, dark edges, a thin body
    vec2 g = (floor((vC * 0.5 + 0.5) * 12.0) + 0.5) / 6.0 - 1.0;
    float ax = abs(g.x);
    float w = min(length(vec2(ax - 0.5, g.y - 0.35) * vec2(1.0, 1.15)) - 0.46, length(vec2(ax - 0.4, g.y + 0.42)) - 0.36);
    if (ax < 0.1 && abs(g.y) < 0.6) col = vec3(0.02);
    else if (w > 0.0) discard;
    else if (w > -0.13) col *= 0.16;
  } else if (k < 6.5) {
    // bird far off: a swept V of wings and a stub of a body
    float ax = q.x;
    float w = abs(vC.y - 0.1 + ax * 0.55) - 0.2 * (1.0 - ax * 0.8);
    if (w > 0.0 && !(ax < 0.12 && vC.y > -0.55 && vC.y < 0.65)) discard;
  } else if (k < 7.5) {
    // puff: a soft lump, denser below
    a = smoothstep(1.0, 0.0, r) * (0.75 + 0.25 * vC.y);
  } else if (k < 8.5) {
    // spark: bright pixel with a cross of light
    float m = max(q.x, q.y);
    a = m < 0.26 ? 1.0 : max(smoothstep(1.0, 0.2, q.x) * step(q.y, 0.13), smoothstep(1.0, 0.2, q.y) * step(q.x, 0.13));
    a = max(a, 0.3 * smoothstep(1.0, 0.1, r));
    col = mix(col, vec3(1.0) * max(col.r, max(col.g, col.b)), step(m, 0.26) * 0.6);
  } else if (k < 9.5) {
    // heart on an 8-pixel grid
    vec2 g = floor((vC * 0.5 + 0.5) * 8.0);
    float ax = abs(g.x - 3.5);
    float ok = g.y > 5.5 ? step(0.9, ax) * step(ax, 2.6) : g.y > 3.5 ? step(ax, 3.6) : step(ax, g.y - 0.4);
    if (ok < 0.5) discard;
    col *= g.y > 4.5 && g.x < 2.5 ? 1.5 : 1.0;
  } else if (k < 10.5) {
    a = smoothstep(0.62, 0.85, r) * (1.0 - smoothstep(0.88, 1.0, r));
  } else if (k < 11.5) {
    // note: head, stem, flag
    vec2 g = floor((vC * 0.5 + 0.5) * 8.0);
    bool head = g.y < 2.5 && g.x > 0.5 && g.x < 4.5 && !(g.x < 1.5 && g.y < 0.5);
    bool stem = g.x > 3.5 && g.x < 4.5;
    bool flag = g.y > 5.5 && g.x > 3.5 && g.x < 6.5;
    if (!head && !stem && !flag) discard;
  } else if (k < 12.5) {
    // dandelion fluff: a seed under a tuft of hairs
    float an = atan(vC.y - 0.2, vC.x), rr = length(vC - vec2(0.0, 0.2));
    float hair = smoothstep(0.75, 1.0, abs(cos(an * 4.0))) * step(rr, 0.75) * step(-0.1, vC.y);
    a = max(hair * 0.75, step(q.x, 0.08) * step(-0.8, vC.y) * step(vC.y, 0.2));
    if (a < 0.05) discard;
  } else if (k > 14.5) {
    // ink: a crisp, uneven blot with its thin end behind
    vec2 g = vec2(vC.x, vC.y * (1.0 + (vT.y - 1.0) * (0.35 - 0.6 * vC.x)));
    float an = atan(g.y, g.x), rim = 0.78 + 0.09 * sin(an * 3.0 + vT.x) + 0.05 * sin(an * 7.0 + vT.x * 2.0);
    a = 1.0 - smoothstep(rim - 0.14, rim, length(g));
    if (a < 0.02) discard;
  } else if (k > 13.5) {
    vec2 g = floor((vC * 0.5 + 0.5) * 6.0); // a drowsy letter
    if (!(g.y > 4.5 || g.y < 0.5 || abs(g.x - g.y) < 0.5)) discard;
  } else {
    vec2 g = floor((vC * 0.5 + 0.5) * 8.0);
    if (g.y < 2.5) { if (abs(g.x - 3.5 - (g.y - 1.0) * 0.8) > 0.6) discard; col = vec3(0.8, 0.05, 0.03); }
    else if (length((g - vec2(3.5, 5.0)) * vec2(0.8, 1.3)) > 3.2) discard;
  }
  a *= vCol.a;
  if (a < 0.004) discard;
  gl_FragColor = vec4(mix(col, vFog.rgb, vFog.a), 1.0);
  #include <colorspace_fragment>
  // premultiplied, so glowing and solid ones share the draw
  gl_FragColor = vec4(gl_FragColor.rgb * a, a * (1.0 - vP.y));
}
`;

export interface Bit {
  kind: number;
  x: number; y: number; z: number;
  vx?: number; vy?: number; vz?: number;
  life: number; size: number;
  /** size at the end of its life (default: same) */
  grow?: number;
  r: number; g: number; b: number; a?: number;
  /** true = pure glow (adds light), a number = part of the way there */
  add?: boolean | number; lit?: number;
  grav?: number; drag?: number; swirl?: number; spin?: number;
  /** 0 flies through things, 1 dies on contact, 2 lands and rests, 3 bounces */
  hit?: number;
  /** 1 blinks like a firefly, 2 flickers */
  blink?: number;
  /** seconds to fade in and out */
  inT?: number; outT?: number;
  uv?: [number, number, number, number];
}

const rnd = (a: number, b: number): number => a + Math.random() * (b - a);
/** sRGB hex -> linear components, cached (colours are picked from short lists) */
const LIN = new Map<number, [number, number, number]>();
export function lin(h: number): [number, number, number] {
  let c = LIN.get(h);
  if (!c) { const t = new THREE.Color(h); c = [t.r, t.g, t.b]; LIN.set(h, c); }
  return c;
}

export class Particles {
  private mesh: THREE.Mesh | null = null;
  private geo!: THREE.InstancedBufferGeometry;
  private mat!: THREE.ShaderMaterial;
  private A = { pos: new Float32Array(MAX * 4), col: new Float32Array(MAX * 4), par: new Float32Array(MAX * 4), uv: new Float32Array(MAX * 4) };
  private attrs: THREE.InstancedBufferAttribute[] = [];
  // one row of numbers per particle (struct of arrays, swapped on removal)
  private F = Array.from({ length: 26 }, () => new Float32Array(MAX));
  n = 0;
  private frame = 0;
  private t = 0;
  world: World | null = null;
  atlas: Atlas | null = null;
  /** 0 few, 1 some, 2 all */
  level: 0 | 1 | 2 = 2;
  /** sprites steered by someone else, appended while drawing */
  extras: ((put: Put) => void) | null = null;
  private drawn = 0;

  attach(scene: THREE.Scene, world: World, atlas: Atlas): void {
    this.world = world; this.atlas = atlas; this.n = 0;
    if (!this.mesh) {
      const g = new THREE.InstancedBufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
      g.setIndex([0, 1, 2, 0, 2, 3]);
      for (const [name, a] of [['iPos', this.A.pos], ['iCol', this.A.col], ['iParam', this.A.par], ['iUv', this.A.uv]] as const) {
        const at = new THREE.InstancedBufferAttribute(a, 4);
        at.setUsage(THREE.DynamicDrawUsage);
        g.setAttribute(name, at);
        this.attrs.push(at);
      }
      g.instanceCount = 0;
      this.geo = g;
      const e = ENV;
      this.mat = new THREE.ShaderMaterial({
        uniforms: {
          ...skyUniforms(), uFogP: e.uFogP, uMist: e.uMist, uVol: e.uVol, uVolOrg: e.uVolOrg, uVolDim: e.uVolDim,
          uKeyCol: e.uKeyCol, uFillHigh: e.uFillHigh, uTorchCol: e.uTorchCol, uSoulCol: e.uSoulCol, uAmbient: e.uAmbient,
          uTintMul: e.uTintMul, uNetherGlow: e.uNetherGlow, uLightP: e.uLightP, map: { value: atlas.texture },
        },
        vertexShader: VERT, fragmentShader: FRAG,
        transparent: true, depthWrite: false, side: THREE.DoubleSide,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
        blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
      });
      this.mesh = new THREE.Mesh(g, this.mat);
      this.mesh.frustumCulled = false;
      this.mesh.renderOrder = 6;
    }
    this.mat.uniforms.map.value = atlas.texture;
    scene.add(this.mesh);
  }

  clear(): void { this.n = 0; }

  /** Room left for `share` of the pool (ambient things leave room for bursts). */
  room(share = 1): boolean { return this.n < CAPS[this.level] * share; }

  /** A burst's count at the current setting. */
  amount(n: number): number {
    const k = this.level === 2 ? 1 : this.level === 1 ? 0.55 : 0.25;
    return Math.max(1, Math.round(n * k));
  }

  add(s: Bit): void {
    if (this.n >= CAPS[this.level]) return;
    const i = this.n++, F = this.F;
    F[0][i] = s.x; F[1][i] = s.y; F[2][i] = s.z;
    F[3][i] = s.vx ?? 0; F[4][i] = s.vy ?? 0; F[5][i] = s.vz ?? 0;
    F[6][i] = s.life; F[7][i] = s.life;
    F[8][i] = s.size; F[9][i] = s.grow ?? s.size;
    F[10][i] = s.r; F[11][i] = s.g; F[12][i] = s.b; F[13][i] = s.a ?? 1;
    F[14][i] = s.kind; F[15][i] = +(s.add ?? 0); F[16][i] = s.lit ?? LIT.WORLD;
    F[17][i] = s.grav ?? 0; F[18][i] = s.drag ?? 0; F[19][i] = s.swirl ?? 0;
    F[20][i] = s.kind === P.TEX || s.kind === P.PIXEL || s.kind === P.PETAL || s.kind === P.LEAF ? Math.random() * 6.28 : 0;
    F[21][i] = s.spin ?? 0; F[22][i] = s.hit ?? 0;
    F[23][i] = Math.random() * 6.28; F[24][i] = (s.blink ?? 0) + 4 * Math.round((s.inT ?? 0.05) * 50); F[25][i] = s.outT ?? 0.3;
    const u = this.A.uv, o = i * 4, uv = s.uv;
    if (uv) { u[o] = uv[0]; u[o + 1] = uv[1]; u[o + 2] = uv[2]; u[o + 3] = uv[3]; } else { u[o] = u[o + 1] = u[o + 2] = u[o + 3] = 0; }
  }

  // --- things that happen ------------------------------------------------------------

  private uvBuf: [number, number, number, number] = [0, 0, 0, 0];
  private tintBuf = { r: 1, g: 1, b: 1 };
  /** Colour tint of a block's particles and a random 4x4-pixel patch of its tile. */
  private chip(id: number, x: number, z: number, top: boolean): boolean {
    if (!this.atlas || !hasDef(id)) return false;
    const f = def(id).faces;
    if (!f) return false;
    const tile = top ? f.top : f.sides, r = this.atlas.rect(tile);
    const w = r.u1 - r.u0, h = r.v1 - r.v0, u = this.uvBuf;
    u[0] = r.u0 + w * ((Math.random() * 13) | 0) / 16; u[1] = r.v0 + h * ((Math.random() * 13) | 0) / 16;
    u[2] = w * 3 / 16; u[3] = h * 3 / 16;
    const t = this.tintBuf;
    if (TINTED_TILES.has(tile) && this.world) this.world.generator.grassTint(Math.floor(x), Math.floor(z), t); else t.r = t.g = t.b = 1;
    return true;
  }

  /** A block comes apart: chips from all over it, lit like the spot it stood in. */
  blockBurst(x: number, y: number, z: number, id: number, count: number): void {
    const n = this.amount(count * 2.2);
    for (let i = 0; i < n; i++) {
      if (!this.chip(id, x, z, i % 4 === 0)) return;
      const ox = Math.random(), oy = Math.random(), oz = Math.random(), t = this.tintBuf;
      this.add({
        kind: P.TEX, x: x + 0.08 + ox * 0.84, y: y + 0.08 + oy * 0.84, z: z + 0.08 + oz * 0.84,
        vx: (ox - 0.5) * 3.4 + rnd(-0.4, 0.4), vy: rnd(0.6, 2.6) + oy, vz: (oz - 0.5) * 3.4 + rnd(-0.4, 0.4),
        life: rnd(0.7, 1.5), size: rnd(0.09, 0.19), grow: 0.06, r: t.r, g: t.g, b: t.b,
        grav: 15, drag: 0.6, spin: rnd(-6, 6), hit: 3, outT: 0.25, uv: this.uvBuf,
      });
    }
    const d = this.amount(5);
    for (let i = 0; i < d; i++) this.dust(x + rnd(0.2, 0.8), y + rnd(0.2, 0.8), z + rnd(0.2, 0.8), 0.7, 0.16);
  }

  /** Chips knocked off the face being mined. */
  hitChips(x: number, y: number, z: number, nx: number, ny: number, nz: number, id: number): void {
    const n = this.level === 0 ? 1 : 2;
    for (let i = 0; i < n; i++) {
      if (!this.chip(id, x, z, ny > 0)) return;
      const j = (k: number): number => rnd(-0.38, 0.38) * (1 - Math.abs(k)), t = this.tintBuf;
      this.add({
        kind: P.TEX, x: x + 0.5 + nx * 0.54 + j(nx), y: y + 0.5 + ny * 0.54 + j(ny), z: z + 0.5 + nz * 0.54 + j(nz),
        vx: nx * rnd(0.8, 2) + rnd(-0.7, 0.7), vy: Math.abs(ny) * 1.3 + rnd(0.6, 1.8), vz: nz * rnd(0.8, 2) + rnd(-0.7, 0.7),
        life: rnd(0.35, 0.8), size: rnd(0.05, 0.1), grow: 0.04, r: t.r, g: t.g, b: t.b, grav: 15, drag: 0.6, spin: rnd(-6, 6), hit: 3, outT: 0.2, uv: this.uvBuf,
      });
    }
  }

  /** Scuffs under a foot, or a ring of them when landing hard. */
  stepDust(x: number, y: number, z: number, id: number, n: number, out: number): void {
    const c = this.amount(n);
    for (let i = 0; i < c; i++) {
      if (!this.chip(id, x, z, true)) return;
      const a = Math.random() * 6.28, t = this.tintBuf;
      this.add({
        kind: P.TEX, x: x + Math.cos(a) * 0.22, y: y + 0.04, z: z + Math.sin(a) * 0.22, vx: Math.cos(a) * out, vy: rnd(0.5, 1.3), vz: Math.sin(a) * out,
        life: rnd(0.25, 0.5), size: rnd(0.04, 0.075), grow: 0.03, r: t.r, g: t.g, b: t.b, grav: 11, drag: 1.5, spin: rnd(-5, 5), hit: 3, outT: 0.15, uv: this.uvBuf,
      });
    }
    if (n > 5) for (let i = 0; i < this.amount(6); i++) { const a = i * 1.05; this.dust(x + Math.cos(a) * 0.35, y + 0.1, z + Math.sin(a) * 0.35, 0.55, 0.14, Math.cos(a) * out, Math.sin(a) * out); }
  }

  /** A soft puff of dust. */
  dust(x: number, y: number, z: number, size = 0.5, a = 0.16, vx = 0, vz = 0): void {
    this.add({ kind: P.PUFF, x, y, z, vx: vx + rnd(-0.2, 0.2), vy: rnd(0.05, 0.3), vz: vz + rnd(-0.2, 0.2), life: rnd(0.5, 0.9), size: size * 0.5, grow: size, r: 0.62, g: 0.56, b: 0.48, a, drag: 2.2, spin: rnd(-1, 1), inT: 0.04, outT: 0.5 });
  }

  /** A block was put down: a quick ring of dust at its foot. */
  placePuff(x: number, y: number, z: number, id: number): void {
    const n = this.amount(8);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.28 + Math.random() * 0.4;
      this.dust(x + 0.5 + Math.cos(a) * 0.55, y + 0.08, z + 0.5 + Math.sin(a) * 0.55, 0.34, 0.13, Math.cos(a) * 0.7, Math.sin(a) * 0.7);
    }
    this.stepDust(x + 0.5, y, z + 0.5, id, 4, 1.1);
  }

  /** Dust where a creature vanished: the light of the place falls on it. */
  poof(x: number, y: number, z: number, size = 1): void {
    this.chips(x, y + 0.5 * size, z, 12, 0xcfc6b2, 2.4);
    for (let i = 0, n = this.amount(16); i < n; i++) {
      this.add({ kind: P.PUFF, x: x + rnd(-0.35, 0.35), y: y + rnd(0, 1.1), z: z + rnd(-0.35, 0.35), vx: rnd(-0.6, 0.6), vy: rnd(0.3, 1.1), vz: rnd(-0.6, 0.6),
        life: rnd(0.45, 0.85), size: rnd(0.24, 0.4) * size, grow: rnd(0.5, 0.8) * size, r: 0.72, g: 0.68, b: 0.6, a: 0.55, drag: 1.8, spin: rnd(-1, 1), outT: 0.6 });
    }
  }

  /** Small square bits thrown off by a blow. */
  chips(x: number, y: number, z: number, n: number, color: number, speed = 2.6, dx = 0, dz = 0): void {
    const c = lin(color);
    for (let i = 0, k = this.amount(n); i < k; i++) {
      const a = Math.random() * 6.28, sp = speed * rnd(0.4, 1), s = rnd(0.75, 1.1);
      this.add({ kind: P.PIXEL, x, y, z, vx: Math.cos(a) * sp + dx * 1.6, vy: rnd(0.4, 2.6), vz: Math.sin(a) * sp + dz * 1.6, life: rnd(0.3, 0.6), size: rnd(0.05, 0.1), grow: 0.03,
        r: c[0] * s, g: c[1] * s, b: c[2] * s, grav: 9, drag: 1.4, hit: 3, outT: 0.15 });
    }
  }

  /** Fire licking up a body `w` wide and `h` tall. */
  lick(x: number, y: number, z: number, w: number, h: number, n: number): void {
    for (let i = 0, k = this.amount(n); i < k; i++) {
      const c = lin(Math.random() < 0.4 ? 0xffa53c : 0xe8641e);
      this.add({ kind: P.PIXEL, x: x + rnd(-0.55, 0.55) * w, y: y + rnd(0, 0.85) * h, z: z + rnd(-0.55, 0.55) * w, vx: rnd(-0.08, 0.08), vy: rnd(0.6, 1.3), vz: rnd(-0.08, 0.08),
        life: rnd(0.3, 0.6), size: rnd(0.11, 0.2), grow: 0.02, r: c[0], g: c[1], b: c[2], a: 0.92, lit: LIT.SELF, outT: 0.2 });
    }
    if (Math.random() < 0.5) this.smoke(x, y + h, z, 0);
  }

  /** Grey smoke rising off something snuffed or hissing. */
  smoke(x: number, y: number, z: number, n: number): void {
    for (let i = 0; i < this.amount(n + 1); i++) {
      this.add({ kind: P.PUFF, x: x + rnd(-0.2, 0.2), y: y + rnd(0, 0.2), z: z + rnd(-0.2, 0.2), vx: rnd(-0.15, 0.15), vy: rnd(0.5, 1), vz: rnd(-0.15, 0.15),
        life: rnd(0.8, 1.6), size: 0.18, grow: rnd(0.45, 0.7), r: 0.2, g: 0.2, b: 0.21, a: 0.5, drag: 0.5, swirl: 0.4, spin: rnd(-1, 1), outT: 0.8 });
    }
  }

  /** Slime splattering where it lands. */
  goo(x: number, y: number, z: number, n: number, w: number): void {
    for (let i = 0; i < this.amount(n * 1.5); i++) {
      const a = Math.random() * 6.28, sp = rnd(0.6, 2.2);
      this.add({ kind: P.PIXEL, x: x + Math.cos(a) * w * 0.4, y, z: z + Math.sin(a) * w * 0.4, vx: Math.cos(a) * sp, vy: rnd(1, 2.4), vz: Math.sin(a) * sp,
        life: rnd(0.4, 0.8), size: rnd(0.08, 0.14), grow: 0.05, r: 0.15, g: 0.55, b: 0.08, grav: 10, hit: 3, outT: 0.2 });
    }
  }

  /** An explosion: a short warm core, soil thrown up, smoke rolling out, dust along the ground. */
  blast(x: number, y: number, z: number, power: number): void {
    const q = Math.sqrt(power / 3), bx = Math.floor(x), by = Math.floor(y), bz = Math.floor(z);
    this.add({ kind: P.DOT, x, y, z, life: 0.16, size: power * 1.3, grow: power * 0.5, r: 1, g: 0.55, b: 0.24, a: 0.28, add: true, lit: LIT.SELF, inT: 0.01, outT: 0.14 });
    // the core: squares of fire that go from yellow to a dull red and are gone in a third of a second
    for (let i = 0, n = this.amount(26 + power * 7); i < n; i++) {
      const a = Math.random() * 6.28, u = rnd(-0.3, 1), h = Math.sqrt(Math.max(0, 1 - u * u)), sp = rnd(1.5, 7) * q, c = lin(i % 4 === 0 ? 0xf0b45a : i % 2 ? 0xd9702c : 0x9c3a1c);
      this.add({ kind: P.PIXEL, x: x + rnd(-0.3, 0.3), y: y + rnd(-0.2, 0.4), z: z + rnd(-0.3, 0.3), vx: Math.cos(a) * h * sp, vy: u * sp + 0.8, vz: Math.sin(a) * h * sp,
        life: rnd(0.2, 0.42), size: rnd(0.35, 0.8) * q, grow: 0.15, r: c[0], g: c[1], b: c[2], a: 0.95, lit: LIT.SELF, drag: 3, outT: 0.12 });
    }
    for (let i = 0, n = this.amount(26 + power * 8); i < n; i++) {
      const a = Math.random() * 6.28, u = rnd(-0.5, 1), sp = rnd(2, 5.5) * q, h = Math.sqrt(Math.max(0, 1 - u * u)), g = rnd(0.07, 0.24);
      this.add({ kind: P.PUFF, x: x + rnd(-0.6, 0.6), y: y + rnd(-0.4, 0.6), z: z + rnd(-0.6, 0.6), vx: Math.cos(a) * h * sp, vy: u * sp + 0.6, vz: Math.sin(a) * h * sp,
        life: rnd(0.8, 1.9), size: rnd(0.55, 1), grow: rnd(1.4, 2.4), r: g, g: g * 0.93, b: g * 0.86, a: 0.62, drag: 2.2, spin: rnd(-0.8, 0.8), inT: 0.14, outT: 1 });
    }
    // what the ground is made of
    let id = 0;
    for (let d = 0; d < 6 && !id; d++) for (const [ox, oz] of [[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3]]) if (this.world?.isSolidAt(bx + ox, by - d, bz + oz)) { id = this.world.getBlock(bx + ox, by - d, bz + oz); break; }
    for (let i = 0, n = this.amount(16 + power * 5), c = lin(0x6e5540); i < n; i++) {
      const a = Math.random() * 6.28, sp = rnd(1.5, 5) * q, k = rnd(0.7, 1.1);
      this.add({ kind: P.PIXEL, x, y, z, vx: Math.cos(a) * sp, vy: rnd(4, 9.5) * q, vz: Math.sin(a) * sp, life: rnd(0.6, 1.2), size: rnd(0.12, 0.26), grow: 0.05, r: c[0] * k, g: c[1] * k, b: c[2] * k, grav: 16, drag: 0.6, hit: 3, outT: 0.2 });
    }
    if (id) this.stepDust(x, by, z, id, 10 + power * 2, 4 * q);
    for (let i = 0, n = this.amount(4); i < n; i++) this.ember(x + rnd(-0.4, 0.4), y + rnd(0, 0.5), z + rnd(-0.4, 0.4), rnd(1, 3));
  }

  /** A lick of flame (torches, campfires). */
  flame(x: number, y: number, z: number, size = 0.07): void {
    const c = lin(Math.random() < 0.5 ? 0xffb24a : 0xff8a2a);
    this.add({ kind: P.PIXEL, x: x + rnd(-0.04, 0.04), y, z: z + rnd(-0.04, 0.04), vx: rnd(-0.05, 0.05), vy: rnd(0.3, 0.6), vz: rnd(-0.05, 0.05),
      life: rnd(0.35, 0.75), size, grow: 0.012, r: c[0], g: c[1], b: c[2], a: 0.9, add: true, lit: LIT.SELF, outT: 0.2 });
  }

  /** A spark flung up off a fire, dying as it drifts. */
  ember(x: number, y: number, z: number, vy = 1): void {
    const c = lin(Math.random() < 0.5 ? 0xffc86a : 0xff7a22);
    this.add({ kind: P.SPARK, x, y, z, vx: rnd(-0.35, 0.35), vy: vy * rnd(0.6, 1.4), vz: rnd(-0.35, 0.35), life: rnd(0.8, 2), size: rnd(0.05, 0.09), grow: 0.02,
      r: c[0], g: c[1], b: c[2], add: true, lit: LIT.SELF, drag: 0.4, swirl: 1.6, blink: 2, outT: 0.5 });
  }

  firefly(x: number, y: number, z: number): void {
    const c = lin(Math.random() < 0.7 ? 0xd8f06a : 0xf4e27a);
    this.add({ kind: P.DOT, x, y, z, vx: rnd(-0.2, 0.2), vy: rnd(-0.05, 0.12), vz: rnd(-0.2, 0.2), life: rnd(5, 11), size: 0.17,
      r: c[0], g: c[1], b: c[2], a: 0.95, add: true, lit: LIT.SELF, swirl: 0.7, drag: 0.5, blink: 1, hit: 1, inT: 0.8, outT: 1 });
  }

  /** Hearts over a tamed or fed animal. */
  hearts(x: number, y: number, z: number): void {
    const drawn = effects.play('love', x, y + 0.35, z);
    for (let i = 0; i < (drawn ? 3 : 6); i++) {
      this.add({ kind: P.HEART, x: x + rnd(-0.35, 0.35), y: y + rnd(0, 0.4), z: z + rnd(-0.35, 0.35), vx: rnd(-0.15, 0.15), vy: rnd(0.45, 0.85), vz: rnd(-0.15, 0.15),
        life: rnd(0.9, 1.4), size: rnd(0.16, 0.25), r: 0.85, g: 0.06, b: 0.1, lit: LIT.SELF, drag: 0.9, swirl: 0.5, inT: 0.1, outT: 0.4 });
    }
  }

  note(x: number, y: number, z: number, hue: number): void {
    const c = new THREE.Color().setHSL(hue, 0.85, 0.55);
    this.add({ kind: P.NOTE, x, y, z, vy: 0.9, vx: rnd(-0.2, 0.2), vz: rnd(-0.2, 0.2), life: 1.1, size: 0.3, r: c.r, g: c.g, b: c.b, lit: LIT.SELF, drag: 0.8, swirl: 0.6, outT: 0.4 });
  }

  angry(x: number, y: number, z: number): void {
    for (let i = 0; i < 3; i++) {
      this.add({ kind: P.ANGRY, x: x + rnd(-0.3, 0.3), y: y + rnd(0, 0.3), z: z + rnd(-0.3, 0.3), vy: rnd(0.3, 0.6), life: rnd(0.8, 1.3), size: rnd(0.24, 0.32), r: 0.06, g: 0.06, b: 0.08, drag: 0.6, outT: 0.3 });
    }
  }

  /** Dust falling off a bee that has been at a flower. */
  pollen(x: number, y: number, z: number): void {
    for (let i = 0; i < 4; i++) {
      this.add({ kind: P.PIXEL, x: x + rnd(-0.2, 0.2), y: y + rnd(-0.1, 0.1), z: z + rnd(-0.2, 0.2), vx: rnd(-0.1, 0.1), vy: rnd(-0.35, -0.1), vz: rnd(-0.1, 0.1),
        life: rnd(0.9, 1.6), size: rnd(0.035, 0.06), r: 1, g: 0.8, b: 0.14, drag: 0.6, swirl: 0.4, outT: 0.5 });
    }
  }

  /** A sleeper's Z drifting up. */
  zzz(x: number, y: number, z: number): void {
    this.add({ kind: P.ZED, x, y, z, vx: rnd(0.05, 0.2), vy: 0.42, vz: rnd(-0.1, 0.1), life: 2, size: 0.1, grow: 0.24, r: 0.8, g: 0.88, b: 1, a: 0.9, lit: LIT.SELF, drag: 0.2, swirl: 0.6, inT: 0.2, outT: 0.8 });
  }

  /** A squid's cloud, dark or glowing. */
  ink(x: number, y: number, z: number, glow: boolean): void {
    const c = glow ? [0.1, 0.8, 0.7] : [0.012, 0.01, 0.02];
    for (let i = 0, n = this.amount(22); i < n; i++) {
      this.add({ kind: P.PUFF, x: x + rnd(-0.6, 0.6), y: y + rnd(-0.4, 0.4), z: z + rnd(-0.6, 0.6), vx: rnd(-0.7, 0.7), vy: rnd(-0.4, 0.5), vz: rnd(-0.7, 0.7),
        life: rnd(1.4, 3), size: rnd(0.3, 0.5), grow: rnd(0.9, 1.5), r: c[0], g: c[1], b: c[2], a: glow ? 0.4 : 0.75, add: glow, lit: glow ? LIT.SELF : LIT.WORLD, drag: 1.6, spin: rnd(-0.6, 0.6), inT: 0.05, outT: 1.2 });
    }
  }

  /** A critical hit: gold bits thrown outward. */
  crit(x: number, y: number, z: number): void { this.chips(x, y, z, 13, 0xf2c25a, 3.4); }

  /** Lightning comes down here: the bolt, what runs through the ground, sparks. */
  strike(x: number, y: number, z: number): void {
    effects.play('strike', x, y, z);
    effects.play('crackle', x, y, z, { size: 1.2 });
    effects.play('crackle', x, y, z, { size: 0.8, delay: 0.22, alpha: 0.8 });
    this.add({ kind: P.DOT, x, y: y + 0.8, z, life: 0.3, size: 6, grow: 2, r: 0.6, g: 0.75, b: 1, a: 0.35, add: true, lit: LIT.SELF, inT: 0.01, outT: 0.28 });
    for (let i = 0, n = this.amount(24); i < n; i++) this.ember(x + rnd(-0.5, 0.5), y + 0.2, z + rnd(-0.5, 0.5), rnd(2, 6));
    this.smoke(x, y + 0.3, z, 8);
  }

  /** Green-gold sparks climbing round the player on a new level. */
  levelUp(x: number, y: number, z: number): void {
    const n = this.amount(30), g = lin(0x9cff5a), o = lin(0xffe37a);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.28 * 3, c = i % 3 ? g : o, d = 0.75 + 0.15 * Math.random();
      this.add({ kind: P.SPARK, x: x + Math.cos(a) * d, y: y + (i / n) * 0.5, z: z + Math.sin(a) * d, vx: -Math.sin(a) * 1.5, vy: 1 + (i / n) * 1.9, vz: Math.cos(a) * 1.5,
        life: 0.7 + (i / n) * 0.7, size: rnd(0.08, 0.15), grow: 0.03, r: c[0], g: c[1], b: c[2], add: 0.35, lit: LIT.SELF, drag: 1.1, blink: 2, outT: 0.4 });
    }
    if (effects.play('shock', x, y, z, { size: 0.9, color: 0xc8ff6a, time: 0.55 })) return;
    this.add({ kind: P.RING, x, y: y + 0.06, z, life: 0.6, size: 0.6, grow: 4, r: g[0], g: g[1], b: g[2], a: 0.7, add: 0.35, lit: LIT.SELF, inT: 0.02, outT: 0.5 });
  }

  /** Sparks spiralling into (or out of) a capture orb. */
  capture(x: number, y: number, z: number, n: number): void {
    const c = lin(0xc9a4ff), w = lin(0xf3ecff);
    const k = n > 2 ? this.amount(n * 1.6) : n;
    for (let i = 0; i < k; i++) {
      const a = n < 3 ? Math.random() * 6.28 : (i / k) * 6.28, r = n < 3 ? 0.12 : 0.55, sp = rnd(1.2, 1.8), t = i & 1 ? c : w;
      this.add({ kind: P.SPARK, x: x + Math.cos(a) * r, y: y + Math.random() * 0.3, z: z + Math.sin(a) * r, vx: -Math.cos(a) * sp - Math.sin(a) * 1.2, vy: rnd(1, 1.7), vz: -Math.sin(a) * sp + Math.cos(a) * 1.2,
        life: rnd(0.45, 0.75), size: rnd(0.1, 0.17), grow: 0.03, r: t[0], g: t[1], b: t[2], add: 0.35, lit: LIT.SELF, grav: -2, drag: 1, outT: 0.3 });
    }
  }

  /** Glimmer where an item was taken in. */
  glint(x: number, y: number, z: number, n = 4): void {
    for (let i = 0; i < this.amount(n); i++) {
      this.add({ kind: P.SPARK, x: x + rnd(-0.12, 0.12), y: y + rnd(-0.1, 0.1), z: z + rnd(-0.12, 0.12), vx: rnd(-0.6, 0.6), vy: rnd(0.2, 1), vz: rnd(-0.6, 0.6),
        life: rnd(0.2, 0.4), size: rnd(0.05, 0.09), grow: 0.01, r: 1, g: 0.95, b: 0.75, add: 0.35, lit: LIT.SELF, drag: 2, outT: 0.15 });
    }
  }

  // --- per frame ------------------------------------------------------------------------

  update(dt: number): void {
    if (!this.mesh || !this.world) return;
    dt = Math.min(dt, 0.1);
    this.frame++;
    this.t += dt;
    this.simulate(dt, this.world);
    this.upload();
  }

  private simulate(dt: number, world: World): void {
    const [px, py, pz, vx, vy, vz, life] = this.F;
    const F = this.F, t = this.t;
    let i = 0;
    while (i < this.n) {
      if ((life[i] -= dt) <= 0) { this.kill(i); continue; }
      const sw = F[19][i], ph = F[23][i];
      if (sw > 0) {
        vx[i] += Math.sin(t * 1.3 + ph) * sw * dt;
        vz[i] += Math.cos(t * 1.1 + ph * 1.7) * sw * dt;
      }
      vy[i] -= F[17][i] * dt;
      const dr = F[18][i];
      if (dr > 0) { const k = Math.max(0, 1 - dr * dt); vx[i] *= k; vz[i] *= k; if (F[17][i] <= 1) vy[i] *= k; }
      const nx = px[i] + vx[i] * dt, ny = py[i] + vy[i] * dt, nz = pz[i] + vz[i] * dt;
      const hit = F[22][i];
      if (hit > 0 && (hit === 3 || ((i + this.frame) & 1) === 0)) {
        const bx = Math.floor(nx), by = Math.floor(ny), bz = Math.floor(nz);
        if (world.isSolidAt(bx, by, bz)) {
          if (hit === 1) { this.kill(i); continue; }
          if (hit === 2) {
            // settles where it landed and fades there
            py[i] = by + 1.015 + (ph % 1) * 0.01;
            vx[i] = vy[i] = vz[i] = 0; F[17][i] = 0; F[19][i] = 0; F[21][i] = 0; F[22][i] = 0;
            life[i] = Math.min(life[i], 2.4);
            i++; continue;
          }
          // chips: stop on whichever side they struck
          if (vy[i] < 0 && !world.isSolidAt(Math.floor(px[i]), by + 1, Math.floor(pz[i])) && py[i] >= by + 1) {
            py[i] = by + 1.02; vy[i] *= -0.25; vx[i] *= 0.55; vz[i] *= 0.55; F[21][i] *= 0.3;
          } else { vx[i] = vz[i] = 0; py[i] = ny; }
          i++; continue;
        }
        if (hit === 2 && WET_LUT[world.getBlock(bx, by, bz)]) {
          py[i] = by + 0.87; vy[i] = 0; F[17][i] = 0; vx[i] *= 0.3; vz[i] *= 0.3; F[19][i] *= 0.2; F[22][i] = 0; F[21][i] = 0; // floats
          i++; continue;
        }
      }
      px[i] = nx; py[i] = ny; pz[i] = nz;
      F[20][i] += F[21][i] * dt;
      i++;
    }
  }

  private kill(i: number): void {
    const j = --this.n;
    if (i === j) return;
    for (const a of this.F) a[i] = a[j];
    const u = this.A.uv;
    u.copyWithin(i * 4, j * 4, j * 4 + 4);
  }

  private upload(): void {
    const { pos, col, par, uv } = this.A, F = this.F, n = this.n, t = this.t;
    for (let i = 0, o = 0; i < n; i++, o += 4) {
      const life = F[6][i], max = F[7][i], f = 1 - life / max;
      const fl = F[24][i], blink = fl % 4, inT = Math.floor(fl / 4) / 50;
      let a = F[13][i] * Math.min(1, (max - life) / Math.max(inT, 0.001)) * Math.min(1, life / F[25][i]);
      if (blink === 1) { const b = Math.sin(t * 1.6 + F[23][i] * 3); a *= b > 0 ? b * b : 0; }
      else if (blink === 2) a *= 0.65 + 0.35 * Math.sin(t * 23 + F[23][i] * 9);
      pos[o] = F[0][i]; pos[o + 1] = F[1][i]; pos[o + 2] = F[2][i]; pos[o + 3] = F[8][i] + (F[9][i] - F[8][i]) * f;
      col[o] = F[10][i]; col[o + 1] = F[11][i]; col[o + 2] = F[12][i]; col[o + 3] = a;
      const k = F[14][i];
      par[o] = k; par[o + 1] = F[15][i]; par[o + 2] = F[20][i]; par[o + 3] = F[16][i];
      if (k === P.INK) { uv[o] = F[3][i]; uv[o + 1] = F[4][i]; uv[o + 2] = F[5][i]; uv[o + 3] = F[23][i]; }
      if (k === P.PETAL || k === P.LEAF) { uv[o] = F[23][i] + F[20][i] * 0.7; uv[o + 1] = F[22][i] === 0 && F[4][i] === 0 ? 0 : Math.sin(F[20][i] * 0.9 + F[23][i]) * 1.1; }
    }
    this.drawn = n;
    this.extras?.(this.put);
    this.geo.instanceCount = this.drawn;
    this.mesh!.visible = this.drawn > 0;
    if (this.drawn) for (const a of this.attrs) { a.clearUpdateRanges(); a.addUpdateRange(0, this.drawn * 4); a.needsUpdate = true; }
  }

  /** Append one steered sprite to this frame's draw. */
  private put: Put = (kind, x, y, z, size, r, g, b, a, lit, flap, heading) => {
    if (this.drawn >= MAX) return;
    const o = this.drawn++ * 4, { pos, col, par, uv } = this.A;
    pos[o] = x; pos[o + 1] = y; pos[o + 2] = z; pos[o + 3] = size;
    col[o] = r; col[o + 1] = g; col[o + 2] = b; col[o + 3] = a;
    par[o] = kind; par[o + 1] = 0; par[o + 2] = 0; par[o + 3] = lit;
    uv[o] = flap; uv[o + 1] = heading; uv[o + 2] = 0; uv[o + 3] = 0;
  };
}

export type Put = (kind: number, x: number, y: number, z: number, size: number, r: number, g: number, b: number, a: number, lit: number, flap: number, heading: number) => void;

/** Shared instance: entities, the player's world effects and Ambience all use it. */
export const particles = new Particles();
