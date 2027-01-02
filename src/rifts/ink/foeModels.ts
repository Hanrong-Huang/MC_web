// Who lives in the scroll, as models: paper people cut out flat like shadow
// puppets (you see them from the side, and when they turn they are a line for a
// moment), a brush that got up, folded cranes, carp in armour, and a seal stone.
// (Model space as in engine/mobs/rig.ts: pixels, feet at 0, looking down -z.)

import type { Face, Kit, Paint } from '../../engine/mobs/rig';
import { SIDES, type Model } from '../../engine/mobs/parts';

export const INK = '#1b1a1e', PAPER = '#f4ecd8', SHADE = '#cfc4a8', RED = '#c0331f', GREY = '#77736c';
export const PAL: Record<string, string> = { o: INK, w: PAPER, s: SHADE, r: RED, g: GREY, y: '#d9a441', d: '#3a3a42', b: '#3f7f9c', p: '#e98aa2', k: '#8e5e38' };

/** A flat shape from rows of texels, seen from either side; x = 0 is its front. */
export function cut(k: Kit, bone: string, x: number, y: number, z: number, rows: string[], thick = 0.8): void {
  const w = rows[0].length, none = (f: Face): void => { f.clear(0, 0, f.w, f.h); };
  k.box(bone, x, y, z, thick, rows.length, w, PAPER, { f: none, b: none, t: none, u: none, s: (f) => { f.clear(0, 0, f.w, f.h); f.map(rows, PAL); } }, { cut: true });
}

const ROBE = ['..oooooo..', '.owwwwwwo.', '.owwowwwo.', '.owwwowwo.', '.owrrrrwo.', '.oowwwwoo.', '.owwwwwwo.', 'owwowwwwo.', 'owwwwowwwo', 'owowwwwowo', 'owwwwwwwwo', 'oooooooooo'];
const MAIL = ['..oooooo..', '.odgdgddo.', '.ogdgdgdo.', '.odgdgddo.', '.orrrrrro.', '.oodgdgoo.', '.ogdgdgdo.', 'odgdgdgdo.', 'ogdgdgdgdo', 'odgdgdgddo', 'owwwwwwwwo', 'oooooooooo'];
const HEAD = ['..ooooo..', '.owwwwwo.', '.owwwwwo.', 'oowowwwo.', 'owwwwwwo.', '.owrwwwo.', '..owwwo..', '...ooo...'];
const HAT = ['.......o.......', '.....ooooo.....', '...oowwwwwoo...', '.oowwwowwwowoo.', 'ooooooooooooooo'];
const HELM = ['......r......', '.....rr......', '....ooooo....', '..oodddddoo..', '.oddgddddddo.', 'ooooooooooooo'];
const LEG = ['.oo.', 'owwo', 'owwo', '.owo', 'oooo'];

function figure(k: Kit, body: string[], hat: string[], head = HEAD): void {
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 5, 0);
  cut(k, 'body', 0, 4.4, 0.4, body);
  k.bone('head', 'body', 0, 16, 0);
  cut(k, 'head', 0.1, 15.6, -0.4, head);
  cut(k, 'head', 0.3, 21, -0.4, hat, 1.1);
  for (const [sx, n] of SIDES) { k.bone(`leg${n}`, 'root', sx * 0.7, 5, 0); cut(k, `leg${n}`, sx * 0.7, 0, sx * 1.4, LEG); }
  k.bone('arm', 'body', 0.9, 14, 0.6);
}
export const manModel: Model = (k) => {
  figure(k, ROBE, HAT);
  // a sabre, held ahead
  cut(k, 'arm', 1.2, 11.6, -7, ['...oo..........', '..owwooooooo...', '.owwwwwwwwwwoo.', 'oooooowwwwwwwwo', '......ooooowwoo', '............rr.'].map((r) => [...r].join('')), 1);
  return { legLen: 0.4 };
};
export const lancerModel: Model = (k) => {
  figure(k, MAIL, HELM);
  cut(k, 'arm', 1.2, 11.4, -9, ['...oo...............................', 'oowwooorr...........................', 'owwwwworrkkkkkkkkkkkkkkkkkkkkkkkkkkk', 'oowwooorr..........oooo.............', '...oo...............................'], 1);
  k.bone('flag', 'body', -0.8, 14, 4); cut(k, 'flag', -1, 12, 7, ['orrrrro.', 'orryrrro', 'orryrro.', 'orrrro..', 'o.......', 'o.......', 'o.......', 'o.......'], 0.8);
  return { legLen: 0.4 };
};

