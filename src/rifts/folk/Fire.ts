// Fire from the Match Staff: whoever is alight burns for a while and passes it
// on to whoever comes too near; a patch of it burns on the ground, and the hot
// air over it carries whatever weighs nothing (you, when you are small).

import { LIT, P, particles } from '../../engine/gfx/Particles';
import type { Actor } from '../run/Actors';
import type { Run } from '../run/Run';

const TICK = 0.5, HURT = 2.2, NEAR = 0.7;
interface Patch { x: number; y: number; z: number; t: number; tall: number }

export class Fire {
  readonly patches: Patch[] = [];
  /** for the tests */
  readonly log = { lit: 0, spread: 0, lifted: 0 };
  private hum = 0;
  constructor(private run: Run) {}

  light(a: Actor, secs: number): void {
    if (a.dead || a.kind.weight >= 1) return;
    if (!(a.n.burn > 0)) { this.log.lit++; a.n.burnTick = TICK; this.run.sfx('warnWind', { x: a.pos.x, y: a.my, z: a.pos.z, pitch: 10, vol: 0.35 }); }
    a.n.burn = Math.max(a.n.burn ?? 0, secs);
  }
  /** On the ground here, `tall` blocks of hot air over it. */
  patch(x: number, y: number, z: number, secs: number, tall: number): void {
    const w = this.run.world;
    for (let i = 0; i < 5 && !w.isSolidAt(Math.floor(x), Math.floor(y - 0.05), Math.floor(z)); i++) y = Math.floor(y - 0.05);
    if (this.patches.length > 3) this.patches.shift();
    this.patches.push({ x, y, z, t: secs, tall });
  }

  update(dt: number): void {
    const run = this.run, p = run.player, all = run.actors.list, small = p.size < 1;
    for (const a of all) {
      if (a.dead || !(a.n.burn > 0)) continue;
      a.n.burn -= dt;
      const w = a.kind.box.w / 2;
      if (Math.random() < dt * 75) this.flame(a.pos.x + (Math.random() - 0.5) * w * 2, a.pos.y + Math.random() * a.kind.box.h, a.pos.z + (Math.random() - 0.5) * w * 2, 0.2 + w * 0.2, 2.6);
      if ((a.n.burnTick -= dt) > 0) continue;
      a.n.burnTick = TICK;
      run.actors.hit(a, { dmg: HURT, x: a.pos.x, z: a.pos.z, push: 0, lift: 0, heavy: false, from: 'world' });
      // (once each, and shorter: it goes through a crowd and dies down)
      if (a.n.burn > 0.4) for (const b of all) if (b !== a && !b.dead && !(b.n.burn > 0) && !(b.n.burnt > 0) && Math.hypot(b.pos.x - a.pos.x, b.pos.z - a.pos.z) < w + b.kind.box.w / 2 + NEAR && Math.abs(b.pos.y - a.pos.y) < 1.8) { b.n.burnt = 1; this.log.spread++; this.light(b, Math.min(2.2, a.n.burn + 0.6)); }
    }
    for (let i = this.patches.length - 1; i >= 0; i--) {
      const q = this.patches[i];
      if ((q.t -= dt) <= 0) { this.patches.splice(i, 1); continue; }
      const k = Math.min(1, q.t * 1.5);
      if (Math.random() < dt * 70) { const u = Math.random() * 6.28, r = Math.sqrt(Math.random()) * 0.75 * k; this.flame(q.x + Math.cos(u) * r, q.y + 0.1, q.z + Math.sin(u) * r, 0.3 * k + 0.08, 3.4); }
      if (Math.random() < dt * 14) particles.add({ kind: P.PIXEL, x: q.x + (Math.random() - 0.5) * 1.2, y: q.y + 0.6, z: q.z + (Math.random() - 0.5) * 1.2, vx: 0, vy: 6.5, vz: 0, life: q.tall / 7, size: 0.045, grow: 0.02, r: 0.95, g: 0.5, b: 0.2, a: 0.6, lit: LIT.SELF, inT: 0.1, outT: 0.4 });
      for (const a of all) if (!a.dead && Math.hypot(a.pos.x - q.x, a.pos.z - q.z) < 0.9 + a.kind.box.w / 2 && Math.abs(a.pos.y - q.y) < 1.2) this.light(a, 2);
      if (!small || p.dead || Math.hypot(p.pos.x - q.x, p.pos.z - q.z) > 1.15 || p.pos.y < q.y - 0.3 || p.pos.y > q.y + q.tall) continue;
      const top = Math.max(0, Math.min(1, (q.y + q.tall - p.pos.y) / 2.5));
      p.vel.y += (7.5 * top - p.vel.y) * (1 - Math.exp(-8 * dt)) + 15.5 * dt; // (as the room's own warm air does it)
      p.clearFall();
      this.log.lifted += dt;
    }
    if (this.patches.length && (this.hum -= dt) <= 0) { this.hum = 0.45; const q = this.patches[this.patches.length - 1]; run.sfx('sweep', { x: q.x, y: q.y, z: q.z, vol: 0.12, pitch: -7 }); }
  }
  private flame(x: number, y: number, z: number, size: number, up: number): void {
    const q = Math.random(), add = !this.run.level.paper; // (light doesn't show on white paper)
    particles.add({ kind: add ? P.PIXEL : P.INK, x, y, z, vx: (Math.random() - 0.5) * 0.8, vy: up * (0.7 + Math.random() * 0.6), vz: (Math.random() - 0.5) * 0.8, life: 0.28 + Math.random() * 0.25, size: size * (0.4 + Math.random() * 0.3), grow: size * 0.1, r: add ? 0.95 : 0.5, g: add ? 0.16 + q * 0.42 : 0.05 + q * 0.18, b: add ? q * 0.08 : 0.02, a: 0.9, lit: LIT.SELF, inT: 0.03, outT: 0.12 });
  }
  clear(): void { this.patches.length = 0; }
}
