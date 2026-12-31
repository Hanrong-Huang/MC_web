// All DOM UI: title screen (parallax backdrop, block logo, world cards), loading
// screen, pause + options menus, crosshair, hotbar, hearts/hunger/armor/air,
// F3 debug overlay, death screen, toasts, tooltips, and the container screens
// (player 2x2 crafting, 3x3 crafting table, furnace, chest, trades, creative)
// with full cursor-stack slot interactions and a side-panel recipe book.

import { setClass, setStyle } from './frameDom';
import type { JoinTo } from '../net/NetClient';
import { Atlas } from '../engine/Textures';
import { Inventory, Slot, matchRecipe, FurnaceState, ChestState, SMELT_TIME, allRecipes, RecipeView, furnaceSlotFor, ingredientOptions } from '../engine/Inventory';
import { def, CREATIVE_ITEMS, I, B, spriteNameFor, mobLabel, enchantLabel, DOOR_ITEMS } from '../engine/Blocks';
import { HEART_ORB, isOrb, RIFT_SHARD } from '../engine/pets/items';
import { SaveSummary, SlotData } from '../engine/Persistence';
import { AudioEngine, SfxName, MobVoice } from '../engine/Audio';
import type { GameMode } from '../engine/Player';
import { touchUI, onInputMode, followPointer, buzz, canFullscreen, enterFullscreen, exitFullscreen, isFullscreen } from './TouchControls';
import { canLockKeys } from '../engine/KeyLock';
import { getControls, onControlsChange } from '../engine/ControlsSettings';
import { Action, bindingFor, keyMsg, keySettings, normalizeCode } from '../engine/Keybinds';
import {
  scaled, countCanvas, heartIcon, shankIcon, armorIcon, bubbleIcon,
  GUI_ICONS, drawPlayerFigure, Fill,
} from './Pixel';
import { el, key, relabel, closeKey, tip, txt } from './dom';
import { getLang, locale, m, msg, onLang, put, putAttr, setLang, t, type Lang, type Msg } from '../i18n';
import { SFX_CAPTIONS, mobCaption } from './captions';
import { mapButton } from './MapButton';
import { flagPicture } from './MapFlag';
import { drawWay } from './WayGuide';
import { drawGates } from '../rifts/gate/signs';
import type { GateMark } from '../rifts/gate/Gates';
import type { GateId } from '../rifts/places';
import { icon } from './icons';
import { hudStack } from './hudStack';
import { fitBottom, getTouchLayout, onTouchLayout, readScreen } from './touchMath';
import { installTheme } from './theme';
import { GAME_FILE } from '../brand';
import { TitleScreen } from './TitleScreen';
import { OptionsScreen, OptionsHost } from './Options';
import { openLayoutEditor } from './LayoutEditor';
import { forgetTutorial } from './TouchTutorial';
import { LoadingScreen, LoadSampler } from './LoadingScreen';

export type ContainerKind = 'inventory' | 'table' | 'furnace' | 'chest' | 'creative' | 'trade';

export interface TradeOffer {
  give: number; giveCount: number;
  get: number; getCount: number;
  uses: number; max: number;
}

export interface ContainerView {
  kind: ContainerKind;
  craftW: number;          // 2 or 3 (0 if none)
  craftGrid: Slot[];
  furnace: FurnaceState | null;
  chest: ChestState | null;
  /** villager trade offers (kind === 'trade') */
  trades: TradeOffer[];
  /** instead of "Chest" */
  title?: Msg | string;
}

export interface MenuHandlers {
  onPlay: (slot: string, fresh: { seed: number; mode: GameMode } | null) => void;
  /** join a multiplayer world (`password` = the world's own); rejects with what to say */
  onJoin: (to: JoinTo, password?: string) => Promise<void>;
  /** why the last multiplayer game ended */
  notice?: string | Msg;
  onDelete: (slot: string) => void;
  onPack: (files: File[]) => void;
  /** download a saved world as a portable .json file */
  onExport: (slot: string) => void;
  /** all worlds in one file */
  onExportAll: () => void;
  /** go back to a world's backup copy */
  onRestore: (slot: string) => void;
  /** the title screen was built: its box for notices (updates, reminders) */
  onNotes: (box: HTMLElement) => void;
  /** measure how fast this device draws */
  onSpeedTest: () => void;
  /** import a previously exported world file */
  onImport: (file: File) => void;
}

export interface PauseHandlers {
  onResume: () => void;
  onSave: () => Promise<boolean>;
  onSaveQuit: () => void;
  onToggleMode: () => void;
  onViewDist: (n: number) => void;
  onToggleMusic: () => void;
  onToggleSound: () => void;
  musicOn: () => boolean;
  soundOn: () => boolean;
  onPack: (files: File[]) => void;
  onMouseSens: (mult: number) => void;
  onTouchLook: (mult: number) => void;
  mouseSens: () => number;
  touchLook: () => number;
  onAdvancements: () => void;
  onScreenshot: () => void;
  onHideHud: () => void;
  /** show the touch guide again */
  onTutorial: () => void;
  /** measure how fast this device draws (not in multiplayer) */
  onSpeedTest?: () => void;
  /** only while in a rift; `riftHome` false: out of another go, back to the home */
  onLeaveRift?: () => void;
  riftHome?: boolean;
  /** only on the way through a rift: on from the last camp */
  onLastCamp?: () => void;
}

/** Client-side display preferences (persisted in localStorage). */
export interface UiSettings {
  /** base field of view in degrees (sprinting adds ~10) */
  fov: number;
  /** 0 = auto, 1 = small, 2 = normal, 3 = large */
  gui: number;
  /** camera bob while walking */
  bob: boolean;
  /** small FPS readout in the corner */
  fps: boolean;
  /** recipe book panel open next to crafting grids */
  book: boolean;
  /** captions for sounds, bottom-right (accessibility) */
  subs: boolean;
  /** render resolution: 0 = auto, else a fixed fraction (1, 0.75, 0.5) */
  scale: number;
  /** Graphics: Fancy (water caustics/reflections, underwater light, heat haze) or Fast */
  fancy: boolean;
  /** shadow quality: 0 off, 1 low, 2 high */
  shadows: 0 | 1 | 2;
  /** bloom and colour grading */
  post: boolean;
  /** relief and shine on blocks */
  materials: boolean;
  /** how many particles: 0 few, 1 some, 2 all */
  particles: 0 | 1 | 2;
  /** render distance in chunks */
  view: number;
  /** the map in the corner, with a mouse: 0 small, 1 normal, 2 large */
  map: 0 | 1 | 2;
  /** time, day and biome in the corner */
  info: boolean;
  /** coordinates beside the world info */
  coords: boolean;
  /** a title when entering a new biome */
  biomes: boolean;
  /** notes listing what was picked up */
  pickups: boolean;
  /** short tips at the moment they help (Hints.ts) */
  hints: boolean;
}

/** Phones and tablets start with the lighter picture settings. */
function coarsePointer(): boolean {
  try { return matchMedia('(pointer: coarse)').matches; } catch { return false; }
}

const UI_KEY = 'voxelcraft.ui';
const UI_DEFAULTS: UiSettings = {
  fov: 70, gui: 0, bob: true, fps: false, book: true, subs: false, scale: 0, fancy: true,
  ...(coarsePointer() ? { shadows: 0, post: false, materials: false, particles: 1 } as const : { shadows: 2, post: true, materials: true, particles: 2 } as const),
  view: 8, map: 1, info: true, coords: false, biomes: true, pickups: true, hints: true,
};
const SCALE_STEPS = [0, 1, 0.75, 0.5];

/** Has this browser kept settings from an earlier visit? */
export function hasUiSettings(): boolean {
  try { return localStorage.getItem(UI_KEY) !== null; } catch { return true; }
}

function loadUiSettings(): UiSettings {
  try {
    const raw = localStorage.getItem(UI_KEY);
    if (raw) {
      const p = JSON.parse(raw) as Partial<UiSettings>;
      const bool = (k: 'post' | 'materials' | 'info' | 'coords' | 'biomes' | 'pickups' | 'hints'): boolean => (typeof p[k] === 'boolean' ? p[k]! : UI_DEFAULTS[k]);
      const level = (k: 'shadows' | 'particles' | 'map'): 0 | 1 | 2 => (p[k] === 0 || p[k] === 1 || p[k] === 2 ? p[k]! : UI_DEFAULTS[k]);
      return {
        fov: typeof p.fov === 'number' ? Math.max(50, Math.min(110, p.fov)) : UI_DEFAULTS.fov,
        gui: typeof p.gui === 'number' ? Math.max(0, Math.min(3, p.gui | 0)) : UI_DEFAULTS.gui,
        bob: typeof p.bob === 'boolean' ? p.bob : UI_DEFAULTS.bob,
        fps: typeof p.fps === 'boolean' ? p.fps : UI_DEFAULTS.fps,
        book: typeof p.book === 'boolean' ? p.book : UI_DEFAULTS.book,
        subs: typeof p.subs === 'boolean' ? p.subs : UI_DEFAULTS.subs,
        scale: SCALE_STEPS.includes(p.scale as number) ? p.scale as number : UI_DEFAULTS.scale,
        fancy: typeof p.fancy === 'boolean' ? p.fancy : UI_DEFAULTS.fancy,
        shadows: level('shadows'), post: bool('post'), materials: bool('materials'), particles: level('particles'),
        view: typeof p.view === 'number' && p.view >= 6 && p.view <= 12 ? Math.round(p.view / 2) * 2 : UI_DEFAULTS.view,
        map: level('map'), info: bool('info'), coords: bool('coords'), biomes: bool('biomes'), pickups: bool('pickups'), hints: bool('hints'),
      };
    }
  } catch { /* private mode / corrupt value: fall back to defaults */ }
  return { ...UI_DEFAULTS };
}

/** The first things anyone makes, in the order they are needed. */
const BASICS = new Map(['oak_planks', 'cherry_planks', 'maple_planks', 'bamboo_planks', 'crafting_table', 'stick', 'wooden_pickaxe', 'wooden_axe', 'wooden_sword', 'stone_pickaxe', 'stone_axe', 'stone_sword', 'torch', 'furnace', 'chest', 'oak_door', 'bed', 'bread', 'bucket', 'iron_pickaxe', 'shield', 'bow', 'arrow', 'oak_boat', 'rift_orb', 'map']
  .map((n, i) => [n, i]));
const READY = m('Ready');
/** Does an item's name hold what was typed, in the language shown or in English? */
const named = (d: { label: string }, q: string): boolean => d.label.toLowerCase().includes(q) || t(d.label).toLowerCase().includes(q);
/** "Sharpness III": the name is translated, the numeral stays. */
const enchantText = (k: string, level: number): string => enchantLabel(k, level).replace(/^(.*?)( [IVX\d]+)?$/, (_a, name: string, num = '') => t(name) + num);
type RecipeFilter = 'all' | 'ready' | 'tools' | 'blocks' | 'food' | 'utility';
type CreativeTab = 'all' | 'blocks' | 'tools' | 'food' | 'utility';

/** Title-card extras per world (thumbnail, play time, where you are), kept in
 *  localStorage beside the IndexedDB save so the save format stays untouched. */
export interface WorldMeta { thumb?: string; playSec?: number; dim?: string; day?: number }
const META_KEY = 'voxelcraft.worldmeta';

function readWorldMetas(): Record<string, WorldMeta> {
  try { return JSON.parse(localStorage.getItem(META_KEY) ?? '{}') as Record<string, WorldMeta>; } catch { return {}; }
}

/** Merge fields into a world's card metadata (best effort; storage may be full). */
export function recordWorldMeta(slot: string, meta: WorldMeta): void {
  const all = readWorldMetas();
  all[slot] = { ...all[slot], ...meta };
  try { localStorage.setItem(META_KEY, JSON.stringify(all)); } catch {
    // quota: drop thumbnails of other worlds and retry once
    for (const k of Object.keys(all)) if (k !== slot) delete all[k].thumb;
    try { localStorage.setItem(META_KEY, JSON.stringify(all)); } catch { /* give up quietly */ }
  }
}

export function readWorldMeta(slot: string): WorldMeta {
  return readWorldMetas()[slot] ?? {};
}

function forgetWorldMeta(slot: string): void {
  const all = readWorldMetas();
  delete all[slot];
  try { localStorage.setItem(META_KEY, JSON.stringify(all)); } catch { /* ignore */ }
}

/** Hovered player slot, for 1-9 hotbar swaps and Q drops. */
interface HoverSlot { arr: Slot[]; i: number }

/** One pointer working on the slots: a press, a stack being carried to another
 *  slot, or a held stack being spread over several. */
interface SlotGesture {
  id: number; touch: boolean; button: number; x0: number; y0: number;
  el: HTMLElement;
  act: (button: number, shift: boolean) => void;
  item: Slot; hover?: HoverSlot; result: boolean; hadCursor: boolean; shift: boolean;
  mode: 'press' | 'carry' | 'spread' | 'done';
  timer: ReturnType<typeof setTimeout> | null;
  visited: HoverSlot[];
}

/** What the HUD's corner chip and biome titles need, a few times a second. */
export interface WorldInfo {
  biome: string; dayTime: number; day: number; nether: boolean;
  x: number; y: number; z: number; yaw: number; clock: boolean; compass: boolean;
}

export class HUD {
  private root: HTMLElement;
  private atlas: Atlas;
  private audio: AudioEngine;

  readonly settings: UiSettings = loadUiSettings();
  /** the living picture hangs near: dyeing uses up no dye (src/trophies) */
  freeDye: () => boolean = () => false;
  /** in a multiplayer world (pause menu says Disconnect) */
  multiplayer = false;

  private menu: HTMLElement;
  private title: TitleScreen;
  private titleOpts: { el: HTMLElement; screen: OptionsScreen } | null = null;
  private hud: HTMLElement;
  private bottomEl: HTMLElement;
  private hotbarEl: HTMLElement;
  private armorEl: HTMLElement;
  private heartsEl: HTMLElement;
  private hungerEl: HTMLElement;
  private airEl!: HTMLElement;
  private itemNameEl!: HTMLElement;
  private itemNameTimer: ReturnType<typeof setTimeout> | null = null;
  private statsEl: HTMLElement;
  private debugEl: HTMLElement;
  private fpsEl: HTMLElement;
  private minimapEl: HTMLElement;
  onMap: () => void = () => {};
  /** the pet page was asked for (the bag, the pause menu) */
  onPets: () => void = () => {};
  private minimapCanvas: HTMLCanvasElement;
  private minimapKey: HTMLElement;
  private infoEl: HTMLElement;
  private infoIcon: HTMLElement;
  private infoTop: HTMLElement;
  private infoBiome: HTMLElement;
  private infoPos: HTMLElement;
  private biomeTitleEl: HTMLElement;
  private pickupsEl: HTMLElement;
  private crossRingEl!: HTMLElement;
  private pauseEl: HTMLElement;
  private deathEl: HTMLElement;
  private containerEl: HTMLElement;
  private loadingEl: HTMLElement;
  private loader: LoadingScreen | null = null;
  private loadFadeTimer: ReturnType<typeof setTimeout> | null = null;
  private toastEl: HTMLElement;
  private cursorEl: HTMLElement;
  private tooltipEl!: HTMLElement;
  private vignette: HTMLElement;
  private healGlowEl!: HTMLElement;
  /** always-on soft corner shading while playing (vanilla's vignette) */
  private shadeEl!: HTMLElement;
  private flashEl!: HTMLElement;
  private controlsEl: HTMLElement | null = null;
  private hudHidden = false;
  private lowhpEl!: HTMLElement;
  private crosshairEl!: HTMLElement;
  private hitmarkerEl!: HTMLElement;
  private dmgNums: HTMLElement[] = [];
  private sleepEl!: HTMLElement;
  private sleepPromptEl!: HTMLElement;
  private petsEl!: HTMLElement;
  /** last rendered pet roster signature (skips per-frame DOM rebuilds) */
  private petSig = '';
  private portalEl!: HTMLElement;
  private netherTintEl!: HTMLElement;
  private lowHealthEl!: HTMLElement;
  private packInput: HTMLInputElement;
  private worldInput: HTMLInputElement;

  cursor: Slot = null;
  private view: ContainerView | null = null;
  private inv: Inventory | null = null;
  private viewMode: GameMode = 'survival';
  private furnaceSnapshot = '';
  private lastHearts = '';
  private lastHp = -1;
  private hurtUntil = 0;
  private lastHotbarSel = -1;
  /** the slot selected before this one (the touch "last item" button) */
  previousSlot = 0;
  /** what the hotbar slots showed last, to bump the ones that grew */
  private hotbarSeen: string[] = [];
  /** item totals at the last refresh, for the pickup notes (null = start afresh) */
  private pickBase: Map<number, number> | null = null;
  private pickRows = new Map<number, { el: HTMLElement; n: number; timer: ReturnType<typeof setTimeout> }>();
  private lastHunger = -1;
  /** the white selection frame that slides along the hotbar */
  private hotbarSelEl: HTMLElement = el('div', 'hotbar-sel');
  /** touch: the hotbar slot a finger is resting on (hold = drop), or -1 */
  private hotbarHold = -1;
  /** the held slot has dropped one and is counting down to the whole stack */
  private hotbarHoldAll = false;
  private hotbarHoldRaf = 0;
  private healUntil = 0;
  private hoverSlot: HoverSlot | null = null;
  private gesture: SlotGesture | null = null;
  private readonly slotActions = new WeakMap<HTMLElement, (button: number, shift: boolean) => void>();
  private readonly slotRefs = new WeakMap<HTMLElement, HoverSlot>();
  /** phone layout: what the detail strip is showing */
  private detail: { item?: SlotData; recipe?: RecipeView } = {};
  private searchOpen = false;
  /** last touch tap on a slot, for double-tap quick-move */
  private lastSlotTap: { arr: Slot[]; i: number; t: number; picked: boolean } | null = null;
  private recipeFilter: RecipeFilter = 'all';
  private recipeSearchQuery = '';
  private recipeSearchFocused = false;
  private creativeFilter: CreativeTab = 'all';
  private creativeSearchQuery = '';
  private creativeSearchFocused = false;
  private confirmEl: HTMLElement;
  private confirmKey: ((e: KeyboardEvent) => void) | null = null;
  private pauseBuilt = false;
  private pauseQuit: HTMLButtonElement | null = null;
  private pauseH: PauseHandlers | null = null;
  private pauseMode: GameMode = 'survival';
  private pauseMainEl: HTMLElement | null = null;
  private pauseInfoEl: HTMLElement | null = null;
  private options: OptionsScreen | null = null;
  private pauseSyncers: Array<() => void> = [];
  private toastTimer: ReturnType<typeof setTimeout> | null = null;
  private subsEl: HTMLElement;
  /** hudStack's stacks: shown with the game, like the HUD itself */
  private stacks: HTMLElement;
  private subRows = new Map<string, { el: HTMLElement; t: number }>();
  private fpsFrames = 0;
  private fpsT0 = 0;
  private deathTimer: ReturnType<typeof setTimeout> | null = null;
  private packHandler: (files: File[]) => void = () => {};
  private importHandler: (file: File) => void = () => {};
  /** main sets this: leftover items that can't return to the inventory drop here */
  onDropLeftover: (id: number, count: number, dur?: number, mob?: string, ench?: Record<string, number>) => void = () => {};
  /** fired when the player takes a crafting result */
  onCraft: (id: number) => void = () => {};
  /** fired when the player completes a villager trade */
  onTrade: () => void = () => {};
  /** fired after an open chest/furnace's item slots may have changed */
  onContainerChange: () => void = () => {};
  /** rewards released when a player actually removes furnace output */
  onFurnaceReward: (xp: number, iron: boolean) => void = () => {};
  /** fired whenever the advancement overlay closes */
  onCloseAdvancements: () => void = () => {};

