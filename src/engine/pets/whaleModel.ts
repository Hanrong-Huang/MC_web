// The bone whale's line: a round calf with its first plates, one broad enough
// to sit on, and the old one that has carried a ruin on its back for ages.

import type { Entity } from '../EntityManager';
import type { Coat, Face, Joints } from '../mobs/rig';
import type { MobX } from '../mobs/state';
import { SIDES, type Model } from '../mobs/parts';

const BONE: Coat = { base: '#e0d2b4', alt: '#c6b591', rate: 0.2, noise: 0.08 };
const HIDES: Coat[] = [
  { base: '#5b6690', alt: '#6c78a4', rate: 0.2, noise: 0.1, top: '#4a5478', belly: '#d9cfc6', bellyUp: 0.4 },
  { base: '#454c6a', alt: '#566084', rate: 0.2, noise: 0.12, top: '#353b55', belly: '#a99a9c', bellyUp: 0.36 },
  { base: '#363b50', alt: '#48506c', rate: 0.22, noise: 0.13, top: '#282c40', belly: '#8d7f86', bellyUp: 0.34 },
];
const HOT = '#ff9a48', PALE = '#ffe39a';
/** Lights along the flank, two by two. */
const lights = (step: number) => (f: Face): void => { for (let x = 2; x < f.w - 2; x += step) { const y = Math.round(f.h * 0.42); f.glow(HOT, x, y, 2, 1).glow('#d0642a', x + 1, y + 2, 1, 1); } };
const seams = (f: Face): void => { for (let y = 2; y < f.h; y += 4) f.p('#a8946c', 0, y, f.w, 1); f.p('#f4ead0', (f.w >> 1) - 1, 0, 2, f.h); };

