// The Falling Bell: down from where you are, a blow that shakes everybody
// round it, and time takes you back up the way you fell; three times, each
// heavier. The head stays upright: only the way there may have turned you over.

import { isSolid } from '../engine/Blocks';
import { clamp01, reducedMotion, smoother } from '../engine/ease';
import type { Player } from '../engine/Player';
import type { World } from '../engine/World';
import { CY } from '../engine/Chunk';

export const TIMES = 3;
export const BLOWS: readonly { dmg: number; r: number }[] = [{ dmg: 5, r: 3 }, { dmg: 8, r: 3.7 }, { dmg: 13, r: 4.5 }];
const UP = 20, HANG = 0.34, BACK = 0.4, TOP = 46;

export type Phase = 'rise' | 'hang' | 'drop' | 'back' | 'still';
export class Slam {
  phase: Phase = 'still';
  t = 0;
  /** blows so far */
  n = 0;
  done = false;
  /** the way down, for the way up */
  private fell: { x: number; y: number; z: number }[] = [];
  private y = 0;
  private v0 = 0;
  /** the ground under you, for the sign on it */
  readonly mark = { x: 0, y: 0, z: 0 };

  /** `high`: something to come down from already (a ceiling, the air) */
  constructor(private p: Player, private world: World, high: boolean, private hit: (n: number) => void, private onPhase: (f: Phase) => void) {
    if (reducedMotion()) this.go('still');
    else if (high) this.go('drop');
    else { p.vel.y = UP; p.onGround = false; this.go('rise'); }
    this.y = p.pos.y;
  }

  private go(f: Phase): void {
    const was = this.phase;
    this.phase = f; this.t = 0;
    if (f === 'drop') { this.fell.length = 0; this.v0 = this.n === 0 && was !== 'hang' ? Math.max(-12, Math.min(13, this.p.vel.y)) : 0; }
    if (f === 'hang') this.y = this.p.pos.y;
    this.onPhase(f);
  }
  /** The key: down now, without the rest of the pause. */
  now(): void { if (this.phase === 'hang') this.go('drop'); else if (this.phase === 'still') this.t = 9; }

  /** Height of the ground under the feet. */
  ground(): number {
    const p = this.p.pos, x = Math.floor(p.x), z = Math.floor(p.z);
    for (let y = Math.min(CY - 1, Math.floor(p.y + 0.01)); y > 0; y--) if (isSolid(this.world.getBlock(x, y - 1, z))) return y;
    return 0;
  }

  /** Right after the body moved. */
  update(dt: number): void {
    const p = this.p;
    this.t += dt;
    p.clearFall();
    this.mark.x = p.pos.x; this.mark.z = p.pos.z;
    if (this.phase !== 'back') this.mark.y = this.ground() + 0.03;
    // the keys carry you, in the air as well
    const steer = (v: number): void => { const k = Math.min(1, dt * 9); p.vel.x += (p.wish.x * v - p.vel.x) * k; p.vel.z += (p.wish.z * v - p.vel.z) * k; };
    switch (this.phase) {
      case 'rise':
        steer(5);
        if (p.vel.y <= 1.5 || this.t > 0.9) { p.vel.y = 0; this.go('hang'); }
        break;
      case 'hang': {
        steer(6.5);
        // (held by the hand of a clock: a breath up, and down)
        p.vel.y = 0; p.onGround = false;
        p.pos.y += (this.y + 0.1 * Math.sin(Math.min(1, this.t / HANG) * Math.PI) - p.pos.y) * Math.min(1, dt * 14);
        if (this.t > HANG) this.go('drop');
        break;
      }
      case 'drop': {
        steer(5);
        this.fell.push({ x: p.pos.x, y: p.pos.y, z: p.pos.z });
        if (p.onGround || p.swimming || this.t > 2.2) {
          if (this.t <= 2.2) this.blow(); else this.done = true;
          break;
        }
        // it grows out of whatever you were doing (going up still, or hanging there), and then lets go
        p.vel.y = Math.max(-TOP, this.v0 - 100 * this.t);
        break;
      }
      case 'back': {
        const l = this.fell, k = Math.min(1, this.t / BACK), i = (l.length - 1) * clamp01(1 - smoother(k)), a = l[Math.floor(i)], b = l[Math.ceil(i)], f = i - Math.floor(i);
        p.pos.x = a.x + (b.x - a.x) * f; p.pos.y = a.y + (b.y - a.y) * f; p.pos.z = a.z + (b.z - a.z) * f;
        p.vel.x = p.vel.y = p.vel.z = 0; p.onGround = false;
        if (k >= 1) this.go('hang');
        break;
      }
      case 'still': // (reduced motion: the three blows, without the ups and downs)
        if (this.t > 0.5) { this.t = 0; this.blow(); }
        break;
    }
  }

  private blow(): void {
    this.hit(this.n++);
    if (this.n >= TIMES) this.done = true;
    else if (this.phase === 'still') this.t = 0;
    else if (this.fell.length < 3 || this.fell[0].y - this.p.pos.y < 1.2) { this.p.vel.y = UP * 0.8; this.p.onGround = false; this.go('rise'); } // (it was hardly a fall: thrown up instead)
    else this.go('back');
  }
}
