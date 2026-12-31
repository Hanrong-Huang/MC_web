// The rest of the night, by the same rule as modelsBeasts.ts: one thing about each
// grown until it is the whole outline.
//
//   huodou    a black hound that eats fire: its tail is a fuse, and it is lit
//   fuzhu     a white deer under four horns of ice, each longer than itself
//   xiaoshao  a speck of a body on eight stilts taller than you
//   biqian    the coin spider: a copper coin that walks
//   hanba     the drought: a burnt stick of a man behind a wide gold mask, its eyes out on stalks
//   wuzhiqi   the river ape with a neck longer than the rest of it
import { Face } from './rig';
import { Model, SIDES, beam } from './parts';
import { INK, ball, calm, strokes } from './modelsBeasts';

type P3 = [number, number, number];

// --- huodou -----------------------------------------------------------------------

/** The tail from root to tip. */
export const FUSE: P3[] = [[0, 15, 8], [0, 19.6, 11.4], [0, 25, 12.6], [0, 30, 10.6], [0, 33, 6.4], [0, 33.4, 1.4], [0, 31, -2.6]];
export const huodou: Model = (k) => {
  const coat = calm('#2a2422'), hair = '#4a3f3a', cord = ['#d9c08a', '#a5854f'];
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 11, 0);
  k.box('body', 0, 9, -3.4, 8, 9, 8, coat, strokes(hair, 3)).box('body', 0, 10, 4, 6.4, 7, 9, coat, strokes(hair, 3)).box('body', 0, 15, -5, 5.4, 5, 5, coat);
  // what it ate shows between its ribs
  for (const [sx] of SIDES) for (const z of [-1.4, 1.2, 3.8]) k.box('body', sx * 3.4, 11, z, 1, 4, 1, '#ff7a2a', { a: (f) => f.glow('#ff7a2a', 0, 0, f.w, f.h, 0.9) }, { key: `rib${z}` });
  for (const [n, x, z] of [['FL', 2.6, -5], ['FR', -2.6, -5], ['BL', 2.4, 6.4], ['BR', -2.4, 6.4]] as [string, number, number][]) { k.bone(`leg${n}`, 'root', x, 11, z); k.box(`leg${n}`, x, 0.6, z, 2.6, 11.4, 2.8, coat, undefined, { key: 'l' }).box(`leg${n}`, x, 0, z - 0.8, 3, 1.6, 4.2, coat, undefined, { key: 'p' }); }
  k.bone('neck', 'body', 0, 18, -6).bone('head', 'neck', 0, 19, -7).bone('jaw', 'head', 0, 17.4, -8);
  k.box('head', 0, 17, -9.4, 6.6, 6, 6, coat).box('head', 0, 17.6, -14, 3.8, 3, 5, coat, { f: (f) => f.p('#0f0c0b', 1, 0, f.w - 2, 1) });
  for (const [sx] of SIDES) k.box('head', sx * 2.4, 22.6, -8, 2, 3.4, 1.4, coat, undefined, { key: 'ear', rot: [0, 0, sx * -0.2] }).box('head', sx * 1.9, 20, -12.6, 1.8, 1.4, 0.8, INK, { f: (f) => f.eyes(INK, (g) => g.glow('#ffb648', 0, 0, g.w, g.h, 1), (g) => g.p(hair, 0, 0, g.w, 1)) }, { key: `eye${sx}` });
  k.box('jaw', 0, 16, -13.4, 3.2, 1.6, 5.4, coat, { t: (f) => f.glow('#ff7a2a', 0, 1, f.w, f.h - 1, 0.8) });
  // the fuse, laid in two strands like any cord
  k.bone('tail', 'body', 0, 15, 8);
  for (let i = 1; i < FUSE.length; i++) { k.bone(`seg${i}`, 'tail', ...FUSE[i - 1]); beam(k, `seg${i}`, FUSE[i - 1], FUSE[i], i < 2 ? 3.4 : 2.8, calm(cord[i % 2]), 's'); }
  const e = FUSE[FUSE.length - 1];
  k.bone('ember', 'tail', ...e);
  k.box('ember', e[0], e[1] - 2.2, e[2], 4.4, 4.4, 4.4, '#ff8a30', { a: (f) => { f.glow('#ff8a30', 0, 0, f.w, f.h, 1); f.glow('#fff0b8', 1, 1, f.w - 2, f.h - 2, 1); } });
  k.box('ember', e[0], e[1] + 2, e[2], 2.2, 2.4, 2.2, '#ffc95a', { a: (f) => f.glow('#ffc95a', 0, 0, f.w, f.h, 1) });
  return { legLen: 11 / 16 };
};

