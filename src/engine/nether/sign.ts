// How the name is written: 息壤 in the strokes of the bronze inscriptions of Shang and Zhou,
// cut and cast, swelling and thinning, never quite even. The first sign is a nose with its
// breath, over a heart; the second a mound of earth, and beside it the one that turns the
// soil, laid out the way it is written today so that it can nearly be read. In English the
// same hand writes HEARTH. Drawn here stroke by stroke, no font. No imports: the workers read this.

/** A line through these points (x, y, x, y ...), and how wide it is at even steps along it. */
type Stroke = [number[], number[]];
export interface Sign { w: number; h: number; lines: Stroke[] }

export const XI: Sign = { w: 44, h: 50, lines: [
    [[7, 3, 5.4, 12, 6, 22, 8, 30], [1.2, 3, 3.4, 3]],
    [[37, 1.5, 38.6, 11, 38.2, 22, 36, 30], [1.2, 3, 3.6, 3]],
    [[22, 0, 22.3, 6], [1, 3.2]],
    [[22.3, 6, 16, 9.6, 7, 12.6], [3.2, 2.8, 2.6]],
    [[22.3, 6, 28, 9.4, 38, 12], [3.2, 2.8, 2.6]],
    [[6.6, 18, 22, 17.2, 38, 18], [2.4, 2.9, 2.3]],
    [[7, 24, 22, 23.2, 37, 23.6], [2.3, 3, 2.5]],
    [[8, 30, 22, 29.6, 36, 30], [2.8, 3.2, 3]],
    [[8.5, 33.5, 3, 38, 5.5, 43.5, 15, 45], [1.2, 3.4, 3.2, 2]],
    [[35.5, 33, 41.5, 37.5, 39.5, 43, 29.6, 45], [1.2, 3.6, 3.2, 2]],
    [[14.6, 35.5, 14.4, 43, 17.6, 48.6, 22.4, 49.4, 27.6, 48, 30, 42, 29.6, 35], [1.6, 3, 3.2, 3.4, 3.2, 3, 1.5]],
    [[22.2, 35, 22.6, 39, 22, 44], [1.4, 4.2, 1]],
] };
export const RANG: Sign = { w: 60, h: 50, lines: [
    [[8.5, 9, 8.2, 16, 8.6, 24, 8.2, 32, 8.6, 42], [1.2, 2.8, 4.2, 6.4, 3.4]],
    [[1.6, 20.6, 8.4, 20, 15, 18.8], [1.6, 3.2, 1.5]],
    [[0, 43.4, 8, 42.4, 16.6, 43.4], [2, 3.8, 2.2]],
    [[39.4, 0, 39.2, 2.6, 39.6, 5.4], [1, 3.6, 3]],
    [[39.6, 5, 31, 7.6, 19.6, 10.8], [3.4, 2.9, 1.4]],
    [[39.6, 5, 49, 7.2, 59.6, 10], [3.4, 2.9, 1.4]],
    [[24.4, 10.6, 25.4, 16, 28.6, 20, 33, 20, 35.4, 15.6, 36.4, 10.4], [1.1, 2.5, 2.6, 2.6, 2.3, 1.1]],
    [[25, 13.8, 30.4, 13.4, 35.8, 13.8], [2, 2.4, 2]],
    [[43.2, 10.2, 44, 15.6, 46.6, 19.8, 51.4, 20, 54.2, 16, 55.2, 10.6], [1.1, 2.3, 2.6, 2.6, 2.5, 1.1]],
    [[43.8, 13.6, 49, 13.2, 54.6, 13.8], [2, 2.4, 2]],
    [[33.4, 22.6, 34.4, 28, 34.2, 33.6], [1.3, 2.9, 2.6]],
    [[46.2, 22.2, 45.2, 28, 45.4, 33.6], [1.3, 2.9, 2.6]],
    [[24.8, 25.6, 39.8, 24.2, 54.8, 25.2], [1.4, 2.9, 1.4]],
    [[26.4, 30, 39.8, 28.9, 53, 29.6], [1.4, 2.7, 1.4]],
    [[19, 35.6, 29, 33.8, 40, 33.2, 51, 33.8, 60, 35], [1.4, 3, 3.4, 3, 1.4]],
    [[38, 34, 32, 40, 25, 43.6, 18.4, 44.6], [3.2, 3, 2.4, 1]],
    [[31.8, 39, 30.8, 44, 32.4, 48.4, 38.6, 45], [2.4, 3.5, 3.2, 1]],
    [[40, 34, 43.4, 40.4, 50, 46, 60, 48.6], [2.8, 3.3, 3.4, 1]],
    [[56.4, 36.6, 53, 40, 47, 42.2], [1, 2.7, 2.4]],
] };

