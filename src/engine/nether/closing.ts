// How a hearth takes you in: cracked earth grows over the view from its edges, plate by
// plate, the fire running in the seams just as it does on the hearth itself. It closes, the
// land behind it is exchanged, and the very same earth comes apart again on the other side:
// there is no cut in between. Drawn small, in square pixels like everything here.

const HIGH = 96, MOST = 224, PLATE = 15;
const EARTH = [[52, 32, 22], [64, 41, 28], [77, 52, 36], [43, 27, 22], [60, 39, 26]];
/** dull red to pale gold; and for the way home, daylight */
const EMBER = [[15, 5, 4], [158, 28, 6], [255, 84, 13], [255, 173, 61]], DAY = [[20, 12, 8], [107, 74, 33], [245, 214, 133], [255, 247, 209]];
const noise = (x: number, y: number, s: number): number => { const v = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return v - Math.floor(v); };

export class Closing {
  private ctx: CanvasRenderingContext2D;
  private img: ImageData | null = null;
  private w = 0;
  /** of every pixel: when its plate comes, how far it is from the plate's edge (1 in its middle), its colour, its place in the slow drift of the heat */
  private when = new Float32Array(0); private edge = new Float32Array(0); private tone = new Uint8Array(0); private heat = new Float32Array(0);
  private t = 0; private drawnAt = -1; private shown = false; private last = 0;
  private cleared = false;

  constructor(readonly el: HTMLCanvasElement) {
    el.style.imageRendering = 'pixelated';
    this.ctx = el.getContext('2d')!;
  }

  /** The plates, for a view of this shape: begun here, and worked out row by row. */
  private lay(w: number): void {
    this.w = this.el.width = w; this.el.height = HIGH;
    this.img = this.ctx.createImageData(w, HIGH);
    const n = w * HIGH, gx = this.gx = Math.ceil(w / PLATE) + 2, seeds = this.seeds; seeds.length = 0;
    this.when = new Float32Array(n); this.edge = new Float32Array(n); this.tone = new Uint8Array(n); this.heat = new Float32Array(n);
    for (let j = -1; j < HIGH / PLATE + 1; j++) for (let i = -1; i < gx - 1; i++) seeds.push((i + noise(i, j, 1)) * PLATE, (j + noise(i, j, 2)) * PLATE);
    this.row = 0;
  }
  private seeds: number[] = []; private gx = 0; private row = HIGH;
  private rows(many: number): void {
    const { w, gx, seeds } = this, far = Math.hypot(w / 2, HIGH / 2), end = Math.min(HIGH, this.row + many);
    for (let y = this.row; y < end; y++) for (let x = 0; x < w; x++) {
      // (broken edges: nothing here was cut with a ruler)
      const X = x + 0.5 + (noise(x >> 1, y >> 1, 11) - 0.5) * 1.7 + Math.sin(y * 0.31) * 1.3, Y = y + 0.5 + (noise(x >> 1, y >> 1, 12) - 0.5) * 1.7 + Math.sin(x * 0.27) * 1.3;
      const row = Math.floor(y / PLATE) + 1, col = Math.floor(x / PLATE) + 1;
      let a = 1e9, b = 1e9, m = 0;
      for (let j = Math.max(0, row - 2); j <= row + 2; j++) for (let i = Math.max(0, col - 2); i <= Math.min(gx - 1, col + 2); i++) {
        const k = (j * gx + i) * 2;
        if (k + 1 >= seeds.length) continue;
        const d = Math.hypot(seeds[k] - X, seeds[k + 1] - Y);
        if (d < a) { b = a; a = d; m = k; } else if (d < b) b = d;
      }
      const i = x + y * w, q = noise(m, 7, 3);
      this.edge[i] = b - a;
      this.when[i] = 0.86 * (1 - Math.hypot(seeds[m] - w / 2, seeds[m + 1] - HIGH / 2) / far) + 0.14 * q;
      // thin cold cracks over every plate, and a grain to it
      const u = X / 6, v = Y / 6, U = Math.floor(u), V = Math.floor(v);
      let c = 9, e = 9;
      for (let j = -1; j < 2; j++) for (let o = -1; o < 2; o++) { const d = Math.hypot(U + o + noise(U + o, V + j, 6) - u, V + j + noise(U + o, V + j, 7) - v); if (d < c) { e = c; c = d; } else if (d < e) e = d; }
      const hair = e - c < 0.15 && noise(U, V, 8) < 0.5;
      this.tone[i] = Math.floor(EARTH.length * noise(m, 3, 4)) * 8 + (hair ? 0 : 2 + Math.floor(noise(x, y, 5) * 6));
      this.heat[i] = Math.sin(x * 0.09 + Math.sin(y * 0.07) * 2) + Math.sin(y * 0.11 - x * 0.04);
    }
    this.row = end;
  }
  private fit(): void {
    const e = this.el.parentElement ?? this.el, w = Math.min(MOST, Math.max(48, Math.round(HIGH * (e.clientWidth || 16) / (e.clientHeight || 9))));
    if (w !== this.w) this.lay(w);
  }
  /** You are near a hearth: a little of it each frame, so that nothing catches when you step in. */
  ready(): void { if (!this.img) this.fit(); if (this.row < HIGH) this.rows(4); }

  /** `amount` 0..1: how much of the view is closed. `up`: on the way home, with day in the seams. */
  draw(dt: number, amount: number, up: boolean): void {
    this.t += dt;
    const on = amount > 0.001;
    if (on !== this.shown) { this.shown = on; this.el.style.display = on ? 'block' : 'none'; this.el.style.opacity = '1'; if (on) this.cleared = true; }
    if (!on) { this.last = 0; return; }
    if (!this.img || this.cleared) {
      this.fit();
      if (this.row < HIGH) this.rows(HIGH);
      this.cleared = false; this.drawnAt = -1;
    }
    const full = amount >= 0.999;
    if (this.t - this.drawnAt < 1 / 32 && !(full && this.last < 0.999)) return;
    this.drawnAt = this.t; this.last = amount;
    const d = this.img!.data, p = amount * 1.28, glow = up ? DAY : EMBER, t = this.t;
    for (let i = 0, o = 0, n = this.w * HIGH; i < n; i++, o += 4) {
      const k = (p - this.when[i]) * 7, e = this.edge[i];
      // (a plate grows from its middle until it meets the others)
      if (k <= 0 || (k < 1 && e < (1 - k) * 13)) { d[o + 3] = 0; continue; }
      d[o + 3] = 255;
      if (e < 1.35) {
        // hottest where it has only just closed; further back it sinks to a slow breath
        const s = Math.max(0, 1.15 - (p - this.when[i]) * 2.4) + 0.24 + 0.2 * Math.sin(this.heat[i] * 1.6 + t * 1.6), c = glow[s < 0.22 ? 0 : s < 0.5 ? 1 : s < 0.8 ? 2 : 3];
        d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2];
      } else {
        const c = EARTH[this.tone[i] >> 3], g = this.tone[i] & 7, m = (e < 2.7 ? 0.7 : 1) * (g ? 0.78 + g * 0.05 : 0.5);
        d[o] = c[0] * m; d[o + 1] = c[1] * m; d[o + 2] = c[2] * m;
      }
    }
    this.ctx.putImageData(this.img!, 0, 0);
  }
}
