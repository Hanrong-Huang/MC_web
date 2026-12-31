// Blocks of the unfinished world (950-989). No imports: the workers and
// Blocks.ts read this.

export const PB = {
  /** a building block nobody has painted yet */
  BLANK: 950,
  /** and the painted ones: the child has one box of them (giant/toys.ts) */
  RED: 880, YELLOW: 881, GREEN: 882, BLUE: 883, PLUM: 884,
  /** squared paper, and the ink road that lifts off it */
  PAPER: 956, ROAD: 957,
  /** the table top */
  TABLE: 958,
  ROOF: 959,
  /** a window with somebody home */
  WINDOW: 960,
  /** only drawn: edges in pencil, nothing between them */
  LINES: 961,
  PENCIL: 962, RUBBER: 963,
  /** green felt */
  FELT: 964,
  /** the block that was missing */
  LAST: 965,
  /** half a step of the ink road */
  ROAD_SLAB: 966,
} as const;
