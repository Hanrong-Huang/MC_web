// The sky, painted in square cells like the title's: eight flat tones from overhead
// to the horizon with the dither showing between them, clouds in three tones, the
// sun and a moon with its phases, stars, and the far hills in flat tones in front.
// The cells are worked out a few times a second into a small picture, one pixel to a
// cell; a pixel on the screen only looks its cell up. Also decides the light of the
// hour (key light, sky fill, haze) and writes it into the shared ENV uniforms.

import * as THREE from 'three';
import { ENV, SKY_GLSL, SKY_PAGE } from './Env';
import { AWAY, FILL, GLOW, GLOWS, HILLS, HOT, MOON, SEA, SKY, SUN, hour } from './Palette';
import { Hills } from './Hills';
import { HIGH, LOW, ROOM } from './SkyPage';

/** The sun's path leans over toward +z, so walls facing north and south get sun too. */
const TILT = 0.42;
/** css pixels to one cell of the sky: no coarser than the texels of a block a few steps off */
const CELL = 1.2;
/** how high the painted clouds and stars reach, in turns of the sky */
const CLOUDS = 0.37;
/** the picture is painted in strips, one a frame, all the time: a round takes about a second or two */
const STRIPS = 48;

const smooth = (a: number, b: number, x: number): number => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const hex = (h: number): THREE.Color => new THREE.Color(h);
const rgb = (r: number, g: number, b: number): THREE.Color => new THREE.Color(r, g, b);
const RAIN_SKY = ['#56606a', '#5d6770', '#666f76', '#6f777b', '#797f80', '#838785', '#8c8f8a', '#95968f'].map((c) => new THREE.Color(c));
const STORM_SKY = ['#232a34', '#28303a', '#2e3640', '#353d46', '#3d444b', '#454b50', '#4d5255', '#55595a'].map((c) => new THREE.Color(c));
const RAIN_FILL = rgb(0.35, 0.385, 0.43);
const FLASH = hex(0xeef2ff);
const pickN = (a: number[], i: number, f: number): number => a[i] + (a[i + 1] - a[i]) * f;

