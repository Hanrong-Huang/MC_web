// What items are called, and the line under the name when one is taken in hand.

import { getLang, m, t, type Msg } from '../i18n';
import { GOLDEN_ORB, HEART_ORB, PET_BED, RIFT_SHARD } from './pets/items';
import { RATTAN } from './Rattan';
import { TIDE_TIPS } from './nether/blocks';
import { E } from '../echoes/ids';
import { FOLK_TIPS } from '../rifts/folk/items';
import { allDefs, B, I, CREATIVE_ITEMS, ENCHANTS, ROMAN, def, mobLabel, type Def } from './Blocks';

/** "Sharpness III, Unbreaking II": goes into a text as a list. */
export function enchantList(ench: Record<string, number>): Msg[] {
  return Object.entries(ench).map(([id, level]) =>
    m('{name} {level}', { name: m(ENCHANTS.find((x) => x.id === id)?.label ?? id), level: ROMAN[level] ?? level }));
}

const BUCKET = '{use} to pour it out', SEEDS = 'plant on farmland; fruit grows beside the stem';
/** One line on how to use a thing. {use} is a right-click or a tap, {hold} holding either. */
export const TIPS: Record<number, string> = {
  [I.MOB_CATCHER]: '{use} to throw it at a monster; the weaker, the easier',
  [GOLDEN_ORB]: 'catches strong monsters far more often', [HEART_ORB]: 'never fails', [RIFT_SHARD]: 'for a pet\'s last change, or the best orb',
  [I.MOB_CATCHER_FILLED]: '{use} to let your pet out',
  [I.COMPASS]: 'carry it to show heading on the minimap',
  [I.CLOCK]: 'carry it to show world time',
  [I.FISHING_ROD]: '{use} water to cast, and again when the float dips',
  [I.SADDLE]: '{use} a tame horse or a strider',
  [I.BONE]: '{use} a wolf to befriend it, or craft bone meal',
  [I.BONE_MEAL]: '{use} a crop, sapling or grass to make it grow',
  [I.FLINT_AND_STEEL]: '{use} to light a fire',
  [I.WATER_BUCKET]: BUCKET, [I.LAVA_BUCKET]: BUCKET,
  [I.MINECART]: '{use} a rail to place it',
  [B.BED]: 'sleep through the night in it; it sets where you wake up',
  [I.HOE]: '{use} dirt or grass to make farmland',
  [I.SHIELD]: '{hold} to block attacks from the front',
  [I.SPYGLASS]: '{hold} to zoom in',
  [I.SHEARS]: '{use} a sheep for wool, or snip leaves whole',
  [I.BUCKET]: 'scoop water or lava, or milk a cow',
  [I.MILK_BUCKET]: 'drink to clear all status effects',
  [I.MAP]: 'hold it to see the land around you',
  [I.RECOVERY_COMPASS]: 'points to where you last died',
  [I.GLIDER]: 'wear it, then press jump while falling to glide',
  [I.FIREWORK_ROCKET]: '{use} while gliding for a boost',
  [I.WARP_PEARL]: 'throw it to teleport where it lands',
  [I.GLASS_BOTTLE]: '{use} water to fill it, then brew at a crafting table',
  [I.PUMPKIN_SEEDS]: SEEDS, [I.MELON_SEEDS]: SEEDS,
  [B.ENCHANTING_TABLE]: '{use} it holding a tool; bookshelves make it stronger',
  [B.ANVIL]: '{use} it holding a worn tool to mend it',
  [B.CAMPFIRE]: '{use} it with raw food to cook',
  [PET_BED]: 'place it and {use} it: up to eight pets can live there',
  [B.COMPOSTER]: 'fill it with plants to make bone meal',
  [I.SEEDS]: 'plant on farmland', [I.BEETROOT_SEEDS]: 'plant on farmland',
  [I.CARROT]: 'eat it, or plant it on farmland', [I.POTATO]: 'eat it, or plant it on farmland',
  ...TIDE_TIPS,
  ...Object.fromEntries(RATTAN.map((id) => [id, 'light, and good against arrows, but it catches fire'])),
  [E.TILE_LANTERN]: 'falling near it doesn\'t hurt', [E.LIVING_PICTURE]: 'dyeing near it uses no dye', [E.HOUSE_CLOCK]: 'furnaces near it go twice as fast', [E.TIN_CAT]: 'the Huodou won\'t come near it',
  [E.BLANK_BLOCK]: 'put all five trophies near it to open a rift of your own',
  [E.TILE_BOOTS]: 'fall from high up and you hit everything around you, and only take half the damage',
  [E.STRAW_CLOAK]: 'when you\'re hit, ink splashes out and slows enemies nearby',
  [E.POCKET_WATCH]: '{hold} to freeze everything nearby for 3 seconds',
  [E.PIN_LANCE]: 'reaches further than a sword',
  ...FOLK_TIPS,
};

