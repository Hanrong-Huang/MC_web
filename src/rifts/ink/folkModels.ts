// The painted people of the scroll: flat, like the paper men, but drawn with
// more care. Variant 0 is the drawing before ink reaches it (lines on paper),
// variant 1 has its colours. (Facing -z: x = 0 of the rows is their front.)

import type { Face, Kit } from '../../engine/mobs/rig';
import type { Model } from '../../engine/mobs/parts';
import { INK } from './foeModels';

const C: Record<string, string> = {
  o: INK, w: '#f8f1e0', W: '#d8ccb0', s: '#ecc09a', S: '#c98f68', h: '#e3bd63', H: '#b58a3a', b: '#4a8fae', B: '#2d5f80', r: '#d2432a', R: '#94281a',
  g: '#5f9f6c', G: '#3a7050', y: '#f2c94c', k: '#9a6640', K: '#64402a', v: '#f1eee4', V: '#bdb8a8', d: '#45454f', p: '#ee9cb0', t: '#7a5a8c', T: '#57406a', e: '#1b1a1e', f: '#6d6a72',
};
/** before the colours: paper inside, lines round it, and a little shade */
const L: Record<string, string> = Object.fromEntries(Object.keys(C).map((k) => [k, k === 'o' || k === 'e' ? '#4b4a4d' : /[A-Z]/.test(k) ? '#b9b19b' : '#d9d2bf']));

export function sheet(k: Kit, v: number, bone: string, x: number, y: number, z: number, rows: string[], thick = 0.8, shut?: string[]): void {
  const pal = v ? C : L, w = Math.max(...rows.map((r) => r.length)), none = (f: Face): void => { f.clear(0, 0, f.w, f.h); };
  k.box(bone, x, y, z, thick, rows.length, w, L.w, { f: none, b: none, t: none, u: none, s: (f) => { f.clear(0, 0, f.w, f.h); if (shut) f.eyes('', (g) => { g.map(rows, pal); }, (g) => { g.map(shut, pal); }); else f.map(rows, pal); } }, { cut: true });
}
const swap = (rows: string[], from: string, to: string): string[] => rows.map((r) => r.split(from).join(to));

// --- the ferryman: a straw hat, a cape of rushes, and nobody ever drew his feet ---------------------

const HAT_F = ['........oo........', '......oohhoo......', '....oohhHhhhoo....', '..oohhHhhhHhhHoo..', 'oohhhHhhhhHhhhHhoo', 'oHHHHHHHHHHHHHHHHo', '.oooooooooooooooo.'];
const HEAD_F = ['.osssssSSo.', '.osessssSo.', 'oosesssSSo.', 'osssssssSo.', '.oVvvvssSo.', '.ovvvvvvo..', 'ovvvvvvo...', 'ovVvvvo....', '.ovvvo.....', '..ooo......'];
const BODY_F = ['....oooooooo....', '...oGgGgGgGgo...', '..ogGgggGggGgo..', '..oGggGgggGggo..', '.ogggGgggGgggGo.', '.oGggGgggGgggGo.', '.ogGgggGgggGggo.', 'ogGggGgggGgggGgo', 'oGo.oGoGo.oGoGo.', '.o.oobbbboo.o...', '...obbbBBBo.....', '...orrrrrRo.....', '...obbBbbBo.....', '...obbBbbBo.....'];
const LEGS_F = ['.ob.oo.bo.', '..b....b..', '.o......o.', '..........', '..o....o..'];
const POLE = ['..oo', '.oko', '.oKo', '.oko', '.oKo', '.oko', '.oko', '.oKo', '.oko', '.oko', '.oKo', '.oko', 'osso', 'ossS', 'osso', '.oko', '.oKo', '.oko', '.oko', '.oKo', '.oko', '.oko', '.oKo', '.oko', '.oko', '.oKo', '.oko', '.oko', '.oKo', '.oko', '.oo.'];
export const ferrymanModel: Model = (k, v) => {
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 5, 0);
  sheet(k, v, 'root', 0, 0, 0.4, LEGS_F);
  sheet(k, v, 'body', 0.2, 5, 0.4, BODY_F, 1);
  k.bone('head', 'body', 0, 17, 0);
  sheet(k, v, 'head', 0.4, 15.6, -1, HEAD_F, 0.9, swap(HEAD_F, 'e', 'S'));
  sheet(k, v, 'head', 0.6, 25, -0.4, HAT_F, 1.6);
  k.bone('arm', 'body', 0.9, 13, -5);
  sheet(k, v, 'arm', 1.4, 0, -8.4, POLE, 1);
  return { legLen: 0.3 };
};

