// Behind the title: the last light over the hills, laid down in a few flat
// tones with the dither showing, and a city hanging upside down out of the
// clouds a long way off, some of its windows still lit. Drawn small and scaled
// up in whole pixels; the hills slide a little as the pointer moves.

import type { Atlas } from '../engine/Textures';

const Z = 3; // screen pixels to one drawn pixel
type C = [number, number, number];
const hex = (s: string): C => { const n = parseInt(s.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const SKY = ['#161a24', '#1d232f', '#262c38', '#343440', '#4b3d42', '#6b4840', '#8f573c', '#b16c3c', '#c98847'].map(hex);
const hash = (x: number, y: number): number => { let h = Math.imul(x + 31, 374761393) ^ Math.imul(y + 7, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const wave = (x: number, w: number, base: number, a: [number, number, number][]): number => a.reduce((h, [k, f, p]) => h + k * Math.sin(x / w * Math.PI * 2 * f + p), base);

// one sky for the title and for the loading screen that follows it: the same
// clock and the same lean, so that one can be laid over the other unseen
let epoch = 0;
const look = { x: 0, y: 0, tx: 0, ty: 0 };

export class TitleBackdrop {
  readonly canvas: HTMLCanvasElement;
  /** 0: the title's view. 1: looking up, the hills gone down and the sky left free. */
  lift = 0;
  private raf = 0;
  private reduced = false;
  private size = '';
  private layers: { c: HTMLCanvasElement; k: number; y: number }[] = [];
  private onPointer = (e: PointerEvent): void => {
    look.tx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
    look.ty = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
  };

  constructor(_atlas: Atlas) {
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'menu-backdrop pix';
    this.canvas.setAttribute('aria-hidden', 'true');
    try { this.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { /* old browser */ }
  }

  private sheet(w: number, h: number, draw: (put: (x: number, y: number, c: C, a?: number) => void, g: CanvasRenderingContext2D) => void): HTMLCanvasElement {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d')!, im = g.createImageData(w, h), d = im.data;
    draw((x, y, k, a = 255) => { x |= 0; y |= 0; if (x < 0 || y < 0 || x >= w || y >= h) return; const i = (y * w + x) * 4; d[i] = k[0]; d[i + 1] = k[1]; d[i + 2] = k[2]; d[i + 3] = a; }, g);
    g.putImageData(im, 0, 0);
    return c;
  }

  private build(W: number, H: number): void {
    const M = 24, w = W + M * 2, hor = Math.round(H * 0.66), L: { c: HTMLCanvasElement; k: number; y: number }[] = [];
    const add = (k: number, draw: Parameters<TitleBackdrop['sheet']>[2]): void => { L.push({ c: this.sheet(w, H + 12, draw), k, y: 0 }); };
    // the sky, darkest overhead, embers along the hills
    add(0.05, (put) => {
      for (let y = 0; y < H + 12; y++) for (let x = 0; x < w; x++) {
        const v = Math.min(SKY.length - 1.01, Math.max(0, (y / hor) ** 1.5 * (SKY.length - 1) - Math.abs(x / w - 0.36) * 1.6)), i = Math.floor(v);
        put(x, y, SKY[i + (v - i > (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16 ? 1 : 0)]);
      }
      for (let i = 0; i < w / 5; i++) { const x = hash(i, 1) * w, y = hash(i, 2) ** 1.6 * hor * 0.55; put(x, y, hex(hash(i, 3) > 0.7 ? '#c9b98f' : '#6d6a70')); }
      for (let b = 0; b < 5; b++) { const y0 = hor * (0.42 + b * 0.1), x0 = hash(b, 8) * w, n = 40 + hash(b, 9) * 90; for (let x = 0; x < n; x++) { const t = 1 + Math.round(Math.sin(x / n * Math.PI) * 1.6); for (let q = 0; q < t; q++) if (hash(x >> 1, b + q) > 0.12) put((x0 + x) % w, y0 + q, hex(b > 2 ? '#d99a55' : '#5b454a')); } }
    });
    // the city that hangs the wrong way up
    add(0.16, (put) => {
      const cx = w * 0.66, span = Math.min(w * 0.5, 190), far = hex('#20232e'), edge = hex('#3b3640'), lamp = hex('#d99548');
      for (let x = 0; x < span; x++) { const t = x / span, y = 3 + Math.sin(t * Math.PI) * H * 0.075 + (hash(x >> 3, 4) - 0.5) * 3; for (let q = 0; q < y; q++) put(cx - span / 2 + x, q, far); }
      for (let i = 0, x = 4; x < span - 6; i++) {
        const t = x / span, bw = 5 + Math.floor(hash(i, 11) * 9), hh = (0.09 + hash(i, 12) * 0.13 + (hash(i, 13) > 0.8 ? 0.09 : 0)) * H * Math.sin(Math.max(0.08, t) * Math.PI) ** 0.5, y0 = Math.sin(t * Math.PI) * H * 0.06;
        for (let q = 0; q < hh; q++) for (let k = 0; k < bw; k++) { const taper = q > hh - 5 && hash(i, 14) > 0.5 ? q - hh + 5 : 0; if (k < taper || k >= bw - taper) continue; put(cx - span / 2 + x + k, y0 + q, k === 0 && q % 1 === 0 ? edge : far); if (q > 3 && q < hh - 3 && q % 4 === 1 && k > 0 && k < bw - 1 && k % 2 === 1 && hash(i * 31 + k, Math.floor(q)) > 0.8) put(cx - span / 2 + x + k, y0 + q, lamp); }
        if (hash(i, 15) > 0.55) for (let q = 0; q < 6; q++) put(cx - span / 2 + x + (bw >> 1), y0 + hh + q, far);
        x += bw + Math.floor(hash(i, 16) * 3);
      }
    });
    const ridge = (k: number, base: number, amp: [number, number, number][], fill: string, rim: string, trees: number): void => add(k, (put) => {
      const f = hex(fill), r = hex(rim);
      for (let x = 0; x < w; x++) {
        const y0 = Math.round(wave(x, w, base * H, amp.map(([a, b, c]) => [a * H, b, c] as [number, number, number])) / 2) * 2;
        for (let y = y0; y < H + 12; y++) put(x, y, y === y0 && hash(x >> 1, 3) > 0.25 ? r : f);
        if (trees && hash(x, trees) > 0.9) { const h = 4 + hash(x, trees + 1) * H * 0.035; for (let q = 0; q < h; q++) { const t = Math.floor((1 - q / h) * 0 + q / h * 2.6 * (hash(x + q, 5) + 0.4)); for (let e = -t; e <= t; e++) put(x + e, y0 - h + q, f); } }
      }
    });
    ridge(0.3, 0.6, [[0.05, 2, 1.1], [0.025, 5, 0.2], [0.012, 11, 2.4]], '#4a3a3c', '#8a5940', 0);
    ridge(0.5, 0.69, [[0.04, 1, 2.6], [0.022, 4, 1.2], [0.008, 13, 0.4]], '#2f2829', '#6b4632', 21);
    // the near hill, a small fire, somebody's pack
    add(1, (put) => {
      const f = hex('#15120f'), r = hex('#3a2a1d'), top = (x: number): number => Math.round(wave(x, w, H * 0.86, [[H * 0.05, 1, 0.4], [H * 0.014, 5, 1.9]]));
      for (let x = 0; x < w; x++) { const y0 = top(x); for (let y = y0; y < H + 12; y++) put(x, y, y === y0 && hash(x >> 1, 9) > 0.4 ? r : f); const b = hash(x, 77) > 0.45 ? 1 + hash(x, 78) * 5 : 0; for (let q = 0; q < b; q++) put(x + Math.round(q * (hash(x, 79) - 0.5) * 0.9), y0 - q, f); }
      const fx = Math.round(w * 0.47), fy = top(fx);
      for (let y = -16; y < 8; y++) for (let x = -26; x <= 26; x++) { const d = Math.hypot(x, y * 1.6); if (d < 24 && fy + y >= top(fx + x) && (BAYER[((y & 3) * 4 + (x & 3))] + 1) / 17 > d / 24) put(fx + x, fy + y, hex(d < 9 ? '#8a4a22' : '#45291a')); }
      for (const [x, y, c] of [[-3, 0, '#2a1a10'], [-2, 0, '#4b2d18'], [-1, 0, '#e08a3a'], [0, 0, '#f2c46c'], [1, 0, '#e08a3a'], [2, 0, '#4b2d18'], [3, 0, '#2a1a10'], [-1, -1, '#d9742e'], [0, -1, '#f6dc9a'], [1, -1, '#e08a3a'], [0, -2, '#e59a42'], [1, -2, '#c25a24'], [0, -3, '#c25a24']] as [number, number, string][]) put(fx + x, fy + y, hex(c));
      for (let y = 0; y < 9; y++) for (let x = 0; x < 9; x++) { if ((y < 2 && (x < 2 || x > 6)) || (y === 8 && (x === 0 || x === 8))) continue; put(fx + 13 + x, top(fx + 16) - 8 + y, hex(x < 2 ? '#7a4a2a' : y === 3 ? '#2a2018' : '#3a2f22')); } // the pack
    });
    this.layers = L;
  }

  mount(parent: HTMLElement): void {
    parent.prepend(this.canvas);
    epoch ||= performance.now();
    window.addEventListener('pointermove', this.onPointer);
    cancelAnimationFrame(this.raf);
    const frame = (now: number): void => {
      this.draw(now);
      if (!this.reduced) this.raf = requestAnimationFrame(frame);
    };
    this.raf = requestAnimationFrame(frame);
  }

  unmount(): void {
    window.removeEventListener('pointermove', this.onPointer);
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.canvas.remove();
  }

  draw(now: number): void {
    epoch ||= now;
    const t = this.reduced ? 0 : (now - epoch) / 1000;
    const cv = this.canvas, W = Math.max(1, Math.ceil(cv.clientWidth / Z)), H = Math.max(1, Math.ceil(cv.clientHeight / Z));
    if (this.size !== `${W}x${H}`) { this.size = `${W}x${H}`; cv.width = W; cv.height = H; this.build(W, H); }
    const g = cv.getContext('2d')!, l = look, down = (k: number): number => (k < 0.2 ? 0 : Math.round(this.lift * k * H * 0.42));
    l.x += (l.tx - l.x) * 0.05; l.y += (l.ty - l.y) * 0.05;
    for (const s of this.layers) g.drawImage(s.c, Math.round(-24 - l.x * s.k * 14 + Math.sin(t * 0.06) * s.k * 6), Math.round(-4 - l.y * s.k * 5) + down(s.k));
    // sparks from the fire
    for (let i = 0; i < 9; i++) { const a = (t * (0.09 + hash(i, 1) * 0.06) + hash(i, 2)) % 1, x = W * 0.45 + Math.sin(a * 7 + i) * 9 * a + a * 16, y = H * 0.86 + down(1) - a * H * (0.4 + Math.min(1, this.lift) * 0.45); g.globalAlpha = (1 - a) * 0.9; g.fillStyle = i % 3 ? '#d9853f' : '#f2c46c'; g.fillRect(Math.round(x), Math.round(y), 1, 1); }
    g.globalAlpha = 1;
  }
}
