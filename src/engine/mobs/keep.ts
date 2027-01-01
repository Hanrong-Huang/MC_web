// Animals that are yours stay in the world. Wild creatures come and go with
// distance, but anything tamed, fed, bred, saddled, shorn or milked is kept:
// it is written into the save, waits as a plain record while its chunk (or its
// whole dimension) is out of play, and stands up again where it was left.
// Companions that follow you come along through a portal or a long teleport.

import type { World } from '../World';
import { RIFT } from '../../rifts/ids';
import type { Player } from '../Player';
import type { Entity, MobKind } from '../EntityManager';
import { B, isSolid, isWet } from '../Blocks';

/** One kept creature as the save file has it. */
export interface PetSave {
  kind: string; x: number; y: number; z: number; hp: number; sitting: boolean;
  /** coat / size variant */
  v?: number;
  /** 'nether' when it waits there (absent = the Overworld) */
  dim?: string;
  /** befriended by nobody in particular (a camel), or only fed (farm animals) */
  tame?: 'mine' | 'any' | 'no';
  saddle?: boolean; armor?: number; shorn?: boolean;
  /** seconds until a baby has grown */
  baby?: number;
  /** a pet from the pet page (pets/Pets.ts) */
  pg?: import('../pets/Pets').PetData;
}

interface Host {
  world: World; player: Player | null; entities: Entity[]; net: unknown;
  isMob(e: Entity): boolean;
  known(kind: string): boolean;
  fullHp(e: Entity): number;
  spawnMob(kind: MobKind, x: number, y: number, z: number, variant?: number): Entity;
  setBaby(e: Entity, baby: boolean): void;
  saddleHorse(e: Entity): void; saddleStrider(e: Entity): void; armorHorse(e: Entity, tier: number): void;
  clearFoe(e: Entity): void;
}

/** Tame animals that stay where you leave them instead of trotting after you. */
const STAYS = new Set<string>(['horse', 'camel', 'strider', 'wavestrider']);
/** More than this many kept creatures and the longest-waiting are let go. */
const MAX_KEPT = 240;

export class Keeper {
  /** kept creatures that are out of play just now */
  parked: PetSave[] = [];
  private t = 0;
  private lastDim = '';
  constructor(private h: Host) {}

  /** Does this one survive distance and saving? (Shared worlds keep only your own.) */
  keeps(e: Entity): boolean {
    if (!this.h.isMob(e) || e.dead || e.remote || e.pet) return false; // (the pet page keeps its own)
    return this.h.net ? e.tamed && e.ownerName === 'player' : e.tamed || e.kept;
  }
  /** Follows its owner about (rather than waiting where it is). */
  follows(e: Entity): boolean { return e.tamed && e.ownerName === 'player' && !e.sitting && !STAYS.has(e.kind as string); }

  record(e: Entity, dim: string = this.h.world.dimension): PetSave {
    return {
      kind: e.kind as string, x: e.pos.x, y: e.pos.y, z: e.pos.z, hp: e.hp, sitting: e.sitting,
      ...(e.variant ? { v: e.variant } : {}), ...(dim === 'nether' ? { dim } : {}),
      ...(e.tamed && e.ownerName === 'player' ? {} : { tame: e.tamed ? 'any' as const : 'no' as const }),
      ...(e.saddled ? { saddle: true } : {}), ...(e.armorTier ? { armor: e.armorTier } : {}), ...(e.sheared ? { shorn: true } : {}),
      ...(e.baby ? { baby: Math.max(1, e.growT) } : {}),
    };
  }

  /** Everything the save should hold. */
  save(): PetSave[] {
    return [...this.h.entities.filter((e) => this.keeps(e)).map((e) => this.record(e)), ...this.parked.map((s) => ({ ...s }))];
  }

  /** From a save: those in loaded country stand up at once, the rest wait. */
  load(list: PetSave[]): void {
    for (const s of list) {
      if (!s || !this.h.known(s.kind) || ![s.x, s.y, s.z].every(Number.isFinite)) continue;
      if (this.inPlay(s)) this.wake(s); else this.parked.push({ ...s });
    }
  }

  ready(x: number, z: number): boolean { return !!this.h.world.getChunk(Math.floor(x / 16), Math.floor(z / 16))?.ready; }
  private inPlay(s: PetSave): boolean { return (s.dim ?? 'overworld') === this.h.world.dimension && this.ready(s.x, s.z); }

