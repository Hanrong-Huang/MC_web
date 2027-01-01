// The light in every cell around the camera, flooded the same way the mesher
// floods a chunk, in a small 3D texture. Creatures, dropped items and particles
// read it, so a cow in a barn or a spark in a cave is lit like the wall behind it.

import * as THREE from 'three';
import { CY, isGlower } from '../Chunk';
import { B, LIGHT_COLOR, OPAQUE_LUT, SOUL_LIGHTS, WET_LUT, emitLevel } from '../Blocks';
import type { World } from '../World';
import { ENV, bindShared } from './Env';

const NX = 44, NY = 28, NZ = 44;
const N = NX * NY * NZ;
const SX = NY, SZ = NX * NY; // index = z * NX * NY + x * NY + y

export class LightVolume {
  private tex: THREE.Data3DTexture;
  private data = new Uint8Array(N * 4);
  /** the colour of the block light in each cell, where it is asked for */
  private tint: { tex: THREE.Data3DTexture; data: Uint8Array; order: Int32Array } | null = null;
  private unpainted = false;
  private seeds: number[] = []; // cell, block, cell, block ...
  private sky = new Uint8Array(N);
  private warm = new Uint8Array(N);
  private soul = new Uint8Array(N);
  private block = new Uint8Array(N); // 0 open, 1 wall, 2 water
  private queue = new Int32Array(N);
  private ox = 1e9; private oy = 0; private oz = 0;
  private sig = 0;
  private t = 0;
  /** cost of the last refresh, ms (debug) */
  ms = 0;

  constructor() {
    this.tex = new THREE.Data3DTexture(this.data, NY, NX, NZ);
    this.tex.format = THREE.RGBAFormat;
    this.tex.minFilter = this.tex.magFilter = THREE.LinearFilter;
    this.tex.unpackAlignment = 1;
    ENV.uVolOrg.value.w = 0;
  }

  /** Keep the lights' colours too (desktops; phones do with warm and soul blue). */
  colours(on: boolean): void {
    if (on === !!this.tint) return;
    this.tint?.tex.dispose();
    this.tint = null;
    this.unpainted = false;
    ENV.uVolDim.value.w = 0;
    if (!on) return;
    const data = new Uint8Array(N * 4), tex = new THREE.Data3DTexture(data, NY, NX, NZ);
    tex.format = THREE.RGBAFormat;
    tex.minFilter = tex.magFilter = THREE.LinearFilter;
    this.tint = { tex, data, order: new Int32Array(N) };
    this.sig = 0; // (fill it at the next look)
  }

  /** Sky, block light and soul share (0..1 each) of a cell, or null outside. */
  sample(x: number, y: number, z: number, out: { sky: number; block: number }): boolean {
    const lx = Math.floor(x) - this.ox, ly = Math.floor(y) - this.oy, lz = Math.floor(z) - this.oz;
    if (lx < 0 || ly < 0 || lz < 0 || lx >= NX || ly >= NY || lz >= NZ) return false;
    const i = (lz * SZ + lx * SX + ly) * 4;
    out.sky = this.data[i] / 255; out.block = this.data[i + 1] / 255;
    return true;
  }

  /** Refresh when the camera has moved on or a chunk nearby has changed. */
  update(dt: number, world: World, eye: THREE.Vector3): void {
    // (the colours follow a frame later: neither frame pays for both)
    if (this.unpainted) { this.unpainted = false; this.paint(); this.show(); return; }
    this.t -= dt;
    if (this.t > 0) return;
    this.t = 0.12;
    const ex = Math.floor(eye.x), ey = Math.floor(eye.y), ez = Math.floor(eye.z);
    const moved = Math.abs(ex - this.ox - NX / 2) > 4 || Math.abs(ey - this.oy - NY / 2) > 4 || Math.abs(ez - this.oz - NZ / 2) > 4;
    const nx = moved ? ex - NX / 2 : this.ox, ny = moved ? ey - NY / 2 : this.oy, nz = moved ? ez - NZ / 2 : this.oz;
    let sig = 0;
    for (let cz = nz >> 4; cz <= (nz + NZ - 1) >> 4; cz++) {
      for (let cx = nx >> 4; cx <= (nx + NX - 1) >> 4; cx++) {
        const c = world.getChunk(cx, cz);
        sig = (Math.imul(sig, 31) + (c && c.ready ? c.version : 7)) | 0;
      }
    }
    if (!moved && sig === this.sig) return;
    const t0 = performance.now();
    this.sig = sig; this.ox = nx; this.oy = ny; this.oz = nz;
    this.fill(world);
    this.ms = performance.now() - t0;
    this.t = Math.max(0.12, this.ms * 0.05); // slow machine: at most a twentieth of its time
  }

