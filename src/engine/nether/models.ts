// Models of the tide lands' creatures, made with the mob kit (mobs/rig.ts):
// 16 pixels to a block, feet at 0, looking down -z.

import { SIDES, type Model } from '../mobs/parts';
import type { Coat, Face, Paint } from '../mobs/rig';

const HOT = '#ffb648', FIRE = '#ff7a22', CORE = '#fff0b0';
/** glowing cracks across a face */
const cracks = (n: number, col = FIRE) => (f: Face): void => {
  for (let i = 0; i < n; i++) { let x = (i * 5 + 2) % f.w, y = (i * 3 + 1) % f.h; for (let j = 0; j < 4 && y < f.h; j++) { f.glow(j === 1 ? HOT : col, x, y); if ((i + j) & 1) x++; else y++; } }
};
const grate = (f: Face): void => { for (let y = 1; y < f.h - 1; y += 2) f.glow(FIRE, 1, y, f.w - 2, 1); f.glow(HOT, f.w >> 1, 1, 1, f.h - 2); for (let x = 2; x < f.w - 1; x += 3) f.p('#241c1e', x, 0, 1, f.h); };

/** A lantern of wax that floats, its flame on top. */
export const lampwick: Model = (k) => {
  const wax: Coat = { base: '#e6d2a8', alt: '#d4bb8c', rate: 0.2, noise: 0.07, top: '#f6e8c6' }, iron: Coat = { base: '#4a4146', alt: '#392f35', rate: 0.3 };
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 8, 0);
  k.box('body', 0, 4, 0, 8, 8, 8, wax, {
    s: (f) => { f.p('#c9ad7a', 2, 0, 1, 5).p('#c9ad7a', 5, 0, 1, 3).p('#f3e3bb', 6, 0, 1, 6); },
    f: (f) => { f.p('#c9ad7a', 0, 0, 1, 4).p('#c9ad7a', 7, 0, 1, 6); f.pair(1, 3, { white: null, pupil: '#ff9a30', lid: '#d4bb8c', h: 2, w: 2, glow: true, brow: '#6a4c34' }); f.p('#5a3222', 2, 6, 4, 1).glow(HOT, 3, 6, 2, 1); },
    b: (f) => f.p('#c9ad7a', 3, 0, 1, 6),
  });
  k.box('body', 0, 2.6, 0, 9.4, 1.6, 9.4, iron).box('body', 0, 11.6, 0, 6, 1, 6, wax);
  for (const [sx, S] of SIDES) { k.bone(`arm${S}`, 'body', sx * 5, 7, 0); k.box(`arm${S}`, sx * 6, 5.4, 0, 2.4, 1.4, 1.4, iron).box(`arm${S}`, sx * 7, 2.4, 0, 1.4, 3.6, 1.4, iron).box(`arm${S}`, sx * 6, 1.8, -1, 1.2, 1.2, 2.6, iron); }
  k.bone('tail', 'body', 0, 2.6, 0); for (let i = 0; i < 3; i++) k.box('tail', 0, 1 - i * 1.7, 0, 2 - i * 0.4, 1.4, 2 - i * 0.4, iron);
  k.bone('wick', 'body', 0, 12.4, 0); k.box('wick', 0, 12.4, 0, 1, 2.6, 1, '#2a2024');
  k.bone('flame', 'wick', 0, 14, 0);
  k.box('flame', 0, 13.6, 0, 4, 3.4, 4, FIRE, { a: (f) => { f.glow(FIRE, 0, 0, f.w, f.h).glow(HOT, 1, 1, 2, 2); } }).box('flame', 0, 16.6, 0, 2.6, 3, 2.6, HOT, { a: (f) => { f.glow(HOT, 0, 0, f.w, f.h).glow(CORE, 1, 1, 1, 2); } }).box('flame', 0.4, 19.2, 0, 1.2, 2, 1.2, CORE, { a: (f) => { f.glow(CORE, 0, 0, f.w, f.h); } });
  return { legLen: 0.4, angry: true };
};

