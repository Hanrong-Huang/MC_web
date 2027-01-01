// The chunk shader. Each vertex brings its sky light and block light; which way
// its face points and whether it glows ride along as flag bits (see Mesher).
// Almost everything is worked out per vertex (chunk faces are one block, so it
// interpolates cleanly): a warm sun or cool moon key by face direction, blue sky
// fill from above, light bounced from the ground below, torch light, haze and
// mist. A pixel then costs one texture read and a handful of multiply-adds, plus
// the shadow lookup when sun shadows are on. With NO_HOLES it never discards, so
// phone GPUs can skip every pixel that something nearer covers.

import { BREATH_GLSL, RING_GLSL } from '../nether/breath';
import { LAVA_GLSL, LAVA_LITE } from './Lava';
import { PET_GLOW_GLSL } from '../pets/glow';
import { INK_GLSL, PENCIL_GLSL } from '../../rifts/ink/wash';
import { SKY_GLSL, FOG_GLSL, TONE_GLSL, SHADOW_GLSL, LIGHT_UNIFORMS_GLSL, TINT_GLSL, VOLUME_GLSL } from './Env';

// Cheap animated caustic web (iterated domain warp), roughly 0..1 with thin
// bright filaments: underwater light on terrain, light dancing on shallows.
export const CAUSTIC_GLSL = /* glsl */ `
float caustic(vec2 uv, float t) {
  vec2 p = mod(uv * 6.28318, 6.28318) - 250.0;
  vec2 i = p;
  float c = 1.0;
  for (int n = 0; n < 4; n++) {
    float tt = t * (1.0 - 3.5 / float(n + 1));
    i = p + vec2(cos(tt - i.x) + sin(tt + i.y), sin(tt - i.y) + cos(tt + i.x));
    c += 1.0 / length(vec2(p.x / (sin(i.x + tt) / 0.005), p.y / (cos(i.y + tt) / 0.005)));
  }
  c = 1.17 - pow(c * 0.25, 1.4);
  return clamp(pow(abs(c), 8.0), 0.0, 1.5);
}
`;

// Screen-space sway applied to clip positions while the eye is under water.
export const WOBBLE_GLSL = /* glsl */ `
vec2 underwaterWobble(vec4 clip, float t) {
  vec2 s = clip.xy / max(clip.w, 0.001);
  return vec2(sin(t * 1.7 + s.y * 5.0), cos(t * 1.3 + s.x * 4.0)) * 0.006 * clip.w;
}
`;

// Is this a colour at all? Not-a-number and infinity have all exponent bits set;
// looking at the bits is the one test no shader compiler optimises away.
export const SOUND_GLSL = /* glsl */ `
bool sound(vec3 c) { return all(lessThan(floatBitsToUint(c) & uvec3(0x7f800000u), uvec3(0x7f800000u))); }
`;

export const DITHER_GLSL = /* glsl */ `
// 4x4 ordered (Bayer) dither for the chunk fade-in (stays in the opaque pass)
float bayer2(vec2 a) { a = floor(a); return fract(dot(a, vec2(0.5, a.y * 0.75))); }
float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }
// Light laid down in tones, like the title's sky and the glow round its fire: each
// texel of a block leans to one tone or the next, just enough to give a soft shade the
// grain of the texels it falls on. Fades out where texels get small.
vec3 toned(vec3 light, vec2 texel, float far) {
#ifdef LITE
  return light; // (a phone saves itself the trouble: it is hardly seen there)
#else
  // (even steps of a seventh, so the dark is stitched as finely as the day)
  float l = log2(max(max(light.r, max(light.g, light.b)), 0.004)) * 5.2, f = floor(l);
  float q = f + step(1.0 - bayer4(mod(texel, 4.0)), clamp((l - f - 0.5) * 1.5 + 0.5, 0.0, 0.999));
  return light * exp2((q - l) / 5.2 * 0.3 * (1.0 - smoothstep(10.0, 24.0, far)));
#endif
}
`;