  constructor(root: HTMLElement, atlas: Atlas, audio: AudioEngine) {
    this.root = root;
    this.atlas = atlas;
    this.audio = audio;
    installTheme();

    this.menu = el('div', 'hidden', root);
    this.menu.id = 'menu';
    this.title = new TitleScreen(this.menu, {
      atlas, audio, metas: readWorldMetas, forgetMeta: forgetWorldMeta,
      confirm: (what, yes, o) => this.showConfirm(what, yes, o),
      pickPack: (h) => { this.packHandler = h.onPack; this.packInput.click(); },
      pickWorld: (h) => { this.importHandler = h.onImport; this.worldInput.click(); },
      openOptions: () => this.openTitleOptions(),
      openControls: () => this.toggleControls(),
      setLang: (l) => this.changeLang(l),
    });

    this.hud = el('div', 'hidden', root);
    this.hud.id = 'hud';
    const cross = el('div', '', this.hud); cross.id = 'crosshair';
    this.crosshairEl = cross;
    this.crossRingEl = el('div', '', this.hud); this.crossRingEl.id = 'cross-ring';
    const hm = el('div', '', this.hud); hm.id = 'hitmarker';
    this.hitmarkerEl = hm;
    // bottom-centre cluster (item name, stat rows, hotbar) scales as one unit
    this.bottomEl = el('div', '', this.hud); this.bottomEl.id = 'hud-bottom';
    this.itemNameEl = el('div', '', this.bottomEl); this.itemNameEl.id = 'item-name';
    this.statsEl = el('div', '', this.bottomEl); this.statsEl.id = 'stats';
    this.armorEl = el('div', 'stat-row', this.statsEl); this.armorEl.id = 'armor-bar';
    this.airEl = el('div', 'stat-row', this.statsEl); this.airEl.id = 'air';
    this.heartsEl = el('div', 'stat-row', this.statsEl); this.heartsEl.id = 'hearts';
    this.hungerEl = el('div', 'stat-row', this.statsEl); this.hungerEl.id = 'hunger';
    const hotbarWrap = el('div', '', this.bottomEl); hotbarWrap.id = 'hotbar-wrap';
    this.hotbarEl = el('div', '', hotbarWrap); this.hotbarEl.id = 'hotbar';
    this.wireHotbar();
    // touch: the bag at the end of the hotbar opens the inventory
    const more = el('button', 'hotbar-more', hotbarWrap);
    more.type = 'button';
    tip(more, 'Inventory');
    more.appendChild(icon('bag'));
    more.addEventListener('pointerdown', (e) => { e.preventDefault(); buzz(); this.onHotbarMore(); });
    this.debugEl = el('div', 'hidden', this.hud); this.debugEl.id = 'debug';
    this.fpsEl = el('div', 'hidden', hudStack(this.root, 'side')); this.fpsEl.id = 'fps';
    const side = hudStack(root, 'side'), mid = hudStack(root, 'mid');
    this.stacks = side.parentElement!;
    this.stacks.classList.add('hidden');
    this.subsEl = el('div', '', mid); this.subsEl.id = 'subtitles';
    this.subsEl.setAttribute('aria-live', 'polite');

    // minimap: small canvas top-right showing nearby terrain + facing arrow
    this.minimapEl = el('div', 'minimap', this.hud);
    this.minimapCanvas = el('canvas') as HTMLCanvasElement;
    this.minimapEl.appendChild(this.minimapCanvas);
    this.minimapFar = el('b', 'hidden', this.minimapEl);
    this.minimapKey = el('kbd', 'hidden', this.minimapEl);
    // on a phone the little map opens the big one; so does a button where it would be
    this.minimapEl.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); });
    this.minimapEl.addEventListener('click', () => this.onMap());
    mapButton(this.hud, () => this.onMap());
    // the chip beside it: time of day, day count, biome (and coordinates)
    this.infoEl = el('div', 'world-info hidden', this.hud);
    this.infoIcon = el('div', 'wi-icon', this.infoEl);
    const wi = el('div', 'wi-text', this.infoEl);
    this.infoTop = el('div', 'wi-top', wi);
    this.infoBiome = el('div', 'wi-biome', wi);
    this.infoPos = el('div', 'wi-pos', wi);
    this.biomeTitleEl = el('div', '', mid); this.biomeTitleEl.id = 'biome-title';
    this.pickupsEl = el('div', '', side); this.pickupsEl.id = 'pickups';
    this.pickupsEl.setAttribute('aria-live', 'polite');

    this.lowhpEl = el('div', '', root); this.lowhpEl.id = 'lowhp';
    this.vignette = el('div', '', root); this.vignette.id = 'vignette';
    this.healGlowEl = el('div', '', root); this.healGlowEl.id = 'heal-glow';
    this.shadeEl = el('div', 'hidden', root); this.shadeEl.id = 'screen-shade';
    this.flashEl = el('div', '', root); this.flashEl.id = 'shot-flash';
    this.sleepEl = el('div', '', root); this.sleepEl.id = 'sleep-fade';
    this.sleepPromptEl = el('div', 'hidden', root); this.sleepPromptEl.id = 'sleep-prompt';
    this.petsEl = el('div', 'hidden', side); this.petsEl.id = 'pet-strip';
    this.portalEl = el('div', '', root); this.portalEl.id = 'portal-fade';
    this.netherTintEl = el('div', '', root); this.netherTintEl.id = 'nether-tint';
    this.lowHealthEl = el('div', '', root); this.lowHealthEl.id = 'low-health';
    this.pauseEl = el('div', 'overlay hidden', root); this.pauseEl.id = 'pause-overlay';
    this.deathEl = el('div', 'overlay hidden', root); this.deathEl.id = 'death-overlay';
    this.containerEl = el('div', 'overlay hidden', root); this.containerEl.id = 'container-screen';
    // vanilla: a held stack let go of outside the panels is thrown — a left
    // click / tap throws all of it, a right click one (a finger's only way to
    // drop from a menu; Q over a slot needs a keyboard)
    this.containerEl.addEventListener('pointerdown', (e) => {
      const t = e.target as HTMLElement;
      if (!this.view || !this.cursor || (t !== this.containerEl && !t.classList.contains('ctr-wrap'))) return;
      e.preventDefault();
      const c = this.cursor;
      const n = e.button === 2 ? 1 : c.count;
      this.onDropLeftover(c.id, n, c.dur, c.mob, c.ench);
      c.count -= n;
      if (c.count <= 0) this.cursor = null;
      // A leased container snapshot may currently own this cursor stack via
      // pendingItems. Commit its removal together with the unchanged container
      // before an abrupt disconnect can restore a second copy.
      if (this.view.kind === 'chest' || this.view.kind === 'furnace') this.onContainerChange();
      this.audio.play('whoosh');
      this.renderContainer(this.viewMode);
      this.renderCursor();
    });
    this.loadingEl = el('div', 'overlay hidden', root); this.loadingEl.id = 'loading';
    this.toastEl = el('div', '', root); this.toastEl.id = 'toast';
    this.toastEl.setAttribute('role', 'status');
    this.toastEl.setAttribute('aria-live', 'polite');
    this.cursorEl = el('div', 'hidden', root); this.cursorEl.id = 'cursor-item';
    this.tooltipEl = el('div', 'hidden', root); this.tooltipEl.id = 'item-tooltip';

    this.confirmEl = el('div', 'overlay hidden', root);
    this.confirmEl.id = 'confirm-overlay';

    this.minimapEl.classList.add('hidden');

    this.packInput = el('input') as HTMLInputElement;
    this.packInput.type = 'file';
    this.packInput.multiple = true;
    this.packInput.setAttribute('webkitdirectory', '');
    this.packInput.style.display = 'none';
    root.appendChild(this.packInput);
    this.packInput.addEventListener('change', () => {
      const files = this.packInput.files ? [...this.packInput.files] : [];
      if (files.length) this.packHandler(files);
      this.packInput.value = '';
    });

    this.worldInput = el('input') as HTMLInputElement;
    this.worldInput.type = 'file';
    this.worldInput.accept = 'application/json,.json,.vcworld';
    this.worldInput.style.display = 'none';
    root.appendChild(this.worldInput);
    this.worldInput.addEventListener('change', () => {
      const file = this.worldInput.files?.[0];
      if (file) this.importHandler(file);
      this.worldInput.value = '';
    });

    // the held "cursor" item follows the pointer; under a finger it floats
    // above the fingertip, so on a phone you can see the stack you hold
    const followCursor = (x: number, y: number, touch = false): void => {
      this.cursorEl.style.left = `${x - 18}px`;
      this.cursorEl.style.top = `${y - (touch ? 52 : 18)}px`;
    };
    document.addEventListener('mousemove', (e) => { if (!touchUI()) followCursor(e.clientX, e.clientY); });
    document.addEventListener('pointermove', (e) => {
      if (this.view) followCursor(e.clientX, e.clientY, e.pointerType === 'touch');
      this.slotMove(e);
    });
    document.addEventListener('pointerup', (e) => this.slotUp(e));
    document.addEventListener('pointercancel', (e) => this.slotCancel(e.pointerId));
    window.addEventListener('blur', () => this.slotCancel());
    this.followCursor = followCursor;

    // container hotkeys: 1-9 swaps the hovered slot with that hotbar slot, Q
    // drops one (Ctrl+Q the stack) — both straight out of vanilla
    document.addEventListener('keydown', (e) => this.containerKey(e));

    this.hookSubtitles();

    this.applyGuiScale();
    window.addEventListener('resize', () => {
      this.applyGuiScale();
      this.placeHotbarSel();
      // a phone turned (or its browser bars moved): the slot panels re-flow
      if (this.view && !this.gesture && !(document.activeElement instanceof HTMLInputElement)) { this.renderContainer(this.viewMode); }
    });
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => this.placeStacks()).observe(this.infoEl);
    // the touch layout caps it, wherever its buttons are
    onInputMode(() => this.applyGuiScale()); onControlsChange(() => this.applyGuiScale()); onTouchLayout(() => this.applyGuiScale());
    onLang(() => this.relang());
  }

  /** The language changed: what put() doesn't keep is drawn again. */
  private relang(): void {
    this.infoKey = '';
    if (this.lastInfo) this.updateInfo(this.lastInfo);
    this.syncPauseUi();
    this.hideTooltip();
    if (this.view) this.renderContainer(this.viewMode);
    for (const [id, p] of this.pickRows) this.pickText(id, p);
  }
  private lastInfo: WorldInfo | null = null;

  private followCursor: (x: number, y: number, touch?: boolean) => void = () => {};

  // =========================================================================
  // Settings
  // =========================================================================

  saveSettings(): void {
    try { localStorage.setItem(UI_KEY, JSON.stringify(this.settings)); } catch { /* storage blocked */ }
  }

  private guiScaleValue(): number {
    const v = this.guiWanted();
    // touch: whatever size was picked, never under the thumbs
    return touchUI() ? fitBottom(v, readScreen(), getControls(), getTouchLayout()) : v;
  }
  private guiWanted(): number {
    const g = this.settings.gui;
    if (g === 1) return 0.8;
    if (g === 2) return 1;
    if (g === 3) return 1.25;
    // auto: shrink on short screens (landscape phones), grow on big monitors
    const h = window.innerHeight, w = window.innerWidth;
    let v = 1;
    if (h < 460 || w < 420) v = 0.8;
    else if (h < 640) v = 0.9;
    else if (h > 1150 && w > 1700) v = 1.25;
    // touch: the centred hotbar (9 × 46 px) plus the "…" hanging off its
    // right end must fit a narrow portrait phone
    if (touchUI()) v = Math.min(h < 460 ? Math.max(v, w < 700 ? 0.87 : 0.9) : v, (w / 2 - 8) / 268);
    return v;
  }

  private applyGuiScale(): void {
    document.documentElement.style.setProperty('--gui', String(this.guiScaleValue()));
    this.sizeMinimap();
    this.placeStacks();
  }

  /** Touch: the stacks start under the day card, however many lines it has.
   *  (Called when its size, its place or the screen changes, never by the frame.) */
  private placeStacks(): void {
    if (touchUI()) this.stacks.style.setProperty('--info-low', `${Math.round(this.infoEl.getBoundingClientRect().bottom)}px`);
  }

  // =========================================================================
  // Main menu
  // =========================================================================

  showMenu(saves: SaveSummary[], handlers: MenuHandlers): void {
    this.menuPack = handlers.onPack;
    this.menuTest = handlers.onSpeedTest;
    this.title.show(saves, handlers);
  }
  private menuPack: (files: File[]) => void = () => {};
  private menuTest: () => void = () => {};

  hideMenu(): void {
    this.closeTitleOptions();
    this.title.hide();
  }

  /** The player picked a language. */
  private changeLang(l: Lang): void {
    setLang(l).catch((err) => { console.error('The language did not load', err); this.toast('That language could not be loaded. Check your connection and try again.'); });
  }

  /** Settings, from the title screen. */
  private openTitleOptions(): void {
    if (this.titleOpts) return;
    const ov = el('div', 'overlay', this.root);
    ov.id = 'title-options';
    const screen = new OptionsScreen(ov, this.optionsHost(ov, () => {
      forgetTutorial();
      this.toast('The guide will show in the next world you open');
    }), () => this.closeTitleOptions());
    this.titleOpts = { el: ov, screen };
    ov.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); this.closeTitleOptions(); } });
    ov.addEventListener('pointerdown', (e) => { if (e.target === ov) this.closeTitleOptions(); });
  }
  private closeTitleOptions(): void { this.titleOpts?.screen.close(); this.titleOpts?.el.remove(); this.titleOpts = null; }

  private optionsHost(page: HTMLElement, tutorial: () => void, h?: PauseHandlers): OptionsHost {
    const a = this.audio;
    return {
      settings: this.settings, audio: a,
      save: () => this.saveSettings(),
      guiChanged: () => this.applyGuiScale(),
      onPack: () => { this.packHandler = h ? h.onPack : this.menuPack; this.packInput.click(); },
      ...(h ? { onViewDist: (n: number) => h.onViewDist(n) } : {}),
      musicOn: () => a.musicOn, soundOn: () => a.soundOn,
      onToggleMusic: () => (h ? h.onToggleMusic() : a.setMusic(!a.musicOn)),
      onToggleSound: () => (h ? h.onToggleSound() : a.setSound(!a.soundOn)),
      onSpeedTest: h ? h.onSpeedTest : () => this.menuTest(), inWorld: !!h,
      onControls: () => this.toggleControls(),
      onEditLayout: () => {
        page.classList.add('hidden');
        openLayoutEditor(this.root, a, () => page.classList.remove('hidden'));
      },
      onTutorial: tutorial,
      toast: (x) => this.toast(x),
      setLang: (l) => this.changeLang(l),
    };
  }

  // =========================================================================
  // In-game HUD
  // =========================================================================

  showGameUI(): void {
    this.hud.classList.remove('hidden');
    this.stacks.classList.remove('hidden');
    this.shadeEl.classList.remove('hidden');
    this.pickBase = null;
    this.previousSlot = 0;
    this.biomeSeen.clear(); this.biomeNow = ''; this.biomeNext = ''; this.titleUntil = 0; this.biomeTitleEl.classList.remove('show');
    this.placeHotbarSel(); // layout exists only once the HUD is displayed
  }
  hideGameUI(): void {
    this.hud.classList.add('hidden');
    this.stacks.classList.add('hidden');
    this.shadeEl.classList.add('hidden');
    this.setHudHidden(false);
    this.hideControls();
    this.hidePause();
    for (const r of this.pickRows.values()) { clearTimeout(r.timer); r.el.remove(); }
    this.pickRows.clear();
    this.pauseEl.classList.add('hidden');
    this.deathEl.classList.add('hidden');
    this.containerEl.classList.add('hidden');
    this.cursorEl.classList.add('hidden');
    this.hideTooltip();
    this.hideAdvancements();
  }

  /** F1: hide every HUD element for clean screenshots (vanilla's hide-GUI). */
  setHudHidden(v: boolean): void {
    this.hudHidden = v;
    this.root.classList.toggle('hud-off', v);
    this.hudNote?.remove(); this.hudNote = null;
    if (v) this.noteHidden();
  }
  private hudNote: HTMLElement | null = null;
  /** Everything is out of the picture: say for a moment how to get it back. */
  noteHidden(): void {
    if (!this.hudHidden || touchUI()) return; // (touch keeps its eye button)
    this.hudNote?.remove();
    const n = this.hudNote = el('div', 'hud-note', this.root);
    put(n, m('The HUD is hidden. Press F1 to bring it back.'));
    n.addEventListener('animationend', () => { n.remove(); if (this.hudNote === n) this.hudNote = null; });
  }
  isHudHidden(): boolean { return this.hudHidden; }

  /** F2 feedback: a white camera flash, shutter sound and a toast. */
  screenshotFlash(name: string): void {
    this.flashEl.classList.remove('flash');
    void this.flashEl.offsetWidth;
    this.flashEl.classList.add('flash');
    this.audio.ui('shutter');
    this.toast(m('Saved screenshot as {name}', { name }));
  }

  // --- controls reference ---------------------------------------------------

  isControlsOpen(): boolean { return this.controlsEl !== null; }

  private controlsKey: ((e: KeyboardEvent) => void) | null = null;

  hideControls(): void {
    if (this.controlsKey) { document.removeEventListener('keydown', this.controlsKey, true); this.controlsKey = null; }
    if (!this.controlsEl) return;
    this.controlsEl.remove();
    this.controlsEl = null;
  }

  /** Full keybind reference (desktop) / gesture guide (touch). Esc, H or ✕ close. */
  toggleControls(onClose?: () => void): void {
    if (this.controlsEl) { this.hideControls(); this.audio.ui('close'); return; }
    this.audio.ui('open');
    const ov = el('div', 'overlay', this.root);
    ov.id = 'controls-overlay';
    this.controlsEl = ov;
    const panel = el('div', 'mc-panel controls-panel', ov);
    panel.setAttribute('role', 'dialog');
    putAttr(panel, 'aria-label', 'Controls');
    const head = el('div', 'ctr-header', panel);
    txt('h2', 'panel-title', head, 'Controls');
    const close = closeKey(head, () => done());
    const done = (): void => { this.hideControls(); this.audio.ui('close'); onClose?.(); };
    // Esc / H close it wherever it was opened from (title, pause or in game)
    this.controlsKey = (e: KeyboardEvent): void => {
      if (e.code !== 'Escape' && normalizeCode(e.code) !== bindingFor('controls')) return;
      e.preventDefault(); e.stopPropagation();
      done();
    };
    document.addEventListener('keydown', this.controlsKey, true);
    ov.addEventListener('pointerdown', (e) => { if (e.target === ov) done(); });
    const touch = touchUI();
    const K = (a: Action): Msg => keyMsg(bindingFor(a));
    const c = getControls();
    // [section, [[its keys], what they do]...]
    const groups: [Msg, [Msg[], Msg][]][] = touch ? [
      [m('Moving'), [
        c.touchScheme === 'dpad' ? [[m('D-pad')], m('Walk. Tap forward twice to run')] : [[m('Stick##touch')], m('Walk. Push to the edge to run')],
        ...(c.sprintLock && c.touchScheme === 'joystick' ? [[[m('Lock mark')], m('Push on up to it and let go to keep running')] as [Msg[], Msg]] : []),
        [[m('Jump')], m('Jump, swim up, fly up. Twice: fly (creative)')],
        [[m('Sneak')], m('Crouch on or off. Down while flying, off a mount')],
        [[m('Wings')], m('Fly or land (creative)')]]],
      [m('Looking and acting'), [
        [[m('Drag')], m('Look around')],
        [[m('Tap')], m('Place a block, use an item, open doors, hit a mob')],
        [[m('Hold')], m('Break blocks, keep attacking, eat, draw a bow')],
        ...(c.actionButtons ? [[[m('Sword'), m('Hand')], m('Attack and use at the crosshair')] as [Msg[], Msg]] : []),
        [[m('Mob button')], m('Ride, trade, feed or tame the mob in the middle')],
        [[m('Pick')], c.touchAim === 'tap' ? m('Press it, then tap a block to hold one like it') : m('Hold a block like the one you look at')]]],
      [m('Hotbar and screens'), [
        [[m('Tap'), m('Slide')], m('Choose a hotbar slot')],
        [[m('Hold a slot')], m('Let go when white: throw one. When red: the stack')],
        [[m('Last item')], m('Back to the item you held before')],
        [[m('Bag')], m('Inventory and crafting')],
        [[m('Pause menu')], m('Settings, advancements, screenshot, hide HUD')]]],
      [m('In the inventory'), [
        [[m('Tap')], m('Pick up or put down a stack')],
        [[m('Drag')], m('Carry a stack, or spread the one you hold')],
        [[m('Hold')], m('Take half, or put down one')],
        [[m('Tap twice')], m('Send a stack across')],
        [[m('Hold result')], m('Craft as many as you can')],
        [[m('Tap outside')], m('Throw the stack you hold')]]],
    ] : [
      [m('Movement'), [
        [[m('{w} {a} {s} {d}', { w: K('forward'), a: K('left'), s: K('back'), d: K('right') })], m('Walk')],
        [[K('jump')], m('Jump. Twice to fly (creative)')],
        [[K('sneak')], keySettings().sneakToggle ? m("Sneak (won't fall off edges), dismount. Press again to stand") : m("Sneak (won't fall off edges), dismount")],
        [[...(bindingFor('sprint') ? [K('sprint')] : []), m('{w} {w}', { w: K('forward') })], m('Sprint (press forward twice)')],
        ...(canLockKeys() && !bindingFor('sprint') ? [[[m('Ctrl')], m('Sprint, in fullscreen only')] as [Msg[], Msg]] : []),
        [[K('fly')], m('Fly or land')]]],
      [m('Actions'), [[[m('Left click')], m('Break, attack (hold to go on)')], [[m('Right click')], m('Place, use, eat, open. In a rift: its power')], [[m('Middle click')], m('Pick block')],
        [[K('drop')], m('Drop item (Ctrl+{key}: stack)', { key: K('drop') })], [[m('1 – 9'), m('wheel')], m('Choose hotbar slot')],
        [[K('ability')], m('The ability you learnt. In a rift: your ultimate, once it is full')],
        [[K('chat')], m('Chat')], [[K('players')], m('Player list (hold)')]]],
      [m('Screens'), [[[K('inventory')], m('Inventory and crafting')], [[K('map')], m('Map')], [[K('advancements')], m('Advancements')], [[m('Esc')], m('Pause, close menus')], [[K('controls')], m('This page')], [[K('tip')], m('Hide the tip, or show the last one again')]]],
      [m('Display'), [[[m('F1')], m('Hide the HUD')], [[m('F2')], m('Save a screenshot')], ...(canFullscreen() ? [[[m('F11')], m('Fullscreen')] as [Msg[], Msg]] : []), [[m('F3')], m('Debug info and coordinates')]]],
      [m('In menus'), [[[m('Shift + click')], m('Quick-move a stack')], [[m('Right click')], m('Split a stack, place one')], [[m('Drag')], m('Move a stack, or spread the one you hold')],
        [[m('1 – 9 over slot')], m('Swap with hotbar')], [[m('Q over slot')], m('Drop it')], [[m('Click outside')], m('Throw the held stack (right click: one)')]]],
    ];
    const grid = el('div', 'controls-grid', panel);
    for (const [name, rows] of groups) {
      const g = el('div', 'controls-group', grid);
      txt('div', 'controls-head', g, name);
      for (const [keys, what] of rows) {
        const row = el('div', 'controls-row', g);
        const cell = el('span', 'controls-keys', row);
        for (const k of keys) txt('kbd', '', cell, k);
        txt('span', 'controls-desc', row, what);
      }
    }
    if (!touchUI()) setTimeout(() => close.focus({ preventScroll: true }), 0);
  }

  /** Tapping a hotbar slot selects it (mobile-friendly; harmless on desktop). */
  onHotbarSelect: (i: number) => void = () => {};
  /** Touch: a finger rested on hotbar slot `i`, then lifted: throw one item,
   *  or (held past the red fill) the whole stack — desktop's Q / Ctrl+Q. */
  onHotbarDrop: (i: number, all: boolean) => void = () => {};
  /** Touch: the "…" button after the hotbar (opens the inventory). */
  onHotbarMore: () => void = () => {};
  /** Close button on a container panel (so touch devices can close it). */
  onCloseContainer: () => void = () => {};

  refreshHotbar(inv: Inventory, mode: GameMode): void {
    const selChanged = inv.selected !== this.lastHotbarSel;
    if (selChanged && this.lastHotbarSel >= 0) this.previousSlot = this.lastHotbarSel;
    this.lastHotbarSel = inv.selected;
    if (!this.view) this.notePickups(inv, mode);
    // slots are rebuilt, the selection frame persists so it can glide between them
    for (const c of [...this.hotbarEl.children]) if (c !== this.hotbarSelEl) c.remove();
    for (let i = 0; i < 9; i++) {
      const picked = selChanged && i === inv.selected;
      const s = el('div', `hotbar-slot${i === inv.selected ? ' selected' : ''}${picked ? ' picked' : ''}${i === this.hotbarHold ? (this.hotbarHoldAll ? ' holding holding-all' : ' holding') : ''}`, this.hotbarEl);
      s.dataset.i = String(i);
      const item = inv.slots[i];
      const [wasId, wasN] = (this.hotbarSeen[i] ?? '0:0').split(':').map(Number);
      this.hotbarSeen[i] = item ? `${item.id}:${item.count}` : '0:0';
      if (item && this.pickBase && (item.id !== wasId || item.count > wasN) && !picked) s.classList.add('bump');
      if (item) {
        s.appendChild(this.iconCanvas(item));
        if (item.count > 1 && mode !== 'creative') this.countEl(s, item.count);
      }
    }
    this.hotbarEl.appendChild(this.hotbarSelEl);
    this.placeHotbarSel();
  }

  /** Compare the bags with the last refresh and note what came in. */
  private notePickups(inv: Inventory, mode: GameMode): void {
    const now = new Map<number, number>();
    for (const s of inv.slots) if (s) now.set(s.id, (now.get(s.id) ?? 0) + s.count);
    const was = this.pickBase;
    this.pickBase = now;
    if (!was || mode !== 'survival' || !this.settings.pickups || this.hud.classList.contains('hidden')) return;
    for (const [id, n] of now) {
      const got = n - (was.get(id) ?? 0);
      if (got > 0) this.notePickup(id, got);
    }
  }

  private notePickup(id: number, n: number): void {
    let r = this.pickRows.get(id);
    if (r) {
      clearTimeout(r.timer);
      r.n += n;
      r.el.classList.remove('again'); void r.el.offsetWidth; r.el.classList.add('again');
    } else {
      if (this.pickRows.size >= 4) this.dropPickup(this.pickRows.keys().next().value!);
      const e = el('div', 'pick-row', this.pickupsEl);
      e.appendChild(this.iconCanvas({ id, count: 1 }));
      el('span', 'pick-text', e);
      r = { el: e, n, timer: 0 as unknown as ReturnType<typeof setTimeout> };
      this.pickRows.set(id, r);
    }
    this.pickText(id, r);
    r.timer = setTimeout(() => this.dropPickup(id), 2600);
  }

  private pickText(id: number, r: { el: HTMLElement; n: number }): void {
    r.el.querySelector('.pick-text')!.textContent = `+${r.n} ${t(def(id).label)}`;
  }

  private dropPickup(id: number): void {
    const r = this.pickRows.get(id);
    if (!r) return;
    clearTimeout(r.timer);
    this.pickRows.delete(id);
    r.el.classList.add('gone');
    setTimeout(() => r.el.remove(), 260);
  }

  /** The item the touch "last item" button would bring back. */
  previousItem(inv: Inventory): { key: string; draw: () => HTMLCanvasElement | null } {
    const s = this.previousSlot === inv.selected ? null : inv.slots[this.previousSlot];
    return { key: s ? `${s.id}:${s.mob ?? ''}` : '', draw: () => (s ? this.iconCanvas({ ...s, dur: undefined }) : null) };
  }

  /** Hotbar pointer handling, on the persistent bar (slots are rebuilt on
   *  every inventory change, which would drop a per-slot timer): tap selects;
   *  on touch, sliding along the bar scrolls the selection and resting on a
   *  slot throws on release: the slot fills white (0.55 s: one item, desktop
   *  Q), then red (1.3 s: the whole stack, Ctrl+Q). Judged by the press and
   *  lift event timestamps — a slow phone can hand a lift over late, and a
   *  timer or frame deciding "still held" would then throw the stack anyway.
   *  A touch that slid to another slot, or was cancelled, throws nothing. */
  private wireHotbar(): void {
    const bar = this.hotbarEl;
    let cur = -1;
    let unfollow: (() => void) | null = null;
    const slotAt = (x: number, y: number): number => {
      const hit = document.elementFromPoint(x, y)?.closest('.hotbar-slot') as HTMLElement | null;
      return hit && bar.contains(hit) ? Number(hit.dataset.i) : -1;
    };
    const mark = (i: number, all = false): void => {
      this.hotbarHold = i;
      this.hotbarHoldAll = all;
      for (const c of bar.querySelectorAll('.hotbar-slot')) {
        const on = Number((c as HTMLElement).dataset.i) === i;
        c.classList.toggle('holding', on);
        c.classList.toggle('holding-all', on && all);
      }
    };
    // frames only drive the white → red fill; the throw is decided on release
    let t0 = 0;
    const stop = (): void => {
      if (this.hotbarHoldRaf) { cancelAnimationFrame(this.hotbarHoldRaf); this.hotbarHoldRaf = 0; }
      mark(-1);
    };
    const tick = (): void => {
      this.hotbarHoldRaf = 0;
      const i = this.hotbarHold;
      if (i < 0) return;
      if (performance.now() - t0 >= 550) { mark(i, true); return; }
      this.hotbarHoldRaf = requestAnimationFrame(tick);
    };
    const arm = (i: number, at: number): void => {
      stop();
      mark(i);
      t0 = at;
      this.hotbarHoldRaf = requestAnimationFrame(tick);
    };
    bar.addEventListener('pointerdown', (e) => {
      const i = slotAt(e.clientX, e.clientY);
      if (i < 0) return;
      e.preventDefault();
      if (e.button !== 0) return;
      this.onHotbarSelect(i);
      if (e.pointerType !== 'touch') return;
      buzz(5);
      unfollow?.();
      cur = i;
      // followed on window: iOS Safari may not keep the touch captured here
      unfollow = followPointer(e.pointerId, move, end);
      arm(i, e.timeStamp);
    });
    const move = (e: PointerEvent): void => {
      const i = slotAt(e.clientX, e.clientY);
      // a slide only selects: once the finger has left its first slot this
      // touch never drops (a slow swipe must not throw stacks on the way)
      if (i >= 0 && i !== cur) { cur = i; this.onHotbarSelect(i); buzz(5); stop(); }
    };
    const end = (e: PointerEvent): void => {
      unfollow = null;
      const i = this.hotbarHold; // -1 once the touch slid off its first slot
      stop();
      if (i < 0 || e.type !== 'pointerup') return;
      const held = e.timeStamp - t0;
      if (held >= 550) buzz(14);
      if (held >= 1300) this.onHotbarDrop(i, true);
      else if (held >= 550) this.onHotbarDrop(i, false);
    };
  }

  private placeHotbarSel(): void {
    const slot = this.hotbarEl.children[Math.max(0, this.lastHotbarSel)] as HTMLElement | undefined;
    if (slot && slot !== this.hotbarSelEl) {
      this.hotbarSelEl.style.transform = `translate(${slot.offsetLeft}px, ${slot.offsetTop}px)`;
      this.hotbarSelEl.style.width = `${slot.offsetWidth}px`;
      this.hotbarSelEl.style.height = `${slot.offsetHeight}px`;
    }
  }

  private countEl(parent: HTMLElement, n: number): void {
    const c = el('span', 'slot-count', parent);
    c.setAttribute('aria-label', String(n));
    c.appendChild(countCanvas(n));
  }

  updateStats(hp: number, hunger: number, air: number, mode: GameMode, armor = 0, withered = false): void {
    this.tickFps();
    this.tickSubtitles();
    setClass(this.hud, 'creative', mode === 'creative');
    if (mode === 'creative') {
      setStyle(this.statsEl, 'visibility', 'hidden');
      setClass(this.hungerEl, 'shake', false);
      this.lastHp = this.lastHunger = -1;
      return;
    }
    setStyle(this.statsEl, 'visibility', 'visible');
    setClass(this.hungerEl, 'shake', hunger > 0 && hunger <= 6);
    setClass(this.heartsEl, 'low', hp > 0 && hp <= 4);
    const now = performance.now();
    // damage feedback: red edge flash + hearts blinking white (vanilla's hurt blink)
    if (this.lastHp >= 0 && hp < this.lastHp) {
      this.hurtUntil = now + 900;
      this.vignette.classList.remove('flash');
      void this.vignette.offsetWidth;
      this.vignette.classList.add('flash');
    }
    if (this.lastHp >= 0 && hp > this.lastHp) {
      // healing: hearts swell with a warm glow, a soft golden edge breathes in
      this.healUntil = now + 700;
      this.heartsEl.classList.remove('heal');
      void this.heartsEl.offsetWidth;
      this.heartsEl.classList.add('heal');
      this.healGlowEl.classList.remove('flash');
      void this.healGlowEl.offsetWidth;
      this.healGlowEl.classList.add('flash');
    }
    if (this.lastHp >= 0 && hp < this.lastHp) {
      this.heartsEl.classList.remove('hurt');
      void this.heartsEl.offsetWidth;
      this.heartsEl.classList.add('hurt');
    }
    this.lastHp = hp;
    // eating fills the shanks with a little hop
    if (this.lastHunger >= 0 && hunger > this.lastHunger) {
      this.hungerEl.classList.remove('fed');
      void this.hungerEl.offsetWidth;
      this.hungerEl.classList.add('fed');
    }
    this.lastHunger = hunger;
    const blink = now < this.hurtUntil && Math.floor((this.hurtUntil - now) / 120) % 2 === 0;
    const key = `${hp}|${hunger}|${air}|${armor}|${blink}|${withered}`;
    if (key === this.lastHearts) return;
    this.lastHearts = key;
    this.armorEl.innerHTML = '';
    this.heartsEl.innerHTML = '';
    this.hungerEl.innerHTML = '';
    this.airEl.innerHTML = '';
    const fill = (v: number): Fill => (v >= 2 ? 'full' : v === 1 ? 'half' : 'empty');
    // armor bar (only shown when wearing armor); each icon = 2 defense points
    if (armor > 0) {
      for (let i = 0; i < 10; i++) this.armorEl.appendChild(armorIcon(fill(armor - i * 2)));
    }
    for (let i = 0; i < 10; i++) {
      this.heartsEl.appendChild(heartIcon(fill(hp - i * 2), blink, withered));
      this.hungerEl.appendChild(shankIcon(fill(hunger - i * 2)));
    }
    // air bubbles only while submerged / recovering (popped ones read as empty)
    if (air < 20) {
      const n = Math.ceil(air / 2);
      for (let i = 0; i < 10; i++) this.airEl.appendChild(bubbleIcon(i >= n));
    }
  }

  /** what the readout adds: the share of the screen's resolution drawn, and the game's own time a frame */
  frameInfo: (() => { scale: number; busy: number }) | null = null;

  /** Rolling frames-per-second readout (only when enabled in Options). */
  private tickFps(): void {
    if (!this.settings.fps) {
      if (!this.fpsEl.classList.contains('hidden')) this.fpsEl.classList.add('hidden');
      return;
    }
    const now = performance.now();
    this.fpsFrames++;
    if (now - this.fpsT0 >= 500) {
      const fps = Math.round((this.fpsFrames * 1000) / Math.max(1, now - this.fpsT0));
      const i = this.frameInfo?.();
      this.fpsEl.textContent = t('{n} fps', { n: fps }) + (i ? '\n' + t('sharpness {p}%, script {ms} ms', { p: Math.round(i.scale * 100), ms: i.busy.toFixed(0) }) : '');
      this.fpsEl.classList.toggle('slow', fps < 30);
      this.fpsEl.classList.remove('hidden');
      this.fpsFrames = 0;
      this.fpsT0 = now;
    }
  }

  /** Wrap the audio engine's one-shot entry points so every audible effect can
   *  raise a caption (vanilla's Show Subtitles). The sound itself is untouched. */
  private hookSubtitles(): void {
    const a = this.audio;
    const play = a.play.bind(a);
    a.play = (name: SfxName, vol = 1): void => {
      play(name, vol);
      const cap = SFX_CAPTIONS[name];
      if (cap && this.settings.subs && a.soundOn) this.subtitle(cap, 0);
    };
    const mob = a.mobSound.bind(a);
    a.mobSound = (kind: string, vol: number, variant: MobVoice = 'idle', pan = 0): void => {
      mob(kind, vol, variant, pan);
      if (!this.settings.subs || !a.soundOn || vol <= 0.05) return;
      this.subtitle(mobCaption(kind, variant), pan);
    };
  }

  /** Add or refresh a caption row; pan < 0 = left of you, > 0 = right. */
  private subtitle(what: Msg, pan: number): void {
    const text = msg(what);
    let row = this.subRows.get(text);
    if (!row) {
      if (this.subRows.size >= 6) {
        const oldest = [...this.subRows.entries()].sort((x, y) => x[1].t - y[1].t)[0];
        oldest[1].el.remove(); this.subRows.delete(oldest[0]);
      }
      const e = el('div', 'sub-row', this.subsEl);
      row = { el: e, t: 0 };
      this.subRows.set(text, row);
    }
    row.el.innerHTML = '';
    el('span', 'sub-dir', row.el).textContent = pan < -0.25 ? '<' : '';
    el('span', 'sub-text', row.el).textContent = text;
    el('span', 'sub-dir', row.el).textContent = pan > 0.25 ? '>' : '';
    row.t = performance.now();
    row.el.style.opacity = '1';
  }

  /** Age captions: fade over ~3 s, then drop them. */
  private tickSubtitles(): void {
    if (this.subRows.size === 0) return;
    const now = performance.now();
    for (const [k, r] of this.subRows) {
      const age = (now - r.t) / 1000;
      if (age > 3 || !this.settings.subs) { r.el.remove(); this.subRows.delete(k); continue; }
      r.el.style.opacity = String(age < 1.5 ? 1 : 1 - (age - 1.5) / 1.5 * 0.75);
    }
  }

  /** Vanilla-style rarity colour for an item's name. */
  private itemAccent(id: number): string {
    const d = def(id);
    const n = d.name;
    if (id === I.MOB_CATCHER_FILLED || id === HEART_ORB) return '#ff55ff';     // epic
    if (n.includes('diamond') || n.includes('emerald') || id === I.MOB_CATCHER || id === RIFT_SHARD || id === I.AMETHYST ||
        n.includes('obsidian') || n.includes('beacon')) return '#55ffff';    // rare
    if (n.includes('gold') || id === I.GOLDEN_CARROT || n.includes('glowstone') ||
        n.includes('quartz')) return '#ffff55';                              // uncommon
    return '#ffffff';
  }

  /** Item-name popup shown above the hotbar when the selection changes.
   *  What the item does goes in `tip`, or after " - " in the label. */
  showItemName(label: string | Msg, id?: number, tip?: string | Msg): void {
    const all = msg(label);
    const cut = tip === undefined ? all.indexOf(' - ') : -1;
    let more = tip !== undefined ? msg(tip) : cut > 0 ? all.slice(cut + 3) : '';
    if (touchUI()) {
      more = more.replace(/hold right-click/g, 'hold').replace(/right-click/g, 'tap')
        .replace(/按住(鼠标)?右键/g, '按住').replace(/(鼠标)?右键(点击|单击)?/g, '点击');
    }
    this.itemNameEl.textContent = '';
    el('span', 'in-name', this.itemNameEl, cut > 0 ? all.slice(0, cut) : all).style.color = id !== undefined ? this.itemAccent(id) : '#fff';
    if (more) el('span', 'in-tip', this.itemNameEl, more);
    this.itemNameEl.classList.remove('show');
    void this.itemNameEl.offsetWidth;
    this.itemNameEl.classList.add('show');
    if (this.itemNameTimer) clearTimeout(this.itemNameTimer);
    this.itemNameTimer = setTimeout(() => this.itemNameEl.classList.remove('show'), more ? 3200 : 1800);
  }

  /** Sleep blackout, driven frame-by-frame from the game loop so getting out of
   *  bed early can cancel it mid-fade. 0 = clear, 1 = fully black. */
  setSleepFade(amount: number): void {
    const a = Math.max(0, Math.min(1, amount));
    this.wash(this.sleepEl, a);
    this.sleepEl.classList.toggle('instant', a > 0);
  }

  /** Hidden while lying in bed — nothing to aim at from the pillow. */
  setCrosshairVisible(v: boolean): void {
    this.crosshairEl.style.display = v ? '' : 'none';
  }

  private crossMode = '';
  /** Crosshair emphasis while aiming at a block, a mob, or mining. */
  updateCrosshair(mode: 'idle' | 'target' | 'breaking' | 'mob', breakFrac = 0): void {
    if (mode !== this.crossMode) {
      this.crossMode = mode;
      const cl = this.crosshairEl.classList;
      cl.toggle('on-target', mode !== 'idle');
      cl.toggle('breaking', mode === 'breaking');
      cl.toggle('on-mob', mode === 'mob');
      this.crossRingEl.classList.toggle('on', mode === 'breaking');
    }
    if (mode === 'breaking') this.crossRingEl.style.setProperty('--break', `${Math.round(Math.min(1, breakFrac) * 360)}deg`);
  }

  /** "Sleeping…" banner with a Leave Bed button (vanilla's bed screen). */
  showSleepPrompt(onLeave: () => void): void {
    this.sleepPromptEl.innerHTML = '';
    txt('div', 'sleep-zzz', this.sleepPromptEl, 'Zzz…');
    txt('div', 'sleep-text', this.sleepPromptEl, 'Sleeping through the night');
    const btn = txt('button', 'sleep-leave mc-btn', this.sleepPromptEl, 'Leave Bed');
    btn.onclick = () => onLeave();
    this.sleepPromptEl.classList.remove('hidden');
  }

  hideSleepPrompt(): void {
    this.sleepPromptEl.classList.add('hidden');
    this.sleepPromptEl.innerHTML = '';
  }

  /** Roster strip for captured pets: icon + health pips + stay/fight state. */
  updatePets(pets: { kind: string; hp: number; maxHp: number; sitting: boolean; fighting: boolean; name?: Msg; icon?: string }[], fresh = 0): void {
    if (pets.length === 0 && !fresh) {
      if (!this.petsEl.classList.contains('hidden')) {
        this.petsEl.classList.add('hidden');
        this.petsEl.innerHTML = '';
        this.petSig = '';
      }
      return;
    }
    const sig = pets.map((p) => `${p.icon ?? p.kind}${p.name ? msg(p.name) : ''}:${Math.ceil(p.hp)}/${p.maxHp}:${p.sitting}${p.fighting}`).join('|') + `+${fresh}`;
    if (sig === this.petSig) return;   // nothing changed: skip the DOM churn
    this.petSig = sig;
    this.petsEl.classList.remove('hidden');
    this.petsEl.innerHTML = '';
    if (fresh) { const n = el('div', 'pet-row pet-fresh', this.petsEl); n.appendChild(icon('paw')); put(el('span', '', n), m('New on your pet page: {n}', { n: fresh })); }
    for (const p of pets) {
      const row = el('div', `pet-row${p.fighting ? ' fighting' : ''}`, this.petsEl);
      const face = el('div', 'pet-icon', row);
      const sprite = this.atlas.sprite(p.icon ?? `mob_catcher_filled_${p.kind}`);
      if (!sprite) { // a tame animal, not an orb-kept one: a paw print
        const c = document.createElement('canvas');
        c.width = c.height = 12;
        const ctx = c.getContext('2d')!;
        ctx.fillStyle = '#f2dfc2';
        for (const [x, y, w, h] of [[4, 6, 4, 4], [3, 7, 6, 2], [1, 4, 2, 2], [4, 2, 2, 2], [6, 2, 2, 2], [9, 4, 2, 2]]) ctx.fillRect(x, y, w, h);
        c.style.width = c.style.height = '24px';
        c.style.imageRendering = 'pixelated';
        face.appendChild(c);
      } else {
        const c = document.createElement('canvas');
        c.width = 24; c.height = 24;
        const ctx = c.getContext('2d')!;
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(sprite, 0, 0, 16, 16, 0, 0, 24, 24);
        face.appendChild(c);
      }
      const meta = el('div', 'pet-meta', row);
      const label = el('div', 'pet-name', meta);
      put(label, p.sitting ? '{mob} (staying)' : p.fighting ? '{mob} (fighting)' : '{mob}', { mob: p.name ?? m(mobLabel(p.kind)) });
      const bar = el('div', 'pet-bar', meta);
      const fill = el('div', 'pet-bar-fill', bar);
      const frac = Math.max(0, Math.min(1, p.hp / p.maxHp));
      fill.style.width = `${Math.round(frac * 100)}%`;
      fill.style.background = frac > 0.5 ? '#6fb046' : frac > 0.25 ? '#f5bd4f' : '#e2574a';
    }
  }

  /** A colour over the whole screen. One that can't be seen is hidden as well:
   *  a see-through layer that size still costs a phone 12 MB and a pass. */
  private wash(e: HTMLElement, a: number): void {
    setStyle(e, 'opacity', String(a));
    setStyle(e, 'visibility', a > 0 ? 'visible' : 'hidden');
  }

  setPortalFade(amount: number): void {
    this.wash(this.portalEl, Math.max(0, Math.min(1, amount)));
  }

  setNetherTint(on: boolean): void {
    this.wash(this.netherTintEl, on ? 1 : 0);
  }

  /** hpFrac = health/maxHealth; a red vignette fades in below 30% health and
   *  pulses (heartbeat-style) once it gets critical. */
  setLowHealth(hpFrac: number): void {
    const a = hpFrac > 0.3 || hpFrac <= 0 ? 0 : (0.3 - hpFrac) / 0.3;
    this.wash(this.lowHealthEl, a * 0.85);
    setClass(this.lowHealthEl, 'pulse', hpFrac > 0 && hpFrac <= 0.2);
  }

  setDebugVisible(v: boolean): void { this.debugEl.classList.toggle('hidden', !v); }
  isDebugVisible(): boolean { return !this.debugEl.classList.contains('hidden'); }

  updateDebug(lines: string[]): void {
    this.debugEl.innerHTML = lines.map((l) => `<span>${l}</span>`).join('<br>');
  }

  /** With a mouse the map in the corner grows with the window (touch screens
   *  have fixed sizes, see style.css), and its picture with it: a block a pixel. */
  private sizeMinimap(): void {
    const w = window.innerWidth, h = window.innerHeight, c = this.minimapCanvas, touch = touchUI();
    const part = [0.13, 0.2, 0.3][this.settings.map];
    const size = touch ? 96 : Math.round(Math.max(96, Math.min(h * part, w * part * 0.75, 420)));
    const px = size > 120 ? 192 : 96;
    document.documentElement.style.setProperty('--map', `${size}px`);
    c.style.imageRendering = (size * window.devicePixelRatio) % px < 0.01 || px === 96 ? 'pixelated' : 'auto';
    if (c.width === px) return;
    c.width = c.height = px;
    this.minimapImg = this.minimapBase = null;
    this.minimapRow = 0; this.minimapAt = '';
  }

  /** The key that opens the whole map, shown in the small one's corner (null: none). */
  setMapKey(label: string | null): void {
    this.minimapKey.textContent = label ?? '';
    setClass(this.minimapKey, 'hidden', !label);
  }

  private flagPic: HTMLCanvasElement | null = null;
  /** How far it still is to the flag, in the small map's corner (-1: there is none). */
  setMapFar(n: number): void {
    if (n === this.minimapFarN) return;
    this.minimapFarN = n;
    setClass(this.minimapFar, 'hidden', n < 0);
    if (n >= 0) put(this.minimapFar, '{n} m', { n });
  }

  /** Show the minimap chrome only while carrying a compass (or in creative). */
  setMinimapVisible(visible: boolean): void {
    setClass(this.minimapEl, 'hidden', !visible);
    if (this.root.classList.contains('has-minimap') === visible) return;
    setClass(this.root, 'has-minimap', visible);
    this.placeStacks();
  }

  /** Redraw the minimap: a top-down block sample around the player, a facing
   *  arrow, and compass/clock text readouts. */
  private minimapImg: ImageData | null = null;
  private minimapHeights = new Int16Array(192);
  private minimapRow = 0;
  /** the last whole map, drawn under the arrow */
  private minimapBase: HTMLCanvasElement | null = null;
  /** the block in the middle of it */
  private minimapMid: [number, number] = [0, 0];
  private minimapX = 0;
  private minimapZ = 0;
  /** where, when and how it was last drawn */
  private minimapAt = '';
  private minimapT0 = 0;
  private minimapYaw = NaN;
  private minimapWay = '';
  private minimapFar!: HTMLElement;
  private minimapFarN = -1;
  /** Called about 18 times a second. The map is sampled in quarters (a whole
   *  one is thousands of columns, too much for one frame), and only when there
   *  is news: a step, or a second gone by (land coming in, blocks changed).
   *  (A big one has four times the columns and takes four times the turns.)
   *  Nothing at all is drawn while the player stands and looks ahead. */
  updateMinimap(
    px: number, pz: number, yaw: number,
    /** surface at a column: writes rgb (0..255) + height into `out`; false = not loaded */
    sample: (wx: number, wz: number, out: { r: number; g: number; b: number; h: number }) => boolean,
    gates: readonly GateMark<GateId | 'nether'>[] = [],
    /** the flag, and the way there from where you are */
    way: { x: number; z: number }[] = [], wayKey = '',
  ): void {
    const at = `${Math.floor(px)},${Math.floor(pz)},${getLang()}`, now = performance.now();
    const sampling = this.minimapRow > 0 || at !== this.minimapAt || now - this.minimapT0 > 1000;
    if (!sampling && Math.abs(yaw - this.minimapYaw) < 0.01 && wayKey === this.minimapWay) return;
    this.minimapWay = wayKey;
    if (sampling && this.minimapRow === 0) { this.minimapAt = at; this.minimapT0 = now; }
    this.minimapYaw = yaw;
    const ctx = this.minimapCanvas.getContext('2d')!;
    const W = this.minimapCanvas.width, k = W / 96, SCALE = 2 / k; // 192 blocks across
    const first = !this.minimapImg;
    const img = this.minimapImg ??= ctx.createImageData(W, W);
    const d = img.data;
    const up = this.minimapHeights; // the row above (north), for relief shading
    const s = { r: 0, g: 0, b: 0, h: 0 };
    if (this.minimapRow === 0) {
      this.minimapX = Math.floor(px) - 96; this.minimapZ = Math.floor(pz) - 96;
    }
    const x0 = this.minimapX, z0 = this.minimapZ;
    const rowEnd = !sampling ? 0 : first ? W : this.minimapRow + 2304 / W;
    for (let py = this.minimapRow; py < rowEnd; py++) {
      const wz = z0 + py * SCALE;
      for (let pxx = 0; pxx < W; pxx++) {
        const o = (py * W + pxx) * 4;
        if (!sample(x0 + pxx * SCALE, wz, s)) {
          d[o] = 40; d[o + 1] = 40; d[o + 2] = 44; d[o + 3] = 255; up[pxx] = -1;
          continue;
        }
        // vanilla map relief: lighter where the ground rises from the north
        const prev = py > 0 ? up[pxx] : -1;
        const hill = prev < 0 ? 1 : s.h > prev ? 1.14 : s.h < prev ? 0.82 : 1;
        up[pxx] = s.h;
        d[o] = Math.min(255, s.r * hill); d[o + 1] = Math.min(255, s.g * hill); d[o + 2] = Math.min(255, s.b * hill); d[o + 3] = 255;
      }
    }
    this.minimapRow = rowEnd % W;
    if (sampling && this.minimapRow === 0) {
      const base = this.minimapBase ??= Object.assign(document.createElement('canvas'), { width: W, height: W });
      base.getContext('2d')!.putImageData(img, 0, 0);
      this.minimapMid = [x0 + 96, z0 + 96];
    }
    // (you have walked on since it was drawn: it moves along under the arrow)
    const [mx, mz] = this.minimapMid;
    ctx.fillStyle = '#28282c';
    ctx.fillRect(0, 0, W, W);
    ctx.drawImage(this.minimapBase!, Math.round((mx - Math.floor(px)) / SCALE), Math.round((mz - Math.floor(pz)) / SCALE));
    if (way.length > 1) drawWay(ctx, way.map((q) => ({ x: W / 2 + (q.x - px) / SCALE, y: W / 2 + (q.z - pz) / SCALE })), 5 * k, 0.75 * k, 9 * k);
    drawGates(ctx, gates, W, px, pz, 1 / SCALE, 18);
    if (way.length > 1) {
      // (further off than the map goes: at its rim, on the line to it)
      const f = way[way.length - 1], dx = (f.x - px) / SCALE, dz = (f.z - pz) / SCALE, over = Math.max(1, Math.abs(dx) / (W / 2 - 7 * k), Math.abs(dz) / (W / 2 - 9 * k)), pic = this.flagPic ??= flagPicture(1);
      // (its foot stands on the spot)
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(pic, Math.round(W / 2 + dx / over - 1.5 * k), Math.round(W / 2 + dz / over - (over > 1 ? 5.5 : 10) * k), 9 * k, 11 * k);
      ctx.imageSmoothingEnabled = true;
    }
    // player arrow at center (pointing the look direction)
    const ang = yaw; // player yaw; 0 = -z (north)
    ctx.save();
    ctx.scale(k, k);
    ctx.save();
    ctx.translate(48, 48);
    ctx.rotate(-ang);
    ctx.fillStyle = '#000000';
    ctx.beginPath();
    ctx.moveTo(0, -6); ctx.lineTo(4, 5); ctx.lineTo(-4, 5); ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(0, -5); ctx.lineTo(3, 4); ctx.lineTo(-3, 4); ctx.closePath();
    ctx.fill();
    ctx.restore();
    // north marker
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(43, 1, 10, 10);
    ctx.fillStyle = '#ff5555';
    ctx.font = 'bold 9px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(t('N##north on the map'), 48, 9);
    ctx.restore();
  }

  // --- world info chip + biome titles ------------------------------------------

  private infoKey = '';
  private biomeNow = '';
  private biomeNext = '';
  private biomeSince = 0;
  /** when each biome's title last showed (walking its edge shouldn't repeat it) */
  private biomeSeen = new Map<string, number>();

  /** Is the guide, a hint or another card up? Then a place name waits (one
   *  thing to read at a time). Set by the game. */
  speaking: () => boolean = () => false;
  private titleUntil = 0;
  /** a place name is on the screen (hints wait for it in turn) */
  get titleUp(): boolean { return performance.now() < this.titleUntil; }

  /** Called a few times a second while playing. */
  updateInfo(i: WorldInfo): void {
    this.lastInfo = i;
    const s = this.settings;
    const pretty = i.biome.replace(/_/g, ' ').replace(/(^| )[a-z]/g, (c) => c.toUpperCase());
    this.infoEl.classList.toggle('hidden', !s.info && !s.coords);
    // dayTime: 0 = sunrise, 0.25 = noon, 0.5 = sunset, 0.75 = midnight
    const hours = (i.dayTime * 24 + 6) % 24;
    const night = hours < 6 || hours >= 18.5;
    const h = Math.floor(hours), min = Math.floor((hours - h) * 6) * 10;
    const top = [
      s.info ? t('Day {n}', { n: i.day }) : '',
      s.info && i.clock && !i.nether ? `${h}:${String(min).padStart(2, '0')}` : '',
      s.info && i.compass ? t('NWSE##the four directions')[Math.round((((i.yaw * 180 / Math.PI) % 360) + 360) % 360 / 90) % 4] : '',
    ].filter(Boolean).join('  ');
    const pos = s.coords ? `${Math.floor(i.x)} ${Math.floor(i.y)} ${Math.floor(i.z)}` : '';
    const key = `${top}|${pretty}|${pos}|${night}|${i.nether}|${s.info}`;
    if (key !== this.infoKey) {
      this.infoKey = key;
      this.infoTop.textContent = top;
      this.infoBiome.textContent = s.info ? t(pretty) : '';
      this.infoPos.textContent = pos;
      const ico = !s.info || i.nether ? '' : night ? 'moon' : 'sun';
      if (this.infoIcon.dataset.i !== ico) {
        this.infoIcon.dataset.i = ico;
        this.infoIcon.innerHTML = '';
        if (ico) this.infoIcon.appendChild(icon(ico));
      }
    }
    // a biome has to hold for a moment before it gets its title
    const now = performance.now();
    if (now > this.titleUntil) this.biomeTitleEl.classList.remove('show');
    if (pretty !== this.biomeNext) { this.biomeNext = pretty; this.biomeSince = now; return; }
    if (pretty === this.biomeNow || now - this.biomeSince < 1400) return;
    if (!s.biomes || now - (this.biomeSeen.get(pretty) ?? -1e9) < 120_000) { this.biomeNow = pretty; return; }
    if (this.speaking() || this.advToastEl?.classList.contains('show')) return; // its turn comes when that is gone
    this.biomeNow = pretty;
    this.titleUntil = now + 4200;
    this.biomeSeen.set(pretty, now);
    put(this.biomeTitleEl, pretty);
    this.biomeTitleEl.classList.remove('show');
    void this.biomeTitleEl.offsetWidth;
    this.biomeTitleEl.classList.add('show');
  }

  toast(text: string | Msg): void {
    put(this.toastEl, text);
    this.toastEl.className = 'plain';
    void this.toastEl.offsetWidth; // restart the pop-in when messages repeat
    this.toastEl.className = 'show plain';
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.toastEl.classList.remove('show'), 2600);
  }

  // --- advancement toasts + panel ------------------------------------------

  private advToastEl: HTMLElement | null = null;
  private advToastQueue: { icon: string; label: string | Msg }[] = [];
  private advToastTimer: ReturnType<typeof setTimeout> | null = null;
  private advPanel: HTMLElement | null = null;

  /** Queue an advancement unlock toast (slides in from the right). */
  showAdvancementToast(icon: string, label: string | Msg): void {
    this.advToastQueue.push({ icon, label });
    if (!this.advToastTimer) this.advanceAdvancementToast();
  }

  private advanceAdvancementToast(): void {
    const next = this.advToastQueue.shift();
    if (!next) {
      this.advToastTimer = null;
      if (this.advToastEl) this.advToastEl.classList.remove('show');
      return;
    }
    if (!this.advToastEl) {
      // (first in its stack: a hint after it makes room, see style.css)
      this.advToastEl = el('div', 'adv-toast');
      hudStack(this.root, 'mid').prepend(this.advToastEl);
      this.advToastEl.setAttribute('role', 'status');
    }
    this.advToastEl.innerHTML = '';
    const ic = el('span', 'adv-icon', this.advToastEl);
    ic.textContent = next.icon;
    const body = el('div', 'adv-body', this.advToastEl);
    const top = el('div', 'adv-top', body);
    put(top, 'Advancement Made!');
    const lbl = el('div', 'adv-label', body);
    put(lbl, next.label);
    this.advToastEl.classList.add('show');
    this.advToastTimer = setTimeout(() => {
      if (this.advToastEl) this.advToastEl.classList.remove('show');
      this.advToastTimer = setTimeout(() => this.advanceAdvancementToast(), 600);
    }, 4000);
  }

  /** Toggle the advancement list panel. */
  toggleAdvancements(list: { icon: string; label: string; desc: string; done: boolean }[]): void {
    if (this.advPanel) { this.hideAdvancements(); return; }
    this.advPanel = el('div', 'overlay', this.root);
    this.advPanel.id = 'adv-panel';
    const panel = el('div', 'mc-panel', this.advPanel);
    const head = el('div', 'ctr-header', panel);
    const done = list.filter((a) => a.done).length;
    txt('h2', 'panel-title', head, 'Advancements');
    put(el('span', 'adv-count', head), '{done} of {n}', { done, n: list.length });
    closeKey(head, () => { this.audio.play('click'); this.hideAdvancements(); });
    const prog = el('div', 'adv-progress', panel);
    const pf = el('div', 'fill', prog);
    pf.style.width = `${list.length ? Math.round((done / list.length) * 100) : 0}%`;
    const listEl = el('div', 'adv-list', panel);
    for (const a of list) {
      const row = el('div', `adv-row${a.done ? ' done' : ''}`, listEl);
      const ic = el('span', 'adv-row-icon', row);
      if (a.done) ic.textContent = a.icon;
      else ic.appendChild(icon('lock'));
      const text = el('div', 'adv-row-text', row);
      const name = el('div', 'adv-row-name', text);
      put(name, a.label);
      const desc = el('div', 'adv-row-desc', text);
      put(desc, a.desc);
    }
  }

  /** In-menu confirm dialog (world delete, etc.). Enter confirms, Esc cancels. */
  showConfirm(message: string | Msg, onConfirm: () => void, opts: { title?: string | Msg; yes?: string | Msg; no?: string | Msg; detail?: string | Msg } = {}): void {
    this.confirmEl.classList.remove('hidden');
    this.confirmEl.innerHTML = '';
    const panel = el('div', 'mc-panel confirm-panel', this.confirmEl);
    panel.setAttribute('role', 'alertdialog');
    panel.setAttribute('aria-modal', 'true');
    if (opts.title) txt('h2', 'panel-title confirm-title', panel, opts.title);
    txt('div', 'confirm-msg', panel, message);
    if (opts.detail) txt('div', 'confirm-detail', panel, opts.detail);
    const row = el('div', 'menu-row', panel);
    const close = (): void => {
      this.confirmEl.classList.add('hidden');
      if (this.confirmKey) { document.removeEventListener('keydown', this.confirmKey, true); this.confirmKey = null; }
    };
    const yes = el('button', 'mc-btn danger', row) as HTMLButtonElement;
    put(yes, opts.yes ?? 'Delete');
    yes.onclick = () => { this.audio.play('click'); close(); onConfirm(); };
    const no = el('button', 'mc-btn', row) as HTMLButtonElement;
    put(no, opts.no ?? 'Cancel');
    no.onclick = () => { this.audio.play('click'); close(); };
    if (this.confirmKey) document.removeEventListener('keydown', this.confirmKey, true);
    this.confirmKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); no.click(); }
    };
    document.addEventListener('keydown', this.confirmKey, true);
    if (!touchUI()) setTimeout(() => no.focus(), 0);
  }

  hideAdvancements(): void {
    if (!this.advPanel) return;
    this.advPanel.remove();
    this.advPanel = null;
    this.onCloseAdvancements();
  }

  isAdvancementsOpen(): boolean { return this.advPanel !== null; }

  // =========================================================================
  // Loading screen
  // =========================================================================

  /** World loading ('Generating world', a live terrain diorama + stages) or an
   *  indeterminate spinner (progress = false: saving, quitting). */
  showLoading(text: string | Msg, progress = true): void {
    if (this.loadFadeTimer) { clearTimeout(this.loadFadeTimer); this.loadFadeTimer = null; }
    this.loadingEl.classList.remove('hidden', 'fade-out');
    this.loadingEl.innerHTML = '';
    try {
      const dirt = this.atlas.tileCanvas('dirt').toDataURL();
      this.loadingEl.style.backgroundImage =
        `radial-gradient(ellipse at 50% 42%, rgba(60,48,36,0.25), rgba(0,0,0,0.82) 75%), url(${dirt})`;
      this.loadingEl.style.backgroundSize = 'auto, 64px 64px';
    } catch { /* plain background */ }
    if (!this.loader) this.loader = new LoadingScreen(this.atlas);
    this.loader.mount(this.loadingEl, text, progress ? 'world' : 'spinner');
  }

  /** Legacy single-number progress (kept for callers that only know a fraction). */
  setLoadingProgress(frac: number): void {
    this.loader?.setProgress(frac, frac);
  }

  /** Spawn-area progress: fraction of chunks generated and meshed. */
  setLoadingDetail(gen: number, mesh: number): void {
    this.loader?.setProgress(gen, mesh);
  }

  /** Live terrain source for the loading diorama. */
  setLoadingTerrain(cx: number, cz: number, h0: number, sample: LoadSampler): void {
    this.loader?.setTerrain(cx, cz, h0, sample);
  }

  /** Complete the bar, play the sting, then fade the screen away. Resolves once
   *  the world should start rendering (the fade finishes over the live game). */
  finishLoading(): Promise<void> {
    this.loader?.finish();
    this.audio.ui('loaded');
    return new Promise((resolve) => {
      this.loadFadeTimer = setTimeout(() => {
        this.loadingEl.classList.add('fade-out');
        this.loadFadeTimer = setTimeout(() => { this.loadFadeTimer = null; this.hideLoading(); }, 750);
        resolve();
      }, 650);
    });
  }

  hideLoading(): void {
    if (this.loadFadeTimer) { clearTimeout(this.loadFadeTimer); this.loadFadeTimer = null; }
    this.loadingEl.classList.add('hidden');
    this.loadingEl.classList.remove('fade-out');
    this.loader?.unmount();
  }

  // =========================================================================
  // Pause + Options
  // =========================================================================

  showPause(h: PauseHandlers, mode: GameMode, _viewDist: number): void {
    const wasOpen = this.isPauseOpen();
    this.pauseH = h;
    this.pauseMode = mode;
    this.pauseEl.classList.remove('hidden');
    if (!this.pauseBuilt) this.buildPauseMenu();
    if (!wasOpen) {
      // always reopen on the main page, with keyboard focus on "Back to Game"
      // (the menu is reused across worlds: re-arm a quit button left "Saving...")
      if (this.pauseQuit) this.pauseQuit.disabled = false;
      this.closeOptions();
      if (!touchUI()) setTimeout(() => (this.pauseMainEl?.querySelector('button') as HTMLButtonElement | null)?.focus({ preventScroll: true }), 0);
    }
    this.syncPauseUi();
  }

  private closeOptions(): void {
    this.options?.close();
    this.options = null;
    this.pauseMainEl?.classList.remove('hidden');
  }

  private openOptions(): void {
    const h = this.pauseH;
    if (!h) return;
    this.pauseMainEl?.classList.add('hidden');
    this.audio.ui('swipe');
    this.options = new OptionsScreen(this.pauseEl, this.optionsHost(this.pauseEl, () => h.onTutorial(), h), () => {
      this.closeOptions();
      this.audio.ui('swipe');
      (this.pauseMainEl?.querySelector('.pause-options') as HTMLButtonElement | null)?.focus({ preventScroll: true });
    });
  }

  private buildPauseMenu(): void {
    this.pauseEl.innerHTML = '';
    this.pauseSyncers = [];
    const a = this.audio;
    const main = el('div', 'pause-screen pause-main', this.pauseEl);
    this.pauseMainEl = main;
    const panel = el('div', 'mc-panel pause-panel', main);
    const head = el('div', 'pause-head', panel);
    txt('h2', 'panel-title', head, 'Game Menu');
    this.pauseInfoEl = el('div', 'pause-info', head);
    key(panel, 'Back to Game', () => this.pauseH?.onResume(), a, 'go wide back-btn', 'play');
    const grid = el('div', 'pause-grid', panel);
    key(grid, 'Options…', () => this.openOptions(), a, 'pause-options', 'gear');
    key(grid, 'Controls…', () => this.toggleControls(), a, '', 'keys');
    // the ways in that a phone has no keys for (L, F2, F1)
    key(grid, 'Advancements', () => this.pauseH?.onAdvancements(), a, '', 'trophy');
    key(grid, 'Pets', () => this.onPets(), a, '', 'paw');
    key(grid, 'Screenshot', () => this.pauseH?.onScreenshot(), a, '', 'camera');
    key(grid, 'Hide HUD', () => this.pauseH?.onHideHud(), a, '', 'eye');
    const save = key(grid, 'Save Game', () => {
      relabel(save, 'Saving…');
      save.disabled = true;
      void this.pauseH?.onSave().then((ok) => {
        relabel(save, ok ? 'Saved ✓' : 'Save failed');
        setTimeout(() => { relabel(save, 'Save Game'); save.disabled = false; }, 1200);
      });
    }, a, '', 'save');
    // (in a rift: wherever you have got stuck, the last camp is one press away)
    const rift = el('div', 'pause-rift', panel), camp = key(rift, 'Back to the Last Camp', () => this.pauseH?.onLastCamp?.(), a, 'camp-btn', 'undo');
    const out = key(rift, 'Leave the Rift', () => this.pauseH?.onLeaveRift?.(), a, '', 'door');
    this.pauseSyncers.push(() => { rift.classList.toggle('hidden', !this.pauseH?.onLeaveRift); camp.classList.toggle('hidden', !this.pauseH?.onLastCamp); relabel(out, this.pauseH?.riftHome === false ? 'Leave This Run' : 'Leave the Rift'); });
    const full = key(grid, '', () => { if (isFullscreen()) exitFullscreen(); else enterFullscreen(); }, a, 'pause-full', 'fs');
    const syncFull = (): void => {
      setClass(full, 'hidden', touchUI() || !canFullscreen());
      relabel(full, isFullscreen() ? 'Leave Fullscreen' : canLockKeys() ? 'Fullscreen (F11), Ctrl sprints there' : 'Fullscreen (F11)');
    };
    this.pauseSyncers.push(syncFull);
    document.addEventListener('fullscreenchange', syncFull);
    const foot = el('div', 'pause-foot', panel);
    const modeBtn = key(foot, '', () => this.pauseH?.onToggleMode(), a, '', 'mode');
    this.pauseSyncers.push(() => relabel(modeBtn, this.pauseMode === 'survival' ? 'Game Mode: Survival' : 'Game Mode: Creative'));
    const quit = key(foot, 'Save and Quit', () => {
      relabel(quit, this.multiplayer ? 'Disconnecting…' : 'Saving…');
      quit.disabled = true;
      this.showLoading('Saving world', false);
      this.pauseH?.onSaveQuit();
    }, a, 'danger quit-btn', 'door');
    this.pauseQuit = quit;
    this.pauseSyncers.push(() => { if (!quit.disabled) relabel(quit, this.multiplayer ? 'Disconnect' : 'Save and Quit'); });
    this.pauseSyncers.push(() => {
      this.pauseInfoEl!.textContent = [this.infoKey ? this.infoTop.textContent!.split('  ')[0] : '', t(this.biomeNext)].filter(Boolean).join(t(', ##between words'));
    });
    this.pauseBuilt = true;
  }

  private syncPauseUi(): void {
    for (const s of this.pauseSyncers) s();
    this.options?.sync();
  }

  hidePause(): void { this.pauseEl.classList.add('hidden'); this.closeOptions(); }
  isPauseOpen(): boolean { return !this.pauseEl.classList.contains('hidden'); }

  // =========================================================================
  // Death
  // =========================================================================

  showDeath(onRespawn: () => void, onTitle: () => void, cause: string | Msg = '', at?: { x: number; y: number; z: number }): void {
    this.deathEl.classList.remove('hidden');
    this.deathEl.innerHTML = '';
    const box = el('div', 'death-box', this.deathEl);
    const title = txt('div', 'death-title', box, 'You Died!');
    title.setAttribute('role', 'heading');
    if (cause) txt('div', 'death-cause', box, cause);
    if (at) {
      const p = el('div', 'death-pos', box);
      put(el('span', '', p), 'Your things are at {x}, {y}, {z}', { x: Math.floor(at.x), y: Math.floor(at.y), z: Math.floor(at.z) });
      txt('span', '', p, 'They stay there for a few minutes');
    }
    const col = el('div', 'death-col', box);
    const r = key(col, 'Respawn', () => onRespawn(), this.audio, 'go', 'heart');
    const q = key(col, 'Title Screen', () => { this.showLoading('Saving world', false); onTitle(); }, this.audio, '', 'door');
    // like vanilla, the buttons wake up after a beat so a panicked click
    // doesn't respawn you before you've read the screen
    r.disabled = true; q.disabled = true;
    if (this.deathTimer) clearTimeout(this.deathTimer);
    this.deathTimer = setTimeout(() => { r.disabled = false; q.disabled = false; if (!touchUI()) r.focus({ preventScroll: true }); }, 1000);
  }
  hideDeath(): void { this.deathEl.classList.add('hidden'); }

  // =========================================================================
  // Combat feedback (hit marker + floating damage numbers)
  // =========================================================================

  /** brief crosshair tick when the player damages a mob (gold on crit, red on kill) */
  flashHitMarker(crit: boolean, killed: boolean): void {
    const hm = this.hitmarkerEl;
    hm.classList.remove('hit', 'crit', 'kill');
    void hm.offsetWidth; // restart the CSS animation
    hm.classList.add('hit');
    if (crit) hm.classList.add('crit');
    if (killed) hm.classList.add('kill');
  }

  /** floating damage number at screen coords (px); drifts up and fades out */
  showDamageNumber(sx: number, sy: number, dmg: number, crit: boolean): void {
    if (this.dmgNums.length > 14) this.dmgNums.shift()?.remove();
    const n = el('div', `dmg-num${crit ? ' crit' : ''}`, this.hud);
    n.textContent = String(dmg);
    n.style.left = `${sx}px`;
    n.style.top = `${sy}px`;
    this.dmgNums.push(n);
    n.addEventListener('animationend', () => {
      n.remove();
      const i = this.dmgNums.indexOf(n);
      if (i >= 0) this.dmgNums.splice(i, 1);
    });
  }

  // =========================================================================
  // Containers
  // =========================================================================

  isContainerOpen(): boolean { return this.view !== null; }

  openContainer(view: ContainerView, inv: Inventory, mode: GameMode): void {
    this.view = view;
    this.inv = inv;
    this.viewMode = mode;
    this.detail = {};
    this.searchOpen = false;
    const opening = this.containerEl.classList.contains('hidden');
    this.containerEl.classList.remove('hidden');
    if (opening) {
      if (view.kind !== 'chest') this.audio.ui('open'); // chests creak on their own
      this.containerEl.classList.remove('pop');
      void this.containerEl.offsetWidth;
      this.containerEl.classList.add('pop');
    }
    this.renderContainer(mode);
  }

  /** Close, returning craft-grid + cursor contents to the inventory. */
  closeContainer(): void {
    if (!this.view || !this.inv) { this.view = null; return; }
    if (this.view.kind !== 'chest') this.audio.ui('close');
    for (let i = 0; i < this.view.craftGrid.length; i++) {
      const s = this.view.craftGrid[i];
      if (s) {
        this.stow(this.inv, s);
        this.view.craftGrid[i] = null;
      }
    }
    if (this.cursor && this.view.kind !== 'creative') this.stow(this.inv, this.cursor);
    this.cursor = null;
    this.view = null;
    this.inv = null;
    this.hoverSlot = null;
    this.slotCancel();
    this.pickBase = null; // what comes back from the grid was not picked up
    this.containerEl.classList.add('hidden');
    this.cursorEl.classList.add('hidden');
    this.hideTooltip();
    this.renderCursor();
  }

  /** Called every frame while a furnace is open to animate bars + sync slots. */
  updateFurnace(): void {
    if (!this.view || this.view.kind !== 'furnace' || !this.view.furnace) return;
    const f = this.view.furnace;
    const flame = this.containerEl.querySelector('.furnace-flame .fill') as HTMLElement | null;
    const arrow = this.containerEl.querySelector('.furnace-arrow .fill') as HTMLElement | null;
    if (flame) flame.style.height = `${f.burnTotal > 0 ? Math.min(100, (f.burn / f.burnTotal) * 100) : 0}%`;
    if (arrow) arrow.style.width = `${Math.min(100, (f.cook / SMELT_TIME) * 100)}%`;
    const snap = JSON.stringify([f.input, f.fuel, f.output]);
    if (snap !== this.furnaceSnapshot) {
      this.furnaceSnapshot = snap;
      this.renderContainer('survival');
    }
  }

  /** 1-9 over a slot swaps with the hotbar; the drop key tosses one, Ctrl+drop the stack. */
  private containerKey(e: KeyboardEvent): void {
    if (!this.view || !this.inv || !this.hoverSlot) return;
    const t = e.target as HTMLElement | null;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
    const { arr, i } = this.hoverSlot;
    const inv = this.inv;
    if (/^Digit[1-9]$/.test(e.code)) {
      const h = parseInt(e.code.slice(5), 10) - 1;
      if (arr === inv.slots && i === h) return;
      const a = arr[i], b = inv.slots[h];
      arr[i] = b; inv.slots[h] = a;
      this.audio.play('click');
      inv.onChange();
      if (this.view.kind === 'chest' || this.view.kind === 'furnace') this.onContainerChange();
      this.renderContainer(this.viewMode);
    } else if (normalizeCode(e.code) === bindingFor('drop') && !this.cursor) {
      const s = arr[i];
      if (!s) return;
      const n = e.ctrlKey || e.metaKey ? s.count : 1;
      if (this.view.kind !== 'creative' || arr === inv.slots) {
        this.onDropLeftover(s.id, n, s.dur, s.mob, s.ench); // keep wear + captured mob + enchantments
        s.count -= n;
        if (s.count <= 0) arr[i] = null;
        inv.onChange();
        // The drop entity and the saved player snapshot must agree even when Q
        // was pressed over a player-inventory slot in a container screen.
        if (this.view.kind === 'chest' || this.view.kind === 'furnace') this.onContainerChange();
        this.renderContainer(this.viewMode);
      }
    }
  }

  // --- item tooltips --------------------------------------------------------

  /** A short category label, shown in blue-italic like vanilla's mod line. */
  private itemCategory(id: number): string {
    const d = def(id);
    if (d.armor) return [t('Armor (Head)'), t('Armor (Chest)'), t('Armor (Legs)'), t('Armor (Feet)')][d.armor.slot] ?? t('Armor (Body)');
    if (d.toolInfo) return d.toolInfo.kind === 'sword' ? t('Weapon') : t('Tool');
    if (d.bow) return t('Ranged Weapon');
    if (d.food) return t('Food');
    if (isOrb(id) || id === I.MOB_CATCHER_FILLED) return t('Pet Capture');
    if (d.block) return d.solid ? t('Building Block') : t('Decoration');
    return t('Material');
  }

  private itemName(item: SlotData): string {
    return item.mob ? t('Captured {mob}', { mob: m(mobLabel(item.mob)) }) : t(def(item.id).label);
  }

  /** Build the rich tooltip body for a stack into `box`. */
  private fillTooltip(box: HTMLElement, item: SlotData): void {
    const d = def(item.id);
    const name = el('div', 'tt-name', box);
    name.textContent = this.itemName(item);
    name.style.color = this.itemAccent(item.id);
    el('div', 'tt-cat', box).textContent = this.itemCategory(item.id);
    for (const [k, lvl] of Object.entries(item.ench ?? {})) {
      const l = el('div', 'tt-line tt-epic', box);
      l.textContent = enchantText(k, lvl);
    }
    const line = (text: string, cls = ''): HTMLElement => {
      const l = el('div', `tt-line${cls ? ` ${cls}` : ''}`, box);
      l.textContent = text;
      return l;
    };
    const tiers: Record<number, Msg> = { 2: m('Mines like wood'), 4: m('Mines like stone'), 6: m('Mines like iron'), 8: m('Mines like diamond'), 10: m('Mines like netherite') };
    if (d.toolInfo) {
      line(t('When in the hand:'), 'tt-gap tt-grey');
      line(` ${t('{n} attack damage', { n: d.toolInfo.damage })}`, 'tt-good');
      if (d.toolInfo.kind !== 'sword' && tiers[d.toolInfo.tier]) line(` ${msg(tiers[d.toolInfo.tier])}`, 'tt-good');
    }
    if (d.bow) { line(t('When drawn:'), 'tt-gap tt-grey'); line(` ${t('Hold to charge, release to fire')}`, 'tt-good'); }
    if (d.armor) {
      line(t('When worn:'), 'tt-gap tt-grey');
      line(` ${t('+{n} armor', { n: d.armor.points })}`, 'tt-blue');
    }
    if (d.food) {
      const l = line(`${t('Restores {n}', { n: d.food })} `, 'tt-gap tt-food');
      const shanks = Math.ceil(d.food / 2);
      for (let k = 0; k < shanks; k++) {
        const icon = shankIcon(k === shanks - 1 && d.food % 2 === 1 ? 'half' : 'full');
        icon.className = 'pix tt-shank';
        l.appendChild(icon);
      }
    }
    if (d.fuel) line(t('Fuel: smelts {n} items', { n: +(d.fuel / SMELT_TIME).toFixed(1) }), 'tt-grey');
    if (item.mob) line(t('Contains: {mob}', { mob: m(mobLabel(item.mob)) }), 'tt-epic');
    if (d.durability) {
      const cur = item.dur ?? d.durability;
      line(t('Durability: {n} / {max}', { n: cur, max: d.durability }), 'tt-gap');
      const bar = el('div', 'tt-dur', box);
      const f = el('div', 'fill', bar);
      const ratio = Math.max(0, Math.min(1, cur / d.durability));
      f.style.width = `${Math.round(ratio * 100)}%`;
      f.style.background = `hsl(${Math.round(ratio * 120)}, 90%, 50%)`;
    }
    // advanced tooltip (vanilla's F3+H): shown while the debug overlay is up
    if (this.isDebugVisible()) line(`${GAME_FILE}:${d.name} (#${item.id})`, 'tt-gap tt-id');
  }

  /** Show the rich tooltip for an item near (x, y); a no-op for empty slots. */
  showTooltip(item: Slot, x: number, y: number): void {
    if (!item) { this.hideTooltip(); return; }
    this.tooltipEl.innerHTML = '';
    this.fillTooltip(this.tooltipEl, item);
    this.tooltipEl.classList.remove('hidden');
    this.moveTooltip(x, y);
  }

  hideTooltip(): void {
    this.tooltipEl.classList.add('hidden');
    if (this.touchTipTimer) { clearTimeout(this.touchTipTimer); this.touchTipTimer = null; }
  }

  private touchTipTimer: ReturnType<typeof setTimeout> | null = null;

  /** Brief tooltip for a tapped stack on touch screens (placed above the finger). */
  private flashTouchTooltip(item: SlotData, x: number, y: number): void {
    this.showTooltip(item, x, y);
    const r = this.tooltipEl.getBoundingClientRect();
    this.tooltipEl.style.left = `${Math.max(4, Math.min(window.innerWidth - r.width - 4, x - r.width / 2))}px`;
    this.tooltipEl.style.top = `${Math.max(4, y - r.height - 36)}px`;
    this.touchTipTimer = setTimeout(() => { this.touchTipTimer = null; this.hideTooltip(); }, 1400);
  }

  private moveTooltip(x: number, y: number): void {
    // keep the box on screen: flip to the left/up near the right/bottom edges
    const r = this.tooltipEl.getBoundingClientRect();
    let left = x + 14, top = y - 14;
    if (left + r.width > window.innerWidth - 6) left = x - r.width - 14;
    if (top + r.height > window.innerHeight - 6) top = window.innerHeight - r.height - 6;
    this.tooltipEl.style.left = `${Math.max(4, left)}px`;
    this.tooltipEl.style.top = `${Math.max(4, top)}px`;
  }

  private iconCanvas(item: SlotData): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = 32; c.height = 32;
    const ctx = c.getContext('2d')!;
    // filled mob catchers show a per-mob sprite instead of the generic icon
    const mobSprite = spriteNameFor(item.id, item.mob);
    if (item.mob !== undefined && mobSprite && mobSprite !== def(item.id).sprite) {
      const s = this.atlas.sprite(mobSprite);
      if (s) { ctx.imageSmoothingEnabled = false; ctx.drawImage(s, 0, 0, 16, 16, 0, 0, 32, 32); }
    } else {
      const src = this.atlas.icon(item.id);
      ctx.drawImage(src, 0, 0);
    }
    if (item.ench) {
      // enchantment glint: a violet sheen over the item's own pixels
      ctx.globalCompositeOperation = 'source-atop';
      const gr = ctx.createLinearGradient(0, 0, 32, 32);
      gr.addColorStop(0, 'rgba(170,90,255,0.08)'); gr.addColorStop(0.45, 'rgba(200,130,255,0.42)');
      gr.addColorStop(0.55, 'rgba(200,130,255,0.42)'); gr.addColorStop(1, 'rgba(170,90,255,0.08)');
      ctx.fillStyle = gr;
      ctx.fillRect(0, 0, 32, 32);
      ctx.globalCompositeOperation = 'source-over';
    }
    // durability bar for worn tools (vanilla: 13px bar on a black track)
    const d = def(item.id);
    if (d.durability && item.dur !== undefined && item.dur < d.durability) {
      const ratio = Math.max(0, item.dur / d.durability);
      ctx.fillStyle = '#000000';
      ctx.fillRect(4, 26, 26, 4);
      ctx.fillStyle = `hsl(${Math.round(ratio * 120)}, 95%, 48%)`;
      ctx.fillRect(4, 26, Math.max(2, Math.round(26 * ratio)), 2);
    }
    return c;
  }

  private renderCursor(): void {
    this.cursorEl.innerHTML = '';
    if (!this.cursor) {
      this.cursorEl.classList.add('hidden');
      return;
    }
    this.cursorEl.classList.remove('hidden');
    this.cursorEl.appendChild(this.iconCanvas(this.cursor));
    if (this.cursor.count > 1) this.countEl(this.cursorEl, this.cursor.count);
  }

  /** Number of plain items that Inventory.add can still accept. */
  private inventorySpaceFor(inv: Inventory, id: number): number {
    const max = def(id).stack;
    let room = 0;
    for (const s of inv.slots) {
      if (!s) room += max;
      else if (s.id === id && s.count < max) room += max - s.count;
    }
    return room;
  }

  /** Output capacity after the trade's payment has been removed. */
  private inventorySpaceAfterRemoving(inv: Inventory, id: number, removeId: number, count: number): number {
    const max = def(id).stack;
    let room = this.inventorySpaceFor(inv, id);
    let left = count;
    for (const s of inv.slots) {
      if (!s || s.id !== removeId || left <= 0) continue;
      const take = Math.min(left, s.count);
      if (s.id === id) room += take;
      else if (take === s.count) room += max;
      left -= take;
    }
    return room;
  }

  /** Shift-click quick-move: shove src[i]'s whole stack into dst[lo..hi),
   *  merging into matching stacks first, then filling empty slots. */
  private transfer(src: Slot[], i: number, dst: Slot[], lo: number, hi: number): boolean {
    const s = src[i];
    if (!s) return false;
    const max = def(s.id).stack;
    let moved = false;
    for (let j = lo; j < hi && s.count > 0; j++) {
      const t = dst[j];
      if (t && t.id === s.id && t.count < max) {
        const give = Math.min(max - t.count, s.count);
        t.count += give; s.count -= give; moved = true;
      }
    }
    for (let j = lo; j < hi && s.count > 0; j++) {
      if (!dst[j]) {
        const give = Math.min(max, s.count);
        dst[j] = { id: s.id, count: give, ...(s.dur !== undefined ? { dur: s.dur } : {}), ...(s.mob !== undefined ? { mob: s.mob } : {}), ...(s.ench ? { ench: s.ench } : {}) };
        s.count -= give; moved = true;
      }
    }
    if (s.count <= 0) src[i] = null;
    if (moved) this.audio.play('click');
    return moved;
  }

  /** Shift-click from a player inventory/hotbar slot: into an open chest if any,
   *  otherwise shuffle between the hotbar row and the main grid (vanilla feel). */
  private quickMovePlayer(view: ContainerView, inv: Inventory, i: number): void {
    let moved: boolean;
    const s = inv.slots[i];
    const furnaceDest = view.kind === 'furnace' && view.furnace && s ? furnaceSlotFor(s.id) : null;
    const armor = s ? def(s.id).armor : undefined;
    if (view.kind === 'chest' && view.chest) {
      moved = this.transfer(inv.slots, i, view.chest.slots, 0, view.chest.slots.length);
    } else if (furnaceDest && view.furnace) {
      // furnace open: smeltables to the input, fuel to the fuel slot
      const f = view.furnace;
      const arr: Slot[] = [f[furnaceDest]];
      moved = this.transfer(inv.slots, i, arr, 0, 1);
      f[furnaceDest] = arr[0];
    } else if (armor && view.kind === 'inventory' && !inv.armor[armor.slot] && s) {
      // shift-clicking armor straight onto the body
      inv.armor[armor.slot] = { id: s.id, count: 1, ...(s.dur !== undefined ? { dur: s.dur } : {}), ...(s.ench ? { ench: s.ench } : {}) };
      inv.slots[i] = null;
      this.audio.play('click');
      moved = true;
    } else if (i < 9) {
      moved = this.transfer(inv.slots, i, inv.slots, 9, 36);
    } else {
      moved = this.transfer(inv.slots, i, inv.slots, 0, 9);
    }
    if (moved) inv.onChange();
  }

  /** Generic slot click with cursor-stack semantics; the sound says what
   *  happened (lift a stack, set it down, or swap). */
  private clickSlot(arr: Slot[], i: number, button: number, takeOnly = false): void {
    const before = this.cursor ? `${this.cursor.id}:${this.cursor.count}` : '';
    const slotBefore = arr[i] ? `${arr[i]!.id}:${arr[i]!.count}` : '';
    this.clickSlotInner(arr, i, button, takeOnly);
    const after = this.cursor ? `${this.cursor.id}:${this.cursor.count}` : '';
    const slotAfter = arr[i] ? `${arr[i]!.id}:${arr[i]!.count}` : '';
    if (before === after && slotBefore === slotAfter) return;
    if (!before && after) this.audio.ui('pickup');
    else if (before && !after) this.audio.ui('place');
    else if (before && after && before.split(':')[0] !== after.split(':')[0]) this.audio.play('click');
    else this.audio.ui((this.cursor?.count ?? 0) > +before.split(':')[1] ? 'pickup' : 'place');
  }

  private clickSlotInner(arr: Slot[], i: number, button: number, takeOnly: boolean): void {
    const s = arr[i];
    if (takeOnly) {
      if (!s) return;
      if (!this.cursor) { arr[i] = null; this.cursor = s; }
      else if (this.cursor.id === s.id) {
        const take = Math.min(def(s.id).stack - this.cursor.count, s.count);
        if (take <= 0) return;
        this.cursor.count += take;
        s.count -= take;
        if (s.count <= 0) arr[i] = null;
      }
      return;
    }
    if (button === 2) {
      // right click: pick half / place one
      if (!this.cursor && s) {
        const half = Math.ceil(s.count / 2);
        this.cursor = { id: s.id, count: half, ...(s.dur !== undefined ? { dur: s.dur } : {}), ...(s.mob !== undefined ? { mob: s.mob } : {}), ...(s.ench ? { ench: s.ench } : {}) };
        s.count -= half;
        if (s.count <= 0) arr[i] = null;
      } else if (this.cursor) {
        if (!s) {
          arr[i] = { id: this.cursor.id, count: 1, ...(this.cursor.dur !== undefined ? { dur: this.cursor.dur } : {}), ...(this.cursor.mob !== undefined ? { mob: this.cursor.mob } : {}), ...(this.cursor.ench ? { ench: this.cursor.ench } : {}) };
          this.cursor.count--;
        } else if (s.id === this.cursor.id && s.count < def(s.id).stack) {
          s.count++;
          this.cursor.count--;
        }
        if (this.cursor.count <= 0) this.cursor = null;
      }
      return;
    }
    // left click
    if (!this.cursor && s) { arr[i] = null; this.cursor = s; }
    else if (this.cursor && !s) { arr[i] = this.cursor; this.cursor = null; }
    else if (this.cursor && s) {
      if (s.id === this.cursor.id) {
        const max = def(s.id).stack;
        const take = Math.min(max - s.count, this.cursor.count);
        s.count += take;
        this.cursor.count -= take;
        if (this.cursor.count <= 0) this.cursor = null;
      } else {
        arr[i] = this.cursor;
        this.cursor = s;
      }
    }
  }

  /** Equip/unequip via the inventory armor column; only the matching piece fits. */
  private clickArmorSlot(inv: Inventory, i: number, btn: number): void {
    void btn;
    const cur = inv.armor[i];
    if (this.cursor) {
      const a = def(this.cursor.id).armor;
      if (!a || a.slot !== i || this.cursor.count !== 1) return;
      inv.armor[i] = { id: this.cursor.id, count: 1, ...(this.cursor.dur !== undefined ? { dur: this.cursor.dur } : {}), ...(this.cursor.ench ? { ench: this.cursor.ench } : {}) };
      this.cursor = cur ?? null;
    } else if (cur) {
      this.cursor = cur;
      inv.armor[i] = null;
    }
    inv.onChange();
  }

  // --- one pointer on the slots ----------------------------------------------------

  /** Can the held stack be spread onto this slot? */
  private spreadable(h: HoverSlot | undefined): h is HoverSlot {
    const c = this.cursor;
    if (!h || !c) return false;
    const s = h.arr[h.i];
    if (!s) return true;
    return s.id === c.id && s.dur === undefined && s.mob === undefined && !s.ench && s.count < def(s.id).stack;
  }

  private slotAt(x: number, y: number): HTMLElement | null {
    return (document.elementFromPoint(x, y) as HTMLElement | null)?.closest('.mc-slot') as HTMLElement | null;
  }

  private slotDown(e: PointerEvent, s: HTMLElement, item: Slot, act: SlotGesture['act'], result: boolean, hover?: HoverSlot): void {
    e.preventDefault();
    this.hideTooltip();
    const touch = e.pointerType === 'touch';
    if (this.gesture) return; // a second finger waits for the first
    if (e.button !== 0 && e.button !== 2) return;
    // hit-test every move ourselves: iOS keeps a touch captured to its element
    try { s.releasePointerCapture?.(e.pointerId); } catch { /* not captured */ }
    this.followCursor(e.clientX, e.clientY, touch);
    // a right click with empty hands halves the stack at once
    if (e.button === 2 && !this.cursor) { act(2, e.shiftKey); return; }
    const g: SlotGesture = {
      id: e.pointerId, touch, button: e.button, x0: e.clientX, y0: e.clientY, el: s, act, item, hover, result,
      hadCursor: !!this.cursor, shift: e.shiftKey, mode: 'press', timer: null, visited: [],
    };
    this.gesture = g;
    if (!touch) return;
    s.classList.add('pressing');
    if (item) this.touchedItem(item, e.clientX, e.clientY);
    g.timer = setTimeout(() => {
      g.timer = null;
      g.mode = 'done';
      s.classList.remove('pressing');
      buzz(12);
      // holding a result slot takes all of it (a touch shift-click: craft as
      // many as fit / empty the furnace); elsewhere it splits a stack
      act(2, e.shiftKey || result);
    }, 420);
  }

  private slotMove(e: PointerEvent): void {
    const g = this.gesture;
    if (!g || e.pointerId !== g.id) return;
    if (g.mode === 'press') {
      if (Math.hypot(e.clientX - g.x0, e.clientY - g.y0) < (g.touch ? 12 : 5)) return;
      if (g.timer) { clearTimeout(g.timer); g.timer = null; }
      g.el.classList.remove('pressing');
      if (g.hadCursor) {
        g.mode = 'spread';
        this.visit(g, g.el);
      } else if (g.item && g.button === 0) {
        // only shown as lifted: the stack really moves when it is let go, so
        // the slots aren't rebuilt under a finger that is still down
        g.mode = 'carry';
        g.el.classList.add('lifted');
        this.cursorEl.innerHTML = '';
        this.cursorEl.classList.remove('hidden');
        this.cursorEl.appendChild(this.iconCanvas(g.item));
        if (g.item.count > 1) this.countEl(this.cursorEl, g.item.count);
      } else g.mode = 'done';
    }
    const over = this.slotAt(e.clientX, e.clientY);
    if (g.mode === 'spread' && over) this.visit(g, over);
    if (g.mode === 'carry') {
      for (const x of this.containerEl.querySelectorAll('.drop-to')) if (x !== over) x.classList.remove('drop-to');
      if (over && over !== g.el) over.classList.add('drop-to');
    }
  }

  private visit(g: SlotGesture, s: HTMLElement): void {
    const h = this.slotRefs.get(s);
    if (!this.cursor || !this.spreadable(h) || g.visited.some((v) => v.arr === h.arr && v.i === h.i)) return;
    if (g.visited.length >= this.cursor.count) return;
    g.visited.push(h);
    s.classList.add('spread');
  }

  private slotUp(e: PointerEvent): void {
    const g = this.gesture;
    if (!g || e.pointerId !== g.id) return;
    this.gesture = null;
    if (g.timer) clearTimeout(g.timer);
    g.el.classList.remove('pressing', 'lifted');
    if (g.mode === 'press') {
      if (g.touch) this.slotTapped(g, e.timeStamp); else g.act(g.button, g.shift);
      return;
    }
    if (g.mode === 'carry') {
      const over = this.slotAt(e.clientX, e.clientY);
      const same = over === g.el;
      // where it is dropped, by place: picking it up rebuilds the slots
      if (g.touch && (!over || same)) { this.renderCursor(); this.clearMarks(); return; }
      g.act(0, false);
      const target = same ? null : this.slotAt(e.clientX, e.clientY);
      const put = target && this.slotActions.get(target);
      if (put && this.cursor) put(0, false);
      // two different stacks: finish the swap instead of leaving one in hand
      if (this.cursor && put && !g.result) {
        const back = this.slotAt(g.x0, g.y0);
        if (back && this.slotRefs.get(back)?.i === g.hover?.i && g.hover && !g.hover.arr[g.hover.i]) this.slotActions.get(back)?.(0, false);
      }
      return;
    }
    if (g.mode === 'spread') {
      if (g.visited.length > 1) { this.spread(g); return; }
      const over = this.slotAt(e.clientX, e.clientY);
      this.clearMarks();
      if (over) this.slotActions.get(over)?.(g.button, false);
    }
  }

  private clearMarks(): void {
    for (const x of this.containerEl.querySelectorAll('.spread, .drop-to, .lifted, .pressing')) x.classList.remove('spread', 'drop-to', 'lifted', 'pressing');
  }

  /** A lost pointer (another app, a palm) changes nothing. */
  private slotCancel(id?: number): void {
    const g = this.gesture;
    if (!g || (id !== undefined && g.id !== id)) return;
    if (g.timer) clearTimeout(g.timer);
    this.gesture = null;
    this.clearMarks();
    this.renderCursor();
  }

  private slotTapped(g: SlotGesture, now: number): void {
    // double-tap = quick-move (a touch shift-click): the first tap picked the
    // stack up, so put it back and send it across
    const lt = this.lastSlotTap, h = g.hover;
    if (h && lt && lt.arr === h.arr && lt.i === h.i && lt.picked && now - lt.t < 350) {
      this.lastSlotTap = null;
      g.act(0, false);
      g.act(0, true);
      return;
    }
    const picked = !this.cursor && !!g.item;
    g.act(0, g.shift);
    this.lastSlotTap = h ? { arr: h.arr, i: h.i, t: now, picked } : null;
  }

  /** Share the held stack over the slots the pointer crossed: evenly, or one
   *  each with the right button. */
  private spread(g: SlotGesture): void {
    const c = this.cursor;
    if (!c || !this.inv || !this.view) return;
    const each = g.button === 2 ? 1 : Math.max(1, Math.floor(c.count / g.visited.length));
    const max = def(c.id).stack;
    for (const { arr, i } of g.visited) {
      const s = arr[i];
      const n = Math.min(each, c.count, max - (s?.count ?? 0));
      if (n <= 0) continue;
      if (s) s.count += n;
      else arr[i] = { id: c.id, count: n, ...(c.dur !== undefined ? { dur: c.dur } : {}), ...(c.mob !== undefined ? { mob: c.mob } : {}), ...(c.ench ? { ench: c.ench } : {}) };
      c.count -= n;
      if (c.count <= 0) { this.cursor = null; break; }
    }
    this.audio.ui('place');
    this.inv.onChange();
    if (this.view.kind === 'chest' || this.view.kind === 'furnace') this.onContainerChange();
    this.renderContainer(this.viewMode);
    this.renderCursor();
  }

  /** A finger landed on a stack: say what it is (there is no hover on touch). */
  private touchedItem(item: SlotData, x: number, y: number): void {
    const box = this.containerEl.querySelector('.item-detail') as HTMLElement | null;
    if (!box || box.offsetHeight === 0) { this.flashTouchTooltip(item, x, y); return; }
    this.detail = { item: { ...item } };
    this.fillDetail(box);
  }

  /** The strip under the phone inventory: the touched item, the touched
   *  recipe's ingredients, or how the slots work. */
  private fillDetail(box: HTMLElement): void {
    const { item, recipe } = this.detail;
    box.innerHTML = '';
    if (recipe && this.view && this.inv) {
      box.classList.add('recipe');
      this.showRecipeDetail(box, recipe, this.inv, this.view.craftW, this.view.craftGrid);
      return;
    }
    box.classList.remove('recipe');
    if (item) {
      const ic = el('div', 'id-icon', box);
      ic.appendChild(this.iconCanvas(item));
      this.fillTooltip(el('div', 'id-text', box), item);
      return;
    }
    const h = el('div', 'id-help', box);
    for (const [k, v] of [[t('Tap'), t('pick up, put down')], [t('Drag'), t('carry or spread')], [t('Hold'), t('take half')], [t('Tap twice'), t('send across')]]) {
      const r = el('span', '', h);
      el('b', '', r, k);
      r.append(` ${v}`);
    }
  }

  private slotEl(parent: HTMLElement, item: Slot, onClick: (button: number, shift: boolean) => void,
    extra = '', hover?: HoverSlot): HTMLElement {
    const s = el('div', `mc-slot${extra ? ` ${extra}` : ''}`, parent);
    this.slotActions.set(s, onClick);
    if (hover) this.slotRefs.set(s, hover);
    if (item) {
      s.appendChild(this.iconCanvas(item));
      if (item.count > 1) this.countEl(s, item.count);
      s.setAttribute('aria-label', this.itemName(item) + (item.count > 1 ? ` x${item.count}` : ''));
      // styled tooltip on hover (mouse only; touch has the detail strip)
      s.addEventListener('pointerenter', (e) => {
        if (e.pointerType !== 'touch' && !this.cursor && !this.gesture) this.showTooltip(item, e.clientX, e.clientY);
      });
      s.addEventListener('pointermove', (e) => {
        if (e.pointerType !== 'touch' && !this.tooltipEl.classList.contains('hidden')) this.moveTooltip(e.clientX, e.clientY);
      });
      s.addEventListener('pointerleave', () => { if (!this.touchTipTimer) this.hideTooltip(); });
    }
    if (hover) {
      s.addEventListener('pointerenter', () => { this.hoverSlot = hover; });
      s.addEventListener('pointerleave', () => { if (this.hoverSlot === hover) this.hoverSlot = null; });
    }
    s.addEventListener('pointerdown', (e) => this.slotDown(e, s, item, onClick, /\bresult\b/.test(extra), hover));
    return s;
  }

  /** Tidy the backpack (not the hotbar): merge part stacks, then group by kind. */
  private sortBackpack(inv: Inventory): void {
    const items: SlotData[] = [];
    for (let i = 9; i < 36; i++) {
      const s = inv.slots[i];
      inv.slots[i] = null;
      if (!s) continue;
      const plain = s.dur === undefined && s.mob === undefined && !s.ench;
      if (plain) {
        const max = def(s.id).stack;
        for (const t of items) {
          if (t.id !== s.id || t.count >= max || t.dur !== undefined || t.mob !== undefined || t.ench) continue;
          const n = Math.min(max - t.count, s.count);
          t.count += n; s.count -= n;
          if (!s.count) break;
        }
      }
      if (s.count > 0) items.push(s);
    }
    const rank = (id: number): number => { const d = def(id); return d.toolInfo || d.bow ? 0 : d.armor ? 1 : d.food ? 2 : d.block ? 3 : 4; };
    items.sort((a, b) => rank(a.id) - rank(b.id) || def(a.id).label.localeCompare(def(b.id).label) || b.count - a.count);
    items.forEach((s, i) => { inv.slots[9 + i] = s; });
    inv.onChange();
  }

  private recipeFitsGrid(r: RecipeView, craftW: number): boolean {
    const h = r.shape.length;
    const w = Math.max(...r.shape.map((row) => row.length));
    return w <= craftW && h <= craftW;
  }

  /** How many of an ingredient the player holds for recipe `out`, counting tag
   *  alternatives (any planks) unless the output is a particular wood's own. */
  private haveCount(inv: Inventory, id: number, out: number, craftGrid: Slot[] = []): number {
    const options = new Set(ingredientOptions(id, out));
    let count = [...options].reduce((n, alt) => n + inv.count(alt), 0);
    for (const s of craftGrid) if (s && options.has(s.id)) count += s.count;
    return count;
  }

  private canFillRecipe(r: RecipeView, inv: Inventory, craftW: number, craftGrid: Slot[] = []): boolean {
    if (r.out === B.PORTAL) return false;
    return this.recipeFitsGrid(r, craftW) &&
      r.counts.every((need) => this.haveCount(inv, need.id, r.out, craftGrid) >= need.count);
  }

  private recipeCategory(r: RecipeView): Exclude<RecipeFilter, 'all' | 'ready'> {
    const d = def(r.out);
    if (d.toolInfo || d.bow || r.out === I.FISHING_ROD) return 'tools';
    if (d.food) return 'food';
    if (d.block || DOOR_ITEMS.has(r.out)) return 'blocks';
    return 'utility';
  }

  private recipeVisible(r: RecipeView, inv: Inventory, craftW: number, craftGrid: Slot[]): boolean {
    if (this.recipeSearchQuery) {
      if (!named(def(r.out), this.recipeSearchQuery)) return false;
    }
    // show every recipe regardless of the current grid size; ones that need a
    // crafting table are still listed (and explain themselves when clicked), so
    // the book is a complete catalogue. "ready" stays limited to craftable-now.
    if (this.recipeFilter === 'all') return true;
    if (this.recipeFilter === 'ready') return this.canFillRecipe(r, inv, craftW, craftGrid);
    return this.recipeCategory(r) === this.recipeFilter;
  }

  private recipeBlockedReason(r: RecipeView, inv: Inventory, craftW: number, craftGrid: Slot[] = []): Msg {
    if (r.out === B.PORTAL) return m('Build a 4x5 obsidian frame and light it with flint and steel. It leads to the Nether, where one block is eight up here.');
    if (!this.recipeFitsGrid(r, craftW)) return m('Requires crafting table');
    if (this.cursor) return m('Put down what you hold first');
    const missing = r.counts
      .map((need) => ({ ...need, have: this.haveCount(inv, need.id, r.out, craftGrid) }))
      .filter((need) => need.have < need.count);
    if (missing.length === 0) return READY;
    return m('Missing {items}', { items: missing.map((need) => t('{n} {item}##missing', { n: need.count - need.have, item: m(def(need.id).label) })).join(t(', ##between words')) });
  }

  private takeFromInventory(inv: Inventory, id: number, count: number): boolean {
    if (inv.count(id) < count) return false;
    let need = count;
    for (let i = 0; i < inv.slots.length && need > 0; i++) {
      const s = inv.slots[i];
      if (!s || s.id !== id) continue;
      const take = Math.min(need, s.count);
      s.count -= take;
      need -= take;
      if (s.count <= 0) inv.slots[i] = null;
    }
    return need === 0;
  }

  private returnCraftGrid(view: ContainerView, inv: Inventory): boolean {
    for (const s of view.craftGrid) {
      if (!s) continue;
      if (s.dur !== undefined || s.mob !== undefined || s.ench) {
        const free = inv.firstEmpty();
        if (free < 0) return false;
        inv.slots[free] = { ...s };
        continue;
      }
      let left = s.count;
      const max = def(s.id).stack;
      for (const dst of inv.slots) {
        if (left <= 0) break;
        if (!dst || dst.id !== s.id || dst.count >= max) continue;
        const give = Math.min(max - dst.count, left);
        dst.count += give;
        left -= give;
      }
      for (let i = 0; i < inv.slots.length && left > 0; i++) {
        if (inv.slots[i]) continue;
        const give = Math.min(max, left);
        inv.slots[i] = { id: s.id, count: give };
        left -= give;
      }
      if (left > 0) return false;
    }
    view.craftGrid.fill(null);
    return true;
  }

  /** Put a loose stack back in the inventory (or drop it), keeping its wear,
   *  captured mob and enchantments — Inventory.add only carries id + count. */
  private stow(inv: Inventory, s: SlotData): void {
    if (s.dur !== undefined || s.mob !== undefined || s.ench) {
      const free = inv.firstEmpty();
      if (free >= 0) { inv.slots[free] = { ...s }; inv.onChange(); }
      else this.onDropLeftover(s.id, s.count, s.dur, s.mob, s.ench);
      return;
    }
    const left = inv.add(s.id, s.count);
    if (left > 0) this.onDropLeftover(s.id, left);
  }

  private fillRecipe(r: RecipeView, view: ContainerView, inv: Inventory): boolean {
    if (r.out === B.PORTAL) return false;
    if (this.cursor || !this.canFillRecipe(r, inv, view.craftW, view.craftGrid)) return false;
    const invBefore = inv.slots.map((s) => s ? { ...s } : null);
    const gridBefore = view.craftGrid.map((s) => s ? { ...s } : null);
    const restore = (): false => {
      for (let i = 0; i < inv.slots.length; i++) inv.slots[i] = invBefore[i];
      for (let i = 0; i < view.craftGrid.length; i++) view.craftGrid[i] = gridBefore[i];
      return false;
    };
    if (!this.returnCraftGrid(view, inv)) return restore();
    if (!this.canFillRecipe(r, inv, view.craftW)) return restore();
    // tagged ingredients (any planks) prefer one variant that covers every
    // cell, so a chest comes out of one wood; wood-specific recipes (oak
    // stairs, crimson door ...) only ever take their own planks
    const needOf = new Map(r.counts.map((c) => [c.id, c.count]));
    const prefer = new Map<number, number>();
    for (const [id, n] of needOf) {
      const whole = ingredientOptions(id, r.out).find((alt) => inv.count(alt) >= n);
      if (whole !== undefined) prefer.set(id, whole);
    }
    for (let y = 0; y < r.shape.length; y++) {
      for (let x = 0; x < r.shape[y].length; x++) {
        const id = r.shape[y][x];
        if (id === 0) continue;
        const pref = prefer.get(id);
        const got = pref !== undefined && inv.count(pref) > 0 ? pref
          : ingredientOptions(id, r.out).find((alt) => inv.count(alt) > 0) ?? id;
        if (!this.takeFromInventory(inv, got, 1)) return restore();
        view.craftGrid[y * view.craftW + x] = { id: got, count: 1 };
      }
    }
    inv.onChange();
    return true;
  }

  private recipePatternEl(r: RecipeView, parent: HTMLElement): void {
    const pattern = el('div', 'recipe-pattern', parent);
    for (let y = 0; y < 3; y++) {
      for (let x = 0; x < 3; x++) {
        const id = r.shape[y]?.[x] ?? 0;
        const p = el('div', `recipe-pip${id ? ' filled' : ''}`, pattern);
        if (id) p.appendChild(this.iconCanvas({ id, count: 1 }));
      }
    }
  }

  private recipeNeedsEl(r: RecipeView, inv: Inventory, craftGrid: Slot[], parent: HTMLElement): void {
    const needs = el('div', 'recipe-needs', parent);
    for (const need of r.counts) {
      const have = this.haveCount(inv, need.id, r.out, craftGrid);
      const chip = el('span', have >= need.count ? 'need-ok' : 'need-miss', needs);
      chip.textContent = `${Math.min(have, need.count)}/${need.count} ${t(def(need.id).label)}`;
    }
  }

  /** Detail readout at the foot of the recipe book for the hovered recipe. */
  private showRecipeDetail(box: HTMLElement, r: RecipeView | null, inv: Inventory,
    craftW: number, craftGrid: Slot[]): void {
    box.innerHTML = '';
    if (!r) {
      txt('div', 'recipe-hint', box, touchUI()
        ? 'Tap a recipe to lay it out. Green ones are ready to make.'
        : 'Hover a recipe to see its ingredients. Click to fill the grid.');
      return;
    }
    const top = el('div', 'recipe-detail-top', box);
    this.recipePatternEl(r, top);
    const arrow = el('div', 'gui-arrow small', top);
    void arrow;
    const out = el('div', 'recipe-out', top);
    out.appendChild(this.iconCanvas({ id: r.out, count: r.n }));
    if (r.n > 1) this.countEl(out, r.n);
    const text = el('div', 'recipe-text', box);
    const name = el('div', 'recipe-title', text);
    name.textContent = t(def(r.out).label) + (r.n > 1 ? ` x${r.n}` : '');
    name.style.color = this.itemAccent(r.out);
    this.recipeNeedsEl(r, inv, craftGrid, text);
    const why = this.recipeBlockedReason(r, inv, craftW, craftGrid);
    const st = el('div', `recipe-status${why === READY ? ' ok' : ''}`, text);
    put(st, why !== READY ? why : touchUI() ? 'Ready: tap to lay it out' : 'Click to place in the grid');
  }

  /** Category tabs (icons) with a search box that opens in their place on phones. */
  private filterBar<T extends string>(parent: HTMLElement, compact: boolean, tabs: { id: T; label: string; icon: number | string }[],
    cur: T, pick: (id: T) => void, search: { value: string; label: string; focused: boolean; on: (v: string) => void; focus: (f: boolean) => void },
    rerender: () => void): void {
    const bar = el('div', `filter-bar${compact && this.searchOpen ? ' searching' : ''}`, parent);
    const box = (into: HTMLElement): void => {
      const inp = el('input', 'recipe-search menu-input', into);
      inp.type = 'search';
      putAttr(putAttr(inp, 'placeholder', search.label), 'aria-label', search.label);
      inp.value = search.value;
      inp.enterKeyHint = 'done';
      inp.onfocus = () => search.focus(true);
      inp.onblur = () => search.focus(false);
      inp.oninput = () => search.on(inp.value);
      this.guardTyping(inp);
      if (search.focused) {
        setTimeout(() => {
          inp.focus({ preventScroll: true });
          inp.selectionStart = inp.selectionEnd = inp.value.length;
        }, 0);
      }
    };
    if (!compact) box(bar);
    if (compact && this.searchOpen) {
      box(bar);
      const x = el('button', 'filter-tab filter-x', bar, '✕');
      x.type = 'button'; putAttr(x, 'aria-label', 'Close search');
      x.onclick = () => { this.searchOpen = false; search.on(''); this.audio.ui('tab'); rerender(); };
      return;
    }
    const row = el('div', 'filter-tabs', bar);
    row.setAttribute('role', 'tablist');
    for (const tab of tabs) {
      const b = el('button', `filter-tab${cur === tab.id ? ' on' : ''}`, row);
      b.type = 'button';
      b.setAttribute('role', 'tab');
      tip(b, tab.label);
      b.setAttribute('aria-selected', String(cur === tab.id));
      b.appendChild(typeof tab.icon === 'number' ? this.iconCanvas({ id: tab.icon, count: 1 }) : icon(tab.icon));
      b.onclick = () => { this.audio.ui('tab'); pick(tab.id); rerender(); };
    }
    if (compact) {
      const b = el('button', `filter-tab${search.value ? ' on' : ''}`, row);
      b.type = 'button'; tip(b, search.label);
      b.appendChild(icon('search'));
      // focus inside the tap, or a phone won't raise its keyboard
      b.onclick = () => { this.searchOpen = true; this.audio.ui('tab'); rerender(); (this.containerEl.querySelector('.recipe-search') as HTMLElement | null)?.focus(); };
    }
  }

  /** The recipe book: search, category tabs, an icon grid and a detail pane. */
  private renderRecipeBook(book: HTMLElement, view: ContainerView, inv: Inventory, compact: boolean, rerender: () => void): void {
    let countLbl: HTMLElement | null = null;
    if (!compact) {
      const head = el('div', 'book-head', book);
      txt('div', 'panel-title', head, 'Recipes');
      countLbl = el('div', 'recipe-count', head);
    }
    this.filterBar<RecipeFilter>(book, compact, [
      { id: 'all', label: 'All recipes', icon: 'all' },
      { id: 'ready', label: 'Craftable now', icon: 'hammer' },
      { id: 'tools', label: 'Tools and combat', icon: I.IRON_PICK },
      { id: 'blocks', label: 'Blocks', icon: B.STONE_BRICKS },
      { id: 'food', label: 'Food', icon: I.APPLE },
      { id: 'utility', label: 'Everything else', icon: I.BUCKET },
    ], this.recipeFilter, (id) => { this.recipeFilter = id; }, {
      value: this.recipeSearchQuery, label: 'Search recipes…', focused: this.recipeSearchFocused,
      on: (v) => { this.recipeSearchQuery = v.trim().toLowerCase(); fillGrid(); },
      focus: (f) => { this.recipeSearchFocused = f; },
    }, rerender);
    const bookGrid = el('div', 'recipe-grid', book);
    const detail = compact ? null : el('div', 'recipe-detail', book);
    // only the icon grid re-renders while typing, so the search box keeps focus
    const fillGrid = (): void => {
      bookGrid.innerHTML = '';
      const recipes = allRecipes()
        .filter((r) => this.recipeVisible(r, inv, view.craftW, view.craftGrid))
        .map((r) => ({ r, label: t(def(r.out).label), k: this.canFillRecipe(r, inv, view.craftW, view.craftGrid) ? 0 : this.recipeFitsGrid(r, view.craftW) ? 1 : 2,
          have: r.counts.reduce((n, c) => n + Math.min(1, this.haveCount(inv, c.id, r.out, view.craftGrid) / c.count), 0) / r.counts.length,
          basic: BASICS.get(def(r.out).name) ?? 99 }))
        // what you can make, what only lacks a table, what everyone starts with, the rest by how much of it you have
        .sort((a, b) => (a.k ? 1 : 0) - (b.k ? 1 : 0) || (a.k ? (b.have === 1 ? 1 : 0) - (a.have === 1 ? 1 : 0) : 0) || a.basic - b.basic || (a.k ? b.have - a.have : 0) || a.k - b.k || a.label.localeCompare(b.label, locale()))
        // (one line for planks, not one for every kind of log you don't have)
        .filter((x, i, all) => x.k === 0 || x.basic === 99 || !!this.recipeSearchQuery || all.findIndex((y) => y.r.out === x.r.out) === i);
      if (recipes.length === 0) {
        txt('div', 'recipe-empty', bookGrid, this.recipeFilter === 'ready' ? 'Nothing to craft yet. Gather more materials!' : 'No recipes match');
      }
      if (countLbl) put(countLbl, '{n} ready', { n: recipes.filter((x) => x.k === 0).length });
      for (const { r, label, k } of recipes) {
        const cell = el('button', `recipe-card${k === 0 ? ' avail' : k === 1 ? ' missing' : ' locked'}`, bookGrid);
        cell.type = 'button';
        cell.appendChild(this.iconCanvas({ id: r.out, count: r.n }));
        if (r.n > 1) this.countEl(cell, r.n);
        if (k === 2) el('span', 'recipe-badge', cell).appendChild(scaled(GUI_ICONS.table(), 1));
        // screen-reader / harness friendly name (visually the icon speaks for it)
        el('span', 'recipe-name sr-only', cell, label);
        cell.setAttribute('aria-label', `${label}: ${msg(this.recipeBlockedReason(r, inv, view.craftW, view.craftGrid))}`);
        const show = (): void => { if (detail) { this.detail = { recipe: r }; this.showRecipeDetail(detail, r, inv, view.craftW, view.craftGrid); } };
        cell.addEventListener('pointerenter', show);
        cell.addEventListener('focus', show);
        cell.onclick = (): void => {
          this.detail = { recipe: r };
          if (this.fillRecipe(r, view, inv)) {
            this.audio.play('select');
            buzz(8);
          } else {
            this.audio.play('fail');
            // the phone's detail strip already spells out what is missing
            const strip = this.containerEl.querySelector('.item-detail') as HTMLElement | null;
            if (!strip || strip.offsetHeight === 0 || this.cursor) this.toast(this.recipeBlockedReason(r, inv, view.craftW, view.craftGrid));
          }
          rerender();
        };
      }
    };
    fillGrid();
    if (detail) this.showRecipeDetail(detail, this.detail.recipe ?? null, inv, view.craftW, view.craftGrid);
  }

  /** Stop in-game hotkeys (E closes, digits swap…) firing while typing. */
  private guardTyping(input: HTMLInputElement): void {
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { input.blur(); return; }
      e.stopPropagation();
    });
    input.addEventListener('keyup', (e) => e.stopPropagation());
  }

  private sectionLabel(parent: HTMLElement, text: string): HTMLElement {
    return txt('div', 'ctr-label', parent, text);
  }

  /** 3-column slot grid helper, column count via CSS var. */
  private grid(parent: HTMLElement, cols: number, cls = ''): HTMLElement {
    const g = el('div', `ctr-grid${cls ? ` ${cls}` : ''}`, parent);
    g.style.setProperty('--cols', String(cols));
    return g;
  }

  private playerPreview(parent: HTMLElement, inv: Inventory): void {
    const preview = el('div', 'player-preview', parent);
    preview.appendChild(scaled(drawPlayerFigure(inv.armor.map((a) => (a ? def(a.id).name : null))), 4));
    const pts = inv.armorPoints();
    if (pts > 0) put(el('div', 'preview-armor', preview), 'Armor {n}', { n: pts });
  }

  /** Phones held sideways get two short panels side by side. */
  private compactLayout(): boolean {
    return touchUI() && window.innerHeight < 520 && window.innerWidth > window.innerHeight;
  }

  private renderContainer(mode: GameMode): void {
    if (!this.view || !this.inv) return;
    const view = this.view;
    const inv = this.inv;
    this.viewMode = mode;
    if (!this.touchTipTimer) this.hideTooltip(); // a tapped stack's tooltip outlives the re-render
    this.hoverSlot = null;
    if (this.gesture) { if (this.gesture.timer) clearTimeout(this.gesture.timer); this.gesture = null; }
    const scrollOf = (sel: string): number => (this.containerEl.querySelector(sel) as HTMLElement | null)?.scrollTop ?? 0;
    const scroll = scrollOf('.main-panel'), bookScroll = scrollOf('.recipe-grid'), creativeScroll = scrollOf('.creative-grid');
    const compact = this.compactLayout();
    this.containerEl.innerHTML = '';
    this.containerEl.classList.toggle('compact', compact);
    const wrap = el('div', `ctr-wrap kind-${view.kind}`, this.containerEl);
    const hasBook = view.kind === 'inventory' || view.kind === 'table';
    const rerender = (): void => { this.renderContainer(mode); this.renderCursor(); };
    // beside the bags: the recipe book, the creative palette, or (on a very
    // short phone) the chest
    const chestAside = compact && view.kind === 'chest' && window.innerHeight < 356;
    const side = (hasBook && (compact || this.settings.book)) || view.kind === 'creative' || chestAside
      ? el('div', `mc-panel side-panel ${view.kind === 'creative' ? 'palette-panel' : chestAside ? 'chest-panel' : 'book-panel'}`, wrap) : null;
    const panel = el('div', 'mc-panel main-panel', wrap);
    panel.setAttribute('role', 'dialog');

    // header with the title + a tap/click close button (the only way to close
    // on touch, where there's no E/Esc key)
    const header = el('div', 'ctr-header', panel);
    const title = el('div', 'panel-title ctr-title', header);
    const name = view.kind === 'table' ? 'Crafting Table' :
      view.kind === 'furnace' ? 'Furnace' :
      view.kind === 'chest' && !chestAside ? view.title ?? 'Chest' :
      view.kind === 'trade' ? 'Villager Trades' : 'Inventory';
    put(title, name);
    putAttr(panel, 'aria-label', name);
    const hbtns = el('div', 'ctr-hbtns', header);
    const hbtn = (cls: string, name: string, ico: string, run: () => void): HTMLButtonElement => {
      const b = el('button', cls, hbtns);
      b.type = 'button'; tip(b, name);
      b.appendChild(icon(ico));
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); this.audio.play('click'); run(); rerender(); });
      return b;
    };
    hbtn('ctr-tool', 'Sort the backpack', 'sort', () => {
      this.sortBackpack(inv);
      if (view.kind === 'chest' || view.kind === 'furnace') this.onContainerChange();
    });
    if (view.kind === 'inventory' || view.kind === 'creative') hbtn('ctr-tool', 'Pets', 'paw', () => this.onPets());
    if (hasBook && !compact) {
      const bk = hbtn(`ctr-tool ctr-book${this.settings.book ? ' on' : ''}`, this.settings.book ? 'Hide recipe book' : 'Show recipe book', 'hammer',
        () => { this.settings.book = !this.settings.book; this.saveSettings(); });
      bk.setAttribute('aria-pressed', String(this.settings.book));
    }
    const close = closeKey(hbtns, () => {});
    close.addEventListener('pointerdown', (e) => { e.preventDefault(); this.onCloseContainer(); });

    const playerSlot = (parent: HTMLElement, i: number): void => {
      this.slotEl(parent, inv.slots[i], (btn, shift) => {
        if (shift) this.quickMovePlayer(view, inv, i);
        else { this.clickSlot(inv.slots, i, btn); inv.onChange(); }
        if (view.kind === 'chest' || view.kind === 'furnace') this.onContainerChange();
        rerender();
      }, '', { arr: inv.slots, i });
    };
    const armorSlots = (parent: HTMLElement, cls: string): void => {
      const col = el('div', `armor-col ${cls}`, parent);
      const names = [m('Helmet slot'), m('Chestplate slot'), m('Leggings slot'), m('Boots slot')];
      for (let i = 0; i < 4; i++) {
        const s = this.slotEl(col, inv.armor[i], (btn, shift) => {
          if (shift) { if (this.transfer(inv.armor, i, inv.slots, 0, 36)) inv.onChange(); }
          else this.clickArmorSlot(inv, i, btn);
          rerender();
        }, `armor-slot${inv.armor[i] ? '' : ` empty-${i}`}`);
        if (!inv.armor[i]) putAttr(s, 'title', names[i]);
      }
    };

    // --- trade section (villager) -------------------------------------------
    if (view.kind === 'trade' && view.trades) {
      const sec = el('div', 'ctr-section', panel);
      const list = el('div', 'trade-list', sec);
      for (let i = 0; i < view.trades.length; i++) {
        const offer = view.trades[i];
        const lockedOut = offer.uses >= offer.max;
        const canAfford = inv.count(offer.give) >= offer.giveCount;
        const hasRoom = this.inventorySpaceAfterRemoving(inv, offer.get, offer.give, offer.giveCount) >= offer.getCount;
        const canTrade = !lockedOut && canAfford && hasRoom;
        const row = el('div', `trade-row${lockedOut ? ' locked' : canTrade ? ' ok' : ' poor'}`, list);
        // give slot
        const giveSlot = el('div', 'mc-slot', row);
        giveSlot.appendChild(this.iconCanvas({ id: offer.give, count: offer.giveCount }));
        if (offer.giveCount > 1) this.countEl(giveSlot, offer.giveCount);
        el('div', 'gui-arrow small', row);
        // get slot
        const getSlot = el('div', 'mc-slot', row);
        getSlot.appendChild(this.iconCanvas({ id: offer.get, count: offer.getCount }));
        if (offer.getCount > 1) this.countEl(getSlot, offer.getCount);
        const info = el('div', 'trade-info', row);
        put(el('div', 'trade-name', info), def(offer.get).label);
        put(el('div', 'trade-uses', info), lockedOut ? 'Out of stock' : !hasRoom ? 'Inventory full' : '{left} left, you have {n} {item}',
          { left: offer.max - offer.uses, n: inv.count(offer.give), item: m(def(offer.give).label) });
        if (canTrade) {
          row.style.cursor = 'pointer';
          row.tabIndex = 0;
          const doTrade = (): void => {
            // Recheck both sides before charging: rapid input must not buy an
            // item that has sold out or no longer fits in the inventory.
            if (offer.uses >= offer.max || inv.count(offer.give) < offer.giveCount ||
              this.inventorySpaceAfterRemoving(inv, offer.get, offer.give, offer.giveCount) < offer.getCount) {
              this.audio.play('fail');
              rerender();
              return;
            }
            let need = offer.giveCount;
            for (let s = 0; s < inv.slots.length && need > 0; s++) {
              const sl = inv.slots[s];
              if (sl && sl.id === offer.give) {
                const take = Math.min(need, sl.count);
                sl.count -= take; need -= take;
                if (sl.count <= 0) inv.slots[s] = null;
              }
            }
            const left = inv.add(offer.get, offer.getCount);
            if (left > 0) {
              // The capacity check above makes this unreachable in the current
              // single-threaded UI, but never silently discard an item.
              this.onDropLeftover(offer.get, left);
            }
            offer.uses++;
            this.audio.play('level');
            this.onTrade();
            inv.onChange();
            rerender();
          };
          row.onclick = doTrade;
          row.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); doTrade(); } };
        }
      }
      // then fall through to render the player inventory below
    }

    // --- chest section --------------------------------------------------------
    if (view.kind === 'chest' && view.chest) {
      const chest = view.chest;
      const sec = el('div', 'ctr-section chest-section', chestAside ? side! : panel);
      if (chestAside) side!.prepend(el('div', 'ctr-header')), txt('div', 'panel-title', side!.firstElementChild as HTMLElement, view.title ?? 'Chest');
      const grid = this.grid(sec, 9);
      for (let i = 0; i < chest.slots.length; i++) {
        this.slotEl(grid, chest.slots[i], (btn, shift) => {
          if (shift) this.transfer(chest.slots, i, inv.slots, 0, 36);
          else this.clickSlot(chest.slots, i, btn);
          inv.onChange();
          this.onContainerChange();
          rerender();
        }, '', { arr: chest.slots, i });
      }
    }

    // --- crafting section ---------------------------------------------------
    if (view.kind === 'inventory' || view.kind === 'table') {
      const craftArea = el('div', 'craft-area', compact ? side! : panel);
      // worn armor + player preview (player inventory only)
      if (view.kind === 'inventory') {
        armorSlots(craftArea, compact ? 'square' : '');
        if (!compact) {
          this.playerPreview(craftArea, inv);
        }
      }
      const craftBlock = el('div', 'craft-block', craftArea);
      if (!compact && view.kind === 'inventory') this.sectionLabel(craftBlock, 'Crafting');
      const sec = el('div', 'craft-main', craftBlock);
      const grid = this.grid(sec, view.craftW);
      for (let i = 0; i < view.craftGrid.length; i++) {
        this.slotEl(grid, view.craftGrid[i], (btn, shift) => {
          if (shift) { if (this.transfer(view.craftGrid, i, inv.slots, 0, 36)) inv.onChange(); }
          else this.clickSlot(view.craftGrid, i, btn);
          rerender();
        }, '', { arr: view.craftGrid, i });
      }
      el('div', 'gui-arrow', sec);
      const result = matchRecipe(view.craftGrid, view.craftW);
      const resWrap = el('div', 'result-wrap', sec);
      this.slotEl(resWrap, result ? { id: result.id, count: result.count } : null, (btn, shift) => {
        void btn;
        if (!result) return;
        // a single consume of the grid (one craft); returns the result count made
        const craftOnce = (): number => {
          for (let i = 0; i < view.craftGrid.length; i++) {
            const s = view.craftGrid[i];
            if (s && !(s.id >= I.RED_DYE && s.id <= I.BLACK_DYE && def(result.id).block && this.freeDye())) { s.count--; if (s.count <= 0) view.craftGrid[i] = null; }
          }
          this.onCraft(result.id);
          return result.count;
        };
        if (shift) {
          // craft straight into the inventory, repeating while the grid still
          // makes the same item and there's room — the classic bulk-craft
          let made = false;
          while (matchRecipe(view.craftGrid, view.craftW)?.id === result.id) {
            if (this.inventorySpaceFor(inv, result.id) < result.count) break;
            const n = craftOnce();
            const left = inv.add(result.id, n);
            if (left > 0) {
              this.onDropLeftover(result.id, left);
              break;
            }
            made = true;
          }
          if (made) { this.audio.play('craft'); inv.onChange(); }
          rerender();
          return;
        }
        const fits = !this.cursor ||
          (this.cursor.id === result.id && this.cursor.count + result.count <= def(result.id).stack);
        if (!fits) return;
        const n = craftOnce();
        if (!this.cursor) this.cursor = { id: result.id, count: n };
        else this.cursor.count += n;
        this.audio.play('craft');
        rerender();
      }, `result${result ? ' ready' : ''}`);
      if (side) this.renderRecipeBook(side, view, inv, compact, rerender);
    }

    // --- furnace section ------------------------------------------------------
    if (view.kind === 'furnace' && view.furnace) {
      const f = view.furnace;
      const sec = el('div', 'ctr-section furnace-area', panel);

      const left = el('div', 'furnace-col', sec);
      putAttr(this.slotEl(left, f.input, (btn, shift) => {
        const arr: Slot[] = [f.input];
        if (shift) this.transfer(arr, 0, inv.slots, 0, 36);
        else this.clickSlot(arr, 0, btn);
        f.input = arr[0];
        inv.onChange();
        this.onContainerChange();
        rerender();
      }), 'title', 'Item to smelt');
      const flame = el('div', 'furnace-flame', left);
      flame.appendChild(scaled(GUI_ICONS.flameOut(), 2));
      el('div', 'fill', flame).appendChild(scaled(GUI_ICONS.flameLit(), 2));
      putAttr(this.slotEl(left, f.fuel, (btn, shift) => {
        const arr: Slot[] = [f.fuel];
        if (shift) this.transfer(arr, 0, inv.slots, 0, 36);
        else this.clickSlot(arr, 0, btn);
        f.fuel = arr[0];
        inv.onChange();
        this.onContainerChange();
        rerender();
      }), 'title', 'Fuel');

      const mid = el('div', 'furnace-col', sec);
      const arrow = el('div', 'gui-arrow furnace-arrow', mid);
      el('div', 'fill', arrow);

      const right = el('div', 'furnace-col', sec);
      this.slotEl(right, f.output, (btn, shift) => {
        const before = f.output?.count ?? 0;
        const arr: Slot[] = [f.output];
        if (shift) this.transfer(arr, 0, inv.slots, 0, 36);
        else this.clickSlot(arr, 0, btn, true);
        f.output = arr[0];
        if ((f.output?.count ?? 0) < before) {
          const reward = f.claimRewards();
          this.onFurnaceReward(reward.xp, reward.iron);
        }
        inv.onChange();
        this.onContainerChange();
        rerender();
      }, 'result');
      this.furnaceSnapshot = JSON.stringify([f.input, f.fuel, f.output]);
      // prime the bars so they don't flash empty for a frame
      const fl = flame.firstElementChild as HTMLElement;
      fl.style.height = `${f.burnTotal > 0 ? Math.min(100, (f.burn / f.burnTotal) * 100) : 0}%`;
      (arrow.firstElementChild as HTMLElement).style.width = `${Math.min(100, (f.cook / SMELT_TIME) * 100)}%`;
    }

    // --- creative palette -------------------------------------------------------
    if (view.kind === 'creative' && side) {
      if (!compact) txt('div', 'panel-title', el('div', 'book-head', side), 'All Items');
      this.filterBar<CreativeTab>(side, compact, [
        { id: 'all', label: 'Everything', icon: 'all' },
        { id: 'blocks', label: 'Blocks', icon: B.STONE_BRICKS },
        { id: 'tools', label: 'Tools and combat', icon: I.IRON_PICK },
        { id: 'food', label: 'Food', icon: I.APPLE },
        { id: 'utility', label: 'Everything else', icon: I.LAVA_BUCKET },
      ], this.creativeFilter, (id) => { this.creativeFilter = id; }, {
        value: this.creativeSearchQuery, label: 'Search blocks and items…', focused: this.creativeSearchFocused,
        on: (v) => { this.creativeSearchQuery = v; fillPalette(); },
        focus: (f) => { this.creativeSearchFocused = f; },
      }, rerender);
      const grid = el('div', 'creative-grid', side);
      // only the palette re-renders while typing, so the search box keeps focus
      const fillPalette = (): void => {
        grid.innerHTML = '';
        const q = this.creativeSearchQuery.trim().toLowerCase();
        let shown = 0;
        for (const id of CREATIVE_ITEMS) {
          const d = def(id);
          if (q && !named(d, q) && !d.name.toLowerCase().includes(q)) continue;
          const cat = d.toolInfo || d.bow || d.armor || id === I.FISHING_ROD ? 'tools'
            : d.food ? 'food'
            : d.block || DOOR_ITEMS.has(id) ? 'blocks'
            : 'utility';
          if (this.creativeFilter !== 'all' && cat !== this.creativeFilter) continue;
          shown++;
          this.slotEl(grid, { id, count: 1 }, (btn, shift) => {
            this.audio.play('click');
            if (shift) { inv.add(id, d.stack); inv.onChange(); rerender(); return; }
            // clicking the palette while holding something just deletes it (vanilla)
            if (this.cursor && this.cursor.id !== id) { this.cursor = null; this.renderCursor(); return; }
            this.cursor = { id, count: btn === 2 ? 1 : d.stack };
            this.renderCursor();
          }, 'palette');
        }
        if (shown === 0) txt('div', 'recipe-empty', grid, 'No items match your search');
      };
      fillPalette();
      grid.scrollTop = creativeScroll;
      // armor and the bin sit above the bags
      const top = el('div', 'craft-area creative-top', panel);
      armorSlots(top, compact ? 'row' : '');
      if (!compact) this.playerPreview(top, inv);
      const trash = this.slotEl(top, null, () => {
        if (this.cursor) this.audio.play('click');
        this.cursor = null;
        this.renderCursor();
      }, 'trash-slot');
      tip(trash, 'Destroy item');
      trash.appendChild(scaled(GUI_ICONS.trash(), 2));
    }

    // --- main inventory (27) + hotbar (9) ----------------------------------------
    const mainSec = el('div', 'ctr-section inv-section', panel);
    if (!compact && view.kind !== 'inventory' && view.kind !== 'creative') this.sectionLabel(mainSec, 'Inventory');
    const mainGrid = this.grid(mainSec, 9);
    for (let i = 9; i < 36; i++) playerSlot(mainGrid, i);
    const hotSec = el('div', 'ctr-section hot-section', panel);
    const hotGrid = this.grid(hotSec, 9, 'hotbar-grid');
    for (let i = 0; i < 9; i++) playerSlot(hotGrid, i);
    // what the last touched stack is, in the room left under a phone's bags
    if (compact && (hasBook || view.kind === 'creative')) this.fillDetail(el('div', 'item-detail', panel));

    panel.scrollTop = scroll;
    const bg = this.containerEl.querySelector('.recipe-grid') as HTMLElement | null;
    if (bg) bg.scrollTop = bookScroll;
    this.renderCursor();
  }
}
