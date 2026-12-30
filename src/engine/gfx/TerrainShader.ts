// The chunk shader. Each vertex brings its sky light and block light; which way
// its face points and whether it glows ride along as flag bits (see Mesher).
// Almost everything is worked out per vertex (chunk faces are one block, so it
// interpolates cleanly): a warm sun or cool moon key by face direction, blue sky
// fill from above, light bounced from the ground below, torch light, haze and
// mist. A pixel then costs one texture read and a handful of multiply-adds, plus
// the shadow lookup when sun shadows are on. With NO_HOLES it never discards, so
// phone GPUs can skip every pixel that something nearer covers.

import { PET_GLOW_GLSL } from '../pets/glow';
import { INK_GLSL } from '../../rifts/ink/wash';
import { SKY_GLSL, FOG_GLSL, TONE_GLSL, SHADOW_GLSL, LIGHT_UNIFORMS_GLSL } from './Env';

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

export const DITHER_GLSL = /* glsl */ `
// 4x4 ordered (Bayer) dither for the chunk fade-in (stays in the opaque pass)
float bayer2(vec2 a) { a = floor(a); return fract(dot(a, vec2(0.5, a.y * 0.75))); }
float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }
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
varying vec3 vMat;    // lava, glow, caustic share
#ifdef SHADOWS
uniform mat4 uShMat;
uniform mat4 uShEntMat;
varying vec3 vSh;
varying vec3 vShE;
#endif
uniform vec4 uShP;
${LIGHT_UNIFORMS_GLSL}
${PET_GLOW_GLSL}
${WOBBLE_GLSL}
${SKY_GLSL}
${FOG_GLSL}
void main() {
  vUv2 = uv;
  // flag bits above the block light: 1 sway, 2 lava, 4.. soul share (0-7),
  // 32.. face (0 none, then +x -x +y -y +z -z), 256 glows by itself
  float f = floor(alight.y * 0.5);
  float torch = alight.y - f * 2.0;
  float sway = mod(f, 2.0);
  float lava = mod(floor(f * 0.5), 2.0);
  float soul = mod(floor(f * 0.25), 8.0) / 7.0;
  float face = mod(floor(f / 32.0), 8.0);
  float emit = floor(f / 256.0);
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
  float ao = mix(1.0, k, 0.55);
  vKey = vec3(nl * ao * smoothstep(0.06, 0.3, sky), nl * ao * smoothstep(0.3, 0.92, sky), length(toV.xz));

  // sky fill: cooler and brighter from above, warm bounce from below; the two
  // side axes differ a touch so corners read even in full shade
  float hemi = plant ? 0.86 : N.y * 0.5 + 0.5;
  vec3 fill = mix(uFillLow, uFillHigh, hemi) * (1.0 - 0.1 * abs(N.x));
  float skyAmt = sky * k;
  vec3 lit = fill * skyAmt;
  // block light, drowned out by full daylight; shifts to cyan by its soul share
  lit += mix(uTorchCol, uSoulCol, soul) * (torch * (1.0 - 0.62 * sky * uLightP.x));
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

  // slow drift of hue across big surfaces, so a meadow or a cliff never tiles
  vTint = atint;
  if (lava < 0.5) {
    float n = sin(wp.x * 0.37 + wp.z * 0.21) + sin(wp.z * 0.43 - wp.x * 0.17 + 1.7) + sin((wp.x + wp.z) * 0.093 + wp.y * 0.41);
    vTint *= 1.0 + n * vec3(0.026, 0.012, -0.022);
  }
  vMat = vec3(lava, emit, (N.y > 0.5 ? 1.0 : 0.4) * max(sky, 0.25));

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
#else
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
varying vec3 vMat;
${SHADOW_GLSL}
#ifdef SHADOWS
varying vec3 vSh;
varying vec3 vShE;
#endif
${CAUSTIC_GLSL}
${DITHER_GLSL}
${TONE_GLSL}
${INK_GLSL}
// one atlas tile wrapped in world space (explicit gradients keep the mips
// seam-free across the fract() wrap)
vec3 lavaTex(vec4 r, vec2 p) {
  vec2 sz = r.zw - r.xy;
  return textureGrad(map, r.xy + fract(p) * sz, dFdx(p) * sz, dFdy(p) * sz).rgb;
}
// LAVA: vTint = (flow x, flow z | fall speed, face kind 0 top / 1 side / 2 under)
vec3 lavaColor() {
  float t = uTime;
  float kind = vTint.z;
  vec3 lc;
  if (kind < 0.5) {
    vec2 p = vWorld.xz;
    float spd = length(vTint.xy);
    vec2 fd = spd > 0.001 ? vTint.xy / spd : vec2(0.0, 1.0);
    // still: two slow layers churning against each other
    vec3 a = lavaTex(uLavaStill, p + vec2(t * 0.021, t * 0.013));
    vec3 b = lavaTex(uLavaStill, p * 0.5 + vec2(0.31 - t * 0.016, 0.57 + t * 0.011));
    vec3 still = max(a, b) * 0.62 + min(a, b) * 0.38;
    // big slow continents of heat, so a lava sea doesn't read as tiles from afar
    float big = sin(p.x * 0.21 + sin(p.y * 0.13 + t * 0.03) * 2.0) * sin(p.y * 0.17 + sin(p.x * 0.11 - t * 0.02) * 2.0);
    still *= 1.0 + 0.3 * big;
    // flowing: the streaked tile turned downstream, crawling along
    vec2 q = vec2(dot(p, vec2(fd.y, -fd.x)), dot(p, fd) - t * (0.1 + spd * 0.22));
    lc = mix(still, lavaTex(uLavaFlow, q), smoothstep(0.02, 0.35, spd));
  } else if (kind < 1.5) {
    // sides: sheets oozing down (faster where it pours off a ledge)
    lc = lavaTex(uLavaFlow, vec2(vWorld.x + vWorld.z, vWorld.y + t * (0.08 + vTint.y * 0.3)));
  } else {
    lc = lavaTex(uLavaStill, vWorld.xz + vec2(t * 0.01, 0.0));
  }
  // the hottest spots throb brighter, slowly and out of step
  float lum = dot(lc, vec3(0.3, 0.59, 0.11));
  float throb = 0.5 + 0.5 * sin(t * 1.1 + vWorld.x * 0.7 + vWorld.z * 0.9 + lum * 4.0);
  return lc * (0.96 + (0.24 + uLightP.z) * smoothstep(0.35, 0.85, lum) * (0.6 + 0.4 * throb));
}
void main() {
#ifndef NO_HOLES
  if (uFade < 0.999 && bayer4(gl_FragCoord.xy) >= uFade) discard;
#endif
  vec4 tex = texture2D(map, vUv2);
#ifndef NO_HOLES
  if (tex.a < uAlphaTest) discard;
#endif
  vec3 light = vLit;
#ifdef SHADOWS
  float key = vKey.y;
  if (vKey.x > 0.004) {
    float r = shRange(vKey.z);
    if (r > 0.0) {
      float s = SH_SOFT(uShMap, vSh, uShT.x);
      if (vKey.z < uShP.z && s > 0.0) s = min(s, mix(1.0, shSoft4(uShEnt, vShE, uShT.y), 1.0 - smoothstep(uShP.z * 0.75, uShP.z, vKey.z)));
      key = mix(key, vKey.x * s, r);
    }
  }
  light += uKeyCol * key;
#endif
  vec3 col = tex.rgb * vTint * light;
  if (vMat.x > 0.5) col = lavaColor(); // self-lit, animated, follows its flow
  else if (vMat.y > 0.5) {
    // lamps, embers, glowing plants: their bright texels shine by themselves
    float l = max(tex.r, max(tex.g, tex.b));
    float e = smoothstep(0.25, 0.8, l);
    col = max(col, tex.rgb * e * mix(vec3(1.0), tex.rgb, 0.45) * (0.9 + uLightP.z * e * (1.0 - 0.75 * min(tex.r, min(tex.g, tex.b)))));
  }
  if (uUnder > 0.5 && vMat.x < 0.5) {
    // eye under water: sunlight caustics dance over everything in view
    float c = uFancy > 0.5 ? caustic(vWorld.xz * 0.2 + vWorld.y * 0.05, uTime * 0.6) : 0.35;
    col += tex.rgb * vTint * (uKeyCol * 0.7 + 0.12) * vMat.z * c * 1.6;
  }
  if (uInk.x > 0.5) col = inkPaint(col, tex.rgb, vWorld); // the painted scroll
  col *= uTintMul; // e.g. the blue cast when the eye is under water
#ifndef POST
  col = shoulder(col);
#endif
  gl_FragColor = vec4(mix(col, vFog.rgb, vFog.a), 1.0);
  #include <colorspace_fragment>
}
`;
