// Player: survival/creative movement with Minecraft's numbers, AABB physics,
// breaking with crack progress, placing, eating, attacking, health/hunger,
// fall damage, sneaking edge-guard, sprinting, and flight.

import { isOrb, PET_BED } from './pets/items';
import { SKILL_LEVEL } from './pets/data';
import { SINK } from './pets/ray';
import { m, type Msg } from '../i18n';
import { leafDrops } from './Canopy';
import { enchantList } from './ItemText';
import { OAK_BOAT } from './mobs/kinds';
import { World } from './World';
import { CY } from './Chunk';
import { Input } from './Input';
import { Renderer } from './Renderer';
import { AudioEngine } from './Audio';
import { RIFT } from '../rifts/ids';
import { UNSEEN } from '../rifts/giant/blocks';
import { E } from '../echoes/ids';
import { metaOf } from '../echoes/shapes';
import type { Gear } from '../gear/Gear';
import { LANCE } from '../gear/data';
import { hopMirrored, moveMirrored, type PlayerRules } from '../rifts/gravity';
import { isRiftArm } from '../rifts/folk/items';
import { abroadDamage, abroadHit, HeldBlow } from '../rifts/folk/abroad';
import { moveEntity, settled, hasSupport, overlapsAny, wayOut, inWater, inLava, fluidPush, eyeInWater, boxIntersectsBlock, canHopUp, Vec3, type EntBox } from './Physics';
import { waterFX } from './WaterFX';
import {
  B, I, def, hasDef, breakTime, attackDamage, isSolid, canHarvest, FLOOR_BLOCKS, SELF_STACKING, mobLabel,
  attackCooldown, attackStrength, foodSaturation, pickItemFor, LEAF_BLOCKS,
  SLAB_IDS, STAIR_IDS, META_BLOCKS, slabFullBlock, isPotion, isDrink, enchLevel, enchantsFor,
  repairMaterial, toolSpeed, ARMOR_CHEST, ARMOR_FEET, ARMOR_HEAD,
} from './Blocks';
import type { SlotData } from './Persistence';
import { DoorFacing } from './World';
import { Inventory } from './Inventory';
import type { EntityManager } from './EntityManager';
import type { Entity } from './EntityManager';
import type { RayHit } from './World';
import { mouseLookSens, getControls } from './ControlsSettings';
import { keySettings } from './Keybinds';
import type { PlayerSave } from './Persistence';
import { netheriteUpgrade, GATE_IDS, SHAPED, CLIMBABLE, HANGING_PLANTS, VINE_BLOCKS, vineDrops } from './Blocks';
import { REPLACEABLE, FLOATING } from './Blocks';
import { DOOR_IDS, DOOR_LOWERS, DOOR_UPPERS, TRAPDOOR_IDS, REDSTONE_ONLY_DOORS, doorBlocksFor, doorItemFor } from './Blocks';
import { PORTAL_TIME_CREATIVE, PORTAL_TIME_SURVIVAL } from './NetherPortal';
import { buttonTicks } from './Redstone';
import { RAIL_IDS, railShapeFor, railRelinks } from './Blocks';
import { isWet, emptyContainer } from './Blocks';
import { wideDrops, wideFoodEffects, canPlant, pickBerries, useWideItem, WIDE_COMPOST, WIDE_POTTABLE } from './WideWorld';
import type { UseCtx } from './WideWorld';
import { damp, share60 } from './ease';
import { noEvents, type ViewEvents } from './CameraRig';
import { N } from './nether/ids';
import { Strike } from './Strike';
import { effects } from './gfx/Effects';

export type GameMode = 'survival' | 'creative';

/** Speed a water current carries you at (blocks/s) when you don't swim. */
const WATER_PUSH = 1.5;
const FLOW: Vec3 = { x: 0, y: 0, z: 0 };
const WALK_SPEED = 4.317;
const SPRINT_SPEED = 5.612;
const SNEAK_SPEED = 1.295;
const FLY_SPEED = WALK_SPEED * 2.5;     // creative flight: 2.5x multiplier
const FLY_VERT = 7.5;
const JUMP_VELOCITY = Math.sqrt(2 * 32 * 1.25); // exactly 1.25 blocks high
const LADDER_SPEED = 3.4;
const GRAVITY = 32;
const TERMINAL = 78;
const EYE_HEIGHT = 1.62;
const EYE_SNEAK = 1.4;
const REACH = 4.5;
/** speed, jump, weight and fastest fall at size 1 */
const GAIT = { speed: 1, jump: 1, weight: 1, fall: TERMINAL };
/** where a boat lets you out: the nearest bank within two blocks */
const SHORE: [number, number, number][] = [];
for (const r of [1, 2]) for (const dy of [1, 0]) for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) if (Math.max(Math.abs(dx), Math.abs(dz)) === r) SHORE.push([dx, dy, dz]);
const BOX: EntBox = { w: 0.6, h: 1.8 };
/** a raised shield takes this long to come up before it starts blocking */
const SHIELD_RAISE = 0.25;
/** vanilla hurt-immunity window: repeat hits inside it only land the excess */
const MOB_IFRAMES = 0.5;
/** survival pause between finishing one block and starting to dig the next */
const BREAK_DELAY = 0.25;

/** Timed status effects (golden apples, potions, spoiled food, wither skeleton
 *  cuts; milk clears them). */
export type EffectId = 'regeneration' | 'absorption' | 'resistance' | 'fire_resistance' | 'hunger'
  | 'speed' | 'night_vision' | 'water_breathing' | 'strength' | 'jump_boost' | 'wither' | 'poison' | 'slowness';
export interface ActiveEffect { amp: number; t: number; total: number }
export const EFFECT_LABELS: Record<EffectId, string> = {
  regeneration: 'Regeneration', absorption: 'Absorption', resistance: 'Resistance',
  fire_resistance: 'Fire Resistance', hunger: 'Hunger',
  speed: 'Speed', night_vision: 'Night Vision', water_breathing: 'Water Breathing',
  strength: 'Strength', jump_boost: 'Jump Boost', wither: 'Wither',
  poison: 'Poison', slowness: 'Slowness',
};

/** What the right button is for, besides food, orbs and armour: these keep it in a rift too. */
const USED = new Set<number>([I.SHIELD, I.SPYGLASS, E.POCKET_WATCH, I.FISHING_ROD, I.FIREWORK_ROCKET, I.WARP_PEARL, I.SNOWBALL, I.FIRECRACKER, I.FIRE_CHARGE, I.MOB_CATCHER_FILLED]);

/** Damage armour can't soften (vanilla): it comes from inside, or from the ground. */
const UNARMOURED = /^(Drowned|Starved|Fell|Withered|Poisoned|Burned to death|Burnt to a crisp|Experienced kinetic)/;

/** What each potion does when drunk: an effect (seconds, level) or instant healing. */
const POTION_EFFECTS: Partial<Record<number, { id?: EffectId; t?: number; amp?: number; heal?: number }>> = {
  [I.POTION_HEALING]: { heal: 8 },
  [I.POTION_SWIFTNESS]: { id: 'speed', t: 180 },
  [I.POTION_NIGHT_VISION]: { id: 'night_vision', t: 180 },
  [I.POTION_WATER_BREATHING]: { id: 'water_breathing', t: 180 },
  [I.POTION_FIRE_RESISTANCE]: { id: 'fire_resistance', t: 180 },
  [I.POTION_STRENGTH]: { id: 'strength', t: 180 },
  [I.POTION_LEAPING]: { id: 'jump_boost', t: 180 },
  [I.POTION_REGENERATION]: { id: 'regeneration', t: 45 },
};

/** The colour each potion's sparkles rise in. */
const POTION_COLOR: Partial<Record<number, number>> = {
  [I.POTION_HEALING]: 0xff4a5e, [I.POTION_SWIFTNESS]: 0x7cc8ff, [I.POTION_NIGHT_VISION]: 0x5a6cff, [I.POTION_WATER_BREATHING]: 0x3ca8e0,
  [I.POTION_FIRE_RESISTANCE]: 0xff9a2a, [I.POTION_STRENGTH]: 0xd43a3a, [I.POTION_LEAPING]: 0x6adc4a, [I.POTION_REGENERATION]: 0xff7ac0,
};

/** Experience points needed to go from `level` to the next (vanilla curve). */
export function xpForLevel(level: number): number {
  return level >= 31 ? 9 * level - 158 : level >= 16 ? 5 * level - 38 : 2 * level + 7;
}

/** Things a composter accepts, with the chance each raises its level (vanilla). */
const COMPOST_CHANCE = new Map<number, number>([
  [I.SEEDS, 0.3], [I.BEETROOT_SEEDS, 0.3], [I.PUMPKIN_SEEDS, 0.3], [I.MELON_SEEDS, 0.3],
  [B.LEAVES, 0.3], [B.BIRCH_LEAVES, 0.3], [B.SPRUCE_LEAVES, 0.3], [B.JUNGLE_LEAVES, 0.3],
  [B.SAPLING, 0.3], [B.TALL_GRASS, 0.3], [I.MELON_SLICE, 0.5], [B.SUGAR_CANE, 0.5], [B.CACTUS, 0.5],
  [I.WHEAT, 0.65], [I.APPLE, 0.65], [I.CARROT, 0.65], [I.POTATO, 0.65], [I.BEETROOT, 0.65],
  [B.POPPY, 0.65], [B.DANDELION, 0.65], [B.CORNFLOWER, 0.65], [B.ALLIUM, 0.65], [B.OXEYE_DAISY, 0.65],
  [B.BROWN_MUSHROOM, 0.65], [B.RED_MUSHROOM, 0.65], [B.PUMPKIN, 0.65], [B.MELON, 0.65],
  [I.BREAD, 0.85], [I.BAKED_POTATO, 0.85], [I.COOKIE, 0.85], [B.HAY_BALE, 0.85],
  [I.PUMPKIN_PIE, 1], [B.CAKE, 1],
  ...WIDE_COMPOST,
]);

/** Plants that fit in a flower pot. */
const POTTABLE = new Set<number>([
  B.POPPY, B.DANDELION, B.CORNFLOWER, B.ALLIUM, B.OXEYE_DAISY, B.SAPLING,
  B.BROWN_MUSHROOM, B.RED_MUSHROOM, B.TALL_GRASS, B.CACTUS,
  ...WIDE_POTTABLE,
]);

export interface PlayerDeps {
  world: World;
  input: Input;
  renderer: Renderer;
  entities: EntityManager;
  audio: AudioEngine;
  isUIOpen: () => boolean;
  openContainer: (kind: 'table' | 'furnace' | 'chest', x: number, y: number, z: number) => void;
  openTrade: (villager: Entity) => void;
  /** a click before all others: true when somebody in a rift took it for a word */
  talk?: () => boolean;
  useBed: (x: number, y: number, z: number) => void;
  /** the page of pets, at a pet bed */
  usePetBed?: (x: number, y: number, z: number) => void;
  igniteTnt: (x: number, y: number, z: number) => void;
  useDoor: (x: number, y: number, z: number) => void;
  /** Multiplayer lease guard: true when another player has this container open. */
  containerLocked?: (x: number, y: number, z: number) => boolean;
  /** Multiplayer: true when someone else's land claim protects this column (it says so itself). */
  landLocked?: (x: number, z: number, y?: number, held?: number) => boolean;
  onBreak: (blockId: number) => void;
  onPlantSeed: () => void;
  /** Apply bone meal at a block; returns true if something grew. */
  onBoneMeal: (x: number, y: number, z: number) => boolean;
  onFish: (itemId: number) => void;
  onTameWolf: () => void;
  onTrade: () => void;
  onDeath: () => void;
  onTeleport: () => void;
  onRedstoneUpdate: (x: number, y: number, z: number) => void;
  /** right-click a repeater (delay) / note block (tune); true when used */
  useRedstone?: (x: number, y: number, z: number, id: number) => boolean;
  /** brief on-screen message (tool warnings, etc.) */
  toast: (msg: string | Msg) => void;
  /** a gameplay milestone happened (advancement id) */
  onAdvance?: (id: string) => void;
  /** light a fire in an air cell (flint & steel); false if it can't burn there */
  ignite?: (x: number, y: number, z: number) => boolean;
  /** experience earned at a spot (mined ore, smelting ...): spawn orbs there */
  onXp?: (x: number, y: number, z: number, points: number) => void;
  /** put a raw food item on a campfire; false if it's full or not cookable */
  cookOnCampfire?: (x: number, y: number, z: number, itemId: number) => boolean;
  /** throw a warp pearl / snowball along a direction */
  throwItem?: (itemId: number, x: number, y: number, z: number, dx: number, dy: number, dz: number) => void;
  /** light an obsidian frame around this air cell into a portal; false if there's none */
  lightPortal?: (x: number, y: number, z: number) => boolean;
  /** right-click on a respawn anchor (charge / set spawn / explode); true if used */
  useAnchor?: (x: number, y: number, z: number, heldId: number) => boolean;
}

export class Player {
  pos: Vec3 = { x: 0, y: 80, z: 0 };
  vel: Vec3 = { x: 0, y: 0, z: 0 };
  yaw = 0;
  pitch = 0;
  mode: GameMode = 'survival';
  flying = false;
  sneaking = false;
  /** Sneak: Toggle latch (see sneakKeyDown) */
  sneakLatched = false;
  sprinting = false;
  /** where the keys want to go (world axes, up to 1) */
  readonly wish = { x: 0, z: 0 };
  onGround = false;
  swimming = false;
  /** true while the player's body overlaps a ladder block */
  onLadder = false;
  hp = 20;
  hunger = 20;
  /** hidden hunger buffer drained before the hunger bar (vanilla saturation) */
  saturation = 5;
  exhaustion = 0;
  /** extra golden hearts from Absorption, soaked up before real health */
  absorb = 0;
  effects = new Map<EffectId, ActiveEffect>();
  /** shield raised (right mouse held with a shield); blocking once fully up */
  blocking = false;
  /** looking through a spyglass (right mouse held) */
  scoping = false;
  /** seconds left on fire (set by fire/lava, put out by water or rain) */
  fireT = 0;
  /** who set the player alight ("a Blaze"), for the burn death message */
  private fireBy: string | Msg = '';
  private burnTickT = 0;
  /** remaining air bubbles (x2 half-bubbles like hearts), 20 = full */
  air = 20;
  dead = false;
  inventory = new Inventory();

  target: RayHit | null = null;
  breaking: { x: number; y: number; z: number; progress: number; time: number } | null = null;
  /** seconds the bow has been drawn; 0 = not drawing */
  bowCharge = 0;
  /** active fishing bobber, if cast */
  bobber: Entity | null = null;
  /** the horse currently being ridden, if any */
  riding: Entity | null = null;
  private prevSneak = false;

  private deps!: PlayerDeps;
  /** what the camera should answer to since it last looked (CameraRig) */
  view: ViewEvents = noEvents();
  /** nothing can hurt the player: the world is being swapped around them */
  untouchable = false;
  /** a dodge or a dash sets the speed over the ground this frame: neither keys nor friction take from it */
  driven = false;
  /** a jump still counts this many seconds after walking off an edge (a rift seen from the side) */
  late = 0;
  private sinceG = 9;
  /** ... and no farther than this in that frame, however long it turns out to be */
  drivenFar = 0;
  /** eye height on its way between standing and crouching */
  private eyeNow = EYE_HEIGHT;
  private fallDist = 0;
  /** Forget any fall in progress (a teleport shouldn't land as fall damage). */
  clearFall(): void { this.fallDist = 0; }
  /** The next landing doesn't hurt, however far it is. */
  softFall(): void { this.fallDist = -1e4; }
  /** seconds since the last swing: attack strength recharges over attackCooldown() */
  attackTimer = 10;
  private strike!: Strike;
  private placeCooldown = 0;
  /** Does a block put down here slide away at once into a gap of its own? */
  slidesOff: ((id: number, x: number, y: number, z: number) => boolean) | null = null;
  /** The place of its own that a block in hand has close by, when you look about there. */
  settles: ((id: number) => { x: number; y: number; z: number } | null) | null = null;
  /** a rift's weapon held to strike harder (rifts/folk/abroad.ts) */
  readonly heldBlow = new HeldBlow();
  /** ... and what that costs: the arm swings, the edge wears */
  swung(): void { this.deps.renderer.triggerSwing(); this.deps.audio.play('whoosh'); this.attackTimer = 0; this.addExhaustion(0.15); this.damageHeldTool(); }
  /** the wait is after placing a block; and seconds a click made in it is still good for */
  private placed = false;
  private lateClick = 0;
  private breakDelay = 0;
  private blockT = 0;
  private shieldKnockT = 0;
  private regenEffT = 0;
  private witherEffT = 0;
  private poisonEffT = 0;
  /** running clock for per-mob hurt immunity */
  private clock = 0;
  private lastHits = new WeakMap<Entity, { t: number; dmg: number }>();
  private eatT = 0;
  private chewT = 0;
  /** true while actively consuming food — drives the held-item eating animation */
  eating = false;
  private stepDist = 0;
  private swingRepeat = 0;
  private regenT = 0;
  private starveT = 0;
  private hurtCooldown = 0;
  /** human-readable cause of the last damage taken (shown on the death screen) */
  lastDamageCause: string | Msg = '';
  /** camera shake: remaining time, total duration, and max offset in blocks */
  shakeT = 0;
  shakeDur = 0.3;
  shakeMag = 0;
  private airT = 0;
  private drownT = 0;
  private cactusT = 0;
  private lavaT = 0;
  /** worn against lava (nether/gear.ts): does it hold for the next half second? */
  lavaCover: (() => boolean) | null = null;
  private swimSoundT = 0;
  /** feet were in water last frame (splash on entry, drip on exit) */
  private feetWet = false;
  /** seconds the body has been in water (a quick dip doesn't count as climbing out) */
  private soakT = 0;
  private dripT = 0;
  private rippleT = 0;

  portalTimer = 0;
  portalCooldown = 0;
  /** arrived inside a portal: it stays inert until the player steps out */
  portalExitPending = false;

  /** experience level + progress (0..1) toward the next one */
  xpLevel = 0;
  xpProgress = 0;
  /** gliding on a worn glider (jump mid-fall to deploy) */
  gliding = false;
  private glideWearT = 0;
  /** pushed against a wall a moment ago; climbing it with a spider's help */
  private wallT = 0;
  /** which way you lean against a wall, block by block (nether/beds.ts) */
  readonly press = { x: 0, z: 0 };
  private climbing = false;
  /** seconds of firework thrust left while gliding */
  private rocketT = 0;
  private prevSpace = false;
  /** where the player last died (recovery compass), if ever */
  lastDeath: { x: number; y: number; z: number; dim: 'overworld' | 'nether' } | null = null;

  /** 1 on the ground, -1 while a rift has turned gravity over. `pos` stays the
   *  low end of the body; `vel.y` counts away from the feet. */
  up: 1 | -1 = 1;
  /** the body itself: 1.8 blocks tall, unless a rift has made it smaller */
  box: EntBox = BOX;
  /** size of the body, 1 = as ever (see resize) */
  size = 1;
  /** how the body moves at this size: speed, jump, weight, fastest fall */
  private gait = GAIT;
  /** the rules of the rift the player is in (src/rifts), else null */
  rules: PlayerRules | null = null;
  /** what the gear from the rifts does (src/gear) */
  gear: Gear | null = null;
  /** the row of blocks `d` under the soles, whichever way they point */
  below(d: number): number { return Math.floor(this.up > 0 ? this.pos.y - d : this.pos.y + this.box.h + d); }

  init(deps: PlayerDeps): void {
    this.deps = deps;
    this.strike = new Strike(this, deps.entities);
  }

  /** Become `size` times as tall (1 = as ever), feet or, on a ceiling, soles
   *  where they are. Whoever calls it has looked whether there is room. */
  resize(size: number): void {
    if (size === this.size) return;
    const h = this.box.h;
    this.size = size;
    this.box = size === 1 ? BOX : { w: Math.max(0.24, BOX.w * size), h: BOX.h * size, step: 0.6 * size + 0.05 };
    if (this.up < 0) this.pos.y += h - this.box.h;
    // (small things are quick for their size, jump as high as they are long
    //  several times over, and hang in the air)
    const s = 1 - size;
    this.gait = size === 1 ? GAIT : { speed: 1 - 0.28 * s, jump: 1 - 0.36 * s, weight: 1 - 0.68 * s, fall: size < 0.6 ? 7 : TERMINAL };
    this.fallDist = 0;
  }

  /** how far the hand gets */
  private reach(): number { return this.size === 1 ? REACH : 1.5 + 3 * this.size; }

  eyeHeight(): number {
    return this.up > 0 ? this.eyeNow : this.box.h - this.eyeNow;
  }

  lookDir(): Vec3 {
    const cp = Math.cos(this.pitch);
    return {
      x: -Math.sin(this.yaw) * cp,
      y: Math.sin(this.pitch),
      z: -Math.cos(this.yaw) * cp,
    };
  }

  /** The ray clicks act along: the view direction, or — touch tap-mode — the
   *  ray through the finger's screen point (Input.aimNDC), so you break and
   *  place what you touch, as on Bedrock. Orientation logic (block facing,
   *  gliding, the bow) keeps using lookDir(). */
  aimDir(): Vec3 {
    const seen = this.rules?.aim?.();
    if (seen) return { ...seen };
    const a = this.deps.input.aimNDC;
    const f = this.lookDir();
    if (!a) return f;
    const cam = this.deps.renderer.camera;
    const ty = Math.tan((cam.fov * Math.PI) / 360);
    const tx = ty * cam.aspect;
    // camera basis: right = (cos yaw, 0, -sin yaw), up = right × forward
    const rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
    const ux = -rz * f.y, uy = rz * f.x - rx * f.z, uz = rx * f.y;
    const ax = a.x * tx * this.up, ay = a.y * ty * this.up;
    const dx = f.x + rx * ax + ux * ay;
    const dy = f.y + uy * ay;
    const dz = f.z + rz * ax + uz * ay;
    const l = Math.hypot(dx, dy, dz) || 1;
    return { x: dx / l, y: dy / l, z: dz / l };
  }

