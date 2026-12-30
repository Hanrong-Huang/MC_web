// Where each creature's portrait is taken. One entry for each species that has
// a card: its place, built of the game's own blocks, and how it holds itself
// there in each of its forms.

import { registryId } from '../../engine/Blocks';
import { dice, type Ctx, type Project, type Setting, type Vox } from './booth';

const id = (n: string): number => registryId(n);
const { sin, cos, PI, min, max, abs, floor, round, hypot } = Math;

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

// --- the spider: a mossy cave where glow berries hang -------------------------------------

const spider = (): Setting => ({
  sky: (c, w, h) => { wash(c, w, h, [[0, '#24485a'], [0.4, '#14303c'], [1, '#081418']]); glow(c, w * 0.62, h * 0.2, w * 0.6, '120,200,210', 0.5); },
  build(v: Vox) {
    const r = dice(77), rock = (): number => { const k = r(); return id(k < 0.5 ? 'stone' : k < 0.72 ? 'mossy_cobblestone' : k < 0.88 ? 'tuff' : 'andesite'); };
    // a round hall: everything outside an uneven tube is rock
    for (let x = -9; x <= 9; x++) for (let z = -13; z <= 3; z++) for (let y = -5; y <= 13; y++) {
      const wob = sin(x * 1.3 + z * 0.7) * 0.6 + sin(y * 0.9 + z) * 0.6, d = hypot((x - 0.5 - z * 0.12) / 4.8, (y - 4.2) / 6.4) * 5 + wob * 0.5;
      const hole = z < -6 && hypot(x - 2, z + 9) < 2.6 && y > 4; // where the light falls in
      if (d > 5 && !hole) v.put(x, y, z, rock());
    }
    // the ledge it sits on, green on top, and stones beside it
    for (let x = -4; x <= 4; x++) for (let z = -5; z <= 2; z++) { const top = 0 - (abs(x) > 3 ? 1 : 0) + (z < -3 && x < -1 ? 1 : 0); v.fill(x, -4, z, x, top - 1, z, rock()); v.put(x, top - 1, z, id('moss_block')); }
    v.fill(-4, 0, -3, -3, 1, -2, id('mossy_cobblestone')).put(-4, 2, -3, id('moss_block')).put(-3, 1, -2, id('moss_block')).put(3, 0, -4, id('stone')).put(3, 1, -4, id('moss_block'));
    for (const [x, z, n] of [[-3, 0, 'fern'], [3, -1, 'large_grass'], [2, 1, 'short_grass'], [-3, 1, 'brown_mushroom'], [-1, -4, 'fern'], [2, -4, 'red_mushroom'], [-2, 1, 'short_grass'], [3, 1, 'fern']] as const) if (!v.get(x, 0, z)) v.put(x, 0, z, id(n));
    v.put(-4, 3, -3, id('fern')).put(3, 2, -4, id('glowcap'));
    // berries hanging out of the roof
    for (const [x, z, n] of [[-2, -3, 3], [1, -5, 3], [3, -2, 3], [-3, -1, 4], [4, -4, 5], [-1, -7, 4]]) { const y = 7; for (let i = 0; i < n; i++) v.put(x, y - i, z, id(i % 2 || i === n - 1 ? 'glow_berry_vines' : 'vines')); }
  },
  up: 0x5a9aa8, down: 0x2a3a30, amb: 0.5, key: { dir: [0.25, 1, -0.62], col: 0xa8e8f0, k: 1.5 }, rim: { dir: [0.7, 1.2, -1.6], col: 0x9af0ff, k: 1.5 },
  lamps: [{ at: [-2.5, 4.3, -0.4], col: 0xffb050, k: 1.7, r: 9 }, { at: [3.4, 4.2, -1.4], col: 0xffa040, k: 1.2, r: 7 }, { at: [0.2, 2.6, 3.4], col: 0xffc890, k: 0.9, r: 7 }, { at: [3.5, 2.6, -3.4], col: 0x60e0d0, k: 0.8, r: 5 }],
  fog: { col: 0x1c4450, near: 9, far: 22 }, eye: [-1.9, 2.5, 7.7], at: [0.1, 1.65, -1], fov: 41,
  who: { at: [0.3, 0, -0.9], yaw: -0.62, act: 'walk', phase: 1.1, scale: 1.6, orb: 1.12 }, lift: 1.15,
  over(c, w, h, p) {
    beams(c, w, h, '150,225,235', [[0.62, 0.12, 0.72, 0.6], [0.78, 0.06, 0.6, 0.45]], -0.12);
    for (const [x, y, z] of [[-2.5, 4.6, -0.6], [3.4, 4.2, -1.4]]) { const q = p(x, y, z); c.save(); c.globalCompositeOperation = 'screen'; glow(c, q.x, q.y, w * 0.26, '255,170,80', 0.34); c.restore(); }
    motes(c, w, h, 5, 46, '190,240,235', 0.05, 0.75); edge(c, w, h, 0.62);
  },
});

