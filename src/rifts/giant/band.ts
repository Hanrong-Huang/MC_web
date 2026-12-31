// The toys of one run together: who may strike next (never more than two at a
// time), what the ground says before a blow, and where they may go.

import type { Msg } from '../../i18n';
import type { Actor } from '../run/Actors';
import type { Run } from '../run/Run';
import { SIGN, Signs, type Sign } from '../city/signs';

export interface Box { x0: number; z0: number; x1: number; z1: number }
const WIDE: Box = { x0: -1e9, z0: -1e9, x1: 1e9, z1: 1e9 };

export class Band {
  /** the ground of the fight under way */
  pen: Box = WIDE;
  gap = 0;
  /** helpers called by the big one, still to come */
  calls = 0;
  readonly signs: Signs;
  constructor(readonly run: Run) { this.signs = new Signs(run.scene); }

  /** how many may strike at once */
  most = 2;
  busy(): number { let n = 0; for (const a of this.run.actors.list) if (!a.dead && a.n.tok > 0) n++; return n; }
  /** May this one strike now? From behind your back only after a wait. */
  ask(a: Actor, dt: number): boolean {
    const run = this.run, p = run.player;
    if (a.rest > 0 || this.gap > 0 || p.dead || run.view.moving || run.t < 1.2 || this.busy() >= this.most) return false;
    if (!run.view.away) {
      const dx = a.pos.x - p.pos.x, dz = a.pos.z - p.pos.z, l = Math.hypot(dx, dz) || 1;
      if (-(dx * Math.sin(p.yaw) + dz * Math.cos(p.yaw)) / l < 0.45 && (a.n.lurk = (a.n.lurk ?? 0) + dt) < 1.1) return false;
    }
    a.n.lurk = 0; a.n.tok = 1; this.gap = 0.3;
    return true;
  }
  free(a: Actor, rest: number): void { a.n.tok = 0; a.rest = Math.max(a.rest, rest); }
  warn(a: Actor, pitch = 0, secs = 0, hint?: Msg): void { this.run.sfx('warn', { x: a.pos.x, y: a.my, z: a.pos.z, pitch }); if (secs) this.run.blows.warn(a.kind.id, { from: a, secs, hint }); }
  disc(x: number, y: number, z: number, r: number): Sign | null { return this.signs.get(SIGN.DISC, x, y, z, 1, r); }
  strip(x: number, y: number, z: number, wide: number, long: number, yaw: number): Sign | null { return this.signs.get(SIGN.STRIP, x, y, z, 1, wide, long, yaw); }

  /** Nobody leaves the ground of the fight. (`you`: you are in it too; with friends you may still be on the way) */
  hold(you = true): void {
    const b = this.pen, p = this.run.player;
    if (b === WIDE) return;
    const keep = (pos: { x: number; z: number }, vel: { x: number; z: number }, m: number): void => {
      if (pos.x < b.x0 + m) { pos.x = b.x0 + m; vel.x = Math.max(0, vel.x); } else if (pos.x > b.x1 - m) { pos.x = b.x1 - m; vel.x = Math.min(0, vel.x); }
      if (pos.z < b.z0 + m) { pos.z = b.z0 + m; vel.z = Math.max(0, vel.z); } else if (pos.z > b.z1 - m) { pos.z = b.z1 - m; vel.z = Math.min(0, vel.z); }
    };
    if (you) keep(p.pos, p.vel, 0.4);
    const q = this.run.party;
    for (const a of this.run.actors.list) if (!a.dead && (!q || q.owns(a))) keep(a.pos, a.vel, a.kind.box.w / 2);
  }
  open(): void { this.pen = WIDE; this.calls = 0; }

  update(dt: number, real: number): void { this.gap = Math.max(0, this.gap - dt); this.signs.update(dt, real); }
  clear(): void { this.signs.clear(); this.calls = 0; }
  dispose(): void { this.signs.dispose(); }
}
