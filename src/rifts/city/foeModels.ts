// Who lives in the Inverted City, as models: things of the street that got up
// and walked. A roof tile with something clay under it, a guard behind a round
// eave-end, somebody carrying a lantern, and a whole house.
// (Model space as in engine/mobs/rig.ts: pixels, feet at 0, looking down -z.)

import { type Coat, type Face, type Paint, mix, shade } from '../../engine/mobs/rig';
import { SIDES, beam, type Model } from '../../engine/mobs/parts';

const GLAZE = '#3aa198', CLAY: Coat = { base: '#b8653c', alt: '#9c4f2d', rate: 0.2, belly: '#d99a68', bellyUp: 0.3, noise: 0.12 };
const AMBER = '#ffb545', HOT = '#ff7a2c';

/** rows of glazed tiles */
export const tiles = (c: string): Paint => ({
  a: (f) => { for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) { if (y % 3 === 2) f.p(shade(c, 0.62), x, y); else if ((x + (y / 3 | 0) * 2) % 4 === 3) f.p(shade(c, 0.76), x, y); else if (y % 3 === 0 && (x + (y / 3 | 0) * 2) % 4 === 1) f.p(mix(c, '#ffffff', 0.3), x, y); } },
});

// --- the tile imp ----------------------------------------------------------------

export const impModel: Model = (k) => {
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 3, 0);
  k.box('body', 0, 2.6, -0.8, 7.6, 6.8, 6.4, CLAY, {
    f: (f) => {
      f.p('#3a1d12', 0, 1, 8, 3);
      f.eyes('#8a4526', (g) => {
        g.glow(AMBER, 0, 1, 3, 3).glow(AMBER, 5, 1, 3, 3).glow('#fff4cc', 1, 1, 2, 2).glow('#fff4cc', 5, 1, 2, 2);
      });
      f.p('#5a2c1a', 2, 5, 4, 1).p('#f6e6c8', 2, 5).p('#f6e6c8', 5, 5);
    },
    t: (f) => f.p('#d99a68', 1, 3, 6, 3),
  });
  // worn on the back of the head, so the face shows from above too
  k.bone('tile', 'body', 0, 9.2, 2, 0.26);
  const t: Coat = { base: GLAZE, alt: '#2f8f88', rate: 0.25, noise: 0.1 }, rim: Paint = { ...tiles(GLAZE), f: (f) => { f.p('#f0c25a', 0, 0, f.w, 1); f.p('#a87a2c', 0, f.h - 1, f.w, 1); }, b: (f) => f.p('#f0c25a', 0, 0, f.w, 1) };
  k.box('tile', 0, 9.4, 3, 6.4, 1.8, 12, t, rim);
  for (const [sx] of SIDES) k.box('tile', sx * 5, 7.5, 3, 5, 1.8, 12, t, rim, { rot: [0, 0, -sx * 0.62], key: 'eave' });
  // the round end of the tile stands up over its brow like a badge
  k.box('tile', 0, 10.4, -3, 5, 4, 1.4, '#4fbfae', { a: (f) => { if (f.w === 5) f.clear(0, 0).clear(4, 0); }, f: (f) => f.p('#1c4f50', 1, 1, 3, 2).glow('#ffcf7a', 2, 1, 1, 1, 0.9) }, { cut: true });
  for (const [sx, S] of SIDES) {
    k.bone(`arm${S}`, 'body', sx * 3.8, 6.4, -0.4);
    k.box(`arm${S}`, sx * 4.5, 2.8, -0.6, 1.8, 4.2, 2, CLAY, { a: (f) => { if (f.h > 3) f.p('#7a3c22', 0, f.h - 1, f.w, 1); } }, { key: 'arm' });
    k.bone(`leg${S}`, 'root', sx * 2, 3.2, 0);
    k.box(`leg${S}`, sx * 2, 0, -0.3, 2.4, 3.4, 3, CLAY, { a: (f) => { if (f.h > 2) f.p('#7a3c22', 0, f.h - 1, f.w, 1); } }, { key: 'leg' });
  }
  return { legLen: 0.22 };
};

// --- the eave guard -----------------------------------------------------------------

