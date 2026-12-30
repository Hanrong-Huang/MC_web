// Application boot: main menu <-> game session orchestration, the render loop
// with a uniform 20 Hz logic tick, day/night cycle, chunk meshing budget,
// pointer-lock state machine, and save/load via IndexedDB.

import './style.css';
import * as THREE from 'three';
import { Atlas } from './engine/Textures';
import { World } from './engine/World';
import type { DoorState } from './engine/World';
import { GEN_VERSION } from './engine/WorldGenerator';
import { Renderer } from './engine/Renderer';
import { Player, GameMode } from './engine/Player';
import { Input } from './engine/Input';
import { EntityManager } from './engine/EntityManager';
import { AudioEngine } from './engine/Audio';
import type { AmbientEnv } from './engine/Audio';
import { TouchControls, isTouchDevice, touchUI, onInputMode, initInputMode, armFullscreen, needsHomeScreen } from './ui/TouchControls';
import { TouchTutorial, tutorialSeen } from './ui/TouchTutorial';
import { showProblem, webglProblem } from './ui/Problem';
import { HUD, ContainerView, recordWorldMeta, readWorldMeta } from './ui/HUD';
import { StatusHUD } from './ui/StatusHUD';
import { Hints } from './ui/Hints';
import type { LoadColumn } from './ui/LoadingScreen';
import { SaveDB, SaveState, ChestSave, FurnaceSave, exportWorld, importWorld } from './engine/Persistence';
import type { BlockEntitySave, SlotData } from './engine/Persistence';
import { FurnaceState, ChestState } from './engine/Inventory';
import type { BlockEntity } from './engine/Inventory';
import type { Slot } from './engine/Inventory';
import { buildChunkGeometry } from './engine/Mesher';
import type { GeoArrays, MeshDoor, MeshRedstone } from './engine/Mesher';
import { chunkGeometryFromArrays } from './engine/Renderer';
import type { MeshJob, MeshChunkSnap } from './engine/mesh-worker';
import { chunkKey, CX, CY, CZ } from './engine/Chunk';
import { B, I, GRAVITY_BLOCKS, FLOOR_BLOCKS, SELF_STACKING, HANGING_PLANTS, def, hasDef, isSolid, mobLabel, CAPTURABLE, ID_LIMIT, canHarvest } from './engine/Blocks';
import { Canopy, isLog, leafDrops, orphanLeaves } from './engine/Canopy';
import { LEAF_BLOCKS, SHAPED, META_BLOCKS, FENCE_IDS, GATE_IDS, VINE_BLOCKS, vineDrops, shapeBoxes, connectsTo, enchantLabel, isWet, plantSupported } from './engine/Blocks';
import { tickWidePlant, boneMealWide, WIDE_LOOT } from './engine/WideWorld';
import { DOOR_LOWERS, DOOR_UPPERS, doorItemFor, RAIL_IDS } from './engine/Blocks';
import { craftRemainders } from './engine/Inventory';
import { ExperienceOrbs, XpBar } from './engine/Experience';
import { Throwables } from './engine/Throwables';
import { Campfires } from './engine/Campfires';
import { fillNetherChest } from './engine/NetherStructures';
import { MapOverlay } from './ui/MapOverlay';
import { Weather } from './engine/Weather';
import { getControls, setControls } from './engine/ControlsSettings';
import { AdvancementTracker } from './engine/Advancements';
import { FireSystem } from './engine/Fire';
import { waterFX } from './engine/WaterFX';
import { NetherController } from './engine/NetherController';
import type { Entity } from './engine/EntityManager';
import { Redstone } from './engine/Redstone';
import { Action, actionsFor, bindingFor, keyLabel } from './engine/Keybinds';
import { NetClient } from './net/NetClient';
import { NetSync } from './net/NetSync';
import { RemotePlayers } from './net/RemotePlayers';
import type { ServerMsg, Pose, PlayerSave, NetAction, Dim } from './net/protocol';
import { Chat } from './ui/Chat';

const DAY_LENGTH = 1200; // 20 real minutes
const SAVE_VERSION = 2;
const AUTOSAVE_SECONDS = 60;
const INTRO_TIME = 1.9; // camera sweep from above into the player's eyes after loading

type GameUIState = 'loading' | 'playing' | 'paused' | 'container' | 'dead' | 'sleeping' | 'chat';

/** An item or block id from a typed name: its registry name ("diamond_sword",
 *  "minecraft:" prefix allowed) or its label ("Diamond Sword"); -1 if none. */
function itemIdByName(raw: string): number {
  const want = raw.toLowerCase().replace(/^minecraft:/, '').replace(/[\s-]+/g, '_');
  let byLabel = -1;
  for (let i = 1; i < ID_LIMIT; i++) {
    if (!hasDef(i)) continue;
    const d = def(i);
    if (d.name === want) return i;
    if (byLabel < 0 && d.label.toLowerCase().replace(/[\s-]+/g, '_') === want) byLabel = i;
  }
  return byLabel;
}

class Game {
  private app: App;
  private slot: string;
  private world: World;
  private renderer: Renderer;
  private player = new Player();
  private input: Input;
  private entities: EntityManager;
  private redstone!: Redstone;
  /** dimension the redstone tick queue belongs to */
  private redstoneDim = '';
  private hud: HUD;
  private audio: AudioEngine;
  private atlas: Atlas;

  private state: GameUIState = 'loading';
  /** Opening an in-game overlay intentionally releases pointer lock; its
   *  resulting event must not be interpreted as an Esc/pause request. */
  private suppressPauseOnUnlock = false;
  private container: ContainerView | null = null;
  private containerPos: string | null = null;
  /** Multiplayer dimension whose server lease protects containerPos. */
  private containerDim: Dim | null = null;
  /** Only one asynchronous multiplayer container-open request at a time. */
  private openingContainer: string | null = null;
  /** Coalesces inventory persistence into a microtask; an immediate container
   *  commit increments this value and cancels the queued duplicate. */
  private inventorySaveGeneration = 0;
  private tradeVillager: Entity | null = null;
  private dayTime = 0.1; // mid-morning, fully lit
  private tickAcc = 0;
  private elapsed = 0;
  private lastFrame = 0;
  private fps = 60;
  private meshMs = 0;       // EMA of meshing cost per chunk (ms), for the debug overlay
  private meshPerFrame = 0; // chunks meshed in the last frame
  private meshWorker: Worker | null = null;
  private meshWorkerTried = false;
  private meshJobId = 0;
  private meshInFlight = new Set<string>(); // chunk keys being meshed off-thread
  /** chunk key -> Chunk.version the mesh worker holds a copy of */
  private meshSent = new Map<string, number>();
  /** minimap biome tints per 8x8-block cell (hashed key) */
  private minimapTints = new Map<number, [number, number, number]>();
  private raf = 0;
  private disposed = false;
  /** bed respawn point, if set */
  private spawnPoint: { x: number; y: number; z: number } | null = null;
  /** bed the player is lying in (drives the sleeping camera), else null */
  private sleepBed: { cx: number; cz: number; y: number; yaw: number } | null = null;
  private sleepT = 0;
  private sleepSkipped = false;
  private sleepHp = 20;
  private camBob = 0;
  private lastSelected = -1;
  private lastHeldId = -1;
  private lastHeldMob: string | undefined = undefined;
  /** block positions whose supports must be re-checked (sand falls, torches pop) */
  private supportQueue = new Set<string>();
  private autosaveT = 0;
  /** the save in flight (autosave / Save / Save & Quit), if any */
  private saving: Promise<boolean> | null = null;
  private weather!: Weather;
  private adv = new AdvancementTracker();
  private survivedNight = false;
  private nightsAwake = 0;
  private phantomSpawnT = 0;
  private wasNight = false;
  private minimapT = 0;
  private wasRiding = false;
  private wasUnderwater = false;
  private touch: TouchControls | null = null;
  private touchVisible = false;
  private tutorial: TouchTutorial | null = null;
  private infoT = 0;
  /** the browser took the graphics context away: rendering and thumbnails wait */
  private glLost = false;
  private unsubInputMode: (() => void) | null = null;
  private ambientPT = 0;
  /** golden hearts, effect badges, attack meter, spyglass vignette */
  private status: StatusHUD;
  private hints: Hints;
  private hintT = 0;
  /** seconds since this world was opened */
  private worldT = 0;
  private veteran = false;
  private diedNow = false;
  private wasScoping = false;
  /** spreading fires (flint & steel, lightning) */
  private fire!: FireSystem;
  private fireAcc = 0;
  private mobBurnAcc = 0;
  /** seconds into the post-loading camera sweep (>= INTRO_TIME: done) */
  private introT = 99;
  /** play time banked in earlier sessions (title-card stat) */
  private playSecBase = 0;
  /** whole days elapsed, counted as dayTime wraps (title-card stat) */
  private worldDays = 0;
  /** experience orbs + the bar above the hotbar */
  private xpOrbs!: ExperienceOrbs;
  private xpBar = new XpBar();
  private lastKilledKind = '';
  /** warp pearls + snowballs in flight */
  private throwables!: Throwables;
  /** food cooking on campfires */
  private campfires = new Campfires();
  /** Nether pass: biome air, portal sheets + travel, respawn anchor, portal compass */
  private nether!: NetherController;
  private campfireHurtT = 0;
  /** explorer map + recovery compass overlays */
  private mapOverlay: MapOverlay;
  /** chat log + input and the player list (Tab) */
  private chat: Chat;
  /** multiplayer: the server connection, block sync and other players (null in single player) */
  private net: NetClient | null;
  private sync: NetSync | null = null;
  private remotes: RemotePlayers | null = null;
  private poseT = 0;
  private lastPoseKey = '';
  private swingCount = 0;
  /** multiplayer sleep: the server said everyone is in bed, the night may skip */
  private netNightSkip = false;
  private sleepersNote = '';
  /** single-player /sethome spot (multiplayer homes live on the server) */
  private home: { x: number; y: number; z: number; dim: Dim } | null = null;
  /** the seed's spawn point, worked out once (for /spawn) */
  private seedSpawn: { x: number; y: number; z: number } | null = null;

  constructor(app: App, slot: string, save: SaveState | null, fresh: { seed: number; mode: GameMode } | null, net: NetClient | null = null) {
    this.app = app;
    this.net = net;
    this.chat = new Chat(app.root);
    app.hud.multiplayer = !!net;
    this.slot = slot;
    this.hud = app.hud;
    this.audio = app.audio;
    this.atlas = app.atlas;
    this.status = new StatusHUD(app.root);
    this.hints = new Hints(app.root);
    this.veteran = !!save;
    this.mapOverlay = new MapOverlay(app.root, app.atlas);

    const seed = save ? save.seed : fresh!.seed;
    // a world keeps the terrain generator it was created with; multiplayer
    // worlds are shared with every client, so they stay on version 1
    this.world = new World(seed, net ? 1 : save ? save.genV ?? 1 : GEN_VERSION);
    this.world.viewDist = this.hud.settings.view;
    this.renderer = new Renderer(app.root, this.atlas);
    this.watchGraphics();
    this.renderer.setViewDistance(this.world.viewDist);
    this.renderer.blockAt = (x, y, z) => this.world.getBlock(x, y, z); // outline shape
    this.input = new Input(this.renderer.canvas);
    if (net) {
      this.sync = new NetSync(this.world, net, {
        ignite: (x, y, z) => { this.fire.ignite(x, y, z); return this.world.getBlock(x, y, z) === B.FIRE; },
        redstoneUpdate: (x, y, z) => this.triggerRedstoneUpdate(x, y, z),
      });
      this.remotes = new RemotePlayers(this.renderer.scene, this.atlas);
      this.world.onChunkInstalled = (cx, cz) => this.sync?.onChunkInstalled(cx, cz);
      // count arm swings so other players see each one
      const swing = this.renderer.triggerSwing.bind(this.renderer);
      this.renderer.triggerSwing = () => { this.swingCount++; swing(); };
    }
    this.entities = new EntityManager(this.renderer.scene, this.world, this.atlas, this.audio);
    // multiplayer: mobs, animals, drops, arrows, TNT and carts are shared by ownership
    if (net) this.entities.net = { myId: net.id, myName: net.name, send: (m) => net.send(m) };
    this.entities.canDestroyBlock = (x, y, z) =>
      !this.sync?.isContainerProtected(this.world.dimension, `${x},${y},${z}`);
    this.entities.setPlayer(this.player);
    waterFX.attach(this.renderer.scene, this.world, this.audio);
    this.entities.onKill = (kind) => {
      if (CAPTURABLE.has(kind)) this.adv.unlock('kill_mob'); // every monster
      this.lastKilledKind = kind;
    };
    this.xpOrbs = new ExperienceOrbs(this.renderer.scene, this.world);
    this.throwables = new Throwables(this.renderer.scene, this.world, this.atlas, this.entities);
    this.throwables.audio = this.audio;
    this.throwables.onWarp = (x, y, z) => this.warpPlayer(x, y, z);
    this.throwables.onIgnite = (x, y, z) => { this.fire.ignite(x, y, z); };
    this.entities.onIgnite = (x, y, z) => { this.fire.ignite(x, y, z); }; // blaze fireballs
    this.nether = new NetherController({
      world: this.world, player: this.player, renderer: this.renderer, audio: this.audio, entities: this.entities,
      toast: (m) => this.hud.toast(m), unlock: (id) => this.adv.unlock(id), clearBedSpawn: () => { this.spawnPoint = null; },
    }, app.root);
    // outline hugs slabs, stairs, fences and other shaped blocks
    this.renderer.outlineShape = (x, y, z) => this.outlineBoxFor(x, y, z);
    // thrown catchers resolve inside the entity update, away from the input path
    this.entities.onToast = (msg) => this.hud.toast(msg);
    this.entities.onCapture = () => this.adv.unlock('catch');
    // combat feedback: hit marker + a damage number projected at the mob's screen position
    this.entities.onPlayerHit = (pos, dmg, crit, killed) => {
      if (this.state !== 'playing') return;
      this.hud.flashHitMarker(crit, killed);
      if (killed) this.xpOrbs.spawn(pos.x, pos.y + 0.5, pos.z, this.killXp(this.lastKilledKind));
      const v = new THREE.Vector3(pos.x, pos.y + 0.9, pos.z).project(this.renderer.camera);
      if (v.z < 1) { // in front of the camera
        const canvas = this.renderer.canvas;
        this.hud.showDamageNumber(
          (v.x * 0.5 + 0.5) * canvas.clientWidth + (Math.random() * 14 - 7),
          (-v.y * 0.5 + 0.5) * canvas.clientHeight + (Math.random() * 10 - 5),
          dmg, crit,
        );
      }
    };

    this.weather = new Weather(this.renderer.scene, this.world, {
      onStrike: (x, y, z) => this.onLightning(x, y, z),
      isColdAt: (wx, wz) => {
        const biome = this.world.generator.biomeAt(Math.floor(wx), Math.floor(wz));
        return biome === 'snow' || biome === 'taiga';
      },
    });
    this.redstone = new Redstone(this.world, {
      extendPiston: (x, y, z) => this.extendPiston(x, y, z),
      retractPiston: (x, y, z) => this.retractPiston(x, y, z),
      isPistonExtended: (x, y, z) => this.isPistonExtended(x, y, z),
      pistonFront: (x, y, z) => this.getFacingVector(this.world.pistonFacings.get(`${x},${y},${z}`) ?? 2),
      igniteTnt: (x, y, z) => { this.world.setBlock(x, y, z, B.AIR); this.entities.spawnTnt(x, y, z); },
      plateOccupied: (x, y, z, mobsOnly) => {
        const p = this.player.pos;
        const playerOn = !this.player.dead && p.x + 0.3 > x && p.x - 0.3 < x + 1 && p.y + 1.8 > y && p.y < y + 0.5 &&
          p.z + 0.3 > z && p.z - 0.3 < z + 1;
        return playerOn || this.entities.anyEntityOnBlock(x, y, z, mobsOnly);
      },
      sound: (name, x, y, z) => {
        const d = Math.hypot(x + 0.5 - this.player.pos.x, y + 0.5 - this.player.pos.y, z + 0.5 - this.player.pos.z);
        if (d < 24) this.audio.play(name, Math.min(1, 1.25 - d / 24));
      },
      note: (x, y, z, inst, pitch) => {
        const d = Math.hypot(x + 0.5 - this.player.pos.x, y + 0.5 - this.player.pos.y, z + 0.5 - this.player.pos.z);
        if (d < 48) this.audio.noteBlock(inst, pitch, Math.min(1, 1.2 - d / 48));
        this.entities.spawnNote(x + 0.5, y + 1.15, z + 0.5, pitch);
      },
      smoke: (x, y, z) => this.entities.spawnSmoke(x + 0.5, y + 0.7, z + 0.5, 4),
      sunlight: (x, y, z) => {
        if (this.world.dimension !== 'overworld') return 0; // no sky down there
        const open = Math.max(0, (this.world.skyLight(x, y + 1, z) - 0.25) / 0.75);
        const t = this.dayTime; // 0 sunrise, 0.25 noon, 0.5 sunset
        const sun = t < 0.5 ? Math.sin(Math.PI * t / 0.5) : 0;
        const w = this.weather;
        const gloom = w.kind === 'clear' ? 1 : 1 - 0.25 * w.intensity;
        return 15 * open * Math.min(1, sun * 1.6) * gloom;
      },
      cartAt: (x, y, z) => this.entities.cartAt(x, y, z),
    });
    this.fire = new FireSystem(this.world, {
      canAdvance: (x, z) => this.isSimulationAuthority(x, z),
      rainingAt: (x, y, z) => this.isRainingOn(x, y, z),
      igniteTnt: (x, y, z) => this.entities.spawnTnt(x, y, z),
      burnBlock: (x, y, z, id) => this.burnBlockFromFire(x, y, z, id),
    });
    this.adv.onChange = () => {
      let t: { id: string; label: string; icon: string } | null;
      while ((t = this.adv.popToast())) { this.hud.showAdvancementToast(t.icon, t.label); this.audio.play('advancement'); }
    };

    this.world.onChunkRemoved = (key) => {
      this.renderer.removeChunk(key);
      // the mesh worker's copy of the chunk goes too
      if (this.meshSent.delete(key)) this.meshWorker?.postMessage({ type: 'drop', key });
    };
    // flowing water pops plants/torches/dust off as items; lava burns them
    this.world.onFluidWash = (x, y, z, id, fluid) => {
      this.world.torchFacings.delete(`${x},${y},${z}`);
      if (fluid === B.LAVA) { this.fluidFizz(x, y, z); return; }
      if (id === B.FIRE) { this.fluidFizz(x, y, z); return; }
      const d = def(id);
      if (d.drop === null) return;
      // far off (a spring finding its way through a cave as the land loads) nobody would ever collect it
      const p = this.player.pos;
      if (Math.abs(p.x - x) > 24 || Math.abs(p.y - y) > 24 || Math.abs(p.z - z) > 24) return;
      const drop = d.drop ?? { id, min: 1, max: 1 };
      this.entities.spawnDrop(x + 0.5, y + 0.3, z + 0.5, drop.id, drop.min);
    };
    this.world.onFluidFizz = (x, y, z) => this.fluidFizz(x, y, z);
    this.world.onBlockChanged = (x, y, z, _oldId, newId) => {
      this.sync?.touch(x, y, z); // multiplayer: inside a capture this cell goes out
      this.nether.onBlockChanged(x, y, z, _oldId, newId); // broken frames collapse their portal
      if (_oldId === B.FIRE && newId !== B.FIRE) this.fire.forget(x, y, z);
      // A fire/explosion/remote edit can destroy a container while its panel is
      // open. Close it before the detached block entity can still be looted.
      if (this.state === 'container' && this.containerPos === `${x},${y},${z}`) {
        const stillPresent = this.container?.kind === 'furnace'
          ? newId === B.FURNACE || newId === B.FURNACE_LIT
          : newId === B.CHEST || newId === B.CHEST_LOOT || newId === B.BARREL;
        if (!stillPresent) this.dismissContainer(true);
      }
      // a removed block exposes whatever sat on it; a placed gravity block may drop
      if (newId === B.AIR) {
        this.supportQueue.add(`${x},${y + 1},${z}`);
        // wall torches attached to the removed block must re-check support
        this.supportQueue.add(`${x + 1},${y},${z}`);
        this.supportQueue.add(`${x - 1},${y},${z}`);
        this.supportQueue.add(`${x},${y},${z + 1}`);
        this.supportQueue.add(`${x},${y},${z - 1}`);
        this.supportQueue.add(`${x},${y - 1},${z}`); // hanging lanterns
      }
      // a crown without a trunk withers (the shared world keeps its trees as they are)
      if (!this.net && newId !== _oldId && isLog(_oldId) && !isLog(newId)) this.canopy.add(orphanLeaves((a, b, c) => this.world.getBlock(a, b, c), x, y, z));
      // half a door or half a bed never stays behind (explosions, fire, pistons)
      if (_oldId !== newId) this.removeOtherHalf(x, y, z, _oldId, newId);
      // a shaped block's facing/state entry goes with it (explosions, pistons, fire ...)
      if (_oldId !== newId && META_BLOCKS.has(_oldId)) this.world.bedFacings.delete(`${x},${y},${z}`);
      if (GATE_IDS.has(_oldId) && _oldId !== newId) this.world.doorStates.delete(`${x},${y},${z}`);
      if (GRAVITY_BLOCKS.has(newId)) this.supportQueue.add(`${x},${y},${z}`);
      // covering grass smothers it
      if (newId !== B.AIR && def(newId).opaque) this.supportQueue.add(`${x},${y - 1},${z}`);

      if ((_oldId === B.PISTON || _oldId === B.STICKY_PISTON) && newId === B.AIR) {
        const facing = this.world.pistonFacings.get(`${x},${y},${z}`);
        if (facing !== undefined) {
          const [dx, dy, dz] = this.getFacingVector(facing);
          if (this.world.getBlock(x + dx, y + dy, z + dz) === B.PISTON_HEAD) {
            this.world.setBlock(x + dx, y + dy, z + dz, B.AIR);
          }
        }
      }

      this.redstone.blockChanged(x, y, z, _oldId, newId);
    };

    this.player.init({
      world: this.world,
      input: this.input,
      onRedstoneUpdate: (x, y, z) => this.triggerRedstoneUpdate(x, y, z),
      useRedstone: (x, y, z, id) => this.redstone.use(x, y, z, id),
      renderer: this.renderer,
      entities: this.entities,
      audio: this.audio,
      isUIOpen: () => this.state !== 'playing',
      openContainer: (kind, x, y, z) => this.openBlockContainer(kind, x, y, z),
      openTrade: (villager) => this.openTrade(villager),
      useBed: (x, y, z) => this.useBed(x, y, z),
      igniteTnt: (x, y, z) => {
        this.world.setBlock(x, y, z, B.AIR);
        this.entities.spawnTnt(x, y, z);
        this.adv.unlock('creeper');
      },
      useDoor: (_x, _y, _z) => this.adv.unlock('door'),
      containerLocked: (x, y, z) =>
        this.sync?.isContainerProtected(this.world.dimension, `${x},${y},${z}`) ?? false,
      onBreak: (id) => {
        if (isLog(id) || id === B.CRIMSON_STEM || id === B.WARPED_STEM) this.adv.unlock('punch_wood');
        if (id === B.DIAMOND_ORE) this.adv.unlock('diamonds');
      },
      onPlantSeed: () => this.adv.unlock('farm'),
      onBoneMeal: (x, y, z) => this.applyBoneMeal(x, y, z),
      onFish: (id) => {
        if (id === I.RAW_FISH) this.adv.unlock('fish');
        const p = this.player.pos;
        this.xpOrbs.spawn(p.x, p.y + 1, p.z, 1 + Math.floor(Math.random() * 6));
      },
      onTameWolf: () => this.adv.unlock('wolf'),
      onTrade: () => this.adv.unlock('trade'),
      onDeath: () => this.onDeath(),
      onTeleport: () => this.teleportPlayerDimension(),
      toast: (msg) => this.hud.toast(msg),
      onAdvance: (id) => this.adv.unlock(id),
      ignite: (x, y, z) => this.fire.ignite(x, y, z),
      onXp: (x, y, z, n) => this.xpOrbs.spawn(x, y, z, n),
      cookOnCampfire: (x, y, z, id) => {
        const ok = this.campfires.add(this.world.dimension, x, y, z, id);
        if (ok) this.adv.unlock('campfire');
        return ok;
      },
      throwItem: (id, x, y, z, dx, dy, dz) => this.throwables.throw(id, x, y, z, dx, dy, dz),
      lightPortal: (x, y, z) => this.nether.tryLight(x, y, z),
      useAnchor: (x, y, z, held) => this.nether.useAnchor(x, y, z, held, this.player.mode === 'creative'),
    });

    let restoredPendingItems = false;
    if (save) {
      this.player.mode = save.gameMode;
      this.player.load(save.player);
      this.player.inventory.load(save.inventory);
      this.dayTime = save.environment?.dayTime ?? 0.1;
      this.spawnPoint = save.spawn ?? null;
      this.home = save.home ?? null;
      if (save.advancements) this.adv.load(save.advancements);
      this.fire.load(save.fires);
      this.campfires.load(save.campfires);
      this.nether.load(save.nether);

      const ow = this.world.dimData.overworld;
      for (const [k, v] of Object.entries(save.world ?? {})) ow.savedChunks.set(k, v);
      for (const [k, v] of Object.entries(save.blockEntities ?? {})) {
        if ((v as ChestSave).type === 'chest') {
          ow.blockEntities.set(k, ChestState.from(v as ChestSave));
        } else {
          ow.blockEntities.set(k, FurnaceState.from(v as FurnaceSave));
        }
      }
      for (const [k, v] of Object.entries(save.doors ?? {})) {
        ow.doorStates.set(k, {
          facing: (v.facing & 3) as 0 | 1 | 2 | 3,
          open: !!v.open,
          hingeRight: !!v.hingeRight,
          swing: v.open ? 1 : 0,
          // saves from before trapdoor halves drew every closed hatch at the top
          top: v.top ?? true,
        });
      }
      for (const [k, v] of Object.entries(save.torches ?? {})) ow.torchFacings.set(k, v as number);
      for (const [k, v] of Object.entries(save.beds ?? {})) ow.bedFacings.set(k, v as number);
      const oldFluids = !save.fluidV;
      const waterLv = (v: number): number => oldFluids && v <= 0 ? 8 : v;
      const lavaLv = (v: number): number => oldFluids ? (v <= 0 ? 8 : Math.min(7, v * 2)) : v;
      for (const [k, v] of Object.entries(save.water ?? {})) ow.waterLevels.set(k, waterLv(v as number));
      for (const [k, v] of Object.entries(save.lava ?? {})) ow.lavaLevels.set(k, lavaLv(v as number));
      for (const [k, v] of Object.entries(save.redstonePower ?? {})) ow.redstonePower.set(k, v as number);
      for (const [k, v] of Object.entries(save.redstoneStates ?? {})) ow.redstoneStates.set(k, v as any);
      for (const [k, v] of Object.entries(save.pistonFacings ?? {})) ow.pistonFacings.set(k, v as number);

      const ne = this.world.dimData.nether;
      for (const [k, v] of Object.entries(save.worldNether ?? {})) ne.savedChunks.set(k, v);
      for (const [k, v] of Object.entries(save.blockEntitiesNether ?? {})) {
        if ((v as ChestSave).type === 'chest') {
          ne.blockEntities.set(k, ChestState.from(v as ChestSave));
        } else {
          ne.blockEntities.set(k, FurnaceState.from(v as FurnaceSave));
        }
      }
      for (const [k, v] of Object.entries(save.doorsNether ?? {})) {
        ne.doorStates.set(k, {
          facing: (v.facing & 3) as 0 | 1 | 2 | 3,
          open: !!v.open,
          hingeRight: !!v.hingeRight,
          swing: v.open ? 1 : 0,
          // saves from before trapdoor halves drew every closed hatch at the top
          top: v.top ?? true,
        });
      }
      for (const [k, v] of Object.entries(save.torchesNether ?? {})) ne.torchFacings.set(k, v as number);
      for (const [k, v] of Object.entries(save.bedsNether ?? {})) ne.bedFacings.set(k, v as number);
      for (const [k, v] of Object.entries(save.waterNether ?? {})) ne.waterLevels.set(k, waterLv(v as number));
      for (const [k, v] of Object.entries(save.lavaNether ?? {})) ne.lavaLevels.set(k, lavaLv(v as number));
      for (const [k, v] of Object.entries(save.redstonePowerNether ?? {})) ne.redstonePower.set(k, v as number);
      for (const [k, v] of Object.entries(save.redstoneStatesNether ?? {})) ne.redstoneStates.set(k, v as any);
      for (const [k, v] of Object.entries(save.pistonFacingsNether ?? {})) ne.pistonFacings.set(k, v as number);

      // left the game from the death screen: wake up as if "Respawn" had been pressed
      const fell = this.player.hp <= 0;
      if (save.dimension === 'nether' && !fell) {
        this.world.dimension = 'nether';
        this.world.generator.dimension = 'nether';
        this.world.savedChunks = ne.savedChunks;
        this.world.blockEntities = ne.blockEntities;
        this.world.doorStates = ne.doorStates;
        this.world.torchFacings = ne.torchFacings;
        this.world.bedFacings = ne.bedFacings;
        this.world.waterLevels = ne.waterLevels;
        this.world.lavaLevels = ne.lavaLevels;
        this.world.redstonePower = ne.redstonePower;
        this.world.redstoneStates = ne.redstoneStates;
        this.world.pistonFacings = ne.pistonFacings;
        this.world.redstoneBlocks = ne.redstoneBlocks;
      }
      if (fell) this.player.respawn({ ...(this.spawnPoint ?? this.world.generator.findSpawn()) });
      // restore known village dwelling spots so villagers repopulate on revisit
      if (save.villageSpawns) this.world.generator.villageSpawns = save.villageSpawns.map((s) => ({ ...s }));
      // captured pets come back with the player (wild mobs respawn naturally)
      if (save.pets?.length) this.entities.loadPets(save.pets);
      if (save.carts?.length) this.entities.loadCarts(save.carts);
      if (save.boats?.length) this.entities.loadBoats(save.boats);
      // Shared multiplayer drops are restored by the server, never by a
      // player's save. Local worlds own and restore their ground items here.
      if (!net && save.drops?.length) this.entities.loadDrops(save.drops);
      if (save.pendingItems?.length) {
        this.restorePendingItems(save.pendingItems);
        restoredPendingItems = true;
      }
    } else {
      this.player.mode = fresh!.mode;
      const spawn = this.world.generator.findSpawn();
      this.player.pos = spawn;
      if (this.player.mode === 'creative') {
        const starter = [B.GRASS, B.DIRT, B.STONE, B.COBBLE, B.PLANKS, B.LOG, B.GLASS, B.TORCH, B.TNT];
        for (let i = 0; i < starter.length; i++) this.player.inventory.slots[i] = { id: starter[i], count: 64 };
      }
    }

    // title-card stats carry over between sessions
    const meta = readWorldMeta(slot);
    this.playSecBase = save ? meta.playSec ?? 0 : 0;
    this.worldDays = save ? Math.max(0, (meta.day ?? 1) - 1) : 0;

    // dev helper: open the page with #night to start after sundown
    if (location.hash.includes('night')) this.dayTime = 0.62;

    this.player.inventory.onChange = () => this.onInventoryChange();
    this.onInventoryChange();
    this.adv.unlock('root');

    this.hud.onCraft = (id) => {
      if (id === B.TABLE) this.adv.unlock('planks');
      if (id === I.STONE_PICK) this.adv.unlock('stone_age');
      if (id === I.IRON_PICK) this.adv.unlock('iron_pick');
      if (id === I.BOW) this.adv.unlock('bow');
      if (id === I.BREAD) this.adv.unlock('bread');
      if (hasDef(id) && (def(id).name.endsWith('_slab') || def(id).name.endsWith('_stairs'))) this.adv.unlock('builder');
      if (id === B.ENCHANTING_TABLE) this.adv.unlock('ench_table');
      if (id === I.MAP) this.adv.unlock('cartographer');
      if (id === B.CAKE) this.adv.unlock('bake_cake');
      if (id === B.LANTERN || id === B.JACK_O_LANTERN) this.adv.unlock('lantern');
      if (id === B.SOUL_TORCH || id === B.SOUL_LANTERN) this.adv.unlock('soul_light');
      if (hasDef(id) && def(id).name.endsWith('_wool') && id !== B.WOOL) this.adv.unlock('dye');
      // containers handed back by the recipe (the cake's milk buckets)
      for (const r of craftRemainders(id)) {
        const left = this.player.inventory.add(r.id, r.count);
        if (left > 0) { const p = this.player.pos; this.entities.spawnDrop(p.x, p.y + 1, p.z, r.id, left); }
      }
    };
    this.hud.onTrade = () => { this.adv.unlock('trade'); this.adv.unlock('village'); };
    this.hud.onFurnaceReward = (xp, iron) => {
      if (xp > 0 && this.player.mode === 'survival') {
        this.player.addXp(xp);
        this.audio.play('pop', 0.6);
      }
      if (iron) this.adv.unlock('iron_age');
    };
    this.hud.onContainerChange = () => {
      this.inventorySaveGeneration++;
      const pos = this.containerPos;
      const dim = this.containerDim;
      if (pos && dim) this.sync?.commitContainer(dim, pos, this.buildPlayerSave());
    };

    this.wireInput();
    this.hud.onDropLeftover = (id, count, dur, mob, ench) => {
      // tossed ahead with a pickup delay, as from the hotbar — dropped at the
      // feet it was slurped straight back into the inventory
      const p = this.player.pos, d = this.player.lookDir();
      const e = this.entities.spawnDrop(p.x + d.x * 0.3, p.y + this.player.eyeHeight() - 0.3, p.z + d.z * 0.3, id, count, dur, mob, ench);
      e.vel = { x: d.x * 5, y: d.y * 5 + 2, z: d.z * 5 };
      e.age = -1.4;
    };

    if (net) {
      this.startNet(net);
      // pendingItems are a load-only handoff. Commit the restored inventory at
      // once so reconnecting before the next autosave cannot claim them twice.
      if (save?.pendingItems?.length) net.send({ t: 'save', save: this.buildPlayerSave() });
    } else if (restoredPendingItems) {
      // Clear the load-only handoff immediately. Overflow is safe too: those
      // stacks materialized as ground drops, which this snapshot now persists.
      void this.saveGame();
    }

    void this.pregenerate();
  }

