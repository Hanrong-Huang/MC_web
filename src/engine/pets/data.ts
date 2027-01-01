// The rules of catching and of growing pets, as data and small sums: chances,
// levels, and what each species becomes. No drawing and no game state in here.

import { mobLabel } from '../Blocks';
import { GOLDEN_ORB, HEART_ORB } from './items';

// --- catching --------------------------------------------------------------------------

/** 0 ordinary, 1 strong, 2 elite (the ones that live in rifts) */
export type Rank = 0 | 1 | 2;
const STRONG = new Set<string>(['hoglin', 'wither_skeleton', 'hornstove', 'forge_guard', 'whale_calf']);
const ELITE = new Set<string>();
/** More strong or elite creatures from other modules. */
export function setRank(kind: string, rank: Rank): void { STRONG.delete(kind); ELITE.delete(kind); if (rank) (rank === 2 ? ELITE : STRONG).add(kind); }
export const rankOf = (kind: string): Rank => (ELITE.has(kind) ? 2 : STRONG.has(kind) ? 1 : 0);

/** a plain orb's chance with a fifth of the health left */
const BASE = [0.95, 0.5667, 0.3333];
/** what is left of it at full health */
const FULL = 0.63;

/** Chance (0..1) that an orb holds a creature of this rank with `health` (0..1) left. */
export function catchChance(orb: number, rank: Rank, health: number): number {
  if (orb === HEART_ORB) return 1;
  const h = Math.max(0, Math.min(1, health));
  const c = BASE[rank] * (1 - (1 - FULL) * (h - 0.2) / 0.8) * (orb === GOLDEN_ORB ? 1.5 : 1);
  return Math.max(0, Math.min(1, c));
}
/** How the ring shows it: 0 hard, 1 a fair chance, 2 as good as certain. */
export const odds = (chance: number): 0 | 1 | 2 => (chance < 0.4 ? 0 : chance < 0.8 ? 1 : 2);
/** seconds before a creature that broke free can be thrown at again */
export const ANGRY = 3;

// --- growing -----------------------------------------------------------------------------

export const MAX_LEVEL = 30;
/** pets out at once, and how many of them may come from a boss */
export const MAX_OUT = 3, MAX_BOSS = 1;
/** pets one player can keep (a server stores no more than 48 creatures with a player) */
export const MAX_PETS = 40;
/** seconds a beaten pet rests in its orb */
export const REST = 300;
export const SKILL_LEVEL = 15;

/** Health and hit at level 1 and at level 30. The fight and the pet's card both
 *  read them here; a species without a line of its own has PLAIN. */
export interface Stats { hp: [number, number]; hit: [number, number] }
const PLAIN: Stats = { hp: [20, 40], hit: [3, 7] };
const STATS: Record<string, Stats> = {
  zombie: { hp: [26, 50], hit: [3, 6.5] }, // slow and tough
  skeleton: { hp: [16, 32], hit: [4, 8.5] }, // thin, and hits hard
  spider: { hp: [18, 34], hit: [3.5, 8] }, // thin-skinned, a quick bite
  creeper: { hp: [18, 36], hit: [3, 7] },
  slime: { hp: [24, 54], hit: [2, 5.5] }, // soft all round
  phantom: { hp: [16, 32], hit: [4, 8] },
  cave_spider: { hp: [14, 28], hit: [4.5, 9] }, // the smallest, the sharpest bite
  gloomlure: { hp: [22, 42], hit: [4.5, 9] },
  husk: { hp: [28, 54], hit: [3, 6.5] },
  drowned: { hp: [24, 46], hit: [3.5, 7] },
  stray: { hp: [18, 34], hit: [4, 8] },
  cinderling: { hp: [14, 28], hit: [4, 8.5] },
  ashstalker: { hp: [20, 38], hit: [4.5, 9] },
  emberghast: { hp: [14, 30], hit: [4.5, 9] }, // from far off
  magma_cube: { hp: [26, 56], hit: [3, 6.5] },
  blaze: { hp: [18, 34], hit: [3, 6] }, // from far off, and fast
  piglin: { hp: [20, 40], hit: [4, 8] },
  zombified_piglin: { hp: [22, 44], hit: [4, 8] },
  hoglin: { hp: [32, 62], hit: [4, 8.5] },
  wither_skeleton: { hp: [24, 46], hit: [5, 10] },
  lampwick: { hp: [14, 28], hit: [3, 6.5] },
  shellcrab: { hp: [30, 60], hit: [2.5, 5.5] },
  ash_fox: { hp: [18, 36], hit: [3.5, 7.5] },
  hornstove: { hp: [30, 58], hit: [4.5, 9] },
  forge_guard: { hp: [34, 66], hit: [4.5, 9] },
  whale_calf: { hp: [30, 60], hit: [2.5, 6] },
  eaves_ray: { hp: [22, 44], hit: [3.5, 7.5] },
  ink_carp: { hp: [24, 48], hit: [3.5, 7.5] },
  cog_owl: { hp: [20, 42], hit: [4, 8] },
  fluffling: { hp: [28, 60], hit: [2.5, 6] }, // takes a beating, hits softly
};
export const statsOf = (sp: string): Stats => STATS[sp] ?? PLAIN;
const grown = ([a, b]: [number, number], level: number): number => a + (b - a) * (level - 1) / (MAX_LEVEL - 1);
export const petHealth = (sp: string, level: number): number => Math.round(grown(statsOf(sp).hp, level));
export const petHit = (sp: string, level: number): number => Math.round(grown(statsOf(sp).hit, level) * 2) / 2;
/** Experience from this level to the next. */
export const xpFor = (level: number): number => 10 + level * 3;
/** Experience for a beaten monster, by its full health (about 270 of them take a pet from 1 to 30). */
export const xpOf = (health: number): number => Math.max(2, Math.min(40, Math.round(3 + health / 8)));

