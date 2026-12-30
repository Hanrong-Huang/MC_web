// Finding an item by what somebody typed. Shared by the server and the game;
// only the game also knows what an item is called in its player's language.

import { CREATIVE_ITEMS, allDefs, type Def } from '../engine/Blocks';

/** "Iron Sword", "iron-sword" and "minecraft:iron_sword" are all the same item. */
const plain = (s: string): string => s.normalize('NFKC').toLowerCase().replace(/^minecraft:/, '').replace(/[\s_\-'’:：]+/g, '');

/** By its name first ("iron_sword"), then by its label ("Iron Sword", or what `say` makes of that). */
export function findItem(typed: string, say?: (label: string) => string): Def | null {
  const want = plain(typed);
  if (!want) return null;
  const all = allDefs().filter((d) => d.id > 0);
  const named = all.filter((d) => plain(d.label) === want || (say && plain(say(d.label)) === want));
  // (a crop's stages and a door's halves share one label with the item itself)
  return all.find((d) => plain(d.name) === want) ?? named.find((d) => CREATIVE_ITEMS.includes(d.id)) ?? named[0] ?? null;
}

const labels = new Map<string, string>();
/** What an item is called, in English. */
export function labelOf(name: string): string {
  if (!labels.size) for (const d of allDefs()) labels.set(d.name, d.label);
  return labels.get(name) ?? name;
}

/** The item and count at the end of a command: a name of several words needs no quotes. */
export function readItem(words: readonly string[]): { item: string; count: string | undefined } {
  const last = words[words.length - 1], n = words.length > 1 && /^-?\d+(\.\d+)?$/.test(last);
  return { item: words.slice(0, n ? -1 : undefined).join(' '), count: n ? last : undefined };
}
