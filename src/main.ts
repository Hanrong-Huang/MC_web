// One open world: the render loop with a uniform 20 Hz logic tick, day/night
// cycle, chunk meshing budget, pointer-lock state machine, and what goes into
// a save. The page's entry, the menu and storage are in app.ts, which loads
// this file (and with it the 3D engine) behind the title screen.

import { GAME, GAME_FILE } from './brand';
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
import { showProblem } from './ui/Problem';
import { HUD, ContainerView, recordWorldMeta, readWorldMeta } from './ui/HUD';
import { StatusHUD } from './ui/StatusHUD';
import { Hints } from './ui/Hints';
import type { Land } from './ui/Island';
import { ARRIVE, Arrival, type Pose as ArrivalPose } from './engine/arrival';
import { SAVE_VERSION } from './engine/Persistence';
import type { SaveState, ChestSave, FurnaceSave, BlockEntitySave, SlotData } from './engine/Persistence';
import { FurnaceState, ChestState } from './engine/Inventory';
import type { BlockEntity } from './engine/Inventory';
import type { Slot } from './engine/Inventory';
import { MeshPipeline } from './engine/MeshPipeline';
import { meshLanes, deviceHints } from './engine/Device';
import { FramePacer } from './engine/FramePacer';
import { CameraRig, noEvents } from './engine/CameraRig';
import { AutoQuality } from './engine/AutoQuality';
import { groundOf } from './engine/gfx/SunShadow';
import { keyLock, leaveFreely } from './engine/KeyLock';
import { damp, reducedMotion, smooth, smoother } from './engine/ease';
import { Veil, type VeilLook } from './ui/Veil';
import { buildRigged, warmMobs } from './engine/mobs/registry';
import { rollVariant } from './engine/MobModels';
import { chunkKey, CX, CY, CZ } from './engine/Chunk';
import { isLiquid, allDefs, B, I, GRAVITY_BLOCKS, FLOOR_BLOCKS, SELF_STACKING, HANGING_PLANTS, def, hasDef, isSolid, mobLabel, CAPTURABLE, ID_LIMIT, canHarvest } from './engine/Blocks';
import { Canopy, isLog, leafDrops, orphanLeaves } from './engine/Canopy';
import { LEAF_BLOCKS, SHAPED, META_BLOCKS, FENCE_IDS, GATE_IDS, VINE_BLOCKS, vineDrops, shapeBoxes, connectsTo, isWet, plantSupported } from './engine/Blocks';
import { tickWidePlant, boneMealWide, WIDE_LOOT } from './engine/WideWorld';
import { DOOR_LOWERS, DOOR_UPPERS, doorItemFor, RAIL_IDS } from './engine/Blocks';
import { craftRemainders } from './engine/Inventory';
import { ExperienceOrbs, XpBar } from './engine/Experience';
import { Throwables } from './engine/Throwables';
import { Campfires } from './engine/Campfires';
import { fillNetherChest } from './engine/NetherStructures';
import { fillTideChest } from './engine/nether/loot';
import { TIDE_KINDS } from './engine/nether/kinds';
import { MapOverlay } from './ui/MapOverlay';
import { Weather } from './engine/Weather';
import { getControls, setControls } from './engine/ControlsSettings';
import { AdvancementTracker } from './engine/Advancements';
import { FireSystem } from './engine/Fire';
import { waterFX } from './engine/WaterFX';
import { Director } from './engine/gfx/Director';
import { effects } from './engine/gfx/Effects';
import { particles } from './engine/gfx/Particles';
import { NetherController } from './engine/NetherController';
import type { Entity, MobKind } from './engine/EntityManager';
import { Redstone } from './engine/Redstone';
import { Action, actionsFor, bindingFor, keyLabel, keyMsg } from './engine/Keybinds';
import { findItem, itemByEnglish, itemHint, itemNames } from './engine/ItemText';
import { placeName } from './engine/Places';
import { m, msg, t, type Msg as Line } from './i18n';
import type { NetClient } from './net/NetClient';
import type { App } from './app';
import type { Bench } from './Bench';
import { NetGame } from './net/NetGame';
import { Rifts } from './rifts/Rifts';
import { Band } from './rifts/together/Band';
import { RIFT, RIFT_NAMES } from './rifts/ids';
import { homeOf, riftMap } from './rifts/build';
import type { Run } from './rifts/run/Run';
import { Abilities } from './abilities/Abilities';
import { Course } from './abilities/Course';
import { Friends as FriendAbilities } from './abilities/Friends';
import { Echoes } from './echoes/Echoes';
import { LandSync } from './net/LandSync';
import { isTrophy } from './echoes/ids';
import { Gates, type GateMark } from './rifts/gate/Gates';
import type { GateId } from './rifts/places';
import type { RiftId } from './rifts/ids';
import { Travel } from './rifts/gate/Travel';
import { WorldMap } from './ui/WorldMap';
import { CatchCard } from './ui/CatchCard';
import { Album } from './ui/cards/Album';
import { MapFlag } from './ui/MapFlag';
import { WayGuide } from './ui/WayGuide';
import { SHEETS, Walked } from './ui/riftSheet';
import { hasCard } from './ui/cards/PetCard';
import { Pictures } from './ui/cards/pictures';
import { PetPage } from './ui/PetPage';
import { Almanac } from './almanac/Almanac';
import { runLocal, type LocalHost } from './net/localCommands';
import { showHelp } from './ui/HelpPanel';
import { NetSync } from './net/NetSync';
import { isOrb } from './engine/pets/items';
import { speciesFor } from './engine/pets/data';
import { canes, wornBits } from './engine/Rattan';
import { RemotePlayers } from './net/RemotePlayers';
import type { ServerMsg, Pose, PlayerSave, NetAction, Dim, NameState } from './net/protocol';
import { Chat } from './ui/Chat';

const DAY_LENGTH = 1200; // 20 real minutes

const AUTOSAVE_SECONDS = 25;
const INTRO_TIME = ARRIVE; // the way down from the loading screen's island into the player's eyes

/** a number as it travels: whole thousandths are fine enough */
const short = (v: number): number => Math.round(v * 1000) / 1000;
type GameUIState = 'loading' | 'playing' | 'paused' | 'container' | 'dead' | 'sleeping' | 'chat';

export class Game {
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
  /** how far the server clock is ahead of ours, still to be caught up with */
  private dayPull = 0;
  private tickAcc = 0;
  private elapsed = 0;
  private pacer = new FramePacer();
  private rig!: CameraRig;
  private meshes: MeshPipeline;
  private quality: AutoQuality;
  /** the world is being swapped behind the veil: the body waits */
  private jumping = false;
  private waiters: { cond: () => boolean; until: number; done: () => void }[] = [];
  /** how far the world is complete (chunks), while it streams in after a jump:
   *  the haze keeps to it, so the edge of what's there never shows */
  private reach = 0;
  private reachT = 0;
  /** degrees the view widens for a moment (a warp) */
  private fovKick = 0;
  private cardWanted = false;
  /** animal models still to be prepared in quiet moments */
  private toBake: MobKind[] = [];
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
  /** haze, light volume, shadows, ambient life, the hand */
  private gfx: Director;
  private lastSelected = -1;
  private lastHeldId = -1;
  private lastHeldMob: string | undefined = undefined;
  /** block positions whose supports must be re-checked (sand falls, torches pop) */
  private supportQueue = new Set<string>();
  private autosaveT = 0;
  private softSave = false;
  /** how the last autosave went, null before the first */
  private autosaveOk: boolean | null = null;
  /** the save in flight (autosave / Save / Save & Quit), if any */
  private saving: Promise<boolean> | null = null;
  /** why the last save failed */
  private saveErr: unknown = null;
  /** another tab owns this world now: never write it again */
  private saveOff = false;
  /** the world for trying the paired abilities in (Trial.ts; only in builds made for that) */
  private trying = false;
  private trial: { update(dt: number): void; dispose(): void; toggle?(): void } | null = null;
  private hiddenAt = -1e9;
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
  /** the rifts of this world */
  private rifts: Rifts | null = null;
  /** ... and in a shared world, the friends who go in with you */
  private band: Band | null = null;
  /** ... and your homes behind the rifts, as its server keeps them */
  private homes: LandSync | null = null;
  /** what the rifts have taught */
  private abilities: Abilities | null = null;
  private course: Course | null = null;
  /** ... and in a shared world, what the others do with it */
  private friendly: FriendAbilities | null = null;
  /** what beaten rifts leave in this world, the trophies and the gear from them */
  private echoes: Echoes | null = null;
  /** their gates in the world (shut in multiplayer) */
  private gates: Gates;
  private travel: Travel;
  private petPage: PetPage;
  /** the book: creatures, places, story, advancements */
  private almanac: Almanac;
  private catchCard: CatchCard;
  private pictures: Pictures;
  private album: Album;
  private walked = new Walked();
  private flag: MapFlag;
  private way: WayGuide;
  private map: WorldMap;
  private campfireHurtT = 0;
  /** explorer map + recovery compass overlays */
  private mapOverlay: MapOverlay;
  /** chat log + input and the player list (Tab) */
  private chat: Chat;
  /** multiplayer: the server connection, block sync and other players (null in single player) */
  private net: NetClient | null;
  private sync: NetSync | null = null;
  private remotes: RemotePlayers | null = null;
  /** reconnecting, land claims, password boxes, questions from other players */
  private netGame: NetGame | null = null;
  /** runs once the chat has closed (a command that opens a panel) */
  private afterChat: (() => void) | null = null;
  /** single-player /back: where you died or teleported from */
  private backTo: { x: number; y: number; z: number; dim: Dim } | null = null;
  private swingCount = 0;
  /** multiplayer sleep: the server said everyone is in bed, the night may skip */
  private netNightSkip = false;
  /** single-player /sethome spot (multiplayer homes live on the server) */
  private home: { x: number; y: number; z: number; dim: Dim } | null = null;
  /** the seed's spawn point, worked out once (for /spawn) */
  private seedSpawn: { x: number; y: number; z: number } | null = null;

