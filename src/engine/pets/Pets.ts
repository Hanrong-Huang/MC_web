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
import type { Keeper, PetSave } from '../mobs/keep';
import { ORB_GLOW, ORB_IDLE_GLOW } from '../CatcherOrb';
import { particles } from '../gfx/Particles';
import { RIFT } from '../../rifts/ids';
import {
  MAX_BOSS, MAX_LEVEL, MAX_OUT, MAX_PETS, REST, RIDE_AIR, SKILL_LEVEL, petHealth, playable, speciesFor, speciesOf, xpFor, xpOf, type Form, type Species,
} from './data';
import { RIFT_SHARD } from './items';
import { Ray } from './ray';
import { Skills } from './skills';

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
  at?: { x: number; y: number; z: number; dim: string };
  /** seconds left to rest after being beaten */
  rest?: number;
}
export interface Pet extends PetData { id: number }

export interface PetHost {
  world: World; player: Player | null; audio: AudioEngine; entities: Entity[]; mobList: Entity[]; net: unknown; keeper: Keeper;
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
  readonly ray: Ray;
  readonly skills: Skills;
  /** the dice (tests load them) */
  luck: () => number = Math.random;
  /** something on the page changed */
  onChange: () => void = () => {};

  constructor(private h: PetHost) { this.ray = new Ray(h, this); this.skills = new Skills(h, this); }

  // --- who is who ---------------------------------------------------------------------

  species(p: Pet): Species { return speciesOf(p.sp); }
  form(p: Pet): Form { return speciesOf(p.sp).forms[p.form]; }
  /** its own name, or what it is */
  nameOf(p: Pet): Msg | string { return p.name ?? m(this.form(p).name); }
  /** sprite of its face in the glass */
  icon(p: Pet): string { return p.sp === 'eaves_ray' ? `mob_catcher_filled_${['eaves_ray', 'soaring_ray', 'roofback_ray'][p.form]}` : `mob_catcher_filled_${this.form(p).kind ?? 'zombie'}`; }
  entity(p: Pet): Entity | null { const e = this.live.get(p); return e && !e.dead ? e : null; }
  health(p: Pet): number { return Math.max(0, this.entity(p)?.hp ?? p.hp); }
  full(): boolean { return this.list.length >= MAX_PETS; }
  /** The first of a species that is up and about, not told to stay, from a level or form on. */
  along(sp: string, level = 1, form = 0): Entity | null {
    for (const [p, e] of this.live) if (p.sp === sp && p.lvl >= level && p.form >= form && !e.dead && !e.sitting) return e;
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
  add(species: string, level = 1, more: Partial<PetData> = {}): Pet | null {
    if ((this.full() && !speciesOf(species).boss) || !playable(species) || (speciesOf(species).forms.length === 1 && !CAPTURABLE.has(species))) return null;
    const lvl = clampInt(level, 1, MAX_LEVEL, 1);
    const p: Pet = { id: ++this.ids, sp: species, form: lvl >= 10 && speciesOf(species).forms.length > 1 ? 1 : 0, lvl, xp: 0, hp: petHealth(lvl), ...more };
    this.list.push(p);
    this.onChange();
    return p;
  }

  /** An orb closed on this one. */
  caught(e: Entity): Pet | null {
    return this.add(speciesFor(e.kind as string), 1, e.variant ? { v: e.variant } : {});
  }

  /** The orb clicked shut: say so, and let the pet out if there is room beside you. */
  settle(p: Pet): void {
    const out = this.refuse(p) === null;
    if (out) this.callOut(p);
    this.h.onToast?.(m(out ? 'Captured {mob}! It comes along with you.' : 'Captured {mob}! It waits on your pet page.', { mob: this.nameOf(p) }));
  }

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
    if (this.h.world.dimension === RIFT) return m('Pets wait outside while you are in a rift.');
    const out = this.list.filter((o) => o.out && o !== p);
    if (out.length >= MAX_OUT) return m('Three pets come along at most. Call one back first.');
    if (speciesOf(p.sp).boss && out.filter((o) => speciesOf(o.sp).boss).length >= MAX_BOSS) return m('Only one boss pet comes along at a time.');
    return null;
  }

