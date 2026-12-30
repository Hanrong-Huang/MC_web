// Small things every part uses.

import { LIT, P, particles } from '../../engine/gfx/Particles';
import { m } from '../../i18n';
import { shimmer } from '../city/foeLights';
import type { Run } from '../run/Run';

/** Hearts back, for all to see. */
export function hearts(run: Run, hp: number): void {
  const p = run.player;
  p.hp = Math.min(20, p.hp + hp);
  if (p.hunger < 14) p.hunger = 14;
  run.sfx('camp', { vol: 0.8 });
  for (let i = 0, n = particles.amount(12); i < n; i++) {
    const u = i / n * 6.28;
    particles.add({ kind: P.HEART, x: p.pos.x + Math.cos(u) * 1.1, y: p.pos.y + 0.6 + Math.random(), z: p.pos.z + Math.sin(u) * 1.1, vx: 0, vy: 0.7, vz: 0, life: 1.2, size: 0.22, r: 1, g: 0.16, b: 0.14, lit: LIT.SELF, outT: 0.5 });
  }
}

/** Four yellow hearts for whoever looks around. Each once a run. */
export function treasure(run: Run, key: string, s: { x: number; y: number; z: number }, dt: number, up = 1): void {
  const p = run.player, bag = run.save.bag ??= {};
  if (bag[key]) return;
  const d = Math.hypot(p.pos.x - s.x, p.pos.y + 0.9 - s.y - 0.9 * up, p.pos.z - s.z);
  if (d > 30) return;
  shimmer(s.x, s.y, s.z, 0.6, dt, 26, up);
  if (d > 1.6 || p.dead) return;
  bag[key] = 1;
  p.addEffect('absorption', 240, 1);
  p.hp = 20;
  run.sfx('camp');
  run.host.toast(m('Four yellow hearts, for looking around'));
  for (let n = 0; n < 24; n++) shimmer(s.x, s.y, s.z, 1.2, 1, 99, up);
}
