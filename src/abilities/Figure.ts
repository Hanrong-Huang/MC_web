// Where Rewind would put you: yourself of a few seconds ago, standing there as a
// thin screen of brass dots. It is opaque where it is drawn, so it costs next to
// nothing, and it is gone when you are close or when the way back rests.

import * as THREE from 'three';
import { ENV, FOG_GLSL, SKY_GLSL } from '../engine/gfx/Env';
import { skyUniforms } from '../engine/gfx/Sky';
import { damp } from '../engine/ease';

/** x, y, z of the middle, width, height, depth (blocks) */
const PARTS: [number, number, number, number, number, number][] = [
  [0, 1.55, 0, 0.44, 0.44, 0.44], [0, 1.02, 0, 0.46, 0.64, 0.24],
  [-0.12, 0.35, 0, 0.21, 0.7, 0.22], [0.12, 0.35, 0, 0.21, 0.7, 0.22],
  [-0.34, 1.02, 0, 0.18, 0.64, 0.2], [0.34, 1.02, 0, 0.18, 0.64, 0.2],
];
const VERT = /* glsl */ `
varying vec3 vN; varying vec3 vP; varying vec4 vFog;
${SKY_GLSL}${FOG_GLSL}
void main() {
  vN = normalize(mat3(modelMatrix) * normal); vP = position;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vFog = envFog(wp.xyz);
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
const FRAG = /* glsl */ `
varying vec3 vN; varying vec3 vP; varying vec4 vFog;
uniform float uK; uniform float uTime; uniform float uFar;
void main() {
  // one dot in every few, on a grid that stays put on the picture; bands run down it slowly
  vec2 g = mod(floor(gl_FragCoord.xy / 2.0), 4.0);
  float bay = mod(g.x * 2.0 + g.y * 3.0 + floor(g.y / 2.0) * 5.0, 8.0) / 8.0;
  float band = 0.5 + 0.5 * sin(floor(vP.y * 16.0) * 0.55 + uTime * 2.4);
  // brass dots for the night, dark ones between them for bright ground; closer together far off, where few are left
  float gold = 0.2 + 0.14 * band + 0.1 * uFar;
  if (bay >= uK * (gold + 0.2 + 0.2 * uFar)) discard;
  vec3 c = bay < uK * gold ? vec3(0.42, 0.29, 0.13) * (0.55 + 0.45 * max(0.0, vN.y * 0.6 + vN.x * 0.25 + 0.4)) : vec3(0.055, 0.032, 0.014);
  gl_FragColor = vec4(mix(c, vFog.rgb, vFog.a), 1.0);
  #include <colorspace_fragment>
}`;

export class Figure {
  private mesh: THREE.Mesh;
  private u = { ...skyUniforms(), uK: { value: 0 }, uTime: { value: 0 }, uFar: { value: 0 }, uFogP: ENV.uFogP, uMist: ENV.uMist };
  private k = 0;
  private at = { x: 0, y: 0, z: 0, yaw: 0 };

  constructor(scene: THREE.Scene) {
    const pos: number[] = [], nor: number[] = [], idx: number[] = [];
    for (const [x, y, z, w, h, d] of PARTS) {
      const b = new THREE.BoxGeometry(w, h, d), n = pos.length / 3, p = b.getAttribute('position'), q = b.getAttribute('normal');
      for (let i = 0; i < p.count; i++) { pos.push(p.getX(i) + x, p.getY(i) + y, p.getZ(i) + z); nor.push(q.getX(i), q.getY(i), q.getZ(i)); }
      for (let i = 0; i < b.index!.count; i++) idx.push(b.index!.getX(i) + n);
      b.dispose();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: VERT, fragmentShader: FRAG }));
    this.mesh.visible = false; this.mesh.frustumCulled = false;
    scene.add(this.mesh);
  }

  /** `to`: where it stands, or null when there is nothing to show; `far`: how far that is from you. */
  update(dt: number, to: { x: number; y: number; z: number; yaw: number } | null, far: number): void {
    const want = to ? Math.max(0, Math.min(1, (far - 1.8) / 1.6)) : 0;
    if (to) {
      const a = this.at, jump = this.k < 0.02 || Math.abs(a.x - to.x) + Math.abs(a.y - to.y) + Math.abs(a.z - to.z) > 5;
      if (jump) { a.x = to.x; a.y = to.y; a.z = to.z; a.yaw = to.yaw; }
      a.x = damp(a.x, to.x, 12, dt); a.y = damp(a.y, to.y, 12, dt); a.z = damp(a.z, to.z, 12, dt);
      a.yaw += Math.atan2(Math.sin(to.yaw - a.yaw), Math.cos(to.yaw - a.yaw)) * Math.min(1, dt * 8);
    }
    this.k = damp(this.k, want, want ? 5 : 11, dt);
    const m = this.mesh;
    m.visible = this.k > 0.03;
    if (!m.visible) return;
    this.u.uK.value = this.k; this.u.uFar.value = Math.max(0, Math.min(1, (far - 5) / 9)); this.u.uTime.value += dt;
    m.position.set(this.at.x, this.at.y, this.at.z); m.rotation.y = this.at.yaw;
  }
  dispose(): void { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}