  // --- multiplayer ---------------------------------------------------------------

  /** Run a player-caused world change; in multiplayer its cells are sent. */
  private capture<T>(fn: () => T): T {
    return this.sync ? this.sync.capture(fn) : fn();
  }

  private startNet(net: NetClient): void {
    const w = net.welcome;
    this.dayTime = w.dayTime;
    this.sync!.applyRemote(w.cells);
    // the server owns the weather: no local rolls, just follow it
    this.weather.netControlled = true;
    this.weather.setKind(w.weather ?? 'clear');
    for (const p of w.players) this.remotes!.add(p.id, p.name, p.pose);
    this.chat.add(null, `Connected to "${w.world}" as ${w.name} — ${w.players.length + 1} online. Press ${keyLabel(bindingFor('chat'))} to chat.`);
    net.onClose = (reason) => {
      if (this.disposed) return;
      this.hud.toast(`Disconnected: ${reason}`);
      this.dispose();
      void this.app.showMenu();
    };
    net.listen((m) => this.onNet(m));
  }

  private onNet(m: ServerMsg): void {
    if (this.disposed) return;
    switch (m.t) {
      case 'join': this.remotes?.add(m.id, m.name); break;
      case 'leave': this.remotes?.remove(m.id); break;
      case 'pose': this.remotes?.pose(m.id, m.p); break;
      case 'cells': this.sync?.applyRemote(m.cells); break;
      case 'container': this.sync?.handleContainer(m); break;
      case 'containerLock': this.sync?.handleContainerLock(m); break;
      case 'chat':
        this.chat.add(m.from, m.text);
        if (m.from !== null) this.audio.ui('hover');
        break;
      case 'time':
        if (m.skip) {
          this.netNightSkip = true;
          if (this.state !== 'sleeping') { this.dayTime = m.dayTime; this.weather.setKind('clear'); }
        } else {
          // nudge toward the server clock (wrap-aware); snap if far off
          let d = m.dayTime - this.dayTime;
          d -= Math.round(d);
          this.dayTime = Math.abs(d) > 0.01 ? m.dayTime : (this.dayTime + d * 0.5 + 1) % 1;
        }
        break;
      case 'sleepers':
        this.sleepersNote = `${m.n}/${m.total} players sleeping`;
        if (this.state === 'sleeping' && m.n < m.total) this.hud.toast(this.sleepersNote);
        break;
      case 'weather': this.weather.setKind(m.kind); break;
      case 'cmd': this.runAction(m.a); break;
      case 'error': this.hud.toast(m.msg); this.chat.add(null, m.msg); break;
      case 'ents': this.entities.netApply(m.list); break;
      case 'egone': this.entities.netGone(m.ids, m.why); break;
      case 'owner': this.entities.netOwner(m.id, m.owner, m.s); break;
      case 'picked': this.entities.netPicked(m.s); break;
      case 'phurt': this.entities.netHurtMe(m.h); break;
      case 'fx':
        if (m.fx.k === 'bolt') this.showRemoteBolt(m.fx.x, m.fx.y, m.fx.z);
        else this.entities.netFx(m.fx);
        break;
      case 'welcome': break;
    }
  }

  /** ~12 Hz pose updates (and at least once a second while idle). */
  private sendPose(dt: number): void {
    if (!this.net) return;
    this.poseT += dt;
    if (this.poseT < 1 / 12) return;
    const p = this.player;
    const pose: Pose = {
      x: Math.round(p.pos.x * 100) / 100, y: Math.round(p.pos.y * 100) / 100, z: Math.round(p.pos.z * 100) / 100,
      yaw: Math.round(p.yaw * 1000) / 1000, pitch: Math.round(p.pitch * 1000) / 1000,
      dim: this.world.dimension, view: this.world.viewDist,
      sneak: p.sneaking, held: p.heldId(), swing: this.swingCount,
      dead: p.dead, riding: p.isRiding(), sleeping: this.state === 'sleeping', mode: p.mode,
    };
    const key = JSON.stringify(pose);
    if (key === this.lastPoseKey && this.poseT < 1) return;
    this.poseT = 0;
    this.lastPoseKey = key;
    this.net.send({ t: 'pose', p: pose });
  }

  /** The per-player part of the save, kept by the server under your name. */
  private buildPlayerSave(includeActiveCatchers = false): PlayerSave {
    const pendingItems = this.pendingSaveItems(includeActiveCatchers);
    return {
      gameMode: this.player.mode,
      player: this.player.serialize(),
      inventory: this.player.inventory.serialize(),
      ...(pendingItems.length ? { pendingItems } : {}),
      dimension: this.world.dimension,
      ...(this.spawnPoint ? { spawn: { ...this.spawnPoint } } : {}),
      advancements: this.adv.serialize(),
      pets: this.entities.savePets(),
    };
  }

  /** `fromTap`: opened by the touch button, so focus at once (phones only
   *  raise the keyboard inside the tap). */
  private openChat(fromTap = false): void {
    if (this.state !== 'playing') return;
    this.state = 'chat';
    this.input.exitLock();
    this.chat.open((text) => {
      if (this.net) {
        // commands act on where you are: make sure the server has it first
        if (text.startsWith('/')) { this.lastPoseKey = ''; this.poseT = 1; this.sendPose(0); }
        this.net.send({ t: 'chat', text });
      } else if (text.startsWith('/')) this.localCommand(text);
      else this.chat.add('You', text);
    }, () => {
      if (this.state !== 'chat') return;
      this.state = 'playing';
      this.input.clearClicks();
      this.input.requestLock();
    }, '', fromTap);
  }

  // --- commands --------------------------------------------------------------------

  /** Carry out a command's effect in this game (from the server's `cmd`, or a
   *  single-player command below). */
  private runAction(a: NetAction): void {
    const p = this.player;
    switch (a.do) {
      case 'teleport': this.teleportTo(a.x, a.y, a.z, a.dim); break;
      case 'spawn': {
        const s = a.at ?? this.worldSpawn();
        this.teleportTo(s.x, a.at ? s.y : undefined, s.z, 'overworld');
        break;
      }
      case 'gamemode':
        p.mode = a.mode;
        if (a.mode === 'survival') p.flying = false;
        this.onInventoryChange();
        break;
      case 'give': {
        const id = itemIdByName(a.item);
        if (id < 0) { this.chat.add(null, `There is no item called "${a.item}".`); break; }
        const left = p.inventory.add(id, a.count);
        if (left > 0) this.entities.spawnDrop(p.pos.x, p.pos.y + 1, p.pos.z, id, left);
        p.inventory.onChange();
        this.chat.add(null, `${a.by} gave you ${a.count} × ${def(id).label}.`);
        this.audio.play('pop');
        break;
      }
      case 'heal':
        p.hp = 20; p.hunger = 20; p.saturation = 5; p.fireT = 0; p.air = 20;
        break;
    }
  }

  /** The seed's spawn (cached: it samples terrain). */
  private worldSpawn(): { x: number; y: number; z: number } {
    if (!this.seedSpawn) {
      const was = this.world.generator.dimension;
      this.world.generator.dimension = 'overworld';
      this.seedSpawn = this.world.generator.findSpawn();
      this.world.generator.dimension = was;
    }
    return this.seedSpawn;
  }

