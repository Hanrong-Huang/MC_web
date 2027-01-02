// The gardens behind the moon gates: where things stand in them (for the map,
// which is built in the workers, and for the drawing of them). x and z count
// from the middle of the gate, z away from the road.

export interface Yard {
  left: number; right: number; back: number;
  /** the pool: its middle, and how far it reaches to either side */
  pond: readonly [number, number, number, number];
  /** the bridge: pieces at a right angle to the last */
  spans: readonly (readonly [number, number, number, number])[];
  pavilion: { x: number; z: number; r: number } | null;
  /** things you can't walk through: x, z, how wide, how high */
  things: readonly (readonly [number, number, number, number])[];
  /** the stone with writing on it */
  words: readonly [number, number];
}
/** The one in the bamboo, and the little one before the Dragon Gate (in the order of the road). */
export const GARDENS: readonly Yard[] = [
  { left: -11, right: 9, back: 14, pond: [-2.6, 7.3, 5.6, 3.5], spans: [[-1.1, 0.9, 3.1, 6.3], [-5.1, 0.9, 6.3, 8.1], [-5.1, -3.1, 8.1, 11.6]], pavilion: { x: 5.6, z: 9.4, r: 2.3 }, things: [[8.2, 12.9, 1.2, 3], [-9, 4.2, 1, 2], [-7.6, 12, 1, 2]], words: [-7.6, 12] },
  { left: -7, right: 7, back: 10, pond: [-1.8, 6, 3.3, 2.3], spans: [], pavilion: null, things: [[-5.9, 8, 1.2, 3], [4, 8.2, 1, 2]], words: [4, 8.2] },
];
/** < 0 in the pool (the shader has the same line: moon.ts) */
export const pool = (x: number, z: number, g: Yard): number => Math.hypot((x - g.pond[0]) / g.pond[2], (z - g.pond[1]) / g.pond[3]) - 1 + 0.07 * Math.sin(x * 1.3 + 0.6) + 0.06 * Math.sin(z * 1.7 + x * 0.5);
export const onBridge = (x: number, z: number, g: Yard, more = 0): boolean => g.spans.some(([a, b, c, d]) => x > a - more && x < b + more && z > c - more && z < d + more);
