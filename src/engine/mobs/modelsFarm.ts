// The original overworld animals, redrawn: pig, cow, sheep, chicken, rabbit,
// wolf, cat, horse and bat.
import { Coat, Kit, Paint, mix, shade } from './rig';
import { Model, SIDES, blob, feathers, legs4, sideEye } from './parts';
import { CAT_COATS, HORSE_COATS, RABBIT_COATS, SHEEP_COATS } from '../MobModels';

export const pig: Model = (k, v) => {
  const [c, d, belly] = v === 1 ? ['#d18a5e', '#b9734a', '#e7ad84'] : v === 2 ? ['#efcfc4', '#dfb8ac', '#f8e2da'] : ['#eda09c', '#dd8a88', '#f7bfb8'];
  const spot = v === 1 ? '#54321f' : '#7a6c68';
  const fur: Coat = { base: c, alt: d, rate: 0.12, belly, top: mix(c, d, 0.5), noise: 0.09 };
  const spots: Paint | undefined = v ? { s: (f) => { blob(f, spot, 4, 2.5, 2.4, 1.8); blob(f, spot, 11.5, 4.5, 2, 2.2); }, t: (f) => { blob(f, spot, 3, 4, 2, 2.6); blob(f, spot, 7.5, 11, 2, 2); } } : undefined;
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 10, 1);
  k.box('body', 0, 6, 1, 10, 8.5, 16, fur, spots);
  k.box('body', 0, 6.6, 1.2, 10.8, 6, 13, fur, spots); // round flanks
  k.bone('tail', 'body', 0, 12, 9);
  k.box('tail', 0, 11.5, 9.8, 1, 1, 2, d).box('tail', 0.8, 12, 10.8, 1, 2, 1, d).box('tail', 0, 13.4, 10.8, 1.4, 1, 1, d);
  k.bone('head', 'body', 0, 12, -6.5);
  k.box('head', 0, 8, -10.5, 8, 8, 7.5, { ...fur, belly: undefined }, {
    f: (f) => {
      if (v === 2) blob(f, spot, 6.5, 1.5, 2, 1.8);
      f.p(mix(c, '#e0565e', 0.28), 0, 5, 1, 2).p(mix(c, '#e0565e', 0.28), 7, 5, 1, 2);
      f.pair(1, 3, { pupil: '#2a1a1c', white: '#ffffff', lid: d, h: 2, w: 2 });
      f.p(d, 2, 7, 4, 1);
    },
    s: (f) => { f.p(mix(c, '#e0565e', 0.2), 1, 5, 2, 2); },
  });
  k.box('head', 0, 8.8, -15, 4.6, 3.4, 2, mix(c, '#ffd9d4', 0.4), { f: (f) => { f.p('#8c4450', 1, 1, 1, 2).p('#8c4450', f.w - 2, 1, 1, 2).p(mix(c, '#ffffff', 0.5), 0, 0, f.w, 1); } });
  for (const [sx, S] of SIDES) {
    k.bone(`ear${S}`, 'head', sx * 3, 16, -11, 0.5, 0, sx * -0.25);
    k.box(`ear${S}`, sx * 3, 13.4, -12, 3, 3, 1, d, { f: (f) => f.p(mix(c, '#c65a60', 0.45), 1, 0, 1, 2) }, { key: 'ear' });
  }
  legs4(k, { x: 3, zf: -4.5, zb: 7, h: 6.5, w: 4, fur: c, foot: '#5a3a36', footH: 1 });
  return { legLen: 6 / 16, babyHead: 1.35 };
};

