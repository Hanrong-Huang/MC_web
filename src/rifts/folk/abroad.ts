// The rifts' weapons in the main world: the same idea, weaker, and only with a
// full blow. Player.ts asks before and after a hit.

import type { Entity, EntityManager } from '../../engine/EntityManager';
import { attackDamage } from '../../engine/Blocks';
import { LIT, P, particles } from '../../engine/gfx/Particles';
import { overlapsAny } from '../../engine/Physics';
import type { Player } from '../../engine/Player';
import type { World } from '../../engine/World';
import { FULL, gust, HOLD, stroke, tongue } from './arms';
import { GREAT_BRUSH, IRON_FAN, isRiftArm, MATCH_STAFF, PAPER_KNIFE, SLINGSHOT } from './items';

/** seconds ink slows somebody down */
const SLOW = 2;

const DOT = { w: 0.02, h: 0.02 };
/** Is there nothing solid between here and the middle of it? */
function open(w: World, x: number, y: number, z: number, m: Entity): boolean {
  const X = m.pos.x - x, Y = m.pos.y + m.box.h * 0.6 - y, Z = m.pos.z - z, l = Math.hypot(X, Y, Z);
  // (what a body can't pass keeps it out, a closed door too; grass and flowers don't)
  for (let t = 0.1; t < l - 0.1; t += 0.1) if (overlapsAny(w, { x: x + X / l * t, y: y + Y / l * t, z: z + Z / l * t }, DOT)) return false;
  return true;
}

/** How much harder this blow falls. */
export function abroadDamage(id: number, e: Entity): number {
  return id === PAPER_KNIFE && e.slowT > 0 ? 1.5 : 1;
}

/** A button off the Slingshot: from here to the first of `foes` along `d`, and on to the next near it. */
function button(em: EntityManager, w: World, foes: Entity[], x: number, y: number, z: number, d: { x: number; y: number; z: number }, far: number, jumps: number, dmg: number, p: Player | null): void {
  const hit = new Set<Entity>();
  let at = { x, y, z }, ahead = d.x || d.y || d.z ? 0.94 : -1;
  for (let n = 0; n <= jumps; n++) {
    let best: Entity | null = null, score = 1e9;
    for (const m of foes) {
      if (m.dead || hit.has(m) || (ahead < 0 && !em.isFoe(m))) continue; // (it jumps on only to who means harm: never into your sheep)
      const X = m.pos.x - at.x, Y = m.pos.y + m.box.h * 0.6 - at.y, Z = m.pos.z - at.z, l = Math.hypot(X, Y, Z) || 1;
      if (l > far || l > score || (X * d.x + Y * d.y + Z * d.z) / l < ahead || !open(w, at.x, at.y, at.z, m)) continue;
      best = m; score = l;
    }
    const to = best ? { x: best.pos.x, y: best.pos.y + best.box.h * 0.6, z: best.pos.z } : null;
    const L = to ? score : n ? 0 : 5;
    for (let i = 0, c = particles.amount(Math.ceil(L * 3)); i < c; i++) { const t = i / c, X = to ? to.x - at.x : d.x * L, Y = to ? to.y - at.y : d.y * L, Z = to ? to.z - at.z : d.z * L; particles.add({ kind: P.DOT, x: at.x + X * t, y: at.y + Y * t + Math.sin(t * 3.14) * 0.15, z: at.z + Z * t, vx: 0, vy: 0, vz: 0, life: 0.2 + t * 0.06, size: 0.12, grow: -0.05, r: 1, g: 0.5, b: 0.32, a: 0.8, lit: LIT.SELF, inT: 0.01 + n * 0.05 + t * 0.05, outT: 0.12 }); }
    if (!best || !to) return;
    hit.add(best);
    em.hurt(best, dmg, to.x - at.x, to.z - at.z, p ?? undefined);
    at = to; ahead = -1; far = 7;
  }
}