/** Hardly there: the lines of somebody with long sleeves and a thin blade. */
const GOWN = ['..oooooo..', '.o......o.', '.o..o...o.', '.o...o..o.', '.obbbbbbo.', '.oo....oo.', '.o......o.', 'o..o.....o', 'o...o....o', 'o.o....o.o', 'o........o', 'oo.oo.oo.o'];
const VEIL = ['..ooooo..', '.o.....o.', 'o.......o', 'o.oo.oo.o', 'o.......o', '.o..o..o.', '..o...o..', '...ooo...'];
const KNOT = ['.....oo........', '....o..o.......', '.....oo........', '...oooooo......', '..o......o.....'];
export const faintModel: Model = (k) => {
  figure(k, GOWN, KNOT, VEIL);
  cut(k, 'arm', 1.2, 11.4, -9, ['..o.................', '.o.ooooooooooooooooo', 'o..................o', '.o.oooooooooooooooo.', '..o.................'], 1);
  return { legLen: 0.4 };
};
/** ... and one behind an oiled-paper umbrella */
export const brollyModel: Model = (k) => {
  figure(k, ROBE.map((r) => r.replace(/r/g, 'b')), HELM);
  cut(k, 'arm', 1.2, 11.6, -10, ['..........................', 'yyoooooooooooooooooooooooo', 'yyokkkkkkkkkkkkkkkkkkkkkkk', '..oooooooooooooooooooooooo'], 1);
  // (open, seen from the side: a bow of red paper with its ribs, before it from head to knee)
  k.bone('umb', 'arm', 0, 12.6, -10);
  cut(k, 'umb', 1.4, 1.6, -11.5, ['.....ooo', '...oorro', '..orrryo', '..orryro', '.orryrro', '.orrrrro', '.oryrrro', 'orrryrro', 'orrrrrro', 'ooooooo.', 'okkkkkkk', 'ooooooo.', 'orrrrrro', 'orrryrro', '.oryrrro', '.orrrrro', '.orryrro', '..orryro', '..orrryo', '...oorro', '.....ooo'], 1.2);
  return { legLen: 0.4 };
};

/** A writing brush that stands on its wet tip. */
export const impModel: Model = (k) => {
  const eyes: Paint = { a: (f) => { if (f.h < 4) return; f.p('#8f2317', 0, 0, f.w, 1).p('#8f2317', 0, f.h - 1, f.w, 1); }, s: (f) => { f.eyes(RED, (g) => { g.p('#fff6df', 0, 1, 3, 3).p(INK, 0, 2, 2, 2); }); }, f: (f) => f.eyes(RED, (g) => { g.p('#fff6df', 0, 1, 2, 3).p('#fff6df', f.w - 2, 1, 2, 3).p(INK, 1, 2, 1, 2).p(INK, f.w - 2, 2, 1, 2); }) };
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 0, 0);
  k.box('body', 0, 0, 0, 1.6, 2.2, 1.6, INK).box('body', 0, 2, 0, 3.6, 2.6, 3.6, INK).box('body', 0, 4.4, 0, 5.4, 3, 5.4, '#4b4a50', { a: (f) => { for (let x = 0; x < f.w; x += 2) f.p(PAPER, x, 0, 1, 2); } }).box('body', 0, 7.2, 0, 5, 2, 5, PAPER, { a: (f) => { for (let x = 1; x < f.w; x += 2) f.p(SHADE, x, 0, 1, f.h); } });
  k.bone('head', 'body', 0, 9, 0);
  k.box('head', 0, 9, 0, 5.2, 5.4, 5.2, RED, eyes);
  const stick: Paint = { a: (f) => { if (f.h < 6) return; for (const y of [3, 8, 13]) f.p('#5f7f3c', 0, y, f.w, 1); f.p('#d6e0a0', 0, 0, 1, f.h); } };
  k.box('head', 0, 14.2, 0, 3.4, 15, 3.4, '#a5b566', stick).box('head', 0, 29, 0, 2.2, 1.4, 2.2, INK).box('head', 0, 30.2, 0, 0.8, 3, 0.8, RED);
  return { legLen: 0.1 };
};