// --- fuzhu --------------------------------------------------------------------------

export const fuzhu: Model = (k) => {
  const snow = calm('#dcdcd6', 0.04), dun = '#a9aeb2', hoof = calm('#3b454d'), ice = ['#9fd4e8', '#b7e0ee', '#d6f0f6', '#f2fcff'];
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 14, 0);
  k.box('body', 0, 12, 2, 7, 8, 14, snow, strokes(dun, 3)).box('body', 0, 12.6, -4, 6, 8.4, 5, snow).box('body', 0, 18, 9.4, 3, 3.4, 2, snow);
  for (const [n, x, z] of [['FL', 2.2, -4], ['FR', -2.2, -4], ['BL', 2.2, 7], ['BR', -2.2, 7]] as [string, number, number][]) { k.bone(`leg${n}`, 'root', x, 13, z); k.box(`leg${n}`, x, 2, z, 2.2, 11.4, 2.4, snow, undefined, { key: 'l' }).box(`leg${n}`, x, 0, z, 2.4, 2.2, 2.8, hoof, undefined, { key: 'p' }); }
  k.bone('neck', 'body', 0, 18, -5).bone('head', 'neck', 0, 26, -8).bone('jaw', 'head', 0, 25, -9);
  beam(k, 'neck', [0, 17, -4.6], [0, 26, -8], 4.4, snow);
  k.box('head', 0, 24.6, -10, 5, 5.4, 6, snow).box('head', 0, 24.8, -14.6, 3.2, 3.2, 4.4, snow, { f: (f) => f.p('#3b454d', 0, 0, f.w, 1) }).box('jaw', 0, 23.4, -13.6, 2.6, 1.4, 5, snow);
  for (const [sx] of SIDES) {
    k.box('head', sx * 2.6, 27, -11, 0.8, 1.8, 2, INK, { a: (f) => f.eyes(INK, (g) => g.glow('#7fe0ff', 0, 0, g.w, g.h, 1), (g) => g.p(dun, 0, 0, g.w, 1)) }, { key: `eye${sx}` }).box('head', sx * 4, 28, -8, 3.4, 1.4, 1.8, snow, undefined, { key: 'ear', rot: [0, 0, sx * -0.3] });
    // the horns: two swept up and out, two thrown wide and low; each a bent spear with one tine
    for (const [h, P] of ([[[1.4, 29.4, -8], [6.4, 36, -6], [9, 44, -8], [8, 52, -12]], [[2, 28.8, -7.6], [10, 32, -5], [17, 38, -7], [19, 46, -11]]] as P3[][]).entries()) {
      for (let i = 0; i < 3; i++) { const A = P[i], B = P[i + 1], q = (v: P3): P3 => [sx * v[0], v[1], v[2]]; beam(k, 'head', q(A), q(B), 3 - i * 0.7, { base: ice[i + 1] }, `h${h}${i}`); }
      const m = P[2]; beam(k, 'head', [sx * m[0], m[1] - 2, m[2]], [sx * (m[0] - (h ? 3.6 : 4)), m[1] + 4.6, m[2] - 4], 1.4, { base: ice[3] }, `t${h}`);
    }
  }
  // what it shoots, gathering between them
  k.bone('ember', 'head', 0, 38, -10);
  k.box('ember', 0, 35.6, -10, 4.8, 4.8, 4.8, '#58c8f0', { a: (f) => { f.glow('#58c8f0', 0, 0, f.w, f.h, 1); f.glow('#e6fbff', 1, 1, f.w - 2, f.h - 2, 1); } });
  return { legLen: 13 / 16 };
};

// --- xiaoshao ----------------------------------------------------------------------

