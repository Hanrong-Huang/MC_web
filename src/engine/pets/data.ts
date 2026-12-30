// The rules of catching and of growing pets, as data and small sums: chances,
// levels, and what each species becomes. No drawing and no game state in here.

import { mobLabel } from '../Blocks';
import { GOLDEN_ORB, HEART_ORB } from './items';

// --- catching --------------------------------------------------------------------------

/** 0 ordinary, 1 strong, 2 elite (the ones that live in rifts) */
export type Rank = 0 | 1 | 2;
const STRONG = new Set<string>(['hoglin', 'wither_skeleton', 'whale_calf']);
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

/** Every species is the same at the same level: 20 to 40 health, 3 to 7 a hit. */
export const petHealth = (level: number): number => 20 + Math.round((level - 1) * 20 / (MAX_LEVEL - 1));
export const petHit = (level: number): number => 3 + Math.round((level - 1) * 8 / (MAX_LEVEL - 1)) / 2;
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
  line('ink_carp', true, null,
    ['Ink Carp', 'You breathe under water.'],
    ['Leaping Carp', 'You walk on water.'],
    ['Ink Dragon', 'Ride it low over the water; it slides a way on land too.']),
  line('cog_owl', true, null,
    ['Cog Owl', 'It lights the night and the caves around you.'],
    ['Chiming Owl', 'It warns you of nightfall, the rising tide and the midnight bell.'],
    ['Timekeeper Owl', 'It hears the ore behind a wall.']),
  line('fluffling', true, null,
    ['Fluffling', 'It fetches what lies around you.'],
    ['Fluffcat', 'It carries 9 stacks.'],
    ['Clockwork Cat', 'It carries 27 stacks, and you can ride it.']),
  line('whale_calf', false, null,
    ['Bone Whale Calf', 'It tows you a short way through lava.'],
    ['Bone Whale', 'Ride it across the lava sea.'],
    ['Ancient Bone Whale', 'It dives to the ruins under the lava.']),
  line('ash_fox', false, 'ash_fox',
    ['Ash Fox', 'It steals one more drop from every monster.'],
    ['Smoketail Fox', 'It scents buried treasure.'],
    ['Blazetail Fox', 'Surrounded, it lets out smoke and nothing can find you.']),
];
const BY_ID = new Map(LINES.map((s) => [s.id, s]));

/** What today's monsters learn at level 15. */
export const SKILLS: Record<string, string> = {
  spider: 'You climb walls: walk into one and hold jump.',
  creeper: 'Hold a pickaxe and press it: it blasts a tunnel the way you look, and lives.',
};
export const FIGHTS = 'It fights beside you.';

/** Species by id: one with three forms, or a monster caught as it is. */
export function speciesOf(id: string): Species {
  let s = BY_ID.get(id);
  if (!s) {
    s = { id, forms: [{ name: mobLabel(id), kind: id, level: 1, does: FIGHTS }], ...(SKILLS[id] ? { skill: SKILLS[id] } : {}) };
    BY_ID.set(id, s);
  }
  return s;
}
/** The species a wild creature belongs to. */
export const speciesFor = (kind: string): string => LINES.find((s) => s.forms.some((f) => f.kind === kind))?.id ?? kind;
/** Can it be shown yet? */
export const playable = (id: string): boolean => speciesOf(id).forms.every((f) => !!f.kind);

/** The rays' bodies by form: width and height of the box, and how high its rider sits. */
export const RAY_BODY = [{ w: 0.7, h: 0.35, seat: 0.4 }, { w: 1.1, h: 0.45, seat: 0.5 }, { w: 1.7, h: 0.6, seat: 0.62 }];
/** seconds the last form flies before it has to land */
export const RIDE_AIR = 20;
