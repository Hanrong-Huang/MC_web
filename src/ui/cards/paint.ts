// The brushes of the card pictures: skies, light, dust and mist, painted flat
// behind the blocks of a scene or over them.

import { registryId } from '../../engine/Blocks';
import { dice, type Ctx } from './booth';

const { sin, PI, max, abs, floor, round } = Math;

export const id = (n: string): number => registryId(n);
export const wash = (c: Ctx, w: number, h: number, stops: [number, string][]): void => { const g = c.createLinearGradient(0, 0, 0, h); for (const [k, col] of stops) g.addColorStop(k, col); c.fillStyle = g; c.fillRect(0, 0, w, h); };
export const glow = (c: Ctx, x: number, y: number, r: number, col: string, a: number): void => {
  const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(${col},${a})`); g.addColorStop(0.35, `rgba(${col},${a * 0.45})`); g.addColorStop(1, `rgba(${col},0)`);
  c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
};
/** slanting beams of light from above */
export const beams = (c: Ctx, w: number, h: number, col: string, list: [number, number, number, number][], lean: number): void => {
  c.save(); c.globalCompositeOperation = 'screen';
  for (const [x, wide, long, a] of list) {
    const g = c.createLinearGradient(0, 0, 0, h * long); g.addColorStop(0, `rgba(${col},${a})`); g.addColorStop(1, `rgba(${col},0)`); c.fillStyle = g;
    for (let i = 0; i < 4; i++) { const t = wide * (1 - i * 0.22); c.globalAlpha = 0.34; c.beginPath(); c.moveTo((x - t * 0.4) * w, 0); c.lineTo((x + t * 0.4) * w, 0); c.lineTo((x + lean + t) * w, h * long); c.lineTo((x + lean - t) * w, h * long); c.fill(); }
  }
  c.restore();
};
/** square motes of dust, as the game draws them */
export const motes = (c: Ctx, w: number, h: number, seed: number, n: number, col: string, from: number, to: number, size = 1): void => {
  const r = dice(seed), u = max(1, round(w / 250)) * size;
  c.save(); c.globalCompositeOperation = 'screen';
  for (let i = 0; i < n; i++) { c.globalAlpha = 0.2 + r() * 0.65; c.fillStyle = `rgb(${col})`; const s = u * (r() < 0.25 ? 2 : 1); c.fillRect(floor(r() * w), floor((from + r() * (to - from)) * h), s, s); }
  c.restore();
};
/** darker toward the edges, so the eye stays on the creature */
export const edge = (c: Ctx, w: number, h: number, a: number, cy = 0.55): void => {
  const g = c.createRadialGradient(w / 2, h * cy, w * 0.35, w / 2, h * cy, h * 0.78); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(6,4,8,${a})`); c.fillStyle = g; c.fillRect(0, 0, w, h);
};

/** A range of mountains as a wet brush leaves them: dark along the ridge, gone at the foot. */
export function range(c: Ctx, w: number, h: number, seed: number, base: number, tall: number, col: string, a: number): void {
  const r = dice(seed), ph = [r() * 9, r() * 9, r() * 9], top = (x: number): number => base - tall * (0.42 + 0.34 * sin(x * 5.2 + ph[0]) + 0.2 * abs(sin(x * 11 + ph[1])) + 0.05 * sin(x * 43 + ph[2]));
  for (let i = 0; i < w; i++) { const y = top(i / w) * h, g = c.createLinearGradient(0, y, 0, y + h * tall * 0.95); g.addColorStop(0, `rgba(${col},${a})`); g.addColorStop(0.22, `rgba(${col},${a * 0.5})`); g.addColorStop(1, `rgba(${col},0)`); c.fillStyle = g; c.fillRect(i, y, 1.4, h * tall * 0.95); }
}
export const paper = (c: Ctx, w: number, h: number, seed: number, a: number): void => { const r = dice(seed); for (let i = 0; i < w * 2.4; i++) { c.fillStyle = r() < 0.5 ? `rgba(120,96,60,${a})` : `rgba(255,252,240,${a * 1.6})`; c.fillRect(r() * w, r() * h, 2 + r() * w * 0.05, 1); } };
/** a bank of mist, in long flat strokes */
export const mist = (c: Ctx, w: number, h: number, seed: number, y0: number, y1: number, n: number, a: number): void => {
  const r = dice(seed);
  for (let i = 0; i < n; i++) { const y = (y0 + r() * (y1 - y0)) * h, l = w * (0.35 + r() * 0.6), x = r() * w * 1.2 - w * 0.2, t = h * (0.012 + r() * 0.03), g = c.createLinearGradient(x, 0, x + l, 0); g.addColorStop(0, 'rgba(244,238,224,0)'); g.addColorStop(0.5, `rgba(244,238,224,${a})`); g.addColorStop(1, 'rgba(244,238,224,0)'); c.fillStyle = g; c.beginPath(); c.ellipse(x + l / 2, y, l / 2, t, 0, 0, PI * 2); c.fill(); }
};