export const xiaoshao: Model = (k) => {
  const husk = calm('#8a5a38'), stilt = calm('#3a2c25'), band = calm('#d9c79a');
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 10, 0).bone('head', 'body', 0, 9.6, -3).bone('abdomen', 'body', 0, 10, 2);
  k.box('body', 0, 7.6, 0, 5.8, 5, 6, husk).box('abdomen', 0, 6.6, 6, 7.4, 7.4, 8, husk, { t: (f) => f.p('#d9c79a', f.w / 2 - 1, 1, 2, f.h - 2) }).box('abdomen', 0, 7.6, 10.4, 4, 4, 3, husk);
  k.box('head', 0, 7, -4.4, 6.4, 5.4, 3.6, husk, { f: (f) => { f.glow('#ff4a2c', 0, 1, 2, 2, 1).glow('#ff4a2c', f.w - 2, 1, 2, 2, 1).glow('#ff4a2c', 2, 3, f.w - 4, 1, 1); } });
  for (const [sx] of SIDES) k.box('head', sx * 1.4, 4.4, -5.8, 1.2, 3.6, 1.2, calm('#efe4c6'), undefined, { key: 'fang' });
  // knees far above its own back, feet far out: it stands over you like a tent with no cloth
  const FAN: [P3, P3][] = [[[9, 27, -13], [15, 0, -23]], [[13, 31, -5], [23, 0, -9]], [[13, 31, 6], [23, 0, 10]], [[9, 27, 14], [15, 0, 24]]];
  for (const [i, [a, b]] of FAN.entries()) for (const [sx, S] of SIDES) {
    const z = -2.4 + i * 1.8, h: P3 = [sx * 2.4, 10, z], n: P3 = [sx * a[0], a[1], a[2]], f: P3 = [sx * b[0], b[1], b[2]], m: P3 = [(n[0] * 0.45 + f[0] * 0.55), (n[1] * 0.45 + f[1] * 0.55), (n[2] * 0.45 + f[2] * 0.55)];
    k.bone(`leg${i}${S}`, 'body', ...h).bone(`shin${i}${S}`, `leg${i}${S}`, ...n);
    beam(k, `leg${i}${S}`, h, n, 2, stilt, 'a'); beam(k, `shin${i}${S}`, n, m, 1.7, stilt, 'b'); beam(k, `shin${i}${S}`, m, f, 1.2, stilt, 'c');
    k.box(`shin${i}${S}`, n[0], n[1] - 1.4, n[2], 2.8, 2.8, 2.8, band, undefined, { key: 'kn' }).box(`shin${i}${S}`, m[0], m[1] - 1, m[2], 2, 2, 2, band, undefined, { key: 'an' });
  }
  return { legLen: 14 / 16 };
};

// --- biqian ------------------------------------------------------------------------

export const biqian: Model = (k) => {
  const copper = calm('#a8622c', 0.02), rim = calm('#eeb060', 0.03), groove = calm('#4a2712'), green = '#6f9a7c', dark = calm('#2c221d');
  const cy = 16.4, R = 13;
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 4, 0).bone('abdomen', 'body', 0, 4, 0, 0.12).bone('head', 'body', 0, cy, 0);
  // the coin, on edge and square to you: row by row round a square hole
  for (let y = -R + 1; y < R; y += 2) {
    const h = Math.round(Math.sqrt(R * R - y * y)), Y = cy + y - 1, rust = (f: Face): void => { f.dots(green, 1); };
    if (Math.abs(y) < 5) for (const [sx] of SIDES) k.box('abdomen', sx * (4 + (h - 4) / 2), Y, 0, h - 4, 2, 1.8, copper, { f: rust, b: rust }, { key: `r${y}${sx}` });
    else k.box('abdomen', 0, Y, 0, h * 2, 2, Math.abs(y) >= R - 1 ? 3 : 1.8, Math.abs(y) >= R - 1 ? rim : copper, { f: rust, b: rust }, { key: `r${y}` });
    if (Math.abs(y) < R - 1) for (const [sx] of SIDES) k.box('abdomen', sx * (h - 1.1), Y, 0, 2.3, 2, 3, rim, undefined, { key: `e${y}${sx}` });
  }
  for (const [x, y, w, h] of [[0, 4, 10.4, 1.4], [0, -5.4, 10.4, 1.4], [-4.6, -4, 1.4, 8], [4.6, -4, 1.4, 8]]) k.box('abdomen', x, cy + y, 0, w, h, 3, rim, undefined, { key: `l${x}${y}` });
  for (const [x, y] of [[0, 8], [0, -8.2], [-8.1, 0], [8.1, 0]]) k.box('abdomen', x, cy + y - (x ? 2.6 : 1), 0, x ? 2.2 : 5.2, x ? 5.2 : 2.2, 2.6, groove, undefined, { key: `m${x}${y}` });
  // and in the hole, something looking out
  k.box('head', 0, cy - 1.9, -0.6, 3.8, 3.8, 2.4, '#a8ff7a', { a: (f) => f.glow('#a8ff7a', 0, 0, f.w, f.h, 1) }).box('head', 0, cy - 1.5, -2, 1, 3, 0.6, INK).box('head', 0, cy - 4, 0.4, 1, 8, 0.8, dark, undefined, { key: 'stem' });
  k.box('body', 0, 2.6, 0, 6, 2.6, 5, dark);
  const FAN: [P3, P3][] = [[[6, 7, -6], [9, 0, -9]], [[9, 7.4, -2.4], [13, 0, -4]], [[9, 7.4, 2.4], [13, 0, 4]], [[6, 7, 6], [9, 0, 9]]];
  for (const [i, [a, b]] of FAN.entries()) for (const [sx, S] of SIDES) {
    const h: P3 = [sx * 2.4, 3.6, -2.1 + i * 1.4], n: P3 = [sx * a[0], a[1], a[2]], f: P3 = [sx * b[0], b[1], b[2]];
    k.bone(`leg${i}${S}`, 'body', ...h).bone(`shin${i}${S}`, `leg${i}${S}`, ...n);
    beam(k, `leg${i}${S}`, h, n, 1.5, dark, 'a'); beam(k, `shin${i}${S}`, n, f, 1.2, dark, 'b');
  }
  return { legLen: 6 / 16 };
};