const SKY_VERT = /* glsl */ `
varying vec3 vDir;
varying vec2 vAt; // the turn and the row: laid along the dome's own lines, so a pixel needn't work them out
void main() {
  vDir = position; vAt = uv;
  gl_Position = (projectionMatrix * modelViewMatrix * vec4(position, 1.0)).xyww; // pinned to the far plane
}
`;
const SKY_FRAG = /* glsl */ `
varying vec3 vDir;
varying vec2 vAt;
uniform sampler2D uCellsMap;
uniform float uCells;
uniform vec2 uBright; // how far over white the sun goes (with post), lightning
uniform vec4 uStreak; // shooting star: head (turn, row), slope, light
${SKY_GLSL}
void main() {
  if (uSkyP.y > 0.999) {
    gl_FragColor = vec4(skyColor(normalize(vDir)), 1.0);
  } else {
    vec4 t = textureLod(uCellsMap, vAt, 0.0);
    vec3 col = t.rgb * t.rgb * ${ROOM} * (1.0 + t.a * uBright.x);
    if (uBright.y > 0.0) col = mix(col, vec3(0.86, 0.89, 1.0), uBright.y * 0.8);
    if (uStreak.w > 0.0) {
      float unit = 6.2831853 / uCells;
      vec2 q = (floor(vec2(vAt.x * 6.2831853, vAt.y * ${(HIGH - LOW).toFixed(1)} + (${LOW.toFixed(1)})) / unit) + 0.5) * unit - uStreak.xy;
      q.x -= 6.2831853 * floor(q.x / 6.2831853 + 0.5);
      if (q.x > 0.0 && q.x < 0.22 && abs(q.y - q.x * uStreak.z) < unit * 0.8) col += vec3(0.9, 0.86, 0.7) * uStreak.w * (1.0 - q.x / 0.22);
    }
    gl_FragColor = vec4(col, 1.0);
  }
  #include <colorspace_fragment>
}
`;
const CELL_VERT = /* glsl */ `
varying vec2 vAt;
void main() { vAt = uv; gl_Position = vec4(position.xy * 2.0, 0.0, 1.0); }
`;
const CELL_FRAG = /* glsl */ `
precision highp sampler2D;
varying vec2 vAt;
uniform float uTime;
uniform float uCells;     // cells to a full turn
uniform vec2 uRows;       // rows of this picture, rows of the painted clouds
uniform sampler2D uPaint; // r: cloud light (0 none), g: star, b: its clock
uniform vec4 uDrift;      // clouds, stars (in cells), star light, cloud lit by the low sun
uniform sampler2D uHills;
uniform vec3 uHill[3];
uniform vec4 uShore;      // where each range meets the water, and the sea's own edge
uniform vec4 uHillP;      // on, warm light on the slopes, sun, moon glow
uniform vec3 uFarSea;
uniform vec3 uCloud[3];
uniform vec3 uSunCol;
uniform sampler2D uMoon;
uniform vec4 uMoonP;      // direction, light
uniform vec3 uMoonCol;
uniform float uAurora;
uniform float uRainbow;
${SKY_GLSL}
float dither4(vec2 a) {
  a = mod(a, 4.0);
  vec2 h = floor(a * 0.5), l = a - h * 2.0;
  // (the title's 4x4 Bayer square)
  float lo = l.x < 0.5 ? (l.y < 0.5 ? 0.0 : 3.0) : (l.y < 0.5 ? 2.0 : 1.0);
  float hi = h.x < 0.5 ? (h.y < 0.5 ? 0.0 : 3.0) : (h.y < 0.5 ? 2.0 : 1.0);
  return (lo * 4.0 + hi + 0.5) / 16.0;
}
// lay a value down in n steps to the unit, the seam between two of them stitched
float step4(float v, float n, float th) { v *= n; float f = floor(v); return (f + step(1.0 - th, clamp((v - f - 0.5) * 1.3 + 0.5, 0.0, 0.999))) / n; }
float h31(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vn(vec3 x) {
  vec3 i = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h31(i), h31(i + vec3(1, 0, 0)), f.x), mix(h31(i + vec3(0, 1, 0)), h31(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(h31(i + vec3(0, 0, 1)), h31(i + vec3(1, 0, 1)), f.x), mix(h31(i + vec3(0, 1, 1)), h31(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
// the folds of a hillside: spurs that run down from the crest (a whole number of them to a turn)
float folds(float az, float down, float k, float seed) {
  vec2 q = vec2(cos(az), sin(az)) * k;
  float n = vn(vec3(q * 9.0, seed + down * 7.0)) - 0.5;
  // spurs fan out to either side as they come down
  float a = vn(vec3(q * 15.0 + n * 1.6, seed + 3.0 + down * 9.0)), b = vn(vec3(q * 34.0 - n * 2.2, seed + 7.0 + down * 21.0));
  return a * 0.68 + b * 0.32;
}
vec3 openSky(vec3 c, float th) {
  // many fine steps: the dither only takes the edge off each
  float tone = step4(skyTone(c), 5.0, th), k = min(floor(tone), 6.0);
  return sunGlow(mix(uRamp[int(k)], uRamp[int(k) + 1], tone - k), c);
}
void main() {
  // which cell: square ones all the way up (the row counts like a sea chart's),
  // half as many round a ring whenever the ring has shrunk to half
  float unit = 6.2831853 / uCells;
  float v = (floor(vAt.y * uRows.x) + 0.5) * unit + (${LOW.toFixed(1)});
  float big = v > 2.0 ? 4.0 : v > 1.3 ? 2.0 : 1.0;
  vec2 cell = vec2(floor((floor(vAt.x * uCells) + 0.5) / big), floor(v / (unit * big)));
  float az = (cell.x + 0.5) * unit * big, cv = (cell.y + 0.5) * unit * big;
  float ev = exp(cv), ch = 2.0 / (ev + 1.0 / ev);
  vec3 c = vec3(cos(az) * ch, 1.0 - 2.0 / (ev * ev + 1.0), sin(az) * ch);
  float th = dither4(cell);
  vec2 pix = vec2(az / unit, cell.y * big);
  vec3 col = openSky(c, th);
  float hot = 0.0;
  vec3 h = vec3(-9.0);
  if (uHillP.x > 0.0 && cv < 1.4) h = textureLod(uHills, vec2(az / 6.2831853, 0.5), 0.0).rgb;
  bool land = uHillP.x > 0.0 ? cv < max(max(h.x, h.y), max(h.z, uShore.w)) : c.y < 0.0;
  vec4 paint = c.y > 0.0 && pix.y < uRows.y ? textureLod(uPaint, vec2(fract((pix.x + uDrift.x) / uCells), (pix.y + 0.5) / uRows.y), 0.0) : vec4(0.0);
  float s = max(dot(c, uSunDir), 0.0), s4 = s * s * s * s;
  if (!land && c.y > 0.0) {
    // --- open sky: stars, the moon, the sun
    if (uDrift.z > 0.01 && pix.y < uRows.y) {
      vec4 st = textureLod(uPaint, vec2(fract((pix.x + uDrift.y) / uCells), (pix.y + 0.5) / uRows.y), 0.0);
      float tw = 0.72 + 0.28 * sin(uTime * (0.8 + st.b * 2.0) + st.b * 40.0);
      col += mix(vec3(0.62, 0.7, 0.86), vec3(1.0, 0.82, 0.55), step(0.6, st.b)) * st.g * st.g * tw * uDrift.z * smoothstep(0.02, 0.25, c.y);
    }
#ifdef HQ
    if (uAurora > 0.01 && uDrift.z > 0.01) {
      vec2 p = c.xz / (c.y + 0.25);
      vec3 au = vec3(0.0);
      for (int i = 0; i < 6; i++) {
        float h = float(i) / 6.0;
        vec2 a = p * (1.0 + h * 0.42);
        float w = vn(vec3(a * vec2(0.9, 1.6) + vec2(uTime * 0.02, 0.0), uTime * 0.03)) * 2.0 - 1.0;
        float r = 1.0 - abs(w + sin(a.x * 1.4 + uTime * 0.05) * 0.25);
        r = r * r * r; r *= r * r;
        au += mix(vec3(0.1, 0.6, 0.36), vec3(0.36, 0.2, 0.55), h) * r * (1.0 - h * 0.75);
      }
      float k = max(au.g, au.b) * uAurora * uDrift.z * smoothstep(0.02, 0.25, c.y) * (1.0 - smoothstep(0.75, 1.0, c.y));
      col += au / max(max(au.g, au.b), 0.001) * step4(k, 8.0, th) * 0.17;
    }
    if (uRainbow > 0.01) {
      float a = acos(clamp(dot(c, -uSunDir), -1.0, 1.0)), x = (a - 0.685) / 0.065;
      if (x > 0.0 && x < 1.0) {
        vec3 hue = clamp(abs(fract(0.78 - floor(x * 6.0) / 6.0 * 0.78 + vec3(0.0, 2.0 / 3.0, 1.0 / 3.0)) * 6.0 - 3.0) - 1.0, 0.0, 1.0);
        col = mix(col, col * 0.5 + hue * 0.42 + 0.06, 0.5 * uRainbow * smoothstep(-0.02, 0.12, c.y));
      }
    }
#endif
    // the moon and the light round it
    float ms = max(dot(c, uMoonP.xyz), 0.0);
    if (uMoonP.w > 0.01 && ms > 0.8) {
      float m2 = ms * ms, m8 = m2 * m2 * m2 * m2, m32 = m8 * m8 * m8 * m8;
      col += uMoonCol * step4(uHillP.w * (m32 * 0.5 + m32 * m32 * m32 * m32 * m32 * 1.1), 24.0, th);
      if (ms > 0.99) {
        float mv = 0.5 * log((1.0 + uMoonP.y) / (1.0 - uMoonP.y)), ma = atan(uMoonP.z, uMoonP.x), px = unit * max(big, floor(uCells / 640.0 + 0.5));
        float da = az - ma; da -= 6.2831853 * floor(da / 6.2831853 + 0.5);
        vec2 m = vec2(floor(da / px + 8.0), floor((mv - cv) / px + 8.0));
        if (m.x >= 0.0 && m.y >= 0.0 && m.x < 16.0 && m.y < 16.0) { vec4 t = textureLod(uMoon, (m + 0.5) / 16.0, 0.0); col = mix(col, t.rgb, t.a * uMoonP.w); }
      }
    }
    // the sun: a disc with a soft rim, white-hot in the middle, and the glare it throws
    if (uHillP.z > 0.0) {
      float s8 = s4 * s4, s64 = s8 * s8; s64 *= s64; s64 *= s64;
      float glare = s64 * s64 * s64; // (to the 192nd)
      col = mix(col, uSunCol, step4(min(glare * glare * 0.55 + glare * 0.3, 0.8) * uHillP.z, 24.0, th));
      float sa = 1.0 - s;
      if (sa < 0.0017) { col = mix(col, uSunCol, uHillP.z * (sa < 0.0012 ? 1.0 : 0.72)); hot = sa < 0.0012 ? uHillP.z : 0.0; }
    }
    // --- clouds: shade, body and light, each with its own colour, glowing toward the sun
    if (paint.r > 0.02) {
      float l = clamp((paint.r * 255.0 - 30.0) / 225.0, 0.0, 1.0);
      l = step4(l, 10.0, th);
      vec3 cc = l < 0.5 ? mix(uCloud[0], uCloud[1], l * 2.0) : mix(uCloud[1], uCloud[2], l * 2.0 - 1.0);
      cc = mix(cc, sunGlow(uCloud[2], c) * 1.12, step4(s4 * s4 * uDrift.w * (0.25 + 0.55 * l), 10.0, th));
      // far off and low down they stand in the same air as everything else
      cc = mix(cc, col, (1.0 - smoothstep(0.02, 0.3, c.y)) * 0.55);
      col = mix(col, cc, hot > 0.0 ? 0.35 : 1.0);
      hot *= 0.0;
    }
  } else if (land) {
    vec3 back = col, feet = farColor(c, uHill[0]);
    col = farColor(c, uFarSea);
    if (uHillP.x > 0.0) {
      float turn = atan(uSunDir.z, uSunDir.x) - az, side = sin(turn), face = -cos(turn);
      for (int i = 2; i >= 0; i--) {
        float top = h[i];
        if (cv < top) {
          float fi = float(i), down = top - cv, tall = max(top - uShore[i], 0.03), up = clamp((cv - uShore[i]) / max(tall, 0.1), 0.0, 1.0);
          // the crest stands clear, the feet are lost in the mist
          float k = smoothstep(0.0, 0.95, up);
          vec3 t = mix(mix(farColor(c, uHill[i]), back, 0.12 + 0.18 * fi), feet, (1.0 - k) * (0.8 - 0.1 * fi));
          // spurs and hollows, one side of each toward the sun
          float f0 = folds(az, down, 1.0 + fi * 0.6, fi * 9.0 + 2.0), f1 = folds(az + 0.01 * (side < 0.0 ? -1.0 : 1.0), down - 0.014, 1.0 + fi * 0.6, fi * 9.0 + 2.0);
          float lit = clamp((f0 - f1) * 4.5 * (0.5 + 0.5 * abs(side)) + (f0 - 0.5) * (0.5 + 0.4 * face), -1.0, 1.0);
          lit = step4(lit * (0.35 + 0.65 * k), 7.0, th) * (1.0 - 0.27 * fi);
          t *= 1.0 + lit * (lit > 0.0 ? 0.17 : 0.15);
          t += uGlow * max(lit, 0.0) * uHillP.y * 0.16;
          // the last row or two against the sky is half air
          col = down < unit * 1.5 ? mix(t, back, 0.35) : t;
        }
        if (i > 0 && cv < uShore[i]) col = farColor(c, uFarSea); // water in front of them
      }
    }
  }
  if (uSkyP.z > 0.0) col = mix(col, uMistCol, step4(uSkyP.z * (1.0 - smoothstep(0.0, 0.3, c.y)), 16.0, th));
  gl_FragColor = vec4(sqrt(clamp(col / ${ROOM}, 0.0, 1.0)), hot);
}
`;

