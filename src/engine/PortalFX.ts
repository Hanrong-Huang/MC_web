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

interface PortalWorldView {
  getChunk(cx: number, cz: number): { cx: number; cz: number; ready: boolean; data: Uint16Array; glowers: Set<number> } | undefined;
  getBlock(x: number, y: number, z: number): number;
}

/** One portal cell near the player. */
export interface PortalCell { x: number; y: number; z: number; axis: PortalAxis }

const VERT = /* glsl */ `
attribute vec4 aMouth; // across and up within the opening, in blocks; half its width; its height
varying vec4 vM;
#include <fog_pars_vertex>
void main() {
  vM = aMouth;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;

const FRAG = /* glsl */ `
uniform float uTime, uWay, uTide, uIll;
varying vec4 vM;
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
  float heat;
  float dark = 0.0;
  if (uWay < 0.0) {
    // from the rim to a mouth low in the middle: long tongues that all lean inward
    vec2 c = vec2(q.x, q.y - h * 0.42);
    vec2 e = c / vec2(w, h * 0.55);
    float r = length(e), a = atan(c.y, c.x);
    // (they wind a little as they go in, like water down a drain)
    float b = a + 1.1 / (r + 0.35) - t * 0.35;
    float n = fbm(vec2(cos(b), sin(b)) * 2.6 + vec2(0.0, r * 2.2 + t * 1.3));
    float ray = 0.5 + 0.5 * sin(b * 7.0 + n * 4.0);
    heat = 0.9 * smoothstep(0.32, 1.5, r + (n - 0.5) * 0.9 + (ray - 0.5) * 0.34 + (breath - 0.5) * 0.24 + uTide * 0.08);
    dark = 1.0 - smoothstep(0.05, 0.62, r + (n - 0.5) * 0.35);
  } else {
    // up from the floor, thinning toward the flue
    float y = q.y / h;
    float n = fbm(vec2(q.x * 2.1 + sin(q.y * 2.0 + t) * 0.15, q.y * 1.3 - t * 1.9));
    float edge = 1.0 - 0.35 * pow(abs(q.x) / w, 3.0);
    heat = clamp((1.12 - y * 0.92 + (n - 0.5) * 1.15 + (breath - 0.5) * 0.24 + uTide * 0.1) * edge, 0.0, 1.0);
    heat = 0.97 * smoothstep(0.14, 1.06, heat);
  }
  // five flat steps, coal to white heat
  float s = floor(heat * 5.0 + hash(floor(q * 16.0)) * 0.35);
  vec3 col = s < 1.0 ? vec3(0.10, 0.018, 0.012) : s < 2.0 ? vec3(0.36, 0.055, 0.02) : s < 3.0 ? vec3(0.78, 0.17, 0.03) : s < 4.0 ? vec3(1.0, 0.42, 0.07) : s < 5.0 ? vec3(1.0, 0.70, 0.22) : vec3(1.0, 0.90, 0.58);
  col = mix(col, vec3(0.025, 0.006, 0.008), dark * 0.85);
  // sparks going the way the fire goes
  vec2 g = floor(q * 16.0);
  vec2 way = uWay < 0.0 ? floor(normalize(vec2(q.x, q.y - h * 0.42) + 0.001) * t * 9.0) : vec2(0.0, -floor(t * 14.0));
  float tw = step(0.991, hash(g + way));
  col += tw * vec3(1.0, 0.72, 0.36);
  col *= 0.86 + 0.2 * breath;
  float alpha = uWay < 0.0 ? 0.97 : clamp(0.35 + heat * 0.75, 0.0, 0.97);
  if (heat < 0.06 && uWay > 0.0) discard;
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

  constructor() {
    this.mat = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 }, uWay: { value: -1 }, uTide: { value: 0.5 }, uIll: { value: 0 } }]),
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
  }

  /** Forget everything (dimension switch); the next update rescans. */
  reset(): void {
    this.sig = '';
    this.scanT = 0;
    this.cells = [];
    if (this.mesh) { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh = null; }
  }

  /** Force a rescan on the next frame (a portal was lit or broken). */
  dirty(): void { this.scanT = 0; }

  /** `way`: -1 the fire is drawn in and down (above), 1 it stands up (below). `tide` 0..1, `ill` 0 or 1. */
  update(dt: number, world: PortalWorldView, cx: number, cz: number, time: number, way = -1, tide = 0.5, ill = 0): void {
    const u = this.mat.uniforms;
    u.uTime.value = time % 3600; u.uWay.value = way; u.uTide.value = tide; u.uIll.value = ill;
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