/** The same for whole groups of items. */
export const GROUP_TIPS = { bow: '{hold} to draw, let go to shoot; needs arrows', boat: '{use} water, then {use} the boat to get in', wear: '{use} to put it on' };

/** The name of a stack, and " - " its tip (the HUD writes the two in different colours). */
export function itemHint(id: number, touch: boolean, mob?: string, ench?: Record<string, number>): string {
  const d = def(id);
  const tip = TIPS[id] ?? (d.bow ? GROUP_TIPS.bow : undefined) ?? (d.name === 'oak_boat' ? GROUP_TIPS.boat : d.armor ? GROUP_TIPS.wear : '');
  const how = tip ? t(tip, { use: touch ? m('tap') : m('right-click'), hold: touch ? m('hold') : m('hold right-click') })
    : ench ? t('{list}', { list: enchantList(ench) }) : '';
  const name: Msg = id === I.MOB_CATCHER_FILLED && mob ? m('Captured {mob}', { mob: m(mobLabel(mob)) }) : m(d.label);
  return `${t(name.t, name.v)}${how ? ` - ${how}` : ''}`;
}

// --- finding an item by its name ------------------------------------------------------

const plain = (s: string): string => s.toLowerCase().replace(/^minecraft:/, '').replace(/[\s-]+/g, '_');

/** Of several with one name (a bed's two halves, the stages of a crop), the one people carry. */
function byName(want: string, name: (d: Def) => string): number {
  let id = -1;
  for (const d of allDefs()) {
    if (plain(name(d)) !== want) continue;
    if (CREATIVE_ITEMS.includes(d.id)) return d.id;
    if (id < 0) id = d.id;
  }
  return id;
}

/** An item or block id from a typed name: its registry name ("diamond_sword",
 *  "minecraft:" prefix allowed) or its label ("Diamond Sword"); -1 if none. */
export function itemByEnglish(raw: string): number {
  const want = plain(raw), id = byName(want, (d) => d.name);
  return id >= 0 ? id : byName(want, (d) => d.label);
}

/** The same, or its Chinese name, whatever language this player uses. */
export async function findItem(raw: string): Promise<number> {
  const id = itemByEnglish(raw.trim());
  if (id >= 0 || !/[^\x00-\x7f]/.test(raw)) return id;
  const zh = (await import('../i18n/zh')).default;
  return byName(plain(raw.trim()), (d) => zh[d.label] ?? '');
}

let names: { lang: string; list: string[] } | null = null;
/** Every item name, for the /give suggestions: the English ids, and what the player calls them. */
export function itemNames(): string[] {
  const lang = getLang();
  if (names?.lang === lang) return names.list;
  const ids = allDefs().map((d) => d.name).sort();
  const own = lang === 'en' ? [] : [...new Set(CREATIVE_ITEMS.map((id) => t(def(id).label)))].filter((s) => !/\s/.test(s));
  return (names = { lang, list: [...ids, ...own] }).list;
}
