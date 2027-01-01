// Behaviour of the "wide world" blocks and items: what they drop, how they are
// planted and grow, what the new foods do, and the few usable toys. The rules
// live here so Player.ts and main.ts only need one-line hooks.

import {
  B, I, isSolid, isWet, AQUATIC, FLOATING, GROUND_COVER, CORALS, plantSupported, LEAF_BLOCKS,
} from './Blocks';
import type { World } from './World';
import type { EntityManager } from './EntityManager';
import type { AudioEngine } from './Audio';
import type { EffectId, Player } from './Player';
import { cherryTree, mapleTree, mapleLeaves } from './Trees';
import { effects } from './gfx/Effects';

type Drop = [id: number, count: number];

/** Special drop tables of the new blocks (null = the block's own def decides). */
export function wideDrops(id: number, shears: boolean, rnd: () => number = Math.random): Drop[] | null {
  const r = rnd();
  switch (id) {
    case B.CHERRY_LEAVES: return r < 0.07 ? [[B.CHERRY_SAPLING, 1]] : r < 0.2 ? [[I.CHERRIES, 1]] : r < 0.28 ? [[B.PINK_PETALS, 1]] : [];
    case B.MAPLE_LEAVES: case B.ORANGE_MAPLE_LEAVES: case B.GOLDEN_MAPLE_LEAVES:
      return r < 0.07 ? [[B.MAPLE_SAPLING, 1]] : r < 0.2 ? [[I.CHESTNUT, 1]] : r < 0.27 ? [[B.LEAF_LITTER, 1]] : [];
    case B.JUNGLE_LEAVES: return r < 0.06 ? [[B.SAPLING, 1]] : r < 0.14 ? [[B.VINES, 1]] : []; // (they climb in its crown)
    case B.BAMBOO_LEAVES: return r < 0.15 ? [[B.BAMBOO_SHOOT, 1]] : [];
    case B.FERN: case B.LARGE_GRASS: case B.SEAGRASS:
      if (shears) return [[id, 1]];
      return id !== B.SEAGRASS && r < 0.14 ? [[I.SEEDS, 1]] : [];
    case B.WILD_RICE: case B.GLOW_BERRY_VINES: return shears ? [[id, 1]] : null;
    case B.LOTUS_FLOWER: return [[B.LOTUS_FLOWER, 1], ...(r < 0.75 ? [[I.LOTUS_ROOT, 1 + (r < 0.3 ? 1 : 0)] as Drop] : [])];
    case B.LOTUS_PAD: return [[B.LOTUS_PAD, 1], ...(r < 0.3 ? [[I.LOTUS_ROOT, 1] as Drop] : [])];
    case B.BERRY_BUSH: return [[I.SWEET_BERRIES, 1 + Math.floor(r * 3)], ...(rnd() < 0.5 ? [[B.BERRY_BUSH, 1] as Drop] : [])];
    case B.BAMBOO: return [[B.BAMBOO, 1], ...(r < 0.08 ? [[B.BAMBOO_SHOOT, 1] as Drop] : [])];
    case B.RED_MUSHROOM_BLOCK: return shears ? [[id, 1]] : [[B.RED_MUSHROOM, Math.floor(r * 3)]];
    case B.BROWN_MUSHROOM_BLOCK: return shears ? [[id, 1]] : [[B.BROWN_MUSHROOM, Math.floor(r * 3)]];
    default: return null;
  }
}

