// Data tables for the creatures added beside the original cast: names, stats,
// diets, loot, who can be caught, and where each one lives. Pure data with no
// imports, because Blocks.ts (and through it the server) reads the capture
// list, labels and item definitions from here.

import { TIDE_GLOW, TIDE_KINDS, TIDE_LABELS, TIDE_LOOT, TIDE_STATS } from '../nether/kinds';

export const NEW_KINDS = [
  'cod', 'salmon', 'tropical_fish', 'squid', 'glow_squid', 'dolphin', 'turtle', 'jellyfish',
  'fox', 'deer', 'panda', 'goat', 'polar_bear', 'penguin', 'duck', 'frog', 'hedgehog', 'red_panda',
  'parrot', 'bee', 'capybara', 'camel', 'shroomling',
  'drowned', 'husk', 'stray', 'slime', 'cave_spider', 'gloomlure', 'stone_guardian',
  'eaves_ray', 'ink_carp', 'cog_owl', 'fluffling', 'blocklet', // pets only (src/engine/pets); their coat is their form
  'whale_calf', // wild in the lava at high tide, too
  ...TIDE_KINDS,
] as const;
export type NewKind = typeof NEW_KINDS[number];

/** Hostile newcomers, and the thieving fox, that a catcher orb can hold (the rest are befriended instead). */
export const NEW_CAPTURABLE: NewKind[] = ['drowned', 'husk', 'stray', 'slime', 'cave_spider', 'gloomlure', 'ash_fox', 'lampwick', 'shellcrab', 'hornstove', 'forge_guard', 'whale_calf'];

/** What the touch button beside the crosshair offers to do with a mob (EntityManager.interactLabel). */
export const INTERACTIONS = ['Ride', 'Feed', 'Follow', 'Stay', 'Milk', 'Barter', 'Saddle##do', 'Shear', 'Tame', 'Stand', 'Sit', 'Equip', 'Trade', 'Collect', 'Blast', 'Open Bag', 'Listen', 'Cook', 'Pat'] as const;
export type Interaction = typeof INTERACTIONS[number];

export const MOB_LABELS: Record<string, string> = {
  pig: 'Pig', cow: 'Cow', sheep: 'Sheep', chicken: 'Chicken', rabbit: 'Rabbit', wolf: 'Wolf', cat: 'Cat', horse: 'Horse',
  villager: 'Villager', bat: 'Bat',
  cod: 'Cod', salmon: 'Salmon', tropical_fish: 'Tropical Fish', squid: 'Squid', glow_squid: 'Glow Squid', dolphin: 'Dolphin',
  turtle: 'Sea Turtle', jellyfish: 'Jellyfish', fox: 'Fox', deer: 'Deer', panda: 'Panda', goat: 'Mountain Goat',
  polar_bear: 'Polar Bear', penguin: 'Penguin', duck: 'Duck', frog: 'Frog', hedgehog: 'Hedgehog', red_panda: 'Red Panda',
  parrot: 'Parrot', bee: 'Bee', capybara: 'Capybara', camel: 'Camel', shroomling: 'Shroomling',
  drowned: 'Drowned', husk: 'Husk', stray: 'Stray', slime: 'Taisui', cave_spider: 'Cave Spider', gloomlure: 'Gloomlure',
  stone_guardian: 'Stone Guardian', eaves_ray: 'Eaves Ray', ink_carp: 'Ink Carp', cog_owl: 'Cog Owl', fluffling: 'Fluffling', blocklet: 'Blocklet', whale_calf: 'Bone Whale Calf',
  ...TIDE_LABELS,
};

/** Capture-orb glow colours for the newcomers. */
export const NEW_ORB_GLOW: Record<string, number> = {
  drowned: 0x7ff0f0, husk: 0xf0d890, stray: 0xa8e4ff, slime: 0xe0503a, cave_spider: 0x4fd8d0, gloomlure: 0xffd070, eaves_ray: 0xffc76a,
  ink_carp: 0x9fb4c8, cog_owl: 0xffd884, fluffling: 0xd9c4e6, blocklet: 0xffd06a, whale_calf: 0xffb870,
  ...TIDE_GLOW,
};

/** Item definitions (ids 600-649 are this module's). */
export const MOB_ITEMS = [
  { id: 640, name: 'oak_boat', label: 'Oak Boat', sprite: 'oak_boat', stack: 1 },
];
export const OAK_BOAT = 640;