export const cow: Model = (k, v) => {
  const [c, d, w] = v === 1 ? ['#96502c', '#7c3e20', '#f0e4d0'] : v === 2 ? ['#77604a', '#5e4a38', '#c2ae90'] : ['#443026', '#33231b', '#efeae0'];
  const fur: Coat = { base: c, alt: d, rate: 0.16, noise: v === 2 ? 0.2 : 0.11, belly: v ? w : undefined, bellyUp: 0.16 };
  const patches: Paint = v === 0 ? {
    s: (f) => { blob(f, w, 4, 3.4, 3.2, 2.6); blob(f, w, 12.5, 6.4, 3.6, 3); blob(f, w, 16.6, 1.4, 1.8, 1.8); f.p(w, 6, 9, 9, 1); },
    t: (f) => { blob(f, w, 3, 5, 2.8, 3); blob(f, w, 9.5, 12, 2.6, 3.4); },
    b: (f) => blob(f, w, 9, 3, 2.6, 3), f: (f) => blob(f, w, 3, 7, 3, 2.4),
  } : v === 2 ? { s: (f) => { for (let x = 0; x < f.w; x += 2) f.p(d, x, f.h - 3 - (x % 3), 1, 3); } } : {};
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 17, 1);
  k.box('body', 0, 12, 1, 12, 10, 18, fur, patches);
  k.box('body', 0, 21.2, 7, 7, 1.4, 5, fur); // hip bones
  k.box('body', 0, 21.2, -4.5, 6, 1.6, 5, fur, v ? undefined : { a: (f) => blob(f, w, 3, 3, 2, 2) }); // withers
  if (v === 2) k.box('body', 0, 9.6, 1, 12.6, 3, 17, { base: d, alt: c, rate: 0.4 }, { s: (f) => { for (let x = 0; x < f.w; x += 3) f.clear(x, 2, 1, 1); } }, { cut: true });
  k.box('body', 0, 10.6, 5.5, 5, 2, 5, '#eaa6a6', { u: (f) => f.p('#d98a8e', 1, 1).p('#d98a8e', 3, 1).p('#d98a8e', 1, 3).p('#d98a8e', 3, 3) });
  k.bone('tail', 'body', 0, 21, 10, -0.12);
  k.box('tail', 0, 12, 10.5, 1, 9, 1, c).box('tail', 0, 10, 10.5, 2, 3, 2, v === 0 ? w : d);
  k.bone('neck', 'body', 0, 20, -7);
  k.box('neck', 0, 14.5, -9, 7, 8, 5, fur, v === 0 ? { s: (f) => blob(f, w, 3, 5, 2, 2) } : undefined);
  k.bone('head', 'neck', 0, 20.5, -9.5);
  k.box('head', 0, 17, -13, 7.6, 7.5, 6, fur, {
    f: (f) => {
      if (v === 1) f.p(w, 1, 0, 6, 8); else f.p(w, 3, 0, 2, 5).p(w, 2, 4, 4, 4);
      f.pair(0, 2, { pupil: '#140f10', white: '#ffffff', lid: d, w: 2, h: 2 });
    },
    s: (f) => { if (v === 1) f.p(w, 0, 1, 4, 6); },
    t: (f) => { f.p(v === 1 ? w : mix(w, c, 0.2), 3, 0, 2, 4); },
  });
  k.box('head', 0, 16, -16.6, 6.2, 4.4, 2.4, v === 2 ? '#a58a72' : '#d9b6a6', {
    f: (f) => { f.p('#6a4038', 1, 1, 1, 2).p('#6a4038', f.w - 2, 1, 1, 2).p('#b98f82', 1, 3, f.w - 2, 1); },
    t: (f) => f.p(v === 2 ? c : w, 1, 0, f.w - 2, 2),
  });
  for (const [sx, S] of SIDES) {
    k.bone(`ear${S}`, 'head', sx * 3.8, 22.5, -11.5, 0, 0, sx * -0.35);
    k.box(`ear${S}`, sx * 5.6, 21.4, -11.5, 4, 2.2, 1, c, { f: (f) => f.p('#d59a94', 1, 1, 2, 1) }, { key: 'ear' });
    k.box('head', sx * 3.4, 24, -11.6, 1.4, 2.4, 1.4, { base: '#e4dccb', alt: '#b9ad98', rate: 0.2 }, { a: (f) => f.p('#8d8170', 0, f.h - 1, f.w, 1) }, { key: 'horn', rot: [0, 0, sx * -0.6], at: [sx * 3.4, 24, -11.6] });
    k.box('head', sx * 4.9, 25.4, -11.6, 1, 2, 1, '#cfc5b2', undefined, { key: 'horn2' });
  }
  const sock: Paint = v === 0 ? { a: (f) => { if (f.h > 6) f.p(w, 0, 5, f.w, f.h - 5); } } : {};
  legs4(k, { x: 3.9, zf: -5.5, zb: 7.8, h: 12.5, w: 3.8, fur, knee: 6, foot: '#2a1f1a', footH: 2, furLo: v === 0 ? w : c, paint: sock });
  return { legLen: 12 / 16, babyHead: 1.3 };
};