/** Folded paper: all edges and points. */
export const craneModel: Model = (k) => {
  const edge: Paint = { a: (f) => { f.p(SHADE, 0, f.h - 1, f.w, 1).p(INK, 0, 0, f.w, 1); } };
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 8, 0);
  k.box('body', 0, 6, 0, 4.4, 4.4, 10, PAPER, edge).box('body', 0, 6.8, 6.6, 3, 2.6, 5, PAPER, edge, { rot: [0.35, 0, 0] }).box('body', 0, 8.4, 10, 1.6, 1.4, 5, INK, undefined, { rot: [0.5, 0, 0] });
  k.bone('neck', 'body', 0, 9, -4.6);
  k.box('neck', 0, 9, -6, 2, 8, 2.2, PAPER, { a: (f) => { if (f.h > 4) f.p(INK, 0, 2, f.w, 5); } }, { rot: [-0.45, 0, 0] });
  k.bone('head', 'neck', 0, 16.4, -7.6);
  k.box('head', 0, 15.6, -8.6, 2.8, 2.8, 3.6, PAPER, { t: (f) => f.p(RED, 0, 0, f.w, f.h), s: (f) => { f.p(RED, 0, 0, f.w, 1).p(INK, 1, 1, 1, 1); } }).box('head', 0, 15.8, -12.4, 1, 1.2, 4.6, '#d9a441');
  for (const [sx, n] of SIDES) {
    k.bone(`wing${n}`, 'body', sx * 2, 10, 0);
    k.box(`wing${n}`, sx * 8, 9.6, 0.5, 12, 0.9, 10, PAPER, { t: (f) => { f.p(SHADE, 0, 3, f.w, 1).p(SHADE, 0, 6, f.w, 1); }, u: (f) => f.p(SHADE, 0, 0, f.w, f.h), s: (f) => f.p(INK, 0, 0, f.w, 1) });
    k.bone(`tip${n}`, `wing${n}`, sx * 14, 10, 0);
    k.box(`tip${n}`, sx * 18.4, 9.6, 1.4, 9, 0.8, 8, INK, { t: (f) => f.p('#3a3a42', 0, 2, f.w, 1) });
    k.box('root', sx * 1.4, 1, 2.4, 0.8, 5.4, 0.8, INK);
  }
  return { legLen: 0.3 };
};

/** A carp on its tail, in mail, with a lily leaf for a shield. */
export const carpModel: Model = (k) => {
  const scales: Paint = { a: (f) => { for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) { const o = (y >> 1) % 2; if ((x + o * 2) % 4 === 0 || y % 4 === 3) f.p(y > f.h * 0.4 ? '#e9dcc0' : '#d8512c', x, y); } }, f: (f) => { f.p('#f6ecd6', 1, 0, f.w - 2, f.h); for (let y = 1; y < f.h; y += 3) f.p(SHADE, 1, y, f.w - 2, 1); }, b: (f) => { f.p(INK, (f.w >> 1) - 1, 0, 2, f.h); } };
  k.bone('root', null, 0, 0, 0).bone('tail', 'root', 0, 6, 1);
  k.box('tail', 0, 3, 1.4, 5, 5, 5, '#d8512c', scales).box('tail', 0, 0.8, 4, 2.2, 2.6, 7, '#e46a3c', { s: (f) => { for (let x = 0; x < f.w; x += 2) f.p(INK, x, 0, 1, f.h); } }).box('tail', 0, 0.4, -2, 2, 2, 5, '#e46a3c', { s: (f) => { for (let x = 0; x < f.w; x += 2) f.p(INK, x, 0, 1, f.h); } });
  k.bone('body', 'tail', 0, 8, 1);
  k.box('body', 0, 7.4, 0.6, 8, 9.4, 9.4, '#d8512c', scales);
  // a fin along the back, rays and all
  k.box('body', 0, 8, 6.6, 1, 9, 3.6, '#f0a03c', { s: (f) => { for (let y = 1; y < f.h; y += 2) f.p(INK, 0, y, f.w, 1); } });
  k.bone('head', 'body', 0, 16.6, 0);
  k.box('head', 0, 16.4, -0.6, 7.4, 7, 9.6, '#e8593a', { s: (f) => { f.p('#f6ecd6', 0, 4, 5, 3); f.eyes('#d8512c', (g) => { g.p('#fff6df', 2, 1, 3, 3).p(INK, 2, 2, 2, 2); }); f.p(INK, 6, 0, 1, 6); }, f: (f) => { f.p('#f6ecd6', 1, 3, f.w - 2, 4).p(INK, 2, 4, f.w - 4, 1); } });
  k.box('head', 0, 23, 0, 6.4, 1.8, 6.4, '#3a4a5c', { a: (f) => f.p('#d9a441', 0, f.h - 1, f.w, 1) }).box('head', 0, 24.6, 0, 1.4, 3, 1.4, RED);
  for (const [sx] of SIDES) k.box('head', sx * 2.4, 16, -6.6, 0.8, 0.8, 4, '#f0a03c', undefined, { rot: [0.5, 0, 0] });
  k.bone('arm', 'body', 3.6, 14, -2);
  k.box('arm', 5, 10, -6, 1.2, 9, 9, '#4f8f48', { s: (f) => { for (const [x, y] of [[0, 0], [f.w - 1, 0], [0, f.h - 1], [f.w - 1, f.h - 1]]) f.clear(x, y); f.p('#8fc06a', f.w >> 1, 0, 1, f.h).p('#8fc06a', 0, f.h >> 1, f.w, 1).p(INK, (f.w >> 1) - 1, (f.h >> 1) - 1, 2, 2); } }, { cut: true });
  return { legLen: 0.3 };
};

