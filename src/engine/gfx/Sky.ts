// The sky, painted in square cells like the title's: eight flat tones from overhead
// to the horizon with the dither showing between them, clouds in three tones, the
// sun and a moon with its phases, stars, and the far hills in flat tones in front.
// All of it in one pass over the pixels where sky shows. Also decides the light of
// the hour (key light, sky fill, haze) and writes it into the shared ENV uniforms.

import * as THREE from 'three';
import { ENV, SKY_GLSL } from './Env';
import { AWAY, FILL, HILLS, HOT, MOON, SEA, SKY, SUN, hour } from './Palette';
import { Hills } from './Hills';

/** The sun's path leans over toward +z, so walls facing north and south get sun too. */
const TILT = 0.42;
/** css pixels to one cell of the sky, about what the title uses */
const CELL = 2.6;
const CLOUD_H = 176;

const smooth = (a: number, b: number, x: number): number => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const hex = (h: number): THREE.Color => new THREE.Color(h);
const rgb = (r: number, g: number, b: number): THREE.Color => new THREE.Color(r, g, b);
const GLOW = hex(0xe59a4a);
const RAIN_SKY = ['#56606a', '#5d6770', '#666f76', '#6f777b', '#797f80', '#838785', '#8c8f8a', '#95968f'].map((c) => new THREE.Color(c));
const STORM_SKY = ['#232a34', '#28303a', '#2e3640', '#353d46', '#3d444b', '#454b50', '#4d5255', '#55595a'].map((c) => new THREE.Color(c));
const RAIN_FILL = rgb(0.35, 0.385, 0.43);
const FLASH = hex(0xeef2ff);
const pickN = (a: number[], i: number, f: number): number => a[i] + (a[i + 1] - a[i]) * f;