/** Chance a composter level rises with each new plant (added to Player's table). */
export const WIDE_COMPOST: [number, number][] = [
  ...[B.CHERRY_LEAVES, B.MAPLE_LEAVES, B.ORANGE_MAPLE_LEAVES, B.GOLDEN_MAPLE_LEAVES, B.BAMBOO_LEAVES, B.CHERRY_SAPLING, B.MAPLE_SAPLING,
    B.BAMBOO_SHOOT, B.PINK_PETALS, B.LEAF_LITTER, B.MOSS_CARPET, B.SEAGRASS, B.KELP, I.DRIED_KELP, I.SWEET_BERRIES, I.GLOW_BERRIES, I.RICE,
  ].map((id): [number, number] => [id, 0.3]),
  ...[B.VINES, B.LARGE_GRASS, B.GLOW_LICHEN].map((id): [number, number] => [id, 0.5]),
  ...[B.FERN, B.LAVENDER, B.RED_TULIP, B.PINK_TULIP, B.YELLOW_TULIP, B.WHITE_TULIP, B.LOTUS_PAD, B.LOTUS_FLOWER, B.SEA_PICKLE, B.MOSS_BLOCK,
    I.CHERRIES, I.CHESTNUT, I.LOTUS_ROOT].map((id): [number, number] => [id, 0.65]),
  [I.BERRY_PIE, 1], [I.MOONCAKE, 1],
];
/** New plants that fit a flower pot. */
export const WIDE_POTTABLE: number[] = [
  B.CHERRY_SAPLING, B.MAPLE_SAPLING, B.BAMBOO_SHOOT, B.FERN, B.LAVENDER, B.RED_TULIP, B.PINK_TULIP, B.YELLOW_TULIP, B.WHITE_TULIP, B.BERRY_BUSH,
];

/** Buffs of the bigger meals: [effect, seconds, level]. */
const FOOD_EFFECTS: Partial<Record<number, [EffectId, number, number][]>> = {
  [I.GLOW_BERRIES]: [['night_vision', 12, 0]],
  [I.HOT_POT]: [['regeneration', 8, 0], ['fire_resistance', 60, 0]],
  [I.SUSHI_ROLL]: [['water_breathing', 45, 0]],
  [I.BAMBOO_RICE]: [['strength', 45, 0]],
  [I.MOONCAKE]: [['night_vision', 60, 0], ['jump_boost', 60, 0]],
  [I.PANCAKES]: [['speed', 45, 0]],
  [I.LOTUS_SOUP]: [['regeneration', 10, 0]],
  [I.SAKURA_MOCHI]: [['speed', 30, 0], ['jump_boost', 30, 0]],
  [I.FLOWER_TEA]: [['regeneration', 6, 0]],
};
export function wideFoodEffects(id: number): [EffectId, number, number][] { return FOOD_EFFECTS[id] ?? []; }

/** May this new block go into the cell? true/false decides, null = the usual rules. */
export function canPlant(world: World, id: number, x: number, y: number, z: number): boolean | null {
  const here = world.getBlock(x, y, z);
  if (AQUATIC.has(id) && !(here === B.WATER && world.waterLevel(x, y, z) === 0)) return false;
  return plantSupported((a, b, c) => world.getBlock(a, b, c), x, y, z, id);
}

/** Extra entries for the generated chests of version-2 worlds: id, min, max, weight. */
export const WIDE_LOOT: [number, number, number, number][] = [
  [I.COPPER_INGOT, 2, 5, 4], [I.LAPIS, 2, 6, 2], [I.EMERALD, 1, 2, 1], [I.CHESTNUT, 2, 5, 2], [I.RICE, 2, 6, 2], [I.MOONCAKE, 1, 2, 2],
  [I.FLOWER_TEA, 1, 2, 1], [B.PAPER_LANTERN, 1, 3, 2], [I.FIRECRACKER, 2, 5, 2], [B.CHERRY_SAPLING, 1, 2, 1], [B.MAPLE_SAPLING, 1, 2, 1],
  [B.BAMBOO, 2, 6, 2], [I.PAPER_FAN, 1, 1, 1], [I.SLIME_BALL, 1, 2, 1],
];

// --- growth -------------------------------------------------------------------

const softCell = (id: number): boolean => id === B.AIR || LEAF_BLOCKS.has(id) || GROUND_COVER.has(id);

