// After the last blow: it falls into a heap of blocks, and out of the heap comes
// the one that was missing. You put it in its place; from there colour runs over
// everything, and the town stands finished. Then the smallest block gets up.
//
// (The finished yard is a second one, further off: the pale moment when the
// block goes in is when you are carried over.)

import { clamp01, easeOut, smooth } from '../../engine/ease';
import { LIT, P, particles } from '../../engine/gfx/Particles';
import type { Spot } from '../build';
import { shimmer } from '../city/foeLights';
import { T, type Draw } from '../clock/draw';
import { Actor, type Kind } from '../run/Actors';
import type { Run } from '../run/Run';
import type { Patchwork } from './patchwork';
import { smallModel } from './patchworkModel';
import { DONE, G, GAP, X, Z } from './yard';

export type EndState = 'none' | 'heap' | 'offer' | 'carry' | 'place' | 'flood' | 'little' | 'sealed' | 'out';
interface Piece { x0: number; y0: number; z0: number; x: number; y: number; z: number; w: number; a: number; tilt: number; c: number; at: number }
const COL: [number, number, number][] = [[0.62, 0.1, 0.055], [0.075, 0.23, 0.5], [0.8, 0.44, 0.07], [0.14, 0.38, 0.11], [0.29, 0.12, 0.32], [0.8, 0.7, 0.52]];

export class Finish {
  state: EndState = 'none';
  t = 0;
  /** how far colour has come from (fx, fz), and how much of the day is there */
  flood = 0; day = 0;
  fx = GAP.x + 0.5; fz = GAP.z + 0.5;
  private pieces: Piece[] = [];
  private hx = X; private hz = Z;
  private small: Actor;
  private sx = 0; private sy = 0; private sz = 0; private hop = 0;
  private hold = { x: 0, y: 0, z: 0 };

  constructor(private run: Run, private boss: Patchwork) {
    const kind: Kind = { id: 'blocklet', hp: 1, box: { w: 1, h: 1.2 }, weight: 1, speed: 0, flies: true, model: smallModel, scale: 2, burst: 0xe8b84c, think: () => { /* it goes by plan */ },
      pose: (a) => { const j = a.joints, k = this.hop, s = Math.sin(this.t * 14); a.group.position.set(this.sx, this.sy, this.sz); a.group.rotation.set(0, a.yaw, 0); j.legL.rotation.x = k ? 0.7 : s * 0.05; j.legR.rotation.x = k ? -0.5 : 0; j.body.scale.y = k ? 1.12 : 1 + Math.sin(this.t * 5) * 0.04; } };
    this.small = new Actor(kind, X, G, Z, 1);
    run.scene.add(this.small.group);
    this.small.group.visible = false;
    this.small.group.traverse((o) => { (o as unknown as { material?: { color?: { multiplyScalar(k: number): void } } }).material?.color?.multiplyScalar(0.62); });
    boss.onSealed = () => { this.small.group.visible = false; this.go('sealed'); };
  }
  private go(s: EndState): void { this.state = s; this.t = 0; }
  /** the player may go beyond the yard */
  get free(): boolean { return this.state === 'flood' || this.state === 'little' || this.state === 'sealed' || this.state === 'out'; }
  get back(): Spot { return { x: X, y: G, z: Z + DONE + 6, yaw: 0 }; }

  reset(): void { this.go('none'); this.flood = this.day = 0; this.pieces.length = 0; this.small.group.visible = false; this.boss.spent = false; }

  heap(x: number, z: number, atOnce: boolean): void {
    this.hx = x; this.hz = z; this.go('heap');
    if (atOnce) this.t = 2.4;
    for (let i = 0; i < 58; i++) {
      const u = i * 2.39996, r = Math.sqrt(i / 58) * 3.3, w = 0.62 + (i * 7 % 5) * 0.11, h = Math.max(0, 1.9 - r * 0.62) * ((i * 13 % 7) / 7);
      this.pieces.push({ x0: x + Math.cos(u) * r * 0.6, y0: G + 1 + (i * 11 % 9) * 0.55, z0: z + Math.sin(u) * r * 0.7, x: x + Math.cos(u) * r, y: G + w / 2 + h, z: z + Math.sin(u) * r, w, a: u * 1.7, tilt: i % 3 ? 0 : (i % 5 - 2) * 0.25, c: i % COL.length, at: 0.25 + (i % 11) * 0.06 });
    }
  }

