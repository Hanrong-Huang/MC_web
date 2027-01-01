// The sky: gradient dome with coloured dusk, sun and moon with their glow, a
// star field with a milky way, side-lit blocky clouds, shooting stars, aurora
// over the snow, a rainbow after rain. Also decides the light of the hour (key
// light, sky fill, haze) and writes it into the shared ENV uniforms.

import * as THREE from 'three';
import { ENV, SKY_GLSL } from './Env';

const CLOUD_CELL = 12;
const CLOUD_N = 64; // cells per repeat period
const CLOUD_Y = 172;
const CLOUD_TILE = 16; // cells per tile side
const CLOUD_FAR = 380;
/** The sun's path leans over toward +z, so walls facing north and south get sun too. */
const TILT = 0.42;

const smooth = (a: number, b: number, x: number): number => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const hex = (h: number, k = 1): THREE.Color => new THREE.Color(h).multiplyScalar(k);
const rgb = (r: number, g: number, b: number): THREE.Color => new THREE.Color(r, g, b);

// --- the hours, keyed by the sun's height (sine of its elevation) ------------
const AT = [-0.36, -0.16, -0.04, 0.05, 0.18, 0.42, 0.9];
const ZENITH = [hex(0x0b1434), hex(0x18264f), hex(0x2f4a85), hex(0x4a74b8), hex(0x5a92dc), hex(0x4f92ea), hex(0x4a8fea)];
const HORIZON = [hex(0x1b2a4e), hex(0x3d4570), hex(0x9c8398), hex(0xe6b088), hex(0xecd2c0), hex(0xb8d6f4), hex(0xb4d6f7)];
const GLOW = [hex(0xff4a20), hex(0xff6030), hex(0xff7230), hex(0xff8c3a), hex(0xffbc66), hex(0xffe9c8), hex(0xffeed4)];
const GLOW_K = [0, 0.3, 0.85, 1, 0.75, 0.24, 0.14];
const PINK = hex(0xe07a92);
const PINK_K = [0, 0.4, 0.75, 0.42, 0.08, 0, 0];
/** warm sunlight, by height */
const SUN = [rgb(0, 0, 0), rgb(0, 0, 0), rgb(0.12, 0.03, 0.01), rgb(1.15, 0.52, 0.2), rgb(1.28, 0.83, 0.45), rgb(1.14, 0.97, 0.76), rgb(1.08, 0.98, 0.84)];
/** light of the sky itself on a face turned up */
const FILL = [rgb(0.044, 0.06, 0.155), rgb(0.078, 0.1, 0.19), rgb(0.19, 0.19, 0.28), rgb(0.31, 0.28, 0.33), rgb(0.36, 0.37, 0.42), rgb(0.36, 0.44, 0.56), rgb(0.36, 0.44, 0.57)];
const MOON = rgb(0.135, 0.175, 0.36);
const CLOUD_LIT = [hex(0x3c4a70), hex(0x59628c), hex(0xc88a92), hex(0xffc39a), hex(0xfff0dc), hex(0xffffff), hex(0xffffff)];
const CLOUD_SHADE = [hex(0x232d4c), hex(0x3a4168), hex(0x6f6486), hex(0x9e8ea6), hex(0xb4bfd2), hex(0xc2d2e6), hex(0xc4d4e8)];
const CLOUD_GLOW = [rgb(0, 0, 0), rgb(0.25, 0.05, 0.08), rgb(0.95, 0.22, 0.14), rgb(0.95, 0.4, 0.16), rgb(0.3, 0.2, 0.1), rgb(0.06, 0.05, 0.03), rgb(0.03, 0.03, 0.02)];
const RAIN_ZENITH = hex(0x5c6675), RAIN_HORIZON = hex(0x848d99), RAIN_FILL = rgb(0.36, 0.4, 0.46);
const STORM_ZENITH = hex(0x2a3240), STORM_HORIZON = hex(0x4c565f);
const FLASH = hex(0xeef2ff);

function at(h: number): { i: number; f: number } {
  let i = 0;
  while (i < AT.length - 2 && h > AT[i + 1]) i++;
  const f = Math.max(0, Math.min(1, (h - AT[i]) / (AT[i + 1] - AT[i])));
  return { i, f };
}
const pickN = (a: number[], i: number, f: number): number => a[i] + (a[i + 1] - a[i]) * f;

