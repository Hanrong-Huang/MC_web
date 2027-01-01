// The picture after the world is drawn ("Effects" in the video settings): the
// frame goes to a high-range target first, bright things bleed a soft glow, a
// low sun throws shafts of light, then one last pass rolls the highlights off,
// grades the colours by the hour and place and darkens the corners a little.
//
// Phones get the same look from a shorter chain (`lite`). Their GPUs draw in
// tiles, and every change of target costs a trip of the whole picture to memory
// and back, whatever its size; that, not the pixels, is what made effects slow
// there. So a frame changes target four times instead of nine: the glow and the
// shafts take turns, two small passes a frame, and edges are smoothed in the
// last pass instead of with several samples a pixel. Colours take 32 bits a
// pixel instead of 64, and nothing that won't be read again is written out.

import * as THREE from 'three';
import { ENV, TONE_GLSL } from './Env';
import { SOUND_GLSL } from './TerrainShader';

const VERT = 'varying vec2 vU; void main() { vU = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';

/** soft-kneed bright pass + first downsample; weighting by brightness keeps a
 *  single hot pixel from flickering */
const BRIGHT = /* glsl */ `
uniform sampler2D src;
uniform vec2 px;
varying vec2 vU;
${SOUND_GLSL}
vec3 take(vec2 o) {
  vec3 c = texture2D(src, vU + o * px).rgb;
  if (!sound(c)) return vec3(0.0);
  c = clamp(c, 0.0, 24.0);
  float l = max(c.r, max(c.g, c.b));
  float k = clamp(l - 0.75, 0.0, 0.7);
  return c * max(k * k * 0.72, l - 1.1) / max(l, 0.001);
}
void main() {
  vec3 s = vec3(0.0); float w = 0.0;
  for (int i = 0; i < 4; i++) {
    vec3 c = take(vec2(i & 1, i >> 1) * 2.0 - 1.0);
    float k = 1.0 / (1.0 + max(c.r, max(c.g, c.b)));
    s += c * k; w += k;
  }
  gl_FragColor = vec4(s / w, 1.0);
}
`;
const DOWN = /* glsl */ `
uniform sampler2D src;
uniform vec2 px;
varying vec2 vU;
void main() {
  vec3 c = texture2D(src, vU).rgb * 4.0;
  c += texture2D(src, vU + px * vec2(-1.0, -1.0)).rgb + texture2D(src, vU + px * vec2(1.0, -1.0)).rgb;
  c += texture2D(src, vU + px * vec2(-1.0, 1.0)).rgb + texture2D(src, vU + px * vec2(1.0, 1.0)).rgb;
  gl_FragColor = vec4(c / 8.0, 1.0);
}
`;
const UP = /* glsl */ `
uniform sampler2D src;
uniform vec2 px;
uniform float k;
varying vec2 vU;
void main() {
  vec3 c = texture2D(src, vU + px * vec2(-2.0, 0.0)).rgb + texture2D(src, vU + px * vec2(2.0, 0.0)).rgb;
  c += texture2D(src, vU + px * vec2(0.0, -2.0)).rgb + texture2D(src, vU + px * vec2(0.0, 2.0)).rgb;
  c += 2.0 * (texture2D(src, vU + px * vec2(-1.0, 1.0)).rgb + texture2D(src, vU + px * vec2(1.0, 1.0)).rgb
    + texture2D(src, vU + px * vec2(-1.0, -1.0)).rgb + texture2D(src, vU + px * vec2(1.0, -1.0)).rgb);
  gl_FragColor = vec4(c / 12.0 * k, 1.0);
}
`;
/** phones: one wide, round blur in place of the walk up through the sizes */
const WIDE = /* glsl */ `
uniform sampler2D src;
uniform vec2 px;
varying vec2 vU;
void main() {
  vec3 c = texture2D(src, vU).rgb * 0.16;
  for (int i = 0; i < 6; i++) {
    float a = float(i) * 1.0471976;
    c += texture2D(src, vU + vec2(cos(a), sin(a)) * px * 1.5).rgb * 0.085;
    c += texture2D(src, vU + vec2(cos(a + 0.52), sin(a + 0.52)) * px * 3.6).rgb * 0.055;
  }
  gl_FragColor = vec4(c, 1.0);
}
`;
const RAYS = (n: number): string => /* glsl */ `
uniform sampler2D src;
uniform vec3 sun; // screen position, reach
varying vec2 vU;
void main() {
  vec2 d = (sun.xy - vU) * 0.92 / ${n}.0, p = vU;
  float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  p += d * n;
  vec3 c = vec3(0.0); float w = 1.0;
  for (int i = 0; i < ${n}; i++) {
    vec3 s = texture2D(src, clamp(p, 0.0, 1.0)).rgb;
    c += min(s, 3.0) * w;
    w *= ${Math.pow(0.93, 22 / n).toFixed(4)}; p += d;
  }
  float far = 1.0 - smoothstep(0.1, sun.z, length((vU - sun.xy) * vec2(1.6, 1.0)));
  gl_FragColor = vec4(c / ${n}.0 * far, 1.0);
}
`;
const FINAL = /* glsl */ `
uniform sampler2D src;
uniform sampler2D bloom;
uniform sampler2D rays;
uniform float uBloom;
uniform vec3 uRays;
uniform vec4 uGrade;  // exposure, saturation, contrast, vignette
uniform vec3 uTint;
uniform vec3 uShadow; // colour of the darks
varying vec2 vU;
${TONE_GLSL}
${SOUND_GLSL}
vec3 clean(vec3 c) { return sound(c) ? clamp(c, 0.0, 60000.0) : vec3(0.0); }
// a pixel that came out as no colour at all takes its neighbours', never black
vec3 mend(vec2 u) {
  ivec2 size = textureSize(src, 0), at = ivec2(u * vec2(size));
  vec3 c = vec3(0.0); float n = 0.0;
  for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) {
    vec3 q = texelFetch(src, clamp(at + ivec2(x, y), ivec2(0), size - 1), 0).rgb;
    float w = sound(q) ? 1.0 / float(1 + x * x + y * y) : 0.0;
    if (w > 0.0) { c += max(q, 0.0) * w; n += w; }
  }
  return c / max(n, 0.001);
}
#ifdef LITE
uniform vec2 px;
float lum(vec2 o) { float l = dot(clean(texture2D(src, vU + o * px).rgb), vec3(0.3, 0.59, 0.11)); return sqrt(l / (1.0 + l)); }
// block edges without the stairs: along an edge, take a little from both ways
vec3 edges(vec3 c) {
  float a = lum(vec2(-1.0, -1.0)), b = lum(vec2(1.0, -1.0)), d = lum(vec2(-1.0, 1.0)), e = lum(vec2(1.0, 1.0));
  float m = lum(vec2(0.0));
  float lo = min(m, min(min(a, b), min(d, e))), hi = max(m, max(max(a, b), max(d, e)));
  if (hi - lo < max(0.06, hi * 0.14)) return c;
  vec2 dir = vec2((d + e) - (a + b), (a + d) - (b + e));
  float small = 1.0 / (min(abs(dir.x), abs(dir.y)) + max((a + b + d + e) * 0.03, 0.008));
  dir = clamp(dir * small, -6.0, 6.0) * px;
  vec3 n = 0.5 * (clean(texture2D(src, vU + dir * -0.1667).rgb) + clean(texture2D(src, vU + dir * 0.1667).rgb));
  vec3 w = 0.5 * n + 0.25 * (clean(texture2D(src, vU + dir * -0.5).rgb) + clean(texture2D(src, vU + dir * 0.5).rgb));
  float l = dot(w, vec3(0.3, 0.59, 0.11)); l = sqrt(l / (1.0 + l));
  return l < lo || l > hi ? n : w;
}
#endif
void main() {
  vec3 c = texture2D(src, vU).rgb;
  c = sound(c) ? clean(c) : mend(vU);
#ifdef LITE
  c = edges(c);
  // (the glow right at the light: the passes below only have it spread out)
  float top = max(c.r, max(c.g, c.b)), over = clamp(top - 0.75, 0.0, 0.7);
  c += min(c, 24.0) * (max(over * over * 0.72, top - 1.1) / max(top, 0.001)) * uBloom;
#endif
  c += texture2D(bloom, vU).rgb * uBloom;
  if (uRays.r > 0.0) c += texture2D(rays, vU).rgb * uRays;
  c *= uGrade.x * uTint;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(l), c, uGrade.y);
  // keep bright saturated lights (lava, lamps) from turning into flat colour
  float hot = max(max(c.r, max(c.g, c.b)) - 1.0, 0.0);
  c = max(mix(c, vec3(max(c.r, max(c.g, c.b))), hot / (hot + 7.0) * 0.7), 0.0);
  c = shoulder(c);
  c += uShadow * (1.0 - smoothstep(0.0, 0.22, l));
  c = sRGBTransferOETF(vec4(c, 1.0)).rgb;
  c = mix(c, c * c * (3.0 - 2.0 * c), uGrade.z);
  vec2 q = vU - 0.5;
  c *= 1.0 - uGrade.w * smoothstep(0.12, 0.62, dot(q, q) * 1.35);
  float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  gl_FragColor = vec4(c + (n - 0.5) / 255.0, 1.0);
}
`;