  /** Is there a block that way, nearer than `dist`? */
  walled(d: Vec3, dist: number): boolean {
    const hit = this.deps.world.raycast(this.pos.x, this.pos.y + this.eyeHeight(), this.pos.z, d.x, d.y, d.z, dist);
    return !!hit && hit.dist < dist;
  }

  /** The mob or cart a ray hits before any block, within melee reach. */
  aimedEntity(dir: Vec3 = this.aimDir()): Entity | null {
    const ey = this.pos.y + this.eyeHeight();
    const block = this.deps.world.raycast(this.pos.x, ey, this.pos.z, dir.x, dir.y, dir.z, Math.max(this.reach(), 3.5 + LANCE.more));
    const bd = block?.dist ?? Infinity;
    const ent = this.deps.entities;
    const m = ent.raycastMobs(this.pos.x, ey, this.pos.z, dir.x, dir.y, dir.z, this.heldId() === E.PIN_LANCE ? 3.5 + LANCE.more : 3.5);
    const c = ent.raycastCarts(this.pos.x, ey, this.pos.z, dir.x, dir.y, dir.z, 3.5);
    let best: { entity: Entity; dist: number } | null = null;
    if (m && m.entity !== this.riding && m.dist < bd) best = m;
    if (c && c.entity !== this.riding && c.dist < bd && (!best || c.dist < best.dist)) best = c;
    return best?.entity ?? null;
  }

  /** Touch tap on the world: hit the mob under the finger (true), or use the
   *  held item (false)? Weapons, tools, blocks and a bare hand hit; items made
   *  for mobs (food, buckets, shears, catchers, saddles…) are used on them. */
  touchTapAttacks(): boolean {
    if (this.rules?.fights()) return true;
    if (!this.aimedEntity()) return false;
    const id = this.heldId();
    if (!id) return true;
    const d = def(id);
    if (d.toolInfo?.kind === 'shears') return false;
    return d.block || !!d.toolInfo;
  }

  /** Touch press-and-hold: keep using the held item (eat, draw a bow, raise
   *  a shield, look through a spyglass) rather than break blocks? */
  touchHoldUses(): boolean {
    const s = this.inventory.getSelected();
    if (!s) return false;
    const d = def(s.id);
    if (d.bow || s.id === I.SHIELD || s.id === I.SPYGLASS || s.id === E.POCKET_WATCH) return true;
    return this.mode === 'survival' && !!(d.food || d.alwaysEdible) && (this.hunger < 20 || !!d.alwaysEdible);
  }

  heldId(): number {
    return this.inventory.getSelected()?.id ?? 0;
  }

  /** captured-mob kind on the held stack (filled catcher), else undefined. */
  heldMob(): string | undefined {
    return this.inventory.getSelected()?.mob;
  }

  toggleFly(): void {
    this.flying = !this.flying;
    this.sneakLatched = false;
    if (this.flying) this.vel.y = 0;
    this.fallDist = 0;
  }

  selectSlot(i: number): void {
    const next = ((i % 9) + 9) % 9;
    const other = next !== this.inventory.selected, wait = attackCooldown(this.heldId()) - this.attackTimer;
    if (other) {
      this.deps.audio.play('select');
      this.bowCharge = 0;   // and drops a half-drawn bow or a half-eaten meal
      this.eatT = 0;
      this.eating = false;
    }
    this.inventory.selected = next;
    if (other) this.strike.changed(wait); // a new weapon has to be raised first
    this.inventory.onChange();
  }

  /** Is the held button at work on blocks? */
  get digging(): boolean { return this.strike.digging; }
  /** The game stands still: a blow that was waiting, or gathering, is forgotten. */
  rest(): void { this.strike.drop(); this.heldBlow.drop(); }

  /** Swing strength 0..1 — how recharged the next attack is. */
  attackCharge(): number {
    return Math.max(0, Math.min(1, this.attackTimer / attackCooldown(this.heldId())));
  }

  /** Shield fully raised and able to turn aside a blow. */
  isBlocking(): boolean {
    return this.blocking && this.blockT >= SHIELD_RAISE;
  }

  // --- status effects ---------------------------------------------------------

  /** Apply (or strengthen/extend) a status effect, vanilla-style: a stronger
   *  level replaces a weaker one; an equal level only ever extends. */
  addEffect(id: EffectId, seconds: number, amp = 0): void {
    const cur = this.effects.get(id);
    if (cur && (cur.amp > amp || (cur.amp === amp && cur.t >= seconds))) return;
    this.effects.set(id, { amp, t: seconds, total: seconds });
    if (id === 'absorption') this.absorb = Math.max(this.absorb, 4 * (amp + 1));
  }

  clearEffects(): void {
    this.effects.clear();
    this.absorb = 0;
    this.regenEffT = 0;
    this.witherEffT = 0;
    this.poisonEffT = 0;
  }

  /** Set the player alight for `seconds` (fireballs, blazes, fire, lava);
   *  Fire Resistance, water and creative mode keep the flames off. `by`
   *  ("a Blaze") names the attacker if the flames finish the job. */
  setOnFire(seconds: number, by: string | Msg = ''): void {
    if (this.mode !== 'survival' || this.dead || this.effects.has('fire_resistance')) return;
    if (this.fireT <= 0 || by) this.fireBy = by;
    this.fireT = Math.max(this.fireT, seconds);
  }

  /** Active effects, longest-lived first, for the HUD. */
  effectList(): { id: EffectId; amp: number; t: number; total: number }[] {
    return [...this.effects].map(([id, e]) => ({ id, ...e })).sort((a, b) => b.t - a.t);
  }

  /** After-effects of finishing a food item. */
  private applyFoodEffects(id: number): void {
    if (id === I.GOLDEN_APPLE) {
      this.addEffect('regeneration', 5, 1);
      this.addEffect('absorption', 120, 0);
    } else if (id === I.ENCHANTED_GOLDEN_APPLE) {
      this.addEffect('regeneration', 20, 1);
      this.addEffect('absorption', 120, 3);
      this.addEffect('resistance', 300, 0);
      this.addEffect('fire_resistance', 300, 0);
    } else if (id === I.ROTTEN_FLESH && Math.random() < 0.8) {
      this.addEffect('hunger', 30, 0);
    } else if (id === I.CHICKEN && Math.random() < 0.3) {
      this.addEffect('hunger', 30, 0);
    } else if (id === I.MILK_BUCKET) {
      this.clearEffects();
    } else if (isPotion(id)) {
      const fx = POTION_EFFECTS[id];
      if (fx?.heal) this.hp = Math.min(20, this.hp + fx.heal);
      if (fx?.id) this.addEffect(fx.id, fx.t ?? 60, fx.amp ?? 0);
      effects.play('rising', this.pos.x, this.pos.y + 0.3, this.pos.z, { color: POTION_COLOR[id], follow: this.pos });
      this.deps.onAdvance?.('potion');
    } else if (id === I.EXPERIENCE_BOTTLE) {
      this.addXp(3 + Math.floor(Math.random() * 9));
    } else if (id === I.PUMPKIN_PIE || id === I.COOKIE || id === I.MUSHROOM_STEW || id === I.BERRY_PIE || id === I.MOONCAKE) {
      this.deps.onAdvance?.('baker');
    }
    for (const [fx, t, amp] of wideFoodEffects(id)) this.addEffect(fx, t, amp);
  }

  // --- experience --------------------------------------------------------------

  /** Gain experience points; returns true if a level was reached. */
  addXp(points: number): boolean {
    if (points <= 0) return false;
    let p = this.xpProgress * xpForLevel(this.xpLevel) + points;
    let leveled = false;
    while (p >= xpForLevel(this.xpLevel)) {
      p -= xpForLevel(this.xpLevel);
      this.xpLevel++;
      leveled = true;
    }
    this.xpProgress = p / xpForLevel(this.xpLevel);
    if (leveled) {
      this.deps.audio.play(this.xpLevel % 5 === 0 ? 'advancement' : 'level', 0.7);
      if (this.xpLevel >= 10) this.deps.onAdvance?.('xp_10');
    }
    return leveled;
  }

  /** Spend whole levels (enchanting, anvil); false if the player lacks them. Creative is free. */
  spendLevels(n: number): boolean {
    if (this.mode === 'creative') return true;
    if (this.xpLevel < n) return false;
    this.xpLevel -= n;
    return true;
  }

  /** Points dropped on death (vanilla: 7 per level, capped at 100). */
  deathXp(): number {
    return Math.min(100, this.xpLevel * 7);
  }

  // --- item tossing + pick block ---------------------------------------------

  /** Q: toss one of the held item (or the whole stack) in the look direction. */
  dropSelected(all: boolean): void {
    if (this.dead) return;
    const inv = this.inventory;
    const s = inv.slots[inv.selected];
    if (!s) return;
    const n = all ? s.count : 1;
    const d = this.lookDir();
    const ey = this.pos.y + this.eyeHeight() - 0.3;
    const e = this.deps.entities.spawnDrop(
      this.pos.x + d.x * 0.3, ey, this.pos.z + d.z * 0.3, s.id, n, s.dur, s.mob, s.ench,
    );
    // thrown clear of the player, with a pickup delay so it isn't slurped straight back
    e.vel = { x: d.x * 7.5, y: d.y * 7.5 * e.up + 2.2, z: d.z * 7.5 };
    e.age = -1.4;
    s.count -= n;
    if (s.count <= 0) inv.slots[inv.selected] = null;
    this.deps.renderer.triggerSwing();
    this.deps.audio.play('whoosh');
    inv.onChange();
  }

  /** Middle click: select the targeted block's item in the hotbar. Creative
   *  conjures a stack; survival pulls it out of the backpack if it's there. */
  pickBlock(): void {
    if (this.dead) return;
    // touch picks what is under the finger (cast now: the target is last frame's)
    let t = this.target;
    if (this.deps.input.aimNDC) {
      const d = this.aimDir();
      t = this.deps.world.raycast(this.pos.x, this.pos.y + this.eyeHeight(), this.pos.z, d.x, d.y, d.z, this.reach());
    }
    if (!t) return;
    const id = pickItemFor(t.id);
    if (!id) return;
    const inv = this.inventory;
    for (let i = 0; i < 9; i++) {
      if (inv.slots[i]?.id === id) { this.selectSlot(i); return; }
    }
    // hotbar destination: the selected slot if free, else the first free one,
    // else swap out whatever is selected
    let dst = inv.selected;
    if (inv.slots[dst]) {
      for (let i = 0; i < 9; i++) if (!inv.slots[i]) { dst = i; break; }
    }
    if (this.mode === 'creative') {
      if (inv.slots[dst]) {
        // keep the displaced stack by moving it into the backpack when there's room
        const free = inv.slots.findIndex((sl, i) => i >= 9 && !sl);
        if (free >= 0) inv.slots[free] = inv.slots[dst];
      }
      inv.slots[dst] = { id, count: def(id).stack };
    } else {
      const src = inv.slots.findIndex((sl, i) => i >= 9 && sl?.id === id);
      if (src < 0) return;
      const tmp = inv.slots[dst];
      inv.slots[dst] = inv.slots[src];
      inv.slots[src] = tmp;
    }
    this.selectSlot(dst);
    inv.onChange();
  }

  // -------------------------------------------------------------------------

