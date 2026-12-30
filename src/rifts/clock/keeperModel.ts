// The Timekeeper: a tall frame of ribs round one great spring, and over it an
// armour that is put on by the hour, piece after piece, until at noon there is
// no way in. His weapon is the hour hand of his own clock. Inside, where the
// spring is, somebody small sits and turns it all.

import type { Coat, Face, Paint } from '../../engine/mobs/rig';
import { SIDES, beam, type Model } from '../../engine/mobs/parts';

const BRASS: Coat = { base: '#a97c32', alt: '#8a6227', rate: 0.22, top: '#d8ad55', noise: 0.12 }, IRON: Coat = { base: '#3a3f49', alt: '#2c3038', rate: 0.24, top: '#5a616c', noise: 0.12 };
const PLATE: Coat = { base: '#4a5264', alt: '#3b4252', rate: 0.22, top: '#7f8a9e', noise: 0.1 }, CLOTH: Coat = { base: '#3b2547', alt: '#2e1c39', rate: 0.25, noise: 0.14 }, STEEL: Coat = { base: '#b4bec6', alt: '#929da6', rate: 0.2, top: '#e4ecf0', noise: 0.08 };
const GOLD = '#e8bd5c', edge: Paint = { a: (f) => { f.p(GOLD, 0, 0, f.w, 1).p('#a87a2c', 0, f.h - 1, f.w, 1); if (f.w > 5) { f.p(GOLD, 0, 0, 1, f.h).p('#a87a2c', f.w - 1, 0, 1, f.h); } } };
const numerals = (f: Face): void => {
  const c = (f.w - 1) / 2, R = f.w / 2;
  for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) { const d = Math.hypot(x - c, y - c) / R; if (d > 1.05) f.clear(x, y); else if (d > 0.84) f.p(GOLD, x, y); else f.glow(d < 0.3 ? '#fffbe6' : '#ffe6a8', x, y, 1, 1, 0.8); }
  for (let i = 0; i < 12; i++) f.p('#2a1c12', Math.round(c + Math.sin(i / 12 * 6.283) * R * 0.7), Math.round(c - Math.cos(i / 12 * 6.283) * R * 0.7));
};

/** the pieces he puts on, in the order of the hours (last on, first off) */
export const PIECES = ['greaveL', 'greaveR', 'tasset', 'cuirass', 'padL', 'padR', 'helm'] as const;

