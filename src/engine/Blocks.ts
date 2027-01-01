// Block + item registry: the single source of truth for every id in the game.

import { MOB_ITEMS, MOB_LABELS, NEW_CAPTURABLE } from './mobs/kinds';
import { PET_BED, PET_ITEMS } from './pets/items';
import { FOLK_ITEMS, FOLK_THINGS } from '../rifts/folk/items';
import { bedShape, defineBed } from './pets/bed';
import { defineClock } from '../rifts/clock/blocks';
import { defineNether } from './nether/blocks';
import { defineGiant } from '../rifts/giant/blocks';
import { defineToys } from '../rifts/giant/toys';
import { defineDrift } from '../rifts/city/tiles';
import { defineInk } from '../rifts/ink/blocks';
import { defineEchoes } from '../echoes/blocks';
import { echoBoxes } from '../echoes/shapes';
import { definePatch } from '../rifts/patch/blocks';

export enum B {
  AIR = 0,
  GRASS = 1,
  DIRT = 2,
  STONE = 3,
  COBBLE = 4,
  SAND = 5,
  LOG = 6,
  PLANKS = 7,
  LEAVES = 8,
  GLASS = 9,
  WATER = 10,
  TABLE = 11,
  FURNACE = 12,
  FURNACE_LIT = 13,
  SNOW_GRASS = 14,
  BEDROCK = 15,
  COAL_ORE = 16,
  IRON_ORE = 17,
  GOLD_ORE = 18,
  DIAMOND_ORE = 19,
  GRAVEL = 20,
  SANDSTONE = 21,
  STONE_BRICKS = 22,
  WOOL = 23,
  IRON_BLOCK = 24,
  GOLD_BLOCK = 25,
  DIAMOND_BLOCK = 26,
  TNT = 27,
  BED = 28,
  TORCH = 29,
  CHEST = 30,
  BIRCH_LOG = 31,
  SPRUCE_LOG = 32,
  BIRCH_LEAVES = 33,
  SPRUCE_LEAVES = 34,
  POPPY = 35,
  DANDELION = 36,
  TALL_GRASS = 37,
  CACTUS = 38,
  SUGAR_CANE = 39,
  /** generated chest that rolls loot the first time it is opened */
  CHEST_LOOT = 40,
  FARMLAND = 41,
  WHEAT_0 = 42,
  WHEAT_1 = 43,
  WHEAT_2 = 44,
  SAPLING = 45,
  /** closed wooden door (lower half) */
  DOOR_LOWER = 46,
  /** closed wooden door (upper half) */
  DOOR_UPPER = 47,
  LADDER = 48,
  TRAPDOOR = 49,
  CARROT_0 = 51,
  CARROT_1 = 52,
  CARROT_2 = 53,
  POTATO_0 = 54,
  POTATO_1 = 55,
  POTATO_2 = 56,
  BEETROOT_0 = 57,
  BEETROOT_1 = 58,
  BEETROOT_2 = 59,
  LAVA = 60,
  OBSIDIAN = 62,
  PORTAL = 63,
  NETHERRACK = 64,
  GLOWSTONE = 65,
  SOUL_SAND = 66,
  QUARTZ_ORE = 67,
  REDSTONE_WIRE = 68,
  REDSTONE_LAMP = 69,
  REDSTONE_LAMP_LIT = 70,
  LEVER = 71,
  WOODEN_BUTTON = 72,
  STONE_BUTTON = 73,
  PISTON = 74,
  STICKY_PISTON = 75,
  PRESSURE_PLATE = 76,
  PISTON_HEAD = 77,
  MAGMA = 78,
  NETHER_BRICKS = 79,
  JUNGLE_LOG = 80,
  JUNGLE_LEAVES = 81,
  /** head half of a 2-block bed (foot half is B.BED) */
  BED_HEAD = 82,
  AMETHYST_ORE = 83,
  /** open flame from flint & steel / lightning; spreads over flammable blocks */
  FIRE = 99,
  BOOKSHELF = 98,
  /** cushions falls (80% less damage) */
  HAY_BALE = 97,
  COAL_BLOCK = 96,
  QUARTZ_BLOCK = 95,
  SMOOTH_STONE = 94,
  // --- building + decoration pass (ids 61, 84-93, 200+) ---
  /** carved pumpkin with a candle: a glowing block with a face (meta = facing) */
  JACK_O_LANTERN = 61,
  BRICKS = 84,
  CLAY = 85,
  MOSSY_COBBLE = 86,
  MOSSY_STONE_BRICKS = 87,
  CRACKED_STONE_BRICKS = 88,
  SNOW_BLOCK = 89,
  /** slippery; melts back to water when broken */
  ICE = 90,
  PACKED_ICE = 91,
  TERRACOTTA = 92,
  PUMPKIN = 93,
  MELON = 200,
  /** stems sprout a fruit on a free neighbouring cell once mature */
  PUMPKIN_STEM = 201,
  MELON_STEM = 202,
  RED_WOOL = 203,
  ORANGE_WOOL = 204,
  YELLOW_WOOL = 205,
  LIME_WOOL = 206,
  CYAN_WOOL = 207,
  BLUE_WOOL = 208,
  PURPLE_WOOL = 209,
  BLACK_WOOL = 210,
  CORNFLOWER = 211,
  ALLIUM = 212,
  OXEYE_DAISY = 213,
  BROWN_MUSHROOM = 214,
  RED_MUSHROOM = 215,
  /** hanging (meta 1) or standing iron lantern; a light source */
  LANTERN = 216,
  GLASS_PANE = 217,
  OAK_FENCE = 218,
  /** open/facing live in world.doorStates, like trapdoors */
  FENCE_GATE = 219,
  COBBLE_SLAB = 220,
  STONE_SLAB = 221,
  OAK_SLAB = 222,
  STONE_BRICK_SLAB = 223,
  BRICK_SLAB = 224,
  SANDSTONE_SLAB = 225,
  OAK_STAIRS = 226,
  COBBLE_STAIRS = 227,
  STONE_BRICK_STAIRS = 228,
  BRICK_STAIRS = 229,
  /** right-click with a worn tool: repair it with its material for a level */
  ANVIL = 230,
  /** right-click with a tool/armor/bow: spend levels + amethyst to enchant */
  ENCHANTING_TABLE = 231,
  /** a wooden storage cask (chest inventory) */
  BARREL = 232,
  /** cooks raw food placed on it; lights the area; hurts to stand in */
  CAMPFIRE = 233,
  /** placeable cake eaten a slice at a time (meta = slices eaten) */
  CAKE = 234,
  /** holds a flower/sapling/mushroom (meta = plant id) */
  FLOWER_POT = 235,
  /** turns plant matter into bone meal (meta = fill level 0..8) */
  COMPOSTER = 236,
  CHISELED_STONE_BRICKS = 237,
  // --- Nether biome blocks (ids 238-251) ---
  CRIMSON_NYLIUM = 238,
  WARPED_NYLIUM = 239,
  CRIMSON_STEM = 240,
  WARPED_STEM = 241,
  NETHER_WART_BLOCK = 242,
  WARPED_WART_BLOCK = 243,
  /** glowing fungus lantern */
  SHROOMLIGHT = 244,
  BASALT = 245,
  BLACKSTONE = 246,
  SOUL_SOIL = 247,
  NETHER_GOLD_ORE = 248,
  /** blast-proof; diamond pickaxe */
  ANCIENT_DEBRIS = 249,
  /** floor tuft (older saves' hanging/stacked roots migrate to the real vines) */
  CRIMSON_ROOTS = 250,
  WARPED_ROOTS = 251,
  // --- Nether wood + vines (ids 256-267: chunks store u16 ids) ---
  /** hangs from a ceiling or more vine; climbable; tip drawn on the lowest cell */
  WEEPING_VINES = 256,
  /** grows up from a floor or more vine; climbable; tip drawn on the highest cell */
  TWISTING_VINES = 257,
  CRIMSON_PLANKS = 258,
  WARPED_PLANKS = 259,
  CRIMSON_SLAB = 260,
  WARPED_SLAB = 261,
  CRIMSON_STAIRS = 262,
  WARPED_STAIRS = 263,
  CRIMSON_FENCE = 264,
  WARPED_FENCE = 265,
  /** open/facing live in world.doorStates, like the oak gate */
  CRIMSON_FENCE_GATE = 266,
  WARPED_FENCE_GATE = 267,
  // --- Nether-wood doors + trapdoors (ids 268-273; see DOOR_KINDS) ---
  CRIMSON_DOOR_LOWER = 268,
  CRIMSON_DOOR_UPPER = 269,
  WARPED_DOOR_LOWER = 270,
  WARPED_DOOR_UPPER = 271,
  CRIMSON_TRAPDOOR = 272,
  WARPED_TRAPDOOR = 273,
  // --- iron door + trapdoor (274-276): redstone-only, see REDSTONE_ONLY_DOORS ---
  IRON_DOOR_LOWER = 274,
  IRON_DOOR_UPPER = 275,
  IRON_TRAPDOOR = 276,
  // --- redstone components (280-285; engine in Redstone.ts) ---
  /** lit (light 7); a wall torch's facing lives in torchFacings like the torch's */
  REDSTONE_TORCH = 280,
  REDSTONE_TORCH_OFF = 281,
  REDSTONE_BLOCK = 282,
  /** facing (0..3, output side) / delay (1..4) / active live in redstoneStates */
  REPEATER = 283,
  STONE_PRESSURE_PLATE = 284,
  /** pitch (0..24) lives in redstoneStates */
  NOTE_BLOCK = 285,
  /** facing (0..3, output side) / sub (subtract mode) / level (output 0..15) in redstoneStates */
  COMPARATOR = 286,
  /** facing (0..5 = D6 index its face looks along) / active (pulsing) in redstoneStates */
  OBSERVER = 287,
  /** level in redstoneStates; meta 1 (bedFacings) = inverted (night sensor) */
  DAYLIGHT_DETECTOR = 288,
  // --- rails (289-292): shape 0..9 in bedFacings meta (see RAIL_ENDS); powered/active in redstoneStates ---
  RAIL = 289,
  POWERED_RAIL = 290,
  DETECTOR_RAIL = 291,
  ACTIVATOR_RAIL = 292,
}

export enum I {
  STICK = 100,
  COAL = 101,
  WOOD_PICK = 102,
  WOOD_AXE = 103,
  WOOD_SHOVEL = 104,
  WOOD_SWORD = 105,
  STONE_PICK = 106,
  STONE_AXE = 107,
  STONE_SHOVEL = 108,
  STONE_SWORD = 109,
  PORKCHOP = 110,
  COOKED_PORKCHOP = 111,
  CHICKEN = 112,
  COOKED_CHICKEN = 113,
  IRON_INGOT = 114,
  GOLD_INGOT = 115,
  DIAMOND = 116,
  FLINT = 117,
  FEATHER = 118,
  STRING = 119,
  GUNPOWDER = 120,
  MUTTON = 121,
  COOKED_MUTTON = 122,
  BEEF = 123,
  COOKED_BEEF = 124,
  ROTTEN_FLESH = 125,
  APPLE = 126,
  ARROW = 127,
  BOW = 128,
  IRON_PICK = 129,
  IRON_AXE = 130,
  IRON_SHOVEL = 131,
  IRON_SWORD = 132,
  DIAMOND_PICK = 133,
  DIAMOND_AXE = 134,
  DIAMOND_SHOVEL = 135,
  DIAMOND_SWORD = 136,
  SEEDS = 137,
  WHEAT = 138,
  BREAD = 139,
  HOE = 140,
  WOOD_DOOR = 141,
  BONE = 142,
  EMERALD = 143,
  FISHING_ROD = 144,
  RAW_FISH = 145,
  COOKED_FISH = 146,
  COMPASS = 147,
  CLOCK = 148,
  CARROT = 149,
  POTATO = 150,
  BAKED_POTATO = 151,
  BEETROOT = 152,
  BEETROOT_SEEDS = 153,
  BOWL = 154,
  BEETROOT_SOUP = 155,
  VEGETABLE_STEW = 156,
  GOLDEN_CARROT = 157,
  BONE_MEAL = 158,
  LEATHER = 159,
  SADDLE = 160,
  HORSE_ARMOR = 161,
  LEATHER_HELMET = 162,
  LEATHER_CHEST = 163,
  LEATHER_LEGS = 164,
  LEATHER_BOOTS = 165,
  IRON_HELMET = 166,
  IRON_CHEST = 167,
  IRON_LEGS = 168,
  IRON_BOOTS = 169,
  DIAMOND_HELMET = 170,
  DIAMOND_CHEST = 171,
  DIAMOND_LEGS = 172,
  DIAMOND_BOOTS = 173,
  BUCKET = 174,
  WATER_BUCKET = 175,
  LAVA_BUCKET = 176,
  FLINT_AND_STEEL = 177,
  QUARTZ = 178,
  REDSTONE = 179,
  NETHER_BRICK = 180,
  AMETHYST = 181,
  MOB_CATCHER = 182,
  MOB_CATCHER_FILLED = 183,
  SHEARS = 184,
  GOLD_PICK = 185,
  GOLD_AXE = 186,
  GOLD_SHOVEL = 187,
  GOLD_SWORD = 188,
  GOLD_HELMET = 189,
  GOLD_CHEST = 190,
  GOLD_LEGS = 191,
  GOLD_BOOTS = 192,
  GOLDEN_APPLE = 193,
  ENCHANTED_GOLDEN_APPLE = 194,
  MILK_BUCKET = 195,
  SHIELD = 196,
  SPYGLASS = 197,
  PAPER = 198,
  BOOK = 199,
  // --- items from the building + decoration pass (ids 300+) ---------------
  CLAY_BALL = 300,
  BRICK = 301,
  SNOWBALL = 302,
  SUGAR = 303,
  COOKIE = 304,
  PUMPKIN_PIE = 305,
  MELON_SLICE = 306,
  PUMPKIN_SEEDS = 307,
  MELON_SEEDS = 308,
  MUSHROOM_STEW = 309,
  GLASS_BOTTLE = 310,
  WATER_BOTTLE = 311,
  POTION_HEALING = 312,
  POTION_SWIFTNESS = 313,
  POTION_NIGHT_VISION = 314,
  POTION_WATER_BREATHING = 315,
  POTION_FIRE_RESISTANCE = 316,
  POTION_STRENGTH = 317,
  POTION_LEAPING = 318,
  POTION_REGENERATION = 319,
  RED_DYE = 320,
  ORANGE_DYE = 321,
  YELLOW_DYE = 322,
  LIME_DYE = 323,
  CYAN_DYE = 324,
  BLUE_DYE = 325,
  PURPLE_DYE = 326,
  BLACK_DYE = 327,
  /** held: shows an explorer map of the surrounding terrain */
  MAP = 328,
  /** points back to where you last died */
  RECOVERY_COMPASS = 329,
  /** worn in the chest slot: jump mid-fall to glide */
  GLIDER = 330,
  /** right-click while gliding for a boost */
  FIREWORK_ROCKET = 331,
  /** thrown: teleports you to where it lands */
  WARP_PEARL = 332,
  GLISTERING_MELON = 333,
  /** drink for a burst of experience */
  EXPERIENCE_BOTTLE = 334,
  // nether mob drops (350-364)
  BLAZE_ROD = 350,
  BLAZE_POWDER = 351,
  MAGMA_CREAM = 352,
  GOLD_NUGGET = 353,
  GHAST_TEAR = 354,
  WITHER_SKULL = 355,
  // Nether-wood door items (390-391): place the matching door halves
  CRIMSON_DOOR = 390,
  WARPED_DOOR = 391,
  IRON_DOOR = 392,
  /** places a minecart entity on a rail (EntityManager kind 'minecart') */
  MINECART = 395,
}

// --- "wide world" pass: ids 400-499 (blocks) and 500-599 (items); defs live at
// the end of this file, tiles + sprites in TexturesWorld.ts, terrain in TerrainV2.ts
export enum B {
  // cherry wood
  CHERRY_LOG = 400, CHERRY_PLANKS = 401, CHERRY_LEAVES = 402, CHERRY_SAPLING = 403, CHERRY_SLAB = 404, CHERRY_STAIRS = 405,
  CHERRY_FENCE = 406, CHERRY_FENCE_GATE = 407, CHERRY_DOOR_LOWER = 408, CHERRY_DOOR_UPPER = 409, CHERRY_TRAPDOOR = 410,
  // maple wood: one trunk, three autumn leaf colours
  MAPLE_LOG = 411, MAPLE_PLANKS = 412, MAPLE_LEAVES = 413, MAPLE_SAPLING = 414, MAPLE_SLAB = 415, MAPLE_STAIRS = 416,
  MAPLE_FENCE = 417, MAPLE_FENCE_GATE = 418, MAPLE_DOOR_LOWER = 419, MAPLE_DOOR_UPPER = 420, MAPLE_TRAPDOOR = 421,
  ORANGE_MAPLE_LEAVES = 422, GOLDEN_MAPLE_LEAVES = 423,
  /** a bundle of stalks: the bamboo set's "log" */
  BAMBOO_BLOCK = 424, BAMBOO_PLANKS = 425, BAMBOO_LEAVES = 426,
  /** a thin living stalk; stacks on itself, leafy near its tip */
  BAMBOO = 427,
  BAMBOO_SHOOT = 428, BAMBOO_SLAB = 429, BAMBOO_STAIRS = 430, BAMBOO_FENCE = 431, BAMBOO_FENCE_GATE = 432,
  BAMBOO_DOOR_LOWER = 433, BAMBOO_DOOR_UPPER = 434, BAMBOO_TRAPDOOR = 435,
  // ground cover
  PINK_PETALS = 436, LEAF_LITTER = 437, MOSS_BLOCK = 438, MOSS_CARPET = 439, FERN = 440,
  /** one cell, drawn almost two blocks tall */
  LARGE_GRASS = 441,
  YELLOW_TERRACOTTA = 442,
  LAVENDER = 443, RED_TULIP = 444, PINK_TULIP = 445, YELLOW_TULIP = 446, WHITE_TULIP = 447,
  /** lies on still water; you can stand on it */
  LOTUS_PAD = 448, LOTUS_FLOWER = 449,
  /** drops rice */
  WILD_RICE = 450,
  // under water ("aquatic": the cell counts as a water source, see WET_LUT)
  KELP = 451, SEAGRASS = 452,
  PINK_CORAL_BLOCK = 453, ORANGE_CORAL_BLOCK = 454, YELLOW_CORAL_BLOCK = 455, PURPLE_CORAL_BLOCK = 456, BLUE_CORAL_BLOCK = 457,
  PINK_CORAL_FAN = 458, ORANGE_CORAL_FAN = 459, YELLOW_CORAL_FAN = 460, PURPLE_CORAL_FAN = 461, BLUE_CORAL_FAN = 462,
  SEA_PICKLE = 463,
  SEA_LANTERN = 464, RED_TERRACOTTA = 465, PRISMARINE_BRICKS = 466,
  // caves
  DRIPSTONE_BLOCK = 467, STALACTITE = 468, STALAGMITE = 469, AMETHYST_BLOCK = 470, AMETHYST_CLUSTER = 471,
  /** clings to every solid face around its cell */
  GLOW_LICHEN = 472,
  GLOW_BERRY_VINES = 473,
  /** climbs walls, hangs from leaves; climbable */
  VINES = 474,
  // rock + soil
  RED_SAND = 475, RED_SANDSTONE = 476, CALCITE = 477, TUFF = 478, ANDESITE = 479, LIMESTONE = 480, MUD = 481,
  COPPER_ORE = 482, COPPER_BLOCK = 483, LAPIS_ORE = 484, LAPIS_BLOCK = 485, EMERALD_ORE = 486,
  CELADON_TILES = 487,
  /** a hot-spring fumarole: the ambient effects puff steam above it */
  STEAM_VENT = 488,
  PAPER_LANTERN = 489, BLUE_PAPER_LANTERN = 490, STONE_LANTERN = 491,
  ROOF_TILES = 492, ROOF_TILE_SLAB = 493, ROOF_TILE_STAIRS = 494,
  MYCELIUM = 495, MUSHROOM_STEM = 496, RED_MUSHROOM_BLOCK = 497, BROWN_MUSHROOM_BLOCK = 498,
  /** ripe sweet berries: use it to pick them, the bush stays */
  BERRY_BUSH = 499,
}

export enum I {
  COPPER_INGOT = 500, COPPER_PICK = 501, COPPER_AXE = 502, COPPER_SHOVEL = 503, COPPER_SWORD = 504,
  COPPER_HELMET = 505, COPPER_CHEST = 506, COPPER_LEGS = 507, COPPER_BOOTS = 508,
  LAPIS = 509,
  CHERRY_DOOR = 510, MAPLE_DOOR = 511, BAMBOO_DOOR = 512,
  // garden + kitchen
  SWEET_BERRIES = 513, GLOW_BERRIES = 514, CHERRIES = 515, CHESTNUT = 516, ROASTED_CHESTNUT = 517, RICE = 518,
  LOTUS_ROOT = 519, DRIED_KELP = 520, MAPLE_SYRUP = 521,
  RICE_BALL = 522, SUSHI_ROLL = 523, BAMBOO_RICE = 524, HOT_POT = 525, LOTUS_SOUP = 526, BERRY_PIE = 527, MOONCAKE = 528,
  PANCAKES = 529, SAKURA_MOCHI = 530, FLOWER_TEA = 531,
  // fun things
  FIRECRACKER = 532,
  /** a gust: shoves everything in front of you, and you backwards / upwards while gliding */
  PAPER_FAN = 533,
  // what the new animals leave behind (looked up by registry name)
  RAW_SALMON = 540, COOKED_SALMON = 541, VENISON = 542, COOKED_VENISON = 543, INK_SAC = 544, GLOW_INK_SAC = 545,
  HONEY_BOTTLE = 546, HONEYCOMB = 547, SLIME_BALL = 548, TURTLE_SCUTE = 549, TROPICAL_FISH = 550, GOAT_HORN = 551,
  RAW_DUCK = 552, COOKED_DUCK = 553,
  TURTLE_HELMET = 554,
  /** woven from vines (Rattan.ts) */
  RATTAN_HELMET = 560, RATTAN_CHEST = 561, RATTAN_LEGS = 562, RATTAN_BOOTS = 563,
}

/** Wearable-armor slot index: 0 head, 1 chest, 2 legs, 3 feet. */
export const ARMOR_HEAD = 0, ARMOR_CHEST = 1, ARMOR_LEGS = 2, ARMOR_FEET = 3;

/** extra block ids beyond the base range */
export enum B2 {
  EMERALD_BLOCK = 50,
}

export type SoundClass = 'stone' | 'wood' | 'grass' | 'sand' | 'glass' | 'none';
export type ToolKind = 'pickaxe' | 'axe' | 'shovel' | 'sword' | 'hoe' | 'shears';

export interface Def {
  id: number;
  name: string;          // internal + resource-pack texture stem
  label: string;         // display name
  block: boolean;
  solid: boolean;        // collides
  opaque: boolean;       // fully hides faces behind it
  liquid: boolean;
  occludes: boolean;     // contributes to ambient occlusion
  hardness: number;      // seconds-ish base; -1 = unbreakable
  tool?: Exclude<ToolKind, 'sword' | 'shears'>; // effective tool class
  /** minimum tool tier (2=wood, 4=stone, 6=iron, 8=diamond) required for drops */
  minTier?: number;
  sound: SoundClass;
  faces?: { top: string; bottom: string; sides: string; front?: string };
  /** undefined = drops itself; null = drops nothing */
  drop?: { id: number; min: number; max: number } | null;
  /** tier = harvest level (2 wood … 8 diamond); speed = mining multiplier
   *  (defaults to tier; gold mines fastest but only harvests like wood) */
  toolInfo?: { kind: ToolKind; tier: number; damage: number; speed?: number };
  durability?: number;   // for tools and bows
  bow?: boolean;
  /** wearable armor: slot index (0 head … 3 feet) + defense points (2 = one armor icon) */
  armor?: { slot: number; points: number };
  food?: number;         // hunger points restored
  /** saturation restored on eating (MC values); defaults to food * 0.6 */
  sat?: number;
  /** edible even on a full hunger bar (golden apples) */
  alwaysEdible?: boolean;
  fuel?: number;         // burn seconds in a furnace
  stack: number;
  sprite?: string;       // 16x16 item sprite name (non-block items)
}

const DEFS = new Map<number, Def>();

function blockDef(d: Partial<Def> & { id: number; name: string; label: string; hardness: number; sound: SoundClass; faces: Def['faces'] }): void {
  DEFS.set(d.id, {
    block: true, solid: true, opaque: true, liquid: false, occludes: true,
    stack: 64, ...d,
  } as Def);
}

function itemDef(d: Partial<Def> & { id: number; name: string; label: string; sprite: string }): void {
  DEFS.set(d.id, {
    block: false, solid: false, opaque: false, liquid: false, occludes: false,
    hardness: 0, sound: 'none', stack: 64, ...d,
  } as Def);
}

