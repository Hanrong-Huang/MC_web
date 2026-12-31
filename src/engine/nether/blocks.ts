// The blocks and items of the tide lands. Blocks.ts calls this once at its end
// and hands over what is needed, so nothing here is imported in a circle.

import type { Def } from '../Blocks';
import { N } from './ids';

export interface BlockReg {
  block(d: Partial<Def> & { id: number; name: string; label: string; hardness: number; sound: Def['sound']; faces: Def['faces'] }): void;
  item(d: Partial<Def> & { id: number; name: string; label: string; sprite: string }): void;
  opaque: Uint8Array; occlude: Uint8Array;
  cross: Set<number>; floor: Set<number>; lights: Map<number, number>;
  placeable: number[]; creative: number[];
  quartz: number; nugget: number;
}

export const GLASS_NOTES = [N.GLASS_0, N.GLASS_1, N.GLASS_2, N.GLASS_3, N.GLASS_4] as const;

/** what cannot be taken along, or only grows */
const HIDDEN = new Set<number>([N.UNBORN, N.POD, N.POD_DRY, N.FURROW, N.SPROUT_1, N.SPROUT_2, N.SPROUT_3, N.LAST_FIRE, N.BANKED]);

export function defineNether(r: BlockReg): void {
  const all = (t: string): Def['faces'] => ({ top: t, bottom: t, sides: t });
  const show: number[] = [];
  const add = (id: number, name: string, label: string, hardness: number, sound: Def['sound'], faces: Def['faces'], extra: Partial<Def> = {}): void => {
    r.block({ id, name, label, hardness, sound, faces, ...extra });
    const solid = extra.opaque ?? true;
    r.opaque[id] = solid ? 1 : 0; r.occlude[id] = (extra.occludes ?? true) ? 1 : 0;
    show.push(id);
  };
  const pick = { tool: 'pickaxe', minTier: 2 } as const;
  const thin = { solid: false, opaque: false, occludes: false } as const;

  // the sea and the upward falls are drawn by nether/SeaMesh.ts, not as blocks
  for (const [id, name, label] of [[N.TIDE, 'lava_tide', 'Lava Tide'], [N.UPFLOW, 'upflow', 'Upflow']] as const) {
    r.block({ id, name, label, hardness: -1, sound: 'none', faces: all('lava'), drop: null, ...thin });
    r.opaque[id] = 0; r.occlude[id] = 0;
  }
  add(N.CINDERSTONE, 'cinderstone', 'Cinderstone', 0.6, 'stone', all('cinderstone'), pick);
  add(N.SHORE_STONE, 'shore_stone', 'Shore Stone', 1, 'stone', { top: 'shore_stone_top', bottom: 'cinderstone', sides: 'shore_stone' }, pick);
  add(N.GLASS_SAND, 'glass_sand', 'Glass Sand', 0.5, 'sand', all('glass_sand'), { tool: 'shovel' });
  GLASS_NOTES.forEach((id, i) => add(id, `singing_glass_${i}`, ['Amber Singing Glass', 'Rose Singing Glass', 'Violet Singing Glass', 'Blue Singing Glass', 'Green Singing Glass'][i],
    1.2, 'glass', { top: `singing_glass_${i}_top`, bottom: `singing_glass_${i}_top`, sides: `singing_glass_${i}` }, { tool: 'pickaxe' }));
  add(N.GLASS_CRACKED, 'cracked_glass', 'Cracked Singing Glass', 0.6, 'glass', all('cracked_glass'), { tool: 'pickaxe', drop: { id: N.TIDE_GLASS, min: 1, max: 2 } });
  add(N.CINDER_QUARTZ, 'cinder_quartz_ore', 'Cinder Quartz Ore', 1.6, 'stone', all('cinder_quartz_ore'), { ...pick, drop: { id: r.quartz, min: 1, max: 2 } });
  add(N.CINDER_GOLD, 'cinder_gold_ore', 'Cinder Gold Ore', 1.6, 'stone', all('cinder_gold_ore'), { ...pick, drop: { id: r.nugget, min: 2, max: 6 } });
  add(N.TIDE_GLASS_ORE, 'tide_glass_ore', 'Tide Glass Ore', 2, 'stone', all('tide_glass_ore'), { ...pick, drop: { id: N.TIDE_GLASS, min: 1, max: 3 } });
  add(N.TIDE_GLASS_BLOCK, 'tide_glass_block', 'Block of Tide Glass', 1, 'glass', all('tide_glass_block'), { tool: 'pickaxe' });
  add(N.HEARTH_SOIL, 'hearth_soil', 'Hearth Soil', 0.6, 'grass', { top: 'hearth_soil_top', bottom: 'cinderstone', sides: 'hearth_soil' }, { tool: 'shovel' });
  add(N.HEARTHWOOD, 'hearthwood', 'Hearthwood Log', 2, 'wood', { top: 'hearthwood_top', bottom: 'hearthwood_top', sides: 'hearthwood' }, { tool: 'axe' });
  add(N.HEARTH_CROWN, 'hearth_crown', 'Ember Leaves', 0.3, 'grass', all('hearth_crown'), { opaque: false, occludes: true });
  // the Bellows Wood, well and ill
  add(N.SAC, 'breath_sac', 'Breath Sac', 0.5, 'grass', all('breath_sac'));
  add(N.SAC_RIB, 'sac_rib', 'Sac Rib', 1, 'wood', all('sac_rib'), { tool: 'axe' });
  add(N.BREATHWOOD, 'breathwood', 'Breathwood', 2, 'wood', { top: 'breathwood_top', bottom: 'breathwood_top', sides: 'breathwood' }, { tool: 'axe' });
  add(N.SAC_DRY, 'dry_sac', 'Slack Sac', 0.4, 'grass', all('dry_sac'));
  add(N.DRY_WOOD, 'dry_breathwood', 'Parched Breathwood', 1.6, 'wood', { top: 'dry_breathwood_top', bottom: 'dry_breathwood_top', sides: 'dry_breathwood' }, { tool: 'axe' });
  add(N.DRY_SOIL, 'dry_hearth_soil', 'Cracked Hearth Soil', 0.6, 'grass', { top: 'dry_hearth_soil_top', bottom: 'cinderstone', sides: 'dry_hearth_soil' }, { tool: 'shovel' });
  add(N.DRY_GRASS, 'dry_embergrass', 'Withered Embergrass', 0, 'grass', all('dry_embergrass'), thin);
  add(N.SOOT, 'soot', 'Soot', 0.3, 'sand', all('soot'), { tool: 'shovel' });
  add(N.VEIN, 'fire_vein', 'Fire Vein', 1.4, 'stone', all('fire_vein'), pick);
  add(N.VEIN_COLD, 'cold_vein', 'Cold Vein', 1.4, 'stone', all('cold_vein'), pick);
  // the Listening Flats, well and ill (dull, the floor swallows every step)
  add(N.EAR, 'listening_glass', 'Listening Glass', 1, 'glass', { top: 'listening_glass', bottom: 'cinderstone', sides: 'listening_glass_side' }, { tool: 'pickaxe' });
  add(N.EAR_DULL, 'dull_listening_glass', 'Dull Listening Glass', 1, 'none', { top: 'dull_listening_glass', bottom: 'cinderstone', sides: 'dull_listening_glass_side' }, { tool: 'pickaxe' });
  add(N.EAR_CRACKED, 'split_listening_glass', 'Split Listening Glass', 0.7, 'none', { top: 'split_listening_glass', bottom: 'cinderstone', sides: 'dull_listening_glass_side' }, { tool: 'pickaxe' });
  add(N.SHELL, 'ear_shell', 'Coiled Shell', 1.4, 'stone', all('ear_shell'), pick);
  add(N.SHELL_RIB, 'ear_shell_rib', 'Shell Rib', 1.4, 'stone', all('ear_shell_rib'), pick);
  add(N.EAR_LINE, 'ear_line', 'Hearing Line', 1.4, 'glass', all('ear_line'), pick);
  add(N.SHELL_DULL, 'dull_ear_shell', 'Dull Shell', 1.4, 'stone', all('dull_ear_shell'), pick);
  add(N.EAR_LINE_DULL, 'dull_ear_line', 'Dull Hearing Line', 1.4, 'stone', all('dull_ear_line'), pick);
  add(N.GLASS_DUMB, 'dumb_glass', 'Dumb Glass', 1.2, 'stone', { top: 'dumb_glass_top', bottom: 'dumb_glass_top', sides: 'dumb_glass' }, { tool: 'pickaxe' });
  add(N.GLASS_HUSHED, 'hushed_glass', 'Hushed Glass', 0.9, 'glass', { top: 'dumb_glass_top', bottom: 'dumb_glass_top', sides: 'hushed_glass' }, { tool: 'pickaxe', drop: null });
  // the Keepsake Beds: earth in layers, what is pressed into it, and what has come loose
  add(N.BED_UMBER, 'umber_bed', 'Umber Bed', 1.1, 'stone', all('umber_bed'), pick);
  add(N.BED_AMBER, 'amber_bed', 'Amber Bed', 1.1, 'stone', all('amber_bed'), pick);
  add(N.BED_PALE, 'pale_bed', 'Pale Bed', 1.1, 'stone', all('pale_bed'), pick);
  add(N.BED_UMBER_DULL, 'dull_umber_bed', 'Dull Umber Bed', 1.1, 'stone', all('dull_umber_bed'), pick);
  add(N.BED_AMBER_DULL, 'dull_amber_bed', 'Dull Amber Bed', 1.1, 'stone', all('dull_amber_bed'), pick);
  add(N.BED_PALE_DULL, 'dull_pale_bed', 'Dull Pale Bed', 1.1, 'stone', all('dull_pale_bed'), pick);
  add(N.PRINT, 'lit_print', 'Remembered Print', 1.1, 'stone', all('lit_print'), pick);
  add(N.PRINT_DULL, 'dull_print', 'Forgotten Print', 1.1, 'stone', all('dull_print'), pick);
  add(N.LOOSE, 'loose_slab', 'Loose Slab', 3, 'stone', all('loose_slab'), { tool: 'pickaxe', drop: null });
  // the Seedbed, dry and alive; its egg, its cords, and what is sown there
  add(N.MOSS_DRY, 'dry_glowmoss', 'Parched Moss', 0.5, 'grass', { top: 'dry_glowmoss', bottom: 'cinderstone', sides: 'dry_glowmoss' }, { tool: 'shovel' });
  add(N.MOSS_SPLIT, 'split_glowmoss', 'Split Moss', 0.5, 'grass', { top: 'split_glowmoss', bottom: 'cinderstone', sides: 'dry_glowmoss' }, { tool: 'shovel' });
  add(N.WOMB, 'womb_wall', 'Hollow Wall', 1.2, 'stone', all('womb_wall'), pick);
  add(N.WOMB_DULL, 'dull_womb_wall', 'Dull Hollow Wall', 1.2, 'stone', all('dull_womb_wall'), pick);
  add(N.WOMB_RIB, 'womb_rib', 'Hollow Rib', 1.2, 'stone', all('womb_rib'), pick);
  add(N.WOMB_RIB_DULL, 'dull_womb_rib', 'Dull Hollow Rib', 1.2, 'stone', all('dull_womb_rib'), pick);
  add(N.EGG, 'egg_shell', 'Warm Shell', 1.4, 'stone', all('egg_shell'), pick);
  add(N.EGG_DULL, 'dull_egg_shell', 'Shrunken Shell', 1.4, 'stone', all('dull_egg_shell'), pick);
  add(N.UNBORN, 'unborn', 'Something Asleep', 1.4, 'stone', all('unborn'), pick);
  add(N.CORD, 'cord', 'Cord', 1.2, 'wood', all('cord'), { tool: 'axe' });
  add(N.CORD_DULL, 'dull_cord', 'Withered Cord', 1.2, 'wood', all('dull_cord'), { tool: 'axe' });
  add(N.POD, 'seed_pod', 'Seed Pod', 0.2, 'grass', all('seed_pod'), { drop: { id: N.SEED, min: 1, max: 1 }, ...thin });
  add(N.POD_DRY, 'dry_pod', 'Empty Pod', 0.2, 'grass', all('dry_pod'), { drop: null, ...thin });
  add(N.FURROW, 'furrow', 'Open Ground', 0.6, 'grass', { top: 'furrow', bottom: 'cinderstone', sides: 'dry_glowmoss' }, { tool: 'shovel' });
  add(N.FERN, 'fern_stem', 'Curled Fern', 0.8, 'wood', all('fern_stem'), { tool: 'axe' });
  add(N.SEED, 'land_seed', 'Seed of the Land', 0, 'grass', all('land_seed'), thin);
  for (const [i, id] of [N.SPROUT_1, N.SPROUT_2, N.SPROUT_3].entries()) add(id, `sprout_${i + 1}`, ['Sprout', 'Young Shoot', 'Curled Shoot'][i], 0.3, 'grass', all(`sprout_${i + 1}`), { drop: null, ...thin });
  add(N.LAST_FIRE, 'last_fire', 'The Last Fire', 0, 'sand', all('last_fire'), thin);
  add(N.BANKED, 'banked_fire', 'Banked Fire', 0.6, 'sand', { top: 'banked_fire', bottom: 'ash_soil', sides: 'banked_fire_side' }, { tool: 'shovel', drop: { id: N.ASH_SOIL, min: 1, max: 1 } });
  add(N.HEARTH_VENT, 'hearth_vent', 'Breath Hole', 2, 'wood', { top: 'hearth_vent', bottom: 'sac_rib', sides: 'sac_rib' }, { tool: 'axe' });
  add(N.EMBERGRASS, 'embergrass', 'Embergrass', 0, 'grass', all('embergrass'), thin);
  add(N.GLOWMOSS, 'glowmoss', 'Glowmoss', 0.5, 'grass', { top: 'glowmoss_top', bottom: 'cinderstone', sides: 'glowmoss' }, { tool: 'shovel' });
  add(N.GLOWCAP, 'glowcap', 'Glowcap', 0, 'grass', all('glowcap'), thin);
  add(N.CRUST, 'lava_crust', 'Lava Crust', 0.4, 'stone', { top: 'lava_crust', bottom: 'lava', sides: 'lava_crust' }, { tool: 'pickaxe', drop: null });
  add(N.GIANT_BONE, 'giant_bone', 'Giant Bone', 1.6, 'stone', { top: 'giant_bone_top', bottom: 'giant_bone_top', sides: 'giant_bone' }, pick);
  add(N.ASH_SOIL, 'ash_soil', 'Ash Soil', 0.5, 'sand', all('ash_soil'), { tool: 'shovel' });
  add(N.COLUMN_ROCK, 'column_rock', 'Column Rock', 1.4, 'stone', { top: 'column_rock_top', bottom: 'column_rock_top', sides: 'column_rock' }, pick);
  add(N.FORGE_BRICK, 'forge_brick', 'Forge Brick', 2, 'stone', all('forge_brick'), pick);

  for (const id of [N.LAST_FIRE, N.EMBERGRASS, N.DRY_GRASS, N.GLOWCAP, N.POD, N.POD_DRY, N.SEED, N.SPROUT_1, N.SPROUT_2, N.SPROUT_3]) { r.cross.add(id); r.floor.add(id); }
  for (const id of GLASS_NOTES) r.lights.set(id, 9);
  r.lights.set(N.SAC, 11).set(N.VEIN, 12).set(N.EAR_LINE, 13).set(N.PRINT, 9).set(N.EGG, 8).set(N.CORD, 6).set(N.POD, 10).set(N.SEED, 8).set(N.SPROUT_1, 7).set(N.SPROUT_2, 9).set(N.SPROUT_3, 11).set(N.FURROW, 5).set(N.LAST_FIRE, 13).set(N.BANKED, 9);
  r.lights.set(N.UPFLOW, 12).set(N.TIDE_GLASS_ORE, 7).set(N.HEARTH_VENT, 13).set(N.GLOWCAP, 11).set(N.HEARTH_CROWN, 4).set(N.CRUST, 5).set(N.TIDE_GLASS_BLOCK, 10).set(N.GLASS_CRACKED, 5);

  r.item({ id: N.TIDE_GLASS, name: 'tide_glass', label: 'Tide Glass', sprite: 'tide_glass' });
  r.item({ id: N.MOLTEN_SCALE, name: 'molten_scale', label: 'Molten Scale', sprite: 'molten_scale' });

  r.item({ id: N.KINDLING, name: 'kindling', label: 'Kindling', sprite: 'kindling', stack: 16 });
  r.item({ id: N.TIDE_CLOCK, name: 'tide_clock', label: 'Tide Clock', sprite: 'tide_clock', stack: 1 });
  r.item({ id: N.GLASS_BOW, name: 'tide_glass_bow', label: 'Tide Glass Bow', sprite: 'glass_bow', stack: 1, bow: true, durability: 340 });
  r.item({ id: N.MOLTEN_CLOAK, name: 'molten_cloak', label: 'Molten-Scale Cloak', sprite: 'molten_cloak', stack: 1, durability: 360, armor: { slot: 1, points: 5 } });

  // (the sheet over lava can't be carried off)
  r.placeable.push(...show.filter((id) => id !== N.CRUST && id !== N.GLASS_HUSHED && id !== N.LOOSE && !HIDDEN.has(id)));
  r.creative.push(...show.filter((id) => id !== N.CRUST && id !== N.GLASS_HUSHED && id !== N.LOOSE && !HIDDEN.has(id)), N.KINDLING, N.TIDE_GLASS, N.MOLTEN_SCALE, N.TIDE_CLOCK, N.GLASS_BOW, N.MOLTEN_CLOAK);
}

