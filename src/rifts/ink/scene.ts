// Behind and around the picture: hills in washes (flat strips, near ones drawn
// first, each fading into bare paper at its foot), a red sun, streams that run
// up, the river, the ferry boat, and the rain of ink that follows you over the
// clouds. All of it is a handful of draws; what moves is moved by shaders.

import * as THREE from 'three';
import { damp } from '../../engine/ease';
import { mulberry32 } from '../../engine/Noise';
import type { Run } from '../run/Run';
import { INK_GLSL, INK_U } from './wash';
import { LEN, sheet, wx, bx, X0, type Piece } from './scroll';
import { Brush, ON, strokeMaterial, type Strokes, S } from './strokes';
import { drawBoat, drawCloudBoat, drawGrows, drawLand, drawPieces } from './draw';

/** the hills: how far behind, how high their tops stand over the eye, how wild, how dark, how much they follow the eye up */
const HILLS: [number, number, number, number, number][] = [
  [-13, -5.5, 5, 0.6, 0.45], [-34, -5, 13, 0.5, 0.68], [-75, -3, 27, 0.36, 0.86], [-150, 2, 50, 0.24, 0.95],
];
type Uniforms = Record<string, THREE.IUniform>;

function noise(seed: number): (x: number) => number {
  const r = mulberry32(seed), g = Array.from({ length: 256 }, () => r());
  return (x) => { const i = Math.floor(x), f = x - i, t = f * f * (3 - 2 * f); return g[i & 255] * (1 - t) + g[(i + 1) & 255] * t; };
}

export class InkScene {
  readonly root = new THREE.Group();
  readonly strokes: Strokes;
  /** what you ride on: a drawing, and what it becomes */
  readonly boats: Record<string, { at: THREE.Group; lines: Strokes; body: THREE.Group }> = {};
  private hills: { m: THREE.Mesh; follow: number; base: number }[] = [];
  private sun: THREE.Mesh;
  private flows: THREE.InstancedMesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private flowAt = new Map<number, number>();
  private rain: THREE.Mesh;
  private veil: THREE.Mesh;
  private mats: THREE.Material[] = [];
  private colour = 0;
  private uRain = { value: new THREE.Vector4() };
  /** painted on the other side too, for when the picture has depth */
  private far = new THREE.Group();

  constructor(private run: Run, seed = 77) {
    run.scene.add(this.root);
    const b = new Brush(seed);
    drawLand(b); drawPieces(b); drawGrows(b);
    for (const [u0, u1, y] of sheet().spots.water ?? []) for (let i = 0; i < (u1 - u0) * 2.4; i++) { const x = bx(u0 + b.rnd() * (u1 - u0)), q = b.rnd(); b.line(x + 1 + q, y - q * 2.2, x - 1 - q, y - q * 2.2, 0.09 + q * 0.05, { z: 6.4 + b.rnd() * 5, kind: S.WAVE, bend: 0.1 + q * 0.16, pigment: 0x3f8fb0, dark: 0.75 - q * 0.4 }); }
    this.strokes = b.make();
    this.root.add(this.strokes.root);

    for (let i = 0; i < HILLS.length; i++) for (const side of [1, -1]) {
      const [z, base, wild, dark, follow] = HILLS[i], m = this.range(i, wild, dark, side);
      m.position.z = side > 0 ? z : 17 - z; m.renderOrder = -10 + i;
      this.hills.push({ m, follow, base });
      (side > 0 ? this.root : this.far).add(m);
    }
    this.far.visible = false;
    this.root.add(this.far);
    this.sun = this.disc();
    for (const [name, draw, body] of [['ferry', drawBoat, this.planks()], ['reeds', drawBoat, this.planks()], ['river', drawBoat, this.planks()], ['cloud', drawCloudBoat, this.puffs()]] as const) {
      const b = new Brush(5), at = new THREE.Group(); draw(b);
      const lines = b.make(true);
      body.visible = false; at.add(lines.root, body); this.root.add(at);
      this.boats[name] = { at, lines, body };
    }
    this.flows = this.streams();
    [this.rain, this.veil] = this.downpour();
  }

  private shader(vertexShader: string, fragmentShader: string, o: Partial<THREE.ShaderMaterialParameters> = {}, own: Uniforms = {}): THREE.ShaderMaterial {
    const m = new THREE.ShaderMaterial({ uniforms: { ...INK_U, ...own }, vertexShader, fragmentShader, ...o });
    this.mats.push(m);
    return m;
  }