export interface SkyInput {
  t: number; elapsed: number;
  weatherDark: number; flash: number;
  /** 0..1 thunderstorm mood */
  storm: number;
  /** haze 0..1 of the place (humid valleys more, high clear peaks less) */
  haze: number;
  aurora: number; rainbow: number;
}

export class Sky {
  readonly dome: THREE.Mesh;
  /** the far land (gfx/Director keeps it up to date) */
  readonly hills = new Hills();
  /** paints the cells */
  private mat: THREE.ShaderMaterial;
  private show: THREE.ShaderMaterial;
  private page: THREE.WebGLRenderTarget | null = null;
  private easel = new THREE.Scene();
  private flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  /** something moved that can't wait for the next round */
  private hurry = true;
  private moonTex: THREE.CanvasTexture;
  private moonCanvas: HTMLCanvasElement;
  private moonPhase = -1;
  dayCount = 0;
  private lastT = -1;
  /** everything else that can't be seen from inside a liquid (the sky is one thing now) */
  readonly objs: THREE.Object3D[] = [];
  /** the hour's day share, for others (0 night .. 1 day) */
  dayK = 1;
  private cells = 0;
  private tmp = new THREE.Color();
  private streakT = 12;
  private streakLife = 0;
  private streakAt = new THREE.Vector3();

