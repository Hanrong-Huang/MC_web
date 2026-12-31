// The keyboard on the desk. A key goes down under somebody of full size and
// springs up when they step off: whoever came after them is thrown. Toys and
// beans are too light to press one.

import * as THREE from 'three';
import { clamp01 } from '../../engine/ease';
import { P, particles } from '../../engine/gfx/Particles';
import type { Run } from '../run/Run';
import { DESK, KEYS } from './mapDesk';
import { M, T, type Shape } from './room';
import { Geo, roomMat } from './set';

const N = KEYS.cols * KEYS.rows;
/** which sign is on which key: four rows of eight, the top row first */
const SIGNS = [16, 22, 4, 17, 19, 24, 20, 8, 0, 18, 3, 5, 6, 7, 9, 10, 25, 23, 2, 21, 1, 13, 12, 39, 38, 32, 35, 37, 37, 33, 36, 34];
const HUE = [0xd8ccb0, 0xd8ccb0, 0xc9bb9c, 0xb9503c];

export class Keys {
  private mesh: THREE.Mesh;
  private pos: THREE.BufferAttribute;
  private base: Float32Array;
  private per = 0;
  /** 0 up, 1 down (somebody is on it), 2 springing */
  private state = new Uint8Array(N);
  /** it was you who trod on it */
  private yours = new Uint8Array(N);
  private t = new Float32Array(N);
  private y = new Float32Array(N);
  /** toys thrown so far */
  flung = 0;

  constructor(private run: Run) {
    const g = new Geo(), s = KEYS.size;
    for (let k = 0; k < N; k++) {
      const i = k % KEYS.cols, j = (k / KEYS.cols) | 0, x = KEYS.x + i * s, z = KEYS.z + j * s, sign = SIGNS[(KEYS.cols - 1 - i) * KEYS.rows + j];
      const cap = (m: number, y0: number, y1: number, print: boolean): Shape => ({ form: 'box', x0: x + m, y0, z0: z + m, x1: x + s - m, y1, z1: z + s - m, t: T.PLAIN, o: { c: HUE[i === 0 ? 3 : (j + i) % 3], yaw: -Math.PI / 2, print: print ? M.SIGNS : undefined, sign, skip: 'b' }, n: 4, taper: 1 });
      const n0 = g.count;
      g.add(cap(0.14, DESK - 0.5, DESK - 0.08, false)); g.add(cap(0.36, DESK - 0.1, DESK + 0.1, true));
      this.per = g.count - n0;
    }
    const geo = g.build();
    this.pos = geo.getAttribute('position') as THREE.BufferAttribute;
    this.pos.setUsage(THREE.DynamicDrawUsage);
    this.base = (this.pos.array as Float32Array).slice();
    this.mesh = new THREE.Mesh(geo, roomMat(run.host.renderer));
    run.scene.add(this.mesh);
  }

  private at(x: number, z: number): number { const i = Math.floor((x - KEYS.x) / KEYS.size), j = Math.floor((z - KEYS.z) / KEYS.size); return i < 0 || j < 0 || i >= KEYS.cols || j >= KEYS.rows ? -1 : j * KEYS.cols + i; }

  update(dt: number, on: boolean): void {
    this.mesh.visible = on;
    if (!on || dt <= 0) return;
    const p = this.run.player, here = !p.dead && p.size === 1 && p.onGround && Math.abs(p.pos.y - DESK) < 0.4 ? this.at(p.pos.x, p.pos.z) : -1;
    // (friends press them too: what flies when they step off is up to their game)
    const theirs: number[] = []; if (this.run.party) for (const m of this.run.party!.mates.values()) if (m.here && !m.dead && m.size === 1 && m.onGround && Math.abs(m.pos.y - DESK) < 0.4) theirs.push(this.at(m.pos.x, m.pos.z));
    let moved = false;
    for (let k = 0; k < N; k++) {
      this.t[k] += dt;
      const down = k === here || theirs.includes(k);
      if (down && this.state[k] !== 1) { this.yours[k] = k === here ? 1 : 0; this.state[k] = 1; this.t[k] = 0; this.run.sfx('count', { x: KEYS.x + (k % KEYS.cols + 0.5) * KEYS.size, y: DESK, z: KEYS.z + (((k / KEYS.cols) | 0) + 0.5) * KEYS.size, pitch: 1 + k % 6, vol: 0.4 }); } else if (!down && this.state[k] === 1) { if (this.t[k] > 0.12) this.spring(k); }
      const u = this.t[k], want = this.state[k] === 1 ? -0.3 : this.state[k] === 2 ? (u < 0.12 ? 1.1 * clamp01(u / 0.06) : 1.1 * Math.exp(-(u - 0.12) * 9) * Math.cos((u - 0.12) * 22)) : 0;
      if (this.state[k] === 2 && u > 0.7) this.state[k] = 0;
      const y = this.state[k] === 2 ? want : this.y[k] + (want - this.y[k]) * (1 - Math.exp(-30 * dt));
      if (Math.abs(y - this.y[k]) > 0.002) { this.y[k] = y; moved = true; const a = this.pos.array as Float32Array; for (let v = k * this.per * 3 + 1; v < (k + 1) * this.per * 3; v += 3) a[v] = this.base[v] + y; }
    }
    if (moved) this.pos.needsUpdate = true;
  }

  private spring(k: number): void {
    const run = this.run, s = KEYS.size, x = KEYS.x + (k % KEYS.cols + 0.5) * s, z = KEYS.z + (((k / KEYS.cols) | 0) + 0.5) * s;
    this.state[k] = 2; this.t[k] = 0;
    let n = 0;
    if (this.yours[k]) for (const a of run.actors.list) {
      const m = s / 2 + 0.35 + a.kind.box.w * 0.3;
      if (a.dead || a.age < 0.4 || Math.abs(a.pos.x - x) > m || Math.abs(a.pos.z - z) > m || a.pos.y > DESK + 1.2) continue;
      const heavy = a.kind.weight > 0.9;
      if (run.actors.hit(a, { dmg: heavy ? 12 : 9, x: x + (run.player.pos.x - x) * 2, z: z + (run.player.pos.z - z) * 2, push: 9, lift: 11, heavy: true, stop: 0.07, from: 'world' })) n++;
    }
    run.sfx('spring', { x, y: DESK, z, vol: n ? 1 : 0.4 }); if (n) run.sfx('hitHeavy', { x, y: DESK, z, pitch: n + 2 });
    if (n) { this.flung += n; run.shake(0.18, 0.1); }
    for (let i = 0, c = particles.amount(n ? 10 : 4); i < c; i++) { const u = Math.random() * 6.283; particles.add({ kind: P.PUFF, x: x + Math.cos(u) * 1.4, y: DESK + 0.2, z: z + Math.sin(u) * 1.4, vx: Math.cos(u) * 2.5, vy: 1, vz: Math.sin(u) * 2.5, life: 0.4, size: 0.15, grow: 0.5, r: 0.8, g: 0.75, b: 0.65, a: 0.5, drag: 3, outT: 0.3 }); }
  }
  reset(): void { this.state.fill(0); this.t.fill(9); }
  dispose(): void { this.run.scene.remove(this.mesh); this.mesh.geometry.dispose(); }
}