/** After a full blow with the weapon `id`, `d` being where it went. */
export function abroadHit(id: number, em: EntityManager, w: World, e: Entity | null, from: { x: number; y: number; z: number }, d: { x: number; y: number; z: number }): void {
  if (id === GREAT_BRUSH && e) { e.slowT = Math.max(e.slowT, SLOW); stroke(from.x, from.y - 0.3, from.z, d); }
  if (id === MATCH_STAFF && e) { em.setMobOnFire(e, 3); tongue(null, from.x, from.y - 0.3, from.z, d, 2.6, 16); }
  if (id === SLINGSHOT && e) { const near = em.entities.filter((m) => m !== e && !m.dead && em.isMob(m) && !m.tamed && !m.pet && m.kind !== 'villager'); button(em, w, near, e.pos.x, e.pos.y + e.box.h * 0.6, e.pos.z, { x: 0, y: 0, z: 0 }, 6, 0, 4, null); }
  if (id !== IRON_FAN) return;
  gust(from.x, from.y - 0.3, from.z, d);
  for (const m of em.entities) {
    if (m.dead || m === e && m.tamed) continue;
    const x = m.pos.x - from.x, y = m.pos.y + 0.5 - from.y, z = m.pos.z - from.z, l = Math.hypot(x, y, z) || 1;
    if (l > 6 || (x * d.x + y * d.y + z * d.z) / l < 0.5 || !open(w, from.x, from.y, from.z, m)) continue;
    // arrows and fireballs turn round and are yours
    if (m.kind === 'arrow' && m.owner !== 'player' && m.stuckT < 0) { const v = Math.hypot(m.vel.x, m.vel.y, m.vel.z); m.vel = { x: d.x * v, y: d.y * v + 1, z: d.z * v }; m.owner = 'player'; continue; }
    if (!em.isMob(m) || m.tamed || m.kind === 'villager') continue;
    const k = 11 * (1 - l / 9);
    m.vel.x += d.x * k; m.vel.z += d.z * k; m.vel.y = Math.max(m.vel.y, 4);
  }
}

/** The attack held and let go, out here too: the same blow as in a rift, weaker.
 *  Aim at a block in reach and the button digs as ever; aim past it, or at
 *  somebody nearer than it, and the weapon gathers. */
export class HeldBlow {
  private t = 0;
  private on = false;
  private was = false;
  /** the weapon it began with: another one in the hand begins anew */
  private with = 0;
  /** thrown up or forward by it, and not on the ground since */
  private aloft = false;
  /** whom the press itself has cut, and how deep: that much of the blow is spent on them */
  private cut: { e: Entity; n: number } | null = null;
  struck(e: Entity, n: number): void { this.cut = { e, n: n + (this.cut?.e === e ? this.cut.n : 0) }; }
  /** Is the button the weapon's just now? Then nothing else strikes with it. */
  get busy(): boolean { return this.on; }
  /** A menu opened, the hands are needed: what was gathered is gone, and a button still down starts nothing. */
  drop(): void { this.on = false; this.t = 0; this.was = true; this.cut = null; }
  /** 0..1 while it gathers, else -1 */
  get full(): number { return this.on && this.t > HOLD ? Math.min(1, (this.t - HOLD) / FULL) : -1; }

  /** Each frame. True while the button belongs to the weapon and not to digging. */
  update(p: Player, em: EntityManager, w: World, down: boolean, block: { dist: number } | null, dt: number): boolean {
    if (p.onGround || p.onLadder || p.swimming || p.flying) this.aloft = false;
    const id = p.heldId(), arm = isRiftArm(id);
    if (!arm || p.dead || p.rules || p.riding || (this.on && id !== this.with)) { this.on = false; this.t = 0; this.was = down; if (!down) this.cut = null; return false; }
    if (down && !this.was) {
      const d = p.aimDir(), hit = em.raycastMobs(p.pos.x, p.pos.y + p.eyeHeight(), p.pos.z, d.x, d.y, d.z, 4.5);
      this.with = id;
      this.on = !block || (!!hit && hit.dist < block.dist); this.t = 0;
    }
    this.was = down;
    if (!this.on) { if (!down) this.cut = null; return false; }
    if (down) {
      const a = this.t; this.t += dt;
      if (this.t > HOLD) this.gather(p, a < HOLD + FULL && this.t >= HOLD + FULL);
      return true;
    }
    this.on = false;
    if (this.t > HOLD) this.loose(p, em, w, id, Math.min(1, (this.t - HOLD) / FULL));
    this.t = 0; this.cut = null;
    return false;
  }