export interface NewStats { box: { w: number; h: number }; hp: number; speed: number; hostile: boolean }
export const NEW_STATS: Record<NewKind, NewStats> = {
  cod: { box: { w: 0.4, h: 0.3 }, hp: 3, speed: 1.3, hostile: false },
  salmon: { box: { w: 0.5, h: 0.4 }, hp: 3, speed: 1.6, hostile: false },
  tropical_fish: { box: { w: 0.4, h: 0.4 }, hp: 3, speed: 1.1, hostile: false },
  squid: { box: { w: 0.7, h: 0.8 }, hp: 10, speed: 1.1, hostile: false },
  glow_squid: { box: { w: 0.7, h: 0.8 }, hp: 10, speed: 1.0, hostile: false },
  dolphin: { box: { w: 0.8, h: 0.65 }, hp: 14, speed: 3.6, hostile: false },
  turtle: { box: { w: 0.95, h: 0.5 }, hp: 24, speed: 0.8, hostile: false },
  jellyfish: { box: { w: 0.6, h: 0.7 }, hp: 5, speed: 0.45, hostile: false },
  fox: { box: { w: 0.6, h: 0.7 }, hp: 10, speed: 1.7, hostile: false },
  deer: { box: { w: 0.75, h: 1.6 }, hp: 12, speed: 1.6, hostile: false },
  panda: { box: { w: 1.15, h: 1.25 }, hp: 20, speed: 0.85, hostile: false },
  goat: { box: { w: 0.8, h: 1.3 }, hp: 10, speed: 1.4, hostile: false },
  polar_bear: { box: { w: 1.15, h: 1.4 }, hp: 30, speed: 1.25, hostile: false },
  penguin: { box: { w: 0.5, h: 1.0 }, hp: 8, speed: 0.75, hostile: false },
  duck: { box: { w: 0.45, h: 0.7 }, hp: 5, speed: 0.95, hostile: false },
  frog: { box: { w: 0.5, h: 0.45 }, hp: 6, speed: 1.9, hostile: false },
  hedgehog: { box: { w: 0.4, h: 0.4 }, hp: 6, speed: 0.75, hostile: false },
  red_panda: { box: { w: 0.55, h: 0.65 }, hp: 10, speed: 1.2, hostile: false },
  parrot: { box: { w: 0.4, h: 0.75 }, hp: 6, speed: 2.6, hostile: false },
  bee: { box: { w: 0.45, h: 0.45 }, hp: 8, speed: 1.8, hostile: false },
  capybara: { box: { w: 0.85, h: 0.95 }, hp: 14, speed: 0.95, hostile: false },
  camel: { box: { w: 1.1, h: 2.3 }, hp: 32, speed: 1.5, hostile: false },
  shroomling: { box: { w: 0.6, h: 0.85 }, hp: 8, speed: 0.9, hostile: false },
  drowned: { box: { w: 0.6, h: 1.95 }, hp: 20, speed: 2.0, hostile: true },
  husk: { box: { w: 0.6, h: 1.95 }, hp: 22, speed: 2.1, hostile: true },
  stray: { box: { w: 0.6, h: 1.95 }, hp: 20, speed: 2.3, hostile: true },
  slime: { box: { w: 1.0, h: 1.0 }, hp: 8, speed: 1.9, hostile: true },
  cave_spider: { box: { w: 0.75, h: 0.5 }, hp: 12, speed: 3.0, hostile: true },
  gloomlure: { box: { w: 0.7, h: 2.4 }, hp: 28, speed: 2.7, hostile: true },
  stone_guardian: { box: { w: 1.3, h: 2.5 }, hp: 80, speed: 1.1, hostile: false },
  eaves_ray: { box: { w: 0.7, h: 0.35 }, hp: 20, speed: 4, hostile: false },
  ink_carp: { box: { w: 0.5, h: 0.5 }, hp: 20, speed: 4, hostile: false },
  cog_owl: { box: { w: 0.5, h: 0.85 }, hp: 20, speed: 4, hostile: false },
  fluffling: { box: { w: 0.55, h: 0.55 }, hp: 20, speed: 3, hostile: false },
  blocklet: { box: { w: 0.5, h: 0.55 }, hp: 20, speed: 3, hostile: false },
  whale_calf: { box: { w: 0.85, h: 0.65 }, hp: 24, speed: 3, hostile: false },
  ...TIDE_STATS,
};

