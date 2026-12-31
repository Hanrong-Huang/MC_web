// Your pets, as records on the pet page rather than orbs in the bag: who they
// are, their level, form and health. At most three walk with you; the rest,
// and any that were beaten, wait in their orbs. A creature in the world that
// belongs to a record carries it as `entity.pet`.

import { CAPTURABLE, I, registryId } from '../Blocks';
import { m, type Msg } from '../../i18n';
import type { Entity, MobKind } from '../EntityManager';
import type { AudioEngine } from '../Audio';
import type { Inventory } from '../Inventory';
import type { Player } from '../Player';
import type { World } from '../World';
import type { MoveResult } from '../Physics';
import type { ChestState } from '../Inventory';
import type * as THREE from 'three';
import type { Keeper, PetSave } from '../mobs/keep';
import { ORB_GLOW, ORB_IDLE_GLOW } from '../CatcherOrb';
import { particles } from '../gfx/Particles';
import { RIFT } from '../../rifts/ids';
import {
  BODY, MAX_BOSS, MAX_HOME, MAX_LEVEL, MAX_OUT, MAX_PETS, REST, RIDE_AIR, SKILL_LEVEL, petHealth, playable, speciesFor, speciesOf, xpFor, xpOf, type Form, type Species,
} from './data';
import { Carp } from './carp';
import { Mover } from './drive';
import { Block } from './block';
import { Fluff, type BagSave } from './fluff';
import { Fox } from './fox';
import { Home } from './home';
import { RIFT_SHARD } from './items';
import { Owl } from './owl';
import { Ray } from './ray';
import { Skills } from './skills';
import { Whale } from './whale';

export interface Spot { x: number; y: number; z: number; dim: string }

/** One pet as the save has it (inside the entry's `pg`). */
export interface PetData {
  /** species (data.ts) and form 0-2 */
  sp: string; form: number;
  name?: string;
  lvl: number; xp: number; hp: number;
  /** coat or size it was caught with */
  v?: number;
  out?: boolean; stay?: boolean;
  /** where one told to stay is waiting while that ground is out of play */
  at?: Spot;
  /** seconds left to rest after being beaten */
  rest?: number;
  /** the pet bed it lives at whenever it isn't out with you */
  home?: Spot;
  /** the day it last brought a present */
  gift?: number;
  /** caught, and nobody has been told yet (the orb was still on its way) */
  nu?: boolean;
  /** when and where it was caught: the day, and the name of the place */
  met?: { d: number; p: string };
  /** what a cat carries (only the filled places) */
  bag?: BagSave;
}
export interface Pet extends Omit<PetData, 'bag'> { id: number; bag?: ChestState }

/** Bodies that only ever belong to a pet, and monsters whose wild habits a pet drops. */
const FLOATS = new Set(['eaves_ray', 'ink_carp', 'cog_owl', 'whale_calf', 'phantom', 'emberghast', 'blaze', 'lampwick']);
const HEEL = new Set(['shellcrab', 'hornstove', 'forge_guard']);

export interface PetHost {
  world: World; player: Player | null; audio: AudioEngine; entities: Entity[]; mobList: Entity[]; net: unknown; keeper: Keeper; scene: THREE.Scene; mobsEnabled: boolean;
  onToast: ((text: string | Msg) => void) | null;
  /** may this ground be changed? (chests in use, someone's land) */
  canDestroyBlock: ((x: number, y: number, z: number, cause: string) => boolean) | null;
  spawnMob(kind: MobKind, x: number, y: number, z: number, variant?: number): Entity;
  spawnDrop(x: number, y: number, z: number, id: number, n: number): Entity;
  spawnBlockParticles(x: number, y: number, z: number, id: number, n: number): void;
  spawnPoof(x: number, y: number, z: number): void;
  spawnHearts(x: number, y: number, z: number): void;
  spawnAngry(x: number, y: number, z: number): void;
  isMob(e: Entity): boolean;
  hurt(e: Entity, dmg: number, kx: number, kz: number, by?: Entity | Player): void;
  retargetPet(e: Entity): void;
  tintMob(e: Entity): void;
  animateMob(e: Entity, dt: number, p: Player): void;
  placeMob(e: Entity, dt: number, yOff?: number): void;
  applyGroundMove(e: Entity, dt: number, wishX: number, wishZ: number, speed: number): MoveResult;
  clearFoe(e: Entity): void;
  startReleaseFx(e: Entity): void;
  startRecallFx(e: Entity): void;
  orbBurst(x: number, y: number, z: number, color: number, n: number): void;
  orbStarBurst(x: number, y: number, z: number, color: number): void;
  orbVol(x: number, y: number, z: number): number;
}