/** A great seal of pale stone. What it prints is red. */
export const sealModel: Model = (k) => {
  const S = 32, stone = { base: '#b9c7b4', alt: '#a7b7a5', rate: 0.2, noise: 0.1, top: '#d3dccb' };
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 0, 0);
  k.box('body', 0, 0, 0, S, 4, S, RED, { a: (f) => { if (f.h > 6) return; for (let x = 0; x < f.w; x += 3) f.p('#8f2317', x, 1 + (x % 2), 1, 2); }, u: (f) => { f.p('#e8d9c0', 3, 3, f.w - 6, f.h - 6); f.p(RED, 5, 5, f.w - 10, f.h - 10); for (const [x, y, w, h] of [[8, 8, 16, 2], [8, 14, 16, 2], [15, 8, 2, 16], [8, 22, 7, 2], [18, 20, 6, 4]]) f.p('#f2e6cf', x, y, w, h); } });
  k.box('body', 0, 4, 0, S - 1, 22, S - 1, stone, {
    a: (f) => { if (f.h < 10) return; f.p('#7f9284', 0, 0, f.w, 1).p('#7f9284', 0, f.h - 2, f.w, 1).p('#8ea192', 0, 3, f.w, 1); },
    s: (f) => {
      // a face cut into it, looking ahead
      f.p('#4c5a52', 3, 7, 9, 6); f.eyes('#a7b7a5', (g) => { g.glow('#ff7a3c', 5, 9, 4, 3).glow('#ffe0a0', 5, 10, 2, 1); }); f.p('#35403b', 2, 6, 11, 1);
      f.p('#35403b', 0, 16, 15, 3); for (const x of [1, 5, 9, 13]) f.p('#eef0e2', x, 16, 2, 2);
      for (const [x, y] of [[19, 8], [23, 11], [19, 14]]) f.p('#7f9284', x, y, 6, 1).p('#7f9284', x + 5, y - 2, 1, 3);
    },
    f: (f) => { f.p('#4c5a52', 3, 7, 9, 6).p('#4c5a52', f.w - 12, 7, 9, 6).glow('#ff7a3c', 6, 9, 4, 3).glow('#ff7a3c', f.w - 10, 9, 4, 3).p('#35403b', 4, 16, f.w - 8, 3); for (let x = 5; x < f.w - 6; x += 4) f.p('#eef0e2', x, 16, 2, 2); },
  });
  // the knob: a beast asleep
  k.box('body', 0, 26, 1, 18, 5, 20, stone).box('body', 0, 30, -5, 11, 7, 9, stone, { s: (f) => { f.p('#4c5a52', 1, 3, 3, 1).p('#4c5a52', 0, 5, 4, 1).p('#7f9284', 5, 0, 2, 4); } }).box('body', 0, 30, 5, 13, 5, 10, stone).box('body', 0, 33, 10.6, 3, 7, 3, stone);
  return { legLen: 0.2 };
};