blockDef({
  id: B.GRASS, name: 'grass_block', label: 'Grass Block', hardness: 0.6, tool: 'shovel', sound: 'grass',
  faces: { top: 'grass_top', bottom: 'dirt', sides: 'grass_side' },
  drop: { id: B.DIRT, min: 1, max: 1 },
});
blockDef({
  id: B.DIRT, name: 'dirt', label: 'Dirt', hardness: 0.5, tool: 'shovel', sound: 'grass',
  faces: { top: 'dirt', bottom: 'dirt', sides: 'dirt' },
});
blockDef({
  id: B.STONE, name: 'stone', label: 'Stone', hardness: 1.5, tool: 'pickaxe', minTier: 2, sound: 'stone',
  faces: { top: 'stone', bottom: 'stone', sides: 'stone' },
  drop: { id: B.COBBLE, min: 1, max: 1 },
});
blockDef({
  id: B.COBBLE, name: 'cobblestone', label: 'Cobblestone', hardness: 2, tool: 'pickaxe', minTier: 2, sound: 'stone',
  faces: { top: 'cobble', bottom: 'cobble', sides: 'cobble' },
});
blockDef({
  id: B.SAND, name: 'sand', label: 'Sand', hardness: 0.5, tool: 'shovel', sound: 'sand',
  faces: { top: 'sand', bottom: 'sand', sides: 'sand' },
});
blockDef({
  id: B.LOG, name: 'oak_log', label: 'Oak Log', hardness: 2, tool: 'axe', sound: 'wood', fuel: 15,
  faces: { top: 'log_top', bottom: 'log_top', sides: 'log_side' },
});
blockDef({
  id: B.PLANKS, name: 'oak_planks', label: 'Oak Planks', hardness: 2, tool: 'axe', sound: 'wood', fuel: 15,
  faces: { top: 'planks', bottom: 'planks', sides: 'planks' },
});
blockDef({
  id: B.LEAVES, name: 'oak_leaves', label: 'Oak Leaves', hardness: 0.2, sound: 'grass',
  opaque: false, occludes: true,
  faces: { top: 'leaves', bottom: 'leaves', sides: 'leaves' },
  drop: null, // handled specially: small chance of an apple
});
blockDef({
  id: B.GLASS, name: 'glass', label: 'Glass', hardness: 0.3, sound: 'glass',
  opaque: false, occludes: false,
  faces: { top: 'glass', bottom: 'glass', sides: 'glass' },
  drop: null,
});
blockDef({
  id: B.WATER, name: 'water', label: 'Water', hardness: -1, sound: 'none',
  solid: false, opaque: false, liquid: true, occludes: false,
  faces: { top: 'water', bottom: 'water', sides: 'water' },
  drop: null,
});
blockDef({
  id: B.LAVA, name: 'lava', label: 'Lava', hardness: -1, sound: 'none',
  solid: false, opaque: false, liquid: true, occludes: false,
  faces: { top: 'lava', bottom: 'lava', sides: 'lava' },
  drop: null,
});
blockDef({
  id: B.OBSIDIAN, name: 'obsidian', label: 'Obsidian', hardness: 9, tool: 'pickaxe', minTier: 8, sound: 'stone',
  faces: { top: 'obsidian', bottom: 'obsidian', sides: 'obsidian' },
});
blockDef({
  id: B.TABLE, name: 'crafting_table', label: 'Crafting Table', hardness: 2.5, tool: 'axe', sound: 'wood', fuel: 15,
  faces: { top: 'table_top', bottom: 'planks', sides: 'table_side', front: 'table_front' },
});
blockDef({
  id: B.FURNACE, name: 'furnace', label: 'Furnace', hardness: 3.5, tool: 'pickaxe', minTier: 2, sound: 'stone',
  faces: { top: 'furnace_top', bottom: 'furnace_top', sides: 'furnace_side', front: 'furnace_front' },
});
blockDef({
  id: B.FURNACE_LIT, name: 'furnace_lit', label: 'Furnace', hardness: 3.5, tool: 'pickaxe', minTier: 2, sound: 'stone',
  faces: { top: 'furnace_top', bottom: 'furnace_top', sides: 'furnace_side', front: 'furnace_front_on' },
  drop: { id: B.FURNACE, min: 1, max: 1 },
});
blockDef({
  id: B.SNOW_GRASS, name: 'snow_grass', label: 'Snowy Grass', hardness: 0.6, tool: 'shovel', sound: 'grass',
  faces: { top: 'snow_top', bottom: 'dirt', sides: 'snow_side' },
  drop: { id: B.DIRT, min: 1, max: 1 },
});
blockDef({
  id: B.BEDROCK, name: 'bedrock', label: 'Bedrock', hardness: -1, sound: 'stone',
  faces: { top: 'bedrock', bottom: 'bedrock', sides: 'bedrock' },
  drop: null,
});
blockDef({
  id: B.COAL_ORE, name: 'coal_ore', label: 'Coal Ore', hardness: 3, tool: 'pickaxe', minTier: 2, sound: 'stone',
  faces: { top: 'coal_ore', bottom: 'coal_ore', sides: 'coal_ore' },
  drop: { id: I.COAL, min: 1, max: 2 },
});
blockDef({
  id: B.IRON_ORE, name: 'iron_ore', label: 'Iron Ore', hardness: 3, tool: 'pickaxe', minTier: 4, sound: 'stone',
  faces: { top: 'iron_ore', bottom: 'iron_ore', sides: 'iron_ore' },
});
blockDef({
  id: B.GOLD_ORE, name: 'gold_ore', label: 'Gold Ore', hardness: 3, tool: 'pickaxe', minTier: 6, sound: 'stone',
  faces: { top: 'gold_ore', bottom: 'gold_ore', sides: 'gold_ore' },
});
blockDef({
  id: B.DIAMOND_ORE, name: 'diamond_ore', label: 'Diamond Ore', hardness: 3, tool: 'pickaxe', minTier: 6, sound: 'stone',
  faces: { top: 'diamond_ore', bottom: 'diamond_ore', sides: 'diamond_ore' },
  drop: { id: I.DIAMOND, min: 1, max: 1 },
});
blockDef({
  id: B.AMETHYST_ORE, name: 'amethyst_ore', label: 'Amethyst Ore', hardness: 3, tool: 'pickaxe', minTier: 4, sound: 'stone',
  faces: { top: 'amethyst_ore', bottom: 'amethyst_ore', sides: 'amethyst_ore' },
  drop: { id: I.AMETHYST, min: 1, max: 2 },
});
blockDef({
  id: B.GRAVEL, name: 'gravel', label: 'Gravel', hardness: 0.6, tool: 'shovel', sound: 'sand',
  faces: { top: 'gravel', bottom: 'gravel', sides: 'gravel' },
  // drop handled specially: 25% flint
});
blockDef({
  id: B.SANDSTONE, name: 'sandstone', label: 'Sandstone', hardness: 0.8, tool: 'pickaxe', minTier: 2, sound: 'stone',
  faces: { top: 'sandstone_top', bottom: 'sandstone_top', sides: 'sandstone_side' },
});
blockDef({
  id: B.STONE_BRICKS, name: 'stone_bricks', label: 'Stone Bricks', hardness: 1.5, tool: 'pickaxe', minTier: 2, sound: 'stone',
  faces: { top: 'stone_bricks', bottom: 'stone_bricks', sides: 'stone_bricks' },
});
blockDef({
  id: B.WOOL, name: 'white_wool', label: 'Wool', hardness: 0.8, sound: 'grass',
  faces: { top: 'wool', bottom: 'wool', sides: 'wool' },
});
blockDef({
  id: B.IRON_BLOCK, name: 'iron_block', label: 'Block of Iron', hardness: 5, tool: 'pickaxe', minTier: 4, sound: 'stone',
  faces: { top: 'iron_block', bottom: 'iron_block', sides: 'iron_block' },
});
blockDef({
  id: B.GOLD_BLOCK, name: 'gold_block', label: 'Block of Gold', hardness: 3, tool: 'pickaxe', minTier: 6, sound: 'stone',
  faces: { top: 'gold_block', bottom: 'gold_block', sides: 'gold_block' },
});
blockDef({
  id: B.DIAMOND_BLOCK, name: 'diamond_block', label: 'Block of Diamond', hardness: 5, tool: 'pickaxe', minTier: 6, sound: 'stone',
  faces: { top: 'diamond_block', bottom: 'diamond_block', sides: 'diamond_block' },
});
blockDef({
  id: B.TNT, name: 'tnt', label: 'TNT', hardness: 0, sound: 'grass',
  faces: { top: 'tnt_top', bottom: 'tnt_top', sides: 'tnt_side' },
});
blockDef({
  // foot half of a 2-block bed; the head half (B.BED_HEAD) is placed alongside it
  id: B.BED, name: 'bed', label: 'Bed', hardness: 0.3, sound: 'wood',
  // a flat partial model (see Mesher emitBed): don't occlude neighbours or it
  // would punch holes in the blocks around its empty upper half
  opaque: false, occludes: false,
  faces: { top: 'bed_foot_top', bottom: 'planks', sides: 'bed_side' },
});
blockDef({
  id: B.BED_HEAD, name: 'bed_head', label: 'Bed', hardness: 0.3, sound: 'wood',
  opaque: false, occludes: false,
  drop: null, // breaking either half drops a single bed item (handled in Player)
  faces: { top: 'bed_head_top', bottom: 'planks', sides: 'bed_side' },
});
// decorative / storage blocks
blockDef({
  id: B.BOOKSHELF, name: 'bookshelf', label: 'Bookshelf', hardness: 1.5, tool: 'axe', sound: 'wood', fuel: 15,
  faces: { top: 'planks', bottom: 'planks', sides: 'bookshelf' },
  drop: { id: I.BOOK, min: 3, max: 3 },
});
blockDef({
  id: B.HAY_BALE, name: 'hay_block', label: 'Hay Bale', hardness: 0.5, tool: 'hoe', sound: 'grass',
  faces: { top: 'hay_top', bottom: 'hay_top', sides: 'hay_side' },
});
blockDef({
  id: B.COAL_BLOCK, name: 'coal_block', label: 'Block of Coal', hardness: 5, tool: 'pickaxe', minTier: 2, sound: 'stone', fuel: 800,
  faces: { top: 'coal_block', bottom: 'coal_block', sides: 'coal_block' },
});
blockDef({
  id: B.QUARTZ_BLOCK, name: 'quartz_block', label: 'Block of Quartz', hardness: 0.8, tool: 'pickaxe', minTier: 2, sound: 'stone',
  faces: { top: 'quartz_block', bottom: 'quartz_block', sides: 'quartz_block' },
});
blockDef({
  id: B.SMOOTH_STONE, name: 'smooth_stone', label: 'Smooth Stone', hardness: 2, tool: 'pickaxe', minTier: 2, sound: 'stone',
  faces: { top: 'smooth_stone', bottom: 'smooth_stone', sides: 'smooth_stone' },
});
blockDef({
  id: B2.EMERALD_BLOCK, name: 'emerald_block', label: 'Block of Emerald', hardness: 5, tool: 'pickaxe', minTier: 6, sound: 'stone',
  faces: { top: 'emerald_block', bottom: 'emerald_block', sides: 'emerald_block' },
});
blockDef({
  // a light-emitting crossed-flame billboard; burns out unless it sits on netherrack
  id: B.FIRE, name: 'fire', label: 'Fire', hardness: 0, sound: 'none',
  solid: false, opaque: false, occludes: false,
  faces: { top: 'fire', bottom: 'fire', sides: 'fire' },
  drop: null,
});
blockDef({
  id: B.TORCH, name: 'torch', label: 'Torch', hardness: 0, sound: 'wood',
  solid: false, opaque: false, occludes: false,
  faces: { top: 'torch', bottom: 'torch', sides: 'torch' },
});
blockDef({
  id: B.CHEST, name: 'chest', label: 'Chest', hardness: 2.5, tool: 'axe', sound: 'wood', fuel: 15,
  faces: { top: 'chest_top', bottom: 'chest_top', sides: 'chest_side', front: 'chest_front' },
});
blockDef({
  id: B.CHEST_LOOT, name: 'chest_loot', label: 'Chest', hardness: 2.5, tool: 'axe', sound: 'wood',
  faces: { top: 'chest_top', bottom: 'chest_top', sides: 'chest_side', front: 'chest_front' },
  drop: { id: B.CHEST, min: 1, max: 1 },
});
blockDef({
  id: B.BIRCH_LOG, name: 'birch_log', label: 'Birch Log', hardness: 2, tool: 'axe', sound: 'wood', fuel: 15,
  faces: { top: 'birch_log_top', bottom: 'birch_log_top', sides: 'birch_log_side' },
});
blockDef({
  id: B.SPRUCE_LOG, name: 'spruce_log', label: 'Spruce Log', hardness: 2, tool: 'axe', sound: 'wood', fuel: 15,
  faces: { top: 'spruce_log_top', bottom: 'spruce_log_top', sides: 'spruce_log_side' },
});
blockDef({
  id: B.BIRCH_LEAVES, name: 'birch_leaves', label: 'Birch Leaves', hardness: 0.2, sound: 'grass',
  opaque: false, occludes: true,
  faces: { top: 'birch_leaves', bottom: 'birch_leaves', sides: 'birch_leaves' },
  drop: null,
});
blockDef({
  id: B.SPRUCE_LEAVES, name: 'spruce_leaves', label: 'Spruce Leaves', hardness: 0.2, sound: 'grass',
  opaque: false, occludes: true,
  faces: { top: 'spruce_leaves', bottom: 'spruce_leaves', sides: 'spruce_leaves' },
  drop: null,
});
blockDef({
  id: B.JUNGLE_LOG, name: 'jungle_log', label: 'Jungle Log', hardness: 2, tool: 'axe', sound: 'wood', fuel: 15,
  faces: { top: 'jungle_log_top', bottom: 'jungle_log_top', sides: 'jungle_log_side' },
});
blockDef({
  id: B.JUNGLE_LEAVES, name: 'jungle_leaves', label: 'Jungle Leaves', hardness: 0.2, sound: 'grass',
  opaque: false, occludes: true,
  faces: { top: 'jungle_leaves', bottom: 'jungle_leaves', sides: 'jungle_leaves' },
  drop: null,
});
blockDef({
  id: B.POPPY, name: 'poppy', label: 'Poppy', hardness: 0, sound: 'grass',
  solid: false, opaque: false, occludes: false,
  faces: { top: 'poppy', bottom: 'poppy', sides: 'poppy' },
});
blockDef({
  id: B.DANDELION, name: 'dandelion', label: 'Dandelion', hardness: 0, sound: 'grass',
  solid: false, opaque: false, occludes: false,
  faces: { top: 'dandelion', bottom: 'dandelion', sides: 'dandelion' },
});
blockDef({
  id: B.TALL_GRASS, name: 'short_grass', label: 'Grass', hardness: 0, sound: 'grass',
  solid: false, opaque: false, occludes: false,
  faces: { top: 'tall_grass', bottom: 'tall_grass', sides: 'tall_grass' },
  drop: null,
});
blockDef({
  id: B.CACTUS, name: 'cactus', label: 'Cactus', hardness: 0.4, sound: 'grass',
  opaque: false, occludes: true,
  faces: { top: 'cactus_top', bottom: 'cactus_top', sides: 'cactus_side' },
});
blockDef({
  id: B.SUGAR_CANE, name: 'sugar_cane', label: 'Sugar Cane', hardness: 0, sound: 'grass',
  solid: false, opaque: false, occludes: false,
  faces: { top: 'sugar_cane', bottom: 'sugar_cane', sides: 'sugar_cane' },
});
blockDef({
  id: B.FARMLAND, name: 'farmland', label: 'Farmland', hardness: 0.5, tool: 'shovel', sound: 'grass',
  faces: { top: 'farmland_top', bottom: 'dirt', sides: 'dirt' },
  drop: { id: B.DIRT, min: 1, max: 1 },
});
blockDef({
  id: B.WHEAT_0, name: 'wheat_stage0', label: 'Wheat', hardness: 0, sound: 'grass',
  solid: false, opaque: false, occludes: false,
  faces: { top: 'wheat_0', bottom: 'wheat_0', sides: 'wheat_0' },
  drop: null, // handled specially: seeds
});
blockDef({
  id: B.WHEAT_1, name: 'wheat_stage1', label: 'Wheat', hardness: 0, sound: 'grass',
  solid: false, opaque: false, occludes: false,
  faces: { top: 'wheat_1', bottom: 'wheat_1', sides: 'wheat_1' },
  drop: null,
});
blockDef({
  id: B.WHEAT_2, name: 'wheat_stage2', label: 'Wheat', hardness: 0, sound: 'grass',
  solid: false, opaque: false, occludes: false,
  faces: { top: 'wheat_2', bottom: 'wheat_2', sides: 'wheat_2' },
  drop: null, // handled specially: wheat + seeds
});
blockDef({
  id: B.CARROT_0, name: 'carrots_stage0', label: 'Carrots', hardness: 0, sound: 'grass',
  solid: false, opaque: false, occludes: false,
  faces: { top: 'carrot_0', bottom: 'carrot_0', sides: 'carrot_0' },
  drop: null,
});
blockDef({
  id: B.CARROT_1, name: 'carrots_stage1', label: 'Carrots', hardness: 0, sound: 'grass',
  solid: false, opaque: false, occludes: false,
  faces: { top: 'carrot_1', bottom: 'carrot_1', sides: 'carrot_1' },
  drop: null,
});
blockDef({
  id: B.CARROT_2, name: 'carrots_stage2', label: 'Carrots', hardness: 0, sound: 'grass',
  solid: false, opaque: false, occludes: false,
  faces: { top: 'carrot_2', bottom: 'carrot_2', sides: 'carrot_2' },
  drop: null,
});
blockDef({
  id: B.POTATO_0, name: 'potatoes_stage0', label: 'Potatoes', hardness: 0, sound: 'grass',
  solid: false, opaque: false, occludes: false,
  faces: { top: 'potato_0', bottom: 'potato_0', sides: 'potato_0' },
  drop: null,
});
blockDef({
  id: B.POTATO_1, name: 'potatoes_stage1', label: 'Potatoes', hardness: 0, sound: 'grass',
  solid: false, opaque: false, occludes: false,
  faces: { top: 'potato_1', bottom: 'potato_1', sides: 'potato_1' },
  drop: null,
});
blockDef({
  id: B.POTATO_2, name: 'potatoes_stage2', label: 'Potatoes', hardness: 0, sound: 'grass',
  solid: false, opaque: false, occludes: false,
  faces: { top: 'potato_2', bottom: 'potato_2', sides: 'potato_2' },
  drop: null,
});
blockDef({
  id: B.BEETROOT_0, name: 'beetroots_stage0', label: 'Beetroots', hardness: 0, sound: 'grass',
  solid: false, opaque: false, occludes: false,
  faces: { top: 'beetroot_0', bottom: 'beetroot_0', sides: 'beetroot_0' },
  drop: null,
});
blockDef({
  id: B.BEETROOT_1, name: 'beetroots_stage1', label: 'Beetroots', hardness: 0, sound: 'grass',
  solid: false, opaque: false, occludes: false,
  faces: { top: 'beetroot_1', bottom: 'beetroot_1', sides: 'beetroot_1' },
  drop: null,
});
blockDef({
  id: B.BEETROOT_2, name: 'beetroots_stage2', label: 'Beetroots', hardness: 0, sound: 'grass',
  solid: false, opaque: false, occludes: false,
  faces: { top: 'beetroot_2', bottom: 'beetroot_2', sides: 'beetroot_2' },
  drop: null,
});
blockDef({
  id: B.SAPLING, name: 'oak_sapling', label: 'Sapling', hardness: 0, sound: 'grass',
  solid: false, opaque: false, occludes: false,
  faces: { top: 'sapling', bottom: 'sapling', sides: 'sapling' },
});
// door halves (lower + upper); collision is conditional on the open bit, handled in Physics
blockDef({
  id: B.DOOR_LOWER, name: 'oak_door_bottom', label: 'Wooden Door', hardness: 1, tool: 'axe', sound: 'wood', fuel: 10,
  solid: false, opaque: false, occludes: false,
  faces: { top: 'door_top', bottom: 'door_top', sides: 'door_lower', front: 'door_lower' },
});
blockDef({
  id: B.DOOR_UPPER, name: 'oak_door_top', label: 'Wooden Door', hardness: 1, tool: 'axe', sound: 'wood', fuel: 10,
  solid: false, opaque: false, occludes: false,
  faces: { top: 'door_top', bottom: 'door_top', sides: 'door_upper', front: 'door_upper' },
  drop: null, // only the lower half drops a door item
});
blockDef({
  id: B.LADDER, name: 'ladder', label: 'Ladder', hardness: 0.4, tool: 'axe', sound: 'wood', fuel: 2,
  solid: false, opaque: false, occludes: false,
  faces: { top: 'ladder', bottom: 'ladder', sides: 'ladder', front: 'ladder' },
});
blockDef({
  id: B.TRAPDOOR, name: 'oak_trapdoor', label: 'Wooden Trapdoor', hardness: 1, tool: 'axe', sound: 'wood', fuel: 10,
  solid: false, opaque: false, occludes: false,
  faces: { top: 'trapdoor', bottom: 'trapdoor', sides: 'trapdoor' },
});

// --- items -------------------------------------------------------------------

itemDef({ id: I.STICK, name: 'stick', label: 'Stick', sprite: 'stick', fuel: 5 });
itemDef({ id: I.COAL, name: 'coal', label: 'Coal', sprite: 'coal', fuel: 80 });
itemDef({ id: I.IRON_INGOT, name: 'iron_ingot', label: 'Iron Ingot', sprite: 'iron_ingot' });
itemDef({ id: I.GOLD_INGOT, name: 'gold_ingot', label: 'Gold Ingot', sprite: 'gold_ingot' });
itemDef({ id: I.DIAMOND, name: 'diamond', label: 'Diamond', sprite: 'diamond' });
itemDef({ id: I.FLINT, name: 'flint', label: 'Flint', sprite: 'flint' });
itemDef({ id: I.FEATHER, name: 'feather', label: 'Feather', sprite: 'feather' });
itemDef({ id: I.STRING, name: 'string', label: 'String', sprite: 'string' });
itemDef({ id: I.GUNPOWDER, name: 'gunpowder', label: 'Gunpowder', sprite: 'gunpowder' });
itemDef({ id: I.ARROW, name: 'arrow', label: 'Arrow', sprite: 'arrow' });
itemDef({ id: I.BOW, name: 'bow', label: 'Bow', sprite: 'bow', stack: 1, bow: true, durability: 385 });

// gold: harvests like wood but mines faster than diamond, and wears out fast
const TIERS = {
  wood: { tier: 2, dur: 60, speed: 2 }, stone: { tier: 4, dur: 132, speed: 4 },
  iron: { tier: 6, dur: 251, speed: 6 }, diamond: { tier: 8, dur: 1562, speed: 8 },
  gold: { tier: 2, dur: 33, speed: 12 },
} as const;
function toolDef(id: number, mat: keyof typeof TIERS, kind: ToolKind, damage: number): void {
  const matLabel = mat === 'gold' ? 'Golden' : `${mat[0].toUpperCase()}${mat.slice(1)}`;
  const label = `${matLabel} ${kind[0].toUpperCase()}${kind.slice(1)}`;
  const matName = mat === 'wood' ? 'wooden' : mat === 'gold' ? 'golden' : mat;
  itemDef({
    id, name: `${matName}_${kind}`, label, sprite: `${mat}_${kind}`, stack: 1,
    toolInfo: { kind, tier: TIERS[mat].tier, damage, speed: TIERS[mat].speed }, durability: TIERS[mat].dur,
  });
}
toolDef(I.WOOD_PICK, 'wood', 'pickaxe', 2);
toolDef(I.WOOD_AXE, 'wood', 'axe', 5);
toolDef(I.WOOD_SHOVEL, 'wood', 'shovel', 2);
toolDef(I.WOOD_SWORD, 'wood', 'sword', 4);
toolDef(I.STONE_PICK, 'stone', 'pickaxe', 3);
toolDef(I.STONE_AXE, 'stone', 'axe', 6);
toolDef(I.STONE_SHOVEL, 'stone', 'shovel', 3);
toolDef(I.STONE_SWORD, 'stone', 'sword', 5);
toolDef(I.IRON_PICK, 'iron', 'pickaxe', 4);
toolDef(I.IRON_AXE, 'iron', 'axe', 7);
toolDef(I.IRON_SHOVEL, 'iron', 'shovel', 4);
toolDef(I.IRON_SWORD, 'iron', 'sword', 6);
toolDef(I.DIAMOND_PICK, 'diamond', 'pickaxe', 5);
toolDef(I.DIAMOND_AXE, 'diamond', 'axe', 8);
toolDef(I.DIAMOND_SHOVEL, 'diamond', 'shovel', 5);
toolDef(I.DIAMOND_SWORD, 'diamond', 'sword', 7);
toolDef(I.GOLD_PICK, 'gold', 'pickaxe', 2);
toolDef(I.GOLD_AXE, 'gold', 'axe', 5);
toolDef(I.GOLD_SHOVEL, 'gold', 'shovel', 2);
toolDef(I.GOLD_SWORD, 'gold', 'sword', 4);
itemDef({
  id: I.SHEARS, name: 'shears', label: 'Shears', sprite: 'shears', stack: 1,
  toolInfo: { kind: 'shears', tier: 2, damage: 1 }, durability: 238,
});
// shield: hold right-click to raise it and turn aside blows from the front
itemDef({ id: I.SHIELD, name: 'shield', label: 'Shield', sprite: 'shield', stack: 1, durability: 336, fuel: 15 });
// spyglass: hold right-click to zoom
itemDef({ id: I.SPYGLASS, name: 'spyglass', label: 'Spyglass', sprite: 'spyglass', stack: 1 });
itemDef({ id: I.PAPER, name: 'paper', label: 'Paper', sprite: 'paper' });
itemDef({ id: I.BOOK, name: 'book', label: 'Book', sprite: 'book' });