export const whale: Model = (k, v) => {
  const n = Math.max(0, Math.min(2, v)), W = [10, 17, 23][n], H = [8, 12, 15][n], D = [13, 27, 38][n], y = [1, 2, 2.6][n], hide = HIDES[n], z0 = -D / 2, mid = y + H * 0.5;
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, mid, 0);
  k.box('body', 0, y, 0, W, H, D, hide, { s: lights([5, 6, 7][n]), u: (f) => { for (let x = 2; x < f.w; x += 3) f.p('#a08c8a', x, 0, 1, f.h * 0.6 | 0); } });
  k.box('body', 0, y + 0.8, 0, W + 1.4, H - 2.6, D - 3, hide, { s: lights([5, 6, 7][n]) });
  // plates along the back
  k.box('body', 0, y + H, 0.6, W * [0.5, 0.62, 0.66][n], [1, 1.2, 1.4][n], D - 2, BONE, { t: seams });
  const ribs = [2, 4, 5][n];
  for (let i = 0; i < ribs; i++) {
    const z = z0 + D * (0.2 + i * 0.72 / Math.max(1, ribs - 0.6));
    for (const [sx] of SIDES) k.box('body', sx * (W / 2 + 0.9), y + H * 0.3, z, 1.2, H * 0.6, [1.4, 2, 2.4][n], BONE, undefined, { key: 'rib' }).box('body', sx * W * 0.4, y + H - 0.4, z, W * 0.26, 1.2, [1.4, 2, 2.4][n], BONE, undefined, { key: 'rib2' });
  }
  // the head
  const hd = [7, 11, 14][n], hw = W - [0, 1, 1.6][n], hh = H - [0.6, 1.4, 2][n], hz = z0 - hd / 2 + 1;
  k.bone('head', 'body', 0, mid, z0 + 1);
  const eyeS = [3, 3, 4][n];
  k.box('head', 0, y + 0.8, hz, hw, hh, hd, hide, {
    s: (f) => { const ex = [2, 4, 5][n], ey = Math.round(f.h * [0.34, 0.3, 0.3][n]); f.eyes('#353b55', (g) => { g.p('#141726', ex - 1, ey - 1, eyeS + 1, eyeS + 1).glow(PALE, ex, ey, eyeS - 1, eyeS - 1); if (n === 0) g.glow('#ffffff', ex, ey, 1, 1); }, (g) => g.p('#141726', ex - 1, ey + 1, eyeS + 1, 1)); },
    f: (f) => { if (n === 0) { f.p('#d9cfc6', 1, f.h - 3, f.w - 2, 3).p('#8d7f86', 2, f.h - 3, f.w - 4, 1); f.eyes('#353b55', (g) => { g.glow(PALE, 0, 2, 1, 2).glow(PALE, f.w - 1, 2, 1, 2); }); } },
  });
  k.box('head', 0, y + 0.8 + hh - 0.2, hz, hw * 0.7, [1, 1.4, 1.8][n], hd - 1, BONE, { t: (f) => { f.p('#5a4a3a', (f.w >> 1) - 1, f.h - 4, 2, 2); } });
  if (n) k.box('head', 0, y + H * 0.34, hz - hd / 2 - 0.6, hw * 0.88, hh * 0.56, 2, BONE, { f: (f) => { for (let x = 1; x < f.w; x += 2) f.p('#6e5c48', x, f.h >> 1, 1, f.h >> 1); } });
  k.bone('jaw', 'head', 0, y + 1.6, z0 + 0.6);
  k.box('jaw', 0, y - 0.6, hz + 0.2, hw * 0.88, [1.6, 2.2, 2.8][n], hd - 0.6, n ? BONE : '#d9cfc6', { s: (f) => f.p('#6e5c48', 0, 0, f.w, 1) });
  for (const [sx, S] of SIDES) {
    // spines on the brow: buds, horns, a crown
    k.box('head', sx * hw * 0.34, y + hh + 0.8, hz + hd * 0.3, [1.4, 2, 2.4][n], [1.6, 4.4, 7][n], [1.6, 2.4, 3][n], BONE, undefined, { rot: [-0.4, 0, sx * 0.3], key: 'sp' });
    if (n) k.box('head', sx * hw * 0.16, y + hh + 1, hz + hd * 0.36, 1.8, [3, 5][n - 1], 2, BONE, undefined, { rot: [-0.4, 0, sx * 0.14], key: 'sp2' }).box('head', sx * (hw / 2 + 0.3), y + hh * 0.86, hz - 0.6, 1.4, 2, hd * 0.5, BONE, undefined, { key: 'br' });
    const fl = [5, 11, 14][n], fw = [4, 6.4, 8][n];
    k.bone(`fin${S}`, 'body', sx * (W / 2 - 0.4), y + H * 0.3, z0 + D * 0.24, 0, 0, sx * -0.25);
    k.box(`fin${S}`, sx * (W / 2 + fl / 2 - 0.4), y + H * 0.3 - 0.7, z0 + D * 0.3, fl, [1.2, 1.5, 1.8][n], fw, hide, { t: (f) => { for (let x = 2; x < f.w; x += 3) f.p('#c6b591', x, 1, 1, f.h - 2); } });
  }
  // the tail and its flukes
  const t1 = [4, 9, 13][n], t2 = [4, 8, 11][n], tz = D / 2;
  k.bone('tail', 'body', 0, mid, tz - 0.6).bone('tail2', 'tail', 0, mid, tz + t1 - 0.6);
  k.box('tail', 0, y + H * 0.2, tz + t1 / 2 - 0.6, W * 0.62, H * 0.66, t1 + 1, hide).box('tail', 0, y + H * 0.84, tz + t1 / 2 - 0.6, W * 0.32, 1, t1, BONE);
  k.box('tail2', 0, y + H * 0.34, tz + t1 + t2 / 2 - 0.8, W * 0.34, H * 0.4, t2, hide).box('tail2', 0, y + H * 0.44, tz + t1 + t2 + [0.6, 2, 2.6][n], W * [1.1, 1.2, 1.24][n], [1.2, 1.8, 2][n], [4, 7, 9][n], hide, { t: (f) => { const c = f.w >> 1; f.p('#c6b591', c - 1, 0, 2, f.h); for (let x = 1; x < f.w; x += 4) f.p('#c6b591', x, 1, 1, f.h - 2); } });
  const top = y + H + 1;
  if (n === 1) {
    // a mat of molten scales, a lantern on a rib
    k.box('body', 0, top + 0.1, -2, 9, 0.8, 9, '#9c3a2e', { t: (f) => { f.p('#d9a24a', 0, 0, f.w, 1).p('#d9a24a', 0, f.h - 1, f.w, 1); for (let i = 2; i < f.h - 1; i += 2) for (let x = 1 + (i & 2 ? 1 : 0); x < f.w - 1; x += 3) f.p('#c25a3e', x, i, 2, 1); } });
    k.box('body', 6.4, top, 8, 0.8, 7, 0.8, BONE).box('body', 5, top + 6.4, 8, 3.6, 0.8, 0.8, BONE).box('body', 4, top + 3, 8, 2.2, 3, 2.2, PALE, { a: (f) => { f.glow('#ffc468', 0, 0, f.w, f.h).p('#5a4a3a', 0, 0, f.w, 1); } });
  } else if (n === 2) {
    // what is left of a gate from the bottom of the sea, and room to sit before it
    const rock: Coat = { base: '#4f464a', alt: '#665a5e', rate: 0.26, top: '#7a6d70', noise: 0.14 };
    k.box('body', 0, top + 0.4, -4, 12, 1, 12, rock, { t: (f) => { for (let i = 0; i < f.h; i += 4) f.p('#332c30', 0, i, f.w, 1); f.glow('#50d0c0', 3, 5, 6, 1).glow('#50d0c0', 5, 3, 1, 5); } });
    for (const [sx] of SIDES) k.box('body', sx * 6, top, 10, 3, sx < 0 ? 13 : 7, 3, rock, { a: (f) => { f.glow('#50d0c0', 1, 3, 1, 2); f.p('#332c30', 0, 6, f.w, 1); } }).box('body', sx * 6, top + (sx < 0 ? 12.6 : 6.6), 10, 4.4, 1.6, 4.4, rock);
    k.box('body', -2.4, top + 14, 10, 9, 2.4, 3.6, rock, { a: (f) => f.p('#7a6d70', 0, 0, f.w, 1) });
    k.box('body', -3, top + 9.6, 10, 2.4, 3.2, 2.4, '#50d0c0', { a: (f) => { f.glow('#7ff0e0', 0, 0, f.w, f.h).p('#332c30', 0, 0, f.w, 1); } }).box('body', -3, top + 12.6, 10, 0.6, 1.6, 0.6, '#332c30');
    k.box('body', 2, top + 0.2, 14, 6, 1.4, 5, '#3f7d74', { a: (f) => f.dots('#5fae9c', 6).glow('#8fe0cc', 1, 0, 1, 1) });
  }
  return { legLen: 0.5 };
};

