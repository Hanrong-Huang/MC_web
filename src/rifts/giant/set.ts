// Draws the giant's room: every shape of it (room.ts) in one material, one
// painted texture (paint.ts) and one little volume of light (light.ts). The
// whole room is a few thousand triangles; it is cut into pieces of 48 blocks so
// that what is out of view costs nothing. Things that move (props.ts) are
// shapes too, each a mesh of its own with the same material.

import * as THREE from 'three';
import { TONE_GLSL } from '../../engine/gfx/Env';
import type { Renderer } from '../../engine/Renderer';
import { DIM, HALL, LAMP, lightUp, MOON, NIGHT, ORG, shade, WINDOW } from './light';
import { LAYERS, paintAll, pixels, SIZE } from './paint';
import { FLOOR, M, rnd, SPAN, T, type Room, type Shape } from './room';


// --- getting ready, a little at a time ----------------------------------------------------

let jobs: Generator<void>[] | null = null, painted = false;
/** whose light is in the volume: the room as ever, or as it is on another night (night/) */
let lit = '';
/** Begin painting and lighting while the player is still on the way. */
export function prepare(room: Room, night = ''): void {
  if (jobs && lit === `r${night}`) return;
  lit = `r${night}`;
  jobs = painted ? [lightUp(room.m)] : [paintAll(), lightUp(room.m)]; painted = true;
  const mine = jobs, turn = (): void => {
    const t0 = performance.now();
    while (mine.length) { if (mine[0].next().done) mine.shift(); if (performance.now() - t0 > 4) break; }
    if (mine.length) setTimeout(turn, 24);
  };
  setTimeout(turn, 50);
}
function finish(room: Room, night: string): void {
  if (!jobs || lit !== `r${night}`) prepare(room, night);
  while (jobs!.length) if (jobs![0].next().done) jobs!.shift();
  if (U.uShade.value) U.uShade.value.needsUpdate = true;
}

// --- shapes into triangles -------------------------------------------------------------------

const lin = (c: number): number => Math.pow(c / 255, 2.2);
const E = new THREE.Euler(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), N = new THREE.Vector3();

export class Geo {
  private pos: number[] = []; private nor: number[] = []; private uv: number[] = []; private tx: number[] = []; private mat: number[] = []; private tint: number[] = []; private idx: number[] = [];
  get triangles(): number { return this.idx.length / 3; }
  get count(): number { return this.pos.length / 3; }
  /** the turn of the shape at hand */
  private turn: { x: number; y: number; z: number } | null = null;

  private vert(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number, w: number, h: number, tx: number, ty: number, mx: number, my: number, s: Shape): number {
    P.set(x, y, z); N.set(nx, ny, nz);
    if (this.turn) { const c = this.turn; P.set(x - c.x, y - c.y, z - c.z).applyQuaternion(Q); P.x += c.x; P.y += c.y; P.z += c.z; N.applyQuaternion(Q); }
    this.pos.push(P.x, P.y, P.z); this.nor.push(N.x, N.y, N.z);
    this.uv.push(u, v, w, h); this.tx.push(tx, ty, mx, my);
    this.mat.push(s.t, s.o.print ?? M.NONE);
    const c = s.o.c;
    this.tint.push(lin(c >> 16 & 255), lin(c >> 8 & 255), lin(c & 255), s.o.glow ?? 0);
    return this.pos.length / 3 - 1;
  }
  /** where on the print a place of a face lies (a, b 0..1 from the top left) */
  private print(s: Shape, a: number, b: number, w: number, h: number, out: [number, number]): void {
    const p = s.o.print, n = Math.max(0, s.o.sign ?? 0);
    if (p === M.SIGNS) { out[0] = (n % 8 + a) / 8; out[1] = (Math.floor(n / 8) + b) / 8; } else if (p === M.SPINE) { out[0] = (n % 8 + a) / 8; out[1] = b; } else if (p === M.PRINT) { out[0] = (n % 4 + a) / 4; out[1] = (Math.floor(n / 4) + b) / 4; } else if (p === M.RUG) { out[0] = a; out[1] = b; } else if (p !== undefined && p >= 0) { out[0] = a * w / SPAN[p]; out[1] = b * h / SPAN[p]; } else { out[0] = out[1] = 0; }
  }

