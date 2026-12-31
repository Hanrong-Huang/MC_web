// The photographer's booth of the pet cards: a small piece of the creature's own
// country, built from the game's blocks, the game's model posed in it, lit for
// one picture and read back into an ordinary canvas. Nothing of it stays on the
// graphics chip; a portrait is taken once and kept (cards/album pictures.ts).
// The light on the blocks is worked out here, corner by corner: open sky, one
// sun or moon with soft shadows, and lamps with a colour of their own.

import * as THREE from 'three';
import type { Atlas } from '../../engine/Textures';
import { CROSS_BLOCKS, def } from '../../engine/Blocks';
import { MobModels } from '../../engine/MobModels';
import { preview } from '../../engine/mobs/anim';
import type { MobKind } from '../../engine/EntityManager';
import type { Joints } from '../../engine/mobs/rig';
import { buildOrbRig, fitFigurine, ORB_GLOW, ORB_IDLE_GLOW } from '../../engine/CatcherOrb';

export type V3 = [number, number, number];
export type Ctx = CanvasRenderingContext2D;
export interface Lamp { at: V3; col: number; k: number; r: number }
/** Where a point of the scene lands in the picture. */
export type Project = (x: number, y: number, z: number) => { x: number; y: number; far: number };

export interface Setting {
  /** what is behind everything, painted flat */
  sky(c: Ctx, w: number, h: number): void;
  build(v: Vox): void;
  /** light from above, from below, and how strong */
  up: number; down: number; amb: number;
  /** the sun or moon: where it stands, colour, strength */
  key: { dir: V3; col: number; k: number };
  /** a light from behind that draws the creature's outline */
  rim: { dir: V3; col: number; k: number };
  lamps?: Lamp[];
  fog?: { col: number; near: number; far: number };
  eye: V3; at: V3; fov: number;
  /** the creature: where, which way (0 = at the viewer), what it is doing */
  who: { at: V3; yaw: number; act?: string; phase?: number; scale?: number; tilt?: [number, number]; pose?: (J: Joints) => void; /** how much larger than usual its figure stands in the orb */ orb?: number };
  /** how far the picture is moved up, in parts of its height: the card's plate covers the foot of it */
  raise?: number;
  /** how much more light the creature gets than the place */
  lift?: number;
  /** mist, beams and dust, painted over the picture */
  over?(c: Ctx, w: number, h: number, p: Project): void;
}

const N = 40, H = N / 2;
/** The blocks of a scene, -20 to 19 each way. */
export class Vox {
  readonly id = new Uint16Array(N * N * N);
  readonly wall = new Uint8Array(N * N * N);
  put(x: number, y: number, z: number, id: number): this {
    const i = this.at(x, y, z);
    if (i >= 0) { this.id[i] = id; const d = id ? def(id) : null; this.wall[i] = d && d.solid && !CROSS_BLOCKS.has(id) ? 1 : 0; }
    return this;
  }
  fill(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, id: number): this {
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) this.put(x, y, z, id);
    return this;
  }
  at(x: number, y: number, z: number): number { x += H; y += H; z += H; return x < 0 || y < 0 || z < 0 || x >= N || y >= N || z >= N ? -1 : (y * N + z) * N + x; }
  get(x: number, y: number, z: number): number { const i = this.at(x, y, z); return i < 0 ? 0 : this.id[i]; }
  /** Is the way free from here to `len` in this direction? */
  open(x: number, y: number, z: number, dx: number, dy: number, dz: number, len: number): boolean {
    for (let t = 0.12; t < len; t += 0.24) {
      const i = this.at(Math.floor(x + dx * t), Math.floor(y + dy * t), Math.floor(z + dz * t));
      if (i < 0) return true;
      if (this.wall[i]) return false;
    }
    return true;
  }
}

/** deterministic dice */
export const dice = (seed: number): (() => number) => () => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return (seed >>> 8) / 0xffffff; };
const lin = (hex: number, k = 1): V3 => { const c = new THREE.Color(hex); return [c.r * k, c.g * k, c.b * k]; };
const unit = (v: V3): V3 => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };

