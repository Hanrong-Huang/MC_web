// Creatures, dropped items, boats, carts and other players use THREE's Lambert
// material. This swaps its lighting for the world's own when it is drawn in the
// world (a scene with fog): the same sun or moon, sky fill and torch colours as
// the terrain, the light of the very cell the thing stands in (from the light
// volume), sun shadows, and the same haze. Lambert meshes in other scenes (the
// hand, previews in menus) keep THREE's lights.

import * as THREE from 'three';
import { PET_GLOW_GLSL } from '../pets/glow';
import { ENV, SKY_GLSL, FOG_GLSL, TONE_GLSL, SHADOW_GLSL, VOLUME_GLSL, LIGHT_UNIFORMS_GLSL, TINT_GLSL } from './Env';

let done = false;

export function patchLambert(): void {
  if (done) return;
  done = true;
  const lib = THREE.ShaderLib.lambert as unknown as { uniforms: Record<string, THREE.IUniform>; vertexShader: string; fragmentShader: string };
  for (const [k, u] of Object.entries(ENV)) lib.uniforms[k] = u as THREE.IUniform;
  const swap = (s: string, a: string, b: string): string => {
    if (!s.includes(a)) throw new Error('Lambert shader changed: ' + a);
    return s.replace(a, b);
  };
  let v = lib.vertexShader;
  v = swap(v, 'void main() {', /* glsl */ `
#ifdef USE_FOG
varying vec3 vVol;
varying vec4 vHaze;
varying vec3 vWp;
#ifndef LITE
varying vec3 vBlk;
uniform vec3 uTorchCol;
uniform vec3 uSoulCol;
#endif
#ifdef SHADOWS
uniform mat4 uShMat;
varying vec3 vSh;
#endif
uniform vec3 uKeyDir;
${VOLUME_GLSL}
#ifndef LITE
${TINT_GLSL}
#endif
${SKY_GLSL}
${FOG_GLSL}
${PET_GLOW_GLSL}
#endif
void main() {`);
  v = swap(v, '#include <fog_vertex>', /* glsl */ `
#ifdef USE_FOG
  {
    vec4 wp4 = vec4(transformed, 1.0);
    #ifdef USE_INSTANCING
      wp4 = instanceMatrix * wp4;
    #endif
    wp4 = modelMatrix * wp4;
    vWp = wp4.xyz;
    // light a little above the feet, so nothing darkens where it meets the floor
    vVol = volLight(wp4.xyz + vec3(0.0, 0.35, 0.0)); vVol.y = petGlow(vVol.y, wp4.xyz);
    #ifndef LITE
      vBlk = blockColor(wp4.xyz + vec3(0.0, 0.35, 0.0), mix(uTorchCol, uSoulCol, vVol.z));
    #endif
    vHaze = envFog(wp4.xyz);
    #ifdef SHADOWS
      vSh = (uShMat * vec4(wp4.xyz + uKeyDir * 0.18, 1.0)).xyz;
    #endif
  }
#endif`);
  let f = lib.fragmentShader;
  f = swap(f, 'void main() {', /* glsl */ `
#ifdef USE_FOG
varying vec3 vVol;
varying vec4 vHaze;
varying vec3 vWp;
#ifndef LITE
varying vec3 vBlk;
#endif
uniform vec3 uTintMul;
${LIGHT_UNIFORMS_GLSL}
${TONE_GLSL}
${SHADOW_GLSL}
#ifdef SHADOWS
varying vec3 vSh;
#endif
vec3 worldLight(vec3 n) {
  float nl = clamp(dot(n, uKeyDir) * 0.85 + 0.15, 0.0, 1.0);
  float gate = smoothstep(0.3, 0.92, vVol.x);
  #ifdef SHADOWS
    float d = length(vWp.xz - cameraPosition.xz), r = shRange(d);
    if (r > 0.0) gate = mix(gate, smoothstep(0.06, 0.3, vVol.x) * shSoft4(uShMap, vSh, uShT.x), r);
  #endif
  vec3 l = uKeyCol * nl * gate;
  l += mix(uFillLow, uFillHigh, n.y * 0.5 + 0.5) * (1.0 - 0.1 * abs(n.x)) * (vVol.x + uNetherGlow.a);
  #ifdef LITE
  vec3 blk = mix(uTorchCol, uSoulCol, vVol.z);
  #else
  vec3 blk = vBlk;
  #endif
  l += blk * vVol.y * (1.0 - 0.62 * vVol.x * uLightP.x) * (0.82 + 0.18 * n.y);
  l += uNetherGlow.rgb * uNetherGlow.a * (0.3 - 0.22 * n.y);
  return max(l, uAmbient);
}
#endif
void main() {`);
  f = swap(f, '#include <aomap_fragment>', /* glsl */ `#include <aomap_fragment>
#ifdef USE_FOG
  reflectedLight.directDiffuse = diffuseColor.rgb * worldLight(inverseTransformDirection(normal, viewMatrix));
  reflectedLight.indirectDiffuse = vec3(0.0);
#endif`);
  f = swap(f, '#include <opaque_fragment>', /* glsl */ `
#ifdef USE_FOG
  outgoingLight *= uTintMul;
  #ifndef POST
    outgoingLight = shoulder(outgoingLight);
  #endif
  outgoingLight = mix(outgoingLight, vHaze.rgb, vHaze.a);
#endif
  #include <opaque_fragment>`);
  f = swap(f, '#include <fog_fragment>', '');
  // (without fog there is nothing left for the fog chunk to do)
  lib.vertexShader = v;
  lib.fragmentShader = f;
}

/** Which variants the patched Lambert shader compiles as. Materials that exist
 *  already are rebuilt the next time they are drawn. */
export function setLitDefines(shadows: number, post: boolean, lite = false): void {
  const head = `${shadows ? `#define SHADOWS ${shadows}\n` : ''}${post ? '#define POST\n' : ''}${lite ? '#define LITE\n' : ''}`;
  THREE.MeshLambertMaterial.prototype.onBeforeCompile = function (s): void {
    s.vertexShader = head + s.vertexShader;
    s.fragmentShader = head + s.fragmentShader;
  };
  THREE.MeshLambertMaterial.prototype.customProgramCacheKey = () => head;
}
