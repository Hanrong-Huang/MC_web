// Marks on the ground: a giant's footprints and a crane's pool of ink. One mesh
// of small flat squares that follow the ground, one draw call, gone when its
// time is over. The land under them is untouched.

import * as THREE from 'three';
import { B, def, isSolid, isWet } from '../engine/Blocks';
import { ENV, FOG_GLSL, SKY_GLSL } from '../engine/gfx/Env';
import { skyUniforms } from '../engine/gfx/Sky';
import type { World } from '../engine/World';

const VERT = /* glsl */ `
attribute vec4 aC;
attribute float aT;
uniform float uT;
varying vec4 vC;
${SKY_GLSL}
${FOG_GLSL}
void main() {
  float k = clamp((uT - aT) * 5.0, 0.0, 1.0);
  vC = vec4(aC.rgb, aC.a * k * (1.0 - envFog(position).a));
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
}
`;
const FRAG = /* glsl */ `
uniform float uK;
varying vec4 vC;
void main() {
  gl_FragColor = vec4(vC.rgb, vC.a * uK);
  if (gl_FragColor.a < 0.01) discard;
  #include <colorspace_fragment>
}
`;

/** earth, sand and snow take a print; what somebody laid doesn't */
const SOFT = new Set<number>([B.GRASS, B.DIRT, B.SAND, B.GRAVEL, B.SNOW_BLOCK, B.SNOW_GRASS, B.CLAY, B.STONE, B.MOSS_BLOCK, B.MYCELIUM]);

/** The height you stand at in a column near `y`, or null where nothing lies flat. */
export function groundAt(world: World, x: number, z: number, y: number, up = 5, down = 7, any = false): number | null {
  const bx = Math.floor(x), bz = Math.floor(z);
  for (let yy = Math.floor(y) + up; yy > y - down; yy--) {
    const id = world.getBlock(bx, yy, bz);
    if (isWet(id)) return null;
    if (isSolid(id)) return SOFT.has(id) || (any && def(id).opaque !== false) ? yy + 1 : null;
  }
  return null;
}

export class Decal {
  private pos: number[] = [];
  private col: number[] = [];
  private born: number[] = [];
  private mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> | null = null;
  /** seconds since it began, and how strong it is */
  t = 0;
  k = 1;

  /** A square of the ground, `s` wide, whose corner is at (x, z). */
  cell(x: number, y: number, z: number, s: number, r: number, g: number, b: number, a: number, born = 0): void {
    const h = y + 0.02;
    this.pos.push(x, h, z, x, h, z + s, x + s, h, z + s, x, h, z, x + s, h, z + s, x + s, h, z);
    for (let i = 0; i < 6; i++) { this.col.push(r, g, b, a); this.born.push(born); }
  }
  get cells(): number { return this.born.length / 6; }

  show(scene: THREE.Scene): void {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('aC', new THREE.Float32BufferAttribute(this.col, 4));
    g.setAttribute('aT', new THREE.Float32BufferAttribute(this.born, 1));
    g.computeBoundingSphere();
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { ...skyUniforms(), uFogP: ENV.uFogP, uMist: ENV.uMist, uT: { value: 0 }, uK: { value: 1 } },
      vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    }));
    this.mesh.renderOrder = 1;
    this.mesh.matrixAutoUpdate = false;
    scene.add(this.mesh);
    this.pos = []; this.col = [];
  }
  update(dt: number): void {
    this.t += dt;
    if (!this.mesh) return;
    this.mesh.material.uniforms.uT.value = this.t;
    this.mesh.material.uniforms.uK.value = this.k;
    this.mesh.visible = this.k > 0.01;
  }
  dispose(): void { this.mesh?.removeFromParent(); this.mesh?.geometry.dispose(); this.mesh?.material.dispose(); this.mesh = null; }
}

/** The sole of a boot as long as a cart and horse: 9 blocks, half-block squares.
 *  `yaw` is where its toe points; `left` mirrors it. */
