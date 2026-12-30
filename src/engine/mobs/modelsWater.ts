// Things that live in water: shoaling fish, squid, dolphin, turtle, jellyfish.
import { Coat, Kit, Paint, mix, shade } from './rig';
import { Model, SIDES, blob, sideEye } from './parts';

/** a thin fin standing on edge (YZ plane) with a ragged trailing edge */
function fin(k: Kit, bone: string, x: number, y: number, z: number, h: number, d: number, col: string, rot?: [number, number, number], ray = shade(col, 0.8)): void {
  k.box(bone, x, y, z, 0, h, d, col, { a: (f) => { for (let i = 1; i < f.w; i += 2) f.p(ray, i, 0, 1, f.h); if (f.w > 2 && f.h > 1) f.clear(f.w - 1, 0); } }, { cut: true, rot });
}

export const cod: Model = (k, v) => {
  const [c, b, spot] = [['#9a8458', '#e6dcc0', '#6e5c38'], ['#6f8a6a', '#dfe6cc', '#4c6348'], ['#7d7f86', '#e4e6e8', '#565860']][v % 3];
  k.bone('root', null, 0, 2, 0).bone('body', 'root', 0, 2, -1);
  const fur: Coat = { base: c, belly: b, bellyUp: 0.34, top: shade(c, 0.78), noise: 0.1 };
  k.box('body', 0, 0, -1, 2, 4, 6, fur, { s: (f) => f.dots(spot, 7, 0, 0, 6, 2).p(shade(b, 0.9), 0, 2, 6, 1) });
  k.box('body', 0, 0.3, -5, 1.8, 3.2, 2.4, fur, { s: (f) => sideEye(f, 1, 0, c, '#141414', '#f4e8b0', 1), f: (f) => f.p(shade(b, 0.7), 0, 2, 2, 1) });
  k.box('body', 0, -0.7, -5, 0.4, 0.8, 0.4, b); // barbel
  fin(k, 'body', 0, 4, -1, 1.4, 5, c);
  k.bone('tail', 'body', 0, 2, 2);
  k.box('tail', 0, 0.8, 3, 1.4, 2.6, 2.4, fur, { s: (f) => f.dots(spot, 2) });
  k.bone('tail2', 'tail', 0, 2, 4.2);
  fin(k, 'tail2', 0, 0.2, 5.6, 3.8, 2.8, shade(c, 0.9));
  for (const [sx, S] of SIDES) { k.bone(`fin${S}`, 'body', sx * 1, 1.4, -2.4, 0, 0, sx * 0.9); k.box(`fin${S}`, sx * 1.9, 1.4, -1.8, 1.8, 0, 1.6, shade(c, 0.95), undefined, { key: 'pf' }); }
  return { legLen: 0.3 };
};

export const salmon: Model = (k, v) => {
  const [c, b, back] = v === 1 ? ['#8fa2a8', '#dfe6e6', '#4e6a74'] : ['#c4493c', '#e2b9a4', '#4f6b52'];
  k.bone('root', null, 0, 3, 0).bone('body', 'root', 0, 3, -1);
  const fur: Coat = { base: c, belly: b, bellyUp: 0.24, top: back, noise: 0.1 };
  k.box('body', 0, 0.6, -1, 2.8, 5, 7.6, fur, { s: (f) => { f.p(back, 0, 0, f.w, 1).dots(shade(back, 0.7), 5, 0, 0, f.w, 2).p(mix(c, '#ffffff', 0.25), 1, 2, f.w - 2, 1); } });
  k.box('body', 0, 1, -6.2, 2.4, 4, 3.4, { base: back, belly: b, bellyUp: 0.35 }, { s: (f) => { sideEye(f, 1, 1, back, '#141414', '#f0d070', 1); f.p('#3a2a26', 0, 3, 2, 1); } });
  k.box('body', 0, 1.2, -8.3, 1.6, 1.3, 1, back); // hooked jaw
  fin(k, 'body', 0, 5.6, -0.4, 1.8, 3.4, back);
  k.bone('tail', 'body', 0, 3, 2.8);
  k.box('tail', 0, 1.2, 5, 2.2, 3.8, 5, fur, { s: (f) => f.p(back, 0, 0, f.w, 1).dots(shade(back, 0.7), 2, 0, 0, f.w, 2) });
  fin(k, 'tail', 0, 5, 5, 1.2, 2, back);
  k.bone('tail2', 'tail', 0, 3, 7.4);
  fin(k, 'tail2', 0, 0.4, 9.2, 5.2, 3.6, mix(c, back, 0.5));
  for (const [sx, S] of SIDES) { k.bone(`fin${S}`, 'body', sx * 1.4, 1.8, -3, 0, 0, sx * 0.9); k.box(`fin${S}`, sx * 2.4, 1.8, -2, 2, 0, 2.4, mix(c, back, 0.4), undefined, { key: 'pf' }); }
  return { legLen: 0.4 };
};