/** Contact hit [damage, reach, cooldown]. */
export const NEW_MELEE: Partial<Record<NewKind, [number, number, number]>> = {
  drowned: [3, 1.2, 1], husk: [3, 1.1, 1], cave_spider: [2, 1.2, 1], gloomlure: [5, 1.7, 1.2],
};

/** Breeding / taming food and what tempts them, as registry names. */
export const NEW_DIET: Partial<Record<NewKind, string[]>> = {
  turtle: ['seagrass', 'kelp', 'beetroot'], fox: ['chicken', 'rabbit', 'sweet_berries', 'cooked_chicken', 'apple'],
  deer: ['apple', 'wheat', 'beetroot'], panda: ['bamboo', 'sugar_cane', 'apple'], goat: ['wheat', 'beetroot'],
  polar_bear: ['cod', 'cooked_cod', 'raw_salmon'], penguin: ['cod', 'raw_salmon', 'tropical_fish'], duck: ['wheat_seeds', 'bread', 'beetroot_seeds'],
  frog: ['slime_ball', 'melon_seeds'], hedgehog: ['apple', 'brown_mushroom', 'red_mushroom'], red_panda: ['bamboo', 'apple', 'sugar_cane'],
  parrot: ['wheat_seeds', 'melon_seeds', 'pumpkin_seeds', 'beetroot_seeds'], bee: ['dandelion', 'poppy', 'cornflower', 'allium', 'oxeye_daisy'],
  capybara: ['melon_slice', 'apple', 'carrot'], camel: ['cactus', 'wheat', 'carrot'], shroomling: ['brown_mushroom', 'red_mushroom', 'bone_meal'],
  dolphin: ['cod', 'raw_salmon'],
};
/** Fed, these become companions: they follow, sit on command and are saved with you. */
export const COMPANIONS = new Set<string>(['fox', 'red_panda', 'parrot', 'hedgehog', 'shroomling', 'penguin', 'panda']);
/** chance that one feed befriends it */
export const TAME_CHANCE: Record<string, number> = { fox: 0.34, red_panda: 0.4, parrot: 0.4, hedgehog: 0.5, shroomling: 0.5, penguin: 0.34, panda: 0.25 };
/** Companions that bite back at monsters. */
export const COMPANION_FIGHTS = new Set<string>(['fox', 'panda']);
/** No breeding (they have other ways of multiplying, or none). */
export const NO_BREED = new Set<string>(['dolphin']);

/** [registry name, fallback registry name, min, max, chance?] */
export type Loot = [string, string | null, number, number, number?];
export const NEW_LOOT: Partial<Record<NewKind, Loot[]>> = {
  cod: [['cod', null, 1, 1], ['bone_meal', null, 0, 1, 0.2]], salmon: [['raw_salmon', 'cod', 1, 1]], tropical_fish: [['tropical_fish', 'cod', 1, 1]],
  squid: [['ink_sac', 'black_dye', 1, 3]], glow_squid: [['glow_ink_sac', 'cyan_dye', 1, 3]], dolphin: [['cod', null, 0, 1]],
  turtle: [['turtle_scute', 'leather', 0, 1]], jellyfish: [['slime_ball', 'string', 0, 1]],
  fox: [['leather', null, 0, 1]], deer: [['venison', 'mutton', 1, 2], ['leather', null, 0, 2]], panda: [['bamboo', 'stick', 0, 2]],
  goat: [['mutton', null, 1, 2], ['goat_horn', 'bone', 0, 1, 0.4]], polar_bear: [['cod', null, 0, 2], ['raw_salmon', 'cod', 0, 1]],
  penguin: [['feather', null, 0, 2]], duck: [['raw_duck', 'chicken', 1, 1], ['feather', null, 0, 2]], frog: [['slime_ball', 'string', 0, 1, 0.5]],
  parrot: [['feather', null, 1, 2]], bee: [['honeycomb', 'sugar', 0, 1, 0.5]], camel: [['leather', null, 0, 2]],
  capybara: [['leather', null, 0, 1]], shroomling: [['red_mushroom', null, 0, 2], ['brown_mushroom', null, 0, 1]],
  drowned: [['rotten_flesh', null, 0, 2], ['gold_nugget', null, 0, 1, 0.3]], husk: [['rotten_flesh', null, 0, 2], ['bone', null, 0, 1, 0.3]],
  stray: [['arrow', null, 0, 2], ['bone', null, 0, 2], ['snowball', null, 0, 2]], cave_spider: [['string', null, 0, 2]],
  gloomlure: [['glow_ink_sac', 'quartz', 1, 2], ['amethyst', null, 0, 1, 0.5]], stone_guardian: [['iron_ingot', null, 2, 4], ['poppy', null, 0, 2]],
  ...TIDE_LOOT,
};

