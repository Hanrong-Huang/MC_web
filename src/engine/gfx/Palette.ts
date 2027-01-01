// The colours of the hours, the same ones the title is painted in: a sky of eight
// flat tones from overhead (0) down to the light on the horizon (7), three tones
// of far hills standing one behind the other, the sea at its far edge, sun and
// shade. Warm light, cool shade, nothing at full saturation.

import * as THREE from 'three';

const ramp = (...c: string[]): THREE.Color[] => c.map((s) => new THREE.Color(s));
const rgb = (r: number, g: number, b: number): THREE.Color => new THREE.Color(r, g, b);

/** the sun's height (sine of its elevation) each row below belongs to */
export const AT = [-0.36, -0.16, -0.04, 0.05, 0.18, 0.42, 0.9];
export const SKY_STEPS = 8;
export const SKY: THREE.Color[][] = [
  ramp('#0b1220', '#0e1729', '#121d33', '#18263f', '#20304b', '#2a3c57', '#364a61', '#45596a'),
  ramp('#111722', '#161e2b', '#1e2735', '#2a303d', '#3c3742', '#563f42', '#754a3f', '#96593c'),
  ramp('#161a24', '#1f2531', '#2d313c', '#463c43', '#6b4840', '#8f573c', '#b87340', '#dba055'),
  ramp('#33465c', '#455669', '#62686e', '#8a746c', '#b2825f', '#d29757', '#e8b468', '#f6d28e'),
  ramp('#44738a', '#55859a', '#7098a4', '#91aaa5', '#b3b99b', '#d0c590', '#e4d092', '#f2e0ab'),
  ramp('#3a7799', '#4788a8', '#5b9ab4', '#77adbd', '#96bec0', '#b5cebf', '#d0dabf', '#e6e3c4'),
  ramp('#36759a', '#4386a9', '#5799b6', '#73acbf', '#92bdc2', '#b2cdc2', '#cddac2', '#e4e3c8'),
];
/** how many tones the side away from the sun stays behind */
export const AWAY = [0.5, 1.8, 2.7, 2.4, 1.3, 0.5, 0.2];
/** how many tones the sky climbs right round the sun */
export const HOT = [0, 1.2, 2.6, 3, 2.6, 1.6, 1.2];
/** hills: near, middle, far */
export const HILLS: THREE.Color[][] = [
  ramp('#0d131f', '#131c2b', '#1b283a'),
  ramp('#16181f', '#20212a', '#302c35'),
  ramp('#2a2529', '#45383b', '#684a44'),
  ramp('#57505a', '#846c66', '#b08a69'),
  ramp('#6a807c', '#929c8c', '#bcb793'),
  ramp('#6c8f92', '#8daca6', '#b2c7b5'),
  ramp('#6a8f94', '#8badaa', '#b1c8ba'),
];
export const SEA = ramp('#16243a', '#232a38', '#4a3e45', '#8d7468', '#8faba3', '#74a4ae', '#6fa2b0');
/** sunlight, by height */
export const SUN = [rgb(0, 0, 0), rgb(0, 0, 0), rgb(0.3, 0.1, 0.035), rgb(1.3, 0.62, 0.24), rgb(1.4, 0.9, 0.48), rgb(1.26, 1.03, 0.74), rgb(1.18, 1.02, 0.78)];
/** light of the sky itself on a face turned up */
export const FILL = [rgb(0.05, 0.068, 0.145), rgb(0.085, 0.095, 0.165), rgb(0.255, 0.215, 0.255), rgb(0.33, 0.29, 0.33), rgb(0.33, 0.36, 0.41), rgb(0.31, 0.41, 0.5), rgb(0.31, 0.41, 0.51)];
export const MOON = rgb(0.15, 0.185, 0.33);
/** lamps and fires: the amber of the title's campfire */
export const LAMP = rgb(1.18, 0.76, 0.39);

export function hour(h: number): { i: number; f: number } {
  let i = 0;
  while (i < AT.length - 2 && h > AT[i + 1]) i++;
  return { i, f: Math.max(0, Math.min(1, (h - AT[i]) / (AT[i + 1] - AT[i]))) };
}
