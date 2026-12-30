// The bone whale's calf: wild ones come up with the high tide and can be
// caught; yours holds you up in lava, then carries you across it, then under it.

import { B, isSolid } from '../Blocks';
import type { Entity, MobKind } from '../EntityManager';
import { m } from '../../i18n';
import { damp } from '../ease';
import { particles } from '../gfx/Particles';
import type { PetHost, Pets } from './Pets';
import { Skimmer, type Skim } from './ride';

const { sin, cos, min, max, hypot, atan2, floor, random, PI } = Math;
/** seconds it holds you up in lava, and what it takes to get them back */
export const TOW = 6;
const CROSS: Skim = { liquid: (id) => id === B.LAVA, fast: 11, slide: 5, crawl: 2, land: 3 };
const DIVE: Skim = { ...CROSS, fast: 12, dive: 25 };

export class Whale {
  readonly skim: Skimmer;
  /** seconds of towing left, and how lately you touched lava */
  private left = TOW;
  private wet = 0;
  private spent = false;
  private t = 0;
  private callT = 5;
  constructor(private h: PetHost, private pets: Pets) { this.skim = new Skimmer(h); }

  private near(): Entity | null {
    const p = this.h.player, e = this.pets.along('whale_calf');
    return p && e && !e.ridden && hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z) < 18 ? e : null;
  }

  // --- towing -----------------------------------------------------------------------------

  /** You are in lava: does it burn? (true = no) */
  covers(): boolean {
    if (!this.near()) return false;
    this.wet = 0.6;
    return this.left > 0;
  }
  /** It has hold of you: you ride high and go where you push. */
  tows(): boolean { return this.left > 0 && this.wet > 0; }

  update(dt: number): void {
    this.wet = max(0, this.wet - dt);
    if (this.wet > 0) {
      this.left = max(0, this.left - dt);
      if (this.left < 2 && !this.spent) { this.spent = true; this.h.onToast?.(m('It can hold you for two more seconds. Get out!')); this.h.audio.mobSound('whale_calf', 0.9, 'hurt'); }
    } else { this.left = min(TOW, this.left + dt * 0.6); if (this.left > 3) this.spent = false; }
    if ((this.callT -= dt) <= 0) { this.callT = 4; this.calve(); }
  }

  drive(e: Entity, dt: number): void {
    const p = this.h.player!, mv = this.pets.move;
    if (this.wet > 0 && this.left > 0 && !e.sitting && this.near() === e) {
      // under your chest, a little ahead
      const k = min(dt, 0.1), gx = p.pos.x - sin(p.yaw) * 1.35, gz = p.pos.z - cos(p.yaw) * 1.35, far = hypot(gx - e.pos.x, gz - e.pos.z) > 7;
      e.pos.x = far ? gx : damp(e.pos.x, gx, 13, k); e.pos.z = far ? gz : damp(e.pos.z, gz, 13, k); e.pos.y = damp(e.pos.y, p.pos.y + 0.6, 13, k);
      e.vel.x = p.vel.x; e.vel.y = 0; e.vel.z = p.vel.z;
      e.yaw = p.yaw; e.target = null; e.onGround = false;
      this.h.tintMob(e);
      mv.lean(e, k, 0.1);
      this.h.animateMob(e, dt, p);
      this.h.placeMob(e, dt);
      if (random() < dt * 14) particles.ember(e.pos.x + random() - 0.5, e.pos.y + 0.3, e.pos.z + random() - 0.5, 1.6);
      return;
    }
    mv.fly(e, dt, null, [1.1, 0.9, 0.8][e.variant] ?? 1, 2.4);
    if (e.variant && random() < dt * 0.8) particles.ember(e.pos.x, e.pos.y + e.box.h, e.pos.z, 0.8);
  }

  ride(e: Entity, dt: number, fwd: number, strafe: number, yaw: number, jump: boolean): void {
    this.skim.ride(e, dt, fwd, strafe, yaw, jump, e.variant === 2 ? DIVE : CROSS);
    this.h.player!.setOnFire(0);
    if (!this.skim.over || (this.t += dt) < 0.06) return;
    this.t = 0;
    const s = (random() - 0.5) * 2.4;
    if (hypot(e.vel.x, e.vel.z) > 1.5 && !this.skim.under) particles.ember(e.pos.x - sin(yaw) * 1.4 + cos(yaw) * s, e.pos.y + 0.3, e.pos.z - cos(yaw) * 1.4 - sin(yaw) * s, 2.4);
  }

  // --- the wild ones -------------------------------------------------------------------------------

  /** Now and then, at high tide, one comes up near a shore you stand on. */
  private calve(): void {
    const h = this.h, w = h.world, p = h.player, t = w.dimension === 'nether' ? w.tide : null;
    if (!p || p.dead || !t || t.phase !== 'high' || t.left < 45 || !h.mobsEnabled || random() > 0.4) return;
    for (const e of h.mobList) if (e.kind === 'whale_calf' && !e.pet) return;
    for (let i = 0; i < 12; i++) {
      const a = random() * PI * 2, r = 12 + random() * 12, x = p.pos.x + cos(a) * r, z = p.pos.z + sin(a) * r;
      if (!this.sea(x, z, 2)) continue;
      // with a clear way to you, or it would stay out of reach
      let k = r - 2;
      while (k > 7 && this.sea(p.pos.x + cos(a) * k, p.pos.z + sin(a) * k, 0.8)) k -= 2;
      if (k > 7) continue;
      const e = h.spawnMob('whale_calf' as MobKind, x, t.level - 4, z, 0);
      if (e.shadow) e.shadow.visible = false;
      return;
    }
  }
  private sea(x: number, z: number, r: number): boolean {
    const w = this.h.world, t = w.tide!;
    for (const [a, b] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) {
      const X = floor(x + a), Z = floor(z + b);
      if (!w.getChunk(X >> 4, Z >> 4)?.ready || w.getBlock(X, t.top, Z) !== B.LAVA || w.getBlock(X, t.top - 2, Z) !== B.LAVA || isSolid(w.getBlock(X, t.top + 1, Z))) return false;
    }
    return true;
  }

  /** Curious: it comes along the shore to look at you, and dives when the sea goes. */
  wild(e: Entity, dt: number): void {
    const h = this.h, w = h.world, p = h.player!, x = e.mx, t = w.dimension === 'nether' ? w.tide : null, k = min(dt, 0.1);
    h.tintMob(e);
    if (!t) { e.dead = true; return; }
    const away = hypot(p.pos.x - e.pos.x, p.pos.z - e.pos.z), up = t.phase === 'high' && t.left > 6;
    if (away > 64 || (!up && e.pos.y < t.level - 5)) { e.dead = true; h.clearFoe(e); return; }
    if (e.state === 'flee' && (e.stateTime -= dt) <= 0) e.state = 'idle';
    if ((x.retarget -= dt) <= 0) {
      x.retarget = 2.5 + random() * 3;
      const near = away < 26 && !p.dead, a = near ? atan2(e.pos.z - p.pos.z, e.pos.x - p.pos.x) + (random() - 0.5) * 0.9 : random() * PI * 2, r = near ? 4.5 + random() * 3 : 7;
      x.gx = (near ? p.pos.x : e.pos.x) + cos(a) * r; x.gz = (near ? p.pos.z : e.pos.z) + sin(a) * r;
      if (e.hurtFlash > 0 || e.state === 'flee') { x.gx = e.pos.x + (e.pos.x - p.pos.x) * 0.6; x.gz = e.pos.z + (e.pos.z - p.pos.z) * 0.6; }
    }
    let dx = x.gx - e.pos.x, dz = x.gz - e.pos.z;
    const d = hypot(dx, dz) || 1, want = d < 0.8 ? 0 : e.state === 'flee' ? 3.6 : 2.3;
    dx /= d; dz /= d;
    e.vel.x = damp(e.vel.x, dx * want, 2, k); e.vel.z = damp(e.vel.z, dz * want, 2, k);
    const nx = e.pos.x + e.vel.x * k, nz = e.pos.z + e.vel.z * k;
    if (this.sea(nx + dx * 0.7, nz + dz * 0.7, 0.8)) { e.pos.x = nx; e.pos.z = nz; } else { e.vel.x *= -0.3; e.vel.z *= -0.3; x.retarget = min(x.retarget, 0.4); }
    e.pos.y = damp(e.pos.y, up ? t.level - 0.3 + sin(e.age * 1.3) * 0.08 : t.level - 7, up ? 1.6 : 0.5, k);
    e.vel.y = 0; e.onGround = false;
    if (want && hypot(e.vel.x, e.vel.z) > 0.4) e.yaw = atan2(-e.vel.x, -e.vel.z); else e.yaw = atan2(e.pos.x - p.pos.x, e.pos.z - p.pos.z);
    this.pets.move.lean(e, k, 0);
    h.animateMob(e, dt, p);
    h.placeMob(e, dt);
    if (random() < dt * 2) particles.ember(e.pos.x + random() - 0.5, t.level + 0.1, e.pos.z + random() - 0.5, 1.6);
    if ((x.cool -= dt) <= 0) { x.cool = 9 + random() * 9; for (let i = 0; i < 6; i++) particles.ember(e.pos.x, e.pos.y + 0.8, e.pos.z, 4); h.audio.mobSound('whale_calf', max(0, 1 - away / 30) * 0.7); }
  }
}