/** What the page has to know about the next form. */
export interface Next { form: Form; level: boolean; shards: number; have: number; ready: boolean }

const clampInt = (v: unknown, lo: number, hi: number, or: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, Math.floor(v))) : or);

export class Pets {
  list: Pet[] = [];
  /** the ones standing in the world */
  private live = new Map<Pet, Entity>();
  /** called out just now: they come out of an orb with a flash */
  private fresh = new Set<Pet>();
  private ids = 0;
  private t = 0;
  private lastDim = '';
  readonly move: Mover;
  readonly ray: Ray;
  readonly carp: Carp;
  readonly owl: Owl;
  readonly fluff: Fluff;
  readonly block: Block;
  readonly fox: Fox;
  readonly whale: Whale;
  readonly home: Home;
  readonly skills: Skills;
  /** the dice (tests load them) */
  luck: () => number = Math.random;
  /** something on the page changed */
  onChange: () => void = () => {};
  /** days since the world began, with the time of day as the fraction (0.5 = sunset) */
  clock: () => number = () => 0.25;
  /** the name of the place you are in now (a text of the game) */
  placeNow: () => string = () => '';
  /** an orb is closing on one of these: its card will be wanted in a moment */
  onHeld: (sp: string) => void = () => {};
  /** may pets come into the rift you are in? (only a cleared one) */
  riftOpen: () => boolean = () => false;
  /** open a cat's bag on the screen */
  onBag: (p: Pet, bag: ChestState) => void = () => {};

  constructor(private h: PetHost) {
    this.move = new Mover(h, this);
    this.ray = new Ray(h, this);
    this.carp = new Carp(h, this);
    this.owl = new Owl(h, this);
    this.fluff = new Fluff(h, this);
    this.block = new Block(h, this);
    this.fox = new Fox(h, this);
    this.whale = new Whale(h, this);
    this.home = new Home(h, this);
    this.skills = new Skills(h, this);
  }

  // --- who is who ---------------------------------------------------------------------

  species(p: Pet): Species { return speciesOf(p.sp); }
  form(p: Pet): Form { return speciesOf(p.sp).forms[p.form]; }
  /** its own name, or what it is */
  nameOf(p: Pet): Msg | string { return p.name ?? m(this.form(p).name); }
  /** sprite of its face in the glass */
  icon(p: Pet): string { return `mob_catcher_filled_${speciesOf(p.sp).forms.length > 1 ? this.form(p).name.toLowerCase().replace(/ /g, '_') : this.form(p).kind ?? 'zombie'}`; }
  entity(p: Pet): Entity | null { const e = this.live.get(p); return e && !e.dead ? e : null; }
  health(p: Pet): number { return Math.max(0, this.entity(p)?.hp ?? p.hp); }
  /** at its bed, or on its way there: not with you */
  atHome(p: Pet): boolean { return !!p.home && !p.out && !p.rest; }
  full(): boolean { return this.list.length >= MAX_PETS; }
  /** The first of a species that is up and about, not told to stay, from a level or form on. */
  along(sp: string, level = 1, form = 0, sat = false): Entity | null {
    for (const [p, e] of this.live) if (p.sp === sp && p.lvl >= level && p.form >= form && !e.dead && (sat || !e.sitting) && !this.atHome(p)) return e;
    return null;
  }

  next(p: Pet): Next | null {
    const form = speciesOf(p.sp).forms[p.form + 1];
    if (!form) return null;
    const inv = this.h.player?.inventory, shards = this.h.player?.mode === 'creative' ? 0 : form.shards ?? 0;
    const glass = registryId('tide_glass', -1);
    const have = inv ? Math.max(inv.count(RIFT_SHARD), glass > 0 ? inv.count(glass) : 0) : 0;
    const level = p.lvl >= form.level;
    return { form, level, shards, have, ready: level && have >= shards };
  }

