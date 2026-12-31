// Who lives in the clocktower and means no harm: the mender with a pendulum in
// his belly, the magpie behind her pawnshop window, and Early, who is as old as
// the hour lets her be. (Model space: pixels, feet at 0, facing -z.)

import type { Coat, Face } from '../../engine/mobs/rig';
import { beam, feathers, SIDES, type Model } from '../../engine/mobs/parts';

const BRASS: Coat = { base: '#b98a38', alt: '#9a6f28', rate: 0.22, top: '#e0b860', noise: 0.1 }, STEEL = '#a8b2ba', SKIN: Coat = { base: '#e6b48c', noise: 0.04 }, WOOD: Coat = { base: '#7a4a2c', alt: '#643a22', rate: 0.25, noise: 0.1 };

/** A tall case of a man: slate blue coat, a window in his belly, a moustache that says ten past four. */
export const menderModel: Model = (k) => {
  const coat: Coat = { base: '#3f5a74', alt: '#4b6884', rate: 0.2, noise: 0.06 }, trim = '#d8ad55';
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 8, 0);
  for (const [s, n] of SIDES) { k.bone(`leg${n}`, 'root', s * 2.1, 8, 0); k.box(`leg${n}`, s * 2.1, 1.4, 0, 2.6, 7, 2.8, '#4a3a34').box(`leg${n}`, s * 2.1, 0, -0.7, 3.2, 1.6, 4.6, '#2c211d'); }
  k.box('body', 0, 7, 0, 9.4, 13, 6, coat, { f: (f) => { f.p('#23303c', 2, 3, f.w - 4, 8).p(trim, 2, 2, f.w - 4, 1).p(trim, 2, 11, f.w - 4, 1).p(trim, 1, 3, 1, 8).p(trim, f.w - 2, 3, 1, 8); f.glow('#ffcf7a', 2, 3, f.w - 4, 8, 0.22); } });
  k.box('body', 0, 5.4, 0.4, 10.4, 2.4, 6.8, coat); // (the skirt of the coat)
  k.bone('bob', 'body', 0, 17, -3.2); k.box('bob', 0, 11.4, -3.3, 0.6, 5.6, 0.5, trim).box('bob', 0, 9.6, -3.4, 2.6, 2.6, 0.7, BRASS);
  // a scarf, and over it the head
  k.box('body', 0, 19.4, 0, 7, 1.8, 6.4, '#c8553a').box('body', 2.6, 14.4, 3.4, 2, 5.6, 0.8, '#b0462e');
  k.bone('head', 'body', 0, 21, 0);
  k.box('head', 0, 21, 0, 6.6, 7, 6, SKIN, { f: (f) => { f.eyes('', (g) => { g.p('#fff8ea', 1, 2, 2, 2).p('#fff8ea', f.w - 3, 2, 2, 2).p('#2a2018', 2, 3).p('#2a2018', f.w - 3, 3); }, (g) => { g.p('#b97f5a', 1, 3, 2, 1).p('#b97f5a', f.w - 3, 3, 2, 1); }); f.p('#d2946a', 3, 3, 1, 2); }, b: (f) => f.p('#c9c2b4', 0, 1, f.w, 4) });
  // the moustache: a short hand and a long one, at ten past four
  k.bone('hands', 'head', 0, 23, -3.2);
  beam(k, 'hands', [0, 23.1, -3.5], [2.9, 21.4, -3.5], 1.1, '#ece6d8'); beam(k, 'hands', [0, 23.1, -3.5], [-4.2, 24.7, -3.5], 1, '#ece6d8');
  // a lens on a band, and a cap like the lid of a watch
  k.box('head', 1.9, 24.2, -3.5, 2.6, 2.6, 0.6, BRASS, { f: (f) => f.clear(1, 1, Math.max(1, f.w - 2), Math.max(1, f.h - 2)) }, { cut: true });
  k.box('head', 0, 28, 0, 8, 1.6, 7.4, BRASS).box('head', 0, 29.6, 0, 5.4, 1.6, 5, BRASS).box('head', 0, 31.2, 0, 1.4, 1.8, 1.4, STEEL);
  for (const [s, n] of SIDES) { k.bone(`arm${n}`, 'body', s * 5.4, 18.6, 0); k.box(`arm${n}`, s * 5.9, 10.6, 0, 2.4, 8.4, 2.8, coat).box(`arm${n}`, s * 5.9, 8.8, 0, 2, 2, 2.2, SKIN); }
  // a spanner in one hand, a lamp in the other
  k.box('armR', 5.9, 9.2, -2.6, 0.9, 0.9, 6, STEEL).box('armR', 5.9, 8.4, -6, 1, 2.6, 1.6, STEEL);
  k.box('armL', -5.9, 5, 0, 2.8, 3.2, 2.8, BRASS, { a: (f) => f.glow('#ffc766', 1, 1, Math.max(1, f.w - 2), Math.max(1, f.h - 2), 0.9) }).box('armL', -5.9, 8.2, 0, 1, 0.8, 1, STEEL);
  return { legLen: 0.5 };
};