  constructor(app: App, slot: string, save: SaveState | null, fresh: { seed: number; mode: GameMode } | null, net: NetClient | null = null,
    /** the Speed Test runs in this world, which is never saved */
    private bench: Bench | null = null) {
    this.app = app;
    this.trying = import.meta.env.VITE_TRY ? !!slot?.startsWith('try:') : false;
    this.saveOff = !!bench || this.trying;
    this.net = net;
    this.chat = new Chat(app.root);
    app.hud.multiplayer = !!net;
    this.slot = slot;
    this.hud = app.hud;
    this.hud.frameInfo = () => ({ scale: this.renderer.renderScale(), busy: this.pacer.busy });
    this.audio = app.audio;
    this.atlas = app.atlas;
    this.status = new StatusHUD(app.root);
    this.hints = new Hints(app.root, this.audio);
    this.hud.speaking = () => this.showingOff() || !!this.hints.showing;
    this.veteran = !!save;
    this.mapOverlay = new MapOverlay(app.root, app.atlas);

    const seed = save ? save.seed : fresh!.seed;
    // a world keeps the terrain generator it was created with; a server says
    // which one its world has (older servers don't: version 1)
    this.world = new World(seed, net ? net.welcome.genV ?? 1 : save ? save.genV ?? 1 : GEN_VERSION);
    this.world.viewDist = this.hud.settings.view;
    this.renderer = new Renderer(app.root, this.atlas);
    this.meshes = new MeshPipeline(this.world, this.renderer, this.atlas, meshLanes());
    if (deviceHints().coarse) this.meshes.uploadCap = 600_000;
    this.rig = new CameraRig(this.renderer.camera);
    this.quality = app.quality;
    this.watchGraphics();
    this.renderer.shadows.ground = (cx, cz) => { const c = this.world.getChunk(cx, cz); return c?.ready ? groundOf(c) : 0; };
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
    if (net) this.entities.net = { myId: net.id, myName: net.name, send: (m, lazy) => { net.send(m, lazy); }, modern: true, online: () => net.open };
    this.entities.canDestroyBlock = (x, y, z, cause) =>
      !this.sync?.isContainerProtected(this.world.dimension, `${x},${y},${z}`) && !this.landStopsBlast(x, z, cause) && !this.echoes?.locked(x, y, z);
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
      online: !!net, toast: (text) => this.hud.toast(text), unlock: (id) => this.adv.unlock(id), clearBedSpawn: () => { this.spawnPoint = null; },
    }, app.root);
    const band = this.band = net ? new Band({ get id() { return net.id; }, get open() { return net.open; }, name: net.name, send: (x) => net.send(x, true) }) : null;
    const homes = this.homes = net ? new LandSync(net) : null;
    if (homes) {
      homes.onStored = (id, land) => this.rifts?.landsSaved({ [id]: land });
      homes.onRefused = (_id, why) => { this.homesFull = why === 'big'; if (why === 'big') this.hud.toast('This home has grown too large for the server. What you changed last is not stored.'); };
    }
    this.rifts = new Rifts({
      root: app.root, world: this.world, player: this.player, renderer: this.renderer, audio: this.audio, entities: this.entities, input: this.input,
      playing: () => this.state === 'playing' && !this.jumping,
      toast: (x) => this.hud.toast(x),
      jump: (to, act, look, out, back) => { if (this.state === 'container') this.dismissContainer(true); return this.jump(to, act, look, out, back); },
      cover: (s) => app.veil.cover(s, 'light'), lift: (s) => app.veil.lift(s),
      arrive: () => { this.rig.cut(); this.player.view = noEvents(); this.input.clearClicks(); },
      save: () => { void this.saveGame(false, false); },
      saveSoon: () => { this.softSave = true; this.autosaveT = Math.max(this.autosaveT, AUTOSAVE_SECONDS - 3); }, // (packed bit by bit first, so no frame has it all)
      day: () => Math.floor(this.worldDays) + 1,
      panel: (open) => this.panelOver(open),
      give: (items) => { this.restorePendingItems(items); },
      campfires: (put) => this.campfires.of(RIFT, put),
      won: (id) => this.echoes?.won(id),
      night: () => Math.sin(this.dayTime * Math.PI * 2) < -0.06,
      morning: () => { void app.veil.cover(0.5, 'light').then(() => { if (this.dayTime > 0.001) this.worldDays++; this.dayTime = 0; this.wasNight = false; this.survivedNight = false; return app.veil.lift(0.8); }); },
      ...(homes ? { land: (id: string) => homes.fetch(id) } : {}),
      ...(band ? { band, friend: (id, pose) => this.remotes?.visit(id, pose), swings: () => this.swingCount } : {}),
    });
    if (this.rifts) { const r = this.rifts; this.entities.pets.riftOpen = () => r.home; }
    if (this.rifts && !bench) {
      const rifts = this.rifts, friends = this.friendly = net ? new FriendAbilities({ scene: this.renderer.scene, world: this.world, player: this.player, audio: this.audio, entities: this.entities }) : null;
      this.abilities = new Abilities({
        root: app.root, scene: this.renderer.scene, world: this.world, player: this.player, audio: this.audio, entities: this.entities, input: this.input, rifts: this.rifts,
        playing: () => this.state === 'playing' && !this.jumping, toast: (x) => this.hud.toast(x),
        reach: () => this.echoes?.reach() ?? 0, free: () => this.echoes?.free() ?? false, brushed: () => this.echoes?.brushed() ?? false,
        ...(net && friends ? { inks: () => friends.inks, tell: (a: string, x: number, y: number, z: number, ...v: number[]) => { if (!rifts.inside) net.send({ t: 'fx', fx: { k: 'able', a, x: short(x), y: short(y), z: short(z), v: v.map(short) } }); } } : {}),
        hand: this.renderer.hand, shake: (size, secs) => { const p = this.player; p.shakeMag = size; p.shakeT = p.shakeDur = secs; },
      });
      this.course = new Course({
        root: app.root, scene: this.renderer.scene, world: this.world, player: this.player, entities: this.entities, audio: this.audio, input: this.input, abilities: this.abilities,
        playing: () => this.state === 'playing' && !this.jumping,
        free: () => !rifts.inside && !this.player.swimming && this.introT >= INTRO_TIME && !this.showingOff() && !this.hud.titleUp,
      });
      const echoes = this.echoes = new Echoes({
        root: app.root, scene: this.renderer.scene, world: this.world, player: this.player, audio: this.audio, entities: this.entities, weather: () => this.weather, renderer: this.renderer, input: this.input, rifts: this.rifts,
        shared: !!net, time: () => this.dayTime, day: () => Math.floor(this.worldDays) + 1, playing: () => this.state === 'playing' && !this.jumping, live: () => !this.jumping,
        panel: (open) => this.panelOver(open), toast: (x) => this.hud.toast(x), give: (items) => { this.restorePendingItems(items); },
        lead: (x, y, z) => { if (!this.flag.at) this.flag.set({ x, y, z, dim: 'overworld' }); },
      });
      this.entities.catNear = (e) => echoes.trophies.cat(e.pos.x, e.pos.y, e.pos.z);
      this.hud.freeDye = () => echoes.trophies.mine('dye');
    }
    this.gates = new Gates({
      root: app.root, world: this.world, player: this.player, renderer: this.renderer, audio: this.audio,
      playing: () => this.state === 'playing' && !this.jumping, hum: (v, pan) => this.nether.hum(v, pan),
    }, this.rifts);
    this.travel = new Travel(this.world, this.player);
    this.pictures = new Pictures(() => (this.glLost ? null : this.renderer.three), this.atlas);
    this.album = new Album({ root: app.root, audio: this.audio, pets: this.entities.pets, pics: this.pictures });
    this.petPage = new PetPage({
      root: app.root, audio: this.audio, atlas: this.atlas, pets: this.entities.pets,
      may: () => this.state === 'paused' || this.state === 'container' || this.almanac.open,
      toast: (text) => this.hud.toast(text), confirm: (text, yes, opts) => this.hud.showConfirm(text, yes, opts),
      album: (sp) => this.album.show(sp),
    });
    this.hud.onPets = () => this.petPage.show();
    this.almanac = new Almanac({
      root: app.root, world: this.world, player: this.player, renderer: this.renderer, audio: this.audio, atlas: this.atlas, entities: this.entities,
      adv: this.adv, rifts: this.rifts, abilities: this.abilities, course: () => this.course, petPage: this.petPage, echoes: () => this.echoes?.met ?? [],
      server: net ? `${net.to.address}|${net.to.world}|${net.name}` : null,
      playing: () => this.state === 'playing' && !this.jumping, may: () => this.state === 'playing' || this.state === 'paused', toast: (x) => this.hud.toast(x),
      onToggle: (open) => {
        if (this.state === 'paused') { this.hud.refreshPause(); return; }
        if (open) { this.suppressPauseOnUnlock = this.input.pointerLocked; this.input.keys.clear(); this.input.clearClicks(); this.input.exitLock(); } else if (this.state === 'playing' && !this.disposed) { this.input.clearClicks(); this.input.requestLock(); }
      },
    });
    this.catchCard = new CatchCard(app.root, this.atlas, this.entities.pets, (t) => this.hud.toast(t), this.pictures, this.audio);
    this.entities.pets.onCaught = (pet, fresh, boss) => this.catchCard.show({ pet, fresh, boss });
    const pets = this.entities.pets;
    pets.placeNow = () => (this.rifts?.run ? RIFT_NAMES[this.rifts.run.id] : this.world.dimension === 'nether' ? 'The Hearth' : placeName(this.world.generator.biomeLabel(Math.floor(this.player.pos.x), Math.floor(this.player.pos.z))));
    pets.onHeld = (sp) => { if (hasCard(sp)) { this.pictures.ask('face', sp, 0, false, () => {}, true); this.pictures.ask('orb', sp, 0, false, () => {}); } };
    // (a shared world counts no days: there a present may come once in the time a day takes)
    pets.clock = () => (this.net ? Math.floor(Date.now() / (DAY_LENGTH * 1000)) : Math.floor(this.worldDays)) + this.dayTime;
    pets.onBag = (p, bag) => this.openPetBag(pets.nameOf(p), bag);
    const ground = (x: number, z: number): number | null => { const c = this.world.getChunk(Math.floor(x / CX), Math.floor(z / CZ)); return c?.ready && this.world.dimension === 'overworld' ? c.heightmap[(z & 15) * 16 + (x & 15)] : null; };
    this.way = new WayGuide({ getBlock: (x, y, z) => this.world.getBlock(x, y, z), loaded: (x, z) => !!this.world.getChunk(Math.floor(x / CX), Math.floor(z / CZ))?.ready }, ground);
    this.flag = new MapFlag(app.root, {
      ground,
      there: () => { this.hud.toast('You are there'); this.audio.play('pop', 0.6); },
    });
    this.map = this.makeMap();
    // outline hugs slabs, stairs, fences and other shaped blocks
    this.renderer.outlineShape = (x, y, z) => this.outlineBoxFor(x, y, z);
    // thrown catchers resolve inside the entity update, away from the input path
    this.entities.onToast = (text) => this.hud.toast(text);
    this.entities.onCapture = () => this.adv.unlock('catch');
    // combat feedback: hit marker + a damage number projected at the mob's screen position
    this.entities.onPlayerHit = (pos, dmg, crit, killed) => {
      if (this.state !== 'playing') return;
      this.hud.flashHitMarker(crit, killed);
      this.travel.fought();
      if (killed) { this.xpOrbs.spawn(pos.x, pos.y + 0.5, pos.z, this.killXp(this.lastKilledKind)); this.almanac.book.beaten(this.lastKilledKind); }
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
        const p = this.player.pos, b = this.player.box;
        const playerOn = !this.player.dead && p.x + b.w / 2 > x && p.x - b.w / 2 < x + 1 && p.y + b.h > y && p.y < y + 0.5 &&
          p.z + b.w / 2 > z && p.z - b.w / 2 < z + 1;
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
      canSpread: (x, z) => !this.netGame?.anyClaim(x, z),
      rainingAt: (x, y, z) => this.isRainingOn(x, y, z),
      igniteTnt: (x, y, z) => this.entities.spawnTnt(x, y, z),
      burnBlock: (x, y, z, id) => this.burnBlockFromFire(x, y, z, id),
    });
    this.adv.onChange = () => {
      let t: { id: string; label: string; icon: string } | null;
      while ((t = this.adv.popToast())) { if (!this.bench) this.hud.showAdvancementToast(t.icon, t.label); this.audio.play('advancement'); this.almanac.book.advanced(t.id); }
    };

    this.world.onChunkRemoved = (key) => {
      this.renderer.removeChunk(key);
      this.meshes.forget(key);
    };
    // flowing water pops plants/torches/dust off as items; lava burns them
    this.world.onFluidWash = (x, y, z, id, fluid) => {
      this.world.torchFacings.delete(`${x},${y},${z}`);
      if (fluid === B.LAVA) { this.fluidFizz(x, y, z); return; }
      if (id === B.FIRE) { this.fluidFizz(x, y, z); return; }
      // what a spring washes off its cave as the land comes in is just gone:
      // only water someone let loose leaves things lying about
      if (!this.world.touched(x, z, 7)) return;
      const p = this.player.pos;
      if (Math.abs(x - p.x) > 40 || Math.abs(z - p.z) > 40 || Math.abs(y - p.y) > 24) return;
      const d = def(id);
      if (d.drop === null) return;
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
      this.echoes?.trophies.changed(x, y, z, _oldId, newId, !this.sync?.applying);
    };
    this.gfx = new Director({
      renderer: this.renderer, world: this.world, entities: this.entities, weather: this.weather, player: this.player,
      atlas: this.atlas, settings: () => this.hud.settings, seen: () => !!this.rifts?.run?.body.on,
    });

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
      talk: () => !!this.rifts?.use(),
      useBed: (x, y, z) => this.useBed(x, y, z),
      usePetBed: (x, y, z) => { this.openInventory(); this.petPage.show({ x, y, z, dim: this.world.dimension }, () => this.closeContainer()); },
      igniteTnt: (x, y, z) => {
        this.world.setBlock(x, y, z, B.AIR);
        this.entities.spawnTnt(x, y, z);
        this.adv.unlock('creeper');
      },
      useDoor: (_x, _y, _z) => this.adv.unlock('door'),
      landLocked: (x, z, y, held) => (this.netGame?.refused(x, z) ?? false) || !!this.rifts?.locked(x, y, z, held) || (y !== undefined && !!this.echoes?.locked(x, y, z)),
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
      onTeleport: () => this.portalJump(),
      toast: (text) => this.hud.toast(text),
      onAdvance: (id) => { this.adv.unlock(id); if (id === 'milk') this.almanac.book.met('cow'); },
      ignite: (x, y, z) => this.fire.ignite(x, y, z),
      onXp: (x, y, z, n) => this.xpOrbs.spawn(x, y, z, n),
      cookOnCampfire: (x, y, z, id) => {
        const ok = this.campfires.add(this.world.dimension, x, y, z, id);
        if (ok) this.adv.unlock('campfire');
        return ok;
      },
      throwItem: (id, x, y, z, dx, dy, dz) => { if (!this.rifts?.locked()) this.throwables.throw(id, x, y, z, dx, dy, dz); },
      lightPortal: (x, y, z) => this.nether.tryLight(x, y, z),
      relightPortal: (x, y, z) => this.nether.relight(x, y, z),
      useAnchor: (x, y, z, held) => this.nether.useAnchor(x, y, z, held, this.player.mode === 'creative'),
    });

    let restoredPendingItems = false;
    if (save) {
      this.player.mode = save.gameMode;
      this.player.load(save.player);
      if (![save.player.x, save.player.y, save.player.z].every(Number.isFinite)) this.player.pos = this.world.generator.findSpawn(); // lost in a damaged save
      this.player.inventory.load(save.inventory);
      this.dayTime = save.environment?.dayTime ?? 0.1; this.dayPull = 0;
      this.spawnPoint = save.spawn ?? null;
      this.home = save.home ?? null;
      if (save.advancements) this.adv.load(save.advancements);
      this.fire.load(save.fires);
      this.campfires.load(save.campfires);
      this.nether.load(save.nether);
      this.rifts?.load(save.rifts, save.lands);
      this.abilities?.load(save.rifts?.able);
      this.map.seen.load(save.seen);
      this.almanac.load(save.book);
      this.walked.load(save.seen?.r);
      const f = save.seen?.f;
      if (Array.isArray(f) && Number.isFinite(f[0]) && Number.isFinite(f[1]) && (f[2] === 'overworld' || f[2] === 'nether')) this.flag.set({ x: f[0], z: f[1], dim: f[2], ...(Number.isFinite(f[3]) ? { y: f[3] } : {}) });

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
      this.echoes?.load(save.echo); // (before any land is made)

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
      this.isNew = true;
      const spawn = bench ? { x: bench.centre.x, y: 70, z: bench.centre.z } : this.world.generator.findSpawn();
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
      e.vel = { x: d.x * 5, y: d.y * 5 * e.up + 2, z: d.z * 5 };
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

    void this.pregenerate().catch((err) => { if (!this.disposed) this.app.worldFailed(this, err); });
  }

  // --- multiplayer ---------------------------------------------------------------

  /** Run a player-caused world change; in multiplayer its cells are sent. */
  private capture<T>(fn: () => T): T {
    return this.sync ? this.sync.capture(fn) : fn();
  }

  private startNet(net: NetClient): void {
    const w = net.welcome;
    this.dayTime = w.dayTime; this.dayPull = 0;
    this.sync!.applyRemote(w.cells);
    // the server owns the weather: no local rolls, just follow it
    this.weather.netControlled = true;
    this.weather.setKind(w.weather ?? 'clear');
    for (const p of w.players) this.remotes!.add(p.id, p.name, p.pose);
    this.netGame = new NetGame(net, this.sync!, this.remotes!, {
      root: this.app.root, audio: this.audio, entities: this.entities,
      say: (text) => this.chat.add(null, text),
      whisper: (from, text) => { this.chat.add(from, text); this.audio.ui('hover'); },
      toast: (text) => this.hud.toast(text),
      here: () => ({ x: this.player.pos.x, z: this.player.pos.z, dim: this.world.dimension }),
      closeContainers: () => {
        this.openingContainer = null;
        if (this.state === 'container' && this.containerDim) this.closeContainer();
      },
      panel: (open) => this.panelOver(open),
      sleeping: () => this.state === 'sleeping',
      save: () => { this.saveNet(); },
      restore: (s) => {
        this.player.inventory.load(s.inventory as Parameters<typeof this.player.inventory.load>[0]);
        this.player.inventory.onChange();
        this.hud.toast('Your things were put back as the server has them');
      },
      setClock: (c) => { this.dayTime = c.dayTime; this.weather.setKind(c.weather ?? 'clear'); },
      toWorlds: () => void this.saveAndQuit(),
      leave: (reason) => { if (!this.disposed) { this.dispose(); void this.app.showMenu(reason); } },
      restart: () => { if (!this.disposed) { this.net = null; this.dispose(); void this.app.enterServer(net); } },
      allItems: itemNames,
      help: (which) => this.openHelp(which),
    });
    // fluids poured outside stop at the border of someone's land
    this.world.fluidWall = (x, z, nx, nz) => {
      const to = this.netGame?.anyClaim(nx, nz);
      return !!to && to.o !== this.netGame?.anyClaim(x, z)?.o;
    };
    net.follow(() => (this.state === 'loading' ? null : this.makePose()));
    this.chat.add(null, m('Connected to "{world}" as {name} — {n} online. Press {key} to chat.', { world: w.world, name: w.name, n: w.players.length + 1, key: keyMsg(bindingFor('chat')) }));
    if (!this.gates.stands) this.chat.add(null, m('This world is older than the rifts. Their gates are only lights here, find them on the map ({key}). A new world has the stone gates and the Hearth below.', { key: keyMsg(bindingFor('map')) }));
    net.listen((m) => this.onNet(m));
    this.netGame.onBack = (fresh) => { this.band?.back(fresh); this.homes?.lost(); this.softSave = true; this.autosaveT = Math.max(this.autosaveT, AUTOSAVE_SECONDS - 3); };
    this.netGame.greet();
  }

  /** Explosions in claimed land only do what someone who may build there set off. */
  private landStopsBlast(x: number, z: number, cause: string): boolean {
    const g = this.netGame;
    if (!g?.anyClaim(x, z)) return false;
    return !/TNT/.test(cause) || !!g.landOwner(x, z);
  }

  /** A panel (help, password) opens over the game or closes again. */
  private panelOver(open: boolean): void {
    if (open) {
      if (this.state === 'container') this.closeContainer();
      if (this.state === 'playing') { this.state = 'chat'; this.input.exitLock(); }
    } else if (this.state === 'chat' && !this.chat.isOpen) {
      this.state = 'playing';
      this.input.clearClicks();
      this.input.requestLock();
    }
  }

  private openHelp(which?: string): void {
    this.panelOver(true);
    if (this.state !== 'chat') return;
    showHelp({
      root: this.app.root, audio: this.audio, find: which,
      scope: { single: !this.net, admin: this.netGame?.admin ?? true, boss: this.netGame?.boss },
      onPick: (text) => { this.panelOver(false); this.openChat(true, `${text} `); },
      onClose: () => this.panelOver(false),
    });
  }

  private onNet(m: ServerMsg): void {
    if (this.disposed || this.band?.handle(m) || this.homes?.handle(m) || this.netGame?.handle(m)) return;
    switch (m.t) {
      case 'join': this.remotes?.add(m.id, m.name); break;
      case 'leave': this.remotes?.remove(m.id); break;
      case 'cells': this.sync?.applyRemote(m.cells, m.from); break;
      case 'container': this.sync?.handleContainer(m); break;
      case 'containerLock': this.sync?.handleContainerLock(m); break;
      case 'chat':
        this.chat.add(m.from, m.text);
        if (m.from !== null) this.audio.ui('hover');
        break;
      case 'time':
        if (m.skip) {
          this.netNightSkip = true;
          this.dayPull = 0;
          if (this.state !== 'sleeping') { this.dayTime = m.dayTime; this.weather.setKind('clear'); }
        } else {
          // catch up with the server clock little by little (wrap-aware), or
          // every shadow jumps with each message; snap if far off
          let d = m.dayTime - this.dayTime;
          d -= Math.round(d);
          if (Math.abs(d) > 0.01) { this.dayTime = m.dayTime; d = 0; }
          this.dayPull = d;
        }
        break;
      case 'sleepers':
        this.sleepers(m.n, m.total);
        break;
      case 'weather': this.weather.setKind(m.kind); break;
      case 'cmd': this.runAction(m.a); break;
      case 'error': this.hud.toast(m.msg); this.chat.add(null, m.msg); break;
      case 'egone': this.entities.netGone(m.ids, m.why); break;
      case 'owner': this.entities.netOwner(m.id, m.owner, m.s); break;
      case 'picked': this.entities.netPicked(m.s); break;
      case 'phurt': this.entities.netHurtMe(m.h); break;
      case 'fx':
        if (m.fx.k === 'able') { if (!this.rifts?.inside) this.friendly?.hear(m.from, m.fx); } else if (m.fx.k === 'bolt') this.showRemoteBolt(m.fx.x, m.fx.y, m.fx.z);
        else this.entities.netFx(m.fx);
        break;
      case 'welcome': break;
    }
  }

  private sleepers(n: number, total: number): void {
    if (this.state === 'sleeping' && n < total) this.hud.toast(m('{n}/{total} players sleeping', { n, total }));
  }

  /** Where we are and what we look like doing it (NetClient decides when it goes out). */
  private makePose(): Pose {
    const p = this.player, gate = this.rifts?.outside();
    // (in a rift you are nowhere to be seen out here)
    if (gate) return { x: gate.x, y: gate.y, z: gate.z, yaw: 0, pitch: 0, dim: gate.dim, view: 2, sneak: false, held: 0, swing: 0, dead: false, riding: false, sleeping: false, mode: p.mode, rift: true };
    return {
      x: Math.round(p.pos.x * 100) / 100, y: Math.round(p.pos.y * 100) / 100, z: Math.round(p.pos.z * 100) / 100,
      yaw: Math.round(p.yaw * 1000) / 1000, pitch: Math.round(p.pitch * 1000) / 1000,
      dim: this.world.dimension, view: this.world.viewDist,
      sneak: p.sneaking, held: p.heldId(), swing: this.swingCount,
      dead: p.dead, riding: p.isRiding(), sleeping: this.state === 'sleeping', mode: p.mode,
      ...(p.up < 0 ? { over: true } : {}), ...(this.abilities?.unseen.hidden ? { unseen: true } : {}), ...(p.size !== 1 ? { size: p.size } : {}), ...(canes(p.inventory.armor) ? { worn: wornBits(p.inventory.armor, p.smoulders) } : {}),
    };
  }

  /** The per-player part of the save, kept by the server under your name. */
  private buildPlayerSave(includeActiveCatchers = false): PlayerSave {
    const pendingItems = this.pendingSaveItems(includeActiveCatchers), outside = this.rifts?.outside(), rifts = this.rifts?.serialize(), echo = this.echoes?.save();
    return {
      gameMode: this.player.mode,
      player: { ...this.player.serialize(), ...(outside ? { x: outside.x, y: outside.y, z: outside.z, yaw: outside.yaw, pitch: outside.pitch } : {}) },
      inventory: this.player.inventory.serialize(),
      ...(pendingItems.length ? { pendingItems } : {}),
      dimension: outside?.dim ?? this.world.dimension,
      ...(rifts ? { rifts: { ...rifts, able: this.abilities?.save() } } : {}),
      ...(echo ? { echo } : {}),
      ...(this.spawnPoint ? { spawn: { ...this.spawnPoint } } : {}),
      advancements: this.adv.serialize(),
      pets: this.entities.savePets(),
    };
  }

  /** `fromTap`: opened by the touch button, so focus at once (phones only
   *  raise the keyboard inside the tap). */
  private openChat(fromTap = false, prefill = ''): void {
    if (this.state !== 'playing') return;
    this.state = 'chat';
    this.input.exitLock();
    this.chat.suggestData = () => this.netGame?.suggestData()
      ?? { scope: { single: true, admin: true }, players: [], warps: [], items: itemNames };
    this.chat.open((text) => {
      if (this.net) {
        if (text.startsWith('/') && this.netGame?.command(text, (f) => { this.afterChat = f; })) return;
        if (!this.net.send({ t: 'chat', text })) this.chat.add(null, 'Not connected right now: that was not sent.');
      } else if (text.startsWith('/')) runLocal(text, this.localHost());
      else this.chat.add(t('You'), text);
    }, () => {
      if (this.state !== 'chat') return;
      this.state = 'playing';
      this.input.clearClicks();
      const next = this.afterChat;
      this.afterChat = null;
      if (next) next(); else this.input.requestLock();
    }, prefill, fromTap);
  }

  // --- commands --------------------------------------------------------------------

  /** Carry out a command's effect in this game (from the server's `cmd`, or a
   *  single-player command below). */
  private runAction(a: NetAction): void {
    const p = this.player;
    switch (a.do) {
      case 'teleport': this.travelTo(a.x, a.y, a.z, a.dim); break;
      case 'spawn': {
        const s = a.at ?? this.worldSpawn();
        this.travelTo(s.x, a.at ? s.y : undefined, s.z, 'overworld');
        break;
      }
      case 'gamemode':
        p.mode = a.mode;
        if (a.mode === 'survival') p.flying = false;
        this.onInventoryChange();
        break;
      case 'give': void this.give(a.item, a.count, a.by); break;
      case 'heal':
        p.hp = 20; p.hunger = 20; p.saturation = 5; p.fireT = 0; p.air = 20;
        break;
    }
  }

  private async give(item: string, count: number, by: string): Promise<void> {
    const id = await findItem(item);
    if (this.disposed) return;
    if (id < 0) { this.chat.add(null, m('There is no item called "{item}".', { item })); return; }
    const p = this.player, left = p.inventory.add(id, count);
    if (left > 0) this.entities.spawnDrop(p.pos.x, p.pos.y + 1, p.pos.z, id, left);
    p.inventory.onChange();
    const what = { n: count, item: m(def(id).label) };
    this.chat.add(null, by ? m('{name} gave you {n} × {item}.', { name: by, ...what }) : m('You got {n} × {item}.', what));
    this.audio.play('pop');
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

  // --- jumps: the world is swapped behind a veil and shown once it stands -------

  /** Resolves when `cond` holds (looked at once a frame) or time is up. */
  private until(cond: () => boolean, ms: number): Promise<void> {
    if (cond()) return Promise.resolve();
    return new Promise((done) => { this.waiters.push({ cond, until: performance.now() + ms, done }); });
  }

  /** Are the chunks within `r` of the player on screen? */
  private around(r: number): boolean {
    const cx = Math.floor(this.player.pos.x / CX), cz = Math.floor(this.player.pos.z / CZ);
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dz * dz <= r * r + 1 && !this.world.getChunk(cx + dx, cz + dz)?.meshed) return false;
      }
    }
    return true;
  }

  /** Close the veil, wait for the far side to be made, go there (`act`), and
   *  open it when the surroundings are built. */
  private async jump(to: { dim: Dim; x: number; z: number }, act: () => void,
    look: VeilLook = 'black', out = 0.22, back = 0.45): Promise<void> {
    if (this.jumping || this.disposed) return;
    this.jumping = true;
    this.player.untouchable = true;
    const veil = this.app.veil;
    this.world.prepare(to.dim, to.x, to.z, 3);
    await veil.cover(out, look);
    await this.until(() => this.world.isPrepared(to.dim, to.x, to.z, 1), 4000);
    if (this.disposed) return;
    try {
      act();
    } finally {
      this.arrive();
      await this.until(() => this.around(Math.min(3, this.world.viewDist - 2)), 3500);
      this.world.dropSpares();
      this.jumping = false;
      this.player.untouchable = false;
      const next = this.nextTrip;
      this.nextTrip = null;
      next?.();
      if (!this.jumping) void veil.lift(back);
    }
  }
  private isNew = false;
  /** a teleport asked for while another one was under way */
  private nextTrip: (() => void) | null = null;

  /** A new place: nothing of the old view carries over, and the haze starts
   *  close and draws back as the land comes in. */
  private arrive(): void {
    this.rig.cut();
    this.player.view = noEvents();
    this.reach = this.reachT = 0;
    this.input.clearClicks();
    // (nobody sees a slow frame now)
    if (this.bakedFor !== this.world.dimension) this.bakeAhead(4);
  }

  /** Keep the haze inside what is built while the view fills up. */
  private updateReach(dt: number): void {
    const view = this.world.viewDist;
    if (this.reach === view) return;
    if (this.reach > view) { this.reach = view; this.renderer.setViewDistance(view); return; }
    if ((this.reachT -= dt) <= 0) {
      this.reachT = 0.1;
      const cx = Math.floor(this.player.pos.x / CX), cz = Math.floor(this.player.pos.z / CZ);
      let gap = Infinity; // distance to the nearest chunk still missing
      for (let dz = -view; dz <= view; dz++) {
        for (let dx = -view; dx <= view; dx++) {
          const d = Math.hypot(dx, dz);
          if (d < gap && d <= view - 1.5 && !this.world.getChunk(cx + dx, cz + dz)?.meshed) gap = d;
        }
      }
      this.built = gap === Infinity ? view : Math.max(2.5, gap);
    }
    if (this.reach === 0) this.reach = Math.min(view, this.built);
    // (only ever outwards: streaming while you walk doesn't move it)
    if (this.built > this.reach) this.reach = Math.min(view, damp(this.reach, this.built + 0.3, 2.2, dt));
    this.renderer.setViewDistance(this.reach);
  }
  private built = 2.5;

  /** Go somewhere by command: a blink when it is close by and built already,
   *  a short fade otherwise. */
  private travelTo(x: number, y: number | undefined, z: number, dim: Dim): void {
    if (this.player.dead) return;
    // still on the way somewhere: this one is next (a server has already moved us)
    if (this.jumping) { this.nextTrip = () => this.travelTo(x, y, z, dim); return; }
    const near = dim === this.world.dimension && Math.hypot(x - this.player.pos.x, z - this.player.pos.z) < 40;
    if (near) { this.fovKick = 14; this.teleportTo(x, y, z, dim); this.rig.cut(); return; }
    void this.jump({ dim, x, z }, () => this.teleportTo(x, y, z, dim));
  }

  /** Through the portal: the swirl closes over the view while the other side is
   *  put together, and opens on it. */
  private portalJump(): void {
    if (this.state === 'container') this.dismissContainer(true);
    const to = this.nether.destination();
    this.nether.crossing = true;
    void this.jump(to, () => this.capture(() => this.nether.travel()), 'portal', 0.45, 0.2).finally(() => { this.nether.crossing = false; });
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
    this.rig.cut();
    this.audio.play('whoosh');
  }

  /** `y`, if there is room and a floor soon below it, else the surface. */
  private footing(x: number, y: number, z: number): number {
    const w = this.world, bx = Math.floor(x), bz = Math.floor(z);
    let by = Math.floor(y);
    if (!isSolid(w.getBlock(bx, by, bz)) && !isSolid(w.getBlock(bx, by + 1, bz))) {
      for (let i = 0; i < 4; i++, by--) {
        const below = w.getBlock(bx, by - 1, bz);
        if (isLiquid(below)) break;
        if (isSolid(below)) return by;
      }
    }
    return this.surfaceY(bx, bz);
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
    // (over water: at its surface, not on the sea bed)
    for (let y = CY - 2; y > 1; y--) { const id = w.getBlock(x, y, z); if (isSolid(id) || isLiquid(id)) return y + 1; }
    return 80;
  }

  /** What single-player commands can touch (see net/localCommands.ts). */
  private localHost(): LocalHost {
    const g = this, p = this.player;
    return {
      say: (text) => this.chat.add(null, text),
      here: () => { const o = this.rifts?.outside() ?? p.pos; return { x: o.x, y: o.y, z: o.z, dim: this.rifts?.outside()?.dim ?? this.world.dimension }; }, // (from inside a rift: its gate)
      teleport: (to) => this.travelTo(to.x, to.y, to.z, to.dim),
      toSpawn: () => this.runAction({ do: 'spawn' }),
      get home() { return g.home; }, set home(v) { g.home = v; },
      get back() { return g.backTo; }, set back(v) { g.backTo = v; },
      setTime: (v) => { this.dayTime = v; },
      setWeather: (k) => this.weather.setKind(k),
      setMode: (mode) => this.runAction({ do: 'gamemode', mode }),
      give: (item, count) => this.runAction({ do: 'give', item, count, by: '' }),
      heal: () => this.runAction({ do: 'heal' }),
      seed: () => this.world.seed,
      help: (which) => { this.afterChat = () => this.openHelp(which); },
    };
  }

  /** The full-screen map (M, or a tap on the little one). */
  private makeMap(): WorldMap {
    const p = this.player;
    this.hud.onMap = () => this.onAction('map', false);
    return new WorldMap({
      root: this.app.root, world: this.world, audio: this.audio, paint: this.mapOverlay,
      me: () => ({ x: p.pos.x, y: p.pos.y, z: p.pos.z, yaw: p.yaw, dim: this.world.dimension === 'nether' ? 'nether' : 'overworld' }),
      gates: (dim) => this.gates.marks(dim),
      rift: (id) => this.rifts?.progress(id),
      spots: () => ({ spawn: this.worldSpawn(), bed: this.spawnPoint, death: p.lastDeath, ...(this.gates.stands ? { old: this.gates.places.old } : {}) }),
      budget: () => (this.net ? 4 : 9), // (alone, the game stands still behind it)
      wait: () => this.travel.wait(),
      travel: (g) => this.travelToGate(g),
      layer: {
        walked: this.walked, wait: () => (this.onRun() ? m('On a run you walk. In your home there you can teleport') : this.travel.wait(!!this.rifts?.home)),
        // (on another run through a beaten one it shows how far this run has come)
        rift: (id) => { const s = this.rifts?.progress(id), run = this.onRun(); return s && run?.id === id ? { ...run.save, cleared: undefined, beaten: !!s.cleared } : s; },
        inside: (id) => (this.rifts?.run?.id === id ? { ...p.pos, up: p.up, yaw: p.yaw } : null),
        go: (id, camp) => { if (camp === null) { const g = this.gates.marks('overworld').concat(this.gates.marks('nether')).find((q) => q.id === id); if (g) this.travelToGate(g); } else this.travelToCamp(id, camp); },
      },
      inside: () => { const id = this.rifts?.run?.id; return id && id in SHEETS ? id as GateId : null; },
      picture: (id, done) => this.pictures.place(id, done),
      flag: () => this.flag.at, setFlag: (f) => this.flag.set(f),
      way: () => (this.flag.at?.dim === this.world.dimension ? this.way.line(p.pos) : []), wayNew: () => this.way.version,
      onToggle: (open) => {
        if (open) { this.suppressPauseOnUnlock = this.input.pointerLocked; this.input.keys.clear(); this.input.clearClicks(); this.input.exitLock(); } else if (this.state === 'playing' && !this.disposed) { this.input.clearClicks(); this.input.requestLock(); }
      },
    });
  }
  /** To a camp of a beaten rift: in through its gate, as it were, and on to that place. */
  private travelToCamp(id: GateId, camp: number): void {
    const mark = SHEETS[id].camps[camp].mark, at = riftMap(homeOf(id)).all(mark)[0] ?? riftMap(id).all(mark)[0], r = this.rifts;
    // (a run is walked: nobody skips part of it)
    if (!at || !r?.progress(id)?.cleared || this.onRun()) return;
    // (at home you go about as you like)
    if (r.run?.id === id) { void this.jump({ dim: this.world.dimension, x: at.x, z: at.z }, () => { r.visit(at); this.rig.cut(); }); return; }
    if (r.inside) return;
    this.travel.went(); this.net?.send({ t: 'rift', op: 'trip' });
    const g = this.gates.stand(id);
    void r.enter(id, { x: g.x, y: g.y, z: g.z, yaw: g.yaw, pitch: g.pitch, dim: g.dim }, { at: { x: at.x, y: at.y, z: at.z, yaw: at.yaw } }, true);
  }
  /** The run through a rift that is under way, if you are in one. */
  private onRun(): Run | null { const r = this.rifts; return r?.inside && !r.home ? r.run : null; }
  private travelToGate(g: GateMark): void {
    if (this.onRun()) return;
    this.travel.went(); this.net?.send({ t: 'rift', op: 'trip' });
    const to = this.gates.stand(g.id);
    this.travelTo(to.x, to.y, to.z, to.dim);
  }

  /** An orb in the hand and something with a card near: its picture is begun, so that it is there when it's caught. */
  private foresee(dt: number): void {
    if ((this.foreseeT -= dt) > 0) return;
    this.foreseeT = 1;
    const p = this.player, o = p.heldId();
    if (this.state !== 'playing' || !isOrb(o)) return;
    for (const e of this.entities.entities) {
      if (e.dead || e.tamed || !this.entities.isMob(e) || Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z) > 16) continue;
      const sp = speciesFor(e.kind as string);
      if (hasCard(sp)) { this.pictures.ask('face', sp, 0, false, () => {}); return; }
    }
  }
  private foreseeT = 1;

  private seenSave(): SaveState['seen'] {
    const s = this.map.seen.save(), r = this.walked.save(), f = this.flag.at;
    return s || r || f ? { ...s, ...(r ? { r: r as Record<string, string> } : {}), ...(f ? { f: f.y === undefined ? [f.x, f.z, f.dim] : [f.x, f.z, f.dim, f.y] } : {}) } : undefined;
  }

  /** Gates for the little maps, looked up a few times a second. */
  private gateMarks(): readonly GateMark<RiftId | 'nether'>[] {
    const now = Math.floor(this.elapsed * 2);
    if (now !== this.marksAt || this.marksIn !== this.world.dimension) { this.marksAt = now; this.marksIn = this.world.dimension; this.marks = this.gates.allMarks(this.marksIn); }
    return this.marks;
  }
  private marks: GateMark<RiftId | 'nether'>[] = [];
  private marksAt = -1;
  private marksIn = '';

  private playerListRows(): { title: string; rows: { name: string; you?: boolean; note?: string }[] } {
    const me = { name: this.net ? this.net.name : t('You'), you: true, note: this.world.dimension === 'nether' ? t('The Hearth') : '' };
    if (!this.net || !this.remotes) return { title: t('Single player'), rows: [me] };
    const rows = [me, ...this.remotes.list().map((r) => ({
      name: r.name,
      note: r.pose ? (r.pose.rift ? t('In a rift') : r.pose.dim === 'nether' ? t('The Hearth') : t('{n} m', { n: Math.round(Math.hypot(r.pose.x - this.player.pos.x, r.pose.z - this.player.pos.z)) })) : '',
    }))];
    return { title: t('{world} — {n} online', { world: this.net.welcome.world, n: rows.length }), rows };
  }

  // --- boot -------------------------------------------------------------------

  private async pregenerate(): Promise<void> {
    void this.hud.showLoading(this.world.dimension === 'nether' ? m('Going down to the Hearth') : this.isNew ? m('Generating world') : m('Opening the world'));
    const px = this.player.pos.x, pz = this.player.pos.z;
    // the island of the loading screen is cut out of the real ground, as its chunks arrive
    this.hud.setLoadingLand(this.eyes(), Math.floor(this.player.pos.y) - 1, this.player.yaw, this.landToShow());
    // one way down, from there into the player's eyes (dev/test hooks skip it so harness screenshots keep their framing)
    const fly = !this.bench && !/nointro|debug|test/.test(location.hash) && !reducedMotion() && !(this.player.mode === 'creative' && this.player.flying);
    this.introT = fly ? 0 : INTRO_TIME;
    let faced = false;
    // (early, so that the island has turned the right way by the time the view goes down to it)
    const face = (): void => {
      faced = true;
      if (this.isNew && !this.bench) { this.faceOpenLand(); if (!this.trying) this.gates.greet(); }
      if (!fly) return;
      const e = this.eyes(), p = this.player.pos;
      for (let d = 0; d < 6 && !isSolid(this.world.getBlock(Math.floor(p.x), Math.floor(p.y - d) - 1, Math.floor(p.z))); d++) e.y = Math.floor(p.y - d) - 1 + this.player.eyeHeight(); // (a start hangs a little in the air)
      this.inbound = new Arrival(e, this.player.yaw, this.player.pitch, this.hud.settings.fov);
      this.inbound.look((x, y, z) => isSolid(this.world.getBlock(x, y, z)));
      this.hud.setLoadingView(this.player.yaw + this.inbound.side);
    };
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
      if (gen === 25 && !faced) face();
      if (meshed === 25) break;
      this.bakeAhead(1); // a few animals, so the first ones don't cost a frame
      await new Promise((r) => requestAnimationFrame(r));
    }
    if (this.disposed) return;
    if (!faced) face();
    this.app.worldReady(this);
    this.warmUp();
    // the world goes on coming in behind the end of the loading screen
    let ending = true;
    void (async () => {
      while (ending && !this.disposed) {
        this.world.update(px, pz, 5);
        this.processMeshing(5);
        await new Promise((r) => requestAnimationFrame(r));
      }
    })();
    try { await this.hud.finishLoading(this.inbound); } finally { ending = false; }
    if (this.disposed) return;
    this.hud.showGameUI();
    this.state = 'playing';
    // touch: the next lifted finger goes fullscreen again (if the setting is on);
    // iPhone Safari has no fullscreen for pages — point at Add to Home Screen
    if (import.meta.env.VITE_TRY && this.trying) {
      const land = this.nether.land, part = this.slot.slice(4);
      if (land && /^(wood|cliff|ear|bed|seed|home)$/.test(part)) {
        const { TrialBody } = await import('./TrialBody');
        if (this.disposed) return;
        this.trial = new TrialBody({ toast: (x) => this.hud.toast(x), world: this.world, player: this.player, land, go: (x, y, z, dim) => this.jump({ dim, x, z }, () => this.teleportTo(x, y, z, dim)) }, part as 'wood');
      }
      if (part === 'hearth') { const { TrialHearth } = await import('./TrialHearth'); if (this.disposed) return; this.trial = new TrialHearth({ world: this.world, player: this.player }); }
      if (part === 'beasts') {
        const { BeastTrial } = await import('./BeastTrial'); if (this.disposed) return;
        this.trial = new BeastTrial({ root: this.app.root, world: this.world, player: this.player, entities: this.entities, setTime: (t) => { this.dayTime = t; } }, (Number(/[#&]at=(\d+)/.exec(location.hash)?.[1]) || 1) - 1);
      }
      const kind = this.slot === 'try:web' ? 'web' : this.slot === 'try:tide' ? 'tide' : null;
      const Trial = kind || this.trial ? null : (await import('./Trial')).Trial, Watch = kind ? (await import('./TrialWeb')).TrialWeb : null;
      if (this.disposed) return;
      if (Watch) this.trial = new Watch({ root: this.app.root, world: this.world, player: this.player, entities: this.entities, setTime: (t) => { this.dayTime = t; }, go: (x, y, z, dim) => this.jump({ dim, x, z }, () => this.teleportTo(x, y, z, dim)) }, kind!);
      if (Trial) this.trial = new Trial({ root: this.app.root, world: this.world, player: this.player, entities: this.entities, abilities: this.abilities!, course: this.course!, setTime: (t) => { this.dayTime = t; } });
      this.weather.netControlled = true; this.weather.setKind('clear');
    }
    if (this.bench) this.startBench(this.bench);
    else if (touchUI()) {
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
    // dev helper: #dev only exposes the game to harnesses (multiplayer tests)
    if (location.hash.includes('dev') && !location.hash.includes('debugmobs')) {
      (window as unknown as { __game: unknown; __B: unknown }).__game = this;
      (window as unknown as { __B: unknown }).__B = B;
      (window as unknown as { __findId: unknown }).__findId = itemByEnglish;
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
    if (this.bench) { /* nobody plays */ } else if (!touchUI()) this.hud.toast('Click to capture the mouse');
    else if (!tutorialSeen() && !/nointro|debug|test/.test(location.hash)) this.startTutorial();
    const now = performance.now();
    this.pacer.reset(now);
    this.loop(now);
    this.rifts?.resume();
  }

  /** Hand the scene to the Speed Test, with the few things it may touch. */
  private startBench(b: Bench): void {
    this.weather.netControlled = true; // (no weather of its own: it stays clear)
    b.attach({
      renderer: this.renderer, world: this.world, entities: this.entities, player: this.player,
      settled: () => this.world.streaming === 0 && this.meshes.inFlight.size === 0 && this.reach === this.world.viewDist && !this.renderer.easing,
      cut: () => this.rig.cut(),
      setTime: (t) => { this.dayTime = t; },
    });
  }

  /** A first look at a new world: along the clearest line, towards trees if
   *  there are any that way, not into the nearest trunk. */
  private faceOpenLand(): void {
    const w = this.world, p = this.player.pos, y = Math.floor(p.y + 0.6);
    const N = 24, clear: number[] = [];
    for (let i = 0; i < N; i++) {
      const a = i / N * Math.PI * 2;
      let d = 1, tree = 0;
      for (; d < 40; d++) {
        const id = w.getBlock(Math.floor(p.x - Math.sin(a) * d), y, Math.floor(p.z - Math.cos(a) * d));
        if (isSolid(id)) { if (isLog(id) || LEAF_BLOCKS.has(id)) tree = 1; break; }
      }
      // land is more of a welcome than open sea
      let land = 0;
      for (const r of [8, 16, 26]) {
        const x = Math.floor(p.x - Math.sin(a) * r), z = Math.floor(p.z - Math.cos(a) * r);
        if (!isLiquid(w.getBlock(x, this.surfaceY(x, z) - 1, z))) land++;
      }
      clear.push(d * (0.3 + 0.7 * land / 3) + (tree && d > 8 ? 8 : 0));
    }
    let best = -1;
    for (let i = 0; i < N; i++) {
      // the whole width of the screen counts, the middle most
      let score = clear[i];
      for (const k of [1, 2]) score += Math.min(clear[(i + k) % N], clear[(i + N - k) % N]) * 1.2;
      if (score > best) { best = score; this.player.yaw = i / N * Math.PI * 2; }
    }
  }

  /** Draw one of each kind of creature material behind the loading screen, so
   *  the graphics driver has built their programs before one walks into view. */
  private warmUp(): void {
    const { scene, camera, three } = this.renderer;
    const p = this.player.pos;
    camera.position.set(p.x, p.y + this.player.eyeHeight(), p.z);
    camera.rotation.set(0, this.player.yaw, 0);
    const some = warmMobs();
    for (const m of some) {
      m.position.set(p.x - Math.sin(this.player.yaw) * 4, p.y, p.z - Math.cos(this.player.yaw) * 4);
      m.traverse((o) => { o.frustumCulled = false; });
      scene.add(m);
    }
    try { three.render(scene, camera); } catch { /* they get built when needed */ }
    for (const m of some) scene.remove(m);
  }

  /** Prepare the models of the creatures around here, a few at a time: painting
   *  and baking one takes several milliseconds, a dropped frame on a phone. */
  private bakeAhead(n: number): void {
    if (this.bakedFor !== this.world.dimension) {
      this.bakedFor = this.world.dimension;
      const kinds: MobKind[] = this.world.dimension === 'nether'
        ? this.world.tide ? [...TIDE_KINDS] : ['piglin', 'zombified_piglin', 'hoglin', 'strider', 'blaze', 'magma_cube', 'cinderling', 'ashstalker', 'emberghast', 'wither_skeleton']
        : ['pig', 'cow', 'sheep', 'chicken', 'zombie', 'skeleton', 'spider', 'creeper', 'rabbit', 'wolf', 'horse', 'cat', 'villager', 'bat', 'cod', 'squid', 'bee', 'fox'];
      // the common ones first (twice: there are several coats), then the rest
      const rest: MobKind[] = this.world.dimension === 'nether' ? [] : ['deer', 'duck', 'salmon', 'tropical_fish', 'goat', 'frog', 'turtle', 'dolphin', 'hedgehog', 'parrot', 'penguin',
        'polar_bear', 'panda', 'red_panda', 'capybara', 'camel', 'jellyfish', 'glow_squid', 'slime', 'drowned', 'husk', 'stray', 'cave_spider', 'gloomlure', 'stone_guardian', 'shroomling', 'phantom'];
      this.toBake = [...kinds, ...kinds, ...kinds.filter((k) => k === 'horse' || k === 'cat' || k === 'villager' || k === 'sheep'), ...rest,
        ...rest.filter((k) => k === 'deer' || k === 'tropical_fish' || k === 'goat' || k === 'frog' || k === 'turtle' || k === 'parrot')].reverse();
    }
    for (; n > 0 && this.toBake.length; n--) {
      const kind = this.toBake.pop()!;
      try {
        if (this.world.dimension === 'nether' && !this.world.tide) this.entities.prepare(kind); // built from parts: their pictures are what takes time
        else buildRigged(kind, rollVariant(kind));
      } catch { /* unknown here */ }
    }
  }
  private bakedFor = '';

  private inbound: Arrival | null = null;
  private frameAt = 0;
  private wayPose: ArrivalPose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, k: 0 };
  private eyes(): { x: number; y: number; z: number } { const p = this.player; return { x: p.pos.x, y: p.pos.y + p.eyeHeight(), z: p.pos.z }; }

  /** The last part of the way down from the loading screen's island, by its own
   *  clock: it ends in first person, wherever the player has walked by then. */
  private applyIntroSweep(cam: THREE.PerspectiveCamera): void {
    const w = this.inbound; if (!w) { this.introT = INTRO_TIME; return; }
    this.introT = w.now(this.frameAt);
    const k = w.inner(w.k(this.introT)), p = this.wayPose;
    // (the hand comes up at the end of it)
    this.renderer.setHeldVisible(false); this.renderer.raiseHand();
    if (this.introT >= INTRO_TIME || k <= 0) { this.introT = INTRO_TIME; this.inbound = null; this.renderer.setHeldVisible(true); return; }
    w.at(k, p, cam.position, this.player.yaw, this.player.pitch);
    cam.position.set(p.x, p.y, p.z);
    cam.rotation.set(p.pitch, p.yaw, 0);
  }

  /** The world as the loading screen's island reads it. */
  private landToShow(): Land {
    const w = this.world, chunk = (x: number, z: number) => w.getChunk(Math.floor(x / CX), Math.floor(z / CZ));
    return {
      ready: (x, z) => !!chunk(x, z)?.ready,
      id: (x, y, z) => w.getBlock(x, y, z),
      top: (x, z) => {
        let y = chunk(x, z)!.heightmap[(z & 15) * 16 + (x & 15)] - 1;
        // (below ground there is a roof: from a little over the start down to open air)
        if (w.dimension !== 'overworld') { y = Math.min(y, Math.floor(this.player.pos.y) + 6); while (y > 1 && w.getBlock(x, y, z) !== B.AIR) y--; }
        return y;
      },
      // (the tint that came with the chunk)
      tint: (x, z) => { const c = chunk(x, z)?.tint, i = ((z & 15) * 16 + (x & 15)) * 3; return c ? [Math.min(1, c[i]), Math.min(1, c[i + 1]), Math.min(1, c[i + 2])] : [0.9, 1, 0.7]; },
    };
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
        if (this.hud.isControlsOpen() || this.map.open || this.almanac.open) return; // the controls page, the map or the book freed the mouse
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
      if (code === 'ControlLeft' && this.state === 'playing' && !keyLock.active && !actionsFor(code).length) keyLock.missed = performance.now();
      // rebindable actions (Keybinds.ts); several can share a key
      for (const act of actionsFor(code)) this.onAction(act, doubleTap);
      // a question from another player, if the keys do nothing else
      if ((code === 'KeyY' || code === 'KeyN') && this.state === 'playing' && !actionsFor(code).length) this.netGame?.status.answer(code === 'KeyY');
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
          // with pointer lock active the browser eats Esc and frees the mouse;
          // this handles menus, and playing in the fullscreen that has all keys
          if (keyLock.active && this.state === 'playing' && !this.hud.isControlsOpen() && !this.almanac.open) this.openPause();
          else if (this.hud.isControlsOpen()) this.closeControls();
          else if (this.state === 'container') this.closeContainer();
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
        onTip: () => this.onAction('tip', false),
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
      dodge: !!this.rifts?.run && !this.rifts.run.home,
    });
    // (held down it goes on at what fights you, not at a pet or a villager who walks by)
    const foe = t.mining && !p.digging && !p.heldBlow.busy && p.attackCharge() >= 1 ? p.aimedEntity() : null;
    if (foe && this.entities.isFoe(foe)) this.input.onMouseDown(0);
  }

  /** The first-time touch guide (or again, from the options). */
  startTutorial(): void {
    if (!this.touch) return;
    this.tutorial?.end();
    this.tutorial = new TouchTutorial(this.app.root, this.touch);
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
      this.renderer.dropChunks(); // their buffers are gone; fresh ones follow
      if (this.bench) return; // (it says so itself)
      if (this.state === 'playing') this.openPause();
      clear = showProblem(this.app.root, t('Graphics interrupted'),
        t('The browser stopped the 3D view, usually because the device ran short of memory. It often comes back by itself in a moment. You can also save and reload the page.'), [
          { label: t('Save and Reload'), primary: true, run: () => { void this.saveGame().finally(() => { leaveFreely(); location.reload(); }); } },
          { label: t('Keep Waiting'), run: () => clear?.() },
        ]);
    });
    cv.addEventListener('webglcontextrestored', () => {
      this.glLost = false;
      this.meshes.remeshAll();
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
    const name = `${GAME_FILE}_${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}.${pad(d.getMinutes())}.${pad(d.getSeconds())}.png`;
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
        nav.share({ files: [file], title: GAME }).then(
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
    this.recordStats();
  }

  /** The same for an autosave, without holding up the game: a copy of the frame
   *  that was just drawn is shrunk by the browser on its own time. */
  private async recordWorldCardLater(): Promise<void> {
    const src = this.renderer.canvas;
    if (this.glLost || typeof createImageBitmap !== 'function' || !src.width || !src.height) return;
    const ar = src.width / src.height, tr = 128 / 72;
    const sw = ar > tr ? src.height * tr : src.width, sh = ar > tr ? src.height : src.width / tr;
    try {
      const small = await createImageBitmap(src, (src.width - sw) / 2, (src.height - sh) / 2, sw, sh,
        { resizeWidth: 128, resizeHeight: 72, resizeQuality: 'medium' });
      if (this.disposed) return;
      const c = document.createElement('canvas');
      c.width = 128; c.height = 72;
      const cx = c.getContext('2d', { willReadFrequently: true })!;
      cx.drawImage(small, 0, 0);
      small.close();
      const px = cx.getImageData(0, 0, 128, 72).data;
      let lit = false;
      for (let i = 0; i < px.length && !lit; i += 52) lit = px[i] + px[i + 1] + px[i + 2] > 0;
      if (lit) recordWorldMeta(this.slot, { thumb: c.toDataURL('image/jpeg', 0.72) });
    } catch { /* the last good picture stays */ }
  }

  private recordStats(): void {
    recordWorldMeta(this.slot, {
      playSec: (this.playSecBase ?? 0) + this.elapsed,
      dim: this.world.dimension,
      day: Math.floor(this.worldDays) + 1,
    });
  }

  private openPause(): void {
    if (this.state !== 'playing' || this.bench) return;
    this.state = 'paused';
    this.input.exitLock();
    this.hud.showPause(this.pauseHandlers(), this.player.mode, this.world.viewDist);
  }

  private pauseHandlers() {
    return {
      onResume: () => this.resume(),
      onSave: () => this.saveGame(),
      onSaveQuit: () => void this.saveAndQuit(),
      ...(this.rifts?.inside ? { onLeaveRift: () => { this.resume(); void this.rifts?.leave(); }, riftHome: this.rifts.run?.mode !== 'again' && this.rifts.run?.mode !== 'deep' } : {}),
      ...(this.rifts?.run?.astray ? { onLastCamp: () => { this.resume(); this.rifts?.run?.fell(); } } : {}),
      ...(this.net ? {} : { onSpeedTest: () => void this.saveAndTest() }),
      onToggleMode: () => {
        if (this.netGame && this.net) {
          // on a server the mode is the admins' business
          if (this.netGame.admin) this.net.send({ t: 'chat', text: `/gamemode ${this.player.mode === 'survival' ? 'creative' : 'survival'}` });
          else this.hud.toast('Only whoever runs this world can switch the game mode');
          return;
        }
        this.player.mode = this.player.mode === 'survival' ? 'creative' : 'survival';
        if (this.player.mode === 'survival') this.player.flying = false;
        this.onInventoryChange();
        this.hud.showPause(this.pauseHandlers(), this.player.mode, this.world.viewDist);
      },
      onViewDist: (n: number) => {
        this.world.viewDist = n; // (the haze follows as the chunks come in)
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
      onBook: () => this.almanac.show(),
      bookNews: () => this.almanac.book.fresh(),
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
        // (in a rift's fight it is a dodge, at once)
        if (playing && !this.rifts?.run?.combat.duck()) this.player.onSneakPressed();
        break;
      case 'fly':
        if (playing) {
          if (this.player.mode !== 'creative') { this.hud.toast('Flying is for Creative mode'); break; }
          this.player.toggleFly();
          this.hud.toast(this.player.flying ? 'Flying enabled' : 'Flying disabled');
        }
        break;
      case 'advancements':
        if (this.almanac.open) this.almanac.close();
        else if (playing && !this.jumping && !this.map.open && !this.hud.isControlsOpen()) this.almanac.show();
        break;
      case 'map':
        if (this.map.open) this.map.close();
        else if (playing && !this.jumping && !this.almanac.open && !this.hud.isControlsOpen()) {
          if (this.rifts?.inside && !(this.rifts.run && this.rifts.run.id in SHEETS && this.rifts.run.mode !== 'deep')) this.hud.toast('The map is no use in here');
          else this.map.show();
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
      case 'tip':
        if (playing) { if (this.abilities?.help() || this.course?.key() || this.catchCard.callOut()) break; if (this.rifts?.run && !this.rifts.home) this.rifts.run.ui.toggle(); else {
          // (with a flag up it shows the way there first, then it is the tips' again)
          const go = this.flag.at?.dim === this.world.dimension && !this.way.lit;
          if (go) this.way.ask();
          // (in an ill part of the Nether it shows what is next there)
          if (!go && this.nether.land?.guide.ask()) break;
          if (!go || this.hints.showing) this.hints.toggle();
        } }
        break;
      case 'players':
        if (playing && import.meta.env.VITE_TRY && this.trial) this.trial.toggle?.();
        else if (playing) { const l = this.playerListRows(); this.chat.showPlayers(l.title, l.rows); }
        break;
      case 'ability':
        if (playing && this.rifts?.inside && !this.rifts.home) this.rifts.great();
        else if (playing) this.abilities?.press();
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
              this.hud.toast(lease.why === 'land' ? m("This is {name}'s land", { name: lease.owner! }) : lease.owner ? m('{name} is using that container', { name: lease.owner }) : this.net?.open === false ? 'Not connected right now' : 'Could not open container');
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
          if (this.world.dimension === 'nether' && this.world.tide) fillTideChest((st as ChestState).slots, this.world, x, y, z);
          else if (this.world.dimension === 'nether') fillNetherChest((st as ChestState).slots, this.world.generator.seed, x, y, z);
          else {
            const gift = this.echoes?.chest(x, y, z);
            if (gift) gift.forEach((g, i) => { (st as ChestState).slots[i * 2 + 1] = g; }); else this.rollLoot(st as ChestState);
          }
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

  /** What a cat carries, like a chest that goes with you. */
  private openPetBag(name: Line | string, bag: ChestState): void {
    this.album.close();
    this.petPage.close();
    if (this.state === 'container') this.dismissContainer(true);
    this.resume();
    if (this.state !== 'playing') return;
    this.container = { kind: 'chest', craftW: 0, craftGrid: [], furnace: null, chest: bag, trades: [], title: m("{mob}'s Bag", { mob: name }) };
    this.containerPos = null;
    this.containerDim = null;
    this.state = 'container';
    this.input.clearClicks();
    this.audio.play('chestOpen');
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
    const rift = this.rifts?.inside ? this.rifts.run : null;
    // Nether: no sleeping — the bed explodes in your face (vanilla behaviour)
    if (this.world.dimension !== 'overworld' && !rift) {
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
    // (in a rift of your own it is where you wake up there; in a run the camp is)
    const spawnChanged = rift ? !!rift.place?.setBed(newSpawn.x, newSpawn.y, newSpawn.z) : !prev || prev.x !== newSpawn.x || prev.y !== newSpawn.y || prev.z !== newSpawn.z;
    if (!rift) {
      this.spawnPoint = newSpawn;
      this.nether.clearAnchor(); // one spawn point: the bed replaces an anchor
    }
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

  /** Sleep timeline (seconds): 0–1.2 lying down and awake (the view settles onto
   *  the pillow), 1.2–1.9 fade to black, the night skips at 1.9, 1.9–2.7 fade
   *  back in, wake at 2.7. */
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
      this.hud.setSleepFade(smooth((t - 1.2) / 0.7));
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
      this.hud.setSleepFade(1 - smooth((t - 1.9) / 0.8));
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
    if (!this.net || this.rifts?.inside) return true;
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
      if (pose.dim !== this.world.dimension || pose.rift) continue;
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
    if (!this.net || this.rifts?.inside) return true;
    let owner = this.net.id;
    for (const other of this.remotes?.list() ?? []) {
      const pose = other.pose;
      if (!pose) { owner = Math.min(owner, other.id); continue; }
      if (pose.dim !== this.world.dimension || pose.rift || Math.abs(pose.x - (x + 0.5)) > 17 ||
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
    particles.strike(x + 0.5, y, z + 0.5);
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
    if (this.rifts?.fell()) return;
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
    this.backTo = { x: deathPos.x, y: deathPos.y, z: deathPos.z, dim: this.world.dimension };
    this.player.lastDeath = { x: deathPos.x, y: deathPos.y, z: deathPos.z, dim: this.world.dimension };
    this.player.gliding = false;
    this.state = 'dead';
    this.input.exitLock();
    // while the screen is read, the place to wake up in is made ready
    const back = this.respawnSpot();
    this.world.prepare(back.dim, back.x, back.z, 3);
    this.hud.showDeath(
      () => void this.jump(back, () => this.respawn(), 'black', 0.25, 0.6),
      () => void this.saveAndQuit(),
      msg(this.player.lastDamageCause),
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

  /** Where dying takes you: a charged anchor in the Nether, else your bed, else
   *  the world spawn. (respawn() has the last word.) */
  private respawnSpot(): { dim: Dim; x: number; z: number } {
    if (this.nether.anchor) return { dim: 'nether', x: this.nether.anchor.x, z: this.nether.anchor.z };
    const p = this.spawnPoint ?? this.worldSpawn();
    return { dim: 'overworld', x: p.x, z: p.z };
  }

  private respawn(): void {
    // a charged respawn anchor brings you back in the Nether
    const anchorSpot = this.nether.respawnAtAnchor();
    if (anchorSpot) {
      this.player.respawn(anchorSpot);
    } else {
      // otherwise dying returns you to the Overworld (the Nether is a one-way
      // trip on death, like Minecraft)
      if (this.world.dimension !== 'overworld') {
        this.world.switchDimension('overworld');
        this.hud.setNetherTint(false);
      }
      let spawn = this.spawnPoint ?? this.worldSpawn();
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
          spawn = this.worldSpawn();
          ensureAround(spawn);
          this.hud.toast('You have no home bed, or it was obstructed');
        }
      }
      // built over, dug out or flooded since: stand on whatever is there now
      if (!this.spawnPoint) spawn = { ...spawn, y: this.footing(spawn.x, spawn.y, spawn.z) + 0.01 };
      this.player.respawn({ ...spawn });
    }
    effects.play('column', this.player.pos.x, this.player.pos.y, this.player.pos.z, { delay: 0.35, size: 0.9, alpha: 0.45 });
    this.hud.hideDeath();
    this.state = 'playing';
    this.input.requestLock();
  }

  /** Through the portal at once, without the transition (test harnesses). */
  private teleportPlayerDimension(): void {
    if (this.state === 'container') this.dismissContainer(true);
    this.capture(() => this.nether.travel());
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
      this.meshes.tilesChanged();
      // held item + hotbar use cached canvases; force a rebuild
      const held = this.player.heldId();
      const mob = this.player.heldMob();
      this.entities.refreshItemModels();
      this.renderer.setHeldItem(-2 as number);
      this.renderer.setHeldItem(held, mob);
      this.onInventoryChange();
      this.hud.toast(m('Resource pack applied ({n} textures)', { n }));
    } else {
      this.hud.toast('No matching textures found in that folder');
    }
  }

  private onInventoryChange(): void {
    this.entities.pets.openOrbs(this.player.inventory); // (caught in an older world)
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
        this.hud.showItemName(itemHint(heldId, touchUI(), heldMob, this.player.inventory.getSelected()?.ench), heldId);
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

  private buildSave(includeActiveCatchers = false, allLands = false): SaveState {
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
    const outside = this.rifts?.outside(), rifts = this.rifts?.serialize(), lands = this.rifts?.landsToSave(allLands), echo = this.echoes?.save(), book = this.almanac.save();

    return {
      version: SAVE_VERSION,
      seed: this.world.seed, genV: this.world.generator.genV,
      gameMode: this.player.mode,
      player: { ...this.player.serialize(), ...(outside ? { x: outside.x, y: outside.y, z: outside.z, yaw: outside.yaw, pitch: outside.pitch } : {}) },
      inventory: this.player.inventory.serialize(),
      ...(pendingItems.length ? { pendingItems } : {}),
      dimension: outside?.dim ?? this.world.dimension,
      
      world: mapToRecord(ow.savedChunks),
      blockEntities: serializeBEs(ow.blockEntities),
      doors: serializeDoors(ow.doorStates),
      torches: mapToRecord(ow.torchFacings),
      beds: mapToRecord(this.world.facingsToSave('overworld')),
      water: this.world.savedLevels('overworld', 'water'),
      lava: this.world.savedLevels('overworld', 'lava'),
      fluidV: 2,
      redstonePower: mapToRecord(ow.redstonePower),
      redstoneStates: mapToRecord(ow.redstoneStates),
      pistonFacings: mapToRecord(ow.pistonFacings),
      
      worldNether: mapToRecord(ne.savedChunks),
      blockEntitiesNether: serializeBEs(ne.blockEntities),
      doorsNether: serializeDoors(ne.doorStates),
      torchesNether: mapToRecord(ne.torchFacings),
      bedsNether: mapToRecord(ne.bedFacings),
      waterNether: this.world.savedLevels('nether', 'water'),
      lavaNether: this.world.savedLevels('nether', 'lava'),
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
      campfires: this.campfires.serialize().filter((e) => !e.k.startsWith(RIFT)),
      nether: this.nether.serialize(),
      ...(rifts ? { rifts: { ...rifts, able: this.abilities?.save() } } : {}), ...(lands ? { lands } : {}),
      ...(echo ? { echo } : {}),
      seen: this.seenSave(),
      ...(book ? { book } : {}),
      ...(this.spawnPoint ? { spawn: { ...this.spawnPoint } } : {}),
      ...(this.home ? { home: { ...this.home } } : {}),
      lastPlayed: Date.now(),
    };
  }

  /** Save without quitting (pause-menu Save button + autosave). */
  async saveGame(includeActiveCatchers = false, card = true): Promise<boolean> {
    if (this.saveOff) return true;
    // a save already in flight was built from older state (say an autosave
    // just before Save & Quit): let it land, then write the current state
    while (this.saving) await this.saving;
    if (this.net) {
      // multiplayer: the world lives on the server; send our player's part
      return this.saveNet(includeActiveCatchers);
    }
    const run = (async (): Promise<boolean> => {
      if (card && this.state !== 'loading') this.recordWorldCard();
      try {
        // Ground drops are part of the world snapshot. A still-flying catcher
        // additionally needs the pending-item handoff because its animation is
        // intentionally not resumed after loading.
        const state = this.buildSave(true);
        this.app.saved(await this.app.db.save(this.slot, state));
        this.rifts?.landsSaved(state.lands);
        this.saveErr = null;
        return true;
      } catch (err) {
        console.error('Save failed', err);
        this.saveErr = err;
        return false;
      }
    })();
    this.saving = run;
    try { return await run; } finally { if (this.saving === run) this.saving = null; }
  }

  /** A shared world: our things go to the server, and what changed in a home goes with them, or neither. */
  private saveNet(includeActiveCatchers = false): boolean {
    const net = this.net!, save = this.buildPlayerSave(includeActiveCatchers), lands = this.homes && this.rifts?.landsToSave();
    if (!lands || this.homesFull) return net.saveNow(save);
    let ok = true;
    for (const id in lands) ok = this.homes!.put(id, lands[id], save) && ok;
    net.flush();
    return ok;
  }
  /** (a home the server won't take: then at least the bag is kept) */
  private homesFull = false;

  /** The page is being hidden or closed (a phone may never bring it back):
   *  write the world in one go, without waiting for a save in flight. */
  saveOnHide(sure = false): void {
    if (this.disposed || this.saveOff || this.state === 'loading') return;
    if (!sure && performance.now() - this.hiddenAt < 1500) return; // hidden, then closed: once is enough
    this.hiddenAt = performance.now();
    if (this.net) { void this.saveGame(); return; }
    const state = this.buildSave(true);
    this.app.db.save(this.slot, state, { quick: true }).then(() => this.rifts?.landsSaved(state.lands)).catch((err) => { console.error('Save failed', err); this.saveErr = err; });
  }

  /** The world as it is now, for an export when it can't be stored. */
  snapshot(): { slot: string; state: SaveState } { return { slot: this.slot, state: this.buildSave(true, true) }; }

  /** Another tab opens this world: save, close it here and go to the menu.
   *  `late`: that tab didn't wait, so what we have is out of date. */
  async handOver(late: boolean): Promise<void> {
    if (this.disposed) return;
    if (late) this.saveOff = true;
    else if (!(await this.saveGame(true)) || this.disposed) return;
    this.quit();
    this.app.takenElsewhere(this.slot);
  }

  /** Leave without saving. */
  quit(): void {
    if (this.disposed) return;
    this.dispose();
    void this.app.showMenu();
  }

  private async saveAndQuit(): Promise<void> {
    if (this.state === 'container') {
      this.dismissContainer(false);
      this.state = 'paused';
    }
    if (this.net && !this.net.open) {
      // the line is down: leaving now would lose what happened since
      this.hud.hideLoading();
      this.hud.showConfirm(t('Leave while disconnected?'), () => { this.dispose(); void this.app.showMenu(); },
        { title: t('Reconnecting…'), yes: t('Leave Anyway'), no: t('Stay##here'), detail: t('What you did since the connection dropped is not on the server yet and would be lost.') });
      this.hud.hidePause();
      if (this.state === 'paused') this.hud.showPause(this.pauseHandlers(), this.player.mode, this.world.viewDist);
      return;
    }
    const ok = await this.saveGame(true);
    // A multiplayer disconnect can dispose the game while the save promise is
    // yielding; its close handler already returned to the title screen.
    if (this.disposed) return;
    if (!ok) {
      this.hud.hideLoading();
      if (this.net) this.hud.toast('Save failed: the connection is gone. Still in game.');
      else this.app.saveFailed(this, this.saveErr, () => void this.saveAndQuit());
      // The pause menu disables its quit button while saving. Reopen it so the
      // player can retry after a failed IndexedDB write.
      if (this.state === 'paused') {
        this.hud.hidePause();
        this.hud.showPause(this.pauseHandlers(), this.player.mode, this.world.viewDist);
      }
      return;
    }
    if (this.net) {
      this.net.flush();
      this.entities.discardActiveCatchers();
      await new Promise((r) => setTimeout(r, 150)); // let the save frame leave
      if (this.disposed) return;
    }
    await new Promise((r) => setTimeout(r, 200)); // ("Saving world" is all the way up)
    this.dispose();
    void this.app.showMenu();
  }

  /** The Speed Test needs the device to itself: put this world away, and come
   *  back to it afterwards. */
  private async saveAndTest(): Promise<void> {
    if (!(await this.saveGame(true))) { if (!this.disposed) this.app.saveFailed(this, this.saveErr, () => void this.saveAndTest()); return; }
    if (this.disposed) return;
    await this.app.veil.cover(0.12);
    this.dispose();
    void this.app.speedTest(this.slot);
  }

  // --- per-frame ---------------------------------------------------------------------

  private loop = (now: number): void => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    this.frameAt = now;
    const bench = this.bench;
    if (bench?.resting) { this.pacer.reset(now); bench.idle(now); return; }
    const real = this.pacer.begin(now), pace = this.abilities?.flow(real) ?? 1, dt = this.net ? real : real * pace; // (slower while you choose an ability; a shared world waits for nobody)
    bench?.pose(dt);
    this.elapsed += dt;
    if (this.waiters.length) {
      const clock = performance.now();
      this.waiters = this.waiters.filter((w) => {
        if (!w.cond() && clock < w.until) return true;
        w.done();
        return false;
      });
    }

    // show the touch overlay only while actually playing in touch mode
    if (this.touch) {
      const tv = this.state === 'playing' && this.input.touchActive && !this.map.open && !this.almanac.open;
      if (tv !== this.touchVisible) { this.touchVisible = tv; this.touch.setVisible(tv); }
      if (tv) this.touchFrame();
    }

    const paused = (this.state === 'paused' || this.map.open || this.almanac.open) && !this.net; // a shared world keeps running
    if (paused) { this.player.rest(); if (this.map.open) this.travel.idle(dt); }
    if (!paused) {
      const prevDay = this.dayTime;
      let day = dt / DAY_LENGTH;
      if (this.dayPull) { // a little faster or slower, never backwards
        const p = Math.max(-day * 0.4, Math.min(day * 0.4, this.dayPull));
        this.dayPull -= p;
        day += p;
      }
      this.dayTime = (this.dayTime + day) % 1;
      if (this.dayTime < prevDay) this.worldDays++;

      if (this.state === 'sleeping') this.updateSleep(dt);
      // (between two places the body waits for the ground to be there)
      if (this.abilities?.open) this.abilities.point(...this.input.consumeMouse()); else this.abilities?.feel(...this.input.peekMouse()); // (the hand is at the wheel)
      if (this.jumping) this.input.consumeMouse();
      else { this.abilities?.before(); this.friendly?.before(); this.capture(() => this.player.update(dt)); }
      this.friendly?.update(dt, !this.jumping);
      this.abilities?.update(dt, !this.jumping); this.course?.update(dt);
      this.trial?.update(dt);
      if (location.hash.includes('bowtest')) this.player.bowCharge = 0.9;
      const devBow = (window as unknown as { __bowCharge?: number }).__bowCharge;
      if (devBow !== undefined) this.player.bowCharge = devBow; // dev: harnesses hold a bow draw
      // mounting hint when the player climbs onto a horse
      if (this.player.isRiding() !== this.wasRiding) {
        this.wasRiding = this.player.isRiding();
        if (this.wasRiding) this.hud.toast(this.player.riding?.pet ? this.entities.pets.rideHint(this.player.riding) : touchUI() ? 'Mounted — push the stick to ride; the sneak button gets you off' : m('Mounted — {keys} to ride, {jump} to jump, {sneak} to dismount', { keys: (['forward', 'left', 'back', 'right'] as const).map((a) => keyLabel(bindingFor(a))).join(''), jump: keyMsg(bindingFor('jump')), sneak: keyMsg(bindingFor('sneak')) }));
      }
      // chunks come in on the time the frame has left; behind the veil they
      // have the frame to themselves
      this.world.lookX = -Math.sin(this.player.yaw); this.world.lookZ = -Math.cos(this.player.yaw);
      const at = bench ? bench.centre : this.player.pos;
      this.world.update(at.x, at.z, this.jumping ? 14 : this.pacer.spare(5));
      this.world.updateDoorSwings(dt);
      this.processMeshing(this.jumping ? 14 : this.pacer.spare(6));
      if (this.remotes) this.entities.setRemotePlayers(this.remotes.list());
      this.capture(() => this.entities.update(dt, this.elapsed, this.renderer.camera.quaternion));
      waterFX.update(dt, this.world, this.renderer.camera.position, this.renderer.daylight, this.entities.entities);
      this.capture(() => this.throwables.update(dt));
      this.rifts?.update(dt);
      this.echoes?.update(dt);
      this.gates.update(dt, this.elapsed);
      this.almanac.update(dt);
      this.travel.update(dt);
      if (!this.jumping) this.map.seen.tick(dt, this.player.pos.x, this.player.pos.z);
      const rift = this.rifts?.run?.id;
      if (rift && rift in SHEETS && !this.jumping) this.walked.tick(dt, rift as GateId, this.player.pos.x, this.player.pos.y, this.player.pos.z, this.player.up);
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

      if (!bench && !this.trying) this.autosaveT += dt;
      // edited chunks are packed a little each frame before the save is due
      if (this.autosaveT >= AUTOSAVE_SECONDS - 6 && !this.net) this.world.stashSome(this.pacer.spare(1.2));
      if (this.autosaveT >= AUTOSAVE_SECONDS && !this.jumping) {
        this.autosaveT = 0;
        this.cardWanted = !this.net && !this.softSave;
        const quiet = this.softSave; this.softSave = false;
        void this.saveGame(false, false).then((ok) => {
          if (this.net || ok === this.autosaveOk || (ok && quiet)) return; // said when it starts to work or stops working
          this.autosaveOk = ok;
          this.hud.toast(ok ? 'Autosaved' : m('Could not save. {why}', { why: this.app.whyNot(this.saveErr) }));
        });
      }
    }

    const cam = this.renderer.camera;
    if (!paused) this.gfx.camera(dt); // the hand, the dust of a landing, the lean
    const baseFov = this.hud.settings.fov;
    let targetFov = this.player.sprinting ? baseFov + 10.5 : baseFov;
    targetFov += this.nether.fovOffset();
    targetFov -= 12 * Math.min(1, this.player.bowCharge / 0.9); // bow-draw zoom
    if (!reducedMotion()) {
      if (this.player.underwaterEye()) targetFov *= 0.93; // water draws things nearer
      this.fovKick = damp(this.fovKick, 0, 7, dt);
      if (this.fovKick > 0.2) targetFov += this.fovKick;
    }
    // spyglass: a hard 10x-ish zoom with the hand tucked away
    const scoping = this.player.scoping && this.state === 'playing';
    if (scoping) targetFov = 9;
    if (scoping !== this.wasScoping) {
      this.wasScoping = scoping;
      this.renderer.setHeldVisible(!scoping);
      if (scoping) { this.audio.play('click'); this.adv.unlock('spyglass'); }
    }
    const p0 = this.player;
    const bed = this.sleepBed;
    this.rig.update(dt, {
      x: p0.pos.x, y: p0.pos.y + p0.eyeHeight() + (this.rifts?.eyeShift() ?? 0) + (this.abilities?.shift ?? 0), z: p0.pos.z, yaw: p0.yaw, pitch: p0.pitch + (this.abilities?.nod ?? 0), up: p0.up,
      walk: p0.onGround && !p0.flying ? Math.hypot(p0.vel.x, p0.vel.z) : 0,
      bob: this.hud.settings.bob && !p0.isRiding(),
      shake: p0.shakeT / p0.shakeDur, shakeSize: p0.shakeMag,
      roll: (this.rifts?.roll() ?? 0) + (this.abilities?.roll ?? 0) + (reducedMotion() ? 0 : this.nether.cameraRoll() + this.gfx.feel.roll * p0.up), // portal nausea, a lean into sideways steps
      fov: this.rifts?.fov(targetFov) ?? targetFov, fovRate: this.rifts?.fov(targetFov) ? 60 : scoping || this.fovKick > 0.2 ? 18 : 10,
      // lying on the pillow: the view sits above the bed looking down its length
      bed: bed ? { x: bed.cx, y: bed.y + 1.45, z: bed.cz, yaw: bed.yaw, pitch: -0.38 } : this.rifts?.pose() ?? null,
    }, p0.view);
    p0.view = noEvents();
    if (!bed && this.introT < INTRO_TIME) this.applyIntroSweep(cam);
    this.updateReach(dt);

    this.renderer.updateEnvironment(
      this.dayTime, cam.position.x, cam.position.z, this.elapsed,
      this.weather.darkening() * this.weather.intensity,
      this.weather.flashAmount(),
      this.world.dimension !== 'overworld',
    );
    this.rifts?.look(this.renderer);
    // biome haze, particles, portal sheets + swirl + hum, compass (the old
    // flat portal fade and red tint are superseded by NetherController)
    this.nether.update(dt, this.elapsed, this.state === 'playing' || this.state === 'container' || this.state === 'paused', paused);
    this.renderer.setBowCharge(Math.min(1, this.player.bowCharge / 0.9));
    this.renderer.setEating(this.player.eating);
    this.renderer.setBlocking(this.player.blocking && this.state === 'playing');
    this.renderer.updateChunkFades(dt);
    this.gfx.update(dt, this.elapsed, this.dayTime, paused);
    // video settings + the auto render scale (fed while actually in game)
    this.renderer.setRenderScale(this.hud.settings.scale);
    this.renderer.setFancy(this.hud.settings.fancy);
    if (!paused && this.state !== 'loading' && !this.jumping && !this.pacer.returned) this.renderer.adaptResolution(this.pacer.raw, this.pacer.target);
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
      this.player.effects.has('wither'), { extra: this.player.absorb, venom: this.player.effects.has('poison'), mould: this.player.effects.has('hunger') });
    this.status.update({
      visible: this.state === 'playing' || this.state === 'container' || this.state === 'paused',
      survival: this.player.mode === 'survival',
      armor: this.player.inventory.armorPoints(),
      effects: this.player.effectList(),
      attackCharge: this.player.attackCharge(),
      scoping,
      onFire: this.player.fireT > 0 && this.player.mode === 'survival',
    });
    this.hud.updatePets(this.entities.petStatus(), this.entities.pets.unseen);
    this.flag.frame(this.renderer.camera, this.player.pos, this.world.dimension, this.state === 'playing' && !this.map.open);
    if (this.state !== 'loading' && !this.jumping) {
      const p = this.player, on = p.riding;
      this.way.frame(dt, { ...p.pos, aloft: p.flying || p.gliding, boat: on?.kind === 'boat' }, this.flag.at, this.world.dimension, this.state === 'playing' && !this.map.open);
    }
    this.petPage.frame(dt);
    this.almanac.frame();
    this.album.frame(dt);
    // (in a fight only a crumb of each frame; in a menu there is time)
    this.foresee(dt);
    this.pictures.frame(this.state !== 'playing' ? 10 : this.catchCard.waiting ? 4 : 2);
    this.catchCard.frame(dt, this.state === 'playing' && !this.map.open);
    const inGame = this.state === 'playing' || this.state === 'container' || this.state === 'paused';
    this.xpBar.update(inGame && this.player.mode === 'survival', this.player.xpLevel, this.player.xpProgress);
    // Night Vision lifts the darkness floor (and brightens caves)
    const nv = this.player.effects.get('night_vision');
    this.renderer.minAmbient = nv ? (nv.t < 10 ? 0.45 * (0.5 + 0.5 * Math.sin(nv.t * 6)) : 0.45) : 0;
    const goal = this.flag.at?.dim === this.world.dimension ? this.flag.at : null;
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
          gates: this.gateMarks(), way: goal && held === I.MAP ? this.way.line(p) : [],
        },
        (wx, wz) => {
          const c = this.world.getChunk(Math.floor(wx / 16), Math.floor(wz / 16));
          if (!c || !c.ready) return null;
          const h = c.heightmap[(wz & 15) * 16 + (wx & 15)];
          return { id: this.world.getBlock(wx, h - 1, wz), h };
        });
    }
    if (this.state === 'container' && this.container?.kind === 'furnace') this.hud.updateFurnace();
    const compass = this.player.inventory.count(I.COMPASS) > 0 || this.player.mode === 'creative';
    // (a flag brings the small map with it, compass or not)
    const showMinimap = compass || !!goal;
    this.hud.setMinimapVisible(showMinimap);
    this.hud.setMapFar(goal ? Math.round(Math.hypot(goal.x - this.player.pos.x, goal.z - this.player.pos.z)) : -1);
    // minimap redraw (throttled; block sampling is relatively expensive)
    this.minimapT -= dt;
    if (showMinimap && this.minimapT <= 0) {
      this.minimapT = 0.055;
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
        this.gateMarks(), goal ? this.way.line(p) : [], goal ? `${goal.x},${goal.z},${this.way.version}` : '',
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
        x: p.x, y: p.y, z: p.z, yaw: this.player.yaw, compass,
        clock: this.player.inventory.count(I.CLOCK) > 0 || this.player.mode === 'creative',
      });
    }
    if (this.hud.isDebugVisible()) this.updateDebug();
    if (this.state === 'playing') this.worldT += dt;
    this.hintT -= dt;
    if (this.hintT <= 0) { this.updateHints(0.4 - this.hintT); this.hintT = 0.4; }

    if (this.map.open && this.state !== 'playing' && this.state !== 'paused') this.map.close(); // (died, or asked to open something)
    this.map.update(dt);
    // multiplayer + chat
    this.remotes?.update(dt, this.world.dimension);
    this.netGame?.update(dt);
    this.chat.update(dt);
    if (this.chat.playersShown && (!this.input.held('players') || this.state !== 'playing')) this.chat.hidePlayers();

    const eye = this.renderer.camera.position;
    const inLava = this.world.getBlock(Math.floor(eye.x), Math.floor(eye.y), Math.floor(eye.z)) === B.LAVA;
    this.renderer.lavaSight = this.entities.pets.whale.skim.under && this.player.riding ? 24 : 3;
    bench?.before();
    if (!this.map.open) this.renderer.render(this.player.underwaterEye() ? 'water' : inLava ? 'lava' : 'air'); // (the map covers it all)
    bench?.after();
    if (this.cardWanted) {
      this.cardWanted = false;
      this.recordStats();
      void this.recordWorldCardLater(); // (the canvas can only be read in this very task)
    }
    this.pacer.end();
    if (bench) bench.frame(this.pacer); else this.settleIn();
  };

  /** Quiet moments: prepare what will be needed, and let the picture settings
   *  find the level this device holds. */
  private settleIn(): void {
    if (this.state !== 'playing' || this.jumping || document.hidden) return;
    const quiet = this.world.streaming === 0 && this.meshes.inFlight.size < 2 && this.reach === this.world.viewDist;
    const spare = this.pacer.refresh - this.pacer.lastBusy;
    if (this.toBake.length && spare > 8 && this.elapsed > this.bakeAt) { this.bakeAt = this.elapsed + 0.3; this.bakeAhead(1); } else if (this.bakedFor !== this.world.dimension) this.bakeAhead(0);
    if (!quiet || this.introT < INTRO_TIME || navigator.webdriver) return;
    if (this.quality.tick(this.pacer.raw, this.pacer.target, this.pacer.busy, this.renderer.renderScale(), this.renderer.scaleSpent)) {
      this.world.viewDist = this.hud.settings.view;
    }
  }
  private bakeAt = 0;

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
    this.entities.brain.web.hour = this.dayTime;
    this.entities.tick(isNight);
    this.tickFire(0.05);

    // phantom spawns: 3+ nights without sleep, at night, survival mode
    if (isNight && this.player.mode === 'survival' && this.nightsAwake >= 3 && !this.rifts?.inside) {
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
        st.tick(this.echoes?.trophies.near('fire', x + 0.5, y + 0.5, z + 0.5) ? 0.1 : 0.05); // (the longcase clock)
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
          const below = this.world.getBlock(x, y - this.world.side(y), z);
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

    this.world.unhurried(() => this.randomTicks());
    if (!this.net || this.rifts?.home) this.growIndoors();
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
        // land nobody has touched stays as it was made: grass creeping over every
        // bare patch and ice over every pond meant remeshing (and saving) it all
        if (!chunk || !chunk.ready || !chunk.modified) continue;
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
      if (!c?.ready || !c.modified || c.heightmap[(z & 15) * 16 + (x & 15)] <= y) continue; // the open sky is randomTicks' job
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

  /** The start of a world: the camera coming down, the turn-your-phone card, the
   *  touch guide. Hints and place names wait until they are over. */
  private showingOff(): boolean {
    return this.introT < INTRO_TIME || !!this.touch?.asking || !!this.tutorial?.active;
  }

  /** Feed the first-hour hints (Hints.ts) what they look at. */
  private updateHints(dt: number): void {
    const p = this.player, inv = p.inventory;
    let logs = 0, planks = 0, table = 0, stone = 0, torch = 0, furnace = 0, pick = false, food = false, ore = false, bed = false, catcher = false;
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
        if (isOrb(s.id)) catcher = true;
      }
      if (this.adv.isUnlocked('iron_age')) furnace++;
    }
    const br = p.breaking, bid = br ? this.world.getBlock(br.x, br.y, br.z) : 0;
    // (a hint that can't wait may stand beside a place name; the others take turns)
    const now = !!p.bobber && p.bobber.biteT > 0 || p.air < 12;
    this.hints.update(dt, this.hud.settings.hints && !this.trying, this.showingOff() || (this.hud.titleUp || !!this.nether.land?.guide.now) && !now, {
      playing: this.state === 'playing' && !this.rifts?.inside, survival: p.mode === 'survival', nether: this.world.dimension === 'nether',
      t: this.worldT, dayTime: this.dayTime, day: Math.floor(this.worldDays) + 1,
      logs, planks, table, pick, stone, torch, food, ore, furnace, bed: bed || !!this.spawnPoint,
      hunger: p.hunger, hp: p.hp,
      wrongTool: p.mode === 'survival' && bid && def(bid).tool === 'pickaxe' && !canHarvest(bid, p.heldId()) ? def(bid).label : '',
      riding: p.riding ? (p.riding.kind === 'horse' && p.riding.tamed ? '' : p.riding.kind as string) : '',
      bobber: !!p.bobber && !p.bobber.dead && p.bobber.inWaterT > 0, bite: !!p.bobber && !p.bobber.dead && p.bobber.biteT > 0,
      swimmingLow: p.air < 12 && p.underwaterEye() && p.mode === 'survival',
      veteran: this.veteran, tableNear: false, died: this.diedNow, gliderWorn: inv.armor.some((a) => a?.id === I.GLIDER),
      pets: this.entities.petStatus().length > 0, catcher, caught: this.entities.pets.list.length > 0,
      ctrl: performance.now() - keyLock.missed < 5000,
      foe: p.mode === 'survival' && this.entities.foeNear(p.pos, 8), flag: this.flag.at?.dim === this.world.dimension,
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
    if (id === B.WEEPING_VINES || id === B.TWISTING_VINES || id === B.VINES) return this.growVine(x, y, z, id);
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

  /** Bone meal on a vine: its free end (the top of a twisting one, the bottom
   *  of every other) grows 1-4 cells into open air. Returns true if it grew. */
  private growVine(x: number, y: number, z: number, id: number): boolean {
    const dir = id === B.TWISTING_VINES ? 1 : -1;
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
    this.fovKick = 16;
    this.rig.cut();
    this.audio.play('whoosh');
    this.audio.play('emerge');
    effects.play('burst', p.pos.x, p.pos.y + 0.9, p.pos.z, { color: 0x3fd0b4, size: 0.7, alpha: 0.75 });
    effects.play('shock', p.pos.x, p.pos.y, p.pos.z, { size: 0.9, color: 0x3fd0b4 });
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

  /** Chunks into meshes: one frame's share (see MeshPipeline). */
  private processMeshing(budgetMs: number): void {
    this.meshes.update(this.player.pos.x, this.player.pos.z, budgetMs);
  }
  /** chunk keys being meshed off-thread (test harnesses wait on this) */
  get meshInFlight(): ReadonlySet<string> { return this.meshes.inFlight; }

  private updateDebug(): void {
    const p = this.player.pos;
    const yawDeg = ((this.player.yaw * 180 / Math.PI) % 360 + 360) % 360;
    const dirs = [m('North (-Z)'), m('West (-X)'), m('South (+Z)'), m('East (+X)')];
    const c = this.entities.counts(), cull = this.renderer.culler;
    const biome = this.world.generator.biomeLabel(Math.floor(p.x), Math.floor(p.z));
    this.hud.updateDebug([
      `${GAME} (${t('{fps} fps, script {ms} ms', { fps: (1000 / this.pacer.frame).toFixed(0), ms: this.pacer.busy.toFixed(1) })})`,
      `XYZ: ${p.x.toFixed(3)} / ${p.y.toFixed(3)} / ${p.z.toFixed(3)}`,
      t('Chunk: {x} {z}  in {bx} {bz}', { x: Math.floor(p.x / 16), z: Math.floor(p.z / 16), bx: Math.floor(p.x) & 15, bz: Math.floor(p.z) & 15 }),
      t('Facing: {way} (yaw {yaw})', { way: dirs[Math.round(yawDeg / 90) % 4], yaw: yawDeg.toFixed(1) }),
      t('Biome: {biome}  Day: {n}%', { biome: m(placeName(biome)), n: (this.dayTime * 100).toFixed(0) }),
      t('Chunks: {n} loaded, {d} dirty', { n: this.world.countLoaded(), d: this.world.dirtySet.size }),
      t('Mesh: {ms} ms/chunk ({n}/frame)  Sections: {a}/{b}  Gen: {gen} ms/chunk',
        { ms: this.meshes.ms.toFixed(2), n: this.meshes.perFrame, a: cull.shown, b: cull.total, gen: this.world.genMs.toFixed(1) }),
      t('Entities: {mobs} mobs, {drops} drops, {n} fx', { mobs: c.mobs, drops: c.drops, n: c.other }),
      `${t('Mode: {mode}', { mode: m(this.player.mode === 'creative' ? 'Creative' : 'Survival') })}${this.player.flying ? ` ${t('(flying)')}` : ''}${this.player.onGround ? ` ${t('on ground')}` : ''}`,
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
      if (id === B.BEDROCK || id === B.OBSIDIAN || id === B.PORTAL || id === B.FURNACE || id === B.FURNACE_LIT || id === B.CHEST || id === B.CHEST_LOOT || id === B.BARREL || isTrophy(id)) {
        pushable = false;
        break;
      }
      line.push([bx, by, bz, id]);
      count++;
    }

    if (!pushable || count >= 12) return;

    // whoever stands where a block is about to be goes ahead of it
    const pushPos = (px: number, py: number, pz: number): void => {
      this.shove(this.player.pos, this.player.box.w, this.player.box.h, px, py, pz, dx, dy, dz);
      for (const mob of this.entities.entities) {
        if (this.entities.isMob(mob)) this.shove(mob.pos, mob.box.w, mob.box.h, px, py, pz, dx, dy, dz);
      }
    };

    for (let i = line.length - 1; i >= 0; i--) {
      const [bx, by, bz, id] = line[i];
      pushPos(bx + dx, by + dy, bz + dz);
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

  /** Move a body out of the cell (px,py,pz), along (dx,dy,dz) and no further. */
  private shove(pos: { x: number; y: number; z: number }, w: number, h: number, px: number, py: number, pz: number, dx: number, dy: number, dz: number): void {
    const hw = w / 2, gap = 0.002;
    if (pos.x + hw <= px || pos.x - hw >= px + 1 || pos.y + h <= py || pos.y >= py + 1 || pos.z + hw <= pz || pos.z - hw >= pz + 1) return;
    if (dx) pos.x = dx > 0 ? px + 1 + hw + gap : px - hw - gap;
    else if (dy) pos.y = dy > 0 ? py + 1 + gap : py - h - gap;
    else pos.z = dz > 0 ? pz + 1 + hw + gap : pz - hw - gap;
    if (pos === this.player.pos) this.player.view.glide = true;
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
        if (pullId !== B.AIR && def(pullId).solid && !DOOR_LOWERS.has(pullId) && !DOOR_UPPERS.has(pullId) && pullId !== B.BED && pullId !== B.BED_HEAD && pullId !== B.BEDROCK && pullId !== B.OBSIDIAN && pullId !== B.PORTAL && pullId !== B.FURNACE && pullId !== B.FURNACE_LIT && pullId !== B.CHEST && pullId !== B.CHEST_LOOT && pullId !== B.BARREL && !isTrophy(pullId)) {
          this.shove(this.player.pos, this.player.box.w, this.player.box.h, headX, headY, headZ, -dx, -dy, -dz);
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
    this.trial?.dispose();
    cancelAnimationFrame(this.raf);
    this.net?.close();
    this.netGame?.dispose();
    this.remotes?.clear();
    this.chat.dispose();
    this.meshes.dispose();
    this.world.dispose(); // stop the terrain-generation workers
    this.input.exitLock();
    this.input.dispose();
    this.tutorial?.dispose();
    this.touch?.dispose();
    this.hud.speaking = () => false;
    this.unsubInputMode?.();
    this.audio.setRain('off');
    this.entities.clear();
    this.xpOrbs.clear();
    this.throwables.clear();
    this.nether.dispose();
    this.course?.dispose(); this.abilities?.dispose();
    this.friendly?.dispose();
    this.echoes?.dispose();
    this.rifts?.dispose();
    this.gates.dispose();
    this.map.dispose();
    this.almanac.dispose();
    this.album.close();
    this.pictures.dispose();
    this.flag.dispose();
    this.petPage.dispose();
    this.catchCard.dispose();
    this.entities.pets.owl.dispose();
    this.xpBar.dispose();
    this.mapOverlay.dispose();
    this.weather.dispose();
    this.status.dispose();
    this.hints.dispose();
    this.hud.hideGameUI();
    if (!this.hud.savingUp) this.hud.hideLoading(); // ("Saving world" stays until the title is up)
    this.gfx.dispose();
    this.renderer.dispose();
  }
}