const SKY_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = (projectionMatrix * modelViewMatrix * vec4(position, 1.0)).xyww; // pinned to the far plane
}
`;
const SKY_FRAG = /* glsl */ `
precision highp sampler2D;
varying vec3 vDir;
uniform float uTime;
uniform float uCells;     // cells to a full turn
uniform sampler2D uPaint; // r: cloud tone, g: star, b: its clock
uniform vec4 uDrift;      // clouds, stars (in cells), star light, cloud cover
uniform sampler2D uHills;
uniform vec3 uHill[3];
uniform vec4 uShore;      // where each range meets the water, and the sea's own edge
uniform vec4 uHillP;      // on, warm rim, sun tone, moon tone
uniform vec3 uFarSea;
uniform vec3 uCloud[3];
uniform vec3 uSunCol;
uniform vec3 uRim;
uniform sampler2D uMoon;
uniform vec4 uMoonP;      // direction, light
uniform float uAurora;
uniform float uRainbow;
uniform vec4 uStreak;     // shooting star: head (turn, row), slope, light
${SKY_GLSL}
float dither4(vec2 a) {
  a = mod(a, 4.0);
  vec2 h = floor(a * 0.5), l = a - h * 2.0;
  // (the title's 4x4 Bayer square)
  float lo = l.x < 0.5 ? (l.y < 0.5 ? 0.0 : 3.0) : (l.y < 0.5 ? 2.0 : 1.0);
  float hi = h.x < 0.5 ? (h.y < 0.5 ? 0.0 : 3.0) : (h.y < 0.5 ? 2.0 : 1.0);
  return (lo * 4.0 + hi + 0.5) / 16.0;
}
#ifdef HQ
float h31(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vn(vec3 x) {
  vec3 i = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h31(i), h31(i + vec3(1, 0, 0)), f.x), mix(h31(i + vec3(0, 1, 0)), h31(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(h31(i + vec3(0, 0, 1)), h31(i + vec3(1, 0, 1)), f.x), mix(h31(i + vec3(0, 1, 1)), h31(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
#endif
void main() {
  vec3 d = normalize(vDir);
  if (uSkyP.y > 0.999) {
    gl_FragColor = vec4(skyColor(d), 1.0);
  } else {
    // which cell: square ones all the way up (the row counts like a sea chart's),
    // half as many round a ring whenever the ring has shrunk to half
    float unit = 6.2831853 / uCells;
    float y = clamp(d.y, -0.995, 0.995), v = 0.5 * log((1.0 + y) / (1.0 - y));
    float big = v > 2.0 ? 4.0 : v > 1.3 ? 2.0 : 1.0;
    vec2 cell = vec2(floor(atan(d.z, d.x) / (unit * big)), floor(v / (unit * big)));
    float az = (cell.x + 0.5) * unit * big, cv = (cell.y + 0.5) * unit * big;
    float ev = exp(cv), ch = 2.0 / (ev + 1.0 / ev);
    vec3 c = vec3(cos(az) * ch, 1.0 - 2.0 / (ev * ev + 1.0), sin(az) * ch);
    float th = dither4(cell);
    vec2 pix = vec2(az / unit, cell.y * big);
    vec3 col;
    // what stands in front decides what has to be worked out at all: hills, clouds, open sky
    vec3 h = vec3(-9.0);
    if (uHillP.x > 0.0 && cv < 1.4) h = textureLod(uHills, vec2(az / 6.2831853, 0.5), 0.0).rgb;
    bool land = uHillP.x > 0.0 ? cv < max(max(h.x, h.y), max(h.z, uShore.w)) : c.y < 0.0;
    float cl = !land && c.y > 0.0 && pix.y < ${CLOUD_H}.0 ? textureLod(uPaint, vec2(fract((pix.x + uDrift.x) / uCells), (pix.y + 0.5) / ${CLOUD_H}.0), 0.0).r : 0.0;
    if (land) {
      col = farColor(c, uFarSea);
      if (uHillP.x > 0.0) {
        float warm = uHillP.y * (0.35 + 0.65 * (0.5 + 0.5 * dot(normalize(c.xz), normalize(uSunDir.xz + 1e-4))));
        float cellH = unit * big;
        for (int i = 2; i >= 0; i--) {
          float top = h[i];
          if (cv < top) {
            vec3 t = farColor(c, uHill[i]);
            // mist gathers at their feet
            float foot = clamp(1.0 - (cv - uShore[i]) / max(0.16, (top - uShore[i]) * 0.75), 0.0, 1.0);
            float mf = foot * foot * 3.2, mi = floor(mf);
            t = mix(t, i < 2 ? uHill[i + 1] : mix(uHill[2], uRamp[5], 0.5), (mi + step(1.0 - th, clamp((mf - mi - 0.5) * 2.2 + 0.5, 0.0, 0.999))) / 5.0);
            col = cv > top - cellH ? mix(t, uRim, warm) : t;
          }
          if (i > 0 && cv < uShore[i]) col = farColor(c, uFarSea); // water in front of them
        }
      }
    } else if (cl > 0.1) {
      vec3 cc = cl > 0.9 ? uCloud[2] : cl > 0.5 ? uCloud[1] : uCloud[0];
      float s = max(dot(c, uSunDir), 0.0); s *= s; s *= s;
      cc = mix(cc, cl > 0.5 ? uRamp[7] * 1.05 : uRamp[6], min(1.0, floor(s * uDrift.w * 4.0 + th) / 4.0));
      col = cc;
    } else {
      float tone = skyTone(c);
      float ms = max(dot(c, uMoonP.xyz), 0.0);
      ms *= ms; ms *= ms; ms *= ms; ms *= ms; ms *= ms;
      tone = min(tone + ms * uHillP.w, 7.0);
      // (flat tones with a seam of stitches between them, not stitches all over)
      float tf = floor(tone);
      col = uRamp[int(min(tf + step(1.0 - th, clamp((tone - tf - 0.5) * 1.5 + 0.5, 0.0, 0.999)), 7.0))];
      if (c.y > 0.0) {
        // stars and clouds come painted, and drift a whole cell at a time
        if (uDrift.z > 0.01) {
          vec4 st = textureLod(uPaint, vec2(fract((pix.x + uDrift.y) / uCells), (pix.y + 0.5) / ${CLOUD_H}.0), 0.0);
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
          col += au / max(max(au.g, au.b), 0.001) * floor(k * 3.0 + th) / 3.0 * 0.17;
        }
        if (uRainbow > 0.01) {
          float a = acos(clamp(dot(c, -uSunDir), -1.0, 1.0)), x = (a - 0.685) / 0.065;
          if (x > 0.0 && x < 1.0) {
            vec3 hue = clamp(abs(fract(0.78 - floor(x * 6.0) / 6.0 * 0.78 + vec3(0.0, 2.0 / 3.0, 1.0 / 3.0)) * 6.0 - 3.0) - 1.0, 0.0, 1.0);
            col = mix(col, col * 0.5 + hue * 0.42 + 0.06, 0.5 * uRainbow * smoothstep(-0.02, 0.12, c.y));
          }
        }
#endif
        // the sun: a disc of whole cells in two tones
        float sa = 1.0 - dot(c, uSunDir);
        if (uHillP.z > 0.0 && sa < 0.0024) col = mix(col, sa < 0.0015 ? uSunCol : uRamp[7] * 1.08, uHillP.z);
        if (uMoonP.w > 0.01 && dot(c, uMoonP.xyz) > 0.99) {
          float mv = 0.5 * log((1.0 + uMoonP.y) / (1.0 - uMoonP.y)), ma = atan(uMoonP.z, uMoonP.x);
          float da = az - ma; da -= 6.2831853 * floor(da / 6.2831853 + 0.5);
          vec2 m = vec2(floor(da / unit / big + 8.0), floor((mv - cv) / unit / big + 8.0));
          if (m.x >= 0.0 && m.y >= 0.0 && m.x < 16.0 && m.y < 16.0) { vec4 t = textureLod(uMoon, (m + 0.5) / 16.0, 0.0); col = mix(col, t.rgb, t.a * uMoonP.w); }
        }
        vec2 q = vec2(az - uStreak.x, cv - uStreak.y); q.x -= 6.2831853 * floor(q.x / 6.2831853 + 0.5);
        if (uStreak.w > 0.0 && q.x > 0.0 && q.x < 0.22 && abs(q.y - q.x * uStreak.z) < unit * 0.6) col += vec3(0.9, 0.86, 0.7) * uStreak.w * (1.0 - q.x / 0.22);
      }
    }
    if (uSkyP.z > 0.0) col = mix(col, uMistCol, floor(uSkyP.z * (1.0 - smoothstep(0.0, 0.3, c.y)) * 6.0 + th) / 6.0);
    gl_FragColor = vec4(col, 1.0);
  }
  #include <colorspace_fragment>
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
  private mat: THREE.ShaderMaterial;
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
  private hdr = false;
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
        ...skyUniforms(), uFarSea: ENV.uFarSea, uTime: { value: 0 }, uCells: { value: 544 }, uPaint: { value: null }, uDrift: { value: new THREE.Vector4() },
        uHills: { value: this.hills.tex }, uHill: { value: tones(3) }, uHillP: { value: new THREE.Vector4() }, uShore: { value: this.hills.shore }, uCloud: { value: tones(3) },
        uSunCol: { value: new THREE.Color() }, uRim: { value: new THREE.Color() }, uMoon: { value: this.moonTex }, uMoonP: { value: new THREE.Vector4() },
        uAurora: { value: 0 }, uRainbow: { value: 0 }, uStreak: { value: new THREE.Vector4() },
      },
      vertexShader: SKY_VERT, fragmentShader: SKY_FRAG,
      side: THREE.BackSide, depthWrite: false, depthFunc: THREE.LessEqualDepth,
    });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 24), this.mat);
    // drawn after the solid world, so only the pixels where sky shows cost anything
    this.dome.renderOrder = 20;
    this.dome.frustumCulled = false;
    scene.add(this.dome);
    this.measure();
  }

  /** Extra sky detail in the pixel shader (desktop), and room above white (post). */
  setQuality(hq: boolean, hdr: boolean): void {
    this.hdr = hdr;
    if (hq === !!this.mat.defines?.HQ) return;
    this.mat.defines = hq ? { HQ: 1 } : {};
    this.mat.needsUpdate = true;
  }

  setPixelRatio(_r: number): void { this.measure(); }

  /** As many cells as make each about CELL css pixels at the middle of the view. */
  private measure(): void {
    const h = typeof window === 'undefined' ? 720 : window.innerHeight, f = h / 2 / Math.tan(35 * Math.PI / 180);
    const cell = CELL * Math.max(1, h / 620); // (a big screen sits further off)
    const n = Math.max(384, Math.min(1024, Math.round(f * Math.PI * 2 / cell / 32) * 32));
    if (n === this.cells) return;
    this.cells = n;
    (this.mat.uniforms.uPaint.value as THREE.Texture | null)?.dispose();
    this.mat.uniforms.uPaint.value = paintSky(n);
    this.mat.uniforms.uCells.value = n;
  }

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
    e.uGlow.value.copy(GLOW);
    const low = Math.pow(Math.max(0, 1 - Math.abs(sy) / 0.5), 1.5);
    e.uRampP.value.set(pickN(AWAY, i, f) * clear, pickN(HOT, i, f) * clear, (0.1 + 0.3 * low) * clear * dayK, 0);
    e.uSkyP.value.set(0, 0, 0, 0);
    const hill = u.uHill.value as THREE.Color[];
    for (let k = 0; k < 3; k++) {
      hill[k].copy(HILLS[i][k]).lerp(HILLS[i + 1][k], f);
      if (wet > 0) hill[k].lerp(ramp[k + 2], wet * 0.8).multiplyScalar(1 - 0.14 * wet * (2 - k));
    }
    e.uFarLand.value.copy(hill[0]);
    pick(SEA, e.uFarSea.value).lerp(ramp[4], wet * 0.8);
    (u.uRim.value as THREE.Color).copy(ramp[6]).lerp(ramp[5], 0.35);

    // --- light ------------------------------------------------------------------
    // the sun hands over to the moon while both are too low to throw light
    const sunUp = sy > -0.055;
    const key = e.uKeyCol.value;
    if (sunUp) {
      e.uKeyDir.value.set(sx, sy, sz);
      pick(SUN, key);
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
    const bright = this.hdr ? 1 : 0, sunK = sy > -0.12 && clear > 0.03 ? clear : 0;
    (u.uSunCol.value as THREE.Color).copy(ramp[7]).lerp(this.tmp.setRGB(1, 0.94, 0.78), 0.75).multiplyScalar(1 + bright * 2.5);
    const night = Math.max(0, 1 - dayK * 1.6) * clear, moonK = clear * (1 - dayK * 0.85);
    (u.uMoonP.value as THREE.Vector4).set(-sx, -sy, -sz, sy < 0.2 ? moonK : 0);
    (u.uHillP.value as THREE.Vector4).set(this.hills.on ? 1 : 0, 0.5 * clear * dayK + 0.12, sunK, (1.1 + 1.6 * moonFull) * night);
    const turn = this.cells / (Math.PI * 2);
    (u.uDrift.value as THREE.Vector4).set(Math.floor(q.elapsed * 0.35), Math.floor(ang * turn), night, 0.25 + 0.75 * low);
    const cl = u.uCloud.value as THREE.Color[];
    // by day cream over blue shade; at dusk the embers' colours; at night a little paler than the sky
    cl[0].copy(ramp[3]).lerp(this.tmp.setRGB(0.47, 0.55, 0.58), 0.55 * dayK * (1 - low)).lerp(ramp[2], 0.25 * low);
    cl[1].copy(ramp[5]).lerp(this.tmp.setRGB(0.77, 0.77, 0.67), 0.6 * dayK * (1 - low));
    cl[2].copy(ramp[6]).lerp(this.tmp.setRGB(0.95, 0.9, 0.76), 0.85 * dayK * (1 - low * 0.6));
    if (night > 0) for (let k = 0; k < 3; k++) cl[k].lerp(ramp[k + 2], night * 0.75);
    if (wet > 0) { const g = (0.4 - storm * 0.2) * lvl; for (let k = 0; k < 3; k++) cl[k].lerp(this.tmp.setRGB(g, g * 1.03, g * 1.05).multiplyScalar(0.7 + k * 0.2), wet); }
    if (q.flash > 0) for (const c of cl) c.lerp(FLASH, q.flash);
    u.uAurora.value = q.aurora;
    u.uRainbow.value = q.rainbow * smooth(-0.02, 0.1, sy);
    this.updateStreak(dt, night);
  }

  /** Now and then on a clear night a star falls. */
  private updateStreak(dt: number, night: number): void {
    const u = this.mat.uniforms.uStreak.value as THREE.Vector4, a = this.streakAt;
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

  dispose(): void { this.scene.remove(this.dome); this.hills.dispose(); }
}

