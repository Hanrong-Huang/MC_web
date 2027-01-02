// How much life a creature has left, over its head: only once it was hurt, and
// only for a while. Under it, in white, how near it is to losing its balance.
// One draw for all of them.

import * as THREE from 'three';
import { clamp01 } from '../../engine/ease';
import type { Actor } from './Actors';

const MAX = 16, SHOWN = 4;

export class Bars {
  private A = new Float32Array(MAX * 4);
  private B = new Float32Array(MAX * 4);
  private mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  /** the life a bar still shows: it runs after the real one */
  private seen = new WeakMap<Actor, number>();

  constructor(private scene: THREE.Scene) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    for (const [n, a] of [['iA', this.A], ['iB', this.B]] as const) { const b = new THREE.InstancedBufferAttribute(a, 4); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, b); }
    g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, vertexShader: /* glsl */ `
attribute vec4 iA; attribute vec4 iB;
varying vec2 vP; varying vec4 vB; varying float vW;
void main() {
  vP = position.xy; vB = iB; vW = iA.w;
  vec4 c = viewMatrix * vec4(iA.xyz, 1.0);
  // (never smaller on the screen than can be read, never larger than life)
  float s = clamp(-c.z * 0.055, 0.35, 1.1);
  c.xy += position.xy * vec2(iA.w * s, 0.14 * s);
  gl_Position = projectionMatrix * c;
}`, fragmentShader: /* glsl */ `
varying vec2 vP; varying vec4 vB; varying float vW;
void main() {
  float x = vP.x * 0.5 + 0.5, y = vP.y;
  vec2 e = vec2((1.0 - abs(vP.x)) * vW * 10.0, (1.0 - abs(y)));
  vec3 c = vec3(0.02, 0.012, 0.01);
  if (e.x > 0.55 && e.y > 0.22) {
    if (y > -0.35) { c = vec3(0.07, 0.03, 0.025); if (x < vB.y) c = vec3(0.9, 0.82, 0.62); if (x < vB.x) c = mix(vec3(0.62, 0.05, 0.03), vec3(0.95, 0.2, 0.08), smoothstep(-0.35, 0.8, y)); }
    else if (x < vB.z) c = vec3(0.85, 0.87, 0.92);
  }
  gl_FragColor = vec4(c, 0.92 * vB.w);
  #include <colorspace_fragment>
}` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 30; this.mesh.visible = false;
    scene.add(this.mesh);
  }

  update(list: readonly Actor[], dt: number): void {
    let n = 0;
    for (const a of list) {
      if (n >= MAX) break;
      if (a.kind.open || a.maxHp >= 120 || a.dead || a.sore > SHOWN || (a.hp >= a.maxHp && a.shaken <= 0)) continue;
      const k = a.hp / a.maxHp, was = this.seen.get(a) ?? 1, s = Math.max(k, was - dt * (a.sore > 0.25 ? 0.9 : 0));
      this.seen.set(a, s);
      const y = a.up > 0 ? a.pos.y + a.kind.box.h + 0.38 : a.pos.y - 0.38;
      this.A.set([a.group.position.x, y, a.group.position.z, 0.42 + Math.min(0.6, a.maxHp / 90)], n * 4);
      this.B.set([k, s, a.reeling > 0 ? 1 : a.shaken, clamp01((SHOWN - a.sore) * 2)], n * 4);
      n++;
    }
    const g = this.mesh.geometry;
    g.instanceCount = n; this.mesh.visible = n > 0;
    if (n) { g.attributes.iA.needsUpdate = true; g.attributes.iB.needsUpdate = true; }
  }
  dispose(): void { this.scene.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
