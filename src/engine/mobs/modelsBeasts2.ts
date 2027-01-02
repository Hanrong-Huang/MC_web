// The rest of the night, by the same rule as modelsBeasts.ts: one thing about each
// grown until it is the whole outline.
//
//   huodou    a black mastiff that eats fire: its tail is a slow match, and it is lit
//   fuzhu     a white deer under four horns of ice, each longer than itself
//   xiaoshao  a speck of a body on eight stilts taller than you
//   biqian    the coin spider: a copper coin that walks
//   hanba     the drought: a burnt stick of a man behind a wide bronze mask, calm, its eyes out on stalks
//   wuzhiqi   the river ape: a white head on a neck as long as the rest of it, and a broken chain
import { Face } from './rig';
import { Model, SIDES, beam } from './parts';
import { INK, ball, calm, strokes } from './modelsBeasts';

type P3 = [number, number, number];

// --- huodou -----------------------------------------------------------------------

/** The tail from root to tip: a length of slow match, up and over its back. */
export const FUSE: P3[] = [[0, 17, 10], [0, 20.4, 13], [0, 24.6, 14.6], [0, 29, 14.4], [0, 32.8, 12.2], [0, 35, 8.6], [0, 35.2, 4.6], [0, 33.6, 1], [0, 33.4, -2.6], [0, 35.6, -5.4]];
export const huodou: Model = (k) => {
  const coat = calm('#292321'), hair = '#4b403a', dark = calm('#171312'), fire = '#ff7a2a', lit = (n: number) => ({ a: (f: Face): void => { f.glow(fire, 0, 0, f.w, f.h, n); } });
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 11, 0);
  // a mastiff: all chest, thin behind
  k.box('body', 0, 8, -3.6, 12.4, 12, 10, coat, strokes(hair, 4)).box('body', 0, 18.6, -3, 9, 2.6, 9, coat, strokes(hair, 2)).box('body', 0, 9.6, 5.6, 8.6, 8.4, 10, coat, strokes(hair, 3));
  for (const [sx] of SIDES) for (const z of [2.6, 5, 7.4]) k.box('body', sx * 4.2, 11, z, 0.8, 4.4, 1, fire, lit(0.9), { key: `rib${z}` });
  for (const [n, x, z, w] of [['FL', 4, -5.4, 4], ['FR', -4, -5.4, 4], ['BL', 2.8, 8, 3.2], ['BR', -2.8, 8, 3.2]] as [string, number, number, number][]) { k.bone(`leg${n}`, 'root', x, 11, z); k.box(`leg${n}`, x, 1, z, w, 10, w, coat, undefined, { key: 'l' }).box(`leg${n}`, x, 0, z - 0.9, w + 1, 2.2, w + 2, dark, undefined, { key: 'p' }); }
  // head low, square and heavy, ears hanging, long jaws with the fire showing between them
  k.bone('neck', 'body', 0, 17, -8).bone('head', 'neck', 0, 17.6, -10).bone('jaw', 'head', 0, 15, -11.4);
  k.box('neck', 0, 11.4, -9, 8.6, 8.4, 5, coat, strokes(hair, 2));
  k.box('head', 0, 14, -13.4, 9.6, 8.6, 7.6, coat).box('head', 0, 14.8, -20, 6.2, 4.6, 7, coat, { f: (f) => f.p('#0c0a09', 1, 0, f.w - 2, 2) }).box('head', 0, 21, -15.6, 7.6, 1.8, 3.4, coat);
  for (const [sx] of SIDES) {
    k.box('head', sx * 5.7, 13.4, -12.6, 1.8, 8, 4.4, dark, undefined, { key: 'ear', rot: [0, 0, sx * 0.14] });
    k.box('head', sx * 2.9, 19, -17.4, 2.2, 1.4, 0.8, INK, { f: (f) => f.eyes(INK, (g) => g.glow('#ffb648', 0, 0, g.w, g.h, 1), (g) => g.p(hair, 0, 0, g.w, 1)) }, { key: `eye${sx}` });
    k.box('jaw', sx * 2.1, 13.6, -21.4, 1, 2.4, 1, calm('#e8dcc0'), undefined, { key: 'fang' });
  }
  k.box('jaw', 0, 11.2, -18.4, 5.8, 2.2, 8.4, coat, { t: (f) => f.glow(fire, 0, 0, f.w, f.h, 1), f: (f) => f.glow(fire, 1, 0, f.w - 2, 1, 1) }).box('jaw', 0, 13.3, -18.4, 4.6, 0.8, 7.4, fire, lit(1));
  // the match: thin cord, laid in two colours, a turn every pixel or two
  k.bone('tail', 'body', 0, 17, 10);
  for (let i = 1; i < FUSE.length; i++) {
    k.bone(`seg${i}`, 'tail', ...FUSE[i - 1]);
    const A = FUSE[i - 1], B = FUSE[i], at = (u: number): P3 => [0, A[1] + (B[1] - A[1]) * u, A[2] + (B[2] - A[2]) * u];
    for (let q = 0; q < 3; q++) beam(k, `seg${i}`, at(q / 3), at((q + 1) / 3), q % 2 === i % 2 ? 2 : 1.6, calm(q % 2 === i % 2 ? '#dcc592' : '#9a7a4a'), `s${q}`);
  }
  // no lamp: a spit of sparks
  const e = FUSE[FUSE.length - 1];
  k.bone('ember', 'tail', ...e);
  k.box('ember', e[0], e[1] - 1.1, e[2], 2.2, 2.2, 2.2, '#fff0b8', { a: (f) => f.glow('#fff0b8', 0, 0, f.w, f.h, 1) });
  for (const [i, r] of ([[0.3, 0, 0.5], [-0.5, 0.6, -0.9], [0.9, 0.3, 1.5], [1.5, 0, 0.2]] as P3[]).entries()) k.box('ember', e[0], e[1] - 3.4 + (i % 2), e[2], 0.7, 6.8 - (i % 2) * 2, 0.7, '#ff9a3a', { a: (f) => f.glow('#ff9a3a', 0, 0, f.w, f.h, 1) }, { key: `sp${i}`, rot: r });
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
  const burnt = calm('#3a2820', 0.08), split = '#1c120d', ash = '#6a5346';
  const crack = { a: (f: Face) => { let x = Math.floor(f.w / 2); for (let y = 0; y < f.h; y++) { f.p(split, x, y); if (y % 3 === 1) { x += y % 2 ? 1 : -1; f.p(split, x, y); } } } }, ribs = { f: (f: Face) => { for (let y = 1; y < f.h; y += 2) f.p(ash, 0, y, f.w, 1); } };
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 15, 0);
  for (const [sx, S] of SIDES) {
    k.bone(`leg${S}`, 'root', sx * 1.9, 15, 0).bone(`knee${S}`, `leg${S}`, sx * 1.9, 8, 0);
    k.box(`leg${S}`, sx * 1.9, 7.4, 0, 1.9, 8, 1.9, burnt, undefined, { key: 'l' }).box(`knee${S}`, sx * 1.9, 0.8, 0.2, 1.6, 7.4, 1.6, burnt, undefined, { key: 'k' }).box(`knee${S}`, sx * 1.9, 0, -1.4, 2, 1.2, 5, burnt, undefined, { key: 'f' });
    k.bone(`arm${S}`, 'body', sx * 4, 24, 0, 0, 0, sx * 0.1); k.box(`arm${S}`, sx * 4.4, 15.4, 0, 1.7, 9.6, 1.7, burnt, undefined, { key: 'a' }).box(`arm${S}`, sx * 4.4, 6.4, -0.3, 1.4, 9.4, 1.4, burnt, undefined, { key: 'b' });
    for (const q of [-0.8, 0.8]) k.box(`arm${S}`, sx * 4.4 + q, 3, -0.4, 0.7, 4, 0.7, burnt, undefined, { key: `n${q}` });
  }
  k.box('body', 0, 14.4, 0, 3.6, 5, 2.6, burnt, crack).box('body', 0, 18.6, -0.2, 6.6, 6.4, 3.6, burnt, ribs);
  // the face is an old bronze mask gone green, wide as a door. It is not angry. It only looks
  const bronze = calm('#6d9078', 0.05), deep = '#2f4a3e', rub = '#b99a4c', worn = (f: Face): void => { f.dots('#4f7461', Math.round(f.w * f.h / 12)).dots('#8fb196', Math.round(f.w * f.h / 26)); };
  k.bone('head', 'body', 0, 25, 0);
  k.box('head', 0, 23.4, -0.4, 4.6, 8, 4, burnt);
  k.box('head', 0, 25, -4, 12, 11.4, 2.6, bronze, { f: (f) => { worn(f); f.p(deep, 0, f.h - 3, f.w, 1); }, s: worn }).box('head', 0, 36, -3.8, 10, 1.4, 2.4, bronze).box('head', 0, 23.4, -3.8, 11, 2, 2.4, bronze);
  // a wide flat nose with rubbed gold still on it
  k.box('head', 0, 28.6, -5.8, 2, 4.4, 1.6, bronze).box('head', 0, 28, -6.2, 4, 1.6, 2, bronze, { f: (f) => f.p(rub, 0, 0, f.w, 1) });
  for (const [sx, S] of SIDES) {
    // the cheeks go back round the head; the mouth goes with them, one long thin line
    k.box('head', sx * 8.2, 25.6, -2.6, 6, 10.2, 2.4, bronze, { f: (f) => { worn(f); f.p(deep, 0, f.h - 4, f.w - 1, 1); }, s: worn, b: worn }, { key: 'cheek', rot: [0, sx * -0.5, 0] });
    // long level brows, raised; the ears are wings
    k.box('head', sx * 4.4, 34.4, -5.4, 6.8, 0.9, 0.8, calm(deep), undefined, { key: 'brow', rot: [0, 0, sx * -0.08] });
    k.box('head', sx * 13, 25.6, 0, 4.4, 11, 1.4, bronze, { f: (f) => { worn(f); f.p(deep, 1, 2, 1, f.h - 5).p(deep, 1, 2, f.w - 2, 1); }, b: worn }, { key: 'ear', rot: [0, sx * -0.35, sx * -0.12] }).box('head', sx * 14.2, 36.2, 0, 2.4, 2.4, 1.4, bronze, { f: worn, b: worn }, { key: 'ear2', rot: [0, sx * -0.35, sx * -0.12] });
    // and the eyes: two straight bronze stalks with a coal at the end of each
    k.bone(`orb${S}`, 'head', sx * 4.6, 31.4, -5);
    k.box(`orb${S}`, sx * 4.6, 29.6, -5.4, 5, 3.6, 1, calm(deep), undefined, { key: 'rim' }).box(`orb${S}`, sx * 4.6, 29.9, -10, 3, 3, 10, bronze, { s: (f) => { worn(f); f.p(rub, 0, 0, 1, f.h); } }).box(`orb${S}`, sx * 4.6, 30.1, -15.2, 2.6, 2.6, 0.6, calm('#1d2a24')).box(`orb${S}`, sx * 4.6, 30.8, -15.5, 1.2, 1.2, 0.5, '#ff7a24', { a: (f) => f.glow('#ff7a24', 0, 0, f.w, f.h, 1) });
  }
  return { legLen: 15 / 16 };
};