/** the six sides: normal, corner, the two edges, which face of the block */
const SIDES: [V3, V3, V3, V3, 'top' | 'bottom' | 'sides'][] = [
  [[0, 1, 0], [0, 1, 1], [1, 0, 0], [0, 0, -1], 'top'], [[0, -1, 0], [0, 0, 0], [1, 0, 0], [0, 0, 1], 'bottom'],
  [[0, 0, 1], [0, 0, 1], [1, 0, 0], [0, 1, 0], 'sides'], [[0, 0, -1], [1, 0, 0], [-1, 0, 0], [0, 1, 0], 'sides'],
  [[1, 0, 0], [1, 0, 1], [0, 0, -1], [0, 1, 0], 'sides'], [[-1, 0, 0], [0, 0, 0], [0, 0, 1], [0, 1, 0], 'sides'],
];
/** directions the open sky is looked for in, over a face whose normal is +y */
const LOOKS: V3[] = [[0, 1, 0], ...[0, 1, 2, 3, 4, 5].map((i): V3 => unit([Math.cos(i * 1.047), 0.9, Math.sin(i * 1.047)])), ...[0, 1, 2, 3, 4].map((i): V3 => unit([Math.cos(i * 1.257 + 0.4), 0.28, Math.sin(i * 1.257 + 0.4)]))];
const CUT = 3, TILE = 16, COLS = 8;