// --- the pedlar: everything about him is folded ------------------------------------------------------

const HEAD_P = ['......oo...', '....oorro..', '..oorrrRo..', 'ooorrrRRoo.', '.osssssSo..', '.osessSSo..', 'oosessSSo..', '.ossssSSo..', '.oowssSo...', '...oooo....'];
const BODY_P = ['.....oooooo.....', '....owwoRRo.....', '...owwworRRo....', '...owwWorrRo....', '..owwwWorrRRo...', '..owwWWorrrRo...', '.owwwWWoyyyyyo..', '.owwWWWorrrRRo..', '.owwWWworrrRRRo.', 'owwwWWworrrrRRo.', 'owwWWwworrrrRRRo', 'oooooooooooooooo'];
const LEG_P = ['.oWo.', '.oWo.', '.owo.', 'ooooo'];
/** a tall frame on his back with half a shop on it */
const PACK = ['......oo......', '.....orro.....', '....orRRro....', '...oooooooo...', '..ookkkkkkoo..', '.oyo.okko.obo.', '.oyyoowwoobbo.', '..oyowwwwobo..', '..okoowwookko.', '..okkkkkkkkKo.', '..okggGobbBKo.', '..okgGGobBBKo.', '..okkkkkkkkKo.', '..okrrRoyyHKo.', '..okrRRoyHHKo.', '..okkkkkkkkKo.', '..okppoowwtKo.', '..okppoowttKo.', '..okkkkkkkkKo.', '...ok....oKo..', '...oo....ooo..'];
const FAN = ['..oooooo..', '.owrwrwro.', 'owrwrwrwro', '.owrwrwro.', '..owrwro..', '...osso...', '....oo....'];
export const pedlarModel: Model = (k, v) => {
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 4, 0);
  sheet(k, v, 'root', -0.3, 0, -1.6, LEG_P); sheet(k, v, 'root', 0.3, 0, 2.4, LEG_P);
  k.bone('pack', 'body', 0, 8, 6);
  sheet(k, v, 'pack', -0.5, 5, 8.6, PACK, 2);
  sheet(k, v, 'body', 0.2, 3.6, 0, BODY_P, 1);
  k.bone('head', 'body', 0, 15, 0);
  sheet(k, v, 'head', 0.4, 14.6, -0.6, HEAD_P, 0.9, swap(HEAD_P, 'e', 'S'));
  k.bone('arm', 'body', 1, 11.6, -3);
  sheet(k, v, 'arm', 1.4, 9.6, -7.6, FAN, 0.8);
  return { legLen: 0.25 };
};

// --- the mender: a blue robe with every colour on it, a brush through her hair --------------------------

