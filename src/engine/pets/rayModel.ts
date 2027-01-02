// The three forms of the ray that swims between the two cities: a small one
// with turned-up wingtips like the corners of a roof, a long glider with the
// first tiles on its back, and the grown one, whose back is a roof again.

import type { Entity } from '../EntityManager';
import type { Joints, Coat, Face } from '../mobs/rig';
import type { MobX } from '../mobs/state';
import { SIDES, type Model } from '../mobs/parts';

/** slate of the city's roofs, light to dark */
const TILE = ['#8a97a2', '#66737f', '#4a545f', '#343b45', '#23282f'];
const CREAM = '#f3dfc0', LAMP = '#ffd070', MOUTH = '#a8705a', WOOD = '#8c4a34';

interface Size { bw: number; bh: number; bd: number; ww: number; wd: number; tw: number; td: number; tail: number; hide: Coat; lamps: number; y: number }
const SIZES: Size[] = [
  { bw: 8, bh: 3, bd: 9, ww: 5, wd: 8, tw: 4, td: 5, tail: 7, lamps: 0, y: 2.4,
    hide: { base: '#7396ad', alt: '#5f8199', rate: 0.2, belly: CREAM, bellyUp: 0.34, top: '#7f9fb4', noise: 0.09 } },
  { bw: 11, bh: 3.4, bd: 14, ww: 8, wd: 12, tw: 6, td: 8, tail: 12, lamps: 1, y: 2.6,
    hide: { base: '#5f8299', alt: '#4d6d83', rate: 0.22, belly: CREAM, bellyUp: 0.34, top: '#6a8ca2', noise: 0.1 } },
  { bw: 16, bh: 5, bd: 20, ww: 10, wd: 17, tw: 7, td: 12, tail: 16, lamps: 2, y: 4,
    hide: { base: '#4f6f85', alt: '#3f5a6e', rate: 0.25, belly: '#efd6b0', bellyUp: 0.34, top: '#5a7b90', noise: 0.11 } },
];

/** Rows of half-round tiles seen from above: light crowns, dark gaps, a lip every few. */
function tiles(f: Face, from = 0, to = f.h): void {
  for (let y = from; y < to; y++) for (let x = 0; x < f.w; x++) {
    const u = x % 3, lip = (y - from) % 4 === 3;
    f.p(lip ? TILE[4] : u === 0 ? TILE[1] : u === 1 ? TILE[0] : TILE[3], x, y);
  }
}
/** The edge of a roof: a row of round tile ends. */
function ends(f: Face): void { for (let x = 0; x < f.w; x++) f.p(x % 3 === 2 ? TILE[4] : TILE[1], x, f.h - 1); }