itemDef({ id: I.PORKCHOP, name: 'porkchop', label: 'Raw Porkchop', sprite: 'porkchop', food: 3, sat: 1.8 });
itemDef({ id: I.COOKED_PORKCHOP, name: 'cooked_porkchop', label: 'Cooked Porkchop', sprite: 'cooked_porkchop', food: 8, sat: 12.8 });
itemDef({ id: I.CHICKEN, name: 'chicken', label: 'Raw Chicken', sprite: 'chicken', food: 2, sat: 1.2 });
itemDef({ id: I.COOKED_CHICKEN, name: 'cooked_chicken', label: 'Cooked Chicken', sprite: 'cooked_chicken', food: 6, sat: 7.2 });
itemDef({ id: I.MUTTON, name: 'mutton', label: 'Raw Mutton', sprite: 'mutton', food: 2, sat: 1.2 });
itemDef({ id: I.COOKED_MUTTON, name: 'cooked_mutton', label: 'Cooked Mutton', sprite: 'cooked_mutton', food: 6, sat: 9.6 });
itemDef({ id: I.BEEF, name: 'beef', label: 'Raw Beef', sprite: 'beef', food: 3, sat: 1.8 });
itemDef({ id: I.COOKED_BEEF, name: 'cooked_beef', label: 'Steak', sprite: 'cooked_beef', food: 8, sat: 12.8 });
itemDef({ id: I.ROTTEN_FLESH, name: 'rotten_flesh', label: 'Rotten Flesh', sprite: 'rotten_flesh', food: 2, sat: 0.4 });
itemDef({ id: I.APPLE, name: 'apple', label: 'Apple', sprite: 'apple', food: 4, sat: 2.4 });
itemDef({ id: I.SEEDS, name: 'wheat_seeds', label: 'Seeds', sprite: 'seeds' });
itemDef({ id: I.WHEAT, name: 'wheat', label: 'Wheat', sprite: 'wheat' });
itemDef({ id: I.BREAD, name: 'bread', label: 'Bread', sprite: 'bread', food: 5, sat: 6 });
itemDef({ id: I.CARROT, name: 'carrot', label: 'Carrot', sprite: 'carrot', food: 3, sat: 3.6 });
itemDef({ id: I.POTATO, name: 'potato', label: 'Potato', sprite: 'potato', food: 1, sat: 0.6 });
itemDef({ id: I.BAKED_POTATO, name: 'baked_potato', label: 'Baked Potato', sprite: 'baked_potato', food: 5, sat: 6 });
itemDef({ id: I.BEETROOT, name: 'beetroot', label: 'Beetroot', sprite: 'beetroot', food: 1, sat: 1.2 });
itemDef({ id: I.BEETROOT_SEEDS, name: 'beetroot_seeds', label: 'Beetroot Seeds', sprite: 'beetroot_seeds' });
itemDef({ id: I.BOWL, name: 'bowl', label: 'Bowl', sprite: 'bowl', stack: 16, fuel: 2 });
itemDef({ id: I.BEETROOT_SOUP, name: 'beetroot_soup', label: 'Beetroot Soup', sprite: 'beetroot_soup', food: 6, sat: 7.2, stack: 1 });
itemDef({ id: I.VEGETABLE_STEW, name: 'vegetable_stew', label: 'Vegetable Stew', sprite: 'vegetable_stew', food: 8, sat: 9.6, stack: 1 });
itemDef({ id: I.GOLDEN_CARROT, name: 'golden_carrot', label: 'Golden Carrot', sprite: 'golden_carrot', food: 6, sat: 14.4 });
itemDef({
  id: I.GOLDEN_APPLE, name: 'golden_apple', label: 'Golden Apple', sprite: 'golden_apple',
  food: 4, sat: 9.6, alwaysEdible: true,
});
itemDef({
  id: I.ENCHANTED_GOLDEN_APPLE, name: 'enchanted_golden_apple', label: 'Enchanted Golden Apple',
  sprite: 'enchanted_golden_apple', food: 4, sat: 9.6, alwaysEdible: true,
});
itemDef({
  id: I.HOE, name: 'wooden_hoe', label: 'Hoe', sprite: 'hoe', stack: 1,
  toolInfo: { kind: 'hoe', tier: 2, damage: 1 }, durability: 120,
});
// A door "item" places the lower half; the engine spawns the upper half above it.
itemDef({ id: I.WOOD_DOOR, name: 'oak_door', label: 'Wooden Door', sprite: 'wood_door' });
// new items
itemDef({ id: I.BONE, name: 'bone', label: 'Bone', sprite: 'bone' });
itemDef({ id: I.BONE_MEAL, name: 'bone_meal', label: 'Bone Meal', sprite: 'bone_meal' });
itemDef({ id: I.LEATHER, name: 'leather', label: 'Leather', sprite: 'leather' });
itemDef({ id: I.SADDLE, name: 'saddle', label: 'Saddle', sprite: 'saddle', stack: 1 });
itemDef({ id: I.HORSE_ARMOR, name: 'iron_horse_armor', label: 'Iron Horse Armor', sprite: 'horse_armor', stack: 1 });
itemDef({ id: I.EMERALD, name: 'emerald', label: 'Emerald', sprite: 'emerald' });
itemDef({
  id: I.FISHING_ROD, name: 'fishing_rod', label: 'Fishing Rod', sprite: 'fishing_rod', stack: 1,
  durability: 64,
});
itemDef({ id: I.RAW_FISH, name: 'cod', label: 'Raw Fish', sprite: 'raw_fish', food: 2, sat: 0.4 });
itemDef({ id: I.COOKED_FISH, name: 'cooked_cod', label: 'Cooked Fish', sprite: 'cooked_fish', food: 5, sat: 6 });
itemDef({ id: I.COMPASS, name: 'compass', label: 'Compass', sprite: 'compass', stack: 1 });
itemDef({ id: I.CLOCK, name: 'clock', label: 'Clock', sprite: 'clock', stack: 1 });

// wearable armor — points are MC values (2 points = one armor icon)
function armorDef(id: number, name: string, label: string, sprite: string, slot: number, points: number, durability: number): void {
  itemDef({ id, name, label, sprite, stack: 1, durability, armor: { slot, points } });
}
armorDef(I.LEATHER_HELMET, 'leather_helmet', 'Leather Cap', 'leather_helmet', ARMOR_HEAD, 1, 55);
armorDef(I.LEATHER_CHEST, 'leather_chestplate', 'Leather Tunic', 'leather_chest', ARMOR_CHEST, 3, 80);
armorDef(I.LEATHER_LEGS, 'leather_leggings', 'Leather Pants', 'leather_legs', ARMOR_LEGS, 2, 75);
armorDef(I.LEATHER_BOOTS, 'leather_boots', 'Leather Boots', 'leather_boots', ARMOR_FEET, 1, 65);
armorDef(I.IRON_HELMET, 'iron_helmet', 'Iron Helmet', 'iron_helmet', ARMOR_HEAD, 2, 165);
armorDef(I.IRON_CHEST, 'iron_chestplate', 'Iron Chestplate', 'iron_chest', ARMOR_CHEST, 6, 240);
armorDef(I.IRON_LEGS, 'iron_leggings', 'Iron Leggings', 'iron_legs', ARMOR_LEGS, 5, 225);
armorDef(I.IRON_BOOTS, 'iron_boots', 'Iron Boots', 'iron_boots', ARMOR_FEET, 2, 195);
armorDef(I.DIAMOND_HELMET, 'diamond_helmet', 'Diamond Helmet', 'diamond_helmet', ARMOR_HEAD, 3, 363);
armorDef(I.DIAMOND_CHEST, 'diamond_chestplate', 'Diamond Chestplate', 'diamond_chest', ARMOR_CHEST, 8, 528);
armorDef(I.DIAMOND_LEGS, 'diamond_leggings', 'Diamond Leggings', 'diamond_legs', ARMOR_LEGS, 6, 495);
armorDef(I.DIAMOND_BOOTS, 'diamond_boots', 'Diamond Boots', 'diamond_boots', ARMOR_FEET, 3, 429);
armorDef(I.GOLD_HELMET, 'golden_helmet', 'Golden Helmet', 'gold_helmet', ARMOR_HEAD, 2, 77);
armorDef(I.GOLD_CHEST, 'golden_chestplate', 'Golden Chestplate', 'gold_chest', ARMOR_CHEST, 5, 112);
armorDef(I.GOLD_LEGS, 'golden_leggings', 'Golden Leggings', 'gold_legs', ARMOR_LEGS, 3, 105);
armorDef(I.GOLD_BOOTS, 'golden_boots', 'Golden Boots', 'gold_boots', ARMOR_FEET, 1, 91);

itemDef({ id: I.BUCKET, name: 'bucket', label: 'Bucket', sprite: 'bucket', stack: 16 });
itemDef({ id: I.WATER_BUCKET, name: 'water_bucket', label: 'Water Bucket', sprite: 'water_bucket', stack: 1 });
itemDef({ id: I.LAVA_BUCKET, name: 'lava_bucket', label: 'Lava Bucket', sprite: 'lava_bucket', stack: 1, fuel: 1000 });
// milk: drink to clear every status effect (fill a bucket from a cow)
itemDef({ id: I.MILK_BUCKET, name: 'milk_bucket', label: 'Milk Bucket', sprite: 'milk_bucket', stack: 1, alwaysEdible: true });

blockDef({
  id: B.PORTAL, name: 'portal', label: 'Stone Hearth', hardness: -1, sound: 'glass',
  faces: { top: 'portal', bottom: 'portal', sides: 'portal' },
  solid: false, opaque: false, occludes: false
});
blockDef({
  id: B.NETHERRACK, name: 'netherrack', label: 'Netherrack', hardness: 0.4, tool: 'pickaxe', minTier: 2, sound: 'stone',
  faces: { top: 'netherrack', bottom: 'netherrack', sides: 'netherrack' }
});
blockDef({
  id: B.GLOWSTONE, name: 'glowstone', label: 'Livecoal', hardness: 0.3, sound: 'glass',
  faces: { top: 'glowstone', bottom: 'glowstone', sides: 'glowstone' }
});
blockDef({
  id: B.SOUL_SAND, name: 'soul_sand', label: 'Soul Sand', hardness: 0.5, tool: 'shovel', sound: 'sand',
  faces: { top: 'soul_sand', bottom: 'soul_sand', sides: 'soul_sand' }
});
blockDef({
  id: B.QUARTZ_ORE, name: 'nether_quartz_ore', label: 'Nether Quartz Ore', hardness: 2.0, tool: 'pickaxe', minTier: 4, sound: 'stone',
  faces: { top: 'nether_quartz_ore', bottom: 'nether_quartz_ore', sides: 'nether_quartz_ore' },
  drop: { id: I.QUARTZ, min: 1, max: 1 }
});
blockDef({
  id: B.MAGMA, name: 'magma', label: 'Hot Coals', hardness: 0.5, tool: 'pickaxe', minTier: 2, sound: 'stone',
  faces: { top: 'magma', bottom: 'magma', sides: 'magma' }
});
blockDef({
  id: B.NETHER_BRICKS, name: 'nether_bricks', label: 'Nether Bricks', hardness: 2.0, tool: 'pickaxe', minTier: 2, sound: 'stone',
  faces: { top: 'nether_bricks', bottom: 'nether_bricks', sides: 'nether_bricks' }
});
blockDef({
  id: B.REDSTONE_WIRE, name: 'redstone_dust', label: 'Redstone Dust', hardness: 0, sound: 'stone',
  faces: { top: 'redstone_dust', bottom: 'redstone_dust', sides: 'redstone_dust' },
  solid: false, opaque: false, occludes: false, drop: { id: I.REDSTONE, min: 1, max: 1 }
});
blockDef({
  id: B.REDSTONE_LAMP, name: 'redstone_lamp', label: 'Redstone Lamp', hardness: 0.3, sound: 'glass',
  faces: { top: 'redstone_lamp', bottom: 'redstone_lamp', sides: 'redstone_lamp' }
});
blockDef({
  id: B.REDSTONE_LAMP_LIT, name: 'redstone_lamp_lit', label: 'Redstone Lamp Lit', hardness: 0.3, sound: 'glass',
  faces: { top: 'redstone_lamp_lit', bottom: 'redstone_lamp_lit', sides: 'redstone_lamp_lit' }
});
blockDef({
  id: B.LEVER, name: 'lever', label: 'Lever', hardness: 0.5, sound: 'wood',
  faces: { top: 'lever', bottom: 'lever', sides: 'lever' },
  solid: false, opaque: false, occludes: false
});
blockDef({
  id: B.WOODEN_BUTTON, name: 'wooden_button', label: 'Wooden Button', hardness: 0.5, sound: 'wood',
  faces: { top: 'planks', bottom: 'planks', sides: 'planks' },
  solid: false, opaque: false, occludes: false
});
blockDef({
  id: B.STONE_BUTTON, name: 'stone_button', label: 'Stone Button', hardness: 0.5, sound: 'stone',
  faces: { top: 'stone', bottom: 'stone', sides: 'stone' },
  solid: false, opaque: false, occludes: false
});
blockDef({
  id: B.PISTON, name: 'piston', label: 'Piston', hardness: 1.5, tool: 'pickaxe', sound: 'stone',
  faces: { top: 'piston_top', bottom: 'piston_bottom', sides: 'piston_side' }
});
blockDef({
  id: B.STICKY_PISTON, name: 'sticky_piston', label: 'Sticky Piston', hardness: 1.5, tool: 'pickaxe', sound: 'stone',
  faces: { top: 'piston_top_sticky', bottom: 'piston_bottom', sides: 'piston_side' }
});
blockDef({
  id: B.PRESSURE_PLATE, name: 'pressure_plate', label: 'Oak Pressure Plate', hardness: 0.5, sound: 'wood',
  faces: { top: 'planks', bottom: 'planks', sides: 'planks' },
  solid: false, opaque: false, occludes: false
});
blockDef({
  id: B.PISTON_HEAD, name: 'piston_head', label: 'Piston Head', hardness: 1.5, sound: 'stone',
  faces: { top: 'piston_top', bottom: 'piston_bottom', sides: 'piston_side' },
  solid: true, opaque: false, occludes: false
});

itemDef({ id: I.FLINT_AND_STEEL, name: 'flint_and_steel', label: 'Flint and Steel', sprite: 'flint_and_steel', stack: 1, durability: 64 });
itemDef({ id: I.QUARTZ, name: 'quartz', label: 'Cinder Quartz', sprite: 'quartz', stack: 64 });
itemDef({ id: I.REDSTONE, name: 'redstone', label: 'Redstone Dust', sprite: 'redstone', stack: 64 });
itemDef({ id: I.NETHER_BRICK, name: 'nether_brick', label: 'Nether Brick', sprite: 'nether_brick', stack: 64 });
itemDef({ id: I.AMETHYST, name: 'amethyst', label: 'Amethyst', sprite: 'amethyst', stack: 64 });
itemDef({ id: I.MOB_CATCHER, name: 'rift_orb', label: 'Rift Orb', sprite: 'mob_catcher', stack: 16 });
itemDef({ id: I.MOB_CATCHER_FILLED, name: 'filled_rift_orb', label: 'Captured Mob', sprite: 'mob_catcher_filled', stack: 1 });

// =============================================================================
// Building + decoration pass: masonry, ice, colored wool, garden plants,
// shaped blocks (slabs, stairs, fences, panes, lanterns ...), utility blocks,
// foods, potions, dyes and exploration gear.
// =============================================================================

function cube(id: number, name: string, label: string, tile: string, extra: Partial<Def> = {}): void {
  blockDef({
    id, name, label, hardness: 1.5, tool: 'pickaxe', minTier: 2, sound: 'stone',
    faces: { top: tile, bottom: tile, sides: tile }, ...extra,
  });
}
cube(B.BRICKS, 'bricks', 'Bricks', 'bricks', { hardness: 2 });
cube(B.CLAY, 'clay', 'Clay', 'clay', {
  hardness: 0.6, tool: 'shovel', minTier: undefined, sound: 'sand',
  drop: { id: I.CLAY_BALL, min: 4, max: 4 },
});
cube(B.MOSSY_COBBLE, 'mossy_cobblestone', 'Mossy Cobblestone', 'mossy_cobble', { hardness: 2 });
cube(B.MOSSY_STONE_BRICKS, 'mossy_stone_bricks', 'Mossy Stone Bricks', 'mossy_stone_bricks');
cube(B.CRACKED_STONE_BRICKS, 'cracked_stone_bricks', 'Cracked Stone Bricks', 'cracked_stone_bricks');
cube(B.CHISELED_STONE_BRICKS, 'chiseled_stone_bricks', 'Chiseled Stone Bricks', 'chiseled_stone_bricks');
cube(B.SNOW_BLOCK, 'snow_block', 'Snow Block', 'snow_top', {
  hardness: 0.2, tool: 'shovel', minTier: undefined, sound: 'sand',
  drop: { id: I.SNOWBALL, min: 4, max: 4 },
});
cube(B.ICE, 'ice', 'Ice', 'ice', {
  hardness: 0.5, minTier: undefined, sound: 'glass',
  drop: null, // melts to water (handled in Player)
});
cube(B.PACKED_ICE, 'packed_ice', 'Packed Ice', 'packed_ice', { hardness: 0.5, minTier: undefined, sound: 'glass' });
cube(B.TERRACOTTA, 'terracotta', 'Terracotta', 'terracotta', { hardness: 1.25 });
blockDef({
  id: B.PUMPKIN, name: 'pumpkin', label: 'Pumpkin', hardness: 1, tool: 'axe', sound: 'wood',
  faces: { top: 'pumpkin_top', bottom: 'pumpkin_top', sides: 'pumpkin_side' },
});
blockDef({
  id: B.JACK_O_LANTERN, name: 'jack_o_lantern', label: "Jack o'Lantern", hardness: 1, tool: 'axe', sound: 'wood',
  faces: { top: 'pumpkin_top', bottom: 'pumpkin_top', sides: 'pumpkin_side', front: 'jack_o_lantern' },
});
blockDef({
  id: B.MELON, name: 'melon', label: 'Melon', hardness: 1, tool: 'axe', sound: 'wood',
  faces: { top: 'melon_top', bottom: 'melon_top', sides: 'melon_side' },
  drop: { id: I.MELON_SLICE, min: 3, max: 7 },
});
for (const [id, name, label, tile, seeds] of [
  [B.PUMPKIN_STEM, 'pumpkin_stem', 'Pumpkin Stem', 'pumpkin_stem', I.PUMPKIN_SEEDS],
  [B.MELON_STEM, 'melon_stem', 'Melon Stem', 'melon_stem', I.MELON_SEEDS],
] as [number, string, string, string, number][]) {
  blockDef({
    id, name, label, hardness: 0, sound: 'grass', solid: false, opaque: false, occludes: false,
    faces: { top: tile, bottom: tile, sides: tile }, drop: { id: seeds, min: 1, max: 1 },
  });
}

/** Wool colours: [block, dye, name stem, label, tint]. */
export const WOOL_COLORS: [number, number, string, string, string][] = [
  [B.RED_WOOL, I.RED_DYE, 'red', 'Red', '#b02e26'],
  [B.ORANGE_WOOL, I.ORANGE_DYE, 'orange', 'Orange', '#f9801d'],
  [B.YELLOW_WOOL, I.YELLOW_DYE, 'yellow', 'Yellow', '#fed83d'],
  [B.LIME_WOOL, I.LIME_DYE, 'lime', 'Lime', '#80c71f'],
  [B.CYAN_WOOL, I.CYAN_DYE, 'cyan', 'Cyan', '#169c9c'],
  [B.BLUE_WOOL, I.BLUE_DYE, 'blue', 'Blue', '#3c44aa'],
  [B.PURPLE_WOOL, I.PURPLE_DYE, 'purple', 'Purple', '#8932b8'],
  [B.BLACK_WOOL, I.BLACK_DYE, 'black', 'Black', '#1d1d21'],
];
for (const [id, dye, stem, label] of WOOL_COLORS) {
  blockDef({
    id, name: `${stem}_wool`, label: `${label} Wool`, hardness: 0.8, sound: 'grass',
    faces: { top: `${stem}_wool`, bottom: `${stem}_wool`, sides: `${stem}_wool` },
  });
  itemDef({ id: dye, name: `${stem}_dye`, label: `${label} Dye`, sprite: `${stem}_dye` });
}

// garden plants (crossed billboards)
for (const [id, name, label] of [
  [B.CORNFLOWER, 'cornflower', 'Cornflower'], [B.ALLIUM, 'allium', 'Allium'],
  [B.OXEYE_DAISY, 'oxeye_daisy', 'Oxeye Daisy'],
  [B.BROWN_MUSHROOM, 'brown_mushroom', 'Brown Mushroom'], [B.RED_MUSHROOM, 'red_mushroom', 'Red Mushroom'],
] as [number, string, string][]) {
  blockDef({
    id, name, label, hardness: 0, sound: 'grass', solid: false, opaque: false, occludes: false,
    faces: { top: name, bottom: name, sides: name },
  });
}

// --- shaped blocks (see shapeBoxes + Mesher.emitShaped) -----------------------
blockDef({
  id: B.LANTERN, name: 'lantern', label: 'Lantern', hardness: 1.5, tool: 'pickaxe', sound: 'stone',
  solid: false, opaque: false, occludes: false,
  faces: { top: 'lantern', bottom: 'lantern', sides: 'lantern' },
});
blockDef({
  id: B.GLASS_PANE, name: 'glass_pane', label: 'Glass Pane', hardness: 0.3, sound: 'glass',
  opaque: false, occludes: false, drop: null,
  faces: { top: 'glass_pane_top', bottom: 'glass_pane_top', sides: 'glass' },
});
blockDef({
  id: B.OAK_FENCE, name: 'oak_fence', label: 'Oak Fence', hardness: 2, tool: 'axe', sound: 'wood', fuel: 15,
  opaque: false, occludes: false,
  faces: { top: 'planks', bottom: 'planks', sides: 'planks' },
});
blockDef({
  id: B.FENCE_GATE, name: 'oak_fence_gate', label: 'Oak Fence Gate', hardness: 2, tool: 'axe', sound: 'wood', fuel: 15,
  opaque: false, occludes: false,
  faces: { top: 'planks', bottom: 'planks', sides: 'planks' },
});
// Nether-wood fences + gates: same models, fireproof (no fuel, don't burn)
for (const [fence, gate, stem, label] of [
  [B.CRIMSON_FENCE, B.CRIMSON_FENCE_GATE, 'crimson', 'Crimson'],
  [B.WARPED_FENCE, B.WARPED_FENCE_GATE, 'warped', 'Warped'],
] as [number, number, string, string][]) {
  const t = `${stem}_planks`;
  blockDef({
    id: fence, name: `${stem}_fence`, label: `${label} Fence`, hardness: 2, tool: 'axe', sound: 'wood',
    opaque: false, occludes: false, faces: { top: t, bottom: t, sides: t },
  });
  blockDef({
    id: gate, name: `${stem}_fence_gate`, label: `${label} Fence Gate`, hardness: 2, tool: 'axe', sound: 'wood',
    opaque: false, occludes: false, faces: { top: t, bottom: t, sides: t },
  });
}
/** Every fence post / fence gate (they all join each other). */
export const FENCE_IDS = new Set<number>([B.OAK_FENCE, B.CRIMSON_FENCE, B.WARPED_FENCE]);
export const GATE_IDS = new Set<number>([B.FENCE_GATE, B.CRIMSON_FENCE_GATE, B.WARPED_FENCE_GATE]);

