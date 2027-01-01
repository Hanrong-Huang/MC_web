// The weights: floors and shutters on chains. When the city turns they go from
// one stop to the other, up while you stay where you are, and back when it
// turns back. At rest they are ground like any other (blocks nobody draws);
// on the way they take along whoever stands on them.

import * as THREE from 'three';
import { smoother } from '../../../engine/ease';
import { P, particles } from '../../../engine/gfx/Particles';
import { RIM } from '../../giant/blocks';
import type { Run } from '../../run/Run';
import { HIGH, LOW, rnd } from '../kit';
import type { Weigh } from './plan';

const IRON = '#3a3f4a', GOLD = '#c8973f';

/** Its sides painted once: stone in an iron rim, or a shutter of planks with bands. */
function picture(w: number, h: number, gate: boolean): THREE.CanvasTexture {
  const c = document.createElement('canvas'), S = 16; c.width = w * S; c.height = h * S;
  const g = c.getContext('2d')!;
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
    const q = ((x * 7349 + y * 9151) ^ (x * y * 31)) % 97 / 97, base = gate ? [0x6a, 0x45, 0x2c] : [0x7d, 0x7a, 0x76], k = 0.86 + q * 0.2 - (gate ? (x % 8 === 0 ? 0.35 : 0) : x % 16 === 0 || y % 16 === 0 ? 0.22 : 0);
    g.fillStyle = `rgb(${base.map((v) => Math.min(255, Math.round(v * k))).join(',')})`; g.fillRect(x, y, 1, 1);
  }
  const band = (x: number, y: number, W: number, H: number, col: string): void => { g.fillStyle = col; g.fillRect(x, y, W, H); };
  for (const [x, y, W, H] of [[0, 0, c.width, 2], [0, c.height - 2, c.width, 2], [0, 0, 2, c.height], [c.width - 2, 0, 2, c.height]]) band(x, y, W, H, IRON);
  if (gate) for (let y = 12; y < c.height; y += 28) { band(0, y, c.width, 4, IRON); for (let x = 6; x < c.width; x += 16) band(x, y + 1, 2, 2, GOLD); } else {
    // two arrows let into the stone, up and down: this one goes both ways
    const X = c.width >> 1, Y = c.height >> 1;
    if (h > 1 && w > 2) for (let i = 0; i < 6; i++) { band(X - 1 - i, Y - 14 + i, 2 + i * 2, 1, GOLD); band(X - 1 - i, Y + 13 - i, 2 + i * 2, 1, GOLD); }
  }
  const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class Weight {
  /** its lowest row, and where it is on the way (0 down .. 1 up) */
  y: number; k: number;
  /** 1 down, -1 up; 0 on its way */
  rest: 1 | -1 | 0;
  /** seconds since it stopped */
  still = 9;
  private from = 0; private to = 0; private t = 1;
  private mesh: THREE.Group;
  private chains: THREE.Mesh[] = [];
  private mats: THREE.MeshLambertMaterial[] = [];
  constructor(private run: Run, readonly q: Weigh, w: 1 | -1) {
    this.rest = w; this.k = w > 0 ? 0 : 1; this.y = w > 0 ? q.lo : q.hi;
    const X = q.x1 - q.x0 + 1, Z = q.z1 - q.z0 + 1, H = q.tall, g = this.mesh = new THREE.Group();
    const mat = (w: number, h: number): THREE.MeshLambertMaterial => { const m = new THREE.MeshLambertMaterial({ map: picture(w, h, !!q.gate) }); this.mats.push(m); return m; };
    const a = mat(Z, H), b = mat(X, Z), c = mat(X, H), in_ = q.gate ? 0.04 : -0.012;
    g.add(new THREE.Mesh(new THREE.BoxGeometry(X - 0.02, H - (q.gate ? 0.02 : 0), Z - in_ * 2), [a, a, b, b, c, c]));
    const iron = new THREE.MeshLambertMaterial({ color: IRON }); this.mats.push(iron);
    if (!q.gate) { const rim = new THREE.Mesh(new THREE.BoxGeometry(X - 0.5, 0.3, Z - 0.5), iron); rim.position.y = -H / 2 - 0.15; g.add(rim); }
    // links, all the way up to the ceiling
    for (const sx of [-1, 1]) for (const sz of q.gate ? [0] : [-1, 1]) {
      const o = new THREE.Mesh(CHAIN, iron); o.position.set(sx * (X / 2 - 0.35), 0, sz * (Z / 2 - 0.35)); this.chains.push(o); g.add(o);
    }
    g.position.set((q.x0 + q.x1 + 1) / 2, 0, (q.z0 + q.z1 + 1) / 2);
    run.scene.add(g); this.place();
  }
  get top(): number { return this.y + this.q.tall; }
  private place(): void {
    this.mesh.position.y = this.y + this.q.tall / 2;
    const l = Math.max(0.1, HIGH - this.top);
    for (const o of this.chains) { o.visible = l > 0.3; o.scale.y = l; o.position.y = this.q.tall / 2 + l / 2; }
  }
  /** Over (x, z), with this much to spare? */
  over(x: number, z: number, r = 0.28): boolean { const q = this.q; return x > q.x0 - r && x < q.x1 + 1 + r && z > q.z0 - r && z < q.z1 + 1 + r; }

  private filled = false;
  /** the player rides on it */
  private riding = false;
  private fill(on: boolean): boolean {
    const w = this.run.world, q = this.q, y = Math.round(this.y);
    if (on) for (const [x, z] of [[q.x0, q.z0], [q.x1, q.z1]]) if (!w.setBlock(x, y, z, RIM)) return false;
    for (let X = q.x0; X <= q.x1; X++) for (let Z = q.z0; Z <= q.z1; Z++) for (let h = 0; h < q.tall; h++) w.setBlock(X, y + h, Z, on ? RIM : 0);
    this.filled = on; return true;
  }
  /** At once, without a way there. */
  set(w: 1 | -1): void {
    if (this.filled) this.fill(false);
    this.rest = w; this.k = w > 0 ? 0 : 1; this.y = w > 0 ? this.q.lo : this.q.hi; this.t = 1; this.still = 9; this.place();
  }
  turn(w: 1 | -1): void {
    if (this.rest === w) return;
    if (this.filled) this.fill(false);
    this.rest = 0; this.riding = false; this.from = this.k; this.to = w > 0 ? 0 : 1; this.t = 0;
  }
  /** Once a frame, after the player has moved. */
  update(dt: number): void {
    const p = this.run.player, q = this.q, was = this.top;
    this.still += dt;
    if (this.rest) { if (!this.filled && Math.abs(p.pos.z - q.z0) < 60) this.fill(true); return; }
    const far = Math.abs(q.hi - q.lo), secs = 0.42 + far * 0.045, on = this.riding = !p.dead && !p.flying && this.over(p.pos.x, p.pos.z) && Math.abs(p.pos.y - was) < (this.riding ? 1 : 0.4) && p.vel.y < 1.5;
    this.t = Math.min(1, this.t + dt / secs);
    this.k = this.from + (this.to - this.from) * smoother(this.t); this.y = q.lo + (q.hi - q.lo) * this.k;
    if (this.t >= 1) this.y = Math.round(this.y);
    const top = this.top, d = top - was;
    // (a shutter that comes up under somebody pushes them off to one side instead)
    if (on && q.gate) { const m = (q.z0 + q.z1 + 1) / 2, s = p.pos.z > m ? 1 : -1; p.pos.z = m + s * Math.max(Math.abs(p.pos.z - m) + dt * 6, d > 0 ? 0.82 : 0); } else if (on || (p.vel.y <= 0 && this.over(p.pos.x, p.pos.z, 0.2) && p.pos.y < top + 0.05 && p.pos.y > Math.min(was, top) - 0.4 && !q.gate)) {
      p.pos.y = top; p.vel.y = 0; p.onGround = true; p.clearFall();
    } else if (d < 0 && this.over(p.pos.x, p.pos.z, 0.25) && p.pos.y + p.box.h > this.y && p.pos.y < this.y && !p.dead) {
      // it comes down on your head: aside with you
      const X = (q.x0 + q.x1 + 1) / 2, Z = (q.z0 + q.z1 + 1) / 2, dx = p.pos.x - X, dz = p.pos.z - Z, ex = (q.x1 - q.x0 + 1) / 2 - Math.abs(dx), ez = (q.z1 - q.z0 + 1) / 2 - Math.abs(dz);
      if (!q.gate) this.run.strike(3, X, Z, 5, undefined, 'weight');
      if (ex < ez && !q.gate) p.pos.x += Math.sign(dx || 1) * (ex + 0.35); else p.pos.z += Math.sign(dz || 1) * (ez + 0.35);
      if (!q.gate) p.pos.y = Math.max(p.pos.y, q.lo + q.tall); // (out of the hole it belongs in)
    }
    this.place();
    if (this.t < 1) return;
    this.rest = this.k < 0.5 ? 1 : -1; this.still = 0; this.fill(true);
    // whoever is where it now is, is on top of it
    if (!q.gate && this.over(p.pos.x, p.pos.z, 0.25) && p.pos.y < this.top && p.pos.y > this.y - 1) { p.pos.y = this.top; p.vel.y = 0; p.onGround = true; }
    else if (q.gate && this.over(p.pos.x, p.pos.z, 0.25) && p.pos.y < this.top - 0.02 && p.pos.y + 1.8 > this.y) { const m = (q.z0 + q.z1 + 1) / 2; p.pos.z = m + (p.pos.z > m ? 0.85 : -0.85); }
    if (Math.abs(p.pos.z - q.z0) < 40) {
      this.run.sfx('slam', { x: this.mesh.position.x, y: this.y, z: this.mesh.position.z, vol: 0.45, pitch: q.gate ? 2 : -3 });
      for (let i = 0, n = particles.amount(14); i < n; i++) { const u = Math.random(), s = Math.random() < 0.5; particles.add({ kind: P.PUFF, x: s ? q.x0 + u * (q.x1 - q.x0 + 1) : u < 0.5 ? q.x0 : q.x1 + 1, y: this.rest > 0 ? this.y + 0.2 : this.top, z: s ? (u < 0.5 ? q.z0 : q.z1 + 1) : q.z0 + u * (q.z1 - q.z0 + 1), vx: (Math.random() - 0.5) * 1.6, vy: 0.4 * this.rest, vz: (Math.random() - 0.5) * 1.6, life: 0.6, size: 0.24, grow: 0.7, r: 0.5, g: 0.48, b: 0.46, a: 0.35 }); }
    }
  }
  dispose(): void { this.mesh.removeFromParent(); this.mesh.traverse((o) => { const g = (o as THREE.Mesh).geometry; if (g && g !== CHAIN) g.dispose(); }); for (const m of this.mats) { m.map?.dispose(); m.dispose(); } }
}
const CHAIN = new THREE.BoxGeometry(0.13, 1, 0.13);