// --- hanba -------------------------------------------------------------------------

export const hanba: Model = (k) => {
  const clay = calm('#5a3a2a', 0.08), split = '#2a1812';
  const crack = { a: (f: Face) => { let x = Math.floor(f.w / 2); for (let y = 0; y < f.h; y++) { f.p(split, x, y); if (y % 3 === 1) { x += y % 2 ? 1 : -1; f.p(split, x, y); } } } };
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 12, 0);
  for (const [sx, S] of SIDES) {
    k.bone(`leg${S}`, 'root', sx * 2, 12, 0).bone(`knee${S}`, `leg${S}`, sx * 2, 6.6, 0);
    k.box(`leg${S}`, sx * 2, 6, 0, 2.8, 6.4, 2.8, clay, undefined, { key: 'l' }).box(`knee${S}`, sx * 2, 0.8, 0.2, 2.2, 6, 2.2, clay, undefined, { key: 'k' }).box(`knee${S}`, sx * 2, 0, -1.2, 3, 1.4, 5.4, clay, undefined, { key: 'f' });
    k.bone(`arm${S}`, 'body', sx * 4.6, 20, 0, 0, 0, sx * 0.12); k.box(`arm${S}`, sx * 5, 13, 0, 2.2, 8, 2.2, clay, undefined, { key: 'a' }).box(`arm${S}`, sx * 5, 6.4, -0.3, 1.8, 7, 1.8, clay, undefined, { key: 'b' }).box(`arm${S}`, sx * 5, 3.6, -0.6, 2.8, 3.2, 2.4, calm(split), undefined, { key: 'h' });
  }
  k.box('body', 0, 11, 0, 5, 5, 3.6, clay, crack).box('body', 0, 15, -0.2, 8, 6.6, 4.8, clay, crack);
  // the face is an old bronze mask gone gold in the heat, far too wide for it, and its eyes stand out on stalks
  const gold = calm('#ad8a3a', 0.06), old = '#5a4420', cut = calm('#33281a'), green = '#5f8f78', worn = (f: Face): void => { f.dots(green, Math.round(f.w * f.h / 14)); };
  k.bone('head', 'body', 0, 21.4, 0);
  k.box('head', 0, 21.6, 0, 6, 10, 5, clay).box('head', 0, 22.6, -3.4, 19, 13, 3.4, gold, { s: worn, f: (f) => { worn(f); f.p(old, 0, 0, f.w, 1); f.p(old, 2, f.h - 4, 1, 1).p(old, 3, f.h - 3, f.w - 6, 1).p(old, f.w - 3, f.h - 4, 1, 1); } }).box('head', 0, 20.8, -3.2, 13, 2, 3, gold).box('head', 0, 35.4, -3.4, 12, 1.6, 3, gold);
  k.box('head', 0, 26.6, -5.8, 2.6, 5, 2, gold).box('head', 0, 26, -6.4, 4.6, 2, 2.6, gold);
  for (const [sx, S] of SIDES) {
    k.box('head', sx * 4.8, 32.4, -5.4, 7.4, 1.6, 1.6, cut, undefined, { key: 'brow', rot: [0, 0, sx * 0.16] });
    k.box('head', sx * 12.2, 24.4, -2.6, 5.6, 11, 1.6, gold, { b: worn, f: (f) => { worn(f); f.p(old, 1, 2, 1, f.h - 5).p(old, 1, 2, f.w - 2, 1); } }, { key: 'ear', rot: [0, sx * -0.5, sx * -0.22] });
    k.bone(`orb${S}`, 'head', sx * 4.8, 29.4, -5);
    k.box(`orb${S}`, sx * 4.8, 27.4, -9.6, 4, 4, 9, gold, { s: (f) => f.p(old, 2, 0, 1, f.h).dots(green, 2) }).box(`orb${S}`, sx * 4.8, 28.3, -14.2, 2.2, 2.2, 0.8, '#ff8a2c', { a: (f) => f.glow('#ff8a2c', 0, 0, f.w, f.h, 1) });
  }
  return { legLen: 12 / 16 };
};

