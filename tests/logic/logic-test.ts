// Node-side logic tests (no DOM): RLE codec, crafting matcher, furnace, break times.
import { rleEncode, rleDecode, rleIsLegacy, rleEncodeLegacy } from '../../src/engine/Persistence.ts';
import { matchRecipe, FurnaceState, ChestState, Slot, smeltResult, furnaceSlotFor, SMELT_TIME } from '../../src/engine/Inventory.ts';
import {
  B, B2, I, breakTime, canHarvest, attackCooldown, attackStrength, foodSaturation, pickItemFor, def,
  CREATIVE_ITEMS, shapeBoxes, slabFullBlock, connectsTo, enchantsFor, enchantLabel, repairMaterial,
  ID_LIMIT, allDefs, crossTile, CLIMBABLE, vineDrops,
  DOOR_IDS, DOOR_LOWERS, DOOR_UPPERS, TRAPDOOR_IDS, doorBlocksFor, doorItemFor, FLAMMABLE,
} from '../../src/engine/Blocks.ts';
import { craftRemainders, ingredientOptions, isWoodSpecific } from '../../src/engine/Inventory.ts';
import { xpForLevel } from '../../src/engine/Player.ts';
import { campfireCooks } from '../../src/engine/Campfires.ts';
import { migrateLegacyChunk } from '../../src/engine/World.ts';
import * as THREE from 'three';
import { Entity, EntityManager } from '../../src/engine/EntityManager.ts';