export const keeperModel: Model = (k) => {
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 17, 0);
  // what he is: ribs, and the spring
  k.box('body', 0, 15, 0, 9, 4, 7, IRON).box('body', 0, 19, 1.8, 2.4, 16, 2.4, BRASS);
  for (const y of [20, 24, 28]) for (const [sx] of SIDES) k.box('body', sx * 4.6, y, 0, 1.4, 2, 8, BRASS, undefined, { key: 'rib' }).box('body', sx * 2.8, y, -3.8, 3.6, 2, 1.2, BRASS, undefined, { key: 'ribf' });
  k.bone('heart', 'body', 0, 25.5, -0.6);
  k.box('heart', 0, 21, -0.6, 7, 9, 5, '#ffb545', { a: (f) => { for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) { const d = Math.max(Math.abs(x - f.w / 2 + 0.5), Math.abs(y - f.h / 2 + 0.5)); f.glow(d % 2 < 1 ? '#fff0b8' : '#ff9a30', x, y, 1, 1, d % 2 < 1 ? 1 : 0.7); } } });
  k.box('body', 0, 32, 0, 13, 3.4, 7, IRON, edge);
  // the owl behind the ribs
  k.bone('owl', 'body', 0, 28, -3); k.box('owl', 0, 26.4, -3.4, 4, 4, 2.4, '#8a6a4a', { f: (f) => { f.glow('#ffe9a0', 0, 1, 1, 2).glow('#ffe9a0', 3, 1, 1, 2).p('#e8a030', 1, 2, 2, 1); } });
  k.bone('head', 'body', 0, 35.4, 0);
  k.box('head', 0, 35.6, 0, 3, 3, 3, IRON); k.box('head', 0, 38, -0.4, 11, 11, 3, BRASS, { f: numerals, b: (f) => { for (let y = 0; y < 11; y++) for (let x = 0; x < 11; x++) if (Math.hypot(x - 5, y - 5) > 5.7) f.clear(x, y); }, s: (f) => f.clear(0, 0, f.w, 3).clear(0, 8, f.w, 3), t: (f) => f.clear(0, 0, 3, f.h).clear(8, 0, 3, f.h), u: (f) => f.clear(0, 0, 3, f.h).clear(8, 0, 3, f.h) }, { cut: true });
  k.bone('hh', 'head', 0, 43.5, -2.1); k.box('hh', 0, 43.2, -2.2, 1, 3.2, 0.5, '#2a1c12'); k.bone('mh', 'head', 0, 43.5, -2.3); k.box('mh', 0, 43.2, -2.5, 0.8, 4.6, 0.5, '#2a1c12');
  // a cloak of dark cloth, torn at the hem
  k.bone('cloak', 'body', 0, 34, 4.4); k.box('cloak', 0, 8, 5, 17, 26, 1.2, CLOTH, { a: (f) => { for (let x = 0; x < f.w; x++) { const h = 1 + ((x * 7) % 5); if (f.w > 5) f.clear(x, f.h - h, 1, h); } f.p(GOLD, 0, 0, f.w, 1); } }, { cut: true });
  for (const [sx, S] of SIDES) {
    k.bone(`leg${S}`, 'root', sx * 4, 17, 0);
    k.box(`leg${S}`, sx * 4, 2, 0, 2.6, 15, 2.8, BRASS, undefined, { key: 'leg' }).box(`leg${S}`, sx * 4, 0, -1, 5, 2.4, 7.4, IRON, edge, { key: 'foot' });
    k.bone(`greave${S}`, `leg${S}`, sx * 4, 9, 0); k.box(`greave${S}`, sx * 4, 3.4, 0, 5.4, 10, 5.8, PLATE, edge, { key: 'greave' }).box(`greave${S}`, sx * 4, 11.6, -1.4, 4.4, 4, 5, PLATE, edge, { key: 'knee' });
    k.bone(`arm${S}`, 'body', sx * 8, 33, 0);
    k.box(`arm${S}`, sx * 8.6, 20, 0, 2.4, 14, 2.6, BRASS, undefined, { key: 'arm' }).box(`arm${S}`, sx * 8.6, 17.4, 0, 3.8, 3.6, 4, IRON, undefined, { key: 'hand' });
    k.bone(`pad${S}`, `arm${S}`, sx * 9, 33, 0); k.box(`pad${S}`, sx * 10, 30.6, 0, 8, 6, 9, PLATE, edge, { key: 'pad' }).box(`pad${S}`, sx * 11.4, 36, 0, 6, 2.6, 7, PLATE, edge, { key: 'pad2' }).box(`pad${S}`, sx * 8.6, 21, 0, 4.8, 6.4, 5, PLATE, edge, { key: 'vam' });
  }
  k.bone('tasset', 'body', 0, 18, 0); k.box('tasset', 0, 12.4, 0, 12, 7, 10, PLATE, { ...edge, f: (f) => f.p(GOLD, 5, 1, 2, 5) });
  k.bone('cuirass', 'body', 0, 27, 0); k.box('cuirass', 0, 19, 0, 14, 15, 11, PLATE, { a: edge.a, f: (f) => { for (let i = 0; i < 12; i++) f.p(GOLD, Math.round(6.5 + Math.sin(i / 12 * 6.283) * 4.6), Math.round(7 - Math.cos(i / 12 * 6.283) * 4.6)); f.p('#ffe6a8', 6, 3, 1, 5).p('#ffe6a8', 7, 6, 3, 1); } });
  k.bone('helm', 'head', 0, 43, 0);
  k.box('helm', 0, 36.8, 1.6, 13.4, 13.6, 7.6, PLATE, { ...edge, f: (f) => f.clear(1, 1, f.w - 2, f.h - 2) }, { cut: true }).box('helm', 0, 40.6, -2.6, 13, 1.6, 1.6, PLATE).box('helm', 0, 45, -2.6, 13, 1.6, 1.6, PLATE).box('helm', 0, 50, 1.4, 3, 6, 9, PLATE, edge);
  for (const [sx] of SIDES) k.box('helm', sx * 7.8, 45, 1, 2.6, 9, 4, PLATE, edge, { rot: [0, 0, -sx * 0.35], key: 'horn' });
  // the hour hand, taller than he is
  k.bone('hand', 'armR', 8.6, 19, -1);
  beam(k, 'hand', [8.6, 19, 16], [8.6, 19, -22], 2, IRON);
  k.box('hand', 8.6, 16, -23, 2, 8, 7, STEEL, { a: edge.a }).box('hand', 8.6, 13.4, -29, 2, 13, 8, STEEL, { a: edge.a, s: (f) => { f.clear(0, 0, 2, 3).clear(0, f.h - 3, 2, 3); f.p('#6b7480', 3, 4, 2, 5); } }, { cut: true }).box('hand', 8.6, 17, -36, 2, 6, 7, STEEL).box('hand', 8.6, 18.6, -41, 2, 2.6, 5, STEEL); k.box('hand', 8.6, 17, 15, 2.6, 5, 5, BRASS);
  return { legLen: 1.05 };
};