export const sheep: Model = (k, v) => {
  const [wool, wool2] = SHEEP_COATS[v] ?? SHEEP_COATS[0];
  const skin = v === 3 ? '#3a3230' : '#e2c6ae', skinD = v === 3 ? '#2a2422' : '#cba98f';
  const W: Coat = { base: wool, alt: shade(wool2, 0.93), rate: 0.3, noise: 0.1 };
  const curls: Paint = { a: (f) => { for (let y = 1; y < f.h; y += 3) for (let x = (y % 2) * 2; x < f.w; x += 4) { f.p(shade(wool, 0.86), x, y, 2, 1); f.p(shade(wool, 1.05), x + 1, y - 1); } } };
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 15, 1);
  k.box('body', 0, 12, 1, 8, 6.5, 15, { base: skin, alt: skinD });
  k.bone('wool', 'body', 0, 15, 1);
  k.box('wool', 0, 10.6, 1, 12, 9.6, 18, W, curls).box('wool', 0, 11.4, 1, 13.4, 7.6, 15.4, W, curls).box('wool', 0, 19.6, 1, 9.4, 1.6, 14.6, W, curls);
  k.bone('tail', 'wool', 0, 16, 10);
  k.box('tail', 0, 12, 10.8, 3, 4.6, 2, W, curls);
  k.bone('neck', 'body', 0, 17, -7);
  k.bone('head', 'neck', 0, 18, -8);
  k.box('head', 0, 15, -11.6, 5.6, 6.4, 7.4, { base: skin, alt: skinD, rate: 0.08 }, {
    f: (f) => { f.pair(0, 2, { pupil: '#1b1418', white: '#ffffff', lid: skinD, w: 2 }); f.p(shade(skin, 1.06), 2, 0, 2, 5).p('#d98d92', 2, 4, 2, 1).p(shade(skinD, 0.7), 2, 5, 2, 1); },
    s: (f) => f.p(skinD, 0, 5, 2, 1),
  });
  k.bone('woolH', 'head', 0, 19, -8);
  k.box('woolH', 0, 16.4, -8.4, 7.4, 6.8, 6, W, curls).box('woolH', 0, 21.4, -10, 5.4, 2.2, 4.6, W, curls);
  for (const [sx, S] of SIDES) {
    k.bone(`ear${S}`, 'head', sx * 3.2, 19.8, -9.6, 0, 0, sx * -0.45);
    k.box(`ear${S}`, sx * 5, 18.8, -9.6, 3.6, 1.6, 1.6, skin, { f: (f) => f.p('#d99a96', 1, 0, 2, 1) }, { key: 'ear' });
  }
  legs4(k, { x: 3, zf: -4.4, zb: 6.6, h: 12, w: 3.2, fur: { base: skin, alt: skinD }, foot: '#4c3c34', footH: 1.6, knee: 5 });
  for (const e of ['F', 'B']) for (const [sx, S] of SIDES) {
    k.bone(`wool${e}${S}`, `leg${e}${S}`, sx * 3, 12, e === 'F' ? -4.4 : 6.6);
    k.box(`wool${e}${S}`, sx * 3, 6, e === 'F' ? -4.4 : 6.6, 4.8, 6, 4.8, W, curls, { key: 'slv' });
  }
  return { legLen: 12 / 16, babyHead: 1.4 };
};

