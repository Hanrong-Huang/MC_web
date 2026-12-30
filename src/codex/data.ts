// What the book can hold, as plain lists: every creature and how it comes to be
// known, the places, and the pieces of the story. The words and the pictures are
// elsewhere (facts.ts, story.ts, art/), loaded when the book is first opened.

import { RIFT_IDS, type RiftId } from '../rifts/ids';
import type { Place } from '../engine/nether/ids';

export type Group = 'over' | 'nether' | RiftId;
/** what brings its colours: an orb, a friendly hand, or a won fight */
export type How = 'catch' | 'friend' | 'beat';
export interface Creature {
  /** the creature's kind; in a rift with the rift before it: 'city:imp' */
  id: string;
  group: Group; how: How;
  /** lives only in worlds from before the tide */
  old?: boolean;
  /** a rift's boss: beaten and caught are one there */
  boss?: boolean;
}

const list = (group: Group, how: How, kinds: string, more: Partial<Creature> = {}): Creature[] =>
  kinds.split(' ').map((k) => ({ id: RIFT_IDS.includes(group as RiftId) ? `${group}:${k}` : k, group, how, ...more }));

export const CREATURES: readonly Creature[] = [
  ...list('over', 'friend', 'pig cow sheep chicken rabbit wolf cat horse villager'),
  ...list('over', 'friend', 'fox deer hedgehog bee frog duck goat panda red_panda parrot capybara camel shroomling penguin polar_bear turtle dolphin'),
  ...list('over', 'beat', 'cod salmon tropical_fish squid glow_squid jellyfish bat stone_guardian'),
  ...list('over', 'catch', 'zombie skeleton spider creeper slime cave_spider drowned husk stray phantom gloomlure'),
  ...list('nether', 'catch', 'lampwick shellcrab hornstove ash_fox forge_guard whale_calf'),
  ...list('nether', 'friend', 'charcoal_trader wavestrider bone_whale'),
  ...list('nether', 'catch', 'cinderling ashstalker emberghast piglin zombified_piglin hoglin blaze wither_skeleton magma_cube', { old: true }),
  ...list('nether', 'friend', 'strider', { old: true }),
  ...list('city', 'beat', 'imp guard bearer house doors'), ...list('city', 'catch', 'ray', { boss: true }),
  ...list('ink', 'beat', 'man lancer imp crane carp seal'), ...list('ink', 'catch', 'dragon', { boss: true }),
  ...list('clock', 'beat', 'guard bow beetle bell'), ...list('clock', 'catch', 'keeper', { boss: true }),
  ...list('giant', 'beat', 'beetle soldier top major'), ...list('giant', 'catch', 'cat', { boss: true }),
];
export const CREATURE = new Map(CREATURES.map((c) => [c.id, c]));
export const BOSS: Partial<Record<RiftId, string>> = Object.fromEntries(CREATURES.filter((c) => c.boss).map((c) => [c.group, c.id]));

// --- places -----------------------------------------------------------------------------

export const NETHER_PLACES: readonly Place[] = ['glass', 'hearth', 'glowmoss', 'bone', 'upflow'];
export const ECHOES = ['city', 'ink', 'clock', 'giant'] as const;
/** two abilities laid over each other, each with a kind of place it is made for */
export const PAIRS = ['flip+rewind', 'flip+brush', 'flip+shrink', 'brush+rewind', 'brush+shrink', 'shrink+rewind'] as const;
export type PairId = typeof PAIRS[number];
export const pairId = (a: string, b: string): PairId | null => PAIRS.find((p) => p === `${a}+${b}` || p === `${b}+${a}`) ?? null;

/** Everything on the page of places: 'rift:city', 'nether:glass', 'echo:city', 'pair:flip+rewind'. */
export const PLACES_ALL: readonly string[] = [
  ...RIFT_IDS.map((r) => `rift:${r}`), ...NETHER_PLACES.map((p) => `nether:${p}`), ...ECHOES.map((e) => `echo:${e}`), ...PAIRS.map((p) => `pair:${p}`),
];

// --- the story ----------------------------------------------------------------------------

/** where pieces lie, five in each */
export const CHAPTERS = ['city', 'ink', 'clock', 'giant', 'nether', 'patch'] as const;
export type Chapter = typeof CHAPTERS[number];
export const EACH = 5;
/** 'city:1' .. 'patch:5' */
export const PIECES: readonly string[] = CHAPTERS.flatMap((c) => [1, 2, 3, 4, 5].map((n) => `${c}:${n}`));
