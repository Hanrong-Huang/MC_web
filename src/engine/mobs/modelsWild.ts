// New land and air animals.
import { Coat, Kit, Paint, mix, shade } from './rig';
import { Model, SIDES, blob, feathers, legs4, sideEye, beam } from './parts';

export const fox: Model = (k, v) => {
  const [c, d, w, sock] = v === 1 ? ['#e8edf0', '#c4ced6', '#ffffff', '#b8c2ca'] : v === 2 ? ['#6a6e78', '#454954', '#d8dce0', '#2a2c34'] : ['#d9752a', '#b85a1c', '#f8f0e2', '#3a2820'];
  const fur: Coat = { base: c, alt: d, rate: 0.14, top: mix(c, d, 0.35), belly: w, bellyUp: 0.24, noise: 0.1 };
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 7.6, 1);
  k.box('body', 0, 5.4, 1, 5.4, 5, 10.5, fur).box('body', 0, 5.2, -2.6, 6, 5.6, 4, fur, { f: (f) => f.p(w, 1, 1, 4, 5) });
  k.bone('tail', 'body', 0, 9, 6, 0.32).bone('tail2', 'tail', 0, 9, 11, 0.16);
  k.box('tail', 0, 6.8, 8.6, 3.8, 3.8, 5.4, { ...fur, belly: undefined, noise: 0.18 }).box('tail2', 0, 6.4, 13.6, 4.4, 4.4, 5.4, { ...fur, belly: undefined, noise: 0.18 }).box('tail2', 0, 7, 17.4, 3.2, 3.2, 3, w);
  k.bone('neck', 'body', 0, 9, -4).bone('head', 'neck', 0, 9.6, -4.4);
  k.box('head', 0, 7, -7.2, 7.6, 5.6, 5.4, { ...fur, belly: undefined }, {
    f: (f) => { f.p(w, 0, 3, 2, 3).p(w, 6, 3, 2, 3).p(w, 2, 4, 4, 2); f.pair(1, 2, { pupil: '#1a120e', white: v === 1 ? '#7ab8d8' : '#f4cf78', lid: d, w: 2, h: 1 }); f.p(d, 3, 0, 2, 2); },
    s: (f) => f.p(w, 0, 3, 3, 3),
  });
  k.box('head', 0, 7, -11.4, 3.2, 2.2, 3.4, { base: c, belly: w, bellyUp: 0.4 }, { f: (f) => f.p('#1c1614', 1, 0, 1, 1), t: (f) => f.p('#1c1614', 1, 0, 1, 1) });
  k.bone('jaw', 'head', 0, 7.2, -9.6);
  k.box('jaw', 0, 6.4, -11, 2.4, 0.8, 2.8, w);
  for (const [sx, S] of SIDES) {
    k.bone(`ear${S}`, 'head', sx * 2.6, 12.2, -6.4, 0, 0, sx * -0.1);
    k.box(`ear${S}`, sx * 2.6, 12, -6.4, 2.6, 3.6, 1.2, c, { f: (f) => f.p('#2c201a', 0, 0, f.w, 1).p(w, 1, 2, 1, 2), b: (f) => f.p('#2c201a', 0, 0, f.w, 2), s: (f) => f.p('#2c201a', 0, 0, 1, 2) }, { key: 'ear' });
  }
  legs4(k, { x: 1.7, zf: -2.8, zb: 5, h: 6, w: 1.9, fur: c, furLo: sock, knee: 3, paw: 0.8 });
  return { legLen: 6 / 16, babyHead: 1.4 };
};