  callOut(p: Pet): Msg | null {
    const no = p.out ? null : this.refuse(p);
    if (no || p.out) return no;
    p.out = true;
    p.stay = false;
    delete p.at;
    this.fresh.add(p);
    this.t = 1; // look for room at once
    this.onChange();
    return null;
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

  /** Set it free, for good. */
  release(p: Pet): void {
    const e = this.entity(p);
    if (e) {
      if (this.h.player?.riding === e) this.h.player.dismount(true);
      this.h.spawnHearts(e.pos.x, e.pos.y + e.box.h, e.pos.z);
      this.h.spawnPoof(e.pos.x, e.pos.y + e.box.h * 0.5, e.pos.z);
      this.leave(p, e);
    }
    this.fresh.delete(p);
    this.list.splice(this.list.indexOf(p), 1);
    this.onChange();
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
    if (p.stay && p.at) {
      if (p.at.dim !== h.world.dimension || !h.keeper.ready(p.at.x, p.at.z)) return false;
      at = p.at;
    } else if (p.sp === 'eaves_ray' || f.kind === 'phantom' || f.kind === 'emberghast' || f.kind === 'blaze') at = this.ray.room();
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
    e.hp = Math.max(1, Math.min(petHealth(p.lvl), p.hp));
    e.yaw = e.visYaw = this.h.player?.yaw ?? 0;
    e.sitting = !!p.stay;
    this.live.set(p, e);
    return e;
  }

  // --- every frame --------------------------------------------------------------------------------

  update(dt: number): void {
    const h = this.h;
    this.skills.update(dt);
    if (!this.list.length) return;
    this.ray.update(dt);
    const dim = h.world.dimension as string;
    if (dim !== this.lastDim) {
      if (this.lastDim) for (const [p, e] of [...this.live]) { p.hp = e.hp; this.waits(p, e, this.lastDim); this.leave(p, e); }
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
        p.stay = e.sitting;
        const far = me ? Math.hypot(e.pos.x - me.pos.x, e.pos.z - me.pos.z) : 0;
        // left behind: it comes again beside you, or waits in its orb until you are near
        if (!e.ridden && ((!e.sitting && far > 44) || !h.keeper.ready(e.pos.x, e.pos.z))) { this.waits(p, e, dim); this.leave(p, e); }
        continue;
      }
      if (p.rest) {
        p.rest = Math.max(0, p.rest - step);
        if (!p.rest) { delete p.rest; p.hp = petHealth(p.lvl); h.onToast?.(m('{mob} is rested and ready.', { mob: this.nameOf(p) })); this.onChange(); }
      } else {
        p.hp = Math.min(petHealth(p.lvl), p.hp + step * 0.4);
        if (p.out && dim !== RIFT) this.arrive(p);
      }
    }
  }

  // --- fighting and growing ---------------------------------------------------------------------------

  /** A monster was beaten: those that fought beside you learn from it. */
  killed(e: Entity, hostile: boolean, health: number): void {
    if (!hostile || e.pet || !this.live.size) return;
    let ours = e.fought;
    for (const o of this.live.values()) ours ||= o.target === e;
    if (ours) this.reward(xpOf(health));
  }