  /** Move the player (switching dimension if needed). Without a y, land on
   *  the ground there; with one, step up out of any block in the way. */
  private teleportTo(x: number, y: number | undefined, z: number, dim: Dim): void {
    const p = this.player;
    if (p.dead) return;
    if (this.state === 'container') this.dismissContainer(true);
    if (this.state === 'sleeping') this.leaveBed();
    if (p.isRiding()) p.dismount(false);
    this.entities.spawnPoof(p.pos.x, p.pos.y + 1, p.pos.z);
    if (dim !== this.world.dimension) this.nether.switchTo(dim, x, y ?? 64, z);
    const cx = Math.floor(x / CX), cz = Math.floor(z / CZ);
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) this.world.ensureChunk(cx + dx, cz + dz);
    const fx = Math.floor(x), fz = Math.floor(z);
    let ty = y ?? this.surfaceY(fx, fz);
    const blocked = (yy: number): boolean => isSolid(this.world.getBlock(fx, Math.floor(yy), fz)) || isSolid(this.world.getBlock(fx, Math.floor(yy) + 1, fz));
    for (let i = 0; i < 12 && blocked(ty); i++) ty = Math.floor(ty) + 1;
    p.pos = { x, y: ty + 0.01, z };
    p.vel = { x: 0, y: 0, z: 0 };
    p.clearFall();
    this.audio.play('whoosh');
  }

  /** Where to stand at (x,z): the top surface in the Overworld; in the Nether
   *  the lowest two-high gap over solid, non-lava ground under the roof. */
  private surfaceY(x: number, z: number): number {
    const w = this.world;
    if (w.dimension === 'nether') {
      for (let y = 32; y < 120; y++) {
        const below = w.getBlock(x, y - 1, z);
        if (isSolid(below) && below !== B.LAVA && !isSolid(w.getBlock(x, y, z)) && !isSolid(w.getBlock(x, y + 1, z))
          && w.getBlock(x, y, z) !== B.LAVA) return y;
      }
      return 64;
    }
    for (let y = CY - 2; y > 1; y--) if (isSolid(w.getBlock(x, y, z))) return y + 1;
    return 80;
  }

  /** Single-player commands: everything is yours, so the admin set is open. */
  private localCommand(text: string): void {
    const [head = '', ...args] = text.slice(1).trim().split(/\s+/);
    const say = (t: string): void => this.chat.add(null, t);
    const p = this.player;
    const rel = (raw: string, base: number): number => raw.startsWith('~') ? base + (Number(raw.slice(1)) || 0) : Number(raw);
    switch (head.toLowerCase()) {
      case 'help':
        for (const line of [
          'Commands (single player):',
          '/tp <x> <y> <z> — teleport (~ = relative)',
          '/sethome — make this spot your home',
          '/home — go home',
          '/spawn — go to the world spawn',
          '/time set day|noon|night|midnight|<0-1>',
          '/weather clear|rain|thunder',
          '/gamemode survival|creative',
          '/give <item> [count] — e.g. /give diamond 5',
          '/heal — refill health and hunger',
          '/seed — show the world seed',
          'In multiplayer there are more: /tp <player>, /msg, /list …',
        ]) say(line);
        break;
      case 'tp': case 'teleport': {
        if (args.length !== 3) { say('Usage: /tp <x> <y> <z> (players to teleport to only exist in multiplayer)'); break; }
        const x = rel(args[0], p.pos.x), y = rel(args[1], p.pos.y), z = rel(args[2], p.pos.z);
        if (![x, y, z].every(Number.isFinite)) { say('Coordinates must be numbers (or ~ for relative).'); break; }
        this.teleportTo(x, y, z, this.world.dimension);
        say(`Teleported to ${Math.floor(x)}, ${Math.floor(y)}, ${Math.floor(z)}.`);
        break;
      }
      case 'sethome':
        this.home = { x: p.pos.x, y: p.pos.y, z: p.pos.z, dim: this.world.dimension };
        say('Home set. Use /home to come back.');
        break;
      case 'home':
        if (!this.home) { say('You have no home yet — type /sethome where you want it. Going to spawn.'); this.runAction({ do: 'spawn' }); break; }
        this.teleportTo(this.home.x, this.home.y, this.home.z, this.home.dim);
        say('Welcome home.');
        break;
      case 'spawn': this.runAction({ do: 'spawn' }); say('Teleported to spawn.'); break;
      case 'time': {
        const named: Record<string, number> = { day: 0.05, noon: 0.25, sunset: 0.48, night: 0.6, midnight: 0.75 };
        const v = args[0] === 'set' && args[1] !== undefined ? named[args[1]] ?? Number(args[1]) : NaN;
        if (!Number.isFinite(v) || v < 0 || v > 1) { say('Usage: /time set day|noon|night|midnight|<0-1>'); break; }
        this.dayTime = v % 1;
        say(`Time set to ${args[1]}.`);
        break;
      }
      case 'weather':
        if (args[0] !== 'clear' && args[0] !== 'rain' && args[0] !== 'thunder') { say('Usage: /weather clear|rain|thunder'); break; }
        this.weather.setKind(args[0]);
        say(`Weather set to ${args[0]}.`);
        break;
      case 'gamemode': case 'gm': {
        const m = args[0] === 'survival' || args[0] === 's' ? 'survival' : args[0] === 'creative' || args[0] === 'c' ? 'creative' : null;
        if (!m) { say('Usage: /gamemode survival|creative'); break; }
        this.runAction({ do: 'gamemode', mode: m });
        say(`Game mode: ${m}.`);
        break;
      }
      case 'give': {
        const n = args[1] !== undefined ? Math.floor(Number(args[1])) : 1;
        if (!args[0] || !Number.isFinite(n) || n < 1) { say('Usage: /give <item> [count]'); break; }
        this.runAction({ do: 'give', item: args[0].toLowerCase(), count: Math.min(n, 64 * 36), by: 'You' });
        break;
      }
      case 'heal': this.runAction({ do: 'heal' }); say('You feel refreshed.'); break;
      case 'seed': say(`Seed: ${this.world.seed}`); break;
      default: say(`Unknown command /${head}. Type /help for the list.`);
    }
  }

  private playerListRows(): { title: string; rows: { name: string; you?: boolean; note?: string }[] } {
    const me = { name: this.net ? this.net.name : 'You', you: true, note: this.world.dimension === 'nether' ? 'Nether' : '' };
    if (!this.net || !this.remotes) return { title: 'Single player', rows: [me] };
    const rows = [me, ...this.remotes.list().map((r) => ({
      name: r.name,
      note: r.pose ? (r.pose.dim === 'nether' ? 'Nether' : `${Math.round(Math.hypot(r.pose.x - this.player.pos.x, r.pose.z - this.player.pos.z))} m`) : '',
    }))];
    return { title: `${this.net.welcome.world} — ${rows.length} online`, rows };
  }

  // --- boot -------------------------------------------------------------------

  private async pregenerate(): Promise<void> {
    this.hud.showLoading(this.world.dimension === 'nether' ? 'Entering the Nether' : 'Generating world');
    const px = this.player.pos.x, pz = this.player.pos.z;
    // the loading diorama samples real spawn terrain as each chunk arrives
    this.hud.setLoadingTerrain(px, pz, Math.floor(this.player.pos.y) - 1, (wx, wz) => this.sampleLoadColumn(wx, wz));
    for (let i = 0; i < 400 && !this.disposed; i++) {
      this.world.update(px, pz, 14);
      this.processMeshing(14);
      const pcx = Math.floor(px / CX), pcz = Math.floor(pz / CZ);
      let gen = 0, meshed = 0;
      for (let dz = -2; dz <= 2; dz++) {
        for (let dx = -2; dx <= 2; dx++) {
          const c = this.world.getChunk(pcx + dx, pcz + dz);
          if (!c || !c.ready) continue;
          gen++;
          if (!this.world.dirtySet.has(chunkKey(pcx + dx, pcz + dz))) meshed++;
        }
      }
      this.hud.setLoadingDetail(gen / 25, meshed / 25);
      if (meshed === 25) break;
      await new Promise((r) => requestAnimationFrame(r));
    }
    if (this.disposed) return;
    await this.hud.finishLoading();
    if (this.disposed) return;
    this.hud.showGameUI();
    this.state = 'playing';
    // touch: the next lifted finger goes fullscreen again (if the setting is on);
    // iPhone Safari has no fullscreen for pages — point at Add to Home Screen
    if (touchUI()) {
      armFullscreen();
      if (needsHomeScreen()) {
        let seen = 0;
        try { seen = Number(localStorage.getItem('voxelcraft-homescreen-tip')) || 0; } catch { /* storage blocked */ }
        if (seen < 3) {
          this.hud.toast('Fullscreen on iPhone: tap the four-corners button (top left) for how');
          try { localStorage.setItem('voxelcraft-homescreen-tip', String(seen + 1)); } catch { /* storage blocked */ }
        }
      }
    }
    // sweep the camera down into the player's eyes (dev/test hooks skip it so
    // harness screenshots keep their framing)
    this.introT = /nointro|debug|test/.test(location.hash) ? INTRO_TIME : 0;
    // dev helper: #dev only exposes the game to harnesses (multiplayer tests)
    if (location.hash.includes('dev') && !location.hash.includes('debugmobs')) {
      (window as unknown as { __game: unknown; __B: unknown }).__game = this;
      (window as unknown as { __B: unknown }).__B = B;
      (window as unknown as { __findId: unknown }).__findId = itemIdByName;
    }
    // dev helper: #debugmobs drops a few tameable/rideable mobs at spawn and
    // faces the player east toward the horse for screenshot testing
    if (location.hash.includes('debugmobs')) {
      (window as unknown as { __game: unknown; __B: unknown }).__game = this; // dev: lets screenshot harnesses frame mobs
      (window as unknown as { __B: unknown }).__B = B; // dev: block-id enum for headless feature tests
      (window as unknown as { __findId: unknown }).__findId = (name: string): number => {
        for (let i = 1; i < 512; i++) if (hasDef(i) && def(i).name === name) return i;
        return -1;
      }; // dev: item id by registry name, for held-item/icon harnesses
      const p = this.player.pos;
      this.entities.spawnMob('horse', p.x + 3, p.y + 1, p.z);
      this.entities.spawnMob('wolf', p.x + 3, p.y + 1, p.z - 1.5);
      this.entities.spawnMob('cat', p.x + 3, p.y + 1, p.z + 1.5);
      this.entities.spawnMob('pig', p.x + 2, p.y + 1, p.z - 2);
      this.entities.spawnMob('chicken', p.x + 2, p.y + 1, p.z + 2);
      this.entities.spawnMob('cow', p.x + 4, p.y + 1, p.z + 2);
      this.player.yaw = -Math.PI / 2; // look toward +x
      this.player.pitch = 0.2;
      // stock the hotbar with held-item test pieces
      const kit = [I.DIAMOND_SWORD, I.DIAMOND_PICK, I.DIAMOND_AXE, I.BOW, I.APPLE, I.BONE, I.FISHING_ROD];
      for (let i = 0; i < kit.length; i++) this.player.inventory.slots[i] = { id: kit[i], count: 1 };
      this.onInventoryChange();
      // wall + floor torch demo on a stone pillar
      const bx = Math.floor(p.x) + 6, by = Math.floor(p.y), bz = Math.floor(p.z);
      this.world.setBlock(bx, by, bz, B.STONE);
      this.world.setBlock(bx, by + 1, bz, B.STONE);
      const wall = (wx: number, wy: number, wz: number, facing: number): void => {
        this.world.torchFacings.set(`${wx},${wy},${wz}`, facing);
        this.world.setBlock(wx, wy, wz, B.TORCH);
      };
      wall(bx - 1, by + 1, bz, 1);
      wall(bx, by + 1, bz + 1, 2);
      wall(bx, by + 1, bz - 1, 3);
      this.world.setBlock(bx, by + 2, bz, B.TORCH); // floor torch on top
      // a reachable, complete 2-block bed right in front for sleep testing
      const bedX = Math.floor(p.x) + 1, bedY = Math.floor(p.y), bedZ = Math.floor(p.z);
      for (const dz of [0, -1]) {
        this.world.setBlock(bedX, bedY - 1, bedZ + dz, B.STONE);
        this.world.setBlock(bedX, bedY + 1, bedZ + dz, B.AIR);
        this.world.setBlock(bedX, bedY + 2, bedZ + dz, B.AIR);
        this.world.bedFacings.set(`${bedX},${bedY},${bedZ + dz}`, 0); // head toward -z
      }
      this.world.setBlock(bedX, bedY, bedZ, B.BED);
      this.world.setBlock(bedX, bedY, bedZ - 1, B.BED_HEAD);
    }
    // dev helper: #debugcatch stocks catchers and lines up throwable targets
    if (location.hash.includes('debugcatch')) {
      (window as unknown as { __game: unknown; __B: unknown }).__game = this;
      (window as unknown as { __B: unknown }).__B = B;
      const p = this.player.pos;
      this.player.inventory.slots[0] = { id: I.MOB_CATCHER, count: 16 };
      this.player.inventory.slots[1] = { id: I.AMETHYST, count: 64 };
      this.player.inventory.slots[2] = { id: I.DIAMOND_SWORD, count: 1 };
      this.player.inventory.selected = 0;
      this.onInventoryChange();
      this.player.yaw = -Math.PI / 2; // look toward +x, down the target line
      this.player.pitch = 0;
      const line: [string, number, number][] = [
        ['zombie', 7, -2], ['creeper', 8, 0], ['skeleton', 9, 2], ['spider', 6, 3], ['cow', 6, -4],
      ];
      for (const [kind, dx, dz] of line) {
        this.entities.spawnMob(kind as never, p.x + dx, p.y + 1, p.z + dz);
      }
    }
    if (location.hash.includes('fluidtest')) this.setupFluidTestScene();
    if (location.hash.includes('bowtest')) this.setupBowTest();
    if (!touchUI()) this.hud.toast('Click to capture the mouse');
    else if (!tutorialSeen() && !/nointro|debug|test/.test(location.hash)) this.startTutorial();
    this.lastFrame = performance.now();
    this.loop(this.lastFrame);
  }

  /** After loading, the view starts high behind the player looking down at the
   *  spawn and eases into first person (skipped for reduced-motion users). */
  private applyIntroSweep(cam: THREE.PerspectiveCamera, dt: number): void {
    this.introT += dt;
    let reduced = false;
    try { reduced = matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { /* old browser */ }
    if (reduced || this.player.mode === 'creative' && this.player.flying) { this.introT = INTRO_TIME; return; }
    const x = Math.min(1, this.introT / INTRO_TIME);
    const k = 1 - x * x * x * (x * (x * 6 - 15) + 10); // 1 → 0, smootherstep
    if (k <= 0) return;
    const yaw = this.player.yaw + k * 0.9;
    let back = 8 * k, up = 7 * k;
    const px = cam.position.x, py = cam.position.y, pz = cam.position.z;
    // keep the sweep out of hillsides: rise until the camera sits in air
    for (let i = 0; i < 12 && k > 0.05; i++) {
      const id = this.world.getBlock(Math.floor(px + Math.sin(yaw) * back), Math.floor(py + up), Math.floor(pz + Math.cos(yaw) * back));
      if (id === B.AIR || !def(id).solid) break;
      up += 1;
    }
    cam.position.set(px + Math.sin(yaw) * back, py + up, pz + Math.cos(yaw) * back);
    cam.rotation.set(this.player.pitch * (1 - k) - 0.62 * k, yaw, 0);
  }

  /** One terrain column for the loading diorama: ground block + height, any
   *  water above it, a tree standing on it, and the biome grass tint. */
  private sampleLoadColumn(wx: number, wz: number): LoadColumn | null {
    const c = this.world.getChunk(Math.floor(wx / CX), Math.floor(wz / CZ));
    if (!c || !c.ready) return null;
    let y = c.heightmap[(wz & 15) * 16 + (wx & 15)] - 1;
    // the Nether has a roof: start just above spawn height and dig down to open air
    if (this.world.dimension === 'nether') {
      y = Math.min(y, Math.floor(this.player.pos.y) + 6);
      while (y > 1 && this.world.getBlock(wx, y, wz) !== B.AIR) y--;
    }
    let water = -1, leaf = 0, log = 0;
    for (; y > 0; y--) {
      const id = this.world.getBlock(wx, y, wz);
      if (id === B.AIR) continue;
      if (id === B.LEAVES || id === B.BIRCH_LEAVES || id === B.SPRUCE_LEAVES) { if (!leaf) leaf = id; continue; }
      if (id === B.LOG || id === B.BIRCH_LOG || id === B.SPRUCE_LOG) { log = id; continue; }
      const d = def(id);
      if (d.liquid) { if (water < 0 && id === B.WATER) water = y; continue; }
      if (!d.solid) continue;
      // the worker-computed biome tint rides on the chunk (no main-thread noise)
      const ti = ((wz & 15) * 16 + (wx & 15)) * 3;
      const t = c.tint;
      const tint: [number, number, number] = t ? [Math.min(1, t[ti]), Math.min(1, t[ti + 1]), Math.min(1, t[ti + 2])] : [0.9, 1, 0.7];
      return { y, id, water, leaf, log, tint };
    }
    return null;
  }

  private setupFluidTestScene(): void {
    this.dayTime = 0.25;
    const ox = Math.floor(this.player.pos.x) + 4;
    const oz = Math.floor(this.player.pos.z) - 6;
    const y = Math.floor(this.player.pos.y) + 14;

    for (let dx = -1; dx <= 15; dx++) {
      for (let dz = -1; dz <= 11; dz++) {
        for (let dy = -2; dy <= 8; dy++) this.world.setBlock(ox + dx, y + dy, oz + dz, B.AIR);
      }
    }
    for (let dx = 0; dx <= 14; dx++) {
      for (let dz = 0; dz <= 10; dz++) this.world.setBlock(ox + dx, y, oz + dz, B.STONE);
    }

    this.world.setBlock(ox + 4, y, oz + 5, B.AIR);
    this.world.waterLevels.delete(`${ox + 3},${y + 1},${oz + 5}`);
    this.world.setBlock(ox + 3, y + 1, oz + 5, B.WATER);

    this.world.lavaLevels.delete(`${ox + 9},${y + 1},${oz + 3}`);
    this.world.setBlock(ox + 9, y + 1, oz + 3, B.LAVA);

    for (let i = 0; i < 120; i++) this.world.tickWater();
    for (let i = 0; i < 120; i++) this.world.tickLava();
    this.processMeshing(1000);

    this.player.pos = { x: ox + 7.5, y: y + 6.2, z: oz + 13.5 };
    this.player.vel = { x: 0, y: 0, z: 0 };
    this.player.yaw = 0;
    this.player.pitch = -0.48;
    this.player.flying = true;
    this.player.inventory.selected = 0;
    this.player.inventory.slots[0] = null;
    this.onInventoryChange();
    document.body.dataset.fluidtest = 'ready';
  }

  private setupBowTest(): void {
    this.player.mode = 'creative';
    this.player.inventory.selected = 0;
    this.player.inventory.slots[0] = { id: I.BOW, count: 1 };
    this.player.inventory.slots[1] = { id: I.ARROW, count: 64 };
    this.player.yaw = 0;
    this.player.pitch = 0;
    this.onInventoryChange();
    document.body.dataset.bowtest = 'ready';
  }

  // --- input wiring --------------------------------------------------------------

  private wireInput(): void {
    this.hud.onCloseAdvancements = () => {
      if (!this.disposed && this.state === 'playing') this.input.requestLock();
    };
    this.renderer.canvas.addEventListener('mousedown', () => {
      this.audio.ensure();
      if (this.state === 'playing' && !this.input.pointerLocked) this.input.requestLock();
    });

    // back from a call or another app: the game waits at the pause screen (the shared world never stops)
    this.input.onHidden = () => { if (!this.net) this.openPause(); };
    this.input.onPointerLockChange = (locked) => {
      if (!locked && this.input.touchActive) return; // switched to the touch layout
      if (!locked) {
        if (this.suppressPauseOnUnlock) { this.suppressPauseOnUnlock = false; return; }
        if (this.hud.isAdvancementsOpen()) return;
        if (this.hud.isControlsOpen()) return; // the controls page freed the mouse
        if (this.state === 'playing') this.openPause();
      }
    };

    this.input.onMouseDown = (button) => this.capture(() => {
      if (button === 0) {
        this.player.onLeftClick();
        const t = this.player.target;
        if (t && t.id === B.NOTE_BLOCK && this.state === 'playing' && this.input.active) this.redstone.playNote(t.x, t.y, t.z);
      }
      // middle click: pick block
      if (button === 1 && this.state === 'playing' && this.input.active) this.player.pickBlock();
    });

    this.input.onWheel = (delta) => {
      if (this.state !== 'playing') return;
      this.player.selectSlot(this.player.inventory.selected + delta);
    };

    this.input.onKeyDown = (code, doubleTap) => {
      if (this.disposed) return;
      if (code.startsWith('Digit')) {
        const n = parseInt(code.slice(5), 10);
        if (n >= 1 && n <= 9 && this.state === 'playing') this.player.selectSlot(n - 1);
        return;
      }
      // rebindable actions (Keybinds.ts); several can share a key
      for (const act of actionsFor(code)) this.onAction(act, doubleTap);
      switch (code) {
        case 'F3':
          this.hud.setDebugVisible(!this.hud.isDebugVisible());
          break;
        case 'F1':
          // hide the whole HUD (and the hand) for clean views
          if (this.state === 'playing' || this.state === 'paused') this.setHudHidden(!this.hud.isHudHidden());
          break;
        case 'F2':
          if (this.state !== 'loading') this.takeScreenshot();
          break;
        case 'Escape':
          // with pointer lock active the browser eats Esc; this handles menus
          if (this.hud.isControlsOpen()) this.closeControls();
          else if (this.state === 'container') this.closeContainer();
          else if (this.hud.isAdvancementsOpen()) this.hud.hideAdvancements();
          else if (this.state === 'sleeping') this.leaveBed();
          else if (this.state === 'paused') this.resume();
          break;
      }
    };

    // tapping a hotbar slot selects it (touch + a convenience on desktop)
    this.hud.onHotbarSelect = (i) => { if (this.state === 'playing') this.player.selectSlot(i); };
    // the container panel's ✕ button closes it (essential on touch — no Esc key)
    this.hud.onCloseContainer = () => this.closeContainer();

    // touch: holding a hotbar slot drops its items, "…" opens the inventory
    this.hud.onHotbarDrop = (i, all) => {
      if (this.state !== 'playing') return;
      this.player.selectSlot(i);
      this.capture(() => this.player.dropSelected(all));
    };
    this.hud.onHotbarMore = () => { if (this.state === 'playing') this.openInventory(); };

    // on phones/tablets: Bedrock-style stick / D-pad, tap & hold on the world,
    // jump / sneak / fly buttons — no pointer lock. A touch laptop flips
    // between this and mouse + keyboard with whichever was used last.
    if (isTouchDevice()) {
      this.touch = new TouchControls(this.app.root, this.input, {
        onInventory: () => {
          if (this.state === 'playing') this.openInventory();
          else if (this.state === 'container') this.closeContainer();
        },
        onFly: () => this.onAction('fly', false),
        onPause: () => {
          if (this.state === 'playing') this.openPause();
          else if (this.state === 'paused') this.resume();
        },
        onChat: () => this.openChat(true),
        onPlayers: () => {
          if (this.input.keys.has('@players')) { this.input.keys.delete('@players'); return; }
          this.input.keys.add('@players');
          this.onAction('players', false);
        },
        onJumpDouble: () => this.onAction('jump', true),
        onContext: () => { if (this.state === 'playing') this.input.queueRightClick(); },
        onPick: () => { if (this.state === 'playing') this.capture(() => this.player.pickBlock()); },
        onShowHud: () => this.setHudHidden(false),
        tapAction: () => (this.player.touchTapAttacks() ? 'attack' : 'use'),
        holdAction: () => (this.player.touchHoldUses() ? 'use' : 'mine'),
        onSwap: () => { if (this.state === 'playing') this.player.selectSlot(this.hud.previousSlot); },
        swapItem: () => this.hud.previousItem(this.player.inventory),
      });
      this.setTouchMode(touchUI());
      this.unsubInputMode = onInputMode((on) => this.setTouchMode(on));
    }
  }

  /** Hand the touch overlay this frame's state (button roles, the mob
   *  context button, the breaking ring), and keep swinging at a mob while a
   *  finger is held on it — each time the attack has recharged, as on Bedrock. */
  private touchFrame(): void {
    const t = this.touch!;
    const p = this.player;
    const centred = p.aimedEntity(p.lookDir());
    t.frame({
      flying: p.flying,
      swimming: p.swimming,
      riding: p.isRiding(),
      breaking: p.breaking ? p.breaking.progress : -1,
      context: centred ? this.entities.interactLabel(centred, p.heldId()) : null,
      multiplayer: !!this.net,
      creative: p.mode === 'creative',
      sprinting: p.sprinting,
    });
    if (t.mining && p.attackCharge() >= 1 && p.aimedEntity()) this.input.onMouseDown(0);
  }

  /** The first-time touch guide (or again, from the options). */
  startTutorial(): void {
    if (!this.touch) return;
    this.tutorial?.end();
    this.tutorial = new TouchTutorial(this.touch);
  }

  /** The browser can take the graphics away (a phone short of memory, a driver
   *  reset). Pause and say so; carry on when it gives them back. */
  private watchGraphics(): void {
    const cv = this.renderer.canvas;
    let clear: (() => void) | null = null;
    cv.addEventListener('webglcontextlost', (e) => {
      e.preventDefault(); // or it never comes back
      if (this.disposed) return;
      this.glLost = true;
      if (this.state === 'playing') this.openPause();
      clear = showProblem(this.app.root, 'Graphics interrupted',
        'The browser stopped the 3D view, usually because the device ran short of memory. It often comes back by itself in a moment. You can also save and reload the page.', [
          { label: 'Save and Reload', primary: true, run: () => { void this.saveGame().finally(() => location.reload()); } },
          { label: 'Keep Waiting', run: () => clear?.() },
        ]);
    });
    cv.addEventListener('webglcontextrestored', () => {
      this.glLost = false;
      clear?.();
      if (!this.disposed) this.hud.toast('Graphics are back');
    });
  }

  /** F1 / pause menu "Hide HUD": the HUD and the hand go (touch keeps an eye button to undo it). */
  private setHudHidden(off: boolean): void {
    this.hud.setHudHidden(off);
    this.renderer.setHeldVisible(!off);
  }

  /** Switch between the touch layout and mouse + keyboard (pointer lock). */
  private setTouchMode(on: boolean): void {
    this.input.touchActive = on;
    this.input.moveAxis = null;
    this.input.aimNDC = null;
    this.input.aimOff = false;
    this.input.keys.delete('@players');
    if (on) this.input.exitLock();
    else this.touch?.clearSneak();
    // hide now; the frame loop shows it again while playing in touch mode
    this.touch?.setVisible(false);
    this.touchVisible = false;
  }

  // --- UI state machine ---------------------------------------------------------------

  private closeControls(): void {
    this.hud.toggleControls(); // closes it
    if (this.state === 'playing') this.input.requestLock();
  }

  /** Render one frame and hand the canvas to `use` in the same task (the
   *  WebGL buffer is only readable right after it was drawn). */
  private withFreshFrame<T>(use: (c: HTMLCanvasElement) => T): T | null {
    try {
      const eye = this.renderer.camera.position;
      const inLava = this.world.getBlock(Math.floor(eye.x), Math.floor(eye.y), Math.floor(eye.z)) === B.LAVA;
      this.renderer.render(this.player.underwaterEye() ? 'water' : inLava ? 'lava' : 'air');
      return use(this.renderer.canvas);
    } catch {
      return null;
    }
  }

  /** F2: save the current view as a PNG download. */
  private takeScreenshot(): void {
    const url = this.withFreshFrame((c) => c.toDataURL('image/png'));
    if (!url) { this.hud.toast('Screenshot failed'); return; }
    const d = new Date();
    const pad = (n: number): string => String(n).padStart(2, '0');
    const name = `voxelcraft_${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}.${pad(d.getMinutes())}.${pad(d.getSeconds())}.png`;
    const download = (): void => {
      const a = document.createElement('a');
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      this.hud.screenshotFlash(name);
    };
    // on a phone a download lands in a files folder (iOS just opens the
    // image): the share sheet offers "Save Image" to the photo gallery
    const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
    if (touchUI() && nav.share && nav.canShare) {
      const bin = atob(url.slice(url.indexOf(',') + 1));
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const file = new File([bytes], name, { type: 'image/png' });
      if (nav.canShare({ files: [file] })) {
        nav.share({ files: [file], title: 'Voxelcraft' }).then(
          () => this.hud.screenshotFlash(name),
          (err: Error) => { if (err?.name !== 'AbortError') download(); },
        );
        return;
      }
    }
    download();
  }

  /** Title-card extras: a small thumbnail of the current view, play time, dimension. */
  private recordWorldCard(): void {
    // a card-sized JPEG of the current view (small enough for localStorage)
    const thumb = this.glLost ? null : this.withFreshFrame((src) => {
      const c = document.createElement('canvas');
      c.width = 128; c.height = 72;
      const ar = src.width / src.height, tr = 128 / 72;
      const sw = ar > tr ? src.height * tr : src.width, sh = ar > tr ? src.height : src.width / tr;
      const cx = c.getContext('2d')!;
      cx.drawImage(src, (src.width - sw) / 2, (src.height - sh) / 2, sw, sh, 0, 0, 128, 72);
      // some browsers hand back an empty frame while the page is being closed:
      // keep the last good picture then
      const px = cx.getImageData(0, 0, 128, 72).data;
      let lit = false;
      for (let i = 0; i < px.length && !lit; i += 52) lit = px[i] + px[i + 1] + px[i + 2] > 0;
      return lit ? c.toDataURL('image/jpeg', 0.72) : null;
    });
    if (thumb) recordWorldMeta(this.slot, { thumb });
    recordWorldMeta(this.slot, {
      playSec: (this.playSecBase ?? 0) + this.elapsed,
      dim: this.world.dimension,
      day: Math.floor(this.worldDays) + 1,
    });
  }

  private openPause(): void {
    if (this.state !== 'playing') return;
    this.state = 'paused';
    this.input.exitLock();
    this.hud.showPause(this.pauseHandlers(), this.player.mode, this.world.viewDist);
  }

  private pauseHandlers() {
    return {
      onResume: () => this.resume(),
      onSave: () => this.saveGame(),
      onSaveQuit: () => void this.saveAndQuit(),
      onToggleMode: () => {
        this.player.mode = this.player.mode === 'survival' ? 'creative' : 'survival';
        if (this.player.mode === 'survival') this.player.flying = false;
        this.onInventoryChange();
        this.hud.showPause(this.pauseHandlers(), this.player.mode, this.world.viewDist);
      },
      onViewDist: (n: number) => {
        this.world.viewDist = n;
        this.renderer.setViewDistance(n);
        this.hud.showPause(this.pauseHandlers(), this.player.mode, this.world.viewDist);
      },
      onToggleMusic: () => {
        this.audio.setMusic(!this.audio.musicOn);
        this.hud.showPause(this.pauseHandlers(), this.player.mode, this.world.viewDist);
      },
      onToggleSound: () => {
        this.audio.setSound(!this.audio.soundOn);
        this.hud.showPause(this.pauseHandlers(), this.player.mode, this.world.viewDist);
      },
      musicOn: () => this.audio.musicOn,
      soundOn: () => this.audio.soundOn,
      onPack: (files: File[]) => void this.applyPack(files),
      mouseSens: () => getControls().mouseSens,
      touchLook: () => getControls().touchLook,
      onMouseSens: (mult: number) => { setControls({ mouseSens: mult }); },
      onTouchLook: (mult: number) => { setControls({ touchLook: mult }); },
      onAdvancements: () => this.hud.toggleAdvancements(this.adv.list()),
      onScreenshot: () => this.takeScreenshot(),
      onHideHud: () => { this.resume(); this.setHudHidden(true); },
      onTutorial: () => { this.resume(); this.startTutorial(); },
    };
  }

  private resume(): void {
    if (this.state !== 'paused') return;
    this.hud.hidePause();
    this.state = 'playing';
    this.input.clearClicks();
    this.input.requestLock();
  }

  /** A rebindable action's key went down (see Keybinds.ts). */
  private onAction(act: Action, doubleTap: boolean): void {
    const playing = this.state === 'playing';
    switch (act) {
      case 'forward':
        if (doubleTap && playing) this.player.sprinting = true;
        break;
      case 'jump':
        if (doubleTap && playing && this.player.mode === 'creative') this.player.toggleFly();
        break;
      case 'sneak':
        if (playing) this.player.onSneakPressed();
        break;
      case 'fly':
        if (playing) {
          if (this.player.mode !== 'creative') { this.hud.toast('Flying is for Creative mode'); break; }
          this.player.toggleFly();
          this.hud.toast(this.player.flying ? 'Flying enabled' : 'Flying disabled');
        }
        break;
      case 'advancements':
        if (this.hud.isAdvancementsOpen()) this.hud.hideAdvancements();
        else if (playing) {
          this.suppressPauseOnUnlock = this.input.pointerLocked;
          this.input.exitLock();
          this.hud.toggleAdvancements(this.adv.list());
        }
        break;
      case 'drop':
        // tosses one of the held item; with Ctrl held, the whole stack (vanilla)
        if (playing && this.input.active) this.player.dropSelected(this.input.down('ControlLeft'));
        break;
      case 'inventory':
        if (playing && this.input.active) this.openInventory();
        else if (this.state === 'container') this.closeContainer();
        break;
      case 'controls':
        if (this.hud.isControlsOpen()) this.closeControls();
        else if (playing) {
          this.input.exitLock();
          this.hud.toggleControls(() => { if (this.state === 'playing') this.input.requestLock(); });
        }
        break;
      case 'chat':
        if (playing) this.openChat();
        break;
      case 'players':
        if (playing) { const l = this.playerListRows(); this.chat.showPlayers(l.title, l.rows); }
        break;
      case 'back': case 'left': case 'right': case 'sprint':
        break; // held-only: read each frame through Input.held
    }
  }

  private openInventory(): void {
    const kind = this.player.mode === 'creative' ? 'creative' : 'inventory';
    this.container = {
      kind,
      craftW: kind === 'inventory' ? 2 : 0,
      craftGrid: kind === 'inventory' ? new Array(4).fill(null) : [],
      furnace: null,
      chest: null,
      trades: [],
    };
    this.containerPos = null;
    this.containerDim = null;
    this.state = 'container';
    this.input.clearClicks();
    this.input.exitLock();
    this.hud.openContainer(this.container, this.player.inventory, this.player.mode);
  }

  private openBlockContainer(
    kind: 'table' | 'furnace' | 'chest', x: number, y: number, z: number, leasedDim: Dim | null = null,
  ): void {
    if (kind === 'furnace' || kind === 'chest') {
      const key = `${x},${y},${z}`;
      if (this.sync && leasedDim === null) {
        if (this.openingContainer) return;
        const dim = this.world.dimension;
        const request = `${dim}|${key}`;
        this.openingContainer = request;
        void this.sync.acquireContainer(dim, key).then((lease) => {
          const stillRequested = this.openingContainer === request;
          if (stillRequested) this.openingContainer = null;
          if (!lease.ok) {
            if (!this.disposed && stillRequested) {
              this.hud.toast(lease.owner ? `${lease.owner} is using that container` : 'Could not open container');
            }
            return;
          }
          const id = this.world.getBlock(x, y, z);
          const stillThere = kind === 'furnace'
            ? id === B.FURNACE || id === B.FURNACE_LIT
            : id === B.CHEST || id === B.CHEST_LOOT || id === B.BARREL;
          const near = Math.hypot(
            this.player.pos.x - (x + 0.5), this.player.pos.y + this.player.eyeHeight() - (y + 0.5),
            this.player.pos.z - (z + 0.5),
          ) <= 6;
          if (this.disposed || !stillRequested || this.state !== 'playing' || this.world.dimension !== dim || !stillThere || !near) {
            this.sync?.releaseContainer(dim, key);
            if (!this.disposed && stillRequested && !stillThere) this.hud.toast('That container is no longer there');
            else if (!this.disposed && stillRequested && !near) this.hud.toast('Too far away from container');
            return;
          }
          // The original input capture ended while awaiting the server. Start
          // a fresh one so a first-open loot roll and the baseline BE are sent.
          this.capture(() => this.openBlockContainer(kind, x, y, z, dim));
        });
        return;
      }
      let st = this.world.blockEntities.get(key);
      if (!st || (kind === 'furnace' ? st.type !== 'furnace' : st.type !== 'chest')) {
        st = kind === 'furnace' ? new FurnaceState() : new ChestState();
        // generated chests roll loot on first open, then become normal chests
        if (kind === 'chest' && this.world.getBlock(x, y, z) === B.CHEST_LOOT) {
          if (this.world.dimension === 'nether') fillNetherChest((st as ChestState).slots, this.world.generator.seed, x, y, z);
          else this.rollLoot(st as ChestState);
          this.world.setBlock(x, y, z, B.CHEST);
          this.audio.play('level');
          this.adv.unlock('dungeon');
        }
        this.world.blockEntities.set(key, st);
      }
      this.container = {
        kind,
        craftW: 0,
        craftGrid: [],
        furnace: st.type === 'furnace' ? st : null,
        chest: st.type === 'chest' ? st : null,
        trades: [],
      };
      this.containerPos = key;
      this.containerDim = leasedDim;
      // Always publish a baseline after a grant. The server may not have seen
      // an untouched/generated container before it issued the lease.
      if (leasedDim) this.sync?.commitContainer(leasedDim, key, this.buildPlayerSave());
    } else {
      this.container = { kind: 'table', craftW: 3, craftGrid: new Array(9).fill(null), furnace: null, chest: null, trades: [] };
      this.containerPos = null;
      this.containerDim = null;
    }
    this.state = 'container';
    this.input.clearClicks();
    if (kind === 'chest') this.audio.play('chestOpen');
    this.input.exitLock();
    this.hud.openContainer(this.container, this.player.inventory, this.player.mode);
  }

  /** Open the villager trade screen. Trades mutate the villager entity directly. */
  private openTrade(villager: Entity): void {
    this.container = {
      kind: 'trade',
      craftW: 0,
      craftGrid: [],
      furnace: null,
      chest: null,
      trades: villager.trades,
    };
    this.containerPos = null;
    this.containerDim = null;
    this.tradeVillager = villager;
    this.state = 'container';
    this.input.clearClicks();
    this.input.exitLock();
    this.hud.openContainer(this.container, this.player.inventory, this.player.mode);
  }

  /** Treasure tables for generated chests (huts + dungeons). */
  private rollLoot(chest: ChestState): void {
    const pool: [id: number, min: number, max: number, weight: number][] = [
      [I.IRON_INGOT, 1, 4, 4],
      [I.GOLD_INGOT, 1, 3, 2],
      [I.DIAMOND, 1, 1, 1],
      [I.APPLE, 1, 3, 4],
      [I.COOKED_BEEF, 1, 2, 2],
      [I.CARROT, 2, 5, 3],
      [I.POTATO, 2, 5, 3],
      [I.BEETROOT_SEEDS, 1, 4, 2],
      [I.BREAD, 1, 2, 2],
      [I.STRING, 1, 3, 2],
      [I.GUNPOWDER, 1, 3, 2],
      [I.ARROW, 2, 6, 3],
      [I.COAL, 2, 5, 4],
      [I.BOW, 1, 1, 1],
      [B.TORCH, 2, 6, 3],
      [B.PLANKS, 2, 8, 2],
      [I.PUMPKIN_SEEDS, 1, 3, 2],
      [I.MELON_SEEDS, 1, 3, 2],
      [I.EXPERIENCE_BOTTLE, 1, 3, 2],
      [I.GLASS_BOTTLE, 1, 3, 1],
      [I.WARP_PEARL, 1, 2, 1],
      [I.FIREWORK_ROCKET, 2, 5, 1],
      [I.GLIDER, 1, 1, 1],
      [I.MAP, 1, 1, 1],
      [I.AMETHYST, 1, 3, 2],
      [I.BOOK, 1, 3, 2],
      [I.POTION_HEALING, 1, 1, 1],
      [I.POTION_NIGHT_VISION, 1, 1, 1],
    ];
    if (this.world.generator.genV >= 2) pool.push(...WIDE_LOOT);
    const totalWeight = pool.reduce((s, e) => s + e[3], 0);
    const stacks = 3 + Math.floor(Math.random() * 3);
    for (let i = 0; i < stacks; i++) {
      let r = Math.random() * totalWeight;
      let entry = pool[0];
      for (const e of pool) { r -= e[3]; if (r <= 0) { entry = e; break; } }
      const count = entry[1] + Math.floor(Math.random() * (entry[2] - entry[1] + 1));
      const slot = Math.floor(Math.random() * chest.slots.length);
      if (!chest.slots[slot]) chest.slots[slot] = { id: entry[0], count };
    }
  }

  /** Both cells of the bed the given half belongs to, plus its facing. */
  private bedHalves(x: number, y: number, z: number): {
    foot: { x: number; z: number }; head: { x: number; z: number }; facing: number;
  } {
    const facing = this.world.bedFacings.get(`${x},${y},${z}`) ?? 0;
    const dvx = facing === 1 ? -1 : facing === 3 ? 1 : 0;
    const dvz = facing === 0 ? -1 : facing === 2 ? 1 : 0;
    const isHead = this.world.getBlock(x, y, z) === B.BED_HEAD;
    return {
      foot: isHead ? { x: x - dvx, z: z - dvz } : { x, z },
      head: isHead ? { x, z } : { x: x + dvx, z: z + dvz },
      facing,
    };
  }

  /** Right-clicking a bed, following vanilla's rules: beds detonate outside the
   *  Overworld, you may only sleep from dusk until just before dawn (or through
   *  a thunderstorm), the bed must be unobstructed, and no monster may be within
   *  8 blocks. Using a bed always sets the respawn point. */
  private useBed(x: number, y: number, z: number): void {
    // Nether: no sleeping — the bed explodes in your face (vanilla behaviour)
    if (this.world.dimension !== 'overworld') {
      const { foot, head } = this.bedHalves(x, y, z);
      this.world.setBlock(foot.x, y, foot.z, B.AIR);
      this.world.setBlock(head.x, y, head.z, B.AIR);
      this.world.bedFacings.delete(`${foot.x},${y},${foot.z}`);
      this.world.bedFacings.delete(`${head.x},${y},${head.z}`);
      this.entities.explode(x + 0.5, y + 0.5, z + 0.5, 3.2);
      this.hud.toast('The bed exploded!');
      return;
    }
    // using a bed claims it as the respawn point (announced once per bed)
    const { foot: spawnFoot } = this.bedHalves(x, y, z);
    const prev = this.spawnPoint;
    const newSpawn = { x: spawnFoot.x + 0.5, y: y + 1, z: spawnFoot.z + 0.5 };
    const spawnChanged = !prev || prev.x !== newSpawn.x || prev.y !== newSpawn.y || prev.z !== newSpawn.z;
    this.spawnPoint = newSpawn;
    this.nether.clearAnchor(); // one spawn point: the bed replaces an anchor
    this.adv.unlock('bed');
    // sleep window: dusk (0.52) until just before dawn (0.98), or any time in a
    // thunderstorm — mirrors Minecraft's 12542..23459 tick window
    const storming = this.weather.kind === 'thunder' && this.weather.intensity > 0.2;
    const canSleep = (this.dayTime > 0.52 && this.dayTime < 0.98) || storming;
    if (!canSleep) {
      this.hud.toast(spawnChanged
        ? 'Respawn point set - you can only sleep at night or during a thunderstorm'
        : 'You can only sleep at night or during a thunderstorm');
      this.audio.play('fail');
      return;
    }
    const { foot, head, facing } = this.bedHalves(x, y, z);
    if (isSolid(this.world.getBlock(foot.x, y + 1, foot.z))
      || isSolid(this.world.getBlock(head.x, y + 1, head.z))) {
      this.hud.toast('This bed is obstructed');
      this.audio.play('fail');
      return;
    }
    const p = this.player.pos;
    if (this.entities.hostileNear(p.x, p.y + 1, p.z, 8)) {
      this.hud.toast('You may not rest now; there are monsters nearby');
      this.audio.play('fail');
      return;
    }
    // camera hovers over the pillow looking down the bed. It stays inside the
    // bed's own column so a headboard wall can never clip into view.
    const dvx = facing === 1 ? -1 : facing === 3 ? 1 : 0;
    const dvz = facing === 0 ? -1 : facing === 2 ? 1 : 0;
    this.startSleep({ cx: head.x + 0.5, cz: head.z + 0.5, y, yaw: Math.atan2(dvx, dvz) });
    if (spawnChanged) this.hud.toast('Respawn point set');
  }

  /** Get into bed: lie down, then fade out, skip to dawn and fade back in. The
   *  whole sequence is driven from the frame loop so Leave Bed can cancel it. */
  private startSleep(bed: { cx: number; cz: number; y: number; yaw: number }): void {
    if (this.state !== 'playing') return;
    this.state = 'sleeping';
    this.sleepBed = bed;
    this.sleepT = 0;
    this.sleepSkipped = false;
    this.sleepHp = this.player.hp;
    this.input.exitLock();
    this.player.vel.x = 0; this.player.vel.z = 0;
    this.audio.play('click');
    this.hud.showSleepPrompt(() => this.leaveBed());
    this.hud.setCrosshairVisible(false);
    this.renderer.setHeldVisible(false);
    this.netNightSkip = false;
    this.net?.send({ t: 'sleep', on: true });
  }

  /** Out of bed — either by choice (Leave Bed / Esc) or after waking at dawn. */
  private leaveBed(): void {
    if (this.state !== 'sleeping') return;
    this.state = 'playing';
    this.sleepBed = null;
    this.net?.send({ t: 'sleep', on: false });
    this.hud.hideSleepPrompt();
    this.hud.setSleepFade(0);
    this.hud.setCrosshairVisible(true);
    this.renderer.setHeldVisible(true);
    this.input.requestLock();
  }

  /** Sleep timeline (seconds): 0–1.2 lying awake, 1.2–1.9 fade to black, the
   *  night skips at 1.9, 1.9–2.7 fade back in, wake at 2.7. */
  private updateSleep(dt: number): void {
    if (!this.sleepBed) return;
    this.sleepT += dt;
    const t = this.sleepT;
    this.player.vel.x = 0; this.player.vel.z = 0;
    if (this.player.hp < this.sleepHp) { this.leaveBed(); this.hud.toast('Something hurt you awake'); return; }
    this.sleepHp = this.player.hp;
    if (t < 1.2) {
      this.hud.setSleepFade(0);
      return;
    }
    // multiplayer: lie awake until the server says everyone is in bed
    if (this.net && !this.netNightSkip) {
      this.sleepT = 1.2;
      this.hud.setSleepFade(0);
      return;
    }
    if (t < 1.9) {
      this.hud.setSleepFade((t - 1.2) / 0.7);
      return;
    }
    if (!this.sleepSkipped) {
      this.sleepSkipped = true;
      if (this.dayTime > 0.001) this.worldDays++; // the next morning is a new day
      this.dayTime = 0.0;       // sunrise
      this.nightsAwake = 0;     // sleeping clears phantom insomnia
      this.wasNight = false;
      this.survivedNight = false;
      this.weather.setKind('clear'); // vanilla: sleeping clears rain/thunder
      this.hud.hideSleepPrompt();
      this.audio.play('level');
    }
    if (t < 2.7) {
      this.hud.setSleepFade(1 - (t - 1.9) / 0.8);
      return;
    }
    this.leaveBed();
    this.hud.toast('Good morning');
  }

  /** Is rain falling on this spot right now (Overworld, open sky, not snow)? */
  private isRainingOn(x: number, y: number, z: number): boolean {
    const w = this.weather;
    if (this.world.dimension !== 'overworld' || w.kind === 'clear' || w.intensity < 0.3) return false;
    const biome = this.world.generator.biomeAt(Math.floor(x), Math.floor(z));
    if (biome === 'desert') return false;
    return this.world.skyLight(Math.floor(x), Math.floor(y) + 1, Math.floor(z)) >= 0.99;
  }

  /** Elect one client to advance shared world simulation. With a cell position,
   *  only players expected to have that chunk loaded participate, so a distant
   *  lower-id client cannot freeze a furnace it cannot see. */
  private isSimulationAuthority(x?: number, z?: number): boolean {
    if (!this.net) return true;
    let owner = this.net.id;
    const cx = x === undefined ? 0 : Math.floor(x / CX);
    const cz = z === undefined ? 0 : Math.floor(z / CZ);
    for (const other of this.remotes?.list() ?? []) {
      const pose = other.pose;
      if (!pose) {
        // A just-joined lower id is included briefly until its first pose, which
        // avoids two simulators during initial synchronization.
        owner = Math.min(owner, other.id);
        continue;
      }
      if (pose.dim !== this.world.dimension) continue;
      if (x !== undefined && z !== undefined) {
        const radius = Math.max(2, Math.min(32, Math.floor(pose.view ?? 8))) + 3;
        const dx = Math.floor(pose.x / CX) - cx;
        const dz = Math.floor(pose.z / CZ) - cz;
        if (dx * dx + dz * dz > radius * radius) continue;
      }
      owner = Math.min(owner, other.id);
    }
    return owner === this.net.id;
  }

  /** Random lava ticks are sampled only within 16 blocks of each player. Use
   *  that actual coverage, rather than chunk view distance, when suppressing a
   *  duplicate sample from another nearby client. */
  private isRandomTickAuthority(x: number, z: number): boolean {
    if (!this.net) return true;
    let owner = this.net.id;
    for (const other of this.remotes?.list() ?? []) {
      const pose = other.pose;
      if (!pose) { owner = Math.min(owner, other.id); continue; }
      if (pose.dim !== this.world.dimension || Math.abs(pose.x - (x + 0.5)) > 17 ||
        Math.abs(pose.z - (z + 0.5)) > 17) continue;
      owner = Math.min(owner, other.id);
    }
    return owner === this.net.id;
  }

  /** Fire consumes block entities through the same lifecycle as other block
   *  destruction, preserving all per-stack metadata in the spilled drops. */
  private burnBlockFromFire(x: number, y: number, z: number, id: number): void {
    if (this.world.getBlock(x, y, z) !== id) return;
    const key = `${x},${y},${z}`;
    if (this.sync?.isContainerProtected(this.world.dimension, key)) return;
    const be = this.world.blockEntities.get(key);
    if (be) {
      // FireSystem invokes this only for a source flame owned by this client.
      // Do not elect again at the adjacent target: a chunk-boundary difference
      // could otherwise destroy the block entity without spilling its items.
      const spill = be.type === 'furnace' ? [be.input, be.fuel, be.output] : be.slots;
      for (const s of spill) {
        if (s) this.entities.spawnDrop(x + 0.5, y + 0.5, z + 0.5, s.id, s.count, s.dur, s.mob, s.ench);
      }
      this.world.blockEntities.delete(key);
    }
    this.world.setBlock(x, y, z, B.AIR);
  }

  /** Fire upkeep at 20 Hz: flames spread/burn out, mobs standing in fire
   *  scorch, and rain puts out a burning player. */
  private tickFire(dt: number): void {
    this.fireAcc += dt;
    if (this.fireAcc >= 0.25) {
      this.capture(() => this.fire.tick(this.fireAcc));
      this.fireAcc = 0;
    }
    const p = this.player;
    if (p.fireT > 0 && this.isRainingOn(p.pos.x, p.pos.y + 1, p.pos.z)) p.fireT = 0;
    this.mobBurnAcc += dt;
    if (this.mobBurnAcc < 0.5 || this.fire.count === 0) return;
    this.mobBurnAcc = 0;
    for (const e of this.entities.entities) {
      if (e.dead || !this.entities.isMob(e)) continue;
      const bx = Math.floor(e.pos.x), bz = Math.floor(e.pos.z);
      const by = Math.floor(e.pos.y);
      if (this.world.getBlock(bx, by, bz) === B.FIRE || this.world.getBlock(bx, by + 1, bz) === B.FIRE) {
        this.entities.hurt(e, 1, Math.random() - 0.5, Math.random() - 0.5);
      }
    }
  }

  /** Lightning struck at (x,y,z): ignite TNT, scorch mobs, flash + thunder. */
  /** Another player's lightning strike: the flash, thunder and sparks (what
   *  it set alight arrives as cells, what it hurt as hits). */
  private showRemoteBolt(x: number, y: number, z: number): void {
    this.weather.flash();
    this.audio.thunder(Math.hypot(x - this.player.pos.x, z - this.player.pos.z));
    this.entities.spawnBlockParticles(x, y - 1, z, B.TORCH, 14);
  }

  private onLightning(x: number, y: number, z: number): void {
    this.net?.send({ t: 'fx', fx: { k: 'bolt', x, y, z } });
    this.audio.thunder(Math.hypot(x - this.player.pos.x, z - this.player.pos.z));
    this.adv.unlock('thunder');
    // the bolt can set the strike point alight
    if (Math.random() < 0.6) this.fire.ignite(x, y, z);
    // ignite exposed TNT
    for (let dy = -1; dy <= 1; dy++) {
      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          const bx = x + dx, by = y + dy, bz = z + dz;
          if (this.world.getBlock(bx, by, bz) === B.TNT) {
            this.world.setBlock(bx, by, bz, B.AIR);
            this.entities.spawnTnt(bx, by, bz);
          }
        }
      }
    }
    // visual: spark particles + a small flash burst at the strike point
    this.entities.spawnBlockParticles(x, y - 1, z, B.TORCH, 14);
    // damage surface entities caught in the bolt
    this.entities.lightningDamage(x, y, z);
  }

  private closeContainer(): void {
    if (this.state !== 'container') return;
    this.dismissContainer(true);
  }

  /** Close the UI and return cursor/crafting items. Death uses resume=false so
   *  it cannot briefly reacquire pointer lock before the death screen opens. */
  private dismissContainer(resume: boolean): void {
    // Return a cursor stack first, then atomically pair the final container
    // snapshot with the matching player inventory before releasing the lease.
    const pos = this.containerPos;
    const dim = this.containerDim;
    this.hud.closeContainer();
    if (pos && dim) {
      this.inventorySaveGeneration++;
      this.sync?.commitContainer(dim, pos, this.buildPlayerSave());
      this.sync?.releaseContainer(dim, pos);
    }
    if (this.container?.kind === 'chest') this.audio.play('chestClose');
    this.container = null;
    this.containerPos = null;
    this.containerDim = null;
    this.input.clearClicks();
    if (resume) {
      this.state = 'playing';
      this.input.requestLock();
    }
  }

  private onDeath(): void {
    // Return the cursor and crafting-grid stacks before the inventory spills.
    // This also closes any chest/furnace overlay left open during an attack.
    if (this.state === 'container') this.dismissContainer(false);
    if (this.state === 'sleeping') this.leaveBed();
    this.diedNow = true;
    const deathPos = { ...this.player.pos };
    this.dropPlayerInventory(deathPos);
    // experience spills out as orbs; the recovery compass remembers the spot
    this.xpOrbs.spawn(deathPos.x, deathPos.y + 0.5, deathPos.z, this.player.deathXp());
    this.player.xpLevel = 0;
    this.player.xpProgress = 0;
    this.player.lastDeath = { x: deathPos.x, y: deathPos.y, z: deathPos.z, dim: this.world.dimension };
    this.player.gliding = false;
    this.state = 'dead';
    this.input.exitLock();
    this.hud.showDeath(
      () => {
        // a charged respawn anchor brings you back in the Nether
        const anchorSpot = this.nether.respawnAtAnchor();
        if (anchorSpot) {
          this.player.respawn(anchorSpot);
          this.hud.hideDeath();
          this.state = 'playing';
          this.input.requestLock();
          return;
        }
        // otherwise dying returns you to the Overworld (the Nether is a one-way
        // trip on death, like Minecraft)
        if (this.world.dimension !== 'overworld') {
          this.world.switchDimension('overworld');
          this.hud.setNetherTint(false);
        }
        let spawn = this.spawnPoint ?? this.world.generator.findSpawn();
        // force-generate the landing chunks so the player doesn't free-fall
        const ensureAround = (p: { x: number; z: number }): void => {
          const scx = Math.floor(p.x / CX), scz = Math.floor(p.z / CZ);
          for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) this.world.ensureChunk(scx + dx, scz + dz);
        };
        ensureAround(spawn);
        // a bed spawn only holds while the bed survives and isn't walled in
        if (this.spawnPoint) {
          const bx = Math.floor(spawn.x), by = Math.floor(spawn.y), bz = Math.floor(spawn.z);
          const bed = this.world.getBlock(bx, by - 1, bz);
          const blocked = isSolid(this.world.getBlock(bx, by, bz)) || isSolid(this.world.getBlock(bx, by + 1, bz));
          if ((bed !== B.BED && bed !== B.BED_HEAD) || blocked) {
            this.spawnPoint = null;
            spawn = this.world.generator.findSpawn();
            ensureAround(spawn);
            this.hud.toast('You have no home bed, or it was obstructed');
          }
        }
        this.player.respawn({ ...spawn });
        this.hud.hideDeath();
        this.state = 'playing';
        this.input.requestLock();
      },
      () => void this.saveAndQuit(),
      this.player.lastDamageCause,
      deathPos,
    );
  }

  private removeOtherHalf(x: number, y: number, z: number, was: number, now: number): void {
    const w = this.world;
    if (DOOR_LOWERS.has(was) || DOOR_UPPERS.has(was)) {
      if (DOOR_LOWERS.has(now) || DOOR_UPPERS.has(now)) return;
      const low = DOOR_LOWERS.has(was), oy = low ? y + 1 : y - 1;
      w.doorStates.delete(`${x},${low ? y : oy},${z}`);
      if ((low ? DOOR_UPPERS : DOOR_LOWERS).has(w.getBlock(x, oy, z))) w.setBlock(x, oy, z, B.AIR);
    } else if ((was === B.BED || was === B.BED_HEAD) && now !== B.BED && now !== B.BED_HEAD) {
      const facing = w.bedFacings.get(`${x},${y},${z}`);
      if (facing === undefined) return;
      const s = was === B.BED ? 1 : -1;
      const ox = x + (facing === 1 ? -s : facing === 3 ? s : 0), oz = z + (facing === 0 ? -s : facing === 2 ? s : 0);
      w.bedFacings.delete(`${x},${y},${z}`);
      if (w.getBlock(ox, y, oz) === (was === B.BED ? B.BED_HEAD : B.BED)) { w.setBlock(ox, y, oz, B.AIR); w.bedFacings.delete(`${ox},${y},${oz}`); }
    }
  }

  /** Portal travel: linking, landing and the transition live in NetherController. */
  private teleportPlayerDimension(): void {
    if (this.state === 'container') this.dismissContainer(true);
    this.nether.travel();
  }

  private dropPlayerInventory(pos: { x: number; y: number; z: number }): void {
    const inv = this.player.inventory;
    const dropSlot = (s: Slot): void => {
      if (!s) return;
      this.entities.spawnDrop(
        pos.x + (Math.random() - 0.5) * 0.7,
        pos.y + 0.8,
        pos.z + (Math.random() - 0.5) * 0.7,
        s.id,
        s.count,
        s.dur,
        s.mob,
        s.ench,
      );
    };
    for (let i = 0; i < inv.slots.length; i++) {
      dropSlot(inv.slots[i]);
      inv.slots[i] = null;
    }
    for (let i = 0; i < inv.armor.length; i++) {
      dropSlot(inv.armor[i]);
      inv.armor[i] = null;
    }
    inv.onChange();
  }

  private async applyPack(files: File[]): Promise<void> {
    const n = await this.atlas.loadResourcePack(files);
    if (n > 0) {
      // held item + hotbar use cached canvases; force a rebuild
      const held = this.player.heldId();
      const mob = this.player.heldMob();
      this.renderer.setHeldItem(-2 as number);
      this.renderer.setHeldItem(held, mob);
      this.onInventoryChange();
      this.hud.toast(`Resource pack applied (${n} textures)`);
    } else {
      this.hud.toast('No matching textures found in that folder');
    }
  }

  private onInventoryChange(): void {
    this.hud.refreshHotbar(this.player.inventory, this.player.mode);
    const worn = this.player.inventory.armor;
    if (worn.some((a) => a)) this.adv.unlock('suit_up');
    if (worn.some((a) => a && def(a.id).name.startsWith('diamond_'))) this.adv.unlock('diamond_armor');
    if (worn.every((a) => a && def(a.id).name.startsWith('netherite_'))) this.adv.unlock('netherite_armor');
    if (this.player.inventory.slots.some((s) => s && hasDef(s.id) && def(s.id).name === 'ancient_debris')) this.adv.unlock('hidden_depths');
    this.renderer.setHeldItem(this.player.heldId(), this.player.heldMob());
    // item-name popup when the hotbar selection (or its item) changes
    const sel = this.player.inventory.selected;
    const heldId = this.player.heldId();
    const heldMob = this.player.heldMob();
    if (sel !== this.lastSelected || (heldId !== this.lastHeldId && heldId !== 0) || heldMob !== this.lastHeldMob) {
      if (heldId !== 0 && hasDef(heldId) && this.state !== 'container') {
        const hint =
          heldId === I.MOB_CATCHER ? 'Mob Catcher - right-click to throw it at a hostile mob' :
          heldId === I.MOB_CATCHER_FILLED && heldMob ? `Captured ${mobLabel(heldMob)} - right-click to release your pet` :
          heldId === I.COMPASS ? 'Compass - carry it to show heading on the minimap' :
          heldId === I.CLOCK ? 'Clock - carry it to show world time' :
          def(heldId).bow ? `${def(heldId).label} - hold right-click to draw, let go to shoot; needs arrows` :
          heldId === I.FISHING_ROD ? 'Fishing Rod - right-click water to cast, and again when the float dips' :
          heldId === I.SADDLE ? 'Saddle - right-click a tame horse or a strider' :
          heldId === I.BONE ? 'Bone - right-click a wolf to befriend it, or craft bone meal' :
          heldId === I.BONE_MEAL ? 'Bone Meal - right-click a crop, sapling or grass to make it grow' :
          heldId === I.FLINT_AND_STEEL ? 'Flint and Steel - right-click to light a fire or an obsidian portal frame' :
          heldId === I.WATER_BUCKET || heldId === I.LAVA_BUCKET ? `${def(heldId).label} - right-click to pour it out` :
          def(heldId).name === 'oak_boat' ? 'Oak Boat - right-click water, then right-click the boat to get in' :
          heldId === I.MINECART ? 'Minecart - right-click a rail to place it' :
          heldId === B.BED ? 'Bed - sleep through the night in it; it sets where you wake up' :
          def(heldId).armor && heldId !== I.GLIDER ? `${def(heldId).label} - right-click to put it on` :
          heldId === I.HOE ? 'Hoe - right-click dirt or grass to make farmland' :
          heldId === I.SHIELD ? 'Shield - hold right-click to block attacks from the front' :
          heldId === I.SPYGLASS ? 'Spyglass - hold right-click to zoom in' :
          heldId === I.SHEARS ? 'Shears - right-click a sheep for wool, or snip leaves whole' :
          heldId === I.BUCKET ? 'Bucket - scoop water or lava, or milk a cow' :
          heldId === I.MILK_BUCKET ? 'Milk Bucket - drink to clear all status effects' :
          heldId === I.MAP ? 'Explorer Map - hold it to see the land around you' :
          heldId === I.RECOVERY_COMPASS ? 'Recovery Compass - points to where you last died' :
          heldId === I.GLIDER ? 'Glider - wear it, then press jump while falling to glide' :
          heldId === I.FIREWORK_ROCKET ? 'Firework Rocket - right-click while gliding for a boost' :
          heldId === I.WARP_PEARL ? 'Warp Pearl - throw it to teleport where it lands' :
          heldId === I.GLASS_BOTTLE ? 'Glass Bottle - right-click water to fill it, then brew at a crafting table' :
          heldId === I.PUMPKIN_SEEDS || heldId === I.MELON_SEEDS ? `${def(heldId).label} - plant on farmland; fruit grows beside the stem` :
          heldId === B.ENCHANTING_TABLE ? 'Enchanting Table - right-click it holding a tool; bookshelves make it stronger' :
          heldId === B.ANVIL ? 'Anvil - right-click it holding a worn tool to mend it' :
          heldId === B.CAMPFIRE ? 'Campfire - right-click it with raw food to cook' :
          heldId === B.COMPOSTER ? 'Composter - fill it with plants to make bone meal' :
          (this.player.inventory.getSelected()?.ench) ? `${def(heldId).label} - ${Object.entries(this.player.inventory.getSelected()!.ench!).map(([k, v]) => enchantLabel(k, v)).join(', ')}` :
          heldId === I.SEEDS || heldId === I.CARROT || heldId === I.POTATO || heldId === I.BEETROOT_SEEDS
            ? `${def(heldId).label} - ${def(heldId).food ? "eat it, or plant it on farmland" : "plant on farmland"}` :
            def(heldId).label;
        this.hud.showItemName(hint, heldId);
      }
      this.lastSelected = sel;
      this.lastHeldId = heldId;
      this.lastHeldMob = heldMob;
    }
    // Entity pickup/drop and remote /give can happen while a leased panel is
    // open without a container-slot callback. Pair that inventory change with
    // the cell after the current synchronous action finishes.
    if (this.net && this.containerPos && this.containerDim) {
      const generation = ++this.inventorySaveGeneration;
      queueMicrotask(() => {
        if (this.disposed || generation !== this.inventorySaveGeneration || !this.net) return;
        const pos = this.containerPos;
        const dim = this.containerDim;
        if (pos && dim) this.sync?.commitContainer(dim, pos, this.buildPlayerSave());
      });
    }
  }

  // --- save ----------------------------------------------------------------------

  /** Items that live outside the inventory while a UI/projectile is active.
   *  Snapshot them without mutating the live UI, so autosave is invisible. */
  private pendingSaveItems(includeActiveCatchers: boolean): SlotData[] {
    const out: SlotData[] = [];
    const copy = (s: SlotData): SlotData => ({
      id: s.id,
      count: s.count,
      ...(s.dur !== undefined ? { dur: s.dur } : {}),
      ...(s.mob !== undefined ? { mob: s.mob } : {}),
      ...(s.ench ? { ench: { ...s.ench } } : {}),
    });
    if (this.state === 'container' && this.container) {
      for (const s of this.container.craftGrid) if (s) out.push(copy(s));
      // The creative inventory deliberately discards its synthetic cursor item.
      if (this.hud.cursor && this.container.kind !== 'creative') out.push(copy(this.hud.cursor));
    }
    // Creative throws do not consume their empty source item, so restoring an
    // empty projectile would duplicate it. A filled one still owns a captured
    // mob and must survive. Ground drops are single-player only; in multiplayer
    // they are shared network entities, not player-save contents.
    if (includeActiveCatchers) {
      for (const s of this.entities.pendingCatcherItems()) {
        if (this.player.mode === 'survival' || s.id === I.MOB_CATCHER_FILLED) out.push(copy(s));
      }
    }
    return out;
  }

  /** Return save-only transient stacks to the inventory. If a chest cursor made
   *  the inventory genuinely overflow, materialize the remainder at the
   *  player's feet rather than deleting it. */
  private restorePendingItems(items: SlotData[]): boolean {
    const inv = this.player.inventory;
    let allStored = true;
    for (const raw of items) {
      if (!raw || !hasDef(raw.id) || !Number.isFinite(raw.count) || raw.count <= 0) continue;
      let left = Math.floor(raw.count);
      const max = def(raw.id).stack;
      const plain = raw.dur === undefined && raw.mob === undefined && !raw.ench;
      if (plain) {
        for (const s of inv.slots) {
          if (left <= 0) break;
          if (!s || s.id !== raw.id || s.dur !== undefined || s.mob !== undefined || s.ench || s.count >= max) continue;
          const take = Math.min(max - s.count, left);
          s.count += take;
          left -= take;
        }
      }
      for (let i = 0; i < inv.slots.length && left > 0; i++) {
        if (inv.slots[i]) continue;
        const take = Math.min(max, left);
        inv.slots[i] = {
          id: raw.id,
          count: take,
          ...(raw.dur !== undefined ? { dur: raw.dur } : {}),
          ...(raw.mob !== undefined ? { mob: raw.mob } : {}),
          ...(raw.ench ? { ench: { ...raw.ench } } : {}),
        };
        left -= take;
      }
      if (left > 0) {
        allStored = false;
        this.entities.spawnDrop(this.player.pos.x, this.player.pos.y + 1, this.player.pos.z,
          raw.id, left, raw.dur, raw.mob, raw.ench);
      }
    }
    inv.onChange();
    return allStored;
  }

  private buildSave(includeActiveCatchers = false): SaveState {
    this.world.stashModified();

    const serializeBEs = (beMap: Map<string, BlockEntity>) => {
      const rec: Record<string, BlockEntitySave> = {};
      for (const [k, v] of beMap) {
        if (!v.isEmpty()) rec[k] = v.serialize();
      }
      return rec;
    };

    const serializeDoors = (doorMap: Map<string, DoorState>) => {
      const rec: Record<string, { facing: number; open: boolean; hingeRight: boolean; top?: boolean }> = {};
      for (const [k, v] of doorMap) {
        rec[k] = { facing: v.facing, open: v.open, hingeRight: !!v.hingeRight, top: !!v.top };
      }
      return rec;
    };

    const mapToRecord = <T>(m: Map<string, T>) => {
      const rec: Record<string, T> = {};
      for (const [k, v] of m) rec[k] = v;
      return rec;
    };

    const ow = this.world.dimData.overworld;
    const ne = this.world.dimData.nether;
    // Ground catchers are ordinary saved drops now; only a still-flying orb
    // needs the pending-item recovery path.
    const pendingItems = this.pendingSaveItems(includeActiveCatchers);
    const drops = this.entities.saveDrops();

    return {
      version: SAVE_VERSION,
      seed: this.world.seed, genV: this.world.generator.genV,
      gameMode: this.player.mode,
      player: this.player.serialize(),
      inventory: this.player.inventory.serialize(),
      ...(pendingItems.length ? { pendingItems } : {}),
      dimension: this.world.dimension,
      
      world: mapToRecord(ow.savedChunks),
      blockEntities: serializeBEs(ow.blockEntities),
      doors: serializeDoors(ow.doorStates),
      torches: mapToRecord(ow.torchFacings),
      beds: mapToRecord(ow.bedFacings),
      water: mapToRecord(ow.waterLevels),
      lava: mapToRecord(ow.lavaLevels),
      fluidV: 2,
      redstonePower: mapToRecord(ow.redstonePower),
      redstoneStates: mapToRecord(ow.redstoneStates),
      pistonFacings: mapToRecord(ow.pistonFacings),
      
      worldNether: mapToRecord(ne.savedChunks),
      blockEntitiesNether: serializeBEs(ne.blockEntities),
      doorsNether: serializeDoors(ne.doorStates),
      torchesNether: mapToRecord(ne.torchFacings),
      bedsNether: mapToRecord(ne.bedFacings),
      waterNether: mapToRecord(ne.waterLevels),
      lavaNether: mapToRecord(ne.lavaLevels),
      redstonePowerNether: mapToRecord(ne.redstonePower),
      redstoneStatesNether: mapToRecord(ne.redstoneStates),
      pistonFacingsNether: mapToRecord(ne.pistonFacings),
      
      environment: { dayTime: this.dayTime },
      villageSpawns: this.world.generator.villageSpawns.map((s) => ({ ...s })),
      pets: this.entities.savePets(),
      ...(drops.length ? { drops } : {}),
      carts: this.entities.saveCarts(),
      boats: this.entities.saveBoats(),
      advancements: this.adv.serialize(),
      ...(this.fire.count > 0 ? { fires: this.fire.serialize() } : {}),
      campfires: this.campfires.serialize(),
      nether: this.nether.serialize(),
      ...(this.spawnPoint ? { spawn: { ...this.spawnPoint } } : {}),
      ...(this.home ? { home: { ...this.home } } : {}),
      lastPlayed: Date.now(),
    };
  }

  /** Save without quitting (pause-menu Save button + autosave). */
  async saveGame(includeActiveCatchers = false): Promise<boolean> {
    // a save already in flight was built from older state (say an autosave
    // just before Save & Quit): let it land, then write the current state
    while (this.saving) await this.saving;
    if (this.net) {
      // multiplayer: the world lives on the server; send our player's part
      return this.net.send({ t: 'save', save: this.buildPlayerSave(includeActiveCatchers) });
    }
    const run = (async (): Promise<boolean> => {
      if (this.state !== 'loading') this.recordWorldCard();
      try {
        // Ground drops are part of the world snapshot. A still-flying catcher
        // additionally needs the pending-item handoff because its animation is
        // intentionally not resumed after loading.
        await this.app.db.save(this.slot, this.buildSave(true));
        return true;
      } catch (err) {
        console.error('Save failed', err);
        return false;
      }
    })();
    this.saving = run;
    try { return await run; } finally { if (this.saving === run) this.saving = null; }
  }

  private async saveAndQuit(): Promise<void> {
    if (this.state === 'container') {
      this.dismissContainer(false);
      this.state = 'paused';
    }
    const ok = await this.saveGame(true);
    // A multiplayer disconnect can dispose the game while the save promise is
    // yielding; its close handler already returned to the title screen.
    if (this.disposed) return;
    if (!ok) {
      this.hud.hideLoading();
      this.hud.toast('Save failed — still in game; see console');
      // The pause menu disables its quit button while saving. Reopen it so the
      // player can retry after a failed IndexedDB write.
      if (this.state === 'paused') {
        this.hud.hidePause();
        this.hud.showPause(this.pauseHandlers(), this.player.mode, this.world.viewDist);
      }
      return;
    }
    if (this.net) {
      this.entities.discardActiveCatchers();
      await new Promise((r) => setTimeout(r, 150)); // let the save frame leave
      if (this.disposed) return;
    }
    this.dispose();
    void this.app.showMenu();
  }

  // --- per-frame ---------------------------------------------------------------------

  private loop = (now: number): void => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    let dt = (now - this.lastFrame) / 1000;
    this.lastFrame = now;
    if (dt > 0.1) dt = 0.1;
    // a rAF timestamp can predate the performance.now() the loop was seeded
    // with (long frames, e.g. right after loading): negative dt tunnels physics
    if (dt < 0) dt = 0;
    this.elapsed += dt;
    this.fps = this.fps * 0.95 + (1 / Math.max(dt, 1e-4)) * 0.05;

    // show the touch overlay only while actually playing in touch mode
    if (this.touch) {
      const tv = this.state === 'playing' && this.input.touchActive;
      if (tv !== this.touchVisible) { this.touchVisible = tv; this.touch.setVisible(tv); }
      if (tv) this.touchFrame();
    }

    const paused = this.state === 'paused' && !this.net; // a shared world keeps running
    if (!paused) {
      const prevDay = this.dayTime;
      this.dayTime = (this.dayTime + dt / DAY_LENGTH) % 1;
      if (this.dayTime < prevDay) this.worldDays++;

      if (this.state === 'sleeping') this.updateSleep(dt);
      this.capture(() => this.player.update(dt));
      if (location.hash.includes('bowtest')) this.player.bowCharge = 0.9;
      const devBow = (window as unknown as { __bowCharge?: number }).__bowCharge;
      if (devBow !== undefined) this.player.bowCharge = devBow; // dev: harnesses hold a bow draw
      // mounting hint when the player climbs onto a horse
      if (this.player.isRiding() !== this.wasRiding) {
        this.wasRiding = this.player.isRiding();
        if (this.wasRiding) this.hud.toast(`Mounted — ${keyLabel(bindingFor('forward'))}${keyLabel(bindingFor('left'))}${keyLabel(bindingFor('back'))}${keyLabel(bindingFor('right'))} to ride, ${keyLabel(bindingFor('jump'))} to jump, ${keyLabel(bindingFor('sneak'))} to dismount`);
      }
      this.world.update(this.player.pos.x, this.player.pos.z, 5);
      this.world.updateDoorSwings(dt);
      this.processMeshing(8);
      if (this.remotes) this.entities.setRemotePlayers(this.remotes.list());
      this.capture(() => this.entities.update(dt, this.elapsed, this.renderer.camera.quaternion));
      waterFX.update(dt, this.world, this.renderer.camera.position, this.renderer.daylight, this.entities.entities);
      this.capture(() => this.throwables.update(dt));
      this.xpOrbs.update(dt, this.player.dead || this.player.mode !== 'survival' ? null : this.player.pos, (n) => {
        this.player.addXp(n);
        this.audio.play('pop', 0.6);
      });

      // weather follows the player; the Nether has no sky, so no weather there
      const pp = this.player.pos;
      this.weather.setSuppressed(this.world.dimension !== 'overworld');
      // (a lightning strike can light fires and TNT: those cells are shared)
      this.capture(() => this.weather.update(dt, pp.x, pp.y + this.player.eyeHeight(), pp.z));

      // weather beds (rain / snow / blizzard wind), wind, foliage, surf,
      // streams, fire, cave echo, village life and the chase music all follow
      // a probe of the player's surroundings (Audio.listen → AudioScape)
      const biome = this.world.generator.biomeAt(Math.floor(pp.x), Math.floor(pp.z));
      this.audio.listen(dt, this.world, this.player, this.entities.entities, this.weather, this.dayTime);

      this.tickAcc += dt;
      while (this.tickAcc >= 0.05) {
        this.tickAcc -= 0.05;
        this.tick20();
      }
      // pick the ambient mood: nether > underground cave > night > lively day
      const pgx = Math.floor(this.player.pos.x), pgy = Math.floor(this.player.pos.y), pgz = Math.floor(this.player.pos.z);
      let env: AmbientEnv;
      if (this.world.dimension === 'nether') env = 'nether';
      else if (pgy < 52 && this.world.skyLight(pgx, pgy + 1, pgz) < 0.5) env = 'cave';
      else env = Math.sin(this.dayTime * Math.PI * 2) < -0.06 ? 'night' : 'day';
      // the surface biome (already computed above for weather) flavours the
      // generative music as you cross terrains
      this.audio.ambientTick(dt, env, this.world.dimension === 'nether' ? this.nether.musicBiome() : biome);

      // muffle the mix while the head is under; play a splash on crossing the surface
      const uw = this.player.underwaterEye();
      this.audio.setUnderwater(uw); // idempotent — also clears a stale muffle
      if (uw !== this.wasUnderwater) {
        this.wasUnderwater = uw;
        this.audio.play(uw ? 'submerge' : 'emerge');
      }
      // heartbeat + red vignette rise as health gets low (survival only)
      const hpFrac = this.player.mode === 'survival' ? this.player.hp / 20 : 1;
      this.audio.heartbeatTick(dt, hpFrac);
      this.hud.setLowHealth(hpFrac);

      // ambient particles: torch embers + night fireflies near the player
      this.ambientPT -= dt;
      if (this.ambientPT <= 0) {
        this.ambientPT = 0.12;
        this.emitAmbientParticles();
      }

      this.autosaveT += dt;
      if (this.autosaveT >= AUTOSAVE_SECONDS) {
        this.autosaveT = 0;
        void this.saveGame().then((ok) => { if (ok) this.hud.toast('Autosaved'); });
      }
    }

    // camera (with subtle view bobbing while walking)
    const cam = this.renderer.camera;
    const hSpeed = Math.hypot(this.player.vel.x, this.player.vel.z);
    let bobY = 0;
    if (this.hud.settings.bob && this.player.onGround && !this.player.flying && hSpeed > 0.5) {
      this.camBob += hSpeed * dt * 1.7;
      bobY = Math.sin(this.camBob * 2) * 0.045 * Math.min(1, hSpeed / 4.3);
    }
    if (this.sleepBed) {
      // lying on the pillow: the view sits above the bed looking down its length
      const b = this.sleepBed;
      cam.position.set(b.cx, b.y + 1.45, b.cz);
      cam.rotation.set(-0.38, b.yaw, 0);
    } else {
      cam.position.set(this.player.pos.x, this.player.pos.y + this.player.eyeHeight() + bobY, this.player.pos.z);
      cam.rotation.set(this.player.pitch, this.player.yaw, 0);
      if (this.introT < INTRO_TIME) this.applyIntroSweep(cam, dt);
      cam.rotation.z += this.nether.cameraRoll(); // portal nausea
    }
    // damage screen shake: a decaying random offset while shakeT counts down
    if (this.player.shakeT > 0) {
      const k = this.player.shakeT / this.player.shakeDur;
      const m = this.player.shakeMag * k;
      cam.position.x += (Math.random() - 0.5) * m;
      cam.position.y += (Math.random() - 0.5) * m;
      cam.position.z += (Math.random() - 0.5) * m;
    }
    const baseFov = this.hud.settings.fov;
    let targetFov = this.player.sprinting ? baseFov + 10.5 : baseFov;
    targetFov += this.nether.fovOffset();
    targetFov -= 12 * Math.min(1, this.player.bowCharge / 0.9); // bow-draw zoom
    // spyglass: a hard 10x-ish zoom with the hand tucked away
    const scoping = this.player.scoping && this.state === 'playing';
    if (scoping) targetFov = 9;
    if (scoping !== this.wasScoping) {
      this.wasScoping = scoping;
      this.renderer.setHeldVisible(!scoping);
      if (scoping) { this.audio.play('click'); this.adv.unlock('spyglass'); }
    }
    if (Math.abs(cam.fov - targetFov) > 0.1) {
      cam.fov += (targetFov - cam.fov) * Math.min(1, (scoping ? 18 : 10) * dt);
      cam.updateProjectionMatrix();
    }

    this.renderer.updateEnvironment(
      this.dayTime, cam.position.x, cam.position.z, this.elapsed,
      this.weather.darkening() * this.weather.intensity,
      this.weather.flashAmount(),
      this.world.dimension === 'nether',
    );
    // biome haze, particles, portal sheets + swirl + hum, compass (the old
    // flat portal fade and red tint are superseded by NetherController)
    this.nether.update(dt, this.elapsed, this.state === 'playing' || this.state === 'container' || this.state === 'paused');
    this.renderer.setBowCharge(Math.min(1, this.player.bowCharge / 0.9));
    this.renderer.setEating(this.player.eating);
    this.renderer.setBlocking(this.player.blocking && this.state === 'playing');
    this.renderer.updateChunkFades(dt);
    // video settings + the auto render scale (fed while actually in game)
    this.renderer.setRenderScale(this.hud.settings.scale);
    this.renderer.setFancy(this.hud.settings.fancy);
    if (!paused && this.state !== 'loading') this.renderer.adaptResolution(dt);
    this.renderer.updateHeld(dt, this.player.isMoving());
    if (this.state === 'playing') {
      const br = this.player.breaking;
      const t = this.player.target;
      const ld = this.player.lookDir();
      const mh = this.entities.raycastMobs(this.player.pos.x, this.player.pos.y + this.player.eyeHeight(), this.player.pos.z, ld.x, ld.y, ld.z, 3.5);
      if (br) this.hud.updateCrosshair('breaking', br.progress);
      else if (mh && mh.dist < (t?.dist ?? 4.5)) this.hud.updateCrosshair('mob');
      else if (t && t.id !== B.AIR && def(t.id).hardness >= 0) this.hud.updateCrosshair('target');
      else this.hud.updateCrosshair('idle');
    }
    this.hud.updateStats(this.player.hp, this.player.hunger, this.player.air, this.player.mode, this.player.inventory.armorPoints(),
      this.player.effects.has('wither'));
    this.status.update({
      visible: this.state === 'playing' || this.state === 'container' || this.state === 'paused',
      survival: this.player.mode === 'survival',
      absorb: this.player.absorb,
      armor: this.player.inventory.armorPoints(),
      effects: this.player.effectList(),
      attackCharge: this.player.attackCharge(),
      scoping,
      onFire: this.player.fireT > 0 && this.player.mode === 'survival',
    });
    this.hud.updatePets(this.entities.petStatus());
    const inGame = this.state === 'playing' || this.state === 'container' || this.state === 'paused';
    this.xpBar.update(inGame && this.player.mode === 'survival', this.player.xpLevel, this.player.xpProgress);
    // Night Vision lifts the darkness floor (and brightens caves)
    const nv = this.player.effects.get('night_vision');
    this.renderer.minAmbient = nv ? (nv.t < 10 ? 0.45 * (0.5 + 0.5 * Math.sin(nv.t * 6)) : 0.45) : 0;
    {
      const held = this.player.heldId();
      const pd = this.player.lastDeath;
      const p = this.player.pos;
      this.mapOverlay.update(dt, this.state === 'playing' && held === I.MAP,
        this.state === 'playing' && held === I.RECOVERY_COMPASS,
        {
          x: p.x, z: p.z, yaw: this.player.yaw,
          death: pd && pd.dim === this.world.dimension ? { x: pd.x, z: pd.z } : null,
          home: this.spawnPoint && this.world.dimension === 'overworld' ? { x: this.spawnPoint.x, z: this.spawnPoint.z } : null,
        },
        (wx, wz) => {
          const c = this.world.getChunk(Math.floor(wx / 16), Math.floor(wz / 16));
          if (!c || !c.ready) return null;
          const h = c.heightmap[(wz & 15) * 16 + (wx & 15)];
          return { id: this.world.getBlock(wx, h - 1, wz), h };
        });
    }
    if (this.state === 'container' && this.container?.kind === 'furnace') this.hud.updateFurnace();
    const showMinimap = this.player.inventory.count(I.COMPASS) > 0 || this.player.mode === 'creative';
    this.hud.setMinimapVisible(showMinimap);
    // minimap redraw (throttled; block sampling is relatively expensive)
    this.minimapT -= dt;
    if (showMinimap && this.minimapT <= 0) {
      this.minimapT = 0.22;
      const p = this.player.pos;
      // the column sampler walks rows, so cache the chunk it is in
      let lcx = NaN, lcz = NaN;
      let lc: ReturnType<World['getChunk']>;
      const tint = { r: 1, g: 1, b: 1 };
      this.hud.updateMinimap(
        p.x, p.z, this.player.yaw,
        (wx, wz, out) => {
          const cx = Math.floor(wx / 16), cz = Math.floor(wz / 16);
          if (cx !== lcx || cz !== lcz) { lcx = cx; lcz = cz; lc = this.world.getChunk(cx, cz); }
          if (!lc || !lc.ready) return false;
          const h = lc.heightmap[(wz & 15) * 16 + (wx & 15)];
          const id = h > 0 ? lc.data[(wx & 15) | ((wz & 15) << 4) | ((h - 1) << 8)] : B.BEDROCK;
          const c = this.mapOverlay.colorOf(id);
          out.h = h;
          if (this.mapOverlay.tintedTop(id)) {
            // biome tint on a coarse 8-block grid, cached (smooth, but costly noise)
            const gk = (wx >> 3) * 1048576 + (wz >> 3);
            let tc = this.minimapTints.get(gk);
            if (!tc) {
              if (this.minimapTints.size > 8192) this.minimapTints.clear();
              this.world.generator.grassTint(wx & ~7, wz & ~7, tint);
              tc = [tint.r, tint.g, tint.b];
              this.minimapTints.set(gk, tc);
            }
            out.r = c[0] * tc[0]; out.g = c[1] * tc[1]; out.b = c[2] * tc[2];
          } else { out.r = c[0]; out.g = c[1]; out.b = c[2]; }
          return true;
        },
      );
    }
    // the corner chip and biome titles
    this.infoT -= dt;
    if (this.infoT <= 0 && this.state !== 'loading') {
      this.infoT = 0.25;
      const p = this.player.pos;
      this.hud.updateInfo({
        biome: this.world.generator.biomeLabel(Math.floor(p.x), Math.floor(p.z)),
        dayTime: this.dayTime, day: Math.floor(this.worldDays) + 1, nether: this.world.dimension === 'nether',
        x: p.x, y: p.y, z: p.z, yaw: this.player.yaw, compass: showMinimap,
        clock: this.player.inventory.count(I.CLOCK) > 0 || this.player.mode === 'creative',
      });
    }
    if (this.hud.isDebugVisible()) this.updateDebug();
    if (this.state === 'playing') this.worldT += dt;
    this.hintT -= dt;
    if (this.hintT <= 0) { this.updateHints(0.4 - this.hintT); this.hintT = 0.4; }

    // multiplayer + chat
    this.remotes?.update(dt, this.world.dimension);
    this.sendPose(dt);
    this.chat.update(dt);
    if (this.chat.playersShown && (!this.input.held('players') || this.state !== 'playing')) this.chat.hidePlayers();

    const eye = this.renderer.camera.position;
    const inLava = this.world.getBlock(Math.floor(eye.x), Math.floor(eye.y), Math.floor(eye.z)) === B.LAVA;
    this.renderer.render(this.player.underwaterEye() ? 'water' : inLava ? 'lava' : 'air');
  };

  private tick20(): void {
    const isNight = Math.sin(this.dayTime * Math.PI * 2) < -0.06;
    // track surviving a full night
    if (isNight) this.survivedNight = true;
    else if (this.survivedNight) { this.survivedNight = false; this.adv.unlock('survive_night'); }
    // phantom insomnia: count a "night awake" on each dawn the player skipped sleep
    if (this.wasNight && !isNight) {
      this.nightsAwake++;
      this.wasNight = false;
    } else if (isNight) {
      this.wasNight = true;
    }
    this.player.tick(0.05);
    if (this.state === 'container') {
      const v = this.container?.kind === 'trade' ? this.tradeVillager : null, p = this.player.pos;
      const at = v ? v.pos : this.containerPos ? this.containerPos.split(',').map(Number) : null;
      const far = at ? Math.hypot((Array.isArray(at) ? at[0] + 0.5 : at.x) - p.x, (Array.isArray(at) ? at[1] : at.y) - p.y, (Array.isArray(at) ? at[2] + 0.5 : at.z) - p.z) > 9 : false;
      if (v?.dead || far) this.closeContainer();
    }
    this.entities.tick(isNight);
    this.tickFire(0.05);

    // phantom spawns: 3+ nights without sleep, at night, survival mode
    if (isNight && this.player.mode === 'survival' && this.nightsAwake >= 3) {
      this.phantomSpawnT -= 0.05;
      if (this.phantomSpawnT <= 0) {
        this.phantomSpawnT = 30 + Math.random() * 30;
        let phantoms = 0;
        for (const e of this.entities.entities) if (e.kind === 'phantom') phantoms++;
        if (phantoms < 4) {
          const p = this.player.pos;
          const ang = Math.random() * Math.PI * 2;
          const r = 16 + Math.random() * 10;
          this.entities.spawnPhantom(
            p.x + Math.cos(ang) * r, p.y + 12 + Math.random() * 4, p.z + Math.sin(ang) * r,
          );
        }
      }
    }

    this.canopy.update(0.05, (x, y, z) => this.witherLeaf(x, y, z));

    // One client advances each unleased multiplayer furnace. A player holding
    // its edit lease takes over while the panel is open; everyone else follows
    // the authoritative cell updates instead of independently producing fuel,
    // output, and experience.
    const tickFurnaces = (): void => {
      for (const [key, st] of this.world.blockEntities) {
        if (st.type !== 'furnace') continue;
        const [x, y, z] = key.split(',').map(Number);
        const cur = this.world.getBlock(x, y, z);
        if (cur !== B.FURNACE && cur !== B.FURNACE_LIT) continue;
        if (this.openingContainer === `${this.world.dimension}|${key}`) continue;
        const leasedHere = this.containerPos === key && this.containerDim === this.world.dimension;
        if (this.sync && !leasedHere &&
          (!this.isSimulationAuthority(x, z) || this.sync.isContainerLockedByOther(this.world.dimension, key))) continue;

        const before = JSON.stringify(st.serialize());
        const itemsBefore = leasedHere ? JSON.stringify([st.input, st.fuel, st.output]) : '';
        st.tick(0.05);
        const itemsChanged = !!itemsBefore && itemsBefore !== JSON.stringify([st.input, st.fuel, st.output]);
        const want = st.burning ? B.FURNACE_LIT : B.FURNACE;
        if (cur !== want) this.world.setBlock(x, y, z, want);

        if (this.sync && (before !== JSON.stringify(st.serialize()) || cur !== want)) {
          // Slot transitions while open must remain atomic with the player's
          // inventory. Progress-only and closed-furnace changes need just the
          // cell snapshot; the surrounding capture batches all active furnaces.
          if (leasedHere && itemsChanged) {
            this.sync.commitContainer(this.world.dimension, key, this.buildPlayerSave());
          } else {
            this.sync.touchKey(key);
          }
        }
      }
    };
    if (this.sync) this.capture(tickFurnaces);
    else tickFurnaces();

    // campfires: cook what's on them, smoke, and scorch anyone standing in them
    this.campfires.tick(0.05, this.world.dimension, this.world,
      (x, y, z, id) => {
        const e = this.entities.spawnDrop(x + 0.5, y + 0.6, z + 0.5, id, 1);
        e.vel.y = 3;
        this.audio.play('pop', 0.5);
      },
      (x, y, z) => this.entities.spawnTorchFlame(x + 0.3 + Math.random() * 0.4, y + 0.7, z + 0.3 + Math.random() * 0.4));
    this.campfireHurtT -= 0.05;
    if (this.campfireHurtT <= 0 && this.player.mode === 'survival') {
      const p = this.player.pos;
      if (this.world.getBlock(Math.floor(p.x), Math.floor(p.y + 0.05), Math.floor(p.z)) === B.CAMPFIRE && !this.player.sneaking) {
        this.campfireHurtT = 0.5;
        if (!this.player.effects.has('fire_resistance')) this.player.damage(1, undefined, 'Walked into a campfire');
      }
    }

    // redstone: buttons spring back, plates sense, torch/repeater delays fire
    if (this.world.dimension !== this.redstoneDim) { this.redstone.reset(); this.canopy.clear(); this.redstoneDim = this.world.dimension; }
    this.redstone.tick();

    // support checks: sand/gravel fall, unsupported plants/torches pop off
    if (this.supportQueue.size > 0) {
      const batch = [...this.supportQueue];
      this.supportQueue.clear();
      for (const key of batch) {
        const [x, y, z] = key.split(',').map(Number);
        const id = this.world.getBlock(x, y, z);
        if (GRAVITY_BLOCKS.has(id)) {
          const below = this.world.getBlock(x, y - 1, z);
          if (below === B.AIR || isWet(below)) {
            this.world.setBlock(x, y, z, B.AIR);
            this.entities.spawnFallingBlock(x, y, z, id);
          }
        } else if (this.redstone.supported(x, y, z, id) !== null) {
          // levers/buttons hang on their face; plates, dust, repeaters and
          // redstone torches on their floor or wall
          if (!this.redstone.supported(x, y, z, id)) {
            this.world.setBlock(x, y, z, B.AIR);
            this.world.torchFacings.delete(key);
            const d = def(id);
            if (d.drop !== null) {
              const drop = d.drop ?? { id, min: 1, max: 1 };
              this.entities.spawnDrop(x + 0.5, y + 0.3, z + 0.5, drop.id, drop.min);
            }
          }
        } else if (FLOOR_BLOCKS.has(id)) {
          // wall torches are held by the block behind them; everything else
          // (incl. floor torches) needs solid support directly below
          const facing = id === B.TORCH || id === B.SOUL_TORCH ? this.world.torchFacings.get(key) : undefined;
          let supported: boolean;
          if (facing !== undefined) {
            const wx = facing === 0 ? x - 1 : facing === 1 ? x + 1 : x;
            const wz = facing === 2 ? z - 1 : facing === 3 ? z + 1 : z;
            supported = this.world.isSolidAt(wx, y, wz);
          } else if (plantSupported((a, b, c) => this.world.getBlock(a, b, c), x, y, z, id) !== null) {
            supported = plantSupported((a, b, c) => this.world.getBlock(a, b, c), x, y, z, id)!;
          } else if (HANGING_PLANTS.has(id)) {
            // weeping vines hang from a ceiling (or from more vine)
            const above = this.world.getBlock(x, y + 1, z);
            supported = above === id || this.world.isSolidAt(x, y + 1, z);
          } else {
            const below = this.world.getBlock(x, y - 1, z);
            supported = (hasDef(below) && below !== B.AIR && def(below).solid) ||
              (SELF_STACKING.has(id) && below === id);
          }
          if (!supported) {
            this.world.setBlock(x, y, z, B.AIR);
            if (facing !== undefined) this.world.torchFacings.delete(key);
            const d = def(id);
            // a vine losing its anchor unravels segment by segment (the
            // neighbour queued by setBlock is checked next tick)
            if (VINE_BLOCKS.has(id)) {
              if (vineDrops(false)) this.entities.spawnDrop(x + 0.5, y + 0.3, z + 0.5, id, 1);
            } else if (d.drop !== null) {
              const drop = d.drop ?? { id, min: 1, max: 1 };
              this.entities.spawnDrop(x + 0.5, y + 0.3, z + 0.5, drop.id, drop.min);
            }
          }
        } else if (id === B.LANTERN || id === B.SOUL_LANTERN) {
          // a hanging lantern needs its ceiling, a standing one its floor
          const hang = this.world.bedFacings.get(key) === 1;
          if (!this.world.isSolidAt(x, hang ? y + 1 : y - 1, z)) {
            this.world.setBlock(x, y, z, B.AIR);
            this.entities.spawnDrop(x + 0.5, y + 0.3, z + 0.5, id, 1);
          }
        } else if (DOOR_LOWERS.has(id)) {
          // a door stands on its floor: without it both halves pop off as one door
          if (!this.world.isSolidAt(x, y - 1, z)) {
            if (DOOR_UPPERS.has(this.world.getBlock(x, y + 1, z))) this.world.setBlock(x, y + 1, z, B.AIR);
            this.world.setBlock(x, y, z, B.AIR);
            this.world.doorStates.delete(key);
            this.entities.spawnDrop(x + 0.5, y + 0.3, z + 0.5, doorItemFor(id), 1);
          }
        } else if (id === B.GRASS) {
          const above = this.world.getBlock(x, y + 1, z);
          if (above !== B.AIR && hasDef(above) && def(above).opaque) {
            this.world.setBlock(x, y, z, B.DIRT);
          }
        }
      }
    }

    this.randomTicks();
    if (!this.net) this.growIndoors();
    // fluids step on vanilla's clock: water every 5 ticks, lava every 30
    // (every 10 in the Nether)
    this.world.tickFluids();
  }

  /** Lava hardening / burning something: hiss + a puff of smoke (vanilla
   *  fizz), heard within 16 blocks. */
  private fluidFizz(x: number, y: number, z: number): void {
    const p = this.player.pos;
    const d = Math.hypot(x + 0.5 - p.x, y + 0.5 - p.y, z + 0.5 - p.z);
    if (d < 16) this.audio.play('fizz', Math.min(1, 1.2 - d / 16) * 0.7);
    if (d < 48) this.entities.spawnSmoke(x + 0.5, y + 0.9, z + 0.5, 4);
  }

  /** MC-style random ticks at the surface: saplings grow, wheat advances,
   *  and grass creeps onto exposed dirt. */
  private randomTicks(): void {
    // lava random ticks (vanilla rate: 3 per 16x16x16 section per tick ≈ 12
    // samples in this 32x16x32 box) can set flammable blocks nearby alight
    const pp = this.player.pos;
    for (let i = 0; i < 12; i++) {
      const lx = Math.floor(pp.x + Math.random() * 32 - 16);
      const ly = Math.floor(pp.y + Math.random() * 16 - 8);
      const lz = Math.floor(pp.z + Math.random() * 32 - 16);
      if (this.world.getBlock(lx, ly, lz) === B.LAVA && this.isRandomTickAuthority(lx, lz)) {
        this.capture(() => this.fire.lavaTick(lx, ly, lz));
      }
    }
    const pcx = Math.floor(this.player.pos.x / CX);
    const pcz = Math.floor(this.player.pos.z / CZ);
    for (let dz = -3; dz <= 3; dz++) {
      for (let dx = -3; dx <= 3; dx++) {
        const chunk = this.world.getChunk(pcx + dx, pcz + dz);
        if (!chunk || !chunk.ready) continue;
        for (let n = 0; n < 3; n++) {
          const lx = (Math.random() * 16) | 0;
          const lz = (Math.random() * 16) | 0;
          const hm = chunk.heightmap[lz * 16 + lx];
          const wx = chunk.cx * CX + lx, wz = chunk.cz * CZ + lz;

          // plant layer sits just above the heightmap surface
          const plant = this.world.getBlock(wx, hm, wz);
          if (this.growTall(wx, hm, wz)) continue;
          if (tickWidePlant(this.world, wx, hm, wz, plant)) continue;
          if (plant === B.SAPLING) {
            if (Math.random() < 0.06) this.growTree(wx, hm, wz);
            continue;
          }
          if (plant === B.PUMPKIN_STEM || plant === B.MELON_STEM) {
            if (Math.random() < 0.12) this.growFruit(wx, hm, wz, plant === B.PUMPKIN_STEM ? B.PUMPKIN : B.MELON);
            continue;
          }
          // still water freezes over in snowy biomes
          if (hm > 0 && this.world.dimension === 'overworld' && this.world.getBlock(wx, hm - 1, wz) === B.WATER &&
            Math.random() < 0.05 && this.world.waterLevel(wx, hm - 1, wz) === 0) {
            if (this.world.generator.freezes(wx, wz)) this.world.setBlock(wx, hm - 1, wz, B.ICE);
            continue;
          }
          if (plant === B.WHEAT_0 || plant === B.WHEAT_1 ||
            plant === B.CARROT_0 || plant === B.CARROT_1 ||
            plant === B.POTATO_0 || plant === B.POTATO_1 ||
            plant === B.BEETROOT_0 || plant === B.BEETROOT_1) {
            if (Math.random() < 0.2 && this.world.getBlock(wx, hm - 1, wz) === B.FARMLAND) {
              this.world.setBlock(wx, hm, wz, this.nextCropStage(plant));
            }
            continue;
          }
          // grass spread onto exposed dirt
          const ground = this.world.getBlock(wx, hm - 1, wz);
          if (ground === B.DIRT && Math.random() < 0.3) {
            let nearGrass = false;
            scan:
            for (let gy = -1; gy <= 1; gy++) {
              for (let gz = -1; gz <= 1; gz++) {
                for (let gx = -1; gx <= 1; gx++) {
                  if (this.world.getBlock(wx + gx, hm - 1 + gy, wz + gz) === B.GRASS) {
                    nearGrass = true;
                    break scan;
                  }
                }
              }
            }
            if (nearGrass) this.world.setBlock(wx, hm - 1, wz, B.GRASS);
          }
        }
      }
    }
  }

  private canopy = new Canopy();
  /** One leaf of a felled tree lets go. */
  private witherLeaf(x: number, y: number, z: number): void {
    const w = this.world, id = w.getBlock(x, y, z);
    if (!LEAF_BLOCKS.has(id)) return;
    w.setBlock(x, y, z, B.AIR);
    const p = this.player.pos;
    if (Math.hypot(p.x - x, p.y - y, p.z - z) < 24) {
      this.entities.spawnBlockParticles(x, y, z, id, 4);
      if (Math.random() < 0.3) this.audio.dig('grass', 0.25, 0.9, id);
    }
    for (const [what, n] of leafDrops(id)) if (n > 0) this.entities.spawnDrop(x + 0.5, y + 0.3, z + 0.5, what, n);
  }

  /** Sugar cane and cactus grow to three high. True when this column holds one. */
  private growTall(x: number, y: number, z: number): boolean {
    const w = this.world;
    // cane starts at the surface; cactus is solid, so the surface is its top
    const id = w.getBlock(x, y, z) === B.SUGAR_CANE ? B.SUGAR_CANE : w.getBlock(x, y - 1, z) === B.CACTUS ? B.CACTUS : 0;
    if (!id) return false;
    let base = id === B.CACTUS ? y - 1 : y, top = base;
    while (w.getBlock(x, base - 1, z) === id) base--;
    while (w.getBlock(x, top + 1, z) === id) top++;
    if (top - base >= 2 || w.getBlock(x, top + 1, z) !== B.AIR || Math.random() > 0.06) return true;
    if (id === B.CACTUS && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => isSolid(w.getBlock(x + a, top + 1, z + b)))) return true;
    w.setBlock(x, top + 1, z, id);
    return true;
  }

  /** Crops and saplings under a roof (a greenhouse, a lit cellar) grow like those
   *  in the open, as long as daylight or a lamp reaches them. */
  private growIndoors(): void {
    const w = this.world, p = this.player.pos;
    for (let i = 0; i < 150; i++) {
      const x = Math.floor(p.x + Math.random() * 32 - 16), y = Math.floor(p.y + Math.random() * 16 - 8), z = Math.floor(p.z + Math.random() * 32 - 16);
      const id = w.getBlock(x, y, z);
      if (id === B.AIR || def(id).solid || y < 1) continue;
      const c = w.getChunk(Math.floor(x / CX), Math.floor(z / CZ));
      if (!c?.ready || c.heightmap[(z & 15) * 16 + (x & 15)] <= y) continue; // the open sky is randomTicks' job
      const next = this.nextCropStage(id), stem = id === B.PUMPKIN_STEM || id === B.MELON_STEM;
      const wide = id === B.CHERRY_SAPLING || id === B.MAPLE_SAPLING || id === B.BAMBOO_SHOOT || id === B.BAMBOO || id === B.BERRY_BUSH;
      if (next === id && !stem && !wide && id !== B.SAPLING && id !== B.SUGAR_CANE) continue;
      if (w.skyLight(x, y, z) < 0.6 && !w.anyTorchNear(x, y, z, 8)) continue;
      if (id === B.SUGAR_CANE) { let b = y; while (w.getBlock(x, b - 1, z) === id) b--; this.growTall(x, b, z); }
      else if (wide) tickWidePlant(w, x, y, z, id);
      else if (id === B.SAPLING) { if (Math.random() < 0.06 && w.getBlock(x, y + 5, z) === B.AIR && w.getBlock(x, y + 2, z) === B.AIR) this.growTree(x, y, z); }
      else if (stem) { if (Math.random() < 0.12) this.growFruit(x, y, z, id === B.PUMPKIN_STEM ? B.PUMPKIN : B.MELON); }
      else if (Math.random() < 0.2 && w.getBlock(x, y - 1, z) === B.FARMLAND) w.setBlock(x, y, z, next);
    }
  }

  private nextCropStage(id: number): number {
    switch (id) {
      case B.WHEAT_0: return B.WHEAT_1;
      case B.WHEAT_1: return B.WHEAT_2;
      case B.CARROT_0: return B.CARROT_1;
      case B.CARROT_1: return B.CARROT_2;
      case B.POTATO_0: return B.POTATO_1;
      case B.POTATO_1: return B.POTATO_2;
      case B.BEETROOT_0: return B.BEETROOT_1;
      case B.BEETROOT_1: return B.BEETROOT_2;
      default: return id;
    }
  }

  /** Light ambient life: torch embers and night fireflies near the player. */
  private emitAmbientParticles(): void {
    const p = this.player.pos;
    // (Nether embers, spores, ash and wisps come from NetherFX)
    const pcx = Math.floor(p.x / CX), pcz = Math.floor(p.z / CZ);
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const c = this.world.getChunk(pcx + dx, pcz + dz);
        if (!c || c.torches.size === 0 || Math.random() > 0.5) continue;
        const arr = [...c.torches];
        const idx = arr[(Math.random() * arr.length) | 0];
        const tx = c.cx * CX + (idx & 15);
        const tz = c.cz * CZ + ((idx >> 4) & 15);
        const ty = idx >> 8;
        if (Math.hypot(tx + 0.5 - p.x, tz + 0.5 - p.z) < 18) {
          this.entities.spawnTorchFlame(tx + 0.5, ty + 0.62, tz + 0.5);
        }
      }
    }
    if (Math.sin(this.dayTime * Math.PI * 2) < -0.12 && Math.random() < 0.4) {
      const fx = Math.floor(p.x + (Math.random() - 0.5) * 14);
      const fz = Math.floor(p.z + (Math.random() - 0.5) * 14);
      const c = this.world.getChunk(Math.floor(fx / CX), Math.floor(fz / CZ));
      if (c && c.ready) {
        const h = c.heightmap[(fz & 15) * 16 + (fx & 15)];
        if (this.world.getBlock(fx, h - 1, fz) === B.GRASS) {
          this.entities.spawnFirefly(fx + 0.5, h + 0.4 + Math.random() * 1.2, fz + 0.5);
        }
      }
    }
  }

  /** Feed the first-hour hints (Hints.ts) what they look at. */
  private updateHints(dt: number): void {
    const p = this.player, inv = p.inventory;
    let logs = 0, planks = 0, table = 0, stone = 0, torch = 0, furnace = 0, pick = false, food = false, ore = false, bed = false;
    if (this.state === 'playing' && this.hud.settings.hints) {
      for (const s of inv.slots) {
        if (!s) continue;
        const d = def(s.id);
        if (/_(log|stem)$/.test(d.name)) logs += s.count;
        else if (/_planks$|^planks$/.test(d.name)) planks += s.count;
        else if (s.id === B.TABLE) table++;
        else if (s.id === B.COBBLE || d.name.startsWith('stone_')) stone += s.count;
        else if (s.id === B.TORCH) torch += s.count;
        else if (s.id === B.FURNACE) furnace++;
        else if (s.id === B.BED) bed = true;
        else if (/_ore$|^raw_/.test(d.name) && !d.food) ore = true;
        if (d.toolInfo?.kind === 'pickaxe') pick = true;
        if (d.food) food = true;
      }
      if (this.adv.isUnlocked('iron_age')) furnace++;
    }
    const br = p.breaking, bid = br ? this.world.getBlock(br.x, br.y, br.z) : 0;
    this.hints.update(dt, this.hud.settings.hints, !!this.tutorial?.active || this.introT < INTRO_TIME, {
      playing: this.state === 'playing', survival: p.mode === 'survival', nether: this.world.dimension === 'nether',
      t: this.worldT, dayTime: this.dayTime, day: Math.floor(this.worldDays) + 1,
      logs, planks, table, pick, stone, torch, food, ore, furnace, bed: bed || !!this.spawnPoint,
      hunger: p.hunger, hp: p.hp,
      wrongTool: p.mode === 'survival' && bid && def(bid).tool === 'pickaxe' && !canHarvest(bid, p.heldId()) ? def(bid).label : '',
      riding: p.riding ? (p.riding.kind === 'horse' && p.riding.tamed ? '' : p.riding.kind as string) : '',
      bobber: !!p.bobber && !p.bobber.dead && p.bobber.inWaterT > 0, bite: !!p.bobber && !p.bobber.dead && p.bobber.biteT > 0,
      swimmingLow: p.air < 12 && p.underwaterEye() && p.mode === 'survival',
      veteran: this.veteran, tableNear: false, died: this.diedNow, gliderWorn: inv.armor.some((a) => a?.id === I.GLIDER),
      pets: this.entities.petStatus().length > 0,
    });
  }

  /** Bone meal: instantly mature a crop, grow a sapling into a tree, or
   *  scatter foliage on nearby grass. Returns true if anything changed. */
  private applyBoneMeal(x: number, y: number, z: number): boolean {
    const id = this.world.getBlock(x, y, z);
    const grown: Record<number, number> = {
      [B.WHEAT_0]: B.WHEAT_2, [B.WHEAT_1]: B.WHEAT_2,
      [B.CARROT_0]: B.CARROT_2, [B.CARROT_1]: B.CARROT_2,
      [B.POTATO_0]: B.POTATO_2, [B.POTATO_1]: B.POTATO_2,
      [B.BEETROOT_0]: B.BEETROOT_2, [B.BEETROOT_1]: B.BEETROOT_2,
    };
    if (id in grown) {
      this.world.setBlock(x, y, z, grown[id]);
      return true;
    }
    if (id === B.SAPLING) { this.growTree(x, y, z); return true; }
    const wide = boneMealWide(this.world, x, y, z, id);
    if (wide !== null) return wide;
    if (id === B.WEEPING_VINES || id === B.TWISTING_VINES) return this.growVine(x, y, z, id);
    if (id === B.PUMPKIN_STEM || id === B.MELON_STEM) {
      return this.growFruit(x, y, z, id === B.PUMPKIN_STEM ? B.PUMPKIN : B.MELON);
    }
    // on a grass block: sprout tall grass + the occasional flower nearby
    if (id === B.GRASS) {
      let placed = 0;
      for (let i = 0; i < 9; i++) {
        const gx = x + ((Math.random() * 5) | 0) - 2;
        const gz = z + ((Math.random() * 5) | 0) - 2;
        if (this.world.getBlock(gx, y, gz) !== B.GRASS) continue;
        if (this.world.getBlock(gx, y + 1, gz) !== B.AIR) continue;
        const r = Math.random();
        const plant = r < 0.66 ? B.TALL_GRASS : r < 0.76 ? B.POPPY : r < 0.84 ? B.DANDELION
          : r < 0.89 ? B.CORNFLOWER : r < 0.93 ? B.ALLIUM : r < 0.97 ? B.OXEYE_DAISY
            : r < 0.985 ? B.BROWN_MUSHROOM : B.RED_MUSHROOM;
        this.world.setBlock(gx, y + 1, gz, plant);
        placed++;
      }
      return placed > 0;
    }
    return false;
  }

  /** Bone meal on a Nether vine: its free end (bottom of weeping, top of
   *  twisting) grows 1-4 cells into open air. Returns true if it grew. */
  private growVine(x: number, y: number, z: number, id: number): boolean {
    const dir = id === B.WEEPING_VINES ? -1 : 1;
    let ty = y;
    for (let i = 0; i < CY && this.world.getBlock(x, ty + dir, z) === id; i++) ty += dir;
    const n = 1 + ((Math.random() * 4) | 0);
    let grown = 0;
    for (let k = 1; k <= n; k++) {
      const ny = ty + dir * k;
      if (ny < 1 || ny >= CY - 1 || this.world.getBlock(x, ny, z) !== B.AIR) break;
      if (!this.world.setBlock(x, ny, z, id)) break;
      grown++;
    }
    return grown > 0;
  }

  /** A ripe pumpkin/melon stem puts a fruit on a free neighbouring patch of
   *  earth (one fruit per stem at a time). Returns true if one grew. */
  private growFruit(x: number, y: number, z: number, fruit: number): boolean {
    const sides: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (const [dx, dz] of sides) if (this.world.getBlock(x + dx, y, z + dz) === fruit) return false;
    const [dx, dz] = sides[(Math.random() * 4) | 0];
    const ground = this.world.getBlock(x + dx, y - 1, z + dz);
    if (this.world.getBlock(x + dx, y, z + dz) !== B.AIR) return false;
    if (ground !== B.GRASS && ground !== B.DIRT && ground !== B.FARMLAND) return false;
    this.world.setBlock(x + dx, y, z + dz, fruit);
    this.audio.dig('wood', 0.6);
    return true;
  }

  /** Experience a slain mob leaves behind (vanilla: 5 for monsters, 1-3 animals). */
  private killXp(kind: string): number {
    if (kind === 'emberghast') return 10;
    if (kind === 'blaze') return 10;
    if (kind === 'gloomlure') return 8;
    if (CAPTURABLE.has(kind)) return 5; // every monster
    return 1 + Math.floor(Math.random() * 3);
  }

  /** A warp pearl landed: blink the player there (a small toll on survival). */
  private warpPlayer(x: number, y: number, z: number): void {
    if (this.player.dead) return;
    const p = this.player;
    // stand on top of whatever it hit, nudged out of solid cells
    let ty = Math.floor(y);
    for (let i = 0; i < 4 && (isSolid(this.world.getBlock(Math.floor(x), ty, Math.floor(z))) ||
      isSolid(this.world.getBlock(Math.floor(x), ty + 1, Math.floor(z)))); i++) ty++;
    if (p.isRiding()) p.dismount(false);
    this.entities.spawnPoof(p.pos.x, p.pos.y + 1, p.pos.z);
    p.pos = { x: Math.floor(x) + 0.5, y: ty + 0.01, z: Math.floor(z) + 0.5 };
    p.vel = { x: 0, y: 0, z: 0 };
    this.audio.play('whoosh');
    this.audio.play('emerge');
    if (p.mode === 'survival') p.damage(2, undefined, 'Fell victim to a warp pearl');
    this.adv.unlock('warp');
  }

  /** Outline extent of a shaped block (union of its boxes), or null for a cube. */
  private outlineBoxFor(x: number, y: number, z: number): number[] | null {
    const id = this.world.getBlock(x, y, z);
    const door = this.world.doorShape(x, y, z, id);
    if (door) return [...door];
    if (RAIL_IDS.has(id)) {
      const s = this.world.bedFacings.get(`${x},${y},${z}`) ?? 0;
      return [0, 0, 0, 1, s >= 2 && s <= 5 ? 0.5 : 0.125, 1];
    }
    if (!SHAPED.has(id)) return null;
    const key = `${x},${y},${z}`;
    const gate = GATE_IDS.has(id) ? this.world.doorStates.get(key) : undefined;
    let conn = 0;
    if (FENCE_IDS.has(id) || id === B.GLASS_PANE) {
      if (connectsTo(id, this.world.getBlock(x, y, z - 1))) conn |= 1;
      if (connectsTo(id, this.world.getBlock(x, y, z + 1))) conn |= 2;
      if (connectsTo(id, this.world.getBlock(x - 1, y, z))) conn |= 4;
      if (connectsTo(id, this.world.getBlock(x + 1, y, z))) conn |= 8;
      if (id === B.GLASS_PANE && conn === 0) conn = this.world.bedFacings.get(key) === 1 ? 3 : 12;
    }
    const meta = gate ? gate.facing : this.world.bedFacings.get(key) ?? 0;
    const boxes = shapeBoxes(id, meta, conn, false, false);
    if (!boxes || boxes.length === 0) return null;
    const u = [1, 1, 1, 0, 0, 0];
    for (const b of boxes) for (let i = 0; i < 3; i++) { u[i] = Math.min(u[i], b[i]); u[i + 3] = Math.max(u[i + 3], b[i + 3]); }
    return u;
  }

  /** Grow a sapling into a biome-appropriate tree using live block writes. */
  private growTree(x: number, y: number, z: number): void {
    const biome = this.world.generator.biomeAt(x, z);
    const variant = Math.random();
    let log = B.LOG, leaves = B.LEAVES;
    if (biome === 'snow') { log = B.SPRUCE_LOG; leaves = B.SPRUCE_LEAVES; }
    else if (variant < 0.25) { log = B.BIRCH_LOG; leaves = B.BIRCH_LEAVES; }
    const h = 4 + ((Math.random() * 3) | 0);

    this.world.setBlock(x, y, z, B.AIR);
    const leafAt = (lx: number, ly: number, lz: number): void => {
      const cur = this.world.getBlock(lx, ly, lz);
      if (cur === B.AIR || cur === B.LEAVES || cur === B.BIRCH_LEAVES || cur === B.SPRUCE_LEAVES) {
        this.world.setBlock(lx, ly, lz, leaves);
      }
    };
    for (let dy = h - 3; dy <= h; dy++) {
      const rad = dy >= h - 1 ? 1 : 2;
      for (let lx = -rad; lx <= rad; lx++) {
        for (let lz = -rad; lz <= rad; lz++) {
          if (lx === 0 && lz === 0 && dy < h) continue;
          if (Math.abs(lx) === rad && Math.abs(lz) === rad && Math.random() < 0.5) continue;
          leafAt(x + lx, y + dy, z + lz);
        }
      }
    }
    for (let dy = 0; dy < h; dy++) this.world.setBlock(x, y + dy, z, log);
    this.audio.dig('grass', 0.7);
  }

  private processMeshing(budgetMs: number): void {
    if (this.world.dirtySet.size === 0) return;
    const pcx = Math.floor(this.player.pos.x / CX);
    const pcz = Math.floor(this.player.pos.z / CZ);
    // bias toward chunks the player is looking at, so moving forward fills in
    // ahead first (any meshing lag shows up behind you, not in your path)
    const fx = -Math.sin(this.player.yaw), fz = -Math.cos(this.player.yaw);
    const jobs: { key: string; d: number }[] = [];
    for (const key of this.world.dirtySet) {
      const [cx, cz] = key.split(',').map(Number);
      const dx = cx - pcx, dz = cz - pcz;
      const dist2 = dx * dx + dz * dz;
      const front = (dx * fx + dz * fz) / (Math.hypot(dx, dz) || 1); // -1..1
      jobs.push({ key, d: dist2 - front * 6 });
    }
    jobs.sort((a, b) => a.d - b.d);

    const worker = this.ensureMeshWorker();
    if (worker) {
      // off-thread: keep a few jobs in flight; the worker meshes without ever
      // blocking the render frame. Snapshots are posted with transferable buffers.
      const MAX_INFLIGHT = 4;
      for (const job of jobs) {
        if (this.meshInFlight.size >= MAX_INFLIGHT) break;
        if (this.meshInFlight.has(job.key)) continue;
        const [cx, cz] = job.key.split(',').map(Number);
        const chunk = this.world.getChunk(cx, cz);
        if (!chunk || !chunk.ready) { this.world.dirtySet.delete(job.key); continue; }
        if (!this.world.neighborsReady(cx, cz)) continue;
        const { job: msg, transfers } = this.buildMeshJob(cx, cz, ++this.meshJobId);
        worker.postMessage({ type: 'job', job: msg }, transfers);
        this.meshInFlight.add(job.key);
        this.world.dirtySet.delete(job.key); // re-added by markDirty if edited mid-flight
      }
      this.meshPerFrame = this.meshInFlight.size;
      return;
    }

    // synchronous fallback (no Worker support)
    const t0 = performance.now();
    let meshed = 0;
    for (const job of jobs) {
      if (performance.now() - t0 > budgetMs) break;
      const [cx, cz] = job.key.split(',').map(Number);
      const chunk = this.world.getChunk(cx, cz);
      if (!chunk || !chunk.ready) {
        this.world.dirtySet.delete(job.key);
        continue;
      }
      if (!this.world.neighborsReady(cx, cz)) continue; // wait for neighbors
      const m0 = performance.now();
      const arrays = buildChunkGeometry(this.world, chunk, this.atlas);
      this.meshMs = this.meshMs * 0.9 + (performance.now() - m0) * 0.1;
      this.renderer.setChunkGeometry(job.key, cx, cz, chunkGeometryFromArrays(arrays));
      chunk.dirty = false;
      this.world.dirtySet.delete(job.key);
      meshed++;
    }
    this.meshPerFrame = meshed;
  }

  /** Lazily spin up the mesh worker; returns null if Workers are unavailable. */
  private ensureMeshWorker(): Worker | null {
    if (this.meshWorkerTried) return this.meshWorker;
    this.meshWorkerTried = true;
    try {
      const w = new Worker(new URL('./engine/mesh-worker.ts', import.meta.url), { type: 'module' });
      w.postMessage({ type: 'init', rects: this.atlas.allRects() });
      w.onmessage = (e: MessageEvent) => this.onMeshDone(e.data);
      w.onerror = () => {
        // fall back to synchronous meshing; requeue anything in flight
        this.meshWorker = null;
        this.meshSent.clear();
        for (const k of this.meshInFlight) this.world.dirtySet.add(k);
        this.meshInFlight.clear();
      };
      this.meshWorker = w;
    } catch {
      this.meshWorker = null;
    }
    return this.meshWorker;
  }

  private onMeshDone(data: { key: string; cx: number; cz: number; ms: number; solid: GeoArrays | null; water: GeoArrays | null; miss?: boolean }): void {
    this.meshInFlight.delete(data.key);
    if (data.miss) {
      // the worker lacked a chunk version we thought it had: resend everything
      this.meshSent.clear();
      this.world.dirtySet.add(data.key);
      return;
    }
    this.meshMs = this.meshMs * 0.9 + data.ms * 0.1;
    // edited mid-flight (re-dirtied) or unloaded -> discard this (now stale) result
    if (this.world.dirtySet.has(data.key)) return;
    const chunk = this.world.getChunk(data.cx, data.cz);
    if (!chunk || !chunk.ready) return;
    chunk.dirty = false;
    this.renderer.setChunkGeometry(data.key, data.cx, data.cz,
      chunkGeometryFromArrays({ solid: data.solid, water: data.water }));
  }

  /** Snapshot the 3x3 chunk region + the world state the mesher reads, with
   *  transferable buffers, for the worker to mesh off-thread. */
  private buildMeshJob(cx: number, cz: number, id: number): { job: MeshJob; transfers: Transferable[] } {
    const chunks: (MeshChunkSnap | null)[] = [];
    const transfers: Transferable[] = [];
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const c = this.world.getChunk(cx + dx, cz + dz);
        if (c && c.ready) {
          const torches = Uint32Array.from(c.torches);
          const glowers = Uint32Array.from(c.glowers);
          const key = chunkKey(cx + dx, cz + dz);
          if (this.meshSent.get(key) === c.version) {
            chunks.push({ cx: cx + dx, cz: cz + dz, ver: c.version, torches, glowers }); // worker has it
          } else {
            const data = c.data.slice();
            const heightmap = c.heightmap.slice();
            chunks.push({ cx: cx + dx, cz: cz + dz, ver: c.version, data, heightmap, torches, glowers });
            transfers.push(data.buffer, heightmap.buffer);
            this.meshSent.set(key, c.version);
          }
          transfers.push(torches.buffer, glowers.buffer);
        } else {
          chunks.push(null);
        }
      }
    }
    const bx = cx * CX, bz = cz * CZ;
    const tint = this.world.columnTints(cx, cz); // cached per chunk (worker-computed)
    transfers.push(tint.buffer);
    // only the state entries within the center chunk (+1 block for door/liquid edges)
    const inRange = (k: string): boolean => {
      const ci = k.indexOf(','), cj = k.indexOf(',', ci + 1);
      const x = +k.slice(0, ci), z = +k.slice(cj + 1);
      return x >= bx - 1 && x <= bx + 16 && z >= bz - 1 && z <= bz + 16;
    };
    const filt = <T>(m: Map<string, T>): [string, T][] => {
      const o: [string, T][] = [];
      for (const e of m) if (inRange(e[0])) o.push(e);
      return o;
    };
    const job: MeshJob = {
      id, key: chunkKey(cx, cz), cx, cz, chunks, tint,
      torchFacings: filt(this.world.torchFacings),
      bedFacings: filt(this.world.bedFacings),
      doorStates: filt(this.world.doorStates) as [string, MeshDoor][],
      redstoneStates: filt(this.world.redstoneStates) as [string, MeshRedstone][],
      redstonePower: filt(this.world.redstonePower),
      waterLevels: filt(this.world.waterLevels),
      lavaLevels: filt(this.world.lavaLevels),
    };
    return { job, transfers };
  }

  private updateDebug(): void {
    const p = this.player.pos;
    const yawDeg = ((this.player.yaw * 180 / Math.PI) % 360 + 360) % 360;
    const dirs = ['North (-Z)', 'West (-X)', 'South (+Z)', 'East (+X)'];
    const facing = dirs[Math.round(yawDeg / 90) % 4];
    const c = this.entities.counts();
    const biome = this.world.generator.biomeAt(Math.floor(p.x), Math.floor(p.z));
    this.hud.updateDebug([
      `Voxelcraft (${this.fps.toFixed(0)} fps)`,
      `XYZ: ${p.x.toFixed(3)} / ${p.y.toFixed(3)} / ${p.z.toFixed(3)}`,
      `Chunk: ${Math.floor(p.x / 16)} ${Math.floor(p.z / 16)}  in ${Math.floor(p.x) & 15} ${Math.floor(p.z) & 15}`,
      `Facing: ${facing} (yaw ${yawDeg.toFixed(1)})`,
      `Biome: ${this.world.generator.biomeLabel(Math.floor(p.x), Math.floor(p.z))}  Day: ${(this.dayTime * 100).toFixed(0)}%`,
      `Chunks: ${this.world.countLoaded()} loaded, ${this.world.dirtySet.size} dirty`,
      `Mesh: ${this.meshMs.toFixed(2)} ms/chunk (${this.meshPerFrame}/frame)  Gen: ${this.world.genMs.toFixed(1)} ms/chunk`,
      `Entities: ${c.mobs} mobs, ${c.drops} drops, ${c.other} fx`,
      `Mode: ${this.player.mode}${this.player.flying ? ' (flying)' : ''}${this.player.onGround ? ' on ground' : ''}`,
    ]);
  }

  /** Re-solve redstone around (x, y, z) (dev/test hook; the engine also runs itself). */
  triggerRedstoneUpdate(x: number, y: number, z: number): void {
    this.redstone.update(x, y, z);
  }

  isPowered(x: number, y: number, z: number): boolean {
    return this.redstone.powered(x, y, z);
  }

  isPistonExtended(x: number, y: number, z: number): boolean {
    const facing = this.world.pistonFacings.get(`${x},${y},${z}`) ?? 2;
    const [dx, dy, dz] = this.getFacingVector(facing);
    return this.world.getBlock(x + dx, y + dy, z + dz) === B.PISTON_HEAD;
  }

  getFacingVector(facing: number): [number, number, number] {
    switch (facing) {
      case 0: return [0, -1, 0];
      case 1: return [0, 1, 0];
      case 2: return [0, 0, -1];
      case 3: return [0, 0, 1];
      case 4: return [-1, 0, 0];
      case 5: return [1, 0, 0];
      default: return [0, 0, 1];
    }
  }

  extendPiston(x: number, y: number, z: number): void {
    const facing = this.world.pistonFacings.get(`${x},${y},${z}`) ?? 2;
    const [dx, dy, dz] = this.getFacingVector(facing);

    const line: [number, number, number, number][] = [];
    let pushable = true;
    let limit = 13;
    let count = 0;
    for (let i = 1; i < limit; i++) {
      const bx = x + i * dx;
      const by = y + i * dy;
      const bz = z + i * dz;
      const id = this.world.getBlock(bx, by, bz);
      if (id === B.AIR || id === B.WATER || id === B.LAVA) {
        break;
      }
      // plants, torches, rails, doors and beds give way and drop
      if (!def(id).solid || DOOR_LOWERS.has(id) || DOOR_UPPERS.has(id) || id === B.BED || id === B.BED_HEAD || id === B.CAKE) {
        const d = def(id), item = DOOR_LOWERS.has(id) || DOOR_UPPERS.has(id) ? doorItemFor(id) : id === B.BED_HEAD ? B.BED : d.drop === null ? 0 : d.drop?.id ?? id;
        this.world.torchFacings.delete(`${bx},${by},${bz}`);
        this.world.setBlock(bx, by, bz, B.AIR);
        if (item) this.entities.spawnDrop(bx + 0.5, by + 0.4, bz + 0.5, item, 1);
        break;
      }
      if (id === B.BEDROCK || id === B.OBSIDIAN || id === B.PORTAL || id === B.FURNACE || id === B.FURNACE_LIT || id === B.CHEST || id === B.CHEST_LOOT || id === B.BARREL) {
        pushable = false;
        break;
      }
      line.push([bx, by, bz, id]);
      count++;
    }

    if (!pushable || count >= 12) return;

    const pushPos = (px: number, py: number, pz: number) => {
      const p = this.player.pos;
      if (p.x + 0.3 > px && p.x - 0.3 < px + 1 &&
          p.y + 1.8 > py && p.y < py + 1 &&
          p.z + 0.3 > pz && p.z - 0.3 < pz + 1) {
        this.player.pos.x += dx;
        this.player.pos.y += dy;
        this.player.pos.z += dz;
      }
      for (const mob of this.entities.entities) {
        if (!this.entities.isMob(mob)) continue;
        const hw = mob.box.w / 2;
        if (mob.pos.x + hw > px && mob.pos.x - hw < px + 1 &&
            mob.pos.y + mob.box.h > py && mob.pos.y < py + 1 &&
            mob.pos.z + hw > pz && mob.pos.z - hw < pz + 1) {
          mob.pos.x += dx;
          mob.pos.y += dy;
          mob.pos.z += dz;
        }
      }
    };

    for (let i = line.length - 1; i >= 0; i--) {
      const [bx, by, bz, id] = line[i];
      pushPos(bx, by, bz);
      const meta = this.world.bedFacings.get(`${bx},${by},${bz}`), gate = this.world.doorStates.get(`${bx},${by},${bz}`);
      this.world.setBlock(bx + dx, by + dy, bz + dz, id);
      // a pushed stair, slab or gate keeps facing the way it did
      const to = `${bx + dx},${by + dy},${bz + dz}`;
      if (META_BLOCKS.has(id) && meta !== undefined) this.world.bedFacings.set(to, meta); else if (META_BLOCKS.has(id)) this.world.bedFacings.delete(to);
      if (gate && GATE_IDS.has(id)) { this.world.doorStates.set(to, gate); this.world.doorStates.delete(`${bx},${by},${bz}`); }
    }

    const headX = x + dx, headY = y + dy, headZ = z + dz;
    pushPos(headX, headY, headZ);
    this.world.setBlock(headX, headY, headZ, B.PISTON_HEAD);
    this.world.pistonFacings.set(`${headX},${headY},${headZ}`, facing);
    this.audio.play('doorOpen');
  }

  retractPiston(x: number, y: number, z: number): void {
    const facing = this.world.pistonFacings.get(`${x},${y},${z}`) ?? 2;
    const [dx, dy, dz] = this.getFacingVector(facing);
    const headX = x + dx, headY = y + dy, headZ = z + dz;

    if (this.world.getBlock(headX, headY, headZ) === B.PISTON_HEAD) {
      this.world.setBlock(headX, headY, headZ, B.AIR);
      this.world.pistonFacings.delete(`${headX},${headY},${headZ}`);

      const baseId = this.world.getBlock(x, y, z);
      if (baseId === B.STICKY_PISTON) {
        const pullX = x + 2 * dx, pullY = y + 2 * dy, pullZ = z + 2 * dz;
        const pullId = this.world.getBlock(pullX, pullY, pullZ);
        if (pullId !== B.AIR && def(pullId).solid && !DOOR_LOWERS.has(pullId) && !DOOR_UPPERS.has(pullId) && pullId !== B.BED && pullId !== B.BED_HEAD && pullId !== B.BEDROCK && pullId !== B.OBSIDIAN && pullId !== B.PORTAL && pullId !== B.FURNACE && pullId !== B.FURNACE_LIT && pullId !== B.CHEST && pullId !== B.CHEST_LOOT && pullId !== B.BARREL) {
          const p = this.player.pos;
          if (p.x + 0.3 > pullX && p.x - 0.3 < pullX + 1 &&
              p.y + 1.8 > pullY && p.y < pullY + 1 &&
              p.z + 0.3 > pullZ && p.z - 0.3 < pullZ + 1) {
            this.player.pos.x -= dx;
            this.player.pos.y -= dy;
            this.player.pos.z -= dz;
          }
          const meta = this.world.bedFacings.get(`${pullX},${pullY},${pullZ}`), gate = this.world.doorStates.get(`${pullX},${pullY},${pullZ}`);
          this.world.setBlock(headX, headY, headZ, pullId);
          if (META_BLOCKS.has(pullId) && meta !== undefined) this.world.bedFacings.set(`${headX},${headY},${headZ}`, meta);
          if (gate && GATE_IDS.has(pullId)) this.world.doorStates.set(`${headX},${headY},${headZ}`, gate);
          this.world.setBlock(pullX, pullY, pullZ, B.AIR);
        }
      }
      this.audio.play('doorClose');
    }
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.net?.close();
    this.remotes?.clear();
    this.chat.dispose();
    this.meshWorker?.terminate();
    this.meshWorker = null;
    this.world.dispose(); // stop the terrain-generation workers
    this.input.exitLock();
    this.input.dispose();
    this.touch?.dispose();
    this.unsubInputMode?.();
    this.audio.setRain('off');
    this.entities.clear();
    this.xpOrbs.clear();
    this.throwables.clear();
    this.nether.dispose();
    this.xpBar.dispose();
    this.mapOverlay.dispose();
    this.weather.dispose();
    this.status.dispose();
    this.hints.dispose();
    this.hud.hideGameUI();
    this.hud.hideLoading();
    this.renderer.dispose();
  }
}

