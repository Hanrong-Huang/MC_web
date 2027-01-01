// The air between the two cities at dusk: a red band where the sun goes down
// between them, violet over it and under it (both ways are "up" here).

import * as THREE from 'three';
import type { Air } from '../run/Level';

export const CITY_AIR: Air = {
  fog: new THREE.Color(0.42, 0.17, 0.13), top: new THREE.Color(0.075, 0.045, 0.15), low: new THREE.Color(0.085, 0.045, 0.14),
  ambient: new THREE.Color(0.13, 0.095, 0.14), sky: new THREE.Color(0.4, 0.27, 0.38),
  key: new THREE.Color(1.0, 0.42, 0.18), dir: new THREE.Vector3(-0.42, 0.16, -0.89).normalize(), near: 46, far: 128,
};