  /** Experience for every pet that is out and beside you (rifts give it too,
   *  where the pets wait outside: `all` counts those as well). */
  reward(xp: number, all = false): void {
    const me = this.h.player;
    for (const p of this.list) {
      const e = this.entity(p);
      if (all ? p.out : e && !e.sitting && me && Math.hypot(e.pos.x - me.pos.x, e.pos.z - me.pos.z) < 32) this.gain(p, xp);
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
    const h = this.h, e = this.entity(p), more = petHealth(p.lvl) - petHealth(p.lvl - up);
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
    p.hp = petHealth(p.lvl);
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
    if (this.rideable(e)) return 'mount';
    return this.skills.blastReady(e, held) && this.skills.blast(e) ? 'sit' : null;
  }
  pressLabel(e: Entity, held: number): 'Ride' | 'Blast' | null {
    return this.rideable(e) ? 'Ride' : this.skills.blastReady(e, held) ? 'Blast' : null;
  }
  rideable(e: Entity): boolean { return e.pet?.sp === 'eaves_ray' && e.pet.form === 2; }
  /** Air left under a ridden pet, 0..1, or null. */
  air(): number | null { const r = this.h.player?.riding; return r?.pet ? this.ray.air / RIDE_AIR : null; }

  /** Rows for the strip on the screen. */
  status(): { kind: string; hp: number; maxHp: number; sitting: boolean; fighting: boolean; name: Msg; icon: string }[] {
    return this.list.filter((p) => this.entity(p)).map((p) => {
      const e = this.entity(p)!;
      return { kind: e.kind as string, hp: Math.max(0, e.hp), maxHp: petHealth(p.lvl), sitting: e.sitting, fighting: !!e.target && !e.target.dead, name: m('{mob} {n}', { mob: this.nameOf(p), n: p.lvl }), icon: this.icon(p) };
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
      const at0 = e ? (e.sitting ? { x: e.pos.x, y: e.pos.y, z: e.pos.z, dim: this.lastDim } : null) : p.out && p.stay ? p.at : null;
      const pg: PetData = {
        sp: p.sp, form: p.form, lvl: p.lvl, xp: p.xp, hp, ...(p.name ? { name: p.name } : {}), ...(p.v ? { v: p.v } : {}),
        ...(p.out ? { out: true } : {}), ...(at0 ? { stay: true, at: at0 } : {}), ...(p.rest ? { rest: Math.ceil(p.rest) } : {}),
      };
      return { kind: this.form(p).kind ?? p.sp, x: at.x, y: at.y, z: at.z, hp: Math.max(1, hp), sitting: false, pg };
    });
  }

  /** Take the pets out of a save's creatures; what is left belongs to the keeper.
   *  Monsters caught before there was a pet page get their place on it. */
  load(saved: PetSave[]): PetSave[] {
    const rest: PetSave[] = [];
    for (const s of saved) {
      const g = s?.pg;
      if (g && typeof g === 'object') {
        if (typeof g.sp !== 'string' || !playable(g.sp)) continue;
        const forms = speciesOf(g.sp).forms.length;
        if (forms === 1 && !CAPTURABLE.has(g.sp)) continue;
        const lvl = clampInt(g.lvl, 1, MAX_LEVEL, 1), r = clampInt(g.rest, 0, REST, 0);
        this.list.push({
          id: ++this.ids, sp: g.sp, form: clampInt(g.form, 0, forms - 1, 0), lvl, xp: clampInt(g.xp, 0, xpFor(lvl), 0),
          hp: Math.max(0, Math.min(petHealth(lvl), Number.isFinite(g.hp) ? g.hp : petHealth(lvl))),
          ...(typeof g.name === 'string' && g.name.trim() ? { name: g.name.trim().slice(0, 16) } : {}),
          ...(Number.isInteger(g.v) ? { v: g.v } : {}), ...(r ? { rest: r } : {}),
          ...(g.out && !r ? { out: true } : {}), ...(g.out && !r && g.stay && g.at && [g.at.x, g.at.y, g.at.z].every(Number.isFinite) ? { stay: true, at: { x: g.at.x, y: g.at.y, z: g.at.z, dim: g.at.dim === 'nether' ? 'nether' : 'overworld' } } : {}),
        });
      } else if (s && CAPTURABLE.has(s.kind) && !s.tame) {
        const p: Pet = { id: ++this.ids, sp: speciesFor(s.kind), form: 0, lvl: 1, xp: 0, hp: petHealth(1), ...(s.v ? { v: s.v } : {}) };
        this.list.push(p);
        if (this.list.filter((o) => o.out).length < MAX_OUT) p.out = true;
      } else rest.push(s);
    }
    this.onChange();
    return rest;
  }
}