  // --- getting them -----------------------------------------------------------------------

  /** A new pet on the page, at home and healthy. Null when the page is full or
   *  the species has no body yet. `pets.add('eaves_ray')`, `pets.add('spider', 15)`. */
  add(species: string, level = 1, more: Partial<Omit<PetData, 'bag'>> = {}): Pet | null {
    if ((this.full() && !speciesOf(species).boss) || !playable(species) || (speciesOf(species).forms.length === 1 && !CAPTURABLE.has(species))) return null;
    const lvl = clampInt(level, 1, MAX_LEVEL, 1);
    const p: Pet = { id: ++this.ids, sp: species, form: lvl >= 10 && speciesOf(species).forms.length > 1 ? 1 : 0, lvl, xp: 0, hp: petHealth(species, lvl), met: this.now(), ...more };
    this.list.push(p);
    this.onChange();
    return p;
  }

  /** The day and the place. (A shared world counts no days: its clock runs in the millions.) */
  private now(): { d: number; p: string } { const d = Math.floor(this.clock()) + 1; return { d: d > 1e5 ? 0 : d, p: this.placeNow() }; }

  /** An orb closed on this one. */
  caught(e: Entity): Pet | null {
    this.onHeld(speciesFor(e.kind as string));
    return this.add(speciesFor(e.kind as string), 1, { nu: true, ...(e.variant ? { v: e.variant } : {}) });
  }

  /** The orb is home again with someone in it: show who. It stays on the pet page
   *  until it is called out. */
  settle(p: Pet): void {
    const fresh = !this.list.some((o) => o !== p && o.sp === p.sp);
    this.unseen++; delete p.nu;
    if (this.onCaught) this.onCaught(p, fresh, !!speciesOf(p.sp).boss);
    else this.h.onToast?.(m('Captured {mob}! It waits on your pet page.', { mob: this.nameOf(p) }));
  }
  onCaught: ((p: Pet, fresh: boolean, boss: boolean) => void) | null = null;
  /** caught since the page was last open */
  unseen = 0;
  private told = false;

  /** Orbs with a creature inside, from older saves: each becomes a pet. */
  openOrbs(inv: Inventory): void {
    for (let i = 0; i < inv.slots.length; i++) {
      const s = inv.slots[i];
      if (s?.id === I.MOB_CATCHER_FILLED && s.mob && this.add(speciesFor(s.mob))) inv.slots[i] = null;
    }
  }

  // --- in and out ---------------------------------------------------------------------------

  /** Why it can't come out now, or null. */
  refuse(p: Pet): Msg | null {
    if (p.rest) return m('It is resting. Give it a few minutes.');
    if (this.h.world.dimension === RIFT && !this.riftOpen()) return m('Pets wait outside while you are in a rift.');
    const out = this.list.filter((o) => o.out && o !== p);
    if (out.length >= MAX_OUT) return m('Three pets come along at most. Call one back first.');
    if (speciesOf(p.sp).boss && out.filter((o) => speciesOf(o.sp).boss).length >= MAX_BOSS) return m('Only one boss pet comes along at a time.');
    return null;
  }

  callOut(p: Pet): Msg | null {
    const no = p.out ? null : this.refuse(p);
    if (no || p.out) return no;
    const e = this.entity(p); // (from its bed)
    if (e) { p.hp = e.hp; this.leave(p, e); }
    p.out = true;
    p.stay = false;
    delete p.at;
    this.fresh.add(p);
    this.t = 1; // look for room at once
    this.onChange();
    return null;
  }

  /** Stay here, or follow again. */
  hold(p: Pet): void {
    const e = this.entity(p);
    if (!e || !p.out) return;
    e.sitting = p.stay = !e.sitting;
    e.mx.act = '';
    if (e.sitting) e.target = null;
    this.onChange();
  }

  callBack(p: Pet): void {
    const e = this.entity(p);
    p.out = false;
    if (e) {
      p.hp = e.hp;
      if (this.h.player?.riding === e) this.h.player.dismount(true);
      this.leave(p, e);
      this.h.startRecallFx(e);
      this.h.audio.play('orbRecall', this.h.orbVol(e.pos.x, e.pos.y, e.pos.z));
    }
    this.onChange();
  }

