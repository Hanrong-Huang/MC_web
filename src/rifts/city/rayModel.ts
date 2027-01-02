// The Roofback Ray: a ray the size of a street, whose back has grown into the
// roof of a great hall. Slate and gilded eaves above; below, pale and lit from
// inside like a paper lantern. Its tail ends in a temple bell.
// (Pixels as in engine/mobs/rig.ts, twice as large; head to -z, belly down.)

import type { Coat, Paint } from '../../engine/mobs/rig';
import { SIDES, type Model } from '../../engine/mobs/parts';
import { tiles } from './foeModels';

/** the height of its middle in the model, and how much larger than others it is drawn */
export const RAY_MID = 24, RAY_SCALE = 2;

const SKIN: Coat = { base: '#3a4a63', alt: '#31405a', rate: 0.25, belly: '#c9a987', noise: 0.12 };
const SLATE: Coat = { base: '#46506a', alt: '#3a445c', rate: 0.25, noise: 0.12 }, RIDGE: Coat = { base: '#2f3846', alt: '#262e3a', rate: 0.2 };
const BRASS: Coat = { base: '#b98a32', alt: '#96702a', rate: 0.25, noise: 0.14 };

/** paper over ribs, with a light behind it; brightest along the middle */
const paper = (mid: number): Paint => ({ u: (f) => {
  for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) {
    const m = Math.abs((x + 0.5) / f.w - 0.5) * 2, k = Math.max(0, 1 - m * 1.1) * mid;
    if (y % 6 === 5) f.p('#7d5230', x, y); else if (k > 0.12) f.glow(k > 0.66 ? '#f2c886' : k > 0.36 ? '#dd9a52' : '#b87238', x, y, 1, 1, 0.1 + k * 0.34);
  }
} });
const eaves: Paint = { ...tiles('#46506a'), f: (f) => { f.p('#8a97ad', 0, 0, f.w, 1); for (let x = 1; x < f.w; x += 4) f.p('#c8973f', x, 1, 2, 2); }, b: (f) => { for (let x = 1; x < f.w; x += 4) f.p('#c8973f', x, 1, 2, 2); }, s: (f) => { for (let x = 1; x < f.w; x += 4) f.p('#c8973f', x, f.h - 2, 2, 2); } };