/** Reef fish: [body, bands, fins, pattern, deep-bodied?] */
const TROPICAL: [string, string, string, number, boolean][] = [
  ['#f27a1e', '#ffffff', '#e0560e', 0, false],   // clownfish: three white bands
  ['#2f62d8', '#f8d83a', '#f8d83a', 1, true],    // blue tang: yellow tail, dark sweep
  ['#f8dc3c', '#1c1c22', '#f8dc3c', 2, true],    // butterflyfish: masked eye, vertical bars
  ['#f4f2ee', '#22242c', '#f0c83a', 3, true],    // angelfish: tall fins, black bars
  ['#e84a8c', '#f8d83a', '#c42e74', 4, false],   // royal: half pink, half gold
  ['#38c8b0', '#1e6a8a', '#f2784a', 5, false],   // wrasse: wavy stripes
  ['#7a3ec8', '#f0a8e8', '#f0a8e8', 6, false],   // damsel: spotted
  ['#f0483a', '#fff2dc', '#a82820', 7, true],    // squirrelfish: long stripes
];
export const TROPICAL_N = TROPICAL.length;
export const tropical_fish: Model = (k, v) => {
  const [c, m, finC, pat, deep] = TROPICAL[v % TROPICAL_N];
  const h = deep ? 5 : 3.2, l = deep ? 5 : 6, w = 1.7;
  const y0 = 3 - h / 2;
  k.bone('root', null, 0, 3, 0).bone('body', 'root', 0, 3, 0);
  k.box('body', 0, y0, 0, w, h, l, { base: c, noise: 0.06, top: shade(c, 0.9) }, {
    s: (f) => {
      const W = f.w, H = f.h;
      if (pat === 0) for (const x of [1, 4]) f.p('#1c1c22', x, 0, 2, H).p(m, x, 0, 1, H);
      if (pat === 1) f.p('#101a4a', 1, 0, W - 1, 1).p('#101a4a', 2, 1, 1, H - 2).p('#101a4a', 3, 2, 2, 1);
      if (pat === 2) f.p(m, W - 1, 0, 1, H).p(shade(c, 0.8), 2, 0, 1, H).p('#ffffff', 0, 0, 1, H);
      if (pat === 3) f.p(m, 1, 0, 1, H).p(m, 4, 0, 1, H);
      if (pat === 4) f.p(m, W >> 1, 0, W, H).p(mix(c, m, 0.5), (W >> 1) - 1, 1, 1, H - 1);
      if (pat === 5) for (let x = 0; x < W; x++) f.p(m, x, (x >> 1) % 2, 1, 1).p('#f2784a', x, 2 + ((x >> 1) % 2 ? 0 : -0), 1, 1);
      if (pat === 6) f.dots(m, 7);
      if (pat === 7) for (let y = 1; y < H; y += 2) f.p(m, 0, y, W, 1);
    },
  });
  k.box('body', 0, y0 + h * 0.18, -l / 2 - 0.8, w * 0.9, h * 0.64, 1.8, { base: pat === 7 || pat === 2 ? '#ffffff' : c, noise: 0.05 }, { s: (f) => { if (pat === 2 || pat === 3) f.p(m, 0, 0, 1, f.h); f.p('#ffffff', 0, 0, 2, 2).p('#101014', 0, 0, 1, 1); }, f: (f) => f.p(shade(c, 0.6), 0, f.h - 1, f.w, 1) });
  fin(k, 'body', 0, y0 + h, 0.6, deep ? 2.4 : 1.4, l * 0.8, finC);
  fin(k, 'body', 0, y0 - (deep ? 1.8 : 1), 1, deep ? 1.8 : 1, l * 0.5, finC);
  if (pat === 3) { fin(k, 'body', 0, y0 + h + 1.2, 2.4, 3.6, 2, m); fin(k, 'body', 0, y0 - 4, 1.8, 3.4, 1.6, m); }
  k.bone('tail', 'body', 0, 3, l / 2);
  k.box('tail', 0, 2.2, l / 2 + 0.5, 1.1, 1.6, 1.4, pat === 4 ? m : c);
  k.bone('tail2', 'tail', 0, 3, l / 2 + 1);
  fin(k, 'tail2', 0, 1, l / 2 + 2.3, 4, 2.6, finC);
  for (const [sx, S] of SIDES) { k.bone(`fin${S}`, 'body', sx * w / 2, 2.8, -1, 0, sx * -0.5, sx * 0.5); k.box(`fin${S}`, sx * (w / 2 + 0.9), 2.8, -0.4, 1.8, 0, 1.4, finC, undefined, { key: 'pf' }); }
  return { legLen: 0.25 };
};

