// Which side of the ray a blow meets. Where it comes from decides, never which way
// the weight of whoever strikes it goes: that turns over at once, the body is still
// on its way.

interface At { x: number; y: number; z: number }
/** Is (x, y, z) on the side of a body at `c` that `n` (its belly) looks to? Level with its middle counts as yes. */
export const bellySide = (n: At, c: At, x: number, y: number, z: number): boolean => (x - c.x) * n.x + (y - c.y) * n.y + (z - c.z) * n.z > -0.3;
