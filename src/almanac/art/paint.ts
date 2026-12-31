// A drawing as a list of strokes, put down dot by dot (nothing is smoothed).
// The drawings themselves are plain data in the files beside this one, so that
// better ones can take their place.

/** r box, l line, e filled oval, o its rim, p filled shape, d scattered dots,
 *  g a fade from one colour to another downwards, m rows of letters */
export type Stroke =
  | readonly ['r', string, number, number, number, number]
  | readonly ['l', string, number, number, number, number]
  | readonly ['e' | 'o', string, number, number, number, number]
  | readonly ['p', string, ...number[]]
  | readonly ['d', string, number, number, number, number, number]
  | readonly ['g', string, string, number, number, number, number]
  | readonly ['m', number, number, ...string[]];
export type Drawing = readonly Stroke[];

/** the letters of an 'm' stroke */
const PAL: Record<string, string> = {
  k: '#1b1512', w: '#f6efdd', s: '#cbbfa6', g: '#6f9e4a', G: '#46702f', b: '#8a5a33', B: '#54351f', r: '#c8463a', R: '#8c2a26', y: '#f2c14e', Y: '#c58a2c',
  o: '#e8843a', c: '#8fc7e2', C: '#4a86ae', p: '#a483c9', P: '#5f4688', t: '#46a39a', T: '#2a6f6c', n: '#e3b489', N: '#b98054', u: '#3d5a94', U: '#26365e', l: '#8d8a86', L: '#5b5957',
};
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

const blend = (a: string, b: string, k: number): string => {
  const x = parseInt(a.slice(1), 16), y = parseInt(b.slice(1), 16), at = (s: number): number => Math.round(((x >> s) & 255) + (((y >> s) & 255) - ((x >> s) & 255)) * k);
  return `rgb(${at(16)},${at(8)},${at(0)})`;
};

export function paint(d: Drawing, w: number, h: number, cv = document.createElement('canvas')): HTMLCanvasElement {
  cv.width = w; cv.height = h;
  const c = cv.getContext('2d')!;
  let seed = 7;
  const rnd = (): number => { seed = (Math.imul(seed, 48271) >>> 0) % 2147483647; return seed / 2147483647; };
  for (const s of d) {
    if (s[0] === 'm') {
      (s.slice(3) as string[]).forEach((row, j) => { for (let i = 0; i < row.length; i++) { const k = PAL[row[i]]; if (k) { c.fillStyle = k; c.fillRect(s[1] + i, s[2] + j, 1, 1); } } });
      continue;
    }
    c.fillStyle = s[1];
    if (s[0] === 'r') c.fillRect(s[2], s[3], s[4], s[5]);
    else if (s[0] === 'g') {
      // a few steps between the two, each worn into the next
      const [, a, b, x, y, gw, gh] = s, n = Math.min(7, Math.max(2, Math.ceil(gh / 4)));
      for (let j = 0; j < gh; j++) {
        const k = j / Math.max(1, gh - 1) * (n - 1), i0 = Math.min(n - 2, Math.floor(k)), f = (k - i0) * 16;
        c.fillStyle = blend(a, b, i0 / (n - 1)); c.fillRect(x, y + j, gw, 1);
        c.fillStyle = blend(a, b, (i0 + 1) / (n - 1));
        for (let i = 0; i < gw; i++) if (BAYER[((y + j) & 3) * 4 + ((x + i) & 3)] < f) c.fillRect(x + i, y + j, 1, 1);
      }
    } else if (s[0] === 'l') {
      let [, , x, y, x1, y1] = s;
      const dx = Math.abs(x1 - x), dy = -Math.abs(y1 - y), sx = x < x1 ? 1 : -1, sy = y < y1 ? 1 : -1;
      for (let e = dx + dy, i = 0; i < 2000; i++) { c.fillRect(x, y, 1, 1); if (x === x1 && y === y1) break; const q = 2 * e; if (q >= dy) { e += dy; x += sx; } if (q <= dx) { e += dx; y += sy; } }
    } else if (s[0] === 'e' || s[0] === 'o') {
      const [, , cx, cy, rx, ry] = s, inside = (x: number, y: number): boolean => ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1;
      for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++)
        if (inside(x, y) && (s[0] === 'e' || !inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1))) c.fillRect(x, y, 1, 1);
    } else if (s[0] === 'd') {
      const [, , x, y, dw, dh, n] = s;
      for (let i = 0; i < n; i++) c.fillRect(x + Math.floor(rnd() * dw), y + Math.floor(rnd() * dh), 1, 1);
    } else { // a filled shape: every row between its crossings
      const q = s.slice(2) as number[], n = q.length / 2;
      let top = 1e9, low = -1e9;
      for (let i = 0; i < n; i++) { top = Math.min(top, q[i * 2 + 1]); low = Math.max(low, q[i * 2 + 1]); }
      for (let y = Math.floor(top); y < low; y++) {
        const at: number[] = [], m = y + 0.5;
        for (let i = 0, j = n - 1; i < n; j = i++) { const ya = q[i * 2 + 1], yb = q[j * 2 + 1]; if (ya > m !== yb > m) at.push(q[i * 2] + (m - ya) / (yb - ya) * (q[j * 2] - q[i * 2])); }
        at.sort((a, b) => a - b);
        for (let i = 0; i + 1 < at.length; i += 2) { const a = Math.round(at[i]), b = Math.round(at[i + 1]); if (b > a) c.fillRect(a, y, b - a, 1); }
      }
    }
  }
  return cv;
}
