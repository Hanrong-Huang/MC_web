// The place behind each rift's gate, as the card on the map shows it: the same
// booth as the pets' portraits, without anyone in it.

import { registryId } from '../../engine/Blocks';
import { dice, type Setting, type Vox } from './booth';
import { beams, edge, glow, motes, wash } from './paint';
import { LANDS } from './lands';
import { scroll, shelf } from './scenes';

const id = (n: string): number => registryId(n);
const NONE = { at: [0, 0, 0] as [number, number, number], yaw: 0 };

/** Two streets of lanterns, one over the other. */
const city = (): Setting => ({
  sky: (c, w, h) => { wash(c, w, h, [[0, '#2a1c44'], [0.5, '#e0704a'], [1, '#241a40']]); glow(c, w * 0.5, h * 0.5, w * 0.42, '255,190,110', 0.75); },
  build(v: Vox) {
    const r = dice(13);
    for (const s of [1, -1]) { // the street, and the same again hanging over it
      const y = (n: number): number => (s > 0 ? n : 13 - n);
      for (let z = -18; z <= 4; z++) for (let x = -4; x <= 4; x++) v.put(x, y(0), z, id(r() < 0.7 ? 'stone_bricks' : 'andesite'));
      for (const side of [-1, 1]) for (let k = 0; k < 4; k++) {
        const z0 = -4 - k * 5 + (s > 0 ? 0 : 2), x0 = side * 5, h = 2 + Math.floor(r() * 2);
        for (let z = z0; z < z0 + 4; z++) for (let q = 0; q < 4; q++) for (let n = 0; n <= h; n++) v.put(x0 + side * q, y(n), z, id(n === 0 ? 'stone_bricks' : (z === z0 || z === z0 + 3) ? 'spruce_log' : n === 2 && q === 0 ? 'glowstone' : 'birch_log'));
        for (let e = 0; e < 3; e++) for (let z = z0 - 1 + e; z <= z0 + 4 - e; z++) for (let q = e; q < 5; q++) v.put(x0 + side * (q - 1), y(h + 1 + e), z, id('roof_tiles'));
        v.put(x0 - side, y(h - 1), z0 + 1, id('paper_lantern')).put(x0 - side, y(h - 1), z0 + 3, id(k % 2 ? 'paper_lantern' : 'blue_paper_lantern'));
      }
    }
  },
  up: 0xc88a78, down: 0x4a3a70, amb: 0.72, key: { dir: [0.1, 0.25, -1], col: 0xffb070, k: 0.7 }, rim: { dir: [0, 1, 0], col: 0xffffff, k: 0 },
  lamps: [[-2.6, 3, -2], [2.6, 3.2, -4], [-2.6, 3, -8], [2.6, 3, -12], [-2.6, 10.5, -1], [2.6, 10.5, -4], [2.6, 10.5, -9], [0, 2, 6], [0, 11, 6]].map((at) => ({ at: at as [number, number, number], col: 0xff9a48, k: 1.5, r: 8 })),
  fog: { col: 0xb0604e, near: 10, far: 26 }, eye: [0.9, 5, 9.6], at: [0, 6.4, -4], fov: 50, who: NONE,
  over(c, w, h) { glow(c, w * 0.5, h * 0.5, w * 0.3, '255,200,130', 0.3); motes(c, w, h, 9, 40, '255,200,130', 0.1, 0.9); edge(c, w, h, 0.55, 0.5); },
});

/** Under the great dial. */
const clock = (): Setting => ({
  sky: (c, w, h) => wash(c, w, h, [[0, '#122430'], [1, '#081018']]),
  build(v: Vox) {
    const B = id('clocktower_bricks'), W = id('worn_clocktower_bricks'), r = dice(8), brass = id('brass_plate'), dull = id('tarnished_brass');
    v.fill(-14, -1, -9, 14, 14, -9, B); for (let x = -14; x <= 14; x++) for (let y = 0; y < 14; y++) if (r() < 0.2) v.put(x, y, -9, W);
    v.fill(-14, -1, -8, 14, -1, 6, id('clocktower_flags'));
    for (let x = -7; x <= 7; x++) for (let y = -7; y <= 7; y++) { const d = Math.hypot(x, y), a = Math.atan2(y, x); if (d < 6.4) v.put(x, y + 6, -8, d > 5.3 ? brass : Math.abs((a * 12 / Math.PI / 2 + 12) % 1 - 0.5) > 0.4 && d > 3.9 ? id('dark_dial_stone') : id('dial_stone')); }
    v.fill(0, 6, -7, 0, 10, -7, brass).fill(1, 6, -7, 3, 6, -7, brass).put(0, 6, -7, id('brass_lamp'));
    for (const [cx, cy, R] of [[-10, 3, 3.4], [10, 9, 3.8], [9, 1, 2.4]]) for (let x = -6; x <= 6; x++) for (let y = -6; y <= 6; y++) { const d = Math.hypot(x, y), a = Math.atan2(y, x); if (d < R + (Math.cos(a * 8) > 0.2 ? 0.8 : 0) && !(d > R * 0.35 && d < R * 0.72 && Math.abs(Math.sin(a * 2)) > 0.4)) v.put(cx + x, cy + y, -7, d < 1 ? brass : dull); }
    for (const x of [-6, 6]) v.put(x, 0, -4, id('great_candle')).put(x, 1, -4, id('lantern'));
    v.fill(-14, 0, -6, -12, 14, -5, id('riveted_iron')).fill(12, 0, -6, 14, 14, -5, id('riveted_iron'));
  },
  up: 0x7aa0b0, down: 0x3a2c22, amb: 0.42, key: { dir: [-0.5, 0.9, 1.1], col: 0xffd890, k: 0.75 }, rim: { dir: [0, 1, 0], col: 0xffffff, k: 0 },
  lamps: [{ at: [-6, 1.8, -3.4], col: 0xffa848, k: 1.8, r: 9 }, { at: [6, 1.8, -3.4], col: 0xffa848, k: 1.8, r: 9 }, { at: [0, 6, -5], col: 0xffd890, k: 1.2, r: 9 }], fog: { col: 0x0c1a24, near: 14, far: 30 },
  eye: [-1.6, 3.4, 9.4], at: [0, 5.2, -7], fov: 44, who: NONE,
  over(c, w, h) { beams(c, w, h, '255,214,140', [[0.3, 0.05, 0.95, 0.3], [0.55, 0.04, 0.9, 0.24]], 0.2); motes(c, w, h, 21, 50, '255,220,150', 0.05, 0.95); edge(c, w, h, 0.62, 0.5); },
});

export function viewOf(rift: string): Setting | null {
  if (rift === 'city') return city();
  if (rift === 'clock') return clock();
  if (rift === 'ink') return { ...scroll(2), fog: { col: 0xd8cdb4, near: 11, far: 30 }, eye: [-1, 3.2, 11], at: [0.4, 3.4, -2], fov: 42, who: NONE };
  if (rift === 'giant') return { ...shelf(0), eye: [-0.6, 3.6, 10], at: [0, 3.9, -2], fov: 44, who: NONE };
  if (rift === 'patch') return { ...LANDS.blocklet(0), eye: [-0.4, 3.4, 10], at: [0, 3.2, -4], fov: 44, who: NONE };
  return null;
}
