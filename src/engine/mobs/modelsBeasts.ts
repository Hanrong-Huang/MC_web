// Night beasts out of the old books. Each is a few big calm shapes in two or
// three colours, with one thing about it grown until it is the whole outline,
// so its shadow alone says which one is coming:
//
//   shanxiao  a mandrill's painted face as big as its chest, on one short leg
//   yu        a crossbow lying at the water's edge that turns out to be alive
//   gudiao    a crying infant's face under one great horn, on a bird
//   taisui    a round lump of flesh that is mostly one eye; cut it, and every
//             piece opens its own
import { Coat, Face, Kit, Paint } from './rig';
import { Model, SIDES, beam } from './parts';

export const INK = '#1b1613', BONE = '#dccb9e', RED = '#b8381f', AMBER = '#ffb648';

const rnd = (a: number, b: number): number => { let h = Math.imul(a + 11, 374761393) ^ Math.imul(b + 7, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
/** A calm hide: hardly any speckle, the light doing the work. */
export const calm = (base: string, noise = 0.05): Coat => ({ base, noise });
/** A few long strokes left by the knife, as in a woodcut: never a pattern. */
export const strokes = (col: string, n = 3, from = 0.15, to = 0.85): Paint => ({ s: (f) => put(f, col, n, from, to), b: (f) => put(f, col, n, from, to), f: (f) => put(f, col, n, from, to) });
function put(f: Face, col: string, n: number, from: number, to: number): void {
  for (let i = 0; i < n; i++) { const x = Math.floor((i + 0.2 + rnd(i, f.w) * 0.6) / n * f.w), a = f.h * (from + rnd(i, 3) * 0.25), b = f.h * (to - rnd(i, 4) * 0.3); if (b > a + 1) f.p(col, x, a, 1, b - a); }
}
const all = (col: string) => (f: Face): void => { f.p(col, 0, 0, f.w, f.h); };
/** A ball of blocks: three bars through one another round a cube. */
export function ball(k: Kit, bone: string, x: number, y: number, z: number, r: number, c: Coat, paint?: Paint): void {
  for (const [w, h, d] of [[2, 1.1, 1.1], [1.1, 2, 1.1], [1.1, 1.1, 2], [1.84, 1.5, 1.24], [1.24, 1.84, 1.5], [1.5, 1.24, 1.84], [1.6, 1.6, 1.6]]) k.box(bone, x, y - h * r / 2, z, w * r, h * r, d * r, c, paint);
}

// --- shanxiao ------------------------------------------------------------------

/** A mandrill's face, all of it standing out: red down the middle, ribbed blue either side,
 *  white whiskers, a yellow beard. `y` is the chin, `z` the front of the skull. */
function mandrill(k: Kit, y: number, z: number, m: number, fur: Coat): void {
  const blue = '#3f7fa6', rib = '#9cc9d6', B = (x: number, dy: number, dz: number, w: number, h: number, d: number, c: Coat, paint?: Paint, key?: string, rot?: [number, number, number]): void => { k.box('head', x * m, y + dy * m, z + dz * m, w * m, h * m, d * m, c, paint, { key, rot }); };
  B(0, 1, 2, 13, 14, 7, fur);
  for (const [sx] of SIDES) {
    for (const [q, h] of [6.4, 7.4, 5.6].entries()) B(sx * (5.6 + q * 0.7), 2.6 - q * 0.9 + (q === 1 ? 1.6 : q * 1.8), -1.4 + q * 2, 2.2, h, 2.4, calm(['#efe6cc', '#dfd2b0', '#c4b48f'][q]), undefined, `wh${q}`, [-0.16 * q, 0, sx * (-0.1 - q * 0.12)]); // whiskers in tufts
    B(sx * 3.1, 2.6, -3.4, 3.3, 6.6, 5, calm(blue), { a: (f) => { f.glow(blue, 0, 0, f.w, f.h, 0.25); for (let q = 1; q < f.h; q += 3) f.glow(rib, 0, q, f.w, 1, 0.25); } }, 'chk');
    B(sx * 3.2, 9.5, -4.2, 3, 1.9, 4, calm(INK), { f: (f) => { f.eyes(INK, (g) => g.glow('#ffb63a', 0, 0, g.w, g.h, 1).p(INK, sx < 0 ? 1 : g.w - 2, 0, 1, g.h), (g) => g.p('#6b5236', 0, 0, g.w, 1)); } }, `eye${sx}`);
  }
  B(0, 11.4, -2.6, 9.6, 1.6, 4, fur); // one heavy brow
  for (const [sx] of SIDES) B(sx * 2.7, 2, -6.4, 2.6, 4.2, 6, calm(blue), { a: (f) => { f.glow(blue, 0, 0, f.w, f.h, 0.25); for (let q = 1; q < f.h; q += 3) f.glow(rib, 0, q, f.w, 1, 0.25); } }, 'muz');
  B(0, 3.6, -4.1, 2.8, 8, 5, calm('#c23a20'), { a: (f) => f.glow('#c23a20', 0, 0, f.w, f.h, 0.6) }, 'n1');
  B(0, 2, -8.2, 4.8, 3.2, 8, calm('#d8472a'), { a: (f) => f.glow('#d8472a', 0, 0, f.w, f.h, 0.6), f: (f) => { f.glow('#d8472a', 0, 0, f.w, f.h, 0.6); f.p('#4a120a', 1, f.h - 2, 1, 1).p('#4a120a', f.w - 2, f.h - 2, 1, 1); } }, 'n2');
  k.bone('jaw', 'head', 0, y + 1 * m, z + 2 * m);
  k.box('head', 0, y + 0.4 * m, z - 5 * m, 7 * m, 2 * m, 8 * m, calm('#3a120c'));
  k.box('jaw', 0, y - 1.6 * m, z - 5 * m, 6.4 * m, 2 * m, 8 * m, calm('#c9983f')).box('jaw', 0, y - 3.8 * m, z - 5.4 * m, 4.6 * m, 2.8 * m, 5 * m, calm('#d9a746'));
  for (const [sx] of SIDES) k.box('head', sx * 2.7 * m, y - 1.6 * m, z - 9 * m, 1.1 * m, 3.4 * m, 1.1 * m, calm('#f0e6cb'), undefined, { key: 'fang' });
}

export const shanxiao: Model = (k) => {
  const fur = calm('#54452f'), line = '#7f6a48', skin = calm('#2b221c');
  const hip = 12, m = 1.2;
  k.bone('root', null, 0, 0, 0).bone('leg', 'root', 0, hip + 1, 0.6).bone('knee', 'leg', 0, hip / 2 + 1, 0).bone('foot', 'knee', 0, 2, 0);
  // one short thick leg, straight under the middle of it
  k.box('leg', 0, hip / 2, 0.8, 7.4, hip / 2 + 3, 7, fur, strokes(line, 2)).box('knee', 0, 1.6, 0.6, 6, hip / 2, 6, fur, strokes(line, 2)).box('foot', 0, 0, -1, 8, 2.4, 9.4, skin);
  for (const x of [-2.8, 0, 2.8]) k.box('foot', x, 0, -6.4, 2, 1.8, 2.4, skin, undefined, { key: 'toe' });
  k.bone('body', 'root', 0, hip, 0.6);
  k.box('body', 0, 10, 2.6, 12, 12, 10, fur, strokes(line, 3)).box('body', 0, 17, 3.6, 20, 9.4, 12, fur, strokes(line, 4)).box('body', 0, 24, 5, 14, 4, 9, fur, strokes(line, 3));
  const hy = 16.6, hz = -6;
  k.bone('head', 'body', 0, hy + 6, hz + 4);
  mandrill(k, hy, hz, m, fur);
  // a mane swept back off the brow into one ragged crest
  k.box('head', 0, hy + 14.4 * m, hz + 2.6 * m, 9.4 * m, 2.4 * m, 7 * m, fur, strokes(line, 3)).box('head', 0, hy + 16.2 * m, hz + 3.6 * m, 5 * m, 2 * m, 6 * m, fur);
  for (const [i, x] of [0, -3.6, 3.6].entries()) k.box('head', x * m, hy + (7 - i * 0.4) * m, hz + 6 * m, 3.4 * m, 8.4 * m, 2.6 * m, fur, undefined, { key: `h${i}`, rot: [0.16, 0, x * -0.04] });
  const sh = [11.4, 25], L = 12;
  for (const [sx, S] of SIDES) {
    k.bone(`arm${S}`, 'body', sx * sh[0], sh[1], 2, 0, 0, sx * 0.1).bone(`fore${S}`, `arm${S}`, sx * (sh[0] + 1), sh[1] - L, 2);
    k.box(`arm${S}`, sx * (sh[0] + 1), sh[1] - L, 2, 5, L + 2, 5, fur, strokes(line, 2), { key: 'ua' }).box(`fore${S}`, sx * (sh[0] + 1), sh[1] - L * 2 + 1, 1.8, 5.8, L, 5.8, fur, strokes(line, 2), { key: 'fa' });
    k.box(`fore${S}`, sx * (sh[0] + 1), sh[1] - L * 2 - 2.4, 1.2, 5.4, 4, 5.6, skin, undefined, { key: 'fist' });
  }
  return { legLen: hip / 16 };
};

// --- yu --------------------------------------------------------------------------

/** `ice`: the one from the snow, its bow hung with icicles and a splinter of ice for a bolt. */
const yuOf = (ice: boolean): Model => (k) => {
  const shell = calm(ice ? '#51697c' : '#25404a'), rim = ice ? '#b9d3df' : '#5f8a8c', horn = calm(ice ? '#e4f0f3' : BONE), dark = ice ? '#7fb0c8' : '#a48c5a', limb = calm(ice ? '#8fa9b8' : '#4f7f80');
  const bolt = ice ? '#58c8f0' : AMBER, core = ice ? '#e6fbff' : '#fff0b8', bow = ice ? ['#e4f0f3', '#d2e6ee', '#bcdae6', '#a2cadc', dark] : [BONE, BONE, BONE, '#cdb988', dark];
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 8, 6);
  // the stock: one long back, stepped to a ridge, a groove down it for the bolt
  k.box('body', 0, 6, 3, 8, 4.4, 30, shell, { s: (f) => { for (let x = 4; x < f.w; x += 6) f.p(rim, x, 0, 1, f.h - 1); } });
  k.box('body', 0, 10, 8, 5.6, 2.6, 20, shell, { s: (f) => f.p(rim, 0, 0, f.w, 1), t: (f) => f.p(rim, 0, 0, 1, f.h).p(rim, f.w - 1, 0, 1, f.h) });
  k.box('body', 0, 12.4, 13, 3.4, 3.6, 3, horn).box('body', 0, 7, 20, 4, 3, 8, shell).box('body', 0, 7.6, 25.6, 2, 2, 5, shell); // the nut that holds the string; a tail for a grip
  // the head is only where the stock ends: no eyes, a slot of a mouth
  k.bone('neck', 'body', 0, 8, -9).bone('head', 'neck', 0, 8, -10).bone('jaw', 'head', 0, 7, -10);
  k.box('head', 0, 6.4, -14, 6.4, 4.6, 7, shell, { f: (f) => f.p(INK, 1, 2, f.w - 2, 2), t: (f) => f.p(rim, 0, 0, 1, f.h).p(rim, f.w - 1, 0, 1, f.h) });
  k.box('jaw', 0, 4.8, -13.6, 5.4, 1.6, 6.6, limb);
  for (const x of [-2, -0.7, 0.7, 2]) k.box('jaw', x, 6, -16.6, 0.8, 1.4, 0.8, horn, undefined, { key: 'tooth' });
  // the bow: two horns from its shoulders, wider than a man is tall
  for (const [sx, S] of SIDES) {
    k.bone(`bow${S}`, 'body', sx * 3, 9, -9);
    let q: [number, number, number] = [sx * 1, 9.4, -12];
    for (const [i, p] of ([[7, 9.4, -15], [13.4, 9.8, -14.4], [19, 10.6, -10.6], [23, 12, -4.6], [24.6, 13.6, 1]] as [number, number, number][]).entries()) { const e: [number, number, number] = [sx * p[0], p[1], p[2]]; beam(k, `bow${S}`, q, e, [3.6, 3.2, 2.7, 2.1, 1.5][i], calm(bow[i]), `b${i}`); q = e; }
if (ice) for (const [i, [x, y, z, h]] of ([[9, 9, -14.8, 11], [16, 9.6, -12.6, 13], [22.4, 11.6, -6, 9]] as [number, number, number, number][]).entries()) k.box(`bow${S}`, sx * x, y - h * 0.5, z, 3, h * 0.55, 3, calm('#c6e2ec'), undefined, { key: `ic${i}` }).box(`bow${S}`, sx * x, y - h * 0.95, z, 1.5, h * 0.5, 1.5, calm('#eaf7fa'), undefined, { key: `it${i}` });
    k.bone(`str${S}`, `bow${S}`, sx * 24, 13, -1);
    beam(k, `str${S}`, [sx * 24, 13, -1], [sx * 0.6, 14.6, 12], 0.9, { base: '#fff4d6' }, 'st');
    // two thin legs before, folded like a cricket's
    k.bone(`leg${S}`, 'root', sx * 4, 7, -2).bone(`knee${S}`, `leg${S}`, sx * 11, 12, 1);
    beam(k, `leg${S}`, [sx * 3.4, 7, -2], [sx * 11, 12.6, 1], 3, limb, 'th'); beam(k, `knee${S}`, [sx * 11, 12.6, 1], [sx * 14, 0.8, -2], 2, limb, 'sh');
    k.box(`knee${S}`, sx * 14.2, 0, -3.6, 2.2, 1.2, 5, limb, undefined, { key: 'ft' });
  }
  k.bone('legB', 'root', 0, 7, 17).bone('kneeB', 'legB', 0, 11, 22); // and one behind
  beam(k, 'legB', [0, 7, 17], [0, 11, 22], 3, limb); beam(k, 'kneeB', [0, 11, 22], [0, 0.8, 26], 2, limb); k.box('kneeB', 0, 0, 27, 2.2, 1.2, 5, limb);
  // a ridge of ice standing up along its back, the biggest at the shoulder
  if (ice) for (const [i, [z, h, x, q]] of ([[2, 15, 3, 0.3], [7, 20, -2.6, -0.22], [13, 15, 2.4, 0.26], [18.6, 11, -1.6, -0.24]] as [number, number, number, number][]).entries()) k.box('body', x, 8, z, 5 - i * 0.5, h * 0.7, 5 - i * 0.5, calm('#a9d3e4'), undefined, { key: `cr${i}`, rot: [0.18, 0.5, -q] }).box('body', x + q * h * 0.5, 8 + h * 0.55, z + 1.4, 2.8, h * 0.55, 2.8, calm('#e2f3f8'), undefined, { key: `ct${i}`, rot: [0.18, 0.5, -q] });
  // the bolt: a gob of wet sand it has been keeping warm
  k.bone('throat', 'body', 0, 13.6, -8);
  k.box('throat', 0, 12.8, -1, 1.4, 1.4, 25, { base: '#cdb988' });
  k.bone('ember', 'throat', 0, 13.5, -16);
  k.box('ember', 0, 11.7, -16, 3.6, 3.6, 5, bolt, { a: (f) => { f.glow(bolt, 0, 0, f.w, f.h, 1); f.glow(core, 1, 1, f.w - 2, f.h - 2, 1); } });
  return { legLen: 7 / 16 };
};
export const yu = yuOf(false), bingyu = yuOf(true);

// --- gudiao ------------------------------------------------------------------------

export const gudiao: Model = (k) => {
  const dark = calm('#2f2420'), quill = '#5a463a';
  k.bone('root', null, 0, 5, 0).bone('body', 'root', 0, 5, 0);
  k.box('body', 0, 1.4, 1, 8, 7, 13, dark, strokes(quill, 4)).box('body', 0, 2, 0, 9.4, 5, 8, dark);
  k.bone('tail', 'body', 0, 5, 7).bone('tail2', 'tail', 0, 5, 10);
  k.box('tail', 0, 4, 9, 7, 2, 6, dark).box('tail2', 0, 4.2, 15, 9.6, 1.4, 8, dark, { t: (f) => { for (const x of [3, 6]) f.p(quill, x, 0, 1, f.h); }, u: (f) => f.p('#8f7a5a', 0, f.h - 2, f.w, 2) });
  // the head: an infant's, far too big, screwed up and howling
  k.bone('neck', 'body', 0, 6, -5).bone('head', 'neck', 0, 9, -7);
  k.box('neck', 0, 4, -6, 8, 6, 4, dark);
  // an old carved mask: sunk eyes screwed shut, a mouth that is nothing but a hole
  const ivory = calm('#cdb78c', 0.04), hollow = calm('#3a120c'), groove = '#6e5636';
  // all forehead above, all mouth below
  k.box('head', 0, 8.4, -11.6, 13, 9.6, 9.6, ivory, { f: (f) => {
    f.glow('#cdb78c', 0, 0, f.w, f.h, 0.3);
    for (const m of [0, 1]) { const X = (x: number, n: number): number => (m ? f.w - x - n : x); f.p(groove, X(1, 4), 5, 4, 3).p(INK, X(4, 1), 5, 1, 1).p(INK, X(2, 2), 6, 2, 1).glow('#bfe0e6', X(1, 2), 7, 2, 1, 0.9); }
    f.p(groove, 6, 2, 1, 2);
  } }).box('head', 0, 10, -11, 15, 6.4, 8.4, ivory).box('head', 0, 17.8, -11, 10, 1.8, 8, ivory);
  for (const [sx] of SIDES) k.box('head', sx * 3.2, 13.6, -16.8, 4.2, 1.5, 1, ivory, undefined, { key: 'brow', rot: [0, 0, sx * -0.42] }).box('head', sx * 4.6, 3.4, -11.6, 3, 6.6, 8.6, ivory, { f: (f) => f.p(groove, sx < 0 ? f.w - 1 : 0, 0, 1, 4) }, { key: `chk${sx}` }).box('head', sx * 7.8, 9.6, -9.6, 1.8, 4, 3, ivory, undefined, { key: 'ear' });
  k.box('head', 0, 2.8, -11, 6.6, 6, 7.4, hollow, { f: (f) => f.p(INK, 1, 1, f.w - 2, f.h - 1) });
  k.box('head', 0, 7.6, -15.8, 3, 2, 1.4, ivory); // a button of a nose
  k.bone('jaw', 'head', 0, 3.6, -7).box('jaw', 0, 1.6, -11.6, 7.2, 2.4, 8, ivory, { t: (f) => f.p('#7d2413', 1, 1, f.w - 2, f.h - 1) });
  // one horn, out of the middle of the forehead
  let q: [number, number, number] = [0, 17, -12.4];
  for (const [i, p] of ([[0, 20.4, -15.6], [0, 23.6, -19.2], [0, 27.6, -21.6], [0, 31.8, -22], [0, 35.6, -20]] as [number, number, number][]).entries()) { beam(k, 'head', q, p, 5.8 - i * 1.15, calm(['#4a3a2c', '#5f4c38', '#7d6847', '#a98f5e', '#e6d8ae'][i]), `h${i}`); q = p; }
  // wings: a broad arm and four great feathers
  for (const [sx, S] of SIDES) {
    k.bone(`wing${S}`, 'body', sx * 4, 7, -1);
    k.box(`wing${S}`, sx * 10.6, 6, 1.4, 13.6, 1.8, 11, dark, { t: (f) => f.p(quill, 0, 5, f.w, 1), u: (f) => f.p('#8f7a5a', 0, 4, f.w, f.h - 4) }, { key: 'arm' });
    k.bone(`tip${S}`, `wing${S}`, sx * 17, 7, -1);
    for (let i = 0; i < 4; i++) {
      const a = 0.12 + i * 0.36, len = 15 - i * 1.4, x0 = sx * (17 - i * 1.2), z0 = -2.6 + i * 2.2;
      k.box(`tip${S}`, x0 + sx * len / 2, 6.2 - i * 0.12, z0, len, 1.2, 3.4, dark, { u: (f) => f.p('#8f7a5a', 0, 0, f.w, f.h).p(INK, sx < 0 ? 0 : f.w - 4, 0, 4, f.h) }, { rot: [0, sx * -a, 0], at: [x0, 6.4, z0], key: `f${i}${S}` });
    }
    k.bone(`leg${S}`, 'body', sx * 2.4, 2, 3, 0.7);
    k.box(`leg${S}`, sx * 2.4, -2.4, 3, 2.6, 5, 2.6, dark, undefined, { key: 'th' });
    for (const i of [-1, 0, 1]) k.box(`leg${S}`, sx * 2.4 + i * 1.3, -5, 2, 1, 3, 1.2, calm(BONE), undefined, { key: 'tal', rot: [-0.3, 0, i * 0.2] });
  }
  return { legLen: 5 / 16 };
};

// --- taisui -------------------------------------------------------------------------

/** blocks across, small to large: as the old jelly's sizes */
const LUMP = [0.55, 1.05, 1.95];
const none = (f: Face): void => { f.clear(0, 0, f.w, f.h); };
export const taisui: Model = (k, v) => {
  const R = (LUMP[v] ?? 1) * 8, meat = calm('#6b322d', 0.05), high = calm('#87433a', 0.05), fold = '#3a1715', lit = '#a35a48', root = calm('#5a4430');
  const seam = (f: Face): void => { if (f.h > 6 && f.w > 6) { f.p(fold, 0, f.h * 0.7, f.w * 0.75, 1).p(fold, f.w * 0.4, f.h * 0.4, f.w * 0.6, 1).p(lit, f.w * 0.2, 1, f.w * 0.5, 1); } };
  const skin: Paint = { s: seam, b: seam };
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 0, 0).bone('core', 'body', 0, R, 0);
  ball(k, 'body', 0, R * 1.02, R * 0.1, R, meat, skin);
  // roots still hanging from where it was pulled out of the ground
  for (const [x, z, X, Y, Z] of [[-0.6, -0.1, -1.24, 0.16, -0.36], [0.6, 0.1, 1.26, 0.12, -0.1], [-0.4, 0.7, -0.9, 0.1, 1.3], [0.5, 0.6, 1.02, 0.14, 1.16]]) { const m: [number, number, number] = [(x + X) / 2 * R * 1.1, R * 0.34, (z + Z) / 2 * R * 1.1]; beam(k, 'body', [x * R, R * 0.5, z * R], m, R * 0.26, root); beam(k, 'body', m, [X * R, Y * R * 0.4, Z * R], R * 0.15, root); }
  // the eye, sunk in a ring of flesh under a lid that never quite opens
  k.bone('head', 'body', 0, R, -R * 0.8);
  const w = R * 1.5, h = R * 1.26, cy0 = R * 0.98;
  k.box('head', 0, cy0 + h * 0.22, -R * 1.02, w * 0.98, h * 0.3, R * 0.42, high, undefined, { rot: [0.1, 0, 0] }).box('head', 0, cy0 + h * 0.44, -R * 0.92, w * 0.74, h * 0.2, R * 0.4, high);
  k.box('head', 0, cy0 - h * 0.62, -R * 0.94, w * 0.72, h * 0.18, R * 0.3, high);
  for (const [sx] of SIDES) k.box('head', sx * w * 0.49, cy0 - h * 0.34, -R * 0.94, R * 0.18, h * 0.64, R * 0.3, high, undefined, { key: 'corner' }).box('head', sx * w * 0.39, cy0 - h * 0.52, -R * 0.94, R * 0.28, h * 0.24, R * 0.3, high, undefined, { key: 'cd' });
  k.box('head', 0, cy0 - h / 2, -R * 1.08, w, h, R * 0.1, calm('#d6c59a'), { b: none, s: none, t: none, u: none, f: (f) => {
    const cx = f.w / 2, cy = f.h / 2, py = cy * 1.12; // it looks a little up from under
    f.eyes(fold, () => {
      for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) {
        const dx = (x + 0.5 - cx) / cy, d = Math.hypot(dx, (y + 0.5 - py) / cy), e = Math.hypot((x + 0.5 - cx) / cx, (y + 0.5 - cy) / cy);
        if (d < 0.26) f.p(INK, x, y); else if (d < 0.56) f.glow(d < 0.42 ? '#d9892f' : RED, x, y, 1, 1, 0.9); else f.glow(e > 0.84 ? '#a8845a' : '#d6c59a', x, y, 1, 1, e > 0.84 ? 0.35 : 0.5);
      }
    }, () => f.p('#87433a', 0, 0, f.w, f.h).p(INK, 1, f.h * 0.6, f.w - 2, 1));
    for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) if (((x + 0.5) / f.w * 2 - 1) ** 2 + ((y + 0.5) / f.h * 2 - 1) ** 2 > 1.02) f.clear(x, y);
  } }, { cut: true });
  return { legLen: 0.3 };
};