  /** One range of hills: its ridge, and paper below it. */
  private range(i: number, wild: number, dark: number, side: number): THREE.Mesh {
    const a = noise(31 + i * 7 + side), b = noise(57 + i * 5 + side), n = 976, x0 = -190, x1 = X0 + 190, pos: number[] = [], idx: number[] = [], w = [13, 12, 19, 31][i];
    for (let k = 0; k <= n; k++) {
      const x = x0 + (x1 - x0) * k / n;
      // steep pillars with flat shoulders, as such hills are painted
      const p = a(x / w), t = Math.max(0, Math.min(1, (p - 0.4) / 0.34)), q = t * t * (3 - 2 * t), h = wild * (0.22 * p + q * (0.45 + 0.75 * b(x / (w * 1.7) + 9))) + wild * 0.13 * b(x / (w * 0.27)) + wild * 0.045 * b(x / (w * 0.09) + 40);
      for (const d of [0, 1.2 + i, (9 + i * 9), 220]) pos.push(x, h - d, d);
      if (k) for (let c = 0; c < 3; c++) { const o = (k - 1) * 4 + c; idx.push(o, o + 1, o + 4, o + 4, o + 1, o + 5); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    const far = i / (HILLS.length - 1), m = new THREE.Mesh(g, this.shader(/* glsl */ `
varying vec3 vP;
void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position.xy, 0.0, 1.0); }`, /* glsl */ `
varying vec3 vP;
uniform vec4 uK; // darkness, how deep the mist begins, scale, 0 near .. 1 far
${INK_GLSL}
void main() {
  float d = vP.z, s = uK.z;
  // dry vertical strokes down the rock face
  float q = vP.x + sin(vP.x * 0.13 / s) * 4.0 * s, dry = sin(q * 1.3 / s + vP.y * 0.5 / s + sin(vP.y * 0.5 / s + q * 0.2) * 1.9) * sin(q * 0.61 / s - vP.y * 0.23 / s);
  float n = sin(vP.x * 0.23 / s + sin(vP.y * 0.31 / s)) * 0.5 + 0.5;
  float ink = (1.0 - smoothstep(0.0, uK.y * (0.55 + 0.6 * n), d)) * (0.8 + 0.2 * dry * smoothstep(0.0, 2.0 * s, d)) + 0.55 * (1.0 - smoothstep(0.0, 0.5 * s, d));
  float col = uInk.z * (1.0 - 0.45 * uK.w);
  vec3 tone = mix(vec3(0.16, 0.18, 0.21), mix(vec3(0.05, 0.22, 0.34), vec3(0.10, 0.36, 0.27), smoothstep(0.1, 0.75, d / uK.y + 0.2 * dry)), col);
  tone = mix(tone, SILK * 2.6 + 0.05, uInkBack);
  gl_FragColor = vec4(mix(PAPER, tone, clamp(ink * uK.x * (1.0 + 0.35 * col), 0.0, 1.0)), 1.0);
  #include <colorspace_fragment>
}`, { side: THREE.DoubleSide }, { uK: { value: new THREE.Vector4(dark, 8 + i * 9, 1 + i * 1.6, far) } }));
    m.frustumCulled = false;
    return m;
  }

  private disc(): THREE.Mesh {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.shader(/* glsl */ `
varying vec2 vP;
void main() { vP = position.xy * 2.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`, /* glsl */ `
varying vec2 vP;
${INK_GLSL}
void main() {
  float r = length(vP), n = inkGrain(vP * 2.3);
  float a = (1.0 - smoothstep(0.93, 0.97, r + n * 0.02)) * (0.8 + 0.12 * n) * smoothstep(-1.0, 0.2, vP.y + 0.3 * n + 0.3);
  if (a < 0.01) discard;
  gl_FragColor = vec4(vec3(0.62, 0.075, 0.03), a * mix(0.55 + 0.4 * uInk.z, 0.34, uInkBack)); // (it only just shows through)
  #include <colorspace_fragment>
}`, { transparent: true, depthWrite: false }));
    m.scale.setScalar(46); m.frustumCulled = false; m.renderOrder = -5;
    this.root.add(m);
    return m;
  }

  /** The boat once it has its colour. */
  private planks(): THREE.Group {
    const g = new THREE.Group(), add = (w: number, h: number, d: number, x: number, y: number, z: number, c: number, rz = 0): void => {
      const m = new THREE.MeshLambertMaterial({ color: c }); this.mats.push(m);
      const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.rotation.z = rz; g.add(o);
    };
    add(5.8, 0.5, 2.3, 0, -0.27, 0, 0xb27a40); add(5.8, 0.42, 0.16, 0, 0.12, -1.1, 0x8f5a2e); add(5.8, 0.2, 0.18, 0, -0.03, 1.15, 0x9c6334);
    add(1.1, 0.34, 1.9, 3.2, 0.12, 0, 0xa26b38, 0.5); add(1.1, 0.34, 1.9, -3.2, 0.12, 0, 0xa26b38, -0.5);
    add(0.1, 1.5, 0.1, 2.9, 0.8, -0.9, 0x6d4527); add(0.1, 1.5, 0.1, 1.2, 0.8, -0.9, 0x6d4527); add(2.1, 0.12, 1.2, 2.05, 1.62, -0.6, 0xcaa15a);
    add(0.1, 2.4, 0.1, -2.9, 1.1, -0.6, 0x6d4527); add(0.4, 0.5, 0.4, -3.3, 1.75, -0.6, 0xe0562c);
    return g;
  }
  /** ... and the cloud that is one: a few round heaps, lit from above. */
  private puffs(): THREE.Group {
    const g = new THREE.Group(), geo = new THREE.SphereGeometry(1, 12, 8), m = this.shader(/* glsl */ `
varying float vY;
void main() { vY = normal.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`, /* glsl */ `
varying float vY;
void main() { gl_FragColor = vec4(mix(vec3(0.42, 0.62, 0.72), vec3(0.93, 0.92, 0.84), smoothstep(-0.7, 0.6, vY)), 1.0);
  #include <colorspace_fragment>
}`);
    for (const [x, y, z, w, h] of [[0, -0.62, 0, 3.1, 0.62], [2.5, -0.55, 0.2, 1.3, 0.55], [-2.6, -0.55, -0.1, 1.3, 0.55], [1.2, -0.95, 0.4, 1.5, 0.6], [-1.2, -1, 0.3, 1.6, 0.6], [0.2, -0.4, -0.9, 2, 0.5]]) { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.scale.set(w, h, 1.15); g.add(o); }
    return g;
  }
  setBoat(name: string, real: boolean): void { const b = this.boats[name]; b.body.visible = real; b.lines.set(0, real ? ON.YES : ON.LINE); }

  /** Water that runs upwards, one sheet for each stream. */
  private streams(): THREE.InstancedMesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
    const l = sheet().pieces.filter((p) => p.kind === 'flow'), g = new THREE.PlaneGeometry(1, 1);
    const m = new THREE.InstancedMesh(g as THREE.BufferGeometry, this.shader(/* glsl */ `
varying vec2 vP; varying vec2 vU; varying float vOn;
void main() { vec4 w = instanceMatrix * vec4(position, 1.0); vP = w.xy; vU = position.xy + 0.5; vOn = instanceMatrix[2][2]; gl_Position = projectionMatrix * viewMatrix * w; }`, /* glsl */ `
varying vec2 vP; varying vec2 vU; varying float vOn;
${INK_GLSL}
void main() {
  float w = sin(vP.x * 5.0 + sin(vP.y * 1.1 - uInk.y * 7.0) * 0.9) * 0.5 + 0.5, f = sin(vP.x * 11.0 + vP.y * 1.7 - uInk.y * 11.0) * 0.5 + 0.5;
  float edge = smoothstep(0.0, 0.14, min(vU.x, 1.0 - vU.x)) * smoothstep(0.0, 0.05, 1.0 - vU.y);
  float a = (0.42 + 0.3 * w) * edge * vOn;
  if (a < 0.01) discard;
  gl_FragColor = vec4(mix(vec3(0.06, 0.32, 0.5), vec3(0.75, 0.9, 0.92), smoothstep(0.75, 1.0, f) * 0.8 + 0.25 * w), a);
  #include <colorspace_fragment>
}`, { transparent: true, depthWrite: false }), Math.max(1, l.length));
    l.forEach((p, i) => { this.flowAt.set(p.id, i); this.stream(m, i, p, 0); });
    m.frustumCulled = false; m.renderOrder = 2;
    this.root.add(m);
    return m;
  }
  private stream(m: THREE.InstancedMesh, i: number, p: Piece, on: number): void {
    const h = p.y1 - p.y0 + 0.4;
    M.makeScale(p.u1 - p.u0 + 1, h, Math.max(0.001, on)); M.setPosition((bx(p.u1) + bx(p.u0) + 1) / 2, p.y0 + h / 2, 9.2);
    m.setMatrixAt(i, M); m.instanceMatrix.needsUpdate = true;
  }
  setFlow(p: Piece, on: number): void { const i = this.flowAt.get(p.id); if (i !== undefined) this.stream(this.flows, i, p, on); }