/** A magpie with a green eyeshade behind a barred window; three brass balls hang over it. */
export const pawnModel: Model = (k) => {
  const black: Coat = { base: '#23262e', alt: '#2f3a48', rate: 0.3, noise: 0.05 }, white = '#f1ece0';
  k.bone('root', null, 0, 0, 0);
  k.box('root', 0, 0, 0, 20, 10, 7, WOOD, { f: (f) => { f.p('#d8ad55', 0, 0, f.w, 1).p('#4d2c19', 2, 3, 7, 5).p('#4d2c19', f.w - 9, 3, 7, 5).p('#8d5836', 3, 4, 5, 3).p('#8d5836', f.w - 8, 4, 5, 3); } });
  k.box('root', 0, 10, -0.6, 21.4, 1.4, 9, { base: '#96603a', noise: 0.06 });
  for (const s of [-1, 1]) k.box('root', s * 9.4, 11.4, 0, 1.6, 17, 5, WOOD);
  k.box('root', 0, 28.4, 0, 21.4, 2.4, 6.6, WOOD, { f: (f) => { for (let x = 1; x < f.w - 1; x += 3) f.p('#d8ad55', x, 1, 2, 1); } });
  for (const x of [-6.2, 6.2]) k.box('root', x, 11.4, -2.6, 0.7, 17, 0.7, '#c99a45');
  k.bone('balls', 'root', 0, 34, -2.4);
  k.box('balls', 0, 33.4, -2.4, 9, 0.8, 0.8, STEEL).box('root', 0, 30.8, -2, 0.9, 3, 0.9, STEEL);
  for (const [x, y] of [[-3.8, 30.6], [0, 29.4], [3.8, 30.6]] as const) k.box('balls', x, y, -3.6, 2.4, 2.4, 2.4, BRASS);
  // the bird
  k.bone('body', 'root', 0, 11, 1);
  k.box('body', 0, 11, 1, 7.4, 8, 6, black, { f: (f) => { f.p(white, 1, 2, f.w - 2, f.h - 2); f.p('#5a8f6a', 1, 2, 1, 5).p('#5a8f6a', f.w - 2, 2, 1, 5); }, s: (f) => feathers(f, '#171a20') });
  k.bone('head', 'body', 0, 19, 0.6);
  k.box('head', 0, 18.8, 0.4, 5.8, 5.4, 5.6, black, { f: (f) => { f.eyes('', (g) => { g.p('#ffe9b0', 0, 2, 2, 2).p('#ffe9b0', f.w - 2, 2, 2, 2).p('#17120f', 1, 2).p('#17120f', f.w - 2, 2); }, (g) => { g.p('#5b6472', 0, 3, 2, 1).p('#5b6472', f.w - 2, 3, 2, 1); }); } });
  k.box('head', 0, 19.8, -3.6, 1.8, 1.6, 3.6, '#3b3f48').box('head', 0, 20, -5.8, 1, 1, 1.6, '#2a2d34');
  k.box('head', 0, 22.6, -3.2, 6.6, 0.9, 3, '#4f9a5e').box('head', 0, 22.4, 0.4, 6.4, 1.2, 6.2, '#3a6f46');
  for (const [s, n] of SIDES) { k.bone(`arm${n}`, 'body', s * 3.8, 17.4, 0); k.box(`arm${n}`, s * 4.5, 11.4, -0.4, 1.6, 6.6, 4.4, { base: '#33506e', alt: '#23262e', rate: 0.4, noise: 0.05 }, { a: (f) => { if (f.h > 4) f.p(white, 0, 1, f.w, 1); } }); }
  // what she weighs on the counter: a pair of scales
  k.bone('scale', 'root', -5, 16, -3); k.box('root', -5, 11.4, -3, 2.4, 0.8, 2.4, BRASS).box('root', -5, 12.2, -3, 0.6, 4, 0.6, BRASS);
  k.box('scale', -5, 16, -3, 5.4, 0.5, 0.5, BRASS).box('scale', -7.5, 14.2, -3, 1.8, 0.4, 1.8, BRASS).box('scale', -2.5, 14.2, -3, 1.8, 0.4, 1.8, BRASS).box('scale', -7.5, 14.6, -3, 0.2, 1.4, 0.2, STEEL).box('scale', -2.5, 14.6, -3, 0.2, 1.4, 0.2, STEEL);
  return { legLen: 0.1 };
};

/** Early, three times: 1 as an old woman, 2 as she is in between, 3 as a child. Always the
 *  same green dress, always the same yellow flower. */
