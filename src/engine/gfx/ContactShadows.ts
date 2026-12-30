// The soft dark spot under everything that stands on the ground, one instanced
// draw for all of them. With sun shadows off it is the only shadow a creature
// has; with them on it stays as a faint contact shade that grounds the feet.

import * as THREE from 'three';
import { ENV, FOG_GLSL, SKY_GLSL } from './Env';
import { skyUniforms } from './Sky';
import type { World } from '../World';

const MAX = 160;
const VERT = /* glsl */ `
attribute vec4 iPos; // centre, width
attribute float iA;
varying vec2 vC;
varying float vA;
${SKY_GLSL}
${FOG_GLSL}
void main() {
  vC = position.xy * 2.0;
  vec3 wp = iPos.xyz + vec3(position.x, 0.0, -position.y) * iPos.w;
  vA = iA * (1.0 - envFog(wp).a);
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}
`;
const FRAG = /* glsl */ `
varying vec2 vC;
varying float vA;
void main() {
  float r = 1.0 - min(length(vC), 1.0);
  gl_FragColor = vec4(0.0, 0.0, 0.01, vA * r * r * (3.0 - 2.0 * r));
}
`;

export class ContactShadows {
  private pos = new Float32Array(MAX * 4);
  private al = new Float32Array(MAX);
  private aPos: THREE.InstancedBufferAttribute;
  private aA: THREE.InstancedBufferAttribute;
  private geo = new THREE.InstancedBufferGeometry();
  private mesh: THREE.Mesh;
  private n = 0;

  constructor(scene: THREE.Scene) {
    const g = this.geo;
    g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.aPos = new THREE.InstancedBufferAttribute(this.pos, 4);
    this.aA = new THREE.InstancedBufferAttribute(this.al, 1);
    this.aPos.setUsage(THREE.DynamicDrawUsage);
    this.aA.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iPos', this.aPos);
    g.setAttribute('iA', this.aA);
    g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { ...skyUniforms(), uFogP: ENV.uFogP, uMist: ENV.uMist },
      vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    scene.add(this.mesh);
  }

  begin(): void { this.n = 0; }

  /** A shadow under a body of width `w` whose feet are at (x, y, z). */
  put(world: World, x: number, y: number, z: number, w: number, k: number): void {
    if (this.n >= MAX) return;
    const bx = Math.floor(x), bz = Math.floor(z);
    let by = Math.floor(y + 0.02), drop = 0;
    while (drop < 6 && !world.isSolidAt(bx, by - 1, bz)) { by--; drop++; }
    if (drop >= 6) return;
    // standing on a slab or a path: the feet themselves tell the height
    const h = Math.max(0, y - by), gy = h < 0.95 && drop === 0 ? y : by;
    const a = k * Math.max(0, 1 - (y - gy) / 6);
    if (a < 0.01) return;
    const i = this.n++, o = i * 4;
    this.pos[o] = x; this.pos[o + 1] = gy + 0.015 + (i % 7) * 0.0008; this.pos[o + 2] = z; this.pos[o + 3] = w * (1.75 + (y - gy) * 0.12);
    this.al[i] = a;
  }

  end(): void {
    this.geo.instanceCount = this.n;
    this.mesh.visible = this.n > 0;
    if (!this.n) return;
    this.aPos.clearUpdateRanges(); this.aPos.addUpdateRange(0, this.n * 4); this.aPos.needsUpdate = true;
    this.aA.clearUpdateRanges(); this.aA.addUpdateRange(0, this.n); this.aA.needsUpdate = true;
  }
}