/** What to say when one is taken in hand (joins TIPS in ItemText.ts). */
export const TIDE_TIPS: Record<number, string> = {
  [N.KINDLING]: '{use} a ring of stone to light it; the hole wants to be two wide and three high',
  [N.LAST_FIRE]: 'carry it home',
  [N.TIDE_CLOCK]: 'carry it to see how long until the tide turns',
  [N.GLASS_BOW]: '{hold} to draw; its arrows burst and cut everything close by',
  [N.MOLTEN_CLOAK]: 'wear it to stand in lava for 8 seconds; it cools again outside',
  [N.TIDE_GLASS]: 'charcoal traders take it, or craft a bow and a tide clock',
  [N.MOLTEN_SCALE]: 'five of them make a cloak against lava',
};

/** Recipes of the tide lands (join RECIPES in Inventory.ts). */
export function tideRecipes(k: { planks: number; stick: number; string: number; clock: number; leather: number; coal: number; flint: number }): { shape: number[][]; out: number; n: number }[] {
  const T = N.TIDE_GLASS, M = N.MOLTEN_SCALE, C = N.CINDERSTONE;
  return [
    { shape: [[N.HEARTHWOOD]], out: k.planks, n: 4 }, { shape: [[N.BREATHWOOD]], out: k.planks, n: 4 }, { shape: [[N.DRY_WOOD]], out: k.planks, n: 2 },
    { shape: [[T, T], [T, T]], out: N.TIDE_GLASS_BLOCK, n: 1 }, { shape: [[N.TIDE_GLASS_BLOCK]], out: T, n: 4 },
    { shape: [[C, C], [C, C]], out: N.FORGE_BRICK, n: 4 },
    { shape: [[0, k.coal, 0], [k.coal, k.flint, k.coal], [0, k.coal, 0]], out: N.KINDLING, n: 1 },
    { shape: [[0, T, k.string], [T, 0, k.string], [0, T, k.string]], out: N.GLASS_BOW, n: 1 },
    { shape: [[0, T, 0], [T, k.clock, T], [0, T, 0]], out: N.TIDE_CLOCK, n: 1 },
    { shape: [[M, 0, M], [k.leather, M, k.leather], [M, k.leather, M]], out: N.MOLTEN_CLOAK, n: 1 },
  ];
}
