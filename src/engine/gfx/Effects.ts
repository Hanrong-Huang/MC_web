// Pixel-art effects played in the world: blasts, hits, sparkles, rings on the
// ground. The frames are painted beforehand (scripts/bake-effects.mjs) into one
// sheet of colour numbers; here they become cards whose pixels are the size of a
// block's, all in one instanced draw. They work together with Particles.ts, which
// throws the loose bits around them.
//
//   effects.play('crackle', x, y, z);                              // as it comes
//   effects.play('blast', x, y, z, { size: 2, color: 0x7a5cff });  // bigger, recoloured
//   effects.play('sweep', x, y, z, { dx, dz });                    // pointing somewhere
//   effects.play('runes', x, y, z, { time: 4, follow: boss.pos }); // longer, moving along
//
// play() answers false when nothing will show (sheet not here yet, too far, few
// particles wanted), so a caller can fall back on particles alone.

import * as THREE from 'three';
import { ENV, SKY_GLSL, FOG_GLSL, VOLUME_GLSL } from './Env';
import { skyUniforms } from './Sky';
import { OPAQUE_LUT } from '../Blocks';
import { reducedMotion } from '../ease';
import type { World } from '../World';
import { M, Marks } from './Marks';

/** How a card stands. FACE: square to the eye, middle on the spot. UP: upright
 *  on the ground, turned to the eye. FLAT: lying on the ground. SWING: a tilted
 *  plane in front of someone, pointing along dx, dz. */
const FACE = 0, UP = 1, FLAT = 2, SWING = 3;

interface Look {
  stand: number;
  /** drawn as if this much nearer (blocks), so it isn't cut by what it happens at */
  pull?: number;
  /** size by default: 1 = one pixel to a sixteenth of a block, like the blocks */
  size?: number;
  /** fades where it meets walls and ground (default yes) */
  soft?: boolean;
  /** only with Particles at Medium (1) or High (2) */
  from?: 1 | 2;
  /** a wave or a sweep over much of the view: not for people who asked for less motion */
  moves?: boolean;
  /** opening white flash, in frames; always skipped */
  flash?: number;
  /** painted in greys: a colour asked for goes on all of it */
  grey?: boolean;
  /** keep its left and right (it has a direction of its own) */
  sided?: boolean;
  /** when the pool is full it may push an older one out */
  big?: boolean;
}

/** Every effect in the sheet. Those marked * nothing in the game uses yet. */
const LOOKS = {
  blast: { stand: FACE, pull: 2.2, soft: false, flash: 3, big: true },   // fireball in the open air
  plasma: { stand: FACE, pull: 1.6, soft: false, flash: 2, big: true },  // * electric blast
  dark: { stand: FACE, pull: 1.6, soft: false, big: true },              // * a hole that bursts into smoke
  slam: { stand: UP, pull: 0.8, flash: 1, big: true },                   // * something huge hits the ground
  hit: { stand: FACE, pull: 0.7, size: 0.5, sided: true },              // a blow lands
  crit: { stand: FACE, pull: 0.9, size: 0.5, sided: true, big: true },   // a critical one
  block: { stand: FACE, pull: 0.5, size: 0.3, big: true },               // steel on a shield
  claw: { stand: FACE, pull: 0.7, sided: true },                         // * a beast's swipe
  poof: { stand: FACE, pull: 0.5 },                                      // gone in a puff
  splash: { stand: UP, pull: 0.3, soft: false },                         // into the water
  gather: { stand: FACE, pull: 0.8, big: true },                         // light drawn into a point
  burst: { stand: FACE, pull: 0.6, size: 0.8, big: true },               // sparkles thrown out
  zap: { stand: FACE, pull: 0.8, sided: true },                          // * a bolt from the side
  frost: { stand: FACE, pull: 0.6 },                                     // * snow crystals
  strike: { stand: UP, pull: 0.3, size: 2.6, soft: false, big: true },   // lightning out of the clouds
  love: { stand: FACE, pull: 0.6, size: 0.8 },                           // a heart pops out
  shock: { stand: FLAT, grey: true, moves: true, from: 1 },                          // ring over the ground
  dust: { stand: FLAT, from: 1 },                                        // ring of dust
  sweep: { stand: SWING, pull: 0.3, grey: true, soft: false, moves: true, sided: true, big: true }, // a blade's arc
  runes: { stand: FLAT, big: true },                                     // circle of magic
  rising: { stand: UP, pull: 0.5 },                                      // healing, growing
  twinkle: { stand: FACE, pull: 0.3 },                                   // * one small star
  crackle: { stand: FLAT, big: true },                                   // lightning in the ground
  flame: { stand: UP, pull: 0.4 },                                       // a burst of fire
  column: { stand: UP, pull: 0.2, big: true },                           // a shaft of light
} satisfies Record<string, Look>;
export type EffectName = keyof typeof LOOKS;
export const EFFECT_NAMES = Object.keys(LOOKS) as EffectName[];