/** HEARTH, each letter 30 wide and 50 high. */
export const LETTERS: Record<string, Sign> = {
  H: { w: 30, h: 50, lines: [[[4, 2, 5, 18, 4, 34, 6, 48], [1.4, 4.6, 5.4, 2]], [[26, 3, 25, 20, 26, 34, 24, 49], [1.6, 4.8, 5.2, 1.6]], [[4, 26, 15, 24, 26, 25], [3, 4.4, 3]]] },
  E: { w: 27, h: 50, lines: [[[5, 2, 6, 18, 5, 34, 6, 48], [1.6, 4.8, 5.4, 3]], [[5, 5, 14, 3.6, 25, 5], [3, 4, 1.4]], [[5, 25, 13, 23.6, 21, 25], [3, 4, 1.4]], [[6, 46, 15, 45, 26, 47], [3.4, 4.6, 1.6]]] },
  A: { w: 32, h: 50, lines: [[[16, 1, 12, 18, 7, 34, 2, 49], [1.6, 4.4, 5, 1.6]], [[16, 1, 20, 18, 25, 34, 30, 49], [1.6, 4.8, 5.4, 1.8]], [[8, 32, 16, 30, 24, 32], [2.6, 4.2, 2.6]]] },
  R: { w: 30, h: 50, lines: [[[5, 2, 6, 18, 5, 34, 6, 49], [1.6, 4.8, 5.4, 1.8]], [[5, 5, 16, 3, 25, 9, 24, 18, 15, 25, 6, 26], [2.6, 4, 4.8, 4.4, 3.8, 2.4]], [[14, 26, 20, 36, 29, 48], [3, 5, 1.6]]] },
  T: { w: 30, h: 50, lines: [[[1, 7, 15, 4, 29, 6], [1.6, 4.6, 1.6]], [[15, 4, 14, 20, 16, 34, 15, 49], [3.4, 4.8, 5.4, 1.6]]] },
};

/** How deep inside a stroke each point of a grid lies, `sub` to a unit (under 0: outside). */
export function field(s: Sign, sub: number, pad = 0): { w: number; h: number; d: Float32Array } {
  const w = Math.round((s.w + pad * 2) * sub), h = Math.round((s.h + pad * 2) * sub), d = new Float32Array(w * h).fill(-9);
  for (const [p, wide] of s.lines) {
    const n = p.length / 2, at = (i: number, k: number): number => i < 0 ? 2 * p[k] - p[2 + k] : i >= n ? 2 * p[(n - 1) * 2 + k] - p[(n - 2) * 2 + k] : p[i * 2 + k], q: number[] = [], far: number[] = [0];
    for (let i = 0; i < n - 1; i++) for (let j = i ? 1 : 0; j <= 14; j++) {
      const t = j / 14, c = (k: number): number => { const a = at(i - 1, k), b = at(i, k), e = at(i + 1, k), f = at(i + 2, k); return 0.5 * (2 * b + (e - a) * t + (2 * a - 5 * b + 4 * e - f) * t * t + (3 * b - a - 3 * e + f) * t * t * t); };
      q.push(c(0), c(1));
      if (q.length > 2) far.push(far[far.length - 1] + Math.hypot(q[q.length - 2] - q[q.length - 4], q[q.length - 1] - q[q.length - 3]));
    }
    for (let i = 0; i < far.length; i++) {
      const e = far[i] / far[far.length - 1] * (wide.length - 1), j = Math.min(wide.length - 2, Math.floor(e)), r = (wide[j] + (wide[j + 1] - wide[j]) * (e - j)) / 2, x = q[i * 2] + pad, y = q[i * 2 + 1] + pad, R = r + 1;
      for (let v = Math.max(0, Math.floor((y - R) * sub)); v < Math.min(h, (y + R) * sub); v++) for (let u = Math.max(0, Math.floor((x - R) * sub)); u < Math.min(w, (x + R) * sub); u++) {
        const k = r - Math.hypot((u + 0.5) / sub - x, (v + 0.5) / sub - y);
        if (k > d[u + v * w]) d[u + v * w] = k;
      }
    }
  }
  return { w, h, d };
}
/** The same in whole blocks: 0 stone, 1 the edge of a stroke, 2 the deep of it. */
export function cells(s: Sign): Uint8Array {
  const S = 4, f = field(s, S), o = new Uint8Array(s.w * s.h);
  for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) {
    let n = 0, m = 0;
    for (let b = 0; b < S; b++) for (let a = 0; a < S; a++) { const k = f.d[x * S + a + (y * S + b) * f.w]; if (k > 0) n++; m += k; }
    if (n > S * S * 0.45) o[x + y * s.w] = m / (S * S) > 0.55 ? 2 : 1;
  }
  return o;
}