export interface Grade {
  exposure: number; saturation: number; contrast: number; vignette: number;
  bloom: number; rays: THREE.Color; tint: THREE.Color; shadow: THREE.Color;
}

export class Post {
  readonly grade: Grade = {
    exposure: 1, saturation: 1.05, contrast: 0.12, vignette: 0.2, bloom: 0.5,
    rays: new THREE.Color(0, 0, 0), tint: new THREE.Color(1, 1, 1), shadow: new THREE.Color(0, 0, 0),
  };
  /** the sun on screen (0..1, y up); z > 0 while it is in front of the camera */
  readonly sun = new THREE.Vector3(0.5, 0.5, 0);
  private target: THREE.WebGLRenderTarget | null = null;
  private mips: THREE.WebGLRenderTarget[] = [];
  private ray: THREE.WebGLRenderTarget | null = null;
  private scene = new THREE.Scene();
  private cam = new THREE.Camera();
  private quad: THREE.Mesh;
  private bright = this.pass(BRIGHT);
  private down = this.pass(DOWN);
  private up = this.pass(UP, { k: { value: 1 } });
  private wide = this.pass(WIDE);
  private turn = 0;
  private rays: THREE.ShaderMaterial;
  private readonly levels: number;
  /** smooth block edges (several samples a pixel) */
  smooth = true;
  private fresh = true;
  private sampled = 0;
  /** the way a phone keeps its colours: set once it is known to work */
  private packed: boolean | null = null;
  private readonly rayOpts = { sun: { value: new THREE.Vector3() } };
  private final = this.pass(FINAL, {
    bloom: { value: null }, rays: { value: null }, uBloom: { value: 0.5 }, uRays: { value: new THREE.Color() },
    uGrade: { value: new THREE.Vector4() }, uTint: { value: new THREE.Color() }, uShadow: { value: new THREE.Color() }, uStill: ENV.uStill,
  });