// --- wuzhiqi -----------------------------------------------------------------------

export const wuzhiqi: Model = (k) => {
  const pelt = calm('#27443e'), throat = calm('#4d8f7c'), wet = '#58897a', white = calm('#e6e2d2'), skin = calm('#1f3833');
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 7, 2);
  // an ape down on its knuckles
  k.box('body', 0, 4.6, 4, 8.4, 8, 8, pelt, strokes(wet, 2)).box('body', 0, 9, 2, 17, 7, 8, pelt, strokes(wet, 4)).box('body', 0, 7, -2, 8, 7, 1.6, white).box('body', 0, 4.8, -1.6, 4.6, 3, 1.4, white);
  for (const [sx, S] of SIDES) {
    k.bone(`leg${S}`, 'root', sx * 3.4, 6, 5); k.box(`leg${S}`, sx * 3.6, 1.2, 4.6, 4, 5.4, 5, pelt, undefined, { key: 'l' }).box(`leg${S}`, sx * 3.8, 0, 3, 5, 1.6, 8, skin, undefined, { key: 'f' });
    k.bone(`arm${S}`, 'body', sx * 9, 14.6, 0.6, 0, 0, sx * 0.26); k.box(`arm${S}`, sx * 9.6, 7, 0.4, 4.4, 9, 4.6, pelt, strokes(wet, 2), { key: 'a' }).box(`arm${S}`, sx * 9.6, 1.4, 0, 4.8, 6.4, 4.8, pelt, undefined, { key: 'b' }).box(`arm${S}`, sx * 9.6, -0.6, -0.8, 5.4, 2.6, 6, skin, undefined, { key: 'h' });
  }
  // the neck: four lengths, each its own joint, white all down the throat
  const N: P3[] = [[0, 14.6, 0], [0, 20.6, 2], [0, 26.8, 1.8], [0, 32.4, -0.8], [0, 35.4, -5]];
  for (let i = 0; i < 4; i++) { k.bone(`neck${i}`, i ? `neck${i - 1}` : 'body', ...N[i]); beam(k, `neck${i}`, N[i], N[i + 1], 4.4 - i * 0.2, throat, 'n'); k.box(`neck${i}`, 0, N[i][1] - 0.4, N[i][2], 6.4 - i * 0.4, 2, 6.4 - i * 0.4, calm('#e6e2d2'), undefined, { key: 'ring' }); }
  // white head, tall brow, squashed nose, eyes of gold
  k.bone('head', 'neck3', 0, 35.4, -5).bone('jaw', 'head', 0, 31.2, -6);
  k.box('head', 0, 31.6, -7.4, 9.6, 9, 8, white).box('head', 0, 39.6, -6.6, 7, 2, 6, white).box('head', 0, 31.6, -11.8, 7, 4, 1.6, calm('#cfc3ac'), { f: (f) => f.p(INK, 2, 1, 1, 1).p(INK, f.w - 3, 1, 1, 1) });
  k.box('head', 0, 37.2, -11.6, 9.4, 1.4, 1.4, white);
  for (const [sx] of SIDES) k.box('head', sx * 2.4, 35.4, -11.4, 2.8, 2, 0.8, INK, { f: (f) => f.eyes(INK, (g) => g.glow('#ffc83a', 0, 0, g.w, g.h, 1).p(INK, 1, 0, 1, 1), (g) => g.p('#cfc3ac', 0, 0, g.w, 1)) }, { key: `eye${sx}` }).box('head', sx * 5.2, 34.2, -7.0, 1.6, 3.4, 2.6, calm('#cfc3ac'), undefined, { key: 'ear' }).box('head', sx * 2.2, 29.6, -11.6, 1, 2.4, 1, calm('#fffaf0'), undefined, { key: 'fang' });
  k.box('jaw', 0, 29.4, -8.8, 6.6, 2, 6, white, { t: (f) => f.p('#5c1710', 1, 1, f.w - 2, f.h - 2) });
  return { legLen: 7 / 16 };
};