// --- coats ---------------------------------------------------------------------------

const COATS: Partial<Record<NewKind, number>> = {
  cod: 3, tropical_fish: 8, squid: 2, dolphin: 2, turtle: 2, jellyfish: 3, goat: 3, penguin: 2, duck: 3, frog: 3, hedgehog: 2, parrot: 5, capybara: 2, shroomling: 3,
};
/** A random coat for a newcomer, or null for the original cast. */
export function rollNewVariant(kind: string): number | null {
  if (!(kind in NEW_STATS)) return null;
  const r = Math.random();
  switch (kind as NewKind) {
    case 'salmon': return r < 0.6 ? 0 : 1;
    case 'fox': return r < 0.85 ? 0 : 2;                            // white foxes only in the snow
    case 'deer': return (Math.floor(Math.random() * 3) << 1) | (Math.random() < 0.4 ? 1 : 0);
    case 'slime': return r < 0.35 ? 0 : r < 0.75 ? 1 : 2;
    case 'capybara': return r < 0.3 ? 1 : 0;                        // some wear an orange
    default: return Math.floor(r * (COATS[kind as NewKind] ?? 1));
  }
}
/** The coat that suits where it was born, or null for a free pick. */
export function biomeCoat(kind: string, label: string, temp: number): number | null {
  const snowy = isSnowy(label);
  switch (kind) {
    case 'fox': return snowy ? 1 : null;
    case 'frog': return temp > 0.62 ? 1 : label === 'jungle' || label === 'lotus_marsh' ? 2 : 0;
    case 'salmon': return label === 'river' ? 0 : null;
    case 'turtle': return temp > 0.7 ? 1 : 0;
    case 'goat': return snowy ? 0 : null;
    case 'hedgehog': return label === 'desert' || label === 'savanna' || label === 'badlands' ? 1 : 0;
    case 'shroomling': return label === 'mushroom_island' ? null : Math.random() < 0.5 ? 0 : 1;
    default: return null;
  }
}

// --- where they live --------------------------------------------------------------------