/** A crab under a dome of cooled rock; its belly is the soft part. */
export const shellcrab: Model = (k) => {
  const rock: Coat = { base: '#3b3036', alt: '#54434a', rate: 0.26, noise: 0.2, top: '#4a3c42' }, meat: Coat = { base: '#d8602a', alt: '#f08a40', rate: 0.25, noise: 0.12, belly: '#ffc27a', bellyUp: 0.4 };
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 5, 0);
  k.box('body', 0, 3, 0, 12, 4, 10, meat, { u: (f) => { for (let y = 1; y < f.h; y += 3) f.p('#f7a860', 1, y, f.w - 2, 1); f.glow('#ffd890', 5, 2, 2, 6); } });
  k.bone('shell', 'body', 0, 6, 0);
  k.box('shell', 0, 5.6, 0.6, 16, 3.6, 13, rock, { s: cracks(3), b: cracks(3) }).box('shell', 0, 9, 0.8, 12.6, 2.8, 10, rock, { a: cracks(2) }).box('shell', 0, 11.6, 1, 8, 1.8, 6, rock, { t: cracks(3, HOT) });
  for (const [x, z, h] of [[-5, 3, 3], [4, -2, 2.6], [1, 5, 3.4]]) k.box('shell', x, 10.4, z, 2, h, 2, rock);
  for (const [sx, S] of SIDES) {
    k.bone(`eye${S}`, 'body', sx * 2.4, 6, -5); k.box(`eye${S}`, sx * 2.4, 5.4, -5.6, 1.2, 3, 1.2, '#d8602a').box(`eye${S}`, sx * 2.4, 8, -5.8, 2, 2, 2, '#2a1c1e', { f: (f) => { f.glow('#ffe08a', 0, 0, 1, 1); } });
    k.bone(`claw${S}`, 'body', sx * 6, 5, -4, 0, sx * -0.3); k.box(`claw${S}`, sx * 7, 3.6, -6.4, 2.6, 2.6, 5, meat).box(`claw${S}`, sx * 7, 2.8, -11.4, sx < 0 ? 4 : 5.4, 4.6, 5.4, rock, { a: cracks(1) });
    k.bone(`nip${S}`, `claw${S}`, sx * 7, 6.4, -13); k.box(`nip${S}`, sx * 7, 6, -15.4, 3, 1.6, 4.4, rock).box(`claw${S}`, sx * 7, 3, -15.2, 3, 1.4, 4, rock);
    for (let i = 0; i < 3; i++) { const z = -2.4 + i * 3.4, id = `leg${S}${i}`; k.bone(id, 'body', sx * 5.6, 4.6, z, 0, 0, 0); k.box(id, sx * 8.2, 4, z, 5.4, 1.6, 1.8, meat, undefined, { rot: [0, 0, sx * 0.35], key: 'lg' }).box(id, sx * 11, 0, z, 1.5, 5, 1.5, rock, undefined, { key: 'ft' }); }
  }
  return { legLen: 0.35 };
};