  constructor(private gl: THREE.WebGLRenderer, private readonly lite = false) {
    this.rays = this.pass(RAYS(lite ? 10 : 22), this.rayOpts);
    this.levels = lite ? 3 : 5;
    if (lite) this.final.defines = { LITE: '' };
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.quad = new THREE.Mesh(g, this.final);
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
    this.up.blending = THREE.AdditiveBlending;
    this.up.transparent = true;
  }

  private pass(frag: string, extra: Record<string, THREE.IUniform> = {}): THREE.ShaderMaterial {
    return new THREE.ShaderMaterial({
      uniforms: { src: { value: null }, px: { value: new THREE.Vector2() }, ...extra },
      vertexShader: VERT, fragmentShader: frag, depthTest: false, depthWrite: false, toneMapped: false,
    });
  }

  /** Can this GPU blend into a half-float target? */
  static supported(gl: THREE.WebGLRenderer): boolean {
    return gl.extensions.has('EXT_color_buffer_float') || gl.extensions.has('EXT_color_buffer_half_float');
  }

  private fit(w: number, h: number): void {
    // four samples up to about full HD, two above that (a sharp screen hides the rest)
    const samples = this.smooth ? Math.min(this.gl.capabilities.maxSamples, this.lite || w * h > 3.4e6 ? 2 : 4) : 0;
    if (this.target && this.target.width === w && this.target.height === h && this.sampled === samples) return;
    this.free();
    this.sampled = samples;
    this.packed ??= this.lite && this.canPack();
    const o = { ...(this.packed ? { format: THREE.RGBFormat, type: THREE.UnsignedInt101111Type } as const : { type: THREE.HalfFloatType } as const), generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter } as const;
    this.target = new THREE.WebGLRenderTarget(w, h, { ...o, samples, depthBuffer: true, resolveDepthBuffer: false });
    this.fresh = true;
    let mw = this.lite ? w >> 1 : w, mh = this.lite ? h >> 1 : h;
    for (let i = 0; i < this.levels; i++) {
      // (a phone's third is as large as its second: the wide blur of it)
      if (!this.lite || i < 2) { mw = Math.max(1, mw >> 1); mh = Math.max(1, mh >> 1); }
      this.mips.push(new THREE.WebGLRenderTarget(mw, mh, { ...o, depthBuffer: false }));
    }
    this.ray = new THREE.WebGLRenderTarget(Math.max(1, w >> (this.lite ? 3 : 2)), Math.max(1, h >> (this.lite ? 3 : 2)), { ...o, depthBuffer: false });
  }