export interface EffectOptions {
  size?: number;
  /** sRGB hex; the effect's own shades are kept, in this colour */
  color?: number;
  /** where it points: turns flat ones, mirrors the others */
  dx?: number; dz?: number;
  /** seconds from start to end (default: as painted) */
  time?: number;
  /** seconds before it starts; below 0 it starts that far in */
  delay?: number;
  /** 0..1 */
  alpha?: number;
  /** moves along with this (its place is taken as it is now, plus the offset to it) */
  follow?: { x: number; y: number; z: number };
}

const MAX = 64;
const CAPS = [12, 32, MAX];
const FAR = 72;           // blocks: nothing starts further away
const PX = 1 / 16;
const AHEAD = 2.3;        // how far in front of the eye one's own effects stand

const VERT = /* glsl */ `
attribute vec4 iPos;    // anchor, how much nearer its depth is
attribute vec4 iRight;  // one pixel to the right, alpha
attribute vec4 iUp;     // one pixel up, colour row
attribute vec4 iRect;   // frame in the sheet
attribute vec4 iOff;    // frame's corner from the anchor in pixels, soft (1 walls, 2 lies on the ground), 1 = stays at the lens
attribute vec4 iTint;   // linear colour, 0 = as painted
uniform vec3 uKeyCol;
uniform vec3 uFillHigh;
uniform vec3 uTorchCol;
uniform vec3 uSoulCol;
uniform vec3 uAmbient;
uniform vec3 uTintMul;
uniform vec4 uNetherGlow;
uniform vec4 uLightP;
varying vec2 vT;
varying vec3 vWp;
varying vec4 vFog;
flat varying vec4 vRect;
flat varying vec4 vLit;   // the world's light here, alpha
flat varying vec4 vTint;
flat varying vec2 vKind;  // colour row, soft
${VOLUME_GLSL}
${SKY_GLSL}
${FOG_GLSL}
void main() {
  vec2 q = position.xy;
  vec2 px = iOff.xy + q * iRect.zw;
  vec3 wp = iPos.xyz + iRight.xyz * px.x + iUp.xyz * px.y;
  vT = iRect.xy + vec2(q.x, 1.0 - q.y) * iRect.zw;
  vRect = vec4(iRect.xy, iRect.xy + iRect.zw - 1.0);
  vWp = wp;
  vKind = vec2(iUp.w, iOff.z);
  vTint = iTint;
  vec3 mid = iPos.xyz;
  vec3 v = volLight(mid + vec3(0.0, iOff.z > 1.5 ? 0.4 : 0.0, 0.0));
  vec3 l = uKeyCol * 0.62 * smoothstep(0.35, 0.9, v.x) + uFillHigh * (v.x + uNetherGlow.a)
    + mix(uTorchCol, uSoulCol, v.z) * v.y * (1.0 - 0.6 * v.x * uLightP.x) + uNetherGlow.rgb * uNetherGlow.a * 0.25;
  vec3 toV = mid - cameraPosition;
  float d = length(toV);
  // right at the lens it thins out instead of filling the view
  vLit = vec4(max(l, uAmbient) * uTintMul, iRight.w * max(iOff.w, smoothstep(0.25, 1.4, d)));
  vFog = envFog(mid);
  vec4 p = projectionMatrix * viewMatrix * vec4(wp, 1.0);
  float near = min(iPos.w, d * 0.6);
  if (near > 0.0) {
    vec3 e = wp - cameraPosition;
    vec4 n = projectionMatrix * viewMatrix * vec4(wp - e / max(length(e), 0.01) * near, 1.0);
    if (n.w > 0.05) p.z = n.z / n.w * p.w;
  }
  gl_Position = p;
}
`;
const FRAG = /* glsl */ `
uniform highp sampler2D uSheet;
uniform highp sampler2D uPal;
uniform vec4 uLightP;
uniform vec3 uTintMul;
varying vec2 vT;
varying vec3 vWp;
varying vec4 vFog;
flat varying vec4 vRect;
flat varying vec4 vLit;
flat varying vec4 vTint;
flat varying vec2 vKind;
${VOLUME_GLSL}
/** 0 in a wall, half at its face, 1 in the open */
float openAt(vec3 wp) {
  if (uVolOrg.w < 0.5) return 1.0;
  vec3 q = (wp - uVolOrg.xyz) / uVolDim.xyz, e = abs(q - 0.5);
  if (max(e.x, max(e.y, e.z)) > 0.48) return 1.0;
  return textureLod(uVol, q.yxz, 0.0).a;
}
/** the same shade in the asked colour; what is white stays mostly white, unless
 *  the whole effect is painted in greys (vTint.a = 2) */
vec3 recolor(vec3 c) {
  float v = max(c.r, max(c.g, c.b)), w = min(c.r, min(c.g, c.b)) / max(v, 0.001);
  return mix(vTint.rgb, vec3(1.0), w * w * (vTint.a > 1.5 ? 0.2 : 0.85)) * v;
}
void main() {
  int i = int(texelFetch(uSheet, ivec2(clamp(floor(vT), vRect.xy, vRect.zw)), 0).r * 255.0 + 0.5);
  if (i == 0) discard;
  int row = int(vKind.x + 0.5) * 2;
  vec4 c = texelFetch(uPal, ivec2(i, row), 0);      // solid: colour, cover
  vec4 g = texelFetch(uPal, ivec2(i, row + 1), 0);  // light on top, how much the solid part shines
  if (vTint.a > 0.0) {
    c.rgb = recolor(c.rgb);
    g.rgb = recolor(g.rgb);
  }
  float a = vLit.a;
  if (vKind.y > 1.5) a *= smoothstep(0.65, 0.35, openAt(vWp - vec3(0.0, 0.55, 0.0)));
  else if (vKind.y > 0.5) a *= smoothstep(0.5, 0.7, openAt(vWp));
  if (a < 0.004) discard;
  // solid colours stay themselves (the post pass bleaches what is too bright), light gets its lift
  vec3 water = mix(vec3(1.0), uTintMul, 0.6);
  vec3 col = c.rgb * mix(vLit.rgb, water * (1.0 + uLightP.z * 0.12), g.a);
  col = mix(col, vFog.rgb, vFog.a);
  vec3 add = g.rgb * water * (1.0 + uLightP.z * 0.5) * (1.0 - vFog.a);
  // premultiplied, so solid and shining parts share the draw
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
  vec3 solid = gl_FragColor.rgb * c.a;
  gl_FragColor = vec4(add, 1.0);
  #include <colorspace_fragment>
  gl_FragColor = vec4((solid + gl_FragColor.rgb) * a, c.a * a);
}
`;

