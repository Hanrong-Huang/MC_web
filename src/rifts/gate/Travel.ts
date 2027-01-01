// When a gate on the map may be travelled to: not in a fight, not while falling
// or burning, and not twice in quick succession.

import type { Player } from '../../engine/Player';
import type { World } from '../../engine/World';
import { B } from '../../engine/Blocks';
import { m, type Msg } from '../../i18n';

const FIGHT = 10, REST = 30;

export class Travel {
  private fight = 0;
  private rest = 0;
  private hp = 20;

  constructor(private world: World, private player: Player) {}

  /** The player hit something. */
  fought(): void { this.fight = FIGHT; }
  /** A trip was made. */
  went(): void { this.rest = REST; }

  update(dt: number): void {
    const hp = this.player.hp;
    if (hp < this.hp - 0.01) this.fight = FIGHT;
    this.hp = hp;
    if (this.fight > 0) this.fight -= dt;
    if (this.rest > 0) this.rest -= dt;
  }

  /** The map is open and the game stands still: only the breather between two trips runs on. */
  idle(dt: number): void { if (this.rest > 0) this.rest -= dt; }

  /** Why not now, or null. `near`: only about your own home, which needs no breather. */
  wait(near = false): Msg | null {
    const p = this.player;
    if (p.dead) return m('Not now');
    if (this.fight > 0) return m('Not in a fight. {n} s to go', { n: Math.ceil(this.fight) });
    const at = this.world.getBlock(Math.floor(p.pos.x), Math.floor(p.pos.y + 0.2), Math.floor(p.pos.z));
    if (at === B.LAVA) return m('Not in lava');
    if (!p.onGround && !p.flying && !p.isRiding() && p.vel.y < -9) return m('Not while falling');
    if (this.rest > 0 && !near) return m('Ready again in {n} s', { n: Math.ceil(this.rest) });
    return null;
  }
}
