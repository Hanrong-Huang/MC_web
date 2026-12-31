// Night beasts out of the old books (Shanhaijing, Baopuzi, Youyang zazu), cut
// like a woodblock print: flat ink, a few strong colours, light laid in as
// carved strokes. Each stands in for one of the first monsters and keeps its
// size, so walking, reach and hits stay as they were.
//
//   shanxiao  one foot, set on backwards, three claws to hand and foot
//   yu        a shell on three legs, no eyes, a mouth like a crossbow
//   gudiao    an eagle with a horn, crying like an infant
//   taisui    a lump of flesh in the soil, two eyes, grows back what is cut
import { Coat, Face, Kit, Paint, shade } from './rig';
import { Model, SIDES, beam, join } from './parts';

const INK = '#1f1916', BONE = '#d8c69c', RED = '#b8381f', BLUE = '#3b6277', OCHRE = '#b98a3e';

const rnd = (a: number, b: number): number => { let h = Math.imul(a + 11, 374761393) ^ Math.imul(b + 7, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

/** Strokes left standing by the knife: broken parallel lines, never two alike. */
function cut(f: Face, col: string, o: { step?: number; dir?: 'v' | 'h' | 'd'; fill?: number; off?: number; from?: number; to?: number } = {}): void {
  const step = o.step ?? 3, dir = o.dir ?? 'v', fill = o.fill ?? 0.62, off = o.off ?? 1;
  const L = dir === 'h' ? f.w : f.h, N = dir === 'h' ? f.h : f.w + (dir === 'd' ? f.h : 0);
  const a = Math.round(L * (o.from ?? 0)), b = Math.round(L * (o.to ?? 1));
  for (let i = off; i < N; i += step) {
    let y = a - Math.floor(rnd(i, 1) * 3);
    for (let n = 0; y < b; n++) {
      const run = 3 + Math.floor(rnd(i, n * 3 + 2) * 6), gap = 1 + Math.floor((1 - fill) * 8 * rnd(i, n * 3 + 3) + 0.6);
      for (let t = Math.max(a, y); t < Math.min(b, y + run); t++) if (dir !== 'h' && f.h > 5) { const c = shade(col, 1.06 - 0.5 * t / f.h); f.p(c, dir === 'v' ? i : i - t, t); } else if (dir === 'h') f.p(col, t, i); else if (dir === 'v') f.p(col, i, t); else f.p(col, i - t, t);
      y += run + gap;
    }
  }
}
/** A torn lower edge: hair, feathers, moss. */
const gone = (f: Face): void => { f.clear(0, 0, f.w, f.h); };
const torn = (f: Face, k = 0, deep = 3): void => { if (f.h > 2) for (let x = 0; x < f.w; x++) { const d = Math.floor(rnd(x + k, 5) * (deep + 1)); if (d) f.clear(x, f.h - d, 1, d); } };
const flat = (base: string, alt?: string, rate = 0.1): Coat => ({ base, alt, rate, noise: 0.045 });

// --- shanxiao ------------------------------------------------------------------

export const shanxiao: Model = (k) => {
  const fur = flat('#3a2c21', '#30241b', 0.12), hair = '#6b5238', pale = '#a08152', skin = '#4a4038', claw = '#d3c199';
  const coat = (dir: 'v' | 'd' = 'v', c = hair): Paint => ({ a: (f) => cut(f, c, { dir, step: 3 }) });
  const shag = (n: number, c = hair): Paint => ({ a: (f) => { cut(f, c, { step: 2, fill: 0.7 }); torn(f, n, 3); }, u: gone });
  k.bone('root', null, 0, 0, 0);
  // the one leg: a heavy haunch, a bare shank, a foot that points behind it
  k.bone('leg', 'root', 0, 14.5, 1.5).bone('knee', 'leg', 0, 8.4, -1).bone('foot', 'knee', 0, 1.8, 0.4);
  const bare = flat('#a78a63', '#94774f', 0.14), crease = '#4a3826';
  k.box('leg', 0, 10.4, 0.4, 7, 8.4, 7, fur, coat()).box('leg', 0, 9, 0.2, 7.8, 3.6, 7.6, fur, shag(1), { cut: true });
  k.box('knee', 0, 1.6, -0.2, 3.8, 9.6, 3.8, bare, { a: (f) => cut(f, crease, { step: 3, fill: 0.4 }) }).box('knee', 0, 7.4, -1, 4.6, 3, 4.6, bare, { f: (f) => f.p(crease, 1, 1, 3, 1) });
  // the heel leads and the toes trail: whoever tracks it walks the wrong way
  k.box('foot', 0, 0, 3.6, 6.4, 2.4, 9, bare, { t: (f) => cut(f, crease, { step: 3, fill: 0.5 }) }).box('foot', 0, 0, -2.2, 4.4, 3, 3.4, bare, { f: (f) => f.p(crease, 0, f.h - 1, f.w, 1) });
  for (const i of [-1, 0, 1]) k.box('foot', i * 2.6, 0, 9.6, 2, 2, 5, bare, undefined, { key: 'toe', rot: [0, i * 0.34, 0] }).box('foot', i * 3.8, 0, 13.4, 1.2, 1.4, 3.4, claw, undefined, { key: 'tc', rot: [0.1, i * 0.34, 0] });
  // a hunched trunk, all shoulder
  k.bone('body', 'root', 0, 13.6, 1.5, -0.3);
  k.box('body', 0, 11.4, 1.4, 6.6, 5, 6, fur, coat());
  k.box('body', 0, 15.6, 1.2, 12, 9, 8.6, fur, join(coat(), { f: (f) => { f.p('#5a4a3b', 3, 1, 6, 7); cut(f, '#2c231c', { dir: 'h', step: 2, off: 2, fill: 0.8 }); } }));
  k.box('body', 0, 22, 2, 14.4, 4.4, 8, fur, coat('v', pale)).box('body', 0, 12.6, 1.4, 12.8, 5, 9.4, fur, shag(4), { cut: true });
  for (const [i, x] of [-4.6, -1.6, 1.4, 4.4].entries()) k.box('body', x, 23.6, 5.4, 2.2, 6.4, 1.2, fur, shag(i + 9, pale), { cut: true, rot: [-0.55, 0, x * -0.03] }); // the bristling back
  // the mane, a ring of dry grass round the face
  k.bone('head', 'body', 0, 23, -3.6, 0.36);
  for (let i = 0; i < 11; i++) {
    const a = -2.3 + i * 0.46, r = 3.4;
    k.box('head', Math.sin(a) * r * 1.15, 21.4 + Math.cos(a) * r, -3.6 + (i % 2) * 0.7, 3.4, 7.4, 1.6, flat('#7a5f3a', '#5f492e', 0.2), { a: (f) => { cut(f, i % 2 ? '#c4ab78' : '#a5895a', { step: 2, fill: 0.6 }); if (f.h > 3) for (let x = 0; x < f.w; x++) f.clear(x, 0, 1, Math.floor(rnd(x + i * 5, 3) * 3)); }, t: gone }, { cut: true, rot: [0.16, 0, -a] });
  }
  // the face: red ridge, blue furrowed cheeks, bone teeth
  k.box('head', 0, 21, -6.2, 8, 7.6, 5.6, fur, { t: (f) => cut(f, pale), f: (f) => {
    f.p(INK, 0, 0, 8, 8);
    f.p('#4d6d78', 0, 4, 8, 4);
  } });
  for (const [sx] of SIDES) k.box('head', sx * 2.7, 25, -9.4, 2.4, 1.7, 1, INK, { f: (f) => f.eyes('#33281f', (g) => { g.glow('#ffb43a', 0, 0, 2, 2); g.p(INK, sx < 0 ? 1 : 0, 1, 1, 1); }, (g) => g.p('#6b5236', 0, 0, 2, 2)) }, { rot: [0, 0, sx * 0.16] });
  k.box('head', 0, 26.7, -9.2, 9, 1.7, 1.6, flat('#2a211b'), { a: (f) => cut(f, hair, { step: 2, fill: 0.8 }) }); // brow
  k.box('head', 0, 21.4, -10.4, 2.4, 5, 4.4, flat(RED), { f: (f) => f.p('#d9562f', 0, 0, 1, 3).p('#7d2413', 0, 4, 1, 1).p('#7d2413', 2, 4, 1, 1), t: (f) => f.p('#d9562f', 0, 0, 1, f.h) });
  for (const [sx] of SIDES) k.box('head', sx * 2.5, 20.8, -9.8, 2.6, 4, 4, flat(BLUE), { a: (f) => { for (let y = 0; y < f.h; y += 2) f.p('#a9c0bd', 0, y, f.w, 1); } }, { key: 'cheek', rot: [0, 0, sx * -0.12] }).box('head', sx * 4.6, 23.4, -5, 1.4, 3.4, 2.6, flat('#6b4a3a'), { s: (f) => f.p('#3a2419', 1, 1, 1, 2) }, { key: 'ear', rot: [0, sx * 0.4, 0] });
  k.bone('jaw', 'head', 0, 21.6, -5.4, -0.12);
  k.box('jaw', 0, 19, -8.6, 6, 2.2, 6, fur, { t: (f) => f.p('#5c1710', 1, 1, 4, 4), a: (f) => cut(f, hair) });
  k.box('head', 0, 20.4, -9.4, 5.6, 1.2, 4.6, INK, { f: (f) => { for (let x = 1; x < f.w; x += 2) f.p(BONE, x, 0); } });
  for (const [sx] of SIDES) k.box('jaw', sx * 2.2, 20.4, -11.2, 1.1, 3, 1.1, BONE, undefined, { key: 'fang' });
  k.box('jaw', 0, 16.2, -9.6, 3.4, 3.4, 2, flat('#8a6d42'), { a: (f) => { cut(f, BONE, { step: 2 }); torn(f, 3, 2); }, u: gone }, { cut: true }); // beard
  // arms almost to the ground, three claws each
  for (const [sx, S] of SIDES) {
    k.bone(`arm${S}`, 'body', sx * 7.4, 24.4, 1, 0.3, 0, sx * 0.42).bone(`fore${S}`, `arm${S}`, sx * 8, 15.6, 1.4);
    k.box(`arm${S}`, sx * 7.8, 15.6, 1.2, 4.2, 10, 4.8, fur, coat(), { key: 'ua' }).box(`arm${S}`, sx * 8, 14.6, 1.2, 5, 5.6, 5.6, fur, shag(6), { cut: true, key: 'uas' });
    k.box(`fore${S}`, sx * 8, 8.4, 1, 3.6, 7.8, 4, fur, coat(), { key: 'fa' }).box(`fore${S}`, sx * 8, 7, 1, 5.4, 6.8, 5.8, fur, shag(8), { cut: true, key: 'fas' });
    k.bone(`hand${S}`, `fore${S}`, sx * 8, 7.4, 1);
    k.box(`hand${S}`, sx * 8, 5, 0.4, 3.8, 2.8, 4.2, skin, undefined, { key: 'ha' });
    for (const i of [-1, 0, 1]) k.box(`hand${S}`, sx * 8 + i * 1.4, 2, -0.8 - (i === 0 ? 0.5 : 0), 0.9, 3.8, 1, claw, { a: (f) => { if (f.h > 2) f.p('#8f7a55', 0, 0, f.w, 1); } }, { key: 'cl', rot: [0.25, 0, i * 0.14] });
  }
  return { legLen: 14 / 16 };
};

// --- yu --------------------------------------------------------------------------

export const yu: Model = (k) => {
  const shell = flat('#27404c', '#1c3039', 0.16), skin = flat('#9a8a62', '#87774f', 0.16), line = '#4d4129', ring = '#a9bcae', horn = flat(RED, '#96301b', 0.25), maw = '#8c2416';
  const hide = (dir: 'v' | 'h' = 'v', fill = 0.55): Paint => ({ a: (f) => cut(f, line, { dir, step: 3, fill }) });
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 13, 3, 0);
  // a ringed shell, its plates slipped over one another, broken at the rims
  const plate: Paint = { t: (f) => { for (let i = 0; i < Math.min(f.w, f.h) / 2; i += 3) { for (let x = i; x < f.w - i; x++) { if (rnd(x >> 1, i) > 0.3) f.p(ring, x, i); if (rnd(x >> 1, i + 9) > 0.3) f.p(ring, x, f.h - 1 - i); } for (let y = i; y < f.h - i; y++) { if (rnd(y >> 1, i + 4) > 0.3) f.p(ring, i, y); if (rnd(y >> 1, i + 5) > 0.3) f.p(ring, f.w - 1 - i, y); } } }, a: (f) => { for (let x = 0; x < f.w; x++) { if (rnd(x >> 2, f.h) > 0.2) f.p(ring, x, 0); if (rnd(x, 6) > 0.7) f.p(ring, x, 1, 1, Math.floor(rnd(x, 7) * f.h)); } } };
  k.box('body', 0, 6.4, 3, 9, 4.4, 14, skin, { a: (f) => cut(f, line, { step: 3 }), u: (f) => cut(f, '#b9a873', { dir: 'h', step: 2 }) });
  for (const [x, y, z, w, h, d, ry, rz] of [[0, 9.4, 4, 18.4, 3.6, 19, 0.05, 0.02], [0.4, 12.4, 3.6, 16.4, 4, 16.6, -0.09, -0.05], [-0.3, 15.8, 4.4, 13.4, 3.8, 13.4, 0.14, 0.05], [0.4, 18.9, 4, 9.6, 3.2, 10, -0.2, -0.07], [0, 21.4, 4.6, 5.6, 2.2, 6, 0.3, 0.05]]) k.box('body', x, y, z, w, h, d, shell, plate, { rot: [0.05, ry, rz] });
  for (const [i, [x, y, z]] of ([[0.6, 13.4, -4.4], [-0.4, 17, -2], [0.5, 20.4, 0.4], [0, 23, 4], [0.3, 19.4, 9.6], [-0.3, 15.8, 12.4]] as [number, number, number][]).entries()) k.box('body', x, y, z, 1.6, 4 - (i % 2), 2.2, BONE, { a: (f) => f.p('#a08a5c', 0, f.h - 1, f.w, 1) }, { rot: [0.5, 0.3 * (i % 2 ? 1 : -1), 0], key: `th${i}` }); // thorns down the keel
  for (const [i, [x, z]] of ([[-8.8, 8], [-3.4, 13], [3.6, 13], [8.8, 6], [-8.8, 1], [8.8, -1]] as [number, number][]).entries()) k.box('body', x, 3.6, z, 3, 7, 0.8, flat('#4b5a30', '#38451f', 0.3), { a: (f) => { cut(f, '#8c9a5c', { step: 2 }); torn(f, i, 4); }, u: gone }, { cut: true, rot: [0, Math.abs(x) > 6 ? 1.5 : 0, 0] }); // waterweed
  // a gaunt neck, a wedge of a head with no eyes in it, ears like torn leaves
  k.bone('neck', 'body', 0, 11, -5, 0.1).bone('head', 'neck', 0, 14, -9.6);
  k.box('neck', 0, 7.6, -8, 6.4, 7, 7.6, skin, hide(), { rot: [0.5, 0, 0] });
  // the pouch it spits from: dull at rest, lit from inside while it draws
  k.bone('throat', 'neck', 0, 9, -9.4).box('throat', 0, 4.6, -9.6, 7, 6, 6, flat('#8a6a34', '#6f5328', 0.3), { a: (f) => { cut(f, '#c49a55', { step: 2, fill: 0.4 }); f.glow('#e08a2c', 2, 2, f.w - 4, f.h - 3, 0.35); } });
  k.bone('ember', 'throat', 0, 7.4, -9.6).box('ember', 0, 4.4, -9.6, 7.2, 6, 6.2, '#ffb648', { a: (f) => { f.glow('#ffb648', 0, 0, f.w, f.h, 1); f.glow('#fff0b8', 2, 1, f.w - 4, f.h - 3, 1); for (let n = 0; n < 9; n++) f.glow('#c25a1c', Math.floor(rnd(n, 41) * f.w), Math.floor(rnd(n, 42) * f.h), 1, 2, 0.8); } });
  k.box('head', 0, 11.4, -12, 9.6, 6.6, 7.4, skin, hide('h', 0.4), { rot: [0.16, 0, 0] });
  k.box('head', 0, 11.6, -16.6, 7.6, 4.6, 4.6, skin, join(hide('v', 0.4), { f: (f) => f.p(INK, 0, f.h - 2, f.w, 2).p(maw, 1, f.h - 2, f.w - 2, 1).p(INK, 2, 0, 1, 1).p(INK, f.w - 3, 0, 1, 1) }), { rot: [0.24, 0, 0] });
  k.box('head', 0, 17.4, -12.4, 3, 1, 9, flat('#6b5c3a'), { a: (f) => cut(f, '#c0b080', { step: 2 }) }, { rot: [0.2, 0, 0] }); // skin grown over where eyes might have been
  for (const [sx] of SIDES) for (const n of [0, 1, 2]) k.box('head', sx * 4.9, 11.6, -9.6 - n * 1.7, 0.6, 5 - n, 0.7, INK, undefined, { key: `gill${n}`, rot: [0.3, 0, 0] }); // it hears through its skin
  // its mouth is a crossbow of its own horn
  k.box('head', 0, 8.6, -9.4, 8, 4, 2.4, flat(maw, '#6b190f', 0.25));
  k.bone('jaw', 'head', 0, 9, -9.4, -0.2).box('jaw', 0, 6.4, -12.6, 7, 1.6, 7.6, skin, { t: (f) => { f.p(maw, 1, 1, f.w - 2, f.h - 1); cut(f, '#c04a2e', { step: 2, fill: 0.4 }); }, f: (f) => cut(f, line, { step: 2 }), s: (f) => cut(f, line, { dir: 'h', step: 2 }) });
  k.box('head', 0, 11, -17.4, 1.8, 1.4, 11, flat('#8a6a3c', '#6d522d', 0.3)); // the stock, lying along the tongue
  beam(k, 'head', [0, 12.8, -13], [0, 12.8, -25], 0.8, flat('#efe2bd')); // the bolt
  k.box('head', 0, 12, -26, 1.7, 1.7, 2.6, '#ffb648', { a: (f) => f.glow('#ffb648', 0, 0, f.w, f.h, 0.9) });
  for (const [sx, S] of SIDES) {
    k.bone(`bow${S}`, 'head', sx * 0.8, 11.6, -22);
    let q: [number, number, number] = [0, 11.6, -22.4];
    for (const [i, p] of ([[4, 11.2, -23.8], [7.8, 10.8, -23], [10.8, 10.8, -20.4], [12.2, 11.2, -16.8]] as [number, number, number][]).entries()) { const e: [number, number, number] = [sx * p[0], p[1], p[2]]; beam(k, `bow${S}`, q, e, [2.2, 1.9, 1.5, 1.1][i], horn, `b${i}`); q = e; }
    k.bone(`str${S}`, `bow${S}`, sx * 11.9, 11.2, -17.4);
    beam(k, `str${S}`, [sx * 11.9, 11.2, -17.4], [0, 12.8, -14], 0.6, '#fff4d6', 'st');
  }
  // three legs only: two before, one behind; long shanks, knees up beside the shell
  const leg = (id: string, x: number, z: number, ox: number, oz: number, ry: number): void => {
    const kx = x + ox, kz = z + oz, fx = x + ox * 1.6, fz = z + oz * 1.5 - (oz > 0 ? 0 : 1.6);
    k.bone(`leg${id}`, 'root', x, 9, z).bone(`knee${id}`, `leg${id}`, kx, 14, kz);
    beam(k, `leg${id}`, [x, 8.4, z], [kx, 14, kz], 3.8, skin);
    k.box(`leg${id}`, kx, 12, kz, 3.8, 4, 3.8, skin, { a: (f) => cut(f, line, { step: 2 }) }, { key: 'kn', rot: [0.3, 0.5, 0] });
    beam(k, `knee${id}`, [kx, 13.4, kz], [fx, 1, fz], 2.2, skin);
    k.box(`knee${id}`, fx, 0, fz - 0.6, 3.6, 1.4, 4, flat('#2c3423'), undefined, { key: 'ft', rot: [0, ry, 0] });
    for (const i of [-1, 0, 1]) k.box(`knee${id}`, fx + i * 1.8 - Math.sin(ry) * 3.6, 0, fz - Math.cos(ry) * 4, 0.9, 0.9, 4, BONE, undefined, { key: 'tc', rot: [0, ry - i * 0.4, 0] });
  };
  leg('L', -6, 1, -8.4, -0.6, 0.9); leg('R', 6, 1, 8.4, -0.6, -0.9); leg('B', 0, 9, 1.6, 7, 0);
  return { legLen: 9 / 16 };
};

// --- gudiao ------------------------------------------------------------------------

export const gudiao: Model = (k) => {
  const dark = flat('#3a2b20', '#2a1f18', 0.2), quill = '#8a7148', pale = '#d9c79c';
  const plume = (step = 3, c = quill): Paint => ({ a: (f) => { for (let y = 1; y < f.h; y += step) for (let x = 0; x < f.w; x++) { const s = (x + Math.floor(y / step) * 2) % 4; if (s < 2) f.p(c, x, y); else if (s === 2) f.p(c, x, y + 1); } } });
  const under: Paint = { u: (f) => { f.p('#b79f6e', 0, 0, f.w, f.h); for (let y = 0; y < f.h; y += 2) for (let x = (y >> 1) % 3; x < f.w; x += 3) f.p('#6f5a38', x, y, 2, 1); } }; // seen from below against the sky
  k.bone('root', null, 0, 5, 0).bone('body', 'root', 0, 5, 0);
  k.box('body', 0, 2, 0.4, 7, 6, 12, dark, plume()).box('body', 0, 1.6, -3, 6, 5, 5, flat('#8a6d44', '#6f5535', 0.25), plume(2, pale));
  // tail: a fan of five
  k.bone('tail', 'body', 0, 5, 6).bone('tail2', 'tail', 0, 5, 9);
  k.box('tail', 0, 3.6, 7.6, 5, 2.4, 4, dark, plume());
  for (const i of [-2, -1, 0, 1, 2]) k.box('tail2', i * 1.7, 4 - Math.abs(i) * 0.15, 12, 2, 0.7, 8.6 - Math.abs(i), dark, { t: (f) => f.p(quill, 0, 0, 1, f.h).p(pale, 0, f.h - 3, f.w, 1).p(INK, 0, f.h - 1, f.w, 1), u: (f) => f.p('#6f5535', 0, 0, 1, f.h).p(pale, 0, f.h - 3, f.w, 1) }, { rot: [0, i * 0.2, 0], at: [0, 4, 7.6] });
  // head: pale hackles, hooked beak, and the horn
  k.bone('neck', 'body', 0, 6, -5).bone('head', 'neck', 0, 7.6, -7.4);
  k.box('neck', 0, 4, -6.4, 5.4, 5.4, 4.6, flat('#8a6d44', '#6f5535', 0.25), plume(2, pale), { rot: [0.35, 0, 0] });
  k.box('head', 0, 5.4, -9.6, 5, 4.8, 6, flat('#b89a64', '#8a6d44', 0.3), { a: (f) => cut(f, '#e6d6ab', { dir: 'h', step: 2 }), f: (f) => f.p('#3a2b20', 0, 0, 5, 2), s: (f) => { f.p(RED, 0, 1, 4, 3); f.p('#2a1f18', 0, 1, 4, 1); f.glow('#ffb02e', 1, 2, 2, 1).glow('#fff0b0', 1, 2, 1, 1); } });
  for (const [sx] of SIDES) k.box('head', sx * 2.1, 9.3, -10.8, 1.8, 1.2, 4.4, dark, undefined, { rot: [-0.2, sx * 0.2, sx * 0.3], key: 'scowl' });
  k.box('head', 0, 6.2, -13.2, 2.4, 3, 2.6, flat('#c79a4a'), { t: (f) => f.p('#e6c27a', 0, 0, 1, f.h) }).box('head', 0, 6.2, -15.2, 1.8, 2.4, 1.8, flat('#a87c36')).box('head', 0, 4, -16.4, 1.2, 3.6, 1.1, flat('#4a3418'));
  k.bone('jaw', 'head', 0, 6, -11.6).box('jaw', 0, 5.6, -13.2, 1.6, 0.8, 2.8, flat('#7a531f'), { t: (f) => f.p('#8e2a1a', 0, 0, f.w, f.h) });
  let q: [number, number, number] = [0, 9.6, -11]; // one horn, ridged, sweeping back over the skull
  for (const [i, p] of ([[0, 12.6, -12.2], [0, 15.6, -11], [0, 17.8, -8], [0, 18.8, -4.2], [0, 18.6, -0.8]] as [number, number, number][]).entries()) { beam(k, 'head', q, p, 2.3 - i * 0.38, flat(['#5c4a30', '#8d774c', '#b39a68', '#cdb988', '#efe2bd'][i], ['#3f3220', '#6b5836', '#8d774c', '#b39a68', '#fff4d6'][i], 0.4), `h${i}`); k.box('head', 0, p[1] - 0.9, p[2], 2.7 - i * 0.4, 0.7, 2.7 - i * 0.4, INK, undefined, { key: `hr${i}` }); q = p; }
  k.box('head', 0, 9.2, -10.4, 3.2, 1.6, 3, flat('#96301b'));
  for (const i of [0, 1, 2]) k.box('neck', 0, 7.4 + i * 0.6, -5 + i * 1.9, 3.6 - i * 0.6, 3.4, 0.9, flat('#8a6d44'), { a: (f) => { cut(f, pale, { step: 2 }); } }, { rot: [0.9, 0, 0], key: `hk${i}` }); // raised hackles
  // wings: an arm of small feathers, then fingers that part at the tip
  for (const [sx, S] of SIDES) {
    k.bone(`wing${S}`, 'body', sx * 3, 6.6, -1.4);
    k.box(`wing${S}`, sx * 8.6, 5.6, -3.4, 11.4, 1.9, 3.6, dark, join(plume(2, quill), under), { key: 'arm' });
    k.box(`wing${S}`, sx * 8.6, 5.7, 1, 11.4, 1, 6, dark, join(plume(3), under), { key: 'cov' });
    k.box(`wing${S}`, sx * 8.4, 5.5, 5.6, 11, 0.7, 5, flat('#5a4430', '#3a2b20', 0.2), { a: (f) => { for (let x = 1; x < f.w; x += 3) f.p(quill, x, 0, 1, f.h); if (f.h > 3) f.p(pale, 0, f.h - 2, f.w, 1); }, u: (f) => { f.p('#c4ae7e', 0, 0, f.w, f.h); for (let x = 1; x < f.w; x += 3) f.p('#8a7148', x, 0, 1, f.h); f.p(INK, 0, f.h - 1, f.w, 1); } }, { key: 'sec' });
    k.bone(`tip${S}`, `wing${S}`, sx * 14, 6.6, -1.4);
    k.box(`tip${S}`, sx * 17.4, 5.8, -2.6, 7.4, 1.5, 4, dark, join(plume(2), under), { key: 'hand' });
    for (let i = 0; i < 5; i++) {
      const a = [0.16, 0.5, 0.86, 1.2, 1.5][i], len = [12, 12.4, 11.4, 10, 8.6][i], x0 = sx * (19.4 - i * 1.7), z0 = -2.8 + i * 0.7;
      k.box(`tip${S}`, x0 + sx * len / 2, 5.9 - i * 0.12, z0, len, 0.6, 2.2, dark, { t: (f) => f.p(quill, 0, 1, f.w, 1), u: (f) => { f.p('#c4ae7e', 0, 0, f.w, f.h); f.p('#8a7148', 0, 1, f.w, 1); }, a: (f) => { if (f.w > 6) f.p(pale, sx < 0 ? 3 : f.w - 4, 0, 1, f.h).p(INK, sx < 0 ? 0 : f.w - 2, 0, 2, f.h); } }, { rot: [0, sx * -a, 0], at: [x0, 6, z0], key: `f${i}${S}` });
    }
    k.bone(`leg${S}`, 'body', sx * 1.9, 3, 2.4, 0.9);
    k.box(`leg${S}`, sx * 1.9, -1, 2.4, 2.6, 4.4, 2.8, flat('#6f5535'), { a: (f) => { cut(f, pale, { step: 2 }); torn(f, 2, 2); }, u: gone }, { cut: true, key: 'th' }).box(`leg${S}`, sx * 1.9, -3.6, 2.4, 1.2, 3.4, 1.2, OCHRE, undefined, { key: 'sh' });
    for (const i of [-1, 0, 1]) k.box(`leg${S}`, sx * 1.9 + i * 1.1, -4.6, 1.2, 0.8, 1, 2.8, INK, undefined, { key: 'tal', rot: [-0.4, i * -0.3, 0] });
    k.box(`leg${S}`, sx * 1.9, -4.6, 3.6, 0.8, 1, 1.8, INK, undefined, { key: 'spur' });
  }
  return { legLen: 5 / 16 };
};

// --- taisui -------------------------------------------------------------------------

/** blocks across, small to large: as the old jelly's sizes */
const LUMP = [0.55, 1.05, 1.9];
export const taisui: Model = (k, v) => {
  const u = (LUMP[v] ?? 1) * 2, s = (n: number): number => n * u;
  const meat = flat('#7a3a34', '#66302c', 0.22), lit = flat('#97503f', '#833f35', 0.22), pale = '#c98f6b', deep = '#46201f', soil = flat('#443223', '#2f2319', 0.35);
  /** thin contour lines that follow each fold, broken where the light falls */
  const lines = (f: Face): void => { for (let y = 1; y < f.h; y += 4) for (let x = 0; x < f.w; x++) { const w = Math.round(Math.sin((x + y * 2) * 0.42) * 1.3); if (rnd(x >> 2, y) > 0.35) f.p(pale, x, y + w); } f.p(deep, 0, f.h - 1, f.w, 1); };
  const grain: Paint = { s: lines, f: lines, b: lines, t: (f) => { for (let i = 0; i < 3; i++) f.p(pale, Math.floor(rnd(i, f.w) * f.w), Math.floor(rnd(i, f.h) * f.h), 3, 1); } };
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 0, 0).bone('core', 'body', 0, s(3), 0);
  // rings of drooping folds, wide below, drawn in toward the crown
  const ring = (n: number, r: number, y: number, w: number, h: number, d: number, tilt: number, off: number, c: Coat): void => {
    for (let i = 0; i < n; i++) { const a = off + i / n * Math.PI * 2, j = 0.88 + rnd(i, n) * 0.26; k.box('body', s(Math.sin(a) * r * j), s(y + (rnd(i, 9) - 0.5) * 0.7), s(Math.cos(a) * r * j * 0.95), s(w * j), s(h * (0.85 + rnd(i, 4) * 0.35)), s(d), c, grain, { rot: [tilt, a, (rnd(i, 6) - 0.5) * 0.25] }); }
  };
  k.box('body', 0, 0, 0, s(6.4), s(4.6), s(6.2), meat, grain);
  ring(8, 3, 0, 3.4, 2, 2.4, 0.12, 0.2, meat); ring(7, 2.5, 1.7, 3.2, 2, 2.6, 0.3, 0.55, lit); ring(5, 1.7, 3.4, 3, 1.7, 2.6, 0.45, 0.1, lit);
  k.box('body', s(0.2), s(4), s(0.4), s(3.4), s(1.5), s(3.2), lit, grain, { rot: [0, 0.4, 0.06] });
  // it still wears the ground it was dug from
  k.box('body', s(0.5), s(5.1), s(0.9), s(4), s(0.7), s(3.6), soil, { a: (f) => f.dots('#7a5c3e', 5) }, { rot: [0.12, 0.3, -0.08] }).box('body', s(0.6), s(5.7), s(1), s(3.2), s(0.45), s(2.8), flat('#5d6b33', '#47542a', 0.35), { a: (f) => cut(f, '#93a052', { step: 2, fill: 0.5 }) }, { rot: [0.12, 0.3, -0.08] });
  for (const [i, [x, z]] of ([[-0.4, 0.4], [1, 1.6], [1.8, 0.4]] as [number, number][]).entries()) k.box('body', s(x), s(6), s(z), s(1.4), s(1.5), 0.2, flat('#6f7d3c'), { a: (f) => { for (let q = 0; q < f.w; q++) f.clear(q, 0, 1, Math.floor(rnd(q + i * 3, 2) * f.h)); }, t: gone }, { cut: true, rot: [0, i * 0.9, 0] });
  beam(k, 'body', [s(1.8), s(4.8), s(-0.6)], [s(3.6), s(2.6), s(-2.2)], Math.max(0.6, s(0.32)), flat('#8a6b48')); beam(k, 'body', [s(3.6), s(2.6), s(-2.2)], [s(3.9), s(0.4), s(-2.4)], Math.max(0.5, s(0.24)), flat('#8a6b48')); // a root still holding on
  beam(k, 'body', [s(-0.6), s(5), s(2)], [s(-2.6), s(3), s(3.2)], Math.max(0.6, s(0.3)), flat('#8a6b48'));
  // where it was cut, new flesh closes in rings, and small ones bud off
k.box('body', s(-2.5), s(2.8), s(-2.1), s(2.2), s(2), s(2), lit, grain, { rot: [-0.7, 0.75, 0.2] });
  for (const [x, y, z, r] of [[3.4, 1.8, 0.6, 1.3], [3.9, 2.8, 1, 0.8], [2, 3.9, -1.7, 1], [-1.2, 4.6, -0.9, 0.8]]) k.box('body', s(x), s(y), s(z), s(r), s(r), s(r), flat('#c07a58', '#d79a72', 0.3), undefined, { rot: [0.5, 0.7, 0.2] });
  // eyes: one that watches you, and small ones that opened wherever there was room
  k.bone('head', 'body', 0, s(2.4), s(-3.2));
  const eye = (bone: string, x: number, y: number, z: number, w: number, h: number, ry: number, rx = 0): void => {
    k.box(bone, s(x), s(y) - s(0.25), s(z), s(w + 0.35), s(h + 0.4), s(1), deep, undefined, { rot: [rx, ry, 0] }).box(bone, s(x), s(y), s(z) - 0.0, s(w), s(h), s(1.3), '#d9c48e', { a: (f) => {
      const m = Math.max(1, Math.round(f.w * 0.34)), q = Math.max(1, Math.round(f.h * 0.75)), l = Math.round((f.w - m) / 2);
      f.eyes(deep, (g) => { g.glow('#ecd08c', 0, 0, f.w, f.h, 0.9); if (f.w > 3) g.p('#a8371f', l - 1, 0, m + 2, q); g.p(INK, l, Math.floor((f.h - q) / 2), m, q); }, (g) => g.p('#7a3a34', 0, 0, f.w, f.h));
      // an almond, not a window: the corners sink back into the flesh
      if (f.w > 3) for (let j = 0; j < f.h; j++) for (let i = 0; i < f.w; i++) { const ex = (i + 0.5) / f.w * 2 - 1, ey = (j + 0.5) / f.h * 2 - 1; if (Math.abs(ey) > 1.12 - ex * ex * 1.05) f.glow(deep, i, j, 1, 1, 0.01); }
    } }, { rot: [rx, ry, 0] });
  };
  eye('head', -1.1, 2.1, -3.6, 2.3, 1.5, 0.2);
  k.box('head', s(-1.1), s(3.5), s(-3.7), s(3.4), s(0.8), s(1.6), lit, grain, { rot: [0.25, 0.2, -0.1] });
  eye('head', 1.9, 1.5, -3.4, 1.2, 0.9, -0.45);
  k.box('head', s(1.9), s(2.35), s(-3.5), s(2), s(0.6), s(1.3), lit, grain, { rot: [0.2, -0.45, 0.14] });
  for (let i = 0; i < 13; i++) { // round the sides and up the slope
    const a = 0.9 + i * 0.62 + rnd(i, 21) * 0.3, up = 0.8 + (i * 1.37) % 3.2, r = 4.5 - up * 0.36, w = 0.6 + rnd(i, 22) * 0.55;
    eye('body', -Math.sin(a) * r, up, -Math.cos(a) * r, w, w * 0.8, a, 0.12 * up);
  }
  return { legLen: 0.3 };
};
