// Night beasts out of the old books. Each is a few big calm shapes in two or
// three colours, with one thing about it grown until it is the whole outline,
// so its shadow alone says which one is coming:
//
//   shanxiao  one foot bigger than the rest of it, set on backwards
//   yu        a crossbow lying at the water's edge that turns out to be alive
//   gudiao    a crying infant's face under one great horn, on a bird
//   taisui    a round lump of flesh that is mostly one eye; cut it, and every
//             piece opens its own
import { Coat, Face, Kit, Paint } from './rig';
import { Model, SIDES, beam } from './parts';

const INK = '#1b1613', BONE = '#dccb9e', RED = '#b8381f', AMBER = '#ffb648';

const rnd = (a: number, b: number): number => { let h = Math.imul(a + 11, 374761393) ^ Math.imul(b + 7, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
/** A calm hide: hardly any speckle, the light doing the work. */
const calm = (base: string, noise = 0.05): Coat => ({ base, noise });
/** A few long strokes left by the knife, as in a woodcut: never a pattern. */
const strokes = (col: string, n = 3, from = 0.15, to = 0.85): Paint => ({ s: (f) => put(f, col, n, from, to), b: (f) => put(f, col, n, from, to), f: (f) => put(f, col, n, from, to) });
function put(f: Face, col: string, n: number, from: number, to: number): void {
  for (let i = 0; i < n; i++) { const x = Math.floor((i + 0.2 + rnd(i, f.w) * 0.6) / n * f.w), a = f.h * (from + rnd(i, 3) * 0.25), b = f.h * (to - rnd(i, 4) * 0.3); if (b > a + 1) f.p(col, x, a, 1, b - a); }
}
const all = (col: string) => (f: Face): void => { f.p(col, 0, 0, f.w, f.h); };
/** A ball of blocks: three bars through one another round a cube. */
function ball(k: Kit, bone: string, x: number, y: number, z: number, r: number, c: Coat, paint?: Paint): void {
  for (const [w, h, d] of [[2, 1.1, 1.1], [1.1, 2, 1.1], [1.1, 1.1, 2], [1.84, 1.5, 1.24], [1.24, 1.84, 1.5], [1.5, 1.24, 1.84], [1.6, 1.6, 1.6]]) k.box(bone, x, y - h * r / 2, z, w * r, h * r, d * r, c, paint);
}

// --- shanxiao ------------------------------------------------------------------

export const shanxiao: Model = (k) => {
  const fur = calm('#4a3626'), line = '#7a5d3e', skin = calm('#a97c50'), crease = '#6e4c2e', nail = calm('#2a1d15');
  k.bone('root', null, 0, 0, 0);
  k.bone('leg', 'root', 0, 19, 0).bone('knee', 'leg', 0, 12, -1).bone('foot', 'knee', 0, 5.4, 0);
  // one long leg under the middle of it, furred to the shin
  k.box('leg', 0, 12, -0.2, 5.4, 8, 5.4, fur, strokes(line, 2)).box('knee', 0, 8.6, -0.4, 5, 5, 5, fur, strokes(line, 2)).box('knee', 0, 3.6, 0, 4, 6, 4, skin);
  // the foot, in the colours of the face: a round heel in front, a broad sole, three splayed toes
  // with round pads, all pointing the way it came from; the red sole shows when it hops at you
  const blue = calm('#44708a'), band = '#9dbfc6', sole = (f: Face): void => { f.p('#a5341d', 0, 0, f.w, f.h); };
  const pad: Paint = { u: (f) => { sole(f); f.p('#d9704a', 1, 1, f.w - 2, f.h - 2); } };
  k.box('foot', 0, 0, -1.4, 7.4, 6.6, 6, blue, { u: (f) => { sole(f); f.p('#d9704a', 2, 1, f.w - 4, f.h - 2); }, f: (f) => f.p(band, 1, 1, f.w - 2, 1) }).box('foot', 0, 0.4, -4.6, 5, 4.6, 1.6, blue);
  k.box('foot', 0, 0, 5.6, 12.6, 4.4, 8.6, blue, { u: sole, t: (f) => { for (let y = 1; y < f.h; y += 3) f.p(band, 1, y, f.w - 2, 1); } });
  for (const i of [-1, 0, 1]) {
    const o = (key: string): { key: string; rot: [number, number, number]; at: [number, number, number] } => ({ key, rot: [0, i * 0.6, 0], at: [i * 4, 0, 8] });
    k.box('foot', i * 4, 0.4, 11.6, 3.6, 3.4, 5.4, blue, { u: sole, t: (f) => f.p(band, 0, 2, f.w, 1) }, o('t1')).box('foot', i * 4, 0, 16, 5.6, 4.6, 5, blue, { ...pad, t: (f) => f.p(band, 1, 1, f.w - 2, 1) }, o('t2'));
    k.box('foot', i * 4, 1, 19.6, 2.2, 2.4, 3.4, calm(BONE), undefined, o('claw'));
  }
  // a ball of fur that is all head and shoulders
  k.bone('body', 'root', 0, 18.4, 0);
  k.box('body', 0, 17.4, 1, 11, 11.4, 9, fur, strokes(line, 3)).box('body', 0, 19.6, 1.4, 13, 7, 8.4, fur, strokes(line, 3));
  for (const [i, x] of [-3.2, 0, 3.2].entries()) k.box('body', x, 27.4, 2.6 + (i % 2) * 1.4, 2.6, 5 + (i % 2) * 2, 2, fur, undefined, { rot: [-0.7, 0, x * -0.07] });
  for (const [i, x] of [-4, 0, 4].entries()) k.box('body', x, 15.4 - (i % 2) * 1.4, 1.4, 3, 4, 5, fur); // a ragged hem
  k.bone('head', 'body', 0, 22, -3).bone('jaw', 'head', 0, 18.4, -3.4);
  // the face: one red stroke between two blue ones, and two lights
  k.box('head', 0, 18, -4.6, 9.6, 9, 3, nail);
  k.box('head', 0, 18, -6.8, 3, 7.4, 3.4, calm(RED), { a: (f) => f.glow(RED, 0, 0, f.w, f.h, 0.7), f: (f) => f.p('#7d2413', 0, f.h - 2, 1, 1).p('#7d2413', 2, f.h - 2, 1, 1) });
  for (const [sx] of SIDES) {
    k.box('head', sx * 3.3, 18.2, -6.2, 3.4, 5, 2.4, calm('#4f86a0'), { a: (f) => { f.glow('#4f86a0', 0, 0, f.w, f.h, 0.22); for (let y = 1; y < f.h; y += 2) f.glow('#a7cbd2', 0, y, f.w, 1, 0.22); } }, { key: 'cheek' });
    k.box('head', sx * 3.3, 23.8, -6.3, 3.2, 1.2, 0.8, nail, { f: (f) => f.eyes(INK, (g) => g.glow('#ffc04a', 0, 0, g.w, g.h).p(INK, sx < 0 ? g.w - 1 : 0, 0), (g) => g.p('#6b5236', 0, 0, g.w, 1)) }, { key: `eye${sx}`, rot: [0, 0, sx * 0.3] });
    // short arms held out for balance
    const S = sx < 0 ? 'R' : 'L';
    k.bone(`arm${S}`, 'body', sx * 6.4, 23, 0, 0.35, 0, sx * 0.8).bone(`fore${S}`, `arm${S}`, sx * 6.8, 16.4, 0);
    k.box(`arm${S}`, sx * 7, 15.6, 0, 3, 8, 3, fur, undefined, { key: 'ua' }).box(`fore${S}`, sx * 7, 10.6, 0, 2.6, 6, 2.6, skin, undefined, { key: 'fa' });
    for (const i of [-1, 0, 1]) k.box(`fore${S}`, sx * 7 + i * 1.3, 7.4, 0, 1, 4, 1, nail, undefined, { key: 'cl', rot: [0, 0, i * 0.2] });
  }
  k.box('jaw', 0, 16.2, -4.6, 7.4, 2.4, 3, fur, { t: (f) => f.p('#5c1710', 1, 1, f.w - 2, f.h - 1) });
  for (const [sx] of SIDES) k.box('jaw', sx * 3, 17, -6.4, 1.4, 4, 1.4, calm(BONE), undefined, { key: 'fang' });
  return { legLen: 19 / 16 };
};

// --- yu --------------------------------------------------------------------------

export const yu: Model = (k) => {
  const shell = calm('#25404a'), rim = '#5f8a8c', horn = calm(BONE), dark = '#a48c5a', limb = calm('#4f7f80');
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
    for (const [i, p] of ([[7, 9.4, -15], [13.4, 9.8, -14.4], [19, 10.6, -10.6], [23, 12, -4.6], [24.6, 13.6, 1]] as [number, number, number][]).entries()) { const e: [number, number, number] = [sx * p[0], p[1], p[2]]; beam(k, `bow${S}`, q, e, [3.6, 3.2, 2.7, 2.1, 1.5][i], calm([BONE, BONE, BONE, '#cdb988', dark][i]), `b${i}`); q = e; }
    k.bone(`str${S}`, `bow${S}`, sx * 24, 13, -1);
    beam(k, `str${S}`, [sx * 24, 13, -1], [sx * 0.6, 14.6, 12], 0.9, { base: '#fff4d6' }, 'st');
    // two thin legs before, folded like a cricket's
    k.bone(`leg${S}`, 'root', sx * 4, 7, -2).bone(`knee${S}`, `leg${S}`, sx * 11, 12, 1);
    beam(k, `leg${S}`, [sx * 3.4, 7, -2], [sx * 11, 12.6, 1], 3, limb, 'th'); beam(k, `knee${S}`, [sx * 11, 12.6, 1], [sx * 14, 0.8, -2], 2, limb, 'sh');
    k.box(`knee${S}`, sx * 14.2, 0, -3.6, 2.2, 1.2, 5, limb, undefined, { key: 'ft' });
  }
  k.bone('legB', 'root', 0, 7, 17).bone('kneeB', 'legB', 0, 11, 22); // and one behind
  beam(k, 'legB', [0, 7, 17], [0, 11, 22], 3, limb); beam(k, 'kneeB', [0, 11, 22], [0, 0.8, 26], 2, limb); k.box('kneeB', 0, 0, 27, 2.2, 1.2, 5, limb);
  // the bolt: a gob of wet sand it has been keeping warm
  k.bone('throat', 'body', 0, 13.6, -8);
  k.box('throat', 0, 12.8, -1, 1.4, 1.4, 25, { base: '#cdb988' });
  k.bone('ember', 'throat', 0, 13.5, -16);
  k.box('ember', 0, 11.7, -16, 3.6, 3.6, 5, AMBER, { a: (f) => { f.glow(AMBER, 0, 0, f.w, f.h, 1); f.glow('#fff0b8', 1, 1, f.w - 2, f.h - 2, 1); } });
  return { legLen: 7 / 16 };
};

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