export const chicken: Model = (k, v) => {
  const [c, d, tailC] = v === 1 ? ['#c0723a', '#96502a', '#23342e'] : v === 2 ? ['#aab0b6', '#6c7278', '#4a4f55'] : ['#f7f6f0', '#dcdbd2', '#eceae0'];
  const fur: Coat = { base: c, alt: d, rate: v === 2 ? 0.34 : 0.12, noise: 0.08 };
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 8, 0);
  k.box('body', 0, 5, 0, 6, 6, 8, fur, { s: (f) => feathers(f, mix(c, d, 0.6)), f: (f) => f.p(shade(c, 1.05), 1, 1, 4, 4) });
  k.box('body', 0, 4.4, -0.4, 5, 1, 6, d);
  k.bone('tail', 'body', 0, 9.5, 3.6, 0.55);
  k.box('tail', 0, 9, 5, 4, 5, 2, { base: tailC, alt: shade(tailC, 0.8), rate: 0.3 }).box('tail', 0, 12.6, 6.2, 2.4, 3, 1.6, tailC);
  k.bone('neck', 'body', 0, 9.5, -3);
  k.box('neck', 0, 9, -3.6, 3.4, 5, 3, fur);
  k.bone('head', 'neck', 0, 12.6, -3.6);
  k.box('head', 0, 12, -4.2, 4, 4.6, 3.6, fur, { s: (f) => sideEye(f, 1, 1, d, '#17130f', '#ffffff', 1 + (f.w > 3 ? 1 : 0)) });
  k.box('head', 0, 13, -7, 2.6, 1.2, 2.6, '#f2ad32', { t: (f) => f.p('#ffc95a', 0, 0, f.w, 1) });
  k.bone('jaw', 'head', 0, 13, -6);
  k.box('jaw', 0, 12.3, -6.8, 2, 0.8, 2, '#d98f22');
  k.box('head', 0, 10.6, -6, 1.6, 2, 1, '#d5282c');
  k.box('head', 0, 16.4, -4.2, 1, 1.6, 3.6, '#e03434', { s: (f) => f.clear(1, 0) }, { cut: true });
  for (const [sx, S] of SIDES) {
    k.bone(`wing${S}`, 'body', sx * 3, 10.6, -0.5);
    k.box(`wing${S}`, sx * 3.5, 6.4, 0.4, 1, 4.4, 6.4, fur, { a: (f) => { if (f.w > 3) feathers(f, d, 2); } }, { key: 'wing' });
    k.bone(`leg${S}`, 'root', sx * 1.5, 5, 0.8);
    k.box(`leg${S}`, sx * 1.5, 0.4, 0.8, 1, 4.8, 1, '#eda53a', undefined, { key: 'leg' });
    k.box(`leg${S}`, sx * 1.6, 0, -0.4, 2.6, 0.6, 3, '#e0952c', { t: (f) => f.p('#b8741c', 1, 0, 1, 1) }, { key: 'foot' });
  }
  return { legLen: 5 / 16, babyHead: 1.3 };
};

