// Water shading, split out of the renderer.
import { SKY_GLSL, FOG_GLSL, TONE_GLSL, SHADOW_GLSL } from './Env';
import { CAUSTIC_GLSL, WOBBLE_GLSL, DITHER_GLSL, SOUND_GLSL } from './TerrainShader';

// Water: its own shader so the fluid can be rich without taxing terrain.
// The mesher packs per-vertex water data (see Mesher's WATER VERTEX note):
//   atint = (flow x, flow z | fall speed, face kind 0 top / 1 side / 2 under)
//   uv    = (water depth below the surface, shoreline 0..1)
// The fragment picks the still or flowing tile straight from the atlas with
// world-space, flow-scrolled coordinates (textureGrad keeps the per-tile mips
// seam-free), colours by depth (turquoise shallows -> deep blue), and adds
// ripple normals, Fresnel sky + cloud reflection, sun/moon glints, shoreline
// and waterfall foam, and caustic sparkle in the shallows.
export const WATER_VERT = /* glsl */ `
attribute vec2 alight;
attribute vec3 atint;
uniform float uTime;
uniform float uUnder;
varying vec2 vLight;
varying vec3 vFlow;
varying vec2 vDS;
varying vec3 vWorld;
varying vec4 vFog;
varying vec3 vClimate; // warm, cold, murk 0..1 from the column's biome tint
${WOBBLE_GLSL}
${SKY_GLSL}
${FOG_GLSL}
#ifdef SHADOWS
uniform mat4 uShMat;
varying vec3 vSh;
#endif
void main() {
  vLight = alight;
  // atint.z = face kind + 4 x packed biome tint (4 bits per channel)
  float packed = floor(atint.z / 4.0);
  vFlow = vec3(atint.xy, atint.z - packed * 4.0);
  vec3 gt = vec3(mod(packed, 16.0) / 15.0 * 0.65 + 0.6,
    mod(floor(packed / 16.0), 16.0) / 15.0 * 0.3 + 0.75,
    floor(packed / 256.0) / 15.0 * 0.75 + 0.3);
  // vanilla-style water colours by climate: dry/hot -> turquoise, cold ->
  // deep blue, swampy/dark woods -> murky olive
  vClimate = vec3(clamp((gt.r - gt.b - 0.25) * 2.0, 0.0, 1.0),
    clamp((gt.b - 0.8) * 4.0, 0.0, 1.0),
    clamp((0.97 - gt.g) * 9.0, 0.0, 1.0));
  vDS = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  // long crossing swells (a function of world position, so shared corners stay
  // welded); the whole sheet sits a touch low so waves never poke through
  float sw = sin(uTime * 1.25 + wp.x * 0.55 + wp.z * 0.23) * 0.5
    + sin(uTime * 1.65 - wp.x * 0.31 + wp.z * 0.64) * 0.33
    + sin(uTime * 2.7 + wp.x * 1.13 + wp.z * 0.87) * 0.17;
  wp.y += sw * 0.04 - 0.045;
  vWorld = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
  gl_Position.xy += underwaterWobble(gl_Position, uTime) * uUnder;
  vFog = fogOf(wp.xyz, uFarSea);
#ifdef SHADOWS
  vSh = (uShMat * vec4(wp.xyz + vec3(0.0, 0.1, 0.0), 1.0)).xyz;
#endif
}
`;