  rename(p: Pet, name: string): void {
    const s = name.replace(/[\u0000-\u001f]/g, '').trim().slice(0, 16);
    if (s) p.name = s; else delete p.name;
    this.onChange();
  }

  /** Set it free, for good. What it carries is handed over first; without room for that it stays. */
  release(p: Pet): boolean {
    const e = this.entity(p), me = this.h.player;
    if (me && !this.fluff.empty(p, me.inventory)) { this.h.onToast?.(m('Make room in your bag first: it still carries your things.')); return false; }
    if (e) {
      if (this.h.player?.riding === e) this.h.player.dismount(true);
      this.h.spawnHearts(e.pos.x, e.pos.y + e.box.h, e.pos.z);
      this.h.spawnPoof(e.pos.x, e.pos.y + e.box.h * 0.5, e.pos.z);
      this.leave(p, e);
    }
    this.fresh.delete(p);
    this.list.splice(this.list.indexOf(p), 1);
    this.onChange();
    return true;
  }

  /** Give it a place at a pet bed, or take that away again (null). */
  settleAt(p: Pet, at: Spot | null): Msg | null {
    if (at && !p.home && this.list.filter((o) => o.home).length >= MAX_HOME) return m('Eight pets live at home at most.');
    const e = this.entity(p), was = this.atHome(p);
    if (at) p.home = at; else delete p.home;
    if (at) p.gift ??= Math.floor(this.clock()); // (the first present comes on another morning)
    if (at && p.out) this.callBack(p);
    else if (e && was) { p.hp = e.hp; this.leave(p, e); }
    if (at) this.fresh.add(p);
    this.t = 1;
    this.onChange();
    return null;
  }

  /** Take its body out of the world. */
  private leave(p: Pet, e: Entity): void {
    this.live.delete(p);
    e.dead = true;
    e.netWhy = 'capture';
    e.target = null;
    this.h.clearFoe(e);
  }

  /** One told to stay is remembered at its place. */
  private waits(p: Pet, e: Entity, dim: string): void {
    p.stay = e.sitting;
    if (e.sitting) p.at = { x: e.pos.x, y: e.pos.y, z: e.pos.z, dim }; else delete p.at;
  }

  /** Stand it up beside the player; false when there is no room yet. */
  private arrive(p: Pet): boolean {
    const h = this.h, me = h.player;
    if (!me || me.dead) return false;
    const f = this.form(p);
    let at = null;
    if (this.atHome(p)) {
      if (!(at = this.home.door(p))) return false;
    } else if (p.stay && p.at) {
      if (p.at.dim !== h.world.dimension || !h.keeper.ready(p.at.x, p.at.z)) return false;
      at = p.at;
    } else if (this.floats(f.kind!)) at = this.move.room();
    else at = h.keeper.besidePlayer();
    if (!at) return false;
    const e = this.body(p, at.x, at.y, at.z);
    if (this.fresh.delete(p)) h.startReleaseFx(e);
    return true;
  }

  private body(p: Pet, x: number, y: number, z: number): Entity {
    const f = this.form(p), e = this.h.spawnMob(f.kind as MobKind, x, y, z, f.coat ?? p.v ?? 0);
    e.tamed = true;
    e.ownerName = 'player';
    e.pet = p;
    e.hp = Math.max(1, Math.min(petHealth(p.sp, p.lvl), p.hp));
    e.yaw = e.visYaw = this.h.player?.yaw ?? 0;
    e.sitting = !!p.stay && !this.atHome(p);
    if (e.shadow && this.floats(e.kind as string)) e.shadow.visible = false;
    this.live.set(p, e);
    return e;
  }
  floats(kind: string): boolean { return FLOATS.has(kind); }

  // --- moving them ---------------------------------------------------------------------------------