/** Slab/stair material table: [slab, stairs | 0, full block, tile top, tile side, label, tool]. */
export const SLAB_KINDS: [number, number, number, string, string, string, 'pickaxe' | 'axe'][] = [
  [B.COBBLE_SLAB, B.COBBLE_STAIRS, B.COBBLE, 'cobble', 'cobble', 'Cobblestone', 'pickaxe'],
  [B.STONE_SLAB, 0, B.SMOOTH_STONE, 'smooth_stone', 'smooth_stone_slab_side', 'Smooth Stone', 'pickaxe'],
  [B.OAK_SLAB, B.OAK_STAIRS, B.PLANKS, 'planks', 'planks', 'Oak', 'axe'],
  [B.STONE_BRICK_SLAB, B.STONE_BRICK_STAIRS, B.STONE_BRICKS, 'stone_bricks', 'stone_bricks', 'Stone Brick', 'pickaxe'],
  [B.BRICK_SLAB, B.BRICK_STAIRS, B.BRICKS, 'bricks', 'bricks', 'Brick', 'pickaxe'],
  [B.SANDSTONE_SLAB, 0, B.SANDSTONE, 'sandstone_top', 'sandstone_side', 'Sandstone', 'pickaxe'],
  [B.CRIMSON_SLAB, B.CRIMSON_STAIRS, B.CRIMSON_PLANKS, 'crimson_planks', 'crimson_planks', 'Crimson', 'axe'],
  [B.WARPED_SLAB, B.WARPED_STAIRS, B.WARPED_PLANKS, 'warped_planks', 'warped_planks', 'Warped', 'axe'],
];
for (const [slab, stairs, , top, side, label, tool] of SLAB_KINDS) {
  const wood = tool === 'axe';
  const netherWood = label === 'Crimson' || label === 'Warped'; // fireproof: not a fuel
  const common = {
    hardness: 2, tool, minTier: wood ? undefined : 2, sound: (wood ? 'wood' : 'stone') as SoundClass,
    opaque: false, occludes: false, ...(wood && !netherWood ? { fuel: 7 } : {}),
  };
  blockDef({
    id: slab, name: `${label.toLowerCase().replace(/ /g, '_')}_slab`, label: `${label} Slab`, ...common,
    faces: { top, bottom: top, sides: side },
  });
  if (stairs) {
    blockDef({
      id: stairs, name: `${label.toLowerCase().replace(/ /g, '_')}_stairs`, label: `${label} Stairs`, ...common,
      faces: { top, bottom: top, sides: side },
    });
  }
}

blockDef({
  id: B.ANVIL, name: 'anvil', label: 'Anvil', hardness: 5, tool: 'pickaxe', minTier: 2, sound: 'stone',
  opaque: false, occludes: false,
  faces: { top: 'anvil_top', bottom: 'anvil', sides: 'anvil' },
});
blockDef({
  id: B.ENCHANTING_TABLE, name: 'enchanting_table', label: 'Enchanting Table', hardness: 5, tool: 'pickaxe', minTier: 2,
  sound: 'stone', opaque: false, occludes: false,
  faces: { top: 'enchanting_table_top', bottom: 'obsidian', sides: 'enchanting_table_side' },
});
blockDef({
  id: B.BARREL, name: 'barrel', label: 'Barrel', hardness: 2.5, tool: 'axe', sound: 'wood', fuel: 15,
  faces: { top: 'barrel_top', bottom: 'barrel_bottom', sides: 'barrel_side' },
});
blockDef({
  id: B.CAMPFIRE, name: 'campfire', label: 'Campfire', hardness: 2, tool: 'axe', sound: 'wood',
  opaque: false, occludes: false,
  faces: { top: 'campfire_log', bottom: 'campfire_log', sides: 'campfire_log' },
  drop: { id: I.COAL, min: 1, max: 2 },
});
blockDef({
  id: B.CAKE, name: 'cake', label: 'Cake', hardness: 0.5, sound: 'grass', stack: 1,
  opaque: false, occludes: false, drop: null,
  faces: { top: 'cake_top', bottom: 'cake_bottom', sides: 'cake_side' },
});
blockDef({
  id: B.FLOWER_POT, name: 'flower_pot', label: 'Flower Pot', hardness: 0, sound: 'stone',
  opaque: false, occludes: false,
  faces: { top: 'flower_pot', bottom: 'flower_pot', sides: 'flower_pot' },
});
blockDef({
  id: B.COMPOSTER, name: 'composter', label: 'Composter', hardness: 0.6, tool: 'axe', sound: 'wood', fuel: 15,
  opaque: false, occludes: false,
  faces: { top: 'composter_top', bottom: 'composter_bottom', sides: 'composter_side' },
});

// --- items --------------------------------------------------------------------
itemDef({ id: I.CLAY_BALL, name: 'clay_ball', label: 'Clay Ball', sprite: 'clay_ball' });
itemDef({ id: I.BRICK, name: 'brick', label: 'Brick', sprite: 'brick' });
itemDef({ id: I.SNOWBALL, name: 'snowball', label: 'Snowball', sprite: 'snowball', stack: 16 });
itemDef({ id: I.SUGAR, name: 'sugar', label: 'Sugar', sprite: 'sugar' });
itemDef({ id: I.COOKIE, name: 'cookie', label: 'Cookie', sprite: 'cookie', food: 2, sat: 0.4 });
itemDef({ id: I.PUMPKIN_PIE, name: 'pumpkin_pie', label: 'Pumpkin Pie', sprite: 'pumpkin_pie', food: 8, sat: 4.8 });
itemDef({ id: I.MELON_SLICE, name: 'melon_slice', label: 'Melon Slice', sprite: 'melon_slice', food: 2, sat: 1.2 });
itemDef({ id: I.PUMPKIN_SEEDS, name: 'pumpkin_seeds', label: 'Pumpkin Seeds', sprite: 'pumpkin_seeds' });
itemDef({ id: I.MELON_SEEDS, name: 'melon_seeds', label: 'Melon Seeds', sprite: 'melon_seeds' });
itemDef({ id: I.MUSHROOM_STEW, name: 'mushroom_stew', label: 'Mushroom Stew', sprite: 'mushroom_stew', food: 6, sat: 7.2, stack: 1 });
itemDef({ id: I.GLISTERING_MELON, name: 'glistering_melon_slice', label: 'Glistering Melon Slice', sprite: 'glistering_melon' });
itemDef({ id: I.GLASS_BOTTLE, name: 'glass_bottle', label: 'Glass Bottle', sprite: 'glass_bottle', stack: 16 });
itemDef({ id: I.WATER_BOTTLE, name: 'water_bottle', label: 'Water Bottle', sprite: 'water_bottle', stack: 1, alwaysEdible: true });
itemDef({ id: I.EXPERIENCE_BOTTLE, name: 'experience_bottle', label: "Bottle o' Enchanting", sprite: 'experience_bottle', alwaysEdible: true });

/** Potions: drink (hold right-click) for a timed effect. [id, stem, label, colour]. */
export const POTIONS: [number, string, string, string][] = [
  [I.POTION_HEALING, 'healing', 'Potion of Healing', '#f82423'],
  [I.POTION_SWIFTNESS, 'swiftness', 'Potion of Swiftness', '#7cafc6'],
  [I.POTION_NIGHT_VISION, 'night_vision', 'Potion of Night Vision', '#1f1fa1'],
  [I.POTION_WATER_BREATHING, 'water_breathing', 'Potion of Water Breathing', '#2e5299'],
  [I.POTION_FIRE_RESISTANCE, 'fire_resistance', 'Potion of Fire Resistance', '#e49a3a'],
  [I.POTION_STRENGTH, 'strength', 'Potion of Strength', '#932423'],
  [I.POTION_LEAPING, 'leaping', 'Potion of Leaping', '#22ff4c'],
  [I.POTION_REGENERATION, 'regeneration', 'Potion of Regeneration', '#cd5cab'],
];
for (const [id, stem, label] of POTIONS) {
  itemDef({ id, name: `potion_${stem}`, label, sprite: `potion_${stem}`, stack: 1, alwaysEdible: true });
}
export function isPotion(id: number): boolean { return id >= I.POTION_HEALING && id <= I.POTION_REGENERATION; }
/** Drinkables (potions, bottles, milk) are sipped rather than chewed. */
export function isDrink(id: number): boolean {
  return isPotion(id) || id === I.FLOWER_TEA || id === I.HONEY_BOTTLE || id === I.MAPLE_SYRUP || id === I.WATER_BOTTLE || id === I.EXPERIENCE_BOTTLE || id === I.MILK_BUCKET;
}

itemDef({ id: I.MAP, name: 'map', label: 'Explorer Map', sprite: 'map', stack: 1 });
itemDef({ id: I.RECOVERY_COMPASS, name: 'recovery_compass', label: 'Recovery Compass', sprite: 'recovery_compass', stack: 1 });
itemDef({
  id: I.GLIDER, name: 'glider', label: 'Glider', sprite: 'glider', stack: 1, durability: 432,
  armor: { slot: ARMOR_CHEST, points: 0 },
});
itemDef({ id: I.FIREWORK_ROCKET, name: 'firework_rocket', label: 'Firework Rocket', sprite: 'firework_rocket' });
itemDef({ id: I.WARP_PEARL, name: 'warp_pearl', label: 'Warp Pearl', sprite: 'warp_pearl', stack: 16 });

// nether mob drops
itemDef({ id: I.BLAZE_ROD, name: 'blaze_rod', label: 'Wick', sprite: 'blaze_rod', fuel: 120 });
itemDef({ id: I.BLAZE_POWDER, name: 'blaze_powder', label: 'Tinder', sprite: 'blaze_powder' });
itemDef({ id: I.MAGMA_CREAM, name: 'magma_cream', label: 'Crab Tallow', sprite: 'magma_cream' });
itemDef({ id: I.GOLD_NUGGET, name: 'gold_nugget', label: 'Gold Nugget', sprite: 'gold_nugget' });
itemDef({ id: I.GHAST_TEAR, name: 'ghast_tear', label: 'Ghast Tear', sprite: 'ghast_tear' });
itemDef({ id: I.WITHER_SKULL, name: 'wither_skeleton_skull', label: 'Wither Skeleton Skull', sprite: 'wither_skull' });

// --- block metadata + shapes ---------------------------------------------------
// Shaped blocks keep a small per-block value in world.bedFacings (the generic
// "facing/meta" map that is already persisted per dimension and shipped to the
// mesh worker): stair facing (+4 = upside down), slab half (1 = top), lantern
// hanging (1), cake slices eaten, flower-pot plant id, composter level, jack
// o'lantern / anvil / campfire facing. Fence gates keep open+facing in doorStates.

export const SLAB_IDS = new Set<number>(SLAB_KINDS.map((k) => k[0]));
export const STAIR_IDS = new Set<number>(SLAB_KINDS.map((k) => k[1]).filter((id) => id !== 0));
/** Full block a slab doubles into when a second slab is laid on it. */
export function slabFullBlock(slab: number): number {
  return SLAB_KINDS.find((k) => k[0] === slab)?.[2] ?? slab;
}

/** Non-cube blocks drawn by Mesher.emitShaped (with collision from shapeBoxes). */
export const SHAPED = new Set<number>([
  ...SLAB_IDS, ...STAIR_IDS,
  B.LANTERN, B.GLASS_PANE, ...FENCE_IDS, ...GATE_IDS, B.ANVIL, B.ENCHANTING_TABLE,
  B.CAMPFIRE, B.CAKE, B.FLOWER_POT, B.COMPOSTER, B.JACK_O_LANTERN,
]);
/** Blocks whose meta entry must be dropped when they are removed. */
export const META_BLOCKS = new Set<number>([...SHAPED]);

/** Fences join fences, gates and full solid blocks; panes join panes, glass and full solid blocks. */
export function connectsTo(self: number, other: number): boolean {
  if (other === B.AIR || !hasDef(other)) return false;
  if (self === B.GLASS_PANE) return other === B.GLASS_PANE || other === B.GLASS || (def(other).opaque && def(other).solid);
  return FENCE_IDS.has(other) || GATE_IDS.has(other) || (def(other).opaque && def(other).solid);
}

/** Axis-aligned box in block-local units: x0, y0, z0, x1, y1, z1. */
export type Box = [number, number, number, number, number, number];
const P16 = 1 / 16;

/** Stair boxes: the lower (or upper, upside-down) slab plus the raised step
 *  on the `facing` side (0 = -z, 1 = -x, 2 = +z, 3 = +x). */
function stairBoxes(meta: number): Box[] {
  const f = meta & 3, flip = (meta & 4) !== 0;
  const base: Box = flip ? [0, 0.5, 0, 1, 1, 1] : [0, 0, 0, 1, 0.5, 1];
  const y0 = flip ? 0 : 0.5, y1 = flip ? 0.5 : 1;
  const step: Box =
    f === 0 ? [0, y0, 0, 1, y1, 0.5] :
    f === 1 ? [0, y0, 0, 0.5, y1, 1] :
    f === 2 ? [0, y0, 0.5, 1, y1, 1] : [0.5, y0, 0, 1, y1, 1];
  return [base, step];
}

/** Fence/pane: a centre post plus an arm toward each connected side
 *  (conn bits: 1 = -z, 2 = +z, 4 = -x, 8 = +x). */
function postBoxes(r: number, h: number, conn: number): Box[] {
  const a = 0.5 - r, b = 0.5 + r;
  const out: Box[] = [[a, 0, a, b, h, b]];
  if (conn & 1) out.push([a, 0, 0, b, h, a]);
  if (conn & 2) out.push([a, 0, b, b, h, 1]);
  if (conn & 4) out.push([0, 0, a, a, h, b]);
  if (conn & 8) out.push([b, 0, a, 1, h, b]);
  return out;
}

/**
 * Collision boxes of a shaped block, or null for a plain full cube. `meta` is
 * the block's bedFacings value, `conn` the fence/pane connection mask and
 * `open` whether a fence gate stands open. `collide` = physics boxes (fences
 * stand 1.5 tall there); otherwise the visual/outline extent.
 */
export function shapeBoxes(id: number, meta: number, conn: number, open: boolean, collide: boolean): Box[] | null {
  if (SLAB_IDS.has(id)) return [meta === 1 ? [0, 0.5, 0, 1, 1, 1] : [0, 0, 0, 1, 0.5, 1]];
  if (STAIR_IDS.has(id)) return stairBoxes(meta);
  if (FENCE_IDS.has(id)) return postBoxes(2 * P16, collide ? 1.5 : 1, conn);
  if (GATE_IDS.has(id)) {
    if (open && collide) return [];
    const alongX = (meta & 1) === 0; // facing north/south: the gate spans x
    const h = collide ? 1.5 : 1;
    return [alongX ? [0, 0, 7 * P16, 1, h, 9 * P16] : [7 * P16, 0, 0, 9 * P16, h, 1]];
  }
  switch (id) {
    case B.GLASS_PANE: return postBoxes(P16, 1, conn);
    case B.LANTERN: case B.SOUL_LANTERN: return meta === 1
      ? [[5 * P16, 1 * P16, 5 * P16, 11 * P16, 10 * P16, 11 * P16]]
      : [[5 * P16, 0, 5 * P16, 11 * P16, 9 * P16, 11 * P16]];
    case B.ANVIL: return (meta & 1) === 0
      ? [[0, 0, 3 * P16, 1, 1, 13 * P16]]
      : [[3 * P16, 0, 0, 13 * P16, 1, 1]];
    case B.ENCHANTING_TABLE: return [[0, 0, 0, 1, 0.75, 1]];
    case B.CAMPFIRE: return [[0, 0, 0, 1, 7 * P16, 1]];
    case PET_BED: return bedShape(collide);
    case B.CAKE: return [[(1 + 2 * Math.min(6, meta)) * P16, 0, P16, 15 * P16, 0.5, 15 * P16]];
    case B.FLOWER_POT: return [[5 * P16, 0, 5 * P16, 11 * P16, 6 * P16, 11 * P16]];
    case B.DAYLIGHT_DETECTOR: return [[0, 0, 0, 1, 6 * P16, 1]];
    case B.PAPER_LANTERN: case B.BLUE_PAPER_LANTERN: return [[3 * P16, 1 * P16, 3 * P16, 13 * P16, 15 * P16, 13 * P16]];
    case B.STONE_LANTERN: return [[2 * P16, 0, 2 * P16, 14 * P16, 1, 14 * P16]];
    case B.BAMBOO: return [[5 * P16, 0, 5 * P16, 11 * P16, 1, 11 * P16]];
    case B.LOTUS_PAD: case B.LOTUS_FLOWER: return [[P16, 0, P16, 15 * P16, P16 / 4, 15 * P16]];
    case B.PINK_PETALS: case B.LEAF_LITTER: case B.MOSS_CARPET: return [[0, 0, 0, 1, P16, 1]];
    case B.LARGE_GRASS: return [[2 * P16, 0, 2 * P16, 14 * P16, 1, 14 * P16]];
    default: return echoBoxes(id, meta, collide); // (what beaten rifts bring: echoes/shapes.ts)
  }
}

export function def(id: number): Def {
  const d = DEFS.get(id);
  if (!d) throw new Error(`Unknown id ${id}`);
  return d;
}
export function hasDef(id: number): boolean { return DEFS.has(id); }
export function allDefs(): Def[] { return [...DEFS.values()]; }

/** Mobs a catcher can capture: every hostile mob. Peaceful animals are tamed
 *  or bred instead, so throwing a catcher at one just bounces off. */
export const CAPTURABLE = new Set<string>([
  'zombie', 'skeleton', 'spider', 'creeper',
  'cinderling', 'ashstalker', 'emberghast', 'phantom',
  'piglin', 'zombified_piglin', 'hoglin', 'blaze', 'wither_skeleton', 'magma_cube',
  ...NEW_CAPTURABLE,
]);

/** Friendly label for a captured mob kind. */
export function mobLabel(kind: string): string {
  const m: Record<string, string> = {
    zombie: 'Shanxiao', skeleton: 'Yu', spider: 'Xizhu', creeper: 'Huodou',
    cinderling: 'Cinderling', ashstalker: 'Ashstalker',
    emberghast: 'Emberghast', phantom: 'Gudiao',
    piglin: 'Piglin', zombified_piglin: 'Zombified Piglin', hoglin: 'Hoglin', strider: 'Strider',
    blaze: 'Blaze', wither_skeleton: 'Wither Skeleton', magma_cube: 'Magma Cube',
  };
  return m[kind] ?? MOB_LABELS[kind] ?? kind;
}

/** Resolve the sprite name for a stack: filled catchers show a per-mob sprite. */
export function spriteNameFor(id: number, mob?: string): string | undefined {
  const d = def(id);
  if (id === I.MOB_CATCHER_FILLED && mob && CAPTURABLE.has(mob)) return `mob_catcher_filled_${mob}`;
  return d.sprite;
}

export function isSolid(id: number): boolean { return id !== B.AIR && def(id).solid; }
export function isOpaque(id: number): boolean { return id !== B.AIR && def(id).opaque; }
export function isLiquid(id: number): boolean { return id === B.WATER || id === B.LAVA; }
export function occludes(id: number): boolean { return id !== B.AIR && def(id).occludes; }

/** Upper bound (exclusive) on block ids: chunks store u16 ids, and the per-id
 *  lookup tables below (and the mesher's) are sized to this. Blocks use 1-99,
 *  200-299, 400-499 and 1000-4095; items use 100-199, 300-399 and 500-999. */
export const ID_LIMIT = 4096;

/** Fast lookup tables for the mesher hot path (avoid per-face def() Map.gets). */
export const OPAQUE_LUT = new Uint8Array(ID_LIMIT);
export const OCCLUDE_LUT = new Uint8Array(ID_LIMIT);
for (const d of DEFS.values()) {
  if (d.block && d.opaque) OPAQUE_LUT[d.id] = 1;
  if (d.id !== B.AIR && d.occludes) OCCLUDE_LUT[d.id] = 1;
}

export const GRAVITY_BLOCKS = new Set<number>([B.SAND, B.GRAVEL]);

/** Rendered as two crossed billboards instead of a cube. */
export const CROSS_BLOCKS = new Set<number>([
  B.POPPY, B.DANDELION, B.TALL_GRASS, B.SUGAR_CANE,
  B.WHEAT_0, B.WHEAT_1, B.WHEAT_2, B.SAPLING,
  B.CARROT_0, B.CARROT_1, B.CARROT_2,
  B.POTATO_0, B.POTATO_1, B.POTATO_2,
  B.BEETROOT_0, B.BEETROOT_1, B.BEETROOT_2,
  B.FIRE,
  B.CORNFLOWER, B.ALLIUM, B.OXEYE_DAISY, B.BROWN_MUSHROOM, B.RED_MUSHROOM,
  B.PUMPKIN_STEM, B.MELON_STEM,
]);

/** Of those, the ones that stand in rows (Mesher.emitCrop). */
export const CROPS = new Set<number>([
  B.WHEAT_0, B.WHEAT_1, B.WHEAT_2, B.CARROT_0, B.CARROT_1, B.CARROT_2,
  B.POTATO_0, B.POTATO_1, B.POTATO_2, B.BEETROOT_0, B.BEETROOT_1, B.BEETROOT_2,
]);

/** How readily a block burns: `burn` = chance of being consumed by adjacent
 *  fire, `catch` = how eagerly flames leap into the air next to it (vanilla's
 *  flammability / encouragement, scaled 0..100). */
export const FLAMMABLE = new Map<number, { burn: number; catch: number }>([
  [B.PLANKS, { burn: 20, catch: 5 }],
  [B.LOG, { burn: 5, catch: 5 }], [B.BIRCH_LOG, { burn: 5, catch: 5 }],
  [B.SPRUCE_LOG, { burn: 5, catch: 5 }], [B.JUNGLE_LOG, { burn: 5, catch: 5 }],
  [B.LEAVES, { burn: 60, catch: 30 }], [B.BIRCH_LEAVES, { burn: 60, catch: 30 }],
  [B.SPRUCE_LEAVES, { burn: 60, catch: 30 }], [B.JUNGLE_LEAVES, { burn: 60, catch: 30 }],
  [B.WOOL, { burn: 60, catch: 30 }],
  [B.TABLE, { burn: 20, catch: 5 }], [B.LADDER, { burn: 20, catch: 5 }], [B.TRAPDOOR, { burn: 20, catch: 5 }],
  [B.TNT, { burn: 100, catch: 15 }],
  [B.TALL_GRASS, { burn: 100, catch: 60 }], [B.POPPY, { burn: 100, catch: 60 }],
  [B.DANDELION, { burn: 100, catch: 60 }], [B.SAPLING, { burn: 100, catch: 60 }],
  [B.BOOKSHELF, { burn: 30, catch: 20 }], [B.HAY_BALE, { burn: 60, catch: 20 }],
  [B.COAL_BLOCK, { burn: 5, catch: 5 }],
  [B.OAK_FENCE, { burn: 20, catch: 5 }], [B.FENCE_GATE, { burn: 20, catch: 5 }],
  [B.OAK_SLAB, { burn: 20, catch: 5 }], [B.OAK_STAIRS, { burn: 20, catch: 5 }],
  [B.BARREL, { burn: 20, catch: 5 }], [B.COMPOSTER, { burn: 20, catch: 5 }],
  [B.CORNFLOWER, { burn: 100, catch: 60 }], [B.ALLIUM, { burn: 100, catch: 60 }],
  [B.OXEYE_DAISY, { burn: 100, catch: 60 }],
  ...WOOL_COLORS.map(([id]) => [id, { burn: 60, catch: 30 }] as [number, { burn: number; catch: number }]),
]);

/** Blocks that pop off when the block under them is removed.
 *  Sugar cane and cactus may also stack on themselves. */
export const FLOOR_BLOCKS = new Set<number>([
  B.TORCH, B.POPPY, B.DANDELION, B.TALL_GRASS, B.SUGAR_CANE, B.CACTUS,
  B.WHEAT_0, B.WHEAT_1, B.WHEAT_2, B.SAPLING,
  B.CARROT_0, B.CARROT_1, B.CARROT_2,
  B.POTATO_0, B.POTATO_1, B.POTATO_2,
  B.BEETROOT_0, B.BEETROOT_1, B.BEETROOT_2,
  B.REDSTONE_WIRE, B.PRESSURE_PLATE,
  B.CORNFLOWER, B.ALLIUM, B.OXEYE_DAISY, B.BROWN_MUSHROOM, B.RED_MUSHROOM,
  B.PUMPKIN_STEM, B.MELON_STEM, B.CAKE, B.FLOWER_POT,
]);
export const SELF_STACKING = new Set<number>([B.SUGAR_CANE, B.CACTUS]);

/** Atlas tiles whose faces take the per-biome grass/foliage tint. */
export const TINTED_TILES = new Set<string>([
  'grass_top', 'grass_rise', 'grass_lip', 'leaves', 'birch_leaves', 'tall_grass',
]);

/** Can the held item harvest drops from this block (tool-tier gate)? */
export function canHarvest(blockId: number, heldId: number): boolean {
  const bd = def(blockId);
  if (!bd.minTier) return true;
  if (heldId && hasDef(heldId)) {
    const ti = def(heldId).toolInfo;
    if (ti && bd.tool && ti.kind === bd.tool && ti.tier >= bd.minTier) return true;
  }
  return false;
}

/** Every leaf block: shears and swords cut through these quickly. */
export const LEAF_BLOCKS = new Set<number>([B.LEAVES, B.BIRCH_LEAVES, B.SPRUCE_LEAVES, B.JUNGLE_LEAVES]);

