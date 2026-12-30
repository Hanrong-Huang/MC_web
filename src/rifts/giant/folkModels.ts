// Who lives in the giant's room and means no harm: a button who stands guard,
// a spider who sews, and a tin can that remembers what was said into it.

import type { Face } from '../../engine/mobs/rig';
import type { Model } from '../../engine/mobs/parts';

/** A coat button on legs of thread, a thimble for a helmet and a pin for a spear. */
export const buttonModel: Model = (k) => {
  const red = { base: '#c8472f', alt: '#d65a3c', rate: 0.14, noise: 0.05 }, rim = { base: '#a83824', alt: '#b8432c', rate: 0.12, noise: 0.04 }, thread = '#efe2c4';
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 6, 0);
  for (const [s, n] of [[-1, 'L'], [1, 'R']] as const) { k.bone(`leg${n}`, 'root', s * 2.4, 7, 0); k.box(`leg${n}`, s * 2.4, 1, 0, 1, 6, 1, thread).box(`leg${n}`, s * 2.4, 0, -0.6, 2, 1.2, 3.2, '#3d5f86'); }
  // the disc, in steps; its four holes are its eyes, sewn through with thread
  const eyes = (f: Face): void => {
    const at: [number, number][] = [[3, 2], [8, 2], [3, 6], [8, 6]];
    f.p('#c8472f', 0, 0, f.w, f.h); f.p('#a83824', 1, 0, f.w - 2, 1).p('#a83824', 1, f.h - 1, f.w - 2, 1).p('#de6b4c', 0, 1, 1, f.h - 2);
    f.eyes('', (g) => { for (const [x, y] of at) g.p('#2a1512', x, y, 3, 3).p('#fff6e2', x, y, 2, 2).p('#17120f', x, y + 1, 1, 1); }, (g) => { for (const [x, y] of at) g.p('#7e2a1b', x, y + 1, 3, 1); });
    f.p(thread, 6, 4, 2, 1);
  };
  k.box('body', 0, 6, 0, 9, 2, 3, rim).box('body', 0, 8, 0, 14, 10, 3, red, { f: eyes }).box('body', 0, 18, 0, 9, 2, 3, rim).box('body', 0, 9, 0, 16, 8, 2, rim);
  k.bone('hat', 'body', 0, 20, 0);
  k.box('hat', 0, 19.4, 0, 9, 1.4, 6, '#8d949c').box('hat', 0, 20.8, 0, 7, 3.6, 5, { base: '#a9b0b8', alt: '#7f868e', rate: 0.34, noise: 0.04 }).box('hat', 0, 24.4, 0, 5, 1, 3.6, '#bcc3ca');
  for (const [s, n] of [[-1, 'L'], [1, 'R']] as const) { k.bone(`arm${n}`, 'body', s * 8, 13, 0); k.box(`arm${n}`, s * 8.4, 7.4, 0, 1, 6, 1, thread).box(`arm${n}`, s * 8.4, 6, 0, 1.8, 1.8, 1.8, '#f5ead2'); }
  k.box('armR', 8.4, 0.4, -1.6, 0.7, 25, 0.7, '#c3cad2').box('armR', 8.4, 25, -1.6, 2.4, 2.4, 2.4, '#4f8fc0');
  return { legLen: 0.4 };
};