/** Grow one of the new saplings where it stands; false if `id` isn't one. */
export function growWideSapling(world: World, x: number, y: number, z: number, id: number): boolean {
  if (id === B.BAMBOO_SHOOT) {
    if (world.getBlock(x, y + 1, z) !== B.AIR) return true;
    world.setBlock(x, y, z, B.BAMBOO);
    world.setBlock(x, y + 1, z, B.BAMBOO);
    return true;
  }
  if (id !== B.CHERRY_SAPLING && id !== B.MAPLE_SAPLING) return false;
  for (let k = 1; k < 5; k++) if (!softCell(world.getBlock(x, y + k, z))) return true; // no room yet
  world.setBlock(x, y, z, B.AIR);
  const sink = {
    put: (a: number, b: number, c: number, w: number): void => { if (softCell(world.getBlock(a, b, c))) world.setBlock(a, b, c, w); },
    leaf: (a: number, b: number, c: number, l: number): void => { if (world.getBlock(a, b, c) === B.AIR) world.setBlock(a, b, c, l); },
  };
  const v = Math.random(), seed = (Math.random() * 0x7fffffff) | 0;
  if (id === B.CHERRY_SAPLING) cherryTree(sink, seed, x, y, z, v);
  else mapleTree(sink, seed, x, y, z, v, mapleLeaves(Math.random() * 2 - 1, Math.random()));
  return true;
}

/** Add a segment to the bamboo standing on (x, y, z), up to a natural height. */
function growBamboo(world: World, x: number, y: number, z: number, max = 14): boolean {
  let base = y, top = y;
  while (world.getBlock(x, base - 1, z) === B.BAMBOO) base--;
  while (world.getBlock(x, top + 1, z) === B.BAMBOO) top++;
  if (top - base + 1 >= max || world.getBlock(x, top + 1, z) !== B.AIR) return false;
  return world.setBlock(x, top + 1, z, B.BAMBOO);
}

/** Random tick of the plant layer; true when `plant` was one of ours. */
export function tickWidePlant(world: World, x: number, y: number, z: number, plant: number): boolean {
  switch (plant) {
    case B.CHERRY_SAPLING: case B.MAPLE_SAPLING: case B.BAMBOO_SHOOT:
      if (Math.random() < 0.06) growWideSapling(world, x, y, z, plant);
      return true;
    case B.BAMBOO: if (Math.random() < 0.08) growBamboo(world, x, y, z); return true;
    case B.BERRY_BUSH: {
      const key = `${x},${y},${z}`;
      if (world.bedFacings.get(key) === 1 && Math.random() < 0.12) { world.bedFacings.delete(key); world.setBlock(x, y, z, B.BERRY_BUSH); }
      return true;
    }
    default: return false;
  }
}