  add(s: Shape): void {
    const o = s.o, cx = (s.x0 + s.x1) / 2, cy = (s.y0 + s.y1) / 2, cz = (s.z0 + s.z1) / 2;
    this.turn = null;
    if (o.yaw || o.rx || o.rz) { Q.setFromEuler(E.set(o.rx ?? 0, o.yaw ?? 0, o.rz ?? 0, 'YXZ')); this.turn = { x: cx, y: cy, z: cz }; }
    if (s.form === 'box') this.box(s); else if (s.form === 'ball') this.ball(s, cx, cy, cz); else this.round(s, cx, cy, cz);
  }

  private box(s: Shape): void {
    const { x0, y0, z0, x1, y1, z1, o } = s, k = 1 / (SPAN[s.t] ?? 16), skip = o.skip ?? '', big = Math.floor(rnd(x0, y0, z0) * 64) / 4;
    const face = (n: string, nx: number, ny: number, nz: number, w: number, h: number, at: (a: number, b: number) => [number, number, number]): void => {
      if (skip.includes(n) || w <= 0 || h <= 0) return;
      const swap = (o.up ?? (h > w)) && (s.t === T.GRAIN || s.t === T.BOARDS || s.t === T.CARD || s.t === T.TIN || s.t === T.PAGES), pr: [number, number] = [0, 0], i: number[] = [];
      for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
        const [x, y, z] = at(a, b), u = a * w, v = b * h;
        this.print(s, a, b, w, h, pr);
        i.push(this.vert(x, y, z, nx, ny, nz, u, v, w, h, ((swap ? v : u) + big) * k, ((swap ? u : v) + big * 1.75) * k, pr[0], pr[1], s));
      }
      this.idx.push(i[0], i[2], i[1], i[0], i[3], i[2]);
    };
    // (a runs to the right as you look at the face, b down)
    face('s', 0, 0, 1, x1 - x0, y1 - y0, (a, b) => [x0 + a * (x1 - x0), y1 - b * (y1 - y0), z1]);
    face('n', 0, 0, -1, x1 - x0, y1 - y0, (a, b) => [x1 - a * (x1 - x0), y1 - b * (y1 - y0), z0]);
    face('e', 1, 0, 0, z1 - z0, y1 - y0, (a, b) => [x1, y1 - b * (y1 - y0), z1 - a * (z1 - z0)]);
    face('w', -1, 0, 0, z1 - z0, y1 - y0, (a, b) => [x0, y1 - b * (y1 - y0), z0 + a * (z1 - z0)]);
    face('t', 0, 1, 0, x1 - x0, z1 - z0, (a, b) => [x0 + a * (x1 - x0), y1, z0 + b * (z1 - z0)]);
    if (y0 > FLOOR || !o.skip) face('b', 0, -1, 0, x1 - x0, z1 - z0, (a, b) => [x0 + a * (x1 - x0), y0, z1 - b * (z1 - z0)]);
  }

  /** Drums and rods: a prism of n sides along y, x or z. */
  private round(s: Shape, cx: number, cy: number, cz: number): void {
    const n = s.n, k = 1 / (SPAN[s.t] ?? 16), ax = s.form === 'drum' ? 1 : s.form === 'rodx' ? 0 : 2, L = ax === 1 ? s.y1 - s.y0 : ax === 0 ? s.x1 - s.x0 : s.z1 - s.z0;
    const rx = ax === 0 ? (s.z1 - s.z0) / 2 : (s.x1 - s.x0) / 2, ry = ax === 1 ? (s.z1 - s.z0) / 2 : (s.y1 - s.y0) / 2, sharp = n < 9;
    const put = (c: number, d: number, l: number): [number, number, number] => (ax === 1 ? [cx + c, cy + l, cz + d] : ax === 0 ? [cx + l, cy + d, cz + c] : [cx + c, cy + d, cz + l]);
    const pr: [number, number] = [0, 0], girth = Math.PI * (rx + ry), off = ax === 1 ? 0 : Math.PI / n;
    for (let i = 0; i < n; i++) {
      const u0 = i / n * Math.PI * 2 + off, u1 = (i + 1) / n * Math.PI * 2 + off, um = (u0 + u1) / 2, q: number[] = [];
      for (const [u, t] of [[u0, 1], [u1, 1], [u1, 0], [u0, 0]] as const) {
        const f = t ? s.taper : 1, [x, y, z] = put(Math.cos(u) * rx * f, Math.sin(u) * ry * f, (t - 0.5) * L), a = (u - off) / (Math.PI * 2);
        const m = sharp ? um : u, nn = put(Math.cos(m), Math.sin(m), 0);
        this.print(s, a * 4 % 1.0001, 1 - t, girth, L, pr);
        const g = a * girth, long = s.t === T.GRAIN || s.t === T.PLAIN;
        q.push(this.vert(x, y, z, nn[0] - cx, nn[1] - cy, nn[2] - cz, 99, (1 - t) * L, 198, L, (long ? (1 - t) * L : g) * k, (long ? g : (1 - t) * L) * k, pr[0], pr[1], s));
      }
      // (y up: x, z go round the other way)
      if (ax === 1) this.idx.push(q[0], q[1], q[2], q[0], q[2], q[3]); else if (ax === 0) this.idx.push(q[0], q[1], q[2], q[0], q[2], q[3]); else this.idx.push(q[0], q[2], q[1], q[0], q[3], q[2]);
    }
    for (const t of [1, 0]) {
      if (t === 0 && ax === 1 && s.y0 <= FLOOR) continue;
      const nn = put(0, 0, t ? 1 : -1), f = t ? s.taper : 1, [x, y, z] = put(0, 0, (t - 0.5) * L);
      this.print(s, 0.5, 0.5, rx * 2, ry * 2, pr);
      const c = this.vert(x, y, z, nn[0] - cx, nn[1] - cy, nn[2] - cz, 99, 99, 198, 198, 0, 0, pr[0], pr[1], s), ring: number[] = [];
      for (let i = 0; i < n; i++) {
        const u = i / n * Math.PI * 2 + off, a = Math.cos(u), b = Math.sin(u), [px, py, pz] = put(a * rx * f, b * ry * f, (t - 0.5) * L);
        this.print(s, 0.5 + a * 0.5, 0.5 + b * 0.5, rx * 2, ry * 2, pr);
        ring.push(this.vert(px, py, pz, nn[0] - cx, nn[1] - cy, nn[2] - cz, 99, 0.3, 198, 198, a * rx * f * k, b * ry * f * k, pr[0], pr[1], s));
      }
      for (let i = 0; i < n; i++) { const a = ring[i], b = ring[(i + 1) % n]; if ((t === 1) === (ax === 2)) this.idx.push(c, a, b); else this.idx.push(c, b, a); }
    }
  }

  private ball(s: Shape, cx: number, cy: number, cz: number): void {
    const n = s.n, h = Math.max(4, n >> 1), r = (s.x1 - s.x0) / 2, k = 1 / (SPAN[s.t] ?? 16), rows: number[][] = [], pr: [number, number] = [0, 0];
    for (let j = 0; j <= h; j++) {
      const v = j / h * Math.PI, row: number[] = [];
      for (let i = 0; i <= n; i++) { const u = i / n * Math.PI * 2, x = Math.sin(v) * Math.cos(u), y = Math.cos(v), z = Math.sin(v) * Math.sin(u); this.print(s, i / n * 4 % 1.0001, j / h, r * 6, r * 3, pr); row.push(this.vert(cx + x * r, cy + y * r, cz + z * r, x, y, z, 99, 99, 198, 198, u * r * k, v * r * k, pr[0], pr[1], s)); }
      rows.push(row);
    }
    for (let j = 0; j < h; j++) for (let i = 0; i < n; i++) this.idx.push(rows[j][i], rows[j][i + 1], rows[j + 1][i + 1], rows[j][i], rows[j + 1][i + 1], rows[j + 1][i]);
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Int8BufferAttribute(this.nor.map((v) => Math.round(v * 127)), 3, true));
    g.setAttribute('aUv', new THREE.Float32BufferAttribute(this.uv, 4));
    g.setAttribute('aTx', new THREE.Float32BufferAttribute(this.tx, 4));
    g.setAttribute('aMat', new THREE.Int8BufferAttribute(this.mat, 2));
    g.setAttribute('aTint', new THREE.Float32BufferAttribute(this.tint, 4));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    return g;
  }
}