/** Mining-speed multiplier a held item applies to a block (1 = bare hand). */
export function toolSpeed(blockId: number, heldId: number): number {
  if (!heldId || !hasDef(heldId)) return 1;
  const ti = def(heldId).toolInfo;
  if (!ti) return 1;
  // shears: leaves in a snap, wool quickly (vanilla 15x / 5x)
  if (ti.kind === 'shears') return LEAF_BLOCKS.has(blockId) ? 15 : def(blockId).name.endsWith('_wool') ? 5 : 1;
  // a sword hacks through foliage a little faster than a fist
  if (ti.kind === 'sword') return LEAF_BLOCKS.has(blockId) ? 1.5 : 1;
  const bd = def(blockId);
  return bd.tool && ti.kind === bd.tool ? ti.speed ?? ti.tier : 1;
}

/** Seconds to break `blockId` while holding `heldId` (0 = empty hand). */
export function breakTime(blockId: number, heldId: number): number {
  const bd = def(blockId);
  if (bd.hardness < 0) return Infinity;
  if (!canHarvest(blockId, heldId)) return bd.hardness * 5; // wrong tool tier
  return (bd.hardness * 1.5) / toolSpeed(blockId, heldId);
}

export function attackDamage(heldId: number): number {
  if (heldId && hasDef(heldId)) {
    const ti = def(heldId).toolInfo;
    if (ti) return ti.damage;
  }
  return 1;
}

/** Seconds for a swing to recharge to full strength (vanilla 1.9 attack speed):
 *  fists are quick, swords brisk, axes slow and heavy. */
export function attackCooldown(heldId: number): number {
  if (!heldId || !hasDef(heldId)) return 0.25;
  const ti = def(heldId).toolInfo;
  if (!ti) return 0.25;
  switch (ti.kind) {
    case 'sword': return heldId === 923 ? 0.8 : 0.625; // (the pin lance is long and slow)
    case 'axe': return ti.tier >= 8 ? 1.0 : ti.tier >= 6 ? 1.1 : 1.25;
    case 'pickaxe': return 0.83;
    case 'shovel': return 1.0;
    case 'hoe': return 1.0;
    default: return 0.25;
  }
}

/** Swing strength multiplier for a swing charged to `charge` (0..1). */
export function attackStrength(charge: number): number {
  const c = Math.max(0, Math.min(1, charge));
  return 0.2 + c * c * 0.8;
}

// --- enchantments ------------------------------------------------------------

/** Enchantments an enchanting table can roll: id, label, max level and what
 *  item it can go on. Stored per stack as SlotData.ench ({ id: level }). */
export interface EnchantDef { id: string; label: string; max: number; fits: (d: Def) => boolean }
const TOOLS_DIG = new Set<ToolKind>(['pickaxe', 'axe', 'shovel', 'hoe', 'shears']);
export const ENCHANTS: EnchantDef[] = [
  { id: 'sharpness', label: 'Sharpness', max: 5, fits: (d) => d.toolInfo?.kind === 'sword' || d.toolInfo?.kind === 'axe' },
  { id: 'knockback', label: 'Knockback', max: 2, fits: (d) => d.toolInfo?.kind === 'sword' },
  { id: 'efficiency', label: 'Efficiency', max: 5, fits: (d) => !!d.toolInfo && TOOLS_DIG.has(d.toolInfo.kind) },
  { id: 'fortune', label: 'Fortune', max: 3, fits: (d) => d.toolInfo?.kind === 'pickaxe' },
  { id: 'power', label: 'Power', max: 5, fits: (d) => !!d.bow },
  { id: 'protection', label: 'Protection', max: 4, fits: (d) => !!d.armor && d.armor.points > 0 },
  { id: 'feather_falling', label: 'Feather Falling', max: 4, fits: (d) => d.armor?.slot === ARMOR_FEET },
  { id: 'respiration', label: 'Respiration', max: 3, fits: (d) => d.armor?.slot === ARMOR_HEAD },
  { id: 'unbreaking', label: 'Unbreaking', max: 3, fits: (d) => !!d.durability },
];
export const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V'];
export function enchantLabel(id: string, level: number): string {
  const e = ENCHANTS.find((x) => x.id === id);
  return `${e?.label ?? id} ${ROMAN[level] ?? level}`;
}
/** Enchantments that can go on this item (empty = not enchantable). */
export function enchantsFor(itemId: number): EnchantDef[] {
  if (!hasDef(itemId)) return [];
  const d = def(itemId);
  return ENCHANTS.filter((e) => e.fits(d));
}
/** Level of `ench` on a stack (0 if absent). */
export function enchLevel(slot: { ench?: Record<string, number> } | null | undefined, ench: string): number {
  return slot?.ench?.[ench] ?? 0;
}

/** What an anvil mends an item with (one unit restores a quarter of it). */
export function repairMaterial(itemId: number): number {
  if (!hasDef(itemId)) return 0;
  const n = def(itemId).name;
  if (n.startsWith('wooden_') || n === 'bow' || n === 'shield' || n === 'fishing_rod') return B.PLANKS;
  if (n === 'tide_glass_bow') return 740; // tide glass (nether/ids.ts)
  if (n === 'molten_cloak') return 744; // its own scales
  if (n === 'tile_boots') return B.ROOF_TILES;
  if (n === 'straw_cloak') return I.WHEAT;
  if (n === 'pocket_watch') return I.GOLD_INGOT;
  if (n === 'pin_lance') return I.IRON_INGOT;
  if (n.startsWith('stone_')) return B.COBBLE;
  if (n.startsWith('copper_')) return I.COPPER_INGOT;
  if (n === 'turtle_helmet') return I.TURTLE_SCUTE;
  if (n === 'paper_fan') return I.PAPER;
  if (n.startsWith('iron_') || n === 'shears' || n === 'flint_and_steel') return I.IRON_INGOT;
  if (n.startsWith('golden_')) return I.GOLD_INGOT;
  if (n.startsWith('diamond_')) return I.DIAMOND;
  if (n.startsWith('netherite_')) return I.NETHERITE_INGOT;
  if (n.startsWith('leather_')) return I.LEATHER;
  if (n.startsWith('rattan_')) return B.VINES;
  if (n === 'glider') return I.FEATHER;
  return 0;
}

/** Saturation a food restores (vanilla values; defaults to food * 0.6). */
export function foodSaturation(id: number): number {
  const d = def(id);
  return d.sat ?? (d.food ?? 0) * 0.6;
}

/** The item a "pick block" (middle click) on this block should grab, or 0. */
export function pickItemFor(blockId: number): number {
  if (DOOR_IDS.has(blockId)) return doorItemFor(blockId);
  switch (blockId) {
    case B.AIR: case B.WATER: case B.LAVA: case B.PORTAL: case B.PISTON_HEAD: return 0;
    case B.FURNACE_LIT: return B.FURNACE;
    case B.CHEST_LOOT: return B.CHEST;
    case B.BED_HEAD: return B.BED;
    case B.REDSTONE_WIRE: return I.REDSTONE;
    case B.REDSTONE_LAMP_LIT: return B.REDSTONE_LAMP;
    case B.REDSTONE_TORCH_OFF: return B.REDSTONE_TORCH;
    case B.WHEAT_0: case B.WHEAT_1: case B.WHEAT_2: return I.SEEDS;
    case B.CARROT_0: case B.CARROT_1: case B.CARROT_2: return I.CARROT;
    case B.POTATO_0: case B.POTATO_1: case B.POTATO_2: return I.POTATO;
    case B.BEETROOT_0: case B.BEETROOT_1: case B.BEETROOT_2: return I.BEETROOT_SEEDS;
    case B.PUMPKIN_STEM: return I.PUMPKIN_SEEDS;
    case B.MELON_STEM: return I.MELON_SEEDS;
    default: return hasDef(blockId) ? blockId : 0;
  }
}

/** Blocks the player can place / that show in the creative panel. */
export const PLACEABLE: number[] = [
  B.GRASS, B.DIRT, B.STONE, B.COBBLE, B.SAND, B.GRAVEL, B.LOG, B.BIRCH_LOG, B.SPRUCE_LOG, B.JUNGLE_LOG,
  B.PLANKS, B.LEAVES, B.BIRCH_LEAVES, B.SPRUCE_LEAVES, B.JUNGLE_LEAVES,
  B.GLASS, B.TABLE, B.FURNACE, B.CHEST, B.TORCH, B.BED, B.TNT,
  B.SANDSTONE, B.STONE_BRICKS, B.WOOL, B.SNOW_GRASS,
  B.POPPY, B.DANDELION, B.TALL_GRASS, B.CACTUS, B.SUGAR_CANE, B.SAPLING, B.FARMLAND,
  B.COAL_ORE, B.IRON_ORE, B.GOLD_ORE, B.DIAMOND_ORE, B.AMETHYST_ORE,
  B.IRON_BLOCK, B.GOLD_BLOCK, B.DIAMOND_BLOCK, B.BEDROCK,
  B.LADDER, B.TRAPDOOR, B.OBSIDIAN,
  B.PORTAL, B.NETHERRACK, B.GLOWSTONE, B.SOUL_SAND, B.QUARTZ_ORE,
  B.MAGMA, B.NETHER_BRICKS,
  B.REDSTONE_WIRE, B.REDSTONE_LAMP, B.LEVER, B.WOODEN_BUTTON, B.STONE_BUTTON,
  B.PISTON, B.STICKY_PISTON, B.PRESSURE_PLATE,
  B.BOOKSHELF, B.HAY_BALE, B.COAL_BLOCK, B.QUARTZ_BLOCK, B.SMOOTH_STONE, B2.EMERALD_BLOCK,
  // building + decoration pass
  B.BRICKS, B.CLAY, B.MOSSY_COBBLE, B.MOSSY_STONE_BRICKS, B.CRACKED_STONE_BRICKS, B.CHISELED_STONE_BRICKS,
  B.TERRACOTTA, B.SNOW_BLOCK, B.ICE, B.PACKED_ICE,
  B.COBBLE_SLAB, B.STONE_SLAB, B.OAK_SLAB, B.STONE_BRICK_SLAB, B.BRICK_SLAB, B.SANDSTONE_SLAB,
  B.OAK_STAIRS, B.COBBLE_STAIRS, B.STONE_BRICK_STAIRS, B.BRICK_STAIRS,
  B.OAK_FENCE, B.FENCE_GATE, B.GLASS_PANE, B.LANTERN,
  B.RED_WOOL, B.ORANGE_WOOL, B.YELLOW_WOOL, B.LIME_WOOL, B.CYAN_WOOL, B.BLUE_WOOL, B.PURPLE_WOOL, B.BLACK_WOOL,
  B.PUMPKIN, B.JACK_O_LANTERN, B.MELON,
  B.CORNFLOWER, B.ALLIUM, B.OXEYE_DAISY, B.BROWN_MUSHROOM, B.RED_MUSHROOM,
  B.BARREL, B.CAMPFIRE, B.ANVIL, B.ENCHANTING_TABLE, B.COMPOSTER, B.FLOWER_POT, B.CAKE,
];

export const CREATIVE_ITEMS: number[] = [
  ...PLACEABLE,
  I.STICK, I.COAL, I.IRON_INGOT, I.GOLD_INGOT, I.DIAMOND,
  I.FLINT, I.FEATHER, I.STRING, I.GUNPOWDER, I.ARROW, I.BOW,
  I.WOOD_PICK, I.WOOD_AXE, I.WOOD_SHOVEL, I.WOOD_SWORD,
  I.STONE_PICK, I.STONE_AXE, I.STONE_SHOVEL, I.STONE_SWORD,
  I.IRON_PICK, I.IRON_AXE, I.IRON_SHOVEL, I.IRON_SWORD,
  I.DIAMOND_PICK, I.DIAMOND_AXE, I.DIAMOND_SHOVEL, I.DIAMOND_SWORD,
  I.PORKCHOP, I.COOKED_PORKCHOP, I.CHICKEN, I.COOKED_CHICKEN,
  I.MUTTON, I.COOKED_MUTTON, I.BEEF, I.COOKED_BEEF, I.ROTTEN_FLESH, I.APPLE,
  I.SEEDS, I.WHEAT, I.BREAD, I.CARROT, I.POTATO, I.BAKED_POTATO,
  I.BEETROOT, I.BEETROOT_SEEDS, I.BOWL, I.BEETROOT_SOUP, I.VEGETABLE_STEW, I.GOLDEN_CARROT,
  I.HOE, I.WOOD_DOOR,
  I.BONE, I.BONE_MEAL, I.EMERALD, I.FISHING_ROD, I.RAW_FISH, I.COOKED_FISH, I.COMPASS, I.CLOCK,
  I.LEATHER, I.SADDLE, I.HORSE_ARMOR,
  I.LEATHER_HELMET, I.LEATHER_CHEST, I.LEATHER_LEGS, I.LEATHER_BOOTS,
  I.IRON_HELMET, I.IRON_CHEST, I.IRON_LEGS, I.IRON_BOOTS,
  I.DIAMOND_HELMET, I.DIAMOND_CHEST, I.DIAMOND_LEGS, I.DIAMOND_BOOTS,
  I.BUCKET, I.WATER_BUCKET, I.LAVA_BUCKET,
  I.FLINT_AND_STEEL, I.QUARTZ, I.REDSTONE, I.NETHER_BRICK,
  I.AMETHYST, I.MOB_CATCHER,
  I.GOLD_PICK, I.GOLD_AXE, I.GOLD_SHOVEL, I.GOLD_SWORD,
  I.GOLD_HELMET, I.GOLD_CHEST, I.GOLD_LEGS, I.GOLD_BOOTS,
  I.SHEARS, I.SHIELD, I.SPYGLASS, I.MILK_BUCKET,
  I.GOLDEN_APPLE, I.ENCHANTED_GOLDEN_APPLE, I.PAPER, I.BOOK,
  // building + decoration pass
  I.CLAY_BALL, I.BRICK, I.SNOWBALL, I.SUGAR, I.COOKIE, I.PUMPKIN_PIE, I.MELON_SLICE, I.GLISTERING_MELON,
  I.PUMPKIN_SEEDS, I.MELON_SEEDS, I.MUSHROOM_STEW,
  I.RED_DYE, I.ORANGE_DYE, I.YELLOW_DYE, I.LIME_DYE, I.CYAN_DYE, I.BLUE_DYE, I.PURPLE_DYE, I.BLACK_DYE,
  I.GLASS_BOTTLE, I.WATER_BOTTLE,
  I.POTION_HEALING, I.POTION_SWIFTNESS, I.POTION_NIGHT_VISION, I.POTION_WATER_BREATHING,
  I.POTION_FIRE_RESISTANCE, I.POTION_STRENGTH, I.POTION_LEAPING, I.POTION_REGENERATION,
  I.EXPERIENCE_BOTTLE, I.MAP, I.RECOVERY_COMPASS, I.GLIDER, I.FIREWORK_ROCKET, I.WARP_PEARL,
];
// nether mob drops
CREATIVE_ITEMS.push(I.BLAZE_ROD, I.BLAZE_POWDER, I.MAGMA_CREAM, I.GOLD_NUGGET, I.GHAST_TEAR, I.WITHER_SKULL);

// =============================================================================
// Nether biome blocks: crimson/warped forests (nylium, stems, wart caps,
// shroomlight, roots + vines), basalt deltas (basalt, blackstone), soul sand
// valleys (soul soil) and the deep-Nether ores. Registered after the tables
// above, so the lookup tables and plant sets are patched in here.
// =============================================================================

blockDef({
  id: B.CRIMSON_NYLIUM, name: 'crimson_nylium', label: 'Crimson Nylium', hardness: 0.4, tool: 'pickaxe', minTier: 2, sound: 'stone',
  faces: { top: 'crimson_nylium_top', bottom: 'netherrack', sides: 'crimson_nylium_side' },
  drop: { id: B.NETHERRACK, min: 1, max: 1 },
});
blockDef({
  id: B.WARPED_NYLIUM, name: 'warped_nylium', label: 'Warped Nylium', hardness: 0.4, tool: 'pickaxe', minTier: 2, sound: 'stone',
  faces: { top: 'warped_nylium_top', bottom: 'netherrack', sides: 'warped_nylium_side' },
  drop: { id: B.NETHERRACK, min: 1, max: 1 },
});
blockDef({
  id: B.CRIMSON_STEM, name: 'crimson_stem', label: 'Crimson Stem', hardness: 2, tool: 'axe', sound: 'wood',
  faces: { top: 'crimson_stem_top', bottom: 'crimson_stem_top', sides: 'crimson_stem_side' },
});
blockDef({
  id: B.WARPED_STEM, name: 'warped_stem', label: 'Warped Stem', hardness: 2, tool: 'axe', sound: 'wood',
  faces: { top: 'warped_stem_top', bottom: 'warped_stem_top', sides: 'warped_stem_side' },
});
blockDef({
  id: B.NETHER_WART_BLOCK, name: 'nether_wart_block', label: 'Nether Wart Block', hardness: 1, tool: 'hoe', sound: 'grass',
  faces: { top: 'nether_wart_block', bottom: 'nether_wart_block', sides: 'nether_wart_block' },
});
blockDef({
  id: B.WARPED_WART_BLOCK, name: 'warped_wart_block', label: 'Warped Wart Block', hardness: 1, tool: 'hoe', sound: 'grass',
  faces: { top: 'warped_wart_block', bottom: 'warped_wart_block', sides: 'warped_wart_block' },
});
blockDef({
  id: B.SHROOMLIGHT, name: 'shroomlight', label: 'Clinker Lamp', hardness: 1, tool: 'hoe', sound: 'grass',
  faces: { top: 'shroomlight', bottom: 'shroomlight', sides: 'shroomlight' },
});
blockDef({
  id: B.BASALT, name: 'basalt', label: 'Basalt', hardness: 1.25, tool: 'pickaxe', minTier: 2, sound: 'stone',
  faces: { top: 'basalt_top', bottom: 'basalt_top', sides: 'basalt_side' },
});
blockDef({
  id: B.BLACKSTONE, name: 'blackstone', label: 'Sootstone', hardness: 1.5, tool: 'pickaxe', minTier: 2, sound: 'stone',
  faces: { top: 'blackstone_top', bottom: 'blackstone_top', sides: 'blackstone' },
});
blockDef({
  id: B.SOUL_SOIL, name: 'soul_soil', label: 'Soul Soil', hardness: 0.5, tool: 'shovel', sound: 'sand',
  faces: { top: 'soul_soil', bottom: 'soul_soil', sides: 'soul_soil' },
});
blockDef({
  // drops gold nuggets once they exist (resolved lazily below), else the odd ingot
  id: B.NETHER_GOLD_ORE, name: 'nether_gold_ore', label: 'Nether Gold Ore', hardness: 3, tool: 'pickaxe', minTier: 2, sound: 'stone',
  faces: { top: 'nether_gold_ore', bottom: 'nether_gold_ore', sides: 'nether_gold_ore' },
});
blockDef({
  id: B.ANCIENT_DEBRIS, name: 'ancient_debris', label: 'Old Grate', hardness: 30, tool: 'pickaxe', minTier: 8, sound: 'stone',
  faces: { top: 'ancient_debris_top', bottom: 'ancient_debris_top', sides: 'ancient_debris_side' },
});
blockDef({
  id: B.CRIMSON_ROOTS, name: 'crimson_roots', label: 'Crimson Roots', hardness: 0, sound: 'grass',
  solid: false, opaque: false, occludes: false,
  faces: { top: 'crimson_roots', bottom: 'crimson_roots', sides: 'crimson_roots' },
});
blockDef({
  id: B.WARPED_ROOTS, name: 'warped_roots', label: 'Warped Roots', hardness: 0, sound: 'grass',
  solid: false, opaque: false, occludes: false,
  faces: { top: 'warped_roots', bottom: 'warped_roots', sides: 'warped_roots' },
});

// Nether wood: planks from a stem (slabs/stairs via SLAB_KINDS, fences/gates
// above). Fireproof like vanilla: no fuel value and never catches.
blockDef({
  id: B.CRIMSON_PLANKS, name: 'crimson_planks', label: 'Crimson Planks', hardness: 2, tool: 'axe', sound: 'wood',
  faces: { top: 'crimson_planks', bottom: 'crimson_planks', sides: 'crimson_planks' },
});
blockDef({
  id: B.WARPED_PLANKS, name: 'warped_planks', label: 'Warped Planks', hardness: 2, tool: 'axe', sound: 'wood',
  faces: { top: 'warped_planks', bottom: 'warped_planks', sides: 'warped_planks' },
});
// vines: the item/icon shows the tip; drops only with shears or 1 in 3 (vineDrops)
blockDef({
  id: B.WEEPING_VINES, name: 'weeping_vines', label: 'Weeping Vines', hardness: 0, sound: 'grass',
  solid: false, opaque: false, occludes: false, drop: null,
  faces: { top: 'weeping_vines_tip', bottom: 'weeping_vines_tip', sides: 'weeping_vines_tip' },
});
blockDef({
  id: B.TWISTING_VINES, name: 'twisting_vines', label: 'Twisting Vines', hardness: 0, sound: 'grass',
  solid: false, opaque: false, occludes: false, drop: null,
  faces: { top: 'twisting_vines_tip', bottom: 'twisting_vines_tip', sides: 'twisting_vines_tip' },
});

// Nether-wood doors + trapdoors: the oak models and behaviour in crimson /
// warped, fireproof (no fuel value, never catches). Door open/facing/hinge
// state lives in world.doorStates exactly like the oak door's.
for (const [lower, upper, trap, item, stem, label] of [
  [B.CRIMSON_DOOR_LOWER, B.CRIMSON_DOOR_UPPER, B.CRIMSON_TRAPDOOR, I.CRIMSON_DOOR, 'crimson', 'Crimson'],
  [B.WARPED_DOOR_LOWER, B.WARPED_DOOR_UPPER, B.WARPED_TRAPDOOR, I.WARPED_DOOR, 'warped', 'Warped'],
] as [number, number, number, number, string, string][]) {
  const planks = `${stem}_planks`;
  blockDef({
    id: lower, name: `${stem}_door_bottom`, label: `${label} Door`, hardness: 1, tool: 'axe', sound: 'wood',
    solid: false, opaque: false, occludes: false, drop: { id: item, min: 1, max: 1 },
    faces: { top: planks, bottom: planks, sides: `${stem}_door_lower`, front: `${stem}_door_lower` },
  });
  blockDef({
    id: upper, name: `${stem}_door_top`, label: `${label} Door`, hardness: 1, tool: 'axe', sound: 'wood',
    solid: false, opaque: false, occludes: false, drop: null,
    faces: { top: planks, bottom: planks, sides: `${stem}_door_upper`, front: `${stem}_door_upper` },
  });
  blockDef({
    id: trap, name: `${stem}_trapdoor`, label: `${label} Trapdoor`, hardness: 1, tool: 'axe', sound: 'wood',
    solid: false, opaque: false, occludes: false,
    faces: { top: `${stem}_trapdoor`, bottom: `${stem}_trapdoor`, sides: `${stem}_trapdoor` },
  });
  itemDef({ id: item, name: `${stem}_door`, label: `${label} Door`, sprite: `${stem}_door` });
}

// Iron door + trapdoor: opened only by redstone (buttons, levers, plates ...).
blockDef({
  id: B.IRON_DOOR_LOWER, name: 'iron_door_bottom', label: 'Iron Door', hardness: 5, tool: 'pickaxe', minTier: 2, sound: 'stone',
  solid: false, opaque: false, occludes: false, drop: { id: I.IRON_DOOR, min: 1, max: 1 },
  faces: { top: 'iron_block', bottom: 'iron_block', sides: 'iron_door_lower', front: 'iron_door_lower' },
});
blockDef({
  id: B.IRON_DOOR_UPPER, name: 'iron_door_top', label: 'Iron Door', hardness: 5, tool: 'pickaxe', minTier: 2, sound: 'stone',
  solid: false, opaque: false, occludes: false, drop: null,
  faces: { top: 'iron_block', bottom: 'iron_block', sides: 'iron_door_upper', front: 'iron_door_upper' },
});
blockDef({
  id: B.IRON_TRAPDOOR, name: 'iron_trapdoor', label: 'Iron Trapdoor', hardness: 5, tool: 'pickaxe', minTier: 2, sound: 'stone',
  solid: false, opaque: false, occludes: false,
  faces: { top: 'iron_trapdoor', bottom: 'iron_trapdoor', sides: 'iron_trapdoor' },
});
itemDef({ id: I.IRON_DOOR, name: 'iron_door', label: 'Iron Door', sprite: 'iron_door' });

/** Every door kind: [lower half, upper half, door item]. Door code keys off
 *  these sets (never B.DOOR_LOWER alone) so every wood behaves the same. */
