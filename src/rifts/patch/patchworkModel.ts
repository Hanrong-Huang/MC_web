// The Patchwork: a big soft-hearted thing put together out of what the four
// left behind. Toy blocks of every colour for a body, a roof for a back, a
// clock in its chest and behind that a wheel for a heart; one eye a button, the
// other a lamp. A block is missing from its brow.
// (Pixels as in engine/mobs/rig.ts, drawn twice as large: 8 to a block. Head to
// -z, standing; patchwork.ts puts it down on all fours.)

import { shade, type Coat, type Face, type Paint } from '../../engine/mobs/rig';
import { SIDES, type Model } from '../../engine/mobs/parts';
import { tiles } from '../city/foeModels';

export const SCALE = 2;
const RED = '#c0442f', BLUE = '#3a7ab4', YELLOW = '#e0ab38', GREEN = '#5a9b52', PLUM = '#86558a', BARE = '#e2d4ba', FELT = '#4f7a4c', THREAD = '#f4ead2', INK = '#1d1f27', BRASS = '#c9983f';
const wood = (c: string): Coat => ({ base: c, alt: shade(c, 0.9), rate: 0.2, top: shade(c, 1.12), noise: 0.08 });
const SLATE: Coat = { base: '#46506a', alt: '#3a445c', rate: 0.25, noise: 0.12 }, RIDGE: Coat = { base: '#2f3846', alt: '#262e3a', rate: 0.2 };
const GOLD: Coat = { base: BRASS, alt: '#a87a2c', rate: 0.2, top: '#ecc776', noise: 0.1 }, IRON: Coat = { base: '#4a4853', alt: '#3c3a45', rate: 0.2, noise: 0.1 };

/** a face laid out of toy blocks, eight pixels each, in the colours given */
const blocks = (...cols: string[]): Paint => ({ a: (f) => {
  for (let y = 0, j = 0; y < f.h; y += 8, j++) for (let x = 0, i = 0; x < f.w; x += 8, i++) {
    const c = cols[(i * 3 + j * 5 + (i * j) % 3 + f.w) % cols.length];
    f.p(c, x, y, 8, 8).p(shade(c, 1.18), x, y, 8, 1).p(shade(c, 1.08), x, y, 1, 8).p(shade(c, 0.66), x, y + 7, 8, 1).p(shade(c, 0.76), x + 7, y, 1, 8);
    if ((i + j) % 3 === 0) f.p(shade(c, 1.1), x + 2, y + 3, 3, 1);
  }
} });
/** big stitches along the edges, where one thing was sewn to the next */
const sewn = (f: Face): void => { for (let x = 1; x < f.w - 1; x += 4) f.p(THREAD, x, 1, 2, 1).p(THREAD, x, f.h - 2, 2, 1); };
const both = (a: Paint, s: Paint): Paint => ({ ...s, a: (f) => { a.a!(f); s.a?.(f); } });

/** the clock in its chest: pale face, twelve marks, the two hands are bones of their own */
const dial = (f: Face): void => {
  const c = (f.w - 1) / 2, R = f.w / 2;
  for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) { const d = Math.hypot(x - c, y - c) / R; if (d > 1.02) f.clear(x, y); else if (d > 0.86) f.p(BRASS, x, y); else f.p(d > 0.8 ? shade(BARE, 0.8) : '#efe4cc', x, y); }
  for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283, r = R * 0.68; f.p(INK, Math.round(c + Math.sin(a) * r - (i % 3 ? 0 : 0.5)), Math.round(c - Math.cos(a) * r - (i % 3 ? 0 : 0.5)), i % 3 ? 1 : 2, i % 3 ? 1 : 2); }
};

