// The lava sea: one moving sheet, never changed blocks. Every loaded chunk gives
// a few rectangles (the columns that hold sea cells), all drawn in one call at
// the height of the tide. The same call draws the falls that run upwards and
// the glow that runs along the shore stones before the lava climbs.

import * as THREE from 'three';
import { CX, CZ, type Chunk } from '../Chunk';
import { FOG_GLSL, SKY_GLSL, TONE_GLSL } from '../gfx/Env';
import type { World } from '../World';
import { HIGH_Y, N } from './ids';

/** rectangles are cut this long, so the haze across one stays right */
const CUT = 8;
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
${SKY_GLSL}
${FOG_GLSL}
void main() {
  vec3 p = a.xyz;
  vec2 q = position.xy;
  float k = a.w;
  vKind = vec2(k, 0.0);
  if (k < 0.5) p += vec3(q.x * b.x, uLevel - a.y, q.y * b.y);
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
varying vec3 vP;
varying vec2 vKind;
varying vec4 vFog;
${TONE_GLSL}
vec3 tex(vec4 r, vec2 p) {
  vec2 s = r.zw - r.xy;
  return textureGrad(map, r.xy + fract(p) * s, dFdx(p) * s, dFdy(p) * s).rgb;
}
void main() {
  float t = uTime;
  vec3 c;
  if (vKind.x < 0.5) {
    vec2 p = vP.xz;
    // slow rafts of cooling crust, bright seams between them
    vec2 w = p * 0.105 + vec2(sin(p.y * 0.09 + t * 0.05), cos(p.x * 0.08 - t * 0.04)) * 0.7 + vec2(t * 0.012, -t * 0.017);
    float raft = sin(w.x * 2.1 + sin(w.y * 1.7) * 1.4) * sin(w.y * 2.3 - sin(w.x * 1.3) * 1.2);
    float seam = 1.0 - smoothstep(0.0, 0.2, abs(raft - 0.18));
    vec3 a = tex(uStill, p * 0.25 + vec2(t * 0.008, -t * 0.006));
    vec3 e = tex(uStill, vec2(p.x * 0.41 + p.y * 0.28, p.y * 0.41 - p.x * 0.28) + vec2(0.31 - t * 0.012, 0.57 + t * 0.01));
    c = max(a, e) * 0.5 + min(a, e) * 0.5;
    c = mix(c * 0.92, c * vec3(0.4, 0.3, 0.32) + vec3(0.03, 0.012, 0.014), smoothstep(0.16, 0.62, raft));
    c += vec3(1.0, 0.5, 0.12) * seam * (0.2 + 0.14 * sin(t * 1.3 + p.x * 0.4 + p.y * 0.3));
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

  constructor(private scene: THREE.Scene, private env: Record<string, THREE.IUniform>, atlas: THREE.Texture) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0]), 3));
    g.setIndex([0, 2, 1, 1, 2, 3]);
    this.buf = this.newBuffer(g);
    g.instanceCount = 0;
    const m = new THREE.ShaderMaterial({
      uniforms: { ...env, map: { value: atlas }, uLevel: this.level, uShore: { value: this.shore }, uStill: env.uLavaStill, uFlow: env.uLavaFlow },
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
    if (this.parts.size) { this.parts.clear(); this.changed = true; }
  }

  /** `warn` 0..1 lights the shore stones ring by ring around (x, z). */
  update(dt: number, world: World, level: number, warn: number, x: number, z: number): void {
    this.mesh.visible = true;
    this.level.value = level;
    this.shore.set(warn, x, z, warn * 90);
    this.t -= dt;
    if (this.t <= 0) { this.t = 0.1; this.scan(world); }
    if (this.changed) this.fill();
  }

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
      this.parts.set(c.key, { version: c.version, seen: true, data: read(c) });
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
    this.scene.remove(this.mesh);
    this.mesh.geometry.dispose(); this.mesh.material.dispose();
  }
}

const mask = new Uint8Array(CX * CZ);
/** One chunk's rectangles: sea, falls, shore stones. */
function read(c: Chunk): Float32Array {
  const d = c.data, out: number[] = [], bx = c.cx * CX, bz = c.cz * CZ;
  let any = false;
  mask.fill(0);
  for (let i = 0; i < 256; i++) for (let y = HIGH_Y; y > HIGH_Y - 16; y--) if (d[i | (y << 8)] === N.TIDE) { mask[i] = 1; any = true; break; }
  if (any) for (let z = 0; z < CZ; z++) for (let x = 0; x < CX; x++) {
    if (!mask[x | (z << 4)]) continue;
    let w = 1, h = 1;
    while (w < CUT && x + w < CX && mask[(x + w) | (z << 4)]) w++;
    grow: while (h < CUT && z + h < CZ) { for (let i = 0; i < w; i++) if (!mask[(x + i) | ((z + h) << 4)]) break grow; h++; }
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