export const rabbit: Model = (k, v) => {
  const [c, d, b] = RABBIT_COATS[v] ?? RABBIT_COATS[0];
  const fur: Coat = { base: c, alt: d, rate: 0.2, belly: b, bellyUp: 0.22, noise: 0.12 };
  const band: Paint = v === 3 ? { a: (f) => { if (f.w > 5) f.p(b, 2, 0, 3, f.h); }, t: (f) => f.p(b, 0, 2, f.w, 3) } : {};
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 3.6, 2, 0.1);
  k.box('body', 0, 2.4, 0.6, 5, 5, 7.6, fur, band).box('body', 0, 2.2, 2.4, 5.8, 5.4, 4.6, fur);
  k.bone('tail', 'body', 0, 5.6, 4.6);
  k.box('tail', 0, 4.4, 5.6, 2.4, 2.4, 2, b);
  k.bone('head', 'body', 0, 6.6, -2.6);
  k.box('head', 0, 5.6, -4.8, 4.6, 4.4, 5, { ...fur, belly: undefined }, {
    f: (f) => { f.p(b, 1, 2, 3, 2).p('#e58a98', 2, 2).p(shade(b, 0.7), 2, 3); if (v === 3) f.p(b, 2, 0, 1, 4); },
    s: (f) => sideEye(f, 1, 1, d, v === 1 ? '#c0263a' : '#1a1210'),
  });
  for (const [sx, S] of SIDES) {
    k.bone(`ear${S}`, 'head', sx * 1.2, 9.6, -3.6, 0.12, 0, sx * -0.12);
    k.box(`ear${S}`, sx * 1.3, 9.4, -3.6, 1.6, 5.4, 1, fur, { f: (f) => f.p('#e6a4ac', 0, 1, 1, 3) }, { key: 'ear' });
    k.bone(`legF${S}`, 'root', sx * 1.6, 3, -2);
    k.box(`legF${S}`, sx * 1.6, 0, -2, 1.5, 3.4, 1.6, c, { a: (f) => f.p(b, 0, f.h - 1, f.w, 1) }, { key: 'lf' });
    k.bone(`legB${S}`, 'root', sx * 2.3, 2.6, 3.6);
    k.box(`legB${S}`, sx * 2.3, 1.2, 2.6, 1.6, 3.4, 3.6, c, undefined, { key: 'lb' });
    k.box(`legB${S}`, sx * 2.3, 0, 1.8, 1.6, 1.2, 5, c, { a: (f) => { if (f.h === 1) f.p(b, 0, 0, 1, 1); } }, { key: 'foot' });
  }
  return { legLen: 3 / 16, babyHead: 1.3 };
};

export const wolf: Model = (k) => {
  const c = '#cbc7c1', d = '#8f8a86', b = '#ece7de';
  const fur: Coat = { base: c, alt: d, rate: 0.2, top: d, belly: b, bellyUp: 0.24, noise: 0.13 };
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 10.5, 1);
  k.box('body', 0, 7.6, 4, 6, 6, 9, fur);
  k.box('body', 0, 7, -2.6, 7.6, 7.4, 6.6, { ...fur, noise: 0.2 }, { s: (f) => { for (let x = 0; x < f.w; x += 2) f.p(d, x, 2 + (x % 3), 1, 2); } });
  k.bone('collar', 'body', 0, 12, -5.8);
  k.box('collar', 0, 8, -5.8, 6.6, 6.2, 1.2, '#c8322e', { f: (f) => f.p('#f0c84a', 3, 5, 1, 1) });
  k.bone('tail', 'body', 0, 12.6, 8, -0.75);
  k.box('tail', 0, 5.4, 8.6, 2.6, 7.6, 2.6, fur, { a: (f) => f.p(b, 0, f.h - 2, f.w, 2) });
  k.bone('neck', 'body', 0, 12, -5.4);
  k.bone('head', 'neck', 0, 12.4, -6);
  k.box('head', 0, 9.6, -8.4, 6.4, 6, 4.8, { ...fur, belly: b, bellyUp: 0.35 }, {
    f: (f) => { f.p(b, 0, 3, 6, 3); f.p(d, 2, 0, 2, 2); f.pair(0, 2, { pupil: '#2a1c10', white: '#f8e6b0', lid: d, w: 2 }); if (f.eye === 'angry') f.p('#ff5a3c', 0, 2).p('#ff5a3c', 5, 2); },
    s: (f) => f.p(b, 0, 3, 3, 3),
  });
  k.box('head', 0, 10, -12.4, 3.2, 2.2, 4, { base: c, belly: b, bellyUp: 0.3 }, { f: (f) => f.p('#1c1718', 0, 0, 3, 1), t: (f) => f.p('#1c1718', 0, 0, 3, 1).p(d, 1, 1, 1, 3) });
  k.bone('jaw', 'head', 0, 10.4, -10);
  k.box('jaw', 0, 9, -12, 2.6, 1.1, 3.4, b, { t: (f) => f.p('#d9727c', 1, 0, 1, 3) });
  for (const [sx, S] of SIDES) {
    k.bone(`ear${S}`, 'head', sx * 2.1, 15.4, -7.6);
    k.box(`ear${S}`, sx * 2.1, 15.2, -7.6, 2, 2.6, 1.2, d, { f: (f) => f.p('#e0b6a6', 0, 1, 1, 2) }, { key: 'ear' });
  }
  legs4(k, { x: 1.9, zf: -3, zb: 7, h: 8.4, w: 2.4, fur: { base: c, alt: d, rate: 0.15 }, furLo: b, knee: 4, paw: 1 });
  return { legLen: 8 / 16, angry: true, babyHead: 1.35 };
};

