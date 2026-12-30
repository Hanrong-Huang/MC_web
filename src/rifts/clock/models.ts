// Who lives in the clocktower: what is left of the works, wound up and walking.
// A guard made of a barrel arbor with a clock hand for a pike, a bowman that is
// half pendulum case, a beetle with a key in its back that rolls itself up, and
// the bell that strikes the quarters. (Model space: pixels, feet at 0, facing -z.)

import type { Coat, Face, Paint } from '../../engine/mobs/rig';
import { SIDES, beam, type Model } from '../../engine/mobs/parts';

const BRASS: Coat = { base: '#b98a38', alt: '#9a6f28', rate: 0.22, top: '#e0b860', noise: 0.12 }, OLD: Coat = { base: '#8a7440', alt: '#5d8274', rate: 0.3, noise: 0.14 };
const IRON: Coat = { base: '#454a52', alt: '#363a41', rate: 0.24, top: '#666c74', noise: 0.12 }, WOOD: Coat = { base: '#6a3d26', alt: '#54301d', rate: 0.25, noise: 0.12 }, STEEL: Coat = { base: '#a8b2ba', alt: '#8a949c', rate: 0.2, top: '#d4dde2', noise: 0.08 };
const HOT = '#ffb545', COLD = '#9fe0ff';

const rivets: Paint = { a: (f) => { if (f.w > 4 && f.h > 4) for (const [x, y] of [[1, 1], [f.w - 2, 1], [1, f.h - 2], [f.w - 2, f.h - 2]]) f.p('#f0d083', x, y); } };
/** a round face painted on a square one */
function dial(f: Face, rim: string, face: string, glow: string | null, hour: number): void {
  const c = (f.w - 1) / 2, R = f.w / 2;
  for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) {
    const d = Math.hypot(x - c, y - c) / R;
    if (d > 1.04) continue;
    if (d > 0.8) f.p(rim, x, y); else if (glow) f.glow(glow, x, y, 1, 1, 0.75); else f.p(face, x, y);
  }
  for (let i = 0; i < 4; i++) f.p('#2a2018', Math.round(c + Math.sin(i * 1.5708) * R * 0.66), Math.round(c - Math.cos(i * 1.5708) * R * 0.66));
  for (const [a, l] of [[hour, 0.45], [hour * 2.3 + 1, 0.62]]) for (let q = 0; q < l; q += 0.12) f.p('#2a2018', Math.round(c + Math.sin(a) * R * q), Math.round(c - Math.cos(a) * R * q));
}
/** the key in the back: turns when they wind up */
function key(k: Parameters<Model>[0], on: string, y: number, z: number, s = 1): void {
  k.bone('key', on, 0, y, z);
  k.box('key', 0, y - 0.8, z + 1.6 * s, 1.6, 1.6, 3.4 * s, STEEL); k.box('key', 0, y - 1.2 * s, z + 4 * s, 9 * s, 2.4 * s, 1.4, BRASS, { f: (f) => f.clear(1, 1, 2, Math.max(1, f.h - 2)).clear(f.w - 3, 1, 2, Math.max(1, f.h - 2)), b: (f) => f.clear(1, 1, 2, Math.max(1, f.h - 2)).clear(f.w - 3, 1, 2, Math.max(1, f.h - 2)) }, { cut: true });
}