/** The uniforms SKY_GLSL reads. */
export function skyUniforms(): Record<string, THREE.IUniform> {
  const e = ENV;
  return {
    uZenith: e.uZenith, uHorizon: e.uHorizon, uRamp: e.uRamp, uRampP: e.uRampP, uSunDir: e.uSunDir, uMistCol: e.uMistCol,
    uFlatCol: e.uFlatCol, uFlatTop: e.uFlatTop, uFlatLow: e.uFlatLow, uSkyP: e.uSkyP, uFarLand: e.uFarLand, uFarSea: e.uFarSea,
  };
}

/** Clouds (r: three tones) and stars (g light, b clock), a full turn wide. Banks with
 *  flat feet low down, heaps higher up, and the long thin streaks of the title. */
function paintSky(N: number): THREE.DataTexture {
  const H = CLOUD_H, d = new Uint8Array(N * H * 4), tone = new Uint8Array(N * H);
  let seed = 70231;
  const rnd = (): number => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const k = N / 544;
  const at = (x: number, y: number): number => y * N + ((x % N) + N) % N;
  const B = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  const bayer = (x: number, y: number): number => (B[(y & 3) * 4 + (((x % 4) + 4) & 3)] + 0.5) / 16;
  /** a heap of round lumps on a flat foot */
  const heap = (cx: number, y0: number, w: number, h: number, rag: number): void => {
    const lumps: [number, number, number][] = [], n = 3 + Math.floor(w / 13);
    for (let i = 0; i < n; i++) { const t = (i + 0.2 + rnd() * 0.6) / n, mid = Math.sin(Math.PI * Math.min(0.96, Math.max(0.04, t))); lumps.push([(t - 0.5) * w, h * (0.35 + 0.65 * rnd()) * mid ** 0.8, (0.11 + rnd() * 0.11) * w + 3]); }
    for (let x = -Math.ceil(w * 0.62); x <= w * 0.62; x++) {
      let top = 0;
      for (const [lx, lh, lr] of lumps) { const q = 1 - ((x - lx) / lr) ** 2; if (q > 0) top = Math.max(top, lh * Math.sqrt(q)); }
      const foot = Math.abs(x) < w * 0.5 - 2 ? 1 + Math.round(rag * (0.5 + 0.5 * Math.sin(x * 0.21 + cx))) : 0;
      const t = Math.round(Math.max(top, foot));
      for (let y = 0; y < t; y++) {
        const p = at(Math.round(cx + x), y0 + y); if (y0 + y >= H) continue;
        // lit along the top, body, shade at the foot; each lump rounds off on its own
        let own = 9; for (const [lx, lh, lr] of lumps) { const q = 1 - ((x - lx) / lr) ** 2; if (q > 0) { const e = lh * Math.sqrt(q) - y; if (e >= 0 && e < own) own = e; } }
        const v = 3.35 - (t - y) * 0.2 / k - (1 - y / Math.max(3, h * 0.8)) * 1.0 - (x / w) * 0.45 + (own < 1.6 * k ? 0.45 : own < 3.5 * k ? 0.15 : 0);
        tone[p] = Math.max(1, Math.min(3, Math.floor(v) + ((v - Math.floor(v) - 0.5) * 2.2 + 0.5 > 1 - bayer(Math.round(cx + x), y0 + y) ? 1 : 0)));
      }
    }
  };
  /** a thin streak, thick in the middle, broken toward its ends */
  const streak = (cx: number, y: number, n: number, thick: number, c: number): void => {
    for (let x = 0; x < n; x++) { const t = Math.round(Math.sin(x / n * Math.PI) * thick); for (let q = 0; q <= t; q++) if (Math.sin(x * 0.37 + cx) + Math.sin(x * 0.13 + cx * 3) > (q === t ? -0.5 : -1.3) - Math.sin(x / n * Math.PI)) tone[at(Math.round(cx + x), y + q)] = q === t && c > 1 ? c : Math.max(1, c - 1); }
  };
  for (let i = 0; i < 16; i++) heap((i + rnd() * 0.8) / 16 * N, Math.round((3 + rnd() * 9) * k), (24 + rnd() * 46) * k, (4 + rnd() * 7) * k, 1);
  for (let i = 0; i < 5; i++) heap((i + 0.15 + rnd() * 0.7) / 5 * N, Math.round((21 + rnd() * 18) * k), (38 + rnd() * 48) * k, (13 + rnd() * 13) * k, 1.4);
  for (let i = 0; i < 10; i++) streak((i + rnd()) / 10 * N, Math.round((8 + rnd() * rnd() * 46) * k), (26 + rnd() * 54) * k, rnd() < 0.5 ? 2 : 1, rnd() < 0.6 ? 2 : 3);
  for (let p = 0; p < N * H; p++) { d[p * 4] = [0, 70, 160, 255][tone[p]]; d[p * 4 + 3] = 255; }
  // stars, a third of them crowded into a band that leans over the sky
  for (let i = 0; i < N * 1.5; i++) {
    const x = Math.floor(rnd() * N), band = i % 3 === 0;
    const y = band ? Math.round(H * (0.5 + 0.36 * Math.sin(x / N * Math.PI * 2) + (rnd() + rnd() - 1) * 0.16)) : Math.floor(rnd() * H);
    if (y < 2 || y >= H) continue;
    const p = at(x, y) * 4, b = rnd();
    d[p + 1] = b > 0.94 ? 255 : b > 0.6 ? 170 : band ? 90 : 120; d[p + 2] = Math.floor(rnd() * 255);
  }
  const tex = new THREE.DataTexture(d, N, H, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.magFilter = tex.minFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  return tex;
}
