// The ash fox among the pets: one more thing from every monster, a nose for
// chests under the ground, and smoke to vanish in when they close round you.

import { B, def } from '../Blocks';
import { CY } from '../Chunk';
import type { Entity } from '../EntityManager';
import type { Player } from '../Player';
import { m } from '../../i18n';
import { LIT, P, particles } from '../gfx/Particles';
import { RIFT } from '../../rifts/ids';
import type { PetHost, Pets } from './Pets';

const { hypot, random, floor, atan2, max, min, sin, cos, sqrt } = Math;
/** chunks each way it smells, and how near you must stay for it to lead */
const NOSE = 2, SMOKE_REST = 45, SMOKE = 6;

export class Fox {
  // the nose: one chunk at a time
  private step = 0;
  private stepT = 0;
  private best = Infinity;
  private bestAt: [number, number, number] | null = null;
  /** the chest it leads to */
  scent: [number, number, number] | null = null;
  private done = new Set<string>();
  private trailT = 0;
  // the smoke
  private rest = 0;
  private cloudT = 0;
  private watchT = 0;
  private ghost: Player | null = null;
  constructor(private h: PetHost, private pets: Pets) {}

  // --- a share of the loot -------------------------------------------------------------------

  /** Called round a monster's loot: `roll` drops it once. With the fox about one more thing falls. */
  share(e: Entity, roll: () => void): void {
    const h = this.h, n0 = h.entities.length;
    roll();
    const fox = this.pets.along('ash_fox'), p = h.player;
    if (!fox || !p || e.tamed || !e.fought || hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z) > 26) return;
    let fell = h.entities.slice(n0).filter((d) => d.kind === 'drop' && !d.dead);
    if (fell.length) {
      fell = fell.filter((d) => def(d.itemId).stack > 1 && !d.ench); // (never a second one of something it had picked up)
      if (!fell.length) return;
      const d = fell[floor(random() * fell.length)];
      h.spawnDrop(e.pos.x, e.pos.y + 0.4, e.pos.z, d.itemId, 1);
    } else {
      // empty-handed: it looks again, and keeps one thing of what it finds
      for (let i = 0; i < 8 && !fell.length; i++) { const n = h.entities.length; roll(); fell = h.entities.slice(n).filter((d) => d.kind === 'drop' && !d.dead); }
      fell.forEach((d, i) => { if (i) d.dead = true; else d.count = 1; });
      if (!fell.length) return;
    }
    // a streak of sparks from the fox to it
    for (let i = 1; i < 9; i++) particles.ember(fox.pos.x + (e.pos.x - fox.pos.x) * i / 9, fox.pos.y + 0.5 + (e.pos.y - fox.pos.y) * i / 9, fox.pos.z + (e.pos.z - fox.pos.z) * i / 9, 0.5);
    fox.swingT = 0.3;
  }

  // --- every frame -------------------------------------------------------------------------------

  update(dt: number): void {
    this.rest = max(0, this.rest - dt);
    const p = this.h.player;
    if (this.cloudT > 0) { this.cloudT -= dt; if (p && random() < dt * 34) this.puff(p, 2.3); if (this.cloudT <= 0) this.ghost = null; }
    if (!p) return;
    if (this.h.world.dimension === RIFT || !this.pets.along('ash_fox', 1, 1)) { this.scent = null; this.step = 0; this.best = Infinity; this.bestAt = null; } else this.sniff(dt, p);
    if ((this.watchT -= dt) <= 0) { this.watchT = 0.3; this.guard(p); }
  }

  private sniff(dt: number, p: Player): void {
    const w = this.h.world;
    const s = this.scent;
    if (s) {
      // opened, dug up or left behind
      if (w.getBlock(s[0], s[1], s[2]) !== B.CHEST_LOOT || hypot(s[0] - p.pos.x, s[2] - p.pos.z) > 60) { this.done.add(s.join()); this.scent = null; }
      return;
    }
    if ((this.stepT -= dt) > 0) return;
    this.stepT = 0.12;
    const N = NOSE * 2 + 1, i = this.step++;
    if (i >= N * N) {
      this.step = 0; this.stepT = 3;
      if (this.bestAt) this.found(this.bestAt);
      this.bestAt = null; this.best = Infinity;
      return;
    }
    const cx = (floor(p.pos.x) >> 4) + (i % N) - NOSE, cz = (floor(p.pos.z) >> 4) + floor(i / N) - NOSE, c = w.getChunk(cx, cz);
    if (!c?.ready) return;
    const d = c.data as unknown as { indexOf(v: number, from?: number): number };
    for (let k = d.indexOf(B.CHEST_LOOT); k >= 0; k = d.indexOf(B.CHEST_LOOT, k + 1)) {
      const y = k >> 8, x = cx * 16 + (k & 15), z = cz * 16 + ((k >> 4) & 15);
      // under something: what stands in the open anyone can see
      if (y >= CY || (w.dimension !== 'nether' && y + 2 >= c.heightmap[k & 255]) || this.done.has(`${x},${y},${z}`)) continue;
      const far = hypot(x - p.pos.x, y - p.pos.y, z - p.pos.z);
      if (far < this.best) { this.best = far; this.bestAt = [x, y, z]; }
    }
  }
  private found(at: [number, number, number]): void {
    this.scent = at;
    const e = this.pets.along('ash_fox', 1, 1);
    if (!e) return;
    this.h.audio.mobSound('ash_fox', 0.8);
    this.h.onToast?.(m('{mob} smells something buried. Follow the sparks.', { mob: this.pets.nameOf(e.pet!) }));
  }

  // --- surrounded ---------------------------------------------------------------------------------------

  private guard(p: Player): void {
    if (this.rest > 0 || p.mode !== 'survival' || p.dead) return;
    const e = this.pets.along('ash_fox', 1, 2);
    if (!e || hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z) > 16) return;
    let n = 0;
    for (const o of this.h.mobList) if (o.state === 'chase' && !o.tamed && !o.dead && !o.foe && hypot(o.pos.x - p.pos.x, o.pos.y - p.pos.y, o.pos.z - p.pos.z) < 5.5) n++;
    if (n < 3) return;
    this.rest = SMOKE_REST;
    this.cloudT = SMOKE;
    // while it hangs there, they see somebody who isn't in reach: you as you were, untouchable
    this.ghost = Object.create(p, { pos: { value: { ...p.pos } }, mode: { value: 'creative' }, damage: { value: () => false }, applyKnockback: { value: () => undefined } }) as Player;
    for (const o of this.h.mobList) if (o.state === 'chase' && !o.tamed && !o.foe) { o.state = 'wander'; o.stateTime = 3; o.angryT = 0; }
    for (let i = 0; i < 44; i++) this.puff(p, 2.6);
    this.h.audio.play('fizz', 0.7);
    this.h.audio.mobSound('ash_fox', 0.9, 'hurt');
    this.h.onToast?.(m('{mob} hides you in its smoke.', { mob: this.pets.nameOf(e.pet!) }));
  }
  /** What monsters take for you while the smoke lasts. */
  hides(): Player | null { return this.cloudT > 0 ? this.ghost : null; }

  private puff(p: { pos: { x: number; y: number; z: number } }, r: number): void {
    const a = random() * 6.28, d = r * (0.42 + 0.58 * sqrt(random())), c = 0.17 + random() * 0.17; // (round you rather than in your eyes)
    particles.add({ kind: P.PUFF, x: p.pos.x + cos(a) * d, y: p.pos.y + 0.2 + random() * 1.5, z: p.pos.z + sin(a) * d, vx: (random() - 0.5) * 0.5, vy: 0.1 + random() * 0.25, vz: (random() - 0.5) * 0.5,
      life: 1.4 + random() * 1.2, size: 0.9, grow: 1.9, r: c, g: c * 0.94, b: c * 0.96, a: 0.95, lit: LIT.WORLD, drag: 0.8, spin: random() - 0.5, inT: 0.12, outT: 1 });
  }

  // --- at heel -----------------------------------------------------------------------------------------------

  drive(e: Entity, dt: number): void {
    const p = this.h.player!, mv = this.pets.move, s = this.scent, x = e.mx;
    const mine = s && this.pets.along('ash_fox', 1, 1) === e;
    if (x.act === 'scent') x.act = '';
    if (e.variant === 2 && random() < dt * 5) particles.ember(e.pos.x + sin(e.visYaw) * 0.9, e.pos.y + 0.9, e.pos.z + cos(e.visYaw) * 0.9, 0.8);
    if (!s || !mine || e.sitting || e.target || hypot(p.pos.x - e.pos.x, p.pos.z - e.pos.z) > 12) { mv.walk(e, dt); return; }
    // a few steps ahead of you toward it; right above it, it digs
    const g = mv.goal, dx = s[0] + 0.5 - p.pos.x, dz = s[2] + 0.5 - p.pos.z, d = hypot(dx, dz) || 1, lead = min(d, 4.5);
    g.x = p.pos.x + dx / d * lead; g.z = p.pos.z + dz / d * lead; g.y = p.pos.y; g.near = 0.5; g.top = d > 6 ? 6 : 3.4;
    g.yaw = atan2(-(s[0] + 0.5 - e.pos.x), -(s[2] + 0.5 - e.pos.z));
    mv.walk(e, dt, g);
    const at = hypot(s[0] + 0.5 - e.pos.x, s[2] + 0.5 - e.pos.z);
    if (hypot(e.vel.x, e.vel.z) < 0.6) x.act = 'scent';
    if ((this.trailT -= dt) > 0) return;
    if (at < 1.3) {
      this.trailT = 0.35;
      const under = this.h.world.getBlock(floor(e.pos.x), floor(e.pos.y - 0.2), floor(e.pos.z));
      if (under !== B.AIR && def(under).solid) this.h.spawnBlockParticles(floor(e.pos.x), floor(e.pos.y), floor(e.pos.z), under, 3);
    } else {
      this.trailT = 0.7;
      // sparks that run on the way it means
      const k = 3.2 / at, vx = (s[0] + 0.5 - e.pos.x) * k, vz = (s[2] + 0.5 - e.pos.z) * k;
      for (let i = 0; i < 5; i++) particles.add({ kind: P.SPARK, x: e.pos.x, y: e.pos.y + 0.7, z: e.pos.z, vx: vx * (0.7 + i * 0.12), vy: 0.35, vz: vz * (0.7 + i * 0.12), life: 1 + i * 0.12, size: 0.13, grow: 0.04, r: 1, g: 0.45, b: 0.1, add: true, lit: LIT.SELF, drag: 0.5, blink: 1, outT: 0.4 });
    }
  }
}