// SURFACE: what the material map (Materials.ts) adds, near the eye only.
// MATERIALS 1 is the phone's: relief and the glint of sun or moon. 2 adds the
// grain that torches raise, the sky mirrored in smooth things, and puddles.
const SURFACE_GLSL = /* glsl */ `
#ifdef MATERIALS
uniform sampler2D uMatMap;
uniform vec3 uKeyDir;
uniform vec3 uFillHigh;
#if MATERIALS > 1
${SKY_GLSL}
float hash2(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash2(i), hash2(i + vec2(1, 0)), f.x), mix(hash2(i + vec2(0, 1)), hash2(i + vec2(1, 1)), f.x), f.y);
}
#endif
// (a length of nothing stays nothing, instead of becoming not-a-number)
vec3 dirOf(vec3 v) { return v * inversesqrt(max(dot(v, v), 1e-30)); }
struct Surf { vec3 n; vec3 g; vec3 v; float gloss; float metal; float glow; float puddle; };
// Everything here that comes from derivatives runs for every pixel and fades out
// with distance. It must never sit in, or only feed, a branch that some pixels
// of a 2x2 group skip: Windows drivers move the derivatives in there too, get
// garbage, and draw black dashes along the edge.
Surf surface(vec4 m, vec3 wdx, vec3 wdy, vec2 udx, vec2 udy) {
  Surf s;
  s.g = dirOf(cross(wdx, wdy));
  // the way u and v run across this face (turned and mirrored tiles included)
  float det = udx.x * udy.y - udy.x * udx.y, sd = det < 0.0 ? -1.0 : 1.0;
  vec3 tu = (wdx * udy.y - wdy * udx.y) * sd, tv = (wdy * udx.x - wdx * udy.x) * sd;
  vec2 q = m.rg * 2.0 - 1.00392;
  float ease = 1.0 - smoothstep(18.0, 40.0, vKey.z);
  q *= ease;
  s.v = dirOf(cameraPosition - vWorld);
  s.gloss = m.b;
  float a = m.a * 255.0;
  s.metal = a < 127.5 ? a / 127.0 : 0.0;
  s.glow = a > 128.5 ? (a - 128.0) / 127.0 : 0.0;
  s.puddle = 0.0;
#if MATERIALS > 1
  float open = smoothstep(0.6, 0.95, vMat.z) * uLightP.y;
  if (open > 0.0) {
    // rain: everything a little smoother, and water standing in the hollows
    s.gloss = max(s.gloss, open * 0.38);
    if (s.g.y > 0.5 && vMat.z > 0.5) {
      vec2 p = floor(vWorld.xz * 16.0) / 16.0;
      s.puddle = open * smoothstep(0.56, 0.66, vnoise(p * 0.42) * 0.75 + vnoise(p * 1.7 + 7.0) * 0.25);
      q *= 1.0 - s.puddle;
      s.gloss = mix(s.gloss, 0.97, s.puddle);
    }
  }
#endif
  s.n = dirOf(s.g + dirOf(tu) * q.x + dirOf(tv) * q.y);
  return s;
}
#endif
`;

