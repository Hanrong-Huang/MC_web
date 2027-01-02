// The light a pet gives off. Not a lamp of the game's (those are baked into the
// land): the land's shader adds one round pool of torch light about this point,
// which costs a distance per corner and nothing else.

import * as THREE from 'three';

const v = new THREE.Vector4(0, 0, 0, 0);
(v as unknown as { clone: () => THREE.Vector4 }).clone = () => v; // (shared by reference, like the others in gfx/Env.ts)
/** where it is, and how strong (0 = none) */
export const PET_GLOW: { value: THREE.Vector4 } = { value: v };
/** how far it reaches, in blocks */
const REACH = 11;

export const PET_GLOW_GLSL = /* glsl */ `
uniform vec4 uPetGlow;
/** torch light of a spot, with the pet's own added */
float petGlow(float torch, vec3 at) {
  float k = clamp(1.0 - distance(at, uPetGlow.xyz) / ${REACH.toFixed(1)}, 0.0, 1.0);
  return max(torch, k * k * (3.0 - 2.0 * k) * uPetGlow.w);
}
`;