// --- the ink carp and what it becomes: a peak of the painted scroll ---------------------------

/** A range of mountains as a wet brush leaves them: dark along the ridge, gone at the foot. */
function range(c: Ctx, w: number, h: number, seed: number, base: number, tall: number, col: string, a: number): void {
  const r = dice(seed), ph = [r() * 9, r() * 9, r() * 9], top = (x: number): number => base - tall * (0.42 + 0.34 * sin(x * 5.2 + ph[0]) + 0.2 * abs(sin(x * 11 + ph[1])) + 0.05 * sin(x * 43 + ph[2]));
  for (let i = 0; i < w; i++) { const y = top(i / w) * h, g = c.createLinearGradient(0, y, 0, y + h * tall * 0.95); g.addColorStop(0, `rgba(${col},${a})`); g.addColorStop(0.22, `rgba(${col},${a * 0.5})`); g.addColorStop(1, `rgba(${col},0)`); c.fillStyle = g; c.fillRect(i, y, 1.4, h * tall * 0.95); }
}
const paper = (c: Ctx, w: number, h: number, seed: number, a: number): void => { const r = dice(seed); for (let i = 0; i < w * 2.4; i++) { c.fillStyle = r() < 0.5 ? `rgba(120,96,60,${a})` : `rgba(255,252,240,${a * 1.6})`; c.fillRect(r() * w, r() * h, 2 + r() * w * 0.05, 1); } };
/** a bank of mist, in long flat strokes */
const mist = (c: Ctx, w: number, h: number, seed: number, y0: number, y1: number, n: number, a: number): void => {
  const r = dice(seed);
  for (let i = 0; i < n; i++) { const y = (y0 + r() * (y1 - y0)) * h, l = w * (0.35 + r() * 0.6), x = r() * w * 1.2 - w * 0.2, t = h * (0.012 + r() * 0.03), g = c.createLinearGradient(x, 0, x + l, 0); g.addColorStop(0, 'rgba(244,238,224,0)'); g.addColorStop(0.5, `rgba(244,238,224,${a})`); g.addColorStop(1, 'rgba(244,238,224,0)'); c.fillStyle = g; c.beginPath(); c.ellipse(x + l / 2, y, l / 2, t, 0, 0, PI * 2); c.fill(); }
};
export const scroll = (form: number): Setting => {
  const old = form >= 2;
  return {
    sky(c, w, h) {
      wash(c, w, h, [[0, '#e9dfc6'], [0.55, '#f3ecd9'], [1, '#d9ceb2']]);
      const sx = w * 0.3, sy = h * 0.2, r = w * 0.13; c.fillStyle = '#c2402f'; c.beginPath(); c.arc(sx, sy, r, 0, PI * 2); c.fill(); glow(c, sx, sy, r * 2.6, '214,90,60', 0.22);
      range(c, w, h, 11, 0.62, 0.42, '108,132,138', 0.5); range(c, w, h, 29, 0.76, 0.4, '62,88,94', 0.62); mist(c, w, h, 3, 0.42, 0.66, 9, 0.5); range(c, w, h, 51, 0.95, 0.36, '34,50,58', 0.7); mist(c, w, h, 8, 0.6, 0.86, 10, 0.6);
      paper(c, w, h, 4, 0.05);
    },
    build(v: Vox) {
      const r = dice(9), R = id('ink_rock'), E = id('ink_earth');
      const peak = (cx: number, cz: number, rad: number, top: number, bot: number): void => { for (let y = bot; y <= top; y++) for (let x = -6; x <= 6; x++) for (let z = -6; z <= 6; z++) { const k = rad * (0.62 + 0.38 * min(1, (top - y) / 5)) + sin(y * 1.7 + cx) * 0.35 + (r() - 0.5) * 0.3; if (hypot(x, z) < k) v.put(cx + x, y, cz + z, y === top ? E : R); } };
      if (old) {
        peak(1, -4, 1.8, 0, -12); peak(-5, -8, 1.9, 5, -12); peak(5, -10, 1.6, 3, -12);
        // the pine every painter puts there, leaning out over the drop
        v.fill(2, 1, -4, 2, 5, -4, id('ink_post')).put(1, 6, -4, id('ink_post')).put(3, 5, -4, id('ink_post'));
        for (const [x, y, z, a, b] of [[0, 7, -4, 2, 1], [4, 6, -4, 1, 1], [2, 8, -4, 1, 1]]) for (let i = -a; i <= a; i++) for (let j = -b; j <= b; j++) if (abs(i) + abs(j) <= a) v.put(x + i, y, z + j, id('ink_pine'));
        v.put(-5, 6, -8, id('ink_pine')).put(-5, 7, -8, id('ink_pine')).put(5, 4, -10, id('ink_blossom'));
      } else {
        // a pool on the way up: rocks, bamboo, a branch in flower, and the water under it
        for (let x = -7; x <= 7; x++) for (let z = -9; z <= 3; z++) v.put(x, -2, z, id('ink_cloud'));
        peak(-4, -5, 1.7, -1, -2); peak(4, -5, 2.2, 1, -2); peak(-3, -9, 2.2, 3, -2); peak(3, 0, 0.8, -1, -2); v.put(-3, -1, 1, R);
        for (const [x, z, n] of [[4, -4, 6], [5, -4, 7], [3, -5, 5]]) v.fill(x, 1, z, x, n, z, id('ink_bamboo')).put(x, n + 1, z, id('ink_pine')).put(x - 1, n, z, id('ink_pine'));
        v.fill(-4, 1, -4, -4, 3, -4, id('ink_post')).put(-3, 4, -4, id('ink_post')); for (const [x, y] of [[-2, 5], [-3, 5], [-4, 4], [-1, 4], [-2, 6]]) v.put(x, y, -4, id('ink_blossom'));
      }
    },
    up: 0xf4ecd8, down: 0xa89c88, amb: 0.72, key: { dir: old ? [0.9, 1.1, 0.35] : [-0.8, 1.2, 0.5], col: 0xffe6c0, k: 0.62 }, rim: { dir: [0.4, 0.9, -1.4], col: 0xffe0b0, k: 0.7 },
    fog: { col: 0xd8cdb4, near: 9, far: 22 }, eye: old ? [-1.2, 2.6, 11.4] : [-0.5, 1.5, 7.6], at: old ? [0.3, 2.7, -1] : [0.1, 1.35, -1], fov: 40,
    who: old ? { at: [0.1, 1.75, 0.9], yaw: -0.98, scale: 1.45, tilt: [0.22, 0.05], phase: 2.2, orb: 1.55,
      pose: (J) => { const bend = [0.35, 0.2, -0.5, -0.75, -0.5], rise = [0.5, 0.35, -0.55, -0.6, -0.2]; bend.forEach((b, i) => J[`seg${i}`]?.rotation.set(rise[i], b, 0)); J.neck?.rotation.set(0.1, 0.4, 0); J.head?.rotation.set(-0.35, 0.42, 0); if (J.jaw) J.jaw.rotation.x = -0.34; } }
      : { at: [0.05, form ? 0.45 : 0.55, 0], yaw: -0.85, act: 'swim', phase: 2, scale: form ? 1.9 : 2.7, tilt: [0.3, -0.12] },
    lift: 1.1,
    over(c, w, h) { mist(c, w, h, old ? 21 : 33, old ? 0.72 : 0.84, 1.02, 12, 0.62); if (old) mist(c, w, h, 14, 0.5, 0.62, 3, 0.35); paper(c, w, h, 40, 0.035); c.save(); c.globalCompositeOperation = 'multiply'; wash(c, w, h, [[0, '#e8dcc0'], [0.3, '#ffffff'], [0.8, '#ffffff'], [1, '#cfc09c']]); c.restore(); },
  };
};