interface Sheet { width: number; height: number; effects: Record<string, { pal: string; frames: number[] }> }
/** One effect's frames: 6 numbers each (x, y, w, h, corner), and when each ends (s). */
interface Clip { row: number; rects: Int16Array; ends: Float32Array; n: number; look: Look }

const V = new THREE.Vector3(), U = new THREE.Vector3(), W = new THREE.Vector3(), COL = new THREE.Color();
const mod1 = (v: number): number => Math.round(v * 16) / 16;

export class Effects {
  private mesh: THREE.Mesh | null = null;
  private geo!: THREE.InstancedBufferGeometry;
  private mat!: THREE.ShaderMaterial;
  private A = Array.from({ length: 6 }, () => new Float32Array(MAX * 4));
  private attrs: THREE.InstancedBufferAttribute[] = [];
  private span = { start: 0, count: 0 }; // what of them goes up this frame
  private clips: Partial<Record<EffectName, Clip>> = {};
  private loading: Promise<void> | null = null;
  private world: World | null = null;
  private send: (t: THREE.Texture) => void = () => {};
  // what is playing, oldest first
  private clip: (Clip | null)[] = new Array(MAX).fill(null);
  private follow: (EffectOptions['follow'] | null)[] = new Array(MAX).fill(null);
  /** x, y, z, size, r, g, b, tint, t, speed, alpha, mirrored, dir x, dir z, frame, soft (+ 4: around the player, + 8: not known yet) */
  private F = new Float64Array(MAX * 16);
  n = 0;
  private eye = new THREE.Vector3();
  /** the cuts of blades: paint on the blocks' own grid, the same as in the rifts */
  marks: Marks | null = null;
  private hung: THREE.Scene | null = null;
  /** 0 few, 1 some, 2 all */
  level: 0 | 1 | 2 = 2;
  ready = false;