// =============================================================================

class App {
  root: HTMLElement;
  atlas = new Atlas();
  audio = new AudioEngine();
  db = new SaveDB();
  hud: HUD;
  private game: Game | null = null;

  constructor() {
    this.root = document.getElementById('app')!;
    initInputMode(); // phones start in the touch layout (the title screen reads it)
    this.hud = new HUD(this.root, this.atlas, this.audio);
    // resume audio on the first user gesture (mobile needs a touch to unlock the
    // AudioContext; the menu buttons help, but this guarantees it everywhere)
    // A touch *press* grants no user activation (the lift does), so Safari
    // only lets the audio start from touchend / pointerup / click.
    const unlock = (): void => { this.audio.ensure(); };
    window.addEventListener('pointerdown', unlock, { capture: true });
    window.addEventListener('pointerup', unlock, { capture: true });
    window.addEventListener('click', unlock, { capture: true });
    window.addEventListener('keydown', unlock, { capture: true });
    window.addEventListener('touchend', unlock, { capture: true });
    // resume audio when returning to the tab (mobile suspends it in the background)
    document.addEventListener('visibilitychange', () => { if (!document.hidden) this.audio.ensure(); });
    (window as unknown as { __audio: AudioEngine }).__audio = this.audio; // dev: title-screen music harnesses
    void this.showMenu();
  }

