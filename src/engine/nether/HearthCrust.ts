// What grows over a lit hearth: fired earth, cracked like a dry riverbed, in plates a
// pixel or three thick on whatever stone the ring was built of. In the seams of the way
// down the ember breathes, in those of the way home there is daylight; at the foot roots
// and a few sprouts, or grass. The blocks below are untouched: this is one opaque mesh
// for all the hearths near by, built when the set of their fires changes.

import * as THREE from 'three';
import { B } from '../Blocks';
import { hearthStone } from '../NetherPortal';
import type { PortalCell } from '../PortalFX';

type Get = (x: number, y: number, z: number) => number;

const VERT = /* glsl */ `
attribute vec3 aCol;
attribute vec3 aSkin; // its place in the painted skin, or -1: plain colour; where in the breath it is
varying vec3 vC, vW, vN, vS;
#include <fog_pars_vertex>
void main() {
  vC = aCol; vS = aSkin; vW = position; vN = normal;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;
const FRAG = /* glsl */ `
uniform float uTime, uWay, uLight, uIll;
uniform vec4 uNew; // a fire only just lit: its middle and foot, and seconds since (over 4: none)
uniform sampler2D uSkin; // rgb the earth, a how much of it is open seam
varying vec3 vC, vW, vN, vS;
#include <fog_pars_fragment>
float hash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
void main() {
  vec3 g = floor(vW * 16.0 - vN * 0.25 + 0.01);
  // the earth comes up over the stones of a new one from its foot, and the fire in its cracks ahead of it
  float fresh = 0.0;
  if (uNew.w < 4.0 && distance(vW.xz, uNew.xz) < 4.5 && abs(vW.y - uNew.y - 2.0) < 6.0) {
    float front = uNew.w * 3.4 - 1.6 - (vW.y - uNew.y) + (hash(floor(vW * 5.0 - vN * 0.1)) - 0.5) * 1.1;
    if (front < 0.0) discard;
    fresh = exp(-front * 1.1) * smoothstep(4.0, 2.6, uNew.w);
  }
  float shade = vN.y > 0.5 ? 1.0 : vN.y < -0.5 ? 0.5 : abs(vN.z) > 0.5 ? 0.82 : 0.68;
  vec4 skin = vS.x < 0.0 ? vec4(vC, 0.0) : texture2D(uSkin, vS.xy);
  vec3 col = skin.rgb * (0.86 + 0.28 * hash(g)) * shade * uLight;
  float breath = (0.5 + 0.5 * sin(uTime * 1.15 - vS.z)) * (1.0 - 0.6 * uIll);
  float s = skin.a * (0.45 + 0.55 * breath) * (0.75 + 0.5 * hash(g + 3.0));
  if (fresh > 0.0 && vS.x >= 0.0 && dot(skin.rgb, vec3(1.0)) < 0.035) { s = max(s, fresh * 1.1); skin.a = max(skin.a, 0.1); }
  col += vec3(0.85, 0.16, 0.02) * floor(fresh * fresh * 4.0 + 0.3) * 0.12; // (the clay itself is hot for a moment)
  // four flat steps, like everything that burns here
  float k = floor(s * 4.0 + 0.5) / 4.0;
  vec3 ember = k < 0.2 ? vec3(0.045, 0.014, 0.010) : k < 0.45 ? vec3(0.62, 0.11, 0.02) : k < 0.7 ? vec3(1.0, 0.33, 0.05) : vec3(1.0, 0.68, 0.24);
  vec3 day = k < 0.2 ? vec3(0.055, 0.030, 0.018) : k < 0.45 ? vec3(0.42, 0.29, 0.13) : k < 0.7 ? vec3(0.96, 0.84, 0.52) : vec3(1.0, 0.97, 0.82);
  if (skin.a > 0.03) col = uWay < 0.0 ? ember : day;
  gl_FragColor = vec4(col, 1.0);
  #include <fog_fragment>
  #include <colorspace_fragment>
}
`;

const h3 = (x: number, y: number, z: number, s = 0): number => { const v = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + s * 53.3) * 43758.5453; return v - Math.floor(v); };
const EARTH = [0x4a2e20, 0x5b3a27, 0x6d4a33, 0x3c2620, 0x553628].map((c) => new THREE.Color(c));
const ROOT = [0x6b4a2e, 0x543820].map((c) => new THREE.Color(c));
const GREEN = [0x6c8f36, 0x88a845, 0x4f7330].map((c) => new THREE.Color(c));
const PETAL = [0xf3e3a0, 0xe9b6c4].map((c) => new THREE.Color(c));

/** Slow noise over space, 0..1. */
function soft(x: number, y: number, z: number, size: number): number {
  const i = Math.floor(x / size), j = Math.floor(y / size), k = Math.floor(z / size), s = (v: number): number => v * v * (3 - 2 * v), u = s(x / size - i), v = s(y / size - j), w = s(z / size - k);
  let r = 0;
  for (let a = 0; a < 8; a++) r += h3(i + (a & 1), j + (a >> 1 & 1), k + (a >> 2), 11) * (a & 1 ? u : 1 - u) * (a & 2 ? v : 1 - v) * (a & 4 ? w : 1 - w);
  return r;
}
/** The middles of the plates: worked out once for each little cell of space while one crust is made. */
class Seeds {
  private m = new Map<number, Float64Array>();
  constructor(private size: number, private salt: number) {}
  private get(u: number, v: number, w: number): Float64Array {
    const k = ((u & 4095) * 4096 + (v & 4095)) * 4096 + (w & 4095); let s = this.m.get(k);
    if (!s) this.m.set(k, s = Float64Array.of((u + h3(u, v, w, this.salt)) * this.size, (v + h3(u, v, w, this.salt + 1)) * this.size, (w + h3(u, v, w, this.salt + 2)) * this.size, h3(u, v, w, this.salt + 3)));
    return s;
  }
  private near: Float64Array[] = []; private far = new Float64Array(27);
  id = 0; edge = 0;
  /** Which plate a point of a face that looks along `ax` lies in, and how far along the face its edge is. */
  at(q: readonly number[], ax: number): void {
    const a = Math.floor(q[0] / this.size), b = Math.floor(q[1] / this.size), c = Math.floor(q[2] / this.size), N = this.near, D = this.far;
    let best = 99, m = 0, n = 0;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++, n++) {
      const s = N[n] = this.get(a + i, b + j, c + k), d = D[n] = (s[0] - q[0]) ** 2 + (s[1] - q[1]) ** 2 + (s[2] - q[2]) ** 2;
      if (d < best) { best = d; m = n; }
    }
    const o = N[m], A = ax === 0 ? 1 : 0, C = ax === 2 ? 1 : 2; let e = 99;
    for (let k = 0; k < 27; k++) if (k !== m) { const s = N[k], x = (D[k] - best) / (2 * Math.sqrt((s[A] - o[A]) ** 2 + (s[C] - o[C]) ** 2) + 1e-4); if (x < e) e = x; }
    this.id = o[3]; this.edge = e;
  }
}

/** Signs nobody reads any more, cut by whoever lit the first of these: lines on a square of 12 by 12. */
const SIGNS = ['1b18,1838,68ab,ab9b,4a4a,6a6a,3050,5070,5158', '0b2b,2b27,2784,8498,98ab,3050,5653,5351,5171', '1a5b,5b9a,2836,3666,6698,9888,5562,6230,6291', '2b29,2957,578b,5750,2444,4464,6484,1232,6292', '1919,193b,3b6b,6b89,8986,8664,6424,2416,1619,5858,6450,3050,5070',
  '0959,5999,5b50,2636,6676,1434,3431,7494,7471', '1b4a,4a7b,1815,1543,4373,7395,9598,5057,3858', '2b26,2646,6b66,6686,4462,6280,4420,4050'].map((s) => s.split(',').map((q) => [...q].map((c) => parseInt(c, 16))));
/** The pixels a sign is cut in. */
function signPx(s: number[][]): Uint8Array { const o = new Uint8Array(256); for (const [a, b, c, d] of s) { const n = Math.max(Math.abs(c - a), Math.abs(d - b), 1); for (let i = 0; i <= n; i++) o[3 + Math.round(a + (c - a) * i / n) + (2 + Math.round(b + (d - b) * i / n)) * 16] = 1; } return o; }
const COLS = 32; // faces side by side in the painted skin
const FACES: [number, number, number][] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];

export class HearthCrust {
  private mesh: THREE.Mesh | null = null;
  private mat = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 }, uWay: { value: -1 }, uLight: { value: 1 }, uIll: { value: 0 }, uNew: { value: new THREE.Vector4(0, 0, 0, 99) }, uSkin: { value: null } }]),
    vertexShader: VERT, fragmentShader: FRAG, fog: true,
  });
  private pos: number[] = []; private nor: number[] = []; private col: number[] = []; private skin: number[] = []; private idx: number[] = [];
  private tex: THREE.DataTexture | null = null; private px = new Uint8Array(0); private faces = 0; private rows = 0;
  /** the stones of the posts that bear a sign, and along which axis */
  private signed = new Set<string>();
  private job: ((ms: number) => void) | null = null;
  private plates = new Seeds(0.52, 1); private hairs = new Seeds(0.21, 31);

  get fresh(): THREE.Vector4 { return this.mat.uniforms.uNew.value as THREE.Vector4; }
  update(time: number, way: number, light: number, ill: number): void {
    const u = this.mat.uniforms;
    this.job?.(3); // (a few stones a frame, so that lighting one never holds the game up)
    u.uTime.value = time % 3600; u.uWay.value = way; u.uLight.value = light; u.uIll.value = ill;
  }

  clear(): void { this.job = null; if (this.mesh) { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh = null; } this.tex?.dispose(); this.tex = null; }

  build(scene: THREE.Object3D, cells: readonly PortalCell[], get: Get, home: boolean): void {
    this.clear();
    if (!cells.length) return;
    this.pos = []; this.nor = []; this.col = []; this.skin = []; this.idx = [];
    const open = (x: number, y: number, z: number): boolean => { const id = get(x, y, z); return id === B.AIR || id === B.PORTAL || !hearthStone(id) && id !== B.GRASS && id !== B.DIRT && id !== B.SAND; };
    // the ring, and what stands free around it: how far each stone is from the fire
    const far = new Map<string, [number, number, number, number]>();
    this.signed.clear();
    for (const c of cells) if (get(c.x, c.y - 1, c.z) !== B.PORTAL) for (const a of [-1, 1]) { const x = c.x + (c.axis === 'x' ? a : 0), z = c.z + (c.axis === 'x' ? 0 : a); if (hearthStone(get(x, c.y + 1, z))) this.signed.add(`${x},${c.y + 1},${z},${c.axis === 'x' ? 2 : 0}`); }
    for (const c of cells) {
      const X = c.axis === 'x' ? 1 : 0, Z = 1 - X;
      for (let a = -2; a <= 2; a++) for (let h = -1; h <= 3; h++) {
        const x = c.x + X * a, y = c.y + h, z = c.z + Z * a, d = Math.max(Math.abs(a), Math.abs(h));
        if (!hearthStone(get(x, y, z))) continue;
        if (d > 1 && !(open(x + Z, y, z + X) && open(x - Z, y, z - X))) continue;
        const k = `${x},${y},${z}`, was = far.get(k);
        if (!was || was[3] > d) far.set(k, [x, y, z, d]);
      }
    }
    const todo: [number, number, number, number, readonly [number, number, number]][] = [];
    for (const [x, y, z, d] of far.values()) for (const f of FACES) if (open(x + f[0], y + f[1], z + f[2])) todo.push([x, y, z, d, f]);
    this.rows = 1; while (this.rows * COLS < todo.length) this.rows *= 2;
    this.px = new Uint8Array(COLS * 16 * this.rows * 16 * 4); this.faces = 0;
    this.plates = new Seeds(0.52, 1); this.hairs = new Seeds(0.21, 31);
    let i = 0;
    this.job = (ms) => {
      for (const end = performance.now() + ms; i < todo.length;) { const [x, y, z, d, f] = todo[i++]; this.face(x, y, z, f, d, far, open); if (performance.now() > end) return; }
      this.job = null; this.finish(scene, cells, get, home);
    };
  }

  private finish(scene: THREE.Object3D, cells: readonly PortalCell[], get: Get, home: boolean): void {
    for (const c of cells) if (get(c.x, c.y - 1, c.z) !== B.PORTAL) this.foot(c, get, home);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('aCol', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('aSkin', new THREE.Float32BufferAttribute(this.skin, 3));
    g.setIndex(this.idx); g.computeBoundingSphere();
    this.pos = []; this.nor = []; this.col = []; this.skin = []; this.idx = [];
    const tex = this.tex = new THREE.DataTexture(this.px, COLS * 16, this.rows * 16);
    tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestMipmapLinearFilter; tex.generateMipmaps = true; tex.needsUpdate = true;
    this.mat.uniforms.uSkin.value = tex;
    this.mesh = new THREE.Mesh(g, this.mat);
    scene.add(this.mesh);
  }

  /** One side of one stone: painted pixel by pixel, raised in steps of two. */
  private face(x: number, y: number, z: number, f: readonly [number, number, number], d: number, far: Map<string, unknown>, open: (x: number, y: number, z: number) => boolean): void {
    const ax = f[0] ? 0 : f[1] ? 1 : 2, ua = ax === 0 ? 2 : 0, va = ax === 1 ? 2 : 1, side = f[0] + f[1] + f[2], o = [x, y, z];
    const no = this.faces++, tx = (no % COLS) * 16, ty = Math.floor(no / COLS) * 16, W = COLS * 16, P = this.plates, n = 8, H = new Float32Array(n * n);
    const p = [x + 0.5, y + 0.5, z + 0.5]; p[ax] += side * 0.5;
    const mark = ax !== 1 && this.signed.has(`${x},${y},${z},${ax}`) ? signPx(SIGNS[Math.floor(h3(x, y, z, 78) * SIGNS.length)]) : null, pale = EARTH[2];
    for (let v = 0; v < 16; v++) for (let u = 0; u < 16; u++) {
      p[ua] = o[ua] + (u + 0.5) / 16; p[va] = o[va] + (v + 0.5) / 16; P.at(p, ax);
      const e = P.edge; let c = EARTH[Math.floor(P.id * 91) % EARTH.length], k = 1, glow = 0;
      if (e < 0.034) { // most seams are cold by now; here and there, more of them by the fire, something still goes on in them
        k = 0.16; glow = Math.round(Math.max(0, Math.min(1, (soft(p[0], p[1], p[2], 0.55) - (d > 1 ? 0.62 : 0.40)) * 4)) * 4) / 4;
      } else if (e < 0.1) k = 0.76; else { this.hairs.at(p, ax); if (this.hairs.edge < 0.024 && h3(Math.floor(p[0] * 2), Math.floor(p[1] * 2), Math.floor(p[2] * 2), 9) < 0.45) k = 0.42; }
      if (mark && u > 0 && u < 15 && v > 0 && v < 15) { // (that plate was smoothed for it, and is worn again: here and there a stroke has gone)
        const at = (a: number, b: number): boolean => mark[a + b * 16] === 1 && h3(x + a, y + b, z, 79) > 0.05;
        c = pale; if (at(u, v)) { k = 0.13; glow = soft(p[0], p[1], p[2], 0.5) > 0.5 ? 0.5 : 0; } else { k = at(u, v + 1) ? 1.35 : 0.98; glow = 0; }
      }
      const q = ((ty + v) * W + tx + u) * 4;
      this.px[q] = c.r * k * 255; this.px[q + 1] = c.g * k * 255; this.px[q + 2] = c.b * k * 255; this.px[q + 3] = glow * 255;
    }
    // (further out it thins, and the old stone shows between the plates)
    for (let v = 0; v < n; v++) for (let u = 0; u < n; u++) { p[ua] = o[ua] + (u + 0.5) / n; p[va] = o[va] + (v + 0.5) / n; P.at(p, ax); H[u + v * n] = mark ? 1.5 : P.id > (d > 1 ? 0.5 : 0.93) ? 0 : 0.7 + Math.floor(P.id * 3.2) * 0.8; }
    const at = (u: number, v: number, h: number): [number, number, number] => { const q: [number, number, number] = [0, 0, 0]; q[ax] = o[ax] + (side > 0 ? 1 + h / 16 : -h / 16); q[ua] = o[ua] + u / n; q[va] = o[va] + v / n; return q; };
    const su = (u: number): number => (tx + u * 2) / W, sv = (v: number): number => (ty + v * 2) / (this.rows * 16), ph = (x + y * 2 + z) * 0.5;
    const done = new Uint8Array(n * n);
    for (let v = 0; v < n; v++) for (let u = 0; u < n; u++) {
      const i = u + v * n, h = H[i];
      if (done[i] || !h) continue;
      let w = 1, t = 1;
      while (u + w < n && !done[i + w] && H[i + w] === h) w++;
      grow: while (v + t < n) { for (let q = 0; q < w; q++) if (done[i + t * n + q] || H[i + t * n + q] !== h) break grow; t++; }
      for (let b = 0; b < t; b++) for (let a = 0; a < w; a++) done[i + b * n + a] = 1;
      this.quad([at(u, v, h), at(u + w, v, h), at(u + w, v + t, h), at(u, v + t, h)], f, EARTH[0], [su(u), sv(v), su(u + w), sv(v), su(u + w), sv(v + t), su(u), sv(v + t)], ph);
    }
    // the little steps between plates, and down to the stone where the crust ends
    const beyond = (a: number, b: number): boolean => { // does the same skin go on over the next stone?
      const q = [x, y, z]; q[ua] += a; q[va] += b;
      return far.has(q.join(',')) && open(q[0] + f[0], q[1] + f[1], q[2] + f[2]);
    };
    for (const [du, dv] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const on = beyond(du, dv), nn: [number, number, number] = [0, 0, 0]; nn[ua] = du; nn[va] = dv;
      for (let line = 0; line < n; line++) {
        let from = -1, hh = 0, lo = 0;
        for (let s = 0; s <= n; s++) {
          let h = 0, l = 0;
          if (s < n) {
            const u = du ? line : s, v = du ? s : line, uu = u + du, vv = v + dv, inside = uu >= 0 && vv >= 0 && uu < n && vv < n;
            h = H[u + v * n];
            if (inside) l = H[uu + vv * n];
            else if (on) { p[ua] = o[ua] + (uu + 0.5) / n; p[va] = o[va] + (vv + 0.5) / n; P.at(p, ax); l = P.id > 0.93 ? 0 : 0.7 + Math.floor(P.id * 3.2) * 0.8; }
          }
          if (from >= 0 && (s === n || h !== hh || l !== lo)) {
            const e = line + (du > 0 || dv > 0 ? 1 : 0);
            const a = (k: number, hgt: number): [number, number, number] => (du ? at(e, k, hgt) : at(k, e, hgt));
            this.quad([a(from, lo), a(s, lo), a(s, hh), a(from, hh)], nn, EARTH[3]);
            from = -1;
          }
          if (s < n && h > l && from < 0) { from = s; hh = h; lo = l; }
        }
      }
    }
  }

  private quad(p: [number, number, number][], n: readonly [number, number, number], c: THREE.Color, uv?: number[], phase = 0): void {
    const b = this.pos.length / 3;
    p.forEach((q, i) => { this.pos.push(q[0], q[1], q[2]); this.nor.push(n[0], n[1], n[2]); this.col.push(c.r, c.g, c.b); this.skin.push(uv ? uv[i * 2] : -1, uv ? uv[i * 2 + 1] : -1, phase); });
    // wound so that its front looks along n
    const [o, s, t] = p, ux = s[0] - o[0], uy = s[1] - o[1], uz = s[2] - o[2], vx = t[0] - o[0], vy = t[1] - o[1], vz = t[2] - o[2];
    const ok = (uy * vz - uz * vy) * n[0] + (uz * vx - ux * vz) * n[1] + (ux * vy - uy * vx) * n[2] > 0;
    if (ok) this.idx.push(b, b + 1, b + 2, b, b + 2, b + 3); else this.idx.push(b, b + 2, b + 1, b, b + 3, b + 2);
  }
  /** A little box, in pixels from a corner of a block. */
  private box(o: [number, number, number], x: number, y: number, z: number, w: number, h: number, d: number, c: THREE.Color): void {
    const a = [o[0] + x / 16, o[1] + y / 16, o[2] + z / 16], b = [a[0] + w / 16, a[1] + h / 16, a[2] + d / 16];
    for (const f of FACES) {
      const ax = f[0] ? 0 : f[1] ? 1 : 2, ua = (ax + 1) % 3, va = (ax + 2) % 3, q: [number, number, number][] = [];
      for (const [i, j] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { const p: [number, number, number] = [0, 0, 0]; p[ax] = f[0] + f[1] + f[2] > 0 ? b[ax] : a[ax]; p[ua] = i ? b[ua] : a[ua]; p[va] = j ? b[va] : a[va]; q.push(p); }
      this.quad(q, f, c);
    }
  }

  /** What has come up at the foot of it, on both sides, where there is ground to stand in. */
  private foot(c: PortalCell, get: Get, home: boolean): void {
    const X = c.axis === 'x' ? 1 : 0, Z = 1 - X;
    for (const a of [-1, 0, 1]) for (const s of [-1, 1]) {
      const x = c.x + X * a + Z * s, y = c.y, z = c.z + Z * a + X * s;
      const pillar = hearthStone(get(c.x + X * a, y, c.z + Z * a));
      if (a !== 0 && !pillar) continue;
      if (get(x, y, z) !== B.AIR || get(x, y - 1, z) === B.AIR || get(x, y - 1, z) === B.LAVA) continue;
      const r = (k: number): number => h3(x, y, z, k + 20), o: [number, number, number] = [x, y, z];
      /** pixel p along the wall, q away from it */
      const put = (p: number, h: number, q: number, w: number, t: number, d: number, col: THREE.Color): void => {
        const out = s > 0 ? q : 16 - q - d;
        if (X) this.box(o, p, h, out, w, t, d, col); else this.box(o, out, h, p, d, t, w, col);
      };
      if (pillar) for (let i = 0; i < 3; i++) { // roots: down the pillar, then out over the ground
        let p = 2 + Math.floor(r(i) * 11), h = 5 + Math.floor(r(i + 4) * 8), q = 0;
        const col = ROOT[i % 2];
        while (h > 1) { const t = Math.min(h - 1, 2 + Math.floor(h3(p, h, i, x) * 3)); put(p, h - t, q + (h < 5 ? 1 : 0), 2, t + 1, 3, col); h -= t; p = Math.max(0, Math.min(14, p + (h3(h, p, i, z) < 0.5 ? -1 : 1))); }
        q = 3;
        for (const end = 8 + Math.floor(r(i + 8) * 7); q < end; q += 2) { put(p, 0, q, q > end - 4 ? 1 : 2, q > end - 5 ? 1 : 2, 2, col); p = Math.max(0, Math.min(14, p + Math.round(h3(q, p, i, x + z) * 2 - 1))); }
      }
      const blades = home ? (pillar ? 22 : 7) : pillar ? 2 : 0;
      for (let i = 0; i < blades; i++) {
        const p = 1 + Math.floor(r(30 + i) * 14), q = 3 + Math.floor(r(60 + i) ** 1.5 * (home ? 11 : 6)), g = GREEN[i % 3];
        if (home) { const t = 2 + Math.floor(r(90 + i) * 5); put(p, 0, q, 1, t, 1, g); if (i % 9 === 4) { put(p, t, q, 1, 1, 1, PETAL[i % 2]); put(p - 1, t, q, 1, 1, 1, PETAL[i % 2]); put(p, t, q + 1, 1, 1, 1, PETAL[i % 2]); } } else { put(p, 0, q, 1, 4, 1, GREEN[2]); put(p - 2, 4, q, 2, 1, 1, GREEN[1]); put(p + 1, 5, q, 2, 1, 1, GREEN[0]); put(p, 4, q, 1, 2, 1, GREEN[1]); }
      }
    }
  }
}
