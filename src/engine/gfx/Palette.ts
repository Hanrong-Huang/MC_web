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
  ramp('#0a1226', '#0d1830', '#121f3b', '#182847', '#203355', '#2a3f63', '#364d70', '#466079'),
  ramp('#101a36', '#172242', '#242b50', '#38345c', '#553f62', '#7a4b5e', '#a65a52', '#cb7848'),
  ramp('#1b2850', '#2a3361', '#43406f', '#654e77', '#905e74', '#bd7065', '#e18d55', '#f6b564'),
  ramp('#345a94', '#4c6aa0', '#6f78a6', '#997f9f', '#c38b8b', '#e29d73', '#f3ba6f', '#fbd894'),
  ramp('#3f7db4', '#5691c0', '#76a7c8', '#9bbac6', '#c0c8b8', '#dfcf9f', '#f0d790', '#f8e3ae'),
  ramp('#2f76b4', '#3f88c2', '#579bcd', '#76afd4', '#98c3d8', '#bad3d6', '#d6ded0', '#ece8d4'),
  ramp('#2b71b3', '#3a83c2', '#5297cf', '#71acd6', '#94c1db', '#b6d1da', '#d2ddd6', '#e9e8da'),
];
/** how many tones the side away from the sun stays behind */
export const AWAY = [0.5, 1.4, 1.9, 1.7, 1.0, 0.4, 0.2];
/** how many tones the sky climbs right round the sun */
export const HOT = [0, 0.6, 1.2, 1.4, 1.4, 1.1, 0.9];
/** the glow the sun leaves in the air, and how much of it */
export const GLOW = ramp('#3a2a4a', '#d2564a', '#fb7a3e', '#ff9d4c', '#ffcb7c', '#fff0cc', '#fff4da');
export const GLOWS = [0, 0.75, 1.05, 1.0, 0.7, 0.4, 0.3];
/** hills: near, middle, far */
export const HILLS: THREE.Color[][] = [
  ramp('#0e1628', '#142036', '#1c2c48'),
  ramp('#191c34', '#272643', '#3c3352'),
  ramp('#33304c', '#54425f', '#7d566a'),
  ramp('#5b5c77', '#877586', '#b58e88'),
  ramp('#5f8391', '#86a2a4', '#b0bfb0'),
  ramp('#5a8ba0', '#7eabba', '#a5c6cb'),
  ramp('#578aa2', '#7aabbf', '#a1c6d1'),
];
export const SEA = ramp('#14233f', '#252d4a', '#54486a', '#92809a', '#86aebc', '#5f9dbd', '#5899bc');
/** sunlight, by height */
export const SUN = [rgb(0, 0, 0), rgb(0, 0, 0), rgb(0.5, 0.17, 0.07), rgb(1.5, 0.74, 0.32), rgb(1.5, 1.0, 0.56), rgb(1.24, 1.05, 0.76), rgb(1.16, 1.03, 0.82)];
/** light of the sky itself on a face turned up */
export const FILL = [rgb(0.05, 0.07, 0.16), rgb(0.155, 0.14, 0.22), rgb(0.36, 0.3, 0.34), rgb(0.42, 0.37, 0.41), rgb(0.38, 0.4, 0.44), rgb(0.35, 0.43, 0.53), rgb(0.35, 0.43, 0.54)];
export const MOON = rgb(0.15, 0.185, 0.33);
/** lamps and fires: the amber of the title's campfire */
export const LAMP = rgb(1.42, 0.88, 0.42);

export function hour(h: number): { i: number; f: number } {
  let i = 0;
  while (i < AT.length - 2 && h > AT[i + 1]) i++;
  return { i, f: Math.max(0, Math.min(1, (h - AT[i]) / (AT[i + 1] - AT[i]))) };
}