export const isSnowy = (l: string): boolean => l === 'snow' || l === 'ice_spikes' || l === 'snowy_taiga';
/** [kind, weight, min group, max group] */
export type Herd = [NewKind, number, number, number];
/** Daytime (and dusk) land animals by biome label. */
export const LAND_TABLE: Record<string, Herd[]> = {
  plains: [['deer', 2, 2, 3], ['bee', 2, 1, 2], ['hedgehog', 1, 1, 1], ['fox', 1, 1, 1]],
  meadow: [['bee', 4, 2, 3], ['deer', 3, 2, 4], ['goat', 1, 1, 2], ['hedgehog', 1, 1, 1]],
  flower_forest: [['bee', 5, 2, 4], ['deer', 3, 2, 3], ['hedgehog', 2, 1, 2]],
  lavender_fields: [['bee', 6, 2, 4], ['hedgehog', 2, 1, 2], ['deer', 1, 1, 2]],
  forest: [['deer', 5, 2, 4], ['fox', 3, 1, 2], ['hedgehog', 3, 1, 2]],
  birch_forest: [['deer', 5, 2, 4], ['fox', 2, 1, 2], ['hedgehog', 2, 1, 1], ['bee', 2, 1, 2]],
  autumn_forest: [['deer', 5, 2, 4], ['fox', 4, 1, 2], ['hedgehog', 4, 1, 2], ['red_panda', 2, 1, 2]],
  cherry_grove: [['bee', 4, 2, 3], ['deer', 3, 2, 3], ['red_panda', 3, 1, 2], ['parrot', 1, 1, 2]],
  dark_forest: [['shroomling', 3, 1, 3], ['deer', 2, 1, 2], ['fox', 2, 1, 1], ['hedgehog', 2, 1, 1]],
  mushroom_island: [['shroomling', 10, 2, 4]],
  taiga: [['fox', 4, 1, 2], ['deer', 3, 1, 3], ['red_panda', 1, 1, 1]],
  old_growth_taiga: [['fox', 4, 1, 2], ['deer', 3, 1, 3], ['red_panda', 3, 1, 2]],
  snowy_taiga: [['fox', 5, 1, 2], ['deer', 2, 1, 2], ['polar_bear', 1, 1, 1]],
  snow: [['polar_bear', 2, 1, 2], ['fox', 2, 1, 1], ['penguin', 3, 3, 6]],
  ice_spikes: [['penguin', 5, 3, 7], ['polar_bear', 2, 1, 2]],
  mountains: [['goat', 6, 2, 4]],
  karst: [['goat', 3, 1, 3], ['parrot', 3, 1, 3], ['panda', 1, 1, 1], ['red_panda', 2, 1, 2]],
  bamboo_grove: [['panda', 5, 1, 2], ['red_panda', 3, 1, 2], ['parrot', 2, 1, 2]],
  jungle: [['parrot', 6, 1, 3], ['frog', 2, 1, 2], ['panda', 1, 1, 2]],
  swamp: [['frog', 6, 2, 4], ['duck', 3, 2, 3]],
  lotus_marsh: [['frog', 5, 2, 4], ['duck', 5, 2, 4]],
  hot_springs: [['capybara', 6, 2, 4], ['red_panda', 1, 1, 1]],
  savanna: [['camel', 1, 1, 2], ['hedgehog', 1, 1, 1], ['parrot', 1, 1, 2]],
  desert: [['camel', 4, 1, 3], ['hedgehog', 1, 1, 1]],
  badlands: [['camel', 2, 1, 2], ['goat', 1, 1, 2]],
  volcano: [], impact_crater: [], sinkhole: [['bee', 1, 1, 2], ['parrot', 1, 1, 2]],
};
/** What swims where. Picked by label, water depth and warmth. */
export function waterHerds(label: string, depth: number, temp: number, dark: boolean): Herd[] {
  if (label === 'coral_reef') return [['tropical_fish', 12, 4, 8], ['turtle', 2, 1, 2], ['dolphin', 1, 1, 3], ['jellyfish', 1, 1, 3]];
  if (label === 'kelp_forest') return [['cod', 6, 4, 7], ['salmon', 3, 3, 5], ['tropical_fish', 3, 3, 5], ['squid', 2, 1, 3], ['turtle', 1, 1, 1], ['jellyfish', 2, 1, 3]];
  if (label === 'ocean' || label === 'deep_ocean') {
    const deep = label === 'deep_ocean' || depth > 14;
    const h: Herd[] = [['squid', deep ? 4 : 2, 1, 3], ['dolphin', 2, 2, 3], ['jellyfish', 2, 2, 4]];
    if (temp > 0.55) h.push(['tropical_fish', 8, 4, 8], ['turtle', 2, 1, 2]); else h.push(['cod', 7, 4, 7], ['salmon', temp < 0.35 ? 6 : 3, 3, 5]);
    if (deep) h.push(['glow_squid', dark ? 4 : 2, 1, 2]);
    return h;
  }
  if (label === 'hot_springs') return [];
  if (depth < 2) return depth >= 1 ? [['duck', 2, 1, 3]] : [];
  return [['salmon', 5, 2, 4], ['cod', 3, 2, 4], ['duck', 2, 2, 3], ['squid', depth > 4 ? 1 : 0, 1, 1]];
}

/** Which kinds count toward which population cap. */
export const WATER_KINDS = new Set<string>(['cod', 'salmon', 'tropical_fish', 'squid', 'glow_squid', 'dolphin', 'turtle', 'jellyfish']);
export const SCHOOL_KINDS = new Set<string>(['cod', 'salmon', 'tropical_fish']);
export const AIR_KINDS = new Set<string>(['parrot', 'bee']);
/** Kinds that stroll into water on purpose. */
export const WADERS = new Set<string>(['duck', 'penguin', 'frog', 'capybara', 'turtle', 'polar_bear', 'drowned']);
/** Kinds that move in leaps. */
export const HOPPERS = new Set<string>(['rabbit', 'frog', 'slime']);
/** Awake at night, asleep by day (the rest sleep at night). */
export const NOCTURNAL = new Set<string>(['fox', 'hedgehog', 'red_panda', 'frog']);
/** Animals that lie down to sleep. */
export const SLEEPERS = new Set<string>(['pig', 'cow', 'sheep', 'wolf', 'cat', 'horse', 'fox', 'deer', 'panda', 'goat', 'polar_bear', 'duck', 'hedgehog', 'red_panda', 'capybara', 'camel', 'shroomling', 'rabbit']);
export const HERDERS = new Set<string>(['deer', 'goat', 'penguin', 'duck', 'capybara', 'camel', 'shroomling', 'red_panda', 'panda', 'polar_bear', 'frog']);