/** Where what hangs overhead would come down: a thin ring on the ground, gold while it hangs, red while it falls. */
export class Rings {
  private mesh: THREE.InstancedMesh;
  private n = 0;
  private m = new THREE.Matrix4();
  private c = new THREE.Color();
  constructor(private scene: THREE.Scene, private max = 20) {
    const g = new THREE.RingGeometry(0.8, 0.95, 28); g.rotateX(-Math.PI / 2);
    this.mesh = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, blending: THREE.AdditiveBlending }), max);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 5;
    for (let i = 0; i < max; i++) this.mesh.setColorAt(i, this.c.setRGB(0, 0, 0));
    scene.add(this.mesh);
  }
  begin(): void { this.n = 0; }
  add(x: number, y: number, z: number, r: number, red: number, a: number): void {
    if (this.n >= this.max) return;
    this.m.makeScale(r, 1, r).setPosition(x, y + 0.05, z); this.mesh.setMatrixAt(this.n, this.m);
    this.mesh.setColorAt(this.n++, this.c.setRGB((0.55 + 0.6 * red) * a, (0.38 - 0.3 * red) * a, (0.14 - 0.1 * red) * a));
  }
  end(): void { this.mesh.count = this.n; this.mesh.instanceMatrix.needsUpdate = true; if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true; }
  dispose(): void { this.scene.remove(this.mesh); this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}