  update(dt: number): void {
    const { input, world } = this.deps;
    const uiOpen = this.deps.isUIOpen() || this.dead;

    // mouse look (pointer-lock on desktop, touch-drag on mobile)
    if (input.active && !uiOpen) {
      const [dx, dy] = input.consumeMouse();
      // (through a spyglass the same hand movement turns the view less)
      const sens = mouseLookSens() * (this.scoping ? Math.max(0.15, Math.min(1, this.deps.renderer.camera.fov / 70)) : 1);
      // (on a ceiling the picture is turned over, and the hand goes with the picture)
      if (!this.rules?.turn?.(dx, dy)) {
        this.yaw -= dx * sens * this.up;
        this.pitch -= dy * sens * this.up;
      }
      const lim = Math.PI / 2 - 0.001;
      this.pitch = Math.max(-lim, Math.min(lim, this.pitch));
    } else {
      input.consumeMouse();
    }

    this.attackTimer += dt;
    this.strike.update(dt, input.leftDown && !this.heldBlow.busy, input.active && !uiOpen && !this.blocking && !this.scoping && !this.eating && this.bowCharge <= 0, !!this.breaking);
    this.clock += dt;
    this.placeCooldown = Math.max(0, this.placeCooldown - dt);
    this.hurtCooldown = Math.max(0, this.hurtCooldown - dt);
    this.shieldKnockT = Math.max(0, this.shieldKnockT - dt);

    // held-use items: raise a shield / peer through a spyglass while right is held
    const useHeld = !uiOpen && input.active && input.rightDown && !this.riding;
    const heldNow = this.heldId();
    this.blocking = useHeld && heldNow === I.SHIELD;
    this.blockT = this.blocking ? this.blockT + dt : 0;
    this.scoping = useHeld && heldNow === I.SPYGLASS;

    this.shakeT = Math.max(0, this.shakeT - dt);
    this.eyeNow = damp(this.eyeNow, this.riding ? this.seatEye() : this.size * (this.sneaking ? EYE_SNEAK : EYE_HEIGHT), 18, dt);
    // the land here isn't loaded yet (a fast glide on a slow phone): hang on
    // for it rather than fall through a world that isn't there
    if (!world.getChunk(Math.floor(this.pos.x / 16), Math.floor(this.pos.z / 16))?.ready && !this.dead) {
      input.takeRightClick();
      this.target = null;
      this.cancelBreaking();
      return;
    }

    // riding a horse: the horse is driven instead of the player's own body
    if (this.riding) { this.heldBlow.drop(); if (input.takeRightClick() && !uiOpen && input.active) this.toRule(null); this.updateRiding(dt); return; }
    this.freeBody();

    // movement intent
    let fwd = 0, strafe = 0;
    let space = false;
    this.sneaking = false;
    if (!uiOpen && input.active) {
      if (input.held('forward')) fwd += 1;
      if (input.held('back')) fwd -= 1;
      if (input.held('left')) strafe -= 1;
      if (input.held('right')) strafe += 1;
      // the touch stick is analog: a part push walks slower, like Bedrock (it
      // also presses the '@' direction keys, which riding and sprint read)
      const ax = input.moveAxis;
      if (ax) { fwd = ax.y; strafe = ax.x; }
      strafe *= this.up;
      space = input.held('jump');
      this.sneaking = this.sneakKeyDown() && !this.flying;
    }

    // sprint upkeep (a raised shield or spyglass slows you to a shuffle)
    if (this.sprinting) {
      const canSprint = fwd > 0 && !this.sneaking && !this.blocking && !this.scoping &&
        (this.mode === 'creative' || this.hunger > 6);
      if (!canSprint) this.sprinting = false;
    }
    // sprint: double-tap forward (main.ts), the sprint key if one is bound,
    // or the touch stick's full push. It is unbound by default: vanilla's Ctrl
    // would make Ctrl+W, which closes the browser tab and can't be blocked
    if (input.held('sprint') && fwd > 0 && !this.sneaking &&
      !this.blocking && !this.scoping && (this.mode === 'creative' || this.hunger > 6)) {
      this.sprinting = true;
    }

    const wasInWater = inWater(world, this.pos, this.box);
    const wasInLava = !wasInWater && inLava(world, this.pos, this.box);
    this.swimming = wasInWater;
    // vanilla fluid pushing: currents carry you downstream (and down a
    // waterfall); lava pushes too, but barely
    let pushX = 0, pushY = 0, pushZ = 0;
    if (!this.flying && (wasInWater || wasInLava)) {
      const fluid = wasInWater ? B.WATER : B.LAVA;
      if (fluidPush(world, fluid, this.pos, this.box, FLOW)) {
        const k = wasInWater ? WATER_PUSH : this.deps.world.dimension === 'nether' ? WATER_PUSH * 0.5 : WATER_PUSH * 0.17;
        pushX = FLOW.x * k; pushY = FLOW.y * k; pushZ = FLOW.z * k;
      }
    }
    // ladder check: scan the body column for a ladder block
    this.onLadder = false;
    if (!this.flying) {
      const hw = this.box.w / 2;
      for (let by = Math.floor(this.pos.y); by <= Math.floor(this.pos.y + this.box.h); by++) {
        for (let bz = Math.floor(this.pos.z - hw); bz <= Math.floor(this.pos.z + hw); bz++) {
          for (let bx = Math.floor(this.pos.x - hw); bx <= Math.floor(this.pos.x + hw); bx++) {
            const cid = world.getBlock(bx, by, bz);
            if (CLIMBABLE.has(cid) || (TRAPDOOR_IDS.has(cid) && world.isTrapdoorOpen(bx, by, bz) &&
              world.getBlock(bx, by - 1, bz) === B.LADDER)) { this.onLadder = true; break; }
          }
          if (this.onLadder) break;
        }
        if (this.onLadder) break;
      }
      // a grown spider at your side takes you up any wall you push against
      if (!this.onLadder && this.wallT > 0 && fwd > 0 && !this.sneaking && !this.rules && (space || !this.onGround) &&
        this.deps.entities.pets.along('spider', SKILL_LEVEL)) this.onLadder = this.climbing = space || this.climbing;
      else this.climbing = false;
    }
    this.wallT = Math.max(0, this.wallT - dt);

    // wish velocity in world space
    const seen = this.rules?.steer?.(fwd, strafe); // (seen from the side or above: the keys follow the screen)
    if (seen) { fwd = seen.fwd; strafe = seen.strafe; this.sprinting = !this.sneaking && Math.hypot(fwd, strafe) > 0.7; }
    const head = seen ? seen.yaw : this.yaw;
    const sin = Math.sin(head), cos = Math.cos(head);
    let wx = (-sin * fwd + cos * strafe);
    let wz = (-cos * fwd - sin * strafe);
    const len = Math.hypot(wx, wz);
    if (len > 1) { wx /= len; wz /= len; }
    this.wish.x = wx; this.wish.z = wz;

    let speed: number;
    if (this.flying) speed = this.sprinting ? FLY_SPEED * 2 : FLY_SPEED;
    else if (this.sneaking) speed = SNEAK_SPEED;
    else if (this.sprinting) speed = SPRINT_SPEED;
    else speed = WALK_SPEED;
    if (!this.flying) speed *= this.gait.speed;
    if (wasInWater && !this.flying) speed *= 0.5;
    const towed = wasInLava && !this.rules && this.deps.entities.pets.whale.tows();
    if (wasInLava && !this.flying && !towed) speed *= 0.3;
    if ((this.blocking || this.scoping) && !this.flying) speed *= 0.3;
    const swift = this.effects.get('speed');
    if (swift && !this.flying) speed *= 1 + 0.2 * (swift.amp + 1);
    const slow = this.effects.get('slowness');
    if (slow && !this.flying) speed *= Math.max(0.3, 1 - 0.15 * (slow.amp + 1));

    const underFeet = world.getBlock(Math.floor(this.pos.x), this.below(0.1), Math.floor(this.pos.z));
    // ice: barely any grip, so you glide on and skid to a stop
    const onIce = this.onGround && !this.flying && (underFeet === B.ICE || underFeet === B.PACKED_ICE);
    if (onIce && this.sprinting) speed *= 1.3;
    if (this.portalTimer > 0 && !this.flying) { speed *= 0.12; const v = Math.hypot(this.vel.x, this.vel.z); if (v > 0.6) { this.vel.x *= 0.6 / v; this.vel.z *= 0.6 / v; } } // (a gate takes hold of you: walking in is going in)

    // glider: a fresh jump press mid-fall deploys it; landing or water folds it
    const spaceEdge = space && !this.prevSpace;
    this.prevSpace = space;
    if (!this.gliding && spaceEdge && this.canGlide() && !this.onGround && !wasInWater && !wasInLava && !this.onLadder && !this.flying && this.vel.y < -1) {
      this.gliding = true;
      this.glideWearT = 0;
      this.deps.audio.play('whoosh');
      this.deps.onAdvance?.('glide');
    }
    if (this.gliding && (this.onGround || wasInWater || wasInLava || this.flying || this.onLadder || !this.canGlide())) {
      this.gliding = false;
      this.rocketT = 0;
    }
    if (underFeet === B.SOUL_SAND && !this.flying) {
      speed *= 0.4;
    }
    // magma block scorches the feet (unless sneaking) — lighter than lava, and
    // shares the lava burn cooldown so you can't be double-burned
    if (underFeet === B.MAGMA && this.onGround && !this.flying && !this.sneaking &&
        this.mode === 'survival' && this.lavaT <= 0) {
      this.lavaT = 0.5;
      this.damage(1, undefined, 'Burned by a magma block');
      this.deps.entities.spawnBlockParticles(
        Math.floor(this.pos.x), Math.floor(this.pos.y), Math.floor(this.pos.z), B.MAGMA, 2);
    }

    // snappy acceleration with slight air control; a sprint-jumper keeps most of
    // the take-off boost through the air (that's what makes sprint-jumping fast)
    const accelK = this.flying ? 9 : this.onGround ? (onIce ? (underFeet === B.PACKED_ICE ? 0.8 : 1.3) : 16)
      : wasInWater ? 7 : wasInLava ? 4 : this.sprinting ? 1.8 : 4.2;
    const blend = this.driven ? 0 : share60(accelK, dt);
    if (this.driven) { const far = Math.hypot(this.vel.x, this.vel.z) * dt; if (far > this.drivenFar) { this.vel.x *= this.drivenFar / far; this.vel.z *= this.drivenFar / far; } }
    this.driven = false;
    if (!this.gliding) {
      this.vel.x += (wx * speed + pushX - this.vel.x) * blend;
      this.vel.z += (wz * speed + pushZ - this.vel.z) * blend;
    }

    // vertical
    let half = 0;
    if (this.gliding) {
      this.glidePhysics(dt);
      this.fallDist = 0;
    } else if (this.flying) {
      const upWish = (space ? FLY_VERT : 0) + (this.deps.input.held('sneak') ? -FLY_VERT : 0);
      this.vel.y += (upWish - this.vel.y) * share60(10, dt);
      this.fallDist = 0;
    } else if (wasInWater) {
      const targetVy = (space ? 3.9 : -2.2) + pushY;
      this.vel.y += (targetVy - this.vel.y) * share60(5, dt);
      this.fallDist = 0;
    } else if (wasInLava) {
      // lava is thick: you sink slowly and paddle up slowly
      const targetVy = towed ? (space ? 4 : world.getBlock(Math.floor(this.pos.x), Math.floor(this.pos.y + 0.9), Math.floor(this.pos.z)) === B.LAVA ? 2.5 : 0) : space ? 2.2 : -1.3;
      this.vel.y += (targetVy - this.vel.y) * share60(3, dt);
      this.fallDist = 0;
    } else if (this.onLadder) {
      // ladder: hold to climb up, sneak to descend, otherwise slow slide
      let targetVy: number;
      if (space) targetVy = LADDER_SPEED;
      else if (this.deps.input.held('sneak')) targetVy = -LADDER_SPEED * 0.6;
      else targetVy = Math.min(this.vel.y, -0.6); // gentle cling
      this.vel.y += (targetVy - this.vel.y) * share60(10, dt);
      this.fallDist = 0;
      // no fall damage while on a ladder
    } else {
      this.vel.y -= GRAVITY * this.gait.weight * dt;
      if (this.vel.y < -this.gait.fall) this.vel.y = -this.gait.fall;
      // a ray that is along with you spreads itself over a long fall
      if (this.fallDist > 3 && this.vel.y < -SINK + 0.1 && !this.sneaking && !this.rules && this.deps.entities.pets.ray.sinks()) {
        const v = this.vel.y + GRAVITY * this.gait.weight * dt; // (it carries your weight)
        this.vel.y = v + (-SINK - v) * share60(6, dt);
        if (v > -SINK - 2) this.fallDist = 3.01;
      }
      // the way covered is that of the mean speed, so a jump is just as high
      // at 20 frames a second as at 144 (at 15 it no longer cleared a block)
      half = GRAVITY * this.gait.weight * dt / 2;
      this.sinceG = this.onGround ? 0 : this.sinceG + dt;
      if (space && (this.onGround || (this.sinceG < this.late && this.vel.y <= 0))) {
        this.sinceG = 9;
        const leap = this.effects.get('jump_boost');
        this.vel.y = leap ? Math.sqrt(2 * GRAVITY * (1.25 + 0.55 * (leap.amp + 1))) : JUMP_VELOCITY;
        this.vel.y *= this.gait.jump;
        this.vel.y -= GRAVITY * this.gait.weight * dt;
        this.deps.audio.play('jump');
        this.onGround = false;
        this.addExhaustion(this.sprinting ? 0.2 : 0.05);
        // sprint-jump: a forward shove along the facing direction (vanilla +0.2 b/tick)
        if (this.sprinting) {
          this.vel.x += -Math.sin(this.yaw) * 2.2 * this.gait.speed;
          this.vel.z += -Math.cos(this.yaw) * 2.2 * this.gait.speed;
        }
      }
    }

    // integrate with collision
    const wasOnGround = this.onGround;
    const glideSpeed = this.gliding ? Math.hypot(this.vel.x, this.vel.z) : 0;
    const preVy = this.vel.y; // impact speed for a splash (collision zeroes it)
    const y0 = this.pos.y;
    this.vel.y += half;
    if (wasOnGround && !this.flying) this.vel.y = settled(this.vel.y, dt);
    const res = (this.up > 0 ? moveEntity : moveMirrored)(world, this.pos, this.vel, dt, this.box, this.sneaking, wasOnGround);
    if (!res.hitY) this.vel.y -= half;
    if (!res.onGround && !this.rules && (this.deps.entities.pets.carp.bears(y0) || this.deps.entities.pets.block.bears(y0))) res.onGround = true; // (on water, or on what goes before you over a gap)
    const rose = (this.pos.y - y0) * this.up;
    if (wasOnGround && res.onGround && rose > 0.05 && rose < 1.1) this.view.step += rose; // up a slab or a stair, or lifted by what fell at your feet
    if (!wasOnGround && res.onGround && !wasInWater && !this.flying) this.view.land = Math.max(this.view.land, -preVy);
    // flying into a wall on a glider hurts (vanilla "kinetic energy")
    if (this.gliding && (res.hitX || res.hitZ) && glideSpeed > 9 && this.mode === 'survival') {
      this.damage(Math.max(1, Math.floor((glideSpeed - 9) * 0.6)), undefined, 'Experienced kinetic energy');
    }
    const inWaterNow = inWater(world, this.pos, this.box);
    // touching water cancels accumulated fall distance (no fall damage into water)
    if (inWaterNow) this.fallDist = 0;
    this.updateWaterFx(dt, inWaterNow, preVy);
    // climb out of water: swimming into a 1-block ledge hops you up onto it (so you
    // don't get stuck bobbing), and holding jump against any wall pushes upward.
    if ((wasInWater || wasInLava) && (res.hitX || res.hitZ)) {
      if (this.canStepUp(world, wx, wz)) this.vel.y = Math.max(this.vel.y, JUMP_VELOCITY * this.gait.jump);
      else if (space) this.vel.y = Math.max(this.vel.y, 5.0);
    }
    this.onGround = res.onGround;
    if (res.hitX || res.hitZ) this.wallT = 0.12;
    this.press.x = res.hitX ? wx : 0; this.press.z = res.hitZ ? wz : 0;

    // auto-jump on touch: hop a 1-block step while walking into it, so phone
    // players don't have to tap jump for every ledge (matches Minecraft mobile)
    if (input.touchActive && getControls().autoJump && this.onGround && !this.flying && !this.sneaking &&
        (res.hitX || res.hitZ) && (wx !== 0 || wz !== 0) && this.canStepUp(world, wx, wz)) {
      this.vel.y = JUMP_VELOCITY * this.gait.jump;
      this.onGround = false;
    }

    // fall damage + landing dust on hard impacts
    if (!this.flying && !wasInWater && !inWaterNow && !wasInLava) {
      if (rose < 0) this.fallDist = this.gait.fall < 10 ? 0 : this.fallDist - rose; // (what floats down lands softly)
      if (this.onGround && this.fallDist > 0) {
        if (this.fallDist > 2.5) {
          const below = world.getBlock(Math.floor(this.pos.x), this.below(0.5), Math.floor(this.pos.z));
          if (below !== B.AIR && hasDef(below)) {
            this.deps.entities.spawnBlockParticles(
              Math.floor(this.pos.x), Math.floor(this.pos.y), Math.floor(this.pos.z), below, 6);
            this.deps.audio.land(def(below).sound, below, this.fallDist);
          }
        }
        const leap = this.effects.get('jump_boost');
        let dmg = Math.floor(this.fallDist - 3 - (leap ? leap.amp + 1 : 0));
        if (this.rules?.soft) dmg = 0; // (in a rift you fall for the fun of it: its own rules say what hurts)
        // a hay bale breaks the fall (80% less damage, like vanilla)
        const landedOn = world.getBlock(Math.floor(this.pos.x), this.below(0.5), Math.floor(this.pos.z));
        if (landedOn === B.HAY_BALE) dmg = Math.floor(dmg * 0.2);
        const feather = enchLevel(this.inventory.armor[ARMOR_FEET], 'feather_falling');
        if (feather > 0 && dmg > 0) dmg = Math.floor(dmg * (1 - 0.12 * feather));
        if (this.gear) dmg = this.gear.landed(this.fallDist, Math.max(0, dmg));
        if (dmg > 0 && this.mode === 'survival') {
          this.damage(dmg, undefined, 'Fell from a high place');
          this.addExhaustion(0.3);
        }
        this.fallDist = 0;
      } else if (this.onGround) this.fallDist = 0; // (a soft fall ends where it lands)
    } else {
      this.fallDist = 0;
    }

    // footsteps
    if (this.onGround && !this.flying) {
      this.stepDist += Math.hypot(this.vel.x, this.vel.z) * dt;
      if (this.stepDist > 2.1) {
        this.stepDist = 0;
        const below = world.getBlock(Math.floor(this.pos.x), this.below(0.5), Math.floor(this.pos.z));
        if (below !== B.AIR && hasDef(below)) this.deps.audio.step(def(below).sound, below, this.sprinting ? 'sprint' : this.sneaking ? 'sneak' : 'walk');
      }
      // vanilla: walking is free, sprinting costs 0.1 exhaustion per metre
      if (this.sprinting) this.addExhaustion(Math.hypot(this.vel.x, this.vel.z) * dt * 0.1);
    } else if (inWaterNow && !this.flying) {
      this.addExhaustion(Math.hypot(this.vel.x, this.vel.z) * dt * 0.01); // swimming
    }

    // cactus contact damage
    this.cactusT -= dt;
    if (this.mode === 'survival' && this.cactusT <= 0) {
      const hw = this.box.w / 2 + 0.08;
      const x0 = Math.floor(this.pos.x - hw), x1 = Math.floor(this.pos.x + hw);
      const y0 = Math.floor(this.pos.y - 0.08), y1 = Math.floor(this.pos.y + this.box.h);
      const z0 = Math.floor(this.pos.z - hw), z1 = Math.floor(this.pos.z + hw);
      outer:
      for (let by = y0; by <= y1; by++) {
        for (let bz = z0; bz <= z1; bz++) {
          for (let bx = x0; bx <= x1; bx++) {
            if (world.getBlock(bx, by, bz) === B.CACTUS) {
              this.cactusT = 0.8;
              this.damage(1, undefined, 'Pricked to death by a cactus');
              break outer;
            }
          }
        }
      }
    }

    // lava contact: heavy damage over time + fire particles
    this.lavaT -= dt;
    if (this.mode === 'survival' && this.lavaT <= 0) {
      const hw = this.box.w / 2;
      const x0 = Math.floor(this.pos.x - hw), x1 = Math.floor(this.pos.x + hw);
      const y0 = Math.floor(this.pos.y), y1 = Math.floor(this.pos.y + this.box.h);
      const z0 = Math.floor(this.pos.z - hw), z1 = Math.floor(this.pos.z + hw);
      let inLava = false, inFire = false;
      for (let by = y0; by <= y1 && !inLava; by++) {
        for (let bz = z0; bz <= z1 && !inLava; bz++) {
          for (let bx = x0; bx <= x1 && !inLava; bx++) {
            const id = world.getBlock(bx, by, bz);
            if (id === B.LAVA) inLava = true;
            else if (id === B.FIRE) inFire = true;
          }
        }
      }
      if (inFire && !inLava) {
        this.lavaT = 0.5;
        this.setOnFire(8);
        this.damage(1, undefined, 'Went up in flames');
      }
      if (inLava && (this.lavaCover?.() || this.deps.entities.pets.whale.covers())) {
        this.lavaT = 0.5;
      } else if (inLava) {
        this.lavaT = 0.5;
        this.setOnFire(15);
        this.damage(3, undefined, 'Tried to swim in lava');
        // rising embers around the player
        const px = this.pos.x, py = this.pos.y + 0.5, pz = this.pos.z;
        for (let i = 0; i < 4; i++) {
          this.deps.entities.spawnBlockParticles(
            Math.floor(px), Math.floor(py), Math.floor(pz), B.LAVA, 1,
          );
        }
      }
    }

    // on fire: a point of damage a second until it burns out or water douses it
    if (inWaterNow || this.mode === 'creative') this.fireT = 0;
    if (this.fireT > 0) {
      this.fireT = Math.max(0, this.fireT - dt);
      this.burnTickT += dt;
      if (this.burnTickT >= 1) {
        this.burnTickT = 0;
        if (!this.effects.has('fire_resistance')) {
          this.damage(1, undefined, this.fireBy ? m('Burnt to a crisp whilst fighting {who}', { who: this.fireBy }) : 'Burned to death');
        }
      }
    } else {
      this.burnTickT = 0;
    }

    // portal detection
    let inPortal = false;
    let scanned = false;
    if (this.portalCooldown > 0) {
      this.portalCooldown -= dt;
    } else {
      scanned = true;
      const hw = this.box.w / 2;
      const x0 = Math.floor(this.pos.x - hw), x1 = Math.floor(this.pos.x + hw);
      const y0 = Math.floor(this.pos.y), y1 = Math.floor(this.pos.y + this.box.h);
      const z0 = Math.floor(this.pos.z - hw), z1 = Math.floor(this.pos.z + hw);
      for (let by = y0; by <= y1 && !inPortal; by++) {
        for (let bz = z0; bz <= z1 && !inPortal; bz++) {
          for (let bx = x0; bx <= x1 && !inPortal; bx++) {
            if (world.getBlock(bx, by, bz) === B.PORTAL) inPortal = true;
          }
        }
      }
    }

    // having just arrived inside a portal, you must step out before it can
    // take you back (vanilla); until then standing in it does nothing
    if (inPortal && this.portalExitPending) inPortal = false;
    else if (!inPortal && scanned) this.portalExitPending = false;
    if (inPortal) {
      this.portalTimer += dt;
      if (this.portalTimer >= (this.mode === 'creative' ? PORTAL_TIME_CREATIVE : PORTAL_TIME_SURVIVAL)) {
        this.portalTimer = 0;
        this.portalCooldown = 4.0;
        if (this.deps.onTeleport) this.deps.onTeleport();
      }
    } else {
      this.portalTimer = Math.max(0, this.portalTimer - dt * 2.0);
    }

    // void rescue: respawn-style safety net if the player escapes the world floor
    if (this.pos.y < -16 && world.dimension !== RIFT) {
      if (this.mode === 'survival') this.damage(4, undefined, 'Fell out of the world');
      this.pos.y = 130;
      this.vel.y = 0;
      this.fallDist = -200; // set down gently
    }

    // interaction
    if (!uiOpen && input.active) {
      this.updateTarget();
      if (this.heldBlow.update(this, this.deps.entities, world, this.deps.input.leftDown && this.deps.input.active, this.target, dt)) this.cancelBreaking(); else this.updateBreaking(dt);
      this.updateRightClick(dt);
      // releasing a drawn bow fires
      if (this.bowCharge > 0 && !(this.heldId() && def(this.heldId()).bow)) this.bowCharge = 0; // dropped mid-draw
      if (!input.rightDown && this.bowCharge > 0) {
        this.fireBow();
        this.bowCharge = 0;
      }
    } else {
      this.target = null;
      this.heldBlow.drop();
      this.cancelBreaking();
      this.eatT = 0;
      this.bowCharge = 0;
    }
    this.deps.renderer.setOutline(this.target && !(this.target.id >= UNSEEN[0] && this.target.id <= UNSEEN[1]) ? { x: this.target.x, y: this.target.y, z: this.target.z } : null);
  }

  /** In the saddle you duck under what the mount fits below but you don't. */
  private seatEye(): number {
    const world = this.deps.world, { pos, vel } = this;
    let eye = this.riding?.pet && this.riding.pet.sp !== 'fluffling' && this.riding.pet.sp !== 'blocklet' ? 1 : EYE_HEIGHT; // (lying low on a ray)
    for (const t of [0, 0.15]) { // here, and where you are about to be
      const x = Math.floor(pos.x + vel.x * t), z = Math.floor(pos.z + vel.z * t);
      for (let y = Math.floor(pos.y + 1); y <= Math.floor(pos.y + EYE_HEIGHT + 0.2); y++) {
        const id = world.getBlock(x, y, z);
        if (isSolid(id) && !FLOATING.has(id)) { eye = Math.min(eye, y - pos.y - 0.2); break; } // (a boat slides past lotus pads)
      }
    }
    return Math.max(0.35, eye);
  }

  /** A door shut on you, a block was pushed or grew into you, a mount left you
   *  under a beam: step to the nearest free place, the view glides along. */
  private freeBody(): void {
    const world = this.deps.world;
    if (!overlapsAny(world, this.pos, this.box)) return;
    const to = wayOut(world, this.pos, this.box);
    if (!to) return;
    if (Math.abs(to.x - this.pos.x) + Math.abs(to.y - this.pos.y) + Math.abs(to.z - this.pos.z) > 0.15) this.view.glide = true;
    this.pos = to;
  }

  /** Wearing a glider with some life left in it? */
  private canGlide(): boolean {
    if (this.rules) return false;
    if (this.deps.entities.pets.ray.glides()) return true;
    const s = this.inventory.armor[ARMOR_CHEST];
    return !!s && s.id === I.GLIDER && (s.dur ?? def(I.GLIDER).durability ?? 1) > 1;
  }

  /** Elytra-style flight, stepped in vanilla's per-tick units: looking down
   *  trades height for speed, looking up trades speed back for height, and a
   *  firework rocket shoves you along the view. */
  private glidePhysics(dt: number): void {
    const k = dt * 20; // ticks this frame
    const d = this.lookDir();
    const mcPitch = -this.pitch; // Minecraft pitch: positive looks down
    const cosP = Math.cos(mcPitch), sq = cosP * cosP;
    let vx = this.vel.x / 20, vy = this.vel.y / 20, vz = this.vel.z / 20;
    const hLook = Math.hypot(d.x, d.z);
    const hSpeed = Math.hypot(vx, vz);
    vy += (-0.08 + sq * 0.06) * k;
    if (vy < 0 && hLook > 0) {
      const lift = vy * -0.1 * sq * k;
      vy += lift; vx += (d.x / hLook) * lift; vz += (d.z / hLook) * lift;
    }
    if (mcPitch < 0 && hLook > 0) {
      const climb = hSpeed * -Math.sin(mcPitch) * 0.04 * k;
      vy += climb * 3.2; vx -= (d.x / hLook) * climb; vz -= (d.z / hLook) * climb;
    }
    if (hLook > 0) {
      vx += ((d.x / hLook) * hSpeed - vx) * 0.1 * k;
      vz += ((d.z / hLook) * hSpeed - vz) * 0.1 * k;
    }
    const dh = Math.pow(0.99, k), dv = Math.pow(0.98, k);
    vx *= dh; vz *= dh; vy *= dv;
    if (this.rocketT > 0) {
      this.rocketT -= dt;
      const kk = Math.min(1, k);
      vx += (d.x * 0.1 + (d.x * 1.5 - vx) * 0.5) * kk;
      vy += (d.y * 0.1 + (d.y * 1.5 - vy) * 0.5) * kk;
      vz += (d.z * 0.1 + (d.z * 1.5 - vz) * 0.5) * kk;
      if (Math.random() < 0.5) this.deps.entities.spawnTorchFlame(this.pos.x, this.pos.y + 0.2, this.pos.z);
    }
    this.vel.x = vx * 20; this.vel.y = vy * 20; this.vel.z = vz * 20;
    // the canvas wears a point per second aloft
    this.glideWearT += dt;
    if (this.glideWearT >= 1 && this.mode === 'survival') {
      this.glideWearT = 0;
      const s = this.inventory.armor[ARMOR_CHEST];
      if (s?.id === I.GLIDER && !this.deps.entities.pets.ray.glides() && !(Math.random() < this.unbreakingSkip(s))) {
        s.dur = (s.dur ?? def(s.id).durability ?? 1) - 1;
        if (s.dur <= 1) { this.deps.toast('Your Glider is worn out - mend it at an anvil'); this.deps.audio.play('lowdur'); }
        this.inventory.onChange();
      }
    }
  }

  /** Chance a use doesn't wear the item, from Unbreaking (vanilla: 1/(lvl+1) of uses cost). */
  private unbreakingSkip(s: SlotData | null): number {
    const lvl = enchLevel(s, 'unbreaking');
    return lvl > 0 ? 1 - 1 / (lvl + 1) : 0;
  }

  /** Sneak intent: the held sneak key, or — with Sneak: Toggle — the latch a
   *  press flips (the touch button always acts as hold). Flight descent,
   *  ladders and dismounting read the held key directly. */
  private sneakKeyDown(): boolean {
    const i = this.deps.input;
    if (keySettings().sneakToggle) return this.sneakLatched || i.keys.has('@sneak');
    return i.held('sneak');
  }

  /** Sneak key pressed (from main): flips the latch in toggle mode. */
  onSneakPressed(): void {
    if (!keySettings().sneakToggle || this.flying || this.riding) return;
    this.sneakLatched = !this.sneakLatched;
  }

  /** Is there a single-block ledge in the wish direction we can hop onto? */
  private canStepUp(world: World, wx: number, wz: number): boolean {
    return this.up > 0 ? canHopUp(world, this.pos, this.box, wx, wz, 1.25) : hopMirrored(world, this.pos, this.box, wx, wz, 1.25);
  }

  // --- horse riding ----------------------------------------------------------

  /** Begin riding a horse (called from updateRightClick on a 'mount' result). */
  mount(horse: Entity): void {
    // multiplayer: riding means simulating it; another player's mount stays theirs
    if (!this.deps.entities.claim(horse)) { this.deps.toast('Someone else is using that'); return; }
    this.riding = horse;
    this.view.glide = true;
    this.sneakLatched = false;
    this.prevSneak = true; // ignore the shift that may still be held from sneaking
    if (horse.kind === 'minecart' || horse.kind === 'boat') horse.ridden = true;
    else this.deps.entities.mountHorse(horse);
    this.deps.audio.play('mount');
  }

  isRiding(): boolean { return this.riding !== null; }