// --- the guard: walks up, winds, and runs its hand through you
export const guardModel: Model = (k) => {
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 9, 0);
  k.box('body', 0, 8, 0, 11, 13, 9, BRASS, { a: (f) => { for (let y = 2; y < f.h; y += 4) f.p('#7c5720', 0, y, f.w, 1).p('#f0d083', 0, y + 1, f.w, 1); }, f: (f) => { f.p('#2a1c12', 3, 4, 5, 6); f.glow(HOT, 4, 5, 3, 4, 0.8).p('#7c5720', 5, 5, 1, 4); } });
  k.box('body', 0, 20.6, 0, 13, 2, 11, IRON, rivets).box('body', 0, 6.4, 0, 12, 2, 10, IRON, rivets);
  k.bone('head', 'body', 0, 22.6, 0);
  k.box('head', 0, 22.6, 0, 7, 6, 7, OLD, { f: (f) => { f.p('#1d1512', 1, 1, 5, 4); f.eyes('#1d1512', (g) => { g.glow(HOT, 2, 2, 3, 2).glow('#fff4cc', 3, 2, 1, 2); }); } });
  k.box('head', 0, 28.4, 0, 9, 1.4, 9, BRASS).box('head', 0, 29.6, 0, 1.6, 3.4, 1.6, STEEL); // (a cap like a gong's)
  key(k, 'body', 15, 4.4);
  for (const [sx, S] of SIDES) {
    k.bone(`leg${S}`, 'root', sx * 3.2, 8, 0);
    k.box(`leg${S}`, sx * 3.2, 1.6, 0, 2.6, 6.6, 2.6, IRON, undefined, { key: 'leg' }).box(`leg${S}`, sx * 3.2, 0, -0.8, 4.2, 2, 5.6, BRASS, undefined, { key: 'foot' });
    k.bone(`arm${S}`, 'body', sx * 6.6, 19, 0);
    k.box(`arm${S}`, sx * 7.6, 17, 0, 3.4, 3.4, 4, BRASS, rivets, { key: 'pad' }).box(`arm${S}`, sx * 7.7, 9.6, 0, 2.2, 7.8, 2.4, IRON, undefined, { key: 'arm' });
  }
  // the hour hand off some great clock
  k.bone('pike', 'armR', 7.7, 10.4, -1);
  beam(k, 'pike', [7.7, 10.4, 9], [7.7, 10.4, -13], 1.6, IRON);
  k.box('pike', 7.7, 8.4, -14.6, 1.2, 5.6, 5, STEEL, { a: (f) => { if (f.w > 3) f.clear(0, 0).clear(0, f.h - 1); } }, { cut: true }).box('pike', 7.7, 9.7, -19, 1.2, 3, 5, STEEL).box('pike', 7.7, 10.6, -22, 1.2, 1.2, 3, STEEL);
  return { legLen: 0.5 };
};

// --- the bowman: keeps away, and lets fly
export const bowModel: Model = (k) => {
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 12, 0);
  // a pendulum case on three thin legs
  k.box('body', 0, 11, 0, 7.6, 15, 6, WOOD, { f: (f) => { f.p('#2b160d', 1, 4, f.w - 2, 10); f.glow('#ffcf7a', 1, 4, f.w - 2, 10, 0.28); }, a: (f) => { if (f.h > 8) f.p('#d8ad55', 0, 0, f.w, 1).p('#d8ad55', 0, f.h - 1, f.w, 1); } });
  k.bone('bob', 'body', 0, 22, -3); k.box('bob', 0, 15.4, -3.1, 0.8, 7, 0.8, STEEL).box('bob', 0, 13, -3.2, 3, 3, 1, BRASS);
  k.bone('head', 'body', 0, 26, 0);
  k.box('head', 0, 26, 0, 9, 9, 4.4, WOOD, { f: (f) => dial(f, '#d8ad55', '#f2ead2', COLD, 1.1), b: (f) => dial(f, '#7f5033', '#55301d', null, 0) });
  k.box('head', 0, 34.6, 0, 6, 1.6, 5, BRASS).box('head', 0, 36, 0, 2, 3, 2, BRASS);
  key(k, 'body', 19, 3, 0.8);
  for (const [n, x, z, l] of [['legL', -3, -1.4, 0.24], ['legR', 3, -1.4, -0.24], ['legB', 0, 2.4, 0]] as const) { k.bone(n, 'root', x, 12, z, n === 'legB' ? -0.2 : 0.1, 0, l); k.box(n, x, 0, z, 1.6, 12, 1.6, IRON, { a: (f) => { if (f.h > 6) f.p('#d8ad55', 0, 5, f.w, 2); } }, { key: 'leg' }); }
  for (const [sx, S] of SIDES) { k.bone(`arm${S}`, 'body', sx * 4.2, 23, -1); k.box(`arm${S}`, sx * 4.8, 13.6, -1, 1.8, 9.8, 2, IRON, { a: (f) => { if (f.h > 6) f.p('#d8ad55', 0, f.h - 2, f.w, 2); } }, { key: 'arm' }); }
  // the bow: a mainspring, held out in front
  k.bone('bow', 'armL', -4.8, 14.4, -1);
  for (const u of [-1, 1]) { beam(k, 'bow', [-4.8, 14.4, -2.6], [-4.8, 14.4 + u * 7, -1.6], 1.6, STEEL); beam(k, 'bow', [-4.8, 14.4 + u * 7, -1.6], [-4.8, 14.4 + u * 10, 1.6], 1.3, STEEL); }
  k.bone('dart', 'armR', 4.8, 14.4, -1); beam(k, 'dart', [4.8, 14.4, 4], [4.8, 14.4, -8], 1, BRASS); k.box('dart', 4.8, 13.6, -9.4, 2.4, 1.6, 2.4, STEEL);
  return { legLen: 0.72 };
};