  /** Move this creature if it is one of ours to move; false = by its monster's own ways. */
  drive(e: Entity, dt: number): boolean {
    const p = e.pet, kind = e.kind as string;
    if (!p) {
      if (kind === 'whale_calf') { this.whale.wild(e, dt); return true; }
      return kind in BODY && kind !== 'ash_fox';
    }
    if (e.ridden) return true;
    if (this.atHome(p)) { this.home.drive(e, dt); return true; }
    switch (p.sp) {
      case 'eaves_ray': this.ray.drive(e, dt); return true;
      case 'ink_carp': this.carp.drive(e, dt); return true;
      case 'cog_owl': this.owl.drive(e, dt); return true;
      case 'fluffling': this.fluff.drive(e, dt); return true;
      case 'blocklet': this.block.drive(e, dt); return true;
      case 'ash_fox': this.fox.drive(e, dt); return true;
      case 'whale_calf': this.whale.drive(e, dt); return true;
      case 'lampwick': this.move.fly(e, dt, null, 1.3); return true;
    }
    if (HEEL.has(kind)) { this.move.walk(e, dt); return true; }
    return false;
  }
  ride(e: Entity, dt: number, fwd: number, strafe: number, yaw: number, jump: boolean): boolean {
    switch (e.pet!.sp) {
      case 'ink_carp': this.carp.ride(e, dt, fwd, strafe, yaw, jump); return false;
      case 'fluffling': this.fluff.ride(e, dt, fwd, strafe, yaw, jump); return false;
      case 'blocklet': this.block.ride(e, dt, fwd, strafe, yaw, jump); return false;
      case 'whale_calf': this.whale.ride(e, dt, fwd, strafe, yaw, jump); return false;
      default: return this.ray.ride(e, dt, fwd, strafe, yaw, jump);
    }
  }
  /** Getting off here: not into the lava. */
  mayLeave(e: Entity): boolean {
    if (e.pet?.sp !== 'whale_calf' || !this.whale.skim.over || this.h.player?.mode !== 'survival') return true;
    this.h.onToast?.(m('Not into the lava! Take it to the shore first.'));
    return false;
  }

  // --- every frame --------------------------------------------------------------------------------

  update(dt: number): void {
    const h = this.h;
    this.skills.update(dt);
    this.whale.update(dt);
    this.owl.update(dt);
    if (!this.told) { this.told = true; for (const p of [...this.list]) if (p.nu) this.settle(p); } // (the game was closed while its orb still shook)
    if (!this.list.length) return;
    this.ray.update(dt);
    this.carp.update(dt);
    this.fox.update(dt);
    this.block.update(dt);
    this.home.update(dt);
    const dim = h.world.dimension as string;
    if (dim !== this.lastDim) {
      if (this.lastDim) for (const [p, e] of [...this.live]) { p.hp = e.hp; if (!this.atHome(p)) this.waits(p, e, this.lastDim); this.leave(p, e); }
      this.lastDim = dim;
    }
    if ((this.t += dt) < 0.3) return;
    const step = Math.min(this.t, 1);
    this.t = 0;
    const me = h.player;
    for (const p of this.list) {
      const e = this.live.get(p);
      if (e) {
        if (e.dead) { this.live.delete(p); continue; }
        p.hp = e.hp;
        if (this.atHome(p)) { if (!this.home.about(p) || !h.keeper.ready(e.pos.x, e.pos.z)) this.leave(p, e); continue; }
        p.stay = e.sitting;
        const far = me ? Math.hypot(e.pos.x - me.pos.x, e.pos.z - me.pos.z) : 0;
        // left behind: it comes again beside you, or waits in its orb until you are near
        if (!e.ridden && ((!e.sitting && far > 44) || !h.keeper.ready(e.pos.x, e.pos.z))) { this.waits(p, e, dim); this.leave(p, e); }
        continue;
      }
      if (p.rest) {
        p.rest = Math.max(0, p.rest - step);
        if (!p.rest) { delete p.rest; p.hp = petHealth(p.sp, p.lvl); h.onToast?.(m('{mob} is rested and ready.', { mob: this.nameOf(p) })); this.onChange(); }
      } else {
        p.hp = Math.min(petHealth(p.sp, p.lvl), p.hp + step * 0.4);
        if ((p.out || this.home.about(p)) && (dim !== RIFT || this.riftOpen())) this.arrive(p);
      }
    }
  }

  // --- fighting and growing ---------------------------------------------------------------------------

