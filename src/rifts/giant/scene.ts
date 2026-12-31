// What is in the air of the giant's room: the night behind the window and the
// rain running down it, the lamp, dust like snow, and the soft shadow under
// everybody. A handful of draws, all moved by shaders.

import * as THREE from 'three';
import { ENV } from '../../engine/gfx/Env';
import type { Run } from '../run/Run';
import { HALL, LAMP, NIGHT, WINDOW } from './light';
import { thing, U } from './set';
import { T, type Shape } from './room';

type Uniforms = Record<string, THREE.IUniform>;
const BLOBS = 24;

export class GiantScene {
  private root = new THREE.Group();
  private mats: THREE.Material[] = [];
  private blob: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private at = new Float32Array(BLOBS * 4);
  private flash = 0; private nextFlash = 14;
  private halo: THREE.Mesh[] = [];
  /** 1 it rains .. 0 the sky is clear */
  rain = 1;

  /** `night`: every lamp is packed away but for the paper moon in the corner (night/) */
  constructor(private run: Run, night = false) {
    this.window();
    this.lights(night);
    this.dust(run.host.renderer.phone ? 260 : 620);
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], 3)); g.setIndex([0, 2, 1, 0, 3, 2]);
    const a = new THREE.InstancedBufferAttribute(this.at, 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iAt', a); g.instanceCount = 0;
    this.blob = this.add(g, this.mat(/* glsl */ `
attribute vec4 iAt; varying vec2 vP; varying float vR;
void main() { vP = position.xz; vR = iAt.w < 0.0 ? 1.0 : 0.0; gl_Position = projectionMatrix * viewMatrix * vec4(iAt.xyz + position * abs(iAt.w), 1.0); }`, /* glsl */ `
varying vec2 vP; varying float vR;
void main() { float r = 1.0 - min(length(vP), 1.0);
  if (vR > 0.5) { float l = length(vP), e = smoothstep(1.0, 0.93, l) * smoothstep(0.74, 0.8, l); gl_FragColor = vec4(1.0, 0.86, 0.5, 0.75 * e); return; }
  gl_FragColor = vec4(0.0, 0.0, 0.02, 0.62 * r * r * (3.0 - 2.0 * r)); }`, { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 })) as typeof this.blob;
    this.blob.renderOrder = 1;
    run.scene.add(this.root);
  }

  private mat(vertexShader: string, fragmentShader: string, o: Partial<THREE.ShaderMaterialParameters> = {}): THREE.ShaderMaterial {
    const m = new THREE.ShaderMaterial({ uniforms: { ...(U as unknown as Uniforms), uAmbient: ENV.uAmbient }, vertexShader, fragmentShader, ...o });
    this.mats.push(m);
    return m;
  }
  private add(g: THREE.BufferGeometry, m: THREE.Material): THREE.Mesh { const o = new THREE.Mesh(g, m); o.frustumCulled = false; this.root.add(o); return o; }

  /** The night is over: the window stands open, no lamp burns. */
  morning(): void {
    this.rain = 0; this.pane.visible = false;
    for (const h of this.halo) h.visible = false;
    this.lamps.visible = false;
  }
  private pane!: THREE.Mesh;
  private lamps!: THREE.Mesh;

  private window(): void {
    const W = WINDOW, w = W.z1 - W.z0 + 4, h = W.y1 - W.y0 + 4, g = new THREE.PlaneGeometry(w, h);
    g.rotateY(-Math.PI / 2); g.translate(W.x + 0.6, (W.y0 + W.y1) / 2, (W.z0 + W.z1) / 2);
    this.pane = this.add(g, this.mat(/* glsl */ `
varying vec3 vP;
void main() { vP = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`, /* glsl */ `
varying vec3 vP;
uniform float uT; uniform float uRain; uniform float uFlash;
float h1(vec2 p) { return fract(sin(dot(p, vec2(12.98, 78.23))) * 43758.5); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), f.x), f.y); }
void main() {
  // drops on the pane bend what is behind them; now and then one runs
  vec2 q = vP.zy, c = floor(q / vec2(1.5, 2.0)), f = fract(q / vec2(1.5, 2.0)) - 0.5;
  float r0 = h1(c), slide = fract(uT * (0.1 + 0.25 * r0) + r0);
  vec2 d = f - vec2((h1(c + 7.0) - 0.5) * 0.6, 0.4 - slide * 0.8);
  float drop = smoothstep(0.17, 0.05, length(d * vec2(1.0, 0.75))) * step(0.35, r0) * uRain;
  float trail = smoothstep(0.05, 0.0, abs(d.x)) * step(0.0, d.y) * smoothstep(0.6, 0.0, d.y) * step(0.35, r0) * uRain;
  vec3 dir = normalize(vP - cameraPosition + vec3(0.0, d * (drop * 60.0)).xzy * vec3(0.0, 1.0, 1.0));
  dir = floor(dir * 160.0) / 160.0; // (as coarse as everything else)
  float up = dir.y;
  vec3 sky = mix(vec3(0.05, 0.075, 0.16), vec3(0.012, 0.02, 0.055), smoothstep(-0.1, 0.7, up));
  float cl = n2(dir.zy * vec2(5.0, 9.0) + vec2(uT * 0.02, 0.0)) * 0.6 + n2(dir.zy * vec2(11.0, 19.0) - vec2(uT * 0.03, 0.0)) * 0.4;
  float cover = mix(0.25, 1.0, uRain);
  sky += vec3(0.05, 0.065, 0.11) * smoothstep(0.35, 0.8, cl) * cover;
  float m = acos(clamp(dot(dir, uMoonDir()), -1.0, 1.0));
  float disc = smoothstep(0.085, 0.078, m);
  sky += vec3(0.75, 0.86, 1.0) * (disc * (0.9 - 0.25 * step(0.55, n2(dir.zy * 60.0))) * mix(1.0, 0.55 + 0.45 * smoothstep(0.7, 0.3, cl), uRain) + exp(-m * 7.0) * 0.42);
  sky += vec3(0.7, 0.8, 1.0) * step(0.9965, h1(floor(dir.zy * 90.0))) * (1.0 - uRain) * 0.8;
  float roof = -0.16 + 0.07 * step(0.5, fract(dir.z * 1.7)) + 0.05 * abs(fract(dir.z * 3.4) - 0.5) * 2.0;
  sky = mix(sky, vec3(0.012, 0.014, 0.03) + vec3(1.0, 0.62, 0.25) * 0.5 * step(0.93, h1(floor(dir.zy * 42.0))) * step(up, roof - 0.03), step(up, roof));
  sky += vec3(0.6, 0.7, 1.0) * uFlash * (0.4 + 0.6 * cl);
  sky += vec3(0.3, 0.42, 0.62) * (trail * 0.22 + drop * 0.12);
  gl_FragColor = vec4(sky, 1.0);
  #include <colorspace_fragment>
}`.replace('uMoonDir()', 'uMoonDir').replace('uniform float uT;', 'uniform vec3 uMoonDir; uniform float uT;')));
  }

  /** The lamp's shade and glow; the night light: a small paper moon. */
  private lights(night: boolean): void {
    const s = (form: Shape['form'], x: number, y: number, z: number, rx: number, h: number, c: number, glow: number, taper = 1): Shape => ({ form, x0: x - rx, y0: y - h / 2, z0: z - rx, x1: x + rx, y1: y + h / 2, z1: z + rx, t: T.PAPER, o: { c, glow }, n: 14, taper });
    const moon = s('ball', NIGHT[0] - 1.5, NIGHT[1], NIGHT[2] - 2, 2.6, 5.2, 0xffa070, 0.34);
    const m = thing(this.run.host.renderer, night ? [moon] : [
      s('drum', LAMP[0], LAMP[1] + 1, LAMP[2], 6.4, 7, 0xffb45e, 0.5, 0.62), s('drum', LAMP[0], LAMP[1] - 2.6, LAMP[2], 6.1, 0.2, 0xfff0c8, 1.2),
      moon, s('drum', HALL[0], HALL[1] + 4, HALL[2], 5, 5, 0xffc987, 0.7, 0.7),
    ]);
    this.root.add(this.lamps = m);
    for (const [x, y, z, r, c] of [[...LAMP, 26, 0xff9a40], [NIGHT[0] - 1.5, NIGHT[1], NIGHT[2] - 2, 13, 0xff7040], [...HALL, 20, 0xffa050]].slice(night ? 1 : 0, night ? 2 : 3) as number[][]) {
      const col = new THREE.Color(c), h = this.add(new THREE.PlaneGeometry(r, r), new THREE.ShaderMaterial({ uniforms: { uC: { value: col } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        vertexShader: 'varying vec2 vP; void main() { vP = uv * 2.0 - 1.0; vec4 c = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); c.xy += position.xy; gl_Position = projectionMatrix * c; }',
        fragmentShader: 'varying vec2 vP; uniform vec3 uC; void main() { float r = max(0.0, 1.0 - length(vP)); gl_FragColor = vec4(uC * r * r * 0.34, 1.0); }' }));
      this.mats.push(h.material as THREE.Material);
      h.position.set(x, y, z); h.frustumCulled = true;
      this.halo.push(h);
    }
  }

  /** Dust: it falls like snow, and shines where the moon or the lamp catches it. */
  private dust(n: number): void {
    const p = new Float32Array(n * 3);
    for (let i = 0; i < n * 3; i++) p[i] = Math.random();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    const o = new THREE.Points(g, this.mat(/* glsl */ `
uniform float uT; uniform vec3 uMoonDir; uniform vec3 uMoon; uniform vec3 uLampAt; uniform vec3 uLamp; varying vec3 vC;
void main() {
  // a box of air that goes along with you
  vec3 box = vec3(56.0, 34.0, 56.0), p = position * box;
  p.y -= uT * (0.5 + position.x * 0.7); p.x += sin(uT * 0.3 + position.z * 40.0) * 1.6; p.z += cos(uT * 0.23 + position.x * 50.0) * 1.6;
  p = cameraPosition + mod(p - cameraPosition, box) - box * 0.5;
  float t = (${WINDOW.x.toFixed(1)} - p.x) / uMoonDir.x; vec2 q = p.zy + uMoonDir.zy * t;
  float beam = step(${WINDOW.z0.toFixed(1)}, q.x) * step(q.x, ${WINDOW.z1.toFixed(1)}) * step(${WINDOW.y0.toFixed(1)}, q.y) * step(q.y, ${WINDOW.y1.toFixed(1)}) * step(p.z, 104.0) * step(p.x, 128.0);
  float warm = 1.0 / (1.0 + dot(p - uLampAt, p - uLampAt) * 0.004);
  vC = vec3(0.1, 0.12, 0.18) + uMoon * 0.77 * beam + uLamp * 0.44 * warm * step(p.z, 104.0);
  vec4 c = viewMatrix * vec4(p, 1.0);
  vC *= smoothstep(0.8, 3.0, -c.z) * smoothstep(30.0, 20.0, -c.z) * (0.5 + 0.5 * position.y);
  gl_Position = projectionMatrix * c;
  gl_PointSize = clamp(projectionMatrix[1][1] * 19.0 * (0.6 + position.z) / -c.z, 1.0, 5.0);
}`, /* glsl */ `
varying vec3 vC;
void main() { gl_FragColor = vec4(vC, 1.0);
  #include <colorspace_fragment>
}`, { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    o.frustumCulled = false;
    this.root.add(o);
  }

  /** Soft shadows under the player and the creatures. */
  private shadows(): void {
    const run = this.run, w = run.world, a = this.at, p = run.player;
    let n = 0;
    const put = (x: number, y: number, z: number, r: number): void => {
      if (n >= BLOBS) return;
      let by = Math.floor(y + 0.05), k = 0;
      const bx = Math.floor(x), bz = Math.floor(z);
      while (k < 9 && !w.isSolidAt(bx, by - 1, bz)) { by--; k++; }
      if (k >= 9) return;
      a[n * 4] = x; a[n * 4 + 1] = by + 0.05 + n * 0.0015; a[n * 4 + 2] = z; a[n * 4 + 3] = r * Math.max(0.35, 1 - (y - by) * 0.07);
      n++;
    };
    if (run.view.away && !p.dead) { put(p.pos.x, p.pos.y, p.pos.z, 0.2 + p.box.w * 0.95); if (run.view.shot?.kind === 'top' && n) { put(p.pos.x, p.pos.y, p.pos.z, 0.42 + p.box.w * 0.75); a[(n - 1) * 4 + 3] *= -1; } } // (and, from above, a ring to find yourself by)
    for (const o of run.actors.list) if (!o.dead && !o.kind.flies) put(o.pos.x, o.pos.y, o.pos.z, o.kind.box.w * 0.95);
    for (const s of this.extra) put(s.x, s.y, s.z, s.r);
    this.blob.geometry.instanceCount = n;
    this.blob.visible = n > 0;
    if (n) this.blob.geometry.attributes.iAt.needsUpdate = true;
  }
  /** others that throw one (the cat) */
  readonly extra: { x: number; y: number; z: number; r: number }[] = [];

  update(dt: number): void {
    U.uT.value = (U.uT.value + dt) % 3600;
    U.uRain.value = this.rain;
    // far lightning, rarely
    if ((this.nextFlash -= dt) <= 0) { this.nextFlash = 16 + Math.random() * 26; if (this.rain > 0.5) this.flash = 1; }
    this.flash = Math.max(0, this.flash - dt * 1.7);
    U.uFlash.value = this.flash > 0 ? this.flash * (0.55 + 0.45 * Math.sin(this.flash * 26)) : 0;
    this.shadows();
  }

  dispose(): void {
    this.run.scene.remove(this.root);
    this.root.traverse((o) => { (o as THREE.Mesh).geometry?.dispose(); });
    for (const m of this.mats) m.dispose();
  }
}
