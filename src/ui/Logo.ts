// The title: the game's name nailed together from odd boards, as a traveller
// would put up a sign. Every letter is a handful of planks; ends stick out, no
// two sit quite level, and where they cross there is a nail. Works for any name
// made of A to Z. Painted at 1 art pixel = 1 canvas pixel and scaled up in CSS.

/** strokes as x0 y0 x1 y1 on a 14 x 22 field, the later ones laid on top */
const FONT: Record<string, number[][]> = {
  A: [[1, 21, 6, 0], [13, 21, 8, 0], [3, 15, 11, 14]], B: [[2, 1, 2, 21], [2, 2, 10, 3], [10, 3, 10, 9], [2, 11, 11, 11], [11, 11, 11, 20], [1, 20, 11, 20]],
  C: [[12, 3, 4, 2], [3, 1, 2, 20], [2, 20, 12, 19]], D: [[2, 1, 2, 21], [1, 2, 9, 3], [11, 4, 11, 18], [1, 20, 9, 19]], E: [[2, 1, 2, 21], [1, 2, 12, 2], [2, 11, 10, 11], [1, 20, 12, 20]],
  F: [[2, 1, 2, 21], [1, 2, 12, 3], [2, 11, 10, 10]], G: [[12, 3, 4, 2], [3, 1, 2, 20], [2, 20, 12, 19], [11, 20, 11, 12], [7, 12, 12, 12]], H: [[2, 1, 2, 21], [11, 0, 12, 21], [1, 12, 13, 10]],
  I: [[7, 1, 7, 21], [3, 2, 11, 2], [3, 20, 11, 20]], J: [[10, 1, 10, 19], [2, 20, 11, 20], [2, 20, 2, 15]], K: [[2, 1, 2, 21], [2, 13, 12, 2], [5, 10, 12, 21]], L: [[2, 1, 2, 21], [1, 20, 12, 19]],
  M: [[2, 1, 1, 21], [12, 1, 13, 21], [2, 3, 7, 13], [12, 3, 7, 13]], N: [[2, 1, 2, 21], [12, 1, 12, 21], [2, 3, 12, 19]], O: [[2, 6, 1, 16], [13, 5, 12, 16], [1, 7, 7, 1], [7, 1, 13, 6], [1, 15, 7, 21], [7, 21, 13, 15]],
  P: [[2, 1, 2, 21], [11, 3, 11, 11], [1, 2, 11, 3], [2, 12, 12, 11]], Q: [[2, 2, 2, 20], [12, 2, 12, 20], [1, 2, 13, 2], [1, 20, 13, 20], [8, 15, 13, 22]], R: [[2, 1, 2, 21], [11, 3, 11, 11], [1, 2, 11, 3], [5, 12, 12, 21], [2, 12, 12, 11]],
  S: [[12, 3, 3, 2], [2, 2, 2, 11], [2, 11, 12, 11], [11, 11, 11, 20], [1, 20, 12, 19]], T: [[7, 2, 7, 21], [1, 3, 13, 2]], U: [[2, 1, 2, 20], [12, 1, 12, 20], [1, 20, 13, 20]], V: [[2, 1, 7, 21], [12, 1, 7, 21]],
  W: [[1, 1, 3, 21], [13, 1, 11, 21], [3, 20, 7, 9], [11, 20, 7, 9]], X: [[2, 1, 12, 21], [12, 1, 2, 21]], Y: [[2, 1, 7, 11], [12, 1, 7, 11], [7, 10, 7, 21]], Z: [[1, 2, 13, 2], [12, 3, 2, 20], [1, 20, 13, 20]],
};
const LW = 19, LH = 29, PAD = 6, HALF = 1.95, TALL = 1.32;

