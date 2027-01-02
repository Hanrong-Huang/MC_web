// The fire in a stone hearth: the chunk mesher skips B.PORTAL and it is drawn here
// instead, as thin two-faced panes, self-lit, snapped to pixels and fogged like
// everything else. Above, the flames are drawn inward, into a dark mouth that leads
// down; below, they stand up toward the flue. It breathes with the tide. The cells are
// found cheaply from each chunk's glower index (the fire gives light), so the scan is a
// walk over a few small sets a few times a second; the mesh is rebuilt only when the
// set of nearby cells changes.

import * as THREE from 'three';
import { B } from './Blocks';
import { CX, CZ } from './Chunk';
import { portalAxisAt, PortalAxis } from './NetherPortal';
import { HearthCrust } from './nether/HearthCrust';

interface PortalWorldView {
  getChunk(cx: number, cz: number): { cx: number; cz: number; ready: boolean; data: Uint16Array; glowers: Set<number> } | undefined;
  getBlock(x: number, y: number, z: number): number;
}

/** One portal cell near the player. */
export interface PortalCell { x: number; y: number; z: number; axis: PortalAxis }

const VERT = /* glsl */ `
attribute vec4 aMouth; // across and up within the opening, in blocks; half its width; its height
varying vec4 vM;
varying vec3 vP;
#include <fog_pars_vertex>
void main() {
  vM = aMouth; vP = position;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;

const FRAG = /* glsl */ `
uniform float uTime, uWay, uTide, uIll, uLight;
uniform vec4 uNew; // (see nether/HearthCrust.ts)
varying vec4 vM;
varying vec3 vP;
#include <fog_pars_fragment>
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) { return vnoise(p) * 0.58 + vnoise(p * 2.03 + 7.1) * 0.28 + vnoise(p * 4.1 - 3.3) * 0.14; }
void main() {
  // snapped to the 16px grid like every other texture
  vec2 q = (floor(vM.xy * 16.0) + 0.5) / 16.0;
  float t = uTime, w = vM.z, h = vM.w;
  // one slow breath, deeper at high tide; ill, it catches
  float catchy = step(0.62, vnoise(vec2(t * 1.7, 3.0))) * uIll;
  float breath = (0.5 + 0.5 * sin(t * 1.15)) * (1.0 - 0.75 * catchy);
  vec3 col;
  vec2 g = floor(q * 16.0);
  float grain = hash(g);
  // in a hearth only just lit the skin of earth closes from the rim, once the fire is up the ring
  float seal = -1.0;
  if (uNew.w < 4.0 && distance(vP.xz, uNew.xz) < 3.5) {
    float in_ = max(abs(q.x) / w, abs(q.y - h * 0.5) / (h * 0.5));
    seal = in_ - 1.04 * (1.0 - smoothstep(1.15, 2.35, uNew.w)) + (hash(floor(q * 5.0)) - 0.5) * 0.24 * step(uNew.w, 2.6);
    if (seal < 0.0) discard;
  }
  if (uWay < 0.0) {
    // the way down: warm dark earth, in slow layers that all slide toward a mouth low in the middle
    vec2 c = vec2(q.x, q.y - h * 0.44);
    float r = length(c / vec2(w, h * 0.56)), a = atan(c.y, c.x), lr = log(r + 0.18);
    float b = a + 0.9 * lr - t * 0.05;
    float n = fbm(vec2(cos(b), sin(b)) * 1.9 + vec2(lr * 1.1 + t * 0.10, 4.0));
    float lay = n * 4.2 + lr * 1.9 + t * 0.16;
    float f = fract(lay), id = floor(lay);
    float tone = 0.35 + 0.5 * hash(vec2(id, 3.0)) + (grain - 0.5) * 0.10 + (f - 0.5) * 0.40;
    tone *= 0.25 + 0.85 * smoothstep(0.12, 0.95, r);
    col = tone < 0.13 ? vec3(0.008, 0.004, 0.004) : tone < 0.28 ? vec3(0.030, 0.013, 0.009) : tone < 0.46 ? vec3(0.066, 0.027, 0.015) : tone < 0.66 ? vec3(0.118, 0.049, 0.024) : vec3(0.185, 0.083, 0.040);
    col *= 0.45 + 0.55 * uLight;
    // where one layer slides under the next the ember shows, most at the rim and as it breathes in
    float seam = smoothstep(0.17, 0.0, f) * smoothstep(0.18, 0.85, r) * (0.30 + 0.75 * breath + uTide * 0.15) * (0.45 + 0.9 * vnoise(vec2(b * 2.5, id)));
    float s = floor(seam * 4.0 + grain * 0.35);
    if (s > 0.5) col = s < 1.5 ? vec3(0.34, 0.055, 0.014) : s < 2.5 ? vec3(0.82, 0.19, 0.03) : vec3(1.0, 0.50, 0.12);
    // dust of ember, drawn the same way
    vec2 d = vec2(floor((b + 3.2) * 9.0), floor((lr * 1.6 + t * 0.34) * 7.0));
    float mote = step(0.975, hash(d)) * step(0.80, grain) * smoothstep(0.1, 0.5, r);
    col += mote * vec3(1.0, 0.42, 0.10);
  } else {
    // the way home: the same earth, and through it daylight coming down the flue
    float y = q.y / h;
    float n = fbm(vec2(q.x * 1.5 + sin(t * 0.13) * 0.3, q.y * 0.9 - t * 0.12));
    float ray = vnoise(vec2((q.x + q.y * 0.28) * 4.2 + 9.0, t * 0.16));
    float l = y * 0.92 + (ray - 0.5) * 0.42 * (0.35 + y) + (n - 0.5) * 0.55 + (breath - 0.5) * 0.10 + (grain - 0.5) * 0.06;
    col = l < 0.16 ? vec3(0.030, 0.013, 0.009) : l < 0.32 ? vec3(0.085, 0.040, 0.020) : l < 0.48 ? vec3(0.23, 0.125, 0.058) : l < 0.64 ? vec3(0.50, 0.33, 0.155) : l < 0.82 ? vec3(0.82, 0.66, 0.38) : l < 1.0 ? vec3(0.95, 0.87, 0.64) : vec3(0.98, 0.96, 0.86);
    // dust going up in it
    float mote = step(0.992, hash(g + vec2(floor(sin(g.y * 0.2) * 2.0), -floor(t * 5.0))));
    col = mix(col, vec3(1.0, 0.95, 0.74), mote);
  }
  if (seal >= 0.0 && seal < 0.16 && uNew.w < 2.5) col = seal < 0.06 ? vec3(1.0, 0.56, 0.16) : vec3(0.82, 0.19, 0.03);
  float alpha = 0.985;
  gl_FragColor = vec4(col, alpha);
  #include <fog_fragment>
  #include <colorspace_fragment>
}
`;

const RADIUS = 3; // chunks scanned around the camera

export class PortalFX {
  cells: PortalCell[] = [];
  private mesh: THREE.Mesh | null = null;
  private mat: THREE.ShaderMaterial;
  private sig = '';
  private scanT = 0;
  private scene: THREE.Scene | null = null;
  private crust = new HearthCrust();

  constructor() {
    this.mat = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 }, uWay: { value: -1 }, uTide: { value: 0.5 }, uIll: { value: 0 }, uLight: { value: 1 }, uNew: { value: new THREE.Vector4(0, 0, 0, 99) } }]),
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      // (nearly solid: the clouds behind it stay behind it)
      depthWrite: true,
      side: THREE.DoubleSide, forceSinglePass: true,
      fog: true,
    });
  }

  attach(scene: THREE.Scene): void {
    this.scene = scene;
    this.sig = '';
    this.cells = [];
    if (this.mesh) { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh = null; }
    this.crust.clear();
  }

  /** Forget everything (dimension switch); the next update rescans. */
  reset(): void {
    (this.mat.uniforms.uNew.value as THREE.Vector4).w = 99;
    this.sig = '';
    this.scanT = 0;
    this.cells = [];
    if (this.mesh) { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh = null; }
    this.crust.clear();
  }

  /** Somebody has just lit the one that stands here (the middle of its foot). */
  kindle(x: number, y: number, z: number): void { (this.mat.uniforms.uNew.value as THREE.Vector4).set(x, y, z, 0); this.dirty(); }

  /** Force a rescan on the next frame (a portal was lit or broken). */
  dirty(): void { this.scanT = 0; }

  /** `way`: -1 the fire is drawn in and down (above), 1 it stands up (below). `tide` 0..1, `ill` 0 or 1. */
  update(dt: number, world: PortalWorldView, cx: number, cz: number, time: number, way = -1, tide = 0.5, ill = 0, light = 1): void {
    const u = this.mat.uniforms;
    u.uTime.value = time % 3600; u.uWay.value = way; u.uTide.value = tide; u.uIll.value = ill; u.uLight.value = Math.min(1, light);
    const age = this.mat.uniforms.uNew.value as THREE.Vector4;
    if (age.w < 9) age.w += dt;
    this.crust.fresh.copy(age);
    this.crust.update(time, way, light, ill);
    this.scanT -= dt;
    if (this.scanT > 0) return;
    this.scanT = 0.3;
    const pcx = Math.floor(cx / CX), pcz = Math.floor(cz / CZ);
    const found: PortalCell[] = [];
    const keys: number[] = [];
    for (let dz = -RADIUS; dz <= RADIUS; dz++) {
      for (let dx = -RADIUS; dx <= RADIUS; dx++) {
        const c = world.getChunk(pcx + dx, pcz + dz);
        if (!c || !c.ready || c.glowers.size === 0) continue;
        for (const idx of c.glowers) {
          if (c.data[idx] !== B.PORTAL) continue;
          const x = c.cx * CX + (idx & 15), z = c.cz * CZ + ((idx >> 4) & 15), y = idx >> 8;
          found.push({ x, y, z, axis: 'x' });
          keys.push(x * 73856093 ^ y * 19349663 ^ z * 83492791);
        }
      }
    }
    const sig = `${found.length}:${keys.reduce((s, k) => (s + k) | 0, 0)}`;
    if (sig === this.sig) return;
    this.sig = sig;
    const get = (x: number, y: number, z: number): number => world.getBlock(x, y, z);
    for (const c of found) c.axis = portalAxisAt(get, c.x, c.y, c.z);
    this.cells = found;
    this.rebuild();
    if (this.scene) this.crust.build(this.scene, found, get, way > 0);
  }

  private rebuild(): void {
    if (this.mesh) { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh = null; }
    if (!this.scene || this.cells.length === 0) return;
    const pos: number[] = [], mouth: number[] = [], idx: number[] = [];
    const has = new Set(this.cells.map((c) => `${c.x},${c.y},${c.z}`));
    /** how many more cells of the same fire lie that way */
    const run = (c: PortalCell, dx: number, dy: number, dz: number): number => { let n = 0; while (n < 24 && has.has(`${c.x + dx * (n + 1)},${c.y + dy * (n + 1)},${c.z + dz * (n + 1)}`)) n++; return n; };
    const T = 2 / 16; // the sheet is 4px thick, like vanilla's
    for (const c of this.cells) {
      const ax = c.axis === 'x', X = ax ? 1 : 0, Z = 1 - X;
      const l = run(c, -X, 0, -Z), w = l + 1 + run(c, X, 0, Z), d = run(c, 0, -1, 0), h = d + 1 + run(c, 0, 1, 0);
      for (const off of [-T, T]) {
        const base = pos.length / 3;
        if (ax) {
          const z = c.z + 0.5 + off;
          pos.push(c.x, c.y, z, c.x + 1, c.y, z, c.x + 1, c.y + 1, z, c.x, c.y + 1, z);
        } else {
          const x = c.x + 0.5 + off;
          pos.push(x, c.y, c.z, x, c.y, c.z + 1, x, c.y + 1, c.z + 1, x, c.y + 1, c.z);
        }
        for (const [i, k] of [[0, 0], [1, 0], [1, 1], [0, 1]]) mouth.push(l + i - w / 2, d + k, w / 2, h);
        idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aMouth', new THREE.Float32BufferAttribute(mouth, 4));
    g.setIndex(idx);
    g.computeBoundingSphere();
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.renderOrder = 3;
    this.scene.add(this.mesh);
  }

  /** Nearest portal cell to a point (for the hum and the compass), or null. */
  nearest(x: number, y: number, z: number): { cell: PortalCell; dist: number } | null {
    let best: PortalCell | null = null, bd = Infinity;
    for (const c of this.cells) {
      const d = (c.x + 0.5 - x) ** 2 + (c.y + 0.5 - y) ** 2 + (c.z + 0.5 - z) ** 2;
      if (d < bd) { bd = d; best = c; }
    }
    return best ? { cell: best, dist: Math.sqrt(bd) } : null;
  }
}

export const portalFX = new PortalFX();
