// The gecko: small, and every wall is a way. Walk at one and you go up it, or
// down when you look down; under a ceiling you turn over and walk on. The jump
// lets go, and whoever is below gets it on the head. Nobody sees you until then.

import { damp } from '../engine/ease';
import type { Entity, EntityManager } from '../engine/EntityManager';
import { overlapsAny, type Vec3 } from '../engine/Physics';
import type { Player } from '../engine/Player';
import type { World } from '../engine/World';
import type { Flip } from '../rifts/run/Flip';
import type { Laid } from './Laid';

const SECS = 25, CLIMB = 4.2, ASIDE = 3.4, NEAR = 0.06;
/** what a small body weighs (Player.gait), so that hanging on is really still */
const WEIGHT = 32 * (1 - 0.68 * 0.75);
/** looking down more than this means down */
const DOWN = -0.5;
/** a blow from above; it counts double while nobody has seen you */
const POUNCE = 9, LEAST = 1.1;
const SIDES: readonly { x: number; z: number }[] = [{ x: 1, z: 0 }, { x: -1, z: 0 }, { x: 0, z: 1 }, { x: 0, z: -1 }];

export interface GeckoHost {
  world: World; player: Player; entities: EntityManager; flip: Flip;
  jump(): boolean;
  foe(e: Entity): boolean;
  /** onto a wall, over to a ceiling, let go */
  step(what: 'grip' | 'over' | 'off'): void;
  pounced(e: Entity): void;
}

export class Gecko implements Laid {
  readonly secs = SECS;
  on: 'free' | 'wall' | 'roof' = 'free';
  private t = 0;
  private side = SIDES[0];
  private vy = 0;
  /** no holding on for this long */
  private off = 0;
  private jumped = true;
  /** let go at this height, on the way down */
  private from: number | null = null;
  private was: Vec3 = { x: 0, y: 0, z: 0 };
  private at: Vec3 = { x: 0, y: 0, z: 0 };
  private walked = 0;
  /** round a corner to the outside: the wall it goes to, and how long that may take */
  private round = 0;
  private lead = SIDES[0];
  /** the way the keys pointed when it went round a corner: as long as they do, on means on, round it */
  private keys: { x: number; z: number } | null = null;
  private wish = { x: 0, z: 0 };

  constructor(private h: GeckoHost) { this.keep(); }

  private keep(): void { const p = this.h.player.pos; this.was.x = p.x; this.was.y = p.y; this.was.z = p.z; }
  private solid(x: number, y: number, z: number): boolean { const p = this.h.player; this.at.x = p.pos.x + x; this.at.y = p.pos.y + y; this.at.z = p.pos.z + z; return overlapsAny(this.h.world, this.at, p.box); }
  private touches(s: { x: number; z: number }, near = NEAR): boolean { return this.solid(s.x * near, 0, s.z * near); }
  /** The body changes sides, the picture turns after it. */
  private over(up: 1 | -1): void { const { flip, player: p } = this.h; if (p.up === up) return; flip.ready = true; flip.turn(); p.vel.y = 0; }

  update(dt: number): boolean {
    const { player: p } = this.h;
    if ((this.t += dt) > SECS) return false;
    this.off = Math.max(0, this.off - dt);
    const j = this.h.jump(), press = j && !this.jumped;
    this.jumped = j;
    if (p.swimming || p.flying || p.dead) { if (this.on !== 'free') this.let(false); this.from = null; this.keep(); return true; }
    if (press && this.on !== 'free') this.let(true);
    const w = this.wish, l = Math.hypot(p.wish.x, p.wish.z);
    if (this.keys && (this.on !== 'wall' || l < 0.1 || (p.wish.x * this.keys.x + p.wish.z * this.keys.z) / l < 0.75)) this.keys = null;
    w.x = this.keys ? this.lead.x * l : p.wish.x; w.z = this.keys ? this.lead.z * l : p.wish.z;
    const look = Math.max(-1, Math.min(1, (p.pitch - DOWN) * 5));
    // the wall you walk at (the one you are on, unless another is meant more clearly)
    let best: { x: number; z: number } | null = null, most = 0.35;
    if (l > 0.1 && this.off <= 0) for (const s of SIDES) { const d = (w.x * s.x + w.z * s.z) / l + (this.on === 'wall' && s === this.side ? 0.25 : 0); if (d > most && this.touches(s)) { most = d; best = s; } }

    if (this.on === 'free') {
      this.fall();
      if (best && (look > 0.1 || !p.onGround)) this.grip(best);
      else if (this.off <= 0 && !p.onGround && p.vel.y > 0 && this.solid(0, NEAR, 0)) this.roof();
    } else if (this.on === 'roof') {
      p.gliding = false;
      if (best && look < -0.1) { this.over(1); this.grip(best); this.vy = -0.5; }
      else if (!this.solid(0, NEAR + 0.02, 0)) { // the edge of a ceiling holds you back, as crouching does on a roof
        const x = p.pos.x, z = p.pos.z;
        p.pos.y = this.was.y;
        p.pos.x = this.was.x; if (!this.solid(0, NEAR + 0.02, 0)) { p.pos.x = x; p.pos.z = this.was.z; if (!this.solid(0, NEAR + 0.02, 0)) p.pos.x = this.was.x; }
        if (p.pos.x !== x) p.vel.x = 0; if (p.pos.z !== z) p.vel.z = 0;
        if (this.solid(0, NEAR + 0.02, 0)) { p.vel.y = -2; p.onGround = true; } else this.let(false); // (the ceiling itself is gone)
      }
    }
    if (this.on === 'wall') this.climb(dt, best, look);
    this.keep();
    return true;
  }