  /** Drive the ridden horse from input and seat the camera on its back. */
  private updateRiding(dt: number): void {
    const { input, entities, renderer } = this.deps;
    const horse = this.riding!;
    if (horse.kind === 'minecart') { this.updateCartRide(dt); return; }
    if (horse.kind === 'boat') { this.updateBoatRide(dt); return; }
    if (horse.dead || !entities.isMount(horse) || !horse.ridden) { this.dismount(false); return; }
    this.target = null;
    renderer.setOutline(null);
    this.cancelBreaking();
    this.bowCharge = 0;
    const uiOpen = this.deps.isUIOpen() || this.dead;

    let fwd = 0, strafe = 0, jump = false, dismount = false;
    if (!uiOpen && input.active) {
      if (input.held('forward')) fwd += 1;
      if (input.held('back')) fwd -= 1;
      if (input.held('left')) strafe -= 1;
      if (input.held('right')) strafe += 1;
      jump = input.held('jump');
      const sneak = input.held('sneak');
      dismount = sneak && !this.prevSneak; // tap shift to dismount
      this.prevSneak = sneak;
    }

    const thrown = entities.rideHorse(horse, dt, fwd, strafe, this.yaw, jump);

    // seat the player on the horse's back so the camera rides along
    this.pos.x = horse.pos.x;
    this.pos.z = horse.pos.z;
    this.pos.y = horse.pos.y + entities.mountSeat(horse);
    this.vel.x = horse.vel.x; this.vel.y = horse.vel.y; this.vel.z = horse.vel.z;
    this.onGround = horse.onGround;
    this.sprinting = false;
    this.fallDist = 0; // the horse absorbs the fall

    if (thrown) { this.dismount(true); return; }
    if (dismount && entities.pets.mayLeave(horse)) this.dismount(true);
  }

  /** Sit in a minecart: W nudges it toward where you look, a tapped shift
   *  (or an activator rail) gets you out. */
  private updateCartRide(dt: number): void {
    const { input, entities, renderer } = this.deps;
    const cart = this.riding!;
    if (cart.dead || cart.kind !== 'minecart') { this.dismount(false); return; }
    this.target = null;
    renderer.setOutline(null);
    this.cancelBreaking();
    this.bowCharge = 0;
    const uiOpen = this.deps.isUIOpen() || this.dead;
    let fwd = 0, getOut = false;
    if (!uiOpen && input.active) {
      if (input.held('forward')) fwd = 1;
      const sneak = input.held('sneak');
      getOut = sneak && !this.prevSneak;
      this.prevSneak = sneak;
    }
    entities.pushCart(cart, dt, fwd, this.yaw);
    this.pos.x = cart.pos.x;
    this.pos.z = cart.pos.z;
    this.pos.y = cart.pos.y + 0.25;
    this.vel.x = cart.vel.x; this.vel.y = cart.vel.y; this.vel.z = cart.vel.z;
    this.onGround = true;
    this.sprinting = false;
    this.fallDist = 0;
    if (cart.eject) { cart.eject = false; this.dismount(true); return; }
    if (getOut) this.dismount(true);
  }

  /** Row a boat: forward / back pull, left / right steer (your view swings
   *  round with the bow), a tapped shift lands you. The touch stick is analog. */
  private updateBoatRide(dt: number): void {
    const { input, entities, renderer } = this.deps;
    const boat = this.riding!;
    if (boat.dead) { this.dismount(false); return; }
    this.target = null;
    renderer.setOutline(null);
    this.cancelBreaking();
    this.bowCharge = 0;
    let fwd = 0, turn = 0, getOut = false;
    if (!(this.deps.isUIOpen() || this.dead) && input.active) {
      if (input.held('forward')) fwd += 1;
      if (input.held('back')) fwd -= 1;
      if (input.held('left')) turn -= 1;
      if (input.held('right')) turn += 1;
      const ax = input.moveAxis;
      if (ax) { fwd = Math.abs(ax.y) < 0.2 ? 0 : ax.y; turn = Math.abs(ax.x) < 0.2 ? 0 : ax.x; }
      const sneak = input.held('sneak');
      getOut = sneak && !this.prevSneak;
      this.prevSneak = sneak;
    }
    this.yaw += entities.rowBoat(boat, dt, fwd, turn);
    this.pos.x = boat.pos.x + Math.sin(boat.yaw) * 0.2;
    this.pos.z = boat.pos.z + Math.cos(boat.yaw) * 0.2;
    this.pos.y = boat.pos.y - 0.12;
    this.vel.x = boat.vel.x; this.vel.y = 0; this.vel.z = boat.vel.z;
    this.onGround = true;
    this.sprinting = false;
    this.fallDist = 0;
    if (getOut) this.dismount(true);
  }

  /** Set a boat on the water (or the ground) you point at. */
  private placeBoat(): boolean {
    const { world, entities } = this.deps;
    const d = this.aimDir(), ey = this.pos.y + this.eyeHeight();
    for (let t = 0.6; t <= 5; t += 0.1) {
      const x = this.pos.x + d.x * t, y = ey + d.y * t, z = this.pos.z + d.z * t;
      const id = world.getBlock(Math.floor(x), Math.floor(y), Math.floor(z));
      if (id === B.AIR || (id !== B.WATER && !isSolid(id))) continue;
      const wet = id === B.WATER;
      const top = Math.floor(y) + (wet ? 0.75 : 1.01);
      if (isSolid(world.getBlock(Math.floor(x), Math.floor(y) + 1, Math.floor(z)))) return false;
      entities.spawnBoat(x, top, z, this.yaw);
      this.placeCooldown = 0.35;
      this.deps.renderer.triggerSwing();
      if (wet) this.deps.audio.play('splash', 0.7); else this.deps.audio.dig('wood', 0.8, 1, B.PLANKS);
      if (this.mode === 'survival') this.inventory.consumeSelected();
      return true;
    }
    return false;
  }

