// The Clockwork Cat: tin all over, a printed tabby coat, brass at the joints, a
// key in one flank and a keyhole in the other. The largest creature there is.
// (Pixels as in engine/mobs/rig.ts, drawn twice as large: 8 to a block.)

import { mix, shade, type Coat, type Face, type Paint } from '../../engine/mobs/rig';
import { SIDES, type Model } from '../../engine/mobs/parts';

export const CAT_SCALE = 2;
const FUR = '#c8743a', DARK = '#8a4526', CREAM = '#ead9b6', IRON = '#54525e', GOLD = '#d8a94a';
const COAT: Coat = { base: FUR, alt: '#b9662f', rate: 0.12, belly: CREAM, bellyUp: 0.22, top: '#d98a4c', noise: 0.06 };
const BRASS: Coat = { base: '#c9983f', alt: '#a87a2c', rate: 0.2, top: '#ecc776', noise: 0.1 };

/** plates: seams, rivets along them */
const plates = (f: Face, step: number): void => { for (let x = step; x < f.w - 2; x += step) { f.p(shade(FUR, 0.62), x, 0, 1, f.h); for (let y = 2; y < f.h; y += 5) f.p(mix(GOLD, FUR, 0.3), x + 1, y); } };
const stripes = (f: Face, n: number, len: number): void => { for (let i = 0; i < n; i++) { const x = Math.round((i + 0.5) / n * f.w) - 2; for (let y = 0; y < len; y++) f.p(DARK, x + (y >> 2), y, Math.max(1, 4 - (y / len * 4 | 0)), 1); } };
const side: Paint = { s: (f) => { plates(f, 18); stripes(f, 5, Math.round(f.h * 0.6)); }, t: (f) => { for (let y = 5; y < f.h; y += 11) f.p(DARK, 2, y, f.w - 4, 4); f.p(shade(FUR, 0.6), f.w >> 1, 0, 1, f.h); }, u: (f) => { f.p(shade(CREAM, 0.7), f.w >> 1, 0, 1, f.h); } };

