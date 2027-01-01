// The rule of the giant's room: two bodies, one key. At a mouse's size you can
// push, press and sweep; at a bean's you fit through any crack, weigh nothing,
// and a breath of air lifts you.

import { P, particles } from '../../engine/gfx/Particles';
import { damp } from '../../engine/ease';
import { overlapsAny } from '../../engine/Physics';
import type { World } from '../../engine/World';
import type { Run } from '../run/Run';

export const BEAN = 0.25;
const FULL = { w: 0.6, h: 1.8 };
/** where there may be room to grow, near first */
const NEAR: [number, number][] = [[0, 0]];
for (const r of [0.15, 0.3, 0.45, 0.6]) for (let i = 0; i < 8; i++) NEAR.push([Math.cos(i * Math.PI / 4) * r, Math.sin(i * Math.PI / 4) * r]);
const AT = { x: 0, y: 0, z: 0 };

/** Where the full body fits: here, or a step aside; up a little from a ledge's edge. */
export function roomToGrow(w: World, p: { x: number; y: number; z: number }, plane = false): { x: number; y: number; z: number } | null {
  for (const up of [0, 0.3]) for (const [x, z] of NEAR) {
    if (plane && Math.abs(z) > 0.01) continue; // (seen from the side: only along the picture)
    AT.x = p.x + x; AT.y = p.y + up; AT.z = p.z + z;
    if (!overlapsAny(w, AT, FULL)) return AT;
  }
  return null;
}

export class Size {
  /** 1 while small, eased (for the music and the picture) */
  k = 0;
  /** seconds since the last change, changes so far, times there was no room */
  t = 9; changes = 0; refused = 0;
  /** no changing now (thrown about, on the way in or out of somewhere) */
  held = false;
  /** the change made by the key itself (tricks.ts) */
  onTurn: ((big: boolean) => void) | null = null;
  constructor(private run: Run) {}

  get small(): boolean { return this.run.player.size < 1; }

  /** The key. False when there is no room to grow. */
  turn(): boolean {
    const run = this.run, p = run.player;
    if (this.held || this.t < 0.18) return false;
    if (!this.small) { this.set(BEAN); run.sfx('shrink'); this.onTurn?.(false); return true; }
    const to = this.room();
    if (!to) { this.refused++; run.sfx('flipDud'); run.shake(0.12, 0.03); return false; }
    p.pos.x = to.x; p.pos.y = to.y; p.pos.z = to.z;
    this.set(1);
    run.sfx('grow');
    this.onTurn?.(true);
    return true;
  }

  room(): { x: number; y: number; z: number } | null { return roomToGrow(this.run.world, this.run.player.pos, this.run.view.shot?.kind === 'side'); }

  set(s: number): void {
    const p = this.run.player;
    if (p.size === s) return;
    const big = s === 1;
    p.resize(s);
    this.t = 0; this.changes++;
    const n = particles.amount(big ? 18 : 14);
    for (let i = 0; i < n; i++) {
      const u = i / n * 6.283, v = big ? 3.2 : -1.6, r = big ? 0.3 : 1.1;
      particles.add({ kind: P.PUFF, x: p.pos.x + Math.cos(u) * r, y: p.pos.y + (big ? 0.5 : 0.3), z: p.pos.z + Math.sin(u) * r, vx: Math.cos(u) * v, vy: big ? 0.9 : 0.2, vz: Math.sin(u) * v, life: 0.4, size: big ? 0.16 : 0.2, grow: big ? 0.5 : -0.1, r: 0.75, g: 0.82, b: 1, a: 0.5, drag: 3, inT: 0.02, outT: 0.3 });
    }
  }
  /** Full size at once, without a word (a camp, a retry). */
  reset(): void { this.run.player.resize(1); this.held = false; this.t = 9; this.k = 0; }

  update(dt: number): void { this.t += dt; this.k = damp(this.k, this.small ? 1 : 0, 6, dt); }
}
