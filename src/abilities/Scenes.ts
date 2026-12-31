// Small moving pictures of every ability and every move, drawn dot by dot: what
// the wheel and the lessons show, so that one sees what it does without reading.

import type { AbilityId } from './ids';

/** dots across and down; seconds of one round */
export const SCENE_W = 72, SCENE_H = 40;
const FLOOR = 34, SKY = '#1c1511', EARTH = '#46382b', GRASS = '#6b5642', BLOCK = '#5b4a3b', BLOCK_HI = '#8b745d';
const MAN = '#f4ead4', COAT = '#b5764a', FOE = '#7f9a6a', FOE_LO = '#55704a', HIT = '#fff3da';
const VIOLET = '#a98bff', INK = '#e9eef2', BRASS = '#e2a23c', BLUE = '#6fb0ff';

type C = CanvasRenderingContext2D;
const r = (c: C, x: number, y: number, w: number, h: number, f: string): void => { c.fillStyle = f; c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
const k01 = (t: number, a: number, b: number): number => Math.max(0, Math.min(1, (t - a) / (b - a)));
const ease = (k: number): number => k * k * (3 - 2 * k);
const mix = (a: number, b: number, k: number): number => a + (b - a) * k;

interface Pose { up?: boolean; small?: boolean; walk?: number; arm?: number; col?: string; coat?: string; side?: number }
/** Somebody eleven dots tall (five when small), the soles at (x, y). */
function man(c: C, x: number, y: number, o: Pose = {}): void {
  const col = o.col ?? MAN, coat = o.coat ?? COAT, d = o.side ?? 1, s = Math.sin((o.walk ?? 0) * 6.283), h = o.up ? -1 : 1;
  const b = (dx: number, dy: number, w: number, hh: number, f: string): void => r(c, x + dx, h > 0 ? y - dy - hh : y + dy, w, hh, f);
  if (o.small) { b(-1, 0, 1, 1, col); b(1, 0, 1, 1, col); b(-1, 1, 3, 2, coat); b(-1, 3, 3, 2, col); return; }
  b(-2 + Math.round(s), 0, 2, 3, '#4a3f38'); b(1 - Math.round(s), 0, 2, 3, '#4a3f38');
  b(-2, 3, 5, 4, coat); b(-2, 7, 5, 4, col); b(d > 0 ? 1 : -1, 8, 1, 1, '#2a2019');
  const a = o.arm ?? 0;
  if (a > 0) { b(d > 0 ? 3 : -5, 4 + a * 3, 3, 1, col); b(d > 0 ? 6 : -9, 4 + a * 4, 4, 1, HIT); } else b(d > 0 ? 3 : -3, 3, 1, 3, coat);
}
/** One of those who are against you. */
function foe(c: C, x: number, y: number, o: { small?: boolean; hit?: boolean; lean?: number } = {}): void {
  const f = o.hit ? HIT : FOE, g = o.hit ? HIT : FOE_LO, l = o.lean ?? 0;
  if (o.small) { r(c, x - 1, y - 2, 3, 2, g); r(c, x - 1, y - 4, 3, 2, f); return; }
  r(c, x - 2, y - 3, 2, 3, g); r(c, x + 1, y - 3, 2, 3, g); r(c, x - 2 + l, y - 7, 5, 4, g); r(c, x - 2 + l * 2, y - 11, 5, 4, f); r(c, x - 5 + l, y - 7, 3, 1, f);
}
const ground = (c: C): void => { r(c, 0, 0, SCENE_W, SCENE_H, SKY); r(c, 0, FLOOR, SCENE_W, 6, EARTH); r(c, 0, FLOOR, SCENE_W, 1, GRASS); };
const block = (c: C, x: number, y: number, w: number, h: number): void => { r(c, x, y, w, h, BLOCK); r(c, x, y, w, 1, BLOCK_HI); for (let i = 8; i < w; i += 8) r(c, x + i, y + 1, 1, h - 1, '#463829'); };
/** It hits the ground: dust both ways and a line. */
const thud = (c: C, x: number, k: number, wide: number, col = HIT): void => { if (k <= 0 || k >= 1) return; const w = 3 + wide * k; r(c, x - w, FLOOR - 1, 3, 1, col); r(c, x + w - 2, FLOOR - 1, 3, 1, col); r(c, x - w + 2, FLOOR - 3 - k * 2, 1, 1, col); r(c, x + w - 2, FLOOR - 3 - k * 2, 1, 1, col); };
const dots = (c: C, col: string, list: [number, number][]): void => { for (const [x, y] of list) r(c, x, y, 1, 1, col); };

/** seconds, and the picture at a moment of it (0..1) */
const SCENES: Record<string, [number, (c: C, t: number) => void]> = {
  flip: [2.4, (c, t) => {
    const u = ease(k01(t, 0.15, 0.42)), d = k01(t, 0.55, 0.72), y = mix(FLOOR, 16, u) + (FLOOR - 16) * d * d, turned = t > 0.18 && t < 0.52;
    for (let i = 0; i < 4; i++) if (u > 0 && u < 1) r(c, 14 + i * 13, mix(FLOOR, 12, (u + i * 0.13) % 1), 1, 3, VIOLET);
    man(c, 26, turned ? y - 11 : y, { up: turned }); foe(c, 47, y, { hit: t > 0.72 && t < 0.8 }); if (t > 0.72) thud(c, 47, k01(t, 0.72, 0.92), 9);
  }],
  brush: [2.4, (c, t) => {
    r(c, 24, FLOOR, 26, 6, SKY); const g = ease(k01(t, 0.15, 0.4)), w = k01(t, 0.4, 0.92); r(c, 20, FLOOR - 1, 34 * g, 2, INK); if (g > 0 && g < 1) dots(c, INK, [[21 + 34 * g, FLOOR - 3], [23 + 34 * g, FLOOR]]);
    man(c, mix(14, 62, w), FLOOR - (w > 0.1 && w < 0.86 ? 1 : 0), { walk: w * 5, arm: t > 0.12 && t < 0.4 ? 0.4 : 0 });
  }],
  rewind: [2.6, (c, t) => {
    const go = k01(t, 0.05, 0.45), back = ease(k01(t, 0.55, 0.8)), x = mix(mix(14, 56, go), 14, back);
    for (let i = 0; i < 7; i++) if (14 + i * 6 < x) r(c, 14 + i * 6, FLOOR - 5, 2, 1, BRASS);
    if (back > 0 && back < 1) for (let i = 1; i < 4; i++) man(c, x + i * 5, FLOOR, { col: '#8a6a33', coat: '#5e4522' });
    man(c, x, FLOOR, { walk: go * 4, side: back > 0 ? 1 : 1 }); if (t > 0.8) { r(c, 13, 18 - k01(t, 0.8, 1) * 3, 3, 1, '#e2574a'); r(c, 14, 17 - k01(t, 0.8, 1) * 3, 1, 3, '#e2574a'); }
  }],
  shrink: [2.6, (c, t) => {
    block(c, 34, 14, 18, 13); const small = t > 0.2 && t < 0.85, x = mix(16, 62, k01(t, 0.28, 0.82));
    if (t > 0.17 && t < 0.26) dots(c, BLUE, [[12, 24], [20, 24], [11, 29], [21, 29]]);
    man(c, x, FLOOR, { small, walk: t * 8 });
  }],
  'flip+rewind': [2.8, (c, t) => {
    // up, then down three times, harder each time
    let y = FLOOR, n = -1, s = 0; const at = [0.34, 0.55, 0.78];
    if (t < 0.24) y = mix(FLOOR, 14, ease(k01(t, 0.06, 0.24)));
    else for (let i = 0; i < 3; i++) { const a = i ? at[i - 1] + 0.1 : 0.24; if (t >= a - 0.1 && t < a && i) y = mix(FLOOR, 14, ease(k01(t, a - 0.1, a))); else if (t >= a) { y = mix(14, FLOOR, k01(t, a, at[i]) ** 2); if (t >= at[i]) { n = i; s = t - at[i]; } } }
    const up = t < 0.2 && t > 0.06, rise = n >= 0 && s > 0 && y < FLOOR;
    for (const x of [16, 56]) foe(c, x, FLOOR - (n >= 0 ? Math.sin(Math.min(1, s / 0.12) * 3.14) * (3 + n * 3) : 0), { hit: n >= 0 && s < 0.05, lean: x < 36 ? -1 : 1 });
    if (n >= 0) thud(c, 36, s / 0.16, 9 + n * 6, n === 2 ? HIT : '#d9cdb2');
    if (rise) dots(c, BRASS, [[33, y + 3], [39, y + 5], [36, y + 7]]);
    man(c, 36, up ? y - 11 : y, { up, coat: n >= 0 ? BRASS : COAT });
  }],
  'brush+rewind': [2.8, (c, t) => {
    // round them, and the way walked shuts like a blade
    const go = k01(t, 0.05, 0.6), cut = k01(t, 0.68, 0.8), P = (a: number): [number, number] => [36 + Math.cos(a * 6.283 + 1.57) * 24, FLOOR - 4 + Math.sin(a * 6.283 + 1.57) * 6];
    const line = (from: number, to: number, col: string, w: number): void => { for (let a = from; a < to; a += 0.012) { const [x, y] = P(a); r(c, x, y - w + 1, 2, w, col); } };
    const far = (a: number): boolean => P(a)[1] < FLOOR - 4;
    r(c, 0, 26, SCENE_W, 14, EARTH); r(c, 0, 26, SCENE_W, 1, GRASS);
    line(0, go, cut > 0 ? '#5d6470' : '#8f97a3', 1); if (cut > 0 && t < 0.86) line(1 - cut, Math.min(1, 1.25 - cut), INK, 3);
    const [x, y] = P(go), me = (): void => man(c, x, y, { walk: go * 7, side: Math.sin(go * 6.283) > 0 ? -1 : 1 });
    if (far(go)) me(); const hit = t > 0.74 && t < 0.84; if (t < 0.9) { foe(c, 29, 31, { hit }); foe(c, 43, 31, { hit }); } if (hit) { r(c, 22, 25, 28, 1, HIT); } if (!far(go)) me();
  }],
  'brush+flip': [2.8, (c, t) => {
    const g = ease(k01(t, 0.06, 0.2)), on = t > 0.3 && t < 0.72, u = ease(k01(t, 0.32, 0.52)), d = k01(t, 0.68, 0.78), y = mix(FLOOR - 1, 14, u) + (FLOOR - 15) * d * d;
    r(c, 16, FLOOR - 1, 50 * g, 2, on ? VIOLET : INK); if (on) for (let i = 0; i < 6; i++) r(c, 22 + i * 8, FLOOR - 3 - ((t * 60 + i * 7) % 24), 1, 3, INK);
    man(c, 10, FLOOR, { arm: t > 0.04 && t < 0.2 ? 0.4 : 0 }); for (const x of [36, 54]) foe(c, x, y, { hit: t > 0.78 && t < 0.86 }); if (t > 0.78) { thud(c, 36, k01(t, 0.78, 0.95), 7); thud(c, 54, k01(t, 0.78, 0.95), 7); }
  }],
  'brush+shrink': [2.8, (c, t) => {
    const g = ease(k01(t, 0.06, 0.2)), tiny = t > 0.36, w = k01(t, 0.5, 0.68), fly = k01(t, 0.68, 0.95);
    r(c, 16, FLOOR - 1, 44 * g, 2, tiny ? BLUE : INK); if (t > 0.33 && t < 0.42) dots(c, BLUE, [[34, 24], [44, 24], [33, 30], [45, 30], [52, 24], [60, 29]]);
    foe(c, 39 + fly * 30, FLOOR - 1 - Math.sin(fly * 3.14) * 18, { small: tiny, hit: fly > 0 && fly < 0.2 }); foe(c, 55, FLOOR - 1, { small: tiny });
    man(c, mix(10, 34, w), FLOOR - (w > 0.25 ? 1 : 0), { walk: w * 4, arm: t > 0.04 && t < 0.2 ? 0.4 : 0 });
  }],
  'shrink+flip': [3, (c, t) => {
    block(c, 52, 0, 20, FLOOR); block(c, 14, 0, 58, 7);
    const up = k01(t, 0.18, 0.45), over = k01(t, 0.45, 0.66), drop = k01(t, 0.7, 0.8), walk = k01(t, 0.05, 0.18); foe(c, 27, FLOOR, { hit: t > 0.8 && t < 0.88 });
    if (t > 0.8) thud(c, 27, k01(t, 0.8, 0.97), 9);
    if (up > 0 && over <= 0) { const y = mix(FLOOR, 12, up); r(c, 47, y - 2, 2, 3, COAT); r(c, 45, y - 2, 2, 3, MAN); r(c, 49, y - 2 + Math.round(Math.sin(up * 25)), 3, 1, BLUE); }
    else if (over > 0 && drop <= 0) man(c, mix(48, 27, over), 7, { up: true, small: true, walk: over * 5 });
    else if (drop > 0) man(c, 27 - k01(t, 0.82, 0.95) * 10, mix(12, FLOOR - 11, drop * drop) + k01(t, 0.82, 0.95) * 11, { small: true });
    else man(c, mix(30, 48, walk), FLOOR, { small: t > 0.03, walk: walk * 4 });
  }],
  'rewind+shrink': [3, (c, t) => {
    const go = k01(t, 0.02, 0.24), back = ease(k01(t, 0.3, 0.44)), x = mix(mix(14, 40, go), 14, back), hit = [0.56, 0.7, 0.84].some((a) => t > a && t < a + 0.05);
    foe(c, 52, FLOOR, { hit, lean: hit ? 1 : 0 }); if (t > 0.3) { const sw = ((t - 0.52) * 7.1) % 1; man(c, 40, FLOOR, { col: '#e8c98a', coat: BRASS, arm: t > 0.52 && t < 0.92 ? Math.max(0, 1 - sw * 2) : 0 }); }
    if (back > 0 && back < 1) for (let i = 1; i < 4; i++) r(c, x + i * 6, FLOOR - 6, 2, 1, BRASS);
    man(c, x, FLOOR, { walk: go * 3, small: t > 0.48 });
  }],
};

/** A picture that plays while it is on show (`play` with the time of a frame). */
export class Scene {
  readonly canvas = document.createElement('canvas');
  private c: C;
  private id = '';
  private t = 0;
  private step = -1;
  constructor(cls = 'abi-scene') { this.canvas.width = SCENE_W; this.canvas.height = SCENE_H; this.canvas.className = cls; this.c = this.canvas.getContext('2d')!; }
  show(ids: readonly AbilityId[] | null): void { const id = ids?.join('+') ?? ''; if (id === this.id) return; this.id = id; this.t = 0; this.step = -1; this.play(0); }
  play(dt: number, still = false): void {
    const s = SCENES[this.id];
    if (!s) return;
    this.t = still ? s[0] * 0.76 : (this.t + dt) % s[0];
    const step = Math.floor(this.t * 15); // (fifteen pictures a second are plenty for dots this size)
    if (step === this.step) return;
    this.step = step; ground(this.c); s[1](this.c, step / 15 / s[0]);
  }
}
export const hasScene = (id: string): boolean => id in SCENES;
