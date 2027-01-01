// Who lives in the two cities and means no harm: Eave who lights the lamps, a
// bat who sells things from inside his wings, and two beasts off a roof ridge who
// have been playing one game across the sky. (Model space: pixels, feet at 0, facing -z.)

import type { Coat } from '../../engine/mobs/rig';
import { beam, SIDES, type Model } from '../../engine/mobs/parts';

const SKIN: Coat = { base: '#e9b78e', noise: 0.04 }, TILE: Coat = { base: '#f0bd3e', alt: '#dda22a', rate: 0.3, noise: 0.06 }, GOLD = '#e0ac3c', WOOD: Coat = { base: '#7a4a2c', alt: '#643a22', rate: 0.25, noise: 0.1 };

/** A short blue jacket, a hat like the corner of a roof, and a pole with a lamp at its end. */
export const eaveModel: Model = (k) => {
  const coat: Coat = { base: '#3a5f8e', alt: '#456ea2', rate: 0.2, noise: 0.05 };
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 7, 0);
  for (const [s, n] of SIDES) { k.bone(`leg${n}`, 'root', s * 1.8, 7.4, 0); k.box(`leg${n}`, s * 1.8, 1, 0, 2, 6.4, 2.2, '#e8dcc2').box(`leg${n}`, s * 1.8, 0, -0.5, 2.4, 1.2, 3.8, '#a33a2a'); }
  k.box('body', 0, 6.6, 0, 7.4, 3, 5, '#f0e4c8').box('body', 0, 8.6, 0, 7, 8, 4.8, coat, { f: (f) => { f.p(GOLD, (f.w >> 1) - 1, 1, 1, f.h - 2); for (let y = 1; y < f.h - 1; y += 3) f.p('#f6dca0', (f.w >> 1), y); } });
  k.box('body', 0, 8.2, 0, 7.6, 1.4, 5.4, '#c8472f');
  // a long scarf: it hangs to whichever ground is hers
  k.box('body', 0, 16, 0, 6, 1.6, 5.4, '#e2703a').bone('scarf', 'body', 2, 16.4, 2.8); k.box('scarf', 2, 8.4, 3, 2, 8, 0.8, '#e2703a').box('scarf', 2, 7.6, 3, 2, 1, 0.8, '#f4c05a');
  k.bone('head', 'body', 0, 17.2, 0);
  k.box('head', 0, 17.2, 0, 6.2, 6, 5.8, SKIN, { f: (f) => { f.p('#2c2a3a', 0, 0, f.w, 1); f.eyes('', (g) => { g.p('#2a2018', 1, 2, 1, 2).p('#2a2018', g.w - 2, 2, 1, 2).p('#ffffff', 1, 2).p('#ffffff', g.w - 2, 2); }, (g) => { g.p('#b97f5a', 1, 3).p('#b97f5a', g.w - 2, 3); }); f.p('#f0a08a', 0, 4).p('#f0a08a', f.w - 1, 4).p('#b8573f', 2, 4, Math.max(1, f.w - 4), 1); }, s: (f) => f.p('#2c2a3a', 0, 0, f.w, 4), b: (f) => f.p('#2c2a3a', 0, 0, f.w, f.h) });
  // the hat: rows of tiles, corners turned up, a ridge with a bead on it
  k.box('head', 0, 22.4, 0, 12.4, 1.4, 11.4, TILE, { a: (f) => { for (let x = 0; x < f.w; x += 2) f.p('#ffe48c', x, 0, 1, 1); } }).box('head', 0, 23.8, 0, 8.6, 1.8, 7.8, TILE).box('head', 0, 25.6, 0, 4.8, 1.8, 4.4, TILE).box('head', 0, 27.4, 0, 1.8, 1.8, 1.8, '#d9512f', { a: (f) => f.glow('#ff9a5a', 0, 0, f.w, f.h, 0.8) });
  for (const s of [-1, 1]) for (const z of [-1, 1]) k.box('head', s * 6.4, 23, z * 5.8, 1.6, 2, 1.6, '#d9512f');
  for (const [s, n] of SIDES) { k.bone(`arm${n}`, 'body', s * 4, 15.6, 0); k.box(`arm${n}`, s * 4.6, 9.4, 0, 2.2, 6.6, 2.6, coat).box(`arm${n}`, s * 4.6, 7.8, 0, 1.8, 1.8, 2, SKIN); }
  // the pole
  beam(k, 'armR', [4.6, 1, -1.6], [4.6, 31, -5.4], 0.9, WOOD);
  k.box('armR', 4.6, 31, -5.6, 0.8, 0.8, 4, '#5d6670').box('armR', 4.6, 26, -7.6, 3.4, 4.4, 3.4, '#d9512f', { a: (f) => f.glow('#ffc766', 0, 1, f.w, Math.max(1, f.h - 2), 1) }).box('armR', 4.6, 30.2, -7.6, 2.4, 0.8, 2.4, GOLD).box('armR', 4.6, 25.2, -7.6, 1.2, 0.9, 1.2, GOLD);
  return { legLen: 0.45 };
};