const { sin, max, min } = Math;
export function whalePose(e: Entity, J: Joints, x: MobX, dt: number): void {
  const go = min(1, Math.hypot(e.vel.x, e.vel.z) / 7), hit = e.swingT > 0 ? sin((1 - min(1, e.swingT / 0.3)) * Math.PI) : 0, slow = x.act === 'sleep' ? 0.4 : 1, u = J.head.userData;
  x.beat += dt * ([2.6, 1.7, 1.3][e.variant] ?? 2) * (1 + go * 1.6) * slow;
  const b = x.beat, amp = ([0.2, 0.16, 0.14][e.variant] ?? 0.16) * (1 + go * 0.5);
  J.root.position.y = J.root.p0.y + sin(b * 0.6) * 0.04;
  J.body.rotation.set(x.pitch + sin(b) * amp * 0.25 - hit * 0.3, 0, x.roll);
  J.tail.rotation.set(sin(b - 0.7) * amp, -x.roll * 0.3, 0); J.tail2.rotation.set(sin(b - 1.5) * amp * 1.7, -x.roll * 0.4, 0);
  J.head.rotation.set((u.lx ?? 0) * 0.25 - sin(b) * amp * 0.2, (u.ly ?? 0) * 0.3, 0);
  const f = sin(b * 0.7) * 0.22;
  J.finL.rotation.set(0, go * -0.35, J.finL.r0.z - f); J.finR.rotation.set(0, go * 0.35, J.finR.r0.z + f);
  J.jaw.rotation.x = -(max(0, sin(b * 0.31)) * 0.08 + (x.voice > 0 ? 0.3 : 0) + hit * 0.5);
}