/** Eight hands, all of them busy. Low enough for a hut of books. */
export const spiderModel: Model = (k) => {
  const plum = { base: '#5c4270', alt: '#6d5084', rate: 0.2, noise: 0.06 }, leg = '#3d2c4c';
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 5, 0);
  k.box('body', 0, 3.4, 4.4, 9, 7.4, 8.4, plum, { t: (f) => { f.p('#d9a441', 2, 2, f.w - 4, 1).p('#d9a441', 2, 4, f.w - 4, 1).p('#c8472f', 3, 3, f.w - 6, 1); } });
  k.box('body', 0, 3.8, -1.6, 5.4, 4.6, 4, plum);
  // a tape measure round her neck
  k.box('body', 0, 4.4, -3.4, 6.2, 1.2, 1.2, '#f0d060', { f: (f) => { for (let x = 0; x < f.w; x += 2) f.p('#3d2c4c', x, 0); } }).box('body', -2.4, 1.6, -3.7, 1.2, 3.4, 0.6, '#f0d060').box('body', 2.6, 2.4, -3.7, 1.2, 2.6, 0.6, '#f0d060');
  k.bone('head', 'body', 0, 7, -3.4);
  k.box('head', 0, 5.2, -5.6, 6.6, 5.4, 4.6, plum, { f: (f) => { f.eyes('', (g) => { g.p('#cfe6ee', 1, 2, 2, 2).p('#cfe6ee', f.w - 3, 2, 2, 2).p('#17120f', 2, 3).p('#17120f', f.w - 3, 3).p('#fff6e2', 1, 0).p('#fff6e2', f.w - 2, 0).p('#fff6e2', 3, 0).p('#fff6e2', f.w - 4, 0); }, (g) => { g.p('#3d2c4c', 1, 3, 2, 1).p('#3d2c4c', f.w - 3, 3, 2, 1); }); f.p('#e0a05a', 0, 2).p('#e0a05a', 3, 2).p('#ef9fae', 1, 4).p('#ef9fae', f.w - 2, 4); } });
  k.box('head', 0, 10.6, -5.2, 3, 1.6, 2.6, '#c8472f').box('head', 1, 12, -5, 0.5, 2.4, 0.5, '#c3cad2');
  let n = 0;
  for (const s of [-1, 1]) for (const [z, a] of [[-1.4, 0.5], [1.4, 0.15], [4, -0.2]] as const) {
    const b = `leg${n++}`;
    k.bone(b, 'body', s * 3, 6, z);
    k.box(b, s * 6, 7.2, z - a * 3, 5.4, 1.1, 1.1, leg, undefined, { rot: [0, s * a, s * 0.5] }).box(b, s * 9, 3.6, z - a * 6, 1, 7.4, 1, leg, undefined, { rot: [0, 0, s * 0.18] });
  }
  k.bone('armL', 'body', -3, 6, -3).bone('armR', 'body', 3, 6, -3);
  k.box('armL', -4.6, 5, -6, 1, 1, 6, leg, undefined, { rot: [-0.3, 0.3, 0] }).box('armL', -5.4, 3, -9.4, 0.5, 6.6, 0.5, '#c3cad2').box('armR', 4.6, 5, -6, 1, 1, 6, leg, undefined, { rot: [-0.3, -0.3, 0] });
  k.box('armR', 5.6, 4.6, -9.6, 3.4, 3.4, 2, '#e8dcc2', { f: (f) => f.p('#c8472f', 0, 1, f.w, 1) });
  return { legLen: 0.2 };
};

/** Somebody made a telephone of it once. The string is still tied. */
export const canModel: Model = (k) => {
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 5, 0);
  const label = (f: Face): void => { f.p('#c8472f', 0, 2, f.w, f.h - 4).p('#f3e6c8', 0, 3, f.w, 1).p('#f3e6c8', 0, f.h - 4, f.w, 1).p('#f0c040', Math.floor(f.w / 2) - 1, 4, 3, 2); };
  k.box('body', 0, 0.4, 0, 9, 9, 10, '#a9b0b8', { s: label, t: label, b: (f) => { f.p('#7f868e', 2, 2, f.w - 4, f.h - 4); }, f: (f) => { f.p('#8d949c', 0, 0, f.w, f.h); f.p('#1a1614', 1, 1, f.w - 2, f.h - 2); f.p('#5c5650', 2, f.h - 3, f.w - 4, 1); } });
  k.bone('string', 'body', 0, 5, 5);
  k.box('string', 0, 4.6, 9, 0.6, 0.6, 8, '#efe2c4', undefined, { rot: [0.16, 0, 0] }).box('string', 0.6, 1.4, 15.4, 0.6, 0.6, 7, '#efe2c4', undefined, { rot: [0.3, 0.3, 0] });
  return { legLen: 0.1 };
};