const SKY_VERT = /* glsl */ `
varying vec3 vCol;
varying vec3 vDir;
${SKY_GLSL}
void main() {
  vDir = position;
  vCol = skyColor(normalize(position));
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww; // pinned to the far plane
}
`;
const SKY_FRAG = /* glsl */ `
varying vec3 vCol;
varying vec3 vDir;
uniform float uTime;
uniform float uNight;     // star visibility
uniform float uAurora;
uniform float uRainbow;
uniform vec3 uSunDir;
uniform mat3 uStarRot;    // world direction -> star space
uniform vec4 uStreak;     // shooting star: head direction, brightness
uniform vec3 uStreakTail;
float h31(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vn(vec3 x) {
  vec3 i = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h31(i), h31(i + vec3(1, 0, 0)), f.x), mix(h31(i + vec3(0, 1, 0)), h31(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(h31(i + vec3(0, 0, 1)), h31(i + vec3(1, 0, 1)), f.x), mix(h31(i + vec3(0, 1, 1)), h31(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
void main() {
  vec3 col = vCol;
#ifdef HQ
  vec3 d = normalize(vDir);
  if (uNight > 0.01 && d.y > -0.05) {
    float up = smoothstep(-0.02, 0.3, d.y);
    // milky way: a ragged band of starlight with a dark lane down its middle
    vec3 q = uStarRot * d;
    float b = dot(q, vec3(0.36, 0.48, 0.8));
    float band = exp(-b * b * 17.0);
    if (band > 0.02) {
      float n = vn(q * 7.0) * 0.4 + vn(q * 17.0) * 0.3 + vn(q * 41.0) * 0.2 + vn(q * 90.0) * 0.1;
      float lane = smoothstep(0.02, 0.14, abs(b + (vn(q * 7.0 + 9.0) - 0.5) * 0.2));
      col += mix(vec3(0.045, 0.07, 0.16), vec3(0.15, 0.14, 0.19), n) * band * (0.16 + n * n * n * 2.6) * (0.25 + 0.75 * lane) * uNight * up * 0.95;
    }
    if (uAurora > 0.01 && d.y > 0.02) {
      vec2 p = d.xz / (d.y + 0.25);
      vec3 au = vec3(0.0);
      for (int i = 0; i < 7; i++) {
        float h = float(i) / 7.0;
        vec2 a = p * (1.0 + h * 0.42);
        float w = vn(vec3(a * vec2(0.9, 1.6) + vec2(uTime * 0.02, 0.0), uTime * 0.03)) * 2.0 - 1.0;
        float r = 1.0 - abs(w + sin(a.x * 1.4 + uTime * 0.05) * 0.25);
        r = r * r * r; r *= r * r;
        float fine = 0.65 + 0.35 * vn(vec3(a.x * 9.0 + w * 4.0, a.y * 2.0, uTime * 0.25));
        au += mix(vec3(0.08, 0.75, 0.36), vec3(0.42, 0.18, 0.72), h) * r * fine * (1.0 - h * 0.75);
      }
      col += au * 0.12 * uAurora * uNight * smoothstep(0.02, 0.25, d.y) * (1.0 - smoothstep(0.75, 1.0, d.y));
    }
    if (uStreak.w > 0.0) {
      vec3 a = uStreak.xyz, ab = uStreakTail - a;
      float k = clamp(dot(d - a, ab) / dot(ab, ab), 0.0, 1.0);
      float r = length(d - a - ab * k);
      col += vec3(0.85, 0.92, 1.0) * uStreak.w * (1.0 - k) * (1.0 - k) * smoothstep(0.0028, 0.0004, r);
    }
  }
  if (uRainbow > 0.01 && d.y > -0.02) {
    float a = acos(clamp(dot(d, -uSunDir), -1.0, 1.0));
    float x = (a - 0.685) / 0.065; // 0 violet (inside) .. 1 red (outside)
    float w = smoothstep(0.0, 0.2, x) * (1.0 - smoothstep(0.8, 1.0, x));
    vec3 hue = clamp(abs(fract(0.78 - x * 0.78 + vec3(0.0, 2.0 / 3.0, 1.0 / 3.0)) * 6.0 - 3.0) - 1.0, 0.0, 1.0);
    float x2 = (0.96 - a) / 0.09; // the faint second bow, colours turned round
    float w2 = smoothstep(0.0, 0.3, x2) * (1.0 - smoothstep(0.7, 1.0, x2)) * 0.3;
    vec3 hue2 = clamp(abs(fract(0.78 - x2 * 0.78 + vec3(0.0, 2.0 / 3.0, 1.0 / 3.0)) * 6.0 - 3.0) - 1.0, 0.0, 1.0);
    float inside = (1.0 - smoothstep(0.66, 0.7, a)) * 0.05;
    float k = uRainbow * smoothstep(-0.02, 0.12, d.y);
    // colours laid over the sky (added to it, a bright blue swallows the reds)
    col = mix(col, col * 0.45 + hue * 0.62, w * 0.5 * k);
    col = mix(col, col * 0.45 + hue2 * 0.62, w2 * 0.5 * k);
    col += inside * k;
  }
#endif
#if defined(HQ) || defined(PACKED)
  // a grain of dither keeps the long gradients from banding
#ifdef PACKED
  col *= 1.0 + (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) * 0.03; // (the target's own steps)
#else
  col += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.0025 * (0.2 + col);
#endif
#endif
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}
`;