  /** A monster was beaten: those that fought beside you learn from it. */
  killed(e: Entity, hostile: boolean, health: number): void {
    if (!hostile || e.pet || !this.live.size) return;
    let ours = e.fought;
    for (const [p, o] of this.live) ours ||= o.target === e && !this.atHome(p);
    if (ours) this.reward(xpOf(health));
  }

  /** Experience for every pet that is out and beside you (rifts give it too,
   *  where the pets wait outside: `all` counts those as well). */
  reward(xp: number, all = false): void {
    const me = this.h.player;
    for (const p of this.list) {
      const e = this.entity(p);
      if (all ? p.out : e && !e.sitting && !this.atHome(p) && me && Math.hypot(e.pos.x - me.pos.x, e.pos.z - me.pos.z) < 32) this.gain(p, xp);
    }
  }

  gain(p: Pet, xp: number): void {
    if (p.lvl >= MAX_LEVEL) return;
    p.xp += xp;
    let up = 0;
    while (p.lvl < MAX_LEVEL && p.xp >= xpFor(p.lvl)) { p.xp -= xpFor(p.lvl); p.lvl++; up++; }
    if (p.lvl >= MAX_LEVEL) p.xp = 0;
    if (up) this.levelled(p, up);
    this.onChange();
  }

  private levelled(p: Pet, up: number): void {
    const h = this.h, e = this.entity(p), more = petHealth(p.sp, p.lvl) - petHealth(p.sp, p.lvl - up);
    if (e) {
      e.hp += more;
      const glow = ORB_GLOW[e.kind as string] ?? ORB_IDLE_GLOW;
      h.orbBurst(e.pos.x, e.pos.y + 0.1, e.pos.z, glow, 10);
      particles.capture(e.pos.x, e.pos.y + e.box.h * 0.5, e.pos.z, 10);
      h.audio.play('level', 0.6 * h.orbVol(e.pos.x, e.pos.y, e.pos.z));
    } else p.hp += more;
    const s = speciesOf(p.sp);
    h.onToast?.(m('{mob} is now level {n}', { mob: this.nameOf(p), n: p.lvl }));
    if (s.skill && p.lvl >= SKILL_LEVEL && p.lvl - up < SKILL_LEVEL) h.onToast?.(s.skill);
    // the second form comes by itself, the last one is asked for on the page
    const f = s.forms[p.form + 1];
    if (f && !f.shards && p.lvl >= f.level) this.change(p);
    else if (f && p.lvl >= f.level) h.onToast?.(m('{mob} can take its last form. See the pet page.', { mob: this.nameOf(p) }));
  }

  /** Into the next form, paying for it. False when something is missing. */
  evolve(p: Pet): boolean {
    const n = this.next(p), inv = this.h.player?.inventory;
    if (!n?.ready || !inv) return false;
    if (n.shards) {
      const id = inv.count(RIFT_SHARD) >= n.shards ? RIFT_SHARD : registryId('tide_glass', -1);
      for (let i = 0; i < n.shards; i++) inv.removeOne(id);
    }
    this.change(p);
    return true;
  }

  private change(p: Pet): void {
    const h = this.h, was = this.nameOf(p), old = this.entity(p);
    p.form++;
    p.hp = petHealth(p.sp, p.lvl);
    if (old) {
      const { x, y, z } = old.pos, sit = old.sitting;
      this.leave(p, old);
      const e = this.body(p, x, y, z);
      e.sitting = sit;
      h.orbStarBurst(x, y + 0.3, z, ORB_GLOW[e.kind as string] ?? ORB_IDLE_GLOW);
      h.orbBurst(x, y + 0.3, z, 0xffffff, 14);
      this.ray.grow(e);
    }
    h.audio.play('level');
    h.onToast?.(m('{mob} grew into a {form}!', { mob: was, form: m(this.form(p).name) }));
    this.onChange();
  }

  /** Its health ran out: back into the orb for five minutes, never lost. */
  beaten(e: Entity): void {
    const p = e.pet!, h = this.h;
    if (h.player?.riding === e) h.player.dismount(true);
    p.out = false;
    p.hp = 0;
    p.rest = REST;
    this.leave(p, e);
    h.startRecallFx(e);
    h.audio.play('orbRecall', h.orbVol(e.pos.x, e.pos.y, e.pos.z));
    h.onToast?.(m('{mob} is worn out. It rests for five minutes.', { mob: this.nameOf(p) }));
    this.onChange();
  }

