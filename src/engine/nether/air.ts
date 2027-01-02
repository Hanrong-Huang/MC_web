// The haze and light of the five places, keyed like the old biomes' (the music
// and the ambience beds still go by those names): wastes = Glass Waste, crimson
// = Bellows Wood, warped = Glowmoss Sea, soul = Keepsake Beds, basalt = the Updraught.

import * as THREE from 'three';
import type { Air, NetherBiome } from '../NetherAtmosphere';

const c = (r: number, g: number, b: number): THREE.Color => new THREE.Color(r, g, b);
export const TIDE_AIR: Record<NetherBiome, Air> = {
  // violet dusk, the glass gathering what light there is
  wastes: { fog: new THREE.Color(0x4a3560), ambient: c(0.21, 0.165, 0.235), glow: c(1.0, 0.45, 0.2), glowK: 0.72, near: 30, far: 128, heat: 0.45, tint: 'rgba(58,30,92,0.42)' },
  // smoke lit from inside, brown and amber
  crimson: { fog: new THREE.Color(0x6e3a1c), ambient: c(0.235, 0.15, 0.09), glow: c(1.0, 0.46, 0.13), glowK: 0.85, near: 18, far: 98, heat: 1, tint: 'rgba(104,42,8,0.46)' },
  // the one cool place
  warped: { fog: new THREE.Color(0x14525a), ambient: c(0.085, 0.19, 0.2), glow: c(0.7, 0.62, 0.42), glowK: 0.42, near: 18, far: 104, heat: 0.25, tint: 'rgba(6,66,74,0.45)' },
  // pale dust over bones
  soul: { fog: new THREE.Color(0x6e554a), ambient: c(0.235, 0.195, 0.165), glow: c(1.0, 0.58, 0.32), glowK: 0.55, near: 34, far: 136, heat: 0.5, tint: 'rgba(96,66,46,0.42)' },
  // black rock and red smoke
  basalt: { fog: new THREE.Color(0x5a1c14), ambient: c(0.25, 0.175, 0.175), glow: c(1.0, 0.36, 0.1), glowK: 1.15, near: 16, far: 100, heat: 1.2, tint: 'rgba(98,14,8,0.5)' },
};