export const ray: Model = (k, v) => {
  const n = Math.max(0, Math.min(2, v)), s = SIZES[n], { y, hide } = s, old = n === 2, mid = y + s.bh * 0.55;
  k.bone('root', null, 0, y, 0).bone('body', 'root', 0, mid, 0);
  // the body: a flat, rounded slab, cream below
  k.box('body', 0, y, 0, s.bw, s.bh, s.bd, hide, {
    t: (f) => {
      if (n === 0) { for (let i = 1; i < f.h - 1; i += 3) f.p('#93b2c4', f.w / 2 - 1, i, 2, 1); return; }
      if (n === 1) { tiles(f, 5); return; }
      tiles(f);
    },
    u: (f) => { for (const x of [1, f.w - 3]) for (let i = 0; i < 3; i++) f.p('#d9b98e', x, 2 + i * 2, 2, 1); }, // gills
    b: (f) => ends(f),
  });
  k.box('body', 0, y + 0.4, -s.bd / 2 - 0.8, s.bw * 0.72, s.bh - 0.9, 2, hide);
  if (old) {
    // the ridge, its ends curled up, and a mat for whoever rides
    k.box('body', 0, y + s.bh, 6.2, 2.4, 1.6, 8, TILE[2], { t: (f) => { for (let i = 0; i < f.h; i += 2) f.p(TILE[0], 0, i, f.w, 1); } });
    k.box('body', 0, y + s.bh + 1, 10.2, 2, 2.4, 2, TILE[1], undefined, { rot: [-0.5, 0, 0] });
    k.box('body', 0, y + s.bh, -8, 2.4, 1.4, 3, TILE[2], undefined, { key: 'crest' });
    k.box('body', 0, y + s.bh + 0.8, -9.6, 2, 2.2, 1.6, TILE[1], undefined, { rot: [0.5, 0, 0] });
    k.box('body', 0, y + s.bh - 0.1, -2.2, 9, 0.8, 7.4, '#a8423a', { t: (f) => { f.p('#d9a24a', 0, 0, f.w, 1).p('#d9a24a', 0, f.h - 1, f.w, 1).p('#d9a24a', 0, 0, 1, f.h).p('#d9a24a', f.w - 1, 0, 1, f.h).p('#c25a4a', 3, 2, 3, 3); } });
  } else if (n === 1) k.box('body', 0, y + s.bh, 2.5, 1.6, 0.9, 8, TILE[2], { t: (f) => { for (let i = 0; i < f.h; i += 2) f.p(TILE[0], 0, i, f.w, 1); } });

  // the head: wide, with a round eye at each corner and a smile you see from below and ahead
  const hw = [6.4, 8, 11][n], hh = [2.8, 3, 4][n], hz = -s.bd / 2 - 1.4, e = old ? 3 : 2;
  k.bone('head', 'body', 0, mid, hz + 1);
  k.box('head', 0, y + 0.2, hz - 1.6, hw, hh, 3.4, hide, {
    f: (f) => { f.p(CREAM, 0, f.h - 1, f.w, 1); f.p(MOUTH, f.w / 2 - 1, f.h - 1, 2, 1); if (n) f.p(MOUTH, f.w / 2 - 2, f.h - 2, 1, 1).p(MOUTH, f.w / 2 + 1, f.h - 2, 1, 1); },
  });
  const eye = (f: Face): void => {
    const y0 = f.h - 2;
    f.eyes('#3a5568', (g) => {
      g.p('#171b22', 0, y0, f.w, 2);
      if (old) g.glow('#ffe6a0', 1, y0, 1, 1).glow('#ffd070', 1, y0 + 1, 1, 1); else g.p('#ffffff', 0, y0);
    }, (g) => g.p('#3a5568', 0, f.h - 1, f.w, 1));
  };
  for (const [sx] of SIDES) {
    k.box('head', sx * (hw / 2 - 0.3), y + hh - (old ? 1.8 : 1.5), hz - 1.8, e, e, e, hide, {
      f: eye, s: eye, // (the lids keep the colour of the hide)
    });
    if (n === 0) k.box('head', sx * (hw / 2 - 0.9), y + 0.5, hz - 3.4, 1, 0.8, 0.3, '#f0a58a'); // cheeks
    // the two horns a ray steers its food with
    k.box('head', sx * (hw / 2 - 1), y + 0.4, hz - 4, 1.2, 1, [1.8, 2.4, 3.2][n], hide, undefined, { rot: [0, sx * 0.25, 0], key: 'horn' });
  }

  // wings: a broad inner half, then a tip that turns up like the corner of a roof
  for (const [sx, S] of SIDES) {
    const wx = s.bw / 2, th = old ? 1.8 : 1.4;
    const top = (f: Face): void => { if (old) tiles(f); else if (n === 1) { for (let i = 2; i < f.h; i += 3) f.p('#4d6d83', 0, i, f.w, 1); f.p('#86a6b8', 0, 1, f.w, 1); } else for (let i = 2; i < f.h; i += 3) f.p('#86a6b8', 1, i, f.w - 2, 1); };
    k.bone(`wing${S}`, 'body', sx * wx * 0.92, mid, 0);
    k.box(`wing${S}`, sx * (wx + s.ww / 2 - 0.4), mid - th / 2, 0.2, s.ww + 0.8, th, s.wd, hide, { t: top, u: (f) => { f.p(CREAM, 0, 0, f.w, f.h).p('#dfc296', 0, f.h - 2, f.w, 1); }, b: ends }, { key: 'wing' });
    k.bone(`tip${S}`, `wing${S}`, sx * (wx + s.ww), mid, 0, 0, 0, sx * 0.34);
    k.box(`tip${S}`, sx * (wx + s.ww + s.tw / 2 - 0.3), mid - th / 2 + 0.1, 0.8, s.tw + 0.4, th - 0.2, s.td, hide, { t: top, u: (f) => f.p(CREAM, 0, 0, f.w, f.h), b: ends }, { key: 'tip' });
    k.box(`tip${S}`, sx * (wx + s.ww + s.tw + 0.4), mid - 0.1, 1.4, 1.8, th - 0.1, s.td * 0.5, old ? TILE[2] : hide, undefined, { rot: [0, 0, sx * 0.6], key: 'curl' });
    // lamps hung under the edges
    for (let i = 0; i < s.lamps; i++) {
      const lx = sx * (wx + s.ww * (s.lamps === 1 ? 0.9 : 0.35 + i * 0.6)), lz = -s.wd / 2 + 1.4, w = old ? 2 : 1.6;
      k.box(`wing${S}`, lx, mid - th / 2 - 0.6, lz, 0.5, 0.7, 0.5, WOOD, undefined, { key: 'cord' });
      k.box(`wing${S}`, lx, mid - th / 2 - 0.6 - w, lz, w, w, w, LAMP, { a: (f) => { f.glow(LAMP, 0, 0, f.w, f.h); f.p('#c8683a', 0, 0, f.w, f.h > 1 ? 1 : 0); } }, { key: 'lamp' });
    }
  }

  // a thin tail with a light at the end
  const t0 = s.bd / 2 - 0.4, half = s.tail / 2;
  k.bone('tail', 'body', 0, mid, t0).bone('tail2', 'tail', 0, mid, t0 + half);
  k.box('tail', 0, mid - 0.7, t0 + half / 2, old ? 2.2 : 1.5, old ? 1.8 : 1.3, half + 0.6, hide);
  k.box('tail2', 0, mid - 0.5, t0 + half * 1.5, old ? 1.4 : 1, 1, half + 0.6, hide);
  const L = old ? 3 : 2;
  k.box('tail2', 0, mid - L / 2, t0 + s.tail + L / 2, L, L, L, LAMP, { a: (f) => { f.glow(LAMP, 0, 0, f.w, f.h).glow('#fff0b8', 0, 1, 1, 1); f.p('#c8683a', 0, 0, f.w, 1); } });
  return { legLen: 0.3 };
};