  private wake(s: PetSave, at: { x: number; y: number; z: number } = s): Entity {
    const h = this.h;
    const e = h.spawnMob(s.kind as MobKind, at.x, at.y, at.z, Number.isInteger(s.v) ? s.v : 0);
    if (s.tame !== 'no') { e.tamed = true; e.ownerName = s.tame === 'any' ? null : 'player'; }
    e.kept = true;
    e.sitting = !!s.sitting;
    if (s.saddle && !e.saddled) { if (e.kind === 'strider') h.saddleStrider(e); else h.saddleHorse(e); }
    if (s.armor && e.armorTier === 0) h.armorHorse(e, s.armor);
    e.sheared = !!s.shorn;
    if (s.baby) { h.setBaby(e, true); e.growT = s.baby; }
    e.hp = Math.max(1, Math.min(h.fullHp(e), Number.isFinite(s.hp) ? s.hp : 1e9));
    e.target = null;
    return e;
  }

  /** Take a live creature out of play, remembering it. */
  private park(e: Entity, dim: string): void {
    this.parked.push(this.record(e, dim));
    if (this.parked.length > MAX_KEPT) this.parked.shift();
    e.dead = true;
    this.h.clearFoe(e);
  }

  /** Room to stand beside the player, or null while they fly, swim or fall. */
  besidePlayer(w = 0.6): { x: number; y: number; z: number } | null {
    const p = this.h.player, wd = this.h.world;
    if (!p || p.dead || !p.onGround || p.flying) return null;
    const ok = (x: number, y: number, z: number): boolean => {
      if (!isSolid(wd.getBlock(x, y - 1, z))) return false;
      for (let k = 0; k < 2; k++) { const id = wd.getBlock(x, y + k, z); if (isSolid(id) || isWet(id) || id === B.LAVA || id === B.FIRE || id === B.CACTUS) return false; }
      return true;
    };
    const cx = Math.floor(p.pos.x), cy = Math.floor(p.pos.y + 0.1), cz = Math.floor(p.pos.z), a0 = Math.random() * 6.28;
    for (const r of w > 1 ? [2, 1] : [1.6, 2.4, 1]) {
      for (let i = 0; i < 8; i++) {
        const a = a0 + i * 0.785, x = cx + Math.round(Math.cos(a) * r), z = cz + Math.round(Math.sin(a) * r);
        for (const dy of [0, 1, -1]) if (ok(x, cy + dy, z)) return { x: x + 0.5, y: cy + dy + 0.01, z: z + 0.5 };
      }
    }
    return ok(cx, cy, cz) ? { x: p.pos.x, y: cy + 0.01, z: p.pos.z } : null;
  }

  /** Called every frame before the creatures move. */
  update(dt: number): void {
    const h = this.h, dim = h.world.dimension;
    if (dim !== this.lastDim) {
      if (this.lastDim) this.moved(this.lastDim);
      this.lastDim = dim;
    }
    if ((this.t += dt) < 0.4) return;
    this.t = 0;
    for (const e of h.entities) if (this.keeps(e) && !e.ridden && !this.ready(e.pos.x, e.pos.z)) this.park(e, dim);
    if (!this.parked.length) return;
    const wait: PetSave[] = [];
    for (const s of this.parked) {
      if (this.inPlay(s)) { this.wake(s); continue; }
      const mine = !s.tame && !s.sitting && !STAYS.has(s.kind);
      const at = mine && (s.dim ?? 'overworld') === dim ? this.besidePlayer() : null;
      if (at) this.wake(s, at); else wait.push(s);
    }
    this.parked = wait;
  }

  /** The player changed dimension: companions at heel come along, kept animals
   *  wait behind, and nothing else crosses over. */
  private moved(from: string): void {
    const to = this.h.world.dimension;
    for (const e of this.h.entities) {
      if (e.dead || e.remote || !this.h.isMob(e)) continue;
      if (!this.keeps(e)) { if (!this.h.net) { e.dead = true; this.h.clearFoe(e); } continue; }
      // (waiting in the new dimension at no particular place: they join you as soon as you stand somewhere)
      if (this.follows(e) && to !== RIFT) { e.pos = { x: 1e7, y: 100, z: 1e7 }; this.park(e, to); } else this.park(e, from);
    }
  }
}