/** Bone meal on something new: true/false = handled, null = not ours. */
export function boneMealWide(world: World, x: number, y: number, z: number, id: number): boolean | null {
  if (growWideSapling(world, x, y, z, id)) return true;
  if (id === B.BAMBOO) return growBamboo(world, x, y, z) || growBamboo(world, x, y, z);
  if (id === B.BERRY_BUSH) {
    const key = `${x},${y},${z}`;
    if (world.bedFacings.get(key) !== 1) return false;
    world.bedFacings.delete(key);
    return world.setBlock(x, y, z, B.BERRY_BUSH);
  }
  if (id === B.KELP) {
    let top = y;
    while (world.getBlock(x, top + 1, z) === B.KELP) top++;
    return world.getBlock(x, top + 1, z) === B.WATER && isWet(world.getBlock(x, top + 2, z)) && world.setBlock(x, top + 1, z, B.KELP);
  }
  if (id === B.GLOW_BERRY_VINES) {
    let end = y;
    while (world.getBlock(x, end - 1, z) === id) end--;
    return world.getBlock(x, end - 1, z) === B.AIR && world.setBlock(x, end - 1, z, id);
  }
  // a mossy or flooded floor greens over around the spot
  const flooded = world.getBlock(x, y + 1, z) === B.WATER && isSolid(id) && !AQUATIC.has(id);
  const mossy = id === B.MOSS_BLOCK || id === B.STONE && world.getBlock(x, y + 1, z) === B.MOSS_CARPET;
  if (!flooded && !mossy) return null;
  let n = 0;
  for (let i = 0; i < 12; i++) {
    const gx = x + ((Math.random() * 7) | 0) - 3, gz = z + ((Math.random() * 7) | 0) - 3;
    for (let gy = y + 2; gy >= y - 2; gy--) {
      const ground = world.getBlock(gx, gy, gz), over = world.getBlock(gx, gy + 1, gz);
      if (!isSolid(ground) || AQUATIC.has(ground)) continue;
      if (flooded && over === B.WATER && world.waterLevel(gx, gy + 1, gz) === 0) {
        const warm = world.generator.temperatureAt(gx, gz) > 0.55, r = Math.random();
        const plant = warm && r < 0.35 ? CORALS[(Math.random() * CORALS.length) | 0][1] : warm && r < 0.45 ? B.SEA_PICKLE : B.SEAGRASS;
        if (world.setBlock(gx, gy + 1, gz, plant)) n++;
      } else if (mossy && over === B.AIR && (ground === B.STONE || ground === B.DIRT || ground === B.MOSS_BLOCK || ground === B.COBBLE)) {
        if (ground !== B.MOSS_BLOCK) world.setBlock(gx, gy, gz, B.MOSS_BLOCK);
        const r = Math.random();
        if (r < 0.7) world.setBlock(gx, gy + 1, gz, r < 0.25 ? B.MOSS_CARPET : r < 0.5 ? B.FERN : B.LARGE_GRASS);
        n++;
      }
      break;
    }
  }
  return n > 0;
}

// --- fishing --------------------------------------------------------------------

/** What bites here: [item, weight]. Mostly the local fish, some junk, and now and then a find. */
export function fishingLoot(label: string, temp: number): [number, number][] {
  const warm = label === 'coral_reef' || temp > 0.62, cold = temp < 0.36 || /snow|ice|taiga/.test(label);
  const river = label === 'river' || label === 'lotus_marsh' || label === 'swamp';
  const fish: [number, number][] = warm ? [[I.TROPICAL_FISH, 50], [I.RAW_FISH, 35]]
    : cold ? [[I.RAW_SALMON, 60], [I.RAW_FISH, 28]] : river ? [[I.RAW_SALMON, 48], [I.RAW_FISH, 40]] : [[I.RAW_FISH, 62], [I.RAW_SALMON, 22], [I.TROPICAL_FISH, 3]];
  const junk: [number, number][] = [[I.STRING, 2], [I.BONE, 2], [I.STICK, 2], [I.LEATHER, 1.5], [river ? I.LOTUS_ROOT : B.KELP, 2.5]];
  const finds: [number, number][] = [[I.EMERALD, 1.4], [I.GOLD_NUGGET, 1.4], [I.INK_SAC, 1], [I.EXPERIENCE_BOTTLE, 0.8], [I.SADDLE, 0.5], [I.MAP, 0.4], [I.WARP_PEARL, 0.4], [I.DIAMOND, 0.15]];
  return [...fish, ...junk, ...finds];
}
export const FISHING_FINDS = new Set<number>([I.EMERALD, I.SADDLE, I.MAP, I.WARP_PEARL, I.DIAMOND, I.EXPERIENCE_BOTTLE]);

// --- using things -------------------------------------------------------------

export interface UseCtx {
  world: World; entities: EntityManager; audio: AudioEngine; player: Player;
  /** use up / wear the held item (survival only) */
  consume(): void; wear(): void;
  swing(): void;
}

/** Right-click on a ripe berry bush: pick it, the bush stays and ripens again. */
export function pickBerries(c: UseCtx, x: number, y: number, z: number): boolean {
  const key = `${x},${y},${z}`;
  if (c.world.getBlock(x, y, z) !== B.BERRY_BUSH || c.world.bedFacings.get(key) === 1) return false;
  c.world.bedFacings.set(key, 1);
  c.world.setBlock(x, y, z, B.BERRY_BUSH); // remesh, and tell the other players
  c.entities.spawnDrop(x + 0.5, y + 0.6, z + 0.5, I.SWEET_BERRIES, 1 + ((Math.random() * 3) | 0));
  c.audio.dig('grass', 0.8);
  c.swing();
  return true;
}