/** Work done a little at a time: it may be put down at every yield. */
export type Work<T> = Generator<'wait' | void, T, void>;
/** Blocks to triangles, with their light in the corners. */
function* mesh(v: Vox, s: Setting, atlas: Atlas): Work<{ geo: THREE.BufferGeometry; tex: THREE.CanvasTexture }> {
  const pos: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = [];
  let n0 = 0;
  const names: string[] = [], slot = (n: string): number => { let i = names.indexOf(n); if (i < 0) i = names.push(n) - 1; return i; };
  const up = lin(s.up, s.amb), down = lin(s.down, s.amb), key = lin(s.key.col, s.key.k), kd = unit(s.key.dir);
  const lamps = (s.lamps ?? []).map((l) => ({ ...l, c: lin(l.col, l.k) }));
  const jit: V3[] = [[0, 0, 0], [0.05, 0.02, -0.04], [-0.05, 0.03, 0.03], [0.02, -0.05, 0.05], [-0.03, -0.02, -0.06]].map((j) => unit([kd[0] + j[0], kd[1] + j[1], kd[2] + j[2]]));
  const shine = (x: number, y: number, z: number, n: V3, soft: boolean, out: number[]): void => {
    // (soft: leaves and flowers, lit from every side)
    let sky = 0, all = 0;
    const px = x + n[0] * 0.04, py = y + n[1] * 0.04, pz = z + n[2] * 0.04;
    for (const l of LOOKS) {
      // turn the look so that its +y is the normal
      const d: V3 = n[1] ? [l[0], l[1] * n[1], l[2]] : n[0] ? [l[1] * n[0], l[0], l[2]] : [l[0], l[2], l[1] * n[2]];
      const w = l[1]; all += w;
      if (v.open(px, py, pz, d[0], d[1], d[2], 5)) sky += w;
    }
    const a = sky / all, t = 0.5 + 0.5 * n[1], r: V3 = [0, 0, 0];
    for (let i = 0; i < 3; i++) r[i] = (down[i] + (up[i] - down[i]) * t) * (0.12 + 0.88 * a);
    const nl = soft ? 0.7 : Math.max(0, n[0] * kd[0] + n[1] * kd[1] + n[2] * kd[2]);
    if (nl > 0) { let k = 0; for (const j of jit) if (v.open(px, py, pz, j[0], j[1], j[2], 18)) k++; for (let i = 0; i < 3; i++) r[i] += key[i] * nl * k / jit.length; }
    for (const l of lamps) {
      const dx = l.at[0] - px, dy = l.at[1] - py, dz = l.at[2] - pz, d = Math.hypot(dx, dy, dz);
      if (d > l.r) continue;
      const f = (1 - d / l.r) ** 2, ln = soft ? 0.7 : Math.max(0, (dx * n[0] + dy * n[1] + dz * n[2]) / (d || 1)) * 0.85 + 0.15;
      if (d > 0.9 && !v.open(px, py, pz, dx / d, dy / d, dz / d, d - 0.8)) continue;
      for (let i = 0; i < 3; i++) r[i] += l.c[i] * f * ln;
    }
    out.push(r[0], r[1], r[2]);
  };
  const quad = (o: V3, a: V3, b: V3, n: V3, tile: number, cut: number, soft: boolean, glow: number): void => {
    const at = pos.length / 3, u0 = tile % COLS, v0 = Math.floor(tile / COLS), e = 0.02 / TILE;
    for (let j = 0; j <= cut; j++) for (let i = 0; i <= cut; i++) {
      const p = i / cut, q = j / cut, x = o[0] + a[0] * p + b[0] * q, y = o[1] + a[1] * p + b[1] * q, z = o[2] + a[2] * p + b[2] * q;
      pos.push(x, y, z);
      uv.push(u0 + e + p * (1 - 2 * e), v0 + 1 - e - q * (1 - 2 * e));
      if (glow) col.push(glow, glow, glow);
      // (a hair inside the face, so a corner doesn't look through its neighbour)
      else shine(x - (a[0] + b[0]) * (p + q - 1) * 0.02, y - (a[1] + b[1]) * (q - 0.5) * 0.02, z - (a[2] + b[2]) * (p + q - 1) * 0.02, n, soft, col);
    }
    for (let j = 0; j < cut; j++) for (let i = 0; i < cut; i++) { const k = at + j * (cut + 1) + i, m = k + cut + 1; idx.push(k, k + 1, m + 1, k, m + 1, m); }
  };
  for (let y = -H; y < H; y++) for (let z = -H; z < H; z++) for (let x = -H; x < H; x++) {
    const id = v.get(x, y, z);
    if (!id) continue;
    if ((++n0 & 31) === 0) yield;
    const d = def(id), f = d.faces;
    if (!f) continue;
    const glow = GLOWS[d.name] ?? 0;
    if (CROSS_BLOCKS.has(id) || !d.solid) {
      const t = slot(f.sides), k = 0.854, m = (1 - k) / 2;
      quad([x + m, y, z + m], [k, 0, k], [0, 1, 0], [0, 1, 0], t, 1, true, glow); quad([x + m, y, z + 1 - m], [k, 0, -k], [0, 1, 0], [0, 1, 0], t, 1, true, glow);
      continue;
    }
    for (const [n, o, a, b, side] of SIDES) {
      const q = v.get(x + n[0], y + n[1], z + n[2]);
      if (q && (def(q).opaque && v.wall[v.at(x + n[0], y + n[1], z + n[2])] || q === id && !d.opaque)) continue;
      if (n[2] < 0) continue; // (nobody stands behind it)
      quad([x + o[0], y + o[1], z + o[2]], a, b, n, slot(f[side]), CUT, false, glow);
    }
  }
  const rows = Math.max(1, Math.ceil(names.length / COLS)), sheet = document.createElement('canvas');
  sheet.width = COLS * TILE; sheet.height = rows * TILE;
  const c = sheet.getContext('2d')!;
  names.forEach((n, i) => c.drawImage(atlas.tileCanvas(n), i % COLS * TILE, Math.floor(i / COLS) * TILE));
  for (let i = 0; i < uv.length; i += 2) { uv[i] /= COLS; uv[i + 1] /= rows; }
  const tex = new THREE.CanvasTexture(sheet);
  tex.magFilter = tex.minFilter = THREE.NearestFilter; tex.generateMipmaps = false; tex.flipY = false; tex.colorSpace = THREE.SRGBColorSpace;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  return { geo, tex };
}
/** blocks that shine by themselves, and how bright */
const GLOWS: Record<string, number> = { glowstone: 1.7, lantern: 1.5, shroomlight: 1.6, ink_lantern: 1.35, sea_lantern: 1.5, magma: 1.2 };