/** variant bit 0: a stag's antlers; the rest picks the coat */
export const deer: Model = (k, v) => {
  const [c, d, b] = [['#a9713f', '#8a5830', '#efe0c4'], ['#8a6a50', '#6c503c', '#ddd0bc'], ['#c08a54', '#a06f3e', '#f6ead2']][(v >> 1) % 3];
  const stag = (v & 1) === 1;
  const fur: Coat = { base: c, alt: d, rate: 0.12, top: mix(c, d, 0.5), belly: b, bellyUp: 0.2, noise: 0.08 };
  const spots: Paint = { s: (f) => { for (let i = 0; i < 9; i++) f.p('#f6ead2', 2 + (i * 5) % (f.w - 4), 1 + (i * 3) % 4); }, t: (f) => { for (let i = 0; i < 7; i++) f.p('#f6ead2', (i * 3) % f.w, 1 + (i * 5) % f.h); } };
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 15.5, 1);
  k.box('body', 0, 12, 1, 7, 7.4, 15, fur, (v >> 1) === 2 || !stag ? spots : undefined).box('body', 0, 12, -4.6, 7.4, 8, 5, fur);
  k.box('body', 0, 13, 8.2, 5, 5, 1, b);
  k.bone('tail', 'body', 0, 18, 8.6, -0.45);
  k.box('tail', 0, 14.6, 9.2, 2.2, 4, 1.4, c, { b: (f) => f.p('#ffffff', 0, 0, f.w, f.h), s: (f) => f.p('#ffffff', 0, 1, 1, 3) });
  k.bone('neck', 'body', 0, 18, -6, -0.5);
  k.box('neck', 0, 16.6, -7.4, 3.8, 10, 4.6, fur, { f: (f) => f.p(b, 1, 3, 2, 4) });
  if (stag) k.box('neck', 0, 15.6, -7.4, 4.8, 5, 5.4, { base: d, alt: c, rate: 0.4, noise: 0.2 });
  k.bone('head', 'neck', 0, 25.4, -7.8, 0.6);
  k.box('head', 0, 23.4, -9.2, 4.6, 4.8, 5.4, fur, { s: (f) => { sideEye(f, 1, 1, d, '#17100c'); f.p(b, 0, 3, 3, 1); }, f: (f) => f.p(d, 1, 0, 3, 2) });
  k.box('head', 0, 23.4, -13.2, 3, 3, 3.4, { base: c, belly: b, bellyUp: 0.3 }, { f: (f) => f.p('#1c1412', 0, 0, 3, 2).p('#6a5a50', 1, 0), t: (f) => f.p(d, 1, 1, 1, 3) });
  k.bone('jaw', 'head', 0, 23.6, -11);
  k.box('jaw', 0, 22.8, -12.6, 2.2, 0.8, 2.8, b);
  for (const [sx, S] of SIDES) {
    k.bone(`ear${S}`, 'head', sx * 2.2, 27.2, -7.4, 0, sx * 0.25, sx * -0.95);
    k.box(`ear${S}`, sx * 2.2, 27, -7.4, 2, 4.4, 1, c, { f: (f) => f.p('#e9bfb0', 0, 1, 1, 2).p(b, 1, 1, 1, 3) }, { key: 'ear' });
    if (stag) {
      const h: Coat = { base: '#c8ab80', alt: '#a5875e', rate: 0.3, noise: 0.14 };
      const P = (x: number, y: number, z: number): [number, number, number] => [sx * x, y, z];
      beam(k, 'head', P(1.2, 27.6, -7.8), P(2.6, 31.6, -6.4), 1.2, h);
      beam(k, 'head', P(2.6, 31.6, -6.4), P(4.8, 35, -5.4), 1.1, h);
      beam(k, 'head', P(4.8, 35, -5.4), P(4.6, 39, -7.2), 0.9, h);
      beam(k, 'head', P(1.8, 29.4, -7.2), P(2.2, 32, -10.4), 0.8, h);
      beam(k, 'head', P(3.6, 33.2, -5.9), P(3.4, 36.8, -8.6), 0.8, h);
      beam(k, 'head', P(4.8, 35, -5.4), P(7, 37.6, -5.8), 0.8, h);
    }
  }
  legs4(k, { x: 2.3, zf: -4.4, zb: 6.8, h: 13.5, w: 2.1, wb: 2.4, fur: c, furLo: mix(c, d, 0.6), knee: 7, foot: '#241c18', footH: 1.4 });
  return { legLen: 13.5 / 16, babyHead: 1.25 };
};

export const panda: Model = (k) => {
  const w = '#f2f0ea', b = '#23232a', bd = '#17171c';
  const W: Coat = { base: w, alt: '#dedad0', rate: 0.2, noise: 0.07 }, K: Coat = { base: b, alt: bd, rate: 0.3, noise: 0.18 };
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 13, 2);
  k.box('body', 0, 8, 4, 16, 13, 14, W).box('body', 0, 7.4, 3, 17, 11, 11, W).box('body', 0, 8.6, -5, 15.4, 12, 6, K);
  k.bone('tail', 'body', 0, 12, 11);
  k.box('tail', 0, 11, 11.8, 4, 4, 2, W);
  k.bone('neck', 'body', 0, 16, -7).bone('head', 'neck', 0, 16, -8);
  k.box('head', 0, 10.6, -12, 13, 10, 9, W, {
    f: (f) => {
      f.p(b, 2, 3, 3, 3).p(b, 1, 4, 3, 3).p(b, 8, 3, 3, 3).p(b, 9, 4, 3, 3);
      f.eyes(b, (g) => { g.p('#0a0a0c', 3, 4, 1, 2).p('#ffffff', 3, 4).p('#0a0a0c', 9, 4, 1, 2).p('#ffffff', 9, 4); }, (g) => g.p('#55555e', 2, 5, 3, 1).p('#55555e', 8, 5, 3, 1));
    },
  });
  k.box('head', 0, 11, -17.2, 6, 4.4, 2, W, { f: (f) => f.p('#17171c', 2, 0, 2, 2).p('#6a6460', 1, 3, 4, 1) });
  for (const [sx, S] of SIDES) {
    k.bone(`ear${S}`, 'head', sx * 4.8, 20, -11, 0, 0, sx * -0.25);
    k.box(`ear${S}`, sx * 5, 19.6, -11, 4.2, 3.8, 2, K, { f: (f) => f.p('#4a4650', 1, 1, 2, 2) }, { key: 'ear' });
  }
  legs4(k, { x: 5, zf: -5, zb: 8.4, h: 8.4, w: 5.6, fur: K, foot: '#101014', footH: 1, paw: 0.8 });
  // a stem of bamboo it brings out to chew
  k.bone('snack', 'legFR', 5, 0.6, -8, -1.0, 0.5, 0);
  k.box('snack', 5, 0.4, -9, 1.2, 1.2, 12, { base: '#7fb84a', alt: '#5f9434', rate: 0.1 }, { s: (f) => { for (let x = 2; x < f.w; x += 4) f.p('#4c7a28', x, 0, 1, f.h); }, t: (f) => { for (let y = 2; y < f.h; y += 4) f.p('#4c7a28', 0, y, f.w, 1); } });
  k.box('snack', 6.4, 1, -13, 3, 0.4, 1.4, '#6fae3e').box('snack', 3.6, 1.2, -11.6, 3, 0.4, 1.4, '#6fae3e');
  return { legLen: 8 / 16, babyHead: 1.25 };
};