export const patchworkModel: Model = (k) => {
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 20, 2);
  // hips of red and plum, a felt belly sewn on in front, a chest of all colours
  k.box('body', 0, 12, 2, 28, 16, 22, wood(RED), both(blocks(RED, PLUM, RED, '#a83c2c'), {}));
  k.bone('chest', 'body', 0, 28, 2);
  k.box('chest', 0, 27, 2, 34, 24, 24, wood(BLUE), both(blocks(BLUE, YELLOW, BLUE, GREEN, BARE), {}));
  k.box('body', 0, 11, -9.6, 20, 18, 2, wood(FELT), { a: (f) => { sewn(f); for (let y = 3; y < f.h - 3; y += 4) f.p(THREAD, 1, y, 1, 2).p(THREAD, f.w - 2, y, 1, 2); f.p('#e8b04a', 6, 7, 4, 4).p('#e8b04a', 12, 5, 3, 3); } });
  // behind the clock: a dark hollow, and the wheel that is its heart
  k.box('chest', 0, 30, -9.7, 18, 18, 1.4, '#17131a', { f: (f) => { for (let i = 0; i < 6; i++) f.p('#2c2028', i * 3 + 1, 0, 1, f.h); } });
  k.bone('heart', 'chest', 0, 39, -10.6);
  k.box('heart', 0, 34, -10.8, 10, 10, 1.6, GOLD, { f: (f) => { f.p('#7d5a22', 2, 2, 6, 6).glow('#ffcf6a', 3, 3, 4, 4).glow('#fff2c0', 4, 4, 2, 2); } });
  for (let i = 0; i < 4; i++) k.box('heart', 0, 32.4, -10.8, 3, 13.2, 1.2, GOLD, undefined, { rot: [0, 0, i * Math.PI / 4], key: 'tooth' });
  k.bone('dial', 'chest', 0, 48, -11);
  k.box('dial', 0, 29, -12, 20, 20, 1.6, GOLD, { f: dial, b: (f) => { for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) if (Math.hypot(x - 9.5, y - 9.5) > 10.2) f.clear(x, y); }, s: (f) => f.clear(0, 0, f.w, f.h), t: (f) => f.clear(0, 0, f.w, f.h), u: (f) => f.clear(0, 0, f.w, f.h) }, { cut: true });
  k.bone('hh', 'dial', 0, 39, -13); k.box('hh', 0, 38.6, -13.1, 1.6, 5.4, 0.6, INK);
  k.bone('mh', 'dial', 0, 39, -13.5); k.box('mh', 0, 38.6, -13.6, 1.2, 7.8, 0.6, RED);
  // a roof for a back, in steps, gilded at the eaves
  k.bone('shell', 'chest', 0, 38, 14);
  const tl = tiles('#46506a');
  k.box('shell', 0, 16, 16, 44, 40, 4, SLATE, { ...tl, a: (f) => { tl.a?.(f); for (let x = 1; x < f.w; x += 4) f.p('#c8973f', x, 0, 2, 1).p('#c8973f', x, f.h - 1, 2, 1); } });
  k.box('shell', 0, 20, 20, 34, 32, 4, SLATE, tl).box('shell', 0, 24, 24, 24, 24, 4, SLATE, tl).box('shell', 0, 28, 27.6, 13, 16, 3.6, SLATE, tl).box('shell', 0, 22, 30.4, 4, 28, 3.4, RIDGE);
  for (const [sx] of SIDES) for (const y of [16, 55]) k.box('shell', sx * 21.4, y - 1, 17.4, 5, 4, 6, SLATE, undefined, { rot: [0, 0, sx * 0.4], key: 'horn' });
  // the head, bowed; its top right corner was never put on
  k.bone('head', 'chest', 0, 51, -4);
  k.box('head', 0, 50, -10, 26, 14, 20, wood(BARE), both(blocks(BARE, BARE, '#d6c7aa'), { f: (f) => {
    // a button, sewn on crosswise; a lamp; a mouth of stitches, turned down
    f.p(INK, 3, 3, 7, 7).p('#33363f', 4, 2, 5, 9).p('#33363f', 2, 4, 9, 5).p('#4a4e5a', 4, 3, 4, 1).p(INK, 4, 4, 1, 1); f.p(THREAD, 5, 5).p(THREAD, 7, 7).p(THREAD, 7, 5).p(THREAD, 5, 7).p(THREAD, 6, 6);
    f.p('#5a3a1c', 16, 3, 8, 8).glow('#ffcf7a', 17, 4, 6, 6, 0.9).glow('#fff0c0', 18, 5, 3, 3); f.p('#5a3a1c', 20, 4, 1, 6);
    f.p(shade(BARE, 0.55), 2, 1, 8, 1).p(shade(BARE, 0.55), 1, 2, 2, 1).p(shade(BARE, 0.55), 16, 1, 8, 1).p(shade(BARE, 0.55), 23, 2, 2, 1);
    for (let i = 0; i < 5; i++) f.p('#7d2f26', 8 + i * 2, 12 + (i === 0 || i === 4 ? 1 : 0), 1, 2);
  }, s: (f) => sewn(f) }));
  k.box('head', -4.5, 64, -10, 17, 8, 20, wood(BARE), both(blocks(YELLOW, BARE, GREEN), {}));
  k.box('head', 8.6, 64, -5, 9, 8, 10, wood(PLUM), both(blocks(PLUM), {}));
  k.box('head', 8.6, 64, -15, 8, 0.8, 8, '#4a3a34'); // (where the last block goes)
  k.box('head', -14.4, 54, -8, 3, 7, 8, wood(RED), both(blocks(RED), {}), { key: 'ear' }).box('head', 14.4, 54, -8, 3, 7, 8, wood(BLUE), both(blocks(BLUE), {}), { key: 'ear2' });
  // the key in its side
  k.bone('key', 'chest', -17, 40, 4); k.box('key', -20, 39, 4, 6, 2.4, 2.4, IRON).box('key', -25, 35, 4, 4, 10, 3, GOLD, { l: (f) => f.p('#7d5a22', 1, 3, 1, 4) }).box('key', -25, 32, 4, 4, 3, 8, GOLD).box('key', -25, 45, 4, 4, 3, 8, GOLD);
  for (const [sx, S] of SIDES) {
    const left = sx < 0, A = left ? YELLOW : GREEN, B = left ? PLUM : RED;
    // a leg of blocks and a wheel for a foot; the other a spool
    k.bone(`leg${S}`, 'root', sx * 9, 16, 2);
    k.box(`leg${S}`, sx * 9, 5, 2, 11, 12, 13, wood(A), both(blocks(A, left ? BLUE : BARE), {}));
    k.box(`leg${S}`, sx * 9.4, 0, -0.6, 13, 6, 19, wood(B), both(blocks(B, shade(B, 1.12)), {}));
    // arms that don't match: one of building blocks, one a pencil in a felt mitten
    k.bone(`arm${S}`, 'chest', sx * 19, 47, 0);
    if (left) k.box('armL', -21, 30, 0, 9, 19, 9, wood(YELLOW), { a: (f) => { for (let x = 2; x < f.w; x += 3) f.p(shade(YELLOW, 0.82), x, 0, 1, f.h); f.p(BRASS, 0, 0, f.w, 2).p('#d9808c', 0, 0, f.w, 0); } });
    else k.box('armR', 21, 30, 0, 11, 19, 11, wood(BLUE), both(blocks(BLUE, RED), {}));
    k.bone(`fore${S}`, `arm${S}`, sx * 21, 31, 0);
    if (left) k.box('foreL', -21, 14, 0, 9, 18, 9, wood(YELLOW), { a: (f) => { for (let x = 2; x < f.w; x += 3) f.p(shade(YELLOW, 0.82), x, 0, 1, f.h); } }).box('foreL', -21, 3, -1, 14, 12, 14, wood(FELT), { a: (f) => { sewn(f); f.p(shade(FELT, 1.2), 2, 4, 3, 3); } });
    else k.box('foreR', 21, 14, 0, 12, 18, 12, wood(GREEN), both(blocks(GREEN, YELLOW, BARE), {})).box('foreR', 21, 1, -1, 16, 14, 16, wood(RED), both(blocks(RED, PLUM, BLUE, YELLOW), {}));
  }
  return { legLen: 1 };
};

/** The smallest block, once it has got up: also the pet (engine/pets). */
export const smallModel: Model = (k) => {
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 2, 0);
  k.box('body', 0, 2, 0, 8, 8, 8, wood('#e8b84c'), both(blocks('#e8b84c'), { f: (f) => { f.p(INK, 1, 2, 2, 3).p(INK, 5, 2, 2, 3).p('#ffffff', 1, 2).p('#ffffff', 5, 2).p('#c0442f', 3, 5, 2, 1).p('#f0a08c', 0, 5).p('#f0a08c', 7, 5); } }));
  for (const [sx, S] of SIDES) { k.bone(`leg${S}`, 'root', sx * 2, 2.4, 0); k.box(`leg${S}`, sx * 2, 0, -0.4, 2.4, 2.4, 3.2, wood(sx < 0 ? RED : BLUE), undefined, { key: `f${S}` }); }
  return { legLen: 0.2 };
};