type RGB = [number, number, number];
const INK: RGB = [21, 16, 12];
const WOODS: RGB[] = [[172, 130, 84], [150, 114, 78], [186, 142, 92], [134, 106, 78], [162, 116, 70]];
const hash = (x: number, y: number): number => { let h = Math.imul(x + 17, 374761393) ^ Math.imul(y + 5, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

export function drawLogo(text: string, _stone: HTMLCanvasElement | null, scale = 3): HTMLCanvasElement {
  const word = [...text.toUpperCase()], W = word.length * LW + PAD * 2, H = LH + PAD * 2 + 2;
  const c = document.createElement('canvas');
  c.width = W; c.height = H; c.className = 'menu-logo';
  const g = c.getContext('2d')!;
  const dot = (x: number, y: number, k: RGB, f = 1, a = 1): void => { g.fillStyle = `rgba(${Math.round(k[0] * f)},${Math.round(k[1] * f)},${Math.round(k[2] * f)},${a})`; g.fillRect(x, y, 1, 1); };
  let n = 0;
  const board = (x0: number, y0: number, x1: number, y1: number): void => {
    const id = ++n, dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L, wood = WOODS[Math.floor(hash(id, 1) * WOODS.length)];
    const a0 = -1.6 - hash(id, 2) * 1.8, a1 = L + 1.6 + hash(id, 3) * 1.8, flat = Math.abs(ux) > 0.7;
    const inside = (x: number, y: number): boolean => { const t = (x - x0) * ux + (y - y0) * uy, s = (x - x0) * -uy + (y - y0) * ux; return t > a0 + (hash(Math.round(s), id) > 0.6 ? 0.9 : 0) && t < a1 - (hash(Math.round(s), id + 9) > 0.6 ? 0.9 : 0) && Math.abs(s) < HALF; };
    const lo = (v: number, w: number): number => Math.floor(Math.min(v, w)) - 6, hi = (v: number, w: number): number => Math.ceil(Math.max(v, w)) + 6;
    // its shadow on whatever is behind, then ink, then wood
    for (let y = lo(y0, y1); y < hi(y0, y1); y++) for (let x = lo(x0, x1); x < hi(x0, x1); x++) if (inside(x - 1, y - 2)) dot(x, y, INK, 1, 0.55);
    for (let y = lo(y0, y1); y < hi(y0, y1); y++) for (let x = lo(x0, x1); x < hi(x0, x1); x++) if (inside(x, y) || inside(x - 1, y) || inside(x + 1, y) || inside(x, y - 1) || inside(x, y + 1)) dot(x, y, INK);
    for (let y = lo(y0, y1); y < hi(y0, y1); y++) for (let x = lo(x0, x1); x < hi(x0, x1); x++) {
      if (!inside(x, y)) continue;
      const t = (x - x0) * ux + (y - y0) * uy, s = (x - x0) * -uy + (y - y0) * ux, q = Math.round(s + 3);
      const lit = flat ? !inside(x, y - 1) : !inside(x - 1, y), dim = flat ? !inside(x, y + 1) : !inside(x + 1, y);
      const grain = 0.86 + hash(Math.floor((t + q * 5) / 5), q * 7 + id) * 0.3;
      dot(x, y, wood, grain * (lit ? 1.34 : dim ? 0.66 : 1) * (hash(x, y) > 0.93 ? 0.74 : 1));
    }
    for (const t of [1.2, L - 1.2]) { const x = Math.round(x0 + ux * t), y = Math.round(y0 + uy * t); dot(x, y, [184, 160, 130]); dot(x, y + 1, [74, 40, 24]); }
  };
  word.forEach((ch, i) => {
    const s = FONT[ch]; if (!s) return;
    const ox = PAD + i * LW + 2, oy = PAD + Math.round((hash(i, 40) - 0.5) * 3), lean = (hash(i, 41) - 0.5) * 0.07;
    for (const [a, b0, d, e0] of s) { const b = b0 * TALL, e = e0 * TALL; board(ox + a - (b - 14) * lean, oy + b + (a - 7) * lean, ox + d - (e - 14) * lean, oy + e + (d - 7) * lean); }
  });
  // moss has found a few of the upper edges
  const px = g.getImageData(0, 0, W, H).data, solid = (x: number, y: number): boolean => y >= 0 && px[(y * W + x) * 4 + 3] > 200;
  for (let x = 1; x < W - 1; x++) for (let y = 1; y < H - 1; y++) if (solid(x, y) && !solid(x, y - 1) && hash(Math.floor(x / 5), Math.floor(y / 7) + 60) > 0.66) { dot(x, y, [122, 134, 66]); if (hash(x, y) > 0.35) dot(x, y + 1, [88, 100, 46]); if (hash(x, y) > 0.75) dot(x, y + 2, [68, 80, 38]); }
  c.style.width = `${W * scale}px`;
  c.setAttribute('role', 'img');
  c.setAttribute('aria-label', text);
  return c;
}
