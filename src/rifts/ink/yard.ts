// The garden behind a moon gate: where things stand in it (for the map, which
// is built in the workers, and for the drawing of it). x and z count from the
// middle of the gate, z away from the road.

export const YARD = { left: -11, right: 9, back: 14 } as const;
/** < 0 in the pool (the shader has the same line: moon.ts) */
export const pool = (x: number, z: number): number => Math.hypot((x + 2.6) / 5.6, (z - 7.3) / 3.5) - 1 + 0.07 * Math.sin(x * 1.3 + 0.6) + 0.06 * Math.sin(z * 1.7 + x * 0.5);
/** the bridge: three pieces, each at a right angle to the last */
export const SPANS = [[-1.1, 0.9, 3.1, 6.3], [-5.1, 0.9, 6.3, 8.1], [-5.1, -3.1, 8.1, 11.6]] as const;
export const onBridge = (x: number, z: number, more = 0): boolean => SPANS.some(([a, b, c, d]) => x > a - more && x < b + more && z > c - more && z < d + more);
export const PAVILION = { x: 5.6, z: 9.4, r: 2.3 } as const;
/** things you can't walk through: x, z, how wide, how high */
export const THINGS: [number, number, number, number][] = [[8.2, 12.9, 1.2, 3], [-9, 4.2, 1, 2], [-7.6, 12, 1, 2]];