const { sin, max } = Math;
/** Slow wingbeats; held wide and still while something hangs from it or rides it. */
export function rayPose(e: Entity, J: Joints, x: MobX): void {
  const t = e.age + x.seed, slow = [3.4, 2.7, 2][e.variant] ?? 3, wide = x.fly, rest = e.sitting ? 0.6 : 0;
  const beat = max(0.22, (1 - wide * 0.72) * (1 - rest * 0.7)), f = sin(t * slow) * beat, g = sin(t * slow - 0.9) * beat;
  const lift = f * 0.42 + 0.06 + wide * 0.08 - rest * 0.1;
  J.wingL.rotation.z = -lift; J.wingR.rotation.z = lift;
  J.tipL.rotation.z = J.tipL.r0.z - g * 0.4; J.tipR.rotation.z = J.tipR.r0.z + g * 0.4;
  J.root.position.y = J.root.p0.y - f * 0.05;
  J.tail.rotation.set(sin(t * 1.6) * 0.1 - x.pitch * 0.4, sin(t * 1.2) * 0.16 - x.roll * 0.3, 0);
  J.tail2.rotation.set(sin(t * 1.6 - 0.8) * 0.14, sin(t * 1.2 - 0.8) * 0.24 - x.roll * 0.3, 0);
  J.head.rotation.set((J.head.userData.lx ?? 0) * 0.4, (J.head.userData.ly ?? 0) * 0.45, 0);
  const s = e.swingT > 0 ? sin((1 - e.swingT / 0.3) * Math.PI) : 0; // a slap with the whole body
  J.body.rotation.set(x.pitch - s * 0.45, 0, x.roll);
}