  constructor(private scene: THREE.Scene, _pixelRatio: number) {
    const tones = (n: number): THREE.Color[] => Array.from({ length: n }, () => new THREE.Color());
    this.moonCanvas = document.createElement('canvas');
    this.moonCanvas.width = 16; this.moonCanvas.height = 16;
    this.moonTex = new THREE.CanvasTexture(this.moonCanvas);
    this.moonTex.magFilter = this.moonTex.minFilter = THREE.NearestFilter;
    this.moonTex.generateMipmaps = false;
    this.moonTex.flipY = false;
    this.moonTex.colorSpace = THREE.SRGBColorSpace;
    this.drawMoon(0);
    this.mat = new THREE.ShaderMaterial({
      uniforms: {
        ...skyUniforms(), uTime: { value: 0 }, uCells: { value: 544 }, uRows: { value: new THREE.Vector2() }, uPaint: { value: null }, uDrift: { value: new THREE.Vector4() },
        uHills: { value: this.hills.tex }, uHill: { value: tones(3) }, uHillP: { value: new THREE.Vector4() }, uShore: { value: this.hills.shore }, uCloud: { value: tones(3) },
        uSunCol: { value: new THREE.Color() }, uMoon: { value: this.moonTex }, uMoonP: { value: new THREE.Vector4() },
        uAurora: { value: 0 }, uRainbow: { value: 0 }, uMoonCol: { value: new THREE.Color(0.2, 0.27, 0.42) },
      },
      vertexShader: CELL_VERT, fragmentShader: CELL_FRAG, depthTest: false, depthWrite: false,
    });
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.mat);
    sheet.frustumCulled = false;
    this.easel.add(sheet);
    this.easel.matrixWorldAutoUpdate = false;
    this.show = new THREE.ShaderMaterial({
      uniforms: { ...skyUniforms(), uCellsMap: { value: null }, uCells: { value: 1024 }, uBright: { value: new THREE.Vector2() }, uStreak: { value: new THREE.Vector4() } },
      vertexShader: SKY_VERT, fragmentShader: SKY_FRAG,
      side: THREE.DoubleSide, depthWrite: false, depthFunc: THREE.LessEqualDepth,
    });
    this.dome = new THREE.Mesh(domeGeometry(), this.show);
    // drawn after the solid world, so only the pixels where sky shows cost anything
    this.dome.renderOrder = 20;
    this.dome.frustumCulled = false;
    scene.add(this.dome);
    this.measure();
  }

  /** Extra sky detail in the pixel shader (desktop), and room above white (post). */
  setQuality(hq: boolean, hdr: boolean): void {
    (this.show.uniforms.uBright.value as THREE.Vector2).x = hdr ? 2.5 : 0;
    if (hq === !!this.mat.defines?.HQ) return;
    this.mat.defines = hq ? { HQ: 1 } : {};
    this.mat.needsUpdate = true;
  }

  setPixelRatio(_r: number): void { this.measure(); }

  /** As many cells as make each about CELL css pixels at the middle of the view. */
  private measure(): void {
    const h = typeof window === 'undefined' ? 720 : window.innerHeight, f = h / 2 / Math.tan(35 * Math.PI / 180);
    const cell = CELL * Math.max(1, h / 620); // (a big screen sits further off)
    const n = Math.max(768, Math.min(2048, Math.round(f * Math.PI * 2 / cell / 32) * 32));
    if (n === this.cells) return;
    this.cells = n;
    (this.mat.uniforms.uPaint.value as THREE.Texture | null)?.dispose();
    this.mat.uniforms.uPaint.value = paintSky(n);
    this.mat.uniforms.uCells.value = n;
    const rows = Math.round((HIGH - LOW) * n / (Math.PI * 2));
    (this.mat.uniforms.uRows.value as THREE.Vector2).set(rows, Math.round(n * CLOUDS));
    this.show.uniforms.uCells.value = n;
    this.page?.dispose();
    this.page = new THREE.WebGLRenderTarget(n, rows, { depthBuffer: false, magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter, wrapS: THREE.RepeatWrapping, generateMipmaps: false });
    this.show.uniforms.uCellsMap.value = SKY_PAGE.value = this.page.texture;
    this.page.scissorTest = true;
    this.strip = 0;
    this.hurry = true;
  }

  /** Paint the next strip of cells (all of them when something has changed at once).
   *  Before the frame is drawn. */
  paint(gl: THREE.WebGLRenderer): void {
    const page = this.page, flash = (this.show.uniforms.uBright.value as THREE.Vector2).y;
    // (a flash of lightning goes over the whole picture afterwards, not into it)
    if (!page || ENV.uSkyP.value.y > 0.999 || (flash > 0 && !this.hurry)) return;
    // (every other frame is enough for a phone)
    if (!this.hurry && !this.mat.defines?.HQ && (this.beat = !this.beat)) return;
    const all = this.hurry, rows = page.height;
    if (all || this.strip >= STRIPS) this.strip = 0;
    if (this.strip === 0) (this.mat.uniforms.uDrift.value as THREE.Vector4).copy(this.drift);
    const y0 = all ? 0 : Math.floor(rows * this.strip / STRIPS), y1 = all ? rows : Math.floor(rows * (this.strip + 1) / STRIPS);
    this.strip = all ? 0 : this.strip + 1;
    this.hurry = false;
    page.scissor.set(0, y0, page.width, y1 - y0);
    const was = gl.getRenderTarget(), auto = gl.autoClear;
    gl.autoClear = false;
    gl.setRenderTarget(page);
    gl.render(this.easel, this.flat);
    gl.setRenderTarget(was);
    gl.autoClear = auto;
  }
  private strip = 0;
  private beat = false;
  private drift = new THREE.Vector4();

  hideAll(): void { /* the sky draws itself flat there (uSkyP.y) */ }

  /** Advance the sky and the light of the hour. */
  update(q: SkyInput, cam: THREE.Vector3): void {
    const e = ENV, u = this.mat.uniforms, dt = Math.max(0, Math.min(0.1, q.elapsed - (u.uTime.value as number)));
    const ang = q.t * Math.PI * 2;
    const sx = Math.cos(ang), s0 = Math.sin(ang);
    const sy = s0 * Math.cos(TILT), sz = s0 * Math.sin(TILT);
    this.dome.position.copy(cam);
    u.uTime.value = q.elapsed;

    // moon phase advances once per in-game day
    if (this.lastT >= 0 && q.t < this.lastT - 0.5) this.dayCount++;
    this.lastT = q.t;
    const phase = this.dayCount % 8;
    if (phase !== this.moonPhase) { this.moonPhase = phase; this.drawMoon(phase); }
    const moonFull = 1 - (phase <= 4 ? phase : 8 - phase) / 4; // 1 full .. 0 new

    const { i, f } = hour(sy);
    const pick = (a: THREE.Color[], out: THREE.Color): THREE.Color => out.copy(a[i]).lerp(a[i + 1], f);
    const wet = Math.min(1, q.weatherDark * 3.2), storm = q.storm, clear = 1 - wet;
    const dayK = smooth(-0.2, 0.28, sy);
    this.dayK = dayK;
    const lvl = 0.13 + 0.87 * dayK;

    // --- sky --------------------------------------------------------------------
    const ramp = e.uRamp.value;
    for (let k = 0; k < 8; k++) {
      ramp[k].copy(SKY[i][k]).lerp(SKY[i + 1][k], f);
      if (wet > 0) ramp[k].lerp(this.tmp.copy(RAIN_SKY[k]).lerp(STORM_SKY[k], storm).multiplyScalar(lvl), wet * 0.95);
      if (q.flash > 0) ramp[k].lerp(FLASH, q.flash * 0.8);
    }
    e.uZenith.value.copy(ramp[1]); e.uHorizon.value.copy(ramp[6]);
    e.uSunDir.value.set(sx, sy, sz);
    pick(GLOW, e.uGlow.value);
    const low = Math.pow(Math.max(0, 1 - Math.abs(sy) / 0.5), 1.5);
    e.uRampP.value.set(pickN(AWAY, i, f) * clear, pickN(HOT, i, f) * clear, (0.12 + 0.5 * low) * clear, pickN(GLOWS, i, f) * clear);
    e.uSkyP.value.set(0, 0, 0, 0);
    const hill = u.uHill.value as THREE.Color[];
    for (let k = 0; k < 3; k++) {
      hill[k].copy(HILLS[i][k]).lerp(HILLS[i + 1][k], f);
      if (wet > 0) hill[k].lerp(ramp[k + 2], wet * 0.8).multiplyScalar(1 - 0.14 * wet * (2 - k));
    }
    e.uFarLand.value.copy(hill[0]);
    pick(SEA, e.uFarSea.value).lerp(ramp[4], wet * 0.8);

    // --- light ------------------------------------------------------------------
    // the sun hands over to the moon while both are too low to throw light
    const sunUp = sy > -0.055;
    const key = e.uKeyCol.value;
    if (sunUp) {
      // (low sun: as if it stood a little higher, or the ground would get none of its gold)
      const up = Math.max(sy, 0.2 + sy * 0.3);
      e.uKeyDir.value.set(sx, up, sz).normalize();
      pick(SUN, key).multiplyScalar(smooth(-0.055, 0, sy));
    } else {
      e.uKeyDir.value.set(-sx, -sy, -sz);
      key.copy(MOON).multiplyScalar(smooth(0.055, 0.3, -sy) * (0.45 + 0.55 * moonFull));
    }
    key.multiplyScalar(1 - wet * 0.93);
    const fill = pick(FILL, e.uFillHigh.value);
    if (wet > 0) fill.lerp(this.tmp.copy(RAIN_FILL).multiplyScalar((0.14 + 0.86 * dayK) * (1 - storm * 0.42)), wet);
    if (q.flash > 0) fill.lerp(FLASH, q.flash * 0.7);
    // light bounced off the ground: the sky's, plus some of the sun's warmed by the earth
    const kh = Math.max(0, e.uKeyDir.value.y);
    e.uFillLow.value.setRGB(fill.r * 0.58 + key.r * kh * 0.17, fill.g * 0.54 + key.g * kh * 0.13, fill.b * 0.52 + key.b * kh * 0.08);
    const nl = 0.2 + 0.8 * kh;
    e.uSkyLight.value.setRGB(fill.r + key.r * nl, fill.g + key.g * nl, fill.b + key.b * nl);
    e.uAmbient.value.setRGB(0.045, 0.042, 0.052);
    e.uLightP.value.x = dayK * (1 - wet * 0.4);
    e.uLightP.value.w = 0.62 * clear;

    // --- what the shader draws on it ----------------------------------------------
    const sunK = sy > -0.12 && clear > 0.03 ? clear : 0;
    (u.uSunCol.value as THREE.Color).copy(ramp[7]).lerp(this.tmp.setRGB(1, 0.94, 0.78), 0.75);
    const night = Math.max(0, 1 - dayK * 1.6) * clear, moonK = clear * (1 - dayK * 0.85);
    (u.uMoonP.value as THREE.Vector4).set(-sx, -sy, -sz, sy < 0.2 ? moonK : 0);
    (u.uHillP.value as THREE.Vector4).set(this.hills.on ? 1 : 0, (0.35 + 0.65 * low) * clear * dayK, sunK, (0.45 + 0.55 * moonFull) * night);
    const turn = this.cells / (Math.PI * 2);
    this.drift.set(Math.floor(q.elapsed * 0.35 * this.cells / 544), Math.floor(ang * turn), night, 0.25 + 0.75 * low);
    const cl = u.uCloud.value as THREE.Color[];
    // by day warm white over blue shade; at dusk rose and gold over violet; at night a little paler than the sky
    const noon = dayK * (1 - low);
    cl[0].copy(ramp[2]).lerp(ramp[4], 0.3).lerp(this.tmp.setRGB(0.4, 0.55, 0.68), 0.75 * noon);
    cl[1].copy(ramp[4]).lerp(ramp[5], 0.5).lerp(this.tmp.setRGB(0.74, 0.8, 0.82), 0.8 * noon);
    cl[2].copy(ramp[6]).lerp(this.tmp.setRGB(0.99, 0.96, 0.88), 0.9 * noon).lerp(ramp[7], 0.3 * low);
    if (night > 0) for (let k = 0; k < 3; k++) cl[k].lerp(ramp[k + 2], night * 0.75);
    if (wet > 0) { const g = (0.4 - storm * 0.2) * lvl; for (let k = 0; k < 3; k++) cl[k].lerp(this.tmp.setRGB(g, g * 1.03, g * 1.05).multiplyScalar(0.7 + k * 0.2), wet); }
    if (q.flash > 0) for (const c of cl) c.lerp(FLASH, q.flash);
    u.uAurora.value = q.aurora;
    u.uRainbow.value = q.rainbow * smooth(-0.02, 0.1, sy);
    this.updateStreak(dt, night);
    (this.show.uniforms.uBright.value as THREE.Vector2).y = q.flash;
    // the hour was set, or the weather: no waiting for the next round
    if (Math.abs(ang - this.lastAng) > 0.02 || Math.abs(wet - this.lastWet) > 0.1 || this.hills.jumped) this.hurry = true;
    this.lastAng = ang; this.lastWet = wet; this.hills.jumped = false;
  }
  private lastAng = 9;
  private lastWet = 0;

  /** Now and then on a clear night a star falls. */
  private updateStreak(dt: number, night: number): void {
    const u = this.show.uniforms.uStreak.value as THREE.Vector4, a = this.streakAt;
    if (this.streakLife > 0) {
      this.streakLife -= dt;
      const k = 1 - Math.max(0, this.streakLife) / 0.75;
      u.set(a.x - k * 0.5, a.y - k * 0.5 * a.z, a.z, this.streakLife <= 0 ? 0 : Math.sin(Math.PI * Math.min(1, k)) * night);
      return;
    }
    if (night < 0.5) return;
    this.streakT -= dt;
    if (this.streakT > 0) return;
    this.streakT = 14 + Math.random() * 40;
    this.streakLife = 0.75;
    a.set(Math.random() * 6.283, 0.5 + Math.random() * 0.5, 0.3 + Math.random() * 0.4);
  }

  /** Pixel moon with craters; `phase` 0..7 (0 = full, 4 = new) shades the lit part. */
  private drawMoon(phase: number): void {
    const ctx = this.moonCanvas.getContext('2d')!;
    ctx.clearRect(0, 0, 16, 16);
    // rounded pixel disc
    const lit = '#efe6cb', rim = '#cfc3a4', crater = '#b5a98f', dark = '#232836';
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const dx = x - 7.5, dy = y - 7.5;
        const r = Math.sqrt(dx * dx + dy * dy);
        if (r > 7.2) continue;
        ctx.fillStyle = r > 6.2 ? rim : lit;
        ctx.fillRect(x, y, 1, 1);
      }
    }
    ctx.fillStyle = crater;
    for (const [x, y, w, h] of [[4, 4, 3, 2], [9, 3, 2, 2], [10, 8, 3, 3], [5, 9, 2, 2], [7, 12, 2, 1], [3, 7, 1, 1]]) {
      ctx.fillRect(x, y, w, h);
    }
    // phase: darken a sliding portion of the disc (waxing/waning terminator)
    if (phase !== 0) {
      const k = phase <= 4 ? phase / 4 : (8 - phase) / 4; // 0 full .. 1 new
      const fromLeft = phase < 4;
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          const dx = x - 7.5, dy = y - 7.5;
          if (dx * dx + dy * dy > 7.2 * 7.2) continue;
          const half = Math.sqrt(Math.max(0, 7.2 * 7.2 - dy * dy));
          const u = (dx + half) / (2 * half || 1); // 0..1 across this row
          const shadowed = fromLeft ? u < k : 1 - u < k;
          if (shadowed) { ctx.fillStyle = dark; ctx.fillRect(x, y, 1, 1); }
        }
      }
    }
    this.moonTex.needsUpdate = true;
  }

  dispose(): void { this.scene.remove(this.dome); this.page?.dispose(); this.hills.dispose(); }
}