// --- wuzhiqi -----------------------------------------------------------------------

export const wuzhiqi: Model = (k) => {
  const pelt = calm('#3d766c'), wet = '#8ac2ae', throat = '#a9c4b0', white = calm('#dfe0d8', 0.05), shag = '#b4bdb8', bare = calm('#6d5148', 0.05), iron = calm('#59534e'), rust = '#8a4f2c';
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 7, 2);
  // an ape down on its knuckles, broad and low: in the water only its shoulders show
  k.box('body', 0, 4.6, 5, 10, 8, 9, pelt, strokes(wet, 2)).box('body', 0, 8, 2.4, 18, 8, 9, pelt, strokes(wet, 5)).box('body', 0, 14.6, 3.4, 12, 3, 7, pelt, strokes(wet, 3));
  for (const [sx, S] of SIDES) {
    k.bone(`leg${S}`, 'root', sx * 4, 6, 6); k.box(`leg${S}`, sx * 4.2, 1.2, 5.6, 4.4, 5.4, 5, pelt, undefined, { key: 'l' }).box(`leg${S}`, sx * 4.4, 0, 4, 5, 1.6, 8, bare, undefined, { key: 'f' });
    k.bone(`arm${S}`, 'body', sx * 9.4, 14.6, 0.6, 0.35, 0, sx * 0.3); k.box(`arm${S}`, sx * 10, 6, 0.4, 5, 10, 5, pelt, strokes(wet, 2), { key: 'a' }).box(`arm${S}`, sx * 10, -1.4, 0, 5.4, 8, 5.4, pelt, strokes(wet, 2), { key: 'b' }).box(`arm${S}`, sx * 10, -3, -1, 6.4, 2.8, 7, bare, undefined, { key: 'h' });
  }
  // the neck comes up out of the shoulders thick as a trunk and hangs its head over you
  const N: P3[] = [[0, 15, 1], [0, 20.4, 5.4], [0, 27, 8], [0, 34, 7.4], [0, 39.4, 3], [0, 40.4, -3]], W = [7.4, 6.2, 5.4, 5, 4.8];
  for (let i = 0; i < 5; i++) { k.bone(`neck${i}`, i ? `neck${i - 1}` : 'body', ...N[i]); beam(k, `neck${i}`, N[i], N[i + 1], W[i], pelt, 'n'); const D = Math.hypot(N[i + 1][1] - N[i][1], N[i + 1][2] - N[i][2]), ny = (N[i + 1][2] - N[i][2]) / D, nz = -(N[i + 1][1] - N[i][1]) / D; for (const u of [0.22, 0.55, 0.88]) k.box(`neck${i}`, 0, N[i][1] + (N[i + 1][1] - N[i][1]) * u + ny * W[i] * 0.42 - 0.8, N[i][2] + (N[i + 1][2] - N[i][2]) * u + nz * W[i] * 0.42, W[i] * 0.72, 1.6, 1.6, calm(throat), undefined, { key: `th${u}` }); const M: P3 = [0, (N[i][1] + N[i + 1][1]) / 2 + 1, (N[i][2] + N[i + 1][2]) / 2 + W[i] / 2]; k.box(`neck${i}`, M[0], M[1] - 3, M[2], 2.6, 6, 1.8, calm(wet), undefined, { key: 'mane', rot: [[0.6, 0.3, -0.1, -0.7, -1.3][i], 0, 0] }); }
  // the white hair of its head runs down the back of the neck and over the shoulders
  for (let i = 0; i < 5; i++) { const D = Math.hypot(N[i + 1][1] - N[i][1], N[i + 1][2] - N[i][2]), o = W[i] * 0.5 + 0.5, by = -(N[i + 1][2] - N[i][2]) / D * o, bz = (N[i + 1][1] - N[i][1]) / D * o; beam(k, `neck${i}`, [0, N[i][1] + by, N[i][2] + bz], [0, N[i + 1][1] + by, N[i + 1][2] + bz], 2.6 + (i === 0 ? 1.6 : i * 0.3), white, 'mane'); }
  k.box('body', 0, 16.6, 4.4, 14, 2, 7.4, white, strokes(shag, 4)); for (const [sx] of SIDES) k.box('body', sx * 7.6, 12.6, 4.6, 3, 5.4, 6, white, strokes(shag, 3), { key: `cape${sx}`, rot: [0, 0, sx * 0.2] });
  // what is left of the chain that held it to the river bed
  k.box('neck0', 0, 17.4, 3.6, 10, 2, 9.6, iron, { a: (f) => { for (let x = 0; x < f.w; x += 3) f.p(rust, x, 0, 1, f.h); } }, { rot: [0.42, 0, 0] });
  for (let i = 0; i < 4; i++) k.box('neck0', -3.4 - (i % 2) * 0.4, 14.2 - i * 2.8, -2.2 - i * 0.2, i % 2 ? 1 : 2.4, 3, i % 2 ? 2.4 : 1, iron, { a: (f) => { if (f.w > 1) f.p(rust, 0, 1, 1, 1); } }, { key: `ln${i}`, rot: [0, 0, i * 0.06] });
  // white head: long hair back off a tall brow, a bare dark face in it, eyes of gold
  k.bone('head', 'neck4', 0, 40.4, -3.4).bone('jaw', 'head', 0, 36.4, -5.4);
  k.box('head', 0, 36.6, -5.8, 11, 10.6, 8, white, strokes(shag, 4)).box('head', 0, 47.0, -4.4, 8.4, 2, 7, white, strokes(shag, 3)).box('head', 0, 38.0, -1.0, 9.4, 8, 4, white, strokes(shag, 4));
  k.box('head', 0, 37.4, -10.2, 7.6, 7.6, 1.4, bare).box('head', 0, 42.9, -11.0, 8.6, 1.8, 2.4, calm('#513a33')).box('head', 0, 36.8, -11.8, 6.2, 4, 2.8, calm('#836458', 0.04), { f: (f) => f.p('#2b1a16', 1, 0, 1, 1).p('#2b1a16', f.w - 2, 0, 1, 1).p('#3a2420', 0, f.h - 1, f.w, 1) });
  for (const [sx] of SIDES) k.box('head', sx * 2.2, 40.9, -11.3, 3, 2, 0.8, INK, { f: (f) => f.eyes(INK, (g) => g.glow('#ffc83a', 0, 0, g.w, g.h, 1)) }, { key: `eye${sx}` }).box('head', sx * 5.8, 33.6, -6.4, 2.2, 9, 4.6, white, strokes(shag, 2), { key: 'lock', rot: [0, 0, sx * -0.12] }).box('head', sx * 2.2, 35.2, -12.4, 0.9, 2.2, 0.9, calm('#fffaf0'), undefined, { key: 'fang' });
  k.box('jaw', 0, 34.8, -10.8, 5.6, 2, 4, bare, { t: (f) => f.p('#5c1710', 1, 1, f.w - 2, f.h - 2) }).box('jaw', 0, 31.4, -9.0, 5, 4, 3, white, strokes(shag, 2));
  return { legLen: 7 / 16 };
};