  /** Stop riding; optionally step the player off to the side onto safe ground. */
  dismount(stepOff: boolean): void {
    const horse = this.riding;
    this.riding = null;
    this.prevSneak = false;
    if (!horse) return;
    if (stepOff) this.view.glide = true;
    this.deps.entities.dismountHorse(horse);
    if (stepOff && (horse.kind === 'minecart' || horse.kind === 'boat')) {
      const { world } = this.deps;
      const free = (x: number, y: number, z: number): boolean =>
        !isSolid(world.getBlock(x, y, z)) && !isSolid(world.getBlock(x, y + 1, z));
      const boat = horse.kind === 'boat';
      const cx = Math.floor(horse.pos.x), cy = Math.floor(horse.pos.y + 0.1), cz = Math.floor(horse.pos.z);
      const spots: [number, number, number][] = [...(boat ? SHORE : []), [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [1, 1, 0], [-1, 1, 0], [0, 1, 1], [0, 1, -1], [0, 1, 0]];
      const s = spots.find(([dx, dy, dz]) => free(cx + dx, cy + dy, cz + dz) && isSolid(world.getBlock(cx + dx, cy + dy - 1, cz + dz))) ??
        (boat ? undefined : spots.find(([dx, dy, dz]) => free(cx + dx, cy + dy, cz + dz))) ?? [0, 1, 0];
      this.pos.x = cx + s[0] + 0.5; this.pos.y = cy + s[1] + 0.01; this.pos.z = cz + s[2] + 0.5;
      this.vel = { x: 0, y: 0, z: 0 };
    } else if (stepOff) {
      // to the right, the left, ahead or behind: wherever there is room and a floor
      const { world } = this.deps;
      const c = Math.cos(this.yaw), n = Math.sin(this.yaw), h = horse.pos;
      const open = (x: number, y: number, z: number): boolean => ![-0.3, 0.3].some((a) => [-0.3, 0.3].some((b) =>
        [0.05, 1, 1.75].some((k) => isSolid(world.getBlock(Math.floor(x + a), Math.floor(y + k), Math.floor(z + b))))));
      let best: Vec3 | null = null, bestCost = Infinity;
      for (const [i, [dx, dz]] of ([[c, -n], [-c, n], [-n, -c], [n, c], [0, 0]] as [number, number][]).entries()) {
        for (const dy of [0.2, 1.05, -0.9]) {
          const x = h.x + dx, y = h.y + dy, z = h.z + dz;
          if (!open(x, y, z)) continue;
          let drop = 0;
          while (drop < 5 && !isSolid(world.getBlock(Math.floor(x), Math.floor(y - 0.3 - drop), Math.floor(z)))) drop++;
          const lava = world.getBlock(Math.floor(x), Math.floor(y - drop), Math.floor(z)) === B.LAVA;
          const cost = i + drop * 4 + (lava ? 100 : 0) + (dy === 0.2 ? 0 : 1);
          if (cost < bestCost) { bestCost = cost; best = { x, y, z }; }
        }
      }
      this.pos = best ?? { x: h.x, y: h.y + 0.2, z: h.z };
      this.vel = { x: 0, y: 0, z: 0 };
    }
  }

  isMoving(): boolean {
    return Math.hypot(this.vel.x, this.vel.z) > 0.5 && this.onGround;
  }

  underwaterEye(): boolean {
    return eyeInWater(this.deps.world, this.pos, this.eyeHeight());
  }

  /** Water feedback: an impact splash sized by fall speed when the feet break
   *  the surface, strokes + a ripple wake while wading/swimming, breath
   *  bubbles under water, and a dripping exit after a proper soak. */
  private updateWaterFx(dt: number, bodyWet: boolean, vy: number): void {
    const world = this.deps.world, audio = this.deps.audio, p = this.pos;
    const feet = isWet(world.getBlock(Math.floor(p.x), Math.floor(p.y + 0.05), Math.floor(p.z)));
    const under = this.underwaterEye();
    this.swimSoundT = Math.max(0, this.swimSoundT - dt);
    this.rippleT -= dt;
    if (feet && !this.feetWet) {
      // a hop in is a plop, a long drop a crash (running in adds a little)
      const k = Math.max(Math.min(1, Math.max(0, (-vy - 2) / 16)), Math.min(0.3, Math.hypot(this.vel.x, this.vel.z) * 0.05));
      audio.waterSplash(k);
      waterFX.splash(p.x, p.y + 0.3, p.z, k);
      this.swimSoundT = 0.5;
    }
    if (bodyWet) this.soakT += dt;
    if (this.feetWet && !feet && !this.flying && this.soakT > 0.5) {
      audio.waterExit();
      this.dripT = 1.5;
    }
    if (!feet) this.soakT = 0;
    this.feetWet = feet;

    const sp = Math.hypot(this.vel.x, this.vel.z);
    if ((feet || bodyWet) && !this.flying && sp > 0.7 && this.swimSoundT <= 0) {
      audio.swimStroke(under, bodyWet ? 1 : 0.6);
      this.swimSoundT = this.sprinting ? 0.45 : 0.62;
      if (under) waterFX.bubbles(p.x, p.y + this.eyeHeight() - 0.3, p.z, 2);
    }
    if (feet && !under && this.rippleT <= 0) {
      // wake while moving, a slow lazy ring while treading water
      waterFX.ripple(p.x, p.y + 0.5, p.z, sp > 0.4 ? 0.5 : 0.35);
      this.rippleT = sp > 0.4 ? 0.3 : 1.3;
    }
    if (under && Math.random() < dt * 0.6) waterFX.bubbles(p.x, p.y + this.eyeHeight() - 0.15, p.z, 2 + ((Math.random() * 3) | 0));
    if (this.dripT > 0) {
      this.dripT -= dt;
      if (Math.random() < dt * 16) waterFX.drips(p.x, p.y, p.z, 1.6, 1);
    }
  }

  // --- targeting / breaking --------------------------------------------------

  private updateTarget(): void {
    // touch tap-mode between touches: nothing is aimed at, so no outline
    if (this.deps.input.aimOff) { this.target = null; return; }
    const d = this.aimDir();
    const ey = this.pos.y + this.eyeHeight();
    this.target = this.deps.world.raycast(this.pos.x, ey, this.pos.z, d.x, d.y, d.z, this.reach());
  }

  private updateBreaking(dt: number): void {
    const { input, world, renderer, audio } = this.deps;
    if (!input.leftDown || !this.target || this.strike.fighting) {
      this.cancelBreaking();
      return;
    }
    const t = this.target;
    if (this.deps.landLocked?.(t.x, t.z, t.y)) { this.cancelBreaking(); return; }

    if (this.mode === 'creative') {
      // instant break; throttle only by "new target" so a held click sweeps
      if (!this.breaking || this.breaking.x !== t.x || this.breaking.y !== t.y || this.breaking.z !== t.z) {
        this.breaking = { x: t.x, y: t.y, z: t.z, progress: 0, time: 0 };
        this.breakBlock(t.x, t.y, t.z, false);
        renderer.triggerSwing();
      }
      return;
    }

    // a short beat between finished blocks, like vanilla's 5-tick dig delay
    if (this.breakDelay > 0) {
      this.breakDelay -= dt;
      return;
    }
    let total = breakTime(t.id, this.heldId());
    if (!isFinite(total)) {
      this.cancelBreaking();
      return;
    }
    // Efficiency: vanilla adds lvl^2 + 1 to the right tool's mining speed
    const eff = enchLevel(this.inventory.getSelected(), 'efficiency');
    const ts = toolSpeed(t.id, this.heldId());
    if (eff > 0 && ts > 1 && canHarvest(t.id, this.heldId())) total *= ts / (ts + eff * eff + 1);
    // vanilla penalties: digging with your head underwater or while airborne
    // (jumping, swimming, clinging to a ladder) is five times slower
    if (this.underwaterEye()) total *= 5;
    if (!this.onGround && !this.flying) total *= 5;
    if (!this.breaking || this.breaking.x !== t.x || this.breaking.y !== t.y || this.breaking.z !== t.z) {
      this.breaking = { x: t.x, y: t.y, z: t.z, progress: 0, time: total };
    }
    this.breaking.progress += dt / total;

    this.swingRepeat -= dt;
    if (this.swingRepeat <= 0) {
      this.swingRepeat = 0.26;
      renderer.triggerSwing();
      audio.dig(def(t.id).sound, 0.25, 1, t.id);
      this.deps.entities.spawnHitParticles(t.x, t.y, t.z, t.nx, t.ny, t.nz, t.id);
    }

    if (this.breaking.progress >= 1) {
      this.breakBlock(t.x, t.y, t.z, true);
      this.breaking = null;
      renderer.setCrack(null, -1);
      this.addExhaustion(0.005);
      if (total > 0.05) this.breakDelay = BREAK_DELAY;
    } else {
      renderer.setCrack(this.breaking, Math.floor(this.breaking.progress * 10));
    }
  }

  private cancelBreaking(): void {
    if (this.breaking) {
      this.breaking = null;
      this.deps.renderer.setCrack(null, -1);
    }
    this.swingRepeat = 0;
  }

  private breakBlock(x: number, y: number, z: number, withDrops: boolean): void {
    const { world, entities, audio } = this.deps;
    const id = world.getBlock(x, y, z);
    if (id === B.AIR || def(id).hardness < 0) return;
    if (this.deps.containerLocked?.(x, y, z)) {
      this.deps.toast('That container is in use');
      return;
    }
    if (id === B.TORCH || id === B.SOUL_TORCH) world.torchFacings.delete(`${x},${y},${z}`);

    // container contents spill out
    const beKey = `${x},${y},${z}`;
    const be = world.blockEntities.get(beKey);
    const furnaceReward = be?.type === 'furnace' ? be.claimRewards() : null;
    if (be) {
      const spill = be.type === 'furnace' ? [be.input, be.fuel, be.output] : be.slots;
      for (const s of spill) {
        if (s) entities.spawnDrop(x + 0.5, y + 0.5, z + 0.5, s.id, s.count, s.dur, s.mob, s.ench);
      }
      world.blockEntities.delete(beKey);
    }

    // doors: removing one half removes the other; drop a single door item
    let doorDrop = false;
    if (DOOR_LOWERS.has(id)) {
      if (DOOR_UPPERS.has(world.getBlock(x, y + 1, z))) world.setBlock(x, y + 1, z, B.AIR);
      world.doorStates.delete(`${x},${y},${z}`);
      doorDrop = true;
    } else if (DOOR_UPPERS.has(id)) {
      if (DOOR_LOWERS.has(world.getBlock(x, y - 1, z))) world.setBlock(x, y - 1, z, B.AIR);
      world.doorStates.delete(`${x},${y - 1},${z}`);
      doorDrop = true;
    } else if (TRAPDOOR_IDS.has(id)) {
      world.doorStates.delete(`${x},${y},${z}`);
    }

    // beds: removing one half removes the other; drop a single bed item
    let bedDrop = false;
    if (id === B.BED || id === B.BED_HEAD) {
      const facing = world.bedFacings.get(`${x},${y},${z}`) ?? 0;
      const dvx = facing === 1 ? -1 : facing === 3 ? 1 : 0;
      const dvz = facing === 0 ? -1 : facing === 2 ? 1 : 0;
      const sign = id === B.BED_HEAD ? -1 : 1; // head's partner is back toward the foot
      const ox = x + dvx * sign, oz = z + dvz * sign;
      world.setBlock(ox, y, oz, B.AIR);
      world.bedFacings.delete(`${ox},${y},${oz}`);
      world.bedFacings.delete(`${x},${y},${z}`);
      bedDrop = true;
    }

    // shaped blocks keep a small state value (facing, slab half, pot plant ...)
    const meta = world.bedFacings.get(beKey) ?? 0;
    if (META_BLOCKS.has(id)) world.bedFacings.delete(beKey);
    if (GATE_IDS.has(id)) world.doorStates.delete(beKey);

    world.setBlock(x, y, z, B.AIR);
    audio.dig(def(id).sound, 1, 1, id);
    entities.spawnBlockParticles(x, y, z, id, 12);
    this.deps.onBreak(id);
    // ice melts back into water when broken (unless it sat over nothing, or in the Nether)
    if (id === B.ICE && this.mode === 'survival' && world.dimension !== 'nether' && world.getBlock(x, y - 1, z) !== B.AIR) {
      world.waterLevels.delete(beKey);
      if (world.setBlock(x, y, z, B.WATER)) world.scheduleWater(x, y, z);
    }
    if (withDrops && this.mode === 'survival') {
      // what the block was holding comes out with it
      if (furnaceReward) {
        if (furnaceReward.xp > 0) this.deps.onXp?.(x + 0.5, y + 0.5, z + 0.5, furnaceReward.xp);
        if (furnaceReward.iron) this.deps.onAdvance?.('iron_age');
      }
      if (id === B.FLOWER_POT && meta && hasDef(meta)) entities.spawnDrop(x + 0.5, y + 0.6, z + 0.5, meta, 1);
      if (id === B.COMPOSTER && meta >= 8) entities.spawnDrop(x + 0.5, y + 0.6, z + 0.5, I.BONE_MEAL, 1);
      if (id === B.SNOW_GRASS) entities.spawnDrop(x + 0.5, y + 0.6, z + 0.5, I.SNOWBALL, 1 + (Math.random() < 0.5 ? 1 : 0));
    }

    if (doorDrop && withDrops && this.mode === 'survival') {
      entities.spawnDrop(x + 0.5, y + 0.5, z + 0.5, doorItemFor(id), 1);
      return;
    }
    if (bedDrop) {
      if (withDrops && this.mode === 'survival') entities.spawnDrop(x + 0.5, y + 0.5, z + 0.5, B.BED, 1);
      return;
    }

    if (withDrops && this.mode === 'survival') {
      const tool = this.heldId(), toolSlot = this.inventory.getSelected(); // it may snap on this very block
      if (def(id).hardness > 0) {
        // vanilla wear: a sword used as a pick loses two points per block
        this.damageHeldTool(true);
        if (this.inventory.getSelected() && def(this.heldId()).toolInfo?.kind === 'sword') this.damageHeldTool(true);
      }
      if (!canHarvest(id, tool)) return; // wrong tool tier: no drops
      // special drop tables
      if (id === B.GRAVEL) {
        entities.spawnDrop(x + 0.5, y + 0.5, z + 0.5, Math.random() < 0.25 ? I.FLINT : B.GRAVEL, 1);
        return;
      }
      // shears clip leaves and grass tufts off whole instead of shredding them
      const shears = tool === I.SHEARS;
      if (shears && (LEAF_BLOCKS.has(id) || id === B.TALL_GRASS)) {
        entities.spawnDrop(x + 0.5, y + 0.5, z + 0.5, id, 1);
        return;
      }
      // Nether vines: kept whole by shears, otherwise only now and then
      if (VINE_BLOCKS.has(id)) {
        if (vineDrops(shears)) entities.spawnDrop(x + 0.5, y + 0.5, z + 0.5, id, 1);
        return;
      }
      const wide = wideDrops(id, shears);
      if (wide) {
        for (const [what, n] of wide) if (n > 0) entities.spawnDrop(x + 0.5, y + 0.5, z + 0.5, what, n);
        return;
      }
      if (LEAF_BLOCKS.has(id)) {
        for (const [what, n] of leafDrops(id)) entities.spawnDrop(x + 0.5, y + 0.5, z + 0.5, what, n);
        return;
      }
      if (id === B.TALL_GRASS) {
        const r = Math.random();
        if (r < 0.14) entities.spawnDrop(x + 0.5, y + 0.5, z + 0.5, I.SEEDS, 1);
        else if (r < 0.17) entities.spawnDrop(x + 0.5, y + 0.5, z + 0.5, I.BEETROOT_SEEDS, 1);
        else if (r < 0.19) entities.spawnDrop(x + 0.5, y + 0.5, z + 0.5, I.PUMPKIN_SEEDS, 1);
        else if (r < 0.205) entities.spawnDrop(x + 0.5, y + 0.5, z + 0.5, I.MELON_SEEDS, 1);
        return;
      }
      if (id === B.WHEAT_0 || id === B.WHEAT_1) {
        entities.spawnDrop(x + 0.5, y + 0.5, z + 0.5, I.SEEDS, 1);
        return;
      }
      if (id === B.WHEAT_2) {
        entities.spawnDrop(x + 0.5, y + 0.5, z + 0.5, I.WHEAT, 1);
        entities.spawnDrop(x + 0.5, y + 0.5, z + 0.5, I.SEEDS, 1 + Math.floor(Math.random() * 2));
        return;
      }
      if (id === B.CARROT_0 || id === B.CARROT_1) {
        entities.spawnDrop(x + 0.5, y + 0.5, z + 0.5, I.CARROT, 1);
        return;
      }
      if (id === B.CARROT_2) {
        entities.spawnDrop(x + 0.5, y + 0.5, z + 0.5, I.CARROT, 2 + Math.floor(Math.random() * 3));
        return;
      }
      if (id === B.POTATO_0 || id === B.POTATO_1) {
        entities.spawnDrop(x + 0.5, y + 0.5, z + 0.5, I.POTATO, 1);
        return;
      }
      if (id === B.POTATO_2) {
        entities.spawnDrop(x + 0.5, y + 0.5, z + 0.5, I.POTATO, 2 + Math.floor(Math.random() * 3));
        return;
      }
      if (id === B.BEETROOT_0 || id === B.BEETROOT_1) {
        entities.spawnDrop(x + 0.5, y + 0.5, z + 0.5, I.BEETROOT_SEEDS, 1);
        return;
      }
      if (id === B.BEETROOT_2) {
        entities.spawnDrop(x + 0.5, y + 0.5, z + 0.5, I.BEETROOT, 1);
        entities.spawnDrop(x + 0.5, y + 0.5, z + 0.5, I.BEETROOT_SEEDS, 1 + Math.floor(Math.random() * 2));
        return;
      }
      const d = def(id);
      // ores give up a little experience when mined
      const oreXp = id === B.COAL_ORE ? [0, 2] : id === B.DIAMOND_ORE ? [3, 7]
        : id === B.AMETHYST_ORE || id === B.QUARTZ_ORE || id === B.LAPIS_ORE ? [2, 5] : id === B.EMERALD_ORE ? [3, 7] : null;
      if (oreXp) {
        const n = oreXp[0] + Math.floor(Math.random() * (oreXp[1] - oreXp[0] + 1));
        if (n > 0) this.deps.onXp?.(x + 0.5, y + 0.5, z + 0.5, n);
      }
      if (d.drop === null) return;
      const drop = d.drop ?? { id, min: 1, max: 1 };
      let count = drop.min + Math.floor(Math.random() * (drop.max - drop.min + 1));
      // Fortune multiplies gem drops (never a block dropping itself)
      const fortune = enchLevel(toolSlot, 'fortune');
      if (fortune > 0 && drop.id !== id && !def(drop.id).block) {
        count *= 1 + Math.max(0, Math.floor(Math.random() * (fortune + 2)) - 1);
      }
      if (count > 0) entities.spawnDrop(x + 0.5, y + 0.5, z + 0.5, drop.id, count);
    }
  }

  /** Wear down the held tool/bow by one use; it snaps at zero durability. */
  private damageHeldTool(miningOnly = false): void {
    if (this.mode !== 'survival') return;
    const slot = this.inventory.getSelected();
    if (!slot) return;
    const d = def(slot.id);
    if (!d.durability) return;
    if (miningOnly && !d.toolInfo) return; // bows don't wear from punching blocks
    if (Math.random() < this.unbreakingSkip(slot)) return;
    const prev = slot.dur ?? d.durability;
    slot.dur = prev - 1;
    if (slot.dur <= 0) {
      this.inventory.slots[this.inventory.selected] = null;
      this.deps.audio.play('snap');
      this.deps.toast(m('Your {item} broke!', { item: m(d.label) }));
    } else {
      // one-shot warning the moment durability dips under 10% — gives the player
      // time to craft a replacement before it snaps mid-task
      const warn = Math.max(1, Math.ceil(d.durability * 0.1));
      if (prev > warn && slot.dur <= warn) {
        this.deps.audio.play('lowdur');
        this.deps.toast(m('{item} is almost broken!', { item: m(d.label) }));
      }
    }
    this.inventory.onChange();
  }

  /** Equip the held armor piece, swapping any currently-worn piece back to the slot. */
  private equipArmor(): void {
    const sel = this.inventory.selected;
    const held = this.inventory.slots[sel];
    const a = held ? def(held.id).armor : null;
    if (!held || !a) return;
    const prev = this.inventory.armor[a.slot];
    this.inventory.armor[a.slot] = { id: held.id, count: 1, dur: held.dur, ...(held.ench ? { ench: held.ench } : {}) };
    if (this.mode !== 'creative') this.inventory.slots[sel] = prev ?? null;
    this.placeCooldown = 0.35;
    this.deps.renderer.triggerSwing();
    this.deps.audio.play('equip');
    this.inventory.onChange();
  }

  /** Wear down each worn armor piece by one point; pieces snap at zero. */
  private damageArmor(): void {
    let changed = false;
    for (let i = 0; i < this.inventory.armor.length; i++) {
      const s = this.inventory.armor[i];
      if (!s || s.id === I.GLIDER) continue; // the glider wears from flight, not blows
      const max = def(s.id).durability ?? 0;
      if (!max) continue;
      // Unbreaking on armor: vanilla keeps 60% of hits wearing it, less the rest
      const ub = enchLevel(s, 'unbreaking');
      if (ub > 0 && Math.random() > 0.6 + 0.4 / (ub + 1)) continue;
      s.dur = (s.dur ?? max) - 1;
      if (s.dur <= 0) {
        this.deps.toast(m('Your {item} broke!', { item: m(def(s.id).label) }));
        this.inventory.armor[i] = null;
        this.deps.audio.play('snap');
      }
      changed = true;
    }
    if (changed) this.inventory.onChange();
  }

  /** Replace one held bucket with its filled/empty counterpart. */
  private swapHeldBucket(toId: number): void {
    if (this.mode === 'creative') return; // creative keeps an endless supply
    const sel = this.inventory.selected;
    const s = this.inventory.slots[sel];
    if (!s) return;
    if (s.count <= 1) {
      this.inventory.slots[sel] = { id: toId, count: 1 };
    } else {
      s.count--;
      const left = this.inventory.add(toId, 1);
      if (left > 0) this.deps.entities.spawnDrop(this.pos.x, this.pos.y + 1, this.pos.z, toId, left);
    }
    this.inventory.onChange();
  }

  /** Empty bucket: scoop the first full water source along the view ray. */
  private tryScoopWater(): boolean {
    const world = this.deps.world;
    const d = this.aimDir();
    const ex = this.pos.x, ey = this.pos.y + this.eyeHeight(), ez = this.pos.z;
    for (let t = 0; t <= 5; t += 0.1) {
      const bx = Math.floor(ex + d.x * t), by = Math.floor(ey + d.y * t), bz = Math.floor(ez + d.z * t);
      const id = world.getBlock(bx, by, bz);
      if (id === B.WATER) {
        if (world.waterLevel(bx, by, bz) !== 0) continue; // only full sources scoop
        world.setBlock(bx, by, bz, B.AIR);
        world.waterLevels.delete(`${bx},${by},${bz}`);
        this.swapHeldBucket(I.WATER_BUCKET);
        this.placeCooldown = 0.3;
        this.deps.renderer.triggerSwing();
        this.deps.audio.play('splash');
        return true;
      }
      if (id !== B.AIR) return false; // hit something solid first
    }
    return false;
  }

  /** Water bucket: pour a source against the targeted face. */
  private tryPlaceWater(): boolean {
    if (!this.target) return false;
    const world = this.deps.world;
    const t = this.target;
    const px = t.x + t.nx, py = t.y + t.ny, pz = t.z + t.nz;
    const dst = world.getBlock(px, py, pz);
    if (dst !== B.AIR && dst !== B.WATER) return false;
    if (world.dimension === 'nether') {
      // vanilla: water boils away in the Nether (the bucket still empties)
      this.swapHeldBucket(I.BUCKET);
      this.placeCooldown = 0.3;
      this.deps.renderer.triggerSwing();
      this.deps.audio.play('fizz');
      for (let i = 0; i < 3; i++) this.deps.entities.spawnSmoke(px + 0.2 + Math.random() * 0.6, py + 0.3 + Math.random() * 0.5, pz + 0.2 + Math.random() * 0.6, 3);
      return true;
    }
    world.waterLevels.delete(`${px},${py},${pz}`); // absent = a permanent source
    if (!world.setBlock(px, py, pz, B.WATER)) return false;
    world.scheduleWater(px, py, pz);
    this.swapHeldBucket(I.BUCKET);
    this.placeCooldown = 0.3;
    this.deps.renderer.triggerSwing();
    this.deps.audio.play('splash');
    return true;
  }

  /** Empty bucket: scoop a lava source block. */
  private tryScoopLava(): boolean {
    const world = this.deps.world;
    const d = this.aimDir();
    const ex = this.pos.x, ey = this.pos.y + this.eyeHeight(), ez = this.pos.z;
    for (let t = 0; t <= 5; t += 0.1) {
      const bx = Math.floor(ex + d.x * t), by = Math.floor(ey + d.y * t), bz = Math.floor(ez + d.z * t);
      const id = world.getBlock(bx, by, bz);
      if (id === B.LAVA) {
        if (world.lavaLevel(bx, by, bz) !== 0) continue; // only full sources scoop
        world.setBlock(bx, by, bz, B.AIR);
        world.lavaLevels.delete(`${bx},${by},${bz}`);
        this.swapHeldBucket(I.LAVA_BUCKET);
        this.deps.onAdvance?.('hot_stuff');
        this.placeCooldown = 0.3;
        this.deps.renderer.triggerSwing();
        this.deps.audio.play('splash');
        return true;
      }
      if (id !== B.AIR && id !== B.WATER) return false;
    }
    return false;
  }

  /** Lava bucket: pour a source against the targeted face. */
  private tryPlaceLava(): boolean {
    if (!this.target) return false;
    const world = this.deps.world;
    const t = this.target;
    const px = t.x + t.nx, py = t.y + t.ny, pz = t.z + t.nz;
    const dst = world.getBlock(px, py, pz);
    if (dst !== B.AIR && dst !== B.LAVA) return false;
    world.lavaLevels.delete(`${px},${py},${pz}`); // absent = a permanent source
    if (!world.setBlock(px, py, pz, B.LAVA)) return false;
    world.scheduleLava(px, py, pz);
    // setBlock already fired the water+lava reaction via onBlockChanged
    this.swapHeldBucket(I.BUCKET);
    this.placeCooldown = 0.3;
    this.deps.renderer.triggerSwing();
    this.deps.audio.play('splash');
    return true;
  }

  /** What the usable items of WideWorld.ts may touch. */
  private useCtx(): UseCtx {
    const { world, entities, audio, renderer } = this.deps;
    return {
      world, entities, audio, player: this,
      consume: () => { if (this.mode === 'survival') this.inventory.consumeSelected(); },
      wear: () => this.damageHeldTool(),
      swing: () => renderer.triggerSwing(),
    };
  }

  /** Glass bottle: fill from any water along the view ray (the water stays). */
  private tryFillBottle(): boolean {
    const world = this.deps.world;
    const d = this.aimDir();
    const ex = this.pos.x, ey = this.pos.y + this.eyeHeight(), ez = this.pos.z;
    for (let t = 0; t <= 5; t += 0.1) {
      const id = world.getBlock(Math.floor(ex + d.x * t), Math.floor(ey + d.y * t), Math.floor(ez + d.z * t));
      if (isWet(id)) {
        this.swapHeldBucket(I.WATER_BOTTLE);
        if (this.mode === 'creative') this.inventory.add(I.WATER_BOTTLE, 1);
        this.placeCooldown = 0.3;
        this.deps.renderer.triggerSwing();
        this.deps.audio.play('bubble');
        return true;
      }
      if (id !== B.AIR) return false;
    }
    return false;
  }

  /**
   * Right-click on a workshop/decoration block. Returns true when the click was
   * used (so it isn't also a placement or a bite of the held food).
   */
  private useDecorBlock(x: number, y: number, z: number, id: number): boolean {
    const { world, audio, entities } = this.deps;
    const DECOR = GATE_IDS.has(id) || id === B.BARREL || id === B.CAKE || id === B.FLOWER_POT ||
      id === B.COMPOSTER || id === B.ANVIL || id === B.ENCHANTING_TABLE || id === B.CAMPFIRE;
    if (!DECOR) return false;
    if (this.placeCooldown > 0) return true;
    // (gates open for visitors, and an anvil or table is only used)
    if (!GATE_IDS.has(id) && id !== B.ANVIL && id !== B.ENCHANTING_TABLE && this.deps.landLocked?.(x, z)) { this.placeCooldown = 0.4; return true; }
    const key = `${x},${y},${z}`;
    const held = this.inventory.getSelected();
    const meta = world.bedFacings.get(key) ?? 0;
    const dirty = (): void => world.markDirty(Math.floor(x / 16), Math.floor(z / 16));
    switch (GATE_IDS.has(id) ? B.FENCE_GATE : id) {
      case B.FENCE_GATE: {
        const st = world.doorStates.get(key) ?? { facing: 0 as const, open: false };
        st.open = !st.open;
        world.doorStates.set(key, st);
        this.placeCooldown = 0.3;
        this.deps.renderer.triggerSwing();
        audio.play(st.open ? 'doorOpen' : 'doorClose');
        dirty();
        return true;
      }
      case B.BARREL:
        this.placeCooldown = 0.3;
        this.deps.openContainer('chest', x, y, z);
        return true;
      case B.CAKE: {
        if (this.mode !== 'survival' || this.hunger >= 20) return false;
        this.hunger = Math.min(20, this.hunger + 2);
        this.saturation = Math.min(this.hunger, this.saturation + 0.4);
        audio.play('eat');
        entities.spawnBlockParticles(x, y, z, B.CAKE, 6);
        if (meta >= 6) { world.bedFacings.delete(key); world.setBlock(x, y, z, B.AIR); audio.play('burp'); }
        else { world.bedFacings.set(key, meta + 1); dirty(); }
        this.placeCooldown = 0.35;
        this.deps.onAdvance?.('cake');
        return true;
      }
      case B.FLOWER_POT: {
        if (meta && (!held || !POTTABLE.has(held.id))) {
          // take the plant back out
          if (this.mode === 'survival' && this.inventory.add(meta, 1) > 0) entities.spawnDrop(x + 0.5, y + 0.6, z + 0.5, meta, 1);
          world.bedFacings.set(key, 0);
        } else if (!meta && held && POTTABLE.has(held.id)) {
          world.bedFacings.set(key, held.id);
          if (this.mode === 'survival') this.inventory.consumeSelected();
          this.deps.onAdvance?.('flower_pot');
        } else {
          return false;
        }
        audio.dig('grass', 0.7);
        this.deps.renderer.triggerSwing();
        this.placeCooldown = 0.25;
        dirty();
        return true;
      }
      case B.COMPOSTER: {
        if (meta >= 8) {
          world.bedFacings.set(key, 0);
          entities.spawnDrop(x + 0.5, y + 1.05, z + 0.5, I.BONE_MEAL, 1);
          audio.play('pop');
        } else {
          const chance = held ? COMPOST_CHANCE.get(held.id) : undefined;
          if (chance === undefined) return false;
          if (this.mode === 'survival') this.inventory.consumeSelected();
          if (Math.random() < chance) {
            const next = meta + 1 >= 7 ? 8 : meta + 1; // the seventh layer ripens straight to bone meal
            world.bedFacings.set(key, next);
            if (next === 8) { audio.play('level', 0.5); this.deps.onAdvance?.('compost'); }
          }
          audio.dig('grass', 0.6);
          entities.spawnBlockParticles(x, y, z, B.LEAVES, 5);
        }
        this.deps.renderer.triggerSwing();
        this.placeCooldown = 0.2;
        dirty();
        return true;
      }
      case B.CAMPFIRE: {
        if (!held || !this.deps.cookOnCampfire?.(x, y, z, held.id)) return false;
        if (this.mode === 'survival') this.inventory.consumeSelected();
        this.deps.renderer.triggerSwing();
        audio.play('fuse', 0.5);
        this.placeCooldown = 0.25;
        return true;
      }
      case B.ANVIL:
        this.placeCooldown = 0.4;
        if (!this.upgradeHeld(x, y, z)) this.repairHeld(x, y, z);
        return true;
      case B.ENCHANTING_TABLE:
        this.placeCooldown = 0.5;
        this.enchantHeld(x, y, z);
        return true;
    }
    return false;
  }

  /**
   * Anvil smithing: a diamond tool/armor piece held with a netherite ingot in
   * the pack is forged into its netherite form. Wear and enchantments carry
   * over (the wear in points, so the tougher piece comes out fresher).
   */
  private upgradeHeld(x: number, y: number, z: number): boolean {
    const { audio, entities, toast } = this.deps;
    const s = this.inventory.getSelected();
    const to = s ? netheriteUpgrade(s.id) : 0;
    if (!s || !to) return false;
    if (this.mode === 'survival' && this.inventory.count(I.NETHERITE_INGOT) < 1) {
      if ((s.dur ?? def(s.id).durability) === def(s.id).durability) {
        toast(m('Bring a Netherite Ingot to forge this {item} into netherite', { item: m(def(s.id).label) }));
        return true;
      }
      return false; // no ingot: fall through to mending
    }
    const fromMax = def(s.id).durability ?? 0, toMax = def(to).durability ?? fromMax;
    const worn = fromMax - (s.dur ?? fromMax);
    if (this.mode === 'survival') this.inventory.removeOne(I.NETHERITE_INGOT);
    s.id = to;
    if (worn > 0) s.dur = Math.max(1, toMax - worn); else delete s.dur;
    audio.play('smith');
    for (let i = 0; i < 4; i++) entities.spawnCritParticles(x + 0.5, y + 1.1 + i * 0.1, z + 0.5);
    this.deps.renderer.triggerSwing();
    toast(m('Forged a {item}', { item: m(def(to).label) }));
    this.deps.onAdvance?.('netherite_upgrade');
    this.inventory.onChange();
    return true;
  }

  /** Anvil: mend the held tool/armor by a quarter with one unit of its material + a level. */
  private repairHeld(x: number, y: number, z: number): void {
    const { audio, entities, toast } = this.deps;
    const s = this.inventory.getSelected();
    const d = s ? def(s.id) : null;
    if (!s || !d?.durability) { toast('Hold a worn tool, weapon or armor piece to mend it on the anvil'); return; }
    const cur = s.dur ?? d.durability;
    if (cur >= d.durability) { toast(m('Your {item} is already in top shape', { item: m(d.label) })); return; }
    const mat = repairMaterial(s.id);
    if (!mat) { toast(m("A {item} can't be mended on an anvil", { item: m(d.label) })); return; }
    if (this.mode === 'survival' && this.inventory.count(mat) < 1) { toast(m('Mending needs {item}', { item: m(def(mat).label) })); audio.play('fail'); return; }
    if (!this.spendLevels(1)) { toast('Mending costs 1 experience level'); audio.play('fail'); return; }
    if (this.mode === 'survival') this.inventory.removeOne(mat);
    const next = Math.min(d.durability, cur + Math.ceil(d.durability * 0.25));
    if (next >= d.durability) delete s.dur; else s.dur = next;
    audio.dig('stone', 1, 1.3, B.IRON_BLOCK);
    entities.spawnCritParticles(x + 0.5, y + 1.1, z + 0.5);
    this.deps.renderer.triggerSwing();
    toast(m('Mended {item} ({n} / {max})', { item: m(d.label), n: next, max: d.durability }));
    this.deps.onAdvance?.('anvil');
    this.inventory.onChange();
  }

  /**
   * Enchanting table: turn levels + amethyst into enchantments on the held
   * item. Bookshelves around the table (two blocks out) raise the power ceiling;
   * the power used is capped by your level, and the cost is 1-3 levels and
   * 1-3 amethyst depending on how strong the roll is.
   */
  private enchantHeld(x: number, y: number, z: number): void {
    const { world, audio, entities, toast } = this.deps;
    const s = this.inventory.getSelected();
    const opts = s ? enchantsFor(s.id) : [];
    if (!s || opts.length === 0) { toast('Hold a tool, weapon, bow or armor piece to enchant it'); return; }
    if (s.ench) { toast('That item already carries an enchantment'); return; }
    let shelves = 0;
    for (let dy = 0; dy <= 1; dy++) {
      for (let dz = -2; dz <= 2; dz++) {
        for (let dx = -2; dx <= 2; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== 2) continue;
          if (world.getBlock(x + dx, y + dy, z + dz) === B.BOOKSHELF) shelves++;
        }
      }
    }
    const ceiling = Math.min(30, 8 + Math.min(15, shelves) * 2);
    const power = this.mode === 'creative' ? ceiling : Math.min(ceiling, this.xpLevel);
    if (power < 1) { toast('Enchanting needs experience - mine ores, smelt and fight to earn levels'); audio.play('fail'); return; }
    const tier = power >= 20 ? 3 : power >= 10 ? 2 : 1;
    if (this.mode === 'survival' && this.inventory.count(I.AMETHYST) < tier) {
      toast(m('Enchanting at power {power} needs {n} amethyst', { power, n: tier }));
      audio.play('fail');
      return;
    }
    // roll: one primary enchantment scaled to the power, maybe a bonus or two
    const pool = [...opts];
    const ench: Record<string, number> = {};
    let chance = 1;
    while (pool.length && Math.random() < chance) {
      const e = pool.splice((Math.random() * pool.length) | 0, 1)[0];
      const lvl = Math.max(1, Math.min(e.max, Math.round((power / 30) * e.max + (Math.random() - 0.4))));
      ench[e.id] = lvl;
      chance = chance === 1 ? (power + 1) / 50 : chance / 2;
    }
    this.spendLevels(tier);
    if (this.mode === 'survival') for (let i = 0; i < tier; i++) this.inventory.removeOne(I.AMETHYST);
    s.ench = ench;
    audio.play('level');
    audio.dig('stone', 1, 1.2, B.AMETHYST_ORE);
    for (let i = 0; i < 3; i++) entities.spawnCritParticles(x + 0.5, y + 1.2 + i * 0.2, z + 0.5);
    effects.play('runes', x + 0.5, y, z + 0.5, { size: 0.65 });
    effects.play('gather', x + 0.5, y + 1.4, z + 0.5, { size: 0.6 });
    effects.play('burst', x + 0.5, y + 1.4, z + 0.5, { delay: 0.36, color: 0xb98cff, size: 0.7, alpha: 0.8 });
    this.deps.renderer.triggerSwing();
    toast(m('Enchanted: {list}', { list: enchantList(ench) }));
    this.deps.onAdvance?.('enchant');
    this.inventory.onChange();
  }