// --- species ---------------------------------------------------------------------------------

export interface Form {
  name: string;
  /** the creature (EntityManager kind) and coat that show it; absent = no model yet */
  kind?: string; coat?: number;
  /** level it takes, and whether it also takes shards */
  level: number; shards?: number;
  /** what it can do from this form on */
  does: string;
}
export interface Species {
  id: string;
  /** a boss's young: one of these along at a time */
  boss?: boolean;
  forms: Form[];
  /** learnt at SKILL_LEVEL */
  skill?: string;
}

const line = (id: string, boss: boolean, kind: string | null, a: [string, string], b: [string, string], c: [string, string]): Species => ({
  id, ...(boss ? { boss } : {}),
  forms: [a, b, c].map(([name, does], i) => ({ name, does, level: [1, 10, MAX_LEVEL][i], ...(i === 2 ? { shards: 3 } : {}), ...(kind ? { kind, coat: i } : {}) })),
});

/** The species with three forms. */
export const LINES: Species[] = [
  line('eaves_ray', true, 'eaves_ray',
    ['Eaves Ray', 'Falling from a height, you sink slowly under it. Sneak to drop.'],
    ['Soaring Ray', 'Glide without wings: press jump while you fall.'],
    ['Roofback Ray', 'Ride it and fly for 20 seconds; it is fresh again when it lands.']),
  line('ink_carp', true, 'ink_carp',
    ['Ink Carp', 'You breathe under water beside it.'],
    ['Leaping Carp', 'You walk on water. Sneak to sink.'],
    ['Ink Dragon', 'Ride it low over the water; it slides a way on land too.']),
  line('cog_owl', true, 'cog_owl',
    ['Cog Owl', 'It lights the night and the caves around you.'],
    ['Chiming Owl', 'It calls before nightfall and before the lava tide rises.'],
    ['Timekeeper Owl', 'It hears the nearest ore behind the rock. Press it to ask.']),
  line('fluffling', true, 'fluffling',
    ['Fluffling', 'It fetches what lies around you.'],
    ['Fluffcat', 'It carries 9 stacks. Press it to open its bag.'],
    ['Clockwork Cat', 'It carries 27 stacks, and you can ride it. Sneak and press it for the bag.']),
  line('blocklet', true, 'blocklet',
    ['Blocklet', 'It gives you a leg up: jump at a wall two blocks high and you\'re over.'],
    ['Block Trio', 'Walk off an edge and it makes a bridge three blocks long. Sneak to drop.'],
    ['Little Patchwork', 'You can ride it. It jumps three blocks high.']),
  line('whale_calf', false, 'whale_calf',
    ['Bone Whale Calf', 'In lava it holds you up and tows you for 6 seconds.'],
    ['Bone Whale', 'Ride it across the lava sea.'],
    ['Ancient Bone Whale', 'It dives into the lava with you: look down and go.']),
  line('ash_fox', false, 'ash_fox',
    ['Ash Fox', 'It steals one more drop from every monster.'],
    ['Smoketail Fox', 'It scents buried chests and shows you the way.'],
    ['Blazetail Fox', 'With three monsters around you, it lets out smoke and they lose you.']),
];
const BY_ID = new Map(LINES.map((s) => [s.id, s]));

