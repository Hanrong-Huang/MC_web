// The rifts' weapons in the main world: the same idea, weaker, and only with a
// full blow. Player.ts asks before and after a hit.

import type { Entity, EntityManager } from '../../engine/EntityManager';
import { gust, stroke } from './arms';
import { GREAT_BRUSH, IRON_FAN, PAPER_KNIFE } from './items';

/** seconds ink slows somebody down */
const SLOW = 2;

/** How much harder this blow falls. */
export function abroadDamage(id: number, e: Entity): number {
  return id === PAPER_KNIFE && e.slowT > 0 ? 1.5 : 1;
}

/** After a full blow with the weapon `id`, `d` being where it went. */
export function abroadHit(id: number, em: EntityManager, e: Entity | null, from: { x: number; y: number; z: number }, d: { x: number; y: number; z: number }): void {
  if (id === GREAT_BRUSH && e) { e.slowT = Math.max(e.slowT, SLOW); stroke(from.x, from.y - 0.3, from.z, d); }
  if (id !== IRON_FAN) return;
  gust(from.x, from.y - 0.3, from.z, d);
  for (const m of em.entities) {
    if (m.dead || m === e && m.tamed) continue;
    const x = m.pos.x - from.x, y = m.pos.y + 0.5 - from.y, z = m.pos.z - from.z, l = Math.hypot(x, y, z) || 1;
    if (l > 6 || (x * d.x + y * d.y + z * d.z) / l < 0.5) continue;
    // arrows and fireballs turn round and are yours
    if (m.kind === 'arrow' && m.owner !== 'player' && m.stuckT < 0) { const v = Math.hypot(m.vel.x, m.vel.y, m.vel.z); m.vel = { x: d.x * v, y: d.y * v + 1, z: d.z * v }; m.owner = 'player'; continue; }
    if (!em.isMob(m) || m.tamed || m.kind === 'villager') continue;
    const k = 11 * (1 - l / 9);
    m.vel.x += d.x * k; m.vel.z += d.z * k; m.vel.y = Math.max(m.vel.y, 4);
  }
}
