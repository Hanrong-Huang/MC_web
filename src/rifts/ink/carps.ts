// The rapids below the Dragon Gate: carp leap out of the water, always at the
// same places and in the same time, and their backs carry you up. Landing on
// one throws you higher and gives a drop of ink back.

import { instantiate, type Built3 } from '../../engine/mobs/rig';
import { bake, Kit } from '../../engine/mobs/rig';
import type { Run } from '../run/Run';
import { carpModel } from './foeModels';
import { splash } from './foes';
import { sheet, uOf, WALK, wx } from './scroll';

const T = 2.3, UP = 1.7, DEEP = 10;
interface Leap { u: number; low: number; top: number; t: number; y: number; was: number; b: Built3; used: number }

export class Carps {
  private list: Leap[] = [];
  private on = false;
  private lastY = 0;
  constructor(private run: Run) {}
  private build(): void {
    const kit = new Kit(), meta = carpModel(kit, 0), t = bake(kit, !!meta.angry);
    (sheet().spots.carp ?? []).forEach(([u, , y], i) => {
      const b = instantiate(t); b.group.scale.setScalar(1.35); b.group.visible = false; b.group.rotation.order = 'YXZ';
      this.run.scene.add(b.group);
      this.list.push({ u: u + 0.5, low: y - DEEP, top: y + 0.9, t: i * 0.62, y: 0, was: 0, b, used: 0 });
    });
  }
  begin(part: number): void { this.on = part >= 3 && part < 5; if (this.on && !this.list.length) this.build(); for (const c of this.list) c.b.group.visible = false; }

  update(dt: number, level: { hopped(): void }): void {
    const p = this.run.player, u = uOf(p.pos.x);
    if (this.run.part >= 3 && !this.list.length) this.build();
    if (!this.list.length || u < this.list[0].u - 24 || u > this.list[this.list.length - 1].u + 24) { if (this.on) for (const c of this.list) c.b.group.visible = false; this.lastY = p.pos.y; return; }
    this.on = true;
    for (const c of this.list) {
      const was = c.t; c.t += dt; c.used = Math.max(0, c.used - dt);
      if (c.t > T) c.t -= T;
      const k = c.t / UP, up = k < 1, y = up ? c.low + (c.top - c.low) * 4 * k * (1 - k) : c.low - 3;
      c.was = c.y; c.y = c.used > 0 ? c.y - 9 * dt : y;
      const g = c.b.group;
      g.visible = up || c.used > 0;
      if (up && was > c.t) { splash(wx(c.u), c.low + 1, 10); if (Math.abs(c.u - u) < 9) this.run.sfx('splash', { x: wx(c.u), y: c.low, z: WALK, vol: 0.3, pitch: 3 }); }
      if (!g.visible) continue;
      g.position.set(wx(c.u), c.y - 1.2, WALK);
      // belly down, back flat: something to land on
      g.rotation.set(-1.45 + (k - 0.5) * 0.9, Math.PI / 2, 0);
      c.b.joints.tail.rotation.x = Math.sin(c.t * 16) * 0.35;
      if (c.used > 0 || p.dead || p.vel.y > 0.5 || Math.abs(u - c.u) > 1.45) continue;
      if (this.lastY >= c.was - 0.35 && p.pos.y <= c.y + 0.12 && p.pos.y > c.y - 1.4) {
        c.used = 0.5;
        p.pos.y = c.y + 0.05; p.vel.y = 13.2; p.onGround = false;
        this.run.sfx('slam', { vol: 0.45, pitch: 7 }); splash(wx(c.u), c.y, 8);
        level.hopped();
      }
    }
    this.lastY = p.pos.y;
  }
  dispose(): void { for (const c of this.list) { c.b.group.removeFromParent(); for (const m of c.b.mats) m.dispose(); } this.list.length = 0; }
}