const HEAD_M = ['.....oooo...ro', '...oovvvvo.rR.', '..ovvVvvvVor..', '..ovVvvvvvoo..', '.oosssssvVvo..', '.osoososvvVo..', 'oooeoeossvo...', '.osoososSo....', '.ossssssSo....', '.osrrssSo.....', '..oossoo......', '....oo........'];
const BODY_M = ['.....ooooo......', '....obbbbBo.....', '...obbwbbbBo....', '...obwwbbbBBo...', '..obbwwwbbbBo...', '..owwwwwwbbBBo..', '..owywwrwbbBBo..', '..owwwgwwbbbBo..', '.obwwwwwwbbbBBo.', '.obwrwwywbbbBBo.', '.obwwgwwwbbbbBo.', 'obbwwwwwwbbbbBBo', 'obbbwwwwbbbbbBBo', 'obbbbbbbbbbbBBBo', 'oooooooooooooooo'];
const PALETTE = ['...ooooo..', '.oohhhhho.', 'ohrhhyhhho', 'ohhhhhghho', 'ohbhoohhho', '.ohhoohHo.', '..oooooo..'];
const BRUSH_M = ['oo..........', 'oddoo.......', '.oowkoo.....', '...ookkoo...', '.....ookkss.', '.......ooss.'];
export const menderModel: Model = (k, v) => {
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 1, 0);
  sheet(k, v, 'body', 0, 0, 0.6, BODY_M, 1);
  k.bone('head', 'body', 0, 14.6, 0);
  sheet(k, v, 'head', 0.3, 14, 0.4, HEAD_M, 1, swap(HEAD_M, 'e', 'S'));
  k.bone('off', 'body', -0.6, 9, -4);
  sheet(k, v, 'off', -0.9, 5.4, -6, PALETTE, 0.8);
  k.bone('arm', 'body', 1, 11, -3);
  sheet(k, v, 'arm', 1.4, 9, -7.6, BRUSH_M, 0.8);
  return { legLen: 0.2 };
};

// --- a drop that fell where nobody meant it to -------------------------------------------------------------

