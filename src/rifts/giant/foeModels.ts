// The wind-up toys, as models: tin, printed with bright colours, worn at the
// edges, each with a key in its back. (Model space as in engine/mobs/rig.ts:
// pixels, feet at 0, looking down -z.)

import { mix, shade, type Coat, type Face, type Kit, type Paint } from '../../engine/mobs/rig';
import { SIDES, type Model } from '../../engine/mobs/parts';

export const tin = (c: string): Coat => ({ base: c, alt: shade(c, 0.84), rate: 0.1, top: mix(c, '#ffffff', 0.22), noise: 0.05 });
const BRASS: Coat = { base: '#c9983f', alt: '#a87a2c', rate: 0.2, top: '#ecc776', noise: 0.1 };
/** a seam and rivets round the edges */
const seam = (c: string): Paint => ({ a: (f) => { if (f.w < 4 || f.h < 3) return; f.p(shade(c, 0.72), 0, f.h - 1, f.w, 1); f.p(mix(c, '#ffffff', 0.4), 0, 0, f.w, 1); f.p(shade(c, 0.55), 0, 0).p(shade(c, 0.55), f.w - 1, 0); } });

/** The key: a stem and two loops, on a bone of its own that turns. */
export function key(k: Kit, parent: string, x: number, y: number, z: number, s = 1, name = 'key', axis: 'z' | 'y' = 'z'): void {
  k.bone(name, parent, x, y, z);
  const loop: Paint = { a: (f) => { if (f.w > 3 * s && f.h > 3 * s) f.clear(Math.round(f.w * 0.3), Math.round(f.h * 0.3), Math.round(f.w * 0.42), Math.round(f.h * 0.42)); } };
  if (axis === 'z') {
    k.box(name, x, y - 0.8 * s, z + 1.6 * s, 1.6 * s, 1.6 * s, 3.6 * s, BRASS, undefined, { cut: true, key: `${name}stem` });
    for (const [sx] of SIDES) k.box(name, x + sx * 2.6 * s, y - 2.5 * s, z + 4 * s, 4.6 * s, 5 * s, 1.2 * s, BRASS, loop, { cut: true, key: `${name}loop` });
  } else {
    k.box(name, x, y, z, 1.6 * s, 3.4 * s, 1.6 * s, BRASS, undefined, { cut: true, key: `${name}stem` });
    for (const [sx] of SIDES) k.box(name, x + sx * 2.6 * s, y + 2.4 * s, z, 4.6 * s, 5 * s, 1.2 * s, BRASS, loop, { cut: true, key: `${name}loop` });
  }
}

export const beetleModel: Model = (k) => {
  const R = '#b8432f', D = '#2b2a33';
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 4, 0);
  k.box('body', 0, 2.4, 0.5, 13, 3, 17, tin(D));
  const spots: Paint = { t: (f) => { f.p(shade(R, 0.6), Math.floor(f.w / 2), 0, 1, f.h); for (const [x, y] of [[1, 2], [f.w - 4, 2], [2, 8], [f.w - 5, 8]]) f.p(D, x, y, 3, 3); }, s: (f) => { f.p(D, 4, 1, 3, 2).p(D, 11, 1, 3, 2).p(mix(R, '#ffffff', 0.4), 0, 0, f.w, 1); }, b: (f) => f.p(shade(R, 0.6), Math.floor(f.w / 2), 0, 1, f.h) };
  k.box('body', 0, 5, 1.6, 13.4, 4, 15, tin(R), spots).box('body', 0, 9, 2, 10.4, 2.4, 11.6, tin(R), { t: (f) => { f.p(shade(R, 0.6), Math.floor(f.w / 2), 0, 1, f.h); for (const [x, y] of [[1, 2], [f.w - 3, 2], [1, 7], [f.w - 3, 7]]) f.p(D, x, y, 2, 2); } });
  k.bone('head', 'body', 0, 5, -7);
  k.box('head', 0, 2.8, -9, 9, 5.4, 5, tin('#3b3a46'), { f: (f) => { f.glow('#ffd36a', 1, 1, 2, 2).glow('#ffd36a', 6, 1, 2, 2); f.p('#c9983f', 0, 4, 9, 1); } });
  for (const [sx] of SIDES) k.box('head', sx * 2.6, 2.4, -12.4, 1.4, 1.4, 3.4, BRASS, undefined, { key: 'jaw' }).box('head', sx * 3, 8, -9.6, 0.8, 4, 0.8, BRASS, undefined, { rot: [0.4, 0, -sx * 0.4], key: 'feel' });
  for (let i = 0; i < 3; i++) for (const [sx, S] of SIDES) { k.bone(`leg${i}${S}`, 'root', sx * 6, 3.4, -4.4 + i * 5); k.box(`leg${i}${S}`, sx * 7.6, 0, -4.4 + i * 5, 2, 3.8, 1.8, BRASS, undefined, { rot: [0, 0, sx * 0.3], key: 'leg' }); }
  key(k, 'body', 0, 11.2, 3, 0.8, 'key', 'y');
  return { legLen: 0.2 };
};

