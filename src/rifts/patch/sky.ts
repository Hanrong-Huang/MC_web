// Stars cut out of paper, on threads: the sky over the street and over the table.

import * as THREE from 'three';
import { mulberry32 } from '../../engine/Noise';

export class NightSky {
  private mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private t = { value: 0 };
  constructor(private scene: THREE.Scene, n = 170) {
    const g = new THREE.InstancedBufferGeometry(), a = new Float32Array(n * 4), r = mulberry32(5);
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    for (let i = 0; i < n; i++) { const u = r() * 6.2832, v = Math.asin(r() * 1.8 - 0.9); a.set([Math.cos(u) * Math.cos(v), Math.sin(v), Math.sin(u) * Math.cos(v), r()], i * 4); }
    g.setAttribute('iA', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = n;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { uT: this.t }, transparent: true, depthWrite: false, vertexShader: /* glsl */ `
attribute vec4 iA; uniform float uT;
varying vec2 vP; varying float vB;
void main() {
  vP = position.xy; vB = 0.55 + 0.45 * sin(uT * (0.6 + iA.w) + iA.w * 40.0);
  vec4 v = viewMatrix * vec4(cameraPosition + iA.xyz * 150.0, 1.0);
  float a = sin(uT * 0.4 + iA.w * 60.0) * 0.4, c = cos(a), s = sin(a);
  v.xy += mat2(c, s, -s, c) * position.xy * (0.7 + 1.5 * iA.w * iA.w);
  gl_Position = projectionMatrix * v;
}`, fragmentShader: /* glsl */ `
varying vec2 vP; varying float vB;
void main() {
  float a = atan(vP.x, vP.y), r = length(vP), e = 0.42 + 0.5 * pow(abs(cos(a * 2.5)), 3.0);
  if (r > e) discard;
  gl_FragColor = vec4(mix(vec3(0.75, 0.62, 0.4), vec3(1.0, 0.95, 0.8), vB), 0.55 + 0.4 * vB);
  #include <colorspace_fragment>
}` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = -4;
    scene.add(this.mesh);
  }
  get time(): number { return this.t.value; }
  update(dt: number, _eye: THREE.Vector3): void { this.t.value += dt; }
  dispose(): void { this.scene.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