// --- the winding beetle: winds itself, rolls, ends on its back
export const beetleModel: Model = (k) => {
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 6.5, 0);
  const shell: Paint = { t: (f) => { for (let y = 0; y < f.h; y++) f.p('#3c5f57', f.w >> 1, y); for (let y = 2; y < f.h; y += 4) f.p('#e0b860', 0, y, f.w, 1); }, s: (f) => { for (let x = 1; x < f.w; x += 4) f.p('#e0b860', x, 0, 1, f.h); } };
  const G: Coat = { base: '#5f8f80', alt: '#48766a', rate: 0.25, top: '#8fbca6', noise: 0.12 };
  k.box('body', 0, 3.6, 0, 11, 4, 13, IRON, { a: (f) => f.p('#d8ad55', 0, f.h - 1, f.w, 1) });
  k.box('body', 0, 7.2, 0.5, 12, 3, 13, G, shell).box('body', 0, 10, 0.5, 9, 2, 10, G, shell).box('body', 0, 11.8, 0.5, 5, 1.2, 6, G, shell);
  k.bone('key', 'body', 0, 13, 1); k.box('key', 0, 12.6, 1, 1.4, 3, 1.4, STEEL).box('key', 0, 15, 1, 8, 2.6, 1.4, BRASS, { f: (f) => f.clear(1, 1, 2, 1).clear(f.w - 3, 1, 2, 1), b: (f) => f.clear(1, 1, 2, 1).clear(f.w - 3, 1, 2, 1) }, { cut: true });
  k.bone('head', 'body', 0, 6, -6.6);
  k.box('head', 0, 3.6, -8.6, 7, 4.6, 4, BRASS, { f: (f) => { f.eyes('#7c5720', (g) => { g.glow(HOT, 0, 1, 2, 2).glow(HOT, 5, 1, 2, 2); }); f.p('#3a2618', 2, 4, 3, 1); } });
  for (const [sx, S] of SIDES) {
    k.bone(`horn${S}`, 'head', sx * 2, 5, -10.4, 0, sx * 0.3); k.box(`horn${S}`, sx * 2.2, 3.8, -12, 1.4, 1.6, 4.4, STEEL);
    for (const [n, z] of [['a', -4], ['b', 0.4], ['c', 4.8]] as const) { k.bone(`${n}${S}`, 'root', sx * 5, 5, z, 0, 0, sx * 0.5); k.box(`${n}${S}`, sx * 6, 0, z, 1.4, 5.6, 1.6, IRON, undefined, { key: 'leg' }); }
  }
  return { legLen: 0.3 };
};