/** Items that do something of their own. Returns the cooldown in seconds, or 0 when it isn't one of them. */
export function useWideItem(c: UseCtx, id: number, eyeY: number, d: { x: number; y: number; z: number }): number {
  const p = c.player.pos;
  if (FLOATING.has(id)) {
    // lotus goes onto the water surface you look at (block picking looks through water)
    for (let t = 0; t <= 4.5; t += 0.1) {
      const x = Math.floor(p.x + d.x * t), y = Math.floor(eyeY + d.y * t), z = Math.floor(p.z + d.z * t);
      const b = c.world.getBlock(x, y, z);
      if (b === B.AIR) continue;
      if (!isWet(b) || c.world.getBlock(x, y + 1, z) !== B.AIR) return 0;
      if (!c.world.setBlock(x, y + 1, z, id)) return 0;
      c.consume(); c.swing(); c.audio.dig('grass', 0.8);
      return 0.25;
    }
    return 0;
  }
  if (id === I.PAPER_FAN) {
    // a gust: mobs in front are blown away, and it lifts a glider along the view
    c.swing(); c.audio.play('whoosh'); c.wear();
    for (const e of c.entities.entities) {
      if (!c.entities.isMob(e) || e.dead) continue;
      const dx = e.pos.x - p.x, dy = e.pos.y - p.y, dz = e.pos.z - p.z, dist = Math.hypot(dx, dy, dz);
      if (dist > 6 || dist < 0.01 || (dx * d.x + dz * d.z) / dist < 0.55) continue;
      const k = 13 * (1 - dist / 8);
      e.vel.x += (dx / dist) * k; e.vel.z += (dz / dist) * k; e.vel.y = Math.max(e.vel.y, 4);
    }
    for (let i = 0; i < 4; i++) c.entities.spawnSmoke(p.x + d.x * (1 + i), eyeY - 0.3 + d.y * (1 + i), p.z + d.z * (1 + i), 1);
    const v = c.player.vel;
    if (c.player.gliding) { v.x += d.x * 7; v.y += d.y * 7 + 3; v.z += d.z * 7; }
    else if (!c.player.onGround) { v.x -= d.x * 4; v.z -= d.z * 4; v.y = Math.max(v.y, -d.y * 9); c.player.clearFall(); }
    return 0.9;
  }
  if (id === I.GOAT_HORN) {
    c.swing(); c.audio.play('goatHorn', 1);
    return 4;
  }
  return 0;
}

/** Firecrackers went off here: a rattle of bangs that scares and stings what stands close. */
export function firecrackerBurst(entities: EntityManager, audio: AudioEngine | null, x: number, y: number, z: number): void {
  for (let i = 0; i < 6; i++) {
    setTimeout(() => {
      audio?.play('pop', 1);
      effects.play('burst', x + (Math.random() - 0.5) * 1.2, y + 0.4 + Math.random() * 0.8, z + (Math.random() - 0.5) * 1.2, { size: 0.35, color: i % 2 ? 0xffc83c : 0xff4a3a, time: 0.5 });
      entities.spawnSmoke(x + (Math.random() - 0.5) * 1.4, y + Math.random() * 0.8, z + (Math.random() - 0.5) * 1.4, 1);
      entities.spawnTorchFlame(x + (Math.random() - 0.5), y + 0.3 + Math.random() * 0.6, z + (Math.random() - 0.5));
    }, i * 90);
  }
  for (const e of entities.entities) {
    if (!entities.isMob(e) || e.dead) continue;
    const dx = e.pos.x - x, dz = e.pos.z - z, dist = Math.hypot(dx, e.pos.y - y, dz);
    if (dist < 4.5) entities.hurt(e, dist < 2 ? 3 : 1, dx, dz);
  }
}