export const cat: Model = (k, v) => {
  const [c, d, b] = CAT_COATS[v] ?? CAT_COATS[0];
  const pts = v === 2 ? '#5a4032' : null; // siamese points
  const eye = v === 2 ? '#4a9ad8' : v === 3 ? '#e8b83a' : '#7cc04a';
  const fur: Coat = { base: c, alt: d, rate: 0.12, belly: b, bellyUp: 0.22, noise: 0.1 };
  const tabby: Paint = v === 1 ? { s: (f) => { for (let x = 1; x < f.w; x += 3) f.p(d, x, 0, 1, f.h - 2); }, t: (f) => { for (let y = 1; y < f.h; y += 3) f.p(d, 0, y, f.w, 1); } } : {};
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 6.6, 1);
  k.box('body', 0, 5, 1.4, 4.4, 4.2, 11, fur, tabby);
  k.bone('collar', 'body', 0, 8, -4.2);
  k.box('collar', 0, 5, -4.2, 4.6, 4.2, 1, '#c8322e', { f: (f) => f.p('#f0c84a', 2, 3, 1, 1) });
  k.bone('tail', 'body', 0, 8.6, 6.6, -0.5).bone('tail2', 'tail', 0, 8.6, 12, -0.6);
  k.box('tail', 0, 7.9, 9.4, 1.3, 1.3, 6, pts ?? c, tabby).box('tail2', 0, 7.9, 14.4, 1.2, 1.2, 5.6, pts ?? (v === 0 ? b : c), tabby);
  k.bone('neck', 'body', 0, 8.4, -4);
  k.bone('head', 'neck', 0, 8.8, -4.6);
  k.box('head', 0, 7, -6.8, 5, 4.4, 4.6, { ...fur, belly: undefined }, {
    f: (f) => {
      if (pts) f.p(pts, 1, 1, 3, 3); if (v === 0) f.p(b, 1, 2, 3, 2); if (v === 1) f.p(d, 2, 0, 1, 1);
      f.pair(0, 1, { pupil: '#120d0c', white: eye, lid: d, w: 2 });
      f.p('#d8808a', 2, 2);
    },
    t: (f) => { if (v === 1) f.p(d, 1, 0, 1, 3).p(d, 3, 0, 1, 3); },
  });
  k.box('head', 0, 7, -9.6, 2.8, 1.9, 1.4, pts ?? b, { f: (f) => f.p('#d8808a', 1, 0).p(shade(b, 0.7), 1, 1) });
  for (const [sx, S] of SIDES) {
    k.bone(`ear${S}`, 'head', sx * 1.6, 11.2, -6);
    k.box(`ear${S}`, sx * 1.6, 11, -6, 1.6, 1.8, 1, pts ?? c, { f: (f) => f.p('#e2a6a4', 0, 1, 1, 1) }, { key: 'ear' });
  }
  legs4(k, { x: 1.3, zf: -2.6, zb: 5.4, h: 5.6, w: 1.6, fur: c, furLo: pts ?? (v === 3 ? c : b), knee: 2.6, paw: 0.7 });
  return { legLen: 5.6 / 16, babyHead: 1.4 };
};