/** Half ox, half stove: a firebox in its chest, a chimney on its back. */
export const hornstove: Model = (k) => {
  const iron: Coat = { base: '#4b4347', alt: '#3a3337', rate: 0.22, noise: 0.13, top: '#5c5256', belly: '#322b2f' }, horn: Coat = { base: '#d9c49c', alt: '#b89e74', rate: 0.2 };
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 14, 2);
  const rivets: Paint = { s: (f) => { for (let x = 1; x < f.w; x += 5) f.p('#7a6c70', x, 1).p('#7a6c70', x, f.h - 2); } };
  k.box('body', 0, 8, 2, 16, 14, 22, iron, { s: (f) => { rivets.s!(f); for (let y = 5; y < 11; y += 2) f.glow(FIRE, 9, y, 8, 1); f.p('#2a2226', 8, 4, 1, 8).p('#2a2226', 17, 4, 1, 8); } });
  k.box('body', 0, 21, -3, 13, 3.4, 11, iron, rivets).box('body', 4, 22, 7, 5, 6, 5, '#3a3337', { t: (f) => { f.glow(FIRE, 1, 1, 3, 3).glow(HOT, 2, 2, 1, 1); } }).box('body', 4, 27.6, 7, 6.4, 1.6, 6.4, '#5c5256');
  k.bone('head', 'body', 0, 17, -9);
  k.box('head', 0, 9, -13.4, 12, 11, 9, iron, { f: (f) => { f.pair(1, 2, { white: null, pupil: '#ffd060', lid: '#3a3337', h: 1, w: 2, glow: true }); }, s: rivets.s });
  k.box('head', 0, 7.4, -18.4, 9, 7, 3, '#352e32', { f: grate }).box('head', 0, 6.4, -17, 7, 1.6, 4, iron);
  for (const [sx] of SIDES) k.box('head', sx * 7.6, 16.4, -13, 5, 3.4, 3.4, horn, undefined, { key: 'h1' }).box('head', sx * 10.2, 17.2, -15.6, 3, 3, 7, horn, undefined, { key: 'h2' }).box('head', sx * 9.4, 19, -20, 2, 2, 4.4, '#f3e6c6', undefined, { key: 'h3' });
  for (const [end, z] of [['F', -5], ['B', 9]] as const) for (const [sx, S] of SIDES) { k.bone(`leg${end}${S}`, 'root', sx * 5, 9, z); k.box(`leg${end}${S}`, sx * 5, 2, z, 5.4, 7.4, 5.4, iron, undefined, { key: 'lg' }).box(`leg${end}${S}`, sx * 5, 0, z, 6.2, 2.2, 6.2, '#2a2327', undefined, { key: 'hf' }); }
  k.bone('tail', 'body', 0, 19, 13); k.box('tail', 0, 10, 13.8, 1.6, 9, 1.6, '#3a3337').box('tail', 0, 8, 13.8, 3, 3, 3, FIRE, { a: (f) => { f.glow(FIRE, 0, 0, f.w, f.h).glow(HOT, 1, 1); } });
  return { legLen: 0.55 };
};