const BLOCKS_VERT = `
varying vec2 vUv; varying vec3 vCol; varying float vFar;
void main() { vUv = uv; vCol = color; vec4 p = modelViewMatrix * vec4(position, 1.0); vFar = -p.z; gl_Position = projectionMatrix * p; }`;
const BLOCKS_FRAG = `
uniform sampler2D uMap; uniform vec4 uFog; uniform float uFar;
varying vec2 vUv; varying vec3 vCol; varying float vFar;
void main() {
  vec4 t = texture2D(uMap, vUv);
  if (t.a < 0.35) discard;
  float f = clamp((vFar - uFog.w) / max(0.001, uFar - uFog.w), 0.0, 1.0);
  gl_FragColor = vec4(mix(t.rgb * vCol, uFog.rgb, f * f * (3.0 - 2.0 * f)), 1.0);
}`;
const COPY_VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
/** What is brighter than the screen can show, small and soft. */
const SOFT_FRAG = `
uniform sampler2D uPic; uniform vec2 uPx; uniform float uFirst;
varying vec2 vUv;
void main() {
  vec3 g = vec3(0.0); float w = 0.0;
  if (uFirst > 0.5) { for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) g += max(min(texture2D(uPic, vUv + (vec2(float(x), float(y)) - 1.5) * uPx).rgb, vec3(3.0)) - 0.78, vec3(0.0)); w = 16.0; }
  else for (int i = 0; i < 32; i++) { float a = float(i) * 2.399963, r = sqrt((float(i) + 0.5) / 32.0), k = 1.0 - r * 0.85; g += texture2D(uPic, vUv + vec2(cos(a), sin(a)) * r * 7.0 * uPx).rgb * k; w += k; }
  gl_FragColor = vec4(g / w, 1.0);
}`;
/** The last step: that light laid over the picture, then the curve of the screen. */
const PRINT_FRAG = `
uniform sampler2D uPic; uniform sampler2D uSoft; uniform float uSpill; uniform float uClear;
varying vec2 vUv;
void main() {
  vec4 raw = texture2D(uPic, vUv);
  vec3 c = min(raw.rgb, vec3(4.0));
  if (uSpill > 0.0) c += texture2D(uSoft, vUv).rgb * uSpill;
  c = c * (1.0 + c / 9.0) / (1.0 + c * 0.42) * 1.28; // the brightest roll off softly
  c = mix(12.92 * c, 1.055 * pow(max(c, vec3(1e-5)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
  gl_FragColor = vec4(c, uClear > 0.5 ? raw.a : 1.0);
}`;

/** The coat of every rare colour: moonlight, dark to light. */
const MOON = [[22, 20, 48], [50, 58, 128], [92, 128, 206], [156, 214, 240], [255, 255, 255]];

/** The same skin by moonlight. What shines by itself (eyes, lamps) keeps its own colour. */
function moonlit(map: THREE.Texture, glow: THREE.Texture | null): THREE.Texture {
  const src = map.image as HTMLCanvasElement, c = document.createElement('canvas');
  c.width = src.width; c.height = src.height;
  const x = c.getContext('2d')!;
  x.drawImage(src, 0, 0);
  const im = x.getImageData(0, 0, c.width, c.height), d = im.data;
  const g = glow ? (glow.image as HTMLCanvasElement).getContext('2d')!.getImageData(0, 0, c.width, c.height).data : null;
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3] || (g && g[i] + g[i + 1] + g[i + 2] > 24)) continue;
    const l = Math.min(0.999, Math.pow((d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) / 255, 0.85) * 1.08) * 4, k = Math.floor(l), f = l - k;
    for (let j = 0; j < 3; j++) d[i + j] = MOON[k][j] + (MOON[k + 1][j] - MOON[k][j]) * f;
  }
  x.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false;
  return t;
}

const models = new MobModels();
/** The game's own creature, standing the way the scene asks for. */
function stand(kind: string, form: number, act: string, phase: number, rare: boolean): { mesh: THREE.Group; mats: THREE.MeshLambertMaterial[]; J: Joints | null; own: THREE.Texture[] } {
  const { mesh: m, limbs, mats } = models.build(kind as MobKind, form);
  if (limbs.rig) preview(kind, { joints: limbs.rig, faces: limbs.faces ?? [], meta: { legLen: limbs.legLen } }, form, phase, act);
  for (const x of mats) if (x.userData.glows) x.emissive.setScalar(1);
  const own: THREE.Texture[] = [];
  if (rare) for (const x of mats) if (x.map) own.push(x.map = moonlit(x.map, x.emissiveMap));
  return { mesh: m, mats, J: limbs.rig ?? null, own };
}
/** Free what was built for one picture; the models' own textures and shapes are shared and stay. */
/** (the joints' texture is each creature's own) */
const limp = (m: THREE.Object3D): void => m.traverse((o) => (o as THREE.SkinnedMesh).skeleton?.dispose());
function strike(...o: (THREE.Material | THREE.BufferGeometry | THREE.Texture | null)[]): void { for (const x of o) x?.dispose(); }