export const goat: Model = (k, v) => {
  const [c, d, b] = [['#e6e0d4', '#c8c0b0', '#f6f2ea'], ['#8a7560', '#6b5846', '#d8ccb8'], ['#4c4642', '#36312e', '#a39a90']][v % 3];
  const fur: Coat = { base: c, alt: d, rate: 0.25, belly: b, bellyUp: 0.14, noise: 0.13 };
  const shag: Paint = { a: (f) => { if (f.h < 6) for (let x = 0; x < f.w; x += 2) f.clear(x, f.h - 1 - (x % 4 ? 0 : 1), 1, 2); for (let x = 1; x < f.w; x += 3) f.p(d, x, 1, 1, f.h - 2); } };
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 13, 1);
  k.box('body', 0, 9.6, 1, 8, 8.4, 14, fur).box('body', 0, 10, -3.6, 8.8, 9.6, 7, { ...fur, noise: 0.18 }).box('body', 0, 7.2, 1, 8.6, 4, 14.4, fur, shag, { cut: true });
  k.bone('tail', 'body', 0, 17, 8, -0.5);
  k.box('tail', 0, 14, 8.6, 2, 3.4, 1.4, b);
  k.bone('neck', 'body', 0, 17, -6, -0.3);
  k.box('neck', 0, 14.8, -7.4, 5, 8, 5, fur);
  k.bone('head', 'neck', 0, 21, -8, 0.4);
  k.box('head', 0, 18.6, -11, 5, 5.6, 7.6, fur, {
    f: (f) => { f.p(b, 1, 2, 3, 4).p('#a56a62', 1, 4).p('#a56a62', 3, 4).p('#6a4a44', 1, 5, 3, 1); },
    s: (f) => { f.eyes(d, (g) => g.p('#e8b84a', 3, 1, 2, 2).p('#1a1410', 3, 2, 2, 1), (g) => g.p(d, 3, 1, 2, 2)); f.p(b, 0, 3, 2, 3); },
  });
  k.box('head', 0, 15.4, -12.8, 2, 3.4, 1.4, b); // beard
  for (const [sx, S] of SIDES) {
    k.bone(`ear${S}`, 'head', sx * 2.6, 22.8, -8.4, 0, 0, sx * -0.2);
    k.box(`ear${S}`, sx * 4.4, 21.8, -8.4, 3.4, 1.6, 1, c, { f: (f) => f.p('#d9a59a', 1, 0, 1, 1) }, { key: 'ear' });
    const h: Coat = { base: '#8d8478', alt: '#6c645a', rate: 0.35, noise: 0.14 };
    beam(k, 'head', [sx * 1.4, 23.6, -9], [sx * 1.8, 27, -7.8], 1.9, h);
    beam(k, 'head', [sx * 1.8, 27, -7.8], [sx * 2.6, 29.6, -5], 1.5, h);
    beam(k, 'head', [sx * 2.6, 29.6, -5], [sx * 3.2, 29.8, -2.6], 1, h);
  }
  legs4(k, { x: 2.6, zf: -4.4, zb: 6.2, h: 10.5, w: 2.8, fur, furLo: mix(c, d, 0.3), knee: 5, foot: '#3a322c', footH: 1.5 });
  return { legLen: 10.5 / 16, babyHead: 1.3, angry: false };
};

export const polar_bear: Model = (k) => {
  const c = '#f0eee4', d = '#dcd8c8';
  const fur: Coat = { base: c, alt: d, rate: 0.25, noise: 0.08, belly: '#d2cdbc', bellyUp: 0.12 };
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 15, 2);
  k.box('body', 0, 9.6, 5, 14.6, 12.6, 13, fur).box('body', 0, 10, -4, 13, 12.6, 9, fur).box('body', 0, 21.6, -3.6, 9, 2, 7, fur);
  k.bone('tail', 'body', 0, 17, 11.4);
  k.box('tail', 0, 15, 12, 3, 3, 1.6, c);
  k.bone('neck', 'body', 0, 17, -8);
  k.box('neck', 0, 12.4, -9.6, 9, 8.6, 5, fur);
  k.bone('head', 'neck', 0, 16.6, -11);
  k.box('head', 0, 12.6, -14.4, 8, 7.4, 7, fur, { f: (f) => { f.pair(1, 2, { pupil: '#1a1614', white: null, lid: d, w: 1, h: 2, shine: true }); } });
  k.box('head', 0, 12.6, -19, 4.8, 3.6, 3.4, fur, { f: (f) => f.p('#1e1a1a', 1, 0, 3, 2).p('#6a625a', 1, 3, 3, 1), t: (f) => f.p('#1e1a1a', 1, 0, 3, 1) });
  k.bone('jaw', 'head', 0, 12.8, -16);
  k.box('jaw', 0, 11.6, -18.4, 4, 1.3, 4, d, { t: (f) => f.p('#8a3a40', 1, 0, 2, 4) });
  for (const [sx, S] of SIDES) { k.bone(`ear${S}`, 'head', sx * 3.2, 19.6, -12.6); k.box(`ear${S}`, sx * 3.4, 19.4, -12.6, 2.4, 2.2, 1.2, c, { f: (f) => f.p('#a89a90', 1, 1) }, { key: 'ear' }); }
  legs4(k, { x: 4.4, zf: -5, zb: 8, h: 10, w: 5, d: 5.6, fur, foot: '#4a4642', footH: 1, paw: 1.4 });
  return { legLen: 10 / 16, babyHead: 1.25 };
};