export const soldierModel: Model = (k) => {
  const J = '#35608c', W = '#e6dcc4';
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 8, 0);
  k.box('root', 0, 0, 0, 10, 1.4, 9, tin('#4f7a56'), seam('#4f7a56'));
  for (const [sx, S] of SIDES) { k.bone(`leg${S}`, 'root', sx * 2.2, 8, 0); k.box(`leg${S}`, sx * 2.2, 1.2, 0, 3.6, 7, 4, tin(W), { a: (f) => { if (f.h > 4) f.p('#26242c', 0, f.h - 2, f.w, 2); } }, { key: 'leg' }); }
  k.box('body', 0, 7.6, 0, 9, 9.6, 6, tin(J), { f: (f) => { for (let y = 1; y < 8; y += 2) f.p('#e2b85a', 2, y, 5, 1).p('#e2b85a', 1, y).p('#e2b85a', 7, y); f.p(W, 0, 8, 9, 1).p('#e2b85a', 4, 8, 1, 1); }, s: (f) => f.p(W, 0, 8, f.w, 1), b: (f) => f.p(W, 0, 8, f.w, 1) });
  k.bone('head', 'body', 0, 17, 0);
  k.box('head', 0, 17, 0, 6.6, 6, 6, tin('#e3b48c'), { f: (f) => { f.p('#26242c', 1, 2).p('#26242c', 5, 2).p('#c8604c', 0, 3).p('#c8604c', 6, 3).p('#3a241c', 2, 4, 3, 1); } });
  k.box('head', 0, 22.4, 0, 8, 1.4, 8, tin('#26242c')).box('head', 0, 23.6, 0, 6.8, 7, 6.6, tin('#26242c'), { f: (f) => f.p('#e2b85a', 2, 2, 3, 3).glow('#ffd36a', 3, 3, 1, 1, 0.8), a: (f) => f.p('#e2b85a', 0, f.h - 1, f.w, 1) }).box('head', 0, 30, -2, 2, 4, 2, '#b8432f');
  for (const [sx, S] of SIDES) { k.bone(`arm${S}`, 'body', sx * 5, 16, 0); k.box(`arm${S}`, sx * 5.8, 9, 0, 3, 8, 3.6, tin(J), { a: (f) => { if (f.h > 5) f.p('#e2b85a', 0, 0, f.w, 1).p('#e3b48c', 0, f.h - 2, f.w, 2); } }, { key: 'arm' }); }
  // a pin for a lance, its head a glass bead
  k.box('armR', 6, 9.4, -9, 0.9, 0.9, 24, tin('#c4c9ce'), undefined, { cut: true }).box('armR', 6, 8.3, 3.6, 3.2, 3.2, 3.2, '#c05a45', { a: (f) => f.p('#f0a090', 0, 0, 1, 1) });
  key(k, 'body', 0, 12.4, 3, 0.8);
  return { legLen: 0.5 };
};

export const topModel: Model = (k) => {
  const ring = (y: number, w: number, h: number, c: string): void => { const p = seam(c); k.box('spin', 0, y, 0, w, h, w, tin(c), p, { key: `r${y}` }).box('spin', 0, y + 0.05, 0, w, h - 0.1, w, tin(c), p, { rot: [0, Math.PI / 4, 0], key: `r${y}` }); };
  k.bone('root', null, 0, 0, 0).bone('spin', 'root', 0, 0, 0);
  ring(0, 1.6, 2, '#c4c9ce'); ring(2, 5, 2, '#c9983f'); ring(4, 10, 2.6, '#7f5475'); ring(6.6, 13, 3, '#416f9a'); ring(9.6, 10, 2.2, '#dccba4'); ring(11.8, 6, 1.6, '#b9503c'); ring(13.4, 2, 4.6, '#c9983f'); ring(18, 3.4, 1.6, '#b9503c');
  k.box('spin', 0, 7.2, -8.2, 3, 1.8, 1, '#ffd36a', { a: (f: Face) => f.glow('#ffd36a', 0, 0, f.w, f.h) }).box('spin', 0, 7.2, 8.2, 3, 1.8, 1, '#ffd36a', { a: (f: Face) => f.glow('#ffd36a', 0, 0, f.w, f.h) });
  return { legLen: 1 };
};