export const DOOR_KINDS: [number, number, number][] = [
  [B.DOOR_LOWER, B.DOOR_UPPER, I.WOOD_DOOR],
  [B.CRIMSON_DOOR_LOWER, B.CRIMSON_DOOR_UPPER, I.CRIMSON_DOOR],
  [B.WARPED_DOOR_LOWER, B.WARPED_DOOR_UPPER, I.WARPED_DOOR],
  [B.IRON_DOOR_LOWER, B.IRON_DOOR_UPPER, I.IRON_DOOR],
];
export const DOOR_LOWERS = new Set<number>(DOOR_KINDS.map((k) => k[0]));
export const DOOR_UPPERS = new Set<number>(DOOR_KINDS.map((k) => k[1]));
/** Both halves of every door. */
export const DOOR_IDS = new Set<number>([...DOOR_LOWERS, ...DOOR_UPPERS]);
/** Door items (what the player holds to place a door). */
export const DOOR_ITEMS = new Set<number>(DOOR_KINDS.map((k) => k[2]));
/** Every trapdoor (open state in world.doorStates, keyed by its own cell). */
export const TRAPDOOR_IDS = new Set<number>([B.TRAPDOOR, B.CRIMSON_TRAPDOOR, B.WARPED_TRAPDOOR, B.IRON_TRAPDOOR]);
/** Doors/trapdoors a hand can't open — only redstone moves them (vanilla iron). */
export const REDSTONE_ONLY_DOORS = new Set<number>([B.IRON_DOOR_LOWER, B.IRON_DOOR_UPPER, B.IRON_TRAPDOOR]);

// --- door / trapdoor geometry (shared by the mesher, collision, outline, raycast) ---

/** Leaf inset off the block walls (keeps the mesh from z-fighting neighbours). */
export const DOOR_INSET = 1 / 128;
/** Door leaf thickness (vanilla 3/16). */
export const DOOR_THICK = 3 / 16;
/** Trapdoor hatch thickness (vanilla 3/16). */
export const TRAPDOOR_THICK = 3 / 16;

/** A door leaf's xz footprint, closed and open (four bottom corners each).
 *  Closed: thin slab flush against the player-facing block edge, filling the
 *  doorway (vanilla). Open: swung 90deg flat against the perpendicular wall on
 *  the hinge side, thickness pointing into the room. Both stay in-bounds and
 *  share the outer hinge corner (footprint[0]) so the swing pivots there. */
export function doorFootprints(
  facing: number, hingeRight: boolean, t: number = DOOR_THICK,
): { closed: [number, number][]; open: [number, number][] } {
  const lo = DOOR_INSET, hi = 1 - DOOR_INSET;
  switch (facing) {
    case 0: // N=+z, flush at z=hi
      return hingeRight
        ? { closed: [[hi, hi], [lo, hi], [lo, hi - t], [hi, hi - t]],
            open: [[hi, hi], [hi, lo], [hi - t, lo], [hi - t, hi]] }
        : { closed: [[lo, hi], [hi, hi], [hi, hi - t], [lo, hi - t]],
            open: [[lo, hi], [lo, lo], [lo + t, lo], [lo + t, hi]] };
    case 2: // N=-z, flush at z=lo
      return hingeRight
        ? { closed: [[hi, lo], [lo, lo], [lo, lo + t], [hi, lo + t]],
            open: [[hi, lo], [hi, hi], [hi - t, hi], [hi - t, lo]] }
        : { closed: [[lo, lo], [hi, lo], [hi, lo + t], [lo, lo + t]],
            open: [[lo, lo], [lo, hi], [lo + t, hi], [lo + t, lo]] };
    case 1: // N=+x, flush at x=hi
      return hingeRight
        ? { closed: [[hi, lo], [hi, hi], [hi - t, hi], [hi - t, lo]],
            open: [[hi, lo], [lo, lo], [lo, lo + t], [hi, lo + t]] }
        : { closed: [[hi, hi], [hi, lo], [hi - t, lo], [hi - t, hi]],
            open: [[hi, hi], [lo, hi], [lo, hi - t], [hi, hi - t]] };
    default: // N=-x, flush at x=lo
      return hingeRight
        ? { closed: [[lo, hi], [lo, lo], [lo + t, lo], [lo + t, hi]],
            open: [[lo, hi], [hi, hi], [hi, hi - t], [lo, hi - t]] }
        : { closed: [[lo, lo], [lo, hi], [lo + t, hi], [lo + t, lo]],
            open: [[lo, lo], [hi, lo], [hi, lo + t], [lo, lo + t]] };
  }
}

/** Door half's box (block-local), snapped to the whole block edge like vanilla. */
export function doorBox(facing: number, hingeRight: boolean, open: boolean): Box {
  const f = doorFootprints(facing, hingeRight)[open ? 'open' : 'closed'];
  const snap = (v: number): number => (v < 0.01 ? 0 : v > 0.99 ? 1 : v);
  const xs = f.map((c) => snap(c[0])), zs = f.map((c) => snap(c[1]));
  return [Math.min(...xs), 0, Math.min(...zs), Math.max(...xs), 1, Math.max(...zs)];
}

/** Trapdoor box (block-local). Closed: a 3/16 hatch on the bottom or top of
 *  the cell. Open: stood up against the edge opposite `facing` — the edge of
 *  the block it was hung on (facing 0=-z, 1=-x, 2=+z, 3=+x, as for doors). */
export function trapdoorBox(facing: number, open: boolean, top: boolean): Box {
  const t = TRAPDOOR_THICK;
  if (!open) return top ? [0, 1 - t, 0, 1, 1, 1] : [0, 0, 0, 1, t, 1];
  switch (facing & 3) {
    case 0: return [0, 0, 1 - t, 1, 1, 1]; // hangs on the block at +z
    case 2: return [0, 0, 0, 1, 1, t];
    case 1: return [1 - t, 0, 0, 1, 1, 1];
    default: return [0, 0, 0, t, 1, 1];
  }
}
/** The [lower, upper] halves a door item places, or null. */
export function doorBlocksFor(item: number): [number, number] | null {
  const k = DOOR_KINDS.find((d) => d[2] === item);
  return k ? [k[0], k[1]] : null;
}
/** The door item a door half drops / picks as, or 0. */
export function doorItemFor(block: number): number {
  return DOOR_KINDS.find((d) => d[0] === block || d[1] === block)?.[2] ?? 0;
}

const NETHER_BLOCKS = [
  B.CRIMSON_NYLIUM, B.WARPED_NYLIUM, B.CRIMSON_STEM, B.WARPED_STEM, B.NETHER_WART_BLOCK, B.WARPED_WART_BLOCK,
  B.SHROOMLIGHT, B.BASALT, B.BLACKSTONE, B.SOUL_SOIL, B.NETHER_GOLD_ORE, B.ANCIENT_DEBRIS,
  B.CRIMSON_ROOTS, B.WARPED_ROOTS, B.WEEPING_VINES, B.TWISTING_VINES,
  B.CRIMSON_PLANKS, B.CRIMSON_SLAB, B.CRIMSON_STAIRS, B.CRIMSON_FENCE, B.CRIMSON_FENCE_GATE,
  B.WARPED_PLANKS, B.WARPED_SLAB, B.WARPED_STAIRS, B.WARPED_FENCE, B.WARPED_FENCE_GATE,
  B.CRIMSON_TRAPDOOR, B.WARPED_TRAPDOOR,
];
for (const id of NETHER_BLOCKS) {
  const d = DEFS.get(id)!;
  OPAQUE_LUT[id] = d.opaque ? 1 : 0;
  OCCLUDE_LUT[id] = d.occludes ? 1 : 0;
}
CROSS_BLOCKS.add(B.CRIMSON_ROOTS).add(B.WARPED_ROOTS).add(B.WEEPING_VINES).add(B.TWISTING_VINES);
FLOOR_BLOCKS.add(B.CRIMSON_ROOTS).add(B.WARPED_ROOTS).add(B.WEEPING_VINES).add(B.TWISTING_VINES);
SELF_STACKING.add(B.TWISTING_VINES); // twisting vines climb on themselves

/** Support-checked plants that hang from the block above (or from more of
 *  themselves) instead of standing on a floor: weeping vines. */
export const HANGING_PLANTS = new Set<number>([B.WEEPING_VINES]);
/** Nether vines: climbable, pop off in a chain when their anchor goes. */
export const VINE_BLOCKS = new Set<number>([B.WEEPING_VINES, B.TWISTING_VINES]);
/** Blocks the player climbs like a ladder. */
export const CLIMBABLE = new Set<number>([B.LADDER, B.WEEPING_VINES, B.TWISTING_VINES]);
/** Does breaking a vine drop it? Shears always; otherwise 1 in 3 (vanilla). */
export function vineDrops(shears: boolean): boolean {
  return shears || Math.random() < 1 / 3;
}

/** Blocks explosions can't break. */
export const BLAST_PROOF = new Set<number>([B.BEDROCK, B.ANCIENT_DEBRIS]);

/** Tile for a crossed-billboard plant given its neighbours below/above: vines
 *  draw their leafy tip on the free end, and fire on soul sand/soil burns blue. */
export function crossTile(id: number, below: number, above: number): string {
  if (id === B.FIRE) return below === B.SOUL_SAND || below === B.SOUL_SOIL ? 'soul_fire' : 'fire';
  if (id === B.WEEPING_VINES) return below === B.WEEPING_VINES ? 'weeping_vines' : 'weeping_vines_tip';
  if (id === B.TWISTING_VINES) return above === B.TWISTING_VINES ? 'twisting_vines' : 'twisting_vines_tip';
  const wide = wideCrossTile(id, below, above);
  if (wide) return wide;
  return DEFS.get(id)!.faces!.sides;
}

/** Block/item id by registry name (0 if absent) — for content other passes add. */
export function idByName(name: string): number {
  for (const d of DEFS.values()) if (d.name === name) return d.id;
  return 0;
}

// Nether gold ore: 2-6 gold nuggets once a nugget item is registered (looked
// up lazily by name); until then it drops itself and smelts to a gold ingot.
let nuggetId = -1;
Object.defineProperty(DEFS.get(B.NETHER_GOLD_ORE)!, 'drop', {
  configurable: true, enumerable: true,
  get: (): Def['drop'] => {
    if (nuggetId <= 0) nuggetId = idByName('gold_nugget');
    return nuggetId ? { id: nuggetId, min: 2, max: 6 } : undefined;
  },
});

// creative panel: right after the vanilla Nether blocks
for (const list of [PLACEABLE, CREATIVE_ITEMS]) {
  list.splice(list.indexOf(B.NETHER_BRICKS) + 1, 0, ...NETHER_BLOCKS);
}
CREATIVE_ITEMS.splice(CREATIVE_ITEMS.indexOf(I.WOOD_DOOR) + 1, 0, I.CRIMSON_DOOR, I.WARPED_DOOR, I.IRON_DOOR);
for (const list of [PLACEABLE, CREATIVE_ITEMS]) list.splice(list.indexOf(B.WARPED_TRAPDOOR) + 1, 0, B.IRON_TRAPDOOR);

// =============================================================================
// Nether utility pass: netherite, soul light, the respawn anchor, fire charges
// and the portal compass (block ids 252-255, item ids 365-389). Self-contained:
// the enums merge into B / I, and the shared sets/LUTs are extended in place.
// =============================================================================

export enum B {
  NETHERITE_BLOCK = 252,
  /** blue-flamed torch: a dimmer, cold light (wall facing lives in torchFacings) */
  SOUL_TORCH = 253,
  /** hanging (meta 1) or standing lantern with a soul flame */
  SOUL_LANTERN = 254,
  /** charged with glowstone (meta = charge 0..4); sets a Nether respawn point, explodes elsewhere */
  RESPAWN_ANCHOR = 255,
}

export enum I {
  NETHERITE_SCRAP = 365,
  NETHERITE_INGOT = 366,
  NETHERITE_PICK = 367,
  NETHERITE_AXE = 368,
  NETHERITE_SHOVEL = 369,
  NETHERITE_SWORD = 370,
  NETHERITE_HELMET = 371,
  NETHERITE_CHEST = 372,
  NETHERITE_LEGS = 373,
  NETHERITE_BOOTS = 374,
  /** lights fires/portals on a block, or is thrown as a small fireball */
  FIRE_CHARGE = 375,
  /** needle points at the Nether portal you last used in this dimension */
  PORTAL_COMPASS = 377,
}

let REG_NAMES: Map<string, number> | null = null;
/** Item/block id for a registry name (other tracks' blocks are looked up this
 *  way), or `fallback` when no such name is registered. */
export function registryId(name: string, fallback = 0): number {
  if (!REG_NAMES || !REG_NAMES.has(name)) {
    REG_NAMES = new Map();
    for (const d of DEFS.values()) if (!REG_NAMES.has(d.name)) REG_NAMES.set(d.name, d.id);
  }
  return REG_NAMES.get(name) ?? fallback;
}

blockDef({
  id: B.NETHERITE_BLOCK, name: 'netherite_block', label: 'Block of Hearthsteel', hardness: 12, tool: 'pickaxe', minTier: 8, sound: 'stone',
  faces: { top: 'netherite_block', bottom: 'netherite_block', sides: 'netherite_block' },
});
blockDef({
  id: B.SOUL_TORCH, name: 'soul_torch', label: 'Soul Torch', hardness: 0, sound: 'wood',
  solid: false, opaque: false, occludes: false,
  faces: { top: 'soul_torch', bottom: 'soul_torch', sides: 'soul_torch' },
});
blockDef({
  id: B.SOUL_LANTERN, name: 'soul_lantern', label: 'Soul Lantern', hardness: 1.5, tool: 'pickaxe', sound: 'stone',
  solid: false, opaque: false, occludes: false,
  faces: { top: 'soul_lantern', bottom: 'soul_lantern', sides: 'soul_lantern' },
});
blockDef({
  id: B.RESPAWN_ANCHOR, name: 'respawn_anchor', label: 'Warming Pan', hardness: 9, tool: 'pickaxe', minTier: 8, sound: 'stone',
  faces: { top: 'respawn_anchor_top', bottom: 'respawn_anchor_bottom', sides: 'respawn_anchor_side_0' },
});

itemDef({ id: I.NETHERITE_SCRAP, name: 'netherite_scrap', label: 'Hearthsteel Scrap', sprite: 'netherite_scrap' });
itemDef({ id: I.NETHERITE_INGOT, name: 'netherite_ingot', label: 'Hearthsteel Ingot', sprite: 'netherite_ingot' });
for (const [id, kind, damage] of [
  [I.NETHERITE_PICK, 'pickaxe', 6], [I.NETHERITE_AXE, 'axe', 10],
  [I.NETHERITE_SHOVEL, 'shovel', 6], [I.NETHERITE_SWORD, 'sword', 8],
] as [number, ToolKind, number][]) {
  itemDef({
    id, name: `netherite_${kind}`, label: `Hearthsteel ${kind[0].toUpperCase()}${kind.slice(1)}`, sprite: `netherite_${kind}`,
    stack: 1, toolInfo: { kind, tier: 9, damage, speed: 9 }, durability: 2031,
  });
}
armorDef(I.NETHERITE_HELMET, 'netherite_helmet', 'Hearthsteel Helmet', 'netherite_helmet', ARMOR_HEAD, 3, 407);
armorDef(I.NETHERITE_CHEST, 'netherite_chestplate', 'Hearthsteel Chestplate', 'netherite_chest', ARMOR_CHEST, 8, 592);
armorDef(I.NETHERITE_LEGS, 'netherite_leggings', 'Hearthsteel Leggings', 'netherite_legs', ARMOR_LEGS, 6, 555);
armorDef(I.NETHERITE_BOOTS, 'netherite_boots', 'Hearthsteel Boots', 'netherite_boots', ARMOR_FEET, 3, 481);
itemDef({ id: I.FIRE_CHARGE, name: 'fire_charge', label: 'Fire Charge', sprite: 'fire_charge' });
itemDef({ id: I.PORTAL_COMPASS, name: 'portal_compass', label: 'Hearth Needle', sprite: 'portal_compass', stack: 1 });

/** Netherite gear (and ancient debris) shrugs off fire: its drops float on lava. */
export function isFireproof(id: number): boolean {
  if (!hasDef(id)) return false;
  const n = def(id).name;
  return n.startsWith('netherite_') || n === 'ancient_debris';
}
/** Diamond piece -> its netherite upgrade (anvil smithing), or 0. */
export function netheriteUpgrade(id: number): number {
  switch (id) {
    case I.DIAMOND_PICK: return I.NETHERITE_PICK;
    case I.DIAMOND_AXE: return I.NETHERITE_AXE;
    case I.DIAMOND_SHOVEL: return I.NETHERITE_SHOVEL;
    case I.DIAMOND_SWORD: return I.NETHERITE_SWORD;
    case I.DIAMOND_HELMET: return I.NETHERITE_HELMET;
    case I.DIAMOND_CHEST: return I.NETHERITE_CHEST;
    case I.DIAMOND_LEGS: return I.NETHERITE_LEGS;
    case I.DIAMOND_BOOTS: return I.NETHERITE_BOOTS;
    default: return 0;
  }
}
/** Soul-fire light sources: their block light is tinted a cold cyan. */
export const SOUL_LIGHTS = new Set<number>([B.SOUL_TORCH, B.SOUL_LANTERN]);
/** The colour each light throws, brightest channel 1 (gfx/LightVolume); the rest burn like a torch. */
export const LIGHT_COLOR = new Map<number, readonly [number, number, number]>([
  [B.LAVA, [1, 0.46, 0.17]], [B.MAGMA, [1, 0.42, 0.18]], [B.GLOWSTONE, [1, 0.83, 0.5]], [B.SHROOMLIGHT, [1, 0.62, 0.32]],
  [B.REDSTONE_TORCH, [1, 0.2, 0.1]], [B.SOUL_TORCH, [0.36, 0.84, 1]], [B.SOUL_LANTERN, [0.36, 0.84, 1]], [B.PORTAL, [1, 0.5, 0.2]],
  [B.RESPAWN_ANCHOR, [0.74, 0.42, 1]],
]);
/** Block-light level (0..15) of an emitter; the respawn anchor glows by charge. */
export function emitLevel(id: number, meta = 0): number {
  switch (id) {
    case B.SOUL_TORCH: return 11;
    case B.SOUL_LANTERN: return 12;
    case B.PORTAL: return 11;
    case B.REDSTONE_TORCH: return 7;
    case B.RESPAWN_ANCHOR: return [0, 6, 9, 12, 15][Math.max(0, Math.min(4, meta))];
    default: return WIDE_LIGHTS.get(id) ?? 15;
  }
}

SHAPED.add(B.SOUL_LANTERN); SHAPED.add(B.RESPAWN_ANCHOR);
META_BLOCKS.add(B.SOUL_LANTERN); META_BLOCKS.add(B.RESPAWN_ANCHOR);
FLOOR_BLOCKS.add(B.SOUL_TORCH);
for (const id of [B.NETHERITE_BLOCK, B.RESPAWN_ANCHOR]) { OPAQUE_LUT[id] = 1; OCCLUDE_LUT[id] = 1; }
PLACEABLE.push(B.NETHERITE_BLOCK, B.SOUL_TORCH, B.SOUL_LANTERN, B.RESPAWN_ANCHOR);
CREATIVE_ITEMS.push(
  B.NETHERITE_BLOCK, B.SOUL_TORCH, B.SOUL_LANTERN, B.RESPAWN_ANCHOR,
  I.NETHERITE_SCRAP, I.NETHERITE_INGOT,
  I.NETHERITE_PICK, I.NETHERITE_AXE, I.NETHERITE_SHOVEL, I.NETHERITE_SWORD,
  I.NETHERITE_HELMET, I.NETHERITE_CHEST, I.NETHERITE_LEGS, I.NETHERITE_BOOTS,
  I.FIRE_CHARGE, I.PORTAL_COMPASS,
);

// =============================================================================
// Redstone pass (block ids 280-285): redstone torch, block of redstone,
// repeater, stone pressure plate, note block. Rules live in Redstone.ts; the
// shapes shared with the mesher (dust connections) live here.
// =============================================================================

blockDef({
  id: B.REDSTONE_TORCH, name: 'redstone_torch', label: 'Redstone Torch', hardness: 0, sound: 'wood',
  solid: false, opaque: false, occludes: false,
  faces: { top: 'redstone_torch', bottom: 'redstone_torch', sides: 'redstone_torch' },
});
blockDef({
  id: B.REDSTONE_TORCH_OFF, name: 'redstone_torch_off', label: 'Redstone Torch', hardness: 0, sound: 'wood',
  solid: false, opaque: false, occludes: false, drop: { id: B.REDSTONE_TORCH, min: 1, max: 1 },
  faces: { top: 'redstone_torch_off', bottom: 'redstone_torch_off', sides: 'redstone_torch_off' },
});
blockDef({
  id: B.REDSTONE_BLOCK, name: 'redstone_block', label: 'Block of Redstone', hardness: 5, tool: 'pickaxe', minTier: 2, sound: 'stone',
  faces: { top: 'redstone_block', bottom: 'redstone_block', sides: 'redstone_block' },
});
blockDef({
  id: B.REPEATER, name: 'repeater', label: 'Redstone Repeater', hardness: 0, sound: 'stone',
  solid: false, opaque: false, occludes: false,
  faces: { top: 'repeater', bottom: 'smooth_stone', sides: 'smooth_stone_slab_side' },
});
blockDef({
  id: B.STONE_PRESSURE_PLATE, name: 'stone_pressure_plate', label: 'Stone Pressure Plate', hardness: 0.5, tool: 'pickaxe', minTier: 2, sound: 'stone',
  solid: false, opaque: false, occludes: false,
  faces: { top: 'stone', bottom: 'stone', sides: 'stone' },
});
blockDef({
  id: B.NOTE_BLOCK, name: 'note_block', label: 'Note Block', hardness: 0.8, tool: 'axe', sound: 'wood', fuel: 15,
  faces: { top: 'note_block', bottom: 'note_block', sides: 'note_block' },
});
for (const id of [B.REDSTONE_BLOCK, B.NOTE_BLOCK]) { OPAQUE_LUT[id] = 1; OCCLUDE_LUT[id] = 1; }
FLOOR_BLOCKS.add(B.REDSTONE_TORCH).add(B.REDSTONE_TORCH_OFF).add(B.REPEATER).add(B.STONE_PRESSURE_PLATE);
for (const list of [PLACEABLE, CREATIVE_ITEMS]) {
  list.splice(list.indexOf(B.PRESSURE_PLATE) + 1, 0, B.STONE_PRESSURE_PLATE);
  list.splice(list.indexOf(B.STONE_BUTTON) + 1, 0, B.REDSTONE_TORCH, B.REPEATER, B.REDSTONE_BLOCK, B.NOTE_BLOCK);
}

export const PLATE_IDS = new Set<number>([B.PRESSURE_PLATE, B.STONE_PRESSURE_PLATE]);
export const BUTTON_IDS = new Set<number>([B.WOODEN_BUTTON, B.STONE_BUTTON]);
export const REDSTONE_TORCHES = new Set<number>([B.REDSTONE_TORCH, B.REDSTONE_TORCH_OFF]);
/** Everything the redstone engine tracks (World.redstoneBlocks): parts, and
 *  the blocks they drive (doors/trapdoors are sinks). */
export const REDSTONE_IDS = new Set<number>([
  B.REDSTONE_WIRE, B.LEVER, B.WOODEN_BUTTON, B.STONE_BUTTON, B.PRESSURE_PLATE, B.STONE_PRESSURE_PLATE,
  B.REDSTONE_LAMP, B.REDSTONE_LAMP_LIT, B.PISTON, B.STICKY_PISTON, B.PISTON_HEAD,
  B.REDSTONE_TORCH, B.REDSTONE_TORCH_OFF, B.REDSTONE_BLOCK, B.REPEATER, B.NOTE_BLOCK,
  B.COMPARATOR, B.OBSERVER, B.DAYLIGHT_DETECTOR,
  B.POWERED_RAIL, B.DETECTOR_RAIL, B.ACTIVATOR_RAIL,
  ...DOOR_IDS, ...TRAPDOOR_IDS,
]);
/** Parts the engine re-reads on a timer (comparators watch containers,
 *  daylight detectors the sun, detector rails for minecarts). */
export const POLL_IDS = new Set<number>([B.COMPARATOR, B.DAYLIGHT_DETECTOR, B.DETECTOR_RAIL]);
/** Parts dust visibly joins up with (besides more dust and a repeater's ends). */
const DUST_JOINS = new Set<number>([
  B.LEVER, B.WOODEN_BUTTON, B.STONE_BUTTON, B.PRESSURE_PLATE, B.STONE_PRESSURE_PLATE,
  B.REDSTONE_TORCH, B.REDSTONE_TORCH_OFF, B.REDSTONE_BLOCK, B.DAYLIGHT_DETECTOR, B.DETECTOR_RAIL,
]);
/** Solid, opaque blocks that still don't carry power (vanilla). */
const NON_CONDUCTORS = new Set<number>([B.OBSERVER, B.PISTON, B.STICKY_PISTON]);
/** Horizontal steps by facing code (0=-z, 1=-x, 2=+z, 3=+x). */
export const H4: readonly [number, number][] = [[0, -1], [-1, 0], [0, 1], [1, 0]];
/** The six unit steps (+x, -x, +y, -y, +z, -z); observers keep a D6 index. */
export const D6: readonly [number, number, number][] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
/** H4 facing code -> D6 index of the same step. */
export const H4_TO_D6: readonly number[] = [5, 1, 4, 0];