  async showMenu(): Promise<void> {
    this.game = null;
    this.audio.setMenuMusic(true);
    let saves: Awaited<ReturnType<SaveDB['list']>> = [];
    try {
      saves = await this.db.list();
    } catch (err) {
      console.error('IndexedDB unavailable', err);
    }
    this.hud.showMenu(saves, {
      onPlay: (slot, fresh) => void this.startGame(slot, fresh),
      onDelete: (slot) => {
        void this.db.delete(slot).then(() => this.showMenu());
      },
      onPack: (files) => {
        void this.atlas.loadResourcePack(files).then(async (n) => {
          if (n > 0) { this.hud.toast(`Resource pack applied (${n} textures)`); return; }
          // a world file slipped into the texture-pack picker? import it instead
          // of the unhelpful "no textures" dead-end (a common mix-up).
          const worldFile = files.find((f) => /\.(vcworld|json)$/i.test(f.name));
          if (worldFile) {
            try { importWorld(await worldFile.text()); await this.uploadWorld(worldFile); return; }
            catch { /* not actually a world file */ }
          }
          this.hud.toast('No textures found. To load a saved world, use “Import World”.');
        });
      },
      onExport: (slot) => void this.downloadWorld(slot),
      onImport: (file) => void this.uploadWorld(file),
      onJoin: (address, name, status) => this.joinServer(address, name, status),
    });
  }

