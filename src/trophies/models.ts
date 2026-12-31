// The moving parts of the five trophies, made of boxes like the game's
// creatures. Their bases and cases belong to the land (echoes/shapes.ts); these
// stand on them. Data only: sizes in sixteenths of a block, feet at 0, front to -z.

import type { Coat, Face, Kit } from '../engine/mobs/rig';

const DUST = '#8a7a92';
const TIN: Coat = { base: '#c9785a', alt: '#b5654a', rate: 0.12, top: '#dd8f6c', belly: '#ead9c0', bellyUp: 0.2, noise: 0.06 };
const BRASS: Coat = { base: '#d2a24a', alt: '#b08233', rate: 0.2, top: '#ecc673', noise: 0.09 };
const WOOD: Coat = { base: '#efe2c8', alt: '#e2d3b4', rate: 0.25, top: '#fbf3e0', belly: '#d8c8a8', bellyUp: 0.3, noise: 0.07 };
const PENCIL = '#8d8272';

/** A flame that burns downward: three tongues, each hung from the one above. */
export function flame(k: Kit): void {
  const lit = (a: string, b: string) => ({ a: (f: Face): void => { f.glow(a, 0, 0, f.w, f.h); f.glow(b, 0, 0, f.w, 1); }, u: (f: Face): void => { f.glow(a, 0, 0, f.w, f.h); }, t: (f: Face): void => { f.glow(b, 0, 0, f.w, f.h); } });
  k.bone('root', null, 0, 0, 0).bone('a', 'root', 0, 0, 0).bone('b', 'a', 0, -1.4, 0).bone('c', 'b', 0, -2.6, 0);
  k.box('a', 0, -1.6, 0, 3, 1.8, 3, '#ffc25a', lit('#ffc25a', '#fff2c0')).box('b', 0, -2.8, 0, 2, 1.6, 2, '#ff9a3c', lit('#ff9a3c', '#ffc25a')).box('c', 0, -3.8, 0, 1, 1.4, 1, '#f2642a', lit('#f2642a', '#ff9a3c'));
}

/** The clock's hands and what swings behind the glass. The dial's middle is at (0, 19.5). */
export function works(k: Kit): void {
  k.bone('root', null, 0, 0, 0);
  k.bone('hour', 'root', 0, 19.5, -4.3).box('hour', 0, 19.1, -4.3, 1, 3, 0.4, '#2c2018');
  k.bone('tide', 'root', 0, 19.5, -4.6).box('tide', 0, 19.2, -4.6, 0.6, 4, 0.3, '#c8482e');
  k.box('root', 0, 19, -4.8, 1, 1, 0.4, '#ecc673');
  k.bone('swing', 'root', 0, 14.2, -3.2).box('swing', 0, 8.6, -3.2, 0.5, 5.4, 0.3, '#b8892f').box('swing', 0, 6.8, -3.2, 2.2, 2.2, 0.5, BRASS, { f: (f) => f.p('#fff0b8', 0, 0, 1, 1) });
}

/** The tin cat asleep on its paws, the key in its back still going round. */
export function cat(k: Kit): void {
  const seam = (f: Face): void => { f.p('#8f4a34', 0, 0, 1, f.h).p('#8f4a34', f.w - 1, 0, 1, f.h); };
  const stripes = (f: Face): void => { for (let x = 2; x < f.w - 1; x += 3) f.p('#8f4a34', x, 0, 1, Math.ceil(f.h * 0.45)); };
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 1, 1);
  k.box('body', 0, 0, 1.2, 7, 5.4, 7.6, TIN, { s: stripes, t: stripes, b: seam }).box('body', 0, 0, 1, 8, 4, 6, TIN, { s: stripes });
  k.box('body', 0, 0, -3, 5.6, 1.6, 2.6, '#ead9c0', { f: (f) => f.p('#c9a98c', 1, 1, 1, 1).p('#c9a98c', f.w - 2, 1, 1, 1) });
  k.bone('key', 'body', 0, 5.2, 2.4).box('key', 0, 5, 2.4, 0.8, 1.6, 0.8, BRASS).box('key', 0, 6.4, 2.4, 4, 2.2, 0.6, BRASS, { f: (f) => f.clear(1, 1, 1, 1).clear(f.w - 2, 1, 1, 1), b: (f) => f.clear(1, 1, 1, 1).clear(f.w - 2, 1, 1, 1) }, { cut: true });
  k.bone('head', 'body', 0, 4, -2.4);
  k.box('head', 0, 2, -4.6, 6, 4.8, 4.4, TIN, {
    f: (f) => { f.p('#ead9c0', 1, 2, 4, 3).p('#f4b0a4', 2.5, 2, 1, 1).p('#3a2618', 0, 2, 2, 1).p('#3a2618', 4, 2, 2, 1).p('#8f4a34', 2.5, 3, 1, 1).p('#8f4a34', 2, 0, 2, 1); },
    t: stripes,
  });
  for (const s of [-1, 1]) {
    const S = s < 0 ? 'L' : 'R';
    k.bone(`ear${S}`, 'head', s * 2, 6.6, -4.2).box(`ear${S}`, s * 2, 6.6, -4.2, 2, 1.2, 0.8, TIN, { f: (f) => f.p('#f4b0a4', 0, 0, 1, 1) }).box(`ear${S}`, s * 2.3, 7.8, -4.2, 1, 0.8, 0.8, TIN);
    k.box('head', s * 3.6, 3.2, -6.6, 2.6, 0.3, 0.3, '#e8e0d0', undefined, { rot: [0, s * 0.3, s * 0.1], key: 'wh' });
  }
  k.bone('tail', 'body', 3.4, 1, 4).box('tail', 4.4, 0, 2.6, 1.8, 1.8, 5, TIN).bone('tip', 'tail', 4.4, 1, 0.2).box('tip', 4.4, -0.1, -1, 2.4, 2.2, 2.6, DUST);
}

/** The block nobody painted: planed wood with the pencil lines still on it. */
export function blank(k: Kit): void {
  k.bone('root', null, 0, 0, 0).bone('b', 'root', 0, 5, 0);
  const line = (f: Face): void => { for (let i = 0; i < f.w; i++) if (i % 3) { f.p(PENCIL, i, 0).p(PENCIL, 0, i); if (i < 6) f.p(PENCIL, i, f.h - 1).p(PENCIL, f.w - 1, i); } };
  k.box('b', 0, 0.8, 0, 9, 9, 9, WOOD, {
    // four signs begun, none finished: an arrow, a brush stroke, a dial, a foot
    f: (f) => { line(f); f.p(PENCIL, 4, 2).p(PENCIL, 3, 3, 3, 1).p(PENCIL, 4, 4, 1, 3); },
    b: (f) => { line(f); f.p(PENCIL, 2, 5, 3, 1).p(PENCIL, 5, 4, 2, 1); },
    r: (f) => { line(f); f.p(PENCIL, 3, 2, 3, 1).p(PENCIL, 2, 3, 1, 3).p(PENCIL, 6, 3, 1, 2).p(PENCIL, 4, 4, 1, 1); },
    l: (f) => { line(f); f.p(PENCIL, 3, 2, 2, 4).p(PENCIL, 5, 3, 1, 2); },
    t: (f) => { line(f); f.p('#d8a07a', 6, 6, 2, 2); },
  });
}
