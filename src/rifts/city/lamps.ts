// The lamps of the courtyard and of the walk to it. They are not blocks, so
// that they can go out one by one, gutter when the ray passes and all come up
// again at the end without the land being lit anew: two draws, a brightness each.

import * as THREE from 'three';
import { ENV, FOG_GLSL, SKY_GLSL } from '../../engine/gfx/Env';
import { damp } from '../../engine/ease';
import type { Run } from '../run/Run';
import { LAMP_FRAG, instanced, lampGeometry } from './scene';

export interface Lamp { x: number; y: number; z: number; up: 1 | -1; /** hangs along the walk, or stands in the court */ post: boolean; /** brightness wanted, and now */ want: number; on: number }

export class Lamps {
  readonly all: Lamp[] = [];
  private on: THREE.InstancedBufferAttribute;
  private root = new THREE.Group();
  private mats: THREE.Material[] = [];
  private geos: THREE.BufferGeometry[] = [];
  private time = { value: 0 };

  constructor(run: Run) {
    for (const post of [false, true]) for (const s of run.map.all(post ? 'post' : 'walk')) this.all.push({ x: s.x, y: s.y, z: s.z, up: (s.yaw ?? 1) > 0 ? 1 : -1, post, want: 1, on: 1 });
    const n = this.all.length, at = new Float32Array(n * 4), foot = new Float32Array(n * 4), a = new Float32Array(n);
    this.all.forEach((l, i) => { at.set([l.x, l.y + (l.post ? 0.5 : 0.95) * l.up, l.z, l.up], i * 4); foot.set([l.x, l.y - (l.post ? 2.95 : 2.93) * l.up, l.z, l.up], i * 4); a[i] = 1; });
    const g = instanced(lampGeometry(), n, { iAt: [at, 4] });
    this.on = new THREE.InstancedBufferAttribute(a, 1);
    this.on.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iOn', this.on);
    this.add(g, /* glsl */ `
attribute vec4 iAt; attribute float iOn;
uniform float uT;
varying vec3 vCol; varying float vH; varying float vRib; varying vec4 vFog;
${SKY_GLSL}
${FOG_GLSL}
void main() {
  vec3 wp = iAt.xyz + position * vec3(1.05, 1.05 * iAt.w, 1.05);
  float ph = iAt.x * 3.1 + iAt.z, k = iOn * (0.92 + 0.08 * sin(uT * 7.0 + ph) * sin(uT * 3.1 + ph * 2.0));
  vCol = mix(vec3(0.1, 0.05, 0.05), vec3(1.35, 0.5, 0.14), k) + vec3(0.5, 0.35, 0.2) * max(k - 1.0, 0.0); vH = position.y; vRib = position.y * 7.0; vFog = envFog(wp);
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`, LAMP_FRAG, { side: THREE.DoubleSide });
    // the light each throws on its street
    const p = instanced(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), n, { iAt: [foot, 4] });
    p.setAttribute('iOn', this.on);
    this.add(p, /* glsl */ `
attribute vec4 iAt; attribute float iOn;
varying vec2 vP; varying float vK; varying vec4 vFog;
${SKY_GLSL}
${FOG_GLSL}
void main() {
  vec3 wp = iAt.xyz + position * 11.0;
  vP = position.xz * 2.0; vK = iOn; vFog = envFog(wp);
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`, /* glsl */ `
varying vec2 vP; varying float vK; varying vec4 vFog;
void main() {
  float r = length(vP), k = max(1.0 - r, 0.0);
  gl_FragColor = vec4(vec3(0.34, 0.15, 0.05) * k * k * (0.4 + 0.6 * k) * vK * (1.0 - vFog.a), 1.0);
  #include <colorspace_fragment>
}`, { side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }, 1);
    run.scene.add(this.root);
  }

  private add(g: THREE.BufferGeometry, vertexShader: string, fragmentShader: string, o: Partial<THREE.ShaderMaterialParameters>, order = 0): void {
    const m = new THREE.ShaderMaterial({ uniforms: { ...(ENV as unknown as Record<string, THREE.IUniform>), uT: this.time }, vertexShader, fragmentShader, ...o }), q = new THREE.Mesh(g, m);
    q.renderOrder = order;
    q.frustumCulled = false;
    this.mats.push(m); this.geos.push(g);
    this.root.add(q);
  }

  /** `z` is where the player is: from afar none of this is drawn. */
  update(dt: number, z: number): void {
    this.root.visible = z < -170;
    if (!this.root.visible) return;
    this.time.value += dt;
    let moved = false;
    for (let i = 0; i < this.all.length; i++) {
      const l = this.all[i];
      if (Math.abs(l.on - l.want) < 0.004) continue;
      l.on = damp(l.on, l.want, l.want > l.on ? 5 : 7, dt);
      this.on.setX(i, l.on);
      moved = true;
    }
    if (moved) this.on.needsUpdate = true;
  }
  dispose(run: Run): void { run.scene.remove(this.root); for (const m of this.mats) m.dispose(); for (const g of this.geos) g.dispose(); }
}