  /** Ink rain: long streaks, and the dark behind them. */
  private downpour(): [THREE.Mesh, THREE.Mesh] {
    const n = 150, g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1), r = mulberry32(9), a = new Float32Array(n * 4);
    g.index = q.index; g.setAttribute('position', q.attributes.position);
    for (let i = 0; i < n * 4; i++) a[i] = r();
    g.setAttribute('aR', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = n;
    const own = { uRain: this.uRain };
    const m = new THREE.Mesh(g, this.shader(/* glsl */ `
attribute vec4 aR;
uniform vec4 uRain; // x of its front, height of the eye, on, width
varying vec2 vU;
varying float vA;
${INK_GLSL}
void main() {
  float l = 1.2 + aR.z * 3.0, f = fract(aR.y - uInk.y * (0.9 + aR.w * 0.5));
  // thin at the front, thick behind
  float x = uRain.x + pow(aR.x, 0.6) * uRain.w - 0.6;
  vec3 p = vec3(x + position.x * (0.05 + 0.07 * aR.w) - position.y * 0.3, uRain.y - 15.0 + f * 32.0 + position.y * l, 6.0 + aR.w * 6.0);
  vU = position.xy + 0.5; vA = uRain.z * (0.45 + 0.5 * aR.z);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`, /* glsl */ `
varying vec2 vU;
varying float vA;
${INK_GLSL}
void main() {
  float a = vA * smoothstep(1.0, 0.0, vU.y) * smoothstep(0.0, 0.1, vU.y);
  if (a < 0.01) discard;
  gl_FragColor = vec4(SOOT, a);
  #include <colorspace_fragment>
}`, { transparent: true, depthWrite: false }, own));
    const v = new THREE.Mesh(q, this.shader(/* glsl */ `
uniform vec4 uRain;
varying vec2 vW;
void main() { vW = vec2(position.x + 0.5, position.y); vec3 p = vec3(uRain.x + vW.x * 34.0, uRain.y + position.y * 60.0, 6.6); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`, /* glsl */ `
uniform vec4 uRain;
varying vec2 vW;
${INK_GLSL}
void main() {
  float n = inkGrain(vec2(vW.x * 9.0, vW.y * 20.0 + uInk.y * 1.5));
  float a = smoothstep(0.0, 0.5, vW.x + 0.04 * n) * 0.62 * uRain.z;
  if (a < 0.01) discard;
  gl_FragColor = vec4(SOOT * 1.6, a);
  #include <colorspace_fragment>
}`, { transparent: true, depthWrite: false }, own));
    for (const o of [m, v]) { o.frustumCulled = false; o.visible = false; o.renderOrder = o === m ? 8 : 7; this.root.add(o); }
    return [m, v];
  }
  /** `u` is where the rain has got to; `on` 0..1 how hard it falls. */
  setRain(u: number, on: number): void {
    const v = on > 0.01;
    this.rain.visible = this.veil.visible = v;
    if (v) this.uRain.value.set(wx(u), this.eye, on, 13);
  }
  private eye = 60;