export const penguin: Model = (k, v) => {
  const [b, w, y] = v === 1 ? ['#3a4a6a', '#eef2f6', '#f2d24a'] : ['#23262e', '#f4f4ef', '#f2b43a'];
  const K: Coat = { base: b, alt: shade(b, 0.78), rate: 0.25, noise: 0.13 };
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 5, 0);
  k.box('body', 0, 1, 0, 7, 10, 6, K, { f: (f) => { f.p(w, 1, 1, 5, 9).p(shade(w, 0.9), 1, 8, 5, 1).p(mix(w, y, 0.55), 1, 0, 5, 1).p(mix(w, y, 0.3), 2, 1, 3, 1); } });
  k.box('body', 0, 1.4, 0, 8, 7, 5.4, K, { f: (f) => f.p(w, 1, 0, 6, 7) });
  k.bone('tail', 'body', 0, 2, 3, -0.4);
  k.box('tail', 0, 0.8, 3.6, 3, 1.4, 2, b);
  k.bone('head', 'body', 0, 11, 0);
  k.box('head', 0, 10.6, -0.2, 5.6, 5.4, 5.4, K, {
    f: (f) => { f.p(w, 1, 3, 4, 2); f.pair(0, 1, { pupil: '#0c0c10', white: '#ffffff', lid: b, w: 2, h: 1 }); },
    s: (f) => { f.p(y, 2, 1, 2, 3).p(mix(y, w, 0.4), 1, 3, 2, 2); sideEye(f, 0, 1, b, '#0c0c10', '#ffffff', 1); },
  });
  k.box('head', 0, 12.4, -3.8, 2, 1.1, 2.6, { base: '#2e3038' }, { s: (f) => f.p('#f0843a', 0, 0, 2, 1), u: (f) => f.p('#f0843a', 0, 0, 2, 3) });
  for (const [sx, S] of SIDES) {
    k.bone(`wing${S}`, 'body', sx * 3.8, 10, 0, 0, 0, sx * 0.12);
    k.box(`wing${S}`, sx * 4.3, 2.8, 0, 1, 7.4, 3.4, K, { l: sx > 0 ? (f) => f.p(w, 0, 1, f.w, f.h - 2) : undefined, r: sx < 0 ? (f) => f.p(w, 0, 1, f.w, f.h - 2) : undefined });
    k.bone(`leg${S}`, 'root', sx * 1.9, 1.6, 0.4);
    k.box(`leg${S}`, sx * 1.9, 0, -0.8, 2.8, 1, 3.8, '#e88a30', { t: (f) => f.p('#b8641c', 0, 0).p('#b8641c', 2, 0) }, { key: 'ft' });
  }
  return { legLen: 2.4 / 16, babyHead: 1.2 };
};

export const duck: Model = (k, v) => {
  // 0 drake, 1 hen, 2 white
  const [c, h, bill, ring] = [['#a89a8a', '#1f6a4a', '#e8c23a', '#f4f4ee'], ['#a07a50', '#8a6540', '#d88a3a', null], ['#f6f4ec', '#f6f4ec', '#f0a030', null]][v % 3] as [string, string, string, string | null];
  const fur: Coat = { base: c, alt: shade(c, 0.8), rate: v === 1 ? 0.4 : 0.15, noise: 0.1, belly: mix(c, '#ffffff', 0.4), bellyUp: 0.25 };
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 4.4, 0);
  k.box('body', 0, 2.4, 0.4, 5.4, 4.6, 8.4, fur, v === 0 ? { f: (f) => f.p('#7a4a34', 0, 0, 5, 3) } : undefined).box('body', 0, 2.2, 0, 4.4, 1, 6.6, fur);
  k.bone('tail', 'body', 0, 6, 4.4, 0.35);
  k.box('tail', 0, 5, 5.4, 3.4, 1.6, 2.6, v === 0 ? '#23242a' : c).box('tail', 0, 6.4, 5.8, 1.2, 1.4, 1.2, v === 0 ? '#23242a' : c);
  k.bone('neck', 'body', 0, 6, -3.2);
  k.box('neck', 0, 5.4, -3.6, 2.6, 4.6, 2.6, h, ring ? { a: (f) => { if (f.h > 2) f.p(ring, 0, 3, f.w, 1); } } : undefined);
  k.bone('head', 'neck', 0, 9.6, -3.8);
  k.box('head', 0, 9, -4.2, 3.4, 3.4, 3.8, { base: h, noise: 0.1 }, { s: (f) => { sideEye(f, 1, 1, shade(h, 0.8), '#101010', '#ffffff', 1); if (v === 1) f.p('#5a4028', 0, 1, 1, 1).p('#5a4028', 2, 1, 2, 1); }, t: (f) => { if (v === 0) f.p('#2f8a62', 1, 1, 1, 2); } });
  k.box('head', 0, 9.6, -7.4, 2.4, 0.9, 3, bill, { t: (f) => f.p(shade(bill, 0.7), 0, 2, 2, 1) });
  k.bone('jaw', 'head', 0, 9.6, -6);
  k.box('jaw', 0, 9, -7.2, 2, 0.6, 2.4, shade(bill, 0.8));
  for (const [sx, S] of SIDES) {
    k.bone(`wing${S}`, 'body', sx * 2.7, 6.6, -1.4);
    k.box(`wing${S}`, sx * 3.1, 3.4, 0.9, 0.9, 3.4, 6.4, fur, { a: (f) => { if (f.w > 3) { feathers(f, shade(c, 0.75), 2); if (v === 0) f.p('#3a6ad0', 3, 2, 3, 1).p('#ffffff', 3, 1, 3, 1); } } }, { key: 'wing' });
    k.bone(`leg${S}`, 'root', sx * 1.4, 2.6, 0.8);
    k.box(`leg${S}`, sx * 1.4, 0.4, 0.8, 0.8, 2.4, 0.8, '#e8863a', undefined, { key: 'lg' }).box(`leg${S}`, sx * 1.4, 0, -0.2, 2.2, 0.5, 2.8, '#e8863a', undefined, { key: 'ft' });
  }
  return { legLen: 2.8 / 16, babyHead: 1.35 };
};

