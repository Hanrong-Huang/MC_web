// The tide lands (the Nether of version-3 worlds): block and item ids, and the
// heights of the tide. No imports: the workers and Blocks.ts read this.

export const N = {
  /** the lava sea's own cells: lava while the tide stands over them, air when it
   *  is out. World.getBlock says which; nothing else needs to know (see tide.ts) */
  TIDE: 700,
  /** marks the high-water line; build above it */
  SHORE_STONE: 701,
  CINDERSTONE: 702,
  /** five notes, low to high */
  GLASS_0: 703, GLASS_1: 704, GLASS_2: 705, GLASS_3: 706, GLASS_4: 707,
  TIDE_GLASS_ORE: 708,
  HEARTHWOOD: 709,
  HEARTH_CROWN: 710,
  /** a mouth in the ground: its breath lifts you */
  HEARTH_VENT: 711,
  GLOWMOSS: 712,
  /** a thin skin on lava: run over it, don't stop */
  CRUST: 713,
  GIANT_BONE: 714,
  GLASS_SAND: 715,
  GLOWCAP: 716,
  /** lava running upwards */
  UPFLOW: 717,
  ASH_SOIL: 718,
  FORGE_BRICK: 719,
  EMBERGRASS: 720,
  TIDE_GLASS_BLOCK: 721,
  HEARTH_SOIL: 722,
  /** columns of black rock at the cliffs */
  COLUMN_ROCK: 723,
  /** struck by a charging Hornstove, a pillar shows what is inside */
  GLASS_CRACKED: 724,
  CINDER_QUARTZ: 725, CINDER_GOLD: 726,
  /** the Bellows Wood (bellows.ts): the skin of a sac and its ribs, the ringed wood
   *  that carries them; and what they turn into while the wood is ill */
  SAC: 727, SAC_RIB: 728, BREATHWOOD: 729,
  SAC_DRY: 730, DRY_WOOD: 731, DRY_SOIL: 732, DRY_GRASS: 733, SOOT: 734,
  /** a vessel of the Updraught (updraught.ts), and one that nothing runs in */
  VEIN: 735, VEIN_COLD: 736,
  /** the Listening Flats (listening.ts): a floor that every step runs out over in rings,
   *  the coiled shell, its ribs and the line of light that winds into it; and all of it dull */
  EAR: 737, EAR_DULL: 738, SHELL: 739,
  SHELL_RIB: 745, EAR_LINE: 746, SHELL_DULL: 747, EAR_LINE_DULL: 748,
  /** singing glass that has gone dumb, and a piece that only waits for a knock */
  GLASS_DUMB: 749, GLASS_HUSHED: 750,
  /** where the dull floor has split */
  EAR_CRACKED: 751,
  /** the Keepsake Beds (keepsake.ts): three kinds of layer, the same grown dull, a print in
   *  the wall alight and out, and the slabs that have come loose */
  BED_UMBER: 752, BED_AMBER: 753, BED_PALE: 754, BED_UMBER_DULL: 755, BED_AMBER_DULL: 756, BED_PALE_DULL: 757,
  PRINT: 758, PRINT_DULL: 759, LOOSE: 1000,
  /** the Seedbed (cradle.ts): dried moss, and where it has split; the wall of the hollow; the
   *  egg, what lies in it, and the cords that feed it; the seeds, where they go, and what comes up */
  MOSS_DRY: 1001, MOSS_SPLIT: 1002, WOMB: 1003, WOMB_DULL: 1004, EGG: 1005, EGG_DULL: 1006, UNBORN: 1007,
  CORD: 1008, CORD_DULL: 1009, POD: 1010, POD_DRY: 1011, FURROW: 1012, FERN: 1013,
  SEED: 1014, SPROUT_1: 1015, SPROUT_2: 1016, SPROUT_3: 1017, WOMB_RIB: 1018, WOMB_RIB_DULL: 1019,
  /** the last of the fire, and the same covered for the night (home.ts) */
  LAST_FIRE: 1020, BANKED: 1021,
  /** what lights a stone hearth (NetherPortal.ts) */
  KINDLING: 649,

  TIDE_GLASS: 740,
  TIDE_CLOCK: 741,
  GLASS_BOW: 742,
  MOLTEN_CLOAK: 743,
  MOLTEN_SCALE: 744,
} as const;

/** steps of the note block for the five glasses */
export const PITCH = [0, 3, 7, 10, 12];

/** The highest cell the sea fills at low and at high tide. */
export const LOW_Y = 28, HIGH_Y = 40;
/** Where the surface is drawn then. */
export const LOW_LEVEL = LOW_Y + 0.9, HIGH_LEVEL = HIGH_Y + 0.9;
/** The first height that stays dry (the shore stones lie just under it). */
export const DRY_Y = HIGH_Y + 1;

export type Place = 'glass' | 'hearth' | 'glowmoss' | 'bone' | 'upflow';
export const PLACES: readonly Place[] = ['glass', 'hearth', 'glowmoss', 'bone', 'upflow'];
export const PLACE_NAMES: Record<Place, string> = {
  glass: 'Listening Flats', hearth: 'Bellows Wood', glowmoss: 'The Seedbed', bone: 'Keepsake Beds', upflow: 'The Updraught',
};

/** how much taller than wide a sac of the Bellows Wood is, well and slack */
export const TALL = 1.4, SLACK = 1.75;
