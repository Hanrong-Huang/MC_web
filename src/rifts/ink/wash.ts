// How the painted scroll looks: what has not been reached by colour is ink on
// paper, what has is in its pigments. A small map of the whole scroll (one
// texel a block, seen from the front) says how far colour has come; the terrain
// shader and the scroll's own shaders all read it. Outside that rift it costs
// one test of a uniform.
//   map: r = colour, g = how dense the ink stands (it thins out into bare paper)

import * as THREE from 'three';

const one = new THREE.DataTexture(new Uint8Array([0, 255]), 1, 1, THREE.RGFormat);
one.needsUpdate = true;
/** the scroll's box in the world: x and y of its corner, and 1 / size (see scroll.ts) */
export const INK_U = {
  /** on (0 or 1), time, colour of the far hills, how dark the paper's edge has gone */
  uInk: { value: new THREE.Vector4(0, 0, 0, 0) },
  uInkBox: { value: new THREE.Vector4(0, 0, 1, 1) },
  uInkMap: { value: one as THREE.Texture },
  /** 1 on the back of the painting: chalk on blue silk, and ink eats it */
  uInkSide: { value: new THREE.Vector2(0, 0) },
};
/** (materials clone their uniforms: these must stay the same objects) */
for (const u of Object.values(INK_U)) { const v = u.value; (v as unknown as { clone: () => unknown }).clone = () => v; }
export const NO_MAP = one;
/** Which side of the paper everything is drawn on. */
export const back = (on: boolean): void => { INK_U.uInkSide.value.set(on ? 1 : 0, 0); };