/** Full opaque blocks carry redstone power (vanilla "conductors"): glass,
 *  slabs, leaves and the like don't. */
export function conducts(id: number): boolean {
  return id !== B.AIR && hasDef(id) && def(id).solid && def(id).opaque && !SHAPED.has(id) && !NON_CONDUCTORS.has(id);
}

/** Which ways dust at (x, y, z) runs: `mask` bit i = toward H4[i] (same level,
 *  or up/down a block step); `up` bit i = it climbs the side of that block. */
export function dustShape(
  get: (x: number, y: number, z: number) => number,
  stateFacing: (x: number, y: number, z: number) => number | undefined,
  x: number, y: number, z: number,
): { mask: number; up: number } {
  let mask = 0, up = 0;
  const capped = conducts(get(x, y + 1, z)); // a block on top stops dust climbing out
  for (let i = 0; i < 4; i++) {
    const nx = x + H4[i][0], nz = z + H4[i][1];
    const n = get(nx, y, nz);
    if (n === B.REDSTONE_WIRE || DUST_JOINS.has(n) ||
      ((n === B.REPEATER || n === B.COMPARATOR) && ((stateFacing(nx, y, nz) ?? 0) & 1) === (i & 1)) ||
      (n === B.OBSERVER && stateFacing(nx, y, nz) === H4_TO_D6[i])) { mask |= 1 << i; continue; }
    if (!capped && conducts(n) && get(nx, y + 1, nz) === B.REDSTONE_WIRE) { mask |= 1 << i; up |= 1 << i; continue; }
    if (!conducts(n) && get(nx, y - 1, nz) === B.REDSTONE_WIRE) mask |= 1 << i;
  }
  return { mask, up };
}

/** The sides dust powers: its connections, a lone arm runs straight through,
 *  and an unconnected dot powers all four sides. */
export function dustPowerMask(mask: number): number {
  if (mask === 0) return 15;
  if ((mask & (mask - 1)) === 0) { const i = Math.log2(mask); return mask | (1 << ((i + 2) % 4)); }
  return mask;
}

// --- comparator, observer, daylight detector (286-288) ---
blockDef({
  id: B.COMPARATOR, name: 'comparator', label: 'Redstone Comparator', hardness: 0, sound: 'stone',
  solid: false, opaque: false, occludes: false,
  faces: { top: 'comparator', bottom: 'smooth_stone', sides: 'smooth_stone_slab_side' },
});
blockDef({
  id: B.OBSERVER, name: 'observer', label: 'Observer', hardness: 3, tool: 'pickaxe', minTier: 2, sound: 'stone',
  faces: { top: 'observer_top', bottom: 'observer_top', sides: 'observer_front', front: 'observer_front' },
});
blockDef({
  id: B.DAYLIGHT_DETECTOR, name: 'daylight_detector', label: 'Daylight Detector', hardness: 0.2, tool: 'axe', sound: 'wood', fuel: 15,
  solid: true, opaque: false, occludes: false,
  faces: { top: 'daylight_detector_top', bottom: 'planks', sides: 'daylight_detector_side' },
});
OPAQUE_LUT[B.OBSERVER] = 1; OCCLUDE_LUT[B.OBSERVER] = 1;
SHAPED.add(B.DAYLIGHT_DETECTOR); META_BLOCKS.add(B.DAYLIGHT_DETECTOR);
FLOOR_BLOCKS.add(B.COMPARATOR);
for (const list of [PLACEABLE, CREATIVE_ITEMS]) {
  list.splice(list.indexOf(B.REPEATER) + 1, 0, B.COMPARATOR, B.OBSERVER, B.DAYLIGHT_DETECTOR);
}

// --- rails + minecart (289-292, item 395) ---
for (const [id, name, label, tile] of [
  [B.RAIL, 'rail', 'Rail', 'rail'],
  [B.POWERED_RAIL, 'powered_rail', 'Powered Rail', 'powered_rail'],
  [B.DETECTOR_RAIL, 'detector_rail', 'Detector Rail', 'detector_rail'],
  [B.ACTIVATOR_RAIL, 'activator_rail', 'Activator Rail', 'activator_rail'],
] as [number, string, string, string][]) {
  blockDef({
    id, name, label, hardness: 0.7, tool: 'pickaxe', sound: 'stone',
    solid: false, opaque: false, occludes: false,
    faces: { top: tile, bottom: tile, sides: tile },
  });
}
itemDef({ id: I.MINECART, name: 'minecart', label: 'Minecart', sprite: 'minecart', stack: 1 });

/** Every rail. Plain rails can curve; the other three are straight or sloped. */
export const RAIL_IDS = new Set<number>([B.RAIL, B.POWERED_RAIL, B.DETECTOR_RAIL, B.ACTIVATOR_RAIL]);
for (const id of RAIL_IDS) { META_BLOCKS.add(id); FLOOR_BLOCKS.add(id); }
for (const list of [PLACEABLE, CREATIVE_ITEMS]) {
  list.splice(list.indexOf(B.DAYLIGHT_DETECTOR) + 1, 0, B.RAIL, B.POWERED_RAIL, B.DETECTOR_RAIL, B.ACTIVATOR_RAIL);
}
CREATIVE_ITEMS.splice(CREATIVE_ITEMS.indexOf(B.ACTIVATOR_RAIL) + 1, 0, I.MINECART);
// the weapons of the rifts (rifts/folk, ids 670-689)
for (const d of FOLK_THINGS) itemDef(d);
for (const [i, d] of FOLK_ITEMS.entries()) { itemDef(d); CREATIVE_ITEMS.splice(CREATIVE_ITEMS.indexOf(I.DIAMOND_SWORD) + 1 + i, 0, d.id); }
for (const [i, d] of PET_ITEMS.entries()) { itemDef(d); CREATIVE_ITEMS.splice(CREATIVE_ITEMS.indexOf(I.MOB_CATCHER) + 1 + i, 0, d.id); }
// items the creatures module brings (boats)
for (const d of MOB_ITEMS) { itemDef(d); CREATIVE_ITEMS.splice(CREATIVE_ITEMS.indexOf(I.MINECART) + 1, 0, d.id); }

/** Rail shapes (vanilla order): 0 N-S, 1 E-W, 2 up to the east, 3 up to the
 *  west, 4 up to the north, 5 up to the south, 6 S-E curve, 7 S-W, 8 N-W, 9 N-E
 *  (N = -z, E = +x). Each shape's two ends as [dx, dy, dz] from the cell: dy 1
 *  is the high end of a slope. A cart runs the straight segment between them. */
export const RAIL_ENDS: readonly [[number, number, number], [number, number, number]][] = [
  [[0, 0, -1], [0, 0, 1]],
  [[1, 0, 0], [-1, 0, 0]],
  [[1, 1, 0], [-1, 0, 0]],
  [[-1, 1, 0], [1, 0, 0]],
  [[0, 1, -1], [0, 0, 1]],
  [[0, 1, 1], [0, 0, -1]],
  [[0, 0, 1], [1, 0, 0]],
  [[0, 0, 1], [-1, 0, 0]],
  [[0, 0, -1], [-1, 0, 0]],
  [[0, 0, -1], [1, 0, 0]],
];

type Get = (x: number, y: number, z: number) => number;

/** The rail cell an end of the rail at (x, y, z) leads to, or null: level
 *  with it, one up (its own slope's high end) or one down (a slope below). */
export function railAt(get: Get, x: number, y: number, z: number, end: readonly [number, number, number]): [number, number, number] | null {
  const nx = x + end[0], nz = z + end[2];
  if (end[1] === 1) return RAIL_IDS.has(get(nx, y + 1, nz)) ? [nx, y + 1, nz] : null;
  if (RAIL_IDS.has(get(nx, y, nz))) return [nx, y, nz];
  if (RAIL_IDS.has(get(nx, y - 1, nz))) return [nx, y - 1, nz];
  return null;
}

/** Does the rail at (x, y, z) (shape s) have an end reaching cell (tx, ty, tz)? */
function railReaches(get: Get, x: number, y: number, z: number, s: number, tx: number, ty: number, tz: number): boolean {
  for (const e of RAIL_ENDS[s]) {
    const c = railAt(get, x, y, z, e);
    if (c && c[0] === tx && c[1] === ty && c[2] === tz) return true;
  }
  return false;
}

/** Shape for a rail at (x, y, z) joining the rails around it the way vanilla
 *  does: toward neighbours that are free (fewer than two connections) or
 *  already point here, curving at corners (plain rails only), sloping up to a
 *  rail one block higher. `prefer` (a facing, 0=-z..3=+x) picks the axis
 *  when nothing is around. */
export function railShapeFor(get: Get, shapeAt: Get, x: number, y: number, z: number, curves: boolean, prefer = 0): number {
  const dirs = [[0, -1], [0, 1], [1, 0], [-1, 0]]; // N, S, E, W
  const link = [false, false, false, false];
  const up = [false, false, false, false];
  dirs.forEach(([dx, dz], i) => {
    for (const dy of [0, 1, -1]) {
      const nx = x + dx, ny = y + dy, nz = z + dz;
      if (!RAIL_IDS.has(get(nx, ny, nz))) continue;
      const ns = shapeAt(nx, ny, nz);
      let free = railReaches(get, nx, ny, nz, ns, x, y, z);
      if (!free) {
        let n = 0;
        for (const e of RAIL_ENDS[ns]) if (railAt(get, nx, ny, nz, e)) n++;
        free = n < 2;
      }
      if (free) { link[i] = true; up[i] = dy === 1; break; }
    }
  });
  const [n, so, e, w] = link;
  if (curves && (n || so) && (e || w) && !((n && so) || (e && w))) {
    if (so && e) return 6;
    if (so && w) return 7;
    if (n && w) return 8;
    return 9;
  }
  if (n || so) return up[0] ? 4 : up[1] ? 5 : 0;
  if (e || w) return up[2] ? 2 : up[3] ? 3 : 1;
  return (prefer & 1) === 1 ? 1 : 0;
}

/** After a rail at (x, y, z) is laid: neighbours its ends reach that don't
 *  point back yet re-shape toward it (a free end turns, a lower rail slopes
 *  up). Returns [x, y, z, newShape] for each neighbour to change. */
export function railRelinks(get: Get, shapeAt: Get, x: number, y: number, z: number): [number, number, number, number][] {
  const out: [number, number, number, number][] = [];
  for (const e of RAIL_ENDS[shapeAt(x, y, z)] ?? RAIL_ENDS[0]) {
    const c = railAt(get, x, y, z, e);
    if (!c) continue;
    const [nx, ny, nz] = c;
    const ns = shapeAt(nx, ny, nz);
    if (railReaches(get, nx, ny, nz, ns, x, y, z)) continue;
    const want = railShapeFor(get, shapeAt, nx, ny, nz, get(nx, ny, nz) === B.RAIL, ns === 1 || ns === 2 || ns === 3 ? 1 : 0);
    if (want !== ns && railReaches(get, nx, ny, nz, want, x, y, z)) out.push([nx, ny, nz, want]);
  }
  return out;
}

/** Rail surface height above its block's floor (carts ride on this). */
export const RAIL_Y = 1 / 16;

// =============================================================================
// "Wide world" pass (blocks 400-499, items 500-599): cherry / maple / bamboo
// woods, flowers and ground cover, water plants and corals, cave decoration,
// new rock and ores, lanterns and tiles, copper gear, and a bigger kitchen.
// Registered after the tables above, which are extended in place.
// =============================================================================

/** Cells that count as a still water source while holding a plant (kelp,
 *  seagrass, coral fans ...). Fluids, physics, the mesher and swimming all
 *  treat them as water; breaking one leaves water behind (World.setBlock). */
export const AQUATIC = new Set<number>([
  B.KELP, B.SEAGRASS, B.PINK_CORAL_FAN, B.ORANGE_CORAL_FAN, B.YELLOW_CORAL_FAN, B.PURPLE_CORAL_FAN, B.BLUE_CORAL_FAN, B.SEA_PICKLE,
]);
/** 1 for water and every aquatic plant. */
export const WET_LUT = new Uint8Array(ID_LIMIT);
WET_LUT[B.WATER] = 1;
for (const id of AQUATIC) WET_LUT[id] = 1;
/** Is there water in a cell holding this block? */
export function isWet(id: number): boolean { return WET_LUT[id] === 1; }

/** Flat decals on the ground: petals, fallen leaves, a carpet of moss. */
export const GROUND_COVER = new Set<number>([B.PINK_PETALS, B.LEAF_LITTER, B.MOSS_CARPET]);
/** Thin growths drawn against the solid faces around their own cell. */
export const CLINGING = new Set<number>([B.GLOW_LICHEN, B.VINES]);
/** Lie on the water below them. */
export const FLOATING = new Set<number>([B.LOTUS_PAD, B.LOTUS_FLOWER]);
/** New special-model blocks (drawn by MesherPlants.ts, not as cubes). */
export const PLANT_MODELS = new Set<number>([...GROUND_COVER, ...CLINGING, ...FLOATING, B.BAMBOO, B.LARGE_GRASS]);
/** New blocks daylight passes through untouched (Chunk's heightmap skips them). */
export const SKY_THIN = new Set<number>([...PLANT_MODELS, B.PAPER_LANTERN, B.BLUE_PAPER_LANTERN]);
/** Block light of the new emitters. */
for (const [id, c] of [
  [B.SEA_LANTERN, [0.66, 0.95, 1]], [B.SEA_PICKLE, [0.72, 1, 0.55]], [B.GLOW_LICHEN, [0.45, 1, 0.78]], [B.GLOW_BERRY_VINES, [1, 0.7, 0.26]],
  [B.AMETHYST_CLUSTER, [0.74, 0.46, 1]], [B.BLUE_PAPER_LANTERN, [0.45, 0.72, 1]], [B.PAPER_LANTERN, [1, 0.55, 0.34]],
] as const) LIGHT_COLOR.set(id, c);
export const WIDE_LIGHTS = new Map<number, number>([
  [B.SEA_LANTERN, 15], [B.SEA_PICKLE, 9], [B.GLOW_LICHEN, 9], [B.GLOW_BERRY_VINES, 12], [B.AMETHYST_CLUSTER, 10],
  [B.PAPER_LANTERN, 14], [B.BLUE_PAPER_LANTERN, 13], [B.STONE_LANTERN, 13],
]);

const cutout = { solid: false, opaque: false, occludes: false } as const;
const plantDef = (id: number, name: string, label: string, extra: Partial<Def> = {}, tile = name): void => blockDef({
  id, name, label, hardness: 0, sound: 'grass', ...cutout, faces: { top: tile, bottom: tile, sides: tile }, ...extra,
});

/** The new woods: [stem, label, log, planks, sapling, slab, stairs, fence, gate, door lower, upper, trapdoor, door item]. */
export const NEW_WOODS: [string, string, number, number, number, number, number, number, number, number, number, number, number][] = [
  ['cherry', 'Cherry', B.CHERRY_LOG, B.CHERRY_PLANKS, B.CHERRY_SAPLING, B.CHERRY_SLAB, B.CHERRY_STAIRS, B.CHERRY_FENCE, B.CHERRY_FENCE_GATE,
    B.CHERRY_DOOR_LOWER, B.CHERRY_DOOR_UPPER, B.CHERRY_TRAPDOOR, I.CHERRY_DOOR],
  ['maple', 'Maple', B.MAPLE_LOG, B.MAPLE_PLANKS, B.MAPLE_SAPLING, B.MAPLE_SLAB, B.MAPLE_STAIRS, B.MAPLE_FENCE, B.MAPLE_FENCE_GATE,
    B.MAPLE_DOOR_LOWER, B.MAPLE_DOOR_UPPER, B.MAPLE_TRAPDOOR, I.MAPLE_DOOR],
  ['bamboo', 'Bamboo', B.BAMBOO_BLOCK, B.BAMBOO_PLANKS, B.BAMBOO_SHOOT, B.BAMBOO_SLAB, B.BAMBOO_STAIRS, B.BAMBOO_FENCE, B.BAMBOO_FENCE_GATE,
    B.BAMBOO_DOOR_LOWER, B.BAMBOO_DOOR_UPPER, B.BAMBOO_TRAPDOOR, I.BAMBOO_DOOR],
];
/** Slabs and stairs share one def shape: [slab, stairs, full block, tile, label, tool]. */
function slabSet(slab: number, stairs: number, full: number, tile: string, label: string, tool: 'pickaxe' | 'axe'): void {
  const wood = tool === 'axe';
  const common = {
    hardness: 2, tool, minTier: wood ? undefined : 2, sound: (wood ? 'wood' : 'stone') as SoundClass,
    opaque: false, occludes: false, faces: { top: tile, bottom: tile, sides: tile }, ...(wood ? { fuel: 7 } : {}),
  };
  const stem = label.toLowerCase().replace(/ /g, '_');
  blockDef({ id: slab, name: `${stem}_slab`, label: `${label} Slab`, ...common });
  blockDef({ id: stairs, name: `${stem}_stairs`, label: `${label} Stairs`, ...common });
  SLAB_KINDS.push([slab, stairs, full, tile, tile, label, tool]);
  SLAB_IDS.add(slab); STAIR_IDS.add(stairs);
  for (const id of [slab, stairs]) { SHAPED.add(id); META_BLOCKS.add(id); }
}
for (const [stem, label, log, planks, sapling, slab, stairs, fence, gate, lower, upper, trap, item] of NEW_WOODS) {
  const p = `${stem}_planks`, wood = { tool: 'axe' as const, sound: 'wood' as const };
  const logName = stem === 'bamboo' ? 'bamboo_block' : `${stem}_log`;
  blockDef({
    id: log, name: logName, label: stem === 'bamboo' ? 'Block of Bamboo' : `${label} Log`, hardness: 2, ...wood, fuel: 15,
    faces: { top: `${logName}_top`, bottom: `${logName}_top`, sides: `${logName}_side` },
  });
  blockDef({ id: planks, name: p, label: `${label} Planks`, hardness: 2, ...wood, fuel: 15, faces: { top: p, bottom: p, sides: p } });
  if (stem === 'bamboo') plantDef(sapling, 'bamboo_shoot', 'Bamboo Shoot', { sound: 'wood', food: 1, sat: 0.6 });
  else plantDef(sapling, `${stem}_sapling`, `${label} Sapling`);
  slabSet(slab, stairs, planks, p, label, 'axe');
  blockDef({ id: fence, name: `${stem}_fence`, label: `${label} Fence`, hardness: 2, ...wood, fuel: 15, opaque: false, occludes: false, faces: { top: p, bottom: p, sides: p } });
  blockDef({ id: gate, name: `${stem}_fence_gate`, label: `${label} Fence Gate`, hardness: 2, ...wood, fuel: 15, opaque: false, occludes: false, faces: { top: p, bottom: p, sides: p } });
  FENCE_IDS.add(fence); GATE_IDS.add(gate);
  for (const id of [fence, gate]) { SHAPED.add(id); META_BLOCKS.add(id); }
  const dl = `${stem}_door_lower`, du = `${stem}_door_upper`, tr = `${stem}_trapdoor`;
  blockDef({ id: lower, name: `${stem}_door_bottom`, label: `${label} Door`, hardness: 1, ...wood, fuel: 10, ...cutout, drop: { id: item, min: 1, max: 1 }, faces: { top: p, bottom: p, sides: dl, front: dl } });
  blockDef({ id: upper, name: `${stem}_door_top`, label: `${label} Door`, hardness: 1, ...wood, fuel: 10, ...cutout, drop: null, faces: { top: p, bottom: p, sides: du, front: du } });
  blockDef({ id: trap, name: tr, label: `${label} Trapdoor`, hardness: 1, ...wood, fuel: 10, ...cutout, faces: { top: tr, bottom: tr, sides: tr } });
  itemDef({ id: item, name: `${stem}_door`, label: `${label} Door`, sprite: `${stem}_door` });
  DOOR_KINDS.push([lower, upper, item]);
  DOOR_LOWERS.add(lower); DOOR_UPPERS.add(upper); DOOR_IDS.add(lower).add(upper); DOOR_ITEMS.add(item); TRAPDOOR_IDS.add(trap);
  for (const id of [lower, upper, trap]) REDSTONE_IDS.add(id);
}
slabSet(B.ROOF_TILE_SLAB, B.ROOF_TILE_STAIRS, B.ROOF_TILES, 'roof_tiles', 'Roof Tile', 'pickaxe');

for (const [id, name, label] of [
  [B.CHERRY_LEAVES, 'cherry_leaves', 'Cherry Blossoms'], [B.MAPLE_LEAVES, 'maple_leaves', 'Red Maple Leaves'],
  [B.ORANGE_MAPLE_LEAVES, 'orange_maple_leaves', 'Orange Maple Leaves'], [B.GOLDEN_MAPLE_LEAVES, 'golden_maple_leaves', 'Golden Maple Leaves'],
  [B.BAMBOO_LEAVES, 'bamboo_leaves', 'Bamboo Leaves'],
] as [number, string, string][]) {
  blockDef({ id, name, label, hardness: 0.2, sound: 'grass', opaque: false, occludes: true, drop: null, faces: { top: name, bottom: name, sides: name } });
  LEAF_BLOCKS.add(id);
}

// ground cover, flowers and grasses
plantDef(B.PINK_PETALS, 'pink_petals', 'Pink Petals');
plantDef(B.LEAF_LITTER, 'leaf_litter', 'Fallen Leaves', { fuel: 5 });
plantDef(B.MOSS_CARPET, 'moss_carpet', 'Moss Carpet', {}, 'moss_block');
plantDef(B.FERN, 'fern', 'Fern', { drop: null });
plantDef(B.LARGE_GRASS, 'large_grass', 'Large Grass', { drop: null }, 'large_grass_top');
plantDef(B.LAVENDER, 'lavender', 'Lavender');
plantDef(B.RED_TULIP, 'red_tulip', 'Red Tulip');
plantDef(B.PINK_TULIP, 'pink_tulip', 'Pink Tulip');
plantDef(B.YELLOW_TULIP, 'yellow_tulip', 'Yellow Tulip');
plantDef(B.WHITE_TULIP, 'white_tulip', 'White Tulip');
plantDef(B.WILD_RICE, 'wild_rice', 'Wild Rice', { drop: { id: I.RICE, min: 1, max: 3 } });
plantDef(B.BERRY_BUSH, 'berry_bush', 'Berry Bush', { hardness: 0.2, drop: { id: I.SWEET_BERRIES, min: 1, max: 3 } });
plantDef(B.LOTUS_PAD, 'lotus_pad', 'Lotus Pad', { solid: true });
plantDef(B.LOTUS_FLOWER, 'lotus_flower', 'Lotus Flower', { solid: true });
def(B.LOTUS_FLOWER).faces = { top: 'lotus_bloom', bottom: 'lotus_bloom', sides: 'lotus_bloom' }; // the bloom is the tile, 'lotus_flower' only the icon
plantDef(B.VINES, 'vines', 'Vines', { hardness: 0.2, drop: null });
plantDef(B.GLOW_LICHEN, 'glow_lichen', 'Glow Lichen', { hardness: 0.2 });
plantDef(B.GLOW_BERRY_VINES, 'glow_berry_vines', 'Glow Berry Vines', { drop: { id: I.GLOW_BERRIES, min: 1, max: 2 } });
plantDef(B.BAMBOO, 'bamboo', 'Bamboo', { hardness: 0.6, tool: 'axe', sound: 'wood', solid: true, fuel: 2.5 }, 'bamboo_stalk');
// under water
plantDef(B.KELP, 'kelp', 'Kelp');
plantDef(B.SEAGRASS, 'seagrass', 'Seagrass', { drop: null });
plantDef(B.SEA_PICKLE, 'sea_pickle', 'Sea Pickle');
/** Corals: [block, fan, stem, label]. */
export const CORALS: [number, number, string, string][] = [
  [B.PINK_CORAL_BLOCK, B.PINK_CORAL_FAN, 'pink', 'Pink'], [B.ORANGE_CORAL_BLOCK, B.ORANGE_CORAL_FAN, 'orange', 'Orange'],
  [B.YELLOW_CORAL_BLOCK, B.YELLOW_CORAL_FAN, 'yellow', 'Yellow'], [B.PURPLE_CORAL_BLOCK, B.PURPLE_CORAL_FAN, 'purple', 'Purple'],
  [B.BLUE_CORAL_BLOCK, B.BLUE_CORAL_FAN, 'blue', 'Blue'],
];
for (const [block, fan, stem, label] of CORALS) {
  cube(block, `${stem}_coral_block`, `${label} Coral Block`, `${stem}_coral_block`);
  plantDef(fan, `${stem}_coral_fan`, `${label} Coral Fan`);
}