  private grip(s: { x: number; z: number }): void {
    if (this.on !== 'wall') this.h.step('grip');
    this.on = 'wall'; this.side = s; this.from = null; this.round = 0; this.vy = Math.max(-2, Math.min(2, this.h.player.vel.y));
  }
  private roof(): void { this.on = 'roof'; this.from = null; this.over(-1); this.h.player.vel.y = -2; this.h.step('over'); }

  private climb(dt: number, best: { x: number; z: number } | null, look: number): void {
    const p = this.h.player, w = this.wish;
    if (best) { if (best !== this.side) this.round = 0; this.side = best; }
    const s = this.side;
    const into = w.x * s.x + w.z * s.z, ax = w.x - s.x * into, az = w.z - s.z * into;
    p.clearFall(); p.gliding = false;
    if (this.round > 0) { // past the edge: on to the next side of it
      this.round -= dt;
      if (this.touches(s)) this.round = 0;
      else if (this.round <= 0) { this.let(false); return; }
      else { const k = this.round < 0.27 ? 1.6 : 0; p.vel.x = this.lead.x * 3 + s.x * k; p.vel.z = this.lead.z * 3 + s.z * k; this.hold(dt, 0); return; }
    }
    if (!this.touches(s, NEAR * 2.4)) {
      const aside = Math.hypot(ax, az);
      if (this.vy > 0.5) { p.vel.y = 3.4; p.vel.x = s.x * 2.6; p.vel.z = s.z * 2.6; this.on = 'free'; this.off = 0.12; return; } // over the top
      const next = aside > 0.3 ? SIDES.find((q) => (q.x * ax + q.z * az) / aside < -0.8) : null;
      if (next) { this.lead = s; this.side = next; this.round = 0.4; this.keys = { x: ax / aside, z: az / aside }; p.vel.x = s.x * 3; p.vel.z = s.z * 3; this.hold(dt, 0); return; }
      this.let(false); return;
    }
    if (into < -0.45) { this.let(false); return; } // (walked away from it)
    const want = into > 0.2 ? CLIMB * into * look : 0;
    if (want > 0.3 && this.solid(0, NEAR, 0)) { this.roof(); return; }
    if (want < 0 && p.onGround) { this.on = 'free'; this.off = 0.15; return; }
    const k = Math.min(1, dt * 14);
    // (along it as the keys say, eased; against it always, whatever else pulls)
    if (s.x) { p.vel.x = s.x * 1.6; p.vel.z += (az * ASIDE - p.vel.z) * k; } else { p.vel.z = s.z * 1.6; p.vel.x += (ax * ASIDE - p.vel.x) * k; }
    this.hold(dt, want);
    // (small feet)
    this.walked += (Math.abs(this.vy) + Math.hypot(ax, az) * ASIDE) * dt;
    if (this.walked > 1.1) { this.walked = 0; this.h.step('grip'); }
  }
  /** Up or down at this pace, and nothing from the weight. */
  private hold(dt: number, v: number): void {
    const p = this.h.player;
    this.vy = damp(this.vy, v, 13, dt); if (Math.abs(this.vy) < 0.02 && !v) this.vy = 0;
    p.vel.y = this.vy + WEIGHT * dt / 2; p.onGround = false;
  }

  /** Let go: by the key (away from it, and down on whoever is there), or because there is nothing left to hold on to. */
  private let(jump: boolean): void {
    const p = this.h.player, wall = this.on === 'wall';
    this.on = 'free'; this.off = jump ? 0.35 : 0.2; this.round = 0;
    this.over(1);
    if (jump && wall) { p.vel.x = -this.side.x * 3.6 + p.wish.x * 1.5; p.vel.z = -this.side.z * 3.6 + p.wish.z * 1.5; p.vel.y = 3; } else p.vel.y = jump ? -6.5 : 0;
    p.onGround = false; this.from = p.pos.y;
    this.h.step('off');
  }

  /** On the way down: whoever is under you. */
  private fall(): void {
    const p = this.h.player;
    if (this.from === null) return;
    this.from = Math.max(this.from, p.pos.y);
    const far = this.from - p.pos.y;
    if (far > LEAST) {
      const wide = p.onGround ? 0.9 : 0.5;
      for (const e of this.h.entities.entities) {
        if (!this.h.foe(e) || Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z) > wide + e.box.w / 2 || p.pos.y > e.pos.y + e.box.h + 0.15 || p.pos.y < e.pos.y - 0.4) continue;
        this.from = null; p.vel.y = 6; p.onGround = false; p.clearFall();
        this.h.entities.hurt(e, POUNCE, e.pos.x - p.pos.x || 0.1, e.pos.z - p.pos.z, p);
        this.h.pounced(e);
        return;
      }
    }
    if (p.onGround) this.from = null;
  }

  stop(): void { if (this.on !== 'free') { this.on = 'free'; this.over(1); } this.h.player.softFall(); }
}