  update(dt: number, d: Draw): void {
    const run = this.run, p = run.player, b = this.boss;
    this.t += dt;
    const t = this.t, near = (x: number, z: number): number => Math.hypot(p.pos.x - x, p.pos.z - z);
    if (this.state === 'heap' || this.state === 'offer' || this.state === 'carry' || this.state === 'place') this.pile(d);
    switch (this.state) {
      case 'heap':
        if (t - dt < 0.9 && t >= 0.9) { run.sfx('slam', { x: this.hx, y: G, z: this.hz, pitch: -6 }); run.shake(0.5, 0.25); b.chips(this.hx, G + 1, this.hz, 40, 6); }
        if (t > 2.6) { this.go('offer'); run.sfx('title', { vol: 0.5 }); }
        break;
      case 'offer': { // a mitten comes up out of the heap, and on it the last block
        const k = easeOut(clamp01(t / 1.4)), y = G + 0.6 + k * 2;
        d.tint(0.2, 0.36, 0.19); d.at(T.glow, this.hx, y - 0.55, this.hz + 0.6, 1, 0, 1.3, 0.8, 1.3); d.tint(1.05, 0.8, 0.3); d.at(T.glow, this.hx, y - 1.7, this.hz + 0.6, 1, 0, 0.8, 1.8, 0.8); d.plain();
        this.block(d, this.hx, y + 0.45 + Math.sin(t * 2) * 0.05, this.hz + 0.6, t * 0.6, 0.9);
        if (t > 1.2 && near(this.hx, this.hz) < 4.4 && !p.dead) { this.go('carry'); run.sfx('camp'); this.hold.x = this.hx; this.hold.y = y; this.hold.z = this.hz + 0.6; }
        break;
      }
      case 'carry': {
        // carried before you; where it goes there is a gap full of light
        const y = p.yaw, k = 1 - Math.exp(-9 * dt), h = this.hold; h.x += (p.pos.x - Math.sin(y) * 1.5 + Math.cos(y) * 0.55 - h.x) * k; h.z += (p.pos.z - Math.cos(y) * 1.5 - Math.sin(y) * 0.55 - h.z) * k; h.y += (p.pos.y + 1.15 - h.y) * k;
        this.block(d, h.x, h.y, h.z, -y, 0.5);
        const x = GAP.x + 0.5, z = GAP.z + 0.5, q = 0.7 + 0.3 * Math.sin(t * 4);
        d.glow(x, GAP.y + 0.5, z + 0.3, 1.9 * q, 0.9, 0.66, 0.3); d.glowing = 1; d.tint(1.2 * q, 0.9 * q, 0.45 * q);
        for (const s of [-1, 1]) { d.at(T.glow, x + s * 0.5, GAP.y + 0.5, z + 0.5, 1, 0, 0.07, 1, 0.07); d.at(T.glow, x, GAP.y + 0.5 + s * 0.5, z + 0.5, 1, 0, 1, 0.07, 0.07); } d.plain();
        for (let i = 0; i < 2; i++) shimmer(x, GAP.y, z + 0.6, 0.9, dt, 20);
        if (near(x, z) < 3 && !p.dead) { this.go('place'); p.untouchable = true; run.sfx('flip', { pitch: 7 }); void this.over(); }
        break;
      }
      case 'place': { const x = GAP.x + 0.5, z = GAP.z + 0.5, k = smooth(t / 0.4), h = this.hold; this.block(d, h.x + (x - h.x) * k, h.y + (GAP.y + 0.5 - h.y) * k, h.z + (z - h.z) * k, 0, 0.5 + 0.5 * k); break; }
      case 'flood': {
        const was = this.flood; this.flood = 0.6 + t * 2.2 + t * t * 2.6; this.day = smooth((t - 0.6) / 5);
        for (let i = 0, n = particles.amount(6); i < n; i++) { const u = Math.random() * 6.28, r = this.flood; if (r < 34) particles.add({ kind: P.DOT, x: this.fx + Math.cos(u) * r, y: G + Math.random() * 3, z: this.fz + Math.sin(u) * r, vx: Math.cos(u) * 3, vy: 1.2, vz: Math.sin(u) * 3, life: 0.8, size: 0.2, grow: 0.03, r: 1, g: 0.8, b: 0.4, a: 0.9, add: true, lit: LIT.SELF, outT: 0.5 }); }
        if (was < 12 && this.flood >= 12) run.sfx('title');
        if (t > 4.6) { this.go('little'); this.small.group.visible = true; this.sx = this.fx; this.sz = this.fz + 1; this.sy = G; run.sfx('turnOn', { pitch: 7, vol: 0.6 }); }
        break;
      }
      case 'little': { // up it gets, and comes over
        this.flood = Math.min(90, this.flood + dt * 30); this.day = Math.min(1, this.day + dt * 0.4);
        const dx = p.pos.x - this.sx, dz = p.pos.z - this.sz, l = Math.hypot(dx, dz) || 1, q = t % 0.62 / 0.62;
        this.small.yaw = Math.atan2(-dx, -dz);
        this.hop = t > 0.9 && l > 2.9 && q < 0.75 ? 1 : 0;
        if (this.hop) { const v = Math.min(5.5, l) * dt; this.sx += dx / l * v; this.sz += dz / l * v; }
        this.sy = G + (this.hop ? Math.sin(q / 0.75 * Math.PI) * 0.8 : Math.max(0, Math.sin(t * 7)) * 0.08);
        if (t > 0.9 && (l < 3.2 || t > 9)) b.spent = true;
        b.pos.x = this.sx; b.pos.y = this.sy + 0.2; b.pos.z = this.sz;
        this.small.age += dt; this.small.kind.pose(this.small, dt);
        break;
      }
      case 'sealed': this.day = 1; if (run.seal.state === 'done' && t > 3) this.go('out'); break;
      default: break;
    }
  }
  /** The block is in. */
  private async over(): Promise<void> {
    const run = this.run, p = run.player;
    await run.host.cover(0.45);
    if (this.state !== 'place') { p.untouchable = false; void run.host.lift(0.3); return; }
    run.stand({ x: X, y: G, z: GAP.z + DONE + 9.5, yaw: 0 }, 1); // (a few steps back, to see it)
    this.fz = GAP.z + 0.5 + DONE; this.flood = 0.6; this.go('flood');
    run.sfx('seal', { vol: 0.8 });
    run.host.arrive();
    p.untouchable = false;
    void run.host.lift(0.7);
  }