export const rayModel: Model = (k) => {
  const C = RAY_MID, tl = tiles('#46506a');
  k.bone('root', null, 0, C, 0).bone('body', 'root', 0, C, 0);
  k.box('body', 0, C - 6, 0, 38, 9, 56, SKIN, { ...paper(1), s: (f) => { for (let i = 0; i < 5; i++) f.p('#2a3448', 8 + i * 6, 3, 2, 5); } });
  // gills, two rows of lit slits
  for (const [sx] of SIDES) for (let i = 0; i < 4; i++) k.box('body', sx * 13, C - 6.6, -14 + i * 7, 7, 1, 2, '#ff9a3c', { a: (f) => f.glow('#ff8a30', 0, 0, f.w, f.h, 0.6) }, { key: 'gill' });
  // three panes in the belly, a frame round each: a heap of tiles tears one open, and the light comes out
  [-15, 0, 15].forEach((z, i) => {
    k.box('body', 0, C - 10.7, z, 12, 0.8, 11, '#6b4426', { a: (f) => { if (f.w > 6 && f.h > 6) f.p('#e8c690', 2, 2, f.w - 4, f.h - 4); } }, { key: 'pane' });
    k.bone(`sore${i}`, 'body', 0, C - 11, z);
    k.box(`sore${i}`, 0, C - 11.4, z, 11, 1.2, 10, '#ff5a1e', { a: (f) => { f.glow('#ff5a1e', 0, 0, f.w, f.h, 1); if (f.w > 6 && f.h > 6) f.glow('#fff2c0', 3, 2, f.w - 6, f.h - 4, 1); } });
  });
  // the roof on its back, in steps, and its ridge
  k.bone('roof', 'body', 0, C + 3, 0);
  k.box('roof', 0, C + 3, 1, 44, 3, 62, SLATE, eaves).box('roof', 0, C + 6, 1, 34, 3, 52, SLATE, tl).box('roof', 0, C + 9, 1, 24, 3, 42, SLATE, tl).box('roof', 0, C + 12, 1, 14, 2.6, 32, SLATE, tl).box('roof', 0, C + 14, 1, 4, 3, 36, RIDGE);
  for (const z of [-17, 19]) k.box('roof', 0, C + 16, z, 4.4, 6, 3.4, RIDGE, undefined, { key: 'finial' });
  for (const [sx] of SIDES) for (const z of [-29, 31]) k.box('roof', sx * 21.4, C + 5, z, 5, 4, 5, SLATE, undefined, { rot: [0, 0, sx * 0.5], key: 'horn' });
  // head: broad, low, eyes at the corners like lamps under an eave
  k.bone('head', 'body', 0, C, -27);
  k.box('head', 0, C - 5, -33, 28, 7, 13, SKIN, { ...paper(0.5), f: (f) => { f.p('#22293a', 5, 4, f.w - 10, 2); for (const x of [0, f.w - 5]) f.p('#1c2230', x, 1, 5, 4).glow('#ffcf7a', x + 1, 2, 3, 2); }, s: (f) => f.p('#1c2230', 0, 1, 6, 4).glow('#ffcf7a', 1, 2, 4, 2) });
  k.box('head', 0, C + 2, -32, 22, 3, 12, SLATE, tl);
  for (const [sx, S] of SIDES) {
    k.bone(`lobe${S}`, 'head', sx * 11, C - 2, -38);
    k.box(`lobe${S}`, sx * 12, C - 5, -45, 5, 5, 15, SKIN, { f: (f) => f.p('#f0d8b4', 1, 1, 3, 3) }, { key: 'lobe' });
    // wings in three reaches, each thinner, tiled above, paper below; a lamp at the tip
    k.bone(`wing${S}`, 'body', sx * 17, C, 0).bone(`mid${S}`, `wing${S}`, sx * 36, C, 2).bone(`tip${S}`, `mid${S}`, sx * 54, C, 5);
    k.box(`wing${S}`, sx * 27, C - 4.5, 0, 22, 6, 48, SKIN, paper(0.5)).box(`wing${S}`, sx * 27, C + 1.5, 1, 22, 2.4, 50, SLATE, eaves, { key: 'w1' });
    k.box(`mid${S}`, sx * 46, C - 3.5, 3, 20, 4.6, 36, SKIN, paper(0.36)).box(`mid${S}`, sx * 46, C + 1.1, 4, 20, 2, 38, SLATE, eaves, { key: 'w2' });
    k.box(`tip${S}`, sx * 62, C - 2.4, 6, 17, 3.2, 21, SKIN, paper(0.25)).box(`tip${S}`, sx * 61, C + 0.8, 7, 15, 1.6, 23, SLATE, eaves, { key: 'w3' });
    k.box(`tip${S}`, sx * 70, C - 9.5, 7, 4.6, 6, 4.6, '#ff9a3c', { a: (f) => { for (let y = 0; y < f.h; y++) f.glow(y % 3 === 2 ? '#d8552c' : '#ffcf7a', 0, y, f.w, 1); } }, { key: 'lamp' }).box(`tip${S}`, sx * 70, C - 3.5, 7, 1, 2, 1, '#c23b2e');
  }
  // tail, and the bell on it
  const T = [[28, 9, 7, 16], [43, 7, 6, 16], [58, 5, 5, 16], [73, 4, 4, 16]];
  T.forEach(([z, w, h, d], i) => {
    k.bone(`tail${i}`, i ? `tail${i - 1}` : 'body', 0, C - 1, z);
    k.box(`tail${i}`, 0, C - 1 - h / 2, z + d / 2 - 0.5, w, h, d, SKIN).box(`tail${i}`, 0, C - 1 + h / 2, z + d / 2 - 0.5, w + 2, 1.6, d - 2, SLATE, tl);
  });
  k.bone('bell', 'tail3', 0, C - 1, 88);
  k.box('bell', 0, C - 5, 90, 8, 8, 3, BRASS, undefined, { key: 'crown' }).box('bell', 0, C - 6.5, 96, 11, 11, 11, BRASS, { a: (f) => { f.p('#e2b85a', 0, 1, f.w, 1).p('#7a5a24', 0, 5, f.w, 1); for (let x = 1; x < f.w; x += 3) f.p('#e2b85a', x, 3, 1, 1); } }).box('bell', 0, C - 7.6, 103, 13, 13, 3.4, BRASS, { a: (f) => f.p('#e2b85a', 0, 0, f.w, 1), b: (f) => f.p('#241a12', 2, 2, f.w - 4, f.h - 4).glow('#ff9a3c', 5, 5, 3, 3, 0.7) });
  return { legLen: 1 };
};