/** A traveller in a soot-brown robe and a mask of charcoal, wares on the back. */
export const charcoal_trader: Model = (k) => {
  const robe: Coat = { base: '#7a4a34', alt: '#65392a', rate: 0.22, noise: 0.12, belly: '#573022' }, coal: Coat = { base: '#2c262b', alt: '#3d353b', rate: 0.3, noise: 0.16 }, pack: Coat = { base: '#a8854f', alt: '#8e6e3e', rate: 0.2 };
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 10, 0);
  for (const [sx, S] of SIDES) { k.bone(`leg${S}`, 'root', sx * 2, 9, 0); k.box(`leg${S}`, sx * 2, 0, 0, 3.4, 9, 3.6, '#4a3230', undefined, { key: 'lg' }); }
  k.box('body', 0, 6, 0, 9.4, 8, 6.4, robe, { a: (f) => { if (f.h > 4) f.p('#c99a4e', 0, f.h - 1, f.w, 1); } }).box('body', 0, 13, 0, 8.4, 9.4, 5, robe, { f: (f) => { f.p('#c99a4e', 3, 0, 2, 9).p('#3e2720', 0, 7, 8, 1); f.glow('#7ff0e0', 3, 7, 2, 1); } });
  k.bone('neck', 'body', 0, 22, 0).bone('head', 'neck', 0, 22, 0);
  k.box('head', 0, 22, 0, 7, 7.4, 7, coal, { f: (f) => { f.pair(1, 2, { white: null, pupil: '#ffb24a', lid: '#2c262b', h: 2, w: 1, glow: true }); f.p('#4c4248', 3, 1, 1, 5).p('#171317', 2, 5, 3, 1).glow(FIRE, 5, 6); } });
  k.box('head', 0, 21.6, 1, 8.6, 9.4, 7.4, robe, { f: (f) => { f.clear(1, 1, 7, 8); }, u: (f) => f.clear(1, 0, 7, 6) }, { cut: true }).box('head', 0, 29.6, 2.4, 4, 3, 4, robe).box('head', 0, 30, 5, 2, 2, 3, robe);
  k.bone('pack', 'body', 0, 20, 3);
  k.box('pack', 0, 12, 5.6, 9, 10, 5.6, pack, { b: (f) => { f.p('#6a4a28', 0, 3, 9, 1).p('#6a4a28', 4, 0, 1, 10); }, s: (f) => f.p('#6a4a28', 0, 3, 6, 1) }).box('pack', 0, 22, 5.6, 11, 3, 3, '#4f7f86', { a: (f) => { if (f.w > 6) { f.p('#2f5a62', 2, 0, 1, 3).p('#2f5a62', 8, 0, 1, 3); } } });
  k.box('pack', 5.4, 14, 6, 1.6, 4.4, 1.6, '#4fd8c4', { a: (f) => { f.glow('#7ff0e0', 0, 0, f.w, f.h); } }).box('pack', -5.2, 15, 6, 1.4, 3, 1.4, '#c99a4e');
  for (const [sx, S] of SIDES) { k.bone(`arm${S}`, 'body', sx * 5.4, 21, 0); k.box(`arm${S}`, sx * 5.6, 12.4, 0, 3, 9.4, 3.6, robe, undefined, { key: 'am' }).box(`arm${S}`, sx * 5.6, 10.6, 0, 2.4, 2, 2.6, coal, undefined, { key: 'hd' }); }
  k.box('armR', 5.6, 0.6, -2, 1.2, 26, 1.2, '#5e4028').box('armR', 5.6, 26, -2, 3, 3.6, 3, '#4fd8c4', { a: (f) => { f.glow('#5fe6d0', 0, 0, f.w, f.h).glow('#dffff8', 1, 1, 1, 2); } }).box('armR', 5.6, 29.4, -2, 3.6, 0.9, 3.6, '#c99a4e');
  return { legLen: 0.56 };
};

