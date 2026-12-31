// The lava sea: one moving sheet, never changed blocks. Every loaded chunk gives
// a few rectangles (the columns that hold sea cells), all drawn in one call at
// the height of the tide. The same call draws the falls that run upwards and
// the glow that runs along the shore stones before the lava climbs.

import * as THREE from 'three';
import { CX, CZ, type Chunk } from '../Chunk';
import { FOG_GLSL, SKY_GLSL, TONE_GLSL } from '../gfx/Env';
import { HEAVE_GLSL, LAVA_GLSL, LAVA_LITE, LAVA_UNIFORMS, heave } from '../gfx/Lava';
import type { World } from '../World';
import { Current, CURRENT_WIDE } from './Current';
import { HIGH_Y, N } from './ids';

/** Rectangles end at every fourth block, the same everywhere: the surface heaves,
 *  and is straight from one such line to the next, so neighbours always meet. */
const CUT = 4;
/** bubbles near enough to be seen at a time */
const BUBBLES = 3;
/** floats per rectangle: x y z kind, width depth top - */
const F = 8;

const VERT = /* glsl */ `
attribute vec4 a;
attribute vec4 b;
uniform float uLevel;
uniform float uTime;
uniform vec4 uShore; // warning 0..1, x, z, radius lit so far
varying vec3 vP;
varying vec2 vKind; // kind, glow
varying vec4 vFog;
varying float vHeave;
${HEAVE_GLSL}
// (straight between the lines the rectangles are cut at)
float sheet(vec2 p) {
  vec2 c = floor(p / 4.0) * 4.0, f = (p - c) / 4.0;
  return mix(mix(heave(c), heave(c + vec2(4.0, 0.0)), f.x), mix(heave(c + vec2(0.0, 4.0)), heave(c + 4.0), f.x), f.y);
}
${SKY_GLSL}
${FOG_GLSL}
void main() {
  vec3 p = a.xyz;
  vec2 q = position.xy;
  float k = a.w;
  vKind = vec2(k, 0.0);
  vHeave = 0.0;
  if (k < 0.5) {
    p += vec3(q.x * b.x, uLevel - a.y, q.y * b.y);
    if (uLavaRun.w > 0.0) { vHeave = sheet(p.xz); p.y += vHeave * uLavaRun.w; }
  }
  else if (k < 1.5) { // a side of a fall: the two corners along x or z, and its height
    p += vec3(q.x * b.x, q.y * b.z, q.x * b.y);
  } else { // a shore stone's top, or a side of it
    p += k < 2.5 ? vec3(q.x, 0.015, q.y) : vec3(q.x * b.x, q.y, q.x * b.y);
    float d = distance(p.xz, uShore.yz);
    float on = step(0.001, uShore.x) * step(d, uShore.w);
    vKind.y = on * (0.55 + 0.45 * sin(d * 0.55 - uTime * 5.0));
    if (on < 0.5) p = vec3(0.0, -99.0, 0.0);
  }
  vP = p;
  vFog = envFog(p);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}
`;
const FRAG = /* glsl */ `
uniform sampler2D map;
uniform vec4 uStill;
uniform vec4 uFlow;
uniform float uTime;
uniform vec3 uTintMul;
uniform vec4 uLightP;
uniform sampler2D uCurrent;
uniform vec4 uBubble[${BUBBLES}]; // x, z, age 0..1 (over 1: none), size
varying vec3 vP;
varying vec2 vKind;
varying vec4 vFog;
varying float vHeave;
${TONE_GLSL}
${LAVA_GLSL}
vec3 tex(vec4 r, vec2 p) {
  vec2 s = r.zw - r.xy;
  return textureGrad(map, r.xy + fract(p) * s, dFdx(p) * s, dFdy(p) * s).rgb;
}
void main() {
  float t = uTime;
  vec3 c;
  if (vKind.x < 0.5) {
    vec2 p = vP.xz;
    vec4 w = texture2D(uCurrent, p * ${(1 / CURRENT_WIDE).toFixed(8)});
    vec2 v = w.xy * 2.0 - 1.0, gx = dFdx(p), gy = dFdy(p);
    float second;
    vec4 at = lavaAt(p, v, w.z, second);
    // molten, seen between the plates
    vec2 s = uStill.zw - uStill.xy;
${LAVA_LITE ? /* glsl */ `    vec2 m = p * 0.375 + vec2(t * 0.012, -t * 0.009);
    vec3 hot = textureGrad(map, uStill.xy + fract(m) * s, gx * 0.375 * s, gy * 0.375 * s).rgb;` : /* glsl */ `    vec3 hot = mix(textureGrad(map, uStill.xy + fract(at.xy * 0.375) * s, gx * 0.375 * s, gy * 0.375 * s).rgb, textureGrad(map, uStill.xy + fract(at.zw * 0.375) * s, gx * 0.375 * s, gy * 0.375 * s).rgb, second);`}
    float cool = smoothstep(0.18, 0.86, w.w + 0.12 * sin(t * 0.09 + w.z * 9.0) - 0.16 * uLavaHot.w);
    c = lavaSkin(at, second, cool, hot, gx, gy);
    // a long swell reads by its light: warmer on its back, darker in its hollow
    c *= 1.0 + 0.2 * (vHeave + 0.42);
    for (int i = 0; i < ${BUBBLES}; i++) {
      vec4 u = uBubble[i];
      if (u.z > 1.0) continue;
      vec2 q = floor((p - u.xy) * 8.0 + 0.5) / 8.0;
      float d = length(q);
      if (u.z < 0.62) { // swells: a dark skin, stretched thin and hot at its edge and top
        float r = u.w * sqrt(u.z / 0.62), in_ = 1.0 - smoothstep(r - 0.05, r + 0.02, d);
        float edge = in_ * smoothstep(r * 0.62, r, d), top = in_ * (1.0 - smoothstep(0.0, r * 0.5, length(q + vec2(0.0, r * 0.3))));
        c = mix(mix(c, c * 0.62 + uLavaDark, in_ * 0.7), hot * uLavaHot.rgb * 1.15, edge * 0.85 + top * 0.6 * u.z);
      } else { // gone: what was under it glows, and a ring runs out
        float g = (u.z - 0.62) / 0.38, r = u.w * (1.0 + g * 1.5);
        c = mix(c, hot * uLavaHot.rgb * 1.3, (1.0 - g) * (1.0 - g) * (1.0 - smoothstep(u.w * 0.6, u.w, d)));
        c += uLavaCrack.rgb * (1.0 - g) * 0.35 * (1.0 - smoothstep(0.0, 0.14, abs(d - r)));
      }
    }
  } else if (vKind.x < 1.5) {
    // running up: long bright threads, faster than any fall
    vec2 p = vec2(vP.x + vP.z, vP.y - t * 2.6);
    c = max(tex(uFlow, p), tex(uFlow, p * vec2(0.5, 0.34) + vec2(0.4, -t * 0.9)));
    c = c * 1.1 + vec3(0.32, 0.14, 0.03) * smoothstep(0.55, 1.0, sin(vP.y * 1.1 - t * 5.0 + (vP.x + vP.z) * 2.0));
  } else {
    // the carved wave lights up along its line
    vec2 q = fract(vP.xz) - 0.5;
    if (vKind.x < 2.5) { if (max(abs(q.x), abs(q.y)) < 0.34) discard; }
    else { float s = fract(vP.y) - 0.68 - 0.09 * sin((vP.x + vP.z) * 12.566); if (abs(s) > 0.075) discard; }
    c = mix(vec3(1.0, 0.42, 0.1), vec3(1.0, 0.86, 0.5), vKind.y) * (0.55 + 0.75 * vKind.y);
  }
  float lum = dot(c, vec3(0.3, 0.59, 0.11));
  c *= 0.96 + (0.24 + uLightP.z) * smoothstep(0.35, 0.85, lum);
  c *= uTintMul;
#ifndef POST
  c = shoulder(c);
#endif
  gl_FragColor = vec4(mix(c, vFog.rgb, vFog.a), 1.0);
  #include <colorspace_fragment>
}
`;