export const WATER_FRAG = /* glsl */ `
uniform sampler2D map;
uniform sampler2D uCloudMap;
uniform vec4 uStillRect;
uniform vec4 uFlowRect;
uniform float uWaterLum;
uniform float uFade;
uniform float uTime;
uniform float uUnder;
uniform vec3 uSkyLight;
uniform vec3 uTorchCol;
uniform vec3 uAmbient;
uniform vec3 uKeyDir;
uniform vec3 uKeyCol;
uniform vec4 uLightP;
uniform vec3 uTintMul;
uniform vec3 uCloudCol;
uniform vec3 uCloudInfo; // layer origin x, z, visibility
uniform float uFancy;    // Graphics: Fancy (1) / Fast (0)
varying vec2 vLight;
varying vec3 vFlow;
varying vec2 vDS;
varying vec3 vWorld;
varying vec4 vFog;
varying vec3 vClimate;
${SKY_GLSL}
${CAUSTIC_GLSL}
${DITHER_GLSL}
${SOUND_GLSL}
${TONE_GLSL}
${SHADOW_GLSL}
#ifdef SHADOWS
varying vec3 vSh;
#endif
float hash21(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
// rings of falling rain: one drop per cell, each on its own clock
vec2 rainRings(vec2 p, float t) {
  vec2 n = vec2(0.0);
  for (int k = 0; k < 2; k++) {
    vec2 q = p * (1.3 + float(k) * 0.9) + float(k) * 17.3, c = floor(q);
    float h = hash21(c), age = fract(t * (0.9 + h * 0.5) + h * 7.0);
    vec2 d = fract(q) - 0.3 - 0.4 * vec2(hash21(c + 3.1 + floor(t * (0.9 + h * 0.5) + h * 7.0)), hash21(c - 5.7));
    float r = length(d), w = r - age * 0.45;
    n += d / max(r, 0.01) * cos(w * 60.0) * smoothstep(0.07, 0.0, abs(w)) * (1.0 - age);
  }
  return n;
}
// one tile of the atlas, wrapped in world space with explicit gradients so
// the fract() wrap doesn't drop to the smallest mip along tile seams
float tileLumG(vec4 r, vec2 p, vec2 gx, vec2 gy) {
  vec2 sz = r.zw - r.xy;
  vec3 c = textureGrad(map, r.xy + fract(p) * sz, gx * sz, gy * sz).rgb;
  return dot(c, vec3(0.2126, 0.7152, 0.0722)) / uWaterLum;
}
float tileLum(vec4 r, vec2 p) { return tileLumG(r, p, dFdx(p), dFdy(p)); }
const vec3 SHALLOW0 = vec3(0.045, 0.3, 0.46);
const vec3 DEEP0 = vec3(0.008, 0.05, 0.17);
const vec3 FOAM = vec3(0.86, 0.93, 0.97);
void main() {
  if (uFade < 0.999 && bayer4(gl_FragCoord.xy) >= uFade) discard;
  float t = uTime;
  float kind = vFlow.z;
  vec3 SHALLOW = mix(mix(mix(SHALLOW0, vec3(0.06, 0.5, 0.6), vClimate.x), vec3(0.04, 0.2, 0.55), vClimate.y),
    vec3(0.17, 0.25, 0.16), vClimate.z * 0.85);
  vec3 DEEP = mix(mix(mix(DEEP0, vec3(0.01, 0.09, 0.26), vClimate.x), vec3(0.01, 0.02, 0.15), vClimate.y),
    vec3(0.03, 0.055, 0.035), vClimate.z * 0.85);
  vec2 p = vWorld.xz;
  vec3 toCam = cameraPosition - vWorld;
  float dist = length(toCam);
  vec3 v = toCam / dist;
  vec3 light = max(vLight.x * uSkyLight + vLight.y * uTorchCol * (1.0 - 0.6 * vLight.x * uLightP.x), uAmbient);
  float sun = 1.0;
#ifdef SHADOWS
  float rd = shRange(length(vWorld.xz - cameraPosition.xz));
  if (rd > 0.0 && vLight.x > 0.1 && uUnder < 0.5) sun = mix(1.0, shSoft4(uShMap, vSh, uShT.x), rd);
  light *= 0.55 + 0.45 * sun;
#endif
  float skyVis = smoothstep(0.15, 0.75, vLight.x);

  // --- texture: still shimmer / flowing streaks / falling sheets -------------
  float detail;
  float foam = 0.0;
  vec2 ripple = vec2(0.0);
  float fade = 1.0 / (1.0 + dist * 0.07); // ripple detail eases off with distance
  if (kind < 0.5) {
    float spd = length(vFlow.xy);
    // still: two layers drifting against each other
#ifdef LITE
    float still = tileLum(uStillRect, p + vec2(t * 0.045, t * 0.02));
#else
    float still = 0.5 * (tileLum(uStillRect, p + vec2(t * 0.045, t * 0.02))
      + tileLum(uStillRect, p * 0.5 + vec2(0.37 - t * 0.03, 0.61 + t * 0.041)));
#endif
    // flowing: the streak tile rotated onto the flow and scrolled downstream
    vec2 fd = spd > 0.001 ? vFlow.xy / spd : vec2(0.0, 1.0);
    vec2 q = vec2(dot(p, vec2(fd.y, -fd.x)), dot(p, fd) - t * (0.9 + spd * 0.7));
#ifdef LITE
    vec2 qx = dFdx(q), qy = dFdy(q); // (not inside the choice: see surface() in TerrainShader)
    float flowing = spd > 0.02 ? tileLumG(uFlowRect, q, qx, qy) : 1.0;
#else
    float flowing = tileLum(uFlowRect, q);
#endif
    float fk = smoothstep(0.02, 0.35, spd);
    detail = mix(still, flowing, fk);
    // ripple normals: crossing wavelets, advected downstream on moving water
    vec2 pa = p - fd * t * spd * 1.4;
    ripple += vec2(0.8, 0.6) * cos(dot(pa, vec2(0.8, 0.6)) * 3.3 + t * 2.1);
    ripple += vec2(-0.5, 0.87) * cos(dot(pa, vec2(-0.5, 0.87)) * 4.7 - t * 2.6) * 0.7;
#ifndef LITE
    ripple += vec2(0.28, -0.96) * cos(dot(pa, vec2(0.28, -0.96)) * 7.3 + t * 3.4) * 0.45;
    ripple += vec2(-0.93, -0.36) * cos(dot(pa, vec2(-0.93, -0.36)) * 11.0 - t * 4.1) * 0.3;
#endif
    ripple *= (0.05 + fk * 0.05) * fade;
    if (uLightP.y > 0.02 && uFancy > 0.5 && dist < 28.0) ripple += rainRings(p, t) * uLightP.y * 0.3 * skyVis * (1.0 - dist / 28.0);
    // lapping shoreline foam: a wobbly band hugging solid edges, plus a
    // little white water on fast flows
    // (vDS.y is 1 at corners touching a shore or a plunging waterfall); the
    // texture's lighter crests break the band into lapping patches
    float lap = 0.5 + 0.5 * sin(t * 1.6 + p.x * 1.3 - p.y * 0.9);
    foam = smoothstep(0.35, 0.95, vDS.y) * smoothstep(0.85, 1.3, still + lap * 0.35) * 0.8;
    foam += fk * smoothstep(1.25, 1.6, flowing) * 0.2;
  } else if (kind < 1.5) {
    // side faces: sheets sliding down (fast on waterfalls, lazy on lake edges)
    float spd = vFlow.y;
    vec2 q = vec2(vWorld.x + vWorld.z, vWorld.y + t * (0.35 + spd * 1.6));
    detail = tileLum(uFlowRect, q);
    foam = spd * smoothstep(1.15, 1.5, detail) * 0.35;
  } else {
    detail = tileLum(uStillRect, p + vec2(t * 0.03, 0.0));
  }

  // the tile's pattern melts away before it can line up into bands far off
  detail = mix(detail, 1.0, smoothstep(12.0, 56.0, dist) * 0.85);

  // --- body colour: depth-graded, lit, caustic sparkle in the shallows ------
  float depth = vDS.x;
  float dk = 1.0 - exp(-depth * 0.34);
  vec3 body = mix(SHALLOW, DEEP, dk) * light * mix(0.8, 1.25, clamp(detail - 0.3, 0.0, 1.0));
#ifdef LITE
  if (kind < 0.5) body *= 1.0 + 0.12 * (1.0 - dk);
#else
  if (kind < 0.5 && uFancy > 0.5) body += SHALLOW * light * caustic(p * 0.22 + ripple * 0.6, t * 0.5) * (1.0 - dk) * 0.8 * skyVis * sun;
#endif
  if (kind > 0.5 && kind < 1.5) body = mix(body, SHALLOW * light * 1.7, 0.4 * vFlow.y); // aerated falls
  float alpha = kind < 0.5 ? mix(0.34, 0.9, dk) : kind < 1.5 ? 0.78 : 0.7;

  // --- surface normal -------------------------------------------------------
  vec3 gn = cross(dFdx(vWorld), dFdy(vWorld));
  gn *= inversesqrt(max(dot(gn, gn), 1e-30));
  bool below = false;
  if (dot(gn, v) < 0.0) gn = -gn;
  if (kind < 0.5 && gn.y < 0.0) below = true; // looking up at the surface
  vec3 n = normalize(gn + vec3(-ripple.x, 0.0, -ripple.y) * (below ? -1.0 : 1.0));
  float cv = clamp(dot(n, v), 0.0, 1.0);

  vec3 col;
  if (below) {
    // from under water: a bright Snell's window straight up, total internal
    // reflection (dark water) toward the edges
    float win = smoothstep(0.55, 0.8, cv);
    vec3 up = mix(uHorizon, uZenith, 0.45) * (0.35 + 0.65 * skyVis) + SHALLOW * light * 0.5;
    col = mix(body * 0.7, up * 1.1 + body * 0.3, win);
    alpha = mix(0.92, 0.55, win);
  } else {
    // Fresnel: glassy looking down, a mirror of sky and clouds at grazing angles
    // (capped: a full mirror at grazing angles washed whole lakes out to sky-white)
    float F = min(0.6, 0.02 + 0.98 * pow(1.0 - cv, 5.0));
    if (kind > 0.5) F *= 0.35;
    vec3 r = reflect(-v, n);
    r.y = abs(r.y);
    vec3 refl = skyColor(r);
    if (r.y > 0.015 && uCloudInfo.z > 0.0 && uFancy > 0.5) {
      // the real cloud layer, intersected along the reflected ray
      float th = (172.0 - vWorld.y) / r.y;
      vec2 hit = vWorld.xz + r.xz * th;
      float cf = 1.0 - smoothstep(136.0, 340.0, length(hit - cameraPosition.xz));
      if (cf > 0.0) {
        float cell = textureLod(uCloudMap, (hit - uCloudInfo.xy) / 768.0, 0.0).r;
        refl = mix(refl, uCloudCol, cell * cf * uCloudInfo.z);
      }
    }
    // under an overhang or deep in a cave the sky isn't there to reflect
    refl = mix(body * 0.6, refl, skyVis);
    col = mix(body, refl, F);
    alpha = mix(alpha, 1.0, F);
    // glitter: a sharp sparkle over a soft sheen, from the sun or the moon. The
    // sharp part only fires on scattered twinkling texels, so the light's path
    // breaks into pixels (tied to the texture's crests it drew a white web)
    vec3 hs = normalize(uKeyDir + v);
    float ns = max(dot(n, hs), 0.0);
    vec2 gc = floor(p * 8.0);
    float gh = fract(sin(dot(gc, vec2(12.9898, 78.233)) + floor(t * 3.0 + fract(gc.x * 0.37 + gc.y * 0.61) * 7.0)) * 43758.5453);
    float glitter = step(0.86, gh) * smoothstep(0.8, 1.15, detail);
    float spec = pow(ns, 420.0) * 3.0 * glitter + pow(ns, 90.0) * 0.16;
#ifdef POST
    spec *= 1.8;
#endif
    vec3 gl = uKeyCol * spec * skyVis * sun;
    col += gl;
    alpha = max(alpha, min(1.0, max(gl.r, gl.b)));
  }

  // foam rides on top of everything
  col = mix(col, FOAM * light, foam);
  alpha = max(alpha, foam * 0.95);

  col *= uTintMul;
#ifndef POST
  col = shoulder(col);
#endif
  col = mix(col, vFog.rgb, vFog.a);
  gl_FragColor = sound(col) ? vec4(col, alpha) : vec4(body, 0.8);
  #include <colorspace_fragment>
}
`;