/** A tall lizard on wide, flat feet, at home on the lava. */
export const wavestrider: Model = (k) => {
  const skin: Coat = { base: '#2f6a70', alt: '#3d8486', rate: 0.26, noise: 0.14, top: '#1f4d56', belly: '#f0a060', bellyUp: 0.3 };
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 16, 0);
  k.box('body', 0, 12, 0, 10, 8, 20, skin, { s: (f) => { for (let x = 2; x < f.w; x += 4) f.glow('#ffb060', x, 4, 1, 1); }, t: (f) => { for (let y = 1; y < f.h; y += 3) f.p('#173c44', 3, y, 4, 1); } });
  k.box('body', 0, 19.6, 1, 8, 1.4, 9, '#8a5a34', { t: (f) => { f.p('#c99a4e', 0, 0, f.w, 1).p('#c99a4e', 0, f.h - 1, f.w, 1).p('#6a4226', 3, 2, 2, 5); } });
  for (let i = 0; i < 3; i++) k.box('body', 0, 20, 8 - i * 1.4 + (i > 1 ? -14 : 0), 1.2, 3 - i * 0.6, 2.4, '#f08a40');
  k.bone('neck', 'body', 0, 18, -9, 0.3); k.box('neck', 0, 15, -12, 5.6, 6, 8, skin).box('neck', 0, 18, -15, 5, 7, 5, skin);
  k.bone('head', 'neck', 0, 24, -15);
  k.box('head', 0, 22.4, -18, 6.6, 5.4, 9, skin, { s: (f) => { f.p('#10242a', 3, 1, 2, 2).glow('#ffe08a', 3, 1, 1, 1); f.p('#143238', 0, 4, 7, 1); }, f: (f) => f.p('#143238', 1, 1, 1, 1).p('#143238', 5, 1, 1, 1) });
  k.box('head', 0, 27, -14, 1.2, 4, 7, '#f08a40', { s: (f) => { f.clear(0, 0, 2, 2); f.p('#ffc27a', 3, 1, 1, 3); } }, { cut: true });
  for (const [end, z] of [['F', -7], ['B', 7]] as const) for (const [sx, S] of SIDES) {
    k.bone(`leg${end}${S}`, 'root', sx * 5, 15, z).bone(`knee${end}${S}`, `leg${end}${S}`, sx * 8, 9, z);
    k.box(`leg${end}${S}`, sx * 6.6, 8, z, 3, 8, 3.4, skin, undefined, { rot: [0, 0, sx * 0.4], key: 'th' }).box(`knee${end}${S}`, sx * 8.4, 1, z, 2, 8.6, 2, skin, undefined, { key: 'sh' }).box(`knee${end}${S}`, sx * 8.6, 0, z - 1, 8, 1.4, 9, '#f0a060', { t: (f) => { f.p('#c06a34', 2, 0, 1, 6).p('#c06a34', 5, 0, 1, 6); } }, { key: 'ft' });
  }
  k.bone('tail', 'body', 0, 17, 10, -0.1).bone('tail2', 'tail', 0, 16, 19); k.box('tail', 0, 14, 14.4, 5, 5, 9.4, skin).box('tail2', 0, 14.6, 23.6, 3, 3, 9, skin).box('tail2', 0, 15, 29.6, 5, 1.2, 5, '#f08a40');
  return { legLen: 0.95, babyHead: 1.3 };
};

/** Grey as cold ash, one ember alight at the tip of its tail. */
export const ash_fox: Model = (k) => {
  const ash: Coat = { base: '#8b8088', alt: '#a89da2', rate: 0.24, noise: 0.13, top: '#6a6068', belly: '#dccfc6', bellyUp: 0.32 };
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 7, 0);
  k.box('body', 0, 4.4, 0.4, 5.6, 5.4, 11, ash, { s: (f) => f.glow('#c65a26', 8, 1, 1, 1).glow('#c65a26', 4, 2, 1, 1) });
  k.bone('neck', 'body', 0, 8.4, -4.6).bone('head', 'neck', 0, 9, -5);
  k.box('head', 0, 6.8, -7.4, 6.8, 5.4, 5.2, ash, { f: (f) => { f.pair(0, 2, { white: null, pupil: '#ffa23a', lid: '#6a6068', h: 1, w: 2, glow: true }); f.p('#dccfc6', 2, 3, 3, 2); } }).box('head', 0, 6.8, -11, 2.8, 2.4, 3, '#dccfc6', { f: (f) => f.p('#221a1e', 1, 0, 1, 1) });
  for (const [sx, S] of SIDES) { k.bone(`ear${S}`, 'head', sx * 2.4, 12, -6.6); k.box(`ear${S}`, sx * 2.4, 11.8, -6.6, 2, 3.4, 1.2, '#4e444c', { f: (f) => f.p('#c65a26', 0, 1, 1, 2) }); }
  for (const [end, z] of [['F', -3.4], ['B', 4.4]] as const) for (const [sx, S] of SIDES) { k.bone(`leg${end}${S}`, 'root', sx * 1.8, 5, z); k.box(`leg${end}${S}`, sx * 1.8, 0, z, 1.8, 5.2, 1.8, '#4e444c', undefined, { key: 'lg' }); }
  k.bone('tail', 'body', 0, 8.6, 5.6, 0.35).bone('tail2', 'tail', 0, 9, 11); k.box('tail', 0, 6.6, 9, 4.2, 4.2, 6.6, ash).box('tail2', 0, 6.8, 14, 4.6, 4.6, 5, '#a8522a', { a: (f) => { f.glow(FIRE, 0, f.h > 3 ? 1 : 0, f.w, f.h > 3 ? 3 : 1, 0.7).glow(HOT, 1, 2, 2, 1); } }).box('tail2', 0, 7.8, 17.2, 2.6, 2.6, 2.4, HOT, { a: (f) => { f.glow(HOT, 0, 0, f.w, f.h).glow(CORE, 1, 1); } });
  return { legLen: 0.32 };
};

