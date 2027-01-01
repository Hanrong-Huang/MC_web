// Which way the lava sea runs, as a small picture the sea's shader reads: a slow
// current that differs from place to place and goes round islands and along
// shores instead of into them (the turn of a field that is nothing at the shore).

import * as THREE from 'three';
import { CX, CZ } from '../Chunk';
import { Simplex2 } from '../Noise';

/** blocks per dot, dots across (the picture repeats: twice as wide as anybody sees) */
const STEP = 4, SIZE = 128;
export const CURRENT_WIDE = STEP * SIZE;
/** blocks from a shore within which the current bends */
const BEND = 11;
const PER = CX / STEP, W = CX * 3;

export class Current {
  readonly texture: THREE.DataTexture;
  private data = new Uint8Array(SIZE * SIZE * 4).fill(128);
  private a = new Simplex2(4177); private b = new Simplex2(911);
  private near = new Uint8Array(W * W);
  private todo = new Map<string, [number, number]>();
  private dirty = false;
  private wait = 0;

  /** `open(cx, cz)`: which columns of a chunk are sea (null: not here yet, taken as sea). */
  constructor(private open: (cx: number, cz: number) => Uint8Array | null) {
    this.texture = new THREE.DataTexture(this.data, SIZE, SIZE, THREE.RGBAFormat);
    this.texture.wrapS = this.texture.wrapT = THREE.RepeatWrapping;
    this.texture.magFilter = this.texture.minFilter = THREE.LinearFilter;
    this.texture.needsUpdate = true;
  }

  /** A chunk came or changed: it and those beside it are worked out again. */
  touched(cx: number, cz: number): void { for (let z = -1; z <= 1; z++) for (let x = -1; x <= 1; x++) this.todo.set(`${cx + x},${cz + z}`, [cx + x, cz + z]); }

  /** A few chunks a frame. */
  update(dt: number): void {
    let left = 5;
    for (const [k, [cx, cz]] of this.todo) { this.todo.delete(k); if (this.open(cx, cz)) { this.chunk(cx, cz); if (--left <= 0) break; } }
    this.wait -= dt;
    if (this.dirty && this.wait <= 0) { this.dirty = false; this.wait = 0.2; this.texture.needsUpdate = true; }
  }

  private chunk(cx: number, cz: number): void {
    const n = this.near;
    // how far each column stands from the nearest land, up to BEND * 2 half blocks
    n.fill(255);
    for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) {
      const m = this.open(cx + i - 1, cz + j - 1);
      if (m) for (let z = 0; z < CZ; z++) for (let x = 0; x < CX; x++) if (!m[x | (z << 4)]) n[(j * CZ + z) * W + i * CX + x] = 0;
    }
    for (let k = 0; k < n.length; k++) { const x = k % W, up = k >= W; if (x) n[k] = Math.min(n[k], n[k - 1] + 2); if (up) { n[k] = Math.min(n[k], n[k - W] + 2); if (x) n[k] = Math.min(n[k], n[k - W - 1] + 3); if (x < W - 1) n[k] = Math.min(n[k], n[k - W + 1] + 3); } }
    for (let k = n.length - 1; k >= 0; k--) { const x = k % W, dn = k < W * (W - 1); if (x < W - 1) n[k] = Math.min(n[k], n[k + 1] + 2); if (dn) { n[k] = Math.min(n[k], n[k + W] + 2); if (x < W - 1) n[k] = Math.min(n[k], n[k + W + 1] + 3); if (x) n[k] = Math.min(n[k], n[k + W - 1] + 3); } }
    const far = (x: number, z: number): number => { const d = n[(z + CZ) * W + x + CX] / 2, k = Math.min(1, d / BEND); return k * k * (3 - 2 * k); };
    const bx = cx * CX, bz = cz * CZ, psi = (x: number, z: number): number => (this.a.noise((bx + x) / 74, (bz + z) / 74) * 1.0 + this.b.noise((bx + x) / 27, (bz + z) / 27) * 0.22 + 0.55) * far(x, z);
    for (let j = 0; j < PER; j++) for (let i = 0; i < PER; i++) {
      const x = i * STEP + 2, z = j * STEP + 2, E = 3;
      let vx = (psi(x, z + E) - psi(x, z - E)) * 5.5, vz = -(psi(x + E, z) - psi(x - E, z)) * 5.5;
      const l = Math.hypot(vx, vz), to = Math.min(1, 0.3 + l * 0.7); // (never quite still, never a torrent)
      if (l > 0.02) { vx *= to / l; vz *= to / l; } else { vx = 0.2; vz = 0.1; }
      const at = (v: number): number => ((Math.floor(v / STEP) % SIZE) + SIZE) % SIZE, p = (at(bz + z) * SIZE + at(bx + x)) * 4;
      const cool = 0.56 + 0.5 * this.b.noise((bx + x) / 41 + 90, (bz + z) / 41) + 0.16 * this.a.noise((bx + x) / 13, (bz + z) / 13 + 50);
      this.data[p] = 128 + vx * 127; this.data[p + 1] = 128 + vz * 127;
      this.data[p + 2] = (this.a.noise((bx + x) / 60 + 40, (bz + z) / 60) * 0.5 + 0.5) * 255;
      this.data[p + 3] = Math.max(0, Math.min(1, cool)) * 255;
    }
    this.dirty = true;
  }

  clear(): void { this.todo.clear(); }
  dispose(): void { this.texture.dispose(); }
}