export const CHUNK_VERT = /* glsl */ `
attribute vec2 alight;
attribute vec3 atint;
uniform float uTime;
uniform vec4 uHeat; // Nether heat haze: x = strength, y = lava-sea level
uniform float uFancy;
uniform float uUnder;
centroid varying vec2 vUv2;
varying vec3 vLit;    // everything but the shadowed part of the key light
varying vec3 vKey;    // key light: hard-gated, soft-gated share, distance from the eye
varying vec3 vTint;
varying vec3 vWorld;
varying vec4 vFog;    // rgb = sky behind this vertex, a = fog amount
varying vec4 vMat;    // lava, glow, caustic share (how open to the sky), block light
#ifdef SHADOWS
uniform mat4 uShMat;
uniform mat4 uShEntMat;
varying vec3 vSh;
varying vec3 vShE;
#endif
uniform vec4 uShP;
${LIGHT_UNIFORMS_GLSL}
${PET_GLOW_GLSL}
${BREATH_GLSL}
#ifndef LITE
${VOLUME_GLSL}
${TINT_GLSL}
#endif
${WOBBLE_GLSL}
${SKY_GLSL}
${FOG_GLSL}
void main() {
  vUv2 = uv;
  // flag bits above the block light: 1 sway, 2 lava, 4.. soul share (0-7),
  // 32.. face (0 none, then +x -x +y -y +z -z), 256 glows by itself, 512 breathes, 1024 beats,
  // 2048 a floor that rings run over
  float f = floor(alight.y * 0.5);
  float torch = alight.y - f * 2.0;
  float sway = mod(f, 2.0);
  float lava = mod(floor(f * 0.5), 2.0);
  float soul = mod(floor(f * 0.25), 8.0) / 7.0;
  float face = mod(floor(f / 32.0), 8.0);
  float emit = mod(floor(f / 256.0), 2.0);
  // sky light, with the face shade x corner occlusion packed above it
  float kq = floor(alight.x * 0.5);
  float sky = alight.x - kq * 2.0;
  float k = kq > 0.5 ? kq / 31.0 : 1.0;

  vec4 wp = modelMatrix * vec4(position, 1.0);
  if (sway > 0.5) {
    // leaves / plant tops sway in the wind (a function of world position, so
    // shared corners move together and never crack apart)
    float ph = wp.x * 0.61 + wp.z * 0.83 + wp.y * 0.29;
    float gust = 0.6 + 0.4 * sin(uTime * 0.35 + wp.x * 0.05);
    wp.x += sin(uTime * 1.7 + ph) * 0.028 * gust;
    wp.z += cos(uTime * 1.3 + ph * 1.21) * 0.022 * gust;
  }
  float rings = step(2047.5, f);
  f -= rings * 2048.0;
  float beat = f > 1023.5 ? beatAt(wp.xyz) : 1.0;
  if (f > 1023.5) { emit *= beat; torch *= 0.25 + 0.75 * min(beat, 1.0); }
  else if (f > 511.5) { vec4 b = breathe(wp.xyz); wp.xyz = b.xyz; emit *= b.w; torch *= 0.55 + 0.45 * b.w; }
  vWorld = wp.xyz;
  torch = petGlow(torch, wp.xyz);

  float ax = floor((face - 1.0) * 0.5);
  vec3 N = face < 0.5 ? vec3(0.0) : vec3(ax < 0.5, ax > 0.5 && ax < 1.5, ax > 1.5) * (1.0 - 2.0 * mod(face - 1.0, 2.0));
  bool plant = face < 0.5;
  vec3 toV = wp.xyz - cameraPosition;
  float dist = length(toV);

  // key light on this face; thin plants take the ground's, leaves wrap softly
  float nl = plant ? uKeyDir.y * 0.92 + 0.06 : dot(N, uKeyDir);
  if (sway > 0.5 && !plant) nl = nl * 0.68 + 0.3;
  nl = max(nl, 0.0);
  // light shining through leaves and blades when looking toward the sun
  if (sway > 0.5 || plant) {
    float th = max(dot(toV, uKeyDir) / max(dist, 0.001), 0.0);
    nl += th * th * th * uLightP.w * (1.0 - lava);
  }
  float ao = mix(1.0, k, 0.68);
  // slow drift of hue and tone across big surfaces, so a meadow or a cliff never tiles
  float drift = sin(wp.x * 0.37 + wp.z * 0.21) + sin(wp.z * 0.43 - wp.x * 0.17 + 1.7);
  // the shadows of clouds wander over the land, soft-edged and wide
  if (nl * uLightP.w > 0.01 && sky > 0.5) {
    vec2 cw = wp.xz + vec2(uTime * 1.3, uTime * 0.5);
    nl *= 1.0 - 0.5 * uLightP.w * smoothstep(0.25, 1.25, sin(cw.x * 0.043 + drift * 0.22) + sin(cw.y * 0.052 - cw.x * 0.019));
  }
  vKey = vec3(nl * ao * smoothstep(0.06, 0.3, sky), nl * ao * smoothstep(0.3, 0.92, sky), length(toV.xz));

  // sky fill: cooler and brighter from above, warm bounce from below; the two
  // side axes differ a touch so corners read even in full shade
  float hemi = plant ? 0.86 : N.y * 0.5 + 0.5;
  vec3 fill = mix(uFillLow, uFillHigh, hemi) * (1.0 - 0.1 * abs(N.x));
  float skyAmt = sky * k;
  vec3 lit = fill * skyAmt;
  // block light, drowned out by full daylight; shifts to cyan by its soul share
  vec3 bc = mix(uTorchCol, uSoulCol, soul);
#ifndef LITE
  if (torch > 0.02) bc = blockColor(wp.xyz + (plant ? vec3(0.0) : N * 0.5), bc);
#endif
  // (lamplight carries a little further than the light level says, and warms as it thins)
  lit += bc * mix(vec3(1.12, 0.86, 0.66), vec3(1.0), min(torch * 1.6, 1.0)) * (torch * (1.55 - 0.55 * torch) * (1.0 - 0.62 * sky * uLightP.x));
  if (uNetherGlow.a > 0.0) {
    // the lava sea lights the Nether from below: strongest on faces turned down
    // toward it (so the cavern roof glows), plus a faint bounce everywhere
    float h = max(0.0, wp.y - uHeat.y);
    float upl = exp(-h * 0.045) * (0.4 + 0.6 * (0.5 - N.y * 0.5));
    float roof = max(-N.y, 0.0) * (0.3 + 0.7 * smoothstep(12.0, 60.0, h));
    lit += uNetherGlow.rgb * uNetherGlow.a * (upl * 0.75 + roof * 0.4) * (0.45 + 0.55 * k);
    lit += uFillHigh * (0.5 + 0.35 * N.y + 0.15 * abs(N.z)) * k;
  }
  vLit = max(lit, uAmbient * (0.55 + 0.45 * k));

  vTint = atint * (0.2 + 0.8 * min(beat, 1.0));
  if (lava < 0.5) { vTint *= 1.0 + drift * vec3(0.036, 0.015, -0.025); vLit *= 1.0 + drift * 0.04; }
  vMat = vec4(lava, rings > 0.5 ? -max(N.y, 0.0) : emit * (1.0 - 0.7 * sky * uLightP.x), (N.y > 0.5 ? 1.0 : 0.4) * max(sky, 0.25), torch * (1.0 - 0.8 * sky * uLightP.x));

  gl_Position = projectionMatrix * viewMatrix * wp;
  gl_Position.xy += underwaterWobble(gl_Position, uTime) * uUnder;
  if (uHeat.x > 0.0 && uFancy > 0.5) {
    // heat haze: whatever sits in the hot air over the lava sea ripples a
    // little once it's a few blocks off (up close it would read as a quake)
    float band = 1.0 - smoothstep(0.0, 14.0, wp.y - uHeat.y);
    float hk = uHeat.x * band * smoothstep(7.0, 30.0, dist) * step(uHeat.y - 2.0, wp.y);
    gl_Position.x += sin(uTime * 2.3 + wp.y * 3.1 + wp.x * 0.35) * 0.0045 * hk * gl_Position.w;
    gl_Position.y += sin(uTime * 1.7 + wp.y * 2.3 + wp.z * 0.41) * 0.0028 * hk * gl_Position.w;
  }
  vFog = envFog(wp.xyz);
  // rain: open surfaces darken, and flat ground picks up a sheen of the sky
  float wet = uLightP.y * smoothstep(0.55, 0.95, sky) * (1.0 - lava);
  if (wet > 0.0) {
    vTint *= 1.0 - wet * (N.y > 0.5 ? 0.38 : 0.2);
    float gr = 1.0 - max(-toV.y / max(dist, 0.001), 0.0);
    float sheen = N.y > 0.5 ? wet * gr * gr * gr * 0.5 : 0.0;
    if (sheen > 0.0 && vFog.a <= 0.002) vFog.rgb = skyColor(toV / max(dist, 0.001));
    vFog.a = 1.0 - (1.0 - vFog.a) * (1.0 - sheen);
  }
#ifdef SHADOWS
  // step off the surface (plants: toward the light) so faces don't shade themselves
  vec3 off = plant ? uKeyDir * 0.12 : N * uShP.w + uKeyDir * 0.02;
  vSh = (uShMat * vec4(wp.xyz + off, 1.0)).xyz;
  vShE = (uShEntMat * vec4(wp.xyz + off, 1.0)).xyz;
#elif !defined(MATERIALS)
  vLit += uKeyCol * vKey.y;
#endif
}
`;