/** A bat with round glasses, a waistcoat and wings like a coat full of pockets. He hangs; his feet are what holds. */
export const batModel: Model = (k) => {
  const fur: Coat = { base: '#6b4632', alt: '#7d543c', rate: 0.3, noise: 0.08 }, wing: Coat = { base: '#4a3148', alt: '#573a54', rate: 0.22, noise: 0.05 };
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 1, 0);
  for (const s of [-1, 1]) k.box('root', s * 1.8, 0, 0, 1.2, 4.6, 1.2, '#3a2822').box('root', s * 1.8, 0, -0.9, 2, 1, 3, '#3a2822');
  k.box('body', 0, 4, 0, 7.4, 11.6, 5.6, fur).box('body', 0, 4.6, -0.3, 7.8, 9.4, 5.6, { base: '#c0482f', alt: '#cf583c', rate: 0.16, noise: 0.05 }, { f: (f) => { f.p('#f1dfba', (f.w >> 1) - 1, 0, 2, f.h); f.p(GOLD, (f.w >> 1) - 2, 2).p(GOLD, (f.w >> 1) - 2, 5).p(GOLD, (f.w >> 1) - 2, 8); } });
  k.box('body', 0, 14.4, 0, 6.6, 1.8, 6, '#e8c65a');
  k.bone('head', 'body', 0, 15.8, 0);
  k.box('head', 0, 15.8, -0.2, 7.6, 6.6, 6.4, fur, { f: (f) => { f.eyes('', (g) => { g.p('#f7e9c4', 1, 2, 2, 2).p('#f7e9c4', g.w - 3, 2, 2, 2).p('#17120f', 2, 2, 1, 2).p('#17120f', g.w - 3, 2, 1, 2); }, (g) => { g.p('#8c6248', 1, 3, 2, 1).p('#8c6248', g.w - 3, 3, 2, 1); }); f.p('#ffffff', 2, 5).p('#ffffff', f.w - 3, 5); } });
  // glasses, a snout, ears
  for (const s of [-1, 1]) k.box('head', s * 2.1, 18, -3.8, 3.2, 3.2, 0.5, GOLD, { f: (f) => f.clear(1, 1, Math.max(1, f.w - 2), Math.max(1, f.h - 2)), b: (f) => f.clear(1, 1, Math.max(1, f.w - 2), Math.max(1, f.h - 2)) }, { cut: true });
  k.box('head', 0, 16.6, -4, 2.6, 2, 1.8, '#a87858').box('head', 0, 17.8, -5, 1.4, 0.9, 0.8, '#2a1c18');
  for (const s of [-1, 1]) k.box('head', s * 2.8, 22, 0.2, 2.6, 4.6, 1.6, fur, { f: (f) => f.p('#d99a86', 1, 1, Math.max(1, f.w - 2), f.h - 1) }).box('head', s * 3, 26, 0.2, 1.4, 1.6, 1.2, fur);
  // the wings: shut they are a cloak, open they are a shop
  for (const [s, n] of SIDES) {
    k.bone(`wing${n}`, 'body', s * 3.8, 13, 0.6);
    k.box(`wing${n}`, s * 7.4, 2.6, 0.8, 7.4, 13, 0.9, wing, { f: (f) => { f.p('#6d4b69', 1, 0, 1, f.h).p('#6d4b69', f.w - 2, 0, 1, f.h); f.p('#e8c65a', 2, 2, 2, 2).p('#4f9a8a', f.w - 4, 3, 2, 3).p('#e8e2d2', 2, 6, 3, 2).p('#c8472f', f.w - 3, 8, 2, 2).p('#8fb4e0', 2, 10, 2, 2); } });
    k.box(`wing${n}`, s * 11.6, 5.6, 0.8, 1.6, 11, 1.1, '#38253a').box(`wing${n}`, s * 11.6, 16.4, 0.4, 1.2, 1.8, 1.2, '#e9dcc0');
  }
  return { legLen: 0.1 };
};