  /** Can this GPU draw into three small floats packed in 32 bits? */
  private canPack(): boolean {
    const gl = this.gl.getContext() as WebGL2RenderingContext;
    if (!gl.getExtension('EXT_color_buffer_float')) return false;
    const tex = gl.createTexture(), fb = gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R11F_G11F_B10F, 4, 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.deleteFramebuffer(fb); gl.deleteTexture(tex);
    this.gl.resetState();
    return ok;
  }

  /** The target to draw the world into, sized to the canvas. */
  begin(): THREE.WebGLRenderTarget {
    const c = this.gl.domElement;
    this.fit(Math.max(1, c.width), Math.max(1, c.height));
    return this.target!;
  }

  private draw(m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null): void {
    this.quad.material = m;
    this.gl.setRenderTarget(to);
    if (this.lite && to) this.forget(false);
    this.gl.render(this.scene, this.cam);
  }

  /** What the bound target holds (or its depth) won't be read: a tiled GPU then
   *  neither fetches it from memory nor writes it back. */
  private forget(depth: boolean): void {
    const gl = this.gl.getContext() as WebGL2RenderingContext;
    gl.invalidateFramebuffer(gl.FRAMEBUFFER, [depth ? gl.DEPTH_ATTACHMENT : gl.COLOR_ATTACHMENT0]);
  }