export const frog: Model = (k, v) => {
  const [c, d, b] = [['#5fa044', '#3f7a30', '#d8e0a0'], ['#c87a3a', '#96552a', '#f0dcae'], ['#4a9ad0', '#2a6496', '#d8ecf0']][v % 3];
  const fur: Coat = { base: c, alt: d, rate: 0.16, belly: b, bellyUp: 0.4, noise: 0.1 };
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 3, 1, 0.16);
  k.box('body', 0, 1.6, 0, 7, 3.8, 8, fur, { t: (f) => { for (const x of [1, 5]) f.p(d, x, 1, 1, 6); f.dots(d, 6); }, f: (f) => f.p(shade(d, 0.7), 0, 1, 7, 1) });
  k.bone('throat', 'body', 0, 2.6, -3.4);
  k.box('throat', 0, 1.4, -3, 5, 2, 2.4, b);
  for (const [sx, S] of SIDES) {
    k.bone(`eye${S}`, 'body', sx * 2.4, 5, -2.4);
    const eyeP = (f: import('./rig').Face): void => { f.eyes(d, (g) => g.p('#f0c838', 0, 1, 3, 2).p('#14120a', 1, 1, 1, 2), (g) => g.p(d, 0, 2, 3, 1)); };
    k.box(`eye${S}`, sx * 2.9, 4.4, -2.2, 2.5, 2.7, 2.7, c, { s: eyeP, f: eyeP }, { key: 'eye' });
    k.bone(`legF${S}`, 'root', sx * 3, 2.4, -2, 0, sx * -0.4, 0);
    k.box(`legF${S}`, sx * 3.6, 0, -2.4, 1.4, 2.6, 1.4, c, undefined, { key: 'lf' }).box(`legF${S}`, sx * 3.6, 0, -3.4, 2.6, 0.5, 2.6, d, undefined, { key: 'ff' });
    k.bone(`legB${S}`, 'root', sx * 3.4, 2.4, 3.6).bone(`kneeB${S}`, `legB${S}`, sx * 4.2, 2.6, 0.8);
    k.box(`legB${S}`, sx * 4, 1, 2.4, 1.8, 2.4, 4.8, c, { s: (f) => f.p(d, 1, 0, 1, f.h).p(d, 3, 0, 1, f.h) }, { key: 'lb' });
    k.box(`kneeB${S}`, sx * 4.6, 0, 2.2, 1.3, 1.2, 4, d, undefined, { key: 'sb' }).box(`kneeB${S}`, sx * 4.8, 0, 0, 2.6, 0.5, 3, d, undefined, { key: 'fb' });
  }
  return { legLen: 2.4 / 16, babyHead: 1 };
};

export const hedgehog: Model = (k, v) => {
  const [c, d, f0] = v === 1 ? ['#c8b48e', '#8a7452', '#f4e8d0'] : ['#7a5c40', '#46321f', '#d8b890'];
  const quill: Coat = { base: c, alt: d, rate: 0.4, noise: 0.26 };
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 3.6, 0.6);
  k.box('body', 0, 1.2, 0.8, 6, 4.6, 7.6, quill, { a: (f) => { for (let y = 0; y < f.h; y++) for (let x = y % 2; x < f.w; x += 2) f.p(y % 4 < 2 ? d : mix(c, '#f8ecd0', 0.55), x, y); } });
  for (let r = 0; r < 4; r++) for (let i = -1; i <= 1; i++) k.box('body', i * 2 + (r % 2 ? 0.6 : -0.4), 5.4 - Math.abs(i) * 0.5, -1.6 + r * 1.9, 0.8, 1.8, 0.8, { base: mix(c, '#f8ecd0', 0.3), noise: 0.1 }, { a: (f) => f.p(d, 0, f.h - 1, f.w, 1) }, { key: 'q', rot: [0.5, 0, i * -0.4] });
  k.bone('head', 'body', 0, 3, -2.8);
  k.box('head', 0, 1, -4.2, 4.2, 3.6, 3, { base: f0, alt: shade(f0, 0.85), rate: 0.15 }, { s: (f) => sideEye(f, 1, 1, shade(f0, 0.7), '#120d0a', '#ffffff', 1), t: (f) => f.p(c, 0, 1, 4, 2) });
  k.box('head', 0, 1.2, -6.4, 1.8, 1.6, 2, f0, { f: (f) => f.p('#17100e', 0, 0, 2, 1), t: (f) => f.p('#17100e', 0, 0, 2, 1) });
  for (const [sx, S] of SIDES) {
    k.bone(`ear${S}`, 'head', sx * 1.7, 4.2, -3.4); k.box(`ear${S}`, sx * 1.8, 4, -3.4, 1.4, 1.2, 0.6, f0, undefined, { key: 'ear' });
    for (const [e, z] of [['F', -1.4], ['B', 2.6]] as [string, number][]) { k.bone(`leg${e}${S}`, 'root', sx * 1.8, 1.6, z); k.box(`leg${e}${S}`, sx * 1.8, 0, z, 1.3, 1.6, 1.6, shade(f0, 0.75), undefined, { key: 'l' }); }
  }
  return { legLen: 1.8 / 16, babyHead: 1.2 };
};