// --- the one material ---------------------------------------------------------------------------

const c3 = (r: number, g: number, b: number): { value: THREE.Color } => ({ value: new THREE.Color(r, g, b) });
const v3 = (v: readonly number[]): { value: THREE.Vector3 } => ({ value: new THREE.Vector3(v[0], v[1], v[2]) });
/** What the level turns up and down. (All colours linear.) */
export const U = {
  uTex: { value: null as THREE.Texture | null }, uShade: { value: null as THREE.Texture | null },
  uOrg: v3(ORG), uDim: v3([DIM[0] * 2, DIM[1] * 2, DIM[2] * 2]),
  uMoonDir: v3(MOON), uMoon: c3(0.62, 0.86, 1.25), uLampAt: v3(LAMP), uLamp: c3(2.7, 1.55, 0.72), uDimAt: v3(NIGHT), uDimCol: c3(1.5, 0.62, 0.36), uHallAt: v3(HALL), uHall: c3(1.5, 0.95, 0.5),
  uSky: c3(0.19, 0.245, 0.38), uGround: c3(0.1, 0.09, 0.13),
  uAir: c3(0.03, 0.045, 0.085), uAirP: { value: new THREE.Vector2(26, 190) },
  /** a flash outside; how hard it rains */
  uFlash: { value: 0 }, uRain: { value: 1 }, uT: { value: 0 },
  /** a light that goes along with you, where the camera stands back; inside the cat it is the only one */
  uIn: v3([0, 0, 0]), uInCol: c3(1.5, 0.85, 0.4), uYou: c3(0, 0, 0),
  /** two eyes in the dark (night/): where (x, z), which way, half how wide; how far each ray gets at three heights */
  uEye: { value: new THREE.Vector4() }, uEyeCol: c3(0, 0, 0), uEyeReach: { value: 30 }, uEyeFar: { value: null as THREE.Texture | null },
};
const VERT = /* glsl */ `
attribute vec4 aUv; attribute vec4 aTx; attribute vec2 aMat; attribute vec4 aTint;
varying vec4 vUv; varying vec4 vTx; varying vec3 vWp; varying vec3 vN; varying vec4 vTint;
flat varying vec2 vMat;
void main() {
  vec4 p = vec4(position, 1.0); vec3 n = normal;
  #ifdef USE_INSTANCING
    p = instanceMatrix * p; n = mat3(instanceMatrix) * n;
  #endif
  p = modelMatrix * p; vWp = p.xyz; vN = normalize(mat3(modelMatrix) * n);
  vUv = aUv; vTx = aTx; vTint = aTint; vMat = aMat;
  #ifdef USE_INSTANCING_COLOR
    vTint.rgb *= instanceColor.rgb;
  #endif
  gl_Position = projectionMatrix * viewMatrix * p;
}`;
/** the light of the room at a place, for a face looking along n */
export const ROOM_LIGHT = /* glsl */ `
uniform highp sampler3D uShade;
uniform vec3 uOrg; uniform vec3 uDim; uniform vec3 uMoonDir; uniform vec3 uMoon; uniform vec3 uLampAt; uniform vec3 uLamp; uniform vec3 uDimAt; uniform vec3 uDimCol; uniform vec3 uHallAt; uniform vec3 uHall;
uniform vec3 uSky; uniform vec3 uGround; uniform vec3 uIn; uniform vec3 uInCol; uniform vec3 uYou; uniform float uFlash; uniform float uRain; uniform float uT;
uniform vec4 uEye; uniform vec3 uEyeCol; uniform float uEyeReach; uniform sampler2D uEyeFar;
float pane(vec3 p) { // through which part of the window does the moon come, and how wet is the glass there
  float t = (${WINDOW.x.toFixed(1)} - p.x) / uMoonDir.x;
  vec2 q = vec2(p.z + uMoonDir.z * t, p.y + uMoonDir.y * t) - vec2(${WINDOW.z0.toFixed(1)}, ${WINDOW.y0.toFixed(1)});
  vec2 s = vec2(${(WINDOW.z1 - WINDOW.z0).toFixed(1)}, ${(WINDOW.y1 - WINDOW.y0).toFixed(1)});
  vec2 g = abs(fract(q / s * vec2(2.0, 2.0)) - 0.5) * s * 0.5; // away from the middle of each of four panes
  vec2 e = s * 0.25 - 0.9 - g;
  float soft = 0.35 + t * 0.012;
  float m = smoothstep(-soft, soft, min(e.x, e.y)) * step(0.0, q.x) * step(q.x, s.x) * step(0.0, q.y) * step(q.y, s.y);
  float w = sin(q.x * 1.7 + sin(q.y * 0.8 + uT * 1.1) * 1.6) * sin(q.y * 0.9 + uT * 2.3 + q.x * 0.4);
  return m * (1.0 + uRain * 0.34 * w);
}
vec3 roomLight(vec3 p, vec3 n) {
  if (p.x > 270.0) { // inside the cat
    vec3 v = uIn - p; float d = dot(v, v);
    return vec3(0.1, 0.055, 0.05) + uInCol * (0.3 + 0.7 * max(dot(n, v) * inversesqrt(d + 0.01), 0.0)) / (1.0 + d * 0.018);
  }
  if (p.x > 130.2) return mix(uGround, uSky, n.y * 0.5 + 0.5) * 1.15 + uMoon * 0.42 * max(dot(n, uMoonDir), 0.0); // out before the window
  vec4 s = texture(uShade, (p + n * 1.3 - uOrg) / uDim);
  float open = 0.26 + 0.74 * s.b * s.b;
  vec3 l = mix(uGround, uSky, n.y * 0.5 + 0.5) * open * (1.0 + uFlash * 2.5 * max(0.3, n.x));
  if (p.z > 106.0) { vec3 h = uHallAt - p; float d = dot(h, h); return l + uHall * s.a * (0.3 + 0.7 * max(dot(n, h) * inversesqrt(d), 0.0)) / (1.0 + d * 0.0011); }
  float nm = max(dot(n, uMoonDir), 0.0);
  if (s.r * nm > 0.01) l += uMoon * (1.0 + uFlash * 1.5) * s.r * nm * pane(p);
  vec3 v = uIn - p; float d = dot(v, v);
  if (uYou.r > 0.0) l += uYou * (0.35 + 0.65 * max(dot(n, v) * inversesqrt(d + 0.01), 0.0)) / (1.0 + d * 0.011);
  v = uLampAt - p; d = dot(v, v);
  l += uLamp * s.g * (0.2 + 0.8 * max(dot(n, v) * inversesqrt(d), 0.0)) / (1.0 + d * 0.0042);
  v = uDimAt - p; d = dot(v, v);
  l += uDimCol * s.a * (0.25 + 0.75 * max(dot(n, v) * inversesqrt(d), 0.0)) / (1.0 + d * 0.01);
  if (uEyeCol.r > 0.0) {
    vec2 e = p.xz - uEye.xy; d = length(e);
    float a = mod(atan(-e.x, -e.y) - uEye.z + 9.42478, 6.28319) - 3.14159, u = 0.5 - 0.5 * a / uEye.w, y = p.y - ${FLOOR.toFixed(1)};
    if (u > 0.0 && u < 1.0 && d < uEyeReach) {
      float far = texture2D(uEyeFar, vec2(u, y < 0.9 ? 0.17 : y < 3.4 ? 0.5 : 0.83)).r;
      float k = smoothstep(far + 0.7, far + 0.25, d) * smoothstep(0.0, 0.07, u) * smoothstep(1.0, 0.93, u) * smoothstep(uEyeReach, uEyeReach * 0.7, d) * smoothstep(10.0, 5.0, y);
      l += uEyeCol * k * (0.4 + 0.6 * max(n.y * 0.7 - dot(n.xz, e) / max(d, 0.1), 0.0)) / (0.75 + d * d * 0.0035);
    }
  }
  return l;
}`;
const FRAG = /* glsl */ `
precision highp sampler2DArray;
varying vec4 vUv; varying vec4 vTx; varying vec3 vWp; varying vec3 vN; varying vec4 vTint;
flat varying vec2 vMat;
uniform sampler2DArray uTex;
uniform vec3 uAir; uniform vec2 uAirP;
${ROOM_LIGHT}
${TONE_GLSL}
void main() {
  float g = texture(uTex, vec3(vTx.xy, vMat.x)).r * 1.275;
  vec3 c = vTint.rgb;
  if (vMat.y > -0.5) { vec4 m = texture(uTex, vec3(vTx.zw, vMat.y)); c = mix(c, m.rgb * m.rgb, m.a); }
  c *= g * g;
  vec2 e = min(vUv.xy, vUv.zw - vUv.xy);
  float rim = min(e.x, e.y);
  c *= 1.0 + 0.32 * smoothstep(0.14, 0.05, rim) - 0.12 * smoothstep(0.34, 0.14, rim); // worn edges
  vec3 n = normalize(vN);
  c *= roomLight(vWp, n) + vTint.a * 2.6;
  float d = distance(vWp, cameraPosition);
  c = mix(c, uAir, 0.86 * smoothstep(uAirP.x, uAirP.y, d));
  #ifndef POST
  c = shoulder(c);
  #endif
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}`;

