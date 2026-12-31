// Looks around for the book a few times a second: who stands in view, which
// pets there are, where the player is. It never works on more than a handful of
// creatures at a time and allocates nothing while nothing is new.

import type { EntityManager, Entity } from '../engine/EntityManager';
import type { Player } from '../engine/Player';
import type { World } from '../engine/World';
import type { Abilities } from '../abilities/Abilities';
import type { Rifts } from '../rifts/Rifts';
import { isLiquid, isSolid } from '../engine/Blocks';
import { LandGen } from '../engine/nether/LandGen';
import { speciesFor } from '../engine/pets/data';
import { RIFT, RIFT_IDS, RIFT_PETS, type RiftId } from '../rifts/ids';
import type { Codex } from './Codex';
import { BOSS, CREATURE, pairId, type PairId } from './data';

export interface WatchHost {
  world: World; player: Player; entities: EntityManager;
  rifts: Rifts | null; abilities: Abilities | null;
  /** the changes beaten rifts made in the world that were met (src/echoes) */
  echoes?(): readonly string[];
}
const EVERY = 0.4, FAR = 26;
/** pet species that are a boss's young */
const YOUNG = new Map<string, RiftId>(RIFT_IDS.map((r) => [RIFT_PETS[r], r]));

export class Watch {
  private t = 0;
  private pets = -1;
  private place = '';

  constructor(private book: Codex, private h: WatchHost) {}

  update(dt: number): void {
    if ((this.t += dt) < EVERY) return;
    this.t = 0;
    const { world: w, player: p } = this.h;
    this.pets_();
    this.gates();
    if (p.dead) return;
    if (w.dimension === RIFT) { this.actors(); return; }
    this.mobs();
    if (w.dimension === 'nether') this.nether();
    this.pair();
  }

  // --- creatures ----------------------------------------------------------------------------

  private mobs(): void {
    const { player: p, entities } = this.h, fx = -Math.sin(p.yaw) * Math.cos(p.pitch), fy = Math.sin(p.pitch), fz = -Math.cos(p.yaw) * Math.cos(p.pitch), ey = p.pos.y + p.eyeHeight();
    let tries = 6;
    for (const e of entities.entities) {
      const kind = e.kind as string;
      if (e.dead || e.pet || !CREATURE.has(kind)) continue;
      if (kind === 'bone_whale' && this.on(e)) this.book.met(kind);
      if (this.book.stage(kind) > 0) continue;
      const dx = e.pos.x - p.pos.x, dy = e.pos.y + e.box.h * 0.6 - ey, dz = e.pos.z - p.pos.z, d = Math.hypot(dx, dy, dz);
      if (d > FAR || (d > 2.5 && (dx * fx + dy * fy + dz * fz) / d < 0.62)) continue;
      if (this.clear(p.pos.x, ey, p.pos.z, dx, dy, dz, d)) this.book.seen(kind);
      if (--tries <= 0) return;
    }
  }
  /** standing on its back */
  private on(e: Entity): boolean { const p = this.h.player.pos; return Math.hypot(p.x - e.pos.x, p.z - e.pos.z) < 1.8 && Math.abs(p.y - e.pos.y - e.box.h) < 0.8; }

  private clear(x: number, y: number, z: number, dx: number, dy: number, dz: number, d: number): boolean {
    const w = this.h.world, n = Math.ceil(d * 1.6);
    for (let i = 1; i < n; i++) { const k = i / n; if (isSolid(w.getBlock(Math.floor(x + dx * k), Math.floor(y + dy * k), Math.floor(z + dz * k)))) return false; }
    return true;
  }

  private actors(): void {
    const run = this.h.rifts?.run, p = this.h.player.pos;
    if (!run) return;
    for (const a of run.actors.list) if (a.awake && !a.dead && Math.hypot(a.pos.x - p.x, a.my - p.y, a.pos.z - p.z) < FAR) this.book.seen(`${run.id}:${a.kind.id}`);
    const boss = BOSS[run.id], b = run.level.boss;
    if (boss && b && b.phase > 0) this.book.seen(boss);
  }

  /** What is on the pet page: who was caught, and how far each kind has grown. */
  private pets_(): void {
    const l = this.h.entities.pets.list;
    let sum = l.length;
    for (const p of l) sum += (p.form + 1) * 41 + p.id * 7;
    if (sum === this.pets) return;
    this.pets = sum;
    for (const p of l) {
      const boss = YOUNG.get(p.sp);
      if (!boss) this.book.caught(p.sp);
      for (let f = 0; f <= p.form; f++) this.book.grown(speciesFor(p.sp), f);
    }
  }

  // --- places ----------------------------------------------------------------------------------

  /** Rifts entered and beaten: Rifts.ts remembers those. */
  private gates(): void {
    const r = this.h.rifts;
    if (!r) return;
    for (const id of RIFT_IDS) {
      const k = r.progress(id);
      if (!k) continue;
      this.book.found(`rift:${id}`);
      const boss = BOSS[id];
      if (k.cleared && boss && !this.book.times(boss)) { this.book.beaten(boss); this.book.caught(boss); }
    }
    for (const id of this.h.echoes?.() ?? []) this.book.found(`echo:${id}`);
  }

  private nether(): void {
    const g = this.h.world.generator.nether, p = this.h.player.pos;
    if (!(g instanceof LandGen)) return;
    const at = g.placeAt(p.x, p.z);
    if (at === this.place) this.book.found(`nether:${at}`); // (twice in a row: not just the border)
    this.place = at;
  }

  /** Two abilities at once, in the kind of place they are made for. */
  private pair(): void {
    const a = this.h.abilities, on = a?.on, over = a?.over;
    if (!on || !over) return;
    const id = pairId(on.id, over);
    if (id && !this.book.been(`pair:${id}`) && this.suits(id, on.id)) this.book.found(`pair:${id}`);
  }
  private suits(id: PairId, first: string): boolean {
    const { world: w, player: p } = this.h, x = Math.floor(p.pos.x), y = Math.floor(p.pos.y + 0.9), z = Math.floor(p.pos.z);
    const drop = (): number => { for (let k = 1; k < 40; k++) if (isSolid(w.getBlock(x, y - k, z)) || isLiquid(w.getBlock(x, y - k, z))) return k; return 40; };
    switch (id) {
      case 'flip+rewind': { // a roof over water
        for (let k = 1; k < 26; k++) { const b = w.getBlock(x, y - k, z); if (isLiquid(b)) return true; if (isSolid(b)) return false; }
        return false;
      }
      case 'flip+brush': return first === 'brush'; // up to the underside of your own bridge
      case 'flip+shrink': return y > 78 && drop() > 8;
      case 'brush+rewind': return drop() > 14;
      case 'brush+shrink': return drop() > 8;
      case 'shrink+rewind': return w.dimension === 'nether' ? !!(w.generator.nether instanceof LandGen && w.generator.nether.city(x, z)) : w.generator.nearLandmark(x, z, 6) || w.generator.inVillage(x, z, 4);
    }
  }
}