/** A beast off the ridge of a roof, glazed, at a little table with the stones on it. Variant 1; the coat tells which of the two. */
const ridge = (glaze: Coat, dark: string, mane: string, stone: string): Model => (k) => {
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 2, 2);
  k.box('body', 0, 0, 3.6, 8.6, 4.6, 8, glaze).box('body', 0, 3.6, 2, 7.6, 9.4, 6, glaze, { f: (f) => { for (let y = 1; y < f.h; y += 3) f.p(mane, 2, y, f.w - 4, 1); } });
  for (const [s, n] of SIDES) { k.box('root', s * 4, 0, 1, 3, 3, 6, glaze); k.bone(`arm${n}`, 'body', s * 3.6, 10, -0.6); k.box(`arm${n}`, s * 4, 4.4, -1.6, 2.4, 6.4, 2.6, glaze).box(`arm${n}`, s * 4, 3.4, -2.6, 2.8, 1.8, 3.6, dark); }
  k.bone('head', 'body', 0, 12.6, 1);
  k.box('head', 0, 12, 0.6, 9, 7.4, 7, glaze, { f: (f) => { f.eyes('', (g) => { g.p('#fff3cf', 1, 2, 2, 2).p('#fff3cf', g.w - 3, 2, 2, 2).p('#17120f', 2, 3).p('#17120f', g.w - 3, 3); }, (g) => { g.p(dark, 1, 3, 2, 1).p(dark, g.w - 3, 3, 2, 1); }); f.p(dark, 1, 1, 3, 1).p(dark, f.w - 4, 1, 3, 1); } });
  k.box('head', 0, 12, -3.8, 5.6, 4, 2.6, glaze, { f: (f) => { f.p(dark, 1, 2, f.w - 2, 1).p('#ffffff', 1, 3).p('#ffffff', f.w - 2, 3).p('#2a1c18', (f.w >> 1) - 1, 0, 2, 1); } });
  // curls of a mane, two horns, a tail like a flame
  for (const s of [-1, 1]) { for (const y of [12, 14.6, 17.2]) k.box('head', s * 5, y, 1.6, 2, 2.2, 4.4, mane); k.box('head', s * 2.4, 19, 1, 1.4, 3, 1.4, GOLD).box('head', s * 2.9, 21.6, 1.6, 1.1, 1.8, 1.1, GOLD); }
  k.box('head', 0, 19, 2.6, 4, 1.8, 4, mane);
  k.bone('tail', 'body', 0, 4, 7); k.box('tail', 0, 3, 8, 2, 7, 2, mane).box('tail', 0, 9.4, 7.4, 3.2, 4, 2.6, mane).box('tail', 0, 13, 6.8, 1.6, 2.4, 1.6, GOLD);
  // the table
  k.box('root', 0, 0, -8.4, 3.4, 5, 3.4, WOOD).box('root', 0, 5, -8.4, 13, 1.4, 10, { base: '#d9b06a', alt: '#cfa45c', rate: 0.1, noise: 0.04 }, { t: (f) => { for (let x = 1; x < f.w; x += 3) f.p('#7a5426', x, 0, 1, f.h); for (let y = 1; y < f.h; y += 3) f.p('#7a5426', 0, y, f.w, 1); } });
  for (const [x, z, c] of [[-3.4, -6, stone], [2.6, -10, stone], [-0.4, -8.4, '#d8553a'], [4.6, -7, '#ece6d8'], [-4.6, -11, '#2d3140']] as const) k.box('root', x, 6.4, z, 1.9, 0.9, 1.9, c);
  k.bone('stone', 'armR', 4, 3, -5); k.box('stone', 4, 2.4, -5, 2, 1, 2, stone);
  return { legLen: 0.1 };
};
export const upperModel = ridge({ base: '#3f9a86', alt: '#4fae98', rate: 0.22, top: '#74c8b2', noise: 0.08 }, '#1f5e54', '#e0a63c', '#2d3140');
export const lowerModel = ridge({ base: '#5a7186', alt: '#6a8298', rate: 0.22, top: '#8fa6b8', noise: 0.08 }, '#2f4152', '#d8dfe4', '#ece6d8');