let mat: THREE.ShaderMaterial | null = null, instMat: THREE.ShaderMaterial | null = null;
const known = new WeakSet<Renderer>();
/** The room's material (another copy of it for instanced things). */
export function roomMat(renderer: Renderer, many = false): THREE.ShaderMaterial {
  if (!mat) {
    const tex = new THREE.DataArrayTexture(pixels, SIZE, SIZE, LAYERS);
    tex.format = THREE.RGBAFormat; tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestMipmapLinearFilter; tex.generateMipmaps = true;
    tex.anisotropy = renderer.phone ? 1 : 4;
    tex.needsUpdate = true;
    const vol = new THREE.Data3DTexture(shade, DIM[0], DIM[2], DIM[1]);
    vol.format = THREE.RGBAFormat; vol.minFilter = vol.magFilter = THREE.LinearFilter; vol.needsUpdate = true;
    U.uTex.value = tex; U.uShade.value = vol;
    // (the volume lies on its side: x, z, y)
    const frag = FRAG.replace('texture(uShade, (p + n * 1.3 - uOrg) / uDim)', 'texture(uShade, ((p + n * 1.3 - uOrg) / uDim).xzy)');
    const make = (): THREE.ShaderMaterial => new THREE.ShaderMaterial({ uniforms: U as unknown as Record<string, THREE.IUniform>, vertexShader: VERT, fragmentShader: frag });
    mat = make(); instMat = make();
  }
  if (!known.has(renderer)) { known.add(renderer); renderer.addMaterial(mat); renderer.addMaterial(instMat!); }
  return many ? instMat! : mat;
}

