// The far land. Beyond the last chunk the real hills of the world stand on the
// horizon as flat tones, one behind the other, the way the title paints them:
// heights read from the generator in every direction at three ranges, kept as a
// strip the sky's shader compares each of its cells with. The land near the eye
// fades into the nearest tone, so nothing ends in mid-air.

import * as THREE from 'three';

export const HILL_N = 512; // directions
const RANGES = [[1, 1.3, 1.75, 2.3], [3, 3.9, 5], [6.6, 8.8, 11.5]]; // x view distance
const SEA = 62;
/** how fast a hill may drop from one direction to the next */
const FALL = 0.02;
const PER = RANGES.reduce((n, r) => n + r.length, 0);

interface Land { heightAt(x: number, z: number): number }

/** height of a place above the horizon as the sky's rows count it */
const row = (rise: number, run: number): number => Math.asinh(rise / run);
const grain = (i: number, k: number): number => { let h = Math.imul(i + 11, 374761393) ^ Math.imul(k + 5, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

export class Hills {
  /** r, g, b: the top of each range, near to far (far below the horizon: none) */
  readonly tex: THREE.DataTexture;
  private data = new Uint16Array(HILL_N * 4);
  private heights = new Float32Array(HILL_N * PER).fill(SEA);
  private shown = new Float32Array(HILL_N * 4).fill(-9);
  /** where the water in front of each range ends; w: the sea's own horizon */
  readonly shore = new THREE.Vector4(-9, -9, -9, -9);
  private tops = new Float32Array(HILL_N * 3);
  private at = new THREE.Vector3(NaN, 0, 0);
  private from = new THREE.Vector3();
  private next = HILL_N;
  private first = true;
  private calm = 0;
  private land: Land | null = null;
  private view = 0;
  on = false;
  /** set when everything was looked at afresh (the sky clears it) */
  jumped = false;

  constructor() {
    this.tex = new THREE.DataTexture(this.data, HILL_N, 1, THREE.RGBAFormat, THREE.HalfFloatType);
    this.tex.wrapS = THREE.RepeatWrapping;
    this.tex.magFilter = this.tex.minFilter = THREE.NearestFilter;
  }

  /** A few directions a frame: `budget` of them at most, all of them the first time. */
  update(land: Land | null, eye: THREE.Vector3, view: number, dt: number, budget = 10): void {
    this.on = land !== null;
    if (!land) return;
    // (somewhere else altogether: look at everything at once)
    if (land !== this.land || view !== this.view || Math.hypot(eye.x - this.at.x, eye.z - this.at.z) > 64) { this.land = land; this.first = true; }
    if (this.first || this.next >= HILL_N && Math.hypot(eye.x - this.at.x, eye.z - this.at.z) > 10) {
      this.at.copy(eye); this.view = view; this.next = 0;
    }
    if (this.next < HILL_N) {
      const end = this.first ? HILL_N : Math.min(HILL_N, this.next + budget);
      for (; this.next < end; this.next++) this.look(land, this.next);
    }
    const k = this.first ? 1 : Math.min(1, dt * 2.5);
    // (standing still, once everything has settled, there is nothing to do)
    if (this.first || this.next < HILL_N || Math.abs(eye.y - this.from.y) > 0.04) this.calm = 0;
    else if ((this.calm += dt) > 2.5) return;
    if (this.first) this.jumped = true;
    this.first = false;
    this.from.copy(eye);
    this.lay(k);
  }

  private look(land: Land, i: number): void {
    const a = (i + 0.5) / HILL_N * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    let o = i * PER;
    for (const range of RANGES) for (const q of range) {
      const r = q * this.view;
      this.heights[o++] = land.heightAt(Math.round(this.at.x + c * r), Math.round(this.at.z + s * r));
    }
  }

  private lay(k: number): void {
    const d = this.data, v = this.shown, h = this.heights, eye = this.from, half = THREE.DataUtils.toHalfFloat;
    const edge = (q: number): number => row(SEA - eye.y, q * this.view);
    this.shore.set(edge(RANGES[0][0]), edge(RANGES[1][0]), edge(RANGES[2][0]), edge(24));
    const t = this.tops;
    for (let i = 0; i < HILL_N; i++) {
      let o = i * PER;
      for (let l = 0; l < 3; l++) {
        let top = -9;
        for (const q of RANGES[l]) {
          const y = h[o++];
          if (y <= SEA) continue;
          // (some trees along the tops, in clumps)
          const wood = y > 118 || grain(i >> 3, l) < 0.35 ? 0 : 2 + grain(i, l + 7) * 5;
          top = Math.max(top, row(y + wood - eye.y, q * this.view));
        }
        t[i * 3 + l] = top;
      }
    }
    // no hill ends in a wall: each slopes down to the water on either side
    for (let n = 1, i = 1; n < HILL_N * 2; n++, i = n % HILL_N) for (let l = 0; l < 3; l++) { const q = t[((i + HILL_N - 1) % HILL_N) * 3 + l] - FALL; if (q > t[i * 3 + l]) t[i * 3 + l] = q; }
    for (let n = HILL_N * 2; n > 0; n--) { const i = n % HILL_N; for (let l = 0; l < 3; l++) { const q = t[((i + 1) % HILL_N) * 3 + l] - FALL; if (q > t[i * 3 + l]) t[i * 3 + l] = q; } }
    for (let i = 0; i < HILL_N; i++) for (let l = 0; l < 3; l++) {
      const at = i * 4 + l, top = t[i * 3 + l];
      v[at] = top < -1 || v[at] < -1 ? top : v[at] + (top - v[at]) * k;
      d[at] = half(v[at]);
    }
    this.tex.needsUpdate = true;
  }

  dispose(): void { this.tex.dispose(); }
}