/** a disc painted on a square face; the corners are cut away */
function disc(f: Face, rings: string[]): void {
  const c = (f.w - 1) / 2, R = f.w / 2;
  for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) {
    const d = Math.hypot(x - c, y - c) / R;
    if (d > 1.02) f.clear(x, y); else f.p(rings[Math.min(rings.length - 1, Math.floor((1 - d) * rings.length))] ?? rings[0], x, y);
  }
}

export const guardModel: Model = (k) => {
  const cloth: Coat = { base: '#39466e', alt: '#2c3758', rate: 0.22, noise: 0.12 }, plate: Coat = { base: '#8c8f96', alt: '#74777f', rate: 0.2, top: '#b4b7bd', noise: 0.1 };
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 11, 0);
  k.box('body', 0, 10, 0, 11, 13, 7, cloth, { f: (f) => { f.p('#c8973f', 0, 9, f.w, 2).p('#7a5a24', 5, 9, 1, 2).p('#222b48', 5, 0, 1, 9); }, s: (f) => f.p('#c8973f', 0, 9, f.w, 2), b: (f) => { f.p('#c8973f', 0, 9, f.w, 2); f.p('#d8674a', 3, 1, 5, 6).p('#f0c27a', 4, 2, 3, 4).p('#d8674a', 5, 3, 1, 2); } });
  k.box('body', 0, 6.4, 0, 12, 4.4, 8, cloth, { a: (f) => { for (let x = 1; x < f.w; x += 3) f.p('#26304f', x, 1, 1, f.h); if (f.h < 6) f.p('#c8973f', 0, f.h - 1, f.w, 1); } });
  k.bone('head', 'body', 0, 23, 0);
  k.box('head', 0, 22.8, 0, 7, 6.4, 7, '#d6b48c', { f: (f) => { f.p('#1d1820', 0, 1, 7, 4); f.glow('#ffd27a', 1, 2, 2, 1).glow('#ffd27a', 4, 2, 2, 1); f.p('#4a4f63', 0, 5, 7, 2); }, s: (f) => f.p('#4a4f63', 0, 2, f.w, 5), b: (f) => f.p('#4a4f63', 0, 0, 7, 7) });
  // a hat like a little eave
  k.box('head', 0, 28.6, 0, 14, 1.4, 14, plate, tiles('#5a6072')).box('head', 0, 30, 0, 9, 1.6, 9, plate, tiles('#5a6072')).box('head', 0, 31.6, 0, 4.4, 1.6, 4.4, plate).box('head', 0, 33, 0, 2, 2, 2, '#c8973f');
  for (const [sx, S] of SIDES) {
    k.bone(`leg${S}`, 'root', sx * 3, 11, 0);
    k.box(`leg${S}`, sx * 3, 0, 0, 4.4, 11, 5, { base: '#3b3444', alt: '#2e2936', rate: 0.2 }, { a: (f) => { if (f.h > 6) f.p('#22202a', 0, 8, f.w, 3).p('#8c8f96', 0, 7, f.w, 1); } }, { key: 'leg' });
    k.bone(`arm${S}`, 'body', sx * 6.6, 21.6, 0);
    k.box(`arm${S}`, sx * 7.4, 12.4, 0, 4, 10.4, 4.4, cloth, { a: (f) => { if (f.h > 6) f.p('#c8973f', 0, f.h - 3, f.w, 1).p('#d6b48c', 0, f.h - 2, f.w, 2); } }, { key: 'arm' });
    k.box(`arm${S}`, sx * 7.6, 20, 0, 6, 3.6, 6.4, plate, { a: (f) => f.p('#5a6072', 0, f.h - 1, f.w, 1) }, { key: 'pad' });
  }
  // the shield: the round end tile of a great roof
  k.bone('shield', 'body', 0, 15, -8);
  const S = 19;
  k.box('shield', 0, 15 - S / 2, -8, S, S, 2.2, '#8a3a2c', {
    f: (f) => {
      disc(f, ['#d9a441', '#8f2f26', '#b3402f', '#b3402f', '#d9a441', '#7a261f', '#c14a34', '#e8bd5c', '#ffe09a']);
      for (let i = 0; i < 8; i++) { const a = i / 8 * 6.28 + 0.39; f.glow('#ffcf7a', Math.round(9 + Math.cos(a) * 6.2), Math.round(9 + Math.sin(a) * 6.2), 1, 1, 0.8); }
      f.glow(HOT, 8, 8, 3, 3, 0.5);
    },
    b: (f) => { disc(f, ['#6a2a20', '#5a3a26', '#6b4630']); f.p('#3a2618', 8, 3, 3, 13); },
    s: (f) => { f.clear(0, 0, f.w, 6).clear(0, 13, f.w, 6); f.p('#d9a441', 0, 6, f.w, 7); }, t: (f) => { f.clear(0, 0, 6, f.h).clear(13, 0, 6, f.h); f.p('#d9a441', 6, 0, 7, f.h); }, u: (f) => { f.clear(0, 0, 6, f.h).clear(13, 0, 6, f.h); f.p('#8f6a2a', 6, 0, 7, f.h); },
  }, { cut: true });
  return { legLen: 0.68 };
};