// --- the fluffling: a shelf in the giant's room, at night ---------------------------------------

export const shelf = (form: number): Setting => ({
  sky(c, w, h) {
    // the window at the far side of the room, a big moon in it
    wash(c, w, h, [[0, '#28406e'], [0.55, '#5d80b8'], [1, '#22304c']]); glow(c, w * 0.42, h * 0.27, w * 0.8, '190,214,255', 0.75);
    c.fillStyle = '#f2f4ff'; c.beginPath(); c.arc(w * 0.42, h * 0.27, w * 0.17, 0, PI * 2); c.fill();
    c.fillStyle = '#ccd6ee'; for (const [x, y, r] of [[0.36, 0.25, 0.03], [0.46, 0.3, 0.045], [0.43, 0.22, 0.02]]) { c.beginPath(); c.arc(w * x, h * y, w * r, 0, PI * 2); c.fill(); }
    c.fillStyle = '#141a2c'; c.fillRect(w * 0.6, 0, w * 0.03, h); c.fillRect(0, h * 0.45, w, h * 0.018);
  },
  build(v: Vox) {
    const P = id('spruce_log'), W = id('oak_planks'), r = dice(31);
    v.fill(-9, -2, -6, 9, -1, 1, W).fill(-9, 9, -6, 9, 10, 1, W); // the boards
    v.fill(-9, -2, -7, -3, 14, -7, P).fill(3, -2, -7, 9, 14, -7, P); // the back of the case, open in the middle
    // books, taller than a house to it
    const hues = ['red_terracotta', 'blue_wool', 'yellow_terracotta', 'cyan_wool', 'purple_wool', 'terracotta', 'lime_wool', 'black_wool'];
    let x = -9;
    for (let i = 0; x < 9; i++) {
      const wide = r() < 0.4 ? 2 : 1, tall = 4 + floor(r() * 4), n = id(hues[i % hues.length]);
      if (x > -3 && x < 3) { x++; continue; } // a gap, where it lives
      v.fill(x, 0, -6, min(9, x + wide - 1), tall, -3 + (i % 3 === 0 ? 1 : 0), n);
      const z = -3 + (i % 3 === 0 ? 1 : 0); for (let k = 0; k < wide; k++) { v.put(x + k, 1, z, id('yellow_wool')); v.put(x + k, tall - 1, z, id('yellow_wool')); }
      x += wide;
    }
    // two books lying flat, a cotton reel and a stub of candle
    v.fill(-5, 0, -1, -2, 0, 1, id('red_wool')).fill(-5, 1, -1, -3, 1, 1, id('quartz_block')).fill(3, 0, -1, 3, 1, 0, id('birch_log')).fill(2, 0, -2, 4, 0, 0, id('white_wool'));
    v.put(3, 2, -1, id('candle_wax')).put(3, 3, -1, id('lantern'));
  },
  up: 0x5a78c0, down: 0x1a1a30, amb: 0.42, key: { dir: [-1.1, 1.0, 0.9], col: 0x8fb4ff, k: 0.85 }, rim: { dir: [0.9, 0.9, -1.3], col: 0xffc070, k: 2.2 },
  lamps: [{ at: [3.4, 4.2, -0.4], col: 0xffa850, k: 2.1, r: 9 }], fog: { col: 0x0a1020, near: 9, far: 20 },
  eye: [-0.6, 1.9, 9.4], at: [0.1, 1.9, -1.4], fov: 40,
  who: { at: [-0.2, 0, -0.6], yaw: -0.3, act: form ? 'sit' : '', phase: 1.4, scale: [3.6, 2.2, 1.2][form] ?? 2.6 }, lift: 1.3,
  over(c, w, h, p) {
    const q = p(3.5, 3.6, -0.6); c.save(); c.globalCompositeOperation = 'screen'; glow(c, q.x, q.y, w * 0.5, '255,170,80', 0.42); c.restore();
    beams(c, w, h, '130,165,255', [[0.02, 0.1, 0.95, 0.24], [0.2, 0.07, 0.9, 0.2]], 0.42); motes(c, w, h, 15, 60, '200,205,255', 0.05, 0.9); edge(c, w, h, 0.6);
  },
});

/** The species that have a card, in the order the album keeps them. */
export const CARDS = ['spider', 'ink_carp', 'fluffling'] as const;
export const sceneOf = (sp: string, form: number): Setting | null => (sp === 'spider' ? spider() : sp === 'ink_carp' ? scroll(form) : sp === 'fluffling' ? shelf(form) : null);
export type { Project };