  /** Multiplayer: connect, then start a game in the server's world (with the
   *  player's saved state from the server, if they have played there before). */
  private async joinServer(address: string, name: string, status: (msg: string, error?: boolean) => void): Promise<void> {
    status('Connecting…');
    let net: NetClient;
    try {
      net = await NetClient.connect(address, name);
    } catch (err) {
      status((err as Error).message || 'Could not connect', true);
      return;
    }
    const w = net.welcome;
    const you = w.you;
    const save: SaveState | null = you ? {
      version: SAVE_VERSION, seed: w.seed, gameMode: you.gameMode,
      player: you.player as SaveState['player'], inventory: you.inventory as SaveState['inventory'],
      dimension: you.dimension, world: {}, blockEntities: {},
      environment: { dayTime: w.dayTime },
      ...(Array.isArray(you.pendingItems) ? { pendingItems: you.pendingItems as SlotData[] } : {}),
      ...(you.spawn ? { spawn: you.spawn } : {}),
      ...(Array.isArray(you.advancements) ? { advancements: you.advancements as string[] } : {}),
      ...(Array.isArray(you.pets) ? { pets: you.pets as SaveState['pets'] } : {}),
      lastPlayed: Date.now(),
    } : null;
    this.openWorld(() => new Game(this, `mp:${w.world}`, save, save ? null : { seed: w.seed, mode: w.mode }, net), () => net.close());
  }