const STAR_VERT = /* glsl */ `
attribute vec3 aStar; // size, phase, warmth
uniform float uTime;
uniform float uStarAlpha;
uniform float uPixelRatio;
varying vec4 vC;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  gl_Position = (projectionMatrix * viewMatrix * wp).xyww;
  gl_PointSize = aStar.x * uPixelRatio;
  float tw = 0.65 + 0.35 * sin(uTime * (1.1 + aStar.y * 2.3) + aStar.y * 37.0);
  vec3 d = normalize(wp.xyz - cameraPosition);
  float a = uStarAlpha * tw * smoothstep(-0.02, 0.25, d.y) * (0.35 + aStar.y * 0.65) * min(aStar.x, 1.0);
  vC = vec4(mix(vec3(0.72, 0.84, 1.0), vec3(1.0, 0.9, 0.72), aStar.z) * a, a);
}
`;
const STAR_FRAG = /* glsl */ `
varying vec4 vC;
uniform float uBoost;
void main() {
  gl_FragColor = vec4(vC.rgb * uBoost, vC.a);
  #include <colorspace_fragment>
}
`;

const CLOUD_VERT = /* glsl */ `
attribute float aFace;
uniform vec3 uLit;
uniform vec3 uShade;
uniform vec3 uGlowC;
uniform vec3 uKeyDir;
uniform float uCloudFar;
varying vec4 vC;
${SKY_GLSL}
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  float ax = floor(aFace * 0.5 + 0.01);
  vec3 N = vec3(ax < 0.5, ax > 0.5 && ax < 1.5, ax > 1.5) * (1.0 - 2.0 * mod(aFace, 2.0));
  vec3 toV = wp.xyz - cameraPosition;
  vec3 d = normalize(toV);
  // the side toward the light is bright, the rest takes the sky's shade
  float nl = dot(N, uKeyDir);
  float lit = clamp(nl * 0.75 + 0.3 + max(N.y, 0.0) * 0.35, 0.0, 1.0);
  vec3 c = mix(uShade, uLit, lit);
  // low sun: sides and undersides catch fire, and the rims in front of it glow
  float s = max(dot(d, uSunDir), 0.0);
  float warm = clamp(dot(N, uSunDir) * 0.8 + 0.25, 0.0, 1.0) + max(-N.y, 0.0) * 0.45;
  c += uGlowC * (warm * (0.35 + 0.65 * (0.5 + 0.5 * dot(d, uSunDir))) + s * s * s * s * s * s * 0.9);
  // thin out into the sky behind, and pale toward it on the way
  float r = length(toV.xz) / uCloudFar;
  vec3 sky = skyColor(d);
  vC = vec4(mix(c, sky, smoothstep(0.15, 1.0, r) * 0.65), 1.0 - smoothstep(0.45, 1.0, r));
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;
const CLOUD_FRAG = /* glsl */ `
uniform float uCloudAlpha;
varying vec4 vC;
void main() {
  gl_FragColor = vec4(vC.rgb, uCloudAlpha * vC.a);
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
  private domeMat: THREE.ShaderMaterial;
  private sun: THREE.Mesh;
  private sunHalo: THREE.Mesh;
  private moon: THREE.Mesh;
  private moonHalo: THREE.Mesh;
  private moonTex: THREE.CanvasTexture;
  private moonCanvas: HTMLCanvasElement;
  private moonPhase = -1;
  dayCount = 0;
  private lastT = -1;
  private stars: THREE.Points;
  private starsMat: THREE.ShaderMaterial;
  private clouds = new THREE.Group();
  /** cloud cell coverage (1 texel per cell, repeating), for water reflections */
  cloudMap!: THREE.DataTexture;
  private cloudTiles: { cx: number; cz: number; meshes: THREE.Mesh[] }[] = [];
  private cloudMat: THREE.ShaderMaterial;
  /** what the water needs to mirror the clouds: origin x, z, visibility */
  readonly cloudInfo = new THREE.Vector3();
  readonly cloudCol = new THREE.Color(1, 1, 1);
  /** everything that can't be seen from inside a liquid */
  readonly objs: THREE.Object3D[];
  /** the hour's day share, for others (0 night .. 1 day) */
  dayK = 1;
  private hdr = false;
  private tmp = new THREE.Color();
  private streakT = 12;
  private streakA = new THREE.Vector3();
  private streakV = new THREE.Vector3();
  private streakLife = 0;

  constructor(private scene: THREE.Scene, pixelRatio: number) {
    const e = ENV;
    this.domeMat = new THREE.ShaderMaterial({
      uniforms: {
        ...skyUniforms(), uTime: { value: 0 }, uNight: { value: 0 }, uAurora: { value: 0 }, uRainbow: { value: 0 },
        uStarRot: { value: new THREE.Matrix3() }, uStreak: { value: new THREE.Vector4() }, uStreakTail: { value: new THREE.Vector3() },
      },
      vertexShader: SKY_VERT, fragmentShader: SKY_FRAG,
      side: THREE.BackSide, depthWrite: false, depthFunc: THREE.LessEqualDepth,
    });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(10, 64, 48), this.domeMat);
    // drawn after the solid world, so only the pixels where sky shows cost anything
    this.dome.renderOrder = 20;
    this.dome.frustumCulled = false;
    scene.add(this.dome);

    // sun (square core + soft additive halo) and moon (pixel art with phases)
    this.sun = skyQuad(this.makeSunTexture(), 46, THREE.AdditiveBlending);
    this.sunHalo = skyQuad(this.makeHaloTexture(), 210, THREE.AdditiveBlending);
    this.sunHalo.renderOrder = -3;
    this.moonCanvas = document.createElement('canvas');
    this.moonCanvas.width = 16; this.moonCanvas.height = 16;
    this.moonTex = new THREE.CanvasTexture(this.moonCanvas);
    this.moonTex.magFilter = THREE.NearestFilter;
    this.moonTex.minFilter = THREE.NearestFilter;
    this.moonTex.colorSpace = THREE.SRGBColorSpace;
    this.drawMoon(0);
    this.moon = skyQuad(this.moonTex, 38, THREE.NormalBlending);
    this.moonHalo = skyQuad((this.sunHalo.material as THREE.MeshBasicMaterial).map!, 170, THREE.AdditiveBlending);
    this.moonHalo.renderOrder = -3;
    scene.add(this.sunHalo, this.sun, this.moonHalo, this.moon);

    // stars: tiny square points that twinkle and wheel with the sky, a third
    // of them crowded along the milky way
    const pos: number[] = [], star: number[] = [];
    let seed = 12345;
    const rng = (): number => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const bn = new THREE.Vector3(0.36, 0.48, 0.8).normalize(), v = new THREE.Vector3();
    const many = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches ? 1250 : 1900;
    for (let i = 0; i < many; i++) {
      const milky = i >= 900;
      for (;;) {
        v.set(rng() * 2 - 1, rng() * 2 - 1, rng() * 2 - 1);
        const l = v.length();
        if (l > 1 || l < 0.05) continue;
        v.divideScalar(l);
        if (milky && rng() > Math.exp(-Math.pow(v.dot(bn), 2) * 26)) continue;
        break;
      }
      pos.push(v.x * 450, v.y * 450, v.z * 450);
      const b = rng();
      star.push(milky ? 0.7 + b * 0.5 : b > 0.95 ? 2.6 : b > 0.7 ? 1.8 : 1.2, rng(), rng());
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    sg.setAttribute('aStar', new THREE.Float32BufferAttribute(star, 3));
    this.starsMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uStarAlpha: { value: 0 }, uPixelRatio: { value: pixelRatio }, uBoost: { value: 1 } },
      vertexShader: STAR_VERT, fragmentShader: STAR_FRAG,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    this.stars = new THREE.Points(sg, this.starsMat);
    this.stars.renderOrder = -4;
    this.stars.frustumCulled = false;
    scene.add(this.stars);

    // clouds: a blocky 12x12-cell layer with lit sides. A depth-only pass
    // first, then color with depthFunc LEQUAL, so only the nearest cloud
    // surface blends over the sky (no see-through stacking of cloud faces).
    const cu = {
      ...skyUniforms(), uKeyDir: e.uKeyDir,
      uLit: { value: new THREE.Color(1, 1, 1) }, uShade: { value: new THREE.Color(1, 1, 1) }, uGlowC: { value: new THREE.Color(0, 0, 0) },
      uCloudAlpha: { value: 0.85 }, uCloudFar: { value: CLOUD_FAR },
    };
    this.cloudMat = new THREE.ShaderMaterial({
      uniforms: cu, vertexShader: CLOUD_VERT, fragmentShader: CLOUD_FRAG,
      transparent: true, depthWrite: false, depthFunc: THREE.LessEqualDepth,
    });
    const depthMat = new THREE.ShaderMaterial({
      vertexShader: 'void main() { gl_Position = projectionMatrix * viewMatrix * (modelMatrix * vec4(position, 1.0)); }',
      fragmentShader: 'void main() { gl_FragColor = vec4(0.0); }',
      transparent: true, colorWrite: false, depthWrite: true,
    });
    // the layer is split into tiles so only those near the camera (and in
    // view) are drawn: at a grazing angle the far cloud faces stack up into a
    // lot of overdraw for fragments the distance fade makes invisible anyway
    this.clouds.matrixAutoUpdate = false;
    for (const t of this.buildCloudTiles()) {
      const dm = new THREE.Mesh(t.geo, depthMat);
      dm.renderOrder = 3;
      const cm = new THREE.Mesh(t.geo, this.cloudMat);
      cm.renderOrder = 4;
      this.clouds.add(dm, cm);
      this.cloudTiles.push({ cx: t.cx, cz: t.cz, meshes: [dm, cm] });
    }
    scene.add(this.clouds);
    this.objs = [this.clouds, this.stars, this.sun, this.sunHalo, this.moon, this.moonHalo];
  }

  /** Extra sky detail in the pixel shader (desktop), and room above white (post). */
  setQuality(hq: boolean, hdr: boolean): void {
    this.hdr = hdr;
    const want = hq ? 'HQ' : hdr ? 'PACKED' : '';
    if (want !== (Object.keys(this.domeMat.defines ?? {})[0] ?? '')) {
      this.domeMat.defines = want ? { [want]: '' } : {};
      this.domeMat.needsUpdate = true;
    }
  }

  setPixelRatio(r: number): void { this.starsMat.uniforms.uPixelRatio.value = r; }

  hideAll(): void { for (const o of this.objs) o.visible = false; this.cloudInfo.z = 0; }

  /** Advance the sky and the light of the hour. */
  update(q: SkyInput, cam: THREE.Vector3): void {
    const e = ENV, dt = Math.max(0, Math.min(0.1, q.elapsed - (this.domeMat.uniforms.uTime.value as number)));
    const ang = q.t * Math.PI * 2;
    const sx = Math.cos(ang), s0 = Math.sin(ang);
    const sy = s0 * Math.cos(TILT), sz = s0 * Math.sin(TILT);
    this.dome.position.copy(cam);
    this.domeMat.uniforms.uTime.value = q.elapsed;

    // moon phase advances once per in-game day
    if (this.lastT >= 0 && q.t < this.lastT - 0.5) this.dayCount++;
    this.lastT = q.t;
    const phase = this.dayCount % 8;
    if (phase !== this.moonPhase) { this.moonPhase = phase; this.drawMoon(phase); }
    const moonFull = 1 - (phase <= 4 ? phase : 8 - phase) / 4; // 1 full .. 0 new

    const { i, f } = at(sy);
    const pick = (a: THREE.Color[], out: THREE.Color): THREE.Color => out.copy(a[i]).lerp(a[i + 1], f);
    const wet = Math.min(1, q.weatherDark * 3.2), storm = q.storm;
    const clear = 1 - wet;
    const dayK = smooth(-0.2, 0.28, sy);
    this.dayK = dayK;
    const lvl = 0.12 + 0.88 * dayK;

    // --- sky --------------------------------------------------------------------
    const zen = pick(ZENITH, e.uZenith.value), hor = pick(HORIZON, e.uHorizon.value);
    if (wet > 0) {
      zen.lerp(this.tmp.copy(RAIN_ZENITH).lerp(STORM_ZENITH, storm).multiplyScalar(lvl), wet * 0.95);
      hor.lerp(this.tmp.copy(RAIN_HORIZON).lerp(STORM_HORIZON, storm).multiplyScalar(lvl), wet * 0.92);
    }
    if (q.flash > 0) { zen.lerp(FLASH, q.flash * 0.8); hor.lerp(FLASH, q.flash * 0.8); }
    e.uSunDir.value.set(sx, sy, sz);
    pick(GLOW, e.uGlow.value);
    e.uGlow2.value.copy(PINK).multiplyScalar(0.25 + 0.75 * dayK);
    e.uSkyP.value.set(pickN(GLOW_K, i, f) * clear, 0, 0, pickN(PINK_K, i, f) * clear);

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
    e.uFillLow.value.setRGB(fill.r * 0.56 + key.r * kh * 0.16, fill.g * 0.55 + key.g * kh * 0.14, fill.b * 0.52 + key.b * kh * 0.09);
    const nl = 0.2 + 0.8 * kh;
    e.uSkyLight.value.setRGB(fill.r + key.r * nl, fill.g + key.g * nl, fill.b + key.b * nl);
    e.uAmbient.value.setRGB(0.04, 0.044, 0.06);
    e.uLightP.value.x = dayK * (1 - wet * 0.4);
    e.uLightP.value.w = 0.62 * clear;

    // --- sun, moon, stars ---------------------------------------------------------
    const R = 400, bright = this.hdr ? 1 : 0;
    this.sun.position.set(cam.x + sx * R, cam.y + sy * R, cam.z + sz * R);
    this.sun.lookAt(cam);
    this.sunHalo.position.copy(this.sun.position);
    this.sunHalo.quaternion.copy(this.sun.quaternion);
    this.moon.position.set(cam.x - sx * R, cam.y - sy * R, cam.z - sz * R);
    this.moon.lookAt(cam);
    this.moonHalo.position.copy(this.moon.position);
    this.moonHalo.quaternion.copy(this.moon.quaternion);
    const vis = clear > 0.03;
    const dusk = Math.pow(Math.max(0, 1 - Math.abs(sy) / 0.42), 1.4);
    this.sun.visible = this.sunHalo.visible = sy > -0.2 && vis;
    this.moon.visible = this.moonHalo.visible = sy < 0.2 && vis;
    // the sun warms and swells toward the horizon
    (this.sun.material as THREE.MeshBasicMaterial).color.setRGB(1, 0.62 + 0.38 * (1 - dusk), 0.34 + 0.66 * (1 - dusk))
      .multiplyScalar(clear * (1 + bright * 5));
    this.sun.scale.setScalar(1 + dusk * 0.18);
    (this.sunHalo.material as THREE.MeshBasicMaterial).color.setRGB(1, 0.62 + 0.36 * (1 - dusk), 0.36 + 0.6 * (1 - dusk))
      .multiplyScalar((0.62 + dusk * 0.5) * clear);
    this.sunHalo.scale.setScalar(1 + dusk * 0.7);
    const mk = clear * (1 - dayK * 0.75);
    const mm = this.moon.material as THREE.MeshBasicMaterial;
    mm.opacity = mk;
    mm.color.setRGB(1, 1, 1).multiplyScalar(1 + bright * 0.12);
    (this.moonHalo.material as THREE.MeshBasicMaterial).color.setRGB(0.3, 0.42, 0.75).multiplyScalar(mk * (0.18 + 0.42 * moonFull));

    // stars fade in at dusk, twinkle, and wheel with the sun
    const night = Math.max(0, 1 - dayK * 1.6) * clear;
    this.stars.visible = night > 0.01;
    this.starsMat.uniforms.uTime.value = q.elapsed;
    this.starsMat.uniforms.uStarAlpha.value = night;
    this.starsMat.uniforms.uBoost.value = 1 + bright * 0.9;
    this.stars.position.copy(cam);
    this.stars.rotation.set(TILT, 0, ang, 'XYZ');
    this.stars.updateMatrixWorld();
    const u = this.domeMat.uniforms;
    u.uNight.value = night;
    u.uAurora.value = q.aurora;
    u.uRainbow.value = q.rainbow * smooth(-0.02, 0.1, sy);
    (u.uStarRot.value as THREE.Matrix3).setFromMatrix4(this.stars.matrixWorld).transpose();
    this.updateStreak(dt, night);

    // --- clouds: world-anchored, drifting, tinted by the hour -------------------------
    const S = CLOUD_CELL, P = CLOUD_N * S;
    const drift = (q.elapsed * 1.1) % P;
    const ox = Math.floor((cam.x - drift - P / 2) / P) * P + drift;
    const oz = Math.floor((cam.z - P / 2) / P) * P;
    this.clouds.visible = true;
    this.clouds.position.set(ox, CLOUD_Y, oz);
    this.clouds.updateMatrix();
    const reach = CLOUD_FAR + CLOUD_TILE * S * 0.72;
    for (const t of this.cloudTiles) {
      const near = Math.hypot(ox + t.cx - cam.x, oz + t.cz - cam.z) < reach;
      t.meshes[0].visible = near; t.meshes[1].visible = near;
    }
    const cu = this.cloudMat.uniforms;
    const lit = pick(CLOUD_LIT, cu.uLit.value as THREE.Color), shade = pick(CLOUD_SHADE, cu.uShade.value as THREE.Color);
    pick(CLOUD_GLOW, cu.uGlowC.value as THREE.Color).multiplyScalar(clear * 0.8);
    if (wet > 0) {
      const g = (0.42 - storm * 0.2) * lvl;
      lit.lerp(this.tmp.setRGB(g, g * 1.04, g * 1.1), wet);
      shade.lerp(this.tmp.setRGB(g * 0.62, g * 0.66, g * 0.72), wet);
    }
    if (q.flash > 0) { lit.lerp(FLASH, q.flash); shade.lerp(FLASH, q.flash * 0.8); }
    cu.uCloudAlpha.value = Math.min(0.97, 0.86 + wet * 0.12);
    this.cloudCol.copy(lit).lerp(shade, 0.45);
    this.cloudInfo.set(ox, oz, 0.8);
  }

  /** Now and then on a clear night a star falls. */
  private updateStreak(dt: number, night: number): void {
    const u = this.domeMat.uniforms.uStreak.value as THREE.Vector4;
    if (this.streakLife > 0) {
      this.streakLife -= dt;
      const k = 1 - Math.max(0, this.streakLife) / 0.75; // 0 -> 1 along its path
      const head = this.streakA.clone().addScaledVector(this.streakV, k).normalize();
      u.set(head.x, head.y, head.z, Math.sin(Math.PI * Math.min(1, k)) * 1.6 * night);
      (this.domeMat.uniforms.uStreakTail.value as THREE.Vector3).copy(this.streakA).addScaledVector(this.streakV, Math.max(0, k - 0.4)).normalize();
      if (this.streakLife <= 0) u.w = 0;
      return;
    }
    if (night < 0.5) return;
    this.streakT -= dt;
    if (this.streakT > 0) return;
    this.streakT = 14 + Math.random() * 40;
    this.streakLife = 0.75;
    const a = Math.random() * 6.283, el = 0.45 + Math.random() * 0.5;
    this.streakA.set(Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el));
    const b = a + (Math.random() < 0.5 ? 1.2 : -1.2);
    this.streakV.set(Math.cos(b) * 0.4, -0.16, Math.sin(b) * 0.4);
  }

  /** Minecraft-style square sun: a hot white core inside a yellow rim. */
  private makeSunTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 16; c.height = 16;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#fff3a0'; ctx.fillRect(1, 1, 14, 14);
    ctx.fillStyle = '#fffbd8'; ctx.fillRect(3, 3, 10, 10);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(5, 5, 6, 6);
    const tex = new THREE.CanvasTexture(c);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  /** Soft radial glow around the sun (additive). */
  private makeHaloTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 64; c.height = 64;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,240,200,0.55)');
    g.addColorStop(0.25, 'rgba(255,220,150,0.22)');
    g.addColorStop(0.6, 'rgba(255,200,120,0.06)');
    g.addColorStop(1, 'rgba(255,190,110,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  /** Pixel moon with craters; `phase` 0..7 (0 = full, 4 = new) shades the lit part. */
  private drawMoon(phase: number): void {
    const ctx = this.moonCanvas.getContext('2d')!;
    ctx.clearRect(0, 0, 16, 16);
    // rounded pixel disc
    const lit = '#e9edf5', rim = '#c9cfdb', crater = '#b3bac9', dark = '#2a2e3a';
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

  /** Tileable blocky cloud map (value noise on a torus) meshed as merged runs,
   *  cut into square tiles (local coords relative to the layer origin). */
  private buildCloudTiles(): { geo: THREE.BufferGeometry; cx: number; cz: number }[] {
    const N = CLOUD_N, S = CLOUD_CELL, H = 5;
    let seed = 20231;
    const rnd = (): number => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const lattice = (f: number): Float32Array => { const a = new Float32Array(f * f); for (let i = 0; i < a.length; i++) a[i] = rnd(); return a; };
    const oct = [[8, 0.6], [16, 0.3], [32, 0.14]] as const;
    const lats = oct.map(([f]) => lattice(f));
    const val = (x: number, z: number): number => {
      let v = 0;
      oct.forEach(([f, amp], k) => {
        const gx = (x / N) * f, gz = (z / N) * f;
        const x0 = Math.floor(gx), z0 = Math.floor(gz);
        const tx = gx - x0, tz = gz - z0;
        const sx = tx * tx * (3 - 2 * tx), sz = tz * tz * (3 - 2 * tz);
        const L = lats[k];
        const at = (i: number, j: number): number => L[((j % f + f) % f) * f + ((i % f + f) % f)];
        const a = at(x0, z0) + (at(x0 + 1, z0) - at(x0, z0)) * sx;
        const b = at(x0, z0 + 1) + (at(x0 + 1, z0 + 1) - at(x0, z0 + 1)) * sx;
        v += (a + (b - a) * sz) * amp;
      });
      return v;
    };
    const cell = new Uint8Array(N * N);
    for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) cell[z * N + x] = val(x, z) > 0.58 ? 1 : 0;
    this.cloudMap = cloudMapTexture(cell, N);
    const filled = (x: number, z: number): boolean => cell[((z % N + N) % N) * N + ((x % N + N) % N)] === 1;

    // mesh a 2x2 repeat so the layer always covers +-N/2 cells around the camera
    const M = N * 2, T = CLOUD_TILE;
    const tiles: { geo: THREE.BufferGeometry; cx: number; cz: number }[] = [];
    for (let tz = 0; tz < M; tz += T) {
      for (let tx = 0; tx < M; tx += T) {
        const pos: number[] = [], shade: number[] = [], idx: number[] = [];
        const quad = (a: number[], b: number[], c: number[], d: number[], sh: number): void => {
          const base = pos.length / 3;
          pos.push(...a, ...b, ...c, ...d);
          shade.push(sh, sh, sh, sh);
          idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
        };
        const x1t = tx + T, z1t = tz + T;
        for (let z = tz; z < z1t; z++) {
          // top/bottom faces as merged runs along x
          for (let x = tx; x < x1t;) {
            if (!filled(x, z)) { x++; continue; }
            let x1 = x; while (x1 < x1t && filled(x1, z)) x1++;
            const X0 = x * S, X1 = x1 * S, Z0 = z * S, Z1 = (z + 1) * S;
            quad([X0, H, Z1], [X1, H, Z1], [X1, H, Z0], [X0, H, Z0], 2);      // top (+y)
            quad([X0, 0, Z0], [X1, 0, Z0], [X1, 0, Z1], [X0, 0, Z1], 3);      // bottom (-y)
            x = x1;
          }
          // +z / -z walls as merged runs along x
          for (const dz of [1, -1]) {
            for (let x = tx; x < x1t;) {
              if (!filled(x, z) || filled(x, z + dz)) { x++; continue; }
              let x1 = x; while (x1 < x1t && filled(x1, z) && !filled(x1, z + dz)) x1++;
              const X0 = x * S, X1 = x1 * S, Zf = (dz > 0 ? z + 1 : z) * S;
              if (dz > 0) quad([X0, 0, Zf], [X1, 0, Zf], [X1, H, Zf], [X0, H, Zf], 4);
              else quad([X1, 0, Zf], [X0, 0, Zf], [X0, H, Zf], [X1, H, Zf], 5);
              x = x1;
            }
          }
        }
        for (let x = tx; x < x1t; x++) {
          for (const dx of [1, -1]) {
            for (let z = tz; z < z1t;) {
              if (!filled(x, z) || filled(x + dx, z)) { z++; continue; }
              let z1 = z; while (z1 < z1t && filled(x, z1) && !filled(x + dx, z1)) z1++;
              const Z0 = z * S, Z1 = z1 * S, Xf = (dx > 0 ? x + 1 : x) * S;
              if (dx > 0) quad([Xf, 0, Z1], [Xf, 0, Z0], [Xf, H, Z0], [Xf, H, Z1], 0);
              else quad([Xf, 0, Z0], [Xf, 0, Z1], [Xf, H, Z1], [Xf, H, Z0], 1);
              z = z1;
            }
          }
        }
        if (!pos.length) continue;
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.setAttribute('aFace', new THREE.Float32BufferAttribute(shade, 1));
        g.setIndex(idx);
        g.computeBoundingSphere();
        tiles.push({ geo: g, cx: (tx + T / 2) * S, cz: (tz + T / 2) * S });
      }
    }
    return tiles;
  }
  dispose(): void { this.scene.remove(this.dome, ...this.objs); }
}

/** The uniforms SKY_GLSL reads. */
export function skyUniforms(): Record<string, THREE.IUniform> {
  const e = ENV;
  return {
    uZenith: e.uZenith, uHorizon: e.uHorizon, uSunDir: e.uSunDir, uGlow: e.uGlow, uGlow2: e.uGlow2, uMistCol: e.uMistCol,
    uFlatCol: e.uFlatCol, uFlatTop: e.uFlatTop, uFlatLow: e.uFlatLow, uSkyP: e.uSkyP,
  };
}

function skyQuad(tex: THREE.Texture, size: number, blending: THREE.Blending): THREE.Mesh {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(size, size),
    new THREE.MeshBasicMaterial({ map: tex, fog: false, depthWrite: false, transparent: true, blending }),
  );
  m.renderOrder = -2;
  m.frustumCulled = false;
  return m;
}

/** Repeating nearest-filtered map of the cloud cells (red 1 = cloud). */
function cloudMapTexture(cell: Uint8Array, n: number): THREE.DataTexture {
  const data = new Uint8Array(n * n * 4);
  for (let i = 0; i < n * n; i++) { data[i * 4] = cell[i] ? 255 : 0; data[i * 4 + 3] = 255; }
  const tex = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  return tex;
}