// --- the quarter bell: it carries what it strikes
export const bellModel: Model = (k) => {
  const B: Coat = { base: '#a9793a', alt: '#7f8a5a', rate: 0.26, top: '#d9ab58', noise: 0.13 };
  const band: Paint = { a: (f) => { if (f.h > 3) f.p('#6b4a1c', 0, f.h - 2, f.w, 1).p('#f0d083', 0, f.h - 1, f.w, 1); } };
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 12, 0);
  // the bell: wide at the lip
  k.box('body', 0, 10, 0, 30, 5, 26, B, band).box('body', 0, 15, 0, 26, 7, 22, B, { f: (f) => { f.eyes('#7f5a28', (g) => { g.p('#1d1512', 5, 1, 6, 5).p('#1d1512', 15, 1, 6, 5).glow(HOT, 6, 2, 4, 3).glow('#fff4cc', 8, 2, 1, 3).glow(HOT, 16, 2, 4, 3).glow('#fff4cc', 17, 2, 1, 3); }); } });
  k.box('body', 0, 22, 0, 22, 8, 18, B, { ...band, f: (f) => { for (let i = 0; i < 12; i++) f.p('#6b4a1c', 2 + i * 1.6, 3 + (i % 2) * 2, 1, 2); } }).box('body', 0, 30, 0, 15, 4, 13, B, band).box('body', 0, 34, 0, 6, 4, 6, IRON, rivets);
  k.box('body', 0, 6, 0, 12, 5, 12, IRON); // (what it stands with)
  k.bone('clap', 'body', 0, 12, 0); k.box('clap', 0, 4, -9, 5, 6, 5, STEEL);
  k.bone('key', 'body', 0, 24, 9); k.box('key', 0, 23, 11, 2.4, 2.4, 5, STEEL).box('key', 0, 21.8, 14, 15, 5, 2, BRASS, { f: (f) => f.clear(2, 1, 4, f.h - 2).clear(f.w - 6, 1, 4, f.h - 2), b: (f) => f.clear(2, 1, 4, f.h - 2).clear(f.w - 6, 1, 4, f.h - 2) }, { cut: true });
  for (const [sx, S] of SIDES) {
    k.bone(`leg${S}`, 'root', sx * 6.5, 9, 0); k.box(`leg${S}`, sx * 6.5, 0, 0, 7, 9, 9, IRON, rivets, { key: 'leg' });
    k.bone(`arm${S}`, 'body', sx * 14, 26, 0); k.box(`arm${S}`, sx * 16, 24, 0, 7, 6, 8, IRON, rivets, { key: 'pad' }).box(`arm${S}`, sx * 16.6, 12, 0, 4, 13, 5, IRON, undefined, { key: 'arm' });
    k.box(`arm${S}`, sx * 16.6, 5, -2, 8, 9, 13, BRASS, { a: (f) => { if (f.w > 6) f.p('#f0d083', 0, 1, f.w, 1).p('#6b4a1c', 0, f.h - 2, f.w, 1); } }, { key: 'hammer' });
  }
  return { legLen: 0.55 };
};

// --- the cuckoo: a clock like a little house that left its wall, and who lives in it
export const cuckooModel: Model = (k) => {
  const ROOF: Coat = { base: '#4c2f22', alt: '#3a2319', rate: 0.3, top: '#6b4630', noise: 0.12 }, LEAF: Coat = { base: '#4f7046', alt: '#3e5a38', rate: 0.3, noise: 0.14 };
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 8, 0);
  k.box('body', 0, 8, 0, 12, 12, 8, WOOD, { f: (f) => { dial(f, '#d8ad55', '#f2ead2', null, 0.7); f.p('#2b160d', 3, 0, 6, 5); } });
  for (const [sx] of SIDES) k.box('body', sx * 4.2, 19.4, 0, 10, 2, 11, ROOF, undefined, { rot: [0, 0, -sx * 0.62], key: 'roof' }).box('body', sx * 6.4, 8.4, -0.4, 1.6, 10, 8.6, LEAF, undefined, { key: 'leaf' });
  k.box('body', 0, 22.4, 0, 2, 3, 2, BRASS);
  k.bone('bird', 'body', 0, 17.4, -2); k.box('bird', 0, 15.4, -2.4, 4, 4, 5, '#5f8fae', { f: (f) => f.glow('#fff0b0', 0, 1, 1, 1).glow('#fff0b0', 3, 1, 1, 1) }); k.box('bird', 0, 16, -5.6, 1.6, 1.4, 2, '#f0a030').box('bird', 0, 19.2, -2, 1, 2, 2.4, '#8fc0d8');
  for (const [sx, S] of SIDES) { k.bone(`door${S}`, 'body', sx * 3, 17, -4.1); k.box(`door${S}`, sx * 1.5, 14.8, -4.3, 3, 5, 0.6, ROOF, { a: (f) => f.p('#d8ad55', 0, 0, f.w, 1) }); }
  k.bone('bob', 'body', 0, 9, -1); k.box('bob', 0, 3.4, -1, 0.7, 5.4, 0.7, STEEL).box('bob', 0, 1.6, -1, 3, 3, 1, BRASS);
  for (const [sx, S] of SIDES) { k.bone(`leg${S}`, 'root', sx * 3.4, 8, 0.4); k.box(`leg${S}`, sx * 3.4, 1.4, 0.4, 1.6, 6.8, 1.6, STEEL, undefined, { key: 'leg' }).box(`leg${S}`, sx * 3.4, 0, -0.8, 3.4, 1.4, 5, BRASS, undefined, { key: 'foot' }); }
  return { legLen: 0.5 };
};