  /** Swap the menu for a world, or explain why the 3D view can't start and
   *  come back to the menu (instead of leaving a black screen). */
  private openWorld(make: () => Game, abort: () => void = () => {}): void {
    let why = webglProblem();
    const before = new Set(this.root.children);
    if (!why) {
      this.hud.hideMenu();
      this.audio.setMenuMusic(false);
      try { this.game = make(); return; } catch (err) {
        console.error('Could not start the world', err);
        why = 'Something went wrong while starting the 3D view. Your worlds are safe. Reloading the page usually fixes it.';
      }
    }
    // take down whatever the half-built world had put on the page
    for (const c of [...this.root.children]) if (!before.has(c)) c.remove();
    abort();
    this.hud.hideGameUI();
    this.hud.hideLoading();
    const clear = showProblem(this.root, 'The 3D view can’t start', why, [
      { label: 'Back to Menu', primary: true, run: () => { clear(); void this.showMenu(); } },
      { label: 'Reload', run: () => location.reload() },
    ]);
  }

  /** Download a saved world as a portable .json file. */
  private async downloadWorld(slot: string): Promise<void> {
    try {
      const state = await this.db.load(slot);
      if (!state) { this.hud.toast('World not found'); return; }
      const blob = exportWorld(slot, state);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${slot.replace(/[^a-z0-9 _-]+/gi, '_')}.vcworld.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      this.hud.toast(`Exported "${slot}"`);
    } catch (err) {
      console.error('export failed', err);
      this.hud.toast('Export failed');
    }
  }

  /** Load a world file (from this or another machine) into a new save slot. */
  private async uploadWorld(file: File): Promise<void> {
    try {
      const text = await file.text();
      const { slot, state } = importWorld(text);
      // avoid clobbering an existing world of the same name
      const existing = new Set((await this.db.list()).map((s) => s.slot));
      let name = slot;
      if (existing.has(name)) { let k = 2; while (existing.has(`${name} (${k})`)) k++; name = `${name} (${k})`; }
      state.lastPlayed = Date.now();
      await this.db.save(name, state);
      this.hud.toast(`Imported "${name}"`);
      await this.showMenu();
    } catch (err) {
      console.error('import failed', err);
      this.hud.toast('Import failed — not a valid world file');
    }
  }

  private async startGame(slot: string, fresh: { seed: number; mode: GameMode } | null): Promise<void> {
    let save: SaveState | null = null;
    if (!fresh) {
      try {
        save = await this.db.load(slot);
      } catch (err) {
        console.error('Load failed', err);
        this.hud.toast('Load failed — see console');
        return;
      }
      if (!save) return;
    }
    this.openWorld(() => new Game(this, slot, save, fresh));
  }
}

new App();