export const red_panda: Model = (k) => {
  const c = '#b5502a', d = '#8a3a1e', w = '#f6ecda', b = '#2a1d1a';
  const fur: Coat = { base: c, alt: d, rate: 0.2, top: mix(c, '#d87840', 0.3), belly: b, bellyUp: 0.22, noise: 0.12 };
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 6, 1);
  k.box('body', 0, 3.8, 1, 5.6, 5, 9.4, fur);
  k.bone('tail', 'body', 0, 7.4, 5.4, 0.2).bone('tail2', 'tail', 0, 7.4, 11, 0.25);
  const rings: Paint = { s: (f) => { for (let x = 0; x < f.w; x += 4) f.p('#e8b078', x, 0, 2, f.h); }, t: (f) => { for (let y = 0; y < f.h; y += 4) f.p('#e8b078', 0, y, f.w, 2); }, u: (f) => { for (let y = 0; y < f.h; y += 4) f.p('#e8b078', 0, y, f.w, 2); } };
  k.box('tail', 0, 5.8, 8.2, 3.4, 3.4, 6, { base: c, noise: 0.14 }, rings).box('tail2', 0, 5.8, 13.8, 3.6, 3.6, 6, { base: c, noise: 0.14 }, rings).box('tail2', 0, 6.4, 17.2, 2.6, 2.6, 1.4, d);
  k.bone('neck', 'body', 0, 7.4, -3.6).bone('head', 'neck', 0, 7.6, -4);
  k.box('head', 0, 5.2, -6, 7, 5.4, 4.6, { base: c, alt: d, rate: 0.1, noise: 0.08 }, {
    f: (f) => { f.p(w, 0, 2, 2, 3).p(w, 5, 2, 2, 3).p(w, 1, 1, 1, 1).p(w, 5, 1, 1, 1).p(w, 2, 3, 3, 2).p(d, 1, 3, 1, 2).p(d, 5, 3, 1, 2); f.eyes(d, (g) => g.p('#120c0a', 1, 2, 1, 1).p('#120c0a', 5, 2, 1, 1).p('#ffffff', 1, 2, 0, 0)); },
    s: (f) => f.p(w, 0, 2, 2, 3),
  });
  k.box('head', 0, 5.4, -9, 2.8, 2.2, 1.6, w, { f: (f) => f.p('#1a1210', 1, 0, 1, 1).p('#8a6a5a', 0, 1, 3, 1) });
  for (const [sx, S] of SIDES) { k.bone(`ear${S}`, 'head', sx * 2.6, 10, -5, 0, 0, sx * -0.3); k.box(`ear${S}`, sx * 2.7, 9.8, -5, 2.4, 2.4, 1.2, w, { f: (f) => f.p(d, 0, 1, 1, 1).p(c, 1, 1) }, { key: 'ear' }); }
  legs4(k, { x: 1.9, zf: -2.4, zb: 4.4, h: 4.6, w: 2.2, fur: b, paw: 0.8 });
  return { legLen: 4.6 / 16, babyHead: 1.35 };
};

const PARROTS: [string, string, string][] = [['#d8322e', '#2f5fd0', '#f2c83a'], ['#2f74d8', '#f2c83a', '#1f4aa0'], ['#4fb848', '#d8443a', '#2f8a3a'], ['#38b8c8', '#8ae0e0', '#1f7a90'], ['#9aa0a8', '#d8443a', '#6c727a']];
export const PARROT_N = PARROTS.length;
export const parrot: Model = (k, v) => {
  const [c, w, t] = PARROTS[v % PARROT_N];
  const fur: Coat = { base: c, alt: shade(c, 0.84), rate: 0.16, noise: 0.08 };
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 3, 0, -0.42);
  k.box('body', 0, 1.6, 0, 3.4, 6.4, 3.4, fur, { f: (f) => f.p(mix(c, '#ffffff', 0.18), 1, 1, 1, 4) });
  k.bone('tail', 'body', 0, 2, 1.6, -0.1);
  k.box('tail', 0, -3.4, 1.8, 2, 6, 1, { base: t, alt: w, rate: 0.2 }, { a: (f) => { if (f.h > 3) f.p(w, 0, f.h - 2, 1, 2); } });
  k.bone('head', 'body', 0, 8, 0, 0.42);
  k.box('head', 0, 7.4, -0.4, 3, 3.4, 3.4, fur, { s: (f) => { f.p('#f4f0e8', 0, 1, 2, 1); sideEye(f, 1, 1, c, '#101010', null, 1); } });
  k.box('head', 0, 8.2, -2.7, 1.2, 1.8, 1.4, v === 1 || v === 4 ? '#2a2a2e' : '#d8cdb8').box('head', 0, 7.4, -2.6, 0.9, 1, 0.9, '#2a2a2e');
  k.bone('crest', 'head', 0, 10.6, 0, 0.5);
  k.box('crest', 0, 10.4, 0.8, 0.8, 2.6, 2, w);
  for (const [sx, S] of SIDES) {
    k.bone(`wing${S}`, 'body', sx * 1.8, 7.4, 0.2);
    k.box(`wing${S}`, sx * 2.1, 2.2, 0.6, 0.8, 5.6, 3, { base: w, alt: shade(w, 0.8), rate: 0.2 }, { a: (f) => { if (f.h > 3) f.p(c, 0, 0, f.w, 2).p(t, 0, f.h - 1, f.w, 1); } }, { key: 'wing' });
    k.bone(`leg${S}`, 'root', sx * 0.9, 1.6, 0);
    k.box(`leg${S}`, sx * 0.9, 0, 0, 0.7, 2, 0.7, '#8a8a90', undefined, { key: 'l' }).box(`leg${S}`, sx * 0.9, 0, -0.5, 1.1, 0.4, 1.6, '#6a6a70', undefined, { key: 'f' });
  }
  return { legLen: 1.8 / 16, babyHead: 1.2 };
};

