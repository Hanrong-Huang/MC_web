// The moment a boss changes: everybody holds still, the picture goes to it and
// comes back, its name for what comes now stands there, and meanwhile the place
// itself may change. Nothing can hurt you until it is over.

import type { Msg } from '../../i18n';
import { reducedMotion, smoother, turnTo } from '../../engine/ease';
import type { Run } from './Run';

export interface Stage {
  title: Msg; sub?: Msg;
  /** what the picture goes to, and from how far */
  at: { x: number; y: number; z: number }; far?: number; high?: number;
  /** the way it faces (its yaw), for one so large that you may be under it: the picture goes round to its face, that far off whatever there is between */
  face?: number;
  /** how far above `at` the picture looks (1) */
  look?: number;
  /** what changes, while everybody looks */
  act?: () => void;
  secs?: number;
  /** no roar with it */
  quiet?: boolean;
}
type Pose = { x: number; y: number; z: number; yaw: number; pitch: number };

export class Scene {
  private s: Stage | null = null;
  private t = 0; private secs = 2;
  private did = false;
  private out: Pose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 };
  constructor(private run: Run) {}

  /** (the hand is out of the picture meanwhile) */
  private hand(on: boolean): void { if (!this.run.view.away) this.run.host.renderer.setHeldVisible(on); }

  /** something is being shown: nobody strikes, nothing hurts */
  get on(): boolean { return this.s !== null; }
  /** how fast time goes for the creatures meanwhile */
  get pace(): number { return this.s ? 0.12 : 1; }

  play(s: Stage): void {
    const run = this.run;
    if (this.s && !this.did) this.s.act?.(); // (the one before it had no time to)
    this.s = s; this.t = 0; this.secs = s.secs ?? 2.1; this.did = false;
    run.combat.free(); run.blows.clear();
    run.ui.act(s.title, s.sub ?? null, this.secs);
    run.shake(0.5, 0.16);
    if (!s.quiet) run.sfx('roar', { ...s.at });
    if (!reducedMotion()) this.hand(false);
  }
  update(dt: number): void {
    const s = this.s;
    if (!s) return;
    this.t += dt;
    if (!this.did && this.t > this.secs * 0.4) { this.did = true; s.act?.(); this.run.shake(0.4, 0.2); }
    if (this.t >= this.secs || this.run.player.dead) this.reset();
  }

  /** The camera, on its way there and back from where it would be (`from`). */
  pose(from: Pose | null): Pose | null {
    const s = this.s;
    if (!s || reducedMotion()) return from;
    const p = this.run.player, a = from ?? { x: p.pos.x, y: p.pos.y + p.eyeHeight(), z: p.pos.z, yaw: p.yaw, pitch: p.pitch };
    const e = smoother(Math.min(1, this.t / 0.55)) * smoother(Math.min(1, Math.max(0, this.secs - this.t) / 0.5)), o = this.out;
    let dx = a.x - s.at.x, dz = a.z - s.at.z, l = Math.hypot(dx, dz) || 1, far = Math.min(l, s.far ?? 9);
    const y = s.at.y + (s.high ?? 2.5);
    if (s.face !== undefined && !from) { // three quarters of its face, from the side you are on
      const side = dx * -Math.cos(s.face) + dz * Math.sin(s.face) > 0 ? 1 : -1, u = s.face + 0.35 * side;
      dx = -Math.sin(u); dz = -Math.cos(u); l = 1; far = s.far ?? 9;
      const wall = this.run.world.raycast(s.at.x, y, s.at.z, dx, 0, dz, far);
      if (wall) far = Math.max(2, wall.dist - 0.6);
    }
    const x = s.at.x + dx / l * far, z = s.at.z + dz / l * far;
    // (as near as it can come without going through anything)
    const vx = x - a.x, vy = y - a.y, vz = z - a.z, d = Math.hypot(vx, vy, vz) || 1, hit = from ? null : this.run.world.raycast(a.x, a.y, a.z, vx / d, vy / d, vz / d, d), k = e * (hit ? Math.max(0, hit.dist - 0.5) / d : 1);
    o.x = a.x + vx * k; o.y = a.y + vy * k; o.z = a.z + vz * k;
    const yaw = Math.atan2(o.x - s.at.x, o.z - s.at.z), flat = Math.hypot(o.x - s.at.x, o.z - s.at.z), pitch = Math.atan2(s.at.y + (s.look ?? 1) - o.y, Math.max(0.5, flat));
    o.yaw = a.yaw + turnTo(a.yaw, yaw) * e; o.pitch = a.pitch + (pitch - a.pitch) * e;
    return o;
  }
  /** Over, also before its time: what it was to change is changed all the same, unless the run itself ends (`quit`). */
  reset(quit = false): void {
    const s = this.s;
    if (!s) return;
    this.hand(true); this.s = null;
    if (!this.did && !quit) { this.did = true; s.act?.(); }
  }
}