  // --- by hand -----------------------------------------------------------------------------------------

  /** Pressed with something in hand: null = the usual stay / follow. */
  press(e: Entity, held: number): 'mount' | 'sit' | null {
    switch (this.pressLabel(e, held)) {
      case 'Ride': return 'mount';
      case 'Open Bag': this.openBag(e.pet!); return 'sit';
      case 'Listen': this.owl.ask(e); return 'sit';
      case 'Pat': this.home.pat(e); return 'sit';
      case 'Cook': this.skills.cook(e); return 'sit';
      case 'Blast': return this.skills.blast(e) ? 'sit' : null;
    }
    return null;
  }
  pressLabel(e: Entity, held: number): 'Ride' | 'Blast' | 'Open Bag' | 'Listen' | 'Pat' | 'Cook' | null {
    const p = e.pet!;
    if (p.sp === 'fluffling' && p.form && (p.form === 1 || this.h.player?.sneaking || this.atHome(p))) return 'Open Bag';
    if (this.skills.cooks(e, held)) return 'Cook';
    if (this.atHome(p)) return 'Pat';
    if (this.rideable(e)) return this.h.player?.sneaking ? null : 'Ride';
    if (p.sp === 'cog_owl' && p.form === 2 && !this.h.player?.sneaking) return 'Listen';
    return this.skills.blastReady(e, held) ? 'Blast' : null;
  }
  openBag(p: Pet): void { const b = this.fluff.bag(p); if (b) this.onBag(p, b); }
  rideable(e: Entity): boolean {
    const p = e.pet;
    return !!p && !this.atHome(p) && (p.sp === 'whale_calf' ? p.form > 0 : p.form === 2 && (p.sp === 'eaves_ray' || p.sp === 'ink_carp' || p.sp === 'fluffling' || p.sp === 'blocklet'));
  }
  /** What is left of a ridden pet's flight, slide or dive, 0..1, or null. */
  air(): number | null {
    const p = this.h.player?.riding?.pet;
    if (!p || p.sp === 'fluffling' || p.sp === 'blocklet') return null;
    if (p.sp === 'eaves_ray') return this.ray.air / RIDE_AIR;
    const left = (p.sp === 'ink_carp' ? this.carp : this.whale).skim.left;
    return left < 0.99 ? left : null;
  }
  /** Said when you get on. */
  rideHint(e: Entity): Msg {
    switch (e.pet?.sp) {
      case 'ink_carp': return m('It skims over water and slides on land for a while. Jump to leap, sneak to get off.');
      case 'fluffling': case 'blocklet': return m('It runs where you look. Jump to leap, sneak to get off.');
      case 'whale_calf': return e.pet.form === 2 ? m('It swims through lava. Look down to dive, jump to rise.') : m('It swims over lava. Jump to leap, sneak on the shore to get off.');
      default: return m('It flies where you look. Jump to climb, sneak to get off.');
    }
  }

  /** Rows for the strip on the screen. */
  status(): { kind: string; hp: number; maxHp: number; sitting: boolean; fighting: boolean; name: Msg; icon: string }[] {
    return this.list.filter((p) => this.entity(p) && !this.atHome(p)).map((p) => {
      const e = this.entity(p)!;
      return { kind: e.kind as string, hp: Math.max(0, e.hp), maxHp: petHealth(p.sp, p.lvl), sitting: e.sitting, fighting: !!e.target && !e.target.dead, name: m('{mob} {n}', { mob: this.nameOf(p), n: p.lvl }), icon: this.icon(p) };
    });
  }

  /** Give yourself rift shards (what a rift pays out). */
  giveShards(n: number): void {
    const me = this.h.player;
    if (!me || n <= 0) return;
    const left = me.inventory.add(RIFT_SHARD, n);
    if (left > 0) this.h.spawnDrop(me.pos.x, me.pos.y + 1, me.pos.z, RIFT_SHARD, left);
  }

  // --- saving -----------------------------------------------------------------------------------------------