export const CHUNK_FRAG = /* glsl */ `
uniform sampler2D map;
uniform float uAlphaTest;
uniform float uFade;
uniform float uTime;
uniform vec3 uKeyCol;
uniform vec3 uTintMul;
uniform vec4 uLightP;
uniform vec4 uLavaStill;
uniform vec4 uLavaFlow;
uniform float uFancy;
uniform float uUnder;
centroid varying vec2 vUv2;
varying vec3 vLit;
varying vec3 vKey;
varying vec3 vTint;
varying vec3 vWorld;
varying vec4 vFog;
varying vec4 vMat;
${SURFACE_GLSL}
${SHADOW_GLSL}
${RING_GLSL}
#ifdef SHADOWS
varying vec3 vSh;
varying vec3 vShE;
#endif
${CAUSTIC_GLSL}
${DITHER_GLSL}
${SOUND_GLSL}
${TONE_GLSL}
${INK_GLSL}
${PENCIL_GLSL}
// one atlas tile wrapped in world space (explicit gradients keep the mips
// seam-free across the fract() wrap)
vec3 lavaTex(vec4 r, vec2 p, vec2 gx, vec2 gy) {
  vec2 sz = r.zw - r.xy;
  return textureGrad(map, r.xy + fract(p) * sz, gx * sz, gy * sz).rgb;
}
${LAVA_GLSL}
// LAVA: vTint = (flow x, flow z | fall speed, face kind 0 top / 1 side / 2 under)
vec3 lavaColor(vec3 wdx, vec3 wdy) {
  float t = uTime;
  float kind = vTint.z;
  vec3 lc;
  if (kind < 0.5) {
    vec2 p = vWorld.xz;
    float spd = length(vTint.xy);
    vec2 fd = spd > 0.001 ? vTint.xy / spd : vec2(0.0, 1.0);
    // the same skin the Nether's sea has (gfx/Lava.ts): crust adrift on what is molten,
    // on a slow round of its own where it stands, downstream where it runs
    float runs = smoothstep(0.02, 0.35, spd);
    vec2 idle = vec2(sin(p.y * 0.11 + 1.3), sin(p.x * 0.09)) * 0.4;
    float second;
    vec4 at = lavaAt(p, mix(idle, fd * min(1.0, 0.55 + spd), runs), 0.0, second);
${LAVA_LITE ? /* glsl */ `    vec3 hot = lavaTex(uLavaStill, p * 0.375 + vec2(t * 0.012, -t * 0.009), wdx.xz * 0.375, wdy.xz * 0.375);` : /* glsl */ `    vec3 hot = mix(lavaTex(uLavaStill, at.xy * 0.375, wdx.xz * 0.375, wdy.xz * 0.375), lavaTex(uLavaStill, at.zw * 0.375, wdx.xz * 0.375, wdy.xz * 0.375), second);`}
    float cool = 0.5 + 0.3 * sin(p.x * 0.21 + sin(p.y * 0.13 + t * 0.03) * 2.0) * sin(p.y * 0.17 + sin(p.x * 0.11 - t * 0.02) * 2.0);
    lc = lavaSkin(at, second, cool * (1.0 - 0.45 * runs), hot, wdx.xz, wdy.xz);
  } else if (kind < 1.5) {
    // sides: sheets oozing down (faster where it pours off a ledge)
    lc = lavaTex(uLavaFlow, vec2(vWorld.x + vWorld.z, vWorld.y + t * (0.08 + vTint.y * 0.3)), vec2(wdx.x + wdx.z, wdx.y), vec2(wdy.x + wdy.z, wdy.y));
  } else {
    lc = lavaTex(uLavaStill, vWorld.xz + vec2(t * 0.01, 0.0), wdx.xz, wdy.xz);
  }
  // the hottest spots throb brighter, slowly and out of step
  float lum = dot(lc, vec3(0.3, 0.59, 0.11));
  float throb = 0.5 + 0.5 * sin(t * 1.1 + vWorld.x * 0.7 + vWorld.z * 0.9 + lum * 4.0);
  return lc * (0.96 + (0.24 + uLightP.z) * smoothstep(0.35, 0.85, lum) * (0.6 + 0.4 * throb));
}
void main() {
  // (first of all: after a discard there may be nothing left to compare with)
  vec4 tex = texture2D(map, vUv2);
  vec3 wdx = dFdx(vWorld), wdy = dFdy(vWorld);
#ifdef MATERIALS
  vec4 mm = texture2D(uMatMap, vUv2);
  vec2 udx = dFdx(vUv2), udy = dFdy(vUv2);
#if MATERIALS > 1
  vec2 tdx = vec2(dFdx(vMat.w), dFdy(vMat.w));
#endif
#endif
#ifndef NO_HOLES
  if (uFade < 0.999 && bayer4(gl_FragCoord.xy) >= uFade) discard;
  if (tex.a < uAlphaTest) discard;
#endif
  vec3 light = vLit;
#if defined(SHADOWS) || defined(MATERIALS)
  float key = vKey.y;
#endif
#ifdef SHADOWS
  if (vKey.x > 0.004) {
    float r = shRange(vKey.z);
    if (r > 0.0) {
      float s = SH_SOFT(uShMap, vSh, uShT.x);
      if (vKey.z < uShP.z && s > 0.0) s = min(s, mix(1.0, shSoft4(uShEnt, vShE, uShT.y), 1.0 - smoothstep(uShP.z * 0.75, uShP.z, vKey.z)));
      key = mix(key, vKey.x * s, r);
    }
  }
#endif
#ifdef MATERIALS
  float near = 1.0 - smoothstep(30.0, 40.0, vKey.z);
  Surf sf = surface(mm, wdx, wdy, udx, udy);
  vec3 up = vec3(0.0), plain = tex.rgb * vTint * (light + uKeyCol * key);
  vec3 tilt = sf.n - sf.g;
  float raised = clamp(1.0 + dot(tilt, uKeyDir) / max(dot(sf.g, uKeyDir), 0.28), 0.1, 2.1);
  light *= 1.0 + dot(tilt, vec3(0.22, 0.8, 0.14)) * 0.42;
#if MATERIALS > 1
  // which way the block light comes from: up its slope across the face
  vec3 r1 = cross(wdy, sf.g), r2 = cross(sf.g, wdx);
  up = (tdx.x * r1 + tdx.y * r2) / max(abs(dot(wdx, r1)), 1e-7);
  float ul = length(up);
  up *= min(ul * 5.0, 1.0) / max(ul, 1e-5);
  light *= clamp(1.0 + dot(tilt, up) * 0.95 * min(vMat.w * 1.6, 1.0), 0.35, 1.8);
#endif
  light += uKeyCol * key * raised;
  light = toned(light, floor(vUv2 * vec2(256.0, 1024.0)), vKey.z);
  vec3 base = tex.rgb * vTint * (1.0 - 0.15 * sf.metal * sf.gloss * near) * (1.0 - 0.45 * sf.puddle * near);
  vec3 col = base * light;
  if (near > 0.0 && sf.gloss > 0.02) {
    float g = sf.gloss, nv = max(dot(sf.n, sf.v), 0.0);
    vec3 own = mix(vec3(0.5), tex.rgb * 1.7, sf.metal);
    float nh = max(dot(sf.n, dirOf(sf.v + uKeyDir)), 0.0), e = exp2(2.5 + 5.5 * g);
    vec3 shine = uKeyCol * key * pow(nh, e) * g * g * (0.5 + e * 0.022);
#if MATERIALS > 1
    // block light glints too, from up its slope
    float nt = max(dot(sf.n, dirOf(sf.v + sf.g * 0.6 + up * 1.4)), 0.0);
    shine += vLit * vMat.w * pow(nt, 4.0 + 28.0 * g) * g * 0.9;
    float f1 = 1.0 - nv, f2 = f1 * f1, fr = mix(0.03 + 0.7 * f2 * f2 * f1, 0.4 + 0.4 * f2 * f1, sf.metal) * smoothstep(0.12, 0.8, g);
    if (fr > 0.01) {
      vec3 r = reflect(-sf.v, sf.n);
      float open = smoothstep(0.32, 0.9, vMat.z * (sf.g.y > 0.5 ? 1.0 : 2.5));
      vec3 sky = skyColor(dirOf(vec3(r.x, abs(r.y) + 0.02, r.z)));
      // below the horizon it mirrors the ground, in a cave the dim room
      sky = mix(sky, uFillHigh * 0.35, smoothstep(0.05, -0.35, r.y)) * open + vLit * 0.4 * (1.0 - open);
      // metal throws back its own colour, so a blue sky must not turn gold green
      sky = mix(sky, vec3(dot(sky, vec3(0.3, 0.55, 0.15))) * tex.rgb * 2.1, sf.metal * 0.85);
      col = mix(col, sky, fr * near);
    }
#else
    shine += uFillHigh * sf.metal * g * 0.3 * (0.5 + 0.5 * sf.n.y) * vMat.z;
#endif
    col += shine * own * near;
  }
  col += tex.rgb * tex.rgb * sf.glow * 0.55 * near;
  if (!sound(col)) col = plain;
#else
#ifdef SHADOWS
  light += uKeyCol * key;
#endif
  vec3 col = tex.rgb * vTint * toned(light, floor(vUv2 * vec2(256.0, 1024.0)), vKey.z);
#endif
  if (vMat.x > 0.5) col = lavaColor(wdx, wdy); // self-lit, animated, follows its flow
  else if (vMat.y > 0.05) {
    // lamps, embers, glowing plants: their bright texels shine by themselves
    float l = max(tex.r, max(tex.g, tex.b));
    float e = smoothstep(0.25, 0.8, l);
    col = max(col, tex.rgb * e * vMat.y * mix(vec3(1.0), tex.rgb, 0.45) * (0.9 + uLightP.z * e * (1.0 - 0.75 * min(tex.r, min(tex.g, tex.b)))));
  }
  else if (vMat.y < -0.5) col += ringLight(vWorld.xz) * (0.55 + tex.rgb);
  if (uUnder > 0.5 && vMat.x < 0.5) {
    // eye under water: sunlight caustics dance over everything in view
    float c = uFancy > 0.5 ? caustic(vWorld.xz * 0.2 + vWorld.y * 0.05, uTime * 0.6) : 0.35;
    col += tex.rgb * vTint * (uKeyCol * 0.7 + 0.12) * vMat.z * c * 1.6;
  }
  if (uInk.x > 1.5) col = pencilPaint(col, tex.rgb, vWorld); else if (uInk.x > 0.5) col = inkPaint(col, tex.rgb, vWorld); // the painted scroll, the unfinished world
  col *= uTintMul; // e.g. the blue cast when the eye is under water
#ifndef POST
  col = shoulder(col);
#endif
  col = mix(col, vFog.rgb, vFog.a);
  gl_FragColor = vec4(sound(col) ? col : tex.rgb * 0.5, 1.0);
  #include <colorspace_fragment>
}
`;