export const bee: Model = (k) => {
  const y = '#f2b832', b = '#33241a';
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 4, 0);
  k.box('body', 0, 1.6, 0.6, 5.4, 5, 8, { base: y, alt: '#d8982a', rate: 0.2, noise: 0.12 }, {
    s: (f) => f.p(b, 3, 0, 2, f.h).p(b, 6, 0, 1, f.h).p('#fbe08a', 0, 0, 2, 2), t: (f) => f.p(b, 0, 3, f.w, 2).p(b, 0, 6, f.w, 1).p('#fbe08a', 1, 0, 3, 2), u: (f) => f.p(b, 0, 3, f.w, 2),
    b: (f) => f.p(b, 0, 0, f.w, f.h).p('#5a4030', 1, 1, 3, 3),
  });
  k.box('body', 0, 3.6, 5.2, 0.6, 0.6, 1.4, '#1c1410');
  k.bone('head', 'body', 0, 4, -3.4);
  k.box('head', 0, 2, -4.6, 4.8, 4.2, 2.4, { base: mix(y, b, 0.15), noise: 0.1 }, { f: (f) => { f.pair(0, 1, { pupil: '#17100c', white: null, lid: b, w: 1, h: 2, shine: true }); f.p(b, 2, 3); }, s: (f) => f.p('#17100c', 0, 1, 1, 2) });
  for (const [sx, S] of SIDES) {
    k.bone(`ear${S}`, 'head', sx * 1.2, 6, -5.2, -0.5); k.box(`ear${S}`, sx * 1.2, 5.8, -5.4, 0.5, 2.2, 0.5, b, undefined, { key: 'an' });
    k.bone(`wing${S}`, 'body', sx * 1.2, 6.6, -0.6, 0.1, sx * -0.35, 0);
    k.box(`wing${S}`, sx * 4.2, 6.7, 1, 6, 0.15, 4.4, '#dff0fa', { t: (f) => f.p('#a8c8dc', 0, 1, f.w, 1).p('#a8c8dc', 2, 0, 1, f.h) }, { layer: 'jelly', key: 'w' });
    for (let i = 0; i < 2; i++) k.box('body', sx * 1.6, 0.6, -1.4 + i * 2.4, 0.6, 1.4, 0.6, b, undefined, { key: 'lg' });
  }
  k.bone('pollen', 'body', 0, 1.6, 2);
  for (const sx of [-1, 1]) k.box('pollen', sx * 2, 0.8, 2.6, 1.4, 1.4, 1.4, '#fff0a0', undefined, { key: 'pl' });
  return { legLen: 0.2, jelly: 0.5, babyHead: 1.25 };
};

export const capybara: Model = (k, v) => {
  const [c, d] = v === 1 ? ['#a87c52', '#8a6240'] : ['#8c6244', '#6e4a32'];
  const fur: Coat = { base: c, alt: d, rate: 0.28, top: mix(c, d, 0.5), belly: mix(c, '#d8b890', 0.35), bellyUp: 0.2, noise: 0.14 };
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 10, 2);
  k.box('body', 0, 5, 2, 10, 9.4, 16, fur).box('body', 0, 5.4, 4, 11, 8.4, 11, fur);
  k.bone('neck', 'body', 0, 12, -5).bone('head', 'neck', 0, 12.4, -6);
  k.box('head', 0, 8.6, -10.4, 7, 7, 9.6, fur, {
    s: (f) => { f.eyes(d, (g) => g.p('#17100c', 5, 1, 2, 1).p('#ffffff', 5, 1).p(d, 5, 0, 2, 1), (g) => g.p(d, 5, 1, 2, 1)); f.p(d, 0, 4, 3, 1); },
    t: (f) => f.p(d, 2, 0, 3, 2),
  });
  k.box('head', 0, 8.6, -15.8, 6, 5.4, 2, { base: mix(c, d, 0.6), alt: d, rate: 0.2 }, { f: (f) => f.p('#2a1c16', 1, 1).p('#2a1c16', 4, 1).p('#2a1c16', 2, 3, 2, 1).p(mix(c, '#e8d0b0', 0.4), 1, 4, 4, 1) });
  for (const [sx, S] of SIDES) { k.bone(`ear${S}`, 'head', sx * 2.8, 15.2, -7.2); k.box(`ear${S}`, sx * 3, 15, -7.2, 1.6, 1.6, 1, d, undefined, { key: 'ear' }); }
  k.bone('orange', 'head', 0, 15.6, -9);
  k.box('orange', 0, 15.6, -9, 3.2, 2.8, 3.2, { base: '#f09a2c', alt: '#d87f1c', rate: 0.2, noise: 0.06 }).box('orange', 0, 18.2, -9, 0.8, 0.8, 0.8, '#4a8a34').box('orange', 1, 18.6, -9, 1.6, 0.3, 1, '#6ab04a');
  legs4(k, { x: 3.2, zf: -3.6, zb: 7.6, h: 6.4, w: 3, fur, foot: '#3a2820', footH: 1, paw: 0.7 });
  return { legLen: 6.4 / 16, babyHead: 1.3 };
};

