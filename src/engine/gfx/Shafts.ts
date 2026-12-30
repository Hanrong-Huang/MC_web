// Beams of light: slanting through the water when the eye is under it, and
// falling through gaps into dim places (forest floors, cave mouths). A handful
// of soft additive cards standing on a grid in the world, so they stay put
// while the camera moves through them.

import * as THREE from 'three';
import { ENV } from './Env';

const N = 26;
const VERT = /* glsl */ `
attribute vec4 iPos;  // top of the beam, width
attribute vec4 iPar;  // length, phase, strength, 0
uniform vec3 uKeyDir;
uniform float uTime;
varying vec2 vU;
varying float vA;
void main() {
  // the beam runs away from the light; the card turns about it to face the eye
  vec3 dir = normalize(vec3(-uKeyDir.x * 0.6, -max(uKeyDir.y, 0.45), -uKeyDir.z * 0.6));
  float v = position.y + 0.5; // 0 at the bottom
  vec3 c = iPos.xyz + dir * iPar.x * (1.0 - v);
  vec3 side = normalize(cross(dir, c - cameraPosition));
  vec3 wp = c + side * position.x * iPos.w * (1.45 - 0.45 * v);
  vU = vec2(position.x * 2.0, v);
  float d = distance(cameraPosition, wp);
  float breathe = 0.55 + 0.45 * sin(uTime * (0.5 + fract(iPar.y) * 0.5) + iPar.y * 6.0);
  vA = iPar.z * breathe * smoothstep(0.6, 4.0, d) * (1.0 - smoothstep(16.0, 26.0, d));
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}
`;
const FRAG = /* glsl */ `
uniform vec3 uCol;
varying vec2 vU;
varying float vA;
void main() {
  float x = 1.0 - abs(vU.x);
  float a = x * x * (3.0 - 2.0 * x) * smoothstep(0.0, 0.7, vU.y) * smoothstep(1.0, 0.55, vU.y) * vA;
  gl_FragColor = vec4(uCol, 1.0);
  #include <colorspace_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * a, 0.0);
}
`;

export class Shafts {
  private pos = new Float32Array(N * 4);
  private par = new Float32Array(N * 4);
  private aPos: THREE.InstancedBufferAttribute;
  private aPar: THREE.InstancedBufferAttribute;
  private geo = new THREE.InstancedBufferGeometry();
  private mat: THREE.ShaderMaterial;
  private mesh: THREE.Mesh;
  private key = '';
  /** eased 0..1 */
  private on = 0;

  constructor(scene: THREE.Scene) {
    const g = this.geo;
    g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.aPos = new THREE.InstancedBufferAttribute(this.pos, 4);
    this.aPar = new THREE.InstancedBufferAttribute(this.par, 4);
    g.setAttribute('iPos', this.aPos);
    g.setAttribute('iPar', this.aPar);
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uKeyDir: ENV.uKeyDir, uTime: { value: 0 }, uCol: { value: new THREE.Color() } },
      vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    });
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 7;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  /** `top` = height of the water surface above the eye (NaN when not under water). */
  update(dt: number, time: number, eye: THREE.Vector3, top: number, strength: number, hdr: boolean): void {
    const want = Number.isNaN(top) ? 0 : strength;
    this.on += (want - this.on) * Math.min(1, dt * 2.5);
    this.mesh.visible = this.on > 0.02 && !Number.isNaN(top);
    if (!this.mesh.visible) return;
    this.mat.uniforms.uTime.value = time;
    const k = ENV.uKeyCol.value;
    (this.mat.uniforms.uCol.value as THREE.Color).setRGB(0.16 * k.r + 0.01, 0.34 * k.g + 0.015, 0.4 * k.b + 0.02).multiplyScalar(this.on * (hdr ? 1 : 0.4));
    // one beam per 6-block cell of a 5x5 grid round the eye
    const gx = Math.floor(eye.x / 6), gz = Math.floor(eye.z / 6), key = `${gx},${gz},${Math.round(top)}`;
    if (key === this.key) return;
    this.key = key;
    let n = 0;
    for (let z = -2; z <= 2; z++) {
      for (let x = -2; x <= 2; x++) {
        const cx = gx + x, cz = gz + z;
        const h = Math.abs(Math.sin(cx * 127.1 + cz * 311.7) * 43758.5453) % 1, h2 = (h * 17.13) % 1;
        const o = n++ * 4;
        this.pos[o] = (cx + 0.15 + h * 0.7) * 6; this.pos[o + 1] = top; this.pos[o + 2] = (cz + 0.15 + h2 * 0.7) * 6; this.pos[o + 3] = 0.8 + h2 * 2.6;
        this.par[o] = 9 + h * 9; this.par[o + 1] = h * 9; this.par[o + 2] = 0.35 + 0.65 * h2; this.par[o + 3] = 0;
      }
    }
    this.geo.instanceCount = n;
    this.aPos.needsUpdate = true;
    this.aPar.needsUpdate = true;
  }
}