  private fill(world: World): void {
    const { sky, warm, soul, block, queue, data, ox, oy, oz } = this;
    sky.fill(0); warm.fill(0); soul.fill(0);
    this.seeds.length = 0;
    let ns = 0, nw = 0, nu = 0;
    const seedsW: number[] = [], seedsU: number[] = [];
    for (let cz = oz >> 4; cz <= (oz + NZ - 1) >> 4; cz++) {
      for (let cx = ox >> 4; cx <= (ox + NX - 1) >> 4; cx++) {
        const c = world.getChunk(cx, cz);
        const x0 = Math.max(ox, cx * 16), x1 = Math.min(ox + NX, cx * 16 + 16);
        const z0 = Math.max(oz, cz * 16), z1 = Math.min(oz + NZ, cz * 16 + 16);
        for (let z = z0; z < z1; z++) {
          for (let x = x0; x < x1; x++) {
            const i0 = (z - oz) * SZ + (x - ox) * SX;
            if (!c || !c.ready) { for (let y = 0; y < NY; y++) { block[i0 + y] = 0; sky[i0 + y] = 15; } continue; }
            const col = (x & 15) | ((z & 15) << 4), h = c.heightmap[(z & 15) * 16 + (x & 15)], d = c.data;
            for (let y = 0; y < NY; y++) {
              const wy = y + oy, i = i0 + y;
              const id = wy < 0 ? B.BEDROCK : wy >= CY ? 0 : d[col | (wy << 8)];
              block[i] = OPAQUE_LUT[id] ? 1 : WET_LUT[id] ? 2 : 0;
              if (wy >= h) sky[i] = 15;
              if (id === B.LAVA && (wy + 1 >= CY || !OPAQUE_LUT[d[col | ((wy + 1) << 8)]] && d[col | ((wy + 1) << 8)] !== B.LAVA)) { seedsW.push(i, 14); if (this.tint) this.seeds.push(i, id); }
              if (this.tint && (id === B.TORCH || (id && isGlower(id)))) this.seeds.push(i, id);
              if (id === B.TORCH) seedsW.push(i, 14);
              else if (id && isGlower(id)) (SOUL_LIGHTS.has(id) ? seedsU : seedsW).push(i, emitLevel(id, 3));
            }
          }
        }
      }
    }
    // the open sky spills sideways from cells beside something darker
    for (let i = 0; i < N; i++) {
      if (sky[i] !== 15) continue;
      const y = i % NY, x = ((i / SX) | 0) % NX, z = (i / SZ) | 0;
      if ((y > 0 && sky[i - 1] < 15) || (x > 0 && sky[i - SX] < 15) || (x < NX - 1 && sky[i + SX] < 15) ||
        (z > 0 && sky[i - SZ] < 15) || (z < NZ - 1 && sky[i + SZ] < 15)) queue[ns++] = i;
    }
    this.flood(sky, ns);
    for (let k = 0; k < seedsW.length; k += 2) { const i = seedsW[k]; if (warm[i] < seedsW[k + 1]) { warm[i] = seedsW[k + 1]; queue[nw++] = i; } }
    if (nw) this.flood(warm, nw);
    for (let k = 0; k < seedsU.length; k += 2) { const i = seedsU[k]; if (soul[i] < seedsU[k + 1]) { soul[i] = seedsU[k + 1]; queue[nu++] = i; } }
    if (nu) this.flood(soul, nu);
    for (let i = 0; i < N; i++) {
      let s = sky[i], w = warm[i], u = soul[i];
      if (block[i] === 1) {
        // walls take the light of their brightest open neighbour, so the smooth
        // lookup beside them doesn't go dark
        const y = i % NY, x = ((i / SX) | 0) % NX, z = (i / SZ) | 0;
        for (let k = 0; k < 6; k++) {
          const j = k === 0 ? (y < NY - 1 ? i + 1 : -1) : k === 1 ? (y > 0 ? i - 1 : -1) : k === 2 ? (x < NX - 1 ? i + SX : -1)
            : k === 3 ? (x > 0 ? i - SX : -1) : k === 4 ? (z < NZ - 1 ? i + SZ : -1) : (z > 0 ? i - SZ : -1);
          if (j < 0 || block[j] === 1) continue;
          if (sky[j] > s) s = sky[j];
          if (warm[j] > w) w = warm[j];
          if (soul[j] > u) u = soul[j];
        }
      }
      const o = i * 4;
      data[o] = CURVE[s];
      data[o + 1] = CURVE[w > u ? w : u];
      data[o + 2] = u ? (255 * CURVE[u]) / (CURVE[u] + CURVE[w]) : 0;
      data[o + 3] = block[i] === 1 ? 0 : 255; // where the walls are (Effects.ts fades against them)
    }
    this.unpainted = !!this.tint;
    if (!this.tint) this.show();
  }