function target(gl: THREE.WebGLRenderer, w: number, h: number, depth: boolean, wide = false): THREE.WebGLRenderTarget {
  const fine = gl.extensions.has('EXT_color_buffer_float') || gl.extensions.has('EXT_color_buffer_half_float');
  return new THREE.WebGLRenderTarget(w, h, depth ? { type: fine ? THREE.HalfFloatType : THREE.UnsignedByteType, samples: Math.min(4, gl.capabilities.maxSamples), depthBuffer: true, generateMipmaps: false }
    : { type: wide && fine ? THREE.HalfFloatType : THREE.UnsignedByteType, depthBuffer: false, generateMipmaps: false });
}
/** Run something on the game's renderer and leave it as it was. */
function borrow<T>(gl: THREE.WebGLRenderer, f: () => T): T {
  const to = gl.getRenderTarget(), auto = gl.autoClear, col = gl.getClearColor(new THREE.Color()), a = gl.getClearAlpha(), info = gl.info.autoReset;
  gl.info.autoReset = false;
  try { return f(); } finally { gl.setRenderTarget(to); gl.autoClear = auto; gl.setClearColor(col, a); gl.info.autoReset = info; }
}
/** Have the shaders made in the background before the first picture needs them. */
function* ready(gl: THREE.WebGLRenderer, sc: THREE.Scene, cam: THREE.Camera, t: THREE.WebGLRenderTarget): Work<void> {
  let ok = false;
  void borrow(gl, () => { gl.setRenderTarget(t); return gl.compileAsync(sc, cam); }).then(() => { ok = true; }, () => { ok = true; });
  while (!ok) yield 'wait';
}
const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
function print(gl: THREE.WebGLRenderer, from: THREE.WebGLRenderTarget, spill: number, clear: boolean): Work<Uint8ClampedArray> {
  const w = from.width, h = from.height, to = target(gl, w, h, false), geo = new THREE.PlaneGeometry(2, 2), done: THREE.WebGLRenderTarget[] = [to];
  const pass = (frag: string, u: Record<string, unknown>, out: THREE.WebGLRenderTarget): void => {
    const m = new THREE.ShaderMaterial({ vertexShader: COPY_VERT, fragmentShader: frag, depthTest: false, depthWrite: false, blending: THREE.NoBlending, uniforms: Object.fromEntries(Object.entries(u).map(([k, value]) => [k, { value }])) });
    const sc = new THREE.Scene(); sc.add(new THREE.Mesh(geo, m));
    gl.setRenderTarget(out); gl.render(sc, flat); m.dispose();
  };
  let soft: THREE.Texture | null = null;
  if (spill) {
    const a = target(gl, w >> 2, h >> 2, false, true), b = target(gl, w >> 2, h >> 2, false, true); done.push(a, b);
    pass(SOFT_FRAG, { uPic: from.texture, uPx: new THREE.Vector2(1 / w, 1 / h), uFirst: 1 }, a);
    pass(SOFT_FRAG, { uPic: a.texture, uPx: new THREE.Vector2(4 / w, 4 / h), uFirst: 0 }, b);
    soft = b.texture;
  }
  pass(PRINT_FRAG, { uPic: from.texture, uSoft: soft, uSpill: spill, uClear: clear ? 1 : 0 }, to);
  const px = new Uint8Array(w * h * 4);
  let here: boolean | null = null;
  // the picture comes back when the graphics chip has it, without the game waiting
  void gl.readRenderTargetPixelsAsync(to, 0, 0, w, h, px).then(() => { here = true; }, () => { here = false; });
  return (function* (): Work<Uint8ClampedArray> {
    while (here === null) yield 'wait';
    geo.dispose(); for (const t of done) t.dispose();
    if (!here) throw new Error('no picture');
    const out = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) out.set(px.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4); // (it comes upside down)
    return out;
  })();
}
function canvas(w: number, h: number): [HTMLCanvasElement, Ctx] { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')!]; }

/** One portrait. `unknown`: only the outline of the creature in its place. */
export function* portrait(gl: THREE.WebGLRenderer, atlas: Atlas, s: Setting, kind: string | null, form: number, w: number, h: number, unknown = false, rare = false): Work<HTMLCanvasElement> {
  const v = new Vox();
  s.build(v);
  yield;
  const { geo, tex } = yield* mesh(v, s, atlas), sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(s.fov, w / h, 0.1, 90);
  cam.position.set(...s.eye); cam.lookAt(...s.at); cam.updateMatrixWorld(true);
  if (kind) cam.setViewOffset(w, h, 0, h * (s.raise ?? 0.12), w, h);
  const [skyC, skyX] = canvas(w, h);
  s.sky(skyX, w, h);
  yield;
  const sky = new THREE.CanvasTexture(skyC); sky.colorSpace = THREE.SRGBColorSpace; sky.generateMipmaps = false; sky.minFilter = THREE.LinearFilter;
  sc.background = sky;
  const fog = lin(s.fog?.col ?? 0), mat = new THREE.ShaderMaterial({ vertexShader: BLOCKS_VERT, fragmentShader: BLOCKS_FRAG, vertexColors: true, side: THREE.DoubleSide,
    uniforms: { uMap: { value: tex }, uFog: { value: new THREE.Vector4(...fog, s.fog?.near ?? 80) }, uFar: { value: s.fog?.far ?? 90 } } });
  sc.add(new THREE.Mesh(geo, mat));

  // the creature, in the light of the place and a little more
  const own: { dispose(): void }[] = [];
  let beast: THREE.Object3D | null = null;
  if (kind) {
  const who = s.who, b = stand(kind, form, who.act ?? '', who.phase ?? 0, rare), lift = (s.lift ?? 1) * Math.PI;
  if (b.J) who.pose?.(b.J);
  b.mesh.rotation.order = 'YXZ';
  b.mesh.rotation.set(who.tilt?.[0] ?? 0, Math.PI + who.yaw, who.tilt?.[1] ?? 0);
  b.mesh.position.set(...who.at); b.mesh.scale.setScalar(who.scale ?? 1);
  if (unknown) for (const x of b.mats) { x.color.setHex(0x04050a); x.emissive.setScalar(0); x.emissiveMap = null; }
  sc.add(b.mesh);
  const hemi = new THREE.HemisphereLight(s.up, s.down, s.amb * lift);
  const key = new THREE.DirectionalLight(s.key.col, s.key.k * lift); key.position.set(...s.key.dir);
  const rim = new THREE.DirectionalLight(s.rim.col, s.rim.k * lift); rim.position.set(...s.rim.dir);
  sc.add(hemi, key, rim);
  for (const l of s.lamps ?? []) { const p = new THREE.PointLight(l.col, l.k * lift, l.r, 0.6); p.position.set(...l.at); sc.add(p); }
  // its shadow on what it stands on
  const [shC, shX] = canvas(64, 64), g = shX.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(0,0,0,0.62)'); g.addColorStop(0.5, 'rgba(0,0,0,0.34)'); g.addColorStop(1, 'rgba(0,0,0,0)'); shX.fillStyle = g; shX.fillRect(0, 0, 64, 64);
  const shT = new THREE.CanvasTexture(shC), shM = new THREE.MeshBasicMaterial({ map: shT, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), shG = new THREE.PlaneGeometry(1, 1);
  const box = new THREE.Box3().setFromObject(b.mesh), size = box.getSize(new THREE.Vector3());
  if (v.get(Math.floor(who.at[0]), Math.floor(who.at[1] - 0.1), Math.floor(who.at[2]))) {
    const sh = new THREE.Mesh(shG, shM); sh.rotation.x = -Math.PI / 2; sh.position.set((box.min.x + box.max.x) / 2, who.at[1] + 0.012, (box.min.z + box.max.z) / 2); sh.scale.set(size.x * 1.25, size.z * 1.25, 1); sc.add(sh);
  }
  own.push(shT, shM, shG, ...b.mats, ...b.own); beast = b.mesh;
  }
  yield;
  const t = target(gl, w, h, true);
  yield* ready(gl, sc, cam, t);
  const taken = borrow(gl, () => {
    gl.setClearColor(0x000000, 1); gl.autoClear = true;
    gl.setRenderTarget(t); gl.render(sc, cam);
    const p = print(gl, t, 0.85, false);
    t.dispose();
    return p;
  });
  const px = yield* taken;
  strike(geo, tex, mat, sky);
  for (const o of own) o.dispose();
  if (beast) limp(beast);
  const [out, x] = canvas(w, h), im = x.createImageData(w, h);
  im.data.set(px); x.putImageData(im, 0, 0);
  const p3 = new THREE.Vector3();
  s.over?.(x, w, h, (a, b2, c) => { p3.set(a, b2, c); const far = p3.distanceTo(cam.position); p3.project(cam); return { x: (p3.x + 1) / 2 * w, y: (1 - p3.y) / 2 * h, far }; });
  return out;
}

/** how much of its own colour each one glows with: the dark ones more */
const LIT: Record<string, number> = { spider: 2.6, ink_carp: 0.16, ink_dragon: 1 };
export const TURNS = 36, TURN_COLS = 9;
/** it looks from side to side and never turns its back: how far each way */
const SWING = 0.95;
/** the long ones are shown more from the side */
const LEAN: Record<string, number> = { ink_carp: 0.7, ink_leaper: 0.7, ink_dragon: 0.8 };
/** The orb with the little figure turning in it: TURNS pictures, TURN_COLS to a row. */
export function* turntable(gl: THREE.WebGLRenderer, s: Setting, kind: string, form: number, size: number, unknown = false, rare = false): Work<HTMLCanvasElement> {
  const b = stand(kind, form, '', 0.6, rare);
  if (b.J) s.who.pose?.(b.J);
  if (unknown) for (const x of b.mats) { x.map = null; x.color.setHex(0x59628a); x.emissive.setHex(0x20263c); x.emissiveMap = null; } // (paler than the card it lies on)
  const R = 1, fig = fitFigurine(b.mesh, R), rig = buildOrbRig(R, unknown ? 0x55506a : ORB_GLOW[kind] ?? ORB_IDLE_GLOW, fig), pi = Math.PI;
  // the light in there: the creature glows a little in its own colours, whatever they are
  for (const x of b.mats) if (!unknown && x.map && !x.emissiveMap) { x.emissiveMap = x.map; x.emissive.setScalar(LIT[kind] ?? 0.34); x.needsUpdate = true; }
  rig.floor.color.setHex(unknown ? 0x3b3450 : 0x8a78b8);
  fig.scale.multiplyScalar(Math.min(1.16, s.who.orb ?? 1));
  (rig.halo.material as THREE.SpriteMaterial).opacity = unknown ? 0.25 : 0.7; rig.halo.scale.setScalar(R * 2.9);
  const sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(22.8, 1, 0.1, 30);
  sc.add(rig.root, new THREE.HemisphereLight(0xfffaf4, 0x8a7a6c, 1.5 * pi));
  const key = new THREE.DirectionalLight(0xfff0d8, 1.25 * pi); key.position.set(-1.5, 1.8, 2.2); sc.add(key);
  const rim = new THREE.DirectionalLight(0xf4ecff, 0.9 * pi); rim.position.set(1.6, 1, -2); sc.add(rim);
  cam.position.set(0, 1.5, 5.1); cam.lookAt(0, -0.09, 0);
  const rows = TURNS / TURN_COLS, W = size * TURN_COLS, [out, x] = canvas(W, size * rows);
  const t = target(gl, W, size, true);
  yield* ready(gl, sc, cam, t);
  for (let row = 0; row < rows; row++) {
    yield;
    const px = yield* borrow(gl, () => {
      gl.setClearColor(0x000000, 0); gl.autoClear = false;
      gl.setRenderTarget(t); gl.clear();
      for (let i = 0; i < TURN_COLS; i++) {
        // (the crystal and its setting stay; only the figure turns)
        fig.rotation.y = ((row * TURN_COLS + i) / (TURNS - 1) * 2 - 1) * SWING + (LEAN[kind] ?? 0);
        t.viewport.set(i * size, 0, size, size);
        gl.setRenderTarget(t); gl.render(sc, cam);
      }
      t.viewport.set(0, 0, W, size);
      return print(gl, t, 0, true);
    });
    const im = x.createImageData(W, size);
    im.data.set(px); x.putImageData(im, 0, row * size);
  }
  t.dispose();
  rig.root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && !b.mats.includes(m.material as THREE.MeshLambertMaterial)) strike(m.geometry, ...[m.material].flat().filter((x) => !b.mats.includes(x as THREE.MeshLambertMaterial))); });
  strike(...b.mats, ...b.own); limp(b.mesh);
  return out;
}
