// Blocks of the painted scroll (760-819). No imports: the workers and
// Blocks.ts read this.

export const K = {
  /** blue-green mountain rock, earth with moss on it, cut stone, the dragon's ink stone */
  ROCK: 760, EARTH: 761, STONE: 762, SLATE: 763,
  PLANK: 764, POST: 765, LACQUER: 766, TILE: 767, JADE: 768,
  /** burns when ink reaches it */
  PAPER: 769,
  LANTERN: 770, CLOUD: 771, VINE: 772, BAMBOO: 773, PINE: 774, BLOSSOM: 775,
  /** the bare sheet beyond the scroll's left end */
  SHEET: 800,
  /** ink laid on so thick that it stands: drawn out of it, only its lines are left */
  INK: 801,
  /** on the back of the painting: a drawing in chalk, as solid as it looks */
  CHALK: 802,
} as const;