interface Part { version: number; seen: boolean; data: Float32Array }

export class SeaMesh {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private parts = new Map<string, Part>();
  private buf: THREE.InstancedInterleavedBuffer;
  private room = 512;
  private t = 0;
  private changed = false;
  private flow: { x: number; y0: number; y1: number; z: number }[] = [];
  private readonly shore = new THREE.Vector4();
  private readonly level = { value: 0 };
  private masks = new Map<string, Uint8Array>();
  private readonly current = new Current((cx, cz) => this.masks.get(`${cx},${cz}`) ?? null);
  /** where bubbles stand: x, z, how far along, how wide */
  private readonly bubbles = Array.from({ length: BUBBLES }, () => new THREE.Vector4(0, 0, 9, 0));
  private bubbleT = 2;
  /** one has burst (x, height, z): sparks and a sound */
  onPop: ((x: number, y: number, z: number, size: number) => void) | null = null;

  constructor(private scene: THREE.Scene, private env: Record<string, THREE.IUniform>, atlas: THREE.Texture) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0]), 3));
    g.setIndex([0, 2, 1, 1, 2, 3]);
    this.buf = this.newBuffer(g);
    g.instanceCount = 0;
    const m = new THREE.ShaderMaterial({
      uniforms: { ...env, map: { value: atlas }, uLevel: this.level, uShore: { value: this.shore }, uStill: env.uLavaStill, uFlow: env.uLavaFlow,
        ...LAVA_UNIFORMS, uCurrent: { value: this.current.texture }, uBubble: { value: this.bubbles } },
      vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide,
    });
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false; // it is wherever you are
    this.mesh.matrixAutoUpdate = false;
    this.mesh.renderOrder = 0.5;     // after the rock, which hides most of it
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  private newBuffer(g: THREE.InstancedBufferGeometry): THREE.InstancedInterleavedBuffer {
    const b = new THREE.InstancedInterleavedBuffer(new Float32Array(this.room * F), F, 1);
    b.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('a', new THREE.InterleavedBufferAttribute(b, 4, 0));
    g.setAttribute('b', new THREE.InterleavedBufferAttribute(b, 4, 4));
    return b;
  }

  /** Columns of rising lava near a spot, for whoever rides them (x, z, bottom, top). */
  falls(): readonly { x: number; y0: number; y1: number; z: number }[] { return this.flow; }

  hide(): void {
    this.mesh.visible = false;
    if (this.parts.size) { this.parts.clear(); this.masks.clear(); this.current.clear(); this.changed = true; }
  }

  /** `warn` 0..1 lights the shore stones ring by ring around (x, z). */
  update(dt: number, world: World, level: number, warn: number, x: number, z: number): void {
    this.mesh.visible = true;
    this.level.value = level;
    this.shore.set(warn, x, z, warn * 90);
    this.t -= dt;
    if (this.t <= 0) { this.t = 0.1; this.scan(world); }
    if (this.changed) this.fill();
    this.current.update(dt);
    this.simmer(dt, x, z);
  }

  /** Height of the surface at a spot, as it is drawn. */
  heightAt(x: number, z: number): number { return this.level.value + heave(x, z); }

  /** Now and then a bubble comes up near the player, stands for a moment and bursts. */
  private simmer(dt: number, x: number, z: number): void {
    const stir = LAVA_UNIFORMS.uLavaHot.value.w, still = LAVA_UNIFORMS.uLavaRun.value.w === 0;
    for (const b of this.bubbles) {
      if (b.z > 1) continue;
      const was = b.z;
      b.z += dt / (1.5 + b.w);
      if (was < 0.62 && b.z >= 0.62) this.onPop?.(b.x, this.heightAt(b.x, b.y), b.y, b.w);
      if (b.z > 1) b.z = 9;
    }
    this.bubbleT -= dt * (1 + stir * 2);
    if (this.bubbleT > 0 || still) return;
    this.bubbleT = 1.6 + Math.random() * 3.4;
    const free = this.bubbles.find((b) => b.z > 1);
    if (!free) return;
    for (let k = 0; k < 8; k++) {
      const u = Math.random() * 6.283, r = 3 + Math.random() * 15, X = x + Math.cos(u) * r, Z = z + Math.sin(u) * r;
      if ([[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].every(([i, j]) => this.isSea(X + i, Z + j))) { free.set(X, Z, 0, 0.3 + Math.random() * 0.45); return; }
    }
  }
  private isSea(x: number, z: number): boolean { const X = Math.floor(x), Z = Math.floor(z), m = this.masks.get(`${X >> 4},${Z >> 4}`); return !!m && m[(X & 15) | ((Z & 15) << 4)] === 1; }

  /** Read the chunks that came, changed or went, a few at a time. */
  private scan(world: World): void {
    let left = 6;
    for (const p of this.parts.values()) p.seen = false;
    for (const c of world.chunks.values()) {
      if (!c.ready || !c.meshed) continue;
      const p = this.parts.get(c.key);
      if (p) {
        p.seen = true;
        if (p.version === c.version || left <= 0) continue;
      } else if (left <= 0) continue;
      left--;
      const data = read(c), sea = seaOf(mask0), k = `${c.cx},${c.cz}`, old = this.masks.get(k);
      this.parts.set(c.key, { version: c.version, seen: true, data });
      if (!old || old.some((v, i) => v !== sea[i])) { this.masks.set(k, sea); this.current.touched(c.cx, c.cz); }
      this.changed = true;
    }
    for (const [k, p] of this.parts) if (!p.seen) { this.parts.delete(k); this.changed = true; }
  }

  private fill(): void {
    this.changed = false;
    let n = 0;
    for (const p of this.parts.values()) n += p.data.length;
    const g = this.mesh.geometry;
    if (n / F > this.room) {
      while (n / F > this.room) this.room *= 2;
      g.dispose(); // (its old buffer goes with it)
      this.buf = this.newBuffer(g);
    }
    const a = this.buf.array as Float32Array;
    let o = 0;
    this.flow.length = 0;
    for (const p of this.parts.values()) {
      a.set(p.data, o); o += p.data.length;
      for (let i = 0; i < p.data.length; i += F) if (p.data[i + 3] === 1 && p.data[i + 7] === 0) this.flow.push({ x: p.data[i], y0: p.data[i + 1], z: p.data[i + 2], y1: p.data[i + 1] + p.data[i + 6] });
    }
    g.instanceCount = o / F;
    this.buf.clearUpdateRanges(); this.buf.addUpdateRange(0, o);
    this.buf.needsUpdate = true;
  }

  get count(): number { return this.mesh.geometry.instanceCount; }

  dispose(): void {
    this.current.dispose();
    this.scene.remove(this.mesh);
    this.mesh.geometry.dispose(); this.mesh.material.dispose();
  }
}