export const INK_GLSL = /* glsl */ `
uniform vec4 uInk;
uniform vec4 uInkBox;
uniform sampler2D uInkMap;
uniform vec2 uInkSide;
#define uInkBack uInkSide.x
const vec3 SILK = vec3(0.105, 0.155, 0.225);
const vec3 CHALK = vec3(0.80, 0.79, 0.72);
#define PAPER mix(vec3(0.835, 0.765, 0.625), SILK, uInkBack)
#ifdef POST
#define BARE PAPER
#else
#define BARE mix(vec3(0.979, 0.804, 0.637), SILK, uInkBack) // (comes out as PAPER after the shoulder)
#endif
const vec3 SOOT = vec3(0.030, 0.034, 0.042);
float inkGrain(vec2 p) {
  float a = sin(p.x * 2.1 + sin(p.y * 1.7) * 1.4) * sin(p.y * 2.6 + sin(p.x * 1.3) * 1.8);
  return a * 0.6 + 0.4 * sin(p.x * 5.3 + sin(p.y * 4.1) * 1.2) * sin(p.y * 6.1 + sin(p.x * 3.7) * 1.5);
}
/** colour (0 line .. 1 pigment), the wet rim between them, density of the ink */
vec3 inkAt(vec2 p, float n) {
  vec2 m = textureLod(uInkMap, (p - uInkBox.xy) * uInkBox.zw, 0.0).rg;
  float c = m.r + n * 0.13 * step(0.02, m.r) * step(m.r, 0.98);
  return vec3(smoothstep(0.44, 0.56, c), smoothstep(0.26, 0.47, c) * (1.0 - smoothstep(0.5, 0.75, c)), m.g);
}
/** the blocks of the scroll: \`c\` as lit, in linear light, \`t\` its tile */
vec3 inkPaint(vec3 c, vec3 t, vec3 wp) {
  float n = inkGrain(wp.xy + wp.zz * 0.37), big = sin(wp.x * 0.31 + sin(wp.y * 0.43) * 1.5) * sin(wp.y * 0.37 + sin(wp.x * 0.19) * 2.0);
  vec3 a = inkAt(wp.xy, n);
  float tl = max(dot(t, vec3(0.3, 0.59, 0.11)), 0.02), l = dot(c, vec3(0.3, 0.59, 0.11)) / tl;
  // ink: a few steps of grey, uneven as a brush leaves them; the pattern of the tile only just shows
  if (uInkBack > 0.5) {
    // the back: dull silk for the land, dry chalk for what is drawn, and ink over both
    float q = clamp(l * (0.35 + 0.9 * (tl - 0.3)) + n * 0.03 + big * 0.05, 0.0, 1.0);
    float grain = 0.95 + 0.05 * sin((wp.x + wp.y) * 9.0 + n);
    vec3 b = mix(mix(SILK * 0.45, SILK * 2.1, q), CHALK * grain * clamp(l * 1.1, 0.25, 1.0), smoothstep(0.58, 0.68, tl)) * (0.6 + 0.4 * smoothstep(0.5, 0.86, tl) + 0.4 * step(tl, 0.55));
    b = mix(b, SOOT * 1.5, a.x * 0.88) * (1.0 - 0.35 * a.y);
    return mix(BARE, b, smoothstep(0.0, 0.75, a.z + n * 0.1 * step(a.z, 0.97)));
  }
  float v = pow(max(l * mix(0.36, tl, 0.42), 0.0), 0.6) + n * 0.05 + big * 0.08 + (1.0 - a.z) * 0.6;
  vec3 ink = mix(SOOT, PAPER, clamp(v * v * 1.05, 0.0, 1.0));
  // pigment: azurite and malachite run into one another
  vec3 pig = c * mix(vec3(1.06, 1.05, 0.86), vec3(0.88, 0.98, 1.2), big * 0.5 + 0.5) * (1.0 + 0.06 * n);
  vec3 o = mix(ink, pig, a.x) * (1.0 - 0.5 * a.y);
  return mix(BARE, o, smoothstep(0.0, 0.75, a.z + n * 0.1 * step(a.z, 0.97)));
}
`;
/** (after INK_GLSL, for fragments only) */
export const PENCIL_GLSL = /* glsl */ `
/** Unfinished in another way (uInk.x = 2, the last rift): every block a pencil
 *  drawing on paper, but for what lies within uInkBox.z of (uInkBox.x, uInkBox.y) on the map. */
vec3 pencilPaint(vec3 c, vec3 t, vec3 wp) {
  float d = length(wp.xz - uInkBox.xy) - uInkBox.z + inkGrain(wp.xz * 0.35 + wp.y * 0.2) * 1.6 + wp.y * 0.02, on = 1.0 - smoothstep(-0.6, 0.6, d);
  vec3 q = abs(cross(dFdx(wp), dFdy(wp))), f = abs(fract(wp + 0.5) - 0.5), w = fwidth(wp);
  if (on > 0.99) return c;
  // the two edges that lie in this face
  float e = q.x > q.y && q.x > q.z ? min(f.y / max(w.y, 0.001), f.z / max(w.z, 0.001)) : q.y > q.z ? min(f.x / max(w.x, 0.001), f.z / max(w.z, 0.001)) : min(f.x / max(w.x, 0.001), f.y / max(w.y, 0.001));
  float far = max(w.x, max(w.y, w.z)), l = dot(c, vec3(0.3, 0.59, 0.11)) / max(dot(t, vec3(0.3, 0.59, 0.11)), 0.02), dark = 1.0 - dot(t, vec3(0.3, 0.59, 0.11));
  float line = (1.0 - smoothstep(0.6, 1.7, e)) * (1.0 - smoothstep(0.1, 0.45, far)) * (0.5 + 0.25 * inkGrain(wp.xz + wp.yy));
  float hatch = smoothstep(0.2, 0.5, abs(fract((wp.x + wp.y + wp.z) * 1.5) - 0.5)) * dark * dark * 0.16 * (1.0 - smoothstep(0.08, 0.2, far));
  vec3 p = BARE * (0.72 + 0.28 * clamp(l * 1.1, 0.0, 1.0)) * (1.0 - hatch) * (1.0 - dark * 0.1);
  return mix(mix(p, SOOT * 3.0, line), c, on) * (1.0 - 0.45 * smoothstep(1.4, 0.0, abs(d)));
}
`;