  /** Hang the (empty) mesh in the scene and fetch the sheet; `send` puts a
   *  texture on the graphics card ahead of its first use. */
  attach(scene: THREE.Scene, world: World, send: (t: THREE.Texture) => void): void {
    this.world = world; this.send = send;
    this.clear();
    if (!this.mesh) this.build();
    scene.add(this.mesh!);
    if (this.hung !== scene) { this.marks?.dispose(); this.marks = new Marks(scene); this.hung = scene; }
    this.loading ??= this.load().catch(() => { this.loading = null; }); // offline and not stored: particles alone, try again next world
  }

  private build(): void {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    ['iPos', 'iRight', 'iUp', 'iRect', 'iOff', 'iTint'].forEach((name, i) => {
      const at = new THREE.InstancedBufferAttribute(this.A[i], 4);
      at.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(name, at);
      this.attrs.push(at);
    });
    g.instanceCount = 0;
    this.geo = g;
    const e = ENV, none = new THREE.DataTexture(new Uint8Array(4), 1, 1);
    this.mat = new THREE.ShaderMaterial({
      uniforms: {
        ...skyUniforms(), uFogP: e.uFogP, uMist: e.uMist, uVol: e.uVol, uVolOrg: e.uVolOrg, uVolDim: e.uVolDim,
        uKeyCol: e.uKeyCol, uFillHigh: e.uFillHigh, uTorchCol: e.uTorchCol, uSoulCol: e.uSoulCol, uAmbient: e.uAmbient,
        uTintMul: e.uTintMul, uNetherGlow: e.uNetherGlow, uLightP: e.uLightP, uSheet: { value: none }, uPal: { value: none },
      },
      vertexShader: VERT, fragmentShader: FRAG,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    });
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 7;
    this.mesh.visible = false;
  }