// --- the lantern bearer ----------------------------------------------------------------

const paper = (r: number): Paint => ({
  a: (f) => { for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) f.glow((y & 1) ? '#ff9a3c' : '#ffbe5e', x, y, 1, 1, r); f.p('#5a2a1a', 0, 0, f.w, 1).p('#5a2a1a', 0, f.h - 1, f.w, 1); },
  t: (f) => f.p('#5a2a1a', 0, 0, f.w, f.h), u: (f) => f.p('#5a2a1a', 0, 0, f.w, f.h),
});

export const bearerModel: Model = (k) => {
  const robe: Coat = { base: '#e6dcc6', alt: '#cfc2a6', rate: 0.18, noise: 0.08 }, hem: Paint = { a: (f) => { if (f.h > 2) f.p('#7d3b4c', 0, f.h - 2, f.w, 1).p('#b5a888', 0, f.h - 1, f.w, 1); } };
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 8, 0);
  k.box('body', 0, 0.6, 0, 10.4, 7, 9, robe, hem).box('body', 0, 7, 0, 8.6, 8, 7.4, robe, { f: (f) => { f.p('#7d3b4c', 4, 0, 1, f.h).p('#b5a888', 3, 0, 1, f.h); } });
  k.box('body', 0, 15, 0, 7.4, 8, 6, robe, { f: (f) => { f.p('#7d3b4c', 3, 0, 1, 6).p('#7d3b4c', 0, 6, f.w, 2); }, s: (f) => f.p('#7d3b4c', 0, 6, f.w, 2), b: (f) => f.p('#7d3b4c', 0, 6, f.w, 2).p('#5f2b3a', 3, 5, 2, 3) });
  k.box('body', 0, 21.6, 0, 9.4, 2.6, 7.6, '#7d3b4c', { a: (f) => f.p('#a35a68', 0, 0, f.w, 1) }); // a shawl
  k.bone('head', 'body', 0, 24, 0);
  // a deep hood, two small lights in it
  k.box('head', 0, 23.4, 0.4, 7.4, 8, 7.4, robe, { f: (f) => { f.p('#15121c', 1, 2, 5, 5); f.eyes('#15121c', (g) => { g.glow('#bfe8ff', 2, 4).glow('#bfe8ff', 4, 4); }); f.p('#fff8e6', 0, 1, 7, 1); }, t: (f) => f.p('#cfc2a6', 3, 0, 1, f.h) });
  k.box('head', 0, 30.4, 2, 4, 2.4, 4.4, robe).box('head', 0, 30.8, 4.8, 2.4, 1.6, 2.4, '#cfc2a6');
  for (const [sx, S] of SIDES) {
    k.bone(`arm${S}`, 'body', sx * 4.4, 21.4, 0);
    k.box(`arm${S}`, sx * 5.2, 13, 0, 3.4, 9, 4, robe, { a: (f) => { if (f.h > 5) f.p('#7d3b4c', 0, f.h - 3, f.w, 1).p('#2a2430', 0, f.h - 1, f.w, 1); } }, { key: 'arm' });
  }
  // the pole, and what hangs from it
  k.bone('pole', 'armR', 5.2, 13.6, -1);
  beam(k, 'pole', [5.2, 6, 5], [5.2, 34, -11], 1.2, { base: '#5a3a26', alt: '#432a1a', rate: 0.25 });
  k.bone('lamp', 'pole', 5.2, 33.4, -11);
  k.box('lamp', 5.2, 30, -11, 0.6, 3.6, 0.6, '#2a2430');
  k.box('lamp', 5.2, 28.8, -11, 3, 1.4, 3, '#5a2a1a').box('lamp', 5.2, 22, -11, 6.4, 7, 6.4, '#ff9a3c', paper(1)).box('lamp', 5.2, 20.8, -11, 3, 1.4, 3, '#5a2a1a').box('lamp', 5.2, 18, -11, 1, 3, 1, '#c23b2e');
  return { legLen: 0.6 };
};