  /** Light a Nether portal: from the air block where ignition starts, flood the
   *  enclosed air pocket within a vertical obsidian frame (either the XY or ZY
   *  plane) and fill it with portal blocks. Returns false if no valid frame. */
  private tryIgnitePortal(sx: number, sy: number, sz: number): boolean {
    const world = this.deps.world;
    if (world.getBlock(sx, sy, sz) !== B.AIR) return false;
    // a portal lies in one vertical plane; try axis-along-X (constant z) then
    // axis-along-Z (constant x). The first plane that forms a closed obsidian
    // frame around the seed air pocket wins.
    for (const plane of ['x', 'z'] as const) {
      const cells = this.collectPortalInterior(sx, sy, sz, plane);
      if (cells) {
        for (const [cx, cy, cz] of cells) world.setBlock(cx, cy, cz, B.PORTAL);
        return true;
      }
    }
    return false;
  }

  /** Flood-fill the air pocket containing (sx,sy,sz) restricted to one vertical
   *  plane. Valid only if the pocket is small and every planar edge neighbour is
   *  obsidian (a sealed frame). Returns the interior cells, or null. */
  private collectPortalInterior(
    sx: number, sy: number, sz: number, plane: 'x' | 'z',
  ): [number, number, number][] | null {
    const world = this.deps.world;
    const seen = new Set<string>();
    const cells: [number, number, number][] = [];
    const stack: [number, number, number][] = [[sx, sy, sz]];
    // planar neighbour offsets: vertical + one horizontal axis
    const offs: [number, number, number][] = plane === 'x'
      ? [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0]]
      : [[0, 0, 1], [0, 0, -1], [0, 1, 0], [0, -1, 0]];
    while (stack.length) {
      const [x, y, z] = stack.pop()!;
      const key = `${x},${y},${z}`;
      if (seen.has(key)) continue;
      seen.add(key);
      if (cells.length > 30) return null; // bigger than any sane frame -> not enclosed
      cells.push([x, y, z]);
      for (const [dx, dy, dz] of offs) {
        const nx = x + dx, ny = y + dy, nz = z + dz;
        const nid = world.getBlock(nx, ny, nz);
        if (nid === B.AIR) {
          stack.push([nx, ny, nz]);
        } else if (nid !== B.OBSIDIAN) {
          return null; // leaked into a non-obsidian boundary -> open frame
        }
      }
    }
    return cells.length > 0 ? cells : null;
  }

  // --- right click: interact / eat / place ------------------------------------

  /** Would this click change someone else's claimed land? Doors, buttons,
   *  levers and work tables stay open to visitors, and so do things that only
   *  leave the hand (pearls, snowballs, a pet from its orb). */
  private landStops(held: { id: number } | null | undefined): boolean {
    const locked = this.deps.landLocked;
    if (!locked) return false;
    const t = this.target;
    if (!t) {
      // a bucket reaches past water, which isn't aimed at
      if (held?.id !== I.BUCKET) return false;
      const d = this.aimDir();
      return locked(Math.floor(this.pos.x + d.x * 3), Math.floor(this.pos.z + d.z * 3));
    }
    if (!this.sneaking && (t.id === B.TABLE || t.id === B.BED || t.id === B.BED_HEAD || t.id === B.LEVER || t.id === B.WOODEN_BUTTON || t.id === B.STONE_BUTTON ||
      DOOR_IDS.has(t.id) || TRAPDOOR_IDS.has(t.id))) return false;
    if (!held) {
      // an empty hand only changes a few things
      const touches = t.id === B.TNT || t.id === B.REPEATER || t.id === B.COMPARATOR || t.id === B.NOTE_BLOCK || t.id === B.DAYLIGHT_DETECTOR ||
        t.id === B.RESPAWN_ANCHOR || t.id === B.BERRY_BUSH || t.id === B.CHEST || t.id === B.CHEST_LOOT || t.id === B.FURNACE || t.id === B.FURNACE_LIT;
      return touches && locked(t.x, t.z);
    }
    if (held.id === I.WARP_PEARL || held.id === I.SNOWBALL || held.id === I.MOB_CATCHER_FILLED || held.id === OAK_BOAT) return false;
    if (this.rules?.fights) return locked(t.x + t.nx, t.z + t.nz, t.y + t.ny, held.id); // (in a rift only the cell itself counts)
    return locked(t.x, t.z) || locked(t.x + t.nx, t.z + t.nz);
  }

  /** the right button is held for the rule of the rift, not for the hand */
  private ruled = false;
  /** Does this answer the right button itself (eaten, thrown, raised, put on)? A weapon does not. */
  private hasUse(held: { id: number } | null | undefined): boolean {
    if (!held) return false;
    const d = def(held.id);
    if (d.food || d.alwaysEdible) return this.mode === 'survival' && (this.hunger < 20 || !!d.alwaysEdible);
    return isOrb(held.id) || !!d.armor || USED.has(held.id);
  }
  /** In a rift the right button is the rift's rule, unless something at hand answers it. */
  private toRule(held: { id: number } | null | undefined): boolean {
    if (!this.rules?.second || this.deps.input.touchActive || this.hasUse(held) || !this.rules.second()) return false;
    this.eatT = this.bowCharge = 0; this.eating = false;
    return this.ruled = true;
  }

  private updateRightClick(dt: number): void {
    const { input, world, audio } = this.deps;
    // always drain the queue: a click made while the button is held must not
    // linger and fire later (it reopened a just-closed chest)
    let clicked = input.takeRightClick();
    // a second click right after placing something counts once the hand is free
    // (a table put down and opened in one go)
    if (clicked && this.placed && this.placeCooldown > 0) this.lateClick = this.placeCooldown + 0.1;
    this.lateClick = Math.max(0, this.lateClick - dt);
    if (this.placeCooldown <= 0) {
      this.placed = false;
      if (this.lateClick > 0) { clicked = true; this.lateClick = 0; }
    }
    if (this.ruled) { if (input.rightDown && !clicked) return; this.ruled = false; }
    if (!input.rightDown && !clicked) {
      this.eatT = 0;
      this.eating = false;
      return;
    }

    const held = this.inventory.getSelected();
    const heldDef = held ? def(held.id) : null;

    if (clicked && (this.placeCooldown <= 0 || this.rules) && this.deps.talk?.()) { this.placeCooldown = 0.15; return; }
    // whatever answers a click comes before the item in hand, as in vanilla:
    // a creature first, then a chest, door or lever (sneak with something in
    // hand to place against it instead)
    if (clicked && this.rules?.busy?.() && this.toRule(held)) return;
    if (clicked && this.placeCooldown <= 0 && !isOrb(held?.id) && this.useCreature()) return;
    // (something with a place of its own goes there, if you look about that way)
    const own = clicked && held && this.placeCooldown <= 0 ? this.settles?.(held.id) : null;
    if (own && this.deps.world.setBlock(own.x, own.y, own.z, held!.id)) {
      this.placeCooldown = 0.3; this.placed = true;
      this.deps.renderer.triggerSwing();
      if (this.mode === 'survival') this.inventory.consumeSelected(); else this.inventory.onChange();
      return;
    }
    if (this.eatT <= 0 && this.bowCharge <= 0 && !(this.sneaking && held) && !(isOrb(held?.id) && this.creatureInReach()) &&
      this.useBlock(clicked)) {
      this.eatT = 0;
      this.eating = false;
      return;
    }
    // seeds and roots go into the ground before they go into your mouth
    if (this.eatT <= 0 && this.plantCrop()) return;
    // (what may be put down here, at a camp, is put down)
    if (clicked && !(this.target && (heldDef?.solid || held?.id === I.FLINT_AND_STEEL) && !this.landStops(held)) && this.toRule(held)) return;

    // shield / spyglass are "hold to use" items driven from update()
    if (held?.id === I.SHIELD || held?.id === I.SPYGLASS) return;

    // the watch from the stopped clocktower: held for a moment, what is close stands still
    if (held?.id === E.POCKET_WATCH && this.gear) { this.gear.watch(dt, clicked); return; }

    // firework rocket: a burst of thrust while gliding
    if (held?.id === I.FIREWORK_ROCKET && this.placeCooldown <= 0) {
      this.placeCooldown = 0.5;
      if (this.gliding) {
        this.rocketT = 1.4;
        this.deps.renderer.triggerSwing();
        audio.play('fuse');
        audio.play('whoosh');
        if (this.mode === 'survival') this.inventory.consumeSelected();
      } else {
        this.deps.toast('Fire a rocket while gliding for a boost');
      }
      return;
    }

    // drawing a bow takes priority while held
    if (heldDef?.bow) {
      const hasAmmo = this.mode === 'creative' || this.inventory.count(I.ARROW) > 0;
      if (hasAmmo) this.bowCharge += dt;
      else if (clicked) { this.deps.toast('You need arrows to shoot'); audio.play('fail'); }
      return;
    }

    // fishing rod: right-click casts (or reels if already out)
    if (heldDef?.id === I.FISHING_ROD) {
      if (!clicked) return; // one press, one cast or reel: a held button must not do both
      if (this.bobber && !this.bobber.dead) {
        // reel in
        const caught = this.deps.entities.reelBobber(this.bobber);
        this.bobber = null;
        this.placeCooldown = 0.3;
        this.deps.renderer.triggerSwing();
        if (caught) { this.damageHeldTool(); this.deps.onFish(caught); }
      } else if (this.placeCooldown <= 0) {
        // cast toward where the player is looking
        const d = this.aimDir();
        const ey = this.pos.y + this.eyeHeight();
        this.bobber = this.deps.entities.castBobber(
          this.pos.x + d.x * 0.4, ey + d.y * 0.4 - 0.05, this.pos.z + d.z * 0.4,
          d.x, d.y, d.z,
        );
        this.placeCooldown = 0.3;
        this.deps.renderer.triggerSwing();
        audio.play('bow');
      }
      return;
    }

    // an orb: call back the pet you are looking straight at, otherwise throw it
    // at whatever you are aiming at (see EntityManager.throwCatcher)
    if (heldDef && isOrb(heldDef.id)) {
      if (!clicked || this.placeCooldown > 0) return;
      const ent = this.deps.entities, d = this.aimDir(), ey = this.pos.y + this.eyeHeight();
      const hit = ent.raycastMobs(this.pos.x, ey, this.pos.z, d.x, d.y, d.z, 3.5);
      if (hit?.entity.pet && hit.dist < (this.target?.dist ?? 4.5)) {
        const pet = hit.entity.pet;
        ent.pets.callBack(pet);
        this.placeCooldown = 0.4;
        this.deps.renderer.triggerSwing();
        this.deps.toast(m('Recalled {mob}', { mob: ent.pets.nameOf(pet) }));
        return;
      }
      ent.throwCatcher(this.pos.x + d.x * 0.4, ey + d.y * 0.4 - 0.1, this.pos.z + d.z * 0.4, d.x, d.y, d.z, heldDef.id, this.mode === 'survival');
      this.placeCooldown = 0.35;
      this.deps.renderer.triggerOrbThrow();
      if (this.mode === 'survival') this.inventory.consumeSelected();
      this.inventory.onChange();
      return;
    }

    // equip wearable armor onto the body (right-click swaps with the worn piece)
    if (heldDef?.armor) {
      if (!clicked || this.placeCooldown > 0) return;
      this.equipArmor();
      return;
    }

    // eating / drinking (golden apples and milk go down even on a full stomach)
    if (this.mode === 'survival' && heldDef && (heldDef.food || heldDef.alwaysEdible) &&
      (this.hunger < 20 || heldDef.alwaysEdible)) {
      this.eatT += dt;
      this.eating = true;
      this.chewT -= dt;
      if (this.chewT <= 0) { this.chewT = 0.25; audio.play(isDrink(heldDef.id) ? 'drink' : 'eat'); }
      if (this.eatT >= 1.6) {
        const eaten = heldDef.id;
        if (heldDef.food) {
          this.hunger = Math.min(20, this.hunger + heldDef.food);
          this.saturation = Math.min(this.hunger, this.saturation + foodSaturation(eaten));
        }
        if (eaten === I.MILK_BUCKET) {
          this.inventory.slots[this.inventory.selected] = { id: I.BUCKET, count: 1 };
          this.inventory.onChange();
        } else {
          this.inventory.consumeSelected();
        }
        // containers come back: bowls from stews, bottles from potions + water
        const empty = eaten === I.BEETROOT_SOUP || eaten === I.VEGETABLE_STEW || eaten === I.MUSHROOM_STEW ? I.BOWL
          : isPotion(eaten) || eaten === I.WATER_BOTTLE ? I.GLASS_BOTTLE : emptyContainer(eaten);
        if (empty) {
          const left = this.inventory.add(empty, 1);
          if (left > 0) this.deps.entities.spawnDrop(this.pos.x, this.pos.y + 1, this.pos.z, empty, left);
        }
        this.applyFoodEffects(eaten);
        if (eaten === I.GOLDEN_APPLE || eaten === I.ENCHANTED_GOLDEN_APPLE) this.deps.onAdvance?.('golden_apple');
        this.eatT = 0;
        if (!isDrink(eaten)) audio.play('burp');
      }
      return;
    }
    this.eatT = 0;
    this.eating = false;

    if (this.placeCooldown > 0) return;
    if (this.landStops(held)) { this.placeCooldown = 0.4; return; }

    // bucket: scoop a water/lava source (empty) or pour a source (full)
    if (held?.id === I.BUCKET && this.tryScoopWater()) return;
    if (held?.id === I.BUCKET && this.tryScoopLava()) return;
    if (held?.id === I.WATER_BUCKET && this.tryPlaceWater()) return;
    if (held?.id === I.LAVA_BUCKET && this.tryPlaceLava()) return;
    if (held?.id === I.GLASS_BOTTLE && this.tryFillBottle()) return;
    if (held?.id === OAK_BOAT) { if (clicked) this.placeBoat(); return; }

    // an orb from an older world that found no room on the pet page
    if (held?.id === I.MOB_CATCHER_FILLED) { if (clicked) this.deps.toast('Your pet page is full. Set one free first.'); return; }

    // berry bushes are picked by hand; fans, horns and lotus pads act on their own
    if (this.target?.id === B.BERRY_BUSH && pickBerries(this.useCtx(), this.target.x, this.target.y, this.target.z)) { this.placeCooldown = 0.35; return; }
    if (held) {
      const wait = useWideItem(this.useCtx(), held.id, this.pos.y + this.eyeHeight(), this.aimDir());
      if (wait > 0) { this.placeCooldown = wait; return; }
    }

    // throwables: warp pearls teleport you where they land, snowballs knock mobs back
    if (held?.id === I.WARP_PEARL && !clicked) return;
    if (held && (held.id === I.WARP_PEARL || held.id === I.SNOWBALL || held.id === I.FIRECRACKER) && this.deps.throwItem) {
      const d = this.aimDir();
      const ey = this.pos.y + this.eyeHeight();
      this.deps.throwItem(held.id, this.pos.x + d.x * 0.4, ey + d.y * 0.4 - 0.1, this.pos.z + d.z * 0.4, d.x, d.y, d.z);
      this.placeCooldown = held.id === I.WARP_PEARL ? 1 : 0.25;
      this.deps.renderer.triggerSwing();
      audio.play('whoosh');
      if (this.mode === 'survival') this.inventory.consumeSelected();
      return;
    }

    // flint & steel: ignite an obsidian frame into a Nether portal
    if (this.target && held?.id === I.FLINT_AND_STEEL) {
      this.placeCooldown = 0.3;
      this.deps.renderer.triggerSwing();
      const t = this.target;
      const lx = t.x + t.nx, ly = t.y + t.ny, lz = t.z + t.nz;
      if (this.deps.lightPortal ? this.deps.lightPortal(lx, ly, lz) : this.tryIgnitePortal(lx, ly, lz)) {
        audio.play('ignite');
        this.damageHeldTool();
        return;
      }
      // otherwise strike a flame: TNT is lit directly, anything else catches
      // fire on the clicked face
      if (t.id === B.TNT) {
        this.deps.igniteTnt(t.x, t.y, t.z);
        this.damageHeldTool();
        return;
      }
      if (this.deps.ignite?.(t.x + t.nx, t.y + t.ny, t.z + t.nz)) {
        audio.play('ignite');
        this.damageHeldTool();
      } else {
        audio.play('fail');
      }
      return;
    }

    // fire charge: on a block it lights portals, TNT and fires like flint &
    // steel (one charge each); with nothing in reach it's hurled as a fireball
    if (held?.id === I.FIRE_CHARGE && this.placeCooldown <= 0) {
      this.placeCooldown = 0.35;
      this.deps.renderer.triggerSwing();
      if (this.target) {
        const t = this.target;
        const lx = t.x + t.nx, ly = t.y + t.ny, lz = t.z + t.nz;
        let used = false;
        if (this.deps.lightPortal ? this.deps.lightPortal(lx, ly, lz) : this.tryIgnitePortal(lx, ly, lz)) used = true;
        else if (t.id === B.TNT) { this.deps.igniteTnt(t.x, t.y, t.z); used = true; }
        else if (this.deps.ignite?.(lx, ly, lz)) used = true;
        audio.play(used ? 'fireCharge' : 'fail');
        if (used && this.mode === 'survival') this.inventory.consumeSelected();
        return;
      }
      if (this.deps.throwItem) {
        const d = this.aimDir();
        const ey = this.pos.y + this.eyeHeight();
        this.deps.throwItem(I.FIRE_CHARGE, this.pos.x + d.x * 0.5, ey + d.y * 0.5 - 0.1, this.pos.z + d.z * 0.5, d.x, d.y, d.z);
        audio.play('fireCharge');
        if (this.mode === 'survival') this.inventory.consumeSelected();
      }
      return;
    }

    // hoe: till grass/dirt into farmland
    if (this.target && heldDef?.toolInfo?.kind === 'hoe' &&
      (this.target.id === B.GRASS || this.target.id === B.DIRT) &&
      world.getBlock(this.target.x, this.target.y + 1, this.target.z) === B.AIR) {
      world.setBlock(this.target.x, this.target.y, this.target.z, B.FARMLAND);
      this.placeCooldown = 0.25;
      this.deps.renderer.triggerSwing();
      audio.dig('grass', 0.9);
      this.damageHeldTool();
      return;
    }

    // bone meal: instantly grow the targeted crop, sapling, or grass tuft
    if (this.target && held?.id === I.BONE_MEAL) {
      if (this.deps.onBoneMeal(this.target.x, this.target.y, this.target.z)) {
        this.placeCooldown = 0.2;
        this.deps.renderer.triggerSwing();
        audio.dig('grass', 0.5);
        // green sparkle from the foliage tile
        this.deps.entities.spawnBlockParticles(this.target.x, this.target.y, this.target.z, B.LEAVES, 8);
        effects.play('rising', this.target.x + 0.5, this.target.y + (this.target.id === B.GRASS ? 1 : 0), this.target.z + 0.5, { size: this.target.id === B.GRASS ? 1.3 : 0.8 });
        if (this.mode === 'survival') this.inventory.consumeSelected();
      }
      return;
    }

    if (held && this.plantedCropFor(held.id) !== 0) return; // seeds only go into farmland (see plantCrop)

    // placement
    if (!this.target || !held) return;
    // grass tufts, ferns, fire and lava give way to what you put there
    if (REPLACEABLE.has(this.target.id) && this.target.id !== held.id) {
      const t = this.target;
      this.target = { ...t, y: t.y - 1, nx: 0, ny: 1, nz: 0, id: world.getBlock(t.x, t.y - 1, t.z) };
    }
    const free = (id: number): boolean => id === B.AIR || REPLACEABLE.has(id);

    // door item: place a 2-tall door; broad face points back toward the player
    const doorHalves = doorBlocksFor(held.id);
    if (doorHalves) {
      const px = this.target.x + this.target.nx;
      const py = this.target.y + this.target.ny;
      const pz = this.target.z + this.target.nz;
      if (!free(world.getBlock(px, py, pz)) || !free(world.getBlock(px, py + 1, pz))) return; // needs headroom
      if (!isSolid(world.getBlock(px, py - 1, pz))) return; // needs a floor
      // facing: 0=-z,1=-x,2=+z,3=+x — derived from the closest cardinal yaw
      const yawDeg = ((this.yaw * 180 / Math.PI) % 360 + 360) % 360;
      const facing = (Math.round(yawDeg / 90) % 4) as DoorFacing;
      const hingeRight = this.doorHinge(px, py, pz, facing, doorHalves[0]);
      world.setBlock(px, py, pz, doorHalves[0]);
      world.setBlock(px, py + 1, pz, doorHalves[1]);
      world.doorStates.set(`${px},${py},${pz}`, { facing, open: false, hingeRight, swing: 0 });
      // reflect an already-powered plate/lever beside the freshly placed door
      this.deps.onRedstoneUpdate(px, py, pz);
      this.placeCooldown = 0.3;
      this.deps.renderer.triggerSwing();
      audio.dig(def(doorHalves[0]).sound, 0.8, 1, doorHalves[0]);
      this.deps.useDoor(px, py, pz);
      if (this.mode === 'survival') this.inventory.consumeSelected();
      return;
    }

    // bed item: place a 2-block bed — foot at the clicked cell, head extends in
    // the direction the player is facing
    if (held.id === B.BED) {
      const fx = this.target.x + this.target.nx;
      const fy = this.target.y + this.target.ny;
      const fz = this.target.z + this.target.nz;
      const yawDeg = ((this.yaw * 180 / Math.PI) % 360 + 360) % 360;
      const facing = Math.round(yawDeg / 90) % 4; // 0=-z,1=-x,2=+z,3=+x
      const dvx = facing === 1 ? -1 : facing === 3 ? 1 : 0;
      const dvz = facing === 0 ? -1 : facing === 2 ? 1 : 0;
      const hx = fx + dvx, hz = fz + dvz;
      const freeCell = (bx: number, by: number, bz: number): boolean => {
        const e = world.getBlock(bx, by, bz);
        return (free(e) || e === B.WATER) && isSolid(world.getBlock(bx, by - 1, bz));
      };
      if (!freeCell(fx, fy, fz) || !freeCell(hx, fy, hz)) return;
      if (boxIntersectsBlock(this.pos, this.box, fx, fy, fz) || boxIntersectsBlock(this.pos, this.box, hx, fy, hz)) return;
      world.setBlock(fx, fy, fz, B.BED);
      world.setBlock(hx, fy, hz, B.BED_HEAD);
      world.bedFacings.set(`${fx},${fy},${fz}`, facing);
      world.bedFacings.set(`${hx},${fy},${hz}`, facing);
      this.placeCooldown = 0.3;
      this.deps.renderer.triggerSwing();
      audio.dig('wood', 0.8);
      if (this.mode === 'survival') this.inventory.consumeSelected();
      return;
    }

    // a minecart goes onto the rail you click
    if (held.id === I.MINECART) {
      const t = this.target;
      if (RAIL_IDS.has(t.id) && this.placeCooldown <= 0) {
        this.deps.entities.spawnMinecart(t.x, t.y, t.z);
        this.placeCooldown = 0.3;
        this.deps.renderer.triggerSwing();
        audio.dig('stone', 0.8, 1, B.IRON_BLOCK);
        if (this.mode === 'survival') this.inventory.consumeSelected();
      }
      return;
    }

    if (!heldDef || (!heldDef.block && held.id !== I.REDSTONE)) return;
    // a slab laid onto the open half of the same slab fills out the whole block
    if (SLAB_IDS.has(held.id) && this.target.id === held.id) {
      const tm = world.bedFacings.get(`${this.target.x},${this.target.y},${this.target.z}`) ?? 0;
      if ((this.target.ny === 1 && tm !== 1) || (this.target.ny === -1 && tm === 1)) {
        this.mergeSlab(this.target.x, this.target.y, this.target.z, held.id);
        return;
      }
    }
    const px = this.target.x + this.target.nx;
    const py = this.target.y + this.target.ny;
    const pz = this.target.z + this.target.nz;
    const existing = world.getBlock(px, py, pz);
    if (SLAB_IDS.has(held.id) && existing === held.id) { this.mergeSlab(px, py, pz, held.id); return; }
    if (!free(existing) && existing !== B.WATER) return;
    // orientation for shaped blocks: which way the player faces, and whether the
    // click landed on the upper half of a side face (or a block's underside)
    const yawDeg = ((this.yaw * 180 / Math.PI) % 360 + 360) % 360;
    const facing = Math.round(yawDeg / 90) % 4; // 0=-z, 1=-x, 2=+z, 3=+x
    const hitY = this.pos.y + this.eyeHeight() + this.aimDir().y * this.target.dist;
    const upper = this.target.ny === -1 || (this.target.ny === 0 && hitY - this.target.y > 0.5);
    let meta = -1; // -1: no meta entry
    if (SLAB_IDS.has(held.id)) meta = upper ? 1 : 0;
    else if (STAIR_IDS.has(held.id)) meta = facing + (upper ? 4 : 0);
    else if (held.id === B.GLASS_PANE) meta = facing % 2;
    else if (RAIL_IDS.has(held.id)) {
      const get = (a: number, b: number, c: number): number => world.getBlock(a, b, c);
      const shapeAt = (a: number, b: number, c: number): number => world.bedFacings.get(`${a},${b},${c}`) ?? 0;
      meta = railShapeFor(get, shapeAt, px, py, pz, held.id === B.RAIL, facing);
    }
    else if (held.id === B.ANVIL || held.id === B.CAMPFIRE) meta = facing & 1;
    else if (held.id === B.JACK_O_LANTERN) meta = [4, 0, 5, 1][facing];
    else if (held.id >= E.TILE_LANTERN && held.id <= E.TINY_STOVE) meta = metaOf(facing, this.target.ny === -1, 0);
    else if (held.id === B.LANTERN || held.id === B.SOUL_LANTERN) {
      // hangs from a ceiling (clicked underside), otherwise stands on the floor
      const floor = isSolid(world.getBlock(px, py - 1, pz)), ceil = isSolid(world.getBlock(px, py + 1, pz));
      if (this.target.ny === -1 ? !ceil : !floor && !ceil) return;
      meta = this.target.ny === -1 || !floor ? 1 : 0;
    }

    // torch: attach to a floor (clicked top face) or to a block wall (side face)
    if (held.id === B.TORCH || held.id === B.SOUL_TORCH || held.id === B.REDSTONE_TORCH) {
      const { nx, ny, nz } = this.target;
      if (ny === 1 && isSolid(world.getBlock(px, py - 1, pz))) {
        world.torchFacings.delete(`${px},${py},${pz}`); // floor torch
      } else if ((nx !== 0 || nz !== 0) && isSolid(world.getBlock(this.target.x, this.target.y, this.target.z))) {
        const facing = nx === 1 ? 0 : nx === -1 ? 1 : nz === 1 ? 2 : 3; // wall torch
        world.torchFacings.set(`${px},${py},${pz}`, facing);
      } else {
        return; // no valid surface (e.g. a ceiling)
      }
      if (world.setBlock(px, py, pz, held.id)) {
        this.placeCooldown = 0.22; this.placed = true;
        this.deps.renderer.triggerSwing();
        audio.dig('wood', 0.7);
        if (this.mode === 'survival') this.inventory.consumeSelected();
        else this.inventory.onChange();
      } else {
        world.torchFacings.delete(`${px},${py},${pz}`);
      }
      return;
    }

    let placeId = held.id;
    if (held.id === I.REDSTONE) placeId = B.REDSTONE_WIRE;

    // plants/torches need a floor (cane and cactus may stack on themselves)
    const planted = canPlant(world, placeId, px, py, pz);
    if (planted !== null) {
      if (!planted) return;
    } else if (HANGING_PLANTS.has(placeId)) {
      // weeping vines hang from a ceiling or the end of another vine
      const above = world.getBlock(px, py + 1, pz);
      if (!isSolid(above) && above !== placeId) return;
    } else if (FLOOR_BLOCKS.has(placeId)) {
      const below = world.getBlock(px, py - 1, pz);
      const supported = isSolid(below) || (SELF_STACKING.has(placeId) && below === placeId);
      if (!supported) return;
    }
    // levers and buttons hang on the face they were placed against
    if (placeId === B.LEVER || placeId === B.WOODEN_BUTTON || placeId === B.STONE_BUTTON) {
      if (!isSolid(world.getBlock(this.target.x, this.target.y, this.target.z))) return;
    }
    // a repeater points away from the player; its state must exist before the
    // block does so the engine reads the right facing when it first evaluates it
    if (placeId === B.REPEATER) world.redstoneStates.set(`${px},${py},${pz}`, { active: false, facing, delay: 1 });
    if (placeId === B.COMPARATOR) world.redstoneStates.set(`${px},${py},${pz}`, { active: false, facing, level: 0 });
    if (placeId === B.OBSERVER) {
      // its face looks back at the player (along the nearest axis), the output points away
      const d = this.lookDir();
      const ax = Math.abs(d.x), ay = Math.abs(d.y), az = Math.abs(d.z);
      const look = ax >= ay && ax >= az ? (d.x > 0 ? 0 : 1) : ay >= az ? (d.y > 0 ? 2 : 3) : (d.z > 0 ? 4 : 5);
      world.redstoneStates.set(`${px},${py},${pz}`, { active: false, facing: look ^ 1 });
    }
    // ladders must attach to a solid block on the targeted face
    if (placeId === B.LADDER) {
      const ax = this.target.x, ay = this.target.y, az = this.target.z;
      if (!isSolid(world.getBlock(ax, ay, az))) return;
    }
    // trapdoors (vanilla): clicked on a block's side they hinge on that block,
    // in the top or bottom half by where the click landed; on a floor or a
    // ceiling they hinge on the far edge and sit bottom / top. No support needed.
    if (TRAPDOOR_IDS.has(placeId)) {
      const { nx, ny, nz } = this.target;
      const side = ny === 0;
      const tf = side ? (nz === -1 ? 0 : nx === -1 ? 1 : nz === 1 ? 2 : 3) : (facing + 2) % 4;
      const top = side ? hitY - py > 0.5 : ny === -1;
      world.doorStates.set(`${px},${py},${pz}`, { facing: tf as DoorFacing, open: false, top });
    }
    // never place inside the player's own hitbox (solid blocks only)
    // (but what slides off into its own gap may be put down at your feet)
    const off = !!this.slidesOff?.(placeId, px, py, pz);
    if (isSolid(placeId) && !off && boxIntersectsBlock(this.pos, this.box, px, py, pz)) return;
    if (isSolid(placeId) && !off && this.deps.entities.anyMobIntersecting(px, py, pz)) return;

    const pkey = `${px},${py},${pz}`;
    if (META_BLOCKS.has(placeId)) { if (meta >= 0) world.bedFacings.set(pkey, meta); else world.bedFacings.delete(pkey); }
    if (world.setBlock(px, py, pz, placeId)) {
      if (GATE_IDS.has(placeId)) world.doorStates.set(pkey, { facing: facing as DoorFacing, open: false });
      if (TRAPDOOR_IDS.has(placeId)) this.deps.onRedstoneUpdate(px, py, pz); // opens at once beside live power
      if (RAIL_IDS.has(placeId)) {
        // neighbouring rails turn / slope to join the new one
        const get = (a: number, b: number, c: number): number => world.getBlock(a, b, c);
        const shapeAt = (a: number, b: number, c: number): number => world.bedFacings.get(`${a},${b},${c}`) ?? 0;
        for (const [rx, ry, rz, rs] of railRelinks(get, shapeAt, px, py, pz)) {
          world.bedFacings.set(`${rx},${ry},${rz}`, rs);
          world.markDirty(Math.floor(rx / 16), Math.floor(rz / 16));
          this.deps.onRedstoneUpdate(rx, ry, rz);
        }
      }
      if (placeId === B.LEVER || placeId === B.WOODEN_BUTTON || placeId === B.STONE_BUTTON || placeId === B.PRESSURE_PLATE) {
        const facing = this.target.ny === -1 ? 0 : this.target.ny === 1 ? 1 : this.target.nz === -1 ? 2 : this.target.nz === 1 ? 3 : this.target.nx === -1 ? 4 : 5;
        world.redstoneStates.set(`${px},${py},${pz}`, { active: false, facing });
        this.deps.onRedstoneUpdate(px, py, pz);
      } else if (placeId === B.PISTON || placeId === B.STICKY_PISTON) {
        const d = this.lookDir();
        let facing = 2;
        if (Math.abs(d.y) > 0.7) {
          facing = d.y > 0 ? 1 : 0;
        } else {
          if (Math.abs(d.x) > Math.abs(d.z)) {
            facing = d.x > 0 ? 5 : 4;
          } else {
            facing = d.z > 0 ? 3 : 2;
          }
        }
        world.pistonFacings.set(`${px},${py},${pz}`, facing);
        this.deps.onRedstoneUpdate(px, py, pz);
      } else if (placeId === B.REDSTONE_WIRE || placeId === B.REDSTONE_LAMP) {
        this.deps.onRedstoneUpdate(px, py, pz);
      }
      this.placeCooldown = 0.22; this.placed = true;
      this.deps.renderer.triggerSwing();
      audio.dig(heldDef.sound, 0.8, 1, placeId);
      if (this.mode === 'survival') this.inventory.consumeSelected();
      else this.inventory.onChange();
    } else if (py >= CY && clicked) {
      this.deps.toast("You can't build any higher");
    }
  }

  /** The mob or cart you are looking at, if nothing solid is in the way. */
  private creatureInReach(): boolean { return this.aimedEntity() !== null; }

  /** A click on a creature or a cart: milk, ride, feed, tame, shear, trade ... */
  private useCreature(): boolean {
    const { audio } = this.deps;
    const held = this.inventory.getSelected();
    // bucket on a cow -> milk (shearing lives in EntityManager.interactMob)
    if (held?.id === I.BUCKET && this.placeCooldown <= 0) {
      const d = this.aimDir();
      const hit = this.deps.entities.raycastMobs(
        this.pos.x, this.pos.y + this.eyeHeight(), this.pos.z, d.x, d.y, d.z, 3.5,
      );
      if (hit && hit.dist < (this.target?.dist ?? 4.5) && !hit.entity.baby) {
        if (hit.entity.kind === 'cow') {
          this.swapHeldBucket(I.MILK_BUCKET);
          hit.entity.kept = true;
          this.deps.onAdvance?.('milk');
          this.placeCooldown = 0.4;
          this.deps.renderer.triggerSwing();
          audio.play('splash');
          return true;
        }
      }
    }

    // a minecart: climb in
    if (!this.riding && !this.sneaking && this.placeCooldown <= 0) {
      const d = this.aimDir();
      const ch = this.deps.entities.raycastCarts(this.pos.x, this.pos.y + this.eyeHeight(), this.pos.z, d.x, d.y, d.z, 3.5);
      if (ch && !ch.entity.ridden && ch.dist < (this.target?.dist ?? 4.5)) {
        this.placeCooldown = 0.4;
        this.mount(ch.entity);
        return true;
      }
    }

    // mob interaction: tame wolves / open villager trades (before generic use)
    if (this.placeCooldown <= 0) {
      const ad = this.aimDir();
      const hit = this.deps.entities.raycastMobs(
        this.pos.x, this.pos.y + this.eyeHeight(), this.pos.z, ad.x, ad.y, ad.z, 3.5,
      );
      if (hit && hit.dist < (this.target?.dist ?? 4.5) && (!this.sneaking || hit.entity.pet)) { // (sneaking: a pet's other answer)
        const woolly = hit.entity.kind === 'sheep' && !hit.entity.sheared;
        const res = this.deps.entities.interactMob(hit.entity, held?.id ?? 0);
        // shears clipped the fleece: wear the shears and count the milestone
        if (woolly && hit.entity.sheared) {
          this.placeCooldown = 0.4;
          this.deps.renderer.triggerSwing();
          this.damageHeldTool();
          this.deps.onAdvance?.('shear');
          return true;
        }
        if (res === 'tamed') {
          this.placeCooldown = 0.4;
          if (this.mode === 'survival') this.inventory.consumeSelected(); // consume the bone
          audio.play('level');
          this.deps.onTameWolf();
          return true;
        }
        if (res === 'sit') { this.placeCooldown = 0.3; audio.play('click'); return true; }
        if (res === 'love') {
          this.placeCooldown = 0.4;
          if (this.mode === 'survival') this.inventory.consumeSelected(); // eat the food
          audio.play('eat');
          return true;
        }
        if (res === 'saddle' || res === 'armor') {
          this.placeCooldown = 0.4;
          if (this.mode === 'survival') this.inventory.consumeSelected();
          audio.play('level');
          return true;
        }
        if (res === 'mount') {
          this.placeCooldown = 0.4;
          this.mount(hit.entity);
          return true;
        }
        if (res === 'trade') {
          this.placeCooldown = 0.4;
          this.deps.openTrade(hit.entity);
          return true;
        }
      }
    }

    return false;
  }

  /** A click on a block that does something. Doors, chests and switches want a
   *  fresh press (holding the button must not flap them); the rest may repeat. */
  private useBlock(clicked: boolean): boolean {
    const t = this.target;
    if (!t) return false;
    const { world, audio } = this.deps;
    const held = this.inventory.getSelected();
    if (GATE_IDS.has(t.id) || t.id === B.BARREL) {
      if (clicked && this.placeCooldown <= 0) this.useDecorBlock(t.x, t.y, t.z, t.id);
      return clicked || !this.holdsToUse();
    }
    if (this.useDecorBlock(t.x, t.y, t.z, t.id)) return true;
    const answers = t.id === B.TABLE || t.id === B.FURNACE || t.id === B.FURNACE_LIT || t.id === B.CHEST || t.id === B.CHEST_LOOT ||
      t.id === B.BED || t.id === B.BED_HEAD || t.id === PET_BED || t.id === B.REPEATER || t.id === B.NOTE_BLOCK || t.id === B.COMPARATOR ||
      t.id === B.DAYLIGHT_DETECTOR || t.id === B.LEVER || t.id === B.WOODEN_BUTTON || t.id === B.STONE_BUTTON || t.id === B.TNT ||
      ((DOOR_IDS.has(t.id) || TRAPDOOR_IDS.has(t.id)) && !REDSTONE_ONLY_DOORS.has(t.id));
    if (!answers) {
      if (t.id === B.RESPAWN_ANCHOR && clicked && this.placeCooldown <= 0 && this.deps.useAnchor?.(t.x, t.y, t.z, held?.id ?? 0)) {
        this.placeCooldown = 0.35;
        this.deps.renderer.triggerSwing();
        return true;
      }
      return false;
    }
    if (!clicked) return !this.holdsToUse(); // still held from opening it: don't build against it
    if (this.placeCooldown > 0) return true;
    {
      if (t.id === B.TABLE) {
        this.placeCooldown = 0.3;
        this.deps.openContainer('table', t.x, t.y, t.z);
        return true;
      }
      if (t.id === B.FURNACE || t.id === B.FURNACE_LIT) {
        this.placeCooldown = 0.3;
        this.deps.openContainer('furnace', t.x, t.y, t.z);
        return true;
      }
      if (t.id === B.CHEST || t.id === B.CHEST_LOOT) {
        this.placeCooldown = 0.3;
        this.deps.openContainer('chest', t.x, t.y, t.z);
        return true;
      }
      if (t.id === PET_BED) {
        this.placeCooldown = 0.4;
        this.deps.usePetBed?.(t.x, t.y, t.z);
        return true;
      }
      if (t.id === B.BED || t.id === B.BED_HEAD) {
        this.placeCooldown = 0.4;
        this.deps.useBed(t.x, t.y, t.z);
        return true;
      }
      // repeaters cycle their delay, note blocks step their pitch (sneak to place against them)
      if ((t.id === B.REPEATER || t.id === B.NOTE_BLOCK || t.id === B.COMPARATOR || t.id === B.DAYLIGHT_DETECTOR) &&
        !this.sneaking && this.placeCooldown <= 0 &&
        this.deps.useRedstone?.(t.x, t.y, t.z, t.id)) {
        this.placeCooldown = 0.25;
        this.deps.renderer.triggerSwing();
        return true;
      }
      if (t.id === B.LEVER) {
        const key = `${t.x},${t.y},${t.z}`;
        const state = world.redstoneStates.get(key) ?? { active: false };
        state.active = !state.active;
        world.redstoneStates.set(key, state);
        this.placeCooldown = 0.25;
        this.deps.renderer.triggerSwing();
        audio.play('click');
        this.deps.onRedstoneUpdate(t.x, t.y, t.z);
        world.markDirty(Math.floor(t.x / 16), Math.floor(t.z / 16));
        return true;
      }
      if (t.id === B.WOODEN_BUTTON || t.id === B.STONE_BUTTON) {
        const key = `${t.x},${t.y},${t.z}`;
        const state = world.redstoneStates.get(key) ?? { active: false };
        if (!state.active) {
          state.active = true;
          state.ticksLeft = buttonTicks(t.id); // stone 1 s, wood 1.5 s
          world.redstoneStates.set(key, state);
          this.placeCooldown = 0.25;
          this.deps.renderer.triggerSwing();
          audio.play('click');
          this.deps.onRedstoneUpdate(t.x, t.y, t.z);
          world.markDirty(Math.floor(t.x / 16), Math.floor(t.z / 16));
        }
        return true;
      }
      if (t.id === B.TNT) {
        this.placeCooldown = 0.4;
        this.deps.igniteTnt(t.x, t.y, t.z);
        return true;
      }
      if (t.id === B.RESPAWN_ANCHOR && this.placeCooldown <= 0 && this.deps.useAnchor?.(t.x, t.y, t.z, held?.id ?? 0)) {
        this.placeCooldown = 0.35;
        this.deps.renderer.triggerSwing();
        return true;
      }
      // doors + trapdoors toggle on use (iron ones only answer to redstone)
      if ((DOOR_IDS.has(t.id) || TRAPDOOR_IDS.has(t.id)) && !REDSTONE_ONLY_DOORS.has(t.id)) {
        const wasOpen = TRAPDOOR_IDS.has(t.id)
          ? world.isTrapdoorOpen(t.x, t.y, t.z)
          : !!world.doorStateAt(t.x, t.y, t.z)?.open;
        if (world.toggleDoor(t.x, t.y, t.z) || TRAPDOOR_IDS.has(t.id)) {
          this.placeCooldown = 0.3;
          this.deps.renderer.triggerSwing();
          audio.play(wasOpen ? 'doorClose' : 'doorOpen');
          this.deps.useDoor(t.x, t.y, t.z);
          return true;
        }
      }
    }

    return true;
  }

  /** Is the item in hand one you hold the button for (a bow, a shield, a meal)? */
  private holdsToUse(): boolean { return this.touchHoldUses(); }

  /** Sow wheat, carrots, potatoes, beetroot ... on the farmland you look at. */
  private plantCrop(): boolean {
    const { world, audio } = this.deps;
    const t = this.target, held = this.inventory.getSelected();
    const crop = held ? this.plantedCropFor(held.id) : 0;
    if (!t || !crop || t.id !== B.FARMLAND || t.ny !== 1 || world.getBlock(t.x, t.y + 1, t.z) !== B.AIR) return false;
    if (this.placeCooldown > 0) return true;
    world.setBlock(t.x, t.y + 1, t.z, crop);
    this.placeCooldown = 0.22;
    this.deps.renderer.triggerSwing();
    audio.dig('grass', 0.6);
    if (this.mode === 'survival') this.inventory.consumeSelected();
    this.deps.onPlantSeed();
    return true;
  }

  /** Vanilla hinge side for a door placed at (px, py, pz) by a player facing
   *  `facing`: mirror a door of the same kind beside it (a double door), else
   *  hinge on the side with more full blocks, else on the half of the cell the
   *  click landed in. True = hinge on the placer's right. */
  private doorHinge(px: number, py: number, pz: number, facing: number, lower: number): boolean {
    const { world } = this.deps;
    const STEP = [[0, -1], [-1, 0], [0, 1], [1, 0]]; // 0=-z, 1=-x, 2=+z, 3=+x
    const [lx, lz] = STEP[(facing + 1) % 4]; // counter-clockwise = player's left
    const [rx, rz] = STEP[(facing + 3) % 4]; // clockwise = right
    const full = (x: number, y: number, z: number): number => {
      const id = world.getBlock(x, y, z);
      return isSolid(id) && !SHAPED.has(id) ? 1 : 0;
    };
    const i = -full(px + lx, py, pz + lz) - full(px + lx, py + 1, pz + lz) +
      full(px + rx, py, pz + rz) + full(px + rx, py + 1, pz + rz);
    const doorLeft = world.getBlock(px + lx, py, pz + lz) === lower;
    const doorRight = world.getBlock(px + rx, py, pz + rz) === lower;
    if ((doorLeft && !doorRight) || i > 0) return true;
    if ((doorRight && !doorLeft) || i < 0) return false;
    // the click point: which half of the doorway (across the player's view)
    const t = this.target!;
    const d = this.aimDir();
    const hx = this.pos.x + d.x * t.dist - px, hz = this.pos.z + d.z * t.dist - pz;
    const [fx, fz] = STEP[facing];
    const left = (fx >= 0 || hz >= 0.5) && (fx <= 0 || hz <= 0.5) && (fz >= 0 || hx <= 0.5) && (fz <= 0 || hx >= 0.5);
    return !left;
  }

  /** Loose an arrow based on how long the bow was drawn. */
  private fireBow(): void {
    const charge = Math.min(1, this.bowCharge / 0.9);
    if (charge >= 0.15) this.shoot(charge, this.lookDir());
  }
  /** Loose an arrow, drawn this far (0..1): false when there is none. (In a rift: folk/arms.ts) */
  shoot(charge: number, d: Vec3): boolean {
    if (this.mode === 'survival' && !this.inventory.removeOne(I.ARROW)) return false;
    const ey = this.pos.y + this.eyeHeight();
    const power = enchLevel(this.inventory.getSelected(), 'power');
    const shot = this.deps.entities.shootArrow(
      'player',
      this.pos.x + d.x * 0.4, ey + d.y * 0.4 - 0.05, this.pos.z + d.z * 0.4,
      d.x, d.y, d.z,
      14 + 36 * charge,
      Math.ceil((2 + 7 * charge) * (power > 0 ? 1 + 0.25 * (power + 1) : 1)),
    );
    if (this.heldId() === N.GLASS_BOW) shot.glass = 1;
    this.deps.renderer.triggerSwing();
    this.damageHeldTool();
    return true;
  }

  /** Two halves of the same slab make the full block. */
  private mergeSlab(x: number, y: number, z: number, slab: number): void {
    const world = this.deps.world;
    const full = slabFullBlock(slab);
    if (isSolid(full) && boxIntersectsBlock(this.pos, this.box, x, y, z)) return;
    world.bedFacings.delete(`${x},${y},${z}`);
    if (!world.setBlock(x, y, z, full)) return;
    this.placeCooldown = 0.22;
    this.deps.renderer.triggerSwing();
    this.deps.audio.dig(def(slab).sound, 0.8, 1, full);
    if (this.mode === 'survival') this.inventory.consumeSelected();
    else this.inventory.onChange();
  }

  private plantedCropFor(id: number): number {
    if (id === I.PUMPKIN_SEEDS) return B.PUMPKIN_STEM;
    if (id === I.MELON_SEEDS) return B.MELON_STEM;
    if (id === I.SEEDS) return B.WHEAT_0;
    if (id === I.CARROT) return B.CARROT_0;
    if (id === I.POTATO) return B.POTATO_0;
    if (id === I.BEETROOT_SEEDS) return B.BEETROOT_0;
    return 0;
  }

  /** Left mouse press: try attacking an entity first; swing regardless.
   *  Vanilla 1.9 combat: a swing's strength recharges over the held item's
   *  attack cooldown, crits need a charged swing, a charged sword sweeps
   *  nearby mobs, and a sprinting hit knocks harder. */
  onLeftClick(): void {
    if (this.deps.isUIOpen() || this.dead || !this.deps.input.active) return;
    if (this.rules?.swing()) return;
    if (this.strike.early()) return;
    this.deps.renderer.triggerSwing();
    const charge = this.attackCharge();
    this.attackTimer = 0;
    const d = this.aimDir();
    const ey = this.pos.y + this.eyeHeight();
    const blockDist = this.target?.dist ?? Infinity;
    const ent = this.deps.entities;
    const hit = this.strike.aim(d);
    if (!hit) this.strike.missed();
    const cart = ent.raycastCarts(this.pos.x, ey, this.pos.z, d.x, d.y, d.z, 3.5);
    if (cart && cart.entity !== this.riding && cart.dist < blockDist && (!hit || cart.dist < hit.dist)) {
      ent.hitCart(cart.entity, this.mode === 'creative');
      return;
    }
    if (hit && hit.entity !== this.riding && hit.dist < blockDist) {
      const target = hit.entity;
      const heldId = this.heldId();
      // Sharpness (+0.5 per level +0.5) and Strength (+3 per level) add to the base hit
      const sharp = enchLevel(this.inventory.getSelected(), 'sharpness');
      const might = this.effects.get('strength');
      let dmg = (attackDamage(heldId) + (sharp > 0 ? 0.5 * sharp + 0.5 : 0) + (might ? 3 * (might.amp + 1) : 0)) * attackStrength(charge);
      // critical hit: a charged swing while falling (mid-air, descending) deals +50%
      const crit = charge > 0.9 && !this.onGround && this.vel.y < -0.15 && !this.flying &&
        !this.onLadder && !this.swimming;
      if (crit) dmg *= 1.5;
      if (charge > 0.9 && isRiftArm(heldId)) dmg *= abroadDamage(heldId, target);
      dmg = Math.max(1, Math.round(dmg));
      // hurt immunity: a repeat hit inside the window only deals what it exceeds
      const last = this.lastHits.get(target);
      if (last && this.clock - last.t < MOB_IFRAMES) {
        if (dmg <= last.dmg) { this.deps.audio.play('whoosh'); return; }
        const extra = dmg - last.dmg;
        last.dmg = dmg;
        dmg = extra;
      } else {
        this.lastHits.set(target, { t: this.clock, dmg });
      }
      this.strike.met();
      const hp = target.hp, dash = this.sprinting;
      ent.hurt(target, dmg, d.x, d.z, this, crit);
      // (nothing stops or shakes for a blow that did nothing)
      const told = target.dead || target.hp < hp;
      if (told) this.heldBlow.struck(target, hp - Math.max(0, target.hp));
      if (told) this.strike.landed(target, charge, crit, d, dash);
      if (crit && told) {
        ent.spawnCritParticles(target.pos.x, target.pos.y + target.box.h * 0.6, target.pos.z);
        this.deps.onAdvance?.('critical');
      }
      if (charge > 0.9 && isRiftArm(heldId)) abroadHit(heldId, ent, this.deps.world, told ? target : null, { x: this.pos.x, y: ey, z: this.pos.z }, d);
      // sprint-hit: extra knockback, and the sprint ends (vanilla)
      const kb = Math.hypot(d.x, d.z) || 1;
      const knock = enchLevel(this.inventory.getSelected(), 'knockback');
      if (knock > 0 && charge > 0.5) {
        target.vel.x += (d.x / kb) * 4 * knock;
        target.vel.z += (d.z / kb) * 4 * knock;
      }
      if (this.sprinting && charge > 0.9) {
        target.vel.x += (d.x / kb) * 5;
        target.vel.z += (d.z / kb) * 5;
        this.sprinting = false;
      } else if (charge > 0.9 && !crit && this.onGround && heldId !== 0 && hasDef(heldId) && def(heldId).toolInfo?.kind === 'sword') {
        this.sweep(target, d.x / kb, d.z / kb);
      }
      this.addExhaustion(0.1);
      // weapons wear one point per hit; tools swung as weapons wear two
      const kind = heldId && hasDef(heldId) ? def(heldId).toolInfo?.kind : undefined;
      this.damageHeldTool();
      if (kind && kind !== 'sword' && this.heldId() === heldId) this.damageHeldTool();
    } else if (!this.target && (!hit || hit.entity === this.riding)) {
      if (charge > 0.9 && isRiftArm(this.heldId())) abroadHit(this.heldId(), ent, this.deps.world, null, { x: this.pos.x, y: ey, z: this.pos.z }, d);
      // swung at empty air (nothing to break, nothing to hit) — a soft swish
      this.deps.audio.play('whoosh');
    }
  }

  /** Sword sweep: brush the mobs crowding the one you struck. Pets, tamed
   *  animals and villagers are spared. */
  private sweep(primary: Entity, dx: number, dz: number): void {
    const ent = this.deps.entities;
    effects.cut(this.pos.x, this.pos.y + this.eyeHeight() - 0.5 + this.lookDir().y * 1.9, this.pos.z, dx, dz);
    let swept = false;
    for (const m of ent.entities) {
      if (m === primary || m.dead || !ent.isMob(m) || m.tamed || m.kind === 'villager' || m === this.riding) continue;
      const ox = m.pos.x - primary.pos.x, oz = m.pos.z - primary.pos.z;
      if (Math.hypot(ox, oz) > 1.6 || Math.abs(m.pos.y - primary.pos.y) > 1) continue;
      if (Math.hypot(m.pos.x - this.pos.x, m.pos.z - this.pos.z) > 4) continue;
      ent.hurt(m, 1, dx + ox * 0.5, dz + oz * 0.5, this);
      swept = true;
    }
    if (swept) this.deps.audio.play('whoosh');
  }

  // --- health & hunger (20 Hz tick) -------------------------------------------

  tick(dts: number): void {
    if (this.mode === 'creative') {
      this.hp = 20;
      this.hunger = 20;
      this.air = 20;
      return;
    }
    if (this.dead) return;

    // drowning: lose a half-bubble every 0.75s underwater, then 1 dmg/s
    // (Water Breathing stops it; Respiration stretches each breath)
    if (this.underwaterEye() && !this.effects.has('water_breathing') && !this.deps.entities.pets.carp.breathes()) {
      this.airT += dts;
      if (this.airT >= 0.75 * (1 + enchLevel(this.inventory.armor[ARMOR_HEAD], 'respiration'))) {
        this.airT = 0;
        if (this.air > 0) this.air--;
      }
      if (this.air <= 0) {
        this.drownT += dts;
        if (this.drownT >= 1) {
          this.drownT = 0;
          this.damage(2, undefined, 'Drowned##death');
        }
      }
    } else {
      this.air = 20;
      this.airT = 0;
      this.drownT = 0;
    }

    // status effects count down; Regeneration heals, Hunger burns exhaustion
    for (const [id, ef] of this.effects) {
      ef.t -= dts;
      if (ef.t <= 0) {
        this.effects.delete(id);
        if (id === 'absorption') this.absorb = 0;
      }
    }
    const regen = this.effects.get('regeneration');
    if (regen) {
      this.regenEffT += dts;
      const period = 2.5 / (1 << Math.min(4, regen.amp)); // II heals twice as often
      if (this.regenEffT >= period) {
        this.regenEffT = 0;
        if (this.hp < 20) this.hp = Math.min(20, this.hp + 1);
      }
    } else {
      this.regenEffT = 0;
    }
    const hungerFx = this.effects.get('hunger');
    if (hungerFx) this.addExhaustion(0.1 * (hungerFx.amp + 1) * dts);
    // Wither: a point of damage every 2 s (twice as often per level), and
    // unlike poison it can kill
    const wither = this.effects.get('wither');
    if (wither) {
      this.witherEffT += dts;
      // (held while a fresh hit's immunity window would swallow the point)
      if (this.witherEffT >= 2 / (1 << Math.min(4, wither.amp)) && this.hurtCooldown <= 0) {
        this.witherEffT = 0;
        this.damage(1, undefined, 'Withered away');
      }
    } else {
      this.witherEffT = 0;
    }
    // Poison: a point every 1.25 s, but it never takes the last one
    const poison = this.effects.get('poison');
    if (poison) {
      this.poisonEffT += dts;
      if (this.poisonEffT >= 1.25 / (1 << Math.min(4, poison.amp)) && this.hurtCooldown <= 0) {
        this.poisonEffT = 0;
        if (this.hp > 1) this.damage(1, undefined, 'Poisoned');
      }
    } else {
      this.poisonEffT = 0;
    }

    // exhaustion drains the hidden saturation buffer before the hunger bar
    while (this.exhaustion >= 4) {
      this.exhaustion -= 4;
      if (this.saturation > 0) this.saturation = Math.max(0, this.saturation - 1);
      else this.hunger = Math.max(0, this.hunger - 1);
    }

    // natural regeneration (vanilla 1.11+): a full, well-fed bar heals fast
    // (every half second, paid from saturation); 18+ hunger heals slowly
    if (this.hp < 20 && this.hunger >= 20 && this.saturation > 0) {
      this.regenT += dts;
      if (this.regenT >= 0.5) {
        this.regenT = 0;
        this.hp = Math.min(20, this.hp + 1);
        this.addExhaustion(Math.min(this.saturation, 6));
      }
    } else if (this.hp < 20 && this.hunger >= 18) {
      this.regenT += dts;
      if (this.regenT >= 4) {
        this.regenT = 0;
        this.hp = Math.min(20, this.hp + 1);
        this.addExhaustion(6);
      }
    } else {
      this.regenT = 0;
    }


    if (this.hunger <= 0) {
      this.starveT += dts;
      if (this.starveT >= 4) {
        this.starveT = 0;
        if (this.hp > 2) this.damage(1, undefined, 'Starved to death');
      }
    } else {
      this.starveT = 0;
    }
  }

  addExhaustion(amount: number): void {
    if (this.mode === 'survival') this.exhaustion += amount;
  }

  /** Hurt the player; true when the blow landed (not creative, not inside the
   *  hurt-immunity window, not shrugged off by Fire Resistance or a shield). */
  damage(amount: number, source?: Entity, why?: string | Msg): boolean {
    const cause = typeof why === 'object' ? why.t : why; // the English source, for the rules below
    if (this.mode === 'creative' || this.dead || this.untouchable) return false;
    if (this.hurtCooldown > 0) return false;
    // Fire Resistance shrugs off lava, magma and fireballs entirely
    if (this.effects.has('fire_resistance') && cause && /lava|magma|fireball|flames|burn/i.test(cause)) return false;
    // a raised shield turns aside melee from the front, projectiles and blasts
    if (this.isBlocking() && this.shieldCovers(source, cause)) {
      this.hurtCooldown = 0.5;
      this.shieldKnockT = 0.15;
      this.wearShield(amount);
      this.deps.onAdvance?.('shield_block');
      this.deps.audio.play('arrowHit');
      const d = this.lookDir();
      effects.play('block', this.pos.x + d.x * 1.3, this.pos.y + this.eyeHeight() - 0.2 + d.y * 1.3, this.pos.z + d.z * 1.3);
      if (source) this.deps.entities.onOwnerHurt(source);
      return false;
    }
    this.hurtCooldown = 0.5;
    if (why) this.lastDamageCause = why;
    // pets retaliate against whatever just hurt their owner
    if (source) this.deps.entities.onOwnerHurt(source);
    // armor absorbs a share of the blow (MC: 4% per defense point, capped at 80%)
    // and each worn piece loses a point of durability.
    const ap = cause && UNARMOURED.test(cause) ? 0 : this.inventory.armorPoints();
    if (ap > 0) {
      amount = Math.max(0, Math.round(amount * (1 - Math.min(20, ap) * 0.04)));
      // netherite toughness: each worn piece turns aside a further 4%
      let neth = 0;
      for (const s of this.inventory.armor) if (s && def(s.id).name.startsWith('netherite_')) neth++;
      if (neth) amount = Math.max(0, Math.round(amount * (1 - neth * 0.04)));
      this.damageArmor();
    }
    // Protection: each level on each worn piece shaves another 4% (cap 80%)
    let prot = 0;
    for (const s of this.inventory.armor) prot += enchLevel(s, 'protection');
    if (prot > 0 && cause !== 'Starved to death' && cause !== 'Fell out of the world') {
      amount = Math.max(0, Math.round(amount * (1 - Math.min(20, prot) * 0.04)));
    }
    // Resistance: 20% less per level
    const res = this.effects.get('resistance');
    if (res) amount = Math.max(0, Math.round(amount * (1 - Math.min(1, 0.2 * (res.amp + 1)))));
    // Absorption hearts soak up damage before real health
    if (this.absorb > 0 && amount > 0) {
      const soak = Math.min(this.absorb, amount);
      this.absorb -= soak;
      amount -= soak;
    }
    this.addExhaustion(0.1);
    this.hp = Math.max(0, this.hp - amount);
    this.deps.audio.play('hurt');
    // the view answers: a blast shakes it, any other blow tips the head away
    if (!source && cause && /blown|game design|fireball/i.test(cause)) {
      this.shakeT = this.shakeDur = 0.45;
      this.shakeMag = Math.min(0.5, 0.14 + amount * 0.04);
    } else {
      const from = source ? Math.atan2(this.pos.x - source.pos.x, this.pos.z - source.pos.z) : this.yaw;
      this.view.hurt = { yaw: from, k: Math.min(1, amount / 8) };
    }
    document.getElementById('vignette')?.classList.remove('flash');
    void document.getElementById('vignette')?.offsetWidth;
    document.getElementById('vignette')?.classList.add('flash');
    if (source || !(cause && UNARMOURED.test(cause))) this.gear?.struck();
    if (this.hp <= 0) {
      this.dead = true;
      this.deps.audio.play('death');
      this.cancelBreaking();
      this.deps.onDeath();
    }
    return true;
  }

  /** Does the raised shield cover this hit? Melee must come from in front;
   *  arrows, fireballs and explosions are met head-on and always blocked. */
  private shieldCovers(source: Entity | undefined, cause: string | undefined): boolean {
    if (source) {
      const d = this.lookDir();
      const tx = source.pos.x - this.pos.x, tz = source.pos.z - this.pos.z;
      return d.x * tx + d.z * tz > 0;
    }
    return !!cause && /shot|fireball|blown|phantom/i.test(cause);
  }

  /** A blocked blow chips the shield: 1 + the damage it stopped. */
  private wearShield(amount: number): void {
    const sel = this.inventory.selected;
    const s = this.inventory.slots[sel];
    if (!s || s.id !== I.SHIELD) return;
    const max = def(I.SHIELD).durability ?? 336;
    s.dur = (s.dur ?? max) - (amount >= 3 ? 1 + Math.floor(amount) : 1);
    if (s.dur <= 0) {
      this.inventory.slots[sel] = null;
      this.deps.audio.play('snap');
      this.deps.toast(m('Your {item} broke!', { item: m(def(I.SHIELD).label) }));
    }
    this.inventory.onChange();
  }

  applyKnockback(dx: number, dz: number, power: number): void {
    if (this.shieldKnockT > 0) power *= 0.3; // the shield took the brunt
    const len = Math.hypot(dx, dz) || 1;
    this.vel.x += (dx / len) * power;
    this.vel.z += (dz / len) * power;
    this.vel.y = Math.max(this.vel.y, 4.5);
  }

  respawn(spawn: Vec3): void {
    if (this.riding) this.dismount(false);
    this.pos = { ...spawn };
    this.vel = { x: 0, y: 0, z: 0 };
    this.hp = 20;
    this.hunger = 20;
    this.saturation = 5;
    this.air = 20;
    this.exhaustion = 0;
    this.fireT = 0;
    this.clearEffects();
    this.fallDist = 0;
    this.gliding = false;
    this.rocketT = 0;
    this.dead = false;
    this.flying = false;
    this.lastDamageCause = '';
    this.shakeT = 0;
    this.view = noEvents();
  }

  serialize(): PlayerSave {
    return {
      x: this.pos.x, y: this.pos.y, z: this.pos.z,
      pitch: this.pitch, yaw: this.yaw,
      health: this.hp, hunger: this.hunger,
      flying: this.flying,
      saturation: this.saturation,
      absorb: this.absorb,
      effects: this.effectList().map(({ id, amp, t, total }) => ({ id, amp, t, total })),
      xpLevel: this.xpLevel,
      xpProgress: this.xpProgress,
      ...(this.lastDeath ? { lastDeath: { ...this.lastDeath } } : {}),
    };
  }

  load(p: PlayerSave): void {
    this.pos = { x: p.x, y: p.y, z: p.z };
    this.pitch = p.pitch;
    this.yaw = p.yaw;
    this.hp = p.health;
    this.hunger = p.hunger;
    this.flying = !!p.flying;
    // older saves predate saturation/effects: start with vanilla's spawn buffer
    this.saturation = Math.max(0, Math.min(this.hunger, p.saturation ?? 5));
    this.effects.clear();
    for (const e of p.effects ?? []) {
      if (e.id in EFFECT_LABELS && e.t > 0) {
        this.effects.set(e.id as EffectId, { amp: e.amp | 0, t: e.t, total: e.total || e.t });
      }
    }
    this.absorb = this.effects.has('absorption') ? Math.max(0, p.absorb ?? 0) : 0;
    this.xpLevel = Math.max(0, p.xpLevel ?? 0) | 0;
    this.xpProgress = Math.max(0, Math.min(0.999, p.xpProgress ?? 0));
    this.lastDeath = p.lastDeath ? { ...p.lastDeath } : null;
    // loading a world counts as arriving where you stand: a save made right
    // after coming through a portal must not carry you straight back
    this.portalExitPending = true;
    this.portalTimer = 0;
  }
}