export const catModel: Model = (k) => {
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 40, 6);
  // hindquarters and chest, joined by a ring of brass
  k.box('body', 0, 28, 15, 30, 26, 30, COAT, side);
  k.box('body', 0, 30, -0.5, 24, 21, 5, BRASS, { a: (f) => { for (let i = 0; i < f.w; i += 3) f.p('#a87a2c', i, 0, 1, f.h); } });
  k.bone('chest', 'body', 0, 40, -1);
  k.box('chest', 0, 27, -16, 28, 27, 28, COAT, { ...side, f: (f) => { f.p(CREAM, 6, 8, f.w - 12, f.h - 8); f.p(shade(CREAM, 0.75), f.w >> 1, 8, 1, f.h); } });
  // the hatch in its chest, below; opens at the end
  k.bone('hatch', 'chest', 0, 27, -8);
  k.box('hatch', 0, 26, -16, 14, 1.6, 16, BRASS, { u: (f) => f.p('#a87a2c', 2, 2, f.w - 4, 1).p('#54525e', f.w - 4, (f.h >> 1) - 1, 2, 3) });
  // the key on its left, the keyhole on its right hip: a plate with light behind
  k.bone('wind', 'chest', -14, 42, -12, 0, -Math.PI / 2, 0);
  k.box('wind', -14, 40.6, -9, 3, 3, 7, BRASS, undefined, { cut: true });
  const loop: Paint = { a: (f) => { if (f.w > 6 && f.h > 6) f.clear(4, 4, f.w - 8, f.h - 8); } };
  for (const [sx] of SIDES) k.box('wind', -14 + sx * 6.5, 35.5, -4.6, 12, 13, 2.4, BRASS, loop, { cut: true, key: 'windloop' });
  k.bone('plate', 'body', 15, 38, 16);
  k.box('plate', 15.6, 32, 16, 1.8, 13, 13, BRASS, { l: (f) => { f.p('#7a5a24', 1, 1, f.w - 2, f.h - 2); f.p('#e2b85a', 0, 0, f.w, 1); f.glow('#ffb347', (f.w >> 1) - 2, 3, 4, 4).glow('#ffb347', (f.w >> 1) - 1, 6, 2, 5); }, r: (f) => { f.p('#7a5a24', 1, 1, f.w - 2, f.h - 2); f.p('#e2b85a', 0, 0, f.w, 1); f.glow('#ffb347', (f.w >> 1) - 2, 3, 4, 4).glow('#ffb347', (f.w >> 1) - 1, 6, 2, 5); } });
  // neck and head
  k.bone('neck', 'chest', 0, 48, -28).bone('head', 'neck', 0, 54, -32);
  k.box('neck', 0, 42, -31, 15, 15, 12, BRASS, { a: (f) => { for (let y = 1; y < f.h; y += 3) f.p('#a87a2c', 0, y, f.w, 1); } });
  k.box('neck', 0, 41, -33, 19, 4, 16, '#8c2f34', { a: (f) => f.p('#b8504c', 0, 0, f.w, 1), f: (f) => f.p('#e2b85a', f.w / 2 - 2, 0, 4, 4) }); // a collar and its bell
  k.box('head', 0, 46, -43, 28, 22, 21, COAT, {
    f: (f) => {
      f.p(DARK, 12, 0, 1, 6).p(DARK, 15, 0, 1, 6).p(DARK, 8, 0, 2, 4).p(DARK, 18, 0, 2, 4);
      for (const x of [3, 17]) { f.p('#2a1c18', x, 7, 8, 8); f.glow('#ffc44d', x + 1, 8, 6, 6).glow('#fff0b0', x + 1, 8, 2, 2).p('#1c1210', x + 3, 8, 2, 6); }
      f.p(CREAM, 6, 16, 16, 6);
    },
    s: (f) => { stripes(f, 2, 12); f.p(shade(FUR, 0.62), f.w - 2, 0, 1, f.h); }, t: (f) => { f.p(DARK, 6, 2, 3, 10).p(DARK, 12, 2, 4, 12).p(DARK, 19, 2, 3, 10); }, b: (f) => f.p(shade(FUR, 0.6), 2, 2, f.w - 4, 1),
  });
  k.box('head', 0, 47, -56, 14, 9, 7, tinCream, { f: (f) => { f.p('#c0504c', 5, 0, 4, 3).p('#5a2c26', 6, 3, 2, 4); f.p('#6b5a48', 1, 4).p('#6b5a48', 3, 5).p('#6b5a48', 12, 4).p('#6b5a48', 10, 5); } });
  for (const [sx] of SIDES) for (let i = 0; i < 3; i++) k.box('head', sx * 14, 49 + i * 2, -56, 15, 0.7, 0.7, '#d8d2c4', undefined, { rot: [0, sx * 0.25, sx * (i - 1) * 0.16], key: 'whisker' });
  // lids: brass shutters that come down over the lamps
  for (const [sx, S] of SIDES) { k.bone(`lid${S}`, 'head', sx * 7, 62.5, -54); k.box(`lid${S}`, sx * 7, 52.6, -54.2, 8.6, 9.6, 1.4, FUR, { f: (f) => { for (let y = 1; y < f.h; y += 2) f.p(shade(FUR, 0.7), 0, y, f.w, 1); } }, { key: 'lid' }); }
  k.bone('jaw', 'head', 0, 48, -46);
  k.box('jaw', 0, 43.6, -52, 12, 4, 13, tinCream, { t: (f) => f.p('#7a2c2c', 1, 1, f.w - 2, f.h - 2), f: (f) => { f.p('#ffffff', 1, 0, 2, 2).p('#ffffff', f.w - 3, 0, 2, 2); } });
  for (const [sx, S] of SIDES) { k.bone(`ear${S}`, 'head', sx * 9, 67, -42); k.box(`ear${S}`, sx * 9.4, 66, -42, 9, 5, 4, COAT, { f: (f) => f.p('#d99a86', 2, 0, 5, 5) }, { key: 'ear0' }).box(`ear${S}`, sx * 9.8, 71, -42, 6, 4, 3.4, COAT, { f: (f) => f.p('#d99a86', 2, 0, 2, 4) }, { key: 'ear1' }).box(`ear${S}`, sx * 10.2, 75, -42, 3, 3, 3, DARK, undefined, { key: 'ear2' }); }
  // legs: a brass ball at the shoulder, a shin, a soft-looking paw
  const leg = (n: string, x: number, z: number, w: number, parent: string): void => {
    k.bone(n, parent, x, 34, z).bone(`k${n}`, n, x, 17, z).bone(`p${n}`, `k${n}`, x, 4, z);
    k.box(n, x, 15, z, w, 22, w + 2, COAT, { s: (f) => { for (let y = 3; y < f.h - 5; y += 6) f.p(DARK, 0, y, f.w, 2); }, f: (f) => { for (let y = 3; y < f.h - 5; y += 6) f.p(DARK, 0, y, f.w, 2); } }, { key: `up${w}` });
    k.box(n, x, 14, z, w - 2, 5, w - 1, BRASS, undefined, { key: `joint${w}` });
    k.box(`k${n}`, x, 3, z, w - 3, 13, w - 2, IRON, { a: (f) => { f.p('#74717f', 1, 0, 1, f.h); for (let y = 2; y < f.h; y += 4) f.p('#c9983f', 2, y, f.w - 3, 1); } }, { key: `lo${w}` });
    k.box(`p${n}`, x, 0, z - 2.5, w + 1, 5, w + 6, tinCream, { f: (f) => { f.p('#c9b48c', 3, 2, 1, 3).p('#c9b48c', f.w - 4, 2, 1, 3); }, t: (f) => f.p(FUR, 0, f.h - 4, f.w, 4) }, { key: `paw${w}` });
  };
  leg('FL', -9, -22, 9, 'chest'); leg('FR', 9, -22, 9, 'chest'); leg('BL', -10, 22, 10, 'body'); leg('BR', 10, 22, 10, 'body');
  // the tail: links of a chain
  for (let i = 0; i < 6; i++) { const z = 29 + i * 9; k.bone(`tail${i}`, i ? `tail${i - 1}` : 'body', 0, 48, z); k.box(`tail${i}`, 0, 45.5 + i * 0.2, z + 4, 6.4 - i * 0.4, 6 - i * 0.4, 8.4, i % 2 ? DARK : COAT, undefined, { key: `t${i}` }).box(`tail${i}`, 0, 46.6, z + 8.4, 3, 3, 2, BRASS, undefined, { key: 'link' }); }
  return { legLen: 2 };
};
const tinCream: Coat = { base: CREAM, alt: '#dcc79c', rate: 0.15, noise: 0.06 };