/** What today's monsters learn at level 15. */
export const SKILLS: Record<string, string> = {
  spider: 'You climb walls: walk into one and hold jump.',
  creeper: 'Hold a pickaxe and press it: it blasts a tunnel the way you look, and lives.',
  shellcrab: 'It turns aside arrows and fireballs meant for you.',
  lampwick: 'It lights the dark around you. Press it with raw food in hand to cook it.',
};
export const FIGHTS = 'It fights beside you.';
/** How a monster fights as a pet, where it is not simply fists or teeth. */
export const WAYS: Record<string, string> = {
  zombie: 'Slow, but it can take a lot of beating.',
  skeleton: 'It breaks easily and hits hard.',
  spider: 'A quick bite, and it does not wait to be asked.',
  creeper: 'It fights beside you, and does not blow up.',
  slime: 'It hops right on top of them.',
  phantom: 'It flies over your head and dives at them.',
  cave_spider: 'The smallest of all, and it bites as hard as a hunter.',
  gloomlure: 'It strikes much harder than you would think.',
  husk: 'Tougher than a zombie, and just as patient.',
  drowned: 'Unhurried, and hard to wear down.',
  stray: 'A little tougher than a skeleton, and it hits hard.',
  cinderling: 'It bites faster than any other pet. Fire does nothing to it.',
  ashstalker: 'It runs them down and bites hard.',
  emberghast: 'It hangs back in the air and throws fireballs.',
  magma_cube: 'It hops right on top of them. Fire does nothing to it.',
  blaze: 'It hovers and throws small fireballs, one after another.',
  piglin: 'It hits hard, and wants no gold for it.',
  zombified_piglin: 'It hits as hard as a piglin and lasts longer. Fire does nothing to it.',
  hoglin: 'A wall with tusks: very tough, and it hits hard.',
  wither_skeleton: 'The hardest blow of any pet. Fire does nothing to it.',
  lampwick: 'It flies beside you with its flame.',
  shellcrab: 'It takes a great deal and hits softly.',
  hornstove: 'Strong, heavy and hard to bring down.',
  forge_guard: 'The toughest of them all.',
};

/** Species by id: one with three forms, or a monster caught as it is. */
export function speciesOf(id: string): Species {
  let s = BY_ID.get(id);
  if (!s) {
    s = { id, forms: [{ name: mobLabel(id), kind: id, level: 1, does: WAYS[id] ?? FIGHTS }], ...(SKILLS[id] ? { skill: SKILLS[id] } : {}) };
    BY_ID.set(id, s);
  }
  return s;
}
/** The species a wild creature belongs to. */
export const speciesFor = (kind: string): string => LINES.find((s) => s.forms.some((f) => f.kind === kind))?.id ?? kind;
/** Can it be shown yet? */
export const playable = (id: string): boolean => speciesOf(id).forms.every((f) => !!f.kind);

/** The bodies by form: width and height of the box, and how high a rider sits. */
export const BODY: Record<string, { w: number; h: number; seat: number }[]> = {
  eaves_ray: [{ w: 0.7, h: 0.35, seat: 0.4 }, { w: 1.1, h: 0.45, seat: 0.5 }, { w: 1.7, h: 0.6, seat: 0.62 }],
  ink_carp: [{ w: 0.5, h: 0.5, seat: 0.4 }, { w: 0.65, h: 0.65, seat: 0.5 }, { w: 1.1, h: 0.95, seat: 0.98 }],
  cog_owl: [{ w: 0.5, h: 0.85, seat: 0.8 }, { w: 0.65, h: 1.15, seat: 1 }, { w: 0.95, h: 1.55, seat: 1.4 }],
  fluffling: [{ w: 0.55, h: 0.55, seat: 0.5 }, { w: 0.65, h: 1, seat: 0.8 }, { w: 1.1, h: 1.6, seat: 1.5 }],
  blocklet: [{ w: 0.5, h: 0.55, seat: 0.5 }, { w: 0.5, h: 1.3, seat: 1.2 }, { w: 1.1, h: 1.55, seat: 1.55 }],
  ash_fox: [{ w: 0.6, h: 0.7, seat: 0.6 }, { w: 0.65, h: 0.85, seat: 0.7 }, { w: 0.85, h: 1.1, seat: 0.9 }],
  whale_calf: [{ w: 0.85, h: 0.65, seat: 0.6 }, { w: 1.5, h: 0.95, seat: 0.92 }, { w: 1.8, h: 1.2, seat: 1.18 }],
};
export const bodyOf = (kind: string, form: number): { w: number; h: number; seat: number } | null => { const b = BODY[kind]; return b ? b[form] ?? b[0] : null; };
/** seconds the ray's last form flies before it has to land */
export const RIDE_AIR = 20;
/** stacks a cat carries, by form */
export const BAG = [0, 9, 27];
/** pets that can live at a pet bed */
export const MAX_HOME = 8;