/** Snow, always toward wherever down is: one glance says which way the city lies. */
export class Snow {
  /** 1 falls down, -1 falls up; and how far it has fallen */
  private v = 1; private fell = { value: 0 }; private t = { value: 0 }; private size = { value: 1 };
  private mesh: THREE.Points;
  constructor(private scene: THREE.Scene) {
    const n = 900, a = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) a[i] = rnd(i, i % 3, 17);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a, 3));
    const m = new THREE.ShaderMaterial({ uniforms: { uFell: this.fell, uT: this.t, uSize: this.size }, transparent: true, depthWrite: false, vertexShader: /* glsl */ `
uniform float uFell; uniform float uT; uniform float uSize; varying float vA;
void main() {
  vec3 box = vec3(34.0, ${(HIGH - LOW).toFixed(1)}, 34.0);
  float ph = position.x * 60.0;
  vec3 p = position * box + vec3(sin(uT * 0.5 + ph) * 0.7, -uFell * (0.75 + 0.5 * position.z), cos(uT * 0.4 + ph) * 0.7);
  vec3 org = vec3(cameraPosition.x - 17.0, ${LOW.toFixed(1)}, cameraPosition.z - 17.0);
  p = org + mod(p - vec3(org.x, 0.0, org.z), box);
  vec4 v = viewMatrix * vec4(p, 1.0); float d = -v.z;
  vA = smoothstep(17.0, 11.0, distance(p, cameraPosition)) * smoothstep(1.2, 3.0, d);
  gl_Position = projectionMatrix * v; gl_PointSize = clamp(uSize * 0.06 / max(d, 0.4), 1.5, uSize * 0.014);
}`, fragmentShader: /* glsl */ `
varying float vA;
void main() { if (vA < 0.02) discard; gl_FragColor = vec4(vec3(0.72, 0.8, 0.95), vA * 0.8); 
  #include <colorspace_fragment>
}` });
    this.mesh = new THREE.Points(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 3; scene.add(this.mesh);
  }
  update(dt: number, w: number, high: number): void { this.v += (w - this.v) * (1 - Math.exp(-2.6 * dt)); this.fell.value += this.v * dt * (1.5 + 7 * Math.max(0, Math.abs(w - this.v) - 0.2)); this.t.value += dt; this.size.value = high; }
  dispose(): void { this.scene.remove(this.mesh); this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}