/** Twice the size of the others: a barrel of a drummer, drum in front, a key as big as a door handle behind. */
export const majorModel: Model = (k) => {
  const J = '#9c3b30', W = '#e6dcc4', G = '#e2b85a', D = '#26242c';
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 12, 0);
  for (const [sx, S] of SIDES) { k.bone(`leg${S}`, 'root', sx * 6, 12, 0); k.box(`leg${S}`, sx * 6, 3, 0, 7, 10, 8, tin(W), { a: (f) => { if (f.h > 6) f.p('#c8973f', Math.floor(f.w / 2), 0, 1, f.h); } }, { key: 'leg' }).box(`leg${S}`, sx * 6, 0, -1.6, 9, 4, 13, tin(D), undefined, { key: 'boot' }); }
  const coat: Paint = { f: (f) => { for (let y = 3; y < f.h - 5; y += 4) f.p(G, 5, y, f.w - 10, 1).p(G, 4, y - 1, 2, 3).p(G, f.w - 6, y - 1, 2, 3); f.p(W, 0, f.h - 3, f.w, 2); }, s: (f) => f.p(W, 0, f.h - 3, f.w, 2), b: (f) => f.p(W, 0, f.h - 3, f.w, 2).p(shade(J, 0.7), Math.floor(f.w / 2), 0, 1, f.h) };
  k.box('body', 0, 11, 0, 24, 18, 18, tin(J), coat).box('body', 0, 29, 0, 19, 5, 14, tin(J), { a: (f) => f.p(G, 0, 0, f.w, 1) });
  for (const [sx] of SIDES) k.box('body', sx * 12, 29.6, 0, 7, 3, 9, tin('#c8973f'), undefined, { key: 'pad' });
  k.bone('head', 'body', 0, 34, 0);
  k.box('head', 0, 34, 0, 12, 10, 11, tin('#e3b48c'), { f: (f) => { f.p(D, 2, 3, 2, 2).p(D, 8, 3, 2, 2).glow('#ffb347', 2, 3).glow('#ffb347', 8, 3); f.p('#c8604c', 0, 5, 2, 2).p('#c8604c', 10, 5, 2, 2); f.p('#3a241c', 3, 6, 6, 2).p(W, 4, 8, 4, 1); } });
  k.box('head', 0, 43.4, 0, 15, 2, 14, tin(D)).box('head', 0, 45, 0, 12.4, 13, 12, tin(D), { f: (f) => f.p(G, 3, 3, 6, 6).p(D, 5, 5, 2, 2).glow('#ffd36a', 5, 5, 2, 2, 0.7), a: (f) => f.p(G, 0, f.h - 2, f.w, 1) }).box('head', 0, 57, -4, 4, 9, 4, '#dccba4', { a: (f) => f.p('#b9503c', 0, Math.floor(f.h * 0.6), f.w, f.h) });
  // the drum
  k.bone('drum', 'body', 0, 19, -14);
  const side: Paint = { a: (f) => { f.p(G, 0, 0, f.w, 1).p(G, 0, f.h - 1, f.w, 1); if (f.h > 4) for (let x = 0; x < f.w; x++) f.p(W, x, 1 + Math.abs((x % 8) - 4) * Math.max(1, (f.h - 4) / 5) | 0); }, t: (f) => f.p('#f1e8d2', 1, 1, f.w - 2, f.h - 2), u: (f) => f.p('#d9cba8', 1, 1, f.w - 2, f.h - 2) };
  k.box('drum', 0, 13, -16, 18, 11, 13, tin('#35608c'), side).box('drum', 0, 13.05, -16, 13, 10.9, 18, tin('#35608c'), side);
  for (const [sx, S] of SIDES) { k.bone(`arm${S}`, 'body', sx * 13, 30, 0); k.box(`arm${S}`, sx * 14.6, 16, 0, 6, 15, 7, tin(J), { a: (f) => { if (f.h > 8) f.p(G, 0, f.h - 5, f.w, 1).p(W, 0, f.h - 4, f.w, 4); } }, { key: 'arm' }); k.box(`arm${S}`, sx * 13, 17, -9, 1.6, 1.6, 14, tin('#8a5a36'), undefined, { cut: true, key: 'stick' }).box(`arm${S}`, sx * 13, 15.6, -17, 4.4, 4.4, 4.4, '#dccba4', undefined, { key: 'knob' }); }
  key(k, 'body', 0, 21, 9, 2);
  return { legLen: 0.8 };
};