  /** They travel in the save's list of creatures, first in it: a server keeps
   *  that list as it is, with every field, but only so many of them. */
  save(): PetSave[] {
    const me = this.h.player;
    return this.list.map((p) => {
      const e = this.entity(p), at = e?.pos ?? me?.pos ?? { x: 0, y: 0, z: 0 }, hp = Math.max(0, Math.round((e?.hp ?? p.hp) * 10) / 10);
      const at0 = this.atHome(p) ? null : e ? (e.sitting ? { x: e.pos.x, y: e.pos.y, z: e.pos.z, dim: this.lastDim } : null) : p.out && p.stay ? p.at : null;
      const pg: PetData = {
        sp: p.sp, form: p.form, lvl: p.lvl, xp: p.xp, hp, ...(p.name ? { name: p.name } : {}), ...(p.v ? { v: p.v } : {}),
        ...(p.out ? { out: true } : {}), ...(at0 ? { stay: true, at: at0 } : {}), ...(p.rest ? { rest: Math.ceil(p.rest) } : {}),
        ...(p.home ? { home: { ...p.home } } : {}), ...(p.gift ? { gift: p.gift } : {}), ...(p.nu ? { nu: true } : {}), ...(p.met ? { met: { ...p.met } } : {}),
      };
      const bag = Fluff.save(p);
      if (bag) pg.bag = bag;
      return { kind: this.form(p).kind ?? p.sp, x: at.x, y: at.y, z: at.z, hp: Math.max(1, hp), sitting: false, pg };
    });
  }

  /** Take the pets out of a save's creatures; what is left belongs to the keeper.
   *  Monsters caught before there was a pet page get their place on it. */
  load(saved: PetSave[]): PetSave[] {
    const rest: PetSave[] = [], spot = (a: Spot | undefined): Spot | null => (a && [a.x, a.y, a.z].every(Number.isFinite) ? { x: a.x, y: a.y, z: a.z, dim: a.dim === 'nether' ? 'nether' : 'overworld' } : null);
    for (const s of saved) {
      const g = s?.pg;
      if (g && typeof g === 'object') {
        if (typeof g.sp !== 'string' || !playable(g.sp)) continue;
        const forms = speciesOf(g.sp).forms.length;
        if (forms === 1 && !CAPTURABLE.has(g.sp)) continue;
        const at = g.stay ? spot(g.at) : null, home = spot(g.home), bag = Fluff.load(g.bag);
        const lvl = clampInt(g.lvl, 1, MAX_LEVEL, 1), r = clampInt(g.rest, 0, REST, 0);
        this.list.push({
          id: ++this.ids, sp: g.sp, form: clampInt(g.form, 0, forms - 1, 0), lvl, xp: clampInt(g.xp, 0, xpFor(lvl), 0),
          hp: Math.max(0, Math.min(petHealth(g.sp, lvl), Number.isFinite(g.hp) ? g.hp : petHealth(g.sp, lvl))),
          ...(typeof g.name === 'string' && g.name.trim() ? { name: g.name.trim().slice(0, 16) } : {}),
          ...(Number.isInteger(g.v) ? { v: g.v } : {}), ...(r ? { rest: r } : {}),
          ...(g.out && !r ? { out: true } : {}), ...(g.out && !r && at ? { stay: true, at } : {}),
          ...(home && this.list.filter((o) => o.home).length < MAX_HOME ? { home } : {}), ...(Number.isInteger(g.gift) ? { gift: g.gift } : {}), ...(g.nu ? { nu: true } : {}), ...(g.met && Number.isInteger(g.met.d) && typeof g.met.p === 'string' ? { met: { d: g.met.d, p: g.met.p.slice(0, 40) } } : {}), ...(bag ? { bag } : {}),
        });
      } else if (s && CAPTURABLE.has(s.kind) && !s.tame) {
        const p: Pet = { id: ++this.ids, sp: speciesFor(s.kind), form: 0, lvl: 1, xp: 0, hp: petHealth(speciesFor(s.kind), 1), ...(s.v ? { v: s.v } : {}) };
        this.list.push(p);
        if (this.list.filter((o) => o.out).length < MAX_OUT) p.out = true;
      } else rest.push(s);
    }
    this.onChange();
    return rest;
  }
}
