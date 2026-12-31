// Small things every part uses.

import { LIT, P, particles } from '../../engine/gfx/Particles';
import { m } from '../../i18n';
import { clamp01 } from '../../engine/ease';
import { shimmer } from '../city/foeLights';
import type { Run } from '../run/Run';
import { T, type Draw } from '../clock/draw';
import type { Time } from '../clock/time';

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

/** The sand in hand, a ring of grains round you while it is less than all of it:
 *  standing up along the tower's wall (`s`, `r`), or flat on the ground. */
export class Sand {
  private shown = 0;
  draw(d: Draw, t: Time, p: { x: number; y: number; z: number }, on: boolean, wall?: { s: number; r: number }): void {
    this.shown += ((on && (t.back || t.sand < t.max - 0.02) ? 1 : 0) - this.shown) * 0.16;
    if (this.shown < 0.03) return;
    const n = Math.round(t.max * 3), k = this.shown, low = t.sand < 0.9;
    d.plain(); d.glowing = 1;
    for (let i = 0; i < n; i++) {
      const a = i / n * 6.2832, u = clamp01(t.sand * 3 - i), full = u > 0.5, sn = Math.sin(a), cs = Math.cos(a);
      if (t.back) d.tint(0.35 + 0.25 * u, 0.55 + 0.4 * u, 0.8 + 0.7 * u); else if (low) d.tint(0.5 + 0.9 * u, 0.22 + 0.3 * u, 0.1); else d.tint(0.24 + 0.95 * u, 0.18 + 0.62 * u, 0.12 + 0.16 * u);
      if (wall) d.box(T.glow, wall.s + sn * (1.32 + 0.12 * (1 - k)), p.y + 1 + cs * (1.32 + 0.12 * (1 - k)), wall.r, (full ? 0.12 : 0.07) * k, (full ? 0.24 : 0.14) * k, 0.06, -a);
      else { const q = 1.35 + 0.2 * (1 - k); d.at(T.glow, p.x + sn * q, p.y + 0.09, p.z - cs * q, sn, -cs, (full ? 0.34 : 0.18) * k, 0.06, (full ? 0.17 : 0.1) * k); }
    }
    d.plain();
  }
}
