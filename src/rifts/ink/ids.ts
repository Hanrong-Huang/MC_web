// Blocks of the painted scroll (760-819). No imports: the workers and
// Blocks.ts read this.

export const K = {
  /** blue-green mountain rock, earth with moss on it, cut stone, the dragon's ink stone */
  ROCK: 760, EARTH: 761, STONE: 762, SLATE: 763,
  PLANK: 764, POST: 765, LACQUER: 766, TILE: 767, JADE: 768,
  /** burns when ink reaches it */
  PAPER: 769,
  LANTERN: 770, CLOUD: 771, VINE: 772, BAMBOO: 773, PINE: 774, BLOSSOM: 775,
  /** a village wall, waiting to be painted; and grass by the brushful */
  PLASTER: 776,
  /** the bare sheet beyond the scroll's left end */
  SHEET: 778,
  /** ink laid on so thick that it stands: drawn out of it, only its lines are left */
  INK: 779,
  /** on the back of the painting: a drawing in chalk, as solid as it looks */
  CHALK: 805,
} as const;

/** The five colours a brush lays on what stands in the scroll: 780 + stuff * 5 + colour. */
export const PIGMENTS = ['azurite', 'malachite', 'ochre', 'cinnabar', 'gamboge'] as const;
export const STUFFS = ['plaster', 'stone', 'timber', 'tile', 'earth'] as const;
export const WASH = 780;
export const washed = (stuff: number, colour: number): number => WASH + stuff * 5 + colour;
/** what a painted block is made of and which colour it has, or null */
export function washOf(id: number): { stuff: number; colour: number } | null { const i = id - WASH; return i >= 0 && i < 25 ? { stuff: Math.floor(i / 5), colour: i % 5 } : null; }