/** Shapes round (0, 0, 0) into a thing that can be moved. */
export function thing(renderer: Renderer, shapes: Shape[]): THREE.Mesh {
  const g = new Geo();
  for (const s of shapes) g.add(s);
  return new THREE.Mesh(g.build(), roomMat(renderer));
}

const PIECE = 48;
export class RoomSet {
  readonly root = new THREE.Group();
  triangles = 0;

  constructor(private scene: THREE.Scene, renderer: Renderer, room: Room, night = '') {
    finish(room, night);
    const m = roomMat(renderer), pieces = new Map<string, Geo>();
    for (const s of room.shapes) {
      const k = `${Math.floor((s.x0 + s.x1) / 2 / PIECE)},${Math.floor((s.z0 + s.z1) / 2 / PIECE)}`;
      let g = pieces.get(k);
      if (!g) pieces.set(k, g = new Geo());
      g.add(s);
    }
    for (const g of pieces.values()) {
      const o = new THREE.Mesh(g.build(), m);
      o.matrixAutoUpdate = false;
      this.triangles += g.triangles;
      this.root.add(o);
    }
    scene.add(this.root);
  }
  dispose(): void { this.scene.remove(this.root); for (const o of this.root.children) (o as THREE.Mesh).geometry.dispose(); }
}