  private gather(p: Player, now: boolean): void {
    const d = p.aimDir(), x = p.pos.x + d.x * 1.3, y = p.pos.y + p.eyeHeight() + d.y * 1.3 - 0.35, z = p.pos.z + d.z * 1.3;
    if (now) for (let i = 0; i < 12; i++) { const u = i / 12 * 6.28; particles.add({ kind: P.SPARK, x, y, z, vx: Math.cos(u) * d.z * 3, vy: Math.sin(u) * 3, vz: -Math.cos(u) * d.x * 3, life: 0.25, size: 0.07, grow: 0, r: 1, g: 0.9, b: 0.6, add: true, lit: LIT.SELF, drag: 3, outT: 0.12 }); }
    if (Math.random() < 0.6) { const u = Math.random() * 6.28, r = 0.7; particles.add({ kind: P.DOT, x: x + Math.cos(u) * r * d.z, y: y + Math.sin(u) * r, z: z - Math.cos(u) * r * d.x, vx: -Math.cos(u) * r * d.z * 4, vy: -Math.sin(u) * r * 4, vz: Math.cos(u) * r * d.x * 4, life: 0.24, size: 0.06, grow: 0, r: 1, g: 0.86, b: 0.55, a: 0.8, add: true, lit: LIT.SELF, inT: 0.05, outT: 0.05 }); }
  }