function squidBody(k: Kit, c: string, d: string, b: string, glow: string | null): void {
  const fur: Coat = { base: c, alt: d, rate: 0.2, noise: 0.14 };
  const spots: Paint = { a: (f) => { f.dots(d, 8); if (glow) { for (let i = 0; i < f.w * f.h / 11; i++) f.glow(i % 2 ? glow : '#d6fff6', (i * i * 3 + i * 5 + 1) % f.w, (i * i + i * 7 + 2) % f.h, 1, 1, i % 3 ? 0.75 : 1); } } };
  // swims mantle-first, so the mantle points up (+y) at rest and the arms trail
  k.bone('root', null, 0, 8, 0).bone('body', 'root', 0, 8, 0);
  k.box('body', 0, 5, 0, 9, 13, 9, fur, spots).box('body', 0, 17.6, 0, 6.6, 3, 6.6, fur, spots).box('body', 0, 20.4, 0, 3.6, 2, 3.6, d);
  for (const sx of [-1, 1]) k.box('body', sx * 5.8, 14, 0, 3.4, 6, 0.8, d, { a: (f) => f.p(shade(c, 1.12), 0, 0, f.w, 1) }, { rot: [0, 0, sx * 0.3], key: 'mf' });
  k.box('body', 0, 1.6, 0, 7.4, 3.8, 7.4, { base: b, alt: d, rate: 0.15 }, {
    s: (f) => { f.eyes(d, (g) => { g.p('#f4efe0', 2, 0, 4, 3).p('#121018', 3, 1, 2, 2).p('#ffffff', 3, 1); if (glow) g.glow(glow, 2, 0, 1, 3, 0.6); }, (g) => g.p(d, 2, 1, 4, 1)); },
  });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.39, x = Math.sin(a) * 2.7, z = Math.cos(a) * 2.7;
    k.bone(`arm${i}`, 'body', x, 2, z, 0, a, 0).bone(`armb${i}`, `arm${i}`, x, -4, z);
    k.box(`arm${i}`, x, -4, z, 1.5, 6.2, 1.5, c, { b: (f) => { for (let y = 0; y < f.h; y += 2) f.p(b, 0, y); } }, { key: 'ar' });
    k.box(`armb${i}`, x, -10, z, 1.1, 6.2, 1.1, d, { a: (f) => { if (glow && f.h > 2) f.glow(glow, 0, f.h - 1, f.w, 1); } }, { key: 'arb' });
  }
}
export const squid: Model = (k, v) => { const p = [['#8a4a5c', '#6a3346', '#c08a94'], ['#5a6486', '#424a68', '#96a0bc']][v % 2]; squidBody(k, p[0], p[1], p[2], null); return { legLen: 0.6 }; };
export const glow_squid: Model = (k) => { squidBody(k, '#1f7f86', '#145a66', '#58c4bc', '#7dffe8'); return { legLen: 0.6 }; };