  /** Hand the finished volume to the shaders, all of it in one frame. */
  private show(): void {
    this.tex.needsUpdate = true;
    if (ENV.uVol.value !== this.tex) bindShared(ENV.uVol, this.tex);
    // (the texture's fast axis is y, so the shader swizzles; see VOLUME_GLSL)
    ENV.uVolOrg.value.set(this.ox, this.oy, this.oz, 1);
    ENV.uVolDim.value.set(NX, NY, NZ, this.tint ? 1 : 0);
  }

  /** Let each light's colour run out along its flood: a cell takes the mean of
   *  the brighter cells beside it, brightest cells first. */
  private paint(): void {
    const { warm, soul, block } = this, { data, order, tex } = this.tint!;
    for (let i = 0; i < data.length; i += 4) { data[i] = 255; data[i + 1] = 182; data[i + 2] = 107; data[i + 3] = 0; }
    const lit = (i: number): number => (warm[i] > soul[i] ? warm[i] : soul[i]);
    const count = new Int32Array(17);
    for (let i = 0; i < N; i++) count[lit(i)]++;
    if (count[0] < N) {
      const at = new Int32Array(17);
      for (let l = 15, sum = 0; l >= 0; l--) { at[l] = sum; sum += count[l]; }
      for (let i = 0; i < N; i++) order[at[lit(i)]++] = i;
      for (let k = 0; k < this.seeds.length; k += 2) {
        const c = LIGHT_COLOR.get(this.seeds[k + 1]), o = this.seeds[k] * 4;
        if (c) { data[o] = 255 * c[0]; data[o + 1] = 255 * c[1]; data[o + 2] = 255 * c[2]; }
        data[o + 3] = 255;
      }
      const mix = (i: number, over: number): void => {
        const y = i % NY, x = ((i / SX) | 0) % NX, z = (i / SZ) | 0;
        let r = 0, g = 0, b = 0, w = 0;
        for (let k = 0; k < 6; k++) {
          const j = k === 0 ? (y < NY - 1 ? i + 1 : -1) : k === 1 ? (y > 0 ? i - 1 : -1) : k === 2 ? (x < NX - 1 ? i + SX : -1)
            : k === 3 ? (x > 0 ? i - SX : -1) : k === 4 ? (z < NZ - 1 ? i + SZ : -1) : (z > 0 ? i - SZ : -1);
          if (j < 0) continue;
          const l = lit(j);
          if (l <= over || !data[j * 4 + 3]) continue;
          r += data[j * 4] * l; g += data[j * 4 + 1] * l; b += data[j * 4 + 2] * l; w += l;
        }
        if (w) { const o = i * 4; data[o] = r / w; data[o + 1] = g / w; data[o + 2] = b / w; data[o + 3] = 255; }
      };
      const n = N - count[0];
      for (let k = 0; k < n; k++) if (!data[order[k] * 4 + 3]) mix(order[k], lit(order[k]));
      // walls take their open neighbours', for the smooth lookup beside them
      for (let i = 0; i < N; i++) if (block[i] === 1 && !data[i * 4 + 3]) mix(i, 0);
    }
    tex.needsUpdate = true;
    if (ENV.uVolCol.value !== tex) bindShared(ENV.uVolCol, tex);
  }

  private flood(L: Uint8Array, tail: number): void {
    const { queue, block } = this;
    for (let head = 0; head < tail; head++) {
      const i = queue[head], l = L[i] - 1;
      if (l <= 0) continue;
      const y = i % NY, x = ((i / SX) | 0) % NX, z = (i / SZ) | 0;
      for (let k = 0; k < 6; k++) {
        const j = k === 0 ? (y < NY - 1 ? i + 1 : -1) : k === 1 ? (y > 0 ? i - 1 : -1) : k === 2 ? (x < NX - 1 ? i + SX : -1)
          : k === 3 ? (x > 0 ? i - SX : -1) : k === 4 ? (z < NZ - 1 ? i + SZ : -1) : (z > 0 ? i - SZ : -1);
        if (j < 0 || block[j] === 1) continue;
        const v = block[j] === 2 ? l - 1 : l;
        if (v > L[j] && tail < queue.length) { L[j] = v; queue[tail++] = j; }
      }
    }
  }

  dispose(): void { this.tex.dispose(); this.tint?.tex.dispose(); ENV.uVolDim.value.w = 0; ENV.uVolOrg.value.w = 0; }
}

/** same falloff as the mesher's */
const CURVE = new Uint8Array(17);
for (let i = 0; i < 17; i++) { const l = Math.min(1, i / 15); CURVE[i] = Math.round(255 * l / ((1 - l) * 2.2 + 1)); }