/** What the bearer throws: the lantern, on its own (centre at 0). */
export const lampModel: Model = (k) => {
  k.bone('root', null, 0, 0, 0);
  k.box('root', 0, -4, 0, 7.4, 8, 7.4, '#ff9a3c', paper(1)).box('root', 0, 4, 0, 4, 1.4, 4, '#5a2a1a').box('root', 0, -5.4, 0, 4, 1.4, 4, '#5a2a1a').box('root', 0, -8.4, 0, 1, 3, 1, '#c23b2e');
  return { legLen: 1 };
};

// --- the walking house -------------------------------------------------------------------

const TIMBER: Coat = { base: '#6a4128', alt: '#54321e', rate: 0.28, noise: 0.14 }, STONE: Coat = { base: '#8b8782', alt: '#74706c', rate: 0.25, noise: 0.16 }, ROOF = '#4a5568';

export const houseModel: Model = (k) => {
  const wall: Coat = { base: '#e2d2b2', alt: '#cdbb98', rate: 0.16, noise: 0.08 };
  const frame: Paint = {
    a: (f) => { if (f.h < 10) return; f.p('#6a4128', 0, 0, f.w, 2).p('#54321e', 0, f.h - 2, f.w, 2).p('#6a4128', 0, 0, 2, f.h).p('#5d3822', f.w - 2, 0, 2, f.h); },
    s: (f) => { f.p('#6a4128', 0, 11, f.w, 1); for (let i = 0; i < 9; i++) f.p('#6a4128', 4 + i, 12 + i, 2, 1); f.p('#3a2a22', 6, 4, 7, 5); f.glow('#ffb545', 7, 5, 5, 3, 0.7); f.p('#3a2a22', 9, 4, 1, 5); },
    b: (f) => { f.p('#6a4128', 14, 0, 2, f.h).p('#6a4128', 0, 12, f.w, 1); },
  };
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 13, 0);
  k.box('body', 0, 12, 0, 30, 24, 20, wall, {
    ...frame,
    f: (f) => {
      // two lit windows for eyes, latticed like all the others in the street
      f.eyes('#6a4128', (g) => {
        for (const x of [4, 18]) {
          g.p('#3a2418', x - 1, 4, 10, 8);
          for (let j = 0; j < 6; j++) for (let i = 0; i < 8; i++) if (i % 3 !== 2 && j !== 3) g.glow(j < 3 ? '#ffd27a' : '#ff9e3d', x + i, 5 + j);
        }
        // brows: the shutters' lintels, slanting
        for (let i = 0; i < 9; i++) { g.p('#432818', 4 + i, 1 + (i >> 1) - 1, 2, 2); g.p('#432818', 24 - i, 1 + (i >> 1) - 1, 2, 2); }
      });
      f.p('#6a4128', 14, 0, 2, 13);
    },
  });
  // the door is its mouth
  k.bone('jaw', 'body', 0, 13, -9.6);
  k.box('body', 0, 13, -9.8, 14, 9, 0.8, '#1c100c', { f: (f) => { f.p('#432818', 0, 0, 14, 1).p('#432818', 0, 0, 1, 9).p('#432818', 13, 0, 1, 9); f.glow('#ff6a2a', 3, 5, 8, 3, 0.7).glow('#ffb545', 5, 6, 4, 2); } });
  k.box('jaw', 0, 13, -10.8, 12, 8, 1.4, TIMBER, { f: (f) => { for (let x = 1; x < f.w; x += 3) f.p('#432818', x, 0, 1, f.h); f.p('#c8973f', 0, 2, f.w, 1).p('#c8973f', 0, 6, f.w, 1).p('#ffe09a', 9, 4, 1, 1); } });
  // the roof it carries, in steps, corners turned up
  k.bone('roof', 'body', 0, 36, 2);
  const slate: Coat = { base: ROOF, alt: '#3c4656', rate: 0.25, noise: 0.12 }, tl = tiles(ROOF);
  k.box('roof', 0, 35.6, 0, 42, 3, 28, slate, { ...tl, f: (f) => { f.p('#8a97ad', 0, 0, f.w, 1); for (let x = 1; x < f.w; x += 4) f.p('#c8973f', x, 1, 2, 2); } });
  k.box('roof', 0, 38.6, 0, 34, 3, 22, slate, tl).box('roof', 0, 41.6, 0, 26, 3, 16, slate, tl).box('roof', 0, 44.6, 0, 18, 2.6, 10, slate, tl).box('roof', 0, 47, 0, 21, 2, 3.6, '#2f3846');
  for (const [sx] of SIDES) {
    k.box('roof', sx * 11, 48, 0, 3, 4, 3.4, '#2f3846');
    for (const z of [-13, 13]) k.box('roof', sx * 20.6, 37.4, z, 4, 3.4, 4, slate, undefined, { rot: [0, 0, sx * 0.5], key: 'horn' });
  }
  k.box('roof', 9, 44, 5, 5, 8, 5, STONE, { t: (f) => f.p('#241a18', 1, 1, 3, 3).glow(HOT, 2, 2, 1, 1) }); // a chimney
  for (const [sx, S] of SIDES) {
    k.bone(`leg${S}`, 'root', sx * 8, 13, 0);
    k.box(`leg${S}`, sx * 8, 0, 0, 9, 14, 10, STONE, { a: (f) => { if (f.h > 6) { f.p('#5d5a57', 0, 4, f.w, 1).p('#5d5a57', 0, 9, f.w, 1).p('#5d5a57', 3, 0, 1, 4).p('#5d5a57', 6, 5, 1, 4); f.p('#54321e', 0, 0, f.w, 1); } } }, { key: 'leg' });
    k.bone(`arm${S}`, 'body', sx * 17, 32, 0).bone(`fore${S}`, `arm${S}`, sx * 19, 20, 0);
    k.box(`arm${S}`, sx * 19, 18, 0, 7, 16, 8, TIMBER, { a: (f) => { if (f.h > 8) f.p('#c8973f', 0, 4, f.w, 1).p('#432818', 0, 5, f.w, 1); } }, { key: 'ua' });
    k.box(`fore${S}`, sx * 19.4, 4, 0, 12, 15, 13, STONE, { a: (f) => { if (f.h > 8) for (let y = 4; y < f.h; y += 5) { f.p('#5d5a57', 0, y, f.w, 1); for (let x = (y / 5 | 0) % 2 ? 2 : 5; x < f.w; x += 6) f.p('#5d5a57', x, y + 1, 1, 4); } }, f: (f) => f.glow(HOT, 3, 9, 6, 1, 0.6) }, { key: 'fist' });
  }
  return { legLen: 0.8 };
};

/** A piece of roof on its way through the air (centre at 0). */
export const slabModel: Model = (k) => {
  k.bone('root', null, 0, 0, 0);
  k.box('root', 0, -2, 0, 18, 4, 14, { base: ROOF, alt: '#3c4656', rate: 0.25 }, tiles(ROOF)).box('root', 0, 2, 0, 12, 3, 9, { base: ROOF, alt: '#3c4656', rate: 0.25 }, tiles(ROOF)).box('root', 0, -4, 0, 14, 2, 10, TIMBER, { u: (f) => f.glow(HOT, 3, 3, 8, 4, 0.8) });
  return { legLen: 1 };
};