export const horse: Model = (k, v) => {
  const [c, d, m] = HORSE_COATS[v] ?? HORSE_COATS[0];
  const fur: Coat = { base: c, alt: d, rate: v === 4 ? 0.3 : 0.1, belly: mix(c, '#d8b890', 0.18), bellyUp: 0.15, noise: 0.08 };
  const blaze = v === 0 || v === 3 ? '#f2ece0' : null;
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 17, 1);
  k.box('body', 0, 12.6, 1, 9.6, 9.4, 21, fur).box('body', 0, 13, 8, 10.4, 9, 7, fur).box('body', 0, 12.4, -6, 10, 9.6, 7, fur);
  k.bone('tail', 'body', 0, 21, 11, -0.28);
  k.box('tail', 0, 17, 12, 2.4, 4.6, 2, { base: m, noise: 0.2 }).box('tail', 0, 6.6, 12.4, 3, 11, 2.6, { base: m, noise: 0.25 }, { a: (f) => { if (f.h > 4) for (let x = 0; x < f.w; x += 2) f.p(shade(m, 0.8), x, 0, 1, f.h); } });
  // a deep wedge of a neck, thick at the shoulder, arched and maned at the crest
  k.bone('neck', 'body', 0, 18, -8, -0.6);
  k.box('neck', 0, 14.6, -8.6, 6.4, 7, 8.6, fur).box('neck', 0, 20.6, -8.8, 5.2, 5, 7.2, fur).box('neck', 0, 25, -9, 4.4, 4.4, 6, fur);
  const mane: Coat = { base: m, alt: shade(m, 0.8), rate: 0.3, noise: 0.2 };
  k.box('neck', 0, 16.6, -4, 1.6, 13.4, 1.8, mane);
  k.box('neck', 2.5, 18, -5, 1, 10.6, 3.2, mane, { a: (f) => { if (f.h > 5) for (let x = 0; x < f.w; x++) f.clear(x, f.h - 1 - (x * 2) % 3, 1, 3); } }, { cut: true }); // it falls to one side
  k.bone('head', 'neck', 0, 28, -9.4, 0.22);
  // skull and round jowl, then a long face that narrows to a soft square muzzle
  k.box('head', 0, 25.4, -10.6, 5, 5.2, 5.4, fur, {
    f: (f) => { if (blaze) f.p(blaze, 2, 0, 1, 5); },
    s: (f) => { sideEye(f, 1, 1, d); f.p(shade(d, 0.92), 2, 4, 3, 1); },
    t: (f) => { if (blaze) f.p(blaze, 2, 0, 1, 3); },
  });
  k.box('head', 0, 24.2, -9.8, 4, 1.8, 4.4, fur);
  k.box('head', 0, 25.8, -14.8, 3.8, 4, 4.6, fur, { t: (f) => { if (blaze) f.p(blaze, 1, 0, 2, 5); }, s: (f) => f.p(shade(d, 0.9), 0, 3, f.w, 1) }, { rot: [0.05, 0, 0] });
  const muz = mix(c, '#2a1a14', 0.5);
  k.box('head', 0, 25.4, -18.4, 3.6, 3.5, 3.4, { base: muz, noise: 0.08 }, { f: (f) => f.p('#1a1010', 0, 1).p('#1a1010', 3, 1).p(shade(muz, 0.7), 0, 2, 4, 1), s: (f) => f.p('#1a1010', 0, 1).p(shade(muz, 0.65), 0, 2, 3, 1), t: (f) => { if (blaze) f.p(blaze, 1, 0, 2, 3); } });
  k.box('head', 0, 29.8, -11.4, 2.2, 1.6, 4.4, mane).box('head', 0.4, 28.2, -13.7, 1.8, 2.4, 1, mane); // forelock
  for (const [sx, S] of SIDES) {
    k.bone(`ear${S}`, 'head', sx * 1.6, 30.2, -8.8, -0.25, 0, sx * -0.14);
    k.box(`ear${S}`, sx * 1.6, 30, -8.8, 1.5, 2, 1.2, c, { f: (f) => f.p('#c79a88', 0, 0, 1, 2) }, { key: 'ear' }).box(`ear${S}`, sx * 1.6, 31.8, -8.8, 0.8, 1.2, 0.8, c, undefined, { key: 'eartip' });
  }
  const sock = v === 0 || v === 3 ? '#efe8da' : v === 2 ? c : shade(d, 0.75);
  legs4(k, { x: 3, zf: -7, zb: 9, h: 14, w: 3.4, d: 4, fur, furLo: { base: c, alt: d, rate: 0.1 }, knee: 7, foot: '#2a211c', footH: 2, paintLo: { a: (f) => { if (f.h > 5) f.p(sock, 0, 3, f.w, 3); } } });
  return { legLen: 14 / 16, babyHead: 1.2 };
};