export const camel: Model = (k) => {
  const c = '#cfa66a', d = '#a9804a';
  const fur: Coat = { base: c, alt: d, rate: 0.16, belly: '#e4c894', bellyUp: 0.12, noise: 0.09 };
  const wool: Coat = { base: d, alt: '#8a6636', rate: 0.35, noise: 0.18 };
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 24, 1);
  k.box('body', 0, 19, 1, 11, 11, 20, fur).box('body', 0, 29.6, -3.4, 6.6, 5, 6, wool).box('body', 0, 29.6, 6, 6.6, 4.6, 6, wool).box('body', 0, 34, -3.4, 4, 1.6, 3.6, wool);
  k.bone('tail', 'body', 0, 27, 11, 0.2);
  k.box('tail', 0, 18, 11.4, 1.4, 9, 1, c).box('tail', 0, 15.6, 11.4, 2.2, 3, 1.6, d);
  k.bone('neck', 'body', 0, 24, -8.4, 0);
  k.box('neck', 0, 20, -12, 5, 6, 8, fur).box('neck', 0, 23, -15.4, 4.4, 16, 4.6, fur, { f: (f) => { for (let y = 8; y < 15; y += 2) f.p(d, 1, y, 2, 1); } });
  k.bone('head', 'neck', 0, 38, -15.4);
  k.box('head', 0, 36.6, -17, 5, 5.4, 7, fur, { s: (f) => { sideEye(f, 2, 1, d, '#17100c'); f.p(d, 2, 0, 2, 1); } }).box('head', 0, 36.4, -22.4, 4.6, 4, 4.4, fur, { f: (f) => f.p('#6a4a30', 1, 0).p('#6a4a30', 3, 0).p('#7a583a', 1, 2, 3, 1) });
  k.bone('jaw', 'head', 0, 36.8, -19);
  k.box('jaw', 0, 35.6, -21.8, 3.8, 1.2, 4.6, '#e4c894');
  k.box('head', 0, 41.6, -16, 3.6, 1.4, 4, wool);
  for (const [sx, S] of SIDES) { k.bone(`ear${S}`, 'head', sx * 2.2, 41.4, -14.6, 0, 0, sx * -0.6); k.box(`ear${S}`, sx * 2.4, 41, -14.6, 1.6, 2.2, 1, c, undefined, { key: 'ear' }); }
  legs4(k, { x: 3.6, zf: -6, zb: 8, h: 20, w: 3, fur, knee: 10, foot: '#7a5a34', footH: 1, paw: 1 });
  return { legLen: 20 / 16, babyHead: 1.2 };
};

/** Shroomling: a waddling toadstool with a shy face under its cap. */
export const shroomling: Model = (k, v) => {
  const [cap, spot, gill] = [['#c8352c', '#f8ece0', '#e8c8b0'], ['#8a6242', '#c8a27a', '#d8c0a0'], ['#4a6ad0', '#bfe8ff', '#c8d0ec']][v % 3];
  const stem: Coat = { base: '#ece0c8', alt: '#d2c4a6', rate: 0.2, noise: 0.08 };
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 2, 0);
  k.box('body', 0, 1.6, 0, 6, 7, 5.6, stem, {
    f: (f) => { f.pair(1, 2, { pupil: '#2a1c18', white: null, lid: '#b8a684', w: 1, h: 2, shine: true }); f.p('#e89a8a', 0, 4).p('#e89a8a', 5, 4).p('#8a5a4a', 2, 4, 2, 1); },
  });
  k.bone('head', 'body', 0, 8, 0);
  k.box('head', 0, 7.6, 0, 13, 3.4, 13, { base: cap, alt: shade(cap, 0.86), rate: 0.15, noise: 0.07 }, {
    u: (f) => { f.p(gill, 0, 0, f.w, f.h); for (let x = 0; x < f.w; x += 2) f.p(shade(gill, 0.8), x, 0, 1, f.h); },
    a: (f) => { if (f.h < 5) { for (const x of [2, 7, 11]) f.p(spot, x, 0, 2, 2); f.p(shade(cap, 0.75), 0, f.h - 1, f.w, 1); } },
    t: (f) => { if (v === 2) f.glow(spot, 2, 2, 2, 2, 0.7).glow(spot, 9, 9, 2, 2, 0.7); else f.p(spot, 2, 2, 2, 2).p(spot, 9, 9, 2, 2); },
  });
  k.box('head', 0, 10.8, 0, 9, 2.6, 9, { base: cap, alt: shade(cap, 0.86), rate: 0.15, noise: 0.07 }, { a: (f) => { if (f.h < 5) f.p(spot, 5, 0, 2, 2); }, t: (f) => { if (v === 2) f.glow(spot, 2, 5, 3, 2, 0.7).glow(spot, 6, 1, 2, 2, 0.7); else f.p(spot, 2, 5, 3, 2).p(spot, 6, 1, 2, 2); } }).box('head', 0, 13.2, 0, 5, 1.2, 5, cap);
  for (const [sx, S] of SIDES) {
    k.bone(`arm${S}`, 'body', sx * 3, 5.4, 0, 0, 0, sx * -0.3); k.box(`arm${S}`, sx * 3.6, 3, 0, 1.4, 2.8, 1.4, stem, undefined, { key: 'a' });
    k.bone(`leg${S}`, 'root', sx * 1.6, 2, 0); k.box(`leg${S}`, sx * 1.6, 0, -0.2, 2, 2.2, 2.6, shade('#ece0c8', 0.85), undefined, { key: 'l' });
  }
  return { legLen: 2.2 / 16, babyHead: 1.1 };
};
