// Small, nobody sees you. Whoever was after you runs to where you were last,
// looks about a little and gives up. The first blow out of hiding goes deeper,
// and gives you away for a while. The great ones do sense something, and strike
// beside you.

import type { Entity, PlayerLike, RemotePlayerTarget } from '../engine/EntityManager';
import type { Player } from '../engine/Player';

const LOSE = 0.6, SEARCH = 3.2, FOUND = 4, GREAT = 60;
/** the first blow, from hiding */
export const AMBUSH = 2;

export class Unseen {
  /** seconds since you went out of sight */
  private t = 0;
  /** somebody they take for you (Double.ts) */
  decoy: RemotePlayerTarget | null = null;
  /** seconds you are still given away */
  found = 0;
  private on = false;
  private great: (e: Entity) => boolean;
  private ghost: Player;
  private near: Player;
  private spot = { x: 0, y: 0, z: 0 };
  private beside = { x: 0, y: 0, z: 0 };
  private last = { x: 0, y: 0, z: 0 };

  constructor(private p: Player, health: (e: Entity) => number) {
    this.great = (e) => health(e) >= GREAT;
    const nothing = { mode: { get: () => (this.t > LOSE + SEARCH ? 'creative' : p.mode) }, damage: { value: () => false }, applyKnockback: { value: () => undefined } };
    this.ghost = Object.create(p, { pos: { value: this.spot }, ...nothing }) as Player;
    // (a blow beside you hits only if you happen to be there)
    this.near = Object.create(p, { pos: { value: this.beside }, damage: { value: (...a: Parameters<Player['damage']>) => (Math.hypot(this.beside.x - p.pos.x, this.beside.z - p.pos.z) < 0.9 ? p.damage(...a) : false) } }) as Player;
  }

  get hidden(): boolean { return this.on && this.found <= 0; }

  update(dt: number, small: boolean): void {
    const p = this.p.pos;
    if (small !== this.on) { this.on = small; this.t = 0; this.found = 0; }
    if (!small) return;
    if (this.found > 0) { this.found -= dt; this.t = 0; }
    this.t += dt;
    if (this.t < LOSE) { this.last.x = p.x; this.last.y = p.y; this.last.z = p.z; }
    // round about the place where they lost you
    const a = Math.floor(this.t / 0.9) * 2.4, r = this.t < LOSE ? 0 : 1.6;
    this.spot.x = this.last.x + Math.cos(a) * r; this.spot.y = this.last.y; this.spot.z = this.last.z + Math.sin(a) * r;
    const u = Math.floor(this.t / 1.1) * 1.9;
    this.beside.x = p.x + Math.cos(u) * 2.2; this.beside.y = p.y; this.beside.z = p.z + Math.sin(u) * 2.2;
  }

  /** Whom this one goes for: nobody new, somebody who isn't there, or (null) you as you are. */
  seenBy(e: Entity): PlayerLike | null {
    const d = this.decoy;
    if (d && !e.tamed && this.off(e, d.pos) < 24 && (this.hidden || this.off(e, d.pos) < this.off(e, this.p.pos))) return d;
    return !this.hidden || e.tamed ? null : this.great(e) ? this.near : this.ghost;
  }
  private off(e: Entity, q: { x: number; z: number }): number { return Math.hypot(e.pos.x - q.x, e.pos.z - q.z); }
  /** Has it given up on you? */
  lost(e: Entity): boolean { return !this.decoy && this.hidden && !e.tamed && !this.great(e) && (e.state !== 'chase' || this.t > LOSE + SEARCH); }

  /** You struck somebody: how much harder. */
  struck(): number {
    if (!this.on) return 1;
    const k = this.hidden ? AMBUSH : 1;
    this.found = FOUND; this.t = 0;
    return k;
  }
}