// rock, soil, ores
cube(B.CALCITE, 'calcite', 'Calcite', 'calcite', { hardness: 0.75 });
cube(B.TUFF, 'tuff', 'Tuff', 'tuff');
cube(B.ANDESITE, 'andesite', 'Andesite', 'andesite');
cube(B.LIMESTONE, 'limestone', 'Limestone', 'limestone');
cube(B.DRIPSTONE_BLOCK, 'dripstone_block', 'Dripstone Block', 'dripstone_block');
cube(B.AMETHYST_BLOCK, 'amethyst_block', 'Block of Amethyst', 'amethyst_block', { sound: 'glass' });
cube(B.RED_SAND, 'red_sand', 'Red Sand', 'red_sand', { hardness: 0.5, tool: 'shovel', minTier: undefined, sound: 'sand' });
blockDef({
  id: B.RED_SANDSTONE, name: 'red_sandstone', label: 'Red Sandstone', hardness: 0.8, tool: 'pickaxe', minTier: 2, sound: 'stone',
  faces: { top: 'red_sandstone_top', bottom: 'red_sandstone_top', sides: 'red_sandstone_side' },
});
cube(B.RED_TERRACOTTA, 'red_terracotta', 'Red Terracotta', 'red_terracotta', { hardness: 1.25 });
cube(B.YELLOW_TERRACOTTA, 'yellow_terracotta', 'Yellow Terracotta', 'yellow_terracotta', { hardness: 1.25 });
cube(B.MUD, 'mud', 'Mud', 'mud', { hardness: 0.5, tool: 'shovel', minTier: undefined, sound: 'sand' });
cube(B.MOSS_BLOCK, 'moss_block', 'Moss Block', 'moss_block', { hardness: 0.1, tool: 'hoe', minTier: undefined, sound: 'grass' });
blockDef({
  id: B.MYCELIUM, name: 'mycelium', label: 'Mycelium', hardness: 0.6, tool: 'shovel', sound: 'grass',
  faces: { top: 'mycelium_top', bottom: 'dirt', sides: 'mycelium_side' },
});
blockDef({
  id: B.STEAM_VENT, name: 'steam_vent', label: 'Steam Vent', hardness: 1.5, tool: 'pickaxe', minTier: 2, sound: 'stone',
  faces: { top: 'steam_vent_top', bottom: 'calcite', sides: 'steam_vent_side' },
});
cube(B.COPPER_ORE, 'copper_ore', 'Copper Ore', 'copper_ore', { hardness: 3, minTier: 4 });
cube(B.LAPIS_ORE, 'lapis_ore', 'Lapis Lazuli Ore', 'lapis_ore', { hardness: 3, minTier: 4, drop: { id: I.LAPIS, min: 3, max: 6 } });
cube(B.EMERALD_ORE, 'emerald_ore', 'Emerald Ore', 'emerald_ore', { hardness: 3, minTier: 6, drop: { id: I.EMERALD, min: 1, max: 1 } });
cube(B.COPPER_BLOCK, 'copper_block', 'Block of Copper', 'copper_block', { hardness: 3, minTier: 4 });
cube(B.LAPIS_BLOCK, 'lapis_block', 'Block of Lapis Lazuli', 'lapis_block', { hardness: 3, minTier: 4 });
plantDef(B.STALACTITE, 'stalactite', 'Stalactite', { hardness: 0.6, tool: 'pickaxe', sound: 'stone' }, 'stalactite_tip');
plantDef(B.STALAGMITE, 'stalagmite', 'Stalagmite', { hardness: 0.6, tool: 'pickaxe', sound: 'stone' }, 'stalagmite_tip');
plantDef(B.AMETHYST_CLUSTER, 'amethyst_cluster', 'Amethyst Cluster', { hardness: 0.8, tool: 'pickaxe', sound: 'glass', drop: { id: I.AMETHYST, min: 2, max: 4 } });
for (const [id, name, label, tile] of [
  [B.MUSHROOM_STEM, 'mushroom_stem', 'Mushroom Stem', 'mushroom_stem'], [B.RED_MUSHROOM_BLOCK, 'red_mushroom_block', 'Red Mushroom Block', 'red_mushroom_block'],
  [B.BROWN_MUSHROOM_BLOCK, 'brown_mushroom_block', 'Brown Mushroom Block', 'brown_mushroom_block'],
] as [number, string, string, string][]) cube(id, name, label, tile, { hardness: 0.2, tool: 'axe', minTier: undefined, sound: 'wood' });

// building
cube(B.SEA_LANTERN, 'sea_lantern', 'Sea Lantern', 'sea_lantern', { hardness: 0.3, minTier: undefined, sound: 'glass' });
cube(B.PRISMARINE_BRICKS, 'prismarine_bricks', 'Prismarine Bricks', 'prismarine_bricks');
cube(B.CELADON_TILES, 'celadon_tiles', 'Celadon Tiles', 'celadon_tiles', { hardness: 1.25 });
cube(B.ROOF_TILES, 'roof_tiles', 'Roof Tiles', 'roof_tiles', { hardness: 1.5 });
for (const [id, name, label] of [
  [B.PAPER_LANTERN, 'paper_lantern', 'Paper Lantern'], [B.BLUE_PAPER_LANTERN, 'blue_paper_lantern', 'Blue Paper Lantern'],
] as [number, string, string][]) {
  blockDef({ id, name, label, hardness: 0.3, sound: 'wood', opaque: false, occludes: false, faces: { top: 'paper_lantern_cap', bottom: 'paper_lantern_cap', sides: name } });
  SHAPED.add(id); META_BLOCKS.add(id);
}
blockDef({
  id: B.STONE_LANTERN, name: 'stone_lantern', label: 'Stone Lantern', hardness: 1.5, tool: 'pickaxe', minTier: 2, sound: 'stone',
  opaque: false, occludes: false, faces: { top: 'andesite', bottom: 'andesite', sides: 'andesite' },
});
SHAPED.add(B.STONE_LANTERN); META_BLOCKS.add(B.STONE_LANTERN);
for (const id of PLANT_MODELS) SHAPED.add(id); // outline + collision boxes come from shapeBoxes
SOUL_LIGHTS.add(B.BLUE_PAPER_LANTERN); SOUL_LIGHTS.add(B.AMETHYST_CLUSTER); SOUL_LIGHTS.add(B.GLOW_LICHEN); // their glow is tinted cool

// --- items ---
itemDef({ id: I.COPPER_INGOT, name: 'copper_ingot', label: 'Copper Ingot', sprite: 'copper_ingot' });
itemDef({ id: I.LAPIS, name: 'lapis_lazuli', label: 'Lapis Lazuli', sprite: 'lapis' });
for (const [id, kind, damage] of [
  [I.COPPER_PICK, 'pickaxe', 3], [I.COPPER_AXE, 'axe', 6], [I.COPPER_SHOVEL, 'shovel', 3], [I.COPPER_SWORD, 'sword', 5],
] as [number, ToolKind, number][]) {
  // between stone and iron: digs like stone, faster, and lasts longer
  itemDef({
    id, name: `copper_${kind}`, label: `Copper ${kind[0].toUpperCase()}${kind.slice(1)}`, sprite: `copper_${kind}`, stack: 1,
    toolInfo: { kind, tier: 4, damage, speed: 5 }, durability: 190,
  });
}
armorDef(I.COPPER_HELMET, 'copper_helmet', 'Copper Helmet', 'copper_helmet', ARMOR_HEAD, 2, 121);
armorDef(I.COPPER_CHEST, 'copper_chestplate', 'Copper Chestplate', 'copper_chest', ARMOR_CHEST, 4, 176);
armorDef(I.COPPER_LEGS, 'copper_leggings', 'Copper Leggings', 'copper_legs', ARMOR_LEGS, 3, 165);
armorDef(I.COPPER_BOOTS, 'copper_boots', 'Copper Boots', 'copper_boots', ARMOR_FEET, 1, 143);
armorDef(I.TURTLE_HELMET, 'turtle_helmet', 'Turtle Shell', 'turtle_helmet', ARMOR_HEAD, 2, 275);
armorDef(I.RATTAN_HELMET, 'rattan_helmet', 'Rattan Cap', 'rattan_helmet', ARMOR_HEAD, 1, 60);
armorDef(I.RATTAN_CHEST, 'rattan_chestplate', 'Rattan Armor', 'rattan_chest', ARMOR_CHEST, 4, 85);
armorDef(I.RATTAN_LEGS, 'rattan_leggings', 'Rattan Skirt', 'rattan_legs', ARMOR_LEGS, 3, 80);
armorDef(I.RATTAN_BOOTS, 'rattan_boots', 'Rattan Shoes', 'rattan_boots', ARMOR_FEET, 1, 70);

const foodDef = (id: number, name: string, label: string, food: number, sat: number, extra: Partial<Def> = {}): void =>
  itemDef({ id, name, label, sprite: name, food, sat, ...extra });
foodDef(I.SWEET_BERRIES, 'sweet_berries', 'Sweet Berries', 2, 1.2);
foodDef(I.GLOW_BERRIES, 'glow_berries', 'Glow Berries', 2, 1.2, { alwaysEdible: true });
foodDef(I.CHERRIES, 'cherries', 'Cherries', 3, 1.8);
itemDef({ id: I.CHESTNUT, name: 'chestnut', label: 'Chestnut', sprite: 'chestnut' });
foodDef(I.ROASTED_CHESTNUT, 'roasted_chestnut', 'Roasted Chestnuts', 5, 6);
itemDef({ id: I.RICE, name: 'rice', label: 'Rice', sprite: 'rice' });
foodDef(I.LOTUS_ROOT, 'lotus_root', 'Lotus Root', 2, 1.2);
foodDef(I.DRIED_KELP, 'dried_kelp', 'Dried Kelp', 1, 0.6);
itemDef({ id: I.MAPLE_SYRUP, name: 'maple_syrup', label: 'Maple Syrup', sprite: 'maple_syrup', stack: 16, food: 4, sat: 1.2 });
foodDef(I.RICE_BALL, 'rice_ball', 'Rice Ball', 5, 5);
foodDef(I.SUSHI_ROLL, 'sushi_roll', 'Sushi Roll', 6, 7.2);
foodDef(I.BAMBOO_RICE, 'bamboo_rice', 'Bamboo Rice', 8, 9.6, { stack: 16 });
foodDef(I.HOT_POT, 'hot_pot', 'Hot Pot', 12, 16, { stack: 1 });
foodDef(I.LOTUS_SOUP, 'lotus_soup', 'Lotus Root Soup', 8, 10, { stack: 1 });
foodDef(I.BERRY_PIE, 'berry_pie', 'Berry Pie', 8, 6);
foodDef(I.MOONCAKE, 'mooncake', 'Mooncake', 7, 9);
foodDef(I.PANCAKES, 'pancakes', 'Maple Pancakes', 9, 9, { stack: 16 });
foodDef(I.SAKURA_MOCHI, 'sakura_mochi', 'Sakura Mochi', 5, 5);
itemDef({ id: I.FLOWER_TEA, name: 'flower_tea', label: 'Flower Tea', sprite: 'flower_tea', stack: 16, food: 2, sat: 2, alwaysEdible: true });
itemDef({ id: I.FIRECRACKER, name: 'firecracker', label: 'Firecrackers', sprite: 'firecracker', stack: 16 });
itemDef({ id: I.PAPER_FAN, name: 'paper_fan', label: 'Paper Fan', sprite: 'paper_fan', stack: 1, durability: 96 });
foodDef(I.RAW_SALMON, 'raw_salmon', 'Raw Salmon', 2, 0.4);
foodDef(I.COOKED_SALMON, 'cooked_salmon', 'Cooked Salmon', 6, 9.6);
foodDef(I.VENISON, 'venison', 'Raw Venison', 3, 1.8);
foodDef(I.COOKED_VENISON, 'cooked_venison', 'Cooked Venison', 8, 12.8);
foodDef(I.RAW_DUCK, 'raw_duck', 'Raw Duck', 2, 1.2);
foodDef(I.COOKED_DUCK, 'cooked_duck', 'Roast Duck', 7, 9);
foodDef(I.TROPICAL_FISH, 'tropical_fish', 'Tropical Fish', 1, 0.2);
itemDef({ id: I.INK_SAC, name: 'ink_sac', label: 'Ink Sac', sprite: 'ink_sac' });
itemDef({ id: I.GLOW_INK_SAC, name: 'glow_ink_sac', label: 'Glow Ink Sac', sprite: 'glow_ink_sac' });
itemDef({ id: I.HONEY_BOTTLE, name: 'honey_bottle', label: 'Honey Bottle', sprite: 'honey_bottle', stack: 16, food: 6, sat: 1.2 });
itemDef({ id: I.HONEYCOMB, name: 'honeycomb', label: 'Honeycomb', sprite: 'honeycomb' });
itemDef({ id: I.SLIME_BALL, name: 'slime_ball', label: 'Slimeball', sprite: 'slime_ball' });
itemDef({ id: I.TURTLE_SCUTE, name: 'turtle_scute', label: 'Turtle Scute', sprite: 'turtle_scute' });
itemDef({ id: I.GOAT_HORN, name: 'goat_horn', label: 'Goat Horn', sprite: 'goat_horn', stack: 1 });

/** What eating leaves in your hand: the bowl, bottle or bamboo it came in (0 = nothing). */
export function emptyContainer(id: number): number {
  switch (id) {
    case I.HOT_POT: case I.LOTUS_SOUP: return I.BOWL;
    case I.MAPLE_SYRUP: case I.FLOWER_TEA: case I.HONEY_BOTTLE: return I.GLASS_BOTTLE;
    default: return 0;
  }
}

// --- tables ---
const WIDE_CROSS = [
  B.CHERRY_SAPLING, B.MAPLE_SAPLING, B.BAMBOO_SHOOT, B.FERN, B.LAVENDER, B.RED_TULIP, B.PINK_TULIP, B.YELLOW_TULIP, B.WHITE_TULIP,
  B.WILD_RICE, B.BERRY_BUSH, B.GLOW_BERRY_VINES, B.STALACTITE, B.STALAGMITE, B.AMETHYST_CLUSTER,
];
for (const id of [...WIDE_CROSS, ...AQUATIC]) CROSS_BLOCKS.add(id);
for (const id of [...WIDE_CROSS, ...AQUATIC, ...GROUND_COVER, B.LARGE_GRASS, B.BAMBOO, ...FLOATING, ...CLINGING]) FLOOR_BLOCKS.add(id);
SELF_STACKING.add(B.BAMBOO).add(B.KELP).add(B.STALAGMITE);
HANGING_PLANTS.add(B.GLOW_BERRY_VINES).add(B.STALACTITE);
VINE_BLOCKS.add(B.VINES);
CLIMBABLE.add(B.VINES).add(B.GLOW_BERRY_VINES);
GRAVITY_BLOCKS.add(B.RED_SAND);
for (const t of ['fern', 'large_grass', 'large_grass_top', 'vines']) TINTED_TILES.add(t);

/** Give way when something is placed on them: tufts, litter, fire, lava. */
export const REPLACEABLE = new Set<number>([
  B.TALL_GRASS, B.FERN, B.LARGE_GRASS, B.SEAGRASS, B.LEAF_LITTER, B.VINES, B.GLOW_LICHEN, B.CRIMSON_ROOTS, B.WARPED_ROOTS, B.FIRE, B.LAVA,
]);

/** Which half of a stacked plant this cell shows (crossTile for the new ones). */
function wideCrossTile(id: number, below: number, above: number): string | null {
  if (id === B.KELP) return above === B.KELP ? 'kelp_body' : 'kelp';
  if (id === B.GLOW_BERRY_VINES) return below === id ? 'glow_berry_vines_body' : 'glow_berry_vines';
  if (id === B.STALACTITE) return below === id ? 'stalactite_base' : 'stalactite_tip';
  if (id === B.STALAGMITE) return above === id ? 'stalagmite_base' : 'stalagmite_tip';
  return null;
}

/** Is a new plant held where it stands? null = the usual rules (floor, or
 *  hanging) apply. Used by the support checks and when placing. */
export function plantSupported(get: (x: number, y: number, z: number) => number, x: number, y: number, z: number, id: number): boolean | null {
  if (FLOATING.has(id)) return isWet(get(x, y - 1, z));
  if (CLINGING.has(id)) {
    if (id === B.VINES && get(x, y + 1, z) === B.VINES) return true;
    for (const [dx, dy, dz] of D6) if ((id !== B.VINES || dy !== -1) && isSolid(get(x + dx, y + dy, z + dz))) return true;
    return false;
  }
  if (AQUATIC.has(id)) {
    const b = get(x, y - 1, z);
    return isSolid(b) || (id === B.KELP && b === B.KELP);
  }
  return null;
}

const wideFlam = (burn: number, catchK: number, ...ids: number[]): void => { for (const id of ids) FLAMMABLE.set(id, { burn, catch: catchK }); };
wideFlam(5, 5, B.CHERRY_LOG, B.MAPLE_LOG, B.BAMBOO_BLOCK);
for (const w of NEW_WOODS) wideFlam(20, 5, w[3], w[5], w[6], w[7], w[8], w[11]);
wideFlam(60, 30, B.CHERRY_LEAVES, B.MAPLE_LEAVES, B.ORANGE_MAPLE_LEAVES, B.GOLDEN_MAPLE_LEAVES, B.BAMBOO_LEAVES, B.BAMBOO, B.VINES, B.PAPER_LANTERN, B.BLUE_PAPER_LANTERN);
wideFlam(100, 60, B.PINK_PETALS, B.LEAF_LITTER, B.FERN, B.LARGE_GRASS, B.LAVENDER, B.RED_TULIP, B.PINK_TULIP, B.YELLOW_TULIP, B.WHITE_TULIP, B.BERRY_BUSH, B.WILD_RICE);

const range = (a: number, b: number): number[] => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const WIDE_BLOCKS = range(B.CHERRY_LOG, B.BERRY_BUSH);
for (const id of WIDE_BLOCKS) {
  const d = DEFS.get(id)!;
  OPAQUE_LUT[id] = d.opaque ? 1 : 0;
  OCCLUDE_LUT[id] = d.occludes ? 1 : 0;
}
const doorHalves = new Set<number>(NEW_WOODS.flatMap((w) => [w[9], w[10]]));
// creative: each block beside its relatives, so the panel stays easy to scan
{
  const after = (anchor: number, ...ids: number[]): void => {
    for (const list of [PLACEABLE, CREATIVE_ITEMS]) list.splice(list.indexOf(anchor) + 1, 0, ...ids);
  };
  after(B.JUNGLE_LOG, B.CHERRY_LOG, B.MAPLE_LOG, B.BAMBOO_BLOCK);
  after(B.PLANKS, B.CHERRY_PLANKS, B.MAPLE_PLANKS, B.BAMBOO_PLANKS);
  after(B.JUNGLE_LEAVES, B.CHERRY_LEAVES, B.MAPLE_LEAVES, B.ORANGE_MAPLE_LEAVES, B.GOLDEN_MAPLE_LEAVES, B.BAMBOO_LEAVES);
  after(B.SAPLING, B.CHERRY_SAPLING, B.MAPLE_SAPLING, B.BAMBOO_SHOOT, B.BAMBOO);
  after(B.TALL_GRASS, B.FERN, B.LARGE_GRASS, B.LAVENDER, B.RED_TULIP, B.PINK_TULIP, B.YELLOW_TULIP, B.WHITE_TULIP, B.WILD_RICE, B.BERRY_BUSH,
    B.PINK_PETALS, B.LEAF_LITTER, B.MOSS_CARPET, B.VINES, B.LOTUS_PAD, B.LOTUS_FLOWER, B.KELP, B.SEAGRASS, B.SEA_PICKLE,
    ...CORALS.map((c) => c[1]), ...CORALS.map((c) => c[0]));
  after(B.STONE, B.ANDESITE, B.TUFF, B.CALCITE, B.LIMESTONE, B.DRIPSTONE_BLOCK, B.STALACTITE, B.STALAGMITE);
  after(B.SAND, B.RED_SAND, B.MUD, B.MOSS_BLOCK, B.MYCELIUM);
  after(B.SANDSTONE, B.RED_SANDSTONE);
  after(B.TERRACOTTA, B.RED_TERRACOTTA, B.YELLOW_TERRACOTTA, B.CELADON_TILES, B.ROOF_TILES, B.ROOF_TILE_SLAB, B.ROOF_TILE_STAIRS, B.PRISMARINE_BRICKS);
  after(B.AMETHYST_ORE, B.COPPER_ORE, B.LAPIS_ORE, B.EMERALD_ORE);
  after(B.DIAMOND_BLOCK, B.COPPER_BLOCK, B.LAPIS_BLOCK, B.AMETHYST_BLOCK, B.AMETHYST_CLUSTER);
  after(B.LANTERN, B.PAPER_LANTERN, B.BLUE_PAPER_LANTERN, B.STONE_LANTERN, B.SEA_LANTERN, B.GLOW_LICHEN, B.GLOW_BERRY_VINES);
  after(B.RED_MUSHROOM, B.MUSHROOM_STEM, B.RED_MUSHROOM_BLOCK, B.BROWN_MUSHROOM_BLOCK);
  after(B.OAK_SLAB, ...NEW_WOODS.map((w) => w[5])); after(B.OAK_STAIRS, ...NEW_WOODS.map((w) => w[6]));
  after(B.OAK_FENCE, ...NEW_WOODS.map((w) => w[7])); after(B.FENCE_GATE, ...NEW_WOODS.map((w) => w[8]));
  after(B.TRAPDOOR, ...NEW_WOODS.map((w) => w[11]));
  after(B.MAGMA, B.STEAM_VENT);
  const put = (anchor: number, ...ids: number[]): void => { CREATIVE_ITEMS.splice(CREATIVE_ITEMS.indexOf(anchor) + 1, 0, ...ids); };
  put(I.WOOD_DOOR, I.CHERRY_DOOR, I.MAPLE_DOOR, I.BAMBOO_DOOR);
  put(I.IRON_INGOT, I.COPPER_INGOT); put(I.EMERALD, I.LAPIS);
  put(I.STONE_SWORD, I.COPPER_PICK, I.COPPER_AXE, I.COPPER_SHOVEL, I.COPPER_SWORD);
  put(I.LEATHER_BOOTS, I.RATTAN_HELMET, I.RATTAN_CHEST, I.RATTAN_LEGS, I.RATTAN_BOOTS, I.COPPER_HELMET, I.COPPER_CHEST, I.COPPER_LEGS, I.COPPER_BOOTS, I.TURTLE_HELMET);
  put(I.COOKED_BEEF, I.VENISON, I.COOKED_VENISON, I.RAW_DUCK, I.COOKED_DUCK);
  put(I.COOKED_FISH, I.RAW_SALMON, I.COOKED_SALMON, I.TROPICAL_FISH);
  put(I.APPLE, I.CHERRIES, I.SWEET_BERRIES, I.GLOW_BERRIES, I.CHESTNUT, I.ROASTED_CHESTNUT, I.RICE, I.LOTUS_ROOT, I.DRIED_KELP, I.MAPLE_SYRUP,
    I.HONEY_BOTTLE, I.RICE_BALL, I.SUSHI_ROLL, I.BAMBOO_RICE, I.HOT_POT, I.LOTUS_SOUP, I.BERRY_PIE, I.MOONCAKE, I.PANCAKES, I.SAKURA_MOCHI, I.FLOWER_TEA);
  put(I.SNOWBALL, I.SLIME_BALL, I.HONEYCOMB, I.INK_SAC, I.GLOW_INK_SAC, I.TURTLE_SCUTE);
  put(I.FIREWORK_ROCKET, I.FIRECRACKER, I.PAPER_FAN, I.GOAT_HORN);
}
if (WIDE_BLOCKS.some((id) => !doorHalves.has(id) && !PLACEABLE.includes(id))) throw new Error('a new block is missing from the creative panel');

// the tide lands (nether/blocks.ts, ids 700-749)
// where pets live (pets/bed.ts)
defineBed({ block: blockDef, opaque: OPAQUE_LUT, occlude: OCCLUDE_LUT, shaped: [SHAPED, META_BLOCKS], placeable: PLACEABLE, creative: CREATIVE_ITEMS, after: B.BED });
// what the giant's room is made of (rifts/giant/blocks.ts, ids 860-899)
defineGiant(blockDef, OPAQUE_LUT, OCCLUDE_LUT);
const REG = { block: blockDef, item: itemDef, opaque: OPAQUE_LUT, occlude: OCCLUDE_LUT, cross: CROSS_BLOCKS, floor: FLOOR_BLOCKS, lights: WIDE_LIGHTS, placeable: PLACEABLE, creative: CREATIVE_ITEMS, quartz: I.QUARTZ, nugget: I.GOLD_NUGGET };
defineNether(REG);
defineClock(REG); // the clocktower (rifts/clock/blocks.ts, ids 820-859)
// the painted scroll (rifts/ink, ids 760-819)
defineInk({ ...REG, climb: CLIMBABLE });
// what beaten rifts bring into the main world (src/echoes, ids 900-939)
defineEchoes({ ...REG, shaped: [SHAPED, META_BLOCKS] });
defineToys(REG); // toy blocks, cloth and buttons (rifts/giant/toys.ts, ids 880-899)
defineDrift(REG, GRAVITY_BLOCKS); // roof tiles that come down slowly (rifts/city/tiles.ts, ids 893-895)
definePatch({ ...REG, slabs: SLAB_IDS, shaped: [SHAPED, META_BLOCKS] }); // the unfinished world (rifts/patch, ids 950-989)
