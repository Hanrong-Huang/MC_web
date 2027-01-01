// How rattan is woven: the colours of it, for the armour on a body, in the bag
// and in the hand. (Needs nothing: the title screen may read it.)

/** warm straw, from a strand's lit side to the gap under it */
export const STRAW = ['#dcb978', '#c7a163', '#b0894e', '#8a6638', '#573c1f'];
/** One texel of the weave: thin strands over and under each other, and every sixth row a darker one that binds them. */
export function weaveAt(x: number, y: number): string {
  if (((y % 6) + 6) % 6 === 5) return STRAW[x % 3 ? 3 : 2];
  const over = ((x >> 1) + y) & 1;
  return STRAW[over ? (x & 1 ? 1 : 0) : x & 1 ? 2 : 1];
}
/** ... and of the rope round an edge: two strands twisted. */
export const ropeAt = (x: number, y: number): string => STRAW[[2, 3, 4, 3][((x + y) % 4 + 4) % 4]];