export const dolphin: Model = (k, v) => {
  const [c, d, b] = v === 1 ? ['#8fa3b2', '#718494', '#eef2f2'] : ['#6f8ba6', '#50687f', '#e8eef0'];
  const fur: Coat = { base: c, top: d, belly: b, bellyUp: 0.32, noise: 0.05 };
  k.bone('root', null, 0, 5, 0).bone('body', 'root', 0, 5, -2);
  k.box('body', 0, 1, -1, 7, 8, 12, fur, { s: (f) => { f.p(mix(c, b, 0.45), 1, 4, 8, 1).p(mix(c, b, 0.35), 7, 3, 4, 1); } });
  k.box('body', 0, 1.6, -1, 7.8, 6, 9, fur);
  k.box('body', 0, 8.8, 0.8, 1, 2, 4, d).box('body', 0, 10.4, 2, 1, 2, 2.6, d, undefined, { rot: [0.3, 0, 0] });
  k.bone('head', 'body', 0, 5, -7);
  k.box('head', 0, 1.6, -9.4, 6, 6.6, 5, fur, { s: (f) => { sideEye(f, 2, 3, c, '#161a20', '#ffffff', 1); f.p(d, 1, 3, 1, 1).p(d, 3, 3, 1, 1); }, t: (f) => f.p('#2c3a48', 2, 3, 2, 1) });
  k.box('head', 0, 6.4, -11, 4.6, 1.6, 2.4, c); // melon
  k.box('head', 0, 3, -14, 2.8, 1.4, 4.6, { base: c, belly: b, bellyUp: 0.2 }, { t: (f) => f.p(d, 0, 0, f.w, 1) });
  k.bone('jaw', 'head', 0, 3, -11.6);
  k.box('jaw', 0, 1.9, -13.8, 2.6, 1.1, 4.2, b, { s: (f) => f.p(shade(c, 0.8), 0, 0, f.w, 1) });
  k.bone('tail', 'body', 0, 5.4, 4.6).bone('tail2', 'tail', 0, 5.4, 10.6);
  k.box('tail', 0, 2.4, 7.4, 5, 5.6, 6.6, fur).box('tail2', 0, 4, 12, 2.8, 2.8, 4.4, fur);
  k.box('tail2', 0, 4.8, 15, 11, 1, 3.4, d, { t: (f) => { f.p(c, 1, 0, f.w - 2, 1); }, f: (f) => { void f; } }).box('tail2', 0, 4.9, 16.8, 3, 0.8, 0.8, c);
  for (const [sx, S] of SIDES) {
    k.bone(`fin${S}`, 'body', sx * 3.4, 2.6, -4, 0, sx * -0.5, sx * -0.5);
    k.box(`fin${S}`, sx * 5.8, 2.2, -3.4, 5, 0.9, 2.8, d, undefined, { key: 'ff' });
  }
  return { legLen: 0.8, babyHead: 1.15 };
};

export const turtle: Model = (k, v) => {
  const [sh, shD, sk] = v === 1 ? ['#7c6a3c', '#5a4c2a', '#8a9a62'] : ['#4f7a3e', '#37592c', '#6fa05c'];
  const skin: Coat = { base: sk, alt: shade(sk, 0.8), rate: 0.25, belly: '#d8cf9c', bellyUp: 0.25 };
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 4, 0);
  k.box('body', 0, 1.4, 0, 13, 2, 15, { base: '#d8cf9c', alt: '#b8ac74', rate: 0.2 });
  k.box('body', 0, 3, 0, 15, 3, 17, { base: sh, alt: shD, rate: 0.15, noise: 0.08 }, { a: (f) => { if (f.h < 4) { for (let x = 0; x < f.w; x += 3) f.p(shD, x, 0, 1, f.h); f.p('#c6b66a', 0, f.h - 1, f.w, 1); } }, t: scutes(shD, sh) });
  k.box('body', 0, 6, 0, 11, 2, 13, { base: sh, alt: shD, rate: 0.15, noise: 0.08 }, { t: scutes(shD, mix(sh, '#d8cf7a', 0.25)) }).box('body', 0, 7.8, 0, 6, 1.2, 8, { base: mix(sh, '#d8cf7a', 0.2), alt: shD, rate: 0.12 }, { t: (f) => f.p(shD, 0, 3, 6, 1).p(shD, 2, 0, 1, 8) });
  k.bone('head', 'body', 0, 4.6, -7.6);
  k.box('head', 0, 2.8, -10.6, 5, 4.4, 5.6, skin, { s: (f) => { sideEye(f, 1, 1, shade(sk, 0.7), '#121210', '#ffffff', 2); f.p('#4a5c36', 0, 3, 3, 1); }, t: (f) => { blob(f, shD, 2.5, 2.5, 1.4, 1.4); f.p(shD, 1, 4).p(shD, 3, 4); }, f: (f) => f.p('#e3d9a4', 0, 3, 5, 1) });
  for (const [sx, S] of SIDES) {
    k.bone(`legF${S}`, 'root', sx * 5.6, 3, -5.4, 0, sx * -0.35, 0);
    k.box(`legF${S}`, sx * 10, 2.2, -4.8, 9, 1.3, 4.4, skin, { t: (f) => f.dots(shD, 7) }, { key: 'ff' });
    k.bone(`legB${S}`, 'root', sx * 4.6, 3, 6.6, 0, sx * 0.5, 0);
    k.box(`legB${S}`, sx * 6.4, 2, 8.6, 4, 1.2, 4.6, skin, { t: (f) => f.dots(shD, 4) }, { key: 'bf' });
  }
  k.bone('tail', 'body', 0, 3.4, 8);
  k.box('tail', 0, 2.8, 8.8, 1.6, 1.2, 2, sk);
  return { legLen: 0.35, babyHead: 1.3 };
};
function scutes(d: string, l: string): (f: import('./rig').Face) => void {
  return (f) => {
    for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) {
      const row = Math.floor(y / 4), off = (row % 2) * 2;
      if (y % 4 === 0 || (x + off) % 5 === 0) f.p(d, x, y); else if ((x + off) % 5 === 2 && y % 4 === 2) f.p(shade(l, 1.15), x, y);
    }
  };
}