/** A whale in its own bones; its back is flat enough to stand on. Drawn at a
 *  small scale and stood up 2.4 times as large (folk.ts). */
export const WHALE_SCALE = 2.4;
export const bone_whale: Model = (k) => {
  const hide: Coat = { base: '#3a3f56', alt: '#4a5270', rate: 0.2, noise: 0.12, top: '#2c3046', belly: '#8d7f86', bellyUp: 0.35 }, bone: Coat = { base: '#e0d2b4', alt: '#c6b591', rate: 0.2, noise: 0.08 };
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 8, 0);
  k.box('body', 0, 0.6, 2, 21, 14.6, 34, hide, { s: (f) => { for (let x = 3; x < f.w; x += 7) f.glow('#ff9a48', x, 6, 2, 1).glow('#ff9a48', x + 2, 8, 1, 1); } });
  k.box('body', 0, 15, 2, 14, 1.4, 32, bone, { t: (f) => { for (let y = 3; y < f.h; y += 5) f.p('#a8946c', 0, y, f.w, 1); f.p('#f4ead0', 6, 0, 2, f.h); } });
  for (let i = 0; i < 5; i++) { const z = -11 + i * 6.4; for (const [sx] of SIDES) k.box('body', sx * 10.6, 3.4, z, 1.8, 12, 2.4, bone, undefined, { key: 'rib' }).box('body', sx * 9, 14, z, 5, 1.8, 2.4, bone, undefined, { key: 'rib2' }); }
  k.bone('head', 'body', 0, 8, -15);
  k.box('head', 0, 2, -22, 19, 13, 14, hide, { s: (f) => { f.p('#171a28', 3, 2, 4, 3).glow('#ffe39a', 4, 2, 2, 2); } }).box('head', 0, 13.6, -22, 15, 2.4, 13, bone, { t: (f) => { f.p('#a8946c', 7, 0, 1, f.h).p('#5a4a3a', 6, 8, 3, 2); } }).box('head', 0, 5, -29.6, 17, 9, 2.6, bone, { f: (f) => { for (let x = 1; x < f.w; x += 2) f.p('#6e5c48', x, 4, 1, 5); } });
  // a crown of old spines, and brows over the eyes
  for (const [sx] of SIDES) { k.box('head', sx * 7, 15, -17, 2.4, 6, 3, bone, undefined, { rot: [-0.4, 0, sx * 0.3], key: 'sp' }).box('head', sx * 4, 15.4, -17.6, 2, 4.4, 2.4, bone, undefined, { rot: [-0.4, 0, sx * 0.15], key: 'sp2' }).box('head', sx * 9.8, 11, -25, 1.6, 2.6, 7, bone, undefined, { key: 'br' }); }
  k.bone('jaw', 'head', 0, 3, -15); k.box('jaw', 0, -0.6, -21.6, 17, 3, 14.6, bone, { s: (f) => f.p('#6e5c48', 0, 0, f.w, 1) });
  for (const [sx, S] of SIDES) { k.bone(`fin${S}`, 'body', sx * 10, 4, -7, 0, 0, sx * -0.2); k.box(`fin${S}`, sx * 17, 3, -5, 14, 1.8, 8, hide, { t: (f) => { for (let x = 2; x < f.w; x += 3) f.p('#c6b591', x, 1, 1, f.h - 2); } }); }
  k.bone('tail', 'body', 0, 8, 19).bone('tail2', 'tail', 0, 8, 31);
  k.box('tail', 0, 2.6, 25, 14, 10.6, 13, hide).box('tail', 0, 13, 25, 8, 1.4, 12, bone).box('tail2', 0, 6, 36, 8, 6.4, 11, hide).box('tail2', 0, 12, 36, 5, 1.4, 10, bone).box('tail2', 0, 12, 45, 29, 2.2, 9, hide, { t: (f) => { f.p('#c6b591', 12, 0, 3, f.h); for (let x = 1; x < f.w; x += 4) f.p('#c6b591', x, 2, 1, f.h - 3); } });
  return { legLen: 0.5 };
};