  /** From the world's target: the glow into the first of `mips`, the shafts into `ray`. */
  private glow(shafts: boolean): void {
    const src = this.target!, m = this.mips;
    this.bright.uniforms.src.value = src.texture;
    // (four taps between texels: they cover 4x4 of them, all of a quarter-size pixel)
    (this.bright.uniforms.px.value as THREE.Vector2).set(1 / src.width, 1 / src.height);
    this.draw(this.bright, m[0]);
    const top = this.levels;
    for (let i = 1; i < top; i++) {
      this.down.uniforms.src.value = m[i - 1].texture;
      (this.down.uniforms.px.value as THREE.Vector2).set(1 / m[i - 1].width, 1 / m[i - 1].height);
      this.draw(this.down, m[i]);
    }
    if (shafts) {
      this.rays.uniforms.src.value = m[1].texture;
      (this.rays.uniforms.sun.value as THREE.Vector3).set(this.sun.x, this.sun.y, 1.15);
      this.draw(this.rays, this.ray);
    }
    for (let i = top - 1; i > 0; i--) {
      this.up.uniforms.src.value = m[i].texture;
      this.up.uniforms.k.value = i === 1 ? 0.55 : 0.8;
      (this.up.uniforms.px.value as THREE.Vector2).set(0.5 / m[i].width, 0.5 / m[i].height);
      this.draw(this.up, m[i - 1]);
    }
  }

  /** Phones: what glows on one frame, its glow and the shafts on the next. Both
   *  are soft enough that a frame's delay doesn't show. */
  private glowByTurns(shafts: boolean): void {
    const src = this.target!, m = this.mips, all = this.fresh;
    this.fresh = false;
    this.turn ^= 1;
    if (all || this.turn) {
      this.bright.uniforms.src.value = src.texture;
      (this.bright.uniforms.px.value as THREE.Vector2).set(1 / src.width, 1 / src.height);
      this.draw(this.bright, m[0]);
      this.down.uniforms.src.value = m[0].texture;
      (this.down.uniforms.px.value as THREE.Vector2).set(1 / m[0].width, 1 / m[0].height);
      this.draw(this.down, m[1]);
    }
    if (all || !this.turn) {
      this.wide.uniforms.src.value = m[1].texture;
      (this.wide.uniforms.px.value as THREE.Vector2).set(1 / m[1].width, 1 / m[1].height);
      this.draw(this.wide, m[2]);
      if (shafts) {
        this.rays.uniforms.src.value = m[0].texture;
        (this.rays.uniforms.sun.value as THREE.Vector3).set(this.sun.x, this.sun.y, 1.15);
        this.draw(this.rays, this.ray);
      }
    }
  }

  /** Glow, shafts, grade: from the world's target to the canvas. */
  finish(): void {
    const g = this.grade, src = this.target!, m = this.mips;
    if (!this.sampled) this.forget(true);
    const shafts = this.sun.z > 0 && g.rays.r > 0.004;
    if (this.lite) this.glowByTurns(shafts); else this.glow(shafts);
    const u = this.final.uniforms;
    u.src.value = src.texture;
    u.bloom.value = m[this.lite ? 2 : 0].texture;
    (u.px.value as THREE.Vector2).set(1 / src.width, 1 / src.height);
    u.rays.value = this.ray!.texture;
    u.uBloom.value = g.bloom;
    const rk = shafts ? 1 : 0;
    (u.uRays.value as THREE.Color).copy(g.rays).multiplyScalar(rk);
    (u.uGrade.value as THREE.Vector4).set(g.exposure, g.saturation, g.contrast, g.vignette);
    (u.uTint.value as THREE.Color).copy(g.tint);
    (u.uShadow.value as THREE.Color).copy(g.shadow);
    this.draw(this.final, null);
  }

  /** Compile every pass (loading screen). */
  warm(): void {
    this.begin();
    for (const m of [this.bright, this.down, this.lite ? this.wide : this.up, this.rays]) { this.quad.material = m; this.gl.setRenderTarget(this.mips[1]); this.gl.compile(this.scene, this.cam); }
    this.quad.material = this.final; this.gl.setRenderTarget(null); this.gl.compile(this.scene, this.cam);
  }

  private free(): void {
    this.target?.dispose(); this.target = null;
    for (const m of this.mips) m.dispose();
    this.mips = [];
    this.ray?.dispose(); this.ray = null;
  }

  /** Give the memory back while effects are off. */
  release(): void { this.free(); }

  dispose(): void {
    this.free();
    for (const m of [this.bright, this.down, this.up, this.wide, this.rays, this.final]) m.dispose();
    this.quad.geometry.dispose();
  }
}