  private pile(d: Draw): void {
    const heap = this.state === 'heap', t = heap ? this.t : 9;
    for (const q of this.pieces) {
      const k = clamp01((t - q.at) / 0.55), e = k * k, y = q.y0 + (q.y - q.y0) * e + (k >= 1 ? Math.abs(Math.sin(Math.min(1, (t - q.at - 0.55) / 0.3) * Math.PI)) * 0.25 : 0), c = COL[q.c];
      d.light = 1; d.glowing = 0.3; d.tint(c[0], c[1], c[2]);
      d.at(T.glow, q.x0 + (q.x - q.x0) * k, y, q.z0 + (q.z - q.z0) * k, Math.cos(q.a), Math.sin(q.a), q.w, q.w, q.w, q.tilt * k + (1 - k) * q.a);
    }
    d.plain();
  }
  private block(d: Draw, x: number, y: number, z: number, a: number, s: number): void {
    const ux = Math.cos(a), uz = Math.sin(a);
    d.glowing = 0.75; d.tint(1.15, 0.86, 0.36); d.at(T.wax, x, y, z, ux, uz, s, s, s); d.glowing = 1; d.tint(1.35, 1.1, 0.6); d.at(T.glow, x, y, z, ux, uz, s * 0.55, s * 1.02, s * 0.55); d.at(T.glow, x, y, z, ux, uz, s * 0.55, s * 0.55, s * 1.02); d.at(T.glow, x, y, z, ux, uz, s * 1.02, s * 0.55, s * 0.55); d.plain();
    d.glow(x, y, z, 1.6 * s + 0.6, 0.6, 0.45, 0.2);
  }
  dispose(): void { this.go('none'); this.run.scene.remove(this.small.group); this.small.dispose(); }
}