export const SOLE = { long: 18, wide: 9 };
export function sole(i: number, j: number): 0 | 1 | 2 {
  // i counts from the toe, j across from the outer edge; 2 is a rib of the tread
  const u = j - (SOLE.wide - 1) / 2, w = i < 11 ? 4.4 * Math.sqrt(Math.max(0, 1 - ((i - 5.2) / 6) ** 2)) + 0.25 : i === 11 ? 0 : i < 13 ? 2.9 : 3.1 * Math.sqrt(Math.max(0, 1 - ((i - 13) / 5.6) ** 2)) + 0.2;
  const lean = i < 11 ? (5 - i) * -0.06 : -0.3;
  if (w <= 0 || Math.abs(u - lean) > w) return 0;
  return i % 3 === 1 && Math.abs(u - lean) < w - 1 ? 2 : 1;
}
/** Press one into the ground. Answers whether enough of the ground took it. */
export function print(d: Decal, world: World, x: number, y: number, z: number, yaw: number, left: boolean, born = 0): boolean {
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw), n0 = d.cells, done = new Set<string>(), rim = new Set<string>();
  for (let i = -1; i <= SOLE.long * 2; i++) for (let j = -1; j <= SOLE.wide * 2; j++) { // (twice as fine as the squares: no holes when turned)
    const s = sole(Math.floor(i / 2), left ? Math.floor(j / 2) : SOLE.wide - 1 - Math.floor(j / 2));
    if (!s) continue;
    const a = (SOLE.long / 2 - i / 2) * 0.5, c = (j / 2 - (SOLE.wide - 1) / 2) * 0.5, px = x + fx * a - fz * c, pz = z + fz * a + fx * c;
    const qx = Math.floor(px * 2) / 2, qz = Math.floor(pz * 2) / 2, k = `${qx},${qz}`;
    if (done.has(k)) continue;
    done.add(k);
    const h = groundAt(world, qx + 0.25, qz + 0.25, y);
    if (h === null) continue;
    // bare wet earth, darker where the tread bit
    if (s === 2) d.cell(qx, h, qz, 0.5, 0.03, 0.017, 0.008, 0.9, born); else d.cell(qx, h, qz, 0.5, 0.085, 0.05, 0.024, 0.86, born);
  }
  for (const k of done) { // and the edge it pushed up
    const [qx, qz] = k.split(',').map(Number);
    for (const [dx, dz] of [[0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]]) {
      const e = `${qx + dx},${qz + dz}`;
      if (done.has(e) || rim.has(e)) continue;
      rim.add(e);
      const h = groundAt(world, qx + dx + 0.25, qz + dz + 0.25, y);
      if (h !== null) d.cell(qx + dx, h, qz + dz, 0.5, 0.24, 0.16, 0.085, 0.6, born);
    }
  }
  return d.cells - n0 > 60;
}

/** A pool of ink, creeping out from where the crane stood. */
export function pool(d: Decal, world: World, x: number, y: number, z: number, r = 2.6): void {
  const seed = x * 13.7 + z * 7.3;
  for (let i = -14; i <= 14; i++) for (let j = -14; j <= 14; j++) {
    const px = Math.floor(x * 4 + i) / 4, pz = Math.floor(z * 4 + j) / 4, dx = px + 0.125 - x, dz = pz + 0.125 - z, u = Math.atan2(dz, dx), q = Math.hypot(dx, dz);
    const edge = r * (0.72 + 0.14 * Math.sin(u * 3 + seed) + 0.1 * Math.sin(u * 7 + seed * 2) + 0.06 * Math.sin(u * 13));
    if (q > edge) { if (q > edge + 0.9 || Math.sin(px * 37.1 + pz * 91.7) < 0.93) continue; } // (and a few drops round it)
    const h = groundAt(world, px + 0.125, pz + 0.125, y, 2, 3, true);
    if (h === null) continue;
    const shine = q < edge - 0.5 && Math.sin(px * 1.9 - pz * 2.6 + seed) > 0.9;
    d.cell(px, h, pz, 0.25, shine ? 0.16 : 0.008, shine ? 0.19 : 0.009, shine ? 0.25 : 0.016, q > edge - 0.3 ? 0.8 : 0.96, q * 0.5);
  }
}