export const dotModel: Model = (k, v) => {
  const body = v ? '#22222b' : '#eee6d2', rim = v ? '#3a3b4a' : '#d4c9ae';
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 0, 0);
  const eyes = (f: Face): void => { if (f.h < 5) return; f.eyes(body, (g) => { g.p('#fffaf0', 1, 1, 2, 3).p('#fffaf0', f.w - 3, 1, 2, 3).p('#101016', 2, 2, 1, 2).p('#101016', f.w - 3, 2, 1, 2); }, (g) => { g.p(rim, 1, 3, 2, 1).p(rim, f.w - 3, 3, 2, 1); }); f.p('#ef8f8a', 0, 4).p('#ef8f8a', f.w - 1, 4); };
  const shine = (f: Face): void => { f.p('#8f93ad', 1, 0, 2, 1).p('#8f93ad', 1, 1); };
  k.box('body', 0, 0, 0, 6, 1.6, 6, body).box('body', 0, 1.4, 0, 8.4, 5.6, 8.4, { base: body, alt: rim, rate: 0.12, noise: 0.04 }, { f: eyes, s: (f) => { eyes(f); shine(f); } }).box('body', 0, 7, 0, 6, 2, 6, body).box('body', 0, 9, 0.4, 3.6, 1.8, 3.6, body);
  k.bone('tip', 'body', 0, 10.6, 0.8);
  k.box('tip', 0, 10.6, 0.9, 1.9, 2.2, 1.9, body).box('tip', 0, 12.6, 1.8, 1, 1.4, 1, body);
  return { legLen: 0.1 };
};
/** what a drop may become */
export const dotBirdModel: Model = (k) => {
  const ink = '#22222b', wing = (f: Face): void => { f.p('#4a8fae', 0, f.h - 2, f.w, 1).p('#d2432a', 0, 0, f.w, 1); };
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 4, 0);
  k.box('root', -1.2, 0, 0.4, 0.8, 3, 0.8, '#e3a93f').box('root', 1.2, 0, 0.4, 0.8, 3, 0.8, '#e3a93f');
  k.box('body', 0, 2.6, 0, 6, 5.6, 7, ink, { f: (f) => { f.p('#f8f1e0', 1, 1, f.w - 2, f.h - 2); } }).box('body', 0, 4.4, 5.6, 3, 1.6, 6, '#2d5f80', { t: (f) => f.p('#d2432a', 0, f.h - 2, f.w, 1) });
  k.bone('head', 'body', 0, 8, -2);
  k.box('head', 0, 7.6, -2.2, 5, 4.6, 5, ink, { s: (f) => { f.eyes(ink, (g) => { g.p('#fffaf0', 1, 1, 2, 2).p('#101016', 1, 2); }); f.p('#ef8f8a', 1, 3); } }).box('head', 0, 8.8, -5.6, 1.6, 1.2, 2.4, '#e3a93f').box('head', 0, 12, -1.6, 1, 2, 2.4, '#d2432a');
  for (const [s, n] of [[-1, 'L'], [1, 'R']] as const) { k.bone(`wing${n}`, 'body', s * 3, 7.4, -1); k.box(`wing${n}`, s * 3.6, 3.4, 0.6, 1, 4.4, 6.4, '#33333f', { s: wing }); }
  return { legLen: 0.2 };
};
export const dotFishModel: Model = (k) => {
  const ink = '#22222b', scales = (f: Face): void => { for (let y = 1; y < f.h; y += 2) for (let x = y % 4 === 1 ? 0 : 1; x < f.w; x += 2) f.p('#e0563a', x, y); f.p('#f8f1e0', 0, f.h - 1, f.w, 1); };
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 8, 0);
  k.box('body', 0, 5, -1, 4.4, 6, 8, ink, { s: scales });
  k.box('body', 0, 5.4, -6, 4, 5, 3, ink, { s: (f) => { f.eyes(ink, (g) => { g.p('#fffaf0', 0, 1, 2, 2).p('#101016', 0, 2); }); f.p('#ef8f8a', 1, 3); } }).box('body', 0, 11, 0, 0.8, 2.4, 5, '#e0563a');
  k.bone('tail', 'body', 0, 8, 3);
  k.box('tail', 0, 6, 4.4, 2.4, 4, 3, ink, { s: scales }).box('tail', 0, 3.8, 7.6, 0.8, 8.4, 4, '#e0563a', { s: (f) => { for (let y = 0; y < f.h; y += 2) f.p('#94281a', 0, y, f.w, 1); f.clear(f.w - 1, 3, 1, 2); } }, { cut: true });
  return { legLen: 0.2 };
};
export const dotTreeModel: Model = (k) => {
  const ink = '#2a262b', bloom = { base: '#ee9cb0', alt: '#fbd3da', rate: 0.4, noise: 0.1 };
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 0, 0);
  k.box('body', 0, 0, 0, 4, 4, 4, ink).box('body', 0.4, 4, 0, 5, 6.4, 5, ink, { f: (f) => { f.eyes(ink, (g) => { g.p('#fffaf0', 0, 2, 2, 2).p('#fffaf0', f.w - 2, 2, 2, 2).p('#101016', 1, 3).p('#101016', f.w - 2, 3); }); }, s: (f) => { f.eyes(ink, (g) => { g.p('#fffaf0', 1, 2, 2, 2).p('#101016', 1, 3); }); } });
  k.box('body', -0.6, 10, 0, 3, 5, 3, ink).box('body', 3.4, 9, 0, 5, 1.6, 1.6, ink, undefined, { rot: [0, 0, 0.6] }).box('body', -4, 11, 0, 5, 1.6, 1.6, ink, undefined, { rot: [0, 0, -0.6] });
  k.bone('top', 'body', 0, 15, 0);
  k.box('top', 0, 14, 0, 11, 6, 11, bloom).box('top', 5.6, 12.4, 0.6, 6, 4.6, 6, bloom).box('top', -6, 14, -0.6, 6, 4.6, 6, bloom).box('top', 0.6, 19.6, 0.4, 7, 3.4, 7, bloom);
  return { legLen: 0.1 };
};