  /** No longer a drawing: its lines go, and the painted hills give way to real ones. */
  deepen(): void {
    this.deep = true;
    this.strokes.root.visible = false;
    for (const h of this.hills) h.m.visible = false;
    for (const b of Object.values(this.boats)) { b.lines.root.visible = false; b.body.visible = true; }
  }
  private deep = false;

  /** The picture gets depth: hills all around. */
  round(on: boolean): void { this.far.visible = on; }

  update(dt: number, colour: number): void {
    const c = this.run.host.renderer.camera.position, k = INK_U.uInk.value;
    this.eye = c.y;
    k.y = (k.y + dt) % 1000;
    this.colour = damp(this.colour, colour, 0.8, dt);
    k.z = this.colour;
    for (const h of this.hills) h.m.position.y = c.y + h.base - (c.y - 84) * (1 - h.follow) * 0.22;
    // the sun hangs over the way ahead
    if (this.deep) { this.sun.position.set(c.x - 128, c.y + 74, c.z - 104); this.sun.lookAt(c); this.sun.renderOrder = -14; } else this.sun.position.set(c.x + (sheet().flip ? 62 : -62), c.y + 39, -170);
  }

  dispose(): void {
    this.root.removeFromParent();
    this.strokes.dispose(); for (const b of Object.values(this.boats)) b.lines.dispose();
    this.root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && m.material !== strokeMaterial()) m.geometry.dispose(); });
    for (const m of this.mats) m.dispose();
  }
}
const M = new THREE.Matrix4();
export { LEN };