export const jellyfish: Model = (k, v) => {
  const [c, d, g] = [['#e88ac8', '#b85aa0', '#ffc8f0'], ['#7ab4f0', '#4a80c8', '#c8ecff'], ['#f0b060', '#c87c34', '#ffe6b0']][v % 3];
  const bell: Coat = { base: c, alt: d, rate: 0.12, noise: 0.08 };
  k.bone('root', null, 0, 6, 0).bone('body', 'root', 0, 6, 0);
  k.bone('bell', 'body', 0, 6, 0);
  k.box('bell', 0, 6, 0, 10, 4, 10, bell, { a: (f) => { if (f.h < 5) for (let x = 0; x < f.w; x += 2) f.glow(g, x, f.h - 1, 1, 1, 0.7); }, t: (f) => { f.glow(g, 4, 1, 2, 8, 0.35).glow(g, 1, 4, 8, 2, 0.35); } }, { layer: 'jelly' });
  k.box('bell', 0, 9.6, 0, 7, 2.2, 7, bell, undefined, { layer: 'jelly' });
  k.box('body', 0, 6.4, 0, 4, 3, 4, { base: g, alt: c, rate: 0.3 }, { a: (f) => f.glow(g, 0, 0, f.w, f.h, 0.45) });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.78, x = Math.sin(a) * 1.4, z = Math.cos(a) * 1.4;
    k.bone(`arm${i}`, 'body', x, 6.4, z, 0, a, 0).bone(`armb${i}`, `arm${i}`, x, 0.4, z);
    k.box(`arm${i}`, x, 0.4, z, 1.6, 6, 0, g, { a: (f) => { for (let y = 0; y < f.h; y += 2) f.clear(f.w - 1, y); } }, { cut: true, key: 'oa' });
    k.box(`armb${i}`, x, -5, z, 1.4, 5.6, 0, c, { a: (f) => { for (let y = 1; y < f.h; y += 2) f.clear(0, y); } }, { cut: true, key: 'ob' });
  }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2, x = Math.sin(a) * 4.2, z = Math.cos(a) * 4.2;
    k.bone(`arm${i + 4}`, 'bell', x, 6, z, 0, a, 0).bone(`armb${i + 4}`, `arm${i + 4}`, x, -1, z);
    k.box(`arm${i + 4}`, x, -1, z, 0.5, 7, 0.5, d, undefined, { key: 'th' }).box(`armb${i + 4}`, x, -9, z, 0.4, 8, 0.4, { base: g, noise: 0.05 }, { a: (f) => { if (f.h > 2) f.glow(g, 0, f.h - 2, f.w, 2, 0.8); } }, { key: 'thb' });
  }
  return { legLen: 0.5, jelly: 0.6 };
};
