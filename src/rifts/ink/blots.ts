// Blots of ink in the air: what the brush imps and the dragon throw. A small
// pool, one instanced draw.

import * as THREE from 'three';
import type { Run } from '../run/Run';
import { splash } from './foes';
import { uOf } from './scroll';

const N = 24, G = 15;
interface Blot { on: boolean; x: number; y: number; vx: number; vy: number; dmg: number; r: number; t: number; wait: number }
const M = new THREE.Matrix4();

export class Blots {
  private list: Blot[] = Array.from({ length: N }, () => ({ on: false, x: 0, y: 0, vx: 0, vy: 0, dmg: 0, r: 0.2, t: 0, wait: 0 }));
  private mesh: THREE.InstancedMesh;
  /** a blot came down here */
  landed: ((x: number, y: number) => void) | null = null;
  constructor(private run: Run) {
    this.mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0x0c0d11, fog: false }), N);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    run.scene.add(this.mesh);
  }
  private add(x: number, y: number, vx: number, vy: number, dmg: number, r: number, wait: number): void {
    const b = this.list.find((o) => !o.on);
    if (!b) return;
    b.on = true; b.x = x; b.y = y; b.vx = vx; b.vy = vy; b.dmg = dmg; b.r = r; b.t = 0; b.wait = wait;
  }
  /** In an arc to where somebody will be. */
  lob(x: number, y: number, tx: number, ty: number, dmg: number, secs = 0.95): void { this.tell(x, y, (tx - x) / secs, (ty - y) / secs + G * secs / 2, dmg, 0.2, 0); this.add(x, y, (tx - x) / secs, (ty - y) / secs + G * secs / 2, dmg, 0.2, 0); }
  /** Straight down after `wait` seconds of hanging there. */
  drop(x: number, y: number, dmg: number, wait: number): void { this.tell(x, y, 0, 0, dmg, 0.34, wait); this.add(x, y, 0, 0, dmg, 0.34, wait); }

  /** Friends see it fly as well, and each game looks after its own player. */
  private tell(...v: number[]): void { this.run.party?.level('blot', ...v.map((q) => Math.round(q * 100) / 100)); }
  told(v: number[]): void { this.add(...(v as [number, number, number, number, number, number, number])); }

  /** A gust turns round what flies there. */
  blow(x: number, y: number, dx: number, reach: number): void {
    for (const b of this.list) if (b.on && (b.x - x) * dx > -1 && (b.x - x) * dx < reach && Math.abs(b.y - y) < 3.4) { b.wait = 0; b.vx = dx * (13 + Math.random() * 4); b.vy = 3 + Math.random() * 3; b.t = Math.max(b.t, 3.6); }
  }

  /** Drawn to the brush at (x, y): how many got there. */
  drink(x: number, y: number, reached: (u: number, y: number) => boolean, dt: number): number {
    let n = 0;
    for (const b of this.list) {
      if (!b.on || !reached(uOf(b.x), b.y)) continue;
      b.wait = 0; b.dmg = 0;
      const dx = x - b.x, dy = y - b.y, l = Math.hypot(dx, dy) || 1, k = 1 - Math.exp(-9 * dt);
      b.vx += (dx / l * 17 - b.vx) * k; b.vy += (dy / l * 17 + G * dt - b.vy) * k;
      if (l < 1.1) { b.on = false; n++; }
    }
    return n;
  }

  update(dt: number): void {
    const p = this.run.player, w = this.run.world;
    let any = false;
    for (let i = 0; i < N; i++) {
      const b = this.list[i];
      if (!b.on) { M.makeScale(0, 0, 0); this.mesh.setMatrixAt(i, M); continue; }
      any = true; b.t += dt;
      let s = b.r;
      if (b.wait > 0) { b.wait -= dt; s *= Math.min(1, b.t * 3) * (1 + 0.15 * Math.sin(b.t * 24)); if (b.wait <= 0) b.vy = -7; } else {
        b.vy -= G * dt; b.x += b.vx * dt; b.y += b.vy * dt;
        const hit = !p.dead && Math.abs(b.x - p.pos.x) < 0.42 + b.r && b.y > p.pos.y - b.r && b.y < p.pos.y + 1.8 + b.r;
        if (hit) { if (b.dmg > 0) this.run.strike(b.dmg, b.x - b.vx, 8.5, 3, undefined, 'imp'); b.on = false; splash(b.x, b.y, 8); } else if (w.isSolidAt(Math.floor(b.x), Math.floor(b.y - b.r * 0.6), 8)) { b.on = false; splash(b.x, b.y, 7); this.landed?.(b.x, b.y); } else if (b.t > 5) b.on = false;
      }
      const v = b.wait > 0 ? 0 : Math.min(0.6, Math.abs(b.vy) * 0.04);
      M.makeScale(s * (1 - v * 0.4), s * (1 + v), s); M.setPosition(b.x, b.y, 8.6); this.mesh.setMatrixAt(i, M);
    }
    if (any || this.mesh.visible) this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.visible = any;
  }
  clear(): void { for (const b of this.list) b.on = false; }
  dispose(): void { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); this.mesh.dispose(); }
}