export const bat: Model = (k) => {
  const c = '#5b4330', d = '#3f2d20', w = '#2b1f18';
  const fur: Coat = { base: c, alt: d, rate: 0.25, belly: '#7d6048', bellyUp: 0.2 };
  k.bone('root', null, 0, 4, 0).bone('body', 'root', 0, 7, 0, -0.55);
  k.box('body', 0, 2, 0, 3.6, 6, 3, fur, { f: (f) => f.p('#8a6a50', 1, 1, 2, 4) });
  k.bone('head', 'body', 0, 7.6, 0, 0.55);
  k.box('head', 0, 7, -0.4, 4.2, 3.8, 3.6, fur, { f: (f) => { f.pair(0, 1, { pupil: '#120c0a', white: null, lid: d, w: 1, h: 1 }); f.p('#e0a89a', 1, 2, 2, 1).p('#f4eee0', 1, 3).p('#f4eee0', 2, 3); } });
  for (const [sx, S] of SIDES) {
    k.bone(`ear${S}`, 'head', sx * 1.5, 10.4, -0.4, 0, 0, sx * -0.2);
    k.box(`ear${S}`, sx * 1.6, 10.2, -0.4, 2, 3, 0.8, d, { f: (f) => f.p('#c98a80', 0, 1, 1, 2) }, { key: 'ear' });
    k.bone(`wing${S}`, 'body', sx * 1.8, 7, 0);
    k.box(`wing${S}`, sx * 5.2, 1.4, 0.2, 7, 6.4, 0, w, { a: (f) => { f.p('#4a3626', 0, 0, f.w, 1); for (const x of [2, 5]) f.p('#4a3626', x, 0, 1, f.h); for (let x = 0; x < f.w; x += 3) f.clear(x + 1, f.h - 1); } }, { cut: true });
    k.bone(`tip${S}`, `wing${S}`, sx * 8.7, 7, 0.2);
    k.box(`tip${S}`, sx * 11.4, 2.4, 0.2, 5.6, 5.4, 0, w, { a: (f) => { f.p('#4a3626', 0, 0, f.w, 1); f.p('#4a3626', 3, 0, 1, f.h); for (let x = 0; x < f.w; x += 2) f.clear(x, f.h - 1); } }, { cut: true });
    k.box('body', sx * 0.9, 0.8, 0.2, 0.8, 1.4, 0.8, d, undefined, { key: 'ft' });
  }
  return { legLen: 4 / 16 };
};