/** A dome whose rings stand at even steps of the picture's rows, so that `uv` runs evenly. */
function domeGeometry(): THREE.BufferGeometry {
  const turns = 72, rings = 44, pos: number[] = [], uv: number[] = [], ix: number[] = [], R = 10;
  for (let j = -1; j <= rings + 1; j++) for (let i = 0; i <= turns; i++) {
    const v = Math.max(0, Math.min(1, j / rings)), cv = LOW + (HIGH - LOW) * v, a = i / turns * Math.PI * 2;
    // (one more ring at either end closes it over the pole)
    const ch = j < 0 || j > rings ? 0 : 1 / Math.cosh(cv), y = j < 0 ? -1 : j > rings ? 1 : Math.tanh(cv);
    pos.push(Math.cos(a) * ch * R, y * R, Math.sin(a) * ch * R); uv.push(i / turns, v * 0.9999);
  }
  const W = turns + 1;
  for (let j = 0; j < rings + 2; j++) for (let i = 0; i < turns; i++) { const a = j * W + i; ix.push(a, a + 1, a + W, a + 1, a + W + 1, a + W); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(ix);
  return g;
}

/** The uniforms SKY_GLSL reads. */
export function skyUniforms(): Record<string, THREE.IUniform> {
  const e = ENV;
  return {
    uZenith: e.uZenith, uHorizon: e.uHorizon, uRamp: e.uRamp, uRampP: e.uRampP, uSunDir: e.uSunDir, uGlow: e.uGlow, uMistCol: e.uMistCol,
    uFlatCol: e.uFlatCol, uFlatTop: e.uFlatTop, uFlatLow: e.uFlatLow, uSkyP: e.uSkyP, uFarLand: e.uFarLand, uFarSea: e.uFarSea,
  };
}

/** Clouds (r: how much light falls on them, 0 none) and stars (g light, b clock), a full
 *  turn wide. Banks with flat feet low down, heaps higher up, and the long thin streaks
 *  of the title. */
function paintSky(N: number): THREE.DataTexture {
  const H = Math.round(N * CLOUDS), d = new Uint8Array(N * H * 4), light = new Float32Array(N * H);
  let seed = 70231;
  const rnd = (): number => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const k = N / 544;
  const at = (x: number, y: number): number => y * N + ((x % N) + N) % N;
  // a level line in the air runs straight past the eye: seen on the chart it bends down to either side
  const bend = (y0: number, dx: number): number => { const u = Math.PI * 2 / N; return Math.round(Math.asinh(Math.sinh((y0 + 0.5) * u) * Math.cos(dx * u)) / u - y0 - 0.5); };
  // smooth noise, the same all round
  const G = 64, grid = new Float32Array(G * G).map(() => rnd());
  const noise = (x: number, y: number): number => {
    const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), w = b * b * (3 - 2 * b);
    const g = (p: number, q: number): number => grid[((q & 63) << 6) | (p & 63)];
    return (g(i, j) * (1 - u) + g(i + 1, j) * u) * (1 - w) + (g(i, j + 1) * (1 - u) + g(i + 1, j + 1) * u) * w;
  };
  /** a heap of round lumps on a flat foot: big ones, and small ones along their tops */
  const heap = (cx: number, y0: number, w: number, h: number, rag: number): void => {
    const lumps: [number, number, number][] = [], n = 3 + Math.floor(w / k / 11), nx = rnd() * 64;
    for (let i = 0; i < n; i++) { const t = (i + 0.2 + rnd() * 0.6) / n, mid = Math.sin(Math.PI * Math.min(0.96, Math.max(0.04, t))); lumps.push([(t - 0.5) * w, h * (0.35 + 0.65 * rnd()) * mid ** 0.8, (0.11 + rnd() * 0.11) * w + 3 * k]); }
    const half = Math.ceil(w * 0.62), tops = new Float32Array(half * 2 + 1);
    const big = (x: number): number => { let t = 0; for (const [lx, lh, lr] of lumps) { const q = 1 - ((x - lx) / lr) ** 2; if (q > 0) t = Math.max(t, lh * Math.sqrt(q)); } return t; };
    for (let x = -half; x <= half; x++) {
      const t = big(x), b1 = Math.abs(noise(nx + x / (4.2 * k), 3) * 2 - 1), b2 = Math.abs(noise(nx + x / (1.7 * k), 9) * 2 - 1);
      const foot = Math.abs(x) < w * 0.5 - 2 * k ? k * (0.7 + rag * noise(nx + x / (5 * k), 21)) : 0;
      const thin = Math.min(1, (half - Math.abs(x)) / (7 * k));
      tops[x + half] = Math.sqrt(thin) * Math.max(t > 0 ? t + Math.min(1, t / (3 * k)) * ((1 - b1) * 1.9 + (1 - b2) * 0.9 - 1.1) * k : 0, foot);
    }
    for (let x = -half; x <= half; x++) {
      const t = Math.round(tops[x + half]), cols = Math.round(cx + x), b0 = y0 + bend(y0, x);
      // which way the cloud's skin leans here: toward the light on the upper left, or away
      const lean = (tops[Math.min(half * 2, x + half + Math.round(2 * k))] - tops[Math.max(0, x + half - Math.round(2 * k))]) / (4 * k);
      for (let y = Math.max(0, -b0); y < t && b0 + y < H; y++) {
        let own = 99; for (const [lx, lh, lr] of lumps) { const q = 1 - ((x - lx) / lr) ** 2; if (q > 0) { const e = lh * Math.sqrt(q) - y; if (e >= 0 && e < own) own = e; } }
        const puff = noise(nx + x / (3.4 * k), 30 + y / (2.6 * k)) - 0.5 + (noise(nx + x / (1.3 * k), 40 + y / (1.1 * k)) - 0.5) * 0.45;
        const v = 0.86 - (t - y) / k * 0.05 - (1 - y / Math.max(3 * k, h * 0.85)) * 0.34 - (x / w) * 0.16 + Math.max(-0.16, Math.min(0.16, lean * 0.22)) + Math.max(0, 1 - own / (3.4 * k)) * 0.24 + puff * 0.3 + (t - y < 1.3 * k ? 0.14 : 0);
        light[at(cols, b0 + y)] = 0.13 + 0.87 * Math.max(0, Math.min(1, v));
      }
    }
  };
  /** a thin streak, thick in the middle, combed out toward its ends */
  const streak = (cx: number, y: number, n: number, thick: number, c: number): void => {
    const nx = rnd() * 64;
    for (let x = 0; x < n; x++) {
      const mid = Math.sin(x / n * Math.PI), t = mid * thick * (0.55 + 0.9 * noise(nx + x / (9 * k), 5)), yy = y + bend(y, x - n / 2);
      for (let q = -Math.ceil(t); q <= t; q++) {
        if (yy + q < 0 || yy + q >= H) continue;
        const wisp = noise(nx + x / (7 * k), 50 + q / (0.55 * k)) + mid * 0.5 - Math.abs(q) / Math.max(1, t) * 0.35;
        if (wisp < 0.52) continue;
        const p = at(Math.round(cx + x + q * 2.5), yy + q);
        light[p] = Math.max(light[p], 0.2 + 0.8 * Math.max(0, Math.min(1, c + q / Math.max(1, t) * 0.25 + (wisp - 0.8) * 0.5)));
      }
    }
  };
  for (let i = 0; i < 16; i++) heap((i + rnd() * 0.8) / 16 * N, Math.round((3 + rnd() * 9) * k), (24 + rnd() * 46) * k, (4 + rnd() * 7) * k, 1);
  for (let i = 0; i < 5; i++) heap((i + 0.15 + rnd() * 0.7) / 5 * N, Math.round((21 + rnd() * 18) * k), (38 + rnd() * 48) * k, (13 + rnd() * 13) * k, 1.4);
  for (let i = 0; i < 12; i++) streak((i + rnd()) / 12 * N, Math.round((8 + rnd() * rnd() * 52) * k), (30 + rnd() * 64) * k, (1 + rnd() * 1.6) * k, 0.5 + rnd() * 0.3);
  for (let p = 0; p < N * H; p++) { d[p * 4] = Math.round(light[p] * 255); d[p * 4 + 3] = 255; }
  // stars, a third of them crowded into a band that leans over the sky
  for (let i = 0; i < 1500; i++) {
    const x = Math.floor(rnd() * N), band = i % 3 === 0;
    const y = band ? Math.round(H * (0.5 + 0.36 * Math.sin(x / N * Math.PI * 2) + (rnd() + rnd() - 1) * 0.16)) : Math.floor(rnd() * H);
    if (y < 2 || y >= H - 2) continue;
    const b = rnd(), c = Math.floor(rnd() * 255), g = b > 0.95 ? 255 : b > 0.6 ? 190 : band ? 110 : 145;
    const dot = (X: number, Y: number, v: number): void => { const p = at(X, Y) * 4; d[p + 1] = Math.max(d[p + 1], v); d[p + 2] = c; };
    dot(x, y, g);
    // (the brightest have four short rays)
    if (b > 0.95) for (const [a, e] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) dot(x + a, y + e, 120); else if (b > 0.85) dot(x + 1, y, 150);
  }
  const tex = new THREE.DataTexture(d, N, H, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.magFilter = tex.minFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  return tex;
}