/** The last of the forge's keepers: a door of a shield, a hammer behind it. */
export const forge_guard: Model = (k) => {
  const plate: Coat = { base: '#4f464a', alt: '#403739', rate: 0.2, noise: 0.12, top: '#6a5e60' }, brass: Coat = { base: '#b7813c', alt: '#96662c', rate: 0.22, noise: 0.1, top: '#d6a252' };
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 13, 0);
  for (const [sx, S] of SIDES) { k.bone(`leg${S}`, 'root', sx * 3, 13, 0); k.box(`leg${S}`, sx * 3, 2, 0, 4.4, 11, 4.8, plate, { f: (f) => f.p('#b7813c', 1, 4, 2, 2) }, { key: 'lg' }).box(`leg${S}`, sx * 3, 0, -0.6, 5.2, 2.4, 6.6, brass, undefined, { key: 'bt' }); }
  k.box('body', 0, 13, 0, 11, 12, 7, plate, { f: (f) => { f.p('#2a2226', 3, 3, 5, 6); for (let y = 4; y < 9; y += 2) f.glow(FIRE, 3, y, 5, 1); }, b: (f) => { f.p('#2a2226', 3, 2, 5, 5).glow(HOT, 4, 3, 3, 3).glow(CORE, 5, 4, 1, 1); } }).box('body', 0, 11.4, 0, 11.6, 2.2, 7.6, brass);
  k.bone('neck', 'body', 0, 25, 0).bone('head', 'neck', 0, 25, 0);
  k.box('head', 0, 25, 0, 7.6, 8, 7.6, plate, { f: (f) => { f.p('#17121a', 1, 3, 6, 2).glow('#ffcf6a', 1, 3, 2, 1).glow('#ffcf6a', 5, 3, 2, 1).p('#17121a', 3, 5, 2, 3); } }).box('head', 0, 32, 0, 8.4, 1.4, 8.4, brass).box('head', 0, 33, 0.6, 2, 3, 6, '#c9402a');
  for (const [sx, S] of SIDES) { k.bone(`arm${S}`, 'body', sx * 7.4, 23, 0); k.box(`arm${S}`, sx * 7.6, 11.6, 0, 3.6, 10, 4, plate, undefined, { key: 'am' }).box(`arm${S}`, sx * 7.8, 20.4, 0, 5.4, 4.8, 6, brass, undefined, { key: 'sh' }); }
  k.bone('shield', 'armL', -7.6, 14, -2);
  k.box('shield', -4.6, 5, -5, 13, 19, 1.8, plate, { f: (f) => { f.p('#b7813c', 0, 0, f.w, 1).p('#b7813c', 0, f.h - 1, f.w, 1).p('#b7813c', 0, 0, 1, f.h).p('#b7813c', f.w - 1, 0, 1, f.h).p('#d6a252', 5, 6, 3, 6).glow(FIRE, 6, 7, 1, 4); for (const y of [3, 15]) f.p('#d6a252', 2, y, 1, 1).p('#d6a252', 10, y, 1, 1); } });
  k.box('armR', 7.6, 10.6, -6, 1.6, 1.6, 16, '#6a4a30').box('armR', 7.6, 8, -15, 5, 7, 5, plate, { f: (f) => { f.glow(FIRE, 1, 2, 3, 3); } });
  return { legLen: 0.8 };
};
