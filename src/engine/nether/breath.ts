// How the sacs of the Bellows Wood move: the nearest few are handed to the land's
// shader, which draws their corners in toward the middle and lets them out again.
// The land itself is built once, so a breath costs a distance or two per corner of
// a sac and nothing anywhere else.

import * as THREE from 'three';
import type { Pod } from './bellows';
import { SLACK, TALL } from './ids';

export const PODS_MAX = 12;
/** middle, and w: a whole number of quarter blocks for the width (+ 64 when slack), its fraction how full */
const list = Array.from({ length: PODS_MAX }, () => new THREE.Vector4(0, -999, 0, 0));
(list as unknown as { clone: () => THREE.Vector4[] }).clone = () => list;
// (arrays are copied entry by entry when a material is made: each stays itself)
for (const v of list) (v as unknown as { clone: () => THREE.Vector4 }).clone = () => v;
export const PODS: { value: THREE.Vector4[] } = { value: list };

/** Put one in: `full` 0 flat, about 0.7 let out, 1 full. */
export function setPod(i: number, p: Pod | null, full: number, ill: boolean): void {
  const v = list[i];
  if (!p) { v.set(0, -999, 0, 0); return; }
  v.set(p.x, p.y, p.z, Math.round(p.r * 4) + (ill ? 64 : 0) + Math.min(0.98, Math.max(0.01, full)));
}

export const BREATH_GLSL = /* glsl */ `
uniform vec4 uPods[${PODS_MAX}];
/** where a corner of a sac is just now, and how brightly it shines */
vec4 breathe(vec3 at) {
  for (int i = 0; i < ${PODS_MAX}; i++) {
    vec4 p = uPods[i];
    float full = fract(p.w), r = floor(p.w), slack = step(64.0, r);
    r = (r - slack * 64.0) * 0.25;
    vec3 d = at - p.xyz;
    float tall = mix(${TALL.toFixed(3)}, ${SLACK.toFixed(3)}, slack), up = d.y / (r * tall);
    if (length(vec3(d.x, d.y / tall, d.z)) > r + 1.6) continue;
    // it hangs by its top, so that end stays where it is
    float k = (1.0 - full) * 0.42 * (1.0 - smoothstep(0.35, 0.95, up));
    return vec4(at - d * vec3(k, k * 0.55, k) + vec3(0.0, k * r * 0.7, 0.0), (0.12 + 0.78 * smoothstep(0.1, 1.0, full)) * mix(1.12, 0.72, smoothstep(-0.7, 0.9, up)) * (1.0 - 0.35 * slack));
  }
  return vec4(at, 0.8);
}
`;