  private async load(): Promise<void> {
    const base = `${import.meta.env.BASE_URL}fx/effects`;
    const [json, img] = await Promise.all([
      fetch(`${base}.json`).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json() as Promise<Sheet>; }),
      fetch(`${base}.png`).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.blob(); }).then(picture),
    ]);
    const tex = new THREE.Texture(img as unknown as HTMLImageElement);
    tex.format = THREE.RedFormat; // one byte a pixel: a colour number
    tex.minFilter = tex.magFilter = THREE.NearestFilter;
    tex.generateMipmaps = false; tex.flipY = false; tex.unpackAlignment = 1;
    tex.needsUpdate = true;
    this.use(json, tex);
  }

  private use(json: Sheet, tex: THREE.Texture): void {
    const pal = new Uint8Array(256 * EFFECT_NAMES.length * 2 * 4);
    EFFECT_NAMES.forEach((name, row) => {
      const e = json.effects[name];
      if (!e) return;
      const b = atob(e.pal), o = row * 2 * 256 * 4;
      for (let i = 0; i < b.length; i++) pal[o + (i & 4 ? 1024 : 0) + ((i >> 3) + 1) * 4 + (i & 3)] = b.charCodeAt(i);
      const n = e.frames.length / 7, rects = new Int16Array(n * 6), ends = new Float32Array(n);
      for (let i = 0, t = 0; i < n; i++) {
        for (let k = 0; k < 6; k++) rects[i * 6 + k] = e.frames[i * 7 + k];
        ends[i] = t += e.frames[i * 7 + 6] / 1000;
      }
      this.clips[name] = { row, rects, ends, n, look: LOOKS[name] };
    });
    const p = new THREE.DataTexture(pal, 256, EFFECT_NAMES.length * 2);
    p.colorSpace = THREE.SRGBColorSpace;
    p.needsUpdate = true;
    this.mat.uniforms.uSheet.value = tex;
    this.mat.uniforms.uPal.value = p;
    this.send(tex); this.send(p);
    this.ready = true;
  }

  /** A blade's arc in front of somebody at (x, y, z), its way along dx, dz; `cross`: the short second stroke of a critical blow. */
  cut(x: number, y: number, z: number, dx: number, dz: number, size = 1, cross = false): void {
    const l = Math.hypot(dx, dz) || 1, s = this.side = -this.side;
    dx /= l; dz /= l;
    this.marks?.add(cross
      ? { kind: M.CUT, x, y, z, dx: -dz * s, dy: 0.9, dz: dx * s, w: 1.7 * size, h: 0.3 * size, bend: 0.25, life: 0.24, color: 0xffd9a0, a: 0.9, grid: 16, dry: 0.3 }
      : { kind: M.CUT, x: x + dx * 1.9, y, z: z + dz * 1.9, dx: -dz * s, dy: -0.12, dz: dx * s, w: 2.7 * size, h: 0.5 * size, bend: 0.75, life: 0.2, color: 0xe6e2d6, a: 0.62, grid: 16, dry: 0.55 });
  }
  private side = 1;

  clear(): void { this.marks?.clear(); this.follow.fill(null); this.clip.fill(null); this.n = 0; }

  play(name: EffectName, x: number, y: number, z: number, o: EffectOptions = {}): boolean {
    const c = this.clips[name], look = c?.look;
    if (!c || !look || this.level < (look.from ?? 0)) return false;
    const e = this.eye;
    if (Math.abs(x - e.x) > FAR || Math.abs(y - e.y) > FAR || Math.abs(z - e.z) > FAR) return false;
    const calm = reducedMotion();
    if (calm && look.moves) return false;
    if (this.n >= CAPS[this.level]) { if (!look.big) return false; this.drop(0); }
    const i = this.n++, F = this.F, k = i * 16;
    this.clip[i] = c;
    this.follow[i] = o.follow ?? null;
    let dx = o.dx ?? 0, dz = o.dz ?? 0, soft = look.soft === false ? 0 : 1;
    const len = Math.hypot(dx, dz), aimed = len > 1e-4;
    if (aimed) { dx /= len; dz /= len; }
    if (look.stand === FLAT) {
      // on the grid of the ground's own pixels, turned in quarters unless it points somewhere
      if (!aimed) { const q = (Math.random() * 4) | 0; dx = [1, 0, -1, 0][q]; dz = [0, 1, 0, -1][q]; }
      if (!o.follow) { x = mod1(x); z = mod1(z); }
      // rims over an edge are left out, where the light volume knows the ground
      soft = this.world && OPAQUE_LUT[this.world.getBlock(Math.floor(x), Math.floor(y - 0.4), Math.floor(z))] ? 2 : 0;
      y += 0.03 + (i % 8) * 0.003;
    }
    else if (look.stand !== SWING) soft += 8; // (whether it is around the player is settled when it first shows)
    const f = o.follow;
    F[k] = f ? x - f.x : x; F[k + 1] = f ? y - f.y : y; F[k + 2] = f ? z - f.z : z;
    F[k + 3] = (look.size ?? 1) * (o.size ?? 1) * PX;
    if (o.color !== undefined) { COL.setHex(o.color); F[k + 4] = COL.r; F[k + 5] = COL.g; F[k + 6] = COL.b; F[k + 7] = look.grey ? 2 : 1; } else F[k + 7] = 0;
    // (no white flash for anybody: an effect opens on its first drawn frame)
    F[k + 8] = look.flash && !o.delay ? c.ends[look.flash - 1] : -(o.delay ?? 0);
    F[k + 9] = o.time ? c.ends[c.n - 1] / o.time : 1;
    F[k + 10] = o.alpha ?? 1;
    F[k + 11] = Math.random() < 0.5 ? 1 : 0; // mirrored at random (sided ones by where they point, if that shows)
    F[k + 12] = dx; F[k + 13] = dz; F[k + 14] = 0; F[k + 15] = soft;
    return true;
  }

  private drop(i: number): void {
    const n = --this.n;
    this.F.copyWithin(i * 16, (i + 1) * 16, (n + 1) * 16);
    for (let j = i; j < n; j++) { this.clip[j] = this.clip[j + 1]; this.follow[j] = this.follow[j + 1]; }
    this.clip[n] = null; this.follow[n] = null;
  }

  /** Move everything on and fill the draw. Call once a frame, after the camera is placed. */
  update(dt: number, cam: THREE.Camera): void {
    this.eye.copy(cam.position);
    const key = ENV.uKeyCol.value;
    this.marks?.update(dt, 0.32 + 0.68 * Math.min(1, Math.max(key.r, key.g) * 0.9));
    if (!this.mesh) return;
    const F = this.F;
    for (let i = 0; i < this.n;) {
      const k = i * 16, c = this.clip[i]!;
      const t = F[k + 8] += dt * (F[k + 8] < 0 ? 1 : F[k + 9]);
      let f = F[k + 14];
      while (f < c.n && t >= c.ends[f]) f++;
      if (f >= c.n) { this.drop(i); continue; }
      F[k + 14] = f;
      i++;
    }
    let m = 0;
    if (this.n) {
      const q = cam.quaternion;
      V.set(1, 0, 0).applyQuaternion(q); U.set(0, 1, 0).applyQuaternion(q); W.set(0, 0, -1).applyQuaternion(q);
      for (let i = 0; i < this.n; i++) if (F[i * 16 + 8] >= 0) this.put(m++, i);
      this.span.count = m * 4;
      for (const a of this.attrs) { a.updateRanges.length = 0; a.updateRanges.push(this.span); a.needsUpdate = true; }
    }
    this.geo.instanceCount = m;
    this.mesh.visible = m > 0;
  }

  private put(m: number, i: number): void {
    const F = this.F, k = i * 16, o = m * 4, c = this.clip[i]!, look = c.look, f = F[k + 14] * 6, R = c.rects, at = this.follow[i];
    const [pos, right, up, rect, off, tint] = this.A;
    const s = F[k + 3], dx = F[k + 12], dz = F[k + 13];
    let rx = V.x, ry = V.y, rz = V.z, ux = U.x, uy = U.y, uz = U.z;
    if (look.stand === UP) {
      // upright, leaning back as it is looked down on
      const h = Math.hypot(rx, rz) || 1, st = Math.min(1, Math.max(0, (Math.abs(W.y) - 0.55) / 0.4)), b = st * st * (3 - 2 * st);
      rx /= h; rz /= h; ry = 0;
      ux *= b; uz *= b; uy = 1 + (uy - 1) * b;
      const l = Math.hypot(ux, uy, uz) || 1; ux /= l; uy /= l; uz /= l;
    } else if (look.stand === FLAT) {
      rx = -dz; ry = 0; rz = dx; ux = dx; uy = 0; uz = dz;
    } else if (look.stand === SWING) {
      // from the hip, rising away from the body, leaning to one side
      rx = -dz; ry = F[k + 11] > 0 ? 0.16 : -0.1; rz = dx; ux = dx * 0.96; uy = 0.28; uz = dz * 0.96;
    }
    let x = F[k] + (at ? at.x : 0), z = F[k + 2] + (at ? at.z : 0), soft = F[k + 15];
    const y = F[k + 1] + (at ? at.y : 0);
    if (soft > 7) {
      // around the player: a card through one's own head can't be seen, so it is kept a little ahead
      const e = this.eye;
      soft = F[k + 15] = soft - 8 + (Math.hypot(x - e.x, z - e.z) < 0.9 && y < e.y + 1 && y > e.y - 3 ? 4 : 0);
    }
    if (soft > 3) {
      soft -= 4;
      const h = Math.hypot(W.x, W.z) || 1, ax = this.eye.x + W.x / h * AHEAD, az = this.eye.z + W.z / h * AHEAD;
      if (Math.hypot(x - this.eye.x, z - this.eye.z) < AHEAD) { x = ax; z = az; }
    }
    // mirrored: at random, or so that it points where it should
    const side = dx * V.x + dz * V.z, flip = look.sided && look.stand === FACE && Math.abs(side) > 0.2 ? side < 0 : F[k + 11] > 0;
    const r = flip ? -s : s;
    pos[o] = x; pos[o + 1] = y; pos[o + 2] = z; pos[o + 3] = look.pull ?? 0;
    right[o] = rx * r; right[o + 1] = ry * r; right[o + 2] = rz * r; right[o + 3] = F[k + 10];
    up[o] = ux * s; up[o + 1] = uy * s; up[o + 2] = uz * s; up[o + 3] = c.row;
    rect[o] = R[f]; rect[o + 1] = R[f + 1]; rect[o + 2] = R[f + 2]; rect[o + 3] = R[f + 3];
    off[o] = R[f + 4]; off[o + 1] = R[f + 5]; off[o + 2] = soft; off[o + 3] = look.stand === SWING ? 1 : 0;
    tint[o] = F[k + 4]; tint[o + 1] = F[k + 5]; tint[o + 2] = F[k + 6]; tint[o + 3] = F[k + 7];
  }
}

/** The sheet's bytes must reach the graphics card as they are: no colour matching. */
async function picture(b: Blob): Promise<ImageBitmap | HTMLImageElement> {
  if (typeof createImageBitmap === 'function') {
    try { return await createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }); } catch { /* older browsers: below */ }
  }
  const img = new Image(), url = URL.createObjectURL(b);
  img.src = url;
  try { await img.decode(); } finally { URL.revokeObjectURL(url); }
  return img;
}

/** Shared instance, like `particles`. */
export const effects = new Effects();