let failures = 0;
function check(name: string, cond: boolean): void {
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name}`);
  if (!cond) failures++;
}

// --- RLE roundtrip ---
const data = new Uint8Array(32768);
for (let i = 0; i < 5000; i++) data[i] = 3;
for (let i = 5000; i < 5100; i++) data[i] = (i % 7) + 1;
data[32767] = 9;
const enc = rleEncode(data);
const dec = rleDecode(enc, data.length);
check('RLE roundtrip', dec.length === data.length && dec.every((v, i) => v === data[i]));
check('RLE compresses', enc.length < data.length / 10);
// u16 ids: blocks past 255 survive the round trip (and aren't truncated to u8)
const wide = new Uint16Array(40960);
for (let i = 0; i < 40960; i++) wide[i] = i < 20000 ? 3 : i < 20010 ? 256 + (i % 5) : i < 30000 ? 1000 : i % 300;
wide[40959] = 4095;
const wEnc = rleEncode(wide);
const wDec = rleDecode(wEnc, wide.length);
check('RLE u16 roundtrip (ids > 255)', wDec.every((v, i) => v === wide[i]));
check('RLE v2 is not flagged legacy', !rleIsLegacy(wEnc));
// old saves: headerless [count u16, id u8] runs still decode
const old = new Uint8Array([0x88, 0x13, 3, 0x64, 0x00, 7, 0x01, 0x00, 250]); // 5000x stone, 100x planks, 1x crimson roots
const oDec = rleDecode(old, 5200);
check('RLE legacy u8 decode', rleIsLegacy(old) && oDec[0] === 3 && oDec[4999] === 3 && oDec[5000] === 7 &&
  oDec[5099] === 7 && oDec[5100] === 250 && oDec[5101] === 0 && oDec instanceof Uint16Array);
const lEnc = rleEncodeLegacy(data);
check('RLE legacy encoder round-trips through the new decoder', rleIsLegacy(lEnc) && rleDecode(lEnc, data.length).every((v, i) => v === data[i]));

// --- crafting ---
const g4 = (a: number, b: number, c: number, d: number): Slot[] =>
  [a, b, c, d].map((id) => (id ? { id, count: 1 } : null));
check('log -> planks', matchRecipe(g4(B.LOG, 0, 0, 0), 2)?.id === B.PLANKS);
check('log anywhere in grid', matchRecipe(g4(0, 0, 0, B.LOG), 2)?.id === B.PLANKS);
check('2 planks -> sticks', matchRecipe(g4(B.PLANKS, 0, B.PLANKS, 0), 2)?.id === I.STICK);
check('4 planks -> table', matchRecipe(g4(B.PLANKS, B.PLANKS, B.PLANKS, B.PLANKS), 2)?.id === B.TABLE);
check('coal + stick -> torches', matchRecipe(g4(I.COAL, 0, I.STICK, 0), 2)?.id === B.TORCH);
check('4 sand -> sandstone', matchRecipe(g4(B.SAND, B.SAND, B.SAND, B.SAND), 2)?.id === B.SANDSTONE);
check('4 string -> wool', matchRecipe(g4(I.STRING, I.STRING, I.STRING, I.STRING), 2)?.id === B.WOOL);
check('2x2 cannot make pickaxe', matchRecipe(g4(B.PLANKS, B.PLANKS, B.PLANKS, 0), 2) === null);

const g9 = (ids: number[]): Slot[] => ids.map((id) => (id ? { id, count: 1 } : null));
const P = B.PLANKS, S = I.STICK, C = B.COBBLE, FE = I.IRON_INGOT, DI = I.DIAMOND;
const G = I.GUNPOWDER, SA = B.SAND, ST = I.STRING, W = B.WOOL;
check('wood pickaxe', matchRecipe(g9([P, P, P, 0, S, 0, 0, S, 0]), 3)?.id === I.WOOD_PICK);
check('stone pickaxe', matchRecipe(g9([C, C, C, 0, S, 0, 0, S, 0]), 3)?.id === I.STONE_PICK);
check('iron pickaxe', matchRecipe(g9([FE, FE, FE, 0, S, 0, 0, S, 0]), 3)?.id === I.IRON_PICK);
check('diamond sword', matchRecipe(g9([0, DI, 0, 0, DI, 0, 0, S, 0]), 3)?.id === I.DIAMOND_SWORD);
check('axe mirrored', matchRecipe(g9([0, P, P, 0, S, P, 0, S, 0]), 3)?.id === I.WOOD_AXE);
check('furnace', matchRecipe(g9([C, C, C, C, 0, C, C, C, C]), 3)?.id === B.FURNACE);
check('chest', matchRecipe(g9([P, P, P, P, 0, P, P, P, P]), 3)?.id === B.CHEST);
check('tnt', matchRecipe(g9([G, SA, G, SA, G, SA, G, SA, G]), 3)?.id === B.TNT);
check('bed', matchRecipe(g9([W, W, W, P, P, P, 0, 0, 0]), 3)?.id === B.BED);
check('bow', matchRecipe(g9([0, S, ST, S, 0, ST, 0, S, ST]), 3)?.id === I.BOW);
check('bow mirrored', matchRecipe(g9([ST, S, 0, ST, 0, S, ST, S, 0]), 3)?.id === I.BOW);
check('arrows', matchRecipe(g9([0, I.FLINT, 0, 0, S, 0, 0, I.FEATHER, 0]), 3)?.id === I.ARROW);
check('hoe', matchRecipe(g9([P, P, 0, 0, S, 0, 0, S, 0]), 3)?.id === I.HOE);
check('hoe mirrored', matchRecipe(g9([0, P, P, 0, S, 0, 0, S, 0]), 3)?.id === I.HOE);
check('bread', matchRecipe(g9([I.WHEAT, I.WHEAT, I.WHEAT, 0, 0, 0, 0, 0, 0]), 3)?.id === I.BREAD);
check('iron block', matchRecipe(g9([FE, FE, FE, FE, FE, FE, FE, FE, FE]), 3)?.id === B.IRON_BLOCK);
check('block -> 9 ingots', matchRecipe(g9([B.IRON_BLOCK, 0, 0, 0, 0, 0, 0, 0, 0]), 3)?.count === 9);
check('junk no match', matchRecipe(g9([C, 0, C, 0, 0, 0, 0, 0, 0]), 3) === null);

// --- smelting ---
check('iron ore -> ingot', smeltResult(B.IRON_ORE) === I.IRON_INGOT);
check('beef -> steak', smeltResult(I.BEEF) === I.COOKED_BEEF);
const f = new FurnaceState();
f.input = { id: B.SAND, count: 2 };
f.fuel = { id: B.PLANKS, count: 1 };
let litChanges = 0;
for (let t = 0; t < 15 / 0.05; t++) {
  if (f.tick(0.05)) litChanges++;
}
check('furnace lit toggled', litChanges >= 1);
check('sand smelted to glass', f.output?.id === B.GLASS && f.output.count === 1);
check('fuel consumed', f.fuel === null);
for (let t = 0; t < 10 / 0.05; t++) f.tick(0.05);
check('burn limited by fuel', (f.output?.count ?? 0) === 1 && f.input?.count === 1);

const rewardFurnace = new FurnaceState();
rewardFurnace.input = { id: B.IRON_ORE, count: 1 };
rewardFurnace.fuel = { id: B.PLANKS, count: 1 };
rewardFurnace.tick(SMELT_TIME, () => 0); // force the existing 70% XP roll to pass
check('furnace stores smelting rewards', rewardFurnace.pendingXp === 1 && rewardFurnace.pendingIron);
const rewardRestored = FurnaceState.from(rewardFurnace.serialize());
check('furnace reward roundtrip', rewardRestored.pendingXp === 1 && rewardRestored.pendingIron);
const claimedReward = rewardRestored.claimRewards();
check('furnace rewards claim once', claimedReward.xp === 1 && claimedReward.iron &&
  rewardRestored.pendingXp === 0 && !rewardRestored.pendingIron && rewardRestored.claimRewards().xp === 0);
const legacyFurnace = FurnaceState.from({
  type: 'furnace', input: null, fuel: null, output: null, burn: 0, burnTotal: 0, cook: 0,
});
check('legacy furnace save has no pending rewards', legacyFurnace.pendingXp === 0 && !legacyFurnace.pendingIron);

// --- chest ---
const chest = new ChestState();
check('chest starts empty', chest.isEmpty());
chest.slots[3] = { id: B.COBBLE, count: 12 };
const restored = ChestState.from(chest.serialize());
check('chest roundtrip', restored.slots[3]?.id === B.COBBLE && restored.slots[3]?.count === 12);

// --- break times & harvest gates ---
check('stone by hand 7.5s (no pick)', Math.abs(breakTime(B.STONE, 0) - 7.5) < 1e-9);
check('stone w/ wood pick 1.125s', Math.abs(breakTime(B.STONE, I.WOOD_PICK) - 1.125) < 1e-9);
check('stone w/ iron pick 0.375s', Math.abs(breakTime(B.STONE, I.IRON_PICK) - 0.375) < 1e-9);
check('hand cannot harvest stone', !canHarvest(B.STONE, 0));
check('wood pick harvests stone', canHarvest(B.STONE, I.WOOD_PICK));
check('wood pick cannot harvest iron', !canHarvest(B.IRON_ORE, I.WOOD_PICK));
check('stone pick harvests iron', canHarvest(B.IRON_ORE, I.STONE_PICK));
check('stone pick cannot harvest diamond', !canHarvest(B.DIAMOND_ORE, I.STONE_PICK));
check('iron pick harvests diamond', canHarvest(B.DIAMOND_ORE, I.IRON_PICK));
check('dirt needs no tool', canHarvest(B.DIRT, 0));
check('bedrock unbreakable', breakTime(B.BEDROCK, I.DIAMOND_PICK) === Infinity);

// --- gameplay-track items: gold gear, shears, shield, spyglass, golden apples ---
const AU = I.GOLD_INGOT, GB = B.GOLD_BLOCK, AP = I.APPLE, AM = I.AMETHYST;
check('golden pickaxe', matchRecipe(g9([AU, AU, AU, 0, S, 0, 0, S, 0]), 3)?.id === I.GOLD_PICK);
check('golden sword', matchRecipe(g9([0, AU, 0, 0, AU, 0, 0, S, 0]), 3)?.id === I.GOLD_SWORD);
check('golden helmet', matchRecipe(g9([AU, AU, AU, AU, 0, AU, 0, 0, 0]), 3)?.id === I.GOLD_HELMET);
check('golden chestplate', matchRecipe(g9([AU, 0, AU, AU, AU, AU, AU, AU, AU]), 3)?.id === I.GOLD_CHEST);
check('golden boots', matchRecipe(g9([0, 0, 0, AU, 0, AU, AU, 0, AU]), 3)?.id === I.GOLD_BOOTS);
check('shears (2x2)', matchRecipe(g4(0, FE, FE, 0), 2)?.id === I.SHEARS);
check('shears mirrored', matchRecipe(g4(FE, 0, 0, FE), 2)?.id === I.SHEARS);
check('shield', matchRecipe(g9([P, FE, P, P, P, P, 0, P, 0]), 3)?.id === I.SHIELD);
check('spyglass', matchRecipe(g9([0, AM, 0, 0, FE, 0, 0, FE, 0]), 3)?.id === I.SPYGLASS);
check('golden apple', matchRecipe(g9([AU, AU, AU, AU, AP, AU, AU, AU, AU]), 3)?.id === I.GOLDEN_APPLE);
check('enchanted golden apple', matchRecipe(g9([GB, GB, GB, GB, AP, GB, GB, GB, GB]), 3)?.id === I.ENCHANTED_GOLDEN_APPLE);
check('gold ring w/o apple is not an apple', matchRecipe(g9([AU, AU, AU, AU, 0, AU, AU, AU, AU]), 3)?.id !== I.GOLDEN_APPLE);
check('clock still matches', matchRecipe(g9([0, AU, 0, AU, FE, AU, 0, AU, 0]), 3)?.id === I.CLOCK);

// --- extra smelting + lava-bucket fuel ---
check('birch log -> charcoal', smeltResult(B.BIRCH_LOG) === I.COAL);
check('jungle log -> charcoal', smeltResult(B.JUNGLE_LOG) === I.COAL);
check('diamond ore -> diamond', smeltResult(B.DIAMOND_ORE) === I.DIAMOND);
const lf = new FurnaceState();
lf.input = { id: B.COBBLE, count: 64 };
lf.fuel = { id: I.LAVA_BUCKET, count: 1 };
lf.tick(0.05);
check('lava bucket burns and leaves the bucket', lf.fuel?.id === I.BUCKET && lf.burn > 900);

// --- tool speeds: gold is fastest but harvests like wood; shears + swords on leaves ---
check('gold pick beats diamond on stone', breakTime(B.STONE, I.GOLD_PICK) < breakTime(B.STONE, I.DIAMOND_PICK));
check('gold pick harvests stone', canHarvest(B.STONE, I.GOLD_PICK));
check('gold pick cannot harvest iron', !canHarvest(B.IRON_ORE, I.GOLD_PICK));
check('shears shred leaves 15x', Math.abs(breakTime(B.LEAVES, I.SHEARS) - breakTime(B.LEAVES, 0) / 15) < 1e-9);
check('shears cut wool 5x', Math.abs(breakTime(B.WOOL, I.SHEARS) - breakTime(B.WOOL, 0) / 5) < 1e-9);
check('sword on leaves 1.5x', Math.abs(breakTime(B.JUNGLE_LEAVES, I.IRON_SWORD) - breakTime(B.JUNGLE_LEAVES, 0) / 1.5) < 1e-9);
check('shears no help on dirt', breakTime(B.DIRT, I.SHEARS) === breakTime(B.DIRT, 0));

// --- combat + food helpers ---
check('fist recharges in 0.25s', attackCooldown(0) === 0.25);
check('sword recharges in 0.625s', attackCooldown(I.DIAMOND_SWORD) === 0.625);
check('axes swing slower than swords', attackCooldown(I.WOOD_AXE) > attackCooldown(I.WOOD_SWORD));
check('uncharged swing = 20%', Math.abs(attackStrength(0) - 0.2) < 1e-9);
check('full swing = 100%', attackStrength(1) === 1 && attackStrength(5) === 1);
check('golden carrot saturation 14.4', Math.abs(foodSaturation(I.GOLDEN_CARROT) - 14.4) < 1e-9);
check('steak saturation 12.8', Math.abs(foodSaturation(I.COOKED_BEEF) - 12.8) < 1e-9);
check('golden apples always edible', !!def(I.GOLDEN_APPLE).alwaysEdible && !!def(I.MILK_BUCKET).alwaysEdible);
check('bread is not always edible', !def(I.BREAD).alwaysEdible);

// --- decorative/storage blocks, paper + books ---
const CO = I.COAL, WH = I.WHEAT, EM = I.EMERALD, SC = B.SUGAR_CANE, PA = I.PAPER, BK = I.BOOK;
check('coal block', matchRecipe(g9([CO, CO, CO, CO, CO, CO, CO, CO, CO]), 3)?.id === B.COAL_BLOCK);
check('coal block -> 9 coal', matchRecipe(g4(B.COAL_BLOCK, 0, 0, 0), 2)?.count === 9);
check('hay bale', matchRecipe(g9([WH, WH, WH, WH, WH, WH, WH, WH, WH]), 3)?.id === B.HAY_BALE);
check('emerald block', matchRecipe(g9([EM, EM, EM, EM, EM, EM, EM, EM, EM]), 3)?.id === B2.EMERALD_BLOCK);
check('quartz block', matchRecipe(g4(I.QUARTZ, I.QUARTZ, I.QUARTZ, I.QUARTZ), 2)?.id === B.QUARTZ_BLOCK);
check('paper from cane', matchRecipe(g9([SC, SC, SC, 0, 0, 0, 0, 0, 0]), 3)?.count === 3);
check('book', matchRecipe(g4(PA, PA, PA, I.LEATHER), 2)?.id === BK);
check('bookshelf', matchRecipe(g9([P, P, P, BK, BK, BK, P, P, P]), 3)?.id === B.BOOKSHELF);
check('bread still 3 wheat', matchRecipe(g9([WH, WH, WH, 0, 0, 0, 0, 0, 0]), 3)?.id === I.BREAD);
check('stone -> smooth stone', smeltResult(B.STONE) === B.SMOOTH_STONE);
check('bookshelf drops 3 books', def(B.BOOKSHELF).drop?.id === BK && def(B.BOOKSHELF).drop?.min === 3);

// --- shift-click routing into a furnace ---
check('ore shift-clicks to furnace input', furnaceSlotFor(B.IRON_ORE) === 'input');
check('logs smelt before they burn', furnaceSlotFor(B.LOG) === 'input');
check('coal shift-clicks to fuel', furnaceSlotFor(I.COAL) === 'fuel');
check('lava bucket shift-clicks to fuel', furnaceSlotFor(I.LAVA_BUCKET) === 'fuel');
check('diamond sword stays put', furnaceSlotFor(I.DIAMOND_SWORD) === null);

// --- pick block ---
check('pick lit furnace -> furnace', pickItemFor(B.FURNACE_LIT) === B.FURNACE);
check('pick door half -> door item', pickItemFor(B.DOOR_UPPER) === I.WOOD_DOOR);
check('pick wheat -> seeds', pickItemFor(B.WHEAT_2) === I.SEEDS);
check('pick redstone wire -> dust', pickItemFor(B.REDSTONE_WIRE) === I.REDSTONE);
check('pick water -> nothing', pickItemFor(B.WATER) === 0);
check('pick stone -> stone', pickItemFor(B.STONE) === B.STONE);

// --- building + decoration pass ---
{
  const r9 = (ids: number[]): number | undefined => matchRecipe(g9(ids), 3)?.id;
  const CB = I.CLAY_BALL, BR = I.BRICK, WB = I.WATER_BOTTLE, GL = B.GLASS, SM = B.SMOOTH_STONE;
  check('clay balls -> clay', r9([CB, CB, 0, CB, CB, 0, 0, 0, 0]) === B.CLAY);
  check('clay ball smelts to brick', smeltResult(CB) === BR);
  check('clay smelts to terracotta', smeltResult(B.CLAY) === B.TERRACOTTA);
  check('bricks from 4 brick', r9([BR, BR, 0, BR, BR, 0, 0, 0, 0]) === B.BRICKS);
  check('stone bricks smelt cracked', smeltResult(B.STONE_BRICKS) === B.CRACKED_STONE_BRICKS);
  check('mossy cobble', r9([C, B.LEAVES, 0, 0, 0, 0, 0, 0, 0]) === B.MOSSY_COBBLE);
  const slab = matchRecipe(g9([C, C, C, 0, 0, 0, 0, 0, 0]), 3);
  check('3 cobble -> 6 cobble slabs', slab?.id === B.COBBLE_SLAB && slab.count === 6);
  check('smooth stone slab', r9([SM, SM, SM, 0, 0, 0, 0, 0, 0]) === B.STONE_SLAB);
  check('oak slab (not a door)', r9([P, P, P, 0, 0, 0, 0, 0, 0]) === B.OAK_SLAB);
  const st = matchRecipe(g9([P, 0, 0, P, P, 0, P, P, P]), 3);
  check('oak stairs x4', st?.id === B.OAK_STAIRS && st.count === 4);
  check('stairs mirrored', r9([0, 0, C, 0, C, C, C, C, C]) === B.COBBLE_STAIRS);
  check('fence', r9([P, S, P, P, S, P, 0, 0, 0]) === B.OAK_FENCE);
  check('fence gate', r9([S, P, S, S, P, S, 0, 0, 0]) === B.FENCE_GATE);
  check('glass panes x16', matchRecipe(g9([GL, GL, GL, GL, GL, GL, 0, 0, 0]), 3)?.count === 16);
  check('lantern', r9([0, FE, 0, FE, B.TORCH, FE, 0, FE, 0]) === B.LANTERN);
  check('compass unaffected by lantern', r9([0, FE, 0, FE, FE, FE, 0, FE, 0]) === I.COMPASS);
  check("jack o'lantern", r9([B.PUMPKIN, 0, 0, B.TORCH, 0, 0, 0, 0, 0]) === B.JACK_O_LANTERN);
  check('pumpkin -> seeds', r9([B.PUMPKIN, 0, 0, 0, 0, 0, 0, 0, 0]) === I.PUMPKIN_SEEDS);
  check('anvil', r9([B.IRON_BLOCK, B.IRON_BLOCK, B.IRON_BLOCK, 0, FE, 0, FE, FE, FE]) === B.ANVIL);
  check('enchanting table', r9([0, I.BOOK, 0, DI, B.OBSIDIAN, DI, B.OBSIDIAN, B.OBSIDIAN, B.OBSIDIAN]) === B.ENCHANTING_TABLE);
  check('barrel', r9([P, B.OAK_SLAB, P, P, 0, P, P, B.OAK_SLAB, P]) === B.BARREL);
  check('campfire (spruce)', r9([0, S, 0, S, I.COAL, S, B.SPRUCE_LOG, B.SPRUCE_LOG, B.SPRUCE_LOG]) === B.CAMPFIRE);
  check('flower pot', r9([BR, 0, BR, 0, BR, 0, 0, 0, 0]) === B.FLOWER_POT);
  check('composter', r9([B.OAK_SLAB, 0, B.OAK_SLAB, B.OAK_SLAB, 0, B.OAK_SLAB, B.OAK_SLAB, B.OAK_SLAB, B.OAK_SLAB]) === B.COMPOSTER);
  check('sugar from cane', r9([B.SUGAR_CANE, 0, 0, 0, 0, 0, 0, 0, 0]) === I.SUGAR);
  check('paper still from 3 cane', r9([B.SUGAR_CANE, B.SUGAR_CANE, B.SUGAR_CANE, 0, 0, 0, 0, 0, 0]) === I.PAPER);
  check('cookies x8', matchRecipe(g9([WH, I.SUGAR, WH, 0, 0, 0, 0, 0, 0]), 3)?.count === 8);
  check('pumpkin pie', r9([B.PUMPKIN, I.SUGAR, WH, 0, 0, 0, 0, 0, 0]) === I.PUMPKIN_PIE);
  check('cake', r9([I.MILK_BUCKET, I.MILK_BUCKET, I.MILK_BUCKET, I.SUGAR, I.APPLE, I.SUGAR, WH, WH, WH]) === B.CAKE);
  check('cake hands back buckets', craftRemainders(B.CAKE)[0]?.id === I.BUCKET && craftRemainders(B.CAKE)[0]?.count === 3);
  check('mushroom stew', r9([B.BROWN_MUSHROOM, B.RED_MUSHROOM, 0, I.BOWL, 0, 0, 0, 0, 0]) === I.MUSHROOM_STEW);
  check('poppy -> red dye', r9([B.POPPY, 0, 0, 0, 0, 0, 0, 0, 0]) === I.RED_DYE);
  check('cactus smelts to lime dye', smeltResult(B.CACTUS) === I.LIME_DYE);
  check('red + yellow -> orange', r9([I.RED_DYE, I.YELLOW_DYE, 0, 0, 0, 0, 0, 0, 0]) === I.ORANGE_DYE);
  check('dye + wool -> blue wool', r9([I.BLUE_DYE, W, 0, 0, 0, 0, 0, 0, 0]) === B.BLUE_WOOL);
  check('dyeing mirrored', r9([W, I.BLACK_DYE, 0, 0, 0, 0, 0, 0, 0]) === B.BLACK_WOOL);
  check('glass bottles x3', matchRecipe(g9([GL, 0, GL, 0, GL, 0, 0, 0, 0]), 3)?.count === 3);
  check('bucket still iron V', r9([FE, 0, FE, 0, FE, 0, 0, 0, 0]) === I.BUCKET);
  check('swiftness potion', r9([WB, I.SUGAR, 0, 0, 0, 0, 0, 0, 0]) === I.POTION_SWIFTNESS);
  check('night vision potion', r9([I.GOLDEN_CARROT, WB, 0, 0, 0, 0, 0, 0, 0]) === I.POTION_NIGHT_VISION);
  check('healing potion', r9([WB, I.GLISTERING_MELON, 0, 0, 0, 0, 0, 0, 0]) === I.POTION_HEALING);
  check('map', r9([I.PAPER, I.PAPER, I.PAPER, I.PAPER, I.COMPASS, I.PAPER, I.PAPER, I.PAPER, I.PAPER]) === I.MAP);
  check('glider', r9([I.LEATHER, S, I.LEATHER, I.FEATHER, S, I.FEATHER, I.FEATHER, 0, I.FEATHER]) === I.GLIDER);
  check('rockets x3', matchRecipe(g9([I.PAPER, G, 0, 0, 0, 0, 0, 0, 0]), 3)?.count === 3);
  check('warp pearls', r9([0, I.AMETHYST, 0, I.AMETHYST, I.EMERALD, I.AMETHYST, 0, I.AMETHYST, 0]) === I.WARP_PEARL);
  check('mob catcher still hollow amethyst', r9([I.AMETHYST, I.AMETHYST, I.AMETHYST, I.AMETHYST, 0, I.AMETHYST, I.AMETHYST, I.AMETHYST, I.AMETHYST]) === I.MOB_CATCHER);
  check('recovery compass', r9([I.AMETHYST, I.AMETHYST, I.AMETHYST, I.AMETHYST, I.COMPASS, I.AMETHYST, I.AMETHYST, I.AMETHYST, I.AMETHYST]) === I.RECOVERY_COMPASS);
  // every new recipe output must be a registered id with an icon source
  for (const id of CREATIVE_ITEMS) {
    const d = def(id);
    if (!(d.faces || d.sprite)) check(`${d.name} has a texture`, false);
  }
  // id ranges: blocks 1-99, 200-299, 400-499, 655-659 (pets), 700-739 and 745-759 (the tide lands), 760-899 (the rifts), 900-919 (what they leave outside), 1000-4095; 950-989 (the last rift); items 100-199, 300-399, 500-654, 740-744, 920-949
  const blockRange = (id: number): boolean => (id > 0 && id < 100) || (id >= 200 && id < 300) || (id >= 400 && id < 500) || (id >= 655 && id < 660) || (id >= 700 && id < 740) || (id >= 745 && id < 760) || (id >= 760 && id < 920) || (id >= 950 && id < 990) || (id >= 1000 && id < ID_LIMIT);
  check('block ids sit in the block ranges', allDefs().filter((d) => d.block).every((d) => blockRange(d.id)));
  check('item ids stay out of the block ranges', allDefs().filter((d) => !d.block).every((d) => !blockRange(d.id)));
  // shapes + physics tables
  check('bottom slab is half height', shapeBoxes(B.OAK_SLAB, 0, 0, false, true)?.[0][4] === 0.5);
  check('top slab sits high', shapeBoxes(B.OAK_SLAB, 1, 0, false, true)?.[0][1] === 0.5);
  check('stairs: two boxes', shapeBoxes(B.OAK_STAIRS, 2, 0, false, true)?.length === 2);
  check('fence collides 1.5 tall', shapeBoxes(B.OAK_FENCE, 0, 0, false, true)?.[0][4] === 1.5);
  check('open gate lets you through', shapeBoxes(B.FENCE_GATE, 0, 0, true, true)?.length === 0);
  check('cake shrinks as eaten', (shapeBoxes(B.CAKE, 3, 0, false, true)?.[0][0] ?? 0) > (shapeBoxes(B.CAKE, 0, 0, false, true)?.[0][0] ?? 1));
  check('slab doubles into its block', slabFullBlock(B.BRICK_SLAB) === B.BRICKS);
  check('fences join fences', connectsTo(B.OAK_FENCE, B.OAK_FENCE) && connectsTo(B.OAK_FENCE, B.STONE) && !connectsTo(B.OAK_FENCE, B.TORCH));
  check('panes join glass', connectsTo(B.GLASS_PANE, B.GLASS) && !connectsTo(B.GLASS_PANE, B.OAK_FENCE));
  // enchanting + repair tables
  check('swords take sharpness', enchantsFor(I.IRON_SWORD).some((e) => e.id === 'sharpness'));
  check('boots take feather falling', enchantsFor(I.DIAMOND_BOOTS).some((e) => e.id === 'feather_falling'));
  check('bread is not enchantable', enchantsFor(I.BREAD).length === 0);
  check('enchant label', enchantLabel('efficiency', 3) === 'Efficiency III');
  check('iron pick mends with iron', repairMaterial(I.IRON_PICK) === I.IRON_INGOT);
  check('glider mends with feathers', repairMaterial(I.GLIDER) === I.FEATHER);
  check('ice drops nothing (melts)', def(B.ICE).drop === null);
  check('melon drops slices', def(B.MELON).drop?.id === I.MELON_SLICE);
  check('xp curve', xpForLevel(0) === 7 && xpForLevel(16) === 42 && xpForLevel(31) === 121);
  check('campfire cooks beef', campfireCooks(I.BEEF) === I.COOKED_BEEF && campfireCooks(B.IRON_ORE) === undefined);
  // Nether wood: stems -> planks, which work in every planks recipe
  const CP = B.CRIMSON_PLANKS, WP = B.WARPED_PLANKS;
  check('crimson stem -> 4 crimson planks', matchRecipe(g9([B.CRIMSON_STEM, 0, 0, 0, 0, 0, 0, 0, 0]), 3)?.id === CP &&
    matchRecipe(g9([B.CRIMSON_STEM, 0, 0, 0, 0, 0, 0, 0, 0]), 3)?.count === 4);
  check('warped stem -> warped planks', r9([B.WARPED_STEM, 0, 0, 0, 0, 0, 0, 0, 0]) === WP);
  check('crimson planks -> sticks', matchRecipe(g4(CP, 0, CP, 0), 2)?.id === I.STICK);
  check('warped planks -> crafting table', matchRecipe(g4(WP, WP, WP, WP), 2)?.id === B.TABLE);
  check('mixed planks -> crafting table', matchRecipe(g4(WP, B.PLANKS, CP, WP), 2)?.id === B.TABLE);
  check('crimson wooden pickaxe', r9([CP, CP, CP, 0, S, 0, 0, S, 0]) === I.WOOD_PICK);
  check('warped chest', r9([WP, WP, WP, WP, 0, WP, WP, WP, WP]) === B.CHEST);
  check('crimson slab (exact beats the planks tag)', r9([CP, CP, CP, 0, 0, 0, 0, 0, 0]) === B.CRIMSON_SLAB);
  check('warped stairs', r9([WP, 0, 0, WP, WP, 0, WP, WP, WP]) === B.WARPED_STAIRS);
  check('crimson fence', r9([CP, S, CP, CP, S, CP, 0, 0, 0]) === B.CRIMSON_FENCE);
  check('warped fence gate', r9([S, WP, S, S, WP, S, 0, 0, 0]) === B.WARPED_FENCE_GATE);
  check('barrel from crimson slabs', r9([P, B.CRIMSON_SLAB, P, P, 0, P, P, B.CRIMSON_SLAB, P]) === B.BARREL);
  check('nether planks are not fuel', !def(CP).fuel && !def(B.WARPED_SLAB).fuel);
  check('nether slabs double into their planks', slabFullBlock(B.CRIMSON_SLAB) === CP);
  check('nether fences join oak fences', connectsTo(B.CRIMSON_FENCE, B.OAK_FENCE) && connectsTo(B.OAK_FENCE, B.WARPED_FENCE_GATE));
  check('nether gate opens', shapeBoxes(B.WARPED_FENCE_GATE, 0, 0, true, true)?.length === 0);
  // wood-specific outputs need their own wood; generic plank recipes take any
  check('crimson planks -> crimson slab', r9([CP, CP, CP, 0, 0, 0, 0, 0, 0]) === B.CRIMSON_SLAB);
  check('oak slab recipe is not satisfied by mixed planks', r9([P, CP, P, 0, 0, 0, 0, 0, 0]) === undefined);
  check('oak stairs not from crimson+oak', r9([CP, 0, 0, P, P, 0, P, P, P]) === undefined);
  check('oak door not from crimson planks', r9([CP, CP, 0, CP, CP, 0, CP, CP, 0]) === I.CRIMSON_DOOR &&
    r9([CP, CP, 0, P, P, 0, P, P, 0]) === undefined);
  check('sticks from any planks', matchRecipe(g4(WP, 0, WP, 0), 2)?.id === I.STICK && matchRecipe(g4(P, 0, CP, 0), 2)?.id === I.STICK);
  check('book: oak slab recipe accepts only oak planks',
    ingredientOptions(P, B.OAK_SLAB).length === 1 && ingredientOptions(P, B.CHEST).includes(CP) && ingredientOptions(P, I.STICK).includes(WP));
  check('book: wood-specific outputs flagged', isWoodSpecific(B.OAK_STAIRS) && isWoodSpecific(I.WOOD_DOOR) && isWoodSpecific(B.TRAPDOOR) &&
    !isWoodSpecific(B.CHEST) && !isWoodSpecific(I.STICK) && !isWoodSpecific(B.BARREL));
  // doors + trapdoors: 6 planks -> 3 doors / 2 trapdoors, per wood
  const dr = matchRecipe(g9([P, P, 0, P, P, 0, P, P, 0]), 3);
  check('oak door x3', dr?.id === I.WOOD_DOOR && dr.count === 3);
  const td = matchRecipe(g9([P, P, P, P, P, P, 0, 0, 0]), 3);
  check('oak trapdoor x2 (3x2)', td?.id === B.TRAPDOOR && td.count === 2);
  check('chest is still the ring', r9([P, P, P, P, 0, P, P, P, P]) === B.CHEST);
  const cd = matchRecipe(g9([0, CP, CP, 0, CP, CP, 0, CP, CP]), 3);
  check('crimson door x3', cd?.id === I.CRIMSON_DOOR && cd.count === 3);
  check('warped door', r9([WP, WP, 0, WP, WP, 0, WP, WP, 0]) === I.WARPED_DOOR);
  const ct = matchRecipe(g9([0, 0, 0, CP, CP, CP, CP, CP, CP]), 3);
  check('crimson trapdoor x2', ct?.id === B.CRIMSON_TRAPDOOR && ct.count === 2);
  check('warped trapdoor', r9([WP, WP, WP, WP, WP, WP, 0, 0, 0]) === B.WARPED_TRAPDOOR);
  check('mixed planks make no trapdoor', r9([WP, WP, WP, CP, CP, CP, 0, 0, 0]) === undefined);
  check('door sets cover every wood', DOOR_LOWERS.has(B.CRIMSON_DOOR_LOWER) && DOOR_UPPERS.has(B.WARPED_DOOR_UPPER) &&
    DOOR_IDS.has(B.DOOR_UPPER) && TRAPDOOR_IDS.has(B.WARPED_TRAPDOOR) && TRAPDOOR_IDS.has(B.TRAPDOOR));
  check('door item places its own halves', doorBlocksFor(I.CRIMSON_DOOR)?.[0] === B.CRIMSON_DOOR_LOWER &&
    doorBlocksFor(I.WARPED_DOOR)?.[1] === B.WARPED_DOOR_UPPER && doorBlocksFor(I.WOOD_DOOR)?.[0] === B.DOOR_LOWER && !doorBlocksFor(I.STICK));
  check('door halves drop/pick their item', doorItemFor(B.WARPED_DOOR_UPPER) === I.WARPED_DOOR && pickItemFor(B.CRIMSON_DOOR_UPPER) === I.CRIMSON_DOOR &&
    pickItemFor(B.DOOR_LOWER) === I.WOOD_DOOR);
  check('nether doors are fireproof', !def(B.CRIMSON_DOOR_LOWER).fuel && !def(B.WARPED_TRAPDOOR).fuel && !def(I.CRIMSON_DOOR).fuel &&
    !FLAMMABLE.has(B.CRIMSON_TRAPDOOR) && !FLAMMABLE.has(B.WARPED_DOOR_LOWER));
  check('nether doors/trapdoors in creative', CREATIVE_ITEMS.includes(I.CRIMSON_DOOR) && CREATIVE_ITEMS.includes(I.WARPED_DOOR) &&
    CREATIVE_ITEMS.includes(B.CRIMSON_TRAPDOOR) && CREATIVE_ITEMS.includes(B.WARPED_TRAPDOOR) && !CREATIVE_ITEMS.includes(B.CRIMSON_DOOR_LOWER));
  // vines: real blocks, tip on the free end, climbable
  check('weeping vine tip draws on the lowest cell', crossTile(B.WEEPING_VINES, B.AIR, B.WEEPING_VINES) === 'weeping_vines_tip' &&
    crossTile(B.WEEPING_VINES, B.WEEPING_VINES, B.NETHERRACK) === 'weeping_vines');
  check('twisting vine tip draws on the top cell', crossTile(B.TWISTING_VINES, B.WARPED_NYLIUM, B.AIR) === 'twisting_vines_tip' &&
    crossTile(B.TWISTING_VINES, B.TWISTING_VINES, B.TWISTING_VINES) === 'twisting_vines');
  check('roots stay roots', crossTile(B.CRIMSON_ROOTS, B.AIR, B.NETHERRACK) === 'crimson_roots');
  check('vines are climbable', CLIMBABLE.has(B.WEEPING_VINES) && CLIMBABLE.has(B.TWISTING_VINES) && CLIMBABLE.has(B.LADDER));
  check('vines drop only by chance', def(B.WEEPING_VINES).drop === null && vineDrops(true));
  // legacy (u8) chunk: hanging crimson roots / stacked warped roots become vines
  const leg = new Uint16Array(40960);
  const ix = (x: number, y: number, z: number): number => x | (z << 4) | (y << 8);
  leg[ix(1, 50, 1)] = B.NETHERRACK; leg[ix(1, 49, 1)] = B.CRIMSON_ROOTS; leg[ix(1, 48, 1)] = B.CRIMSON_ROOTS;
  leg[ix(2, 10, 2)] = B.CRIMSON_NYLIUM; leg[ix(2, 11, 2)] = B.CRIMSON_ROOTS;
  leg[ix(3, 10, 3)] = B.WARPED_NYLIUM; leg[ix(3, 11, 3)] = B.WARPED_ROOTS; leg[ix(3, 12, 3)] = B.WARPED_ROOTS;
  leg[ix(4, 10, 4)] = B.WARPED_NYLIUM; leg[ix(4, 11, 4)] = B.WARPED_ROOTS;
  const legDec = rleDecode(rleEncodeLegacy(leg), 40960);
  migrateLegacyChunk(legDec);
  check('legacy hanging roots -> weeping vines', legDec[ix(1, 49, 1)] === B.WEEPING_VINES && legDec[ix(1, 48, 1)] === B.WEEPING_VINES);
  check('legacy floor roots stay roots', legDec[ix(2, 11, 2)] === B.CRIMSON_ROOTS && legDec[ix(4, 11, 4)] === B.WARPED_ROOTS);
  check('legacy stacked warped roots -> twisting vines', legDec[ix(3, 11, 3)] === B.TWISTING_VINES && legDec[ix(3, 12, 3)] === B.TWISTING_VINES);
}

// --- single-player ground-drop persistence (no DOM / renderer) ---
{
  let chunkReady = false, pickupCalls = 0;
  const chunkWorld = {
    dimension: 'overworld' as const,
    getChunk: () => ({ ready: chunkReady }),
    getBlock: () => B.AIR,
    fluidFlow: () => undefined,
    doorStates: new Map(),
    bedFacings: new Map(),
    doorShape: () => null,
  };
  const chunkManager = new EntityManager(new THREE.Scene(), chunkWorld as never, {} as never, {} as never);
  (chunkManager as unknown as { buildDropMesh: () => THREE.Group }).buildDropMesh = () => new THREE.Group();
  chunkManager.setPlayer({
    pos: { x: 4, y: 63.1, z: 4 }, dead: false,
    inventory: { add: (_id: number, count: number) => { pickupCalls++; return count; } },
  } as never);
  const unloadedDrop = chunkManager.spawnDrop(4, 64, 4, I.STICK, 1);
  unloadedDrop.age = 10;
  unloadedDrop.vel = { x: 1, y: 2, z: 3 };
  chunkManager.update(2, 2, new THREE.Quaternion());
  check('drop in unloaded chunk is hidden and fully frozen', !unloadedDrop.mesh.visible && unloadedDrop.age === 10 &&
    unloadedDrop.pos.x === 4 && unloadedDrop.pos.y === 64 && unloadedDrop.pos.z === 4 &&
    unloadedDrop.vel.x === 1 && unloadedDrop.vel.y === 2 && unloadedDrop.vel.z === 3 && pickupCalls === 0);
  chunkReady = true;
  (chunkManager as unknown as { player: { pos: { x: number; y: number; z: number } } }).player.pos = { x: 100, y: 64, z: 100 };
  chunkManager.update(0, 2, new THREE.Quaternion());
  check('drop becomes visible when its chunk is ready', unloadedDrop.mesh.visible && unloadedDrop.age === 10);

  const netWorld = {
    dimension: 'nether' as 'overworld' | 'nether',
    getChunk: () => ({ ready: true }),
    getBlock: () => B.AIR,
    fluidFlow: () => undefined,
    doorStates: new Map(),
    bedFacings: new Map(),
    doorShape: () => null,
  };
  const netManager = new EntityManager(new THREE.Scene(), netWorld as never, {} as never, {} as never);
  (netManager as unknown as { buildDropMesh: () => THREE.Group }).buildDropMesh = () => new THREE.Group();
  const sent: unknown[] = [];
  netManager.net = { myId: 7, myName: 'Tester', send: (msg) => { sent.push(msg); } };
  netManager.setPlayer({
    pos: { x: 100, y: 64, z: 100 }, dead: false,
    inventory: { add: (_id: number, count: number) => count },
  } as never);
  const ownedDrop = netManager.spawnDrop(4, 64, 4, I.STICK, 1);
  ownedDrop.age = 12;
  netManager.update(0, 0, new THREE.Quaternion()); // establish the starting dimension
  netWorld.dimension = 'overworld';
  netManager.update(1, 1, new THREE.Quaternion());
  const sentDrop = (sent as { t?: string; list?: { n: string; d: string }[] }[])
    .flatMap((msg) => msg.t === 'ents' ? (msg.list ?? []) : []).find((s) => s.n === ownedDrop.nid);
  check('owned network drop survives dimension switch frozen in its original dimension',
    !ownedDrop.dead && netManager.entities.includes(ownedDrop) && !ownedDrop.mesh.visible &&
    ownedDrop.age === 12 && ownedDrop.dropDim === 'nether' && sentDrop?.d === 'nether');

  const readyChunks = new Set<number>([1]);
  const pigWorld = {
    dimension: 'nether' as const,
    getChunk: (cx: number) => ({ ready: readyChunks.has(cx) }),
  };
  const pigManager = new EntityManager(new THREE.Scene(), pigWorld as never, {} as never, {} as never);
  (pigManager as unknown as { buildDropMesh: () => THREE.Group }).buildDropMesh = () => new THREE.Group();
  const unloadedGold = pigManager.spawnDrop(15, 64, 0, I.GOLD_INGOT, 2);
  const loadedGold = pigManager.spawnDrop(20, 64, 0, I.GOLD_INGOT, 2);
  unloadedGold.age = loadedGold.age = 1;
  const piglin = new Entity('piglin', { x: 17, y: 64, z: 0 }, { w: 0.6, h: 1.95 }, new THREE.Group());
  const tickPiglin = (pigManager as unknown as { tickPiglin(e: Entity): void }).tickPiglin.bind(pigManager);
  const random = Math.random;
  try {
    Math.random = () => 0;
    tickPiglin(piglin);
    check('piglin lure selection skips drops in unloaded chunks', piglin.lure === loadedGold);
    readyChunks.clear();
    piglin.pos.x = loadedGold.pos.x;
    tickPiglin(piglin);
    check('piglin does not consume a lure after its chunk unloads', piglin.lure === null && loadedGold.count === 2 && !loadedGold.dead);
  } finally {
    Math.random = random;
  }

  const world = { dimension: 'nether' as const, getChunk: () => ({ ready: true }) };
  const manager = new EntityManager(new THREE.Scene(), world as never, {} as never, {} as never);
  (manager as unknown as { buildDropMesh: () => THREE.Group }).buildDropMesh = () => new THREE.Group();
  const drop = manager.spawnDrop(1.25, 64.5, -3.75, I.MOB_CATCHER_FILLED, 1, undefined, 'pig', undefined, 'nether');
  drop.vel = { x: 1.5, y: -0.25, z: 2.75 };
  drop.age = -1.4;

  // A drop left in the other dimension remains hidden and does not age away.
  (world as { dimension: 'overworld' | 'nether' }).dimension = 'overworld';
  manager.update(1, 1, new THREE.Quaternion());
  check('inactive-dimension drop is frozen', drop.age === -1.4 && !drop.mesh.visible);

  const tool = manager.spawnDrop(8, 70, 9, I.DIAMOND_SWORD, 1, 37, undefined, { sharpness: 3 }, 'overworld');
  tool.vel = { x: -0.5, y: 0, z: 0.25 };
  tool.age = 42;

  const saved = manager.saveDrops();
  const savedOrb = saved.find((s) => s.id === I.MOB_CATCHER_FILLED);
  const savedTool = saved.find((s) => s.id === I.DIAMOND_SWORD);
  check('drop snapshot preserves payload and motion', saved.length === 2 && savedOrb?.mob === 'pig' &&
    savedOrb.dim === 'nether' && savedOrb.vx === 1.5 && savedOrb.vy === -0.25 && savedOrb.vz === 2.75 && savedOrb.age === -1.4);
  check('drop snapshot preserves durability and enchantments', savedTool?.dur === 37 && savedTool.ench?.sharpness === 3 &&
    savedTool.dim === 'overworld' && savedTool.age === 42);

  const loaded = new EntityManager(new THREE.Scene(), world as never, {} as never, {} as never);
  (loaded as unknown as { buildDropMesh: () => THREE.Group }).buildDropMesh = () => new THREE.Group();
  loaded.loadDrops(saved);
  const restoredOrb = loaded.entities.find((e) => e.itemId === I.MOB_CATCHER_FILLED)!;
  const restoredTool = loaded.entities.find((e) => e.itemId === I.DIAMOND_SWORD)!;
  check('drop snapshot restores metadata and dimension', loaded.entities.length === 2 && restoredOrb.mob === 'pig' &&
    restoredOrb.dropDim === 'nether' && restoredOrb.vel.z === 2.75 && restoredOrb.age === -1.4 && !restoredOrb.mesh.visible);
  check('drop snapshot restores durability and enchantments', restoredTool.dmg === 37 && restoredTool.ench?.sharpness === 3 &&
    restoredTool.dropDim === 'overworld' && restoredTool.age === 42 && restoredTool.mesh.visible);
}

console.log(failures ? `\n${failures} FAILURES` : '\nALL PASS');
process.exit(failures ? 1 : 0);