const mask = new Uint8Array(CX * CZ), mask0 = new Uint8Array(CX * CZ);
const seaOf = (m: Uint8Array): Uint8Array => new Uint8Array(m);
/** One chunk's rectangles: sea, falls, shore stones. */
function read(c: Chunk): Float32Array {
  const d = c.data, out: number[] = [], bx = c.cx * CX, bz = c.cz * CZ;
  let any = false;
  mask.fill(0);
  for (let i = 0; i < 256; i++) for (let y = HIGH_Y; y > HIGH_Y - 16; y--) if (d[i | (y << 8)] === N.TIDE) { mask[i] = 1; any = true; break; }
  mask0.set(mask);
  if (any) for (let z = 0; z < CZ; z++) for (let x = 0; x < CX; x++) {
    if (!mask[x | (z << 4)]) continue;
    let w = 1, h = 1;
    const W = CUT - (x % CUT), H = CUT - (z % CUT); // (to the next line)
    while (w < W && x + w < CX && mask[(x + w) | (z << 4)]) w++;
    grow: while (h < H && z + h < CZ) { for (let i = 0; i < w; i++) if (!mask[(x + i) | ((z + h) << 4)]) break grow; h++; }
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) mask[(x + i) | ((z + j) << 4)] = 0;
    out.push(bx + x, 0, bz + z, 0, w, h, 0, 0);
  }
  for (let i = 0; i < 256; i++) {
    const x = i & 15, z = i >> 4;
    // shore stones with open air on them
    if (d[i | (HIGH_Y << 8)] === N.SHORE_STONE && d[i | ((HIGH_Y + 1) << 8)] === 0) out.push(bx + x, HIGH_Y + 1, bz + z, 2, 0, 0, 0, 0);
    else if (d[i | (HIGH_Y << 8)] === N.SHORE_STONE) {
      const X = bx + x, Z = bz + z, sea = (ax: number, az: number): boolean => ax >= 0 && az >= 0 && ax < 16 && az < 16 && d[ax | (az << 4) | (HIGH_Y << 8)] === N.TIDE;
      if (sea(x + 1, z)) out.push(X + 1.015, HIGH_Y, Z, 3, 0, 1, 0, 0);
      if (sea(x - 1, z)) out.push(X - 0.015, HIGH_Y, Z, 3, 0, 1, 0, 0);
      if (sea(x, z + 1)) out.push(X, HIGH_Y, Z + 1.015, 3, 1, 0, 0, 0);
      if (sea(x, z - 1)) out.push(X, HIGH_Y, Z - 0.015, 3, 1, 0, 0, 0);
    }
    // falls: each run of cells as four thin walls, a little inside their column
    for (let y = 1; y < 159; y++) {
      if (d[i | (y << 8)] !== N.UPFLOW) continue;
      const y0 = y;
      while (y < 159 && d[i | (y << 8)] === N.UPFLOW) y++;
      const hgt = y - y0, X = bx + x, Z = bz + z, open = (ax: number, az: number): boolean => ax < 0 || az < 0 || ax > 15 || az > 15 || d[ax | (az << 4) | ((y0 + (hgt >> 1)) << 8)] !== N.UPFLOW;
      // (the first is kept even when hidden: it is how falls() knows the column)
      out.push(X, y0, Z, 1, 0, 1, hgt, 0);
      if (open(x + 1, z)) out.push(X + 1, y0, Z, 1, 0, 1, hgt, 1);
      if (open(x, z - 1)) out.push(X, y0, Z, 1, 1, 0, hgt, 1);
      if (open(x, z + 1)) out.push(X, y0, Z + 1, 1, 1, 0, hgt, 1);
    }
  }
  return new Float32Array(out);
}