export const earlyModel: Model = (k, v) => {
  const old = v <= 1, child = v >= 3, H = child ? 5.5 : old ? 8.6 : 9.6, W = child ? 5.6 : 7, dress: Coat = { base: '#4f8f62', alt: '#5fa274', rate: 0.2, noise: 0.05 }, hair = old ? '#e9e4da' : child ? '#8a5230' : '#7a4628', Y = child ? 3.4 : 4.4;
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, Y, 0);
  for (const [s, n] of SIDES) { k.bone(`leg${n}`, 'root', s * 1.6, Y, 0); k.box(`leg${n}`, s * 1.6, 1, 0, 1.6, Y, 1.8, child ? SKIN : '#efe6d2').box(`leg${n}`, s * 1.6, 0, -0.5, 2.2, 1.2, 3.4, '#8c3f2c'); }
  // the dress: wide below, narrow above
  k.box('body', 0, Y - 1, 0, W + 2.4, 3, 6.4, dress, { a: (f) => f.p('#f3e6c8', 0, f.h - 1, f.w, 1) }).box('body', 0, Y + 2, 0, W + 0.8, H * 0.35, 5.6, dress).box('body', 0, Y + 2 + H * 0.35, 0, W, H * 0.65, 4.8, dress);
  const T = Y + 2 + H;
  if (!child) k.box('body', 0, Y + 1, -3.3, W - 1.6, H * 0.55, 0.6, '#f3e6c8'); // an apron
  if (old) k.box('body', 0, T - 3.4, 0, W + 2, 3.8, 6, { base: '#a35a78', alt: '#b56c8a', rate: 0.3, noise: 0.05 }); // a shawl
  k.bone('head', 'body', 0, T, old ? -0.8 : 0);
  const hz = old ? -1 : 0, face = (f: Face): void => {
    f.eyes('', (g) => { g.p('#3a2a1c', 1, 3, 1, child ? 2 : 1).p('#3a2a1c', f.w - 2, 3, 1, child ? 2 : 1).p('#ffffff', 1, 3).p('#ffffff', f.w - 2, 3); if (!child) g.p('#3a2a1c', 1, 4).p('#3a2a1c', f.w - 2, 4); }, (g) => { g.p('#b97f5a', 1, 4).p('#b97f5a', f.w - 2, 4); });
    f.p('#f0a08a', 0, 5).p('#f0a08a', f.w - 1, 5).p('#c06a58', 3, 5, Math.max(1, f.w - 6), 1);
    if (old) f.p('#d8ad55', 0, 2, 3, 1).p('#d8ad55', f.w - 3, 2, 3, 1);
    f.p(hair, 0, 0, f.w, 2).p(hair, 0, 2, 1, old ? 0 : 1);
  };
  k.box('head', 0, T, hz, 6.2, 6.6, 5.8, SKIN, { f: face, s: (f) => f.p(hair, 0, 0, f.w, 3), b: (f) => f.p(hair, 0, 0, f.w, f.h), t: (f) => f.p(hair, 0, 0, f.w, f.h) });
  k.box('head', 0, T + 6, hz + 0.3, 6.8, 1.4, 6.2, hair);
  if (child) for (const s of [-1, 1]) k.box('head', s * 4, T + 0.4, hz + 0.8, 1.6, 5.4, 1.8, hair).box('head', s * 4, T, hz + 0.8, 1.9, 1, 2, '#f2c94c');
  else k.box('head', 0, T + 5.6, hz + 3.4, 3.8, 3.6, 3, hair);
  // the flower behind her ear
  k.box('head', 3.4, T + 4.6, hz - 1.4, 1, 2.4, 2.4, '#f2c94c').box('head', 4, T + 5.3, hz - 1.4, 0.5, 1, 1, '#7a4a2c');
  const A = T - 1.6;
  for (const [s, n] of SIDES) { k.bone(`arm${n}`, 'body', s * (W / 2 + 0.6), A, 0); k.box(`arm${n}`, s * (W / 2 + 0.9), A - H * 0.62, 0, 1.8, H * 0.66, 2, dress).box(`arm${n}`, s * (W / 2 + 0.9), A - H * 0.62 - 1.4, 0, 1.6, 1.6, 1.8, SKIN); }
  const hx = W / 2 + 0.9, hy = A - H * 0.62 - 1;
  if (old) { beam(k, 'armR', [hx, 0.2, -2.2], [hx, hy + 2, -1.2], 0.9, WOOD); k.box('armR', hx, hy + 1.6, -0.6, 0.9, 1, 2.6, WOOD); } else if (!child) {
    // a watering can
    k.box('armR', hx, hy - 3.6, -1.6, 2.6, 3.2, 3.4, BRASS).box('armR', hx, hy - 1.6, -4.4, 0.8, 0.8, 3, BRASS).box('armR', hx, hy - 0.6, -1.6, 0.6, 1, 2.6, BRASS);
  } else { beam(k, 'armR', [hx, hy, -0.6], [hx, hy + 5.4, -3], 0.4, '#4f7f3a'); k.box('armR', hx, hy + 4.8, -3.2, 2, 2, 0.8, '#f2c94c'); }
  return { legLen: 0.3 };
};