  private loose(p: Player, em: EntityManager, w: World, id: number, k: number): void {
    const d = p.aimDir(), x = p.pos.x, y = p.pos.y + p.eyeHeight() - 0.3, z = p.pos.z, dmg = attackDamage(id), foes = em.entities.filter((m) => !m.dead && em.isMob(m) && !m.tamed && !m.pet && m.kind !== 'villager' && m !== p.riding && Math.hypot(m.pos.x - x, m.pos.z - z) < 9 && open(w, x, y, z, m));
    // (what turned the blow aside is neither slowed nor thrown)
    // (and one hold is one blow: what the press has taken already is not taken again)
    const cut = (m: Entity, n: number, kx: number, kz: number): boolean => { const hp = m.hp; em.hurt(m, m === this.cut?.e ? Math.max(1, n - this.cut.n) : n, kx, kz, p); return m.dead || m.hp < hp; };
    const line = (l: number, r: number): Entity[] => foes.filter((m) => { const X = m.pos.x - x, Y = m.pos.y + m.box.h / 2 - y, Z = m.pos.z - z, t = Math.max(0, Math.min(l, X * d.x + Y * d.y + Z * d.z)); return Math.hypot(X - d.x * t, (Y - d.y * t) * 0.7, Z - d.z * t) < r + m.box.w / 2; });
    p.swung();
    if (id === GREAT_BRUSH) {
      const l = 3.5 + 3 * k;
      for (let i = 0, n = particles.amount(44); i < n; i++) { const t = i / n * l; particles.add({ kind: P.DOT, x: x + d.x * t, y: y + d.y * t + (Math.random() - 0.5) * 0.4, z: z + d.z * t, vx: d.x * 2, vy: -0.6, vz: d.z * 2, life: 0.35 + t * 0.03, size: 0.36, grow: 0.12, r: 0.02, g: 0.022, b: 0.03, a: 0.95, grav: 2, lit: LIT.SELF, inT: 0.01 + t * 0.012, outT: 0.25 }); }
      for (const m of line(l, 1)) if (cut(m, dmg * (0.9 + 0.5 * k), d.x, d.z)) m.slowT = Math.max(m.slowT, SLOW + 1.5 * k);
    } else if (id === IRON_FAN) {
      for (let i = 0, n = particles.amount(32); i < n; i++) { const a = i / n * 6.28 * 3, r = 0.6 + (i / n) * 2; particles.add({ kind: i % 3 ? P.PUFF : P.DOT, x: x + Math.cos(a) * r, y: p.pos.y + 0.1, z: z + Math.sin(a) * r, vx: -Math.sin(a) * 4, vy: 6 + Math.random() * 6, vz: Math.cos(a) * 4, life: 0.45 + Math.random() * 0.3, size: 0.3, grow: 1, r: 0.86, g: 0.9, b: 0.93, a: 0.42, drag: 1.6, lit: LIT.SELF, inT: 0.02, outT: 0.3 }); }
      for (const m of foes) { const l = Math.hypot(m.pos.x - x, m.pos.y - p.pos.y, m.pos.z - z); if (l > 3.6) continue; if (cut(m, dmg * 0.4, m.pos.x - x, m.pos.z - z)) m.vel.y = Math.max(m.vel.y, 7 + 2 * k); }
      // (once for every time you have stood on something)
      if (!p.flying && !this.aloft) { this.aloft = true; p.vel.y = 10 + 3 * k; p.onGround = false; p.softFall(); }
    } else if (id === MATCH_STAFF) {
      const l = 3.5 + 2 * k;
      tongue(null, x, y, z, d, l, 44);
      for (const m of line(l, 1.1)) if (cut(m, dmg * (0.8 + 0.4 * k), d.x, d.z)) em.setMobOnFire(m, 4);
      // (small, you rise on its hot air)
      if (p.size < 1 && !p.flying && !this.aloft) { this.aloft = true; p.vel.y = 7 + 2 * k; p.onGround = false; p.softFall(); }
    } else if (id === SLINGSHOT) {
      const h = Math.hypot(d.x, d.z) || 1;
      if (p.size < 1 && !p.flying) { // (small, the shot is you)
        if (!this.aloft) { const v = 11 + 5 * k; p.vel.x = d.x / h * v; p.vel.z = d.z / h * v; p.vel.y = Math.max(3.5, d.y * v); this.aloft = true; p.onGround = false; p.softFall(); }
        for (const m of line(3, 0.8)) cut(m, dmg * (0.7 + 0.4 * k), d.x, d.z);
      } else button(em, w, em.entities.filter((m) => !m.dead && em.isMob(m) && !m.tamed && !m.pet && m.kind !== 'villager' && m !== p.riding && Math.hypot(m.pos.x - x, m.pos.z - z) < 20), x, y, z, d, 14 + 4 * k, 1 + Math.round(2 * k), dmg * (0.9 + 0.5 * k), p);
    } else {
      const h = Math.hypot(d.x, d.z) || 1;
      for (const m of line(4 + 1.5 * k, 0.9)) cut(m, dmg * (1 + 0.5 * k) * (m.slowT > 0 ? 1.5 : 1), d.x, d.z);
      if (!p.flying) { const v = 13 + 7 * k; p.vel.x = d.x / h * v; p.vel.z = d.z / h * v; if (!this.aloft) p.vel.y = Math.max(p.vel.y, 2.2); this.aloft = true; p.onGround = false; }
      for (let i = 0, n = particles.amount(22); i < n; i++) { const t = i / n * (4 + 1.5 * k); particles.add({ kind: P.SPARK, x: x + d.x * t, y: y + d.y * t, z: z + d.z * t, vx: d.x * 5, vy: 0, vz: d.z * 5, life: 0.22, size: 0.14, grow: 0, r: 0.95, g: 0.97, b: 1, a: 0.9, add: true, lit: LIT.SELF, outT: 0.16 }); }
    }
  }
}
